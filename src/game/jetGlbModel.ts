import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ProceduralTexturePack } from './textures';
import { createContactShadow } from './models';
import type { JetModelVariant } from './aircraftSystems';

/**
 * Exact asset paths in `public/models/` (lowercase for Linux/Vercel case-sensitivity).
 * Note: `sukhoi_su-57_felon_-_fighter_jet_-_free.glb` is not yet uploaded in `public/models/`.
 * Flip `HAS_SU57_GLB = true` once that GLB is uploaded so it loads automatically with zero 404s.
 */
export const JET_GLB_URLS: Record<JetModelVariant, string> = {
  f15e: './models/jet_fighter.glb',
  f2a: './models/jasdf_f-2a_low_poly_model.glb',
  su57: './models/sukhoi_su-57_felon_-_fighter_jet_-_free.glb',
};

export const HAS_SU57_GLB = false;

export interface JetGlbRig {
  variant: JetModelVariant;
  group: THREE.Group;
  modelRoot: THREE.Group;
  afterburner: THREE.Mesh;
  afterburners: THREE.Mesh[];
  /** Local-space alternating under-wing/pylon missile launch points (`-Z` forward). */
  hardpoints: THREE.Vector3[];
  /** Local-space cockpit eye position preserving native GLB interior (`cock.bmp`, `hud.bmp`, `GLASS`). */
  cockpitEyeOffset: THREE.Vector3;
  /** Toggle/animate ONLY native GLB gear meshes if present (never adds fake procedural wheels). */
  setGearProgress: (t: number) => void;
}

const sceneCache = new Map<string, THREE.Group>();
const promiseCache = new Map<string, Promise<THREE.Group>>();

function loadJetGltf(url: string): Promise<THREE.Group> {
  const cached = sceneCache.get(url);
  if (cached) return Promise.resolve(cached);
  const existing = promiseCache.get(url);
  if (existing) return existing;

  const p = new Promise<THREE.Group>((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        sceneCache.set(url, gltf.scene);
        let meshCount = 0;
        gltf.scene.traverse((o) => {
          if (o instanceof THREE.Mesh) meshCount++;
        });
        console.log(`[GLB Loaded] ${url} — meshes: ${meshCount}, animations: ${gltf.animations.length}`);
        resolve(gltf.scene);
      },
      undefined,
      (err) => {
        promiseCache.delete(url);
        console.error(`[GLB Error] Failed to load ${url}:`, err);
        reject(err);
      },
    );
  });
  promiseCache.set(url, p);
  return p;
}

if (typeof window !== 'undefined') {
  void loadJetGltf(JET_GLB_URLS.f15e).catch(() => {});
  void loadJetGltf(JET_GLB_URLS.f2a).catch(() => {});
  if (HAS_SU57_GLB) {
    void loadJetGltf(JET_GLB_URLS.su57).catch(() => {});
  }
}

interface JetSpec {
  targetLength: number;
  afterburnerOffsets: THREE.Vector3[];
  hardpoints: THREE.Vector3[];
  cockpitEye: THREE.Vector3;
  shadowW: number;
  shadowL: number;
}

const JET_SPECS: Record<JetModelVariant, JetSpec> = {
  f15e: {
    targetLength: 19.2,
    afterburnerOffsets: [new THREE.Vector3(-0.78, 1.35, 9.2), new THREE.Vector3(0.78, 1.35, 9.2)],
    hardpoints: [
      new THREE.Vector3(-3.8, 1.12, 0.2), // left outer pylon
      new THREE.Vector3(3.8, 1.12, 0.2),  // right outer pylon
      new THREE.Vector3(-2.35, 1.02, -0.4), // left inner pylon
      new THREE.Vector3(2.35, 1.02, -0.4),  // right inner pylon
      new THREE.Vector3(0, 0.78, -0.8),     // centerline pylon
    ],
    cockpitEye: new THREE.Vector3(0, 2.35, -4.35),
    shadowW: 13.5,
    shadowL: 19.5,
  },
  f2a: {
    targetLength: 15.6,
    afterburnerOffsets: [new THREE.Vector3(0, 1.18, 7.6)],
    hardpoints: [
      new THREE.Vector3(-4.15, 1.04, 1.05), // left wingtip/outer
      new THREE.Vector3(4.15, 1.04, 1.05),  // right wingtip/outer
      new THREE.Vector3(-2.55, 0.94, 0.35), // left mid pylon
      new THREE.Vector3(2.55, 0.94, 0.35),  // right mid pylon
    ],
    cockpitEye: new THREE.Vector3(0, 2.15, -3.55),
    shadowW: 11.4,
    shadowL: 16.0,
  },
  su57: {
    targetLength: 19.8,
    afterburnerOffsets: [new THREE.Vector3(-0.98, 1.38, 9.4), new THREE.Vector3(0.98, 1.38, 9.4)],
    hardpoints: [
      new THREE.Vector3(-4.4, 1.12, 0.8),  // left stealth wing pylon
      new THREE.Vector3(4.4, 1.12, 0.8),   // right stealth wing pylon
      new THREE.Vector3(-1.3, 0.82, -0.5), // left internal bay
      new THREE.Vector3(1.3, 0.82, -0.5),  // right internal bay
      new THREE.Vector3(-2.85, 1.02, 0.1), // left mid pylon
      new THREE.Vector3(2.85, 1.02, 0.1),  // right mid pylon
    ],
    cockpitEye: new THREE.Vector3(0, 2.42, -4.65),
    shadowW: 14.2,
    shadowL: 20.2,
  },
};

/**
 * Builds a real GLB fighter jet grounded STRICTLY flush at `y = 0` on its own native wheels/geometry (`-Z` nose forward).
 * NO extra/fake landing gear meshes are added. Preserves native cockpit meshes (`cock.bmp`, `hud.bmp`, `mirror.bmp`, `GLASS`, `PILOT`).
 */
export function buildJetGlbRig(
  texPack: ProceduralTexturePack,
  variant: JetModelVariant,
  isEnemyTint = false,
): JetGlbRig {
  const spec = JET_SPECS[variant];
  const group = new THREE.Group();
  group.name = `FighterJet_${variant}`;

  const modelRoot = new THREE.Group();
  modelRoot.name = `JetModelRoot_${variant}`;
  group.add(modelRoot);

  // Subtle ground contact shadow matching wingspan/length
  const shadow = createContactShadow(texPack, spec.shadowW * 0.55, spec.shadowL * 0.65, 0.42);
  shadow.position.set(0, 0.05, 0);
  group.add(shadow);

  // Native landing gear meshes discovered inside the GLB itself (never synthesized!)
  const nativeGearMeshes: THREE.Object3D[] = [];
  const nativeGearBaseY = new Map<THREE.Object3D, number>();
  const setGearProgress = (rawT: number) => {
    const t = Math.max(0, Math.min(1, rawT));
    for (const gm of nativeGearMeshes) {
      gm.visible = t > 0.08;
      const baseY = nativeGearBaseY.get(gm) ?? gm.position.y;
      gm.position.y = baseY + (1 - t) * 0.35;
    }
  };

  // Twin or single afterburner exhaust cones
  const abMat = new THREE.MeshBasicMaterial({
    color: variant === 'su57' ? 0x60a5fa : 0xff9f1c,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const abGeo = new THREE.ConeGeometry(0.42, 3.8, 12, 1, true);
  abGeo.rotateX(-Math.PI / 2); // point flame backward (+Z)
  abGeo.translate(0, 0, 1.9);
  const afterburners: THREE.Mesh[] = [];
  for (const pos of spec.afterburnerOffsets) {
    const flame = new THREE.Mesh(abGeo, abMat);
    flame.position.copy(pos);
    flame.visible = false;
    group.add(flame);
    afterburners.push(flame);
  }
  const primaryAfterburner = afterburners[0];

  // Resolve real GLB URL (Su-57 gracefully borrows F-15E GLB with stealth dark gunmetal tint until uploaded — zero 404!)
  const effectiveUrl = variant === 'su57' && !HAS_SU57_GLB ? JET_GLB_URLS.f15e : JET_GLB_URLS[variant];
  const isSu57Fallback = variant === 'su57' && !HAS_SU57_GLB;

  loadJetGltf(effectiveUrl)
    .then((sourceScene) => {
      const cloned = sourceScene.clone(true);
      const staging = new THREE.Group();
      staging.add(cloned);
      staging.updateMatrixWorld(true);

      // Compute full box + detect cockpit/hud/pilot/glass center Z so nose ALWAYS points along -Z!
      const rawFullBox = new THREE.Box3().setFromObject(cloned);
      const rawCenter = new THREE.Vector3();
      rawFullBox.getCenter(rawCenter);

      const cockpitBox = new THREE.Box3();
      let hasCockpitRef = false;
      cloned.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const tag = ((mat?.name ?? '') + ' ' + obj.name).toLowerCase();
        if (/cock|hud|pilot|glass|mirror|canopy/.test(tag)) {
          cockpitBox.union(new THREE.Box3().setFromObject(obj));
          hasCockpitRef = true;
        }
      });

      const orient = new THREE.Group();
      orient.add(cloned);
      if (hasCockpitRef) {
        const ckCenter = new THREE.Vector3();
        cockpitBox.getCenter(ckCenter);
        if (ckCenter.z > rawCenter.z) {
          orient.rotation.y = Math.PI;
        }
      }
      staging.add(orient);
      staging.updateMatrixWorld(true);

      // Normalize length cleanly and ground the jet's NATIVE bottom/wheels strictly flush at y = 0.00!
      const orientedBox = new THREE.Box3().setFromObject(orient);
      const oSize = new THREE.Vector3();
      orientedBox.getSize(oSize);
      const lengthAxis = Math.max(oSize.z, 0.1);
      const scale = spec.targetLength / lengthAxis;
      orient.scale.setScalar(scale);
      staging.updateMatrixWorld(true);

      const finalBox = new THREE.Box3().setFromObject(orient);
      const finalCenter = new THREE.Vector3();
      finalBox.getCenter(finalCenter);
      orient.position.set(-finalCenter.x, -finalBox.min.y, -finalCenter.z);

      // Enhance materials while keeping native cockpit/HUD/glass textures untouched!
      // Also detect any native gear/wheel/strut meshes so setGearProgress animates only original parts.
      orient.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = true;
        obj.receiveShadow = true;

        const matRef = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const fullTag = ((matRef?.name ?? '') + ' ' + obj.name).toLowerCase();
        if (/gear|wheel|tire|tyre|strut|undercarriage|landing/.test(fullTag)) {
          nativeGearMeshes.push(obj);
          nativeGearBaseY.set(obj, obj.position.y);
        }

        const enhance = (rawMat: THREE.Material): THREE.Material => {
          const m = rawMat.clone();
          if (m instanceof THREE.MeshStandardMaterial) {
            const tag = (m.name || '').toLowerCase();
            m.side = THREE.DoubleSide;
            if (/cock|hud|mirror|pilot/.test(tag)) {
              if (tag.includes('hud')) {
                m.emissive = new THREE.Color(0x22c55e);
                m.emissiveIntensity = 0.65;
              }
              return m;
            }
            if (tag.includes('glass') || tag.includes('canopy')) {
              m.transparent = true;
              m.opacity = 0.36;
              m.roughness = 0.08;
              m.metalness = 0.65;
              return m;
            }
            m.roughness = Math.max(0.32, Math.min(0.72, m.roughness));
            m.metalness = Math.max(0.28, Math.min(0.78, m.metalness));
            if (isSu57Fallback) {
              m.color.multiply(new THREE.Color(0.58, 0.64, 0.72));
            } else if (isEnemyTint) {
              m.color.multiply(new THREE.Color(0.68, 0.62, 0.60));
            }
          }
          return m;
        };

        obj.material = Array.isArray(obj.material) ? obj.material.map(enhance) : enhance(obj.material);
      });

      modelRoot.add(orient);

      // Update cockpit camera eye directly from real cockpit mesh bounds if available
      if (hasCockpitRef) {
        modelRoot.updateMatrixWorld(true);
        const alignedCockpit = new THREE.Box3();
        modelRoot.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          const tag = ((mat?.name ?? '') + ' ' + obj.name).toLowerCase();
          if (/cock|hud|pilot/.test(tag)) {
            alignedCockpit.union(new THREE.Box3().setFromObject(obj));
          }
        });
        if (!alignedCockpit.isEmpty()) {
          const cc = new THREE.Vector3();
          alignedCockpit.getCenter(cc);
          spec.cockpitEye.set(cc.x, cc.y + 0.38, cc.z + 0.4);
        }
      }

      console.log(
        `[Jet GLB Ready] variant=${variant} src=${effectiveUrl}${isSu57Fallback ? ' (fallback until su57 uploaded)' : ''} nativeGearMeshes=${nativeGearMeshes.length} len=${spec.targetLength}m grounded=0.00`,
      );
    })
    .catch((err) => {
      console.error(`[GLB Error] Failed initializing fighter jet ${variant}:`, err);
    });

  return {
    variant,
    group,
    modelRoot,
    afterburner: primaryAfterburner,
    afterburners,
    hardpoints: spec.hardpoints.map((h) => h.clone()),
    cockpitEyeOffset: spec.cockpitEye.clone(),
    setGearProgress,
  };
}
