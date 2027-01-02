import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_ANIMATIONS,
  getAnimationByTrigger,
  getAnimationsForTarget,
  normalizeBoneKey,
  selectLocomotionTrigger,
  validateAnimationRegistry,
  type CharacterAnimationEntry,
} from './characterAnimations';

test('CHARACTER_ANIMATIONS registers all 3 uploaded Mixamo FBX clips validly', () => {
  const res = validateAnimationRegistry(CHARACTER_ANIMATIONS);
  assert.equal(res.valid, true, res.errors.join(', '));
  assert.equal(CHARACTER_ANIMATIONS.length, 3);
  assert.equal(getAnimationByTrigger('commander', 'run')?.id, 'shared_standard_run');
  assert.equal(getAnimationByTrigger('soldier', 'run')?.id, 'shared_standard_run');
  assert.equal(getAnimationByTrigger('commander', 'walk')?.id, 'shared_walk_unarmed');
  assert.equal(getAnimationByTrigger('soldier', 'walk')?.id, 'shared_walk_unarmed');
  assert.equal(getAnimationByTrigger('commander', 'walk_armed')?.id, 'shared_walk_armed');
  assert.equal(getAnimationByTrigger('soldier', 'walk_armed')?.id, 'shared_walk_armed');
});

test('normalizeBoneKey strips mixamorig prefix and Sketchfab numeric suffixes', () => {
  assert.equal(normalizeBoneKey('mixamorig:Hips_01'), 'hips');
  assert.equal(normalizeBoneKey('mixamorig:LeftFoot_00'), 'leftfoot');
  assert.equal(normalizeBoneKey('mixamorig:RightForeArm_034'), 'rightforearm');
  assert.equal(normalizeBoneKey('mixamorigLeftArm'), 'leftarm');
  assert.equal(normalizeBoneKey('mixamorigSpine1'), 'spine1');
});

test('selectLocomotionTrigger matches exact gameplay rules for idle, walk, armed walk, and run', () => {
  assert.equal(
    selectLocomotionTrigger({ speedMps: 0, maxRunSpeed: 12.2, weaponId: 'fists', sprinting: false }),
    'idle',
  );
  assert.equal(
    selectLocomotionTrigger({ speedMps: 0.05, maxRunSpeed: 12.2, weaponId: 'rifle', sprinting: false }),
    'idle',
  );
  assert.equal(
    selectLocomotionTrigger({ speedMps: 4.0, maxRunSpeed: 12.2, weaponId: 'fists', sprinting: false }),
    'walk',
  );
  assert.equal(
    selectLocomotionTrigger({ speedMps: 4.0, maxRunSpeed: 12.2, weaponId: 'fists', sprinting: true }),
    'run',
  );
  assert.equal(
    selectLocomotionTrigger({ speedMps: 10.5, maxRunSpeed: 12.2, weaponId: 'fists', sprinting: false }),
    'run',
  );
  assert.equal(
    selectLocomotionTrigger({ speedMps: 5.0, maxRunSpeed: 12.2, weaponId: 'rifle', sprinting: false }),
    'walk_armed',
  );
  assert.equal(
    selectLocomotionTrigger({ speedMps: 11.5, maxRunSpeed: 12.2, weaponId: 'pistol', sprinting: true }),
    'walk_armed',
  );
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
