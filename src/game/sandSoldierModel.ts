import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { ProceduralTexturePack } from './textures';
import { createContactShadow } from './models';
import type { SoldierAnimState, SoldierRig } from './soldierModel';
import { applyRootSpaceBoneRotation } from './boneRigUtils';

const MODEL_URL = './models/sand_soldier_outdated.glb';

let cachedGltf: GLTF | null = null;
let loadPromise: Promise<GLTF> | null = null;

function loadSandSoldierGltf(): Promise<GLTF> {
  if (cachedGltf) return Promise.resolve(cachedGltf);
  if (!loadPromise) {
    loadPromise = new Promise<GLTF>((resolve, reject) => {
      const loader = new GLTFLoader();
      loader.load(
        MODEL_URL,
        (gltf) => {
          cachedGltf = gltf;
          let meshCount = 0;
          let boneCount = 0;
          gltf.scene.traverse((o) => {
            if (o instanceof THREE.Mesh || o instanceof THREE.SkinnedMesh) meshCount++;
            if (o instanceof THREE.Bone) boneCount++;
          });
          console.log(
            `[GLB Loaded] ${MODEL_URL} — meshes: ${meshCount}, bones: ${boneCount}, animations: [${gltf.animations.map((a) => `${a.name} (${a.duration.toFixed(2)}s)`).join(', ') || 'none — procedural root-space bone rig'}], cloning: SkeletonUtils.clone`,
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

// Eagerly begin streaming the AI soldier GLB on browser import so squad units display immediately
if (typeof window !== 'undefined') {
  void loadSandSoldierGltf().catch(() => {
    // Retried safely on rig creation
  });
}

interface SandBoneMap {
  root: THREE.Object3D | null;
  pelvis: THREE.Object3D | null;
  spine: THREE.Object3D | null;
  chest: THREE.Object3D | null;
  neck: THREE.Object3D | null;
  head: THREE.Object3D | null;
  leftShoulder: THREE.Object3D | null;
  leftArm: THREE.Object3D | null;
  leftForeArm: THREE.Object3D | null;
  rightShoulder: THREE.Object3D | null;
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
 * Loads the Sand Soldier GLB (`public/models/sand_soldier_outdated.glb`) ONCE and clones cleanly
 * via `SkeletonUtils.clone` for all squad & world soldiers.
 * - Preserves the exact uploaded geometry, armor, clothing, and PBR materials (zero boxy placeholders!)
 * - Normalized strictly to ~1.76m height with boots grounded flush at y = 0 (ZERO sinking into sand or asphalt!)
 * - Drives Bone.001..Bone.038 in true anatomical root-space axes (fixing the 90° pelvis twist!).
 */
export function buildSandSoldierRig(texPack: ProceduralTexturePack): SoldierRig {
  const root = new THREE.Group();
  root.name = 'SandSoldier_GLB';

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

  root.add(createContactShadow(texPack, 0.9, 0.9, 0.44));

  const bones: SandBoneMap = {
    root: null,
    pelvis: null,
    spine: null,
    chest: null,
    neck: null,
    head: null,
    leftShoulder: null,
    leftArm: null,
    leftForeArm: null,
    rightShoulder: null,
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
  let wrapRef: THREE.Group | null = null;
  let mixer: THREE.AnimationMixer | null = null;
  let lastElapsed = -1;
  let loaded = false;
  let disposed = false;

  const initFromGltf = (gltf: GLTF) => {
    if (disposed) return;
    const modelRoot = cloneSkinned(gltf.scene) as THREE.Group;
    modelRoot.name = 'SandSoldier_Instance';

    const wrap = new THREE.Group();
    wrap.add(modelRoot);
    wrap.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(wrap);
    const size = new THREE.Vector3();
    box.getSize(size);
    const targetHeight = 1.76;
    const scale = size.y > 0.01 ? targetHeight / size.y : 1;
    wrap.scale.setScalar(scale);
    wrap.updateMatrixWorld(true);

    // Seat boots strictly flush on y = 0.00 (never sinks into sand or asphalt!)
    const scaledBox = new THREE.Box3().setFromObject(wrap);
    if (Number.isFinite(scaledBox.min.y)) {
      wrap.position.y -= scaledBox.min.y;
    }

    modelRoot.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.SkinnedMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;
      }
      const n = obj.name || '';
      const capture = (k: keyof SandBoneMap) => {
        bones[k] = obj;
        restQuats.set(obj, obj.quaternion.clone());
      };
      if (n.startsWith('Bone_')) {
        capture('root');
        hipsRestY = obj.position.y;
      } else if (n.startsWith('Bone.001_')) capture('pelvis');
      else if (n.startsWith('Bone.002_')) capture('spine');
      else if (n.startsWith('Bone.003_')) capture('chest');
      else if (n.startsWith('Bone.004_')) capture('neck');
      else if (n.startsWith('Bone.005_')) capture('head');
      else if (n.startsWith('Bone.006_')) capture('leftShoulder');
      else if (n.startsWith('Bone.013_')) capture('leftArm');
      else if (n.startsWith('Bone.014_')) capture('leftForeArm');
      else if (n.startsWith('Bone.035_')) capture('rightShoulder');
      else if (n.startsWith('Bone.036_')) capture('rightArm');
      else if (n.startsWith('Bone.037_')) capture('rightForeArm');
      else if (n.startsWith('Bone.007_')) capture('leftUpLeg');
      else if (n.startsWith('Bone.008_')) capture('leftLeg');
      else if (n.startsWith('Bone.009_')) capture('leftFoot');
      else if (n.startsWith('Bone.010_')) capture('rightUpLeg');
      else if (n.startsWith('Bone.011_')) capture('rightLeg');
      else if (n.startsWith('Bone.012_')) capture('rightFoot');
    });

    if (bones.root) {
      const ws = new THREE.Vector3();
      bones.root.getWorldScale(ws);
      hipsUnitToMeters = ws.y > 1e-6 ? 1 / ws.y : 1;
    }

    if (gltf.animations && gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(modelRoot);
      const action = mixer.clipAction(gltf.animations[0]);
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.play();
    }

    wrapRef = wrap;
    root.add(wrap);
    loaded = true;
  };

  if (cachedGltf) {
    initFromGltf(cachedGltf);
  } else {
    loadSandSoldierGltf()
      .then(initFromGltf)
      .catch((err) => {
        console.error(`[GLB Error] Failed to initialize Sand Soldier (${MODEL_URL}):`, err);
      });
  }

  const animateCustom = (a: SoldierAnimState) => {
    if (!loaded || !wrapRef) return;

    const dt = lastElapsed < 0 ? 0.016 : Math.min(0.05, Math.max(0, a.elapsedSec - lastElapsed));
    lastElapsed = a.elapsedSec;
    if (mixer) mixer.update(dt);

    const move01 = Math.min(1, a.speedMps / Math.max(1, a.maxRunSpeed));
    const phaseRate = a.crouching ? 6.5 : 8.2 + move01 * 4.1;
    const phase = a.elapsedSec * phaseRate;
    const breathe = Math.sin(a.elapsedSec * 2.0);
    const sway = Math.sin(a.elapsedSec * 1.1);

    wrapRef.updateMatrixWorld(false);
    wrapRef.getWorldQuaternion(_rootWorldQ);

    // Subtle upward-biased bob so boots never push BELOW ground plane y = 0
    if (bones.root) {
      const bobMeters =
        move01 > 0.05 && a.grounded
          ? Math.abs(Math.sin(phase)) * 0.03 * move01
          : Math.max(0, breathe) * 0.007;
      bones.root.position.y = hipsRestY + bobMeters * hipsUnitToMeters;
    }

    // Anatomical torso breathing, weight shift & alert head look
    applyRootSpaceBoneRotation(
      bones.spine,
      restQuats.get(bones.spine ?? root),
      _rootWorldQ,
      (a.crouching ? 0.16 : move01 * 0.075) + a.pitchRad * 0.12,
      sway * 0.02 * (1 - move01),
      Math.sin(phase * 0.5) * 0.024 * move01 + sway * 0.012 * (1 - move01),
    );
    applyRootSpaceBoneRotation(
      bones.chest,
      restQuats.get(bones.chest ?? root),
      _rootWorldQ,
      breathe * 0.018,
      Math.sin(phase) * 0.05 * move01,
      0,
    );
    applyRootSpaceBoneRotation(bones.neck, restQuats.get(bones.neck ?? root), _rootWorldQ, a.pitchRad * 0.12, 0, 0);
    applyRootSpaceBoneRotation(
      bones.head,
      restQuats.get(bones.head ?? root),
      _rootWorldQ,
      Math.sin(a.elapsedSec * 1.05) * 0.035 * (1 - move01),
      Math.sin(a.elapsedSec * 0.68) * 0.07 * (1 - move01),
      0,
    );

    // Anatomical leg swing & knee flexion in TRUE root space (fixes 90° pelvis twist!)
    if (!a.grounded) {
      applyRootSpaceBoneRotation(bones.leftUpLeg, restQuats.get(bones.leftUpLeg ?? root), _rootWorldQ, -0.36, 0, 0);
      applyRootSpaceBoneRotation(bones.leftLeg, restQuats.get(bones.leftLeg ?? root), _rootWorldQ, 0.56, 0, 0);
      applyRootSpaceBoneRotation(bones.rightUpLeg, restQuats.get(bones.rightUpLeg ?? root), _rootWorldQ, 0.18, 0, 0);
      applyRootSpaceBoneRotation(bones.rightLeg, restQuats.get(bones.rightLeg ?? root), _rootWorldQ, 0.36, 0, 0);
    } else {
      const swing = Math.sin(phase) * 0.44 * move01;
      const leftKnee = Math.max(0, Math.sin(phase + 0.48)) * 0.52 * move01;
      const rightKnee = Math.max(0, -Math.sin(phase + 0.48)) * 0.52 * move01;
      applyRootSpaceBoneRotation(bones.leftUpLeg, restQuats.get(bones.leftUpLeg ?? root), _rootWorldQ, -swing, 0, 0);
      applyRootSpaceBoneRotation(bones.rightUpLeg, restQuats.get(bones.rightUpLeg ?? root), _rootWorldQ, swing, 0, 0);
      applyRootSpaceBoneRotation(bones.leftLeg, restQuats.get(bones.leftLeg ?? root), _rootWorldQ, leftKnee, 0, 0);
      applyRootSpaceBoneRotation(bones.rightLeg, restQuats.get(bones.rightLeg ?? root), _rootWorldQ, rightKnee, 0, 0);
      applyRootSpaceBoneRotation(bones.leftFoot, restQuats.get(bones.leftFoot ?? root), _rootWorldQ, swing * 0.2, 0, 0);
      applyRootSpaceBoneRotation(bones.rightFoot, restQuats.get(bones.rightFoot ?? root), _rootWorldQ, -swing * 0.2, 0, 0);
    }

    // Relaxed tactical arm carriage + natural counter-swing
    const armSwing = Math.sin(phase) * 0.3 * move01;
    applyRootSpaceBoneRotation(bones.leftArm, restQuats.get(bones.leftArm ?? root), _rootWorldQ, armSwing * 0.65 - 0.1, 0, 0.1);
    applyRootSpaceBoneRotation(bones.leftForeArm, restQuats.get(bones.leftForeArm ?? root), _rootWorldQ, -0.32 - Math.max(0, -armSwing) * 0.16, 0, 0);
    applyRootSpaceBoneRotation(bones.rightArm, restQuats.get(bones.rightArm ?? root), _rootWorldQ, -armSwing * 0.65 - 0.14, 0, -0.1);
    applyRootSpaceBoneRotation(bones.rightForeArm, restQuats.get(bones.rightForeArm ?? root), _rootWorldQ, -0.36 - Math.max(0, armSwing) * 0.16, 0, 0);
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
