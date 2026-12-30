import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampControlTransform,
  CONTROL_META_LIST,
  createDefaultControlsLayout,
} from './controlsLayout';

test('default controls layout includes all foot and driving controls at neutral offsets', () => {
  const layout = createDefaultControlsLayout();
  assert.ok(CONTROL_META_LIST.length >= 16);
  for (const m of CONTROL_META_LIST) {
    assert.deepEqual(layout[m.id], { dx: 0, dy: 0, scale: 1, opacity: 1 });
  }
});

test('clampControlTransform constrains position offsets, scale (0.6-1.4), and opacity (0.3-1.0)', () => {
  const clamped = clampControlTransform({ dx: 999, dy: -999, scale: 3.0, opacity: 0.05 });
  assert.equal(clamped.dx, 260);
  assert.equal(clamped.dy, -220);
  assert.equal(clamped.scale, 1.4);
  assert.equal(clamped.opacity, 0.3);

  const safe = clampControlTransform({ dx: Number.NaN, scale: 0.1, opacity: 2.0 });
  assert.equal(safe.dx, 0);
  assert.equal(safe.scale, 0.6);
  assert.equal(safe.opacity, 1.0);
});
