import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Exact asset slots for the requested asphalt road and desert landscape GLB models.
 * Relative `./models/...` URLs resolve cleanly with Vite `base: './'` on both Vercel and Capacitor Android APK builds.
 *
 * IMPORTANT: Neither `american_road.glb` nor `desert_landscape.glb` is currently uploaded in `public/models/`.
 * Keep both `HAS_*_GLB = false` until the `.glb` files exist on disk so there are ZERO 404 console errors.
 * Flipping either flag to `true` after uploading activates loading, Box3 normalization, material tuning, and raycast grounding.
 */
export const AMERICAN_ROAD_GLB_URL = './models/american_road.glb';
export const HAS_AMERICAN_ROAD_GLB = false;

export const DESERT_LANDSCAPE_GLB_URL = './models/desert_landscape.glb';
export const HAS_DESERT_LANDSCAPE_GLB = false;

export interface NormalizedWorldGlbAsset {
  scene: THREE.Group;
  size: THREE.Vector3;
  meshes: THREE.Mesh[];
}

export interface Box3NormalizationResult {
  scale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  normalizedWidth: number;
  normalizedHeight: number;
  normalizedDepth: number;
}

/**
 * Pure normalization math for centering X/Z, grounding the lowest vertex flush at y = 0 (or targetY),
 * and scaling a raw GLB mesh to cover a desired horizontal span.
 */
export function computeBox3Normalization(
  minY: number,
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  centerX: number,
  centerZ: number,
  targetSpanX?: number,
  targetBaseY = 0,
): Box3NormalizationResult {
  const safeX = Math.max(sizeX, 1e-4);
  const scale = targetSpanX && targetSpanX > 0 ? targetSpanX / safeX : 1;
  return {
    scale,
    offsetX: -centerX * scale,
    offsetY: targetBaseY - minY * scale,
    offsetZ: -centerZ * scale,
    normalizedWidth: sizeX * scale,
    normalizedHeight: sizeY * scale,
    normalizedDepth: sizeZ * scale,
  };
}

let roadPromise: Promise<NormalizedWorldGlbAsset> | null = null;
let desertPromise: Promise<NormalizedWorldGlbAsset> | null = null;

function optimizeWorldMaterial(mat: THREE.Material, isRoad: boolean, maxAnisotropy: number): void {
  if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
    const sm = mat as THREE.MeshStandardMaterial;
    sm.roughness = isRoad
      ? Math.max(0.84, Math.min(0.98, sm.roughness ?? 0.94))
      : Math.max(0.86, Math.min(0.98, sm.roughness ?? 0.94));
    sm.metalness = isRoad ? Math.min(0.08, sm.metalness ?? 0.02) : Math.min(0.05, sm.metalness ?? 0.0);
    if (isRoad) {
      sm.polygonOffset = true;
      sm.polygonOffsetFactor = -3;
      sm.polygonOffsetUnits = -3;
    }
    if (sm.map) sm.map.anisotropy = Math.min(4, maxAnisotropy);
    if (sm.normalMap) sm.normalMap.anisotropy = Math.min(4, maxAnisotropy);
    if (sm.roughnessMap) sm.roughnessMap.anisotropy = Math.min(4, maxAnisotropy);
    sm.needsUpdate = true;
  }
}

function loadWorldAsset(
  url: string,
  label: string,
  isRoad: boolean,
  targetSpanX?: number,
  targetBaseY = 0,
  maxAnisotropy = 4,
): Promise<NormalizedWorldGlbAsset> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const norm = computeBox3Normalization(
          box.min.y,
          size.x,
          size.y,
          size.z,
          center.x,
          center.z,
          targetSpanX,
          targetBaseY,
        );
        root.scale.setScalar(norm.scale);
        root.position.set(norm.offsetX, norm.offsetY, norm.offsetZ);
        root.updateMatrixWorld(true);

        const meshes: THREE.Mesh[] = [];
        root.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.receiveShadow = true;
            mesh.castShadow = false;
            meshes.push(mesh);
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const mat of mats) {
              if (mat) optimizeWorldMaterial(mat, isRoad, maxAnisotropy);
            }
          }
        });

        const outSize = new THREE.Vector3(norm.normalizedWidth, norm.normalizedHeight, norm.normalizedDepth);
        console.log(
          `[GLB Loaded] ${url} (${label}) — size=(${outSize.x.toFixed(1)}m x ${outSize.y.toFixed(1)}m x ${outSize.z.toFixed(1)}m), meshes=${meshes.length}`,
        );
        resolve({ scene: root, size: outSize, meshes });
      },
      undefined,
      (err) => {
        console.error(`[GLB Error] Failed to load ${url}:`, err);
        reject(err);
      },
    );
  });
}

export function loadAmericanRoadGlb(maxAnisotropy = 4): Promise<NormalizedWorldGlbAsset> | null {
  if (!HAS_AMERICAN_ROAD_GLB || typeof window === 'undefined') return null;
  if (!roadPromise) {
    roadPromise = loadWorldAsset(AMERICAN_ROAD_GLB_URL, 'american_road', true, undefined, 0.08, maxAnisotropy).catch(
      (err) => {
        roadPromise = null;
        throw err;
      },
    );
  }
  return roadPromise;
}

export function loadDesertLandscapeGlb(
  targetSpanX = 16200,
  maxAnisotropy = 4,
): Promise<NormalizedWorldGlbAsset> | null {
  if (!HAS_DESERT_LANDSCAPE_GLB || typeof window === 'undefined') return null;
  if (!desertPromise) {
    desertPromise = loadWorldAsset(
      DESERT_LANDSCAPE_GLB_URL,
      'desert_landscape',
      false,
      targetSpanX,
      0,
      maxAnisotropy,
    ).catch((err) => {
      desertPromise = null;
      throw err;
    });
  }
  return desertPromise;
}

/**
 * Reusable zero-allocation downward raycaster against loaded `desert_landscape.glb` / `american_road.glb` meshes.
 * Falls back cleanly to analytical height when GLBs aren't loaded yet.
 */
export class RoadAndDesertSurfaceSampler {
  private desertMeshes: THREE.Mesh[] = [];
  private roadMeshes: THREE.Mesh[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly origin = new THREE.Vector3();
  private readonly down = new THREE.Vector3(0, -1, 0);

  registerDesertMeshes(meshes: THREE.Mesh[]): void {
    this.desertMeshes = meshes;
  }

  registerRoadMeshes(meshes: THREE.Mesh[]): void {
    this.roadMeshes = meshes;
  }

  hasGlbSurfaces(): boolean {
    return this.desertMeshes.length > 0 || this.roadMeshes.length > 0;
  }

  sampleSurfaceHeight(x: number, z: number, fallbackY: number): { y: number; surface: 'asphalt' | 'sand' | null } {
    if (!this.hasGlbSurfaces()) {
      return { y: fallbackY, surface: null };
    }
    this.origin.set(x, 220, z);
    this.raycaster.set(this.origin, this.down);
    this.raycaster.far = 420;

    if (this.roadMeshes.length > 0) {
      const roadHits = this.raycaster.intersectObjects(this.roadMeshes, false);
      if (roadHits.length > 0) {
        return { y: roadHits[0].point.y, surface: 'asphalt' };
      }
    }
    if (this.desertMeshes.length > 0) {
      const desertHits = this.raycaster.intersectObjects(this.desertMeshes, false);
      if (desertHits.length > 0) {
        return { y: desertHits[0].point.y, surface: 'sand' };
      }
    }
    return { y: fallbackY, surface: null };
  }

  clear(): void {
    this.desertMeshes = [];
    this.roadMeshes = [];
  }
}

/**
 * Safely disposes geometries, materials, and embedded textures on an Object3D subtree
 * to avoid GPU memory leaks on mobile Android WebGL (Capacitor APK).
 */
export function disposeWorldGlbObject(root: THREE.Object3D): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTexs = new Set<THREE.Texture>();

  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
      disposedGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat || disposedMats.has(mat)) continue;
      disposedMats.add(mat);
      const sm = mat as THREE.MeshStandardMaterial;
      for (const tex of [sm.map, sm.normalMap, sm.roughnessMap, sm.metalnessMap, sm.bumpMap, sm.emissiveMap]) {
        if (tex && !disposedTexs.has(tex)) {
          disposedTexs.add(tex);
          tex.dispose();
        }
      }
      mat.dispose();
    }
  });
}
