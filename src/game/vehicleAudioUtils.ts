/**
 * Pure procedural vehicle audio helpers (unit-testable without Web Audio API / browser globals).
 */

export interface GearShiftEvent {
  direction: 'up' | 'down' | null;
  pitchDipMultiplier: number;
  surgeBoost: number;
}

/**
 * Detects automatic transmission upshifts/downshifts cleanly with cooldown
 * so audio synthesis can trigger torque-cut pitch dips, transmission clunks, and surge roars.
 */
export class GearShiftDetector {
  private lastGear = 1;
  private lastShiftMs = -1e9;
  private activeDip = 0;

  reset(gear = 1): void {
    this.lastGear = Math.max(1, Math.round(gear));
    this.lastShiftMs = -1e9;
    this.activeDip = 0;
  }

  update(
    gearNumber: number | undefined,
    isNeutral: boolean,
    nowMs: number,
    throttle01: number,
  ): GearShiftEvent {
    // Decay any active pitch dip smoothly
    this.activeDip = Math.max(0, this.activeDip - 0.14);

    if (gearNumber === undefined || !Number.isFinite(gearNumber) || isNeutral) {
      return {
        direction: null,
        pitchDipMultiplier: 1 - this.activeDip,
        surgeBoost: 1,
      };
    }

    const g = Math.max(1, Math.min(8, Math.round(gearNumber)));
    if (g !== this.lastGear && nowMs - this.lastShiftMs > 280) {
      const direction: 'up' | 'down' = g > this.lastGear ? 'up' : 'down';
      this.lastGear = g;
      this.lastShiftMs = nowMs;
      this.activeDip = direction === 'up' ? 0.16 + throttle01 * 0.08 : 0;
      return {
        direction,
        pitchDipMultiplier: direction === 'up' ? 1 - this.activeDip : 1.07,
        surgeBoost: direction === 'up' ? 1.12 + throttle01 * 0.14 : 1.06,
      };
    }

    if (nowMs - this.lastShiftMs > 280) {
      this.lastGear = g;
    }

    return {
      direction: null,
      pitchDipMultiplier: 1 - this.activeDip,
      surgeBoost: 1,
    };
  }
}

export interface SurfaceTireAudioParams {
  rollingFreqHz: number;
  rollingGain: number;
  screechFreqHz: number;
  screechGain: number;
  brakeFreqHz: number;
  brakeGain: number;
}

/**
 * Computes surface-aware rolling tire hum (smooth asphalt on `american_road.glb`)
 * vs. sand/gravel crunch & drift hiss (off-road on `desert_landscape.glb`) plus brake/skid screech.
 */
export function computeSurfaceTireParams(
  offRoad: boolean,
  speedMps: number,
  slip01: number,
  braking: boolean,
  isDiesel: boolean,
): SurfaceTireAudioParams {
  const absSpd = Math.abs(speedMps);
  const spd01 = Math.min(1, absSpd / 24);
  const clampedSlip = Math.max(0, Math.min(1, slip01));

  // Crisp asphalt tire hum (low-mid road contact) vs gritty sand/gravel crunch + drift hiss
  const rollingFreqHz = offRoad
    ? 460 + spd01 * 480 + clampedSlip * 180
    : 215 + spd01 * 235;
  const rollingGain = offRoad
    ? Math.min(0.26, spd01 * 0.17 + clampedSlip * 0.09)
    : Math.min(0.085, spd01 * 0.068 + clampedSlip * 0.02);

  // Hard braking or sharp high-slip turns trigger realistic rubber screech (muted heavily on loose sand)
  const hardBrakeSlip = braking && absSpd > 3.2 ? Math.min(0.65, absSpd * 0.032) : 0;
  const effectiveSlip = Math.max(clampedSlip, hardBrakeSlip);
  const screechGain = (!offRoad ? effectiveSlip : effectiveSlip * 0.28) * 0.21;
  const screechFreqHz = 1380 + Math.min(920, absSpd * 32);

  // Brake pad hiss / diesel air-brake squeal
  const brakeActive = braking && absSpd > 1.6;
  const brakeFreqHz = isDiesel ? 1920 : 2420;
  const brakeGain = brakeActive ? Math.min(0.15, absSpd * 0.0085) : 0;

  return {
    rollingFreqHz,
    rollingGain,
    screechFreqHz,
    screechGain,
    brakeFreqHz,
    brakeGain,
  };
}
