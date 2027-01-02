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
  retargetMixamoClipToSandSoldier,
  selectLocomotionTrigger,
} from './characterAnimations';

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
            `[GLB Loaded] ${MODEL_URL} — meshes: ${meshCount}, bones: ${boneCount}, cloning: SkeletonUtils.clone`,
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
  void loadSandSoldierGltf().catch(() => {});
  void loadAllCharacterAnimationsForTarget('soldier').catch(() => {});
}

interface SandBoneMap {
  [key: string]: THREE.Object3D | null;
  root: THREE.Object3D | null;
  pelvis: THREE.Object3D | null;
  spine: THREE.Object3D | null;
  chest: THREE.Object3D | null;
  neck: THREE.Object3D | null;
  head: THREE.Object3D | null;
  leftShoulder: THREE.Object3D | null;
  leftArm: THREE.Object3D | null;
  leftForeArm: THREE.Object3D | null;
  leftHand: THREE.Object3D | null;
  rightShoulder: THREE.Object3D | null;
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
 * Loads the Sand Soldier GLB (`public/models/sand_soldier_outdated.glb`) ONCE and clones cleanly
 * via `SkeletonUtils.clone` for ALL squad soldiers, enemy soldiers, and checkpoint guards.
 * - Retargets and caches the 3 uploaded Mixamo FBX clips onto `Bone..Bone.038`.
 * - Eliminates T-pose completely when idle (relaxed arms unarmed, natural gun hold armed).
 * - Boots stay strictly grounded flush on y = 0.00 on both desert sand and asphalt.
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
    leftHand: null,
    rightShoulder: null,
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
  const actions = new Map<LocomotionKey, THREE.AnimationAction>();
  let activeKey: LocomotionKey = 'idle';
  let hipsRestY = 0;
  let hipsUnitToMeters = 1;
  let wrapRef: THREE.Group | null = null;
  let modelRootRef: THREE.Group | null = null;
  let mixer: THREE.AnimationMixer | null = null;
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
    for (const k of Object.keys(bones)) {
      const b = bones[k];
      if (!b) continue;
      const rq = restQuats.get(b);
      if (rq) b.quaternion.copy(rq);
    }
  };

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
      const capture = (k: string) => {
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
      else if (n.startsWith('Bone.015_')) capture('leftHand');
      else if (n.startsWith('Bone.035_')) capture('rightShoulder');
      else if (n.startsWith('Bone.036_')) capture('rightArm');
      else if (n.startsWith('Bone.037_')) capture('rightForeArm');
      else if (n.startsWith('Bone.038_')) capture('rightHand');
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

    wrap.updateMatrixWorld(true);
    const restWorldQuats: Record<string, THREE.Quaternion> = {};
    for (const k of Object.keys(bones)) {
      const b = bones[k];
      if (!b) continue;
      const wq = new THREE.Quaternion();
      b.getWorldQuaternion(wq);
      restWorldQuats[k] = wq;
    }
    const parentRestWorldQ = new THREE.Quaternion();
    if (bones.root?.parent) {
      bones.root.parent.getWorldQuaternion(parentRestWorldQ);
    }

    mixer = new THREE.AnimationMixer(modelRoot);
    wrapRef = wrap;
    modelRootRef = modelRoot;
    root.add(wrap);
    loaded = true;

    void loadAllCharacterAnimationsForTarget('soldier').then((assets) => {
      if (disposed || !mixer) return;
      for (const asset of assets) {
        const trigger = asset.entry.trigger;
        if (trigger !== 'walk' && trigger !== 'walk_armed' && trigger !== 'run') continue;
        const baked = retargetMixamoClipToSandSoldier(
          asset,
          bones,
          restWorldQuats,
          parentRestWorldQ,
          asset.entry.stripHipsYaw !== false,
        );
        if (!baked || baked.tracks.length === 0) continue;
        const act = mixer.clipAction(baked);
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
    loadSandSoldierGltf()
      .then(initFromGltf)
      .catch((err) => {
        console.error(`[GLB Error] Failed to initialize Sand Soldier (${MODEL_URL}):`, err);
      });
  }

  const animateCustom = (a: SoldierAnimState) => {
    if (!loaded || !wrapRef || !modelRootRef) return;

    const dt = lastElapsed < 0 ? 0.016 : Math.min(0.05, Math.max(0, a.elapsedSec - lastElapsed));
    lastElapsed = a.elapsedSec;

    const move01 = Math.min(1, a.speedMps / Math.max(1, a.maxRunSpeed));
    const phaseRate = a.crouching ? 6.5 : 8.2 + move01 * 4.1;
    const phase = a.elapsedSec * phaseRate;
    const breathe = Math.sin(a.elapsedSec * 2.0);
    const sway = Math.sin(a.elapsedSec * 1.1);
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
            ? 0.92 + move01 * 0.45
            : desired === 'walk_armed' && a.sprinting
              ? 1.5
              : 0.78 + move01 * 0.55;
        desiredAction.setEffectiveTimeScale(speedScale);
      }
      mixer.update(dt);
    }

    if (!usingRealClip) {
      resetPoseToRest();
    }

    if (bones.root) {
      const bobMeters =
        move01 > 0.05 && a.grounded
          ? Math.abs(Math.sin(phase)) * 0.026 * move01
          : Math.max(0, breathe) * 0.005;
      bones.root.position.y = hipsRestY + bobMeters * hipsUnitToMeters;
    }

    wrapRef.updateMatrixWorld(false);
    wrapRef.getWorldQuaternion(_rootWorldQ);

    applyRootSpaceBoneRotation(
      bones.spine,
      restQuats.get(bones.spine ?? root),
      _rootWorldQ,
      (a.crouching ? 0.16 : move01 * 0.05) + a.pitchRad * 0.12,
      sway * 0.02 * (1 - move01),
      0,
      usingRealClip,
    );
    applyRootSpaceBoneRotation(
      bones.chest,
      restQuats.get(bones.chest ?? root),
      _rootWorldQ,
      breathe * 0.015,
      0,
      0,
      usingRealClip,
    );
    applyRootSpaceBoneRotation(
      bones.head,
      restQuats.get(bones.head ?? root),
      _rootWorldQ,
      Math.sin(a.elapsedSec * 1.05) * 0.03 * (1 - move01),
      Math.sin(a.elapsedSec * 0.68) * 0.065 * (1 - move01),
      0,
      usingRealClip,
    );

    const lElbow = bones.leftForeArm ?? findPrimaryChildBone(bones.leftArm);
    const lWrist = bones.leftHand ?? findPrimaryChildBone(bones.leftForeArm);
    const rElbow = bones.rightForeArm ?? findPrimaryChildBone(bones.rightArm);
    const rWrist = bones.rightHand ?? findPrimaryChildBone(bones.rightForeArm);

    if (!usingRealClip) {
      if (!a.grounded) {
        applyRootSpaceBoneRotation(bones.leftUpLeg, restQuats.get(bones.leftUpLeg ?? root), _rootWorldQ, -0.36, 0, 0, false);
        applyRootSpaceBoneRotation(bones.leftLeg, restQuats.get(bones.leftLeg ?? root), _rootWorldQ, 0.56, 0, 0, false);
        applyRootSpaceBoneRotation(bones.rightUpLeg, restQuats.get(bones.rightUpLeg ?? root), _rootWorldQ, 0.18, 0, 0, false);
        applyRootSpaceBoneRotation(bones.rightLeg, restQuats.get(bones.rightLeg ?? root), _rootWorldQ, 0.36, 0, 0, false);
      } else if (move01 > 0.05) {
        const swing = Math.sin(phase) * 0.44 * move01;
        const leftKnee = Math.max(0, Math.sin(phase + 0.48)) * 0.52 * move01;
        const rightKnee = Math.max(0, -Math.sin(phase + 0.48)) * 0.52 * move01;
        applyRootSpaceBoneRotation(bones.leftUpLeg, restQuats.get(bones.leftUpLeg ?? root), _rootWorldQ, -swing, 0, 0, false);
        applyRootSpaceBoneRotation(bones.rightUpLeg, restQuats.get(bones.rightUpLeg ?? root), _rootWorldQ, swing, 0, 0, false);
        applyRootSpaceBoneRotation(bones.leftLeg, restQuats.get(bones.leftLeg ?? root), _rootWorldQ, leftKnee, 0, 0, false);
        applyRootSpaceBoneRotation(bones.rightLeg, restQuats.get(bones.rightLeg ?? root), _rootWorldQ, rightKnee, 0, 0, false);
        applyRootSpaceBoneRotation(bones.leftFoot, restQuats.get(bones.leftFoot ?? root), _rootWorldQ, swing * 0.2, 0, 0, false);
        applyRootSpaceBoneRotation(bones.rightFoot, restQuats.get(bones.rightFoot ?? root), _rootWorldQ, -swing * 0.2, 0, 0, false);
      }

      if (armed) {
        const lift = a.ads ? 0.34 : 0;
        aimBoneTowardCharacterDir(bones.rightArm, rElbow, modelRootRef, -0.18, -0.78 + lift * 0.35, 0.62, 1.0);
        aimBoneTowardCharacterDir(bones.rightForeArm, rWrist, modelRootRef, 0.14, -0.14 + lift, 0.98, 1.0);
        aimBoneTowardCharacterDir(bones.leftArm, lElbow, modelRootRef, 0.22, -0.68 + lift * 0.3, 0.7, 1.0);
        aimBoneTowardCharacterDir(bones.leftForeArm, lWrist, modelRootRef, -0.48, -0.06 + lift, 0.87, 1.0);
      } else {
        const armSwing = move01 > 0.05 ? Math.sin(phase) * 0.32 * move01 : 0;
        aimBoneTowardCharacterDir(bones.leftArm, lElbow, modelRootRef, 0.16, -0.98, 0.05 + armSwing, 1.0);
        aimBoneTowardCharacterDir(bones.leftForeArm, lWrist, modelRootRef, 0.06, -0.95, 0.28 + Math.max(0, armSwing), 1.0);
        aimBoneTowardCharacterDir(bones.rightArm, rElbow, modelRootRef, -0.16, -0.98, 0.05 - armSwing, 1.0);
        aimBoneTowardCharacterDir(bones.rightForeArm, rWrist, modelRootRef, -0.06, -0.95, 0.28 + Math.max(0, -armSwing), 1.0);
      }
    } else if (armed && (desired === 'walk_armed' || a.ads)) {
      const lift = a.ads ? 0.36 : 0;
      const holdBlend = a.ads ? 0.96 : 0.85;
      aimBoneTowardCharacterDir(bones.rightArm, rElbow, modelRootRef, -0.18, -0.76 + lift * 0.35, 0.62, holdBlend);
      aimBoneTowardCharacterDir(bones.rightForeArm, rWrist, modelRootRef, 0.14, -0.1 + lift, 0.98, holdBlend);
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
