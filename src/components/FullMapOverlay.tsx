import React, { useEffect, useRef, useState } from 'react';
import {
  ARABIC_LABELS,
  FACILITIES,
  formatCoordsArabic,
  formatDistanceArabic,
  formatEtaArabic,
  MAP_FILTERS,
  MapFilterId,
  matchesMapFilter,
  WORLD_BOUNDS,
} from '../game/worldLayout';

import { renderTacticalMapCanvas } from '../game/mapRenderer';

interface FullMapOverlayProps {
  open: boolean;
  playerX: number;
  playerZ: number;
  routeTarget: { x: number; z: number; labelAr: string } | null;
  routePoints: Array<{ x: number; z: number }>;
  routeDistanceM: number;
  routeEtaSpeedMps: number;
  onClose: () => void;
  onPlotRoute: (x: number, z: number, labelAr: string) => void;
  onClearRoute: () => void;
  onFastTravel: (x: number, z: number, labelAr: string) => void;
}

export function FullMapOverlay({
  open,
  playerX,
  playerZ,
  routeTarget,
  routePoints,
  routeDistanceM,
  routeEtaSpeedMps,
  onClose,
  onPlotRoute,
  onClearRoute,
  onFastTravel,
}: FullMapOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [filter, setFilter] = useState<MapFilterId>('all');
  const [centerX, setCenterX] = useState(0);
  const [centerZ, setCenterZ] = useState(0);
  const [zoom, setZoom] = useState(1.0);
  const [selectedCoords, setSelectedCoords] = useState<{ x: number; z: number; labelAr: string } | null>(null);

  const draggingRef = useRef(false);
  const lastPanRef = useRef({ x: 0, y: 0 });
  const movedRef = useRef(false);
  const clickTimerRef = useRef<number | null>(null);
  const lastTapTimeRef = useRef(0);

  useEffect(() => {
    if (!open) return;
    setCenterX(0);
    setCenterZ(0);
    setZoom(1.0);
  }, [open]);

  const screenToWorld = (sx: number, sy: number, w: number, h: number): { x: number; z: number } => {
    const baseScale = Math.min(w / 15800, h / 8600) * zoom;
    const x = Math.max(WORLD_BOUNDS.minX, Math.min(WORLD_BOUNDS.maxX, centerX + (sx - w / 2) / baseScale));
    const z = Math.max(WORLD_BOUNDS.minZ, Math.min(WORLD_BOUNDS.maxZ, centerZ + (sy - h / 2) / baseScale));
    return { x, z };
  };

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = rect.width;
    const h = rect.height;
    renderTacticalMapCanvas(ctx, w, h, {
      centerX,
      centerZ,
      viewSpanX: 15800 / zoom,
      viewSpanZ: 8600 / zoom,
      mode: 'full',
      playerX,
      playerZ,
      routePoints,
      routeTarget,
      facilityFilter: (f) => matchesMapFilter(f, filter),
    });
  }, [open, filter, centerX, centerZ, zoom, playerX, playerZ, routePoints, routeTarget]);

  if (!open) return null;

  const findNearestFacility = (wx: number, wz: number) => {
    let best = null as (typeof FACILITIES)[number] | null;
    let bestD = 380 / Math.max(0.8, zoom);
    for (const f of FACILITIES) {
      const d = Math.hypot(f.x - wx, f.z - wz);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    draggingRef.current = true;
    movedRef.current = false;
    lastPanRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current || !canvasRef.current) return;
    const dx = e.clientX - lastPanRef.current.x;
    const dy = e.clientY - lastPanRef.current.y;
    if (Math.hypot(dx, dy) > 4) movedRef.current = true;
    lastPanRef.current = { x: e.clientX, y: e.clientY };

    const rect = canvasRef.current.getBoundingClientRect();
    const baseScale = Math.min(rect.width / 15800, rect.height / 8600) * zoom;
    setCenterX((prev) => prev - dx / baseScale);
    setCenterZ((prev) => prev - dy / baseScale);
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current || !canvasRef.current) return;
    draggingRef.current = false;
    if (movedRef.current) return;

    const rect = canvasRef.current.getBoundingClientRect();
    const world = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);
    const fac = findNearestFacility(world.x, world.z);
    const tx = fac ? fac.x : world.x;
    const tz = fac ? fac.z : world.z;
    const labelAr = fac ? fac.nameAr : ARABIC_LABELS.regions.desert;

    const now = performance.now();
    if (now - lastTapTimeRef.current < 290) {
      // Double tap/click => Instant Fast-Travel!
      if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
      lastTapTimeRef.current = 0;
      onFastTravel(tx, tz, labelAr);
      onClose();
      return;
    }

    lastTapTimeRef.current = now;
    setSelectedCoords({ x: tx, z: tz, labelAr });
    clickTimerRef.current = window.setTimeout(() => {
      // Single tap/click => Plot A* GPS route!
      onPlotRoute(tx, tz, labelAr);
    }, 260);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    setZoom((z) => Math.max(0.85, Math.min(5.0, z + (e.deltaY < 0 ? 0.25 : -0.25))));
  };

  const friendlyList = FACILITIES.filter((f) => f.faction === 'friendly');
  const enemyList = FACILITIES.filter((f) => f.faction === 'enemy');

  return (
    <div
      dir="rtl"
      data-testid="full-map-overlay"
      className="fixed inset-0 z-50 flex h-[100dvh] w-screen flex-row overflow-hidden bg-[#120f0c]/96 text-[#f5efe6]"
      role="dialog"
      aria-label="الخريطة التفاعلية"
    >
      {/* Right-hand Arabic quick-jump sidebar */}
      <aside className="flex h-full w-52 shrink-0 flex-col justify-between overflow-hidden border-l border-[#d9b272]/30 bg-[#18140f] p-2.5 sm:w-64 sm:p-3.5 lg:w-72">
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pl-1 sm:space-y-3.5">
          <div className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-[#18140f] pb-1">
            <h2 className="truncate text-sm font-black text-[#f5d287] sm:text-base lg:text-lg">
              الخريطة · {ARABIC_LABELS.map.totalArea}
            </h2>
            <button
              type="button"
              data-testid="full-map-close-btn"
              onClick={onClose}
              aria-label="إغلاق الخريطة"
              className="flex shrink-0 items-center gap-1 rounded-lg border border-rose-400/70 bg-rose-700/90 px-2.5 py-1 text-xs font-black text-white shadow active:scale-95"
            >
              <span>✕</span>
              <span>{ARABIC_LABELS.map.closeMap}</span>
            </button>
          </div>

          <p className="text-[11px] font-semibold text-[#d8cbb6]/85 sm:text-xs">{ARABIC_LABELS.map.hint}</p>

          {/* Friendly Camp Quick Jump */}
          <div>
            <div className="mb-1.5 text-xs font-black text-[#5eead4]">{ARABIC_LABELS.regions.friendly}</div>
            <div className="flex flex-col gap-1">
              {friendlyList.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    onPlotRoute(f.x, f.z, f.nameAr);
                    setSelectedCoords({ x: f.x, z: f.z, labelAr: f.nameAr });
                  }}
                  onDoubleClick={() => {
                    onFastTravel(f.x, f.z, f.nameAr);
                    onClose();
                  }}
                  className="tactical-button flex items-center justify-between rounded-lg px-2.5 py-1.5 text-right text-xs font-bold"
                >
                  <span>{f.nameAr}</span>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: f.color }} />
                </button>
              ))}
            </div>
          </div>

          {/* Enemy Camp Quick Jump */}
          <div>
            <div className="mb-1.5 text-xs font-black text-[#fca5a5]">{ARABIC_LABELS.regions.enemy}</div>
            <div className="flex flex-col gap-1">
              {enemyList.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    onPlotRoute(f.x, f.z, f.nameAr);
                    setSelectedCoords({ x: f.x, z: f.z, labelAr: f.nameAr });
                  }}
                  onDoubleClick={() => {
                    onFastTravel(f.x, f.z, f.nameAr);
                    onClose();
                  }}
                  className="tactical-button flex items-center justify-between rounded-lg px-2.5 py-1.5 text-right text-xs font-bold"
                >
                  <span>{f.nameAr}</span>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: f.color }} />
                </button>
              ))}
            </div>
          </div>

          {/* City & Highway shortcuts */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                onPlotRoute(0, 0, ARABIC_LABELS.map.cityCenter);
                setSelectedCoords({ x: 0, z: 0, labelAr: ARABIC_LABELS.map.cityCenter });
              }}
              className="tactical-button rounded-lg px-2 py-2 text-xs font-bold text-[#f5d287]"
            >
              {ARABIC_LABELS.map.cityCenter}
            </button>
            <button
              type="button"
              onClick={() => {
                onPlotRoute(-2400, 0, ARABIC_LABELS.map.highway);
                setSelectedCoords({ x: -2400, z: 0, labelAr: ARABIC_LABELS.map.highway });
              }}
              className="tactical-button rounded-lg px-2 py-2 text-xs font-bold text-[#f5d287]"
            >
              {ARABIC_LABELS.map.highway}
            </button>
          </div>
        </div>

        {/* Active Coordinate & Fast Travel Actions */}
        <div className="mt-3 space-y-2 border-t border-[#d9b272]/25 pt-3">
          {routeTarget && (
            <div className="space-y-1 text-xs tabular-nums">
              <div className="font-bold text-[#38bdf8]">{routeTarget.labelAr}</div>
              <div className="flex justify-between">
                <span className="text-[#c8bba4]">{ARABIC_LABELS.map.remainingDist}</span>
                <span className="font-bold">{formatDistanceArabic(routeDistanceM)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#c8bba4]">{ARABIC_LABELS.map.eta}</span>
                <span className="font-bold">{formatEtaArabic(routeDistanceM, routeEtaSpeedMps)}</span>
              </div>
            </div>
          )}
          <div className="flex justify-between text-[11px] text-[#b9ab94] tabular-nums">
            <span>{ARABIC_LABELS.map.coordinates}</span>
            <span>{formatCoordsArabic(selectedCoords?.x ?? playerX, selectedCoords?.z ?? playerZ)}</span>
          </div>
          <div className="flex gap-2">
            {(selectedCoords || routeTarget) && (
              <button
                type="button"
                onClick={() => {
                  const t = selectedCoords ?? routeTarget!;
                  onFastTravel(t.x, t.z, t.labelAr);
                  onClose();
                }}
                className="flex-1 rounded-lg bg-[#22c5a6] px-3 py-2 text-xs font-black text-[#0a1917] transition-transform active:scale-95"
              >
                {ARABIC_LABELS.map.fastTravel}
              </button>
            )}
            {routeTarget && (
              <button
                type="button"
                onClick={onClearRoute}
                className="tactical-button rounded-lg px-3 py-2 text-xs font-bold text-[#fca5a5]"
              >
                {ARABIC_LABELS.map.clearRoute}
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Interactive Map Canvas + Filter Chips */}
      <div className="relative flex flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#d9b272]/25 bg-[#18140f] px-3 py-2">
          <span className="ml-2 text-xs font-bold text-[#c8bba4]">{ARABIC_LABELS.map.filterTitle}:</span>
          {MAP_FILTERS.map((mf) => (
            <button
              key={mf.id}
              type="button"
              onClick={() => setFilter(mf.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                filter === mf.id
                  ? 'bg-[#e5b869] text-[#14100c]'
                  : 'bg-[#2a241c] text-[#dfd3bf] hover:bg-[#3a3126]'
              }`}
            >
              {mf.labelAr}
            </button>
          ))}
        </div>

        <div className="relative flex-1 overflow-hidden">
          <canvas
            ref={canvasRef}
            className="block h-full w-full cursor-crosshair touch-none"
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onWheel={handleWheel}
          />
          <div className="pointer-events-none absolute bottom-3 left-3 flex gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(5, z + 0.4))}
              className="tactical-button pointer-events-auto h-9 w-9 rounded-lg text-base font-black"
              aria-label="تكبير الخريطة"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.85, z - 0.4))}
              className="tactical-button pointer-events-auto h-9 w-9 rounded-lg text-base font-black"
              aria-label="تصغير الخريطة"
            >
              −
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
