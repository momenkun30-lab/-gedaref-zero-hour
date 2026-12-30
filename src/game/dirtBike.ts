import * as THREE from 'three';
import type { VehicleRig } from './models';

/**
 * Procedural 3D Tactical Desert Dirt Bike ("دراجة نارية عسكرية").
 * Built from matte olive-drab & sand-tan dual-sport military dirt bike specifications:
 * - Spoked knobby off-road wheels with tread blocks & drilled brake discs
 * - Tan accordion fork gaiters, high olive front fender, mesh-guarded rectangular headlight
 * - Wide handlebars with olive handguards, mirrors, & compact dash
 * - Dark steel cradle frame, side crash-bar cage, aluminum engine block, & skid plate
 * - High upswept matte-black exhaust muffler & heat-tinted header pipe
 * - Ribbed sand-tan seat, rear tubular luggage rack, strapped olive canvas cargo bags & saddle pouch
 * Local forward direction is -Z, matching VehicleRig conventions.
 */

let sharedBikeCanvasTex: THREE.CanvasTexture | null = null;
let sharedSeatTex: THREE.CanvasTexture | null = null;

function getOliveMetalTex(): THREE.CanvasTexture {
  if (sharedBikeCanvasTex) return sharedBikeCanvasTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6f7455';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle desert dust mottling & micro scratches
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const r = 1 + (i % 5);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(176,158,124,0.14)' : 'rgba(42,46,34,0.14)';
    ctx.fillRect(x, y, r, r);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedBikeCanvasTex = tex;
  return tex;
}

function getRibbedSeatTex(): THREE.CanvasTexture {
  if (sharedSeatTex) return sharedSeatTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#927958';
  ctx.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = 'rgba(54,42,28,0.28)';
    ctx.fillRect(0, y, 128, 4);
    ctx.fillStyle = 'rgba(205,180,140,0.18)';
    ctx.fillRect(0, y + 4, 128, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedSeatTex = tex;
  return tex;
}

function buildKnobbySpokedWheel(
  radius: number,
  tubeRadius: number,
  tireMat: THREE.MeshStandardMaterial,
  metalMat: THREE.MeshStandardMaterial,
  discMat: THREE.MeshStandardMaterial,
  spokeCount = 14,
  knobCount = 24,
): THREE.Group {
  const wheel = new THREE.Group();

  // Outer rubber tire torus aligned so rolling axis is X (normal along X)
  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius - tubeRadius, tubeRadius, 8, 22), tireMat);
  tire.rotation.y = Math.PI / 2;
  tire.castShadow = true;
  wheel.add(tire);

  // Dark steel rim band
  const rimR = radius - tubeRadius * 1.85;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(rimR, tubeRadius * 0.44, 6, 20), metalMat);
  rim.rotation.y = Math.PI / 2;
  wheel.add(rim);

  // Knobby off-road tread blocks around circumference
  const knobGeo = new THREE.BoxGeometry(tubeRadius * 1.25, 0.032, 0.036);
  const knobSideGeo = new THREE.BoxGeometry(tubeRadius * 0.46, 0.026, 0.032);
  for (let i = 0; i < knobCount; i++) {
    const a = (i / knobCount) * Math.PI * 2;
    const kr = radius - 0.008;
    const cy = Math.sin(a) * kr;
    const cz = Math.cos(a) * kr;
    const knob = new THREE.Mesh(knobGeo, tireMat);
    knob.position.set(0, cy, cz);
    knob.rotation.x = -a;
    wheel.add(knob);
    if (i % 2 === 0) {
      for (const sx of [-1, 1]) {
        const sk = new THREE.Mesh(knobSideGeo, tireMat);
        sk.position.set(sx * tubeRadius * 0.72, Math.sin(a) * (kr - 0.015), Math.cos(a) * (kr - 0.015));
        sk.rotation.set(-a, 0, sx * 0.45);
        wheel.add(sk);
      }
    }
  }

  // Center hub & axle
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.14, 10), discMat);
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);

  // Wire spokes
  const spokeGeo = new THREE.CylinderGeometry(0.006, 0.006, rimR * 2, 4);
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * Math.PI;
    const sp = new THREE.Mesh(spokeGeo, discMat);
    sp.rotation.x = a;
    sp.position.x = i % 2 === 0 ? 0.018 : -0.018;
    wheel.add(sp);
  }

  // Drilled brake rotor disc (right side)
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.012, 16), discMat);
  disc.rotation.z = Math.PI / 2;
  disc.position.x = 0.072;
  wheel.add(disc);

  return wheel;
}

export function buildDirtBikeRig(): VehicleRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const oliveTex = getOliveMetalTex();
  const seatTex = getRibbedSeatTex();

  const oliveMat = new THREE.MeshStandardMaterial({
    map: oliveTex,
    color: 0x7a805d,
    roughness: 0.72,
    metalness: 0.18,
  });
  const oliveBagMat = new THREE.MeshStandardMaterial({
    color: 0x5c6147,
    roughness: 0.94,
    metalness: 0.04,
  });
  const tanGaiterMat = new THREE.MeshStandardMaterial({
    color: 0x9b8662,
    roughness: 0.88,
    metalness: 0.05,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    map: seatTex,
    color: 0x9c8260,
    roughness: 0.86,
    metalness: 0.04,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x2a2d28,
    roughness: 0.62,
    metalness: 0.68,
  });
  const exhaustMat = new THREE.MeshStandardMaterial({
    color: 0x232524,
    roughness: 0.56,
    metalness: 0.74,
  });
  const headerMat = new THREE.MeshStandardMaterial({
    color: 0x6b5340,
    roughness: 0.66,
    metalness: 0.62,
  });
  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0x9ca094,
    roughness: 0.44,
    metalness: 0.76,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x2a2722,
    roughness: 0.94,
    metalness: 0.04,
  });
  const strapMat = new THREE.MeshStandardMaterial({
    color: 0x3b3d30,
    roughness: 0.92,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff6dc,
    emissive: 0xffe4a8,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0xef4444,
    emissiveIntensity: 1.05,
    roughness: 0.3,
  });

  const wheelRadius = 0.36;
  const frontZ = -0.78;
  const rearZ = 0.72;

  // Steering pivot (front fork + wheel + high fender + headlight + handlebars)
  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(0, wheelRadius, frontZ);
  bodyGroup.add(frontLeftPivot);

  // Dummy right pivot to satisfy VehicleRig interface cleanly
  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(0, wheelRadius, frontZ);
  frontRightPivot.visible = false;
  bodyGroup.add(frontRightPivot);

  const frontWheel = buildKnobbySpokedWheel(wheelRadius, 0.068, tireMat, frameMat, aluminumMat, 14, 24);
  frontLeftPivot.add(frontWheel);

  const rearWheel = buildKnobbySpokedWheel(wheelRadius - 0.01, 0.082, tireMat, frameMat, aluminumMat, 14, 22);
  rearWheel.position.set(0, wheelRadius - 0.01, rearZ);
  bodyGroup.add(rearWheel);

  // Fork assembly (raked backward at ~25° toward steering head)
  const forkRake = new THREE.Group();
  forkRake.position.set(0, 0, 0);
  forkRake.rotation.x = -0.44;
  frontLeftPivot.add(forkRake);

  for (const fx of [-0.115, 0.115]) {
    // Lower fork leg (sand-dusted olive/aluminum)
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.026, 0.44, 8), aluminumMat);
    lower.position.set(fx, 0.22, 0);
    forkRake.add(lower);

    // Tan accordion fork gaiter boot
    const gaiter = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.033, 0.28, 8), tanGaiterMat);
    gaiter.position.set(fx, 0.56, 0);
    forkRake.add(gaiter);
    for (let r = 0; r < 6; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.008, 5, 10), tanGaiterMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.set(fx, 0.44 + r * 0.044, 0);
      forkRake.add(rib);
    }

    // Upper chrome stanchion
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 8), aluminumMat);
    upper.position.set(fx, 0.78, 0);
    forkRake.add(upper);
  }

  // Triple clamps
  for (const cy of [0.68, 0.87]) {
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.035, 0.09), frameMat);
    clamp.position.set(0, cy, 0);
    forkRake.add(clamp);
  }

  // High olive front fender extending over front wheel
  const fenderGeo = new THREE.BoxGeometry(0.14, 0.035, 0.52);
  const fender = new THREE.Mesh(fenderGeo, oliveMat);
  fender.position.set(0, 0.53, -0.18);
  fender.rotation.x = 0.22;
  fender.castShadow = true;
  forkRake.add(fender);

  const fenderTip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.028, 0.26), oliveMat);
  fenderTip.position.set(0, 0.48, -0.49);
  fenderTip.rotation.x = 0.42;
  forkRake.add(fenderTip);

  // Rectangular mesh-guarded headlight + olive fairing cowl
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.14), oliveMat);
  cowl.position.set(0, 0.82, -0.09);
  cowl.rotation.x = 0.14;
  cowl.castShadow = true;
  forkRake.add(cowl);

  const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.13, 0.05), frameMat);
  lampHousing.position.set(0, 0.79, -0.16);
  forkRake.add(lampHousing);

  const lampGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.145, 0.105), headlightMat);
  lampGlass.rotation.y = Math.PI;
  lampGlass.position.set(0, 0.79, -0.188);
  forkRake.add(lampGlass);

  // Headlight protective wire mesh bars
  for (let gx = -0.055; gx <= 0.056; gx += 0.027) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.11, 0.01), frameMat);
    bar.position.set(gx, 0.79, -0.194);
    forkRake.add(bar);
  }
  for (let gy = 0.75; gy <= 0.835; gy += 0.028) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.006, 0.01), frameMat);
    bar.position.set(0, gy, -0.194);
    forkRake.add(bar);
  }

  // Headlight beam cone (toggled at dusk/night)
  const coneGeo = new THREE.ConeGeometry(1.1, 7.5, 10, 1, true);
  coneGeo.rotateX(Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const headlightCone = new THREE.Mesh(coneGeo, coneMat);
  headlightCone.position.set(0, 0.76, -3.95);
  headlightCone.visible = false;
  forkRake.add(headlightCone);

  // Wide military handlebars + grips + olive handguards + crossbar
  const barGroup = new THREE.Group();
  barGroup.position.set(0, 0.96, 0.03);
  barGroup.rotation.x = 0.44;
  forkRake.add(barGroup);

  const mainBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.82, 8), frameMat);
  mainBar.rotation.z = Math.PI / 2;
  barGroup.add(mainBar);

  const barPad = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 8), strapMat);
  barPad.rotation.z = Math.PI / 2;
  barPad.position.set(0, 0.02, -0.02);
  barGroup.add(barPad);

  for (const hx of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 8), tireMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(hx * 0.36, 0.01, 0.02);
    barGroup.add(grip);

    // Protective olive handguard scoop
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.095, 0.065), oliveMat);
    guard.position.set(hx * 0.34, 0.015, -0.055);
    guard.rotation.y = hx * -0.18;
    barGroup.add(guard);

    // Compact mirror stalk
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 5), frameMat);
    stalk.position.set(hx * 0.28, 0.09, -0.01);
    stalk.rotation.z = hx * -0.25;
    barGroup.add(stalk);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.018), frameMat);
    mirror.position.set(hx * 0.31, 0.165, -0.01);
    barGroup.add(mirror);
  }

  // ===== Main Chassis, Cradle Frame & Aluminum Engine =====
  // Spine & cradle tubes
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.92), frameMat);
  spine.position.set(0, 0.88, -0.08);
  spine.rotation.x = 0.14;
  bodyGroup.add(spine);

  const downTube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.64, 6), frameMat);
  downTube.position.set(0, 0.65, -0.34);
  downTube.rotation.x = -0.32;
  bodyGroup.add(downTube);

  // Protective side crash-bar cage on both sides
  for (const sx of [-1, 1]) {
    const outerBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.44, 6), frameMat);
    outerBar.position.set(sx * 0.21, 0.69, -0.16);
    outerBar.rotation.x = 0.35;
    bodyGroup.add(outerBar);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.38), frameMat);
    topBar.position.set(sx * 0.21, 0.84, -0.22);
    bodyGroup.add(topBar);
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.34), frameMat);
    botBar.position.set(sx * 0.2, 0.56, -0.16);
    bodyGroup.add(botBar);
    // Footpeg
    const peg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.045), aluminumMat);
    peg.position.set(sx * 0.21, 0.38, 0.12);
    bodyGroup.add(peg);
  }

  // Aluminum engine crankcase & finned cylinder head
  const crankcase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.36), aluminumMat);
  crankcase.position.set(0, 0.48, -0.02);
  crankcase.castShadow = true;
  bodyGroup.add(crankcase);

  const clutchCover = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.31, 12), aluminumMat);
  clutchCover.rotation.z = Math.PI / 2;
  clutchCover.position.set(0, 0.46, 0.0);
  bodyGroup.add(clutchCover);

  const cylinder = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), frameMat);
  cylinder.position.set(0, 0.68, -0.08);
  cylinder.rotation.x = -0.16;
  bodyGroup.add(cylinder);

  // Perforated aluminum skid plate under engine
  const skidPlate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.028, 0.42), tanGaiterMat);
  skidPlate.position.set(0, 0.33, -0.12);
  skidPlate.rotation.x = -0.22;
  bodyGroup.add(skidPlate);

  // Rear aluminum swingarm connected to rear wheel axle
  for (const sx of [-0.115, 0.115]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.068, 0.68), tanGaiterMat);
    arm.position.set(sx, wheelRadius - 0.01, 0.39);
    arm.rotation.x = 0.08;
    bodyGroup.add(arm);
  }

  // Sculpted matte olive-drab fuel tank + shrouds + black fuel cap
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.56), oliveMat);
  tank.position.set(0, 0.99, -0.2);
  tank.rotation.x = 0.2;
  tank.castShadow = true;
  bodyGroup.add(tank);

  for (const sx of [-1, 1]) {
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.36), oliveMat);
    shroud.position.set(sx * 0.18, 0.91, -0.24);
    shroud.rotation.set(0.32, sx * -0.12, 0);
    bodyGroup.add(shroud);
    // Strapped tie-down webbing across tank shroud
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.036, 0.16), strapMat);
    strap.position.set(sx * 0.18, 0.99, -0.2);
    strap.rotation.x = 0.52;
    bodyGroup.add(strap);
  }

  const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.036, 10), frameMat);
  fuelCap.position.set(0, 1.15, -0.27);
  bodyGroup.add(fuelCap);

  // Airbox / side battery panel under seat
  const airbox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.34), frameMat);
  airbox.position.set(0, 0.72, 0.26);
  bodyGroup.add(airbox);

  // Ribbed sand-tan dual-sport seat
  const seatFront = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.44), seatMat);
  seatFront.position.set(0, 0.91, 0.12);
  seatFront.rotation.x = 0.12;
  seatFront.castShadow = true;
  bodyGroup.add(seatFront);

  const seatRear = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.11, 0.42), seatMat);
  seatRear.position.set(0, 0.94, 0.49);
  seatRear.rotation.x = -0.06;
  seatRear.castShadow = true;
  bodyGroup.add(seatRear);

  // High upswept matte black exhaust muffler (right side) + header pipe
  const header = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.56, 8), headerMat);
  header.position.set(0.15, 0.61, 0.08);
  header.rotation.x = 1.18;
  bodyGroup.add(header);

  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.44, 10), exhaustMat);
  muffler.position.set(0.18, 0.81, 0.59);
  muffler.rotation.x = 1.24;
  muffler.castShadow = true;
  bodyGroup.add(muffler);

  const mufflerTip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.056, 0.07, 10), frameMat);
  mufflerTip.position.set(0.18, 0.87, 0.81);
  mufflerTip.rotation.x = 1.24;
  bodyGroup.add(mufflerTip);

  // Rear subframe + olive tail fender + red brake lamp + black license plate bracket
  const tailFender = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.36), oliveMat);
  tailFender.position.set(0, 0.93, 0.88);
  tailFender.rotation.x = -0.1;
  bodyGroup.add(tailFender);

  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.045, 0.03), brakeLightMat);
  tailLight.position.set(0, 0.92, 1.07);
  bodyGroup.add(tailLight);

  const plateBracket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.018), frameMat);
  plateBracket.position.set(0, 0.85, 1.09);
  plateBracket.rotation.x = 0.55;
  bodyGroup.add(plateBracket);

  // Black tubular rear luggage rack
  for (const sx of [-0.145, 0.145]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.42), frameMat);
    rail.position.set(sx, 0.99, 0.77);
    bodyGroup.add(rail);
  }
  const backRail = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.02, 0.02), frameMat);
  backRail.position.set(0, 0.99, 0.98);
  bodyGroup.add(backRail);

  // Rear strapped matte olive canvas gear bag + rolled tool mat on top of rack
  const topBag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.19), oliveBagMat);
  topBag.position.set(0, 1.055, 0.86);
  topBag.castShadow = true;
  bodyGroup.add(topBag);

  const topRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.24, 8), oliveBagMat);
  topRoll.rotation.z = Math.PI / 2;
  topRoll.position.set(0, 1.03, 0.72);
  bodyGroup.add(topRoll);

  for (const sx of [-0.06, 0.06]) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.13, 0.21), strapMat);
    st.position.set(sx, 1.055, 0.86);
    bodyGroup.add(st);
  }

  // Strapped olive canvas side saddle pouches
  for (const sx of [-1, 1]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.19, 0.18), oliveBagMat);
    pouch.position.set(sx * 0.2, 0.76, 0.46);
    pouch.rotation.z = sx * 0.08;
    pouch.castShadow = true;
    bodyGroup.add(pouch);
    const pStrap = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.2, 0.024), strapMat);
    pStrap.position.set(sx * 0.2, 0.76, 0.46);
    bodyGroup.add(pStrap);
  }

  // Grounded soft contact shadow blob directly under both tires
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 64;
  shCanvas.height = 128;
  const sctx = shCanvas.getContext('2d')!;
  const sg = sctx.createRadialGradient(32, 64, 6, 32, 64, 54);
  sg.addColorStop(0, 'rgba(20,16,10,0.62)');
  sg.addColorStop(1, 'rgba(20,16,10,0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 64, 128);
  const shTex = new THREE.CanvasTexture(shCanvas);
  const shMat = new THREE.MeshBasicMaterial({
    map: shTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.55), shMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  return {
    group,
    bodyGroup,
    frontLeftPivot,
    frontRightPivot,
    wheels: [frontWheel, rearWheel],
    headlightMats: [headlightMat],
    headlightCones: [headlightCone],
    brakeLightMats: [brakeLightMat],
    reverseLightMats: [],
    markerLightMats: [],
    wheelRadius,
    wheelPositions: {
      fl: { lx: -0.22, lz: frontZ },
      fr: { lx: 0.22, lz: frontZ },
      rl: { lx: -0.22, lz: rearZ },
      rr: { lx: 0.22, lz: rearZ },
    },
    isTracked: false,
    trackWidth: 0.16,
  };
}
