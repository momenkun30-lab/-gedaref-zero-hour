/**
 * Procedural Web Audio synthesizer (zero external MP3 assets).
 * Handles footsteps, pistol/rifle/RPG/artillery blasts, rubble crumble,
 * glass shatter, door hinge, elevator hum + chime, jet turbine loop, parachute,
 * AND layered vehicle engine / tire screech / gravel / shift clunk / door slam / horn.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private jetOsc: OscillatorNode | null = null;
  private jetGain: GainNode | null = null;

  // Continuous Vehicle Audio Rig
  private vehOscA: OscillatorNode | null = null;
  private vehOscB: OscillatorNode | null = null;
  private vehFilter: BiquadFilterNode | null = null;
  private vehEngineGain: GainNode | null = null;
  private tireNoiseSrc: AudioBufferSourceNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;
  private gravelSrc: AudioBufferSourceNode | null = null;
  private gravelFilter: BiquadFilterNode | null = null;
  private gravelGain: GainNode | null = null;

  // Dual-tone car horn oscillators
  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;

  private muted = false;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.44;
      this.masterGain.connect(this.ctx.destination);

      // Shared white noise buffer for explosions, gunshots, rubble, tires, sand crunch, wind, footsteps
      const sampleRate = this.ctx.sampleRate;
      const len = sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.85 * b0 + 0.15 * w;
        data[i] = w * 0.72 + b0 * 0.28;
      }
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.44, this.ctx.currentTime, 0.04);
    }
    if (muted) {
      this.setHorn(false);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  private playNoise(
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    gainVal: number,
    pitchJitter = 0,
  ): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 1 + (Math.random() - 0.5) * pitchJitter;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + duration);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainVal: number,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  playFootstep(surface: 'sand' | 'concrete' | 'metal'): void {
    if (surface === 'sand') {
      this.playNoise(0.09, 'bandpass', 620, 260, 0.14, 0.25);
    } else if (surface === 'metal') {
      this.playNoise(0.07, 'highpass', 1400, 700, 0.12, 0.18);
      this.playTone(210, 140, 0.06, 'triangle', 0.08);
    } else {
      this.playNoise(0.06, 'lowpass', 950, 220, 0.16, 0.2);
    }
  }

  playPistol(): void {
    this.playNoise(0.11, 'bandpass', 2400, 420, 0.45, 0.12);
    this.playTone(320, 90, 0.08, 'triangle', 0.3);
  }

  playRifle(): void {
    this.playNoise(0.13, 'bandpass', 2800, 380, 0.52, 0.16);
    this.playTone(190, 68, 0.075, 'sawtooth', 0.26);
  }

  playRpgLaunch(): void {
    this.playNoise(0.55, 'bandpass', 900, 180, 0.65, 0.08);
    this.playTone(140, 42, 0.38, 'sawtooth', 0.28);
  }

  playExplosion(heavy = false): void {
    const dur = heavy ? 1.55 : 0.95;
    this.playNoise(dur, 'lowpass', heavy ? 520 : 780, 45, heavy ? 0.95 : 0.78, 0.06);
    this.playTone(heavy ? 78 : 96, 26, heavy ? 0.9 : 0.55, 'sine', heavy ? 0.6 : 0.46);
    setTimeout(() => {
      this.playNoise(0.42, 'bandpass', 1200, 220, heavy ? 0.32 : 0.22, 0.2);
    }, 90);
  }

  playGlassShatter(): void {
    this.playNoise(0.24, 'highpass', 3200, 1200, 0.34, 0.3);
    this.playTone(2800, 1600, 0.09, 'sine', 0.08);
  }

  playDoorToggle(opening: boolean): void {
    this.playTone(opening ? 130 : 190, opening ? 210 : 110, 0.22, 'triangle', 0.16);
    this.playNoise(0.14, 'bandpass', 700, 300, 0.12, 0.15);
    // Subtle metallic latch click
    setTimeout(() => {
      this.playTone(opening ? 620 : 480, 220, 0.055, 'square', 0.08);
    }, opening ? 40 : 140);
  }

  playVehicleDoorSlam(): void {
    this.playTone(125, 42, 0.18, 'triangle', 0.34);
    this.playNoise(0.14, 'lowpass', 640, 120, 0.38, 0.08);
    setTimeout(() => {
      this.playTone(340, 120, 0.06, 'square', 0.09);
    }, 45);
  }

  playGearShiftClunk(): void {
    this.playTone(190, 74, 0.09, 'triangle', 0.22);
    this.playNoise(0.065, 'bandpass', 1200, 420, 0.2, 0.1);
  }

  playVehicleImpact(intensity01: number): void {
    const k = Math.max(0.15, Math.min(1, intensity01));
    this.playTone(110 + k * 45, 32, 0.24 + k * 0.12, 'sawtooth', 0.26 * k);
    this.playNoise(0.26, 'lowpass', 820, 90, 0.42 * k, 0.15);
  }

  setHorn(active: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    if (!active || this.muted) {
      if (this.hornGain) {
        this.hornGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.025);
      }
      return;
    }
    if (!this.hornOsc1 || !this.hornOsc2 || !this.hornGain) {
      this.hornOsc1 = this.ctx.createOscillator();
      this.hornOsc2 = this.ctx.createOscillator();
      this.hornOsc1.type = 'sawtooth';
      this.hornOsc2.type = 'sawtooth';
      this.hornOsc1.frequency.value = 392; // Classic dual-tone horn chord (G4 + B4)
      this.hornOsc2.frequency.value = 493.88;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 980;
      bp.Q.value = 1.4;
      this.hornGain = this.ctx.createGain();
      this.hornGain.gain.value = 0;
      this.hornOsc1.connect(bp);
      this.hornOsc2.connect(bp);
      bp.connect(this.hornGain);
      this.hornGain.connect(this.masterGain);
      this.hornOsc1.start();
      this.hornOsc2.start();
    }
    this.hornGain.gain.setTargetAtTime(0.18, this.ctx.currentTime, 0.02);
  }

  /**
   * Continuous synthesized layered engine, tire screech & gravel/sand crunch.
   * Silences cleanly when `active === false`.
   */
  updateVehicleAudio(
    active: boolean,
    rpm01: number,
    throttle01: number,
    slip01: number,
    speedMps: number,
    offRoad: boolean,
    isDiesel: boolean,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (!active) {
      if (this.vehEngineGain) this.vehEngineGain.gain.setTargetAtTime(0, now, 0.08);
      if (this.tireGain) this.tireGain.gain.setTargetAtTime(0, now, 0.05);
      if (this.gravelGain) this.gravelGain.gain.setTargetAtTime(0, now, 0.06);
      this.setHorn(false);
      return;
    }

    // Lazily allocate persistent engine oscillators & noise loops
    if (!this.vehOscA || !this.vehOscB || !this.vehFilter || !this.vehEngineGain) {
      this.vehOscA = this.ctx.createOscillator();
      this.vehOscB = this.ctx.createOscillator();
      this.vehOscA.type = 'sawtooth';
      this.vehOscB.type = 'triangle';
      this.vehFilter = this.ctx.createBiquadFilter();
      this.vehFilter.type = 'lowpass';
      this.vehFilter.Q.value = 2.4;
      this.vehEngineGain = this.ctx.createGain();
      this.vehEngineGain.gain.value = 0;

      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.68;

      this.vehOscA.connect(this.vehFilter);
      this.vehOscB.connect(subGain);
      subGain.connect(this.vehFilter);
      this.vehFilter.connect(this.vehEngineGain);
      this.vehEngineGain.connect(this.masterGain);
      this.vehOscA.start();
      this.vehOscB.start();
    }

    if (this.noiseBuffer && (!this.tireNoiseSrc || !this.tireFilter || !this.tireGain)) {
      this.tireNoiseSrc = this.ctx.createBufferSource();
      this.tireNoiseSrc.buffer = this.noiseBuffer;
      this.tireNoiseSrc.loop = true;
      this.tireFilter = this.ctx.createBiquadFilter();
      this.tireFilter.type = 'bandpass';
      this.tireFilter.frequency.value = 1650;
      this.tireFilter.Q.value = 3.2;
      this.tireGain = this.ctx.createGain();
      this.tireGain.gain.value = 0;
      this.tireNoiseSrc.connect(this.tireFilter);
      this.tireFilter.connect(this.tireGain);
      this.tireGain.connect(this.masterGain);
      this.tireNoiseSrc.start();
    }

    if (this.noiseBuffer && (!this.gravelSrc || !this.gravelFilter || !this.gravelGain)) {
      this.gravelSrc = this.ctx.createBufferSource();
      this.gravelSrc.buffer = this.noiseBuffer;
      this.gravelSrc.loop = true;
      this.gravelFilter = this.ctx.createBiquadFilter();
      this.gravelFilter.type = 'bandpass';
      this.gravelFilter.frequency.value = 540;
      this.gravelFilter.Q.value = 0.85;
      this.gravelGain = this.ctx.createGain();
      this.gravelGain.gain.value = 0;
      this.gravelSrc.connect(this.gravelFilter);
      this.gravelFilter.connect(this.gravelGain);
      this.gravelGain.connect(this.masterGain);
      this.gravelSrc.start();
    }

    const baseHz = isDiesel ? 50 : 58;
    const freqSpan = isDiesel ? 112 : 158;
    const targetHz = baseHz + rpm01 * freqSpan;
    this.vehOscA.frequency.setTargetAtTime(targetHz, now, 0.05);
    this.vehOscB.frequency.setTargetAtTime(targetHz * 0.5, now, 0.05);
    this.vehFilter.frequency.setTargetAtTime(
      (isDiesel ? 240 : 280) + rpm01 * 560 + throttle01 * 420,
      now,
      0.06,
    );
    const engineVol = this.muted ? 0 : 0.08 + rpm01 * 0.08 + throttle01 * 0.085;
    this.vehEngineGain.gain.setTargetAtTime(engineVol, now, 0.06);

    if (this.tireGain && this.tireFilter) {
      const screech = !offRoad ? slip01 : slip01 * 0.28;
      this.tireFilter.frequency.setTargetAtTime(1450 + Math.min(800, Math.abs(speedMps) * 28), now, 0.04);
      this.tireGain.gain.setTargetAtTime(this.muted ? 0 : screech * 0.16, now, 0.04);
    }
    if (this.gravelGain && this.gravelFilter) {
      const spd01 = Math.min(1, Math.abs(speedMps) / 22);
      const crunch = offRoad ? spd01 * 0.14 : spd01 * 0.035;
      this.gravelFilter.frequency.setTargetAtTime(offRoad ? 480 + spd01 * 420 : 320 + spd01 * 240, now, 0.05);
      this.gravelGain.gain.setTargetAtTime(this.muted ? 0 : crunch, now, 0.06);
    }
  }

  playElevatorMove(): void {
    this.playTone(92, 118, 0.65, 'sine', 0.14);
  }

  playElevatorChime(): void {
    this.playTone(880, 880, 0.26, 'sine', 0.2);
    setTimeout(() => this.playTone(1174, 1174, 0.35, 'sine', 0.18), 160);
  }

  playReload(): void {
    this.playNoise(0.08, 'highpass', 1800, 900, 0.16, 0.1);
    setTimeout(() => this.playTone(540, 380, 0.07, 'square', 0.12), 140);
  }

  playAmmoRefill(): void {
    this.playTone(440, 660, 0.14, 'triangle', 0.2);
    setTimeout(() => this.playTone(660, 880, 0.18, 'triangle', 0.18), 90);
  }

  playParachute(): void {
    this.playNoise(0.42, 'lowpass', 1100, 180, 0.4, 0.1);
  }

  updateJetEngine(active: boolean, throttle: number): void {
    if (!this.ctx || !this.masterGain) return;
    if (!active) {
      if (this.jetGain) {
        this.jetGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
      }
      return;
    }
    if (!this.jetOsc || !this.jetGain) {
      this.jetOsc = this.ctx.createOscillator();
      this.jetOsc.type = 'sawtooth';
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 460;
      this.jetGain = this.ctx.createGain();
      this.jetGain.gain.value = 0;
      this.jetOsc.connect(lp);
      lp.connect(this.jetGain);
      this.jetGain.connect(this.masterGain);
      this.jetOsc.start();
    }
    const targetFreq = 62 + throttle * 165;
    const targetGain = this.muted ? 0 : 0.08 + throttle * 0.16;
    this.jetOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.1);
    this.jetGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.12);
  }

  // Tactical Drone buzz oscillators
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  playShellPing(): void {
    this.playTone(4200 + Math.random() * 900, 2900, 0.045, 'sine', 0.065);
  }

  playMagDrop(): void {
    this.playNoise(0.08, 'bandpass', 1100, 380, 0.22, 0.14);
    this.playTone(260, 140, 0.07, 'triangle', 0.14);
  }

  playChargingHandle(): void {
    this.playNoise(0.09, 'highpass', 2200, 950, 0.24, 0.1);
    this.playTone(680, 340, 0.055, 'square', 0.1);
    setTimeout(() => {
      this.playTone(520, 220, 0.065, 'square', 0.12);
    }, 110);
  }

  playRpgDetent(): void {
    this.playTone(320, 180, 0.08, 'sawtooth', 0.16);
    setTimeout(() => this.playTone(880, 420, 0.05, 'triangle', 0.14), 85);
  }

  playBackblast(): void {
    this.playNoise(0.62, 'lowpass', 720, 95, 0.72, 0.08);
    this.playTone(95, 34, 0.34, 'sine', 0.38);
  }

  playArtilleryFire(): void {
    this.playNoise(0.88, 'lowpass', 480, 52, 0.92, 0.05);
    this.playTone(88, 28, 0.56, 'sine', 0.58);
    setTimeout(() => this.playNoise(0.42, 'bandpass', 980, 180, 0.34, 0.12), 80);
  }

  playIncomingWhistle(): void {
    this.playTone(1380, 340, 0.72, 'sine', 0.16);
    this.playNoise(0.65, 'bandpass', 1800, 420, 0.12, 0.05);
  }

  playMlrsSalvo(): void {
    for (let i = 0; i < 4; i++) {
      setTimeout(() => {
        this.playNoise(0.36, 'bandpass', 1100, 220, 0.44, 0.14);
        this.playTone(170, 58, 0.24, 'sawtooth', 0.18);
      }, i * 190);
    }
  }

  playRadioSquelch(): void {
    this.playNoise(0.08, 'bandpass', 2400, 1600, 0.16, 0.08);
    setTimeout(() => this.playTone(1420, 1420, 0.04, 'sine', 0.07), 30);
  }

  playMetalCrash(intensity01 = 0.8): void {
    const k = Math.max(0.2, Math.min(1, intensity01));
    this.playNoise(0.32, 'bandpass', 1450, 240, 0.52 * k, 0.2);
    this.playTone(240, 65, 0.26, 'sawtooth', 0.28 * k);
    this.playTone(580, 190, 0.18, 'square', 0.14 * k);
  }

  playJetAlarm(): void {
    this.playTone(920, 640, 0.22, 'square', 0.14);
    setTimeout(() => this.playTone(920, 640, 0.22, 'square', 0.14), 260);
  }

  updateDroneAudio(active: boolean, throttle01 = 0.5): void {
    if (!this.ctx || !this.masterGain) return;
    if (!active || this.muted) {
      if (this.droneGain) this.droneGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      return;
    }
    if (!this.droneOsc || !this.droneGain) {
      this.droneOsc = this.ctx.createOscillator();
      this.droneOsc.type = 'triangle';
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 340;
      bp.Q.value = 1.6;
      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.value = 0;
      this.droneOsc.connect(bp);
      bp.connect(this.droneGain);
      this.droneGain.connect(this.masterGain);
      this.droneOsc.start();
    }
    this.droneOsc.frequency.setTargetAtTime(165 + throttle01 * 90, this.ctx.currentTime, 0.08);
    this.droneGain.gain.setTargetAtTime(0.08 + throttle01 * 0.05, this.ctx.currentTime, 0.08);
  }

  dispose(): void {
    try {
      this.jetOsc?.stop();
      this.vehOscA?.stop();
      this.vehOscB?.stop();
      this.tireNoiseSrc?.stop();
      this.gravelSrc?.stop();
      this.hornOsc1?.stop();
      this.hornOsc2?.stop();
      this.droneOsc?.stop();
      this.jetOsc = null;
      this.jetGain = null;
      this.vehOscA = null;
      this.vehOscB = null;
      this.vehEngineGain = null;
      this.tireNoiseSrc = null;
      this.tireGain = null;
      this.gravelSrc = null;
      this.gravelGain = null;
      this.hornOsc1 = null;
      this.hornOsc2 = null;
      this.hornGain = null;
      this.droneOsc = null;
      this.droneGain = null;
      this.ctx?.close();
    } catch {
      // ignore close errors
    }
    this.ctx = null;
  }
}
