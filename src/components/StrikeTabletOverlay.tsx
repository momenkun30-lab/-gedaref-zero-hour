import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Crosshair,
  Map as MapIcon,
  Radio,
  Rocket,
  Signal,
  Target,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ENEMY_BASE_COMPOUND,
  FRIENDLY_BASE_COMPOUND,
  getCardinalArabic,
  WORLD_BOUNDS,
} from '../game/worldLayout';
import { renderTacticalMapCanvas } from '../game/mapRenderer';

const WORLD_HALF_EXTENT = WORLD_BOUNDS.maxX;
const BASE_COORDS = {
  friendly: {
    x: (FRIENDLY_BASE_COMPOUND.minX + FRIENDLY_BASE_COMPOUND.maxX) * 0.5,
    z: (FRIENDLY_BASE_COMPOUND.minZ + FRIENDLY_BASE_COMPOUND.maxZ) * 0.5,
  },
  enemy: {
    x: (ENEMY_BASE_COMPOUND.minX + ENEMY_BASE_COMPOUND.maxX) * 0.5,
    z: (ENEMY_BASE_COMPOUND.minZ + ENEMY_BASE_COMPOUND.maxZ) * 0.5,
  },
};

export type TabletSystemKind = 'mlrs' | 'howitzer' | 'drone';

export interface TabletUnitMarker {
  x: number;
  z: number;
  faction: 'friendly' | 'enemy';
  kind: 'soldier' | 'vehicle' | 'tank' | 'jet' | 'mlrs' | 'howitzer';
}

interface StrikeTabletOverlayProps {
  open: boolean;
  system: TabletSystemKind;
  ammo: number;
  stationX: number;
  stationZ: number;
  playerX: number;
  playerZ: number;
  units: TabletUnitMarker[];
  droneChoiceOpen: boolean;
  droneCameraActive: boolean;
  droneThermal: boolean;
  droneAltM: number;
  droneSpeedKmh: number;
  droneYaw: number;
  droneZoom: 1 | 2 | 4;
  droneSignalPct: number;
  droneTargetDistM: number;
  droneMissilesLeft: number;
  droneX: number;
  droneZ: number;
  onSelectDroneMode: (mode: 'fly' | 'map') => void;
  onExecuteStrike: (worldX: number, worldZ: number) => void;
  onToggleDroneCamera: () => void;
  onToggleThermal: () => void;
  onCycleDroneZoom: () => void;
  onFireDroneMissile: () => void;
  onDroneMove: (x: number, y: number) => void;
  onDroneClimb: (dir: number) => void;
  onDroneLook: (dx: number, dy: number) => void;
  onClose: () => void;
}

const SYSTEM_META: Record<
  TabletSystemKind,
  { title: string; blastRadiusM: number; btnLabel: string; rangeMaxM: number }
> = {
  mlrs: {
    title: 'راجمة الصواريخ التكتيكية',
    blastRadiusM: 120,
    btnLabel: 'تنفيذ الضربة',
    rangeMaxM: 14000,
  },
  howitzer: {
    title: 'المدفعية الصغيرة ١٠٥ ملم',
    blastRadiusM: 68,
    btnLabel: 'إطلاق',
    rangeMaxM: 9500,
  },
  drone: {
    title: 'المسيرة التكتيكية المسلحة',
    blastRadiusM: 42,
    btnLabel: 'تنفيذ الضربة',
    rangeMaxM: 16000,
  },
};

function formatRangeAr(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} كم`;
  return `${Math.round(meters)} م`;
}

export const StrikeTabletOverlay: React.FC<StrikeTabletOverlayProps> = ({
  open,
  system,
  ammo,
  stationX,
  stationZ,
  playerX,
  playerZ,
  units,
  droneChoiceOpen,
  droneCameraActive,
  droneThermal,
  droneAltM,
  droneSpeedKmh,
  droneYaw,
  droneZoom,
  droneSignalPct,
  droneTargetDistM,
  droneMissilesLeft,
  droneX,
  droneZ,
  onSelectDroneMode,
  onExecuteStrike,
  onToggleDroneCamera,
  onToggleThermal,
  onCycleDroneZoom,
  onFireDroneMissile,
  onDroneMove,
  onDroneClimb,
  onDroneLook,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const meta = SYSTEM_META[system];

  // Strike pin defaults toward city/enemy front so entire map including "المدينة" is immediately visible!
  const [pin, setPin] = useState<{ x: number; z: number }>({
    x: 0,
    z: 0,
  });
  const [zoom, setZoom] = useState(1.0);
  const [center, setCenter] = useState<{ x: number; z: number }>({ x: 0, z: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; cx: number; cz: number; moved: boolean }>({
    active: false,
    startX: 0,
    startY: 0,
    cx: 0,
    cz: 0,
    moved: false,
  });

  // Independent multi-touch drone flight joystick & look drag state (pointerId isolated!)
  const [stickKnob, setStickKnob] = useState({ x: 0, y: 0 });
  const stickIdRef = useRef<number | null>(null);
  const stickOriginRef = useRef<{ x: number; y: number; maxR: number } | null>(null);
  const lookIdRef = useRef<number | null>(null);
  const lookLastRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    // Frame entire 120 km² battlefield so "معسكر قواتك", "المدينة", "الصحراء", and "معسكر العدو" are ALL visible!
    setCenter({ x: 0, z: 0 });
    setZoom(1.0);
    setPin({ x: system === 'drone' ? 0 : Math.round(BASE_COORDS.enemy.x * 0.14), z: 0 });
  }, [open, system]);

  // Draw tactical 120 km² map through the SINGLE shared renderTacticalMapCanvas engine!
  useEffect(() => {
    if (!open || droneCameraActive || droneChoiceOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const viewSpanX = 15800 / zoom;
    const viewSpanZ = 8600 / zoom;
    renderTacticalMapCanvas(ctx, w, h, {
      centerX: center.x,
      centerZ: center.z,
      viewSpanX,
      viewSpanZ,
      mode: 'tablet',
      playerX,
      playerZ,
      units,
      stationPos: { x: stationX, z: stationZ },
      strikePin: { x: pin.x, z: pin.z, blastRadiusM: meta.blastRadiusM },
      dronePos: system === 'drone' ? { x: droneX, z: droneZ, yaw: droneYaw } : null,
    });
  }, [
    open,
    droneCameraActive,
    droneChoiceOpen,
    zoom,
    center,
    pin,
    stationX,
    stationZ,
    playerX,
    playerZ,
    units,
    meta.blastRadiusM,
    system,
    droneX,
    droneZ,
    droneYaw,
  ]);

  if (!open) return null;

  // Compact Arabic Drone Mode Choice Bar ("طيران مباشر" vs "خريطة القصف")
  if (droneChoiceOpen && system === 'drone') {
    return (
      <div
        dir="rtl"
        data-testid="drone-choice-dialog"
        className="fixed inset-x-0 bottom-16 z-50 flex justify-center px-4 sm:bottom-24"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        role="dialog"
        aria-label="خيارات المسيرة التكتيكية"
      >
        <div className="relative flex flex-col gap-3 rounded-2xl border-2 border-emerald-400/60 bg-[#141a15]/95 p-4 text-[#f5efe6] shadow-2xl sm:flex-row sm:items-center">
          <button
            type="button"
            data-testid="drone-choice-close-btn"
            aria-label="إغلاق"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-rose-400/75 bg-rose-700/90 text-white shadow active:scale-95 sm:order-last"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2 text-sm font-black text-emerald-300">
            <Video className="h-4 w-4" />
            <span>المسيرة التكتيكية</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="drone-mode-fly"
              onClick={() => onSelectDroneMode('fly')}
              className="flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-600 px-5 py-2.5 text-sm font-black text-white shadow-md active:scale-95"
            >
              <Video className="h-4 w-4" />
              <span>طيران مباشر</span>
            </button>
            <button
              type="button"
              data-testid="drone-mode-map"
              onClick={() => onSelectDroneMode('map')}
              className="flex items-center gap-1.5 rounded-xl border border-amber-400/70 bg-amber-600 px-5 py-2.5 text-sm font-black text-white shadow-md active:scale-95"
            >
              <MapIcon className="h-4 w-4" />
              <span>خريطة القصف</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-rose-400/70 bg-rose-800/90 px-4 py-2.5 text-sm font-black text-white active:scale-95"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>
    );
  }

  // FULL MANUAL FPV DRONE FLIGHT HUD (transparent center — belly optical gimbal camera!)
  if (droneCameraActive) {
    const cardinalAr = getCardinalArabic(droneYaw);
    const hudColor = droneThermal ? 'text-emerald-300 border-emerald-300/70' : 'text-amber-100 border-amber-200/65';
    const bracketBorder = droneThermal ? 'border-emerald-300/80' : 'border-white/75';

    const onStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
      e.stopPropagation();
      const r = e.currentTarget.getBoundingClientRect();
      stickIdRef.current = e.pointerId;
      stickOriginRef.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, maxR: Math.max(24, r.width * 0.34) };
      e.currentTarget.setPointerCapture(e.pointerId);
    };
    const onStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (stickIdRef.current !== e.pointerId || !stickOriginRef.current) return;
      const { x: ox, y: oy, maxR } = stickOriginRef.current;
      const dx = e.clientX - ox;
      const dy = e.clientY - oy;
      const d = Math.hypot(dx, dy);
      const clamped = Math.min(d, maxR);
      const ang = Math.atan2(dy, dx);
      const kx = Math.cos(ang) * clamped;
      const ky = Math.sin(ang) * clamped;
      setStickKnob({ x: kx, y: ky });
      onDroneMove(kx / maxR, -ky / maxR);
    };
    const onStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (stickIdRef.current !== e.pointerId) return;
      stickIdRef.current = null;
      stickOriginRef.current = null;
      setStickKnob({ x: 0, y: 0 });
      onDroneMove(0, 0);
    };

    const onLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
      lookIdRef.current = e.pointerId;
      lookLastRef.current = { x: e.clientX, y: e.clientY };
      e.currentTarget.setPointerCapture(e.pointerId);
    };
    const onLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (lookIdRef.current !== e.pointerId || !lookLastRef.current) return;
      const dx = e.clientX - lookLastRef.current.x;
      const dy = e.clientY - lookLastRef.current.y;
      lookLastRef.current = { x: e.clientX, y: e.clientY };
      onDroneLook(dx * 1.35, dy * 1.35);
    };
    const onLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (lookIdRef.current !== e.pointerId) return;
      lookIdRef.current = null;
      lookLastRef.current = null;
    };

    return (
      <div
        dir="rtl"
        data-testid="drone-fpv-hud"
        className="pointer-events-none fixed inset-0 z-40 select-none"
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)',
          paddingLeft: 'env(safe-area-inset-left)',
          paddingRight: 'env(safe-area-inset-right)',
        }}
      >
        {/* Lightweight subtle scanline frame overlay (unblurred so target silhouettes remain crystal sharp!) */}
        <div
          className="pointer-events-none fixed inset-0 opacity-20"
          style={{
            backgroundImage: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.35) 0px, rgba(0,0,0,0.35) 1px, transparent 1px, transparent 4px)',
          }}
        />
        {/* Dual-angle split viewport divider (top 36% oblique aerial, bottom 64% belly optical gimbal) */}
        <div
          className="pointer-events-none fixed left-0 right-0 z-[5] border-t border-white/50"
          style={{ top: '36%' }}
        >
          <span className="absolute -top-5 right-3 rounded bg-black/55 px-1.5 py-0.5 text-[9px] font-bold text-amber-100/90">
            منظور جوي مائل
          </span>
          <span className="absolute top-1 right-3 rounded bg-black/55 px-1.5 py-0.5 text-[9px] font-bold text-teal-200/90">
            كاميرا البطن البصرية
          </span>
        </div>

        {/* Tactical corner brackets */}
        <div className={`pointer-events-none fixed left-4 top-4 h-7 w-7 border-l-2 border-t-2 ${bracketBorder}`} />
        <div className={`pointer-events-none fixed right-4 top-4 h-7 w-7 border-r-2 border-t-2 ${bracketBorder}`} />
        <div className={`pointer-events-none fixed bottom-4 left-4 h-7 w-7 border-b-2 border-l-2 ${bracketBorder}`} />
        <div className={`pointer-events-none fixed bottom-4 right-4 h-7 w-7 border-b-2 border-r-2 ${bracketBorder}`} />

        {/* Right drag-look gimbal & yaw control zone */}
        <div
          aria-label="تحريك كاميرا المسيرة"
          onPointerDown={onLookDown}
          onPointerMove={onLookMove}
          onPointerUp={onLookUp}
          onPointerCancel={onLookUp}
          className="pointer-events-auto fixed bottom-36 left-0 right-0 top-16 touch-none"
        />

        {/* Top Tactical Telemetry Strip: Compass, Altitude, Airspeed, Signal, Mode, Missiles + Prominent Exit X */}
        <div className={`pointer-events-auto relative z-10 mx-3 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-stone-950/82 px-3 py-1.5 text-[11px] font-bold sm:text-xs ${hudColor}`}>
          <div className="flex items-center gap-2">
            <Video className="h-3.5 w-3.5" />
            <span>طيران مباشر — {droneThermal ? 'حراري' : 'عادي'}</span>
            <span className="rounded bg-black/60 px-1.5 py-0.5 text-[10px]">
              {droneZoom}×
            </span>
          </div>
          <div className="flex items-center gap-2.5 tabular-nums">
            <span>شرق</span>
            <span className="rounded bg-white/10 px-2 py-0.5 font-black text-white">{cardinalAr}</span>
            <span>غرب</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            <span>الارتفاع: {Math.round(droneAltM)} م</span>
            <span>{Math.round(droneSpeedKmh)} كم/س</span>
            <span>الصواريخ: {droneMissilesLeft}</span>
            <span className="flex items-center gap-1">
              <Signal className="h-3.5 w-3.5" />
              {droneSignalPct}%
            </span>
            <button
              type="button"
              data-testid="drone-fpv-exit-top-btn"
              aria-label="خروج من المسيرة"
              onClick={onClose}
              className="flex items-center gap-1 rounded-md border border-rose-400/80 bg-rose-700/95 px-2.5 py-1 text-[11px] font-black text-white shadow active:scale-95"
            >
              <X className="h-3.5 w-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </div>

        {/* Center Gimbal Reticle Crosshair & Laser Rangefinder */}
        <div className="pointer-events-none fixed left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
          <div className={`relative flex h-36 w-36 items-center justify-center rounded-full border ${droneThermal ? 'border-emerald-300/65' : 'border-white/55'}`}>
            <Crosshair className={`h-9 w-9 ${droneThermal ? 'text-emerald-300' : 'text-red-400'}`} />
            <div className={`absolute -bottom-7 whitespace-nowrap rounded bg-stone-950/80 px-2 py-0.5 text-[11px] font-black tabular-nums ${droneThermal ? 'text-emerald-200' : 'text-amber-100'}`}>
              المدى: {formatRangeAr(droneTargetDistM)}
            </div>
          </div>
        </div>

        {/* Left Multi-Touch Drone Strafe / Forward / Back Virtual Thumbstick */}
        <div
          aria-label="عصا قيادة المسيرة"
          onPointerDown={onStickDown}
          onPointerMove={onStickMove}
          onPointerUp={onStickUp}
          onPointerCancel={onStickUp}
          className={`pointer-events-auto fixed bottom-6 left-5 z-20 flex h-28 w-28 touch-none items-center justify-center rounded-full border-2 bg-black/55 shadow-lg ${
            droneThermal ? 'border-emerald-300/70' : 'border-amber-300/70'
          }`}
        >
          <div className="pointer-events-none absolute inset-3 rounded-full border border-white/15" />
          <div
            className={`h-12 w-12 rounded-full border-2 border-white/85 shadow-md ${
              droneThermal ? 'bg-emerald-400/80' : 'bg-amber-300/85'
            }`}
            style={{ transform: `translate(${stickKnob.x}px, ${stickKnob.y}px)` }}
          />
        </div>

        {/* Right Action Cluster (strictly RTL Arabic, zero overlap) */}
        <div className="pointer-events-auto fixed bottom-4 right-3 z-20 flex flex-col items-end gap-1.5">
          {/* Altitude Climb / Descend + Optical Zoom */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onDroneClimb(1);
              }}
              onPointerUp={() => onDroneClimb(0)}
              onPointerCancel={() => onDroneClimb(0)}
              onPointerLeave={() => onDroneClimb(0)}
              className="flex touch-none items-center gap-1 rounded-lg border border-emerald-400/60 bg-stone-900/85 px-3 py-2 text-xs font-black text-emerald-200 active:scale-95"
            >
              <ArrowUp className="h-3.5 w-3.5" />
              <span>صعود</span>
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onDroneClimb(-1);
              }}
              onPointerUp={() => onDroneClimb(0)}
              onPointerCancel={() => onDroneClimb(0)}
              onPointerLeave={() => onDroneClimb(0)}
              className="flex touch-none items-center gap-1 rounded-lg border border-amber-400/60 bg-stone-900/85 px-3 py-2 text-xs font-black text-amber-200 active:scale-95"
            >
              <ArrowDown className="h-3.5 w-3.5" />
              <span>هبوط</span>
            </button>
            <button
              type="button"
              onClick={onCycleDroneZoom}
              className="rounded-lg border border-cyan-400/60 bg-stone-900/85 px-3 py-2 text-xs font-black text-cyan-200 active:scale-95"
            >
              تقريب {droneZoom}×
            </button>
          </div>

          {/* Thermal Toggle, Switch to Map, Exit */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="drone-thermal-btn"
              onClick={onToggleThermal}
              className="rounded-lg border border-emerald-400/60 bg-stone-900/88 px-3 py-2 text-xs font-black text-emerald-200 active:scale-95"
            >
              {droneThermal ? 'عادي' : 'حراري'}
            </button>
            <button
              type="button"
              data-testid="drone-switch-map-btn"
              onClick={onToggleDroneCamera}
              className="flex items-center gap-1 rounded-lg border border-amber-400/60 bg-stone-900/88 px-3 py-2 text-xs font-black text-amber-100 active:scale-95"
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span>تحويل للخريطة</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1 rounded-lg border border-stone-500 bg-stone-800 px-3 py-2 text-xs font-black text-stone-100 active:scale-95"
            >
              <X className="h-3.5 w-3.5" />
              <span>خروج / عودة</span>
            </button>
          </div>

          {/* Primary Missile Launch Trigger */}
          <button
            type="button"
            disabled={droneMissilesLeft <= 0}
            onClick={onFireDroneMissile}
            className="flex items-center gap-2 rounded-xl border-2 border-red-400 bg-red-700 px-5 py-2.5 text-sm font-black text-white shadow-lg disabled:opacity-40 active:scale-95"
          >
            <Rocket className="h-4 w-4" />
            <span>إطلاق صاروخ ({droneMissilesLeft})</span>
          </button>
        </div>
      </div>
    );
  }

  // Compute realistic live telemetry readouts from target pin relative to battery
  const distM = Math.hypot(pin.x - stationX, pin.z - stationZ);
  const distKm = (distM / 1000).toFixed(1);
  const azDeg = Math.round(((Math.atan2(pin.x - stationX, -(pin.z - stationZ)) * 180) / Math.PI + 360) % 360);
  const elevDeg = Math.round(Math.max(18, Math.min(72, 22 + Math.min(1, distM / 12000) * 44)));
  const latMin = Math.floor(Math.abs(2 + (-pin.z / 7500) * 38)) % 60;
  const latSec = Math.floor(Math.abs(18 + (pin.z % 60))) % 60;
  const lonMin = Math.floor(Math.abs(23 + (pin.x / 7500) * 32)) % 60;
  const lonSec = Math.floor(Math.abs(44 + (pin.x % 60))) % 60;
  const terrainElev = Math.round(540 + Math.sin(pin.x * 0.0012) * 45 + Math.cos(pin.z * 0.0015) * 32);
  const isMlrs = system === 'mlrs';

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      cx: center.x,
      cz: center.z,
      moved: false,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || !canvasRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 6) dragRef.current.moved = true;
    const rect = canvasRef.current.getBoundingClientRect();
    const scale = Math.min(rect.width / (15800 / zoom), rect.height / (8600 / zoom));
    setCenter({
      x: Math.max(-WORLD_HALF_EXTENT, Math.min(WORLD_HALF_EXTENT, dragRef.current.cx - dx / scale)),
      z: Math.max(WORLD_BOUNDS.minZ, Math.min(WORLD_BOUNDS.maxZ, dragRef.current.cz - dy / scale)),
    });
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || !canvasRef.current) return;
    const wasTap = !dragRef.current.moved;
    dragRef.current.active = false;
    if (wasTap) {
      const rect = canvasRef.current.getBoundingClientRect();
      const scale = Math.min(rect.width / (15800 / zoom), rect.height / (8600 / zoom));
      const wx = center.x + (e.clientX - rect.left - rect.width * 0.5) / scale;
      const wz = center.z + (e.clientY - rect.top - rect.height * 0.5) / scale;
      setPin({
        x: Math.max(-WORLD_HALF_EXTENT, Math.min(WORLD_HALF_EXTENT, wx)),
        z: Math.max(WORLD_BOUNDS.minZ, Math.min(WORLD_BOUNDS.maxZ, wz)),
      });
    }
  };

  const handleLaunchClick = () => {
    if (ammo <= 0 && system !== 'drone') return;
    onExecuteStrike(pin.x, pin.z);
  };

  // Pin projected position inside canvas container (for live glowing red target reticle overlay)
  const scaleApproxX = zoom / 15800;
  const scaleApproxZ = zoom / 8600;
  const reticleX = Math.max(12, Math.min(88, 50 + (pin.x - center.x) * scaleApproxX * 100));
  const reticleY = Math.max(14, Math.min(86, 50 + (pin.z - center.z) * scaleApproxZ * 100));

  const launcherReadyCount = Math.min(5, Math.max(0, Math.ceil(Math.max(0, ammo) / 4)));

  return (
    <div
      dir="ltr"
      data-testid="strike-tablet-overlay"
      className="fixed inset-0 z-50 flex h-[100dvh] w-screen items-center justify-center bg-black/72 p-1.5 sm:p-3"
      role="dialog"
      aria-label={meta.title}
    >
      {/* Rugged olive/charcoal armored military tablet hardware bezel */}
      <div className="relative flex h-full max-h-[97dvh] w-full max-w-5xl flex-col overflow-hidden rounded-[20px] border-[6px] border-[#3d432e] bg-[#161a14] shadow-[0_0_50px_rgba(0,0,0,0.9),inset_0_0_0_2px_#576043] sm:rounded-[24px] sm:border-[8px]">
        {/* Corner rubberized armor bumpers */}
        <div className="pointer-events-none absolute left-1 top-1 h-4 w-4 rounded-tl-xl border-l-2 border-t-2 border-[#6e7758]/70" />
        <div className="pointer-events-none absolute right-1 top-1 h-4 w-4 rounded-tr-xl border-r-2 border-t-2 border-[#6e7758]/70" />
        <div className="pointer-events-none absolute bottom-1 left-1 h-4 w-4 rounded-bl-xl border-b-2 border-l-2 border-[#6e7758]/70" />
        <div className="pointer-events-none absolute bottom-1 right-1 h-4 w-4 rounded-br-xl border-b-2 border-r-2 border-[#6e7758]/70" />

        {/* Top Command Header Bar */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-emerald-500/35 bg-[#1b2019] px-3 py-1.5 text-amber-100 sm:px-4 sm:py-2">
          <div className="flex min-w-0 items-center gap-2">
            <Radio className="h-4 w-4 shrink-0 text-emerald-400" />
            <span className="truncate text-[11px] font-black tracking-wider text-[#e8eedd] sm:text-sm">
              {isMlrs ? (
                <>
                  BATTERY CONTROL SYSTEM <span className="text-emerald-400/70">//</span>{' '}
                  <span className="text-amber-300">MLRS SALVO-5</span>
                </>
              ) : (
                meta.title
              )}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="hidden font-mono text-[10px] text-emerald-300/75 sm:inline">
              GPS: 14°{String(latMin).padStart(2, '0')}′N · 35°{String(lonMin).padStart(2, '0')}′E
            </span>
            <button
              type="button"
              data-testid="tablet-close-btn"
              aria-label="إغلاق"
              onClick={onClose}
              className="flex items-center gap-1.5 rounded-full border-2 border-red-400/90 bg-red-800/85 px-2.5 py-1 text-[11px] font-black text-white shadow-[0_0_14px_rgba(239,68,68,0.55)] transition hover:bg-red-700 active:scale-95"
            >
              <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span dir="rtl">إغلاق</span>
            </button>
          </div>
        </div>

        {/* Main Screen Area: Left Battery Status Rail + Dark Satellite Map Canvas */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden bg-[#0e120d]">
          {/* LEFT RAIL: 5-Launcher MLRS Battery Status & Telemetry (always crisp & compact on mobile landscape!) */}
          <div className="flex w-[142px] shrink-0 flex-col justify-between border-r border-emerald-500/30 bg-[#141913]/96 p-2 text-emerald-200 sm:w-[218px] sm:p-2.5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[9px] font-black tracking-wide sm:text-[10px]">
                <span className="text-emerald-300">
                  {isMlrs ? `BATTERY 01 - 05: ${launcherReadyCount > 0 ? 'READY' : 'EMPTY'}` : 'SYSTEM STATUS'}
                </span>
              </div>

              {/* 5 Mini MLRS Launcher Icons */}
              {isMlrs && (
                <div className="grid grid-cols-5 gap-1 rounded border border-emerald-500/30 bg-black/45 p-1">
                  {[0, 1, 2, 3, 4].map((idx) => {
                    const ready = idx < launcherReadyCount;
                    return (
                      <svg
                        key={idx}
                        viewBox="0 0 28 20"
                        className={`h-4 w-full sm:h-5 ${ready ? 'text-emerald-400' : 'text-stone-600'}`}
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <rect x="2" y="10" width="22" height="5" rx="1" />
                        <rect x="17" y="6" width="7" height="5" rx="1" />
                        <polygon points="3,10 14,2 17,5 6,11" />
                        <circle cx="6" cy="16" r="2.2" />
                        <circle cx="13" cy="16" r="2.2" />
                        <circle cx="21" cy="16" r="2.2" />
                      </svg>
                    );
                  })}
                </div>
              )}

              {/* 5 Individual Launcher Ready Status Bars */}
              <div className="space-y-1">
                {[0, 1, 2, 3, 4].map((idx) => {
                  const ready = isMlrs ? idx < launcherReadyCount : ammo > 0;
                  return (
                    <div
                      key={idx}
                      className="rounded border border-emerald-500/25 bg-[#0f1510] px-1.5 py-0.5 sm:px-2 sm:py-1"
                    >
                      <div className="flex items-center justify-between text-[8px] font-bold sm:text-[9px]">
                        <span className={ready ? 'text-emerald-300' : 'text-rose-400'}>
                          {isMlrs ? `LAUNCHER ${idx + 1}: ${ready ? 'READY' : 'EMPTY'}` : `UNIT ${idx + 1}: ${ready ? 'ONLINE' : 'OFF'}`}
                        </span>
                      </div>
                      <div className="mt-0.5 grid grid-cols-6 gap-0.5">
                        {[0, 1, 2, 3, 4, 5].map((b) => (
                          <div
                            key={b}
                            className={`h-1 rounded-[1px] sm:h-1.5 ${ready ? 'bg-emerald-400 shadow-[0_0_4px_rgba(52,211,153,0.7)]' : 'bg-stone-700/60'}`}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Left Ammo / Azimuth / Elevation Telemetry */}
            <div className="mt-1 space-y-1 border-t border-emerald-500/25 pt-1.5 font-mono">
              <div className="flex items-center justify-between text-[9px] sm:text-[10px]">
                <span className="text-emerald-400/75">AMMO</span>
                <span className="font-black text-amber-300 tabular-nums">{ammo} RKT</span>
              </div>
              <div className="grid grid-cols-2 gap-1 text-[9px] sm:text-[10px]">
                <div className="rounded border border-emerald-500/20 bg-black/45 px-1.5 py-0.5">
                  <div className="text-[7px] text-emerald-400/70">AZIMUTH</div>
                  <div className="font-black text-white tabular-nums">{azDeg}° 00′</div>
                </div>
                <div className="rounded border border-emerald-500/20 bg-black/45 px-1.5 py-0.5">
                  <div className="text-[7px] text-emerald-400/70">ELEV</div>
                  <div className="font-black text-white tabular-nums">{elevDeg}° 00′</div>
                </div>
              </div>
            </div>
          </div>

          {/* CENTER/RIGHT: Dark Satellite Tactical Map Canvas + Glowing Red Target Reticle */}
          <div className="relative min-w-0 flex-1 overflow-hidden bg-[#101611]">
            <canvas
              ref={canvasRef}
              width={780}
              height={420}
              data-testid="strike-tablet-map-canvas"
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className="block h-full w-full cursor-crosshair touch-none brightness-[0.82] contrast-[1.15] saturate-[0.65]"
            />

            {/* Subtle tactical radar range rings overlay */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-35">
              <div className="h-[38%] aspect-square rounded-full border border-emerald-300/60" />
              <div className="absolute h-[66%] aspect-square rounded-full border border-dashed border-emerald-300/50" />
              <div className="absolute h-[94%] aspect-square rounded-full border border-emerald-300/40" />
              <div className="absolute inset-x-0 top-1/2 h-px bg-emerald-300/35" />
              <div className="absolute inset-y-0 left-1/2 w-px bg-emerald-300/35" />
            </div>

            {/* Glowing Red Target Lock Crosshair Reticle + Live Coordinates Box */}
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${reticleX}%`, top: `${reticleY}%` }}
            >
              <div className="relative flex h-20 w-20 items-center justify-center rounded-full border-2 border-red-500/95 shadow-[0_0_24px_rgba(239,68,68,0.85),inset_0_0_16px_rgba(239,68,68,0.45)] sm:h-24 sm:w-24">
                <Crosshair className="h-8 w-8 text-red-500 drop-shadow-[0_0_6px_rgba(239,68,68,1)] sm:h-10 sm:w-10" />
                <div className="absolute left-full top-3 ml-2 hidden whitespace-nowrap rounded border border-amber-400/50 bg-[#121611]/90 px-1.5 py-0.5 font-mono text-[8px] leading-tight text-amber-100 shadow-lg sm:block">
                  <div className="font-black text-amber-300">TARGET LOCK:</div>
                  <div>14°{String(latMin).padStart(2, '0')}′{String(latSec).padStart(2, '0')}″N, 35°{String(lonMin).padStart(2, '0')}′{String(lonSec).padStart(2, '0')}″E</div>
                  <div>ELEV: {terrainElev}m // <span className="font-black text-red-300">RANGE: {distKm} km</span></div>
                </div>
              </div>
            </div>

            {/* Zoom buttons */}
            <div className="absolute left-2 top-2 z-20 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(6, z * 1.45))}
                className="rounded-lg border border-emerald-500/45 bg-stone-950/88 p-1.5 text-emerald-200 active:scale-95"
                aria-label="تكبير"
              >
                <ZoomIn className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.85, z / 1.45))}
                className="rounded-lg border border-emerald-500/45 bg-stone-950/88 p-1.5 text-emerald-200 active:scale-95"
                aria-label="تصغير"
              >
                <ZoomOut className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>
            </div>

            {/* Compact Arabic hint pill */}
            <div
              dir="rtl"
              className="pointer-events-none absolute right-2 top-2 z-20 rounded border border-amber-400/40 bg-stone-950/85 px-2 py-0.5 text-[9px] font-bold text-amber-100 sm:text-[10px]"
            >
              انقر لتثبيت الهدف • اسحب للتحريك
            </div>

            {/* Bottom Control Footer Overlaid cleanly inside Map Screen */}
            <div className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-between gap-2 border-t border-emerald-500/30 bg-[#141913]/92 px-2.5 py-1.5 sm:px-3.5 sm:py-2">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold text-emerald-200 sm:text-xs">
                <span className="flex items-center gap-1 rounded border border-emerald-500/35 bg-black/50 px-2 py-0.5">
                  <Target className="h-3.5 w-3.5 text-red-400" />
                  <span className="text-red-300 tabular-nums">{formatRangeAr(distM)}</span>
                </span>
                <span className="hidden rounded border border-emerald-500/30 bg-black/45 px-2 py-0.5 text-emerald-300 sm:inline">
                  {isMlrs ? 'SALVO MODE: SYNCED' : `BLAST: ${meta.blastRadiusM}m`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {system === 'drone' && (
                  <button
                    type="button"
                    onClick={onToggleDroneCamera}
                    className="flex items-center gap-1 rounded-lg border border-emerald-400/70 bg-emerald-800 px-3 py-1.5 text-[11px] font-black text-white active:scale-95"
                  >
                    <Video className="h-3.5 w-3.5" />
                    <span dir="rtl">طيران مباشر</span>
                  </button>
                )}
                <div className="flex flex-col items-end">
                  {isMlrs && (
                    <span className="mb-0.5 font-mono text-[8px] font-bold tracking-wider text-amber-300/90 sm:text-[9px]">
                      SALVO SELECT: {Math.min(5, Math.max(0, ammo))} ROCKETS
                    </span>
                  )}
                  <button
                    type="button"
                    data-testid="tablet-fire-btn"
                    disabled={ammo <= 0 && system !== 'drone'}
                    onClick={handleLaunchClick}
                    className="flex items-center gap-2 rounded-lg border-2 border-red-300/95 bg-gradient-to-b from-[#ef4444] via-[#dc2626] to-[#991b1b] px-5 py-1.5 text-xs font-black text-white shadow-[0_0_22px_rgba(239,68,68,0.85)] transition hover:brightness-110 disabled:opacity-40 active:scale-95 sm:px-7 sm:py-2 sm:text-sm"
                  >
                    <Rocket className="h-4 w-4" />
                    <span className="tracking-wider">{isMlrs ? 'LAUNCH · إطلاق' : meta.btnLabel}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
