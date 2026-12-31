import * as THREE from 'three';

// Reusable scratch math (zero allocations during per-frame skeletal updates)
const _parentWorldQ = new THREE.Quaternion();
const _invParentWorldQ = new THREE.Quaternion();
const _localAxis = new THREE.Vector3();
const _deltaQ = new THREE.Quaternion();
const _accQ = new THREE.Quaternion();
const _rootAxisX = new THREE.Vector3(1, 0, 0);
const _rootAxisY = new THREE.Vector3(0, 1, 0);
const _rootAxisZ = new THREE.Vector3(0, 0, 1);

/**
 * Converts a desired anatomical rotation specified in the character root's coordinate space
 * (+X = pitch/stride forward-back, +Y = yaw/twist, +Z = lateral lean/abduction) into the
 * target bone's exact local quaternion delta on top of its rest pose (or current pose if additive).
 *
 * Works identically on Mixamo rigs (where thighs are rotated ~180° around Z) and Blender rigs
 * (where pelvis/spine carry arbitrary 90° rest rotations).
 * Zero allocations per call.
 */
export function applyRootSpaceBoneRotation(
  bone: THREE.Object3D | null,
  baseQuat: THREE.Quaternion | undefined,
  rootWorldQuat: THREE.Quaternion,
  pitchRad: number,
  yawRad: number,
  rollRad: number,
  additive = false,
): void {
  if (!bone || !baseQuat) return;
  if (Math.abs(pitchRad) < 1e-5 && Math.abs(yawRad) < 1e-5 && Math.abs(rollRad) < 1e-5) {
    if (!additive) bone.quaternion.copy(baseQuat);
    return;
  }

  // Compute inverse of the parent's current world orientation
  if (bone.parent) {
    bone.parent.getWorldQuaternion(_parentWorldQ);
    _invParentWorldQ.copy(_parentWorldQ).invert();
  } else {
    _invParentWorldQ.identity();
  }

  _accQ.identity();

  if (Math.abs(yawRad) > 1e-5) {
    _localAxis.copy(_rootAxisY).applyQuaternion(rootWorldQuat).applyQuaternion(_invParentWorldQ).normalize();
    _deltaQ.setFromAxisAngle(_localAxis, yawRad);
    _accQ.premultiply(_deltaQ);
  }
  if (Math.abs(pitchRad) > 1e-5) {
    _localAxis.copy(_rootAxisX).applyQuaternion(rootWorldQuat).applyQuaternion(_invParentWorldQ).normalize();
    _deltaQ.setFromAxisAngle(_localAxis, pitchRad);
    _accQ.premultiply(_deltaQ);
  }
  if (Math.abs(rollRad) > 1e-5) {
    _localAxis.copy(_rootAxisZ).applyQuaternion(rootWorldQuat).applyQuaternion(_invParentWorldQ).normalize();
    _deltaQ.setFromAxisAngle(_localAxis, rollRad);
    _accQ.premultiply(_deltaQ);
  }

  if (additive) {
    // Layer anatomically on top of the current AnimationMixer pose
    bone.quaternion.premultiply(_accQ);
  } else {
    // Drive cleanly from the captured rest quaternion
    bone.quaternion.copy(baseQuat).premultiply(_accQ);
  }
}

/**
 * Pure helper to blend an AnimationClip weight smoothly given locomotion speed & crouch state.
 */
export function computeMixerBlendWeight(speedMps: number, maxRunSpeed: number, crouching: boolean): number {
  const move01 = Math.min(1, Math.max(0, speedMps / Math.max(0.5, maxRunSpeed)));
  // Keep gentle base clip weight when idle so hands/fingers/shoulders stay naturally alive
  if (crouching) return 0.25 + move01 * 0.25;
  return 0.45 + move01 * 0.35;
}
