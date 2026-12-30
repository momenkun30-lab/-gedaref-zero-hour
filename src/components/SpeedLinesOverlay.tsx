interface SpeedLinesOverlayProps {
  speedKmh: number;
  active: boolean;
}

/** Lightweight peripheral motion-blur vignette + radial speed lines above 65 km/h */
export function SpeedLinesOverlay({ speedKmh, active }: SpeedLinesOverlayProps) {
  if (!active || speedKmh < 65) return null;
  const intensity = Math.min(1, (speedKmh - 65) / 70);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden transition-opacity duration-150"
      style={{ opacity: intensity * 0.8 }}
      aria-hidden="true"
    >
      {/* Subtle speed-scaled peripheral motion tunnel vignette (zero heavy GPU blur filter!) */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 56%, rgba(28,18,10,${(intensity * 0.36).toFixed(2)}) 100%)`,
        }}
      />
      <svg viewBox="0 0 1280 720" preserveAspectRatio="none" className="h-full w-full">
        <g stroke="#fff3d6" strokeLinecap="round" strokeOpacity={0.34 + intensity * 0.32}>
          <line x1="0" y1="70" x2="210" y2="195" strokeWidth="2.4" />
          <line x1="0" y1="245" x2="170" y2="285" strokeWidth="1.9" />
          <line x1="0" y1="485" x2="180" y2="440" strokeWidth="2.0" />
          <line x1="0" y1="665" x2="225" y2="520" strokeWidth="2.5" />
          <line x1="1280" y1="75" x2="1065" y2="195" strokeWidth="2.4" />
          <line x1="1280" y1="255" x2="1105" y2="290" strokeWidth="1.9" />
          <line x1="1280" y1="490" x2="1095" y2="440" strokeWidth="2.0" />
          <line x1="1280" y1="665" x2="1050" y2="520" strokeWidth="2.5" />
          <line x1="360" y1="0" x2="465" y2="125" strokeWidth="1.7" />
          <line x1="920" y1="0" x2="815" y2="125" strokeWidth="1.7" />
        </g>
      </svg>
    </div>
  );
}
