import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

export type CharacterAnimTarget = 'commander' | 'soldier' | 'both';

export type CharacterAnimFormat = 'glb' | 'fbx';

export type CharacterAnimTrigger =
  | 'idle'
  | 'walk'
  | 'walk_armed'
  | 'run'
  | 'crouch'
  | 'jump'
  | 'reload'
  | 'fire'
  | 'melee'
  | 'hit'
  | 'death'
  | 'emote'
  | 'custom';

export interface CharacterAnimationEntry {
  /** Unique ID, e.g. 'shared_standard_run' */
  id: string;
  /** Arabic label describing the animation */
  labelAr: string;
  /** Relative Vite/Capacitor-safe URL inside public/animations/ */
  url: string;
  /** File format: 'glb' or 'fbx' (Mixamo binary FBX) */
  format: CharacterAnimFormat;
  /** Which character model(s) receive this clip */
  target: CharacterAnimTarget;
  /** Gameplay state or action that plays this clip */
  trigger: CharacterAnimTrigger;
  /** True for continuous states (idle/walk/run), false for one-shot actions */
  loop: boolean;
  /** Optional Arabic note of the button/input that triggers the clip */
  buttonHintAr?: string;
  /** Cross-fade duration in seconds (default 0.16s) */
  fadeInSec?: number;
  /** Playback speed multiplier (default 1.0) */
  speed?: number;
  /** Strip horizontal X/Z root-motion from Hips so engine movement controls world position */
  inPlace?: boolean;
  /** Remove yaw turn drift from Hips quaternion so turning walk clips move straight forward */
  stripHipsYaw?: boolean;
}

/**
 * Central registry of uploaded character animations inside `public/animations/`.
 * All 3 Mixamo binary FBX clips apply to EVERY humanoid character:
 * Commander (KSK Operator), Squad Soldiers, Enemy Soldiers, and Checkpoint Guards.
 */
export const CHARACTER_ANIMATIONS: CharacterAnimationEntry[] = [
  {
    id: 'shared_standard_run',
    labelAr: 'الجري',
    url: './animations/Standard%20Run.fbx',
    format: 'fbx',
    target: 'both',
    trigger: 'run',
    loop: true,
    inPlace: true,
    stripHipsYaw: true,
    fadeInSec: 0.16,
    speed: 1.0,
    buttonHintAr: 'زر الجري (الركض بدون سلاح أو سرعة عالية)',
  },
  {
    id: 'shared_walk_unarmed',
    labelAr: 'المشي',
    url: './animations/Walking%20Left%20Turn.fbx',
    format: 'fbx',
    target: 'both',
    trigger: 'walk',
    loop: true,
    inPlace: true,
    stripHipsYaw: true,
    fadeInSec: 0.16,
    speed: 1.0,
    buttonHintAr: 'تحريك العصا بدون سلاح',
  },
  {
    id: 'shared_walk_armed',
    labelAr: 'المشي مع السلاح',
    url: './animations/Walking.fbx',
    format: 'fbx',
    target: 'both',
    trigger: 'walk_armed',
    loop: true,
    inPlace: true,
    stripHipsYaw: true,
    fadeInSec: 0.16,
    speed: 1.0,
    buttonHintAr: 'تحريك العصا أثناء حمل السلاح',
  },
];

export interface LoadedAnimationAsset {
  entry: CharacterAnimationEntry;
  clip: THREE.AnimationClip;
  sourceRoot: THREE.Object3D | null;
}

const assetCache = new Map<string, Promise<LoadedAnimationAsset | null>>();
const bakedSandClipCache = new Map<string, THREE.AnimationClip>();

export function getAnimationsForTarget(
  target: 'commander' | 'soldier',
  registry: CharacterAnimationEntry[] = CHARACTER_ANIMATIONS,
): CharacterAnimationEntry[] {
  return registry.filter((entry) => entry.target === target || entry.target === 'both');
}

export function getAnimationByTrigger(
  target: 'commander' | 'soldier',
  trigger: CharacterAnimTrigger,
  registry: CharacterAnimationEntry[] = CHARACTER_ANIMATIONS,
): CharacterAnimationEntry | undefined {
  return getAnimationsForTarget(target, registry).find((entry) => entry.trigger === trigger);
}

/**
 * Normalizes Mixamo / Sketchfab / FBX bone names into a canonical lowercase key.
 * Examples:
 *  - 'mixamorig:Hips_01' -> 'hips'
 *  - 'mixamorig:LeftFoot_00' -> 'leftfoot'
 *  - 'mixamorig:RightForeArm_034' -> 'rightforearm'
 *  - 'mixamorigSpine1' -> 'spine1'
 */
export function normalizeBoneKey(name: string): string {
  return name
    .trim()
    .replace(/^mixamorig:?/i, '')
    .replace(/_\d+$/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
}

/**
 * Pure locomotion clip selector implementing the exact gameplay trigger rules:
 * - Stopped -> 'idle'
 * - Moving unarmed + sprint/high speed -> 'run' (`Standard Run.fbx`)
 * - Moving unarmed normal -> 'walk' (`Walking Left Turn.fbx`)
 * - Moving armed -> 'walk_armed' (`Walking.fbx`, sped up when sprinting)
 */
export function selectLocomotionTrigger(state: {
  speedMps: number;
  maxRunSpeed: number;
  weaponId: string;
  sprinting?: boolean;
  crouching?: boolean;
}): 'idle' | 'walk' | 'walk_armed' | 'run' {
  if (state.speedMps <= 0.15) return 'idle';
  const unarmed = state.weaponId === 'fists';
  const fastRun = Boolean(state.sprinting) || state.speedMps > Math.max(1, state.maxRunSpeed) * 0.62;
  if (unarmed) {
    return fastRun && !state.crouching ? 'run' : 'walk';
  }
  return 'walk_armed';
}

/**
 * Removes horizontal X/Z translation on Hips/Pelvis position tracks so characters play in-place
 * while game physics handles world movement without sliding or teleporting.
 */
export function stripHorizontalRootMotion(clip: THREE.AnimationClip): THREE.AnimationClip {
  const cloned = clip.clone();
  cloned.tracks = cloned.tracks.map((track) => {
    const isPos = track.name.endsWith('.position');
    const isHips = /hips|pelvis|mixamorig:?hips/i.test(track.name);
    if (!isPos || !isHips) return track;

    const values = new Float32Array(track.values.length);
    values.set(track.values);
    const baseX = values[0] ?? 0;
    const baseZ = values[2] ?? 0;
    for (let i = 0; i < values.length; i += 3) {
      values[i] = baseX;
      values[i + 2] = baseZ;
    }
    return new THREE.VectorKeyframeTrack(track.name, Array.from(track.times), Array.from(values));
  });
  return cloned;
}

/**
 * Removes yaw drift from a quaternion track (e.g., `Walking Left Turn.fbx` hips track)
 * so locomotion walks straight ahead along the rig's facing axis.
 */
function stripYawFromQuaternionValues(values: Float32Array | number[]): Float32Array {
  const out = new Float32Array(values.length);
  const q = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  for (let i = 0; i < values.length; i += 4) {
    q.set(values[i], values[i + 1], values[i + 2], values[i + 3]);
    euler.setFromQuaternion(q, 'YXZ');
    euler.y = 0;
    q.setFromEuler(euler);
    out[i] = q.x;
    out[i + 1] = q.y;
    out[i + 2] = q.z;
    out[i + 3] = q.w;
  }
  return out;
}

/**
 * Retargets a Mixamo FBX AnimationClip directly onto a Mixamo-hierarchy GLB skeleton
 * (such as `german_ksk_operator_-_rigged.glb` whose bone names carry Sketchfab suffixes like `_01.._065`).
 *
 * CRITICAL grounding protections:
 * - Drops ALL `.position` tracks (prevents cm-scale Mixamo `Hips.position` ~95cm from launching or sinking characters!)
 * - Drops ALL `.scale` tracks (prevents FBX unit mismatch from shrinking/stretching characters!)
 * - Optionally strips Hips yaw drift so turning walk clips move cleanly straight forward.
 */
export function retargetMixamoClipToSkeleton(
  clip: THREE.AnimationClip,
  targetBonesByCanonical: Map<string, THREE.Object3D>,
  options: { stripHipsYaw?: boolean } = {},
): THREE.AnimationClip {
  const outTracks: THREE.KeyframeTrack[] = [];

  for (const track of clip.tracks) {
    const dotIdx = track.name.lastIndexOf('.');
    if (dotIdx === -1) continue;
    const rawNodeName = track.name.slice(0, dotIdx);
    const property = track.name.slice(dotIdx + 1);

    if (property !== 'quaternion') continue;

    const canonical = normalizeBoneKey(rawNodeName);
    const targetBone = targetBonesByCanonical.get(canonical);
    if (!targetBone) continue;

    const times = Array.from(track.times);
    const values =
      options.stripHipsYaw && canonical === 'hips'
        ? Array.from(stripYawFromQuaternionValues(track.values))
        : Array.from(track.values);

    outTracks.push(new THREE.QuaternionKeyframeTrack(`${targetBone.name}.quaternion`, times, values));
  }

  return new THREE.AnimationClip(clip.name, clip.duration, outTracks);
}

interface SandRetargetItem {
  canonical: string;
  boneKey: string;
  targetName: string;
}

const SAND_RETARGET_ORDER: Array<{ canonical: string; boneKey: string }> = [
  { canonical: 'hips', boneKey: 'root' },
  { canonical: 'spine', boneKey: 'spine' },
  { canonical: 'spine1', boneKey: 'chest' },
  { canonical: 'neck', boneKey: 'neck' },
  { canonical: 'head', boneKey: 'head' },
  { canonical: 'leftshoulder', boneKey: 'leftShoulder' },
  { canonical: 'leftarm', boneKey: 'leftArm' },
  { canonical: 'leftforearm', boneKey: 'leftForeArm' },
  { canonical: 'rightshoulder', boneKey: 'rightShoulder' },
  { canonical: 'rightarm', boneKey: 'rightArm' },
  { canonical: 'rightforearm', boneKey: 'rightForeArm' },
  { canonical: 'leftupleg', boneKey: 'leftUpLeg' },
  { canonical: 'leftleg', boneKey: 'leftLeg' },
  { canonical: 'leftfoot', boneKey: 'leftFoot' },
  { canonical: 'rightupleg', boneKey: 'rightUpLeg' },
  { canonical: 'rightleg', boneKey: 'rightLeg' },
  { canonical: 'rightfoot', boneKey: 'rightFoot' },
];

/**
 * Retargets a Mixamo FBX AnimationClip onto the Sand Soldier (`sand_soldier_outdated.glb`)
 * whose bones use Blender naming (`Bone`, `Bone.001..Bone.038`) with different rest orientations.
 *
 * Uses exact top-down world-space rest-pose delta retargeting:
 *   deltaQ(t) = srcWorldQ(t) * inv(srcRestWorldQ)
 *   targetWorldQ(t) = deltaQ(t) * targetRestWorldQ
 *   targetLocalQ(t) = inv(targetParentWorldQ(t)) * targetWorldQ(t)
 *
 * Results are cached per animation ID so all squad/enemy/guard clones reuse the baked clip at zero cost!
 */
export function retargetMixamoClipToSandSoldier(
  asset: LoadedAnimationAsset,
  targetBoneMap: Record<string, THREE.Object3D | null>,
  targetRestWorldQuats: Record<string, THREE.Quaternion>,
  targetParentRestWorldQuat: THREE.Quaternion,
  stripHipsYaw = true,
): THREE.AnimationClip | null {
  const cacheKey = `sand:${asset.entry.id}`;
  const existing = bakedSandClipCache.get(cacheKey);
  if (existing) return existing;
  if (!asset.sourceRoot) return null;

  const srcRoot = asset.sourceRoot;
  const srcBones = new Map<string, THREE.Object3D>();
  const srcRestLocal = new Map<THREE.Object3D, THREE.Quaternion>();
  const srcRestWorld = new Map<string, THREE.Quaternion>();

  srcRoot.traverse((obj) => {
    srcRestLocal.set(obj, obj.quaternion.clone());
    const key = normalizeBoneKey(obj.name || '');
    if (key && !srcBones.has(key)) {
      srcBones.set(key, obj);
    }
  });

  srcRoot.updateMatrixWorld(true);
  for (const item of SAND_RETARGET_ORDER) {
    const sb = srcBones.get(item.canonical);
    if (!sb) continue;
    const wq = new THREE.Quaternion();
    sb.getWorldQuaternion(wq);
    srcRestWorld.set(item.canonical, wq);
  }

  const sampleTracks = asset.clip.tracks.filter((t) => t.name.endsWith('.quaternion'));
  const sampleClip = new THREE.AnimationClip(`${asset.clip.name}_sample`, asset.clip.duration, sampleTracks);
  const mixer = new THREE.AnimationMixer(srcRoot);
  const action = mixer.clipAction(sampleClip);
  action.play();

  const fps = 24;
  const duration = Math.max(0.1, asset.clip.duration);
  const frameCount = Math.max(2, Math.round(duration * fps) + 1);
  const times: number[] = [];

  const trackValues = new Map<string, number[]>();
  const activeMappings: SandRetargetItem[] = [];
  for (const item of SAND_RETARGET_ORDER) {
    const tb = targetBoneMap[item.boneKey];
    const sb = srcBones.get(item.canonical);
    if (tb && sb && srcRestWorld.has(item.canonical) && targetRestWorldQuats[item.boneKey]) {
      activeMappings.push({ canonical: item.canonical, boneKey: item.boneKey, targetName: tb.name });
      trackValues.set(tb.name, []);
    }
  }

  const tmpSrcWorld = new THREE.Quaternion();
  const tmpSrcRestInv = new THREE.Quaternion();
  const tmpDelta = new THREE.Quaternion();
  const tmpTargetWorld = new THREE.Quaternion();
  const tmpInvParent = new THREE.Quaternion();
  const tmpLocal = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  const simWorld = new Map<string, THREE.Quaternion>();
  const parentKeyOf: Record<string, string | null> = {
    root: null,
    spine: 'root',
    chest: 'spine',
    neck: 'chest',
    head: 'neck',
    leftShoulder: 'chest',
    leftArm: 'leftShoulder',
    leftForeArm: 'leftArm',
    rightShoulder: 'chest',
    rightArm: 'rightShoulder',
    rightForeArm: 'rightArm',
    leftUpLeg: 'root',
    leftLeg: 'leftUpLeg',
    leftFoot: 'leftLeg',
    rightUpLeg: 'root',
    rightLeg: 'rightUpLeg',
    rightFoot: 'rightLeg',
  };

  for (let f = 0; f < frameCount; f++) {
    const t = f === frameCount - 1 ? duration : (f / (frameCount - 1)) * duration;
    times.push(t);
    mixer.setTime(t);
    srcRoot.updateMatrixWorld(true);
    simWorld.clear();

    for (const m of activeMappings) {
      const sb = srcBones.get(m.canonical)!;
      const srcRest = srcRestWorld.get(m.canonical)!;
      const targetRest = targetRestWorldQuats[m.boneKey];

      sb.getWorldQuaternion(tmpSrcWorld);
      tmpSrcRestInv.copy(srcRest).invert();
      tmpDelta.copy(tmpSrcWorld).multiply(tmpSrcRestInv);

      if (stripHipsYaw && m.canonical === 'hips') {
        tmpEuler.setFromQuaternion(tmpDelta, 'YXZ');
        tmpEuler.y = 0;
        tmpDelta.setFromEuler(tmpEuler);
      }

      tmpTargetWorld.copy(tmpDelta).multiply(targetRest).normalize();

      const pKey = parentKeyOf[m.boneKey];
      const pWorld = (pKey && simWorld.get(pKey)) || targetParentRestWorldQuat;
      tmpInvParent.copy(pWorld).invert();
      tmpLocal.copy(tmpInvParent).multiply(tmpTargetWorld).normalize();

      simWorld.set(m.boneKey, tmpTargetWorld.clone());
      const arr = trackValues.get(m.targetName);
      if (arr) {
        arr.push(tmpLocal.x, tmpLocal.y, tmpLocal.z, tmpLocal.w);
      }
    }
  }

  mixer.stopAllAction();
  mixer.uncacheRoot(srcRoot);
  srcRoot.traverse((obj) => {
    const rq = srcRestLocal.get(obj);
    if (rq) obj.quaternion.copy(rq);
  });
  srcRoot.updateMatrixWorld(true);

  const finalTracks: THREE.KeyframeTrack[] = [];
  for (const m of activeMappings) {
    const vals = trackValues.get(m.targetName);
    if (vals && vals.length >= 8) {
      finalTracks.push(new THREE.QuaternionKeyframeTrack(`${m.targetName}.quaternion`, times, vals));
    }
  }

  const baked = new THREE.AnimationClip(asset.entry.id, duration, finalTracks);
  bakedSandClipCache.set(cacheKey, baked);
  return baked;
}

const _armPos = new THREE.Vector3();
const _childPos = new THREE.Vector3();
const _refWorldQ = new THREE.Quaternion();
const _parentWorldQ = new THREE.Quaternion();
const _parentWorldInv = new THREE.Quaternion();
const _deltaWorldQ = new THREE.Quaternion();
const _desiredWorldDir = new THREE.Vector3();
const _curWorldDir = new THREE.Vector3();
const _targetWorldQ = new THREE.Quaternion();
const _boneWorldQ = new THREE.Quaternion();

/**
 * Rotates a bone so the limb vector `bone -> childBone` aligns with a desired direction
 * expressed in the character's forward-facing reference space:
 *   +X = character left, +Y = character up, +Z = character chest-forward.
 *
 * Works regardless of whether the GLB's rest pose is T-pose, A-pose, or rolled 180°.
 */
export function aimBoneTowardCharacterDir(
  bone: THREE.Object3D | null,
  childBone: THREE.Object3D | null,
  refSpaceObj: THREE.Object3D,
  targetDirX: number,
  targetDirY: number,
  targetDirZ: number,
  blend = 1.0,
): void {
  if (!bone || !childBone || blend <= 0.001) return;

  refSpaceObj.updateMatrixWorld(true);
  bone.getWorldPosition(_armPos);
  childBone.getWorldPosition(_childPos);
  _curWorldDir.subVectors(_childPos, _armPos);
  if (_curWorldDir.lengthSq() < 1e-8) return;
  _curWorldDir.normalize();

  refSpaceObj.getWorldQuaternion(_refWorldQ);
  _desiredWorldDir.set(targetDirX, targetDirY, targetDirZ).normalize().applyQuaternion(_refWorldQ);

  _deltaWorldQ.setFromUnitVectors(_curWorldDir, _desiredWorldDir);
  bone.getWorldQuaternion(_boneWorldQ);
  _targetWorldQ.copy(_deltaWorldQ).multiply(_boneWorldQ).normalize();

  if (bone.parent) {
    bone.parent.getWorldQuaternion(_parentWorldQ);
    _parentWorldInv.copy(_parentWorldQ).invert();
    _targetWorldQ.premultiply(_parentWorldInv).normalize();
  }

  if (blend >= 0.999) {
    bone.quaternion.copy(_targetWorldQ);
  } else {
    bone.quaternion.slerp(_targetWorldQ, blend);
  }
  bone.updateMatrixWorld(false);
}

/**
 * Helper to find the direct child bone (e.g., elbow from shoulder, hand from elbow).
 */
export function findPrimaryChildBone(bone: THREE.Object3D | null): THREE.Object3D | null {
  if (!bone) return null;
  for (const ch of bone.children) {
    if (ch instanceof THREE.Bone) return ch;
  }
  return bone.children[0] ?? null;
}

/**
 * Validates that a registry list has relative `./animations/...` URLs and unique IDs.
 */
export function validateAnimationRegistry(registry: CharacterAnimationEntry[]): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const entry of registry) {
    if (seen.has(entry.id)) errors.push(`Duplicate animation id: ${entry.id}`);
    seen.add(entry.id);
    if (!entry.url.startsWith('./animations/')) {
      errors.push(`Animation URL must start with "./animations/": ${entry.url}`);
    }
    const ext = entry.url.split('.').pop()?.toLowerCase();
    if (ext !== entry.format) {
      errors.push(`Format mismatch for ${entry.id}: format=${entry.format}, ext=${ext}`);
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Loads and caches a single `.glb` or `.fbx` animation asset from `public/animations/`.
 * Returns `null` on failure (never crashes the game loop).
 */
export function loadCharacterAnimationAsset(entry: CharacterAnimationEntry): Promise<LoadedAnimationAsset | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const existing = assetCache.get(entry.id);
  if (existing) return existing;

  const promise = new Promise<LoadedAnimationAsset | null>((resolve) => {
    const finish = (clips: THREE.AnimationClip[], sourceRoot: THREE.Object3D | null) => {
      if (!clips || clips.length === 0) {
        console.warn(`[Anim Warning] No animation clips found in ${entry.url}`);
        resolve(null);
        return;
      }
      const raw = clips[0];
      const clip = entry.inPlace ? stripHorizontalRootMotion(raw) : raw;
      clip.name = entry.id;
      console.log(
        `[Anim Loaded] ${entry.url} (${entry.labelAr}) — target=${entry.target}, trigger=${entry.trigger}, duration=${clip.duration.toFixed(2)}s, tracks=${clip.tracks.length}`,
      );
      resolve({ entry, clip, sourceRoot });
    };

    const fail = (err: unknown) => {
      assetCache.delete(entry.id);
      console.error(`[Anim Error] Failed to load ${entry.url}:`, err);
      resolve(null);
    };

    if (entry.format === 'fbx') {
      const loader = new FBXLoader();
      loader.load(
        entry.url,
        (obj) => finish(obj.animations ?? [], obj),
        undefined,
        fail,
      );
    } else {
      const loader = new GLTFLoader();
      loader.load(
        entry.url,
        (gltf) => finish(gltf.animations ?? [], gltf.scene ?? null),
        undefined,
        fail,
      );
    }
  });

  assetCache.set(entry.id, promise);
  return promise;
}

export async function loadCharacterAnimationClip(entry: CharacterAnimationEntry): Promise<THREE.AnimationClip | null> {
  const asset = await loadCharacterAnimationAsset(entry);
  return asset?.clip ?? null;
}

export async function loadAllCharacterAnimationsForTarget(
  target: 'commander' | 'soldier',
): Promise<LoadedAnimationAsset[]> {
  const entries = getAnimationsForTarget(target);
  const results = await Promise.all(entries.map((entry) => loadCharacterAnimationAsset(entry)));
  return results.filter((a): a is LoadedAnimationAsset => a !== null);
}

export function clearCharacterAnimationCache(): void {
  assetCache.clear();
  bakedSandClipCache.clear();
}
