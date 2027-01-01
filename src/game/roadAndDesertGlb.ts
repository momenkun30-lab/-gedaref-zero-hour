import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Exact asset slots for the requested asphalt road and desert landscape GLB models.
 *
 * IMPORTANT: Neither file is currently uploaded in `public/models/`.
 * Keep both `HAS_*_GLB = false` until the `.glb` files exist on disk so there are ZERO 404 console errors.
 * Flipping a flag to `true` after uploading immediately activates the loader slot.
 */
export const AMERICAN_ROAD_GLB_URL = './models/american_road.glb';
export const HAS_AMERICAN_ROAD_GLB = false;

export const DESERT_LANDSCAPE_GLB_URL = './models/desert_landscape.glb';
export const HAS_DESERT_LANDSCAPE_GLB = false;

export interface NormalizedWorldGlbAsset {
  scene: THREE.Group;
  size: THREE.Vector3;
}

let roadPromise: Promise<NormalizedWorldGlbAsset> | null = null;
let desertPromise: Promise<NormalizedWorldGlbAsset> | null = null;

function loadWorldAsset(url: string, label: string): Promise<NormalizedWorldGlbAsset> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        root.position.y -= box.min.y;
        root.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.receiveShadow = true;
          }
        });
        console.log(
          `[GLB Loaded] ${url} (${label}) — size=(${size.x.toFixed(2)}m x ${size.y.toFixed(2)}m x ${size.z.toFixed(2)}m)`,
        );
        resolve({ scene: root, size });
      },
      undefined,
      (err) => {
        console.error(`[GLB Error] Failed to load ${url}:`, err);
        reject(err);
      },
    );
  });
}

export function loadAmericanRoadGlb(): Promise<NormalizedWorldGlbAsset> | null {
  if (!HAS_AMERICAN_ROAD_GLB || typeof window === 'undefined') return null;
  if (!roadPromise) {
    roadPromise = loadWorldAsset(AMERICAN_ROAD_GLB_URL, 'american_road').catch((err) => {
      roadPromise = null;
      throw err;
    });
  }
  return roadPromise;
}

export function loadDesertLandscapeGlb(): Promise<NormalizedWorldGlbAsset> | null {
  if (!HAS_DESERT_LANDSCAPE_GLB || typeof window === 'undefined') return null;
  if (!desertPromise) {
    desertPromise = loadWorldAsset(DESERT_LANDSCAPE_GLB_URL, 'desert_landscape').catch((err) => {
      desertPromise = null;
      throw err;
    });
  }
  return desertPromise;
}
