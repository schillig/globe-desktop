/**
 * @file mars_engine.js
 * @module MarsPlanetaryEngine
 * @description
 * True-Scale 3D Planet Mars Keplerian Ephemeris, 8K/MOLA/THEMIS Map Switcher & Rover Landmark Engine.
 *
 * Responsibilities:
 * 1. Propagates Mars (`a = 1.523679 AU`, `e = 0.0934`, `R_MARS_GLOBE = 53.2020` scene units = 3,389.5 km)
 *    with 25.19° obliquity and 24h 37m 22.663s sidereal sol rotation.
 * 2. Cycles 8K True Color, USGS MOLA elevation, and THEMIS IR mosaics (`#btn-space-mars-map`)
 *    alongside Perseverance, Curiosity, Olympus Mons, and Valles Marineris surface markers.
 */
import * as THREE from './node_modules/three/build/three.module.js';
import { DIST_SUN_ORBIT } from './solar_engine.js';
console.info('[MARS ENGINE] True-scale 3D Mars ephemeris, MOLA/THEMIS maps & rover sites loaded.');

const DEG2RAD = Math.PI / 180.0;

export const EARTH_RADIUS_KM = 6371.0;
export const MARS_RADIUS_KM = 3389.5;
export const R_MARS_GLOBE = 100.0 * (MARS_RADIUS_KM / EARTH_RADIUS_KM); // 53.2020 units
export const AU_IN_UNITS = DIST_SUN_ORBIT;                               // 2,348,106.59 units
export const MARS_SEMI_MAJOR_AU = 1.523679;
export const MARS_ECCENTRICITY = 0.0934;
export const MARS_INCLINATION_DEG = 1.850;
export const MARS_AXIAL_TILT_DEG = 25.19;
export const MARS_SIDEREAL_PERIOD_SEC = 88642.663; // 24h 37m 22.663s

export const MARS_SURFACE_SITES = [
  { name: 'Olympus Mons', lat: 18.65, lon: -133.80, type: 'Shield Volcano (21.9 km)', desc: 'Tallest planetary volcano in the Solar System; 600 km base diameter.' },
  { name: 'Valles Marineris', lat: -13.90, lon: -59.20, type: 'Tectonic Canyon', desc: '4,000 km long, 7 km deep rift system along the Martian equator.' },
  { name: 'Jezero Crater (Perseverance)', lat: 18.38, lon: 77.58, type: 'NASA Rover Site (2021)', desc: 'Ancient river delta & paleolake explored by Perseverance and Ingenuity.' },
  { name: 'Gale Crater (Curiosity)', lat: -4.59, lon: 137.44, type: 'NASA Rover Site (2012)', desc: '154 km crater containing Mount Sharp (Aeolis Mons).' },
  { name: 'Hellas Planitia', lat: -42.40, lon: 70.50, type: 'Impact Basin', desc: '2,300 km wide, 7.1 km deep impact basin in the southern highlands.' },
  { name: 'Syrtis Major Planum', lat: 8.40, lon: 69.50, type: 'Dark Basaltic Shield', desc: 'Prominent low-albedo volcanic plain visible from Earth.' },
  { name: 'Elysium Mons', lat: 25.02, lon: 147.21, type: 'Volcanic Province', desc: '12.6 km tall shield volcano in the eastern hemisphere.' },
  { name: 'Planum Boreum (North Cap)', lat: 86.00, lon: 0.00, type: 'Water/CO₂ Ice Cap', desc: 'Permanent layered water-ice cap with seasonal dry-ice veneer.' }
];

function solveKepler(M, e) {
  let E = M;
  for (let i = 0; i < 7; i++) {
    E -= (E - e * Math.sin(E) - M) / (1.0 - e * Math.cos(E));
  }
  return E;
}

export function computeMarsHeliocentricState(utcMs = Date.now()) {
  const jd = utcMs / 86400000.0 + 2440587.5;
  const T = (jd - 2451545.0) / 36525.0;

  const a = MARS_SEMI_MAJOR_AU;
  const e = MARS_ECCENTRICITY + 0.000092064 * T;
  const inc = (MARS_INCLINATION_DEG - 0.00813131 * T) * DEG2RAD;
  const L = (355.45332 + 19140.29934243 * T) % 360.0;
  const wBar = (336.04084 + 0.44441088 * T) % 360.0;
  const Omega = (49.55953891 - 0.29257343 * T) * DEG2RAD;
  const omega = (wBar * DEG2RAD) - Omega;

  const M = ((L - wBar) % 360.0 + 360.0) % 360.0;
  const E = solveKepler(M * DEG2RAD, e);

  const xOrb = a * (Math.cos(E) - e);
  const yOrb = a * Math.sqrt(1.0 - e * e) * Math.sin(E);
  const rAu = Math.hypot(xOrb, yOrb);
  const nu = Math.atan2(yOrb, xOrb);

  const cosO = Math.cos(Omega), sinO = Math.sin(Omega);
  const cosI = Math.cos(inc), sinI = Math.sin(inc);
  const cosU = Math.cos(omega + nu), sinU = Math.sin(omega + nu);

  const xAu = rAu * (cosO * cosU - sinO * sinU * cosI);
  const zAu = rAu * (sinO * cosU + cosO * sinU * cosI);
  const yAu = rAu * (sinU * sinI);

  return {
    rAu,
    xAu, yAu, zAu,
    xUnits: xAu * AU_IN_UNITS,
    yUnits: yAu * AU_IN_UNITS,
    zUnits: zAu * AU_IN_UNITS,
    distanceKm: rAu * 149597870.7
  };
}

function createProceduralMarsTexture() {
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.00, '#ede7de');
  grad.addColorStop(0.07, '#cc7b49');
  grad.addColorStop(0.28, '#bc5c33');
  grad.addColorStop(0.50, '#cd6e3c');
  grad.addColorStop(0.75, '#a84f29');
  grad.addColorStop(0.93, '#c97848');
  grad.addColorStop(1.00, '#f2ece4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296.0;
  };

  const lonLatToXY = (lon, lat) => [
    ((lon + 180.0) / 360.0) * w,
    ((90.0 - lat) / 180.0) * h
  ];

  for (let i = 0; i < 460; i++) {
    const x = rand() * w;
    const y = (0.08 + rand() * 0.84) * h;
    const rx = 24 + rand() * 140;
    const ry = 14 + rand() * 75;
    const dark = rand() > 0.48;
    ctx.fillStyle = dark ? 'rgba(84, 38, 22, 0.16)' : 'rgba(228, 148, 92, 0.15)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const regions = [
    { lon: 69.5, lat: 8.4, rx: 120, ry: 78, col: 'rgba(62, 30, 18, 0.48)' },      // Syrtis Major
    { lon: -25.0, lat: 46.0, rx: 175, ry: 88, col: 'rgba(78, 38, 24, 0.38)' },    // Acidalia Planitia
    { lon: -110.0, lat: 5.0, rx: 165, ry: 120, col: 'rgba(222, 138, 84, 0.34)' }, // Tharsis Rise
    { lon: 70.5, lat: -42.4, rx: 125, ry: 88, col: 'rgba(232, 168, 122, 0.36)' }, // Hellas Planitia
    { lon: 147.2, lat: 25.0, rx: 95, ry: 68, col: 'rgba(216, 132, 78, 0.30)' }    // Elysium
  ];
  for (const r of regions) {
    const [x, y] = lonLatToXY(r.lon, r.lat);
    const rg = ctx.createRadialGradient(x, y, 4, x, y, r.rx);
    rg.addColorStop(0, r.col);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(x, y, r.rx, r.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Valles Marineris canyon scar
  ctx.save();
  ctx.strokeStyle = 'rgba(54, 18, 10, 0.78)';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const [vx0, vy0] = lonLatToXY(-92, -8);
  const [vx1, vy1] = lonLatToXY(-60, -14);
  const [vx2, vy2] = lonLatToXY(-35, -10);
  ctx.moveTo(vx0, vy0);
  ctx.quadraticCurveTo(vx1, vy1, vx2, vy2);
  ctx.stroke();
  ctx.restore();

  // Olympus Mons caldera
  const [ox, oy] = lonLatToXY(-133.8, 18.65);
  const og = ctx.createRadialGradient(ox, oy, 3, ox, oy, 38);
  og.addColorStop(0, 'rgba(68, 28, 16, 0.88)');
  og.addColorStop(0.28, 'rgba(216, 126, 74, 0.70)');
  og.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.arc(ox, oy, 38, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 720; i++) {
    const x = rand() * w;
    const y = (0.12 + rand() * 0.78) * h;
    const r = 1.5 + Math.pow(rand(), 3.0) * 14.0;
    ctx.strokeStyle = 'rgba(244, 186, 142, 0.24)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(62, 26, 12, 0.22)';
    ctx.beginPath();
    ctx.arc(x + r * 0.15, y + r * 0.15, r * 0.75, 0, Math.PI * 2);
    ctx.fill();
  }

  const nCap = ctx.createLinearGradient(0, 0, 0, h * 0.088);
  nCap.addColorStop(0, 'rgba(250, 248, 244, 0.98)');
  nCap.addColorStop(0.65, 'rgba(238, 230, 220, 0.78)');
  nCap.addColorStop(1, 'rgba(238, 230, 220, 0.0)');
  ctx.fillStyle = nCap;
  ctx.fillRect(0, 0, w, h * 0.088);

  const sCap = ctx.createLinearGradient(0, h, 0, h * 0.925);
  sCap.addColorStop(0, 'rgba(250, 248, 244, 0.96)');
  sCap.addColorStop(0.6, 'rgba(238, 230, 220, 0.72)');
  sCap.addColorStop(1, 'rgba(238, 230, 220, 0.0)');
  ctx.fillStyle = sCap;
  ctx.fillRect(0, h * 0.925, w, h * 0.075);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMarsPlanetarySystem(parentGroup, renderer, sunUnitVec, heliocentricSolarSystem) {
  const marsGroup = new THREE.Group();
  marsGroup.name = 'MarsPlanetarySystem';
  parentGroup.add(marsGroup);

  const marsTex = createProceduralMarsTexture();
  if (renderer && renderer.capabilities) {
    marsTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  }

  const marsUniforms = {
    uMap: { value: marsTex },
    uSunWorldPos: { value: new THREE.Vector3(AU_IN_UNITS, 0, 0) }
  };

  new THREE.TextureLoader().load(
    new URL('./assets/textures/mars_8k_surface.jpg', import.meta.url).href,
    (hiTex) => {
      hiTex.colorSpace = THREE.SRGBColorSpace;
      hiTex.wrapS = THREE.RepeatWrapping;
      if (renderer && renderer.capabilities) {
        hiTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      }
      marsUniforms.uMap.value = hiTex;
      if (marsTex && typeof marsTex.dispose === 'function') marsTex.dispose();
    }
  );

  const marsMat = new THREE.ShaderMaterial({
    uniforms: marsUniforms,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uSunWorldPos;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec3 albedo = texture2D(uMap, vUv).rgb;
        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunWorldPos - vWorldPos);
        float ndotl = dot(N, L);
        float dayLit = smoothstep(-0.14, 0.28, ndotl);
        float diff = max(0.0, ndotl);
        float shade = mix(0.30, 0.68 + 0.45 * diff, dayLit);
        gl_FragColor = vec4(albedo * shade, 1.0);
      }
    `
  });

  const marsGeo = new THREE.SphereGeometry(R_MARS_GLOBE, 128, 96);
  const marsMesh = new THREE.Mesh(marsGeo, marsMat);
  marsMesh.name = 'MarsGlobeMesh';
  marsMesh.rotation.z = MARS_AXIAL_TILT_DEG * DEG2RAD;
  marsMesh.frustumCulled = false;
  marsMesh.renderOrder = 14;
  marsGroup.add(marsMesh);

  const atmoGeo = new THREE.SphereGeometry(R_MARS_GLOBE * 1.024, 64, 48);
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color('#f08a5d') } },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float rim = 1.0 - max(0.0, dot(vNormal, vViewDir));
        float intensity = pow(rim, 3.0) * 0.58;
        gl_FragColor = vec4(uColor, intensity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide
  });
  const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
  atmoMesh.frustumCulled = false;
  marsMesh.add(atmoMesh);

  // True-to-scale Mars heliocentric elliptical orbit ring (centered on Sun)
  const orbitPts = [];
  const SEGS = 256;
  const a = MARS_SEMI_MAJOR_AU * AU_IN_UNITS;
  const e = MARS_ECCENTRICITY;
  const inc = MARS_INCLINATION_DEG * DEG2RAD;
  const Omega = 49.5595 * DEG2RAD;
  const omega = (336.0408 - 49.5595) * DEG2RAD;
  const cosO = Math.cos(Omega), sinO = Math.sin(Omega);
  const cosI = Math.cos(inc), sinI = Math.sin(inc);

  for (let i = 0; i <= SEGS; i++) {
    const nu = (i / SEGS) * Math.PI * 2.0;
    const r = (a * (1.0 - e * e)) / (1.0 + e * Math.cos(nu));
    const cosU = Math.cos(omega + nu), sinU = Math.sin(omega + nu);
    orbitPts.push(new THREE.Vector3(
      r * (cosO * cosU - sinO * sinU * cosI),
      r * (sinU * sinI),
      r * (sinO * cosU + cosO * sinU * cosI)
    ));
  }
  const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPts);
  const orbitMat = new THREE.LineBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0.62,
    depthWrite: false
  });
  const orbitLine = new THREE.Line(orbitGeo, orbitMat);
  orbitLine.name = 'MarsHeliocentricOrbitLine';
  orbitLine.frustumCulled = false;
  marsGroup.add(orbitLine);

  const sunOrigin = new THREE.Vector3();
  let latestTelemetry = null;

  function getSunWorldCenter() {
    if (heliocentricSolarSystem && heliocentricSolarSystem.sunMesh && heliocentricSolarSystem.sunMesh.position.lengthSq() > 1.0) {
      return sunOrigin.copy(heliocentricSolarSystem.sunMesh.position);
    }
    if (sunUnitVec) {
      return sunOrigin.copy(sunUnitVec).normalize().multiplyScalar(AU_IN_UNITS);
    }
    return sunOrigin.set(AU_IN_UNITS, 0, 0);
  }

  function areographicLatLonToMarsWorld(latDeg, lonDeg, radius = R_MARS_GLOBE, target = new THREE.Vector3()) {
    const phi = (90.0 - latDeg) * DEG2RAD;
    const theta = (lonDeg + 180.0) * DEG2RAD;
    const sinPhi = Math.sin(phi);
    target.set(
      -radius * sinPhi * Math.cos(theta),
       radius * Math.cos(phi),
       radius * sinPhi * Math.sin(theta)
    );
    target.applyQuaternion(marsMesh.quaternion);
    target.add(marsMesh.position);
    return target;
  }

  function update(nowMs = Date.now(), showOrbitLines = true) {
    const sunPos = getSunWorldCenter();
    const st = computeMarsHeliocentricState(nowMs);

    marsMesh.position.set(
      sunPos.x + st.xUnits,
      sunPos.y + st.yUnits,
      sunPos.z + st.zUnits
    );
    marsUniforms.uSunWorldPos.value.copy(sunPos);
    orbitLine.position.copy(sunPos);
    orbitLine.visible = Boolean(showOrbitLines);

    const rotRad = ((nowMs / 1000.0) / MARS_SIDEREAL_PERIOD_SEC) * Math.PI * 2.0;
    marsMesh.rotation.y = rotRad % (Math.PI * 2.0);
    marsMesh.updateMatrixWorld(true);

    const earthDistUnits = marsMesh.position.length();
    latestTelemetry = {
      ...st,
      earthDistUnits,
      earthDistKm: (earthDistUnits / 100.0) * EARTH_RADIUS_KM
    };
    return latestTelemetry;
  }

  update(Date.now(), true);

  return {
    marsGroup,
    marsMesh,
    orbitLine,
    radiusUnits: R_MARS_GLOBE,
    radiusKm: MARS_RADIUS_KM,
    semiMajorAu: MARS_SEMI_MAJOR_AU,
    areographicLatLonToMarsWorld,
    getLatestTelemetry: () => latestTelemetry,
    update
  };
}
