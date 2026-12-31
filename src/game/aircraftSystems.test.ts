import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cycleHardpointIndex,
  stepJetAero,
  stepDroneTakeoffRoll,
  DRONE_LIFTOFF_SPEED,
} from './aircraftSystems';

test('cycleHardpointIndex alternates cleanly across all wing/pylon hardpoints', () => {
  const r0 = cycleHardpointIndex(0, 5);
  assert.deepEqual(r0, { launchIdx: 0, nextIdx: 1 });
  const r1 = cycleHardpointIndex(r0.nextIdx, 5);
  assert.deepEqual(r1, { launchIdx: 1, nextIdx: 2 });
  const rLast = cycleHardpointIndex(4, 5);
  assert.deepEqual(rLast, { launchIdx: 4, nextIdx: 0 });
  const rSingle = cycleHardpointIndex(3, 1);
  assert.deepEqual(rSingle, { launchIdx: 0, nextIdx: 0 });
});

test('stepJetAero keeps jet rolling on runway below liftoff speed and rotates cleanly at takeoff', () => {
  const slow = stepJetAero({
    variant: 'f15e',
    throttle: 0.4,
    speed: 18,
    yaw: 0,
    pitch: 0,
    roll: 0,
    altitudeAboveGround: 0,
    turnInput: 1,
    pitchInput: 1,
    throttleDelta: 0,
    gearDown: true,
    gearProgress: 1,
    dt: 0.03,
  });
  assert.equal(slow.airborne, false);
  assert.ok(slow.yaw > 0, 'nosewheel steering should turn jet on runway');
  assert.equal(slow.roll, 0, 'wings remain level on runway');

  const airborne = stepJetAero({
    variant: 'f2a',
    throttle: 0.85,
    speed: 100,
    yaw: 0,
    pitch: 0.1,
    roll: 0.4,
    altitudeAboveGround: 28,
    turnInput: -1,
    pitchInput: 0.5,
    throttleDelta: 0,
    gearDown: false,
    gearProgress: 1,
    dt: 0.03,
  });
  assert.equal(airborne.airborne, true);
  assert.ok(airborne.gearProgress < 1, 'retracting gear should animate smoothly toward 0');
  assert.ok(airborne.pitch > 0.1, 'pitch up input should increase pitch angle');
});

test('stepJetAero airbrake reduces speed faster than neutral throttle', () => {
  const base = {
    variant: 'su57' as const,
    throttle: 0.6,
    speed: 160,
    yaw: 0,
    pitch: 0,
    roll: 0,
    altitudeAboveGround: 120,
    turnInput: 0,
    pitchInput: 0,
    gearDown: false,
    gearProgress: 0,
    dt: 0.03,
  };
  const coast = stepJetAero({ ...base, throttleDelta: 0 });
  const brake = stepJetAero({ ...base, throttleDelta: -1 });
  assert.ok(brake.speed < coast.speed, 'airbrake must decelerate jet faster');
});

test('stepDroneTakeoffRoll accelerates along ground before climbing smoothly to cruise altitude', () => {
  let phase: 'parked' | 'rolling' | 'airborne' = 'rolling';
  let gs = 0;
  let alt = 0;
  let totalDist = 0;

  // First half-second must still stay on ground accelerating
  for (let i = 0; i < 15; i++) {
    const out = stepDroneTakeoffRoll({
      phase,
      groundSpeed: gs,
      altitudeAboveGround: alt,
      targetCruiseAlt: 36,
      dt: 0.033,
    });
    phase = out.phase;
    gs = out.groundSpeed;
    alt = out.altitudeAboveGround;
    totalDist += out.forwardDistDelta;
  }
  assert.equal(phase, 'rolling');
  assert.equal(alt, 0);
  assert.ok(gs > 5, 'drone must gain speed during ground roll');
  assert.ok(totalDist > 1.0, 'drone must roll forward across ground before lifting off');

  // Continue until airborne
  for (let i = 0; i < 200; i++) {
    const out = stepDroneTakeoffRoll({
      phase,
      groundSpeed: gs,
      altitudeAboveGround: alt,
      targetCruiseAlt: 36,
      dt: 0.033,
    });
    phase = out.phase;
    gs = out.groundSpeed;
    alt = out.altitudeAboveGround;
  }
  assert.ok(gs >= DRONE_LIFTOFF_SPEED);
  assert.equal(phase, 'airborne');
  assert.ok(alt >= 35, 'drone should reach cruise altitude after takeoff roll');
});
