import React, { useRef, useState } from 'react';
import { Backpack, Car, ChevronDown, ChevronUp, Crosshair, Eye, Hand, Plane, RefreshCw, Shield, Target } from 'lucide-react';
import { ARABIC_LABELS, WEAPONS, type WeaponId } from '../game/worldLayout';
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
  onThrottleHold?: (delta: number) => void;
  jetAirborne?: boolean;
  jetGearDown?: boolean;
  onToggleGear?: () => void;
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
  // Prevent mobile tap drop / double-fire between pointerDown & click (must stay above early return!)
  const lastTapRef = useRef<Record<string, number>>({});
  const guardedTap = (key: string, fn: () => void) => {
    const now = performance.now();
    if (now - (lastTapRef.current[key] ?? 0) < 280) return;
    lastTapRef.current[key] = now;
    fn();
  };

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
    if (lookPointerId.current !== null || e.pointerId === stickPointerId.current) return;
    lookPointerId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore capture failure on synthetic pointers */
    }
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId || !lookLast.current) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    if (dx === 0 && dy === 0) return;
    lookLast.current = { x: e.clientX, y: e.clientY };
    props.onLook(dx * 2.15, dy * 1.85);
  };

  const handleLookEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
    lookLast.current = null;
  };

  const inJet = props.traversal === 'jet';
  const activeWeapon = props.weaponId ? WEAPONS[props.weaponId] : WEAPONS.rifle;

  return (
    <div dir="ltr" data-testid="touch-controls" className="pointer-events-none fixed inset-0 z-10 select-none">
      {/* Full playfield background drag-look surface (z-0, sits strictly behind all HUD & buttons) */}
      <div
        aria-label="منطقة النظر"
        className="pointer-events-auto absolute inset-0 z-0 touch-none"
        onPointerDown={handleLookStart}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookEnd}
        onPointerCancel={handleLookEnd}
        onLostPointerCapture={handleLookEnd}
      />

      {/* RIGHT-MIDDLE CONTEXTUAL ROW: Vehicle | Drone (FPV) | Plane (clear below ammo pill & above ADS on landscape phones!) */}
      {!inJet && (
        <div className="pointer-events-auto fixed right-3 top-[104px] z-20 flex -translate-y-1/2 items-center gap-2 sm:right-5 sm:gap-2.5 lg:top-[38%]">
          <button
            type="button"
            data-testid="touch-mount-vehicle"
            aria-label="ركوب مركبة"
            onPointerDown={(e) => {
              e.stopPropagation();
              guardedTap('interact', props.onInteract);
            }}
            onClick={(e) => {
              e.stopPropagation();
              guardedTap('interact', props.onInteract);
            }}
            className={`${CIRCLE_ICON_BTN} h-11 w-11 flex-col gap-0.5 touch-none lg:h-14 lg:w-14 ${
              props.nearVehicle ? 'border-[#fbbf24] bg-[#78350f]/75 text-[#fef3c7] ring-2 ring-[#fbbf24]/50' : ''
            }`}
          >
            <Car className="h-5 w-5 lg:h-6 lg:w-6" />
          </button>
          <button
            type="button"
            aria-label="تشغيل الدرون"
            onClick={() => (props.onOpenDrone ? props.onOpenDrone() : props.onInteract())}
            className={`${CIRCLE_ICON_BTN} h-11 w-11 lg:h-14 lg:w-14 ${
              props.nearDrone ? 'border-[#34d399] bg-[#064e3b]/65 text-[#a7f3d0]' : ''
            }`}
          >
            <DroneSvgIcon className="h-5 w-5 lg:h-6 lg:w-6" />
          </button>
          <button
            type="button"
            aria-label="ركوب الطائرة"
            onClick={props.onBoardJet}
            className={`${CIRCLE_ICON_BTN} h-11 w-11 lg:h-14 lg:w-14 ${
              props.nearJet ? 'border-[#38bdf8] bg-[#0c4a6e]/65 text-[#e0f2fe]' : ''
            }`}
          >
            <Plane className="h-5 w-5 lg:h-6 lg:w-6" />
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
          style={{
            left: 'calc(0.95rem + env(safe-area-inset-left, 0px))',
            bottom: 'calc(9.5rem + env(safe-area-inset-bottom, 0px))',
          }}
          className={`${CIRCLE_ICON_BTN} pointer-events-auto fixed z-20 h-12 w-12 touch-none border-white/65 sm:h-14 sm:w-14`}
        >
          <BulletIcon className="h-6 w-6 sm:h-7 sm:w-7" />
        </button>
      )}

      {/* BOTTOM-LEFT: 360° Virtual Thumbstick with Running-Man Sprint Icon */}
      <div
        aria-label="عصا الحركة"
        onPointerDown={(e) => {
          e.stopPropagation();
          handleStickStart(e);
        }}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickEnd}
        onPointerCancel={handleStickEnd}
        style={{
          bottom: 'calc(4.7rem + env(safe-area-inset-bottom, 0px))',
          left: 'calc(5.2rem + env(safe-area-inset-left, 0px))',
        }}
        className="pointer-events-auto fixed z-20 flex h-24 w-24 touch-none items-center justify-center rounded-full border-2 border-white/35 bg-[#12100c]/32 shadow-lg sm:h-28 sm:w-28"
      >
        <div className="pointer-events-none absolute inset-2 rounded-full border border-white/20" />
        <div
          className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/85 bg-white/30 text-white shadow-md sm:h-12 sm:w-12"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        >
          <SprintIcon className="h-6 w-6" />
        </div>
      </div>

      {/* BOTTOM-LEFT CORNER: Reliable Weapon Switch Button (displays active weapon name including قبضة!) */}
      <button
        type="button"
        data-testid="touch-switch-weapon"
        aria-label="تبديل السلاح"
        onPointerDown={(e) => {
          e.stopPropagation();
          guardedTap('switchWeapon', () => props.onSwitchWeapon());
        }}
        onClick={(e) => {
          e.stopPropagation();
          guardedTap('switchWeapon', () => props.onSwitchWeapon());
        }}
        style={{
          bottom: 'calc(0.9rem + env(safe-area-inset-bottom, 0px))',
          left: 'calc(1.1rem + env(safe-area-inset-left, 0px))',
        }}
        className={`${CIRCLE_ICON_BTN} pointer-events-auto fixed z-20 h-13 w-13 flex-col gap-0.5 touch-none border-amber-200/70 sm:h-14 sm:w-14`}
      >
        {props.weaponId === 'fists' ? (
          <Hand className="h-4 w-4 text-amber-200 sm:h-5 sm:w-5" />
        ) : (
          <Backpack className="h-4 w-4 sm:h-5 sm:w-5" />
        )}
        <span className="text-[9px] font-black leading-none text-amber-200">{activeWeapon.nameAr}</span>
      </button>

      {/* BOTTOM-RIGHT: PUBG Mobile Action Cluster (Big Fire, Scope, Jump, Crouch, Prone, Weapon Wheel + Reload) */}
      <div
        style={{
          bottom: 'calc(0.85rem + env(safe-area-inset-bottom, 0px))',
          right: 'calc(0.85rem + env(safe-area-inset-right, 0px))',
        }}
        className="pointer-events-auto fixed z-20 h-[215px] w-[265px] touch-none lg:h-[240px] lg:w-[295px]"
      >
        {inJet ? (
          <div className="relative h-full w-full">
            {/* Unified Primary Circular Missile Button (matches main fire button style) */}
            <button
              type="button"
              aria-label="إطلاق صاروخ"
              onClick={props.onMissile}
              className={`${CIRCLE_ICON_BTN} absolute bottom-1 right-1 h-16 w-16 border-[#fbbf24] bg-[#b45309]/70 lg:h-18 lg:w-18`}
            >
              <Target className="h-8 w-8" />
            </button>

            {/* Throttle Up (circular icon, hold for smooth acceleration!) */}
            <button
              type="button"
              aria-label="زيادة الدفع"
              onPointerDown={() => {
                props.onThrottle(0.15);
                props.onThrottleHold?.(1);
              }}
              onPointerUp={() => props.onThrottleHold?.(0)}
              onPointerCancel={() => props.onThrottleHold?.(0)}
              onPointerLeave={() => props.onThrottleHold?.(0)}
              className={`${CIRCLE_ICON_BTN} absolute bottom-[84px] right-1 h-13 w-13 border-teal-300/75 text-teal-200`}
            >
              <ChevronUp className="h-7 w-7" />
            </button>

            {/* Throttle Down / Airbrake (circular icon, hold for smooth deceleration!) */}
            <button
              type="button"
              aria-label="تخفيض الدفع"
              onPointerDown={() => {
                props.onThrottle(-0.15);
                props.onThrottleHold?.(-1);
              }}
              onPointerUp={() => props.onThrottleHold?.(0)}
              onPointerCancel={() => props.onThrottleHold?.(0)}
              onPointerLeave={() => props.onThrottleHold?.(0)}
              className={`${CIRCLE_ICON_BTN} absolute bottom-1 right-[84px] h-13 w-13 border-amber-200/75 text-amber-200`}
            >
              <ChevronDown className="h-7 w-7" />
            </button>

            {/* Cockpit / Chase Camera Toggle (preserves native GLB interior!) */}
            <button
              type="button"
              aria-label="تبديل الكاميرا"
              onClick={props.onTogglePerspective}
              className={`${CIRCLE_ICON_BTN} absolute bottom-[74px] right-[74px] h-12 w-12`}
            >
              <Eye className="h-5 w-5" />
            </button>

            {/* Eject Parachute (circular icon) */}
            <button
              type="button"
              aria-label="مظلة"
              onClick={props.onParachute}
              className={`${CIRCLE_ICON_BTN} absolute bottom-[148px] right-1 h-12 w-12 border-sky-300/80 text-sky-300`}
            >
              <Shield className="h-5 w-5" />
            </button>

            {/* Contextual Landing Gear Toggle — appears ONLY once airborne! */}
            {props.jetAirborne && props.onToggleGear && (
              <button
                type="button"
                aria-label={props.jetGearDown ? 'طي العجلات' : 'إنزال العجلات'}
                onClick={props.onToggleGear}
                className={`${CIRCLE_ICON_BTN} absolute bottom-1 right-[150px] h-13 w-13 ${
                  props.jetGearDown ? 'border-emerald-300/85 bg-emerald-950/60 text-emerald-200' : 'border-amber-300/85 bg-amber-950/55 text-amber-200'
                }`}
              >
                <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                  <path d="M5 9h18M14 9v9" strokeLinecap="round" />
                  <circle cx="14" cy="21" r="3.4" />
                  <circle cx="14" cy="21" r="1.1" fill="currentColor" />
                </svg>
              </button>
            )}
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

            {/* CURVED WEAPON WHEEL ARC (Rifle / Pistol / RPG / Fists / Reload) */}
            <div className="absolute bottom-0 left-0 flex h-[118px] w-[118px] items-center justify-center rounded-full border-2 border-white/35 bg-[#12100c]/48 shadow-lg sm:h-[128px] sm:w-[128px]">
              {/* Top: Rifle */}
              <button
                type="button"
                aria-label="رشاش"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  guardedTap('w-rifle', () => props.onSwitchWeapon('rifle'));
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  guardedTap('w-rifle', () => props.onSwitchWeapon('rifle'));
                }}
                className={`absolute top-1 rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                  props.weaponId === 'rifle' ? 'bg-amber-400 text-black' : 'text-white/90'
                }`}
              >
                رشاش
              </button>
              {/* Right: Pistol */}
              <button
                type="button"
                aria-label="مسدس"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  guardedTap('w-pistol', () => props.onSwitchWeapon('pistol'));
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  guardedTap('w-pistol', () => props.onSwitchWeapon('pistol'));
                }}
                className={`absolute right-1 rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                  props.weaponId === 'pistol' ? 'bg-amber-400 text-black' : 'text-white/90'
                }`}
              >
                مسدس
              </button>
              {/* Left: RPG */}
              <button
                type="button"
                aria-label="بازوكا"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  guardedTap('w-rpg', () => props.onSwitchWeapon('rpg'));
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  guardedTap('w-rpg', () => props.onSwitchWeapon('rpg'));
                }}
                className={`absolute left-1 rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                  props.weaponId === 'rpg' ? 'bg-amber-400 text-black' : 'text-white/90'
                }`}
              >
                بازوكا
              </button>
              {/* Bottom: Unarmed Fists (قبضة) */}
              <button
                type="button"
                data-testid="wheel-fists"
                aria-label="قبضة"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  guardedTap('w-fists', () => props.onSwitchWeapon('fists'));
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  guardedTap('w-fists', () => props.onSwitchWeapon('fists'));
                }}
                className={`absolute bottom-1 rounded-full px-2 py-0.5 text-[10px] font-black ${
                  props.weaponId === 'fists' ? 'bg-amber-400 text-black' : 'text-white/90'
                }`}
              >
                قبضة
              </button>
              {/* Center: Reload Icon */}
              <button
                type="button"
                aria-label={ARABIC_LABELS.touch.reload}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  guardedTap('reload', props.onReload);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  guardedTap('reload', props.onReload);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/65 bg-slate-900/75 text-white active:scale-90"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
