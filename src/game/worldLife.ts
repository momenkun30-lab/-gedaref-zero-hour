/**
 * Living World Systems for "GEDAREF: ZERO HOUR / جدارف: ساعة الصفر":
 * - Stratified rocky Jebel mountain & reflective Oasis basin with date palms
 * - Bedouin camp (draped tent, campfire, rug), Bedouin shepherd with staff, guard dog, camels & sheep
 * - Wild Acacia/Talh forest with patrolling & attacking predators (wolves, spotted leopards, maned lions)
 * - Desert Army Checkpoints ("ارتكاز الجيش") with HESCO berms, sandbags, razor wire, Sudanese flags & guards
 * - City citizens, AI civilian traffic vehicles (solid & stealable), Police Station & flashing-lightbar patrols
 *
 * 100% procedural geometries, CanvasTextures, and pure Three.js — zero external URLs.
 */
import * as THREE from 'three';
import { getGroundHeight, sampleDriveSurfaceHeight } from './worldLayout';
import type { VehicleColliderBox } from './vehiclePhysics';
import type { ProceduralTexturePack } from './textures';
import { animateSoldierRig, type SoldierRig } from './soldierModel';
import { buildSandSoldierRig } from './sandSoldierModel';

export const WORLD_LIFE_LANDMARKS = {
  checkpointWest: { x: -2950, z: 0, labelAr: 'ارتكاز الجيش' },
  checkpointEast: { x: 2950, z: 0, labelAr: 'ارتكاز الشرق' },
  oasis: { x: -2860, z: -135, radius: 52, labelAr: 'واحة النخيل' },
  jebel: { x: -3040, z: -330, labelAr: 'جبل القضارف' },
  bedouinCamp: { x: -2804, z: -102, labelAr: 'خيمة البدو' },
  wildForest: { x: -2520, z: -860, radius: 340, labelAr: 'غابة الطلح' },
  policeStation: { x: -180, z: -95, labelAr: 'قسم الشرطة' },
} as const;

export const SUDANESE_SHEPHERD_LINES = [
  'السلام عليكم يا ولدي، الدرب قدامك سالك بس خلي بالك من الجبل!',
  'الجمال شربت من الواحة، والذئاب والأسود في غابة الطلح ورا الجبل.',
  'يا زول، ارتكاز الجيش قدامك مباشرة.. سرعة الطريق ده خطيرة شديد!',
  'الكلب ده ما بنبح ساكت، لو في خطر قريب بيديك خبر.',
];

export const SUDANESE_SOLDIER_LINES = [
  'أقف مكانك يا زول! ده ارتكاز الجيش السوداني.',
  'الدرب مفتوح للقضارف، بس خلي بالك من العدو في الشرق.',
  'الوضع تحت السيطرة.. الطوارئ مرفوعة على الطريق السريع.',
  'معك أمر حركة؟ اتفضل، ربنا يحفظك.',
];

export const SUDANESE_POLICE_LINES = [
  'الشرطة! أوقف المركبة فوراً ولا تحاول الهرب!',
  'بلاغ سرقة مركبة في القطاع.. كل الدوريات تتحرك!',
  'سلم نفسك فوراً، المنطقة محاصرة!',
];

export type AnimalKind = 'camel' | 'sheep' | 'dog' | 'wolf' | 'leopard' | 'lion';

export interface AnimalEntity {
  id: string;
  kind: AnimalKind;
  group: THREE.Group;
  legs: THREE.Object3D[];
  tail?: THREE.Object3D;
  head?: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  patrolRadius: number;
  targetX: number;
  targetZ: number;
  speed: number;
  isPredator: boolean;
  hp: number;
  alive: boolean;
  state: 'patrol' | 'chase' | 'attack' | 'follow';
  attackCooldown: number;
  soundTimer: number;
  animPhase: number;
  damage: number;
}

export interface CitizenEntity {
  id: string;
  group: THREE.Group;
  legs: THREE.Object3D[];
  arms: THREE.Object3D[];
  x: number;
  y: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  dir: number;
  isShepherd?: boolean;
  speed: number;
  fleeTimer: number;
  speechCooldown: number;
  animPhase: number;
}

export interface TrafficEntity {
  id: string;
  kind: 'sedan' | 'pickup' | 'van' | 'police';
  group: THREE.Group;
  wheels: THREE.Object3D[];
  lightbarRed?: THREE.MeshStandardMaterial;
  lightbarBlue?: THREE.MeshStandardMaterial;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  maxSpeed: number;
  laneZ: number;
  dirSign: 1 | -1; // +1 moves east (+X), -1 moves west (-X)
  hp: number;
  maxHp: number;
  alive: boolean;
  chasingPlayer: boolean;
  fireCooldown: number;
  sirenPhase: number;
  stolen: boolean;
}

export interface CheckpointGuardEntity {
  rig: SoldierRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  patrolPhase: number;
  speechCooldown: number;
}

export interface WorldLifeSystem {
  group: THREE.Group;
  animals: AnimalEntity[];
  citizens: CitizenEntity[];
  traffic: TrafficEntity[];
  guards: CheckpointGuardEntity[];
  colliders: VehicleColliderBox[];
  oasisWaterMat: THREE.ShaderMaterial | null;
  flagMats: THREE.ShaderMaterial[];
  policeAlertLight: THREE.MeshStandardMaterial | null;
  legacyBedouinTent?: THREE.Group;
  spawnPoints: {
    shepherdX: number;
    shepherdZ: number;
  };
  update: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerInVehicle: boolean,
    wantedLevel: number,
    callbacks: {
      onDamagePlayer: (dmg: number, sourceAr: string) => void;
      onPlayAnimalSound: (kind: AnimalKind, distM: number) => void;
      onSpeak: (textAr: string, distM: number) => void;
      onEnemyShot: (fx: number, fy: number, fz: number, tx: number, ty: number, tz: number) => void;
      onVehicleCollision: (vx: number, vz: number, intensity: number) => void;
    },
  ) => void;
  alertNearbyCitizens: (x: number, z: number, radius: number) => void;
  attackCivilianAlongRay: (
    originX: number,
    originY: number,
    originZ: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    maxDist: number,
  ) => { hit: boolean; hitX: number; hitY: number; hitZ: number; isShepherd: boolean } | null;
  findNearestStealableTraffic: (x: number, z: number, maxDist: number) => TrafficEntity | null;
}

function createSudanFlagTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  // Red / White / Black horizontal stripes
  ctx.fillStyle = '#c8102e';
  ctx.fillRect(0, 0, 256, 43);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 43, 256, 42);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 85, 256, 43);
  // Green hoist triangle
  ctx.fillStyle = '#007229';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(96, 64);
  ctx.lineTo(0, 128);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLeopardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c99748';
  ctx.fillRect(0, 0, 128, 128);
  let s = 91;
  const rng = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 65; i++) {
    const x = rng() * 128;
    const y = rng() * 128;
    const r = 3 + rng() * 5;
    ctx.fillStyle = '#2e1d0f';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.72, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a06f2b';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCheckpointSignTexture(textAr: string, subTextAr?: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = subTextAr ? '#f2ead9' : '#1b2b1e';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = subTextAr ? '#3a2f22' : '#d9b272';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 172);
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (subTextAr) {
    ctx.font = '900 56px system-ui, "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillStyle = '#181410';
    ctx.fillText(textAr, 256, 68);
    ctx.font = '800 44px system-ui, "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillStyle = '#7f1d1d';
    ctx.fillText(subTextAr, 256, 136);
  } else {
    ctx.font = '900 62px system-ui, "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillStyle = '#fff5e2';
    ctx.fillText(textAr, 256, 98);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChevronBarrierTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c8b89a';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#eab308';
  for (let x = -64; x < 320; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x - 16, 128);
    ctx.lineTo(x - 48, 128);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#1f2937';
  for (let x = -32; x < 320; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x - 16, 128);
    ctx.lineTo(x - 48, 128);
    ctx.closePath();
    ctx.fill();
  }
  // Dusty concrete bottom scuff
  const g = ctx.createLinearGradient(0, 64, 0, 128);
  g.addColorStop(0, 'rgba(150,130,100,0)');
  g.addColorStop(1, 'rgba(150,130,100,0.65)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 64, 256, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBedouinTentTexture(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Base dark weathered camel-wool / goat-hair fabric
  ctx.fillStyle = '#4a3829';
  ctx.fillRect(0, 0, 512, 512);
  // Traditional horizontal woven stripes (warm sand, deep terracotta, charcoal)
  const bands: Array<[number, number, string]> = [
    [0, 58, '#3b2c20'],
    [58, 22, '#9c7e56'],
    [80, 14, '#7a2e22'],
    [94, 18, '#b7986c'],
    [112, 68, '#4e3b2b'],
    [180, 20, '#8d704c'],
    [200, 12, '#2d231b'],
    [212, 16, '#9f825b'],
    [228, 84, '#473527'],
    [312, 24, '#a6885f'],
    [336, 16, '#7d2f23'],
    [352, 22, '#b99c72'],
    [374, 70, '#443326'],
    [444, 68, '#35271d'],
  ];
  for (const [y, h, col] of bands) {
    ctx.fillStyle = col;
    ctx.fillRect(0, y, 512, h);
  }
  // Geometric diamond weave accents along sand stripes
  ctx.fillStyle = 'rgba(58,34,22,0.55)';
  for (const yRow of [69, 103, 190, 324, 363]) {
    for (let x = 8; x < 512; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, yRow - 6);
      ctx.lineTo(x + 8, yRow);
      ctx.lineTo(x, yRow + 6);
      ctx.lineTo(x - 8, yRow);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Subtle cross-hatch fabric weave & sun-bleached desert dust
  for (let y = 0; y < 512; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,235,205,0.05)' : 'rgba(20,14,10,0.07)';
    ctx.fillRect(0, y, 512, 2);
  }
  for (let x = 0; x < 512; x += 6) {
    ctx.fillStyle = 'rgba(255,235,205,0.04)';
    ctx.fillRect(x, 0, 2, 512);
  }
  // Seam stitch lines
  ctx.strokeStyle = 'rgba(218,195,155,0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  for (const sx of [128, 256, 384]) {
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, 512);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Bottom desert dust gradient
  const dust = ctx.createLinearGradient(0, 360, 0, 512);
  dust.addColorStop(0, 'rgba(196,168,124,0)');
  dust.addColorStop(1, 'rgba(196,168,124,0.38)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, 360, 512, 152);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  // Matching fabric weave bump map
  const bc = document.createElement('canvas');
  bc.width = 256;
  bc.height = 256;
  const bctx = bc.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    bctx.fillStyle = y % 6 === 0 ? '#a8a8a8' : '#585858';
    bctx.fillRect(0, y, 256, 1.5);
  }
  for (let x = 0; x < 256; x += 4) {
    bctx.fillStyle = 'rgba(210,210,210,0.35)';
    bctx.fillRect(x, 0, 1.5, 256);
  }
  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

function createBedouinRugTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#8c281e';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#d9b574';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 140);
  ctx.strokeStyle = '#291c15';
  ctx.lineWidth = 4;
  ctx.strokeRect(22, 22, 212, 116);
  for (let i = 0; i < 3; i++) {
    const cx = 64 + i * 64;
    ctx.fillStyle = i === 1 ? '#e2c280' : '#2f2018';
    ctx.beginPath();
    ctx.moveTo(cx, 48);
    ctx.lineTo(cx + 24, 80);
    ctx.lineTo(cx, 112);
    ctx.lineTo(cx - 24, 80);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a33124';
    ctx.beginPath();
    ctx.moveTo(cx, 62);
    ctx.lineTo(cx + 12, 80);
    ctx.lineTo(cx, 98);
    ctx.lineTo(cx - 12, 80);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOasisWaterShader(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color(0x28999a) },
      uDeepColor: { value: new THREE.Color(0x0b4b68) },
      uSkyColor: { value: new THREE.Color(0xa6cde3) },
      uSunColor: { value: new THREE.Color(0xfff1cc) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w1 = sin(p.x * 0.28 + uTime * 1.9) * 0.055;
        float w2 = cos(p.z * 0.34 - uTime * 1.45) * 0.045;
        float w3 = sin((p.x + p.z) * 0.22 + uTime * 2.2) * 0.025;
        p.y += w1 + w2 + w3;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uSkyColor;
      uniform vec3 uSunColor;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float dist = length(c);
        float rimFade = 1.0 - smoothstep(0.72, 0.99, dist);
        if (rimFade <= 0.01) discard;
        vec3 V = normalize(cameraPosition - vWorldPos);
        // Three-octave animated organic ripples (fast single-pass Ultra look!)
        float wx = vWorldPos.x;
        float wz = vWorldPos.z;
        float nx = sin(wx * 0.62 + uTime * 2.2) * 0.075
                 + cos(wz * 0.88 - uTime * 1.75) * 0.058
                 + sin((wx - wz) * 1.35 + uTime * 2.75) * 0.036;
        float nz = cos(wx * 0.56 - uTime * 2.0) * 0.075
                 + sin(wz * 0.78 + uTime * 1.55) * 0.058
                 + cos((wx + wz) * 1.42 - uTime * 2.5) * 0.036;
        vec3 N = normalize(vec3(nx, 1.0, nz));
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndotv, 3.2);
        // Subtle animated desert-oasis shallow caustic shimmer
        float caust = pow(0.5 + 0.5 * sin(wx * 0.95 + wz * 0.72 + uTime * 2.3), 4.0)
                    * pow(0.5 + 0.5 * cos(wx * 0.78 - wz * 1.12 - uTime * 1.9), 3.0);
        float depthT = smoothstep(0.18, 0.86, dist);
        vec3 waterCol = mix(uDeepColor, uShallowColor, depthT);
        waterCol += vec3(0.32, 0.62, 0.60) * caust * (0.28 + 0.48 * depthT);
        // Soft sandy shoreline wet foam edge
        float foam = smoothstep(0.66, 0.84, dist) * (0.55 + 0.45 * sin(wx * 1.5 + wz * 1.3 + uTime * 3.0));
        // Crisp dual-lobe solar specular reflection glints
        vec3 L = normalize(vec3(0.52, 0.56, -0.64));
        vec3 H = normalize(L + V);
        float specBroad = pow(max(dot(N, H), 0.0), 42.0) * 0.42;
        float specSharp = pow(max(dot(N, H), 0.0), 190.0) * 2.15;
        // Sky reflection band matching Ultra desert water
        float reflBand = 0.5 + 0.5 * sin(wx * 0.16 + wz * 0.11 + uTime * 0.55);
        vec3 skyRefl = mix(uSkyColor * 0.92, vec3(0.84, 0.90, 0.95), reflBand * 0.35);
        vec3 col = mix(waterCol, skyRefl, clamp(fresnel * 0.82 + 0.18, 0.0, 0.86));
        col += vec3(0.85, 0.92, 0.94) * foam * 0.24;
        col += uSunColor * (specBroad + specSharp);
        float alpha = rimFade * mix(0.76, 0.96, clamp(fresnel + (1.0 - depthT) * 0.35, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createWavingFlagMat(tex: THREE.CanvasTexture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: tex },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float pin = smoothstep(0.0, 0.25, uv.x);
        p.z += sin(uv.x * 8.0 - uTime * 5.2) * 0.22 * pin;
        p.y += cos(uv.x * 6.0 - uTime * 4.1) * 0.06 * pin;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec2 vUv;
      void main() {
        vec4 t = texture2D(uMap, vUv);
        gl_FragColor = t;
      }
    `,
  });
}

function buildDatePalm(scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.95 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x3b6e38, roughness: 0.78, side: THREE.DoubleSide });
  const dateMat = new THREE.MeshStandardMaterial({ color: 0xb97a28, roughness: 0.65 });

  // Segmented slightly curved trunk
  let cy = 0;
  let cx = 0;
  for (let i = 0; i < 6; i++) {
    const rBot = (0.36 - i * 0.03) * scale;
    const rTop = (0.33 - i * 0.03) * scale;
    const segH = 1.35 * scale;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH, 7), trunkMat);
    seg.position.set(cx, cy + segH * 0.5, 0);
    seg.rotation.z = -0.05;
    seg.castShadow = true;
    seg.receiveShadow = true;
    g.add(seg);
    cy += segH * 0.95;
    cx += 0.07 * scale;
  }

  // Crown & date clusters
  const crown = new THREE.Group();
  crown.position.set(cx, cy, 0);
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const cluster = new THREE.Mesh(new THREE.SphereGeometry(0.28 * scale, 6, 5), dateMat);
    cluster.position.set(Math.cos(ang) * 0.42 * scale, -0.35 * scale, Math.sin(ang) * 0.42 * scale);
    crown.add(cluster);
  }
  // 9 arching palm fronds
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2;
    const frondPivot = new THREE.Group();
    frondPivot.rotation.y = ang;
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.65 * scale, 4.4 * scale, 4), frondMat);
    blade.scale.set(1.0, 1.0, 0.14);
    blade.rotation.x = Math.PI * 0.38;
    blade.position.set(0, 0.5 * scale, 1.85 * scale);
    frondPivot.add(blade);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.45 * scale, 2.2 * scale, 4), frondMat);
    tip.scale.set(1.0, 1.0, 0.12);
    tip.rotation.x = Math.PI * 0.62;
    tip.position.set(0, -0.45 * scale, 4.25 * scale);
    frondPivot.add(tip);
    crown.add(frondPivot);
  }
  g.add(crown);
  return g;
}

function buildQuadruped(
  kind: AnimalKind,
  leopardTex: THREE.CanvasTexture,
  isLioness = false,
): { group: THREE.Group; legs: THREE.Object3D[]; tail?: THREE.Object3D; head?: THREE.Object3D } {
  const g = new THREE.Group();
  const legs: THREE.Object3D[] = [];
  let head: THREE.Object3D | undefined;
  let tail: THREE.Object3D | undefined;

  if (kind === 'camel') {
    const fur = new THREE.MeshStandardMaterial({ color: 0xc29b6b, roughness: 0.92 });
    const darkFur = new THREE.MeshStandardMaterial({ color: 0x7b5b38, roughness: 0.95 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.56, 1.15, 6, 10), fur);
    body.rotation.x = Math.PI / 2;
    body.position.y = 1.68;
    body.castShadow = true;
    g.add(body);
    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.48, 8, 7), fur);
    hump.scale.set(0.85, 1.12, 1.05);
    hump.position.set(0, 2.25, 0.05);
    g.add(hump);
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 1.85, -0.82);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 1.28, 7), fur);
    neck.rotation.x = -0.48;
    neck.position.set(0, 0.48, -0.45);
    neckPivot.add(neck);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.62), fur);
    skull.position.set(0, 0.96, -0.96);
    neckPivot.add(skull);
    g.add(neckPivot);
    head = neckPivot;
    const legCoords = [[-0.36, -0.62], [0.36, -0.62], [-0.36, 0.62], [0.36, 0.62]];
    for (const [lx, lz] of legCoords) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 1.48, lz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, 1.48, 6), fur);
      leg.position.y = -0.74;
      pivot.add(leg);
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.12, 6), darkFur);
      hoof.position.y = -1.42;
      pivot.add(hoof);
      g.add(pivot);
      legs.push(pivot);
    }
    const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.025, 0.65, 5), darkFur);
    tailMesh.position.set(0, 1.4, 1.0);
    tailMesh.rotation.x = 0.28;
    g.add(tailMesh);
    tail = tailMesh;
    return { group: g, legs, tail, head };
  }

  if (kind === 'sheep') {
    const wool = new THREE.MeshStandardMaterial({ color: 0xe6decb, roughness: 0.96 });
    const face = new THREE.MeshStandardMaterial({ color: 0x3b332c, roughness: 0.85 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.45, 5, 8), wool);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.72;
    g.add(body);
    const hd = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.34), face);
    hd.position.set(0, 0.82, -0.5);
    g.add(hd);
    head = hd;
    for (const [lx, lz] of [[-0.18, -0.24], [0.18, -0.24], [-0.18, 0.24], [0.18, 0.24]]) {
      const p = new THREE.Group();
      p.position.set(lx, 0.52, lz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.52, 5), face);
      leg.position.y = -0.26;
      p.add(leg);
      g.add(p);
      legs.push(p);
    }
    return { group: g, legs, head };
  }

  // Canines / Big Cats: dog, wolf, leopard, lion
  const isLion = kind === 'lion';
  const isLeopard = kind === 'leopard';
  const isWolf = kind === 'wolf';
  const scale = isLion ? 1.25 : isLeopard ? 1.12 : isWolf ? 0.96 : 0.88;
  const bodyColor = isLion ? 0xc8964e : isWolf ? 0x5c5e60 : 0xa37846; // dog = GSD tan
  const accentColor = isLion ? 0x6b421c : isWolf ? 0x35373a : 0x261d14;
  const bodyMat = isLeopard
    ? new THREE.MeshStandardMaterial({ map: leopardTex, roughness: 0.84 })
    : new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.88 });
  const darkMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.9 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24 * scale, 0.62 * scale, 6, 8), bodyMat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.62 * scale;
  body.castShadow = true;
  g.add(body);

  // German shepherd dark saddle back or lion mane
  if (kind === 'dog') {
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.36 * scale, 0.14 * scale, 0.48 * scale), darkMat);
    saddle.position.set(0, 0.78 * scale, 0.04 * scale);
    g.add(saddle);
  }
  const hdPivot = new THREE.Group();
  hdPivot.position.set(0, 0.78 * scale, -0.46 * scale);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.26 * scale, 0.24 * scale, 0.34 * scale), bodyMat);
  skull.position.set(0, 0.08 * scale, -0.14 * scale);
  hdPivot.add(skull);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.14 * scale, 0.12 * scale, 0.2 * scale), darkMat);
  snout.position.set(0, 0.02 * scale, -0.34 * scale);
  hdPivot.add(snout);
  // Ears
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055 * scale, 0.14 * scale, 4), darkMat);
    ear.position.set(s * 0.095 * scale, 0.24 * scale, -0.1 * scale);
    hdPivot.add(ear);
  }
  if (isLion && !isLioness) {
    const mane = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 * scale, 1), darkMat);
    mane.scale.set(0.95, 1.05, 0.75);
    mane.position.set(0, 0.04 * scale, 0.02 * scale);
    hdPivot.add(mane);
  }
  g.add(hdPivot);
  head = hdPivot;

  for (const [lx, lz] of [
    [-0.14 * scale, -0.3 * scale],
    [0.14 * scale, -0.3 * scale],
    [-0.14 * scale, 0.3 * scale],
    [0.14 * scale, 0.3 * scale],
  ]) {
    const p = new THREE.Group();
    p.position.set(lx, 0.56 * scale, lz);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.062 * scale, 0.048 * scale, 0.56 * scale, 5), bodyMat);
    leg.position.y = -0.28 * scale;
    p.add(leg);
    g.add(p);
    legs.push(p);
  }
  const tPivot = new THREE.Group();
  tPivot.position.set(0, 0.68 * scale, 0.42 * scale);
  const tMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * scale, 0.02 * scale, 0.56 * scale, 5), darkMat);
  tMesh.rotation.x = Math.PI * 0.36;
  tMesh.position.set(0, 0.1 * scale, 0.24 * scale);
  tPivot.add(tMesh);
  g.add(tPivot);
  tail = tPivot;

  return { group: g, legs, tail, head };
}

function buildSudaneseCitizen(isShepherd: boolean, robeColorHex: number): {
  group: THREE.Group;
  legs: THREE.Object3D[];
  arms: THREE.Object3D[];
} {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.8 });
  const robeMat = new THREE.MeshStandardMaterial({ color: robeColorHex, roughness: 0.92 });
  const turbanMat = new THREE.MeshStandardMaterial({ color: isShepherd ? 0xf5f0e6 : 0xdfd4bf, roughness: 0.9 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x261d14, roughness: 0.85 });

  // Flowing Sudanese jalabiya / thawb
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.31, 1.18, 9), robeMat);
  torso.position.y = 0.88;
  torso.castShadow = true;
  g.add(torso);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.22, 5, 8), robeMat);
  chest.position.y = 1.32;
  g.add(chest);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 9, 8), skinMat);
  head.position.y = 1.66;
  g.add(head);
  // Traditional white imma/turban for shepherd or cap for citizens
  const turban = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.068, 6, 12),
    turbanMat,
  );
  turban.rotation.x = Math.PI / 2;
  turban.position.y = 1.74;
  g.add(turban);
  const crownCap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), turbanMat);
  crownCap.scale.set(1, 0.55, 1);
  crownCap.position.y = 1.75;
  g.add(crownCap);

  const legs: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group();
    p.position.set(s * 0.12, 0.44, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.38, 6), robeMat);
    leg.position.y = -0.19;
    p.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.22), shoeMat);
    foot.position.set(0, -0.4, -0.04);
    p.add(foot);
    g.add(p);
    legs.push(p);
  }

  const arms: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group();
    p.position.set(s * 0.26, 1.4, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.52, 6), robeMat);
    arm.position.y = -0.26;
    p.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), skinMat);
    hand.position.y = -0.54;
    p.add(hand);
    if (isShepherd && s === 1) {
      // Long wooden shepherd staff
      const staff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.028, 1.78, 6),
        new THREE.MeshStandardMaterial({ color: 0x6b4726, roughness: 0.92 }),
      );
      staff.position.set(0.04, -0.42, -0.14);
      staff.rotation.x = 0.08;
      p.add(staff);
    }
    g.add(p);
    arms.push(p);
  }

  return { group: g, legs, arms };
}

let cachedDustyBodyTex: THREE.CanvasTexture | null = null;
let cachedTrafficShadowTex: THREE.CanvasTexture | null = null;
let cachedPlateTex: THREE.CanvasTexture | null = null;

function getDustyCarPaintTexture(): THREE.CanvasTexture {
  if (cachedDustyBodyTex) return cachedDustyBodyTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ece8df';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle lower-body desert dust gradient & sun-faded horizontal streaks
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(255,250,240,0.18)');
  g.addColorStop(0.55, 'rgba(186,158,118,0.14)');
  g.addColorStop(1, 'rgba(148,118,82,0.48)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const r = 1 + (i % 4);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(140,110,74,0.14)' : 'rgba(220,205,180,0.12)';
    ctx.fillRect(x, y, r * 2, r);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedDustyBodyTex = tex;
  return tex;
}

function getTrafficShadowTexture(): THREE.CanvasTexture {
  if (cachedTrafficShadowTex) return cachedTrafficShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  grad.addColorStop(0, 'rgba(12,9,6,0.58)');
  grad.addColorStop(0.7, 'rgba(12,9,6,0.28)');
  grad.addColorStop(1, 'rgba(12,9,6,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  cachedTrafficShadowTex = new THREE.CanvasTexture(c);
  return cachedTrafficShadowTex;
}

function getSudanPlateTexture(): THREE.CanvasTexture {
  if (cachedPlateTex) return cachedPlateTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f3f1ea';
  ctx.fillRect(0, 0, 128, 48);
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 44);
  ctx.fillStyle = '#1f2937';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('GD 4821', 64, 32);
  cachedPlateTex = new THREE.CanvasTexture(c);
  cachedPlateTex.colorSpace = THREE.SRGBColorSpace;
  return cachedPlateTex;
}

function buildTrafficVehicle(kind: 'sedan' | 'pickup' | 'van' | 'police', colorHex: number): {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  lightbarRed?: THREE.MeshStandardMaterial;
  lightbarBlue?: THREE.MeshStandardMaterial;
} {
  const g = new THREE.Group();
  const dustTex = getDustyCarPaintTexture();
  const baseColor =
    kind === 'police'
      ? 0xf0eee9
      : kind === 'pickup'
        ? 0xcab897
        : kind === 'sedan'
          ? 0xe7e1d5
          : colorHex;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    map: dustTex,
    roughness: 0.62,
    metalness: 0.22,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.84, metalness: 0.18 });
  const mudMat = new THREE.MeshStandardMaterial({ color: 0x5c4c38, roughness: 0.96, metalness: 0.04 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e3142, roughness: 0.16, metalness: 0.78 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xb7bcc2, roughness: 0.34, metalness: 0.78 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x23201c, roughness: 0.96 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xaba393, roughness: 0.56, metalness: 0.55 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3c4, emissiveIntensity: 1.9 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 1.5 });
  const plateMat = new THREE.MeshBasicMaterial({ map: getSudanPlateTexture() });

  const isVan = kind === 'van';
  const isPickup = kind === 'pickup';
  const len = isPickup ? 5.25 : isVan ? 5.2 : 4.65;
  const wid = isVan ? 2.08 : isPickup ? 1.98 : 1.92;
  const bodyLowY = isPickup ? 0.52 : 0.42;
  const baseH = isPickup ? 0.68 : isVan ? 1.48 : 0.62;

  // Grounded contact shadow so vehicle never floats
  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(wid + 1.0, len + 0.9),
    new THREE.MeshBasicMaterial({
      map: getTrafficShadowTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  g.add(sh);

  // Dark underbody chassis frame
  const under = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.84, 0.24, len * 0.86), trimMat);
  under.position.y = bodyLowY - 0.06;
  g.add(under);

  // Sculpted lower body hull + dusty lower rocker trim
  const hull = new THREE.Mesh(new THREE.BoxGeometry(wid, baseH, len), bodyMat);
  hull.position.y = bodyLowY + baseH * 0.5;
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  const dustSkirt = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.02, 0.22, len * 0.96), mudMat);
  dustSkirt.position.y = bodyLowY + 0.11;
  g.add(dustSkirt);

  // Sculpted slightly sloped hood crest on sedan/pickup/police
  if (!isVan) {
    const hood = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.14, 0.12, 1.38), bodyMat);
    hood.position.set(0, bodyLowY + baseH + 0.04, -len * 0.5 + 0.82);
    hood.rotation.x = 0.06;
    g.add(hood);
  }

  // Police navy side stripe + hood badge strip
  if (kind === 'police') {
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x0f2b5b, roughness: 0.48, metalness: 0.22 });
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.04, 0.22, len * 0.96), stripeMat);
    stripe.position.y = bodyLowY + baseH * 0.55;
    g.add(stripe);
  }

  // Cabin greenhouse with angled windshield, pillars, roof rack/AC ribs
  const cabLen = isVan ? len * 0.86 : isPickup ? 1.88 : 2.25;
  const cabH = isVan ? 0.58 : 0.54;
  const cabZ = isPickup ? -0.32 : isVan ? 0.12 : 0.12;
  const cabBaseY = bodyLowY + baseH;

  if (isVan) {
    // Classic Sudanese Hiace/Coaster dusty commuter minibus look
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.02, 0.52, len * 0.72), glassMat);
    sideGlass.position.set(0, cabBaseY - 0.26, 0.15);
    g.add(sideGlass);
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.18, 0.62, 0.12), glassMat);
    frontGlass.position.set(0, cabBaseY - 0.22, -len * 0.5 + 0.06);
    frontGlass.rotation.x = 0.18;
    g.add(frontGlass);
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x7a4230, roughness: 0.75 });
    const busStripe = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.04, 0.16, len * 0.94), stripeMat);
    busStripe.position.set(0, bodyLowY + 0.58, 0);
    g.add(busStripe);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.76, 0.1, len * 0.62), trimMat);
    rack.position.set(0, cabBaseY + 0.09, 0.25);
    g.add(rack);
  } else {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.16, cabH, cabLen), glassMat);
    cab.position.set(0, cabBaseY + cabH * 0.44, cabZ);
    g.add(cab);
    // Body-colored roof + A/B/C pillars so cabin isn't a glass brick
    const roof = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.12, 0.09, cabLen - 0.12), bodyMat);
    roof.position.set(0, cabBaseY + cabH * 0.94, cabZ);
    roof.castShadow = true;
    g.add(roof);
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.22, cabH * 1.05, 0.08), glassMat);
    frontGlass.position.set(0, cabBaseY + cabH * 0.44, cabZ - cabLen * 0.5 - 0.08);
    frontGlass.rotation.x = isPickup ? 0.34 : 0.48;
    g.add(frontGlass);
    for (const s of [-1, 1]) {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, cabH * 1.08, 0.1), bodyMat);
      aPillar.position.set(s * (wid * 0.44), cabBaseY + cabH * 0.44, cabZ - cabLen * 0.5 - 0.06);
      aPillar.rotation.x = isPickup ? 0.34 : 0.48;
      g.add(aPillar);
      const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, cabH, 0.12), bodyMat);
      bPillar.position.set(s * (wid * 0.45), cabBaseY + cabH * 0.44, cabZ);
      g.add(bPillar);
      // Side mirrors
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.1), trimMat);
      mirror.position.set(s * (wid * 0.5 + 0.08), cabBaseY + 0.16, cabZ - cabLen * 0.38);
      g.add(mirror);
    }
    // Twin windshield wipers
    for (const wx of [-0.36, 0.28]) {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.025), trimMat);
      wiper.position.set(wx, cabBaseY + 0.08, cabZ - cabLen * 0.5 - 0.22);
      wiper.rotation.z = 0.08;
      g.add(wiper);
    }
  }

  // Pickup-specific open bed liner, roll-bar/headache rack, spare tire & snorkel
  if (isPickup) {
    const bedLiner = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.22, 0.12, 2.15), trimMat);
    bedLiner.position.set(0, cabBaseY + 0.03, 1.48);
    g.add(bedLiner);
    for (const s of [-1, 1]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 2.2), bodyMat);
      sideRail.position.set(s * (wid * 0.5 - 0.08), cabBaseY + 0.14, 1.48);
      g.add(sideRail);
      // Side running step
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 1.6), trimMat);
      step.position.set(s * (wid * 0.5 + 0.04), 0.34, -0.2);
      g.add(step);
    }
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.1, 0.36, 0.1), bodyMat);
    tailgate.position.set(0, cabBaseY + 0.14, 2.52);
    g.add(tailgate);
    // Headache rack behind cab
    const hRack = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.24, 0.5, 0.07), trimMat);
    hRack.position.set(0, cabBaseY + 0.34, 0.64);
    g.add(hRack);
    // Right-side desert snorkel
    const snorkel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.72, 6), trimMat);
    snorkel.position.set(wid * 0.5 + 0.03, cabBaseY + 0.22, -1.06);
    g.add(snorkel);
  }

  // Front slatted grille + heavy bumper / bullbar (pickup/police) + Sudanese license plates
  const grille = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.56, 0.26, 0.08), trimMat);
  grille.position.set(0, bodyLowY + baseH * 0.48, -len * 0.5 - 0.01);
  g.add(grille);
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.09), chromeMat);
  badge.position.set(0, bodyLowY + baseH * 0.48, -len * 0.5 - 0.02);
  g.add(badge);

  const fBump = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.08, 0.22, 0.22), trimMat);
  fBump.position.set(0, bodyLowY + 0.06, -len * 0.5 - 0.05);
  g.add(fBump);
  const rBump = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.08, 0.22, 0.22), trimMat);
  rBump.position.set(0, bodyLowY + 0.06, len * 0.5 + 0.05);
  g.add(rBump);

  if (isPickup || kind === 'police') {
    const bull = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.76, 0.32, 0.14), trimMat);
    bull.position.set(0, bodyLowY + 0.26, -len * 0.5 - 0.18);
    g.add(bull);
  }

  const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.14), plateMat);
  fPlate.position.set(0, bodyLowY + 0.06, -len * 0.5 - 0.17);
  fPlate.rotation.y = Math.PI;
  g.add(fPlate);
  const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.14), plateMat);
  rPlate.position.set(0, bodyLowY + 0.06, len * 0.5 + 0.17);
  g.add(rPlate);

  // Headlights & Taillights
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), headMat);
    hl.position.set(s * (wid * 0.36), bodyLowY + baseH * 0.48, -len * 0.5 - 0.02);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), tailMat);
    tl.position.set(s * (wid * 0.36), bodyLowY + baseH * 0.52, len * 0.5 + 0.02);
    g.add(tl);
  }

  let lightbarRed: THREE.MeshStandardMaterial | undefined;
  let lightbarBlue: THREE.MeshStandardMaterial | undefined;
  if (kind === 'police') {
    lightbarRed = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 3.0 });
    lightbarBlue = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 3.0 });
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 0.24), trimMat);
    barBase.position.set(0, cabBaseY + cabH + 0.06, cabZ);
    g.add(barBase);
    const rLamp = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.2), lightbarRed);
    rLamp.position.set(-0.29, cabBaseY + cabH + 0.14, cabZ);
    g.add(rLamp);
    const bLamp = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.2), lightbarBlue);
    bLamp.position.set(0.29, cabBaseY + cabH + 0.14, cabZ);
    g.add(bLamp);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 1.45, 5), trimMat);
    antenna.position.set(-wid * 0.4, cabBaseY + 0.65, len * 0.38);
    g.add(antenna);
  }

  const wheels: THREE.Object3D[] = [];
  const wheelR = isPickup ? 0.44 : isVan ? 0.4 : 0.37;
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.29, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.56, wheelR * 0.56, 0.31, 8);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.22, wheelR * 0.22, 0.33, 6);
  hubGeo.rotateZ(Math.PI / 2);
  const wzOff = len * 0.32;
  for (const [wx, wz] of [[-wid * 0.49, -wzOff], [wid * 0.49, -wzOff], [-wid * 0.49, wzOff], [wid * 0.49, wzOff]]) {
    const wPivot = new THREE.Group();
    wPivot.position.set(wx, wheelR, wz);
    wPivot.add(new THREE.Mesh(wheelGeo, tireMat));
    wPivot.add(new THREE.Mesh(rimGeo, rimMat));
    wPivot.add(new THREE.Mesh(hubGeo, trimMat));
    g.add(wPivot);
    wheels.push(wPivot);
    // Fender arch flare & dusty mud flap
    const flare = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, wheelR * 2.05), trimMat);
    flare.position.set(wx, bodyLowY + 0.06, wz);
    g.add(flare);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.04), mudMat);
    flap.position.set(wx, wheelR * 0.58, wz + wheelR + 0.06);
    g.add(flap);
  }

  return { group: g, wheels, lightbarRed, lightbarBlue };
}

function buildCheckpointTechnical(): THREE.Group {
  const g = new THREE.Group();
  const oliveMat = new THREE.MeshStandardMaterial({ color: 0x5c6148, roughness: 0.68, metalness: 0.28 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2420, roughness: 0.82, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1b2935, roughness: 0.16, metalness: 0.78 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.94 });

  // Lower chassis + hood + pickup bed
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.68, 5.15), oliveMat);
  chassis.position.y = 0.88;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  g.add(chassis);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.68, 1.72), oliveMat);
  cab.position.set(0, 1.54, -0.45);
  cab.castShadow = true;
  g.add(cab);
  const wind = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.52, 0.14), glassMat);
  wind.position.set(0, 1.54, -1.28);
  wind.rotation.x = 0.18;
  g.add(wind);
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.12, 2.2), darkMat);
  bedFloor.position.set(0, 1.24, 1.42);
  g.add(bedFloor);
  // Tripod-mounted heavy machine gun in pickup bed
  const tripod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 0.95, 6), darkMat);
  tripod.position.set(0, 1.72, 1.25);
  g.add(tripod);
  const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.9), darkMat);
  gunBody.position.set(0, 2.22, 1.08);
  g.add(gunBody);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.05, 6), darkMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 2.22, 0.35);
  g.add(barrel);
  // Bullbar + 4 grounded wheels
  const bull = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.42, 0.16), darkMat);
  bull.position.set(0, 0.85, -2.62);
  g.add(bull);
  const wGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.32, 12);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.96, -1.55], [0.96, -1.55], [-0.96, 1.6], [0.96, 1.6]]) {
    const w = new THREE.Mesh(wGeo, tireMat);
    w.position.set(wx, 0.46, wz);
    g.add(w);
  }
  return g;
}

function buildCheckpointApc(): THREE.Group {
  const g = new THREE.Group();
  const camoMat = new THREE.MeshStandardMaterial({ color: 0x6b6c4d, roughness: 0.72, metalness: 0.26 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x202521, roughness: 0.82, metalness: 0.42 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.95 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.58, 1.35, 5.8), camoMat);
  hull.position.y = 1.32;
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.92, 1.35), camoMat);
  nose.position.set(0, 1.15, -2.85);
  nose.rotation.x = 0.28;
  g.add(nose);
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.88, 0.62, 8), camoMat);
  turret.position.set(0, 2.28, -0.35);
  g.add(turret);
  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.9, 6), darkMat);
  gun.rotation.x = Math.PI / 2;
  gun.position.set(0, 2.34, -1.65);
  g.add(gun);
  const wGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.4, 12);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-1.32, -1.75], [1.32, -1.75], [-1.32, 1.75], [1.32, 1.75]]) {
    const w = new THREE.Mesh(wGeo, tireMat);
    w.position.set(wx, 0.58, wz);
    g.add(w);
  }
  return g;
}

export function buildWorldLifeSystem(texPack: ProceduralTexturePack): WorldLifeSystem {
  const group = new THREE.Group();
  const animals: AnimalEntity[] = [];
  const citizens: CitizenEntity[] = [];
  const traffic: TrafficEntity[] = [];
  const guards: CheckpointGuardEntity[] = [];
  const colliders: VehicleColliderBox[] = [];
  const flagMats: THREE.ShaderMaterial[] = [];

  const sudanFlagTex = createSudanFlagTexture();
  const leopardTex = createLeopardTexture();
  const checkpointSignTex = createCheckpointSignTexture('ارتكاز الجيش', 'تفتيش');
  const chevronTex = createChevronBarrierTexture();

  // 1. Stratified Rocky Jebel Mountain ("جبل القضارف") behind Oasis & Checkpoint
  const jebelRockMat = new THREE.MeshStandardMaterial({
    color: 0xb08057,
    map: texPack.sandMap,
    bumpMap: texPack.sandBump,
    bumpScale: 0.45,
    roughness: 0.94,
  });
  const jebelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x8a5f3e,
    roughness: 0.96,
  });
  const jPos = WORLD_LIFE_LANDMARKS.jebel;
  const jBaseY = getGroundHeight(jPos.x, jPos.z) - 2.0;
  const jebelGroup = new THREE.Group();
  jebelGroup.position.set(jPos.x, jBaseY, jPos.z);
  const strataDefs = [
    { rx: 118, ry: 22, rz: 74, ox: 0, oy: 11, oz: 0, m: jebelDarkMat },
    { rx: 94, ry: 20, rz: 58, ox: -8, oy: 27, oz: -4, m: jebelRockMat },
    { rx: 68, ry: 18, rz: 44, ox: 10, oy: 42, oz: -6, m: jebelDarkMat },
    { rx: 46, ry: 14, rz: 30, ox: -4, oy: 54, oz: 2, m: jebelRockMat },
    { rx: 64, ry: 28, rz: 42, ox: -82, oy: 14, oz: 24, m: jebelRockMat },
    { rx: 58, ry: 24, rz: 38, ox: 78, oy: 12, oz: 18, m: jebelDarkMat },
  ];
  for (const s of strataDefs) {
    const gCyl = new THREE.CylinderGeometry(s.rx * 0.78, s.rx, s.ry, 11);
    gCyl.scale(1, 1, s.rz / s.rx);
    const m = new THREE.Mesh(gCyl, s.m);
    m.position.set(s.ox, s.oy, s.oz);
    m.receiveShadow = true;
    jebelGroup.add(m);
  }
  // Rugged sandstone boulder skirts around base of Jebel
  for (let b = 0; b < 14; b++) {
    const ba = (b / 14) * Math.PI * 2;
    const br = 82 + (b % 3) * 18;
    const bx = Math.cos(ba) * br * 1.2;
    const bz = Math.sin(ba) * br * 0.72;
    const bGeo = new THREE.DodecahedronGeometry(9 + (b % 4) * 3.5, 0);
    bGeo.scale(1.35, 0.7 + (b % 2) * 0.25, 1.0);
    const bMesh = new THREE.Mesh(bGeo, b % 2 === 0 ? jebelRockMat : jebelDarkMat);
    bMesh.position.set(bx, 3.5, bz);
    bMesh.rotation.set(b * 0.3, b * 1.1, 0);
    jebelGroup.add(bMesh);
  }
  group.add(jebelGroup);
  colliders.push({
    minX: jPos.x - 86,
    maxX: jPos.x + 86,
    minZ: jPos.z - 54,
    maxZ: jPos.z + 54,
    height: 45,
    kind: 'rock',
  });

  // 2. Reflective Oasis Basin ("واحة النخيل") + Date Palms Ring
  const oPos = WORLD_LIFE_LANDMARKS.oasis;
  const oGroundY = getGroundHeight(oPos.x, oPos.z);
  const oasisWaterMat = createOasisWaterShader();
  const waterGeo = new THREE.CircleGeometry(oPos.radius, 40);
  waterGeo.rotateX(-Math.PI / 2);
  const oasisWater = new THREE.Mesh(waterGeo, oasisWaterMat);
  oasisWater.position.set(oPos.x, oGroundY + 0.28, oPos.z);
  group.add(oasisWater);

  // Mud/damp grassy shore ring around oasis
  const shoreMat = new THREE.MeshStandardMaterial({ color: 0x627c3d, roughness: 0.92 });
  const shoreGeo = new THREE.RingGeometry(oPos.radius * 0.88, oPos.radius * 1.24, 36);
  shoreGeo.rotateX(-Math.PI / 2);
  const shore = new THREE.Mesh(shoreGeo, shoreMat);
  shore.position.set(oPos.x, oGroundY + 0.16, oPos.z);
  shore.receiveShadow = true;
  group.add(shore);

  // Ring of lush date palms around oasis shore
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + (i % 2) * 0.15;
    const rad = oPos.radius + 4 + (i % 3) * 5.5;
    const px = oPos.x + Math.cos(ang) * rad;
    const pz = oPos.z + Math.sin(ang) * rad;
    const palm = buildDatePalm(0.85 + (i % 4) * 0.14);
    palm.position.set(px, getGroundHeight(px, pz) - 0.15, pz);
    palm.rotation.y = ang * 1.7;
    group.add(palm);
    colliders.push({
      minX: px - 0.55,
      maxX: px + 0.55,
      minZ: pz - 0.55,
      maxZ: pz + 0.55,
      height: 8,
      kind: 'tree',
    });
  }

  // Shoreline reeds / cattails around oasis rim (InstancedMesh — 1 draw call!)
  const REED_COUNT = 96;
  const reedGeo = new THREE.CylinderGeometry(0.035, 0.065, 2.2, 4);
  const reedMat = new THREE.MeshStandardMaterial({ color: 0x4f6d31, roughness: 0.92 });
  const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, REED_COUNT);
  const reedMat4 = new THREE.Matrix4();
  const reedQ = new THREE.Quaternion();
  const reedS = new THREE.Vector3();
  const reedP = new THREE.Vector3();
  for (let i = 0; i < REED_COUNT; i++) {
    const a = (i / REED_COUNT) * Math.PI * 2 + ((i * 7) % 5) * 0.06;
    const r = oPos.radius - 1.5 + (i % 4) * 2.2;
    const rx = oPos.x + Math.cos(a) * r;
    const rz = oPos.z + Math.sin(a) * r;
    const ry = getGroundHeight(rx, rz);
    const sc = 0.72 + (i % 5) * 0.16;
    reedQ.setFromEuler(new THREE.Euler((i % 3 - 1) * 0.08, a, ((i + 1) % 3 - 1) * 0.08));
    reedP.set(rx, ry + 0.8 * sc, rz);
    reedS.set(sc, sc, sc);
    reedMat4.compose(reedP, reedQ, reedS);
    reedInst.setMatrixAt(i, reedMat4);
  }
  reedInst.instanceMatrix.needsUpdate = true;
  reedInst.computeBoundingSphere();
  group.add(reedInst);

  // Soaring desert birds circling lazily above Jebel mountain
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x292018, side: THREE.DoubleSide });
  const birdPivots: Array<{ g: THREE.Group; phase: number; rad: number; h: number }> = [];
  for (let b = 0; b < 5; b++) {
    const bg = new THREE.Group();
    const lw = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.32), birdMat);
    lw.position.x = -0.7;
    lw.rotation.set(Math.PI / 2, 0.25, 0.22);
    const rw = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.32), birdMat);
    rw.position.x = 0.7;
    rw.rotation.set(Math.PI / 2, -0.25, -0.22);
    bg.add(lw, rw);
    group.add(bg);
    birdPivots.push({ g: bg, phase: b * 1.35, rad: 48 + b * 14, h: 68 + b * 7 });
  }

  // 3. Bedouin Camp ("خيمة البدو"): weathered woven PBR fabric tent, awning, guy ropes & stakes, patterned rug, grounded shadow
  const bPos = WORLD_LIFE_LANDMARKS.bedouinCamp;
  const bY = getGroundHeight(bPos.x, bPos.z);
  const tentGroup = new THREE.Group();
  tentGroup.position.set(bPos.x, bY, bPos.z);
  tentGroup.rotation.y = -0.75;
  const tentTex = createBedouinTentTexture();
  const tentFabric = new THREE.MeshStandardMaterial({
    map: tentTex.map,
    bumpMap: tentTex.bumpMap,
    bumpScale: 0.06,
    roughness: 0.94,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3e24, roughness: 0.92 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x9b8259, roughness: 0.95 });
  // Grounded contact shadow beneath tent canopy & rug
  const tentShadowCanvas = document.createElement('canvas');
  tentShadowCanvas.width = 128;
  tentShadowCanvas.height = 128;
  const tsCtx = tentShadowCanvas.getContext('2d')!;
  const tsGrad = tsCtx.createRadialGradient(64, 64, 10, 64, 64, 60);
  tsGrad.addColorStop(0, 'rgba(20,14,8,0.58)');
  tsGrad.addColorStop(1, 'rgba(20,14,8,0)');
  tsCtx.fillStyle = tsGrad;
  tsCtx.fillRect(0, 0, 128, 128);
  const tentShadowTex = new THREE.CanvasTexture(tentShadowCanvas);
  const tentShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(16.0, 12.2),
    new THREE.MeshBasicMaterial({ map: tentShadowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  tentShadow.rotation.x = -Math.PI / 2;
  tentShadow.position.set(0, 0.025, 0.4);
  // Wrap procedural tent canopy/walls/poles/ropes/stakes so real hut_with_thatched_pointed_roof.glb huts replace it seamlessly
  const legacyBedouinTent = new THREE.Group();
  legacyBedouinTent.name = 'legacyBedouinTent';
  tentGroup.add(legacyBedouinTent);
  legacyBedouinTent.add(tentShadow);

  // Peaked woven fabric canopy + sloped front awning extension
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(8.2, 3.3, 4), tentFabric);
  canopy.rotation.y = Math.PI / 4;
  canopy.scale.set(1.36, 1.0, 1.02);
  canopy.position.y = 3.25;
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  legacyBedouinTent.add(canopy);

  const awning = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 3.4), tentFabric);
  awning.rotation.x = -Math.PI / 2 + 0.19;
  awning.position.set(0, 2.24, 4.9);
  awning.castShadow = true;
  legacyBedouinTent.add(awning);

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 2.25), tentFabric);
  backWall.position.set(0, 1.12, -3.7);
  backWall.receiveShadow = true;
  legacyBedouinTent.add(backWall);

  for (const sx of [-5.55, 5.55]) {
    const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.25), tentFabric);
    sideWall.rotation.y = Math.PI / 2;
    sideWall.position.set(sx, 1.12, 0.1);
    sideWall.receiveShadow = true;
    legacyBedouinTent.add(sideWall);
  }
  for (const [px, pz, h] of [
    [-5.2, -3.55, 2.4], [5.2, -3.55, 2.4],
    [-5.2, 3.6, 2.45], [5.2, 3.6, 2.45],
    [-5.2, 6.4, 2.05], [5.2, 6.4, 2.05],
    [0, 0, 4.75],
  ]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, h, 7), woodMat);
    pole.position.set(px, h * 0.5, pz);
    pole.castShadow = true;
    legacyBedouinTent.add(pole);
  }
  // Angled guy ropes staked firmly into desert sand
  const ropeAnchors: Array<[number, number, number, number, number]> = [
    [-5.2, 2.25, -3.55, -8.2, -5.6],
    [5.2, 2.25, -3.55, 8.2, -5.6],
    [-5.2, 2.25, 3.6, -8.4, 4.6],
    [5.2, 2.25, 3.6, 8.4, 4.6],
    [-5.2, 1.98, 6.4, -7.8, 8.2],
    [5.2, 1.98, 6.4, 7.8, 8.2],
  ];
  for (const [ax, ay, az, gx, gz] of ropeAnchors) {
    const dx = gx - ax;
    const dy = 0.08 - ay;
    const dz = gz - az;
    const len = Math.hypot(dx, dy, dz);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 4), ropeMat);
    rope.position.set((ax + gx) * 0.5, (ay + 0.08) * 0.5, (az + gz) * 0.5);
    rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
    legacyBedouinTent.add(rope);
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.45, 5), woodMat);
    stake.position.set(gx, 0.18, gz);
    stake.rotation.z = gx < 0 ? 0.3 : -0.3;
    legacyBedouinTent.add(stake);
  }
  // Woven traditional patterned Bedouin carpet rug
  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(6.6, 0.06, 4.2),
    new THREE.MeshStandardMaterial({ map: createBedouinRugTexture(), roughness: 0.96 }),
  );
  rug.position.set(0, 0.04, 1.6);
  rug.receiveShadow = true;
  tentGroup.add(rug);
  // Stone campfire ring + crossed logs + layered flickering flame cones
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6b6054, roughness: 0.96 });
  for (let s = 0; s < 8; s++) {
    const sa = (s / 8) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), stoneMat);
    stone.position.set(Math.cos(sa) * 0.72, 0.14, 6.2 + Math.sin(sa) * 0.72);
    tentGroup.add(stone);
  }
  for (let l = 0; l < 3; l++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.1, 5), woodMat);
    log.rotation.set(Math.PI / 2, l * 1.04, 0.15);
    log.position.set(0, 0.16, 6.2);
    tentGroup.add(log);
  }
  const fireEmber = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 0.92, 6),
    new THREE.MeshBasicMaterial({ color: 0xff8c1a }),
  );
  fireEmber.position.set(0, 0.56, 6.2);
  tentGroup.add(fireEmber);
  const fireCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.58, 5),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  );
  fireCore.position.set(0, 0.44, 6.2);
  tentGroup.add(fireCore);
  group.add(tentGroup);

  // Bedouin Shepherd + Guard Dog + Camels + Sheep — ALL STRICTLY ON DRY SHORELINE (dist > radius 52m!)
  const shepherd = buildSudaneseCitizen(true, 0xf2ede2);
  const sx = oPos.x - 18;
  const sz = oPos.z + oPos.radius + 9; // ~63.6m from oasis center (dry sand!)
  shepherd.group.position.set(sx, getGroundHeight(sx, sz), sz);
  group.add(shepherd.group);
  citizens.push({
    id: 'bedouin-shepherd',
    group: shepherd.group,
    legs: shepherd.legs,
    arms: shepherd.arms,
    x: sx,
    y: getGroundHeight(sx, sz),
    z: sz,
    yaw: 0.4,
    homeX: sx,
    homeZ: sz,
    dir: 1,
    isShepherd: true,
    speed: 1.35,
    fleeTimer: 0,
    speechCooldown: 2,
    animPhase: 0,
  });

  // Guard Dog following Shepherd & barking (dry sand right beside shepherd)
  const dogModel = buildQuadruped('dog', leopardTex);
  const dx0 = sx + 3.4;
  const dz0 = sz + 1.4;
  dogModel.group.position.set(dx0, getGroundHeight(dx0, dz0), dz0);
  group.add(dogModel.group);
  animals.push({
    id: 'oasis-dog',
    kind: 'dog',
    group: dogModel.group,
    legs: dogModel.legs,
    tail: dogModel.tail,
    head: dogModel.head,
    x: dx0,
    y: getGroundHeight(dx0, dz0),
    z: dz0,
    yaw: 0.2,
    homeX: sx,
    homeZ: sz,
    patrolRadius: 16,
    targetX: dx0 + 2,
    targetZ: dz0 + 2,
    speed: 3.4,
    isPredator: false,
    hp: 60,
    alive: true,
    state: 'follow',
    attackCooldown: 0,
    soundTimer: 2.5,
    animPhase: 0,
    damage: 0,
  });

  // Camels on dry sandy shoreline ring (all dist >= 55m from oasis center!)
  const camelOffsets = [
    [-46, 36], [-34, 48], [46, 38], [56, 16], [18, 56], [-56, 14],
  ];
  camelOffsets.forEach(([ox, oz], idx) => {
    const cx = oPos.x + ox;
    const cz = oPos.z + oz;
    const cm = buildQuadruped('camel', leopardTex);
    cm.group.position.set(cx, getGroundHeight(cx, cz), cz);
    group.add(cm.group);
    animals.push({
      id: `camel-${idx}`,
      kind: 'camel',
      group: cm.group,
      legs: cm.legs,
      tail: cm.tail,
      head: cm.head,
      x: cx,
      y: getGroundHeight(cx, cz),
      z: cz,
      yaw: Math.atan2(-ox, -oz),
      homeX: cx,
      homeZ: cz,
      patrolRadius: 14,
      targetX: cx + 6,
      targetZ: cz - 4,
      speed: 1.5,
      isPredator: false,
      hp: 120,
      alive: true,
      state: 'patrol',
      attackCooldown: 0,
      soundTimer: 4 + idx * 1.8,
      animPhase: idx * 0.9,
      damage: 0,
    });
  });

  // Sheep herd beside shepherd on dry sand
  for (let i = 0; i < 6; i++) {
    const shx = sx - 12 + (i % 3) * 4.2;
    const shz = sz + 1.5 + Math.floor(i / 3) * 4.0;
    const sm = buildQuadruped('sheep', leopardTex);
    sm.group.position.set(shx, getGroundHeight(shx, shz), shz);
    group.add(sm.group);
    animals.push({
      id: `sheep-${i}`,
      kind: 'sheep',
      group: sm.group,
      legs: sm.legs,
      head: sm.head,
      x: shx,
      y: getGroundHeight(shx, shz),
      z: shz,
      yaw: i * 0.7,
      homeX: shx,
      homeZ: shz,
      patrolRadius: 10,
      targetX: shx + 3,
      targetZ: shz - 2,
      speed: 1.3,
      isPredator: false,
      hp: 40,
      alive: true,
      state: 'patrol',
      attackCooldown: 0,
      soundTimer: 3.5 + i * 2.1,
      animPhase: i * 1.2,
      damage: 0,
    });
  }

  // 4. Wild Acacia/Talh Forest ("غابة الطلح") + Predators (Wolves, Leopards, Lions)
  const fPos = WORLD_LIFE_LANDMARKS.wildForest;
  const TREE_COUNT = 210; // Dense inner clearing + outer savanna ring (InstancedMesh)
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c422a, roughness: 0.96 });
  const trunkInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.24, 0.48, 5.2, 6),
    barkMat,
    TREE_COUNT,
  );
  const branchInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.11, 0.22, 3.8, 5),
    barkMat,
    TREE_COUNT * 2,
  );
  // Natural layered wide umbrella Acacia foliage crowns
  const canopyGeo = new THREE.IcosahedronGeometry(3.9, 1);
  canopyGeo.scale(1.85, 0.34, 1.55);
  const canopyInst = new THREE.InstancedMesh(
    canopyGeo,
    new THREE.MeshStandardMaterial({
      color: 0x5f7b3b,
      roughness: 0.9,
    }),
    TREE_COUNT,
  );
  const subCanopyGeo = new THREE.IcosahedronGeometry(2.8, 1);
  subCanopyGeo.scale(1.75, 0.32, 1.45);
  const subCanopyInst = new THREE.InstancedMesh(
    subCanopyGeo,
    new THREE.MeshStandardMaterial({
      color: 0x4b632d,
      roughness: 0.92,
    }),
    TREE_COUNT,
  );
  const tmpMat = new THREE.Matrix4();
  const tmpCol = new THREE.Color();
  const tmpQ = new THREE.Quaternion();
  const tmpS = new THREE.Vector3();
  const tmpP = new THREE.Vector3();
  let fSeed = 4099;
  const fRng = () => ((fSeed = (fSeed * 16807) % 2147483647) - 1) / 2147483646;

  for (let i = 0; i < TREE_COUNT; i++) {
    const isInner = i < 125;
    const ang = fRng() * Math.PI * 2;
    let rad = isInner ? 18 + Math.sqrt(fRng()) * 88 : 102 + fRng() * (fPos.radius - 102);
    let tx = fPos.x + Math.cos(ang) * rad;
    let tz = fPos.z + Math.sin(ang) * rad;
    // Keep narrow central sunlit wildlife trail clear from z=+10 to z=+54 (south approach)
    if (Math.abs(tx - fPos.x) < 11 && tz > fPos.z - 8 && tz < fPos.z + 60) {
      tx += tx >= fPos.x ? 13 : -13;
    }
    const ty = getGroundHeight(tx, tz);
    const sc = isInner ? 1.0 + fRng() * 0.62 : 0.85 + fRng() * 0.55;
    const treeYaw = fRng() * Math.PI * 2;
    tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), treeYaw);
    tmpP.set(tx, ty + 2.5 * sc, tz);
    tmpS.set(sc, sc, sc);
    tmpMat.compose(tmpP, tmpQ, tmpS);
    trunkInst.setMatrixAt(i, tmpMat);
    colliders.push({
      minX: tx - 0.55 * sc,
      maxX: tx + 0.55 * sc,
      minZ: tz - 0.55 * sc,
      maxZ: tz + 0.55 * sc,
      height: 5.5 * sc,
      kind: 'tree',
    });

    // Two angled gnarled forked Acacia limbs
    for (let b = 0; b < 2; b++) {
      const bAng = treeYaw + b * 2.5 + (fRng() - 0.5) * 0.6;
      tmpQ.setFromEuler(new THREE.Euler(0.55, bAng, b === 0 ? 0.52 : -0.52));
      tmpP.set(tx + Math.cos(bAng) * 1.15 * sc, ty + 4.0 * sc, tz + Math.sin(bAng) * 1.15 * sc);
      tmpS.set(sc, sc, sc);
      tmpMat.compose(tmpP, tmpQ, tmpS);
      branchInst.setMatrixAt(i * 2 + b, tmpMat);
    }

    tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), treeYaw);
    tmpP.set(tx, ty + 5.7 * sc, tz);
    tmpS.set(sc * (1.0 + fRng() * 0.35), sc * (0.85 + fRng() * 0.3), sc * (0.95 + fRng() * 0.35));
    tmpMat.compose(tmpP, tmpQ, tmpS);
    canopyInst.setMatrixAt(i, tmpMat);
    tmpCol.setHSL(0.24 + (fRng() - 0.5) * 0.04, 0.34, 0.33 + fRng() * 0.12);
    canopyInst.setColorAt(i, tmpCol);

    tmpP.set(tx + (fRng() - 0.5) * 3.0 * sc, ty + 4.8 * sc, tz + (fRng() - 0.5) * 3.0 * sc);
    tmpS.set(sc * (0.9 + fRng() * 0.35), sc * (0.8 + fRng() * 0.25), sc * (0.9 + fRng() * 0.35));
    tmpMat.compose(tmpP, tmpQ, tmpS);
    subCanopyInst.setMatrixAt(i, tmpMat);
    tmpCol.setHSL(0.22 + (fRng() - 0.5) * 0.04, 0.32, 0.27 + fRng() * 0.1);
    subCanopyInst.setColorAt(i, tmpCol);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  branchInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  subCanopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  if (subCanopyInst.instanceColor) subCanopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  branchInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  subCanopyInst.computeBoundingSphere();
  group.add(trunkInst, branchInst, canopyInst, subCanopyInst);

  // InstancedMesh Desert Rocks & Outcrops (1 draw call for high mobile FPS!)
  const ROCK_COUNT = 120;
  const rockInst = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1.15, 0),
    new THREE.MeshStandardMaterial({
      color: 0x9b7450,
      map: texPack.sandMap,
      bumpMap: texPack.sandBump,
      bumpScale: 0.25,
      roughness: 0.94,
    }),
    ROCK_COUNT,
  );
  for (let i = 0; i < ROCK_COUNT; i++) {
    const rx = -3400 + fRng() * 6800;
    const rz = (fRng() < 0.5 ? -1 : 1) * (34 + fRng() * 880);
    const ry = getGroundHeight(rx, rz);
    const rs = 0.65 + fRng() * 2.1;
    tmpQ.setFromEuler(new THREE.Euler(fRng() * 0.4, fRng() * Math.PI * 2, fRng() * 0.4));
    tmpP.set(rx, ry + rs * 0.35, rz);
    tmpS.set(rs * (1.0 + fRng() * 0.5), rs * 0.65, rs * (0.9 + fRng() * 0.4));
    tmpMat.compose(tmpP, tmpQ, tmpS);
    rockInst.setMatrixAt(i, tmpMat);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // Crossed-blade golden dry savanna grass tufts (NOT cones!) via procedural CanvasTexture
  const grassTexCanvas = document.createElement('canvas');
  grassTexCanvas.width = 128;
  grassTexCanvas.height = 128;
  const gCtx = grassTexCanvas.getContext('2d')!;
  gCtx.clearRect(0, 0, 128, 128);
  for (let b = 0; b < 14; b++) {
    const bx = 14 + (b / 13) * 100;
    const lean = ((b % 5) - 2) * 11;
    const bh = 62 + ((b * 29) % 52);
    gCtx.strokeStyle = b % 3 === 0 ? '#8c7236' : b % 2 === 0 ? '#b89649' : '#d2b462';
    gCtx.lineWidth = 5 + (b % 3) * 1.5;
    gCtx.lineCap = 'round';
    gCtx.beginPath();
    gCtx.moveTo(bx, 128);
    gCtx.quadraticCurveTo(bx + lean * 0.4, 128 - bh * 0.55, bx + lean, 128 - bh);
    gCtx.stroke();
  }
  const grassTuftTex = new THREE.CanvasTexture(grassTexCanvas);
  grassTuftTex.colorSpace = THREE.SRGBColorSpace;
  const grassMat = new THREE.MeshStandardMaterial({
    map: grassTuftTex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.94,
  });
  const GRASS_COUNT = 380;
  const grassGeo = new THREE.PlaneGeometry(1.75, 1.15);
  const grassInstA = new THREE.InstancedMesh(grassGeo, grassMat, GRASS_COUNT);
  const grassInstB = new THREE.InstancedMesh(grassGeo, grassMat, GRASS_COUNT);
  for (let i = 0; i < GRASS_COUNT; i++) {
    const isNear = i < 240;
    const ang = fRng() * Math.PI * 2;
    const rad = isNear ? 3 + Math.sqrt(fRng()) * 58 : 48 + Math.sqrt(fRng()) * 140;
    const gx = fPos.x + Math.cos(ang) * rad;
    const gz = fPos.z + Math.sin(ang) * rad;
    const gy = getGroundHeight(gx, gz);
    const gs = 0.72 + fRng() * 0.75;
    const yaw = fRng() * Math.PI;
    tmpQ.setFromEuler(new THREE.Euler(0, yaw, 0));
    tmpP.set(gx, gy + 0.52 * gs, gz);
    tmpS.set(gs * 1.15, gs, gs);
    tmpMat.compose(tmpP, tmpQ, tmpS);
    grassInstA.setMatrixAt(i, tmpMat);
    tmpQ.setFromEuler(new THREE.Euler(0, yaw + Math.PI * 0.42, 0));
    tmpMat.compose(tmpP, tmpQ, tmpS);
    grassInstB.setMatrixAt(i, tmpMat);
  }
  grassInstA.instanceMatrix.needsUpdate = true;
  grassInstB.instanceMatrix.needsUpdate = true;
  grassInstA.computeBoundingSphere();
  grassInstB.computeBoundingSphere();
  group.add(grassInstA, grassInstB);

  // Subtle shaded forest floor patch so savanna clearing feels mossy/earthy instead of bright flat desert sand
  const floorPatchMat = new THREE.MeshStandardMaterial({ color: 0x7e6b46, roughness: 0.98 });
  const floorPatchGeo = new THREE.CircleGeometry(92, 28);
  floorPatchGeo.rotateX(-Math.PI / 2);
  const floorPatch = new THREE.Mesh(floorPatchGeo, floorPatchMat);
  floorPatch.position.set(fPos.x, getGroundHeight(fPos.x, fPos.z) + 0.08, fPos.z);
  floorPatch.receiveShadow = true;
  group.add(floorPatch);

  // Grounded fallen weathered timber logs + hero sandstone perch boulder for the spotted leopard
  const logMat = new THREE.MeshStandardMaterial({ color: 0x4f3b26, roughness: 0.96 });
  for (const [lx, lz, lyaw, len, rad] of [
    [-11, 20, 0.42, 8.5, 0.36],
    [16, 12, -0.78, 7.2, 0.3],
    [-22, -6, 1.15, 9.0, 0.4],
  ]) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.78, rad, len, 7), logMat);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = lyaw;
    const gx = fPos.x + lx;
    const gz = fPos.z + lz;
    log.position.set(gx, getGroundHeight(gx, gz) + rad * 0.62, gz);
    group.add(log);
  }
  const perchRockGeo = new THREE.DodecahedronGeometry(2.1, 1);
  perchRockGeo.scale(1.45, 0.48, 1.15);
  const perchRock = new THREE.Mesh(perchRockGeo, jebelRockMat);
  const prX = fPos.x - 10.5;
  const prZ = fPos.z + 27.5;
  perchRock.position.set(prX, getGroundHeight(prX, prZ) + 0.42, prZ);
  group.add(perchRock);

  // Soft-fading angled golden god-ray shafts (ZERO hard edges or floating UFO discs!)
  const godRayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0xfde39f) },
      uOpacity: { value: 0.14 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float hFade = smoothstep(0.0, 0.35, vUv.x) * (1.0 - smoothstep(0.65, 1.0, vUv.x));
        float vFade = smoothstep(0.0, 0.3, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
        float alpha = hFade * vFade * uOpacity;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  for (const [bx, bz, w] of [[4, 18, 11], [18, 4, 9], [-12, 8, 8], [2, -10, 10]]) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, 26), godRayMat);
    const gx = fPos.x + bx;
    const gz = fPos.z + bz;
    plane.position.set(gx, getGroundHeight(gx, gz) + 9.5, gz);
    plane.rotation.set(0.18, 0.3, 0.42);
    group.add(plane);
  }

  // Spawn Wild Forest Predators staged right in the sunlit clearing: 3 wolves, 2 spotted leopards, 1 maned lion + 1 lioness
  const predatorSpecs: Array<{ kind: AnimalKind; isLioness?: boolean; ox: number; oz: number; dmg: number; spd: number; hp: number; yOff?: number; yaw?: number }> = [
    { kind: 'wolf', ox: -4.2, oz: 17.5, dmg: 9, spd: 8.4, hp: 70, yaw: 0.25 },
    { kind: 'wolf', ox: -1.6, oz: 16.5, dmg: 9, spd: 8.4, hp: 70, yaw: -0.15 },
    { kind: 'wolf', ox: 26, oz: 55, dmg: 9, spd: 8.4, hp: 70 },
    { kind: 'leopard', ox: -10.5, oz: 27.5, dmg: 14, spd: 9.8, hp: 95, yOff: 1.24, yaw: -1.1 },
    { kind: 'leopard', ox: 58, oz: -20, dmg: 14, spd: 9.8, hp: 95 },
    { kind: 'lion', ox: 4.5, oz: 23.0, dmg: 19, spd: 8.8, hp: 135, yaw: 0.22 },
    { kind: 'lion', isLioness: true, ox: 9.0, oz: 26.2, dmg: 16, spd: 9.4, hp: 110, yaw: 0.38 },
  ];
  predatorSpecs.forEach((p, idx) => {
    const px = fPos.x + p.ox;
    const pz = fPos.z + p.oz;
    const py = getGroundHeight(px, pz) + (p.yOff ?? 0);
    const model = buildQuadruped(p.kind, leopardTex, Boolean(p.isLioness));
    model.group.position.set(px, py, pz);
    model.group.rotation.y = p.yaw ?? idx * 1.1;
    group.add(model.group);
    animals.push({
      id: `pred-${p.kind}-${idx}`,
      kind: p.kind,
      group: model.group,
      legs: model.legs,
      tail: model.tail,
      head: model.head,
      x: px,
      y: py,
      z: pz,
      yaw: p.yaw ?? idx * 1.1,
      homeX: px,
      homeZ: pz,
      patrolRadius: 28,
      targetX: px + 4,
      targetZ: pz + 2,
      speed: p.spd,
      isPredator: true,
      hp: p.hp,
      alive: true,
      state: 'patrol',
      attackCooldown: 0,
      soundTimer: 2 + idx * 1.6,
      animPhase: idx,
      damage: p.dmg,
    });
  });

  // 5. Desert Army Checkpoints ("ارتكاز الجيش / تفتيش") flanking the main highway
  const sandbagMat = new THREE.MeshStandardMaterial({ color: 0xb69c72, roughness: 0.96 });
  const hescoMat = new THREE.MeshStandardMaterial({ color: 0xc2b08d, map: texPack.concreteMap, roughness: 0.94 });
  const chevronMat = new THREE.MeshStandardMaterial({ map: chevronTex, roughness: 0.85 });
  const camoNetMat = new THREE.MeshStandardMaterial({ color: 0x5c6648, roughness: 0.96, side: THREE.DoubleSide });
  const boothMat = new THREE.MeshStandardMaterial({ color: 0x566052, roughness: 0.78 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.5, metalness: 0.45 });

  for (const cp of [WORLD_LIFE_LANDMARKS.checkpointWest, WORLD_LIFE_LANDMARKS.checkpointEast]) {
    const cpGroup = new THREE.Group();
    cpGroup.position.set(cp.x, 0, cp.z);

    // Side HESCO blast barriers, yellow/black chevron jersey barriers, sandbag bunkers, camo netting & barbed wire
    for (const side of [-1, 1]) {
      const sz = side * 20.5;
      const hesco = new THREE.Mesh(new THREE.BoxGeometry(14, 2.3, 2.2), hescoMat);
      hesco.position.set(-6, 1.15, sz);
      hesco.castShadow = true;
      hesco.receiveShadow = true;
      cpGroup.add(hesco);
      colliders.push({
        minX: cp.x - 13,
        maxX: cp.x + 1,
        minZ: cp.z + sz - 1.2,
        maxZ: cp.z + sz + 1.2,
        height: 2.3,
        kind: 'wall',
      });

      // Yellow/black chevron Jersey barrier angling at the road shoulder (central driving lane stays wide clear!)
      const jersey = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.32, 0.78), chevronMat);
      jersey.position.set(7.5, 0.66, side * 13.4);
      jersey.rotation.y = side * 0.22;
      jersey.castShadow = true;
      cpGroup.add(jersey);
      colliders.push({
        minX: cp.x + 7.5 - 3.6,
        maxX: cp.x + 7.5 + 3.6,
        minZ: cp.z + side * 13.4 - 0.65,
        maxZ: cp.z + side * 13.4 + 0.65,
        height: 1.4,
        kind: 'wall',
      });

      // Layered sandbag breastwork sitting cleanly behind the chevron barrier
      for (let r = 0; r < 3; r++) {
        for (let b = 0; b < 6; b++) {
          const bag = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.42, 0.72), sandbagMat);
          bag.position.set(3.2 + b * 1.1 + (r % 2) * 0.38, 0.21 + r * 0.38, side * 15.8);
          cpGroup.add(bag);
        }
      }

      // Overhead camouflage netting canopy on 4 sturdy steel corner poles (with hanging edge valance!)
      const camoNet = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.22, 6.2), camoNetMat);
      camoNet.position.set(-4.5, 4.1, side * 22.8);
      camoNet.rotation.x = side * 0.06;
      cpGroup.add(camoNet);
      const camoSkirt = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.42, 0.14), camoNetMat);
      camoSkirt.position.set(-4.5, 3.88, side * 19.8);
      cpGroup.add(camoSkirt);
      for (const px of [-10.0, 1.0]) {
        for (const pz of [side * 20.0, side * 25.4]) {
          const pPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 4.15, 5), steelMat);
          pPole.position.set(px, 2.08, pz);
          cpGroup.add(pPole);
        }
      }

      // Razor wire coils neatly along HESCO crest
      for (let w = 0; w < 4; w++) {
        const wire = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 5, 10), steelMat);
        wire.position.set(-10.5 + w * 2.8, 2.55, sz);
        wire.rotation.y = Math.PI / 2;
        cpGroup.add(wire);
      }
    }

    // Parked military olive pickup technicals with mounted MG & wheeled APC clearly separated from HESCO walls
    const techLeft = buildCheckpointTechnical();
    techLeft.position.set(-2.5, 0.08, -14.8);
    techLeft.rotation.y = -Math.PI / 2 + 0.14;
    cpGroup.add(techLeft);
    colliders.push({
      minX: cp.x - 2.5 - 2.7,
      maxX: cp.x - 2.5 + 2.7,
      minZ: cp.z - 14.8 - 1.2,
      maxZ: cp.z - 14.8 + 1.2,
      height: 2.2,
      kind: 'wall',
    });
    const apcRight = buildCheckpointApc();
    apcRight.position.set(2.5, 0.08, 16.5);
    apcRight.rotation.y = Math.PI / 2 - 0.18;
    cpGroup.add(apcRight);
    colliders.push({
      minX: cp.x + 2.5 - 3.0,
      maxX: cp.x + 2.5 + 3.0,
      minZ: cp.z + 16.5 - 1.4,
      maxZ: cp.z + 16.5 + 1.4,
      height: 2.4,
      kind: 'wall',
    });

    // Guard booth + crisp Arabic two-line checkpoint sign board ("ارتكاز الجيش / تفتيش")
    const booth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.1, 3.4), boothMat);
    booth.position.set(-4, 1.55, -26.5);
    booth.castShadow = true;
    cpGroup.add(booth);
    colliders.push({
      minX: cp.x - 4 - 1.8,
      maxX: cp.x - 4 + 1.8,
      minZ: cp.z - 26.5 - 1.8,
      maxZ: cp.z - 26.5 + 1.8,
      height: 3.1,
      kind: 'wall',
    });
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 2.8, 0.25),
      new THREE.MeshStandardMaterial({ map: checkpointSignTex, roughness: 0.65 }),
    );
    signBoard.position.set(1.5, 4.8, -18.5);
    signBoard.rotation.y = -Math.PI / 2 + 0.12;
    signBoard.castShadow = true;
    const signPostGeo = new THREE.CylinderGeometry(0.11, 0.13, 3.85, 6);
    const signBaseGeo = new THREE.BoxGeometry(0.52, 0.36, 0.52);
    for (const sx of [-2.55, 2.55]) {
      const sPost = new THREE.Mesh(signPostGeo, steelMat);
      sPost.position.set(sx, -3.0, 0);
      sPost.castShadow = true;
      signBoard.add(sPost);
      const sBase = new THREE.Mesh(signBaseGeo, boothMat);
      sBase.position.set(sx, -4.64, 0);
      signBoard.add(sBase);
      colliders.push({
        minX: cp.x + 1.5 - 0.38,
        maxX: cp.x + 1.5 + 0.38,
        minZ: cp.z - 18.5 + sx - 0.38,
        maxZ: cp.z - 18.5 + sx + 0.38,
        height: 4.5,
        kind: 'pole',
      });
    }
    cpGroup.add(signBoard);

    // Tall flagpole with animated Sudanese national flag
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 12.6, 8), steelMat);
    pole.position.set(4.5, 6.3, -24.0);
    cpGroup.add(pole);
    colliders.push({
      minX: cp.x + 4.5 - 0.45,
      maxX: cp.x + 4.5 + 0.45,
      minZ: cp.z - 24.0 - 0.45,
      maxZ: cp.z - 24.0 + 0.45,
      height: 12.6,
      kind: 'flagpole',
    });
    const flagMat = createWavingFlagMat(sudanFlagTex);
    flagMats.push(flagMat);
    const flagGeo = new THREE.PlaneGeometry(5.0, 2.5, 10, 3);
    flagGeo.translate(2.5, 0, 0);
    const flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.position.set(4.5, 11.3, -24.0);
    cpGroup.add(flagMesh);

    group.add(cpGroup);

    // Armed Sudanese Army Soldiers patrolling the checkpoint
    const guardOffsets: Array<[number, number, number]> = [
      [3.2, -13.0, 0],
      [-8.0, -15.5, 0.4],
      [2.6, 13.5, Math.PI],
    ];
    guardOffsets.forEach(([ox, oz, gyaw]) => {
      const sRig = buildSandSoldierRig(texPack);
      sRig.root.position.set(cp.x + ox, 0.08, cp.z + oz);
      sRig.root.rotation.y = gyaw;
      group.add(sRig.root);
      guards.push({
        rig: sRig,
        x: cp.x + ox,
        y: 0.08,
        z: cp.z + oz,
        yaw: gyaw,
        homeX: cp.x + ox,
        homeZ: cp.z + oz,
        patrolPhase: ox * 0.7,
        speechCooldown: 6,
      });
    });
  }

  // Iconic Gedaref Concrete Grain Silos ("صوامع الغلال") + highway utility power poles along approach
  const siloGroup = new THREE.Group();
  siloGroup.position.set(-2240, 0, -110); // Clearly visible on skyline from West Checkpoint looking east!
  const siloMat = new THREE.MeshStandardMaterial({ color: 0xdad1c1, map: texPack.concreteMap, roughness: 0.9 });
  const siloRoofMat = new THREE.MeshStandardMaterial({ color: 0xa1998a, roughness: 0.92 });
  for (let i = 0; i < 6; i++) {
    const sxOff = (i % 3) * 14 - 14;
    const szOff = Math.floor(i / 3) * 14 - 7;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 44, 14), siloMat);
    cyl.position.set(sxOff, 22, szOff);
    cyl.castShadow = true;
    siloGroup.add(cyl);
  }
  const headhouse = new THREE.Mesh(new THREE.BoxGeometry(12, 58, 12), siloRoofMat);
  headhouse.position.set(28, 29, 0);
  siloGroup.add(headhouse);
  group.add(siloGroup);
  colliders.push({
    minX: -2240 - 22,
    maxX: -2240 + 34,
    minZ: -110 - 16,
    maxZ: -110 + 16,
    height: 58,
    kind: 'building',
  });

  // Highway utility power poles lining the road from West Checkpoint toward Gedaref
  const POLE_COUNT = 26;
  const uPoleInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.14, 0.22, 10.5, 6),
    new THREE.MeshStandardMaterial({ color: 0x6b533b, roughness: 0.94 }),
    POLE_COUNT,
  );
  const uArmInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.24, 0.22, 3.2),
    new THREE.MeshStandardMaterial({ color: 0x523f2c, roughness: 0.94 }),
    POLE_COUNT,
  );
  for (let i = 0; i < POLE_COUNT; i++) {
    const px = -2920 + i * 95;
    const pz = -26;
    tmpQ.identity();
    tmpP.set(px, 5.25, pz);
    tmpS.set(1, 1, 1);
    tmpMat.compose(tmpP, tmpQ, tmpS);
    uPoleInst.setMatrixAt(i, tmpMat);
    tmpP.set(px, 9.8, pz);
    tmpMat.compose(tmpP, tmpQ, tmpS);
    uArmInst.setMatrixAt(i, tmpMat);
    colliders.push({
      minX: px - 0.35,
      maxX: px + 0.35,
      minZ: pz - 0.35,
      maxZ: pz + 0.35,
      height: 10.5,
      kind: 'pole',
    });
  }
  uPoleInst.instanceMatrix.needsUpdate = true;
  uArmInst.instanceMatrix.needsUpdate = true;
  uPoleInst.computeBoundingSphere();
  uArmInst.computeBoundingSphere();
  group.add(uPoleInst, uArmInst);

  // 6. Police Station ("قسم الشرطة") in Central City + architectural facade + flashing beacon
  const pPos = WORLD_LIFE_LANDMARKS.policeStation;
  const psGroup = new THREE.Group();
  psGroup.position.set(pPos.x, 0, pPos.z);
  const psWallMat = new THREE.MeshStandardMaterial({ color: 0xecf1f6, map: texPack.concreteMap, roughness: 0.78 });
  const psStripeMat = new THREE.MeshStandardMaterial({ color: 0x0f2e66, roughness: 0.52 });
  const psGlassMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.18, metalness: 0.72 });
  const psFrameMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.4 });
  const psApron = new THREE.Mesh(
    new THREE.BoxGeometry(30, 0.2, 24),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, map: texPack.concreteMap, roughness: 0.92 }),
  );
  psApron.position.y = 0.1;
  psApron.receiveShadow = true;
  psGroup.add(psApron);

  const psBody = new THREE.Mesh(new THREE.BoxGeometry(22, 8.2, 16), psWallMat);
  psBody.position.y = 4.1;
  psBody.castShadow = true;
  psBody.receiveShadow = true;
  psGroup.add(psBody);
  const psBand = new THREE.Mesh(new THREE.BoxGeometry(22.5, 1.4, 16.5), psStripeMat);
  psBand.position.y = 6.7;
  psGroup.add(psBand);
  // Roof parapet & AC units
  const psParapet = new THREE.Mesh(new THREE.BoxGeometry(22.8, 0.65, 16.8), psWallMat);
  psParapet.position.y = 8.45;
  psGroup.add(psParapet);
  for (const ax of [-6, 6]) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 1.8), psFrameMat);
    ac.position.set(ax, 9.1, -3);
    psGroup.add(ac);
  }
  // Front entrance porch canopy + dark glazed double doors (facing +Z city avenue)
  const porch = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.4, 3.2), psStripeMat);
  porch.position.set(0, 3.85, 9.5);
  psGroup.add(porch);
  for (const cx of [-2.9, 2.9]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.8, 8), psWallMat);
    col.position.set(cx, 1.9, 10.6);
    psGroup.add(col);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.1, 0.25), psGlassMat);
  door.position.set(0, 1.65, 8.05);
  psGroup.add(door);
  // Windows across front, back, and sides
  for (const sideZ of [-8.06, 8.06]) {
    for (const wx of [-7.2, -4.0, 4.0, 7.2]) {
      for (const wy of [2.5, 5.1]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.45, 0.2), psGlassMat);
        win.position.set(wx, wy, sideZ);
        psGroup.add(win);
      }
    }
  }
  for (const sideX of [-11.06, 11.06]) {
    for (const wz of [-4.2, 0, 4.2]) {
      for (const wy of [2.5, 5.1]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.45, 1.9), psGlassMat);
        win.position.set(sideX, wy, wz);
        psGroup.add(win);
      }
    }
  }
  // Double-sided rooftop "قسم الشرطة" sign
  const psSignTex = createCheckpointSignTexture('قسم الشرطة');
  const psSignMat = new THREE.MeshStandardMaterial({ map: psSignTex, roughness: 0.5 });
  const psSignFront = new THREE.Mesh(new THREE.BoxGeometry(9.8, 2.3, 0.3), psSignMat);
  psSignFront.position.set(0, 9.6, 7.9);
  psGroup.add(psSignFront);
  const psSignBack = new THREE.Mesh(new THREE.BoxGeometry(9.8, 2.3, 0.3), psSignMat);
  psSignBack.position.set(0, 9.6, -7.9);
  psSignBack.rotation.y = Math.PI;
  psGroup.add(psSignBack);
  const policeAlertLight = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0x3b82f6,
    emissiveIntensity: 2.4,
  });
  const psBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), policeAlertLight);
  psBeacon.position.set(0, 11.2, 0);
  psGroup.add(psBeacon);
  group.add(psGroup);
  colliders.push({
    minX: pPos.x - 11.2,
    maxX: pPos.x + 11.2,
    minZ: pPos.z - 8.2,
    maxZ: pPos.z + 8.2,
    height: 7.6,
    kind: 'building',
  });

  // 7. Living City Citizens (walking daily along central Sudanese avenues)
  const robePalette = [0xf2ece1, 0xd8c8ae, 0x3c5f78, 0x7c4832, 0x456651, 0xc9b492];
  for (let i = 0; i < 16; i++) {
    const cx = (i % 8 - 4) * 95 + (i % 3) * 18;
    const cz = i < 8 ? 26 + (i % 2) * 8 : -26 - (i % 2) * 8;
    const cModel = buildSudaneseCitizen(false, robePalette[i % robePalette.length]);
    cModel.group.position.set(cx, 0.08, cz);
    group.add(cModel.group);
    citizens.push({
      id: `citizen-${i}`,
      group: cModel.group,
      legs: cModel.legs,
      arms: cModel.arms,
      x: cx,
      y: 0.08,
      z: cz,
      yaw: i % 2 === 0 ? -Math.PI / 2 : Math.PI / 2,
      homeX: cx,
      homeZ: cz,
      dir: i % 2 === 0 ? 1 : -1,
      speed: 1.5 + (i % 3) * 0.35,
      fleeTimer: 0,
      speechCooldown: 0,
      animPhase: i * 0.8,
    });
  }

  // 8. AI Highway & City Traffic Vehicles + Police Patrol Cars
  const carColors = [0xdcdcdc, 0x8f9aa3, 0xa83e32, 0x2f5a78, 0xb88b3a, 0x3a614a, 0xc9beab];
  const trafficSpawns: Array<{ kind: 'sedan' | 'pickup' | 'van' | 'police'; x: number; dir: 1 | -1; spd: number }> = [
    { kind: 'pickup', x: -3400, dir: 1, spd: 26 },
    { kind: 'van', x: -2750, dir: 1, spd: 21 },
    { kind: 'sedan', x: -2100, dir: 1, spd: 28 },
    { kind: 'sedan', x: -1350, dir: -1, spd: 25 },
    { kind: 'pickup', x: -650, dir: 1, spd: 22 },
    { kind: 'police', x: -220, dir: 1, spd: 29 }, // patrolling near Police Station
    { kind: 'van', x: 240, dir: -1, spd: 19 },
    { kind: 'sedan', x: 820, dir: 1, spd: 26 },
    { kind: 'police', x: 1450, dir: -1, spd: 30 },
    { kind: 'pickup', x: 2250, dir: -1, spd: 25 },
    { kind: 'sedan', x: -2550, dir: -1, spd: 27 },
    { kind: 'pickup', x: -3150, dir: -1, spd: 23 },
  ];
  trafficSpawns.forEach((sp, i) => {
    const laneZ = sp.dir === 1 ? 6.2 : -6.2;
    const model = buildTrafficVehicle(sp.kind, carColors[i % carColors.length]);
    model.group.position.set(sp.x, 0.08, laneZ);
    model.group.rotation.y = sp.dir === 1 ? -Math.PI / 2 : Math.PI / 2;
    group.add(model.group);
    traffic.push({
      id: `traffic-${sp.kind}-${i}`,
      kind: sp.kind,
      group: model.group,
      wheels: model.wheels,
      lightbarRed: model.lightbarRed,
      lightbarBlue: model.lightbarBlue,
      x: sp.x,
      y: 0.08,
      z: laneZ,
      yaw: sp.dir === 1 ? -Math.PI / 2 : Math.PI / 2,
      speed: sp.spd,
      maxSpeed: sp.kind === 'police' ? 36 : 30,
      laneZ,
      dirSign: sp.dir,
      hp: sp.kind === 'police' ? 180 : 120,
      maxHp: sp.kind === 'police' ? 180 : 120,
      alive: true,
      chasingPlayer: false,
      fireCooldown: 1.5,
      sirenPhase: i * 1.3,
      stolen: false,
    });
  });

  // Update simulation loop for ALL living world entities
  const update: WorldLifeSystem['update'] = (
    dt,
    elapsed,
    playerX,
    playerY,
    playerZ,
    playerInVehicle,
    wantedLevel,
    callbacks,
  ) => {
    if (oasisWaterMat) oasisWaterMat.uniforms.uTime.value = elapsed;
    for (const fm of flagMats) fm.uniforms.uTime.value = elapsed;
    fireEmber.scale.set(
      1.0 + Math.sin(elapsed * 14) * 0.14,
      1.0 + Math.cos(elapsed * 19) * 0.24,
      1.0 + Math.sin(elapsed * 16) * 0.14,
    );
    fireCore.scale.set(1.0, 1.0 + Math.sin(elapsed * 23) * 0.28, 1.0);
    for (let i = 0; i < birdPivots.length; i++) {
      const bp = birdPivots[i];
      const ang = elapsed * 0.28 + bp.phase;
      const bx = jPos.x + Math.cos(ang) * bp.rad;
      const bz = jPos.z + Math.sin(ang) * bp.rad;
      bp.g.position.set(bx, jBaseY + bp.h + Math.sin(elapsed * 1.4 + bp.phase) * 3, bz);
      bp.g.rotation.y = -ang;
    }
    if (policeAlertLight) {
      policeAlertLight.emissive.setHex(Math.sin(elapsed * 8.5) > 0 ? 0xef4444 : 0x3b82f6);
    }

    // A. Animals (Camels, Sheep, Guard Dog, Wild Forest Wolves/Leopards/Lions) — LOD distance culling
    for (const a of animals) {
      if (!a.alive) continue;
      const distP = Math.hypot(playerX - a.x, playerZ - a.z);
      if (distP > 950) {
        a.group.visible = false;
        continue;
      }
      a.group.visible = true;
      a.soundTimer = Math.max(0, a.soundTimer - dt);
      a.attackCooldown = Math.max(0, a.attackCooldown - dt);

      if (a.kind === 'dog') {
        const sh = citizens.find((c) => c.isShepherd);
        if (sh) {
          a.targetX = sh.x + Math.cos(elapsed * 0.45) * 4.5;
          a.targetZ = sh.z + Math.sin(elapsed * 0.45) * 4.5;
        }
        if (a.soundTimer <= 0 && distP < 55) {
          callbacks.onPlayAnimalSound('dog', distP);
          a.soundTimer = 4.5 + Math.random() * 4;
        }
      } else if (a.isPredator) {
        if (distP < 95 && !playerInVehicle) {
          a.state = 'chase';
          a.targetX = playerX;
          a.targetZ = playerZ;
          if (a.soundTimer <= 0) {
            callbacks.onPlayAnimalSound(a.kind, distP);
            a.soundTimer = 3.2 + Math.random() * 2.5;
          }
        } else if (distP < 120 && playerInVehicle) {
          // Predators circle/roar if player drives through the forest
          a.state = 'chase';
          a.targetX = playerX;
          a.targetZ = playerZ;
          if (a.soundTimer <= 0) {
            callbacks.onPlayAnimalSound(a.kind, distP);
            a.soundTimer = 3.8;
          }
        } else if (a.state === 'chase') {
          a.state = 'patrol';
        }
        if (a.state === 'chase' && distP < 2.8 && a.attackCooldown <= 0 && !playerInVehicle) {
          callbacks.onDamagePlayer(a.damage, a.kind === 'lion' ? 'أسد بري' : a.kind === 'leopard' ? 'نمر بري' : 'ذئب بري');
          callbacks.onPlayAnimalSound(a.kind, distP);
          a.attackCooldown = 1.25;
        }
      } else if (a.soundTimer <= 0 && distP < 48) {
        callbacks.onPlayAnimalSound(a.kind, distP);
        a.soundTimer = 7.5 + Math.random() * 6;
      }

      const dx = a.targetX - a.x;
      const dz = a.targetZ - a.z;
      const distT = Math.hypot(dx, dz);
      if (distT < 2.2 && a.state === 'patrol') {
        const ang = Math.random() * Math.PI * 2;
        const r = 4 + Math.random() * a.patrolRadius;
        a.targetX = a.homeX + Math.cos(ang) * r;
        a.targetZ = a.homeZ + Math.sin(ang) * r;
      } else if (distT > 0.6) {
        const spd = a.state === 'chase' ? a.speed : Math.min(a.speed, a.isPredator ? 2.6 : a.speed);
        const targetYaw = Math.atan2(-dx, -dz);
        let diff = targetYaw - a.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        a.yaw += diff * Math.min(1, dt * 4.5);
        a.x += (dx / distT) * spd * dt;
        a.z += (dz / distT) * spd * dt;
        a.y = getGroundHeight(a.x, a.z);
        a.animPhase += dt * spd * (a.isPredator && a.state === 'chase' ? 2.4 : 1.7);
      }

      a.group.position.set(a.x, a.y, a.z);
      a.group.rotation.y = a.yaw;
      const swing = Math.sin(a.animPhase) * (a.state === 'chase' ? 0.55 : 0.3);
      for (let i = 0; i < a.legs.length; i++) {
        a.legs[i].rotation.x = i % 2 === 0 ? swing : -swing;
      }
      if (a.tail) a.tail.rotation.y = Math.sin(elapsed * 5.2 + a.animPhase) * 0.38;
      if (a.head && !a.isPredator) a.head.rotation.x = Math.sin(elapsed * 1.4 + a.homeX) * 0.08;
    }

    // B. Citizens & Bedouin Shepherd — LOD distance culling
    for (const c of citizens) {
      const distP = Math.hypot(playerX - c.x, playerZ - c.z);
      if (distP > 850) {
        c.group.visible = false;
        continue;
      }
      c.group.visible = true;
      c.speechCooldown = Math.max(0, c.speechCooldown - dt);
      if (c.fleeTimer > 0) c.fleeTimer = Math.max(0, c.fleeTimer - dt);

      if (c.isShepherd) {
        if (c.fleeTimer > 0) {
          c.x += c.dir * 4.8 * dt;
          c.y = getGroundHeight(c.x, c.z);
          c.yaw = c.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
          c.animPhase += dt * 14.0;
        } else {
          if (distP < 24 && c.speechCooldown <= 0) {
            const line = SUDANESE_SHEPHERD_LINES[Math.floor(Math.random() * SUDANESE_SHEPHERD_LINES.length)];
            callbacks.onSpeak(line, distP);
            c.speechCooldown = 16;
          }
          c.x = c.homeX + Math.sin(elapsed * 0.22) * 10;
          c.z = c.homeZ + Math.cos(elapsed * 0.17) * 6;
          c.y = getGroundHeight(c.x, c.z);
          c.yaw = Math.atan2(-Math.cos(elapsed * 0.22) * 10, Math.sin(elapsed * 0.17) * 6);
          c.animPhase += dt * 3.8;
        }
      } else {
        const curSpd = c.fleeTimer > 0 ? 5.2 : c.speed;
        c.x += c.dir * curSpd * dt;
        if (Math.abs(c.x - c.homeX) > 75) c.dir *= -1;
        c.y = 0.08;
        c.yaw = c.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
        c.animPhase += dt * curSpd * 3.2;
      }
      c.group.position.set(c.x, c.y, c.z);
      c.group.rotation.y = c.yaw;
      const limb = Math.sin(c.animPhase) * (c.fleeTimer > 0 ? 0.55 : 0.26);
      if (c.legs[0]) c.legs[0].rotation.x = limb;
      if (c.legs[1]) c.legs[1].rotation.x = -limb;
      if (c.arms[0]) c.arms[0].rotation.x = -limb * 0.7;
      if (c.arms[1]) c.arms[1].rotation.x = limb * 0.7;
    }

    // C. Army Checkpoint Soldiers
    for (const gd of guards) {
      const distP = Math.hypot(playerX - gd.x, playerZ - gd.z);
      gd.patrolPhase += dt * 0.65;
      gd.speechCooldown = Math.max(0, gd.speechCooldown - dt);
      if (distP < 26 && gd.speechCooldown <= 0) {
        const line = SUDANESE_SOLDIER_LINES[Math.floor(Math.random() * SUDANESE_SOLDIER_LINES.length)];
        callbacks.onSpeak(line, distP);
        gd.speechCooldown = 18;
      }
      gd.x = gd.homeX + Math.sin(gd.patrolPhase) * 3.2;
      gd.rig.root.position.set(gd.x, gd.y, gd.z);
      gd.rig.root.rotation.y = Math.atan2(playerX - gd.x, playerZ - gd.z) + Math.PI;
      animateSoldierRig(gd.rig, {
        speedMps: Math.abs(Math.cos(gd.patrolPhase)) * 1.4,
        maxRunSpeed: 10,
        crouching: false,
        grounded: true,
        ads: distP < 18,
        weaponId: 'rifle',
        pitchRad: 0,
        recoil01: 0,
        elapsedSec: elapsed,
        firstPersonHideHead: false,
        sprinting: false,
      });
    }

    // D. AI Highway/City Traffic + Wanted Police Chase & Mutual Damage
    for (const t of traffic) {
      if (!t.alive || t.stolen) continue;
      const distP = Math.hypot(playerX - t.x, playerZ - t.z);
      t.sirenPhase += dt * (wantedLevel > 0 ? 11.5 : 4.2);
      if (t.lightbarRed && t.lightbarBlue) {
        const on = Math.sin(t.sirenPhase) > 0;
        t.lightbarRed.emissiveIntensity = on ? 3.4 : 0.35;
        t.lightbarBlue.emissiveIntensity = on ? 0.35 : 3.4;
      }

      if (t.kind === 'police' && wantedLevel > 0 && distP < 550) {
        t.chasingPlayer = true;
        const dx = playerX - t.x;
        const dz = playerZ - t.z;
        const d = Math.max(0.1, Math.hypot(dx, dz));
        const targetYaw = Math.atan2(-dx, -dz);
        let diff = targetYaw - t.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        t.yaw += diff * Math.min(1, dt * 3.8);
        const targetSpd = d > 20 ? 29 + wantedLevel * 2.2 : d > 10 ? 14 : 0;
        t.speed = THREE.MathUtils.damp(t.speed, targetSpd, 2.5, dt);
        t.x += -Math.sin(t.yaw) * t.speed * dt;
        t.z += -Math.cos(t.yaw) * t.speed * dt;
        t.y = sampleDriveSurfaceHeight(t.x, t.z).y;

        t.fireCooldown = Math.max(0, t.fireCooldown - dt);
        if (d < 85 && t.fireCooldown <= 0) {
          callbacks.onEnemyShot(t.x, t.y + 1.5, t.z, playerX, playerY + 1.1, playerZ);
          callbacks.onDamagePlayer(4 + wantedLevel * 1.4, 'دورية الشرطة');
          t.fireCooldown = Math.max(0.55, 1.35 - wantedLevel * 0.14);
        }
      } else {
        t.chasingPlayer = false;
        t.x += t.dirSign * t.speed * dt;
        t.z = THREE.MathUtils.damp(t.z, t.laneZ, 2.0, dt);
        t.y = 0.08;
        t.yaw = t.dirSign === 1 ? -Math.PI / 2 : Math.PI / 2;
        if (t.x > 3650) t.x = -3650;
        if (t.x < -3650) t.x = 3650;
      }

      // Solid vehicle-to-player collision check + mutual damage
      if (playerInVehicle && distP < 4.1) {
        const pushX = (t.x - playerX) / Math.max(0.2, distP);
        const pushZ = (t.z - playerZ) / Math.max(0.2, distP);
        t.x += pushX * 1.6;
        t.z += pushZ * 1.6;
        t.hp -= 28 * dt * 8;
        callbacks.onVehicleCollision(t.x, t.z, 0.72);
        if (t.hp <= 0) {
          t.alive = false;
          t.group.rotation.z = 0.22;
        }
      }

      t.group.position.set(t.x, t.y, t.z);
      t.group.rotation.y = t.yaw;
      for (const w of t.wheels) {
        w.rotation.x -= t.speed * dt * 2.2;
      }
    }
  };

  const alertNearbyCitizens = (x: number, z: number, radius: number) => {
    for (const c of citizens) {
      if (!c.isShepherd && Math.hypot(c.x - x, c.z - z) <= radius) {
        c.fleeTimer = Math.max(c.fleeTimer, 10.0);
        // Turn away from the threat/gunshot
        c.dir = c.x >= x ? 1 : -1;
      }
    }
  };

  const attackCivilianAlongRay = (
    originX: number,
    originY: number,
    originZ: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    maxDist: number,
  ): { hit: boolean; hitX: number; hitY: number; hitZ: number; isShepherd: boolean } | null => {
    let bestT = maxDist;
    let bestC: CitizenEntity | null = null;
    for (const c of citizens) {
      const toX = c.x - originX;
      const toY = c.y + 0.95 - originY;
      const toZ = c.z - originZ;
      const proj = toX * dirX + toY * dirY + toZ * dirZ;
      if (proj < 0.4 || proj > bestT) continue;
      const dSq = (toX - dirX * proj) ** 2 + (toY - dirY * proj) ** 2 + (toZ - dirZ * proj) ** 2;
      if (dSq < 1.1 * 1.1) {
        bestT = proj;
        bestC = c;
      }
    }
    if (!bestC) return null;
    bestC.fleeTimer = 14.0;
    bestC.dir = bestC.x >= originX ? 1 : -1;
    bestC.speechCooldown = 5.0;
    alertNearbyCitizens(bestC.x, bestC.z, 48);
    return {
      hit: true,
      hitX: originX + dirX * bestT,
      hitY: originY + dirY * bestT,
      hitZ: originZ + dirZ * bestT,
      isShepherd: Boolean(bestC.isShepherd),
    };
  };

  const findNearestStealableTraffic = (x: number, z: number, maxDist: number): TrafficEntity | null => {
    let best: TrafficEntity | null = null;
    let bestD = maxDist;
    for (const t of traffic) {
      if (!t.alive || t.stolen) continue;
      const d = Math.hypot(t.x - x, t.z - z);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  };

  return {
    group,
    animals,
    citizens,
    traffic,
    guards,
    colliders,
    oasisWaterMat,
    flagMats,
    policeAlertLight,
    legacyBedouinTent,
    spawnPoints: { shepherdX: sx, shepherdZ: sz },
    update,
    alertNearbyCitizens,
    attackCivilianAlongRay,
    findNearestStealableTraffic,
  };
}
