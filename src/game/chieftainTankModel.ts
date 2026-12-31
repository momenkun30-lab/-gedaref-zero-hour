import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Faction } from './worldLayout';
import type { ProceduralTexturePack } from './textures';
import { createContactShadow, type VehicleRig } from './models';

const MODEL_URL = './models/chieftain_mk-5_main_battle_tank.glb';

let cachedScene: THREE.Group | null = null;
let loadPromise: Promise<THREE.Group> | null = null;

function loadChieftainGltf(): Promise<THREE.Group> {
  if (cachedScene) return Promise.resolve(cachedScene);
  if (!loadPromise) {
    loadPromise = new Promise<THREE.Group>((resolve, reject) => {
      const loader = new GLTFLoader();
      loader.load(
        MODEL_URL,
        (gltf) => {
          cachedScene = gltf.scene;
          let meshCount = 0;
          gltf.scene.traverse((o) => {
            if (o instanceof THREE.Mesh) meshCount++;
          });
          console.log(`[GLB Loaded] ${MODEL_URL} — meshes: ${meshCount}, animations: ${gltf.animations.length}`);
          resolve(gltf.scene);
        },
        undefined,
        (err) => {
          loadPromise = null;
          console.error(`[GLB Error] Failed to load ${MODEL_URL}:`, err);
          reject(err);
        },
      );
    });
  }
  return loadPromise;
}

if (typeof window !== 'undefined') {
  void loadChieftainGltf().catch(() => {
    // Retried safely when buildChieftainTankRig runs
  });
}

/**
 * Builds the Chieftain Mk.5 Main Battle Tank from `public/models/chieftain_mk-5_main_battle_tank.glb`.
 * Replaces ALL tanks across the map while keeping 100% of existing tank physics:
 * - Hull, tracks, skirts & road wheels grounded flush at y = 0 (`-Z` forward)
 * - `Turret_995`, `Applique_155`, `Gear_921`, `Gear_938` mounted cleanly on `turretPivot`
 * - `Cannon_128` mounted cleanly on `cannonPivot` for independent elevation & recoil
 */
export function buildChieftainTankRig(texPack: ProceduralTexturePack, faction: Faction = 'friendly'): VehicleRig {
  const group = new THREE.Group();
  group.name = `ChieftainMk5Tank_${faction}`;

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'ChieftainBody';
  group.add(bodyGroup);

  const shadow = createContactShadow(texPack, 4.4, 8.2, 0.58);
  shadow.position.set(0, 0.04, 0.2);
  group.add(shadow);

  const wheelRadius = 0.39;
  const wheelPositions = {
    fl: { lx: -1.72, lz: -2.4 },
    fr: { lx: 1.72, lz: -2.4 },
    rl: { lx: -1.72, lz: 2.4 },
    rr: { lx: 1.72, lz: 2.4 },
  };

  // Dummy pivots required by VehicleRig contract (tank steers via neutral differential track speeds)
  const frontLeftPivot = new THREE.Group();
  const frontRightPivot = new THREE.Group();
  frontLeftPivot.position.set(wheelPositions.fl.lx, wheelRadius, wheelPositions.fl.lz);
  frontRightPivot.position.set(wheelPositions.fr.lx, wheelRadius, wheelPositions.fr.lz);
  group.add(frontLeftPivot, frontRightPivot);

  const turretPivot = new THREE.Group();
  turretPivot.name = 'ChieftainTurretPivot';
  turretPivot.position.set(0, 1.85, 0.2);
  turretPivot.userData.baseZ = 0.2;
  bodyGroup.add(turretPivot);

  const cannonPivot = new THREE.Group();
  cannonPivot.name = 'ChieftainCannonPivot';
  cannonPivot.position.set(0, 0.16, -1.1);
  turretPivot.add(cannonPivot);

  const headlightMats: THREE.MeshStandardMaterial[] = [];
  const brakeLightMats: THREE.MeshStandardMaterial[] = [];
  const reverseLightMats: THREE.MeshStandardMaterial[] = [];
  const markerLightMats: THREE.MeshStandardMaterial[] = [];
  const headlightCones: THREE.Mesh[] = [];

  // Headlight beams mounted at hull front glacis (-Z forward)
  const headMat = new THREE.MeshStandardMaterial({
    color: 0x3a3324,
    emissive: 0xfff0c4,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    toneMapped: false,
  });
  headlightMats.push(headMat);
  const coneGeo = new THREE.ConeGeometry(1.9, 12.5, 14, 1, true);
  coneGeo.rotateX(Math.PI / 2);
  coneGeo.translate(0, 0, -6.25);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff2cf,
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  for (const sx of [-1.25, 1.25]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), headMat);
    lens.position.set(sx, 1.22, -3.55);
    bodyGroup.add(lens);
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(sx, 1.2, -3.6);
    cone.visible = false;
    bodyGroup.add(cone);
    headlightCones.push(cone);
  }

  // Subtle rear brake/marker lights
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x350909,
    emissive: 0xff2b2b,
    emissiveIntensity: 0.9,
    roughness: 0.22,
    toneMapped: false,
  });
  brakeLightMats.push(brakeMat);
  for (const sx of [-1.28, 1.28]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.08), brakeMat);
    tl.position.set(sx, 1.18, 3.62);
    bodyGroup.add(tl);
  }

  // Subtle faction identification stripe on turret bustle (NO boxy tank placeholder!)
  const idColor = faction === 'enemy' ? 0xdc2626 : 0x10b981;
  const idMat = new THREE.MeshStandardMaterial({ color: idColor, roughness: 0.65, metalness: 0.2 });

  loadChieftainGltf()
    .then((sourceScene) => {
      const modelRoot = sourceScene.clone(true);
      modelRoot.name = 'ChieftainGLB';

      const staging = new THREE.Group();
      staging.add(modelRoot);
      staging.updateMatrixWorld(true);

      // Collect meshes & categorize into hull vs turret vs cannon using exported material names
      const allMeshes: THREE.Mesh[] = [];
      let trackBox = new THREE.Box3();
      let turretBox = new THREE.Box3();
      let hullBox = new THREE.Box3();
      let cannonBox = new THREE.Box3();
      let hasTrack = false;
      let hasTurret = false;

      modelRoot.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        allMeshes.push(obj);
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const mn = ((mat?.name ?? '') + ' ' + obj.name).toLowerCase();
        const b = new THREE.Box3().setFromObject(obj);
        if (mn.includes('track')) {
          trackBox.union(b);
          hasTrack = true;
        } else if (mn.includes('turret')) {
          turretBox.union(b);
          hasTurret = true;
        } else if (mn.includes('hull') || mn.includes('sideskirts')) {
          hullBox.union(b);
        } else if (mn.includes('cannon')) {
          cannonBox.union(b);
        }
      });

      // Raw OBJ->GLB export can have inverted Y (tracks near y=0, turret negative). Flip cleanly if needed!
      const rawTrackCenterY = hasTrack ? (trackBox.min.y + trackBox.max.y) * 0.5 : 0;
      const rawTurretCenterY = hasTurret ? (turretBox.min.y + turretBox.max.y) * 0.5 : 1;
      const needsFlipX = rawTurretCenterY < rawTrackCenterY;

      // Also check cannon direction: we want cannon pointing along -Z
      const rawCannonCenterZ = !cannonBox.isEmpty() ? (cannonBox.min.z + cannonBox.max.z) * 0.5 : -1;
      const rawHullCenterZ = !hullBox.isEmpty() ? (hullBox.min.z + hullBox.max.z) * 0.5 : 0;
      const cannonFacesNegZ = needsFlipX ? rawCannonCenterZ > rawHullCenterZ : rawCannonCenterZ < rawHullCenterZ;

      const orientGroup = new THREE.Group();
      orientGroup.add(modelRoot);
      if (needsFlipX) {
        orientGroup.rotation.x = Math.PI;
      }
      if (!cannonFacesNegZ) {
        orientGroup.rotation.y = Math.PI;
      }
      staging.add(orientGroup);
      staging.updateMatrixWorld(true);

      // Measure upright hull bounds to compute real Chieftain Mk.5 scale (~7.55m hull length)
      const uprightHullBox = new THREE.Box3();
      const uprightFullBox = new THREE.Box3();
      const uprightTurretBox = new THREE.Box3();
      const uprightCannonBox = new THREE.Box3();

      for (const m of allMeshes) {
        const mat = Array.isArray(m.material) ? m.material[0] : m.material;
        const mn = ((mat?.name ?? '') + ' ' + m.name).toLowerCase();
        const b = new THREE.Box3().setFromObject(m);
        uprightFullBox.union(b);
        if (mn.includes('hull') || mn.includes('track') || mn.includes('sideskirts')) {
          uprightHullBox.union(b);
        }
        if (mn.includes('turret') || mn.includes('applique')) {
          uprightTurretBox.union(b);
        }
        if (mn.includes('cannon')) {
          uprightCannonBox.union(b);
        }
      }

      const hullSize = new THREE.Vector3();
      uprightHullBox.getSize(hullSize);
      const hullLength = Math.max(hullSize.z, 1);
      const targetHullLength = 7.55;
      const scale = targetHullLength / hullLength;

      orientGroup.scale.setScalar(scale);
      staging.updateMatrixWorld(true);

      // Recompute grounded bounds after scaling so track bottoms sit flush at y = 0.00!
      const finalFullBox = new THREE.Box3();
      const finalHullBox = new THREE.Box3();
      const finalTurretBox = new THREE.Box3();
      const finalCannonBox = new THREE.Box3();

      for (const m of allMeshes) {
        const mat = Array.isArray(m.material) ? m.material[0] : m.material;
        const mn = ((mat?.name ?? '') + ' ' + m.name).toLowerCase();
        const b = new THREE.Box3().setFromObject(m);
        finalFullBox.union(b);
        if (mn.includes('hull') || mn.includes('track') || mn.includes('sideskirts')) {
          finalHullBox.union(b);
        }
        if (mn.includes('turret') || mn.includes('applique')) {
          finalTurretBox.union(b);
        }
        if (mn.includes('cannon')) {
          finalCannonBox.union(b);
        }
      }

      const hullCenter = new THREE.Vector3();
      finalHullBox.getCenter(hullCenter);
      const minY = finalFullBox.min.y;
      orientGroup.position.set(-hullCenter.x, -minY, -hullCenter.z);
      staging.updateMatrixWorld(true);

      // Recompute turret ring & cannon mantlet pivots in aligned local tank space
      finalTurretBox.makeEmpty();
      finalCannonBox.makeEmpty();
      for (const m of allMeshes) {
        const mat = Array.isArray(m.material) ? m.material[0] : m.material;
        const mn = ((mat?.name ?? '') + ' ' + m.name).toLowerCase();
        const b = new THREE.Box3().setFromObject(m);
        if (mn.includes('turret') || mn.includes('applique')) finalTurretBox.union(b);
        if (mn.includes('cannon')) finalCannonBox.union(b);
      }

      const tCenter = new THREE.Vector3();
      if (!finalTurretBox.isEmpty()) {
        finalTurretBox.getCenter(tCenter);
      } else {
        tCenter.set(0, 1.9, 0.15);
      }
      const turretPivotY = !finalTurretBox.isEmpty() ? finalTurretBox.min.y : 1.75;
      turretPivot.position.set(tCenter.x, turretPivotY, tCenter.z);
      turretPivot.userData.baseZ = tCenter.z;

      let cannonMantletY = tCenter.y;
      let cannonMantletZ = !finalTurretBox.isEmpty() ? finalTurretBox.min.z + 0.35 : -1.0;
      if (!finalCannonBox.isEmpty()) {
        cannonMantletY = (finalCannonBox.min.y + finalCannonBox.max.y) * 0.5;
        cannonMantletZ = Math.min(finalCannonBox.max.z - 0.15, tCenter.z - 0.65);
      }
      cannonPivot.position.set(0, cannonMantletY - turretPivotY, cannonMantletZ - tCenter.z);
      cannonPivot.userData.baseZ = cannonPivot.position.z;

      // Clone meshes cleanly into bodyGroup / turretPivot / cannonPivot while preserving exact world transform
      const seenMats = new Map<THREE.Material, THREE.Material>();
      const cloneMat = (raw: THREE.Material): THREE.Material => {
        const hit = seenMats.get(raw);
        if (hit) return hit;
        const c = raw.clone();
        if (c instanceof THREE.MeshStandardMaterial) {
          c.side = THREE.DoubleSide;
          // Slight faction tint on enemy tanks so friend vs foe is crystal clear on the battlefield
          if (faction === 'enemy' && (c.name || '').toLowerCase().match(/hull|turret|sideskirt|applique/)) {
            c.color.multiply(new THREE.Color(0.88, 0.72, 0.68));
          }
          c.roughness = Math.max(0.45, c.roughness);
          c.metalness = Math.min(0.65, c.metalness);
          if ((c.name || '').toLowerCase().includes('glass')) {
            c.roughness = 0.12;
            c.metalness = 0.5;
          }
        }
        seenMats.set(raw, c);
        return c;
      };

      const invTurret = new THREE.Matrix4().compose(
        turretPivot.position.clone(),
        new THREE.Quaternion(),
        new THREE.Vector3(1, 1, 1),
      ).invert();
      const invCannon = new THREE.Matrix4().compose(
        new THREE.Vector3(
          turretPivot.position.x + cannonPivot.position.x,
          turretPivot.position.y + cannonPivot.position.y,
          turretPivot.position.z + cannonPivot.position.z,
        ),
        new THREE.Quaternion(),
        new THREE.Vector3(1, 1, 1),
      ).invert();

      for (const m of allMeshes) {
        const rawMat = Array.isArray(m.material) ? m.material[0] : m.material;
        const mn = ((rawMat?.name ?? '') + ' ' + m.name).toLowerCase();
        const cloned = new THREE.Mesh(
          m.geometry,
          Array.isArray(m.material) ? m.material.map(cloneMat) : cloneMat(m.material),
        );
        cloned.castShadow = true;
        cloned.receiveShadow = true;

        if (mn.includes('cannon')) {
          cloned.applyMatrix4(invCannon.clone().multiply(m.matrixWorld));
          cannonPivot.add(cloned);
        } else if (mn.includes('turret') || mn.includes('applique') || mn.includes('gear')) {
          cloned.applyMatrix4(invTurret.clone().multiply(m.matrixWorld));
          turretPivot.add(cloned);
        } else {
          cloned.applyMatrix4(m.matrixWorld);
          bodyGroup.add(cloned);
        }
      }

      // Subtle tactical identification patches on turret sides
      const patchGeo = new THREE.BoxGeometry(0.06, 0.24, 0.55);
      for (const sx of [-1.18, 1.18]) {
        const patch = new THREE.Mesh(patchGeo, idMat);
        patch.position.set(sx, 0.36, 0.35);
        turretPivot.add(patch);
      }

      console.log(
        `[Chieftain Ready] faction=${faction} meshes=${allMeshes.length} flipX=${needsFlipX} cannonNegZ=${cannonFacesNegZ} hullLen=${targetHullLength}m turretY=${turretPivotY.toFixed(2)}`,
      );
    })
    .catch((err) => {
      console.error(`[GLB Error] Failed to initialize Chieftain Mk.5 (${MODEL_URL}):`, err);
    });

  return {
    group,
    bodyGroup,
    frontLeftPivot,
    frontRightPivot,
    wheels: [],
    headlightMats,
    headlightCones,
    brakeLightMats,
    reverseLightMats,
    markerLightMats,
    wheelRadius,
    wheelPositions,
    turretPivot,
    cannonPivot,
    isTracked: true,
    trackWidth: 0.64,
    soundProfile: 'tank',
  };
}
