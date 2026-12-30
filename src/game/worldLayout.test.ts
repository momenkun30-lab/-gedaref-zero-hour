import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_BOUNDS,
  REGION_FRIENDLY,
  REGION_CENTER,
  REGION_ENEMY,
  FACILITIES,
  WEAPONS,
  WALL_CELL_HP,
  ARTILLERY_WALL_DAMAGE,
  getRectAreaKm2,
  isPointInRect,
  computeRoute,
  getPolylineLength,
  getGroundHeight,
  calculateWallSubCellDamage,
  shouldShiftFloatingOrigin,
  computeOriginShift,
  formatDistanceArabic,
  formatEtaArabic,
  ARABIC_LABELS,
} from './worldLayout';

test('total world area is exactly 120 km² with non-overlapping 30 + 60 + 30 partition', () => {
  assert.equal(getRectAreaKm2(WORLD_BOUNDS), 120);
  assert.equal(getRectAreaKm2(REGION_FRIENDLY), 30);
  assert.equal(getRectAreaKm2(REGION_CENTER), 60);
  assert.equal(getRectAreaKm2(REGION_ENEMY), 30);
  assert.equal(REGION_FRIENDLY.maxX, REGION_CENTER.minX);
  assert.equal(REGION_CENTER.maxX, REGION_ENEMY.minX);
});

test('both camps contain all 6 required facilities inside their own bounds', () => {
  const required = ['hq', 'airbase', 'artillery', 'armor', 'motorpool', 'ammo'];
  for (const faction of ['friendly', 'enemy'] as const) {
    const region = faction === 'friendly' ? REGION_FRIENDLY : REGION_ENEMY;
    const campFacilities = FACILITIES.filter((f) => f.faction === faction);
    for (const cat of required) {
      const found = campFacilities.find((f) => f.category === cat);
      assert.ok(found, `Missing ${cat} in ${faction} camp`);
      assert.equal(isPointInRect(found.x, found.z, region), true, `${found.id} outside bounds`);
      assert.ok(found.nameAr.length > 0 && !/[a-zA-Z]/.test(found.nameAr), `Non-Arabic label: ${found.nameAr}`);
    }
  }
});

test('A* routing links friendly camp through city to enemy camp', () => {
  const friendlyHq = FACILITIES.find((f) => f.id === 'f-hq')!;
  const enemyHq = FACILITIES.find((f) => f.id === 'e-hq')!;
  const route = computeRoute(friendlyHq.x, friendlyHq.z, enemyHq.x, enemyHq.z, false);
  assert.ok(route.length >= 6, 'Road route should traverse highway nodes');
  const dist = getPolylineLength(route);
  assert.ok(dist >= 9000 && dist <= 13000, `Unexpected route distance: ${dist}`);

  const flight = computeRoute(friendlyHq.x, friendlyHq.z, enemyHq.x, enemyHq.z, true);
  assert.equal(flight.length, 2, 'Flight route should be direct bearing');
});

test('weapon damage calibration follows strict tiered destruction rules', () => {
  // Pistol: 12 damage cannot breach a 140 HP cell or destroy a full wall
  const pistolHit = calculateWallSubCellDamage(WALL_CELL_HP, WEAPONS.pistol.wallDamage);
  assert.equal(pistolHit.stage, 'intact');
  assert.equal(WEAPONS.pistol.blastRadius, 0);

  // Rifle: 28 damage erodes progressively across hits -> breached on 5th hit
  let hp = WALL_CELL_HP;
  const r1 = calculateWallSubCellDamage(hp, WEAPONS.rifle.wallDamage);
  hp = r1.hp;
  assert.equal(r1.stage, 'cracked');
  const r2 = calculateWallSubCellDamage(hp, WEAPONS.rifle.wallDamage);
  hp = r2.hp;
  const r3 = calculateWallSubCellDamage(hp, WEAPONS.rifle.wallDamage);
  hp = r3.hp;
  assert.equal(r3.stage, 'chipped');
  const r4 = calculateWallSubCellDamage(hp, WEAPONS.rifle.wallDamage);
  hp = r4.hp;
  const r5 = calculateWallSubCellDamage(hp, WEAPONS.rifle.wallDamage);
  assert.equal(r5.stage, 'breached');

  // RPG: 280 damage destroys a full panel cleanly in one hit
  const rpgHit = calculateWallSubCellDamage(WALL_CELL_HP, WEAPONS.rpg.wallDamage);
  assert.equal(rpgHit.stage, 'breached');
  assert.equal(WEAPONS.rpg.blastRadius, 3.4);
  assert.ok(ARTILLERY_WALL_DAMAGE >= 700);
});

test('terrain height flattens bases, runways, city, and highway while dunes rise in desert', () => {
  assert.equal(getGroundHeight(-4800, -120), 0); // friendly HQ
  assert.equal(getGroundHeight(4800, 120), 0); // enemy HQ
  assert.equal(getGroundHeight(0, 0), 0); // city center
  assert.equal(getGroundHeight(-2400, 0), 0); // highway
  assert.ok(getGroundHeight(-1500, 2900) >= 0); // open desert
});

test('floating origin shifts cleanly past 500m threshold', () => {
  assert.equal(shouldShiftFloatingOrigin(300, 200), false);
  assert.equal(shouldShiftFloatingOrigin(500, 0), true);
  const shift = computeOriginShift(0, 0, -4820, 610);
  assert.equal(shift.newOriginX, -4750);
  assert.equal(shift.newOriginZ, 500);
});

test('all Arabic HUD labels contain zero English letters', () => {
  assert.equal(/[a-zA-Z]/.test(ARABIC_LABELS.title), false);
  assert.equal(/[a-zA-Z]/.test(ARABIC_LABELS.start), false);
  assert.equal(/[a-zA-Z]/.test(formatDistanceArabic(420)), false);
  assert.equal(/[a-zA-Z]/.test(formatDistanceArabic(2450)), false);
  assert.equal(/[a-zA-Z]/.test(formatEtaArabic(1800, 12)), false);
  assert.equal(/[a-zA-Z]/.test(WEAPONS.fists.nameAr), false);
  assert.equal(WEAPONS.fists.nameAr, 'قبضة');
  assert.equal(WEAPONS.fists.magSize, 0);
  assert.equal(WEAPONS.fists.blastRadius, 0);
  assert.ok(WEAPONS.fists.range > 2 && WEAPONS.fists.range <= 5);
});
