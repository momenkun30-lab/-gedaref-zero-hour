import * as THREE from 'three';
import { ProceduralTexturePack } from './textures';
import { createArabicSignboard, createContactShadow } from './models';
import { Faction } from './worldLayout';
import { DestructionSystem } from './destructible';

/**
 * Interactive Fire-Support Assets (Images 5–7) & Destructible Sudanese School ("المدرسة"):
 * - Image 5: Mobile Tactical Rocket Launcher / MLRS Truck (desert-tan 6x6, 20-tube 4x5 pod, hydraulic stabilizers, fire-control console)
 * - Image 6: Compact Field Artillery 105mm Howitzer (split trail spades, curved gun shield, slotted muzzle brake, optical sight)
 * - Image 7: Tactical Armed Recon/Strike Quad-Rotor Drone UAV (gimbal camera, dual micro-missiles)
 * - School ("المدرسة"): courtyard wall, gate, flagpole, classrooms with desks/chalkboards/windows, progressive rebar destruction!
 */

export interface MlrsRig {
  group: THREE.Group;
  podYawPivot: THREE.Group;
  podPitchPivot: THREE.Group;
  muzzleLocals: THREE.Vector3[];
}

export interface HowitzerRig {
  group: THREE.Group;
  yawPivot: THREE.Group;
  pitchPivot: THREE.Group;
  barrelRecoilGroup: THREE.Group;
  muzzleLocal: THREE.Vector3;
}

export interface DroneRig {
  group: THREE.Group;
  rotors: THREE.Group[];
  rotorBlurDiscs: THREE.Mesh[];
  gimbalPivot: THREE.Group;
  missileMeshes: THREE.Mesh[];
  navLedMats: THREE.MeshStandardMaterial[];
  laserDot: THREE.Mesh;
}

/** Build Mobile Tactical Rocket Launcher / MLRS 6x6 Truck (Image 5!) */
export function buildMlrsTruck(texPack: ProceduralTexturePack, faction: Faction): MlrsRig {
  const group = new THREE.Group();
  const isEnemy = faction === 'enemy';
  const tanMat = new THREE.MeshStandardMaterial({
    color: isEnemy ? 0x5c6057 : 0xcfb994,
    map: isEnemy ? texPack.militaryEnemyMap : texPack.militaryDesertMap,
    bumpMap: texPack.armorBump,
    bumpScale: 0.02,
    roughness: 0.72,
    metalness: 0.25,
  });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x26292c, roughness: 0.56, metalness: 0.65 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.94, metalness: 0.05 });

  // Heavy 6x6 truck chassis & armored louvered cab
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.52, 8.2), darkMetal);
  chassis.position.set(0, 0.92, 0);
  chassis.castShadow = true;
  group.add(chassis);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.48, 1.85, 2.55), tanMat);
  cab.position.set(0, 2.08, -2.55);
  cab.castShadow = true;
  cab.receiveShadow = true;
  group.add(cab);

  for (const wx of [-0.6, 0.6]) {
    const win = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.62, 0.08),
      new THREE.MeshPhysicalMaterial({ color: 0x1a2832, roughness: 0.1, metalness: 0.5, clearcoat: 1 }),
    );
    win.position.set(wx, 2.38, -3.84);
    group.add(win);
  }
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.68, 0.12), darkMetal);
  grille.position.set(0, 1.56, -3.85);
  group.add(grille);

  // Rear flatbed deck + 6 heavy tires grounded at y = 0 (r = 0.58m)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.24, 5.2), tanMat);
  deck.position.set(0, 1.28, 1.38);
  deck.castShadow = true;
  group.add(deck);
  for (const z of [-2.45, 1.45, 2.85]) {
    for (const side of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.44, 16), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 1.28, 0.58, z);
      wheel.castShadow = true;
      group.add(wheel);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.47, 10), tanMat);
      rim.rotation.z = Math.PI / 2;
      wheel.add(rim);
    }
  }

  // Deployed REAR HYDRAULIC STABILIZERS anchored firmly to ground (Image 5!)
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.32, 8), darkMetal);
    leg.position.set(side * 1.15, 0.66, 3.85);
    group.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), darkMetal);
    foot.position.set(side * 1.15, 0.04, 3.85);
    group.add(foot);
  }

  // Spare tire + glowing SIDE FIRE-CONTROL CONSOLE (Image 5 close-up!)
  const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.34, 14), tireMat);
  spare.rotation.x = Math.PI / 2;
  spare.position.set(0, 1.85, -1.05);
  group.add(spare);
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, 0.92), darkMetal);
  consoleBox.position.set(-1.32, 1.72, -0.35);
  group.add(consoleBox);
  const consoleScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.46),
    new THREE.MeshStandardMaterial({
      color: 0x052822,
      emissive: 0x24d4a8,
      emissiveIntensity: 1.8,
      toneMapped: false,
    }),
  );
  consoleScreen.rotation.y = -Math.PI / 2;
  consoleScreen.position.set(-1.49, 1.82, -0.35);
  group.add(consoleScreen);

  // Turntable yaw pivot + elevating 20-TUBE (4×5) ROCKET POD (Image 5!)
  const podYawPivot = new THREE.Group();
  podYawPivot.position.set(0, 1.42, 1.65);
  group.add(podYawPivot);

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.02, 0.55, 14), tanMat);
  pedestal.position.y = 0.25;
  podYawPivot.add(pedestal);

  const podPitchPivot = new THREE.Group();
  podPitchPivot.position.set(0, 0.72, 0);
  podPitchPivot.rotation.x = 0.46; // heroic firing elevation!
  podYawPivot.add(podPitchPivot);

  const podFrame = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.38, 3.85), tanMat);
  podFrame.position.set(0, 0.58, -0.2);
  podFrame.castShadow = true;
  podPitchPivot.add(podFrame);

  // 20-tube 4×5 matrix with exposed metallic rocket tips!
  const muzzleLocals: THREE.Vector3[] = [];
  const tipMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.35, metalness: 0.85 });
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 5; col++) {
      const tx = -0.76 + col * 0.38;
      const ty = 0.08 + row * 0.33;
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.98, 10), darkMetal);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(tx, ty, -0.22);
      podPitchPivot.add(tube);
      const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.26, 8), tipMat);
      warhead.rotation.x = -Math.PI / 2;
      warhead.position.set(tx, ty, -2.24);
      podPitchPivot.add(warhead);
      muzzleLocals.push(new THREE.Vector3(tx, ty, -2.42));
    }
  }

  group.add(createContactShadow(texPack, 4.6, 10.6, 0.6));
  return { group, podYawPivot, podPitchPivot, muzzleLocals };
}

/** Build Compact Field Artillery 105mm Howitzer (Image 6!) */
export function buildHowitzerCannon(texPack: ProceduralTexturePack, faction: Faction): HowitzerRig {
  const group = new THREE.Group();
  const isEnemy = faction === 'enemy';
  const oliveMat = new THREE.MeshStandardMaterial({
    color: isEnemy ? 0x4c5244 : 0x7d7b5c,
    map: isEnemy ? texPack.militaryEnemyMap : texPack.militaryDesertMap,
    roughness: 0.78,
    metalness: 0.28,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x383c38, roughness: 0.5, metalness: 0.74 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.94, metalness: 0.05 });

  const yawPivot = new THREE.Group();
  group.add(yawPivot);

  // Heavy wheeled carriage axle grounded at y = 0 (r = 0.54m)
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.52, 10), metalMat);
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0, 0.54, 0);
  yawPivot.add(axle);
  for (const side of [-1, 1]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.28, 18), tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 1.24, 0.54, 0);
    wheel.castShadow = true;
    yawPivot.add(wheel);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.31, 12), oliveMat);
    rim.rotation.z = Math.PI / 2;
    wheel.add(rim);

    // Split trail legs + anchor spades biting cleanly into ground (Image 6!)
    const trail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 3.15), oliveMat);
    trail.position.set(side * 0.74, 0.34, 1.55);
    trail.rotation.set(-0.14, side * 0.34, 0);
    trail.castShadow = true;
    yawPivot.add(trail);
    const spade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.14), metalMat);
    spade.position.set(side * 1.26, 0.16, 3.05);
    spade.rotation.x = 0.28;
    yawPivot.add(spade);
  }

  // Curved armored gun shield + optical sight box
  const shield = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.18, 0.12), oliveMat);
  shield.position.set(0, 1.12, -0.35);
  shield.rotation.x = -0.18;
  shield.castShadow = true;
  yawPivot.add(shield);
  const sightBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.28), metalMat);
  sightBox.position.set(-0.62, 1.48, 0.15);
  yawPivot.add(sightBox);

  // Elevating cradle + recoiling 105mm barrel w/ slotted muzzle brake & recuperator
  const pitchPivot = new THREE.Group();
  pitchPivot.position.set(0, 1.05, 0);
  pitchPivot.rotation.x = 0.42;
  yawPivot.add(pitchPivot);

  const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 1.55), oliveMat);
  cradle.position.set(0, 0, -0.1);
  pitchPivot.add(cradle);

  const barrelRecoilGroup = new THREE.Group();
  pitchPivot.add(barrelRecoilGroup);

  const breech = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.62), metalMat);
  breech.position.set(0, 0.1, 0.72);
  barrelRecoilGroup.add(breech);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.135, 3.85, 14), oliveMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.1, -1.65);
  barrel.castShadow = true;
  barrelRecoilGroup.add(barrel);
  const recuperator = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 2.25, 10), metalMat);
  recuperator.rotation.x = Math.PI / 2;
  recuperator.position.set(0, -0.14, -1.05);
  barrelRecoilGroup.add(recuperator);
  // Slotted muzzle brake (Image 6 close-up!)
  const brake = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.56), metalMat);
  brake.position.set(0, 0.1, -3.72);
  barrelRecoilGroup.add(brake);

  // Side wooden ammo crate with gleaming brass 105mm shells
  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.42, 0.62),
    new THREE.MeshStandardMaterial({ map: texPack.woodCrateMap, roughness: 0.88 }),
  );
  crate.position.set(1.65, 0.21, -0.65);
  crate.castShadow = true;
  group.add(crate);
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a84c, roughness: 0.28, metalness: 0.86 });
  for (let i = -1; i <= 1; i++) {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 8), brassMat);
    shell.rotation.z = Math.PI / 2;
    shell.position.set(1.65, 0.46, -0.65 + i * 0.14);
    group.add(shell);
  }

  group.add(createContactShadow(texPack, 4.2, 5.2, 0.58));
  return { group, yawPivot, pitchPivot, barrelRecoilGroup, muzzleLocal: new THREE.Vector3(0, 0.1, -4.05) };
}

/** Synthesize crisp 10m x 10m concrete helipad marking texture with yellow/white tactical "H" and outer circle ring */
function createHelipadTex(size = 512): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  // Poured weathered concrete base
  ctx.fillStyle = '#6f6c66';
  ctx.fillRect(0, 0, size, size);
  let seed = 3191;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 650; i++) {
    const shade = 92 + Math.floor(rand() * 38);
    ctx.fillStyle = `rgba(${shade},${shade - 2},${shade - 6},0.22)`;
    ctx.fillRect(rand() * size, rand() * size, 8 + rand() * 34, 8 + rand() * 34);
  }
  // Expansion joint grid
  ctx.strokeStyle = 'rgba(32,30,28,0.45)';
  ctx.lineWidth = 3;
  for (const p of [128, 256, 384]) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  // Outer safety dashed perimeter square
  ctx.strokeStyle = '#e5b82e';
  ctx.lineWidth = 10;
  ctx.setLineDash([28, 16]);
  ctx.strokeRect(22, 22, size - 44, size - 44);
  ctx.setLineDash([]);
  // White tactical landing circle
  ctx.strokeStyle = '#f2f0ea';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.5, size * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  // Yellow inner dashed ring
  ctx.strokeStyle = '#e5b82e';
  ctx.lineWidth = 6;
  ctx.setLineDash([20, 14]);
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.5, size * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // Bold tactical "H" emblem
  ctx.fillStyle = '#f5f2ea';
  ctx.fillRect(size * 0.34, size * 0.30, 32, size * 0.40);
  ctx.fillRect(size * 0.66 - 32, size * 0.30, 32, size * 0.40);
  ctx.fillRect(size * 0.34, size * 0.465, size * 0.32, 34);
  // Subtle oil/tire weathering specks
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = 'rgba(28,26,22,0.12)';
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 3 + rand() * 14, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Build wide, unobstructed 10m x 10m concrete drone helipad with corner beacons, tripod, rugged case & Arabic sign */
export function buildDroneLaunchPad(texPack: ProceduralTexturePack, labelAr = 'المسيرة التكتيكية'): THREE.Group {
  const padGroup = new THREE.Group();
  const padTex = createHelipadTex(512);
  const padMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: padTex,
    bumpMap: texPack.concreteBump,
    bumpScale: 0.025,
    roughness: 0.88,
    metalness: 0.04,
  });
  const concreteEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x5c5852,
    map: texPack.concreteMap,
    roughness: 0.92,
  });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x22262a, roughness: 0.48, metalness: 0.72 });
  const caseOlive = new THREE.MeshStandardMaterial({ color: 0x4b513e, roughness: 0.74, metalness: 0.14 });

  // Raised 10m x 10m beveled concrete landing platform (flush on ground y=0, top y=0.18m)
  const base = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.16, 10.6), concreteEdgeMat);
  base.position.set(0, 0.08, 0);
  base.receiveShadow = true;
  padGroup.add(base);

  const top = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.04, 10.0), padMat);
  top.position.set(0, 0.18, 0);
  top.receiveShadow = true;
  padGroup.add(top);

  // Subtle corner ramps so ground feels unified
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x221a08,
    emissive: 0xffb838,
    emissiveIntensity: 2.6,
    toneMapped: false,
  });
  for (const [bx, bz] of [[-4.75, -4.75], [4.75, -4.75], [-4.75, 4.75], [4.75, 4.75]]) {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.22, 10), darkMetal);
    housing.position.set(bx, 0.3, bz);
    padGroup.add(housing);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), beaconMat);
    bulb.position.set(bx, 0.44, bz);
    padGroup.add(bulb);
  }

  // Ground operator telemetry tripod + directional antenna tucked safely at pad corner (clear overhead airspace!)
  const tripodX = -4.2;
  const tripodZ = -3.8;
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 1.45, 6), darkMetal);
    leg.position.set(tripodX + Math.cos(ang) * 0.28, 0.85, tripodZ + Math.sin(ang) * 0.28);
    leg.rotation.z = Math.cos(ang) * 0.24;
    leg.rotation.x = -Math.sin(ang) * 0.24;
    padGroup.add(leg);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 10), darkMetal);
  hub.position.set(tripodX, 1.56, tripodZ);
  padGroup.add(hub);
  const dish = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.08), new THREE.MeshStandardMaterial({ color: 0xc2b398, roughness: 0.6 }));
  dish.position.set(tripodX, 1.82, tripodZ);
  dish.rotation.x = -0.25;
  padGroup.add(dish);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.95, 6), darkMetal);
  mast.position.set(tripodX + 0.18, 2.02, tripodZ);
  padGroup.add(mast);

  // Rugged ground control Pelican case + open tablet glow beside tripod
  const pelican = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.38, 0.62), caseOlive);
  pelican.position.set(-3.1, 0.39, -4.1);
  pelican.castShadow = true;
  padGroup.add(pelican);
  const screenGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.36),
    new THREE.MeshStandardMaterial({
      color: 0x052822,
      emissive: 0x22d3aa,
      emissiveIntensity: 1.9,
      toneMapped: false,
    }),
  );
  screenGlow.position.set(-3.1, 0.72, -4.34);
  screenGlow.rotation.x = -0.35;
  padGroup.add(screenGlow);

  // Clean RTL Arabic signboard mounted on dual grounded steel support posts (never blocks drone takeoff!)
  const postMat = new THREE.MeshStandardMaterial({ color: 0x383e42, roughness: 0.55, metalness: 0.72 });
  for (const px of [1.25, 3.55]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.05, 8), postMat);
    post.position.set(px, 1.08, -4.7);
    post.castShadow = true;
    padGroup.add(post);
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.08, 8), postMat);
    flange.position.set(px, 0.2, -4.7);
    padGroup.add(flange);
  }
  const sign = createArabicSignboard(labelAr, texPack, {
    width: 3.6,
    height: 0.88,
    accent: '#22d3ee',
    doubleSided: true,
    emissiveIntensity: 1.65,
  });
  sign.position.set(2.4, 2.15, -4.7);
  padGroup.add(sign);

  return padGroup;
}

/** Build Realistic Sculpted Tactical Armed Recon / Strike Quad-Rotor Drone UAV (matches attached UAV reference sheet!) */
export function buildTacticalDrone(texPack: ProceduralTexturePack): DroneRig {
  const group = new THREE.Group();
  const sandMat = new THREE.MeshStandardMaterial({
    color: 0xc8b590,
    bumpMap: texPack.armorBump,
    bumpScale: 0.01,
    roughness: 0.56,
    metalness: 0.16,
  });
  const sandDarkMat = new THREE.MeshStandardMaterial({
    color: 0x8e7e62,
    roughness: 0.68,
    metalness: 0.18,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x1e2124,
    roughness: 0.42,
    metalness: 0.58,
  });
  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0x8e959c,
    roughness: 0.28,
    metalness: 0.86,
  });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x141618, roughness: 0.94, metalness: 0.04 });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xb92222, roughness: 0.48, metalness: 0.24 });
  const lensGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c1824,
    roughness: 0.04,
    metalness: 0.88,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  // 1. Contoured beveled stealth fuselage (ExtrudeGeometry — NO boxy bricks!)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, -0.58);
  hullShape.lineTo(0.24, -0.44);
  hullShape.lineTo(0.36, -0.14);
  hullShape.lineTo(0.33, 0.28);
  hullShape.lineTo(0.2, 0.54);
  hullShape.lineTo(0, 0.60);
  hullShape.lineTo(-0.2, 0.54);
  hullShape.lineTo(-0.33, 0.28);
  hullShape.lineTo(-0.36, -0.14);
  hullShape.lineTo(-0.24, -0.44);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 3,
  });
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.translate(0, 0.08, 0);
  const hullMesh = new THREE.Mesh(hullGeo, sandMat);
  hullMesh.castShadow = true;
  group.add(hullMesh);

  // Dark recessed belly electronics bay & side intake vents
  const bellyGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  bellyGeo.rotateX(Math.PI / 2);
  bellyGeo.scale(0.84, 1.0, 0.88);
  bellyGeo.translate(0, -0.09, 0.02);
  group.add(new THREE.Mesh(bellyGeo, carbonMat));

  // Front twin obstacle-avoidance optical sensor eyes
  for (const sx of [-0.14, 0.14]) {
    const sensorBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.06, 10), carbonMat);
    sensorBezel.rotation.x = Math.PI / 2;
    sensorBezel.position.set(sx, 0.01, -0.52);
    group.add(sensorBezel);
    const sensorLens = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), lensGlassMat);
    sensorLens.position.set(sx, 0.01, -0.55);
    group.add(sensorLens);
  }

  // Sculpted upper avionics cowl + battery latch seam
  const cowlGeo = new THREE.CylinderGeometry(0.18, 0.25, 0.08, 12);
  cowlGeo.scale(1.0, 1.0, 1.85);
  const cowl = new THREE.Mesh(cowlGeo, sandDarkMat);
  cowl.position.set(0, 0.16, 0.04);
  group.add(cowl);

  // Top dome GPS puck module (LatheGeometry!)
  const gpsPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.036, 0.0),
    new THREE.Vector2(0.038, 0.06),
    new THREE.Vector2(0.11, 0.085),
    new THREE.Vector2(0.115, 0.12),
    new THREE.Vector2(0.075, 0.15),
    new THREE.Vector2(0.0, 0.155),
  ];
  const gpsGeo = new THREE.LatheGeometry(gpsPts, 16);
  const gpsDome = new THREE.Mesh(gpsGeo, sandMat);
  gpsDome.position.set(0, 0.17, -0.14);
  group.add(gpsDome);

  // Curved carbon-fiber landing skids with rubber feet (flush bottom at y = -0.54 in local space!)
  for (const side of [-1, 1]) {
    const skidCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.44, -0.45, -0.52),
      new THREE.Vector3(side * 0.44, -0.52, -0.34),
      new THREE.Vector3(side * 0.44, -0.52, 0.34),
      new THREE.Vector3(side * 0.44, -0.45, 0.52),
    ]);
    const skidTube = new THREE.Mesh(new THREE.TubeGeometry(skidCurve, 14, 0.022, 8, false), carbonMat);
    skidTube.castShadow = true;
    group.add(skidTube);

    for (const fz of [-0.32, 0.32]) {
      // Rubber grip foot
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.045, 8), rubberMat);
      foot.position.set(side * 0.44, -0.53, fz);
      group.add(foot);
      // Angled carbon strut up to hull hinge
      const strutCurve = new THREE.LineCurve3(
        new THREE.Vector3(side * 0.44, -0.51, fz),
        new THREE.Vector3(side * 0.25, -0.1, fz * 0.85),
      );
      const strut = new THREE.Mesh(new THREE.TubeGeometry(strutCurve, 4, 0.02, 8, false), carbonMat);
      strut.castShadow = true;
      group.add(strut);
    }
  }

  // 4 angled tubular carbon-fiber arms, aluminum brushless motor bells, twin-blade props & motion-blur discs!
  const rotors: THREE.Group[] = [];
  const rotorBlurDiscs: THREE.Mesh[] = [];
  const navLedMats: THREE.MeshStandardMaterial[] = [];
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.36, metalness: 0.58 });
  const blurDiscMat = new THREE.MeshBasicMaterial({
    color: 0xd9e0e6,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const armSpecs: Array<[number, number, number]> = [
    [-0.78, -0.68, 0xff2c2c], // front-left RED port LED
    [0.78, -0.68, 0x22e568],  // front-right GREEN starboard LED
    [-0.78, 0.68, 0xff2c2c],  // rear-left RED
    [0.78, 0.68, 0x22e568],   // rear-right GREEN
  ];

  for (const [ax, az, ledColor] of armSpecs) {
    const startX = Math.sign(ax) * 0.26;
    const startZ = Math.sign(az) * 0.28;
    // Folding arm hinge collar
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.11, 10), aluminumMat);
    hinge.position.set(startX, 0.03, startZ);
    group.add(hinge);
    // Tubular tapered carbon arm
    const armCurve = new THREE.LineCurve3(
      new THREE.Vector3(startX, 0.03, startZ),
      new THREE.Vector3(ax, 0.11, az),
    );
    const armTube = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 4, 0.036, 10, false), carbonMat);
    armTube.castShadow = true;
    group.add(armTube);

    // Brushless aluminum motor bell housing + stator cooling fins
    const motorBase = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.06, 14), carbonMat);
    motorBase.position.set(ax, 0.11, az);
    group.add(motorBase);
    const motorBell = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.072, 0.095, 14), aluminumMat);
    motorBell.position.set(ax, 0.175, az);
    group.add(motorBell);
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.048, 10), carbonMat);
    spinner.position.set(ax, 0.24, az);
    group.add(spinner);

    // Blinking wingtip nav LED under each motor
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x161616,
      emissive: ledColor,
      emissiveIntensity: 2.6,
      toneMapped: false,
    });
    navLedMats.push(ledMat);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), ledMat);
    led.position.set(ax, 0.06, az);
    group.add(led);

    // Fast-spinning twin-blade carbon propeller + motion blur disc
    const rPivot = new THREE.Group();
    rPivot.position.set(ax, 0.225, az);
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.49, -0.022);
    bladeShape.quadraticCurveTo(-0.24, -0.056, 0, -0.024);
    bladeShape.quadraticCurveTo(0.24, -0.056, 0.49, -0.022);
    bladeShape.lineTo(0.49, 0.022);
    bladeShape.quadraticCurveTo(0.24, 0.056, 0, 0.024);
    bladeShape.quadraticCurveTo(-0.24, 0.056, -0.49, 0.022);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.008, bevelEnabled: false });
    bladeGeo.rotateX(Math.PI / 2);
    const prop = new THREE.Mesh(bladeGeo, bladeMat);
    rPivot.add(prop);
    group.add(rPivot);
    rotors.push(rPivot);

    const blurDisc = new THREE.Mesh(new THREE.CircleGeometry(0.49, 20), blurDiscMat);
    blurDisc.rotation.x = -Math.PI / 2;
    blurDisc.position.set(ax, 0.226, az);
    blurDisc.visible = false;
    group.add(blurDisc);
    rotorBlurDiscs.push(blurDisc);
  }

  // 360° bottom optical/thermal sphere gimbal camera + dark coated glass lenses + red laser designator dot!
  const gimbalYoke = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.14, 10), carbonMat);
  gimbalYoke.position.set(0, -0.17, -0.26);
  group.add(gimbalYoke);

  const gimbalPivot = new THREE.Group();
  gimbalPivot.position.set(0, -0.28, -0.26);
  group.add(gimbalPivot);

  const gimbalSphere = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), sandMat);
  gimbalPivot.add(gimbalSphere);
  // Primary EO telephoto lens bezel
  const mainBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.06, 14), carbonMat);
  mainBezel.rotation.x = Math.PI / 2;
  mainBezel.position.set(0, 0.015, -0.125);
  gimbalPivot.add(mainBezel);
  const mainLens = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), lensGlassMat);
  mainLens.scale.set(1, 1, 0.45);
  mainLens.position.set(0, 0.015, -0.152);
  gimbalPivot.add(mainLens);
  // Secondary IR thermal sensor & laser rangefinder lens
  for (const [lx, ly, r] of [[-0.062, -0.062, 0.032], [0.062, -0.062, 0.032]]) {
    const sBez = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.15, 0.04, 10), carbonMat);
    sBez.rotation.x = Math.PI / 2;
    sBez.position.set(lx, ly, -0.12);
    gimbalPivot.add(sBez);
    const sLen = new THREE.Mesh(new THREE.SphereGeometry(r * 0.78, 8, 8), lensGlassMat);
    sLen.position.set(lx, ly, -0.138);
    gimbalPivot.add(sLen);
  }
  // Red laser designator emitter dot
  const laserDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.016, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff2b2b }),
  );
  laserDot.position.set(0.062, -0.062, -0.155);
  gimbalPivot.add(laserDot);

  // Dual finned under-wing micro-missiles with crimson tip bands (reference sheet close-up!)
  const missileMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    // Rack pylon
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.24), carbonMat);
    pylon.position.set(side * 0.34, -0.12, -0.02);
    group.add(pylon);
    // Missile cylindrical fuselage
    const mBody = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.56, 12), carbonMat);
    mBody.rotation.x = Math.PI / 2;
    mBody.position.set(side * 0.38, -0.22, -0.02);
    mBody.castShadow = true;
    // Rounded nose dome + crimson tip band
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), carbonMat);
    nose.scale.set(1, 1.4, 1);
    nose.position.y = -0.28;
    mBody.add(nose);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.051, 0.051, 0.065, 12), crimsonMat);
    band.position.y = -0.16;
    mBody.add(band);
    // Tail stabilizer fins (4 cruciform fins)
    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.12, 0.14), carbonMat);
      fin.position.set(0, 0.22, 0);
      fin.rotation.y = (f * Math.PI) / 2;
      mBody.add(fin);
    }
    group.add(mBody);
    missileMeshes.push(mBody);
  }

  group.scale.setScalar(1.55);
  return { group, rotors, rotorBlurDiscs, gimbalPivot, missileMeshes, navLedMats, laserDot };
}

/** Build a Destructible Sudanese Neighborhood School ("المدرسة") with courtyard, flagpole, classrooms, desks & chalkboards */
export function buildDestructibleSchool(
  worldGroup: THREE.Group,
  destruction: DestructionSystem,
  texPack: ProceduralTexturePack,
  centerX: number,
  centerZ: number,
): { colliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number; height: number }> } {
  const school = new THREE.Group();
  school.position.set(centerX, 0, centerZ);
  worldGroup.add(school);

  const stuccoMat = new THREE.MeshStandardMaterial({
    color: 0xdfc8a4,
    map: texPack.stuccoMap,
    bumpMap: texPack.concreteBump,
    bumpScale: 0.03,
    roughness: 0.9,
  });
  const tileMat = new THREE.MeshStandardMaterial({ color: 0xcbbba0, map: texPack.tileFloorMap, roughness: 0.78 });
  const deskMat = new THREE.MeshStandardMaterial({ color: 0x8a643b, roughness: 0.85 });
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x1e4a34, roughness: 0.88 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x3a3e42, roughness: 0.55, metalness: 0.65 });

  // Courtyard paved slab
  const yard = new THREE.Mesh(new THREE.BoxGeometry(36, 0.16, 30), tileMat);
  yard.position.set(0, 0.05, 0);
  yard.receiveShadow = true;
  school.add(yard);

  // Main classroom wing floor & roof (2 classrooms side by side!)
  const bFloor = new THREE.Mesh(new THREE.BoxGeometry(28, 0.24, 10), tileMat);
  bFloor.position.set(0, 0.14, -7.5);
  bFloor.receiveShadow = true;
  school.add(bFloor);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(29.2, 0.35, 11.2), stuccoMat);
  roof.position.set(0, 4.4, -7.5);
  roof.castShadow = true;
  roof.receiveShadow = true;
  school.add(roof);

  // Rooftop blue water tank (classic Sudanese architectural detail!)
  const tank = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.1, 1.8, 12),
    new THREE.MeshStandardMaterial({ color: 0x24628c, roughness: 0.48 }),
  );
  tank.position.set(-9, 5.5, -7.5);
  school.add(tank);

  // RTL Arabic Signboard: "المدرسة"
  const sign = createArabicSignboard('المدرسة', texPack, {
    width: 7.4,
    height: 1.9,
    accent: '#22c5a6',
    subTextAr: 'القضارف',
    doubleSided: true,
  });
  sign.position.set(0, 5.55, -1.8);
  school.add(sign);

  // Flagpole in courtyard
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 7.2, 8), metalMat);
  pole.position.set(0, 3.6, 4.5);
  school.add(pole);

  // Pre-fractured DESTRUCTIBLE courtyard & classroom wall bays (exposing rebar when hit!)
  const colliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number; height: number }> = [];
  const wallBays: Array<[number, number, number, number]> = [
    [-10, -2.5, 6.2, 0],
    [10, -2.5, 6.2, 0],
    [-10, -12.5, 6.2, 0],
    [0, -12.5, 6.2, 0],
    [10, -12.5, 6.2, 0],
    [-14, -7.5, 9.8, Math.PI / 2],
    [14, -7.5, 9.8, Math.PI / 2],
    // Courtyard low perimeter walls
    [-11, 14.5, 13.5, 0],
    [11, 14.5, 13.5, 0],
  ];
  for (const [wx, wz, ww, ry] of wallBays) {
    const h = wz > 10 ? 2.4 : 4.2;
    destruction.addDestructibleWallBay(school, wx, 0.14, wz, ww, h, 0.42, ry, centerX, centerZ);
    const isVert = Math.abs(ry) > 0.5;
    colliders.push({
      minX: centerX + wx - (isVert ? 0.35 : ww / 2),
      maxX: centerX + wx + (isVert ? 0.35 : ww / 2),
      minZ: centerZ + wz - (isVert ? ww / 2 : 0.35),
      maxZ: centerZ + wz + (isVert ? ww / 2 : 0.35),
      height: h,
    });
  }

  // Interior classroom desks, green chalkboards & breakable glass windows!
  for (const cx of [-7.5, 7.5]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.45, 0.08), boardMat);
    board.position.set(cx, 2.05, -12.15);
    school.add(board);
    for (let r = 0; r < 2; r++) {
      for (let d = -1; d <= 1; d++) {
        const desk = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.58), deskMat);
        desk.position.set(cx + d * 1.9, 0.58, -5.2 - r * 2.6);
        desk.castShadow = true;
        school.add(desk);
      }
    }
    destruction.addProp(school, 'glass', cx, 2.1, -2.5, 3.2, 1.7, 0.12, centerX, centerZ, 'school-win');
  }

  return { colliders };
}
