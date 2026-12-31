/**
 * Pure world layout, coordinate math, road network, A* pathfinding,
 * terrain heightfield, weapon calibration, and Arabic labels.
 * Zero Three.js dependencies so unit tests run directly with node:test.
 */

export type TimeOfDay = 'day' | 'dusk' | 'night';
export type GraphicsQuality = 'ultra' | 'balanced' | 'mobile';
export type WeaponId = 'fists' | 'pistol' | 'rifle' | 'rpg';
export type Faction = 'friendly' | 'enemy' | 'neutral';
export type FacilityCategory =
  | 'hq'
  | 'airbase'
  | 'artillery'
  | 'armor'
  | 'motorpool'
  | 'ammo'
  | 'city'
  | 'highway';

export type MapFilterId =
  | 'all'
  | 'camps'
  | 'hq'
  | 'airbase'
  | 'artillery'
  | 'armor'
  | 'ammo'
  | 'city';

export interface RectBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface FacilityDef {
  id: string;
  nameAr: string;
  shortLabelAr: string;
  faction: Faction;
  category: FacilityCategory;
  x: number;
  z: number;
  radius: number;
  color: string;
  spawnOffset?: { x: number; z: number; yaw: number };
  runway?: { length: number; width: number; axis: 'x' | 'z' };
  hasElevator?: boolean;
  floors?: number;
}

export interface RoadNode {
  id: string;
  x: number;
  z: number;
  neighbors: string[];
  width: number;
  isHighway?: boolean;
}

export interface RoadSegment {
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  width: number;
  isHighway?: boolean;
}

export interface WeaponSpec {
  id: WeaponId;
  nameAr: string;
  roleAr: string;
  wallDamage: number;
  blastRadius: number;
  fireRate: number; // shots per second
  magSize: number;
  reserveMax: number;
  reloadTime: number;
  spreadRad: number;
  recoilPitch: number;
  recoilYaw: number;
  range: number;
  auto: boolean;
  debrisCount: number;
  hitstopSec: number;
  cameraShake: number;
}

export const WORLD_BOUNDS: RectBounds = {
  minX: -7500,
  maxX: 7500,
  minZ: -4000,
  maxZ: 4000,
};

export const REGION_FRIENDLY: RectBounds = {
  minX: -7500,
  maxX: -3750,
  minZ: -4000,
  maxZ: 4000,
};

export const REGION_CENTER: RectBounds = {
  minX: -3750,
  maxX: 3750,
  minZ: -4000,
  maxZ: 4000,
};

export const REGION_ENEMY: RectBounds = {
  minX: 3750,
  maxX: 7500,
  minZ: -4000,
  maxZ: 4000,
};

// Inner fortified base compounds (sitting inside their 30 km² regional zones)
export const FRIENDLY_BASE_COMPOUND: RectBounds = {
  minX: -6200,
  maxX: -4350,
  minZ: -1150,
  maxZ: 1150,
};

export const ENEMY_BASE_COMPOUND: RectBounds = {
  minX: 4350,
  maxX: 6200,
  minZ: -1150,
  maxZ: 1150,
};

// Central dense Sudanese-inspired urban city (~20 km² visual district around origin)
export const CITY_CORE_BOUNDS: RectBounds = {
  minX: -2200,
  maxX: 2200,
  minZ: -1800,
  maxZ: 1800,
};

export const FLOATING_ORIGIN_THRESHOLD = 500;
export const WALL_CELL_HP = 140;
export const ARTILLERY_WALL_DAMAGE = 700;
export const ARTILLERY_BLAST_RADIUS = 9.0;

export const ARABIC_LABELS = {
  title: 'القضارف: ساعة الصفر',
  start: 'ابدأ الانتشار',
  pause: 'إيقاف مؤقت',
  resume: 'استئناف اللعب',
  redeploy: 'إعادة الانتشار',
  settings: 'الإعدادات',
  quality: {
    ultra: 'فائق',
    balanced: 'متوازن',
    mobile: 'جوال',
  },
  timeOfDay: {
    day: 'نهار',
    dusk: 'غسق ذهبي',
    night: 'ليل تكتيكي',
  },
  hud: {
    health: 'الصحة',
    armor: 'الدرع',
    ammo: 'الذخيرة',
    speedUnit: 'كم/س',
    meterUnit: 'م',
    kmUnit: 'كم',
    altitude: 'الارتفاع',
    secUnit: 'ث',
    minUnit: 'د',
    areaUnit: 'كم²',
  },
  compass: {
    n: 'ش',
    s: 'ج',
    e: 'شرق',
    w: 'غ',
  },
  regions: {
    friendly: 'معسكر قواتك',
    enemy: 'معسكر العدو',
    city: 'المدينة',
    desert: 'الصحراء',
    highway: 'الطريق السريع',
  },
  prompts: {
    interact: 'اضغط للتفاعل',
    openDoor: 'فتح الباب',
    closeDoor: 'إغلاق الباب',
    callElevator: 'استدعاء المصعد',
    refillAmmo: 'التزود بالذخيرة',
    boardJet: 'ركوب المقاتلة',
    driveArmor: 'قيادة المدرعة',
    reloaded: 'تمت التعبئة',
  },
  elevator: {
    ground: 'الأرضي',
    floorPrefix: 'الطابق',
    roof: 'السطح',
    close: 'إغلاق',
    title: 'مصعد',
  },
  map: {
    clearRoute: 'مسح المسار',
    closeMap: 'إغلاق الخريطة',
    fastTravel: 'انتقال سريع',
    hint: 'لمسة واحدة: تحديد مسار | لمستان: انتقال سريع',
    remainingDist: 'المسافة المتبقية',
    eta: 'الوقت المتوقع',
    filterTitle: 'تصفية الفئات',
    coordinates: 'إحداثيات',
    teleporting: 'جاري الانتقال السريع...',
    cityCenter: 'وسط المدينة',
    highway: 'الطريق السريع',
    totalArea: '120 كم²',
  },
  touch: {
    fire: 'إطلاق',
    aim: 'تصويب',
    reload: 'تعبئة',
    switchWeapon: 'السلاح',
    jump: 'قفز',
    crouch: 'انحناء',
    sprint: 'جري',
    interact: 'تفاعل',
    elevator: 'مصعد',
    boardJet: 'ركوب الطائرة',
    exit: 'خروج',
    perspective: 'منظور',
    throttleUp: 'دفع +',
    throttleDown: 'دفع -',
    missiles: 'صواريخ',
    parachute: 'مظلة',
  },
} as const;

export const MAP_FILTERS: Array<{ id: MapFilterId; labelAr: string }> = [
  { id: 'all', labelAr: 'الكل' },
  { id: 'camps', labelAr: 'المعسكران' },
  { id: 'hq', labelAr: 'المقرات' },
  { id: 'airbase', labelAr: 'الطيران' },
  { id: 'artillery', labelAr: 'المدفعية' },
  { id: 'armor', labelAr: 'المدرعات' },
  { id: 'ammo', labelAr: 'الذخيرة' },
  { id: 'city', labelAr: 'المدينة' },
];

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  fists: {
    id: 'fists',
    nameAr: 'قبضة',
    roleAr: 'اشتباك يدوي · بدون سلاح',
    wallDamage: 6,
    blastRadius: 0,
    fireRate: 2.3,
    magSize: 0,
    reserveMax: 0,
    reloadTime: 0,
    spreadRad: 0,
    recoilPitch: 0.012,
    recoilYaw: 0.008,
    range: 3.6,
    auto: false,
    debrisCount: 0,
    hitstopSec: 0.025,
    cameraShake: 0.14,
  },
  pistol: {
    id: 'pistol',
    nameAr: 'مسدس',
    roleAr: 'دقيق · فتحات رصاص فقط',
    wallDamage: 12,
    blastRadius: 0,
    fireRate: 4.5,
    magSize: 15,
    reserveMax: 90,
    reloadTime: 1.15,
    spreadRad: 0.008,
    recoilPitch: 0.018,
    recoilYaw: 0.004,
    range: 140,
    auto: false,
    debrisCount: 0,
    hitstopSec: 0,
    cameraShake: 0.08,
  },
  rifle: {
    id: 'rifle',
    nameAr: 'رشاش',
    roleAr: 'سريع · تآكل الجدران وكشف الحديد',
    wallDamage: 28,
    blastRadius: 0,
    fireRate: 10.5,
    magSize: 30,
    reserveMax: 210,
    reloadTime: 1.7,
    spreadRad: 0.015,
    recoilPitch: 0.014,
    recoilYaw: 0.006,
    range: 260,
    auto: true,
    debrisCount: 3,
    hitstopSec: 0.015,
    cameraShake: 0.14,
  },
  rpg: {
    id: 'rpg',
    nameAr: 'بازوكا',
    roleAr: 'تفجير · هدم لوح جدار كامل',
    wallDamage: 280,
    blastRadius: 3.4,
    fireRate: 0.55,
    magSize: 1,
    reserveMax: 12,
    reloadTime: 2.35,
    spreadRad: 0.004,
    recoilPitch: 0.055,
    recoilYaw: 0.01,
    range: 420,
    auto: false,
    debrisCount: 24,
    hitstopSec: 0.05,
    cameraShake: 0.72,
  },
};

export const WEAPON_ORDER: WeaponId[] = ['fists', 'pistol', 'rifle', 'rpg'];

export const CAMP_SIGNS_AR = [
  'مقر القيادة',
  'مخزن الذخيرة',
  'المدفعية',
  'المدرج الجوي',
  'المدرعات',
  'العربات الحربية',
  'معسكر الحلفاء',
  'معسكر العدو',
  'منطقة محظورة',
  'بوابة التفتيش',
] as const;

export const CITY_SIGNS_AR = [
  'سوق المدينة',
  'وقود',
  'مخبز',
  'اتصالات',
  'صيدلية',
  'مطعم',
  'ورشة',
  'بقالة',
  'فندق',
  'بنك',
] as const;

export const FACILITIES: FacilityDef[] = [
  // ================= FRIENDLY CAMP ("معسكر قواتك", West X: -7500..-3750) =================
  {
    id: 'f-hq',
    nameAr: 'مقر القيادة',
    shortLabelAr: 'مقر القيادة',
    faction: 'friendly',
    category: 'hq',
    x: -4800,
    z: -120,
    radius: 130,
    color: '#22c5a6',
    spawnOffset: { x: 0, z: 36, yaw: 0 },
    hasElevator: true,
    floors: 4,
  },
  {
    id: 'f-airbase',
    nameAr: 'القاعدة الجوية والمدرج',
    shortLabelAr: 'المدرج الجوي',
    faction: 'friendly',
    category: 'airbase',
    x: -5400,
    z: -740,
    radius: 260,
    color: '#38bdf8',
    spawnOffset: { x: 180, z: 70, yaw: Math.PI * 0.5 },
    runway: { length: 1800, width: 46, axis: 'x' },
    hasElevator: true,
    floors: 4,
  },
  {
    id: 'f-artillery',
    nameAr: 'المدفعية وراجمات الصواريخ',
    shortLabelAr: 'المدفعية',
    faction: 'friendly',
    category: 'artillery',
    x: -5850,
    z: 420,
    radius: 140,
    color: '#14b8a6',
    spawnOffset: { x: 48, z: 0, yaw: -Math.PI * 0.5 },
  },
  {
    id: 'f-armor',
    nameAr: 'مستودع المدرعات والدبابات',
    shortLabelAr: 'المدرعات',
    faction: 'friendly',
    category: 'armor',
    x: -5120,
    z: 360,
    radius: 130,
    color: '#0ea5e9',
    spawnOffset: { x: 40, z: 24, yaw: Math.PI * 0.5 },
  },
  {
    id: 'f-motorpool',
    nameAr: 'موقف العربات الحربية',
    shortLabelAr: 'العربات الحربية',
    faction: 'friendly',
    category: 'motorpool',
    x: -4580,
    z: 290,
    radius: 120,
    color: '#2dd4bf',
    spawnOffset: { x: 24, z: 32, yaw: 0 },
  },
  {
    id: 'f-ammo',
    nameAr: 'مخزن الذخيرة',
    shortLabelAr: 'مخزن الذخيرة',
    faction: 'friendly',
    category: 'ammo',
    x: -5560,
    z: -160,
    radius: 115,
    color: '#f59e0b',
    spawnOffset: { x: 34, z: 26, yaw: Math.PI * 0.3 },
  },

  // ================= ENEMY CAMP ("معسكر العدو", East X: +3750..+7500) =================
  {
    id: 'e-hq',
    nameAr: 'مقر القيادة',
    shortLabelAr: 'مقر القيادة',
    faction: 'enemy',
    category: 'hq',
    x: 4800,
    z: 120,
    radius: 130,
    color: '#ef4444',
    spawnOffset: { x: 0, z: -36, yaw: Math.PI },
    hasElevator: true,
    floors: 4,
  },
  {
    id: 'e-airbase',
    nameAr: 'القاعدة الجوية والمدرج',
    shortLabelAr: 'المدرج الجوي',
    faction: 'enemy',
    category: 'airbase',
    x: 5400,
    z: 740,
    radius: 260,
    color: '#f87171',
    spawnOffset: { x: -180, z: -70, yaw: -Math.PI * 0.5 },
    runway: { length: 1800, width: 46, axis: 'x' },
    hasElevator: true,
    floors: 4,
  },
  {
    id: 'e-artillery',
    nameAr: 'المدفعية وراجمات الصواريخ',
    shortLabelAr: 'المدفعية',
    faction: 'enemy',
    category: 'artillery',
    x: 5850,
    z: -420,
    radius: 140,
    color: '#dc2626',
    spawnOffset: { x: -48, z: 0, yaw: Math.PI * 0.5 },
  },
  {
    id: 'e-armor',
    nameAr: 'مستودع المدرعات والدبابات',
    shortLabelAr: 'المدرعات',
    faction: 'enemy',
    category: 'armor',
    x: 5120,
    z: -360,
    radius: 130,
    color: '#f43f5e',
    spawnOffset: { x: -40, z: -24, yaw: -Math.PI * 0.5 },
  },
  {
    id: 'e-motorpool',
    nameAr: 'موقف العربات الحربية',
    shortLabelAr: 'العربات الحربية',
    faction: 'enemy',
    category: 'motorpool',
    x: 4580,
    z: -290,
    radius: 120,
    color: '#fb7185',
    spawnOffset: { x: -24, z: -32, yaw: Math.PI },
  },
  {
    id: 'e-ammo',
    nameAr: 'مخزن الذخيرة',
    shortLabelAr: 'مخزن الذخيرة',
    faction: 'enemy',
    category: 'ammo',
    x: 5560,
    z: 160,
    radius: 115,
    color: '#f97316',
    spawnOffset: { x: -34, z: -26, yaw: -Math.PI * 0.7 },
  },

  // ================= CONTESTED CITY & DESERT ("المدينة" / "الصحراء") =================
  {
    id: 'c-center',
    nameAr: 'وسط المدينة',
    shortLabelAr: 'سوق المدينة',
    faction: 'neutral',
    category: 'city',
    x: 0,
    z: 0,
    radius: 220,
    color: '#e5b869',
    spawnOffset: { x: 0, z: 48, yaw: 0 },
    hasElevator: true,
    floors: 4,
  },
  {
    id: 'c-hotel',
    nameAr: 'فندق',
    shortLabelAr: 'فندق',
    faction: 'neutral',
    category: 'city',
    x: -240,
    z: -180,
    radius: 110,
    color: '#d9b272',
    spawnOffset: { x: 32, z: 26, yaw: 0 },
    hasElevator: true,
    floors: 5,
  },
  {
    id: 'c-bank',
    nameAr: 'بنك',
    shortLabelAr: 'بنك',
    faction: 'neutral',
    category: 'city',
    x: 240,
    z: -160,
    radius: 100,
    color: '#d9b272',
    spawnOffset: { x: -30, z: 24, yaw: Math.PI * 0.5 },
    hasElevator: true,
    floors: 3,
  },
  {
    id: 'c-comms',
    nameAr: 'اتصالات',
    shortLabelAr: 'اتصالات',
    faction: 'neutral',
    category: 'city',
    x: 190,
    z: 210,
    radius: 100,
    color: '#d9b272',
    spawnOffset: { x: 0, z: -32, yaw: Math.PI },
    hasElevator: true,
    floors: 4,
  },
  {
    id: 'c-fuel-w',
    nameAr: 'وقود',
    shortLabelAr: 'وقود',
    faction: 'neutral',
    category: 'highway',
    x: -2400,
    z: 0,
    radius: 90,
    color: '#f59e0b',
    spawnOffset: { x: 0, z: 32, yaw: Math.PI * 0.5 },
  },
  {
    id: 'c-fuel-e',
    nameAr: 'وقود',
    shortLabelAr: 'وقود',
    faction: 'neutral',
    category: 'highway',
    x: 2400,
    z: 0,
    radius: 90,
    color: '#f59e0b',
    spawnOffset: { x: 0, z: -32, yaw: -Math.PI * 0.5 },
  },
];

// Initial player spawn: inside Friendly Camp plaza looking straight toward Command HQ + distant City skyline
export const INITIAL_SPAWN = {
  x: -4800,
  z: -58,
  yaw: 0.0, // looking straight at HQ entrance plaza flanked by tank, 4x4, flagpoles, and destructible walls
};

// Graph of highways, base perimeter roads, and city boulevards for A* routing + visual rendering
export const ROAD_NODES: RoadNode[] = [
  // Main East-West Highway ("الطريق السريع")
  { id: 'hw-w0', x: -6150, z: 0, width: 22, isHighway: true, neighbors: ['fw-mid', 'fw-n', 'fw-s'] },
  { id: 'fw-mid', x: -5560, z: 0, width: 20, isHighway: true, neighbors: ['hw-w0', 'fw-hq', 'f-art-j', 'f-ammo-j'] },
  { id: 'fw-hq', x: -4800, z: 0, width: 22, isHighway: true, neighbors: ['fw-mid', 'fw-gate', 'f-hq-j', 'f-arm-j', 'f-mp-j'] },
  { id: 'fw-gate', x: -4350, z: 0, width: 24, isHighway: true, neighbors: ['fw-hq', 'hw-f-out'] },
  { id: 'hw-f-out', x: -3750, z: 0, width: 26, isHighway: true, neighbors: ['fw-gate', 'hw-w-fuel'] },
  { id: 'hw-w-fuel', x: -2400, z: 0, width: 26, isHighway: true, neighbors: ['hw-f-out', 'ct-w'] },
  { id: 'ct-w', x: -1200, z: 0, width: 26, isHighway: true, neighbors: ['hw-w-fuel', 'ct-w2', 'ct-nw', 'ct-sw'] },
  { id: 'ct-w2', x: -420, z: 0, width: 24, isHighway: true, neighbors: ['ct-w', 'ct-c', 'ct-n1', 'ct-s1'] },
  { id: 'ct-c', x: 0, z: 0, width: 24, isHighway: true, neighbors: ['ct-w2', 'ct-e2', 'ct-nc', 'ct-sc'] },
  { id: 'ct-e2', x: 420, z: 0, width: 24, isHighway: true, neighbors: ['ct-c', 'ct-e', 'ct-n2', 'ct-s2'] },
  { id: 'ct-e', x: 1200, z: 0, width: 26, isHighway: true, neighbors: ['ct-e2', 'hw-e-fuel', 'ct-ne', 'ct-se'] },
  { id: 'hw-e-fuel', x: 2400, z: 0, width: 26, isHighway: true, neighbors: ['ct-e', 'hw-e-out'] },
  { id: 'hw-e-out', x: 3750, z: 0, width: 26, isHighway: true, neighbors: ['hw-e-fuel', 'ew-gate'] },
  { id: 'ew-gate', x: 4350, z: 0, width: 24, isHighway: true, neighbors: ['hw-e-out', 'ew-hq'] },
  { id: 'ew-hq', x: 4800, z: 0, width: 22, isHighway: true, neighbors: ['ew-gate', 'ew-mid', 'e-hq-j', 'e-arm-j', 'e-mp-j'] },
  { id: 'ew-mid', x: 5560, z: 0, width: 20, isHighway: true, neighbors: ['ew-hq', 'hw-e0', 'e-art-j', 'e-ammo-j'] },
  { id: 'hw-e0', x: 6150, z: 0, width: 22, isHighway: true, neighbors: ['ew-mid', 'ew-n', 'ew-s'] },

  // Friendly Camp Loop & Facility Spurs
  { id: 'fw-n', x: -6150, z: -600, width: 16, neighbors: ['hw-w0', 'f-air-w'] },
  { id: 'f-air-w', x: -5400, z: -600, width: 16, neighbors: ['fw-n', 'f-hq-n', 'f-ammo-j'] },
  { id: 'f-hq-n', x: -4800, z: -600, width: 16, neighbors: ['f-air-w', 'f-hq-j'] },
  { id: 'f-hq-j', x: -4800, z: -120, width: 16, neighbors: ['fw-hq', 'f-hq-n', 'f-ammo-j'] },
  { id: 'f-ammo-j', x: -5560, z: -160, width: 15, neighbors: ['fw-mid', 'f-air-w', 'f-hq-j'] },
  { id: 'fw-s', x: -6150, z: 420, width: 16, neighbors: ['hw-w0', 'f-art-j'] },
  { id: 'f-art-j', x: -5850, z: 420, width: 15, neighbors: ['fw-s', 'fw-mid', 'f-arm-j'] },
  { id: 'f-arm-j', x: -5120, z: 360, width: 16, neighbors: ['f-art-j', 'fw-hq', 'f-mp-j'] },
  { id: 'f-mp-j', x: -4580, z: 290, width: 16, neighbors: ['f-arm-j', 'fw-hq'] },

  // Enemy Camp Loop & Facility Spurs
  { id: 'ew-s', x: 6150, z: 600, width: 16, neighbors: ['hw-e0', 'e-air-w'] },
  { id: 'e-air-w', x: 5400, z: 600, width: 16, neighbors: ['ew-s', 'e-hq-s', 'e-ammo-j'] },
  { id: 'e-hq-s', x: 4800, z: 600, width: 16, neighbors: ['e-air-w', 'e-hq-j'] },
  { id: 'e-hq-j', x: 4800, z: 120, width: 16, neighbors: ['ew-hq', 'e-hq-s', 'e-ammo-j'] },
  { id: 'e-ammo-j', x: 5560, z: 160, width: 15, neighbors: ['ew-mid', 'e-air-w', 'e-hq-j'] },
  { id: 'ew-n', x: 6150, z: -420, width: 16, neighbors: ['hw-e0', 'e-art-j'] },
  { id: 'e-art-j', x: 5850, z: -420, width: 15, neighbors: ['ew-n', 'ew-mid', 'e-arm-j'] },
  { id: 'e-arm-j', x: 5120, z: -360, width: 16, neighbors: ['e-art-j', 'ew-hq', 'e-mp-j'] },
  { id: 'e-mp-j', x: 4580, z: -290, width: 16, neighbors: ['e-arm-j', 'ew-hq'] },

  // Central City Grid Boulevards
  { id: 'ct-nw', x: -1200, z: -900, width: 18, neighbors: ['ct-w', 'ct-nc-far'] },
  { id: 'ct-nc-far', x: 0, z: -900, width: 18, neighbors: ['ct-nw', 'ct-ne', 'ct-nc'] },
  { id: 'ct-ne', x: 1200, z: -900, width: 18, neighbors: ['ct-nc-far', 'ct-e'] },
  { id: 'ct-sw', x: -1200, z: 900, width: 18, neighbors: ['ct-w', 'ct-sc-far'] },
  { id: 'ct-sc-far', x: 0, z: 900, width: 18, neighbors: ['ct-sw', 'ct-se', 'ct-sc'] },
  { id: 'ct-se', x: 1200, z: 900, width: 18, neighbors: ['ct-sc-far', 'ct-e'] },

  { id: 'ct-n1', x: -420, z: -360, width: 16, neighbors: ['ct-w2', 'ct-nc'] },
  { id: 'ct-nc', x: 0, z: -360, width: 16, neighbors: ['ct-n1', 'ct-n2', 'ct-c', 'ct-nc-far'] },
  { id: 'ct-n2', x: 420, z: -360, width: 16, neighbors: ['ct-nc', 'ct-e2'] },
  { id: 'ct-s1', x: -420, z: 360, width: 16, neighbors: ['ct-w2', 'ct-sc'] },
  { id: 'ct-sc', x: 0, z: 360, width: 16, neighbors: ['ct-s1', 'ct-s2', 'ct-c', 'ct-sc-far'] },
  { id: 'ct-s2', x: 420, z: 360, width: 16, neighbors: ['ct-sc', 'ct-e2'] },
];

export const ROAD_SEGMENTS: RoadSegment[] = (() => {
  const byId = new Map(ROAD_NODES.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const out: RoadSegment[] = [];
  for (const a of ROAD_NODES) {
    for (const bid of a.neighbors) {
      const b = byId.get(bid);
      if (!b) continue;
      const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        fromX: a.x,
        fromZ: a.z,
        toX: b.x,
        toZ: b.z,
        width: Math.min(a.width, b.width),
        isHighway: Boolean(a.isHighway && b.isHighway),
      });
    }
  }
  return out;
})();

export function getRectAreaKm2(b: RectBounds): number {
  return ((b.maxX - b.minX) * (b.maxZ - b.minZ)) / 1_000_000;
}

export function isPointInRect(x: number, z: number, b: RectBounds): boolean {
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

export function clampToWorld(x: number, z: number, margin = 60): { x: number; z: number } {
  return {
    x: Math.max(WORLD_BOUNDS.minX + margin, Math.min(WORLD_BOUNDS.maxX - margin, x)),
    z: Math.max(WORLD_BOUNDS.minZ + margin, Math.min(WORLD_BOUNDS.maxZ - margin, z)),
  };
}

export function getRegionNameAr(x: number, z: number): string {
  if (x < REGION_FRIENDLY.maxX) return ARABIC_LABELS.regions.friendly;
  if (x > REGION_ENEMY.minX) return ARABIC_LABELS.regions.enemy;
  if (Math.abs(z) <= 60) return ARABIC_LABELS.regions.highway;
  if (isPointInRect(x, z, CITY_CORE_BOUNDS)) return ARABIC_LABELS.regions.city;
  return ARABIC_LABELS.regions.desert;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic heightfield for the 120 km² Sudanese desert terrain.
 * Flattens both military bases, both 1,800m runways, the central city pad,
 * and the main East-West highway corridor so buildings/roads/jets sit flush.
 */
export function getGroundHeight(x: number, z: number): number {
  // Flatten main highway corridor (z near 0) generously so coarse terrain quads never bridge across asphalt
  const hwFactor = smoothstep(58, 165, Math.abs(z));

  // Flatten Oasis basin & Bedouin camp so reflective water & date palms sit cleanly on level ground
  const distOasis = Math.hypot(x - -2860, z - -135);
  const oasisFactor = smoothstep(68, 145, distOasis);

  // Flatten friendly compound + runway
  const distFCompound = Math.max(
    FRIENDLY_BASE_COMPOUND.minX - 180 - x,
    x - (FRIENDLY_BASE_COMPOUND.maxX + 120),
    FRIENDLY_BASE_COMPOUND.minZ - 140 - z,
    z - (FRIENDLY_BASE_COMPOUND.maxZ + 140),
    0,
  );
  const fBaseFactor = smoothstep(0, 260, distFCompound);

  // Flatten enemy compound + runway
  const distECompound = Math.max(
    ENEMY_BASE_COMPOUND.minX - 120 - x,
    x - (ENEMY_BASE_COMPOUND.maxX + 180),
    ENEMY_BASE_COMPOUND.minZ - 140 - z,
    z - (ENEMY_BASE_COMPOUND.maxZ + 140),
    0,
  );
  const eBaseFactor = smoothstep(0, 260, distECompound);

  // Flatten central city
  const distCity = Math.max(
    CITY_CORE_BOUNDS.minX - 120 - x,
    x - (CITY_CORE_BOUNDS.maxX + 120),
    CITY_CORE_BOUNDS.minZ - 120 - z,
    z - (CITY_CORE_BOUNDS.maxZ + 120),
    0,
  );
  const cityFactor = smoothstep(0, 320, distCity);

  const flatMask = hwFactor * oasisFactor * fBaseFactor * eBaseFactor * cityFactor;
  if (flatMask <= 0.001) return 0;

  // Rolling dunes + distant rocky mesas/ridges + dry wadi undulations
  const dune1 = Math.sin(x * 0.0022 + z * 0.0014) * 14;
  const dune2 = Math.cos(x * 0.0048 - z * 0.0039) * 6.5;
  const dune3 = Math.sin(x * 0.0011 - z * 0.0028) * 18;
  const mesaRaw = Math.sin(x * 0.00075 + 1.2) * Math.cos(z * 0.00095 - 0.6);
  const mesa = mesaRaw > 0.55 ? (mesaRaw - 0.55) * 95 : 0;

  // Subtle rim elevation near world edges so outdoor perimeter feels natural
  const edgeX = Math.max(0, (Math.abs(x) - 6700) / 800);
  const edgeZ = Math.max(0, (Math.abs(z) - 3200) / 800);
  const rim = Math.min(1.6, edgeX * edgeX + edgeZ * edgeZ) * 42;

  return Math.max(0, (dune1 + dune2 + dune3 + 12) * 0.55 + mesa + rim) * flatMask;
}

export function findNearestRoadNode(x: number, z: number): RoadNode {
  let best = ROAD_NODES[0];
  let bestD2 = Infinity;
  for (const n of ROAD_NODES) {
    const dx = n.x - x;
    const dz = n.z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = n;
    }
  }
  return best;
}

/**
 * Computes an A* road route across the 120 km² highway/street/base network.
 * When `directFlight` is true (fighter jet mode), returns a clean direct bearing polyline.
 */
export function computeRoute(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  directFlight = false,
): Array<{ x: number; z: number }> {
  if (directFlight) {
    return [
      { x: startX, z: startZ },
      { x: goalX, z: goalZ },
    ];
  }

  const startNode = findNearestRoadNode(startX, startZ);
  const goalNode = findNearestRoadNode(goalX, goalZ);

  const byId = new Map(ROAD_NODES.map((n) => [n.id, n]));
  const openSet = new Set<string>([startNode.id]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[startNode.id, 0]]);
  const fScore = new Map<string, number>([
    [startNode.id, Math.hypot(goalNode.x - startNode.x, goalNode.z - startNode.z)],
  ]);

  while (openSet.size > 0) {
    let currentId = '';
    let lowestF = Infinity;
    for (const id of openSet) {
      const f = fScore.get(id) ?? Infinity;
      if (f < lowestF) {
        lowestF = f;
        currentId = id;
      }
    }
    if (!currentId) break;
    if (currentId === goalNode.id) {
      const path: Array<{ x: number; z: number }> = [{ x: startX, z: startZ }];
      const nodeChain: RoadNode[] = [];
      let cur: string | undefined = currentId;
      while (cur) {
        const node = byId.get(cur);
        if (node) nodeChain.push(node);
        cur = cameFrom.get(cur);
      }
      nodeChain.reverse();
      for (const n of nodeChain) {
        path.push({ x: n.x, z: n.z });
      }
      path.push({ x: goalX, z: goalZ });
      return path;
    }

    openSet.delete(currentId);
    const current = byId.get(currentId)!;
    const curG = gScore.get(currentId) ?? Infinity;

    for (const nid of current.neighbors) {
      const neighbor = byId.get(nid);
      if (!neighbor) continue;
      const stepDist = Math.hypot(neighbor.x - current.x, neighbor.z - current.z);
      // Slight preference for highways
      const costFactor = current.isHighway && neighbor.isHighway ? 0.92 : 1.0;
      const tentativeG = curG + stepDist * costFactor;
      if (tentativeG < (gScore.get(nid) ?? Infinity)) {
        cameFrom.set(nid, currentId);
        gScore.set(nid, tentativeG);
        fScore.set(nid, tentativeG + Math.hypot(goalNode.x - neighbor.x, goalNode.z - neighbor.z));
        openSet.add(nid);
      }
    }
  }

  // Fallback straight line if graph disconnected
  return [
    { x: startX, z: startZ },
    { x: goalX, z: goalZ },
  ];
}

export function getPolylineLength(points: Array<{ x: number; z: number }>): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) {
    sum += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  }
  return sum;
}

export function shouldShiftFloatingOrigin(localX: number, localZ: number): boolean {
  return Math.hypot(localX, localZ) >= FLOATING_ORIGIN_THRESHOLD;
}

export function computeOriginShift(
  currentOriginX: number,
  currentOriginZ: number,
  playerLogicalX: number,
  playerLogicalZ: number,
): { newOriginX: number; newOriginZ: number; deltaX: number; deltaZ: number } {
  const newOriginX = Math.round(playerLogicalX / 250) * 250;
  const newOriginZ = Math.round(playerLogicalZ / 250) * 250;
  return {
    newOriginX,
    newOriginZ,
    deltaX: newOriginX - currentOriginX,
    deltaZ: newOriginZ - currentOriginZ,
  };
}

export function calculateWallSubCellDamage(
  currentHp: number,
  weaponDamage: number,
): { hp: number; stage: 'intact' | 'cracked' | 'chipped' | 'breached' } {
  const hp = Math.max(0, currentHp - weaponDamage);
  const ratio = hp / WALL_CELL_HP;
  if (hp <= 0) return { hp: 0, stage: 'breached' };
  if (ratio <= 0.42) return { hp, stage: 'chipped' };
  if (ratio <= 0.85) return { hp, stage: 'cracked' };
  return { hp, stage: 'intact' };
}

export function formatDistanceArabic(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} ${ARABIC_LABELS.hud.kmUnit}`;
  }
  return `${Math.round(meters)} ${ARABIC_LABELS.hud.meterUnit}`;
}

export function formatEtaArabic(meters: number, speedMps: number): string {
  const sec = Math.max(1, Math.round(meters / Math.max(4, speedMps)));
  if (sec >= 60) {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${mins} ${ARABIC_LABELS.hud.minUnit} ${rem} ${ARABIC_LABELS.hud.secUnit}`;
  }
  return `${sec} ${ARABIC_LABELS.hud.secUnit}`;
}

export function getCardinalArabic(yawRad: number): string {
  // yaw 0 faces -Z (North = ش)
  const norm = ((yawRad % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const deg = (norm * 180) / Math.PI;
  if (deg >= 315 || deg < 45) return ARABIC_LABELS.compass.n;
  if (deg >= 45 && deg < 135) return ARABIC_LABELS.compass.w;
  if (deg >= 135 && deg < 225) return ARABIC_LABELS.compass.s;
  return ARABIC_LABELS.compass.e;
}

export function formatCoordsArabic(x: number, z: number): string {
  return `${Math.round(x)} ، ${Math.round(z)}`;
}

export function getFacilityById(id: string): FacilityDef | undefined {
  return FACILITIES.find((f) => f.id === id);
}

export function matchesMapFilter(f: FacilityDef, filter: MapFilterId): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'camps':
      return f.faction === 'friendly' || f.faction === 'enemy';
    case 'hq':
      return f.category === 'hq';
    case 'airbase':
      return f.category === 'airbase';
    case 'artillery':
      return f.category === 'artillery';
    case 'armor':
      return f.category === 'armor' || f.category === 'motorpool';
    case 'ammo':
      return f.category === 'ammo';
    case 'city':
      return f.category === 'city' || f.category === 'highway';
  }
}

export type DriveSurfaceType = 'asphalt' | 'concrete' | 'sand' | 'gravel';

export interface DriveSurfaceSample {
  y: number;
  surface: DriveSurfaceType;
  nx: number;
  ny: number;
  nz: number;
}

export interface DriveSurfacePad {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  surface: DriveSurfaceType;
}

/** Visually trims road endpoints away from HQ lobbies so rendered asphalt & physics surface match 1:1 */
export function getTrimmedRoadSegment(seg: RoadSegment): RoadSegment {
  let fx = seg.fromX;
  let fz = seg.fromZ;
  let tx = seg.toX;
  let tz = seg.toZ;

  const trimFromHq = (hx: number, hz: number, isFriendlyHq: boolean) => {
    const fromHit = Math.hypot(fx - hx, fz - hz) < 1.5;
    const toHit = Math.hypot(tx - hx, tz - hz) < 1.5;
    if (!fromHit && !toHit) return;
    const ox = fromHit ? tx : fx;
    const oz = fromHit ? tz : fz;
    const vdx = ox - hx;
    const vdz = oz - hz;
    const d = Math.hypot(vdx, vdz);
    if (d < 1) return;
    const isFrontApproach = isFriendlyHq ? vdz > Math.abs(vdx) : -vdz > Math.abs(vdx);
    const trimDist = Math.min(d - 2, isFrontApproach ? 46 : 24);
    const nx = hx + (vdx / d) * trimDist;
    const nz = hz + (vdz / d) * trimDist;
    if (fromHit) { fx = nx; fz = nz; }
    else { tx = nx; tz = nz; }
  };

  trimFromHq(-4800, -120, true);
  trimFromHq(4800, 120, false);

  return { fromX: fx, fromZ: fz, toX: tx, toZ: tz, width: seg.width, isHighway: seg.isHighway };
}

const TRIMMED_ROAD_SEGMENTS: RoadSegment[] = ROAD_SEGMENTS.map(getTrimmedRoadSegment);

/** Exact raised pad footprints matching rendered HQ plazas, hangar aprons, runways, armor & motor pool pads */
export const DRIVE_SURFACE_PADS: DriveSurfacePad[] = (() => {
  const pads: DriveSurfacePad[] = [];
  for (const faction of ['friendly', 'enemy'] as const) {
    const isF = faction === 'friendly';
    const hq = FACILITIES.find((f) => f.faction === faction && f.category === 'hq');
    if (hq) {
      const pcZ = isF ? hq.z + 27 : hq.z - 27;
      pads.push({ minX: hq.x - 24, maxX: hq.x + 24, minZ: pcZ - 19, maxZ: pcZ + 19, y: 0.17, surface: 'concrete' });
    }
    const air = FACILITIES.find((f) => f.faction === faction && f.category === 'airbase');
    if (air) {
      // Runway (1800 x 46) at y = 0.11
      pads.push({ minX: air.x - 900, maxX: air.x + 900, minZ: air.z - 23, maxZ: air.z + 23, y: 0.11, surface: 'asphalt' });
      // Hangar wet apron (106 x 30) at y = 0.10
      const az = air.z + (isF ? 52 : -52);
      pads.push({ minX: air.x - 125 - 53, maxX: air.x - 125 + 53, minZ: az - 15, maxZ: az + 15, y: 0.10, surface: 'concrete' });
      // Quonset hangar interior slabs (24 x 34) at y = 0.10
      for (const hx of [air.x - 160, air.x - 90]) {
        const hz = air.z + (isF ? 78 : -78);
        pads.push({ minX: hx - 12, maxX: hx + 12, minZ: hz - 17, maxZ: hz + 17, y: 0.10, surface: 'concrete' });
      }
    }
    const arm = FACILITIES.find((f) => f.faction === faction && f.category === 'armor');
    if (arm) {
      pads.push({ minX: arm.x - 31, maxX: arm.x + 31, minZ: arm.z - 10, maxZ: arm.z + 10, y: 0.10, surface: 'concrete' });
    }
    const mp = FACILITIES.find((f) => f.faction === faction && f.category === 'motorpool');
    if (mp) {
      pads.push({ minX: mp.x - 90, maxX: mp.x + 90, minZ: mp.z - 60, maxZ: mp.z + 60, y: 0.10, surface: 'concrete' });
    }
  }
  return pads;
})();

/** Realistic tire contact sink offset so tires press crisply into asphalt (0.008m) and deeper into soft sand (0.04m) */
export function getWheelSinkOffset(surface: DriveSurfaceType): number {
  if (surface === 'sand') return 0.04;
  if (surface === 'gravel') return 0.02;
  return 0.008; // hard asphalt or concrete
}

function pointToSegmentDistSq(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const l2 = vx * vx + vz * vz;
  if (l2 < 1e-6) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2));
  const cx = ax + vx * t;
  const cz = az + vz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

let terrainGrid: {
  heights: Float32Array;
  segX: number;
  segZ: number;
  width: number;
  depth: number;
} | null = null;

/** Registers the actual rendered PlaneGeometry vertex heights so vehicle physics matches rendered triangles exactly. */
export function registerRenderedTerrainHeightGrid(
  heights: Float32Array,
  segX: number,
  segZ: number,
  width: number,
  depth: number,
): void {
  terrainGrid = { heights, segX, segZ, width, depth };
}

/** Exact barycentric triangle elevation matching Three.js PlaneGeometry rotated -PI/2 on X. */
export function sampleRenderedTerrainHeight(x: number, z: number): number | null {
  if (!terrainGrid) return null;
  const { heights, segX, segZ, width, depth } = terrainGrid;
  const halfW = width * 0.5;
  const halfD = depth * 0.5;
  const u = Math.max(0, Math.min(segX - 1e-6, ((x + halfW) / width) * segX));
  const v = Math.max(0, Math.min(segZ - 1e-6, ((z + halfD) / depth) * segZ));
  const ix = Math.floor(u);
  const iz = Math.floor(v);
  const fx = u - ix;
  const fz = v - iz;
  const stride = segX + 1;
  const h00 = heights[iz * stride + ix];
  const h10 = heights[iz * stride + ix + 1];
  const h01 = heights[(iz + 1) * stride + ix];
  const h11 = heights[(iz + 1) * stride + ix + 1];
  // Three.js PlaneGeometry diagonal splits from (1,0) to (0,1)
  if (fx + fz <= 1) {
    return h00 + fx * (h10 - h00) + fz * (h01 - h00);
  }
  return h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
}

/**
 * Single authoritative surface elevation & normal function shared by:
 * - static parked vehicles
 * - live 4-wheel driving physics & chassis pitch/roll
 * - desert tire track ribbons & contact shadows
 */
export function sampleDriveSurfaceHeight(
  x: number,
  z: number,
  outNormal?: { x: number; y: number; z: number },
): DriveSurfaceSample {
  // 1. Check highest raised engineered concrete/asphalt pad first
  let bestPad: DriveSurfacePad | null = null;
  for (let i = 0; i < DRIVE_SURFACE_PADS.length; i++) {
    const p = DRIVE_SURFACE_PADS[i];
    if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) {
      if (!bestPad || p.y > bestPad.y) bestPad = p;
    }
  }
  if (bestPad) {
    if (outNormal) { outNormal.x = 0; outNormal.y = 1; outNormal.z = 0; }
    return { y: bestPad.y, surface: bestPad.surface, nx: 0, ny: 1, nz: 0 };
  }

  // 2. Check rendered asphalt road segments (y = 0.08) and gravel shoulders (+5.5m)
  let onAsphalt = false;
  let onShoulder = false;
  for (let i = 0; i < TRIMMED_ROAD_SEGMENTS.length; i++) {
    const s = TRIMMED_ROAD_SEGMENTS[i];
    const hw = s.width * 0.5;
    const minX = Math.min(s.fromX, s.toX) - (hw + 6);
    const maxX = Math.max(s.fromX, s.toX) + (hw + 6);
    if (x < minX || x > maxX) continue;
    const minZ = Math.min(s.fromZ, s.toZ) - (hw + 6);
    const maxZ = Math.max(s.fromZ, s.toZ) + (hw + 6);
    if (z < minZ || z > maxZ) continue;
    const d2 = pointToSegmentDistSq(x, z, s.fromX, s.fromZ, s.toX, s.toZ);
    if (d2 <= hw * hw) {
      onAsphalt = true;
      break;
    }
    const sh = hw + 5.5;
    if (d2 <= sh * sh) {
      onShoulder = true;
    }
  }

  if (onAsphalt) {
    if (outNormal) { outNormal.x = 0; outNormal.y = 1; outNormal.z = 0; }
    return { y: 0.08, surface: 'asphalt', nx: 0, ny: 1, nz: 0 };
  }

  // 3. Desert terrain heightfield: take max of analytical height & exact rendered triangle height (never sinks!)
  const sampleH = (sx: number, sz: number): number => {
    const mh = getGroundHeight(sx, sz);
    const rh = sampleRenderedTerrainHeight(sx, sz);
    return rh !== null ? Math.max(mh, rh) : mh;
  };
  const h = sampleH(x, z);
  const eps = 0.9;
  const hL = sampleH(x - eps, z);
  const hR = sampleH(x + eps, z);
  const hD = sampleH(x, z - eps);
  const hU = sampleH(x, z + eps);
  let nx = hL - hR;
  let ny = 2 * eps;
  let nz = hD - hU;
  const invLen = 1 / Math.max(1e-5, Math.hypot(nx, ny, nz));
  nx *= invLen;
  ny *= invLen;
  nz *= invLen;

  if (outNormal) { outNormal.x = nx; outNormal.y = ny; outNormal.z = nz; }
  const surface: DriveSurfaceType = onShoulder ? 'gravel' : 'sand';
  return { y: h, surface, nx, ny, nz };
}

export interface LocalWheelPoint {
  lx: number;
  lz: number;
}

export interface FourWheelPoseResult {
  /** World Y for the vehicle root so wheel bottoms kiss the surface minus sinkOffset */
  chassisY: number;
  /** Terrain-following pitch (positive lifts nose -Z upward) */
  pitch: number;
  /** Terrain-following roll (positive lowers right side +X) */
  roll: number;
  /** Dominant surface beneath vehicle center/wheels */
  surface: DriveSurfaceType;
  /** Individual world contact samples (fl, fr, rl, rr) */
  wheelSamples: DriveSurfaceSample[];
  /** Individual sink-adjusted contact Y values */
  wheelContactYs: number[];
}

/** Sample all 4 wheel positions independently and compute exact anti-floating pose + slope normal */
export function sampleFourWheelPose(
  cx: number,
  cz: number,
  yaw: number,
  fl: LocalWheelPoint,
  fr: LocalWheelPoint,
  rl: LocalWheelPoint,
  rr: LocalWheelPoint,
): FourWheelPoseResult {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const pts = [fl, fr, rl, rr];
  const wheelSamples: DriveSurfaceSample[] = [];
  const wheelContactYs: number[] = [];

  for (let i = 0; i < 4; i++) {
    const p = pts[i];
    // Three.js rotation.y transform: x' = x*cos(y) + z*sin(y), z' = -x*sin(y) + z*cos(y)
    const wx = cx + p.lx * c + p.lz * s;
    const wz = cz - p.lx * s + p.lz * c;
    const samp = sampleDriveSurfaceHeight(wx, wz);
    wheelSamples.push(samp);
    wheelContactYs.push(samp.y - getWheelSinkOffset(samp.surface));
  }

  const hFL = wheelContactYs[0];
  const hFR = wheelContactYs[1];
  const hRL = wheelContactYs[2];
  const hRR = wheelContactYs[3];

  const frontAvg = (hFL + hFR) * 0.5;
  const rearAvg = (hRL + hRR) * 0.5;
  const leftAvg = (hFL + hRL) * 0.5;
  const rightAvg = (hFR + hRR) * 0.5;

  const wheelbase = Math.max(0.8, Math.abs(((rl.lz + rr.lz) * 0.5) - ((fl.lz + fr.lz) * 0.5)));
  const trackWidth = Math.max(0.8, Math.abs(((fr.lx + rr.lx) * 0.5) - ((fl.lx + rl.lx) * 0.5)));

  const pitch = Math.max(-0.42, Math.min(0.42, Math.atan2(frontAvg - rearAvg, wheelbase)));
  // In Three.js right-handed space, positive rotation.z raises +X; so right-lower is positive roll = atan2(left - right, track)
  const roll = Math.max(-0.38, Math.min(0.38, Math.atan2(leftAvg - rightAvg, trackWidth)));

  // Pick dominant surface (prefer rear wheels for driving/tracks)
  const surface = wheelSamples[2].surface;
  const centerSamp = sampleDriveSurfaceHeight(cx, cz);
  const centerContactY = centerSamp.y - getWheelSinkOffset(centerSamp.surface);
  const avgWheelY = (hFL + hFR + hRL + hRR) * 0.25;

  return {
    chassisY: Math.max(avgWheelY, centerContactY),
    pitch,
    roll,
    surface,
    wheelSamples,
    wheelContactYs,
  };
}

