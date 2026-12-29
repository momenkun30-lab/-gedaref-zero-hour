import React, { useRef, useState } from 'react';
import { Eye, LogOut, Volume2 } from 'lucide-react';
import { DriveMode, GearMode, GroundVehicleKind } from '../game/vehiclePhysics';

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
  vehicleKind: GroundVehicleKind;
  onAsphalt: boolean;
  thirdPerson: boolean;
  onSteer: (value: number) => void;
  onPedals: (gas: boolean, brake: boolean) => void;
  onHandbrake: (active: boolean) => void;
  onSetGear: (gear: GearMode) => void;
  onToggleDriveMode: () => void;
  onHorn: (active: boolean) => void;
  onToggleCamera: () => void;
  onExit: () => void;
}

const VEHICLE_NAMES_AR: Record<GroundVehicleKind, string> = {
  vehicle: 'مدرعة ٤×٤',
  pickup: 'شاحنة قتالية',
  truck: 'شاحنة نقل جنود',
  tank: 'دبابة قتال',
};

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
  vehicleKind,
  onAsphalt,
  thirdPerson,
  onSteer,
  onPedals,
  onHandbrake,
  onSetGear,
  onToggleDriveMode,
  onHorn,
  onToggleCamera,
  onExit,
}) => {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const wheelPointerId = useRef<number | null>(null);
  const startAngleRef = useRef(0);
  const [draggingSteer, setDraggingSteer] = useState(false);

  const gasDownRef = useRef(false);
  const brakeDownRef = useRef(false);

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
    const normalized = Math.max(-1, Math.min(1, delta / (Math.PI * 0.65)));
    onSteer(normalized);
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

  const wheelDeg = Math.max(-180, Math.min(180, steerAngle01 * 145));
  const rpmPct = Math.round(Math.max(0, Math.min(1, rpm01)) * 100);
  const rpmColor = rpmPct > 84 ? '#ef4444' : rpmPct > 65 ? '#f59e0b' : '#22c5a6';

  return (
    <div dir="rtl" className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Top quick controls: below top-left utility icons & clear of top-right minimap on mobile, centered on desktop */}
      <div className="pointer-events-auto absolute top-14 left-2.5 flex max-w-[218px] flex-wrap items-center gap-1 rounded-xl border border-amber-400/25 bg-slate-950/78 px-2 py-1.5 text-[10px] font-bold text-slate-100 shadow-lg sm:top-3 sm:left-1/2 sm:max-w-none sm:-translate-x-1/2 sm:flex-nowrap sm:gap-2 sm:px-3 sm:text-xs">
        <span className="text-amber-300">{VEHICLE_NAMES_AR[vehicleKind]}</span>
        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-slate-200 sm:text-[10px]">
          {onAsphalt ? 'أسفلت' : 'صحراء'}
        </span>
        <button
          type="button"
          onPointerDown={() => onHorn(true)}
          onPointerUp={() => onHorn(false)}
          onPointerLeave={() => onHorn(false)}
          onPointerCancel={() => onHorn(false)}
          className="flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-500/20 px-2 py-1 text-amber-200 active:scale-95"
        >
          <Volume2 className="h-3.5 w-3.5" />
          <span>بوري</span>
        </button>
        <button
          type="button"
          onClick={onToggleCamera}
          className="flex items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/20 px-2 py-1 text-sky-200 active:scale-95"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>{thirdPerson ? 'منظور داخلي' : 'منظور خارجي'}</span>
        </button>
        <button
          type="button"
          onClick={onExit}
          className="flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-600/30 px-2 py-1 text-rose-100 active:scale-95"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>خروج</span>
        </button>
      </div>

      {/* Bottom-left: Interactive Rotatable Steering Wheel ("دركسون") */}
      <div className="pointer-events-auto absolute bottom-3 left-3 flex flex-col items-center gap-1 sm:bottom-5 sm:left-6">
        <div
          ref={wheelRef}
          onPointerDown={handleWheelDown}
          onPointerMove={handleWheelMove}
          onPointerUp={handleWheelUp}
          onPointerCancel={handleWheelUp}
          style={{ touchAction: 'none' }}
          className={`flex h-24 w-24 cursor-grab items-center justify-center rounded-full border-2 bg-slate-950/60 shadow-xl active:cursor-grabbing sm:h-36 sm:w-36 ${
            draggingSteer ? 'border-amber-400/80' : 'border-white/25'
          }`}
        >
          <svg
            viewBox="0 0 120 120"
            className="h-[92%] w-[92%] transition-transform duration-75"
            style={{ transform: `rotate(${wheelDeg}deg)` }}
          >
            {/* Outer rim */}
            <circle cx="60" cy="60" r="46" fill="none" stroke="#1e293b" strokeWidth="12" />
            <circle cx="60" cy="60" r="46" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeDasharray="16 8" />
            {/* Top center alignment stripe */}
            <rect x="56" y="8" width="8" height="12" rx="2" fill="#f59e0b" />
            {/* Spokes */}
            <line x1="18" y1="60" x2="102" y2="60" stroke="#475569" strokeWidth="9" strokeLinecap="round" />
            <line x1="60" y1="60" x2="60" y2="102" stroke="#475569" strokeWidth="10" strokeLinecap="round" />
            {/* Hub */}
            <circle cx="60" cy="60" r="15" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2.5" />
            <circle cx="60" cy="60" r="5" fill="#f59e0b" />
          </svg>
        </div>
        <span className="rounded-md bg-slate-950/75 px-2 py-0.5 text-[10px] font-bold text-slate-200 sm:text-xs">
          دركسون
        </span>
      </div>

      {/* Speedometer, RPM Bar, Gear Selector (D أمام / R رجوع) & RWD/4WD Toggle: stacked neatly above steering/pedals on mobile */}
      <div className="pointer-events-auto absolute bottom-38 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1 rounded-2xl border border-white/15 bg-slate-950/82 px-3 py-1.5 text-slate-100 shadow-2xl sm:bottom-5 sm:gap-2 sm:px-4 sm:py-2.5">
        {/* Speed + Gear + RPM */}
        <div className="flex w-full items-center justify-between gap-3">
          <div className="flex items-baseline gap-1">
            <span className="font-mono text-2xl font-black tracking-tight text-white sm:text-3xl">
              {Math.round(speedKmh)}
            </span>
            <span className="text-[10px] font-bold text-slate-300 sm:text-xs">كم/س</span>
          </div>
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-lg border text-lg font-black sm:h-10 sm:w-10 ${
              gearMode === 'R'
                ? 'border-rose-400/60 bg-rose-500/25 text-rose-200'
                : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
            }`}
          >
            {gearMode === 'R' ? 'R' : Math.max(1, autoGear)}
          </div>
        </div>

        {/* RPM bar */}
        <div className="h-2 w-40 overflow-hidden rounded-full bg-slate-800 sm:w-52">
          <div
            className="h-full transition-all duration-75"
            style={{ width: `${rpmPct}%`, backgroundColor: rpmColor }}
          />
        </div>

        {/* D/R Gear & RWD/4WD Toggles */}
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <button
            type="button"
            onClick={() => onSetGear('D')}
            className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition active:scale-95 sm:px-2.5 sm:text-xs ${
              gearMode === 'D'
                ? 'border-emerald-400 bg-emerald-500/30 text-emerald-100'
                : 'border-white/15 bg-white/5 text-slate-300'
            }`}
          >
            D أمام
          </button>
          <button
            type="button"
            onClick={() => onSetGear('R')}
            className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition active:scale-95 sm:px-2.5 sm:text-xs ${
              gearMode === 'R'
                ? 'border-rose-400 bg-rose-500/30 text-rose-100'
                : 'border-white/15 bg-white/5 text-slate-300'
            }`}
          >
            R رجوع
          </button>
          <button
            type="button"
            onClick={onToggleDriveMode}
            className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold transition active:scale-95 sm:gap-1.5 sm:px-2.5 sm:text-xs ${
              driveMode === '4wd'
                ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                : 'border-sky-400/50 bg-sky-500/20 text-sky-100'
            }`}
          >
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                driveMode === '4wd' ? 'bg-amber-400 shadow-[0_0_6px_#fbbf24]' : 'bg-sky-400'
              }`}
            />
            <span>{driveMode === '4wd' ? 'دفع رباعي' : 'دفع خلفي'}</span>
          </button>
        </div>
      </div>

      {/* Bottom-right: Separate Metallic Gas ("بنزين"), Brake ("فرامل") & Handbrake ("فرامل يد") Pedals */}
      <div className="pointer-events-auto absolute right-3 bottom-3 flex flex-col items-end gap-2 sm:right-6 sm:bottom-5">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onHandbrake(true);
          }}
          onPointerUp={() => onHandbrake(false)}
          onPointerLeave={() => onHandbrake(false)}
          onPointerCancel={() => onHandbrake(false)}
          style={{ touchAction: 'none' }}
          className={`rounded-lg border px-3 py-1 text-[11px] font-bold transition active:scale-95 ${
            handbrakeActive
              ? 'border-rose-400 bg-rose-600/70 text-white'
              : 'border-white/25 bg-slate-950/75 text-slate-200'
          }`}
        >
          فرامل يد
        </button>

        <div className="flex items-end gap-2.5" dir="ltr">
          {/* Brake Pedal (LEFT) */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              setBrake(true);
            }}
            onPointerUp={() => setBrake(false)}
            onPointerLeave={() => setBrake(false)}
            onPointerCancel={() => setBrake(false)}
            style={{ touchAction: 'none' }}
            className={`flex h-16 w-12 flex-col items-center justify-between rounded-xl border-2 p-1.5 shadow-xl transition active:translate-y-1 sm:h-24 sm:w-16 sm:p-2 ${
              brakeActive
                ? 'border-rose-400 bg-gradient-to-b from-rose-500/80 to-rose-900/90 text-white shadow-rose-500/40'
                : 'border-slate-400/50 bg-gradient-to-b from-slate-700/85 to-slate-900/95 text-slate-100'
            }`}
          >
            <div className="flex w-full flex-col gap-1">
              <div className="h-1 w-full rounded bg-white/30" />
              <div className="h-1 w-full rounded bg-white/30" />
              <div className="h-1 w-full rounded bg-white/30" />
            </div>
            <span className="text-[11px] font-black">فرامل</span>
          </button>

          {/* Gas Pedal (RIGHT, taller) */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              setGas(true);
            }}
            onPointerUp={() => setGas(false)}
            onPointerLeave={() => setGas(false)}
            onPointerCancel={() => setGas(false)}
            style={{ touchAction: 'none' }}
            className={`flex h-22 w-12 flex-col items-center justify-between rounded-xl border-2 p-1.5 shadow-xl transition active:translate-y-1 sm:h-32 sm:w-16 sm:p-2 ${
              gasActive
                ? 'border-emerald-300 bg-gradient-to-b from-emerald-500/80 to-emerald-900/90 text-white shadow-emerald-500/40'
                : 'border-slate-400/50 bg-gradient-to-b from-slate-700/85 to-slate-900/95 text-slate-100'
            }`}
          >
            <div className="flex w-full flex-col gap-1.5">
              <div className="h-1 w-full rounded bg-white/30" />
              <div className="h-1 w-full rounded bg-white/30" />
              <div className="h-1 w-full rounded bg-white/30" />
              <div className="h-1 w-full rounded bg-white/30" />
            </div>
            <span className="text-[11px] font-black">بنزين</span>
          </button>
        </div>
      </div>
    </div>
  );
};
