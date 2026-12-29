import * as THREE from 'three';

/**
 * Pure procedural CanvasTextures dedicated to the 10-panel tactical armored 4x4 MRAP
 * (zero external PNG/JPG assets). Covers exterior bolted desert-tan armor, diamond floor plate,
 * tire knobby sidewall/tread, cockpit speedometer/tachometer/fuel-temp dials, Arabic nav monitor,
 * radio comms faceplate, and live digital odometer display.
 */

export interface MrapTextureBundle {
  armorTanMap: THREE.CanvasTexture;
  armorEnemyMap: THREE.CanvasTexture;
  armorBumpMap: THREE.CanvasTexture;
  diamondFloorMap: THREE.CanvasTexture;
  tireKnobbyBump: THREE.CanvasTexture;
  speedDialMap: THREE.CanvasTexture;
  rpmDialMap: THREE.CanvasTexture;
  auxDialMap: THREE.CanvasTexture;
  navScreenMap: THREE.CanvasTexture;
  radioFaceMap: THREE.CanvasTexture;
  firstAidMap: THREE.CanvasTexture;
  odometerCanvas: HTMLCanvasElement;
  odometerCtx: CanvasRenderingContext2D;
  odometerMap: THREE.CanvasTexture;
  updateOdometer: (speedKmh: number, totalKm: number, gearLabel: string, is4wd: boolean) => void;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function makeTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function drawArmorPanel(
  baseHex: string,
  darkHex: string,
  lightHex: string,
  dustHex: string,
): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle matte grain & desert dust gradient
  for (let i = 0; i < 420; i++) {
    const x = (i * 137) % 512;
    const y = (i * 251) % 512;
    const r = 6 + (i % 18);
    ctx.fillStyle = i % 3 === 0 ? dustHex : i % 2 === 0 ? 'rgba(0,0,0,0.035)' : 'rgba(255,248,225,0.03)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Armor panel seams
  ctx.strokeStyle = darkHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 492);
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.stroke();

  // Rivets / bolt heads along seams
  for (let p = 24; p < 500; p += 32) {
    for (const [rx, ry] of [
      [p, 22],
      [p, 244],
      [p, 268],
      [p, 490],
      [22, p],
      [244, p],
      [268, p],
      [490, p],
    ]) {
      ctx.fillStyle = darkHex;
      ctx.beginPath();
      ctx.arc(rx, ry, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lightHex;
      ctx.beginPath();
      ctx.arc(rx - 1.1, ry - 1.1, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return c;
}

function drawArmorBump(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#383838';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 492);
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.stroke();
  for (let p = 24; p < 500; p += 32) {
    for (const [rx, ry] of [
      [p, 22],
      [p, 244],
      [p, 268],
      [p, 490],
      [22, p],
      [244, p],
      [268, p],
      [490, p],
    ]) {
      ctx.fillStyle = '#e5e5e5';
      ctx.beginPath();
      ctx.arc(rx, ry, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return c;
}

function drawDiamondFloor(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#2c2b27';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      ctx.save();
      ctx.translate(x + 16, y + 16);
      ctx.rotate(((x + y) / 32) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4);
      ctx.fillStyle = '#525049';
      ctx.fillRect(-10, -2.6, 20, 5.2);
      ctx.fillStyle = '#737066';
      ctx.fillRect(-8, -1.6, 16, 1.5);
      ctx.restore();
    }
  }
  return c;
}

function drawKnobbyTireBump(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#303030';
  ctx.fillRect(0, 0, 256, 512);
  // 4 rows of staggered aggressive mud-terrain knobby lugs matching panel 10
  for (let row = 0; row < 16; row++) {
    const y = row * 32;
    const alt = row % 2 === 0 ? 0 : 12;
    // Left shoulder lug
    ctx.fillStyle = '#dcdcdc';
    ctx.beginPath();
    ctx.roundRect(8, y + 3, 46, 22, 5);
    ctx.fill();
    // Left-center lug
    ctx.beginPath();
    ctx.roundRect(66, y + ((alt + 2) % 24), 50, 20, 5);
    ctx.fill();
    // Right-center lug
    ctx.beginPath();
    ctx.roundRect(140, y + (((12 - alt) + 2) % 24), 50, 20, 5);
    ctx.fill();
    // Right shoulder lug
    ctx.beginPath();
    ctx.roundRect(202, y + 5, 46, 22, 5);
    ctx.fill();
    // Center rib groove
    ctx.fillStyle = '#181818';
    ctx.fillRect(122, y, 12, 32);
  }
  return c;
}

function drawCircularGauge(
  titleAr: string,
  unitAr: string,
  maxVal: number,
  majorStep: number,
  minorCount: number,
  redlineFrom?: number,
): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 256);
  const cx = 128;
  const cy = 128;
  const r = 114;

  // Dark matte bezel background
  const bg = ctx.createRadialGradient(cx, cy - 22, 16, cx, cy, r + 10);
  bg.addColorStop(0, '#1f262c');
  bg.addColorStop(0.85, '#0d1115');
  bg.addColorStop(1, '#050708');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, 126, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#606870';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  // Sweep from 135° (bottom-left) clockwise to 405° (bottom-right) => 270° span
  const startDeg = 135;
  const spanDeg = 270;
  const degToRad = Math.PI / 180;

  if (redlineFrom !== undefined) {
    const t0 = redlineFrom / maxVal;
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 12, (startDeg + t0 * spanDeg) * degToRad, (startDeg + spanDeg) * degToRad);
    ctx.stroke();
  }

  // Minor ticks
  const totalMinor = Math.round((maxVal / majorStep) * minorCount);
  for (let i = 0; i <= totalMinor; i++) {
    const t = i / totalMinor;
    const ang = (startDeg + t * spanDeg) * degToRad;
    const isMajor = i % minorCount === 0;
    const rOuter = r - 8;
    const rInner = isMajor ? r - 24 : r - 15;
    ctx.strokeStyle = redlineFrom !== undefined && t * maxVal >= redlineFrom ? '#f87171' : isMajor ? '#eef6f8' : '#7f929b';
    ctx.lineWidth = isMajor ? 3.5 : 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * rInner, cy + Math.sin(ang) * rInner);
    ctx.lineTo(cx + Math.cos(ang) * rOuter, cy + Math.sin(ang) * rOuter);
    ctx.stroke();
  }

  // Numeric labels
  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = '#d9ecee';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let v = 0; v <= maxVal; v += majorStep) {
    const t = v / maxVal;
    const ang = (startDeg + t * spanDeg) * degToRad;
    const rl = r - 40;
    ctx.fillText(String(v), cx + Math.cos(ang) * rl, cy + Math.sin(ang) * rl);
  }

  // Arabic labels
  ctx.direction = 'rtl';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillStyle = '#22c5a6';
  ctx.fillText(titleAr, cx, cy + 44);
  ctx.font = 'bold 16px sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(unitAr, cx, cy + 68);
  ctx.direction = 'ltr';

  // Center pivot ring
  ctx.fillStyle = '#2f353b';
  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

function drawAuxDial(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#10161b';
  ctx.beginPath();
  ctx.arc(64, 64, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#606870';
  ctx.lineWidth = 3;
  ctx.stroke();

  const start = (145 * Math.PI) / 180;
  const end = (395 * Math.PI) / 180;
  for (let i = 0; i <= 8; i++) {
    const a = start + (i / 8) * (end - start);
    ctx.strokeStyle = i >= 6 ? '#f59e0b' : '#cbd5e1';
    ctx.lineWidth = i % 2 === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
    ctx.lineTo(64 + Math.cos(a) * 55, 64 + Math.sin(a) * 55);
    ctx.stroke();
  }
  ctx.direction = 'rtl';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('وقود / حرارة', 64, 96);
  ctx.direction = 'ltr';
  return c;
}

function drawNavScreen(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(384, 256);
  // Tactical olive-emerald digital terrain screen matching panel 8 center monitor
  ctx.fillStyle = '#162822';
  ctx.fillRect(0, 0, 384, 256);

  // Subtle topographic grid + contour ovals
  ctx.strokeStyle = 'rgba(46, 204, 152, 0.22)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 384; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(384, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(229, 184, 105, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(192, 134, 122, 68, -0.18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(192, 134, 68, 36, -0.18, 0, Math.PI * 2);
  ctx.stroke();

  // Highway & cyan tactical route
  ctx.strokeStyle = '#d4b46c';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(12, 132);
  ctx.lineTo(372, 132);
  ctx.stroke();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(96, 168);
  ctx.lineTo(192, 132);
  ctx.lineTo(298, 92);
  ctx.stroke();
  ctx.setLineDash([]);

  // Vehicle cyan arrow in center
  ctx.fillStyle = '#22f2d2';
  ctx.beginPath();
  ctx.moveTo(192, 114);
  ctx.lineTo(205, 146);
  ctx.lineTo(192, 138);
  ctx.lineTo(179, 146);
  ctx.closePath();
  ctx.fill();

  // Top & bottom Arabic nav bar
  ctx.fillStyle = 'rgba(8, 18, 16, 0.88)';
  ctx.fillRect(0, 0, 384, 34);
  ctx.fillRect(0, 222, 384, 34);
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('القضارف · الملاحة التكتيكية', 192, 23);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#5eead4';
  ctx.fillText('شمال  ·  شرق  ·  غرب  ·  ١٢٠ كم²', 192, 245);
  ctx.direction = 'ltr';
  return c;
}

function drawRadioFace(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 192);
  ctx.fillStyle = '#181c1e';
  ctx.fillRect(0, 0, 256, 192);
  // LCD green backlit frequency bar
  ctx.fillStyle = '#133a27';
  ctx.fillRect(16, 16, 160, 44);
  ctx.strokeStyle = '#38c77f';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, 160, 44);
  ctx.fillStyle = '#6dffb3';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('VHF 148.50', 26, 46);
  // Knobs
  for (const ky of [38, 108]) {
    ctx.fillStyle = '#3b4045';
    ctx.beginPath();
    ctx.arc(216, ky, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9aa3aa';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(216, ky);
    ctx.lineTo(216, ky - 16);
    ctx.stroke();
  }
  // Keypad grid
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = r === 0 && col === 3 ? '#d97706' : '#2d3338';
      ctx.fillRect(18 + col * 40, 78 + r * 32, 32, 24);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(26 + col * 40, 88 + r * 32, 16, 3);
    }
  }
  return c;
}

function drawFirstAid(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#fef2f2';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 116, 116);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(48, 22, 32, 84);
  ctx.fillRect(22, 48, 84, 32);
  return c;
}

export function createMrapTextureBundle(anisotropy = 4): MrapTextureBundle {
  const disposables: THREE.CanvasTexture[] = [];
  const reg = (t: THREE.CanvasTexture) => {
    disposables.push(t);
    return t;
  };

  const armorTanMap = reg(
    makeTex(drawArmorPanel('#baa57d', '#4c4230', '#dfd2b3', 'rgba(182,154,108,0.08)'), true, 1, 1, anisotropy),
  );
  const armorEnemyMap = reg(
    makeTex(drawArmorPanel('#786c57', '#352f25', '#9c8f78', 'rgba(110,80,62,0.12)'), true, 1, 1, anisotropy),
  );
  const armorBumpMap = reg(makeTex(drawArmorBump(), false, 1, 1, anisotropy));
  const diamondFloorMap = reg(makeTex(drawDiamondFloor(), true, 3, 3, anisotropy));
  const tireKnobbyBump = reg(makeTex(drawKnobbyTireBump(), false, 1, 1, anisotropy));
  const speedDialMap = reg(makeTex(drawCircularGauge('السرعة', 'كم/س', 160, 20, 2, 140), true, 1, 1, anisotropy));
  const rpmDialMap = reg(makeTex(drawCircularGauge('المحرك', 'دورة×١٠٠٠', 6, 1, 4, 5), true, 1, 1, anisotropy));
  const auxDialMap = reg(makeTex(drawAuxDial(), true, 1, 1, anisotropy));
  const navScreenMap = reg(makeTex(drawNavScreen(), true, 1, 1, anisotropy));
  const radioFaceMap = reg(makeTex(drawRadioFace(), true, 1, 1, anisotropy));
  const firstAidMap = reg(makeTex(drawFirstAid(), true, 1, 1, 2));

  const [odometerCanvas, odometerCtx] = makeCanvas(256, 72);
  const odometerMap = reg(makeTex(odometerCanvas, true, 1, 1, 2));

  let lastOdoKey = '';
  const updateOdometer = (speedKmh: number, totalKm: number, gearLabel: string, is4wd: boolean) => {
    const spd = Math.round(Math.max(0, speedKmh));
    const kmStr = totalKm.toFixed(1);
    const key = `${spd}|${kmStr}|${gearLabel}|${is4wd ? 1 : 0}`;
    if (key === lastOdoKey) return;
    lastOdoKey = key;

    odometerCtx.fillStyle = '#071c1b';
    odometerCtx.fillRect(0, 0, 256, 72);
    odometerCtx.strokeStyle = '#22c5a6';
    odometerCtx.lineWidth = 3;
    odometerCtx.strokeRect(2, 2, 252, 68);

    odometerCtx.fillStyle = '#5eead4';
    odometerCtx.font = 'bold 34px monospace';
    odometerCtx.textAlign = 'left';
    odometerCtx.fillText(String(spd).padStart(3, ' '), 12, 42);
    odometerCtx.font = 'bold 14px sans-serif';
    odometerCtx.direction = 'rtl';
    odometerCtx.fillText('كم/س', 120, 40);
    odometerCtx.fillStyle = '#fbbf24';
    odometerCtx.textAlign = 'right';
    odometerCtx.fillText(is4wd ? '٤×٤' : 'دفع خلفي', 244, 26);
    odometerCtx.direction = 'ltr';

    odometerCtx.fillStyle = '#94f2e2';
    odometerCtx.font = 'bold 16px sans-serif';
    odometerCtx.textAlign = 'right';
    odometerCtx.direction = 'rtl';
    odometerCtx.fillText(`${kmStr} كم`, 244, 58);

    odometerCtx.fillStyle = gearLabel === 'R' ? '#fb7185' : '#34d399';
    odometerCtx.font = 'bold 16px sans-serif';
    odometerCtx.textAlign = 'left';
    odometerCtx.fillText(gearLabel === 'R' ? 'ترس: R' : `ترس: ${gearLabel}`, 14, 60);
    odometerCtx.direction = 'ltr';

    odometerMap.needsUpdate = true;
  };

  updateOdometer(0, 12.4, 'D1', true);

  return {
    armorTanMap,
    armorEnemyMap,
    armorBumpMap,
    diamondFloorMap,
    tireKnobbyBump,
    speedDialMap,
    rpmDialMap,
    auxDialMap,
    navScreenMap,
    radioFaceMap,
    firstAidMap,
    odometerCanvas,
    odometerCtx,
    odometerMap,
    updateOdometer,
    dispose: () => {
      for (const t of disposables) t.dispose();
    },
  };
}
