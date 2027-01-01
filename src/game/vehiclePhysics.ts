/**
 * Pure deterministic ground-vehicle physics solver (zero Three.js dependencies so node:test runs directly).
 * Implements:
 * - Local-space velocity decomposition (vForward / vLateral)
 * - Exponential lateral tire friction ("asphalt lock" prevents sideways ice-sliding)
 * - Speed-sensitive Ackermann steering (~32° low speed -> ~11° above 80 km/h)
 * - 5-speed automatic transmission in D ("أمام") & reverse in R ("رجوع")
 * - Safe D <-> R shifting (requires low speed or auto-braking)
 * - Distinct RWD ("دفع خلفي") vs 4WD ("دفع رباعي") mechanics
 * - Suspension spring-damper pitch (accel squat / brake dive) & cornering body roll
 * - Vehicle-to-AABB solid collision solver with bounce damping
 */

export type GearMode = 'D' | 'R' | 'N';
export type DriveMode = 'rwd' | '4wd';
export type GroundVehicleKind = 'vehicle' | 'pickup' | 'truck' | 'tank' | 'bike';

export interface VehicleColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Obstacle height in meters. undefined defaults to tall solid obstacle (> 0.45m). <= 0.42m is climbable! */
  height?: number;
  /** If present, small wooden crates / barriers shatter on vehicle contact instead of stopping the vehicle. */
  destructiblePropId?: string;
  kind?: 'wall' | 'building' | 'rock' | 'tree' | 'curb' | 'crate' | 'pole' | 'flagpole';
  /** If true, blocks vehicles solidly while letting on-foot players enter through doors and climb stairs. */
  vehicleOnly?: boolean;
}

export interface VehicleSpec {
  maxSpeedAsphaltMps: number; // in RWD mode
  reverseMaxMps: number;
  engineAccel: number;
  brakeDecel: number;
  handbrakeDecel: number;
  massFactor: number;
  halfWidth: number;
  halfLength: number;
  wheelRadius: number;
  wheelbase: number;
  trackWidth: number;
  isDiesel: boolean;
  gearRatios: [number, number, number, number, number];
}

export const VEHICLE_SPECS: Record<GroundVehicleKind, VehicleSpec> = {
  vehicle: {
    maxSpeedAsphaltMps: 36, // ~130 km/h
    reverseMaxMps: 7.8, // ~28 km/h
    engineAccel: 13.8,
    brakeDecel: 26.5,
    handbrakeDecel: 19.5,
    massFactor: 1.0,
    halfWidth: 1.2,
    halfLength: 2.7,
    wheelRadius: 0.52,
    wheelbase: 3.18,
    trackWidth: 2.12,
    isDiesel: true,
    gearRatios: [3.4, 2.15, 1.45, 1.05, 0.82],
  },
  pickup: {
    maxSpeedAsphaltMps: 38, // ~137 km/h
    reverseMaxMps: 7.8,
    engineAccel: 14.5,
    brakeDecel: 26.0,
    handbrakeDecel: 20.0,
    massFactor: 0.92,
    halfWidth: 1.18,
    halfLength: 2.85,
    wheelRadius: 0.5,
    wheelbase: 3.3,
    trackWidth: 2.2,
    isDiesel: false,
    gearRatios: [3.5, 2.2, 1.48, 1.06, 0.84],
  },
  truck: {
    maxSpeedAsphaltMps: 27, // ~97 km/h
    reverseMaxMps: 6.2,
    engineAccel: 8.8,
    brakeDecel: 20.5,
    handbrakeDecel: 16.0,
    massFactor: 1.65,
    halfWidth: 1.45,
    halfLength: 4.15,
    wheelRadius: 0.6,
    wheelbase: 4.9,
    trackWidth: 2.52,
    isDiesel: true,
    gearRatios: [4.2, 2.6, 1.72, 1.22, 0.9],
  },
  tank: {
    maxSpeedAsphaltMps: 18, // ~65 km/h
    reverseMaxMps: 5.5,
    engineAccel: 7.6,
    brakeDecel: 22.0,
    handbrakeDecel: 20.0,
    massFactor: 2.8,
    halfWidth: 2.15,
    halfLength: 3.6,
    wheelRadius: 0.39,
    wheelbase: 4.8,
    trackWidth: 3.44,
    isDiesel: true,
    gearRatios: [4.6, 2.8, 1.85, 1.25, 0.92],
  },
  bike: {
    maxSpeedAsphaltMps: 42, // ~151 km/h nimble desert dual-sport
    reverseMaxMps: 5.0,
    engineAccel: 21.5,
    brakeDecel: 30.0,
    handbrakeDecel: 24.0,
    massFactor: 0.55,
    halfWidth: 0.55,
    halfLength: 1.15,
    wheelRadius: 0.36,
    wheelbase: 1.38,
    trackWidth: 0.36,
    isDiesel: false,
    gearRatios: [3.2, 2.15, 1.52, 1.15, 0.9],
  },
};

export interface VehiclePhysicsState {
  x: number;
  z: number;
  yaw: number; // 0 faces -Z
  vx: number;
  vz: number;
  vForward: number;
  vLateral: number;
  steerAngle: number; // visual front wheel angle (radians)
  wheelSpin: number; // accumulated wheel roll angle (radians)
  gearMode: GearMode;
  autoGear: number; // 1..5 in D, 0 in R
  rpm: number; // normalized 0..1
  engineRunning: boolean; // must be started via ignition button before driving
  shiftDipTimer: number;
  driveMode: DriveMode;
  pitch: number; // chassis suspension pitch (rad)
  pitchVel: number;
  roll: number; // chassis suspension roll (rad)
  rollVel: number;
  bumpOffset: number;
  braking: boolean;
  reversing: boolean;
  slipIntensity: number; // 0..1 for tire screech audio
  offRoad: boolean;
  isStuck: boolean;
  stuckTimer: number;
  lastImpactSpeed: number; // m/s of collision impact this step
  angularVel: number; // rad/s (used for neutral pivot dust & track marks)
  leftTrackSpeed: number; // m/s (counter-rotates during neutral pivots)
  rightTrackSpeed: number; // m/s
  /** Destructible prop IDs shattered during this physics step */
  shatteredPropIds: string[];
  hitPosX: number;
  hitPosZ: number;
  hitNormalX: number;
  hitNormalZ: number;
}

export interface VehicleControlInput {
  gas: number; // 0..1
  brake: number; // 0..1
  steerInput: number; // -1 (right) .. +1 (left) in yaw-positive-left convention
  strafeInput?: number; // -1 (right crab) .. +1 (left crab) for lateral tank maneuver ("طرف بالجنب")
  handbrake: boolean;
  boost?: boolean;
  onAsphalt: boolean;
  slopeGrade?: number; // forward uphill positive (-0.4..+0.4)
  elapsedTime: number;
}

export function createVehiclePhysicsState(
  x: number,
  z: number,
  yaw: number,
  defaultDrive: DriveMode = '4wd',
  engineRunning = true,
): VehiclePhysicsState {
  return {
    x,
    z,
    yaw,
    vx: 0,
    vz: 0,
    vForward: 0,
    vLateral: 0,
    steerAngle: 0,
    wheelSpin: 0,
    gearMode: 'D',
    autoGear: 1,
    rpm: engineRunning ? 0.14 : 0,
    engineRunning,
    shiftDipTimer: 0,
    driveMode: defaultDrive,
    pitch: 0,
    pitchVel: 0,
    roll: 0,
    rollVel: 0,
    bumpOffset: 0,
    braking: false,
    reversing: false,
    slipIntensity: 0,
    offRoad: false,
    isStuck: false,
    stuckTimer: 0,
    lastImpactSpeed: 0,
    angularVel: 0,
    leftTrackSpeed: 0,
    rightTrackSpeed: 0,
    shatteredPropIds: [],
    hitPosX: x,
    hitPosZ: z,
    hitNormalX: 0,
    hitNormalZ: 0,
  };
}

/** Max Ackermann wheel lock angle tapers smoothly from ~32° low speed to ~11° above 80 km/h */
export function getMaxSteerAngleRad(speedMps: number): number {
  const speedKmh = Math.abs(speedMps) * 3.6;
  const t = Math.max(0, Math.min(1, speedKmh / 85));
  const deg = 32 - t * 21; // 32° -> 11°
  return (deg * Math.PI) / 180;
}

/** Check whether world position sits on paved asphalt road, compound pad, runway, or city plaza */
export function isSurfaceAsphalt(x: number, z: number): boolean {
  // Main highway corridor
  if (Math.abs(z) <= 22) return true;
  // Friendly & Enemy fortified compound concrete/asphalt aprons
  if (x >= -6220 && x <= -4340 && z >= -1160 && z <= 1160) return true;
  if (x >= 4340 && x <= 6220 && z >= -1160 && z <= 1160) return true;
  // Central city paved district
  if (x >= -1240 && x <= 1240 && z >= -940 && z <= 940) return true;
  return false;
}

/** Safely shifts gear mode; returns true if shifted immediately */
export function tryShiftGearMode(state: VehiclePhysicsState, target: GearMode): boolean {
  if (state.gearMode === target) return false;
  if (target === 'N') {
    state.gearMode = 'N';
    state.shiftDipTimer = 0.14;
    return true;
  }
  const speedMps = Math.hypot(state.vx, state.vz);
  if (state.gearMode === 'N' || speedMps * 3.6 < 5.0) {
    state.gearMode = target;
    if (speedMps * 3.6 < 5.0) {
      state.vForward = 0;
      state.vx = 0;
      state.vz = 0;
    }
    state.shiftDipTimer = 0.2;
    return true;
  }
  return false;
}

export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  kind: GroundVehicleKind,
  input: VehicleControlInput,
  rawDt: number,
  colliders: VehicleColliderBox[],
): void {
  const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
  const spec = VEHICLE_SPECS[kind];
  const offRoad = !input.onAsphalt;
  state.offRoad = offRoad;
  state.lastImpactSpeed = 0;

  if (state.shiftDipTimer > 0) {
    state.shiftDipTimer = Math.max(0, state.shiftDipTimer - dt);
  }

  // Forward (-sin(yaw), -cos(yaw)) and Right (cos(yaw), -sin(yaw))
  const fwdX = -Math.sin(state.yaw);
  const fwdZ = -Math.cos(state.yaw);
  const rgtX = Math.cos(state.yaw);
  const rgtZ = -Math.sin(state.yaw);

  // 1. Decompose world velocity into car-local forward and lateral components
  let vFwd = state.vx * fwdX + state.vz * fwdZ;
  let vLat = state.vx * rgtX + state.vz * rgtZ;

  // 2. Steering (speed-sensitive Ackermann lock angle, smooth rate)
  const maxSteer = getMaxSteerAngleRad(vFwd);
  const targetSteer = Math.max(-1, Math.min(1, input.steerInput)) * maxSteer;
  const steerResp = Math.abs(targetSteer) < Math.abs(state.steerAngle) ? 14 : 9.5;
  state.steerAngle += (targetSteer - state.steerAngle) * (1 - Math.exp(-steerResp * dt));

  // 3. Drive mode tuning (distinct RWD vs 4WD feel!) + optional NOS/turbo boost
  const is4wd = state.driveMode === '4wd';
  const boostMul = input.boost ? 1.24 : 1.0;
  const topSpeedAsphalt = spec.maxSpeedAsphaltMps * (is4wd ? 1.0 : 1.12) * boostMul; // RWD +12% top speed, hits 130+ km/h cleanly
  const topSpeedOffroad = spec.maxSpeedAsphaltMps * (is4wd ? 0.88 : 0.64) * boostMul; // 4WD much stronger off-road
  const maxFwdSpeed = offRoad ? topSpeedOffroad : topSpeedAsphalt;
  const tractionMul = (offRoad ? (is4wd ? 1.45 : 0.86) : is4wd ? 1.02 : 1.08) * (input.boost ? 1.42 : 1.0);
  const rollingDrag = offRoad ? (is4wd ? 1.35 : 1.85) : is4wd ? 0.52 : 0.42;

  const engineOn = state.engineRunning !== false;
  const gas = engineOn ? (input.boost ? 1.0 : Math.max(0, Math.min(1, input.gas))) : 0;
  const brake = Math.max(0, Math.min(1, input.brake));
  const prevSpeed = vFwd;

  // 4. Longitudinal acceleration, gear ratio curve & strict brake-to-zero (never jumps into reverse!)
  const slope = input.slopeGrade ?? 0;
  const climbResist = slope * (is4wd ? 6.5 : 12.0);
  state.braking = brake > 0.08 || input.handbrake;
  state.reversing = state.gearMode === 'R';

  // Desert sand getting-stuck state (NEVER stuck at high speed, on asphalt, in 4WD, or on tank/bike!)
  const canBogDown = offRoad && !is4wd && kind !== 'tank' && kind !== 'bike';
  if (!canBogDown || input.onAsphalt) {
    state.isStuck = false;
    state.stuckTimer = 0;
  } else if (state.gearMode !== 'N' && gas > 0.15 && Math.abs(vFwd) < 3.6 && brake < 0.05) {
    state.stuckTimer += dt;
    if (state.stuckTimer >= 1.15) {
      state.isStuck = true;
    }
  } else if (Math.abs(vFwd) > 4.2) {
    state.isStuck = false;
    state.stuckTimer = 0;
  } else if (!state.isStuck && gas <= 0.15) {
    state.stuckTimer = Math.max(0, state.stuckTimer - dt * 1.4);
  }

  if (state.gearMode === 'N') {
    // Neutral gear: zero drive thrust (free-rev engine!), only rolling resistance & brakes
    state.autoGear = 0;
    if (brake > 0.02) {
      const decel = spec.brakeDecel * brake;
      if (Math.abs(vFwd) <= decel * dt) vFwd = 0;
      else vFwd -= Math.sign(vFwd) * decel * dt;
    } else {
      vFwd -= vFwd * (1 - Math.exp(-(rollingDrag * 0.85 + 0.3) * dt));
      if (Math.abs(vFwd) < 0.12) vFwd = 0;
    }
  } else if (state.gearMode === 'D') {
    // Simulated 5-speed automatic transmission
    const speedRatio = Math.max(0, vFwd) / Math.max(1, maxFwdSpeed);
    const targetGear = Math.min(5, Math.max(1, 1 + Math.floor(speedRatio * 4.85)));
    if (targetGear !== state.autoGear && vFwd > 2.0) {
      if (targetGear > state.autoGear) state.shiftDipTimer = 0.16;
      state.autoGear = targetGear;
    } else if (vFwd < 1.2) {
      state.autoGear = 1;
    }

    const gearRatio = spec.gearRatios[state.autoGear - 1];
    const torqueMul = state.shiftDipTimer > 0 ? 0.35 : Math.min(1.38, 0.62 + gearRatio * 0.22);

    if (brake > 0.02) {
      const decel = spec.brakeDecel * brake * (offRoad ? 0.78 : 1.0);
      if (vFwd > 0) {
        vFwd = Math.max(0, vFwd - decel * dt);
      } else {
        vFwd = 0; // Hold firmly stationary in D, never auto-reverse!
      }
    } else if (gas > 0.01) {
      if (state.isStuck) {
        // Wheels spin in soft sand, vehicle barely creeps until 4WD is enabled!
        vFwd = Math.min(0.45, vFwd + spec.engineAccel * 0.04 * gas * dt);
      } else {
        const speedHeadroom = Math.max(0.08, 1 - Math.pow(Math.max(0, vFwd) / maxFwdSpeed, 1.8));
        vFwd += (spec.engineAccel * gas * torqueMul * tractionMul * speedHeadroom - climbResist * 0.35) * dt;
        if (vFwd > maxFwdSpeed) vFwd = maxFwdSpeed;
      }
    } else {
      // Natural rolling resistance + engine braking
      vFwd -= vFwd * (1 - Math.exp(-rollingDrag * dt));
      if (Math.abs(vFwd) < 0.15) vFwd = 0;
    }
    if (vFwd < 0) vFwd = 0;
  } else {
    // Reverse gear (R) up to ~28 km/h
    state.autoGear = 0;
    if (brake > 0.02) {
      const decel = spec.brakeDecel * brake;
      if (vFwd < 0) {
        vFwd = Math.min(0, vFwd + decel * dt);
      } else {
        vFwd = 0;
      }
    } else if (gas > 0.01) {
      if (state.isStuck) {
        vFwd = Math.max(-0.35, vFwd - spec.engineAccel * 0.03 * gas * dt);
      } else {
        const revTarget = -spec.reverseMaxMps * (offRoad && !is4wd ? 0.78 : 1.0);
        const revHeadroom = Math.max(0.1, 1 - Math.abs(vFwd) / Math.max(1, Math.abs(revTarget)));
        vFwd -= spec.engineAccel * 0.68 * gas * tractionMul * revHeadroom * dt;
        if (vFwd < revTarget) vFwd = revTarget;
      }
    } else {
      vFwd -= vFwd * (1 - Math.exp(-(rollingDrag + 0.8) * dt));
      if (Math.abs(vFwd) < 0.15) vFwd = 0;
    }
    if (vFwd > 0) vFwd = 0;
  }

  // Handbrake locks rear wheels strongly
  if (input.handbrake) {
    const hbDecel = spec.handbrakeDecel * dt;
    if (Math.abs(vFwd) <= hbDecel) vFwd = 0;
    else vFwd -= Math.sign(vFwd) * hbDecel;
  }

  // 5. Kinematic Bicycle Yaw Rate (plus full neutral pivot & lateral crab maneuver for tracked tanks!)
  const absSpeed = Math.abs(vFwd);
  let yawRateApplied = 0;
  const strafe = Math.max(-1, Math.min(1, input.strafeInput ?? 0));

  if (kind === 'tank') {
    if (engineOn) {
      // Neutral pivot steering in place + responsive curve turning at speed
      if (Math.abs(input.steerInput) > 0.05) {
        const pivotSpeed = absSpeed < 1.8 ? 1.18 : 0.92 + Math.min(0.45, absSpeed * 0.03);
        yawRateApplied = input.steerInput * pivotSpeed * (vFwd < -0.5 ? -1 : 1);
        state.yaw += yawRateApplied * dt;
      }
      // Tactical lateral crab/side-shift ("طرف بالجنب") with heavy damped inertia
      if (Math.abs(strafe) > 0.05) {
        const targetCrabSpeed = 7.8;
        // Right vector is (cos(yaw), -sin(yaw)), so positive left strafe subtracts along right vector
        vLat += (-strafe * targetCrabSpeed - vLat) * (1 - Math.exp(-5.5 * dt));
      }
    }
  } else if (absSpeed > 0.14) {
    const dirSign = vFwd >= 0 ? 1 : -1;
    // Slight sharper turn-in for RWD, nimble dirt bike, and low-speed parking maneuvers
    const bikeAgility = kind === 'bike' ? 1.24 : 1.0;
    const lowSpeedBoost = absSpeed < 6 ? 1 + (1 - absSpeed / 6) * 0.24 : 1.0;
    const rwdAgility = (!is4wd && offRoad ? 1.14 : 1.0) * bikeAgility * lowSpeedBoost;
    const yawRate = (Math.tan(state.steerAngle) / spec.wheelbase) * absSpeed * rwdAgility * 1.14;
    const maxYawRate = kind === 'bike' ? 2.65 : 2.15;
    const clampedYawRate = Math.max(-maxYawRate, Math.min(maxYawRate, yawRate));
    yawRateApplied = clampedYawRate * dirSign;
    state.yaw += yawRateApplied * dt;

    // Tiny realistic lateral kick only under aggressive RWD throttle or handbrake
    if (input.handbrake && absSpeed > 6) {
      vLat += input.steerInput * 4.5 * dt;
    } else if (!is4wd && offRoad && gas > 0.7 && Math.abs(input.steerInput) > 0.55) {
      vLat += -input.steerInput * 2.1 * dt;
    }
  }
  state.angularVel = yawRateApplied;
  const halfTrack = spec.trackWidth * 0.5;
  state.leftTrackSpeed = vFwd - yawRateApplied * halfTrack;
  state.rightTrackSpeed = vFwd + yawRateApplied * halfTrack;

  // 6. Strong Exponential Lateral Tire Grip ("Asphalt Lock" — relaxed while actively crab-shifting a tank)
  const lateralGrip =
    kind === 'tank' && Math.abs(strafe) > 0.05
      ? 1.4
      : input.handbrake
        ? 3.2
        : offRoad
          ? is4wd
            ? 9.2
            : 5.5
          : is4wd
            ? 14.5
            : 13.0;
  vLat *= Math.exp(-lateralGrip * dt);
  if (Math.abs(vLat) < 0.04) vLat = 0;

  // Slip intensity for tire screech / sand crunch / tank pivot grind sound
  const latSlip = Math.min(1, Math.max(0, (Math.abs(vLat) - 1.1) / 4.2));
  const brakeSlip = brake > 0.65 && absSpeed > 7.5 && !offRoad ? Math.min(1, (absSpeed - 7) / 14) * 0.82 : 0;
  const hbSlip = input.handbrake && absSpeed > 3.5 ? Math.min(1, absSpeed / 12) * 0.92 : 0;
  const pivotSlip = kind === 'tank' && Math.abs(yawRateApplied) > 0.25 ? Math.min(1, Math.abs(yawRateApplied) * 0.65) : 0;
  const stuckSlip = state.isStuck && gas > 0.15 ? 0.92 : 0;
  state.slipIntensity = Math.max(latSlip, brakeSlip, hbSlip, pivotSlip, stuckSlip);

  // Recompute updated forward/right vectors after yaw step and reconstruct world velocity
  const nFwdX = -Math.sin(state.yaw);
  const nFwdZ = -Math.cos(state.yaw);
  const nRgtX = Math.cos(state.yaw);
  const nRgtZ = -Math.sin(state.yaw);

  state.vForward = vFwd;
  state.vLateral = vLat;
  state.vx = nFwdX * vFwd + nRgtX * vLat;
  state.vz = nFwdZ * vFwd + nRgtZ * vLat;

  // Advance position
  let nextX = state.x + state.vx * dt;
  let nextZ = state.z + state.vz * dt;

  // 7. Height-aware multi-circle OBB hard collision physics (front, center, rear hull circles)
  state.shatteredPropIds = [];
  const hullRadius = Math.max(0.95, spec.halfWidth);
  const hullOffset = Math.max(0.4, spec.halfLength - hullRadius * 0.85);
  const sampleOffsets = [0, hullOffset, -hullOffset];
  let maxImpact = 0;

  const hullBroadR = hullOffset + hullRadius + 0.25;
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    // Fast broad-phase rejection for 1,000+ world colliders (< 0.03ms per frame on mobile)
    if (
      nextX + hullBroadR < b.minX ||
      nextX - hullBroadR > b.maxX ||
      nextZ + hullBroadR < b.minZ ||
      nextZ - hullBroadR > b.maxZ
    ) {
      continue;
    }
    // Low curbs, flat stones, sandbag rims & rubble (<= 0.42m) are climbable and never hard-block vehicles
    const obsH = b.height ?? 3.0;
    if (obsH <= 0.42 || b.kind === 'curb') continue;

    // Test front, center, and rear circles along vehicle heading
    for (let s = 0; s < sampleOffsets.length; s++) {
      const off = sampleOffsets[s];
      const sx = nextX + nFwdX * off;
      const sz = nextZ + nFwdZ * off;
      const cx = Math.max(b.minX, Math.min(sx, b.maxX));
      const cz = Math.max(b.minZ, Math.min(sz, b.maxZ));
      const dx = sx - cx;
      const dz = sz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= hullRadius * hullRadius) continue;

      // Small destructible wooden crates shatter on contact instead of hard-stopping the vehicle
      if (b.destructiblePropId && b.kind === 'crate') {
        if (!state.shatteredPropIds.includes(b.destructiblePropId)) {
          state.shatteredPropIds.push(b.destructiblePropId);
          state.vx *= 0.92;
          state.vz *= 0.92;
          state.vForward *= 0.92;
        }
        break;
      }

      // Tall solid obstacle (> 0.45m): strict MTV ejection + metallic bounce/damping
      let nx = 0;
      let nz = 0;
      let pen = 0;
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        nx = dx / d;
        nz = dz / d;
        pen = hullRadius - d;
      } else {
        // Circle center inside AABB: eject via shortest face
        const dl = Math.abs(sx - b.minX);
        const dr = Math.abs(b.maxX - sx);
        const dtFace = Math.abs(sz - b.minZ);
        const db = Math.abs(b.maxZ - sz);
        const m = Math.min(dl, dr, dtFace, db);
        if (m === dl) { nx = -1; pen = hullRadius + dl; }
        else if (m === dr) { nx = 1; pen = hullRadius + dr; }
        else if (m === dtFace) { nz = -1; pen = hullRadius + dtFace; }
        else { nz = 1; pen = hullRadius + db; }
      }

      // Extra tiny separation epsilon so chassis never clips or gets stuck on walls
      const push = pen + 0.015;
      nextX += nx * push;
      nextZ += nz * push;

      const vn = state.vx * nx + state.vz * nz;
      if (vn < 0) {
        const impactMag = -vn;
        if (impactMag > maxImpact) {
          maxImpact = impactMag;
          state.hitPosX = cx;
          state.hitPosZ = cz;
          state.hitNormalX = nx;
          state.hitNormalZ = nz;
        }
        // Firm stop + slight realistic rebound & tangential scrub
        const restitution = impactMag > 6 ? 0.28 : 0.14;
        state.vx -= (1 + restitution) * vn * nx;
        state.vz -= (1 + restitution) * vn * nz;
        state.vx *= 0.68;
        state.vz *= 0.68;
        state.vForward = state.vx * nFwdX + state.vz * nFwdZ;
        state.vLateral = state.vx * nRgtX + state.vz * nRgtZ;
      } else {
        // Prevent creeping further into wall even at very low speed
        state.vForward *= 0.7;
      }
    }
  }
  state.x = nextX;
  state.z = nextZ;
  state.lastImpactSpeed = maxImpact;

  // 8. Roll wheels proportional to forward travel distance (plus fast spinning in place when stuck in sand!)
  const spinVel = state.isStuck && gas > 0.1 && state.gearMode !== 'N'
    ? (state.gearMode === 'R' ? -7.5 : 8.5) * gas
    : state.vForward;
  state.wheelSpin += (spinVel / Math.max(0.25, spec.wheelRadius)) * dt;

  // 9. Simulated RPM (0 when engine off; 0.14 idle -> 0.98 redline bounce in Neutral or across gear ratios)
  if (!engineOn) {
    state.rpm += (0 - state.rpm) * (1 - Math.exp(-8.5 * dt));
    if (state.rpm < 0.005) state.rpm = 0;
  } else {
    let targetRpm = 0.14;
    if (state.gearMode === 'N') {
      if (gas > 0.05) {
        // Aggressive free-revving RPM surge + slight redline limiter flutter at peak!
        const bounce = state.rpm > 0.90 ? Math.sin(input.elapsedTime * 34) * 0.055 : 0;
        targetRpm = 0.2 + gas * 0.80 + bounce;
      } else {
        targetRpm = 0.14;
      }
    } else if (state.isStuck && gas > 0.1) {
      targetRpm = 0.55 + gas * 0.34;
    } else if (state.gearMode === 'R') {
      targetRpm = 0.16 + Math.min(0.75, Math.abs(state.vForward) / spec.reverseMaxMps * 0.65 + gas * 0.18);
    } else {
      const gearSpan = maxFwdSpeed / 5;
      const gearStart = (state.autoGear - 1) * gearSpan * 0.85;
      const inGear = Math.max(0, Math.min(1, (Math.abs(state.vForward) - gearStart) / Math.max(2, gearSpan)));
      targetRpm = 0.15 + inGear * 0.68 + gas * 0.16;
      if (state.shiftDipTimer > 0) targetRpm *= 0.62;
    }
    const rpmRate = state.gearMode === 'N' ? (gas > 0.05 ? 11.5 : 5.2) : 10.0;
    state.rpm += (Math.min(1, Math.max(0.12, targetRpm)) - state.rpm) * (1 - Math.exp(-rpmRate * dt));
  }

  // 10. Suspension spring-damper chassis pitch & roll
  const longAccel = (vFwd - prevSpeed) / dt;
  const targetPitch = Math.max(-0.07, Math.min(0.07, longAccel * 0.0028)); // lift nose on accel, dip on brake
  const latG = vFwd * Math.tan(state.steerAngle) / spec.wheelbase;
  const targetRoll = Math.max(-0.09, Math.min(0.09, latG * 0.014 * (is4wd ? 0.88 : 1.1)));

  const kP = 42;
  const cP = 8.5;
  state.pitchVel += ((targetPitch - state.pitch) * kP - state.pitchVel * cP) * dt;
  state.pitch += state.pitchVel * dt;

  const kR = 38;
  const cR = 7.8;
  state.rollVel += ((targetRoll - state.roll) * kR - state.rollVel * cR) * dt;
  state.roll += state.rollVel * dt;

  // Off-road micro-bump oscillation scaled by speed
  const bumpAmp = offRoad ? Math.min(0.045, Math.abs(vFwd) * 0.0028) : Math.min(0.006, Math.abs(vFwd) * 0.0002);
  state.bumpOffset =
    Math.sin(input.elapsedTime * 19.3 + state.x * 0.45) * bumpAmp +
    Math.cos(input.elapsedTime * 27.1 + state.z * 0.37) * bumpAmp * 0.55;
}

/**
 * Pure swept circle-vs-AABB push-out collision solver for on-foot player physics.
 * Prevents walking through buildings, walls, rocks, checkpoints, or vehicles while sliding smoothly along walls.
 */
export function resolvePlayerAabbCollisions(
  x: number,
  z: number,
  radius: number,
  colliders: VehicleColliderBox[],
  playerY = 0,
): { x: number; z: number; hit: boolean } {
  let outX = x;
  let outZ = z;
  let hit = false;
  const r2 = radius * radius;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (b.kind === 'curb' || b.vehicleOnly) continue;
    const obsH = b.height ?? 3.0;
    if (obsH <= 0.55 || playerY >= obsH - 0.1) continue;

    // Fast rejection
    if (outX + radius < b.minX || outX - radius > b.maxX || outZ + radius < b.minZ || outZ - radius > b.maxZ) {
      continue;
    }
    const cx = Math.max(b.minX, Math.min(outX, b.maxX));
    const cz = Math.max(b.minZ, Math.min(outZ, b.maxZ));
    const dx = outX - cx;
    const dz = outZ - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r2) continue;

    hit = true;
    if (d2 > 1e-6) {
      const d = Math.sqrt(d2);
      const push = radius - d + 0.004;
      outX += (dx / d) * push;
      outZ += (dz / d) * push;
    } else {
      // Inside AABB: eject via nearest wall face
      const dl = Math.abs(outX - b.minX);
      const dr = Math.abs(b.maxX - outX);
      const df = Math.abs(outZ - b.minZ);
      const db = Math.abs(b.maxZ - outZ);
      const m = Math.min(dl, dr, df, db);
      if (m === dl) outX = b.minX - radius - 0.005;
      else if (m === dr) outX = b.maxX + radius + 0.005;
      else if (m === df) outZ = b.minZ - radius - 0.005;
      else outZ = b.maxZ + radius + 0.005;
    }
  }
  return { x: outX, z: outZ, hit };
}

/**
 * Resolves solid vehicle-to-vehicle collision using bounding circles derived from VehicleSpec.
 * Pushes the active vehicle cleanly out with realistic rebound and tangential damping.
 */
export function resolveVehicleToVehicleCollisions(
  state: VehiclePhysicsState,
  kind: GroundVehicleKind,
  others: Array<{ x: number; z: number; kind: GroundVehicleKind }>,
): number {
  const spec = VEHICLE_SPECS[kind];
  const rA = Math.max(0.85, (spec.halfWidth + spec.halfLength) * 0.46);
  const nFwdX = -Math.sin(state.yaw);
  const nFwdZ = -Math.cos(state.yaw);
  const nRgtX = Math.cos(state.yaw);
  const nRgtZ = -Math.sin(state.yaw);
  let maxImpact = 0;

  for (let i = 0; i < others.length; i++) {
    const o = others[i];
    const oSpec = VEHICLE_SPECS[o.kind];
    const rB = Math.max(0.85, (oSpec.halfWidth + oSpec.halfLength) * 0.46);
    const minDist = rA + rB;
    const dx = state.x - o.x;
    const dz = state.z - o.z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= minDist * minDist) continue;
    const d = d2 > 1e-5 ? Math.sqrt(d2) : 0.01;
    const nx = dx / d;
    const nz = dz / d;
    const pen = minDist - d + 0.02;
    state.x += nx * pen;
    state.z += nz * pen;
    const vn = state.vx * nx + state.vz * nz;
    if (vn < 0) {
      const impactMag = -vn;
      if (impactMag > maxImpact) {
        maxImpact = impactMag;
        state.hitPosX = o.x + nx * rB;
        state.hitPosZ = o.z + nz * rB;
        state.hitNormalX = nx;
        state.hitNormalZ = nz;
      }
      const rest = impactMag > 5 ? 0.3 : 0.16;
      state.vx -= (1 + rest) * vn * nx;
      state.vz -= (1 + rest) * vn * nz;
      state.vx *= 0.72;
      state.vz *= 0.72;
      state.vForward = state.vx * nFwdX + state.vz * nFwdZ;
      state.vLateral = state.vx * nRgtX + state.vz * nRgtZ;
    }
  }
  if (maxImpact > state.lastImpactSpeed) {
    state.lastImpactSpeed = maxImpact;
  }
  return maxImpact;
}

export interface FootVehicleObstacle {
  x: number;
  z: number;
  yaw: number;
  kind: GroundVehicleKind;
}

/**
 * Pure oriented-bounding-box (OBB) push-out collision solver preventing BOTH the on-foot player
 * AND AI soldiers from walking inside or passing through any parked/stationary vehicle.
 */
export function resolveFootVehicleCollisions(
  x: number,
  z: number,
  footRadius: number,
  vehicles: ReadonlyArray<FootVehicleObstacle>,
  out?: { x: number; z: number; hit: boolean },
): { x: number; z: number; hit: boolean } {
  let outX = x;
  let outZ = z;
  let hit = false;

  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const spec = VEHICLE_SPECS[v.kind];
    const maxR = spec.halfLength + spec.halfWidth + footRadius + 0.35;
    const dx = outX - v.x;
    const dz = outZ - v.z;
    if (dx * dx + dz * dz > maxR * maxR) continue;

    // Transform point into vehicle-local space (yaw=0 faces -Z)
    const cosY = Math.cos(v.yaw);
    const sinY = Math.sin(v.yaw);
    const lx = dx * cosY - dz * sinY;
    const lz = dx * sinY + dz * cosY;

    const hw = spec.halfWidth + footRadius;
    const hl = spec.halfLength + footRadius;
    if (Math.abs(lx) >= hw || Math.abs(lz) >= hl) continue;

    hit = true;
    // Push out along the shallowest penetration axis (stand cleanly beside the vehicle!)
    const penX = hw - Math.abs(lx);
    const penZ = hl - Math.abs(lz);
    let nlx = lx;
    let nlz = lz;
    if (penX < penZ) {
      nlx = (lx >= 0 ? 1 : -1) * (hw + 0.02);
    } else {
      nlz = (lz >= 0 ? 1 : -1) * (hl + 0.02);
    }

    // Rotate pushed local point back into world space
    outX = v.x + nlx * cosY + nlz * sinY;
    outZ = v.z - nlx * sinY + nlz * cosY;
  }

  if (out) {
    out.x = outX;
    out.z = outZ;
    out.hit = hit;
    return out;
  }
  return { x: outX, z: outZ, hit };
}
