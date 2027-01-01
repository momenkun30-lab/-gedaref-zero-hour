import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Real uploaded desert thatched hut GLB model (public/models/hut_with_thatched_pointed_roof.glb).
 * Lightweight: only 2 meshes / 2 materials (`Thatched_Roof_Material`, `Wall_Material`).
 */
export const THATCHED_HUT_GLB_URL = './models/hut_with_thatched_pointed_roof.glb';

export interface ThatchedHutAsset {
  prototype: THREE.Group;
  baseRadius: number;
  height: number;
}

let cachedPromise: Promise<ThatchedHutAsset> | null = null;

/**
 * Loads `hut_with_thatched_pointed_roof.glb` once, normalizes upright height,
 * centers X/Z, and grounds the bottom rim strictly flush at y = 0.00.
 */
export function loadThatchedHutGlb(): Promise<ThatchedHutAsset> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('No window environment for GLTFLoader'));
  }
  if (cachedPromise) return cachedPromise;

  cachedPromise = new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      THATCHED_HUT_GLB_URL,
      (gltf) => {
        const root = gltf.scene;
        root.updateMatrixWorld(true);

        const rawBox = new THREE.Box3().setFromObject(root);
        const rawSize = new THREE.Vector3();
        const rawCenter = new THREE.Vector3();
        rawBox.getSize(rawSize);
        rawBox.getCenter(rawCenter);

        // Normalize to a realistic Sudanese desert tukul / hut (~5.6m peak height)
        const targetHeight = 5.6;
        const scale = targetHeight / Math.max(rawSize.y, 0.1);
        root.scale.setScalar(scale);

        // Center horizontally on X/Z and seat the base strictly at y = 0.00
        root.position.set(
          -rawCenter.x * scale,
          -rawBox.min.y * scale,
          -rawCenter.z * scale,
        );
        root.updateMatrixWorld(true);

        // Preserve original textures & materials, tuned nicely for desert sunlight
        root.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const mat of mats) {
              if (mat && (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
                const sm = mat as THREE.MeshStandardMaterial;
                sm.side = THREE.DoubleSide;
                sm.roughness = Math.max(0.72, Math.min(0.96, sm.roughness ?? 0.9));
                sm.metalness = Math.min(0.08, sm.metalness ?? 0.0);
                if (sm.map) {
                  sm.map.anisotropy = 4;
                }
                sm.needsUpdate = true;
              }
            }
          }
        });

        // Wrap normalized root inside a clean prototype group
        const prototype = new THREE.Group();
        prototype.name = 'ThatchedHutPrototype';
        prototype.add(root);
        prototype.updateMatrixWorld(true);

        const normBox = new THREE.Box3().setFromObject(prototype);
        const normSize = new THREE.Vector3();
        normBox.getSize(normSize);
        // Tight cylindrical collision radius matching the mud wall base (slightly smaller than eaves overhang)
        const baseRadius = Math.max(1.25, Math.min(normSize.x, normSize.z) * 0.44);

        console.log(
          `[GLB Loaded] ${THATCHED_HUT_GLB_URL} — size=(${normSize.x.toFixed(2)}m x ${normSize.y.toFixed(2)}m x ${normSize.z.toFixed(2)}m), radius=${baseRadius.toFixed(2)}m, grounded=0.00`,
        );
        resolve({ prototype, baseRadius, height: normSize.y });
      },
      undefined,
      (err) => {
        cachedPromise = null;
        console.error(`[GLB Error] Failed to load ${THATCHED_HUT_GLB_URL}:`, err);
        reject(err);
      },
    );
  });

  return cachedPromise;
}

export interface BuildHutInstanceOptions {
  id: string;
  asset: ThatchedHutAsset;
  worldX: number;
  worldZ: number;
  groundY: number;
  scale?: number;
  rotY?: number;
  sinkEmbed?: number;
  castShadow?: boolean;
}

export interface HutInstanceResult {
  group: THREE.Group;
  radius: number;
  height: number;
}

/**
 * Instantiates a grounded thatched hut sharing cached geometries/materials.
 * `sinkEmbed` (default 0.14m) buries the bottom rim subtly into dune slopes so edges never float.
 */
export function buildThatchedHutInstance(opts: BuildHutInstanceOptions): HutInstanceResult {
  const s = opts.scale ?? 1.0;
  const sink = opts.sinkEmbed ?? 0.14;
  const group = opts.asset.prototype.clone(true);
  group.name = opts.id;
  group.scale.setScalar(s);
  group.rotation.y = opts.rotY ?? 0;
  group.position.set(opts.worldX, opts.groundY - sink, opts.worldZ);

  if (opts.castShadow === false) {
    group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = false;
      }
    });
  }

  return {
    group,
    radius: opts.asset.baseRadius * s,
    height: opts.asset.height * s,
  };
}
