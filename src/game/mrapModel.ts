import * as THREE from 'three';
import { Faction } from './worldLayout';
import { ProceduralTexturePack } from './textures';
import { createMrapTextureBundle, MrapTextureBundle } from './mrapTextures';
import { createContactShadow, VehicleCockpitRig, VehicleRig } from './models';

let sharedMrapBundle: MrapTextureBundle | null = null;
function getMrapBundle(): MrapTextureBundle {
  if (!sharedMrapBundle) sharedMrapBundle = createMrapTextureBundle(4);
  return sharedMrapBundle;
}

/** Dispose cached MRAP cockpit/armor CanvasTextures when shutting down the engine */
export function disposeSharedMrapTextures(): void {
  if (sharedMrapBundle) {
    sharedMrapBundle.dispose();
    sharedMrapBundle = null;
  }
}

/** Build a helical coil spring curve (used for suspension springs & radio coiled mic cord) */
function makeHelixGeometry(
  radius: number,
  height: number,
  turns: number,
  tubeRadius: number,
  samples = 48,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const ang = t * Math.PI * 2 * turns;
    pts.push(new THREE.Vector3(Math.cos(ang) * radius, t * height, Math.sin(ang) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, samples, tubeRadius, 6, false);
}

/**
 * Panel 10 Wheel Assembly:
 * - Authentic 0.52 m radius, 0.36 m wide aggressive knobby mud-terrain tire
 * - Ring of raised rubber tread lugs around the circumference & shoulder
 * - Desert-tan beadlock steel rim with 16 outer beadlock bolts, 8 inner hub lug nuts & dust cap
 * - Ventilated inner brake disc & caliper
 */
function buildMrapKnobbyWheel(
  radius: number,
  width: number,
  tireMat: THREE.MeshStandardMaterial,
  beadlockRimMat: THREE.MeshStandardMaterial,
  darkSteelMat: THREE.MeshStandardMaterial,
  boltMat: THREE.MeshStandardMaterial,
  caliperMat: THREE.MeshStandardMaterial,
  isLeft: boolean,
): THREE.Group {
  const spinGroup = new THREE.Group();
  const sideSign = isLeft ? -1 : 1;

  // Main carcass slightly recessed so protruding tread blocks hit exact radius = 0.52 m
  const coreR = radius - 0.024;
  const carcass = new THREE.Mesh(new THREE.CylinderGeometry(coreR, coreR, width, 28), tireMat);
  carcass.rotation.z = Math.PI / 2;
  carcass.castShadow = true;
  carcass.receiveShadow = true;
  spinGroup.add(carcass);

  // Bulging off-road sidewalls
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.TorusGeometry(coreR * 0.78, width * 0.24, 8, 24), tireMat);
    wall.rotation.y = Math.PI / 2;
    wall.position.x = s * (width * 0.34);
    wall.scale.set(1, 1, 0.52);
    spinGroup.add(wall);
  }

  // Aggressive knobby tread blocks around circumference (matching Panel 10 silhouette!)
  const lugGeo = new THREE.BoxGeometry(width * 0.38, 0.046, 0.072);
  const numLugs = 22;
  for (let i = 0; i < numLugs; i++) {
    const a = (i / numLugs) * Math.PI * 2;
    const alt = i % 2 === 0 ? -1 : 1;
    const lugL = new THREE.Mesh(lugGeo, tireMat);
    const rr = radius - 0.022;
    lugL.position.set(alt * width * 0.26, Math.cos(a) * rr, Math.sin(a) * rr);
    lugL.rotation.x = -a;
    spinGroup.add(lugL);

    const lugR = new THREE.Mesh(lugGeo, tireMat);
    lugR.position.set(-alt * width * 0.26, Math.cos(a + Math.PI / numLugs) * rr, Math.sin(a + Math.PI / numLugs) * rr);
    lugR.rotation.x = -(a + Math.PI / numLugs);
    spinGroup.add(lugR);
  }

  // Deep olive-tan beadlock steel rim dish clearly seated outside tire carcass cap (Panel 10!)
  const rimR = radius * 0.53;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, width * 0.98, 22), beadlockRimMat);
  barrel.rotation.z = Math.PI / 2;
  spinGroup.add(barrel);

  // Recessed outer dish & beadlock ring sitting outside carcass cap (±width * 0.5)
  const faceX = sideSign * (width * 0.506);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.88, rimR * 0.88, 0.028, 22), beadlockRimMat);
  dish.rotation.z = Math.PI / 2;
  dish.position.x = faceX - sideSign * 0.008;
  spinGroup.add(dish);

  const beadRing = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.93, 0.024, 6, 22), beadlockRimMat);
  beadRing.rotation.y = Math.PI / 2;
  beadRing.position.x = faceX + sideSign * 0.008;
  spinGroup.add(beadRing);

  // 16 outer beadlock bolts
  const boltGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.03, 6);
  boltGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const bolt = new THREE.Mesh(boltGeo, boltMat);
    bolt.position.set(faceX + sideSign * 0.024, Math.cos(a) * rimR * 0.93, Math.sin(a) * rimR * 0.93);
    spinGroup.add(bolt);
  }

  // Inner dark recessed bolt circle ring
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.62, 0.014, 6, 18), darkSteelMat);
  innerRing.rotation.y = Math.PI / 2;
  innerRing.position.x = faceX + sideSign * 0.006;
  spinGroup.add(innerRing);

  // Center armored dust cap + 8 heavy lug nuts
  const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.24, rimR * 0.28, 0.08, 12), beadlockRimMat);
  hubCap.rotation.z = Math.PI / 2;
  hubCap.position.x = faceX + sideSign * 0.026;
  spinGroup.add(hubCap);
  const lugNutGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.042, 6);
  lugNutGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const nut = new THREE.Mesh(lugNutGeo, boltMat);
    nut.position.set(faceX + sideSign * 0.022, Math.cos(a) * rimR * 0.44, Math.sin(a) * rimR * 0.44);
    spinGroup.add(nut);
  }

  // Ventilated brake disc & caliper on inner hub face
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, 0.05, 16), darkSteelMat);
  disc.rotation.z = Math.PI / 2;
  disc.position.x = -sideSign * (width * 0.26);
  spinGroup.add(disc);
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, rimR * 0.36, rimR * 0.26), caliperMat);
  caliper.position.set(-sideSign * (width * 0.26), rimR * 0.38, -rimR * 0.32);
  spinGroup.add(caliper);

  return spinGroup;
}

/** Add visible heavy-duty coil spring + shock damper + control arms inside each wheel well (Panel 10) */
function addWheelSuspension(
  parent: THREE.Group,
  wx: number,
  wz: number,
  wheelR: number,
  darkSteelMat: THREE.MeshStandardMaterial,
  shockMat: THREE.MeshStandardMaterial,
): void {
  const side = Math.sign(wx);
  const innerX = wx - side * 0.34;
  // Upper & lower control arms connecting chassis rail to wheel knuckle
  for (const [ay, armLen] of [[wheelR - 0.12, 0.44], [wheelR + 0.24, 0.38]]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.055, 0.09), darkSteelMat);
    arm.position.set(wx - side * 0.22, ay, wz);
    parent.add(arm);
  }
  // Coil spring helix
  const springGeo = makeHelixGeometry(0.068, 0.44, 6, 0.015, 40);
  const spring = new THREE.Mesh(springGeo, darkSteelMat);
  spring.position.set(innerX, wheelR + 0.04, wz);
  spring.rotation.z = side * 0.14;
  parent.add(spring);
  // Central hydraulic shock absorber piston inside coil
  const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.5, 8), shockMat);
  shock.position.set(innerX, wheelR + 0.26, wz);
  shock.rotation.z = side * 0.14;
  parent.add(shock);
}

/** Build a crisp 3D gauge dial face + animated red needle pivoting cleanly from 135° to -135° */
function createDialWithNeedle(
  radius: number,
  dialTex: THREE.CanvasTexture,
  needleColor = 0xf43f5e,
): { group: THREE.Group; needlePivot: THREE.Group } {
  const group = new THREE.Group();
  const bezel = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.008, 8, 22),
    new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.4, metalness: 0.78 }),
  );
  group.add(bezel);

  const face = new THREE.Mesh(
    new THREE.CircleGeometry(radius - 0.003, 24),
    new THREE.MeshBasicMaterial({ map: dialTex }),
  );
  face.position.z = 0.002;
  group.add(face);

  const needlePivot = new THREE.Group();
  needlePivot.position.z = 0.008;
  // Needle points straight UP (+Y) when rotation.z === 0
  const needle = new THREE.Mesh(
    new THREE.BoxGeometry(0.007, radius * 0.78, 0.004),
    new THREE.MeshBasicMaterial({ color: needleColor }),
  );
  needle.position.y = radius * 0.3;
  needlePivot.add(needle);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 0.009, 10),
    new THREE.MeshStandardMaterial({ color: 0x22262a, roughness: 0.4, metalness: 0.8 }),
  );
  cap.rotation.x = Math.PI / 2;
  needlePivot.add(cap);

  // Start at zero mark (+135° = 7:30 o'clock)
  needlePivot.rotation.z = (135 * Math.PI) / 180;
  group.add(needlePivot);
  return { group, needlePivot };
}

/** Stylized assault rifle for interior weapon rack (Panel 9) */
function buildRackRifle(darkSteelMat: THREE.MeshStandardMaterial, woodMat: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const rec = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.42), darkSteelMat);
  g.add(rec);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.01, 0.34, 6), darkSteelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.015, -0.34);
  g.add(barrel);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.07, 0.24), woodMat);
  stock.position.set(0, -0.01, 0.32);
  stock.rotation.x = 0.08;
  g.add(stock);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.14, 0.055), darkSteelMat);
  mag.position.set(0, -0.09, -0.08);
  mag.rotation.x = 0.25;
  g.add(mag);
  return g;
}

/**
 * Exact procedural 10-panel Tactical Armored 4x4 MRAP (Length 5.4m, Width 2.4m, Height ~2.8m to turret).
 * Matches attached reference sheet (f3194e-6-final.jpg): exterior armor, rear spare/jerry/tools,
 * turret, full enterable cockpit w/ animated speedometer/RPM/fuel/temp needles & live Arabic odometer,
 * rotating steering wheel, moving D/R & 4WD levers, roll cage, weapon racks, fire extinguisher & first-aid kit.
 */
export function buildTacticalMrapVehicle(
  texPack: ProceduralTexturePack,
  faction: Faction,
  createLightsFn: (
    bodyGroup: THREE.Group,
    headPositions: [number, number, number][],
    markerPositions: [number, number, number][],
    brakePositions: [number, number, number][],
    reversePositions: [number, number, number][],
  ) => {
    headlightMats: THREE.MeshStandardMaterial[];
    headlightCones: THREE.Mesh[];
    brakeLightMats: THREE.MeshStandardMaterial[];
    reverseLightMats: THREE.MeshStandardMaterial[];
    markerLightMats: THREE.MeshStandardMaterial[];
  },
): VehicleRig {
  const bundle = getMrapBundle();
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const isEnemy = faction === 'enemy';
  const armorMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: isEnemy ? bundle.armorEnemyMap : bundle.armorTanMap,
    bumpMap: bundle.armorBumpMap,
    bumpScale: 0.028,
    roughness: 0.68,
    metalness: 0.28,
    clearcoat: 0.16,
    clearcoatRoughness: 0.45,
  });
  const trimArmorMat = new THREE.MeshStandardMaterial({
    color: isEnemy ? 0x625747 : 0x9b8864,
    roughness: 0.72,
    metalness: 0.25,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x2b2e31,
    roughnessMap: texPack.weaponSteelRoughness,
    roughness: 0.46,
    metalness: 0.78,
  });
  const boltMat = new THREE.MeshStandardMaterial({
    color: 0xb7bdc4,
    roughness: 0.34,
    metalness: 0.85,
  });
  const beadlockRimMat = new THREE.MeshStandardMaterial({
    color: isEnemy ? 0x5c5344 : 0x867454,
    roughness: 0.56,
    metalness: 0.52,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1e1e1c,
    bumpMap: bundle.tireKnobbyBump,
    bumpScale: 0.055,
    roughness: 0.92,
    metalness: 0.04,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x162d38,
    roughness: 0.06,
    metalness: 0.24,
    transparent: true,
    opacity: 0.4,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: isEnemy ? 0x991b1b : 0xb45309,
    roughness: 0.44,
    metalness: 0.52,
  });
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x26292c, roughness: 0.78, metalness: 0.14 });
  const dashTanMat = new THREE.MeshStandardMaterial({ color: 0x766953, roughness: 0.82, metalness: 0.08 });
  const seatTanMat = new THREE.MeshStandardMaterial({ color: 0x84765d, roughness: 0.88, metalness: 0.04 });
  const seatBolsterMat = new THREE.MeshStandardMaterial({ color: 0x313230, roughness: 0.9, metalness: 0.05 });
  const floorMat = new THREE.MeshStandardMaterial({ map: bundle.diamondFloorMap, roughness: 0.62, metalness: 0.62 });
  const jerryMat = new THREE.MeshStandardMaterial({ color: isEnemy ? 0x5c2b24 : 0x4b4c3d, roughness: 0.65, metalness: 0.26 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45, metalness: 0.2 });
  const shockMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.5 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.8 });
  const plateMat = new THREE.MeshStandardMaterial({
    map: isEnemy ? texPack.plateEnemyMap : texPack.plateFriendlyMap,
    roughness: 0.38,
    metalness: 0.25,
  });

  // =========================================================================
  // 1. V-HULL CHASSIS, SUSPENSION & LOWER ARMOR (5.4m L × 2.4m W)
  // =========================================================================
  const wheelR = 0.52; // Exact Panel 10 scale
  const wheelW = 0.36;
  const wheelX = 1.06; // Total width across tire outer shoulders ~2.48 m (tight under flared arches)
  const frontZ = -1.62;
  const rearZ = 1.56;

  // Chassis frame & V-hull angled blast belly plates
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.24, 5.12), darkSteelMat);
  frame.position.set(0, 0.62, -0.02);
  bodyGroup.add(frame);

  for (const side of [-1, 1]) {
    const vPlate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 3.2), trimArmorMat);
    vPlate.position.set(side * 0.56, 0.56, 0.14);
    vPlate.rotation.z = side * 0.32;
    bodyGroup.add(vPlate);
  }

  // Visible coil springs, dampers & control arms in all 4 wheel arches (Panel 10)
  for (const [wx, wz] of [
    [-wheelX, frontZ],
    [wheelX, frontZ],
    [-wheelX, rearZ],
    [wheelX, rearZ],
  ]) {
    addWheelSuspension(bodyGroup, wx, wz, wheelR, darkSteelMat, shockMat);
  }

  // =========================================================================
  // 2. FRONT SECTION (Panel 1: sloped hood, V-crest grille, bull-bar, winch, mesh headlight guards, wire cutter)
  // =========================================================================
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(0, 0);
  hoodShape.lineTo(1.76, 0);
  hoodShape.lineTo(1.76, 0.72);
  hoodShape.lineTo(0.24, 0.84);
  hoodShape.lineTo(0.02, 0.66);
  hoodShape.closePath();
  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 1.52,
    bevelEnabled: true,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    bevelSegments: 2,
  });
  hoodGeo.translate(-0.88, 0, -0.76);
  hoodGeo.rotateY(Math.PI / 2);
  const hoodMesh = new THREE.Mesh(hoodGeo, armorMat);
  hoodMesh.position.set(0, 0.72, -1.66);
  hoodMesh.castShadow = true;
  hoodMesh.receiveShadow = true;
  bodyGroup.add(hoodMesh);

  // Raised angular center power bulge & hood louver vents
  const powerBulge = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 1.38), trimArmorMat);
  powerBulge.position.set(0, 1.52, -1.52);
  powerBulge.rotation.x = 0.08;
  bodyGroup.add(powerBulge);
  for (const sx of [-0.94, 0.94]) {
    // Fender intake louvers (Panels 3 & 4)
    const louverBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.42), darkSteelMat);
    louverBase.position.set(sx, 1.24, -1.32);
    bodyGroup.add(louverBase);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.05), trimArmorMat);
      fin.position.set(sx, 1.24, -1.46 + i * 0.095);
      bodyGroup.add(fin);
    }
  }

  // Trapezoidal front armored grille with horizontal slats + triangular V emblem crest
  const grilleRecess = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.44, 0.08), darkSteelMat);
  grilleRecess.position.set(0, 1.12, -2.52);
  bodyGroup.add(grilleRecess);
  for (let i = 0; i < 5; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.032, 0.09), trimArmorMat);
    slat.position.set(0, 0.96 + i * 0.08, -2.54);
    bodyGroup.add(slat);
  }
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.16, 3), boltMat);
  crest.rotation.x = Math.PI / 2;
  crest.rotation.z = Math.PI;
  crest.position.set(0, 1.38, -2.56);
  bodyGroup.add(crest);

  // Heavy bolted front steel bull-bar bumper, integrated winch drum & D-shackles
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.3, 0.36), darkSteelMat);
  frontBumper.position.set(0, 0.72, -2.58);
  frontBumper.castShadow = true;
  bodyGroup.add(frontBumper);
  const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.52, 12), boltMat);
  winchDrum.rotation.z = Math.PI / 2;
  winchDrum.position.set(0, 0.75, -2.74);
  bodyGroup.add(winchDrum);
  const fairlead = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.06), darkSteelMat);
  fairlead.position.set(0, 0.74, -2.79);
  bodyGroup.add(fairlead);
  for (const sx of [-0.66, 0.66]) {
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.02, 6, 12), caliperMat);
    shackle.position.set(sx, 0.68, -2.78);
    bodyGroup.add(shackle);
  }
  // Tubular bull-bar hoop wrapping headlights & grille
  const barTop = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.055, 0.06), darkSteelMat);
  barTop.position.set(0, 1.32, -2.72);
  bodyGroup.add(barTop);
  for (const sx of [-0.52, 0.52, -1.01, 1.01]) {
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.52, 0.06), darkSteelMat);
    upright.position.set(sx, 1.08, -2.72);
    bodyGroup.add(upright);
  }
  // Wire cutter blades (front hood edge!)
  const cutter = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.12), darkSteelMat);
  cutter.position.set(0, 1.62, -2.28);
  cutter.rotation.x = -0.35;
  bodyGroup.add(cutter);

  // Protective mesh headlight guard cages (Panel 1)
  for (const hx of [-0.88, 0.88]) {
    const frameGuard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.05), darkSteelMat);
    frameGuard.position.set(hx, 1.08, -2.6);
    bodyGroup.add(frameGuard);
    for (let g = -1; g <= 1; g++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.015, 0.06), boltMat);
      bar.position.set(hx, 1.08 + g * 0.055, -2.61);
      bodyGroup.add(bar);
    }
  }

  // Front Arabic license plate
  const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.18), plateMat);
  fPlate.position.set(0, 0.72, -2.81);
  fPlate.rotation.y = Math.PI;
  bodyGroup.add(fPlate);

  // =========================================================================
  // 3. ARMORED CABIN EXTERIOR SHELL, 4 DOORS, FLARED ARCHES & SIDE RACKS (Panels 3-7)
  // =========================================================================
  // Armored diamond-plate floor (visible in Panel 9!)
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.08, 3.22), floorMat);
  cabFloor.position.set(0, 0.88, 0.74);
  bodyGroup.add(cabFloor);

  // Lower sculpted armored side walls (waistline) with raised bolted armor door seams & handles
  for (const side of [-1, 1]) {
    const sx = side * 1.04;
    const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.66, 3.36), armorMat);
    lowerWall.position.set(sx, 1.24, 0.76);
    lowerWall.castShadow = true;
    lowerWall.receiveShadow = true;
    bodyGroup.add(lowerWall);

    // Lower rocker skirt armor strip
    const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 2.02), trimArmorMat);
    rocker.position.set(sx, 0.78, 0.02);
    bodyGroup.add(rocker);

    // Heavy tubular side access step rails between wheel arches
    const stepBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.065, 1.98), darkSteelMat);
    stepBar.position.set(side * 1.16, 0.56, -0.02);
    stepBar.castShadow = true;
    bodyGroup.add(stepBar);

    // Distinct door panel seams, exposed heavy hinges & pull handles (4-door MRAP profile)
    for (const sz of [-0.76, 0.16, 1.08]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.68, 0.028), darkSteelMat);
      seam.position.set(side * 1.115, 1.24, sz);
      bodyGroup.add(seam);
    }
    for (const hz of [-0.7, 0.22]) {
      for (const hy of [1.1, 1.44]) {
        const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.075, 0.09), darkSteelMat);
        hinge.position.set(side * 1.12, hy, hz);
        bodyGroup.add(hinge);
      }
    }
    for (const hdz of [-0.04, 0.88]) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.18), darkSteelMat);
      handle.position.set(side * 1.125, 1.38, hdz);
      bodyGroup.add(handle);
    }

    // Side armored equipment pouches & storage bins (rear cargo flanks matching Panels 3, 4, 5, 6!)
    const rearRack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.92), darkSteelMat);
    rearRack.position.set(side * 1.15, 1.68, 1.88);
    bodyGroup.add(rearRack);
    for (let p = 0; p < 2; p++) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.34, 0.32), trimArmorMat);
      pouch.position.set(side * 1.2, 1.66, 1.65 + p * 0.44);
      bodyGroup.add(pouch);
    }

    // Sloped A, B, C, D armored pillars framing side windows cleanly
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.92, 0.12), armorMat);
    aPillar.position.set(side * 0.99, 1.92, -0.78);
    aPillar.rotation.x = 0.38;
    bodyGroup.add(aPillar);
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.82, 0.14), armorMat);
    bPillar.position.set(side * 1.0, 1.92, 0.18);
    bodyGroup.add(bPillar);
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.82, 0.16), armorMat);
    cPillar.position.set(side * 1.0, 1.92, 1.12);
    bodyGroup.add(cPillar);
    const dPillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.86, 0.24), armorMat);
    dPillar.position.set(side * 1.0, 1.92, 2.28);
    dPillar.rotation.x = -0.14;
    bodyGroup.add(dPillar);

    // Side upper cargo wall behind C-pillar with recessed view slit (Panels 3 & 4)
    const upperRearLow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 1.08), armorMat);
    upperRearLow.position.set(side * 1.0, 1.62, 1.72);
    bodyGroup.add(upperRearLow);
    const upperRearTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 1.08), armorMat);
    upperRearTop.position.set(side * 1.0, 2.22, 1.72);
    bodyGroup.add(upperRearTop);

    // Clear ballistic side glass windows (front, middle, rear view slit)
    for (const [wz, ww, wh] of [
      [-0.3, 0.84, 0.62],
      [0.65, 0.78, 0.62],
      [1.72, 0.88, 0.36],
    ] as [number, number, number][]) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), glassMat);
      pane.position.set(side * 0.99, 1.91, wz);
      pane.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2;
      bodyGroup.add(pane);
    }

    // Twin-arm military side wing mirrors
    const mArmTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.032), darkSteelMat);
    mArmTop.position.set(side * 1.12, 1.88, -0.66);
    bodyGroup.add(mArmTop);
    const mArmBot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.032), darkSteelMat);
    mArmBot.position.set(side * 1.12, 1.6, -0.66);
    bodyGroup.add(mArmBot);
    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 0.08), darkSteelMat);
    mirrorHousing.position.set(side * 1.24, 1.74, -0.66);
    bodyGroup.add(mirrorHousing);
  }

  // Right rear horizontal sand-ladder rack & fuel filler cap (Panel 4)
  const sandLadder = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 1.12), darkSteelMat);
  sandLadder.position.set(1.16, 1.98, 1.76);
  bodyGroup.add(sandLadder);
  const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 10), darkSteelMat);
  fuelCap.rotation.z = Math.PI / 2;
  fuelCap.position.set(1.12, 1.24, 1.48);
  bodyGroup.add(fuelCap);

  // Wide flared trapezoidal bolted wheel arches wrapping tightly around all 4 knobby 0.52m tires
  for (const [fx, fz] of [
    [-wheelX, frontZ],
    [wheelX, frontZ],
    [-wheelX, rearZ],
    [wheelX, rearZ],
  ]) {
    const side = Math.sign(fx);
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 1.06), trimArmorMat);
    archTop.position.set(fx * 0.99, wheelR + 0.56, fz);
    archTop.castShadow = true;
    bodyGroup.add(archTop);
    for (const sEnd of [-1, 1]) {
      const archLeg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.11, 0.38), trimArmorMat);
      archLeg.position.set(fx * 0.99, wheelR + 0.44, fz + sEnd * 0.62);
      archLeg.rotation.x = sEnd * 0.65;
      bodyGroup.add(archLeg);
    }
    // Mud flap behind rear wheel
    if (fz > 0) {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.04), tireMat);
      flap.position.set(fx, 0.42, fz + 0.58);
      bodyGroup.add(flap);
    }
  }

  // Split 2-pane armored flat angled windshield + center mullion + sun-visor brow + animated wipers
  const windCenterPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.1), darkSteelMat);
  windCenterPillar.position.set(0, 1.92, -0.78);
  windCenterPillar.rotation.x = 0.38;
  bodyGroup.add(windCenterPillar);

  for (const wx of [-0.47, 0.47]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.78), glassMat);
    pane.position.set(wx, 1.92, -0.79);
    // Match A-pillar & center mullion tilt (DoubleSide renders cleanly from inside & outside)
    pane.rotation.set(0.38, 0, 0);
    bodyGroup.add(pane);
  }
  const visorBrow = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.12, 0.24), armorMat);
  visorBrow.position.set(0, 2.34, -0.68);
  bodyGroup.add(visorBrow);

  // Twin animated windshield wipers + motor housings (visible from inside & outside!)
  const wipers: THREE.Object3D[] = [];
  for (const wx of [-0.48, 0.28]) {
    const motor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.08), darkSteelMat);
    motor.position.set(wx, 1.56, -0.92);
    bodyGroup.add(motor);
    const wiperPivot = new THREE.Group();
    wiperPivot.position.set(wx, 1.58, -0.95);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.56, 0.02), darkSteelMat);
    blade.position.set(0, 0.26, 0);
    wiperPivot.add(blade);
    wiperPivot.rotation.set(0.38, 0, -0.58);
    bodyGroup.add(wiperPivot);
    wipers.push(wiperPivot);
  }

  // =========================================================================
  // 4. ROOF, SHIELDED HMG TURRET, ESCAPE HATCH & HVAC (Panels 1, 5, 6, 7)
  // =========================================================================
  const roofPanel = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.12, 3.04), armorMat);
  roofPanel.position.set(0, 2.34, 0.84);
  roofPanel.castShadow = true;
  roofPanel.receiveShadow = true;
  bodyGroup.add(roofPanel);

  // Front LED marker bar & side roof grab rails
  const lightBar = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.12), darkSteelMat);
  lightBar.position.set(0, 2.44, -0.58);
  bodyGroup.add(lightBar);

  // Rear roof escape hatch & HVAC box (Panel 7)
  const escapeHatch = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.09, 0.72), trimArmorMat);
  escapeHatch.position.set(0, 2.43, 1.56);
  bodyGroup.add(escapeHatch);
  const hvacUnit = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 0.42), darkSteelMat);
  hvacUnit.position.set(0, 2.44, 2.08);
  bodyGroup.add(hvacUnit);

  // Revolving armored roof turret ring + angled ballistic shields + .50 cal HMG (total vehicle height ~2.8m)
  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, 2.4, 0.25);
  const turretRing = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.6, 0.12, 18), darkSteelMat);
  turretPivot.add(turretRing);
  const shieldFront = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.42, 0.07), armorMat);
  shieldFront.position.set(0, 0.26, -0.44);
  turretPivot.add(shieldFront);
  // Vision slit glass in turret shield
  const tSlit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.09), glassMat);
  tSlit.position.set(0, 0.34, -0.44);
  turretPivot.add(tSlit);
  for (const sx of [-0.46, 0.46]) {
    const shieldSide = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.38, 0.48), armorMat);
    shieldSide.position.set(sx, 0.25, -0.2);
    shieldSide.rotation.y = sx < 0 ? 0.28 : -0.28;
    turretPivot.add(shieldSide);
    const shieldRear = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.06), armorMat);
    shieldRear.position.set(sx * 0.72, 0.2, 0.24);
    turretPivot.add(shieldRear);
  }
  const hmgRec = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.56), darkSteelMat);
  hmgRec.position.set(0, 0.34, -0.34);
  turretPivot.add(hmgRec);
  const hmgAmmo = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.24), jerryMat);
  hmgAmmo.position.set(-0.2, 0.33, -0.3);
  turretPivot.add(hmgAmmo);
  const hmgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 1.24, 8), darkSteelMat);
  hmgBarrel.rotation.x = Math.PI / 2;
  hmgBarrel.position.set(0, 0.36, -1.04);
  turretPivot.add(hmgBarrel);
  bodyGroup.add(turretPivot);

  // =========================================================================
  // 5. REAR BULKHEAD, ACCESS DOOR, SPARE WHEEL, JERRY CANS, TOOLS & ANTENNAS (Panel 2)
  // =========================================================================
  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.48, 0.14), armorMat);
  rearWall.position.set(0, 1.62, 2.38);
  rearWall.castShadow = true;
  bodyGroup.add(rearWall);

  // Hinged rear armored access door with recessed vision slit, hinges & latch
  const rearDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.28, 0.06), trimArmorMat);
  rearDoorFrame.position.set(-0.18, 1.62, 2.46);
  bodyGroup.add(rearDoorFrame);
  const rearDoorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.26), glassMat);
  rearDoorGlass.position.set(-0.18, 1.98, 2.5);
  bodyGroup.add(rearDoorGlass);
  const rearDoorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.07), darkSteelMat);
  rearDoorHandle.position.set(-0.56, 1.48, 2.5);
  bodyGroup.add(rearDoorHandle);

  // Full-size spare knobby wheel on heavy-duty hinged steel carrier arm (center-right)
  const carrierArm = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.12), darkSteelMat);
  carrierArm.position.set(0.56, 1.38, 2.5);
  bodyGroup.add(carrierArm);
  const spareWheel = buildMrapKnobbyWheel(0.47, 0.3, tireMat, beadlockRimMat, darkSteelMat, boltMat, caliperMat, false);
  spareWheel.rotation.y = -Math.PI / 2;
  spareWheel.position.set(0.28, 1.54, 2.66);
  bodyGroup.add(spareWheel);

  // Twin rear jerry cans strapped to left rear wall
  for (let i = 0; i < 2; i++) {
    const jcan = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.38, 0.16), jerryMat);
    jcan.position.set(-0.82 + i * 0.04, 1.88 - i * 0.42, 2.54);
    bodyGroup.add(jcan);
  }
  // Pioneer tools (shovel & pickaxe) strapped on rear-left lower side
  const toolHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.92, 6), woodMat);
  toolHandle.position.set(-1.14, 1.24, 2.08);
  toolHandle.rotation.x = 0.08;
  bodyGroup.add(toolHandle);
  const shovelHead = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.18), darkSteelMat);
  shovelHead.position.set(-1.15, 0.84, 2.04);
  bodyGroup.add(shovelHead);

  // Rear heavy step bumper, tow hitch, shackles, Arabic license plate & exhaust tailpipe
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.26, 0.3), darkSteelMat);
  rearBumper.position.set(0, 0.68, 2.54);
  rearBumper.castShadow = true;
  bodyGroup.add(rearBumper);
  const towHitch = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.28), darkSteelMat);
  towHitch.position.set(0, 0.56, 2.74);
  bodyGroup.add(towHitch);
  for (const sx of [-0.66, 0.66]) {
    const rShackle = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 6, 10), caliperMat);
    rShackle.position.set(sx, 0.64, 2.71);
    bodyGroup.add(rShackle);
  }
  const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.18), plateMat);
  rPlate.position.set(-0.66, 0.98, 2.47);
  bodyGroup.add(rPlate);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.68, 8), darkSteelMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(-0.78, 0.5, 2.42);
  bodyGroup.add(exhaust);

  // Dual flexible tall rear whip antennas on spring bases (Panels 2-6)
  for (const ax of [-0.94, 0.94]) {
    const springBase = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.14, 8), darkSteelMat);
    springBase.position.set(ax, 2.44, 2.26);
    bodyGroup.add(springBase);
    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.018, 1.55, 6), darkSteelMat);
    whip.position.set(ax, 3.22, 2.26);
    bodyGroup.add(whip);
  }

  // Dynamic lights (headlights, amber markers including 3 rear roof clearances, brake lights, white reverse lights)
  const lights = createLightsFn(
    bodyGroup,
    [[-0.88, 1.08, -2.56], [0.88, 1.08, -2.56]],
    [
      [-1.08, 1.08, -2.5], [1.08, 1.08, -2.5],
      [-0.32, 2.38, 2.42], [0, 2.38, 2.42], [0.32, 2.38, 2.42],
      [-1.04, 2.36, -0.58], [1.04, 2.36, -0.58],
    ],
    [[-0.92, 1.08, 2.48], [0.92, 1.08, 2.48]],
    [[-0.92, 0.9, 2.48], [0.92, 0.9, 2.48]],
  );

  // =========================================================================
  // 6. FULLY DETAILED ENTERABLE INTERIOR & MOVING SPEEDOMETER DIALS (Panels 8 & 9)
  // =========================================================================
  const dashZ = -0.34;
  // Two-tone armored dashboard cowl
  const dashLower = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 0.48), dashTanMat);
  dashLower.position.set(0, 1.24, dashZ);
  bodyGroup.add(dashLower);
  const dashUpper = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.14, 0.56), dashMat);
  dashUpper.position.set(0, 1.46, dashZ - 0.04);
  bodyGroup.add(dashUpper);

  // Instrument cluster backing & sleek hood behind left-hand steering wheel (zero occlusion of dials!)
  const clusterHood = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, 0.08), dashMat);
  clusterHood.position.set(-0.46, 1.545, dashZ + 0.23);
  bodyGroup.add(clusterHood);
  const clusterBrow = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.028, 0.14), dashMat);
  clusterBrow.position.set(-0.46, 1.69, dashZ + 0.28);
  bodyGroup.add(clusterBrow);

  // Physical Circular Speedometer Dial ("كم/س") + RPM Tachometer + Fuel/Temp Mini Dials (Panel 8!)
  const speedDial = createDialWithNeedle(0.086, bundle.speedDialMap, 0xf43f5e);
  speedDial.group.position.set(-0.56, 1.575, dashZ + 0.285);
  bodyGroup.add(speedDial.group);

  const rpmDial = createDialWithNeedle(0.08, bundle.rpmDialMap, 0xf59e0b);
  rpmDial.group.position.set(-0.36, 1.575, dashZ + 0.285);
  bodyGroup.add(rpmDial.group);

  const fuelDial = createDialWithNeedle(0.044, bundle.auxDialMap, 0x38bdf8);
  fuelDial.group.position.set(-0.69, 1.535, dashZ + 0.285);
  bodyGroup.add(fuelDial.group);

  const tempDial = createDialWithNeedle(0.044, bundle.auxDialMap, 0xfb923c);
  tempDial.group.position.set(-0.23, 1.535, dashZ + 0.285);
  bodyGroup.add(tempDial.group);

  // Live digital Arabic odometer & speed readout screen inside cluster
  const odoScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.068),
    new THREE.MeshBasicMaterial({ map: bundle.odometerMap }),
  );
  odoScreen.position.set(-0.46, 1.455, dashZ + 0.29);
  bodyGroup.add(odoScreen);

  // Center tactical navigation monitor (Arabic localized minimap/compass screen!)
  const navBezel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.06), darkSteelMat);
  navBezel.position.set(0.04, 1.49, dashZ + 0.26);
  bodyGroup.add(navBezel);
  const navScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.22),
    new THREE.MeshBasicMaterial({ map: bundle.navScreenMap }),
  );
  navScreen.position.set(0.04, 1.49, dashZ + 0.295);
  bodyGroup.add(navScreen);

  // Lit Radio Communications Console + coiled mic cord + handheld mic (Panel 8 right-of-nav)
  const radioBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.17, 0.09), darkSteelMat);
  radioBox.position.set(0.42, 1.44, dashZ + 0.26);
  bodyGroup.add(radioBox);
  const radioFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.21, 0.145),
    new THREE.MeshBasicMaterial({ map: bundle.radioFaceMap }),
  );
  radioFace.position.set(0.42, 1.44, dashZ + 0.308);
  bodyGroup.add(radioFace);
  const micCord = new THREE.Mesh(makeHelixGeometry(0.018, 0.24, 8, 0.0045, 42), dashMat);
  micCord.position.set(0.54, 1.16, dashZ + 0.31);
  micCord.rotation.z = -0.18;
  bodyGroup.add(micCord);
  const micHandset = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 0.04), darkSteelMat);
  micHandset.position.set(0.57, 1.32, dashZ + 0.31);
  bodyGroup.add(micHandset);

  // Toggle switches, air vents, 12V outlet & passenger grab bar
  for (let i = 0; i < 6; i++) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.028, 0.024), boltMat);
    sw.position.set(-0.08 + i * 0.042, 1.24, dashZ + 0.26);
    sw.rotation.x = 0.22;
    bodyGroup.add(sw);
  }
  const outlet12v = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10), boltMat);
  outlet12v.rotation.x = Math.PI / 2;
  outlet12v.position.set(0.22, 1.22, dashZ + 0.255);
  bodyGroup.add(outlet12v);
  for (const vx of [-0.82, -0.22, 0.26, 0.82]) {
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.03, 12), darkSteelMat);
    vent.rotation.x = Math.PI / 2;
    vent.position.set(vx, 1.38, dashZ + 0.255);
    bodyGroup.add(vent);
  }
  const grabBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.44, 8), darkSteelMat);
  grabBar.rotation.z = Math.PI / 2;
  grabBar.position.set(0.68, 1.48, dashZ + 0.31);
  bodyGroup.add(grabBar);

  // Center rearview mirror & overhead sun visors
  const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6), darkSteelMat);
  mirrorStem.position.set(0, 2.18, -0.56);
  bodyGroup.add(mirrorStem);
  const rearMirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.025), darkSteelMat);
  rearMirror.position.set(0, 2.12, -0.56);
  bodyGroup.add(rearMirror);
  for (const vx of [-0.46, 0.46]) {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.14), dashTanMat);
    visor.position.set(vx, 2.24, -0.46);
    visor.rotation.x = 0.25;
    bodyGroup.add(visor);
  }

  // Working 3D rotating Steering Wheel ("دركسون") pivoting cleanly around column axis
  const steerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.34, 10), dashMat);
  steerCol.position.set(-0.46, 1.25, dashZ + 0.28);
  steerCol.rotation.x = Math.PI * 0.36;
  bodyGroup.add(steerCol);

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(-0.46, 1.29, dashZ + 0.43);
  steeringWheelPivot.rotation.x = -0.38;
  const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.022, 8, 22), dashMat);
  steeringWheelPivot.add(swRim);
  const swStripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.032, 0.032), shockMat);
  swStripe.position.set(0, 0.168, 0);
  steeringWheelPivot.add(swStripe);
  const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.05, 12), dashMat);
  swHub.rotation.x = Math.PI / 2;
  steeringWheelPivot.add(swHub);
  for (const ang of [Math.PI * 0.1, Math.PI * 0.9, Math.PI * 1.3, Math.PI * 1.7]) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.148, 0.022), darkSteelMat);
    spoke.position.set(Math.cos(ang) * 0.088, Math.sin(ang) * 0.088, 0);
    spoke.rotation.z = ang - Math.PI / 2;
    steeringWheelPivot.add(spoke);
  }
  bodyGroup.add(steeringWheelPivot);

  // Driver foot pedals (gas & brake)
  const brakePedal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.02), darkSteelMat);
  brakePedal.position.set(-0.5, 1.0, dashZ + 0.14);
  brakePedal.rotation.x = 0.45;
  bodyGroup.add(brakePedal);
  const gasPedal = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.02), darkSteelMat);
  gasPedal.position.set(-0.34, 1.0, dashZ + 0.14);
  gasPedal.rotation.x = 0.45;
  bodyGroup.add(gasPedal);

  // Center console with TWO PHYSICAL SHIFT LEVERS (Automatic D/R + 4WD Transfer Case)
  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 1.08), dashMat);
  centerConsole.position.set(0, 1.08, dashZ + 0.64);
  bodyGroup.add(centerConsole);

  const gearLeverPivot = new THREE.Group();
  gearLeverPivot.position.set(-0.08, 1.18, dashZ + 0.54);
  const gearShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.17, 8), darkSteelMat);
  gearShaft.position.y = 0.085;
  gearLeverPivot.add(gearShaft);
  const gearGrip = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.04, 0.044), dashMat);
  gearGrip.position.y = 0.175;
  gearLeverPivot.add(gearGrip);
  bodyGroup.add(gearLeverPivot);

  const transferLeverPivot = new THREE.Group();
  transferLeverPivot.position.set(0.09, 1.18, dashZ + 0.6);
  const tfShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.145, 8), darkSteelMat);
  tfShaft.position.y = 0.072;
  transferLeverPivot.add(tfShaft);
  const tfKnob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), shockMat);
  tfKnob.position.y = 0.15;
  transferLeverPivot.add(tfKnob);
  bodyGroup.add(transferLeverPivot);

  // 4 Contoured Military Armored Seats with Multi-Point Harnesses (Panel 9!)
  for (const [sx, sz] of [
    [-0.48, 0.48],
    [0.48, 0.48],
    [-0.48, 1.48],
    [0.48, 1.48],
  ]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.48), seatTanMat);
    cushion.position.set(sx, 1.12, sz);
    bodyGroup.add(cushion);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.12), seatTanMat);
    back.position.set(sx, 1.46, sz + 0.22);
    back.rotation.x = -0.14;
    bodyGroup.add(back);
    for (const bx of [-0.24, 0.24]) {
      const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.56, 0.16), seatBolsterMat);
      bolster.position.set(sx + bx, 1.44, sz + 0.19);
      bolster.rotation.x = -0.14;
      bodyGroup.add(bolster);
    }
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.1), seatBolsterMat);
    headrest.position.set(sx, 1.84, sz + 0.28);
    bodyGroup.add(headrest);
    // Multi-point safety harness straps + buckle
    for (const hx of [-0.1, 0.1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.54, 0.02), darkSteelMat);
      strap.position.set(sx + hx, 1.48, sz + 0.15);
      strap.rotation.x = -0.14;
      bodyGroup.add(strap);
    }
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.055, 0.028), boltMat);
    buckle.position.set(sx, 1.24, sz + 0.05);
    bodyGroup.add(buckle);
  }

  // Heavy internal tubular roll-cage (Panel 9)
  for (const side of [-0.88, 0.88]) {
    const roofTube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 2.76, 8), darkSteelMat);
    roofTube.rotation.x = Math.PI / 2;
    roofTube.position.set(side, 2.24, 0.82);
    bodyGroup.add(roofTube);
  }
  for (const tz of [-0.46, 0.22, 1.14, 2.12]) {
    const crossTube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.76, 8), darkSteelMat);
    crossTube.rotation.z = Math.PI / 2;
    crossTube.position.set(0, 2.24, tz);
    bodyGroup.add(crossTube);
  }

  // Interior Rifle Weapon Rack + Fire Extinguisher + Red First-Aid Kit "+" (Panel 9!)
  for (const side of [-1, 1]) {
    const rifle = buildRackRifle(darkSteelMat, woodMat);
    rifle.position.set(side * 0.88, 1.56, 1.76);
    rifle.rotation.z = side * 0.06;
    bodyGroup.add(rifle);
  }
  const extinguisher = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.34, 12), redMat);
  extinguisher.position.set(0.24, 1.09, 0.86);
  bodyGroup.add(extinguisher);
  const extHead = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.06, 8), darkSteelMat);
  extHead.position.set(0.24, 1.29, 0.86);
  bodyGroup.add(extHead);
  const firstAidKit = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.2, 0.075),
    new THREE.MeshStandardMaterial({ map: bundle.firstAidMap, roughness: 0.48 }),
  );
  firstAidKit.position.set(-0.22, 1.38, 2.28);
  bodyGroup.add(firstAidKit);

  // =========================================================================
  // 7. 4-WHEEL KNOBBY RIG (EXACT 0.52m RADIUS) & CONTACT SHADOWS
  // =========================================================================
  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-wheelX, wheelR, frontZ);
  const flWheel = buildMrapKnobbyWheel(wheelR, wheelW, tireMat, beadlockRimMat, darkSteelMat, boltMat, caliperMat, true);
  frontLeftPivot.add(flWheel);
  group.add(frontLeftPivot);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(wheelX, wheelR, frontZ);
  const frWheel = buildMrapKnobbyWheel(wheelR, wheelW, tireMat, beadlockRimMat, darkSteelMat, boltMat, caliperMat, false);
  frontRightPivot.add(frWheel);
  group.add(frontRightPivot);

  const rlWheel = buildMrapKnobbyWheel(wheelR, wheelW, tireMat, beadlockRimMat, darkSteelMat, boltMat, caliperMat, true);
  rlWheel.position.set(-wheelX, wheelR, rearZ);
  group.add(rlWheel);

  const rrWheel = buildMrapKnobbyWheel(wheelR, wheelW, tireMat, beadlockRimMat, darkSteelMat, boltMat, caliperMat, false);
  rrWheel.position.set(wheelX, wheelR, rearZ);
  group.add(rrWheel);

  // Tight AO belly shadow + per-wheel dark contact shadow decals welded flush to ground (y = 0.012 / 0.013)
  const bellyShadow = createContactShadow(texPack, 3.6, 6.6, 0.58);
  bellyShadow.position.y = 0.012;
  group.add(bellyShadow);
  for (const [cx, cz] of [
    [-wheelX, frontZ],
    [wheelX, frontZ],
    [-wheelX, rearZ],
    [wheelX, rearZ],
  ]) {
    const tShadow = createContactShadow(texPack, wheelR * 2.1, wheelR * 2.35, 0.68);
    tShadow.position.set(cx, 0.013, cz);
    group.add(tShadow);
  }

  const cockpit: VehicleCockpitRig = {
    steeringWheelPivot,
    speedNeedlePivot: speedDial.needlePivot,
    rpmNeedlePivot: rpmDial.needlePivot,
    fuelNeedlePivot: fuelDial.needlePivot,
    tempNeedlePivot: tempDial.needlePivot,
    gearLeverPivot,
    transferLeverPivot,
    wipers,
    driverEyeLocal: new THREE.Vector3(-0.28, 1.74, 0.48),
    lookTargetLocal: new THREE.Vector3(-0.14, 1.46, -1.5),
    odometerTotalKm: 12.4,
    updateCockpit: (speedKmh, rpm01, gearMode, autoGear, driveMode, steerAngleRad, elapsedSec, distanceDeltaKm) => {
      cockpit.odometerTotalKm += distanceDeltaKm;
      // Needle rotation formula matching prompt & dial markings (135° zero -> -135° max, 270° span)
      const startAngle = (135 * Math.PI) / 180;
      const angleRange = (270 * Math.PI) / 180;
      const maxSpeed = 160;
      speedDial.needlePivot.rotation.z = startAngle - Math.min(angleRange, (Math.max(0, speedKmh) / maxSpeed) * angleRange);
      rpmDial.needlePivot.rotation.z = startAngle - Math.min(angleRange, Math.max(0, Math.min(1, rpm01)) * angleRange);
      // Fuel & temp gentle realistic needles
      fuelDial.needlePivot.rotation.z = startAngle - angleRange * 0.72;
      tempDial.needlePivot.rotation.z = startAngle - angleRange * (0.48 + rpm01 * 0.14);

      // Steering wheel spins smoothly in exact sync (-180°..+180°)
      steeringWheelPivot.rotation.z = Math.max(-Math.PI, Math.min(Math.PI, (steerAngleRad / 0.56) * Math.PI));

      // Physical D/N/R gear lever & 4WD transfer case lever positions
      gearLeverPivot.rotation.x = gearMode === 'R' ? -0.34 : gearMode === 'N' ? -0.05 : 0.24;
      transferLeverPivot.rotation.x = driveMode === '4wd' ? -0.28 : 0.26;

      // Subtle slow parked/active wiper sweep when speed > 0 or occasional wipe? Keep crisp static-angled at rest
      const wipe = Math.sin(elapsedSec * 2.2);
      for (const w of wipers) {
        w.rotation.z = -0.58 + (speedKmh > 120 ? wipe * 0.45 : 0);
      }

      const gearLabel = gearMode === 'R' ? 'R' : gearMode === 'N' ? 'N' : `D${Math.max(1, autoGear)}`;
      bundle.updateOdometer(speedKmh, cockpit.odometerTotalKm, gearLabel, driveMode === '4wd');
    },
  };

  return {
    group,
    bodyGroup,
    frontLeftPivot,
    frontRightPivot,
    wheels: [flWheel, frWheel, rlWheel, rrWheel],
    ...lights,
    wheelRadius: wheelR,
    wheelPositions: {
      fl: { lx: -wheelX, lz: frontZ },
      fr: { lx: wheelX, lz: frontZ },
      rl: { lx: -wheelX, lz: rearZ },
      rr: { lx: wheelX, lz: rearZ },
    },
    turretPivot,
    isTracked: false,
    trackWidth: 0.42,
    cockpit,
  };
}
