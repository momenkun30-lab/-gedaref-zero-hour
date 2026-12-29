import * as THREE from 'three';
import { sampleDriveSurfaceHeight } from './worldLayout';
import { ProceduralTexturePack } from './textures';
import { SoldierRig } from './soldierModel';

/**
 * Combat VFX, Ejected Brass Casings, Dropped Mags, RPG Backblast,
 * Articulated Directional Death Physics ("حركة الموت"), Tank Turret Toss,
 * Car/Armored Wreck Smoke, and Burning Fighter Jet Crash Trench!
 */

interface BrassCasing {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  bounced: boolean;
  active: boolean;
}

interface TracerBeam {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  active: boolean;
}

interface BackblastCone {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  active: boolean;
}

interface DeathCorpse {
  rig: SoldierRig;
  elapsed: number;
  fallDirX: number;
  fallDirZ: number;
  explosive: boolean;
  vel: THREE.Vector3;
  groundY: number;
  pitchTarget: number;
  rollTarget: number;
  droppedWeapon?: THREE.Mesh;
  weaponVel?: THREE.Vector3;
  settled: boolean;
}

interface TossedTurret {
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  worldX: number;
  worldY: number;
  worldZ: number;
  smokeAccum: number;
  settled: boolean;
}

interface BurningSmokeSource {
  worldX: number;
  worldY: number;
  worldZ: number;
  heavy: boolean;
  flame: boolean;
  timer: number;
  accum: number;
}

export class CombatVfxSystem {
  private worldGroup: THREE.Group;
  private texPack: ProceduralTexturePack;
  private onShellPing?: () => void;
  private onSpawnSmoke?: (wx: number, wy: number, wz: number, colorHex: number, count: number, speed: number, life: number) => void;

  private casings: BrassCasing[] = [];
  private casingIdx = 0;
  private tracers: TracerBeam[] = [];
  private tracerIdx = 0;
  private blasts: BackblastCone[] = [];
  private blastIdx = 0;
  private corpses: DeathCorpse[] = [];
  private tossedTurrets: TossedTurret[] = [];
  private smokeSources: BurningSmokeSource[] = [];
  private skidMarks: THREE.Mesh[] = [];
  private skidIdx = 0;

  private brassMat: THREE.MeshStandardMaterial;
  private magMat: THREE.MeshStandardMaterial;
  private scorchMat: THREE.MeshBasicMaterial;
  private tmpVec = new THREE.Vector3();

  constructor(
    worldGroup: THREE.Group,
    texPack: ProceduralTexturePack,
    opts?: {
      onShellPing?: () => void;
      onSpawnSmoke?: (wx: number, wy: number, wz: number, colorHex: number, count: number, speed: number, life: number) => void;
    },
  ) {
    this.worldGroup = worldGroup;
    this.texPack = texPack;
    this.onShellPing = opts?.onShellPing;
    this.onSpawnSmoke = opts?.onSpawnSmoke;

    this.brassMat = new THREE.MeshStandardMaterial({ color: 0xd9b355, roughness: 0.25, metalness: 0.92 });
    this.magMat = new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.6, metalness: 0.65 });
    this.scorchMat = new THREE.MeshBasicMaterial({
      map: texPack.scorchCraterMap,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });

    const casingGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.068, 6);
    for (let i = 0; i < 42; i++) {
      const m = new THREE.Mesh(casingGeo, this.brassMat);
      m.visible = false;
      this.worldGroup.add(m);
      this.casings.push({ mesh: m, vel: new THREE.Vector3(), rotVel: new THREE.Vector3(), life: 0, bounced: false, active: false });
    }

    const tracerGeo = new THREE.BoxGeometry(0.045, 0.045, 1.0);
    for (let i = 0; i < 28; i++) {
      const tm = new THREE.Mesh(
        tracerGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffd56a,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      tm.visible = false;
      this.worldGroup.add(tm);
      this.tracers.push({ mesh: tm, life: 0, maxLife: 0.09, active: false });
    }

    const blastGeo = new THREE.ConeGeometry(1.15, 5.4, 14, 1, true);
    blastGeo.rotateX(Math.PI / 2);
    blastGeo.translate(0, 0, 2.7);
    for (let i = 0; i < 6; i++) {
      const bm = new THREE.Mesh(
        blastGeo,
        new THREE.MeshStandardMaterial({
          color: 0xff9b38,
          emissive: 0xff7014,
          emissiveIntensity: 3.1,
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      bm.visible = false;
      this.worldGroup.add(bm);
      this.blasts.push({ mesh: bm, life: 0, maxLife: 0.34, active: false });
    }

    const skidGeo = new THREE.PlaneGeometry(5.6, 16.0);
    skidGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const sm = new THREE.Mesh(skidGeo, this.scorchMat);
      sm.visible = false;
      this.worldGroup.add(sm);
      this.skidMarks.push(sm);
    }
  }

  /** Eject a spinning brass 5.56mm/9mm shell casing (or physical empty magazine!) */
  spawnShellCasing(worldPos: THREE.Vector3, rightDir: THREE.Vector3, upDir: THREE.Vector3, isMag = false): void {
    const c = this.casings[this.casingIdx];
    this.casingIdx = (this.casingIdx + 1) % this.casings.length;
    c.active = true;
    c.bounced = false;
    c.life = isMag ? 10.0 : 3.2;
    c.mesh.visible = true;
    c.mesh.material = isMag ? this.magMat : this.brassMat;
    c.mesh.scale.set(isMag ? 3.5 : 1.0, isMag ? 3.1 : 1.0, isMag ? 5.2 : 1.0);
    c.mesh.position.copy(worldPos);
    c.vel
      .copy(rightDir)
      .multiplyScalar(isMag ? 0.65 : 2.8 + Math.random() * 1.4)
      .addScaledVector(upDir, isMag ? 0.5 : 2.4 + Math.random() * 1.2);
    c.rotVel.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18);
  }

  /** Glowing ballistic tracer streak from muzzle to impact */
  spawnTracer(startW: THREE.Vector3, endW: THREE.Vector3, colorHex = 0xffd56a): void {
    const t = this.tracers[this.tracerIdx];
    this.tracerIdx = (this.tracerIdx + 1) % this.tracers.length;
    const len = startW.distanceTo(endW);
    if (len < 0.5) return;
    t.active = true;
    t.life = t.maxLife;
    t.mesh.visible = true;
    (t.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    (t.mesh.material as THREE.MeshBasicMaterial).opacity = 0.92;
    t.mesh.position.copy(startW).lerp(endW, 0.5);
    t.mesh.scale.set(1, 1, Math.min(len, 65));
    t.mesh.lookAt(endW);
  }

  /** Iconic RPG-7 rear venturi backblast cone + swirling dust plume behind shooter! */
  spawnRpgBackblast(worldOrigin: THREE.Vector3, forwardDir: THREE.Vector3): void {
    const b = this.blasts[this.blastIdx];
    this.blastIdx = (this.blastIdx + 1) % this.blasts.length;
    b.active = true;
    b.life = b.maxLife;
    b.mesh.visible = true;
    b.mesh.position.copy(worldOrigin).addScaledVector(forwardDir, -0.7);
    this.tmpVec.copy(b.mesh.position).addScaledVector(forwardDir, -5.0);
    b.mesh.lookAt(this.tmpVec);
    b.mesh.scale.set(0.6, 0.6, 0.6);

    const dustPos = worldOrigin.clone().addScaledVector(forwardDir, -2.8);
    this.onSpawnSmoke?.(dustPos.x, dustPos.y - 0.3, dustPos.z, 0xd4be9b, 14, 7.5, 1.35);
    this.onSpawnSmoke?.(dustPos.x, dustPos.y, dustPos.z, 0xff9a38, 8, 6.2, 0.48);
  }

  /** Articulated directional death collapse grounded flush on terrain normal (zero floating corpses!) */
  spawnDeathAnimation(
    rig: SoldierRig,
    worldX: number,
    worldZ: number,
    hitDirX: number,
    hitDirZ: number,
    explosive = false,
  ): void {
    const len = Math.hypot(hitDirX, hitDirZ) || 1;
    const dx = hitDirX / len;
    const dz = hitDirZ / len;
    const surf = sampleDriveSurfaceHeight(worldX, worldZ);

    // Reparent rig into worldGroup if currently in scene
    if (rig.root.parent !== this.worldGroup) {
      this.worldGroup.add(rig.root);
    }
    rig.root.position.set(worldX, surf.y, worldZ);

    // Drop independent rifle mesh that tumbles & bounces on ground
    const dropped = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.08, 0.78),
      new THREE.MeshStandardMaterial({ color: 0x26292c, roughness: 0.5, metalness: 0.7 }),
    );
    dropped.position.set(worldX + dx * 0.25, surf.y + 1.25, worldZ + dz * 0.25);
    this.worldGroup.add(dropped);
    for (const k of ['pistol', 'rifle', 'rpg'] as const) {
      rig.heldWeapons[k].visible = false;
    }

    // Determine fall backward vs forward/sideways relative to soldier yaw
    const fallBackward = Math.random() > 0.25 || explosive;
    this.corpses.push({
      rig,
      elapsed: 0,
      fallDirX: dx,
      fallDirZ: dz,
      explosive,
      vel: new THREE.Vector3(dx * (explosive ? 9.5 : 1.8), explosive ? 5.6 : 0.4, dz * (explosive ? 9.5 : 1.8)),
      groundY: surf.y,
      pitchTarget: fallBackward ? -Math.PI * 0.48 : Math.PI * 0.48,
      rollTarget: (Math.random() - 0.5) * 0.55,
      droppedWeapon: dropped,
      weaponVel: new THREE.Vector3(dx * 2.2 + (Math.random() - 0.5) * 2.0, 2.8, dz * 2.2 + (Math.random() - 0.5) * 2.0),
      settled: false,
    });
  }

  /** Iconic Tank Ammunition Cook-Off & Physical Spinning Turret Toss (Section 7!) */
  spawnTankTurretToss(turret: THREE.Object3D, worldX: number, worldY: number, worldZ: number): void {
    // Detach turret visually and launch spinning 9–13m upward!
    const clone = turret.clone(true);
    clone.position.set(worldX, worldY + 1.8, worldZ);
    turret.visible = false;
    this.worldGroup.add(clone);
    this.tossedTurrets.push({
      mesh: clone,
      vel: new THREE.Vector3((Math.random() - 0.5) * 5.2, 13.8 + Math.random() * 4.0, (Math.random() - 0.5) * 5.2),
      rotVel: new THREE.Vector3((Math.random() - 0.5) * 4.5, (Math.random() - 0.5) * 5.5, (Math.random() - 0.5) * 4.5),
      worldX,
      worldY: worldY + 1.8,
      worldZ,
      smokeAccum: 0,
      settled: false,
    });
    // Vertical roaring plasma cook-off jet + persistent thick oily black smoke
    this.onSpawnSmoke?.(worldX, worldY + 2.2, worldZ, 0xffd27a, 24, 14, 0.72);
    this.addBurningSmoke(worldX, worldY + 1.5, worldZ, true, true, 45);
  }

  addBurningSmoke(wx: number, wy: number, wz: number, heavy: boolean, flame: boolean, duration = 40): void {
    this.smokeSources.push({ worldX: wx, worldY: wy, worldZ: wz, heavy, flame, timer: duration, accum: 0 });
  }

  stampJetSkidTrench(wx: number, wy: number, wz: number, yaw: number): void {
    const s = this.skidMarks[this.skidIdx];
    this.skidIdx = (this.skidIdx + 1) % this.skidMarks.length;
    s.visible = true;
    s.position.set(wx, wy + 0.06, wz);
    s.rotation.set(0, yaw, 0);
  }

  update(dt: number): void {
    // 1. Ejected brass casings & dropped magazines
    for (const c of this.casings) {
      if (!c.active) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.active = false;
        c.mesh.visible = false;
        continue;
      }
      c.vel.y -= 9.81 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.rotVel.x * dt;
      c.mesh.rotation.y += c.rotVel.y * dt;
      c.mesh.rotation.z += c.rotVel.z * dt;
      const gY = sampleDriveSurfaceHeight(c.mesh.position.x, c.mesh.position.z).y + 0.02;
      if (c.mesh.position.y < gY) {
        c.mesh.position.y = gY;
        if (!c.bounced) {
          c.bounced = true;
          this.onShellPing?.();
        }
        c.vel.y *= -0.35;
        c.vel.x *= 0.62;
        c.vel.z *= 0.62;
        c.rotVel.multiplyScalar(0.55);
      }
    }

    // 2. Tracers
    for (const t of this.tracers) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        t.mesh.visible = false;
        continue;
      }
      (t.mesh.material as THREE.MeshBasicMaterial).opacity = t.life / t.maxLife;
    }

    // 3. RPG rear backblast cones
    for (const b of this.blasts) {
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
      const k = 1 - b.life / b.maxLife;
      b.mesh.scale.set(0.7 + k * 1.4, 0.7 + k * 1.4, 0.6 + k * 1.15);
      (b.mesh.material as THREE.MeshStandardMaterial).opacity = (1 - k) * 0.82;
    }

    // 4. Articulated directional soldier death physics (flush to terrain normal!)
    for (const d of this.corpses) {
      if (d.settled) continue;
      d.elapsed += dt;
      const t = Math.min(1, d.elapsed / 1.05);
      if (d.explosive && d.elapsed < 0.9) {
        d.vel.y -= 14 * dt;
        d.rig.root.position.addScaledVector(d.vel, dt);
        const surf = sampleDriveSurfaceHeight(d.rig.root.position.x, d.rig.root.position.z);
        d.groundY = surf.y;
        if (d.rig.root.position.y < surf.y) {
          d.rig.root.position.y = surf.y;
          d.vel.y = 0;
          d.vel.x *= 0.4;
          d.vel.z *= 0.4;
        }
      }
      // Smooth 3-stage fall curve: hit-kick snap -> buckle -> collapse flush on ground
      const ease = t < 0.2 ? t * 2.2 : 0.44 + (1 - Math.pow(1 - (t - 0.2) / 0.8, 3)) * 0.56;
      d.rig.root.rotation.x = d.pitchTarget * Math.min(1, ease);
      d.rig.root.rotation.z = d.rollTarget * Math.min(1, ease);
      d.rig.pelvis.position.y = THREE.MathUtils.lerp(0.94, 0.14, Math.min(1, ease));
      d.rig.leftThigh.rotation.x = 0.35 * ease;
      d.rig.rightThigh.rotation.x = -0.22 * ease;
      d.rig.leftShin.rotation.x = -0.45 * ease;
      d.rig.rightShin.rotation.x = -0.28 * ease;
      d.rig.leftUpperArm.rotation.set(0.4 * ease, 0, -0.95 * ease);
      d.rig.rightUpperArm.rotation.set(-0.3 * ease, 0, 1.05 * ease);

      if (d.droppedWeapon && d.weaponVel) {
        d.weaponVel.y -= 9.81 * dt;
        d.droppedWeapon.position.addScaledVector(d.weaponVel, dt);
        d.droppedWeapon.rotation.x += dt * 7;
        d.droppedWeapon.rotation.z += dt * 4;
        if (d.droppedWeapon.position.y < d.groundY + 0.05) {
          d.droppedWeapon.position.y = d.groundY + 0.05;
          d.weaponVel.y *= -0.3;
          d.weaponVel.x *= 0.5;
          d.weaponVel.z *= 0.5;
        }
      }
      if (d.elapsed >= 1.35) {
        d.settled = true;
        d.rig.root.position.y = d.groundY + 0.08;
        this.onSpawnSmoke?.(d.rig.root.position.x, d.groundY + 0.2, d.rig.root.position.z, 0xcab596, 4, 2.2, 0.65);
      }
    }

    // 5. Spinning tossed tank turrets
    for (const tr of this.tossedTurrets) {
      if (tr.settled) continue;
      tr.vel.y -= 9.81 * dt;
      tr.worldX += tr.vel.x * dt;
      tr.worldY += tr.vel.y * dt;
      tr.worldZ += tr.vel.z * dt;
      tr.mesh.position.set(tr.worldX, tr.worldY, tr.worldZ);
      tr.mesh.rotation.x += tr.rotVel.x * dt;
      tr.mesh.rotation.y += tr.rotVel.y * dt;
      tr.mesh.rotation.z += tr.rotVel.z * dt;
      tr.smokeAccum += dt;
      if (tr.smokeAccum >= 0.08) {
        tr.smokeAccum = 0;
        this.onSpawnSmoke?.(tr.worldX, tr.worldY, tr.worldZ, 0x262626, 2, 2.5, 1.4);
      }
      const gY = sampleDriveSurfaceHeight(tr.worldX, tr.worldZ).y + 0.55;
      if (tr.worldY <= gY) {
        tr.worldY = gY;
        tr.mesh.position.y = gY;
        if (Math.abs(tr.vel.y) > 4.2) {
          tr.vel.y *= -0.28;
          tr.vel.x *= 0.45;
          tr.vel.z *= 0.45;
          tr.rotVel.multiplyScalar(0.45);
          this.onSpawnSmoke?.(tr.worldX, gY, tr.worldZ, 0xcab594, 16, 8, 1.6);
        } else {
          tr.settled = true;
        }
      }
    }

    // 6. Persistent burning vehicle/tank/jet wreck smoke plumes
    for (let i = this.smokeSources.length - 1; i >= 0; i--) {
      const s = this.smokeSources[i];
      s.timer -= dt;
      if (s.timer <= 0) {
        this.smokeSources.splice(i, 1);
        continue;
      }
      s.accum += dt;
      if (s.accum >= (s.heavy ? 0.14 : 0.24)) {
        s.accum = 0;
        this.onSpawnSmoke?.(s.worldX, s.worldY + 0.6, s.worldZ, 0x1e1c1a, s.heavy ? 3 : 2, s.heavy ? 3.8 : 2.2, 2.4);
        if (s.flame) {
          this.onSpawnSmoke?.(s.worldX, s.worldY + 0.35, s.worldZ, 0xff7b20, 2, 2.8, 0.52);
        }
      }
    }
  }

  dispose(): void {
    this.brassMat.dispose();
    this.magMat.dispose();
    this.scorchMat.dispose();
  }
}
