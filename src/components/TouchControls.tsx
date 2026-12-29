import React, { useRef, useState } from 'react';
import { ARABIC_LABELS } from '../game/worldLayout';
import { TraversalMode } from '../game/engine';

interface TouchControlsProps {
  visible: boolean;
  traversal: TraversalMode;
  nearElevator: boolean;
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onFireChange: (firing: boolean) => void;
  onAdsToggle: () => void;
  onReload: () => void;
  onSwitchWeapon: () => void;
  onJump: () => void;
  onCrouch: () => void;
  onInteract: () => void;
  onOpenElevator: () => void;
  onBoardJet: () => void;
  onTogglePerspective: () => void;
  onThrottle: (delta: number) => void;
  onMissile: () => void;
  onParachute: () => void;
}

const TOUCH_BTN =
  'rounded-lg border border-[#e5b869]/45 bg-[#16120e]/68 text-[#fff5e2] shadow-md transition-transform active:scale-95';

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
  const inVeh = props.traversal === 'vehicle';

  return (
    <div dir="rtl" data-testid="touch-controls" className="pointer-events-none fixed inset-0 z-20">
      {/* Right half translucent drag-look zone (safely bounded below minimap & above action cluster) */}
      <div
        aria-label="منطقة النظر"
        className="pointer-events-auto absolute right-0 top-[176px] bottom-[216px] w-1/2 touch-none select-none"
        onPointerDown={handleLookStart}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookEnd}
        onPointerCancel={handleLookEnd}
      />

      {/* Left Virtual Thumbstick */}
      <div
        aria-label="عصا الحركة"
        onPointerDown={handleStickStart}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickEnd}
        onPointerCancel={handleStickEnd}
        style={{
          bottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))',
          left: 'calc(1rem + env(safe-area-inset-left, 0px))',
        }}
        className="pointer-events-auto fixed flex h-24 w-24 touch-none select-none items-center justify-center rounded-full border-2 border-[#e5b869]/55 bg-[#12100c]/58 shadow-lg sm:h-28 sm:w-28"
      >
        <div className="pointer-events-none absolute inset-2.5 rounded-full border border-[#e5b869]/22 sm:inset-3" />
        <div
          className="h-10 w-10 rounded-full border-2 border-[#fff5e2]/80 bg-[#d9b272]/80 shadow-md sm:h-12 sm:w-12"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {/* Right-Side Crisp Translucent Arabic Action Controls (all required controls accessible, zero overlap) */}
      <div
        style={{
          bottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))',
          right: 'calc(0.75rem + env(safe-area-inset-right, 0px))',
        }}
        className="pointer-events-auto fixed flex max-w-[244px] touch-none select-none flex-col items-end gap-1.5"
      >
        {/* Row 1: Flight / Stance + Perspective */}
        <div className="flex flex-wrap justify-end gap-1.5">
          {inJet ? (
            <>
              <button
                type="button"
                onClick={() => props.onThrottle(0.2)}
                className={`${TOUCH_BTN} px-2.5 py-1.5 text-[11px] font-black text-[#5eead4]`}
              >
                {ARABIC_LABELS.touch.throttleUp}
              </button>
              <button
                type="button"
                onClick={() => props.onThrottle(-0.2)}
                className={`${TOUCH_BTN} px-2.5 py-1.5 text-[11px] font-black text-[#f5d287]`}
              >
                {ARABIC_LABELS.touch.throttleDown}
              </button>
              <button
                type="button"
                onClick={props.onParachute}
                className={`${TOUCH_BTN} px-2.5 py-1.5 text-[11px] font-black text-[#38bdf8]`}
              >
                {ARABIC_LABELS.touch.parachute}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={props.onBoardJet}
                className={`${TOUCH_BTN} border-[#38bdf8]/55 px-2.5 py-1.5 text-[11px] font-bold text-[#7dd3fc]`}
              >
                {ARABIC_LABELS.touch.boardJet}
              </button>
              <button
                type="button"
                onClick={props.onTogglePerspective}
                className={`${TOUCH_BTN} px-2.5 py-1.5 text-[11px] font-bold`}
              >
                {ARABIC_LABELS.touch.perspective}
              </button>
              <button
                type="button"
                onClick={props.onCrouch}
                className={`${TOUCH_BTN} px-2.5 py-1.5 text-[11px] font-bold`}
              >
                {ARABIC_LABELS.touch.crouch}
              </button>
              <button
                type="button"
                onClick={props.onJump}
                className={`${TOUCH_BTN} px-2.5 py-1.5 text-[11px] font-bold`}
              >
                {ARABIC_LABELS.touch.jump}
              </button>
            </>
          )}
        </div>

        {/* Row 2: Elevator, Interact, Weapon Switch, Reload */}
        <div className="flex flex-wrap justify-end gap-1.5">
          <button
            type="button"
            onClick={props.onOpenElevator}
            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-black transition-transform active:scale-95 ${
              props.nearElevator
                ? 'border border-[#7dd3fc] bg-[#38bdf8]/90 text-[#081a24] shadow-md'
                : 'border border-[#38bdf8]/40 bg-[#141a20]/62 text-[#bae6fd]/90'
            }`}
          >
            {ARABIC_LABELS.touch.elevator}
          </button>
          <button
            type="button"
            onClick={props.onInteract}
            className={`${TOUCH_BTN} px-2.5 py-1.5 text-[11px] font-bold text-[#f5d287]`}
          >
            {inJet || inVeh ? ARABIC_LABELS.touch.exit : ARABIC_LABELS.touch.interact}
          </button>
          {!inJet && (
            <>
              <button
                type="button"
                onClick={props.onSwitchWeapon}
                className={`${TOUCH_BTN} px-2.5 py-1.5 text-[11px] font-bold`}
              >
                {ARABIC_LABELS.touch.switchWeapon}
              </button>
              <button
                type="button"
                onClick={props.onReload}
                className={`${TOUCH_BTN} px-2.5 py-1.5 text-[11px] font-bold`}
              >
                {ARABIC_LABELS.touch.reload}
              </button>
            </>
          )}
        </div>

        {/* Row 3: Primary ADS & Fire Triggers */}
        <div className="flex items-center gap-2">
          {!inJet && (
            <button
              type="button"
              onClick={props.onAdsToggle}
              className="h-12 w-16 rounded-xl border border-[#f5d287]/65 bg-[#1a150f]/75 text-xs font-black text-[#f5d287] shadow-lg transition-transform active:scale-95"
            >
              {ARABIC_LABELS.touch.aim}
            </button>
          )}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              if (inJet) props.onMissile();
              else props.onFireChange(true);
            }}
            onPointerUp={() => props.onFireChange(false)}
            onPointerCancel={() => props.onFireChange(false)}
            className="h-12 w-20 rounded-xl border-2 border-[#fbbf24] bg-[#b45309]/88 text-sm font-black text-white shadow-lg transition-transform active:scale-95"
          >
            {inJet ? ARABIC_LABELS.touch.missiles : ARABIC_LABELS.touch.fire}
          </button>
        </div>
      </div>
    </div>
  );
}
