import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

export type CharacterAnimTarget = 'commander' | 'soldier' | 'both';

export type CharacterAnimFormat = 'glb' | 'fbx';

export type CharacterAnimTrigger =
  | 'idle'
  | 'walk'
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
  /** Unique ID, e.g. 'commander_rifle_run' */
  id: string;
  /** Arabic label describing the animation */
  labelAr: string;
  /** Relative Vite/Capacitor-safe URL inside public/animations/, e.g. './animations/rifle_run.glb' */
  url: string;
  /** File format: 'glb' (recommended, smallest & fastest) or 'fbx' (Mixamo binary FBX) */
  format: CharacterAnimFormat;
  /** Which character model(s) receive this clip */
  target: CharacterAnimTarget;
  /** Gameplay state or action that plays this clip */
  trigger: CharacterAnimTrigger;
  /** True for continuous states (idle/walk/run), false for one-shot actions (reload/jump/melee/death) */
  loop: boolean;
  /** Optional Arabic note of the button/input that triggers the clip */
  buttonHintAr?: string;
  /** Cross-fade duration in seconds (default 0.18s) */
  fadeInSec?: number;
  /** Playback speed multiplier (default 1.0) */
  speed?: number;
  /** Strip horizontal X/Z root-motion from Hips so engine movement controls world position */
  inPlace?: boolean;
}

/**
 * Central registry of uploaded character animations.
 * Starts empty so ZERO 404 console errors occur before animation files are uploaded to `public/animations/`.
 * Each time a new `.glb` or `.fbx` animation is uploaded, register its entry here and bind it to the character's AnimationMixer.
 */
export const CHARACTER_ANIMATIONS: CharacterAnimationEntry[] = [];

const clipCache = new Map<string, Promise<THREE.AnimationClip | null>>();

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
 * Loads and caches a single `.glb` or `.fbx` animation clip from `public/animations/`.
 * Returns `null` on failure (never crashes the game loop).
 */
export function loadCharacterAnimationClip(entry: CharacterAnimationEntry): Promise<THREE.AnimationClip | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const existing = clipCache.get(entry.id);
  if (existing) return existing;

  const promise = new Promise<THREE.AnimationClip | null>((resolve) => {
    const finish = (clips: THREE.AnimationClip[]) => {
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
      resolve(clip);
    };

    const fail = (err: unknown) => {
      clipCache.delete(entry.id);
      console.error(`[Anim Error] Failed to load ${entry.url}:`, err);
      resolve(null);
    };

    if (entry.format === 'fbx') {
      const loader = new FBXLoader();
      loader.load(
        entry.url,
        (obj) => finish(obj.animations ?? []),
        undefined,
        fail,
      );
    } else {
      const loader = new GLTFLoader();
      loader.load(
        entry.url,
        (gltf) => finish(gltf.animations ?? []),
        undefined,
        fail,
      );
    }
  });

  clipCache.set(entry.id, promise);
  return promise;
}

export function clearCharacterAnimationCache(): void {
  clipCache.clear();
}
