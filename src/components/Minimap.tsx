import { useEffect, useRef } from 'react';
import { ARABIC_LABELS } from '../game/worldLayout';
import { renderTacticalMapCanvas } from '../game/mapRenderer';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  yaw: number;
  health: number;
  armor: number;
  routePoints: Array<{ x: number; z: number }>;
  onOpenFullMap: () => void;
}

const FONT = 'system-ui, "Segoe UI", Tahoma, Arial, sans-serif';

export function Minimap({ playerX, playerZ, yaw, health, armor, routePoints, onOpenFullMap }: MinimapProps) {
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
    // Zoom window: ~1,900m radius shown cleanly around player (shared Google Maps + GTA SA hybrid)
    const viewRangeM = 1900;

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

    // Subtle radar ring overlay
    ctx.strokeStyle = 'rgba(229, 184, 105, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(halfW, halfH, halfW * 0.62, 0, Math.PI * 2);
    ctx.stroke();

    // Arabic North indicator ("ش") pinned at top-center
    ctx.font = `900 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(12,10,8,0.82)';
    ctx.fillRect(halfW - 11, 4, 22, 16);
    ctx.strokeStyle = 'rgba(245, 210, 135, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(halfW - 11, 4, 22, 16);
    ctx.fillStyle = '#f5d287';
    ctx.fillText(ARABIC_LABELS.compass.n, halfW, 5);

    // Distance scale bar bottom-left (explicit RTL text direction)
    const barPx = 44;
    ctx.strokeStyle = '#f5efe6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, h - 10);
    ctx.lineTo(10 + barPx, h - 10);
    ctx.moveTo(10, h - 13);
    ctx.lineTo(10, h - 7);
    ctx.moveTo(10 + barPx, h - 13);
    ctx.lineTo(10 + barPx, h - 7);
    ctx.stroke();
    ctx.direction = 'rtl';
    ctx.font = `700 10px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#f5efe6';
    ctx.fillText(`1 ${ARABIC_LABELS.hud.kmUnit}`, 10 + barPx / 2, h - 14);
  }, [playerX, playerZ, yaw, routePoints]);

  return (
    <button
      type="button"
      onClick={onOpenFullMap}
      aria-label="فتح الخريطة الكاملة"
      data-testid="minimap-button"
      className="minimap-pin-top-right pointer-events-auto z-30 flex flex-col overflow-hidden rounded-xl border-2 border-[#d9b272]/75 bg-[#14110d] p-0 shadow-2xl transition-transform active:scale-95"
    >
      <div className="relative h-[136px] w-[136px] sm:h-[184px] sm:w-[184px]">
        <canvas ref={canvasRef} width={184} height={184} className="block h-full w-full" />
      </div>
      {/* Integrated GTA SA lower bezel Health ("الصحة") & Armor ("الدرع") bars */}
      <div className="grid grid-cols-2 gap-1 bg-[#14110d] px-1.5 py-1">
        <div className="h-2 w-full overflow-hidden rounded-sm bg-black/70">
          <div
            className="h-full bg-[#22c5a6]"
            style={{ width: `${Math.max(0, Math.min(100, health))}%` }}
          />
        </div>
        <div className="h-2 w-full overflow-hidden rounded-sm bg-black/70">
          <div
            className="h-full bg-[#38bdf8]"
            style={{ width: `${Math.max(0, Math.min(100, armor))}%` }}
          />
        </div>
      </div>
    </button>
  );
}
