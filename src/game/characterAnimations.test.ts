import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_ANIMATIONS,
  getAnimationByTrigger,
  getAnimationsForTarget,
  validateAnimationRegistry,
  type CharacterAnimationEntry,
} from './characterAnimations';

test('default CHARACTER_ANIMATIONS registry is valid and avoids unuploaded 404s', () => {
  const res = validateAnimationRegistry(CHARACTER_ANIMATIONS);
  assert.equal(res.valid, true, res.errors.join(', '));
});

test('getAnimationsForTarget and getAnimationByTrigger resolve commander/soldier/both cleanly', () => {
  const sample: CharacterAnimationEntry[] = [
    {
      id: 'cmd_idle',
      labelAr: 'وقوف القائد',
      url: './animations/cmd_idle.glb',
      format: 'glb',
      target: 'commander',
      trigger: 'idle',
      loop: true,
    },
    {
      id: 'shared_run',
      labelAr: 'جري مشترك',
      url: './animations/shared_run.fbx',
      format: 'fbx',
      target: 'both',
      trigger: 'run',
      loop: true,
      buttonHintAr: 'تحريك العصا للأمام + زر الجري',
    },
    {
      id: 'sol_reload',
      labelAr: 'تعبئة الجندي',
      url: './animations/sol_reload.glb',
      format: 'glb',
      target: 'soldier',
      trigger: 'reload',
      loop: false,
    },
  ];

  assert.equal(validateAnimationRegistry(sample).valid, true);
  assert.equal(getAnimationsForTarget('commander', sample).length, 2);
  assert.equal(getAnimationsForTarget('soldier', sample).length, 2);
  assert.equal(getAnimationByTrigger('commander', 'idle', sample)?.id, 'cmd_idle');
  assert.equal(getAnimationByTrigger('soldier', 'run', sample)?.id, 'shared_run');
  assert.equal(getAnimationByTrigger('commander', 'reload', sample), undefined);
});

test('validateAnimationRegistry catches duplicate IDs, non-relative paths, and extension mismatch', () => {
  const bad: CharacterAnimationEntry[] = [
    {
      id: 'dup',
      labelAr: 'اختبار',
      url: '/models/wrong.glb',
      format: 'fbx',
      target: 'commander',
      trigger: 'jump',
      loop: false,
    },
    {
      id: 'dup',
      labelAr: 'اختبار 2',
      url: './animations/ok.glb',
      format: 'glb',
      target: 'soldier',
      trigger: 'idle',
      loop: true,
    },
  ];

  const res = validateAnimationRegistry(bad);
  assert.equal(res.valid, false);
  assert.ok(res.errors.length >= 3);
});
