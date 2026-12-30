import React, { useRef, useState } from 'react';
import { Backpack, Car, Crosshair, Plane, RefreshCw, Shield, Target } from 'lucide-react';
import { ARABIC_LABELS, type WeaponId } from '../game/worldLayout';
import { TraversalMode } from '../game/engine';

interface TouchControlsProps {
  visible: boolean;
  traversal: TraversalMode;
  nearElevator: boolean;
  nearVehicle?: boolean;
  nearJet?: boolean;
  nearDrone?: boolean;
  weaponId?: WeaponId;
  prone?: boolean;
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onFireChange: (firing: boolean) => void;
  onAdsToggle: () => void;
  onReload: () => void;
  onSwitchWeapon: (wid?: WeaponId) => void;
  onJump: () => void;
  onCrouch: () => void;
  onProne?: () => void;
  onInteract: () => void;
  onOpenElevator: () => void;
  onBoardJet: () => void;
  onOpenDrone?: () => void;
  onTogglePerspective: () => void;
  onThrottle: (delta: number) => void;
  onMissile: () => void;
  onParachute: () => void;
}

const CIRCLE_ICON_BTN =
  'flex items-center justify-center rounded-full border-2 border-white/55 bg-[#12100c]/48 text-white shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform active:scale-92';

/** Bullet diagonal SVG icon matching the PUBG Mobile reference screenshot */
function BulletIcon({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} fill="currentColor" aria-hidden="true">
      <g transform="rotate(-45 18 18)">
        <path d="M14 28h8v3h-8zM14.5 14h7v13h-7zM18 4c-2.6 3.5-3.5 6.8-3.5 10h7c0-3.2-.9-6.5-3.5-10z" />
      </g>
    </svg>
  );
}

/** Quad-rotor drone SVG icon */
function DroneSvgIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <circle cx="8" cy="8" r="4" />
      <circle cx="24" cy="8" r="4" />
      <circle cx="8" cy="24" r="4" />
      <circle cx="24" cy="24" r="4" />
      <path d="M11 11l10 10M21 11L11 21" />
      <rect x="13" y="13" width="6" height="6" rx="1.5" fill="currentColor" />
    </svg>
  );
}

/** Running man sprint icon inside thumbstick knob */
function SprintIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <circle cx="15" cy="4.5" r="2" />
      <path d="M12.5 8l-3.5 1.5-2 4 2 .8 1.5-2.6 2-.6-1.2 4.4-4.3 4.5 1.7 1.4 3.8-4 1.3 4.6h2.2l-1.5-6.2 1.2-2.8 2 1.8 2.3-1.2-.9-1.8-1.4.7-2.2-2.4c-.6-.6-1.4-.9-2.2-.6z" />
    </svg>
  );
}

/** Crouch silhouette icon */
function CrouchIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="5.5" r="2" />
      <path d="M10.5 8.5l4 1.2 2.5 3.3-1.6 1.2-1.8-2.2-2.1 1.4 2.5 2.6v4.5h-2.1v-3.5l-2.6-2.4-2 3.1-1.7-1.1 2.2-4 1.4-2.5z" />
    </svg>
  );
}

/** Prone silhouette icon */
function ProneIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <circle cx="18.5" cy="11.5" r="2" />
      <path d="M3 16l5-1 4.5-2.5 3.8 1.5v2H3z" />
      <rect x="13" y="13.8" width="9" height="1.5" rx="0.5" />
    </svg>
  );
}

export function TouchControls(props: TouchControlsProps) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const stickPointerId = useRef<number | null>(null);
  const stickOrigin = useRef<{ x: number; y: number } | null>(null);
  const stickMaxR = useRef<number>(36);
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number } | null>(null);

  if (!props.visible) return null;

  const handleStickStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (stickPointerId.current !== null) return;
    stickPointerId.current = e.pointerId;
    const r = e.currentTarget.getBoundingClientRect();
    stickOrigin.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    stickMaxR.current = Math.max(24, r.width * 0.34);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId || !stickOrigin.current) return;
    const maxR = stickMaxR.current;
    const dx = e.clientX - stickOrigin.current.x;
    const dy = e.clientY - stickOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    setKnob({ x: kx, y: ky });
    props.onMove(kx / maxR, -ky / maxR);
  };

  const handleStickEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    stickPointerId.current = null;
    stickOrigin.current = null;
    setKnob({ x: 0, y: 0 });
    props.onMove(0, 0);
  };

  const handleLookStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId || !lookLast.current) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    props.onLook(dx * 1.4, dy * 1.4);
  };

  const handleLookEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
    lookLast.current = null;
  };

  const inJet = props.traversal === 'jet';

  return (
    <div dir="ltr" data-testid="touch-controls" className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Right half translucent drag-look area */}
      <div
        aria-label="منطقة النظر"
        className="pointer-events-auto absolute right-0 top-[120px] bottom-[210px] w-[52%] touch-none"
        onPointerDown={handleLookStart}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookEnd}
        onPointerCancel={handleLookEnd}
      />

      {/* RIGHT-MIDDLE CONTEXTUAL ROW: Vehicle | Drone (FPV) | Plane (matches reference e550f2ed.jpg) */}
      {!inJet && (
        <div className="pointer-events-auto fixed right-3 top-[40%] flex -translate-y-1/2 items-center gap-2.5 sm:right-5">
          <button
            type="button"
            aria-label="ركوب مركبة"
            onClick={props.onInteract}
            className={`${CIRCLE_ICON_BTN} h-12 w-12 flex-col gap-0.5 sm:h-14 sm:w-14 ${
              props.nearVehicle ? 'border-[#fbbf24] bg-[#78350f]/65 text-[#fef3c7]' : ''
            }`}
          >
            <Car className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>
          <button
            type="button"
            aria-label="تشغيل الدرون"
            onClick={() => (props.onOpenDrone ? props.onOpenDrone() : props.onInteract())}
            className={`${CIRCLE_ICON_BTN} h-12 w-12 sm:h-14 sm:w-14 ${
              props.nearDrone ? 'border-[#34d399] bg-[#064e3b]/65 text-[#a7f3d0]' : ''
            }`}
          >
            <DroneSvgIcon className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>
          <button
            type="button"
            aria-label="ركوب الطائرة"
            onClick={props.onBoardJet}
            className={`${CIRCLE_ICON_BTN} h-12 w-12 sm:h-14 sm:w-14 ${
              props.nearJet ? 'border-[#38bdf8] bg-[#0c4a6e]/65 text-[#e0f2fe]' : ''
            }`}
          >
            <Plane className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>
        </div>
      )}

      {/* LEFT SIDE: Secondary Floating Bullet Fire Button (above joystick) */}
      {!inJet && (
        <button
          type="button"
          aria-label={ARABIC_LABELS.touch.fire}
          onPointerDown={(e) => {
            e.stopPropagation();
            props.onFireChange(true);
          }}
          onPointerUp={() => props.onFireChange(false)}
          onPointerCancel={() => props.onFireChange(false)}
          style={{ left: 'calc(1.1rem + env(safe-area-inset-left, 0px))', bottom: '12.5rem' }}
          className={`${CIRCLE_ICON_BTN} pointer-events-auto fixed h-14 w-14 touch-none border-white/65 sm:h-16 sm:w-16`}
        >
          <BulletIcon className="h-7 w-7 sm:h-8 sm:w-8" />
        </button>
      )}

      {/* BOTTOM-LEFT: 360° Virtual Thumbstick with Running-Man Sprint Icon */}
      <div
        aria-label="عصا الحركة"
        onPointerDown={handleStickStart}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickEnd}
        onPointerCancel={handleStickEnd}
        style={{
          bottom: 'calc(4.6rem + env(safe-area-inset-bottom, 0px))',
          left: 'calc(4.4rem + env(safe-area-inset-left, 0px))',
        }}
        className="pointer-events-auto fixed flex h-24 w-24 touch-none items-center justify-center rounded-full border-2 border-white/35 bg-[#12100c]/32 shadow-lg sm:h-28 sm:w-28"
      >
        <div className="pointer-events-none absolute inset-2 rounded-full border border-white/20" />
        <div
          className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/85 bg-white/30 text-white shadow-md sm:h-12 sm:w-12"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        >
          <SprintIcon className="h-6 w-6" />
        </div>
      </div>

      {/* BOTTOM-LEFT CORNER: Backpack / Equipment Button */}
      <button
        type="button"
        aria-label="تبديل السلاح"
        onClick={() => props.onSwitchWeapon()}
        style={{
          bottom: 'calc(0.9rem + env(safe-area-inset-bottom, 0px))',
          left: 'calc(1.1rem + env(safe-area-inset-left, 0px))',
        }}
        className={`${CIRCLE_ICON_BTN} pointer-events-auto fixed h-12 w-12 sm:h-14 sm:w-14`}
      >
        <Backpack className="h-5 w-5 sm:h-6 sm:w-6" />
      </button>

      {/* BOTTOM-RIGHT: PUBG Mobile Action Cluster (Big Fire, Scope, Jump, Crouch, Prone, Weapon Wheel + Reload) */}
      <div
        style={{
          bottom: 'calc(0.85rem + env(safe-area-inset-bottom, 0px))',
          right: 'calc(0.85rem + env(safe-area-inset-right, 0px))',
        }}
        className="pointer-events-auto fixed h-[215px] w-[265px] touch-none sm:h-[240px] sm:w-[295px]"
      >
        {inJet ? (
          <div className="flex h-full flex-col items-end justify-end gap-2.5">
            <div className="flex gap-2">
              <button
                type="button"
                aria-label="دفع +"
                onClick={() => props.onThrottle(0.2)}
                className={`${CIRCLE_ICON_BTN} h-12 w-16 text-xs font-black text-[#5eead4]`}
              >
                {ARABIC_LABELS.touch.throttleUp}
              </button>
              <button
                type="button"
                aria-label="دفع -"
                onClick={() => props.onThrottle(-0.2)}
                className={`${CIRCLE_ICON_BTN} h-12 w-16 text-xs font-black text-[#f5d287]`}
              >
                {ARABIC_LABELS.touch.throttleDown}
              </button>
              <button
                type="button"
                aria-label="مظلة"
                onClick={props.onParachute}
                className={`${CIRCLE_ICON_BTN} h-12 w-14 border-[#38bdf8]`}
              >
                <Shield className="h-5 w-5 text-[#38bdf8]" />
              </button>
            </div>
            <button
              type="button"
              aria-label="صواريخ"
              onClick={props.onMissile}
              className={`${CIRCLE_ICON_BTN} h-16 w-16 border-[#fbbf24] bg-[#b45309]/75`}
            >
              <Target className="h-8 w-8" />
            </button>
          </div>
        ) : (
          <>
            {/* Scope / ADS crosshair button (upper right) */}
            <button
              type="button"
              aria-label={ARABIC_LABELS.touch.aim}
              onClick={props.onAdsToggle}
              className={`${CIRCLE_ICON_BTN} absolute right-0 top-0 h-13 w-13 sm:h-14 sm:w-14`}
            >
              <Crosshair className="h-6 w-6 sm:h-7 sm:w-7" />
            </button>

            {/* Jump / Sprint button (mid right) */}
            <button
              type="button"
              aria-label={ARABIC_LABELS.touch.jump}
              onClick={props.onJump}
              className={`${CIRCLE_ICON_BTN} absolute right-0 top-[68px] h-12 w-12 sm:h-14 sm:w-14`}
            >
              <SprintIcon className="h-6 w-6" />
            </button>

            {/* Prone silhouette button (bottom far right) */}
            <button
              type="button"
              aria-label="انبطاح"
              onClick={() => props.onProne?.()}
              className={`${CIRCLE_ICON_BTN} absolute bottom-2 right-0 h-12 w-12 sm:h-13 sm:w-13 ${
                props.prone ? 'border-[#fbbf24] bg-[#92400e]/65' : ''
              }`}
            >
              <ProneIcon className="h-6 w-6" />
            </button>

            {/* Crouch silhouette button (bottom center-right) */}
            <button
              type="button"
              aria-label={ARABIC_LABELS.touch.crouch}
              onClick={props.onCrouch}
              className={`${CIRCLE_ICON_BTN} absolute bottom-0 right-[66px] h-12 w-12 sm:h-13 sm:w-13`}
            >
              <CrouchIcon className="h-6 w-6" />
            </button>

            {/* LARGE PRIMARY BULLET FIRE BUTTON */}
            <button
              type="button"
              aria-label="إطلاق رئيسي"
              onPointerDown={(e) => {
                e.stopPropagation();
                props.onFireChange(true);
              }}
              onPointerUp={() => props.onFireChange(false)}
              onPointerCancel={() => props.onFireChange(false)}
              className={`${CIRCLE_ICON_BTN} absolute right-[66px] top-[52px] h-[74px] w-[74px] border-white/75 bg-white/18 sm:h-[82px] sm:w-[82px]`}
            >
              <BulletIcon className="h-10 w-10 sm:h-11 sm:w-11" />
            </button>

            {/* CURVED WEAPON WHEEL ARC (Rifle / Pistol / RPG / Reload) */}
            <div className="absolute bottom-0 left-0 flex h-[112px] w-[112px] items-center justify-center rounded-full border-2 border-white/35 bg-[#12100c]/45 shadow-lg sm:h-[124px] sm:w-[124px]">
              {/* Top: Rifle */}
              <button
                type="button"
                aria-label="رشاش"
                onClick={() => props.onSwitchWeapon('rifle')}
                className={`absolute top-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                  props.weaponId === 'rifle' ? 'bg-amber-400 text-black' : 'text-white/90'
                }`}
              >
                رشاش
              </button>
              {/* Right: Pistol */}
              <button
                type="button"
                aria-label="مسدس"
                onClick={() => props.onSwitchWeapon('pistol')}
                className={`absolute right-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                  props.weaponId === 'pistol' ? 'bg-amber-400 text-black' : 'text-white/90'
                }`}
              >
                مسدس
              </button>
              {/* Left: RPG */}
              <button
                type="button"
                aria-label="بازوكا"
                onClick={() => props.onSwitchWeapon('rpg')}
                className={`absolute left-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                  props.weaponId === 'rpg' ? 'bg-amber-400 text-black' : 'text-white/90'
                }`}
              >
                بازوكا
              </button>
              {/* Bottom-center: Reload Icon */}
              <button
                type="button"
                aria-label={ARABIC_LABELS.touch.reload}
                onClick={props.onReload}
                className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/65 bg-slate-900/75 text-white active:scale-90"
              >
                <RefreshCw className="h-5 w-5" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
