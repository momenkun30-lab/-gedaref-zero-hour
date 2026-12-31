import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createContactShadow, type VehicleRig } from './models';
import type { ProceduralTexturePack } from './textures';
import { extractMatchingComponents } from './glbSplitUtils';

const MODEL_URL = './models/ukrainian_varta_imv.glb';

let cachedScene: THREE.Group | null = null;
let loadPromise: Promise<THREE.Group> | null = null;

function loadVartaGltf(): Promise<THREE.Group> {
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
 * Builds the Ukrainian Varta IMV armored MRAP from `public/models/ukrainian_varta_imv.glb`:
 * - Keeps the ORIGINAL interior (`salon.0`) 100% untouched (ZERO fake cockpit/gauges added!).
 * - Extracts the REAL original steering wheel inside `Object_17` so it turns physically when steering.
 * - Splits & mounts all 4 REAL wheels (`Object_19..22`) flush on the ground (`y = 0`), spinning & steering cleanly.
 * - Mounts the REAL native roof machine gun (`kulemet.0` + `kulemet.1`) on `turretPivot` so it aims & fires!
 */
export function buildVartaImvRig(texPack: ProceduralTexturePack): VehicleRig {
  const group = new THREE.Group();
  group.name = 'UkrainianVartaIMV';

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'VartaBody';
  group.add(bodyGroup);

  // Soft contact shadow directly grounded beneath the heavy armored MRAP
  const shadow = createContactShadow(texPack, 3.2, 7.8, 0.56);
  shadow.position.set(0, 0.04, 0.35);
  group.add(shadow);

  // Native wheel geometry measured directly from Object_19..22 (in grounded -Z forward frame)
  const wheelRadius = 0.73;
  const wheelPositions = {
    fl: { lx: -1.16, lz: -2.01 },
    fr: { lx: 1.18, lz: -2.01 },
    rl: { lx: -1.17, lz: 2.62 },
    rr: { lx: 1.16, lz: 2.62 },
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

  // Native roof turret pivot (mounts real `kulemet.0` + `kulemet.1` MG once GLB loads!)
  const turretPivot = new THREE.Group();
  turretPivot.name = 'VartaRoofTurret';
  turretPivot.position.set(0.06, 4.05, -0.05);
  turretPivot.userData.baseZ = -0.05;
  bodyGroup.add(turretPivot);

  // Real steering wheel pivot (mounted inside bodyGroup once extracted from Object_17!)
  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.name = 'VartaSteeringWheel';

  const headlightMats: THREE.MeshStandardMaterial[] = [];
  const brakeLightMats: THREE.MeshStandardMaterial[] = [];
  const reverseLightMats: THREE.MeshStandardMaterial[] = [];
  const markerLightMats: THREE.MeshStandardMaterial[] = [];
  const headlightCones: THREE.Mesh[] = [];

  // Subtle volumetric headlight beams mounted at Varta lamp height (-Z forward)
  const coneGeo = new THREE.ConeGeometry(2.1, 13.0, 14, 1, true);
  coneGeo.rotateX(Math.PI / 2);
  coneGeo.translate(0, 0, -6.5);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff3cf,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  for (const sx of [-0.96, 0.96]) {
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(sx, 1.72, -3.15);
    cone.visible = false;
    bodyGroup.add(cone);
    headlightCones.push(cone);
  }

  // Minimal placeholder visible only for the brief moment while the GLB streams
  const placeholder = new THREE.Mesh(
    new THREE.BoxGeometry(2.55, 2.7, 6.8),
    new THREE.MeshStandardMaterial({ color: 0x5c5b49, roughness: 0.72, metalness: 0.25 }),
  );
  placeholder.position.set(0, 1.85, 0.2);
  placeholder.castShadow = true;
  bodyGroup.add(placeholder);

  loadVartaGltf()
    .then((sourceScene) => {
      const modelRoot = sourceScene.clone(true);
      modelRoot.name = 'VartaGLB';

      // Staging frame at identity so all worldToLocal/Box3 math is immune to vehicle world pose
      const staging = new THREE.Group();
      staging.add(modelRoot);
      staging.updateMatrixWorld(true);

      const seenMats = new Map<THREE.Material, THREE.Material>();
      const wheelMeshes: Record<'fl' | 'fr' | 'rl' | 'rr', THREE.Mesh | null> = {
        fl: null,
        fr: null,
        rl: null,
        rr: null,
      };
      const turretMeshes: THREE.Mesh[] = [];
      let salonDashMesh: THREE.Mesh | null = null;

      modelRoot.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = true;
        obj.receiveShadow = true;

        // Clone geometry if this mesh might be modified per vehicle instance (steering wheel split)
        if (obj.name === 'Object_17') {
          obj.geometry = obj.geometry.clone();
          salonDashMesh = obj;
        }

        // Map original wheel meshes directly (in native Y-up space after Sketchfab_model matrix)
        if (obj.name === 'Object_20') wheelMeshes.fl = obj;
        else if (obj.name === 'Object_22') wheelMeshes.fr = obj;
        else if (obj.name === 'Object_19') wheelMeshes.rl = obj;
        else if (obj.name === 'Object_21') wheelMeshes.rr = obj;
        else if (obj.name === 'Object_5' || obj.name === 'Object_6') turretMeshes.push(obj);

        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const clonedMats = mats.map((raw) => {
          if (!(raw instanceof THREE.MeshStandardMaterial)) return raw;
          const existing = seenMats.get(raw);
          if (existing) return existing;
          const mat = raw.clone();
          seenMats.set(raw, mat);
          const mn = (mat.name || '').toLowerCase();

          if (mn.includes('glass.001') || mn.includes('glass.002')) {
            // Front armored headlights
            mat.transparent = false;
            mat.opacity = 1;
            mat.emissive = new THREE.Color(0xfff1cc);
            mat.emissiveIntensity = 0.35;
            headlightMats.push(mat);
          } else if (mn === 'glass') {
            // Armored cabin windows — clear enough to see OUT from the real interior!
            mat.transparent = true;
            mat.opacity = 0.3;
            mat.roughness = 0.08;
            mat.metalness = 0.18;
            mat.depthWrite = false;
            mat.side = THREE.DoubleSide;
          } else if (mn.includes('rear_light')) {
            mat.emissive = new THREE.Color(0xdc2626);
            mat.emissiveIntensity = 0.25;
            brakeLightMats.push(mat);
          } else if (mn.includes('wheel')) {
            mat.roughness = 0.85;
            mat.metalness = 0.08;
          } else if (mn.includes('kulemet')) {
            mat.roughness = 0.42;
            mat.metalness = 0.78;
            mat.envMapIntensity = 1.0;
          } else if (mn.includes('salon')) {
            mat.side = THREE.DoubleSide;
            mat.roughness = Math.max(mat.roughness, 0.58);
          } else {
            mat.roughness = Math.max(0.42, mat.roughness);
            mat.envMapIntensity = 0.9;
          }
          mat.needsUpdate = true;
          return mat;
        });

        obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
      });

      // Ground bottom of all 4 real wheels DEAD FLUSH at y = 0.00 (no floating!)
      const wheelBox = new THREE.Box3();
      for (const k of ['fl', 'fr', 'rl', 'rr'] as const) {
        if (wheelMeshes[k]) wheelBox.expandByObject(wheelMeshes[k]!);
      }
      const fallbackBox = wheelBox.isEmpty() ? new THREE.Box3().setFromObject(modelRoot) : wheelBox;
      const groundLift = Number.isFinite(fallbackBox.min.y) ? -fallbackBox.min.y : 1.9;
      modelRoot.position.y += groundLift;
      staging.updateMatrixWorld(true);

      // Compute exact wheel hub centers in staging local space
      const wheelCenters = new Map<'fl' | 'fr' | 'rl' | 'rr', THREE.Vector3>();
      for (const k of ['fl', 'fr', 'rl', 'rr'] as const) {
        const wm = wheelMeshes[k];
        if (!wm) continue;
        const wb = new THREE.Box3().setFromObject(wm);
        wheelCenters.set(k, wb.getCenter(new THREE.Vector3()));
      }

      // Compute roof MG pivot center in staging local space
      let turretCenter: THREE.Vector3 | null = null;
      if (turretMeshes.length > 0) {
        const tBox = new THREE.Box3();
        for (const tm of turretMeshes) tBox.expandByObject(tm);
        turretCenter = tBox.getCenter(new THREE.Vector3());
        // Anchor turret right on the mounting ring (slightly below gun center)
        turretCenter.y = tBox.min.y + 0.18;
      }

      // Extract the REAL original steering wheel inside `Object_17` (raw obj coords: rim=504t, airbag=322t)
      let steerWheelMesh: THREE.Mesh | null = null;
      let steerCenterStaging: THREE.Vector3 | null = null;
      if (salonDashMesh) {
        const sm = salonDashMesh as THREE.Mesh;
        steerWheelMesh = extractMatchingComponents(
          sm,
          (c) => {
            const cx = c.center.x;
            const cy = c.center.y;
            const cz = c.center.z;
            const tris = c.triIndices.length / 3;
            return (
              tris >= 280 &&
              tris <= 620 &&
              cx > -1.05 && cx < -0.55 &&
              cy > 0.85 && cy < 1.25 &&
              cz > 0.35 && cz < 0.75
            );
          },
          500,
        );
        if (steerWheelMesh) {
          // Place extracted steering wheel temporarily inside same parent to measure exact staging-space center
          sm.parent?.add(steerWheelMesh);
          staging.updateMatrixWorld(true);
          const swBox = new THREE.Box3().setFromObject(steerWheelMesh);
          steerCenterStaging = swBox.getCenter(new THREE.Vector3());
        }
      }

      // Mount into the live VehicleRig with bodyGroup rotation temporarily zeroed so axes stay exact
      const savedBodyRot = bodyGroup.rotation.clone();
      bodyGroup.rotation.set(0, 0, 0);
      bodyGroup.remove(placeholder);
      (placeholder.geometry as THREE.BufferGeometry).dispose();
      (placeholder.material as THREE.Material).dispose();
      bodyGroup.add(modelRoot);
      group.updateMatrixWorld(true);

      // Attach all 4 real wheels onto their exact hub pivots so they roll & steer cleanly
      const hubMap: Array<{ key: 'fl' | 'fr' | 'rl' | 'rr'; hub: THREE.Group; pivotPos: THREE.Vector3 }> = [
        { key: 'fl', hub: flSpin, pivotPos: frontLeftPivot.position },
        { key: 'fr', hub: frSpin, pivotPos: frontRightPivot.position },
        { key: 'rl', hub: rlSpin, pivotPos: rlSpin.position },
        { key: 'rr', hub: rrSpin, pivotPos: rrSpin.position },
      ];
      for (const { key, hub, pivotPos } of hubMap) {
        const wm = wheelMeshes[key];
        const wc = wheelCenters.get(key);
        if (!wm || !wc) continue;
        pivotPos.copy(wc);
        group.updateMatrixWorld(true);
        hub.attach(wm);
      }

      // Attach REAL native roof machine gun (`kulemet`) into rotating `turretPivot`
      if (turretCenter && turretMeshes.length > 0) {
        turretPivot.position.copy(turretCenter);
        turretPivot.userData.baseZ = turretCenter.z;
        group.updateMatrixWorld(true);
        for (const tm of turretMeshes) {
          turretPivot.attach(tm);
        }
      }

      // Attach REAL original steering wheel onto its tilted steering column axis inside `bodyGroup`
      if (steerWheelMesh && steerCenterStaging) {
        const columnHolder = new THREE.Group();
        columnHolder.position.copy(steerCenterStaging);
        // Match real Varta IMV steering column tilt (~36° tilted back toward driver)
        columnHolder.rotation.x = -0.62;
        bodyGroup.add(columnHolder);
        columnHolder.add(steeringWheelPivot);
        bodyGroup.updateMatrixWorld(true);
        steeringWheelPivot.attach(steerWheelMesh);
      }

      bodyGroup.rotation.copy(savedBodyRot);

      // Sync exact wheelPositions metadata for 4-wheel terrain sampling & rear tire tracks
      wheelPositions.fl = { lx: frontLeftPivot.position.x, lz: frontLeftPivot.position.z };
      wheelPositions.fr = { lx: frontRightPivot.position.x, lz: frontRightPivot.position.z };
      wheelPositions.rl = { lx: rlSpin.position.x, lz: rlSpin.position.z };
      wheelPositions.rr = { lx: rrSpin.position.x, lz: rrSpin.position.z };
    })
    .catch((err) => {
      console.warn('Failed to load Ukrainian Varta IMV GLB:', err);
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
    turretPivot,
    isTracked: false,
    trackWidth: 0.42,
    hasNativeInterior: true,
    driverEyeLocal: { x: -0.78, y: 2.86, z: -0.22 },
    steeringWheelPivot,
    steeringWheelAxis: 'z',
    nativeSteerMultiplier: 2.8,
    soundProfile: 'varta',
  };
}
