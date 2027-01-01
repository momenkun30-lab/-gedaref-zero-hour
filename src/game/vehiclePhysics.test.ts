import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createVehiclePhysicsState,
  getMaxSteerAngleRad,
  resolveFootVehicleCollisions,
  resolvePlayerAabbCollisions,
  resolveVehicleToVehicleCollisions,
  stepVehiclePhysics,
  tryShiftGearMode,
  VEHICLE_SPECS,
  type VehicleColliderBox,
} from './vehiclePhysics';

test('asphalt lock rapidly damps lateral sliding velocity', () => {
  const s = createVehiclePhysicsState(0, 0, 0);
  s.vx = 9.0; // pure sideways velocity while facing -Z
  s.vz = -12.0;
  for (let i = 0; i < 12; i++) {
    stepVehiclePhysics(s, 'vehicle', { gas: 0, brake: 0, steerInput: 0, handbrake: false, onAsphalt: true, elapsedTime: i * 0.03 }, 0.03, []);
  }
  assert.ok(Math.abs(s.vLateral) < 0.6, `expected asphalt lock to damp lateral slip, got ${s.vLateral}`);
});

test('brake pedal in D stops vehicle cleanly at 0 without reversing', () => {
  const s = createVehiclePhysicsState(0, 0, 0);
  for (let i = 0; i < 40; i++) {
    stepVehiclePhysics(s, 'vehicle', { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: true, elapsedTime: i * 0.04 }, 0.04, []);
  }
  assert.ok(s.vForward > 8);
  for (let i = 0; i < 80; i++) {
    stepVehiclePhysics(s, 'vehicle', { gas: 0, brake: 1, steerInput: 0, handbrake: false, onAsphalt: true, elapsedTime: (40 + i) * 0.04 }, 0.04, []);
  }
  assert.ok(s.vForward >= -0.001, `brake in D must not reverse: ${s.vForward}`);
  assert.ok(Math.abs(s.vForward) < 0.05, `expected full stop, got ${s.vForward}`);
  assert.equal(s.gearMode, 'D');
});

test('R gear caps reverse speed strictly below max reverse spec', () => {
  const s = createVehiclePhysicsState(0, 0, 0);
  assert.equal(tryShiftGearMode(s, 'R'), true);
  assert.equal(s.gearMode, 'R');
  for (let i = 0; i < 120; i++) {
    stepVehiclePhysics(s, 'vehicle', { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: true, elapsedTime: i * 0.04 }, 0.04, []);
  }
  assert.ok(s.vForward < 0, 'expected backward motion in R');
  assert.ok(Math.abs(s.vForward) <= VEHICLE_SPECS.vehicle.reverseMaxMps + 0.15);
});

test('D <-> R safe shift gate rejects high-speed gear reversal', () => {
  const s = createVehiclePhysicsState(0, 0, 0);
  s.vForward = 12;
  s.vz = -12;
  assert.equal(tryShiftGearMode(s, 'R'), false);
  assert.equal(s.gearMode, 'D');
});

test('4WD provides stronger off-road acceleration than RWD', () => {
  const rwd = createVehiclePhysicsState(0, 0, 0);
  rwd.driveMode = 'rwd';
  const fwd = createVehiclePhysicsState(0, 0, 0);
  fwd.driveMode = '4wd';
  for (let i = 0; i < 50; i++) {
    stepVehiclePhysics(rwd, 'pickup', { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: false, elapsedTime: i * 0.04 }, 0.04, []);
    stepVehiclePhysics(fwd, 'pickup', { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: false, elapsedTime: i * 0.04 }, 0.04, []);
  }
  assert.ok(fwd.vForward > rwd.vForward, `expected 4WD (${fwd.vForward}) > RWD (${rwd.vForward}) off-road`);
});

test('5-speed automatic transmission progresses gears with speed', () => {
  const s = createVehiclePhysicsState(0, 0, 0);
  let maxGear = 1;
  for (let i = 0; i < 200; i++) {
    stepVehiclePhysics(s, 'vehicle', { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: true, elapsedTime: i * 0.04 }, 0.04, []);
    if (s.autoGear > maxGear) maxGear = s.autoGear;
  }
  assert.ok(maxGear >= 4, `expected auto gear to climb to 4+, got ${maxGear}`);
});

test('speed-sensitive steering narrows wheel angle at highway speed', () => {
  const low = getMaxSteerAngleRad(2);
  const high = getMaxSteerAngleRad(30);
  assert.ok(low > high * 2, `expected low speed (${low}) >> high speed (${high})`);
});

test('solid AABB wall collision stops and bounces vehicle out of collider', () => {
  const s = createVehiclePhysicsState(0, 0, 0);
  s.vForward = 16;
  s.vz = -16;
  const walls = [{ minX: -5, maxX: 5, minZ: -8, maxZ: -3 }];
  let hit = false;
  for (let i = 0; i < 30; i++) {
    stepVehiclePhysics(s, 'vehicle', { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: true, elapsedTime: i * 0.03 }, 0.03, walls);
    if (s.lastImpactSpeed > 0) hit = true;
  }
  assert.ok(hit, 'expected collision impact event');
  assert.ok(s.z > -3.0, `vehicle penetrated wall: z=${s.z}`);
});

test('tank neutral pivot rotates in place with counter-rotating left/right track speeds', () => {
  const s = createVehiclePhysicsState(0, 0, 0);
  for (let i = 0; i < 15; i++) {
    stepVehiclePhysics(
      s,
      'tank',
      { gas: 0, brake: 0, steerInput: 1, handbrake: false, onAsphalt: false, elapsedTime: i * 0.04 },
      0.04,
      [],
    );
  }
  assert.ok(s.yaw > 0.25, `expected tank to pivot left in place, yaw=${s.yaw}`);
  assert.ok(Math.abs(s.x) < 0.05 && Math.abs(s.z) < 0.05, `expected in-place pivot, got (${s.x}, ${s.z})`);
  assert.ok(s.leftTrackSpeed < -0.5 && s.rightTrackSpeed > 0.5, `tracks must counter-rotate: L=${s.leftTrackSpeed}, R=${s.rightTrackSpeed}`);
  assert.ok(Math.abs(s.leftTrackSpeed + s.rightTrackSpeed) < 0.05, `expected symmetric pivot track speeds: L=${s.leftTrackSpeed}, R=${s.rightTrackSpeed}`);
});

test('tank lateral crab maneuver shifts sideways cleanly', () => {
  const s = createVehiclePhysicsState(0, 0, 0);
  for (let i = 0; i < 20; i++) {
    stepVehiclePhysics(
      s,
      'tank',
      { gas: 0, brake: 0, steerInput: 0, handbrake: false, onAsphalt: false, elapsedTime: i * 0.04, strafeInput: -1 },
      0.04,
      [],
    );
  }
  assert.ok(s.x > 1.5, `expected lateral crab right (+X), got x=${s.x}`);
  assert.ok(Math.abs(s.z) < 0.1, `expected negligible forward drift during pure crab, got z=${s.z}`);
});

test('height-aware hard collision stops vehicle before tall wall (height > 0.45m)', () => {
  const s = createVehiclePhysicsState(0, 0, 0);
  s.vForward = 14;
  s.vz = -14;
  const walls = [{ minX: -6, maxX: 6, minZ: -7, maxZ: -4, height: 3.5, kind: 'wall' as const }];
  let hit = false;
  for (let i = 0; i < 40; i++) {
    stepVehiclePhysics(s, 'vehicle', { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: true, elapsedTime: i * 0.03 }, 0.03, walls);
    if (s.lastImpactSpeed > 0) hit = true;
  }
  assert.ok(hit, 'expected impact against tall solid wall');
  assert.ok(s.z > -4.0, `vehicle penetrated tall wall: z=${s.z}`);
  assert.ok(s.hitNormalZ > 0.5, `expected outward +Z collision normal, got ${s.hitNormalZ}`);
});

test('climbable low obstacle (height <= 0.42m) does not block vehicle', () => {
  const s = createVehiclePhysicsState(0, 0, 0);
  s.vForward = 12;
  s.vz = -12;
  const curbs = [{ minX: -6, maxX: 6, minZ: -6, maxZ: -4, height: 0.3, kind: 'curb' as const }];
  for (let i = 0; i < 35; i++) {
    stepVehiclePhysics(s, 'vehicle', { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: true, elapsedTime: i * 0.03 }, 0.03, curbs);
    assert.equal(s.lastImpactSpeed, 0, 'low curb must never trigger hard wall stop');
  }
  assert.ok(s.z < -8.0, `vehicle should drive cleanly over low curb, got z=${s.z}`);
});

test('destructible wooden crate shatters on vehicle contact without stopping vehicle', () => {
  const s = createVehiclePhysicsState(0, 0, 0);
  s.vForward = 12;
  s.vz = -12;
  const crates = [{ minX: -1.5, maxX: 1.5, minZ: -5, maxZ: -3.5, height: 1.1, kind: 'crate' as const, destructiblePropId: 'crate-1' }];
  let shattered = false;
  for (let i = 0; i < 25; i++) {
    stepVehiclePhysics(s, 'vehicle', { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: true, elapsedTime: i * 0.03 }, 0.03, crates);
    if (s.shatteredPropIds.includes('crate-1')) shattered = true;
  }
  assert.ok(shattered, 'expected crate-1 to shatter into shatteredPropIds');
  assert.ok(s.z < -5.5, `vehicle should smash through crate, got z=${s.z}`);
});

test('resolvePlayerAabbCollisions blocks walking through solid walls and allows sliding', () => {
  const walls = [{ minX: -5, maxX: 5, minZ: -8, maxZ: -3, height: 6.0, kind: 'building' as const }];
  const blocked = resolvePlayerAabbCollisions(0.2, -2.7, 0.55, walls, 0);
  assert.equal(blocked.hit, true);
  assert.ok(blocked.z >= -2.45 - 0.001, `expected player pushed outside +Z wall face, got z=${blocked.z}`);
  assert.ok(Math.abs(blocked.x - 0.2) < 0.001, 'expected lateral coordinate preserved for clean sliding');

  const cleared = resolvePlayerAabbCollisions(0, -5, 0.55, walls, 7.0);
  assert.equal(cleared.hit, false, 'player standing on top of roof above wall height must not collide');
});

test('NOS boost accelerates vehicle past 130 km/h (36.1 m/s)', () => {
  const s = createVehiclePhysicsState(0, 0, 0);
  for (let i = 0; i < 320; i++) {
    stepVehiclePhysics(
      s,
      'pickup',
      { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: true, elapsedTime: i * 0.03, boost: true },
      0.03,
      [],
    );
  }
  assert.ok(s.vForward >= 36.1, `expected boost speed >= 130 km/h (36.1 m/s), got ${(s.vForward * 3.6).toFixed(1)} km/h`);
});

test('tactical desert dirt bike accelerates faster and reaches higher top speed than armored MRAP', () => {
  const bike = createVehiclePhysicsState(0, 0, 0);
  const mrap = createVehiclePhysicsState(0, 0, 0);
  for (let i = 0; i < 60; i++) {
    stepVehiclePhysics(bike, 'bike', { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: false, elapsedTime: i * 0.03 }, 0.03, []);
    stepVehiclePhysics(mrap, 'vehicle', { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: false, elapsedTime: i * 0.03 }, 0.03, []);
  }
  assert.ok(bike.vForward > mrap.vForward, `expected bike (${bike.vForward.toFixed(1)}) > MRAP (${mrap.vForward.toFixed(1)})`);
  assert.ok(VEHICLE_SPECS.bike.maxSpeedAsphaltMps > VEHICLE_SPECS.vehicle.maxSpeedAsphaltMps);
});

test('resolveVehicleToVehicleCollisions separates overlapping vehicles and rebounds velocity', () => {
  const s = createVehiclePhysicsState(0, 2.0, 0);
  s.vx = 0;
  s.vz = -10;
  s.vForward = 10;
  const impact = resolveVehicleToVehicleCollisions(s, 'vehicle', [{ x: 0, z: 0, kind: 'truck' }]);
  assert.ok(impact >= 9.5, `expected impact speed >= 9.5, got ${impact}`);
  assert.ok(s.z > 2.2, `expected vehicle pushed cleanly outside truck, got z=${s.z}`);
  assert.ok(s.vz >= 0, `expected forward velocity rebounded/halted, got vz=${s.vz}`);
});

test('flagpole and tree colliders stop ground vehicles solidly', () => {
  const s = createVehiclePhysicsState(0, 0, 0);
  const colliders = [
    { minX: -0.6, maxX: 0.6, minZ: -5.6, maxZ: -4.4, height: 12, kind: 'flagpole' as const },
  ];
  for (let i = 0; i < 45; i++) {
    stepVehiclePhysics(
      s,
      'pickup',
      { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: true, elapsedTime: i * 0.03 },
      0.03,
      colliders,
    );
  }
  assert.ok(s.z > -4.4, `vehicle should be blocked by flagpole collider, got z=${s.z}`);
});

test('Neutral (N) gear revs engine RPM high with zero forward thrust', () => {
  const s = createVehiclePhysicsState(0, 0, 0);
  assert.equal(tryShiftGearMode(s, 'N'), true);
  assert.equal(s.gearMode, 'N');
  for (let i = 0; i < 40; i++) {
    stepVehiclePhysics(
      s,
      'pickup',
      { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: true, elapsedTime: i * 0.04 },
      0.04,
      [],
    );
  }
  assert.ok(s.rpm > 0.85, `expected high free-rev RPM in N, got ${s.rpm}`);
  assert.ok(Math.abs(s.vForward) < 0.05 && Math.abs(s.z) < 0.05, `vehicle must stay stationary in N, got v=${s.vForward}, z=${s.z}`);
});

test('desert sand stuck triggers only at low speed in RWD and clears immediately with 4WD', () => {
  // Fast driving in RWD must NOT get stuck
  const fast = createVehiclePhysicsState(0, 0, 0, 'rwd');
  fast.vForward = 12;
  fast.vz = -12;
  for (let i = 0; i < 50; i++) {
    stepVehiclePhysics(
      fast,
      'pickup',
      { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: false, elapsedTime: i * 0.04 },
      0.04,
      [],
    );
  }
  assert.equal(fast.isStuck, false, 'fast desert driving must never get stuck');

  // Slow start in soft sand in RWD while holding gas gets stuck (simulate heavy slope/low speed)
  const slow = createVehiclePhysicsState(0, 0, 0, 'rwd');
  for (let i = 0; i < 45; i++) {
    // Keep speed capped low as if trying to creep from standstill in deep sand
    slow.vx *= 0.2;
    slow.vz *= 0.2;
    stepVehiclePhysics(
      slow,
      'pickup',
      { gas: 0.45, brake: 0, steerInput: 0, handbrake: false, onAsphalt: false, elapsedTime: i * 0.04 },
      0.04,
      [],
    );
  }
  assert.equal(slow.isStuck, true, 'creeping slowly in soft sand in RWD must trigger isStuck');

  // Enabling 4WD immediately releases the vehicle and lets it pull away cleanly
  slow.driveMode = '4wd';
  for (let i = 0; i < 20; i++) {
    stepVehiclePhysics(
      slow,
      'pickup',
      { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: false, elapsedTime: 2 + i * 0.04 },
      0.04,
      [],
    );
  }
  assert.equal(slow.isStuck, false, 'enabling 4WD must immediately unstick vehicle');
  assert.ok(slow.vForward > 3.0, `vehicle must accelerate out of sand in 4WD, got ${slow.vForward}`);
});

test('engineRunning=false prevents acceleration, tank pivot, and holds RPM at 0 until started', () => {
  const car = createVehiclePhysicsState(0, 0, 0, '4wd', false);
  for (let i = 0; i < 20; i++) {
    stepVehiclePhysics(car, 'vehicle', { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: true, elapsedTime: i * 0.04 }, 0.04, []);
  }
  assert.equal(car.vForward, 0, 'car must not move while engine is off');
  assert.equal(car.rpm, 0, 'car RPM must stay 0 while engine is off');

  const tank = createVehiclePhysicsState(0, 0, 0, '4wd', false);
  for (let i = 0; i < 20; i++) {
    stepVehiclePhysics(tank, 'tank', { gas: 1, brake: 0, steerInput: 1, strafeInput: 1, handbrake: false, onAsphalt: false, elapsedTime: i * 0.04 }, 0.04, []);
  }
  assert.equal(tank.yaw, 0, 'tank must not pivot while engine is off');
  assert.equal(tank.vForward, 0, 'tank must not drive while engine is off');

  car.engineRunning = true;
  for (let i = 0; i < 25; i++) {
    stepVehiclePhysics(car, 'vehicle', { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: true, elapsedTime: 1 + i * 0.04 }, 0.04, []);
  }
  assert.ok(car.vForward > 4, `car must drive cleanly once engine is started, got ${car.vForward}`);
  assert.ok(car.rpm > 0.2, `car RPM must rise once engine is started, got ${car.rpm}`);
});

test('resolveFootVehicleCollisions ejects on-foot player and AI soldiers out of parked vehicles', () => {
  const vehicles = [
    { x: 10, z: 20, yaw: 0, kind: 'vehicle' as const },
    { x: -15, z: 5, yaw: Math.PI / 2, kind: 'tank' as const },
  ];
  // Inside parked car side -> pushed cleanly outside side wall
  const resCar = resolveFootVehicleCollisions(10.2, 20.0, 0.45, vehicles);
  assert.equal(resCar.hit, true);
  assert.ok(Math.abs(resCar.x - 10) >= VEHICLE_SPECS.vehicle.halfWidth + 0.45, `player stayed inside car: x=${resCar.x}`);

  // Inside rotated tank -> pushed cleanly outside hull
  const resTank = resolveFootVehicleCollisions(-15.0, 5.2, 0.45, vehicles);
  assert.equal(resTank.hit, true);
  assert.ok(
    Math.abs(resTank.z - 5) >= VEHICLE_SPECS.tank.halfWidth + 0.45 ||
    Math.abs(resTank.x - -15) >= VEHICLE_SPECS.tank.halfLength + 0.45,
    `entity stayed inside tank: (${resTank.x}, ${resTank.z})`,
  );

  // Far away -> untouched
  const resFar = resolveFootVehicleCollisions(50, 50, 0.45, vehicles);
  assert.equal(resFar.hit, false);
  assert.equal(resFar.x, 50);
  assert.equal(resFar.z, 50);
});

test('default vehicle state starts ready to drive with responsive left/right/reverse steering', () => {
  const left = createVehiclePhysicsState(0, 0, 0);
  assert.equal(left.engineRunning, true, 'boarding default must unlock driving immediately');
  for (let i = 0; i < 30; i++) {
    stepVehiclePhysics(left, 'vehicle', { gas: 0.7, brake: 0, steerInput: 1, handbrake: false, onAsphalt: true, elapsedTime: i * 0.03 }, 0.03, []);
  }
  assert.ok(left.yaw > 0.15, `left steer must increase yaw, got ${left.yaw}`);
  assert.ok(left.x < -0.2, `turning left facing -Z must move toward -X, got ${left.x}`);

  const right = createVehiclePhysicsState(0, 0, 0);
  for (let i = 0; i < 30; i++) {
    stepVehiclePhysics(right, 'vehicle', { gas: 0.7, brake: 0, steerInput: -1, handbrake: false, onAsphalt: true, elapsedTime: i * 0.03 }, 0.03, []);
  }
  assert.ok(right.yaw < -0.15, `right steer must decrease yaw, got ${right.yaw}`);
  assert.ok(right.x > 0.2, `turning right facing -Z must move toward +X, got ${right.x}`);

  const rev = createVehiclePhysicsState(0, 0, 0);
  assert.equal(tryShiftGearMode(rev, 'R'), true);
  for (let i = 0; i < 30; i++) {
    stepVehiclePhysics(rev, 'vehicle', { gas: 0.7, brake: 0, steerInput: 1, handbrake: false, onAsphalt: true, elapsedTime: i * 0.03 }, 0.03, []);
  }
  assert.ok(rev.vForward < 0 && rev.yaw < -0.1, `reversing with left wheel lock must invert yaw negative, got yaw=${rev.yaw}`);
});

test('vehicleOnly enterable building collider blocks vehicles while letting on-foot players walk inside', () => {
  const colliders: VehicleColliderBox[] = [
    { minX: -10, maxX: 10, minZ: -10, maxZ: 10, height: 18, kind: 'building', vehicleOnly: true },
    { minX: -10, maxX: -8.8, minZ: -10, maxZ: 10, height: 18, kind: 'wall' },
  ];
  // On-foot player walking through center doorway enters cleanly
  const playerDoor = resolvePlayerAabbCollisions(0, 0, 0.45, colliders, 0);
  assert.equal(playerDoor.hit, false);
  // On-foot player walking into solid side wall gets pushed out
  const playerWall = resolvePlayerAabbCollisions(-9.2, 0, 0.45, colliders, 0);
  assert.equal(playerWall.hit, true);
  // Vehicle driving toward building stops solidly outside footprint
  const car = createVehiclePhysicsState(0, 14, 0);
  for (let i = 0; i < 40; i++) {
    stepVehiclePhysics(car, 'vehicle', { gas: 1, brake: 0, steerInput: 0, handbrake: false, onAsphalt: true, elapsedTime: i * 0.03 }, 0.03, colliders);
  }
  assert.ok(car.z >= 10, `vehicle must stop outside enterable building wall, got z=${car.z.toFixed(2)}`);
});

