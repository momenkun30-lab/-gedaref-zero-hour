import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ProceduralTexturePack } from './textures';
import { buildTacticalDrone, type DroneRig } from './supportAssets';

/**
 * Exact path expected for the Qods Mohajer-6 surveillance UAV drone.
 * Note: `qods_mohajer-6_-_iranian_surveillance_uav_drone.glb` is NOT yet uploaded in `public/models/`.
 * Flip `HAS_MOHAJER6_GLB = true` after uploading it to auto-enable with zero 404 console errors.
 */
export const MOHAJER6_GLB_URL = './models/qods_mohajer-6_-_iranian_surveillance_uav_drone.glb';
export const HAS_MOHAJER6_GLB = false;

export interface UpgradedDroneRig extends DroneRig {
  /** Single belly missile hardpoint for Mohajer-6 / tactical UAV strikes. */
  hardpointLocal: THREE.Vector3;
  isMohajer6Glb: boolean;
}

/**
 * Builds the player's tactical UAV drone using the Qods Mohajer-6 GLB once uploaded,
 * otherwise cleanly keeping the detailed sculpted tactical drone rig with zero 404s.
 */
export function buildMohajerOrTacticalDrone(texPack: ProceduralTexturePack): UpgradedDroneRig {
  const rig = buildTacticalDrone(texPack);
  const hardpointLocal = new THREE.Vector3(0, -0.45, -0.2);

  if (HAS_MOHAJER6_GLB && typeof window !== 'undefined') {
    const loader = new GLTFLoader();
    loader.load(
      MOHAJER6_GLB_URL,
      (gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const targetSpan = 8.4;
        const scale = targetSpan / Math.max(size.x, size.z, 0.1);
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            if (obj.material instanceof THREE.MeshStandardMaterial) {
              obj.material.side = THREE.DoubleSide;
            }
          }
        });
        rig.group.clear();
        rig.group.add(model);
        console.log(`[GLB Loaded] ${MOHAJER6_GLB_URL} — span normalized to ${targetSpan}m`);
      },
      undefined,
      (err) => {
        console.error(`[GLB Error] Failed to load ${MOHAJER6_GLB_URL}:`, err);
      },
    );
  }

  return {
    ...rig,
    hardpointLocal,
    isMohajer6Glb: HAS_MOHAJER6_GLB,
  };
}
