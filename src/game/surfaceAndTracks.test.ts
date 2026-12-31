import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getTrimmedRoadSegment,
  getWheelSinkOffset,
  registerRenderedTerrainHeightGrid,
  ROAD_SEGMENTS,
  sampleDriveSurfaceHeight,
  sampleFourWheelPose,
  sampleRenderedTerrainHeight,
} from './worldLayout';
import { computeTrackOpacity, TRACK_FADE_SEC, TRACK_HOLD_SEC } from './tireTracks';
import { VEHICLE_SPECS } from './vehiclePhysics';

test('sampleDriveSurfaceHeight returns exact pad elevations and materials', () => {
  // Friendly HQ entrance plaza (48x38 centered at -4800, -120+27=-93)
  const plaza = sampleDriveSurfaceHeight(-4800, -93);
  assert.equal(plaza.surface, 'concrete');
  assert.ok(Math.abs(plaza.y - 0.17) < 1e-4, `plaza y=${plaza.y}`);
  assert.equal(plaza.ny, 1);

  // Friendly Motor Pool pad (-4580, 290)
  const mp = sampleDriveSurfaceHeight(-4580, 290);
  assert.equal(mp.surface, 'concrete');
  assert.ok(Math.abs(mp.y - 0.1) < 1e-4, `motorpool y=${mp.y}`);

  // Friendly Hangar apron (-5400-125=-5525, -740+52=-688)
  const apron = sampleDriveSurfaceHeight(-5525, -688);
  assert.equal(apron.surface, 'concrete');
  assert.ok(Math.abs(apron.y - 0.1) < 1e-4, `apron y=${apron.y}`);

  // Friendly Runway (-5400, -740)
  const runway = sampleDriveSurfaceHeight(-5400, -740);
  assert.equal(runway.surface, 'asphalt');
  assert.ok(Math.abs(runway.y - 0.11) < 1e-4, `runway y=${runway.y}`);

  // Main highway road (far from pads)
  const hwy = sampleDriveSurfaceHeight(-2000, 0);
  assert.equal(hwy.surface, 'asphalt');
  assert.ok(Math.abs(hwy.y - 0.08) < 1e-4, `highway y=${hwy.y}`);

  // Open desert dune with unit normal via both return object and optional outNormal
  const outN = { x: 0, y: 0, z: 0 };
  const sand = sampleDriveSurfaceHeight(-3000, 1200, outN);
  assert.equal(sand.surface, 'sand');
  const nLen = Math.hypot(sand.nx, sand.ny, sand.nz);
  assert.ok(Math.abs(nLen - 1) < 1e-3, `normal length should be 1, got ${nLen}`);
  assert.ok(Math.abs(outN.x - sand.nx) < 1e-6 && Math.abs(outN.y - sand.ny) < 1e-6 && Math.abs(outN.z - sand.nz) < 1e-6);
  assert.ok(sand.ny > 0.7, `desert normal ny=${sand.ny}`);
});

test('getWheelSinkOffset sinks deeper in soft sand (0.04m) than hard asphalt/concrete (0.008m)', () => {
  const sandSink = getWheelSinkOffset('sand');
  const gravelSink = getWheelSinkOffset('gravel');
  const asphaltSink = getWheelSinkOffset('asphalt');
  const concreteSink = getWheelSinkOffset('concrete');

  assert.equal(sandSink, 0.04);
  assert.equal(gravelSink, 0.02);
  assert.equal(asphaltSink, 0.008);
  assert.equal(concreteSink, 0.008);
  assert.ok(sandSink > gravelSink && gravelSink > asphaltSink);
});

test('sampleFourWheelPose stays flat on engineered pads and follows slopes on desert dunes', () => {
  const fl = { lx: -1.06, lz: -1.62 };
  const fr = { lx: 1.06, lz: -1.62 };
  const rl = { lx: -1.06, lz: 1.56 };
  const rr = { lx: 1.06, lz: 1.56 };

  const padPose = sampleFourWheelPose(-4800, -93, 0, fl, fr, rl, rr);
  assert.equal(padPose.surface, 'concrete');
  assert.ok(Math.abs(padPose.pitch) < 1e-4);
  assert.ok(Math.abs(padPose.roll) < 1e-4);
  assert.ok(Math.abs(padPose.chassisY - (0.17 - 0.008)) < 1e-4);

  // Sample multiple dune locations to confirm pitch/roll responds to terrain slope
  let sawSlope = false;
  for (let x = -3200; x <= -1600; x += 200) {
    const pose = sampleFourWheelPose(x, 1100 + (x % 300), 0.3, fl, fr, rl, rr);
    assert.equal(pose.surface, 'sand');
    if (Math.abs(pose.pitch) > 0.002 || Math.abs(pose.roll) > 0.002) {
      sawSlope = true;
      break;
    }
  }
  assert.ok(sawSlope, 'expected non-zero terrain-following pitch/roll on desert dunes');
});

test('computeTrackOpacity holds 0.75 peak for 15s then fades monotonically to 0 over 35s', () => {
  const peak = 0.75;
  assert.equal(TRACK_HOLD_SEC, 15);
  assert.equal(TRACK_FADE_SEC, 35);
  assert.equal(computeTrackOpacity(-1), peak);
  assert.equal(computeTrackOpacity(0), peak);
  assert.equal(computeTrackOpacity(TRACK_HOLD_SEC * 0.5), peak);
  assert.equal(computeTrackOpacity(TRACK_HOLD_SEC), peak);

  let prev = peak;
  for (let t = TRACK_HOLD_SEC + 1; t < TRACK_HOLD_SEC + TRACK_FADE_SEC; t += 2) {
    const cur = computeTrackOpacity(t);
    assert.ok(cur < prev, `expected strictly decreasing opacity at t=${t}: ${cur} vs ${prev}`);
    assert.ok(cur > 0, `expected non-zero opacity during fade at t=${t}`);
    prev = cur;
  }

  assert.equal(computeTrackOpacity(TRACK_HOLD_SEC + TRACK_FADE_SEC), 0);
  assert.equal(computeTrackOpacity(TRACK_HOLD_SEC + TRACK_FADE_SEC + 15), 0);
});

test('getTrimmedRoadSegment keeps road endpoints outside HQ lobbies', () => {
  const hqTouches = ROAD_SEGMENTS.filter(
    (s) => Math.hypot(s.fromX - -4800, s.fromZ - -120) < 1.5 || Math.hypot(s.toX - -4800, s.toZ - -120) < 1.5,
  );
  assert.ok(hqTouches.length > 0);
  for (const seg of hqTouches) {
    const trimmed = getTrimmedRoadSegment(seg);
    const dFrom = Math.hypot(trimmed.fromX - -4800, trimmed.fromZ - -120);
    const dTo = Math.hypot(trimmed.toX - -4800, trimmed.toZ - -120);
    assert.ok(dFrom >= 20, `from endpoint too close to HQ lobby: ${dFrom}`);
    assert.ok(dTo >= 20, `to endpoint too close to HQ lobby: ${dTo}`);
  }
});

test('VEHICLE_SPECS wheel radii match 10-panel MRAP (0.52m) and military rigs', () => {
  assert.equal(VEHICLE_SPECS.vehicle.wheelRadius, 0.52);
  assert.equal(VEHICLE_SPECS.vehicle.isDiesel, true);
  assert.equal(VEHICLE_SPECS.pickup.wheelRadius, 0.5);
  assert.equal(VEHICLE_SPECS.truck.wheelRadius, 0.6);
  assert.equal(VEHICLE_SPECS.tank.wheelRadius, 0.39);
});

test('registerRenderedTerrainHeightGrid interpolates dune height accurately without sinking', () => {
  const segX = 2;
  const segZ = 2;
  const w = 100;
  const d = 100;
  // 3x3 vertex grid in desert coordinates; center crest rises to 12m
  const heights = new Float32Array([
    0, 0, 0,
    0, 12, 0,
    0, 0, 0,
  ]);
  registerRenderedTerrainHeightGrid(heights, segX, segZ, w, d);
  const h0 = sampleRenderedTerrainHeight(0, 0);
  const hx = sampleRenderedTerrainHeight(25, 0);
  const hz = sampleRenderedTerrainHeight(0, 25);
  assert.ok(h0 !== null && Math.abs(h0 - 12) < 1e-4);
  assert.ok(hx !== null && Math.abs(hx - 6) < 1e-4);
  assert.ok(hz !== null && Math.abs(hz - 6) < 1e-4);
  // Restore null grid cleanly after test
  registerRenderedTerrainHeightGrid(new Float32Array(0), 0, 0, 0, 0);
});
