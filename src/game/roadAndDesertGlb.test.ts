import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AMERICAN_ROAD_GLB_URL,
  computeBox3Normalization,
  DESERT_LANDSCAPE_GLB_URL,
  HAS_AMERICAN_ROAD_GLB,
  HAS_DESERT_LANDSCAPE_GLB,
} from './roadAndDesertGlb';
import { computeSurfaceTireParams, GearShiftDetector } from './vehicleAudioUtils';

test('world GLB asset paths use Vite/Capacitor-safe relative ./models/ URLs', () => {
  assert.equal(AMERICAN_ROAD_GLB_URL, './models/american_road.glb');
  assert.equal(DESERT_LANDSCAPE_GLB_URL, './models/desert_landscape.glb');
  assert.equal(typeof HAS_AMERICAN_ROAD_GLB, 'boolean');
  assert.equal(typeof HAS_DESERT_LANDSCAPE_GLB, 'boolean');
});

test('computeBox3Normalization centers X/Z, grounds bottom flush at targetBaseY, and scales to target span', () => {
  const res = computeBox3Normalization(-12.5, 400, 30, 200, 50, -25, 1600, 0.08);
  assert.equal(res.scale, 4);
  assert.equal(res.normalizedWidth, 1600);
  assert.equal(res.normalizedHeight, 120);
  assert.equal(res.normalizedDepth, 800);
  assert.equal(res.offsetX, -200);
  assert.equal(res.offsetZ, 100);
  // Bottom vertex at -12.5 * 4 = -50 -> offsetY = 0.08 - (-50) = 50.08
  assert.ok(Math.abs(res.offsetY - 50.08) < 1e-6);
});

test('GearShiftDetector triggers upshift dip/surge, downshift blip, and respects neutral & cooldown', () => {
  const det = new GearShiftDetector();
  det.reset(1);

  const steady = det.update(1, false, 1000, 0.8);
  assert.equal(steady.direction, null);
  assert.equal(steady.pitchDipMultiplier, 1);

  const upshift = det.update(2, false, 1500, 0.9);
  assert.equal(upshift.direction, 'up');
  assert.ok(upshift.pitchDipMultiplier < 0.9);
  assert.ok(upshift.surgeBoost > 1.15);

  // Cooldown prevents duplicate rapid triggers within 280ms
  const spam = det.update(3, false, 1600, 0.9);
  assert.equal(spam.direction, null);

  // Neutral ignores shifts
  const neutral = det.update(4, true, 2200, 0.9);
  assert.equal(neutral.direction, null);

  // Downshift after cooldown triggers blip
  const downshift = det.update(1, false, 2600, 0.4);
  assert.equal(downshift.direction, 'down');
  assert.ok(downshift.pitchDipMultiplier > 1.0);
});

test('computeSurfaceTireParams distinguishes asphalt hum from desert sand crunch and hard-brake screech', () => {
  const roadCruise = computeSurfaceTireParams(false, 18, 0.02, false, true);
  const sandCruise = computeSurfaceTireParams(true, 18, 0.02, false, true);
  const roadHardBrake = computeSurfaceTireParams(false, 16, 0.05, true, true);
  const sandDrift = computeSurfaceTireParams(true, 16, 0.85, false, true);

  // Sand crunch is louder and higher-band than crisp asphalt hum
  assert.ok(sandCruise.rollingGain > roadCruise.rollingGain * 2);
  assert.ok(sandCruise.rollingFreqHz > roadCruise.rollingFreqHz);

  // Hard braking on asphalt creates strong rubber screech & brake squeal
  assert.ok(roadHardBrake.screechGain > roadCruise.screechGain * 3);
  assert.ok(roadHardBrake.brakeGain > 0);
  assert.equal(roadCruise.brakeGain, 0);

  // Off-road drift raises sand hiss while keeping screech softer than asphalt
  assert.ok(sandDrift.rollingGain > sandCruise.rollingGain);
  assert.ok(sandDrift.screechGain < roadHardBrake.screechGain || sandDrift.rollingGain > roadHardBrake.rollingGain);
});
