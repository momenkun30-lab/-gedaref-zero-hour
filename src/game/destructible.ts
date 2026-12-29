import * as THREE from 'three';
import { calculateWallSubCellDamage, WALL_CELL_HP } from './worldLayout';
import { ProceduralTexturePack } from './textures';

export interface WallSubCell {
  mesh: THREE.Mesh;
  hp: number;
  stage: 'intact' | 'cracked' | 'chipped' | 'breached';
  bay: DestructibleWallBay;
  worldPos: THREE.Vector3;
}

export interface DestructibleWallBay {
  group: THREE.Group;
  cells: WallSubCell[];
  rebarMesh: THREE.Mesh;
  collider: THREE.Box3;
  intactCount: number;
  center: THREE.Vector3;
  width: number;
  height: number;
}

export interface DestructibleProp {
  id: string;
  mesh: THREE.Mesh;
  contactShadow?: THREE.Mesh;
  kind: 'glass' | 'crate' | 'barrel' | 'ammoCrate';
  hp: number;
  broken: boolean;
  worldPos: THREE.Vector3;
  radius: number;
}

interface DebrisBody {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  active: boolean;
}

interface Particle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
  active: boolean;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  flash: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
  active: boolean;
}

const MAX_BULLET_HOLES = 180;
const MAX_DEBRIS = 160;
const MAX_PARTICLES = 140;
const MAX_SCORCH = 50;
const MAX_RINGS = 10;

export class DestructionSystem {
  public readonly wallBays: DestructibleWallBay[] = [];
  public readonly shootables: THREE.Object3D[] = [];
  public readonly props: DestructibleProp[] = [];
  public readonly cellByMesh = new Map<THREE.Object3D, WallSubCell>();
  public readonly propByMesh = new Map<THREE.Object3D, DestructibleProp>();

  private bulletHoles: THREE.Mesh[] = [];
  private bulletHoleIdx = 0;
  private scorches: THREE.Mesh[] = [];
  private scorchIdx = 0;
  private debris: DebrisBody[] = [];
  private debrisIdx = 0;
  private particles: Particle[] = [];
  private particleIdx = 0;
  private particleGeo: THREE.BufferGeometry;
  private particlePoints: THREE.Points;
  private particlePositions: Float32Array;
  private particleColors: Float32Array;
  private rings: ShockwaveRing[] = [];
  private ringIdx = 0;

  private matIntact: THREE.MeshStandardMaterial;
  private matCracked: THREE.MeshStandardMaterial;
  private matChipped: THREE.MeshStandardMaterial;
  private matRebar: THREE.MeshStandardMaterial;
  private matDebrisConc: THREE.MeshStandardMaterial;
  private matDebrisWood: THREE.MeshStandardMaterial;

  private worldGroup: THREE.Group;
  private texPack: ProceduralTexturePack;
  private tmpVec = new THREE.Vector3();

  constructor(worldGroup: THREE.Group, texPack: ProceduralTexturePack) {
    this.worldGroup = worldGroup;
    this.texPack = texPack;

    this.matIntact = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texPack.concreteMap,
      bumpMap: texPack.concreteBump,
      bumpScale: 0.05,
      roughnessMap: texPack.concreteRoughness,
      roughness: 0.88,
    });
    this.matCracked = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texPack.concreteCrackedMap,
      bumpMap: texPack.concreteBump,
      bumpScale: 0.08,
      roughness: 0.92,
    });
    this.matChipped = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texPack.concreteChippedMap,
      bumpMap: texPack.concreteBump,
      bumpScale: 0.12,
      roughness: 0.96,
    });
    this.matRebar = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texPack.rebarMap,
      transparent: true,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.65,
    });
    this.matDebrisConc = new THREE.MeshStandardMaterial({
      color: 0x9c9282,
      roughness: 0.94,
    });
    this.matDebrisWood = new THREE.MeshStandardMaterial({
      color: 0x8b6238,
      roughness: 0.9,
    });

    // Pool: bullet holes
    const bhGeo = new THREE.PlaneGeometry(0.28, 0.28);
    const bhMat = new THREE.MeshBasicMaterial({
      map: texPack.bulletHoleMap,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    for (let i = 0; i < MAX_BULLET_HOLES; i++) {
      const m = new THREE.Mesh(bhGeo, bhMat);
      m.visible = false;
      this.worldGroup.add(m);
      this.bulletHoles.push(m);
    }

    // Pool: scorch craters
    const scGeo = new THREE.PlaneGeometry(4.8, 4.8);
    const scMat = new THREE.MeshBasicMaterial({
      map: texPack.scorchCraterMap,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    for (let i = 0; i < MAX_SCORCH; i++) {
      const m = new THREE.Mesh(scGeo, scMat);
      m.visible = false;
      this.worldGroup.add(m);
      this.scorches.push(m);
    }

    // Pool: rigid-body rubble debris chunks
    const debGeo = new THREE.BoxGeometry(0.45, 0.32, 0.36);
    for (let i = 0; i < MAX_DEBRIS; i++) {
      const m = new THREE.Mesh(debGeo, this.matDebrisConc);
      m.visible = false;
      this.worldGroup.add(m);
      this.debris.push({
        mesh: m,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        active: false,
      });
    }

    // Pool: HDR shockwave rings & blooming fireball flashes
    const ringGeo = new THREE.RingGeometry(0.7, 1.0, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const flashGeo = new THREE.SphereGeometry(0.85, 12, 10);
    for (let i = 0; i < MAX_RINGS; i++) {
      const rMat = new THREE.MeshStandardMaterial({
        color: 0x1a0c02,
        emissive: 0xffb347,
        emissiveIntensity: 2.85,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const rm = new THREE.Mesh(ringGeo, rMat);
      rm.visible = false;
      this.worldGroup.add(rm);
      const fMat = new THREE.MeshStandardMaterial({
        color: 0x220a00,
        emissive: 0xff8c24,
        emissiveIntensity: 3.0,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const fm = new THREE.Mesh(flashGeo, fMat);
      fm.visible = false;
      this.worldGroup.add(fm);
      this.rings.push({ mesh: rm, flash: fm, life: 0, maxLife: 0.48, maxScale: 8, active: false });
    }

    // Pool: dust/smoke/fire/spark particles (THREE.Points)
    this.particlePositions = new Float32Array(MAX_PARTICLES * 3);
    this.particleColors = new Float32Array(MAX_PARTICLES * 3);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particlePositions[i * 3 + 1] = -9999;
      this.particles.push({
        pos: new THREE.Vector3(0, -9999, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        size: 1,
        color: new THREE.Color(1, 0.8, 0.5),
        active: false,
      });
    }
    this.particleGeo = new THREE.BufferGeometry();
    this.particleGeo.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    this.particleGeo.setAttribute('color', new THREE.BufferAttribute(this.particleColors, 3));
    const pMat = new THREE.PointsMaterial({
      size: 1.8,
      map: texPack.softParticleMap,
      vertexColors: true,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.particlePoints = new THREE.Points(this.particleGeo, pMat);
    this.particlePoints.frustumCulled = false;
    this.worldGroup.add(this.particlePoints);
  }

  /** Creates a modular 4x3 pre-fractured concrete wall bay backed by exposed rusty rebar */
  addDestructibleWallBay(
    parent: THREE.Object3D,
    centerX: number,
    baseY: number,
    centerZ: number,
    width = 6.0,
    height = 3.8,
    thickness = 0.42,
    rotY = 0,
    worldOffsetX = 0,
    worldOffsetZ = 0,
  ): DestructibleWallBay {
    const group = new THREE.Group();
    group.position.set(centerX, baseY, centerZ);
    group.rotation.y = rotY;
    parent.add(group);

    // Backing rusty steel rebar lattice revealed ONLY when cells are chipped/breached
    const rebarMesh = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.18, height - 0.18), this.matRebar);
    rebarMesh.position.set(0, height / 2, 0);
    rebarMesh.visible = false;
    group.add(rebarMesh);

    // Soft darkened ground contact shadow directly beneath every wall bay
    const wallShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 1.4, Math.max(1.8, thickness + 1.9)),
      new THREE.MeshBasicMaterial({
        map: this.texPack.contactShadowMap,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    wallShadow.rotation.x = -Math.PI / 2;
    wallShadow.position.set(0, 0.04, 0);
    group.add(wallShadow);

    const cols = 4;
    const rows = 3;
    const cellW = width / cols;
    const cellH = height / rows;
    const cellGeo = new THREE.BoxGeometry(cellW, cellH, thickness);

    const bay: DestructibleWallBay = {
      group,
      cells: [],
      rebarMesh,
      collider: new THREE.Box3(),
      intactCount: cols * rows,
      center: new THREE.Vector3(worldOffsetX + centerX, baseY + height / 2, worldOffsetZ + centerZ),
      width,
      height,
    };

    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lx = -width / 2 + (c + 0.5) * cellW;
        const ly = (r + 0.5) * cellH;
        const mesh = new THREE.Mesh(cellGeo, this.matIntact);
        mesh.position.set(lx, ly, 0);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);

        const wx = worldOffsetX + centerX + lx * cos;
        const wz = worldOffsetZ + centerZ - lx * sin;
        const cell: WallSubCell = {
          mesh,
          hp: WALL_CELL_HP,
          stage: 'intact',
          bay,
          worldPos: new THREE.Vector3(wx, baseY + ly, wz),
        };
        bay.cells.push(cell);
        this.cellByMesh.set(mesh, cell);
        this.shootables.push(mesh);
      }
    }

    this.wallBays.push(bay);
    return bay;
  }

  addProp(
    parent: THREE.Object3D,
    kind: DestructibleProp['kind'],
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    worldOffsetX = 0,
    worldOffsetZ = 0,
    idPrefix = 'prop',
  ): DestructibleProp {
    let geo: THREE.BufferGeometry;
    let mat: THREE.Material;
    let hp = 40;
    if (kind === 'glass') {
      geo = new THREE.BoxGeometry(w, h, d);
      mat = new THREE.MeshPhysicalMaterial({
        color: 0x7cb8cc,
        roughness: 0.08,
        metalness: 0.15,
        transparent: true,
        opacity: 0.42,
        clearcoat: 1.0,
      });
      hp = 12;
    } else if (kind === 'barrel') {
      geo = new THREE.CylinderGeometry(w * 0.5, w * 0.5, h, 14);
      mat = new THREE.MeshStandardMaterial({
        color: 0xc93028,
        map: this.texPack.rustSteelMap,
        bumpMap: this.texPack.rustSteelBump,
        bumpScale: 0.03,
        roughnessMap: this.texPack.rustSteelRoughness,
        roughness: 0.64,
        metalnessMap: this.texPack.rustSteelMetalness,
        metalness: 0.85,
        emissive: 0x3b0909,
        emissiveIntensity: 0.2,
      });
      hp = 24;
    } else if (kind === 'ammoCrate') {
      geo = new THREE.BoxGeometry(w, h, d);
      mat = new THREE.MeshStandardMaterial({
        color: 0x829963,
        map: this.texPack.woodCrateMap,
        bumpMap: this.texPack.armorBump,
        bumpScale: 0.02,
        roughness: 0.78,
        metalness: 0.12,
      });
      hp = 120;
    } else {
      geo = new THREE.BoxGeometry(w, h, d);
      mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.texPack.woodCrateMap,
        roughness: 0.86,
      });
      hp = 48;
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = kind !== 'glass';
    mesh.receiveShadow = kind !== 'glass';
    parent.add(mesh);

    let contactShadow: THREE.Mesh | undefined;
    if (kind !== 'glass') {
      contactShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 1.95, d * 1.95),
        new THREE.MeshBasicMaterial({
          map: this.texPack.contactShadowMap,
          transparent: true,
          opacity: 0.64,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      );
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.set(x, Math.max(0.04, y - h / 2 + 0.03), z);
      parent.add(contactShadow);
    }

    const prop: DestructibleProp = {
      id: `${idPrefix}-${this.props.length}`,
      mesh,
      contactShadow,
      kind,
      hp,
      broken: false,
      worldPos: new THREE.Vector3(worldOffsetX + x, y, worldOffsetZ + z),
      radius: Math.max(w, d) * 0.65,
    };
    this.props.push(prop);
    this.propByMesh.set(mesh, prop);
    this.shootables.push(mesh);
    return prop;
  }

  stampBulletHole(worldPos: THREE.Vector3, worldNormal: THREE.Vector3, originX: number, originZ: number): void {
    const hole = this.bulletHoles[this.bulletHoleIdx];
    this.bulletHoleIdx = (this.bulletHoleIdx + 1) % MAX_BULLET_HOLES;
    hole.visible = true;
    hole.position.set(
      worldPos.x - originX + worldNormal.x * 0.035,
      worldPos.y + worldNormal.y * 0.035,
      worldPos.z - originZ + worldNormal.z * 0.035,
    );
    this.tmpVec.copy(hole.position).add(worldNormal);
    hole.lookAt(this.tmpVec);
    hole.rotation.z = Math.random() * Math.PI * 2;
  }

  stampScorch(localX: number, localY: number, localZ: number, scale = 1.0): void {
    const s = this.scorches[this.scorchIdx];
    this.scorchIdx = (this.scorchIdx + 1) % MAX_SCORCH;
    s.visible = true;
    s.position.set(localX, localY + 0.05, localZ);
    s.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI * 2);
    s.scale.setScalar(scale);
  }

  spawnDebrisBurst(localPos: THREE.Vector3, count: number, impulse = 10, wood = false): void {
    for (let i = 0; i < count; i++) {
      const body = this.debris[this.debrisIdx];
      this.debrisIdx = (this.debrisIdx + 1) % MAX_DEBRIS;
      body.active = true;
      body.life = 9.0 + Math.random() * 5.0;
      body.mesh.visible = true;
      body.mesh.material = wood ? this.matDebrisWood : this.matDebrisConc;
      const sc = 0.45 + Math.random() * 1.15;
      body.mesh.scale.set(sc, sc * 0.75, sc * 0.9);
      body.mesh.position.set(
        localPos.x + (Math.random() - 0.5) * 2.2,
        Math.max(0.25, localPos.y + (Math.random() - 0.3) * 1.6),
        localPos.z + (Math.random() - 0.5) * 2.2,
      );
      body.vel.set(
        (Math.random() - 0.5) * impulse * 1.8,
        3.5 + Math.random() * impulse * 1.1,
        (Math.random() - 0.5) * impulse * 1.8,
      );
      body.rotVel.set(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
      );
    }
  }

  spawnParticles(localPos: THREE.Vector3, count: number, colorHex: number, speed = 7, life = 0.9): void {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleIdx];
      this.particleIdx = (this.particleIdx + 1) % MAX_PARTICLES;
      p.active = true;
      p.life = life * (0.6 + Math.random() * 0.8);
      p.maxLife = p.life;
      p.color.copy(col);
      p.pos.set(
        localPos.x + (Math.random() - 0.5) * 0.8,
        localPos.y + (Math.random() - 0.5) * 0.8,
        localPos.z + (Math.random() - 0.5) * 0.8,
      );
      p.vel.set(
        (Math.random() - 0.5) * speed * 1.6,
        1.5 + Math.random() * speed,
        (Math.random() - 0.5) * speed * 1.6,
      );
    }
  }

  spawnShockwave(localPos: THREE.Vector3, maxScale = 9.0): void {
    const r = this.rings[this.ringIdx];
    this.ringIdx = (this.ringIdx + 1) % MAX_RINGS;
    r.active = true;
    r.life = r.maxLife;
    r.maxScale = maxScale;
    r.mesh.visible = true;
    r.mesh.position.set(localPos.x, Math.max(0.25, localPos.y), localPos.z);
    r.mesh.scale.setScalar(0.5);
    r.flash.visible = true;
    r.flash.position.set(localPos.x, Math.max(0.8, localPos.y + 0.5), localPos.z);
    r.flash.scale.setScalar(0.6);
  }

  applyCellDamage(
    cell: WallSubCell,
    damage: number,
    localHitPos: THREE.Vector3,
    isRifleOrHeavier: boolean,
  ): boolean {
    if (cell.stage === 'breached') return false;
    const res = calculateWallSubCellDamage(cell.hp, damage);
    cell.hp = res.hp;
    cell.stage = res.stage;

    if (res.stage === 'breached') {
      cell.mesh.visible = false;
      cell.bay.rebarMesh.visible = true;
      cell.bay.intactCount = Math.max(0, cell.bay.intactCount - 1);
      this.spawnDebrisBurst(localHitPos, isRifleOrHeavier ? 6 : 2, 6.5, false);
      this.spawnParticles(localHitPos, 10, 0xc8b89d, 5, 1.1);
      return true;
    } else if (res.stage === 'chipped') {
      cell.mesh.material = this.matChipped;
      cell.bay.rebarMesh.visible = true;
      this.spawnParticles(localHitPos, 6, 0xc9bba4, 4, 0.7);
    } else if (res.stage === 'cracked') {
      cell.mesh.material = this.matCracked;
      this.spawnParticles(localHitPos, 4, 0xd8cbb6, 3, 0.5);
    }
    return false;
  }

  /**
   * Triggers a Tier 3 (RPG = 280 / 3.4m) or Tier 4 (Artillery/Barrel = 700 / 9m) blast
   * destroying wall bays, shattering nearby props, spawning rubble + smoke + shockwaves,
   * and chaining into nearby volatile barrels!
   */
  triggerExplosion(
    worldCenter: THREE.Vector3,
    damage: number,
    blastRadius: number,
    originX: number,
    originZ: number,
    onChainExplosion?: (pos: THREE.Vector3) => void,
  ): void {
    const localCenter = new THREE.Vector3(
      worldCenter.x - originX,
      Math.max(0.2, worldCenter.y),
      worldCenter.z - originZ,
    );
    const heavy = blastRadius >= 6.0;
    this.stampScorch(localCenter.x, Math.min(0.05, localCenter.y), localCenter.z, heavy ? 2.4 : 1.15);
    this.spawnShockwave(localCenter, heavy ? 15.0 : 8.5);
    this.spawnDebrisBurst(localCenter, heavy ? 32 : 20, heavy ? 15 : 10, false);
    this.spawnParticles(localCenter, heavy ? 36 : 22, 0xff8a2b, heavy ? 12 : 8.5, 0.75);
    this.spawnParticles(localCenter, heavy ? 34 : 18, 0x8f8273, heavy ? 7.5 : 5.2, 1.85);

    const r2 = blastRadius * blastRadius;
    for (const bay of this.wallBays) {
      const bayD2 = bay.center.distanceToSquared(worldCenter);
      if (bayD2 > (blastRadius + 5.5) * (blastRadius + 5.5)) continue;
      for (const cell of bay.cells) {
        if (cell.stage === 'breached') continue;
        const dist2 = cell.worldPos.distanceToSquared(worldCenter);
        if (dist2 <= r2) {
          this.applyCellDamage(cell, damage, localCenter, true);
        } else if (dist2 <= r2 * 1.45) {
          this.applyCellDamage(cell, damage * 0.4, localCenter, true);
        }
      }
    }

    for (const prop of this.props) {
      if (prop.broken || prop.kind === 'ammoCrate') continue;
      if (prop.worldPos.distanceToSquared(worldCenter) <= r2) {
        prop.broken = true;
        prop.mesh.visible = false;
        if (prop.contactShadow) prop.contactShadow.visible = false;
        const pLocal = new THREE.Vector3(prop.worldPos.x - originX, prop.worldPos.y, prop.worldPos.z - originZ);
        if (prop.kind === 'barrel') {
          if (onChainExplosion) onChainExplosion(prop.worldPos);
        } else if (prop.kind === 'crate') {
          this.spawnDebrisBurst(pLocal, 6, 8, true);
        } else {
          this.spawnParticles(pLocal, 8, 0xbbe8ff, 5, 0.6);
        }
      }
    }
  }

  /** Shift pooled world-space decals/debris/particles when floating origin re-centers */
  shiftOrigin(deltaX: number, deltaZ: number): void {
    for (const h of this.bulletHoles) {
      if (h.visible) {
        h.position.x -= deltaX;
        h.position.z -= deltaZ;
      }
    }
    for (const s of this.scorches) {
      if (s.visible) {
        s.position.x -= deltaX;
        s.position.z -= deltaZ;
      }
    }
    for (const d of this.debris) {
      if (d.active) {
        d.mesh.position.x -= deltaX;
        d.mesh.position.z -= deltaZ;
      }
    }
    for (const r of this.rings) {
      if (r.active) {
        r.mesh.position.x -= deltaX;
        r.mesh.position.z -= deltaZ;
        r.flash.position.x -= deltaX;
        r.flash.position.z -= deltaZ;
      }
    }
    for (const p of this.particles) {
      if (p.active) {
        p.pos.x -= deltaX;
        p.pos.z -= deltaZ;
      }
    }
  }

  update(dt: number): void {
    // Update rigid-body debris with gravity (-9.81), bounce restitution, spin damping
    for (const d of this.debris) {
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        d.mesh.visible = false;
        continue;
      }
      d.vel.y -= 9.81 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.rotVel.x * dt;
      d.mesh.rotation.y += d.rotVel.y * dt;
      d.mesh.rotation.z += d.rotVel.z * dt;
      if (d.mesh.position.y < 0.16) {
        d.mesh.position.y = 0.16;
        d.vel.y *= -0.34;
        d.vel.x *= 0.72;
        d.vel.z *= 0.72;
        d.rotVel.multiplyScalar(0.68);
      }
    }

    // Update HDR shockwave rings & fireball flashes
    for (const r of this.rings) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        r.flash.visible = false;
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(0.5 + t * r.maxScale);
      (r.mesh.material as THREE.MeshStandardMaterial).opacity = (1 - t) * 0.72;
      r.flash.scale.setScalar(0.65 + t * r.maxScale * 0.42);
      const flashFade = Math.max(0, 1 - t * 2.1);
      (r.flash.material as THREE.MeshStandardMaterial).opacity = flashFade * 0.92;
    }

    // Update particles
    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.particlePositions[i * 3 + 1] = -9999;
        continue;
      }
      p.vel.y += 1.4 * dt; // warm smoke buoyancy
      p.vel.x += 1.2 * dt; // desert breeze drift
      p.pos.addScaledVector(p.vel, dt);
      const alpha = p.life / p.maxLife;
      this.particlePositions[i * 3] = p.pos.x;
      this.particlePositions[i * 3 + 1] = p.pos.y;
      this.particlePositions[i * 3 + 2] = p.pos.z;
      this.particleColors[i * 3] = p.color.r * alpha;
      this.particleColors[i * 3 + 1] = p.color.g * alpha;
      this.particleColors[i * 3 + 2] = p.color.b * alpha;
    }
    if (dirty) {
      this.particleGeo.attributes.position.needsUpdate = true;
      this.particleGeo.attributes.color.needsUpdate = true;
    }
  }

  dispose(): void {
    this.particleGeo.dispose();
  }
}
