import * as THREE from 'three';
import { WeaponId } from './worldLayout';
import { ProceduralTexturePack } from './textures';
import { getKskFirstPersonMaterials, onKskMaterialsReady, type KskFirstPersonMaterials } from './kskOperatorModel';

/**
 * High-Detail First-Person Firearm Viewmodels, Multi-Stage Reload Rigs & KSK-Matched Tactical Hands:
 * - Every viewmodel (`fists`, `pistol`, `rifle`, `rpg`) wears sculpted sleeves, wrist cuffs, and gloved hands
 *   whose PBR textures and colors synchronize LIVE with `german_ksk_operator_-_rigged.glb`.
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

// Shared sleeve/glove refs updated in place the instant german_ksk_operator_-_rigged.glb finishes decoding
const fpSleeveRefs = new Set<THREE.Mesh>();
const fpGloveRefs = new Set<THREE.Mesh>();
let fpUnsubSubscribed = false;

// Fallback tactical charcoal/olive matching KSK Operator tone (replaced immediately by real GLB textures!)
const defaultSleeveMat = new THREE.MeshStandardMaterial({
  color: 0x474e3c,
  roughness: 0.78,
  metalness: 0.06,
  side: THREE.DoubleSide,
});
const defaultGloveMat = new THREE.MeshStandardMaterial({
  color: 0x262823,
  roughness: 0.72,
  metalness: 0.14,
  side: THREE.DoubleSide,
});
const knucklePlateMat = new THREE.MeshStandardMaterial({
  color: 0x1a1c19,
  roughness: 0.48,
  metalness: 0.35,
});

function applyKskMatsToAllHands(mats: KskFirstPersonMaterials): void {
  for (const m of fpSleeveRefs) {
    m.material = mats.sleeve;
  }
  for (const m of fpGloveRefs) {
    m.material = mats.glove;
  }
}

function registerFpSleeve(mesh: THREE.Mesh): THREE.Mesh {
  const ready = getKskFirstPersonMaterials();
  mesh.material = ready ? ready.sleeve : defaultSleeveMat;
  fpSleeveRefs.add(mesh);
  return mesh;
}

function registerFpGlove(mesh: THREE.Mesh): THREE.Mesh {
  const ready = getKskFirstPersonMaterials();
  mesh.material = ready ? ready.glove : defaultGloveMat;
  fpGloveRefs.add(mesh);
  return mesh;
}

function ensureKskListener(): void {
  if (fpUnsubSubscribed || typeof window === 'undefined') return;
  fpUnsubSubscribed = true;
  onKskMaterialsReady(applyKskMatsToAllHands);
}

/**
 * Builds a contoured tactical operator forearm + wrist cuff + gloved palm + curled fingers/thumb
 * (NOT boxy beige cubes!) synchronized with the uploaded KSK Operator soldier GLB textures.
 */
function buildTacticalArm(side: 'left' | 'right', gripClosed: boolean): THREE.Group {
  ensureKskListener();
  const sign = side === 'right' ? 1 : -1;
  const arm = new THREE.Group();
  arm.name = side === 'right' ? 'KSK_FP_RightArm' : 'KSK_FP_LeftArm';

  // Tapered combat jacket sleeve forearm (smooth cylinder)
  const forearmGeo = new THREE.CylinderGeometry(0.036, 0.048, 0.34, 12);
  forearmGeo.rotateX(Math.PI / 2);
  const forearm = registerFpSleeve(new THREE.Mesh(forearmGeo, defaultSleeveMat));
  forearm.position.set(0, 0, 0.19);
  arm.add(forearm);

  // Dark tactical wrist cuff collar
  const cuffGeo = new THREE.CylinderGeometry(0.039, 0.039, 0.042, 12);
  cuffGeo.rotateX(Math.PI / 2);
  const cuff = registerFpGlove(new THREE.Mesh(cuffGeo, defaultGloveMat));
  cuff.position.set(0, 0, 0.032);
  arm.add(cuff);

  // Rounded gloved palm / metacarpal shell
  const palmGeo = new THREE.CapsuleGeometry(0.032, 0.038, 4, 10);
  palmGeo.rotateZ(Math.PI / 2);
  palmGeo.scale(1.0, 0.72, 1.15);
  const palm = registerFpGlove(new THREE.Mesh(palmGeo, defaultGloveMat));
  palm.position.set(0, 0.002, -0.025);
  arm.add(palm);

  // Carbon-shell tactical knuckle guard
  const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.018, 0.022), knucklePlateMat);
  knuckle.position.set(0, 0.022, -0.056);
  arm.add(knuckle);

  // 4 articulated curled fingers
  const fingerCount = 4;
  for (let i = 0; i < fingerCount; i++) {
    const fx = (i - 1.5) * 0.0175;
    const fLen = i === 1 || i === 2 ? 0.044 : 0.038;
    const fGeo = new THREE.CapsuleGeometry(0.0085, fLen, 3, 6);
    const fMesh = registerFpGlove(new THREE.Mesh(fGeo, defaultGloveMat));
    if (gripClosed) {
      fMesh.rotation.x = Math.PI * 0.56;
      fMesh.position.set(fx, -0.012, -0.068);
    } else {
      fMesh.rotation.x = Math.PI * 0.28;
      fMesh.position.set(fx, 0.002, -0.075);
    }
    arm.add(fMesh);
  }

  // Opposable thumb wrapping across palm/grip
  const thumbGeo = new THREE.CapsuleGeometry(0.01, 0.042, 3, 6);
  const thumb = registerFpGlove(new THREE.Mesh(thumbGeo, defaultGloveMat));
  thumb.position.set(-sign * 0.038, 0.012, -0.036);
  thumb.rotation.set(0.45, 0, sign * 0.82);
  arm.add(thumb);

  return arm;
}

export function buildDetailedWeaponViewModel(
  id: WeaponId,
  texPack?: ProceduralTexturePack,
): DetailedWeaponViewModel {
  ensureKskListener();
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
    // Contoured KSK Operator gloved tactical fists ("قبضة")
    const rightHand = buildTacticalArm('right', true);
    rightHand.position.set(0.05, -0.02, -0.05);
    rightHand.rotation.set(0.16, -0.22, -0.18);

    const leftHand = buildTacticalArm('left', true);
    leftHand.position.set(-0.36, -0.05, -0.1);
    leftHand.rotation.set(0.2, 0.24, 0.2);

    group.add(rightHand, leftHand);
    slideOrBolt = rightHand;
    magPart = leftHand;
    muzzleLocalPos = new THREE.Vector3(0, 0, -0.35);
    muzzleFlash.visible = false;
  } else if (id === 'pistol') {
    // 9mm Tactical Pistol + KSK-matched two-hand combat grip!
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

    // KSK-matched firing hand & support hand wrapped cleanly on pistol grip
    const rArm = buildTacticalArm('right', true);
    rArm.position.set(0.012, -0.12, 0.065);
    rArm.rotation.set(0.24, -0.18, 0.05);
    group.add(rArm);

    const lArm = buildTacticalArm('left', true);
    lArm.position.set(-0.075, -0.135, 0.03);
    lArm.rotation.set(0.26, 0.48, -0.15);
    group.add(lArm);

    muzzleLocalPos = new THREE.Vector3(0, 0.02, -0.29);
    muzzleFlash.position.copy(muzzleLocalPos);
    muzzleFlash.scale.setScalar(0.65);
  } else if (id === 'rifle') {
    // 5.56mm Tactical Assault Rifle + KSK-matched trigger & foregrip arms!
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.075, 0.34), desertTanMat);
    upper.position.set(0, 0.02, -0.02);
    group.add(upper);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.058, 0.28), desertTanMat);
    lower.position.set(0, -0.032, 0.01);
    group.add(lower);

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

    const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.026, 0.09), gunmetal);
    bolt.position.set(0.032, 0.025, 0.03);
    group.add(bolt);
    slideOrBolt = bolt;

    // KSK-matched right hand on pistol grip & left support hand holding angled foregrip
    const rArm = buildTacticalArm('right', true);
    rArm.position.set(0.035, -0.12, 0.14);
    rArm.rotation.set(0.22, -0.26, 0.08);
    group.add(rArm);

    const lArm = buildTacticalArm('left', true);
    lArm.position.set(-0.085, -0.09, -0.26);
    lArm.rotation.set(0.24, 0.62, -0.22);
    group.add(lArm);

    muzzleLocalPos = new THREE.Vector3(0, 0.018, -0.82);
    muzzleFlash.position.copy(muzzleLocalPos);
    muzzleFlash.scale.setScalar(1.15);
  } else {
    // RPG-7 Rocket Launcher + KSK-matched dual grip arms!
    const steelTube = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.96, 14), gunmetal);
    steelTube.rotation.x = Math.PI / 2;
    steelTube.position.set(0, 0, -0.05);
    group.add(steelTube);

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

    const venturi = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.092, 0.28, 16), gunmetal);
    venturi.rotation.x = Math.PI / 2;
    venturi.position.set(0, 0, 0.54);
    group.add(venturi);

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

    // KSK-matched dual hands holding RPG-7 trigger & front handle
    const rArm = buildTacticalArm('right', true);
    rArm.position.set(0.025, -0.115, -0.1);
    rArm.rotation.set(0.24, -0.22, 0.08);
    group.add(rArm);

    const lArm = buildTacticalArm('left', true);
    lArm.position.set(-0.075, -0.12, -0.32);
    lArm.rotation.set(0.26, 0.56, -0.18);
    group.add(lArm);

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
