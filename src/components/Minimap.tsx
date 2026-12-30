import { useEffect, useRef } from 'react';
import { Gauge, Star } from 'lucide-react';
import { ARABIC_LABELS } from '../game/worldLayout';
import { renderTacticalMapCanvas } from '../game/mapRenderer';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  yaw: number;
  health: number;
  armor: number;
  speedKmh?: number;
  isDriving?: boolean;
  wantedLevel?: number;
  routePoints: Array<{ x: number; z: number }>;
  onOpenFullMap: () => void;
}

const FONT = 'system-ui, "Segoe UI", Tahoma, Arial, sans-serif';

export function Minimap({
  playerX,
  playerZ,
  yaw,
  health,
  armor,
  speedKmh = 0,
  isDriving = false,
  wantedLevel = 0,
  routePoints,
  onOpenFullMap,
}: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const halfW = w / 2;
    const halfH = h / 2;
    const viewRangeM = isDriving ? 1450 : 1200;

    renderTacticalMapCanvas(ctx, w, h, {
      centerX: playerX,
      centerZ: playerZ,
      viewSpanX: viewRangeM * 2,
      viewSpanZ: viewRangeM * 2,
      mode: 'minimap',
      playerX,
      playerZ,
      playerYaw: yaw,
      routePoints,
    });

    // Subtle circular radar rings (matches PUBG / CPM reference minimaps)
    ctx.strokeStyle = 'rgba(34, 197, 166, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(halfW, halfH, halfW * 0.44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(229, 184, 105, 0.28)';
    ctx.beginPath();
    ctx.arc(halfW, halfH, halfW * 0.78, 0, Math.PI * 2);
    ctx.stroke();

    // Radar sweep wedge
    const grad = ctx.createRadialGradient(halfW, halfH, 4, halfW, halfH, halfW * 0.9);
    grad.addColorStop(0, 'rgba(34, 197, 166, 0.16)');
    grad.addColorStop(1, 'rgba(34, 197, 166, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(halfW, halfH);
    ctx.arc(halfW, halfH, halfW * 0.9, -Math.PI * 0.65, -Math.PI * 0.25);
    ctx.closePath();
    ctx.fill();

    // Arabic North pip
    ctx.font = `900 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0c0a08';
    ctx.fillRect(halfW - 9, 4, 18, 14);
    ctx.fillStyle = '#f5d287';
    ctx.fillText(ARABIC_LABELS.compass.n, halfW, 5);
  }, [playerX, playerZ, yaw, routePoints, isDriving]);

  return (
    <div
      dir="ltr"
      className="pointer-events-auto fixed left-3 top-3 z-30 flex flex-col items-start gap-1.5"
    >
      {/* Circular Radar Minimap matching both On-Foot & Driving reference screenshots */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
        }}
        onClick={(e) => {
          e.stopPropagation();
          onOpenFullMap();
        }}
        aria-label="فتح الخريطة الكاملة"
        data-testid="minimap-button"
        className="relative h-[112px] w-[112px] cursor-pointer touch-manipulation overflow-hidden rounded-full border-[3px] border-[#d9b272]/80 bg-[#14110d] p-0 shadow-[0_8px_24px_rgba(0,0,0,0.65)] transition-transform active:scale-95 sm:h-[136px] sm:w-[136px]"
      >
        <canvas ref={canvasRef} width={156} height={156} className="pointer-events-none block h-full w-full" />
      </button>

      {/* Health (Green) & Armor/Shield (Blue/Gray) Bars directly underneath circle */}
      <div className="flex w-[116px] flex-col gap-1 sm:w-[136px]">
        <div className="h-2.5 w-full overflow-hidden rounded-sm border border-white/25 bg-[#0f172a]/75 shadow">
          <div
            className="h-full bg-gradient-to-r from-[#16a34a] to-[#4ade80]"
            style={{ width: `${Math.max(0, Math.min(100, health))}%` }}
          />
        </div>
        <div className="h-2 w-full overflow-hidden rounded-sm border border-white/25 bg-[#0f172a]/75 shadow">
          <div
            className="h-full bg-gradient-to-r from-[#2563eb] to-[#38bdf8]"
            style={{ width: `${Math.max(0, Math.min(100, armor))}%` }}
          />
        </div>
      </div>

      {/* Digital Speedometer badge when driving (matches CPM reference "130 km/h") */}
      {isDriving && (
        <div className="flex items-center gap-1.5 rounded-full border border-white/25 bg-slate-950/75 px-2.5 py-0.5 text-xs font-black text-white shadow tabular-nums">
          <Gauge className="h-3.5 w-3.5 text-[#38bdf8]" />
          <span>{Math.round(speedKmh)} كم/س</span>
        </div>
      )}

      {/* Wanted Stars Indicator when Police Chase is active */}
      {wantedLevel > 0 && (
        <div className="flex items-center gap-0.5 rounded-full border border-red-400/70 bg-red-950/85 px-2 py-0.5 shadow">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              className={`h-3 w-3 ${i < wantedLevel ? 'fill-amber-400 text-amber-300' : 'text-white/25'}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
