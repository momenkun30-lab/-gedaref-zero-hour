import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { ProceduralTexturePack } from './textures';
import { createContactShadow, type VehicleRig } from './models';

const MODEL_URL = './models/mrap_vehicle_3d_model.glb';

let cachedScene: THREE.Group | null = null;
let loadPromise: Promise<THREE.Group> | null = null;

function loadMrapGltf(): Promise<THREE.Group> {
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
 * Builds the new Armored MRAP from `public/models/mrap_vehicle_3d_model.glb`.
 * Placed BESIDE the existing Ukrainian Varta IMV (never replaces it!):
 * - Preserves 100% of its native 3D interior (`hasNativeInterior: true`, ZERO fake cockpit overlay)
 * - Adds real warm tactical interior dome lighting + dashboard accent illumination
 * - Drives its real skeletal wheel bones (steering + rolling) and roof M2 Browning MG turret joints
 * - Distinct `'mrap'` heavy armored diesel sound profile and grounded single-tire track width (`0.40m`)
 */
export function buildGlbMrapRig(texPack: ProceduralTexturePack): VehicleRig {
  const group = new THREE.Group();
  group.name = 'ArmoredMRAP_GLB';

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'ArmoredMrapBody';
  group.add(bodyGroup);

  const shadow = createContactShadow(texPack, 3.35, 7.6, 0.56);
  shadow.position.set(0, 0.04, 0.05);
  group.add(shadow);

  // Wheel centers measured from GLB skeleton after rotating +PI/2 around Y (local +X -> -Z forward)
  const wheelRadius = 0.67;
  const wheelPositions = {
    fl: { lx: -1.23, lz: -2.02 },
    fr: { lx: 1.23, lz: -2.02 },
    rl: { lx: -1.23, lz: 1.89 },
    rr: { lx: 1.23, lz: 1.89 },
  };

  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(wheelPositions.fl.lx, wheelRadius, wheelPositions.fl.lz);
  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(wheelPositions.fr.lx, wheelRadius, wheelPositions.fr.lz);
  group.add(frontLeftPivot, frontRightPivot);

  const turretPivot = new THREE.Group();
  turretPivot.name = 'MrapGlbRoofTurret';
  turretPivot.position.set(0, 3.01, -1.15);
  turretPivot.userData.baseZ = -1.15;
  bodyGroup.add(turretPivot);

  const headlightMats: THREE.MeshStandardMaterial[] = [];
  const brakeLightMats: THREE.MeshStandardMaterial[] = [];
  const reverseLightMats: THREE.MeshStandardMaterial[] = [];
  const markerLightMats: THREE.MeshStandardMaterial[] = [];
  const headlightCones: THREE.Mesh[] = [];

  // Headlight volumetric beams (-Z forward)
  const headMat = new THREE.MeshStandardMaterial({
    color: 0x3b3526,
    emissive: 0xfff3cf,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    toneMapped: false,
  });
  headlightMats.push(headMat);

  const coneGeo = new THREE.ConeGeometry(2.1, 13.5, 14, 1, true);
  coneGeo.rotateX(Math.PI / 2);
  coneGeo.translate(0, 0, -6.75);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff2cf,
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  for (const sx of [-1.05, 1.05]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), headMat);
    lens.position.set(sx, 1.48, -3.55);
    bodyGroup.add(lens);
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(sx, 1.46, -3.58);
    cone.visible = false;
    bodyGroup.add(cone);
    headlightCones.push(cone);
  }

  // Brake / rear tail light glow
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x350909,
    emissive: 0xff2222,
    emissiveIntensity: 0.9,
    roughness: 0.22,
    toneMapped: false,
  });
  brakeLightMats.push(brakeMat);
  for (const sx of [-1.08, 1.08]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.08), brakeMat);
    tl.position.set(sx, 1.42, 3.45);
    bodyGroup.add(tl);
  }

  // Interior Cabin Lighting (ensures native cabin & dashboard/controls are warmly & clearly illuminated!)
  const domeLight = new THREE.PointLight(0xffe1b0, 3.6, 5.2, 1.5);
  domeLight.position.set(0, 2.55, -0.35);
  bodyGroup.add(domeLight);

  const dashLight = new THREE.PointLight(0x52c7ff, 1.65, 2.8, 1.6);
  dashLight.position.set(-0.25, 2.02, -1.05);
  bodyGroup.add(dashLight);

  const rearCabinLight = new THREE.PointLight(0xffd28c, 2.1, 4.4, 1.6);
  rearCabinLight.position.set(0, 2.48, 1.2);
  bodyGroup.add(rearCabinLight);

  // Subtle ceiling dome lamp housing mesh
  const domeLampMat = new THREE.MeshStandardMaterial({
    color: 0xfff0d0,
    emissive: 0xffd58a,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    toneMapped: false,
  });
  const domeLamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.14), domeLampMat);
  domeLamp.position.set(0, 2.72, -0.35);
  bodyGroup.add(domeLamp);
  markerLightMats.push(domeLampMat);

  // Minimal placeholder while GLB streams
  const placeholder = new THREE.Mesh(
    new THREE.BoxGeometry(2.75, 2.6, 6.8),
    new THREE.MeshStandardMaterial({ color: 0x9b8a6d, roughness: 0.78, metalness: 0.2 }),
  );
  placeholder.position.set(0, 1.65, 0);
  placeholder.castShadow = true;
  bodyGroup.add(placeholder);

  // Live skeletal bone sync references populated on GLB load
  let flSteerBone: THREE.Object3D | null = null;
  let frSteerBone: THREE.Object3D | null = null;
  let flRollBones: THREE.Object3D[] = [];
  let frRollBones: THREE.Object3D[] = [];
  let rlRollBones: THREE.Object3D[] = [];
  let rrRollBones: THREE.Object3D[] = [];
  let m2YawBone: THREE.Object3D | null = null;
  let m2PitchBone: THREE.Object3D | null = null;
  const restQuats = new WeakMap<THREE.Object3D, THREE.Quaternion>();

  const captureRest = (obj: THREE.Object3D | null) => {
    if (obj && !restQuats.has(obj)) {
      restQuats.set(obj, obj.quaternion.clone());
    }
  };
  const applyLocalEulerDelta = (obj: THREE.Object3D | null, rx: number, ry: number, rz: number) => {
    if (!obj) return;
    const base = restQuats.get(obj);
    if (!base) return;
    _tmpEuler.set(rx, ry, rz, 'YXZ');
    _tmpQuat.setFromEuler(_tmpEuler);
    obj.quaternion.copy(base).multiply(_tmpQuat);
  };

  loadMrapGltf()
    .then((sourceScene) => {
      const modelRoot = cloneSkinned(sourceScene) as THREE.Group;
      modelRoot.name = 'MrapGLB_Root';

      // Align native +X forward -> -Z forward in Three.js vehicle frame
      const alignWrap = new THREE.Group();
      alignWrap.rotation.y = Math.PI / 2;
      alignWrap.add(modelRoot);

      // Ground bottom of tires strictly flush at y = 0.00
      alignWrap.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(alignWrap);
      if (Number.isFinite(box.min.y)) {
        alignWrap.position.y -= box.min.y;
      }

      modelRoot.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.SkinnedMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false; // prevents disappearing skinned chassis/wheels from camera angles
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          const clonedMats = mats.map((raw) => {
            if (raw instanceof THREE.MeshStandardMaterial) {
              const m = raw.clone();
              m.side = THREE.DoubleSide; // ensures interior cabin surfaces render cleanly from driver eye
              m.roughness = Math.max(0.45, m.roughness);
              return m;
            }
            return raw;
          });
          obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
        }

        const nm = obj.name || '';
        if (nm.includes('F_L_wheelRoot')) { flSteerBone = obj; captureRest(obj); }
        else if (nm.includes('F_R_wheelRoot')) { frSteerBone = obj; captureRest(obj); }
        else if (nm.includes('F_L_wheel_06') || nm.includes('F_L_tire_07')) { flRollBones.push(obj); captureRest(obj); }
        else if (nm.includes('F_R_wheel_09') || nm.includes('F_R_tire_010')) { frRollBones.push(obj); captureRest(obj); }
        else if (nm.includes('B_L_wheel_015') || nm.includes('B_L_tire_016')) { rlRollBones.push(obj); captureRest(obj); }
        else if (nm.includes('B_R_wheel_012') || nm.includes('B_R_tire_013')) { rrRollBones.push(obj); captureRest(obj); }
        else if (nm.includes('tripod_02')) { m2YawBone = obj; captureRest(obj); }
        else if (nm.includes('body_03')) { m2PitchBone = obj; captureRest(obj); }
      });

      bodyGroup.add(alignWrap);
      placeholder.visible = false;
      bodyGroup.remove(placeholder);
    })
    .catch((err) => {
      console.warn('Failed to load MRAP GLB:', err);
    });

  // Expose live skeletal bone sync callback read by engine.ts each driving frame
  bodyGroup.userData.syncMrapBones = (
    steerAngle: number,
    wheelSpin: number,
    turretYaw: number,
    cannonPitch: number,
    engineRunning: boolean,
  ) => {
    // Steering joints pivot around Y axis; tire joints spin around Z (axis aligned to axle before +PI/2 wrap)
    applyLocalEulerDelta(flSteerBone, 0, steerAngle, 0);
    applyLocalEulerDelta(frSteerBone, 0, steerAngle, 0);
    for (const b of flRollBones) applyLocalEulerDelta(b, 0, 0, -wheelSpin);
    for (const b of frRollBones) applyLocalEulerDelta(b, 0, 0, -wheelSpin);
    for (const b of rlRollBones) applyLocalEulerDelta(b, 0, 0, -wheelSpin);
    for (const b of rrRollBones) applyLocalEulerDelta(b, 0, 0, -wheelSpin);
    applyLocalEulerDelta(m2YawBone, 0, turretYaw, 0);
    applyLocalEulerDelta(m2PitchBone, 0, 0, cannonPitch);

    // Interior lights illuminate brightly when engine runs (soft standby glow when off)
    domeLight.intensity = engineRunning ? 3.8 : 1.4;
    dashLight.intensity = engineRunning ? 2.1 : 0.45;
    rearCabinLight.intensity = engineRunning ? 2.3 : 0.8;
    domeLampMat.emissiveIntensity = engineRunning ? 2.0 : 0.65;
  };

  return {
    group,
    bodyGroup,
    frontLeftPivot,
    frontRightPivot,
    wheels: [], // Real skinned wheel bones driven via bodyGroup.userData.syncMrapBones
    headlightMats,
    headlightCones,
    brakeLightMats,
    reverseLightMats,
    markerLightMats,
    wheelRadius,
    wheelPositions,
    turretPivot,
    hasNativeInterior: true,
    driverEyeLocal: { x: -0.52, y: 2.32, z: -0.45 },
    trackWidth: 0.4,
    soundProfile: 'mrap',
  };
}

const _tmpEuler = new THREE.Euler();
const _tmpQuat = new THREE.Quaternion();
