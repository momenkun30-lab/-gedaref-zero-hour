import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createContactShadow, type VehicleRig } from './models';
import type { ProceduralTexturePack } from './textures';

const MODEL_URL = './models/land_cruiser_2018.glb';

let cachedGltfScene: THREE.Group | null = null;
let loadPromise: Promise<THREE.Group> | null = null;

function loadLandCruiserGltf(): Promise<THREE.Group> {
  if (cachedGltfScene) return Promise.resolve(cachedGltfScene);
  if (!loadPromise) {
    loadPromise = new Promise<THREE.Group>((resolve, reject) => {
      const loader = new GLTFLoader();
      loader.load(
        MODEL_URL,
        (gltf) => {
          cachedGltfScene = gltf.scene;
          resolve(gltf.scene);
        },
        undefined,
        (err) => {
          loadPromise = null;
          reject(err);
        },
      );
    });
  }
  return loadPromise;
}

/**
 * Matches the 4 wheel sub-meshes in `land_cruiser_2018.glb`:
 * - `VRX_{0..3,5}`         -> right front (native +X, +Z)
 * - `VRX_{0..3,5}.001`     -> left front  (native -X, +Z)
 * - `VRX_{0..3,5}.002`     -> right rear  (native +X, -Z)
 * - `VRX_{0..3,5}.003`     -> left rear   (native -X, -Z)
 * After rotating the entire GLB 180deg around Y so front faces -Z:
 *   native (+X, +Z) -> (-X, -Z) = front-left (`fl`)
 *   native (-X, +Z) -> (+X, -Z) = front-right (`fr`)
 *   native (+X, -Z) -> (-X, +Z) = rear-left (`rl`)
 *   native (-X, -Z) -> (+X, +Z) = rear-right (`rr`)
 */
function classifyWheelSlot(nodeName: string): 'fl' | 'fr' | 'rl' | 'rr' | null {
  const m = nodeName.match(/VRX_[01235](\.00[123])?$/);
  if (!m) return null;
  const suffix = m[1] ?? '';
  if (suffix === '') return 'fl';
  if (suffix === '.001') return 'fr';
  if (suffix === '.002') return 'rl';
  if (suffix === '.003') return 'rr';
  return null;
}

/**
 * Builds a drivable 2018 Toyota Land Cruiser VXR `VehicleRig` backed by the
 * user's real `.glb` asset (`public/models/land_cruiser_2018.glb`), loaded
 * asynchronously so game boot stays instant.
 */
export function buildLandCruiserVxrRig(texPack: ProceduralTexturePack): VehicleRig {
  const group = new THREE.Group();
  group.name = 'ToyotaLandCruiserVXR2018';

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'LandCruiserBody';
  group.add(bodyGroup);

  // Soft contact shadow directly grounded beneath the SUV
  const shadow = createContactShadow(texPack, 2.45, 5.4, 0.5);
  shadow.position.set(0, 0.04, 0);
  group.add(shadow);

  // Exact real-world J200 Land Cruiser wheel geometry & axle positions (-Z forward)
  const wheelRadius = 0.413;
  const wheelPositions = {
    fl: { lx: -0.85, lz: -1.497 },
    fr: { lx: 0.85, lz: -1.497 },
    rl: { lx: -0.85, lz: 1.368 },
    rr: { lx: 0.85, lz: 1.368 },
  };

  // Steering pivots (front axle) & spinning wheel hubs (all 4 corners)
  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(wheelPositions.fl.lx, wheelRadius, wheelPositions.fl.lz);
  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(wheelPositions.fr.lx, wheelRadius, wheelPositions.fr.lz);
  group.add(frontLeftPivot, frontRightPivot);

  const flSpin = new THREE.Group();
  const frSpin = new THREE.Group();
  const rlSpin = new THREE.Group();
  const rrSpin = new THREE.Group();
  frontLeftPivot.add(flSpin);
  frontRightPivot.add(frSpin);
  rlSpin.position.set(wheelPositions.rl.lx, wheelRadius, wheelPositions.rl.lz);
  rrSpin.position.set(wheelPositions.rr.lx, wheelRadius, wheelPositions.rr.lz);
  group.add(rlSpin, rrSpin);

  const wheels: THREE.Object3D[] = [flSpin, frSpin, rlSpin, rrSpin];

  const headlightMats: THREE.MeshStandardMaterial[] = [];
  const brakeLightMats: THREE.MeshStandardMaterial[] = [];
  const reverseLightMats: THREE.MeshStandardMaterial[] = [];
  const markerLightMats: THREE.MeshStandardMaterial[] = [];
  const headlightCones: THREE.Mesh[] = [];

  // Volumetric headlight beams mounted at VXR front lamp height (-Z forward)
  const coneGeo = new THREE.ConeGeometry(1.75, 11.0, 14, 1, true);
  coneGeo.rotateX(Math.PI / 2);
  coneGeo.translate(0, 0, -5.5);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff3cf,
    transparent: true,
    opacity: 0.09,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  for (const sx of [-0.72, 0.72]) {
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(sx, 0.96, -2.35);
    cone.visible = false;
    bodyGroup.add(cone);
    headlightCones.push(cone);
  }

  // Minimal placeholder visible only while the GLB streams asynchronously
  const placeholder = new THREE.Mesh(
    new THREE.BoxGeometry(2.05, 1.55, 4.9),
    new THREE.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.45, metalness: 0.25 }),
  );
  placeholder.position.set(0, 1.05, 0);
  placeholder.castShadow = true;
  bodyGroup.add(placeholder);

  // Load real 2018 Toyota Land Cruiser VXR GLB asynchronously
  loadLandCruiserGltf()
    .then((sourceScene) => {
      const modelRoot = sourceScene.clone(true);
      modelRoot.name = 'LandCruiserGLB';
      // Flip 180° around Y so native +Z front (`toyotabadge`) faces VehicleRig -Z forward
      modelRoot.rotation.y = Math.PI;
      modelRoot.updateMatrixWorld(true);

      const wheelContainers: Record<'fl' | 'fr' | 'rl' | 'rr', THREE.Mesh[]> = {
        fl: [],
        fr: [],
        rl: [],
        rr: [],
      };

      const seenMats = new Map<THREE.Material, THREE.Material>();
      modelRoot.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = true;
        obj.receiveShadow = true;

        const slot = classifyWheelSlot(obj.name);
        if (slot) {
          wheelContainers[slot].push(obj);
        }

        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const clonedMats = mats.map((raw) => {
          if (!(raw instanceof THREE.MeshStandardMaterial)) return raw;
          const existing = seenMats.get(raw);
          if (existing) return existing;
          const mat = raw.clone();
          seenMats.set(raw, mat);
          const mn = (mat.name || '').toLowerCase();

          // Ensure mirrored left-side wheels and thin badges never vanish from back-face culling
          if (slot === 'fr' || slot === 'rr' || mn.includes('alpha') || mn.includes('glass') || mn.includes('badge')) {
            mat.side = THREE.DoubleSide;
          }

          if (mn.includes('carpaint')) {
            mat.roughness = Math.min(mat.roughness, 0.26);
            mat.metalness = Math.max(mat.metalness, 0.35);
            mat.envMapIntensity = 1.15;
          } else if (mn.includes('chrome') && !mn.includes('red') && !mn.includes('orange')) {
            mat.metalness = 0.92;
            mat.roughness = 0.14;
            mat.envMapIntensity = 1.25;
          } else if (mn.includes('glasstinted')) {
            mat.transparent = true;
            mat.opacity = 0.72;
            mat.roughness = 0.08;
            mat.metalness = 0.25;
            mat.envMapIntensity = 1.3;
          } else if (mn.includes('glassclear')) {
            mat.transparent = true;
            mat.opacity = 0.38;
            mat.roughness = 0.06;
            mat.metalness = 0.15;
            mat.depthWrite = false;
          } else if (mn.includes('tyres')) {
            mat.roughness = 0.88;
            mat.metalness = 0.04;
          } else if (mn.includes('lightcold.010') || mn.includes('tungsten')) {
            // Front headlights / DRLs
            mat.emissive = new THREE.Color(0xfff1cc);
            mat.emissiveIntensity = 0.25;
            headlightMats.push(mat);
          } else if (mn.includes('lightcold.011')) {
            // Rear reverse lamps
            mat.emissive = new THREE.Color(0xffffff);
            mat.emissiveIntensity = 0.05;
            reverseLightMats.push(mat);
          } else if (mn.includes('chromered') || mn.includes('squareredlight')) {
            // Rear tail / brake lamps
            mat.emissive = new THREE.Color(0xdc2626);
            mat.emissiveIntensity = 0.2;
            brakeLightMats.push(mat);
          } else if (mn.includes('chromeorange')) {
            // Amber turn/marker lamps
            mat.emissive = new THREE.Color(0xf59e0b);
            mat.emissiveIntensity = 0.12;
            markerLightMats.push(mat);
          }
          mat.needsUpdate = true;
          return mat;
        });

        obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
      });

      // Measure bounds & wheel hubs in a clean detached identity frame (immune to world position/yaw/pitch)
      const staging = new THREE.Group();
      staging.add(modelRoot);
      staging.updateMatrixWorld(true);

      const fullBox = new THREE.Box3().setFromObject(modelRoot);
      const center = fullBox.getCenter(new THREE.Vector3());
      const groundLift = Number.isFinite(fullBox.min.y) ? -fullBox.min.y : 0;
      modelRoot.position.x -= center.x;
      modelRoot.position.y += groundLift;
      staging.updateMatrixWorld(true);

      // Compute each wheel hub center in staging (local vehicle) space before attaching to live rig
      const slotMap: Array<{ key: 'fl' | 'fr' | 'rl' | 'rr'; hub: THREE.Group; pivotPos: THREE.Vector3 }> = [
        { key: 'fl', hub: flSpin, pivotPos: frontLeftPivot.position },
        { key: 'fr', hub: frSpin, pivotPos: frontRightPivot.position },
        { key: 'rl', hub: rlSpin, pivotPos: rlSpin.position },
        { key: 'rr', hub: rrSpin, pivotPos: rrSpin.position },
      ];

      const wheelCenters = new Map<'fl' | 'fr' | 'rl' | 'rr', THREE.Vector3>();
      for (const { key } of slotMap) {
        const meshes = wheelContainers[key];
        if (meshes.length === 0) continue;
        const wBox = new THREE.Box3();
        for (const wm of meshes) {
          wBox.expandByObject(wm);
        }
        wheelCenters.set(key, wBox.getCenter(new THREE.Vector3()));
      }

      // Now mount body & wheels into the live VehicleRig using exact local coordinates
      const savedBodyRot = bodyGroup.rotation.clone();
      bodyGroup.rotation.set(0, 0, 0);
      bodyGroup.remove(placeholder);
      (placeholder.geometry as THREE.BufferGeometry).dispose();
      (placeholder.material as THREE.Material).dispose();
      bodyGroup.add(modelRoot);
      group.updateMatrixWorld(true);

      for (const { key, hub, pivotPos } of slotMap) {
        const meshes = wheelContainers[key];
        const wCenter = wheelCenters.get(key);
        if (!wCenter || meshes.length === 0) continue;
        pivotPos.copy(wCenter);
        group.updateMatrixWorld(true);
        for (const wm of meshes) {
          hub.attach(wm);
        }
      }
      bodyGroup.rotation.copy(savedBodyRot);

      // Sync wheelPositions metadata from exact measured hubs
      wheelPositions.fl = { lx: frontLeftPivot.position.x, lz: frontLeftPivot.position.z };
      wheelPositions.fr = { lx: frontRightPivot.position.x, lz: frontRightPivot.position.z };
      wheelPositions.rl = { lx: rlSpin.position.x, lz: rlSpin.position.z };
      wheelPositions.rr = { lx: rrSpin.position.x, lz: rrSpin.position.z };
    })
    .catch((err) => {
      console.warn('Failed to load Land Cruiser VXR GLB:', err);
    });

  return {
    group,
    bodyGroup,
    frontLeftPivot,
    frontRightPivot,
    wheels,
    headlightMats,
    headlightCones,
    brakeLightMats,
    reverseLightMats,
    markerLightMats,
    wheelRadius,
    wheelPositions,
    isTracked: false,
    trackWidth: Math.abs(wheelPositions.fr.lx - wheelPositions.fl.lx),
  };
}
