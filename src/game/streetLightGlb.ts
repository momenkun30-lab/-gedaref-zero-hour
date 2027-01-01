import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Exact path expected for the custom street light GLB model.
 * Note: `street_light.glb` is NOT yet uploaded in `public/models/`.
 * Flip `HAS_STREET_LIGHT_GLB = true` after upload to replace the InstancedMesh gooseneck poles automatically with zero 404s.
 */
export const STREET_LIGHT_GLB_URL = './models/street_light.glb';
export const HAS_STREET_LIGHT_GLB = false;

export interface StreetLightAsset {
  scene: THREE.Group;
  height: number;
}

let cachedPromise: Promise<StreetLightAsset> | null = null;

export function loadStreetLightGlb(): Promise<StreetLightAsset> | null {
  if (!HAS_STREET_LIGHT_GLB || typeof window === 'undefined') return null;
  if (cachedPromise) return cachedPromise;
  cachedPromise = new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      STREET_LIGHT_GLB_URL,
      (gltf) => {
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const size = new THREE.Vector3();
        box.getSize(size);
        const targetH = 9.2;
        const scale = targetH / Math.max(size.y, 0.1);
        gltf.scene.scale.setScalar(scale);
        gltf.scene.position.y = -box.min.y * scale;
        console.log(`[GLB Loaded] ${STREET_LIGHT_GLB_URL} — height normalized to ${targetH}m grounded=0.00`);
        resolve({ scene: gltf.scene, height: targetH });
      },
      undefined,
      (err) => {
        cachedPromise = null;
        console.error(`[GLB Error] Failed to load ${STREET_LIGHT_GLB_URL}:`, err);
        reject(err);
      },
    );
  });
  return cachedPromise;
}
