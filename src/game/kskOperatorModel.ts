import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { ProceduralTexturePack } from './textures';
import { createContactShadow } from './models';
import type { SoldierAnimState, SoldierRig } from './soldierModel';
import { applyRootSpaceBoneRotation } from './boneRigUtils';
import {
  aimBoneTowardCharacterDir,
  findPrimaryChildBone,
  loadAllCharacterAnimationsForTarget,
  normalizeBoneKey,
  retargetMixamoClipToSkeleton,
  selectLocomotionTrigger,
} from './characterAnimations';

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

  const sleeve = srcSleeve.clone();
  sleeve.side = THREE.DoubleSide;
  sleeve.roughness = Math.min(0.88, Math.max(0.52, srcSleeve.roughness || 0.78));
  sleeve.metalness = srcSleeve.metalness ?? 0.05;
  sleeve.needsUpdate = true;

  const glove = srcGlove.clone();
  glove.side = THREE.DoubleSide;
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

if (typeof window !== 'undefined') {
  void loadKskGltf().catch(() => {});
  void loadAllCharacterAnimationsForTarget('commander').catch(() => {});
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
  leftHand: THREE.Object3D | null;
  rightArm: THREE.Object3D | null;
  rightForeArm: THREE.Object3D | null;
  rightHand: THREE.Object3D | null;
  leftUpLeg: THREE.Object3D | null;
  leftLeg: THREE.Object3D | null;
  leftFoot: THREE.Object3D | null;
  rightUpLeg: THREE.Object3D | null;
  rightLeg: THREE.Object3D | null;
  rightFoot: THREE.Object3D | null;
}

type LocomotionKey = 'idle' | 'walk' | 'walk_armed' | 'run';

const _rootWorldQ = new THREE.Quaternion();

/**
 * Loads the German KSK Operator rigged GLB (`public/models/german_ksk_operator_-_rigged.glb`)
 * as the main player commander character ("قائد").
 * - Plays the REAL uploaded Mixamo FBX clips (`Standard Run.fbx`, `Walking Left Turn.fbx`, `Walking.fbx`)
 *   retargeted onto KSK's `mixamorig:*_01.._065` skeleton with smooth cross-fades!
 * - Eliminates T-pose completely when idle (relaxed arms unarmed, natural gun hold armed).
 * - Strips ALL FBX `.position`/`.scale` tracks and clamps hip Y so boots stay strictly flush on y = 0.
 */
export function buildKskOperatorRig(texPack: ProceduralTexturePack): SoldierRig {
  const root = new THREE.Group();
  root.name = 'GermanKSKOperator_Commander';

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
    leftHand: null,
    rightArm: null,
    rightForeArm: null,
    rightHand: null,
    leftUpLeg: null,
    leftLeg: null,
    leftFoot: null,
    rightUpLeg: null,
    rightLeg: null,
    rightFoot: null,
  };
  const restQuats = new WeakMap<THREE.Object3D, THREE.Quaternion>();
  const bonesByCanonical = new Map<string, THREE.Object3D>();
  const actions = new Map<LocomotionKey, THREE.AnimationAction>();
  let activeKey: LocomotionKey = 'idle';
  let hipsRestY = 0;
  let hipsUnitToMeters = 1;
  const modelHeadMeshes: THREE.Object3D[] = [];
  let mixer: THREE.AnimationMixer | null = null;
  let wrapRef: THREE.Group | null = null;
  let modelRootRef: THREE.Group | null = null;
  let lastElapsed = -1;
  let loaded = false;
  let disposed = false;

  const setActiveClip = (next: LocomotionKey, fadeSec = 0.16) => {
    if (next === activeKey) return;
    const prevAction = actions.get(activeKey);
    const nextAction = actions.get(next);
    if (prevAction && prevAction !== nextAction) {
      prevAction.fadeOut(fadeSec);
    }
    if (nextAction) {
      nextAction.reset();
      nextAction.setEffectiveWeight(1.0);
      nextAction.fadeIn(fadeSec);
      nextAction.play();
    }
    activeKey = next;
  };

  const resetPoseToRest = () => {
    const list: Array<THREE.Object3D | null> = [
      bones.hips,
      bones.spine,
      bones.chest,
      bones.neck,
      bones.head,
      bones.leftArm,
      bones.leftForeArm,
      bones.rightArm,
      bones.rightForeArm,
      bones.leftUpLeg,
      bones.leftLeg,
      bones.leftFoot,
      bones.rightUpLeg,
      bones.rightLeg,
      bones.rightFoot,
    ];
    for (const b of list) {
      if (!b) continue;
      const rq = restQuats.get(b);
      if (rq) b.quaternion.copy(rq);
    }
  };

  const initFromGltf = (gltf: GLTF) => {
    if (disposed) return;
    const modelRoot = cloneSkinned(gltf.scene) as THREE.Group;
    modelRoot.name = 'KSK_GLB_Root';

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
      const canon = normalizeBoneKey(n);
      if (canon && (obj instanceof THREE.Bone || n.includes('mixamorig:'))) {
        if (!bonesByCanonical.has(canon)) bonesByCanonical.set(canon, obj);
      }
      const capture = (k: keyof BoneMap) => {
        bones[k] = obj;
        restQuats.set(obj, obj.quaternion.clone());
      };
      if (canon === 'hips') {
        capture('hips');
        hipsRestY = obj.position.y;
        hipsUnitToMeters = scale;
      } else if (canon === 'spine1') capture('chest');
      else if (canon === 'spine') capture('spine');
      else if (canon === 'neck') capture('neck');
      else if (canon === 'head') capture('head');
      else if (canon === 'leftarm') capture('leftArm');
      else if (canon === 'leftforearm') capture('leftForeArm');
      else if (canon === 'lefthand') capture('leftHand');
      else if (canon === 'rightarm') capture('rightArm');
      else if (canon === 'rightforearm') capture('rightForeArm');
      else if (canon === 'righthand') capture('rightHand');
      else if (canon === 'leftupleg') capture('leftUpLeg');
      else if (canon === 'leftleg') capture('leftLeg');
      else if (canon === 'leftfoot') capture('leftFoot');
      else if (canon === 'rightupleg') capture('rightUpLeg');
      else if (canon === 'rightleg') capture('rightLeg');
      else if (canon === 'rightfoot') capture('rightFoot');
    });

    if (bones.hips) {
      const ws = new THREE.Vector3();
      bones.hips.getWorldScale(ws);
      hipsUnitToMeters = ws.y > 1e-6 ? 1 / ws.y : 1;
    }

    mixer = new THREE.AnimationMixer(modelRoot);

    wrapRef = wrap;
    modelRootRef = modelRoot;
    root.add(wrap);
    loaded = true;

    void loadAllCharacterAnimationsForTarget('commander').then((assets) => {
      if (disposed || !mixer) return;
      for (const asset of assets) {
        const trigger = asset.entry.trigger;
        if (trigger !== 'walk' && trigger !== 'walk_armed' && trigger !== 'run') continue;
        const retargeted = retargetMixamoClipToSkeleton(asset.clip, bonesByCanonical, {
          stripHipsYaw: asset.entry.stripHipsYaw !== false,
        });
        if (retargeted.tracks.length === 0) continue;
        const act = mixer.clipAction(retargeted);
        act.setLoop(THREE.LoopRepeat, Infinity);
        act.clampWhenFinished = false;
        act.enabled = true;
        act.setEffectiveWeight(0);
        actions.set(trigger, act);
      }
    });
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
    if (!loaded || !wrapRef || !modelRootRef) return;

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
    const armed = a.weaponId !== 'fists';

    const desired = selectLocomotionTrigger({
      speedMps: a.speedMps,
      maxRunSpeed: a.maxRunSpeed,
      weaponId: a.weaponId,
      sprinting: a.sprinting,
      crouching: a.crouching,
    });
    const desiredAction = desired !== 'idle' ? actions.get(desired) : undefined;
    const usingRealClip = Boolean(desiredAction);

    setActiveClip(desiredAction ? desired : 'idle', 0.16);

    if (mixer) {
      if (desiredAction) {
        const speedScale =
          desired === 'run'
            ? 0.92 + move01 * 0.48
            : desired === 'walk_armed' && a.sprinting
              ? 1.55
              : a.crouching
                ? 0.72
                : 0.78 + move01 * 0.55;
        desiredAction.setEffectiveTimeScale(speedScale);
      }
      mixer.update(dt);
    }

    if (!usingRealClip) {
      resetPoseToRest();
    }

    if (bones.hips) {
      const bobMeters =
        move01 > 0.05 && a.grounded
          ? Math.abs(Math.sin(phase)) * (a.crouching ? 0.015 : 0.032) * move01
          : Math.max(0, breathe) * 0.004;
      const crouchDrop = a.crouching ? -0.2 : 0;
      bones.hips.position.y = hipsRestY + (bobMeters + crouchDrop) * hipsUnitToMeters;
    }

    wrapRef.updateMatrixWorld(false);
    wrapRef.getWorldQuaternion(_rootWorldQ);

    applyRootSpaceBoneRotation(
      bones.spine,
      restQuats.get(bones.spine ?? root),
      _rootWorldQ,
      (a.crouching ? 0.18 : armed && a.sprinting && move01 > 0.1 ? 0.12 : move01 * 0.05) + a.pitchRad * 0.14,
      sway * 0.02 * (1 - move01),
      0,
      usingRealClip,
    );
    applyRootSpaceBoneRotation(
      bones.chest,
      restQuats.get(bones.chest ?? root),
      _rootWorldQ,
      breathe * 0.015 + a.pitchRad * 0.16 - a.recoil01 * 0.05,
      0,
      0,
      usingRealClip,
    );
    applyRootSpaceBoneRotation(
      bones.head,
      restQuats.get(bones.head ?? root),
      _rootWorldQ,
      a.pitchRad * 0.16,
      Math.sin(a.elapsedSec * 0.72) * 0.045 * (1 - move01),
      0,
      usingRealClip,
    );

    const lElbow = bones.leftForeArm ?? findPrimaryChildBone(bones.leftArm);
    const lWrist = bones.leftHand ?? findPrimaryChildBone(bones.leftForeArm);
    const rElbow = bones.rightForeArm ?? findPrimaryChildBone(bones.rightArm);
    const rWrist = bones.rightHand ?? findPrimaryChildBone(bones.rightForeArm);

    if (!usingRealClip) {
      if (!a.grounded) {
        applyRootSpaceBoneRotation(bones.leftUpLeg, restQuats.get(bones.leftUpLeg ?? root), _rootWorldQ, -0.42, 0, 0, false);
        applyRootSpaceBoneRotation(bones.leftLeg, restQuats.get(bones.leftLeg ?? root), _rootWorldQ, 0.65, 0, 0, false);
        applyRootSpaceBoneRotation(bones.rightUpLeg, restQuats.get(bones.rightUpLeg ?? root), _rootWorldQ, 0.2, 0, 0, false);
        applyRootSpaceBoneRotation(bones.rightLeg, restQuats.get(bones.rightLeg ?? root), _rootWorldQ, 0.42, 0, 0, false);
      } else if (move01 > 0.05) {
        const swing = Math.sin(phase) * 0.5 * move01;
        const leftKnee = Math.max(0, Math.sin(phase + 0.52)) * 0.62 * move01;
        const rightKnee = Math.max(0, -Math.sin(phase + 0.52)) * 0.62 * move01;
        applyRootSpaceBoneRotation(bones.leftUpLeg, restQuats.get(bones.leftUpLeg ?? root), _rootWorldQ, -swing, 0, 0, false);
        applyRootSpaceBoneRotation(bones.rightUpLeg, restQuats.get(bones.rightUpLeg ?? root), _rootWorldQ, swing, 0, 0, false);
        applyRootSpaceBoneRotation(bones.leftLeg, restQuats.get(bones.leftLeg ?? root), _rootWorldQ, leftKnee, 0, 0, false);
        applyRootSpaceBoneRotation(bones.rightLeg, restQuats.get(bones.rightLeg ?? root), _rootWorldQ, rightKnee, 0, 0, false);
      } else if (a.crouching) {
        applyRootSpaceBoneRotation(bones.leftUpLeg, restQuats.get(bones.leftUpLeg ?? root), _rootWorldQ, -0.48, 0, 0, false);
        applyRootSpaceBoneRotation(bones.leftLeg, restQuats.get(bones.leftLeg ?? root), _rootWorldQ, 0.82, 0, 0, false);
        applyRootSpaceBoneRotation(bones.rightUpLeg, restQuats.get(bones.rightUpLeg ?? root), _rootWorldQ, -0.48, 0, 0, false);
        applyRootSpaceBoneRotation(bones.rightLeg, restQuats.get(bones.rightLeg ?? root), _rootWorldQ, 0.82, 0, 0, false);
      }

      if (armed) {
        const lift = a.ads ? 0.36 : 0;
        const kick = a.recoil01 * 0.14;
        aimBoneTowardCharacterDir(bones.rightArm, rElbow, modelRootRef, -0.18, -0.78 + lift * 0.35 + kick, 0.62, 1.0);
        aimBoneTowardCharacterDir(bones.rightForeArm, rWrist, modelRootRef, 0.14, -0.14 + lift + kick, 0.98, 1.0);
        aimBoneTowardCharacterDir(bones.leftArm, lElbow, modelRootRef, 0.22, -0.68 + lift * 0.3, 0.7, 1.0);
        aimBoneTowardCharacterDir(bones.leftForeArm, lWrist, modelRootRef, -0.48, -0.06 + lift, 0.87, 1.0);
      } else {
        const armSwing = move01 > 0.05 ? Math.sin(phase) * 0.35 * move01 : 0;
        aimBoneTowardCharacterDir(bones.leftArm, lElbow, modelRootRef, 0.16, -0.98, 0.05 + armSwing, 1.0);
        aimBoneTowardCharacterDir(bones.leftForeArm, lWrist, modelRootRef, 0.06, -0.95, 0.28 + Math.max(0, armSwing), 1.0);
        aimBoneTowardCharacterDir(bones.rightArm, rElbow, modelRootRef, -0.16, -0.98, 0.05 - armSwing, 1.0);
        aimBoneTowardCharacterDir(bones.rightForeArm, rWrist, modelRootRef, -0.06, -0.95, 0.28 + Math.max(0, -armSwing), 1.0);
      }
    } else if (armed && (desired === 'walk_armed' || a.ads || a.recoil01 > 0.01)) {
      const lift = a.ads ? 0.38 : 0;
      const kick = a.recoil01 * 0.16;
      const holdBlend = a.ads ? 0.96 : 0.86;
      aimBoneTowardCharacterDir(bones.rightArm, rElbow, modelRootRef, -0.18, -0.76 + lift * 0.35 + kick, 0.62, holdBlend);
      aimBoneTowardCharacterDir(bones.rightForeArm, rWrist, modelRootRef, 0.14, -0.1 + lift + kick, 0.98, holdBlend);
      aimBoneTowardCharacterDir(bones.leftArm, lElbow, modelRootRef, 0.22, -0.66 + lift * 0.3, 0.72, holdBlend);
      aimBoneTowardCharacterDir(bones.leftForeArm, lWrist, modelRootRef, -0.46, -0.02 + lift, 0.88, holdBlend);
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
        if (modelRootRef) mixer.uncacheRoot(modelRootRef);
        mixer = null;
        actions.clear();
      }
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !(obj instanceof THREE.SkinnedMesh)) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    },
  };
}
