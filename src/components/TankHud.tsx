import React, { useRef } from 'react';
import { Crosshair, Eye, LogOut, Power } from 'lucide-react';

interface TankHudProps {
  speedKmh: number;
  ammo: number;
  onAsphalt: boolean;
  thirdPerson: boolean;
  engineRunning?: boolean;
  onToggleEngine?: () => void;
  onMoveInput: (fwd: number, turn: number, strafe: number) => void;
  onTurretLook: (dx: number, dy: number) => void;
  onFireCannon: () => void;
  onToggleCamera: () => void;
  onExit: () => void;
}

export const TankHud: React.FC<TankHudProps> = ({
  speedKmh,
  ammo,
  onAsphalt,
  thirdPerson,
  engineRunning = true,
  onToggleEngine,
  onMoveInput,
  onTurretLook,
  onFireCannon,
  onToggleCamera,
  onExit,
}) => {
  const activeRef = useRef({ fwd: 0, turn: 0, strafe: 0 });
  const lookPointerRef = useRef<{ id: number; x: number; y: number } | null>(null);

  const emitMove = () => {
    const a = activeRef.current;
    onMoveInput(a.fwd, a.turn, a.strafe);
  };

  const setKey = (key: 'fwd' | 'turn' | 'strafe', val: number) => {
    activeRef.current[key] = val;
    emitMove();
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    lookPointerRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lookPointerRef.current || lookPointerRef.current.id !== e.pointerId) return;
    const dx = e.clientX - lookPointerRef.current.x;
    const dy = e.clientY - lookPointerRef.current.y;
    lookPointerRef.current.x = e.clientX;
    lookPointerRef.current.y = e.clientY;
    onTurretLook(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerRef.current?.id === e.pointerId) {
      lookPointerRef.current = null;
    }
  };

  const btnCls =
    'flex select-none items-center justify-center rounded-xl border border-amber-300/35 bg-slate-950/78 px-3 py-2.5 text-xs font-black text-amber-100 shadow-lg active:scale-95 active:bg-amber-500/40 sm:text-sm';

  return (
    <div dir="rtl" className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Upper-screen independent 360° turret drag zone */}
      <div
        className="pointer-events-auto fixed inset-x-0 top-16 bottom-44"
        style={{ touchAction: 'none' }}
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        aria-label="تدوير البرج"
      />

      {/* Top quick bar — guaranteed gap clear of top-left minimap on all mobile widths */}
      <div className="pointer-events-auto absolute top-2.5 right-2.5 left-[128px] flex flex-wrap items-center justify-center gap-1 rounded-xl border border-amber-400/30 bg-slate-950/82 px-2 py-1 text-[10px] font-bold text-slate-100 shadow-lg sm:top-3 sm:right-auto sm:left-1/2 sm:max-w-none sm:-translate-x-1/2 sm:gap-1.5 sm:px-2.5 sm:py-1.5 sm:text-xs">
        <span className="text-amber-300">دبابة قتال</span>
        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px]">{onAsphalt ? 'أسفلت' : 'صحراء'}</span>
        <span className="font-mono text-emerald-300">{Math.round(speedKmh)} كم/س</span>
        <span className="font-mono text-sky-300">الذخيرة: {ammo}</span>
        <button
          type="button"
          data-testid="tank-engine-btn"
          onClick={onToggleEngine}
          className={`flex items-center gap-1 rounded-lg border px-2 py-1 font-black active:scale-95 ${
            engineRunning
              ? 'border-emerald-400/50 bg-emerald-600/35 text-emerald-100'
              : 'animate-pulse border-emerald-300 bg-emerald-700/95 text-white shadow-[0_0_16px_rgba(16,185,129,0.7)]'
          }`}
        >
          <Power className="h-3.5 w-3.5" />
          <span>{engineRunning ? 'المحرك يعمل' : 'تشغيل المحرك'}</span>
        </button>
        <button
          type="button"
          onClick={onToggleCamera}
          className="flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/20 px-2 py-1 text-sky-200 active:scale-95"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>{thirdPerson ? 'منظور داخلي' : 'منظور'}</span>
        </button>
        <button
          type="button"
          onClick={onExit}
          className="flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-600/30 px-2 py-1 text-rose-100 active:scale-95"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>خروج</span>
        </button>
      </div>

      {/* Prominent Start Engine prompt when tank engine is off */}
      {!engineRunning && (
        <button
          type="button"
          data-testid="tank-start-engine-overlay"
          onClick={onToggleEngine}
          className="pointer-events-auto fixed top-16 left-1/2 flex -translate-x-1/2 animate-pulse items-center gap-2 rounded-2xl border-2 border-emerald-300 bg-emerald-700/95 px-5 py-2.5 text-sm font-black text-white shadow-[0_0_28px_rgba(16,185,129,0.75)] active:scale-95"
        >
          <Power className="h-5 w-5" />
          <span>تشغيل محرك الدبابة</span>
        </button>
      )}

      {/* Bottom-left: Directional Drive Pad + Sideways Crab Maneuver ("طرف يمين / طرف شمال") */}
      <div className="pointer-events-auto absolute bottom-3 left-3 flex flex-col gap-1.5 sm:bottom-5 sm:left-6" style={{ touchAction: 'none' }}>
        <div className="grid grid-cols-3 gap-1.5">
          <div />
          <button
            type="button"
            className={btnCls}
            onPointerDown={(e) => { e.preventDefault(); setKey('fwd', 1); }}
            onPointerUp={() => setKey('fwd', 0)}
            onPointerLeave={() => setKey('fwd', 0)}
            onPointerCancel={() => setKey('fwd', 0)}
          >
            أمام
          </button>
          <div />
          <button
            type="button"
            className={btnCls}
            onPointerDown={(e) => { e.preventDefault(); setKey('turn', -1); }}
            onPointerUp={() => setKey('turn', 0)}
            onPointerLeave={() => setKey('turn', 0)}
            onPointerCancel={() => setKey('turn', 0)}
          >
            يمين
          </button>
          <button
            type="button"
            className={btnCls}
            onPointerDown={(e) => { e.preventDefault(); setKey('fwd', -1); }}
            onPointerUp={() => setKey('fwd', 0)}
            onPointerLeave={() => setKey('fwd', 0)}
            onPointerCancel={() => setKey('fwd', 0)}
          >
            خلف
          </button>
          <button
            type="button"
            className={btnCls}
            onPointerDown={(e) => { e.preventDefault(); setKey('turn', 1); }}
            onPointerUp={() => setKey('turn', 0)}
            onPointerLeave={() => setKey('turn', 0)}
            onPointerCancel={() => setKey('turn', 0)}
          >
            شمال
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            className="rounded-xl border border-teal-300/35 bg-slate-950/78 px-2.5 py-2 text-[11px] font-black text-teal-200 shadow-lg active:scale-95 active:bg-teal-500/35"
            onPointerDown={(e) => { e.preventDefault(); setKey('strafe', -1); }}
            onPointerUp={() => setKey('strafe', 0)}
            onPointerLeave={() => setKey('strafe', 0)}
            onPointerCancel={() => setKey('strafe', 0)}
          >
            طرف يمين
          </button>
          <button
            type="button"
            className="rounded-xl border border-teal-300/35 bg-slate-950/78 px-2.5 py-2 text-[11px] font-black text-teal-200 shadow-lg active:scale-95 active:bg-teal-500/35"
            onPointerDown={(e) => { e.preventDefault(); setKey('strafe', 1); }}
            onPointerUp={() => setKey('strafe', 0)}
            onPointerLeave={() => setKey('strafe', 0)}
            onPointerCancel={() => setKey('strafe', 0)}
          >
            طرف شمال
          </button>
        </div>
      </div>

      {/* Bottom-right: Fire Main Cannon + Turret Hint */}
      <div className="pointer-events-auto absolute right-3 bottom-4 flex flex-col items-end gap-2 sm:right-6 sm:bottom-6">
        <div className="rounded-md bg-slate-950/75 px-2.5 py-1 text-[10px] font-bold text-slate-300">
          تدوير البرج: اسحب الشاشة
        </div>
        <button
          type="button"
          onPointerDown={(e) => { e.preventDefault(); onFireCannon(); }}
          className="flex h-20 w-28 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-rose-300/70 bg-rose-700/85 text-sm font-black text-white shadow-2xl active:scale-95 sm:h-24 sm:w-32 sm:text-base"
        >
          <Crosshair className="h-6 w-6" />
          <span>إطلاق المدفع</span>
        </button>
      </div>
    </div>
  );
};
