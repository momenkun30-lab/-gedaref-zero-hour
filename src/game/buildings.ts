import * as THREE from 'three';
import { ARABIC_LABELS, Faction } from './worldLayout';
import { ProceduralTexturePack } from './textures';
import { createArabicSignboard, buildRadarDish, createVolumetricCone } from './models';
import { DestructionSystem } from './destructible';

export interface DoorController {
  id: string;
  pivot: THREE.Group;
  worldPos: THREE.Vector3;
  isOpen: boolean;
  openProgress: number;
  baseRotY: number;
  kind: 'hinged' | 'sliding';
  blockMinX?: number;
  blockMaxX?: number;
  blockMinZ?: number;
  blockMaxZ?: number;
  blockMinY?: number;
  blockMaxY?: number;
  leftLeaf?: THREE.Mesh;
  rightLeaf?: THREE.Mesh;
  closedLeftX?: number;
  closedRightX?: number;
  slideOffset?: number;
}

export interface ElevatorController {
  id: string;
  buildingNameAr: string;
  floors: number;
  floorHeight: number;
  baseWorldX: number;
  baseWorldY: number;
  baseWorldZ: number;
  cabinGroup: THREE.Group;
  leftDoor: THREE.Mesh;
  rightDoor: THREE.Mesh;
  currentFloor: number;
  targetFloor: number;
  currentLocalY: number;
  velocityY: number;
  doorOpen: number;
  moving: boolean;
  floorLabelsAr: string[];
  playerLockedInside: boolean;
  halfW: number;
  halfD: number;
}

export interface StairRamp {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  startY: number;
  endY: number;
  axis: 'x' | 'z'; // direction of ascent
  dir: 1 | -1;
}

export interface FloorSlab {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export interface BuildingCollisionData {
  nameAr: string;
  worldX: number;
  worldZ: number;
  width: number;
  depth: number;
  floors: number;
  floorHeight: number;
  slabs: FloorSlab[];
  stairs: StairRamp[];
  elevator?: ElevatorController;
  doors: DoorController[];
  rotors: THREE.Group[];
  roofY: number;
}

/**
 * Generates a genuinely enterable multi-story tactical building with:
 * - Solid floors with real rectangular stairwell cutouts (no slab clipping!)
 * - Multi-room interiors with hallways, baseboards, drop-ceiling grids, conduit pipes, vents & Arabic wall posters
 * - Room-matched furnishings (reception desk, HQ war-room table, desks+monitors+chairs, filing cabinets, blinking server racks, bunk beds, weapon racks, crates)
 * - True recessed framed hinged door assemblies (jambs, lintel, threshold sill, paneled PBR leaf, lever handle, escutcheon, hinges, glass slit, push bar) pivoting around the hinge edge with collision sync
 * - True 3D 180° U-turn switchback staircases (individual beveled concrete steps, yellow anti-slip nosing, steel stringers, mid-floor turn landing, brushed-steel handrails/balusters/newels, Arabic landing signs)
 * - Working animated elevator shaft with sliding steel doors + Arabic floor keypad metadata
 * - Modular destructible exterior front wall bays (4x3 sub-cells + exposed rebar)
 */
export function buildEnterableBuilding(
  parent: THREE.Group,
  texPack: ProceduralTexturePack,
  destruction: DestructionSystem,
  options: {
    id: string;
    nameAr: string;
    signTextAr: string;
    worldX: number;
    worldZ: number;
    width: number;
    depth: number;
    floors: number;
    floorHeight?: number;
    faction: Faction;
    isHQ?: boolean;
    hasElevator?: boolean;
  },
): BuildingCollisionData {
  const { id, nameAr, signTextAr, worldX, worldZ, width, depth, floors, faction, isHQ } = options;
  const floorHeight = options.floorHeight ?? 4.2;
  const roofY = floors * floorHeight;

  const group = new THREE.Group();
  group.position.set(worldX, 0, worldZ);
  parent.add(group);

  const slabs: FloorSlab[] = [];
  const stairs: StairRamp[] = [];
  const doors: DoorController[] = [];
  const rotors: THREE.Group[] = [];

  const concMat = new THREE.MeshStandardMaterial({
    color: faction === 'enemy' ? 0xbcb0a2 : 0xcfc7b8,
    map: texPack.concreteMap,
    bumpMap: texPack.concreteBump,
    bumpScale: 0.035,
    roughness: 0.88,
  });
  const concDarkMat = new THREE.MeshStandardMaterial({
    color: faction === 'enemy' ? 0x72675e : 0x7d766b,
    map: texPack.concreteMap,
    roughness: 0.92,
  });
  const interiorWallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.interiorWallMap,
    roughness: 0.9,
    metalness: 0.04,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0xf4f2ed,
    map: texPack.ceilingGridMap,
    roughness: 0.88,
  });
  const tileMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.tileFloorMap,
    roughness: isHQ ? 0.25 : 0.62,
    metalness: isHQ ? 0.2 : 0.05,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: faction === 'enemy' ? 0x5c2b26 : faction === 'friendly' ? 0x20403c : 0x4f4437,
    roughness: 0.52,
    metalness: 0.38,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: faction === 'enemy' ? 0xd94848 : faction === 'friendly' ? 0x22c5a6 : 0xd9a441,
    roughness: 0.45,
    metalness: 0.25,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x23272b,
    roughness: 0.38,
    metalness: 0.82,
  });
  const brushedSteelMat = new THREE.MeshStandardMaterial({
    color: 0xbac2c8,
    roughness: 0.28,
    metalness: 0.9,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    metalness: 0.88,
    roughness: 0.24,
  });
  const yellowNosingMat = new THREE.MeshStandardMaterial({
    color: 0xe5b82e,
    roughness: 0.68,
    metalness: 0.08,
  });
  const doorSteelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.doorSteelMap,
    bumpMap: texPack.doorBump,
    bumpScale: 0.025,
    roughness: 0.5,
    metalness: 0.62,
  });
  const doorWoodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.doorWoodMap,
    bumpMap: texPack.doorBump,
    bumpScale: 0.022,
    roughness: 0.66,
    metalness: 0.1,
  });
  const posterMat = new THREE.MeshStandardMaterial({
    map: texPack.wallMapPosterMap,
    roughness: 0.72,
  });
  const windowGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1c26,
    emissive: faction === 'enemy' ? 0x221010 : 0x162228,
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.42,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const litWindowGlassMat = new THREE.MeshPhysicalMaterial({
    color: faction === 'enemy' ? 0x3b1814 : 0x2b2418,
    emissive: faction === 'enemy' ? 0xff6b4a : 0xffc978,
    emissiveIntensity: 1.95,
    roughness: 0.16,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    toneMapped: false,
  });
  const furnitureMat = new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.72 });
  const cabinetMat = new THREE.MeshStandardMaterial({ color: 0x5c636a, roughness: 0.54, metalness: 0.55 });
  const bunkMat = new THREE.MeshStandardMaterial({ color: 0x4e5948, roughness: 0.85 });
  const crateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.woodCrateMap,
    roughness: 0.88,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.radarScreenMap,
    emissive: 0xffffff,
    emissiveMap: texPack.radarScreenMap,
    emissiveIntensity: 1.75,
    roughness: 0.28,
    toneMapped: false,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0x28221a,
    emissive: 0xffe6b0,
    emissiveIntensity: 2.5,
    roughness: 0.2,
    toneMapped: false,
  });
  const serverLedOnMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const serverLedCyanMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const serverLedRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const redSafetyMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.42, metalness: 0.25 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: 0xd8d0be, roughness: 0.92 });
  const glassCounterMat = new THREE.MeshPhysicalMaterial({
    color: 0x9ec8d9,
    transparent: true,
    opacity: 0.32,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const cageMat = new THREE.MeshStandardMaterial({
    color: 0x363b40,
    roughness: 0.55,
    metalness: 0.72,
    transparent: true,
    opacity: 0.48,
    wireframe: true,
  });
  const bookColors = [0x6e2c2b, 0x2f4e45, 0x384d68, 0x8a6b32, 0x4b4238];
  const whitePlasticMat = new THREE.MeshStandardMaterial({ color: 0xdcd9d0, roughness: 0.48 });
  const coolerBlueMat = new THREE.MeshPhysicalMaterial({
    color: 0x4ea8de,
    transparent: true,
    opacity: 0.68,
    roughness: 0.12,
    clearcoat: 1.0,
  });
  const acUnitMat = new THREE.MeshStandardMaterial({ color: 0xd6d2c8, roughness: 0.55, metalness: 0.18 });

  // Stairwell footprint (180° U-turn switchback on the right interior side +X)
  const stairWellW = 4.2;
  const stairWellMinX = width / 2 - stairWellW - 0.5;
  const stairWellMaxX = width / 2 - 0.4;
  const stairLandingDepth = 1.95;
  const stairRun = Math.min(4.2, Math.max(3.3, depth * 0.28));
  const stairFrontZ = stairRun * 0.52;
  const landingFrontZ = stairFrontZ - stairRun;
  const stairWellMinZ = landingFrontZ - stairLandingDepth;
  const stairWellMaxZ = stairFrontZ + 0.35;
  const innerFlightX = stairWellMinX + 1.05;
  const outerFlightX = stairWellMaxX - 1.05;
  const flightWidth = 1.76;

  // Helper: real 3D recessed window module
  let winIdx = 0;
  const addRecessedWindow = (
    px: number,
    py: number,
    pz: number,
    winW: number,
    winH: number,
    rotY: number,
  ) => {
    const wg = new THREE.Group();
    wg.position.set(px, py, pz);
    wg.rotation.y = rotY;
    const recess = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.24), darkMetalMat);
    recess.position.z = -0.08;
    wg.add(recess);
    const isLit = (winIdx * 7 + Math.round(Math.abs(px + py))) % 5 < 2;
    winIdx++;
    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(winW - 0.18, winH - 0.18, 0.06),
      isLit ? litWindowGlassMat : windowGlassMat,
    );
    pane.position.z = 0.06;
    wg.add(pane);
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, winH - 0.12, 0.1), darkMetalMat);
    vBar.position.z = 0.11;
    wg.add(vBar);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.12, 0.08, 0.1), darkMetalMat);
    hBar.position.set(0, winH * 0.18, 0.11);
    wg.add(hBar);
    // Horizontal interior mini-blinds
    for (let b = 0; b < 3; b++) {
      const blind = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.24, 0.04, 0.06), cabinetMat);
      blind.position.set(0, winH * 0.28 - b * 0.14, 0.09);
      wg.add(blind);
    }
    for (const sx of [-winW / 2 - 0.09, winW / 2 + 0.09]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, winH + 0.24, 0.42), concDarkMat);
      fin.position.set(sx, 0, 0.12);
      wg.add(fin);
    }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.46, 0.18, 0.56), concDarkMat);
    sill.position.set(0, -winH / 2 - 0.09, 0.18);
    sill.castShadow = true;
    wg.add(sill);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.46, 0.22, 0.68), concDarkMat);
    hood.position.set(0, winH / 2 + 0.11, 0.24);
    hood.castShadow = true;
    wg.add(hood);
    group.add(wg);
  };

  // Helper: True Framed Hinged Door Assembly pivoting cleanly on its hinge edge
  const addFramedDoor = (
    doorId: string,
    cx: number,
    cy: number,
    cz: number,
    doorW: number,
    doorH: number,
    rotY: number,
    mat: THREE.MeshStandardMaterial,
    startOpen: boolean,
  ) => {
    const frameGroup = new THREE.Group();
    frameGroup.position.set(cx, cy, cz);
    frameGroup.rotation.y = rotY;
    group.add(frameGroup);

    // Raised brushed-steel floor threshold sill anchored across wall opening
    const sill = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.36, 0.08, 0.56), brushedSteelMat);
    sill.position.set(0, 0.04, 0);
    frameGroup.add(sill);

    // Thick architectural side jambs + chamfered outer/inner metal casing trim (Image 2 cross-section)
    for (const sx of [-doorW / 2 - 0.1, doorW / 2 + 0.1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.2, doorH + 0.2, 0.52), darkMetalMat);
      jamb.position.set(sx, doorH / 2 + 0.04, 0);
      frameGroup.add(jamb);
      for (const czTrim of [-0.27, 0.27]) {
        const casing = new THREE.Mesh(new THREE.BoxGeometry(0.11, doorH + 0.28, 0.06), concDarkMat);
        casing.position.set(sx + Math.sign(sx) * 0.05, doorH / 2 + 0.04, czTrim);
        frameGroup.add(casing);
      }
    }
    // Overhead lintel header + casing band
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.44, 0.22, 0.54), darkMetalMat);
    lintel.position.set(0, doorH + 0.15, 0);
    frameGroup.add(lintel);
    for (const czTrim of [-0.27, 0.27]) {
      const topCasing = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.56, 0.12, 0.06), concDarkMat);
      topCasing.position.set(0, doorH + 0.22, czTrim);
      frameGroup.add(topCasing);
    }

    // Hinge-edge pivot (left edge at local -doorW/2 — door swings cleanly around real hinges!)
    const pivot = new THREE.Group();
    pivot.position.set(-doorW / 2, 0.06, 0);
    frameGroup.add(pivot);

    // Heavy paneled leaf
    const leafW = doorW - 0.08;
    const leafH = doorH - 0.04;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 0.12), mat);
    leaf.position.set(leafW / 2, leafH / 2, 0);
    leaf.castShadow = true;
    pivot.add(leaf);

    const isSteelDoor = mat === doorSteelMat;
    if (isSteelDoor) {
      // Armored Olive Steel HQ / Security Door: glass vision slit, riveted frame trim, red emergency push bar & hydraulic closer
      const slit = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.46, leafW * 0.28), 0.56, 0.16), windowGlassMat);
      slit.position.set(leafW * 0.58, doorH * 0.69, 0);
      pivot.add(slit);
      const slitTrim = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.56, leafW * 0.34), 0.66, 0.135), darkMetalMat);
      slitTrim.position.set(leafW * 0.58, doorH * 0.69, 0);
      pivot.add(slitTrim);
      // Horizontal chrome + red emergency panic push bar
      const pushRail = new THREE.Mesh(new THREE.BoxGeometry(leafW * 0.68, 0.055, 0.055), brushedSteelMat);
      pushRail.position.set(leafW * 0.48, 1.04, -0.09);
      pivot.add(pushRail);
      const redBar = new THREE.Mesh(new THREE.BoxGeometry(leafW * 0.46, 0.062, 0.062), redSafetyMat);
      redBar.position.set(leafW * 0.48, 1.04, -0.105);
      pivot.add(redBar);
      // Overhead door closer box + articulated arm
      const closer = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.1), darkMetalMat);
      closer.position.set(0.28, leafH - 0.12, -0.09);
      pivot.add(closer);
      const closerArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.028, 0.03), brushedSteelMat);
      closerArm.position.set(0.18, leafH - 0.03, -0.13);
      closerArm.rotation.z = -0.32;
      pivot.add(closerArm);
    } else {
      // Interior Wooden Office Door: raised 2-panel beveled molding
      for (const [py, ph] of [[0.62, 0.72], [1.62, 0.86]]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(leafW * 0.68, ph, 0.145), furnitureMat);
        panel.position.set(leafW / 2, py, 0);
        pivot.add(panel);
      }
    }

    // 3 visible metallic barrel hinges along hinge edge
    for (const hy of [0.35, doorH * 0.5, doorH - 0.35]) {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.16, 8), brushedSteelMat);
      hinge.position.set(0.02, hy, 0.07);
      pivot.add(hinge);
    }

    // Matte-steel lever handle + lock escutcheon plate
    const esc = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.16), brushedSteelMat);
    esc.position.set(leafW - 0.22, 1.08, 0);
    pivot.add(esc);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.28), brassMat);
    lever.position.set(leafW - 0.26, 1.12, 0.03);
    pivot.add(lever);

    const openProgress = startOpen ? 0.88 : 0;
    pivot.rotation.y = openProgress * (Math.PI * 0.56);

    // Export world-space blocker box when door is closed
    const cos = Math.abs(Math.cos(rotY));
    const hx = cos > 0.5 ? doorW / 2 : 0.3;
    const hz = cos > 0.5 ? 0.3 : doorW / 2;

    doors.push({
      id: doorId,
      pivot,
      worldPos: new THREE.Vector3(worldX + cx, cy + doorH / 2, worldZ + cz),
      isOpen: startOpen,
      openProgress,
      baseRotY: 0,
      kind: 'hinged',
      blockMinX: worldX + cx - hx,
      blockMaxX: worldX + cx + hx,
      blockMinZ: worldZ + cz - hz,
      blockMaxZ: worldZ + cz + hz,
      blockMinY: cy - 0.1,
      blockMaxY: cy + doorH,
    });
  };

  // Helper: add a split floor slab rectangle (records both mesh & collision FloorSlab)
  const addSlabRect = (minX: number, maxX: number, minZ: number, maxZ: number, y: number, mat: THREE.MeshStandardMaterial) => {
    const rw = maxX - minX;
    const rd = maxZ - minZ;
    if (rw <= 0.12 || rd <= 0.12) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.28, rd), mat);
    m.position.set((minX + maxX) / 2, y - 0.14, (minZ + maxZ) / 2);
    m.receiveShadow = true;
    group.add(m);
    slabs.push({
      minX: worldX + minX,
      maxX: worldX + maxX,
      minZ: worldZ + minZ,
      maxZ: worldZ + maxZ,
      y,
    });
  };

  // Helper: add a chair & desk workstation
  const addWorkstation = (dx: number, y: number, dz: number, rotY = 0) => {
    const wg = new THREE.Group();
    wg.position.set(dx, y, dz);
    wg.rotation.y = rotY;
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.9), furnitureMat);
    deskTop.position.set(0, 0.78, 0);
    wg.add(deskTop);
    for (const lx of [-0.95, 0.95]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.76, 0.8), darkMetalMat);
      leg.position.set(lx, 0.38, 0);
      wg.add(leg);
    }
    // Angled monitor & keyboard
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.46, 0.06), screenMat);
    mon.position.set(0, 1.12, -0.24);
    wg.add(mon);
    const monStand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.14), darkMetalMat);
    monStand.position.set(0, 0.88, -0.24);
    wg.add(monStand);
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.2), darkMetalMat);
    kb.position.set(0, 0.835, 0.18);
    wg.add(kb);
    // Swivel chair
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.5), cabinetMat);
    seat.position.set(0, 0.48, 0.78);
    wg.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.58, 0.08), cabinetMat);
    back.position.set(0, 0.78, 1.0);
    wg.add(back);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.44, 6), brushedSteelMat);
    base.position.set(0, 0.22, 0.78);
    wg.add(base);
    group.add(wg);
  };

  // Perimeter dark concrete foundation plinth skirt
  for (const [px, pz, pw, pd] of [
    [0, -depth / 2 - 0.18, width + 1.2, 0.72],
    [0, depth / 2 + 0.18, width + 1.2, 0.72],
    [-width / 2 - 0.18, 0, 0.72, depth],
    [width / 2 + 0.18, 0, 0.72, depth],
  ]) {
    if (pz > 0) {
      const sideW = (width + 1.2 - 3.6) / 2;
      for (const sgn of [-1, 1]) {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(sideW, 0.36, 0.72), concDarkMat);
        seg.position.set(sgn * (1.8 + sideW / 2), 0.18, pz);
        seg.receiveShadow = true;
        seg.castShadow = true;
        group.add(seg);
      }
      continue;
    }
    const seg = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.36, pd), concDarkMat);
    seg.position.set(px, 0.18, pz);
    seg.receiveShadow = true;
    seg.castShadow = true;
    group.add(seg);
  }

  // Ground slab + upper floors with stairwell cutouts + roof
  for (let f = 0; f <= floors; f++) {
    const y = f * floorHeight;
    const slabMat = f === 0 ? tileMat : concMat;
    if (f === 0) {
      addSlabRect(-width / 2, width / 2, -depth / 2, depth / 2, y, slabMat);
    } else {
      // Split floor slab into 4 rectangles around the stairwell opening (clean open hole!)
      addSlabRect(-width / 2, stairWellMinX, -depth / 2, depth / 2, y, slabMat);
      addSlabRect(stairWellMaxX, width / 2, -depth / 2, depth / 2, y, slabMat);
      addSlabRect(stairWellMinX, stairWellMaxX, -depth / 2, stairWellMinZ, y, slabMat);
      addSlabRect(stairWellMinX, stairWellMaxX, stairWellMaxZ, depth / 2, y, slabMat);

      // Protruding floor slab belt cornice wrapping all 4 sides
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(width + 0.85, 0.34, depth + 0.85), concDarkMat);
      ledge.position.set(0, y - 0.1, 0);
      ledge.castShadow = true;
      ledge.receiveShadow = true;
      group.add(ledge);

      // Safety guardrail around the stairwell opening edge on upper floor
      for (const [rx, rz, rw, rd] of [
        [stairWellMinX, (stairWellMinZ + stairWellMaxZ) / 2, 0.08, stairWellMaxZ - stairWellMinZ],
        [(stairWellMinX + stairWellMaxX) / 2, stairWellMinZ, stairWellMaxX - stairWellMinX, 0.08],
      ]) {
        const railBar = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.08, rd), brushedSteelMat);
        railBar.position.set(rx, y + 1.0, rz);
        group.add(railBar);
        const railMid = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.05, rd), brushedSteelMat);
        railMid.position.set(rx, y + 0.55, rz);
        group.add(railMid);
      }
      // Corner newel posts
      for (const [nx, nz] of [
        [stairWellMinX, stairWellMinZ],
        [stairWellMinX, stairWellMaxZ],
        [stairWellMaxX, stairWellMinZ],
      ]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.06, 0.12), brushedSteelMat);
        post.position.set(nx, y + 0.53, nz);
        group.add(post);
      }
    }

    // Interior walls, rooms, drop ceiling, furnishings & 3D U-turn staircase (skip roof)
    if (f < floors) {
      // Dropped ceiling grid panels (excluding stairwell cutout)
      const ceilY = y + floorHeight - 0.28;
      const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(stairWellMinX + width / 2, depth - 0.4), ceilingMat);
      ceilMesh.rotation.x = Math.PI / 2;
      ceilMesh.position.set((-width / 2 + stairWellMinX) / 2, ceilY, 0);
      group.add(ceilMesh);

      // Recessed fluorescent ceiling fixtures + conduit pipe & HVAC vent
      for (const fx of [-width * 0.22, width * 0.06]) {
        for (const fz of [-depth * 0.2, depth * 0.18]) {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.45), lampMat);
          strip.position.set(fx, ceilY - 0.04, fz);
          group.add(strip);
        }
      }
      const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, depth - 2, 6), brushedSteelMat);
      conduit.rotation.x = Math.PI / 2;
      conduit.position.set(-width * 0.08, ceilY - 0.16, 0);
      group.add(conduit);
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.95), cabinetMat);
      vent.position.set(0.2, ceilY - 0.08, -depth * 0.08);
      group.add(vent);

      // Interior room divider partitions (ops/office wall + hallway opening with framed interior door)
      const partX = -width * 0.04;
      const partZ = -0.3;
      const partW = stairWellMinX - (-width / 2 + 0.5);
      // Horizontal partition dividing north Ops Room from south Lobby/Hallway
      const segLeftW = partW * 0.42;
      const segLeft = new THREE.Mesh(new THREE.BoxGeometry(segLeftW, floorHeight - 0.4, 0.24), interiorWallMat);
      segLeft.position.set(-width / 2 + 0.5 + segLeftW / 2, y + (floorHeight - 0.4) / 2, partZ);
      group.add(segLeft);
      const segRightW = partW * 0.26;
      const segRight = new THREE.Mesh(new THREE.BoxGeometry(segRightW, floorHeight - 0.4, 0.24), interiorWallMat);
      segRight.position.set(stairWellMinX - segRightW / 2, y + (floorHeight - 0.4) / 2, partZ);
      group.add(segRight);
      // Baseboard trim along partition
      const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(segLeftW, 0.18, 0.28), darkMetalMat);
      baseTrim.position.set(-width / 2 + 0.5 + segLeftW / 2, y + 0.09, partZ);
      group.add(baseTrim);

      // Interior framed wooden door connecting hallway to Ops Room
      const intDoorX = partX - 0.3;
      addFramedDoor(`${id}-f${f}-intdoor`, intDoorX, y, partZ, 1.55, 2.45, 0, doorWoodMat, true);

      // Framed Arabic wall map/poster on the partition facing lobby
      const poster = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), posterMat);
      poster.position.set(-width * 0.28, y + 1.9, partZ + 0.15);
      group.add(poster);

      // Room-matched furnishings per floor (Image 2: War-Room, Office/Lobby, Barracks/Armory)
      if (f === 0) {
        // Lobby reception desk behind partial glass divider window
        const rec = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.06, 0.85), trimMat);
        rec.position.set(-width * 0.18, y + 0.53, depth * 0.26);
        group.add(rec);
        const recTop = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.08, 0.96), furnitureMat);
        recTop.position.set(-width * 0.18, y + 1.09, depth * 0.26);
        group.add(recTop);
        const recGlass = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.92, 0.06), glassCounterMat);
        recGlass.position.set(-width * 0.18, y + 1.58, depth * 0.26 + 0.36);
        group.add(recGlass);

        // Waiting-row chairs via THREE.InstancedMesh (Image 2 Lobby)
        const chairGeo = new THREE.BoxGeometry(0.52, 0.48, 0.48);
        const chairInst = new THREE.InstancedMesh(chairGeo, cabinetMat, 4);
        const dummy = new THREE.Object3D();
        for (let ci = 0; ci < 4; ci++) {
          dummy.position.set(width * 0.04 + ci * 0.72, y + 0.36, depth * 0.36);
          dummy.rotation.set(0, Math.PI, 0);
          dummy.updateMatrix();
          chairInst.setMatrixAt(ci, dummy.matrix);
        }
        chairInst.instanceMatrix.needsUpdate = true;
        group.add(chairInst);

        // Water cooler next to lobby alcove
        const coolerBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.98, 0.42), whitePlasticMat);
        coolerBase.position.set(stairWellMinX - 0.72, y + 0.49, depth * 0.14);
        group.add(coolerBase);
        const coolerJug = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.46, 10), coolerBlueMat);
        coolerJug.position.set(stairWellMinX - 0.72, y + 1.2, depth * 0.14);
        group.add(coolerJug);

        // Wall-mounted red fire extinguisher (Image 2 Modular Prop!)
        const extCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.48, 10), redSafetyMat);
        extCyl.position.set(stairWellMinX - 0.35, y + 0.96, partZ + 0.22);
        group.add(extCyl);
        const extNoz = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.12, 8), darkMetalMat);
        extNoz.position.set(stairWellMinX - 0.35, y + 1.24, partZ + 0.22);
        group.add(extNoz);

        // Stacked wooden & olive ammo supply crates inside side alcove
        for (let c = 0; c < 2; c++) {
          const crate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.92), crateMat);
          crate.position.set(stairWellMinX - 1.05, y + 0.46 + c * 0.92, depth * 0.32);
          group.add(crate);
        }

        // Warm interior fill light so HQ/office rooms are richly lit even in "جوال" mode
        if (isHQ) {
          const warmFill = new THREE.PointLight(0xffebd0, 1.35, Math.max(width, depth) * 1.15, 1.6);
          warmFill.position.set(-width * 0.14, y + floorHeight - 0.85, 0);
          group.add(warmFill);
        }
      }

      if (isHQ && f <= 1) {
        // HQ War-Room: illuminated glowing Arabic tactical map table + briefing podium + wall radar displays (Image 2!)
        const tableBase = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.62, 1.85), darkMetalMat);
        tableBase.position.set(-width * 0.14, y + 0.31, -depth * 0.24);
        group.add(tableBase);
        const tableRim = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.18, 2.25), cabinetMat);
        tableRim.position.set(-width * 0.14, y + 0.72, -depth * 0.24);
        group.add(tableRim);
        const mapTop = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 1.82), screenMat);
        mapTop.rotation.x = -Math.PI / 2;
        mapTop.position.set(-width * 0.14, y + 0.825, -depth * 0.24);
        group.add(mapTop);
        // Briefing podium
        const podium = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.18, 0.56), furnitureMat);
        podium.position.set(-width * 0.14 + 2.55, y + 0.59, -depth * 0.24 + 0.4);
        group.add(podium);
        // Wall-mounted dual digital Arabic radar displays
        for (const rOff of [-1.8, 1.8]) {
          const wallMon = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.35, 0.12), screenMat);
          wallMon.position.set(-width * 0.12 + rOff, y + 2.55, -depth / 2 + 0.48);
          group.add(wallMon);
        }
        // Bookshelf with colorful spines along left office wall
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.1, 0.45), furnitureMat);
        shelf.position.set(-width / 2 + 0.72, y + 1.05, -depth * 0.08);
        group.add(shelf);
        for (let bi = 0; bi < 5; bi++) {
          const book = new THREE.Mesh(
            new THREE.BoxGeometry(0.2, 0.34, 0.32),
            new THREE.MeshStandardMaterial({ color: bookColors[bi % bookColors.length], roughness: 0.8 }),
          );
          book.position.set(-width / 2 + 0.72 + (bi - 2) * 0.24, y + 1.48, -depth * 0.08 + 0.08);
          group.add(book);
        }
      } else {
        // Military Barracks & Armory (Image 2): double steel bunks w/ olive blankets & pillows, vented lockers & caged rifle rack!
        for (let bi = 0; bi < 2; bi++) {
          const bx = -width * 0.3 + bi * 2.25;
          for (const [px, pz] of [[-0.5, -1.0], [0.5, -1.0], [-0.5, 1.0], [0.5, 1.0]]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.92, 0.06), darkMetalMat);
            post.position.set(bx + px, y + 0.96, -depth * 0.24 + pz);
            group.add(post);
          }
          for (const my of [0.55, 1.5]) {
            const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.18, 1.98), bunkMat);
            mattress.position.set(bx, y + my, -depth * 0.24);
            group.add(mattress);
            const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.38), pillowMat);
            pillow.position.set(bx, y + my + 0.12, -depth * 0.24 - 0.72);
            group.add(pillow);
          }
          // Olive footlocker
          const footlocker = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.42, 0.48), bunkMat);
          footlocker.position.set(bx, y + 0.21, -depth * 0.06);
          group.add(footlocker);
        }
        // Vented metal lockers row via THREE.InstancedMesh
        const lockerGeo = new THREE.BoxGeometry(0.58, 2.05, 0.56);
        const lockerInst = new THREE.InstancedMesh(lockerGeo, cabinetMat, 4);
        const lDummy = new THREE.Object3D();
        for (let li = 0; li < 4; li++) {
          lDummy.position.set(-width / 2 + 0.75, y + 1.025, -depth * 0.38 + li * 0.64);
          lDummy.rotation.set(0, 0, 0);
          lDummy.updateMatrix();
          lockerInst.setMatrixAt(li, lDummy.matrix);
        }
        lockerInst.instanceMatrix.needsUpdate = true;
        group.add(lockerInst);
        // Mesh security cage enclosing wall-mounted rifle rack
        const cage = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 1.8), cageMat);
        cage.position.set(stairWellMinX - 1.55, y + 1.3, -depth * 0.3);
        group.add(cage);
        for (let ri = 0; ri < 4; ri++) {
          const rifleBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.1), darkMetalMat);
          rifleBar.position.set(stairWellMinX - 2.4 + ri * 0.52, y + 1.3, -depth * 0.4);
          group.add(rifleBar);
        }
      }

      // Detailed office desks + angled monitors + keyboards + swivel chairs
      addWorkstation(-width * 0.32, y, depth * 0.14, Math.PI / 2);
      // Wall-mounted AC split unit (Image 2 Modular Prop!)
      const wallAc = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 0.28), acUnitMat);
      wallAc.position.set(-width * 0.1, y + floorHeight - 0.85, -depth / 2 + 0.56);
      group.add(wallAc);
      // Wall clock above ops board
      const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 16), whitePlasticMat);
      clock.rotation.x = Math.PI / 2;
      clock.position.set(-width * 0.32, y + 2.85, -depth / 2 + 0.48);
      group.add(clock);
      // Filing cabinets
      for (let fc = 0; fc < 2; fc++) {
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.55, 0.62), cabinetMat);
        cab.position.set(-width * 0.42 + fc * 0.82, y + 0.78, -depth * 0.42);
        group.add(cab);
      }
      // Volumetric daylight shaft streaming softly through left side window into interior
      const winShaft = createVolumetricCone(0xfff0c8, 0.65, 2.6, 5.2, 0.065, {
        kind: 'skylight',
        fresnelPower: 1.9,
        verticalPower: 1.55,
        dustStrength: 0.25,
        maxDist: 180,
      });
      winShaft.position.set(-width / 2 + 1.25, y + floorHeight * 0.45, -depth * 0.18);
      winShaft.rotation.z = -1.08;
      group.add(winShaft);
      // Server racks with blinking LED strips
      const rack = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.35, 0.82), darkMetalMat);
      rack.position.set(stairWellMinX - 1.1, y + 1.18, -depth * 0.42);
      group.add(rack);
      for (let li = 0; li < 4; li++) {
        const led = new THREE.Mesh(
          new THREE.BoxGeometry(0.8, 0.06, 0.04),
          li === 0 ? serverLedCyanMat : li === 3 ? serverLedRedMat : serverLedOnMat,
        );
        led.position.set(stairWellMinX - 1.1, y + 0.7 + li * 0.45, -depth * 0.42 + 0.42);
        group.add(led);
      }

      // Heavy Corner Structural Pilasters + Vertical Faction Accent Strip
      for (const [px, pz] of [
        [-width / 2 + 0.22, -depth / 2 + 0.22],
        [width / 2 - 0.22, -depth / 2 + 0.22],
        [-width / 2 + 0.22, depth / 2 - 0.22],
        [width / 2 - 0.22, depth / 2 - 0.22],
      ]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(1.15, floorHeight + 0.05, 1.15), concDarkMat);
        col.position.set(px, y + floorHeight / 2, pz);
        col.castShadow = true;
        col.receiveShadow = true;
        group.add(col);
      }
      if (isHQ) {
        for (const sx of [-width / 2 + 0.02, width / 2 - 0.02]) {
          const stripAcc = new THREE.Mesh(new THREE.BoxGeometry(0.16, floorHeight * 0.88, 0.28), accentMat);
          stripAcc.position.set(sx, y + floorHeight / 2, depth / 2 + 0.32);
          group.add(stripAcc);
        }
      }

      // Exterior walls (left, right, back, front)
      const sideH = floorHeight - 0.3;
      const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.42, sideH, depth), concMat);
      leftWall.position.set(-width / 2 + 0.21, y + sideH / 2, 0);
      leftWall.castShadow = true;
      leftWall.receiveShadow = true;
      group.add(leftWall);

      const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.42, sideH, depth), concMat);
      rightWall.position.set(width / 2 - 0.21, y + sideH / 2, 0);
      rightWall.castShadow = true;
      rightWall.receiveShadow = true;
      group.add(rightWall);

      // Side 3D recessed windows
      const sideWinCount = Math.max(2, Math.floor(depth / 5.4));
      for (let wi = 0; wi < sideWinCount; wi++) {
        const wz = -depth * 0.32 + (wi / Math.max(1, sideWinCount - 1)) * (depth * 0.64);
        addRecessedWindow(-width / 2 - 0.02, y + floorHeight * 0.54, wz, 2.35, 1.85, -Math.PI / 2);
        addRecessedWindow(width / 2 + 0.02, y + floorHeight * 0.54, wz, 2.35, 1.85, Math.PI / 2);
      }

      // Back wall
      if (f === 0) {
        const bayW = Math.min(6, width / 3);
        destruction.addDestructibleWallBay(group, 0, y, -depth / 2 + 0.21, bayW, sideH, 0.38, 0, worldX, worldZ);
        const bwSideW = (width - bayW) / 2;
        if (bwSideW > 0.5) {
          for (const side of [-1, 1]) {
            const seg = new THREE.Mesh(new THREE.BoxGeometry(bwSideW, sideH, 0.38), concMat);
            seg.position.set(side * (bayW / 2 + bwSideW / 2), y + sideH / 2, -depth / 2 + 0.21);
            group.add(seg);
          }
        }
      } else {
        const backWall = new THREE.Mesh(new THREE.BoxGeometry(width, sideH, 0.42), concMat);
        backWall.position.set(0, y + sideH / 2, -depth / 2 + 0.21);
        group.add(backWall);
        const bwWins = Math.max(3, Math.floor(width / 5.2));
        for (let wi = 0; wi < bwWins; wi++) {
          const wx = -width * 0.36 + (wi / Math.max(1, bwWins - 1)) * (width * 0.72);
          addRecessedWindow(wx, y + floorHeight * 0.54, -depth / 2 - 0.02, 2.5, 1.85, Math.PI);
        }
      }

      // Front wall (+Z): framed hinged entrance door on ground floor + destructible flanking bays
      if (f === 0) {
        const doorW = 3.1;
        const flankW = (width - doorW) / 2;
        destruction.addDestructibleWallBay(
          group,
          -(doorW / 2 + flankW / 2),
          y,
          depth / 2 - 0.21,
          Math.max(4, flankW - 0.4),
          sideH,
          0.4,
          0,
          worldX,
          worldZ,
        );
        destruction.addDestructibleWallBay(
          group,
          doorW / 2 + flankW / 2,
          y,
          depth / 2 - 0.21,
          Math.max(4, flankW - 0.4),
          sideH,
          0.4,
          0,
          worldX,
          worldZ,
        );

        destruction.addProp(
          group,
          'glass',
          -(doorW / 2 + 1.2),
          y + 2.1,
          depth / 2 + 0.05,
          1.4,
          1.6,
          0.08,
          worldX,
          worldZ,
          `${id}-gl`,
        );

        // True framed armored steel main entrance door (pivots cleanly on hinge edge)
        addFramedDoor(`${id}-door-main`, 0, y, depth / 2 - 0.16, doorW, 2.98, 0, doorSteelMat, true);
      } else {
        const frontUpper = new THREE.Mesh(new THREE.BoxGeometry(width, sideH, 0.44), concMat);
        frontUpper.position.set(0, y + sideH / 2, depth / 2 - 0.22);
        frontUpper.castShadow = true;
        frontUpper.receiveShadow = true;
        group.add(frontUpper);

        const winCols = Math.max(3, Math.floor((width - 3.6) / 4.2));
        const spanW = width - 4.4;
        for (let wc = 0; wc < winCols; wc++) {
          const wx = -spanW / 2 + (wc / Math.max(1, winCols - 1)) * spanW;
          addRecessedWindow(wx, y + floorHeight * 0.54, depth / 2 + 0.02, 2.55, 1.92, 0);
        }
        if (isHQ) {
          const finStrip = new THREE.Mesh(new THREE.BoxGeometry(width - 1.2, 0.14, 0.72), trimMat);
          finStrip.position.set(0, y + floorHeight * 0.84, depth / 2 + 0.28);
          group.add(finStrip);
        }
      }

      // === TRUE 3D 180° U-TURN SWITCHBACK STAIRCASE (Flight 1 up -> Mid-Landing -> Flight 2 up) ===
      const halfH = floorHeight / 2;
      const stepsPerFlight = 12;
      const riserH = halfH / stepsPerFlight;
      const treadD = stairRun / stepsPerFlight;
      const stairDiagLen = Math.hypot(stairRun, halfH);
      const stairPitch = Math.atan2(halfH, stairRun);

      // Flight 1 (inner X, ascending from stairFrontZ toward landingFrontZ: dir = -1)
      for (let s = 0; s < stepsPerFlight; s++) {
        const sz = stairFrontZ - (s + 0.5) * treadD;
        const sy = y + (s + 0.5) * riserH;
        const step = new THREE.Mesh(new THREE.BoxGeometry(flightWidth, riserH, treadD + 0.04), concMat);
        step.position.set(innerFlightX, sy, sz);
        step.receiveShadow = true;
        group.add(step);
        // Yellow anti-slip nosing strip
        const nosing = new THREE.Mesh(new THREE.BoxGeometry(flightWidth - 0.06, 0.032, 0.055), yellowNosingMat);
        nosing.position.set(innerFlightX, y + (s + 1) * riserH + 0.01, stairFrontZ - s * treadD - 0.02);
        group.add(nosing);
      }
      // Heavy steel side stringers + handrail + balusters for Flight 1
      for (const sxOff of [-flightWidth / 2 - 0.05, flightWidth / 2 + 0.05]) {
        const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, stairDiagLen), darkMetalMat);
        stringer.position.set(innerFlightX + sxOff, y + halfH / 2 - 0.05, (stairFrontZ + landingFrontZ) / 2);
        stringer.rotation.x = stairPitch;
        group.add(stringer);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, stairDiagLen + 0.2), brushedSteelMat);
        rail.position.set(innerFlightX + sxOff, y + halfH / 2 + 0.96, (stairFrontZ + landingFrontZ) / 2);
        rail.rotation.x = stairPitch;
        group.add(rail);
        for (let b = 0; b <= 4; b++) {
          const bt = b / 4;
          const bal = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.96, 0.045), brushedSteelMat);
          bal.position.set(innerFlightX + sxOff, y + bt * halfH + 0.48, stairFrontZ - bt * stairRun);
          group.add(bal);
        }
      }

      // Flat mid-floor turn landing slab
      const landMidZ = landingFrontZ - stairLandingDepth / 2;
      const landingMesh = new THREE.Mesh(new THREE.BoxGeometry(stairWellW, 0.24, stairLandingDepth), concDarkMat);
      landingMesh.position.set((stairWellMinX + stairWellMaxX) / 2, y + halfH - 0.12, landMidZ);
      landingMesh.receiveShadow = true;
      group.add(landingMesh);
      slabs.push({
        minX: worldX + stairWellMinX,
        maxX: worldX + stairWellMaxX,
        minZ: worldZ + stairWellMinZ,
        maxZ: worldZ + landingFrontZ + 0.05,
        y: y + halfH,
      });
      // Back landing safety railing
      const landRail = new THREE.Mesh(new THREE.BoxGeometry(stairWellW - 0.1, 0.06, 0.06), brushedSteelMat);
      landRail.position.set((stairWellMinX + stairWellMaxX) / 2, y + halfH + 0.96, stairWellMinZ + 0.1);
      group.add(landRail);

      // Flight 2 (outer X, ascending from landingFrontZ toward stairFrontZ: dir = +1)
      for (let s = 0; s < stepsPerFlight; s++) {
        const sz = landingFrontZ + (s + 0.5) * treadD;
        const sy = y + halfH + (s + 0.5) * riserH;
        const step = new THREE.Mesh(new THREE.BoxGeometry(flightWidth, riserH, treadD + 0.04), concMat);
        step.position.set(outerFlightX, sy, sz);
        step.receiveShadow = true;
        group.add(step);
        const nosing = new THREE.Mesh(new THREE.BoxGeometry(flightWidth - 0.06, 0.032, 0.055), yellowNosingMat);
        nosing.position.set(outerFlightX, y + halfH + (s + 1) * riserH + 0.01, landingFrontZ + s * treadD + 0.02);
        group.add(nosing);
      }
      for (const sxOff of [-flightWidth / 2 - 0.05, flightWidth / 2 + 0.05]) {
        const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, stairDiagLen), darkMetalMat);
        stringer.position.set(outerFlightX + sxOff, y + halfH + halfH / 2 - 0.05, (stairFrontZ + landingFrontZ) / 2);
        stringer.rotation.x = -stairPitch;
        group.add(stringer);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, stairDiagLen + 0.2), brushedSteelMat);
        rail.position.set(outerFlightX + sxOff, y + halfH + halfH / 2 + 0.96, (stairFrontZ + landingFrontZ) / 2);
        rail.rotation.x = -stairPitch;
        group.add(rail);
        for (let b = 0; b <= 4; b++) {
          const bt = b / 4;
          const bal = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.96, 0.045), brushedSteelMat);
          bal.position.set(outerFlightX + sxOff, y + halfH + bt * halfH + 0.48, landingFrontZ + bt * stairRun);
          group.add(bal);
        }
      }

      // Arabic landing floor signage inside stairwell
      const floorText =
        f === 0
          ? ARABIC_LABELS.elevator.ground
          : `${ARABIC_LABELS.elevator.floorPrefix} ${f}`;
      const stairSign = createArabicSignboard(floorText, texPack, {
        width: 1.55,
        height: 0.46,
        accent: '#e5b82e',
        doubleSided: false,
        emissiveIntensity: 1.4,
      });
      stairSign.position.set(innerFlightX, y + 1.85, stairWellMinZ + 0.08);
      group.add(stairSign);

      // Aligned invisible smooth inclined plane colliders for jitter-free walking/climbing
      stairs.push({
        minX: worldX + innerFlightX - flightWidth / 2 - 0.15,
        maxX: worldX + innerFlightX + flightWidth / 2 + 0.15,
        minZ: worldZ + landingFrontZ - 0.25,
        maxZ: worldZ + stairFrontZ + 0.25,
        startY: y,
        endY: y + halfH,
        axis: 'z',
        dir: -1,
      });
      stairs.push({
        minX: worldX + outerFlightX - flightWidth / 2 - 0.15,
        maxX: worldX + outerFlightX + flightWidth / 2 + 0.15,
        minZ: worldZ + landingFrontZ - 0.25,
        maxZ: worldZ + stairFrontZ + 0.25,
        startY: y + halfH,
        endY: y + floorHeight,
        axis: 'z',
        dir: 1,
      });
    }
  }

  // Intermediate vertical concrete pilasters along front & rear facades
  const pilasterCount = Math.max(3, Math.round(width / 6));
  for (let i = 1; i < pilasterCount; i++) {
    const px = -width / 2 + (i / pilasterCount) * width;
    if (Math.abs(px) < 2.3) continue;
    const frontPil = new THREE.Mesh(new THREE.BoxGeometry(0.66, roofY + 0.5, 0.72), concDarkMat);
    frontPil.position.set(px, roofY / 2, depth / 2 + 0.18);
    frontPil.castShadow = true;
    group.add(frontPil);
    const backPil = new THREE.Mesh(new THREE.BoxGeometry(0.66, roofY + 0.5, 0.72), concDarkMat);
    backPil.position.set(px, roofY / 2, -depth / 2 - 0.18);
    group.add(backPil);
  }

  for (const sgn of [-1, 1]) {
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(Math.max(4, (width - 3.6) / 2 - 0.6), 0.38, 0.52), concDarkMat);
    bumper.position.set(sgn * (width * 0.32), 0.19, depth / 2 + 0.34);
    group.add(bumper);
  }

  // Stepped Entrance Concrete Staircase & Cantilevered Canopy
  const stairW = isHQ ? 7.8 : 5.4;
  for (let st = 0; st < 3; st++) {
    const stepD = 2.6 - st * 0.68;
    const stepMesh = new THREE.Mesh(
      new THREE.BoxGeometry(stairW + (2 - st) * 0.5, 0.16, stepD),
      concDarkMat,
    );
    stepMesh.position.set(0, 0.08 + st * 0.14, depth / 2 + stepD / 2 + 0.45);
    stepMesh.receiveShadow = true;
    group.add(stepMesh);
  }
  const canopyD = isHQ ? 4.8 : 3.2;
  const canopyW = isHQ ? 9.8 : 6.4;
  const canopyY = 3.85;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(canopyW, 0.42, canopyD), trimMat);
  canopy.position.set(0, canopyY, depth / 2 + canopyD / 2 + 0.1);
  canopy.castShadow = true;
  group.add(canopy);
  const canopyFascia = new THREE.Mesh(new THREE.BoxGeometry(canopyW + 0.24, 0.16, 0.24), accentMat);
  canopyFascia.position.set(0, canopyY - 0.14, depth / 2 + canopyD + 0.12);
  group.add(canopyFascia);
  for (const cx of [-canopyW * 0.42, canopyW * 0.42]) {
    const cPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, canopyY - 0.1, 10), darkMetalMat);
    cPost.position.set(cx, canopyY / 2, depth / 2 + canopyD - 0.35);
    cPost.castShadow = true;
    group.add(cPost);
    const cBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.56), concDarkMat);
    cBase.position.set(cx, 0.17, depth / 2 + canopyD - 0.35);
    group.add(cBase);
  }
  for (const lx of [-canopyW * 0.22, 0, canopyW * 0.22]) {
    const downLight = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 10), lampMat);
    downLight.position.set(lx, canopyY - 0.22, depth / 2 + canopyD * 0.55);
    group.add(downLight);
  }

  // Rooftop Details: parapets + coping, open-front stairwell penthouse, AC units, water tank, helipad, radar dish
  for (const [px, pz, sx, sz] of [
    [0, -depth / 2 + 0.22, width + 0.4, 0.48],
    [0, depth / 2 - 0.22, width + 0.4, 0.48],
    [-width / 2 + 0.22, 0, 0.48, depth],
    [width / 2 - 0.22, 0, 0.48, depth],
  ]) {
    const para = new THREE.Mesh(new THREE.BoxGeometry(sx, 1.38, sz), concMat);
    para.position.set(px, roofY + 0.69, pz);
    para.castShadow = true;
    group.add(para);
    const coping = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.2, 0.22, sz + 0.2), concDarkMat);
    coping.position.set(px, roofY + 1.46, pz);
    group.add(coping);
  }

  // Stairwell Penthouse Bulkhead aligned over the U-turn opening (open +Z front for rooftop exit!)
  const phW = stairWellW + 0.4;
  const phD = stairWellMaxZ - stairWellMinZ + 0.6;
  const phCX = (stairWellMinX + stairWellMaxX) / 2;
  const phCZ = (stairWellMinZ + stairWellMaxZ) / 2;
  const phH = 3.1;
  const phBack = new THREE.Mesh(new THREE.BoxGeometry(phW, phH, 0.28), concMat);
  phBack.position.set(phCX, roofY + phH / 2, phCZ - phD / 2);
  group.add(phBack);
  for (const sgn of [-1, 1]) {
    const phSide = new THREE.Mesh(new THREE.BoxGeometry(0.28, phH, phD), concMat);
    phSide.position.set(phCX + sgn * (phW / 2 - 0.14), roofY + phH / 2, phCZ);
    group.add(phSide);
  }
  const phRoof = new THREE.Mesh(new THREE.BoxGeometry(phW + 0.5, 0.26, phD + 0.5), concDarkMat);
  phRoof.position.set(phCX, roofY + phH + 0.13, phCZ);
  group.add(phRoof);
  const roofSign = createArabicSignboard(ARABIC_LABELS.elevator.roof, texPack, {
    width: 1.8,
    height: 0.5,
    accent: '#22c5a6',
    doubleSided: false,
    emissiveIntensity: 1.5,
  });
  roofSign.position.set(phCX, roofY + 2.65, phCZ + phD / 2 + 0.12);
  group.add(roofSign);

  // AC / HVAC Condenser Units
  const acUnitCount = isHQ ? 3 : 2;
  for (let ai = 0; ai < acUnitCount; ai++) {
    const ax = -width * 0.34 + ai * 3.1;
    const az = depth * 0.24;
    const acBox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 1.75), trimMat);
    acBox.position.set(ax, roofY + 0.65, az);
    acBox.castShadow = true;
    group.add(acBox);
    const fanShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.24, 12), darkMetalMat);
    fanShroud.position.set(ax, roofY + 1.4, az);
    group.add(fanShroud);
    const louver = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.72, 0.08), darkMetalMat);
    louver.position.set(ax, roofY + 0.68, az + 0.9);
    group.add(louver);
  }

  // Water Tank on steel frame
  const waterTank = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.15, 2.2, 14),
    new THREE.MeshStandardMaterial({ color: 0x3b6e8c, roughness: 0.42, metalness: 0.24 }),
  );
  waterTank.position.set(-width * 0.34, roofY + 2.1, -depth * 0.24);
  waterTank.castShadow = true;
  group.add(waterTank);
  const tankStand = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.0, 1.9), darkMetalMat);
  tankStand.position.set(-width * 0.34, roofY + 0.5, -depth * 0.24);
  group.add(tankStand);

  if (isHQ) {
    const heliRing = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 3.7, 28),
      new THREE.MeshBasicMaterial({ color: 0xe5b869, side: THREE.DoubleSide }),
    );
    heliRing.rotation.x = -Math.PI / 2;
    heliRing.position.set(-width * 0.04, roofY + 0.06, -0.5);
    group.add(heliRing);

    const radPed = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 3.4), concDarkMat);
    radPed.position.set(width * 0.26, roofY + 1.0, depth * 0.26);
    radPed.castShadow = true;
    group.add(radPed);
    const radar = buildRadarDish(texPack, faction);
    radar.group.position.set(width * 0.26, roofY + 2.0, depth * 0.26);
    group.add(radar.group);
    rotors.push(radar.rotor);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 7.5, 8), darkMetalMat);
    mast.position.set(-width * 0.42, roofY + 3.75, depth * 0.36);
    group.add(mast);
    const avBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshStandardMaterial({
        color: 0x200808,
        emissive: faction === 'enemy' ? 0xff4040 : 0xffaa33,
        emissiveIntensity: 2.9,
        roughness: 0.2,
        toneMapped: false,
      }),
    );
    avBeacon.position.set(-width * 0.42, roofY + 7.6, depth * 0.36);
    group.add(avBeacon);
  }

  // Prominent upright Arabic RTL signboard mounted flush atop entrance canopy
  const signH = 2.05;
  const sign = createArabicSignboard(signTextAr, texPack, {
    width: Math.min(width * 0.64, canopyW * 0.94),
    height: signH,
    accent: faction === 'enemy' ? '#ef4444' : faction === 'friendly' ? '#22c5a6' : '#e5b869',
    subTextAr: faction === 'enemy' ? 'معسكر العدو' : faction === 'friendly' ? 'معسكر الحلفاء' : undefined,
    doubleSided: false,
    emissiveIntensity: 2.05,
  });
  const signZ = depth / 2 + canopyD + 0.04;
  sign.position.set(0, canopyY + 0.21 + signH / 2 + 0.14, signZ);
  group.add(sign);
  for (const bx of [-canopyW * 0.28, canopyW * 0.28]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.22), darkMetalMat);
    bracket.position.set(bx, canopyY + 0.28, signZ - 0.06);
    group.add(bracket);
  }

  // Additive volumetric floodlight shafts
  const floodColor = faction === 'enemy' ? 0xff7b63 : 0xffe2a6;
  for (const lx of [-canopyW * 0.22, 0, canopyW * 0.22]) {
    const downCone = createVolumetricCone(floodColor, 0.22, 2.35, canopyY - 0.15, isHQ ? 0.15 : 0.11, {
      kind: 'flood',
      fresnelPower: 1.65,
      verticalPower: 1.45,
      dustStrength: 0.34,
      maxDist: 380,
    });
    downCone.position.set(lx, canopyY - 0.24, depth / 2 + canopyD * 0.55);
    group.add(downCone);
  }
  if (isHQ) {
    for (const side of [-1, 1]) {
      const fx = side * (width * 0.42);
      const fy = 8.4;
      const fz = depth / 2 + 0.55;
      const fixture = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.38, 0.42), darkMetalMat);
      fixture.position.set(fx, fy, fz);
      group.add(fixture);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.1), lampMat);
      lens.position.set(fx, fy - 0.08, fz + 0.2);
      group.add(lens);
      const floodShaft = createVolumetricCone(floodColor, 0.32, 4.8, 12.2, 0.14, {
        kind: 'flood',
        fresnelPower: 2.1,
        verticalPower: 1.65,
        dustStrength: 0.42,
        maxDist: 460,
      });
      floodShaft.position.set(fx, fy - 0.12, fz + 0.42);
      floodShaft.rotation.x = 0.72;
      floodShaft.rotation.z = side * 0.14;
      group.add(floodShaft);
    }
  }

  // Working Elevator Shaft (left-front interior corner -> reaches "السطح")
  let elevator: ElevatorController | undefined;
  if (options.hasElevator !== false && floors >= 2) {
    const shaftW = 3.2;
    const shaftD = 3.0;
    const elevX = -width / 2 + shaftW / 2 + 0.8;
    const elevZ = depth / 2 - shaftD / 2 - 2.6;

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texPack.elevatorSteelMap,
      roughness: 0.32,
      metalness: 0.82,
    });
    const cabinGroup = new THREE.Group();
    cabinGroup.position.set(elevX, 0, elevZ);
    group.add(cabinGroup);

    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(shaftW, 0.24, shaftD), steelMat);
    floorMesh.position.y = 0.12;
    cabinGroup.add(floorMesh);
    const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(shaftW, 0.22, shaftD), steelMat);
    roofMesh.position.y = 3.1;
    cabinGroup.add(roofMesh);
    for (const sx of [-shaftW / 2 + 0.1, shaftW / 2 - 0.1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.0, shaftD), steelMat);
      side.position.set(sx, 1.6, 0);
      cabinGroup.add(side);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(shaftW, 3.0, 0.18), steelMat);
    back.position.set(0, 1.6, -shaftD / 2 + 0.1);
    cabinGroup.add(back);

    const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(shaftW * 0.48, 2.8, 0.12), steelMat);
    leftDoor.position.set(-shaftW * 0.24, 1.5, shaftD / 2 - 0.08);
    cabinGroup.add(leftDoor);
    const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(shaftW * 0.48, 2.8, 0.12), steelMat);
    rightDoor.position.set(shaftW * 0.24, 1.5, shaftD / 2 - 0.08);
    cabinGroup.add(rightDoor);

    const led = new THREE.Mesh(new THREE.BoxGeometry(shaftW * 0.7, 0.08, 0.26), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    led.position.set(0, 2.96, 0);
    cabinGroup.add(led);

    for (const [rx, rz] of [
      [elevX - shaftW / 2 - 0.1, elevZ - shaftD / 2],
      [elevX + shaftW / 2 + 0.1, elevZ - shaftD / 2],
    ]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, roofY + 3.4, 0.22), trimMat);
      rail.position.set(rx, (roofY + 3.4) / 2, rz);
      group.add(rail);
    }

    // Glowing Arabic elevator landing call panel & floor indicator beside shaft door on every level (Image 2!)
    for (let ef = 0; ef < floors; ef++) {
      const ey = ef * floorHeight;
      const callBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.72, 0.12), brushedSteelMat);
      callBox.position.set(elevX + shaftW / 2 + 0.34, ey + 1.38, elevZ + shaftD / 2 + 0.06);
      group.add(callBox);
      const callGlow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.14), new THREE.MeshStandardMaterial({
        color: 0x0a1c22,
        emissive: 0x38bdf8,
        emissiveIntensity: 2.1,
        toneMapped: false,
      }));
      callGlow.position.set(elevX + shaftW / 2 + 0.34, ey + 1.54, elevZ + shaftD / 2 + 0.07);
      group.add(callGlow);
      const elevLbl = ef === 0 ? ARABIC_LABELS.elevator.ground : `${ARABIC_LABELS.elevator.floorPrefix} ${ef}`;
      const indSign = createArabicSignboard(elevLbl, texPack, {
        width: 1.45,
        height: 0.38,
        accent: '#38bdf8',
        doubleSided: false,
        emissiveIntensity: 1.85,
      });
      indSign.position.set(elevX, ey + 3.22, elevZ + shaftD / 2 + 0.12);
      group.add(indSign);
    }

    const floorLabelsAr: string[] = [];
    for (let f = 0; f <= floors; f++) {
      if (f === 0) floorLabelsAr.push(ARABIC_LABELS.elevator.ground);
      else if (f === floors) floorLabelsAr.push(ARABIC_LABELS.elevator.roof);
      else floorLabelsAr.push(`${ARABIC_LABELS.elevator.floorPrefix} ${f}`);
    }

    elevator = {
      id: `${id}-elev`,
      buildingNameAr: nameAr,
      floors,
      floorHeight,
      baseWorldX: worldX + elevX,
      baseWorldY: 0,
      baseWorldZ: worldZ + elevZ,
      cabinGroup,
      leftDoor,
      rightDoor,
      currentFloor: 0,
      targetFloor: 0,
      currentLocalY: 0,
      velocityY: 0,
      doorOpen: 1,
      moving: false,
      floorLabelsAr,
      playerLockedInside: false,
      halfW: shaftW / 2,
      halfD: shaftD / 2,
    };
  }

  return { nameAr, worldX, worldZ, width, depth, floors, floorHeight, slabs, stairs, elevator, doors, rotors, roofY };
}
