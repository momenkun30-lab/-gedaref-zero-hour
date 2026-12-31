/**
 * Realistic 3D Armored Military Vehicle Cockpit & Real-Time Triple Mirror System
 * Faithfully modeled from reference blueprint 10506402874873908334.jpg:
 * - Matte olive-drab & dark charcoal riveted steel dashboard, A-pillars, grab handles, wipers, sun visors
 * - 3 real-time WebGLRenderTarget mirrors (left side mirror, center rearview mirror showing bed + MG + sandbags, right side mirror)
 * - Recessed glowing amber/green analog instrument cluster (Speedometer 0-200 km/h, RPM 0-8, Fuel, Temp, 4WD, lights)
 * - Central rugged military GPS touchscreen rendering a live scrolling topo map of Gedaref
 * - Functional VHF radio (148.50 MHz) with coiled cord & clipped handset + red guarded toggle switches
 * - Rotating heavy-duty 3-spoke steering wheel synced with steering angle
 */
import * as THREE from 'three';
import type { ProceduralTexturePack } from './textures';
import { renderTacticalMapCanvas } from './mapRenderer';

export interface CockpitUpdateState {
  speedKmh: number;
  rpm01: number;
  steerAngle01: number;
  gearMode: 'D' | 'R' | 'N';
  autoGear: number;
  driveMode: 'rwd' | '4wd';
  handbrake: boolean;
  lightsOn: boolean;
  radioPlaying: boolean;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  routePoints: Array<{ x: number; z: number }>;
  elapsed: number;
}

export interface ArmoredCockpitSystem {
  root: THREE.Group;
  setVisible: (v: boolean) => void;
  updateInstruments: (state: CockpitUpdateState, force?: boolean) => void;
  renderMirrors: (
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    vehicleWorldPos: THREE.Vector3,
    vehicleYaw: number,
    mobile: boolean,
    softwareGl: boolean,
    hiddenObjects?: THREE.Object3D[],
  ) => void;
  dispose: () => void;
}

function drawAnalogGaugeCluster(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: CockpitUpdateState,
): void {
  // Deep recessed matte dark instrument backing
  ctx.fillStyle = '#070a0d';
  ctx.fillRect(0, 0, w, h);

  // Subtle green/amber tactical backlight glow
  const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, w * 0.55);
  bgGrad.addColorStop(0, 'rgba(34, 70, 48, 0.35)');
  bgGrad.addColorStop(1, 'rgba(4, 6, 8, 0.0)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  const drawDial = (
    cx: number,
    cy: number,
    r: number,
    maxVal: number,
    step: number,
    val: number,
    label: string,
    redStartRatio: number,
    needleColor: string,
    tickColor: string,
  ) => {
    // Outer bezel
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    const startAng = Math.PI * 0.72;
    const sweepAng = Math.PI * 1.56;

    // Redline arc
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6, startAng + sweepAng * redStartRatio, startAng + sweepAng);
    ctx.stroke();

    // Ticks & numerals
    ctx.fillStyle = tickColor;
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const numSteps = Math.round(maxVal / step);
    for (let i = 0; i <= numSteps; i++) {
      const f = i / numSteps;
      const a = startAng + sweepAng * f;
      const isRed = f >= redStartRatio;
      ctx.strokeStyle = isRed ? '#f87171' : '#e2e8f0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 16), cy + Math.sin(a) * (r - 16));
      ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
      ctx.stroke();

      ctx.fillStyle = isRed ? '#fca5a5' : tickColor;
      ctx.fillText(String(i * step), cx + Math.cos(a) * (r - 32), cy + Math.sin(a) * (r - 32));
    }

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(label, cx, cy - r * 0.28);

    // Sweeping needle
    const clamped = Math.max(0, Math.min(1, val / maxVal));
    const na = startAng + sweepAng * clamped;
    ctx.strokeStyle = needleColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(na) * 14, cy - Math.sin(na) * 14);
    ctx.lineTo(cx + Math.cos(na) * (r - 14), cy + Math.sin(na) * (r - 14));
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };

  // Left: Speedometer (0 - 200 km/h)
  drawDial(132, 134, 102, 200, 20, Math.abs(s.speedKmh), 'km/h', 0.65, '#f97316', '#f5d08a');
  // Right: RPM Tachometer (0 - 8 x1000)
  drawDial(380, 134, 102, 8, 1, s.rpm01 * 8, 'x1000 RPM', 0.78, '#fb923c', '#86efac');

  // Top-center mini Fuel & Temp gauges
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('FUEL', 256, 36);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(228, 44, 56, 7);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(228, 44, 44, 7);
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('TEMP', 256, 66);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(228, 74, 56, 7);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(228, 74, 30, 7);

  // Digital Odometer & Gear badge
  ctx.fillStyle = '#172026';
  ctx.fillRect(92, 198, 80, 24);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(92, 198, 80, 24);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`${Math.round(Math.abs(s.speedKmh)).toString().padStart(3, '0')}`, 132, 211);

  ctx.fillStyle = '#172026';
  ctx.fillRect(344, 198, 72, 24);
  ctx.strokeStyle = '#22c55e';
  ctx.strokeRect(344, 198, 72, 24);
  ctx.fillStyle = '#4ade80';
  ctx.fillText(s.gearMode === 'R' ? 'R' : s.gearMode === 'N' ? 'N' : `D${s.autoGear}`, 380, 211);

  // Tactical warning lamps (4WD, lights, handbrake)
  const lamps: Array<[number, string, boolean, string]> = [
    [214, '4WD', s.driveMode === '4wd', '#22c55e'],
    [256, 'BEAM', s.lightsOn, '#38bdf8'],
    [298, 'BRAKE', s.handbrake, '#ef4444'],
  ];
  for (const [lx, lbl, on, col] of lamps) {
    ctx.fillStyle = on ? col : '#1f2937';
    ctx.fillRect(lx - 18, 174, 36, 16);
    ctx.fillStyle = on ? '#071014' : '#475569';
    ctx.font = 'bold 9px monospace';
    ctx.fillText(lbl, lx, 182);
  }
}

function createVhfRadioTexture(radioPlaying: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#121614';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#3f4942';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 88);

  // LCD backlit frequency screen
  ctx.fillStyle = radioPlaying ? '#134e4a' : '#1b2622';
  ctx.fillRect(16, 16, 146, 46);
  ctx.fillStyle = radioPlaying ? '#5eead4' : '#94a3b8';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('148.50', 26, 38);
  ctx.font = 'bold 11px monospace';
  ctx.fillText('MHz VHF', 26, 55);

  // Keypad dots on right
  ctx.fillStyle = '#475569';
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 3; col++) {
      ctx.fillRect(178 + col * 20, 18 + r * 18, 14, 12);
    }
  }
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(16, 70, 32, 12);
  ctx.fillStyle = radioPlaying ? '#22c55e' : '#ef4444';
  ctx.beginPath();
  ctx.arc(232, 76, 6, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildArmoredCockpitSystem(texPack: ProceduralTexturePack): ArmoredCockpitSystem {
  const root = new THREE.Group();
  root.visible = false;
  // Framed inside driver 16:9 FOV so LEFT mirror, CENTER rearview mirror, RIGHT mirror, steering wheel, dials, GPS & VHF radio ALL show cleanly!
  root.position.set(-0.30, 0.04, -0.34);
  root.scale.setScalar(0.86);

  // Materials matching olive-drab armored steel + matte charcoal dusty dash
  const oliveSteelMat = new THREE.MeshStandardMaterial({
    color: 0x4b513e,
    map: texPack.concreteMap,
    bumpMap: texPack.sandBump,
    bumpScale: 0.04,
    roughness: 0.78,
    metalness: 0.35,
  });
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0x262928,
    bumpMap: texPack.sandBump,
    bumpScale: 0.05,
    roughness: 0.88,
    metalness: 0.12,
  });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x181a1b, roughness: 0.92, metalness: 0.05 });
  const trimMetalMat = new THREE.MeshStandardMaterial({ color: 0x3b4043, roughness: 0.45, metalness: 0.7 });
  const rivetMat = new THREE.MeshStandardMaterial({ color: 0x5f645e, roughness: 0.35, metalness: 0.82 });
  const redGuardMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.25 });

  // Outer armored cab windshield frame (keeps center crystal clear!)
  const topHeader = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.18, 0.26), oliveSteelMat);
  topHeader.position.set(0.32, 0.46, -0.78);
  root.add(topHeader);

  // Subtle sun visors on header
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x3c4138, roughness: 0.92 });
  const visorL = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.22), visorMat);
  visorL.position.set(-0.22, 0.40, -0.68);
  visorL.rotation.x = 0.25;
  const visorR = visorL.clone();
  visorR.position.x = 0.82;
  root.add(visorL, visorR);

  // Left & Right A-pillars + interior grab handles
  const pillarGeo = new THREE.BoxGeometry(0.14, 1.05, 0.22);
  const pillarL = new THREE.Mesh(pillarGeo, oliveSteelMat);
  pillarL.position.set(-0.62, 0.04, -0.76);
  pillarL.rotation.z = -0.14;
  pillarL.rotation.x = -0.22;
  root.add(pillarL);

  const pillarR = new THREE.Mesh(pillarGeo, oliveSteelMat);
  pillarR.position.set(1.24, 0.04, -0.76);
  pillarR.rotation.z = 0.14;
  pillarR.rotation.x = -0.22;
  root.add(pillarR);

  // A-pillar grab handles
  const grabGeo = new THREE.TorusGeometry(0.09, 0.017, 6, 12, Math.PI);
  const grabL = new THREE.Mesh(grabGeo, rubberMat);
  grabL.position.set(-0.52, 0.16, -0.65);
  grabL.rotation.y = Math.PI * 0.45;
  grabL.rotation.z = -Math.PI * 0.48;
  root.add(grabL);
  const grabR = new THREE.Mesh(grabGeo, rubberMat);
  grabR.position.set(1.13, 0.16, -0.65);
  grabR.rotation.y = -Math.PI * 0.45;
  grabR.rotation.z = Math.PI * 0.48;
  root.add(grabR);

  // Left & Right lower door sills so side mirrors sit flush on armored doors
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 1.55), oliveSteelMat);
  doorL.position.set(-0.68, -0.40, -0.02);
  const doorR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 1.55), oliveSteelMat);
  doorR.position.set(1.30, -0.40, -0.02);
  root.add(doorL, doorR);

  // Full 360° Cabin Enclosure (Roof Liner, B-Pillars, Side Door Trim, Seats, Rear Bulkhead & Window)
  const linerMat = new THREE.MeshStandardMaterial({ color: 0x2f332d, roughness: 0.94, metalness: 0.04 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x3b3d35, roughness: 0.92, metalness: 0.05 });

  // Roof liner spanning front header to rear cabin
  const roofLiner = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.08, 2.26), linerMat);
  roofLiner.position.set(0.31, 0.52, 0.24);
  root.add(roofLiner);

  // Overhead dome light housing
  const domeLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.03, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xfde68a }),
  );
  domeLight.position.set(0.31, 0.47, 0.12);
  root.add(domeLight);

  // Left & Right B-pillars flanking well behind the driver & passenger seats
  const bPillarGeo = new THREE.BoxGeometry(0.14, 1.12, 0.20);
  const bPillarL = new THREE.Mesh(bPillarGeo, oliveSteelMat);
  bPillarL.position.set(-0.66, -0.02, 0.92);
  const bPillarR = new THREE.Mesh(bPillarGeo, oliveSteelMat);
  bPillarR.position.set(1.28, -0.02, 0.92);
  root.add(bPillarL, bPillarR);

  // Lower door interior panels & armrests
  const panelL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 1.72), dashMat);
  panelL.position.set(-0.61, -0.38, 0.16);
  const panelR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 1.72), dashMat);
  panelR.position.set(1.23, -0.38, 0.16);
  root.add(panelL, panelR);

  // Rear cabin bulkhead lower wall + left/right corners + top beam (leaves rear window wide open!)
  const rearLower = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.56, 0.12), oliveSteelMat);
  rearLower.position.set(0.31, -0.44, 1.24);
  const rearTop = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.18, 0.14), oliveSteelMat);
  rearTop.position.set(0.31, 0.42, 1.24);
  const rearCornerL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.12), oliveSteelMat);
  rearCornerL.position.set(-0.50, 0.08, 1.24);
  const rearCornerR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.12), oliveSteelMat);
  rearCornerR.position.set(1.12, 0.08, 1.24);
  root.add(rearLower, rearTop, rearCornerL, rearCornerR);

  // Rear window protective cross-bars (classic armored MRAP / technical look)
  for (const bx of [-0.08, 0.31, 0.70]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 6), trimMetalMat);
    bar.position.set(bx, 0.12, 1.22);
    root.add(bar);
  }

  // Cabin floor & center console tunnel (tucked cleanly below dashboard — zero dash protrusion!)
  const floorMat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 2.18), rubberMat);
  floorMat.position.set(0.31, -0.70, 0.18);
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.72), dashMat);
  consoleBox.position.set(0.38, -0.60, 0.18);
  root.add(floorMat, consoleBox);

  // Driver & Front Passenger Tactical Seats (spacious backrests + cushions + headrests!)
  for (const sx of [-0.04, 0.78]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.46), seatMat);
    cushion.position.set(sx, -0.58, 0.44);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.10), seatMat);
    backrest.position.set(sx, -0.30, 0.72);
    backrest.rotation.x = 0.14;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), rubberMat);
    headrest.position.set(sx, 0.02, 0.77);
    root.add(cushion, backrest, headrest);
  }

  // Dual resting windshield wipers along bottom glass seam
  const wiperGeo = new THREE.BoxGeometry(0.56, 0.016, 0.018);
  const wiper1 = new THREE.Mesh(wiperGeo, rubberMat);
  wiper1.position.set(-0.08, -0.15, -0.84);
  wiper1.rotation.z = 0.03;
  const wiper2 = new THREE.Mesh(wiperGeo, rubberMat);
  wiper2.position.set(0.56, -0.15, -0.84);
  wiper2.rotation.z = 0.03;
  root.add(wiper1, wiper2);

  // Main rugged charcoal dashboard cowl + olive-drab upper ledge + armored hood nose peeking past windshield
  const dashBody = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.38, 0.46), dashMat);
  dashBody.position.set(0.32, -0.34, -0.78);
  root.add(dashBody);

  const dashCap = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.06, 0.50), oliveSteelMat);
  dashCap.position.set(0.32, -0.15, -0.80);
  root.add(dashCap);

  // Armored truck hood peeking outside windshield
  const hoodNose = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.85), oliveSteelMat);
  hoodNose.position.set(0.30, -0.22, -1.35);
  hoodNose.rotation.x = 0.04;
  root.add(hoodNose);

  // Rivets across upper dashboard ledge
  const rivetGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.014, 6);
  for (let i = 0; i < 12; i++) {
    const rv = new THREE.Mesh(rivetGeo, rivetMat);
    rv.position.set(-0.55 + i * 0.16, -0.125, -0.62);
    root.add(rv);
  }

  // Round AC Vent Louvers (matching reference image: left, mid-left, mid-right, far-right)
  const ventGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.04, 14);
  ventGeo.rotateX(Math.PI / 2);
  for (const vx of [-0.46, 0.24, 0.64, 1.06]) {
    const vent = new THREE.Mesh(ventGeo, trimMetalMat);
    vent.position.set(vx, -0.24, -0.55);
    root.add(vent);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.045, 12).rotateX(Math.PI / 2), rubberMat);
    inner.position.set(vx, -0.24, -0.548);
    root.add(inner);
  }

  // Recessed Instrument Cluster Hood (centered directly behind driver steering wheel!)
  const clusterCanvas = document.createElement('canvas');
  clusterCanvas.width = 512;
  clusterCanvas.height = 256;
  const clusterCtx = clusterCanvas.getContext('2d')!;
  const clusterTex = new THREE.CanvasTexture(clusterCanvas);
  clusterTex.colorSpace = THREE.SRGBColorSpace;
  const clusterScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.21),
    new THREE.MeshBasicMaterial({ map: clusterTex }),
  );
  clusterScreen.position.set(-0.02, -0.23, -0.545);
  root.add(clusterScreen);

  const clusterHood = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.035, 0.14), dashMat);
  clusterHood.position.set(-0.02, -0.125, -0.58);
  root.add(clusterHood);

  // Heavy-duty 3-Spoke Steering Wheel (positioned slightly lower so speedometer & RPM dials read completely unobstructed!)
  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(-0.02, -0.47, -0.36);
  wheelPivot.rotation.x = -0.36;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.021, 10, 28), rubberMat);
  wheelPivot.add(rim);
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.036, 0.024), rubberMat);
  spokeH.position.y = -0.01;
  wheelPivot.add(spokeH);
  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.16, 0.024), rubberMat);
  spokeV.position.y = -0.09;
  wheelPivot.add(spokeV);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.055, 16).rotateX(Math.PI / 2), dashMat);
  hub.position.z = 0.01;
  wheelPivot.add(hub);
  // Subtle olive emblem center ring
  const hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.004, 6, 16), rivetMat);
  hubRing.position.z = 0.04;
  wheelPivot.add(hubRing);
  root.add(wheelPivot);

  // Red guarded protective toggle switches directly left of GPS touchscreen
  for (let i = 0; i < 3; i++) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.048, 0.028), redGuardMat);
    sw.position.set(0.21 + i * 0.03, -0.35, -0.54);
    root.add(sw);
  }

  // Central Rugged Military GPS Touchscreen (live Gedaref topo map!)
  const gpsCanvas = document.createElement('canvas');
  gpsCanvas.width = 256;
  gpsCanvas.height = 176;
  const gpsCtx = gpsCanvas.getContext('2d')!;
  const gpsTex = new THREE.CanvasTexture(gpsCanvas);
  gpsTex.colorSpace = THREE.SRGBColorSpace;
  const gpsFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.23, 0.045), rubberMat);
  gpsFrame.position.set(0.45, -0.26, -0.55);
  root.add(gpsFrame);
  const gpsScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.265, 0.18),
    new THREE.MeshBasicMaterial({ map: gpsTex }),
  );
  gpsScreen.position.set(0.45, -0.26, -0.525);
  root.add(gpsScreen);

  // Functional VHF Radio (148.50 MHz) + clipped mic handset on right dash!
  const vhfTex = createVhfRadioTexture(true);
  const vhfBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.06), rubberMat);
  vhfBox.position.set(0.87, -0.26, -0.55);
  root.add(vhfBox);
  const vhfScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.25, 0.088),
    new THREE.MeshBasicMaterial({ map: vhfTex }),
  );
  vhfScreen.position.set(0.87, -0.26, -0.518);
  root.add(vhfScreen);
  const micHandset = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.11, 0.035), rubberMat);
  micHandset.position.set(0.68, -0.34, -0.52);
  root.add(micHandset);

  // Manual center floor shifter + transfer lever below console
  const shiftBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.06, 0.10, 8), rubberMat);
  shiftBoot.position.set(0.42, -0.55, -0.45);
  root.add(shiftBoot);
  const shiftKnob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), rubberMat);
  shiftKnob.position.set(0.42, -0.48, -0.44);
  root.add(shiftKnob);

  // =========================================================
  // 3 REAL-TIME WORKING MIRRORS (Left, Center Rearview, Right)
  // =========================================================
  const mirrorRTSize = { w: 256, h: 160 };
  const rtOpts: THREE.RenderTargetOptions = {
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: false,
    depthBuffer: true,
    stencilBuffer: false,
  };
  const leftMirrorRT = new THREE.WebGLRenderTarget(mirrorRTSize.w, mirrorRTSize.h, rtOpts);
  const rearMirrorRT = new THREE.WebGLRenderTarget(320, 112, rtOpts);
  const rightMirrorRT = new THREE.WebGLRenderTarget(mirrorRTSize.w, mirrorRTSize.h, rtOpts);

  const mirrorCamL = new THREE.PerspectiveCamera(56, mirrorRTSize.w / mirrorRTSize.h, 0.5, 420);
  const mirrorCamR = new THREE.PerspectiveCamera(56, mirrorRTSize.w / mirrorRTSize.h, 0.5, 420);
  const mirrorCamRear = new THREE.PerspectiveCamera(58, 320 / 112, 0.4, 520);

  const addMirrorUnit = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    ry: number,
    rt: THREE.WebGLRenderTarget,
  ) => {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    grp.rotation.y = ry;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(w + 0.032, h + 0.032, 0.028), rubberMat);
    grp.add(housing);
    const glassMat = new THREE.MeshBasicMaterial({ map: rt.texture });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
    glass.position.z = 0.016;
    // Flip horizontally like a real mirror!
    glass.scale.x = -1;
    grp.add(glass);
    root.add(grp);
    return grp;
  };

  // Left side mirror (outside left A-pillar — clearly framed!)
  addMirrorUnit(-0.80, 0.00, -0.66, 0.23, 0.28, 0.30, leftMirrorRT);
  // Center rearview mirror (upper windshield showing truck rear bed + mounted MG!)
  addMirrorUnit(0.32, 0.30, -0.64, 0.38, 0.13, 0.0, rearMirrorRT);
  // Right side mirror (outside right A-pillar — clearly framed!)
  addMirrorUnit(1.40, 0.00, -0.66, 0.23, 0.28, -0.30, rightMirrorRT);

  // Subtle mirror mount arm for center rearview
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 6), rubberMat);
  arm.position.set(0.32, 0.39, -0.66);
  root.add(arm);

  // Draw initial instrument & GPS frame
  const initState: CockpitUpdateState = {
    speedKmh: 0,
    rpm01: 0.14,
    steerAngle01: 0,
    gearMode: 'D',
    autoGear: 1,
    driveMode: '4wd',
    handbrake: false,
    lightsOn: true,
    radioPlaying: false,
    playerX: 0,
    playerZ: 0,
    playerYaw: 0,
    routePoints: [],
    elapsed: 0,
  };
  drawAnalogGaugeCluster(clusterCtx, clusterCanvas.width, clusterCanvas.height, initState);
  clusterTex.needsUpdate = true;
  renderTacticalMapCanvas(gpsCtx, gpsCanvas.width, gpsCanvas.height, {
    centerX: 0,
    centerZ: 0,
    viewSpanX: 2600,
    viewSpanZ: 1800,
    mode: 'minimap',
    playerX: 0,
    playerZ: 0,
    playerYaw: 0,
    routePoints: [],
  });
  gpsTex.needsUpdate = true;

  let mirrorTick = 0;
  let lastGpsDraw = -1;
  let lastDashDraw = -1;
  const prevViewport = new THREE.Vector4();
  const prevScissor = new THREE.Vector4();

  return {
    root,
    setVisible(v: boolean) {
      root.visible = v;
    },
    updateInstruments(state: CockpitUpdateState, force = false) {
      // Smooth physical steering wheel rotation
      wheelPivot.rotation.z = -state.steerAngle01 * 1.65;

      // Throttle canvas texture uploads cleanly for mobile smoothness
      if (force || state.elapsed - lastDashDraw >= 0.06) {
        lastDashDraw = state.elapsed;
        drawAnalogGaugeCluster(clusterCtx, clusterCanvas.width, clusterCanvas.height, state);
        clusterTex.needsUpdate = true;
      }
      if (force || state.elapsed - lastGpsDraw >= 0.22) {
        lastGpsDraw = state.elapsed;
        renderTacticalMapCanvas(gpsCtx, gpsCanvas.width, gpsCanvas.height, {
          centerX: state.playerX,
          centerZ: state.playerZ,
          viewSpanX: 2600,
          viewSpanZ: 1800,
          mode: 'minimap',
          playerX: state.playerX,
          playerZ: state.playerZ,
          playerYaw: state.playerYaw,
          routePoints: state.routePoints,
        });
        gpsTex.needsUpdate = true;
      }
    },
    renderMirrors(renderer, scene, vehicleLocalPos, vehicleYaw, mobile, _softwareGl, hiddenObjects) {
      if (!root.visible) return;
      const gl = renderer.getContext();
      if (gl.isContextLost()) return;
      mirrorTick++;

      const sinY = Math.sin(vehicleYaw);
      const cosY = Math.cos(vehicleYaw);
      const prevVis = root.visible;
      root.visible = false; // Never render the cockpit frame inside its own mirrors!

      // Temporarily hide planar Reflectors so mirror passes never trigger nested HalfFloatType FBO switches
      const savedHidden: Array<{ obj: THREE.Object3D; vis: boolean }> = [];
      if (hiddenObjects && hiddenObjects.length > 0) {
        for (let i = 0; i < hiddenObjects.length; i++) {
          const obj = hiddenObjects[i];
          if (obj.visible) {
            savedHidden.push({ obj, vis: true });
            obj.visible = false;
          }
        }
      }

      const prevTarget = renderer.getRenderTarget();
      const prevShadow = renderer.shadowMap.autoUpdate;
      const prevAutoClear = renderer.autoClear;
      const prevScissorTest = renderer.getScissorTest();
      renderer.getViewport(prevViewport);
      renderer.getScissor(prevScissor);
      renderer.shadowMap.autoUpdate = false;
      renderer.autoClear = true;
      renderer.setScissorTest(false);

      // On mobile alternate mirrors per frame for ultra-smooth FPS; on desktop/first frames update all 3 cleanly
      const warmAll = mirrorTick <= 3;
      const renderLeft = warmAll || !mobile || mirrorTick % 3 === 0;
      const renderRear = warmAll || !mobile || mirrorTick % 3 === 1;
      const renderRight = warmAll || !mobile || mirrorTick % 3 === 2;

      try {
        if (renderLeft) {
          mirrorCamL.position.set(
            vehicleLocalPos.x - cosY * 1.45,
            vehicleLocalPos.y + 1.55,
            vehicleLocalPos.z + sinY * 1.45,
          );
          mirrorCamL.lookAt(
            mirrorCamL.position.x + sinY * 32 - cosY * 4.5,
            vehicleLocalPos.y + 1.35,
            mirrorCamL.position.z + cosY * 32 + sinY * 4.5,
          );
          renderer.setRenderTarget(leftMirrorRT);
          renderer.render(scene, mirrorCamL);
        }

        if (renderRear) {
          mirrorCamRear.position.set(
            vehicleLocalPos.x + sinY * 1.25,
            vehicleLocalPos.y + 2.55,
            vehicleLocalPos.z + cosY * 1.25,
          );
          mirrorCamRear.lookAt(
            mirrorCamRear.position.x + sinY * 32,
            vehicleLocalPos.y + 1.55,
            mirrorCamRear.position.z + cosY * 32,
          );
          renderer.setRenderTarget(rearMirrorRT);
          renderer.render(scene, mirrorCamRear);
        }

        if (renderRight) {
          mirrorCamR.position.set(
            vehicleLocalPos.x + cosY * 1.45,
            vehicleLocalPos.y + 1.55,
            vehicleLocalPos.z - sinY * 1.45,
          );
          mirrorCamR.lookAt(
            mirrorCamR.position.x + sinY * 32 + cosY * 4.5,
            vehicleLocalPos.y + 1.35,
            mirrorCamR.position.z + cosY * 32 - sinY * 4.5,
          );
          renderer.setRenderTarget(rightMirrorRT);
          renderer.render(scene, mirrorCamR);
        }
      } catch {
        // Ignore transient mobile GPU mirror FBO errors so main windshield never blacks out
      } finally {
        renderer.setRenderTarget(prevTarget);
        renderer.setViewport(prevViewport.x, prevViewport.y, prevViewport.z, prevViewport.w);
        renderer.setScissor(prevScissor.x, prevScissor.y, prevScissor.z, prevScissor.w);
        renderer.setScissorTest(prevScissorTest);
        renderer.shadowMap.autoUpdate = prevShadow;
        renderer.autoClear = prevAutoClear;
        for (let i = 0; i < savedHidden.length; i++) {
          savedHidden[i].obj.visible = savedHidden[i].vis;
        }
        root.visible = prevVis;
      }
    },
    dispose() {
      leftMirrorRT.dispose();
      rearMirrorRT.dispose();
      rightMirrorRT.dispose();
      clusterTex.dispose();
      gpsTex.dispose();
      vhfTex.dispose();
    },
  };
}
