import * as THREE from 'three';
import { ProceduralTexturePack } from './textures';
import { createContactShadow, VehicleRig } from './models';
import { SoldierRig } from './soldierModel';
import { WeaponId } from './worldLayout';

/**
 * Hostile Enemy Units built strictly from Reference Sheets 1–4 (zero external URLs):
 * - Image 1: Hostile Enemy Soldier (charcoal-slate camo, crimson armbands, grenades, AK-style rifle)
 * - Image 2: Hostile Twin-Engine Stealth Fighter Jet (slate-gunmetal, canted twin tails, crimson stripes)
 * - Image 3: Hostile Main Battle Tank (olive-charcoal hull, rounded cast turret, ERA bricks, crimson bands, dual fuel drums)
 * - Image 4: Hostile 6x6 Armored Patrol Vehicle (gunmetal angular 6x6, crimson diagonal stripes, V-ram bumper, twin autocannon)
 */

function createCharcoalCamoTex(size = 256): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#333638';
  ctx.fillRect(0, 0, size, size);

  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const palette = ['#232628', '#3c403c', '#4a4e48', '#2a2e2e', '#504b43', '#1c1f21'];
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
    const x = rand() * size;
    const y = rand() * size;
    const w = 10 + rand() * 34;
    const h = 6 + rand() * 20;
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, h * 0.5, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 3) {
    bctx.fillStyle = y % 6 === 0 ? '#969696' : '#6c6c6c';
    bctx.fillRect(0, y, size, 1);
  }
  for (let x = 0; x < size; x += 3) {
    bctx.fillStyle = x % 6 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    bctx.fillRect(x, 0, 1, size);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  return { map, bump };
}

function createEnemyArmorTex(size = 512, crimsonStripe = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#383d39';
  ctx.fillRect(0, 0, size, size);

  let seed = 8819;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  // Weathered olive-charcoal mottling + desert dust specks
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rand() > 0.35 ? 'rgba(42,46,42,0.28)' : 'rgba(138,118,86,0.12)';
    ctx.fillRect(rand() * size, rand() * size, 14 + rand() * 58, 10 + rand() * 44);
  }
  // Panel seam lines & rivets
  ctx.strokeStyle = 'rgba(18,20,22,0.55)';
  ctx.lineWidth = 2;
  for (let p = 64; p < size; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  if (crimsonStripe) {
    // Diagonal crimson hostile identification stripe (Image 4)
    ctx.fillStyle = '#a82222';
    ctx.beginPath();
    ctx.moveTo(size * 0.25, 0);
    ctx.lineTo(size * 0.42, 0);
    ctx.lineTo(size * 0.62, size);
    ctx.lineTo(size * 0.45, size);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(20,16,14,0.18)';
    for (let i = 0; i < 90; i++) {
      ctx.fillRect(rand() * size, rand() * size, 6 + rand() * 14, 3 + rand() * 8);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Build Hostile Enemy Soldier Rig (Image 1: charcoal camo, crimson armbands, grenades, AK-47) */
export function buildEnemySoldierRig(texPack: ProceduralTexturePack): SoldierRig {
  const camo = createCharcoalCamoTex(256);
  const camoMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: camo.map,
    bumpMap: camo.bump,
    bumpScale: 0.015,
    roughness: 0.9,
    metalness: 0.04,
  });
  const blackGearMat = new THREE.MeshStandardMaterial({ color: 0x222526, roughness: 0.84, metalness: 0.14 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0x303334, roughness: 0.62, metalness: 0.2 });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xa82020, roughness: 0.78, metalness: 0.06 });
  const grenadeMat = new THREE.MeshStandardMaterial({ color: 0x454f3c, roughness: 0.68, metalness: 0.25 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x25282c, roughness: 0.42, metalness: 0.78 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a4424, roughness: 0.78, metalness: 0.04 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xa87c5d, roughness: 0.78 });
  const goggleMat = new THREE.MeshPhysicalMaterial({
    color: 0x16181c,
    roughness: 0.12,
    metalness: 0.6,
    clearcoat: 1.0,
  });

  const root = new THREE.Group();
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.94, 0);
  root.add(pelvis);

  const hipPts = [
    new THREE.Vector2(0.01, -0.09),
    new THREE.Vector2(0.145, -0.08),
    new THREE.Vector2(0.175, -0.02),
    new THREE.Vector2(0.172, 0.055),
    new THREE.Vector2(0.145, 0.09),
    new THREE.Vector2(0.01, 0.09),
  ];
  const hipGeo = new THREE.LatheGeometry(hipPts, 14);
  hipGeo.scale(1.06, 1.0, 0.72);
  const hipBlock = new THREE.Mesh(hipGeo, camoMat);
  hipBlock.castShadow = true;
  pelvis.add(hipBlock);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.032, 8, 18), blackGearMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.16, 0.8, 1.0);
  belt.position.y = 0.06;
  pelvis.add(belt);
  for (const [px, pz] of [[-0.185, 0], [0.185, 0], [-0.1, 0.125], [0.1, 0.125]]) {
    const p = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.055, 6, 8), blackGearMat);
    p.position.set(px, 0.04, pz);
    pelvis.add(p);
  }

  const spine = new THREE.Group();
  spine.position.set(0, 0.1, 0);
  pelvis.add(spine);
  const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.158, 0.2, 14), camoMat);
  abdomen.scale.set(1.06, 1.0, 0.72);
  abdomen.position.y = 0.1;
  abdomen.castShadow = true;
  spine.add(abdomen);

  const chest = new THREE.Group();
  chest.position.set(0, 0.18, 0);
  spine.add(chest);
  const torsoPts = [
    new THREE.Vector2(0.01, -0.02),
    new THREE.Vector2(0.165, 0.0),
    new THREE.Vector2(0.188, 0.12),
    new THREE.Vector2(0.215, 0.25),
    new THREE.Vector2(0.19, 0.34),
    new THREE.Vector2(0.1, 0.37),
    new THREE.Vector2(0.01, 0.37),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 14);
  torsoGeo.scale(1.06, 1.0, 0.68);
  const torso = new THREE.Mesh(torsoGeo, camoMat);
  torso.castShadow = true;
  chest.add(torso);

  // Smooth beveled matte black plate carrier + 4 AK mag pouches + 2 grenades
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
  const vestFront = new THREE.Mesh(plateGeo, blackGearMat);
  vestFront.position.set(0, 0.16, -0.13);
  vestFront.castShadow = true;
  chest.add(vestFront);
  const vestBack = new THREE.Mesh(plateGeo, blackGearMat);
  vestBack.position.set(0, 0.16, 0.125);
  vestBack.castShadow = true;
  chest.add(vestBack);
  for (let i = -1.5; i <= 1.5; i += 1) {
    const magPouch = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.082, 6, 8), blackGearMat);
    magPouch.position.set(i * 0.076, 0.07, -0.185);
    chest.add(magPouch);
  }
  for (const gx of [-0.085, 0.085]) {
    const gBody = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), grenadeMat);
    gBody.scale.set(0.9, 1.25, 0.9);
    gBody.position.set(gx, 0.23, -0.19);
    chest.add(gBody);
  }
  const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.112, 0.18, 8, 12), blackGearMat);
  pack.scale.set(1.15, 1.0, 0.62);
  pack.position.set(0, 0.16, 0.21);
  pack.castShadow = true;
  chest.add(pack);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.3, 6), metalMat);
  ant.position.set(-0.14, 0.38, 0.18);
  chest.add(ant);

  // Neck + Head + LatheGeometry Dark Ballistic Helmet + Charcoal Balaclava + Crimson Headset Cups
  const neck = new THREE.Group();
  neck.position.set(0, 0.35, 0);
  chest.add(neck);
  const neckWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.112, 0.11, 12), blackGearMat);
  neckWrap.position.y = 0.04;
  neck.add(neckWrap);

  const head = new THREE.Group();
  head.position.set(0, 0.14, 0);
  neck.add(head);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.114, 14, 12), skinMat);
  face.scale.set(0.92, 1.06, 0.96);
  face.castShadow = true;
  head.add(face);
  const balaclava = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.096, 0.13, 14), blackGearMat);
  balaclava.position.set(0, -0.045, -0.01);
  balaclava.scale.set(1.0, 1.0, 1.08);
  head.add(balaclava);
  const goggles = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.125, 8, 12), goggleMat);
  goggles.rotation.z = Math.PI / 2;
  goggles.position.set(0, 0.032, -0.102);
  head.add(goggles);

  const helmetPts = [
    new THREE.Vector2(0.004, 0.155),
    new THREE.Vector2(0.075, 0.146),
    new THREE.Vector2(0.122, 0.112),
    new THREE.Vector2(0.142, 0.052),
    new THREE.Vector2(0.148, 0.004),
    new THREE.Vector2(0.154, -0.014),
    new THREE.Vector2(0.132, -0.014),
    new THREE.Vector2(0.124, 0.045),
  ];
  const helmetGeo = new THREE.LatheGeometry(helmetPts, 16);
  helmetGeo.scale(1.0, 1.02, 1.12);
  const helmet = new THREE.Mesh(helmetGeo, helmetMat);
  helmet.position.set(0, 0.014, 0.01);
  helmet.castShadow = true;
  head.add(helmet);
  for (const sx of [-0.122, 0.122]) {
    const earCup = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.04, 0.042, 10), crimsonMat);
    earCup.rotation.z = Math.PI / 2;
    earCup.position.set(sx, -0.012, 0.01);
    head.add(earCup);
  }

  // Smooth CapsuleGeometry Arms with unmistakable CRIMSON armbands & shoulder patches
  const makeArm = (side: -1 | 1) => {
    const upper = new THREE.Group();
    upper.position.set(side * 0.25, 0.3, 0);
    chest.add(upper);
    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), camoMat);
    upper.add(shoulderCap);
    const uMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.175, 8, 12), camoMat);
    uMesh.position.y = -0.14;
    uMesh.castShadow = true;
    upper.add(uMesh);
    const armband = new THREE.Mesh(new THREE.CylinderGeometry(0.059, 0.057, 0.076, 12), crimsonMat);
    armband.position.y = -0.11;
    upper.add(armband);
    const patch = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.014, 10), crimsonMat);
    patch.rotation.z = Math.PI / 2;
    patch.position.set(side * 0.055, -0.05, 0);
    upper.add(patch);
    const elbowPad = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), blackGearMat);
    elbowPad.scale.set(0.9, 1.1, 0.72);
    elbowPad.position.set(side * 0.01, -0.27, 0.032);
    upper.add(elbowPad);

    const fore = new THREE.Group();
    fore.position.set(0, -0.27, 0);
    upper.add(fore);
    const fMesh = new THREE.CapsuleGeometry(0.044, 0.16, 8, 12);
    const foreMesh = new THREE.Mesh(fMesh, camoMat);
    foreMesh.position.y = -0.125;
    fore.add(foreMesh);
    const hand = new THREE.Group();
    hand.position.set(0, -0.25, 0);
    fore.add(hand);
    const glove = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.04, 6, 8), blackGearMat);
    glove.position.y = -0.035;
    hand.add(glove);
    return { upper, fore, hand };
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.03, -0.03);
  rightArm.hand.add(weaponMount);

  // Held AK-style Wood/Steel Assault Rifle
  const ak = new THREE.Group();
  const akRecv = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.088, 0.34), metalMat);
  ak.add(akRecv);
  const akStock = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.095, 0.26), woodMat);
  akStock.position.set(0, -0.022, 0.29);
  akStock.rotation.x = -0.12;
  ak.add(akStock);
  const akHandguard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.065, 0.22), woodMat);
  akHandguard.position.set(0, -0.005, -0.26);
  ak.add(akHandguard);
  const akBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.42, 8), metalMat);
  akBarrel.rotation.x = Math.PI / 2;
  akBarrel.position.set(0, 0.014, -0.44);
  ak.add(akBarrel);
  const akGas = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.24, 6), metalMat);
  akGas.rotation.x = Math.PI / 2;
  akGas.position.set(0, 0.042, -0.28);
  ak.add(akGas);
  const akMag = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.21, 0.068), metalMat);
  akMag.position.set(0, -0.12, -0.1);
  akMag.rotation.x = 0.28;
  ak.add(akMag);
  const akGrip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.048), woodMat);
  akGrip.position.set(0, -0.08, 0.11);
  akGrip.rotation.x = -0.25;
  ak.add(akGrip);
  const akFrontSight = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.058, 0.018), metalMat);
  akFrontSight.position.set(0, 0.045, -0.6);
  ak.add(akFrontSight);

  const pistolPlaceholder = new THREE.Group();
  pistolPlaceholder.visible = false;
  const rpgPlaceholder = new THREE.Group();
  rpgPlaceholder.visible = false;
  weaponMount.add(ak, pistolPlaceholder, rpgPlaceholder);

  // Smooth CapsuleGeometry Legs & Sculpted Combat Boots grounded strictly at y = 0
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
  bootGeo.rotateY(Math.PI / 2);
  bootGeo.translate(-0.047, -0.042, 0.0);

  const makeLeg = (side: -1 | 1) => {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.115, -0.06, 0);
    pelvis.add(thigh);
    const tMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.255, 8, 12), camoMat);
    tMesh.position.y = -0.21;
    tMesh.castShadow = true;
    thigh.add(tMesh);
    if (side === 1) {
      const holster = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.105, 6, 8), blackGearMat);
      holster.scale.set(0.8, 1.0, 1.25);
      holster.position.set(0.088, -0.2, 0);
      thigh.add(holster);
    }
    const shin = new THREE.Group();
    shin.position.set(0, -0.42, 0);
    thigh.add(shin);
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), blackGearMat);
    knee.scale.set(0.92, 1.06, 0.65);
    knee.position.set(0, 0, -0.064);
    shin.add(knee);
    const sMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.23, 8, 12), camoMat);
    sMesh.position.y = -0.18;
    sMesh.castShadow = true;
    shin.add(sMesh);
    const boot = new THREE.Group();
    boot.position.set(0, -0.36, 0);
    shin.add(boot);
    const bShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.11, 12), blackGearMat);
    bShaft.position.y = -0.015;
    boot.add(bShaft);
    const bMesh = new THREE.Mesh(bootGeo, blackGearMat);
    bMesh.castShadow = true;
    boot.add(bMesh);
    return { thigh, shin, boot };
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  const shadow = createContactShadow(texPack, 1.05, 1.05, 0.58);
  shadow.position.y = 0.015;
  root.add(shadow);

  const heldWeapons: Record<WeaponId, THREE.Group> = {
    fists: new THREE.Group(),
    pistol: pistolPlaceholder,
    rifle: ak,
    rpg: rpgPlaceholder,
  };

  return {
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    leftUpperArm: leftArm.upper,
    leftForearm: leftArm.fore,
    leftHand: leftArm.hand,
    rightUpperArm: rightArm.upper,
    rightForearm: rightArm.fore,
    rightHand: rightArm.hand,
    weaponMount,
    leftThigh: leftLeg.thigh,
    leftShin: leftLeg.shin,
    leftBoot: leftLeg.boot,
    rightThigh: rightLeg.thigh,
    rightShin: rightLeg.shin,
    rightBoot: rightLeg.boot,
    heldWeapons,
    dispose: () => {
      camo.map.dispose();
      camo.bump.dispose();
    },
  };
}

/** Build Hostile Twin-Engine Stealth Fighter Jet (Image 2: slate-gunmetal, canted twin tails, amber canopy, crimson stripes) */
export function buildEnemyFighterJet(texPack: ProceduralTexturePack): { group: THREE.Group; afterburner: THREE.Mesh } {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x6f7680,
    map: texPack.militaryEnemyMap,
    bumpMap: texPack.armorBump,
    bumpScale: 0.02,
    roughness: 0.42,
    metalness: 0.62,
  });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x25282e, roughness: 0.36, metalness: 0.8 });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xb92222, roughness: 0.48, metalness: 0.28 });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x6b5220,
    roughness: 0.08,
    metalness: 0.55,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.84,
  });

  // Sculpted wide stealth fuselage spine + pointed nose cone
  const fuse = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.12, 12.2), hullMat);
  fuse.position.set(0, 1.95, 0.2);
  fuse.castShadow = true;
  group.add(fuse);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.18, 4.4, 6), hullMat);
  nose.rotation.x = -Math.PI / 2;
  nose.scale.set(1.05, 1.0, 0.52);
  nose.position.set(0, 1.92, -8.0);
  nose.castShadow = true;
  group.add(nose);

  // Sharp angular side engine intake ducts
  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.88, 6.4), hullMat);
    intake.position.set(side * 1.55, 1.72, -1.35);
    group.add(intake);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.72, 0.24), darkMetal);
    lip.position.set(side * 1.55, 1.72, -4.55);
    group.add(lip);
    // Crimson chevron badge on intake side
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.72), crimsonMat);
    badge.position.set(side * 2.17, 1.84, -2.5);
    group.add(badge);
  }

  // Amber-gold tinted bubble canopy + visible ejection seat headrest & HUD glass
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.88, 0.56), darkMetal);
  seat.position.set(0, 2.55, -3.95);
  group.add(seat);
  const hudGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.28, 0.04),
    new THREE.MeshBasicMaterial({ color: 0x38ff8c, transparent: true, opacity: 0.55 }),
  );
  hudGlass.position.set(0, 2.75, -4.7);
  group.add(hudGlass);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.05, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), canopyMat);
  canopy.scale.set(0.84, 0.92, 2.45);
  canopy.position.set(0, 2.38, -4.05);
  group.add(canopy);

  // Swept main wings with bold CRIMSON wingtip identification stripes + pylons & missiles (Image 2!)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(1.2, -1.8);
  wingShape.lineTo(7.4, 2.4);
  wingShape.lineTo(7.4, 3.6);
  wingShape.lineTo(1.2, 4.4);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.22, bevelEnabled: false });
  wingGeo.rotateX(Math.PI / 2);

  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, hullMat);
    wing.scale.x = side;
    wing.position.set(0, 1.98, -0.8);
    wing.castShadow = true;
    group.add(wing);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.26, 2.35), crimsonMat);
    stripe.position.set(side * 5.2, 1.88, 1.35);
    group.add(stripe);

    // Horizontal stabilizer
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.1), hullMat);
    hStab.position.set(side * 3.1, 1.86, 5.2);
    hStab.rotation.y = side * -0.25;
    group.add(hStab);

    // Under-wing missile pylons + air-to-air missiles + rocket pod
    for (const px of [3.5, 5.5, 7.2]) {
      const mBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.6, 8), darkMetal);
      mBody.rotation.x = Math.PI / 2;
      mBody.position.set(side * px, 1.56, 1.15);
      group.add(mBody);
      const mTip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.45, 8), crimsonMat);
      mTip.rotation.x = -Math.PI / 2;
      mTip.position.set(side * px, 1.56, -0.35);
      group.add(mTip);
    }

    // Wingtip strobe nav lights
    const strobe = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 8),
      new THREE.MeshStandardMaterial({
        color: 0xff2222,
        emissive: side < 0 ? 0xff2828 : 0x28ff80,
        emissiveIntensity: 3.0,
        toneMapped: false,
      }),
    );
    strobe.position.set(side * 7.45, 1.92, 2.2);
    group.add(strobe);

    // Canted TWIN stealth vertical tail stabilizers (Image 2 signature!)
    const tailPivot = new THREE.Group();
    tailPivot.position.set(side * 1.65, 2.42, 4.4);
    tailPivot.rotation.z = side * -0.36;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.0, 2.75), hullMat);
    fin.position.set(0, 1.45, 0);
    fin.castShadow = true;
    tailPivot.add(fin);
    const finCap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 2.45), crimsonMat);
    finCap.position.set(0, 2.95, 0.1);
    tailPivot.add(finCap);
    const finChevron = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 0.72), crimsonMat);
    finChevron.position.set(0, 1.45, 0.2);
    tailPivot.add(finChevron);
    group.add(tailPivot);
  }

  // Twin rear afterburner exhaust nozzles + unified glowing afterburner cone
  const burnerGroup = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 4.8, 12),
    new THREE.MeshStandardMaterial({
      color: 0xffae42,
      emissive: 0xff7014,
      emissiveIntensity: 3.4,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  burnerGroup.rotation.x = Math.PI / 2;
  burnerGroup.position.set(0, 1.85, 9.2);
  burnerGroup.visible = false;
  group.add(burnerGroup);

  for (const side of [-1, 1]) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 1.6, 14), darkMetal);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(side * 0.78, 1.86, 6.45);
    group.add(nozzle);
    const innerGlow = new THREE.Mesh(
      new THREE.CircleGeometry(0.48, 12),
      new THREE.MeshStandardMaterial({
        color: 0x331400,
        emissive: 0xff7824,
        emissiveIntensity: 2.2,
        toneMapped: false,
      }),
    );
    innerGlow.position.set(side * 0.78, 1.86, 7.26);
    group.add(innerGlow);
  }

  // Tricycle landing gear struts grounded at y = 0
  for (const [gx, gz, r] of [[0, -5.1, 0.36], [-2.1, 1.4, 0.44], [2.1, 1.4, 0.44]]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.55, 8), darkMetal);
    strut.position.set(gx, 0.96, gz);
    group.add(strut);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.28, 12), darkMetal);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(gx, r, gz);
    group.add(wheel);
  }

  group.add(createContactShadow(texPack, 13.0, 15.0, 0.56));
  return { group, afterburner: burnerGroup };
}

/** Build Hostile Enemy Main Battle Tank Rig (Image 3: olive-charcoal hull, rounded cast turret, ERA bricks, crimson bands, dual rear fuel drums) */
export function buildEnemyTankRig(texPack: ProceduralTexturePack): VehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const hullTex = createEnemyArmorTex(512, false);
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: hullTex,
    bumpMap: texPack.armorBump,
    bumpScale: 0.035,
    roughness: 0.74,
    metalness: 0.46,
  });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x26292a, roughness: 0.52, metalness: 0.72 });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xa62020, roughness: 0.62, metalness: 0.22 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.92, metalness: 0.08 });

  // Low-profile sloped olive-charcoal T-72/T-90 style hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.96, 6.9), armorMat);
  hull.position.set(0, 0.96, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  bodyGroup.add(hull);
  const glacis = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.36, 1.85), armorMat);
  glacis.position.set(0, 1.06, -3.15);
  glacis.rotation.x = 0.42;
  bodyGroup.add(glacis);

  // Heavy ERA bricks across front glacis & side skirts (Image 3!)
  for (let i = -3; i <= 3; i++) {
    const era = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.36), armorMat);
    era.position.set(i * 0.45, 1.24, -3.28);
    era.rotation.x = 0.42;
    bodyGroup.add(era);
  }
  for (const side of [-1, 1]) {
    for (let s = 0; s < 6; s++) {
      const skirtEra = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.96), armorMat);
      skirtEra.position.set(side * 2.04, 1.04, -2.6 + s * 1.04);
      skirtEra.castShadow = true;
      bodyGroup.add(skirtEra);
    }
  }

  // Dual iconic external REAR cylindrical FUEL DRUMS (Image 3!)
  for (const dx of [-0.78, 0.78]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.18, 16), armorMat);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(dx, 1.38, 3.68);
    drum.castShadow = true;
    bodyGroup.add(drum);
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.375, 0.375, 0.12, 16), darkSteel);
    strap.rotation.z = Math.PI / 2;
    strap.position.set(dx, 1.38, 3.68);
    bodyGroup.add(strap);
  }

  // Independent left & right scrolling cleated steel track bands + 6 road wheels each
  const makeTrackTex = () => {
    const t = texPack.tankTrackMap.clone();
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 5);
    t.needsUpdate = true;
    return t;
  };
  const trackLeftTex = makeTrackTex();
  const trackRightTex = makeTrackTex();
  const wheels: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const sx = side * 1.66;
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.86, 6.95),
      new THREE.MeshStandardMaterial({
        color: 0x8f877b,
        map: side < 0 ? trackLeftTex : trackRightTex,
        roughness: 0.76,
        metalness: 0.48,
      }),
    );
    band.position.set(sx, 0.44, 0);
    band.castShadow = true;
    bodyGroup.add(band);
    for (let w = 0; w < 6; w++) {
      const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.78, 14), rubberMat);
      rw.rotation.z = Math.PI / 2;
      rw.position.set(sx, 0.39, -2.45 + w * 0.98);
      bodyGroup.add(rw);
      wheels.push(rw);
    }
  }

  // Rounded cast-steel ERA-clad turret with BOLD CRIMSON identification bands (Image 3!)
  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, 0, -0.05);
  bodyGroup.add(turretPivot);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.62, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), armorMat);
  dome.scale.set(1.02, 0.56, 1.12);
  dome.position.set(0, 1.44, 0);
  dome.castShadow = true;
  turretPivot.add(dome);

  // Angled turret cheek ERA wedges with crimson ID stripes
  for (let a = -3; a <= 3; a++) {
    const ang = a * 0.34;
    const tx = Math.sin(ang) * 1.56;
    const tz = -Math.cos(ang) * 1.68;
    const wedge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.36), Math.abs(a) <= 2 ? crimsonMat : armorMat);
    wedge.position.set(tx, 1.78, tz);
    wedge.rotation.set(0.32, -ang, 0);
    turretPivot.add(wedge);
  }
  // Crimson side turret stripes
  for (const side of [-1, 1]) {
    const sideBand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 1.55), crimsonMat);
    sideBand.position.set(side * 1.62, 1.76, 0.15);
    turretPivot.add(sideBand);
  }
  // Commander cupola + roof AA machine gun
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.24, 12), darkSteel);
  cupola.position.set(0.55, 2.34, 0.2);
  turretPivot.add(cupola);
  const aaMg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 1.25, 6), darkSteel);
  aaMg.rotation.x = Math.PI / 2;
  aaMg.position.set(0.55, 2.66, -0.45);
  turretPivot.add(aaMg);

  // Elevating 125mm smoothbore cannon with CRIMSON barrel band!
  const cannonPivot = new THREE.Group();
  cannonPivot.position.set(0, 1.82, -1.65);
  turretPivot.add(cannonPivot);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.125, 5.4, 12), darkSteel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0, -2.55);
  barrel.castShadow = true;
  cannonPivot.add(barrel);
  const fume = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.95, 12), armorMat);
  fume.rotation.x = Math.PI / 2;
  fume.position.set(0, 0, -2.1);
  cannonPivot.add(fume);
  const barrelBand = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.56, 12), crimsonMat);
  barrelBand.rotation.x = Math.PI / 2;
  barrelBand.position.set(0, 0, -3.45);
  cannonPivot.add(barrelBand);

  const headMat = new THREE.MeshStandardMaterial({ color: 0x222018, emissive: 0xffe4b2, emissiveIntensity: 2.1, toneMapped: false });
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0x2a0808, emissive: 0xff2828, emissiveIntensity: 1.0, toneMapped: false });
  const revMat = new THREE.MeshStandardMaterial({ color: 0x282828, emissive: 0xf6f7fb, emissiveIntensity: 0, toneMapped: false });
  bodyGroup.add(createContactShadow(texPack, 5.4, 9.6, 0.62));

  const dummyFL = new THREE.Group();
  const dummyFR = new THREE.Group();
  root.add(dummyFL, dummyFR);

  return {
    group: root,
    bodyGroup,
    frontLeftPivot: dummyFL,
    frontRightPivot: dummyFR,
    wheels,
    headlightMats: [headMat],
    headlightCones: [],
    brakeLightMats: [brakeMat],
    reverseLightMats: [revMat],
    markerLightMats: [],
    wheelRadius: 0.39,
    wheelPositions: {
      fl: { lx: -1.66, lz: -2.45 },
      fr: { lx: 1.66, lz: -2.45 },
      rl: { lx: -1.66, lz: 2.45 },
      rr: { lx: 1.66, lz: 2.45 },
    },
    trackTextures: [trackLeftTex, trackRightTex],
    trackLeftTex,
    trackRightTex,
    turretPivot,
    cannonPivot,
    isTracked: true,
    trackWidth: 0.72,
  };
}

/** Build Hostile Enemy 6x6 Armored Patrol Vehicle Rig (Image 4: gunmetal angular 6x6, crimson diagonal stripes, V-ram bumper, twin autocannon) */
export function buildEnemy6x6Rig(texPack: ProceduralTexturePack): VehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const bodyTex = createEnemyArmorTex(512, true);
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: bodyTex,
    bumpMap: texPack.armorBump,
    bumpScale: 0.025,
    roughness: 0.7,
    metalness: 0.42,
  });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x202325, roughness: 0.55, metalness: 0.68 });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xa62020, roughness: 0.64, metalness: 0.22 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.94, metalness: 0.05 });

  // Angular armored 6x6 hull + sloped hood + cabin
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.98, 6.45), hullMat);
  lowerHull.position.set(0, 1.18, 0);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  bodyGroup.add(lowerHull);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.12, 4.35), hullMat);
  cabin.position.set(0, 2.15, 0.85);
  cabin.castShadow = true;
  bodyGroup.add(cabin);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.62, 1.95), hullMat);
  hood.position.set(0, 1.72, -2.18);
  hood.rotation.x = 0.14;
  hood.castShadow = true;
  bodyGroup.add(hood);

  // Crimson center hood stripe (Image 4!)
  const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 1.96), crimsonMat);
  hoodStripe.position.set(0, 2.04, -2.18);
  hoodStripe.rotation.x = 0.14;
  bodyGroup.add(hoodStripe);

  // Wedged V-shaped front ram bumper (Image 4 signature!)
  const vLeft = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.58, 0.36), darkMetal);
  vLeft.position.set(-0.62, 0.88, -3.45);
  vLeft.rotation.y = 0.28;
  bodyGroup.add(vLeft);
  const vRight = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.58, 0.36), darkMetal);
  vRight.position.set(0.62, 0.88, -3.45);
  vRight.rotation.y = -0.28;
  bodyGroup.add(vRight);

  // Armored windshield louvers
  for (const wx of [-0.58, 0.58]) {
    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.52, 0.08),
      new THREE.MeshPhysicalMaterial({ color: 0x16222c, roughness: 0.1, metalness: 0.5, clearcoat: 1 }),
    );
    pane.position.set(wx, 2.24, -1.32);
    pane.rotation.x = 0.28;
    bodyGroup.add(pane);
    for (let l = -1; l <= 1; l++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.055, 0.12), darkMetal);
      slat.position.set(wx, 2.24 + l * 0.16, -1.36 - l * 0.04);
      slat.rotation.x = 0.28;
      bodyGroup.add(slat);
    }
  }

  // Twin side vertical exhaust stacks + twin rear spare tires (beadlock outward!)
  for (const side of [-1, 1]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 2.1, 8), darkMetal);
    stack.position.set(side * 1.32, 2.02, 2.95);
    bodyGroup.add(stack);

    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.32, 16), tireMat);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(side * 0.62, 1.92, 3.36);
    bodyGroup.add(spare);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.36, 12), darkMetal);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(side * 0.62, 1.92, 3.38);
    bodyGroup.add(rim);
  }

  // 6 heavy off-road tires grounded strictly at y = 0 (r = 0.56m)
  const wheels: THREE.Object3D[] = [];
  const flPivot = new THREE.Group();
  flPivot.position.set(-1.32, 0.56, -2.18);
  const frPivot = new THREE.Group();
  frPivot.position.set(1.32, 0.56, -2.18);
  root.add(flPivot, frPivot);

  const makeWheel = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.42, 18), tireMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, y, z);
    w.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.45, 10), darkMetal);
    rim.rotation.z = Math.PI / 2;
    w.add(rim);
    parent.add(w);
    wheels.push(w);
  };
  makeWheel(flPivot, 0, 0, 0);
  makeWheel(frPivot, 0, 0, 0);
  for (const rz of [0.85, 2.25]) {
    makeWheel(root, -1.32, 0.56, rz);
    makeWheel(root, 1.32, 0.56, rz);
  }

  // Roof-mounted twin-barrel remote autocannon turret (Image 4!)
  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, 2.74, 0.25);
  bodyGroup.add(turretPivot);
  const tRing = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.22, 14), darkMetal);
  turretPivot.add(tRing);
  const tBody = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.48, 0.96), hullMat);
  tBody.position.y = 0.34;
  turretPivot.add(tBody);
  const cannonPivot = new THREE.Group();
  cannonPivot.position.set(0, 0.38, -0.4);
  turretPivot.add(cannonPivot);
  for (const bx of [-0.22, 0.22]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.056, 1.85, 8), darkMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(bx, 0, -0.9);
    cannonPivot.add(barrel);
  }

  const headMat = new THREE.MeshStandardMaterial({ color: 0x222018, emissive: 0xffe4b2, emissiveIntensity: 2.2, toneMapped: false });
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0x2a0808, emissive: 0xff2828, emissiveIntensity: 1.0, toneMapped: false });
  const revMat = new THREE.MeshStandardMaterial({ color: 0x282828, emissive: 0xf6f7fb, emissiveIntensity: 0, toneMapped: false });
  for (const sx of [-0.95, 0.95]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), headMat);
    hl.position.set(sx, 1.38, -3.25);
    bodyGroup.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), brakeMat);
    tl.position.set(sx, 1.38, 3.25);
    bodyGroup.add(tl);
  }

  bodyGroup.add(createContactShadow(texPack, 4.4, 8.6, 0.6));
  return {
    group: root,
    bodyGroup,
    frontLeftPivot: flPivot,
    frontRightPivot: frPivot,
    wheels,
    headlightMats: [headMat],
    headlightCones: [],
    brakeLightMats: [brakeMat],
    reverseLightMats: [revMat],
    markerLightMats: [],
    wheelRadius: 0.56,
    wheelPositions: {
      fl: { lx: -1.32, lz: -2.18 },
      fr: { lx: 1.32, lz: -2.18 },
      rl: { lx: -1.32, lz: 1.55 },
      rr: { lx: 1.32, lz: 1.55 },
    },
    turretPivot,
    cannonPivot,
    isTracked: false,
    trackWidth: 0.44,
  };
}
