import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Pause, BatteryCharging, Settings, Rocket, Crosshair, Video, Users } from 'lucide-react';
import { AlQadarifEngine, HudSnapshot } from './game/engine';
import { lockLandscapeFullscreen } from './game/orientation';
import {
  ARABIC_LABELS,
  formatDistanceArabic,
  formatEtaArabic,
  GraphicsQuality,
  INITIAL_SPAWN,
  TimeOfDay,
  WEAPON_ORDER,
  WEAPONS,
} from './game/worldLayout';
import { Minimap } from './components/Minimap';
import { FullMapOverlay } from './components/FullMapOverlay';
import { TouchControls } from './components/TouchControls';
import { VehicleHud } from './components/VehicleHud';
import { TankHud } from './components/TankHud';
import { StrikeTabletOverlay } from './components/StrikeTabletOverlay';
import { SquadCommandMenu } from './components/SquadCommandMenu';
import { LoadingScreen } from './components/LoadingScreen';
import { SpeedLinesOverlay } from './components/SpeedLinesOverlay';
import { ControlsEditor } from './components/ControlsEditor';
import {
  type AudioVolumes,
  type ControlMode,
  type ControlsLayoutMap,
  loadAudioVolumes,
  loadControlMode,
  loadControlsLayout,
  saveAudioVolumes,
  saveControlMode,
  saveControlsLayout,
} from './game/controlsLayout';

const DEFAULT_SNAPSHOT: HudSnapshot = {
  gameMode: 'title',
  traversal: 'foot',
  health: 100,
  armor: 100,
  weaponId: 'rifle',
  magAmmo: 30,
  reserveAmmo: 180,
  reloading: false,
  ads: false,
  thirdPerson: false,
  x: INITIAL_SPAWN.x,
  y: 0,
  z: INITIAL_SPAWN.z,
  yaw: 0,
  speedKmh: 0,
  altitudeM: 0,
  throttle: 0,
  regionAr: ARABIC_LABELS.regions.friendly,
  promptAr: null,
  notificationAr: null,
  routeTarget: null,
  routePoints: [],
  routeDistanceM: 0,
  routeEtaSpeedMps: 11,
  beaconScreen: null,
  activeElevator: null,
  nearElevatorId: null,
  teleporting: false,
  muted: false,
  timeOfDay: 'day',
  quality: 'balanced',
  vehicleGearMode: 'D',
  vehicleAutoGear: 1,
  vehicleDriveMode: 'rwd',
  vehicleRpm: 0.14,
  vehicleSteerAngle01: 0,
  vehicleGas: false,
  vehicleBrake: false,
  vehicleHandbrake: false,
  vehicleKind: 'vehicle',
  vehicleOnAsphalt: true,
  vehicleStuck: false,
  vehicleEngineRunning: false,
  hasMountedWeapon: false,
  hasNativeInterior: false,
  tankAmmo: 24,
  hitMarkerTimer: 0,
  tabletOpen: false,
  tabletSystem: 'mlrs',
  tabletAmmo: 20,
  tabletStationX: INITIAL_SPAWN.x,
  tabletStationZ: INITIAL_SPAWN.z,
  tabletUnits: [],
  droneCameraActive: false,
  droneChoiceOpen: false,
  droneThermal: false,
  droneAltM: 0,
  droneSpeedKmh: 0,
  droneYaw: -Math.PI / 2,
  droneZoom: 1,
  droneSignalPct: 100,
  droneX: INITIAL_SPAWN.x + 18,
  droneZ: INITIAL_SPAWN.z + 36,
  droneTargetDistM: 120,
  droneMissilesLeft: 4,
  droneTakeoffPhase: 'parked',
  jetAirborne: false,
  jetGearDown: true,
  jetProfile: 'f15e',
  squadMenuOpen: false,
  squadOrder: 'hold',
  squadCount: 5,
  squadMembers: [],
  nearSquad: false,
  squadSubtitleAr: null,
  enemyKills: 0,
  wantedLevel: 0,
  vehicleBoost: false,
  nearVehicle: false,
  nearJet: false,
  nearDrone: false,
  nearSupportStationKind: null,
  radioPlaying: false,
  prone: false,
  loadProgress: 10,
  loadStageAr: 'تهيئة المحرك...',
  fps: 60,
};

function detectDefaultQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'balanced';
  const isTouch = window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768;
  return isTouch ? 'mobile' : 'balanced';
}

function detectTouchOrMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const touchPts = (navigator.maxTouchPoints || 0) > 0;
  return coarse || touchPts || window.innerWidth < 768;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AlQadarifEngine | null>(null);
  const [snap, setSnap] = useState<HudSnapshot>(() => ({
    ...DEFAULT_SNAPSHOT,
    quality: detectDefaultQuality(),
  }));
  const [mapOpen, setMapOpen] = useState(false);
  const [controlsEditorOpen, setControlsEditorOpen] = useState(false);
  const [customLayout, setCustomLayout] = useState<ControlsLayoutMap>(() => loadControlsLayout());
  const [controlMode, setControlMode] = useState<ControlMode>(() => loadControlMode());
  const [audioVolumes, setAudioVolumes] = useState<AudioVolumes>(() => loadAudioVolumes());
  const [isTouchViewport, setIsTouchViewport] = useState<boolean>(() => detectTouchOrMobile());
  const [showLoader, setShowLoader] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') !== '1';
  });
  const [showFps, setShowFps] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const saved = window.localStorage.getItem('gedaref_show_fps_v1');
      return saved === null ? detectTouchOrMobile() : saved === '1';
    } catch {
      return detectTouchOrMobile();
    }
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new AlQadarifEngine(el, setSnap, detectDefaultQuality());
    engineRef.current = engine;

    if (new URLSearchParams(window.location.search).get('autostart') === '1') {
      engine.startGame();
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' && document.body.dataset.state === 'playing') {
        setMapOpen((prev) => !prev);
      } else if (e.code === 'Escape') {
        setMapOpen(false);
      }
    };
    const onResize = () => setIsTouchViewport(detectTouchOrMobile());
    const onFirstTap = () => {
      void lockLandscapeFullscreen();
    };
    // Best-effort landscape lock on mount without triggering fullscreen gesture warning
    void lockLandscapeFullscreen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.addEventListener('pointerdown', onFirstTap, { once: true, passive: true });
    window.addEventListener('touchstart', onFirstTap, { once: true, passive: true });

    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.removeEventListener('pointerdown', onFirstTap);
      window.removeEventListener('touchstart', onFirstTap);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const toggleFpsCounter = () => {
    setShowFps((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('gedaref_show_fps_v1', next ? '1' : '0');
      } catch {
        // Ignore storage errors in private mode
      }
      return next;
    });
  };

  const showTouchControls = isTouchViewport || snap.quality === 'mobile';
  const weapon = WEAPONS[snap.weaponId];
  const headingDeg = Math.round((((-snap.yaw * 180) / Math.PI) % 360 + 360) % 360);

  return (
    <div dir="rtl" className="relative h-dvh w-dvw overflow-hidden bg-[#14100c] text-[#f5efe6] touch-none">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={mountRef}
        data-testid="game-canvas-mount"
        className="fixed inset-0 z-0 h-full w-full touch-none"
        style={
          snap.tabletOpen && snap.droneCameraActive && snap.droneThermal
            ? { filter: 'grayscale(1) sepia(0.32) contrast(1.42) brightness(1.06)' }
            : undefined
        }
      />

      {/* High-speed peripheral radial motion lines (> 65 km/h) */}
      <SpeedLinesOverlay speedKmh={snap.speedKmh} active={snap.gameMode === 'playing' && snap.traversal === 'vehicle'} />

      {/* Reference-matched golden-hour Loading Screen (0% -> 100%) */}
      <LoadingScreen
        visible={showLoader}
        progress={snap.loadProgress}
        stageAr={snap.loadStageAr}
        onComplete={() => setShowLoader(false)}
      />

      {/* ================= TITLE SCREEN (Live Sweeping 3D Camera Behind) ================= */}
      {snap.gameMode === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-6 sm:p-10">
          {/* Calm right-side negative-space lockup with bespoke inline SVG crest */}
          <div className="pointer-events-auto mr-0 flex max-w-xl flex-col items-start gap-5 rounded-2xl bg-gradient-to-l from-[#120e0a]/75 via-[#120e0a]/35 to-transparent p-5 sm:p-6">
            <div className="flex items-center gap-3.5">
              <svg viewBox="0 0 64 64" className="h-14 w-14 shrink-0 drop-shadow-[0_4px_14px_rgba(0,0,0,0.75)]" aria-hidden="true">
                <polygon points="32,4 58,18 58,46 32,60 6,46 6,18" fill="#1b1610" stroke="#e5b869" strokeWidth="3" />
                <polygon points="32,12 50,22 50,42 32,52 14,42 14,22" fill="none" stroke="#22c5a6" strokeWidth="1.5" strokeOpacity="0.7" />
                <path d="M32 16 L36 28 L49 28 L38.5 36 L42.5 48 L32 40.5 L21.5 48 L25.5 36 L15 28 L28 28 Z" fill="#e5b869" />
              </svg>
              <h1 className="hud-stroke whitespace-nowrap text-3xl font-black tracking-tight text-[#fff5e2] sm:text-5xl">
                {ARABIC_LABELS.title}
              </h1>
            </div>

            <button
              type="button"
              data-start="true"
              onClick={() => {
                void lockLandscapeFullscreen();
                engineRef.current?.startGame();
              }}
              className="rounded-xl border-2 border-[#f5d287] bg-[#c27b26] px-8 py-3.5 text-lg font-black text-[#120d08] shadow-[0_8px_28px_rgba(0,0,0,0.55)] transition-transform hover:bg-[#d88f32] active:scale-95"
            >
              {ARABIC_LABELS.start}
            </button>

            {/* Compact Arabic Time-of-Day & Quality Selectors */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="tactical-panel flex items-center gap-1 rounded-lg p-1">
                {(['day', 'dusk', 'night'] as TimeOfDay[]).map((tod) => (
                  <button
                    key={tod}
                    type="button"
                    onClick={() => engineRef.current?.applyTimeOfDay(tod)}
                    className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                      snap.timeOfDay === tod ? 'bg-[#e5b869] text-[#14100c]' : 'text-[#e5d9c5] hover:bg-white/10'
                    }`}
                  >
                    {ARABIC_LABELS.timeOfDay[tod]}
                  </button>
                ))}
              </div>
              <div className="tactical-panel flex items-center gap-1 rounded-lg p-1">
                {(['ultra', 'balanced', 'mobile'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => engineRef.current?.applyQuality(q)}
                    className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                      snap.quality === q ? 'bg-[#22c5a6] text-[#091a17]' : 'text-[#e5d9c5] hover:bg-white/10'
                    }`}
                  >
                    {ARABIC_LABELS.quality[q]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Single flat borderless control hint line */}
          <div className="hud-stroke text-center text-xs font-bold text-[#efe4d0]/90 sm:text-sm">
            تحرك بالأسهم · إطلاق بالماوس · 1 قبضة · 2 مسدس · 3 رشاش · 4 بازوكا · تفاعل · خريطة · إيقاف مؤقت
          </div>
        </div>
      )}

      {/* ================= ACTIVE PLAYING HUD ================= */}
      {snap.gameMode === 'playing' && !snap.droneCameraActive && (
        <>
          <div className="pointer-events-none fixed inset-0 z-20">
            {/* Top-Left Circular Radar Minimap (matches BOTH On-Foot PUBG & Driving CPM references) */}
            <Minimap
              playerX={snap.x}
              playerZ={snap.z}
              yaw={snap.yaw}
              health={snap.health}
              armor={snap.armor}
              speedKmh={snap.speedKmh}
              isDriving={snap.traversal === 'vehicle'}
              wantedLevel={snap.wantedLevel}
              routePoints={snap.routePoints}
              onOpenFullMap={() => setMapOpen(true)}
            />

            {/* Top-Center PUBG-Style Compass Degree Strip + Arabic Region Label (hidden while driving so VehicleHud tutorial pill stays clean) */}
            {snap.traversal !== 'vehicle' && (
            <div className="hud-stroke fixed left-1/2 top-2.5 flex -translate-x-1/2 flex-col items-center gap-0.5">
              <div
                dir="ltr"
                className="flex items-center gap-2 rounded-full border border-white/20 bg-slate-950/35 px-3 py-0.5 text-[11px] font-bold tracking-wider text-white/95 tabular-nums sm:gap-3 sm:text-xs"
              >
                <span className="opacity-55">{(headingDeg + 330) % 360}</span>
                <span className="opacity-75">N</span>
                <span className="rounded bg-amber-400/25 px-1.5 font-black text-amber-200">{headingDeg}°</span>
                <span className="opacity-75">E</span>
                <span className="opacity-55">{(headingDeg + 30) % 360}</span>
              </div>
              <div className="text-xs font-black text-[#fff5e2] sm:text-sm">{snap.regionAr}</div>
              {snap.routeTarget && (
                <div className="pointer-events-auto mt-0.5 flex flex-wrap items-center gap-1.5 rounded-lg bg-black/65 px-2.5 py-0.5 text-[11px] font-bold text-[#38bdf8] tabular-nums">
                  <span>{snap.routeTarget.labelAr}</span>
                  <span>·</span>
                  <span>{formatDistanceArabic(snap.routeDistanceM)}</span>
                  <span>·</span>
                  <span>{formatEtaArabic(snap.routeDistanceM, snap.routeEtaSpeedMps)}</span>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.clearRoute()}
                    className="mr-1 text-[#fca5a5] underline"
                  >
                    {ARABIC_LABELS.map.clearRoute}
                  </button>
                </div>
              )}
            </div>
            )}

            {/* Top-Right PUBG Reference Utility & Weapon/Battery Cards (hidden while driving — VehicleHud renders top-right icons) */}
            {snap.traversal !== 'vehicle' && (
              <div dir="ltr" className="pointer-events-auto fixed right-3 top-2.5 flex flex-col items-end gap-1.5 sm:right-4">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.toggleMute();
                    }}
                    aria-label="الصوت"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white/35 bg-slate-950/55 text-white"
                  >
                    {snap.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.togglePause();
                    }}
                    aria-label="الإعدادات"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white/35 bg-slate-950/55 text-white"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.togglePause();
                    }}
                    aria-label={ARABIC_LABELS.pause}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white/35 bg-slate-950/55 text-white"
                  >
                    <Pause className="h-4 w-4" />
                  </button>
                </div>

                {/* Active Weapon Card + Glowing Green Drone Battery */}
                <div className="flex items-center gap-1.5 rounded-lg border border-white/35 bg-slate-950/58 px-2.5 py-1 text-white shadow tabular-nums">
                  <span className="text-xs font-black text-amber-200">{weapon.nameAr}</span>
                  {snap.weaponId !== 'fists' && (
                    <span className="text-sm font-black">
                      {snap.reloading ? '...' : snap.magAmmo}
                      <span className="text-[10px] font-bold text-white/65">/{snap.reserveAmmo}</span>
                    </span>
                  )}
                  <BatteryCharging className="h-4 w-4 text-emerald-400" />
                </div>
                {snap.weaponId !== 'fists' && (
                  <div className="h-1.5 w-28 overflow-hidden rounded-full bg-black/60">
                    <div
                      className="h-full bg-white"
                      style={{ width: `${Math.max(0, Math.min(100, (snap.magAmmo / Math.max(1, WEAPONS[snap.weaponId].magSize)) * 100))}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Center Tactical Crosshair + Hit Marker */}
            {snap.traversal === 'foot' && !snap.tabletOpen && (
              <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                <svg viewBox="0 0 32 32" className="h-7 w-7 opacity-90" aria-hidden="true">
                  <line x1="16" y1="3" x2="16" y2="11" stroke="#f5efe6" strokeWidth="2" />
                  <line x1="16" y1="21" x2="16" y2="29" stroke="#f5efe6" strokeWidth="2" />
                  <line x1="3" y1="16" x2="11" y2="16" stroke="#f5efe6" strokeWidth="2" />
                  <line x1="21" y1="16" x2="29" y2="16" stroke="#f5efe6" strokeWidth="2" />
                  <circle cx="16" cy="16" r="1.5" fill="#e5b869" />
                  {snap.hitMarkerTimer > 0 && (
                    <>
                      <line x1="6" y1="6" x2="12" y2="12" stroke="#ef4444" strokeWidth="2.4" />
                      <line x1="26" y1="6" x2="20" y2="12" stroke="#ef4444" strokeWidth="2.4" />
                      <line x1="6" y1="26" x2="12" y2="20" stroke="#ef4444" strokeWidth="2.4" />
                      <line x1="26" y1="26" x2="20" y2="20" stroke="#ef4444" strokeWidth="2.4" />
                    </>
                  )}
                </svg>
              </div>
            )}

            {/* Friendly AI Squad Radio Subtitle Banner */}
            {snap.squadSubtitleAr && (
              <div
                className={`fixed inset-x-0 z-30 flex justify-center px-4 ${
                  snap.traversal === 'vehicle' ? 'top-[76px]' : 'bottom-20'
                }`}
              >
                <div className="rounded-lg border border-cyan-400/50 bg-stone-950/88 px-4 py-1 text-center text-xs font-extrabold text-cyan-200 shadow-lg sm:text-sm">
                  {snap.squadSubtitleAr}
                </div>
              </div>
            )}

            {/* Projected In-World High Overhead GPS Beacon Distance Badge */}
            {snap.beaconScreen && snap.routeTarget && (
              <div
                className="fixed flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5"
                style={{
                  left: `${snap.beaconScreen.x * 100}%`,
                  top: `${snap.beaconScreen.y * 100}%`,
                }}
              >
                <div className="rounded-md border border-[#38bdf8]/65 bg-[#0a141d]/82 px-2.5 py-0.5 text-[11px] font-black text-[#7dd3fc] shadow-md tabular-nums">
                  {formatDistanceArabic(snap.routeDistanceM)}
                </div>
                <div className="h-0 w-0 border-x-[5px] border-t-[6px] border-x-transparent border-t-[#38bdf8]" />
              </div>
            )}

            {/* Prominent Clickable Support Station Button ("استخدام قاذفة الصواريخ" / المدفعية / المسيرة) */}
            {snap.traversal === 'foot' && !snap.tabletOpen && snap.nearSupportStationKind && (
              <button
                type="button"
                data-testid={
                  snap.nearSupportStationKind === 'mlrs'
                    ? 'use-mlrs-btn'
                    : snap.nearSupportStationKind === 'howitzer'
                      ? 'use-howitzer-btn'
                      : 'use-drone-btn'
                }
                onPointerDown={(e) => {
                  e.stopPropagation();
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  engineRef.current?.openNearestSupportStation();
                }}
                className={`pointer-events-auto fixed left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border-2 border-amber-300 bg-red-700/95 px-5 py-2.5 text-sm font-black text-white shadow-[0_8px_24px_rgba(0,0,0,0.65)] transition-transform active:scale-95 ${
                  showTouchControls ? 'bottom-32 sm:bottom-36' : 'bottom-20'
                }`}
              >
                {snap.nearSupportStationKind === 'mlrs' ? (
                  <Rocket className="h-5 w-5 text-amber-200" />
                ) : snap.nearSupportStationKind === 'howitzer' ? (
                  <Crosshair className="h-5 w-5 text-amber-200" />
                ) : (
                  <Video className="h-5 w-5 text-emerald-200" />
                )}
                <span>
                  {snap.nearSupportStationKind === 'mlrs'
                    ? 'استخدام قاذفة الصواريخ'
                    : snap.nearSupportStationKind === 'howitzer'
                      ? 'استخدام المدفعية'
                      : 'تشغيل المسيرة'}
                </span>
              </button>
            )}

            {/* Clickable Contextual Arabic Interaction Prompt (for doors, elevators, ammo crates, squad & vehicles) */}
            {snap.promptAr && snap.traversal !== 'vehicle' && !snap.nearSupportStationKind && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  engineRef.current?.triggerInteract();
                }}
                className={`pointer-events-auto fixed left-1/2 z-30 -translate-x-1/2 rounded-lg border border-[#f5d287]/75 bg-[#14100c]/92 px-4 py-2 text-sm font-black text-[#fff5e2] shadow-xl active:scale-95 ${
                  showTouchControls ? 'bottom-32 sm:bottom-36' : 'bottom-20'
                }`}
              >
                {snap.promptAr}
              </button>
            )}

            {/* Squad Command Button ("قيادة / انضمام") when standing near friendly soldiers */}
            {snap.traversal === 'foot' && snap.nearSquad && !snap.tabletOpen && !snap.squadMenuOpen && !mapOpen && (
              <button
                type="button"
                data-testid="squad-command-btn"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  engineRef.current?.openSquadMenu();
                }}
                className={`pointer-events-auto fixed left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border-2 border-emerald-400/80 bg-[#0d241b]/95 px-4 py-2 text-xs font-black text-emerald-100 shadow-[0_8px_24px_rgba(16,185,129,0.35)] active:scale-95 sm:text-sm ${
                  showTouchControls ? 'bottom-44 sm:bottom-48' : 'bottom-32'
                }`}
              >
                <Users className="h-4 w-4 text-emerald-300" />
                <span>قيادة / انضمام</span>
              </button>
            )}

            {/* Notification Toast */}
            {snap.notificationAr && (
              <div
                className={`fixed left-1/2 -translate-x-1/2 rounded-lg bg-[#22c5a6] px-4 py-1 text-xs font-black text-[#081916] shadow-lg ${
                  snap.traversal === 'vehicle' ? 'top-[46px]' : 'top-[62px] sm:top-[66px]'
                }`}
              >
                {snap.notificationAr}
              </div>
            )}

            {/* Aircraft Speed & Altitude Telemetry (vehicle has its own VehicleHud speedometer!) */}
            {snap.traversal === 'jet' && (
              <div className="tactical-panel fixed bottom-5 left-1/2 hidden -translate-x-1/2 items-center gap-6 rounded-xl px-5 py-2.5 tabular-nums sm:flex">
                <div className="text-center">
                  <div className="text-xl font-black text-[#5eead4]">
                    {snap.speedKmh} <span className="text-xs">{ARABIC_LABELS.hud.speedUnit}</span>
                  </div>
                </div>
                {snap.traversal === 'jet' && (
                  <>
                    <div className="text-center">
                      <div className="text-[10px] font-bold text-[#c8bba4]">{ARABIC_LABELS.hud.altitude}</div>
                      <div className="text-xl font-black text-[#f5d287]">
                        {snap.altitudeM} <span className="text-xs">{ARABIC_LABELS.hud.meterUnit}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.ejectParachute()}
                      className="pointer-events-auto rounded-lg bg-[#38bdf8] px-3 py-1.5 text-xs font-black text-[#081722]"
                    >
                      {ARABIC_LABELS.touch.parachute}
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Minimal Desktop Weapon Slot Switcher (ammo & weapon name live in top-right; health/armor live under top-left radar) */}
            {!showTouchControls && snap.traversal !== 'vehicle' && (
              <div className="pointer-events-auto fixed bottom-4 left-4 flex gap-1.5 rounded-xl border border-white/20 bg-slate-950/55 p-1.5 shadow-lg">
                {WEAPON_ORDER.map((wid, i) => (
                  <button
                    key={wid}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.switchWeapon(wid);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-black transition ${
                      snap.weaponId === wid ? 'bg-[#e5b869] text-[#14100c]' : 'bg-white/10 text-[#e0d3be] hover:bg-white/20'
                    }`}
                  >
                    {i + 1} · {WEAPONS[wid].nameAr}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mobile / Touch Icon Controls (PUBG Mobile Reference Layout) */}
          <TouchControls
            visible={showTouchControls && snap.traversal !== 'vehicle'}
            traversal={snap.traversal}
            nearElevator={Boolean(snap.nearElevatorId)}
            nearVehicle={snap.nearVehicle}
            nearJet={snap.nearJet}
            nearDrone={snap.nearDrone}
            weaponId={snap.weaponId}
            prone={snap.prone}
            onMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
            onLook={(dx, dy) => engineRef.current?.applyLookDelta(dx, dy)}
            onFireChange={(f) => engineRef.current?.setTouchFire(f)}
            onAdsToggle={() => engineRef.current?.setAds(!snap.ads)}
            onReload={() => engineRef.current?.startReload()}
            onSwitchWeapon={(wid) => {
              if (wid) engineRef.current?.switchWeapon(wid);
              else engineRef.current?.cycleWeapon();
            }}
            onJump={() => engineRef.current?.touchJump()}
            onCrouch={() => engineRef.current?.touchCrouch()}
            onProne={() => engineRef.current?.toggleProne()}
            onInteract={() => engineRef.current?.boardNearestVehicleOrSteal()}
            onOpenElevator={() => engineRef.current?.openElevatorPanel()}
            onBoardJet={() => engineRef.current?.touchBoardJet()}
            onOpenDrone={() => engineRef.current?.openDroneFpvDirect()}
            onTogglePerspective={() => engineRef.current?.togglePerspective()}
            onThrottle={(d) => engineRef.current?.touchThrottle(d)}
            onThrottleHold={(d) => engineRef.current?.setJetThrottleHold(d)}
            jetAirborne={snap.jetAirborne}
            jetGearDown={snap.jetGearDown}
            onToggleGear={() => engineRef.current?.toggleJetGear()}
            onMissile={() => engineRef.current?.fireJetMissile()}
            onParachute={() => engineRef.current?.ejectParachute()}
          />

          {/* Arabic RTL Ground Vehicle / Main Battle Tank Controls */}
          {snap.traversal === 'vehicle' && snap.vehicleKind === 'tank' && (
            <TankHud
              speedKmh={snap.speedKmh}
              ammo={snap.tankAmmo}
              onAsphalt={snap.vehicleOnAsphalt}
              thirdPerson={snap.thirdPerson}
              engineRunning={snap.vehicleEngineRunning}
              onToggleEngine={() => engineRef.current?.toggleVehicleEngine()}
              onMoveInput={(fwd, turn, strafe) => engineRef.current?.setTankInput(fwd, turn, strafe)}
              onTurretLook={(dx, dy) => engineRef.current?.applyTankTurretLook(dx, dy)}
              onFireCannon={() => engineRef.current?.fireTankCannon()}
              onToggleCamera={() => engineRef.current?.togglePerspective()}
              onExit={() => engineRef.current?.triggerInteract()}
            />
          )}
          {snap.traversal === 'vehicle' && snap.vehicleKind !== 'tank' && (
            <VehicleHud
              speedKmh={snap.speedKmh}
              rpm01={snap.vehicleRpm}
              gearMode={snap.vehicleGearMode}
              autoGear={snap.vehicleAutoGear}
              driveMode={snap.vehicleDriveMode}
              steerAngle01={snap.vehicleSteerAngle01}
              gasActive={snap.vehicleGas}
              brakeActive={snap.vehicleBrake}
              handbrakeActive={snap.vehicleHandbrake}
              boostActive={snap.vehicleBoost}
              radioPlaying={snap.radioPlaying}
              vehicleKind={snap.vehicleKind}
              onAsphalt={snap.vehicleOnAsphalt}
              vehicleStuck={snap.vehicleStuck}
              engineRunning={snap.vehicleEngineRunning}
              onToggleEngine={() => engineRef.current?.toggleVehicleEngine()}
              controlMode={controlMode}
              thirdPerson={snap.thirdPerson}
              playerX={snap.x}
              playerZ={snap.z}
              playerYaw={snap.yaw}
              routePoints={snap.routePoints}
              customLayout={customLayout}
              onSteer={(v) => engineRef.current?.setVehicleSteer(v)}
              onPedals={(g, b) => engineRef.current?.setVehiclePedals(g, b)}
              onHandbrake={(h) => engineRef.current?.setVehicleHandbrake(h)}
              onBoost={(b) => engineRef.current?.setVehicleBoost(b)}
              onSetGear={(g) => engineRef.current?.setVehicleGear(g)}
              onToggleDriveMode={() => engineRef.current?.toggleVehicleDriveMode()}
              onHorn={(h) => engineRef.current?.setVehicleHorn(h)}
              onToggleCamera={() => engineRef.current?.togglePerspective()}
              onToggleRadio={() => engineRef.current?.toggleRadio()}
              muted={snap.muted}
              onToggleMute={() => engineRef.current?.toggleMute()}
              onPause={() => engineRef.current?.togglePause()}
              onExit={() => engineRef.current?.triggerInteract()}
              hasMountedWeapon={snap.hasMountedWeapon}
              hideDashboard={snap.hasNativeInterior}
              onFireWeapon={(active) => engineRef.current?.setVehicleWeaponFiring(active)}
            />
          )}
        </>
      )}

      {/* ================= FRIENDLY AI SQUAD COMMAND MENU ================= */}
      <SquadCommandMenu
        open={snap.squadMenuOpen}
        squadCount={snap.squadCount}
        activeOrder={snap.squadOrder}
        members={snap.squadMembers}
        onToggleMember={(id) => engineRef.current?.toggleSquadMember(id)}
        onToggleAll={(selected) => engineRef.current?.setAllSquadSelected(selected)}
        onSelectOrder={(order) => engineRef.current?.setSquadOrder(order)}
        onClose={() => engineRef.current?.closeSquadMenu()}
      />

      {/* ================= MILITARY TABLET (MLRS / HOWITZER / LIVE DRONE CAMERA) ================= */}
      <StrikeTabletOverlay
        open={snap.tabletOpen}
        system={snap.tabletSystem}
        ammo={snap.tabletAmmo}
        stationX={snap.tabletStationX}
        stationZ={snap.tabletStationZ}
        playerX={snap.x}
        playerZ={snap.z}
        units={snap.tabletUnits}
        droneChoiceOpen={snap.droneChoiceOpen}
        droneCameraActive={snap.droneCameraActive}
        droneThermal={snap.droneThermal}
        droneAltM={snap.droneAltM}
        droneSpeedKmh={snap.droneSpeedKmh}
        droneYaw={snap.droneYaw}
        droneZoom={snap.droneZoom}
        droneSignalPct={snap.droneSignalPct}
        droneX={snap.droneX}
        droneZ={snap.droneZ}
        droneTargetDistM={snap.droneTargetDistM}
        droneMissilesLeft={snap.droneMissilesLeft}
        onSelectDroneMode={(mode) => engineRef.current?.selectDroneMode(mode)}
        onExecuteStrike={(wx, wz) => engineRef.current?.executeTabletStrike(wx, wz)}
        onToggleDroneCamera={() => engineRef.current?.toggleDroneCamera()}
        onToggleThermal={() => engineRef.current?.toggleDroneThermal()}
        onCycleDroneZoom={() => engineRef.current?.cycleDroneZoom()}
        onDroneMove={(x, y) => engineRef.current?.setDroneMove(x, y)}
        onDroneClimb={(dir) => engineRef.current?.setDroneClimb(dir)}
        onDroneLook={(dx, dy) => engineRef.current?.applyDroneLook(dx, dy)}
        onFireDroneMissile={() => engineRef.current?.fireDroneMissile()}
        onClose={() => engineRef.current?.closeTablet()}
      />

      {/* ================= ELEVATOR ARABIC FLOOR KEYPAD MODAL ================= */}
      {snap.activeElevator && (
        <div
          dir="rtl"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-label={ARABIC_LABELS.elevator.title}
        >
          <div className="tactical-panel w-full max-w-xs space-y-4 rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-[#f5d287]">
                {ARABIC_LABELS.elevator.title} · {snap.activeElevator.buildingNameAr}
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {snap.activeElevator.floorLabelsAr.map((lbl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => engineRef.current?.selectElevatorFloor(idx)}
                  className={`rounded-lg py-2.5 text-sm font-black transition-transform active:scale-95 ${
                    snap.activeElevator?.currentFloor === idx
                      ? 'bg-[#22c5a6] text-[#081a17]'
                      : 'tactical-button text-[#f5efe6]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.closeElevatorPanel()}
              className="tactical-button w-full rounded-lg py-2 text-xs font-bold text-[#fca5a5]"
            >
              {ARABIC_LABELS.elevator.close}
            </button>
          </div>
        </div>
      )}

      {/* ================= FULL-SCREEN 120 KM² INTERACTIVE MAP ================= */}
      <FullMapOverlay
        open={mapOpen}
        playerX={snap.x}
        playerZ={snap.z}
        routeTarget={snap.routeTarget}
        routePoints={snap.routePoints}
        routeDistanceM={snap.routeDistanceM}
        routeEtaSpeedMps={snap.routeEtaSpeedMps}
        onClose={() => setMapOpen(false)}
        onPlotRoute={(x, z, labelAr) => engineRef.current?.setRouteTarget(x, z, labelAr)}
        onClearRoute={() => engineRef.current?.clearRoute()}
        onFastTravel={(x, z, labelAr) => engineRef.current?.teleportTo(x, z, labelAr)}
      />

      {/* ================= PAUSE MODAL ================= */}
      {snap.gameMode === 'paused' && (
        <div dir="rtl" className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-2.5" role="dialog" aria-label={ARABIC_LABELS.pause}>
          <div className="tactical-panel max-h-[94vh] w-full max-w-2xl space-y-2.5 overflow-y-auto rounded-2xl p-3.5 text-center sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-black text-[#f5d287] sm:text-xl">{ARABIC_LABELS.pause}</h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  className="rounded-lg bg-[#22c5a6] px-4 py-1.5 text-xs font-black text-[#081a17]"
                >
                  {ARABIC_LABELS.resume}
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.redeploy()}
                  className="tactical-button rounded-lg px-3.5 py-1.5 text-xs font-bold text-[#f5efe6]"
                >
                  {ARABIC_LABELS.redeploy}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-[#d9b272]/25 pt-2.5 text-right sm:grid-cols-2">
              {/* Right Column: Time, Quality & Vehicle Controls Mode */}
              <div className="space-y-2">
                <div className="text-[11px] font-black text-[#d8cbb6]">{ARABIC_LABELS.settings}</div>
                <div className="flex gap-1">
                  {(['day', 'dusk', 'night'] as TimeOfDay[]).map((tod) => (
                    <button
                      key={tod}
                      type="button"
                      onClick={() => engineRef.current?.applyTimeOfDay(tod)}
                      className={`flex-1 rounded-md py-1.5 text-[11px] font-bold ${
                        snap.timeOfDay === tod ? 'bg-[#e5b869] text-[#14100c]' : 'bg-white/10'
                      }`}
                    >
                      {ARABIC_LABELS.timeOfDay[tod]}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1">
                  {(['ultra', 'balanced', 'mobile'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => engineRef.current?.applyQuality(q)}
                      className={`flex-1 rounded-md py-1.5 text-[11px] font-bold ${
                        snap.quality === q ? 'bg-[#22c5a6] text-[#081a17]' : 'bg-white/10'
                      }`}
                    >
                      {ARABIC_LABELS.quality[q]}
                    </button>
                  ))}
                </div>
                <div className="space-y-1 pt-0.5">
                  <div className="text-[11px] font-black text-[#d8cbb6]">إعدادات التحكم بالمركبة</div>
                  <div className="flex gap-1">
                    {(
                      [
                        ['wheel', 'دريكسون'],
                        ['buttons', 'أزرار يمين/يسار'],
                        ['tilt', 'إمالة الجهاز'],
                      ] as Array<[ControlMode, string]>
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        data-testid={`control-mode-${mode}`}
                        onClick={() => {
                          setControlMode(mode);
                          saveControlMode(mode);
                        }}
                        className={`flex-1 rounded-md py-1.5 text-[10px] font-bold ${
                          controlMode === mode ? 'bg-[#38bdf8] text-[#061824]' : 'bg-white/10 text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Left Column: All 4 Audio Volume Sliders + Buttons */}
              <div className="space-y-2">
                <div className="text-[11px] font-black text-[#d8cbb6]">إعدادات الصوت</div>
                <div className="space-y-1.5">
                  {(
                    [
                      ['master', 'الصوت العام'],
                      ['ambient', 'البيئة والرياح'],
                      ['sfx', 'الأسلحة والمؤثرات'],
                      ['vehicles', 'المركبات'],
                    ] as Array<[keyof AudioVolumes, string]>
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#e7dcc9]">
                      <span className="w-24 shrink-0">{label}</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={2}
                        data-testid={`audio-slider-${key}`}
                        value={Math.round(audioVolumes[key] * 100)}
                        onChange={(e) => {
                          const val = Number(e.target.value) / 100;
                          const next = { ...audioVolumes, [key]: val };
                          setAudioVolumes(next);
                          saveAudioVolumes(next);
                          engineRef.current?.setAudioVolumes(next);
                        }}
                        className="h-1.5 flex-1 accent-[#22c5a6]"
                      />
                      <span className="w-8 text-left font-mono text-[10px] text-[#f5d287]">
                        {Math.round(audioVolumes[key] * 100)}%
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-2 border-t border-[#d9b272]/20 pt-2">
              <button
                type="button"
                data-testid="open-controls-editor-btn"
                onClick={() => setControlsEditorOpen(true)}
                className="flex-1 rounded-lg border border-[#f5d287]/45 bg-white/10 py-1.5 text-xs font-black text-[#f5d287] hover:bg-white/20"
              >
                تخصيص الأزرار
              </button>
              <button
                type="button"
                data-testid="toggle-fps-btn"
                onClick={toggleFpsCounter}
                className={`flex-1 rounded-lg border py-1.5 text-xs font-black transition-colors ${
                  showFps
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/20 bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {showFps ? 'إخفاء الإطارات' : 'إظهار الإطارات'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= CUSTOMIZE CONTROLS DRAG-AND-DROP EDITOR ================= */}
      <ControlsEditor
        open={controlsEditorOpen}
        initialLayout={customLayout}
        onSave={(next) => {
          setCustomLayout(next);
          saveControlsLayout(next);
          setControlsEditorOpen(false);
        }}
        onClose={() => setControlsEditorOpen(false)}
      />

      {/* ================= OPTIONAL LIGHTWEIGHT FPS COUNTER ================= */}
      {showFps && snap.gameMode === 'playing' && !snap.droneCameraActive && (
        <div
          dir="ltr"
          data-testid="fps-counter"
          className={`pointer-events-none fixed left-3 top-[164px] z-30 rounded-md border border-white/20 bg-slate-950/70 px-2 py-0.5 font-mono text-[10px] font-black tabular-nums shadow sm:left-4 sm:top-[194px] sm:text-xs ${
            snap.fps >= 45 ? 'text-emerald-300' : snap.fps >= 28 ? 'text-amber-300' : 'text-rose-300'
          }`}
        >
          {snap.fps} FPS
        </div>
      )}

      {/* ================= FAST TRAVEL TRANSITION OVERLAY ================= */}
      {snap.teleporting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d0a08]">
          <div className="text-xl font-black text-[#f5d287]">{ARABIC_LABELS.map.teleporting}</div>
        </div>
      )}
    </div>
  );
}
