import * as THREE from 'three';

export interface ProceduralTexturePack {
  sandMap: THREE.CanvasTexture;
  sandBump: THREE.CanvasTexture;
  sandRoughness: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  concreteRoughness: THREE.CanvasTexture;
  concreteCrackedMap: THREE.CanvasTexture;
  concreteChippedMap: THREE.CanvasTexture;
  stuccoMap: THREE.CanvasTexture;
  rebarMap: THREE.CanvasTexture;
  rustSteelMap: THREE.CanvasTexture;
  rustSteelBump: THREE.CanvasTexture;
  rustSteelRoughness: THREE.CanvasTexture;
  rustSteelMetalness: THREE.CanvasTexture;
  militaryOliveMap: THREE.CanvasTexture;
  militaryDesertMap: THREE.CanvasTexture;
  militaryEnemyMap: THREE.CanvasTexture;
  armorBump: THREE.CanvasTexture;
  armorRoughness: THREE.CanvasTexture;
  armorMetalness: THREE.CanvasTexture;
  weaponWoodMap: THREE.CanvasTexture;
  weaponWoodBump: THREE.CanvasTexture;
  weaponSteelMap: THREE.CanvasTexture;
  weaponSteelRoughness: THREE.CanvasTexture;
  weaponSteelMetalness: THREE.CanvasTexture;
  metalBump: THREE.CanvasTexture;
  tileFloorMap: THREE.CanvasTexture;
  elevatorSteelMap: THREE.CanvasTexture;
  woodCrateMap: THREE.CanvasTexture;
  bulletHoleMap: THREE.CanvasTexture;
  scorchCraterMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  softParticleMap: THREE.CanvasTexture;
  radarScreenMap: THREE.CanvasTexture;
  windowFacadeMap: THREE.CanvasTexture;
  windowFacadeEmissive: THREE.CanvasTexture;
  runwayMap: THREE.CanvasTexture;
  plazaTileMap: THREE.CanvasTexture;
  friendlyFlagMap: THREE.CanvasTexture;
  enemyFlagMap: THREE.CanvasTexture;
  puddleMaskMap: THREE.CanvasTexture;
  oilSlickMap: THREE.CanvasTexture;
  stretchedSpecDecalMap: THREE.CanvasTexture;
  tireTreadBump: THREE.CanvasTexture;
  plateFriendlyMap: THREE.CanvasTexture;
  plateEnemyMap: THREE.CanvasTexture;
  doorSteelMap: THREE.CanvasTexture;
  doorWoodMap: THREE.CanvasTexture;
  doorBump: THREE.CanvasTexture;
  interiorWallMap: THREE.CanvasTexture;
  ceilingGridMap: THREE.CanvasTexture;
  wallMapPosterMap: THREE.CanvasTexture;
  corrugatedMetalMap: THREE.CanvasTexture;
  corrugatedBump: THREE.CanvasTexture;
  sandTrackMap: THREE.CanvasTexture;
  tankTrackMap: THREE.CanvasTexture;
  asphaltSkidMap: THREE.CanvasTexture;
  dustPuffMap: THREE.CanvasTexture;
  signCache: Map<string, { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture }>;
  dispose: () => void;
}

const FONT_STACK = 'system-ui, "Segoe UI", Tahoma, Arial, sans-serif';

function hash2D(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

let _texMaxDim = 512;

export function setProceduralTextureMaxDim(maxDim: number): void {
  _texMaxDim = Math.max(128, Math.min(1024, Math.round(maxDim)));
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const maxSide = Math.max(w, h);
  const scale = maxSide > _texMaxDim ? _texMaxDim / maxSide : 1;
  const cw = Math.max(32, Math.round(w * scale));
  const ch = Math.max(32, Math.round(h * scale));
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d')!;
  if (scale !== 1) ctx.scale(scale, scale);
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  {
    color = true,
    repeatX = 1,
    repeatY = 1,
    anisotropy = 4,
    wrap = true,
  }: { color?: boolean; repeatX?: number; repeatY?: number; anisotropy?: number; wrap?: boolean } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createArabicSignTexture(
  textAr: string,
  options: {
    bg?: string;
    fg?: string;
    border?: string;
    accent?: string;
    subTextAr?: string;
    width?: number;
    height?: number;
    anisotropy?: number;
  } = {},
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const width = options.width ?? 512;
  const height = options.height ?? 160;
  const bg = options.bg ?? '#1b201c';
  const fg = options.fg ?? '#f5e8cc';
  const border = options.border ?? '#d9a441';
  const accent = options.accent ?? '#22c5a6';

  const [c, ctx] = makeCanvas(width, height);
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Background plate with brushed grit
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, 'rgba(255,255,255,0.08)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.32)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Outer tactical frame
  ctx.strokeStyle = border;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  // Side accent bar on right (RTL anchor)
  ctx.fillStyle = accent;
  ctx.fillRect(width - 28, 16, 10, height - 32);

  // Rivets in corners
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (const [rx, ry] of [
    [22, 22],
    [width - 22, 22],
    [22, height - 22],
    [width - 22, height - 22],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Main Arabic text
  const mainY = options.subTextAr ? height * 0.44 : height * 0.52;
  ctx.font = `900 ${Math.round(height * 0.36)}px ${FONT_STACK}`;
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.strokeText(textAr, width * 0.49, mainY);
  ctx.fillStyle = fg;
  ctx.fillText(textAr, width * 0.49, mainY);

  if (options.subTextAr) {
    ctx.font = `700 ${Math.round(height * 0.16)}px ${FONT_STACK}`;
    ctx.fillStyle = accent;
    ctx.fillText(options.subTextAr, width * 0.49, height * 0.76);
  }

  // Emissive mask (strictly black background so only Arabic letters + accent strips bloom!)
  const [ec, ectx] = makeCanvas(width, height);
  ectx.direction = 'rtl';
  ectx.textAlign = 'center';
  ectx.textBaseline = 'middle';
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, width, height);
  // Glowing RTL accent bar + subtle top/bottom edge pips
  ectx.fillStyle = accent;
  ectx.fillRect(width - 28, 16, 10, height - 32);
  ectx.fillRect(18, height - 18, width - 52, 4);
  ectx.strokeStyle = accent;
  ectx.lineWidth = 3;
  ectx.strokeRect(10, 10, width - 20, height - 20);
  ectx.font = `900 ${Math.round(height * 0.36)}px ${FONT_STACK}`;
  ectx.fillStyle = fg;
  ectx.fillText(textAr, width * 0.49, mainY);
  if (options.subTextAr) {
    ectx.font = `700 ${Math.round(height * 0.16)}px ${FONT_STACK}`;
    ectx.fillStyle = accent;
    ectx.fillText(options.subTextAr, width * 0.49, height * 0.76);
  }

  const map = finalizeTexture(c, { color: true, wrap: false, anisotropy: options.anisotropy ?? 4 });
  const emissiveMap = finalizeTexture(ec, { color: true, wrap: false, anisotropy: options.anisotropy ?? 4 });
  return { map, emissiveMap };
}

export function createTexturePack(maxAnisotropy: number): ProceduralTexturePack {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const created: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    created.push(t);
    return t;
  };

  // 1. Desert Sand Ripples (1024x1024 seamless albedo + linear bump + linear roughness)
  const [sandC, sandCtx] = makeCanvas(1024, 1024);
  const [sandBC, sandBCtx] = makeCanvas(1024, 1024);
  const [sandRC, sandRCtx] = makeCanvas(1024, 1024);
  sandCtx.fillStyle = '#c49b66';
  sandCtx.fillRect(0, 0, 1024, 1024);
  sandBCtx.fillStyle = '#808080';
  sandBCtx.fillRect(0, 0, 1024, 1024);
  sandRCtx.fillStyle = '#dcdcdc';
  sandRCtx.fillRect(0, 0, 1024, 1024);

  // Seamless periodic windblown dune ripples (tile cleanly across 1024px)
  for (let y = 0; y < 1024; y += 2) {
    const ph = (y / 1024) * Math.PI * 2;
    const wave =
      Math.sin(ph * 18) * 0.55 +
      Math.sin(ph * 9 + 1.2) * 0.25 +
      Math.cos(ph * 36 + 0.5) * 0.14;
    const w01 = Math.max(0, Math.min(1, wave * 0.5 + 0.5));
    const r = Math.round(166 + w01 * 48);
    const g = Math.round(126 + w01 * 40);
    const b = Math.round(78 + w01 * 28);
    sandCtx.fillStyle = `rgba(${r},${g},${b},0.34)`;
    sandCtx.fillRect(0, y, 1024, 2);
    const bVal = Math.round(88 + w01 * 80);
    sandBCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    sandBCtx.fillRect(0, y, 1024, 2);
    const rVal = Math.round(234 - w01 * 28);
    sandRCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    sandRCtx.fillRect(0, y, 1024, 2);
  }
  // Subtle meandering cross-wind dune crests
  sandCtx.strokeStyle = 'rgba(232, 198, 146, 0.16)';
  sandBCtx.strokeStyle = 'rgba(218, 218, 218, 0.28)';
  for (let k = 0; k < 14; k++) {
    const baseY = (k / 14) * 1024;
    sandCtx.lineWidth = 3 + (k % 3) * 1.5;
    sandBCtx.lineWidth = 4;
    sandCtx.beginPath();
    sandBCtx.beginPath();
    for (let x = 0; x <= 1024; x += 32) {
      const yy = baseY + Math.sin((x / 1024) * Math.PI * 2 * (1 + (k % 2)) + k * 0.9) * 16;
      if (x === 0) {
        sandCtx.moveTo(x, yy);
        sandBCtx.moveTo(x, yy);
      } else {
        sandCtx.lineTo(x, yy);
        sandBCtx.lineTo(x, yy);
      }
    }
    sandCtx.stroke();
    sandBCtx.stroke();
  }
  // Quartz grains & fine desert pebbles
  for (let i = 0; i < 16000; i++) {
    const x = hash2D(i, 1, 3) * 1024;
    const y = hash2D(i, 2, 7) * 1024;
    const rr = hash2D(i, 3, 11) > 0.97 ? 2.5 + hash2D(i, 4, 13) * 3.5 : 1.5;
    const dark = hash2D(i, 5, 17) > 0.5;
    sandCtx.fillStyle = dark ? 'rgba(88, 64, 38, 0.22)' : 'rgba(240, 212, 158, 0.22)';
    sandCtx.fillRect(x, y, rr, rr);
    sandBCtx.fillStyle = dark ? 'rgba(54,54,54,0.38)' : 'rgba(224,224,224,0.34)';
    sandBCtx.fillRect(x, y, rr, rr);
    if (i % 2 === 0) {
      sandRCtx.fillStyle = dark ? '#ececec' : '#b2b2b2';
      sandRCtx.fillRect(x, y, rr + 1, rr + 1);
    }
  }

  const sandMap = track(finalizeTexture(sandC, { color: true, repeatX: 160, repeatY: 96, anisotropy: aniso }));
  const sandBump = track(finalizeTexture(sandBC, { color: false, repeatX: 160, repeatY: 96, anisotropy: aniso }));
  const sandRoughness = track(finalizeTexture(sandRC, { color: false, repeatX: 160, repeatY: 96, anisotropy: aniso }));

  // 2. Cracked Weathered Asphalt Highway (1024x1024 seamless: tire tracks, sand edges, oil patches, cracks)
  const [aspC, aspCtx] = makeCanvas(1024, 1024);
  const [aspBC, aspBCtx] = makeCanvas(1024, 1024);
  const [aspRC, aspRCtx] = makeCanvas(1024, 1024);
  aspCtx.fillStyle = '#33312d';
  aspCtx.fillRect(0, 0, 1024, 1024);
  aspBCtx.fillStyle = '#808080';
  aspBCtx.fillRect(0, 0, 1024, 1024);
  aspRCtx.fillStyle = '#d4d4d4';
  aspRCtx.fillRect(0, 0, 1024, 1024);

  // Coarse bitumen & crushed mineral aggregate
  for (let i = 0; i < 22000; i++) {
    const x = hash2D(i, 1, 23) * 1024;
    const y = hash2D(i, 2, 29) * 1024;
    const v = 30 + Math.floor(hash2D(i, 3, 31) * 52);
    const sz = hash2D(i, 4, 37) > 0.92 ? 3 : 2;
    aspCtx.fillStyle = `rgba(${v + 4},${v + 2},${v},0.46)`;
    aspCtx.fillRect(x, y, sz, sz);
    const bv = Math.min(255, Math.max(0, v * 3));
    aspBCtx.fillStyle = `rgba(${bv},${bv},${bv},0.36)`;
    aspBCtx.fillRect(x, y, sz, sz);
    if (i % 3 === 0) {
      const rv = hash2D(i, 5, 41) > 0.5 ? 232 : 178;
      aspRCtx.fillStyle = `rgba(${rv},${rv},${rv},0.35)`;
      aspRCtx.fillRect(x, y, sz, sz);
    }
  }
  // Dual-lane worn dark tire tracks (smoother glossy roughness along wheel paths)
  for (const tx of [190, 340, 684, 834]) {
    const tg = aspCtx.createLinearGradient(tx - 58, 0, tx + 58, 0);
    tg.addColorStop(0, 'rgba(18,17,16,0)');
    tg.addColorStop(0.5, 'rgba(14,13,12,0.44)');
    tg.addColorStop(1, 'rgba(18,17,16,0)');
    aspCtx.fillStyle = tg;
    aspCtx.fillRect(tx - 58, 0, 116, 1024);

    const rg = aspRCtx.createLinearGradient(tx - 58, 0, tx + 58, 0);
    rg.addColorStop(0, 'rgba(140,140,140,0)');
    rg.addColorStop(0.5, 'rgba(128,128,128,0.52)');
    rg.addColorStop(1, 'rgba(140,140,140,0)');
    aspRCtx.fillStyle = rg;
    aspRCtx.fillRect(tx - 58, 0, 116, 1024);
  }
  // Subtle dark oil stains / engine drip patches (lower roughness so sky glints off them!)
  for (let o = 0; o < 12; o++) {
    const ox = 160 + hash2D(o, 1, 77) * 704;
    const oy = hash2D(o, 2, 83) * 1024;
    const rx = 18 + hash2D(o, 3, 89) * 38;
    const ry = 32 + hash2D(o, 4, 93) * 74;
    aspCtx.save();
    aspCtx.translate(ox, oy);
    aspCtx.scale(1, ry / rx);
    const og = aspCtx.createRadialGradient(0, 0, 2, 0, 0, rx);
    og.addColorStop(0, 'rgba(10, 9, 8, 0.56)');
    og.addColorStop(0.65, 'rgba(18, 16, 14, 0.25)');
    og.addColorStop(1, 'rgba(18, 16, 14, 0)');
    aspCtx.fillStyle = og;
    aspCtx.beginPath();
    aspCtx.arc(0, 0, rx, 0, Math.PI * 2);
    aspCtx.fill();
    aspCtx.restore();

    aspRCtx.save();
    aspRCtx.translate(ox, oy);
    aspRCtx.scale(1, ry / rx);
    const org = aspRCtx.createRadialGradient(0, 0, 2, 0, 0, rx);
    org.addColorStop(0, 'rgba(168, 168, 168, 0.42)');
    org.addColorStop(1, 'rgba(210, 210, 210, 0)');
    aspRCtx.fillStyle = org;
    aspRCtx.beginPath();
    aspRCtx.arc(0, 0, rx, 0, Math.PI * 2);
    aspRCtx.fill();
    aspRCtx.restore();
  }
  // Windblown sand drift along road shoulders (high rough matte sand)
  for (const [startX, endX, width] of [
    [0, 152, 152],
    [1024, 872, 152],
  ] as Array<[number, number, number]>) {
    const sg = aspCtx.createLinearGradient(startX, 0, endX, 0);
    sg.addColorStop(0, 'rgba(196, 157, 102, 0.78)');
    sg.addColorStop(0.55, 'rgba(188, 150, 98, 0.28)');
    sg.addColorStop(1, 'rgba(188, 150, 98, 0)');
    aspCtx.fillStyle = sg;
    aspCtx.fillRect(Math.min(startX, endX), 0, width, 1024);

    const srg = aspRCtx.createLinearGradient(startX, 0, endX, 0);
    srg.addColorStop(0, 'rgba(246,246,246,0.9)');
    srg.addColorStop(1, 'rgba(246,246,246,0)');
    aspRCtx.fillStyle = srg;
    aspRCtx.fillRect(Math.min(startX, endX), 0, width, 1024);
  }
  // Faded weathered white edge lines & amber dashed centerline
  aspCtx.fillStyle = 'rgba(232, 222, 196, 0.68)';
  aspCtx.fillRect(72, 0, 16, 1024);
  aspCtx.fillRect(936, 0, 16, 1024);
  aspCtx.fillStyle = 'rgba(238, 190, 86, 0.86)';
  for (let y = 32; y < 1024; y += 256) {
    aspCtx.fillRect(500, y, 24, 136);
  }
  // Chip flecks on painted stripes so lines look driven over
  for (let i = 0; i < 600; i++) {
    const sx = i % 2 === 0 ? 72 + hash2D(i, 1, 55) * 16 : i % 3 === 0 ? 936 + hash2D(i, 2, 55) * 16 : 500 + hash2D(i, 3, 55) * 24;
    const sy = hash2D(i, 4, 59) * 1024;
    aspCtx.fillStyle = 'rgba(42,38,34,0.45)';
    aspCtx.fillRect(sx, sy, 3, 4);
  }
  // Networked asphalt alligator & transverse cracks (both albedo and bump!)
  aspCtx.strokeStyle = 'rgba(12,11,10,0.72)';
  aspBCtx.strokeStyle = 'rgba(18,18,18,0.85)';
  aspCtx.lineWidth = 2.6;
  aspBCtx.lineWidth = 4;
  for (let k = 0; k < 14; k++) {
    let cx = hash2D(k, 1, 91) * 840 + 92;
    let cy = hash2D(k, 2, 97) * 1024;
    aspCtx.beginPath();
    aspBCtx.beginPath();
    aspCtx.moveTo(cx, cy);
    aspBCtx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (hash2D(k, s, 101) - 0.5) * 86;
      cy += hash2D(k, s, 103) * 62;
      aspCtx.lineTo(cx, cy);
      aspBCtx.lineTo(cx, cy);
      // Secondary fork
      if (s === 2 || s === 4) {
        const fx = cx + (hash2D(k, s, 111) - 0.5) * 64;
        const fy = cy + (hash2D(k, s, 113) - 0.2) * 48;
        aspCtx.moveTo(cx, cy);
        aspCtx.lineTo(fx, fy);
        aspCtx.moveTo(cx, cy);
        aspBCtx.moveTo(cx, cy);
        aspBCtx.lineTo(fx, fy);
        aspBCtx.moveTo(cx, cy);
      }
    }
    aspCtx.stroke();
    aspBCtx.stroke();
  }
  const asphaltMap = track(finalizeTexture(aspC, { color: true, repeatX: 1, repeatY: 1, anisotropy: aniso }));
  const asphaltBump = track(finalizeTexture(aspBC, { color: false, repeatX: 1, repeatY: 1, anisotropy: aniso }));
  const asphaltRoughness = track(finalizeTexture(aspRC, { color: false, repeatX: 1, repeatY: 1, anisotropy: aniso }));

  // 3. Runway pavement (centerline + threshold stripes + tire marks)
  const [rwC, rwCtx] = makeCanvas(512, 512);
  rwCtx.fillStyle = '#2d2d2c';
  rwCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6000; i++) {
    const x = hash2D(i, 1, 41) * 512;
    const y = hash2D(i, 2, 43) * 512;
    const v = 34 + Math.floor(hash2D(i, 3, 47) * 30);
    rwCtx.fillStyle = `rgb(${v},${v},${v})`;
    rwCtx.fillRect(x, y, 2, 2);
  }
  rwCtx.fillStyle = 'rgba(245, 240, 224, 0.85)';
  rwCtx.fillRect(24, 0, 10, 512);
  rwCtx.fillRect(478, 0, 10, 512);
  for (let y = 24; y < 512; y += 128) {
    rwCtx.fillRect(248, y, 16, 72);
  }
  // Tire skid streaks
  rwCtx.fillStyle = 'rgba(12,12,12,0.22)';
  rwCtx.fillRect(190, 0, 32, 512);
  rwCtx.fillRect(290, 0, 32, 512);
  const runwayMap = track(finalizeTexture(rwC, { color: true, repeatX: 1, repeatY: 18, anisotropy: aniso }));

  // 4. Clean Poured Architectural Concrete (1024x1024 seamless PBR + Damage Variants)
  const drawConcreteBase = (
    ctx: CanvasRenderingContext2D,
    logicalW: number,
    bctx?: CanvasRenderingContext2D,
    rctx?: CanvasRenderingContext2D,
  ) => {
    const W = logicalW;
    const sc = W / 512;
    ctx.fillStyle = '#b4ab9c';
    ctx.fillRect(0, 0, W, W);
    if (bctx) {
      bctx.fillStyle = '#848484';
      bctx.fillRect(0, 0, W, W);
    }
    if (rctx) {
      rctx.fillStyle = '#d8d8d8';
      rctx.fillRect(0, 0, W, W);
    }
    // Broad organic plaster/mineral mottling patches (wrapped seamlessly!)
    for (let i = 0; i < 64; i++) {
      const px = hash2D(i, 11, 5) * W;
      const py = hash2D(i, 17, 9) * W;
      const pr = (38 + hash2D(i, 23, 13) * 86) * sc;
      const light = hash2D(i, 29, 19) > 0.5;
      const g = ctx.createRadialGradient(px, py, 4 * sc, px, py, pr);
      g.addColorStop(0, light ? 'rgba(224, 216, 200, 0.14)' : 'rgba(94, 86, 74, 0.13)');
      g.addColorStop(1, 'rgba(180, 171, 156, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      if (rctx) {
        const rg = rctx.createRadialGradient(px, py, 4 * sc, px, py, pr);
        rg.addColorStop(0, light ? 'rgba(232,232,232,0.22)' : 'rgba(176,176,176,0.22)');
        rg.addColorStop(1, 'rgba(216,216,216,0)');
        rctx.fillStyle = rg;
        rctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
    }
    // Subtle horizontal formwork lift bands + crisp recessed seam lines
    for (let y = 0; y < W; y += Math.round(128 * sc)) {
      const shift = (hash2D(y, 3, 21) - 0.5) * 14;
      ctx.fillStyle = shift > 0 ? 'rgba(232,224,210,0.06)' : 'rgba(72,66,56,0.055)';
      ctx.fillRect(0, y, W, Math.round(128 * sc));
      ctx.fillStyle = 'rgba(64, 58, 49, 0.2)';
      ctx.fillRect(0, y, W, Math.max(2, Math.round(2 * sc)));
      if (bctx) {
        bctx.fillStyle = '#5e5e5e';
        bctx.fillRect(0, y, W, Math.max(2, Math.round(2 * sc)));
      }
    }
    // Subtle hair-fine weathering micro-fissures
    ctx.strokeStyle = 'rgba(62,56,48,0.22)';
    ctx.lineWidth = Math.max(1, sc);
    if (bctx) {
      bctx.strokeStyle = 'rgba(70,70,70,0.38)';
      bctx.lineWidth = Math.max(1, 1.5 * sc);
    }
    for (let k = 0; k < 10; k++) {
      let cx = hash2D(k, 1, 141) * W;
      let cy = hash2D(k, 2, 149) * W;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      if (bctx) {
        bctx.beginPath();
        bctx.moveTo(cx, cy);
      }
      for (let s = 0; s < 4; s++) {
        cx += (hash2D(k, s, 151) - 0.5) * 44 * sc;
        cy += hash2D(k, s, 157) * 32 * sc;
        ctx.lineTo(cx, cy);
        if (bctx) bctx.lineTo(cx, cy);
      }
      ctx.stroke();
      if (bctx) bctx.stroke();
    }
    // Fine sand-aggregate noise
    const speckles = W >= 1024 ? 14000 : 5400;
    for (let i = 0; i < speckles; i++) {
      const x = hash2D(i, 1, 51) * W;
      const y = hash2D(i, 2, 53) * W;
      const s = (1 + hash2D(i, 3, 59) * 2.2) * sc;
      const dark = hash2D(i, 4, 61) > 0.48;
      ctx.fillStyle = dark ? 'rgba(70, 64, 54, 0.09)' : 'rgba(232, 224, 210, 0.09)';
      ctx.fillRect(x, y, s, s);
      if (bctx) {
        bctx.fillStyle = dark ? 'rgba(88,88,88,0.18)' : 'rgba(168,168,168,0.16)';
        bctx.fillRect(x, y, s, s);
      }
      if (rctx && i % 2 === 0) {
        rctx.fillStyle = dark ? '#e6e6e6' : '#c0c0c0';
        rctx.fillRect(x, y, s, s);
      }
    }
    // Soft upper rain/dust weathering streaks
    const drip = ctx.createLinearGradient(0, 0, 0, 96 * sc);
    drip.addColorStop(0, 'rgba(62, 54, 44, 0.2)');
    drip.addColorStop(1, 'rgba(62, 54, 44, 0)');
    ctx.fillStyle = drip;
    ctx.fillRect(0, 0, W, 96 * sc);
  };

  const [conC, conCtx] = makeCanvas(1024, 1024);
  const [conBC, conBCtx] = makeCanvas(1024, 1024);
  const [conRC, conRCtx] = makeCanvas(1024, 1024);
  drawConcreteBase(conCtx, 1024, conBCtx, conRCtx);
  const concreteMap = track(finalizeTexture(conC, { color: true, repeatX: 1, repeatY: 1, anisotropy: aniso }));
  const concreteBump = track(finalizeTexture(conBC, { color: false, repeatX: 1, repeatY: 1, anisotropy: aniso }));
  const concreteRoughness = track(finalizeTexture(conRC, { color: false, repeatX: 1, repeatY: 1, anisotropy: aniso }));

  // Cracked concrete stage (for Rifle hits 1-2)
  const [ccC, ccCtx] = makeCanvas(512, 512);
  drawConcreteBase(ccCtx, 512);
  ccCtx.strokeStyle = 'rgba(26, 22, 18, 0.85)';
  ccCtx.lineWidth = 4;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + hash2D(i, 1, 88) * 0.4;
    let x = 256;
    let y = 256;
    ccCtx.beginPath();
    ccCtx.moveTo(x, y);
    for (let s = 1; s <= 4; s++) {
      x += Math.cos(a + (hash2D(i, s, 91) - 0.5) * 0.6) * 52;
      y += Math.sin(a + (hash2D(i, s, 93) - 0.5) * 0.6) * 52;
      ccCtx.lineTo(x, y);
    }
    ccCtx.stroke();
  }
  ccCtx.fillStyle = '#3b352e';
  ccCtx.beginPath();
  ccCtx.arc(256, 256, 46, 0, Math.PI * 2);
  ccCtx.fill();
  const concreteCrackedMap = track(finalizeTexture(ccC, { color: true, wrap: false, anisotropy: aniso }));

  // Chipped plaster stage (Rifle hits 3-4, showing rebar hints)
  const [chC, chCtx] = makeCanvas(512, 512);
  drawConcreteBase(chCtx, 512);
  chCtx.fillStyle = '#332820';
  chCtx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = 115 + hash2D(i, 7, 131) * 75;
    const px = 256 + Math.cos(a) * r;
    const py = 256 + Math.sin(a) * r;
    if (i === 0) chCtx.moveTo(px, py);
    else chCtx.lineTo(px, py);
  }
  chCtx.closePath();
  chCtx.fill();
  // Exposed rusty rebar bars inside chipped crater
  chCtx.strokeStyle = '#7c4324';
  chCtx.lineWidth = 10;
  for (let x = 140; x <= 372; x += 58) {
    chCtx.beginPath();
    chCtx.moveTo(x, 100);
    chCtx.lineTo(x, 412);
    chCtx.stroke();
  }
  for (let y = 140; y <= 372; y += 58) {
    chCtx.beginPath();
    chCtx.moveTo(100, y);
    chCtx.lineTo(412, y);
    chCtx.stroke();
  }
  const concreteChippedMap = track(finalizeTexture(chC, { color: true, wrap: false, anisotropy: aniso }));

  // 5. Sudanese-inspired warm stucco/mud-brick wall
  const [stuC, stuCtx] = makeCanvas(256, 256);
  stuCtx.fillStyle = '#c8aa7e';
  stuCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2500; i++) {
    const x = hash2D(i, 1, 71) * 256;
    const y = hash2D(i, 2, 73) * 256;
    stuCtx.fillStyle = hash2D(i, 3, 79) > 0.5 ? 'rgba(130, 96, 60, 0.14)' : 'rgba(242, 224, 190, 0.15)';
    stuCtx.fillRect(x, y, 3, 3);
  }
  const stuccoMap = track(finalizeTexture(stuC, { color: true, repeatX: 2, repeatY: 2, anisotropy: aniso }));

  // 6. Exposed Rusted Rebar Lattice (transparent)
  const [rebC, rebCtx] = makeCanvas(256, 256);
  rebCtx.clearRect(0, 0, 256, 256);
  for (let x = 32; x < 256; x += 64) {
    rebCtx.fillStyle = '#6e3a1f';
    rebCtx.fillRect(x - 6, 0, 12, 256);
    rebCtx.fillStyle = '#9c5c34';
    rebCtx.fillRect(x - 2, 0, 4, 256);
  }
  for (let y = 32; y < 256; y += 64) {
    rebCtx.fillStyle = '#5c3018';
    rebCtx.fillRect(0, y - 5, 256, 10);
    rebCtx.fillStyle = '#8b4d28';
    rebCtx.fillRect(0, y - 2, 256, 3);
  }
  const rebarMap = track(finalizeTexture(rebC, { color: true, wrap: false, anisotropy: aniso }));

  // 7. Rusted Steel (512x512 seamless PBR: albedo + linear bump + roughness + metalness)
  const [rsC, rsCtx] = makeCanvas(512, 512);
  const [rsBC, rsBCtx] = makeCanvas(512, 512);
  const [rsRC, rsRCtx] = makeCanvas(512, 512);
  const [rsMC, rsMCtx] = makeCanvas(512, 512);
  rsCtx.fillStyle = '#4e5256';
  rsCtx.fillRect(0, 0, 512, 512);
  rsBCtx.fillStyle = '#808080';
  rsBCtx.fillRect(0, 0, 512, 512);
  rsRCtx.fillStyle = '#686868'; // bare steel semi-gloss
  rsRCtx.fillRect(0, 0, 512, 512);
  rsMCtx.fillStyle = '#e0e0e0'; // bare steel metallic
  rsMCtx.fillRect(0, 0, 512, 512);
  // Brushed grain streaks
  for (let i = 0; i < 1600; i++) {
    const sy = hash2D(i, 1, 211) * 512;
    const sw = 40 + hash2D(i, 2, 223) * 160;
    const sx = hash2D(i, 3, 227) * 512;
    rsCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    rsCtx.fillRect(sx, sy, sw, 1);
  }
  // Oxidation / rust corrosion patches (non-metallic & high roughness!)
  for (let i = 0; i < 58; i++) {
    const rx = hash2D(i, 1, 233) * 512;
    const ry = hash2D(i, 2, 239) * 512;
    const rr = 14 + hash2D(i, 3, 241) * 44;
    const warm = hash2D(i, 4, 251) > 0.45;
    const g = rsCtx.createRadialGradient(rx, ry, 2, rx, ry, rr);
    g.addColorStop(0, warm ? 'rgba(138, 66, 30, 0.88)' : 'rgba(84, 42, 22, 0.82)');
    g.addColorStop(0.6, warm ? 'rgba(116, 56, 26, 0.45)' : 'rgba(66, 34, 20, 0.35)');
    g.addColorStop(1, 'rgba(78, 42, 24, 0)');
    rsCtx.fillStyle = g;
    rsCtx.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);

    const bg = rsBCtx.createRadialGradient(rx, ry, 2, rx, ry, rr);
    bg.addColorStop(0, 'rgba(42,42,42,0.85)');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    rsBCtx.fillStyle = bg;
    rsBCtx.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);

    const rg = rsRCtx.createRadialGradient(rx, ry, 2, rx, ry, rr);
    rg.addColorStop(0, 'rgba(242,242,242,0.95)');
    rg.addColorStop(1, 'rgba(104,104,104,0)');
    rsRCtx.fillStyle = rg;
    rsRCtx.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);

    const mg = rsMCtx.createRadialGradient(rx, ry, 2, rx, ry, rr);
    mg.addColorStop(0, 'rgba(22,22,22,0.95)');
    mg.addColorStop(1, 'rgba(224,224,224,0)');
    rsMCtx.fillStyle = mg;
    rsMCtx.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);
  }
  const rustSteelMap = track(finalizeTexture(rsC, { color: true, anisotropy: aniso }));
  const rustSteelBump = track(finalizeTexture(rsBC, { color: false, anisotropy: aniso }));
  const rustSteelRoughness = track(finalizeTexture(rsRC, { color: false, anisotropy: aniso }));
  const rustSteelMetalness = track(finalizeTexture(rsMC, { color: false, anisotropy: aniso }));

  // 8. Military Camo Armor (512x512 seamless albedo + armorBump + armorRoughness + armorMetalness)
  const makeCamo = (palette: [string, string, string]) => {
    const [mc, mctx] = makeCanvas(512, 512);
    mctx.fillStyle = palette[0];
    mctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 42; i++) {
      mctx.fillStyle = i % 2 === 0 ? palette[1] : palette[2];
      mctx.globalAlpha = 0.72;
      mctx.beginPath();
      mctx.ellipse(
        hash2D(i, 1, 17) * 512,
        hash2D(i, 2, 19) * 512,
        42 + hash2D(i, 3, 23) * 84,
        24 + hash2D(i, 4, 29) * 52,
        hash2D(i, 5, 31) * Math.PI,
        0,
        Math.PI * 2,
      );
      mctx.fill();
    }
    mctx.globalAlpha = 1;
    // Dust streaks & armor panel seam darkening
    for (let i = 0; i < 2400; i++) {
      const x = hash2D(i, 1, 163) * 512;
      const y = hash2D(i, 2, 167) * 512;
      mctx.fillStyle = i % 2 === 0 ? 'rgba(202, 172, 126, 0.08)' : 'rgba(20, 18, 15, 0.1)';
      mctx.fillRect(x, y, 2, 4);
    }
    mctx.strokeStyle = 'rgba(0,0,0,0.42)';
    mctx.lineWidth = 4;
    mctx.strokeRect(6, 6, 500, 500);
    mctx.strokeRect(256, 6, 250, 500);
    mctx.strokeRect(6, 256, 500, 250);
    // Chipped metallic edge highlights
    mctx.fillStyle = 'rgba(195, 200, 206, 0.45)';
    for (let i = 0; i < 90; i++) {
      const edgeX = i % 3 === 0 ? 8 : i % 3 === 1 ? 256 : 504;
      mctx.fillRect(edgeX + (hash2D(i, 1, 179) - 0.5) * 6, hash2D(i, 2, 181) * 512, 3, 4);
    }
    // Painted rivets
    mctx.fillStyle = 'rgba(15,15,14,0.48)';
    for (let i = 28; i < 512; i += 44) {
      for (const ry of [24, 240, 272, 488]) {
        mctx.beginPath();
        mctx.arc(i, ry, 4, 0, Math.PI * 2);
        mctx.fill();
      }
    }
    return track(finalizeTexture(mc, { color: true, anisotropy: aniso }));
  };
  const militaryOliveMap = makeCamo(['#51583e', '#39402c', '#6c6647']);
  const militaryDesertMap = makeCamo(['#9b8763', '#766446', '#b8a580']);
  const militaryEnemyMap = makeCamo(['#4e423e', '#342c29', '#6e3a33']);

  const [abC, abCtx] = makeCanvas(512, 512);
  const [arC, arCtx] = makeCanvas(512, 512);
  const [amC, amCtx] = makeCanvas(512, 512);
  abCtx.fillStyle = '#808080';
  abCtx.fillRect(0, 0, 512, 512);
  arCtx.fillStyle = '#c4c4c4'; // matte CARC armor paint
  arCtx.fillRect(0, 0, 512, 512);
  amCtx.fillStyle = '#484848'; // low metalness on painted surface
  amCtx.fillRect(0, 0, 512, 512);
  abCtx.strokeStyle = '#242424';
  abCtx.lineWidth = 5;
  abCtx.strokeRect(8, 8, 496, 496);
  abCtx.strokeRect(256, 8, 248, 496);
  abCtx.strokeRect(8, 256, 496, 248);
  arCtx.fillStyle = '#5e5e5e';
  amCtx.fillStyle = '#dedede';
  for (let i = 0; i < 90; i++) {
    const edgeX = i % 3 === 0 ? 8 : i % 3 === 1 ? 256 : 504;
    const ey = hash2D(i, 2, 181) * 512;
    arCtx.fillRect(edgeX - 3, ey, 6, 6);
    amCtx.fillRect(edgeX - 3, ey, 6, 6);
  }
  abCtx.fillStyle = '#e8e8e8';
  for (let i = 28; i < 512; i += 44) {
    for (const ry of [24, 240, 272, 488]) {
      abCtx.beginPath();
      abCtx.arc(i, ry, 4.5, 0, Math.PI * 2);
      abCtx.fill();
    }
  }
  const armorBump = track(finalizeTexture(abC, { color: false, anisotropy: aniso }));
  const armorRoughness = track(finalizeTexture(arC, { color: false, anisotropy: aniso }));
  const armorMetalness = track(finalizeTexture(amC, { color: false, anisotropy: aniso }));
  const metalBump = armorBump;

  // 9. Laminated Soviet Weapon Wood (RPG-7 handguard & rifle stock) + Blued Gunmetal Steel
  const [wwC, wwCtx] = makeCanvas(512, 512);
  const [wwBC, wwBCtx] = makeCanvas(512, 512);
  wwCtx.fillStyle = '#6d3b1d';
  wwCtx.fillRect(0, 0, 512, 512);
  wwBCtx.fillStyle = '#808080';
  wwBCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const grain = Math.sin(y * 0.14) * 0.5 + Math.sin(y * 0.045 + 1.1) * 0.35;
    const dark = grain < 0;
    wwCtx.fillStyle = dark ? 'rgba(54,24,10,0.28)' : 'rgba(176,104,52,0.22)';
    wwCtx.fillRect(0, y, 512, 2);
    const gv = Math.round(128 + grain * 42);
    wwBCtx.fillStyle = `rgb(${gv},${gv},${gv})`;
    wwBCtx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 650; i++) {
    const gx = hash2D(i, 1, 307) * 512;
    const gy = hash2D(i, 2, 311) * 512;
    wwCtx.fillStyle = 'rgba(34,14,6,0.18)';
    wwCtx.fillRect(gx, gy, 42 + hash2D(i, 3, 313) * 80, 1);
  }
  const weaponWoodMap = track(finalizeTexture(wwC, { color: true, anisotropy: aniso }));
  const weaponWoodBump = track(finalizeTexture(wwBC, { color: false, anisotropy: aniso }));

  const [wsC, wsCtx] = makeCanvas(512, 512);
  const [wsRC, wsRCtx] = makeCanvas(512, 512);
  const [wsMC, wsMCtx] = makeCanvas(512, 512);
  wsCtx.fillStyle = '#2d3135';
  wsCtx.fillRect(0, 0, 512, 512);
  wsRCtx.fillStyle = '#606060';
  wsRCtx.fillRect(0, 0, 512, 512);
  wsMCtx.fillStyle = '#e8e8e8';
  wsMCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1800; i++) {
    const x = hash2D(i, 1, 331) * 512;
    const y = hash2D(i, 2, 337) * 512;
    const w = 14 + hash2D(i, 3, 347) * 90;
    const bright = hash2D(i, 4, 349) > 0.78;
    wsCtx.fillStyle = bright ? 'rgba(148,154,162,0.16)' : 'rgba(14,15,17,0.18)';
    wsCtx.fillRect(x, y, w, 1);
    if (bright) {
      wsRCtx.fillStyle = 'rgba(48,48,48,0.45)';
      wsRCtx.fillRect(x, y, w, 2);
    }
  }
  const weaponSteelMap = track(finalizeTexture(wsC, { color: true, anisotropy: aniso }));
  const weaponSteelRoughness = track(finalizeTexture(wsRC, { color: false, anisotropy: aniso }));
  const weaponSteelMetalness = track(finalizeTexture(wsMC, { color: false, anisotropy: aniso }));

  // 8. Ceramic Interior Floor Tiles
  const [tlC, tlCtx] = makeCanvas(256, 256);
  tlCtx.fillStyle = '#cec6b5';
  tlCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 64) {
    for (let y = 0; y < 256; y += 64) {
      const shade = ((x + y) / 64) % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(90,82,70,0.08)';
      tlCtx.fillStyle = shade;
      tlCtx.fillRect(x, y, 64, 64);
      tlCtx.strokeStyle = 'rgba(72,66,58,0.45)';
      tlCtx.lineWidth = 2;
      tlCtx.strokeRect(x, y, 64, 64);
    }
  }
  const tileFloorMap = track(finalizeTexture(tlC, { color: true, repeatX: 4, repeatY: 4, anisotropy: aniso }));

  // 9. Brushed Steel Elevator Door
  const [elC, elCtx] = makeCanvas(256, 512);
  const elGrad = elCtx.createLinearGradient(0, 0, 256, 0);
  elGrad.addColorStop(0, '#4f555b');
  elGrad.addColorStop(0.5, '#7e8790');
  elGrad.addColorStop(1, '#4a5056');
  elCtx.fillStyle = elGrad;
  elCtx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 400; i++) {
    elCtx.fillStyle = `rgba(255,255,255,${hash2D(i, 1, 14) * 0.08})`;
    elCtx.fillRect(hash2D(i, 2, 19) * 256, 0, 1, 512);
  }
  elCtx.strokeStyle = '#d9a441';
  elCtx.lineWidth = 8;
  elCtx.strokeRect(12, 12, 232, 488);
  const elevatorSteelMap = track(finalizeTexture(elC, { color: true, wrap: false, anisotropy: aniso }));

  // 10. Wood Crate Planks
  const [wdC, wdCtx] = makeCanvas(256, 256);
  wdCtx.fillStyle = '#8b643b';
  wdCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    wdCtx.fillStyle = y % 64 === 0 ? 'rgba(60,38,18,0.2)' : 'rgba(195,148,92,0.16)';
    wdCtx.fillRect(0, y, 256, 30);
    wdCtx.strokeStyle = '#3c2814';
    wdCtx.lineWidth = 2;
    wdCtx.strokeRect(2, y + 1, 252, 30);
  }
  wdCtx.strokeStyle = '#5c3d1e';
  wdCtx.lineWidth = 14;
  wdCtx.strokeRect(7, 7, 242, 242);
  wdCtx.beginPath();
  wdCtx.moveTo(14, 14);
  wdCtx.lineTo(242, 242);
  wdCtx.stroke();
  const woodCrateMap = track(finalizeTexture(wdC, { color: true, anisotropy: aniso }));

  // 11. Persistent Bullet-Hole Decal
  const [bhC, bhCtx] = makeCanvas(128, 128);
  bhCtx.clearRect(0, 0, 128, 128);
  const bhGrad = bhCtx.createRadialGradient(64, 64, 4, 64, 64, 52);
  bhGrad.addColorStop(0, 'rgba(10, 10, 10, 0.98)');
  bhGrad.addColorStop(0.28, 'rgba(28, 25, 22, 0.92)');
  bhGrad.addColorStop(0.55, 'rgba(182, 172, 152, 0.72)');
  bhGrad.addColorStop(1, 'rgba(182, 172, 152, 0)');
  bhCtx.fillStyle = bhGrad;
  bhCtx.beginPath();
  bhCtx.arc(64, 64, 52, 0, Math.PI * 2);
  bhCtx.fill();
  bhCtx.strokeStyle = 'rgba(25,22,18,0.85)';
  bhCtx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    bhCtx.beginPath();
    bhCtx.moveTo(64 + Math.cos(a) * 14, 64 + Math.sin(a) * 14);
    bhCtx.lineTo(64 + Math.cos(a) * (34 + hash2D(i, 1, 7) * 16), 64 + Math.sin(a) * (34 + hash2D(i, 2, 7) * 16));
    bhCtx.stroke();
  }
  const bulletHoleMap = track(finalizeTexture(bhC, { color: true, wrap: false, anisotropy: aniso }));

  // 12. Dark Explosion Scorch Crater Decal
  const [scC, scCtx] = makeCanvas(256, 256);
  scCtx.clearRect(0, 0, 256, 256);
  const scGrad = scCtx.createRadialGradient(128, 128, 16, 128, 128, 124);
  scGrad.addColorStop(0, 'rgba(8, 7, 6, 0.96)');
  scGrad.addColorStop(0.45, 'rgba(24, 18, 14, 0.85)');
  scGrad.addColorStop(0.75, 'rgba(48, 38, 28, 0.42)');
  scGrad.addColorStop(1, 'rgba(48, 38, 28, 0)');
  scCtx.fillStyle = scGrad;
  scCtx.fillRect(0, 0, 256, 256);
  const scorchCraterMap = track(finalizeTexture(scC, { color: true, wrap: false, anisotropy: aniso }));

  // 13. Soft Contact Shadow (rich core falloff so grounded props never float)
  const [csC, csCtx] = makeCanvas(128, 128);
  const csGrad = csCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  csGrad.addColorStop(0, 'rgba(6, 5, 4, 0.86)');
  csGrad.addColorStop(0.45, 'rgba(8, 6, 4, 0.56)');
  csGrad.addColorStop(0.75, 'rgba(10, 8, 6, 0.22)');
  csGrad.addColorStop(1, 'rgba(10, 8, 6, 0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = track(finalizeTexture(csC, { color: true, wrap: false, anisotropy: 1 }));

  // 14. Glowing Arabic Tactical Radar Console Screen
  const [rdC, rdCtx] = makeCanvas(512, 256);
  rdCtx.direction = 'rtl';
  rdCtx.fillStyle = '#071618';
  rdCtx.fillRect(0, 0, 512, 256);
  rdCtx.strokeStyle = 'rgba(34, 197, 166, 0.35)';
  rdCtx.lineWidth = 2;
  for (let r = 36; r <= 120; r += 28) {
    rdCtx.beginPath();
    rdCtx.arc(140, 128, r, 0, Math.PI * 2);
    rdCtx.stroke();
  }
  rdCtx.strokeStyle = 'rgba(34, 197, 166, 0.9)';
  rdCtx.beginPath();
  rdCtx.moveTo(140, 128);
  rdCtx.lineTo(230, 68);
  rdCtx.stroke();
  rdCtx.fillStyle = '#ef4444';
  rdCtx.beginPath();
  rdCtx.arc(198, 92, 6, 0, Math.PI * 2);
  rdCtx.fill();
  rdCtx.fillStyle = '#22c5a6';
  rdCtx.beginPath();
  rdCtx.arc(96, 148, 6, 0, Math.PI * 2);
  rdCtx.fill();
  rdCtx.textAlign = 'right';
  rdCtx.font = `800 32px ${FONT_STACK}`;
  rdCtx.fillStyle = '#4be3c4';
  rdCtx.fillText('غرفة العمليات', 488, 56);
  rdCtx.font = `700 22px ${FONT_STACK}`;
  rdCtx.fillStyle = '#e5b869';
  rdCtx.fillText('معسكر قواتك: نشط', 488, 118);
  rdCtx.fillStyle = '#f87171';
  rdCtx.fillText('معسكر العدو: رصد', 488, 162);
  rdCtx.fillStyle = '#a7f3d0';
  rdCtx.fillText('المساحة: 120 كم²', 488, 208);
  const radarScreenMap = track(finalizeTexture(rdC, { color: true, wrap: false, anisotropy: aniso }));

  // 15. City Architectural Stucco Wall Texture (pure plastered concrete + horizontal floor bands + subtle desert grime — NEVER repeating doors!)
  const [wfC, wfCtx] = makeCanvas(512, 512);
  const [weC, weCtx] = makeCanvas(512, 512);
  wfCtx.fillStyle = '#c8b69c';
  wfCtx.fillRect(0, 0, 512, 512);
  weCtx.fillStyle = '#000000';
  weCtx.fillRect(0, 0, 512, 512);

  // Fine stucco plaster mottling & vertical desert rainwater streaks
  for (let i = 0; i < 650; i++) {
    const px = hash2D(i, 1, 17) * 512;
    const py = hash2D(i, 2, 29) * 512;
    const pw = 8 + hash2D(i, 3, 41) * 34;
    const ph = 6 + hash2D(i, 4, 53) * 28;
    const tone = hash2D(i, 5, 67) > 0.5 ? 'rgba(232,220,198,0.16)' : 'rgba(128,108,86,0.14)';
    wfCtx.fillStyle = tone;
    wfCtx.fillRect(px, py, pw, ph);
  }
  // Subtle vertical grime streaks near floor ledges
  for (let x = 0; x < 512; x += 28) {
    const streakH = 38 + hash2D(x, 7, 91) * 95;
    const grad = wfCtx.createLinearGradient(x, 0, x, streakH);
    grad.addColorStop(0, 'rgba(92,76,58,0.18)');
    grad.addColorStop(1, 'rgba(92,76,58,0)');
    wfCtx.fillStyle = grad;
    wfCtx.fillRect(x, 0, 12, streakH);
  }
  // Subtle horizontal concrete floor slab cornice bands (4 floors per tile)
  for (let row = 0; row < 4; row++) {
    const bandY = row * 128;
    wfCtx.fillStyle = 'rgba(84,72,58,0.22)';
    wfCtx.fillRect(0, bandY, 512, 8);
    wfCtx.fillStyle = 'rgba(242,232,214,0.18)';
    wfCtx.fillRect(0, bandY + 8, 512, 4);
  }
  // Very subtle architectural masonry joints (no repeating dark door boxes!)
  wfCtx.strokeStyle = 'rgba(98,82,66,0.08)';
  wfCtx.lineWidth = 1;
  for (let y = 32; y < 512; y += 32) {
    wfCtx.beginPath();
    wfCtx.moveTo(0, y);
    wfCtx.lineTo(512, y);
    wfCtx.stroke();
  }
  const windowFacadeMap = track(finalizeTexture(wfC, { color: true, repeatX: 1, repeatY: 1, anisotropy: aniso }));
  const windowFacadeEmissive = track(finalizeTexture(weC, { color: true, repeatX: 1, repeatY: 1, anisotropy: aniso }));

  // 16. Soft radial sprite for desert dust wisps & smoke particles
  const [spC, spCtx] = makeCanvas(64, 64);
  const spGrad = spCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  spGrad.addColorStop(0, 'rgba(255,255,255,1)');
  spGrad.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  spGrad.addColorStop(1, 'rgba(255,255,255,0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const softParticleMap = track(finalizeTexture(spC, { color: true, wrap: false, anisotropy: 1 }));

  // 17. HQ Entrance Plaza Interlocking Sandstone Pavers
  const [plC, plCtx] = makeCanvas(512, 512);
  plCtx.fillStyle = '#9e927f';
  plCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    const offset = row % 2 === 0 ? 0 : 32;
    for (let col = -1; col < 9; col++) {
      const shade = hash2D(col + 10, row, 77);
      const r = Math.round(146 + shade * 28);
      const g = Math.round(134 + shade * 25);
      const b = Math.round(114 + shade * 22);
      plCtx.fillStyle = `rgb(${r},${g},${b})`;
      plCtx.fillRect(col * 64 + offset + 3, row * 64 + 3, 58, 58);
      plCtx.strokeStyle = 'rgba(54, 48, 40, 0.55)';
      plCtx.lineWidth = 3;
      plCtx.strokeRect(col * 64 + offset + 1.5, row * 64 + 1.5, 61, 61);
    }
  }
  const plazaTileMap = track(finalizeTexture(plC, { color: true, repeatX: 6, repeatY: 6, anisotropy: aniso }));

  // 18. Woven Heraldic Military Cloth Flags (Friendly & Enemy)
  const makeFlagTex = (bands: [string, string, string], emblemColor: string, hoistBg: string) => {
    const [fc, fctx] = makeCanvas(512, 320);
    fctx.fillStyle = bands[0];
    fctx.fillRect(0, 0, 512, 108);
    fctx.fillStyle = bands[1];
    fctx.fillRect(0, 108, 512, 104);
    fctx.fillStyle = bands[2];
    fctx.fillRect(0, 212, 512, 108);
    // Hoist chevron triangle
    fctx.fillStyle = hoistBg;
    fctx.beginPath();
    fctx.moveTo(0, 0);
    fctx.lineTo(190, 160);
    fctx.lineTo(0, 320);
    fctx.closePath();
    fctx.fill();
    // 8-point tactical star emblem
    fctx.fillStyle = emblemColor;
    fctx.save();
    fctx.translate(72, 160);
    fctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? 40 : 18;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) fctx.moveTo(px, py);
      else fctx.lineTo(px, py);
    }
    fctx.closePath();
    fctx.fill();
    fctx.restore();
    // Subtle woven linen fabric texture
    fctx.fillStyle = 'rgba(0,0,0,0.06)';
    for (let y = 0; y < 320; y += 4) fctx.fillRect(0, y, 512, 1);
    fctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let x = 0; x < 512; x += 6) fctx.fillRect(x, 0, 1, 320);
    // Reinforced hoist sleeve
    fctx.fillStyle = 'rgba(22, 20, 18, 0.32)';
    fctx.fillRect(0, 0, 18, 320);
    return track(finalizeTexture(fc, { color: true, wrap: false, anisotropy: aniso }));
  };
  const friendlyFlagMap = makeFlagTex(['#155e54', '#f0e7d5', '#1d2b2e'], '#e5b869', '#0f3f3a');
  const enemyFlagMap = makeFlagTex(['#6f1d1d', '#1c1917', '#3f322c'], '#f59e0b', '#2b1010');

  // --- Organic Puddle / Wetness Mask (512x512 linear) ---
  const [pmC, pmCtx] = makeCanvas(512, 512);
  pmCtx.fillStyle = '#000000';
  pmCtx.fillRect(0, 0, 512, 512);
  // Layered soft organic lobes so puddles look natural rather than rectangular planes
  const puddleLobes: Array<[number, number, number, number, number]> = [
    [256, 256, 178, 128, 0.92],
    [168, 224, 108, 86, 0.85],
    [342, 274, 118, 92, 0.86],
    [248, 166, 98, 70, 0.72],
    [264, 344, 106, 72, 0.74],
    [136, 304, 68, 50, 0.58],
    [376, 198, 74, 54, 0.62],
  ];
  for (const [lx, ly, rx, ry, alpha] of puddleLobes) {
    pmCtx.save();
    pmCtx.translate(lx, ly);
    pmCtx.scale(1, ry / rx);
    const pg = pmCtx.createRadialGradient(0, 0, rx * 0.18, 0, 0, rx);
    pg.addColorStop(0, `rgba(255,255,255,${alpha})`);
    pg.addColorStop(0.58, `rgba(235,235,235,${alpha * 0.78})`);
    pg.addColorStop(0.84, `rgba(120,120,120,${alpha * 0.34})`);
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    pmCtx.fillStyle = pg;
    pmCtx.beginPath();
    pmCtx.arc(0, 0, rx, 0, Math.PI * 2);
    pmCtx.fill();
    pmCtx.restore();
  }
  // Subtle edge breakup noise via small radial dab speckles
  for (let i = 0; i < 65; i++) {
    const a = hash2D(i, 3, 91) * Math.PI * 2;
    const rad = 110 + hash2D(i, 7, 91) * 95;
    const dx = 256 + Math.cos(a) * rad * 1.15;
    const dy = 256 + Math.sin(a) * rad * 0.82;
    const dr = 14 + hash2D(i, 13, 91) * 32;
    const dg = pmCtx.createRadialGradient(dx, dy, 1, dx, dy, dr);
    const val = hash2D(i, 19, 91) > 0.38 ? 225 : 0;
    dg.addColorStop(0, `rgba(${val},${val},${val},0.35)`);
    dg.addColorStop(1, `rgba(${val},${val},${val},0)`);
    pmCtx.fillStyle = dg;
    pmCtx.beginPath();
    pmCtx.arc(dx, dy, dr, 0, Math.PI * 2);
    pmCtx.fill();
  }
  // Hard-fade outer 18px border so quad edges never clip visibly
  pmCtx.globalCompositeOperation = 'destination-in';
  const borderFade = pmCtx.createRadialGradient(256, 256, 175, 256, 256, 252);
  borderFade.addColorStop(0, 'rgba(255,255,255,1)');
  borderFade.addColorStop(1, 'rgba(255,255,255,0)');
  pmCtx.fillStyle = borderFade;
  pmCtx.fillRect(0, 0, 512, 512);
  pmCtx.globalCompositeOperation = 'source-over';
  const puddleMaskMap = track(finalizeTexture(pmC, { color: false, wrap: false, anisotropy: aniso }));

  // --- Petroleum Oil Slick (512x512 SRGB with alpha & iridescent film) ---
  const [osC, osCtx] = makeCanvas(512, 512);
  osCtx.clearRect(0, 0, 512, 512);
  const slickLobes: Array<[number, number, number, number]> = [
    [256, 256, 185, 138],
    [182, 232, 108, 86],
    [332, 282, 114, 90],
    [244, 174, 88, 66],
    [282, 342, 92, 62],
  ];
  for (const [lx, ly, rx, ry] of slickLobes) {
    osCtx.save();
    osCtx.translate(lx, ly);
    osCtx.scale(1, ry / rx);
    const og = osCtx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    og.addColorStop(0, 'rgba(6, 7, 10, 0.96)');
    og.addColorStop(0.58, 'rgba(11, 13, 17, 0.90)');
    og.addColorStop(0.80, 'rgba(20, 24, 30, 0.58)');
    og.addColorStop(1, 'rgba(18, 18, 18, 0)');
    osCtx.fillStyle = og;
    osCtx.beginPath();
    osCtx.arc(0, 0, rx, 0, Math.PI * 2);
    osCtx.fill();
    osCtx.restore();
  }
  // Thin-film iridescent petrol sheen swirls (subtle teal / violet / bronze rim)
  const sheenRings: Array<[number, number, number, string]> = [
    [228, 242, 128, 'rgba(36, 128, 146, 0.30)'],
    [278, 268, 102, 'rgba(116, 62, 142, 0.26)'],
    [214, 264, 78, 'rgba(162, 124, 46, 0.22)'],
    [314, 236, 68, 'rgba(42, 102, 168, 0.24)'],
  ];
  osCtx.globalCompositeOperation = 'lighter';
  for (const [sx, sy, sr, col] of sheenRings) {
    const sg = osCtx.createRadialGradient(sx, sy, sr * 0.42, sx, sy, sr);
    sg.addColorStop(0, 'rgba(0,0,0,0)');
    sg.addColorStop(0.68, col);
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    osCtx.fillStyle = sg;
    osCtx.beginPath();
    osCtx.arc(sx, sy, sr, 0, Math.PI * 2);
    osCtx.fill();
  }
  osCtx.globalCompositeOperation = 'source-over';
  const oilSlickMap = track(finalizeTexture(osC, { color: true, wrap: false, anisotropy: aniso }));

  // --- Stretched Specular Streak Decal (256x512 SRGB for mobile wet-PBR fallback) ---
  // Delicate anisotropic shimmer ribbons rather than an opaque milky blotch
  const [ssC, ssCtx] = makeCanvas(256, 512);
  ssCtx.clearRect(0, 0, 256, 512);
  ssCtx.save();
  ssCtx.translate(128, 256);
  ssCtx.scale(0.58, 1.48);
  const skyWash = ssCtx.createRadialGradient(0, 0, 4, 0, 0, 128);
  skyWash.addColorStop(0, 'rgba(255, 246, 224, 0.22)');
  skyWash.addColorStop(0.45, 'rgba(198, 218, 236, 0.10)');
  skyWash.addColorStop(1, 'rgba(160, 185, 210, 0)');
  ssCtx.fillStyle = skyWash;
  ssCtx.beginPath();
  ssCtx.arc(0, 0, 128, 0, Math.PI * 2);
  ssCtx.fill();
  ssCtx.restore();
  for (let i = 0; i < 14; i++) {
    const sx = 54 + hash2D(i, 2, 57) * 148;
    const sy = 80 + hash2D(i, 5, 57) * 352;
    const rx = 2.5 + hash2D(i, 8, 57) * 5.5;
    const ry = 42 + hash2D(i, 11, 57) * 96;
    ssCtx.save();
    ssCtx.translate(sx, sy);
    ssCtx.scale(rx / ry, 1);
    const st = ssCtx.createRadialGradient(0, 0, 1, 0, 0, ry);
    st.addColorStop(0, 'rgba(255, 246, 220, 0.36)');
    st.addColorStop(0.48, 'rgba(232, 232, 220, 0.13)');
    st.addColorStop(1, 'rgba(255, 246, 220, 0)');
    ssCtx.fillStyle = st;
    ssCtx.beginPath();
    ssCtx.arc(0, 0, ry, 0, Math.PI * 2);
    ssCtx.fill();
    ssCtx.restore();
  }
  const stretchedSpecDecalMap = track(finalizeTexture(ssC, { color: true, wrap: false, anisotropy: aniso }));

  // --- 19. Heavy All-Terrain Rubber Tire Tread Bump (256x256 seamless) ---
  const [trC, trCtx] = makeCanvas(256, 256);
  trCtx.fillStyle = '#363636';
  trCtx.fillRect(0, 0, 256, 256);
  trCtx.fillStyle = '#d8d8d8';
  for (let y = 0; y < 256; y += 32) {
    // Center ribbed lugs
    trCtx.fillRect(96, y + 4, 24, 18);
    trCtx.fillRect(136, y + 12, 24, 18);
    // Outer chevron shoulder blocks
    trCtx.beginPath();
    trCtx.moveTo(8, y + 6);
    trCtx.lineTo(82, y + 14);
    trCtx.lineTo(82, y + 26);
    trCtx.lineTo(8, y + 18);
    trCtx.closePath();
    trCtx.fill();
    trCtx.beginPath();
    trCtx.moveTo(248, y + 14);
    trCtx.lineTo(174, y + 6);
    trCtx.lineTo(174, y + 18);
    trCtx.lineTo(248, y + 26);
    trCtx.closePath();
    trCtx.fill();
  }
  const tireTreadBump = track(finalizeTexture(trC, { color: false, repeatX: 1, repeatY: 4, anisotropy: aniso }));

  // --- 20. Sudanese / Arabic Military License Plates ---
  const makePlateTex = (codeAr: string, numAr: string, accent: string, bg: string) => {
    const [pc, pctx] = makeCanvas(256, 96);
    pctx.direction = 'rtl';
    pctx.fillStyle = bg;
    pctx.fillRect(0, 0, 256, 96);
    pctx.strokeStyle = '#181818';
    pctx.lineWidth = 6;
    pctx.strokeRect(4, 4, 248, 88);
    pctx.fillStyle = accent;
    pctx.fillRect(202, 8, 46, 80);
    pctx.fillStyle = '#ffffff';
    pctx.font = `900 18px ${FONT_STACK}`;
    pctx.textAlign = 'center';
    pctx.textBaseline = 'middle';
    pctx.fillText('السودان', 225, 34);
    pctx.fillText(codeAr, 225, 64);
    pctx.fillStyle = '#111111';
    pctx.font = `900 40px ${FONT_STACK}`;
    pctx.fillText(numAr, 108, 52);
    return track(finalizeTexture(pc, { color: true, wrap: false, anisotropy: aniso }));
  };
  const plateFriendlyMap = makePlateTex('ق', '٤١٠٨', '#147a6a', '#f2efe6');
  const plateEnemyMap = makePlateTex('ع', '٧٩٢٣', '#991b1b', '#e7e2d4');

  // --- 21. Paneled Steel & Wood Architectural Doors + Bump ---
  const [dsC, dsCtx] = makeCanvas(256, 512);
  const [dwC, dwCtx] = makeCanvas(256, 512);
  const [dbC, dbCtx] = makeCanvas(256, 512);
  dsCtx.fillStyle = '#384344';
  dsCtx.fillRect(0, 0, 256, 512);
  dwCtx.fillStyle = '#6c472b';
  dwCtx.fillRect(0, 0, 256, 512);
  dbCtx.fillStyle = '#808080';
  dbCtx.fillRect(0, 0, 256, 512);
  // Wood grain streaks
  for (let i = 0; i < 180; i++) {
    const gx = hash2D(i, 1, 88) * 256;
    dwCtx.fillStyle = i % 2 === 0 ? 'rgba(42,22,10,0.22)' : 'rgba(164,114,68,0.16)';
    dwCtx.fillRect(gx, 0, 2 + (i % 3), 512);
  }
  // Brushed steel horizontal sheen
  for (let i = 0; i < 140; i++) {
    const sy = hash2D(i, 3, 99) * 512;
    dsCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
    dsCtx.fillRect(0, sy, 256, 2);
  }
  // Recessed beveled panels + rivets + bottom kickplate
  for (const [py, ph] of [
    [32, 180],
    [244, 180],
  ]) {
    for (const c of [dsCtx, dwCtx]) {
      c.strokeStyle = 'rgba(0,0,0,0.52)';
      c.lineWidth = 6;
      c.strokeRect(30, py, 196, ph);
      c.strokeStyle = 'rgba(255,255,255,0.14)';
      c.lineWidth = 2;
      c.strokeRect(36, py + 6, 184, ph - 12);
    }
    dbCtx.fillStyle = '#525252';
    dbCtx.fillRect(30, py, 196, ph);
    dbCtx.fillStyle = '#9e9e9e';
    dbCtx.fillRect(44, py + 14, 168, ph - 28);
  }
  // Stainless lower kickplate on steel door
  dsCtx.fillStyle = '#586266';
  dsCtx.fillRect(10, 446, 236, 56);
  dsCtx.strokeStyle = '#1d2224';
  dsCtx.lineWidth = 4;
  dsCtx.strokeRect(10, 446, 236, 56);
  const doorSteelMap = track(finalizeTexture(dsC, { color: true, wrap: false, anisotropy: aniso }));
  const doorWoodMap = track(finalizeTexture(dwC, { color: true, wrap: false, anisotropy: aniso }));
  const doorBump = track(finalizeTexture(dbC, { color: false, wrap: false, anisotropy: aniso }));

  // --- 22. Interior Plaster Wall with Chair Rail, Baseboard & Scuff Strip ---
  const [iwC, iwCtx] = makeCanvas(512, 512);
  iwCtx.fillStyle = '#cfc5b4';
  iwCtx.fillRect(0, 0, 512, 512);
  // Subtle upper plaster grain
  for (let i = 0; i < 4200; i++) {
    const x = hash2D(i, 1, 201) * 512;
    const y = hash2D(i, 2, 202) * 340;
    iwCtx.fillStyle = hash2D(i, 3, 203) > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(92,82,66,0.07)';
    iwCtx.fillRect(x, y, 2, 2);
  }
  // Lower wainscot & dirty scuff band
  iwCtx.fillStyle = '#9e9584';
  iwCtx.fillRect(0, 340, 512, 134);
  const scuff = iwCtx.createLinearGradient(0, 390, 0, 474);
  scuff.addColorStop(0, 'rgba(60,52,42,0)');
  scuff.addColorStop(1, 'rgba(54,46,36,0.34)');
  iwCtx.fillStyle = scuff;
  iwCtx.fillRect(0, 390, 512, 84);
  // Wooden/painted chair rail
  iwCtx.fillStyle = '#5f5243';
  iwCtx.fillRect(0, 332, 512, 14);
  iwCtx.fillStyle = '#3b332b';
  iwCtx.fillRect(0, 474, 512, 38); // baseboard
  const interiorWallMap = track(finalizeTexture(iwC, { color: true, repeatX: 2, repeatY: 1, anisotropy: aniso }));

  // --- 23. Dropped Acoustic Ceiling Tile Grid ---
  const [cgC, cgCtx] = makeCanvas(256, 256);
  cgCtx.fillStyle = '#d4cec2';
  cgCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i++) {
    cgCtx.fillStyle = hash2D(i, 5, 311) > 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)';
    cgCtx.fillRect(hash2D(i, 1, 312) * 256, hash2D(i, 2, 313) * 256, 2, 2);
  }
  cgCtx.strokeStyle = '#7b7871';
  cgCtx.lineWidth = 6;
  for (let x = 0; x <= 256; x += 64) {
    cgCtx.beginPath();
    cgCtx.moveTo(x, 0);
    cgCtx.lineTo(x, 256);
    cgCtx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    cgCtx.beginPath();
    cgCtx.moveTo(0, y);
    cgCtx.lineTo(256, y);
    cgCtx.stroke();
  }
  const ceilingGridMap = track(finalizeTexture(cgC, { color: true, repeatX: 4, repeatY: 3, anisotropy: aniso }));

  // --- 24. Framed Arabic Wall Map / Tactical Poster ---
  const [wmC, wmCtx] = makeCanvas(512, 320);
  wmCtx.direction = 'rtl';
  wmCtx.fillStyle = '#241e18';
  wmCtx.fillRect(0, 0, 512, 320);
  wmCtx.fillStyle = '#182b2e';
  wmCtx.fillRect(16, 16, 480, 288);
  // Subtle contour rings & highway line
  wmCtx.strokeStyle = 'rgba(229, 184, 105, 0.24)';
  wmCtx.lineWidth = 2;
  for (const [rx, ry, r] of [
    [140, 150, 52],
    [340, 185, 64],
    [256, 120, 42],
  ]) {
    wmCtx.beginPath();
    wmCtx.ellipse(rx, ry, r, r * 0.55, 0.2, 0, Math.PI * 2);
    wmCtx.stroke();
  }
  wmCtx.strokeStyle = '#e5b869';
  wmCtx.lineWidth = 5;
  wmCtx.beginPath();
  wmCtx.moveTo(40, 170);
  wmCtx.lineTo(472, 170);
  wmCtx.stroke();
  // Zone dots
  wmCtx.fillStyle = '#22c5a6';
  wmCtx.beginPath();
  wmCtx.arc(105, 170, 10, 0, Math.PI * 2);
  wmCtx.fill();
  wmCtx.fillStyle = '#ef4444';
  wmCtx.beginPath();
  wmCtx.arc(408, 170, 10, 0, Math.PI * 2);
  wmCtx.fill();
  wmCtx.fillStyle = '#f5e8cc';
  wmCtx.textAlign = 'center';
  wmCtx.font = `900 28px ${FONT_STACK}`;
  wmCtx.fillText('خريطة عمليات القضارف', 256, 54);
  wmCtx.font = `700 18px ${FONT_STACK}`;
  wmCtx.fillStyle = '#5eead4';
  wmCtx.fillText('معسكر قواتك', 108, 206);
  wmCtx.fillStyle = '#fca5a5';
  wmCtx.fillText('معسكر العدو', 404, 206);
  const wallMapPosterMap = track(finalizeTexture(wmC, { color: true, wrap: false, anisotropy: aniso }));

  // --- 25. Corrugated Steel Hangar Shell + Bump (512x512 seamless) ---
  const [cmC, cmCtx] = makeCanvas(512, 512);
  const [cmBC, cmBCtx] = makeCanvas(512, 512);
  for (let x = 0; x < 512; x++) {
    const wave = Math.sin((x / 512) * Math.PI * 2 * 24) * 0.5 + 0.5;
    const base = Math.round(92 + wave * 42);
    cmCtx.fillStyle = `rgb(${base},${base + 4},${base + 6})`;
    cmCtx.fillRect(x, 0, 1, 512);
    const bv = Math.round(52 + wave * 155);
    cmBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    cmBCtx.fillRect(x, 0, 1, 512);
  }
  // Horizontal sheet overlap seams & rust drips
  for (let y = 0; y < 512; y += 128) {
    cmCtx.fillStyle = 'rgba(28,24,20,0.45)';
    cmCtx.fillRect(0, y, 512, 4);
    cmBCtx.fillStyle = '#202020';
    cmBCtx.fillRect(0, y, 512, 5);
  }
  for (let i = 0; i < 42; i++) {
    const rx = hash2D(i, 2, 401) * 512;
    const ry = hash2D(i, 4, 402) * 512;
    const rh = 24 + hash2D(i, 6, 403) * 64;
    const rg = cmCtx.createLinearGradient(0, ry, 0, ry + rh);
    rg.addColorStop(0, 'rgba(116,58,28,0.34)');
    rg.addColorStop(1, 'rgba(116,58,28,0)');
    cmCtx.fillStyle = rg;
    cmCtx.fillRect(rx, ry, 8 + (i % 5) * 3, rh);
  }
  const corrugatedMetalMap = track(finalizeTexture(cmC, { color: true, repeatX: 4, repeatY: 2, anisotropy: aniso }));
  const corrugatedBump = track(finalizeTexture(cmBC, { color: false, repeatX: 4, repeatY: 2, anisotropy: aniso }));

  // 12. Sandy Tire Tread Track (chevron knobby recessed ochre grooves + raised light sand rims + feathered alpha edges)
  const [stC, stCtx] = makeCanvas(256, 256);
  stCtx.clearRect(0, 0, 256, 256);
  // Subtle pushed-up sand berm along both edges
  for (const [bx, w] of [[0, 48], [208, 48]]) {
    const bg = stCtx.createLinearGradient(bx, 0, bx + w, 0);
    bg.addColorStop(0, 'rgba(202,174,128,0)');
    bg.addColorStop(0.5, 'rgba(218,192,146,0.52)');
    bg.addColorStop(1, 'rgba(130,98,66,0.22)');
    stCtx.fillStyle = bg;
    stCtx.fillRect(bx, 0, w, 256);
  }
  // Recessed rut base with feathered side edges
  const rutGrad = stCtx.createLinearGradient(28, 0, 228, 0);
  rutGrad.addColorStop(0, 'rgba(104,76,48,0)');
  rutGrad.addColorStop(0.16, 'rgba(96,70,44,0.68)');
  rutGrad.addColorStop(0.5, 'rgba(84,60,36,0.82)');
  rutGrad.addColorStop(0.84, 'rgba(96,70,44,0.68)');
  rutGrad.addColorStop(1, 'rgba(104,76,48,0)');
  stCtx.fillStyle = rutGrad;
  stCtx.fillRect(28, 0, 200, 256);
  // Crisp chevron knobby lugs repeated seamlessly along V
  for (let row = 0; row < 8; row++) {
    const ry = row * 32;
    stCtx.fillStyle = 'rgba(58,40,24,0.92)';
    stCtx.beginPath();
    stCtx.moveTo(46, ry + 6);
    stCtx.lineTo(122, ry + 18);
    stCtx.lineTo(122, ry + 30);
    stCtx.lineTo(46, ry + 18);
    stCtx.closePath();
    stCtx.fill();

    stCtx.beginPath();
    stCtx.moveTo(210, ry + 14);
    stCtx.lineTo(134, ry + 26);
    stCtx.lineTo(134, ry + 38 > 256 ? ry + 12 : ry + 38);
    stCtx.lineTo(210, ry + 26);
    stCtx.closePath();
    stCtx.fill();
    // Subtle sunlit ridge right behind each groove
    stCtx.fillStyle = 'rgba(182,150,104,0.42)';
    stCtx.fillRect(50, ry + 2, 68, 4);
    stCtx.fillRect(138, ry + 10, 68, 4);
  }
  const sandTrackMap = track(finalizeTexture(stC, { color: true, repeatX: 1, repeatY: 1, anisotropy: aniso }));

  // 13. Heavy Tank Cleat Tread (dual-row steel armored cleats for BOTH scrolling tracks & wide sand track ribbons)
  const [ttC, ttCtx] = makeCanvas(256, 256);
  ttCtx.fillStyle = 'rgba(42,34,26,0.92)';
  ttCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const ry = row * 32;
    // Steel track link plate
    ttCtx.fillStyle = '#52463a';
    ttCtx.fillRect(16, ry + 4, 224, 22);
    // Raised rubber track pads (dual blocks)
    ttCtx.fillStyle = '#24201c';
    ttCtx.fillRect(28, ry + 7, 84, 16);
    ttCtx.fillRect(144, ry + 7, 84, 16);
    // Center guide horn groove
    ttCtx.fillStyle = '#181410';
    ttCtx.fillRect(118, ry, 20, 32);
    // Side bolt heads / sunlit bevels
    ttCtx.fillStyle = '#8b775f';
    ttCtx.fillRect(16, ry + 4, 224, 2);
    ttCtx.fillRect(28, ry + 22, 84, 2);
    ttCtx.fillRect(144, ry + 22, 84, 2);
  }
  const tankTrackMap = track(finalizeTexture(ttC, { color: true, repeatX: 1, repeatY: 4, anisotropy: aniso }));

  // 14. Dark Rubber Asphalt Skid Mark
  const [skC, skCtx] = makeCanvas(128, 256);
  skCtx.clearRect(0, 0, 128, 256);
  for (const [rx, rw] of [[18, 28], [50, 28], [82, 28]]) {
    const sg = skCtx.createLinearGradient(rx, 0, rx + rw, 0);
    sg.addColorStop(0, 'rgba(18,18,20,0)');
    sg.addColorStop(0.5, 'rgba(18,18,20,0.68)');
    sg.addColorStop(1, 'rgba(18,18,20,0)');
    skCtx.fillStyle = sg;
    skCtx.fillRect(rx, 0, rw, 256);
  }
  const asphaltSkidMap = track(finalizeTexture(skC, { color: true, repeatX: 1, repeatY: 1, anisotropy: aniso }));

  // 15. Soft Radial Multi-Lobe Sandy Dust Puff Texture
  const [dpC, dpCtx] = makeCanvas(128, 128);
  dpCtx.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 6; i++) {
    const ox = 64 + (hash2D(i, 1, 701) - 0.5) * 32;
    const oy = 64 + (hash2D(i, 2, 702) - 0.5) * 32;
    const rr = 34 + hash2D(i, 3, 703) * 24;
    const g = dpCtx.createRadialGradient(ox, oy, 2, ox, oy, rr);
    g.addColorStop(0, 'rgba(218,190,144,0.48)');
    g.addColorStop(0.5, 'rgba(196,164,116,0.22)');
    g.addColorStop(1, 'rgba(180,146,98,0)');
    dpCtx.fillStyle = g;
    dpCtx.beginPath();
    dpCtx.arc(ox, oy, rr, 0, Math.PI * 2);
    dpCtx.fill();
  }
  const dustPuffMap = track(finalizeTexture(dpC, { color: true, repeatX: 1, repeatY: 1, anisotropy: 1 }));

  const signCache = new Map<string, { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture }>();

  return {
    sandMap,
    sandBump,
    sandRoughness,
    asphaltMap,
    asphaltBump,
    asphaltRoughness,
    concreteMap,
    concreteBump,
    concreteRoughness,
    concreteCrackedMap,
    concreteChippedMap,
    stuccoMap,
    rebarMap,
    rustSteelMap,
    rustSteelBump,
    rustSteelRoughness,
    rustSteelMetalness,
    militaryOliveMap,
    militaryDesertMap,
    militaryEnemyMap,
    armorBump,
    armorRoughness,
    armorMetalness,
    weaponWoodMap,
    weaponWoodBump,
    weaponSteelMap,
    weaponSteelRoughness,
    weaponSteelMetalness,
    metalBump,
    tileFloorMap,
    elevatorSteelMap,
    woodCrateMap,
    bulletHoleMap,
    scorchCraterMap,
    contactShadowMap,
    softParticleMap,
    radarScreenMap,
    windowFacadeMap,
    windowFacadeEmissive,
    runwayMap,
    plazaTileMap,
    friendlyFlagMap,
    enemyFlagMap,
    puddleMaskMap,
    oilSlickMap,
    stretchedSpecDecalMap,
    tireTreadBump,
    plateFriendlyMap,
    plateEnemyMap,
    doorSteelMap,
    doorWoodMap,
    doorBump,
    interiorWallMap,
    ceilingGridMap,
    wallMapPosterMap,
    corrugatedMetalMap,
    corrugatedBump,
    sandTrackMap,
    tankTrackMap,
    asphaltSkidMap,
    dustPuffMap,
    signCache,
    dispose: () => {
      for (const t of created) t.dispose();
      signCache.forEach((v) => {
        v.map.dispose();
        v.emissiveMap.dispose();
      });
      signCache.clear();
    },
  };
}
