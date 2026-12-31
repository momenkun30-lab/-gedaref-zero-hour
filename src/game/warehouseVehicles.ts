/**
 * Extracted & Normalized Warehouse Fleet Vehicles ("المخازن")
 * Ported directly from user-attached reference source files:
 *  - index__1__cdc3b01f.html:
 *      1) buildWarehouseTechnicalPickupRig()  — بيك أب تكتيكي مموّه
 *      2) buildWarehouseMrapRig()             — مدرعة MRAP صحراوية
 *      3) buildWarehouseTruck6x6Rig()         — شاحنة 6x6 عسكرية
 *  - index_593060d9.html:
 *      4) buildGedarefTechnicalRig()          — بيك أب القضارف المطور (مع داخلية حيّة وعدادات وراديو 148.50)
 *
 * Conventions normalized strictly for GEDAREF: ZERO HOUR:
 *  - Forward direction = -Z
 *  - Ground center origin = y: 0 (wheels seated flush at y = wheelRadius)
 *  - Zero external URLs, zero duplicate texture allocations (shared module cache)
 *  - Mobile-safe draw calls (InstancedMesh treads/rivets, no heavy SpotLights)
 */
import * as THREE from 'three';
import type { VehicleCockpitRig, VehicleRig } from './models';

interface SharedMatPack {
  camo: THREE.MeshStandardMaterial;
  sand: THREE.MeshStandardMaterial;
  olive: THREE.MeshStandardMaterial;
  tarp: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  black: THREE.MeshStandardMaterial;
  gun: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  lamp: THREE.MeshStandardMaterial;
  amber: THREE.MeshStandardMaterial;
  tailRed: THREE.MeshStandardMaterial;
  reverseWhite: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  cloth: THREE.MeshStandardMaterial;
  wornOlive: THREE.MeshStandardMaterial;
  wornDark: THREE.MeshStandardMaterial;
  wornCanvas: THREE.MeshStandardMaterial;
  cabGlass: THREE.MeshStandardMaterial;
  redMat: THREE.MeshStandardMaterial;
  plateTex: THREE.CanvasTexture;
  shadeTex: THREE.CanvasTexture;
  dirtTex: THREE.CanvasTexture;
}

let cachedMats: SharedMatPack | null = null;

function makeProcTex(
  base: string,
  blots: string[] = [],
  weave = false,
  rep = 0.6,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  // Deterministic PRNG so visuals are repeatable and fast
  let seed = 1337;
  const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (const col of blots) {
    g.fillStyle = col;
    for (let i = 0; i < 7; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      for (let j = 0; j < 6; j++) {
        g.beginPath();
        g.ellipse(
          x + rng() * 50 - 25,
          y + rng() * 30 - 15,
          10 + rng() * 18,
          7 + rng() * 10,
          rng() * 3,
          0,
          Math.PI * 2,
        );
        g.fill();
      }
    }
  }
  for (let i = 0; i < 2800; i++) {
    g.fillStyle = i % 3 ? 'rgba(0,0,0,.09)' : 'rgba(225,190,135,.22)';
    g.fillRect(rng() * 256, rng() * 256, 2, i % 97 ? 2 : 12);
  }
  if (weave) {
    g.fillStyle = 'rgba(0,0,0,.13)';
    for (let i = 0; i < 256; i += 4) {
      g.fillRect(i, 0, 1, 256);
      g.fillRect(0, i, 256, 1);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeWornTex(base: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  let seed = base.charCodeAt(1) * 97 + base.charCodeAt(2) * 31;
  const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 1900; i++) {
    g.fillStyle = rng() < 0.7 ? `rgba(190,160,115,${rng() * 0.18})` : `rgba(0,0,0,${rng() * 0.25})`;
    g.fillRect(rng() * 256, rng() * 256, rng() * 3 + 1, rng() * 2 + 1);
  }
  if (base === '#57583f') {
    for (let i = 0; i < 20; i++) {
      g.fillStyle = ['#3c422f', '#77715a', '#4a4636'][i % 3] + 'b0';
      const x = rng() * 256;
      const y = rng() * 256;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) g.lineTo(x + rng() * 90 - 30, y + rng() * 60 - 20);
      g.fill();
    }
  }
  g.strokeStyle = '#cfc8b055';
  for (let i = 0; i < 12; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + rng() * 30, y + rng() * 6);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function getSharedMats(): SharedMatPack {
  if (cachedMats) return cachedMats;

  const mkPbr = (map: THREE.CanvasTexture, r = 0.8, m = 0.15) =>
    new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.015, roughness: r, metalness: m });
  const solid = (color: number, roughness: number, metalness: number) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });

  const grain = makeWornTex('#808080');
  grain.colorSpace = THREE.NoColorSpace;

  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 256;
  plateCanvas.height = 96;
  const pg = plateCanvas.getContext('2d')!;
  pg.fillStyle = '#d9d5bd';
  pg.fillRect(0, 0, 256, 96);
  pg.fillStyle = '#181814';
  pg.font = 'bold 54px monospace';
  pg.textAlign = 'center';
  pg.textBaseline = 'middle';
  pg.fillText('SD-249', 128, 50);
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;

  const shCanvas = document.createElement('canvas');
  shCanvas.width = shCanvas.height = 128;
  const sg = shCanvas.getContext('2d')!;
  const sGrad = sg.createRadialGradient(64, 64, 8, 64, 64, 64);
  sGrad.addColorStop(0, 'rgba(0,0,0,0.68)');
  sGrad.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = sGrad;
  sg.fillRect(0, 0, 128, 128);
  const shadeTex = new THREE.CanvasTexture(shCanvas);

  const dCanvas = document.createElement('canvas');
  dCanvas.width = 512;
  dCanvas.height = 192;
  const dg = dCanvas.getContext('2d')!;
  let dSeed = 42;
  const dRng = () => ((dSeed = (dSeed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 3200; i++) {
    const x = dRng() * 512;
    const y = dRng() * 192;
    const e = Math.max(Math.abs(x / 512 - 0.5), Math.abs(y / 192 - 0.5)) * 2;
    dg.fillStyle = `rgba(205,175,125,${Math.pow(e, 4) * 0.58})`;
    dg.fillRect(x, y, 2.5, 2.5);
  }
  dg.globalCompositeOperation = 'destination-out';
  for (const wx of [150, 370]) {
    dg.beginPath();
    dg.arc(wx, 215, 165, Math.PI, 0);
    dg.fill();
  }
  dg.globalCompositeOperation = 'source-over';
  const gl = dg.createLinearGradient(0, 192, 256, 0);
  gl.addColorStop(0.45, 'rgba(255,255,255,0)');
  gl.addColorStop(0.55, 'rgba(255,255,255,0.12)');
  gl.addColorStop(0.65, 'rgba(255,255,255,0)');
  dg.fillStyle = gl;
  dg.fillRect(0, 0, 512, 192);
  const dirtTex = new THREE.CanvasTexture(dCanvas);
  dirtTex.colorSpace = THREE.SRGBColorSpace;

  cachedMats = {
    camo: mkPbr(makeProcTex('#a9976c', ['#6d6f45', '#857a50'])),
    sand: mkPbr(makeProcTex('#b59a6b')),
    olive: mkPbr(makeProcTex('#565c3d')),
    tarp: mkPbr(makeProcTex('#6e6c4c', [], true, 1), 1.0, 0.0),
    rubber: mkPbr(makeProcTex('#24231f', [], true, 3), 0.96, 0.0),
    black: solid(0x1b1b18, 0.62, 0.4),
    gun: solid(0x262724, 0.36, 0.85),
    glass: solid(0x1b2d33, 0.08, 0.88),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff1c8, emissive: 0xffe6a8, emissiveIntensity: 1.0, roughness: 0.2 }),
    amber: new THREE.MeshStandardMaterial({ color: 0xd97a12, emissive: 0xd97a12, emissiveIntensity: 0.4, roughness: 0.3 }),
    tailRed: new THREE.MeshStandardMaterial({ color: 0x8a0f0a, emissive: 0xff2210, emissiveIntensity: 1.05, roughness: 0.3 }),
    reverseWhite: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0xffffff, emissiveIntensity: 0.0, roughness: 0.2 }),
    steel: solid(0x8b8d85, 0.42, 0.82),
    cloth: new THREE.MeshStandardMaterial({ map: makeWornTex('#6a5b40'), roughness: 1.0 }),
    wornOlive: new THREE.MeshStandardMaterial({ map: makeWornTex('#57583f'), bumpMap: grain, bumpScale: 0.08, roughness: 0.78, metalness: 0.25 }),
    wornDark: new THREE.MeshStandardMaterial({ map: makeWornTex('#2b2d29'), bumpMap: grain, bumpScale: 0.1, roughness: 0.88, metalness: 0.15 }),
    wornCanvas: new THREE.MeshStandardMaterial({ map: makeWornTex('#8a7a55'), bumpMap: grain, bumpScale: 0.12, roughness: 1.0 }),
    cabGlass: new THREE.MeshStandardMaterial({ color: 0xa9bfc4, transparent: true, opacity: 0.2, roughness: 0.06, metalness: 0.35, side: THREE.DoubleSide, depthWrite: false }),
    redMat: solid(0xa3150d, 0.5, 0.1),
    plateTex,
    shadeTex,
    dirtTex,
  };
  return cachedMats;
}

function addMesh(p: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  p.add(o);
  return o;
}

function addBox(p: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  return addMesh(p, new THREE.BoxGeometry(w, h, d), m, x, y, z);
}

function addCyl(
  p: THREE.Object3D,
  r: number,
  len: number,
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
  axis: 'x' | 'y' | 'z' = 'y',
  seg = 16,
): THREE.Mesh {
  const o = addMesh(p, new THREE.CylinderGeometry(r, r, len, seg), m, x, y, z);
  if (axis === 'x') o.rotation.z = Math.PI / 2;
  if (axis === 'z') o.rotation.x = Math.PI / 2;
  return o;
}

function addBar(p: THREE.Object3D, a: [number, number, number], b: [number, number, number], r: number, m: THREE.Material): THREE.Mesh {
  const A = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...b).sub(A);
  const o = addCyl(p, r, d.length(), m, 0, 0, 0, 'y', 8);
  o.position.copy(A).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return o;
}

function makeExtrude(pts: Array<[number, number]>, depth: number, b: number): THREE.ExtrudeGeometry {
  return new THREE.ExtrudeGeometry(
    new THREE.Shape(pts.map((a) => new THREE.Vector2(a[0], a[1]))),
    { depth: depth - 2 * b, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 1 },
  ).translate(0, 0, -(depth - 2 * b) / 2);
}

function addSideProfile(p: THREE.Object3D, pts: Array<[number, number]>, w: number, m: THREE.Material, b = 0.05): THREE.Mesh {
  return addMesh(p, makeExtrude(pts, w, b).rotateY(-Math.PI / 2), m);
}

function addContactShadow(p: THREE.Object3D, tex: THREE.CanvasTexture, w: number, d: number): THREE.Mesh {
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  p.add(mesh);
  return mesh;
}

function addHeadlightCone(p: THREE.Object3D, x: number, y: number, z: number): THREE.Mesh {
  const coneGeo = new THREE.ConeGeometry(1.15, 9.0, 10, 1, true);
  coneGeo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const cone = new THREE.Mesh(coneGeo, mat);
  cone.position.set(x, y - 0.12, z);
  cone.visible = false;
  p.add(cone);
  return cone;
}

/**
 * Helper to create a detailed instanced-lug wheel compatible with VehicleRig (rolling around local X axis).
 */
function buildWarehouseWheel(
  M: SharedMatPack,
  R: number,
  W: number,
  rimMat: THREE.Material,
  sideSign: number,
): THREE.Group {
  const spin = new THREE.Group();
  addCyl(spin, R - 0.042, W, M.rubber, 0, 0, 0, 'x', 20);
  const n = 20;
  const tread = new THREE.InstancedMesh(new THREE.BoxGeometry(W * 0.56, 0.065, R * 0.17), M.rubber, n * 2);
  const d = new THREE.Object3D();
  for (let i = 0; i < n * 2; i++) {
    const a = (((i >> 1) + (i % 2) * 0.5) / n) * Math.PI * 2 - Math.PI / 2;
    d.position.set((i % 2 ? 0.24 : -0.24) * W, Math.sin(a) * (R - 0.032), Math.cos(a) * (R - 0.032));
    d.rotation.x = Math.PI / 2 - a;
    d.updateMatrix();
    tread.setMatrixAt(i, d.matrix);
  }
  tread.frustumCulled = false;
  tread.castShadow = true;
  spin.add(tread);
  addCyl(spin, R * 0.55, 0.05, rimMat, sideSign * (W / 2 + 0.02), 0, 0, 'x', 16);
  addCyl(spin, R * 0.2, 0.16, rimMat, sideSign * (W / 2 + 0.05), 0, 0, 'x', 10);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addCyl(spin, R * 0.042, 0.07, M.black, sideSign * (W / 2 + 0.06), Math.sin(a) * R * 0.37, Math.cos(a) * R * 0.37, 'x', 6);
  }
  return spin;
}

/**
 * Helper: wraps an inner +Z-forward model (from index__1__) into our -Z-forward VehicleRig.
 * Swaps left/right steering & wheel references cleanly so steer/spin match physics!
 */
function buildFromIndex1(kind: 'pickup' | 'mrap' | 'truck6x6'): VehicleRig {
  const M = getSharedMats();
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  // Rotate +Z-forward mesh 180° around Y so its nose faces -Z (game convention)
  const art = new THREE.Group();
  art.rotation.y = Math.PI;
  bodyGroup.add(art);
  group.add(bodyGroup);

  const lampMat = M.lamp.clone();
  const brakeMat = M.tailRed.clone();
  const revMat = M.reverseWhite.clone();
  const markerMat = M.amber.clone();
  const cones: THREE.Mesh[] = [];

  const wheels: THREE.Object3D[] = [];
  const frontLeftPivot = new THREE.Group();
  const frontRightPivot = new THREE.Group();
  let wheelRadius = 0.48;
  let turretPivot: THREE.Group | undefined;
  let wheelPositions = {
    fl: { lx: -0.93, lz: -1.65 },
    fr: { lx: 0.93, lz: -1.65 },
    rl: { lx: -0.93, lz: 1.55 },
    rr: { lx: 0.93, lz: 1.55 },
  };

  const addWindshield = (w: number, z1: number, y1: number, z2: number, y2: number, xs: number[]) => {
    const a = -Math.atan2(z1 - z2, y2 - y1);
    const h = Math.hypot(z1 - z2, y2 - y1) * 0.8;
    for (const x of xs) {
      const q = new THREE.Group();
      q.position.set(x, (y1 + y2) / 2, (z1 + z2) / 2);
      q.rotation.x = a;
      art.add(q);
      addBox(q, w + 0.1, h + 0.1, 0.05, M.black, 0, 0, 0.06);
      addBox(q, w, h, 0.04, M.glass, 0, 0, 0.085);
    }
  };
  const addSideWin = (x: number, y: number, z: number, w: number, h: number, frame: THREE.Material) => {
    for (const s of [-1, 1]) {
      addBox(art, 0.05, h + 0.1, w + 0.1, frame, s * x, y, z);
      addBox(art, 0.04, h, w, M.glass, s * (x + 0.02), y, z);
    }
  };
  const addLamps = (x: number, y: number, zf: number, zr: number) => {
    for (const s of [-1, 1]) {
      addCyl(art, 0.11, 0.08, lampMat, s * x, y, zf, 'z', 10);
      addBox(art, 0.14, 0.2, 0.05, brakeMat, s * x, y, zr);
      cones.push(addHeadlightCone(group, s * x, y, -zf - 4.5));
    }
  };

  if (kind === 'pickup') {
    wheelRadius = 0.48;
    const c = M.camo;
    addBox(art, 1.3, 0.22, 4.7, M.black, 0, 0.68, 0);
    addSideProfile(art, [[0.85, 0.72], [2.45, 0.72], [2.45, 1.28], [1.05, 1.45], [0.85, 1.45]], 1.85, c);
    addSideProfile(art, [[-0.55, 0.72], [1, 0.72], [1, 1.45], [0.65, 2.18], [-0.55, 2.18]], 1.85, c);
    addWindshield(1.62, 1, 1.46, 0.65, 2.14, [0]);
    addSideWin(0.93, 1.8, 0.08, 0.82, 0.5, c);
    addBox(art, 1.85, 0.12, 1.95, c, 0, 0.9, -1.6);
    for (const s of [-1, 1]) {
      addBox(art, 0.08, 0.55, 1.95, c, s * 0.89, 1.2, -1.6);
      for (const z of [1.65, -1.55]) addBox(art, 0.26, 0.1, 1.15, M.black, s * 0.95, 1.08, z);
      addBar(art, [s * 1, 0.65, -0.6], [s * 1, 0.65, 0.9], 0.06, M.black);
      addBox(art, 0.12, 0.22, 0.18, M.black, s * 1.05, 1.6, 0.85);
    }
    addBox(art, 1.85, 0.55, 0.08, c, 0, 1.2, -2.57);
    addBox(art, 1.95, 0.28, 0.22, M.black, 0, 0.78, 2.55);
    for (const y of [1.02, 1.28]) addBar(art, [-0.9, y, 2.63], [0.9, y, 2.63], 0.035, M.black);
    for (const x of [-0.9, -0.4, 0.4, 0.9]) addBar(art, [x, 0.8, 2.63], [x, 1.3, 2.63], 0.035, M.black);
    for (let i = 0; i < 4; i++) addBox(art, 0.85, 0.045, 0.04, M.black, 0, 0.94 + i * 0.09, 2.51);
    addLamps(0.66, 1.1, 2.51, -2.62);
    addBar(art, [-1, 1, 1.3], [-1, 1.55, 0.95], 0.07, M.black);
    addBar(art, [-1, 1.55, 0.95], [-0.98, 2.35, 0.6], 0.07, M.black);
    addCyl(art, 0.12, 0.14, M.black, -0.98, 2.4, 0.6);
    addMesh(art, new THREE.TorusGeometry(0.3, 0.13, 8, 16), M.rubber, 0.35, 1.45, -0.78);
    for (const x of [-0.65, -0.3]) addBox(art, 0.28, 0.55, 0.18, M.olive, x, 1.25, -0.8);
    for (const x of [-0.65, 0.65]) for (const z of [-1.15, -2]) addBar(art, [x, 0.95, z], [x * 0.7, 2.05, z], 0.045, M.olive);
    addCyl(art, 0.55, 0.09, M.olive, 0, 2.08, -1.57);
    turretPivot = new THREE.Group();
    turretPivot.position.set(0, 2.14, -1.57);
    art.add(turretPivot);
    addCyl(turretPivot, 0.1, 0.32, M.gun, 0, 0.16, 0);
    addBox(turretPivot, 0.18, 0.2, 0.7, M.gun, 0, 0.42, 0);
    addBox(turretPivot, 0.22, 0.26, 0.3, M.olive, 0.24, 0.4, 0);
    addCyl(turretPivot, 0.045, 1.35, M.gun, 0, 0.45, 1, 'z', 10);
    addCyl(turretPivot, 0.075, 0.4, M.gun, 0, 0.45, 0.7, 'z', 10);
    for (const x of [-0.24, 0.24]) addBox(turretPivot, 0.3, 0.55, 0.04, M.olive, x, 0.5, 0.4);
    addContactShadow(group, M.shadeTex, 3.0, 6.2);

    wheelPositions = {
      fl: { lx: -0.93, lz: -1.65 },
      fr: { lx: 0.93, lz: -1.65 },
      rl: { lx: -0.93, lz: 1.55 },
      rr: { lx: 0.93, lz: 1.55 },
    };
    // Mount wheels straight on group (already -Z forward!) so steering/spin matches game axes directly
    frontLeftPivot.position.set(-0.93, wheelRadius, -1.65);
    frontRightPivot.position.set(0.93, wheelRadius, -1.65);
    const fl = buildWarehouseWheel(M, wheelRadius, 0.32, M.black, -1);
    const fr = buildWarehouseWheel(M, wheelRadius, 0.32, M.black, 1);
    const rl = buildWarehouseWheel(M, wheelRadius, 0.32, M.black, -1);
    const rr = buildWarehouseWheel(M, wheelRadius, 0.32, M.black, 1);
    frontLeftPivot.add(fl);
    frontRightPivot.add(fr);
    rl.position.set(-0.93, wheelRadius, 1.55);
    rr.position.set(0.93, wheelRadius, 1.55);
    bodyGroup.add(frontLeftPivot, frontRightPivot, rl, rr);
    wheels.push(fl, fr, rl, rr);
  } else if (kind === 'mrap') {
    wheelRadius = 0.66;
    const c = M.sand;
    addMesh(art, makeExtrude([[-0.55, 0.75], [0.55, 0.75], [1.18, 1.45], [-1.18, 1.45]], 3.5, 0.04), c, 0, 0, -0.55);
    addSideProfile(art, [[-1, 1.4], [1.55, 1.4], [1.55, 1.95], [0.85, 2.75], [-1, 2.75]], 2.36, c);
    addSideProfile(art, [[1.45, 1.15], [2.9, 1.15], [2.9, 1.6], [2.5, 1.85], [1.45, 2.05]], 1.55, c);
    addSideProfile(art, [[-2.6, 1.4], [-1.05, 1.4], [-1.05, 2.7], [-2.6, 2.7]], 2.36, c);
    addWindshield(0.95, 1.55, 1.97, 0.85, 2.73, [-0.55, 0.55]);
    addSideWin(1.19, 2.3, 0.5, 0.55, 0.36, c);
    addSideWin(1.19, 2.3, -0.45, 0.5, 0.26, c);
    for (const z of [-1.4, -1.85, -2.3]) addSideWin(1.19, 2.35, z, 0.28, 0.2, c);
    for (const s of [-1, 1]) {
      for (const z of [-1.45, -2.2]) addBox(art, 0.14, 0.42, 0.68, c, s * 1.24, 1.68, z);
      for (const z of [0.05, -0.85]) addBox(art, 0.04, 0.05, 0.2, M.black, s * 1.2, 1.9, z);
      addBar(art, [s * 1.22, 1.6, 0.0], [s * 1.22, 2.45, -0.05], 0.025, c);
      addBox(art, 0.28, 0.07, 1.5, M.black, s * 1.2, 0.78, 0);
      addBox(art, 0.28, 0.07, 1.3, M.black, s * 1.15, 1.12, 0);
      for (const z of [1.95, -1.75]) addBox(art, 0.55, 0.14, 1.35, c, s * 1.02, 1.55, z);
      addBar(art, [s * 1.18, 2.2, 1.2], [s * 1.55, 2.35, 1.45], 0.025, M.black);
      addBox(art, 0.1, 0.42, 0.24, M.black, s * 1.55, 2.25, 1.45);
      addBox(art, 0.2, 0.16, 0.14, M.black, s * 0.95, 2.92, 0.75);
      addBox(art, 0.15, 0.11, 0.03, markerMat, s * 0.95, 2.92, 0.83);
      addBar(art, [s * 0.9, 2.75, -2.4], [s * 0.9, 3.65, -2.4], 0.014, M.black);
      for (const z of [1.95, -1.75]) addBar(art, [s * 0.4, 0.75, z], [s * 1, 0.66, z], 0.11, M.black);
    }
    addBox(art, 1.7, 0.55, 0.07, M.black, 0, 1.42, 2.93);
    for (let i = -3; i < 4; i++) addBox(art, 0.05, 0.5, 0.05, c, i * 0.2, 1.42, 2.98);
    addBox(art, 2.1, 0.28, 0.3, c, 0, 0.98, 3.05);
    addLamps(0.62, 1.45, 2.99, -2.66);
    addBar(art, [-1.02, 1.8, 1.55], [-1.02, 2.85, 1.1], 0.09, M.black);
    addCyl(art, 0.14, 0.12, M.black, -1.02, 2.9, 1.1);
    addCyl(art, 0.55, 0.14, c, 0, 2.86, -0.3);
    turretPivot = new THREE.Group();
    turretPivot.position.set(0, 2.93, -0.3);
    art.add(turretPivot);
    addBox(turretPivot, 0.5, 0.22, 0.6, c, 0, 0.12, 0);
    addBox(turretPivot, 0.45, 0.45, 0.45, c, 0.2, 0.42, 0);
    addBox(turretPivot, 0.25, 0.4, 0.35, c, -0.22, 0.42, 0.05);
    for (const y of [0.34, 0.52]) addCyl(turretPivot, 0.075, 0.06, M.glass, -0.22, y, 0.25, 'z', 12);
    addBox(turretPivot, 0.14, 0.16, 0.65, M.gun, 0, 0.73, 0.05);
    addCyl(turretPivot, 0.04, 1.3, M.gun, 0, 0.74, 0.98, 'z', 10);
    addContactShadow(group, M.shadeTex, 3.6, 7.2);

    wheelPositions = {
      fl: { lx: -1.13, lz: -1.95 },
      fr: { lx: 1.13, lz: -1.95 },
      rl: { lx: -1.13, lz: 1.75 },
      rr: { lx: 1.13, lz: 1.75 },
    };
    frontLeftPivot.position.set(-1.13, wheelRadius, -1.95);
    frontRightPivot.position.set(1.13, wheelRadius, -1.95);
    const fl = buildWarehouseWheel(M, wheelRadius, 0.45, c, -1);
    const fr = buildWarehouseWheel(M, wheelRadius, 0.45, c, 1);
    const rl = buildWarehouseWheel(M, wheelRadius, 0.45, c, -1);
    const rr = buildWarehouseWheel(M, wheelRadius, 0.45, c, 1);
    frontLeftPivot.add(fl);
    frontRightPivot.add(fr);
    rl.position.set(-1.13, wheelRadius, 1.75);
    rr.position.set(1.13, wheelRadius, 1.75);
    bodyGroup.add(frontLeftPivot, frontRightPivot, rl, rr);
    wheels.push(fl, fr, rl, rr);
  } else {
    // Truck 6x6
    wheelRadius = 0.65;
    const c = M.olive;
    addBox(art, 1.25, 0.3, 7, M.black, 0, 1.05, -0.4);
    addSideProfile(art, [[2.35, 1.2], [3.95, 1.2], [3.95, 2], [3.7, 2.2], [2.35, 2.4]], 1.7, c, 0.1);
    addSideProfile(art, [[0.7, 1.3], [2.45, 1.3], [2.45, 2.4], [2.15, 3.15], [0.7, 3.15]], 2.4, c);
    addWindshield(0.98, 2.45, 2.42, 2.15, 3.13, [-0.57, 0.57]);
    addSideWin(1.21, 2.7, 1.6, 0.72, 0.46, c);
    for (const s of [-1, 1]) {
      addBox(art, 0.04, 0.05, 0.22, M.black, s * 1.23, 2.15, 1.2);
      addBar(art, [s * 1.22, 2.75, 2.3], [s * 1.55, 2.75, 2.5], 0.025, M.black);
      addBox(art, 0.1, 0.5, 0.22, M.black, s * 1.55, 2.65, 2.5);
      addBox(art, 0.55, 0.14, 1.4, c, s * 1.02, 1.6, 2.9);
      addBox(art, 0.35, 0.08, 0.6, M.black, s * 1.05, 0.85, 1.7);
    }
    for (let i = 0; i < 5; i++) addBox(art, 1, 0.06, 0.05, M.black, 0, 1.4 + i * 0.13, 4.07);
    for (const x of [-0.85, -0.55, 0.55, 0.85]) addBar(art, [x, 1.1, 4.17], [x, 2.1, 4.17], 0.04, c);
    for (const y of [1.55, 2.1]) addBar(art, [-0.85, y, 4.17], [0.85, y, 4.17], 0.04, c);
    addBox(art, 2.4, 0.32, 0.3, c, 0, 1.05, 4.1);
    addLamps(0.7, 1.72, 4.07, -4);
    addCyl(art, 0.36, 1.15, c, 1, 1.02, 0.05, 'z');
    addBox(art, 0.5, 0.5, 0.75, M.black, -1, 1.05, 0.1);
    addMesh(art, new THREE.TorusGeometry(0.45, 0.19, 8, 18), M.rubber, 0.75, 2.3, 0.42);
    addBox(art, 2.5, 0.14, 4.2, c, 0, 1.55, -1.85);
    for (const s of [-1, 1]) {
      addBox(art, 0.1, 0.6, 4.2, c, s * 1.2, 1.9, -1.85);
      for (let i = 0; i < 8; i++) {
        const z = 0.1 - i * 0.52;
        addBox(art, 0.04, 0.62, 0.07, c, s * 1.27, 1.9, z);
        addBar(art, [s * 1.28, 2, z], [s * 1.28, 2.3, z - 0.26], 0.012, M.black);
        addBar(art, [s * 1.28, 2.3, z - 0.26], [s * 1.28, 2, z - 0.52], 0.012, M.black);
      }
    }
    const arch: Array<[number, number]> = [
      [-1.24, 2.18], [1.24, 2.18], [1.24, 3.3], [0.95, 3.65], [0.4, 3.78], [-0.4, 3.78], [-0.95, 3.65], [-1.24, 3.3],
    ];
    addMesh(art, makeExtrude(arch, 4.2, 0.03), M.tarp, 0, 0, -1.85);
    const rib = makeExtrude(arch, 0.07, 0);
    for (let i = 0; i < 5; i++) {
      addMesh(art, rib, M.tarp, 0, 0.012, -0.1 - i * 0.875).scale.set(1.018, 1.008, 1);
    }
    addContactShadow(group, M.shadeTex, 3.8, 9.6);

    wheelPositions = {
      fl: { lx: -1.15, lz: -2.9 },
      fr: { lx: 1.15, lz: -2.9 },
      rl: { lx: -1.15, lz: 2.45 },
      rr: { lx: 1.15, lz: 2.45 },
    };
    frontLeftPivot.position.set(-1.15, wheelRadius, -2.9);
    frontRightPivot.position.set(1.15, wheelRadius, -2.9);
    const fl = buildWarehouseWheel(M, wheelRadius, 0.45, c, -1);
    const fr = buildWarehouseWheel(M, wheelRadius, 0.45, c, 1);
    const ml = buildWarehouseWheel(M, wheelRadius, 0.45, c, -1);
    const mr = buildWarehouseWheel(M, wheelRadius, 0.45, c, 1);
    const rl = buildWarehouseWheel(M, wheelRadius, 0.45, c, -1);
    const rr = buildWarehouseWheel(M, wheelRadius, 0.45, c, 1);
    frontLeftPivot.add(fl);
    frontRightPivot.add(fr);
    ml.position.set(-1.15, wheelRadius, 1.75);
    mr.position.set(1.15, wheelRadius, 1.75);
    rl.position.set(-1.15, wheelRadius, 3.15);
    rr.position.set(1.15, wheelRadius, 3.15);
    bodyGroup.add(frontLeftPivot, frontRightPivot, ml, mr, rl, rr);
    wheels.push(fl, fr, ml, mr, rl, rr);
  }

  return {
    group,
    bodyGroup,
    frontLeftPivot,
    frontRightPivot,
    wheels,
    headlightMats: [lampMat],
    headlightCones: cones,
    brakeLightMats: [brakeMat],
    reverseLightMats: [revMat],
    markerLightMats: [markerMat],
    wheelRadius,
    wheelPositions,
    turretPivot,
    isTracked: false,
    trackWidth: Math.abs(wheelPositions.fr.lx - wheelPositions.fl.lx),
  };
}

export function buildWarehouseTechnicalPickupRig(): VehicleRig {
  return buildFromIndex1('pickup');
}

export function buildWarehouseMrapRig(): VehicleRig {
  return buildFromIndex1('mrap');
}

export function buildWarehouseTruck6x6Rig(): VehicleRig {
  return buildFromIndex1('truck6x6');
}

/**
 * 4) Gedaref Tactical Technical Pickup (from index_593060d9.html)
 * Native -Z forward, full exterior + live interior cockpit with analog cluster,
 * live GPS canvas, 148.50 MHz radio, flip switches, coiled mic cord, rotating steering wheel,
 * sandbags, ammo crates, jerrycan, winch, bullbar, SD-249 plates & rotating MG turret.
 */
export function buildGedarefTechnicalRig(): VehicleRig {
  const M = getSharedMats();
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);
  bodyGroup.name = 'GedarefPickup';

  const paint = M.wornOlive;
  const dark = M.wornDark;
  const black = M.black;
  const rubber = M.rubber;
  const steel = M.steel;
  const cloth = M.cloth;
  const red = M.redMat;
  const glass = M.cabGlass;
  const lamp = M.lamp.clone();
  const tail = M.tailRed.clone();
  const revMat = M.reverseWhite.clone();
  const amber = M.amber.clone();

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, p: THREE.Object3D = bodyGroup) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = mat !== glass;
    p.add(m);
    return m;
  };
  const bBox = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, p: THREE.Object3D = bodyGroup, r = 0.025) => {
    r = Math.min(r, w / 3, h / 3, d / 3);
    const s = new THREE.Shape();
    const a = w / 2 - r;
    const b = h / 2 - r;
    s.moveTo(-a, -b);
    s.lineTo(a, -b);
    s.lineTo(a, b);
    s.lineTo(-a, b);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelThickness: r, bevelSize: r, bevelSegments: 1 });
    g.translate(0, 0, -d / 2 + r);
    return add(g, mat, x, y, z, p);
  };
  const cyl = (r: number, l: number, mat: THREE.Material, x: number, y: number, z: number, axis: 'x' | 'y' | 'z' = 'y', p: THREE.Object3D = bodyGroup, seg = 16) => {
    const m = add(new THREE.CylinderGeometry(r, r, l, seg), mat, x, y, z, p);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    if (axis === 'z') m.rotation.x = Math.PI / 2;
    return m;
  };
  const bar = (a: [number, number, number], b: [number, number, number], r: number, mat: THREE.Material, p: THREE.Object3D = bodyGroup) => {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const m = cyl(r, A.distanceTo(B), mat, 0, 0, 0, 'y', p, 8);
    m.position.copy(A).lerp(B, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
    return m;
  };

  // Chassis, floor, hood
  bBox(1.5, 0.18, 4.5, black, 0, 0.55, 0);
  bBox(1.92, 0.08, 1.6, dark, 0, 0.69, 0.1);
  bBox(1.56, 0.46, 1.45, paint, 0, 0.98, -1.53, bodyGroup, 0.08);
  bBox(1.3, 0.06, 1.25, paint, 0, 1.24, -1.5);
  for (const s of [-1, 1]) {
    bBox(0.32, 0.26, 1.45, paint, s * 0.91, 1.08, -1.55, bodyGroup, 0.07);
    for (const z of [-1.6, 1.55]) {
      const f = add(new THREE.TorusGeometry(0.54, 0.075, 7, 16, Math.PI), dark, s * 1.01, 0.46, z);
      f.rotation.y = Math.PI / 2;
    }
    bBox(0.22, 0.07, 1.75, dark, s * 0.99, 0.55, -0.02);
  }
  // Grille, bumpers, lights, bullbar & winch
  bBox(1.0, 0.34, 0.06, black, 0, 1.0, -2.27);
  for (let i = 0; i < 6; i++) bBox(0.94, 0.022, 0.03, steel, 0, 0.87 + i * 0.052, -2.31);
  bBox(2.1, 0.2, 0.22, dark, 0, 0.66, -2.36);
  bar([-0.55, 0.72, -2.48], [-0.55, 1.18, -2.48], 0.035, black);
  bar([0.55, 0.72, -2.48], [0.55, 1.18, -2.48], 0.035, black);
  bar([-0.55, 1.18, -2.48], [0.55, 1.18, -2.48], 0.035, black);
  for (const x of [-0.95, -0.35, 0.35, 0.95]) bar([x, 0.66, -2.5], [x, 1.2, -2.5], 0.032, black);
  for (const y of [0.9, 1.2]) bar([-0.95, y, -2.5], [0.95, y, -2.5], 0.032, black);
  bBox(0.5, 0.14, 0.16, black, 0, 0.7, -2.52);
  cyl(0.09, 0.6, steel, 0, 0.66, -2.5, 'x');

  const cones: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    cyl(0.12, 0.06, steel, s * 0.78, 1.06, -2.28, 'z');
    cyl(0.095, 0.03, lamp, s * 0.78, 1.06, -2.32, 'z');
    cones.push(addHeadlightCone(group, s * 0.78, 1.06, -6.8));
    bBox(0.1, 0.18, 0.04, tail, s * 0.9, 0.95, 2.45);
    const h = add(new THREE.TorusGeometry(0.065, 0.022, 6, 12), red, s * 0.7, 0.62, -2.49);
    h.rotation.y = Math.PI / 2;
    bBox(0.34, 0.36, 0.03, rubber, s * 0.95, 0.42, 2.15);
  }
  for (const x of [-0.99, 0.99]) for (const z of [-2.27, 2.46]) bBox(0.09, 0.09, 0.04, amber, x, 1.05, z);

  // Cab shell + doors
  bBox(1.9, 0.62, 0.08, dark, 0, 1.02, -0.78);
  bBox(1.9, 0.07, 1.45, paint, 0, 2.1, 0.12);
  bBox(1.9, 1.36, 0.08, paint, 0, 1.37, 0.88).scale.y = 0.52;
  bBox(1.86, 0.08, 0.08, paint, 0, 2.03, -0.6);
  bBox(1.86, 0.09, 0.1, paint, 0, 1.39, -0.78);
  for (const s of [-1, 1]) {
    bar([s * 0.92, 1.38, -0.8], [s * 0.92, 2.08, -0.59], 0.05, paint);
    bar([s * 0.92, 0.7, 0.85], [s * 0.92, 2.08, 0.82], 0.055, paint);
    bar([s * 0.86, 1.55, -0.71], [s * 0.86, 1.85, -0.62], 0.018, black);
  }
  const ws = add(new THREE.PlaneGeometry(1.8, 0.66), glass, 0, 1.72, -0.69);
  ws.rotation.x = 0.29;
  add(new THREE.PlaneGeometry(1.76, 0.55), glass, 0, 1.8, 0.87);
  const film = add(new THREE.PlaneGeometry(1.8, 0.66), new THREE.MeshBasicMaterial({ map: M.dirtTex, transparent: true, depthWrite: false }), 0, 1.72, -0.688);
  film.rotation.x = 0.29;
  film.castShadow = false;
  for (let i = -4; i <= 4; i++) cyl(0.012, 0.02, steel, i * 0.2, 2.04, -0.55, 'z');
  const wiperL = bar([-0.55, 1.42, -0.8], [-0.1, 1.5, -0.77], 0.008, black);
  const wiperR = bar([0.25, 1.42, -0.8], [0.7, 1.5, -0.77], 0.008, black);

  // Doors + SD-249 plates
  for (const s of [-1, 1]) {
    const d = new THREE.Group();
    d.position.set(s * 0.98, 0, -0.7);
    bodyGroup.add(d);
    bBox(0.07, 0.7, 1.38, paint, 0, 1.04, 0.72, d);
    bBox(0.02, 0.5, 1.2, dark, -s * 0.045, 1.04, 0.72, d);
    bar([0, 1.4, 0.04], [0, 2.02, 0.2], 0.03, paint, d);
    bar([0, 2.02, 0.2], [0, 2.02, 1.38], 0.03, paint, d);
    bar([0, 2.02, 1.38], [0, 1.4, 1.4], 0.03, paint, d);
    const dg = add(new THREE.PlaneGeometry(1.16, 0.58), glass, 0, 1.7, 0.78, d);
    dg.rotation.y = Math.PI / 2;
    bBox(0.04, 0.04, 0.18, black, s * 0.06, 1.3, 1.18, d);
    bar([0, 1.4, 0.12], [s * 0.22, 1.5, 0.1], 0.018, black, d);
    bBox(0.07, 0.3, 0.18, dark, s * 0.25, 1.55, 0.1, d);
    const pMesh = add(new THREE.PlaneGeometry(0.55, 0.2), new THREE.MeshBasicMaterial({ map: M.plateTex, transparent: true }), s * 0.04, 1.1, 0.7, d);
    pMesh.rotation.y = s * Math.PI / 2;
  }

  // Bed, snorkel, antenna, headache rack, sandbags, ammo crates, jerrycan
  bBox(1.92, 0.08, 1.55, dark, 0, 0.82, 1.67);
  for (const s of [-1, 1]) bBox(0.09, 0.45, 1.55, paint, s * 0.96, 1.07, 1.67);
  bBox(1.92, 0.45, 0.09, paint, 0, 1.07, 2.4);
  bar([-0.9, 1.3, 0.98], [-0.95, 3.0, 1.05], 0.008, black);
  bar([0.99, 1.2, -0.9], [0.99, 2.2, -0.6], 0.075, black);
  cyl(0.11, 0.14, black, 0.99, 2.27, -0.6);
  bar([0, 1.4, -0.775], [0, 2.06, -0.575], 0.035, paint);
  bBox(0.3, 0.09, 0.04, black, 0, 1.96, -0.52);
  for (let x = -0.6; x <= 0.6; x += 0.3) bar([x, 1.3, 0.94], [x, 2.08, 0.94], 0.025, paint);
  bar([-0.95, 2.08, 0.94], [0.95, 2.08, 0.94], 0.035, paint);

  const bag = (x: number, y: number, z: number, r: number) => {
    const b = add(new THREE.CapsuleGeometry(0.1, 0.3, 4, 8), M.wornCanvas, x, y, z);
    b.rotation.set(Math.PI / 2, 0, r);
    b.scale.z = 0.65;
  };
  bag(-0.96, 1.36, 1.5, 0);
  bag(-0.96, 1.36, 1.95, 0.08);
  bag(0.96, 1.36, 1.75, -0.05);
  bag(0.55, 0.94, 1.25, 1.5);
  for (const x of [-0.62, -0.2]) {
    bBox(0.36, 0.3, 0.26, paint, x, 1.01, 1.12);
    bBox(0.1, 0.03, 0.05, black, x, 1.18, 1.12);
  }
  bBox(0.34, 0.46, 0.15, paint, -0.55, 1.08, 2.52, bodyGroup, 0.05);

  // Heavy MG on rotating tripod turret
  for (const [x, z] of [[-0.4, 1.5], [0.4, 1.5], [0, 2.1]] as Array<[number, number]>) {
    bar([x, 0.86, z], [0, 1.95, 1.7], 0.035, dark);
  }
  cyl(0.06, 0.6, dark, 0, 2.15, 1.7);
  const turretPivot = new THREE.Group();
  turretPivot.name = 'gunTurret';
  turretPivot.position.set(0, 2.5, 1.7);
  bodyGroup.add(turretPivot);
  bBox(0.17, 0.2, 0.7, black, 0, 0, 0.05, turretPivot);
  cyl(0.034, 1.1, black, 0, 0.02, -0.85, 'z', turretPivot, 10);
  cyl(0.05, 0.16, black, 0, 0.02, -1.45, 'z', turretPivot, 10);
  for (let i = 0; i < 6; i++) cyl(0.052, 0.022, dark, 0, 0.02, -0.4 - i * 0.08, 'z', turretPivot, 8);
  bBox(0.26, 0.26, 0.3, paint, 0.24, -0.06, 0, turretPivot);
  for (const x of [-0.07, 0.07]) cyl(0.025, 0.18, cloth, x, -0.02, 0.48, 'y', turretPivot, 8);

  // Rivets (InstancedMesh — 1 draw call)
  const rivetSpots: Array<[number, number, number]> = [];
  for (const s of [-1, 1]) {
    for (let z = -2.15; z < -0.85; z += 0.2) rivetSpots.push([s * 0.76, 1.25, z]);
    for (let z = 1; z < 2.4; z += 0.2) rivetSpots.push([s * 1.01, 1.26, z]);
  }
  const rv = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 6, 4), steel, rivetSpots.length);
  const mx = new THREE.Matrix4();
  rivetSpots.forEach((p, i) => rv.setMatrixAt(i, mx.makeTranslation(...p)));
  bodyGroup.add(rv);

  // Interior: dashboard, seats, gear levers, pedals, live screens & steering wheel
  bBox(1.86, 0.34, 0.34, dark, 0, 1.17, -0.57, bodyGroup, 0.07);
  bBox(0.56, 0.07, 0.2, dark, -0.45, 1.43, -0.56);
  for (const x of [-0.48, 0.48]) {
    bBox(0.56, 0.14, 0.55, cloth, x, 0.9, 0.3, bodyGroup, 0.05);
    const bk = bBox(0.56, 0.68, 0.13, cloth, x, 1.28, 0.62, bodyGroup, 0.05);
    bk.rotation.x = 0.12;
    bBox(0.28, 0.18, 0.1, cloth, x, 1.73, 0.68, bodyGroup, 0.04);
  }
  bBox(0.24, 0.22, 0.9, dark, 0, 0.83, 0.05);
  const gearLeverPivot = new THREE.Group();
  gearLeverPivot.position.set(-0.04, 0.93, -0.15);
  bodyGroup.add(gearLeverPivot);
  bar([0, 0, 0], [0, 0.21, 0.05], 0.014, steel, gearLeverPivot);
  add(new THREE.SphereGeometry(0.035, 10, 8), black, 0, 0.22, 0.05, gearLeverPivot);
  const transferLeverPivot = new THREE.Group();
  transferLeverPivot.position.set(0.07, 0.93, -0.15);
  bodyGroup.add(transferLeverPivot);
  bar([0, 0, 0], [0, 0.21, 0.05], 0.014, steel, transferLeverPivot);
  add(new THREE.SphereGeometry(0.035, 10, 8), black, 0, 0.22, 0.05, transferLeverPivot);
  for (const x of [-0.6, -0.45, -0.3]) bBox(0.08, 0.13, 0.025, steel, x, 0.84, -0.62).rotation.x = -0.5;

  // Live analog/digital dashboard cluster canvas + GPS + 148.50 MHz radio
  const makeScreen = (w: number, h: number, cw: number, ch: number, x: number, y: number, z: number) => {
    const cv = document.createElement('canvas');
    cv.width = cw;
    cv.height = ch;
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), x, y, z);
    return { t, g: cv.getContext('2d')! };
  };
  const cluster = makeScreen(0.44, 0.2, 512, 232, -0.45, 1.31, -0.395);
  const radio = makeScreen(0.14, 0.06, 140, 60, 0.6, 1.24, -0.395);
  bBox(0.32, 0.13, 0.03, black, 0.6, 1.23, -0.415);
  radio.g.fillStyle = '#9fd062';
  radio.g.fillRect(0, 0, 140, 60);
  radio.g.fillStyle = '#132008';
  radio.g.font = 'bold 22px monospace';
  radio.g.fillText('148.50 MHz', 4, 38);
  radio.t.needsUpdate = true;

  // Steering wheel
  const column = new THREE.Group();
  column.position.set(-0.45, 1.165, -0.2);
  column.rotation.x = -0.32;
  bodyGroup.add(column);
  const steeringWheelPivot = new THREE.Group();
  column.add(steeringWheelPivot);
  add(new THREE.TorusGeometry(0.19, 0.027, 10, 28), black, 0, 0, 0, steeringWheelPivot);
  cyl(0.065, 0.05, dark, 0, 0, 0, 'z', steeringWheelPivot, 10);
  for (const a of [0, Math.PI, -Math.PI / 2]) bar([0, 0, 0], [Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0], 0.018, dark, steeringWheelPivot);

  // Wheels + Spare tire
  const wheelRadius = 0.44;
  const frontLeftPivot = new THREE.Group();
  const frontRightPivot = new THREE.Group();
  frontLeftPivot.position.set(-0.95, 0.47, -1.6);
  frontRightPivot.position.set(0.95, 0.47, -1.6);
  const fl = buildWarehouseWheel(M, wheelRadius, 0.3, paint, -1);
  const fr = buildWarehouseWheel(M, wheelRadius, 0.3, paint, 1);
  const rl = buildWarehouseWheel(M, wheelRadius, 0.3, paint, -1);
  const rr = buildWarehouseWheel(M, wheelRadius, 0.3, paint, 1);
  frontLeftPivot.add(fl);
  frontRightPivot.add(fr);
  rl.position.set(-0.95, 0.47, 1.55);
  rr.position.set(0.95, 0.47, 1.55);
  bodyGroup.add(frontLeftPivot, frontRightPivot, rl, rr);
  const spare = buildWarehouseWheel(M, wheelRadius * 0.9, 0.26, paint, 1);
  spare.position.set(0.5, 1.22, 2.62);
  spare.rotation.y = Math.PI / 2;
  bodyGroup.add(spare);
  addContactShadow(group, M.shadeTex, 3.4, 6.4);

  // Live Cockpit updater wired directly to engine.ts
  let lastDraw = 0;
  const drawDial = (g: CanvasRenderingContext2D, x: number, y: number, r: number, v: number, max: number, label: string) => {
    const A = (f: number) => ((-225 + 270 * f) * Math.PI) / 180;
    const pt = (f: number, d: number): [number, number] => [x + Math.cos(A(f)) * d, y + Math.sin(A(f)) * d];
    g.fillStyle = '#0c100a';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = '#8d9086';
    g.stroke();
    for (let i = 0; i <= 10; i++) {
      const f = i / 10;
      g.strokeStyle = f > 0.8 ? '#ff4a30' : '#e4f5d8';
      g.lineWidth = i % 2 === 0 ? 3 : 1.5;
      g.beginPath();
      g.moveTo(...pt(f, r * 0.9));
      g.lineTo(...pt(f, r * 0.72));
      g.stroke();
    }
    g.fillStyle = '#ffb32e';
    g.font = 'bold 12px monospace';
    g.textAlign = 'center';
    g.fillText(label, x, y + r * 0.48);
    const f = Math.max(0, Math.min(1, v / max));
    g.strokeStyle = '#ff6a14';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(...pt(f, -r * 0.16));
    g.lineTo(...pt(f, r * 0.82));
    g.stroke();
  };

  const cockpit: VehicleCockpitRig = {
    steeringWheelPivot,
    speedNeedlePivot: new THREE.Group(),
    rpmNeedlePivot: new THREE.Group(),
    fuelNeedlePivot: new THREE.Group(),
    tempNeedlePivot: new THREE.Group(),
    gearLeverPivot,
    transferLeverPivot,
    wipers: [wiperL, wiperR],
    driverEyeLocal: new THREE.Vector3(-0.45, 1.74, 0.27),
    lookTargetLocal: new THREE.Vector3(-0.45, 1.52, -4.0),
    odometerTotalKm: 12480,
    updateCockpit(speedKmh, rpm01, gearMode, autoGear, driveMode, steerAngleRad, elapsedSec, distanceDeltaKm) {
      cockpit.odometerTotalKm += distanceDeltaKm;
      steeringWheelPivot.rotation.z = -steerAngleRad * 3.8;
      gearLeverPivot.rotation.x = gearMode === 'R' ? -0.35 : gearMode === 'N' ? -0.04 : 0.12 + autoGear * 0.03;
      transferLeverPivot.rotation.x = driveMode === '4wd' ? -0.32 : 0.16;
      if (elapsedSec - lastDraw < 0.09) return;
      lastDraw = elapsedSec;
      const g = cluster.g;
      g.fillStyle = '#090b08';
      g.fillRect(0, 0, 512, 232);
      drawDial(g, 114, 126, 94, rpm01 * 8, 8, 'RPM');
      drawDial(g, 398, 126, 94, speedKmh, 200, 'KM/H');
      g.fillStyle = '#132014';
      g.fillRect(216, 112, 80, 52);
      g.fillStyle = '#8dffa6';
      g.font = 'bold 28px monospace';
      g.textAlign = 'center';
      g.fillText(`${Math.round(speedKmh)}`, 256, 144);
      g.font = 'bold 12px monospace';
      g.fillText(`${Math.floor(cockpit.odometerTotalKm)}`, 256, 159);
      cluster.t.needsUpdate = true;
    },
  };
  cockpit.updateCockpit(0, 0.14, 'D', 1, '4wd', 0, 1, 0);

  return {
    group,
    bodyGroup,
    frontLeftPivot,
    frontRightPivot,
    wheels: [fl, fr, rl, rr],
    headlightMats: [lamp],
    headlightCones: cones,
    brakeLightMats: [tail],
    reverseLightMats: [revMat],
    markerLightMats: [amber],
    wheelRadius,
    wheelPositions: {
      fl: { lx: -0.95, lz: -1.6 },
      fr: { lx: 0.95, lz: -1.6 },
      rl: { lx: -0.95, lz: 1.55 },
      rr: { lx: 0.95, lz: 1.55 },
    },
    turretPivot,
    cockpit,
    isTracked: false,
    trackWidth: 1.9,
  };
}
