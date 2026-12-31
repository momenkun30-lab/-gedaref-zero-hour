import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { applyRootSpaceBoneRotation, computeMixerBlendWeight } from './boneRigUtils';

test('applyRootSpaceBoneRotation swings Mixamo 180deg Z-inverted thigh around TRUE root +X forward axis', () => {
  const root = new THREE.Group();
  const thigh = new THREE.Object3D();
  // Mirror Mixamo LeftUpLeg rest quaternion (~180° around Z)
  thigh.quaternion.setFromEuler(new THREE.Euler(0, 0, Math.PI));
  const restQ = thigh.quaternion.clone();
  root.add(thigh);
  root.updateMatrixWorld(true);

  const rootWorldQ = new THREE.Quaternion();
  root.getWorldQuaternion(rootWorldQ);

  // Measure where a downward bone vector (0, 1, 0 in Mixamo inverted thigh = -Y world) moves under -0.5 rad pitch
  const before = new THREE.Vector3(0, 1, 0).applyQuaternion(thigh.getWorldQuaternion(new THREE.Quaternion()));
  assert.ok(before.y < -0.95, `expected thigh rest axis pointing down (-Y), got ${before.y.toFixed(3)}`);

  applyRootSpaceBoneRotation(thigh, restQ, rootWorldQ, -0.5, 0, 0, false);
  root.updateMatrixWorld(true);

  const after = new THREE.Vector3(0, 1, 0).applyQuaternion(thigh.getWorldQuaternion(new THREE.Quaternion()));
  // Rotating down vector (0, -1, 0) by -0.5 rad around +X swings it forward/back along Z with ZERO sideways X twist!
  assert.ok(Math.abs(after.x) < 0.01, `expected zero sideways twist, got x=${after.x.toFixed(4)}`);
  assert.ok(Math.abs(after.z - Math.sin(0.5)) < 0.02 || Math.abs(after.z + Math.sin(0.5)) < 0.02, `expected anatomical Z stride, got z=${after.z.toFixed(4)}`);
});

test('applyRootSpaceBoneRotation swings Blender 90deg-rotated bone around TRUE root +X axis without lateral distortion', () => {
  const root = new THREE.Group();
  const pelvis = new THREE.Object3D();
  // Mirror sand_soldier_outdated.glb Bone.001 rest rotation (~90° tilt)
  pelvis.quaternion.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
  const thigh = new THREE.Object3D();
  const restQ = thigh.quaternion.clone();
  pelvis.add(thigh);
  root.add(pelvis);
  root.updateMatrixWorld(true);

  const rootWorldQ = new THREE.Quaternion();
  root.getWorldQuaternion(rootWorldQ);

  const downBefore = new THREE.Vector3(0, -1, 0).applyQuaternion(rootWorldQ);
  applyRootSpaceBoneRotation(thigh, restQ, rootWorldQ, 0.4, 0, 0, false);
  root.updateMatrixWorld(true);

  const localDelta = thigh.getWorldQuaternion(new THREE.Quaternion()).multiply(
    pelvis.getWorldQuaternion(new THREE.Quaternion()).invert(),
  );
  assert.ok(Math.abs(downBefore.y + 1) < 1e-4);
  assert.ok(Number.isFinite(localDelta.w));
  // Verify bone stayed strictly in the YZ sagittal plane (zero sideways X tilt)
  const testVec = new THREE.Vector3(0, 1, 0).applyQuaternion(thigh.getWorldQuaternion(new THREE.Quaternion()));
  assert.ok(Math.abs(testVec.x) < 0.01, `expected zero sideways tilt on rotated parent, got x=${testVec.x.toFixed(4)}`);
});

test('computeMixerBlendWeight scales smoothly across idle, walk, run, and crouch', () => {
  const idle = computeMixerBlendWeight(0, 12, false);
  const walk = computeMixerBlendWeight(5, 12, false);
  const run = computeMixerBlendWeight(12, 12, false);
  const crouch = computeMixerBlendWeight(0, 12, true);
  assert.ok(idle > 0.3 && idle < walk, `expected idle (${idle}) < walk (${walk})`);
  assert.ok(walk < run && run <= 0.85, `expected walk (${walk}) < run (${run})`);
  assert.ok(crouch < idle, `expected crouch (${crouch}) < standing idle (${idle})`);
});
