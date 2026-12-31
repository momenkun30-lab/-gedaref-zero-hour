import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createContactShadow, type VehicleRig } from './models';
import type { ProceduralTexturePack } from './textures';
import { extractMatchingComponents } from './glbSplitUtils';

const MODEL_URL = './models/zaaz_s844w.glb';

let cachedScene: THREE.Group | null = null;
let loadPromise: Promise<THREE.Group> | null = null;

function loadZaazGltf(): Promise<THREE.Group> {
  if (cachedScene) return Promise.resolve(cachedScene);
  if (!loadPromise) {
    loadPromise = new Promise<THREE.Group>((resolve, reject) => {
      const loader = new GLTFLoader();
      loader.load(
        MODEL_URL,
        (gltf) => {
          cachedScene = gltf.scene;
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
 * Builds the classic Soviet ZaAZ-S844W vehicle from `public/models/zaaz_s844w.glb`:
 * - Keeps the ORIGINAL interior & dashboard 100% untouched (ZERO fake cockpit/steering wheel/gauges added!).
 * - Splits the 4 REAL road wheels from `Material__30` (keeping the 5th spare tire mounted on the rear door!).
 * - Extracts the REAL original steering wheel inside `Material__28` so it turns physically when steering.
 * - Replaces `KHR_materials_transmission` glass with fast crisp alpha glass for smooth mobile/SwiftShader FPS.
 * - Grounded dead flush at `y = 0.00` with authentic vintage Soviet 4-cylinder engine sound profile.
 */
export function buildZaazRig(texPack: ProceduralTexturePack): VehicleRig {
  const group = new THREE.Group();
  group.name = 'ZaAZ_S844W';

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'ZaazBody';
  group.add(bodyGroup);

  const shadow = createContactShadow(texPack, 2.05, 4.3, 0.48);
  shadow.position.set(0, 0.035, 0);
  group.add(shadow);

  // Exact ZaAZ wheel radius in meters (73.4cm diameter * 0.01 = 0.367m radius)
  const wheelRadius = 0.367;
  const wheelPositions = {
    fl: { lx: -0.75, lz: -0.94 },
    fr: { lx: 0.75, lz: -0.94 },
    rl: { lx: -0.75, lz: 1.4 },
    rr: { lx: 0.75, lz: 1.4 },
  };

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

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.name = 'ZaazSteeringWheel';

  const headlightMats: THREE.MeshStandardMaterial[] = [];
  const brakeLightMats: THREE.MeshStandardMaterial[] = [];
  const reverseLightMats: THREE.MeshStandardMaterial[] = [];
  const markerLightMats: THREE.MeshStandardMaterial[] = [];
  const headlightCones: THREE.Mesh[] = [];

  // Subtle classic halogen headlight cones (-Z forward)
  const coneGeo = new THREE.ConeGeometry(1.45, 9.5, 12, 1, true);
  coneGeo.rotateX(Math.PI / 2);
  coneGeo.translate(0, 0, -4.75);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffe9b5,
    transparent: true,
    opacity: 0.09,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  for (const sx of [-0.49, 0.49]) {
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(sx, 0.91, -1.46);
    cone.visible = false;
    bodyGroup.add(cone);
    headlightCones.push(cone);
  }

  // Brief placeholder while GLB streams
  const placeholder = new THREE.Mesh(
    new THREE.BoxGeometry(1.68, 1.35, 3.8),
    new THREE.MeshStandardMaterial({ color: 0x5f6b54, roughness: 0.65, metalness: 0.15 }),
  );
  placeholder.position.set(0, 0.85, 0.1);
  placeholder.castShadow = true;
  bodyGroup.add(placeholder);

  loadZaazGltf()
    .then((sourceScene) => {
      const modelRoot = sourceScene.clone(true);
      modelRoot.name = 'ZaazGLB';
      // GLB is exported in centimeters (+Y headlights); scale 0.01 & flip 180° around Y so headlights face -Z
      modelRoot.scale.setScalar(0.01);
      modelRoot.rotation.y = Math.PI;

      const staging = new THREE.Group();
      staging.add(modelRoot);
      staging.updateMatrixWorld(true);

      let bodyMesh: THREE.Mesh | null = null;
      let tireMesh: THREE.Mesh | null = null;

      modelRoot.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.geometry = obj.geometry.clone();

        const rawMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const mn = rawMat?.name || '';
        if (rawMat instanceof THREE.MeshStandardMaterial || rawMat instanceof THREE.MeshPhysicalMaterial) {
          const mat = rawMat.clone();
          if (mn === 'Material__31') {
            // Fast alpha glass + lamp lenses (eliminates costly KHR_materials_transmission second pass)
            if ('transmission' in mat) (mat as THREE.MeshPhysicalMaterial).transmission = 0;
            mat.transparent = true;
            mat.opacity = 0.78;
            mat.roughness = 0.14;
            mat.emissive = new THREE.Color(0xffe6aa);
            mat.emissiveIntensity = 0.25;
            mat.side = THREE.DoubleSide;
            headlightMats.push(mat);
            brakeLightMats.push(mat);
          } else if (mn === 'Material__30') {
            mat.roughness = 0.88;
            mat.metalness = 0.04;
            tireMesh = obj;
          } else if (mn === 'Material__28') {
            mat.roughness = 0.58;
            mat.metalness = 0.18;
            mat.side = THREE.DoubleSide;
            bodyMesh = obj;
          }
          mat.needsUpdate = true;
          obj.material = mat;
        }
      });

      // Extract the 4 road wheels from Material__30 while leaving the 5th spare tire mounted on the rear door!
      const wheelSplits: Record<'fl' | 'fr' | 'rl' | 'rr', THREE.Mesh | null> = {
        fl: null,
        fr: null,
        rl: null,
        rr: null,
      };
      if (tireMesh) {
        const tm = tireMesh as THREE.Mesh;
        const wheelDefs: Array<{ key: 'fl' | 'fr' | 'rl' | 'rr'; pred: (cx: number, cy: number, cz: number) => boolean }> = [
          // Raw cm coords before 180° Y flip: headlights at +Y (+94), rear at -Y (-140)
          // After 180° Y flip: raw (+X, +Y) -> (-X, -Z) = front-left (`fl`)
          { key: 'fl', pred: (cx, cy, cz) => cx > 55 && cy > 40 && cz > -55 },
          { key: 'fr', pred: (cx, cy, cz) => cx < -55 && cy > 40 && cz > -55 },
          { key: 'rl', pred: (cx, cy, cz) => cx > 55 && cy < -80 && cz > -55 },
          { key: 'rr', pred: (cx, cy, cz) => cx < -55 && cy < -80 && cz > -55 },
        ];
        for (const def of wheelDefs) {
          const w = extractMatchingComponents(tm, (c) => def.pred(c.center.x, c.center.y, c.center.z), 5);
          if (w) {
            tm.parent?.add(w);
            wheelSplits[def.key] = w;
          }
        }
      }

      // Extract the REAL original steering wheel inside Material__28 (centered at raw x=+44.7, y≈+9.3, z≈-115)
      let steerWheelMesh: THREE.Mesh | null = null;
      let steerCenterStaging: THREE.Vector3 | null = null;
      if (bodyMesh) {
        const bm = bodyMesh as THREE.Mesh;
        steerWheelMesh = extractMatchingComponents(
          bm,
          (c) => {
            const cx = c.center.x;
            const cy = c.center.y;
            const cz = c.center.z;
            const tris = c.triIndices.length / 3;
            return (
              tris >= 28 &&
              tris <= 200 &&
              cx > 35 && cx < 55 &&
              cy > 2 && cy < 20 &&
              cz > -128 && cz < -104 &&
              c.size.x < 48 && c.size.y < 36
            );
          },
          5,
        );
        if (steerWheelMesh) {
          bm.parent?.add(steerWheelMesh);
        }
      }

      // Ground bottom of the 4 road wheels DEAD FLUSH at y = 0.00!
      staging.updateMatrixWorld(true);
      const wheelBox = new THREE.Box3();
      for (const k of ['fl', 'fr', 'rl', 'rr'] as const) {
        if (wheelSplits[k]) wheelBox.expandByObject(wheelSplits[k]!);
      }
      const fallbackBox = wheelBox.isEmpty() ? new THREE.Box3().setFromObject(modelRoot) : wheelBox;
      const groundLift = Number.isFinite(fallbackBox.min.y) ? -fallbackBox.min.y : 0;
      modelRoot.position.y += groundLift;
      staging.updateMatrixWorld(true);

      const wheelCenters = new Map<'fl' | 'fr' | 'rl' | 'rr', THREE.Vector3>();
      for (const k of ['fl', 'fr', 'rl', 'rr'] as const) {
        const wm = wheelSplits[k];
        if (!wm) continue;
        wheelCenters.set(k, new THREE.Box3().setFromObject(wm).getCenter(new THREE.Vector3()));
      }
      if (steerWheelMesh) {
        steerCenterStaging = new THREE.Box3().setFromObject(steerWheelMesh).getCenter(new THREE.Vector3());
      }

      // Mount into live VehicleRig with bodyGroup rotation temporarily zeroed
      const savedBodyRot = bodyGroup.rotation.clone();
      bodyGroup.rotation.set(0, 0, 0);
      bodyGroup.remove(placeholder);
      (placeholder.geometry as THREE.BufferGeometry).dispose();
      (placeholder.material as THREE.Material).dispose();
      bodyGroup.add(modelRoot);
      group.updateMatrixWorld(true);

      const hubMap: Array<{ key: 'fl' | 'fr' | 'rl' | 'rr'; hub: THREE.Group; pivotPos: THREE.Vector3 }> = [
        { key: 'fl', hub: flSpin, pivotPos: frontLeftPivot.position },
        { key: 'fr', hub: frSpin, pivotPos: frontRightPivot.position },
        { key: 'rl', hub: rlSpin, pivotPos: rlSpin.position },
        { key: 'rr', hub: rrSpin, pivotPos: rrSpin.position },
      ];
      for (const { key, hub, pivotPos } of hubMap) {
        const wm = wheelSplits[key];
        const wc = wheelCenters.get(key);
        if (!wm || !wc) continue;
        pivotPos.copy(wc);
        group.updateMatrixWorld(true);
        hub.attach(wm);
      }

      if (steerWheelMesh && steerCenterStaging) {
        const columnHolder = new THREE.Group();
        columnHolder.position.copy(steerCenterStaging);
        // Classic ZaAZ tilted steering column (~34° toward driver)
        columnHolder.rotation.x = -0.59;
        bodyGroup.add(columnHolder);
        columnHolder.add(steeringWheelPivot);
        bodyGroup.updateMatrixWorld(true);
        steeringWheelPivot.attach(steerWheelMesh);
      }

      bodyGroup.rotation.copy(savedBodyRot);

      // Sync exact wheelPositions metadata for terrain grounding & rear tire tracks
      wheelPositions.fl = { lx: frontLeftPivot.position.x, lz: frontLeftPivot.position.z };
      wheelPositions.fr = { lx: frontRightPivot.position.x, lz: frontRightPivot.position.z };
      wheelPositions.rl = { lx: rlSpin.position.x, lz: rlSpin.position.z };
      wheelPositions.rr = { lx: rrSpin.position.x, lz: rrSpin.position.z };
    })
    .catch((err) => {
      console.warn('Failed to load ZaAZ-S844W GLB:', err);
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
    trackWidth: 0.19,
    hasNativeInterior: true,
    driverEyeLocal: { x: -0.45, y: 1.38, z: 0.42 },
    steeringWheelPivot,
    steeringWheelAxis: 'z',
    nativeSteerMultiplier: 3.0,
    soundProfile: 'zaaz',
  };
}
