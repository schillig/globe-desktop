import os
import re

ROOT = os.getcwd()
INDEX_PATH = os.path.join(ROOT, "index.html")
RENDERER_PATH = os.path.join(ROOT, "renderer.js")
MARS_PATH = os.path.join(ROOT, "mars_engine.js")
XML_PATH = os.path.join(ROOT, "Globe XML Prompt.xml")

def strip_block(text, start_mark, end_mark):
    s = text.find(start_mark)
    if s == -1:
        return text
    e = text.find(end_mark, s)
    if e == -1:
        return text
    return text[:s] + text[e + len(end_mark):]

# ============================================================================
# 1. CREATE mars_engine.js (True 1:1 Size & Distance to Scale)
# ============================================================================
mars_engine_code = r'''// ============================================================================
// mars_engine.js — True-to-Scale 3D Planet Mars (REV 6.7)
// Scale: Earth R = 6,371.0 km = 100.0 scene units
// Mars Mean Radius = 3,389.5 km -> R_MARS_GLOBE = 53.2020 scene units
// Mars Semi-Major Axis = 1.523679 AU (227,939,200 km) -> 3,577,761.7 units
// ============================================================================
import * as THREE from './node_modules/three/build/three.module.js';

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;

export const EARTH_RADIUS_KM = 6371.0;
export const MARS_RADIUS_KM = 3389.5;
export const R_MARS_GLOBE = 100.0 * (MARS_RADIUS_KM / EARTH_RADIUS_KM); // 53.2020 units
export const AU_IN_UNITS = (149597870.7 / EARTH_RADIUS_KM) * 100.0;     // 2,348,106.59 units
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

/**
 * Computes Mars heliocentric ecliptic offset (in AU and scene units) for a given UTC ms
 * using J2000 orbital elements.
 */
export function computeMarsHeliocentricState(utcMs = Date.now()) {
  const jd = utcMs / 86400000.0 + 2440587.5;
  const T = (jd - 2451545.0) / 36525.0; // Julian centuries since J2000.0

  const a = MARS_SEMI_MAJOR_AU;
  const e = MARS_ECCENTRICITY + 0.000092064 * T;
  const inc = (MARS_INCLINATION_DEG - 0.00813131 * T) * DEG2RAD;
  const L = (355.45332 + 19140.29934243 * T) % 360.0;
  const wBar = (336.04084 + 0.44441088 * T) % 360.0;
  const Omega = (49.55953891 - 0.29257343 * T) * DEG2RAD;
  const omega = (wBar * DEG2RAD) - Omega;

  let M = ((L - wBar) % 360.0 + 360.0) % 360.0;
  const M_rad = M * DEG2RAD;
  const E = solveKepler(M_rad, e);

  const xOrb = a * (Math.cos(E) - e);
  const yOrb = a * Math.sqrt(1.0 - e * e) * Math.sin(E);
  const rAu = Math.hypot(xOrb, yOrb);
  const nu = Math.atan2(yOrb, xOrb);

  const cosO = Math.cos(Omega), sinO = Math.sin(Omega);
  const cosI = Math.cos(inc), sinI = Math.sin(inc);
  const cosU = Math.cos(omega + nu), sinU = Math.sin(omega + nu);

  // Heliocentric ecliptic (X, Z in ecliptic plane, Y = ecliptic north)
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

  // Base ochre-rust Martian regolith gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.00, '#e8e2d8');
  grad.addColorStop(0.07, '#c77c4e');
  grad.addColorStop(0.28, '#b85c34');
  grad.addColorStop(0.50, '#c86b3c');
  grad.addColorStop(0.75, '#a9512b');
  grad.addColorStop(0.93, '#c77c4e');
  grad.addColorStop(1.00, '#efeae2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Deterministic pseudo-random helper
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296.0;
  };

  const lonLatToXY = (lon, lat) => [
    ((lon + 180.0) / 360.0) * w,
    ((90.0 - lat) / 180.0) * h
  ];

  // Broad dust & basaltic albedo patches
  for (let i = 0; i < 420; i++) {
    const x = rand() * w;
    const y = (0.08 + rand() * 0.84) * h;
    const rx = 25 + rand() * 140;
    const ry = 14 + rand() * 75;
    const dark = rand() > 0.48;
    ctx.fillStyle = dark ? 'rgba(92, 42, 24, 0.14)' : 'rgba(224, 146, 92, 0.14)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Major Martian albedo regions (Syrtis Major, Acidalia, Margaritifer, Hellas)
  const regions = [
    { lon: 69.5, lat: 8.4, rx: 115, ry: 75, col: 'rgba(68, 34, 22, 0.42)' },     // Syrtis Major
    { lon: -25.0, lat: 46.0, rx: 170, ry: 85, col: 'rgba(82, 42, 26, 0.34)' },   // Acidalia Planitia
    { lon: -110.0, lat: 5.0, rx: 160, ry: 115, col: 'rgba(218, 134, 82, 0.30)' },// Tharsis Rise
    { lon: 70.5, lat: -42.4, rx: 120, ry: 85, col: 'rgba(226, 162, 118, 0.32)' }, // Hellas Planitia
    { lon: 147.2, lat: 25.0, rx: 95, ry: 68, col: 'rgba(212, 128, 76, 0.28)' }   // Elysium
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

  // Valles Marineris equatorial canyon scar
  ctx.save();
  ctx.strokeStyle = 'rgba(58, 22, 12, 0.72)';
  ctx.lineWidth = 10;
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
  const og = ctx.createRadialGradient(ox, oy, 3, ox, oy, 36);
  og.addColorStop(0, 'rgba(72, 32, 18, 0.85)');
  og.addColorStop(0.28, 'rgba(210, 122, 72, 0.65)');
  og.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.arc(ox, oy, 36, 0, Math.PI * 2);
  ctx.fill();

  // Impact craters across southern highlands
  for (let i = 0; i < 650; i++) {
    const x = rand() * w;
    const y = (0.12 + rand() * 0.78) * h;
    const r = 1.5 + Math.pow(rand(), 3.0) * 14.0;
    ctx.strokeStyle = 'rgba(242, 182, 138, 0.22)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(65, 28, 14, 0.20)';
    ctx.beginPath();
    ctx.arc(x + r * 0.15, y + r * 0.15, r * 0.75, 0, Math.PI * 2);
    ctx.fill();
  }

  // Polar ice caps
  const nCap = ctx.createLinearGradient(0, 0, 0, h * 0.085);
  nCap.addColorStop(0, 'rgba(248, 246, 242, 0.96)');
  nCap.addColorStop(0.65, 'rgba(238, 230, 220, 0.78)');
  nCap.addColorStop(1, 'rgba(238, 230, 220, 0.0)');
  ctx.fillStyle = nCap;
  ctx.fillRect(0, 0, w, h * 0.085);

  const sCap = ctx.createLinearGradient(0, h, 0, h * 0.93);
  sCap.addColorStop(0, 'rgba(248, 246, 242, 0.94)');
  sCap.addColorStop(0.6, 'rgba(238, 230, 220, 0.72)');
  sCap.addColorStop(1, 'rgba(238, 230, 220, 0.0)');
  ctx.fillStyle = sCap;
  ctx.fillRect(0, h * 0.93, w, h * 0.07);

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

  const marsGeo = new THREE.SphereGeometry(R_MARS_GLOBE, 96, 64);
  const marsMat = new THREE.MeshStandardMaterial({
    map: marsTex,
    roughness: 0.92,
    metalness: 0.02
  });
  const marsMesh = new THREE.Mesh(marsGeo, marsMat);
  marsMesh.name = 'MarsGlobeMesh';
  marsMesh.rotation.z = MARS_AXIAL_TILT_DEG * DEG2RAD;
  marsGroup.add(marsMesh);

  // Subtle dusty salmon-amber Martian atmosphere limb
  const atmoGeo = new THREE.SphereGeometry(R_MARS_GLOBE * 1.022, 64, 48);
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color('#e08a58') } },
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
        float intensity = pow(rim, 3.2) * 0.52;
        gl_FragColor = vec4(uColor, intensity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide
  });
  const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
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
    color: 0xe06b42,
    transparent: true,
    opacity: 0.45,
    depthWrite: false
  });
  const orbitLine = new THREE.Line(orbitGeo, orbitMat);
  orbitLine.name = 'MarsHeliocentricOrbitLine';
  marsGroup.add(orbitLine);

  const sunOrigin = new THREE.Vector3();

  function getSunWorldCenter() {
    if (heliocentricSolarSystem && heliocentricSolarSystem.sunMesh && heliocentricSolarSystem.sunMesh.position.lengthSq() > 1.0) {
      return sunOrigin.copy(heliocentricSolarSystem.sunMesh.position);
    }
    if (sunUnitVec) {
      return sunOrigin.copy(sunUnitVec).normalize().multiplyScalar(AU_IN_UNITS);
    }
    return sunOrigin.set(AU_IN_UNITS, 0, 0);
  }

  function update(nowMs = Date.now(), showOrbitLines = true) {
    const sunPos = getSunWorldCenter();
    const st = computeMarsHeliocentricState(nowMs);

    marsMesh.position.set(
      sunPos.x + st.xUnits,
      sunPos.y + st.yUnits,
      sunPos.z + st.zUnits
    );
    orbitLine.position.copy(sunPos);
    orbitLine.visible = Boolean(showOrbitLines);

    // Real-time sidereal rotation
    const rotRad = ((nowMs / 1000.0) / MARS_SIDEREAL_PERIOD_SEC) * Math.PI * 2.0;
    marsMesh.rotation.y = rotRad % (Math.PI * 2.0);

    return {
      ...st,
      earthDistUnits: marsMesh.position.length(),
      earthDistKm: (marsMesh.position.length() / 100.0) * EARTH_RADIUS_KM
    };
  }

  update(Date.now(), true);

  return {
    marsGroup,
    marsMesh,
    orbitLine,
    radiusUnits: R_MARS_GLOBE,
    radiusKm: MARS_RADIUS_KM,
    semiMajorAu: MARS_SEMI_MAJOR_AU,
    update
  };
}
'''

with open(MARS_PATH, "w", encoding="utf-8") as f:
    f.write(mars_engine_code)
print("[OK] Created mars_engine.js (True-to-Scale 3D Mars)")

# ============================================================================
# 2. UPDATE index.html -> REV 6.7 + hidden #btn-focus-mars anchor
# ============================================================================
with open(INDEX_PATH, "r", encoding="utf-8") as f:
    html = f.read()

html = re.sub(r">REV\s+[0-9.]+</span>", ">REV 6.7</span>", html)

if 'id="btn-focus-mars"' not in html:
    html = html.replace(
        '<button id="btn-focus-cislunar" style="display:none;" aria-hidden="true"></button>',
        '<button id="btn-focus-cislunar" style="display:none;" aria-hidden="true"></button><button id="btn-focus-mars" style="display:none;" aria-hidden="true"></button>',
        1
    )
    print("[OK] Added #btn-focus-mars anchor to index.html")

with open(INDEX_PATH, "w", encoding="utf-8") as f:
    f.write(html)
print("[OK] Updated index.html -> REV 6.7")

# ============================================================================
# 3. UPDATE renderer.js -> Import, Init, Frame Lock, Solar System Catalog & Scale
# ============================================================================
with open(RENDERER_PATH, "r", encoding="utf-8") as f:
    js = f.read()

js = re.sub(r"REV\s*6\.6", "REV 6.7", js)

# 3a. Expand camera.far to 25,000,000 so Mars at conjunction (~6.3M units) is never clipped
js = js.replace("PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.01, 12000000)",
                "PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.01, 25000000)")

# 3b. Import mars_engine.js
mars_import = "import { createMarsPlanetarySystem, R_MARS_GLOBE, MARS_SURFACE_SITES } from './mars_engine.js';"
if mars_import not in js:
    js = js.replace(
        "import { createVenusPlanetarySystem, R_VENUS_GLOBE, VENUS_SURFACE_SITES } from './venus_engine.js';",
        "import { createVenusPlanetarySystem, R_VENUS_GLOBE, VENUS_SURFACE_SITES } from './venus_engine.js';\n" + mars_import,
        1
    )

# 3c. Hook Mars frame lock into requestAnimationFrame wrapper & exit buttons
if "window.__runMasterMarsFrameLock" not in js:
    js = js.replace(
        'if (window.__VENUS_LOCK_ACTIVE && typeof window.__runMasterVenusFrameLock === "function") {\n        window.__runMasterVenusFrameLock(timestamp);\n      }',
        'if (window.__VENUS_LOCK_ACTIVE && typeof window.__runMasterVenusFrameLock === "function") {\n        window.__runMasterVenusFrameLock(timestamp);\n      }\n      if (window.__MARS_LOCK_ACTIVE && typeof window.__runMasterMarsFrameLock === "function") {\n        window.__runMasterMarsFrameLock(timestamp);\n      }',
        1
    )

js = js.replace(
    '"#btn-focus-earth, #btn-focus-cislunar, #btn-focus-moon, #btn-focus-mercury, #btn-focus-venus, #btn-reset"',
    '"#btn-focus-earth, #btn-focus-cislunar, #btn-focus-moon, #btn-focus-mercury, #btn-focus-venus, #btn-focus-mars, #btn-reset"'
)

# 3d. Instantiate marsSystem right after venusSystem
mars_init = "const marsSystem = createMarsPlanetarySystem(globeGroup, renderer, solarState.sunUnitVec, heliocentricSolarSystem);\nwindow.__MARS_SYSTEM = marsSystem;"
if "window.__MARS_SYSTEM = marsSystem;" not in js:
    js = js.replace(
        "window.__VENUS_SYSTEM = venusSystem;",
        "window.__VENUS_SYSTEM = venusSystem;\n" + mars_init,
        1
    )

# 3e. Upgrade Mars in SOLAR_SYSTEM_CATALOG to 3D LIVE with navButtonId: 'btn-focus-mars'
old_mars_entry = """          id: 'mars', icon: '♂', name: 'Mars', type: 'Terrestrial Planet',
          orbitAu: '1.524 AU', radiusKm: 3389.5, period: '686.98 d', gravity: '3.72 m/s²',
          live3D: false, summary: 'Olympus Mons, Valles Marineris, Gale & Jezero Craters; 2 natural satellites.',"""

new_mars_entry = """          id: 'mars', icon: '♂', name: 'Mars', type: 'Terrestrial Planet',
          orbitAu: '1.524 AU', radiusKm: 3389.5, period: '686.98 d', gravity: '3.72 m/s²',
          navButtonId: 'btn-focus-mars', live3D: true, summary: 'True-to-scale 3D Mars (1.524 AU, R=3,389.5 km): Olympus Mons, Valles Marineris, Jezero & Gale Craters.',"""

if old_mars_entry in js:
    js = js.replace(old_mars_entry, new_mars_entry, 1)
    print("[OK] Upgraded Mars in Solar System Explorer to 3D LIVE")

# 3f. Append Mars 3D Camera Lock, Drag/Zoom & Telemetry Controller
MARS_S = "// === [START: MARS_3D_CONTROLLER_REV67] ==="
MARS_E = "// === [END: MARS_3D_CONTROLLER_REV67] ==="
js = strip_block(js, MARS_S, MARS_E).rstrip()

mars_controller_js = r'''

// === [START: MARS_3D_CONTROLLER_REV67] ===
(function installMars3DControllerRev67() {
  if (typeof marsSystem === 'undefined' || !marsSystem) return;

  window.__MARS_LOCK_ACTIVE = false;
  window.__MARS_ALT_UNITS = 165.0;
  window.__MARS_TARGET_ALT = 165.0;
  window.__MARS_ROT_LAT = 12.0;
  window.__MARS_ROT_LON = -45.0;
  let marsDragging = false;
  let marsLastX = 0;
  let marsLastY = 0;
  let lastMarsCardMs = 0;

  function updateMarsTelemetryCard(st) {
    const card = document.getElementById('selected-card');
    if (!card || !st) return;
    card.style.display = 'block';
    card.style.borderColor = '#e06b42';
    const earthKm = Math.round(st.earthDistKm || 0);
    const lightMin = (earthKm / 299792.458 / 60.0).toFixed(2);
    const sitesStr = MARS_SURFACE_SITES.slice(0, 5).map((s) => `${s.name} (${s.lat.toFixed(1)}°, ${s.lon.toFixed(1)}°)`).join(' &bull; ');

    const nameEl = document.getElementById('card-name');
    const detEl = document.getElementById('card-details');
    if (nameEl) nameEl.innerHTML = `♂ Planet Mars — <span style="color:#fdba74; font-family:monospace; font-size:11px;">[1:1 TRUE SCALE • 3D LIVE]</span>`;
    if (detEl) {
      detEl.innerHTML =
        `<b>Heliocentric Distance:</b> <span style="color:#fde047; font-family:monospace;">${st.rAu.toFixed(4)} AU (${Math.round(st.distanceKm).toLocaleString()} km)</span> &bull; ` +
        `<b>Earth–Mars Distance:</b> <span style="color:#7dd3fc; font-family:monospace;">${earthKm.toLocaleString()} km (${lightMin} lt-min)</span><br/>` +
        `<b>Mean Radius:</b> <span style="color:#f8fafc; font-family:monospace;">3,389.5 km (${R_MARS_GLOBE.toFixed(2)} units = 0.532 R⊕)</span> &bull; ` +
        `<b>Sidereal Day:</b> <span style="color:#a7f3d0; font-family:monospace;">24h 37m 23s (Tilt 25.19°)</span><br/>` +
        `<b>Camera Altitude:</b> <span style="color:#fdba74; font-family:monospace;">${Math.round((window.__MARS_ALT_UNITS / 100.0) * 6371.0).toLocaleString()} km</span> (Drag to rotate • Wheel to zoom)<br/>` +
        `<b>Major Landmarks:</b> <span style="color:#cbd5e1; font-size:10.3px;">${sitesStr}</span>`;
    }
  }

  window.__activateMarsView = function activateMarsView(ev) {
    if (ev) {
      ev.preventDefault();
      ev.stopPropagation();
    }
    if (window.__SUN_LOCK_ACTIVE && typeof window.__exitSunSpotsView === 'function') {
      window.__exitSunSpotsView('EARTH');
    }
    window.__VENUS_LOCK_ACTIVE = false;
    window.__MARS_LOCK_ACTIVE = true;
    window.__MARS_ALT_UNITS = 165.0;
    window.__MARS_TARGET_ALT = 165.0;
    if (typeof lunarCameraState !== 'undefined') {
      lunarCameraState.focusMode = 'MARS';
    }
    const st = marsSystem.update(Date.now(), typeof lunarCameraState !== 'undefined' ? lunarCameraState.showOrbitLines : true);
    updateMarsTelemetryCard(st);
    const subEl = document.getElementById('status-subtitle');
    if (subEl) subEl.textContent = '♂ 3D Mars Active (True 1:1 Scale • 1.524 AU) — Drag to rotate, Wheel to zoom';
  };

  window.__runMasterMarsFrameLock = function runMasterMarsFrameLock(timestamp) {
    const showOrbits = typeof lunarCameraState !== 'undefined' ? Boolean(lunarCameraState.showOrbitLines) : true;
    const st = marsSystem.update(Date.now(), showOrbits);
    if (!window.__MARS_LOCK_ACTIVE) return;

    window.__MARS_ALT_UNITS += (window.__MARS_TARGET_ALT - window.__MARS_ALT_UNITS) * 0.18;
    const rCam = R_MARS_GLOBE + window.__MARS_ALT_UNITS;
    const phi = (90.0 - window.__MARS_ROT_LAT) * DEG2RAD;
    const theta = (window.__MARS_ROT_LON + 180.0) * DEG2RAD;

    const mPos = marsSystem.marsMesh.position;
    camera.position.set(
      mPos.x - rCam * Math.sin(phi) * Math.cos(theta),
      mPos.y + rCam * Math.cos(phi),
      mPos.z + rCam * Math.sin(phi) * Math.sin(theta)
    );
    camera.up.set(0, 1, 0);
    camera.lookAt(mPos);
    camera.updateMatrixWorld(true);

    if (timestamp - lastMarsCardMs > 800) {
      lastMarsCardMs = timestamp;
      updateMarsTelemetryCard(st);
    }
  };

  // Keep Mars orbiting smoothly in real time even when viewing Earth, Moon, Mercury, Venus, or Sun
  const _origRenderMars = renderer.render.bind(renderer);
  renderer.render = function renderWithLiveMarsOrbit(scn, cam) {
    const showOrbits = typeof lunarCameraState !== 'undefined' ? Boolean(lunarCameraState.showOrbitLines) : true;
    marsSystem.update(Date.now(), showOrbits);
    return _origRenderMars(scn, cam);
  };

  // Capture-phase click, drag & wheel listeners for Mars
  window.addEventListener('click', (ev) => {
    const t = ev.target;
    if (!t || typeof t.closest !== 'function') return;
    if (t.closest('#btn-focus-mars')) {
      window.__activateMarsView(ev);
      return;
    }
    if (t.closest('#btn-focus-earth, #btn-focus-cislunar, #btn-focus-moon, #btn-focus-mercury, #btn-focus-venus, #btn-focus-sun, #btn-reset')) {
      window.__MARS_LOCK_ACTIVE = false;
    }
  }, true);

  window.addEventListener('wheel', (ev) => {
    if (!window.__MARS_LOCK_ACTIVE) return;
    const t = ev.target;
    if (t && typeof t.closest === 'function' && t.closest('.hud-panel, #selected-card, #solar-system-panel')) return;
    ev.preventDefault();
    ev.stopPropagation();
    const factor = ev.deltaY < 0 ? 0.85 : 1.18;
    window.__MARS_TARGET_ALT = THREE.MathUtils.clamp(window.__MARS_TARGET_ALT * factor, 6.0, 250000.0);
  }, { passive: false, capture: true });

  window.addEventListener('pointerdown', (ev) => {
    if (!window.__MARS_LOCK_ACTIVE || ev.button !== 0) return;
    const t = ev.target;
    if (t && typeof t.closest === 'function' && t.closest('.hud-panel, #selected-card, #solar-system-panel')) return;
    marsDragging = true;
    marsLastX = ev.clientX;
    marsLastY = ev.clientY;
  }, true);

  window.addEventListener('pointermove', (ev) => {
    if (!window.__MARS_LOCK_ACTIVE || !marsDragging) return;
    const dx = ev.clientX - marsLastX;
    const dy = ev.clientY - marsLastY;
    marsLastX = ev.clientX;
    marsLastY = ev.clientY;
    const degPerPx = 0.25 * THREE.MathUtils.clamp(window.__MARS_ALT_UNITS / 165.0, 0.08, 1.2);
    window.__MARS_ROT_LON = ((window.__MARS_ROT_LON - dx * degPerPx + 540.0) % 360.0) - 180.0;
    window.__MARS_ROT_LAT = THREE.MathUtils.clamp(window.__MARS_ROT_LAT + dy * degPerPx, -85.0, 85.0);
  }, true);

  const stopMarsDrag = () => { marsDragging = false; };
  window.addEventListener('pointerup', stopMarsDrag, true);
  window.addEventListener('pointercancel', stopMarsDrag, true);
  window.addEventListener('blur', stopMarsDrag, true);

  console.log('[MARS REV 6.7 DIAG]', {
    radiusUnits: Number(R_MARS_GLOBE.toFixed(3)),
    radiusKm: 3389.5,
    semiMajorAu: 1.523679,
    orbitUnits: Math.round(1.523679 * 2348106.59)
  });
})();
// === [END: MARS_3D_CONTROLLER_REV67] ===
'''

js = js + mars_controller_js
with open(RENDERER_PATH, "w", encoding="utf-8") as f:
    f.write(js)
print("[OK] Patched renderer.js -> REV 6.7 True-to-Scale Mars")

# ============================================================================
# 4. SYNC Globe XML Prompt.xml (Instruction #6)
# ============================================================================
if os.path.exists(XML_PATH):
    def sync_file_to_xml(xml_text, file_path_attr, lang, content):
        safe_content = content.replace("]]>", "]]]]><![CDATA[>")
        block = f'<file path="{file_path_attr}" language="{lang}">\n      <![CDATA[\n{safe_content}\n      ]]>\n    </file>'
        tag = f'<file path="{file_path_attr}"'
        start_idx = xml_text.find(tag)
        if start_idx != -1:
            next_file = xml_text.find('<file path="', start_idx + 20)
            input_end = xml_text.find("</input_data>", start_idx)
            end_idx = next_file if (next_file != -1 and next_file < input_end) else input_end
            return xml_text[:start_idx] + block + "\n\n    " + xml_text[end_idx:]
        input_end = xml_text.rfind("</input_data>")
        return xml_text[:input_end] + "\n    " + block + "\n  " + xml_text[input_end:]

    with open(XML_PATH, "r", encoding="utf-8") as f:
        xml = f.read()
    xml = sync_file_to_xml(xml, "index.html", "html", html)
    xml = sync_file_to_xml(xml, "renderer.js", "javascript", js)
    xml = sync_file_to_xml(xml, "mars_engine.js", "javascript", mars_engine_code)
    with open(XML_PATH, "w", encoding="utf-8") as f:
        f.write(xml)
    print("[OK] Synced Globe XML Prompt.xml (REV 6.7)")
