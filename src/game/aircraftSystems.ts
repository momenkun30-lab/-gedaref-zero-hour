export type JetModelVariant = 'f15e' | 'f2a' | 'su57';

export type DroneTakeoffPhase = 'parked' | 'rolling' | 'airborne';

export interface JetFlightProfile {
  maxSpeed: number;
  cruiseSpeed: number;
  minFlyingSpeed: number;
  liftoffSpeed: number;
  turnRate: number;
  rollRate: number;
  maxBank: number;
  pitchRate: number;
  accelRate: number;
  brakeRate: number;
}

export const JET_PROFILES: Record<JetModelVariant, JetFlightProfile> = {
  f15e: {
    maxSpeed: 215,
    cruiseSpeed: 96,
    minFlyingSpeed: 42,
    liftoffSpeed: 54,
    turnRate: 1.28,
    rollRate: 2.8,
    maxBank: 1.08,
    pitchRate: 0.92,
    accelRate: 34,
    brakeRate: 46,
  },
  f2a: {
    maxSpeed: 198,
    cruiseSpeed: 88,
    minFlyingSpeed: 38,
    liftoffSpeed: 48,
    turnRate: 1.52,
    rollRate: 3.3,
    maxBank: 1.18,
    pitchRate: 1.04,
    accelRate: 32,
    brakeRate: 44,
  },
  su57: {
    maxSpeed: 232,
    cruiseSpeed: 105,
    minFlyingSpeed: 40,
    liftoffSpeed: 52,
    turnRate: 1.46,
    rollRate: 3.4,
    maxBank: 1.22,
    pitchRate: 1.12,
    accelRate: 40,
    brakeRate: 52,
  },
};

/** Cycles through wing/pylon hardpoints so missiles fire alternatingly left/right/inner/outer. */
export function cycleHardpointIndex(currentIdx: number, totalHardpoints: number): { launchIdx: number; nextIdx: number } {
  const safeTotal = Math.max(1, Math.floor(totalHardpoints));
  const launchIdx = ((Math.floor(currentIdx) % safeTotal) + safeTotal) % safeTotal;
  const nextIdx = (launchIdx + 1) % safeTotal;
  return { launchIdx, nextIdx };
}

export function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function dampVal(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export interface JetAeroInput {
  variant: JetModelVariant;
  throttle: number;
  speed: number;
  yaw: number;
  pitch: number;
  roll: number;
  altitudeAboveGround: number;
  turnInput: number; // +1 left, -1 right
  pitchInput: number; // +1 nose up, -1 nose down
  throttleDelta: number; // +1 throttle up, -1 airbrake / throttle down
  gearDown: boolean;
  gearProgress: number; // 1 = fully down, 0 = fully stowed
  dt: number;
}

export interface JetAeroOutput {
  throttle: number;
  speed: number;
  yaw: number;
  pitch: number;
  roll: number;
  airborne: boolean;
  gearProgress: number;
  gearDragFactor: number;
}

/**
 * Pure AAA-style jet aerodynamics step:
 * - Ground runway roll with steerable yaw before reaching liftoff speed
 * - Banked turn coupling (roll naturally carves heading like modern flight sims)
 * - Retractable gear adds realistic drag when deployed and stows smoothly once airborne
 */
export function stepJetAero(input: JetAeroInput): JetAeroOutput {
  const p = JET_PROFILES[input.variant];
  const dt = Math.max(0.001, Math.min(0.05, input.dt));
  const throttle = clampVal(input.throttle + input.throttleDelta * dt * 0.62, 0, 1);

  const onGround = input.altitudeAboveGround < 0.75;
  const gearTarget = input.gearDown ? 1 : 0;
  const gearProgress = clampVal(
    input.gearProgress + Math.sign(gearTarget - input.gearProgress) * dt * 0.95,
    0,
    1,
  );
  const effectiveGear = Math.abs(gearTarget - gearProgress) < dt ? gearTarget : gearProgress;
  const gearDragFactor = effectiveGear > 0.15 ? 0.91 + (1 - effectiveGear) * 0.09 : 1.0;

  const isAirbraking = input.throttleDelta < -0.1;
  const targetSpeed = (throttle * p.maxSpeed) * gearDragFactor * (isAirbraking ? 0.72 : 1.0);
  const speedLambda = isAirbraking ? 3.2 : targetSpeed > input.speed ? 1.85 : 1.45;
  const speed = Math.max(0, dampVal(input.speed, targetSpeed, speedLambda, dt));

  const airborne = !onGround || (speed >= p.liftoffSpeed && input.pitchInput > 0.08);
  let yaw = input.yaw;
  let pitch = input.pitch;
  let roll = input.roll;

  if (!airborne) {
    // Runway taxi & takeoff roll: crisp nosewheel steering, wings level
    const steerScale = clampVal(speed / 16, 0.18, 1.0);
    yaw += input.turnInput * steerScale * dt * 0.92;
    roll = dampVal(roll, 0, 9.0, dt);
    const noseUpAllowed = speed >= p.liftoffSpeed * 0.85 ? 0.24 : 0.02;
    pitch = clampVal(dampVal(pitch, input.pitchInput > 0.05 ? noseUpAllowed : 0, 6.0, dt), 0, 0.28);
  } else {
    // Airborne: agile roll-banked turns + smooth pitch authority
    const targetRoll = clampVal(input.turnInput * p.maxBank, -p.maxBank, p.maxBank);
    roll = dampVal(roll, targetRoll, p.rollRate * 2.2, dt);
    const bankTurnBoost = Math.sin(roll) * p.turnRate * 0.82;
    yaw += (input.turnInput * p.turnRate * 0.42 + bankTurnBoost) * dt;
    pitch = clampVal(pitch + input.pitchInput * p.pitchRate * dt, -0.78, 0.78);
    // Gentle self-centering pitch when hands are off stick near low altitude
    if (Math.abs(input.pitchInput) < 0.04 && input.altitudeAboveGround < 18) {
      pitch = dampVal(pitch, 0.12, 2.5, dt);
    }
  }

  return {
    throttle,
    speed,
    yaw,
    pitch,
    roll,
    airborne: !onGround || input.altitudeAboveGround > 3.2 || (speed >= p.liftoffSpeed && pitch > 0.05),
    gearProgress: effectiveGear,
    gearDragFactor,
  };
}

export interface DroneTakeoffInput {
  phase: DroneTakeoffPhase;
  groundSpeed: number;
  altitudeAboveGround: number;
  targetCruiseAlt: number;
  dt: number;
}

export interface DroneTakeoffOutput {
  phase: DroneTakeoffPhase;
  groundSpeed: number;
  altitudeAboveGround: number;
  forwardDistDelta: number;
  pitchRad: number;
}

export const DRONE_LIFTOFF_SPEED = 24; // m/s
export const DRONE_ROLL_ACCEL = 11.5; // m/s^2

/**
 * Pure runway rolling takeoff state machine for the tactical UAV drone.
 * Instead of teleporting straight into the sky, the drone accelerates across the ground pad,
 * rotates nose-up once takeoff speed is hit, and smoothly climbs to cruise altitude.
 */
export function stepDroneTakeoffRoll(input: DroneTakeoffInput): DroneTakeoffOutput {
  const dt = Math.max(0.001, Math.min(0.05, input.dt));
  if (input.phase === 'parked') {
    return {
      phase: 'parked',
      groundSpeed: 0,
      altitudeAboveGround: input.altitudeAboveGround,
      forwardDistDelta: 0,
      pitchRad: 0,
    };
  }
  if (input.phase === 'rolling') {
    const groundSpeed = Math.min(DRONE_LIFTOFF_SPEED + 8, input.groundSpeed + DRONE_ROLL_ACCEL * dt);
    const forwardDistDelta = groundSpeed * dt;
    if (groundSpeed >= DRONE_LIFTOFF_SPEED) {
      const nextAlt = input.altitudeAboveGround + 7.5 * dt;
      return {
        phase: nextAlt >= input.targetCruiseAlt * 0.7 ? 'airborne' : 'rolling',
        groundSpeed,
        altitudeAboveGround: nextAlt,
        forwardDistDelta,
        pitchRad: 0.22,
      };
    }
    return {
      phase: 'rolling',
      groundSpeed,
      altitudeAboveGround: input.altitudeAboveGround,
      forwardDistDelta,
      pitchRad: groundSpeed > DRONE_LIFTOFF_SPEED * 0.75 ? 0.08 : 0,
    };
  }
  // airborne
  const nextAlt = input.altitudeAboveGround < input.targetCruiseAlt
    ? Math.min(input.targetCruiseAlt, input.altitudeAboveGround + 11.0 * dt)
    : input.altitudeAboveGround;
  return {
    phase: 'airborne',
    groundSpeed: Math.max(DRONE_LIFTOFF_SPEED, input.groundSpeed),
    altitudeAboveGround: nextAlt,
    forwardDistDelta: 0,
    pitchRad: 0,
  };
}
