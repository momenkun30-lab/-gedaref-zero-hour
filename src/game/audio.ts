/**
 * AAA Procedural Web Audio Engine (zero external MP3/WAV URLs).
 * Features:
 * - Master DynamicsCompressorNode + procedural stereo Desert Canyon Convolver reverb
 * - Multi-layer vehicle diesel/petrol engine (combustion LFO, WaveShaper grit, turbo whine, gear clunk, brake hiss, tire screech, sand crunch, dual-tone horn)
 * - Punchy layered weapons & artillery (supersonic crack + sub-bass boom + desert echo tail)
 * - Distinct bullet impact feedback (metallic ricochet ping vs. sand/concrete thud)
 * - Continuous gusting desert wind ambient bed (muffled inside cockpit) + tactical radio squelch & Arabic voice callouts
 * - Mobile-safe unlock/resume after first user gesture
 */
import {
  type AudioVolumes,
  clampAudioVolumes,
  loadAudioVolumes,
  saveAudioVolumes,
} from './controlsLayout';
import { computeSurfaceTireParams, GearShiftDetector } from './vehicleAudioUtils';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private vehicleBus: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;

  // Continuous Vehicle Audio Rig
  private vehOscA: OscillatorNode | null = null;
  private vehOscB: OscillatorNode | null = null;
  private vehOscC: OscillatorNode | null = null;
  private vehTurboOsc: OscillatorNode | null = null;
  private vehTurboGain: GainNode | null = null;
  private vehLfo: OscillatorNode | null = null;
  private vehLfoGain: GainNode | null = null;
  private vehDrive: WaveShaperNode | null = null;
  private vehFilter: BiquadFilterNode | null = null;
  private vehEngineGain: GainNode | null = null;

  private tireNoiseSrc: AudioBufferSourceNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;

  private gravelSrc: AudioBufferSourceNode | null = null;
  private gravelFilter: BiquadFilterNode | null = null;
  private gravelGain: GainNode | null = null;

  private brakeSrc: AudioBufferSourceNode | null = null;
  private brakeFilter: BiquadFilterNode | null = null;
  private brakeGain: GainNode | null = null;

  // Ambient Desert Wind
  private windSrc: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windPhase = 0;

  // Jet / Drone / Horn / Siren
  private jetOsc: OscillatorNode | null = null;
  private jetNoiseSrc: AudioBufferSourceNode | null = null;
  private jetFilter: BiquadFilterNode | null = null;
  private jetGain: GainNode | null = null;

  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;

  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;

  private muted = false;
  private volumes: AudioVolumes = loadAudioVolumes();
  private prevNeutralThrottle = 0;
  private lastCrackleMs = 0;
  private gearShift = new GearShiftDetector();

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Soft limiter / master compressor so gunfire + explosions never clip on mobile speakers
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      comp.connect(ctx.destination);
      this.compressor = comp;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volumes.master * 0.78;
      master.connect(comp);
      this.masterGain = master;

      const ambientBus = ctx.createGain();
      ambientBus.gain.value = this.volumes.ambient;
      ambientBus.connect(master);
      this.ambientBus = ambientBus;

      const sfxBus = ctx.createGain();
      sfxBus.gain.value = this.volumes.sfx;
      sfxBus.connect(master);
      this.sfxBus = sfxBus;

      const vehicleBus = ctx.createGain();
      vehicleBus.gain.value = this.volumes.vehicles;
      vehicleBus.connect(master);
      this.vehicleBus = vehicleBus;

      // Shared 2.5s pink-weighted white noise buffer (explosions, gunfire cracks, sand, wind, gravel, hiss)
      const sampleRate = ctx.sampleRate;
      const len = Math.floor(sampleRate * 2.5);
      this.noiseBuffer = ctx.createBuffer(1, len, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.88 * b0 + 0.12 * w;
        b1 = 0.96 * b1 + 0.04 * w;
        data[i] = w * 0.58 + b0 * 0.28 + b1 * 0.14;
      }

      // Procedural stereo Desert Echo / Slapback Canyon Reverb IR (1.55s)
      const irLen = Math.floor(sampleRate * 1.55);
      const ir = ctx.createBuffer(2, irLen, sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const out = ir.getChannelData(ch);
        for (let i = 0; i < irLen; i++) {
          const t = i / irLen;
          const env = Math.pow(1 - t, 2.7);
          // Subtle discrete desert slapback echo taps around 210ms and 430ms
          const tapA = Math.abs(i / sampleRate - (0.21 + ch * 0.018)) < 0.012 ? 0.55 : 0;
          const tapB = Math.abs(i / sampleRate - (0.44 + ch * 0.025)) < 0.016 ? 0.28 : 0;
          out[i] = ((Math.random() * 2 - 1) * 0.34 + tapA + tapB) * env;
        }
      }
      const reverb = ctx.createConvolver();
      reverb.buffer = ir;
      const revFilter = ctx.createBiquadFilter();
      revFilter.type = 'lowpass';
      revFilter.frequency.value = 1850;
      const revGain = ctx.createGain();
      revGain.gain.value = 0.28;
      reverb.connect(revFilter);
      revFilter.connect(revGain);
      revGain.connect(master);
      this.reverbNode = reverb;
      this.reverbGain = revGain;
    } catch {
      this.ctx = null;
    }
  }

  private createSaturationCurve(amount = 18): Float32Array<ArrayBuffer> {
    const samples = 256;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    const deg = Math.PI / 180;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volumes.master * 0.78, this.ctx.currentTime, 0.04);
    }
    if (muted) {
      this.setHorn(false);
    }
  }

  setVolumes(next: Partial<AudioVolumes>): AudioVolumes {
    this.volumes = clampAudioVolumes({ ...this.volumes, ...next });
    saveAudioVolumes(this.volumes);
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volumes.master * 0.78, now, 0.04);
      }
      if (this.ambientBus) {
        this.ambientBus.gain.setTargetAtTime(this.volumes.ambient, now, 0.05);
      }
      if (this.sfxBus) {
        this.sfxBus.gain.setTargetAtTime(this.volumes.sfx, now, 0.04);
      }
      if (this.vehicleBus) {
        this.vehicleBus.gain.setTargetAtTime(this.volumes.vehicles, now, 0.04);
      }
    }
    return { ...this.volumes };
  }

  getVolumes(): AudioVolumes {
    return { ...this.volumes };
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
    reverbSend = 0,
    q = 1.0,
  ): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = Math.max(0.25, 1 + (Math.random() - 0.5) * pitchJitter);

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(30, freqStart), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, gainVal), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus ?? this.masterGain);
    if (reverbSend > 0 && this.reverbNode) {
      const send = this.ctx.createGain();
      send.gain.value = reverbSend;
      gain.connect(send);
      send.connect(this.reverbNode);
    }
    src.start(now, Math.random() * 0.4);
    src.stop(now + duration + 0.02);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainVal: number,
    reverbSend = 0,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, gainVal), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.sfxBus ?? this.masterGain);
    if (reverbSend > 0 && this.reverbNode) {
      const send = this.ctx.createGain();
      send.gain.value = reverbSend;
      gain.connect(send);
      send.connect(this.reverbNode);
    }
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  // ==================== Footsteps & World Interactions ====================
  playFootstep(surface: 'sand' | 'concrete' | 'metal'): void {
    if (surface === 'sand') {
      this.playNoise(0.11, 'bandpass', 580, 220, 0.16, 0.25, 0.02, 0.9);
    } else if (surface === 'metal') {
      this.playNoise(0.075, 'highpass', 1500, 680, 0.13, 0.18, 0.08);
      this.playTone(230, 145, 0.07, 'triangle', 0.09);
    } else {
      this.playNoise(0.065, 'lowpass', 920, 210, 0.18, 0.22, 0.04);
    }
  }

  // ==================== Weapons & Artillery (Layered + Desert Echo) ====================
  playPunch(hit = false): void {
    // Whoosh swing + crisp meaty impact thud when landing a fist strike
    this.playNoise(0.11, 'bandpass', 580, 190, 0.22, 0.18, 0.05, 1.4);
    if (hit && this.ctx && this.masterGain && !this.muted) {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.13);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.42, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g);
      g.connect(this.sfxBus ?? this.masterGain);
      osc.start(now);
      osc.stop(now + 0.15);
      this.playNoise(0.08, 'lowpass', 920, 220, 0.26, 0.14, 0.08, 0.9);
    }
  }

  playPistol(): void {
    // 1. Sharp mechanical supersonic crack
    this.playNoise(0.04, 'highpass', 2400, 900, 0.56, 0.14, 0.28);
    // 2. Mid-body bark
    this.playNoise(0.13, 'bandpass', 1800, 320, 0.52, 0.12, 0.36, 0.85);
    // 3. Low chamber punch + slide click
    this.playTone(290, 68, 0.09, 'triangle', 0.38, 0.18);
    setTimeout(() => this.playTone(1450, 720, 0.025, 'square', 0.07), 32);
  }

  playRifle(): void {
    // 1. Supersonic transient snap
    this.playNoise(0.045, 'highpass', 2900, 1100, 0.68, 0.18, 0.42);
    // 2. Punchy rifle bark + tail
    this.playNoise(0.16, 'bandpass', 2200, 290, 0.62, 0.16, 0.52, 0.78);
    // 3. Chest-thumping sub-bass recoil boom
    this.playTone(185, 48, 0.11, 'sawtooth', 0.34, 0.26);
    this.playTone(125, 36, 0.12, 'sine', 0.32, 0.18);
  }

  playHeavyMg(): void {
    // Punchy .50 cal / DShK heavy machine gun: metallic bolt crack + sharp supersonic snap + heavy chest bass
    this.playNoise(0.048, 'highpass', 2400, 880, 0.78, 0.14, 0.45);
    this.playNoise(0.21, 'bandpass', 1120, 210, 0.76, 0.14, 0.56, 0.85);
    this.playTone(135, 36, 0.16, 'sawtooth', 0.52, 0.34);
    this.playTone(88, 28, 0.14, 'sine', 0.46, 0.22);
    // Crisp metallic bolt cycling click
    setTimeout(() => {
      this.playTone(1180, 560, 0.032, 'square', 0.09);
    }, 38);
  }

  playRpgLaunch(): void {
    // Sharp ignition pop + sustained rocket whoosh + desert echo
    this.playTone(165, 38, 0.24, 'sine', 0.48, 0.35);
    this.playNoise(0.68, 'bandpass', 1050, 180, 0.76, 0.09, 0.55, 0.9);
    this.playNoise(0.24, 'highpass', 1600, 420, 0.46, 0.12, 0.35);
  }

  playBackblast(): void {
    this.playNoise(0.72, 'lowpass', 760, 82, 0.84, 0.08, 0.46);
    this.playTone(98, 30, 0.42, 'sine', 0.48, 0.25);
  }

  playTankCannon(): void {
    // Massive 120mm breach crack + visceral sub-bass shockwave + long desert canyon roll
    this.playNoise(0.09, 'highpass', 1800, 420, 0.88, 0.08, 0.65);
    this.playNoise(1.25, 'lowpass', 620, 44, 1.0, 0.06, 0.78);
    this.playTone(92, 24, 0.78, 'sine', 0.72, 0.42);
    this.playTone(140, 34, 0.32, 'sawtooth', 0.44, 0.32);
    // Breech ring & shell casing clank
    setTimeout(() => {
      this.playTone(880, 410, 0.12, 'triangle', 0.14);
      this.playNoise(0.14, 'bandpass', 1500, 620, 0.16, 0.12);
    }, 340);
  }

  playExplosion(heavy = false): void {
    const dur = heavy ? 1.85 : 1.15;
    this.playNoise(0.08, 'highpass', 2200, 600, heavy ? 0.78 : 0.58, 0.1, 0.58);
    this.playNoise(dur, 'lowpass', heavy ? 560 : 820, 38, heavy ? 1.0 : 0.86, 0.06, heavy ? 0.78 : 0.62);
    this.playTone(heavy ? 82 : 102, 22, heavy ? 1.05 : 0.65, 'sine', heavy ? 0.72 : 0.54, 0.38);
    // Falling gravel/shrapnel debris tail
    setTimeout(() => {
      this.playNoise(heavy ? 0.62 : 0.42, 'bandpass', 1350, 210, heavy ? 0.36 : 0.25, 0.24, 0.42);
    }, 95);
  }

  playArtilleryFire(): void {
    this.playTankCannon();
  }

  playIncomingWhistle(): void {
    this.playTone(1460, 280, 0.84, 'sine', 0.18, 0.28);
    this.playNoise(0.76, 'bandpass', 1900, 380, 0.14, 0.06, 0.22);
  }

  playMlrsLaunch(): void {
    // Layered procedural MLRS rocket ignition: sharp pressurized pop + sustained roaring low-end rumble + whoosh tail
    this.playNoise(0.08, 'highpass', 2200, 520, 0.82, 0.08, 0.52);
    this.playNoise(1.05, 'bandpass', 1350, 175, 0.92, 0.08, 0.68, 0.75);
    this.playNoise(1.25, 'lowpass', 480, 62, 0.96, 0.06, 0.72);
    this.playTone(155, 38, 0.55, 'sawtooth', 0.48, 0.38);
    this.playTone(76, 26, 0.88, 'sine', 0.56, 0.42);
  }

  playDistantExplosion(): void {
    // Rolling desert canyon impact boom with delayed slapback echo
    this.playNoise(1.65, 'lowpass', 420, 36, 0.92, 0.08, 0.85);
    this.playTone(72, 22, 1.15, 'sine', 0.58, 0.55);
    setTimeout(() => {
      this.playNoise(0.95, 'lowpass', 320, 44, 0.46, 0.14, 0.78);
    }, 280);
  }

  playMlrsSalvo(count = 5, intervalMs = 460): void {
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        this.playMlrsLaunch();
      }, i * intervalMs);
    }
  }

  // Distinct Bullet Impacts: Metallic Ricochet vs. Dry Sand/Concrete Hit
  playMetalRicochet(): void {
    const f0 = 2200 + Math.random() * 1400;
    const f1 = 680 + Math.random() * 480;
    this.playTone(f0, f1, 0.22 + Math.random() * 0.12, 'sine', 0.2, 0.42);
    this.playNoise(0.06, 'highpass', 3400, 1400, 0.24, 0.22, 0.2);
  }

  playSandImpact(): void {
    this.playNoise(0.11, 'bandpass', 720, 180, 0.24, 0.28, 0.14, 0.9);
    this.playTone(135, 52, 0.065, 'triangle', 0.12);
  }

  playGlassShatter(): void {
    this.playNoise(0.28, 'highpass', 3200, 1100, 0.38, 0.32, 0.28);
    this.playTone(3100, 1650, 0.1, 'sine', 0.11, 0.2);
    setTimeout(() => this.playNoise(0.18, 'highpass', 4200, 1800, 0.2, 0.35), 75);
  }

  playDoorToggle(opening: boolean): void {
    this.playTone(opening ? 130 : 190, opening ? 210 : 110, 0.22, 'triangle', 0.18);
    this.playNoise(0.14, 'bandpass', 700, 300, 0.14, 0.15);
    setTimeout(() => {
      this.playTone(opening ? 640 : 490, 220, 0.055, 'square', 0.09);
    }, opening ? 40 : 140);
  }

  playVehicleDoorSlam(): void {
    this.playTone(125, 38, 0.2, 'triangle', 0.42, 0.12);
    this.playNoise(0.16, 'lowpass', 660, 110, 0.44, 0.08, 0.12);
    setTimeout(() => {
      this.playTone(360, 115, 0.065, 'square', 0.11);
    }, 45);
  }

  playGearShiftClunk(): void {
    this.playTone(185, 62, 0.11, 'triangle', 0.28);
    this.playNoise(0.075, 'bandpass', 1150, 380, 0.24, 0.1);
    setTimeout(() => this.playTone(280, 140, 0.05, 'square', 0.08), 50);
  }

  playVehicleImpact(intensity01: number): void {
    const k = Math.max(0.15, Math.min(1, intensity01));
    this.playTone(110 + k * 50, 28, 0.28 + k * 0.14, 'sawtooth', 0.32 * k, 0.28);
    this.playNoise(0.32, 'lowpass', 880, 82, 0.48 * k, 0.16, 0.35);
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
      this.hornOsc1.frequency.value = 392; // Dual-tone military truck horn (G4 + B4)
      this.hornOsc2.frequency.value = 493.88;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 960;
      bp.Q.value = 1.3;
      this.hornGain = this.ctx.createGain();
      this.hornGain.gain.value = 0;
      this.hornOsc1.connect(bp);
      this.hornOsc2.connect(bp);
      bp.connect(this.hornGain);
      this.hornGain.connect(this.vehicleBus ?? this.masterGain);
      if (this.reverbNode) {
        const revS = this.ctx.createGain();
        revS.gain.value = 0.2;
        this.hornGain.connect(revS);
        revS.connect(this.reverbNode);
      }
      this.hornOsc1.start();
      this.hornOsc2.start();
    }
    this.hornGain.gain.setTargetAtTime(0.22, this.ctx.currentTime, 0.02);
  }

  /**
   * Rich multi-layered continuous vehicle engine:
   * - Combustion pulse LFO modulating engine growl
   * - Soft-clipping WaveShaper distortion grit
   * - Turbocharger spool whine on throttle
   * - Tire screech, sand/gravel rolling noise, AND brake hiss/squeal
   */
  updateVehicleAudio(
    active: boolean,
    rpm01: number,
    throttle01: number,
    slip01: number,
    speedMps: number,
    offRoad: boolean,
    isDiesel: boolean,
    braking = false,
    isBike = false,
    soundProfile?: 'varta' | 'mrap' | 'zaaz' | 'landcruiser' | 'pickup' | 'truck' | 'tank' | 'bike',
    isNeutral = false,
    gearNumber?: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (!active) {
      if (this.vehEngineGain) this.vehEngineGain.gain.setTargetAtTime(0, now, 0.08);
      if (this.vehTurboGain) this.vehTurboGain.gain.setTargetAtTime(0, now, 0.08);
      if (this.tireGain) this.tireGain.gain.setTargetAtTime(0, now, 0.05);
      if (this.gravelGain) this.gravelGain.gain.setTargetAtTime(0, now, 0.06);
      if (this.brakeGain) this.brakeGain.gain.setTargetAtTime(0, now, 0.05);
      this.gearShift.reset(1);
      this.setHorn(false);
      return;
    }

    if (!this.vehOscA || !this.vehOscB || !this.vehOscC || !this.vehFilter || !this.vehEngineGain) {
      this.vehOscA = this.ctx.createOscillator();
      this.vehOscB = this.ctx.createOscillator();
      this.vehOscC = this.ctx.createOscillator();
      this.vehOscA.type = 'sawtooth';
      this.vehOscB.type = 'triangle';
      this.vehOscC.type = 'square';

      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.72;
      const gritGain = this.ctx.createGain();
      gritGain.gain.value = 0.22;

      this.vehDrive = this.ctx.createWaveShaper();
      this.vehDrive.curve = this.createSaturationCurve(22);
      this.vehDrive.oversample = '2x';

      this.vehFilter = this.ctx.createBiquadFilter();
      this.vehFilter.type = 'lowpass';
      this.vehFilter.Q.value = 2.6;

      this.vehEngineGain = this.ctx.createGain();
      this.vehEngineGain.gain.value = 0;

      // Cylinder combustion rumble LFO modulating filter cutoff
      this.vehLfo = this.ctx.createOscillator();
      this.vehLfo.type = 'sine';
      this.vehLfo.frequency.value = 11;
      this.vehLfoGain = this.ctx.createGain();
      this.vehLfoGain.gain.value = 90;
      this.vehLfo.connect(this.vehLfoGain);
      this.vehLfoGain.connect(this.vehFilter.frequency);

      // Turbocharger spool whine
      this.vehTurboOsc = this.ctx.createOscillator();
      this.vehTurboOsc.type = 'sine';
      this.vehTurboOsc.frequency.value = 720;
      this.vehTurboGain = this.ctx.createGain();
      this.vehTurboGain.gain.value = 0;

      this.vehOscA.connect(this.vehDrive);
      this.vehOscB.connect(subGain);
      subGain.connect(this.vehDrive);
      this.vehOscC.connect(gritGain);
      gritGain.connect(this.vehDrive);
      this.vehDrive.connect(this.vehFilter);
      this.vehFilter.connect(this.vehEngineGain);
      this.vehEngineGain.connect(this.vehicleBus ?? this.masterGain);

      this.vehTurboOsc.connect(this.vehTurboGain);
      this.vehTurboGain.connect(this.vehicleBus ?? this.masterGain);

      this.vehOscA.start();
      this.vehOscB.start();
      this.vehOscC.start();
      this.vehLfo.start();
      this.vehTurboOsc.start();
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
      this.tireGain.connect(this.vehicleBus ?? this.masterGain);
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
      this.gravelGain.connect(this.vehicleBus ?? this.masterGain);
      this.gravelSrc.start();
    }

    if (this.noiseBuffer && (!this.brakeSrc || !this.brakeFilter || !this.brakeGain)) {
      this.brakeSrc = this.ctx.createBufferSource();
      this.brakeSrc.buffer = this.noiseBuffer;
      this.brakeSrc.loop = true;
      this.brakeFilter = this.ctx.createBiquadFilter();
      this.brakeFilter.type = 'bandpass';
      this.brakeFilter.frequency.value = 2150;
      this.brakeFilter.Q.value = 2.6;
      this.brakeGain = this.ctx.createGain();
      this.brakeGain.gain.value = 0;
      this.brakeSrc.connect(this.brakeFilter);
      this.brakeFilter.connect(this.brakeGain);
      this.brakeGain.connect(this.vehicleBus ?? this.masterGain);
      this.brakeSrc.start();
    }

    const absSpd = Math.abs(speedMps);
    const prof = soundProfile ?? (isBike ? 'bike' : isDiesel ? 'varta' : 'pickup');
    let baseHz = 56;
    let freqSpan = 162;
    let ratioB = 0.5;
    let ratioC = 1.498;
    let lfoBase = 12;
    let lfoSpan = 24;
    let lfoDepthBase = 65;
    let lfoDepthThrottle = 110;
    let filterBase = 270;
    let filterRpm = 580;
    let filterThrottle = 480;
    let volBase = 0.1;
    let hasTurbo = false;
    let turboStartHz = 620;
    let turboSpanHz = 1650;
    let turboMax = 0.045;

    if (prof === 'bike') {
      baseHz = 82; freqSpan = 250; ratioB = 1.0; ratioC = 2.01;
      lfoBase = 19; lfoSpan = 46; lfoDepthBase = 95; lfoDepthThrottle = 165;
      filterBase = 440; filterRpm = 1200; filterThrottle = 820; volBase = 0.095;
    } else if (prof === 'varta') {
      // Heavy armored turbo-diesel V8 MRAP: deep rumbling chug + noticeable turbo spool whistle
      baseHz = 36; freqSpan = 88; ratioB = 0.5; ratioC = 1.25;
      lfoBase = 7.2; lfoSpan = 20; lfoDepthBase = 80; lfoDepthThrottle = 130;
      filterBase = 185; filterRpm = 440; filterThrottle = 380; volBase = 0.135;
      hasTurbo = true; turboStartHz = 780; turboSpanHz = 2100; turboMax = 0.065;
    } else if (prof === 'zaaz') {
      // Vintage Soviet compact air-cooled engine: higher raspy twin-beat chug, NO turbo
      baseHz = 64; freqSpan = 185; ratioB = 0.75; ratioC = 1.88;
      lfoBase = 15.5; lfoSpan = 34; lfoDepthBase = 88; lfoDepthThrottle = 140;
      filterBase = 340; filterRpm = 760; filterThrottle = 590; volBase = 0.105;
      hasTurbo = false;
    } else if (prof === 'landcruiser') {
      // Refined 5.7L petrol V8 SUV: smooth deep warm purr, velvety harmonics, quiet idle
      baseHz = 48; freqSpan = 138; ratioB = 0.5; ratioC = 1.5;
      lfoBase = 10.5; lfoSpan = 22; lfoDepthBase = 45; lfoDepthThrottle = 78;
      filterBase = 240; filterRpm = 520; filterThrottle = 420; volBase = 0.095;
      hasTurbo = false;
    } else if (prof === 'tank') {
      // Massive armored tank diesel/turbine growl
      baseHz = 29; freqSpan = 72; ratioB = 0.5; ratioC = 1.33;
      lfoBase = 6.0; lfoSpan = 16; lfoDepthBase = 95; lfoDepthThrottle = 150;
      filterBase = 155; filterRpm = 360; filterThrottle = 320; volBase = 0.15;
      hasTurbo = true; turboStartHz = 520; turboSpanHz = 1350; turboMax = 0.055;
    } else if (prof === 'mrap') {
      // Distinct heavier MRAP tactical diesel: deeper bass thump, crisp mechanical clatter & subtle turbo spool
      baseHz = 32; freqSpan = 78; ratioB = 0.5; ratioC = 1.333;
      lfoBase = 6.2; lfoSpan = 17.5; lfoDepthBase = 96; lfoDepthThrottle = 148;
      filterBase = 162; filterRpm = 395; filterThrottle = 350; volBase = 0.145;
      hasTurbo = true; turboStartHz = 590; turboSpanHz = 1680; turboMax = 0.058;
    } else if (prof === 'pickup') {
      // Rugged Land Cruiser 79 4.5L diesel V8 technical: deep growl + mild turbo whistle + load grit
      baseHz = 41; freqSpan = 112; ratioB = 0.5; ratioC = 1.33;
      lfoBase = 8.4; lfoSpan = 21; lfoDepthBase = 76; lfoDepthThrottle = 128;
      filterBase = 210; filterRpm = 490; filterThrottle = 440; volBase = 0.125;
      hasTurbo = true; turboStartHz = 720; turboSpanHz = 1850; turboMax = 0.048;
    } else if (prof === 'truck') {
      baseHz = 34; freqSpan = 82; ratioB = 0.5; ratioC = 1.25;
      lfoBase = 6.8; lfoSpan = 18; lfoDepthBase = 82; lfoDepthThrottle = 128;
      filterBase = 175; filterRpm = 420; filterThrottle = 360; volBase = 0.13;
      hasTurbo = true; turboStartHz = 640; turboSpanHz = 1580; turboMax = 0.05;
    }

    const shift = this.gearShift.update(gearNumber, isNeutral, performance.now(), throttle01);
    if (shift.direction && !this.muted && this.noiseBuffer && this.vehicleBus) {
      // Crisp diesel shift transition: brief mechanical clunk + subtle turbo flutter burst
      const sSrc = this.ctx.createBufferSource();
      sSrc.buffer = this.noiseBuffer;
      const sFilt = this.ctx.createBiquadFilter();
      sFilt.type = 'bandpass';
      sFilt.frequency.setValueAtTime(shift.direction === 'up' ? (hasTurbo ? 1650 : 520) : 340, now);
      sFilt.Q.value = shift.direction === 'up' ? 2.1 : 1.4;
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(shift.direction === 'up' ? 0.11 : 0.08, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      sSrc.connect(sFilt);
      sFilt.connect(sGain);
      sGain.connect(this.vehicleBus);
      sSrc.start(now, Math.random() * 0.5, 0.12);
    }

    const revBoost = (isNeutral ? 1 + throttle01 * 0.42 : 1) * shift.surgeBoost;
    const targetHz = (baseHz + rpm01 * freqSpan) * (isNeutral ? 1.0 + throttle01 * 0.14 : 1.0) * shift.pitchDipMultiplier;
    this.vehOscA.frequency.setTargetAtTime(targetHz, now, isNeutral ? 0.024 : 0.035);
    this.vehOscB.frequency.setTargetAtTime(targetHz * ratioB, now, isNeutral ? 0.024 : 0.035);
    this.vehOscC.frequency.setTargetAtTime(targetHz * ratioC, now, isNeutral ? 0.026 : 0.04);
    this.vehLfo?.frequency.setTargetAtTime(lfoBase + rpm01 * lfoSpan * (isNeutral ? 1.25 : 1.0), now, 0.035);
    this.vehLfoGain?.gain.setTargetAtTime((lfoDepthBase + throttle01 * lfoDepthThrottle) * revBoost, now, 0.035);

    this.vehFilter.frequency.setTargetAtTime(
      (filterBase + rpm01 * filterRpm + throttle01 * filterThrottle) * (isNeutral ? 1.38 : 1.0) * shift.pitchDipMultiplier,
      now,
      0.035,
    );
    const engineVol = this.muted ? 0 : (volBase + rpm01 * 0.105 + throttle01 * 0.125) * revBoost;
    this.vehEngineGain.gain.setTargetAtTime(Math.min(0.44, engineVol), now, 0.04);

    if (this.vehTurboOsc && this.vehTurboGain) {
      this.vehTurboOsc.frequency.setTargetAtTime(turboStartHz + rpm01 * turboSpanHz + throttle01 * 480, now, 0.07);
      const turboVol = !this.muted && hasTurbo ? Math.max(0, (rpm01 - 0.2) * throttle01 * turboMax * revBoost) : 0;
      this.vehTurboGain.gain.setTargetAtTime(turboVol, now, 0.07);
    }

    // Realistic Neutral (N) rev limiter exhaust crackle / pops on heavy throttle & lift-off!
    if (isNeutral && !this.muted && this.noiseBuffer && this.vehicleBus) {
      const nowMs = performance.now();
      const liftedOff = this.prevNeutralThrottle > 0.45 && throttle01 < 0.2 && rpm01 > 0.45;
      const atRedline = throttle01 > 0.5 && rpm01 > 0.88 && Math.random() < 0.28;
      if ((liftedOff || atRedline) && nowMs - this.lastCrackleMs > 95) {
        this.lastCrackleMs = nowMs;
        const popSrc = this.ctx.createBufferSource();
        popSrc.buffer = this.noiseBuffer;
        const popFilt = this.ctx.createBiquadFilter();
        popFilt.type = 'bandpass';
        popFilt.frequency.setValueAtTime(atRedline ? 380 + Math.random() * 260 : 280 + Math.random() * 340, now);
        popFilt.Q.value = 1.6;
        const popGain = this.ctx.createGain();
        popGain.gain.setValueAtTime(liftedOff ? 0.26 : 0.18, now);
        popGain.gain.exponentialRampToValueAtTime(0.001, now + (liftedOff ? 0.14 : 0.08));
        popSrc.connect(popFilt);
        popFilt.connect(popGain);
        popGain.connect(this.vehicleBus);
        popSrc.start(now, Math.random() * 0.8, 0.16);
      }
    }
    this.prevNeutralThrottle = isNeutral ? throttle01 : 0;

    const surfAudio = computeSurfaceTireParams(
      offRoad,
      absSpd,
      slip01,
      braking,
      isDiesel || prof === 'pickup' || prof === 'varta' || prof === 'mrap' || prof === 'truck' || prof === 'tank',
    );
    if (this.tireGain && this.tireFilter) {
      this.tireFilter.frequency.setTargetAtTime(surfAudio.screechFreqHz, now, 0.04);
      this.tireGain.gain.setTargetAtTime(this.muted ? 0 : surfAudio.screechGain, now, 0.04);
    }

    if (this.gravelGain && this.gravelFilter) {
      this.gravelFilter.frequency.setTargetAtTime(surfAudio.rollingFreqHz, now, 0.05);
      this.gravelGain.gain.setTargetAtTime(this.muted ? 0 : surfAudio.rollingGain, now, 0.06);
    }

    if (this.brakeGain && this.brakeFilter) {
      this.brakeFilter.frequency.setTargetAtTime(surfAudio.brakeFreqHz, now, 0.04);
      this.brakeGain.gain.setTargetAtTime(this.muted ? 0 : surfAudio.brakeGain, now, 0.045);
    }
  }

  /**
   * Realistic vehicle ignition sequence:
   * - Starter solenoid click
   * - Rhythmic starter motor cranking pulses (whir-chug-chug-chug)
   * - Compression catch / exhaust flare roar
   * - Smooth settle into idle RPM
   */
  playEngineStart(
    soundProfile?: 'varta' | 'mrap' | 'zaaz' | 'landcruiser' | 'pickup' | 'truck' | 'tank' | 'bike',
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const now = this.ctx.currentTime;
    const out = this.vehicleBus ?? this.masterGain;
    const prof = soundProfile ?? 'varta';
    const isHeavy = prof === 'tank' || prof === 'mrap' || prof === 'varta' || prof === 'truck';
    const isBike = prof === 'bike';

    // 1. Key / relay ignition click
    this.playTone(1350, 420, 0.035, 'square', 0.14);

    // 2. Starter crank pulses (3-5 rhythmic compression strokes)
    const crankCount = prof === 'tank' ? 5 : isHeavy ? 4 : isBike ? 2 : 3;
    const crankGap = prof === 'tank' ? 0.165 : isHeavy ? 0.145 : isBike ? 0.095 : 0.115;
    const crankBase = prof === 'tank' ? 74 : isHeavy ? 92 : prof === 'zaaz' ? 148 : isBike ? 210 : 122;

    for (let i = 0; i < crankCount; i++) {
      const t = now + 0.05 + i * crankGap;
      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = isHeavy ? 'sawtooth' : 'triangle';
      const f = crankBase + i * 10;
      osc.frequency.setValueAtTime(f * 0.85, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.42, t + crankGap * 0.45);
      osc.frequency.exponentialRampToValueAtTime(f * 0.78, t + crankGap * 0.92);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(isHeavy ? 480 : 760, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(isHeavy ? 0.24 : 0.19, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.015, t + crankGap * 0.94);
      osc.connect(filt);
      filt.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + crankGap);
    }

    // 3. Engine catch / ignition flare roar + exhaust puff
    const catchT = now + 0.05 + crankCount * crankGap;
    const roarOsc = this.ctx.createOscillator();
    const roarSub = this.ctx.createOscillator();
    const roarFilt = this.ctx.createBiquadFilter();
    const roarGain = this.ctx.createGain();
    roarOsc.type = 'sawtooth';
    roarSub.type = 'triangle';
    const flarePeak = prof === 'tank' ? 88 : prof === 'mrap' ? 98 : prof === 'varta' ? 105 : prof === 'landcruiser' ? 132 : prof === 'zaaz' ? 170 : isBike ? 260 : 124;
    const idleEnd = prof === 'tank' ? 32 : prof === 'mrap' ? 36 : prof === 'varta' ? 40 : prof === 'landcruiser' ? 52 : prof === 'zaaz' ? 68 : isBike ? 92 : 56;
    roarOsc.frequency.setValueAtTime(flarePeak * 0.55, catchT);
    roarOsc.frequency.exponentialRampToValueAtTime(flarePeak, catchT + 0.16);
    roarOsc.frequency.exponentialRampToValueAtTime(idleEnd, catchT + 0.72);
    roarSub.frequency.setValueAtTime(flarePeak * 0.28, catchT);
    roarSub.frequency.exponentialRampToValueAtTime(flarePeak * 0.5, catchT + 0.16);
    roarSub.frequency.exponentialRampToValueAtTime(idleEnd * 0.5, catchT + 0.72);
    roarFilt.type = 'lowpass';
    roarFilt.frequency.setValueAtTime(isHeavy ? 620 : 940, catchT);
    roarFilt.frequency.exponentialRampToValueAtTime(isHeavy ? 220 : 320, catchT + 0.72);
    roarGain.gain.setValueAtTime(0.001, catchT);
    roarGain.gain.linearRampToValueAtTime(isHeavy ? 0.34 : 0.26, catchT + 0.08);
    roarGain.gain.exponentialRampToValueAtTime(0.001, catchT + 0.76);
    roarOsc.connect(roarFilt);
    roarSub.connect(roarFilt);
    roarFilt.connect(roarGain);
    roarGain.connect(out);
    roarOsc.start(catchT);
    roarSub.start(catchT);
    roarOsc.stop(catchT + 0.78);
    roarSub.stop(catchT + 0.78);

    // Exhaust ignition bark noise puff
    if (this.noiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const nFilt = this.ctx.createBiquadFilter();
      nFilt.type = 'bandpass';
      nFilt.frequency.setValueAtTime(isHeavy ? 240 : 420, catchT);
      nFilt.Q.value = 1.2;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(isHeavy ? 0.32 : 0.22, catchT);
      nGain.gain.exponentialRampToValueAtTime(0.001, catchT + 0.34);
      nSrc.connect(nFilt);
      nFilt.connect(nGain);
      nGain.connect(out);
      nSrc.start(catchT, Math.random() * 0.5, 0.36);
    }
  }

  /** Soft organic desert wind ambient bed (routed through ambientBus — zero harsh startup static!) */
  updateDesertWind(dt: number, speedMps: number, insideCabin: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (!this.windSrc || !this.windFilter || !this.windGain) {
      this.windSrc = this.ctx.createBufferSource();
      this.windSrc.buffer = this.noiseBuffer;
      this.windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'lowpass';
      this.windFilter.frequency.value = 240;
      this.windFilter.Q.value = 0.6;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      this.windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.ambientBus ?? this.masterGain);
      this.windSrc.start();
    }
    this.windPhase += dt * 0.2;
    const gust = 0.5 + 0.5 * Math.sin(this.windPhase) * Math.cos(this.windPhase * 0.43 + 0.8);
    const spdFactor = Math.min(1, Math.abs(speedMps) / 38);
    const targetFreq = (insideCabin ? 160 : 210) + gust * 110 + spdFactor * 260;
    // Ultra-gentle at rest so launch NEVER sounds like harsh wind/static!
    const idleBase = insideCabin ? 0.004 : 0.012 + gust * 0.01;
    const targetVol = this.muted ? 0 : idleBase + spdFactor * (insideCabin ? 0.022 : 0.048);
    const now = this.ctx.currentTime;
    this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.35);
    this.windGain.gain.setTargetAtTime(targetVol, now, 0.3);
  }

  playElevatorMove(): void {
    this.playTone(92, 118, 0.65, 'sine', 0.16);
  }

  playElevatorChime(): void {
    this.playTone(880, 880, 0.26, 'sine', 0.2, 0.15);
    setTimeout(() => this.playTone(1174, 1174, 0.35, 'sine', 0.18, 0.2), 160);
  }

  playReload(): void {
    this.playNoise(0.08, 'highpass', 1800, 900, 0.18, 0.1);
    setTimeout(() => this.playTone(540, 380, 0.07, 'square', 0.14), 140);
  }

  playAmmoRefill(): void {
    this.playTone(440, 660, 0.14, 'triangle', 0.22);
    setTimeout(() => this.playTone(660, 880, 0.18, 'triangle', 0.2), 90);
  }

  playParachute(): void {
    this.playNoise(0.46, 'lowpass', 1100, 180, 0.44, 0.1, 0.2);
  }

  updateJetEngine(active: boolean, throttle: number, profile: 'f15e' | 'f2a' | 'su57' = 'f15e'): void {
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
      this.jetFilter = this.ctx.createBiquadFilter();
      this.jetFilter.type = 'lowpass';
      this.jetFilter.frequency.value = 520;
      this.jetGain = this.ctx.createGain();
      this.jetGain.gain.value = 0;
      this.jetOsc.connect(this.jetFilter);
      if (this.noiseBuffer) {
        this.jetNoiseSrc = this.ctx.createBufferSource();
        this.jetNoiseSrc.buffer = this.noiseBuffer;
        this.jetNoiseSrc.loop = true;
        const jnGain = this.ctx.createGain();
        jnGain.gain.value = 0.55;
        this.jetNoiseSrc.connect(jnGain);
        jnGain.connect(this.jetFilter);
        this.jetNoiseSrc.start();
      }
      this.jetFilter.connect(this.jetGain);
      this.jetGain.connect(this.vehicleBus ?? this.masterGain);
      this.jetOsc.start();
    }
    // Distinct turbine acoustics per aircraft:
    // F-15E: heavy twin-engine deep roar; F-2A: crisp high-whine single engine; Su-57: deep rumbling stealth harmonics
    const baseFreq = profile === 'f2a' ? 92 : profile === 'su57' ? 56 : 68;
    const sweepFreq = profile === 'f2a' ? 245 : profile === 'su57' ? 168 : 195;
    const filterBase = profile === 'f2a' ? 540 : profile === 'su57' ? 360 : 420;
    const filterSweep = profile === 'f2a' ? 1280 : profile === 'su57' ? 880 : 980;
    const gainBoost = profile === 'su57' ? 0.13 : profile === 'f2a' ? 0.095 : 0.105;
    if (this.jetFilter) {
      this.jetFilter.Q.setTargetAtTime(profile === 'f2a' ? 2.4 : profile === 'su57' ? 3.2 : 1.6, this.ctx.currentTime, 0.1);
    }
    const targetFreq = baseFreq + throttle * sweepFreq;
    const targetGain = this.muted ? 0 : gainBoost + throttle * 0.19;
    this.jetOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.1);
    this.jetFilter?.frequency.setTargetAtTime(filterBase + throttle * filterSweep, this.ctx.currentTime, 0.1);
    this.jetGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.12);
  }

  playShellPing(): void {
    this.playTone(4200 + Math.random() * 900, 2900, 0.048, 'sine', 0.085, 0.08);
  }

  playMagDrop(): void {
    this.playNoise(0.085, 'bandpass', 1100, 380, 0.25, 0.14);
    this.playTone(260, 140, 0.075, 'triangle', 0.16);
  }

  playChargingHandle(): void {
    this.playNoise(0.09, 'highpass', 2200, 950, 0.26, 0.1);
    this.playTone(680, 340, 0.055, 'square', 0.12);
    setTimeout(() => {
      this.playTone(520, 220, 0.065, 'square', 0.14);
    }, 110);
  }

  playRpgDetent(): void {
    this.playTone(320, 180, 0.085, 'sawtooth', 0.18);
    setTimeout(() => this.playTone(880, 420, 0.055, 'triangle', 0.16), 85);
  }

  playRadioSquelch(): void {
    this.playNoise(0.09, 'bandpass', 2400, 1600, 0.19, 0.08);
    setTimeout(() => this.playTone(1420, 1420, 0.045, 'sine', 0.085), 32);
  }

  playTacticalRadioChatter(textAr?: string): void {
    this.playRadioSquelch();
    if (textAr) {
      setTimeout(() => this.speakArabic(textAr), 120);
    }
    setTimeout(() => this.playNoise(0.06, 'bandpass', 2200, 1500, 0.14, 0.1), 1600);
  }

  playMetalCrash(intensity01 = 0.8): void {
    const k = Math.max(0.2, Math.min(1, intensity01));
    this.playNoise(0.36, 'bandpass', 1450, 220, 0.58 * k, 0.2, 0.35);
    this.playTone(240, 62, 0.28, 'sawtooth', 0.32 * k, 0.2);
    this.playTone(580, 185, 0.2, 'square', 0.16 * k, 0.18);
  }

  playJetAlarm(): void {
    this.playTone(920, 640, 0.22, 'square', 0.16);
    setTimeout(() => this.playTone(920, 640, 0.22, 'square', 0.16), 260);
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
      this.droneGain.connect(this.vehicleBus ?? this.masterGain);
      this.droneOsc.start();
    }
    this.droneOsc.frequency.setTargetAtTime(165 + throttle01 * 90, this.ctx.currentTime, 0.08);
    this.droneGain.gain.setTargetAtTime(0.085 + throttle01 * 0.055, this.ctx.currentTime, 0.08);
  }

  playAnimalSound(kind: 'camel' | 'sheep' | 'dog' | 'wolf' | 'leopard' | 'lion', distM: number): void {
    if (!this.ctx || !this.masterGain || this.muted || distM > 140) return;
    const vol = Math.max(0.1, Math.min(1, 1 - distM / 140));
    if (kind === 'camel') {
      this.playTone(118, 68, 0.58, 'sawtooth', 0.26 * vol, 0.2);
      this.playNoise(0.42, 'bandpass', 320, 140, 0.24 * vol, 0.14, 0.2);
    } else if (kind === 'sheep') {
      this.playTone(430, 310, 0.42, 'sawtooth', 0.17 * vol, 0.12);
      this.playNoise(0.32, 'bandpass', 1100, 620, 0.14 * vol, 0.15);
    } else if (kind === 'dog') {
      this.playTone(390, 175, 0.12, 'sawtooth', 0.3 * vol, 0.18);
      this.playNoise(0.11, 'bandpass', 980, 420, 0.26 * vol, 0.15, 0.15);
      setTimeout(() => {
        this.playTone(420, 165, 0.13, 'sawtooth', 0.28 * vol, 0.18);
        this.playNoise(0.12, 'bandpass', 1050, 380, 0.22 * vol, 0.12, 0.15);
      }, 210);
    } else if (kind === 'wolf') {
      this.playTone(280, 620, 0.55, 'triangle', 0.24 * vol, 0.55);
      setTimeout(() => {
        this.playTone(620, 260, 0.92, 'triangle', 0.2 * vol, 0.55);
      }, 520);
    } else if (kind === 'leopard') {
      this.playNoise(0.65, 'bandpass', 480, 150, 0.36 * vol, 0.18, 0.28);
      this.playTone(170, 82, 0.55, 'sawtooth', 0.26 * vol, 0.25);
    } else if (kind === 'lion') {
      this.playNoise(1.15, 'lowpass', 580, 110, 0.52 * vol, 0.12, 0.55);
      this.playTone(135, 52, 0.95, 'sawtooth', 0.4 * vol, 0.48);
      setTimeout(() => {
        this.playTone(110, 48, 0.62, 'triangle', 0.26 * vol, 0.42);
      }, 420);
    }
  }

  updatePoliceSiren(active: boolean, elapsed: number): void {
    if (!this.ctx || !this.masterGain) return;
    if (!active || this.muted) {
      if (this.sirenGain) this.sirenGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
      return;
    }
    if (!this.sirenOsc || !this.sirenGain) {
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenOsc.type = 'sawtooth';
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      bp.Q.value = 1.6;
      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0;
      this.sirenOsc.connect(bp);
      bp.connect(this.sirenGain);
      this.sirenGain.connect(this.ambientBus ?? this.masterGain);
      this.sirenOsc.start();
    }
    const sweep = 0.5 + 0.5 * Math.sin(elapsed * 5.2);
    this.sirenOsc.frequency.setTargetAtTime(640 + sweep * 560, this.ctx.currentTime, 0.04);
    this.sirenGain.gain.setTargetAtTime(0.085, this.ctx.currentTime, 0.08);
  }

  speakArabic(textAr: string): void {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking) return;
      const u = new SpeechSynthesisUtterance(textAr);
      u.lang = 'ar-SA';
      u.rate = 0.98;
      u.pitch = 0.94;
      u.volume = 0.7;
      synth.speak(u);
    } catch {
      // Ignore speech synthesis errors on unsupported headless/mobile engines
    }
  }

  playRadioBeep(): void {
    this.playTone(880, 1180, 0.09, 'sine', 0.13);
    this.playNoise(0.14, 'bandpass', 2200, 1400, 0.15, 0.12);
  }

  dispose(): void {
    try {
      this.jetOsc?.stop();
      this.jetNoiseSrc?.stop();
      this.vehOscA?.stop();
      this.vehOscB?.stop();
      this.vehOscC?.stop();
      this.vehLfo?.stop();
      this.vehTurboOsc?.stop();
      this.tireNoiseSrc?.stop();
      this.gravelSrc?.stop();
      this.brakeSrc?.stop();
      this.windSrc?.stop();
      this.hornOsc1?.stop();
      this.hornOsc2?.stop();
      this.droneOsc?.stop();
      this.sirenOsc?.stop();
      this.jetOsc = null;
      this.jetNoiseSrc = null;
      this.jetGain = null;
      this.vehOscA = null;
      this.vehOscB = null;
      this.vehOscC = null;
      this.vehLfo = null;
      this.vehTurboOsc = null;
      this.vehTurboGain = null;
      this.vehEngineGain = null;
      this.tireNoiseSrc = null;
      this.tireGain = null;
      this.gravelSrc = null;
      this.gravelGain = null;
      this.brakeSrc = null;
      this.brakeGain = null;
      this.windSrc = null;
      this.windGain = null;
      this.hornOsc1 = null;
      this.hornOsc2 = null;
      this.hornGain = null;
      this.droneOsc = null;
      this.droneGain = null;
      this.sirenOsc = null;
      this.sirenGain = null;
      this.reverbNode = null;
      this.reverbGain = null;
      this.compressor = null;
      this.ctx?.close();
    } catch {
      // ignore close errors
    }
    this.ctx = null;
  }
}
