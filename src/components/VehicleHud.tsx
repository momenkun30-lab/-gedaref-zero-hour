import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Crosshair,
  DoorOpen,
  Lightbulb,
  Pause,
  Power,
  Radio,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { DriveMode, GearMode, GroundVehicleKind } from '../game/vehiclePhysics';
import { renderTacticalMapCanvas } from '../game/mapRenderer';
import { type ControlMode, type ControlsLayoutMap, getControlStyle } from '../game/controlsLayout';

interface VehicleHudProps {
  speedKmh: number;
  rpm01: number;
  gearMode: GearMode;
  autoGear: number;
  driveMode: DriveMode;
  steerAngle01: number;
  gasActive: boolean;
  brakeActive: boolean;
  handbrakeActive: boolean;
  boostActive?: boolean;
  radioPlaying?: boolean;
  vehicleKind: GroundVehicleKind;
  onAsphalt: boolean;
  vehicleStuck?: boolean;
  controlMode?: ControlMode;
  thirdPerson: boolean;
  playerX?: number;
  playerZ?: number;
  playerYaw?: number;
  routePoints?: Array<{ x: number; z: number }>;
  customLayout?: ControlsLayoutMap;
  onSteer: (value: number) => void;
  onPedals: (gas: boolean, brake: boolean) => void;
  onHandbrake: (active: boolean) => void;
  onBoost?: (active: boolean) => void;
  onSetGear: (gear: GearMode) => void;
  onToggleDriveMode: () => void;
  engineRunning?: boolean;
  onToggleEngine?: () => void;
  onHorn: (active: boolean) => void;
  onToggleCamera: () => void;
  onToggleRadio?: () => void;
  muted?: boolean;
  onToggleMute?: () => void;
  onPause?: () => void;
  onExit: () => void;
  hasMountedWeapon?: boolean;
  hideDashboard?: boolean;
  onFireWeapon?: (active: boolean) => void;
}

const CIRCLE_BTN =
  'flex items-center justify-center rounded-full border-2 border-white/55 bg-slate-950/48 text-white shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform active:scale-92';

export const VehicleHud: React.FC<VehicleHudProps> = ({
  speedKmh,
  rpm01,
  gearMode,
  autoGear,
  driveMode,
  steerAngle01,
  gasActive,
  brakeActive,
  handbrakeActive,
  boostActive = false,
  radioPlaying = false,
  vehicleKind,
  onAsphalt,
  vehicleStuck = false,
  controlMode = 'wheel',
  thirdPerson,
  playerX = 0,
  playerZ = 0,
  playerYaw = 0,
  routePoints = [],
  customLayout,
  onSteer,
  onPedals,
  onHandbrake,
  onBoost,
  onSetGear,
  onToggleDriveMode,
  engineRunning = true,
  onToggleEngine,
  onHorn,
  onToggleCamera,
  onToggleRadio,
  muted = false,
  onToggleMute,
  onPause,
  onExit,
  hasMountedWeapon = false,
  hideDashboard = false,
  onFireWeapon,
}) => {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const wheelPointerId = useRef<number | null>(null);
  const startAngleRef = useRef(0);
  const gpsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [draggingSteer, setDraggingSteer] = useState(false);
  const [gearLabel, setGearLabel] = useState<'P' | 'R' | 'N' | 'D'>(gearMode === 'R' ? 'R' : 'D');
  const [lightsOn, setLightsOn] = useState(true);

  const gasDownRef = useRef(false);
  const brakeDownRef = useRef(false);

  // Keep visible shifter indicator synced when gear changes externally (keyboard R/N/D or physics guard)
  useEffect(() => {
    if (handbrakeActive) {
      setGearLabel('P');
    } else if (gearMode === 'R') {
      setGearLabel('R');
    } else if (gearMode === 'N') {
      setGearLabel('N');
    } else {
      setGearLabel('D');
    }
  }, [gearMode, handbrakeActive]);

  // DeviceOrientation tilt/gyro steering when player selects 'tilt' control mode
  useEffect(() => {
    if (controlMode !== 'tilt') return;
    const handleOrientation = (e: DeviceOrientationEvent) => {
      // Landscape phones steer primarily via beta tilt; fallback to gamma if beta is near zero
      const angle = window.innerWidth >= window.innerHeight ? (e.beta ?? 0) : (e.gamma ?? 0);
      const deadzone = 4;
      if (Math.abs(angle) < deadzone) {
        onSteer(0);
      } else {
        const norm = (angle - Math.sign(angle) * deadzone) / 24;
        onSteer(Math.max(-1, Math.min(1, norm)));
      }
    };
    window.addEventListener('deviceorientation', handleOrientation);
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
      onSteer(0);
    };
  }, [controlMode, onSteer]);

  // Sync exterior 3rd-person mini dashboard GPS (in 1st-person cockpit the real 3D GPS screen is live!)
  useEffect(() => {
    if (!thirdPerson) return;
    const canvas = gpsCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderTacticalMapCanvas(ctx, canvas.width, canvas.height, {
      centerX: playerX,
      centerZ: playerZ,
      viewSpanX: 2400,
      viewSpanZ: 1800,
      mode: 'minimap',
      playerX,
      playerZ,
      playerYaw,
      routePoints,
    });
  }, [thirdPerson, playerX, playerZ, playerYaw, routePoints]);

  const getPointerAngle = (clientX: number, clientY: number): number => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(clientY - cy, clientX - cx);
  };

  const handleWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    wheelPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    startAngleRef.current = getPointerAngle(e.clientX, e.clientY) - steerAngle01 * Math.PI * 0.65;
    setDraggingSteer(true);
  };

  const handleWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPointerId.current !== e.pointerId) return;
    e.preventDefault();
    const cur = getPointerAngle(e.clientX, e.clientY);
    let delta = cur - startAngleRef.current;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    onSteer(Math.max(-1, Math.min(1, delta / (Math.PI * 0.65))));
  };

  const handleWheelUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPointerId.current !== e.pointerId) return;
    wheelPointerId.current = null;
    setDraggingSteer(false);
    onSteer(0);
  };

  const setGas = (down: boolean) => {
    gasDownRef.current = down;
    onPedals(gasDownRef.current, brakeDownRef.current);
  };

  const setBrake = (down: boolean) => {
    brakeDownRef.current = down;
    onPedals(gasDownRef.current, brakeDownRef.current);
  };

  const selectGearSlot = (slot: 'P' | 'R' | 'N' | 'D') => {
    setGearLabel(slot);
    if (slot === 'R') onSetGear('R');
    else if (slot === 'N') onSetGear('N');
    else if (slot === 'D') onSetGear('D');
    onHandbrake(slot === 'P');
  };

  const wheelDeg = Math.max(-180, Math.min(180, steerAngle01 * 145));
  const speedAngleDeg = -125 + Math.min(200, Math.max(0, speedKmh)) * 1.25;
  const rpmAngleDeg = -120 + Math.min(1, Math.max(0, rpm01)) * 220;

  return (
    <div dir="ltr" data-testid="vehicle-hud" className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* TOP-CENTER: Inline Turn Signal Arrows + Stuck Alert Banner / Hint Pill — leaves center rearview mirror 100% clear! */}
      <div className="fixed left-1/2 top-2.5 flex -translate-x-1/2 items-center gap-2">
        <div
          data-testid="vehicle-turn-arrows"
          className="pointer-events-auto flex items-center gap-1.5"
          style={getControlStyle(customLayout, 'turnArrows')}
        >
          <button
            type="button"
            aria-label="انعطاف يسار"
            onPointerDown={() => onSteer(-0.9)}
            onPointerUp={() => onSteer(0)}
            onPointerLeave={() => onSteer(0)}
            onPointerCancel={() => onSteer(0)}
            className={`${CIRCLE_BTN} h-8 w-8 sm:h-9 sm:w-9`}
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        </div>

        {!engineRunning ? (
          <button
            type="button"
            data-testid="start-engine-btn"
            dir="rtl"
            onClick={onToggleEngine}
            className="pointer-events-auto flex animate-pulse items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-emerald-300 bg-emerald-700/95 px-3.5 py-1.5 text-xs font-black text-white shadow-[0_0_24px_rgba(16,185,129,0.7)] active:scale-95 sm:px-5 sm:py-2 sm:text-sm"
          >
            <Power className="h-4 w-4 text-emerald-100" />
            <span>تشغيل المحرك</span>
          </button>
        ) : vehicleStuck ? (
          <button
            type="button"
            data-testid="sand-stuck-banner"
            dir="rtl"
            onClick={onToggleDriveMode}
            className="pointer-events-auto animate-pulse whitespace-nowrap rounded-lg border-2 border-amber-300 bg-rose-950/92 px-3 py-1 text-[11px] font-black text-amber-200 shadow-[0_0_20px_rgba(245,158,11,0.55)] sm:px-4 sm:text-sm"
          >
            السيارة غرزت! فعّل الدفع الرباعي (4x4) للخروج
          </button>
        ) : (
          <div
            dir="rtl"
            className="flex max-w-[46vw] items-center gap-1.5 truncate whitespace-nowrap rounded-lg border border-white/15 bg-slate-950/62 px-2.5 py-1 text-[10px] font-bold text-white/95 shadow-lg sm:max-w-none sm:px-3.5 sm:text-xs"
          >
            <button
              type="button"
              onClick={onToggleEngine}
              aria-label="إطفاء المحرك"
              title="إطفاء المحرك"
              className="pointer-events-auto flex items-center justify-center rounded-md border border-emerald-400/50 bg-emerald-600/35 p-0.5 text-emerald-200 active:scale-95"
            >
              <Power className="h-3.5 w-3.5" />
            </button>
            <span className="truncate">
              {gearMode === 'N' ? 'الغيار N — اضغط وقود للرفع' : 'اختر D ثم الوقود · اسحب 360°'}
            </span>
          </div>
        )}

        <div className="pointer-events-auto flex items-center">
          <button
            type="button"
            aria-label="انعطاف يمين"
            onPointerDown={() => onSteer(0.9)}
            onPointerUp={() => onSteer(0)}
            onPointerLeave={() => onSteer(0)}
            onPointerCancel={() => onSteer(0)}
            className={`${CIRCLE_BTN} h-8 w-8 sm:h-9 sm:w-9`}
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* TOP-RIGHT: Compact Row of Mute, Radio, Camera, and Pause (||) — zero overlap on 844x390! */}
      <div className="pointer-events-auto fixed right-3 top-2.5 flex items-center gap-1.5 sm:right-5 sm:top-3.5 sm:gap-2">
        {onToggleMute && (
          <button
            type="button"
            data-testid="vehicle-mute-btn"
            aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            onClick={onToggleMute}
            className={`${CIRCLE_BTN} h-9 w-9 sm:h-11 sm:w-11 ${
              muted ? 'border-rose-400 bg-rose-950/75 text-rose-200' : ''
            }`}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        )}
        <button
          type="button"
          aria-label="الراديو"
          onClick={onToggleRadio}
          className={`${CIRCLE_BTN} h-9 w-9 sm:h-11 sm:w-11 ${
            radioPlaying ? 'border-[#38bdf8] bg-[#0c4a6e]/70 text-[#e0f2fe]' : ''
          }`}
        >
          <Radio className="h-4 w-4" />
        </button>
        <button
          type="button"
          data-testid="toggle-cockpit-btn"
          aria-label="تبديل الكاميرا"
          onClick={onToggleCamera}
          className={`${CIRCLE_BTN} h-9 w-9 sm:h-11 sm:w-11 ${
            !thirdPerson ? 'border-amber-300 bg-amber-900/55 text-amber-200' : ''
          }`}
        >
          <Camera className="h-4 w-4 sm:h-5 sm:w-5" />
        </button>
        <button
          type="button"
          aria-label="إيقاف مؤقت"
          onClick={onPause}
          className={`${CIRCLE_BTN} h-9 w-9 sm:h-11 sm:w-11`}
        >
          <Pause className="h-4 w-4 sm:h-5 sm:w-5" />
        </button>
      </div>

      {/* MID-RIGHT: Dedicated Door Interaction Button ("ركوب / نزول") cleanly positioned below top icon bar */}
      <div
        className="pointer-events-auto fixed right-3 top-[64px] flex flex-col items-center gap-0.5 sm:right-5 sm:top-[76px]"
        style={getControlStyle(customLayout, 'exitBtn')}
      >
        <button
          type="button"
          data-testid="vehicle-exit-btn"
          aria-label="نزول من المركبة"
          onClick={onExit}
          className={`${CIRCLE_BTN} h-11 w-11 border-rose-300/80 bg-rose-950/75 text-white sm:h-12 sm:w-12`}
        >
          <DoorOpen className="h-5 w-5 sm:h-6 sm:w-6" />
        </button>
        <span className="hud-stroke text-[10px] font-black text-white">نزول</span>
      </div>

      {/* BOTTOM-LEFT: Selected Steering Mode (Wheel / Left-Right Buttons / Tilt-Gyro) + Headlights & Horn */}
      <div className="pointer-events-auto fixed bottom-3 left-3 flex items-end gap-2.5 sm:bottom-5 sm:left-5">
        {controlMode === 'wheel' ? (
          <div
            ref={wheelRef}
            onPointerDown={handleWheelDown}
            onPointerMove={handleWheelMove}
            onPointerUp={handleWheelUp}
            onPointerCancel={handleWheelUp}
            style={{ ...getControlStyle(customLayout, 'steerWheel'), touchAction: 'none' }}
            className={`flex h-28 w-28 cursor-grab items-center justify-center rounded-full border-2 bg-slate-950/25 shadow-[0_0_16px_rgba(255,255,255,0.22)] active:cursor-grabbing lg:h-36 lg:w-36 ${
              draggingSteer ? 'border-amber-300' : 'border-white/55'
            }`}
          >
            <svg
              viewBox="0 0 120 120"
              className="h-[92%] w-[92%] transition-transform duration-75"
              style={{ transform: `rotate(${wheelDeg}deg)` }}
            >
              <circle cx="60" cy="60" r="46" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="9" />
              <line x1="16" y1="56" x2="104" y2="56" stroke="rgba(255,255,255,0.52)" strokeWidth="8" strokeLinecap="round" />
              <path d="M40 62 L60 104 L80 62 Z" fill="rgba(255,255,255,0.22)" stroke="rgba(255,255,255,0.55)" strokeWidth="2" />
              <circle cx="60" cy="58" r="13" fill="rgba(15,23,42,0.45)" stroke="rgba(255,255,255,0.6)" strokeWidth="2" />
            </svg>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-1.5" style={getControlStyle(customLayout, 'steerWheel')}>
            {controlMode === 'tilt' && (
              <div dir="rtl" className="rounded-md border border-sky-300/50 bg-sky-950/75 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                وضع الإمالة نشط
              </div>
            )}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="توجيه يسار"
                onPointerDown={() => onSteer(-1)}
                onPointerUp={() => onSteer(0)}
                onPointerLeave={() => onSteer(0)}
                onPointerCancel={() => onSteer(0)}
                style={{ touchAction: 'none' }}
                className={`${CIRCLE_BTN} h-16 w-16 sm:h-20 sm:w-20`}
              >
                <ArrowLeft className="h-8 w-8" />
              </button>
              <button
                type="button"
                aria-label="توجيه يمين"
                onPointerDown={() => onSteer(1)}
                onPointerUp={() => onSteer(0)}
                onPointerLeave={() => onSteer(0)}
                onPointerCancel={() => onSteer(0)}
                style={{ touchAction: 'none' }}
                className={`${CIRCLE_BTN} h-16 w-16 sm:h-20 sm:w-20`}
              >
                <ArrowRight className="h-8 w-8" />
              </button>
            </div>
          </div>
        )}

        {/* Headlights & Horn neatly tucked on inner arc next to steering wheel */}
        <div className="mb-1 flex flex-col gap-2">
          <button
            type="button"
            aria-label="المصابيح"
            aria-pressed={lightsOn}
            style={getControlStyle(customLayout, 'lights')}
            onClick={() => setLightsOn((v) => !v)}
            className={`${CIRCLE_BTN} h-10 w-10 sm:h-11 sm:w-11 ${
              lightsOn ? 'border-amber-300/80 text-amber-200' : 'text-white/50'
            }`}
          >
            <Lightbulb className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="بوري"
            style={getControlStyle(customLayout, 'horn')}
            onPointerDown={() => onHorn(true)}
            onPointerUp={() => onHorn(false)}
            onPointerCancel={() => onHorn(false)}
            className={`${CIRCLE_BTN} h-10 w-10 sm:h-11 sm:w-11`}
          >
            <Volume2 className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* BOTTOM-CENTER 2D Dashboard Inset — Always visible for Motorcycle (1st & 3rd person, mobile & desktop), and 3rd-person chase view for armored vehicles */}
      {!hideDashboard && (thirdPerson || vehicleKind === 'bike') && (
        <div
          data-testid="vehicle-gauge-cluster"
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 flex-col items-center ${
            vehicleKind === 'bike' ? 'bottom-1.5 flex scale-[0.88] sm:bottom-0 sm:scale-100' : 'bottom-0 hidden md:flex'
          }`}
        >
          <div className="flex items-center gap-2 overflow-hidden rounded-t-2xl border-x-2 border-t-2 border-amber-400/45 bg-gradient-to-b from-[#232a34]/95 via-[#13171f]/95 to-[#0a0d12]/95 px-2.5 py-1.5 shadow-[0_-8px_30px_rgba(0,0,0,0.78)] sm:gap-2.5 sm:px-3 sm:py-2">
            <div className="relative h-12 w-12 rounded-full border-2 border-slate-600 bg-[#0d1117] sm:h-16 sm:w-16">
              <svg viewBox="0 0 80 80" className="h-full w-full">
                <circle cx="40" cy="40" r="34" fill="none" stroke="#334155" strokeWidth="4" />
                <path d="M58 14 A 34 34 0 0 1 70 46" fill="none" stroke="#ef4444" strokeWidth="4" />
                <line
                  x1="40"
                  y1="40"
                  x2="40"
                  y2="14"
                  stroke="#fbbf24"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  transform={`rotate(${rpmAngleDeg} 40 40)`}
                />
                <circle cx="40" cy="40" r="4" fill="#cbd5e1" />
                <text x="40" y="64" textAnchor="middle" fill="#fbbf24" fontSize="9" fontWeight="800">
                  RPM
                </text>
              </svg>
            </div>
            <div className="relative h-16 w-16 rounded-full border-2 border-amber-400/50 bg-[#0d1117] sm:h-20 sm:w-20">
              <svg viewBox="0 0 90 90" className="h-full w-full">
                <circle cx="45" cy="45" r="38" fill="none" stroke="#475569" strokeWidth="4" />
                <path d="M62 15 A 38 38 0 0 1 80 50" fill="none" stroke="#ef4444" strokeWidth="3.2" opacity="0.85" />
                <line
                  x1="45"
                  y1="45"
                  x2="45"
                  y2="13"
                  stroke="#ef4444"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  transform={`rotate(${speedAngleDeg} 45 45)`}
                />
                <circle cx="45" cy="45" r="5" fill="#e2e8f0" />
                <text x="45" y="68" textAnchor="middle" fill="#38bdf8" fontSize="13" fontWeight="900">
                  {Math.round(speedKmh)}
                </text>
                <text x="45" y="77" textAnchor="middle" fill="#94a3b8" fontSize="6">
                  كم/س · {gearMode === 'R' ? 'R' : gearMode === 'N' ? 'N' : `G${autoGear}`}
                </text>
              </svg>
            </div>
            {vehicleKind !== 'bike' ? (
              <div className="overflow-hidden rounded-lg border-2 border-slate-600 bg-black shadow-inner">
                <canvas ref={gpsCanvasRef} width={110} height={68} className="block h-[68px] w-[110px]" />
              </div>
            ) : (
              <div className="hidden flex-col items-center justify-center rounded-lg border border-amber-400/35 bg-black/75 px-2.5 py-1 text-center sm:flex">
                <span className="text-[9px] font-bold text-amber-300/85">دراجة تكتيكية</span>
                <span className="text-lg font-black tabular-nums leading-tight text-emerald-300">
                  {Math.round(speedKmh)}
                </span>
                <span className="text-[9px] font-bold text-slate-400">
                  {gearMode === 'R' ? 'R' : gearMode === 'N' ? 'N' : `G${autoGear}`} · {onAsphalt ? 'أسفلت' : 'رمال'}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* BOTTOM-RIGHT: Visible 4x4 Button + Horizontal Automatic Shifter (P - R - N - D) cleanly above Brake & Gas Pedals */}
      <div className="pointer-events-auto fixed bottom-3 right-3 flex flex-col items-end gap-2 sm:bottom-4 sm:right-5">
        <div className="flex items-center gap-2">
          {vehicleKind !== 'bike' && (
            <button
              type="button"
              data-testid="vehicle-4x4-btn"
              aria-label="تبديل الدفع الرباعي 4x4"
              aria-pressed={driveMode === '4wd'}
              onClick={onToggleDriveMode}
              className={`flex h-9 items-center gap-1 rounded-xl border-2 px-2.5 text-[11px] font-black shadow-xl transition active:scale-95 ${
                vehicleStuck
                  ? 'animate-pulse border-amber-300 bg-rose-700 text-white shadow-[0_0_18px_rgba(245,158,11,0.75)]'
                  : driveMode === '4wd'
                    ? 'border-emerald-300 bg-emerald-600/90 text-white'
                    : 'border-white/45 bg-slate-950/75 text-white/85 hover:bg-white/15'
              }`}
            >
              <span>4x4</span>
              <span dir="rtl" className="text-[9px] font-bold opacity-90">
                {driveMode === '4wd' ? 'رباعي' : 'خلفي'}
              </span>
            </button>
          )}
          <div
            style={getControlStyle(customLayout, 'gearShifter')}
            className="flex flex-row items-center gap-1 rounded-xl border border-white/45 bg-slate-950/72 px-1.5 py-1 shadow-xl"
          >
            {(['P', 'R', 'N', 'D'] as const).map((slot) => (
              <button
                key={slot}
                type="button"
                aria-label={`ناقل الحركة ${slot}`}
                onClick={() => selectGearSlot(slot)}
                className={`h-7 w-8 rounded text-[11px] font-black transition ${
                  gearLabel === slot
                    ? 'bg-amber-400 text-slate-950 shadow'
                    : 'text-white/85 hover:bg-white/15'
                }`}
              >
                {slot}
              </button>
            ))}
          </div>
        </div>

        {/* Mounted Heavy Machine Gun / Turret Fire Button ("إطلاق سلاح العربة") */}
        {hasMountedWeapon && onFireWeapon && (
          <button
            type="button"
            data-testid="vehicle-weapon-fire-btn"
            aria-label="إطلاق سلاح العربة"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onFireWeapon(true);
            }}
            onPointerUp={() => onFireWeapon(false)}
            onPointerLeave={() => onFireWeapon(false)}
            onPointerCancel={() => onFireWeapon(false)}
            style={{ touchAction: 'none' }}
            className="flex items-center gap-2 rounded-xl border-2 border-amber-300 bg-gradient-to-b from-red-600/95 to-red-900/95 px-3.5 py-2 text-xs font-black text-white shadow-[0_0_20px_rgba(239,68,68,0.65)] transition active:scale-92 sm:px-4 sm:py-2.5 sm:text-sm"
          >
            <Crosshair className="h-4 w-4 text-amber-200 sm:h-5 sm:w-5" />
            <span dir="rtl">إطلاق سلاح العربة</span>
          </button>
        )}

        {/* Pedals row: NOS boost (subtle), Brake ("فرامل"), Gas ("وقود") */}
        <div className="flex items-end gap-2.5">
          <button
            type="button"
            aria-label="تعزيز السرعة"
            onPointerDown={() => onBoost?.(true)}
            onPointerUp={() => onBoost?.(false)}
            onPointerLeave={() => onBoost?.(false)}
            onPointerCancel={() => onBoost?.(false)}
            style={{ touchAction: 'none' }}
            className={`mb-2 flex h-11 w-11 items-center justify-center rounded-full border-2 shadow-lg transition active:scale-90 ${
              boostActive
                ? 'border-cyan-200 bg-cyan-500 text-slate-950'
                : 'border-sky-300/75 bg-sky-900/55 text-sky-200'
            }`}
          >
            <Zap className="h-5 w-5 fill-current" />
          </button>

          <div className="flex flex-col items-center gap-0.5" style={getControlStyle(customLayout, 'brakePedal')}>
            <button
              type="button"
              aria-label="فرامل"
              onPointerDown={(e) => {
                e.preventDefault();
                setBrake(true);
              }}
              onPointerUp={() => setBrake(false)}
              onPointerLeave={() => setBrake(false)}
              onPointerCancel={() => setBrake(false)}
              style={{ touchAction: 'none' }}
              className={`flex h-14 w-16 flex-col justify-between rounded-xl border-2 p-2 shadow-xl transition active:translate-y-1 sm:h-16 sm:w-20 ${
                brakeActive
                  ? 'border-rose-300 bg-gradient-to-b from-rose-500 to-rose-900'
                  : handbrakeActive
                    ? 'border-amber-300 bg-gradient-to-b from-amber-600 to-slate-900'
                    : 'border-slate-200/80 bg-gradient-to-b from-slate-300/85 to-slate-700/95'
              }`}
            >
              {[0, 1, 2].map((r) => (
                <div key={r} className="h-1.5 w-full rounded bg-slate-950/65" />
              ))}
            </button>
            <span className="hud-stroke text-[11px] font-black text-white">فرامل</span>
          </div>

          <div className="flex flex-col items-center gap-0.5" style={getControlStyle(customLayout, 'gasPedal')}>
            <button
              type="button"
              aria-label="وقود"
              onPointerDown={(e) => {
                e.preventDefault();
                setGas(true);
              }}
              onPointerUp={() => setGas(false)}
              onPointerLeave={() => setGas(false)}
              onPointerCancel={() => setGas(false)}
              style={{ touchAction: 'none' }}
              className={`grid h-22 w-12 grid-cols-3 gap-1 rounded-xl border-2 p-1.5 shadow-xl transition active:translate-y-1 sm:h-26 sm:w-14 ${
                gasActive
                  ? 'border-emerald-300 bg-gradient-to-b from-emerald-400 to-emerald-800'
                  : 'border-slate-200/80 bg-gradient-to-b from-slate-200/90 to-slate-700/95'
              }`}
            >
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="h-1.5 w-1.5 rounded-full bg-slate-950/60" />
              ))}
            </button>
            <span className="hud-stroke text-[11px] font-black text-white">وقود</span>
          </div>
        </div>
      </div>
    </div>
  );
};
