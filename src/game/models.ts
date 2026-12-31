import * as THREE from 'three';
import { Faction, WeaponId } from './worldLayout';
import { createArabicSignTexture, ProceduralTexturePack } from './textures';
import { buildTacticalMrapVehicle, disposeSharedMrapTextures } from './mrapModel';

export { disposeSharedMrapTextures };

export function createContactShadow(
  texPack: ProceduralTexturePack,
  width: number,
  depth: number,
  opacity = 0.48,
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: texPack.contactShadowMap,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.04;
  return mesh;
}

export type VolumetricKind = 'lamp' | 'flood' | 'searchlight' | 'skylight';

export interface VolumetricConeOptions {
  fresnelPower?: number;
  verticalPower?: number;
  dustStrength?: number;
  maxDist?: number;
  kind?: VolumetricKind;
}

export function createVolumetricCone(
  colorHex: number,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  opacity = 0.22,
  options: VolumetricConeOptions = {},
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 24, 1, true);
  geo.translate(0, -height / 2, 0);
  const kind: VolumetricKind = options.kind ?? 'lamp';
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uTodOpacity: { value: 1.0 },
      uTime: { value: 0.0 },
      uFogDensity: { value: 0.00046 },
      uFresnelPower: { value: options.fresnelPower ?? 1.55 },
      uVerticalPower: { value: options.verticalPower ?? 1.35 },
      uDustStrength: { value: options.dustStrength ?? 0.32 },
      uMaxDist: { value: options.maxDist ?? 520.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying float vCamDist;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        vCamDist = length(mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTodOpacity;
      uniform float uTime;
      uniform float uFogDensity;
      uniform float uFresnelPower;
      uniform float uVerticalPower;
      uniform float uDustStrength;
      uniform float uMaxDist;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying float vCamDist;

      float vHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float vNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(vHash(i), vHash(i + vec2(1.0, 0.0)), u.x),
          mix(vHash(i + vec2(0.0, 1.0)), vHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        // Soft top feather under fixture and smooth atmospheric fade toward the ground/tip
        float topFade = smoothstep(1.0, 0.84, vUv.y);
        float bottomFade = smoothstep(0.0, 0.22, vUv.y);
        float vertical = pow(smoothstep(0.0, 0.94, vUv.y), uVerticalPower) * topFade * bottomFade;

        // Smooth Fresnel edge attenuation so cone sides dissolve smoothly into air
        float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float fresnel = pow(clamp(ndv, 0.0, 1.0), uFresnelPower);

        // Subtle drifting desert dust wisps scattering inside the light shaft
        vec2 wispUv1 = vec2(vUv.x * 5.0 + uTime * 0.045, vUv.y * 3.8 + uTime * 0.08);
        vec2 wispUv2 = vec2(vUv.x * 9.0 - uTime * 0.03, vUv.y * 6.2 + uTime * 0.05);
        float dust = 0.72 + uDustStrength * (vNoise(wispUv1) * 0.65 + vNoise(wispUv2) * 0.35 - 0.35);

        // Atmospheric distance fog fade so distant beams never pierce horizon haze unnaturally
        float fogFade = exp(-pow(vCamDist * uFogDensity * 1.15, 2.0));
        float distFade = smoothstep(uMaxDist, uMaxDist * 0.42, vCamDist);
        float nearFade = smoothstep(0.8, 3.0, vCamDist);

        float alpha = vertical * fresnel * dust * uOpacity * uTodOpacity * fogFade * distFade * nearFade;
        vec3 col = uColor * (0.95 + vertical * 0.62);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.72));
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 6;
  mesh.userData.volumetricCone = true;
  mesh.userData.volumetricKind = kind;
  mesh.userData.volumetricBaseOpacity = opacity;
  return mesh;
}

export function createArabicSignboard(
  textAr: string,
  texPack: ProceduralTexturePack,
  options: {
    width?: number;
    height?: number;
    bg?: string;
    fg?: string;
    border?: string;
    accent?: string;
    subTextAr?: string;
    doubleSided?: boolean;
    emissiveIntensity?: number;
  } = {},
): THREE.Group {
  const w = options.width ?? 6.5;
  const h = options.height ?? 2.0;
  const cacheKey = `${textAr}|${options.bg ?? ''}|${options.accent ?? ''}|${options.subTextAr ?? ''}`;
  let entry = texPack.signCache.get(cacheKey);
  if (!entry) {
    entry = createArabicSignTexture(textAr, {
      bg: options.bg,
      fg: options.fg,
      border: options.border,
      accent: options.accent,
      subTextAr: options.subTextAr,
    });
    texPack.signCache.set(cacheKey, entry);
  }

  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x262624,
    roughness: 0.55,
    metalness: 0.75,
  });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, h + 0.24, 0.22), frameMat);
  group.add(frame);

  const faceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: entry.map,
    emissive: 0xffffff,
    emissiveMap: entry.emissiveMap,
    emissiveIntensity: options.emissiveIntensity ?? 1.95,
    roughness: 0.42,
    metalness: 0.15,
    toneMapped: false,
  });

  // Upright, non-mirrored plane facing +Z
  const front = new THREE.Mesh(new THREE.PlaneGeometry(w, h), faceMat);
  front.position.z = 0.125;
  group.add(front);

  if (options.doubleSided) {
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), faceMat);
    back.position.z = -0.125;
    back.rotation.y = Math.PI;
    group.add(back);
  }

  return group;
}

/** Multi-part sculpted Fighter Jet (swept delta wings, twin tails, canopy, intakes, afterburner) */
export function buildFighterJet(texPack: ProceduralTexturePack, faction: Faction): {
  group: THREE.Group;
  afterburner: THREE.Mesh;
} {
  const group = new THREE.Group();
  const hullMap = faction === 'enemy' ? texPack.militaryEnemyMap : texPack.militaryDesertMap;
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: faction === 'enemy' ? 0x6c6564 : 0x7b8288,
    map: hullMap,
    bumpMap: texPack.metalBump,
    bumpScale: 0.03,
    roughness: 0.42,
    metalness: 0.62,
    clearcoat: 0.28,
    clearcoatRoughness: 0.35,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x22262b,
    roughness: 0.34,
    metalness: 0.85,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: faction === 'enemy' ? 0xef4444 : 0x22c5a6,
    emissive: faction === 'enemy' ? 0x881818 : 0x0b5848,
    emissiveIntensity: 0.7,
    roughness: 0.35,
    metalness: 0.3,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e3547,
    roughness: 0.1,
    metalness: 0.25,
    transparent: true,
    opacity: 0.68,
    clearcoat: 1.0,
  });

  // Fuselage nose -> tail along -Z (forward)
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.95, 5.2, 12), hullMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 1.85, -7.2);
  nose.castShadow = true;
  group.add(nose);

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 11.2, 14), hullMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.scale.set(1.25, 1.0, 0.78);
  fuselage.position.set(0, 1.85, 0.5);
  fuselage.castShadow = true;
  group.add(fuselage);

  // Side intake ducts
  for (const sx of [-1.22, 1.22]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.82, 4.6), hullMat);
    intake.position.set(sx, 1.65, -1.8);
    intake.castShadow = true;
    group.add(intake);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.66, 0.35), darkMetal);
    lip.position.set(sx, 1.65, -4.05);
    group.add(lip);
  }

  // Swept Delta Wings
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.8, -3.2);
  wingShape.lineTo(6.4, 2.2);
  wingShape.lineTo(6.4, 3.3);
  wingShape.lineTo(0.8, 3.8);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1 });
  wingGeo.rotateX(Math.PI / 2);

  const rightWing = new THREE.Mesh(wingGeo, hullMat);
  rightWing.position.set(0, 1.82, 0.2);
  rightWing.castShadow = true;
  group.add(rightWing);

  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  group.add(leftWing);

  // Wingtip faction stripes & missile rails
  for (const sx of [-6.25, 6.25]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.6, 8), darkMetal);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(sx, 1.72, 2.2);
    group.add(rail);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 1.1), accentMat);
    tip.position.set(sx, 1.84, 2.7);
    group.add(tip);
  }

  // Dual vertical stabilizers (angled tail fins)
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.55, 2.8), hullMat);
    fin.position.set(side * 1.18, 3.05, 4.9);
    fin.rotation.z = side * -0.26;
    fin.castShadow = true;
    group.add(fin);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 1.2), accentMat);
    badge.position.set(side * 1.32, 3.55, 4.9);
    badge.rotation.z = side * -0.26;
    group.add(badge);
  }

  // Bubble cockpit canopy
  const canopy = new THREE.Mesh(new THREE.CapsuleGeometry(0.68, 2.6, 8, 12), canopyMat);
  canopy.rotation.x = Math.PI / 2;
  canopy.scale.set(0.95, 1.0, 0.72);
  canopy.position.set(0, 2.62, -3.1);
  group.add(canopy);

  // Exhaust nozzles + glowing afterburner plume
  for (const sx of [-0.58, 0.58]) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.36, 1.2, 12), darkMetal);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(sx, 1.82, 6.4);
    group.add(nozzle);
  }
  const abMat = new THREE.MeshBasicMaterial({
    color: 0xffaa33,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const afterburner = new THREE.Mesh(new THREE.ConeGeometry(0.68, 5.2, 12), abMat);
  afterburner.rotation.x = Math.PI / 2;
  afterburner.position.set(0, 1.82, 9.4);
  afterburner.visible = false;
  group.add(afterburner);

  // Landing gear struts & tires (grounded y = 0)
  for (const [gx, gz] of [
    [0, -4.6],
    [-1.7, 1.4],
    [1.7, 1.4],
  ]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.45, 8), darkMetal);
    strut.position.set(gx, 0.85, gz);
    group.add(strut);
    const wheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12),
      new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.9 }),
    );
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(gx, 0.36, gz);
    group.add(wheel);
  }

  group.add(createContactShadow(texPack, 13, 17, 0.5));
  return { group, afterburner };
}

/** Subdivided animated cloth shader flag mounted on a stepped pedestal pole */
export function buildAnimatedFlagpole(
  texPack: ProceduralTexturePack,
  faction: Faction,
): { group: THREE.Group; shaderMaterial: THREE.ShaderMaterial } {
  const group = new THREE.Group();
  const baseConcMat = new THREE.MeshStandardMaterial({
    color: 0x8d8476,
    map: texPack.concreteMap,
    bumpMap: texPack.concreteBump,
    bumpScale: 0.04,
    roughness: 0.88,
  });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2a2f34, roughness: 0.42, metalness: 0.78 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xd0d4d8, roughness: 0.26, metalness: 0.88 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xe2b354, roughness: 0.22, metalness: 0.9 });

  // Stepped octagonal concrete pedestal base
  const plinth1 = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, 0.42, 8), baseConcMat);
  plinth1.position.y = 0.21;
  plinth1.receiveShadow = true;
  plinth1.castShadow = true;
  group.add(plinth1);

  const plinth2 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.68, 8), baseConcMat);
  plinth2.position.y = 0.76;
  plinth2.castShadow = true;
  group.add(plinth2);

  // Anchor collar & gusset plates
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.14, 12), darkMetal);
  flange.position.y = 1.16;
  group.add(flange);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.65, 0.34), darkMetal);
    fin.position.set(Math.sin(a) * 0.28, 1.46, Math.cos(a) * 0.28);
    fin.rotation.y = a;
    group.add(fin);
  }

  // Tapered brushed metallic flagpole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.145, 14.4, 12), poleMat);
  pole.position.y = 8.3;
  pole.castShadow = true;
  group.add(pole);

  // Decorative collar rings + halyard cleat + pulley bracket
  for (const ry of [3.2, 7.6, 12.6, 15.2]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.115 + (1 - ry / 16) * 0.03, 0.028, 6, 12), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    group.add(ring);
  }
  const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.24), darkMetal);
  cleat.position.set(0.16, 2.35, 0);
  group.add(cleat);
  const halyard = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 12.8, 4), new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.9 }));
  halyard.position.set(0.17, 8.75, 0);
  group.add(halyard);

  // Top gold finial orb & collar
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), brassMat);
  finial.position.y = 15.65;
  group.add(finial);

  // Subdivided cloth flag (hoist pinned rigidly at x = 0, ripples travel to x = 4.6)
  const flagW = 4.6;
  const flagH = 2.65;
  const flagGeo = new THREE.PlaneGeometry(flagW, flagH, 28, 16);
  flagGeo.translate(flagW / 2, 0, 0);

  const flagTex = faction === 'enemy' ? texPack.enemyFlagMap : texPack.friendlyFlagMap;
  const shaderMaterial = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: flagTex },
      uSunDir: { value: new THREE.Vector3(-0.7, 0.35, 0.6).normalize() },
      uFogColor: { value: new THREE.Color(0xcf9460) },
      uFogDensity: { value: 0.00052 },
      uAmbientTint: { value: new THREE.Color(0xffffff) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying float vFogDepth;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float pin = smoothstep(0.0, 0.14, uv.x);
        float flutter = pow(uv.x, 1.15);
        float w1 = sin(pos.x * 1.9 - uTime * 4.4 + pos.y * 0.7) * 0.36;
        float w2 = sin(pos.x * 4.2 - uTime * 7.6 - pos.y * 1.4) * 0.13;
        float w3 = cos(pos.x * 7.5 - uTime * 10.5 + pos.y * 2.1) * 0.04;
        pos.z += (w1 + w2 + w3) * pin * (0.45 + flutter * 0.75);
        // Subtle gravity droop & vertical billow along fly end
        pos.y -= flutter * flutter * 0.34;
        pos.y += sin(pos.x * 2.4 - uTime * 3.8) * 0.09 * flutter;

        // Approximate analytical wave slope for crisp fabric shading
        float dzdx = (cos(pos.x * 1.9 - uTime * 4.4 + pos.y * 0.7) * 0.68 +
                      cos(pos.x * 4.2 - uTime * 7.6 - pos.y * 1.4) * 0.54) * pin;
        vec3 localN = normalize(vec3(-dzdx * 0.75, 0.06, 1.0));
        vNormal = normalize(normalMatrix * localN);

        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uAmbientTint;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying float vFogDepth;
      void main() {
        vec4 tex = texture2D(uMap, vUv);
        vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
        float diff = max(dot(n, normalize(uSunDir)), 0.0);
        // Translucent backlight sheen through cloth
        float backLight = max(dot(-n, normalize(uSunDir)), 0.0) * 0.35;
        vec3 lit = tex.rgb * (0.55 + diff * 0.68 + backLight) * uAmbientTint;
        // Soft crease darkening near hoist seam
        lit *= mix(0.86, 1.0, smoothstep(0.0, 0.25, vUv.x));
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        gl_FragColor = vec4(mix(lit, uFogColor, clamp(fogFactor, 0.0, 1.0)), 1.0);
      }
    `,
  });

  const flagMesh = new THREE.Mesh(flagGeo, shaderMaterial);
  flagMesh.position.set(0.09, 13.85, 0);
  group.add(flagMesh);

  group.add(createContactShadow(texPack, 4.8, 4.8, 0.62));
  return { group, shaderMaterial };
}

/** Multi-part Main Battle Tank with rounded cast turret, ERA blocks, stowage & detailed running gear */
export function buildTank(texPack: ProceduralTexturePack, faction: Faction): THREE.Group {
  const group = new THREE.Group();
  const camo = faction === 'enemy' ? texPack.militaryEnemyMap : texPack.militaryOliveMap;
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: camo,
    bumpMap: texPack.armorBump,
    bumpScale: 0.045,
    roughnessMap: texPack.armorRoughness,
    roughness: 0.78,
    metalnessMap: texPack.armorMetalness,
    metalness: 0.72,
  });
  const darkRubber = new THREE.MeshStandardMaterial({ color: 0x1a1917, roughness: 0.94, metalness: 0.08 });
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x3c4146,
    roughnessMap: texPack.weaponSteelRoughness,
    roughness: 0.44,
    metalness: 0.78,
  });
  const tarpMat = new THREE.MeshStandardMaterial({ color: faction === 'enemy' ? 0x5c4740 : 0x7b7152, roughness: 0.92 });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: faction === 'enemy' ? 0xef4444 : 0x22c5a6,
    emissive: faction === 'enemy' ? 0x7a1212 : 0x0a4f41,
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });

  // Sculpted lower hull profile (beveled ExtrudeGeometry)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-3.6, 0.52);
  hullShape.lineTo(-2.75, 1.38);
  hullShape.lineTo(2.95, 1.38);
  hullShape.lineTo(3.45, 0.92);
  hullShape.lineTo(3.25, 0.46);
  hullShape.lineTo(-3.15, 0.46);
  hullShape.closePath();
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 3.16,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  hullGeo.center();
  hullGeo.rotateY(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, armorMat);
  hull.position.set(0, 0.98, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // Explosive Reactive Armor (ERA) bricks on front glacis & driver hatch
  for (let i = -2; i <= 2; i++) {
    const era = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.62), armorMat);
    era.position.set(i * 0.58, 1.18, -3.12);
    era.rotation.x = 0.62;
    group.add(era);
  }
  const driverHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.1, 10), gunMat);
  driverHatch.position.set(0.0, 1.48, -2.15);
  group.add(driverHatch);

  // Rear engine deck louver grilles + twin exhaust pipes
  const grille = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 1.55), gunMat);
  grille.position.set(0, 1.49, 2.15);
  group.add(grille);
  for (const sx of [-0.95, 0.95]) {
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.72, 10), gunMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(sx, 1.05, 3.55);
    group.add(exhaust);
  }

  // Headlight brush guards + HDR glowing lamps
  const headMat = new THREE.MeshStandardMaterial({
    color: 0x222018,
    emissive: 0xffeeb5,
    emissiveIntensity: 2.6,
    roughness: 0.15,
    metalness: 0.1,
    toneMapped: false,
  });
  for (const sx of [-1.25, 1.25]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.12), headMat);
    lamp.position.set(sx, 1.38, -2.95);
    group.add(lamp);
  }

  // Tracks, drive sprockets, idlers, 6 detailed road wheels with recessed hubs & segmented skirts
  for (const side of [-1, 1]) {
    const sx = side * 1.72;
    const track = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.88, 6.75), darkRubber);
    track.position.set(sx, 0.45, 0);
    track.castShadow = true;
    group.add(track);
    const fenderTop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 6.95), armorMat);
    fenderTop.position.set(sx, 0.96, 0);
    group.add(fenderTop);
    for (let s = 0; s < 4; s++) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 1.56), armorMat);
      skirt.position.set(side * 2.12, 1.02, -2.42 + s * 1.62);
      skirt.castShadow = true;
      group.add(skirt);
    }
    // 6 road wheels + front idler + rear drive sprocket
    for (let w = 0; w < 6; w++) {
      const wz = -2.4 + w * 0.96;
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.78, 16), darkRubber);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx, 0.42, wz);
      group.add(wheel);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.84, 10), gunMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(sx, 0.42, wz);
      group.add(hub);
    }
    for (const ez of [-3.04, 3.04]) {
      const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.76, 12), gunMat);
      sprocket.rotation.z = Math.PI / 2;
      sprocket.position.set(sx, 0.62, ez);
      group.add(sprocket);
    }
  }

  // Independent 360° Turret Pivot + Elevating 120mm Cannon Pivot
  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, 0, 0.12);
  group.add(turretPivot);

  const turretCore = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.72, 0.92, 12), armorMat);
  turretCore.scale.set(0.95, 1.0, 1.28);
  turretCore.position.set(0, 1.94, 0);
  turretCore.castShadow = true;
  turretPivot.add(turretCore);

  const turretCap = new THREE.Mesh(new THREE.SphereGeometry(1.36, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.46), armorMat);
  turretCap.scale.set(0.94, 0.38, 1.22);
  turretCap.position.set(0, 2.34, 0);
  turretCap.castShadow = true;
  turretPivot.add(turretCap);

  // Sloped armored front cheeks & rounded gun mantlet
  const mantlet = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.18, 12), gunMat);
  mantlet.rotation.z = Math.PI / 2;
  mantlet.position.set(0, 1.98, -2.0);
  turretPivot.add(mantlet);

  // Smoke grenade launcher pods on both turret cheeks
  for (const side of [-1, 1]) {
    for (let g = 0; g < 3; g++) {
      const launcher = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.46, 8), gunMat);
      launcher.position.set(side * (1.26 + g * 0.09), 1.96 + g * 0.06, -1.3 + g * 0.14);
      launcher.rotation.set(-0.9, 0, side * -0.4);
      turretPivot.add(launcher);
    }
  }

  // Rear bustle stowage cage, rolled tarp, and spare road wheel
  const bustle = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.68, 1.25), armorMat);
  bustle.position.set(0, 1.98, 1.93);
  turretPivot.add(bustle);
  const tarpRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.75, 12), tarpMat);
  tarpRoll.rotation.z = Math.PI / 2;
  tarpRoll.position.set(0, 2.32, 2.43);
  turretPivot.add(tarpRoll);
  const stowCrate = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.38, 0.56), new THREE.MeshStandardMaterial({ color: 0x5c6844, roughness: 0.85 }));
  stowCrate.position.set(-0.55, 2.48, 1.73);
  turretPivot.add(stowCrate);

  // Faction emblem strip
  const badge = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.14, 0.55), stripeMat);
  badge.position.set(0, 2.02, 0.06);
  turretPivot.add(badge);

  // Elevating 120mm cannon barrel pivot (supports pitch elevation + recoil kickback!)
  const cannonPivot = new THREE.Group();
  cannonPivot.position.set(0, 1.98, -2.0);
  turretPivot.add(cannonPivot);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.145, 5.4, 14), gunMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0, -2.27);
  barrel.castShadow = true;
  cannonPivot.add(barrel);
  const fume = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.05, 14), armorMat);
  fume.rotation.x = Math.PI / 2;
  fume.position.set(0, 0, -1.32);
  cannonPivot.add(fume);
  const muzzleRef = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.08), gunMat);
  muzzleRef.position.set(0, 0.18, -4.84);
  cannonPivot.add(muzzleRef);

  // Commander cupola + gunner sight + pintle MG + whip antennas
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.32, 14), gunMat);
  cupola.position.set(0.62, 2.66, 0.13);
  turretPivot.add(cupola);
  const pintleMg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.15, 8), gunMat);
  pintleMg.rotation.x = Math.PI / 2;
  pintleMg.position.set(0.62, 2.95, -0.47);
  turretPivot.add(pintleMg);
  const thermalSight = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.52), gunMat);
  thermalSight.position.set(-0.62, 2.58, -0.9);
  turretPivot.add(thermalSight);
  for (const ax of [-0.95, 0.95]) {
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 2.8, 5), gunMat);
    antenna.position.set(ax, 3.7, 1.73);
    turretPivot.add(antenna);
  }

  // Independent LEFT & RIGHT scrolling track textures (counter-rotate during neutral pivots!)
  const makeTrackTex = () => {
    const t = texPack.tankTrackMap.clone();
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 5);
    t.needsUpdate = true;
    return t;
  };
  const trackLeftTex = makeTrackTex();
  const trackRightTex = makeTrackTex();
  const trackLeftMat = new THREE.MeshStandardMaterial({ color: 0xc2b6a6, map: trackLeftTex, roughness: 0.78, metalness: 0.44 });
  const trackRightMat = new THREE.MeshStandardMaterial({ color: 0xc2b6a6, map: trackRightTex, roughness: 0.78, metalness: 0.44 });

  // Replace flat rubber blocks with scrolling cleat-tread continuous track bands + return rollers
  const roadWheels: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const sx = side * 1.72;
    const trackShape = new THREE.Shape();
    trackShape.moveTo(-2.78, 0.0);
    trackShape.lineTo(2.78, 0.0);
    trackShape.lineTo(3.42, 0.54);
    trackShape.lineTo(3.42, 0.92);
    trackShape.lineTo(-3.42, 0.92);
    trackShape.lineTo(-3.42, 0.54);
    trackShape.closePath();
    const trackGeo = new THREE.ExtrudeGeometry(trackShape, { depth: 0.78, bevelEnabled: false });
    trackGeo.rotateY(Math.PI / 2);
    trackGeo.translate(-0.39, 0, 0);
    const pos = trackGeo.attributes.position as THREE.BufferAttribute;
    const uv = trackGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, 0.22 + ((pos.getX(i) + 0.39) / 0.78) * 0.56, (pos.getZ(i) + pos.getY(i)) * 0.42);
    }
    const trackBand = new THREE.Mesh(trackGeo, side < 0 ? trackLeftMat : trackRightMat);
    trackBand.position.set(sx, 0.02, 0);
    trackBand.castShadow = true;
    group.add(trackBand);

    // Exhaust soot decals on rear deck flanks
    const soot = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 1.35),
      new THREE.MeshBasicMaterial({
        map: texPack.contactShadowMap,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    soot.rotation.x = -Math.PI / 2;
    soot.position.set(side * 0.95, 1.54, 2.72);
    group.add(soot);

    // Track return rollers (upper inside track run)
    for (const rz of [-1.75, 0, 1.75]) {
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.52, 10), gunMat);
      roller.rotation.z = Math.PI / 2;
      roller.position.set(sx, 0.82, rz);
      group.add(roller);
      roadWheels.push(roller);
    }

    // Collect tight per-track contact shadow hugging ground (y = 0.014)
    const trShadow = createContactShadow(texPack, 1.55, 7.6, 0.62);
    trShadow.position.set(sx, 0.014, 0);
    group.add(trShadow);
  }

  // Register spinning road wheel/hub children from existing tank geometry
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.CylinderGeometry) {
      const r = obj.geometry.parameters.radiusTop;
      if (Math.abs(r - 0.39) < 0.02 || Math.abs(r - 0.34) < 0.02 || Math.abs(r - 0.2) < 0.02) {
        roadWheels.push(obj);
      }
    }
  });

  // Hide the old flat black rubber box tracks so scrolling cleat track bands shine
  for (const ch of [...group.children]) {
    if (ch instanceof THREE.Mesh && ch.material === darkRubber && ch.geometry instanceof THREE.BoxGeometry) {
      ch.visible = false;
    }
  }

  // Store independent scrolling track textures, turret/cannon pivots & wheel list for drivable tank rigs
  group.userData.trackLeftTex = trackLeftTex;
  group.userData.trackRightTex = trackRightTex;
  group.userData.turretPivot = turretPivot;
  group.userData.cannonPivot = cannonPivot;
  group.userData.roadWheels = roadWheels;
  group.userData.wheelRadius = 0.39;
  group.add(createContactShadow(texPack, 5.4, 9.6, 0.58));
  return group;
}

/** Build a Tank wrapped inside a full VehicleRig so it drives with scrolling tracks, exact 4-corner grounding & desert tracks */
export function buildTankRig(texPack: ProceduralTexturePack, faction: Faction): VehicleRig {
  const tankGroup = buildTank(texPack, faction);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.add(tankGroup);
  root.add(bodyGroup);

  const trackLeftTex = tankGroup.userData.trackLeftTex as THREE.CanvasTexture | undefined;
  const trackRightTex = tankGroup.userData.trackRightTex as THREE.CanvasTexture | undefined;
  const turretPivot = tankGroup.userData.turretPivot as THREE.Group | undefined;
  const cannonPivot = tankGroup.userData.cannonPivot as THREE.Group | undefined;
  const roadWheels = (tankGroup.userData.roadWheels as THREE.Object3D[] | undefined) ?? [];

  const dummyFL = new THREE.Group();
  const dummyFR = new THREE.Group();
  root.add(dummyFL, dummyFR);

  const headMat = new THREE.MeshStandardMaterial({
    color: 0x222018,
    emissive: 0xffeeb5,
    emissiveIntensity: 2.2,
    roughness: 0.15,
    toneMapped: false,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x2a0808,
    emissive: 0xff2b2b,
    emissiveIntensity: 1.0,
    roughness: 0.25,
    toneMapped: false,
  });
  const revMat = new THREE.MeshStandardMaterial({
    color: 0x282828,
    emissive: 0xf6f7fb,
    emissiveIntensity: 0.0,
    roughness: 0.2,
    toneMapped: false,
  });
  for (const sx of [-1.15, 1.15]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), brakeMat);
    tl.position.set(sx, 1.15, 3.45);
    bodyGroup.add(tl);
    const rl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.08), revMat);
    rl.position.set(sx * 0.8, 1.15, 3.45);
    bodyGroup.add(rl);
  }

  return {
    group: root,
    bodyGroup,
    frontLeftPivot: dummyFL,
    frontRightPivot: dummyFR,
    wheels: roadWheels,
    headlightMats: [headMat],
    headlightCones: [],
    brakeLightMats: [brakeMat],
    reverseLightMats: [revMat],
    markerLightMats: [],
    wheelRadius: 0.39,
    wheelPositions: {
      fl: { lx: -1.72, lz: -2.4 },
      fr: { lx: 1.72, lz: -2.4 },
      rl: { lx: -1.72, lz: 2.4 },
      rr: { lx: 1.72, lz: 2.4 },
    },
    trackTextures: [trackLeftTex, trackRightTex].filter((t): t is THREE.CanvasTexture => Boolean(t)),
    trackLeftTex,
    trackRightTex,
    turretPivot,
    cannonPivot,
    isTracked: true,
    trackWidth: 0.68,
  };
}

/** Multi-part Self-Propelled Artillery Howitzer or MLRS Rocket Launcher */
export function buildArtillery(
  texPack: ProceduralTexturePack,
  faction: Faction,
  type: 'howitzer' | 'mlrs',
): THREE.Group {
  const group = new THREE.Group();
  const camo = faction === 'enemy' ? texPack.militaryEnemyMap : texPack.militaryDesertMap;
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: camo,
    roughness: 0.65,
    metalness: 0.38,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x2b2d2b, roughness: 0.38, metalness: 0.78 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.15, 7.6), bodyMat);
  chassis.position.set(0, 1.05, 0);
  chassis.castShadow = true;
  group.add(chassis);

  // Tracks/wheels
  for (const sx of [-1.62, 1.62]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.85, 7.4), metalMat);
    base.position.set(sx, 0.44, 0);
    group.add(base);
  }
  // Hydraulic rear stabilizer spades
  for (const sx of [-1.2, 1.2]) {
    const spade = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.95, 0.9), metalMat);
    spade.position.set(sx, 0.55, 4.15);
    spade.rotation.x = -0.35;
    group.add(spade);
  }

  if (type === 'howitzer') {
    const turret = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.65, 3.8), bodyMat);
    turret.position.set(0, 2.38, 1.1);
    turret.castShadow = true;
    group.add(turret);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 7.4, 12), metalMat);
    barrel.position.set(0, 4.1, -3.1);
    barrel.rotation.x = 1.02;
    barrel.castShadow = true;
    group.add(barrel);
  } else {
    // MLRS Cab + elevated 12-tube rocket launcher pod
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.55, 2.4), bodyMat);
    cab.position.set(0, 2.32, -2.35);
    cab.castShadow = true;
    group.add(cab);
    const pod = new THREE.Group();
    pod.position.set(0, 2.6, 1.4);
    pod.rotation.x = 0.52;
    const casing = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.4, 4.2), bodyMat);
    casing.castShadow = true;
    pod.add(casing);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 4.32, 8), metalMat);
        tube.rotation.x = Math.PI / 2;
        tube.position.set(-0.9 + c * 0.6, -0.28 + r * 0.56, 0);
        pod.add(tube);
      }
    }
    group.add(pod);
  }

  group.add(createContactShadow(texPack, 5.2, 9.6, 0.5));
  return group;
}

export interface VehicleCockpitRig {
  steeringWheelPivot: THREE.Group;
  speedNeedlePivot: THREE.Group;
  rpmNeedlePivot: THREE.Group;
  fuelNeedlePivot: THREE.Group;
  tempNeedlePivot: THREE.Group;
  gearLeverPivot: THREE.Group;
  transferLeverPivot: THREE.Group;
  wipers: THREE.Object3D[];
  driverEyeLocal: THREE.Vector3;
  lookTargetLocal: THREE.Vector3;
  odometerTotalKm: number;
  updateCockpit: (
    speedKmh: number,
    rpm01: number,
    gearMode: 'D' | 'R' | 'N',
    autoGear: number,
    driveMode: 'rwd' | '4wd',
    steerAngleRad: number,
    elapsedSec: number,
    distanceDeltaKm: number,
  ) => void;
}

export type VehicleSoundProfile = 'varta' | 'mrap' | 'zaaz' | 'landcruiser' | 'pickup' | 'truck' | 'tank' | 'bike';

export interface VehicleRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  frontLeftPivot: THREE.Group;
  frontRightPivot: THREE.Group;
  wheels: THREE.Object3D[];
  headlightMats: THREE.MeshStandardMaterial[];
  headlightCones: THREE.Mesh[];
  brakeLightMats: THREE.MeshStandardMaterial[];
  reverseLightMats: THREE.MeshStandardMaterial[];
  markerLightMats: THREE.MeshStandardMaterial[];
  wheelRadius: number;
  wheelPositions: {
    fl: { lx: number; lz: number };
    fr: { lx: number; lz: number };
    rl: { lx: number; lz: number };
    rr: { lx: number; lz: number };
  };
  trackTextures?: THREE.CanvasTexture[];
  trackLeftTex?: THREE.CanvasTexture;
  trackRightTex?: THREE.CanvasTexture;
  turretPivot?: THREE.Group;
  cannonPivot?: THREE.Group;
  isTracked?: boolean;
  trackWidth?: number;
  cockpit?: VehicleCockpitRig;
  /** True when the vehicle uses its own real 3D GLB interior (hides fake cockpit overlay) */
  hasNativeInterior?: boolean;
  /** Exact driver eye camera offset in vehicle-local space for original 1st-person interior view */
  driverEyeLocal?: { x: number; y: number; z: number };
  /** Real original steering wheel pivot extracted from the model GLB */
  steeringWheelPivot?: THREE.Object3D;
  steeringWheelAxis?: 'z' | 'y';
  nativeSteerMultiplier?: number;
  /** Unique synthesized engine sound profile per vehicle */
  soundProfile?: VehicleSoundProfile;
}

function buildDetailedWheel(
  radius: number,
  width: number,
  tireMat: THREE.MeshStandardMaterial,
  rimMat: THREE.MeshStandardMaterial,
  metalMat: THREE.MeshStandardMaterial,
  caliperMat: THREE.MeshStandardMaterial,
  isLeft: boolean,
): THREE.Group {
  const spinGroup = new THREE.Group();

  // Tire tread outer ring
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 24), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  tire.receiveShadow = true;
  spinGroup.add(tire);

  // Sidewall shoulder bevel rings
  const sideSign = isLeft ? -1 : 1;
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.78, radius * 0.14, 8, 22), tireMat);
    wall.rotation.y = Math.PI / 2;
    wall.position.x = s * (width * 0.42);
    spinGroup.add(wall);
  }

  // Deep alloy barrel
  const rimR = radius * 0.56;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, width * 0.86, 18), metalMat);
  barrel.rotation.z = Math.PI / 2;
  spinGroup.add(barrel);

  // Inner brake disc & caliper (visible between alloy spokes)
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, 0.06, 16), rimMat);
  disc.rotation.z = Math.PI / 2;
  disc.position.x = sideSign * width * 0.18;
  spinGroup.add(disc);
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.11, rimR * 0.46, rimR * 0.34), caliperMat);
  caliper.position.set(sideSign * width * 0.22, rimR * 0.36, -rimR * 0.34);
  spinGroup.add(caliper);

  // 6-spoke alloy face
  const spokeOffset = sideSign * (width * 0.42);
  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.94, radius * 0.055, 6, 18), rimMat);
  rimRing.rotation.y = Math.PI / 2;
  rimRing.position.x = spokeOffset;
  spinGroup.add(rimRing);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.065, rimR * 0.92, 0.08), rimMat);
    spoke.position.set(spokeOffset, Math.cos(angle) * rimR * 0.46, Math.sin(angle) * rimR * 0.46);
    spoke.rotation.x = angle;
    spinGroup.add(spoke);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.24, rimR * 0.26, width * 0.18, 10), metalMat);
  hub.rotation.z = Math.PI / 2;
  hub.position.x = spokeOffset + sideSign * 0.03;
  spinGroup.add(hub);
  // 6 heavy armored wheel lug nuts around hub
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.035, radius * 0.035, 0.06, 6), rimMat);
    nut.rotation.z = Math.PI / 2;
    nut.position.set(spokeOffset + sideSign * 0.055, Math.cos(a) * rimR * 0.36, Math.sin(a) * rimR * 0.36);
    spinGroup.add(nut);
  }

  return spinGroup;
}

function buildCabInterior(
  bodyGroup: THREE.Group,
  width: number,
  cabCenterZ: number,
  floorY: number,
  hasRearBench: boolean,
  dashMat: THREE.MeshStandardMaterial,
  seatMat: THREE.MeshStandardMaterial,
  metalMat: THREE.MeshStandardMaterial,
): void {
  // Floor pan
  const floor = new THREE.Mesh(new THREE.BoxGeometry(width - 0.16, 0.08, hasRearBench ? 2.15 : 1.35), dashMat);
  floor.position.set(0, floorY, cabCenterZ);
  bodyGroup.add(floor);

  // Dashboard cowl + glovebox + glowing instrument cluster
  const dashZ = cabCenterZ - (hasRearBench ? 0.88 : 0.48);
  const dash = new THREE.Mesh(new THREE.BoxGeometry(width - 0.18, 0.42, 0.56), dashMat);
  dash.position.set(0, floorY + 0.72, dashZ);
  bodyGroup.add(dash);

  const gaugeCluster = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.16),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  gaugeCluster.position.set(-width * 0.24, floorY + 0.78, dashZ + 0.29);
  bodyGroup.add(gaugeCluster);

  // Steering column & tilted wheel (left-hand drive)
  const steerX = -width * 0.24;
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.42, 8), metalMat);
  col.position.set(steerX, floorY + 0.72, dashZ + 0.4);
  col.rotation.x = Math.PI * 0.34;
  bodyGroup.add(col);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.026, 8, 18), dashMat);
  wheel.position.set(steerX, floorY + 0.8, dashZ + 0.54);
  wheel.rotation.x = -0.52;
  bodyGroup.add(wheel);

  // Center console & gear shifter
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 1.05), dashMat);
  consoleBox.position.set(0, floorY + 0.28, dashZ + 0.65);
  bodyGroup.add(consoleBox);
  const shifter = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 6), metalMat);
  shifter.position.set(0, floorY + 0.54, dashZ + 0.55);
  bodyGroup.add(shifter);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), dashMat);
  knob.position.set(0, floorY + 0.68, dashZ + 0.55);
  bodyGroup.add(knob);

  // Front bucket seats with headrests
  for (const sx of [-width * 0.24, width * 0.24]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.52), seatMat);
    base.position.set(sx, floorY + 0.28, dashZ + 0.68);
    bodyGroup.add(base);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.64, 0.14), seatMat);
    back.position.set(sx, floorY + 0.62, dashZ + 0.92);
    back.rotation.x = -0.14;
    bodyGroup.add(back);
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.12), seatMat);
    headrest.position.set(sx, floorY + 1.04, dashZ + 0.98);
    bodyGroup.add(headrest);
  }

  // Rear bench seat
  if (hasRearBench) {
    const rearBase = new THREE.Mesh(new THREE.BoxGeometry(width - 0.34, 0.18, 0.54), seatMat);
    rearBase.position.set(0, floorY + 0.3, cabCenterZ + 0.72);
    bodyGroup.add(rearBase);
    const rearBack = new THREE.Mesh(new THREE.BoxGeometry(width - 0.34, 0.62, 0.14), seatMat);
    rearBack.position.set(0, floorY + 0.62, cabCenterZ + 0.98);
    rearBack.rotation.x = -0.1;
    bodyGroup.add(rearBack);
  }
}

function createVehicleLightsAndCones(
  bodyGroup: THREE.Group,
  headPositions: [number, number, number][],
  markerPositions: [number, number, number][],
  brakePositions: [number, number, number][],
  reversePositions: [number, number, number][],
): {
  headlightMats: THREE.MeshStandardMaterial[];
  headlightCones: THREE.Mesh[];
  brakeLightMats: THREE.MeshStandardMaterial[];
  reverseLightMats: THREE.MeshStandardMaterial[];
  markerLightMats: THREE.MeshStandardMaterial[];
} {
  const headMat = new THREE.MeshStandardMaterial({
    color: 0x262218,
    emissive: 0xfff0c4,
    emissiveIntensity: 2.4,
    roughness: 0.14,
    metalness: 0.1,
    toneMapped: false,
  });
  const markerMat = new THREE.MeshStandardMaterial({
    color: 0x331d04,
    emissive: 0xff8c1a,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    toneMapped: false,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x2a0606,
    emissive: 0xff2424,
    emissiveIntensity: 1.15, // bumps to 3.4 strictly when braking
    roughness: 0.18,
    toneMapped: false,
  });
  const reverseMat = new THREE.MeshStandardMaterial({
    color: 0x22262c,
    emissive: 0xeef6ff,
    emissiveIntensity: 0.0, // bumps to 2.9 strictly when gearMode === 'R'
    roughness: 0.16,
    toneMapped: false,
  });

  const headlightCones: THREE.Mesh[] = [];
  for (const [hx, hy, hz] of headPositions) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headMat);
    lens.position.set(hx, hy, hz);
    bodyGroup.add(lens);
    const cone = createVolumetricCone(0xffe9b5, 0.18, 2.2, 11.5, 0.14, {
      kind: 'lamp',
      fresnelPower: 2.1,
      verticalPower: 1.65,
      dustStrength: 0.28,
      maxDist: 280,
    });
    cone.rotation.x = Math.PI * 0.5 - 0.11;
    cone.position.set(hx, hy - 0.05, hz - 0.12);
    cone.visible = false; // Engine enables cleanly at dusk/night
    bodyGroup.add(cone);
    headlightCones.push(cone);
  }
  for (const [mx, my, mz] of markerPositions) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.07), markerMat);
    m.position.set(mx, my, mz);
    bodyGroup.add(m);
  }
  for (const [bx, by, bz] of brakePositions) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.08), brakeMat);
    b.position.set(bx, by, bz);
    bodyGroup.add(b);
  }
  for (const [rx, ry, rz] of reversePositions) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.08), reverseMat);
    r.position.set(rx, ry, rz);
    bodyGroup.add(r);
  }

  return {
    headlightMats: [headMat],
    headlightCones,
    brakeLightMats: [brakeMat],
    reverseLightMats: [reverseMat],
    markerLightMats: [markerMat],
  };
}

function makeVehicleMaterials(texPack: ProceduralTexturePack, faction: Faction) {
  const camo = faction === 'enemy' ? texPack.militaryEnemyMap : texPack.militaryDesertMap;
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: camo,
    bumpMap: texPack.armorBump,
    bumpScale: 0.024,
    roughnessMap: texPack.armorRoughness,
    roughness: 0.56,
    metalnessMap: texPack.armorMetalness,
    metalness: 0.62,
    clearcoat: 0.34,
    clearcoatRoughness: 0.28,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x162b3a,
    roughness: 0.06,
    metalness: 0.32,
    transparent: true,
    opacity: 0.56,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x191817,
    bumpMap: texPack.tireTreadBump,
    bumpScale: 0.045,
    roughness: 0.92,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xadb5bd,
    roughnessMap: texPack.weaponSteelRoughness,
    roughness: 0.32,
    metalness: 0.82,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x3b4047,
    roughnessMap: texPack.weaponSteelRoughness,
    roughness: 0.46,
    metalness: 0.78,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: faction === 'enemy' ? 0xc0392b : 0xd97706,
    roughness: 0.42,
    metalness: 0.55,
  });
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.82, metalness: 0.12 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x38342d, roughness: 0.88, metalness: 0.05 });
  const plateMat = new THREE.MeshStandardMaterial({
    map: faction === 'enemy' ? texPack.plateEnemyMap : texPack.plateFriendlyMap,
    roughness: 0.38,
    metalness: 0.25,
  });
  return { bodyMat, glassMat, tireMat, rimMat, metalMat, caliperMat, dashMat, seatMat, plateMat };
}

/** High-detail Multi-Part Tactical Armored 4x4 MRAP matching the 10-panel reference sheet */
export function buildTacticalVehicle(texPack: ProceduralTexturePack, faction: Faction): VehicleRig {
  return buildTacticalMrapVehicle(texPack, faction, createVehicleLightsAndCones);
}

/** Legacy helper preserved cleanly for reference only */
function _unusedLegacyBody(texPack: ProceduralTexturePack, faction: Faction) {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const m = makeVehicleMaterials(texPack, faction);
  const jerryMat = new THREE.MeshStandardMaterial({
    color: faction === 'enemy' ? 0x6b2020 : 0x9b2c2c,
    roughness: 0.55,
    metalness: 0.3,
  });
  const tarpMat = new THREE.MeshStandardMaterial({ color: 0x6c6349, roughness: 0.92 });
  const exhaustMat = new THREE.MeshStandardMaterial({ color: 0x56504b, roughness: 0.55, metalness: 0.78 });

  // Heavy lower chassis rails & wheel wells
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.28, 4.95), m.metalMat);
  chassis.position.set(0, 0.58, 0);
  bodyGroup.add(chassis);

  // Sculpted sloped armored hood (ExtrudeGeometry)
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(0, 0);
  hoodShape.lineTo(1.88, 0);
  hoodShape.lineTo(1.88, 0.72);
  hoodShape.lineTo(0.18, 0.82);
  hoodShape.lineTo(0, 0.62);
  hoodShape.closePath();
  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, { depth: 2.02, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
  hoodGeo.translate(-0.94, 0, -1.01);
  hoodGeo.rotateY(Math.PI / 2);
  const hoodMesh = new THREE.Mesh(hoodGeo, m.bodyMat);
  hoodMesh.position.set(0, 0.68, -1.58);
  hoodMesh.castShadow = true;
  hoodMesh.receiveShadow = true;
  bodyGroup.add(hoodMesh);

  // Hood intake scoop
  const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.84), m.metalMat);
  scoop.position.set(0, 1.5, -1.48);
  bodyGroup.add(scoop);

  // Mid lower body tub & door seams + handles + fuel cap
  const bodyTub = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.72, 3.45), m.bodyMat);
  bodyTub.position.set(0, 1.04, 0.92);
  bodyTub.castShadow = true;
  bodyTub.receiveShadow = true;
  bodyGroup.add(bodyTub);

  for (const sx of [-1.12, 1.12]) {
    for (const sz of [-0.62, 0.25, 1.02]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.68, 0.025), m.metalMat);
      seam.position.set(sx, 1.04, sz);
      bodyGroup.add(seam);
    }
    for (const hz of [-0.1, 0.72]) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.16), m.metalMat);
      handle.position.set(sx, 1.24, hz);
      bodyGroup.add(handle);
    }
    // Side step running board & mud flaps
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 2.2), m.metalMat);
    step.position.set(sx * 1.03, 0.56, -0.2);
    bodyGroup.add(step);
    const mudRear = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.04), m.tireMat);
    mudRear.position.set(sx * 1.02, 0.48, 2.15);
    bodyGroup.add(mudRear);
    // Side mirrors
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.04), m.metalMat);
    mirrorArm.position.set(sx * 1.08, 1.66, -1.04);
    bodyGroup.add(mirrorArm);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.09), m.metalMat);
    mirror.position.set(sx * 1.18, 1.72, -1.04);
    bodyGroup.add(mirror);
  }
  const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 10), m.metalMat);
  fuelCap.rotation.z = Math.PI / 2;
  fuelCap.position.set(1.13, 1.22, 1.72);
  bodyGroup.add(fuelCap);

  // Visible interior inside cabin
  buildCabInterior(bodyGroup, 1.98, 0.05, 0.92, true, m.dashMat, m.seatMat, m.metalMat);

  // Cab roof & structural A/B/C pillars framing clear tinted windows
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.14, 2.48), m.bodyMat);
  roofCap.position.set(0, 2.34, -0.02);
  roofCap.castShadow = true;
  bodyGroup.add(roofCap);

  // Pillars
  for (const sx of [-0.98, 0.98]) {
    // Sloped A-pillar
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.02, 0.11), m.bodyMat);
    aPillar.position.set(sx, 1.88, -1.26);
    aPillar.rotation.x = 0.34;
    bodyGroup.add(aPillar);
    // B-pillar
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.92, 0.12), m.bodyMat);
    bPillar.position.set(sx, 1.86, -0.08);
    bodyGroup.add(bPillar);
    // C-pillar
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.92, 0.18), m.bodyMat);
    cPillar.position.set(sx, 1.86, 1.12);
    bodyGroup.add(cPillar);
  }

  // Clear tinted cabin glass (windshield, 4 side panes, rear pane)
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 0.88), m.glassMat);
  windshield.position.set(0, 1.88, -1.25);
  windshield.rotation.x = -Math.PI * 0.5 + 1.24;
  bodyGroup.add(windshield);
  for (const sx of [-0.99, 0.99]) {
    for (const wz of [-0.66, 0.5]) {
      const sidePane = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.72), m.glassMat);
      sidePane.position.set(sx, 1.86, wz);
      sidePane.rotation.y = sx < 0 ? -Math.PI / 2 : Math.PI / 2;
      bodyGroup.add(sidePane);
    }
  }
  const rearPane = new THREE.Mesh(new THREE.PlaneGeometry(1.82, 0.72), m.glassMat);
  rearPane.position.set(0, 1.86, 1.14);
  bodyGroup.add(rearPane);

  // Roof hatch, rack, LED light bar, rolled tarp, revolving shielded turret + HMG, low-profile jerry cans
  const roofRack = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.08, 1.75), m.metalMat);
  roofRack.position.set(0, 2.48, 0.05);
  bodyGroup.add(roofRack);
  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, 2.52, -0.02);
  const turretRing = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.14, 16), m.metalMat);
  turretPivot.add(turretRing);
  // Angled gun shield armor plates flanking the .50 cal HMG
  const shieldFront = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.07), m.bodyMat);
  shieldFront.position.set(0, 0.34, -0.42);
  turretPivot.add(shieldFront);
  for (const sx of [-0.42, 0.42]) {
    const shieldSide = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, 0.44), m.bodyMat);
    shieldSide.position.set(sx, 0.32, -0.2);
    shieldSide.rotation.y = sx < 0 ? 0.35 : -0.35;
    turretPivot.add(shieldSide);
  }
  const hmgRec = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.58), m.metalMat);
  hmgRec.position.set(0, 0.42, -0.26);
  turretPivot.add(hmgRec);
  const hmgAmmo = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.26), new THREE.MeshStandardMaterial({ color: 0x4b5332, roughness: 0.78 }));
  hmgAmmo.position.set(-0.2, 0.4, -0.24);
  turretPivot.add(hmgAmmo);
  const hmgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 1.24, 8), m.metalMat);
  hmgBarrel.rotation.x = Math.PI / 2;
  hmgBarrel.position.set(0, 0.44, -0.96);
  turretPivot.add(hmgBarrel);
  bodyGroup.add(turretPivot);

  const lightBarFrame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.1, 0.14), m.metalMat);
  lightBarFrame.position.set(0, 2.52, -0.98);
  bodyGroup.add(lightBarFrame);
  const tarp = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 1.38, 12), tarpMat);
  tarp.rotation.z = Math.PI / 2;
  tarp.position.set(0, 2.6, 0.76);
  bodyGroup.add(tarp);
  // Tucked flat olive/dark-steel jerry cans strapped cleanly to rear cargo wall
  for (const jx of [-0.66, 0.66]) {
    const jcan = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.18), jerryMat);
    jcan.position.set(jx, 2.22, 1.16);
    bodyGroup.add(jcan);
  }
  // V-hull angled lower armor skirts beneath chassis + rear tow hitch
  for (const side of [-1, 1]) {
    const vSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 2.5), m.metalMat);
    vSkirt.position.set(side * 0.62, 0.56, 0.0);
    vSkirt.rotation.z = side * 0.36;
    bodyGroup.add(vSkirt);
  }
  const towHitch = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.28), m.metalMat);
  towHitch.position.set(0, 0.54, 2.8);
  bodyGroup.add(towHitch);

  // Heavy steel front bullbar bumper, winch, tow hooks, slatted grille
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.34, 0.4), m.metalMat);
  frontBumper.position.set(0, 0.72, -2.56);
  bodyGroup.add(frontBumper);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.28, 0.28), m.metalMat);
  rearBumper.position.set(0, 0.7, 2.68);
  bodyGroup.add(rearBumper);
  const winch = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.58, 10), m.rimMat);
  winch.rotation.z = Math.PI / 2;
  winch.position.set(0, 0.78, -2.74);
  bodyGroup.add(winch);
  const bullbar = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.46, 0.08), m.metalMat);
  bullbar.position.set(0, 1.12, -2.68);
  bodyGroup.add(bullbar);
  for (const tx of [-0.65, 0.65]) {
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 12), m.caliperMat);
    hook.position.set(tx, 0.66, -2.76);
    bodyGroup.add(hook);
  }
  // Slatted front radiator grille
  const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.42, 0.06), m.dashMat);
  grilleBg.position.set(0, 1.06, -2.5);
  bodyGroup.add(grilleBg);
  for (let i = 0; i < 6; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.08), m.metalMat);
    slat.position.set(-0.48 + i * 0.19, 1.06, -2.52);
    bodyGroup.add(slat);
  }

  // Arabic/Sudanese front & rear license plates
  const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.2), m.plateMat);
  fPlate.position.set(0, 0.72, -2.77);
  fPlate.rotation.y = Math.PI;
  bodyGroup.add(fPlate);
  const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.2), m.plateMat);
  rPlate.position.set(-0.66, 1.02, 2.67);
  bodyGroup.add(rPlate);

  // Rear tailgate spare tire, exhaust pipe & whip antenna
  const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.26, 18), m.tireMat);
  spare.rotation.x = Math.PI / 2;
  spare.position.set(0.2, 1.18, 2.74);
  bodyGroup.add(spare);
  const spareRim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.28, 12), m.rimMat);
  spareRim.rotation.x = Math.PI / 2;
  spareRim.position.set(0.2, 1.18, 2.74);
  bodyGroup.add(spareRim);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.75, 8), exhaustMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(-0.76, 0.52, 2.58);
  bodyGroup.add(exhaust);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 2.35, 5), m.metalMat);
  antenna.position.set(-0.92, 3.38, 1.05);
  bodyGroup.add(antenna);

  // Rear cargo rails & flared wheel arches
  for (const sx of [-1.04, 1.04]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 1.48), m.bodyMat);
    rail.position.set(sx, 1.54, 1.92);
    bodyGroup.add(rail);
  }
  for (const [wx, wz] of [
    [-1.14, -1.58],
    [1.14, -1.58],
    [-1.14, 1.58],
    [1.14, 1.58],
  ]) {
    const flare = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 1.16), m.metalMat);
    flare.position.set(wx * 0.99, 1.0, wz);
    bodyGroup.add(flare);
  }

  // Dynamic lights
  const lights = createVehicleLightsAndCones(
    bodyGroup,
    [[-0.86, 1.1, -2.51], [0.86, 1.1, -2.51]],
    [[-1.08, 1.08, -2.49], [1.08, 1.08, -2.49], [-1.06, 2.48, 0.9], [1.06, 2.48, 0.9]],
    [[-0.92, 1.16, 2.66], [0.92, 1.16, 2.66]],
    [[-0.92, 0.98, 2.66], [0.92, 0.98, 2.66]],
  );

  // Heavy oversized MRAP 4-wheel rig synced strictly to ground y = 0 (radius = 0.56)
  const wheelR = 0.56;
  const wheelW = 0.4;
  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-1.16, wheelR, -1.58);
  const flWheel = buildDetailedWheel(wheelR, wheelW, m.tireMat, m.rimMat, m.metalMat, m.caliperMat, true);
  frontLeftPivot.add(flWheel);
  group.add(frontLeftPivot);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(1.16, wheelR, -1.58);
  const frWheel = buildDetailedWheel(wheelR, wheelW, m.tireMat, m.rimMat, m.metalMat, m.caliperMat, false);
  frontRightPivot.add(frWheel);
  group.add(frontRightPivot);

  const rlWheel = buildDetailedWheel(wheelR, wheelW, m.tireMat, m.rimMat, m.metalMat, m.caliperMat, true);
  rlWheel.position.set(-1.16, wheelR, 1.58);
  group.add(rlWheel);

  const rrWheel = buildDetailedWheel(wheelR, wheelW, m.tireMat, m.rimMat, m.metalMat, m.caliperMat, false);
  rrWheel.position.set(1.16, wheelR, 1.58);
  group.add(rrWheel);

  // Chassis AO shadow + tight per-wheel contact shadow ovals welded to road (y = 0.012)
  const bellyShadow = createContactShadow(texPack, 3.8, 6.8, 0.56);
  bellyShadow.position.y = 0.012;
  group.add(bellyShadow);
  for (const [cx, cz] of [
    [-1.16, -1.58],
    [1.16, -1.58],
    [-1.16, 1.58],
    [1.16, 1.58],
  ]) {
    const tShadow = createContactShadow(texPack, wheelR * 2.15, wheelR * 2.35, 0.62);
    tShadow.position.set(cx, 0.013, cz);
    group.add(tShadow);
  }

  return {
    group,
    bodyGroup,
    frontLeftPivot,
    frontRightPivot,
    wheels: [flWheel, frWheel, rlWheel, rrWheel],
    ...lights,
    wheelRadius: wheelR,
    wheelPositions: {
      fl: { lx: -1.16, lz: -1.58 },
      fr: { lx: 1.16, lz: -1.58 },
      rl: { lx: -1.16, lz: 1.58 },
      rr: { lx: 1.16, lz: 1.58 },
    },
    turretPivot,
    isTracked: false,
    trackWidth: 0.44,
  };
}
void _unusedLegacyBody;

/** Multi-part Pickup Technical with open cargo bed, rollbar MG, visible interior & 4-wheel rig */
export function buildPickupTechnical(texPack: ProceduralTexturePack, faction: Faction): VehicleRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const m = makeVehicleMaterials(texPack, faction);
  const bedWoodMat = new THREE.MeshStandardMaterial({
    color: 0xb8a384,
    map: texPack.woodCrateMap,
    roughness: 0.88,
  });

  // Long pickup ladder frame
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.24, 5.2), m.metalMat);
  chassis.position.set(0, 0.54, 0);
  bodyGroup.add(chassis);

  // Sloped hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.68, 1.66), m.bodyMat);
  hood.position.set(0, 1.02, -1.78);
  hood.castShadow = true;
  bodyGroup.add(hood);

  // Lower cab
  const cabLow = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.7, 1.62), m.bodyMat);
  cabLow.position.set(0, 1.01, -0.2);
  cabLow.castShadow = true;
  bodyGroup.add(cabLow);

  // Open cargo bed with wood slats & side walls
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.14, 2.2), bedWoodMat);
  bedFloor.position.set(0, 0.78, 1.62);
  bodyGroup.add(bedFloor);
  for (const sx of [-0.96, 0.96]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 2.22), m.bodyMat);
    side.position.set(sx, 1.12, 1.62);
    side.castShadow = true;
    bodyGroup.add(side);
  }
  const tailgate = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.66, 0.14), m.bodyMat);
  tailgate.position.set(0, 1.1, 2.68);
  bodyGroup.add(tailgate);

  // Cab roof, pillars & transparent glass revealing interior
  buildCabInterior(bodyGroup, 1.82, -0.22, 0.88, false, m.dashMat, m.seatMat, m.metalMat);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.12, 1.48), m.bodyMat);
  roof.position.set(0, 2.18, -0.22);
  roof.castShadow = true;
  bodyGroup.add(roof);
  for (const sx of [-0.88, 0.88]) {
    const aP = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.88, 0.1), m.bodyMat);
    aP.position.set(sx, 1.78, -0.94);
    aP.rotation.x = 0.3;
    bodyGroup.add(aP);
    const cP = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.88, 0.14), m.bodyMat);
    cP.position.set(sx, 1.76, 0.48);
    bodyGroup.add(cP);
    const sideWin = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.66), m.glassMat);
    sideWin.position.set(sx < 0 ? sx - 0.02 : sx + 0.02, 1.76, -0.22);
    sideWin.rotation.y = sx < 0 ? -Math.PI / 2 : Math.PI / 2;
    bodyGroup.add(sideWin);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.08), m.metalMat);
    mirror.position.set(sx * 1.24, 1.56, -0.78);
    bodyGroup.add(mirror);
  }
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 0.8), m.glassMat);
  ws.position.set(0, 1.78, -0.95);
  ws.rotation.x = -Math.PI * 0.5 + 1.28;
  bodyGroup.add(ws);
  const rw = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 0.62), m.glassMat);
  rw.position.set(0, 1.76, 0.52);
  bodyGroup.add(rw);

  // Steel bed rollbar + pintle machine gun tripod
  for (const sx of [-0.82, 0.82]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.18, 8), m.metalMat);
    post.position.set(sx, 1.86, 0.92);
    bodyGroup.add(post);
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.15, 8), m.metalMat);
    brace.position.set(sx, 1.72, 1.4);
    brace.rotation.x = 0.72;
    bodyGroup.add(brace);
  }
  const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.72, 8), m.metalMat);
  crossBar.rotation.z = Math.PI / 2;
  crossBar.position.set(0, 2.42, 0.92);
  bodyGroup.add(crossBar);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.28, 8), m.metalMat);
  pedestal.position.set(0, 1.44, 1.62);
  bodyGroup.add(pedestal);
  const mgBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.64), m.metalMat);
  mgBody.position.set(0, 2.18, 1.56);
  bodyGroup.add(mgBody);
  const mgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.38, 8), m.metalMat);
  mgBarrel.rotation.x = Math.PI / 2;
  mgBarrel.position.set(0, 2.22, 0.72);
  bodyGroup.add(mgBarrel);

  // Bumpers, grille & Arabic license plates
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.3, 0.32), m.metalMat);
  fBump.position.set(0, 0.68, -2.68);
  bodyGroup.add(fBump);
  const rBump = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.26, 0.24), m.metalMat);
  rBump.position.set(0, 0.66, 2.78);
  bodyGroup.add(rBump);
  const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.18), m.plateMat);
  fPlate.position.set(0, 0.68, -2.85);
  fPlate.rotation.y = Math.PI;
  bodyGroup.add(fPlate);
  const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.18), m.plateMat);
  rPlate.position.set(0, 1.0, 2.76);
  bodyGroup.add(rPlate);

  // Lights
  const lights = createVehicleLightsAndCones(
    bodyGroup,
    [[-0.78, 1.02, -2.62], [0.78, 1.02, -2.62]],
    [[-0.96, 1.02, -2.6], [0.96, 1.02, -2.6]],
    [[-0.86, 1.06, 2.76], [0.86, 1.06, 2.76]],
    [[-0.86, 0.88, 2.76], [0.86, 0.88, 2.76]],
  );

  // Heavy gun shield on pickup tripod MG + spare tire mounted inside cargo bed
  const gunShield = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.06), m.bodyMat);
  gunShield.position.set(0, 2.24, 1.18);
  bodyGroup.add(gunShield);
  const bedSpare = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 16), m.tireMat);
  bedSpare.position.set(-0.56, 1.0, 2.02);
  bodyGroup.add(bedSpare);

  // 4-wheel rig (radius = 0.50, flared arch clearance)
  const wheelR = 0.5;
  const wheelW = 0.34;
  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-1.1, wheelR, -1.65);
  const flW = buildDetailedWheel(wheelR, wheelW, m.tireMat, m.rimMat, m.metalMat, m.caliperMat, true);
  frontLeftPivot.add(flW);
  group.add(frontLeftPivot);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(1.1, wheelR, -1.65);
  const frW = buildDetailedWheel(wheelR, wheelW, m.tireMat, m.rimMat, m.metalMat, m.caliperMat, false);
  frontRightPivot.add(frW);
  group.add(frontRightPivot);

  const rlW = buildDetailedWheel(wheelR, wheelW, m.tireMat, m.rimMat, m.metalMat, m.caliperMat, true);
  rlW.position.set(-1.1, wheelR, 1.65);
  group.add(rlW);

  const rrW = buildDetailedWheel(wheelR, wheelW, m.tireMat, m.rimMat, m.metalMat, m.caliperMat, false);
  rrW.position.set(1.1, wheelR, 1.65);
  group.add(rrW);

  const pBelly = createContactShadow(texPack, 3.6, 6.9, 0.54);
  pBelly.position.y = 0.012;
  group.add(pBelly);
  for (const [cx, cz] of [
    [-1.1, -1.65],
    [1.1, -1.65],
    [-1.1, 1.65],
    [1.1, 1.65],
  ]) {
    const tShadow = createContactShadow(texPack, wheelR * 2.15, wheelR * 2.35, 0.58);
    tShadow.position.set(cx, 0.013, cz);
    group.add(tShadow);
  }

  return {
    group,
    bodyGroup,
    frontLeftPivot,
    frontRightPivot,
    wheels: [flW, frW, rlW, rrW],
    ...lights,
    wheelRadius: wheelR,
    wheelPositions: {
      fl: { lx: -1.1, lz: -1.65 },
      fr: { lx: 1.1, lz: -1.65 },
      rl: { lx: -1.1, lz: 1.65 },
      rr: { lx: 1.1, lz: 1.65 },
    },
    isTracked: false,
    trackWidth: 0.38,
  };
}

/** Heavy Military Troop Truck with ribbed canvas canopy, snorkel exhaust & twin rear axles */
export function buildTroopTruck(texPack: ProceduralTexturePack, faction: Faction): VehicleRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const m = makeVehicleMaterials(texPack, faction);
  const canvasMat = new THREE.MeshStandardMaterial({
    color: faction === 'enemy' ? 0x62574f : 0x716a52,
    roughness: 0.94,
    metalness: 0.04,
  });

  // Heavy chassis frame
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.36, 7.8), m.metalMat);
  chassis.position.set(0, 0.72, 0);
  bodyGroup.add(chassis);

  // Armored forward cab
  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.15, 1.55), m.bodyMat);
  hood.position.set(0, 1.44, -2.95);
  hood.castShadow = true;
  bodyGroup.add(hood);
  const cabLow = new THREE.Mesh(new THREE.BoxGeometry(2.58, 1.0, 1.65), m.bodyMat);
  cabLow.position.set(0, 1.36, -1.62);
  cabLow.castShadow = true;
  bodyGroup.add(cabLow);
  buildCabInterior(bodyGroup, 2.28, -1.62, 1.28, false, m.dashMat, m.seatMat, m.metalMat);
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.16, 1.68), m.bodyMat);
  cabRoof.position.set(0, 2.9, -1.62);
  cabRoof.castShadow = true;
  bodyGroup.add(cabRoof);
  for (const sx of [-1.2, 1.2]) {
    const aP = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 0.14), m.bodyMat);
    aP.position.set(sx, 2.38, -2.38);
    bodyGroup.add(aP);
    const bP = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 0.18), m.bodyMat);
    bP.position.set(sx, 2.38, -0.88);
    bodyGroup.add(bP);
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.88), m.glassMat);
    sw.position.set(sx < 0 ? sx - 0.03 : sx + 0.03, 2.38, -1.62);
    sw.rotation.y = sx < 0 ? -Math.PI / 2 : Math.PI / 2;
    bodyGroup.add(sw);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.12), m.metalMat);
    mirror.position.set(sx * 1.18, 2.28, -2.26);
    bodyGroup.add(mirror);
  }
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 0.9), m.glassMat);
  ws.position.set(0, 2.38, -2.42);
  bodyGroup.add(ws);

  // Snorkel exhaust stack
  const snorkel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.4, 8), m.metalMat);
  snorkel.position.set(1.36, 2.35, -0.82);
  bodyGroup.add(snorkel);

  // Rear flatbed & canvas-ribbed troop transport shelter
  const bedBase = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.24, 4.65), m.metalMat);
  bedBase.position.set(0, 1.18, 1.62);
  bodyGroup.add(bedBase);
  for (const sx of [-1.3, 1.3]) {
    const sideBoard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.88, 4.62), m.bodyMat);
    sideBoard.position.set(sx, 1.68, 1.62);
    sideBoard.castShadow = true;
    bodyGroup.add(sideBoard);
  }
  const rearGate = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.88, 0.12), m.bodyMat);
  rearGate.position.set(0, 1.68, 3.92);
  bodyGroup.add(rearGate);
  // Arched canvas troop canopy seated flush onto the side boards with sealed side skirts
  for (const sx of [-1.32, 1.32]) {
    const skirtFlap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 4.58), canvasMat);
    skirtFlap.position.set(sx, 2.15, 1.62);
    bodyGroup.add(skirtFlap);
  }
  const canopyArch = new THREE.Mesh(
    new THREE.CylinderGeometry(1.36, 1.36, 4.58, 14, 1, false, 0, Math.PI),
    canvasMat,
  );
  canopyArch.rotation.z = Math.PI / 2;
  canopyArch.rotation.y = Math.PI / 2;
  canopyArch.position.set(0, 2.16, 1.62);
  canopyArch.scale.set(1, 0.94, 1);
  canopyArch.castShadow = true;
  bodyGroup.add(canopyArch);
  for (const ribZ of [-0.4, 0.6, 1.6, 2.6, 3.6]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.045, 6, 16, Math.PI), m.metalMat);
    rib.position.set(0, 2.16, ribZ);
    bodyGroup.add(rib);
  }
  const frontBulkhead = new THREE.Mesh(new THREE.BoxGeometry(2.64, 1.4, 0.12), canvasMat);
  frontBulkhead.position.set(0, 2.62, -0.66);
  bodyGroup.add(frontBulkhead);

  // Heavy bumper + tow hooks + Arabic plates
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.42, 0.44), m.metalMat);
  fBump.position.set(0, 0.96, -3.86);
  bodyGroup.add(fBump);
  const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.22), m.plateMat);
  fPlate.position.set(0, 0.96, -4.09);
  fPlate.rotation.y = Math.PI;
  bodyGroup.add(fPlate);
  const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.22), m.plateMat);
  rPlate.position.set(-0.7, 1.42, 4.0);
  bodyGroup.add(rPlate);

  // Lights
  const lights = createVehicleLightsAndCones(
    bodyGroup,
    [[-0.98, 1.32, -3.76], [0.98, 1.32, -3.76]],
    [[-1.24, 1.32, -3.74], [1.24, 1.32, -3.74], [-1.22, 2.98, -2.38], [1.22, 2.98, -2.38]],
    [[-1.08, 1.24, 3.98], [1.08, 1.24, 3.98]],
    [[-1.08, 1.04, 3.98], [1.08, 1.04, 3.98]],
  );

  // Side fuel tanks, step rails & rear boarding ladder
  for (const side of [-1, 1]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 1.25, 12), m.metalMat);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(side * 1.18, 0.85, -0.15);
    bodyGroup.add(tank);
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 1.45), m.metalMat);
    step.position.set(side * 1.34, 0.72, -1.62);
    bodyGroup.add(step);
  }
  for (let rung = 0; rung < 4; rung++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.05), m.metalMat);
    bar.position.set(0.58, 0.55 + rung * 0.28, 4.02);
    bodyGroup.add(bar);
  }

  // 6x6 wheel rig (radius = 0.60, dual rear axles)
  const wheelR = 0.6;
  const wheelW = 0.38;
  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-1.26, wheelR, -2.42);
  const flW = buildDetailedWheel(wheelR, wheelW, m.tireMat, m.rimMat, m.metalMat, m.caliperMat, true);
  frontLeftPivot.add(flW);
  group.add(frontLeftPivot);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(1.26, wheelR, -2.42);
  const frW = buildDetailedWheel(wheelR, wheelW, m.tireMat, m.rimMat, m.metalMat, m.caliperMat, false);
  frontRightPivot.add(frW);
  group.add(frontRightPivot);

  const wheels: THREE.Object3D[] = [flW, frW];
  for (const rz of [1.15, 2.55]) {
    const lw = buildDetailedWheel(wheelR, wheelW, m.tireMat, m.rimMat, m.metalMat, m.caliperMat, true);
    lw.position.set(-1.26, wheelR, rz);
    group.add(lw);
    const rw = buildDetailedWheel(wheelR, wheelW, m.tireMat, m.rimMat, m.metalMat, m.caliperMat, false);
    rw.position.set(1.26, wheelR, rz);
    group.add(rw);
    wheels.push(lw, rw);
  }

  const trBelly = createContactShadow(texPack, 4.4, 9.4, 0.6);
  trBelly.position.y = 0.012;
  group.add(trBelly);
  for (const [cx, cz] of [
    [-1.26, -2.42], [1.26, -2.42],
    [-1.26, 1.15], [1.26, 1.15],
    [-1.26, 2.55], [1.26, 2.55],
  ]) {
    const ts = createContactShadow(texPack, wheelR * 2.1, wheelR * 2.25, 0.58);
    ts.position.set(cx, 0.013, cz);
    group.add(ts);
  }

  return {
    group,
    bodyGroup,
    frontLeftPivot,
    frontRightPivot,
    wheels,
    ...lights,
    wheelRadius: wheelR,
    wheelPositions: {
      fl: { lx: -1.26, lz: -2.42 },
      fr: { lx: 1.26, lz: -2.42 },
      rl: { lx: -1.26, lz: 1.85 },
      rr: { lx: 1.26, lz: 1.85 },
    },
    isTracked: false,
    trackWidth: 0.52,
  };
}

/** Fortified Twin-Arch Concrete Gatehouse centered over camp highway entrance */
export function buildGatehouse(texPack: ProceduralTexturePack, faction: Faction): {
  group: THREE.Group;
  boomPivots: THREE.Group[];
} {
  const group = new THREE.Group();
  const concMat = new THREE.MeshStandardMaterial({
    color: faction === 'enemy' ? 0xb8ada1 : 0xcdc4b6,
    map: texPack.concreteMap,
    bumpMap: texPack.concreteBump,
    bumpScale: 0.04,
    roughness: 0.88,
  });
  const concDarkMat = new THREE.MeshStandardMaterial({
    color: 0x625c54,
    map: texPack.concreteMap,
    roughness: 0.92,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x2a2f34,
    roughness: 0.44,
    metalness: 0.78,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: faction === 'enemy' ? 0xd94848 : 0xd9a441,
    roughness: 0.48,
    metalness: 0.18,
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf0ece1, roughness: 0.55 });
  const boothGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e2c36,
    emissive: faction === 'enemy' ? 0xff705a : 0xffdf99,
    emissiveIntensity: 1.85,
    roughness: 0.1,
    metalness: 0.25,
    clearcoat: 1.0,
    toneMapped: false,
  });

  // Gate spans along local Z (-13..+13) straddling highway running along X axis
  // Deeply anchored piers (bottom y = -0.8 so zero floating ever!)
  const pierZPositions = [-11.5, 0, 11.5];
  for (const pz of pierZPositions) {
    const pw = pz === 0 ? 2.6 : 3.2;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(5.6, 10.6, pw), concMat);
    pier.position.set(0, 4.5, pz);
    pier.castShadow = true;
    pier.receiveShadow = true;
    group.add(pier);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.0, pw + 0.7), concDarkMat);
    plinth.position.set(0, 0.2, pz);
    group.add(plinth);
  }

  // Twin smooth poured-concrete archways traced as ONE continuous outer contour (zero self-intersection, 100% open lanes!)
  const archWallDepth = 5.8;
  const wallShape = new THREE.Shape();
  wallShape.moveTo(-13.6, 0);
  // Left arch opening (-10.15 .. -1.35)
  wallShape.lineTo(-10.15, 0);
  wallShape.lineTo(-10.15, 4.7);
  wallShape.absellipse(-5.75, 4.7, 4.4, 3.2, Math.PI, 0, true, 0);
  wallShape.lineTo(-1.35, 0);
  // Center pier base (-1.35 .. +1.35)
  wallShape.lineTo(1.35, 0);
  // Right arch opening (+1.35 .. +10.15)
  wallShape.lineTo(1.35, 4.7);
  wallShape.absellipse(5.75, 4.7, 4.4, 3.2, Math.PI, 0, true, 0);
  wallShape.lineTo(10.15, 0);
  // Right flank & top edge
  wallShape.lineTo(13.6, 0);
  wallShape.lineTo(13.6, 10.6);
  wallShape.lineTo(-13.6, 10.6);
  wallShape.closePath();

  const archWallGeo = new THREE.ExtrudeGeometry(wallShape, {
    depth: archWallDepth,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
    curveSegments: 24,
  });
  // Rotate so shape X spans world Z (-13.6..+13.6) and extrusion runs along X centered at 0
  archWallGeo.rotateY(Math.PI / 2);
  archWallGeo.translate(-archWallDepth / 2, 0, 0);
  const archFacade = new THREE.Mesh(archWallGeo, concMat);
  archFacade.castShadow = true;
  archFacade.receiveShadow = true;
  group.add(archFacade);

  // Subtle smooth dark concrete arch rim molding framing both lane openings
  for (const laneZ of [-5.75, 5.75]) {
    const trimShape = new THREE.Shape();
    trimShape.absellipse(laneZ, 4.7, 4.72, 3.52, 0, Math.PI, false, 0);
    trimShape.lineTo(laneZ - 4.35, 4.7);
    trimShape.absellipse(laneZ, 4.7, 4.35, 3.15, Math.PI, 0, true, 0);
    trimShape.closePath();
    const trimGeo = new THREE.ExtrudeGeometry(trimShape, {
      depth: archWallDepth + 0.5,
      bevelEnabled: false,
      curveSegments: 24,
    });
    trimGeo.rotateY(Math.PI / 2);
    trimGeo.translate(-(archWallDepth + 0.5) / 2, 0, 0);
    const trimMesh = new THREE.Mesh(trimGeo, concDarkMat);
    group.add(trimMesh);
  }

  // Massive reinforced overhead parapet crown
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.35, 27.6), concMat);
  lintel.position.set(0, 10.35, 0);
  lintel.castShadow = true;
  lintel.receiveShadow = true;
  group.add(lintel);
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.55, 28.6), concDarkMat);
  cornice.position.set(0, 11.2, 0);
  group.add(cornice);

  // Twin elevated guard booths on outer flanks
  for (const bz of [-15.2, 15.2]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.0, 4.2), concDarkMat);
    base.position.set(0, 1.4, bz);
    base.castShadow = true;
    group.add(base);
    const boothBody = new THREE.Mesh(new THREE.BoxGeometry(4.0, 3.0, 3.8), concMat);
    boothBody.position.set(0, 4.9, bz);
    boothBody.castShadow = true;
    group.add(boothBody);
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(4.12, 1.15, 3.92), boothGlassMat);
    winBand.position.set(0, 5.25, bz);
    group.add(winBand);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.42, 4.8), metalMat);
    roof.position.set(0, 6.6, bz);
    roof.castShadow = true;
    group.add(roof);
  }

  // Concrete chicane bollards lining entry/exit lanes
  for (const bx of [-7.2, 7.2]) {
    for (const bz of [-10.2, -1.5, 1.5, 10.2]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.2, 10), concDarkMat);
      bollard.position.set(bx, 0.52, bz);
      bollard.castShadow = true;
      group.add(bollard);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.16, 10), stripeMat);
      cap.position.set(bx, 1.05, bz);
      group.add(cap);
    }
  }

  // Animated security boom barrier arms (one per lane)
  const boomPivots: THREE.Group[] = [];
  for (const [pz, armDir] of [
    [-9.8, 1],
    [9.8, -1],
  ] as [number, number][]) {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.45, 0.65), stripeMat);
    ped.position.set(2.9, 0.72, pz);
    group.add(ped);
    const pivot = new THREE.Group();
    pivot.position.set(2.9, 1.32, pz);
    const poleLen = 8.2;
    for (let s = 0; s < 8; s++) {
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.14, poleLen / 8),
        s % 2 === 0 ? stripeMat : whiteMat,
      );
      seg.position.set(0, 0, armDir * (0.4 + s * (poleLen / 8)));
      pivot.add(seg);
    }
    const counterweight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.85), metalMat);
    counterweight.position.set(0, 0, -armDir * 0.62);
    pivot.add(counterweight);
    group.add(pivot);
    boomPivots.push(pivot);
  }

  // Arabic RTL gatehouse signage on both outer & inner faces
  const mainTitle = faction === 'enemy' ? 'معسكر العدو' : 'معسكر الحلفاء';
  const sign = createArabicSignboard(mainTitle, texPack, {
    width: 14.5,
    height: 2.35,
    accent: faction === 'enemy' ? '#ef4444' : '#22c5a6',
    subTextAr: 'بوابة التفتيش',
    doubleSided: true,
    emissiveIntensity: 2.0,
  });
  sign.rotation.y = Math.PI / 2;
  sign.position.set(0, 12.6, 0);
  group.add(sign);

  // Volumetric inspection floodlights over both arches
  const floodColor = faction === 'enemy' ? 0xff705a : 0xffe4ad;
  for (const lz of [-5.75, 5.75]) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.18, 0.55),
      new THREE.MeshStandardMaterial({
        color: 0x201810,
        emissive: floodColor,
        emissiveIntensity: 2.6,
        toneMapped: false,
      }),
    );
    lamp.position.set(0, 8.4, lz);
    group.add(lamp);
    const cone = createVolumetricCone(floodColor, 0.35, 4.8, 8.4, 0.14, {
      kind: 'flood',
      fresnelPower: 1.9,
      verticalPower: 1.5,
      dustStrength: 0.35,
      maxDist: 380,
    });
    cone.position.set(0, 8.2, lz);
    group.add(cone);
  }

  return { group, boomPivots };
}

/** Grounded Corrugated-Steel Quonset Arched Hangar with openable sliding doors, internal steel ribs & bay details */
export function buildQuonsetHangar(
  texPack: ProceduralTexturePack,
  faction: Faction,
  width = 24,
  depth = 34,
  height = 10.5,
): {
  group: THREE.Group;
  doorLeft: THREE.Mesh;
  doorRight: THREE.Mesh;
} {
  const group = new THREE.Group();

  const shellMat = new THREE.MeshStandardMaterial({
    color: faction === 'enemy' ? 0xc2b8ae : 0xcdd2d4,
    map: texPack.corrugatedMetalMap,
    bumpMap: texPack.corrugatedBump,
    bumpScale: 0.08,
    roughness: 0.58,
    metalness: 0.54,
    side: THREE.DoubleSide,
  });
  const concMat = new THREE.MeshStandardMaterial({
    color: 0x7c766d,
    map: texPack.concreteMap,
    bumpMap: texPack.concreteBump,
    bumpScale: 0.035,
    roughness: 0.88,
  });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x2c3238, roughness: 0.42, metalness: 0.82 });
  const doorMat = new THREE.MeshStandardMaterial({
    color: faction === 'enemy' ? 0x6b352f : 0x344945,
    map: texPack.corrugatedMetalMap,
    bumpMap: texPack.corrugatedBump,
    bumpScale: 0.05,
    roughness: 0.62,
    metalness: 0.68,
  });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xe5b82e, roughness: 0.65 });
  const bayLightMat = new THREE.MeshStandardMaterial({
    color: 0x282218,
    emissive: 0xffd27d,
    emissiveIntensity: 2.65,
    toneMapped: false,
  });

  // Grounded concrete foundation apron flush with ground
  const apron = new THREE.Mesh(new THREE.BoxGeometry(width + 4.5, 0.34, depth + 10), concMat);
  apron.position.set(0, 0.02, 3.0);
  apron.receiveShadow = true;
  group.add(apron);

  // Heavy low concrete stem walls anchoring the steel arch firmly to the apron
  const stemH = 2.0;
  for (const sx of [-width / 2, width / 2]) {
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.65, stemH + 0.6, depth), concMat);
    stem.position.set(sx, (stemH - 0.6) / 2, 0);
    stem.castShadow = true;
    stem.receiveShadow = true;
    group.add(stem);
  }

  // Corrugated steel arched shell seated squarely on stem walls
  const archR = width / 2;
  const archGeo = new THREE.CylinderGeometry(archR, archR, depth, 24, 1, true, 0, Math.PI);
  archGeo.rotateZ(Math.PI / 2);
  archGeo.rotateY(Math.PI / 2);
  const archShell = new THREE.Mesh(archGeo, shellMat);
  archShell.scale.set(1, (height - stemH) / archR, 1);
  archShell.position.set(0, stemH - 0.15, 0);
  archShell.castShadow = true;
  archShell.receiveShadow = true;
  group.add(archShell);

  // Internal exposed steel rib arches every 6m
  const ribCount = Math.max(4, Math.floor(depth / 5.8));
  for (let i = 0; i <= ribCount; i++) {
    const rz = -depth / 2 + (i / ribCount) * depth;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(archR - 0.28, 0.22, 6, 22, Math.PI), steelMat);
    rib.scale.set(1, (height - stemH - 0.1) / archR, 1);
    rib.position.set(0, stemH - 0.15, rz);
    group.add(rib);
  }

  // Rear gable end wall (solid half-disc)
  const backGeo = new THREE.CircleGeometry(archR, 22, 0, Math.PI);
  const backGable = new THREE.Mesh(backGeo, shellMat);
  backGable.scale.set(1, (height - stemH) / archR, 1);
  backGable.position.set(0, stemH - 0.15, -depth / 2);
  group.add(backGable);
  const backLower = new THREE.Mesh(new THREE.BoxGeometry(width, stemH + 0.4, 0.45), concMat);
  backLower.position.set(0, (stemH - 0.4) / 2, -depth / 2);
  group.add(backLower);

  // Front arch transom + door guide rail
  const doorW = width * 0.56;
  const doorH = 6.2;
  const frontTop = new THREE.Mesh(
    new THREE.RingGeometry(0.1, archR, 22, 1, 0, Math.PI),
    shellMat,
  );
  frontTop.scale.set(1, (height - stemH) / archR, 1);
  frontTop.position.set(0, stemH - 0.15, depth / 2);
  // Mask lower front flank walls around sliding doorway
  for (const sx of [-1, 1]) {
    const flankW = (width - doorW) / 2;
    const flank = new THREE.Mesh(new THREE.BoxGeometry(flankW, doorH, 0.45), concMat);
    flank.position.set(sx * (doorW / 2 + flankW / 2), doorH / 2, depth / 2);
    flank.castShadow = true;
    group.add(flank);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.36, 0.56), steelMat);
  rail.position.set(0, doorH + 0.18, depth / 2 + 0.2);
  group.add(rail);
  group.add(frontTop);

  // Openable sliding steel hangar door leaves (started half-open so interior details are immediately visible!)
  const leafW = doorW * 0.5;
  const doorLeft = new THREE.Mesh(new THREE.BoxGeometry(leafW, doorH, 0.22), doorMat);
  doorLeft.position.set(-doorW * 0.42 - leafW * 0.35, doorH / 2, depth / 2 + 0.18);
  doorLeft.castShadow = true;
  group.add(doorLeft);
  const doorRight = new THREE.Mesh(new THREE.BoxGeometry(leafW, doorH, 0.22), doorMat);
  doorRight.position.set(doorW * 0.42 + leafW * 0.35, doorH / 2, depth / 2 + 0.18);
  doorRight.castShadow = true;
  group.add(doorRight);

  // Interior floor yellow safety stripes
  for (const sx of [-width * 0.3, width * 0.3]) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.28, depth - 2), yellowMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(sx, 0.2, 0);
    group.add(stripe);
  }
  // Overhead sodium bay lights + volumetric shafts
  for (const lz of [-depth * 0.28, 0, depth * 0.28]) {
    const fix = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.2, 0.7), steelMat);
    fix.position.set(0, height - 1.1, lz);
    group.add(fix);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.48), bayLightMat);
    bulb.position.set(0, height - 1.24, lz);
    group.add(bulb);
    const shaft = createVolumetricCone(0xffd27d, 0.65, 5.2, height - 1.3, 0.13, {
      kind: 'skylight',
      fresnelPower: 1.75,
      verticalPower: 1.3,
      dustStrength: 0.45,
      maxDist: 360,
    });
    shaft.position.set(0, height - 1.3, lz);
    group.add(shaft);
  }

  // Interior tool racks & maintenance ladder
  const rackMat = new THREE.MeshStandardMaterial({ color: faction === 'enemy' ? 0x7c2d2d : 0x2b506e, roughness: 0.52, metalness: 0.65 });
  for (const rz of [-depth * 0.26, depth * 0.1]) {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 2.8), rackMat);
    rack.position.set(-width / 2 + 1.1, 1.25, rz);
    group.add(rack);
  }
  const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.6, 0.78), yellowMat);
  ladder.position.set(width / 2 - 1.6, 2.35, -depth * 0.18);
  ladder.rotation.z = 0.22;
  group.add(ladder);

  return { group, doorLeft, doorRight };
}

/** Multi-part Rotating Radar Dish */
export function buildRadarDish(texPack: ProceduralTexturePack, faction: Faction): {
  group: THREE.Group;
  rotor: THREE.Group;
} {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x454a4d, roughness: 0.62, metalness: 0.55 });
  const dishMat = new THREE.MeshStandardMaterial({
    color: faction === 'enemy' ? 0xc0bab5 : 0xdbe0de,
    roughness: 0.38,
    metalness: 0.45,
    side: THREE.DoubleSide,
  });

  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 2.8, 10), baseMat);
  ped.position.y = 1.4;
  ped.castShadow = true;
  group.add(ped);

  const rotor = new THREE.Group();
  rotor.position.y = 3.2;
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) {
    const r = (i / 8) * 2.6;
    pts.push(new THREE.Vector2(r, r * r * 0.14));
  }
  const dish = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), dishMat);
  dish.rotation.x = Math.PI * 0.36;
  rotor.add(dish);

  const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.9, 8), baseMat);
  feed.rotation.x = Math.PI * 0.36;
  feed.position.set(0, 0.65, -0.75);
  rotor.add(feed);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 8, 8),
    new THREE.MeshBasicMaterial({ color: faction === 'enemy' ? 0xff4444 : 0x38bdf8 }),
  );
  beacon.position.set(0, 2.2, 0);
  rotor.add(beacon);

  group.add(rotor);
  group.add(createContactShadow(texPack, 4.4, 4.4, 0.42));
  return { group, rotor };
}

/** Fortified Guard Watchtower with Volumetric Searchlight */
export function buildWatchtower(texPack: ProceduralTexturePack, faction: Faction): THREE.Group {
  const group = new THREE.Group();
  const concMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.concreteMap,
    bumpMap: texPack.concreteBump,
    bumpScale: 0.04,
    roughness: 0.85,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x32363a, roughness: 0.45, metalness: 0.72 });

  for (const [lx, lz] of [
    [-2.4, -2.4],
    [2.4, -2.4],
    [-2.4, 2.4],
    [2.4, 2.4],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 11.5, 0.55), concMat);
    leg.position.set(lx, 5.75, lz);
    leg.castShadow = true;
    group.add(leg);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.55, 6.4), concMat);
  deck.position.y = 11.6;
  deck.castShadow = true;
  group.add(deck);

  for (const [px, pz, sx, sz] of [
    [0, -3.0, 6.4, 0.35],
    [0, 3.0, 6.4, 0.35],
    [-3.0, 0, 0.35, 6.0],
    [3.0, 0, 0.35, 6.0],
  ]) {
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(sx, 1.35, sz), concMat);
    parapet.position.set(px, 12.55, pz);
    group.add(parapet);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.32, 6.8), metalMat);
  roof.position.y = 15.1;
  roof.castShadow = true;
  group.add(roof);
  for (const [px, pz] of [
    [-2.8, -2.8],
    [2.8, -2.8],
    [-2.8, 2.8],
    [2.8, 2.8],
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.9, 6), metalMat);
    post.position.set(px, 13.7, pz);
    group.add(post);
  }

  // Articulated Searchlight Housing + HDR lens + sweeping additive volumetric shaft
  const lampColor = faction === 'enemy' ? 0xff705a : 0xffe4ad;
  const searchlightPivot = new THREE.Group();
  searchlightPivot.position.set(0, 14.3, -2.9);
  searchlightPivot.userData.searchlightPivot = true;
  group.add(searchlightPivot);

  const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.95, 12), metalMat);
  housing.rotation.x = Math.PI * 0.5 - 0.62;
  searchlightPivot.add(housing);

  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 10, 10),
    new THREE.MeshStandardMaterial({
      color: 0x201812,
      emissive: lampColor,
      emissiveIntensity: 2.9,
      roughness: 0.18,
      toneMapped: false,
    }),
  );
  lamp.position.set(0, -0.18, -0.34);
  searchlightPivot.add(lamp);

  const beam = createVolumetricCone(lampColor, 0.48, 10.6, 36, 0.17, {
    kind: 'searchlight',
    fresnelPower: 2.35,
    verticalPower: 1.75,
    dustStrength: 0.48,
    maxDist: 920,
  });
  beam.position.set(0, -0.22, -0.45);
  beam.rotation.x = -0.62;
  searchlightPivot.add(beam);

  return group;
}

/** First-person detailed multi-part PBR weapon viewmodels ("مسدس", "رشاش", "بازوكا" RPG-7) */
export function buildWeaponViewModel(id: WeaponId, texPack?: ProceduralTexturePack): {
  group: THREE.Group;
  muzzleFlash: THREE.Mesh;
  slideOrBolt: THREE.Object3D;
} {
  const group = new THREE.Group();
  const gunMetal = new THREE.MeshStandardMaterial({
    color: texPack ? 0xbfc6cc : 0x3b4046,
    map: texPack?.weaponSteelMap ?? null,
    bumpMap: texPack?.armorBump ?? null,
    bumpScale: 0.008,
    roughnessMap: texPack?.weaponSteelRoughness ?? null,
    roughness: texPack ? 0.52 : 0.3,
    metalnessMap: texPack?.weaponSteelMetalness ?? null,
    metalness: texPack ? 0.92 : 0.86,
  });
  const rustSteel = new THREE.MeshStandardMaterial({
    color: texPack ? 0xd2cbc2 : 0x4b4946,
    map: texPack?.rustSteelMap ?? null,
    bumpMap: texPack?.rustSteelBump ?? null,
    bumpScale: 0.015,
    roughnessMap: texPack?.rustSteelRoughness ?? null,
    roughness: 0.72,
    metalnessMap: texPack?.rustSteelMetalness ?? null,
    metalness: 0.88,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: texPack ? 0xffffff : 0x7a4220,
    map: texPack?.weaponWoodMap ?? null,
    bumpMap: texPack?.weaponWoodBump ?? null,
    bumpScale: 0.016,
    roughness: 0.62,
    metalness: 0.05,
  });
  const oliveTube = new THREE.MeshStandardMaterial({
    color: texPack ? 0xb4b89c : 0x4d563c,
    map: texPack?.militaryOliveMap ?? null,
    bumpMap: texPack?.armorBump ?? null,
    bumpScale: 0.012,
    roughnessMap: texPack?.armorRoughness ?? null,
    roughness: 0.72,
    metalnessMap: texPack?.armorMetalness ?? null,
    metalness: 0.55,
  });
  const polymer = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.76, metalness: 0.14 });
  const darkBore = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.95, metalness: 0.1 });
  const opticGlass = new THREE.MeshPhysicalMaterial({
    color: 0x0e2a38,
    roughness: 0.04,
    metalness: 0.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  });
  const sightDotMat = new THREE.MeshBasicMaterial({ color: 0x6dffb3 });
  const redDotMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffc857,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), flashMat);
  muzzleFlash.visible = false;
  let slideOrBolt: THREE.Object3D;

  if (id === 'pistol') {
    // Stippled ergonomic angled grip + beveled mag baseplate
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.155, 0.068), polymer);
    grip.position.set(0, -0.072, 0.078);
    grip.rotation.x = 0.26;
    group.add(grip);
    for (let gi = 0; gi < 3; gi++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.052), darkBore);
      strip.position.set(0, -0.035 - gi * 0.034, 0.072 + gi * 0.008);
      strip.rotation.x = 0.26;
      group.add(strip);
    }
    const baseplate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.016, 0.078), gunMetal);
    baseplate.position.set(0, -0.148, 0.1);
    baseplate.rotation.x = 0.26;
    group.add(baseplate);

    // Lower receiver frame + under-barrel tactical rail + trigger guard
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.05, 0.255), polymer);
    frame.position.set(0, 0.008, -0.025);
    group.add(frame);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.014, 0.095), gunMetal);
    rail.position.set(0, -0.02, -0.095);
    group.add(rail);
    const guardBot = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.01, 0.08), polymer);
    guardBot.position.set(0, -0.048, 0.008);
    group.add(guardBot);
    const guardFront = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.042, 0.01), polymer);
    guardFront.position.set(0, -0.028, -0.032);
    guardFront.rotation.x = 0.25;
    group.add(guardFront);
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.028, 0.012), gunMetal);
    trigger.position.set(0, -0.026, 0.018);
    trigger.rotation.x = -0.3;
    group.add(trigger);

    // Animated chamfered steel slide with serration ribs, ejection port & 3-dot sights
    const slideGroup = new THREE.Group();
    slideGroup.position.set(0, 0.046, -0.024);
    const slideMain = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.265), gunMetal);
    slideGroup.add(slideMain);
    const slideTop = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.012, 0.258), gunMetal);
    slideTop.position.set(0, 0.028, 0);
    slideGroup.add(slideTop);
    // Rear slide serration grooves
    for (let si = 0; si < 5; si++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.036, 0.006), darkBore);
      rib.position.set(0, 0, 0.052 + si * 0.014);
      slideGroup.add(rib);
    }
    // Ejection port recess
    const ejPort = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.068), rustSteel);
    ejPort.position.set(0.022, 0.012, -0.008);
    slideGroup.add(ejPort);
    // 3-dot luminescent iron sights
    const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.014, 0.012), gunMetal);
    frontPost.position.set(0, 0.038, -0.118);
    slideGroup.add(frontPost);
    const frontDot = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 6, 6), sightDotMat);
    frontDot.position.set(0, 0.04, -0.112);
    slideGroup.add(frontDot);
    for (const sx of [-0.013, 0.013]) {
      const rearNotch = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.014, 0.012), gunMetal);
      rearNotch.position.set(sx, 0.038, 0.116);
      slideGroup.add(rearNotch);
      const rearDot = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 6, 6), sightDotMat);
      rearDot.position.set(sx, 0.04, 0.123);
      slideGroup.add(rearDot);
    }
    group.add(slideGroup);

    // Threaded barrel muzzle + dark inner bore
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.045, 10), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.046, -0.172);
    group.add(barrel);
    const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.01, 8), darkBore);
    bore.rotation.x = Math.PI / 2;
    bore.position.set(0, 0.046, -0.194);
    group.add(bore);

    slideOrBolt = slideGroup;
    muzzleFlash.position.set(0, 0.048, -0.23);
  } else if (id === 'rifle') {
    // Detailed tactical AK-pattern rifle ("رشاش") with wood handguard, curved 30rd mag, bolt, muzzle brake & red-dot optic
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.092, 0.36), gunMetal);
    receiver.position.set(0, 0.006, 0.02);
    group.add(receiver);

    // Ribbed dust cover + animated charging handle/bolt
    const dustCover = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.032, 0.34, 8, 1, false, 0, Math.PI), gunMetal);
    dustCover.rotation.z = Math.PI / 2;
    dustCover.rotation.y = Math.PI / 2;
    dustCover.position.set(0, 0.048, 0.025);
    group.add(dustCover);
    const boltGroup = new THREE.Group();
    const boltHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.048, 6), rustSteel);
    boltHandle.rotation.z = Math.PI / 2;
    boltHandle.position.set(0.042, 0.028, -0.02);
    boltGroup.add(boltHandle);
    const boltCarrier = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.024, 0.095), rustSteel);
    boltCarrier.position.set(0.032, 0.028, -0.01);
    boltGroup.add(boltCarrier);
    group.add(boltGroup);

    // Laminated wood upper & lower handguards + barrel ferrules
    const hgLower = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.056, 0.24), woodMat);
    hgLower.position.set(0, -0.008, -0.27);
    group.add(hgLower);
    const hgUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.21, 8), woodMat);
    hgUpper.rotation.x = Math.PI / 2;
    hgUpper.position.set(0, 0.038, -0.265);
    group.add(hgUpper);
    for (const fz of [-0.155, -0.375]) {
      const ferrule = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.088, 0.02), gunMetal);
      ferrule.position.set(0, 0.01, fz);
      group.add(ferrule);
    }

    // Gas tube + gas block + barrel + slant muzzle brake
    const gasBlock = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.072, 0.046), gunMetal);
    gasBlock.position.set(0, 0.026, -0.43);
    group.add(gasBlock);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, 0.34, 10), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.006, -0.54);
    group.add(barrel);
    const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.016, 0.07, 10), rustSteel);
    muzzleBrake.rotation.x = Math.PI / 2;
    muzzleBrake.position.set(0, 0.006, -0.71);
    group.add(muzzleBrake);
    const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.012, 8), darkBore);
    bore.rotation.x = Math.PI / 2;
    bore.position.set(0, 0.006, -0.745);
    group.add(bore);

    // Front sight tower
    const fsBase = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.076, 0.028), gunMetal);
    fsBase.position.set(0, 0.042, -0.64);
    group.add(fsBase);
    const fsDot = new THREE.Mesh(new THREE.SphereGeometry(0.004, 6, 6), sightDotMat);
    fsDot.position.set(0, 0.072, -0.63);
    group.add(fsDot);

    // Curved 30-round AK magazine (3 angled segments)
    const magSegs: Array<[number, number, number]> = [
      [-0.075, -0.075, 0.16],
      [-0.145, -0.095, 0.34],
      [-0.21, -0.13, 0.5],
    ];
    for (const [my, mz, mrx] of magSegs) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.088, 0.078), polymer);
      m.position.set(0, my, mz);
      m.rotation.x = mrx;
      group.add(m);
    }
    // Angled pistol grip + trigger guard
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.145, 0.064), polymer);
    grip.position.set(0, -0.095, 0.135);
    grip.rotation.x = 0.28;
    group.add(grip);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.012, 0.078), gunMetal);
    guard.position.set(0, -0.056, 0.06);
    group.add(guard);

    // Top Picatinny rail + reflex red-dot optic with tinted glass lens & glowing dot
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.018, 0.21), gunMetal);
    rail.position.set(0, 0.086, 0.01);
    group.add(rail);
    const opticMount = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.022, 0.088), polymer);
    opticMount.position.set(0, 0.104, 0.01);
    group.add(opticMount);
    for (const ox of [-0.024, 0.024]) {
      const sideHood = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.048, 0.082), gunMetal);
      sideHood.position.set(ox, 0.134, 0.01);
      group.add(sideHood);
    }
    const topHood = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.008, 0.082), gunMetal);
    topHood.position.set(0, 0.158, 0.01);
    group.add(topHood);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.042, 0.04), opticGlass);
    lens.position.set(0, 0.134, -0.024);
    group.add(lens);
    const reticle = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 6, 6), redDotMat);
    reticle.position.set(0, 0.134, -0.018);
    group.add(reticle);

    // Hint of laminated wood buttstock behind receiver
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.1, 0.22), woodMat);
    stock.position.set(0, -0.018, 0.30);
    stock.rotation.x = -0.14;
    group.add(stock);

    slideOrBolt = boltGroup;
    muzzleFlash.scale.set(1.4, 1.4, 1.6);
    muzzleFlash.position.set(0, 0.008, -0.78);
  } else {
    // Rebuilt Multi-Part Textured RPG-7 ("بازوكا") Hero Viewmodel
    // 1. Main launch tube (olive military paint + metallic wear PBR)
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 1.06, 16), oliveTube);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.018, -0.12);
    group.add(tube);

    // 2. Ribbed steel reinforcement collars & expansion chamber bulge
    const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.24, 16), rustSteel);
    chamber.rotation.x = Math.PI / 2;
    chamber.position.set(0, 0.018, -0.22);
    group.add(chamber);
    for (const cz of [-0.62, -0.35, -0.09, 0.16, 0.38]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.032, 16), gunMetal);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.018, cz);
      group.add(collar);
    }

    // 3. Flared rear venturi exhaust cone (LatheGeometry with dark inner bore)
    const venturiPts = [
      new THREE.Vector2(0.042, 0),
      new THREE.Vector2(0.052, 0.03),
      new THREE.Vector2(0.068, 0.09),
      new THREE.Vector2(0.092, 0.19),
      new THREE.Vector2(0.104, 0.215),
      new THREE.Vector2(0.092, 0.225),
    ];
    const venturiGeo = new THREE.LatheGeometry(venturiPts, 18);
    venturiGeo.rotateX(Math.PI / 2);
    const venturi = new THREE.Mesh(venturiGeo, rustSteel);
    venturi.position.set(0, 0.018, 0.39);
    group.add(venturi);
    const rearBore = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.05, 0.04, 14), darkBore);
    rearBore.rotation.x = Math.PI / 2;
    rearBore.position.set(0, 0.018, 0.59);
    group.add(rearBore);

    // 4. Laminated Soviet wooden heat-shield handguard (curved wooden wrap slats + steel straps)
    for (let wi = 0; wi < 8; wi++) {
      const ang = (wi / 8) * Math.PI * 2;
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.016, 0.34), woodMat);
      slat.position.set(Math.sin(ang) * 0.056, 0.018 + Math.cos(ang) * 0.056, 0.09);
      slat.rotation.z = -ang;
      group.add(slat);
    }
    for (const sz of [-0.07, 0.09, 0.25]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.063, 0.006, 6, 18), gunMetal);
      band.position.set(0, 0.018, sz);
      group.add(band);
    }

    // 5. Front pistol grip + trigger housing + rear steadying grip
    const trigHouse = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.06, 0.14), gunMetal);
    trigHouse.position.set(0, -0.046, -0.34);
    group.add(trigHouse);
    const frontGrip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.155, 0.064), woodMat);
    frontGrip.position.set(0, -0.125, -0.33);
    frontGrip.rotation.x = 0.22;
    group.add(frontGrip);
    const rearGrip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.12, 0.056), polymer);
    rearGrip.position.set(0, -0.088, -0.06);
    rearGrip.rotation.x = -0.12;
    group.add(rearGrip);
    const rpgGuard = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.01, 0.068), gunMetal);
    rpgGuard.position.set(0, -0.088, -0.385);
    group.add(rpgGuard);
    const rpgTrigger = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.03, 0.012), rustSteel);
    rpgTrigger.position.set(0, -0.074, -0.375);
    rpgTrigger.rotation.x = -0.25;
    group.add(rpgTrigger);

    // 6. Folding Front & Rear Iron Sights
    const fSight = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.088, 0.022), gunMetal);
    fSight.position.set(0, 0.095, -0.60);
    group.add(fSight);
    const fSightRing = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0035, 6, 12), gunMetal);
    fSightRing.position.set(0, 0.142, -0.60);
    group.add(fSightRing);
    const fDot = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 6, 6), sightDotMat);
    fDot.position.set(0, 0.142, -0.594);
    group.add(fDot);
    const rSight = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.076, 0.026), gunMetal);
    rSight.position.set(0, 0.09, -0.32);
    group.add(rSight);

    // 7. Left-Side Mounted PGO-7 Optical Scope (dovetail bracket, scope tube, objective bell, tinted glass & eye cup)
    const bracketArm = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.024, 0.07), gunMetal);
    bracketArm.position.set(-0.068, 0.052, -0.24);
    bracketArm.rotation.z = -0.45;
    group.add(bracketArm);
    const scopeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.21, 14), polymer);
    scopeBody.rotation.x = Math.PI / 2;
    scopeBody.position.set(-0.095, 0.098, -0.24);
    group.add(scopeBody);
    const objBell = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.06, 14), gunMetal);
    objBell.rotation.x = Math.PI / 2;
    objBell.position.set(-0.095, 0.098, -0.355);
    group.add(objBell);
    const eyeCup = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.05, 12), darkBore);
    eyeCup.rotation.x = Math.PI / 2;
    eyeCup.position.set(-0.095, 0.098, -0.125);
    group.add(eyeCup);
    const scopeLens = new THREE.Mesh(new THREE.CircleGeometry(0.026, 14), opticGlass);
    scopeLens.position.set(-0.095, 0.098, -0.386);
    scopeLens.rotation.y = Math.PI;
    group.add(scopeLens);
    const turretKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.026, 8), rustSteel);
    turretKnob.position.set(-0.095, 0.126, -0.24);
    group.add(turretKnob);

    // 8. Iconic Protruding PG-7V Anti-Tank Warhead (ascending Y LatheGeometry profile -> outward normals!)
    const warheadGroup = new THREE.Group();
    warheadGroup.position.set(0, 0.018, -0.64);
    const rocketNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.09, 14), rustSteel);
    rocketNeck.rotation.x = Math.PI / 2;
    rocketNeck.position.z = -0.02;
    warheadGroup.add(rocketNeck);
    const whPts = [
      new THREE.Vector2(0.012, -0.52),
      new THREE.Vector2(0.018, -0.46),
      new THREE.Vector2(0.056, -0.37),
      new THREE.Vector2(0.088, -0.27),
      new THREE.Vector2(0.088, -0.19),
      new THREE.Vector2(0.055, -0.11),
      new THREE.Vector2(0.03, -0.04),
    ];
    const whGeo = new THREE.LatheGeometry(whPts, 20);
    whGeo.rotateX(Math.PI / 2);
    const warheadMesh = new THREE.Mesh(whGeo, oliveTube);
    warheadGroup.add(warheadMesh);
    // Yellow HE-HEAT identification band
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xe5b84b, roughness: 0.55, metalness: 0.1 });
    const stencilBand = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.028, 20), bandMat);
    stencilBand.rotation.x = Math.PI / 2;
    stencilBand.position.z = -0.23;
    warheadGroup.add(stencilBand);
    // Metallic piezo fuse tip + cap
    const fuseTip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.015, 0.08, 10), gunMetal);
    fuseTip.rotation.x = Math.PI / 2;
    fuseTip.position.z = -0.54;
    warheadGroup.add(fuseTip);
    const fuseCap = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), rustSteel);
    fuseCap.position.z = -0.58;
    warheadGroup.add(fuseCap);

    group.add(warheadGroup);
    slideOrBolt = warheadGroup;
    muzzleFlash.scale.set(2.5, 2.5, 2.8);
    muzzleFlash.position.set(0, 0.018, -1.24);
  }

  group.add(muzzleFlash);
  return { group, muzzleFlash, slideOrBolt };
}

/** Third-person tactical soldier avatar (visible when toggling "منظور") */
export function buildSoldierAvatar(texPack: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({ map: texPack.militaryDesertMap, color: 0xffffff, roughness: 0.85 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x2d3328, roughness: 0.72, metalness: 0.15 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x8f6241, roughness: 0.78 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x16242d, roughness: 0.18, metalness: 0.75 });

  for (const sx of [-0.14, 0.14]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.86, 0.24), suitMat);
    leg.position.set(sx, 0.43, 0);
    leg.castShadow = true;
    group.add(leg);
  }
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.66, 0.32), vestMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  group.add(torso);
  for (const sx of [-0.36, 0.36]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.2), suitMat);
    arm.position.set(sx, 1.15, -0.05);
    arm.rotation.x = 0.25;
    group.add(arm);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 10), skinMat);
  head.position.y = 1.66;
  group.add(head);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.225, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), vestMat);
  helmet.position.y = 1.68;
  group.add(helmet);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.1), visorMat);
  visor.position.set(0, 1.65, -0.18);
  group.add(visor);

  group.add(createContactShadow(texPack, 1.2, 1.2, 0.45));
  return group;
}
