import * as THREE from 'three';
import { DriveSurfaceType } from './worldLayout';
import { ProceduralTexturePack } from './textures';

export const TRACK_HOLD_SEC = 15.0;
export const TRACK_FADE_SEC = 35.0; // Total ~50s desert track lifetime (15s vivid + 35s smooth windblown fade)
export const SKID_HOLD_SEC = 4.0;
export const SKID_FADE_SEC = 11.0; // Total ~15s asphalt skid mark lifetime

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Pure fade curve matching the GLSL track fragment shader (tested directly via node:test) */
export function computeTrackOpacity(
  ageSec: number,
  holdSec = TRACK_HOLD_SEC,
  fadeSec = TRACK_FADE_SEC,
  peakOpacity = 0.75,
): number {
  if (ageSec <= 0) return peakOpacity;
  if (ageSec <= holdSec) return peakOpacity;
  if (ageSec >= holdSec + fadeSec) return 0;
  return peakOpacity * (1.0 - smoothstep(holdSec, holdSec + fadeSec, ageSec));
}

const TRACK_VERTEX_SHADER = `
attribute float aBornTime;
attribute float aValid;
varying vec2 vUv;
varying float vBornTime;
varying float vValid;

void main() {
  vUv = uv;
  vBornTime = aBornTime;
  vValid = aValid;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const TRACK_FRAGMENT_SHADER = `
uniform sampler2D uMap;
uniform float uCurrentTime;
uniform float uHoldTime;
uniform float uFadeTime;
uniform float uPeakOpacity;

varying vec2 vUv;
varying float vBornTime;
varying float vValid;

void main() {
  if (vValid < 0.5) discard;
  float age = uCurrentTime - vBornTime;
  if (age < 0.0 || age >= (uHoldTime + uFadeTime)) discard;
  float fade = 1.0 - smoothstep(uHoldTime, uHoldTime + uFadeTime, age);
  vec4 tex = texture2D(uMap, vUv);
  float alpha = tex.a * fade * uPeakOpacity * vValid;
  if (alpha < 0.006) discard;
  gl_FragColor = vec4(tex.rgb, alpha);
}
`;

class TrackRibbon {
  public readonly mesh: THREE.Mesh;
  private readonly maxSegs: number;
  private readonly positions: Float32Array;
  private readonly uvs: Float32Array;
  private readonly bornTimes: Float32Array;
  private readonly validFlags: Float32Array;
  private readonly geo: THREE.BufferGeometry;
  public readonly mat: THREE.ShaderMaterial;

  private writeCursor = 0; // next quad slot (0..maxSegs-1)
  private hasPrev = false;
  private hasPrevEdges = false;
  private prevX = 0;
  private prevY = 0;
  private prevZ = 0;
  private prevLeftX = 0;
  private prevLeftY = 0;
  private prevLeftZ = 0;
  private prevRightX = 0;
  private prevRightY = 0;
  private prevRightZ = 0;
  private prevV = 0;
  private lastBornTime = 0;

  constructor(
    texture: THREE.CanvasTexture,
    maxSegs: number,
    holdTime: number,
    fadeTime: number,
    peakOpacity: number,
  ) {
    this.maxSegs = maxSegs;
    const vertCount = maxSegs * 4;
    const idxCount = maxSegs * 6;

    this.positions = new Float32Array(vertCount * 3);
    this.uvs = new Float32Array(vertCount * 2);
    this.bornTimes = new Float32Array(vertCount);
    this.validFlags = new Float32Array(vertCount); // initialized to 0 (hidden)
    const indices = new Uint32Array(idxCount);

    for (let i = 0; i < maxSegs; i++) {
      const v0 = i * 4;
      const k = i * 6;
      indices[k] = v0;
      indices[k + 1] = v0 + 1;
      indices[k + 2] = v0 + 2;
      indices[k + 3] = v0 + 2;
      indices[k + 4] = v0 + 1;
      indices[k + 5] = v0 + 3;
    }

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(this.uvs, 2));
    this.geo.setAttribute('aBornTime', new THREE.BufferAttribute(this.bornTimes, 1));
    this.geo.setAttribute('aValid', new THREE.BufferAttribute(this.validFlags, 1));
    this.geo.setIndex(new THREE.BufferAttribute(indices, 1));
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 20000);

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: texture },
        uCurrentTime: { value: 0 },
        uHoldTime: { value: holdTime },
        uFadeTime: { value: fadeTime },
        uPeakOpacity: { value: peakOpacity },
      },
      vertexShader: TRACK_VERTEX_SHADER,
      fragmentShader: TRACK_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  public breakTrail(): void {
    this.hasPrev = false;
    this.hasPrevEdges = false;
  }

  public addSample(
    wx: number,
    wy: number,
    wz: number,
    nx: number,
    ny: number,
    nz: number,
    trackWidth: number,
    nowSec: number,
    uvScale: number,
    minStep = 0.42,
    maxJump = 5.5,
    hullRight?: [number, number, number],
    forceEmit = false,
  ): boolean {
    if (!this.hasPrev) {
      this.prevX = wx;
      this.prevY = wy;
      this.prevZ = wz;
      this.lastBornTime = nowSec;
      this.hasPrev = true;
      return false;
    }

    const dx = wx - this.prevX;
    const dy = wy - this.prevY;
    const dz = wz - this.prevZ;
    const dist = Math.hypot(dx, dy, dz);

    if (dist > maxJump) {
      // Teleport / fast-travel / surface jump — start a fresh ribbon without stretching
      this.prevX = wx;
      this.prevY = wy;
      this.prevZ = wz;
      this.lastBornTime = nowSec;
      this.hasPrevEdges = false;
      return false;
    }
    if (!forceEmit && dist < minStep) return false;
    if (dist < 0.04) return false;

    // Right vector: prefer explicit hull-lateral axis on tanks (prevents twisting on crab/pivot turns!)
    let rx: number;
    let ry: number;
    let rz: number;
    if (hullRight) {
      rx = hullRight[0];
      ry = hullRight[1];
      rz = hullRight[2];
    } else {
      const fx = dx / dist;
      const fy = dy / dist;
      const fz = dz / dist;
      rx = fy * nz - fz * ny;
      ry = fz * nx - fx * nz;
      rz = fx * ny - fy * nx;
    }
    const rLen = Math.hypot(rx, ry, rz);
    if (rLen < 1e-4) {
      rx = 1;
      ry = 0;
      rz = 0;
    } else {
      rx /= rLen;
      ry /= rLen;
      rz /= rLen;
    }

    const hw = trackWidth * 0.5;
    const lx = wx - rx * hw;
    const ly = wy - ry * hw;
    const lz = wz - rz * hw;
    const rxW = wx + rx * hw;
    const ryW = wy + ry * hw;
    const rzW = wz + rz * hw;

    // On first quad after a break, seed previous edge perpendicular to the track axis
    if (!this.hasPrevEdges) {
      this.prevLeftX = this.prevX - rx * hw;
      this.prevLeftY = this.prevY - ry * hw;
      this.prevLeftZ = this.prevZ - rz * hw;
      this.prevRightX = this.prevX + rx * hw;
      this.prevRightY = this.prevY + ry * hw;
      this.prevRightZ = this.prevZ + rz * hw;
      this.hasPrevEdges = true;
    }

    const nextV = this.prevV + dist * uvScale;
    const slot = this.writeCursor;
    const v0 = slot * 4;
    const pOff = v0 * 3;
    const uvOff = v0 * 2;

    // Quad vertices: [0: prevL, 1: prevR, 2: currL, 3: currR]
    this.positions[pOff] = this.prevLeftX;
    this.positions[pOff + 1] = this.prevLeftY;
    this.positions[pOff + 2] = this.prevLeftZ;
    this.positions[pOff + 3] = this.prevRightX;
    this.positions[pOff + 4] = this.prevRightY;
    this.positions[pOff + 5] = this.prevRightZ;
    this.positions[pOff + 6] = lx;
    this.positions[pOff + 7] = ly;
    this.positions[pOff + 8] = lz;
    this.positions[pOff + 9] = rxW;
    this.positions[pOff + 10] = ryW;
    this.positions[pOff + 11] = rzW;

    this.uvs[uvOff] = 0;
    this.uvs[uvOff + 1] = this.prevV;
    this.uvs[uvOff + 2] = 1;
    this.uvs[uvOff + 3] = this.prevV;
    this.uvs[uvOff + 4] = 0;
    this.uvs[uvOff + 5] = nextV;
    this.uvs[uvOff + 6] = 1;
    this.uvs[uvOff + 7] = nextV;

    this.bornTimes[v0] = this.lastBornTime;
    this.bornTimes[v0 + 1] = this.lastBornTime;
    this.bornTimes[v0 + 2] = nowSec;
    this.bornTimes[v0 + 3] = nowSec;

    this.validFlags[v0] = 1;
    this.validFlags[v0 + 1] = 1;
    this.validFlags[v0 + 2] = 1;
    this.validFlags[v0 + 3] = 1;

    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.uv as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aBornTime as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aValid as THREE.BufferAttribute).needsUpdate = true;

    this.writeCursor = (this.writeCursor + 1) % this.maxSegs;
    this.prevX = wx;
    this.prevY = wy;
    this.prevZ = wz;
    this.prevLeftX = lx;
    this.prevLeftY = ly;
    this.prevLeftZ = lz;
    this.prevRightX = rxW;
    this.prevRightY = ryW;
    this.prevRightZ = rzW;
    this.prevV = nextV;
    this.lastBornTime = nowSec;
    return true;
  }

  public clear(): void {
    this.validFlags.fill(0);
    (this.geo.attributes.aValid as THREE.BufferAttribute).needsUpdate = true;
    this.writeCursor = 0;
    this.hasPrev = false;
    this.hasPrevEdges = false;
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}

interface VehicleRibbonPair {
  sandLeft: TrackRibbon;
  sandRight: TrackRibbon;
  skidLeft: TrackRibbon;
  skidRight: TrackRibbon;
  isTracked: boolean;
  lastYaw: number;
  hasYaw: boolean;
}

const DUST_VERTEX_SHADER = `
attribute float aSize;
attribute float aAlpha;
varying float vAlpha;

void main() {
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * (280.0 / max(1.0, -mv.z));
  gl_Position = projectionMatrix * mv;
}
`;

const DUST_FRAGMENT_SHADER = `
uniform sampler2D uMap;
varying float vAlpha;

void main() {
  if (vAlpha <= 0.005) discard;
  vec4 c = texture2D(uMap, gl_PointCoord);
  float a = c.a * vAlpha;
  if (a <= 0.005) discard;
  gl_FragColor = vec4(c.rgb, a);
}
`;

export interface VehicleTrackUpdateParams {
  id: string;
  isTracked: boolean;
  trackWidth: number;
  leftWorldX: number;
  leftWorldY: number;
  leftWorldZ: number;
  leftNormalX: number;
  leftNormalY: number;
  leftNormalZ: number;
  leftSurface: DriveSurfaceType;
  rightWorldX: number;
  rightWorldY: number;
  rightWorldZ: number;
  rightNormalX: number;
  rightNormalY: number;
  rightNormalZ: number;
  rightSurface: DriveSurfaceType;
  speedMps: number;
  yaw?: number;
  angularVel?: number;
  throttle: number;
  braking: boolean;
  handbrake: boolean;
  slipIntensity: number;
  nowSec: number;
  dt: number;
}

export class TireTrackSystem {
  public readonly group = new THREE.Group();
  private readonly texPack: ProceduralTexturePack;
  private readonly ribbons = new Map<string, VehicleRibbonPair>();
  private isMobile: boolean;

  // Pooled soft sandy-ochre rear-tire dust plume system (single draw call)
  private readonly maxDust = 260;
  private readonly dustPos: Float32Array;
  private readonly dustVel: Float32Array;
  private readonly dustAge: Float32Array;
  private readonly dustLife: Float32Array;
  private readonly dustSize: Float32Array;
  private readonly dustAlpha: Float32Array;
  private dustCursor = 0;
  private dustAccum = 0;
  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.ShaderMaterial;
  private readonly dustPoints: THREE.Points;

  constructor(texPack: ProceduralTexturePack, isMobile = false) {
    this.texPack = texPack;
    this.isMobile = isMobile;

    this.dustPos = new Float32Array(this.maxDust * 3);
    this.dustVel = new Float32Array(this.maxDust * 3);
    this.dustAge = new Float32Array(this.maxDust);
    this.dustLife = new Float32Array(this.maxDust);
    this.dustSize = new Float32Array(this.maxDust);
    this.dustAlpha = new Float32Array(this.maxDust);
    this.dustAge.fill(999);

    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3));
    this.dustGeo.setAttribute('aSize', new THREE.BufferAttribute(this.dustSize, 1));
    this.dustGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.dustAlpha, 1));
    this.dustGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 20000);

    this.dustMat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: texPack.dustPuffMap } },
      vertexShader: DUST_VERTEX_SHADER,
      fragmentShader: DUST_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.dustPoints.renderOrder = 3;
    this.group.add(this.dustPoints);
  }

  public setMobileMode(mobile: boolean): void {
    this.isMobile = mobile;
  }

  private getOrCreatePair(id: string, isTracked: boolean): VehicleRibbonPair {
    const existing = this.ribbons.get(id);
    if (existing) return existing;

    const segCap = this.isMobile ? (isTracked ? 220 : 120) : isTracked ? 380 : 220;
    const skidCap = this.isMobile ? 90 : 140;
    const sandTex = isTracked ? this.texPack.tankTrackMap : this.texPack.sandTrackMap;

    const pair: VehicleRibbonPair = {
      sandLeft: new TrackRibbon(sandTex, segCap, TRACK_HOLD_SEC, TRACK_FADE_SEC, isTracked ? 0.85 : 0.75),
      sandRight: new TrackRibbon(sandTex, segCap, TRACK_HOLD_SEC, TRACK_FADE_SEC, isTracked ? 0.85 : 0.75),
      skidLeft: new TrackRibbon(this.texPack.asphaltSkidMap, skidCap, SKID_HOLD_SEC, SKID_FADE_SEC, 0.56),
      skidRight: new TrackRibbon(this.texPack.asphaltSkidMap, skidCap, SKID_HOLD_SEC, SKID_FADE_SEC, 0.56),
      isTracked,
      lastYaw: 0,
      hasYaw: false,
    };
    this.group.add(pair.sandLeft.mesh, pair.sandRight.mesh, pair.skidLeft.mesh, pair.skidRight.mesh);
    this.ribbons.set(id, pair);
    return pair;
  }

  public breakVehicleTrail(id: string): void {
    const pair = this.ribbons.get(id);
    if (!pair) return;
    pair.sandLeft.breakTrail();
    pair.sandRight.breakTrail();
    pair.skidLeft.breakTrail();
    pair.skidRight.breakTrail();
  }

  public clearAll(): void {
    this.ribbons.forEach((p) => {
      p.sandLeft.clear();
      p.sandRight.clear();
      p.skidLeft.clear();
      p.skidRight.clear();
    });
    this.dustAge.fill(999);
    this.dustAlpha.fill(0);
    (this.dustGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
  }

  private spawnDustPuff(wx: number, wy: number, wz: number, speedMps: number): void {
    const cap = this.isMobile ? Math.floor(this.maxDust * 0.5) : this.maxDust;
    const idx = this.dustCursor % cap;
    this.dustCursor = (this.dustCursor + 1) % cap;

    const p3 = idx * 3;
    this.dustPos[p3] = wx + (Math.random() - 0.5) * 0.48;
    this.dustPos[p3 + 1] = wy + 0.35 + Math.random() * 0.25;
    this.dustPos[p3 + 2] = wz + (Math.random() - 0.5) * 0.48;

    // Gentle upward lift + desert breeze drift
    this.dustVel[p3] = (Math.random() - 0.5) * 1.4 + 0.85;
    this.dustVel[p3 + 1] = 0.85 + Math.min(2.2, speedMps * 0.08) + Math.random() * 0.65;
    this.dustVel[p3 + 2] = (Math.random() - 0.5) * 1.4 + 0.28;

    this.dustAge[idx] = 0;
    this.dustLife[idx] = 1.6 + Math.random() * 1.3;
    this.dustSize[idx] = 1.35 + Math.min(2.8, speedMps * 0.11);
    this.dustAlpha[idx] = 0.42;
  }

  public updateVehicleTracks(p: VehicleTrackUpdateParams): void {
    const pair = this.getOrCreatePair(p.id, p.isTracked);
    const uvScale = p.isTracked ? 0.58 : 0.72;
    const minStep = p.isTracked ? 0.42 : 0.72;

    // Emit extra segments whenever a tank pivots by >= 6° (0.105 rad) so circular pivot marks draw crisply!
    let turnForceEmit = false;
    if (p.isTracked && p.yaw !== undefined) {
      if (!pair.hasYaw) {
        pair.lastYaw = p.yaw;
        pair.hasYaw = true;
      } else {
        let dyaw = Math.abs(p.yaw - pair.lastYaw);
        while (dyaw > Math.PI) dyaw = Math.abs(dyaw - Math.PI * 2);
        if (dyaw >= 0.105) {
          turnForceEmit = true;
          pair.lastYaw = p.yaw;
        }
      }
    }

    const hullRight: [number, number, number] | undefined =
      p.isTracked && p.yaw !== undefined ? [Math.cos(p.yaw), 0, -Math.sin(p.yaw)] : undefined;

    // Desert sandy tire/caterpillar tread ribbons tightly hugging surface normal (+0.025m avoids z-fighting)
    const leftSand = p.leftSurface === 'sand' || p.leftSurface === 'gravel';
    const rightSand = p.rightSurface === 'sand' || p.rightSurface === 'gravel';

    const isSingleTrack = !p.isTracked && p.trackWidth <= 0.13;
    const cx = (p.leftWorldX + p.rightWorldX) * 0.5;
    const cy = (p.leftWorldY + p.rightWorldY) * 0.5;
    const cz = (p.leftWorldZ + p.rightWorldZ) * 0.5;

    if (leftSand) {
      pair.sandLeft.addSample(
        isSingleTrack ? cx : p.leftWorldX, (isSingleTrack ? cy : p.leftWorldY) + 0.025, isSingleTrack ? cz : p.leftWorldZ,
        p.leftNormalX, p.leftNormalY, p.leftNormalZ,
        p.trackWidth, p.nowSec, uvScale, minStep, 5.5, hullRight, turnForceEmit,
      );
    } else {
      pair.sandLeft.breakTrail();
    }

    if (rightSand && !isSingleTrack) {
      pair.sandRight.addSample(
        p.rightWorldX, p.rightWorldY + 0.025, p.rightWorldZ,
        p.rightNormalX, p.rightNormalY, p.rightNormalZ,
        p.trackWidth, p.nowSec, uvScale, minStep, 5.5, hullRight, turnForceEmit,
      );
    } else {
      pair.sandRight.breakTrail();
    }

    // Dark rubber/steel asphalt scrape marks on hard braking, handbrake, high lateral slip, or tank pivots
    const isSkidding =
      (p.braking && p.speedMps > 5.0) ||
      (p.handbrake && p.speedMps > 2.2) ||
      p.slipIntensity > 0.35 ||
      (p.isTracked && Math.abs(p.angularVel ?? 0) > 0.25);
    if (!leftSand && isSkidding && (p.leftSurface === 'asphalt' || p.leftSurface === 'concrete')) {
      pair.skidLeft.addSample(
        isSingleTrack ? cx : p.leftWorldX, (isSingleTrack ? cy : p.leftWorldY) + 0.02, isSingleTrack ? cz : p.leftWorldZ,
        0, 1, 0,
        p.trackWidth * (p.isTracked ? 0.94 : 0.85), p.nowSec, 0.45, p.isTracked ? 0.42 : 0.65, 5.5, hullRight, turnForceEmit,
      );
    } else {
      pair.skidLeft.breakTrail();
    }
    if (!rightSand && !isSingleTrack && isSkidding && (p.rightSurface === 'asphalt' || p.rightSurface === 'concrete')) {
      pair.skidRight.addSample(
        p.rightWorldX, p.rightWorldY + 0.02, p.rightWorldZ,
        0, 1, 0,
        p.trackWidth * (p.isTracked ? 0.94 : 0.85), p.nowSec, 0.45, p.isTracked ? 0.42 : 0.65, 5.5, hullRight, turnForceEmit,
      );
    } else {
      pair.skidRight.breakTrail();
    }

    // Dynamic sandy-ochre dust clouds from tracks proportional to linear speed AND pivot turn angular speed
    const effectiveSpeed = p.speedMps + (p.isTracked ? Math.abs(p.angularVel ?? 0) * 3.4 : 0);
    if ((leftSand || rightSand) && effectiveSpeed > 1.3) {
      const rateScale = this.isMobile ? 0.55 : 1.0;
      const puffsPerSec = Math.min(28, (3.8 + effectiveSpeed * 0.72 + p.throttle * 5.5)) * rateScale;
      this.dustAccum += puffsPerSec * p.dt;
      while (this.dustAccum >= 1) {
        this.dustAccum -= 1;
        if (leftSand) this.spawnDustPuff(p.leftWorldX, p.leftWorldY, p.leftWorldZ, effectiveSpeed);
        if (rightSand) this.spawnDustPuff(p.rightWorldX, p.rightWorldY, p.rightWorldZ, effectiveSpeed);
      }
    }
  }

  public update(nowSec: number, dt: number): void {
    this.ribbons.forEach((p) => {
      p.sandLeft.mat.uniforms.uCurrentTime.value = nowSec;
      p.sandRight.mat.uniforms.uCurrentTime.value = nowSec;
      p.skidLeft.mat.uniforms.uCurrentTime.value = nowSec;
      p.skidRight.mat.uniforms.uCurrentTime.value = nowSec;
    });

    // Advance active dust particles
    let dirty = false;
    for (let i = 0; i < this.maxDust; i++) {
      if (this.dustAge[i] >= this.dustLife[i]) {
        if (this.dustAlpha[i] > 0) {
          this.dustAlpha[i] = 0;
          dirty = true;
        }
        continue;
      }
      dirty = true;
      this.dustAge[i] += dt;
      const t = this.dustAge[i] / Math.max(0.1, this.dustLife[i]);
      const p3 = i * 3;
      this.dustPos[p3] += this.dustVel[p3] * dt;
      this.dustPos[p3 + 1] += this.dustVel[p3 + 1] * dt;
      this.dustPos[p3 + 2] += this.dustVel[p3 + 2] * dt;
      // Gentle slowdown + expansion + smooth fade
      this.dustVel[p3] *= Math.exp(-1.1 * dt);
      this.dustVel[p3 + 1] *= Math.exp(-1.2 * dt);
      this.dustVel[p3 + 2] *= Math.exp(-1.1 * dt);
      this.dustSize[i] += dt * 1.95;
      this.dustAlpha[i] = Math.sin(clamp01(t) * Math.PI) * 0.44 * (1 - t * 0.45);
    }
    if (dirty) {
      (this.dustGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.dustGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
      (this.dustGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  public dispose(): void {
    this.ribbons.forEach((p) => {
      p.sandLeft.dispose();
      p.sandRight.dispose();
      p.skidLeft.dispose();
      p.skidRight.dispose();
    });
    this.ribbons.clear();
    this.dustGeo.dispose();
    this.dustMat.dispose();
  }
}
