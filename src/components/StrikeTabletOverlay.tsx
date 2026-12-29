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
        className="fixed inset-x-0 bottom-24 z-40 flex justify-center px-4"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        role="dialog"
        aria-label="خيارات المسيرة التكتيكية"
      >
        <div className="flex flex-col gap-3 rounded-2xl border-2 border-emerald-400/60 bg-[#141a15]/95 p-4 text-[#f5efe6] shadow-2xl sm:flex-row sm:items-center">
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
              className="rounded-xl border border-stone-500 bg-stone-800 px-4 py-2.5 text-sm font-bold text-stone-100 active:scale-95"
            >
              إلغاء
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

        {/* Top Tactical Telemetry Strip: Compass, Altitude, Airspeed, Signal, Mode, Missiles */}
        <div className={`pointer-events-auto relative z-10 mx-3 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-stone-950/78 px-3 py-1.5 text-[11px] font-bold sm:text-xs ${hudColor}`}>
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
          <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
            <span>الارتفاع: {Math.round(droneAltM)} م</span>
            <span>{Math.round(droneSpeedKmh)} كم/س</span>
            <span>الصواريخ: {droneMissilesLeft}</span>
            <span className="flex items-center gap-1">
              <Signal className="h-3.5 w-3.5" />
              الإشارة: {droneSignalPct}%
            </span>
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

  // RUGGED MILITARY TABLET STRIKE MAP (SHARED MAP ENGINE — ENTIRE "المدينة" VISIBLE!)
  const distM = Math.hypot(pin.x - stationX, pin.z - stationZ);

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

  return (
    <div dir="rtl" className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3">
      <div className="flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-[6px] border-[#393b32] bg-[#1e231c] shadow-2xl">
        {/* Hardware bezel header */}
        <div className="flex items-center justify-between border-b border-emerald-500/30 bg-[#272b23] px-4 py-2.5 text-amber-100">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-emerald-400" />
            <span className="text-sm font-extrabold sm:text-base">{meta.title}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded bg-stone-900/90 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
              الذخيرة: {ammo}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1 rounded-md border border-stone-500 bg-stone-800 px-2.5 py-1 text-xs font-bold text-stone-100 hover:bg-stone-700"
            >
              <X className="h-3.5 w-3.5" />
              <span>إغلاق التابلت</span>
            </button>
          </div>
        </div>

        {/* Interactive shared tactical canvas map */}
        <div className="relative bg-[#141a15]">
          <canvas
            ref={canvasRef}
            width={780}
            height={410}
            data-testid="strike-tablet-map-canvas"
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            className="h-[260px] w-full cursor-crosshair touch-none sm:h-[360px]"
          />
          <div className="absolute left-3 top-3 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(6, z * 1.45))}
              className="rounded-lg border border-emerald-500/40 bg-stone-950/85 p-2 text-emerald-200 active:scale-95"
              aria-label="تكبير"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.85, z / 1.45))}
              className="rounded-lg border border-emerald-500/40 bg-stone-950/85 p-2 text-emerald-200 active:scale-95"
              aria-label="تصغير"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
          </div>
          <div className="pointer-events-none absolute right-3 top-3 rounded-md border border-amber-400/35 bg-stone-950/85 px-2.5 py-1 text-[11px] font-semibold text-amber-100">
            انقر على الخريطة لتثبيت الهدف • اسحب للتحريك
          </div>
        </div>

        {/* Telemetry & Fire controls footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-emerald-500/30 bg-[#23281f] px-4 py-3 text-xs text-stone-200">
          <div className="flex flex-wrap items-center gap-3 font-bold">
            <span className="flex items-center gap-1 text-red-300">
              <Target className="h-4 w-4" />
              المدى: {formatRangeAr(distM)}
            </span>
            <span className="text-amber-200">نصف قطر الانفجار: {meta.blastRadiusM} م</span>
          </div>
          <div className="flex items-center gap-2">
            {system === 'drone' && (
              <button
                type="button"
                onClick={onToggleDroneCamera}
                className="flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-800 px-3.5 py-2 text-xs font-extrabold text-white active:scale-95"
              >
                <Video className="h-4 w-4" />
                <span>طيران مباشر</span>
              </button>
            )}
            <button
              type="button"
              disabled={ammo <= 0 && system !== 'drone'}
              onClick={() => onExecuteStrike(pin.x, pin.z)}
              className="flex items-center gap-1.5 rounded-lg border border-red-400/70 bg-red-700 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-45 active:scale-95"
            >
              <Rocket className="h-4 w-4" />
              <span>{meta.btnLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
