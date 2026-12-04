/**
 * @file lunar_engine.js
 * @module LunarEngine
 * @description
 * True-Scale 3D Lunar Ephemeris, Optical Libration & NASA Moon Trek WMTS Multi-Zoom Tile Pyramid Engine.
 *
 * Responsibilities:
 * 1. Computes real-time geocentric lunar distance, sub-Earth optical libration, sub-solar phase,
 *    and 3D orbital ring geometry (`R_MOON_GLOBE = 27.2704` scene units = 1,737.4 km).
 * 2. Streams 256×256 NASA JPL `LRO_WAC_Mosaic_Global_303ppd_v02` WMTS tiles (`z=0..7`, up to 65K
 *    effective resolution) via Electron IPC (`moon:fetchTile`) with Apollo/Artemis landing landmarks.
 */
import * as THREE from './node_modules/three/build/three.module.js';
console.info('[LUNAR ENGINE] NASA Moon Trek LRO WAC WMTS tile pyramid & optical libration solver loaded.');

export const R_EARTH_UNITS = 100.0;
export const EARTH_RADIUS_KM = 6371.0;
export const MOON_RADIUS_KM = 1737.4;
export const R_MOON_GLOBE = (MOON_RADIUS_KM / EARTH_RADIUS_KM) * R_EARTH_UNITS; // 27.2704 units

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;

export const LUNAR_SURFACE_SITES = [
  { callSign: "APOLLO 11", name: "Mare Tranquillitatis", mission: "First Crewed Landing (1969)", lat: 0.6741, lon: 23.4730, type: "APOLLO" },
  { callSign: "APOLLO 12", name: "Oceanus Procellarum", mission: "Precision Intrepid Landing (1969)", lat: -3.0124, lon: -23.4216, type: "APOLLO" },
  { callSign: "APOLLO 14", name: "Fra Mauro Highlands", mission: "Shepard & Mitchell (1971)", lat: -3.6453, lon: -17.4714, type: "APOLLO" },
  { callSign: "APOLLO 15", name: "Hadley-Apennine Rille", mission: "First Lunar Roving Vehicle (1971)", lat: 26.1322, lon: 3.6339, type: "APOLLO" },
  { callSign: "APOLLO 16", name: "Descartes Highlands", mission: "Young & Duke Highlands (1972)", lat: -8.9730, lon: 15.5002, type: "APOLLO" },
  { callSign: "APOLLO 17", name: "Taurus-Littrow Valley", mission: "Cernan & Schmitt Geology (1972)", lat: 20.1908, lon: 30.7717, type: "APOLLO" },
  { callSign: "TYCHO CRATER", name: "85 km Ray Impact Basin", mission: "Southern Highlands Ray System", lat: -43.31, lon: -11.36, type: "CRATER" },
  { callSign: "COPERNICUS", name: "93 km Terraced Basin", mission: "Eastern Procellarum Landmark", lat: 9.62, lon: -20.08, type: "CRATER" },
  { callSign: "PLATO CRATER", name: "101 km Dark-Floored Basin", mission: "Northern Mare Imbrium Rim", lat: 51.6, lon: -9.3, type: "CRATER" },
  { callSign: "KEPLER CRATER", name: "32 km Ray Crater", mission: "Western Procellarum Ray System", lat: 8.1, lon: -38.0, type: "CRATER" },
  { callSign: "ARISTARCHUS", name: "40 km Bright Plateau", mission: "Brightest Lunar Albedo Feature", lat: 23.7, lon: -47.4, type: "CRATER" },
  { callSign: "SHACKLETON", name: "Artemis South Pole Rim", mission: "Permanent Shadow Water-Ice Basin", lat: -89.54, lon: 0.0, type: "ARTEMIS" },
  { callSign: "TSIOLKOVSKY", name: "180 km Far-Side Basin", mission: "Prominent Far-Side Dark Mare Floor", lat: -20.38, lon: 128.97, type: "CRATER" },
  { callSign: "CHANG'E 4", name: "Von Karman Crater (Far Side)", mission: "First Lunar Far-Side Lander", lat: -45.457, lon: 177.588, type: "LANDER" },
  { callSign: "MARE IMBRIUM", name: "Sea of Showers (1,145 km)", mission: "2nd Largest Lunar Basalt Basin", lat: 34.7, lon: -15.6, type: "MARE" },
  { callSign: "OCEANUS PROCELLARUM", name: "Ocean of Storms (2,500 km)", mission: "Largest Lunar Basalt Flood Plain", lat: 18.4, lon: -57.4, type: "MARE" },
  { callSign: "MARE SERENITATIS", name: "Sea of Serenity (674 km)", mission: "Mascon Basalt Impact Basin", lat: 28.0, lon: 17.5, type: "MARE" },
  { callSign: "MARE TRANQUILLITATIS", name: "Sea of Tranquility (873 km)", mission: "Titanium-Rich Basalt Basin", lat: 8.5, lon: 31.4, type: "MARE" },
  { callSign: "MARE CRISIUM", name: "Sea of Crises (555 km)", mission: "Isolated NE Lunar Basin", lat: 17.0, lon: 59.1, type: "MARE" },
  { callSign: "MARE NUBIUM", name: "Sea of Clouds (715 km)", mission: "Southern Near-Side Basalt Basin", lat: -21.3, lon: -16.6, type: "MARE" },
  { callSign: "MARE HUMORUM", name: "Sea of Moisture (425 km)", mission: "Concentric Rille Basalt Basin", lat: -24.4, lon: -38.6, type: "MARE" },
  { callSign: "MARE FECUNDITATIS", name: "Sea of Fertility (840 km)", mission: "Eastern Near-Side Mare", lat: -7.8, lon: 53.7, type: "MARE" }
];

function normalizeDeg(deg) {
  return ((deg % 360.0) + 360.0) % 360.0;
}

export function latLonToVector3OnSphere(lat, lon, radius, target = new THREE.Vector3()) {
  const phi = (90.0 - lat) * DEG2RAD;
  const theta = (lon + 180.0) * DEG2RAD;
  const sinPhi = Math.sin(phi);
  target.set(
    -radius * sinPhi * Math.cos(theta),
     radius * Math.cos(phi),
     radius * sinPhi * Math.sin(theta)
  );
  return target;
}

export function computeRealTimeLunarEphemeris(dateObj = new Date()) {
  const ms = dateObj.getTime();
  const jd = ms / 86400000.0 + 2440587.5;
  const T = (jd - 2451545.0) / 36525.0;

  const Lprime = normalizeDeg(218.3164477 + 481267.88123421 * T);
  const D = normalizeDeg(297.8501921 + 445267.1114034 * T);
  const M = normalizeDeg(357.5291092 + 35999.0502909 * T);
  const Mprime = normalizeDeg(134.9633964 + 477198.8675055 * T);
  const F = normalizeDeg(93.2720950 + 483202.0175233 * T);

  const Dr = D * DEG2RAD, Mr = M * DEG2RAD, Mpr = Mprime * DEG2RAD, Fr = F * DEG2RAD;

  const dLon =
    6.288774 * Math.sin(Mpr) + 1.274027 * Math.sin(2 * Dr - Mpr) +
    0.658314 * Math.sin(2 * Dr) + 0.213618 * Math.sin(2 * Mpr) -
    0.185116 * Math.sin(Mr) - 0.114332 * Math.sin(2 * Fr);

  const dLat =
    5.128122 * Math.sin(Fr) + 0.280602 * Math.sin(Mpr + Fr) +
    0.277693 * Math.sin(Mpr - Fr) + 0.173237 * Math.sin(2 * Dr - Fr);

  const dDistKm =
    -20905.355 * Math.cos(Mpr) - 3699.111 * Math.cos(2 * Dr - Mpr) -
    2955.968 * Math.cos(2 * Dr) - 569.925 * Math.cos(2 * Mpr);

  const eclLonDeg = normalizeDeg(Lprime + dLon);
  const eclLatDeg = dLat;
  const distanceKm = 385000.56 + dDistKm;
  const distanceUnits = (distanceKm / EARTH_RADIUS_KM) * R_EARTH_UNITS;

  const eps = (23.4392911 - 0.0130042 * T) * DEG2RAD;
  const lam = eclLonDeg * DEG2RAD, beta = eclLatDeg * DEG2RAD;

  const sinDec = Math.sin(beta) * Math.cos(eps) + Math.cos(beta) * Math.sin(eps) * Math.sin(lam);
  const decRad = Math.asin(THREE.MathUtils.clamp(sinDec, -1.0, 1.0));
  const raDeg = normalizeDeg(Math.atan2(Math.sin(lam) * Math.cos(eps) - Math.tan(beta) * Math.sin(eps), Math.cos(lam)) * RAD2DEG);

  const gmstDeg = normalizeDeg(280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * T * T);
  const subEarthLat = decRad * RAD2DEG;
  const subEarthLon = ((raDeg - gmstDeg + 540.0) % 360.0) - 180.0;

  const sunEclLon = normalizeDeg(280.46646 + 36000.76983 * T + 1.914602 * Math.sin(Mr));
  const elongationDeg = normalizeDeg(eclLonDeg - sunEclLon);
  const illuminatedFraction = (1.0 + Math.cos((180.0 - elongationDeg) * DEG2RAD)) * 0.5;
  const lunarAgeDays = (elongationDeg / 360.0) * 29.530588853;

  let phaseName = "Waxing Crescent 🌒";
  if (elongationDeg < 11.25 || elongationDeg >= 348.75) phaseName = "New Moon 🌑";
  else if (elongationDeg < 78.75) phaseName = "Waxing Crescent 🌒";
  else if (elongationDeg < 101.25) phaseName = "First Quarter 🌓";
  else if (elongationDeg < 168.75) phaseName = "Waxing Gibbous 🌔";
  else if (elongationDeg < 191.25) phaseName = "Full Moon 🌕";
  else if (elongationDeg < 258.75) phaseName = "Waning Gibbous 🌖";
  else if (elongationDeg < 281.25) phaseName = "Last Quarter 🌗";
  else phaseName = "Waning Crescent 🌘";

  const worldPos = latLonToVector3OnSphere(subEarthLat, subEarthLon, distanceUnits);

  return {
    subEarthLat, subEarthLon, distanceKm, distanceUnits,
    earthRadii: distanceKm / EARTH_RADIUS_KM,
    illuminatedFraction,
    illuminatedPct: (illuminatedFraction * 100.0).toFixed(1),
    lunarAgeDays: lunarAgeDays.toFixed(1),
    phaseName, raDeg, decDeg: subEarthLat, worldPos
  };
}

// Fetch a single 256x256 NASA Moon Trek WMTS tile (via main.js disk cache or direct HTTPS fallback)
async function loadNasaTrekTileImage(z, y, x) {
  const directUrl = `https://trek.nasa.gov/tiles/Moon/EQ/LRO_WAC_Mosaic_Global_303ppd_v02/1.0.0/default/default028mm/${z}/${y}/${x}.jpg`;
  let srcUrl = directUrl;

  if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchLunarTile === 'function') {
    try {
      const res = await window.globeDesktopAPI.fetchLunarTile(z, y, x);
      if (res && res.dataUrl) srcUrl = res.dataUrl;
    } catch (_e) {}
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = srcUrl;
  });
}

// Shared shader code for both the base Moon globe and high-resolution WMTS tile patches
const LUNAR_TILE_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const LUNAR_TILE_FRAGMENT_SHADER = `
  uniform sampler2D uLunarMap;
  uniform vec2 uTexSize;
  uniform vec3 uSunDir;
  uniform float uShowNight;
  uniform float uShowTerminator;
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 c0 = texture2D(uLunarMap, vUv).rgb;

    // 1. Crisp 5-tap unsharp mask for crater rims and rilles
    vec2 stepUv = 0.85 / uTexSize;
    vec3 neigh = 0.25 * (
      texture2D(uLunarMap, vUv + vec2(stepUv.x, 0.0)).rgb +
      texture2D(uLunarMap, vUv - vec2(stepUv.x, 0.0)).rgb +
      texture2D(uLunarMap, vUv + vec2(0.0, stepUv.y)).rgb +
      texture2D(uLunarMap, vUv - vec2(0.0, stepUv.y)).rgb
    );
    vec3 col = clamp(c0 + (c0 - neigh) * 0.55, 0.0, 1.0);

    // 2. High-key shadow lift + screen blend so dark NASA LRO WAC tiles look bright & silvery
    //    Screen-blend formula: 1 - (1 - x) * (1 - k * x) lifts dark maria without blowing out bright crater rays
    col = pow(col, vec3(0.55));
    col = 1.0 - (1.0 - col) * (1.0 - col * 0.65);
    col = clamp(col * 1.18 + vec3(0.06), 0.14, 0.99);

    // 3. Solar Terminator & subtle Night tint (keeps night side at 90% full brightness)
    float ndotl = dot(N, normalize(uSunDir));
    float termLine = uShowTerminator * (1.0 - smoothstep(0.0, 0.016, abs(ndotl)));
    float nightMask = uShowNight * (1.0 - smoothstep(-0.02, 0.02, ndotl));

    col = mix(col, col * vec3(0.88, 0.92, 0.98), nightMask * 0.12);
    col = mix(col, vec3(0.98, 0.78, 0.18), termLine * 0.85);

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

export function createTrueScaleLunarSystem(globeGroup, renderer, sunUnitVec) {
  const lunarSystemGroup = new THREE.Group();
  globeGroup.add(lunarSystemGroup);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Base 4096x2048 Canvas stitched from NASA Moon Trek z=3 (16x8 = 128 tiles)
  const moonCanvas = document.createElement('canvas');
  moonCanvas.width = 4096;
  moonCanvas.height = 2048;
  const baseCtx = moonCanvas.getContext('2d');
  baseCtx.fillStyle = '#b8b5ad';
  baseCtx.fillRect(0, 0, 4096, 2048);

  const moonTexture = new THREE.CanvasTexture(moonCanvas);
  moonTexture.colorSpace = THREE.NoColorSpace;
  moonTexture.anisotropy = maxAniso;
  moonTexture.minFilter = THREE.LinearMipmapLinearFilter;
  moonTexture.magFilter = THREE.LinearFilter;
  moonTexture.generateMipmaps = true;

  const sharedUniforms = {
    uSunDir: { value: sunUnitVec },
    uShowNight: { value: 1.0 },
    uShowTerminator: { value: 1.0 }
  };

  const moonSurfaceMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uLunarMap: { value: moonTexture },
      uTexSize: { value: new THREE.Vector2(4096.0, 2048.0) },
      uSunDir: sharedUniforms.uSunDir,
      uShowNight: sharedUniforms.uShowNight,
      uShowTerminator: sharedUniforms.uShowTerminator
    },
    vertexShader: LUNAR_TILE_VERTEX_SHADER,
    fragmentShader: LUNAR_TILE_FRAGMENT_SHADER,
    transparent: false,
    depthTest: true,
    depthWrite: true
  });

  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(R_MOON_GLOBE, 160, 120),
    moonSurfaceMaterial
  );
  moonMesh.renderOrder = 55;
  lunarSystemGroup.add(moonMesh);

  // Child group attached directly to moonMesh for high-zoom WMTS spherical tile patches (z=4..7)
  const lunarTilesGroup = new THREE.Group();
  moonMesh.add(lunarTilesGroup);

  // 1. Progressive Base Globe Tile Stitcher:
  //    First loads z=2 (8x4 = 32 tiles) for instant global coverage, then stitches z=3 (16x8 = 128 tiles = 4096x2048)
  async function stitchBasePyramidLevel(zLevel) {
    const cols = 1 << (zLevel + 1);
    const rows = 1 << zLevel;
    const tileW = moonCanvas.width / cols;
    const tileH = moonCanvas.height / rows;
    const jobs = [];
    let pendingNeedsUpdate = 0;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        jobs.push(
          loadNasaTrekTileImage(zLevel, r, c)
            .then((img) => {
              baseCtx.drawImage(img, c * tileW, r * tileH, tileW, tileH);
              pendingNeedsUpdate++;
              if (pendingNeedsUpdate % 8 === 0) moonTexture.needsUpdate = true;
            })
            .catch(() => {})
        );
      }
    }
    await Promise.allSettled(jobs);
    moonTexture.needsUpdate = true;
  }

  // Lazy On-Demand Base Lunar Mosaic Loader:
  // Only downloads NASA Moon Trek z=2 & z=3 tiles when the user actually activates
  // Moon Globe or Cislunar mode!
  let baseLunarMosaicLoaded = false;
  function ensureBaseLunarMosaicLoaded() {
    if (baseLunarMosaicLoaded) return;
    baseLunarMosaicLoaded = true;
    console.log("[LUNAR ENGINE] On-demand loading NASA Moon Trek base mosaic (z=2..3)...");
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchLunarTexture === 'function') {
      window.globeDesktopAPI.fetchLunarTexture().then((res) => {
        if (res && res.dataUrl) {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            baseCtx.drawImage(img, 0, 0, moonCanvas.width, moonCanvas.height);
            moonTexture.needsUpdate = true;
            stitchBasePyramidLevel(2).then(() => stitchBasePyramidLevel(3));
          };
          img.src = res.dataUrl;
        } else {
          stitchBasePyramidLevel(2).then(() => stitchBasePyramidLevel(3));
        }
      }).catch(() => {
        stitchBasePyramidLevel(2).then(() => stitchBasePyramidLevel(3));
      });
    } else {
      stitchBasePyramidLevel(2).then(() => stitchBasePyramidLevel(3));
    }
  }

  // ============================================================================
  // 2. DYNAMIC VIEWPORT WMTS TILE STREAMING ENGINE (z=4, 5, 6, 7 -> up to 65K!)
  // ============================================================================
  const lunarTileCache = new Map(); // key: "z/y/x" -> { mesh, z, y, x, loaded, lastUsed }
  let lastLunarViewportSig = '';
  let activeLunarZoom = 3;

  function chooseLunarTileZoom(moonAltUnits) {
    // moonAltUnits: 1.0 unit = 63.71 km
    if (moonAltUnits > 22.0) return 3; // > 1,400 km: base 4096x2048 z=3 mosaic is already 1:1
    if (moonAltUnits > 10.0) return 4; // 640 - 1,400 km: z=4 (8,192 x 4,096)
    if (moonAltUnits > 4.2)  return 5; // 270 - 640 km:   z=5 (16,384 x 8,192)
    if (moonAltUnits > 1.6)  return 6; // 100 - 270 km:   z=6 (32,768 x 16,384)
    return 7;                          // < 100 km:       z=7 (65,536 x 32,768 — 100m/px LRO WAC!)
  }

  function createLunarTileSectorGeometry(z, row, col) {
    const numRows = 1 << z;
    const numCols = 1 << (z + 1);
    const dLonDeg = 360.0 / numCols;
    const dLatDeg = 180.0 / numRows;

    const lonMin = -180.0 + col * dLonDeg;
    const latMax = 90.0 - row * dLatDeg;

    const phiStart = (90.0 - latMax) * DEG2RAD;
    const phiLength = dLatDeg * DEG2RAD;
    const thetaStart = (lonMin + 180.0) * DEG2RAD;
    const thetaLength = dLonDeg * DEG2RAD;

    // Slight radius offset per zoom level so higher-zoom tiles sit cleanly above lower-zoom tiles
    const rTile = R_MOON_GLOBE * (1.0 + 0.00035 * (z - 2));
    return new THREE.SphereGeometry(rTile, 20, 20, thetaStart, thetaLength, phiStart, phiLength);
  }

  function updateLunarTileEngine(camLat, camLon, moonAltUnits) {
    if (typeof ensureBaseLunarMosaicLoaded === "function") ensureBaseLunarMosaicLoaded();
    const targetZ = chooseLunarTileZoom(moonAltUnits);
    activeLunarZoom = targetZ;

    if (targetZ <= 3) {
      lunarTilesGroup.visible = false;
      return { zoom: 3, activeTiles: 128 };
    }

    lunarTilesGroup.visible = true;
    const numRows = 1 << targetZ;
    const numCols = 1 << (targetZ + 1);
    const dLon = 360.0 / numCols;
    const dLat = 180.0 / numRows;

    const centerCol = Math.floor(((camLon + 180.0) / 360.0) * numCols);
    const centerRow = Math.floor(((90.0 - camLat) / 180.0) * numRows);

    const sig = `${targetZ}:${centerRow}:${centerCol}`;
    if (sig === lastLunarViewportSig) {
      return { zoom: targetZ, activeTiles: lunarTileCache.size };
    }
    lastLunarViewportSig = sig;

    const neededKeys = new Set();
    const radiusPad = targetZ >= 6 ? 3 : 2;
    const now = performance.now();

    for (let dr = -radiusPad; dr <= radiusPad; dr++) {
      const r = centerRow + dr;
      if (r < 0 || r >= numRows) continue;
      for (let dc = -radiusPad; dc <= radiusPad; dc++) {
        const c = (centerCol + dc + numCols) % numCols;
        const key = `${targetZ}/${r}/${c}`;
        neededKeys.add(key);

        if (lunarTileCache.has(key)) {
          const entry = lunarTileCache.get(key);
          entry.lastUsed = now;
          if (entry.mesh) entry.mesh.visible = entry.loaded;
          continue;
        }

        const entry = { key, z: targetZ, y: r, x: c, mesh: null, loaded: false, lastUsed: now };
        lunarTileCache.set(key, entry);

        loadNasaTrekTileImage(targetZ, r, c)
          .then((img) => {
            if (!lunarTileCache.has(key)) return;
            const tex = new THREE.Texture(img);
            tex.colorSpace = THREE.NoColorSpace;
            tex.anisotropy = maxAniso;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.wrapS = THREE.ClampToEdgeWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            tex.generateMipmaps = true;
            tex.needsUpdate = true;

            const geo = createLunarTileSectorGeometry(targetZ, r, c);
            const mat = new THREE.ShaderMaterial({
              uniforms: {
                uLunarMap: { value: tex },
                uTexSize: { value: new THREE.Vector2(256.0, 256.0) },
                uSunDir: sharedUniforms.uSunDir,
                uShowNight: sharedUniforms.uShowNight,
                uShowTerminator: sharedUniforms.uShowTerminator
              },
              vertexShader: LUNAR_TILE_VERTEX_SHADER,
              fragmentShader: LUNAR_TILE_FRAGMENT_SHADER,
              transparent: false,
              depthTest: true,
              depthWrite: true,
              polygonOffset: true,
              polygonOffsetFactor: -(targetZ - 2),
              polygonOffsetUnits: -(targetZ - 2)
            });

            const mesh = new THREE.Mesh(geo, mat);
            mesh.renderOrder = 55 + (targetZ - 3);
            entry.mesh = mesh;
            entry.loaded = true;
            mesh.visible = neededKeys.has(key);
            lunarTilesGroup.add(mesh);
          })
          .catch(() => {
            lunarTileCache.delete(key);
          });
      }
    }

    // Hide non-visible tiles and prune old cache entries if > 180 tiles
    for (const [k, entry] of lunarTileCache.entries()) {
      if (!neededKeys.has(k)) {
        // Keep parent zoom tile visible briefly if child tiles are still loading
        if (entry.mesh) entry.mesh.visible = false;
      }
    }

    if (lunarTileCache.size > 180) {
      const sorted = Array.from(lunarTileCache.values()).sort((a, b) => a.lastUsed - b.lastUsed);
      for (let i = 0; i < sorted.length - 120; i++) {
        const victim = sorted[i];
        if (neededKeys.has(victim.key)) continue;
        if (victim.mesh) {
          lunarTilesGroup.remove(victim.mesh);
          victim.mesh.geometry.dispose();
          if (victim.mesh.material.uniforms?.uLunarMap?.value) {
            victim.mesh.material.uniforms.uLunarMap.value.dispose();
          }
          victim.mesh.material.dispose();
        }
        lunarTileCache.delete(victim.key);
      }
    }

    return { zoom: targetZ, activeTiles: lunarTileCache.size };
  }

  const moonNightMesh = new THREE.Group();
  moonMesh.add(moonNightMesh);

  const orbitRingGeo = new THREE.BufferGeometry();
  const orbitTrajectoryLine = new THREE.Line(
    orbitRingGeo,
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.48, depthTest: true })
  );
  orbitTrajectoryLine.renderOrder = 45;
  lunarSystemGroup.add(orbitTrajectoryLine);

  const earthMoonLineGeo = new THREE.BufferGeometry();
  earthMoonLineGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0], 3));
  const earthMoonLine = new THREE.Line(
    earthMoonLineGeo,
    new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.42 })
  );
  lunarSystemGroup.add(earthMoonLine);

  function rebuildOrbitalTrajectoryRing(nowMs) {
    const pts = [];
    const periodMs = 27.321661 * 86400000.0;
    const baseEph = computeRealTimeLunarEphemeris(new Date(nowMs));
    const baseGmstOffset = baseEph.raDeg - baseEph.subEarthLon;
    for (let i = 0; i <= 180; i++) {
      const sampleTime = nowMs + ((i / 180.0) - 0.5) * periodMs;
      const eph = computeRealTimeLunarEphemeris(new Date(sampleTime));
      const inertialLon = ((eph.raDeg - baseGmstOffset + 540.0) % 360.0) - 180.0;
      const p = latLonToVector3OnSphere(eph.subEarthLat, inertialLon, eph.distanceUnits);
      pts.push(p.x, p.y, p.z);
    }
    orbitRingGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    orbitRingGeo.computeBoundingSphere();
  }

  let lastOrbitRebuildMs = 0;
  let latestTelemetry = computeRealTimeLunarEphemeris(new Date());

  function updateLunarSystem(nowMs, sunVec, showTerminator = true, showNightTint = true) {
    sharedUniforms.uSunDir.value.copy(sunVec);
    sharedUniforms.uShowTerminator.value = showTerminator ? 1.0 : 0.0;
    sharedUniforms.uShowNight.value = showNightTint ? 1.0 : 0.0;

    const eph = computeRealTimeLunarEphemeris(new Date());
    latestTelemetry = eph;

    moonMesh.position.copy(eph.worldPos);
    moonMesh.up.set(0, 1, 0);
    moonMesh.lookAt(0, 0, 0);
    moonMesh.rotateY(-Math.PI * 0.5);
    moonMesh.updateMatrixWorld(true);

    const posArr = earthMoonLineGeo.attributes.position.array;
    const subPt = latLonToVector3OnSphere(eph.subEarthLat, eph.subEarthLon, R_EARTH_UNITS);
    posArr[0] = subPt.x; posArr[1] = subPt.y; posArr[2] = subPt.z;
    posArr[3] = eph.worldPos.x; posArr[4] = eph.worldPos.y; posArr[5] = eph.worldPos.z;
    earthMoonLineGeo.attributes.position.needsUpdate = true;

    if (nowMs - lastOrbitRebuildMs > 30000 || lastOrbitRebuildMs === 0) {
      lastOrbitRebuildMs = nowMs;
      rebuildOrbitalTrajectoryRing(Date.now());
    }
    return eph;
  }

  return {
    lunarSystemGroup,
    moonMesh,
    moonNightMesh,
    orbitTrajectoryLine,
    earthMoonLine,
    updateLunarSystem,
    updateLunarTileEngine,
    ensureBaseLunarMosaicLoaded,
    getLatestTelemetry: () => latestTelemetry,
    getActiveLunarZoom: () => activeLunarZoom
  };
}
