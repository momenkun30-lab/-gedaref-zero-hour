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
  gearGroup: THREE.Group;
  afterburner: THREE.Mesh;
  afterburners: THREE.Mesh[];
  /** Local-space alternating under-wing/pylon missile launch points (`-Z` forward). */
  hardpoints: THREE.Vector3[];
  /** Local-space cockpit eye position preserving native GLB interior (`cock.bmp`, `hud.bmp`, `GLASS`). */
  cockpitEyeOffset: THREE.Vector3;
  /** Smoothly animate landing gear from deployed (`1.0`) to stowed inside belly bays (`0.0`). */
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
  noseGearZ: number;
  mainGearX: number;
  mainGearZ: number;
  gearHeight: number;
  afterburnerOffsets: THREE.Vector3[];
  hardpoints: THREE.Vector3[];
  cockpitEye: THREE.Vector3;
  shadowW: number;
  shadowL: number;
}

const JET_SPECS: Record<JetModelVariant, JetSpec> = {
  f15e: {
    targetLength: 19.2,
    noseGearZ: -5.4,
    mainGearX: 1.85,
    mainGearZ: 1.15,
    gearHeight: 1.15,
    afterburnerOffsets: [new THREE.Vector3(-0.78, 2.02, 9.2), new THREE.Vector3(0.78, 2.02, 9.2)],
    hardpoints: [
      new THREE.Vector3(-3.8, 1.72, 0.2), // left outer pylon
      new THREE.Vector3(3.8, 1.72, 0.2),  // right outer pylon
      new THREE.Vector3(-2.35, 1.62, -0.4), // left inner pylon
      new THREE.Vector3(2.35, 1.62, -0.4),  // right inner pylon
      new THREE.Vector3(0, 1.38, -0.8),     // centerline pylon
    ],
    cockpitEye: new THREE.Vector3(0, 3.05, -4.35),
    shadowW: 13.5,
    shadowL: 19.5,
  },
  f2a: {
    targetLength: 15.6,
    noseGearZ: -4.2,
    mainGearX: 1.45,
    mainGearZ: 1.1,
    gearHeight: 1.05,
    afterburnerOffsets: [new THREE.Vector3(0, 1.82, 7.6)],
    hardpoints: [
      new THREE.Vector3(-4.15, 1.66, 1.05), // left wingtip/outer
      new THREE.Vector3(4.15, 1.66, 1.05),  // right wingtip/outer
      new THREE.Vector3(-2.55, 1.56, 0.35), // left mid pylon
      new THREE.Vector3(2.55, 1.56, 0.35),  // right mid pylon
    ],
    cockpitEye: new THREE.Vector3(0, 2.75, -3.55),
    shadowW: 11.4,
    shadowL: 16.0,
  },
  su57: {
    targetLength: 19.8,
    noseGearZ: -5.8,
    mainGearX: 2.05,
    mainGearZ: 1.25,
    gearHeight: 1.18,
    afterburnerOffsets: [new THREE.Vector3(-0.98, 2.06, 9.4), new THREE.Vector3(0.98, 2.06, 9.4)],
    hardpoints: [
      new THREE.Vector3(-4.4, 1.72, 0.8),  // left stealth wing pylon
      new THREE.Vector3(4.4, 1.72, 0.8),   // right stealth wing pylon
      new THREE.Vector3(-1.3, 1.42, -0.5), // left internal bay
      new THREE.Vector3(1.3, 1.42, -0.5),  // right internal bay
      new THREE.Vector3(-2.85, 1.62, 0.1), // left mid pylon
      new THREE.Vector3(2.85, 1.62, 0.1),  // right mid pylon
    ],
    cockpitEye: new THREE.Vector3(0, 3.12, -4.65),
    shadowW: 14.2,
    shadowL: 20.2,
  },
};

interface GearStrut {
  pivot: THREE.Group;
  foldAxis: 'x' | 'z';
  foldAngle: number;
  baseY: number;
}

function buildRetractableGear(spec: JetSpec): { gearGroup: THREE.Group; setGearProgress: (t: number) => void } {
  const gearGroup = new THREE.Group();
  gearGroup.name = 'RetractableLandingGear';
  const strutMat = new THREE.MeshStandardMaterial({ color: 0xb8bec6, roughness: 0.34, metalness: 0.78 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181a, roughness: 0.92, metalness: 0.06 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x8d959e, roughness: 0.3, metalness: 0.85 });

  const struts: GearStrut[] = [];

  const makeWheelAssembly = (radius: number, width: number, twin = false): THREE.Group => {
    const wg = new THREE.Group();
    const offsets = twin ? [-width * 0.85, width * 0.85] : [0];
    for (const ox of offsets) {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.x = ox;
      tire.castShadow = true;
      wg.add(tire);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, width + 0.02, 12), rimMat);
      rim.rotation.z = Math.PI / 2;
      rim.position.x = ox;
      wg.add(rim);
    }
    return wg;
  };

  // Nose landing gear — folds forward/up cleanly into nose bay
  const noseH = spec.gearHeight;
  const noseRadius = 0.24;
  const nosePivot = new THREE.Group();
  nosePivot.position.set(0, noseH, spec.noseGearZ);
  const noseStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, noseH - noseRadius, 10), strutMat);
  noseStrut.position.y = -(noseH - noseRadius) * 0.5;
  nosePivot.add(noseStrut);
  const noseDoor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.95), strutMat);
  noseDoor.position.set(0, -0.1, -0.1);
  nosePivot.add(noseDoor);
  const noseWheel = makeWheelAssembly(noseRadius, 0.14, true);
  noseWheel.position.y = -(noseH - noseRadius);
  nosePivot.add(noseWheel);
  gearGroup.add(nosePivot);
  struts.push({ pivot: nosePivot, foldAxis: 'x', foldAngle: Math.PI * 0.52, baseY: noseH });

  // Main left & right landing gear — fold inward/up into fuselage wing root bays
  const mainRadius = 0.34;
  for (const sx of [-1, 1]) {
    const mainPivot = new THREE.Group();
    mainPivot.position.set(sx * spec.mainGearX, noseH, spec.mainGearZ);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, noseH - mainRadius, 10), strutMat);
    strut.position.y = -(noseH - mainRadius) * 0.5;
    mainPivot.add(strut);
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.92, 8), strutMat);
    brace.position.set(-sx * 0.28, -0.45, 0.05);
    brace.rotation.z = sx * 0.55;
    mainPivot.add(brace);
    const wheel = makeWheelAssembly(mainRadius, 0.24, false);
    wheel.position.y = -(noseH - mainRadius);
    mainPivot.add(wheel);
    gearGroup.add(mainPivot);
    struts.push({ pivot: mainPivot, foldAxis: 'z', foldAngle: -sx * Math.PI * 0.53, baseY: noseH });
  }

  const setGearProgress = (rawT: number) => {
    const t = Math.max(0, Math.min(1, rawT));
    const stow = 1 - t;
    for (const s of struts) {
      if (s.foldAxis === 'x') {
        s.pivot.rotation.x = s.foldAngle * stow;
      } else {
        s.pivot.rotation.z = s.foldAngle * stow;
      }
      // Tuck slightly upward as struts finish rotating inside the belly bay
      s.pivot.position.y = s.baseY + stow * 0.28;
    }
    gearGroup.visible = t > 0.04;
  };

  setGearProgress(1);
  return { gearGroup, setGearProgress };
}

/**
 * Builds a real GLB fighter jet grounded flush at `y = 0` (`-Z` nose forward).
 * Preserves native cockpit meshes (`cock.bmp`, `hud.bmp`, `mirror.bmp`, `GLASS`, `PILOT`).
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

  // Articulated retractable landing gear (grounded flush at y = 0 when deployed!)
  const { gearGroup, setGearProgress } = buildRetractableGear(spec);
  group.add(gearGroup);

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
      const rawSize = new THREE.Vector3();
      rawFullBox.getCenter(rawCenter);
      rawFullBox.getSize(rawSize);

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
        // If cockpit/pilot sits at +Z relative to fuselage center, flip 180 deg around Y so nose faces -Z
        if (ckCenter.z > rawCenter.z) {
          orient.rotation.y = Math.PI;
        }
      }
      staging.add(orient);
      staging.updateMatrixWorld(true);

      // Normalize length cleanly & sit fuselage clearance nicely on top of landing gear (y = gearHeight * 0.65)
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
      // Offset Y so jet belly clears the deployed landing gear wheels smoothly right on the asphalt
      const groundOffset = spec.gearHeight * 0.65;
      orient.position.set(-finalCenter.x, -finalBox.min.y + groundOffset, -finalCenter.z);

      // Enhance materials while keeping native cockpit/HUD/glass textures untouched!
      orient.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = true;
        obj.receiveShadow = true;

        const enhance = (rawMat: THREE.Material): THREE.Material => {
          const m = rawMat.clone();
          if (m instanceof THREE.MeshStandardMaterial) {
            const tag = (m.name || '').toLowerCase();
            m.side = THREE.DoubleSide;
            if (/cock|hud|mirror|pilot/.test(tag)) {
              // Preserve native cockpit interior exactly!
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
        `[Jet GLB Ready] variant=${variant} src=${effectiveUrl}${isSu57Fallback ? ' (fallback until su57 uploaded)' : ''} len=${spec.targetLength}m`,
      );
    })
    .catch((err) => {
      console.error(`[GLB Error] Failed initializing fighter jet ${variant}:`, err);
    });

  return {
    variant,
    group,
    modelRoot,
    gearGroup,
    afterburner: primaryAfterburner,
    afterburners,
    hardpoints: spec.hardpoints.map((h) => h.clone()),
    cockpitEyeOffset: spec.cockpitEye.clone(),
    setGearProgress,
  };
}
