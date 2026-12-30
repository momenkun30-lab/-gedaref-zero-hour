import {
  CITY_CORE_BOUNDS,
  ENEMY_BASE_COMPOUND,
  FACILITIES,
  FRIENDLY_BASE_COMPOUND,
  getGroundHeight,
  REGION_ENEMY,
  REGION_FRIENDLY,
  ROAD_SEGMENTS,
} from './worldLayout';

export type WorldToPx = (wx: number, wz: number) => [number, number];

// Deterministic meandering desert wadis (dry seasonal riverbeds across the 120 km² basin)
const WADI_PATHS: Array<Array<[number, number]>> = [
  [
    [-7400, -3400],
    [-5800, -2600],
    [-4100, -2900],
    [-2600, -2100],
    [-1450, -1450],
    [-350, -1850],
    [950, -1550],
    [2200, -2350],
    [3900, -2050],
    [5600, -2800],
    [7200, -2500],
  ],
  [
    [-7200, 2900],
    [-5600, 2400],
    [-3800, 2850],
    [-2100, 2000],
    [-800, 2500],
    [600, 1900],
    [2150, 2450],
    [3600, 1850],
    [5350, 2700],
    [7400, 2200],
  ],
  [
    [-3150, -3900],
    [-2900, -2300],
    [-2700, -850],
    [-2950, 620],
    [-2600, 2150],
    [-2300, 3800],
  ],
  [
    [3100, -3850],
    [2850, -2150],
    [3200, -650],
    [2780, 900],
    [2980, 2400],
    [3350, 3850],
  ],
];

// Stylized urban building blocks inside the central ~20 km² city core
interface MapBlock {
  x: number;
  z: number;
  w: number;
  d: number;
  tone: number;
}

const CITY_BLOCKS: MapBlock[] = (() => {
  const blocks: MapBlock[] = [];
  let s = 1337;
  const rng = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let gx = -1080; gx <= 1020; gx += 180) {
    for (let gz = -720; gz <= 660; gz += 170) {
      // Leave clear corridors along the central highway & North-South boulevards
      if (Math.abs(gz + 40) < 88 || Math.abs(gx) < 82) continue;
      if (Math.abs(gx + 420) < 55 || Math.abs(gx - 420) < 55) continue;
      const count = 2 + Math.floor(rng() * 3);
      for (let k = 0; k < count; k++) {
        const w = 36 + rng() * 54;
        const d = 30 + rng() * 48;
        const ox = (rng() - 0.5) * 92;
        const oz = (rng() - 0.5) * 76;
        blocks.push({
          x: gx + ox,
          z: gz + oz,
          w,
          d,
          tone: 0.5 + rng() * 0.45,
        });
      }
    }
  }
  return blocks;
})();

interface RidgeFormation {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  angle: number;
  rings: number;
  tint: string;
}

const DESERT_RIDGES: RidgeFormation[] = [
  { cx: -6100, cz: -2800, rx: 1450, rz: 740, angle: -0.22, rings: 4, tint: '212, 170, 114' },
  { cx: -5950, cz: 1950, rx: 1320, rz: 660, angle: 0.16, rings: 4, tint: '198, 156, 102' },
  { cx: -3200, cz: -1950, rx: 1080, rz: 540, angle: -0.18, rings: 4, tint: '218, 178, 122' },
  { cx: -2550, cz: 1800, rx: 1180, rz: 610, angle: 0.14, rings: 4, tint: '194, 152, 98' },
  { cx: -1450, cz: -2850, rx: 1360, rz: 510, angle: -0.09, rings: 3, tint: '208, 166, 112' },
  { cx: -420, cz: -2350, rx: 980, rz: 440, angle: 0.12, rings: 3, tint: '188, 146, 94' },
  { cx: 1500, cz: 2750, rx: 1320, rz: 490, angle: -0.14, rings: 3, tint: '212, 172, 118' },
  { cx: 2250, cz: -1850, rx: 1150, rz: 570, angle: 0.21, rings: 4, tint: '204, 162, 108' },
  { cx: 3050, cz: 1950, rx: 1020, rz: 520, angle: -0.17, rings: 4, tint: '218, 180, 124' },
  { cx: 5850, cz: -2150, rx: 1420, rz: 700, angle: 0.19, rings: 4, tint: '196, 154, 100' },
  { cx: 6150, cz: 2350, rx: 1280, rz: 640, angle: -0.24, rings: 4, tint: '210, 168, 114' },
  { cx: 400, cz: 1750, rx: 920, rz: 420, angle: 0.08, rings: 3, tint: '186, 144, 92' },
  { cx: -4350, cz: -650, rx: 860, rz: 520, angle: 0.31, rings: 3, tint: '192, 150, 96' },
  { cx: 4350, cz: 580, rx: 880, rz: 500, angle: -0.28, rings: 3, tint: '198, 156, 102' },
];

/** Draw smooth topographic desert elevation washes & contour rings (no blocky grid squares) */
export function drawTopoContours(
  ctx: CanvasRenderingContext2D,
  toPx: WorldToPx,
  viewMinX: number,
  viewMaxX: number,
  viewMinZ: number,
  viewMaxZ: number,
  _stepM: number,
): void {
  ctx.save();

  // Pass 1: Soft radial dune/ridge elevation washes for natural Google Terrain relief
  for (const r of DESERT_RIDGES) {
    if (r.cx + r.rx < viewMinX || r.cx - r.rx > viewMaxX || r.cz + r.rz < viewMinZ || r.cz - r.rz > viewMaxZ) {
      continue;
    }
    const [pcx, pcy] = toPx(r.cx, r.cz);
    const [prx, pry] = toPx(r.cx + r.rx, r.cz + r.rz);
    const rPx = Math.abs(prx - pcx);
    const ryPx = Math.abs(pry - pcy);
    if (rPx < 6 || ryPx < 4) continue;

    // Sample actual terrain elevation subtly to vary wash contrast
    const h = getGroundHeight(r.cx, r.cz);
    const intensity = Math.min(0.24, 0.10 + Math.max(0, h) * 0.008);

    ctx.save();
    ctx.translate(pcx, pcy);
    ctx.rotate(r.angle);
    ctx.scale(1, ryPx / rPx);
    const grad = ctx.createRadialGradient(0, 0, rPx * 0.06, 0, 0, rPx);
    grad.addColorStop(0, `rgba(${r.tint}, ${intensity.toFixed(3)})`);
    grad.addColorStop(0.52, `rgba(${r.tint}, ${(intensity * 0.48).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${r.tint}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Pass 2: Smooth concentric major & intermediate dashed contour lines
  for (const r of DESERT_RIDGES) {
    if (r.cx + r.rx < viewMinX || r.cx - r.rx > viewMaxX || r.cz + r.rz < viewMinZ || r.cz - r.rz > viewMaxZ) {
      continue;
    }
    const [pcx, pcy] = toPx(r.cx, r.cz);
    const [prx, pry] = toPx(r.cx + r.rx, r.cz + r.rz);
    const rPx = Math.abs(prx - pcx);
    const ryPx = Math.abs(pry - pcy);
    if (rPx < 10 || ryPx < 6) continue;

    for (let i = 0; i < r.rings; i++) {
      const f = 0.94 - i * (0.64 / Math.max(1, r.rings - 1));
      const isMajor = i % 2 === 0;
      ctx.strokeStyle = isMajor ? 'rgba(229, 194, 138, 0.22)' : 'rgba(218, 178, 122, 0.13)';
      ctx.lineWidth = isMajor ? 1.05 : 0.75;
      ctx.setLineDash(isMajor ? [] : [4, 4]);
      ctx.beginPath();
      ctx.ellipse(pcx, pcy, rPx * f, ryPx * f, r.angle, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Subtle topographic peak crest tick at wide zoom levels
    if (rPx >= 26) {
      ctx.fillStyle = 'rgba(235, 206, 154, 0.34)';
      ctx.beginPath();
      ctx.moveTo(pcx, pcy - 2.6);
      ctx.lineTo(pcx + 2.4, pcy + 1.8);
      ctx.lineTo(pcx - 2.4, pcy + 1.8);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.restore();
}

/** Draw meandering dry desert wadis using smooth quadratic Bezier curves */
export function drawWadis(ctx: CanvasRenderingContext2D, toPx: WorldToPx, isMinimap: boolean): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const path of WADI_PATHS) {
    ctx.beginPath();
    path.forEach(([wx, wz], i) => {
      const [px, py] = toPx(wx, wz);
      if (i === 0) {
        ctx.moveTo(px, py);
      } else {
        const [pwx, pwz] = path[i - 1];
        const [ppx, ppy] = toPx(pwx, pwz);
        ctx.quadraticCurveTo(ppx, ppy, (ppx + px) * 0.5, (ppy + py) * 0.5);
      }
    });
    const [lx, ly] = toPx(path[path.length - 1][0], path[path.length - 1][1]);
    ctx.lineTo(lx, ly);

    ctx.strokeStyle = 'rgba(72, 108, 124, 0.28)';
    ctx.lineWidth = isMinimap ? 7.5 : 6.0;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(130, 174, 188, 0.22)';
    ctx.lineWidth = isMinimap ? 2.4 : 2.0;
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/** Draw regional fills, fortified camp walls with gate notches, runways, and urban street blocks */
export function drawRegionsAndFootprints(
  ctx: CanvasRenderingContext2D,
  toPx: WorldToPx,
  zoom: number,
  isMinimap: boolean,
): void {
  const drawRect = (
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    fill: string,
    stroke?: string,
    lineW = 1.4,
  ) => {
    const [x1, y1] = toPx(minX, minZ);
    const [x2, y2] = toPx(maxX, maxZ);
    ctx.fillStyle = fill;
    ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineW;
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
    }
  };

  // Regional territory tints (soft cartographic Google Maps + GTA SA palette)
  drawRect(
    REGION_FRIENDLY.minX,
    REGION_FRIENDLY.maxX,
    REGION_FRIENDLY.minZ,
    REGION_FRIENDLY.maxZ,
    'rgba(22, 146, 128, 0.16)',
    isMinimap ? undefined : 'rgba(45, 212, 191, 0.42)',
  );
  if (!isMinimap) {
    drawRect(-3750, 3750, -4000, 4000, 'rgba(188, 148, 88, 0.10)', 'rgba(217, 178, 114, 0.25)');
  }
  drawRect(
    REGION_ENEMY.minX,
    REGION_ENEMY.maxX,
    REGION_ENEMY.minZ,
    REGION_ENEMY.maxZ,
    'rgba(198, 52, 52, 0.16)',
    isMinimap ? undefined : 'rgba(248, 113, 113, 0.42)',
  );

  // Urban city district core + fine grid blocks + building footprints
  drawRect(
    CITY_CORE_BOUNDS.minX,
    CITY_CORE_BOUNDS.maxX,
    CITY_CORE_BOUNDS.minZ,
    CITY_CORE_BOUNDS.maxZ,
    'rgba(148, 128, 98, 0.26)',
    'rgba(229, 184, 105, 0.45)',
  );
  // Subtle secondary urban street grid inside city district
  ctx.strokeStyle = 'rgba(232, 214, 180, 0.16)';
  ctx.lineWidth = Math.max(0.8, 0.9 * zoom);
  for (let gx = -1080; gx <= 1080; gx += 180) {
    const [ax, ay] = toPx(gx, CITY_CORE_BOUNDS.minZ);
    const [bx, by] = toPx(gx, CITY_CORE_BOUNDS.maxZ);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  for (let gz = -720; gz <= 720; gz += 170) {
    const [ax, ay] = toPx(CITY_CORE_BOUNDS.minX, gz);
    const [bx, by] = toPx(CITY_CORE_BOUNDS.maxX, gz);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  // Building footprints across urban blocks
  for (const b of CITY_BLOCKS) {
    const [x1, y1] = toPx(b.x - b.w * 0.5, b.z - b.d * 0.5);
    const [x2, y2] = toPx(b.x + b.w * 0.5, b.z + b.d * 0.5);
    const bw = x2 - x1;
    const bh = y2 - y1;
    if (bw < 1.2 || bh < 1.2) continue;
    ctx.fillStyle = `rgba(182, 152, 114, ${0.22 + b.tone * 0.26})`;
    ctx.fillRect(x1, y1, bw, bh);
    ctx.strokeStyle = 'rgba(30, 24, 18, 0.45)';
    ctx.lineWidth = 0.6;
    ctx.strokeRect(x1, y1, bw, bh);
  }

  // Camp fortified compounds + thick concrete T-wall perimeters with road gate openings
  const drawCampCompound = (
    bounds: typeof FRIENDLY_BASE_COMPOUND,
    tint: string,
    wallStroke: string,
    gateSide: 'east' | 'west',
  ) => {
    drawRect(bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ, tint);
    const [x1, y1] = toPx(bounds.minX, bounds.minZ);
    const [x2, y2] = toPx(bounds.maxX, bounds.maxZ);
    const [, gTop] = toPx(bounds.maxX, -48);
    const [, gBot] = toPx(bounds.maxX, 48);

    // Outer concrete wall casing
    ctx.save();
    ctx.strokeStyle = '#1b1814';
    ctx.lineWidth = isMinimap ? 4.4 : Math.max(3.6, 3.2 * zoom);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y1);
    if (gateSide === 'east') {
      ctx.lineTo(x2, gTop);
      ctx.moveTo(x2, gBot);
    }
    ctx.lineTo(x2, y2);
    ctx.lineTo(x1, y2);
    if (gateSide === 'west') {
      ctx.lineTo(x1, gBot);
      ctx.moveTo(x1, gTop);
    }
    ctx.lineTo(x1, y1);
    ctx.stroke();

    // Inner bright wall crest
    ctx.strokeStyle = wallStroke;
    ctx.lineWidth = isMinimap ? 2.1 : Math.max(1.8, 1.5 * zoom);
    ctx.stroke();
    ctx.restore();
  };

  drawCampCompound(FRIENDLY_BASE_COMPOUND, 'rgba(34, 197, 166, 0.22)', '#5eead4', 'east');
  drawCampCompound(ENEMY_BASE_COMPOUND, 'rgba(239, 68, 68, 0.22)', '#fca5a5', 'west');

  // Airbase 1,800m runways with asphalt base, edge markings, centerline dashes & threshold stripes
  for (const f of FACILITIES) {
    if (f.category === 'airbase') {
      const rwHalfLen = 900;
      const rwHalfW = 28;
      const [rx1, ry1] = toPx(f.x - rwHalfLen, f.z - rwHalfW);
      const [rx2, ry2] = toPx(f.x + rwHalfLen, f.z + rwHalfW);
      const rwW = Math.max(18, rx2 - rx1);
      const rwH = Math.max(4.5, ry2 - ry1);
      ctx.fillStyle = '#25282c';
      ctx.fillRect(rx1, ry1, rwW, rwH);
      ctx.strokeStyle = 'rgba(245, 239, 230, 0.65)';
      ctx.lineWidth = 0.9;
      ctx.strokeRect(rx1, ry1, rwW, rwH);

      // Centerline dashed stripe
      ctx.save();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = Math.max(0.8, rwH * 0.14);
      ctx.setLineDash([Math.max(4, rwW * 0.05), Math.max(3, rwW * 0.035)]);
      ctx.beginPath();
      ctx.moveTo(rx1 + 4, (ry1 + ry2) * 0.5);
      ctx.lineTo(rx2 - 4, (ry1 + ry2) * 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      // Piano-key threshold markings at both runway ends
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      const tickW = Math.max(1.8, Math.min(5, rwW * 0.035));
      for (const offset of [0.22, 0.5, 0.78]) {
        const ty = ry1 + rwH * offset - Math.max(0.5, rwH * 0.06);
        ctx.fillRect(rx1 + 1.5, ty, tickW, Math.max(1, rwH * 0.12));
        ctx.fillRect(rx2 - 1.5 - tickW, ty, tickW, Math.max(1, rwH * 0.12));
      }
      ctx.restore();
    } else {
      // Crisp facility building footprints beneath radar blips
      const fw = f.category === 'hq' ? 64 : f.category === 'armor' || f.category === 'motorpool' ? 54 : 38;
      const fd = f.category === 'hq' ? 52 : 38;
      const [fx1, fy1] = toPx(f.x - fw * 0.5, f.z - fd * 0.5);
      const [fx2, fy2] = toPx(f.x + fw * 0.5, f.z + fd * 0.5);
      ctx.fillStyle = 'rgba(225, 212, 188, 0.34)';
      ctx.fillRect(fx1, fy1, Math.max(3.5, fx2 - fx1), Math.max(3.5, fy2 - fy1));
      ctx.strokeStyle = 'rgba(15, 13, 10, 0.65)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(fx1, fy1, Math.max(3.5, fx2 - fx1), Math.max(3.5, fy2 - fy1));
    }
  }
}

/** Draw Google Maps dual-casing curved highways & secondary roads */
export function drawHighways(ctx: CanvasRenderingContext2D, toPx: WorldToPx, zoom: number, isMinimap: boolean): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawPass = (isHighwayPass: boolean, stroke: string, widthMul: number, dashed = false) => {
    ctx.strokeStyle = stroke;
    ctx.setLineDash(dashed ? [isMinimap ? 4 : 6, isMinimap ? 4 : 6] : []);
    for (const seg of ROAD_SEGMENTS) {
      if (Boolean(seg.isHighway) !== isHighwayPass) continue;
      const [ax, ay] = toPx(seg.fromX, seg.fromZ);
      const [bx, by] = toPx(seg.toX, seg.toZ);
      const dx = bx - ax;
      const dy = by - ay;
      const dist = Math.hypot(dx, dy);
      ctx.lineWidth = widthMul;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      if (isHighwayPass && dist > 30 && Math.abs(dy) > 4 && Math.abs(dx) > 4) {
        // Gentle highway curve on diagonal interchanges
        const mx = (ax + bx) * 0.5 - dy * 0.08;
        const my = (ay + by) * 0.5 + dx * 0.08;
        ctx.quadraticCurveTo(mx, my, bx, by);
      } else {
        ctx.lineTo(bx, by);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  };

  const hwW = isMinimap ? 5.2 : Math.max(4.0, 4.4 * zoom);
  const rdW = isMinimap ? 2.6 : Math.max(1.8, 2.0 * zoom);

  // Secondary road casing & fill
  drawPass(false, 'rgba(18, 15, 11, 0.72)', rdW + 1.4);
  drawPass(false, '#a89a82', rdW);

  // Highway casing, warm golden Google Maps core & crisp dashed lane divider
  drawPass(true, '#1f1912', hwW + 2.0);
  drawPass(true, '#e4b85e', hwW);
  drawPass(true, 'rgba(255, 248, 224, 0.65)', Math.max(0.75, hwW * 0.22), true);
  ctx.restore();
}

/** Draw glowing multi-pass cyan A* GPS navigation route */
export function drawGlowingRoute(
  ctx: CanvasRenderingContext2D,
  routePoints: Array<{ x: number; z: number }>,
  toPx: WorldToPx,
  isMinimap: boolean,
): void {
  if (routePoints.length < 2) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const trace = () => {
    ctx.beginPath();
    routePoints.forEach((pt, idx) => {
      const [rx, ry] = toPx(pt.x, pt.z);
      if (idx === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    });
  };

  // Wide outer cyan glow halo
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.30)';
  ctx.lineWidth = isMinimap ? 10.5 : 12.0;
  trace();
  ctx.stroke();

  // Mid cyan beam
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = isMinimap ? 4.4 : 4.8;
  trace();
  ctx.stroke();

  // Bright ice-cyan center highlight
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = isMinimap ? 1.5 : 1.7;
  trace();
  ctx.stroke();
  ctx.restore();
}

export interface TacticalMapRenderUnit {
  x: number;
  z: number;
  faction: 'friendly' | 'enemy';
  kind: 'soldier' | 'vehicle' | 'tank' | 'jet' | 'mlrs' | 'howitzer';
}

export interface TacticalMapRenderOptions {
  centerX: number;
  centerZ: number;
  viewSpanX: number; // world meters across canvas width
  viewSpanZ: number; // world meters across canvas height
  mode: 'minimap' | 'full' | 'tablet';
  playerX?: number;
  playerZ?: number;
  playerYaw?: number;
  routePoints?: Array<{ x: number; z: number }>;
  routeTarget?: { x: number; z: number; labelAr?: string } | null;
  units?: TacticalMapRenderUnit[];
  stationPos?: { x: number; z: number } | null;
  strikePin?: { x: number; z: number; blastRadiusM: number } | null;
  dronePos?: { x: number; z: number; yaw?: number } | null;
  facilityFilter?: (f: (typeof FACILITIES)[number]) => boolean;
}

const MAP_FONT = 'system-ui, "Segoe UI", Tahoma, Arial, sans-serif';

/**
 * Single authoritative tactical map rendering engine shared by:
 * - Top-right Minimap
 * - Full-screen 120 km² Map
 * - Drone / MLRS / Artillery Tablet Strike Map
 *
 * Guarantees ALL regions ("معسكر قواتك", "المدينة", "الصحراء", "معسكر العدو")
 * render consistently with dense city street grids, roundabouts, building footprints
 * (NO door icons!), desert topographic washes, dry wadis, highways & runways.
 */
export function renderTacticalMapCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: TacticalMapRenderOptions,
): WorldToPx {
  const isMinimap = opts.mode === 'minimap';
  const isTablet = opts.mode === 'tablet';
  const scaleX = w / Math.max(100, opts.viewSpanX);
  const scaleZ = h / Math.max(100, opts.viewSpanZ);
  const scale = Math.min(scaleX, scaleZ);
  const zoomRatio = Math.max(0.65, Math.min(8, 15000 / Math.max(800, opts.viewSpanX)));

  const toPx: WorldToPx = (wx: number, wz: number): [number, number] => [
    w * 0.5 + (wx - opts.centerX) * scale,
    h * 0.5 + (wz - opts.centerZ) * scale,
  ];

  // 1. Background terrain base (warm parchment-olive Google Terrain / GTA SA hybrid)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  if (isTablet) {
    bgGrad.addColorStop(0, '#222820');
    bgGrad.addColorStop(0.5, '#2d3024');
    bgGrad.addColorStop(1, '#1d221b');
  } else {
    bgGrad.addColorStop(0, '#2a241b');
    bgGrad.addColorStop(0.5, '#342c21');
    bgGrad.addColorStop(1, '#241e16');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle cartographic grid lines
  const gridStep = zoomRatio >= 3 ? 1000 : 1500;
  ctx.strokeStyle = isTablet ? 'rgba(120, 210, 165, 0.08)' : 'rgba(229, 184, 105, 0.06)';
  ctx.lineWidth = 1;
  const minGX = Math.floor((opts.centerX - opts.viewSpanX * 0.6) / gridStep) * gridStep;
  const maxGX = opts.centerX + opts.viewSpanX * 0.6;
  for (let gx = minGX; gx <= maxGX; gx += gridStep) {
    const [px] = toPx(gx, 0);
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
  }
  const minGZ = Math.floor((opts.centerZ - opts.viewSpanZ * 0.6) / gridStep) * gridStep;
  const maxGZ = opts.centerZ + opts.viewSpanZ * 0.6;
  for (let gz = minGZ; gz <= maxGZ; gz += gridStep) {
    const [, py] = toPx(0, gz);
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(w, py);
    ctx.stroke();
  }

  // 2. Desert topographic washes, contours & dry wadi beds
  const viewHalfX = (w * 0.5) / scale;
  const viewHalfZ = (h * 0.5) / scale;
  drawTopoContours(
    ctx,
    toPx,
    opts.centerX - viewHalfX,
    opts.centerX + viewHalfX,
    opts.centerZ - viewHalfZ,
    opts.centerZ + viewHalfZ,
    zoomRatio >= 2 ? 240 : 420,
  );
  drawWadis(ctx, toPx, isMinimap);

  // 3. Regions, fortified bases, runways & FULL City urban district + building footprints (NO door icons!)
  drawRegionsAndFootprints(ctx, toPx, zoomRatio, isMinimap);

  // City main roundabouts & key plazas ("سوق المدينة" & avenues)
  ctx.save();
  for (const [rx, rz, radM] of [[0, 0, 56], [-420, 0, 38], [420, 0, 38]]) {
    const [cx, cy] = toPx(rx, rz);
    const rPx = Math.max(2.5, radM * scale);
    ctx.fillStyle = '#3a342b';
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232, 200, 130, 0.72)';
    ctx.lineWidth = Math.max(0.8, 1.2 * Math.min(2, zoomRatio));
    ctx.stroke();
  }
  ctx.restore();

  // School & Mosque district markers (architectural icons ONLY, never doors!)
  const drawLandmarkDot = (wx: number, wz: number, color: string, label: string) => {
    const [lx, ly] = toPx(wx, wz);
    if (lx < -20 || lx > w + 20 || ly < -20 || ly > h + 20) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(lx, ly, isMinimap ? 2.6 : 3.6, 0, Math.PI * 2);
    ctx.fill();
    if (!isMinimap && zoomRatio >= 1.2) {
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.font = `700 10px ${MAP_FONT}`;
      ctx.fillStyle = 'rgba(14,12,9,0.82)';
      const tw = ctx.measureText(label).width + 8;
      ctx.fillRect(lx - tw * 0.5, ly + 5, tw, 14);
      ctx.fillStyle = '#f8f0dc';
      ctx.fillText(label, lx, ly + 15);
    }
  };
  drawLandmarkDot(190, 210, '#38bdf8', 'المدرسة');
  drawLandmarkDot(-140, 120, '#34d399', 'مسجد');
  drawLandmarkDot(340, -290, '#34d399', 'مسجد');

  // Living World Landmarks: Oasis ("واحة النخيل"), Jebel ("جبل القضارف"), Wild Forest ("غابة الطلح"), Checkpoints ("ارتكاز الجيش"), Police Station ("قسم الشرطة")
  {
    const [ox, oy] = toPx(-2860, -135);
    const oasisR = Math.max(4, 52 * scale);
    ctx.fillStyle = 'rgba(45, 168, 175, 0.72)';
    ctx.beginPath();
    ctx.arc(ox, oy, oasisR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(134, 239, 172, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const [fx, fy] = toPx(-2520, -860);
    const forestR = Math.max(8, 340 * scale);
    ctx.fillStyle = 'rgba(58, 108, 52, 0.34)';
    ctx.beginPath();
    ctx.arc(fx, fy, forestR, 0, Math.PI * 2);
    ctx.fill();

    const [jx, jy] = toPx(-3040, -330);
    const jebelR = Math.max(6, 110 * scale);
    ctx.fillStyle = 'rgba(154, 110, 72, 0.5)';
    ctx.beginPath();
    ctx.arc(jx, jy, jebelR, 0, Math.PI * 2);
    ctx.fill();
  }
  drawLandmarkDot(-2950, 0, '#fbbf24', 'ارتكاز الجيش');
  drawLandmarkDot(2950, 0, '#fbbf24', 'ارتكاز الشرق');
  drawLandmarkDot(-2860, -135, '#2dd4bf', 'واحة النخيل');
  drawLandmarkDot(-2520, -860, '#4ade80', 'غابة الطلح');
  drawLandmarkDot(-180, -95, '#60a5fa', 'قسم الشرطة');

  // 4. Curved dual-casing highways & city avenues
  drawHighways(ctx, toPx, zoomRatio, isMinimap);

  // 5. Active cyan A* navigation route polyline
  if (opts.routePoints && opts.routePoints.length >= 2) {
    drawGlowingRoute(ctx, opts.routePoints, toPx, isMinimap);
  }

  // 6. Arabic region headers on full & tablet maps
  if (!isMinimap) {
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.font = `900 ${Math.round(Math.min(18, 12 + zoomRatio * 2))}px ${MAP_FONT}`;

    const drawRegionLabel = (wx: number, wz: number, text: string, color: string) => {
      const [lx, ly] = toPx(wx, wz);
      if (lx < -80 || lx > w + 80 || ly < -40 || ly > h + 40) return;
      ctx.fillStyle = 'rgba(12, 10, 8, 0.72)';
      const tw = ctx.measureText(text).width + 14;
      ctx.fillRect(lx - tw * 0.5, ly - 13, tw, 20);
      ctx.fillStyle = color;
      ctx.fillText(text, lx, ly + 2);
    };
    drawRegionLabel(-4800, -1050, 'معسكر قواتك', '#5eead4');
    drawRegionLabel(0, -1020, 'المدينة', '#fde68a');
    drawRegionLabel(-2200, -2200, 'الصحراء', '#e6c58b');
    drawRegionLabel(4800, -1050, 'معسكر العدو', '#fca5a5');
    ctx.restore();
  }

  // 7. Facility blips (6 key bases/city landmarks — NEVER repeating doors!)
  const facilitiesToDraw = opts.facilityFilter ? FACILITIES.filter(opts.facilityFilter) : FACILITIES;
  ctx.font = `700 ${isMinimap ? 9 : 10}px ${MAP_FONT}`;
  for (const f of facilitiesToDraw) {
    const [fx, fy] = toPx(f.x, f.z);
    if (fx < -16 || fx > w + 16 || fy < -16 || fy > h + 16) continue;
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(fx, fy, f.category === 'hq' ? (isMinimap ? 4.8 : 6.0) : isMinimap ? 3.4 : 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f0d0a';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    if (!isMinimap && zoomRatio >= 1.15 && !isTablet) {
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      const tw = ctx.measureText(f.shortLabelAr).width + 8;
      ctx.fillStyle = 'rgba(12,10,8,0.85)';
      ctx.fillRect(fx - tw * 0.5, fy + 6, tw, 14);
      ctx.fillStyle = '#f5efe6';
      ctx.fillText(f.shortLabelAr, fx, fy + 16);
    }
  }

  // 8. Live units (on tablet/drone map)
  if (opts.units) {
    for (let i = 0; i < opts.units.length; i++) {
      const u = opts.units[i];
      const [ux, uy] = toPx(u.x, u.z);
      if (ux < -10 || ux > w + 10 || uy < -10 || uy > h + 10) continue;
      ctx.fillStyle = u.faction === 'friendly' ? '#22d3ee' : '#ef4444';
      const r = u.kind === 'tank' || u.kind === 'mlrs' ? 4.6 : u.kind === 'jet' ? 5.2 : 3.2;
      ctx.beginPath();
      ctx.arc(ux, uy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0a0d0a';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // 9. Ballistic trajectory line + strike pin + blast radius ring
  if (opts.stationPos && opts.strikePin) {
    const [sx, sy] = toPx(opts.stationPos.x, opts.stationPos.z);
    const [px, py] = toPx(opts.strikePin.x, opts.strikePin.z);
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  if (opts.strikePin) {
    const [px, py] = toPx(opts.strikePin.x, opts.strikePin.z);
    const blastPx = Math.max(12, opts.strikePin.blastRadiusM * scale);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.24)';
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, blastPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fee2e2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px - 10, py);
    ctx.lineTo(px + 10, py);
    ctx.moveTo(px, py - 10);
    ctx.lineTo(px, py + 10);
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(px, py, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // 10. Drone live icon (on tablet map)
  if (opts.dronePos) {
    const [dx, dy] = toPx(opts.dronePos.x, opts.dronePos.z);
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(-(opts.dronePos.yaw ?? 0));
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, -7);
    ctx.lineTo(7, 7);
    ctx.moveTo(7, -7);
    ctx.lineTo(-7, 7);
    ctx.stroke();
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 11. Active route target marker
  if (opts.routeTarget) {
    const [tx, ty] = toPx(opts.routeTarget.x, opts.routeTarget.z);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(tx, ty, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // 12. Player marker
  if (opts.playerX !== undefined && opts.playerZ !== undefined) {
    const [plX, plY] = toPx(opts.playerX, opts.playerZ);
    if (isMinimap) {
      ctx.save();
      ctx.translate(plX, plY);
      ctx.rotate(-(opts.playerYaw ?? 0));
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(0, -8.5);
      ctx.lineTo(6.2, 7);
      ctx.lineTo(0, 3.2);
      ctx.lineTo(-6.2, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(plX, plY, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  return toPx;
}
