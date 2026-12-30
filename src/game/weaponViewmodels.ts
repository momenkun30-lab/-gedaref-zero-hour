import * as THREE from 'three';
import { WeaponId } from './worldLayout';
import { ProceduralTexturePack } from './textures';

/**
 * High-Detail First-Person Firearm Viewmodels & Multi-Stage Reload Rigs (Reference Sheet 8):
 * - "مسدس" (9mm Tactical Pistol): serrated matte black slide, rail, trigger guard, removable box mag w/ brass rounds.
 * - "رشاش" (5.56mm Tactical Assault Rifle): desert-tan/black receiver, Picatinny handguard, foregrip, holographic red-dot sight, curved mag, charging handle.
 * - "بازوكا" (RPG-7): weathered steel tube, ribbed wood/bakelite heat guard, flared rear venturi, dual grips, optic rail, separate finned olive PG-7 warhead.
 */

export interface DetailedWeaponViewModel {
  group: THREE.Group;
  muzzleFlash: THREE.Mesh;
  slideOrBolt: THREE.Object3D;
  magPart: THREE.Object3D;
  warheadPart?: THREE.Object3D;
  muzzleLocalPos: THREE.Vector3;
  baseMagPos: THREE.Vector3;
  baseBoltPos: THREE.Vector3;
  baseWarheadPos?: THREE.Vector3;
}

export function buildDetailedWeaponViewModel(
  id: WeaponId,
  texPack?: ProceduralTexturePack,
): DetailedWeaponViewModel {
  const group = new THREE.Group();

  const matteBlack = new THREE.MeshStandardMaterial({ color: 0x202327, roughness: 0.42, metalness: 0.78 });
  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x454a50,
    bumpMap: texPack?.rustSteelBump,
    bumpScale: 0.008,
    roughness: 0.46,
    metalness: 0.82,
  });
  const polymerMat = new THREE.MeshStandardMaterial({ color: 0x272a2e, roughness: 0.78, metalness: 0.08 });
  const desertTanMat = new THREE.MeshStandardMaterial({ color: 0xb79f78, roughness: 0.64, metalness: 0.14 });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x7b4a26,
    map: texPack?.woodCrateMap,
    roughness: 0.76,
    metalness: 0.04,
  });
  const oliveMat = new THREE.MeshStandardMaterial({ color: 0x566144, roughness: 0.68, metalness: 0.22 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4ad4a, roughness: 0.24, metalness: 0.92 });
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd56e,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Multi-lobed HDR star muzzle flash!
  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), flashMat);
  muzzleFlash.visible = false;
  group.add(muzzleFlash);

  let slideOrBolt: THREE.Object3D = new THREE.Group();
  let magPart: THREE.Object3D = new THREE.Group();
  let warheadPart: THREE.Object3D | undefined;
  let muzzleLocalPos = new THREE.Vector3(0, 0.04, -0.55);

  if (id === 'fists') {
    // First-person unarmed tactical gloved hands ("قبضة")
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x3b3328, roughness: 0.85, metalness: 0.08 });
    const knuckleMat = new THREE.MeshStandardMaterial({ color: 0x24201a, roughness: 0.65, metalness: 0.25 });
    const forearmMat = new THREE.MeshStandardMaterial({ color: 0xa48c68, roughness: 0.9, metalness: 0.02 });
    const rightHand = new THREE.Group();
    rightHand.position.set(0.03, -0.03, -0.06);
    const rFist = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.09, 0.11), gloveMat);
    rFist.rotation.set(0.15, -0.1, 0.08);
    rightHand.add(rFist);
    const rKnuckle = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.026, 0.03), knuckleMat);
    rKnuckle.position.set(0, 0.022, -0.052);
    rightHand.add(rKnuckle);
    const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.26), forearmMat);
    rArm.position.set(0.025, -0.045, 0.14);
    rArm.rotation.set(0.18, -0.12, 0);
    rightHand.add(rArm);

    const leftHand = new THREE.Group();
    leftHand.position.set(-0.34, -0.06, -0.12);
    const lFist = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.088, 0.105), gloveMat);
    lFist.rotation.set(0.18, 0.16, -0.12);
    leftHand.add(lFist);
    const lKnuckle = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.025, 0.03), knuckleMat);
    lKnuckle.position.set(0, 0.022, -0.05);
    leftHand.add(lKnuckle);
    const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.072, 0.26), forearmMat);
    lArm.position.set(-0.028, -0.045, 0.14);
    lArm.rotation.set(0.2, 0.16, 0);
    leftHand.add(lArm);

    group.add(rightHand, leftHand);
    slideOrBolt = rightHand;
    magPart = leftHand;
    muzzleLocalPos = new THREE.Vector3(0, 0, -0.35);
    muzzleFlash.visible = false;
  } else if (id === 'pistol') {
    // 9mm Tactical Pistol (Image 8 top row!)
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.048, 0.28), polymerMat);
    frame.position.set(0, -0.015, -0.06);
    group.add(frame);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.018, 0.11), polymerMat);
    rail.position.set(0, -0.046, -0.15);
    group.add(rail);

    const triggerGuard = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.048, 0.08), polymerMat);
    triggerGuard.position.set(0, -0.062, -0.03);
    group.add(triggerGuard);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.175, 0.072), polymerMat);
    grip.position.set(0, -0.11, 0.055);
    grip.rotation.x = -0.22;
    group.add(grip);

    // Removable box magazine with visible brass 9mm cartridge top!
    magPart = new THREE.Group();
    magPart.position.set(0, -0.135, 0.062);
    const magBody = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.155, 0.056), matteBlack);
    magBody.rotation.x = -0.22;
    magPart.add(magBody);
    const bullet = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.032, 8), brassMat);
    bullet.rotation.x = Math.PI / 2;
    bullet.position.set(0, 0.075, -0.015);
    magPart.add(bullet);
    group.add(magPart);

    // Serrated reciprocating slide + barrel + iron sights
    const slide = new THREE.Group();
    slide.position.set(0, 0.024, -0.065);
    const sMesh = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.048, 0.275), gunmetal);
    slide.add(sMesh);
    for (let s = 0; s < 5; s++) {
      const notch = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.034, 0.006), matteBlack);
      notch.position.set(0, 0, 0.075 + s * 0.014);
      slide.add(notch);
    }
    const frontDot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.016, 0.012), new THREE.MeshBasicMaterial({ color: 0x38ff88 }));
    frontDot.position.set(0, 0.028, -0.125);
    slide.add(frontDot);
    const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.014, 0.016), matteBlack);
    rearSight.position.set(0, 0.028, 0.12);
    slide.add(rearSight);
    group.add(slide);
    slideOrBolt = slide;

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8), matteBlack);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.19);
    group.add(barrel);

    muzzleLocalPos = new THREE.Vector3(0, 0.02, -0.29);
    muzzleFlash.position.copy(muzzleLocalPos);
    muzzleFlash.scale.setScalar(0.65);
  } else if (id === 'rifle') {
    // 5.56mm Tactical Assault Rifle (Image 8 middle row!)
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.075, 0.34), desertTanMat);
    upper.position.set(0, 0.02, -0.02);
    group.add(upper);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.058, 0.28), desertTanMat);
    lower.position.set(0, -0.032, 0.01);
    group.add(lower);

    // Picatinny quad-rail handguard + angled foregrip
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.072, 0.32), desertTanMat);
    handguard.position.set(0, 0.018, -0.34);
    group.add(handguard);
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.014, 0.56), matteBlack);
    railTop.position.set(0, 0.062, -0.2);
    group.add(railTop);
    const foregrip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.095, 0.052), matteBlack);
    foregrip.position.set(0, -0.058, -0.32);
    foregrip.rotation.x = 0.25;
    group.add(foregrip);

    // Illuminated Holographic Red-Dot Sight (Image 8!)
    const holoHousing = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.068, 0.115), matteBlack);
    holoHousing.position.set(0, 0.1, -0.02);
    group.add(holoHousing);
    const holoLens = new THREE.Mesh(
      new THREE.PlaneGeometry(0.048, 0.046),
      new THREE.MeshBasicMaterial({ color: 0x220808, transparent: true, opacity: 0.32, side: THREE.DoubleSide }),
    );
    holoLens.position.set(0, 0.104, 0.039);
    group.add(holoLens);
    const redDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.006, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2828 }),
    );
    redDot.position.set(0, 0.104, 0.041);
    group.add(redDot);

    // Free-float barrel + front sight post + flash hider
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.36, 10), matteBlack);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.018, -0.58);
    group.add(barrel);
    const flashHider = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.016, 0.065, 8), gunmetal);
    flashHider.rotation.x = Math.PI / 2;
    flashHider.position.set(0, 0.018, -0.76);
    group.add(flashHider);
    const fsPost = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.065, 0.024), matteBlack);
    fsPost.position.set(0, 0.056, -0.52);
    group.add(fsPost);

    // Collapsible desert-tan buttstock + pistol grip
    const bufferTube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 8), matteBlack);
    bufferTube.rotation.x = Math.PI / 2;
    bufferTube.position.set(0, 0.018, 0.26);
    group.add(bufferTube);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.135, 0.22), desertTanMat);
    stock.position.set(0, -0.018, 0.36);
    group.add(stock);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.125, 0.056), desertTanMat);
    grip.position.set(0, -0.105, 0.11);
    grip.rotation.x = -0.26;
    group.add(grip);

    // Removable curved 5.56mm magazine
    magPart = new THREE.Group();
    magPart.position.set(0, -0.13, -0.11);
    const magBody = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.195, 0.072), gunmetal);
    magBody.rotation.x = 0.2;
    magPart.add(magBody);
    const topRound = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.045, 6), brassMat);
    topRound.rotation.x = Math.PI / 2;
    topRound.position.set(0, 0.095, 0);
    magPart.add(topRound);
    group.add(magPart);

    // Reciprocating bolt / charging handle
    const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.026, 0.09), gunmetal);
    bolt.position.set(0.032, 0.025, 0.03);
    group.add(bolt);
    slideOrBolt = bolt;

    muzzleLocalPos = new THREE.Vector3(0, 0.018, -0.82);
    muzzleFlash.position.copy(muzzleLocalPos);
    muzzleFlash.scale.setScalar(1.15);
  } else {
    // RPG-7 Rocket Launcher + separate finned olive PG-7 Warhead (Image 8 bottom row!)
    const steelTube = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.96, 14), gunmetal);
    steelTube.rotation.x = Math.PI / 2;
    steelTube.position.set(0, 0, -0.05);
    group.add(steelTube);

    // Ribbed dark wood/bakelite heat shield guard
    const heatGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.42, 14), woodMat);
    heatGuard.rotation.x = Math.PI / 2;
    heatGuard.position.set(0, 0, 0.08);
    group.add(heatGuard);
    for (let i = -2; i <= 2; i++) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.061, 0.061, 0.022, 14), matteBlack);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0, 0.08 + i * 0.085);
      group.add(collar);
    }

    // Flared rear venturi exhaust cone (rear backblast originates here!)
    const venturi = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.092, 0.28, 16), gunmetal);
    venturi.rotation.x = Math.PI / 2;
    venturi.position.set(0, 0, 0.54);
    group.add(venturi);

    // Dual pistol grips + PGO-7 optical sight rail
    for (const gz of [-0.14, -0.34]) {
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.055), woodMat);
      g.position.set(0, -0.1, gz);
      g.rotation.x = -0.22;
      group.add(g);
    }
    const optic = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.2, 10), matteBlack);
    optic.rotation.x = Math.PI / 2;
    optic.position.set(-0.075, 0.09, -0.18);
    group.add(optic);
    const fs = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.08, 0.02), matteBlack);
    fs.position.set(0, 0.078, -0.49);
    group.add(fs);

    // Separate protruding olive finned PG-7 warhead (animates sliding down muzzle on reload!)
    warheadPart = new THREE.Group();
    warheadPart.position.set(0, 0, -0.62);
    const booster = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.22, 10), oliveMat);
    booster.rotation.x = Math.PI / 2;
    booster.position.z = 0.08;
    warheadPart.add(booster);
    const coneBack = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.032, 0.14, 12), oliveMat);
    coneBack.rotation.x = Math.PI / 2;
    coneBack.position.z = -0.05;
    warheadPart.add(coneBack);
    const coneTip = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.22, 12), oliveMat);
    coneTip.rotation.x = -Math.PI / 2;
    coneTip.position.z = -0.23;
    warheadPart.add(coneTip);
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.05, 8), gunmetal);
    fuse.rotation.x = Math.PI / 2;
    fuse.position.z = -0.35;
    warheadPart.add(fuse);
    group.add(warheadPart);
    slideOrBolt = warheadPart;

    muzzleLocalPos = new THREE.Vector3(0, 0, -0.92);
    muzzleFlash.position.copy(muzzleLocalPos);
    muzzleFlash.scale.setScalar(1.85);
  }

  return {
    group,
    muzzleFlash,
    slideOrBolt,
    magPart,
    warheadPart,
    muzzleLocalPos,
    baseMagPos: magPart.position.clone(),
    baseBoltPos: slideOrBolt.position.clone(),
    baseWarheadPos: warheadPart?.position.clone(),
  };
}

/**
 * Multi-Stage Realistic Reload Animation Driver (Section 2.C):
 * - Pistol: slide locks open -> ejects mag -> fresh mag inserts -> slaps slide forward
 * - Rifle: tilts -> curved mag drops -> fresh mag locks upward -> charging handle racks rearward & forward
 * - RPG-7: lowers off-shoulder -> slides fresh finned PG-7 warhead down muzzle -> locks & raises
 */
export function animateDetailedWeaponReload(
  vm: DetailedWeaponViewModel,
  id: WeaponId,
  progress01: number,
  recoil01: number,
): void {
  const p = Math.max(0, Math.min(1, progress01));
  if (id === 'fists') {
    // Punch swing animation: drive right fist briskly forward & pull left guard back
    const rPunch = Math.max(0, recoil01);
    vm.slideOrBolt.position.set(
      vm.baseBoltPos.x - rPunch * 0.16,
      vm.baseBoltPos.y + rPunch * 0.07,
      vm.baseBoltPos.z - rPunch * 0.28,
    );
    vm.slideOrBolt.rotation.set(-rPunch * 0.35, -rPunch * 0.25, rPunch * 0.4);
    vm.magPart.position.set(
      vm.baseMagPos.x,
      vm.baseMagPos.y - rPunch * 0.03,
      vm.baseMagPos.z + rPunch * 0.09,
    );
    vm.group.rotation.set(rPunch * 0.06, rPunch * 0.08, 0);
    return;
  }
  if (p <= 0) {
    // Normal firing recoil cycle
    vm.magPart.position.copy(vm.baseMagPos);
    vm.magPart.rotation.set(0, 0, 0);
    vm.group.rotation.set(recoil01 * 0.14, 0, 0);
    if (id === 'pistol' || id === 'rifle') {
      vm.slideOrBolt.position.set(
        vm.baseBoltPos.x,
        vm.baseBoltPos.y,
        vm.baseBoltPos.z + recoil01 * (id === 'pistol' ? 0.068 : 0.055),
      );
    } else if (vm.warheadPart && vm.baseWarheadPos) {
      vm.warheadPart.position.copy(vm.baseWarheadPos);
      vm.warheadPart.visible = true;
    }
    return;
  }

  if (id === 'pistol') {
    // 0..0.28 slide back & drop mag | 0.28..0.68 fresh mag inserts | 0.68..1.0 slap slide closed
    vm.group.rotation.set(Math.sin(p * Math.PI) * 0.25, -Math.sin(p * Math.PI) * 0.18, Math.sin(p * Math.PI) * 0.35);
    if (p < 0.32) {
      const t = p / 0.32;
      vm.magPart.position.set(vm.baseMagPos.x, vm.baseMagPos.y - t * 0.38, vm.baseMagPos.z + t * 0.08);
      vm.slideOrBolt.position.set(vm.baseBoltPos.x, vm.baseBoltPos.y, vm.baseBoltPos.z + 0.065);
    } else if (p < 0.72) {
      const t = (p - 0.32) / 0.4;
      vm.magPart.position.set(vm.baseMagPos.x, vm.baseMagPos.y - (1 - t) * 0.38, vm.baseMagPos.z);
      vm.slideOrBolt.position.set(vm.baseBoltPos.x, vm.baseBoltPos.y, vm.baseBoltPos.z + 0.065);
    } else {
      const t = (p - 0.72) / 0.28;
      vm.magPart.position.copy(vm.baseMagPos);
      vm.slideOrBolt.position.set(vm.baseBoltPos.x, vm.baseBoltPos.y, vm.baseBoltPos.z + (1 - t) * 0.065);
    }
  } else if (id === 'rifle') {
    // 0..0.28 tilt & drop curved mag | 0.28..0.62 seat fresh mag | 0.62..1.0 rack charging handle
    vm.group.rotation.set(Math.sin(p * Math.PI) * 0.16, 0.22 * Math.sin(p * Math.PI), 0.38 * Math.sin(p * Math.PI));
    if (p < 0.3) {
      const t = p / 0.3;
      vm.magPart.position.set(vm.baseMagPos.x, vm.baseMagPos.y - t * 0.42, vm.baseMagPos.z + t * 0.06);
      vm.slideOrBolt.position.copy(vm.baseBoltPos);
    } else if (p < 0.65) {
      const t = (p - 0.3) / 0.35;
      vm.magPart.position.set(vm.baseMagPos.x, vm.baseMagPos.y - (1 - t) * 0.42, vm.baseMagPos.z);
      vm.slideOrBolt.position.copy(vm.baseBoltPos);
    } else {
      const t = (p - 0.65) / 0.35;
      vm.magPart.position.copy(vm.baseMagPos);
      const rack = Math.sin(t * Math.PI);
      vm.slideOrBolt.position.set(vm.baseBoltPos.x, vm.baseBoltPos.y, vm.baseBoltPos.z + rack * 0.11);
    }
  } else {
    // RPG-7: lower off shoulder -> slide fresh PG-7 warhead down muzzle -> detent lock
    const dip = Math.sin(p * Math.PI);
    vm.group.rotation.set(-dip * 0.42, dip * 0.15, -dip * 0.16);
    if (vm.warheadPart && vm.baseWarheadPos) {
      vm.warheadPart.visible = p > 0.15;
      const slideIn = Math.max(0, 1 - Math.max(0, (p - 0.2) / 0.58));
      vm.warheadPart.position.set(
        vm.baseWarheadPos.x,
        vm.baseWarheadPos.y,
        vm.baseWarheadPos.z - slideIn * 0.68,
      );
    }
  }
}
