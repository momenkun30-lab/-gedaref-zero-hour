import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  ARABIC_LABELS,
  ARTILLERY_BLAST_RADIUS,
  ARTILLERY_WALL_DAMAGE,
  CITY_CORE_BOUNDS,
  CITY_SIGNS_AR,
  clampToWorld,
  computeOriginShift,
  computeRoute,
  ENEMY_BASE_COMPOUND,
  FACILITIES,
  Faction,
  FRIENDLY_BASE_COMPOUND,
  getGroundHeight,
  getPolylineLength,
  getRegionNameAr,
  getTrimmedRoadSegment,
  GraphicsQuality,
  INITIAL_SPAWN,
  registerRenderedTerrainHeightGrid,
  ROAD_SEGMENTS,
  sampleDriveSurfaceHeight,
  sampleFourWheelPose,
  shouldShiftFloatingOrigin,
  TimeOfDay,
  WEAPON_ORDER,
  WeaponId,
  WEAPONS,
} from './worldLayout';
import { createTexturePack, ProceduralTexturePack, setProceduralTextureMaxDim } from './textures';
import { SoundEngine } from './audio';
import {
  buildAnimatedFlagpole,
  buildGatehouse,
  buildPickupTechnical,
  buildQuonsetHangar,
  buildTacticalVehicle,
  buildTroopTruck,
  buildWatchtower,
  createArabicSignboard,
  createVolumetricCone,
  disposeSharedMrapTextures,
  type VehicleRig,
  type VolumetricKind,
} from './models';
import {
  buildEnemy6x6Rig,
} from './enemyModels';
import {
  buildDestructibleSchool,
  buildDroneLaunchPad,
  buildHowitzerCannon,
  buildMlrsTruck,
  type DroneRig,
  type HowitzerRig,
  type MlrsRig,
} from './supportAssets';
import {
  animateDetailedWeaponReload,
  buildDetailedWeaponViewModel,
  type DetailedWeaponViewModel,
} from './weaponViewmodels';
import { CombatVfxSystem } from './combatVfx';
import { buildDirtBikeRig } from './dirtBike';
import { buildLandCruiserVxrRig } from './landCruiserModel';
import { buildVartaImvRig } from './vartaImvModel';
import { buildZaazRig } from './zaazModel';
import { buildChieftainTankRig } from './chieftainTankModel';
import { buildGlbMrapRig } from './mrapGlbModel';
import { buildKskOperatorRig } from './kskOperatorModel';
import { buildSandSoldierRig } from './sandSoldierModel';
import { buildJetGlbRig, type JetGlbRig } from './jetGlbModel';
import { buildMohajerOrTacticalDrone, type UpgradedDroneRig } from './mohajerDroneModel';
import { buildTorreGartenTower } from './cityGlbBuildings';
import {
  cycleHardpointIndex,
  stepDroneTakeoffRoll,
  stepJetAero,
  type DroneTakeoffPhase,
  type JetModelVariant,
} from './aircraftSystems';
import {
  buildGedarefTechnicalRig,
  buildWarehouseMrapRig,
  buildWarehouseTechnicalPickupRig,
  buildWarehouseTruck6x6Rig,
} from './warehouseVehicles';
import type { SquadMemberRosterItem, SquadOrderId } from '../components/SquadCommandMenu';
import type { TabletSystemKind, TabletUnitMarker } from '../components/StrikeTabletOverlay';
import { animateSoldierRig, type SoldierRig } from './soldierModel';
import {
  createVehiclePhysicsState,
  DriveMode,
  type FootVehicleObstacle,
  GearMode,
  GroundVehicleKind,
  resolveFootVehicleCollisions,
  resolvePlayerAabbCollisions,
  resolveVehicleToVehicleCollisions,
  stepVehiclePhysics,
  tryShiftGearMode,
  VehicleColliderBox,
  VehiclePhysicsState,
} from './vehiclePhysics';
import { TireTrackSystem } from './tireTracks';
import { DestructionSystem } from './destructible';
import { BuildingCollisionData, buildEnterableBuilding, DoorController, ElevatorController } from './buildings';
import { buildWorldLifeSystem, WORLD_LIFE_LANDMARKS, type WorldLifeSystem } from './worldLife';
import { buildArmoredCockpitSystem, type ArmoredCockpitSystem } from './vehicleCockpit';
import { buildThatchedHutInstance, loadThatchedHutGlb } from './hutGlbModel';
import { loadAmericanRoadGlb, loadDesertLandscapeGlb } from './roadAndDesertGlb';

export type GameMode = 'title' | 'playing' | 'paused';
export type TraversalMode = 'foot' | 'jet' | 'vehicle' | 'parachute';

export interface ActiveElevatorUI {
  id: string;
  buildingNameAr: string;
  floorLabelsAr: string[];
  currentFloor: number;
  moving: boolean;
}

export interface HudSnapshot {
  gameMode: GameMode;
  traversal: TraversalMode;
  health: number;
  armor: number;
  weaponId: WeaponId;
  magAmmo: number;
  reserveAmmo: number;
  reloading: boolean;
  ads: boolean;
  thirdPerson: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speedKmh: number;
  altitudeM: number;
  throttle: number;
  regionAr: string;
  promptAr: string | null;
  notificationAr: string | null;
  routeTarget: { x: number; z: number; labelAr: string } | null;
  routePoints: Array<{ x: number; z: number }>;
  routeDistanceM: number;
  routeEtaSpeedMps: number;
  beaconScreen: { x: number; y: number; visible: boolean } | null;
  activeElevator: ActiveElevatorUI | null;
  nearElevatorId: string | null;
  teleporting: boolean;
  muted: boolean;
  timeOfDay: TimeOfDay;
  quality: GraphicsQuality;
  vehicleGearMode: GearMode;
  vehicleAutoGear: number;
  vehicleDriveMode: DriveMode;
  vehicleRpm: number;
  vehicleSteerAngle01: number;
  vehicleGas: boolean;
  vehicleBrake: boolean;
  vehicleHandbrake: boolean;
  vehicleKind: GroundVehicleKind;
  vehicleOnAsphalt: boolean;
  vehicleStuck: boolean;
  vehicleEngineRunning: boolean;
  hasMountedWeapon: boolean;
  hasNativeInterior: boolean;
  tankAmmo: number;
  hitMarkerTimer: number;
  tabletOpen: boolean;
  tabletSystem: TabletSystemKind;
  tabletAmmo: number;
  tabletStationX: number;
  tabletStationZ: number;
  tabletUnits: TabletUnitMarker[];
  droneCameraActive: boolean;
  droneChoiceOpen: boolean;
  droneThermal: boolean;
  droneAltM: number;
  droneSpeedKmh: number;
  droneYaw: number;
  droneZoom: 1 | 2 | 4;
  droneSignalPct: number;
  droneX: number;
  droneZ: number;
  droneTargetDistM: number;
  droneMissilesLeft: number;
  droneTakeoffPhase: DroneTakeoffPhase;
  jetAirborne: boolean;
  jetGearDown: boolean;
  jetProfile: JetModelVariant;
  squadMenuOpen: boolean;
  squadOrder: SquadOrderId;
  squadCount: number;
  squadMembers: SquadMemberRosterItem[];
  nearSquad: boolean;
  squadSubtitleAr: string | null;
  enemyKills: number;
  wantedLevel: number;
  vehicleBoost: boolean;
  nearVehicle: boolean;
  nearJet: boolean;
  nearDrone: boolean;
  nearSupportStationKind: TabletSystemKind | null;
  radioPlaying: boolean;
  prone: boolean;
  loadProgress: number;
  loadStageAr: string;
  fps: number;
}

interface DrivableEntity {
  id: string;
  kind: 'jet' | 'tank' | 'vehicle' | 'pickup' | 'truck' | 'bike';
  faction: Faction;
  mesh: THREE.Group;
  rig?: VehicleRig;
  physics?: VehiclePhysicsState;
  afterburner?: THREE.Mesh;
  jetRig?: JetGlbRig;
  jetProfile?: JetModelVariant;
  jetGearDown?: boolean;
  jetGearProgress?: number;
  jetHardpointIdx?: number;
  jetAirborne?: boolean;
  worldX: number;
  worldY: number;
  worldZ: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  throttle: number;
  hp?: number;
  maxHp?: number;
  destroyed?: boolean;
  isEnemy6x6?: boolean;
  crashState?: 'flying' | 'burning' | 'crashed';
  crashTimer?: number;
  patrolAir?: boolean;
  fireCooldown?: number;
  seatedPassengersGroup?: THREE.Group;
}

interface SoldierAiEntity {
  id: string;
  faction: 'friendly' | 'enemy';
  nameAr?: string;
  roleAr?: string;
  selected?: boolean;
  rig: SoldierRig;
  worldX: number;
  worldY: number;
  worldZ: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  homeX: number;
  homeZ: number;
  patrolPhase: number;
  fireCooldown: number;
  inVehicle?: boolean;
  assignedVehicleId?: string;
}

interface SupportStation {
  id: string;
  kind: TabletSystemKind;
  faction: Faction;
  worldX: number;
  worldZ: number;
  yaw: number;
  ammo: number;
  maxAmmo: number;
  mlrsRig?: MlrsRig;
  howitzerRig?: HowitzerRig;
  droneRig?: DroneRig;
}

interface MissileProjectile {
  mesh: THREE.Mesh;
  worldPos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  isArtillery: boolean;
  isMlrsRocket?: boolean;
  gravity?: number;
  blastRadius?: number;
  blastDamage?: number;
  fromEnemy?: boolean;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function canRenderHalfFloat(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    if (!gl || gl.isContextLost()) return false;
    if (renderer.capabilities.isWebGL2) {
      return Boolean(gl.getExtension('EXT_color_buffer_float'));
    }
    return Boolean(gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float'));
  } catch {
    return false;
  }
}

let _activeReflectorPass = false;

/** Final cinematic color grading pass inserted right before OutputPass */
const ColorGradingShader = {
  name: 'ColorGradingShader',
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1.12 },
    uVignette: { value: 0.22 },
    uGrain: { value: 0.02 },
    uTime: { value: 0.0 },
    uThermal: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uTime;
    uniform float uThermal;
    varying vec2 vUv;

    float cgHash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = max(tex.rgb, vec3(0.0));

      // Gentle S-curve contrast preserving HDR highlight headroom for OutputPass ACES
      vec3 softC = c / (1.0 + c);
      vec3 sCurve = softC * softC * (3.0 - 2.0 * softC);
      c = mix(c, sCurve * (1.0 + c), 0.24);

      // Split-toning: cool slate-teal shadows & warm golden-amber highlights
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = 1.0 - smoothstep(0.02, 0.34, luma);
      float highlightMask = smoothstep(0.28, 0.92, luma);
      c *= mix(vec3(1.0), vec3(0.88, 0.99, 1.09), shadowMask * 0.65);
      c *= mix(vec3(1.0), vec3(1.08, 1.00, 0.87), highlightMask * 0.65);

      // Saturation boost (1.12)
      float gradedLuma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(gradedLuma), c, uSaturation);

      // Real-time FLIR Thermal Sensor Filter when tactical drone thermal is active
      if (uThermal > 0.5) {
        float tL = clamp(pow(gradedLuma * 1.45, 0.82), 0.0, 1.0);
        float hot = smoothstep(0.55, 0.98, tL);
        vec3 coldCol = vec3(0.04, 0.06, 0.11);
        vec3 midCol = vec3(0.52, 0.56, 0.58);
        vec3 hotCol = vec3(1.0, 0.96, 0.78);
        vec3 flir = mix(coldCol, midCol, smoothstep(0.0, 0.62, tL));
        flir = mix(flir, hotCol, hot);
        // Subtle crisp scanline overlay
        float scan = 0.95 + 0.05 * sin(vUv.y * 540.0 + uTime * 8.0);
        c = flir * scan;
      }

      // Soft cinematic vignette (0.22)
      vec2 vPos = (vUv - 0.5) * vec2(1.06, 1.0);
      float vig = smoothstep(0.88, 0.26, length(vPos));
      c *= mix(1.0 - (uThermal > 0.5 ? 0.34 : uVignette), 1.0, vig);

      // Subtle animated film grain (0.02), weighted toward midtones
      float grain = cgHash(vUv * 1024.0 + vec2(uTime * 17.3, uTime * 31.7)) - 0.5;
      float midMask = smoothstep(0.0, 0.14, gradedLuma) * (1.0 - smoothstep(0.75, 1.25, gradedLuma));
      c += grain * (uThermal > 0.5 ? 0.042 : uGrain) * (0.35 + 0.65 * midMask);

      gl_FragColor = vec4(max(c, vec3(0.0)), tex.a);
    }
  `,
};

export class AlQadarifEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: HudSnapshot) => void;
  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private colorGradingPass: ShaderPass | null = null;
  private texPack!: ProceduralTexturePack;
  private sound = new SoundEngine();
  private worldGroup!: THREE.Group;
  private destruction!: DestructionSystem;
  private tireTracks!: TireTrackSystem;

  // Lighting & Sky
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private skyMesh!: THREE.Mesh;
  private skyUniforms!: {
    uTopColor: { value: THREE.Color };
    uMidColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uHazeColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uCloudColor: { value: THREE.Color };
    uCloudShadow: { value: THREE.Color };
    uFogColor: { value: THREE.Color };
    uTime: { value: number };
    uNightFactor: { value: number };
    uMieStrength: { value: number };
  };
  private dustPoints!: THREE.Points;
  private dustPositions!: Float32Array;
  private dustUniforms!: {
    uTime: { value: number };
    uColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uOpacity: { value: number };
    uNightFactor: { value: number };
    uPointScale: { value: number };
  };
  private cityFacadeMat!: THREE.MeshStandardMaterial;
  private volumetricShaders: Array<{ mat: THREE.ShaderMaterial; kind: VolumetricKind }> = [];
  private searchlightPivots: Array<{ pivot: THREE.Group; phase: number; baseY: number }> = [];
  private skylightMats: THREE.MeshStandardMaterial[] = [];
  private reflectors: Reflector[] = [];
  private reflectorMeta: Array<{
    reflector: Reflector;
    shader: THREE.ShaderMaterial;
    fallbackMesh: THREE.Mesh;
    worldX: number;
    worldZ: number;
    maxDistSq: number;
    kind: 'lobby' | 'puddle' | 'oil' | 'water';
  }> = [];
  private mobileReflectionFallbacks: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    baseOpacity: number;
    kind: 'lobby' | 'puddle' | 'oil' | 'water';
  }> = [];
  private canUseHalfFloatRT = false;
  private contextLost = false;
  private _reflectorCandidates: Array<{ idx: number; distSq: number }> = [];

  // World entities
  private buildings: BuildingCollisionData[] = [];
  private vehicleColliders: VehicleColliderBox[] = [];
  private gateBooms: Array<{ pivot: THREE.Group; worldX: number; worldZ: number; openProgress: number; sideDir: number }> = [];
  private elevators: ElevatorController[] = [];
  private doors: DoorController[] = [];
  private rotors: THREE.Group[] = [];
  private flagShaders: THREE.ShaderMaterial[] = [];
  private vehicles: DrivableEntity[] = [];
  private missiles: MissileProjectile[] = [];
  private soldiers: SoldierAiEntity[] = [];
  private supportStations: SupportStation[] = [];
  private vfx!: CombatVfxSystem;
  private cockpit: ArmoredCockpitSystem | null = null;
  private beaconGroup!: THREE.Group;

  // Player state
  private gameMode: GameMode = 'title';
  private traversal: TraversalMode = 'foot';
  private activeVehicle: DrivableEntity | null = null;
  private health = 100;
  private armor = 100;
  private originX = 0;
  private originZ = 0;
  private playerX = INITIAL_SPAWN.x;
  private playerY = 0;
  private playerZ = INITIAL_SPAWN.z;
  private velY = 0;
  private yaw = INITIAL_SPAWN.yaw;
  private pitch = -0.04;
  private grounded = true;
  private thirdPerson = false;
  private crouching = false;
  private ads = false;

  // Weapons
  private weaponId: WeaponId = 'rifle';
  private magAmmo: Record<WeaponId, number> = { fists: 0, pistol: 15, rifle: 30, rpg: 1 };
  private reserveAmmo: Record<WeaponId, number> = { fists: 0, pistol: 90, rifle: 180, rpg: 10 };
  private fireCooldown = 0;
  private reloadTimer = 0;
  private reloadTotal = 1.6;
  private reloadMagDropped = false;
  private reloadRackPlayed = false;
  private muzzleTimer = 0;
  private recoilKick = 0;
  private hitMarkerTimer = 0;
  private enemyKills = 0;
  private weaponModels = new Map<WeaponId, DetailedWeaponViewModel>();
  private weaponRig = new THREE.Group();
  private thirdPersonAvatar!: THREE.Group;
  private soldierRig!: SoldierRig;
  private pmremGen!: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private envBuiltForTod: TimeOfDay | null = null;

  // Camera & Juice
  private trauma = 0;
  private hitstopTimer = 0;
  private headBobPhase = 0;
  private stepAccum = 0;
  private currentFov = 68;
  private timeOfDay: TimeOfDay = 'day';
  private quality: GraphicsQuality;
  private elapsed = 0;
  private lastTime = 0;
  private frameId = 0;
  private disposed = false;
  private snapshotAccum = 0;

  // Route & Teleport
  private routeTarget: { x: number; z: number; labelAr: string } | null = null;
  private routePoints: Array<{ x: number; z: number }> = [];
  private teleporting = false;
  private notificationAr: string | null = null;
  private notificationTimer = 0;
  private activeElevator: ElevatorController | null = null;

  // Input state
  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private touchFiring = false;
  private mouseFiring = false;
  private pointerDown = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private vehicleTouchSteer = 0;
  private vehicleTouchGas = false;
  private vehicleTouchBrake = false;
  private vehicleTouchHandbrake = false;
  private vehicleHornActive = false;
  private vehicleHornKey = false;
  private lastVehicleOnAsphalt = true;
  private interiorYawOffset = 0;
  private interiorPitchOffset = 0;
  private exhaustAccum = 0;
  private _otherVehiclesBuf: Array<{ x: number; z: number; kind: GroundVehicleKind }> = [];
  private _footVehiclesBuf: FootVehicleObstacle[] = [];
  private _footVehicleOut = { x: 0, z: 0, hit: false };
  private tankAmmo = 24;
  private tankCooldown = 0;
  private tankRecoil = 0;
  private tankTurretYaw = 0;
  private tankCannonPitch = 0;
  private tankTouchFwd = 0;
  private tankTouchTurn = 0;
  private tankTouchStrafe = 0;
  private vehicleWeaponFiring = false;
  private vehicleWeaponCooldown = 0;
  private vehicleWeaponRecoil = 0;
  private mlrsSalvoCamTimer = 0;
  private mlrsCamPos = new THREE.Vector3();
  private mlrsCamLook = new THREE.Vector3();
  private mlrsMuzzleTmp = new THREE.Vector3();
  private currentFootSpeedMps = 0;
  private prone = false;
  private vehicleBoost = false;
  private radioPlaying = false;
  private wantedLevel = 0;
  private wantedDecayTimer = 0;
  private radioChatterTimer = 14;
  private worldLife: WorldLifeSystem | null = null;
  private bootCoreReady = false;
  private backgroundChunkIdx = 0;
  private backgroundTimerId = 0;
  private _verifyHoldCam = false;
  private _shadowTick = 0;
  private loadProgress = 10;
  private loadStageAr = 'تهيئة المحرك ثلاثي الأبعاد...';
  private damageFlashTimer = 0;

  // Tactical Tablet, Drone & Friendly AI Squad state
  private tabletOpen = false;
  private activeStation: SupportStation | null = null;
  private droneCameraActive = false;
  private droneChoiceOpen = false;
  private droneThermal = false;
  private dronePadX = INITIAL_SPAWN.x + 18;
  private dronePadZ = INITIAL_SPAWN.z + 36;
  private droneWorldX = INITIAL_SPAWN.x + 18;
  private droneWorldY = 1.02;
  private droneWorldZ = INITIAL_SPAWN.z + 36;
  private droneYaw = -Math.PI / 2;
  private droneGimbalPitch = -0.34;
  private dronePitchBank = 0;
  private droneRollBank = 0;
  private droneVelX = 0;
  private droneVelY = 0;
  private droneVelZ = 0;
  private droneSpeedKmh = 0;
  private droneZoom: 1 | 2 | 4 = 1;
  private droneSignalPct = 100;
  private droneTouchMove = { x: 0, y: 0 };
  private droneTouchClimb = 0;
  private droneTargetDistM = 120;
  private droneOrbitX = INITIAL_SPAWN.x + 180;
  private droneOrbitZ = INITIAL_SPAWN.z - 120;
  private droneOrbitAngle = 0;
  private droneMissilesLeft = 4;
  private droneActive = false;
  private droneTakeoffPhase: DroneTakeoffPhase = 'parked';
  private droneGroundSpeed = 0;
  private droneObliqueCam!: THREE.PerspectiveCamera;
  private jetTouchThrottleDelta = 0;
  private squadMenuOpen = false;
  private squadOrder: SquadOrderId = 'hold';
  private squadGuardX = INITIAL_SPAWN.x;
  private squadGuardZ = INITIAL_SPAWN.z;
  private squadSubtitleAr: string | null = null;
  private squadSubtitleTimer = 0;
  private convoyVehicle: DrivableEntity | null = null;
  private aiTickAccum = 0;
  private _lastUnitsSnapshot: TabletUnitMarker[] = [];

  // Reusable scratch math (zero GC in loop)
  private _raycaster = new THREE.Raycaster();
  private _ndcCenter = new THREE.Vector2(0, 0);
  private _tmpVec3 = new THREE.Vector3();
  private _tmpVec3B = new THREE.Vector3();
  private _tmpForward = new THREE.Vector3();
  private _tmpRight = new THREE.Vector3();
  private _tmpNormal = new THREE.Vector3();
  private _tmpMatrix = new THREE.Matrix4();
  private _tmpColor = new THREE.Color();
  private _tmpVec3C = new THREE.Vector3();
  private _tmpVec3D = new THREE.Vector3();
  private _tmpVec3E = new THREE.Vector3();
  private _tmpUp = new THREE.Vector3(0, 1, 0);
  private _tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private fpsFrames = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private resizeObserver: ResizeObserver | null = null;
  private handleOrientationChange = (): void => {
    window.setTimeout(() => this.onResize(), 80);
  };

  constructor(container: HTMLElement, onSnapshot: (snap: HudSnapshot) => void, initialQuality: GraphicsQuality) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.quality = initialQuality;
    this.isSoftwareGl = detectSoftwareGl();

    this.loadProgress = 10;
    this.loadStageAr = 'تهيئة المحرك ثلاثي الأبعاد...';
    this.initRenderer();
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc99c6d);
    this.scene.fog = new THREE.FogExp2(0xc99c6d, 0.00055);
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.08, 9500);
    this.droneObliqueCam = new THREE.PerspectiveCamera(62, Math.max(1.2, w / Math.max(1, h * 0.36)), 0.5, 9500);
    this.scene.add(this.camera);
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
    this.buildSkyAndLighting();
    this.bindEvents();
    this.installVerifyHook();
    this.lastTime = performance.now();
    this.emitSnapshot();
    this.scheduleNextFrame();

    // Yield immediately so React paints the smooth dynamic loading bar before building textures/world!
    void this.runAsyncBoot();
  }

  private yieldSlice(ms = 0): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  private async runAsyncBoot(): Promise<void> {
    // Slice 1: Capped procedural CanvasTextures (256px mobile / 512px desktop) + PMREM environment
    await this.yieldSlice(0);
    if (this.disposed) return;
    this.loadProgress = 20;
    this.loadStageAr = 'تجهيز الخامات الخفيفة...';
    this.emitSnapshot();
    await this.yieldSlice(0);
    if (this.disposed) return;

    this.initSceneAssets();

    // Slice 2: Core spawn essentials only (Terrain + Highway + Friendly Base + VFX + Beacon)
    this.loadProgress = 34;
    this.loadStageAr = 'بناء نقطة الانطلاق...';
    this.emitSnapshot();
    await this.yieldSlice(0);
    if (this.disposed) return;

    this.buildWorldCore();

    // Slice 3: Player rig, armored 3D cockpit, post-processing, time-of-day, quality
    this.loadProgress = 46;
    this.loadStageAr = 'إعداد المركبة وقمرة القيادة...';
    this.emitSnapshot();
    await this.yieldSlice(0);
    if (this.disposed) return;

    this.buildPlayerAndWeapons();
    this.cockpit = buildArmoredCockpitSystem(this.texPack);
    this.cockpit.setVisible(false);
    // Anchor cockpit in scene (vehicle world/local space) so full 360° head rotation inspects doors, roof, seats & rear cabin!
    this.scene.add(this.cockpit.root);
    this.applyTimeOfDay(this.timeOfDay);
    this.applyQuality(this.quality);
    this.shiftFloatingOriginTo(this.playerX, this.playerZ);

    // Hit 50% -> jump cleanly to 100% so game opens IMMEDIATELY (target 2-5 seconds!)
    this.bootCoreReady = true;
    this.loadProgress = 100;
    this.loadStageAr = 'جاهز للانتشار!';
    this.emitSnapshot();

    // Stream distant zones asynchronously AFTER game opens so main thread never hangs!
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('verify') === '1') {
      this.flushPendingChunks();
    } else {
      this.scheduleNextBackgroundChunk(40);
    }
  }

  private scheduleNextBackgroundChunk(delayMs = 28): void {
    if (this.disposed || this.backgroundChunkIdx >= 5) return;
    this.backgroundTimerId = window.setTimeout(() => {
      if (this.disposed) return;
      this.runBackgroundChunk(this.backgroundChunkIdx++);
      if (this.backgroundChunkIdx < 5) {
        this.scheduleNextBackgroundChunk(28);
      }
    }, delayMs);
  }

  private runBackgroundChunk(idx: number): void {
    if (!this.bootCoreReady) return;
    if (idx === 0) {
      this.buildMilitaryCamp('enemy');
    } else if (idx === 1) {
      this.buildCentralCity();
    } else if (idx === 2) {
      this.buildDesertNatureAndGantries();
      const school = buildDestructibleSchool(this.worldGroup, this.destruction, this.texPack, 120, 140);
      for (const c of school.colliders) {
        this.vehicleColliders.push({ ...c, kind: 'building' });
      }
    } else if (idx === 3) {
      this.spawnSquadAndHostiles();
    } else if (idx === 4) {
      this.worldLife = buildWorldLifeSystem(this.texPack);
      this.worldGroup.add(this.worldLife.group);
      for (const c of this.worldLife.colliders) {
        this.vehicleColliders.push(c);
      }
      this.buildDesertThatchedHuts();
      // Ready async GLB slots (no-op returning null while files are not uploaded yet — zero 404 errors)
      void loadAmericanRoadGlb();
      void loadDesertLandscapeGlb();
      this.collectVolumetricsAndSearchlights();
      this.applyTimeOfDay(this.timeOfDay);
    }
  }

  private buildDesertThatchedHuts(): void {
    const bPos = WORLD_LIFE_LANDMARKS.bedouinCamp;
    const oPos = WORLD_LIFE_LANDMARKS.oasis;
    // Carefully placed on dry desert sand, well clear of asphalt highway and oasis water basin (radius 52m)
    const placements: Array<{ id: string; x: number; z: number; scale: number; rotY: number }> = [
      // Bedouin Camp village cluster (replaces legacy procedural tent canopy around rug & campfire)
      { id: 'hut-bedouin-1', x: bPos.x - 5.8, z: bPos.z - 2.6, scale: 1.08, rotY: 0.45 },
      { id: 'hut-bedouin-2', x: bPos.x + 5.6, z: bPos.z - 2.2, scale: 0.96, rotY: -0.62 },
      { id: 'hut-bedouin-3', x: bPos.x - 1.2, z: bPos.z - 7.8, scale: 1.22, rotY: 0.12 },
      { id: 'hut-bedouin-4', x: bPos.x + 11.4, z: bPos.z + 3.4, scale: 0.92, rotY: -1.15 },
      // Oasis shoreline huts (strictly outside r=52m water basin on dry sand)
      { id: 'hut-oasis-1', x: oPos.x + 62, z: oPos.z - 14, scale: 1.06, rotY: -1.4 },
      { id: 'hut-oasis-2', x: oPos.x + 66, z: oPos.z + 4, scale: 0.94, rotY: -0.8 },
      { id: 'hut-oasis-3', x: oPos.x - 58, z: oPos.z + 34, scale: 1.12, rotY: 0.95 },
      // Desert highway roadside tukul stops
      { id: 'hut-desert-w1', x: -2150, z: 96, scale: 1.15, rotY: 0.3 },
      { id: 'hut-desert-w2', x: -2136, z: 109, scale: 0.95, rotY: -0.5 },
      { id: 'hut-desert-c1', x: -1350, z: -92, scale: 1.1, rotY: 2.6 },
      { id: 'hut-desert-e1', x: 1650, z: 108, scale: 1.18, rotY: -2.1 },
    ];

    loadThatchedHutGlb()
      .then((asset) => {
        if (this.disposed) return;
        const hutGroup = new THREE.Group();
        hutGroup.name = 'DesertThatchedHuts';
        const castShadow = this.quality !== 'mobile';

        for (const p of placements) {
          const groundY = getGroundHeight(p.x, p.z);
          const hut = buildThatchedHutInstance({
            id: p.id,
            asset,
            worldX: p.x,
            worldZ: p.z,
            groundY,
            scale: p.scale,
            rotY: p.rotY,
            sinkEmbed: 0.16,
            castShadow,
          });
          hutGroup.add(hut.group);

          // Tight solid collision box matching the hut's mud wall base so vehicles/players never clip inside
          this.vehicleColliders.push({
            minX: p.x - hut.radius,
            maxX: p.x + hut.radius,
            minZ: p.z - hut.radius,
            maxZ: p.z + hut.radius,
            height: hut.height,
            kind: 'building',
          });
        }

        this.worldGroup.add(hutGroup);

        // Hide the old procedural fabric tent canopy once the real GLB hut village is placed
        if (this.worldLife?.legacyBedouinTent) {
          this.worldLife.legacyBedouinTent.visible = false;
        }
      })
      .catch(() => {
        // Keep legacyBedouinTent visible cleanly if GLB fails to load
      });
  }

  private flushPendingChunks(): void {
    if (this.backgroundTimerId) {
      window.clearTimeout(this.backgroundTimerId);
      this.backgroundTimerId = 0;
    }
    while (this.backgroundChunkIdx < 5) {
      this.runBackgroundChunk(this.backgroundChunkIdx++);
    }
  }

  private installVerifyHook(): void {
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('verify') !== '1') return;
    (window as unknown as Record<string, unknown>).__gedarifVerify = {
      setPose: (x: number, y: number, z: number, yaw: number, pitch = 0) => {
        this.traversal = 'foot';
        this.activeVehicle = null;
        this.thirdPerson = false;
        this.thirdPersonAvatar.visible = false;
        this.weaponRig.visible = false;
        this.playerX = x;
        this.playerY = y;
        this.playerZ = z;
        this.yaw = yaw;
        this.pitch = pitch;
        this.velY = 0;
        this.grounded = true;
        this.shiftFloatingOriginTo(x, z);
        this.emitSnapshot();
      },
      getState: () => ({
        x: Math.round(this.playerX * 100) / 100,
        y: Math.round(this.playerY * 100) / 100,
        z: Math.round(this.playerZ * 100) / 100,
        yaw: Math.round(this.yaw * 1000) / 1000,
        traversal: this.traversal,
        vehicleId: this.activeVehicle?.id ?? null,
        gear: this.activeVehicle?.physics?.gearMode ?? null,
        steerAngle: this.activeVehicle?.physics?.steerAngle ?? 0,
        speedKmh: Math.round(Math.abs(this.activeVehicle?.speed ?? 0) * 3.6),
      }),
      listLocations: () => ({
        vehicles: this.vehicles.map((v) => ({ id: v.id, kind: v.kind, faction: v.faction, x: v.worldX, y: v.worldY, z: v.worldZ, yaw: v.yaw })),
        doors: this.doors.slice(0, 12).map((d) => ({ id: d.id, x: d.worldPos.x, y: d.worldPos.y, z: d.worldPos.z, isOpen: d.isOpen })),
        facilities: FACILITIES.filter((f) => f.faction === 'friendly').map((f) => ({ id: f.id, cat: f.category, x: f.x, z: f.z })),
        worldLife: WORLD_LIFE_LANDMARKS,
      }),
      boardVehicle: (id?: string) => {
        this.mlrsSalvoCamTimer = 0;
        const target = (id ? this.vehicles.find((v) => v.id === id) : this.vehicles.find((v) => v.kind === 'vehicle' && v.faction === 'friendly'));
        if (!target) return false;
        this.activeVehicle = target;
        this.traversal = target.kind === 'jet' ? 'jet' : 'vehicle';
        this.weaponRig.visible = false;
        this.thirdPersonAvatar.visible = false;
        this.thirdPerson = true;
        this.interiorYawOffset = 0;
        this.interiorPitchOffset = 0;
        this.yaw = target.yaw;
        this.shiftFloatingOriginTo(target.worldX, target.worldZ);
        if (target.kind !== 'jet') {
          const lx = target.worldX - this.originX;
          const lz = target.worldZ - this.originZ;
          const dist = target.kind === 'truck' ? 14.5 : target.kind === 'tank' ? 12.8 : 10.6;
          const height = target.kind === 'truck' ? 5.8 : 4.6;
          this.camera.position.set(lx + Math.sin(target.yaw) * dist, target.worldY + height, lz + Math.cos(target.yaw) * dist);
          this.camera.lookAt(lx - Math.sin(target.yaw) * 4.5, target.worldY + 1.85, lz - Math.cos(target.yaw) * 4.5);
        }
        this.emitSnapshot();
        return true;
      },
      exitVehicle: () => {
        this.activeVehicle = null;
        this.traversal = 'foot';
        this.weaponRig.visible = !this.thirdPerson;
        this.thirdPersonAvatar.visible = this.thirdPerson;
        this.emitSnapshot();
      },
      setDoorOpen: (id: string, open: boolean) => {
        const d = this.doors.find((x) => x.id === id);
        if (!d) return false;
        d.isOpen = open;
        d.openProgress = open ? 1 : 0;
        return true;
      },
      setTimeOfDay: (t: TimeOfDay) => this.applyTimeOfDay(t),
      setQuality: (q: GraphicsQuality) => this.applyQuality(q),
      setGear: (g: GearMode) => this.setVehicleGear(g),
      setThirdPerson: (v: boolean) => {
        this.thirdPerson = v;
        if (this.traversal === 'foot') {
          this.thirdPersonAvatar.visible = v;
          this.weaponRig.visible = !v;
        } else if (this.traversal === 'vehicle' && this.activeVehicle) {
          this.activeVehicle.mesh.visible = true;
          const nativeCab = Boolean(this.activeVehicle.rig?.hasNativeInterior);
          this.cockpit?.setVisible(!v && !nativeCab && this.activeVehicle.kind !== 'tank' && this.activeVehicle.kind !== 'bike');
        }
        this.emitSnapshot();
      },
      setCockpitView: (cockpitOn: boolean) => {
        this.thirdPerson = !cockpitOn;
        if (this.traversal === 'vehicle' && this.activeVehicle) {
          const nativeCab = Boolean(this.activeVehicle.rig?.hasNativeInterior);
          const hasCockpit = !nativeCab && this.activeVehicle.kind !== 'tank' && this.activeVehicle.kind !== 'bike';
          this.activeVehicle.mesh.visible = !(cockpitOn && hasCockpit);
          this.cockpit?.setVisible(cockpitOn && hasCockpit);
          if (cockpitOn && hasCockpit && this.activeVehicle.physics) {
            const p = this.activeVehicle.physics;
            this.cockpit?.updateInstruments({
              speedKmh: Math.abs(p.vForward) * 3.6,
              rpm01: p.rpm,
              steerAngle01: p.steerAngle / 0.62,
              gearMode: p.gearMode,
              autoGear: p.autoGear,
              driveMode: p.driveMode,
              handbrake: this.vehicleTouchHandbrake,
              lightsOn: true,
              radioPlaying: this.radioPlaying,
              playerX: this.activeVehicle.worldX,
              playerZ: this.activeVehicle.worldZ,
              playerYaw: this.activeVehicle.yaw,
              routePoints: this.routePoints,
              elapsed: this.elapsed,
            }, true);
          }
        }
        this.emitSnapshot();
      },
      fireTankCannon: () => this.fireTankCannon(),
      stepTank: (fwd: number, turn: number, strafe: number, steps = 16) => {
        this.tankTouchFwd = fwd;
        this.tankTouchTurn = turn;
        this.tankTouchStrafe = strafe;
        for (let i = 0; i < steps; i++) {
          this.elapsed += 0.04;
          this.updateGroundVehicle(0.04);
          this.tireTracks?.update(this.elapsed, 0.04);
        }
        this.emitSnapshot();
      },
      getReflectorInfo: () => ({
        quality: this.quality,
        count: this.reflectors.length,
        size: this.getReflectorSize(this.quality),
        visibleCount: this.reflectorMeta.filter((m) => m.reflector.visible).length,
        waterCount: this.reflectorMeta.filter((m) => m.kind === 'water').length,
        fallbackVisibleCount: this.mobileReflectionFallbacks.filter((f) => f.mesh.visible).length,
      }),
      getGlDiagnostics: () => {
        const gl = this.renderer.getContext();
        return {
          contextLost: this.contextLost || gl.isContextLost(),
          glError: gl.getError(),
          isSoftwareGl: this.isSoftwareGl,
          isWebGL2: this.renderer.capabilities.isWebGL2,
          canUseHalfFloatRT: this.canUseHalfFloatRT,
          hasComposer: Boolean(this.composer),
          reflectorCount: this.reflectors.length,
          activeReflectors: this.reflectorMeta.filter((m) => m.reflector.visible).length,
        };
      },
      stepVehicle: (gas: boolean, brake: boolean, steer: number, steps = 12) => {
        this.vehicleTouchGas = gas;
        this.vehicleTouchBrake = brake;
        this.vehicleTouchSteer = steer;
        for (let i = 0; i < steps; i++) {
          this.elapsed += 0.04;
          this.updateGroundVehicle(0.04);
          this.tireTracks?.update(this.elapsed, 0.04);
        }
        this.emitSnapshot();
      },
      placeVehicle: (id: string, x: number, z: number, yaw: number) => {
        const v = this.vehicles.find((it) => it.id === id);
        if (!v) return false;
        this.tireTracks?.breakVehicleTrail(v.id);
        v.worldX = x;
        v.worldZ = z;
        v.yaw = yaw;
        v.speed = 0;
        if (v.physics) {
          v.physics.x = x;
          v.physics.z = z;
          v.physics.yaw = yaw;
          v.physics.vx = 0;
          v.physics.vz = 0;
          v.physics.vForward = 0;
          v.physics.vLateral = 0;
        }
        const wp = v.rig?.wheelPositions ?? {
          fl: { lx: -1.16, lz: -1.58 },
          fr: { lx: 1.16, lz: -1.58 },
          rl: { lx: -1.16, lz: 1.58 },
          rr: { lx: 1.16, lz: 1.58 },
        };
        const pose = sampleFourWheelPose(x, z, yaw, wp.fl, wp.fr, wp.rl, wp.rr);
        v.worldY = pose.chassisY;
        this.shiftFloatingOriginTo(x, z);
        v.mesh.position.set(x, pose.chassisY, z);
        v.mesh.rotation.y = yaw;
        if (v.rig) v.rig.bodyGroup.rotation.set(pose.pitch, 0, -pose.roll);
        if (this.activeVehicle === v) {
          this.playerX = x;
          this.playerY = pose.chassisY;
          this.playerZ = z;
          this.yaw = yaw;
          const lx = x - this.originX;
          const lz = z - this.originZ;
          const dist = v.kind === 'truck' ? 14.5 : v.kind === 'tank' ? 12.8 : 10.6;
          this.camera.position.set(lx + Math.sin(yaw) * dist, pose.chassisY + 4.8, lz + Math.cos(yaw) * dist);
          this.camera.lookAt(lx - Math.sin(yaw) * 4.5, pose.chassisY + 1.85, lz - Math.cos(yaw) * 4.5);
        }
        this.emitSnapshot();
        return true;
      },
      advanceTracks: (seconds: number) => {
        this.elapsed += seconds;
        this.tireTracks?.update(this.elapsed, Math.min(0.1, seconds));
      },
      openTablet: (kind: TabletSystemKind = 'mlrs') => {
        const st = this.supportStations.find((s) => s.faction === 'friendly' && s.kind === kind) ?? this.supportStations[0] ?? null;
        if (!st) return false;
        this.activeStation = st;
        this.tabletOpen = true;
        this.droneCameraActive = false;
        this.droneChoiceOpen = false;
        this.emitSnapshot();
        return true;
      },
      openDroneChoice: () => {
        const st = this.supportStations.find((s) => s.faction === 'friendly' && s.kind === 'drone') ?? null;
        if (!st) return false;
        this.activeStation = st;
        this.tabletOpen = true;
        this.droneChoiceOpen = true;
        this.droneCameraActive = false;
        this.emitSnapshot();
        return true;
      },
      selectDroneMode: (mode: 'fly' | 'map') => {
        this.selectDroneMode(mode);
      },
      toggleDroneCamera: () => {
        this.toggleDroneCamera();
      },
      toggleDroneThermal: () => {
        this.toggleDroneThermal();
      },
      setDronePose: (x: number, y: number, z: number, yaw: number, pitch = -0.34) => {
        this.droneActive = true;
        this.droneWorldX = x;
        this.droneWorldY = y;
        this.droneWorldZ = z;
        this.droneYaw = yaw;
        this.droneGimbalPitch = pitch;
        this.shiftFloatingOriginTo(x, z);
        const st = this.supportStations.find((s) => s.droneRig);
        if (st?.droneRig) {
          st.droneRig.group.position.set(x, y, z);
          st.droneRig.group.rotation.set(0, yaw, 0);
        }
        this.emitSnapshot();
      },
      triggerStrike: (wx: number, wz: number) => {
        this.executeTabletStrike(wx, wz);
      },
      setSquadOrder: (order: SquadOrderId) => {
        this.setSquadOrder(order);
      },
      openSquadMenu: (open: boolean) => {
        this.squadMenuOpen = open;
        this.emitSnapshot();
      },
      getEnemyInfo: () => this.soldiers.filter((s) => s.faction === 'enemy' && s.alive).map((s) => ({ x: s.worldX, z: s.worldZ, hp: s.hp })),
      getEnemyVehicles: () => this.vehicles.filter((v) => v.faction === 'enemy').map((v) => ({ id: v.id, kind: v.kind, x: v.worldX, z: v.worldZ, destroyed: !!v.destroyed, isEnemy6x6: !!v.isEnemy6x6 })),
      destroyVehicle: (id: string) => {
        const v = this.vehicles.find((it) => it.id === id);
        if (v) this.damageVehicle(v, 9999);
      },
      killNearestEnemy: () => {
        const e = this.soldiers.find((s) => s.faction === 'enemy' && s.alive);
        if (e) this.damageSoldier(e, 999, 1, 0, true);
      },
      getSupportStations: () => this.supportStations.map((s) => ({ id: s.id, kind: s.kind, x: s.worldX, z: s.worldZ, faction: s.faction })),
      getCombatState: () => ({
        x: this.playerX,
        z: this.playerZ,
        enemyKills: this.enemyKills,
        promptAr: this.getContextPrompt(),
        squadOrder: this.squadOrder,
        convoyMoving: this.squadOrder === 'convoy_follow',
        collidersCount: this.vehicleColliders.length,
      }),
      renderNow: () => {
        if (this.tabletOpen && this.droneCameraActive) {
          this.weaponRig.visible = false;
          const dr = this.supportStations.find((s) => s.droneRig)?.droneRig;
          if (dr) dr.group.visible = false;
          this.camera.fov = 68 / this.droneZoom;
          this.camera.updateProjectionMatrix();
          this.camera.position.set(
            this.droneWorldX - this.originX,
            this.droneWorldY - 0.55,
            this.droneWorldZ - this.originZ,
          );
          this.camera.rotation.order = 'YXZ';
          this.camera.rotation.set(this.droneGimbalPitch, this.droneYaw, 0);
          this.renderer.render(this.scene, this.camera);
          return;
        }
        if (this.traversal === 'foot') {
          const lx = this.playerX - this.originX;
          const lz = this.playerZ - this.originZ;
          if (this.thirdPerson && this.soldierRig) {
            this.thirdPersonAvatar.visible = true;
            this.weaponRig.visible = false;
            this.thirdPersonAvatar.position.set(lx, this.playerY, lz);
            this.thirdPersonAvatar.rotation.y = this.yaw;
            animateSoldierRig(this.soldierRig, {
              speedMps: this.currentFootSpeedMps,
              maxRunSpeed: 12.2,
              crouching: this.crouching,
              grounded: this.grounded,
              ads: this.ads,
              weaponId: this.weaponId,
              pitchRad: this.pitch,
              recoil01: this.recoilKick,
              elapsedSec: this.elapsed,
              firstPersonHideHead: false,
            });
            const dist = 4.2;
            this.camera.position.set(
              lx + Math.sin(this.yaw) * dist,
              this.playerY + 2.25 + Math.sin(-this.pitch) * 1.1,
              lz + Math.cos(this.yaw) * dist,
            );
            this.camera.lookAt(lx, this.playerY + 1.15, lz);
          } else {
            this.camera.position.set(lx, this.playerY + 1.72, lz);
            this.camera.rotation.order = 'YXZ';
            this.camera.rotation.y = this.yaw;
            this.camera.rotation.x = this.pitch;
            this.camera.rotation.z = 0;
          }
        } else if (this.traversal === 'vehicle' && this.activeVehicle) {
          this.updateGroundVehicle(0.016);
          this.tireTracks?.update(this.elapsed, 0.016);
        }
        this.renderer.render(this.scene, this.camera);
      },
      renderFrom: (camX: number, camY: number, camZ: number, lookX: number, lookY: number, lookZ: number) => {
        this._verifyHoldCam = true;
        this.weaponRig.visible = false;
        if (this.thirdPerson && this.soldierRig) {
          const lx = this.playerX - this.originX;
          const lz = this.playerZ - this.originZ;
          this.thirdPersonAvatar.visible = true;
          this.thirdPersonAvatar.position.set(lx, this.playerY, lz);
          this.thirdPersonAvatar.rotation.y = this.yaw;
          animateSoldierRig(this.soldierRig, {
            speedMps: this.currentFootSpeedMps,
            maxRunSpeed: 12.2,
            crouching: this.crouching,
            grounded: this.grounded,
            ads: this.ads,
            weaponId: this.weaponId,
            pitchRad: this.pitch,
            recoil01: this.recoilKick,
            elapsedSec: this.elapsed,
            firstPersonHideHead: false,
          });
        }
        this.camera.position.set(camX - this.originX, camY, camZ - this.originZ);
        this.camera.lookAt(lookX - this.originX, lookY, lookZ - this.originZ);
        this.skyMesh.position.copy(this.camera.position);
        this.renderer.render(this.scene, this.camera);
      },
    };
  }

  private initRenderer(): void {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(this.getTargetDpr());
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.quality !== 'mobile';
    this.renderer.shadowMap.type = this.quality === 'ultra' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = this.quality === 'ultra' && !this.isSoftwareGl;
    this.canUseHalfFloatRT = canRenderHalfFloat(this.renderer);
    this.container.appendChild(this.renderer.domElement);
  }

  private isInAppBrowser(): boolean {
    if (typeof navigator === 'undefined') return false;
    return /FBAN|FBAV|Instagram|WhatsApp|Line\/|Twitter|Snapchat|; wv\)/i.test(navigator.userAgent || '');
  }

  private getTargetDpr(): number {
    if (this.isSoftwareGl) return 1;
    const cap = this.quality === 'ultra' ? 1.5 : this.quality === 'balanced' ? 1.1 : 1.0;
    return Math.min(window.devicePixelRatio || 1, cap);
  }

  private shouldUseHeavyEffects(q: GraphicsQuality = this.quality): boolean {
    return q === 'ultra' && !this.isSoftwareGl && !this.isInAppBrowser();
  }

  private getFogMultiplier(q: GraphicsQuality = this.quality): number {
    return q === 'mobile' ? 1.38 : q === 'balanced' ? 1.14 : 1.0;
  }

  private initSceneAssets(): void {
    // Cap CanvasTexture sizes aggressively for mobile speed (256px mobile / 512px desktop)
    setProceduralTextureMaxDim(this.quality === 'mobile' ? 256 : 512);
    // Procedural sky-matched environment map via PMREMGenerator (metals & glass never turn black!)
    this.pmremGen = new THREE.PMREMGenerator(this.renderer);
    this.pmremGen.compileEquirectangularShader();
    this.updateEnvironmentMap(this.timeOfDay);

    this.texPack = createTexturePack(this.renderer.capabilities.getMaxAnisotropy());
    this.destruction = new DestructionSystem(this.worldGroup, this.texPack);
    this.tireTracks = new TireTrackSystem(this.texPack, this.quality === 'mobile');
    this.worldGroup.add(this.tireTracks.group);
  }

  /** Builds a procedural desert sky-sphere + warm horizon bounce environment baked through PMREMGenerator */
  private updateEnvironmentMap(tod: TimeOfDay): void {
    if (!this.pmremGen || this.envBuiltForTod === tod) return;
    this.envBuiltForTod = tod;
    const envScene = new THREE.Scene();

    const palette =
      tod === 'day'
        ? { top: 0x1e5ca6, mid: 0x8bb6e0, horizon: 0xe8d4b2, ground: 0xa48458, sun: 0xfff3cf, intensity: 0.92 }
        : tod === 'dusk'
          ? { top: 0x142c54, mid: 0x465272, horizon: 0xdf8f4f, ground: 0x6f4d30, sun: 0xffd188, intensity: 0.82 }
          : { top: 0x04091a, mid: 0x0d1f3f, horizon: 0x1f3a60, ground: 0x0e1420, sun: 0xbcd8ff, intensity: 0.64 };

    // Sky dome gradient shell inside PMREM scene
    const skyGeo = new THREE.SphereGeometry(20, 20, 12);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(palette.top) },
        uMid: { value: new THREE.Color(palette.mid) },
        uHorizon: { value: new THREE.Color(palette.horizon) },
        uGround: { value: new THREE.Color(palette.ground) },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform vec3 uTop, uMid, uHorizon, uGround;
        varying vec3 vPos;
        void main() {
          float y = normalize(vPos).y;
          vec3 sky = y >= 0.0
            ? mix(uHorizon, mix(uMid, uTop, smoothstep(0.18, 0.9, y)), smoothstep(0.0, 0.45, y))
            : mix(uHorizon, uGround, smoothstep(0.0, -0.35, y));
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(skyGeo, skyMat));

    // Soft studio + sun bounce panels for crisp specular glints on metal weapons, gunmetal & tinted glass
    const sunCard = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 8),
      new THREE.MeshBasicMaterial({ color: palette.sun, side: THREE.DoubleSide }),
    );
    sunCard.position.set(-10, tod === 'day' ? 11 : 5, -7);
    sunCard.lookAt(0, 0, 0);
    envScene.add(sunCard);

    const fillCard = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 6),
      new THREE.MeshBasicMaterial({ color: tod === 'night' ? 0x3b587a : 0xffe6c4, side: THREE.DoubleSide }),
    );
    fillCard.position.set(11, 5, 9);
    fillCard.lookAt(0, 0, 0);
    envScene.add(fillCard);

    const prevTarget = this.envRenderTarget;
    this.envRenderTarget = this.pmremGen.fromScene(envScene, 0.035);
    this.scene.environment = this.envRenderTarget.texture;
    if ('environmentIntensity' in this.scene) {
      (this.scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = palette.intensity;
    }
    if (prevTarget) prevTarget.dispose();
    skyGeo.dispose();
    skyMat.dispose();
  }

  private buildSkyAndLighting(): void {
    // GLSL Atmospheric Sky Dome: Rayleigh/Mie horizon haze, low desert sun disc, backlit dust clouds & deep twilight night
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(0x132b54) },
      uMidColor: { value: new THREE.Color(0x3a547a) },
      uHorizonColor: { value: new THREE.Color(0xe09658) },
      uHazeColor: { value: new THREE.Color(0xf2ba7c) },
      uSunColor: { value: new THREE.Color(0xffdfa3) },
      uSunDir: { value: new THREE.Vector3(-0.32, 0.16, -0.93).normalize() },
      uCloudColor: { value: new THREE.Color(0xffd09a) },
      uCloudShadow: { value: new THREE.Color(0x3b354d) },
      uFogColor: { value: new THREE.Color(0xe8a668) },
      uTime: { value: 0 },
      uNightFactor: { value: 0 },
      uMieStrength: { value: 1.0 },
    };
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uHazeColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform vec3 uCloudColor;
        uniform vec3 uCloudShadow;
        uniform vec3 uFogColor;
        uniform float uTime;
        uniform float uNightFactor;
        uniform float uMieStrength;
        varying vec3 vWorldPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.52;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * noise2(p);
            p = rot * p * 2.04 + vec2(13.1, 7.7);
            a *= 0.48;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          vec3 sunDir = normalize(uSunDir);
          float elev = max(dir.y, 0.0);

          // Rayleigh vertical scattering gradient (deep zenith -> mid sky -> horizon)
          vec3 rayleigh = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, elev));
          rayleigh = mix(rayleigh, uTopColor, smoothstep(0.18, 0.88, elev));

          // Mie forward-scattering horizon dust haze band
          float sunDot = max(dot(dir, sunDir), 0.0);
          float horizonBand = exp(-elev * 7.2);
          float g = 0.72;
          float miePhase = (1.0 - g * g) / pow(max(1.0 + g * g - 2.0 * g * sunDot, 0.08), 1.5);
          vec3 sky = rayleigh + uHazeColor * horizonBand * (0.28 + 0.14 * miePhase * uMieStrength);

          // Anti-solar subtle twilight cool-down opposite the sun
          float opposite = clamp(-dot(dir.xz, sunDir.xz), 0.0, 1.0);
          sky = mix(sky, mix(uTopColor, uHorizonColor * 0.62, horizonBand), opposite * 0.25 * (1.0 - uNightFactor * 0.5));

          // Smoothly weld the horizon seam to THREE.FogExp2 color so distant silhouettes vanish with zero seam
          float fogSeam = smoothstep(0.11, 0.0, elev);
          sky = mix(sky, uFogColor, fogSeam * 0.94);

          // Below horizon blends cleanly into fog color
          if (dir.y < 0.0) {
            sky = mix(uFogColor, uFogColor * 0.85, smoothstep(0.0, -0.35, dir.y));
          }

          // Low desert sun disc (or crisp moon disc at night) with selective HDR core
          float discRadius = mix(0.99925, 0.99945, uNightFactor);
          float disc = smoothstep(discRadius - 0.00028, discRadius + 0.00018, sunDot);
          float innerGlow = pow(sunDot, mix(34.0, 56.0, uNightFactor)) * mix(0.32, 0.16, uNightFactor);
          float corona = pow(sunDot, mix(180.0, 260.0, uNightFactor)) * mix(0.75, 0.42, uNightFactor);
          sky += uSunColor * (innerGlow + corona) * uMieStrength;
          sky += uSunColor * disc * mix(2.1, 1.55, uNightFactor);

          // Backlit drifting desert dust clouds
          if (dir.y > 0.015) {
            vec2 cloudUv = (dir.xz / (dir.y + 0.24)) * 0.78 + vec2(uTime * 0.009, -uTime * 0.004);
            float c1 = fbm(cloudUv);
            float c2 = fbm(cloudUv * 1.9 + vec2(-uTime * 0.006, 4.2));
            float density = smoothstep(0.46, 0.78, c1 * 0.72 + c2 * 0.34);
            density *= smoothstep(0.015, 0.16, dir.y) * smoothstep(0.92, 0.28, dir.y);
            float backlit = pow(sunDot, 5.0) * 0.95 + pow(sunDot, 2.0) * 0.25;
            float ridge = smoothstep(0.42, 0.72, fbm(cloudUv + sunDir.xz * 0.14));
            vec3 cLit = mix(uCloudShadow, uCloudColor * (1.0 + backlit * 0.9), clamp(0.32 + (1.0 - ridge) * 0.55 + backlit * 0.5, 0.0, 1.0));
            sky = mix(sky, cLit, density * mix(0.68, 0.36, uNightFactor));
          }

          // Distinct deep twilight starfield for "ليل تكتيكي"
          if (uNightFactor > 0.01 && dir.y > 0.04) {
            vec2 sUv = dir.xz / (dir.y + 0.18) * 145.0;
            vec2 cell = floor(sUv);
            vec2 f = fract(sUv) - 0.5;
            float rnd = hash21(cell);
            if (rnd > 0.986) {
              float d = length(f);
              float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + rnd * 91.0);
              float star = smoothstep(0.18, 0.02, d) * twinkle;
              vec3 starTint = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.92, 0.78), fract(rnd * 37.3));
              sky += starTint * star * uNightFactor * smoothstep(0.04, 0.26, dir.y) * 1.9;
            }
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(8500, 48, 32), skyMat);
    this.scene.add(this.skyMesh);

    // Warm/Cool Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0x8faed4, 0x8f6b43, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffcf8f, 2.35);
    this.sunLight.position.set(-140, 110, -120);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.left = -95;
    this.sunLight.shadow.camera.right = 95;
    this.sunLight.shadow.camera.top = 95;
    this.sunLight.shadow.camera.bottom = -95;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle drifting desert dust motes (custom ShaderMaterial THREE.Points with sunlit scattering & distance fade)
    const dustCount = 420;
    this.dustPositions = new Float32Array(dustCount * 3);
    const dustSeeds = new Float32Array(dustCount * 3);
    const dustSizes = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 110;
      this.dustPositions[i * 3 + 1] = Math.random() * 24 + 0.4;
      this.dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 110;
      dustSeeds[i * 3] = Math.random() * Math.PI * 2;
      dustSeeds[i * 3 + 1] = 0.55 + Math.random() * 0.9;
      dustSeeds[i * 3 + 2] = Math.random();
      dustSizes[i] = 0.55 + Math.pow(Math.random(), 1.8) * 1.35;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeeds, 3));
    dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSizes, 1));
    this.dustUniforms = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xead0a8) },
      uSunColor: { value: new THREE.Color(0xffdfa3) },
      uSunDir: { value: new THREE.Vector3(-0.32, 0.16, -0.93).normalize() },
      uOpacity: { value: 0.44 },
      uNightFactor: { value: 0 },
      uPointScale: { value: Math.max(220, (this.container.clientHeight || window.innerHeight) * this.renderer.getPixelRatio() * 0.42) },
    };
    const dustMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: this.dustUniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        attribute float aSize;
        uniform float uTime;
        uniform float uPointScale;
        uniform vec3 uSunDir;
        varying float vAlpha;
        varying float vGlint;
        void main() {
          vec3 p = position;
          // Gentle swirling wind micro-drift around each mote's transported position
          p.x += sin(uTime * 0.45 * aSeed.y + aSeed.x) * 0.85;
          p.y += sin(uTime * 0.65 * aSeed.y + aSeed.x * 1.7) * 0.45;
          p.z += cos(uTime * 0.38 * aSeed.y + aSeed.x * 0.9) * 0.85;

          vec4 worldPos = modelMatrix * vec4(p, 1.0);
          vec3 toMote = worldPos.xyz - cameraPosition;
          float camDist = length(toMote);
          vec3 dir = toMote / max(camDist, 0.001);

          // Forward Mie glint when dust motes pass between camera and sun/moon
          vGlint = pow(max(dot(dir, normalize(uSunDir)), 0.0), 4.0) * (0.65 + 0.55 * aSeed.z);

          // Soft fade near lens and near wrapping box edge
          float nearFade = smoothstep(1.8, 6.2, camDist);
          float farFade = smoothstep(56.0, 26.0, camDist);
          float twinkle = 0.72 + 0.28 * sin(uTime * 1.4 * aSeed.y + aSeed.x * 3.1);
          vAlpha = nearFade * farFade * twinkle * (0.52 + 0.48 * aSeed.z);

          vec4 mvPos = viewMatrix * worldPos;
          gl_Position = projectionMatrix * mvPos;
          gl_PointSize = clamp((aSize * uPointScale * 1.05) / max(-mvPos.z, 1.5), 2.0, 20.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform vec3 uSunColor;
        uniform float uOpacity;
        uniform float uNightFactor;
        varying float vAlpha;
        varying float vGlint;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float d = length(c) * 2.0;
          if (d > 1.0) discard;
          float soft = pow(1.0 - d, 2.2);
          vec3 col = mix(uColor, uSunColor * 1.25, clamp(vGlint * mix(0.85, 0.5, uNightFactor), 0.0, 1.0));
          gl_FragColor = vec4(col, soft * vAlpha * uOpacity);
        }
      `,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.dustPoints.frustumCulled = false;
    this.dustPoints.renderOrder = 7;
    this.scene.add(this.dustPoints);
  }

  private buildWorldCore(): void {
    // 1. Fast-start 120 km² (+horizon apron) terrain mesh (higher resolution + exact height grid registered for zero dune sinking!)
    const segX = this.quality === 'mobile' ? 160 : 220;
    const segZ = this.quality === 'mobile' ? 104 : 140;
    const terrainW = 16200;
    const terrainD = 9200;
    const terrainGeo = new THREE.PlaneGeometry(terrainW, terrainD, segX, segZ);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const terrainHeights = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const vy = getGroundHeight(vx, vz);
      posAttr.setY(i, vy);
      terrainHeights[i] = vy;
    }
    registerRenderedTerrainHeightGrid(terrainHeights, segX, segZ, terrainW, terrainD);
    terrainGeo.computeVertexNormals();
    this.texPack.sandMap.repeat.set(95, 58);
    this.texPack.sandBump.repeat.set(95, 58);
    this.texPack.sandRoughness.repeat.set(95, 58);
    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.texPack.sandMap,
      bumpMap: this.texPack.sandBump,
      bumpScale: 0.42,
      roughnessMap: this.texPack.sandRoughness,
      roughness: 0.94,
    });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.receiveShadow = true;
    this.worldGroup.add(terrain);

    // 2. Road & Highway Network across all 120 km² (layered Y elevations + polygonOffset eliminate ALL HQ/intersection Z-fighting!)
    const makeRoadMat = (factor: number) =>
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.texPack.asphaltMap,
        bumpMap: this.texPack.asphaltBump,
        bumpScale: 0.11,
        roughnessMap: this.texPack.asphaltRoughness,
        roughness: 0.96,
        polygonOffset: true,
        polygonOffsetFactor: factor,
        polygonOffsetUnits: factor,
      });
    const roadMatHighway = makeRoadMat(-4);
    const roadMatEW = makeRoadMat(-2);
    const roadMatNS = makeRoadMat(-1);
    const roadMatDiag = makeRoadMat(-1.5);

    for (let segIdx = 0; segIdx < ROAD_SEGMENTS.length; segIdx++) {
      const seg = ROAD_SEGMENTS[segIdx];
      const trimmed = getTrimmedRoadSegment(seg);
      const fx = trimmed.fromX;
      const fz = trimmed.fromZ;
      const tx = trimmed.toX;
      const tz = trimmed.toZ;
      const dx = tx - fx;
      const dz = tz - fz;
      const len = Math.hypot(dx, dz);
      if (len < 2) continue;
      const geo = new THREE.PlaneGeometry(trimmed.width, len);
      geo.rotateX(-Math.PI / 2);
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) {
        uv.setY(i, uv.getY(i) * (len / 28));
      }
      // Align road surface strictly flush with sampleDriveSurfaceHeight (0.08m) so tires never sink or float while keeping layered Z-fighting separation
      const isEW = Math.abs(dx) >= Math.abs(dz) * 1.4;
      const isNS = Math.abs(dz) >= Math.abs(dx) * 1.4;
      const tierY = trimmed.isHighway ? 0.080 : isEW ? 0.074 : isNS ? 0.068 : 0.071;
      const microY = (segIdx % 7) * 0.0005;
      const mat = trimmed.isHighway ? roadMatHighway : isEW ? roadMatEW : isNS ? roadMatNS : roadMatDiag;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((fx + tx) / 2, tierY + microY, (fz + tz) / 2);
      mesh.rotation.y = Math.atan2(dx, dz);
      mesh.receiveShadow = true;
      this.worldGroup.add(mesh);
    }

    // 3. Build immediate spawn zone ONLY (Friendly West Base); distant chunks stream asynchronously!
    this.buildMilitaryCamp('friendly');

    // Initialize Combat VFX System
    this.vfx = new CombatVfxSystem(this.worldGroup, this.texPack, {
      onShellPing: () => this.sound.playShellPing(),
      onSpawnSmoke: (wx, wy, wz, colorHex, count, speed, life) => {
        this._tmpVec3B.set(wx - this.originX, wy, wz - this.originZ);
        this.destruction.spawnParticles(this._tmpVec3B, count, colorHex, speed, life);
      },
    });

    // 5. GPS Navigation Beacon Pillar (shown when a map route pin is active)
    this.beaconGroup = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.8, 280, 12, 1, true), beamMat);
    beam.position.y = 140;
    this.beaconGroup.add(beam);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 4.4, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.25;
    this.beaconGroup.add(ring);
    this.beaconGroup.visible = false;
    this.worldGroup.add(this.beaconGroup);
  }

  private buildMilitaryCamp(faction: Faction): void {
    const isFriendly = faction === 'friendly';
    const bounds = isFriendly ? FRIENDLY_BASE_COMPOUND : ENEMY_BASE_COMPOUND;
    const campSign = isFriendly ? 'معسكر الحلفاء' : 'معسكر العدو';
    const accent = isFriendly ? '#22c5a6' : '#ef4444';
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x767066,
      map: this.texPack.concreteMap,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    // Concrete base apron under compound
    const cw = bounds.maxX - bounds.minX;
    const cd = bounds.maxZ - bounds.minZ;
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(cw, cd), padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set((bounds.minX + bounds.maxX) / 2, 0.03, (bounds.minZ + bounds.maxZ) / 2);
    pad.receiveShadow = true;
    this.worldGroup.add(pad);

    // Camp perimeter blast walls (real extruded T-wall cross-section profile via InstancedMesh!)
    const wallPositions: Array<[number, number, number]> = [];
    for (let x = bounds.minX; x <= bounds.maxX; x += 28) {
      wallPositions.push([x, bounds.minZ, 0]);
      wallPositions.push([x, bounds.maxZ, 0]);
    }
    for (let z = bounds.minZ + 28; z < bounds.maxZ; z += 28) {
      if (Math.abs(z) < 42) continue; // road gate opening
      wallPositions.push([bounds.minX, z, Math.PI / 2]);
      wallPositions.push([bounds.maxX, z, Math.PI / 2]);
    }
    const tShape = new THREE.Shape();
    tShape.moveTo(-1.35, 0);
    tShape.lineTo(1.35, 0);
    tShape.lineTo(1.25, 0.55);
    tShape.lineTo(0.45, 0.85);
    tShape.lineTo(0.32, 5.2);
    tShape.lineTo(-0.32, 5.2);
    tShape.lineTo(-0.45, 0.85);
    tShape.lineTo(-1.25, 0.55);
    tShape.closePath();
    const twallGeo = new THREE.ExtrudeGeometry(tShape, { depth: 27.2, bevelEnabled: false });
    twallGeo.translate(0, 0, -13.6);
    twallGeo.rotateY(Math.PI / 2);
    const twallMat = new THREE.MeshStandardMaterial({
      color: isFriendly ? 0xbcb3a3 : 0xa38f84,
      map: this.texPack.concreteMap,
      roughness: 0.9,
    });
    const twallInst = new THREE.InstancedMesh(twallGeo, twallMat, wallPositions.length);
    wallPositions.forEach(([wx, wz, ry], i) => {
      this._tmpMatrix.makeRotationY(ry);
      this._tmpMatrix.setPosition(wx, 0, wz);
      twallInst.setMatrixAt(i, this._tmpMatrix);
      const v = 0.88 + ((i * 37) % 19) * 0.012;
      this._tmpColor.setRGB(v, v * 0.99, v * 0.97);
      twallInst.setColorAt(i, this._tmpColor);
    });
    twallInst.computeBoundingSphere();
    this.worldGroup.add(twallInst);

    // Register tall perimeter T-walls as hard solid vehicle colliders (height > 0.45m!)
    for (const [wx, wz, ry] of wallPositions) {
      const isVert = Math.abs(ry) > 0.5;
      this.vehicleColliders.push({
        minX: wx - (isVert ? 1.4 : 13.8),
        maxX: wx + (isVert ? 1.4 : 13.8),
        minZ: wz - (isVert ? 13.8 : 1.4),
        maxZ: wz + (isVert ? 13.8 : 1.4),
        height: 5.2,
        kind: 'wall',
      });
    }

    // Fortified Twin-Arch Concrete Gatehouse straddling main highway with animated boom barriers & guard booths
    const gateX = isFriendly ? bounds.maxX : bounds.minX;
    const gateBuilt = buildGatehouse(this.texPack, faction);
    gateBuilt.group.position.set(gateX, 0, 0);
    if (!isFriendly) gateBuilt.group.rotation.y = Math.PI;
    this.worldGroup.add(gateBuilt.group);
    // Record solid gatehouse pier colliders so vehicles stay inside the arch lanes
    for (const pz of [-11.5, 0, 11.5]) {
      this.vehicleColliders.push({
        minX: gateX - 3.0,
        maxX: gateX + 3.0,
        minZ: pz - 1.6,
        maxZ: pz + 1.6,
      });
    }
    for (let bi = 0; bi < gateBuilt.boomPivots.length; bi++) {
      this.gateBooms.push({
        pivot: gateBuilt.boomPivots[bi],
        worldX: gateX,
        worldZ: bi === 0 ? -9.8 : 9.8,
        openProgress: 0,
        sideDir: bi === 0 ? -1 : 1,
      });
    }

    // 4 Corner Watchtowers with volumetric searchlight beams
    for (const [tx, tz] of [
      [bounds.minX + 24, bounds.minZ + 24],
      [bounds.maxX - 24, bounds.minZ + 24],
      [bounds.minX + 24, bounds.maxZ - 24],
      [bounds.maxX - 24, bounds.maxZ - 24],
    ]) {
      const wt = buildWatchtower(this.texPack, faction);
      wt.position.set(tx, 0, tz);
      wt.lookAt(0, 0, 0);
      this.worldGroup.add(wt);
      this.vehicleColliders.push({
        minX: tx - 3.2,
        maxX: tx + 3.2,
        minZ: tz - 3.2,
        maxZ: tz + 3.2,
        height: 14,
        kind: 'building',
      });
    }

    const campFacs = FACILITIES.filter((f) => f.faction === faction);

    // 1. "مقر القيادة" (Command HQ - enterable, furnished, stairs + elevator to "السطح")
    const hq = campFacs.find((f) => f.category === 'hq')!;
    const hqData = buildEnterableBuilding(this.worldGroup, this.texPack, this.destruction, {
      id: hq.id,
      nameAr: hq.nameAr,
      signTextAr: 'مقر القيادة',
      worldX: hq.x,
      worldZ: hq.z,
      width: 24,
      depth: 18,
      floors: 4,
      faction,
      isHQ: true,
      hasElevator: true,
    });
    this.registerBuilding(hqData);

    // Flanking security watchtower overlooking HQ plaza with sweeping volumetric searchlight
    const hqTowerX = hq.x + (isFriendly ? 31 : -31);
    const hqTowerZ = hq.z + (isFriendly ? -16 : 16);
    const hqTower = buildWatchtower(this.texPack, faction);
    hqTower.position.set(hqTowerX, 0, hqTowerZ);
    hqTower.rotation.y = isFriendly ? Math.PI * 0.76 : -Math.PI * 0.24;
    this.worldGroup.add(hqTower);
    this.vehicleColliders.push({
      minX: hqTowerX - 3.2,
      maxX: hqTowerX + 3.2,
      minZ: hqTowerZ - 3.2,
      maxZ: hqTowerZ + 3.2,
      height: 14,
      kind: 'building',
    });

    // Selective real-time Fresnel planar Reflector inside Command HQ polished lobby (+ wet PBR & stretched specular fallback)
    this.addPlanarReflectiveSurface({
      x: hq.x - 1.5,
      y: 0.042,
      z: hq.z + 1.0,
      width: 11.5,
      depth: 8.5,
      kind: 'lobby',
      colorHex: 0x7c8582,
      maxDist: 160,
      withLiveReflector: true,
    });

    // Organic wet rainwater puddle on the HQ entrance plaza reflecting the building & flagpole
    this.addPlanarReflectiveSurface({
      x: hq.x - 7.0,
      y: 0.176,
      z: hq.z + (isFriendly ? 30 : -30),
      width: 7.4,
      depth: 5.4,
      rotationY: isFriendly ? 0.22 : -0.22,
      kind: 'puddle',
      colorHex: 0x8ea0ab,
      maxDist: 260,
      withLiveReflector: true,
    });

    // Courtyard Architectural Water Reservoir Pool right beside the HQ entrance path (clearly framed at spawn & title flyby)
    this.buildWaterReservoir(
      hq.x + 7.2,
      0.17,
      hq.z + (isFriendly ? 29 : -29),
      6.4,
      9.4,
      true,
    );

    // Larger Elevated Military Concrete Water Reservoir Basin flanking the outer plaza edge
    this.buildWaterReservoir(
      hq.x + (isFriendly ? 32.5 : -32.5),
      0.0,
      hq.z + (isFriendly ? 27 : -27),
      13.5,
      19.0,
      true,
    );

    // Curbed Interlocking Sandstone Entrance Plaza stopping the dashed asphalt road before HQ door
    const plazaW = 48;
    const plazaD = 38;
    const plazaCenterZ = isFriendly ? hq.z + 27 : hq.z - 27;
    const plazaMat = new THREE.MeshStandardMaterial({
      color: 0xd4c3aa,
      map: this.texPack.plazaTileMap,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const plazaDeck = new THREE.Mesh(new THREE.BoxGeometry(plazaW, 0.22, plazaD), plazaMat);
    plazaDeck.position.set(hq.x, 0.06, plazaCenterZ);
    plazaDeck.receiveShadow = true;
    this.worldGroup.add(plazaDeck);

    // Raised perimeter curbs around the entrance plaza + road-edge curbs
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x7b7163,
      map: this.texPack.concreteMap,
      roughness: 0.92,
    });
    const plazaEdgeZ = isFriendly ? hq.z + 46 : hq.z - 46;
    for (const [cx, cz, cw, cd] of [
      [hq.x - plazaW / 2, plazaCenterZ, 0.65, plazaD + 0.6],
      [hq.x + plazaW / 2, plazaCenterZ, 0.65, plazaD + 0.6],
      [hq.x - 16.5, plazaEdgeZ, 15.0, 0.65],
      [hq.x + 16.5, plazaEdgeZ, 15.0, 0.65],
    ]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.34, cd), curbMat);
      curb.position.set(cx, 0.17, cz);
      curb.castShadow = true;
      curb.receiveShadow = true;
      this.worldGroup.add(curb);
    }

    // Concrete Security Bollards with reflective warning bands lining the plaza threshold before the door
    const bollardGeo = new THREE.CylinderGeometry(0.24, 0.28, 1.08, 10);
    const bollardBandGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.16, 10);
    const bollardBandMat = new THREE.MeshStandardMaterial({
      color: isFriendly ? 0xe5b869 : 0xef4444,
      emissive: isFriendly ? 0x6b4e16 : 0x5c1111,
      emissiveIntensity: 0.45,
      roughness: 0.4,
    });
    const bollardCount = 12;
    const bollardInst = new THREE.InstancedMesh(bollardGeo, curbMat, bollardCount);
    const bollardBandInst = new THREE.InstancedMesh(bollardBandGeo, bollardBandMat, bollardCount);
    const bollardShadowGeo = new THREE.PlaneGeometry(1.35, 1.35);
    bollardShadowGeo.rotateX(-Math.PI / 2);
    const bollardShadowMat = new THREE.MeshBasicMaterial({
      map: this.texPack.contactShadowMap,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const bollardShadowInst = new THREE.InstancedMesh(bollardShadowGeo, bollardShadowMat, bollardCount);
    let bi = 0;
    for (let k = -5; k <= 5; k++) {
      if (Math.abs(k) === 0) continue; // wide pedestrian gap dead-center
      if (bi >= bollardCount) break;
      const bx = hq.x + k * 2.9;
      const bz = plazaEdgeZ - (isFriendly ? 0.6 : -0.6);
      this._tmpMatrix.makeTranslation(bx, 0.56, bz);
      bollardInst.setMatrixAt(bi, this._tmpMatrix);
      this._tmpMatrix.makeTranslation(bx, 0.88, bz);
      bollardBandInst.setMatrixAt(bi, this._tmpMatrix);
      this._tmpMatrix.makeTranslation(bx, 0.19, bz);
      bollardShadowInst.setMatrixAt(bi, this._tmpMatrix);
      this.vehicleColliders.push({
        minX: bx - 0.36,
        maxX: bx + 0.36,
        minZ: bz - 0.36,
        maxZ: bz + 0.36,
        height: 1.2,
        kind: 'pole',
      });
      bi++;
    }
    // Pair of flanking bollards framing the stepped entrance canopy
    for (const bx of [hq.x - 5.4, hq.x + 5.4]) {
      if (bi >= bollardCount) break;
      const bz = isFriendly ? hq.z + 14.5 : hq.z - 14.5;
      this._tmpMatrix.makeTranslation(bx, 0.56, bz);
      bollardInst.setMatrixAt(bi, this._tmpMatrix);
      this._tmpMatrix.makeTranslation(bx, 0.88, bz);
      bollardBandInst.setMatrixAt(bi, this._tmpMatrix);
      this._tmpMatrix.makeTranslation(bx, 0.19, bz);
      bollardShadowInst.setMatrixAt(bi, this._tmpMatrix);
      this.vehicleColliders.push({
        minX: bx - 0.36,
        maxX: bx + 0.36,
        minZ: bz - 0.36,
        maxZ: bz + 0.36,
        height: 1.2,
        kind: 'pole',
      });
      bi++;
    }
    bollardInst.count = bi;
    bollardBandInst.count = bi;
    bollardShadowInst.count = bi;
    bollardInst.computeBoundingSphere();
    bollardBandInst.computeBoundingSphere();
    bollardShadowInst.computeBoundingSphere();
    this.worldGroup.add(bollardInst, bollardBandInst, bollardShadowInst);

    // Rich foreground military dressing around HQ plaza (upgraded Tank & MRAP calibrated strictly to surface!)
    const plazaFrontZ = isFriendly ? hq.z + 32 : hq.z - 32;
    const plazaTankRig = buildChieftainTankRig(this.texPack, faction);
    const ptX = hq.x - 16.5;
    const ptYaw = isFriendly ? -0.35 : Math.PI + 0.35;
    const ptPose = sampleFourWheelPose(ptX, plazaFrontZ, ptYaw, plazaTankRig.wheelPositions.fl, plazaTankRig.wheelPositions.fr, plazaTankRig.wheelPositions.rl, plazaTankRig.wheelPositions.rr);
    plazaTankRig.group.position.set(ptX, ptPose.chassisY, plazaFrontZ);
    plazaTankRig.group.rotation.y = ptYaw;
    plazaTankRig.bodyGroup.rotation.set(ptPose.pitch, 0, -ptPose.roll);
    this.worldGroup.add(plazaTankRig.group);
    const plazaTankPhys = createVehiclePhysicsState(ptX, plazaFrontZ, ptYaw);
    this.vehicles.push({
      id: `${hq.id}-plaza-tank`,
      kind: 'tank',
      faction,
      mesh: plazaTankRig.group,
      rig: plazaTankRig,
      physics: plazaTankPhys,
      worldX: ptX,
      worldY: ptPose.chassisY,
      worldZ: plazaFrontZ,
      yaw: ptYaw,
      pitch: ptPose.pitch,
      roll: ptPose.roll,
      speed: 0,
      throttle: 0,
    });
    // Wet petroleum oil slick directly beneath the staging tank
    this.addPlanarReflectiveSurface({
      x: hq.x - 16.5,
      y: 0.176,
      z: plazaFrontZ + (isFriendly ? 0.8 : -0.8),
      width: 6.2,
      depth: 4.5,
      rotationY: isFriendly ? -0.35 : 0.35,
      kind: 'oil',
      colorHex: 0x3b4852,
      maxDist: 220,
      withLiveReflector: isFriendly,
    });

    const plaza4x4Rig = buildVartaImvRig(this.texPack);
    const p4x = hq.x + 15.8;
    const p4z = plazaFrontZ - (isFriendly ? 3.5 : -3.5);
    const p4Yaw = isFriendly ? 0.28 : Math.PI - 0.28;
    const p4Pose = sampleFourWheelPose(p4x, p4z, p4Yaw, plaza4x4Rig.wheelPositions.fl, plaza4x4Rig.wheelPositions.fr, plaza4x4Rig.wheelPositions.rl, plaza4x4Rig.wheelPositions.rr);
    plaza4x4Rig.group.position.set(p4x, p4Pose.chassisY, p4z);
    plaza4x4Rig.group.rotation.y = p4Yaw;
    plaza4x4Rig.bodyGroup.rotation.set(p4Pose.pitch, 0, -p4Pose.roll);
    this.worldGroup.add(plaza4x4Rig.group);
    this.vehicles.push({
      id: `${hq.id}-plaza-4x4`,
      kind: 'vehicle',
      faction,
      mesh: plaza4x4Rig.group,
      rig: plaza4x4Rig,
      physics: createVehiclePhysicsState(p4x, p4z, p4Yaw),
      worldX: p4x,
      worldY: p4Pose.chassisY,
      worldZ: p4z,
      yaw: p4Yaw,
      pitch: p4Pose.pitch,
      roll: p4Pose.roll,
      speed: 0,
      throttle: 0,
    });

    // NEW Armored MRAP GLB placed directly BESIDE the existing Ukrainian Varta IMV (does NOT replace Varta!)
    const newMrapRig = buildGlbMrapRig(this.texPack);
    const nmX = hq.x + 21.8;
    const nmZ = plazaFrontZ - (isFriendly ? 2.0 : -2.0);
    const nmYaw = isFriendly ? 0.22 : Math.PI - 0.22;
    const nmPose = sampleFourWheelPose(nmX, nmZ, nmYaw, newMrapRig.wheelPositions.fl, newMrapRig.wheelPositions.fr, newMrapRig.wheelPositions.rl, newMrapRig.wheelPositions.rr);
    newMrapRig.group.position.set(nmX, nmPose.chassisY, nmZ);
    newMrapRig.group.rotation.y = nmYaw;
    newMrapRig.bodyGroup.rotation.set(nmPose.pitch, 0, -nmPose.roll);
    this.worldGroup.add(newMrapRig.group);
    this.vehicles.push({
      id: `${hq.id}-mrap-glb`,
      kind: 'vehicle',
      faction,
      mesh: newMrapRig.group,
      rig: newMrapRig,
      physics: createVehiclePhysicsState(nmX, nmZ, nmYaw, '4wd', false),
      worldX: nmX,
      worldY: nmPose.chassisY,
      worldZ: nmZ,
      yaw: nmYaw,
      pitch: nmPose.pitch,
      roll: nmPose.roll,
      speed: 0,
      throttle: 0,
      hp: 360,
      maxHp: 360,
    });

    // Rideable Tactical Desert Dirt Bike parked prominently near HQ entrance!
    const bikeRig = buildDirtBikeRig();
    const bkX = hq.x + 8.0;
    const bkZ = plazaFrontZ - (isFriendly ? 12.0 : -12.0);
    const bkYaw = isFriendly ? -0.55 : Math.PI + 0.55;
    const bkY = sampleDriveSurfaceHeight(bkX, bkZ).y;
    bikeRig.group.position.set(bkX, bkY, bkZ);
    bikeRig.group.rotation.y = bkYaw;
    this.worldGroup.add(bikeRig.group);
    this.vehicles.push({
      id: `${hq.id}-dirt-bike`,
      kind: 'bike',
      faction,
      mesh: bikeRig.group,
      rig: bikeRig,
      physics: createVehiclePhysicsState(bkX, bkZ, bkYaw),
      worldX: bkX,
      worldY: bkY,
      worldZ: bkZ,
      yaw: bkYaw,
      pitch: 0,
      roll: 0,
      speed: 0,
      throttle: 0,
    });

    // User's 2018 Toyota Land Cruiser VXR (.glb) parked prominently right in front of HQ & player spawn road!
    if (isFriendly) {
      const lcRig = buildLandCruiserVxrRig(this.texPack);
      const lcX = hq.x - 3.6;
      const lcZ = plazaFrontZ + 18.5;
      const lcYaw = -0.12;
      const lcPose = sampleFourWheelPose(lcX, lcZ, lcYaw, lcRig.wheelPositions.fl, lcRig.wheelPositions.fr, lcRig.wheelPositions.rl, lcRig.wheelPositions.rr);
      lcRig.group.position.set(lcX, lcPose.chassisY, lcZ);
      lcRig.group.rotation.y = lcYaw;
      lcRig.bodyGroup.rotation.set(lcPose.pitch, 0, -lcPose.roll);
      this.worldGroup.add(lcRig.group);
      this.vehicles.push({
        id: `${hq.id}-land-cruiser`,
        kind: 'vehicle',
        faction,
        mesh: lcRig.group,
        rig: lcRig,
        physics: createVehiclePhysicsState(lcX, lcZ, lcYaw),
        worldX: lcX,
        worldY: lcPose.chassisY,
        worldZ: lcZ,
        yaw: lcYaw,
        pitch: lcPose.pitch,
        roll: lcPose.roll,
        speed: 0,
        throttle: 0,
        hp: 300,
        maxHp: 300,
      });

      // User's Soviet ZaAZ-S844W (.glb) parked cleanly on the open tiled plaza to the LEFT side of the HQ tank!
      const zaazRig = buildZaazRig(this.texPack);
      const zzX = hq.x - 23.8;
      const zzZ = plazaFrontZ - 3.5;
      const zzYaw = -0.18;
      const zzPose = sampleFourWheelPose(zzX, zzZ, zzYaw, zaazRig.wheelPositions.fl, zaazRig.wheelPositions.fr, zaazRig.wheelPositions.rl, zaazRig.wheelPositions.rr);
      zaazRig.group.position.set(zzX, zzPose.chassisY, zzZ);
      zaazRig.group.rotation.y = zzYaw;
      zaazRig.bodyGroup.rotation.set(zzPose.pitch, 0, -zzPose.roll);
      this.worldGroup.add(zaazRig.group);
      this.vehicles.push({
        id: `${hq.id}-zaaz`,
        kind: 'vehicle',
        faction,
        mesh: zaazRig.group,
        rig: zaazRig,
        physics: createVehiclePhysicsState(zzX, zzZ, zzYaw),
        worldX: zzX,
        worldY: zzPose.chassisY,
        worldZ: zzZ,
        yaw: zzYaw,
        pitch: zzPose.pitch,
        roll: zzPose.roll,
        speed: 0,
        throttle: 0,
        hp: 180,
        maxHp: 180,
      });
    }

    // Twin Animated Cloth Shader Flagpoles on detailed concrete pedestals flanking HQ Entrance (wide clear of sign)
    for (const sx of [-15.8, 15.8]) {
      const fx = hq.x + sx;
      const fz = hq.z + (isFriendly ? 15.2 : -15.2);
      const { group: poleGroup, shaderMaterial } = buildAnimatedFlagpole(this.texPack, faction);
      poleGroup.position.set(fx, 0.16, fz);
      poleGroup.rotation.y = sx < 0 ? 0.18 : -0.18;
      this.worldGroup.add(poleGroup);
      this.flagShaders.push(shaderMaterial);
      this.vehicleColliders.push({
        minX: fx - 0.85,
        maxX: fx + 0.85,
        minZ: fz - 0.85,
        maxZ: fz + 0.85,
        height: 15,
        kind: 'flagpole',
      });
    }

    // Flanking destructible cover walls & props moved CLEANLY OFF the main asphalt road onto the side curbs!
    const testWallZ = isFriendly ? hq.z + 52 : hq.z - 52;
    this.destruction.addDestructibleWallBay(this.worldGroup, hq.x - 18.0, 0, testWallZ, 6.2, 3.8, 0.45, 0, 0, 0);
    this.destruction.addDestructibleWallBay(this.worldGroup, hq.x + 18.0, 0, testWallZ, 6.2, 3.8, 0.45, 0, 0, 0);
    this.destruction.addProp(this.worldGroup, 'ammoCrate', hq.x - 11.4, 0.72, plazaEdgeZ + (isFriendly ? 2.2 : -2.2), 1.4, 1.1, 0.9, 0, 0, `${hq.id}-ac`);
    this.destruction.addProp(this.worldGroup, 'barrel', hq.x + 14.5, 0.72, testWallZ - (isFriendly ? 2.4 : -2.4), 0.85, 1.44, 0.85, 0, 0, `${hq.id}-brl`);
    // Wooden crate placed neatly onto the RIGHT concrete curb beside the bollard row (NOT on the road!)
    this.destruction.addProp(this.worldGroup, 'crate', hq.x + 11.4, 0.76, plazaEdgeZ + (isFriendly ? 2.2 : -2.2), 1.2, 1.2, 1.2, 0, 0, `${hq.id}-cr`);

    // Glossy petroleum oil slicks on the HQ approach asphalt road (visible ahead of spawn)
    this.addPlanarReflectiveSurface({
      x: hq.x - 3.3,
      y: 0.095,
      z: isFriendly ? hq.z + 52 : hq.z - 52,
      width: 4.8,
      depth: 3.4,
      rotationY: 0.38,
      kind: 'oil',
      colorHex: 0x3c4a56,
      maxDist: 220,
      withLiveReflector: isFriendly,
    });
    this.addPlanarReflectiveSurface({
      x: hq.x + 2.8,
      y: 0.095,
      z: isFriendly ? hq.z + 49 : hq.z - 49,
      width: 4.1,
      depth: 2.9,
      rotationY: -0.45,
      kind: 'oil',
      colorHex: 0x384650,
      maxDist: 220,
      withLiveReflector: isFriendly,
    });

    // 2. "القاعدة الجوية والمدرج" (1,800m Runway + Lighting + Hangars + ATC Tower + Flyable Fighter Jets)
    const air = campFacs.find((f) => f.category === 'airbase')!;
    const rwLen = 1800;
    const rwW = 46;
    const rwMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(rwW, rwLen),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.texPack.runwayMap,
        roughness: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    rwMesh.rotation.x = -Math.PI / 2;
    rwMesh.rotation.z = Math.PI / 2;
    rwMesh.position.set(air.x, 0.11, air.z);
    rwMesh.receiveShadow = true;
    this.worldGroup.add(rwMesh);

    // Runway Glowing Edge Beacons (InstancedMesh, HDR selective bloom)
    const beaconGeo = new THREE.SphereGeometry(0.45, 8, 8);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x101820,
      emissive: isFriendly ? 0x38bdf8 : 0xff4c4c,
      emissiveIntensity: 2.6,
      roughness: 0.2,
      toneMapped: false,
    });
    const lightCount = 48;
    const rwLights = new THREE.InstancedMesh(beaconGeo, beaconMat, lightCount);
    for (let i = 0; i < lightCount / 2; i++) {
      const lx = air.x - rwLen / 2 + 40 + (i / (lightCount / 2 - 1)) * (rwLen - 80);
      this._tmpMatrix.makeTranslation(lx, 0.55, air.z - rwW / 2 - 1.5);
      rwLights.setMatrixAt(i * 2, this._tmpMatrix);
      this._tmpMatrix.makeTranslation(lx, 0.55, air.z + rwW / 2 + 1.5);
      rwLights.setMatrixAt(i * 2 + 1, this._tmpMatrix);
    }
    rwLights.computeBoundingSphere();
    this.worldGroup.add(rwLights);

    // Properly Grounded Corrugated-Steel Quonset Arched Hangars with openable sliding doors & internal steel ribs
    for (let hi = 0; hi < 2; hi++) {
      const hx = hi === 0 ? air.x - 160 : air.x - 90;
      const hz = air.z + (isFriendly ? 78 : -78);
      const qh = buildQuonsetHangar(this.texPack, faction, 24, 34, 10.5);
      qh.group.position.set(hx, 0, hz);
      if (isFriendly) qh.group.rotation.y = Math.PI;
      this.worldGroup.add(qh.group);

      const hSign = createArabicSignboard('المدرج الجوي', this.texPack, { width: 8, height: 1.85, accent });
      hSign.position.set(hx, 11.4, hz + (isFriendly ? -17.3 : 17.3));
      if (isFriendly) hSign.rotation.y = Math.PI;
      this.worldGroup.add(hSign);

      // Register sliding steel hangar doors for E / interact toggle
      this.doors.push({
        id: `${air.id}-hangar-door-${hi}`,
        pivot: qh.group,
        worldPos: new THREE.Vector3(hx, 3.0, hz + (isFriendly ? -17 : 17)),
        isOpen: true,
        openProgress: 0.85,
        baseRotY: qh.group.rotation.y,
        kind: 'sliding',
        leftLeaf: qh.doorLeft,
        rightLeaf: qh.doorRight,
        closedLeftX: -3.35,
        closedRightX: 3.35,
        slideOffset: 5.2,
      });

      // Side stem-wall vehicle colliders so vehicles drive inside cleanly without clipping walls
      this.vehicleColliders.push(
        { minX: hx - 12.6, maxX: hx - 11.4, minZ: hz - 17, maxZ: hz + 17 },
        { minX: hx + 11.4, maxX: hx + 12.6, minZ: hz - 17, maxZ: hz + 17 },
      );
    }
    // Hangar concrete wet apron with Fresnel planar Reflector + puddle mask
    const apronZ = air.z + (isFriendly ? 52 : -52);
    const apronSlab = new THREE.Mesh(
      new THREE.BoxGeometry(106, 0.14, 30),
      new THREE.MeshStandardMaterial({
        color: 0x736c63,
        map: this.texPack.concreteMap,
        bumpMap: this.texPack.concreteBump,
        bumpScale: 0.04,
        roughnessMap: this.texPack.concreteRoughness,
        roughness: 0.88,
        metalness: 0.04,
      }),
    );
    apronSlab.position.set(air.x - 125, 0.03, apronZ);
    apronSlab.receiveShadow = true;
    this.worldGroup.add(apronSlab);
    this.addPlanarReflectiveSurface({
      x: air.x - 125,
      y: 0.115,
      z: apronZ,
      width: 84,
      depth: 24,
      kind: 'puddle',
      colorHex: 0x8a9aa6,
      maxDist: 420,
      withLiveReflector: true,
    });

    // Air Traffic Control Tower (enterable with stairs + elevator)
    const atc = buildEnterableBuilding(this.worldGroup, this.texPack, this.destruction, {
      id: `${air.id}-atc`,
      nameAr: 'برج المراقبة',
      signTextAr: 'المدرج الجوي',
      worldX: air.x + 120,
      worldZ: air.z + (isFriendly ? 66 : -66),
      width: 12,
      depth: 12,
      floors: 4,
      floorHeight: 4.4,
      faction,
      isHQ: false,
      hasElevator: true,
    });
    this.registerBuilding(atc);

    // Parked Real GLB Fighter Jets resting flush on asphalt apron (3 jets at friendly base: F-15E, F-2A, Su-57 slot!)
    const jetLineup: JetModelVariant[] = isFriendly ? ['f15e', 'f2a', 'su57'] : ['f15e', 'f2a'];
    for (let j = 0; j < jetLineup.length; j++) {
      const variant = jetLineup[j];
      const jx = air.x + (isFriendly ? 128 + j * 38 : -136 - j * 42);
      const jz = air.z + (j === 0 ? -12 : j === 1 ? 26 : -48) * (isFriendly ? 1 : -1);
      const groundY = sampleDriveSurfaceHeight(jx, jz).y;
      const jetRig = buildJetGlbRig(this.texPack, variant, !isFriendly);
      const jetYaw = isFriendly ? -Math.PI / 2 : Math.PI / 2;
      jetRig.group.position.set(jx, groundY, jz);
      jetRig.group.rotation.y = jetYaw;
      this.worldGroup.add(jetRig.group);
      this.vehicles.push({
        id: `${air.id}-jet-${variant}-${j}`,
        kind: 'jet',
        faction,
        mesh: jetRig.group,
        afterburner: jetRig.afterburner,
        jetRig,
        jetProfile: variant,
        jetGearDown: true,
        jetGearProgress: 1,
        jetHardpointIdx: 0,
        jetAirborne: false,
        worldX: jx,
        worldY: groundY,
        worldZ: jz,
        yaw: jetYaw,
        pitch: 0,
        roll: 0,
        speed: 0,
        throttle: 0,
        hp: variant === 'su57' ? 300 : variant === 'f15e' ? 280 : 240,
        maxHp: variant === 'su57' ? 300 : variant === 'f15e' ? 280 : 240,
        destroyed: false,
        crashState: 'flying',
        crashTimer: 0,
      });
    }

    // 3. "المدفعية وراجمات الصواريخ" (Interactive 105mm Howitzers & 5-LAUNCHER 6x6 MLRS Battery!)
    const art = campFacs.find((f) => f.category === 'artillery')!;
    const artSign = createArabicSignboard('المدفعية وبطارية الراجمات', this.texPack, { width: 10.5, height: 2.2, accent, subTextAr: campSign, doubleSided: true });
    artSign.position.set(art.x, 5.4, art.z - 26);
    this.worldGroup.add(artSign);
    const bermMat = new THREE.MeshStandardMaterial({ color: 0xb29a72, map: this.texPack.sandMap, roughness: 0.96 });
    const camoNetMat = new THREE.MeshStandardMaterial({ color: 0x6e6a4b, roughness: 0.92, side: THREE.DoubleSide });
    for (let i = 0; i < 2; i++) {
      const gx = art.x - 18 + i * 16;
      const howRig = buildHowitzerCannon(this.texPack, faction);
      const howYaw = isFriendly ? -Math.PI / 2 : Math.PI / 2;
      howRig.group.position.set(gx, 0, art.z - 8);
      howRig.group.rotation.y = howYaw;
      this.worldGroup.add(howRig.group);
      this.supportStations.push({
        id: `${art.id}-how-${i}`,
        kind: 'howitzer',
        faction,
        worldX: gx,
        worldZ: art.z - 8,
        yaw: howYaw,
        ammo: 18,
        maxAmmo: 18,
        howitzerRig: howRig,
      });
      // U-shaped earthen/sandbag blast revetment flanking gun position
      const bBack = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.1, 10.5), bermMat);
      bBack.position.set(gx + (isFriendly ? -6.5 : 6.5), 1.0, art.z - 8);
      this.worldGroup.add(bBack);
      for (const bz of [-5.2, 5.2]) {
        const bSide = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.8, 1.8), bermMat);
        bSide.position.set(gx + (isFriendly ? -3.0 : 3.0), 0.85, art.z - 8 + bz);
        this.worldGroup.add(bSide);
      }
    }
    // Full 5-Launcher MLRS Battery lined up side-by-side in firing formation (matching salvo reference!)
    const mlrsYaw = isFriendly ? -Math.PI / 2 : Math.PI / 2;
    const mlrsBaseX = art.x;
    const mlrsBaseZ = art.z + 22;
    // Earthen back berm running behind the 5-truck battery
    const batteryBerm = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 52), bermMat);
    batteryBerm.position.set(mlrsBaseX + (isFriendly ? -11 : 11), 1.15, mlrsBaseZ);
    this.worldGroup.add(batteryBerm);
    // Camouflage shade canopy beside launcher 5
    const camoCanopy = new THREE.Mesh(new THREE.PlaneGeometry(11, 8), camoNetMat);
    camoCanopy.rotation.x = -Math.PI / 2;
    camoCanopy.position.set(mlrsBaseX + (isFriendly ? -4 : 4), 3.9, mlrsBaseZ + 29);
    this.worldGroup.add(camoCanopy);
    for (let i = 0; i < 5; i++) {
      const mx = mlrsBaseX;
      const mz = mlrsBaseZ - 18 + i * 9;
      const mlrsRig = buildMlrsTruck(this.texPack, faction);
      mlrsRig.podPitchPivot.rotation.x = 0.56;
      mlrsRig.group.position.set(mx, 0, mz);
      mlrsRig.group.rotation.y = mlrsYaw;
      this.worldGroup.add(mlrsRig.group);
      this.supportStations.push({
        id: `${art.id}-mlrs-${i}`,
        kind: 'mlrs',
        faction,
        worldX: mx,
        worldZ: mz,
        yaw: mlrsYaw,
        ammo: 20,
        maxAmmo: 20,
        mlrsRig,
      });
      this.vehicleColliders.push({
        minX: mx - 4.4,
        maxX: mx + 4.4,
        minZ: mz - 2.6,
        maxZ: mz + 2.6,
        height: 2.9,
        kind: 'wall',
      });
    }

    // 4. "مستودع المدرعات والدبابات" (Armored bays with blast dividers & distinct Friendly/Enemy Tanks!)
    const arm = campFacs.find((f) => f.category === 'armor')!;
    const armSign = createArabicSignboard('المدرعات', this.texPack, { width: 8.5, height: 2.1, accent, doubleSided: true });
    armSign.position.set(arm.x, 5.2, arm.z - 24);
    this.worldGroup.add(armSign);
    const armPadMat = new THREE.MeshStandardMaterial({ color: 0x625d54, map: this.texPack.concreteMap, roughness: 0.9 });
    const armPad = new THREE.Mesh(new THREE.BoxGeometry(62, 0.16, 20), armPadMat);
    armPad.position.set(arm.x, 0.02, arm.z);
    armPad.receiveShadow = true;
    this.worldGroup.add(armPad);
    const dividerMat = new THREE.MeshStandardMaterial({ color: 0x7c7468, map: this.texPack.concreteMap, roughness: 0.92 });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xe5b82e });
    for (let d = 0; d < 4; d++) {
      const dx = arm.x - 27 + d * 18;
      const div = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3.2, 13.5), dividerMat);
      div.position.set(dx, 1.55, arm.z);
      div.castShadow = true;
      this.worldGroup.add(div);
      this.vehicleColliders.push({ minX: dx - 0.6, maxX: dx + 0.6, minZ: arm.z - 6.8, maxZ: arm.z + 6.8, height: 3.2, kind: 'wall' });
    }
    for (let i = 0; i < 3; i++) {
      const tx = arm.x - 18 + i * 18;
      const tz = arm.z;
      const pitMark = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 8.2), new THREE.MeshBasicMaterial({ color: 0x1b1c1f }));
      pitMark.rotation.x = -Math.PI / 2;
      pitMark.position.set(tx, 0.11, tz);
      this.worldGroup.add(pitMark);
      const tankRig = buildChieftainTankRig(this.texPack, faction);
      const tYaw = isFriendly ? -Math.PI / 2 : Math.PI / 2;
      const tPose = sampleFourWheelPose(tx, tz, tYaw, tankRig.wheelPositions.fl, tankRig.wheelPositions.fr, tankRig.wheelPositions.rl, tankRig.wheelPositions.rr);
      tankRig.group.position.set(tx, tPose.chassisY, tz);
      tankRig.group.rotation.y = tYaw;
      tankRig.bodyGroup.rotation.set(tPose.pitch, 0, -tPose.roll);
      this.worldGroup.add(tankRig.group);
      this.vehicles.push({
        id: `${arm.id}-tank-${i}`,
        kind: 'tank',
        faction,
        mesh: tankRig.group,
        rig: tankRig,
        physics: createVehiclePhysicsState(tx, tz, tYaw),
        worldX: tx,
        worldY: tPose.chassisY,
        worldZ: tz,
        yaw: tYaw,
        pitch: tPose.pitch,
        roll: tPose.roll,
        speed: 0,
        throttle: 0,
        hp: 420,
        maxHp: 420,
        destroyed: false,
        fireCooldown: 1.5 + i * 0.7,
      });
    }

    // 5. "المخازن / موقف العربات الحربية" — MASSIVE 180m × 120m Military Motor Pool & Weapons Depot!
    const mp = campFacs.find((f) => f.category === 'motorpool')!;
    const depotW = 180;
    const depotD = 120;
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x3f474d, roughness: 0.56, metalness: 0.7 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x262a2e, metalness: 0.78, roughness: 0.42 });
    const warehouseWallMat = new THREE.MeshStandardMaterial({ color: 0xa79980, map: this.texPack.concreteMap, roughness: 0.88 });
    const tankDrumMat = new THREE.MeshStandardMaterial({ color: 0xcab999, roughness: 0.62, metalness: 0.28 });

    const mpSign = createArabicSignboard('المخازن ومستودع العربات الحربية', this.texPack, { width: 15.0, height: 2.6, accent, doubleSided: true });
    mpSign.position.set(mp.x, 9.7, mp.z - 8.8);
    this.worldGroup.add(mpSign);

    // Massive 180m x 120m poured concrete depot yard slab
    const mpPad = new THREE.Mesh(new THREE.BoxGeometry(depotW, 0.16, depotD), armPadMat);
    mpPad.position.set(mp.x, 0.02, mp.z);
    mpPad.receiveShadow = true;
    this.worldGroup.add(mpPad);

    // Driving lane centerline & row markings across the 180m x 120m yard
    for (const laneZ of [-24, 18]) {
      const laneStripe = new THREE.Mesh(new THREE.PlaneGeometry(164, 0.35), yellowLineMat);
      laneStripe.rotation.x = -Math.PI / 2;
      laneStripe.position.set(mp.x, 0.115, mp.z + laneZ);
      this.worldGroup.add(laneStripe);
    }

    // Main central shade canopy (8.4m clear height) housing the 4 hero extracted drivable vehicles with open chase camera
    const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(68, 0.28, 17), steelMat);
    canopyRoof.position.set(mp.x, 8.4, mp.z);
    canopyRoof.castShadow = true;
    this.worldGroup.add(canopyRoof);
    for (const px of [-32, -16, 16, 32]) {
      for (const pz of [-7.8, 7.8]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 8.4, 8), postMat);
        post.position.set(mp.x + px, 4.2, mp.z + pz);
        this.worldGroup.add(post);
        this.vehicleColliders.push({
          minX: mp.x + px - 0.34,
          maxX: mp.x + px + 0.34,
          minZ: mp.z + pz - 0.34,
          maxZ: mp.z + pz + 0.34,
          height: 8.4,
          kind: 'pole',
        });
      }
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 14.2), yellowLineMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(mp.x + px, 0.115, mp.z);
      this.worldGroup.add(stripe);
    }
    const midStripe = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 14.2), yellowLineMat);
    midStripe.rotation.x = -Math.PI / 2;
    midStripe.position.set(mp.x, 0.115, mp.z);
    this.worldGroup.add(midStripe);

    // Secondary open-bay maintenance warehouse hangars on the north edge (z = mp.z - 42)
    for (const wxOff of [-48, 0, 48]) {
      const hx = mp.x + wxOff;
      const hz = mp.z - 42;
      const hRoof = new THREE.Mesh(new THREE.BoxGeometry(34, 0.4, 18), steelMat);
      hRoof.position.set(hx, 8.0, hz);
      hRoof.castShadow = true;
      this.worldGroup.add(hRoof);
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(34, 7.8, 0.9), warehouseWallMat);
      backWall.position.set(hx, 3.9, hz - 8.6);
      this.worldGroup.add(backWall);
      this.vehicleColliders.push({ minX: hx - 17, maxX: hx + 17, minZ: hz - 9.2, maxZ: hz - 8.0, height: 7.8, kind: 'building' });
      for (const side of [-16.6, 16.6]) {
        const sWall = new THREE.Mesh(new THREE.BoxGeometry(0.9, 7.8, 17.5), warehouseWallMat);
        sWall.position.set(hx + side, 3.9, hz);
        this.worldGroup.add(sWall);
        this.vehicleColliders.push({ minX: hx + side - 0.6, maxX: hx + side + 0.6, minZ: hz - 9, maxZ: hz + 9, height: 7.8, kind: 'building' });
      }
    }

    // East-wing Fuel Tank Farm (3 horizontal steel desert tanks on concrete cradles)
    for (let f = 0; f < 3; f++) {
      const fx = mp.x + 70;
      const fz = mp.z - 22 + f * 9.5;
      const fTank = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 14, 12), tankDrumMat);
      fTank.rotation.z = Math.PI / 2;
      fTank.position.set(fx, 2.8, fz);
      fTank.castShadow = true;
      this.worldGroup.add(fTank);
      this.vehicleColliders.push({ minX: fx - 7.3, maxX: fx + 7.3, minZ: fz - 2.3, maxZ: fz + 2.3, height: 4.9, kind: 'wall' });
    }

    // 4 Corner Guard Watchtowers
    for (const [txOff, tzOff] of [[-84, -54], [84, -54], [-84, 54], [84, 54]]) {
      const wx = mp.x + txOff;
      const wz = mp.z + tzOff;
      const legBox = new THREE.Mesh(new THREE.BoxGeometry(3.8, 8.5, 3.8), postMat);
      legBox.position.set(wx, 4.25, wz);
      this.worldGroup.add(legBox);
      const cabBox = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.8, 4.8), warehouseWallMat);
      cabBox.position.set(wx, 9.8, wz);
      this.worldGroup.add(cabBox);
      this.vehicleColliders.push({ minX: wx - 2.4, maxX: wx + 2.4, minZ: wz - 2.4, maxZ: wz + 2.4, height: 11.2, kind: 'building' });
    }

    // InstancedMesh Perimeter Blast T-Walls, Floodlight Poles & Fuel Drums (ultra-fast mobile draw calls!)
    const mpWallPositions: Array<[number, number, number]> = [];
    for (let x = -80; x <= 80; x += 8) {
      mpWallPositions.push([mp.x + x, mp.z - 58, 0]);
      if (Math.abs(x) > 16) mpWallPositions.push([mp.x + x, mp.z + 58, 0]); // wide southern entry gate!
    }
    for (let z = -50; z <= 50; z += 8) {
      mpWallPositions.push([mp.x + 88, mp.z + z, Math.PI / 2]);
      if (Math.abs(z) > 14) mpWallPositions.push([mp.x - 88, mp.z + z, Math.PI / 2]); // wide western gate!
    }
    const instWallGeo = new THREE.BoxGeometry(7.6, 2.6, 0.75);
    const instWalls = new THREE.InstancedMesh(instWallGeo, dividerMat, mpWallPositions.length);
    const mpDummy = new THREE.Object3D();
    mpWallPositions.forEach(([wx, wz, ry], idx) => {
      mpDummy.position.set(wx, 1.3, wz);
      mpDummy.rotation.set(0, ry, 0);
      mpDummy.scale.set(1, 1, 1);
      mpDummy.updateMatrix();
      instWalls.setMatrixAt(idx, mpDummy.matrix);
      const isRot = Math.abs(ry) > 0.5;
      this.vehicleColliders.push({
        minX: wx - (isRot ? 0.5 : 3.8),
        maxX: wx + (isRot ? 0.5 : 3.8),
        minZ: wz - (isRot ? 3.8 : 0.5),
        maxZ: wz + (isRot ? 3.8 : 0.5),
        height: 2.6,
        kind: 'wall',
      });
    });
    instWalls.instanceMatrix.needsUpdate = true;
    this.worldGroup.add(instWalls);

    // InstancedMesh Floodlight Poles (8 poles illuminating the depot rows)
    const lightPoles: Array<[number, number]> = [
      [-60, -24], [0, -24], [60, -24],
      [-60, 20], [0, 20], [60, 20],
      [-38, 42], [38, 42],
    ];
    const instPoleGeo = new THREE.CylinderGeometry(0.14, 0.18, 9.5, 6);
    const instPoles = new THREE.InstancedMesh(instPoleGeo, postMat, lightPoles.length);
    lightPoles.forEach(([lx, lz], idx) => {
      mpDummy.position.set(mp.x + lx, 4.75, mp.z + lz);
      mpDummy.rotation.set(0, 0, 0);
      mpDummy.updateMatrix();
      instPoles.setMatrixAt(idx, mpDummy.matrix);
      this.vehicleColliders.push({
        minX: mp.x + lx - 0.3,
        maxX: mp.x + lx + 0.3,
        minZ: mp.z + lz - 0.3,
        maxZ: mp.z + lz + 0.3,
        height: 9.5,
        kind: 'pole',
      });
    });
    instPoles.instanceMatrix.needsUpdate = true;
    this.worldGroup.add(instPoles);

    // InstancedMesh Ammo Crates & Fuel Drums along the depot edges
    const crateGeo = new THREE.BoxGeometry(1.3, 0.85, 0.9);
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x5c6244, map: this.texPack.woodCrateMap, roughness: 0.9 });
    const instCrates = new THREE.InstancedMesh(crateGeo, crateMat, 18);
    for (let c = 0; c < 18; c++) {
      const row = Math.floor(c / 6);
      const col = c % 6;
      mpDummy.position.set(mp.x - 74 + col * 2.1 + (row === 2 ? 12 : 0), 0.45, mp.z + 24 + row * 1.4);
      mpDummy.rotation.set(0, (c % 3) * 0.08, 0);
      mpDummy.updateMatrix();
      instCrates.setMatrixAt(c, mpDummy.matrix);
    }
    instCrates.instanceMatrix.needsUpdate = true;
    this.worldGroup.add(instCrates);

    // Organized DRIVABLE Depot Fleet: 4 hero extracted vehicles under main canopy + extra rows of armored MRAPs, pickups, 6x6 trucks & tanks!
    const warehouseSpecs: Array<{
      idSuffix: string;
      kind: 'pickup' | 'vehicle' | 'truck' | 'tank';
      xOff: number;
      zOff: number;
      build: () => VehicleRig;
    }> = [
      // Hero canopy row (4 extracted vehicles)
      { idSuffix: 'gedaref-tech', kind: 'pickup', xOff: -24, zOff: 0, build: () => buildGedarefTechnicalRig() },
      { idSuffix: 'tech-pickup', kind: 'pickup', xOff: -8, zOff: 0, build: () => buildWarehouseTechnicalPickupRig() },
      { idSuffix: 'mrap-desert', kind: 'vehicle', xOff: 8, zOff: 0, build: () => buildVartaImvRig(this.texPack) },
      { idSuffix: 'truck-6x6', kind: 'truck', xOff: 24, zOff: 0, build: () => buildWarehouseTruck6x6Rig() },
      // West staging row (extra weaponized Varta IMV MRAPs & technical pickups)
      { idSuffix: 'mrap-west-1', kind: 'vehicle', xOff: -58, zOff: -4, build: () => buildVartaImvRig(this.texPack) },
      { idSuffix: 'tech-west-1', kind: 'pickup', xOff: -46, zOff: -4, build: () => buildGedarefTechnicalRig() },
      { idSuffix: 'truck-west-1', kind: 'truck', xOff: -58, zOff: 34, build: () => buildWarehouseTruck6x6Rig() },
      { idSuffix: 'pickup-west-2', kind: 'pickup', xOff: -44, zOff: 34, build: () => buildWarehouseTechnicalPickupRig() },
      // South ready row (extra Varta IMV MRAPs & Armored Tanks)
      { idSuffix: 'mrap-south-1', kind: 'vehicle', xOff: -18, zOff: 36, build: () => buildVartaImvRig(this.texPack) },
      { idSuffix: 'mrap-glb-depot', kind: 'vehicle', xOff: -28, zOff: 36, build: () => buildGlbMrapRig(this.texPack) },
      { idSuffix: 'tech-south-1', kind: 'pickup', xOff: -4, zOff: 36, build: () => buildWarehouseTechnicalPickupRig() },
      { idSuffix: 'tank-depot-1', kind: 'tank', xOff: 22, zOff: 36, build: () => buildChieftainTankRig(this.texPack, faction) },
      { idSuffix: 'tank-depot-2', kind: 'tank', xOff: 38, zOff: 36, build: () => buildChieftainTankRig(this.texPack, faction) },
      // East utility row
      { idSuffix: 'mrap-east-1', kind: 'vehicle', xOff: 48, zOff: 0, build: () => buildVartaImvRig(this.texPack) },
    ];
    for (const ws of warehouseSpecs) {
      const vx = mp.x + ws.xOff;
      const vz = mp.z + ws.zOff;
      const vYaw = isFriendly ? 0 : Math.PI;
      const rig = ws.build();
      const vp = sampleFourWheelPose(vx, vz, vYaw, rig.wheelPositions.fl, rig.wheelPositions.fr, rig.wheelPositions.rl, rig.wheelPositions.rr);
      rig.group.position.set(vx, vp.chassisY, vz);
      rig.group.rotation.y = vYaw;
      rig.bodyGroup.rotation.set(vp.pitch, 0, -vp.roll);
      this.worldGroup.add(rig.group);
      this.vehicles.push({
        id: `${mp.id}-${ws.idSuffix}`,
        kind: ws.kind,
        faction,
        mesh: rig.group,
        rig,
        physics: createVehiclePhysicsState(vx, vz, vYaw),
        worldX: vx,
        worldY: vp.chassisY,
        worldZ: vz,
        yaw: vYaw,
        pitch: vp.pitch,
        roll: vp.roll,
        speed: 0,
        throttle: 0,
        hp: ws.kind === 'tank' ? 420 : 280,
        maxHp: ws.kind === 'tank' ? 420 : 280,
      });
    }
    // Motor pool oil spill & wet sheen under parked vehicles
    this.addPlanarReflectiveSurface({
      x: mp.x,
      y: 0.115,
      z: mp.z + (isFriendly ? 2.6 : -2.6),
      width: 10.5,
      depth: 6.2,
      rotationY: 0.18,
      kind: 'oil',
      colorHex: 0x3b4852,
      maxDist: 240,
      withLiveReflector: isFriendly,
    });

    // 6. "مخزن الذخيرة" (Semi-recessed armored ammo bunker behind blast T-walls!)
    const ammo = campFacs.find((f) => f.category === 'ammo')!;
    const ammoSign = createArabicSignboard('مخزن الذخيرة', this.texPack, { width: 8.5, height: 2.2, accent: '#f59e0b', subTextAr: 'منطقة محظورة', doubleSided: true });
    ammoSign.position.set(ammo.x, 5.4, ammo.z + 16);
    this.worldGroup.add(ammoSign);
    // Reinforced concrete semi-recessed bunker shell
    const bunkerRoof = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.85, 13.5), dividerMat);
    bunkerRoof.position.set(ammo.x, 4.45, ammo.z - 2.0);
    bunkerRoof.castShadow = true;
    this.worldGroup.add(bunkerRoof);
    const bunkerBerm = new THREE.Mesh(new THREE.BoxGeometry(19.5, 3.2, 6.0), bermMat);
    bunkerBerm.position.set(ammo.x, 1.5, ammo.z - 10.5);
    this.worldGroup.add(bunkerBerm);
    this.destruction.addDestructibleWallBay(this.worldGroup, ammo.x - 8, 0, ammo.z, 8, 4.2, 0.55, Math.PI / 2, 0, 0);
    this.destruction.addDestructibleWallBay(this.worldGroup, ammo.x + 8, 0, ammo.z, 8, 4.2, 0.55, Math.PI / 2, 0, 0);
    this.destruction.addDestructibleWallBay(this.worldGroup, ammo.x, 0, ammo.z - 8, 8, 4.2, 0.55, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      this.destruction.addProp(this.worldGroup, 'ammoCrate', ammo.x - 3 + i * 2.1, 0.55, ammo.z + 2, 1.5, 1.1, 1.0, 0, 0, `${ammo.id}-ac-${i}`);
    }
    for (let i = 0; i < 5; i++) {
      this.destruction.addProp(this.worldGroup, 'barrel', ammo.x - 4 + i * 2.0, 0.72, ammo.z - 3, 0.85, 1.44, 0.85, 0, 0, `${ammo.id}-brl-${i}`);
    }
  }

  private buildCentralCity(): void {
    // Ground asphalt plaza under core city
    const cityMat = new THREE.MeshStandardMaterial({
      color: 0x7b7162,
      map: this.texPack.concreteMap,
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const plaza = new THREE.Mesh(
      new THREE.PlaneGeometry(CITY_CORE_BOUNDS.maxX - CITY_CORE_BOUNDS.minX, CITY_CORE_BOUNDS.maxZ - CITY_CORE_BOUNDS.minZ),
      cityMat,
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(0, 0.02, 0);
    plaza.receiveShadow = true;
    this.worldGroup.add(plaza);

    // Hero Enterable Multi-Story City Buildings (Market, Hotel, Bank, Comms)
    const heroCity = [
      { id: 'c-center', nameAr: 'وسط المدينة', sign: 'سوق المدينة', x: 0, z: -72, w: 22, d: 18, floors: 4 },
      { id: 'c-hotel', nameAr: 'فندق', sign: 'فندق', x: -240, z: -180, w: 20, d: 18, floors: 5 },
      { id: 'c-bank', nameAr: 'بنك', sign: 'بنك', x: 240, z: -160, w: 18, d: 16, floors: 3 },
      { id: 'c-comms', nameAr: 'اتصالات', sign: 'اتصالات', x: 190, z: 210, w: 16, d: 16, floors: 4 },
    ];
    for (const hb of heroCity) {
      const data = buildEnterableBuilding(this.worldGroup, this.texPack, this.destruction, {
        id: hb.id,
        nameAr: hb.nameAr,
        signTextAr: hb.sign,
        worldX: hb.x,
        worldZ: hb.z,
        width: hb.w,
        depth: hb.d,
        floors: hb.floors,
        faction: 'neutral',
        isHQ: hb.id === 'c-center',
        hasElevator: true,
      });
      this.registerBuilding(data);
    }

    // Real GLB Urban Landmark Towers (`torre_garten_tamano_real.glb`, merged into ~50 draw calls!)
    // Placed in a repeating urban rhythm every 3–4 blocks alongside the highway & city core, grounded flush on terrain.
    const torrePlacements: Array<{ id: string; x: number; z: number; rotY: number }> = [
      { id: 'tg-core-n1', x: -115, z: -72, rotY: 0 },
      { id: 'tg-core-n2', x: 115, z: -72, rotY: 0 },
      { id: 'tg-core-s1', x: -125, z: 78, rotY: Math.PI },
      { id: 'tg-core-s2', x: 125, z: 78, rotY: Math.PI },
      { id: 'tg-east-1', x: 420, z: -84, rotY: 0 },
      { id: 'tg-east-2', x: 468, z: -84, rotY: 0 },
      { id: 'tg-west-1', x: -420, z: -84, rotY: 0 },
      { id: 'tg-west-2', x: -468, z: -84, rotY: 0 },
    ];
    for (const tp of torrePlacements) {
      const gY = getGroundHeight(tp.x, tp.z);
      const t = buildTorreGartenTower(this.worldGroup, this.texPack, this.destruction, {
        id: tp.id,
        worldX: tp.x,
        worldZ: tp.z,
        groundY: gY,
        rotY: tp.rotY,
        castShadow: this.quality === 'ultra',
      });
      this.doors.push(t.door);
      this.buildings.push({
        nameAr: 'برج جارتن',
        worldX: tp.x,
        worldZ: tp.z,
        width: t.halfW * 2,
        depth: t.halfD * 2,
        floors: 2,
        floorHeight: 4.1,
        slabs: t.slabs,
        stairs: t.stairs,
        doors: [t.door],
        rotors: [],
        roofY: gY + t.height,
      });
      // Solid vehicle barrier on full footprint so cars stop on contact
      this.vehicleColliders.push({
        minX: tp.x - t.halfW,
        maxX: tp.x + t.halfW,
        minZ: tp.z - t.halfD,
        maxZ: tp.z + t.halfD,
        height: t.height,
        kind: 'building',
        vehicleOnly: true,
      });
      // Solid back & side walls for on-foot players while leaving the front hinged doorway enterable!
      this.vehicleColliders.push(
        { minX: tp.x - t.halfW, maxX: tp.x - t.halfW + 1.2, minZ: tp.z - t.halfD, maxZ: tp.z + t.halfD, height: t.height, kind: 'wall' },
        { minX: tp.x + t.halfW - 1.2, maxX: tp.x + t.halfW, minZ: tp.z - t.halfD, maxZ: tp.z + t.halfD, height: t.height, kind: 'wall' },
        { minX: tp.x - t.halfW, maxX: tp.x + t.halfW, minZ: tp.z - t.halfD, maxZ: tp.z - t.halfD + 1.2, height: t.height, kind: 'wall' },
      );
    }

    // Highway Fuel Stations ("وقود")
    for (const fx of [-2400, 2400]) {
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(18, 0.6, 12),
        new THREE.MeshStandardMaterial({ color: 0xb84a2a, roughness: 0.6 }),
      );
      canopy.position.set(fx, 6.2, 24);
      this.worldGroup.add(canopy);
      for (const sx of [-6.5, 6.5]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 6.2, 8), new THREE.MeshStandardMaterial({ color: 0x3b3d3e }));
        col.position.set(fx + sx, 3.1, 24);
        this.worldGroup.add(col);
        this.vehicleColliders.push({
          minX: fx + sx - 0.55,
          maxX: fx + sx + 0.55,
          minZ: 24 - 0.55,
          maxZ: 24 + 0.55,
          height: 6.2,
          kind: 'pole',
        });
      }
      const fSign = createArabicSignboard('وقود', this.texPack, { width: 6, height: 1.8, accent: '#f59e0b', doubleSided: true });
      fSign.position.set(fx, 7.6, 24);
      this.worldGroup.add(fSign);
      this.destruction.addProp(this.worldGroup, 'barrel', fx - 2, 0.72, 24, 0.85, 1.44, 0.85, 0, 0, `fuel-${fx}`);
      // Fuel station spilled oil slick with Fresnel reflection / mobile stretched specular fallback
      this.addPlanarReflectiveSurface({
        x: fx + 1.8,
        y: 0.06,
        z: 24.4,
        width: 8.6,
        depth: 5.4,
        rotationY: fx < 0 ? 0.25 : -0.32,
        kind: 'oil',
        colorHex: 0x3e4b56,
        maxDist: 280,
        withLiveReflector: fx < 0,
      });
    }

    // Central City Grand Oasis Water Reservoir in front of "سوق المدينة"
    this.buildWaterReservoir(0, 0.02, -46, 17.0, 11.0, true);

    // Layered Instanced Sudanese-Inspired Urban City Skyline (~260 multi-part buildings, < 10 draw calls!)
    // Pure stucco walls on upper stories (ZERO repeating doors!), ground-floor-only shopfronts/doors/awnings,
    // separate instanced upper-floor recessed glass windows w/ sills, balconies, AC units, rooftop parapets & water tanks!
    this.cityFacadeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.texPack.windowFacadeMap,
      bumpMap: this.texPack.concreteBump,
      bumpScale: 0.04,
      emissive: 0x000000,
      emissiveIntensity: 0.0,
      roughness: 0.88,
      metalness: 0.04,
    });
    const cityBlocks: Array<{ x: number; z: number; w: number; h: number; d: number; floors: number; tint: number; rot: number }> = [];
    let seed = 17;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const tintList = [0xeadbc0, 0xdcc7a8, 0xcfb492, 0xf0e4cf, 0xc9b8a3, 0xe4cda9];
    for (let i = 0; i < 310; i++) {
      const bx = (rng() - 0.5) * 3600;
      const bz = (rng() - 0.5) * 2800;
      if (Math.abs(bz) < 44) continue;
      if (Math.abs(bx) < 62 && Math.abs(bz) < 120) continue;
      if (Math.hypot(bx + 240, bz + 180) < 48) continue;
      if (Math.hypot(bx - 240, bz + 160) < 48) continue;
      if (Math.hypot(bx - 190, bz - 210) < 48) continue;
      const w = 14 + rng() * 24;
      const d = 14 + rng() * 24;
      const floors = Math.max(2, Math.min(8, Math.floor(2 + rng() * (Math.hypot(bx, bz) < 950 ? 6.5 : 3.5))));
      const h = floors * 3.8 + 0.6;
      cityBlocks.push({
        x: bx,
        z: bz,
        w,
        h,
        d,
        floors,
        tint: tintList[Math.floor(rng() * tintList.length)],
        rot: Math.floor(rng() * 4) * (Math.PI / 2),
      });
    }

    const bCount = cityBlocks.length;
    const instStucco = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.cityFacadeMat, bCount);
    const roofSlabMat = new THREE.MeshStandardMaterial({ color: 0xa69b8a, map: this.texPack.concreteMap, roughness: 0.92, metalness: 0.04 });
    const instRoof = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), roofSlabMat, bCount);
    const parapetMat = new THREE.MeshStandardMaterial({ color: 0xc2b39b, roughness: 0.88 });
    const instParapet = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), parapetMat, bCount * 2);
    const shutterMat = new THREE.MeshStandardMaterial({ color: 0x4f5659, map: this.texPack.corrugatedMetalMap, roughness: 0.62, metalness: 0.45 });
    const awningMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
    const winGlassMat = new THREE.MeshStandardMaterial({
      color: 0x162430,
      emissive: 0xffc97a,
      emissiveIntensity: 0.72,
      roughness: 0.14,
      metalness: 0.72,
    });
    const winFrameMat = new THREE.MeshStandardMaterial({ color: 0xd8cbb4, roughness: 0.8 });
    const balconyMat = new THREE.MeshStandardMaterial({ color: 0xbfb29c, roughness: 0.84 });
    const acMat = new THREE.MeshStandardMaterial({ color: 0xd5d2cb, roughness: 0.55, metalness: 0.35 });
    const waterTankMat = new THREE.MeshStandardMaterial({ color: 0x2a6d9c, roughness: 0.42, metalness: 0.1 });
    const penthouseMat = new THREE.MeshStandardMaterial({ color: 0xc8b89f, roughness: 0.88 });

    const shopDoors: THREE.Matrix4[] = [];
    const shopAwnings: Array<{ m: THREE.Matrix4; c: number }> = [];
    const winMatrices: THREE.Matrix4[] = [];
    const winSills: THREE.Matrix4[] = [];
    const balconies: THREE.Matrix4[] = [];
    const acUnits: THREE.Matrix4[] = [];
    const tankMats: THREE.Matrix4[] = [];
    const pentMats: THREE.Matrix4[] = [];
    const awningColors = [0x9e3b2e, 0x245e52, 0x3b5978, 0xb57b2a, 0x5c4a3a];
    const tmpQ = new THREE.Quaternion();
    const tmpPos = new THREE.Vector3();
    const tmpScale = new THREE.Vector3();
    const upAxis = new THREE.Vector3(0, 1, 0);

    cityBlocks.forEach((b, i) => {
      // Tight solid AABB collider for EVERY city building (fixes walking/driving through buildings!)
      this.vehicleColliders.push({
        minX: b.x - b.w * 0.5,
        maxX: b.x + b.w * 0.5,
        minZ: b.z - b.d * 0.5,
        maxZ: b.z + b.d * 0.5,
        height: b.h,
        kind: 'building',
      });

      // Main pure-stucco upper building shell
      this._tmpMatrix.makeScale(b.w, b.h, b.d);
      this._tmpMatrix.setPosition(b.x, b.h / 2, b.z);
      instStucco.setMatrixAt(i, this._tmpMatrix);
      this._tmpColor.setHex(b.tint);
      instStucco.setColorAt(i, this._tmpColor);

      // Flat recessed roof slab overhang cap
      this._tmpMatrix.makeScale(b.w + 0.4, 0.48, b.d + 0.4);
      this._tmpMatrix.setPosition(b.x, b.h + 0.24, b.z);
      instRoof.setMatrixAt(i, this._tmpMatrix);

      // Roofline parapet walls (front/back ledges)
      this._tmpMatrix.makeScale(b.w + 0.35, 0.95, 0.45);
      this._tmpMatrix.setPosition(b.x, b.h + 0.88, b.z + b.d / 2 - 0.15);
      instParapet.setMatrixAt(i * 2, this._tmpMatrix);
      this._tmpMatrix.setPosition(b.x, b.h + 0.88, b.z - b.d / 2 + 0.15);
      instParapet.setMatrixAt(i * 2 + 1, this._tmpMatrix);

      // Rooftop blue water tanks & concrete stair penthouse cabins
      const mTank = new THREE.Matrix4();
      mTank.makeScale(1, 1, 1);
      mTank.setPosition(b.x + (rng() - 0.5) * b.w * 0.45, b.h + 1.45, b.z + (rng() - 0.5) * b.d * 0.45);
      tankMats.push(mTank);
      if (rng() > 0.32) {
        const mPent = new THREE.Matrix4();
        mPent.makeScale(3.8, 2.7, 3.6);
        mPent.setPosition(b.x + (rng() - 0.5) * b.w * 0.3, b.h + 1.75, b.z + (rng() - 0.5) * b.d * 0.3);
        pentMats.push(mPent);
      }

      // Ground-floor-ONLY shopfront doors/roller shutters + awnings (NEVER on upper stories!)
      const faces: Array<{ nx: number; nz: number; len: number; ry: number }> = [
        { nx: 0, nz: 1, len: b.w, ry: 0 },
        { nx: 0, nz: -1, len: b.w, ry: Math.PI },
        { nx: 1, nz: 0, len: b.d, ry: Math.PI / 2 },
        { nx: -1, nz: 0, len: b.d, ry: -Math.PI / 2 },
      ];
      const includeDetails = Math.hypot(b.x, b.z) < 1650;
      for (let fi = 0; fi < faces.length; fi++) {
        const f = faces[fi];
        tmpQ.setFromAxisAngle(upAxis, f.ry);
        const halfOut = fi < 2 ? b.d / 2 : b.w / 2;
        const tx = -f.nz;
        const tz = f.nx;
        const doorCount = Math.max(1, Math.floor(f.len / 6.2));
        for (let di = 0; di < doorCount; di++) {
          const offset = -f.len / 2 + ((di + 0.5) / doorCount) * f.len;
          if (fi < 2 || includeDetails) {
            const mDoor = new THREE.Matrix4();
            tmpPos.set(b.x + f.nx * (halfOut + 0.08) + tx * offset, 1.45, b.z + f.nz * (halfOut + 0.08) + tz * offset);
            tmpScale.set(2.55, 2.9, 0.24);
            mDoor.compose(tmpPos, tmpQ, tmpScale);
            shopDoors.push(mDoor);

            if (includeDetails && (di + i) % 2 === 0) {
              const mAw = new THREE.Matrix4();
              tmpPos.set(b.x + f.nx * (halfOut + 0.85) + tx * offset, 3.12, b.z + f.nz * (halfOut + 0.85) + tz * offset);
              tmpScale.set(3.25, 0.22, 1.65);
              mAw.compose(tmpPos, tmpQ, tmpScale);
              shopAwnings.push({ m: mAw, c: awningColors[(i + fi + di) % awningColors.length] });
            }
          }
        }

        // Upper-floor-ONLY recessed dark glass windows with concrete sills (+ occasional balconies & AC boxes!)
        if (!includeDetails) continue;
        const winCols = Math.max(2, Math.floor(f.len / 4.4));
        const maxFloorDraw = Math.min(b.floors, 7);
        for (let fl = 1; fl < maxFloorDraw; fl++) {
          const wy = fl * 3.8 + 1.95;
          for (let wc = 0; wc < winCols; wc++) {
            const off = -f.len / 2 + ((wc + 0.5) / winCols) * f.len;
            const wx = b.x + f.nx * (halfOut + 0.06) + tx * off;
            const wz = b.z + f.nz * (halfOut + 0.06) + tz * off;
            const mWin = new THREE.Matrix4();
            tmpPos.set(wx, wy, wz);
            tmpScale.set(1.65, 1.42, 0.16);
            mWin.compose(tmpPos, tmpQ, tmpScale);
            winMatrices.push(mWin);

            const mSill = new THREE.Matrix4();
            tmpPos.set(b.x + f.nx * (halfOut + 0.18) + tx * off, wy - 0.78, b.z + f.nz * (halfOut + 0.18) + tz * off);
            tmpScale.set(1.96, 0.2, 0.36);
            mSill.compose(tmpPos, tmpQ, tmpScale);
            winSills.push(mSill);

            // Occasional concrete balcony ledge with rail
            if (fl >= 1 && (wc + fl + i) % 7 === 0 && wc > 0 && wc < winCols - 1) {
              const mBal = new THREE.Matrix4();
              tmpPos.set(b.x + f.nx * (halfOut + 0.65) + tx * off, wy - 0.85, b.z + f.nz * (halfOut + 0.65) + tz * off);
              tmpScale.set(3.2, 0.92, 1.25);
              mBal.compose(tmpPos, tmpQ, tmpScale);
              balconies.push(mBal);
            }
            // Occasional exterior AC compressor unit tucked near window
            if ((wc * 3 + fl + i) % 6 === 0) {
              const mAc = new THREE.Matrix4();
              tmpPos.set(b.x + f.nx * (halfOut + 0.28) + tx * (off + 1.15), wy - 0.45, b.z + f.nz * (halfOut + 0.28) + tz * (off + 1.15));
              tmpScale.set(0.72, 0.54, 0.42);
              mAc.compose(tmpPos, tmpQ, tmpScale);
              acUnits.push(mAc);
            }
          }
        }
      }
    });

    instStucco.computeBoundingSphere();
    instRoof.computeBoundingSphere();
    instParapet.computeBoundingSphere();
    this.worldGroup.add(instStucco, instRoof, instParapet);

    const addInst = (geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], colors?: number[]) => {
      if (mats.length === 0) return;
      const im = new THREE.InstancedMesh(geo, mat, mats.length);
      for (let i = 0; i < mats.length; i++) {
        im.setMatrixAt(i, mats[i]);
        if (colors) {
          this._tmpColor.setHex(colors[i]);
          im.setColorAt(i, this._tmpColor);
        }
      }
      im.computeBoundingSphere();
      this.worldGroup.add(im);
    };

    addInst(new THREE.BoxGeometry(1, 1, 1), shutterMat, shopDoors);
    addInst(
      new THREE.BoxGeometry(1, 1, 1),
      awningMat,
      shopAwnings.map((a) => a.m),
      shopAwnings.map((a) => a.c),
    );
    addInst(new THREE.BoxGeometry(1, 1, 1), winGlassMat, winMatrices);
    addInst(new THREE.BoxGeometry(1, 1, 1), winFrameMat, winSills);
    addInst(new THREE.BoxGeometry(1, 1, 1), balconyMat, balconies);
    addInst(new THREE.BoxGeometry(1, 1, 1), acMat, acUnits);
    addInst(new THREE.CylinderGeometry(0.95, 0.95, 1.9, 10), waterTankMat, tankMats);
    addInst(new THREE.BoxGeometry(1, 1, 1), penthouseMat, pentMats);

    // Street-level Arabic commercial shop signs mounted flush onto actual building walls (zero floating signs!)
    const shopLabels = ['سوق', 'مخبز', 'وقود', 'مطعم', 'صيدلية', 'اتصالات'];
    const shopAccents = ['#f59e0b', '#22c5a6', '#ef4444', '#eab308', '#38bdf8', '#a855f7'];
    const nearBlocks = cityBlocks
      .filter((b) => Math.hypot(b.x, b.z) < 420 && b.w >= 14 && b.d >= 14)
      .sort((a, b) => Math.abs(a.z) - Math.abs(b.z));
    for (let si = 0; si < Math.min(shopLabels.length, nearBlocks.length); si++) {
      const nb = nearBlocks[si];
      const faceSignZ = nb.z >= 0 ? -1 : 1;
      const sign = createArabicSignboard(shopLabels[si], this.texPack, {
        width: 4.4,
        height: 1.25,
        accent: shopAccents[si],
        doubleSided: false,
      });
      sign.position.set(nb.x, 4.35, nb.z + faceSignZ * (nb.d / 2 + 0.24));
      sign.rotation.y = faceSignZ > 0 ? 0 : Math.PI;
      this.worldGroup.add(sign);
    }

    // Mosque minaret silhouettes in central city for authentic Sudanese skyline
    const minaretMat = new THREE.MeshStandardMaterial({ color: 0xe2d2b5, roughness: 0.85 });
    for (const [mx, mz] of [
      [-140, 120],
      [340, -290],
      [-560, -280],
    ]) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(7, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), minaretMat);
      dome.position.set(mx, 9, mz);
      this.worldGroup.add(dome);
      const base = new THREE.Mesh(new THREE.BoxGeometry(18, 9, 18), minaretMat);
      base.position.set(mx, 4.5, mz);
      this.worldGroup.add(base);
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 28, 10), minaretMat);
      spire.position.set(mx + 10, 14, mz + 7);
      this.worldGroup.add(spire);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(1.4, 5.5, 10), minaretMat);
      tip.position.set(mx + 10, 30.5, mz + 7);
      this.worldGroup.add(tip);
    }

    // Mount remaining Arabic commercial signs flush onto nearby city buildings (zero floating signs!)
    const extraBlocks = cityBlocks
      .filter((b) => Math.hypot(b.x, b.z) < 720 && b.w >= 14 && b.d >= 14)
      .sort((a, b) => Math.abs(a.z) - Math.abs(b.z))
      .slice(6);
    for (let s = 0; s < Math.min(CITY_SIGNS_AR.length, extraBlocks.length); s++) {
      const eb = extraBlocks[s];
      const faceSignZ = eb.z >= 0 ? -1 : 1;
      const sign = createArabicSignboard(CITY_SIGNS_AR[s], this.texPack, {
        width: 4.8,
        height: 1.35,
        accent: '#e5b869',
        doubleSided: false,
        emissiveIntensity: 1.65,
      });
      sign.position.set(eb.x, 4.5, eb.z + faceSignZ * (eb.d / 2 + 0.24));
      sign.rotation.y = faceSignZ > 0 ? 0 : Math.PI;
      this.worldGroup.add(sign);
    }
  }

  private buildDesertNatureAndGantries(): void {
    // Deterministic seeded PRNG so layouts are rich, reproducible, and road-safe
    let seed = 4219;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const dummy = new THREE.Object3D();

    // 1. Concrete T-Walls (interior camp blast dividers, checkpoints, & roadside barriers: ~300 instances)
    const tShape = new THREE.Shape();
    tShape.moveTo(-0.9, 0);
    tShape.lineTo(0.9, 0);
    tShape.lineTo(0.82, 0.35);
    tShape.lineTo(0.28, 0.58);
    tShape.lineTo(0.2, 3.1);
    tShape.lineTo(-0.2, 3.1);
    tShape.lineTo(-0.28, 0.58);
    tShape.lineTo(-0.82, 0.35);
    tShape.closePath();
    const miniTGeo = new THREE.ExtrudeGeometry(tShape, { depth: 4.4, bevelEnabled: false });
    miniTGeo.translate(0, 0, -2.2);
    const miniTMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.texPack.concreteMap,
      roughness: 0.92,
    });
    const tPlacements: Array<{ x: number; z: number; ry: number; sy: number }> = [];
    for (const base of [
      { cx: -4800, sgn: 1 },
      { cx: 4800, sgn: -1 },
    ]) {
      // Flanking T-wall lines along outer HQ perimeter (tight gapless fit, clear of plaza & road!)
      for (let i = 0; i < 16; i++) {
        tPlacements.push({ x: base.cx - 35 - i * 4.42, z: -120 + base.sgn * 46, ry: Math.PI / 2, sy: 0.94 + rng() * 0.16 });
        tPlacements.push({ x: base.cx + 35 + i * 4.42, z: -120 + base.sgn * 46, ry: Math.PI / 2, sy: 0.94 + rng() * 0.16 });
      }
      // Roadway flanking security barriers outside gate & depot lanes
      for (let x = base.cx - 720; x <= base.cx + 420; x += 26) {
        if (Math.abs(x - base.cx) < 48) continue;
        tPlacements.push({ x, z: 22, ry: Math.PI / 2, sy: 0.88 + rng() * 0.18 });
        tPlacements.push({ x, z: -22, ry: Math.PI / 2, sy: 0.88 + rng() * 0.18 });
      }
    }
    const campTWallInst = new THREE.InstancedMesh(miniTGeo, miniTMat, tPlacements.length);
    tPlacements.forEach((p, i) => {
      dummy.position.set(p.x, getGroundHeight(p.x, p.z), p.z);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.set(1, p.sy, 1);
      dummy.updateMatrix();
      campTWallInst.setMatrixAt(i, dummy.matrix);
      const t = 0.50 + rng() * 0.14;
      this._tmpColor.setRGB(t * 1.04, t * 0.97, t * 0.87, THREE.SRGBColorSpace);
      campTWallInst.setColorAt(i, this._tmpColor);
      const halfX = Math.abs(Math.sin(p.ry)) * 2.2 + Math.abs(Math.cos(p.ry)) * 0.85;
      const halfZ = Math.abs(Math.cos(p.ry)) * 2.2 + Math.abs(Math.sin(p.ry)) * 0.85;
      this.vehicleColliders.push({
        minX: p.x - halfX,
        maxX: p.x + halfX,
        minZ: p.z - halfZ,
        maxZ: p.z + halfZ,
        height: 3.1 * p.sy,
        kind: 'wall',
      });
    });
    campTWallInst.computeBoundingSphere();
    this.worldGroup.add(campTWallInst);

    // 2. Concrete Road Curbs lining HQ approach roads, camp boulevards & highway shoulders (~380 instances)
    const curbGeo = new THREE.BoxGeometry(0.65, 0.34, 7.6);
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.texPack.concreteMap,
      roughness: 0.9,
    });
    const curbData: Array<{ x: number; z: number; ry: number }> = [];
    for (const side of [-1, 1]) {
      // Main HQ approach spurs (stop cleanly at entrance plaza z = ±74)
      for (let z = -70; z <= -12; z += 8.0) {
        curbData.push({ x: -4800 + side * 8.3, z, ry: 0 });
      }
      for (let z = 12; z <= 70; z += 8.0) {
        curbData.push({ x: 4800 + side * 8.3, z, ry: 0 });
      }
      // Friendly & Enemy main camp east-west boulevards
      for (let x = -6050; x <= -4380; x += 22) {
        if (Math.abs(x + 4800) < 12) continue;
        curbData.push({ x, z: side * 11.4, ry: Math.PI / 2 });
      }
      for (let x = 4380; x <= 6050; x += 22) {
        if (Math.abs(x - 4800) < 12) continue;
        curbData.push({ x, z: side * 11.4, ry: Math.PI / 2 });
      }
      // Central city boulevard curbs
      for (let x = -1100; x <= 1100; x += 36) {
        curbData.push({ x, z: side * 12.6, ry: Math.PI / 2 });
      }
    }
    const curbInst = new THREE.InstancedMesh(curbGeo, curbMat, curbData.length);
    curbData.forEach((c, i) => {
      dummy.position.set(c.x, 0.14, c.z);
      dummy.rotation.set(0, c.ry, 0);
      dummy.scale.set(1, 0.92 + rng() * 0.18, 1);
      dummy.updateMatrix();
      curbInst.setMatrixAt(i, dummy.matrix);
      const t = 0.42 + rng() * 0.14;
      this._tmpColor.setRGB(t * 1.03, t * 0.96, t * 0.86, THREE.SRGBColorSpace);
      curbInst.setColorAt(i, this._tmpColor);
    });
    curbInst.computeBoundingSphere();
    this.worldGroup.add(curbInst);

    // 3. Sculpted Sandbag Stacks (staggered rounded pillow bags around plazas, gates & artillery: ~280 instances)
    const bagGeo = new THREE.CapsuleGeometry(0.24, 0.72, 4, 8);
    bagGeo.rotateZ(Math.PI / 2);
    bagGeo.scale(1.0, 0.68, 0.85);
    const bagMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0.02 });
    const bagPositions: Array<{ x: number; y: number; z: number; ry: number }> = [];
    const addSandbagEmplacement = (cx: number, cz: number, ry: number, cols = 5, rows = 3) => {
      const cos = Math.cos(ry);
      const sin = Math.sin(ry);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols - (r % 2); c++) {
          const lx = (c - (cols - 1 - (r % 2)) / 2) * 1.05;
          bagPositions.push({
            x: cx + lx * cos,
            y: 0.18 + r * 0.29,
            z: cz - lx * sin,
            ry: ry + (rng() - 0.5) * 0.14,
          });
        }
      }
    };
    for (const [cx, cz, ry] of [
      [-4813, -72, 0.15],
      [-4787, -72, -0.15],
      [-4826, -86, Math.PI / 2],
      [-4774, -86, Math.PI / 2],
      [-4358, -18, 0],
      [-4358, 18, 0],
      [-5560, -148, 0],
      [-5850, 405, 0],
      [-5120, 344, 0],
      [-4580, 274, 0],
      [4813, 72, 0.15],
      [4787, 72, -0.15],
      [4358, -18, 0],
      [4358, 18, 0],
      [5560, 148, 0],
      [5850, -405, 0],
      [5120, -344, 0],
      [4580, -274, 0],
      [-4800, -54, 0.2],
      [-4788, -58, -0.25],
    ]) {
      // Keep direct spawn center strictly clear!
      if (Math.hypot(cx + 4800, cz + 58) < 6) continue;
      addSandbagEmplacement(cx, cz, ry, 5, 3);
      this.vehicleColliders.push({
        minX: cx - 2.6,
        maxX: cx + 2.6,
        minZ: cz - 1.1,
        maxZ: cz + 1.1,
        height: 1.25,
        kind: 'wall',
      });
    }
    const sandbagInst = new THREE.InstancedMesh(bagGeo, bagMat, bagPositions.length);
    bagPositions.forEach((b, i) => {
      dummy.position.set(b.x, getGroundHeight(b.x, b.z) + b.y, b.z);
      dummy.rotation.set(0, b.ry, 0);
      dummy.scale.set(0.95 + rng() * 0.12, 0.92 + rng() * 0.18, 0.95 + rng() * 0.12);
      dummy.updateMatrix();
      sandbagInst.setMatrixAt(i, dummy.matrix);
      const t = 0.54 + rng() * 0.14;
      this._tmpColor.setRGB(t * 1.1, t * 0.94, t * 0.68, THREE.SRGBColorSpace);
      sandbagInst.setColorAt(i, this._tmpColor);
    });
    sandbagInst.computeBoundingSphere();
    this.worldGroup.add(sandbagInst);

    // 4. Curved Gooseneck Streetlights via TubeGeometry + InstancedMesh (~130 lamps)
    const lampCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 7.6, 0),
      new THREE.Vector3(0, 9.2, 0.75),
      new THREE.Vector3(0, 9.45, 2.25),
    ]);
    const curvedPoleGeo = new THREE.TubeGeometry(lampCurve, 12, 0.14, 7, false);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.78, roughness: 0.42 });
    const lampHeadGeo = new THREE.BoxGeometry(0.65, 0.24, 1.3);
    const lampHeadMat = new THREE.MeshStandardMaterial({
      color: 0x2a241d,
      emissive: 0xffcf7a,
      emissiveIntensity: 2.8,
      roughness: 0.22,
      toneMapped: false,
    });

    const lampList: Array<{ x: number; z: number; ry: number; s: number }> = [];
    // Highway lamps from military camp -> desert -> central city -> enemy camp (tighter spacing, flush grounded!)
    for (let lx = -5800; lx <= 5800; lx += 140) {
      for (const side of [-1, 1]) {
        lampList.push({ x: lx, z: side * 14.5, ry: side === 1 ? Math.PI : 0, s: 1 });
      }
    }
    // Camp HQ approach road lamps framing the plazas
    for (const side of [-1, 1]) {
      for (let z = -66; z <= -18; z += 16) {
        lampList.push({ x: -4800 + side * 9.8, z, ry: side === 1 ? -Math.PI / 2 : Math.PI / 2, s: 0.92 });
      }
      for (let z = 18; z <= 66; z += 16) {
        lampList.push({ x: 4800 + side * 9.8, z, ry: side === 1 ? -Math.PI / 2 : Math.PI / 2, s: 0.92 });
      }
    }
    const lampPoleInst = new THREE.InstancedMesh(curvedPoleGeo, poleMat, lampList.length);
    const lampHeadInst = new THREE.InstancedMesh(lampHeadGeo, lampHeadMat, lampList.length);
    // Lightweight additive warm sand-lit ground glow pool under lamps (zero expensive point lights!)
    const poolGeo = new THREE.CircleGeometry(6.8, 16);
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = new THREE.MeshBasicMaterial({
      color: 0xffc86b,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const lampPoolInst = new THREE.InstancedMesh(poolGeo, poolMat, lampList.length);

    lampList.forEach((l, i) => {
      const groundY = getGroundHeight(l.x, l.z);
      dummy.position.set(l.x, groundY, l.z);
      dummy.rotation.set(0, l.ry, 0);
      dummy.scale.setScalar(l.s);
      dummy.updateMatrix();
      lampPoleInst.setMatrixAt(i, dummy.matrix);
      const t = 0.24 + rng() * 0.12;
      this._tmpColor.setRGB(t, t * 1.02, t * 1.05, THREE.SRGBColorSpace);
      lampPoleInst.setColorAt(i, this._tmpColor);

      const hx = l.x + Math.sin(l.ry) * 2.25 * l.s;
      const hz = l.z + Math.cos(l.ry) * 2.25 * l.s;
      dummy.position.set(hx, groundY + 9.35 * l.s, hz);
      dummy.rotation.set(0, l.ry, 0);
      dummy.scale.setScalar(l.s);
      dummy.updateMatrix();
      lampHeadInst.setMatrixAt(i, dummy.matrix);

      // Flush glowing sand pool directly beneath each lamp fixture
      dummy.position.set(hx, getGroundHeight(hx, hz) + 0.06, hz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(l.s);
      dummy.updateMatrix();
      lampPoolInst.setMatrixAt(i, dummy.matrix);

      this.vehicleColliders.push({
        minX: l.x - 0.38,
        maxX: l.x + 0.38,
        minZ: l.z - 0.38,
        maxZ: l.z + 0.38,
        height: 8.5 * l.s,
        kind: 'pole',
      });

      // Additive volumetric light cones beneath camp approach & central city streetlamps
      if (Math.abs(l.x + 4800) < 120 || Math.abs(l.x - 4800) < 120 || Math.abs(l.x) < 480) {
        const cone = createVolumetricCone(0xffd78c, 0.32, 5.1, 9.35 * l.s, 0.135, {
          kind: 'lamp',
          fresnelPower: 1.95,
          verticalPower: 1.5,
          dustStrength: 0.36,
          maxDist: 420,
        });
        cone.position.set(hx, groundY + 9.28 * l.s, hz);
        this.worldGroup.add(cone);
      }
    });
    lampPoleInst.computeBoundingSphere();
    lampHeadInst.computeBoundingSphere();
    lampPoolInst.computeBoundingSphere();
    this.worldGroup.add(lampPoleInst, lampHeadInst, lampPoolInst);

    // 5. Desert Boulders & Rocky Outcrops (460 instances with ochre/sandstone setColorAt tinting!)
    const rockGeo = new THREE.DodecahedronGeometry(2.6, 1);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96 });
    const rockCount = 460;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    for (let i = 0; i < rockCount; i++) {
      let rx = 0;
      let rz = 0;
      let sc = 0.7 + rng() * 3.8;
      if (i < 120) {
        // Cluster realistic desert rocks right outside Friendly & Enemy camp walls so foreground depth pops!
        const side = i < 80 ? -1 : 1;
        rx = side * (4280 + rng() * 2100);
        rz = (rng() > 0.5 ? 1 : -1) * (1200 + rng() * 550);
        if (i % 4 === 0 && side === -1) {
          rx = -4800 + (rng() - 0.5) * 420;
          rz = -170 - rng() * 140;
          sc = 0.45 + rng() * 1.15;
        }
      } else {
        rx = (rng() - 0.5) * 14400;
        rz = (rng() - 0.5) * 7500;
      }
      if (Math.abs(rz) < 75 || (Math.abs(rx) > 4320 && Math.abs(rx) < 6220 && Math.abs(rz) < 1140)) {
        dummy.scale.setScalar(0.01);
        dummy.position.set(0, -120, 0);
      } else {
        dummy.position.set(rx, getGroundHeight(rx, rz) + sc * 0.45, rz);
        dummy.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
        dummy.scale.set(sc * (1.0 + rng() * 0.6), sc * (0.55 + rng() * 0.5), sc * (0.9 + rng() * 0.5));
      }
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
      const tone = 0.42 + rng() * 0.18;
      this._tmpColor.setRGB(tone * 1.16, tone * 0.90, tone * 0.62, THREE.SRGBColorSpace);
      rocks.setColorAt(i, this._tmpColor);
    }
    rocks.computeBoundingSphere();
    this.worldGroup.add(rocks);

    // 6. Multi-part Organic Acacia & Arched-Frond Date Palm Trees (~340 total trees, clear of hero camera arc!)
    const acaciaCount = 190;
    const acaciaTrunkParts: THREE.BufferGeometry[] = [];
    const mainTrunk = new THREE.CylinderGeometry(0.18, 0.42, 5.4, 7);
    mainTrunk.translate(0, 2.7, 0);
    acaciaTrunkParts.push(mainTrunk.toNonIndexed());
    for (const [bx, bz, rx, rz, h] of [
      [0.65, 0.2, 0.12, -0.45, 2.4],
      [-0.6, -0.25, -0.14, 0.42, 2.2],
    ]) {
      const br = new THREE.CylinderGeometry(0.08, 0.16, h, 5);
      br.rotateX(rx);
      br.rotateZ(rz);
      br.translate(bx, 4.45, bz);
      acaciaTrunkParts.push(br.toNonIndexed());
    }
    const acaciaTrunkGeo = mergeGeometries(acaciaTrunkParts, false) ?? mainTrunk;

    const acaciaCrownParts: THREE.BufferGeometry[] = [];
    for (const [ox, oy, oz, sx, sy, sz] of [
      [0, 0.15, 0, 3.6, 0.72, 3.0],
      [1.8, -0.1, 0.6, 2.5, 0.6, 2.2],
      [-1.7, -0.05, -0.5, 2.6, 0.62, 2.3],
      [0.2, 0.55, -0.4, 2.2, 0.55, 1.9],
    ]) {
      const pad = new THREE.DodecahedronGeometry(1, 0);
      pad.scale(sx, sy, sz);
      pad.translate(ox, oy, oz);
      acaciaCrownParts.push(pad.index ? pad.toNonIndexed() : pad);
    }
    const acaciaCrownGeo = mergeGeometries(acaciaCrownParts, false) ?? new THREE.DodecahedronGeometry(3.4, 0);
    acaciaCrownGeo.computeVertexNormals();

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0.0 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.0 });
    const aTrunks = new THREE.InstancedMesh(acaciaTrunkGeo, trunkMat, acaciaCount);
    const aCrowns = new THREE.InstancedMesh(acaciaCrownGeo, leafMat, acaciaCount);
    for (let i = 0; i < acaciaCount; i++) {
      let tx = 0;
      let tz = 0;
      let s = 0.8 + rng() * 0.55;
      if (i < 34) {
        // Ornamental perimeter acacias flanking outside the HQ blast walls (never blocking plaza or camera sweep!)
        const fSide = i < 24 ? -1 : 1;
        const row = i % 2 === 0 ? -1 : 1;
        tx = fSide * 4800 + row * (40 + (i % 7) * 14);
        tz = (fSide === -1 ? -120 : 120) + (fSide === -1 ? 1 : -1) * (4 + Math.floor((i % 14) / 2) * 14);
        s = 0.78 + rng() * 0.34;
      } else {
        tx = (rng() - 0.5) * 13600;
        tz = (rng() - 0.5) * 7000;
      }
      const inRunway = Math.abs(tz) > 620 && Math.abs(tz) < 840 && Math.abs(tx) > 4400 && Math.abs(tx) < 6400;
      const inFriendlySightline = Math.abs(tx + 4800) < 42 && tz > -135 && tz < -22;
      const inEnemySightline = Math.abs(tx - 4800) < 42 && tz > 22 && tz < 135;
      if (Math.abs(tz) < 38 || inRunway || inFriendlySightline || inEnemySightline) {
        dummy.scale.setScalar(0.01);
        dummy.position.set(0, -120, 0);
        dummy.updateMatrix();
        aTrunks.setMatrixAt(i, dummy.matrix);
        aCrowns.setMatrixAt(i, dummy.matrix);
      } else {
        const y = getGroundHeight(tx, tz);
        const lean = (rng() - 0.5) * 0.1;
        const yaw = rng() * Math.PI * 2;
        dummy.position.set(tx, y, tz);
        dummy.rotation.set(lean, yaw, lean * 0.7);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        aTrunks.setMatrixAt(i, dummy.matrix);
        this._tmpColor.setRGB(0.28 + rng() * 0.1, 0.20 + rng() * 0.07, 0.13 + rng() * 0.05, THREE.SRGBColorSpace);
        aTrunks.setColorAt(i, this._tmpColor);

        dummy.position.set(tx, y + 5.25 * s, tz);
        dummy.rotation.set(lean * 0.5, yaw, lean * 0.35);
        dummy.scale.set(s * (0.94 + rng() * 0.26), s * (0.9 + rng() * 0.28), s * (0.94 + rng() * 0.26));
        dummy.updateMatrix();
        aCrowns.setMatrixAt(i, dummy.matrix);
        this._tmpColor.setRGB(0.22 + rng() * 0.1, 0.31 + rng() * 0.1, 0.14 + rng() * 0.06, THREE.SRGBColorSpace);
        aCrowns.setColorAt(i, this._tmpColor);
        this.vehicleColliders.push({
          minX: tx - 0.65 * s,
          maxX: tx + 0.65 * s,
          minZ: tz - 0.65 * s,
          maxZ: tz + 0.65 * s,
          height: 5.5 * s,
          kind: 'tree',
        });
      }
    }
    aTrunks.computeBoundingSphere();
    aCrowns.computeBoundingSphere();
    this.worldGroup.add(aTrunks, aCrowns);

    // Date Palms with arched 9-frond merged crowns lining camp flanks & desert oases (150 palms)
    const palmCount = 150;
    const palmTrunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 8.2, 7);
    palmTrunkGeo.translate(0, 4.1, 0);

    const frondParts: THREE.BufferGeometry[] = [];
    const frondCount = 9;
    for (let fi = 0; fi < frondCount; fi++) {
      const ang = (fi / frondCount) * Math.PI * 2;
      const tierLift = fi % 2 === 0 ? 0.35 : 0.05;
      const frond = new THREE.PlaneGeometry(0.95, 3.85, 1, 5);
      const fp = frond.attributes.position as THREE.BufferAttribute;
      for (let vi = 0; vi < fp.count; vi++) {
        const px = fp.getX(vi);
        const py = fp.getY(vi);
        const t = (py + 1.925) / 3.85; // 0 at crown hub -> 1 at tip
        const archY = Math.sin(t * Math.PI * 0.72) * (1.25 + tierLift) - t * t * 1.55;
        const archZ = t * 3.75;
        const taper = Math.sin(Math.min(1, t * 1.08) * Math.PI) * 0.92 + 0.12;
        fp.setXYZ(vi, px * taper, archY, archZ);
      }
      frond.rotateY(ang);
      frond.computeVertexNormals();
      frondParts.push(frond.toNonIndexed());
    }
    const coreCrown = new THREE.DodecahedronGeometry(0.62, 0);
    coreCrown.translate(0, -0.15, 0);
    frondParts.push(coreCrown.index ? coreCrown.toNonIndexed() : coreCrown);
    const palmCrownGeo = mergeGeometries(frondParts, false) ?? coreCrown;
    palmCrownGeo.computeVertexNormals();

    const palmLeafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const pTrunks = new THREE.InstancedMesh(palmTrunkGeo, trunkMat, palmCount);
    const pCrowns = new THREE.InstancedMesh(palmCrownGeo, palmLeafMat, palmCount);
    for (let i = 0; i < palmCount; i++) {
      let px = 0;
      let pz = 0;
      let s = 0.82 + rng() * 0.5;
      if (i < 16) {
        // Ceremonial palms flanking cleanly OUTSIDE the HQ plaza wings (clear of hero camera arc!)
        const side = i % 2 === 0 ? -1 : 1;
        const idx = Math.floor(i / 2);
        px = -4800 + side * (34 + (idx % 2) * 5.5);
        pz = -126 + idx * 9.5;
        s = 0.88 + rng() * 0.28;
      } else {
        px = (rng() - 0.5) * 10200;
        pz = (rng() - 0.5) * 4400;
      }
      const inRunway = Math.abs(pz) > 620 && Math.abs(pz) < 840 && Math.abs(px) > 4400 && Math.abs(px) < 6400;
      const inFriendlyHeroArc = Math.abs(px + 4800) < 33 && pz > -135 && pz < -24;
      const inEnemyHeroArc = Math.abs(px - 4800) < 33 && pz > 24 && pz < 135;
      if (Math.abs(pz) < 36 || inRunway || inFriendlyHeroArc || inEnemyHeroArc) {
        dummy.scale.setScalar(0.01);
        dummy.position.set(0, -120, 0);
        dummy.updateMatrix();
        pTrunks.setMatrixAt(i, dummy.matrix);
        pCrowns.setMatrixAt(i, dummy.matrix);
      } else {
        const y = getGroundHeight(px, pz);
        const lean = (rng() - 0.5) * 0.14;
        const yaw = rng() * Math.PI * 2;
        dummy.position.set(px, y, pz);
        dummy.rotation.set(lean, yaw, lean * 0.6);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        pTrunks.setMatrixAt(i, dummy.matrix);
        this._tmpColor.setRGB(0.32 + rng() * 0.1, 0.22 + rng() * 0.08, 0.14 + rng() * 0.06, THREE.SRGBColorSpace);
        pTrunks.setColorAt(i, this._tmpColor);

        dummy.position.set(px + Math.sin(lean * 0.6) * 0.55 * s, y + 8.0 * s, pz + Math.sin(lean) * 0.55 * s);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.setScalar(s * (0.94 + rng() * 0.2));
        dummy.updateMatrix();
        pCrowns.setMatrixAt(i, dummy.matrix);
        this._tmpColor.setRGB(0.18 + rng() * 0.09, 0.33 + rng() * 0.11, 0.14 + rng() * 0.06, THREE.SRGBColorSpace);
        pCrowns.setColorAt(i, this._tmpColor);
        this.vehicleColliders.push({
          minX: px - 0.55 * s,
          maxX: px + 0.55 * s,
          minZ: pz - 0.55 * s,
          maxZ: pz + 0.55 * s,
          height: 8.2 * s,
          kind: 'tree',
        });
      }
    }
    pTrunks.computeBoundingSphere();
    pCrowns.computeBoundingSphere();
    this.worldGroup.add(pTrunks, pCrowns);

    // 7. Distant Radio / Telecom / Watch Towers fading into FogExp2 (28 instances across 120 km²)
    const towerShaftGeo = new THREE.CylinderGeometry(0.6, 2.4, 38, 4, 1);
    const towerShaftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.65, roughness: 0.52, wireframe: false });
    const towerTopGeo = new THREE.SphereGeometry(0.9, 8, 8);
    const towerTopMat = new THREE.MeshBasicMaterial({ color: 0xff5a40 });
    const towerCount = 28;
    const towerShafts = new THREE.InstancedMesh(towerShaftGeo, towerShaftMat, towerCount);
    const towerBeacons = new THREE.InstancedMesh(towerTopGeo, towerTopMat, towerCount);
    for (let i = 0; i < towerCount; i++) {
      const ang = (i / towerCount) * Math.PI * 2;
      const dist = i < 12 ? 900 + rng() * 1400 : 2600 + rng() * 3400;
      const tx = Math.max(-7100, Math.min(7100, Math.cos(ang) * dist + (i < 6 ? -4800 : i < 10 ? 4800 : 0)));
      const tz = Math.max(-3600, Math.min(3600, Math.sin(ang) * dist * 0.62));
      const hScale = 0.72 + rng() * 0.95;
      const y = getGroundHeight(tx, tz);
      dummy.position.set(tx, y + 19 * hScale, tz);
      dummy.rotation.set(0, rng() * Math.PI, 0);
      dummy.scale.set(1, hScale, 1);
      dummy.updateMatrix();
      towerShafts.setMatrixAt(i, dummy.matrix);
      const t = 0.28 + rng() * 0.14;
      this._tmpColor.setRGB(t, t * 0.96, t * 0.94, THREE.SRGBColorSpace);
      towerShafts.setColorAt(i, this._tmpColor);

      dummy.position.set(tx, y + 38.6 * hScale, tz);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      towerBeacons.setMatrixAt(i, dummy.matrix);
      this.vehicleColliders.push({
        minX: tx - 2.3,
        maxX: tx + 2.3,
        minZ: tz - 2.3,
        maxZ: tz + 2.3,
        height: 38 * hScale,
        kind: 'pole',
      });
    }
    towerShafts.computeBoundingSphere();
    towerBeacons.computeBoundingSphere();
    this.worldGroup.add(towerShafts, towerBeacons);
  }

  private registerBuilding(data: BuildingCollisionData): void {
    this.buildings.push(data);
    this.doors.push(...data.doors);
    this.rotors.push(...data.rotors);
    if (data.elevator) this.elevators.push(data.elevator);
    // Enterable buildings block vehicles solidly outside their footprint while allowing on-foot players through open doors & stairs!
    this.vehicleColliders.push({
      minX: data.worldX - data.width / 2,
      maxX: data.worldX + data.width / 2,
      minZ: data.worldZ - data.depth / 2,
      maxZ: data.worldZ + data.depth / 2,
      height: data.roofY,
      kind: 'building',
      vehicleOnly: true,
    });
  }

  private addPlanarReflectiveSurface(opts: {
    x: number;
    y: number;
    z: number;
    width: number;
    depth: number;
    rotationY?: number;
    kind: 'lobby' | 'puddle' | 'oil' | 'water';
    colorHex: number;
    maxDist?: number;
    withLiveReflector?: boolean;
  }): void {
    const rotY = opts.rotationY ?? 0;
    const isWater = opts.kind === 'water';
    const isOil = opts.kind === 'oil';
    const isLobby = opts.kind === 'lobby';
    const baseGeo = new THREE.PlaneGeometry(opts.width, opts.depth);

    // 1. Always-visible physically dielectric wet PBR base using scene.environment (rich wet depth, zero chalky blow-out)
    const wetParams: THREE.MeshStandardMaterialParameters = {
      color: isWater ? 0x0b5873 : isOil ? 0x05070a : isLobby ? 0x2f3534 : 0x222528,
      roughness: isWater ? 0.24 : isOil ? 0.42 : isLobby ? 0.28 : 0.28,
      metalness: isWater ? 0.04 : isOil ? 0.0 : isLobby ? 0.04 : 0.02,
      envMapIntensity: isWater ? 0.36 : isOil ? 0.18 : isLobby ? 0.34 : 0.28,
      emissive: new THREE.Color(isWater ? 0x084058 : isOil ? 0x030a10 : 0x000000),
      emissiveIntensity: isWater ? 0.68 : isOil ? 0.30 : 0.0,
      transparent: true,
      opacity: isWater ? 0.96 : isOil ? 0.94 : isLobby ? 0.54 : 0.46,
      depthWrite: isWater,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    };
    if (isOil) {
      wetParams.map = this.texPack.oilSlickMap;
      wetParams.bumpMap = this.texPack.asphaltBump;
      wetParams.bumpScale = 0.022;
    } else if (isLobby) {
      wetParams.map = this.texPack.tileFloorMap;
    } else if (isWater) {
      wetParams.bumpMap = this.texPack.sandBump;
      wetParams.bumpScale = 0.055;
    } else {
      wetParams.alphaMap = this.texPack.puddleMaskMap;
      wetParams.bumpMap = this.texPack.concreteBump;
      wetParams.bumpScale = 0.02;
    }
    const wetMat = new THREE.MeshStandardMaterial(wetParams);
    const wetBase = new THREE.Mesh(baseGeo, wetMat);
    wetBase.rotation.order = 'YXZ';
    wetBase.rotation.set(-Math.PI / 2, rotY, 0);
    wetBase.position.set(opts.x, opts.y, opts.z);
    wetBase.receiveShadow = !isWater;
    this.worldGroup.add(wetBase);

    // 2. Stretched specular streak decal (subtle crisp anisotropic shimmer active in "جوال" mode / software GL)
    const fbBaseOpacity = isWater ? 0.20 : isOil ? 0.11 : isLobby ? 0.10 : 0.10;
    const fbParams: THREE.MeshBasicMaterialParameters = {
      color: isWater ? 0x7fd8f5 : isOil ? 0x5c96b8 : 0xf2d3a2,
      map: this.texPack.stretchedSpecDecalMap,
      transparent: true,
      opacity: fbBaseOpacity,
      blending: THREE.NormalBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    };
    if (isOil || (!isWater && !isLobby)) {
      fbParams.alphaMap = this.texPack.puddleMaskMap;
    }
    const fbMat = new THREE.MeshBasicMaterial(fbParams);
    const fbMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(opts.width * (isWater ? 0.88 : 0.78), opts.depth * (isWater ? 0.88 : 0.78)),
      fbMat,
    );
    fbMesh.rotation.order = 'YXZ';
    fbMesh.rotation.set(-Math.PI / 2, rotY, 0);
    fbMesh.position.set(opts.x, opts.y + 0.006, opts.z);
    // Live planar Reflector runs only on real GPUs with HalfFloat render-target support (Three.js Reflector allocates HalfFloatType)
    const usePlanar = !this.isSoftwareGl && this.canUseHalfFloatRT;
    fbMesh.visible = !usePlanar;
    this.worldGroup.add(fbMesh);
    this.mobileReflectionFallbacks.push({ mesh: fbMesh, mat: fbMat, baseOpacity: fbBaseOpacity, kind: opts.kind });

    // 3. Real-time Fresnel-masked planar Reflector (dynamic size per preset, clipBias 0.003, multisample 0, recursion-guarded)
    if (!opts.withLiveReflector || !usePlanar) return;
    try {
      const fog = this.scene.fog as THREE.FogExp2 | null;
      const customShader = {
        name: 'FresnelPlanarReflectorShader',
        uniforms: {
          color: { value: new THREE.Color(opts.colorHex) },
          tDiffuse: { value: null },
          textureMatrix: { value: new THREE.Matrix4() },
          tMask: { value: this.texPack.puddleMaskMap },
          uUseMask: { value: isWater || isLobby ? 0.0 : 1.0 },
          uFresnelBase: { value: isWater ? 0.24 : isOil ? 0.28 : isLobby ? 0.16 : 0.20 },
          uFresnelPower: { value: isWater ? 3.0 : 3.5 },
          uMaxOpacity: { value: isWater ? 0.88 : isOil ? 0.82 : isLobby ? 0.56 : 0.72 },
          uTime: { value: 0.0 },
          uRippleStrength: { value: isWater ? 0.011 : isOil ? 0.0025 : 0.0 },
          uIridescence: { value: isOil ? 0.26 : 0.0 },
          uSunDir: { value: this.skyUniforms.uSunDir.value.clone() },
          uFogColor: { value: fog ? fog.color.clone() : new THREE.Color(0xe2d0b0) },
          uFogDensity: { value: fog ? fog.density : 0.00038 },
          uDirectOutput: { value: 0.0 },
        },
        vertexShader: /* glsl */ `
          uniform mat4 textureMatrix;
          varying vec4 vProjUv;
          varying vec2 vUv;
          varying vec3 vWorldPos;
          void main() {
            vUv = uv;
            vProjUv = textureMatrix * vec4(position, 1.0);
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 color;
          uniform sampler2D tDiffuse;
          uniform sampler2D tMask;
          uniform float uUseMask;
          uniform float uFresnelBase;
          uniform float uFresnelPower;
          uniform float uMaxOpacity;
          uniform float uTime;
          uniform float uRippleStrength;
          uniform float uIridescence;
          uniform vec3 uSunDir;
          uniform vec3 uFogColor;
          uniform float uFogDensity;
          uniform float uDirectOutput;
          varying vec4 vProjUv;
          varying vec2 vUv;
          varying vec3 vWorldPos;

          void main() {
            vec4 puv = vProjUv;
            float wave = 0.0;
            if (uRippleStrength > 0.0) {
              float w1 = sin(vWorldPos.x * 1.45 + uTime * 2.1 + cos(vWorldPos.z * 1.15 - uTime * 1.3));
              float w2 = cos(vWorldPos.z * 2.10 - uTime * 1.8 + sin(vWorldPos.x * 1.70 + uTime * 1.1));
              float w3 = sin((vWorldPos.x + vWorldPos.z) * 2.65 - uTime * 2.4) * 0.45;
              wave = (w1 + w2 + w3) * 0.42;
              puv.xy += vec2(w1 + w3, w2 - w3) * uRippleStrength * puv.w;
            }

            vec3 rawRefl = texture2DProj(tDiffuse, puv).rgb;
            vec3 viewDir = normalize(cameraPosition - vWorldPos);
            float ndotv = clamp(viewDir.y, 0.0, 1.0);
            float fresnel = uFresnelBase + (1.0 - uFresnelBase) * pow(1.0 - ndotv, uFresnelPower);
            // Depth absorption tinting for realistic desert oasis/reservoir water vs shallow grazing reflections
            vec3 reflCol = mix(color * 0.52, rawRefl * mix(vec3(1.0), color * 1.32, 0.28), mix(0.45, 1.0, fresnel));

            if (uIridescence > 0.0) {
              float phase = (vUv.x * 7.5 + vUv.y * 5.2 + ndotv * 4.5);
              vec3 film = 0.5 + 0.5 * cos(phase + vec3(0.0, 2.094, 4.188));
              reflCol = mix(reflCol, reflCol * (0.65 + film * 0.75), uIridescence);
            }

            // Crisp solar glint sparkle across gentle water ripples
            if (uRippleStrength > 0.004) {
              vec3 n = normalize(vec3(wave * 0.06, 1.0, cos(vWorldPos.x * 1.8 + uTime * 1.7) * 0.05));
              vec3 h = normalize(viewDir + normalize(uSunDir));
              float spec = pow(max(dot(n, h), 0.0), 96.0);
              reflCol += vec3(1.0, 0.96, 0.86) * spec * 0.65;
            }

            float mask = uUseMask > 0.5 ? texture2D(tMask, vUv).r : 1.0;
            float alpha = clamp(mask * fresnel * uMaxOpacity * 1.35, 0.0, uMaxOpacity);
            if (alpha < 0.015) discard;

            float dist = length(cameraPosition - vWorldPos);
            float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
            vec3 finalCol = mix(reflCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

            gl_FragColor = vec4(finalCol, alpha);
            if (uDirectOutput > 0.5) {
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }
          }
        `,
      };

      const reflSize = this.getReflectorSize(this.quality);
      const refl = new Reflector(baseGeo.clone(), {
        clipBias: 0.003,
        textureWidth: reflSize,
        textureHeight: reflSize,
        color: opts.colorHex,
        shader: customShader,
        multisample: 0,
      });
      const rMat = refl.material as THREE.ShaderMaterial;
      rMat.transparent = true;
      rMat.depthWrite = false;
      rMat.polygonOffset = true;
      rMat.polygonOffsetFactor = -2;
      rMat.polygonOffsetUnits = -2;

      // Wrap onBeforeRender so NO Reflector can ever trigger sibling Reflectors recursively
      const origOnBeforeRender = refl.onBeforeRender;
      refl.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
        if (_activeReflectorPass || this.contextLost || renderer.getContext().isContextLost()) return;
        _activeReflectorPass = true;
        const hiddenSiblings: Reflector[] = [];
        for (let i = 0; i < this.reflectors.length; i++) {
          const sib = this.reflectors[i];
          if (sib !== refl && sib.visible) {
            sib.visible = false;
            hiddenSiblings.push(sib);
          }
        }
        try {
          origOnBeforeRender.call(refl, renderer, scene, camera, geometry, material, group);
        } finally {
          for (let i = 0; i < hiddenSiblings.length; i++) {
            hiddenSiblings[i].visible = true;
          }
          _activeReflectorPass = false;
        }
      };

      refl.rotation.order = 'YXZ';
      refl.rotation.set(-Math.PI / 2, rotY, 0);
      refl.position.set(opts.x, opts.y + 0.012, opts.z);
      refl.visible = false; // Enabled selectively in tick() (capped to nearest 2)
      this.worldGroup.add(refl);
      this.reflectors.push(refl);
      this.reflectorMeta.push({
        reflector: refl,
        shader: rMat,
        fallbackMesh: fbMesh,
        worldX: opts.x,
        worldZ: opts.z,
        maxDistSq: (opts.maxDist ?? 360) ** 2,
        kind: opts.kind,
      });
    } catch {
      // Fall back silently to the wet PBR base + stretched specular decal
      fbMesh.visible = true;
    }
  }

  private getReflectorSize(q: GraphicsQuality): number {
    if (q === 'ultra') return 384;
    if (q === 'balanced') return 256;
    return 160;
  }

  private buildWaterReservoir(x: number, baseY: number, z: number, width: number, depth: number, withLiveReflector: boolean): void {
    const wallH = width > 10 ? 1.05 : 0.44;
    const wallT = width > 10 ? 0.55 : 0.34;
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xa69c8e,
      map: this.texPack.concreteMap,
      bumpMap: this.texPack.concreteBump,
      bumpScale: 0.04,
      roughnessMap: this.texPack.concreteRoughness,
      roughness: 0.85,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xc2b7a5,
      map: this.texPack.concreteMap,
      roughness: 0.72,
    });
    // Perimeter retaining walls
    const walls: Array<[number, number, number, number]> = [
      [0, -depth / 2 + wallT / 2, width, wallT],
      [0, depth / 2 - wallT / 2, width, wallT],
      [-width / 2 + wallT / 2, 0, wallT, depth - wallT * 2],
      [width / 2 - wallT / 2, 0, wallT, depth - wallT * 2],
    ];
    for (const [ox, oz, w, d] of walls) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), rimMat);
      wall.position.set(x + ox, baseY + wallH / 2, z + oz);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.worldGroup.add(wall);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.11, d + 0.14), capMat);
      cap.position.set(x + ox, baseY + wallH + 0.04, z + oz);
      cap.receiveShadow = true;
      this.worldGroup.add(cap);
    }
    this.vehicleColliders.push({
      minX: x - width / 2,
      maxX: x + width / 2,
      minZ: z - depth / 2,
      maxZ: z + depth / 2,
      height: wallH + 0.2,
      kind: 'wall',
    });

    // Contact shadow hugging the basin exterior
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 2.2, depth + 2.2),
      new THREE.MeshBasicMaterial({
        map: this.texPack.contactShadowMap,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(x, baseY + 0.014, z);
    this.worldGroup.add(sh);

    // Dark recessed tiled bed beneath the water
    const bed = new THREE.Mesh(
      new THREE.PlaneGeometry(width - wallT * 1.9, depth - wallT * 1.9),
      new THREE.MeshStandardMaterial({
        color: 0x09343e,
        map: this.texPack.tileFloorMap,
        roughness: 0.45,
      }),
    );
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(x, baseY + 0.08, z);
    this.worldGroup.add(bed);

    // Fresnel planar Reflector water sheet with animated ripples (+ mobile wet-PBR fallback)
    this.addPlanarReflectiveSurface({
      x,
      y: baseY + wallH - 0.12,
      z,
      width: width - wallT * 2.0,
      depth: depth - wallT * 2.0,
      kind: 'water',
      colorHex: 0x4b8ea3,
      maxDist: 380,
      withLiveReflector,
    });
  }

  private buildPlayerAndWeapons(): void {
    this.weaponRig.position.set(0.28, -0.24, -0.42);
    this.weaponRig.visible = !this.thirdPerson && this.traversal === 'foot';
    this.camera.add(this.weaponRig);

    for (const id of WEAPON_ORDER) {
      const wm = buildDetailedWeaponViewModel(id, this.texPack);
      wm.group.visible = id === this.weaponId;
      this.weaponRig.add(wm.group);
      this.weaponModels.set(id, wm);
    }

    this.soldierRig = buildKskOperatorRig(this.texPack);
    this.thirdPersonAvatar = this.soldierRig.root;
    this.thirdPersonAvatar.visible = this.thirdPerson && this.traversal === 'foot';
    this.scene.add(this.soldierRig.root);
  }

  private setupPostProcessing(): void {
    if (this.isSoftwareGl || this.contextLost) {
      this.composer = null;
      this.bloomPass = null;
      this.colorGradingPass = null;
      return;
    }
    try {
      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      const rtType = this.canUseHalfFloatRT ? THREE.HalfFloatType : THREE.UnsignedByteType;
      const hdrTarget = new THREE.WebGLRenderTarget(w, h, {
        type: rtType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        generateMipmaps: false,
      });
      const composer = new EffectComposer(this.renderer, hdrTarget);
      composer.addPass(new RenderPass(this.scene, this.camera));

      // Selective HDR UnrealBloomPass requires HalfFloatType render targets
      if (this.canUseHalfFloatRT) {
        this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.42, 0.48, 0.92);
        composer.addPass(this.bloomPass);
      } else {
        this.bloomPass = null;
      }

      // Final ColorGrading ShaderPass (S-curve, cool slate-teal shadows, warm golden-amber highlights, saturation 1.12, vignette 0.22, grain 0.02)
      this.colorGradingPass = new ShaderPass(ColorGradingShader);
      composer.addPass(this.colorGradingPass);

      const outputPass = new OutputPass();
      composer.addPass(outputPass);
      this.composer = composer;
    } catch {
      this.composer = null;
      this.bloomPass = null;
      this.colorGradingPass = null;
    }
    const directOut = this.composer ? 0.0 : 1.0;
    for (const meta of this.reflectorMeta) {
      if (meta.shader.uniforms.uDirectOutput) {
        meta.shader.uniforms.uDirectOutput.value = directOut;
      }
    }
  }

  public applyTimeOfDay(tod: TimeOfDay): void {
    this.timeOfDay = tod;
    if (tod === 'day') {
      this.skyUniforms.uTopColor.value.setHex(0x1e5ca6);
      this.skyUniforms.uMidColor.value.setHex(0x5d94cc);
      this.skyUniforms.uHorizonColor.value.setHex(0xe8d4b2);
      this.skyUniforms.uHazeColor.value.setHex(0xf5e2be);
      this.skyUniforms.uSunColor.value.setHex(0xfff4d6);
      this.skyUniforms.uSunDir.value.set(-0.34, 0.68, -0.65).normalize();
      this.skyUniforms.uCloudColor.value.setHex(0xfff5e4);
      this.skyUniforms.uCloudShadow.value.setHex(0x889cb8);
      this.skyUniforms.uNightFactor.value = 0.0;
      this.skyUniforms.uMieStrength.value = 0.88;
      this.sunLight.color.setHex(0xfff1d6);
      this.sunLight.intensity = 2.6;
      this.sunLight.position.set(-100, 220, -120);
      this.hemiLight.color.setHex(0xbad6f5);
      this.hemiLight.groundColor.setHex(0xa88a62);
      this.hemiLight.intensity = 1.05;
      this.scene.fog = new THREE.FogExp2(0xe2d2b5, 0.00048 * this.getFogMultiplier());
      this.scene.background = new THREE.Color(0xe2d2b5);
      this.skyUniforms.uFogColor.value.setHex(0xe2d2b5);
      this.renderer.toneMappingExposure = 1.15;
      if (this.cityFacadeMat) this.cityFacadeMat.emissiveIntensity = 0.25;
    } else if (tod === 'dusk') {
      this.skyUniforms.uTopColor.value.setHex(0x142c54);
      this.skyUniforms.uMidColor.value.setHex(0x465272);
      this.skyUniforms.uHorizonColor.value.setHex(0xdf8f4f);
      this.skyUniforms.uHazeColor.value.setHex(0xf7bd7a);
      this.skyUniforms.uSunColor.value.setHex(0xffd794);
      this.skyUniforms.uSunDir.value.set(-0.30, 0.16, -0.94).normalize();
      this.skyUniforms.uCloudColor.value.setHex(0xffcf94);
      this.skyUniforms.uCloudShadow.value.setHex(0x3a324a);
      this.skyUniforms.uNightFactor.value = 0.08;
      this.skyUniforms.uMieStrength.value = 1.15;
      this.sunLight.color.setHex(0xffbe75);
      this.sunLight.intensity = 2.4;
      this.sunLight.position.set(-180, 72, -220);
      this.hemiLight.color.setHex(0x7c9bc4);
      this.hemiLight.groundColor.setHex(0x8e6239);
      this.hemiLight.intensity = 0.85;
      this.scene.fog = new THREE.FogExp2(0xdc985a, 0.00056 * this.getFogMultiplier());
      this.scene.background = new THREE.Color(0xdc985a);
      this.skyUniforms.uFogColor.value.setHex(0xdc985a);
      this.renderer.toneMappingExposure = 1.15;
      if (this.cityFacadeMat) this.cityFacadeMat.emissiveIntensity = 1.75;
    } else {
      // Tactical Night ("ليل تكتيكي"): distinct deep cobalt-indigo twilight + twinkling stars + cool moon disc
      this.skyUniforms.uTopColor.value.setHex(0x04091a);
      this.skyUniforms.uMidColor.value.setHex(0x0d1f3f);
      this.skyUniforms.uHorizonColor.value.setHex(0x162b4a);
      this.skyUniforms.uHazeColor.value.setHex(0x214069);
      this.skyUniforms.uSunColor.value.setHex(0xbcd8ff);
      this.skyUniforms.uSunDir.value.set(0.32, 0.28, -0.90).normalize();
      this.skyUniforms.uCloudColor.value.setHex(0x5276a4);
      this.skyUniforms.uCloudShadow.value.setHex(0x081124);
      this.skyUniforms.uNightFactor.value = 1.0;
      this.skyUniforms.uMieStrength.value = 0.65;
      this.sunLight.color.setHex(0x8cb8eb);
      this.sunLight.intensity = 0.92;
      this.sunLight.position.set(120, 140, -140);
      this.hemiLight.color.setHex(0x3a5a85);
      this.hemiLight.groundColor.setHex(0x161a24);
      this.hemiLight.intensity = 0.56;
      this.scene.fog = new THREE.FogExp2(0x172b47, 0.00064 * this.getFogMultiplier());
      this.scene.background = new THREE.Color(0x172b47);
      this.skyUniforms.uFogColor.value.setHex(0x172b47);
      this.renderer.toneMappingExposure = 1.15;
      if (this.cityFacadeMat) this.cityFacadeMat.emissiveIntensity = 2.45;
    }
    // Sync animated cloth shader flags & procedural PMREM environment with current sky/fog/sun lighting
    this.updateEnvironmentMap(tod);
    const fog = this.scene.fog as THREE.FogExp2 | null;
    for (const fm of this.flagShaders) {
      fm.uniforms.uSunDir.value.copy(this.skyUniforms.uSunDir.value);
      if (fog) {
        fm.uniforms.uFogColor.value.copy(fog.color);
        fm.uniforms.uFogDensity.value = fog.density;
      }
      fm.uniforms.uAmbientTint.value.setHex(tod === 'night' ? 0x6f86a6 : tod === 'dusk' ? 0xffdfc2 : 0xffffff);
    }
    // Sync volumetric light shafts (lamps, HQ floodlights, watchtower searchlights, hangar skylights)
    const todMul: Record<VolumetricKind, number> =
      tod === 'day'
        ? { lamp: 0.22, flood: 0.26, searchlight: 0.36, skylight: 1.25 }
        : tod === 'dusk'
          ? { lamp: 0.94, flood: 0.98, searchlight: 1.05, skylight: 0.72 }
          : { lamp: 1.25, flood: 1.18, searchlight: 1.28, skylight: 0.34 };
    for (const v of this.volumetricShaders) {
      v.mat.uniforms.uTodOpacity.value = todMul[v.kind];
      if (fog) v.mat.uniforms.uFogDensity.value = fog.density;
    }
    // Sync hangar skylight panels
    for (const sm of this.skylightMats) {
      if (tod === 'day') {
        sm.emissive.setHex(0xe2f0ff);
        sm.emissiveIntensity = 1.95;
      } else if (tod === 'dusk') {
        sm.emissive.setHex(0xffcb88);
        sm.emissiveIntensity = 1.5;
      } else {
        sm.emissive.setHex(0x3a618f);
        sm.emissiveIntensity = 0.55;
      }
    }
    // Sync desert dust motes shader with sky & sun scattering
    if (this.dustUniforms) {
      this.dustUniforms.uSunDir.value.copy(this.skyUniforms.uSunDir.value);
      this.dustUniforms.uSunColor.value.copy(this.skyUniforms.uSunColor.value);
      this.dustUniforms.uNightFactor.value = this.skyUniforms.uNightFactor.value;
      if (tod === 'day') {
        this.dustUniforms.uColor.value.setHex(0xe6cfb0);
        this.dustUniforms.uOpacity.value = 0.50;
      } else if (tod === 'dusk') {
        this.dustUniforms.uColor.value.setHex(0xf2c288);
        this.dustUniforms.uOpacity.value = 0.68;
      } else {
        this.dustUniforms.uColor.value.setHex(0x7ca2cf);
        this.dustUniforms.uOpacity.value = 0.36;
      }
    }
    // Sync planar reflector shaders & mobile stretched specular decals with current sky/fog/sun lighting
    for (const meta of this.reflectorMeta) {
      meta.shader.uniforms.uSunDir.value.copy(this.skyUniforms.uSunDir.value);
      if (fog) {
        meta.shader.uniforms.uFogColor.value.copy(fog.color);
        meta.shader.uniforms.uFogDensity.value = fog.density;
      }
    }
    for (const fb of this.mobileReflectionFallbacks) {
      const mul = tod === 'night' ? 0.55 : tod === 'dusk' ? 0.88 : 1.0;
      fb.mat.opacity = fb.baseOpacity * mul;
      if (fb.kind === 'water') {
        fb.mat.color.setHex(tod === 'night' ? 0x5d96c4 : tod === 'dusk' ? 0x8fd0eb : 0xc2ecff);
      } else if (fb.kind === 'oil') {
        fb.mat.color.setHex(tod === 'night' ? 0x4b7ea8 : tod === 'dusk' ? 0x6ea8c9 : 0x8ebad4);
      } else {
        fb.mat.color.setHex(tod === 'night' ? 0x7aa4d6 : tod === 'dusk' ? 0xf5d6a6 : 0xfff3d8);
      }
    }
    this.emitSnapshot();
  }

  public applyQuality(q: GraphicsQuality): void {
    this.quality = q;
    this.renderer.setPixelRatio(this.getTargetDpr());

    const useHeavy = this.shouldUseHeavyEffects(q);
    const shadowsEnabled = !this.isSoftwareGl && q !== 'mobile';
    const nextShadowType = q === 'ultra' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    const shadowChanged =
      this.renderer.shadowMap.enabled !== shadowsEnabled || this.renderer.shadowMap.type !== nextShadowType;

    this.renderer.shadowMap.enabled = shadowsEnabled;
    this.renderer.shadowMap.type = nextShadowType;
    this.renderer.shadowMap.autoUpdate = q === 'ultra' && shadowsEnabled;
    if (this.sunLight) {
      this.sunLight.castShadow = shadowsEnabled;
      const shadowDim = q === 'ultra' ? 2048 : 1024;
      const frustum = q === 'ultra' ? 95 : 65;
      this.sunLight.shadow.camera.left = -frustum;
      this.sunLight.shadow.camera.right = frustum;
      this.sunLight.shadow.camera.top = frustum;
      this.sunLight.shadow.camera.bottom = -frustum;
      this.sunLight.shadow.camera.near = q === 'ultra' ? 10 : 15;
      this.sunLight.shadow.camera.far = q === 'ultra' ? 420 : 300;
      this.sunLight.shadow.camera.updateProjectionMatrix();
      if (this.sunLight.shadow.mapSize.x !== shadowDim || this.sunLight.shadow.mapSize.y !== shadowDim) {
        this.sunLight.shadow.mapSize.set(shadowDim, shadowDim);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      if (!shadowsEnabled && this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    if (shadowChanged) {
      this.renderer.shadowMap.needsUpdate = true;
      this.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        if (Array.isArray(mesh.material)) {
          for (const m of mesh.material) m.needsUpdate = true;
        } else if (mesh.material) {
          mesh.material.needsUpdate = true;
        }
      });
    }

    // Tighter camera far plane + scaled sky dome on Mobile & Balanced (sky never clips!)
    const nextFar = q === 'mobile' ? 2200 : q === 'balanced' ? 4200 : 9500;
    this.camera.far = nextFar;
    this.camera.updateProjectionMatrix();
    if (this.skyMesh) {
      this.skyMesh.scale.setScalar(q === 'mobile' ? 0.22 : q === 'balanced' ? 0.45 : 1.0);
    }
    const baseFog = this.timeOfDay === 'day' ? 0.00048 : this.timeOfDay === 'dusk' ? 0.00056 : 0.00064;
    const fog = this.scene.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.density = baseFog * this.getFogMultiplier(q);
      for (const fm of this.flagShaders) fm.uniforms.uFogDensity.value = fog.density;
      for (const v of this.volumetricShaders) v.mat.uniforms.uFogDensity.value = fog.density;
      for (const meta of this.reflectorMeta) meta.shader.uniforms.uFogDensity.value = fog.density;
    }

    // Multi-pass planar reflectors & HDR bloom EffectComposer are ONLY active on Ultra ("فائق")
    const usePlanar = useHeavy && this.canUseHalfFloatRT;
    const reflSize = this.getReflectorSize(q);
    this.tireTracks?.setMobileMode(q === 'mobile');
    for (const r of this.reflectors) {
      r.visible = false;
      if (usePlanar) {
        try {
          r.getRenderTarget().setSize(reflSize, reflSize);
        } catch {
          // Ignore if reflector render target is already disposed
        }
      }
    }
    for (const fb of this.mobileReflectionFallbacks) {
      fb.mesh.visible = !usePlanar;
    }
    if (useHeavy) {
      if (!this.composer) {
        this.setupPostProcessing();
      }
      if (this.bloomPass) {
        this.bloomPass.strength = 0.42;
        this.bloomPass.radius = 0.48;
        this.bloomPass.threshold = 0.92;
      }
    } else if (this.composer) {
      try {
        this.composer.dispose();
      } catch {
        // Ignore disposal quirks across Three.js versions
      }
      this.composer = null;
      this.bloomPass = null;
      this.colorGradingPass = null;
    }
    const directOut = this.composer && useHeavy ? 0.0 : 1.0;
    for (const meta of this.reflectorMeta) {
      if (meta.shader.uniforms.uDirectOutput) {
        meta.shader.uniforms.uDirectOutput.value = directOut;
      }
    }
    this.onResize();
    this.emitSnapshot();
  }

  private shiftFloatingOriginTo(logicalX: number, logicalZ: number): void {
    const { newOriginX, newOriginZ, deltaX, deltaZ } = computeOriginShift(
      this.originX,
      this.originZ,
      logicalX,
      logicalZ,
    );
    if (deltaX === 0 && deltaZ === 0 && this.worldGroup.position.x === -newOriginX && this.worldGroup.position.z === -newOriginZ) {
      return;
    }
    this.originX = newOriginX;
    this.originZ = newOriginZ;
    this.worldGroup.position.set(-newOriginX, 0, -newOriginZ);
    this.destruction.shiftOrigin(deltaX, deltaZ);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleBlur);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    dom.addEventListener('webglcontextlost', this.handleContextLost, false);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('orientationchange', this.handleOrientationChange);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.composer = null;
    this.bloomPass = null;
    this.colorGradingPass = null;
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.canUseHalfFloatRT = canRenderHalfFloat(this.renderer);
    this.envBuiltForTod = null;
    this.updateEnvironmentMap(this.timeOfDay);
    this.sunLight.shadow.map = null;
    if (this.shouldUseHeavyEffects()) {
      this.setupPostProcessing();
    }
    this.onResize();
  };

  private onResize(): void {
    if (this.disposed || this.contextLost) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
    if (this.dustUniforms) {
      this.dustUniforms.uPointScale.value = Math.max(220, h * this.renderer.getPixelRatio() * 0.42);
    }
  }

  private handleBlur = (): void => {
    this.keys.clear();
    this.mouseFiring = false;
    this.touchFiring = false;
    this.pointerDown = false;
    this.vehicleTouchSteer = 0;
    this.vehicleTouchGas = false;
    this.vehicleTouchBrake = false;
    this.vehicleTouchHandbrake = false;
    this.vehicleHornActive = false;
    this.vehicleHornKey = false;
    this.sound.setHorn(false);
    this.sound.updateVehicleAudio(false, 0, 0, 0, 0, false, false);
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    this.keys.add(code);

    if (this.gameMode === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startGame();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.droneCameraActive || this.tabletOpen || this.droneChoiceOpen) {
        this.closeTablet();
      } else if (this.activeElevator) {
        this.activeElevator = null;
        this.emitSnapshot();
      } else {
        this.togglePause();
      }
      return;
    }

    if (this.gameMode !== 'playing') return;

    if (this.tabletOpen && this.droneCameraActive) {
      if (code === 'KeyZ') this.cycleDroneZoom();
      else if (code === 'KeyT') this.toggleDroneThermal();
      else if (code === 'KeyF') this.fireDroneMissile();
      else if (code === 'KeyM') {
        this.droneCameraActive = false;
        this.droneChoiceOpen = false;
        this.sound.updateDroneAudio(false);
        this.emitSnapshot();
      }
      return;
    }

    if (this.traversal === 'vehicle') {
      if (this.activeVehicle?.kind === 'tank') {
        if (code === 'KeyF') this.triggerInteract();
        else if (code === 'KeyI' || code === 'Enter') this.toggleVehicleEngine();
        else if (code === 'KeyV') this.togglePerspective();
        else if (code === 'Space') {
          e.preventDefault();
          this.fireTankCannon();
        }
        return;
      }
      if (code === 'KeyE') this.triggerInteract();
      else if (code === 'KeyI' || code === 'Enter') this.toggleVehicleEngine();
      else if (code === 'KeyV') this.togglePerspective();
      else if (code === 'KeyQ' || code === 'KeyG') {
        const nextGear: GearMode = this.activeVehicle?.physics?.gearMode === 'R' ? 'D' : 'R';
        this.setVehicleGear(nextGear);
      } else if (code === 'KeyF') {
        this.toggleVehicleDriveMode();
      } else if (code === 'KeyH') {
        this.vehicleHornKey = true;
        this.sound.setHorn(true);
      }
      return;
    }

    if (code === 'Digit1') this.switchWeapon('fists');
    else if (code === 'Digit2') this.switchWeapon('pistol');
    else if (code === 'Digit3') this.switchWeapon('rifle');
    else if (code === 'Digit4') this.switchWeapon('rpg');
    else if (code === 'KeyR') this.startReload();
    else if (code === 'KeyC') this.crouching = !this.crouching;
    else if (code === 'KeyV') this.togglePerspective();
    else if (code === 'KeyE') this.triggerInteract();
    else if (code === 'Space' && this.traversal === 'foot' && this.grounded) {
      this.velY = 7.4;
      this.grounded = false;
    } else if (code === 'KeyF' && this.traversal === 'jet') {
      this.ejectParachute();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'KeyH') {
      this.vehicleHornKey = false;
      this.sound.setHorn(this.vehicleHornActive);
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.gameMode !== 'playing') return;
    this.sound.unlock();
    if (e.button === 2) {
      this.ads = true;
      this.emitSnapshot();
      return;
    }
    this.pointerDown = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (e.pointerType === 'mouse' && e.button === 0) {
      this.mouseFiring = true;
      this.tryFire();
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.gameMode !== 'playing') return;
    let dx = 0;
    let dy = 0;
    if (document.pointerLockElement === this.renderer.domElement) {
      dx = e.movementX || 0;
      dy = e.movementY || 0;
    } else if (this.pointerDown) {
      dx = e.clientX - this.lastPointerX;
      dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else {
      return;
    }
    if (this.traversal === 'vehicle' && this.activeVehicle?.kind === 'tank') {
      this.applyTankTurretLook(dx, dy);
    } else if (this.traversal === 'vehicle' && !this.thirdPerson && this.activeVehicle) {
      // Full 360° unrestricted horizontal head look inside EVERY vehicle interior cabin!
      this.interiorYawOffset -= dx * 0.0062;
      this.interiorPitchOffset = Math.max(-1.12, Math.min(1.12, this.interiorPitchOffset - dy * 0.0052));
    } else {
      this.applyLookDelta(dx, dy);
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.button === 2) {
      this.ads = false;
      this.emitSnapshot();
      return;
    }
    this.pointerDown = false;
    this.mouseFiring = false;
  };

  // ================= Public API for React Shell / Touch Controls =================
  public startGame(): void {
    this.sound.unlock();
    this.keys.clear();
    this.mouseFiring = false;
    this.touchFiring = false;
    this.gameMode = 'playing';
    document.body.dataset.state = 'playing';
    // Ensure custom KSK soldier / matching first-person hands & active weapon render immediately once built!
    const onFoot = this.traversal === 'foot';
    if (this.weaponRig) {
      this.weaponRig.visible = onFoot && !this.thirdPerson;
    }
    if (this.thirdPersonAvatar) {
      this.thirdPersonAvatar.visible = onFoot && this.thirdPerson;
    }
    for (const [id, wm] of this.weaponModels.entries()) {
      wm.group.visible = id === this.weaponId;
    }
    if (this.soldierRig) {
      animateSoldierRig(this.soldierRig, {
        speedMps: this.currentFootSpeedMps,
        maxRunSpeed: 12.2,
        crouching: this.crouching,
        grounded: this.grounded,
        ads: this.ads,
        weaponId: this.weaponId,
        pitchRad: this.pitch,
        recoil01: this.recoilKick,
        elapsedSec: this.elapsed,
        firstPersonHideHead: !this.thirdPerson,
      });
    }
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.emitSnapshot();
  }

  public togglePause(): void {
    if (this.gameMode === 'title') return;
    if (this.gameMode === 'playing') {
      this.gameMode = 'paused';
      document.body.dataset.state = 'paused';
      this.sound.updateJetEngine(false, 0);
      this.sound.updateVehicleAudio(false, 0, 0, 0, 0, false, false);
      this.sound.setHorn(false);
      this.vehicleHornActive = false;
      this.vehicleHornKey = false;
      this.keys.clear();
      this.mouseFiring = false;
      this.touchFiring = false;
      document.exitPointerLock?.();
    } else {
      this.gameMode = 'playing';
      document.body.dataset.state = 'playing';
    }
    this.emitSnapshot();
  }

  public redeploy(): void {
    this.sound.updateJetEngine(false, 0);
    this.sound.updateVehicleAudio(false, 0, 0, 0, 0, false, false);
    this.sound.setHorn(false);
    this.traversal = 'foot';
    this.activeVehicle = null;
    this.activeElevator = null;
    this.health = 100;
    this.armor = 100;
    this.magAmmo = { fists: 0, pistol: 15, rifle: 30, rpg: 1 };
    this.reserveAmmo = { fists: 0, pistol: 90, rifle: 180, rpg: 10 };
    this.teleportTo(INITIAL_SPAWN.x, INITIAL_SPAWN.z, 'مقر القيادة');
    this.gameMode = 'playing';
    document.body.dataset.state = 'playing';
  }

  public toggleMute(): void {
    this.sound.unlock();
    this.sound.setMuted(!this.sound.isMuted());
    this.emitSnapshot();
  }

  public getAudioVolumes(): { master: number; ambient: number; sfx: number; vehicles: number } {
    return this.sound.getVolumes();
  }

  public setAudioVolumes(next: Partial<{ master: number; ambient: number; sfx: number; vehicles: number }>): {
    master: number;
    ambient: number;
    sfx: number;
    vehicles: number;
  } {
    this.sound.unlock();
    return this.sound.setVolumes(next);
  }

  public switchWeapon(id: WeaponId): void {
    if (this.weaponId === id) return;
    this.weaponId = id;
    this.reloadTimer = 0;
    this.weaponModels.forEach((wm, k) => {
      wm.group.visible = k === id;
    });
    this.emitSnapshot();
  }

  public cycleWeapon(): void {
    const idx = WEAPON_ORDER.indexOf(this.weaponId);
    this.switchWeapon(WEAPON_ORDER[(idx + 1) % WEAPON_ORDER.length]);
  }

  public startReload(): void {
    const spec = WEAPONS[this.weaponId];
    if (spec.magSize <= 0) return;
    if (this.reloadTimer > 0) return;
    if (this.magAmmo[this.weaponId] >= spec.magSize) return;
    if (this.reserveAmmo[this.weaponId] <= 0) return;
    this.reloadTimer = spec.reloadTime;
    this.reloadTotal = spec.reloadTime;
    this.reloadMagDropped = false;
    this.reloadRackPlayed = false;
    this.sound.playReload();
    this.emitSnapshot();
  }

  public togglePerspective(): void {
    this.thirdPerson = !this.thirdPerson;
    this.interiorYawOffset = 0;
    this.interiorPitchOffset = 0;
    this.thirdPersonAvatar.visible = this.thirdPerson && this.traversal === 'foot';
    this.weaponRig.visible = !this.thirdPerson && this.traversal === 'foot';
    if (this.traversal === 'vehicle' && this.activeVehicle && this.thirdPerson) {
      const v = this.activeVehicle;
      const lx = v.worldX - this.originX;
      const lz = v.worldZ - this.originZ;
      const dist = v.kind === 'truck' ? 14.5 : v.kind === 'tank' ? 12.8 : v.kind === 'bike' ? 5.6 : 10.6;
      const height = v.kind === 'truck' ? 5.8 : v.kind === 'bike' ? 2.4 : 4.6;
      this.cockpit?.setVisible(false);
      v.mesh.visible = true;
      this.camera.position.set(lx + Math.sin(v.yaw) * dist, v.worldY + height, lz + Math.cos(v.yaw) * dist);
      this.camera.lookAt(lx - Math.sin(v.yaw) * 4.5, v.worldY + (v.kind === 'bike' ? 1.25 : 1.85), lz - Math.cos(v.yaw) * 4.5);
    }
    this.emitSnapshot();
  }

  public setAds(active: boolean): void {
    this.ads = active;
    this.emitSnapshot();
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMove.x = Math.max(-1, Math.min(1, x));
    this.touchMove.y = Math.max(-1, Math.min(1, y));
  }

  public applyLookDelta(dx: number, dy: number): void {
    // Crisp, immediate touch & mouse response (zero lag on light phone swipes)
    const sens = this.ads ? 0.0026 : 0.0052;
    this.yaw -= dx * sens;
    this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - dy * sens));
  }

  public setTouchFire(firing: boolean): void {
    this.sound.unlock();
    this.touchFiring = firing;
    if (firing) this.tryFire();
  }

  public touchJump(): void {
    if (this.traversal === 'foot' && this.grounded) {
      this.velY = 7.4;
      this.grounded = false;
    }
  }

  public touchCrouch(): void {
    this.crouching = !this.crouching;
  }

  public touchThrottle(delta: number): void {
    if (this.traversal === 'jet' && this.activeVehicle) {
      this.activeVehicle.throttle = Math.max(0, Math.min(1, this.activeVehicle.throttle + delta));
      this.emitSnapshot();
    }
  }

  public setJetThrottleHold(delta: number): void {
    this.jetTouchThrottleDelta = Math.max(-1, Math.min(1, delta));
  }

  public toggleJetGear(): void {
    if (this.traversal !== 'jet' || !this.activeVehicle) return;
    const next = !(this.activeVehicle.jetGearDown ?? true);
    this.activeVehicle.jetGearDown = next;
    this.sound.playRadioSquelch();
    this.notify(next ? 'تم إنزال عجلات الهبوط' : 'تم طي عجلات الهبوط');
    this.emitSnapshot();
  }

  public setVehicleSteer(value: number): void {
    this.vehicleTouchSteer = Math.max(-1, Math.min(1, value));
  }

  public setVehiclePedals(gas: boolean, brake: boolean): void {
    this.sound.unlock();
    this.vehicleTouchGas = gas;
    this.vehicleTouchBrake = brake;
  }

  public setVehicleHandbrake(active: boolean): void {
    this.vehicleTouchHandbrake = active;
  }

  public setVehicleGear(gear: GearMode): void {
    const p = this.activeVehicle?.physics;
    if (!p) return;
    this.sound.unlock();
    if (tryShiftGearMode(p, gear)) {
      this.sound.playGearShiftClunk();
      this.notify(
        gear === 'R' ? 'الغيار: رجوع (R)' : gear === 'N' ? 'الغيار: فاضي (N) — اضغط وقود للرفع' : 'الغيار: أمام (D)',
      );
    } else {
      this.notify('خفف السرعة لتغيير الغيار');
    }
    this.emitSnapshot();
  }

  public toggleVehicleDriveMode(): void {
    const p = this.activeVehicle?.physics;
    if (!p) return;
    this.sound.unlock();
    p.driveMode = p.driveMode === '4wd' ? 'rwd' : '4wd';
    this.sound.playGearShiftClunk();
    this.notify(p.driveMode === '4wd' ? 'دفع رباعي' : 'دفع خلفي');
    this.emitSnapshot();
  }

  public startVehicleEngine(): void {
    const v = this.activeVehicle;
    const p = v?.physics;
    if (!v || !p || p.engineRunning) return;
    this.sound.unlock();
    p.engineRunning = true;
    p.rpm = 0.28;
    const fallbackProfile =
      v.kind === 'bike' ? 'bike' : v.kind === 'tank' ? 'tank' : v.kind === 'truck' ? 'truck' : v.kind === 'pickup' ? 'pickup' : 'varta';
    this.sound.playEngineStart(v.rig?.soundProfile ?? fallbackProfile);
    this.notify('تم تشغيل المحرك');
    this.emitSnapshot();
  }

  public toggleVehicleEngine(): void {
    const v = this.activeVehicle;
    const p = v?.physics;
    if (!v || !p) return;
    if (!p.engineRunning) {
      this.startVehicleEngine();
    } else {
      this.sound.unlock();
      p.engineRunning = false;
      p.rpm = 0;
      this.sound.playGearShiftClunk();
      this.notify('تم إطفاء المحرك');
      this.emitSnapshot();
    }
  }

  private rebuildFootVehicleObstacles(exclude: DrivableEntity | null): void {
    this._footVehiclesBuf.length = 0;
    for (let i = 0; i < this.vehicles.length; i++) {
      const veh = this.vehicles[i];
      if (veh.destroyed || veh.kind === 'jet' || veh === exclude) continue;
      this._footVehiclesBuf.push({ x: veh.worldX, z: veh.worldZ, yaw: veh.yaw, kind: veh.kind });
    }
  }

  public setVehicleHorn(active: boolean): void {
    this.sound.unlock();
    this.vehicleHornActive = active;
    this.sound.setHorn(active || this.vehicleHornKey);
  }

  public setTankInput(fwd: number, turn: number, strafe: number): void {
    this.sound.unlock();
    this.tankTouchFwd = Math.max(-1, Math.min(1, fwd));
    this.tankTouchTurn = Math.max(-1, Math.min(1, turn));
    this.tankTouchStrafe = Math.max(-1, Math.min(1, strafe));
  }

  public applyTankTurretLook(dx: number, dy: number): void {
    this.tankTurretYaw -= dx * 0.0042;
    this.tankCannonPitch = Math.max(-0.14, Math.min(0.42, this.tankCannonPitch - dy * 0.0028));
  }

  public fireTankCannon(): void {
    if (this.traversal !== 'vehicle' || !this.activeVehicle || this.activeVehicle.kind !== 'tank') return;
    if (this.tankCooldown > 0 || this.tankAmmo <= 0) return;
    this.sound.unlock();
    this.tankAmmo -= 1;
    this.tankCooldown = 1.65;
    this.tankRecoil = 1.0;
    this.sound.playTankCannon();
    this.trauma = Math.min(1, this.trauma + 0.9);

    const v = this.activeVehicle;
    const worldYaw = v.yaw + this.tankTurretYaw;
    // Physical hull recoil impulse opposite barrel firing direction + squat kick
    if (v.physics) {
      v.physics.vx += Math.sin(worldYaw) * 2.6;
      v.physics.vz += Math.cos(worldYaw) * 2.6;
      v.physics.pitchVel += 0.24;
    }
    this._tmpForward.set(
      -Math.sin(worldYaw) * Math.cos(this.tankCannonPitch),
      Math.sin(this.tankCannonPitch),
      -Math.cos(worldYaw) * Math.cos(this.tankCannonPitch),
    ).normalize();
    const startW = new THREE.Vector3(
      v.worldX + this._tmpForward.x * 6.8,
      v.worldY + 2.15 + this._tmpForward.y * 6.8,
      v.worldZ + this._tmpForward.z * 6.8,
    );
    this._tmpVec3B.set(startW.x - this.originX, startW.y, startW.z - this.originZ);
    this.destruction.spawnParticles(this._tmpVec3B, 22, 0xffd27a, 15, 0.55);
    this.destruction.spawnParticles(this._tmpVec3B, 14, 0x9ca3af, 7.5, 1.35);
    const fwd = this._tmpForward;

    const shellMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.19, 1.45, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd35c }),
    );
    shellMesh.rotation.x = Math.PI / 2;
    shellMesh.position.copy(startW);
    shellMesh.lookAt(startW.x + fwd.x * 10, startW.y + fwd.y * 10, startW.z + fwd.z * 10);
    this.worldGroup.add(shellMesh);
    this.missiles.push({
      mesh: shellMesh,
      worldPos: startW,
      vel: fwd.clone().multiplyScalar(145),
      life: 4.8,
      isArtillery: true,
    });
    this.emitSnapshot();
  }

  public setVehicleWeaponFiring(active: boolean): void {
    this.vehicleWeaponFiring = active;
    if (active) this.sound.unlock();
  }

  public fireVehicleWeapon(): void {
    if (this.traversal !== 'vehicle' || !this.activeVehicle) return;
    const v = this.activeVehicle;
    if (v.kind === 'tank') {
      this.fireTankCannon();
      return;
    }
    if (v.kind === 'bike' || !v.rig?.turretPivot) return;
    if (this.vehicleWeaponCooldown > 0) return;

    this.sound.unlock();
    this.vehicleWeaponCooldown = 0.12;
    this.vehicleWeaponRecoil = 1.0;
    this.sound.playHeavyMg();
    this.trauma = Math.min(1, this.trauma + 0.12);

    // Exact world-space muzzle origin from turretPivot (zero GC scratch vectors)
    v.rig.turretPivot.updateMatrixWorld(true);
    const muzzleWorld = this._tmpVec3C.set(0, 0.52, -1.45);
    v.rig.turretPivot.localToWorld(muzzleWorld);
    const turretYaw = v.yaw + v.rig.turretPivot.rotation.y;
    const spread = 0.018;
    const dir = this._tmpForward.set(
      -Math.sin(turretYaw) + (Math.random() - 0.5) * spread,
      -0.02 + (Math.random() - 0.5) * spread,
      -Math.cos(turretYaw) + (Math.random() - 0.5) * spread,
    ).normalize();

    // Bright muzzle flash + hot spark burst at gun barrel
    this._tmpVec3B.set(muzzleWorld.x - this.originX, muzzleWorld.y, muzzleWorld.z - this.originZ);
    this.destruction.spawnParticles(this._tmpVec3B, 6, 0xffd27a, 9.5, 0.18);
    this.destruction.spawnParticles(this._tmpVec3B, 3, 0xfff5c0, 5.2, 0.1);

    const maxRange = 175;
    let bestT = maxRange;
    let hitSoldier: SoldierAiEntity | null = null;
    let hitVeh: DrivableEntity | null = null;
    for (const s of this.soldiers) {
      if (s.faction !== 'enemy' || !s.alive) continue;
      const toX = s.worldX - muzzleWorld.x;
      const toY = s.worldY + 1.1 - muzzleWorld.y;
      const toZ = s.worldZ - muzzleWorld.z;
      const proj = toX * dir.x + toY * dir.y + toZ * dir.z;
      if (proj < 1.2 || proj > bestT) continue;
      const dSq = (toX - dir.x * proj) ** 2 + (toY - dir.y * proj) ** 2 + (toZ - dir.z * proj) ** 2;
      if (dSq < 1.25 * 1.25) {
        bestT = proj;
        hitSoldier = s;
        hitVeh = null;
      }
    }
    for (const ov of this.vehicles) {
      if (ov === v || ov.faction !== 'enemy' || ov.destroyed) continue;
      const rad = ov.kind === 'tank' ? 4.0 : 3.1;
      const toX = ov.worldX - muzzleWorld.x;
      const toY = ov.worldY + 1.4 - muzzleWorld.y;
      const toZ = ov.worldZ - muzzleWorld.z;
      const proj = toX * dir.x + toY * dir.y + toZ * dir.z;
      if (proj < 1.5 || proj > bestT) continue;
      const dSq = (toX - dir.x * proj) ** 2 + (toY - dir.y * proj) ** 2 + (toZ - dir.z * proj) ** 2;
      if (dSq < rad * rad) {
        bestT = proj;
        hitVeh = ov;
        hitSoldier = null;
      }
    }

    const endPt = muzzleWorld.clone().addScaledVector(dir, bestT);
    this.vfx?.spawnTracer(muzzleWorld, endPt, 0xffd066);

    if (hitSoldier) {
      this.damageSoldier(hitSoldier, 44, dir.x, dir.z, false);
      this.hitMarkerTimer = 0.22;
    } else if (hitVeh) {
      this.damageVehicle(hitVeh, 30);
      this.sound.playMetalRicochet();
      this._tmpVec3B.set(endPt.x - this.originX, endPt.y, endPt.z - this.originZ);
      this.destruction.spawnParticles(this._tmpVec3B, 7, 0xffeb99, 8.0, 0.34);
      this.hitMarkerTimer = 0.22;
    } else {
      const civHit = this.worldLife?.attackCivilianAlongRay(
        muzzleWorld.x,
        muzzleWorld.y,
        muzzleWorld.z,
        dir.x,
        dir.y,
        dir.z,
        maxRange,
      );
      if (civHit) {
        this.triggerCivilianPoliceReport(civHit.isShepherd);
        this.hitMarkerTimer = 0.22;
      } else {
        this._tmpVec3B.set(endPt.x - this.originX, Math.max(getGroundHeight(endPt.x, endPt.z), endPt.y), endPt.z - this.originZ);
        this.destruction.spawnParticles(this._tmpVec3B, 4, 0xd2b48c, 4.8, 0.28);
      }
    }
  }

  public fireJetMissile(): void {
    if (this.traversal !== 'jet' || !this.activeVehicle) return;
    const jet = this.activeVehicle;
    this.sound.playRpgLaunch();
    const euler = new THREE.Euler(jet.pitch, jet.yaw, jet.roll, 'YXZ');
    const fwd = new THREE.Vector3(0, 0, -1).applyEuler(euler).normalize();
    // Alternate launch across real under-wing / pylon hardpoints!
    const hardpoints = jet.jetRig?.hardpoints;
    let start: THREE.Vector3;
    if (hardpoints && hardpoints.length > 0) {
      const { launchIdx, nextIdx } = cycleHardpointIndex(jet.jetHardpointIdx ?? 0, hardpoints.length);
      jet.jetHardpointIdx = nextIdx;
      const localHp = hardpoints[launchIdx].clone().applyEuler(euler);
      start = new THREE.Vector3(jet.worldX + localHp.x, jet.worldY + localHp.y, jet.worldZ + localHp.z);
    } else {
      start = new THREE.Vector3(jet.worldX + fwd.x * 8, jet.worldY + 1.5, jet.worldZ + fwd.z * 8);
    }
    const mMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.2, 2.5, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd166 }),
    );
    mMesh.rotation.x = Math.PI / 2;
    mMesh.position.copy(start);
    mMesh.lookAt(start.x + fwd.x * 14, start.y + fwd.y * 14, start.z + fwd.z * 14);
    this.worldGroup.add(mMesh);
    // Launch smoke & flash puff directly from the firing wing pylon
    this._tmpVec3B.set(start.x - this.originX, start.y, start.z - this.originZ);
    this.destruction.spawnParticles(this._tmpVec3B, 6, 0xfff3c4, 10, 0.35);
    this.missiles.push({
      mesh: mMesh,
      worldPos: start,
      vel: fwd.multiplyScalar(235),
      life: 6.5,
      isArtillery: true,
    });
    this.trauma = Math.min(1, this.trauma + 0.28);
  }

  public ejectParachute(): void {
    if (this.traversal !== 'jet') return;
    this.traversal = 'parachute';
    this.sound.playParachute();
    this.sound.updateJetEngine(false, 0);
    this.playerY = Math.max(this.playerY + 4, getGroundHeight(this.playerX, this.playerZ) + 20);
    this.velY = -4.2;
    this.activeVehicle = null;
    this.weaponRig.visible = !this.thirdPerson;
    this.notify(ARABIC_LABELS.touch.parachute);
    this.emitSnapshot();
  }

  public openElevatorPanel(elevatorId?: string): void {
    const elev = elevatorId ? this.elevators.find((e) => e.id === elevatorId) : this.findNearestElevator(6.5);
    if (!elev) return;
    this.activeElevator = elev;
    this.emitSnapshot();
  }

  public closeElevatorPanel(): void {
    this.activeElevator = null;
    this.emitSnapshot();
  }

  public selectElevatorFloor(floorIdx: number): void {
    if (!this.activeElevator) return;
    const elev = this.activeElevator;
    if (floorIdx < 0 || floorIdx > elev.floors) return;
    elev.targetFloor = floorIdx;
    elev.moving = floorIdx !== elev.currentFloor;
    if (elev.moving) {
      this.sound.playElevatorMove();
      // Lock player safely inside elevator cabin if standing inside/close
      if (Math.hypot(this.playerX - elev.baseWorldX, this.playerZ - elev.baseWorldZ) < 4.5) {
        elev.playerLockedInside = true;
        this.playerX = elev.baseWorldX;
        this.playerZ = elev.baseWorldZ;
      }
    }
    this.activeElevator = null;
    this.emitSnapshot();
  }

  public setRouteTarget(x: number, z: number, labelAr: string): void {
    const clamped = clampToWorld(x, z, 20);
    this.routeTarget = { x: clamped.x, z: clamped.z, labelAr };
    this.routePoints = computeRoute(this.playerX, this.playerZ, clamped.x, clamped.z, this.traversal === 'jet');
    this.beaconGroup.visible = true;
    const by = getGroundHeight(clamped.x, clamped.z);
    this.beaconGroup.position.set(clamped.x, by, clamped.z);
    this.emitSnapshot();
  }

  public clearRoute(): void {
    this.routeTarget = null;
    this.routePoints = [];
    this.beaconGroup.visible = false;
    this.emitSnapshot();
  }

  public teleportTo(worldX: number, worldZ: number, labelAr?: string): void {
    this.flushPendingChunks();
    const clamped = clampToWorld(worldX, worldZ, 80);
    this.teleporting = true;
    this.activeElevator = null;
    this.emitSnapshot();

    window.setTimeout(() => {
      if (this.disposed) return;
      this.playerX = clamped.x;
      this.playerZ = clamped.z;
      this.playerY = getGroundHeight(clamped.x, clamped.z) + (this.traversal === 'jet' ? 140 : 0.05);
      this.velY = 0;
      this.grounded = this.traversal !== 'jet';
      if (this.activeVehicle) {
        this.activeVehicle.worldX = this.playerX;
        this.activeVehicle.worldZ = this.playerZ;
        this.activeVehicle.worldY = this.playerY;
        this.tireTracks?.breakVehicleTrail(this.activeVehicle.id);
      }
      this.shiftFloatingOriginTo(this.playerX, this.playerZ);
      if (this.routeTarget) {
        this.routePoints = computeRoute(this.playerX, this.playerZ, this.routeTarget.x, this.routeTarget.z, this.traversal === 'jet');
      }
      this.teleporting = false;
      if (labelAr) this.notify(labelAr);
      this.emitSnapshot();
    }, 340);
  }

  public touchBoardJet(): void {
    if (this.traversal === 'jet') {
      this.triggerInteract();
      return;
    }
    let nearestJet: DrivableEntity | null = null;
    let bestD = Infinity;
    for (const v of this.vehicles) {
      if (v.kind !== 'jet') continue;
      const d = Math.hypot(v.worldX - this.playerX, v.worldZ - this.playerZ);
      if (d < bestD) {
        bestD = d;
        nearestJet = v;
      }
    }
    if (!nearestJet) return;
    if (bestD <= 24) {
      this.activeVehicle = nearestJet;
      this.traversal = 'jet';
      this.weaponRig.visible = false;
      this.thirdPersonAvatar.visible = false;
      this.yaw = nearestJet.yaw;
      nearestJet.throttle = Math.max(0.35, nearestJet.throttle);
      this.notify(ARABIC_LABELS.prompts.boardJet);
      this.emitSnapshot();
    } else {
      this.setRouteTarget(nearestJet.worldX, nearestJet.worldZ, 'القاعدة الجوية والمدرج');
      this.notify('توجّه إلى المدرج الجوي');
    }
  }

  public triggerInteract(): void {
    if (this.traversal === 'jet' || this.traversal === 'vehicle') {
      this.sound.updateJetEngine(false, 0);
      this.sound.updateVehicleAudio(false, 0, 0, 0, 0, false, false);
      this.sound.setHorn(false);
      this.vehicleHornActive = false;
      this.vehicleHornKey = false;
      this.vehicleTouchGas = false;
      this.vehicleTouchBrake = false;
      this.vehicleTouchHandbrake = false;
      this.vehicleTouchSteer = 0;
      this.interiorYawOffset = 0;
      this.interiorPitchOffset = 0;
      this.vehicleWeaponFiring = false;
      this.tankTouchFwd = 0;
      this.tankTouchTurn = 0;
      this.tankTouchStrafe = 0;
      if (this.traversal === 'vehicle') this.sound.playVehicleDoorSlam();
      if (this.activeVehicle) {
        this.activeVehicle.mesh.visible = true;
        this.clearSeatedPassengers(this.activeVehicle);
        let dIdx = 0;
        for (const s of this.soldiers) {
          if (s.faction === 'friendly' && s.alive && s.inVehicle && s.assignedVehicleId === this.activeVehicle.id) {
            s.inVehicle = false;
            s.assignedVehicleId = undefined;
            s.rig.root.visible = true;
            s.worldX = this.activeVehicle.worldX + Math.cos(this.activeVehicle.yaw + 0.7 + dIdx * 0.55) * 3.8;
            s.worldZ = this.activeVehicle.worldZ - Math.sin(this.activeVehicle.yaw + 0.7 + dIdx * 0.55) * 3.8;
            s.worldY = sampleDriveSurfaceHeight(s.worldX, s.worldZ).y;
            s.rig.root.position.set(s.worldX, s.worldY, s.worldZ);
            dIdx++;
          }
        }
        this.playerX = this.activeVehicle.worldX + Math.cos(this.activeVehicle.yaw) * 3.4;
        this.playerZ = this.activeVehicle.worldZ - Math.sin(this.activeVehicle.yaw) * 3.4;
        this.playerY = Math.max(sampleDriveSurfaceHeight(this.playerX, this.playerZ).y, this.activeVehicle.worldY);
      }
      this.cockpit?.setVisible(false);
      this.traversal = 'foot';
      this.activeVehicle = null;
      this.weaponRig.visible = !this.thirdPerson;
      this.thirdPersonAvatar.visible = this.thirdPerson;
      this.emitSnapshot();
      return;
    }

    // 1. Check nearby MLRS, Small Artillery Howitzer & Tactical Drone stations (generous 12.5m radius!)
    const nearStation = this.findNearestSupportStation(12.5);
    if (nearStation) {
      this.activeStation = nearStation;
      this.tabletOpen = true;
      this.droneChoiceOpen = nearStation.kind === 'drone';
      this.droneCameraActive = false;
      this.squadMenuOpen = false;
      this.sound.playRadioSquelch();
      this.emitSnapshot();
      return;
    }

    // 2. Check nearby friendly AI soldier ("قيادة / انضمام")
    const nearAlly = this.findNearestFriendlySoldier(7.5);
    if (nearAlly) {
      this.squadMenuOpen = !this.squadMenuOpen;
      this.sound.playRadioSquelch();
      this.emitSnapshot();
      return;
    }

    // 3. Check nearby vehicles / bikes / jets to board (unified generous 12.5m radius!)
    const nearVeh = this.findNearestVehicle(12.5);
    if (nearVeh && !nearVeh.destroyed) {
      this.mlrsSalvoCamTimer = 0;
      this.activeVehicle = nearVeh;
      this.traversal = nearVeh.kind === 'jet' ? 'jet' : 'vehicle';
      this.weaponRig.visible = false;
      this.thirdPersonAvatar.visible = false;
      this.yaw = nearVeh.yaw;
      if (nearVeh.kind === 'tank') {
        this.tankTurretYaw = 0;
        this.tankCannonPitch = 0;
      }
      if (nearVeh.kind === 'jet') {
        nearVeh.throttle = Math.max(0.35, nearVeh.throttle);
        this.notify(ARABIC_LABELS.prompts.boardJet);
      } else {
        if (!nearVeh.physics) {
          nearVeh.physics = createVehiclePhysicsState(nearVeh.worldX, nearVeh.worldZ, nearVeh.yaw, '4wd', true);
        } else {
          // Immediately start engine on boarding so gas, brakes, and steering unlock cleanly from frame 1!
          nearVeh.physics.engineRunning = true;
          nearVeh.physics.rpm = Math.max(0.24, nearVeh.physics.rpm);
        }
        const fallbackProfile =
          nearVeh.kind === 'bike' ? 'bike' : nearVeh.kind === 'tank' ? 'tank' : nearVeh.kind === 'truck' ? 'truck' : nearVeh.kind === 'pickup' ? 'pickup' : 'varta';
        // Auto-board selected friendly squad soldiers cleanly into non-bike vehicle seats!
        if (nearVeh.kind !== 'bike') {
          this.autoBoardSelectedSquad(nearVeh);
        }
        // Snap chase camera behind vehicle immediately on boarding so players see their ride clearly on frame 1
        const lx = nearVeh.worldX - this.originX;
        const lz = nearVeh.worldZ - this.originZ;
        const dist = nearVeh.kind === 'truck' ? 14.5 : nearVeh.kind === 'tank' ? 12.8 : nearVeh.kind === 'bike' ? 5.6 : 10.6;
        const height = nearVeh.kind === 'truck' ? 5.8 : nearVeh.kind === 'bike' ? 2.4 : 4.6;
        this.camera.position.set(lx + Math.sin(nearVeh.yaw) * dist, nearVeh.worldY + height, lz + Math.cos(nearVeh.yaw) * dist);
        this.camera.lookAt(lx - Math.sin(nearVeh.yaw) * 4.5, nearVeh.worldY + (nearVeh.kind === 'bike' ? 1.25 : 1.85), lz - Math.cos(nearVeh.yaw) * 4.5);
        this.thirdPerson = true; // Heroic chase camera by default on boarding
        this.sound.unlock();
        this.sound.playVehicleDoorSlam();
        this.sound.playEngineStart(nearVeh.rig?.soundProfile ?? fallbackProfile);
        this.notify('تم تشغيل المحرك — جاهز للقيادة');
      }
      this.emitSnapshot();
      return;
    }

    // 2. Check nearby elevator
    const nearElev = this.findNearestElevator(5.8);
    if (nearElev) {
      this.activeElevator = nearElev;
      this.sound.playElevatorChime();
      this.emitSnapshot();
      return;
    }

    // 3. Check nearby ammo crate to refill all weapons
    if (this.destruction) {
      for (const p of this.destruction.props) {
        if (p.kind === 'ammoCrate' && !p.broken) {
          if (Math.hypot(this.playerX - p.worldPos.x, this.playerZ - p.worldPos.z) < 4.5) {
            this.magAmmo = { fists: 0, pistol: WEAPONS.pistol.magSize, rifle: WEAPONS.rifle.magSize, rpg: WEAPONS.rpg.magSize };
            this.reserveAmmo = { fists: 0, pistol: WEAPONS.pistol.reserveMax, rifle: WEAPONS.rifle.reserveMax, rpg: WEAPONS.rpg.reserveMax };
            this.sound.playAmmoRefill();
            this.notify(ARABIC_LABELS.prompts.reloaded);
            this.emitSnapshot();
            return;
          }
        }
      }
    }

    // 4. Check nearby hinged door to toggle open/close
    for (const d of this.doors) {
      if (Math.hypot(this.playerX - d.worldPos.x, this.playerZ - d.worldPos.z) < 4.8 && Math.abs(this.playerY - (d.worldPos.y - 1.5)) < 2.8) {
        d.isOpen = !d.isOpen;
        this.sound.playDoorToggle(d.isOpen);
        this.notify(d.isOpen ? ARABIC_LABELS.prompts.openDoor : ARABIC_LABELS.prompts.closeDoor);
        return;
      }
    }
  }

  private notify(msg: string): void {
    this.notificationAr = msg;
    this.notificationTimer = 2.4;
    this.emitSnapshot();
  }

  private findNearestElevator(maxDist: number): ElevatorController | null {
    let best: ElevatorController | null = null;
    let bestD = maxDist;
    for (const el of this.elevators) {
      const d = Math.hypot(this.playerX - el.baseWorldX, this.playerZ - el.baseWorldZ);
      if (d < bestD && Math.abs(this.playerY - el.currentLocalY) < 4.2) {
        bestD = d;
        best = el;
      }
    }
    return best;
  }

  private findNearestVehicle(maxDist: number): DrivableEntity | null {
    let best: DrivableEntity | null = null;
    let bestD = maxDist;
    for (const v of this.vehicles) {
      const d = Math.hypot(this.playerX - v.worldX, this.playerZ - v.worldZ);
      if (d < bestD && Math.abs(this.playerY - v.worldY) < 4.8) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  private getContextPrompt(): string | null {
    if (this.tabletOpen || !this.bootCoreReady) return null;
    if (this.traversal === 'jet' || this.traversal === 'vehicle') {
      return ARABIC_LABELS.touch.exit;
    }
    // Clear Arabic action labels for MLRS ("استخدام قاذفة الصواريخ"), Artillery & Drone!
    const nearSt = this.findNearestSupportStation(12.5);
    if (nearSt) {
      return nearSt.kind === 'mlrs'
        ? 'استخدام قاذفة الصواريخ'
        : nearSt.kind === 'howitzer'
          ? 'استخدام المدفعية'
          : 'تشغيل المسيرة';
    }
    // Friendly camp soldiers command menu prompt
    if (this.findNearestFriendlySoldier(6.0)) return 'تحدث / أوامر';
    const veh = this.findNearestVehicle(12.5);
    if (veh && !veh.destroyed) {
      return veh.kind === 'jet' ? ARABIC_LABELS.prompts.boardJet : veh.kind === 'bike' ? 'ركوب الدراجة' : ARABIC_LABELS.prompts.driveArmor;
    }
    if (this.findNearestElevator(5.8)) return ARABIC_LABELS.prompts.callElevator;
    if (this.destruction) {
      for (const p of this.destruction.props) {
        if (p.kind === 'ammoCrate' && !p.broken && Math.hypot(this.playerX - p.worldPos.x, this.playerZ - p.worldPos.z) < 4.5) {
          return ARABIC_LABELS.prompts.refillAmmo;
        }
      }
    }
    for (const d of this.doors) {
      if (Math.hypot(this.playerX - d.worldPos.x, this.playerZ - d.worldPos.z) < 4.8 && Math.abs(this.playerY - (d.worldPos.y - 1.5)) < 2.8) {
        return d.isOpen ? ARABIC_LABELS.prompts.closeDoor : ARABIC_LABELS.prompts.openDoor;
      }
    }
    return null;
  }

  // ================= Weapons & Destruction Calibration =================
  private tryFire(): void {
    if (this.gameMode !== 'playing') return;
    if (this.traversal === 'jet') {
      this.fireJetMissile();
      return;
    }
    if (this.traversal === 'vehicle' && this.activeVehicle) {
      if (this.activeVehicle.kind === 'tank') {
        this.fireTankCannon();
      } else {
        this.fireVehicleWeapon();
      }
      return;
    }
    if (this.traversal !== 'foot') return;
    if (this.fireCooldown > 0 || this.reloadTimer > 0) return;

    const spec = WEAPONS[this.weaponId];
    if (this.weaponId === 'fists') {
      // Unarmed melee punch ("قبضة") — raycast close range against enemies, civilians, & glass/crates!
      this.fireCooldown = 1 / spec.fireRate;
      this.recoilKick = 1.0;
      this.trauma = Math.min(1, this.trauma + spec.cameraShake);
      this._raycaster.setFromCamera(this._ndcCenter, this.camera);
      this._raycaster.far = spec.range;
      const pDir = this._raycaster.ray.direction;
      const pOrigX = this.camera.position.x + this.originX;
      const pOrigY = this.camera.position.y;
      const pOrigZ = this.camera.position.z + this.originZ;
      let landed = false;

      // 1. Check hostile soldiers within punch reach
      for (const s of this.soldiers) {
        if (s.faction !== 'enemy' || !s.alive) continue;
        const toX = s.worldX - pOrigX;
        const toY = s.worldY + 1.1 - pOrigY;
        const toZ = s.worldZ - pOrigZ;
        const proj = toX * pDir.x + toY * pDir.y + toZ * pDir.z;
        if (proj < 0.2 || proj > spec.range) continue;
        const dSq = (toX - pDir.x * proj) ** 2 + (toY - pDir.y * proj) ** 2 + (toZ - pDir.z * proj) ** 2;
        if (dSq < 1.15 * 1.15) {
          this.damageSoldier(s, 36, pDir.x, pDir.z, false);
          this.hitMarkerTimer = 0.22;
          landed = true;
          break;
        }
      }
      // 2. Check civilians (triggers police report & wanted level!)
      if (!landed && this.worldLife) {
        const civHit = this.worldLife.attackCivilianAlongRay(pOrigX, pOrigY, pOrigZ, pDir.x, pDir.y, pDir.z, spec.range + 0.6);
        if (civHit) {
          this.triggerCivilianPoliceReport(civHit.isShepherd);
          this.hitMarkerTimer = 0.22;
          landed = true;
        }
      }
      // 3. Check breakable glass/crates within punch reach
      if (!landed) {
        const meleeHits = this._raycaster.intersectObjects(this.destruction.shootables, false);
        if (meleeHits.length > 0) {
          const prop = this.destruction.propByMesh.get(meleeHits[0].object);
          if (prop && !prop.broken) {
            prop.hp -= 24;
            if (prop.kind === 'glass' || prop.hp <= 0) {
              prop.broken = true;
              prop.mesh.visible = false;
              if (prop.contactShadow) prop.contactShadow.visible = false;
              if (prop.kind === 'glass') this.sound.playGlassShatter();
            }
          }
          landed = true;
        }
      }
      this.sound.playPunch(landed);
      this.emitSnapshot();
      return;
    }
    if (this.magAmmo[this.weaponId] <= 0) {
      this.startReload();
      return;
    }

    this.magAmmo[this.weaponId] -= 1;
    this.fireCooldown = 1 / spec.fireRate;
    this.muzzleTimer = 0.06;
    this.recoilKick = 1.0;
    this.pitch += spec.recoilPitch;
    this.yaw += (Math.random() - 0.5) * spec.recoilYaw;
    this.trauma = Math.min(1, this.trauma + spec.cameraShake);

    if (this.weaponId === 'pistol') this.sound.playPistol();
    else if (this.weaponId === 'rifle') this.sound.playRifle();
    else this.sound.playRpgLaunch();

    // Nearby gunshots spook citizens slightly even if missed
    this.worldLife?.alertNearbyCitizens(this.playerX, this.playerZ, 26);

    // Raycast from screen center
    this._raycaster.setFromCamera(this._ndcCenter, this.camera);
    this._raycaster.far = spec.range;
    const hits = this._raycaster.intersectObjects(this.destruction.shootables, false);

    const dir = this._tmpForward.copy(this._raycaster.ray.direction);
    const muzzleOrigin = this._tmpVec3C.set(
      this.camera.position.x + this.originX + dir.x * 1.1,
      this.camera.position.y + dir.y * 1.1 - 0.14,
      this.camera.position.z + this.originZ + dir.z * 1.1,
    );

    if (this.weaponId === 'rpg') {
      // RPG-7 massive rear venturi backblast cone + dust plume + sound!
      this.vfx.spawnRpgBackblast(muzzleOrigin, dir);
      this.sound.playBackblast();
      const startW = muzzleOrigin.clone().addScaledVector(dir, 0.5);
      const rMesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 1.1, 8),
        new THREE.MeshBasicMaterial({ color: 0xffb347 }),
      );
      rMesh.rotation.x = Math.PI / 2;
      rMesh.position.copy(startW);
      rMesh.lookAt(startW.x + dir.x * 10, startW.y + dir.y * 10, startW.z + dir.z * 10);
      this.worldGroup.add(rMesh);
      this.missiles.push({
        mesh: rMesh,
        worldPos: startW,
        vel: dir.clone().multiplyScalar(84),
        life: 4.5,
        isArtillery: false,
      });
      this.emitSnapshot();
      return;
    }

    // Eject spinning brass 5.56mm/9mm shell casing (zero alloc)!
    this._tmpRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.vfx.spawnShellCasing(muzzleOrigin, this._tmpRight, this._tmpUp, false);

    // Check ray hit against Enemy Soldiers & Enemy Vehicles first!
    let hitEntity = false;
    const endDefault = this._tmpVec3D.copy(muzzleOrigin).addScaledVector(dir, 95);
    const dmg = this.weaponId === 'pistol' ? 28 : 42;
    let bestT = spec.range;
    let hitSoldier: SoldierAiEntity | null = null;
    let hitVeh: DrivableEntity | null = null;

    for (const s of this.soldiers) {
      if (s.faction !== 'enemy' || !s.alive) continue;
      const toX = s.worldX - muzzleOrigin.x;
      const toY = s.worldY + 1.1 - muzzleOrigin.y;
      const toZ = s.worldZ - muzzleOrigin.z;
      const proj = toX * dir.x + toY * dir.y + toZ * dir.z;
      if (proj < 0.8 || proj > bestT) continue;
      const dSq = (toX - dir.x * proj) ** 2 + (toY - dir.y * proj) ** 2 + (toZ - dir.z * proj) ** 2;
      if (dSq < 0.95 * 0.95) {
        bestT = proj;
        hitSoldier = s;
        hitVeh = null;
      }
    }
    for (const v of this.vehicles) {
      if (v.faction !== 'enemy' || v.destroyed) continue;
      const rad = v.kind === 'tank' ? 3.8 : v.kind === 'jet' ? 5.2 : 2.9;
      const toX = v.worldX - muzzleOrigin.x;
      const toY = v.worldY + 1.5 - muzzleOrigin.y;
      const toZ = v.worldZ - muzzleOrigin.z;
      const proj = toX * dir.x + toY * dir.y + toZ * dir.z;
      if (proj < 1.0 || proj > bestT) continue;
      const dSq = (toX - dir.x * proj) ** 2 + (toY - dir.y * proj) ** 2 + (toZ - dir.z * proj) ** 2;
      if (dSq < rad * rad) {
        bestT = proj;
        hitVeh = v;
        hitSoldier = null;
      }
    }
    if (hitSoldier) {
      hitEntity = true;
      const hitPt = this._tmpVec3E.copy(muzzleOrigin).addScaledVector(dir, bestT);
      this.vfx.spawnTracer(muzzleOrigin, hitPt, 0xffe07d);
      this.damageSoldier(hitSoldier, dmg, dir.x, dir.z, false);
      this.hitMarkerTimer = 0.22;
    } else if (hitVeh) {
      hitEntity = true;
      const hitPt = this._tmpVec3E.copy(muzzleOrigin).addScaledVector(dir, bestT);
      this.vfx.spawnTracer(muzzleOrigin, hitPt, 0xffe07d);
      this.damageVehicle(hitVeh, dmg * 0.65);
      this.sound.playMetalRicochet();
      this._tmpVec3B.set(hitPt.x - this.originX, hitPt.y, hitPt.z - this.originZ);
      this.destruction.spawnParticles(this._tmpVec3B, 9, 0xfff0a0, 7.5, 0.38);
      this.hitMarkerTimer = 0.22;
    } else {
      // Check if bullet struck an innocent civilian or shepherd -> triggers Police Report!
      const civHit = this.worldLife?.attackCivilianAlongRay(
        muzzleOrigin.x,
        muzzleOrigin.y,
        muzzleOrigin.z,
        dir.x,
        dir.y,
        dir.z,
        Math.min(bestT, spec.range),
      );
      if (civHit) {
        hitEntity = true;
        this._tmpVec3E.set(civHit.hitX, civHit.hitY, civHit.hitZ);
        this.vfx.spawnTracer(muzzleOrigin, this._tmpVec3E, 0xffe07d);
        this._tmpVec3B.set(civHit.hitX - this.originX, civHit.hitY, civHit.hitZ - this.originZ);
        this.destruction.spawnParticles(this._tmpVec3B, 6, 0xef4444, 5.2, 0.32);
        this.triggerCivilianPoliceReport(civHit.isShepherd);
        this.hitMarkerTimer = 0.22;
      } else if (hits.length > 0) {
        this._tmpVec3E.set(hits[0].point.x + this.originX, hits[0].point.y, hits[0].point.z + this.originZ);
        this.vfx.spawnTracer(muzzleOrigin, this._tmpVec3E, 0xffe07d);
      } else {
        this.vfx.spawnTracer(muzzleOrigin, endDefault, 0xffe07d);
      }
    }
    if (hitEntity) {
      if (this.magAmmo[this.weaponId] === 0 && this.reserveAmmo[this.weaponId] > 0) this.startReload();
      this.emitSnapshot();
      return;
    }

    if (hits.length > 0) {
      const hit = hits[0];
      const worldHit = this._tmpVec3E.set(
        hit.point.x + this.originX,
        hit.point.y,
        hit.point.z + this.originZ,
      );
      if (hit.face) {
        this._tmpNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
      } else {
        this._tmpNormal.set(0, 1, 0);
      }

      const prop = this.destruction.propByMesh.get(hit.object);
      if (prop && !prop.broken) {
        prop.hp -= spec.wallDamage * 1.4;
        if (prop.kind === 'glass') {
          this.sound.playGlassShatter();
          prop.broken = true;
          prop.mesh.visible = false;
          if (prop.contactShadow) prop.contactShadow.visible = false;
          this.destruction.spawnParticles(hit.point, 12, 0xc7efff, 5, 0.7);
        } else if (prop.kind === 'barrel' && prop.hp <= 0) {
          this.sound.playMetalRicochet();
          prop.broken = true;
          prop.mesh.visible = false;
          if (prop.contactShadow) prop.contactShadow.visible = false;
          this.detonateAt(prop.worldPos, ARTILLERY_WALL_DAMAGE, ARTILLERY_BLAST_RADIUS);
        } else if (prop.kind === 'crate' && prop.hp <= 0) {
          this.sound.playSandImpact();
          prop.broken = true;
          prop.mesh.visible = false;
          if (prop.contactShadow) prop.contactShadow.visible = false;
          this.destruction.spawnDebrisBurst(hit.point, 8, 7, true);
        } else {
          if (prop.kind === 'barrel') this.sound.playMetalRicochet();
          else this.sound.playSandImpact();
          this.destruction.spawnParticles(hit.point, 6, prop.kind === 'barrel' ? 0xffe896 : 0xffd08a, 4.5, 0.45);
        }
      } else {
        const cell = this.destruction.cellByMesh.get(hit.object);
        if (cell) {
          this.sound.playSandImpact();
          if (this.weaponId === 'pistol') {
            // Strict pistol rule: bullet hole + tiny plaster puff only!
            this.destruction.stampBulletHole(worldHit, this._tmpNormal, this.originX, this.originZ);
            this.destruction.spawnParticles(hit.point, 4, 0xd8cbb6, 2.8, 0.38);
          } else {
            // Rifle progressively erodes sub-cells -> Cracked -> Chipped -> Breached (rebar visible)
            this.destruction.stampBulletHole(worldHit, this._tmpNormal, this.originX, this.originZ);
            this.destruction.applyCellDamage(cell, spec.wallDamage, hit.point, true);
            this.hitstopTimer = Math.max(this.hitstopTimer, spec.hitstopSec);
          }
        } else {
          this.sound.playSandImpact();
          this.destruction.spawnParticles(hit.point, 4, 0xd8c3a5, 3.2, 0.4);
        }
      }
    }

    if (this.magAmmo[this.weaponId] === 0 && this.reserveAmmo[this.weaponId] > 0) {
      this.startReload();
    }
    this.emitSnapshot();
  }

  private detonateAt(worldPos: THREE.Vector3, damage: number, radius: number): void {
    const heavy = radius >= 6.0;
    this.sound.playExplosion(heavy);
    const d = Math.hypot(worldPos.x - this.playerX, worldPos.z - this.playerZ);
    const falloff = Math.max(0.15, 1 - d / 110);
    this.trauma = Math.min(1, this.trauma + (heavy ? 0.95 : 0.72) * falloff);
    this.hitstopTimer = heavy ? 0.065 : 0.04;

    this.destruction.triggerExplosion(
      worldPos,
      damage,
      radius,
      this.originX,
      this.originZ,
      (chainPos) => {
        window.setTimeout(() => {
          if (!this.disposed) this.detonateAt(chainPos, ARTILLERY_WALL_DAMAGE, ARTILLERY_BLAST_RADIUS);
        }, 120);
      },
    );

    // Apply blast splash damage to nearby soldiers & vehicles (triggers death collapse & tank turret toss!)
    const splashR = Math.max(radius * 1.9, 10.5);
    for (const s of this.soldiers) {
      if (!s.alive) continue;
      const ds = Math.hypot(s.worldX - worldPos.x, s.worldZ - worldPos.z);
      if (ds <= splashR) {
        const k = 1 - ds / splashR;
        this.damageSoldier(s, damage * (0.65 + k * 0.9), s.worldX - worldPos.x, s.worldZ - worldPos.z, true);
      }
    }
    for (const v of this.vehicles) {
      if (v.destroyed) continue;
      const dv = Math.hypot(v.worldX - worldPos.x, v.worldZ - worldPos.z);
      if (dv <= splashR + 4) {
        this.damageVehicle(v, damage * 1.45);
      }
    }
  }

  // ================= Height & Collision Query (Terrain + Split Building Floors + Multi-Axis Switchback Stairs + Elevators) =================
  private queryWalkableHeight(wx: number, wz: number, currentY: number): number {
    let h = getGroundHeight(wx, wz);
    const maxStep = currentY + 1.65;

    for (const b of this.buildings) {
      if (wx < b.worldX - b.width / 2 - 0.5 || wx > b.worldX + b.width / 2 + 0.5) continue;
      if (wz < b.worldZ - b.depth / 2 - 0.5 || wz > b.worldZ + b.depth / 2 + 0.5) continue;

      for (const s of b.slabs) {
        if (wx >= s.minX && wx <= s.maxX && wz >= s.minZ && wz <= s.maxZ && s.y <= maxStep && s.y > h) {
          h = s.y;
        }
      }
      for (const st of b.stairs) {
        if (wx >= st.minX && wx <= st.maxX && wz >= st.minZ && wz <= st.maxZ) {
          const span = st.axis === 'z' ? Math.max(0.1, st.maxZ - st.minZ) : Math.max(0.1, st.maxX - st.minX);
          const rawT =
            st.axis === 'z'
              ? st.dir === -1
                ? (st.maxZ - wz) / span
                : (wz - st.minZ) / span
              : st.dir === -1
                ? (st.maxX - wx) / span
                : (wx - st.minX) / span;
          const t = Math.max(0, Math.min(1, rawT));
          const sy = st.startY + (st.endY - st.startY) * t;
          if (sy <= currentY + 2.1 && sy > h) {
            h = sy;
          }
        }
      }
      if (b.elevator) {
        const el = b.elevator;
        if (
          Math.abs(wx - el.baseWorldX) <= el.halfW + 0.2 &&
          Math.abs(wz - el.baseWorldZ) <= el.halfD + 0.2 &&
          el.currentLocalY + 0.24 <= maxStep
        ) {
          h = Math.max(h, el.currentLocalY + 0.24);
        }
      }
    }
    return h;
  }

  // ================= Main Simulation & Render Loop =================
  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    if (this.contextLost || this.renderer.getContext().isContextLost()) {
      this.frameId = window.setTimeout(() => this.tick(), 250);
      return;
    }
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;
    this.fpsFrames++;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.max(1, Math.min(144, Math.round(this.fpsFrames / this.fpsAccum)));
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    // Hitstop pauses physics briefly on heavy impacts while camera shake keeps running
    let simDt = dt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      simDt = 0;
    }

    if (!this.bootCoreReady) {
      this.renderer.render(this.scene, this.camera);
      this.scheduleNextFrame();
      return;
    }

    if (this._verifyHoldCam) {
      this.skyMesh.position.copy(this.camera.position);
      this.renderer.render(this.scene, this.camera);
      this.scheduleNextFrame();
      return;
    }

    try {
      if (this.gameMode === 'title') {
        this.updateTitleCamera(dt);
      } else if (this.gameMode === 'playing') {
        this.updateSimulation(simDt, dt);
      }

      // Rotate HQ radar dishes, sweep watchtower searchlights, animate cloth flags, volumetrics, water ripples & distance-cull planar reflectors
      for (const r of this.rotors) r.rotation.y += dt * 0.55;
      for (const sp of this.searchlightPivots) {
        sp.pivot.rotation.y = sp.baseY + Math.sin(this.elapsed * 0.36 + sp.phase) * 0.42;
      }
      for (const fm of this.flagShaders) fm.uniforms.uTime.value = this.elapsed;
      for (const v of this.volumetricShaders) v.mat.uniforms.uTime.value = this.elapsed;
      const useHeavy = this.shouldUseHeavyEffects();
      const usePlanar = useHeavy && this.canUseHalfFloatRT;
      const camWorldX = this.camera.position.x + this.originX;
      const camWorldZ = this.camera.position.z + this.originZ;
      const directOut = this.composer && useHeavy ? 0.0 : 1.0;
      // Cap live planar reflectors to the 2 nearest visible surfaces to prevent VRAM / FBO thrashing
      const candidates = this._reflectorCandidates;
      candidates.length = 0;
      for (let i = 0; i < this.reflectorMeta.length; i++) {
        const meta = this.reflectorMeta[i];
        meta.shader.uniforms.uTime.value = this.elapsed;
        if (meta.shader.uniforms.uDirectOutput) {
          meta.shader.uniforms.uDirectOutput.value = directOut;
        }
        meta.reflector.visible = false;
        meta.fallbackMesh.visible = true;
        if (usePlanar) {
          const dx = meta.worldX - camWorldX;
          const dz = meta.worldZ - camWorldZ;
          const distSq = dx * dx + dz * dz;
          if (distSq <= meta.maxDistSq) {
            candidates.push({ idx: i, distSq });
          }
        }
      }
      if (candidates.length > 0) {
        candidates.sort((a, b) => a.distSq - b.distSq);
        const maxActive = this.quality === 'mobile' ? 1 : 2;
        for (let k = 0; k < Math.min(maxActive, candidates.length); k++) {
          const meta = this.reflectorMeta[candidates[k].idx];
          meta.reflector.visible = true;
          meta.fallbackMesh.visible = false;
        }
      }
      this.updateAmbientDust(dt);
      this.tireTracks?.update(this.elapsed, dt);
      this.dustUniforms.uTime.value = this.elapsed;
      this.skyUniforms.uTime.value = this.elapsed;
      this.skyMesh.position.copy(this.camera.position);

      // Keep shadow frustum anchored tightly around camera; refresh every 3rd frame on Balanced to cut GPU lag ~66%!
      if (!this.isSoftwareGl && this.sunLight.castShadow) {
        this.sunLight.target.position.set(this.playerX - this.originX, this.playerY, this.playerZ - this.originZ);
        this.sunLight.position.set(
          this.playerX - this.originX - (this.timeOfDay === 'night' ? -90 : 120),
          this.timeOfDay === 'day' ? 160 : 82,
          this.playerZ - this.originZ - 110,
        );
        if (!this.renderer.shadowMap.autoUpdate) {
          this._shadowTick = (this._shadowTick + 1) % 3;
          if (this._shadowTick === 0) {
            this.renderer.shadowMap.needsUpdate = true;
          }
        }
      }

      // Render through EffectComposer on Ultra GPU preset
      if (this.colorGradingPass) {
        this.colorGradingPass.uniforms.uTime.value = this.elapsed;
        this.colorGradingPass.uniforms.uThermal.value =
          this.tabletOpen && this.droneCameraActive && this.droneThermal ? 1.0 : 0.0;
      }
      // Render 3 real-time cockpit mirrors (disabled on tank, dirt bike & real native-interior GLB vehicles!)
      const showCockpit = Boolean(
        this.cockpit &&
        this.traversal === 'vehicle' &&
        !this.thirdPerson &&
        this.activeVehicle &&
        !this.activeVehicle.rig?.hasNativeInterior &&
        this.activeVehicle.kind !== 'tank' &&
        this.activeVehicle.kind !== 'bike',
      );
      if (this.cockpit && this.activeVehicle) {
        if (showCockpit) {
          this.cockpit.setVisible(true);
          this.activeVehicle.mesh.visible = true;
          this._tmpVec3B.set(
            this.activeVehicle.worldX - this.originX,
            this.activeVehicle.worldY,
            this.activeVehicle.worldZ - this.originZ,
          );
          this.cockpit.renderMirrors(
            this.renderer,
            this.scene,
            this._tmpVec3B,
            this.activeVehicle.yaw,
            this.quality === 'mobile',
            this.isSoftwareGl,
            this.reflectors,
          );
          // Hide exterior chassis during main windshield pass so nothing clips interior dashboard!
          this.activeVehicle.mesh.visible = false;
        } else {
          this.cockpit.setVisible(false);
          this.activeVehicle.mesh.visible = true;
        }
      }

      if (this.tabletOpen && this.droneCameraActive) {
        // Split Dual-Angle Drone Rendering:
        // Bottom 64%: belly optical downward gimbal camera (`this.camera`)
        // Top 36%: angled oblique forward-left aerial camera (`this.droneObliqueCam`)
        const w = Math.max(1, this.renderer.domElement.clientWidth || window.innerWidth);
        const h = Math.max(1, this.renderer.domElement.clientHeight || window.innerHeight);
        const hBottom = Math.round(h * 0.64);
        const hTop = Math.max(1, h - hBottom);

        this.renderer.setRenderTarget(null);
        this.renderer.setScissorTest(true);

        // Bottom viewport: main downward gimbal camera
        this.camera.aspect = w / Math.max(1, hBottom);
        this.camera.updateProjectionMatrix();
        this.renderer.setViewport(0, 0, w, hBottom);
        this.renderer.setScissor(0, 0, w, hBottom);
        this.renderer.render(this.scene, this.camera);

        // Top viewport: oblique side-angled overview showing horizon & flight corridor
        this.droneObliqueCam.aspect = w / Math.max(1, hTop);
        this.droneObliqueCam.updateProjectionMatrix();
        this.renderer.setViewport(0, hBottom, w, hTop);
        this.renderer.setScissor(0, hBottom, w, hTop);
        this.renderer.render(this.scene, this.droneObliqueCam);

        this.renderer.setScissorTest(false);
        this.renderer.setViewport(0, 0, w, h);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
      } else if (this.composer && useHeavy) {
        try {
          this.composer.render();
        } catch {
          this.composer = null;
          this.bloomPass = null;
          this.colorGradingPass = null;
          for (const meta of this.reflectorMeta) {
            if (meta.shader.uniforms.uDirectOutput) {
              meta.shader.uniforms.uDirectOutput.value = 1.0;
            }
          }
          this.renderer.setRenderTarget(null);
          this.renderer.render(this.scene, this.camera);
        }
      } else {
        this.renderer.setRenderTarget(null);
        this.renderer.render(this.scene, this.camera);
      }
    } catch (err) {
      // Never allow a single frame fault (e.g. entering vehicle or WebGL quirk) to kill the loop or black out screen!
      console.error('[Engine frame recovery]', err);
      this.cockpit?.setVisible(false);
      if (this.activeVehicle) this.activeVehicle.mesh.visible = true;
      try {
        this.renderer.setRenderTarget(null);
        this.renderer.render(this.scene, this.camera);
      } catch {
        // Ignore secondary render fault
      }
    }

    this.snapshotAccum += dt;
    if (this.snapshotAccum >= 0.1) {
      this.snapshotAccum = 0;
      this.emitSnapshot();
    }

    this.scheduleNextFrame();
  }

  private updateTitleCamera(dt: number): void {
    // Sweeping low-altitude golden-hour hero framing over Friendly HQ entrance, Arabic sign, tank & 4x4
    const t = this.elapsed * 0.16;
    const hq = FACILITIES[0];
    const cx = hq.x - this.originX - 38 + Math.sin(t) * 26;
    const cz = hq.z - this.originZ + 62 + Math.cos(t * 0.8) * 14;
    const cy = 14 + Math.sin(t * 1.1) * 3.5;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(hq.x - this.originX + 4, 8.5, hq.z - this.originZ + 6);
    this.weaponRig.visible = false;
    this.destruction.update(dt);
  }

  private updateSimulation(simDt: number, realDt: number): void {
    // Update timers
    if (this.fireCooldown > 0) this.fireCooldown -= realDt;
    if (this.muzzleTimer > 0) this.muzzleTimer -= realDt;
    if (this.notificationTimer > 0) {
      this.notificationTimer -= realDt;
      if (this.notificationTimer <= 0) this.notificationAr = null;
    }
    if (this.hitMarkerTimer > 0) this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - realDt);
    if (this.squadSubtitleTimer > 0) {
      this.squadSubtitleTimer -= realDt;
      if (this.squadSubtitleTimer <= 0) this.squadSubtitleAr = null;
    }
    this.trauma = Math.max(0, this.trauma - realDt * 1.65);
    this.recoilKick = THREE.MathUtils.damp(this.recoilKick, 0, 18, realDt);

    // Multi-stage Reloading (mag drop + sound + charging handle / RPG detent!)
    if (this.reloadTimer > 0) {
      this.reloadTimer -= realDt;
      const prog = Math.max(0, Math.min(1, 1 - this.reloadTimer / Math.max(0.2, this.reloadTotal)));
      if (!this.reloadMagDropped && prog > 0.22 && (this.weaponId === 'rifle' || this.weaponId === 'pistol')) {
        this.reloadMagDropped = true;
        this.sound.playMagDrop();
        this._tmpVec3C.set(
          this.camera.position.x + this.originX - Math.sin(this.yaw) * 0.45,
          this.camera.position.y - 0.35,
          this.camera.position.z + this.originZ - Math.cos(this.yaw) * 0.45,
        );
        this._tmpVec3D.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        this._tmpVec3E.set(0, 1, 0);
        this.vfx?.spawnShellCasing(this._tmpVec3C, this._tmpVec3D, this._tmpVec3E, true);
      }
      if (!this.reloadRackPlayed && prog > 0.68) {
        this.reloadRackPlayed = true;
        if (this.weaponId === 'rpg') this.sound.playRpgDetent();
        else this.sound.playChargingHandle();
      }
      if (this.reloadTimer <= 0) {
        const spec = WEAPONS[this.weaponId];
        const need = spec.magSize - this.magAmmo[this.weaponId];
        const take = Math.min(need, this.reserveAmmo[this.weaponId]);
        this.magAmmo[this.weaponId] += take;
        this.reserveAmmo[this.weaponId] -= take;
        this.notify(ARABIC_LABELS.prompts.reloaded);
      }
    }

    // Continuous auto-fire for rifle
    if ((this.mouseFiring || this.touchFiring) && WEAPONS[this.weaponId].auto && this.traversal === 'foot' && !this.tabletOpen) {
      this.tryFire();
    }

    // Update hinged doors, sliding hangar doors & automated gatehouse security boom arms
    for (const d of this.doors) {
      const target = d.isOpen ? 1 : 0;
      d.openProgress = THREE.MathUtils.damp(d.openProgress, target, 7, realDt);
      if (d.kind === 'sliding' && d.leftLeaf && d.rightLeaf) {
        const off = (d.slideOffset ?? 5.0) * d.openProgress;
        d.leftLeaf.position.x = (d.closedLeftX ?? -3.2) - off;
        d.rightLeaf.position.x = (d.closedRightX ?? 3.2) + off;
      } else {
        d.pivot.rotation.y = d.baseRotY + d.openProgress * (Math.PI * 0.56);
      }
    }
    for (const gb of this.gateBooms) {
      const dist = Math.hypot(this.playerX - gb.worldX, this.playerZ - gb.worldZ);
      const targetOpen = dist < 28 ? 1 : 0;
      gb.openProgress = THREE.MathUtils.damp(gb.openProgress, targetOpen, 4.5, realDt);
      gb.pivot.rotation.x = gb.sideDir * gb.openProgress * 1.28;
    }
    // Enable dusk/night headlight cones cleanly across all vehicles
    const lightsNight = this.timeOfDay !== 'day';
    for (const veh of this.vehicles) {
      if (!veh.rig) continue;
      for (const cone of veh.rig.headlightCones) {
        cone.visible = lightsNight;
      }
    }

    for (const el of this.elevators) {
      const targetY = el.targetFloor * el.floorHeight;
      if (el.moving) {
        // Close steel doors before moving
        el.doorOpen = THREE.MathUtils.damp(el.doorOpen, 0, 10, realDt);
        if (el.doorOpen < 0.08) {
          const diff = targetY - el.currentLocalY;
          const speed = Math.min(5.8, Math.max(1.4, Math.abs(diff) * 1.8));
          const step = Math.sign(diff) * Math.min(Math.abs(diff), speed * simDt);
          el.currentLocalY += step;
          if (el.playerLockedInside) {
            this.playerY = el.currentLocalY + 0.24;
          }
          if (Math.abs(targetY - el.currentLocalY) < 0.03) {
            el.currentLocalY = targetY;
            el.currentFloor = el.targetFloor;
            el.moving = false;
            el.playerLockedInside = false;
            this.sound.playElevatorChime();
          }
        }
      } else {
        el.doorOpen = THREE.MathUtils.damp(el.doorOpen, 1, 8, realDt);
      }
      el.cabinGroup.position.y = el.currentLocalY;
      el.leftDoor.position.x = -el.halfW * 0.48 - el.doorOpen * el.halfW * 0.72;
      el.rightDoor.position.x = el.halfW * 0.48 + el.doorOpen * el.halfW * 0.72;
    }

    // Traversal movement
    if (this.traversal === 'foot') this.updateFootMovement(simDt);
    else if (this.traversal === 'jet') this.updateJetFlight(simDt);
    else if (this.traversal === 'vehicle') this.updateGroundVehicle(simDt);
    else if (this.traversal === 'parachute') this.updateParachute(simDt);

    // Floating-origin re-center every 500m
    if (shouldShiftFloatingOrigin(this.playerX - this.originX, this.playerZ - this.originZ)) {
      this.shiftFloatingOriginTo(this.playerX, this.playerZ);
    }

    // Update projectiles (RPG + Jet missiles + MLRS + Howitzer shells), VFX & AI Squad/Hostiles
    this.updateMissiles(simDt);
    this.destruction.update(simDt);
    this.vfx?.update(simDt);
    this.updateAiAndSupport(simDt);

    // Living world tick (animals, predators, citizens, checkpoints, traffic & Police chases!)
    if (this.wantedLevel > 0) {
      this.wantedDecayTimer += realDt;
      if (this.wantedDecayTimer > 28) {
        this.wantedDecayTimer = 0;
        this.wantedLevel = Math.max(0, this.wantedLevel - 1);
      }
    }
    this.sound.updatePoliceSiren(this.wantedLevel > 0, this.elapsed);

    // Continuous ambient desert wind (subtle rush on speed, muffled inside armored cockpit)
    const windSpeedMps =
      this.traversal === 'vehicle' && this.activeVehicle?.physics
        ? Math.hypot(this.activeVehicle.physics.vx, this.activeVehicle.physics.vz)
        : this.traversal === 'jet'
          ? 42
          : this.currentFootSpeedMps;
    this.sound.updateDesertWind(realDt, windSpeedMps, this.traversal === 'vehicle' && !this.thirdPerson);

    // Periodic tactical radio chatter near Army Checkpoints or during active combat/chase
    this.radioChatterTimer -= realDt;
    if (this.radioChatterTimer <= 0) {
      const distWestCp = Math.hypot(
        this.playerX - WORLD_LIFE_LANDMARKS.checkpointWest.x,
        this.playerZ - WORLD_LIFE_LANDMARKS.checkpointWest.z,
      );
      const distEastCp = Math.hypot(
        this.playerX - WORLD_LIFE_LANDMARKS.checkpointEast.x,
        this.playerZ - WORLD_LIFE_LANDMARKS.checkpointEast.z,
      );
      const nearCp = distWestCp < 95 || distEastCp < 95;
      if (nearCp || this.wantedLevel > 0) {
        const lines = nearCp
          ? [
              'القيادة إلى الارتكاز: الطريق الرئيسي مفتوح والتفتيش مستمر.',
              'الارتكاز الشرقي: انتبه للحركة القادمة من مدخل القضارف.',
              'متابعة ميدانية: الدوريات جاهزة على خط القضارف السريع.',
            ]
          : [
              'نداء عمليات: رصد اشتباك في القطاع، خُذ ساتراً وأبلغ!',
              'الدعم التكتيكي: تم تحديد موقع العدو، حافظ على التشكيل.',
            ];
        const msg = lines[Math.floor(Math.random() * lines.length)];
        this.squadSubtitleAr = msg;
        this.squadSubtitleTimer = 4.4;
        this.sound.playTacticalRadioChatter(msg);
        this.radioChatterTimer = 26 + Math.random() * 12;
      } else {
        this.radioChatterTimer = 8;
      }
    }
    this.worldLife?.update(
      simDt,
      this.elapsed,
      this.playerX,
      this.playerY,
      this.playerZ,
      this.traversal === 'vehicle',
      this.wantedLevel,
      {
        onDamagePlayer: (dmg, sourceAr) => {
          this.health = Math.max(0, this.health - dmg);
          this.damageFlashTimer = 0.25;
          this.trauma = Math.min(1, this.trauma + 0.35);
          if (this.health <= 0) {
            this.health = 100;
            this.armor = 100;
            this.wantedLevel = 0;
            this.teleportTo(INITIAL_SPAWN.x, INITIAL_SPAWN.z, 'معسكر قواتك');
          } else {
            this.notify(`هجوم: ${sourceAr}`);
          }
        },
        onPlayAnimalSound: (kind, distM) => this.sound.playAnimalSound(kind, distM),
        onSpeak: (textAr, distM) => {
          if (distM < 28) {
            this.squadSubtitleAr = textAr;
            this.squadSubtitleTimer = 4.6;
            this.sound.speakArabic(textAr);
          }
        },
        onEnemyShot: (fx, fy, fz, tx, ty, tz) => {
          this._tmpVec3C.set(fx, fy, fz);
          this._tmpVec3D.set(tx, ty, tz);
          this.vfx?.spawnTracer(this._tmpVec3C, this._tmpVec3D, 0xf87171);
          this.sound.playRifle();
        },
        onVehicleCollision: (vx, vz, intensity) => {
          this.sound.playMetalCrash(intensity);
          this.trauma = Math.min(1, this.trauma + intensity * 0.4);
          this._tmpVec3B.set(vx - this.originX, 1.0, vz - this.originZ);
          this.destruction.spawnParticles(this._tmpVec3B, 8, 0xffd26a, 8, 0.4);
          if (this.activeVehicle) this.damageVehicle(this.activeVehicle, 6);
        },
      },
    );

    // Detailed Image 8 Weapon viewmodel animation, multi-stage reload & muzzle flash
    const wm = this.weaponModels.get(this.weaponId);
    if (wm) {
      wm.muzzleFlash.visible = this.muzzleTimer > 0;
      if (this.muzzleTimer > 0) wm.muzzleFlash.rotation.z += realDt * 40;
      const reloadProg = this.reloadTimer > 0 ? Math.max(0, Math.min(1, 1 - this.reloadTimer / Math.max(0.2, this.reloadTotal))) : 0;
      animateDetailedWeaponReload(wm, this.weaponId, reloadProg, this.recoilKick);
      const targetX = this.ads ? 0.0 : this.weaponId === 'rpg' ? 0.29 : 0.26;
      const targetY = this.ads ? -0.15 : -0.22 + Math.sin(this.headBobPhase) * 0.012;
      const targetZ = this.weaponId === 'rpg' ? -0.44 : -0.40;
      const targetRotY = this.ads ? 0.0 : this.weaponId === 'rpg' ? 0.14 : 0.09;
      this.weaponRig.position.x = THREE.MathUtils.damp(this.weaponRig.position.x, targetX, 16, realDt);
      this.weaponRig.position.y = THREE.MathUtils.damp(this.weaponRig.position.y, targetY, 16, realDt);
      this.weaponRig.position.z = THREE.MathUtils.damp(this.weaponRig.position.z, targetZ + this.recoilKick * 0.08, 18, realDt);
      this.weaponRig.rotation.y = THREE.MathUtils.damp(this.weaponRig.rotation.y, targetRotY, 16, realDt);
    }

    // Live Tactical Drone Belly-Gimbal Manual FPV Camera override!
    if (this.tabletOpen && this.droneCameraActive) {
      this.weaponRig.visible = false;
      this.camera.position.set(
        this.droneWorldX - this.originX,
        this.droneWorldY - 0.55,
        this.droneWorldZ - this.originZ,
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(this.droneGimbalPitch, this.droneYaw, 0);
      const targetZoomFov = 68 / this.droneZoom;
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetZoomFov, 14, realDt);
      if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }
      // Compute laser rangefinder distance to ground intersection along gimbal look ray
      this._tmpForward.set(0, 0, -1).applyEuler(this.camera.rotation).normalize();
      if (this._tmpForward.y < -0.02) {
        const gY = getGroundHeight(this.droneWorldX, this.droneWorldZ);
        const t = Math.max(2, Math.min(1800, (this.droneWorldY - 0.55 - gY) / -this._tmpForward.y));
        this.droneTargetDistM = Math.round(t);
      } else {
        this.droneTargetDistM = 1800;
      }
      // Position top oblique aerial overview camera slightly left/rear/above looking forward-down
      const sideX = Math.cos(this.droneYaw) * 14;
      const sideZ = -Math.sin(this.droneYaw) * 14;
      const backX = Math.sin(this.droneYaw) * 18;
      const backZ = Math.cos(this.droneYaw) * 18;
      this.droneObliqueCam.position.set(
        this.droneWorldX - this.originX + sideX + backX,
        this.droneWorldY + 11,
        this.droneWorldZ - this.originZ + sideZ + backZ,
      );
      this.droneObliqueCam.lookAt(
        this.droneWorldX - this.originX - Math.sin(this.droneYaw) * 42,
        Math.max(getGroundHeight(this.droneWorldX, this.droneWorldZ), this.droneWorldY - 14),
        this.droneWorldZ - this.originZ - Math.cos(this.droneYaw) * 42,
      );
      return;
    }

    // Dramatic Cinematic 5-Launcher MLRS Battery Salvo Camera override!
    if (this.mlrsSalvoCamTimer > 0) {
      this.mlrsSalvoCamTimer = Math.max(0, this.mlrsSalvoCamTimer - realDt);
      this.weaponRig.visible = false;
      this.camera.position.set(
        this.mlrsCamPos.x - this.originX,
        this.mlrsCamPos.y,
        this.mlrsCamPos.z - this.originZ,
      );
      this.camera.lookAt(
        this.mlrsCamLook.x - this.originX,
        this.mlrsCamLook.y,
        this.mlrsCamLook.z - this.originZ,
      );
      return;
    }

    // Dynamic FOV (sprint +6, ADS -22, jet afterburner +18)
    let targetFov = 68;
    if (this.traversal === 'jet' && this.activeVehicle) {
      targetFov = 68 + this.activeVehicle.throttle * 18;
    } else if (this.ads) {
      targetFov = 46;
    } else if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) {
      targetFov = 74;
    }
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 9, realDt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private updateFootMovement(dt: number): void {
    let moveFwd = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) + this.touchMove.y;
    let moveRight = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) + this.touchMove.x;
    const len = Math.hypot(moveFwd, moveRight);
    if (len > 1) {
      moveFwd /= len;
      moveRight /= len;
    }

    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !this.crouching && !this.ads;
    const speed = this.crouching ? 4.2 : sprinting ? 12.2 : 7.4;

    this._tmpForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this._tmpRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const nextX = this.playerX + (this._tmpForward.x * moveFwd + this._tmpRight.x * moveRight) * speed * dt;
    const nextZ = this.playerZ + (this._tmpForward.z * moveFwd + this._tmpRight.z * moveRight) * speed * dt;
    let blockedByDoor = false;
    for (const d of this.doors) {
      if (d.kind !== 'hinged' || d.isOpen || d.openProgress > 0.35 || d.blockMinX === undefined) continue;
      if (
        nextX >= d.blockMinX - 0.35 &&
        nextX <= (d.blockMaxX ?? 0) + 0.35 &&
        nextZ >= (d.blockMinZ ?? 0) - 0.35 &&
        nextZ <= (d.blockMaxZ ?? 0) + 0.35 &&
        this.playerY >= (d.blockMinY ?? -1) &&
        this.playerY <= (d.blockMaxY ?? 4)
      ) {
        blockedByDoor = true;
        break;
      }
    }
    if (!blockedByDoor) {
      // Swept AABB push-out collision against ALL city buildings, rocks, walls, checkpoints & props!
      const resolved = resolvePlayerAabbCollisions(nextX, nextZ, 0.46, this.vehicleColliders, this.playerY);
      // Solid parked-vehicle OBB collision so the player stands beside cars instead of clipping inside!
      this.rebuildFootVehicleObstacles(null);
      const vRes = resolveFootVehicleCollisions(resolved.x, resolved.z, 0.5, this._footVehiclesBuf, this._footVehicleOut);
      this.playerX = vRes.x;
      this.playerZ = vRes.z;
    }
    const clamped = clampToWorld(this.playerX, this.playerZ, 40);
    this.playerX = clamped.x;
    this.playerZ = clamped.z;

    const floorY = this.queryWalkableHeight(this.playerX, this.playerZ, this.playerY);
    if (!this.grounded || this.playerY > floorY + 0.08) {
      // Realistic Earth gravity (-9.81 m/s² upward, crisper 1.85× when falling)
      const grav = this.velY < 0 ? 18.15 : 9.81;
      this.velY -= grav * dt;
      this.playerY += this.velY * dt;
      if (this.playerY <= floorY) {
        this.playerY = floorY;
        this.velY = 0;
        this.grounded = true;
      }
    } else {
      this.playerY = THREE.MathUtils.damp(this.playerY, floorY, 26, dt);
      this.grounded = true;
    }

    if (len > 0.1 && this.grounded) {
      this.headBobPhase += dt * (sprinting ? 13 : 9);
      this.stepAccum += speed * dt;
      if (this.stepAccum >= 2.6) {
        this.stepAccum = 0;
        const surf = this.playerY > 0.2 ? 'concrete' : Math.abs(this.playerX) > 4200 ? 'concrete' : 'sand';
        this.sound.playFootstep(surf);
      }
    }

    const eyeH = this.prone ? 0.56 : this.crouching ? 1.12 : 1.72;
    const lx = this.playerX - this.originX;
    const lz = this.playerZ - this.originZ;
    const shake = this.trauma * this.trauma;
    const sx = (Math.random() - 0.5) * shake * 0.35;
    const sy = (Math.random() - 0.5) * shake * 0.35;

    this.currentFootSpeedMps = len > 0.1 ? speed * Math.min(1, len) : 0;
    this.weaponRig.visible = !this.thirdPerson;
    this.thirdPersonAvatar.visible = this.thirdPerson;
    this.thirdPersonAvatar.position.set(lx, this.playerY, lz);
    this.thirdPersonAvatar.rotation.y = this.yaw;
    if (this.thirdPerson && this.soldierRig) {
      animateSoldierRig(this.soldierRig, {
        speedMps: this.currentFootSpeedMps,
        maxRunSpeed: 12.2,
        crouching: this.crouching,
        grounded: this.grounded,
        ads: this.ads,
        weaponId: this.weaponId,
        pitchRad: this.pitch,
        recoil01: this.recoilKick,
        elapsedSec: this.elapsed,
        firstPersonHideHead: false,
        sprinting,
      });
    }

    if (this.thirdPerson) {
      const dist = 4.8;
      const camX = lx + Math.sin(this.yaw) * dist + sx;
      const camZ = lz + Math.cos(this.yaw) * dist;
      const camMinY = getGroundHeight(camX + this.originX, camZ + this.originZ) + 1.0;
      const camY = Math.max(camMinY, this.playerY + eyeH + 1.2 + Math.sin(-this.pitch) * 1.4 + sy);
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(lx, this.playerY + 1.4, lz);
    } else {
      this.camera.position.set(lx + sx, this.playerY + eyeH + Math.sin(this.headBobPhase) * 0.04 + sy, lz);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch + shake * 0.04;
      this.camera.rotation.z = sx * 0.08;
    }
  }

  private updateJetFlight(dt: number): void {
    const jet = this.activeVehicle;
    if (!jet) return;
    const variant: JetModelVariant = jet.jetProfile ?? 'f15e';

    const kbThrottle =
      (this.keys.has('Space') ? 1 : 0) -
      (this.keys.has('ControlLeft') || this.keys.has('ShiftLeft') ? 1 : 0);
    const throttleDelta = kbThrottle !== 0 ? kbThrottle : this.jetTouchThrottleDelta;
    const turnInput =
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      this.touchMove.x;
    const pitchInput =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
      this.touchMove.y;

    const groundY = sampleDriveSurfaceHeight(jet.worldX, jet.worldZ).y;
    const altAboveGround = Math.max(0, jet.worldY - groundY);

    const aero = stepJetAero({
      variant,
      throttle: jet.throttle,
      speed: jet.speed,
      yaw: jet.yaw,
      pitch: jet.pitch,
      roll: jet.roll,
      altitudeAboveGround: altAboveGround,
      turnInput,
      pitchInput,
      throttleDelta,
      gearDown: jet.jetGearDown ?? true,
      gearProgress: jet.jetGearProgress ?? 1,
      dt,
    });

    jet.throttle = aero.throttle;
    jet.speed = aero.speed;
    jet.yaw = aero.yaw;
    jet.pitch = aero.pitch;
    jet.roll = aero.roll;
    jet.jetGearProgress = aero.gearProgress;
    jet.jetAirborne = aero.airborne;

    this._tmpEuler.set(jet.pitch, jet.yaw, jet.roll, 'YXZ');
    this._tmpForward.set(0, 0, -1).applyEuler(this._tmpEuler);
    jet.worldX += this._tmpForward.x * jet.speed * dt;
    jet.worldY += this._tmpForward.y * jet.speed * dt;
    jet.worldZ += this._tmpForward.z * jet.speed * dt;

    const nextGroundY = sampleDriveSurfaceHeight(jet.worldX, jet.worldZ).y;
    if (jet.worldY < nextGroundY) {
      jet.worldY = nextGroundY;
      jet.pitch = Math.max(0, jet.pitch);
    }
    jet.worldY = Math.min(820, jet.worldY);
    const c = clampToWorld(jet.worldX, jet.worldZ, 120);
    jet.worldX = c.x;
    jet.worldZ = c.z;

    jet.mesh.position.set(jet.worldX, jet.worldY, jet.worldZ);
    jet.mesh.rotation.copy(this._tmpEuler);

    // Animate articulated retractable landing gear smoothly into fuselage bays
    if (jet.jetRig) {
      jet.jetRig.setGearProgress(aero.gearProgress);
      const abVisible = jet.throttle > 0.28;
      for (const flame of jet.jetRig.afterburners) {
        flame.visible = abVisible;
        flame.scale.set(0.92 + jet.throttle * 0.25, 0.92 + jet.throttle * 0.25, 0.65 + jet.throttle * 1.45);
      }
    } else if (jet.afterburner) {
      jet.afterburner.visible = jet.throttle > 0.3;
      jet.afterburner.scale.set(1, 0.6 + jet.throttle * 1.4, 1);
    }

    this.playerX = jet.worldX;
    this.playerY = jet.worldY;
    this.playerZ = jet.worldZ;
    this.yaw = jet.yaw;
    this.sound.updateJetEngine(true, jet.throttle, variant);

    const lx = jet.worldX - this.originX;
    const lz = jet.worldZ - this.originZ;
    if (!this.thirdPerson && jet.jetRig) {
      // Native cockpit interior camera preserving GLB cock.bmp, hud.bmp, mirror.bmp, GLASS!
      this._tmpVec3.copy(jet.jetRig.cockpitEyeOffset).applyEuler(this._tmpEuler);
      this.camera.position.set(lx + this._tmpVec3.x, jet.worldY + this._tmpVec3.y, lz + this._tmpVec3.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.copy(this._tmpEuler);
    } else {
      // Heroic AAA banked chase camera behind fighter jet
      const dist = variant === 'f2a' ? 21 : 25;
      this._tmpVec3.set(lx, jet.worldY + 5.8, lz).addScaledVector(
        this._tmpVec3B.set(Math.sin(jet.yaw), 0.14, Math.cos(jet.yaw)),
        dist,
      );
      this.camera.position.lerp(this._tmpVec3, 1 - Math.exp(-8 * dt));
      this.camera.lookAt(lx - Math.sin(jet.yaw) * 16, jet.worldY + 2.0, lz - Math.cos(jet.yaw) * 16);
    }
  }

  private updateGroundVehicle(dt: number): void {
    const v = this.activeVehicle;
    if (!v || v.kind === 'jet') return;
    if (!v.physics) {
      v.physics = createVehiclePhysicsState(v.worldX, v.worldZ, v.yaw);
    }
    const p = v.physics;
    const isTank = v.kind === 'tank';
    const kGas = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const kBrake = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const kLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const kRight = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const kHand = this.keys.has('Space');
    const kCrabLeft = isTank && this.keys.has('KeyQ');
    const kCrabRight = isTank && this.keys.has('KeyE');

    let throttle = kGas || this.vehicleTouchGas ? 1 : 0;
    let brake = kBrake || this.vehicleTouchBrake ? 1 : 0;
    // Physics yaw convention: +1 turns LEFT (increases yaw), -1 turns RIGHT.
    // VehicleHud drag convention: +1 is clockwise RIGHT, so negate touch steer.
    const keySteer = (kLeft ? 1 : 0) - (kRight ? 1 : 0);
    let steerInput = keySteer !== 0 ? keySteer : -this.vehicleTouchSteer;
    let strafeInput = 0;
    if (isTank) {
      if (this.tankTouchFwd > 0.05) throttle = this.tankTouchFwd;
      else if (this.tankTouchFwd < -0.05) brake = -this.tankTouchFwd;
      if (Math.abs(this.tankTouchTurn) > 0.05) steerInput = this.tankTouchTurn;
      const keyStrafe = (kCrabLeft ? 1 : 0) - (kCrabRight ? 1 : 0);
      strafeInput = keyStrafe !== 0 ? keyStrafe : this.tankTouchStrafe;
      this.tankCooldown = Math.max(0, this.tankCooldown - dt);
      this.tankRecoil = THREE.MathUtils.damp(this.tankRecoil, 0, 7.5, dt);
    }
    // Mounted Heavy Machine Gun cooldown, recoil recovery & hold-to-fire (button or F key)
    this.vehicleWeaponCooldown = Math.max(0, this.vehicleWeaponCooldown - dt);
    this.vehicleWeaponRecoil = THREE.MathUtils.damp(this.vehicleWeaponRecoil, 0, 14, dt);
    if (!isTank && (this.vehicleWeaponFiring || this.keys.has('KeyF')) && v.rig?.turretPivot) {
      this.fireVehicleWeapon();
    }
    const handbrake = !isTank && (kHand || this.vehicleTouchHandbrake);

    // Authoritative surface query beneath vehicle & all 4 wheel contact points
    const centerSample = sampleDriveSurfaceHeight(p.x, p.z);
    const onAsphalt = centerSample.surface === 'asphalt' || centerSample.surface === 'concrete';
    this.lastVehicleOnAsphalt = onAsphalt;

    const prevGear = p.autoGear;
    stepVehiclePhysics(
      p,
      v.kind,
      {
        gas: throttle,
        brake,
        steerInput,
        handbrake,
        boost: this.vehicleBoost && !isTank,
        onAsphalt,
        elapsedTime: this.elapsed,
        strafeInput,
      },
      dt,
      this.vehicleColliders,
    );

    if (p.autoGear !== prevGear) this.sound.playGearShiftClunk();
    if (p.shatteredPropIds && p.shatteredPropIds.length > 0) {
      for (const pid of p.shatteredPropIds) {
        const prop = this.destruction.props.find((it) => it.id === pid);
        if (prop && !prop.broken) {
          prop.broken = true;
          prop.mesh.visible = false;
          if (prop.contactShadow) prop.contactShadow.visible = false;
          this._tmpVec3B.set(prop.worldPos.x - this.originX, prop.worldPos.y, prop.worldPos.z - this.originZ);
          this.destruction.spawnDebrisBurst(this._tmpVec3B, 10, 8, true);
        }
      }
    }
    // Solid dynamic Vehicle-to-Vehicle collision resolution (zero per-frame array allocation!)
    this._otherVehiclesBuf.length = 0;
    for (let i = 0; i < this.vehicles.length; i++) {
      const ov = this.vehicles[i];
      if (ov === v || ov.destroyed || ov.kind === 'jet') continue;
      this._otherVehiclesBuf.push({ x: ov.worldX, z: ov.worldZ, kind: ov.kind });
    }
    const vehImpact = resolveVehicleToVehicleCollisions(p, v.kind, this._otherVehiclesBuf);
    if (vehImpact > 0) {
      p.lastImpactSpeed = Math.max(p.lastImpactSpeed, vehImpact);
    }

    if (p.lastImpactSpeed > 1.5) {
      const impactIntensity = Math.min(1, p.lastImpactSpeed / 14);
      this.sound.playMetalCrash(impactIntensity);
      this.trauma = Math.min(1, this.trauma + impactIntensity * 0.45);
      this._tmpVec3B.set(p.hitPosX - this.originX, v.worldY + 0.85, p.hitPosZ - this.originZ);
      this.destruction.spawnParticles(this._tmpVec3B, 10, 0xffd26a, 8.5, 0.45);
      if (p.lastImpactSpeed > 9) this.damageVehicle(v, (p.lastImpactSpeed - 8) * 1.6);
    }

    const c = clampToWorld(p.x, p.z, 50);
    p.x = c.x;
    p.z = c.z;
    v.worldX = p.x;
    v.worldZ = p.z;
    v.yaw = p.yaw;
    v.speed = p.vForward;

    // Exact 4-wheel plane sampling (zero floating, real dune pitch/roll, exact sink offset)
    const wp = v.rig?.wheelPositions ?? {
      fl: { lx: -1.16, lz: -1.58 },
      fr: { lx: 1.16, lz: -1.58 },
      rl: { lx: -1.16, lz: 1.58 },
      rr: { lx: 1.16, lz: 1.58 },
    };
    const pose = sampleFourWheelPose(v.worldX, v.worldZ, v.yaw, wp.fl, wp.fr, wp.rl, wp.rr);
    // Visible soft-sand wheel sink when slowing/getting stuck off-road; lifts back out smoothly on 4WD/acceleration
    const softSandSink = !onAsphalt
      ? p.isStuck
        ? -0.11
        : p.stuckTimer > 0.2
          ? -0.065 * Math.min(1, p.stuckTimer / 1.15)
          : 0
      : 0;
    v.worldY = pose.chassisY + softSandSink;
    v.mesh.position.set(v.worldX, v.worldY, v.worldZ);
    v.mesh.rotation.y = v.yaw;

    // Animate multi-part VehicleRig suspension, steering pivots, spinning wheels, bike lean, scrolling tank tracks & lights
    if (v.rig) {
      const isBike = v.kind === 'bike';
      // Positive yaw turns LEFT in Three.js (+rotZ leans LEFT into the turn!)
      const bikeLean = isBike ? p.steerAngle * Math.min(1, Math.abs(p.vForward) / 14) * 0.44 : 0;
      v.rig.bodyGroup.rotation.x = p.pitch + pose.pitch;
      v.rig.bodyGroup.rotation.z = isBike ? bikeLean : -(p.roll + pose.roll);
      v.rig.bodyGroup.position.y = p.bumpOffset;
      v.rig.frontLeftPivot.rotation.y = p.steerAngle * (isBike ? 1.25 : 1);
      if (!isBike) {
        v.rig.frontRightPivot.rotation.y = p.steerAngle;
      }
      for (const w of v.rig.wheels) {
        w.rotation.x = -p.wheelSpin;
      }
      // Rotate the REAL original steering wheel extracted from GLB models (zero fake steering wheels!)
      if (v.rig.steeringWheelPivot) {
        const swRot = -p.steerAngle * (v.rig.nativeSteerMultiplier ?? 2.8);
        if (v.rig.steeringWheelAxis === 'y') v.rig.steeringWheelPivot.rotation.y = swRot;
        else v.rig.steeringWheelPivot.rotation.z = swRot;
      }
      // Independent counter-rotating scrolling cleat tracks on tanks!
      if (isTank && (v.rig.trackLeftTex || v.rig.trackRightTex)) {
        if (v.rig.trackLeftTex) v.rig.trackLeftTex.offset.y -= p.leftTrackSpeed * dt * 0.42;
        if (v.rig.trackRightTex) v.rig.trackRightTex.offset.y -= p.rightTrackSpeed * dt * 0.42;
      } else if (v.rig.trackTextures && v.rig.trackTextures.length > 0) {
        for (const tt of v.rig.trackTextures) {
          tt.offset.y -= p.vForward * dt * 0.42;
        }
      }
      // Independent 360° tank turret + elevating/recoiling 120mm cannon (or subtle MRAP turret ring stabilization)
      if (isTank && v.rig.turretPivot) {
        v.rig.turretPivot.rotation.y = THREE.MathUtils.damp(v.rig.turretPivot.rotation.y, this.tankTurretYaw, 10, dt);
        if (v.rig.cannonPivot) {
          v.rig.cannonPivot.rotation.x = THREE.MathUtils.damp(v.rig.cannonPivot.rotation.x, this.tankCannonPitch, 10, dt);
          const cannonBaseZ = (v.rig.cannonPivot.userData.baseZ as number | undefined) ?? -2.0;
          v.rig.cannonPivot.position.z = cannonBaseZ + this.tankRecoil * 0.48;
        }
      } else if (v.rig.turretPivot) {
        v.rig.turretPivot.rotation.y = THREE.MathUtils.damp(v.rig.turretPivot.rotation.y, -p.steerAngle * 0.22, 6, dt);
        v.rig.turretPivot.position.z = v.rig.turretPivot.userData.baseZ ?? v.rig.turretPivot.position.z;
        if (v.rig.turretPivot.userData.baseZ === undefined) {
          v.rig.turretPivot.userData.baseZ = v.rig.turretPivot.position.z;
        }
        v.rig.turretPivot.position.z = v.rig.turretPivot.userData.baseZ + this.vehicleWeaponRecoil * 0.09;
      }
      // Drive GLB skeletal MRAP bones (steering, spinning wheels, roof M2 turret, interior lighting!)
      const syncMrap = v.rig.bodyGroup.userData.syncMrapBones as
        | ((steer: number, spin: number, turretY: number, cannonX: number, engineOn: boolean) => void)
        | undefined;
      if (syncMrap) {
        syncMrap(p.steerAngle, p.wheelSpin, -p.steerAngle * 0.2, 0, Boolean(p.engineRunning));
      }
      const braking = brake > 0.05 || handbrake;
      for (const bm of v.rig.brakeLightMats) {
        bm.emissiveIntensity = braking ? 3.5 : 1.05;
      }
      for (const rm of v.rig.reverseLightMats) {
        rm.emissiveIntensity = p.gearMode === 'R' ? 2.95 : 0.0;
      }
    }

    // Persistent, gradually fading desert tire/caterpillar tracks (~50s for tanks) + asphalt skid/pivot marks + rear dust plumes
    const cosY = Math.cos(v.yaw);
    const sinY = Math.sin(v.yaw);
    const rlWorldX = v.worldX + wp.rl.lx * cosY + wp.rl.lz * sinY;
    const rlWorldZ = v.worldZ - wp.rl.lx * sinY + wp.rl.lz * cosY;
    const rrWorldX = v.worldX + wp.rr.lx * cosY + wp.rr.lz * sinY;
    const rrWorldZ = v.worldZ - wp.rr.lx * sinY + wp.rr.lz * cosY;
    const rlSamp = pose.wheelSamples[2];
    const rrSamp = pose.wheelSamples[3];
    this.tireTracks?.updateVehicleTracks({
      id: v.id,
      isTracked: Boolean(v.rig?.isTracked),
      trackWidth: v.rig?.trackWidth ?? (isTank ? 0.68 : 0.46),
      leftWorldX: rlWorldX,
      leftWorldY: rlSamp.y,
      leftWorldZ: rlWorldZ,
      leftNormalX: rlSamp.nx,
      leftNormalY: rlSamp.ny,
      leftNormalZ: rlSamp.nz,
      leftSurface: rlSamp.surface,
      rightWorldX: rrWorldX,
      rightWorldY: rrSamp.y,
      rightWorldZ: rrWorldZ,
      rightNormalX: rrSamp.nx,
      rightNormalY: rrSamp.ny,
      rightNormalZ: rrSamp.nz,
      rightSurface: rrSamp.surface,
      yaw: p.yaw,
      angularVel: p.angularVel,
      speedMps: Math.hypot(p.vx, p.vz),
      throttle,
      braking: brake > 0.05,
      handbrake,
      slipIntensity: p.slipIntensity,
      nowSec: this.elapsed,
      dt,
    });

    // Drive 10-panel MRAP interior cockpit gauges (speedometer/RPM/fuel/temp needles, live Arabic odometer, steering wheel, levers & wipers)
    if (v.rig?.cockpit) {
      const speedMpsAbs = Math.abs(p.vForward);
      const speedKmh = speedMpsAbs * 3.6;
      const distKm = (speedMpsAbs * dt) / 1000;
      v.rig.cockpit.updateCockpit(
        speedKmh,
        p.rpm,
        p.gearMode,
        p.autoGear,
        p.driveMode,
        p.steerAngle,
        this.elapsed,
        distKm,
      );
    }

    // RPM-linked distinct engine synthesis per vehicle (Varta heavy turbo-diesel, ZaAZ vintage Soviet, Land Cruiser V8, tank, truck, pickup, bike)
    const fallbackProfile =
      v.kind === 'bike'
        ? 'bike'
        : v.kind === 'tank'
          ? 'tank'
          : v.kind === 'truck'
            ? 'truck'
            : v.kind === 'pickup'
              ? 'pickup'
              : 'varta';
    this.sound.updateVehicleAudio(
      Boolean(p.engineRunning),
      p.rpm,
      p.engineRunning ? throttle : 0,
      p.slipIntensity,
      Math.hypot(p.vx, p.vz),
      !onAsphalt,
      v.kind === 'vehicle' || v.kind === 'truck' || v.kind === 'tank',
      brake > 0.1 || handbrake,
      v.kind === 'bike',
      v.rig?.soundProfile ?? fallbackProfile,
      p.gearMode === 'N',
      p.autoGear,
    );

    this.playerX = v.worldX;
    this.playerY = v.worldY;
    this.playerZ = v.worldZ;
    this.yaw = v.yaw;

    const safeWorldX = Number.isFinite(v.worldX) ? v.worldX : this.playerX;
    const safeWorldY = Number.isFinite(v.worldY) ? v.worldY : 0.2;
    const safeWorldZ = Number.isFinite(v.worldZ) ? v.worldZ : this.playerZ;
    const safeYaw = Number.isFinite(v.yaw) ? v.yaw : this.yaw;
    v.worldX = safeWorldX;
    v.worldY = safeWorldY;
    v.worldZ = safeWorldZ;
    v.yaw = safeYaw;
    const lx = safeWorldX - this.originX;
    const lz = safeWorldZ - this.originZ;
    const shake = this.trauma * this.trauma;
    const absSpeedMps = Number.isFinite(p.vForward) ? Math.abs(p.vForward) : 0;
    // Kicking tire dust plume on desert sand (from moderate speed > 5.5 m/s), asphalt high speed (> 9.5 m/s), OR spinning wheels while stuck in sand!
    const dustSpeedGate = onAsphalt ? 9.5 : 5.5;
    const dustChance = onAsphalt ? 0.22 : this.quality === 'mobile' ? 0.45 : 0.72;
    if ((absSpeedMps > dustSpeedGate && Math.random() < dustChance) || (p.isStuck && throttle > 0.15 && Math.random() < 0.78)) {
      const dustAmt = this.quality === 'mobile' ? (p.isStuck ? 2 : 1) : (p.isStuck ? 3 : 2);
      const dustColor = onAsphalt ? 0xc2b29b : 0xd2b48c;
      const dustSpeed = p.isStuck ? 4.8 : Math.min(4.6, 2.2 + absSpeedMps * 0.14);
      const dustLife = p.isStuck ? 0.78 : 0.56;
      this._tmpVec3B.set(rlWorldX - this.originX, safeWorldY + 0.25, rlWorldZ - this.originZ);
      this.destruction.spawnParticles(this._tmpVec3B, dustAmt, dustColor, dustSpeed, dustLife);
      this._tmpVec3B.set(rrWorldX - this.originX, safeWorldY + 0.25, rrWorldZ - this.originZ);
      this.destruction.spawnParticles(this._tmpVec3B, dustAmt, dustColor, dustSpeed, dustLife);
    }

    // Realistic Exhaust Smoke trailing behind tailpipe (STRICTLY DISABLED on modern GXR / Land Cruiser VXR!)
    const prof = v.rig?.soundProfile;
    if (prof !== 'landcruiser' && v.kind !== 'bike') {
      const exRate = (this.quality === 'mobile' ? 4.5 : 8.5) * (0.35 + throttle * 1.45 + p.rpm * 0.65);
      this.exhaustAccum += exRate * dt;
      if (this.exhaustAccum >= 1) {
        this.exhaustAccum = Math.min(2, this.exhaustAccum - 1);
        const tailBack = v.kind === 'truck' ? 4.05 : v.kind === 'tank' ? 3.55 : prof === 'zaaz' ? 1.85 : 2.55;
        const tailSide = v.kind === 'truck' ? -1.05 : -0.74;
        const tailY = v.kind === 'truck' ? 0.92 : v.kind === 'tank' ? 1.08 : 0.48;
        const cosE = Math.cos(safeYaw);
        const sinE = Math.sin(safeYaw);
        const exX = lx + tailSide * cosE + tailBack * sinE;
        const exZ = lz - tailSide * sinE + tailBack * cosE;
        this._tmpVec3B.set(exX, safeWorldY + tailY, exZ);
        const smokeColor = p.rpm > 0.78 || prof === 'varta' || v.kind === 'truck' ? 0x525252 : 0x9ca3af;
        this.destruction.spawnParticles(this._tmpVec3B, 1, smokeColor, 1.4 + throttle * 1.6, 0.72 + throttle * 0.35);
      }
    }

    // Progressive Dynamic FOV (68° -> 90° at 130+ km/h) + subtle high-speed engine/road vibration!
    const roadVib = Math.min(0.08, absSpeedMps * (onAsphalt ? 0.0014 : 0.0028));
    const sx = (Math.random() - 0.5) * (shake * 0.28 + roadVib);
    const sy = (Math.random() - 0.5) * (shake * 0.28 + roadVib);
    const targetFov = 68 + Math.min(22, absSpeedMps * 0.56);
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
      this.camera.updateProjectionMatrix();
    }

    this.weaponRig.visible = false;
    if (this.thirdPerson) {
      this.cockpit?.setVisible(false);
      v.mesh.visible = true;
      const isCompact = v.rig?.soundProfile === 'zaaz';
      const dist = v.kind === 'truck' ? 14.5 : v.kind === 'tank' ? 12.8 : v.kind === 'bike' ? 5.6 : isCompact ? 7.4 : 10.6;
      const height = v.kind === 'truck' ? 5.8 : v.kind === 'bike' ? 2.4 : isCompact ? 3.1 : 4.6;
      this._tmpVec3.set(lx + Math.sin(safeYaw) * dist + sx, safeWorldY + height + sy, lz + Math.cos(safeYaw) * dist);
      if (!Number.isFinite(this.camera.position.x) || !Number.isFinite(this.camera.position.y) || !Number.isFinite(this.camera.position.z)) {
        this.camera.position.copy(this._tmpVec3);
      } else {
        this.camera.position.lerp(this._tmpVec3, 1 - Math.exp(-9 * dt));
      }
      this.camera.lookAt(lx - Math.sin(safeYaw) * 4.5, safeWorldY + (v.kind === 'bike' ? 1.25 : 1.85), lz - Math.cos(safeYaw) * 4.5);
    } else if (v.rig?.hasNativeInterior && v.rig.driverEyeLocal) {
      // Pure ORIGINAL 3D GLB interior camera with FULL 360° head rotation (left/right/up/down/behind!)
      this.cockpit?.setVisible(false);
      v.mesh.visible = true;
      const eye = v.rig.driverEyeLocal;
      const cosY = Math.cos(safeYaw);
      const sinY = Math.sin(safeYaw);
      const camX = lx + eye.x * cosY + eye.z * sinY + sx * 0.14;
      const camZ = lz - eye.x * sinY + eye.z * cosY;
      const camY = safeWorldY + eye.y + (Number.isFinite(p.bumpOffset) ? p.bumpOffset : 0) + sy * 0.14;
      this.camera.position.set(camX, camY, camZ);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = safeYaw + this.interiorYawOffset;
      this.camera.rotation.x = this.interiorPitchOffset - 0.04;
      this.camera.rotation.z = 0;
    } else {
      // First-Person Armored 3D Cockpit View with FULL 360° cabin inspection!
      const eyeForward = v.kind === 'truck' ? 1.85 : v.kind === 'bike' ? 0.15 : 0.45;
      const eyeHeight = v.kind === 'truck' ? 2.5 : v.kind === 'tank' ? 2.55 : v.kind === 'bike' ? 1.58 : 1.95;
      const camX = lx - Math.sin(safeYaw) * eyeForward + sx * 0.2;
      const camY = safeWorldY + eyeHeight + (Number.isFinite(p.bumpOffset) ? p.bumpOffset : 0) + sy * 0.2;
      const camZ = lz - Math.cos(safeYaw) * eyeForward;
      this.camera.position.set(camX, camY, camZ);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = safeYaw + this.interiorYawOffset;
      this.camera.rotation.x = this.interiorPitchOffset - (v.kind === 'bike' ? 0.06 : 0.03);
      this.camera.rotation.z = 0;
      if (this.cockpit && v.kind !== 'tank' && v.kind !== 'bike') {
        const portrait = this.camera.aspect < 0.9;
        const cScale = portrait ? 0.56 : 0.86;
        const cosC = Math.cos(safeYaw);
        const sinC = Math.sin(safeYaw);
        // Anchor cockpit solidly to vehicle pose so turning head inspects doors, mirrors, roof & rear cabin!
        const offX = portrait ? -0.16 : -0.30;
        const offZ = portrait ? -0.60 : -0.34;
        this.cockpit.root.position.set(
          camX + offX * cosC + offZ * sinC,
          camY + 0.04,
          camZ - offX * sinC + offZ * cosC,
        );
        this.cockpit.root.rotation.order = 'YXZ';
        this.cockpit.root.rotation.y = safeYaw;
        this.cockpit.root.rotation.x = 0;
        this.cockpit.root.rotation.z = 0;
        this.cockpit.root.scale.setScalar(cScale);
        this.cockpit.setVisible(true);
        this.cockpit.updateInstruments({
          speedKmh: absSpeedMps * 3.6,
          rpm01: p.rpm,
          steerAngle01: p.steerAngle / 0.62,
          gearMode: p.gearMode,
          autoGear: p.autoGear,
          driveMode: p.driveMode,
          handbrake: this.vehicleTouchHandbrake,
          lightsOn: true,
          radioPlaying: this.radioPlaying,
          playerX: v.worldX,
          playerZ: v.worldZ,
          playerYaw: v.yaw,
          routePoints: this.routePoints,
          elapsed: this.elapsed,
        });
      }
    }
  }

  private updateParachute(dt: number): void {
    const moveFwd = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) + this.touchMove.y;
    this.playerX -= Math.sin(this.yaw) * (8 + moveFwd * 9) * dt;
    this.playerZ -= Math.cos(this.yaw) * (8 + moveFwd * 9) * dt;
    this.playerY -= 6.5 * dt;
    const floor = this.queryWalkableHeight(this.playerX, this.playerZ, this.playerY);
    if (this.playerY <= floor) {
      this.playerY = floor;
      this.traversal = 'foot';
      this.grounded = true;
    }
    const lx = this.playerX - this.originX;
    const lz = this.playerZ - this.originZ;
    this.camera.position.set(lx, this.playerY + 1.8, lz);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  private updateMissiles(dt: number): void {
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.life -= dt;
      if (m.gravity) m.vel.y -= m.gravity * dt;
      m.worldPos.addScaledVector(m.vel, dt);
      m.mesh.position.copy(m.worldPos);
      if (m.isMlrsRocket) {
        // Align rocket nose cleanly along velocity tangent & emit thick white-gray arching smoke + fiery orange sparks!
        m.mesh.lookAt(m.worldPos.x + m.vel.x, m.worldPos.y + m.vel.y, m.worldPos.z + m.vel.z);
        this._tmpVec3B.set(m.worldPos.x - this.originX, m.worldPos.y, m.worldPos.z - this.originZ);
        this.destruction.spawnParticles(this._tmpVec3B, 5, 0xeae5dc, 3.8, 1.85);
        this.destruction.spawnParticles(this._tmpVec3B, 3, 0xff8c1a, 5.2, 0.28);
      } else {
        this._tmpVec3B.set(m.worldPos.x - this.originX, m.worldPos.y, m.worldPos.z - this.originZ);
        this.destruction.spawnParticles(this._tmpVec3B, 1, 0xd8c3a5, 1.5, 0.4);
      }

      const gY = getGroundHeight(m.worldPos.x, m.worldPos.z);
      let hit = m.worldPos.y <= gY + 0.3 || m.life <= 0;

      if (!hit) {
        for (const bay of this.destruction.wallBays) {
          if (bay.intactCount > 0 && bay.center.distanceToSquared(m.worldPos) < 12.25) {
            hit = true;
            break;
          }
        }
      }
      if (!hit && !m.fromEnemy) {
        for (const v of this.vehicles) {
          if (v.faction !== 'enemy' || v.destroyed) continue;
          const r = v.kind === 'jet' ? 8.0 : v.kind === 'tank' ? 5.2 : 4.0;
          if (Math.hypot(m.worldPos.x - v.worldX, m.worldPos.z - v.worldZ) < r && Math.abs(m.worldPos.y - v.worldY) < 6.0) {
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        this.detonateAt(
          m.worldPos,
          m.blastDamage ?? (m.isArtillery ? ARTILLERY_WALL_DAMAGE : WEAPONS.rpg.wallDamage),
          m.blastRadius ?? (m.isArtillery ? ARTILLERY_BLAST_RADIUS : WEAPONS.rpg.blastRadius),
        );
        this.worldGroup.remove(m.mesh);
        this.missiles.splice(i, 1);
      }
    }
  }

  private collectVolumetricsAndSearchlights(): void {
    this.volumetricShaders.length = 0;
    this.searchlightPivots.length = 0;
    let pivotIdx = 0;
    this.worldGroup.traverse((obj) => {
      if (obj.userData?.volumetricCone && obj instanceof THREE.Mesh && obj.material instanceof THREE.ShaderMaterial) {
        const kind: VolumetricKind = (obj.userData.volumetricKind as VolumetricKind) ?? 'lamp';
        this.volumetricShaders.push({ mat: obj.material, kind });
      }
      if (obj.userData?.searchlightPivot && obj instanceof THREE.Group) {
        this.searchlightPivots.push({
          pivot: obj,
          phase: pivotIdx * 1.37,
          baseY: obj.rotation.y,
        });
        pivotIdx++;
      }
    });
  }

  private updateAmbientDust(dt: number): void {
    const cx = this.camera.position.x;
    const cy = this.camera.position.y;
    const cz = this.camera.position.z;
    const arr = this.dustPositions;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] += dt * (2.6 + (i % 7) * 0.25);
      arr[i + 2] += dt * (0.45 - (i % 5) * 0.18);
      arr[i + 1] += Math.sin(this.elapsed * 0.7 + i * 0.37) * dt * 0.18;
      if (arr[i] - cx > 55) arr[i] -= 110;
      if (arr[i] - cx < -55) arr[i] += 110;
      if (arr[i + 2] - cz > 55) arr[i + 2] -= 110;
      if (arr[i + 2] - cz < -55) arr[i + 2] += 110;
      if (arr[i + 1] < cy - 8) arr[i + 1] = cy + 16;
      if (arr[i + 1] > cy + 20) arr[i + 1] = cy - 4;
    }
    this.dustPoints.geometry.attributes.position.needsUpdate = true;
  }

  private projectBeacon(): { x: number; y: number; visible: boolean } | null {
    if (!this.routeTarget) return null;
    // Float high above target buildings/tanks/doorways so the distance badge never obstructs sightlines
    this._tmpVec3.set(
      this.routeTarget.x - this.originX,
      getGroundHeight(this.routeTarget.x, this.routeTarget.z) + 54,
      this.routeTarget.z - this.originZ,
    );
    this._tmpVec3.project(this.camera);
    const inFront = this._tmpVec3.z >= -1 && this._tmpVec3.z <= 1;
    const x = Math.max(0.10, Math.min(0.90, (this._tmpVec3.x + 1) * 0.5));
    const y = Math.max(0.11, Math.min(0.36, (-this._tmpVec3.y + 1) * 0.5));
    return { x, y, visible: inFront };
  }

  private emitSnapshot(): void {
    const spec = WEAPONS[this.weaponId];
    const dist = this.routeTarget
      ? Math.max(
          Math.hypot(this.routeTarget.x - this.playerX, this.routeTarget.z - this.playerZ),
          this.routePoints.length > 1 ? getPolylineLength(this.routePoints) : 0,
        )
      : 0;
    const speedKmh =
      this.traversal === 'jet' && this.activeVehicle
        ? Math.round(this.activeVehicle.speed * 3.6)
        : this.traversal === 'vehicle' && this.activeVehicle
          ? Math.round(Math.abs(this.activeVehicle.speed) * 3.6)
          : 0;
    const nearElev = this.findNearestElevator(6.5);

    this.onSnapshot({
      gameMode: this.gameMode,
      traversal: this.traversal,
      health: this.health,
      armor: this.armor,
      weaponId: this.weaponId,
      magAmmo: this.magAmmo[this.weaponId],
      reserveAmmo: this.reserveAmmo[this.weaponId],
      reloading: this.reloadTimer > 0,
      ads: this.ads,
      thirdPerson: this.thirdPerson,
      x: this.playerX,
      y: this.playerY,
      z: this.playerZ,
      yaw: this.yaw,
      speedKmh,
      altitudeM: Math.max(0, Math.round(this.playerY)),
      throttle: this.activeVehicle?.throttle ?? 0,
      regionAr: getRegionNameAr(this.playerX, this.playerZ),
      promptAr: this.gameMode === 'playing' ? this.getContextPrompt() : null,
      notificationAr: this.notificationAr,
      routeTarget: this.routeTarget,
      routePoints: this.routePoints,
      routeDistanceM: dist,
      routeEtaSpeedMps: this.traversal === 'jet' ? 120 : this.traversal === 'vehicle' ? 28 : 11,
      beaconScreen: this.projectBeacon(),
      activeElevator: this.activeElevator
        ? {
            id: this.activeElevator.id,
            buildingNameAr: this.activeElevator.buildingNameAr,
            floorLabelsAr: this.activeElevator.floorLabelsAr,
            currentFloor: this.activeElevator.currentFloor,
            moving: this.activeElevator.moving,
          }
        : null,
      nearElevatorId: nearElev ? nearElev.id : null,
      teleporting: this.teleporting,
      muted: this.sound.isMuted(),
      timeOfDay: this.timeOfDay,
      quality: this.quality,
      vehicleGearMode: this.activeVehicle?.physics?.gearMode ?? 'D',
      vehicleAutoGear: this.activeVehicle?.physics?.autoGear ?? 1,
      vehicleDriveMode: this.activeVehicle?.physics?.driveMode ?? 'rwd',
      vehicleRpm: this.activeVehicle?.physics?.rpm ?? 0.14,
      vehicleSteerAngle01: this.activeVehicle?.physics
        ? Math.max(-1, Math.min(1, -this.activeVehicle.physics.steerAngle / 0.56))
        : 0,
      vehicleGas: this.vehicleTouchGas || this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      vehicleBrake: this.vehicleTouchBrake || this.keys.has('KeyS') || this.keys.has('ArrowDown'),
      vehicleHandbrake: this.vehicleTouchHandbrake || this.keys.has('Space'),
      vehicleKind:
        this.activeVehicle && this.activeVehicle.kind !== 'jet' ? this.activeVehicle.kind : 'vehicle',
      vehicleOnAsphalt: this.lastVehicleOnAsphalt,
      vehicleStuck: Boolean(this.activeVehicle?.physics?.isStuck),
      vehicleEngineRunning: Boolean(this.activeVehicle?.physics?.engineRunning),
      hasMountedWeapon: Boolean(
        this.activeVehicle &&
        this.activeVehicle.kind !== 'bike' &&
        this.activeVehicle.kind !== 'jet' &&
        this.activeVehicle.kind !== 'tank' &&
        this.activeVehicle.rig?.turretPivot,
      ),
      hasNativeInterior: Boolean(this.activeVehicle?.rig?.hasNativeInterior),
      tankAmmo: this.tankAmmo,
      hitMarkerTimer: this.hitMarkerTimer,
      tabletOpen: this.tabletOpen,
      tabletSystem: this.activeStation?.kind ?? 'mlrs',
      tabletAmmo: this.activeStation?.ammo ?? 0,
      tabletStationX: this.activeStation?.worldX ?? this.playerX,
      tabletStationZ: this.activeStation?.worldZ ?? this.playerZ,
      tabletUnits: this._lastUnitsSnapshot,
      droneCameraActive: this.droneCameraActive,
      droneChoiceOpen: this.droneChoiceOpen,
      droneThermal: this.droneThermal,
      droneAltM: Math.max(0, Math.round(this.droneWorldY - getGroundHeight(this.droneWorldX, this.droneWorldZ))),
      droneSpeedKmh: Math.round(this.droneSpeedKmh),
      droneYaw: this.droneYaw,
      droneZoom: this.droneZoom,
      droneSignalPct: Math.round(this.droneSignalPct),
      droneX: this.droneWorldX,
      droneZ: this.droneWorldZ,
      droneTargetDistM: this.droneTargetDistM,
      droneMissilesLeft: this.droneMissilesLeft,
      droneTakeoffPhase: this.droneTakeoffPhase,
      jetAirborne: Boolean(this.activeVehicle?.kind === 'jet' && this.activeVehicle.jetAirborne),
      jetGearDown: this.activeVehicle?.kind === 'jet' ? (this.activeVehicle.jetGearDown ?? true) : true,
      jetProfile: this.activeVehicle?.kind === 'jet' ? (this.activeVehicle.jetProfile ?? 'f15e') : 'f15e',
      squadMenuOpen: this.squadMenuOpen,
      squadOrder: this.squadOrder,
      squadCount: this.soldiers.filter((s) => s.faction === 'friendly' && s.alive).length,
      squadMembers: this.soldiers
        .filter((s) => s.faction === 'friendly')
        .map((s, idx) => ({
          id: s.id,
          nameAr: s.nameAr ?? `جندي ${idx + 1}`,
          roleAr: s.roleAr ?? 'مقاتل',
          selected: Boolean(s.selected),
          alive: s.alive,
          inVehicle: Boolean(s.inVehicle),
        })),
      nearSquad: Boolean(this.findNearestFriendlySoldier(14.5)),
      squadSubtitleAr: this.squadSubtitleAr,
      enemyKills: this.enemyKills,
      wantedLevel: this.wantedLevel,
      vehicleBoost: this.vehicleBoost,
      nearVehicle: this.vehicles.some((v) => v.kind !== 'jet' && !v.destroyed && Math.hypot(v.worldX - this.playerX, v.worldZ - this.playerZ) < 12.5),
      nearJet: this.vehicles.some((v) => v.kind === 'jet' && Math.hypot(v.worldX - this.playerX, v.worldZ - this.playerZ) < 18),
      nearDrone: Math.hypot(this.dronePadX - this.playerX, this.dronePadZ - this.playerZ) < 14,
      nearSupportStationKind: this.findNearestSupportStation(12.5)?.kind ?? null,
      radioPlaying: this.radioPlaying,
      prone: this.prone,
      loadProgress: this.loadProgress,
      loadStageAr: this.loadStageAr,
      fps: this.currentFps,
    });
  }

  public setVehicleBoost(active: boolean): void {
    this.vehicleBoost = active;
  }

  public toggleRadio(): void {
    this.radioPlaying = !this.radioPlaying;
    this.sound.playRadioBeep();
    this.notify(this.radioPlaying ? 'راديو جدارف: يعمل' : 'راديو جدارف: متوقف');
    this.emitSnapshot();
  }

  public toggleProne(): void {
    this.prone = !this.prone;
    if (this.prone) this.crouching = false;
    this.emitSnapshot();
  }

  public openDroneFpvDirect(): void {
    this.sound.unlock();
    this.tabletOpen = true;
    this.droneChoiceOpen = false;
    this.droneCameraActive = true;
    if (!this.droneActive) {
      // Trigger realistic runway rolling takeoff directly from the pad!
      this.droneActive = true;
      this.droneTakeoffPhase = 'rolling';
      this.droneGroundSpeed = 0;
      const padG = sampleDriveSurfaceHeight(this.dronePadX, this.dronePadZ).y + 0.6;
      this.droneWorldX = this.dronePadX;
      this.droneWorldZ = this.dronePadZ;
      this.droneWorldY = padG;
      this.droneYaw = -Math.PI / 2;
      this.droneGimbalPitch = -0.24;
      this.droneMissilesLeft = 4;
      this.notify('بدء تسارع الإقلاع للمسيرة على المدرج...');
    }
    this.emitSnapshot();
  }

  private triggerCivilianPoliceReport(isShepherd: boolean): void {
    this.wantedLevel = Math.min(5, Math.max(1, this.wantedLevel + 1));
    this.wantedDecayTimer = 0;
    this.sound.playRadioBeep();
    this.notify('تم الإبلاغ عنك لدى الشرطة!');
    const cry = isShepherd
      ? 'يا زول الحقوني! زول اعتدى عليّ! بلغوا الشرطة!'
      : 'يا زول الحقوني! الشرطة في الطريق إليك!';
    this.squadSubtitleAr = cry;
    this.squadSubtitleTimer = 5.0;
    this.sound.speakArabic(cry);
  }

  public openNearestSupportStation(): void {
    const st = this.findNearestSupportStation(12.5);
    if (!st) {
      this.notify('اقترب من قاذفة الصواريخ أو المدفعية أو المسيرة');
      return;
    }
    this.sound.unlock();
    this.activeStation = st;
    this.tabletOpen = true;
    this.droneChoiceOpen = st.kind === 'drone';
    this.droneCameraActive = false;
    this.squadMenuOpen = false;
    this.sound.playRadioSquelch();
    this.emitSnapshot();
  }

  public boardNearestVehicleOrSteal(): void {
    if (this.traversal === 'vehicle' || this.traversal === 'jet') {
      this.triggerInteract();
      return;
    }
    const enterVehicle = (veh: DrivableEntity) => {
      this.activeVehicle = veh;
      this.traversal = 'vehicle';
      this.weaponRig.visible = false;
      this.thirdPersonAvatar.visible = false;
      this.cockpit?.setVisible(false);
      veh.mesh.visible = true;
      this.yaw = veh.yaw;
      if (veh.kind === 'tank') {
        this.tankTurretYaw = 0;
        this.tankCannonPitch = 0;
      }
      if (!veh.physics) {
        veh.physics = createVehiclePhysicsState(veh.worldX, veh.worldZ, veh.yaw);
      }
      // Automatically board selected friendly squad soldiers visibly into passenger/bed seats on non-bike vehicles
      if (veh.kind !== 'bike') {
        this.autoBoardSelectedSquad(veh);
      }
      this.shiftFloatingOriginTo(veh.worldX, veh.worldZ);
      const lx = veh.worldX - this.originX;
      const lz = veh.worldZ - this.originZ;
      const dist = veh.kind === 'truck' ? 14.5 : veh.kind === 'tank' ? 12.8 : veh.kind === 'bike' ? 5.6 : 10.6;
      const height = veh.kind === 'truck' ? 5.8 : veh.kind === 'bike' ? 2.4 : 4.6;
      this.camera.fov = 68;
      this.camera.updateProjectionMatrix();
      this.camera.rotation.order = 'YXZ';
      this.camera.position.set(lx + Math.sin(veh.yaw) * dist, veh.worldY + height, lz + Math.cos(veh.yaw) * dist);
      this.camera.lookAt(lx - Math.sin(veh.yaw) * 4.5, veh.worldY + (veh.kind === 'bike' ? 1.25 : 1.85), lz - Math.cos(veh.yaw) * 4.5);
      this.thirdPerson = true;
      this.sound.playVehicleDoorSlam();
      this.notify(veh.kind === 'bike' ? 'ركوب الدراجة النارية' : ARABIC_LABELS.prompts.driveArmor);
      this.emitSnapshot();
    };

    // Try military vehicles / dirt bike first — board directly with unified 12.5m radius!
    const nearestMil = this.findNearestVehicle(12.5);
    if (nearestMil && !nearestMil.destroyed && nearestMil.kind !== 'jet') {
      enterVehicle(nearestMil);
      return;
    }
    // Steal nearest civilian AI traffic car -> raises Wanted Level!
    const trafficCar = this.worldLife?.findNearestStealableTraffic(this.playerX, this.playerZ, 12.5);
    if (trafficCar) {
      trafficCar.stolen = true;
      trafficCar.group.visible = false;
      this.wantedLevel = Math.min(5, this.wantedLevel + 1);
      this.wantedDecayTimer = 0;
      this.sound.playRadioBeep();
      this.notify('بلاغ سرقة! مطاردة الشرطة نشطة');
      this.squadSubtitleAr = 'الشرطة! أوقف المركبة فوراً ولا تحاول الهرب!';
      this.squadSubtitleTimer = 4.5;
      this.sound.speakArabic(this.squadSubtitleAr);
      const baseVeh = this.vehicles.find((v) => v.kind === 'pickup' && !v.destroyed) ?? this.vehicles.find((v) => v.kind === 'vehicle' && !v.destroyed);
      if (baseVeh) {
        baseVeh.worldX = trafficCar.x;
        baseVeh.worldY = Number.isFinite(trafficCar.y) ? trafficCar.y : 0.2;
        baseVeh.worldZ = trafficCar.z;
        baseVeh.yaw = trafficCar.yaw;
        baseVeh.physics = createVehiclePhysicsState(trafficCar.x, trafficCar.z, trafficCar.yaw, '4wd');
        enterVehicle(baseVeh);
      }
      return;
    }
    this.notify('لا توجد مركبة قريبة');
  }

  // ================= Friendly Squad, Hostile Units, Tablet Support & Distinct Destruction =================
  private spawnSquadAndHostiles(): void {
    const fBase = FRIENDLY_BASE_COMPOUND;
    const eBase = ENEMY_BASE_COMPOUND;

    // 1. Friendly Camp AI Soldiers on open HQ southern apron (clear of all HQ walls!)
    const allyOffsets: Array<[number, number, string, string]> = [
      [INITIAL_SPAWN.x - 10, INITIAL_SPAWN.z + 24, 'الرقيب أحمد', 'قائد طاقم'],
      [INITIAL_SPAWN.x - 6, INITIAL_SPAWN.z + 28, 'العريف عثمان', 'رامي ثقيل'],
      [INITIAL_SPAWN.x + 2, INITIAL_SPAWN.z + 26, 'الجندي إبراهيم', 'دعم ناري'],
      [INITIAL_SPAWN.x + 7, INITIAL_SPAWN.z + 29, 'الجندي عمر', 'استطلاع'],
      [INITIAL_SPAWN.x - 2, INITIAL_SPAWN.z + 32, 'الجندي طارق', 'مسعف ميداني'],
    ];
    for (let i = 0; i < allyOffsets.length; i++) {
      const [ax, az, nameAr, roleAr] = allyOffsets[i];
      const rig = buildSandSoldierRig(this.texPack);
      const y = sampleDriveSurfaceHeight(ax, az).y;
      rig.root.position.set(ax, y, az);
      rig.root.rotation.y = Math.PI;
      this.worldGroup.add(rig.root);
      this.soldiers.push({
        id: `ally-${i}`,
        faction: 'friendly',
        nameAr,
        roleAr,
        selected: true,
        rig,
        worldX: ax,
        worldY: y,
        worldZ: az,
        yaw: Math.PI,
        hp: 120,
        maxHp: 120,
        alive: true,
        homeX: ax,
        homeZ: az,
        patrolPhase: i * 1.15,
        fireCooldown: 0.4 + i * 0.2,
      });
    }

    // Reserve nearest friendly MRAP for STRICT convoy-only follow (NEVER moves unless player orders "اتبعوني بالمركبات"!)
    this.convoyVehicle =
      this.vehicles.find((v) => v.faction === 'friendly' && v.kind === 'vehicle') ??
      this.vehicles.find((v) => v.faction === 'friendly' && v.kind === 'pickup') ??
      null;

    // 2. Wide, unobstructed 10m×10m Tactical Drone Launch Helipad on open HQ southern apron ("استخدام"!)
    const droneX = INITIAL_SPAWN.x + 18;
    const droneZ = INITIAL_SPAWN.z + 36;
    this.dronePadX = droneX;
    this.dronePadZ = droneZ;
    const launchPad = buildDroneLaunchPad(this.texPack, 'المسيرة التكتيكية');
    launchPad.position.set(droneX, 0, droneZ);
    this.worldGroup.add(launchPad);
    const droneRig: UpgradedDroneRig = buildMohajerOrTacticalDrone(this.texPack);
    const padTopFlushY = 0.18 + 0.54 * 1.55;
    droneRig.group.position.set(droneX, padTopFlushY, droneZ);
    this.worldGroup.add(droneRig.group);
    this.droneWorldX = droneX;
    this.droneWorldY = padTopFlushY;
    this.droneWorldZ = droneZ;
    this.supportStations.push({
      id: 'friendly-drone-hq',
      kind: 'drone',
      faction: 'friendly',
      worldX: droneX,
      worldZ: droneZ,
      yaw: 0,
      ammo: 4,
      maxAmmo: 4,
      droneRig,
    });

    // Quick-access 5-Launcher Friendly MLRS Battery Formation on wide HQ apron!
    const quickMlrsX = INITIAL_SPAWN.x + 34;
    const quickMlrsZ = INITIAL_SPAWN.z + 34;
    for (let i = 0; i < 5; i++) {
      const mx = quickMlrsX + (i - 2) * 1.4;
      const mz = quickMlrsZ - 16 + i * 8.5;
      const quickMlrs = buildMlrsTruck(this.texPack, 'friendly');
      quickMlrs.podPitchPivot.rotation.x = 0.56;
      quickMlrs.group.position.set(mx, 0, mz);
      quickMlrs.group.rotation.y = -Math.PI / 2;
      this.worldGroup.add(quickMlrs.group);
      this.supportStations.push({
        id: `friendly-mlrs-hq-${i}`,
        kind: 'mlrs',
        faction: 'friendly',
        worldX: mx,
        worldZ: mz,
        yaw: -Math.PI / 2,
        ammo: 20,
        maxAmmo: 20,
        mlrsRig: quickMlrs,
      });
      this.vehicleColliders.push({
        minX: mx - 4.4,
        maxX: mx + 4.4,
        minZ: mz - 2.6,
        maxZ: mz + 2.6,
        height: 2.9,
        kind: 'wall',
      });
    }

    // 3. Hostile Enemy Soldiers (Image 1: charcoal camo, crimson armbands, AK-style rifle)
    const enemySpots: Array<[number, number]> = [
      // Enemy base perimeter & plaza
      [eBase.minX + 120, -40],
      [eBase.minX + 135, 28],
      [eBase.minX + 260, -80],
      [eBase.minX + 290, 95],
      [eBase.minX + 420, -25],
      [eBase.minX + 460, 120],
      // Eastern city outskirts & school watch
      [340, 80],
      [390, 145],
      [210, 160],
      [620, 12],
    ];
    for (let i = 0; i < enemySpots.length; i++) {
      const [ex, ez] = enemySpots[i];
      const rig = buildSandSoldierRig(this.texPack);
      const y = sampleDriveSurfaceHeight(ex, ez).y;
      rig.root.position.set(ex, y, ez);
      rig.root.rotation.y = Math.PI / 2;
      this.worldGroup.add(rig.root);
      this.soldiers.push({
        id: `enemy-${i}`,
        faction: 'enemy',
        rig,
        worldX: ex,
        worldY: y,
        worldZ: ez,
        yaw: Math.PI / 2,
        hp: 100,
        maxHp: 100,
        alive: true,
        homeX: ex,
        homeZ: ez,
        patrolPhase: i * 0.9,
        fireCooldown: 0.6 + (i % 4) * 0.35,
      });
    }

    // 4. Hostile Enemy 6x6 Armored Patrol Vehicles (Image 4!)
    const e6x6Spots: Array<[number, number, number]> = [
      [eBase.minX + 180, -18, Math.PI / 2],
      [eBase.minX + 340, 48, Math.PI / 2],
      [520, -42, Math.PI / 2],
    ];
    for (let i = 0; i < e6x6Spots.length; i++) {
      const [vx, vz, vyaw] = e6x6Spots[i];
      const rig = buildEnemy6x6Rig(this.texPack);
      const pose = sampleFourWheelPose(vx, vz, vyaw, rig.wheelPositions.fl, rig.wheelPositions.fr, rig.wheelPositions.rl, rig.wheelPositions.rr);
      rig.group.position.set(vx, pose.chassisY, vz);
      rig.group.rotation.y = vyaw;
      rig.bodyGroup.rotation.set(pose.pitch, 0, -pose.roll);
      this.worldGroup.add(rig.group);
      this.vehicles.push({
        id: `enemy-6x6-${i}`,
        kind: 'vehicle',
        faction: 'enemy',
        mesh: rig.group,
        rig,
        physics: createVehiclePhysicsState(vx, vz, vyaw),
        worldX: vx,
        worldY: pose.chassisY,
        worldZ: vz,
        yaw: vyaw,
        pitch: pose.pitch,
        roll: pose.roll,
        speed: 0,
        throttle: 0,
        hp: 260,
        maxHp: 260,
        destroyed: false,
        isEnemy6x6: true,
        fireCooldown: 2.0 + i * 0.6,
      });
    }

    // 5. High-Altitude Enemy Fighter Jet Sortie (Real GLB with stealth enemy tint!)
    const airJetRig = buildJetGlbRig(this.texPack, 'su57', true);
    airJetRig.setGearProgress(0); // landing gear stowed in flight
    airJetRig.group.position.set(950, 145, -180);
    this.worldGroup.add(airJetRig.group);
    this.vehicles.push({
      id: 'enemy-jet-patrol-0',
      kind: 'jet',
      faction: 'enemy',
      mesh: airJetRig.group,
      afterburner: airJetRig.afterburner,
      jetRig: airJetRig,
      jetProfile: 'su57',
      jetGearDown: false,
      jetGearProgress: 0,
      jetHardpointIdx: 0,
      jetAirborne: true,
      worldX: 950,
      worldY: 145,
      worldZ: -180,
      yaw: Math.PI / 2,
      pitch: 0,
      roll: 0.25,
      speed: 78,
      throttle: 0.85,
      hp: 190,
      maxHp: 190,
      destroyed: false,
      crashState: 'flying',
      crashTimer: 0,
      patrolAir: true,
    });

    // Mark unused reference guard cleanly
    void fBase;
  }

  private findNearestSupportStation(maxDist: number): SupportStation | null {
    let best: SupportStation | null = null;
    let bestD = maxDist;
    for (const st of this.supportStations) {
      if (st.faction !== 'friendly') continue;
      const d = Math.hypot(this.playerX - st.worldX, this.playerZ - st.worldZ);
      if (d < bestD) {
        bestD = d;
        best = st;
      }
    }
    return best;
  }

  private findNearestFriendlySoldier(maxDist: number): SoldierAiEntity | null {
    let best: SoldierAiEntity | null = null;
    let bestD = maxDist;
    for (const s of this.soldiers) {
      if (s.faction !== 'friendly' || !s.alive || s.inVehicle) continue;
      const d = Math.hypot(this.playerX - s.worldX, this.playerZ - s.worldZ);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  private clearSeatedPassengers(veh: DrivableEntity): void {
    if (veh.seatedPassengersGroup) {
      veh.mesh.remove(veh.seatedPassengersGroup);
      veh.seatedPassengersGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
        }
      });
      veh.seatedPassengersGroup = undefined;
    }
  }

  private autoBoardSelectedSquad(veh: DrivableEntity): void {
    if (veh.kind === 'bike' || veh.kind === 'jet') return;
    const riders = this.soldiers.filter((s) => s.faction === 'friendly' && s.alive && s.selected && !s.inVehicle);
    if (riders.length === 0) return;
    this.clearSeatedPassengers(veh);

    const group = new THREE.Group();
    const uniMat = new THREE.MeshStandardMaterial({ color: 0x5c6348, roughness: 0.9 });
    const vestMat = new THREE.MeshStandardMaterial({ color: 0x3b4032, roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.88 });
    const helmMat = new THREE.MeshStandardMaterial({ color: 0x3a4030, roughness: 0.72 });
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.5, metalness: 0.55 });

    // Enclosed vehicles (cars, GXR, Varta MRAP, ZaAZ, truck, tank) keep squad meshes completely hidden inside (zero roof clipping!)
    const isOpenPickupBed = veh.kind === 'pickup';
    const pickupSeats: Array<[number, number, number, number]> = [
      [-0.48, 1.02, 1.15, Math.PI],
      [0.48, 1.02, 1.15, Math.PI],
      [-0.48, 1.02, 1.95, Math.PI],
      [0.48, 1.02, 1.95, Math.PI],
      [0.0, 1.06, 1.55, Math.PI],
    ];

    riders.forEach((s, idx) => {
      s.inVehicle = true;
      s.assignedVehicleId = veh.id;
      s.rig.root.visible = false;
      if (!isOpenPickupBed) return;
      const seat = pickupSeats[idx % pickupSeats.length];
      const rider = new THREE.Group();
      rider.position.set(seat[0], seat[1], seat[2]);
      rider.rotation.y = seat[3];

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), uniMat);
      torso.position.y = 0.28;
      rider.add(torso);
      const vest = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 0.28), vestMat);
      vest.position.y = 0.31;
      rider.add(vest);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), skinMat);
      head.position.y = 0.7;
      rider.add(head);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.155, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.6), helmMat);
      helmet.position.y = 0.73;
      rider.add(helmet);
      const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.68), gunMat);
      rifle.position.set(0.24, 0.36, -0.25);
      rider.add(rifle);
      group.add(rider);
    });

    if (isOpenPickupBed) {
      veh.seatedPassengersGroup = group;
      veh.mesh.add(group);
    }
    if (riders.length > 0) {
      this.squadSubtitleAr = `ركب معك ${riders.length} من جنود الكتيبة`;
      this.squadSubtitleTimer = 3.2;
    }
  }

  public openSquadMenu(): void {
    this.squadMenuOpen = !this.squadMenuOpen;
    this.sound.playRadioSquelch();
    this.emitSnapshot();
  }

  public toggleSquadMember(id: string): void {
    const s = this.soldiers.find((it) => it.id === id && it.faction === 'friendly');
    if (s) {
      s.selected = !s.selected;
      this.sound.playRadioBeep();
      this.emitSnapshot();
    }
  }

  public setAllSquadSelected(selected: boolean): void {
    for (const s of this.soldiers) {
      if (s.faction === 'friendly' && s.alive) s.selected = selected;
    }
    this.sound.playRadioBeep();
    this.emitSnapshot();
  }

  public setSquadOrder(order: SquadOrderId): void {
    this.squadOrder = order;
    this.squadMenuOpen = false;
    this.sound.playRadioSquelch();
    const lines: Record<SquadOrderId, string> = {
      follow: 'علم — نتبعك في التشكيل',
      guard: 'نتمركز الآن لحماية هذه المنطقة',
      hold: 'توقفنا وننتظر أوامرك',
      attack: 'جاري الاشتباك مع الهدف المعادي',
      board_with_me: 'نركب المركبة معك الآن',
      convoy_follow: 'قافلة المدرعات تتبعك الآن خلف مركبتك',
      dismount: 'تم النزول وجاهزون للتحرك',
    };
    if (order === 'guard') {
      this.squadGuardX = this.playerX;
      this.squadGuardZ = this.playerZ;
    } else if (order === 'board_with_me') {
      if (this.activeVehicle && this.activeVehicle.kind !== 'bike' && this.activeVehicle.kind !== 'jet') {
        this.autoBoardSelectedSquad(this.activeVehicle);
      } else {
        for (const s of this.soldiers) {
          if (s.faction === 'friendly' && s.alive && s.selected) {
            s.inVehicle = true;
            s.rig.root.visible = false;
          }
        }
      }
    } else if (order === 'dismount') {
      if (this.activeVehicle) this.clearSeatedPassengers(this.activeVehicle);
      let idx = 0;
      for (const s of this.soldiers) {
        if (s.faction === 'friendly' && s.alive) {
          s.inVehicle = false;
          s.assignedVehicleId = undefined;
          s.rig.root.visible = true;
          s.worldX = this.playerX + Math.cos(idx * 1.4) * 3.8;
          s.worldZ = this.playerZ + Math.sin(idx * 1.4) * 3.8;
          s.worldY = sampleDriveSurfaceHeight(s.worldX, s.worldZ).y;
          s.rig.root.position.set(s.worldX, s.worldY, s.worldZ);
          idx++;
        }
      }
      this.squadOrder = 'follow';
    } else if (order === 'convoy_follow') {
      for (const s of this.soldiers) {
        if (s.faction === 'friendly' && s.alive && s.selected) {
          s.inVehicle = true;
          s.rig.root.visible = false;
        }
      }
    }
    this.squadSubtitleAr = lines[order];
    this.squadSubtitleTimer = 4.2;
    this.emitSnapshot();
  }

  public closeSquadMenu(): void {
    this.squadMenuOpen = false;
    this.emitSnapshot();
  }

  public closeTablet(): void {
    this.tabletOpen = false;
    this.mlrsSalvoCamTimer = 0;
    this.droneChoiceOpen = false;
    this.droneCameraActive = false;
    this.droneTouchMove.x = 0;
    this.droneTouchMove.y = 0;
    this.droneTouchClimb = 0;
    this.sound.updateDroneAudio(false);
    this.weaponRig.visible = !this.thirdPerson && this.traversal === 'foot';
    this.emitSnapshot();
  }

  public selectDroneMode(mode: 'fly' | 'map'): void {
    this.droneChoiceOpen = false;
    this.tabletOpen = true;
    if (mode === 'fly') {
      if (!this.droneActive) {
        this.droneActive = true;
        this.droneTakeoffPhase = 'rolling';
        this.droneGroundSpeed = 0;
        const gY = sampleDriveSurfaceHeight(this.dronePadX, this.dronePadZ).y + 0.6;
        this.droneWorldX = this.dronePadX;
        this.droneWorldZ = this.dronePadZ;
        this.droneWorldY = gY;
        this.droneYaw = -Math.PI / 2;
        this.droneGimbalPitch = -0.24;
        this.droneMissilesLeft = 4;
        this.notify('بدء تسارع الإقلاع للمسيرة على المدرج...');
      }
      this.droneCameraActive = true;
      this.sound.playRadioSquelch();
    } else {
      this.droneCameraActive = false;
      this.sound.updateDroneAudio(false);
    }
    this.emitSnapshot();
  }

  public cycleDroneZoom(): void {
    this.droneZoom = this.droneZoom === 1 ? 2 : this.droneZoom === 2 ? 4 : 1;
    this.sound.playRadioSquelch();
    this.emitSnapshot();
  }

  public setDroneMove(x: number, y: number): void {
    this.droneTouchMove.x = Math.max(-1, Math.min(1, x));
    this.droneTouchMove.y = Math.max(-1, Math.min(1, y));
  }

  public setDroneClimb(dir: number): void {
    this.droneTouchClimb = Math.max(-1, Math.min(1, dir));
  }

  public applyDroneLook(dx: number, dy: number): void {
    this.droneYaw -= dx * 0.0042;
    this.droneGimbalPitch = Math.max(-1.42, Math.min(0.28, this.droneGimbalPitch - dy * 0.0038));
  }

  public toggleDroneCamera(): void {
    this.droneChoiceOpen = false;
    this.droneCameraActive = !this.droneCameraActive;
    if (this.droneCameraActive) {
      if (!this.droneActive) {
        this.droneActive = true;
        const gY = getGroundHeight(this.dronePadX, this.dronePadZ);
        this.droneWorldX = this.dronePadX;
        this.droneWorldZ = this.dronePadZ;
        this.droneWorldY = gY + 34;
        this.droneYaw = -Math.PI / 2;
        this.droneGimbalPitch = -0.32;
        this.droneMissilesLeft = 4;
      }
      this.sound.playRadioSquelch();
    } else {
      this.droneTouchMove.x = 0;
      this.droneTouchMove.y = 0;
      this.droneTouchClimb = 0;
      this.sound.updateDroneAudio(false);
    }
    this.emitSnapshot();
  }

  public toggleDroneThermal(): void {
    this.droneThermal = !this.droneThermal;
    this.sound.playRadioSquelch();
    this.emitSnapshot();
  }

  public fireDroneMissile(): void {
    if (this.droneMissilesLeft <= 0) return;
    this.droneMissilesLeft -= 1;
    this.sound.playRpgLaunch();
    // Single belly missile hardpoint for the tactical UAV / Mohajer-6 drone
    const startW = new THREE.Vector3(this.droneWorldX, this.droneWorldY - 0.55, this.droneWorldZ);
    const euler = new THREE.Euler(this.droneGimbalPitch, this.droneYaw, 0, 'YXZ');
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(euler).normalize();
    const targetW = startW.clone().addScaledVector(dir, Math.max(40, Math.min(800, this.droneTargetDistM)));
    const mesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 1.4, 8),
      new THREE.MeshBasicMaterial({ color: 0xffb347 }),
    );
    mesh.position.copy(startW);
    mesh.lookAt(targetW);
    this.worldGroup.add(mesh);
    this.missiles.push({
      mesh,
      worldPos: startW,
      vel: dir.multiplyScalar(150),
      life: 6.5,
      isArtillery: true,
      blastRadius: 12.5,
      blastDamage: 340,
    });
    // Hide expended under-wing micro-missile meshes on drone rig
    const dr = this.supportStations.find((s) => s.droneRig)?.droneRig;
    if (dr) {
      dr.missileMeshes.forEach((m, i) => {
        m.visible = i < this.droneMissilesLeft;
      });
    }
    this.notify('تم إطلاق صاروخ المسيرة');
    this.emitSnapshot();
  }

  public executeTabletStrike(targetX: number, targetZ: number): void {
    const st = this.activeStation;
    if (!st) return;
    this.sound.playRadioSquelch();

    if (st.kind === 'drone') {
      this.droneActive = true;
      this.droneChoiceOpen = false;
      this.droneWorldX = targetX;
      this.droneWorldZ = targetZ + 70;
      this.droneWorldY = getGroundHeight(targetX, targetZ + 70) + 64;
      this.droneYaw = Math.atan2(-(targetX - this.droneWorldX), -(targetZ - this.droneWorldZ));
      this.droneGimbalPitch = -0.68;
      this.droneMissilesLeft = 4;
      this.droneCameraActive = true;
      if (st.droneRig) st.droneRig.missileMeshes.forEach((m) => (m.visible = true));
      this.notify('المسيرة وصلت إلى الموقع وتفتح الكاميرا');
      this.emitSnapshot();
      return;
    }

    if (st.ammo <= 0) {
      this.notify('نفدت الذخيرة');
      return;
    }

    if (st.kind === 'mlrs') {
      // Gather all sibling launchers in this 5-launcher MLRS battery (within 60m)
      const battery = this.supportStations.filter(
        (s) =>
          s.kind === 'mlrs' &&
          s.faction === st.faction &&
          Math.hypot(s.worldX - st.worldX, s.worldZ - st.worldZ) < 62,
      );
      const launchers = battery.length > 0 ? battery : [st];
      const salvoCount = Math.min(launchers.length >= 5 ? 5 : 5, st.ammo);
      for (const l of launchers) {
        l.ammo = Math.max(0, l.ammo - Math.ceil(salvoCount / launchers.length));
        if (l.mlrsRig) {
          const yawToTarget = Math.atan2(-(targetX - l.worldX), -(targetZ - l.worldZ));
          l.mlrsRig.podYawPivot.rotation.y = yawToTarget - l.yaw;
          l.mlrsRig.podPitchPivot.rotation.x = 0.56;
        }
      }
      // Compute battery centroid so dramatic cinematic 3/4 camera frames ALL 5 launcher trucks!
      let avgX = 0;
      let avgZ = 0;
      for (const l of launchers) {
        avgX += l.worldX;
        avgZ += l.worldZ;
      }
      avgX /= launchers.length;
      avgZ /= launchers.length;

      // Smoothly pull tablet back & switch to dramatic cinematic 3/4 view watching all 5 launchers fire!
      this.tabletOpen = false;
      this.mlrsCamPos.set(avgX + 34, 9.5, avgZ + 44);
      this.mlrsCamLook.set(avgX + 4, 6.2, avgZ - 2);
      this.mlrsSalvoCamTimer = 4.6;
      this.sound.playMlrsSalvo(salvoCount, 380);

      const fireOne = (i: number) => {
        if (this.disposed) return;
        const launcher = launchers[i % launchers.length];
        let startW = new THREE.Vector3(launcher.worldX, 3.8, launcher.worldZ);
        if (launcher.mlrsRig && launcher.mlrsRig.muzzleLocals.length > 0) {
          launcher.mlrsRig.podPitchPivot.updateMatrixWorld(true);
          const mLocal = launcher.mlrsRig.muzzleLocals[(i * 3) % launcher.mlrsRig.muzzleLocals.length];
          this.mlrsMuzzleTmp.copy(mLocal);
          launcher.mlrsRig.podPitchPivot.localToWorld(this.mlrsMuzzleTmp);
          startW = this.mlrsMuzzleTmp.clone();
        }
        // Bright orange fiery ignition blast at tube exit + rear backblast + desert dust kick-up!
        const lMuz = new THREE.Vector3(startW.x - this.originX, startW.y, startW.z - this.originZ);
        this.destruction.spawnParticles(lMuz, 28, 0xff8c1a, 16.5, 0.52);
        this.destruction.spawnParticles(lMuz, 18, 0xfff0a0, 10.5, 0.28);
        this.destruction.spawnParticles(lMuz, 22, 0xe8e2d8, 9.5, 1.85);
        const lGround = new THREE.Vector3(launcher.worldX - this.originX, 0.45, launcher.worldZ - this.originZ);
        this.destruction.spawnParticles(lGround, 18, 0xcab08a, 11.5, 1.65);
        // Rear exhaust backblast plume behind truck cab/pod
        const backX = launcher.worldX - Math.sin(-launcher.yaw) * 4.5 - this.originX;
        const backZ = launcher.worldZ - Math.cos(-launcher.yaw) * 4.5 - this.originZ;
        this.destruction.spawnParticles(new THREE.Vector3(backX, 1.8, backZ), 16, 0xff9422, 12.0, 0.45);
        this.trauma = Math.min(1, this.trauma + 0.25);

        const jx = targetX + (Math.random() - 0.5) * 48;
        const jz = targetZ + (Math.random() - 0.5) * 48;
        const dx = jx - startW.x;
        const dz = jz - startW.z;
        const flightT = 2.9;
        const g = 34;
        const vel = new THREE.Vector3(dx / flightT, (getGroundHeight(jx, jz) - startW.y + 0.5 * g * flightT * flightT) / flightT, dz / flightT);
        const rMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.28, 2.8, 6),
          new THREE.MeshBasicMaterial({ color: 0xffc857 }),
        );
        rMesh.position.copy(startW);
        this.worldGroup.add(rMesh);
        this.missiles.push({
          mesh: rMesh,
          worldPos: startW,
          vel,
          life: flightT + 1.2,
          isArtillery: true,
          isMlrsRocket: true,
          gravity: g,
          blastRadius: 16,
          blastDamage: 420,
        });
        // Distant desert impact boom & echo
        window.setTimeout(() => {
          if (!this.disposed) this.sound.playDistantExplosion();
        }, Math.round(flightT * 920));
      };

      for (let i = 0; i < salvoCount; i++) {
        if (i === 0) fireOne(0);
        else window.setTimeout(() => fireOne(i), i * 380);
      }
      this.notify('إطلاق رشقة صواريخ من البطارية (٥ راجمات)');
    } else if (st.kind === 'howitzer') {
      st.ammo -= 1;
      this.sound.playArtilleryFire();
      window.setTimeout(() => {
        if (!this.disposed) this.sound.playIncomingWhistle();
      }, 680);
      const startW = new THREE.Vector3(st.worldX, 2.2, st.worldZ);
      const flightT = 2.2;
      const g = 42;
      const vel = new THREE.Vector3(
        (targetX - startW.x) / flightT,
        (getGroundHeight(targetX, targetZ) - startW.y + 0.5 * g * flightT * flightT) / flightT,
        (targetZ - startW.z) / flightT,
      );
      const sMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.24, 1.6, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe08a }),
      );
      sMesh.position.copy(startW);
      this.worldGroup.add(sMesh);
      this.missiles.push({
        mesh: sMesh,
        worldPos: startW,
        vel,
        life: flightT + 1.5,
        isArtillery: true,
        gravity: g,
        blastRadius: 13.5,
        blastDamage: 380,
      });
      this.notify('تم إطلاق قذيفة المدفعية');
    }
    this.emitSnapshot();
  }

  private damageSoldier(s: SoldierAiEntity, dmg: number, dirX: number, dirZ: number, explosive: boolean): void {
    if (!s.alive) return;
    s.hp -= dmg;
    this._tmpVec3B.set(s.worldX - this.originX, s.worldY + 1.15, s.worldZ - this.originZ);
    this.destruction.spawnParticles(this._tmpVec3B, 5, 0xa82820, 4.2, 0.42);
    if (s.hp <= 0) {
      s.alive = false;
      if (s.faction === 'enemy') this.enemyKills += 1;
      this.vfx?.spawnDeathAnimation(s.rig, s.worldX, s.worldZ, dirX, dirZ, explosive);
      this.emitSnapshot();
    }
  }

  private damageVehicle(v: DrivableEntity, dmg: number): void {
    if (v.destroyed) return;
    v.hp = (v.hp ?? 220) - dmg;
    const gPos = new THREE.Vector3(v.worldX, v.worldY + 1.0, v.worldZ);
    if (v.hp > 0) {
      if (v.hp < (v.maxHp ?? 220) * 0.45) {
        this.vfx?.addBurningSmoke(v.worldX, v.worldY + 1.1, v.worldZ, false, true, 12);
      }
      return;
    }

    // Distinct Multi-Tiered Destruction States (Section 7!)
    v.destroyed = true;
    v.hp = 0;

    if (v.kind === 'tank') {
      // Iconic Tank Ammunition Cook-Off & Physical Spinning Turret Toss!
      this.sound.playExplosion(true);
      this.sound.playMetalCrash(1.0);
      if (v.rig?.turretPivot) {
        this.vfx?.spawnTankTurretToss(v.rig.turretPivot, v.worldX, v.worldY, v.worldZ);
      } else {
        this.vfx?.addBurningSmoke(v.worldX, v.worldY + 1.3, v.worldZ, true, true, 45);
      }
      this.destruction.triggerExplosion(gPos, 280, 12, this.originX, this.originZ);
      this.darkenVehicleWreck(v.mesh, 0.24);
    } else if (v.kind === 'jet') {
      // Fighter Jet Engine Fire -> Downward Spiral Crash -> Skid Trench -> Towering Smoke!
      this.sound.playJetAlarm();
      if (v.patrolAir || v.worldY > 12) {
        v.crashState = 'burning';
        v.crashTimer = 0;
        this.vfx?.addBurningSmoke(v.worldX, v.worldY, v.worldZ, true, true, 20);
      } else {
        v.crashState = 'crashed';
        this.vfx?.stampJetSkidTrench(v.worldX, v.worldY, v.worldZ, v.yaw);
        this.vfx?.addBurningSmoke(v.worldX, v.worldY + 0.8, v.worldZ, true, true, 55);
        this.destruction.triggerExplosion(gPos, 320, 16, this.originX, this.originZ);
        this.darkenVehicleWreck(v.mesh, 0.2);
      }
    } else {
      // Cars / MRAPs / Pickups / Trucks / 6x6 Armored Hulk: fireball + sagging charred chassis + black smoke
      this.sound.playExplosion(true);
      this.sound.playMetalCrash(0.95);
      v.mesh.rotation.z = 0.14;
      v.mesh.rotation.x = 0.08;
      this.darkenVehicleWreck(v.mesh, 0.22);
      this.vfx?.addBurningSmoke(v.worldX, v.worldY + 1.1, v.worldZ, v.isEnemy6x6 || v.kind === 'truck', true, 42);
      this.destruction.triggerExplosion(gPos, 200, 10, this.originX, this.originZ);
    }
    this.emitSnapshot();
  }

  private darkenVehicleWreck(root: THREE.Object3D, mult: number): void {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material = obj.material.clone();
        obj.material.color.multiplyScalar(mult);
        obj.material.roughness = 0.96;
        obj.material.metalness = 0.2;
      }
    });
  }

  private updateAiAndSupport(dt: number): void {
    // 1. Update live tactical drone manual FPV flight, rotors, blur discs, nav LEDs & audio
    for (const st of this.supportStations) {
      if (st.droneRig && st.kind === 'drone') {
        const inFpv = this.droneCameraActive && this.tabletOpen;
        st.droneRig.group.visible = !inFpv;
        const spin = this.droneActive ? dt * 42 : dt * 1.4;
        for (const r of st.droneRig.rotors) r.rotation.y += spin;
        for (const bd of st.droneRig.rotorBlurDiscs) bd.visible = this.droneActive;
        const blink = Math.sin(this.elapsed * 8.0) > 0.25 ? 2.6 : 0.35;
        for (const m of st.droneRig.navLedMats) m.emissiveIntensity = this.droneActive ? blink : 0.85;

        if (this.droneActive) {
          if (this.droneTakeoffPhase === 'rolling') {
            // Smooth runway rolling takeoff before handing full cruise flight to the pilot
            const gY = sampleDriveSurfaceHeight(this.droneWorldX, this.droneWorldZ).y;
            const out = stepDroneTakeoffRoll({
              phase: this.droneTakeoffPhase,
              groundSpeed: this.droneGroundSpeed,
              altitudeAboveGround: Math.max(0, this.droneWorldY - gY),
              targetCruiseAlt: 34,
              dt,
            });
            this.droneTakeoffPhase = out.phase;
            this.droneGroundSpeed = out.groundSpeed;
            this.droneWorldX += -Math.sin(this.droneYaw) * out.forwardDistDelta;
            this.droneWorldZ += -Math.cos(this.droneYaw) * out.forwardDistDelta;
            this.droneWorldY = sampleDriveSurfaceHeight(this.droneWorldX, this.droneWorldZ).y + out.altitudeAboveGround;
            this.dronePitchBank = THREE.MathUtils.damp(this.dronePitchBank, out.pitchRad, 5, dt);
            this.droneRollBank = THREE.MathUtils.damp(this.droneRollBank, 0, 7, dt);
            this.droneSpeedKmh = out.groundSpeed * 3.6;
            this.sound.updateDroneAudio(true, 0.72 + (out.groundSpeed / 28) * 0.25);
          } else if (this.droneCameraActive && this.tabletOpen) {
            const kbFwd = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
            const kbRight = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
            const kbClimb = (this.keys.has('Space') || this.keys.has('KeyE') ? 1 : 0) - (this.keys.has('ShiftLeft') || this.keys.has('KeyQ') ? 1 : 0);

            const inFwd = Math.max(-1, Math.min(1, kbFwd + this.droneTouchMove.y));
            const inRight = Math.max(-1, Math.min(1, kbRight + this.droneTouchMove.x));
            const inClimb = Math.max(-1, Math.min(1, kbClimb + this.droneTouchClimb));

            const maxSpd = 38.0;
            const fwdX = -Math.sin(this.droneYaw);
            const fwdZ = -Math.cos(this.droneYaw);
            const rightX = Math.cos(this.droneYaw);
            const rightZ = -Math.sin(this.droneYaw);
            const tvx = (fwdX * inFwd + rightX * inRight) * maxSpd;
            const tvz = (fwdZ * inFwd + rightZ * inRight) * maxSpd;
            const tvy = inClimb * 18.0;

            this.droneVelX = THREE.MathUtils.damp(this.droneVelX, tvx, 4.5, dt);
            this.droneVelZ = THREE.MathUtils.damp(this.droneVelZ, tvz, 4.5, dt);
            this.droneVelY = THREE.MathUtils.damp(this.droneVelY, tvy, 5.2, dt);

            this.droneWorldX = THREE.MathUtils.clamp(this.droneWorldX + this.droneVelX * dt, -7200, 7200);
            this.droneWorldZ = THREE.MathUtils.clamp(this.droneWorldZ + this.droneVelZ * dt, -3800, 3800);
            const gY = getGroundHeight(this.droneWorldX, this.droneWorldZ);
            this.droneWorldY = THREE.MathUtils.clamp(this.droneWorldY + this.droneVelY * dt, gY + 2.0, gY + 260.0);

            this.dronePitchBank = THREE.MathUtils.damp(this.dronePitchBank, -inFwd * 0.22, 6, dt);
            this.droneRollBank = THREE.MathUtils.damp(this.droneRollBank, -inRight * 0.26, 6, dt);
            this.droneSpeedKmh = Math.hypot(this.droneVelX, this.droneVelZ) * 3.6;
            const distPad = Math.hypot(this.droneWorldX - this.dronePadX, this.droneWorldZ - this.dronePadZ);
            this.droneSignalPct = Math.max(22, Math.min(100, 100 - Math.max(0, distPad - 2400) / 72));
            this.sound.updateDroneAudio(true, Math.min(1, 0.35 + Math.hypot(inFwd, inRight, inClimb) * 0.65));
          } else {
            this.droneSpeedKmh = THREE.MathUtils.damp(this.droneSpeedKmh, 0, 5, dt);
            this.sound.updateDroneAudio(false, 0);
          }
          st.droneRig.group.position.set(this.droneWorldX, this.droneWorldY, this.droneWorldZ);
          st.droneRig.group.rotation.order = 'YXZ';
          st.droneRig.group.rotation.set(this.dronePitchBank, this.droneYaw, this.droneRollBank);
          if (st.droneRig.gimbalPivot) {
            st.droneRig.gimbalPivot.rotation.x = Math.max(-0.9, Math.min(0.3, this.droneGimbalPitch));
          }
        }
      }
    }

    // 2. Update burning/spiraling fighter jets -> crash fireball + dark burning skid trench!
    for (const v of this.vehicles) {
      if (v.kind !== 'jet') continue;
      if (v.patrolAir && !v.destroyed && v.crashState === 'flying') {
        const t = this.elapsed * 0.14;
        v.worldX = 880 + Math.cos(t) * 520;
        v.worldZ = Math.sin(t) * 420;
        v.worldY = 140 + Math.sin(t * 2) * 18;
        v.yaw = -t;
        v.mesh.position.set(v.worldX, v.worldY, v.worldZ);
        v.mesh.rotation.set(0.06, v.yaw, 0.34);
      } else if (v.crashState === 'burning') {
        v.crashTimer = (v.crashTimer ?? 0) + dt;
        v.worldX += Math.cos(v.yaw) * 32 * dt;
        v.worldZ += Math.sin(v.yaw) * 32 * dt;
        v.worldY -= 26 * dt;
        v.yaw += dt * 1.4;
        v.roll += dt * 3.2;
        v.mesh.position.set(v.worldX, v.worldY, v.worldZ);
        v.mesh.rotation.set(-0.65, v.yaw, v.roll);
        this._tmpVec3B.set(v.worldX - this.originX, v.worldY, v.worldZ - this.originZ);
        this.destruction.spawnParticles(this._tmpVec3B, 2, 0x22201e, 4, 1.3);
        const gY = getGroundHeight(v.worldX, v.worldZ);
        if (v.worldY <= gY + 1.5) {
          v.crashState = 'crashed';
          v.worldY = gY + 0.6;
          v.mesh.position.y = v.worldY;
          this.sound.playExplosion(true);
          this.vfx?.stampJetSkidTrench(v.worldX, gY, v.worldZ, v.yaw);
          this.vfx?.addBurningSmoke(v.worldX, gY + 1.2, v.worldZ, true, true, 65);
          this._tmpVec3C.set(v.worldX, gY + 1, v.worldZ);
          this.destruction.triggerExplosion(this._tmpVec3C, 420, 18, this.originX, this.originZ);
          this.darkenVehicleWreck(v.mesh, 0.2);
        }
      }
    }

    // 3. STRICT CONVOY RULE: friendly convoy vehicle ONLY moves on explicit "convoy_follow" order behind player!
    const cv = this.convoyVehicle;
    const cvPhys = cv?.physics;
    if (this.squadOrder === 'convoy_follow' && cv && cvPhys && !cv.destroyed && cv !== this.activeVehicle) {
      const targetX = this.playerX + Math.sin(this.yaw) * 16;
      const targetZ = this.playerZ + Math.cos(this.yaw) * 16;
      const dx = targetX - cvPhys.x;
      const dz = targetZ - cvPhys.z;
      const dist = Math.hypot(dx, dz);
      const desiredYaw = Math.atan2(-dx, -dz);
      let yawErr = desiredYaw - cvPhys.yaw;
      while (yawErr > Math.PI) yawErr -= Math.PI * 2;
      while (yawErr < -Math.PI) yawErr += Math.PI * 2;
      const steer = Math.max(-1, Math.min(1, yawErr * 1.6));
      const gas = dist > 7 ? Math.min(0.82, dist / 28) : 0;
      const brake = dist <= 6 ? 0.9 : 0;
      stepVehiclePhysics(cvPhys, cv.kind === 'jet' ? 'vehicle' : cv.kind, { gas, brake, steerInput: steer, handbrake: dist <= 5, onAsphalt: true, elapsedTime: this.elapsed }, dt, this.vehicleColliders);
      cv.worldX = cvPhys.x;
      cv.worldZ = cvPhys.z;
      cv.yaw = cvPhys.yaw;
      const pose = sampleFourWheelPose(cv.worldX, cv.worldZ, cv.yaw, cv.rig!.wheelPositions.fl, cv.rig!.wheelPositions.fr, cv.rig!.wheelPositions.rl, cv.rig!.wheelPositions.rr);
      cv.worldY = pose.chassisY;
      cv.mesh.position.set(cv.worldX, cv.worldY, cv.worldZ);
      cv.mesh.rotation.y = cv.yaw;
    }

    // 4. Soldier AI (friendly squad orders + hostile patrols & bursts with crimson tracers)
    this.rebuildFootVehicleObstacles(null);
    for (let i = 0; i < this.soldiers.length; i++) {
      const s = this.soldiers[i];
      if (!s.alive || s.inVehicle) continue;
      s.fireCooldown = Math.max(0, s.fireCooldown - dt);
      let speed = 0;

      if (s.faction === 'friendly') {
        if (s.selected && (this.squadOrder === 'follow' || this.squadOrder === 'attack')) {
          const offsetAngle = (i - 2) * 0.72 + Math.PI;
          const tx = this.playerX + Math.sin(this.yaw + offsetAngle) * 6.5;
          const tz = this.playerZ + Math.cos(this.yaw + offsetAngle) * 6.5;
          const dist = Math.hypot(tx - s.worldX, tz - s.worldZ);
          if (dist > 2.4) {
            const dx = (tx - s.worldX) / dist;
            const dz = (tz - s.worldZ) / dist;
            speed = dist > 10 ? 7.8 : 4.5;
            s.worldX += dx * speed * dt;
            s.worldZ += dz * speed * dt;
            s.yaw = Math.atan2(dx, dz);
          }
        } else if (s.selected && this.squadOrder === 'guard') {
          const dist = Math.hypot(this.squadGuardX - s.worldX, this.squadGuardZ - s.worldZ);
          if (dist > 8) {
            const dx = (this.squadGuardX - s.worldX) / dist;
            const dz = (this.squadGuardZ - s.worldZ) / dist;
            speed = 4.2;
            s.worldX += dx * speed * dt;
            s.worldZ += dz * speed * dt;
            s.yaw = Math.atan2(dx, dz);
          }
        }
        // Friendly auto-engage nearby hostile soldiers
        if (s.fireCooldown <= 0) {
          const target = this.soldiers.find((e) => e.faction === 'enemy' && e.alive && Math.hypot(e.worldX - s.worldX, e.worldZ - s.worldZ) < 120);
          if (target) {
            s.fireCooldown = 0.85 + Math.random() * 0.6;
            s.yaw = Math.atan2(target.worldX - s.worldX, target.worldZ - s.worldZ);
            this._tmpVec3C.set(s.worldX, s.worldY + 1.35, s.worldZ);
            this._tmpVec3D.set(target.worldX, target.worldY + 1.15, target.worldZ);
            this.vfx?.spawnTracer(this._tmpVec3C, this._tmpVec3D, 0x7ef2ff);
            this.damageSoldier(target, 16, target.worldX - s.worldX, target.worldZ - s.worldZ, false);
          }
        }
      } else {
        // Enemy patrol & engage player / allies
        const distPlayer = Math.hypot(this.playerX - s.worldX, this.playerZ - s.worldZ);
        if (distPlayer < 130) {
          s.yaw = Math.atan2(this.playerX - s.worldX, this.playerZ - s.worldZ);
          if (s.fireCooldown <= 0 && distPlayer > 6) {
            s.fireCooldown = 1.15 + Math.random() * 0.85;
            this._tmpVec3C.set(s.worldX, s.worldY + 1.35, s.worldZ);
            this._tmpVec3D.set(
              this.playerX + (Math.random() - 0.5) * 3.5,
              this.playerY + 1.1,
              this.playerZ + (Math.random() - 0.5) * 3.5,
            );
            this.vfx?.spawnTracer(this._tmpVec3C, this._tmpVec3D, 0xff4b3a);
            if (distPlayer < 72 && Math.random() < 0.25 && this.traversal === 'foot') {
              if (this.armor > 0) this.armor = Math.max(0, this.armor - 4);
              else this.health = Math.max(10, this.health - 4);
            }
          }
        } else {
          // Calm patrol loop around home post
          s.patrolPhase += dt * 0.55;
          const tx = s.homeX + Math.cos(s.patrolPhase) * 9;
          const tz = s.homeZ + Math.sin(s.patrolPhase) * 9;
          const dx = tx - s.worldX;
          const dz = tz - s.worldZ;
          const d = Math.hypot(dx, dz) || 1;
          speed = 2.2;
          s.worldX += (dx / d) * speed * dt;
          s.worldZ += (dz / d) * speed * dt;
          s.yaw = Math.atan2(dx, dz);
        }
      }

      // Keep AI soldiers solidly outside all parked vehicles (never clip through cars/MRAPs/tanks!)
      if (this._footVehiclesBuf.length > 0) {
        const aiCol = resolveFootVehicleCollisions(s.worldX, s.worldZ, 0.45, this._footVehiclesBuf, this._footVehicleOut);
        s.worldX = aiCol.x;
        s.worldZ = aiCol.z;
      }

      s.worldY = sampleDriveSurfaceHeight(s.worldX, s.worldZ).y;
      s.rig.root.position.set(s.worldX, s.worldY, s.worldZ);
      s.rig.root.rotation.y = s.yaw;
      animateSoldierRig(s.rig, {
        speedMps: speed,
        maxRunSpeed: 8.0,
        crouching: false,
        grounded: true,
        ads: false,
        weaponId: 'rifle',
        pitchRad: 0,
        recoil01: 0,
        elapsedSec: this.elapsed + i * 0.7,
        firstPersonHideHead: false,
        sprinting: speed > 4.6,
      });
    }

    // Periodically cache unit dots for Tablet Strike Map (zero React thrash)
    this.aiTickAccum += dt;
    if (this.aiTickAccum >= 0.45) {
      this.aiTickAccum = 0;
      const list: TabletUnitMarker[] = [];
      for (const s of this.soldiers) {
        if (!s.alive) continue;
        list.push({ x: s.worldX, z: s.worldZ, faction: s.faction, kind: 'soldier' });
      }
      for (const v of this.vehicles) {
        if (v.destroyed || v.faction === 'neutral') continue;
        list.push({
          x: v.worldX,
          z: v.worldZ,
          faction: v.faction,
          kind: v.kind === 'tank' ? 'tank' : v.kind === 'jet' ? 'jet' : 'vehicle',
        });
      }
      this._lastUnitsSnapshot = list;
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (typeof window !== 'undefined') {
      delete (window as unknown as Record<string, unknown>).__gedarifVerify;
    }
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    if (this.backgroundTimerId) window.clearTimeout(this.backgroundTimerId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleBlur);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.resizeObserver?.disconnect();
    window.removeEventListener('orientationchange', this.handleOrientationChange);
    this.sound.dispose();
    this.vfx?.dispose();
    this.cockpit?.dispose();
    this.destruction?.dispose();
    this.tireTracks?.dispose();
    for (const r of this.reflectors) r.dispose();
    this.reflectors.length = 0;
    this.reflectorMeta.length = 0;
    this.volumetricShaders.length = 0;
    this.searchlightPivots.length = 0;
    this.skylightMats.length = 0;
    this.mobileReflectionFallbacks.length = 0;
    this.texPack?.dispose();
    this.soldierRig?.dispose();
    disposeSharedMrapTextures();
    this.envRenderTarget?.dispose();
    this.pmremGen?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
