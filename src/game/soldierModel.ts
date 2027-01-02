import * as THREE from 'three';
import { WeaponId } from './worldLayout';
import { ProceduralTexturePack } from './textures';
import { createContactShadow } from './models';

export interface SoldierRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftUpperArm: THREE.Group;
  leftForearm: THREE.Group;
  leftHand: THREE.Group;
  rightUpperArm: THREE.Group;
  rightForearm: THREE.Group;
  rightHand: THREE.Group;
  weaponMount: THREE.Group;
  leftThigh: THREE.Group;
  leftShin: THREE.Group;
  leftBoot: THREE.Group;
  rightThigh: THREE.Group;
  rightShin: THREE.Group;
  rightBoot: THREE.Group;
  heldWeapons: Record<WeaponId, THREE.Group>;
  animateCustom?: (state: SoldierAnimState) => void;
  dispose: () => void;
}

export interface SoldierAnimState {
  speedMps: number;
  maxRunSpeed: number;
  crouching: boolean;
  grounded: boolean;
  ads: boolean;
  weaponId: WeaponId;
  pitchRad: number;
  recoil01: number;
  elapsedSec: number;
  firstPersonHideHead?: boolean;
  sprinting?: boolean;
}

/** Synthesize authentic arid desert camo fabric + cloth weave bump CanvasTextures (zero external URLs) */
function createDesertCamoFabric(size = 256): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c5b293';
  ctx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const palette = ['#b6a07e', '#9c8362', '#80694c', '#d4c4a8', '#756956', '#a89272'];
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
    const x = rand() * size;
    const y = rand() * size;
    const w = 8 + rand() * 34;
    const h = 5 + rand() * 18;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(x, y, w, h);
    if (x + w > size) ctx.fillRect(x - size, y, w, h);
    if (y + h > size) ctx.fillRect(x, y - size, w, h);
  }
  ctx.globalAlpha = 1;

  // Fine ripstop grid weave
  ctx.strokeStyle = 'rgba(60,48,34,0.12)';
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  for (let i = 0; i < size; i += 4) {
    bctx.fillStyle = i % 8 === 0 ? '#969696' : '#6a6a6a';
    bctx.fillRect(i, 0, 1, size);
    bctx.fillRect(0, i, size, 1);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(2, 2);
  return { map, bump };
}

/** Synthesize coyote-brown MOLLE webbing texture for plate carrier vest & assault pack (Image 1 detail) */
function createMolleWebbingTexture(size = 128): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#8f7755';
  ctx.fillRect(0, 0, size, size);
  for (let y = 8; y < size; y += 20) {
    ctx.fillStyle = '#735e40';
    ctx.fillRect(0, y, size, 9);
    ctx.fillStyle = '#a38965';
    ctx.fillRect(0, y + 1, size, 2);
    ctx.strokeStyle = 'rgba(30,22,14,0.45)';
    ctx.lineWidth = 1.5;
    for (let x = 16; x < size; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 9);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Build compact third-person held weapon silhouettes so soldier carries matching Pistol / Rifle / RPG */
function buildHeldWeapons(darkMetalMat: THREE.MeshStandardMaterial, woodMat: THREE.MeshStandardMaterial): Record<WeaponId, THREE.Group> {
  // Pistol
  const pistol = new THREE.Group();
  const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.048, 0.22), darkMetalMat);
  pSlide.position.set(0, 0.02, -0.1);
  pistol.add(pSlide);
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.05), darkMetalMat);
  pGrip.position.set(0, -0.04, -0.02);
  pGrip.rotation.x = 0.22;
  pistol.add(pGrip);

  // Tactical Carbine Rifle (Image 1 3/4 views)
  const rifle = new THREE.Group();
  const rRec = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 0.42), darkMetalMat);
  rRec.position.set(0, 0.02, -0.14);
  rifle.add(rRec);
  const rRail = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.058, 0.34), darkMetalMat);
  rRail.position.set(0, 0.025, -0.44);
  rifle.add(rRail);
  const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.34, 6), darkMetalMat);
  rBarrel.rotation.x = Math.PI / 2;
  rBarrel.position.set(0, 0.03, -0.68);
  rifle.add(rBarrel);
  const rStock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.095, 0.26), darkMetalMat);
  rStock.position.set(0, 0.005, 0.16);
  rifle.add(rStock);
  const rMag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.19, 0.075), darkMetalMat);
  rMag.position.set(0, -0.09, -0.2);
  rMag.rotation.x = 0.26;
  rifle.add(rMag);
  const rOptic = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.052, 0.14), darkMetalMat);
  rOptic.position.set(0, 0.09, -0.14);
  rifle.add(rOptic);
  const rGrip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.12, 0.048), darkMetalMat);
  rGrip.position.set(0, -0.06, -0.02);
  rGrip.rotation.x = 0.24;
  rifle.add(rGrip);
  const rVfg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.1, 6), darkMetalMat);
  rVfg.position.set(0, -0.04, -0.42);
  rifle.add(rVfg);

  // RPG-7 Launcher
  const rpg = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, 0.98, 10), darkMetalMat);
  tube.rotation.x = Math.PI / 2;
  tube.position.set(0, 0.05, -0.12);
  rpg.add(tube);
  const woodGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.049, 0.36, 10), woodMat);
  woodGuard.rotation.x = Math.PI / 2;
  woodGuard.position.set(0, 0.05, -0.1);
  rpg.add(woodGuard);
  const venturi = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.042, 0.26, 10), darkMetalMat);
  venturi.rotation.x = Math.PI / 2;
  venturi.position.set(0, 0.05, 0.45);
  rpg.add(venturi);
  const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.24, 10), new THREE.MeshStandardMaterial({ color: 0x4b5539, roughness: 0.72 }));
  warhead.rotation.x = -Math.PI / 2;
  warhead.position.set(0, 0.05, -0.72);
  rpg.add(warhead);

  const fists = new THREE.Group();
  fists.visible = false;
  pistol.visible = false;
  rpg.visible = false;
  return { fists, pistol, rifle, rpg };
}

/**
 * Multi-part articulated tactical desert soldier (~1.82m tall, grounded boots flush to y=0).
 * Matches attached Image 1 reference sheet faithfully:
 * - Matte tan ballistic helmet, NVG shroud, forehead goggles w/ dark lenses, comms headset + boom mic
 * - Realistic skin eye area & wrapped breathable desert-tan face scarf/balaclava
 * - Arid desert camo combat shirt & cargo pants, coyote MOLLE plate carrier w/ shoulder pads, 3 mag pouches,
 *   side utility pouches, clipped handheld radio + whip antenna, rear assault backpack & hydration hose
 * - Utility belt, right-thigh drop-leg sidearm holster, knuckle gloves, matte elbow & knee pads
 * - Sculpted tan suede combat boots with deep lugged dark rubber tread soles
 */
export function buildTacticalSoldierRig(texPack: ProceduralTexturePack): SoldierRig {
  const { map: camoMap, bump: camoBump } = createDesertCamoFabric(256);
  const molleMap = createMolleWebbingTexture(128);

  const camoMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: camoMap,
    bumpMap: camoBump,
    bumpScale: 0.018,
    roughness: 0.9,
    metalness: 0.03,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: molleMap,
    roughness: 0.84,
    metalness: 0.06,
  });
  const tanArmorMat = new THREE.MeshStandardMaterial({
    color: 0xa6916e,
    roughness: 0.62,
    metalness: 0.14,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0xb19e7a,
    roughness: 0.68,
    metalness: 0.12,
  });
  const scarfMat = new THREE.MeshStandardMaterial({
    color: 0xb8a381,
    bumpMap: camoBump,
    bumpScale: 0.02,
    roughness: 0.95,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x5c5342,
    roughness: 0.65,
    metalness: 0.16,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x2a2926,
    roughness: 0.78,
    metalness: 0.12,
  });
  const bootSuedeMat = new THREE.MeshStandardMaterial({
    color: 0x9f8764,
    roughness: 0.92,
    metalness: 0.03,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0x2b2620,
    roughness: 0.96,
    metalness: 0.02,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x25282c,
    roughness: 0.42,
    metalness: 0.76,
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.82 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb38462, roughness: 0.76 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x221b15, roughness: 0.35 });
  const goggleLensMat = new THREE.MeshPhysicalMaterial({
    color: 0x16222c,
    roughness: 0.08,
    metalness: 0.55,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const root = new THREE.Group();

  // Pelvis anchor (~0.94m high for 1.82m human proportions)
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.94, 0);
  root.add(pelvis);

  const hipProfile = [
    new THREE.Vector2(0.01, -0.09),
    new THREE.Vector2(0.145, -0.08),
    new THREE.Vector2(0.175, -0.02),
    new THREE.Vector2(0.172, 0.055),
    new THREE.Vector2(0.145, 0.09),
    new THREE.Vector2(0.01, 0.09),
  ];
  const hipGeo = new THREE.LatheGeometry(hipProfile, 14);
  hipGeo.scale(1.06, 1.0, 0.72);
  const hipBlock = new THREE.Mesh(hipGeo, camoMat);
  hipBlock.castShadow = true;
  pelvis.add(hipBlock);

  // Heavy contoured tactical utility belt + buckle + rounded belt pouches
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.032, 8, 18), tanArmorMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.16, 0.8, 1.0);
  belt.position.y = 0.06;
  pelvis.add(belt);
  const buckle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.032, 8), darkMetalMat);
  buckle.rotation.x = Math.PI / 2;
  buckle.scale.set(1.3, 1.0, 1.0);
  buckle.position.set(0, 0.06, -0.13);
  pelvis.add(buckle);
  for (const [px, pz, pw, pd] of [
    [-0.185, 0.0, 0.036, 0.065],
    [0.185, 0.02, 0.036, 0.06],
    [-0.095, 0.125, 0.055, 0.034],
    [0.095, 0.125, 0.055, 0.034],
  ]) {
    const pouch = new THREE.Mesh(new THREE.CapsuleGeometry(pd * 0.85, 0.055, 6, 10), plateMat);
    pouch.scale.set(pw / Math.max(0.01, pd), 1.0, 0.85);
    pouch.position.set(px, 0.04, pz);
    pelvis.add(pouch);
  }

  // Spine -> Chest (smooth organic LatheGeometry torso & tapered waist)
  const spine = new THREE.Group();
  spine.position.set(0, 0.1, 0);
  pelvis.add(spine);

  const waistMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.158, 0.19, 14), camoMat);
  waistMesh.scale.set(1.06, 1.0, 0.72);
  waistMesh.position.y = 0.085;
  waistMesh.castShadow = true;
  spine.add(waistMesh);

  const chest = new THREE.Group();
  chest.position.set(0, 0.16, 0);
  spine.add(chest);

  const torsoProfile = [
    new THREE.Vector2(0.01, -0.02),
    new THREE.Vector2(0.165, 0.0),
    new THREE.Vector2(0.188, 0.12),
    new THREE.Vector2(0.215, 0.25),
    new THREE.Vector2(0.19, 0.34),
    new THREE.Vector2(0.1, 0.37),
    new THREE.Vector2(0.01, 0.37),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 14);
  torsoGeo.scale(1.06, 1.0, 0.68);
  const torsoBase = new THREE.Mesh(torsoGeo, camoMat);
  torsoBase.castShadow = true;
  chest.add(torsoBase);

  // Sculpted Coyote-Brown MOLLE Plate Carrier Vest (beveled ExtrudeGeometry shells!)
  const plateShape = new THREE.Shape();
  plateShape.moveTo(-0.145, -0.14);
  plateShape.lineTo(0.145, -0.14);
  plateShape.quadraticCurveTo(0.175, -0.14, 0.172, -0.08);
  plateShape.lineTo(0.152, 0.12);
  plateShape.quadraticCurveTo(0.125, 0.175, 0.08, 0.175);
  plateShape.lineTo(-0.08, 0.175);
  plateShape.quadraticCurveTo(-0.125, 0.175, -0.152, 0.12);
  plateShape.lineTo(-0.172, -0.08);
  plateShape.quadraticCurveTo(-0.175, -0.14, -0.145, -0.14);
  const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  plateGeo.center();

  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, 0.16, -0.125);
  frontPlate.castShadow = true;
  chest.add(frontPlate);
  const backPlate = new THREE.Mesh(plateGeo, plateMat);
  backPlate.position.set(0, 0.16, 0.125);
  backPlate.castShadow = true;
  chest.add(backPlate);
  const cummerbund = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.19, 0.16, 14), plateMat);
  cummerbund.scale.set(1.12, 1.0, 0.78);
  cummerbund.position.set(0, 0.06, 0);
  chest.add(cummerbund);

  // Contoured shoulder armor straps/pads
  for (const side of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.19, 6, 10), plateMat);
    strap.rotation.x = Math.PI / 2;
    strap.position.set(side * 0.128, 0.35, 0);
    chest.add(strap);
    const collar = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), tanArmorMat);
    collar.scale.set(1.0, 0.48, 1.25);
    collar.position.set(side * 0.21, 0.31, 0);
    collar.rotation.z = side * -0.42;
    chest.add(collar);
  }

  // 3 Front MOLLE Rifle Magazine Pouches + peeking dark mags
  for (let i = -1; i <= 1; i++) {
    const mp = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.085, 6, 10), plateMat);
    mp.position.set(i * 0.088, 0.075, -0.175);
    chest.add(mp);
    const magTop = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.06, 8), darkMetalMat);
    magTop.position.set(i * 0.088, 0.155, -0.172);
    chest.add(magTop);
  }
  for (const side of [-1, 1]) {
    const sidePouch = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.075, 6, 10), plateMat);
    sidePouch.position.set(side * 0.215, 0.06, -0.04);
    chest.add(sidePouch);
  }
  // Handheld tactical radio + vertical whip antenna
  const radioBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.068, 6, 8), darkMetalMat);
  radioBody.position.set(-0.14, 0.21, -0.17);
  chest.add(radioBody);
  const radioAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.24, 6), darkMetalMat);
  radioAnt.position.set(-0.14, 0.36, -0.17);
  chest.add(radioAnt);

  // Rounded Tactical Assault Backpack + curved TubeGeometry Hydration Hose
  const packMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.18, 8, 12), plateMat);
  packMain.scale.set(1.15, 1.0, 0.65);
  packMain.position.set(0, 0.17, 0.205);
  packMain.castShadow = true;
  chest.add(packMain);
  const packPocket = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.09, 6, 10), tanArmorMat);
  packPocket.scale.set(1.12, 1.0, 0.55);
  packPocket.position.set(0, 0.11, 0.28);
  chest.add(packPocket);
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.09, 0.29, 0.21),
    new THREE.Vector3(0.12, 0.38, 0.04),
    new THREE.Vector3(0.11, 0.35, -0.12),
    new THREE.Vector3(0.09, 0.24, -0.17),
  ]);
  chest.add(new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 12, 0.009, 6, false), darkMetalMat));
  const rearAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.007, 0.32, 6), darkMetalMat);
  rearAnt.position.set(-0.13, 0.36, 0.19);
  chest.add(rearAnt);

  // Neck -> Head + Organic LatheGeometry Ballistic Helmet + Goggles + Scarf + Curved Boom Mic
  const neck = new THREE.Group();
  neck.position.set(0, 0.35, 0);
  chest.add(neck);

  const neckScarf = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.118, 0.12, 14), scarfMat);
  neckScarf.position.y = 0.04;
  neck.add(neckScarf);

  const head = new THREE.Group();
  head.position.set(0, 0.14, 0);
  neck.add(head);

  const headCore = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), skinMat);
  headCore.scale.set(0.92, 1.08, 0.98);
  headCore.castShadow = true;
  head.add(headCore);
  const faceScarf = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.096, 0.12, 14), scarfMat);
  faceScarf.position.set(0, -0.045, -0.012);
  faceScarf.scale.set(1.0, 1.0, 1.08);
  head.add(faceScarf);
  for (const ex of [-0.036, 0.036]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), eyeMat);
    eye.scale.set(1.1, 0.72, 0.6);
    eye.position.set(ex, 0.022, -0.105);
    head.add(eye);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.005, 0.024, 4, 6), eyeMat);
    brow.rotation.z = Math.PI / 2;
    brow.position.set(ex, 0.04, -0.106);
    head.add(brow);
  }

  // Contoured Ballistic Helmet (LatheGeometry crown with flared rim!)
  const helmetPts = [
    new THREE.Vector2(0.004, 0.155),
    new THREE.Vector2(0.075, 0.146),
    new THREE.Vector2(0.122, 0.112),
    new THREE.Vector2(0.14, 0.052),
    new THREE.Vector2(0.146, 0.004),
    new THREE.Vector2(0.152, -0.014),
    new THREE.Vector2(0.132, -0.014),
    new THREE.Vector2(0.124, 0.045),
  ];
  const helmetGeo = new THREE.LatheGeometry(helmetPts, 16);
  helmetGeo.scale(0.98, 1.0, 1.1);
  const helmetShell = new THREE.Mesh(helmetGeo, helmetMat);
  helmetShell.position.set(0, 0.012, 0.01);
  helmetShell.castShadow = true;
  head.add(helmetShell);

  // Curved tactical NVG shroud mount
  const nvgMount = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.055, 8), darkMetalMat);
  nvgMount.rotation.x = Math.PI / 2;
  nvgMount.position.set(0, 0.095, -0.136);
  head.add(nvgMount);
  // Tactical Goggles strapped on forehead w/ curved lenses
  const goggleStrap = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.013, 8, 20), padMat);
  goggleStrap.rotation.x = Math.PI / 2;
  goggleStrap.scale.set(1.0, 1.08, 1.0);
  goggleStrap.position.set(0, 0.058, 0.008);
  head.add(goggleStrap);
  const goggleFrame = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.125, 8, 12), helmetMat);
  goggleFrame.rotation.z = Math.PI / 2;
  goggleFrame.position.set(0, 0.064, -0.13);
  head.add(goggleFrame);
  const goggleLens = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.11, 8, 12), goggleLensMat);
  goggleLens.rotation.z = Math.PI / 2;
  goggleLens.scale.set(1.0, 1.0, 0.65);
  goggleLens.position.set(0, 0.064, -0.15);
  head.add(goggleLens);

  // Ear-cup Comms Headset + Smooth Curved TubeGeometry Boom Mic
  for (const side of [-1, 1]) {
    const earCup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.034, 12), padMat);
    earCup.rotation.z = Math.PI / 2;
    earCup.position.set(side * 0.124, -0.008, 0.01);
    head.add(earCup);
  }
  const micCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.124, -0.018, 0.0),
    new THREE.Vector3(-0.11, -0.036, -0.068),
    new THREE.Vector3(-0.045, -0.038, -0.122),
  ]);
  head.add(new THREE.Mesh(new THREE.TubeGeometry(micCurve, 10, 0.005, 6, false), darkMetalMat));
  const micTip = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), darkMetalMat);
  micTip.position.set(-0.042, -0.038, -0.124);
  head.add(micTip);

  // Arms: Organic CapsuleGeometry UpperArm -> Forearm (curved elbow pad) -> Sculpted Knuckle Glove Hand
  const buildArm = (isLeft: boolean) => {
    const side = isLeft ? -1 : 1;
    const upperPivot = new THREE.Group();
    upperPivot.position.set(side * 0.245, 0.28, 0);
    chest.add(upperPivot);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), camoMat);
    upperPivot.add(shoulderCap);
    const patch = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.014, 10), tanArmorMat);
    patch.rotation.z = Math.PI / 2;
    patch.position.set(side * 0.056, -0.07, 0);
    upperPivot.add(patch);
    const upperTube = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.175, 8, 12), camoMat);
    upperTube.position.y = -0.14;
    upperTube.castShadow = true;
    upperPivot.add(upperTube);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.28, 0);
    upperPivot.add(forearmPivot);

    // Smooth curved matte elbow pad
    const elbowPad = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), padMat);
    elbowPad.scale.set(0.88, 1.12, 0.72);
    elbowPad.position.set(side * 0.012, -0.005, 0.042);
    forearmPivot.add(elbowPad);

    const forearmTube = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.17, 8, 12), camoMat);
    forearmTube.position.y = -0.13;
    forearmTube.castShadow = true;
    forearmPivot.add(forearmTube);

    const handPivot = new THREE.Group();
    handPivot.position.set(0, -0.27, 0);
    forearmPivot.add(handPivot);

    const glove = new THREE.Mesh(new THREE.CapsuleGeometry(0.033, 0.042, 6, 10), gloveMat);
    glove.scale.set(0.95, 1.0, 1.12);
    glove.position.y = -0.032;
    handPivot.add(glove);
    const knuckle = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.038, 4, 6), darkMetalMat);
    knuckle.rotation.z = Math.PI / 2;
    knuckle.position.set(0, -0.022, -0.03);
    handPivot.add(knuckle);

    return { upperPivot, forearmPivot, handPivot };
  };

  const leftArm = buildArm(true);
  const rightArm = buildArm(false);

  // Weapon mount attached to right hand
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.05, -0.03);
  rightArm.handPivot.add(weaponMount);
  const heldWeapons = buildHeldWeapons(darkMetalMat, woodMat);
  weaponMount.add(heldWeapons.pistol, heldWeapons.rifle, heldWeapons.rpg);

  // Legs: Organic CapsuleGeometry Thigh -> Shin (curved knee pad) -> Beveled ExtrudeGeometry Combat Boot (flush y=0)
  const bootShape = new THREE.Shape();
  bootShape.moveTo(-0.075, -0.04);
  bootShape.lineTo(0.085, -0.04);
  bootShape.quadraticCurveTo(0.145, -0.04, 0.155, -0.005);
  bootShape.quadraticCurveTo(0.155, 0.028, 0.09, 0.036);
  bootShape.lineTo(0.035, 0.068);
  bootShape.lineTo(-0.062, 0.07);
  bootShape.quadraticCurveTo(-0.086, 0.055, -0.086, -0.015);
  bootShape.quadraticCurveTo(-0.085, -0.04, -0.075, -0.04);
  const bootGeo = new THREE.ExtrudeGeometry(bootShape, {
    depth: 0.094,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  // Rotate so length aligns along -Z (toe pointing forward) and bottom sits at local y = -0.10
  bootGeo.rotateY(Math.PI / 2);
  bootGeo.translate(-0.047, -0.042, 0.0);

  const buildLeg = (isLeft: boolean) => {
    const side = isLeft ? -1 : 1;
    const thighPivot = new THREE.Group();
    thighPivot.position.set(side * 0.112, -0.05, 0);
    pelvis.add(thighPivot);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.086, 0.26, 8, 12), camoMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    thighPivot.add(thigh);
    const pocket = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.088, 6, 8), camoMat);
    pocket.scale.set(0.55, 1.0, 1.25);
    pocket.position.set(side * 0.082, -0.22, 0.01);
    thighPivot.add(pocket);

    if (!isLeft) {
      const holsterStrap1 = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.011, 6, 18), gloveMat);
      holsterStrap1.rotation.x = Math.PI / 2;
      holsterStrap1.position.y = -0.18;
      thighPivot.add(holsterStrap1);
      const holster = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.115, 6, 8), tanArmorMat);
      holster.scale.set(0.82, 1.0, 1.28);
      holster.position.set(0.106, -0.22, -0.01);
      thighPivot.add(holster);
      const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.048, 4, 6), darkMetalMat);
      grip.position.set(0.106, -0.11, 0.01);
      grip.rotation.x = 0.2;
      thighPivot.add(grip);
    }

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.43, 0);
    thighPivot.add(shinPivot);

    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), padMat);
    kneePad.scale.set(0.95, 1.08, 0.65);
    kneePad.position.set(0, 0.01, -0.064);
    shinPivot.add(kneePad);
    const kneeStrap = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.01, 6, 16), padMat);
    kneeStrap.rotation.x = Math.PI / 2;
    kneeStrap.position.y = 0.01;
    shinPivot.add(kneeStrap);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.225, 8, 12), camoMat);
    shin.position.y = -0.18;
    shin.castShadow = true;
    shinPivot.add(shin);

    // Sculpted combat boot grounded strictly flush at y = 0:
    // pelvis(0.94) + thigh(-0.05) + shin(-0.43) + boot(-0.36) + sole bottom(-0.10) = 0.00m
    const bootPivot = new THREE.Group();
    bootPivot.position.set(0, -0.36, 0);
    shinPivot.add(bootPivot);

    const ankleShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.068, 0.11, 12), bootSuedeMat);
    ankleShaft.position.y = -0.008;
    bootPivot.add(ankleShaft);
    const sculptedBoot = new THREE.Mesh(bootGeo, bootSuedeMat);
    sculptedBoot.castShadow = true;
    bootPivot.add(sculptedBoot);
    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.16, 6, 10), soleMat);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.22, 0.34, 1.0);
    sole.position.set(0, -0.084, -0.048);
    bootPivot.add(sole);

    return { thighPivot, shinPivot, bootPivot };
  };

  const leftLeg = buildLeg(true);
  const rightLeg = buildLeg(false);

  // Soft grounded contact shadow disc right beneath boots
  const contactShadow = createContactShadow(texPack, 1.15, 1.15, 0.52);
  contactShadow.position.y = 0.012;
  root.add(contactShadow);

  const dispose = () => {
    camoMap.dispose();
    camoBump.dispose();
    molleMap.dispose();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    leftUpperArm: leftArm.upperPivot,
    leftForearm: leftArm.forearmPivot,
    leftHand: leftArm.handPivot,
    rightUpperArm: rightArm.upperPivot,
    rightForearm: rightArm.forearmPivot,
    rightHand: rightArm.handPivot,
    weaponMount,
    leftThigh: leftLeg.thighPivot,
    leftShin: leftLeg.shinPivot,
    leftBoot: leftLeg.bootPivot,
    rightThigh: rightLeg.thighPivot,
    rightShin: rightLeg.shinPivot,
    rightBoot: rightLeg.bootPivot,
    heldWeapons,
    dispose,
  };
}

/** Smooth state-driven procedural animation synced cleanly to actual velocity, crouch, jump, ADS & recoil */
export function animateSoldierRig(rig: SoldierRig, a: SoldierAnimState): void {
  if (rig.animateCustom) {
    rig.animateCustom(a);
    return;
  }
  const move01 = Math.min(1, a.speedMps / Math.max(1, a.maxRunSpeed));
  const phaseRate = a.crouching ? 7.2 : 9.5 + move01 * 4.5;
  const phase = a.elapsedSec * phaseRate;
  const breathe = Math.sin(a.elapsedSec * 2.1);

  // Hide head/helmet in first-person to avoid near-plane camera clipping
  rig.head.visible = !a.firstPersonHideHead;

  // Show active equipped weapon
  rig.heldWeapons.pistol.visible = a.weaponId === 'pistol';
  rig.heldWeapons.rifle.visible = a.weaponId === 'rifle';
  rig.heldWeapons.rpg.visible = a.weaponId === 'rpg';

  // Height & crouch knee bend
  const bob = move01 > 0.05 && a.grounded ? Math.abs(Math.sin(phase)) * (a.crouching ? 0.025 : 0.052) * move01 : breathe * 0.012;
  rig.pelvis.position.y = (a.crouching ? 0.68 : 0.94) + bob;

  // Torso lean & pitch aim following camera
  rig.spine.rotation.x = (a.crouching ? 0.22 : move01 * 0.09) + a.pitchRad * 0.28;
  rig.chest.rotation.x = a.pitchRad * 0.42 - a.recoil01 * 0.08;
  rig.neck.rotation.x = a.pitchRad * 0.26;
  rig.spine.rotation.z = Math.sin(phase * 0.5) * 0.03 * move01;

  // Legs: crisp stride synced to speed, crouch bend, or jump tuck
  if (!a.grounded) {
    rig.leftThigh.rotation.x = 0.45;
    rig.leftShin.rotation.x = -0.65;
    rig.rightThigh.rotation.x = -0.18;
    rig.rightShin.rotation.x = -0.45;
    rig.leftBoot.rotation.x = 0.15;
    rig.rightBoot.rotation.x = 0.22;
  } else if (a.crouching) {
    const swing = Math.sin(phase) * 0.34 * move01;
    rig.leftThigh.rotation.x = 0.56 + swing;
    rig.leftShin.rotation.x = -0.96 - Math.max(0, -swing) * 0.25;
    rig.rightThigh.rotation.x = 0.56 - swing;
    rig.rightShin.rotation.x = -0.96 - Math.max(0, swing) * 0.25;
    rig.leftBoot.rotation.x = 0.38;
    rig.rightBoot.rotation.x = 0.38;
  } else {
    const swing = Math.sin(phase) * 0.62 * move01;
    rig.leftThigh.rotation.x = swing;
    rig.rightThigh.rotation.x = -swing;
    rig.leftShin.rotation.x = -Math.max(0, -Math.sin(phase + 0.5)) * 0.72 * move01;
    rig.rightShin.rotation.x = -Math.max(0, Math.sin(phase + 0.5)) * 0.72 * move01;
    rig.leftBoot.rotation.x = -swing * 0.25;
    rig.rightBoot.rotation.x = swing * 0.25;
  }

  // Arms: weapon hold posture matching Pistol / Rifle / RPG + ADS raise + crisp recoil kickback
  const recoil = a.recoil01;
  const adsLift = a.ads ? 0.22 : 0;
  if (a.weaponId === 'pistol') {
    rig.rightUpperArm.rotation.set(1.22 + adsLift - recoil * 0.18, -0.14, -0.08);
    rig.rightForearm.rotation.set(0.18 + recoil * 0.14, 0, 0);
    rig.leftUpperArm.rotation.set(1.18 + adsLift, 0.38, 0.18);
    rig.leftForearm.rotation.set(0.24, 0.3, 0);
    rig.weaponMount.position.set(0, -0.04, -0.02);
    rig.weaponMount.rotation.set(-1.35, 0, 0);
  } else if (a.weaponId === 'rpg') {
    rig.rightUpperArm.rotation.set(1.38 + adsLift - recoil * 0.22, -0.08, -0.2);
    rig.rightForearm.rotation.set(0.35 + recoil * 0.16, 0, 0);
    rig.leftUpperArm.rotation.set(1.3 + adsLift, 0.42, 0.24);
    rig.leftForearm.rotation.set(0.22, 0.28, 0);
    rig.weaponMount.position.set(-0.02, 0.04, 0.04);
    rig.weaponMount.rotation.set(-1.55, 0.05, 0);
  } else {
    // Tactical rifle shoulder hold (matching Image 1 3/4 views!)
    const walkSway = Math.sin(phase) * 0.045 * move01;
    rig.rightUpperArm.rotation.set(1.06 + adsLift + walkSway - recoil * 0.14, -0.18, -0.14);
    rig.rightForearm.rotation.set(0.45 + recoil * 0.1, 0, 0);
    rig.leftUpperArm.rotation.set(1.12 + adsLift - walkSway, 0.48, 0.22);
    rig.leftForearm.rotation.set(0.36, 0.32, 0);
    rig.weaponMount.position.set(-0.02, -0.03, -0.02);
    rig.weaponMount.rotation.set(-1.42, 0.12, 0);
  }
}
