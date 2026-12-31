import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { ProceduralTexturePack } from './textures';
import { createContactShadow } from './models';
import type { SoldierAnimState, SoldierRig } from './soldierModel';
import { applyRootSpaceBoneRotation, computeMixerBlendWeight } from './boneRigUtils';

const MODEL_URL = './models/german_ksk_operator_-_rigged.glb';

export interface KskFirstPersonMaterials {
  sleeve: THREE.MeshStandardMaterial;
  glove: THREE.MeshStandardMaterial;
}

type KskMatListener = (mats: KskFirstPersonMaterials) => void;

let cachedGltf: GLTF | null = null;
let loadPromise: Promise<GLTF> | null = null;
let cachedFpMats: KskFirstPersonMaterials | null = null;
const matListeners = new Set<KskMatListener>();

function extractFpMaterials(scene: THREE.Group): KskFirstPersonMaterials | null {
  const found: { body: THREE.MeshStandardMaterial | null; limb: THREE.MeshStandardMaterial | null } = {
    body: null,
    limb: null,
  };
  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh || obj instanceof THREE.SkinnedMesh)) return;
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of list) {
      if (!(m instanceof THREE.MeshStandardMaterial)) continue;
      const mn = (m.name || '').toLowerCase();
      const on = (obj.name || '').toLowerCase();
      if (!found.limb && (mn.includes('mat0.003') || on.includes('limbs') || on.includes('glove') || on.includes('hand'))) {
        found.limb = m;
      } else if (!found.body && (mn.includes('mat0.002') || on.includes('body'))) {
        found.body = m;
      }
    }
  });

  const srcSleeve = found.body ?? found.limb;
  const srcGlove = found.limb ?? found.body;
  if (!srcSleeve || !srcGlove) return null;

  // Clone material instances so first-person arms keep the EXACT uploaded textures/colors/roughness
  // while allowing independent shadow/side settings without mutating the 3rd-person character meshes.
  const sleeve = srcSleeve.clone();
  sleeve.side = THREE.DoubleSide;
  sleeve.roughness = Math.min(0.88, Math.max(0.52, srcSleeve.roughness || 0.78));
  sleeve.metalness = srcSleeve.metalness ?? 0.05;
  sleeve.needsUpdate = true;

  const glove = srcGlove.clone();
  glove.side = THREE.DoubleSide;
  // Slightly darker tactical palm/glove read while strictly inheriting the real GLB baseColorTexture
  if (glove.color) glove.color.multiplyScalar(0.84);
  glove.roughness = Math.min(0.86, Math.max(0.48, srcGlove.roughness || 0.72));
  glove.metalness = Math.max(0.08, srcGlove.metalness ?? 0.08);
  glove.needsUpdate = true;

  return { sleeve, glove };
}

function loadKskGltf(): Promise<GLTF> {
  if (cachedGltf) return Promise.resolve(cachedGltf);
  if (!loadPromise) {
    loadPromise = new Promise<GLTF>((resolve, reject) => {
      const loader = new GLTFLoader();
      loader.load(
        MODEL_URL,
        (gltf) => {
          cachedGltf = gltf;
          // Extract & broadcast exact uploaded KSK sleeve/glove PBR materials to first-person hands
          if (!cachedFpMats) {
            cachedFpMats = extractFpMaterials(gltf.scene);
            if (cachedFpMats) {
              for (const cb of matListeners) cb(cachedFpMats);
              matListeners.clear();
            }
          }
          let meshCount = 0;
          let boneCount = 0;
          gltf.scene.traverse((o) => {
            if (o instanceof THREE.Mesh || o instanceof THREE.SkinnedMesh) meshCount++;
            if (o instanceof THREE.Bone) boneCount++;
          });
          console.log(
            `[GLB Loaded] ${MODEL_URL} — meshes: ${meshCount}, bones: ${boneCount}, animations: [${gltf.animations.map((a) => `${a.name} (${a.duration.toFixed(2)}s)`).join(', ')}], fpMaterials: ${Boolean(cachedFpMats)}`,
          );
          resolve(gltf);
        },
        undefined,
        (err) => {
          loadPromise = null;
          console.error(`[GLB Error] Failed to load ${MODEL_URL}:`, err);
          reject(err);
        },
      );
    });
  }
  return loadPromise;
}

// Eagerly begin streaming the commander GLB as soon as the module loads in the browser
if (typeof window !== 'undefined') {
  void loadKskGltf().catch(() => {
    // Retried safely when buildKskOperatorRig runs
  });
}

export function getKskFirstPersonMaterials(): KskFirstPersonMaterials | null {
  return cachedFpMats;
}

export function onKskMaterialsReady(cb: KskMatListener): () => void {
  if (cachedFpMats) {
    cb(cachedFpMats);
    return () => {};
  }
  matListeners.add(cb);
  return () => {
    matListeners.delete(cb);
  };
}

interface BoneMap {
  hips: THREE.Object3D | null;
  spine: THREE.Object3D | null;
  chest: THREE.Object3D | null;
  neck: THREE.Object3D | null;
  head: THREE.Object3D | null;
  leftArm: THREE.Object3D | null;
  leftForeArm: THREE.Object3D | null;
  rightArm: THREE.Object3D | null;
  rightForeArm: THREE.Object3D | null;
  leftUpLeg: THREE.Object3D | null;
  leftLeg: THREE.Object3D | null;
  leftFoot: THREE.Object3D | null;
  rightUpLeg: THREE.Object3D | null;
  rightLeg: THREE.Object3D | null;
  rightFoot: THREE.Object3D | null;
}

const _rootWorldQ = new THREE.Quaternion();

/**
 * Loads the German KSK Operator rigged GLB (`public/models/german_ksk_operator_-_rigged.glb`)
 * as the main player commander character ("قائد").
 * - Preserves the exact uploaded geometry, armor, helmet, clothing, and PBR textures (ZERO boxy replacement!)
 * - Plays the embedded Mixamo AnimationClip via THREE.AnimationMixer when present
 * - Layers anatomical root-space bone motion (walk/run stride, knee flexion, crouch, jump, ADS aim, recoil)
 * - Grounded strictly flush at y = 0 with a contact shadow.
 */
export function buildKskOperatorRig(texPack: ProceduralTexturePack): SoldierRig {
  const root = new THREE.Group();
  root.name = 'GermanKSKOperator_Commander';

  // Interface-compatibility nodes
  const pelvis = new THREE.Group();
  const spine = new THREE.Group();
  const chest = new THREE.Group();
  const neck = new THREE.Group();
  const head = new THREE.Group();
  const leftUpperArm = new THREE.Group();
  const leftForearm = new THREE.Group();
  const leftHand = new THREE.Group();
  const rightUpperArm = new THREE.Group();
  const rightForearm = new THREE.Group();
  const rightHand = new THREE.Group();
  const weaponMount = new THREE.Group();
  const leftThigh = new THREE.Group();
  const leftShin = new THREE.Group();
  const leftBoot = new THREE.Group();
  const rightThigh = new THREE.Group();
  const rightShin = new THREE.Group();
  const rightBoot = new THREE.Group();

  const heldWeapons = {
    fists: new THREE.Group(),
    pistol: new THREE.Group(),
    rifle: new THREE.Group(),
    rpg: new THREE.Group(),
  };

  root.add(createContactShadow(texPack, 0.92, 0.92, 0.45));

  const bones: BoneMap = {
    hips: null,
    spine: null,
    chest: null,
    neck: null,
    head: null,
    leftArm: null,
    leftForeArm: null,
    rightArm: null,
    rightForeArm: null,
    leftUpLeg: null,
    leftLeg: null,
    leftFoot: null,
    rightUpLeg: null,
    rightLeg: null,
    rightFoot: null,
  };
  const restQuats = new WeakMap<THREE.Object3D, THREE.Quaternion>();
  let hipsRestY = 0;
  let hipsUnitToMeters = 1;
  const modelHeadMeshes: THREE.Object3D[] = [];
  let mixer: THREE.AnimationMixer | null = null;
  let baseAction: THREE.AnimationAction | null = null;
  let wrapRef: THREE.Group | null = null;
  let lastElapsed = -1;
  let loaded = false;
  let disposed = false;

  const initFromGltf = (gltf: GLTF) => {
    if (disposed) return;
    const modelRoot = cloneSkinned(gltf.scene) as THREE.Group;
    modelRoot.name = 'KSK_GLB_Root';

    // Align character front to -Z (player forward camera direction)
    const wrap = new THREE.Group();
    wrap.rotation.y = Math.PI;
    wrap.add(modelRoot);
    wrap.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(wrap);
    const size = new THREE.Vector3();
    box.getSize(size);
    const targetHeight = 1.78;
    const scale = size.y > 0.01 ? targetHeight / size.y : 1;
    wrap.scale.setScalar(scale);
    wrap.updateMatrixWorld(true);

    // Seat boots strictly flush on y = 0
    const scaledBox = new THREE.Box3().setFromObject(wrap);
    if (Number.isFinite(scaledBox.min.y)) {
      wrap.position.y -= scaledBox.min.y;
    }

    modelRoot.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.SkinnedMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;
        if (/helmet|head/i.test(obj.name)) {
          modelHeadMeshes.push(obj);
        }
      }
      const n = obj.name || '';
      const capture = (k: keyof BoneMap) => {
        bones[k] = obj;
        restQuats.set(obj, obj.quaternion.clone());
      };
      if (n.includes('mixamorig:Hips')) {
        capture('hips');
        hipsRestY = obj.position.y;
        hipsUnitToMeters = scale;
      } else if (n.includes('mixamorig:Spine1')) capture('chest');
      else if (n.includes('mixamorig:Spine_')) capture('spine');
      else if (n.includes('mixamorig:Neck')) capture('neck');
      else if (n.includes('mixamorig:Head_')) capture('head');
      else if (n.includes('mixamorig:LeftArm')) capture('leftArm');
      else if (n.includes('mixamorig:LeftForeArm')) capture('leftForeArm');
      else if (n.includes('mixamorig:RightArm')) capture('rightArm');
      else if (n.includes('mixamorig:RightForeArm')) capture('rightForeArm');
      else if (n.includes('mixamorig:LeftUpLeg')) capture('leftUpLeg');
      else if (n.includes('mixamorig:LeftLeg')) capture('leftLeg');
      else if (n.includes('mixamorig:LeftFoot')) capture('leftFoot');
      else if (n.includes('mixamorig:RightUpLeg')) capture('rightUpLeg');
      else if (n.includes('mixamorig:RightLeg')) capture('rightLeg');
      else if (n.includes('mixamorig:RightFoot')) capture('rightFoot');
    });

    if (bones.hips) {
      const ws = new THREE.Vector3();
      bones.hips.getWorldScale(ws);
      hipsUnitToMeters = ws.y > 1e-6 ? 1 / ws.y : 1;
    }

    // Play embedded Mixamo animation clip smoothly if present!
    if (gltf.animations && gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(modelRoot);
      const clip = gltf.animations[0];
      baseAction = mixer.clipAction(clip);
      baseAction.setLoop(THREE.LoopRepeat, Infinity);
      baseAction.setEffectiveWeight(0.65);
      baseAction.setEffectiveTimeScale(0.75);
      baseAction.play();
      mixer.update(0.016);
    }

    wrapRef = wrap;
    root.add(wrap);
    loaded = true;
  };

  if (cachedGltf) {
    initFromGltf(cachedGltf);
  } else {
    loadKskGltf()
      .then(initFromGltf)
      .catch((err) => {
        console.error(`[GLB Error] Failed to initialize German KSK Operator (${MODEL_URL}):`, err);
      });
  }

  const animateCustom = (a: SoldierAnimState) => {
    if (!loaded || !wrapRef) return;

    const dt = lastElapsed < 0 ? 0.016 : Math.min(0.05, Math.max(0, a.elapsedSec - lastElapsed));
    lastElapsed = a.elapsedSec;

    for (let i = 0; i < modelHeadMeshes.length; i++) {
      modelHeadMeshes[i].visible = !a.firstPersonHideHead;
    }

    const move01 = Math.min(1, a.speedMps / Math.max(1, a.maxRunSpeed));
    const phaseRate = a.crouching ? 6.6 : 8.2 + move01 * 4.4;
    const phase = a.elapsedSec * phaseRate;
    const breathe = Math.sin(a.elapsedSec * 2.1);
    const sway = Math.sin(a.elapsedSec * 1.15);

    // 1. Advance embedded Mixamo skeletal clip smoothly with clamped dt
    const useMixer = mixer !== null && baseAction !== null;
    if (useMixer && mixer && baseAction) {
      baseAction.setEffectiveWeight(computeMixerBlendWeight(a.speedMps, a.maxRunSpeed, a.crouching));
      baseAction.setEffectiveTimeScale(0.55 + move01 * 0.85);
      mixer.update(dt);
    }

    // Grab character facing orientation for exact anatomical root-space bone rotation
    wrapRef.updateMatrixWorld(false);
    wrapRef.getWorldQuaternion(_rootWorldQ);

    // 2. Grounded hip bob & crouch drop (never lifts boots off sand when idle!)
    if (bones.hips) {
      const bobMeters =
        move01 > 0.05 && a.grounded
          ? Math.abs(Math.sin(phase)) * (a.crouching ? 0.018 : 0.042) * move01
          : Math.max(0, breathe) * 0.006;
      const crouchDrop = a.crouching ? -0.22 : 0;
      bones.hips.position.y = hipsRestY + (bobMeters + crouchDrop) * hipsUnitToMeters;
    }

    // 3. Torso breathing, weight shift, posture lean, aim pitch & recoil
    applyRootSpaceBoneRotation(
      bones.spine,
      restQuats.get(bones.spine ?? root),
      _rootWorldQ,
      (a.crouching ? 0.2 : move01 * 0.085) + a.pitchRad * 0.16,
      sway * 0.025 * (1 - move01),
      Math.sin(phase * 0.5) * 0.028 * move01 + sway * 0.014 * (1 - move01),
      useMixer,
    );
    applyRootSpaceBoneRotation(
      bones.chest,
      restQuats.get(bones.chest ?? root),
      _rootWorldQ,
      breathe * 0.018 + a.pitchRad * 0.2 - a.recoil01 * 0.06,
      Math.sin(phase) * 0.055 * move01,
      0,
      useMixer,
    );
    applyRootSpaceBoneRotation(
      bones.neck,
      restQuats.get(bones.neck ?? root),
      _rootWorldQ,
      a.pitchRad * 0.14 - breathe * 0.012,
      0,
      0,
      useMixer,
    );
    applyRootSpaceBoneRotation(
      bones.head,
      restQuats.get(bones.head ?? root),
      _rootWorldQ,
      a.pitchRad * 0.16,
      Math.sin(a.elapsedSec * 0.72) * 0.05 * (1 - move01),
      0,
      useMixer,
    );

    // 4. Anatomical leg stride / crouch / jump (true forward-back +X swing & backward knee flexion!)
    if (!a.grounded) {
      applyRootSpaceBoneRotation(bones.leftUpLeg, restQuats.get(bones.leftUpLeg ?? root), _rootWorldQ, -0.46, 0, 0, useMixer);
      applyRootSpaceBoneRotation(bones.leftLeg, restQuats.get(bones.leftLeg ?? root), _rootWorldQ, 0.72, 0, 0, useMixer);
      applyRootSpaceBoneRotation(bones.rightUpLeg, restQuats.get(bones.rightUpLeg ?? root), _rootWorldQ, 0.22, 0, 0, useMixer);
      applyRootSpaceBoneRotation(bones.rightLeg, restQuats.get(bones.rightLeg ?? root), _rootWorldQ, 0.45, 0, 0, useMixer);
      applyRootSpaceBoneRotation(bones.leftFoot, restQuats.get(bones.leftFoot ?? root), _rootWorldQ, -0.18, 0, 0, useMixer);
      applyRootSpaceBoneRotation(bones.rightFoot, restQuats.get(bones.rightFoot ?? root), _rootWorldQ, -0.18, 0, 0, useMixer);
    } else if (a.crouching) {
      const swing = Math.sin(phase) * 0.34 * move01;
      applyRootSpaceBoneRotation(bones.leftUpLeg, restQuats.get(bones.leftUpLeg ?? root), _rootWorldQ, -0.52 + swing, 0, 0, useMixer);
      applyRootSpaceBoneRotation(bones.leftLeg, restQuats.get(bones.leftLeg ?? root), _rootWorldQ, 0.88 + Math.max(0, -swing) * 0.25, 0, 0, useMixer);
      applyRootSpaceBoneRotation(bones.rightUpLeg, restQuats.get(bones.rightUpLeg ?? root), _rootWorldQ, -0.52 - swing, 0, 0, useMixer);
      applyRootSpaceBoneRotation(bones.rightLeg, restQuats.get(bones.rightLeg ?? root), _rootWorldQ, 0.88 + Math.max(0, swing) * 0.25, 0, 0, useMixer);
      applyRootSpaceBoneRotation(bones.leftFoot, restQuats.get(bones.leftFoot ?? root), _rootWorldQ, -0.32, 0, 0, useMixer);
      applyRootSpaceBoneRotation(bones.rightFoot, restQuats.get(bones.rightFoot ?? root), _rootWorldQ, -0.32, 0, 0, useMixer);
    } else if (move01 > 0.04) {
      const swing = Math.sin(phase) * 0.52 * move01;
      const leftKnee = Math.max(0, Math.sin(phase + 0.55)) * 0.65 * move01;
      const rightKnee = Math.max(0, -Math.sin(phase + 0.55)) * 0.65 * move01;
      applyRootSpaceBoneRotation(bones.leftUpLeg, restQuats.get(bones.leftUpLeg ?? root), _rootWorldQ, -swing, 0, 0, useMixer);
      applyRootSpaceBoneRotation(bones.rightUpLeg, restQuats.get(bones.rightUpLeg ?? root), _rootWorldQ, swing, 0, 0, useMixer);
      applyRootSpaceBoneRotation(bones.leftLeg, restQuats.get(bones.leftLeg ?? root), _rootWorldQ, leftKnee, 0, 0, useMixer);
      applyRootSpaceBoneRotation(bones.rightLeg, restQuats.get(bones.rightLeg ?? root), _rootWorldQ, rightKnee, 0, 0, useMixer);
      applyRootSpaceBoneRotation(bones.leftFoot, restQuats.get(bones.leftFoot ?? root), _rootWorldQ, swing * 0.22, 0, 0, useMixer);
      applyRootSpaceBoneRotation(bones.rightFoot, restQuats.get(bones.rightFoot ?? root), _rootWorldQ, -swing * 0.22, 0, 0, useMixer);
    } else if (!useMixer) {
      applyRootSpaceBoneRotation(bones.leftUpLeg, restQuats.get(bones.leftUpLeg ?? root), _rootWorldQ, 0, 0, 0, false);
      applyRootSpaceBoneRotation(bones.rightUpLeg, restQuats.get(bones.rightUpLeg ?? root), _rootWorldQ, 0, 0, 0, false);
      applyRootSpaceBoneRotation(bones.leftLeg, restQuats.get(bones.leftLeg ?? root), _rootWorldQ, 0, 0, 0, false);
      applyRootSpaceBoneRotation(bones.rightLeg, restQuats.get(bones.rightLeg ?? root), _rootWorldQ, 0, 0, 0, false);
      applyRootSpaceBoneRotation(bones.leftFoot, restQuats.get(bones.leftFoot ?? root), _rootWorldQ, 0, 0, 0, false);
      applyRootSpaceBoneRotation(bones.rightFoot, restQuats.get(bones.rightFoot ?? root), _rootWorldQ, 0, 0, 0, false);
    }

    // 5. Arms: natural tactical carriage + counter-swing + ADS aim lift + recoil
    const armSwing = Math.sin(phase) * 0.34 * move01;
    const adsLift = a.ads ? -0.34 : 0;
    const recoil = a.recoil01 * 0.14;
    if (move01 > 0.04 || a.ads || a.recoil01 > 0.01 || !useMixer) {
      applyRootSpaceBoneRotation(
        bones.leftArm,
        restQuats.get(bones.leftArm ?? root),
        _rootWorldQ,
        armSwing * 0.65 + adsLift * 0.35 + (a.weaponId === 'rifle' ? -0.25 : 0),
        0,
        0.1,
        useMixer,
      );
      applyRootSpaceBoneRotation(
        bones.leftForeArm,
        restQuats.get(bones.leftForeArm ?? root),
        _rootWorldQ,
        -0.35 - Math.max(0, -armSwing) * 0.22,
        0,
        0,
        useMixer,
      );
      applyRootSpaceBoneRotation(
        bones.rightArm,
        restQuats.get(bones.rightArm ?? root),
        _rootWorldQ,
        -armSwing * 0.65 + adsLift - recoil + (a.weaponId !== 'fists' ? -0.28 : 0),
        0,
        -0.1,
        useMixer,
      );
      applyRootSpaceBoneRotation(
        bones.rightForeArm,
        restQuats.get(bones.rightForeArm ?? root),
        _rootWorldQ,
        -0.42 - Math.max(0, armSwing) * 0.22,
        0,
        0,
        useMixer,
      );
    }
  };

  return {
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    leftUpperArm,
    leftForearm,
    leftHand,
    rightUpperArm,
    rightForearm,
    rightHand,
    weaponMount,
    leftThigh,
    leftShin,
    leftBoot,
    rightThigh,
    rightShin,
    rightBoot,
    heldWeapons,
    animateCustom,
    dispose: () => {
      disposed = true;
      if (mixer) {
        mixer.stopAllAction();
        if (wrapRef) mixer.uncacheRoot(wrapRef);
        mixer = null;
        baseAction = null;
      }
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !(obj instanceof THREE.SkinnedMesh)) {
          // Only dispose locally owned helper meshes (contact shadow)
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    },
  };
}
