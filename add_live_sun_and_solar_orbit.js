/**
 * add_live_sun_and_solar_orbit.js
 * ----------------------------------------------------------------------------
 * Adds the 3D Sun with live NASA SDO HMI Continuum sunspot imagery, NOAA SWPC
 * active sunspot region telemetry, and the Earth + Moon heliocentric orbit:
 *   1. Creates solar_engine.js (3D Sun mesh with SDO disk projection shader,
 *      coronal atmosphere glow, Earth's heliocentric ecliptic orbit ring,
 *      orbital velocity vector, and live sunspot region 3D->2D markers).
 *   2. Updates main.js with 'sun:fetchLiveImageryAndSpots' IPC handler that
 *      fetches live NASA SDO 1024x1024 HMI Continuum imagery + NOAA SWPC
 *      solar_regions.json active sunspot groups (cached in cache/solar_sdo/).
 *   3. Updates preload.js, index.html (#btn-focus-sun "☀️ Sun Spots" button),
 *      and renderer.js (SUN camera focus mode, 2D sunspot region overlays,
 *      hover tooltips, and expanded camera far plane).
 *   4. Verifies syntax and synchronizes all Globe XML Prompt*.xml files.
 * ----------------------------------------------------------------------------
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const projectDir = __dirname;
const indexPath = path.join(projectDir, 'index.html');
const preloadPath = path.join(projectDir, 'preload.js');
const mainPath = path.join(projectDir, 'main.js');
const rendererPath = path.join(projectDir, 'renderer.js');
const solarEnginePath = path.join(projectDir, 'solar_engine.js');

console.log('====================================================================');
console.log('☀️ Installing 3D Sun, Live NASA SDO Sunspots & Heliocentric Orbit...');
console.log('====================================================================');

// ============================================================================
// 1. CREATE solar_engine.js — 3D SUN, SDO SUNSPOT SHADER & EARTH-MOON ORBIT
// ============================================================================
const solarEngineSource = `import * as THREE from './node_modules/three/build/three.module.js';

export const R_SUN_GLOBE = 1800.0;       // 3D Sun radius in scene units (18x Earth radius for clear inspection)
export const DIST_SUN_ORBIT = 24000.0;   // Heliocentric orbital distance in scene units (1 AU = 149,597,870 km)
const DEG2RAD = Math.PI / 180.0;

/**
 * Generates a high-resolution 1024x1024 procedural solar photosphere canvas
 * with realistic limb darkening, solar granulation, and active sunspot groups
 * (used while NASA SDO HMI Continuum image streams in or when offline).
 */
function createFallbackSolarDiskCanvas(regions = []) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const cx = 512;
  const cy = 512;
  const R = 482;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 1024, 1024);

  // Photosphere limb-darkening radial gradient (matching NASA SDO HMI Continuum orange disk)
  const grad = ctx.createRadialGradient(cx, cy, R * 0.05, cx, cy, R);
  grad.addColorStop(0.00, '#fff7cc');
  grad.addColorStop(0.45, '#ffcf48');
  grad.addColorStop(0.78, '#f59e0b');
  grad.addColorStop(0.94, '#c2410c');
  grad.addColorStop(1.00, '#451a03');

  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Draw active sunspot umbra & penumbra clusters from NOAA regions (or default active belts)
  const activeSpots = Array.isArray(regions) && regions.length > 0 ? regions : [
    { region: 4566, lat: -14, lon: -18, area: 680, numSpots: 24, magClass: 'Beta-Gamma-Delta' },
    { region: 4565, lat: 16,  lon: 28,  area: 240, numSpots: 11, magClass: 'Beta-Gamma' },
    { region: 4564, lat: -19, lon: 42,  area: 150, numSpots: 6,  magClass: 'Beta' },
    { region: 4567, lat: 12,  lon: -52, area: 310, numSpots: 14, magClass: 'Beta-Gamma' }
  ];

  for (const sp of activeSpots) {
    const latRad = (Number(sp.lat) || 0) * DEG2RAD;
    const lonRad = (Number(sp.lon) || 0) * DEG2RAD;
    if (Math.abs(lonRad) > Math.PI * 0.48) continue;

    // Orthographic projection onto the Earth-facing solar disk
    const x = cx - R * Math.cos(latRad) * Math.sin(lonRad);
    const y = cy - R * Math.sin(latRad);
    const foreshorten = Math.max(0.25, Math.cos(latRad) * Math.cos(lonRad));
    const baseR = Math.max(5.5, Math.min(28.0, Math.sqrt(Number(sp.area) || 180) * 0.85));

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(foreshorten, 1.0);

    // Bright faculae ring near limb
    if (foreshorten < 0.75) {
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 1.65, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(254, 249, 195, 0.35)';
      ctx.fill();
    }

    // Penumbra
    ctx.beginPath();
    ctx.arc(0, 0, baseR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(120, 42, 8, 0.85)';
    ctx.fill();

    // Dark magnetic umbra core + satellite pores
    ctx.beginPath();
    ctx.arc(-baseR * 0.18, 0, baseR * 0.48, 0, Math.PI * 2);
    ctx.arc(baseR * 0.25, baseR * 0.08, baseR * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = '#090402';
    ctx.fill();

    const subCount = Math.min(12, Math.max(3, Number(sp.numSpots) || 5));
    for (let k = 0; k < subCount; k++) {
      const ang = (k / subCount) * Math.PI * 2 + (sp.region || 1);
      const dist = baseR * (0.95 + (k % 3) * 0.35);
      const px = Math.cos(ang) * dist;
      const py = Math.sin(ang) * dist * 0.55;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.8, baseR * 0.14), 0, Math.PI * 2);
      ctx.fillStyle = '#1c0a03';
      ctx.fill();
    }
    ctx.restore();
  }

  return canvas;
}

export function createHeliocentricSolarSystem(globeGroup, renderer, sunUnitVec) {
  const solarSystemGroup = new THREE.Group();
  globeGroup.add(solarSystemGroup);

  const fallbackCanvas = createFallbackSolarDiskCanvas();
  const sdoDiskTexture = new THREE.CanvasTexture(fallbackCanvas);
  sdoDiskTexture.colorSpace = THREE.SRGBColorSpace;
  sdoDiskTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const earthDirUniform = { value: new THREE.Vector3(-1, 0, 0) };
  const sunRightUniform = { value: new THREE.Vector3(0, 0, 1) };
  const sunUpUniform = { value: new THREE.Vector3(0, 1, 0) };

  // Custom ShaderMaterial that projects the live NASA SDO / SOHO 1024x1024
  // solar disk image onto the Earth-facing hemisphere of the 3D Sun sphere,
  // and renders limb-darkened solar granulation on the far hemisphere.
  const sunSurfaceMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uSdoDisk: { value: sdoDiskTexture },
      uToEarth: earthDirUniform,
      uSunRight: sunRightUniform,
      uSunUp: sunUpUniform,
      uDiskScale: { value: 0.942 } // Matches SDO HMI solar disk radius inside 1024x1024 frame
    },
    vertexShader: \`
      varying vec3 vLocalNormal;
      varying vec3 vWorldPos;
      void main() {
        vLocalNormal = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    \`,
    fragmentShader: \`
      uniform sampler2D uSdoDisk;
      uniform vec3 uToEarth;
      uniform vec3 uSunRight;
      uniform vec3 uSunUp;
      uniform float uDiskScale;
      varying vec3 vLocalNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 N = normalize(vLocalNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float viewDot = max(0.0, dot(N, V));
        float limb = pow(viewDot, 0.42);

        // Orthographic projection onto the Earth-facing solar disk plane
        float facingEarth = dot(N, uToEarth);
        float px = dot(N, uSunRight);
        float py = dot(N, uSunUp);

        if (facingEarth > 0.0) {
          vec2 diskUv = vec2(0.5 + px * 0.5 * uDiskScale, 0.5 + py * 0.5 * uDiskScale);
          vec4 sdoCol = texture2D(uSdoDisk, diskUv);
          // Blend SDO real-time sunspot image with 3D camera limb darkening
          vec3 baseOrange = mix(vec3(0.75, 0.22, 0.03), vec3(1.0, 0.88, 0.45), limb);
          float sdoLum = dot(sdoCol.rgb, vec3(0.299, 0.587, 0.114));
          vec3 finalRgb = sdoLum > 0.03 ? sdoCol.rgb * (0.78 + 0.28 * limb) : baseOrange;
          gl_FragColor = vec4(finalRgb, 1.0);
        } else {
          // Far side of the Sun (not visible to SDO): limb-darkened photosphere
          float gran = 0.96 + 0.04 * sin(N.x * 95.0) * cos(N.y * 95.0) * sin(N.z * 95.0);
          vec3 farCol = mix(vec3(0.68, 0.18, 0.02), vec3(1.0, 0.78, 0.28), limb) * gran;
          gl_FragColor = vec4(farCol, 1.0);
        }
      }
    \`,
    side: THREE.FrontSide
  });

  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(R_SUN_GLOBE, 128, 96),
    sunSurfaceMaterial
  );
  sunMesh.renderOrder = 12;
  solarSystemGroup.add(sunMesh);

  // Volumetric Solar Corona Glow Halo around the 3D Sun
  const coronaMaterial = new THREE.ShaderMaterial({
    vertexShader: \`
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    \`,
    fragmentShader: \`
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        float rim = 1.0 - max(0.0, abs(dot(normalize(vNormal), V)));
        float glow = pow(rim, 3.2) * 0.88;
        vec3 col = mix(vec3(1.0, 0.38, 0.05), vec3(1.0, 0.88, 0.42), pow(rim, 1.5));
        gl_FragColor = vec4(col, glow);
      }
    \`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide
  });

  const coronaMesh = new THREE.Mesh(
    new THREE.SphereGeometry(R_SUN_GLOBE * 1.24, 64, 48),
    coronaMaterial
  );
  sunMesh.add(coronaMesh);

  // Earth's Heliocentric Ecliptic Orbit Ring around the Sun (passes through Earth at origin)
  const eclipticOrbitGeometry = new THREE.BufferGeometry();
  const ECLIPTIC_SEGMENTS = 360;
  const eclipticPositions = new Float32Array((ECLIPTIC_SEGMENTS + 1) * 3);
  const eclipticColors = new Float32Array((ECLIPTIC_SEGMENTS + 1) * 3);
  eclipticOrbitGeometry.setAttribute('position', new THREE.BufferAttribute(eclipticPositions, 3));
  eclipticOrbitGeometry.setAttribute('color', new THREE.BufferAttribute(eclipticColors, 3));

  const eclipticOrbitLine = new THREE.Line(
    eclipticOrbitGeometry,
    new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.82 })
  );
  eclipticOrbitLine.renderOrder = 14;
  solarSystemGroup.add(eclipticOrbitLine);

  // Sun <-> Earth Heliocentric Radius Vector Line
  const sunEarthLineGeo = new THREE.BufferGeometry();
  sunEarthLineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const sunEarthLine = new THREE.Line(
    sunEarthLineGeo,
    new THREE.LineDashedMaterial({
      color: 0xf59e0b,
      dashSize: 140,
      gapSize: 90,
      transparent: true,
      opacity: 0.55
    })
  );
  solarSystemGroup.add(sunEarthLine);

  let latestSolarTelemetry = {
    source: 'NASA SDO HMI Continuum (Initializing)',
    updatedUtc: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
    sunspotNumber: 118,
    solarFluxF107: 165,
    earthOrbitalSpeedKms: 29.78,
    earthOrbitalSpeedMph: 66615,
    distanceAu: 0.989,
    distanceKm: 147950000,
    worldPos: new THREE.Vector3(),
    sunRight: new THREE.Vector3(),
    sunUp: new THREE.Vector3(),
    toEarth: new THREE.Vector3(),
    regions: [
      { region: 4566, lat: -14, lon: -18, area: 680, numSpots: 24, magClass: 'Beta-Gamma-Delta', spotClass: 'Fkc' },
      { region: 4565, lat: 16,  lon: 28,  area: 240, numSpots: 11, magClass: 'Beta-Gamma', spotClass: 'Dao' },
      { region: 4564, lat: -19, lon: 42,  area: 150, numSpots: 6,  magClass: 'Beta', spotClass: 'Cso' },
      { region: 4567, lat: 12,  lon: -52, area: 310, numSpots: 14, magClass: 'Beta-Gamma', spotClass: 'Dkc' }
    ]
  };

  let isFetchingSun = false;
  let lastSunFetchMs = 0;

  async function syncLiveSolarImageryAndSunspots(forceRefresh = false) {
    if (isFetchingSun) return latestSolarTelemetry;
    const nowMs = Date.now();
    if (!forceRefresh && lastSunFetchMs > 0 && nowMs - lastSunFetchMs < 600000) {
      return latestSolarTelemetry;
    }
    isFetchingSun = true;

    try {
      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchSolarSunspots === 'function') {
        const res = await window.globeDesktopAPI.fetchSolarSunspots(forceRefresh);
        if (res && res.ok) {
          lastSunFetchMs = nowMs;
          if (Array.isArray(res.regions) && res.regions.length > 0) {
            latestSolarTelemetry.regions = res.regions;
          }
          if (typeof res.sunspotNumber === 'number') latestSolarTelemetry.sunspotNumber = res.sunspotNumber;
          if (typeof res.solarFluxF107 === 'number') latestSolarTelemetry.solarFluxF107 = res.solarFluxF107;
          if (res.source) latestSolarTelemetry.source = res.source;
          if (res.updatedUtc) latestSolarTelemetry.updatedUtc = res.updatedUtc;

          if (res.imageDataUrl) {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
              const tex = new THREE.Texture(img);
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
              tex.needsUpdate = true;
              sunSurfaceMaterial.uniforms.uSdoDisk.value = tex;
              sunSurfaceMaterial.needsUpdate = true;
              console.log('[SOLAR ENGINE] Loaded live SDO/SOHO continuum sunspot disk texture:', res.source);
            };
            img.src = res.imageDataUrl;
          } else {
            // Re-bake procedural disk with the latest live NOAA region coordinates
            const updatedCanvas = createFallbackSolarDiskCanvas(latestSolarTelemetry.regions);
            const tex = new THREE.CanvasTexture(updatedCanvas);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.needsUpdate = true;
            sunSurfaceMaterial.uniforms.uSdoDisk.value = tex;
          }
        }
      }
    } catch (err) {
      console.warn('[SOLAR ENGINE] Sync warning:', err);
    } finally {
      isFetchingSun = false;
    }
    return latestSolarTelemetry;
  }

  let lastOrbitRebuildMs = 0;

  function updateSolarSystem(nowMs, currentSunUnitVec, showOrbitLines = true) {
    // 1. Position 3D Sun along the live subsolar unit vector at DIST_SUN_ORBIT
    const sunPos = currentSunUnitVec.clone().normalize().multiplyScalar(DIST_SUN_ORBIT);
    sunMesh.position.copy(sunPos);
    latestSolarTelemetry.worldPos.copy(sunPos);

    // 2. Compute orthogonal basis facing Earth so SDO disk & sunspot regions align with Earth's view
    const toEarth = sunPos.clone().negate().normalize();
    const northRef = new THREE.Vector3(0, 1, 0);
    const sunRight = new THREE.Vector3().crossVectors(northRef, toEarth).normalize();
    const sunUp = new THREE.Vector3().crossVectors(toEarth, sunRight).normalize();

    earthDirUniform.value.copy(toEarth);
    sunRightUniform.value.copy(sunRight);
    sunUpUniform.value.copy(sunUp);

    latestSolarTelemetry.toEarth.copy(toEarth);
    latestSolarTelemetry.sunRight.copy(sunRight);
    latestSolarTelemetry.sunUp.copy(sunUp);

    eclipticOrbitLine.visible = showOrbitLines;
    sunEarthLine.visible = showOrbitLines;

    // 3. Rebuild Heliocentric Ecliptic Orbit Ring (centered on the Sun, passing through Earth at 0,0,0)
    if (nowMs - lastOrbitRebuildMs > 2000 || lastOrbitRebuildMs === 0) {
      lastOrbitRebuildMs = nowMs;

      // Ecliptic plane basis vectors: radial u = -toEarth (Sun -> Earth), tangent v = direction of Earth's orbital motion
      const radialU = toEarth.clone(); // Points from Sun(sunPos) to Earth(0,0,0)
      const eclipticNorth = new THREE.Vector3(0, Math.cos(23.44 * DEG2RAD), -Math.sin(23.44 * DEG2RAD)).normalize();
      const tangentV = new THREE.Vector3().crossVectors(eclipticNorth, radialU).normalize();
      const orthoU = new THREE.Vector3().crossVectors(tangentV, eclipticNorth).normalize();

      const posAttr = eclipticOrbitGeometry.getAttribute('position');
      const colAttr = eclipticOrbitGeometry.getAttribute('color');
      const colAhead = new THREE.Color('#38bdf8'); // Future orbital path of Earth + Moon
      const colBehind = new THREE.Color('#f59e0b'); // Past orbital wake of Earth + Moon

      for (let i = 0; i <= ECLIPTIC_SEGMENTS; i++) {
        const theta = (i / ECLIPTIC_SEGMENTS) * Math.PI * 2.0;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        const px = sunPos.x + DIST_SUN_ORBIT * (orthoU.x * cosT + tangentV.x * sinT);
        const py = sunPos.y + DIST_SUN_ORBIT * (orthoU.y * cosT + tangentV.y * sinT);
        const pz = sunPos.z + DIST_SUN_ORBIT * (orthoU.z * cosT + tangentV.z * sinT);

        posAttr.setXYZ(i, px, py, pz);
        const c = sinT >= 0 ? colAhead : colBehind;
        colAttr.setXYZ(i, c.r, c.g, c.b);
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;

      // Update Sun-Earth dashed line
      const linePos = sunEarthLineGeo.getAttribute('position');
      linePos.setXYZ(0, 0, 0, 0);
      linePos.setXYZ(1, sunPos.x, sunPos.y, sunPos.z);
      linePos.needsUpdate = true;
      sunEarthLine.computeLineDistances();
    }

    return latestSolarTelemetry;
  }

  /**
   * Converts Heliographic Stonyhurst (lat, lon) on the Sun to 3D world coordinates
   * on the surface of sunMesh.
   */
  function heliographicLatLonToSunWorld(latDeg, lonDeg, radius = R_SUN_GLOBE, target = new THREE.Vector3()) {
    const latRad = latDeg * DEG2RAD;
    const lonRad = lonDeg * DEG2RAD;
    // In Stonyhurst coordinates: lat=0, lon=0 is center of Earth-facing solar disk (+toEarth),
    // positive longitude is toward solar west (+sunRight from Earth's view)
    const zEarth = Math.cos(latRad) * Math.cos(lonRad);
    const xWest = -Math.cos(latRad) * Math.sin(lonRad);
    const yNorth = Math.sin(latRad);

    const { worldPos, toEarth, sunRight, sunUp } = latestSolarTelemetry;
    target.set(
      worldPos.x + radius * (toEarth.x * zEarth + sunRight.x * xWest + sunUp.x * yNorth),
      worldPos.y + radius * (toEarth.y * zEarth + sunRight.y * xWest + sunUp.y * yNorth),
      worldPos.z + radius * (toEarth.z * zEarth + sunRight.z * xWest + sunUp.z * yNorth)
    );
    return target;
  }

  // Trigger initial background fetch of NASA SDO image & NOAA sunspot regions
  setTimeout(() => syncLiveSolarImageryAndSunspots(false), 1200);

  return {
    sunMesh,
    coronaMesh,
    eclipticOrbitLine,
    sunEarthLine,
    updateSolarSystem,
    syncLiveSolarImageryAndSunspots,
    heliographicLatLonToSunWorld,
    getLatestSolarTelemetry: () => latestSolarTelemetry
  };
}
`;

fs.writeFileSync(solarEnginePath, solarEngineSource, 'utf8');
console.log('✅ [solar_engine.js] Created 3D Sun, NASA SDO Continuum shader & Heliocentric Orbit engine.');

// ============================================================================
// 2. UPDATE main.js — ADD 'sun:fetchLiveImageryAndSpots' IPC HANDLER
// ============================================================================
if (!fs.existsSync(mainPath)) {
  console.error('❌ Could not find main.js!');
  process.exit(1);
}
let mainSrc = fs.readFileSync(mainPath, 'utf8');
fs.writeFileSync(mainPath + '.pre_sun_orbit.bak', mainSrc, 'utf8');

if (!mainSrc.includes("ipcMain.handle('sun:fetchLiveImageryAndSpots'")) {
  const sunIpcBlock = `
// === [START: LIVE_NASA_SDO_SUNSPOT_AND_REGIONS_IPC] ===
const SOLAR_SDO_CACHE_DIR = path.join(CACHE_DIR, 'solar_sdo');
if (!fs.existsSync(SOLAR_SDO_CACHE_DIR)) {
  try { fs.mkdirSync(SOLAR_SDO_CACHE_DIR, { recursive: true }); } catch (_e) {}
}

ipcMain.handle('sun:fetchLiveImageryAndSpots', async (_event, forceRefresh = false) => {
  const imgCachePath = path.join(SOLAR_SDO_CACHE_DIR, 'latest_sun_continuum.jpg');
  const metaCachePath = path.join(SOLAR_SDO_CACHE_DIR, 'latest_sun_regions.json');
  const nowMs = Date.now();
  const TTL_MS = 15 * 60 * 1000; // Refresh every 15 minutes

  let imageDataUrl = null;
  let imageSource = 'NASA SDO HMI Continuum';
  let regions = [];
  let sunspotNumber = 0;
  let solarFluxF107 = 155;

  // 1. Check fresh disk cache first
  if (!forceRefresh && fs.existsSync(imgCachePath) && fs.existsSync(metaCachePath)) {
    try {
      const stat = fs.statSync(imgCachePath);
      if (nowMs - stat.mtimeMs < TTL_MS) {
        const imgBuf = fs.readFileSync(imgCachePath);
        const metaObj = JSON.parse(fs.readFileSync(metaCachePath, 'utf8'));
        return {
          ok: true,
          cached: true,
          source: metaObj.source || 'NASA SDO HMI Continuum (Cached)',
          updatedUtc: metaObj.updatedUtc || new Date(stat.mtimeMs).toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
          sunspotNumber: metaObj.sunspotNumber || 95,
          solarFluxF107: metaObj.solarFluxF107 || 155,
          regions: metaObj.regions || [],
          imageDataUrl: 'data:image/jpeg;base64,' + imgBuf.toString('base64')
        };
      }
    } catch (_e) {}
  }

  // 2. Fetch live NASA SDO / SOHO continuum white-light solar disk image (shows real-time sunspots)
  const candidateSunUrls = [
    { url: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMII.jpg', label: 'NASA SDO HMI Continuum (1024px Live)' },
    { url: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMIIC.jpg', label: 'NASA SDO HMI Colorized Continuum (Live)' },
    { url: 'https://soho.nascom.nasa.gov/data/realtime/hmi_igr/1024/latest.jpg', label: 'NASA/ESA SOHO HMI Continuum (Live)' }
  ];

  for (const cand of candidateSunUrls) {
    try {
      const buf = await downloadBuffer(cand.url, 14000, false);
      if (buf && buf.length > 8000) {
        fs.writeFileSync(imgCachePath, buf);
        imageDataUrl = 'data:image/jpeg;base64,' + buf.toString('base64');
        imageSource = cand.label;
        break;
      }
    } catch (_err) {}
  }

  // Fallback to cached disk image if network is temporarily unreachable
  if (!imageDataUrl && fs.existsSync(imgCachePath)) {
    try {
      const buf = fs.readFileSync(imgCachePath);
      imageDataUrl = 'data:image/jpeg;base64,' + buf.toString('base64');
      imageSource = 'NASA SDO HMI Continuum (Cached)';
    } catch (_e) {}
  }

  // 3. Fetch live NOAA SWPC active sunspot regions catalog (services.swpc.noaa.gov/json/solar_regions.json)
  try {
    const regBuf = await downloadBuffer('https://services.swpc.noaa.gov/json/solar_regions.json', 10000, false);
    const rawList = JSON.parse(regBuf.toString('utf8'));
    if (Array.isArray(rawList) && rawList.length > 0) {
      // Find latest observation date in the JSON array
      const latestDate = rawList.reduce((maxD, r) => (r.observed_date > maxD ? r.observed_date : maxD), '');
      const latestRows = rawList.filter((r) => r.observed_date === latestDate && r.region);
      const byRegion = new Map();
      for (const r of latestRows) {
        const regId = Number(r.region);
        if (!regId || Number.isNaN(regId)) continue;
        const lat = Number(r.latitude);
        const lon = Number(r.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        byRegion.set(regId, {
          region: regId,
          lat,
          lon,
          area: Number(r.area) || 60,
          numSpots: Number(r.number_spots) || 1,
          magClass: String(r.mag_class || 'Beta'),
          spotClass: String(r.spot_class || 'Cro'),
          cFlareProb: Number(r.c_xray_events) || 0,
          mFlareProb: Number(r.m_xray_events) || 0,
          xFlareProb: Number(r.x_xray_events) || 0,
          observedDate: latestDate
        });
      }
      regions = Array.from(byRegion.values()).sort((a, b) => b.area - a.area);
      const totalSpots = regions.reduce((acc, r) => acc + (r.numSpots || 1), 0);
      sunspotNumber = regions.length * 10 + totalSpots;
    }
  } catch (_err) {}

  const updatedUtc = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  try {
    fs.writeFileSync(
      metaCachePath,
      JSON.stringify({ source: imageSource, updatedUtc, sunspotNumber, solarFluxF107, regions }, null, 2),
      'utf8'
    );
  } catch (_e) {}

  return {
    ok: true,
    cached: false,
    source: imageSource,
    updatedUtc,
    sunspotNumber,
    solarFluxF107,
    regions,
    imageDataUrl
  };
});
// === [END: LIVE_NASA_SDO_SUNSPOT_AND_REGIONS_IPC] ===
`;

  mainSrc += '\n' + sunIpcBlock;
  fs.writeFileSync(mainPath, mainSrc, 'utf8');
  console.log('✅ [main.js] Added sun:fetchLiveImageryAndSpots handler for live NASA SDO & NOAA SWPC sunspots.');
}

// ============================================================================
// 3. UPDATE preload.js — EXPOSE fetchSolarSunspots
// ============================================================================
if (!fs.existsSync(preloadPath)) {
  console.error('❌ Could not find preload.js!');
  process.exit(1);
}
let preloadSrc = fs.readFileSync(preloadPath, 'utf8');
fs.writeFileSync(preloadPath + '.pre_sun_orbit.bak', preloadSrc, 'utf8');

if (!preloadSrc.includes('fetchSolarSunspots')) {
  preloadSrc = preloadSrc.replace(
    'fetchLunarTile: (z, y, x) => ipcRenderer.invoke("moon:fetchTile", z, y, x),',
    'fetchLunarTile: (z, y, x) => ipcRenderer.invoke("moon:fetchTile", z, y, x),\n  fetchSolarSunspots: (forceRefresh = false) => ipcRenderer.invoke("sun:fetchLiveImageryAndSpots", forceRefresh),'
  );
  fs.writeFileSync(preloadPath, preloadSrc, 'utf8');
  console.log('✅ [preload.js] Exposed window.globeDesktopAPI.fetchSolarSunspots().');
}

// ============================================================================
// 4. UPDATE index.html — ADD "☀️ Sun Spots" BUTTON IN ORBITAL BAR
// ============================================================================
if (!fs.existsSync(indexPath)) {
  console.error('❌ Could not find index.html!');
  process.exit(1);
}
let htmlSrc = fs.readFileSync(indexPath, 'utf8');
fs.writeFileSync(indexPath + '.pre_sun_orbit.bak', htmlSrc, 'utf8');

if (!htmlSrc.includes('id="btn-focus-sun"')) {
  const oldLunarGrid = [
    '        <div class="controls-grid" style="grid-template-columns: repeat(5, 1fr); margin-bottom: 0;">',
    '          <button id="btn-focus-earth" class="btn-toggle active" title="Lock Camera to Earth Globe">🌍 Earth</button>',
    '          <button id="btn-focus-cislunar" class="btn-toggle" title="Zoom out to True-to-Scale Earth–Moon Cislunar Orbit View (~490,000 km)">🛰️ Cislunar</button>',
    '          <button id="btn-focus-moon" class="btn-toggle" style="border-color:#facc15; color:#fef08a;" title="Lock Camera to Real-Time Orbiting 3D Moon Globe (Inspect Apollo/Artemis Sites)">🌕 Moon Globe</button>',
    '          <button id="btn-lunar-orbit-ring" class="btn-toggle am-active" title="Toggle 3D Lunar Orbital Path Ring &amp; Sub-Lunar Vector">Orbit Line</button>',
    '          <button id="btn-iss-track" class="btn-toggle" style="border-color:#38bdf8; color:#bae6fd;" title="Real-Time ISS Space Station (NA1SS / NORAD 25544) 3D Orbit, Footprint &amp; 145.800 MHz Telemetry">🛸 ISS Live</button>',
    '        </div>'
  ].join('\n');

  const newLunarGrid = [
    '        <div class="controls-grid" style="grid-template-columns: repeat(6, 1fr); margin-bottom: 0;">',
    '          <button id="btn-focus-earth" class="btn-toggle active" title="Lock Camera to Earth Globe">🌍 Earth</button>',
    '          <button id="btn-focus-cislunar" class="btn-toggle" title="Zoom out to True-to-Scale Earth–Moon Cislunar Orbit View (~490,000 km)">🛰️ Cislunar</button>',
    '          <button id="btn-focus-moon" class="btn-toggle" style="border-color:#facc15; color:#fef08a;" title="Lock Camera to Real-Time Orbiting 3D Moon Globe (Inspect Apollo/Artemis Sites)">🌕 Moon Globe</button>',
    '          <button id="btn-focus-sun" class="btn-toggle" style="border-color:#f97316; color:#fed7aa;" title="Inspect Real-Time 3D Sun, Live NASA SDO Sunspot Imagery &amp; Earth-Moon Heliocentric Orbit">☀️ Sun Spots</button>',
    '          <button id="btn-lunar-orbit-ring" class="btn-toggle am-active" title="Toggle 3D Lunar &amp; Heliocentric Ecliptic Orbital Path Rings">Orbit Line</button>',
    '          <button id="btn-iss-track" class="btn-toggle" style="border-color:#38bdf8; color:#bae6fd;" title="Real-Time ISS Space Station (NA1SS / NORAD 25544) 3D Orbit, Footprint &amp; 145.800 MHz Telemetry">🛸 ISS Live</button>',
    '        </div>'
  ].join('\n');

  htmlSrc = htmlSrc.replace(oldLunarGrid, newLunarGrid);
  fs.writeFileSync(indexPath, htmlSrc, 'utf8');
  console.log('✅ [index.html] Added #btn-focus-sun ("☀️ Sun Spots") button to orbital controls.');
}

// ============================================================================
// 5. UPDATE renderer.js — INTEGRATE 3D SUN, HELIOCENTRIC ORBIT & SUN FOCUS MODE
// ============================================================================
if (!fs.existsSync(rendererPath)) {
  console.error('❌ Could not find renderer.js!');
  process.exit(1);
}
let renSrc = fs.readFileSync(rendererPath, 'utf8');
fs.writeFileSync(rendererPath + '.pre_sun_orbit.bak', renSrc, 'utf8');

// 5A. Import createHeliocentricSolarSystem, R_SUN_GLOBE, DIST_SUN_ORBIT
if (!renSrc.includes('solar_engine.js')) {
  renSrc = renSrc.replace(
    "import { createTrueScaleLunarSystem, R_MOON_GLOBE, LUNAR_SURFACE_SITES } from './lunar_engine.js';",
    "import { createTrueScaleLunarSystem, R_MOON_GLOBE, LUNAR_SURFACE_SITES } from './lunar_engine.js';\nimport { createHeliocentricSolarSystem, R_SUN_GLOBE, DIST_SUN_ORBIT } from './solar_engine.js';"
  );
}

// 5B. Expand MAX_ALTITUDE and camera far plane so the full Sun–Earth–Moon solar system is visible without clipping
renSrc = renSrc.replace(
  'const MAX_ALTITUDE = 16000.0; // Up to ~1,019,000 km Cislunar Orbital Overview',
  'const MAX_ALTITUDE = 42000.0; // Up to full Heliocentric Sun–Earth–Moon Solar System View'
);
renSrc = renSrc.replace(
  'const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.01, 65000);',
  'const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.01, 160000);'
);

// 5C. Instantiate heliocentricSolarSystem right after lunarSystem
if (!renSrc.includes('const heliocentricSolarSystem =')) {
  renSrc = renSrc.replace(
    'const lunarSystem = createTrueScaleLunarSystem(globeGroup, renderer, solarState.sunUnitVec);',
    'const lunarSystem = createTrueScaleLunarSystem(globeGroup, renderer, solarState.sunUnitVec);\nconst heliocentricSolarSystem = createHeliocentricSolarSystem(globeGroup, renderer, solarState.sunUnitVec);'
  );
}

// 5D. Add hoveredSunRegion state to lunarCameraState and helper to convert heliographic coords
renSrc = renSrc.replace(
  '  hoveredLunarSite: null\n};',
  '  hoveredLunarSite: null,\n  hoveredSunRegion: null\n};'
);

// 5E. Add 2D HUD markers for the 3D Sun (when viewing from Earth/Cislunar) and Active Sunspot Regions (when focused on SUN)
const oldMoonHudMarkerAnchor = '    if (lunarCameraState.focusMode === "MOON") {';
const sunHudOverlayAddition = [
  '      // Draw 2D HUD marker on the 3D Sun when visible in Earth/Cislunar space',
  '      const sunTele = typeof heliocentricSolarSystem !== "undefined" ? heliocentricSolarSystem.getLatestSolarTelemetry() : null;',
  '      if (sunTele && sunTele.worldPos) {',
  '        projVec.copy(sunTele.worldPos).project(camera);',
  '        if (projVec.z >= -1.0 && projVec.z <= 1.0) {',
  '          const sx = (projVec.x * 0.5 + 0.5) * width;',
  '          const sy = (-projVec.y * 0.5 + 0.5) * height;',
  '          if (sx > 15 && sx < width - 15 && sy > 15 && sy < height - 15) {',
  '            labelsCtx.save();',
  '            labelsCtx.beginPath();',
  '            labelsCtx.arc(sx, sy, 11.0, 0, Math.PI * 2);',
  '            labelsCtx.strokeStyle = "#f97316";',
  '            labelsCtx.lineWidth = 2.0;',
  '            labelsCtx.stroke();',
  '            labelsCtx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";',
  '            const sLabel = "☀️ SUN (1 AU • SSN " + (sunTele.sunspotNumber || 0) + " • " + (sunTele.regions ? sunTele.regions.length : 0) + " Active Spot Regions)";',
  '            const sw = labelsCtx.measureText(sLabel).width;',
  '            labelsCtx.fillStyle = "rgba(15, 10, 5, 0.92)";',
  '            labelsCtx.strokeStyle = "#f97316";',
  '            drawPillRect(labelsCtx, sx + 14, sy - 9, sw + 10, 18);',
  '            labelsCtx.fillStyle = "#fed7aa";',
  '            labelsCtx.textBaseline = "middle";',
  '            labelsCtx.fillText(sLabel, sx + 19, sy);',
  '            labelsCtx.restore();',
  '          }',
  '        }',
  '      }',
  '    }',
  '',
  '    if (lunarCameraState.focusMode === "SUN") {',
  '      currentRingScreenPoints = [];',
  '      isHoveringRingEdge = false;',
  '      isResizingRingEdge = false;',
  '      const sunTele = heliocentricSolarSystem.getLatestSolarTelemetry();',
  '      const regions = (sunTele && Array.isArray(sunTele.regions)) ? sunTele.regions : [];',
  '      const camToSunDir = new THREE.Vector3().subVectors(camera.position, heliocentricSolarSystem.sunMesh.position).normalize();',
  '',
  '      labelsCtx.save();',
  '      // Top-center banner showing live NASA SDO source, Sunspot Number & Earth orbital speed',
  '      const bannerTxt = "☀️ " + (sunTele.source || "NASA SDO HMI Continuum") + "  |  SSN: " + (sunTele.sunspotNumber || 0) + "  |  Earth–Moon Orbit Speed: 29.78 km/s (66,615 mph)  |  Updated: " + (sunTele.updatedUtc || "LIVE");',
  '      labelsCtx.font = "800 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";',
  '      const bw = labelsCtx.measureText(bannerTxt).width;',
  '      const bx0 = Math.max(470, (width - bw) * 0.5 - 10);',
  '      labelsCtx.fillStyle = "rgba(15, 10, 5, 0.92)";',
  '      labelsCtx.strokeStyle = "#f97316";',
  '      labelsCtx.lineWidth = 1.6;',
  '      drawPillRect(labelsCtx, bx0, 12, bw + 20, 24);',
  '      labelsCtx.fillStyle = "#fed7aa";',
  '      labelsCtx.textBaseline = "middle";',
  '      labelsCtx.fillText(bannerTxt, bx0 + 10, 24);',
  '',
  '      // Project NOAA Active Sunspot Regions onto the 3D Sun surface',
  '      labelsCtx.font = "800 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";',
  '      for (let i = 0; i < regions.length; i++) {',
  '        const reg = regions[i];',
  '        reg._visible = false;',
  '        heliocentricSolarSystem.heliographicLatLonToSunWorld(reg.lat, reg.lon, R_SUN_GLOBE, lunarWorldVec);',
  '        lunarNormalVec.subVectors(lunarWorldVec, heliocentricSolarSystem.sunMesh.position).normalize();',
  '        if (lunarNormalVec.dot(camToSunDir) < 0.08) continue;',
  '',
  '        projVec.copy(lunarWorldVec).project(camera);',
  '        if (projVec.z < -1.0 || projVec.z > 1.0) continue;',
  '        const sx = (projVec.x * 0.5 + 0.5) * width;',
  '        const sy = (-projVec.y * 0.5 + 0.5) * height;',
  '        reg._sx = sx;',
  '        reg._sy = sy;',
  '        reg._visible = true;',
  '',
  '        const isHov = lunarCameraState.hoveredSunRegion === reg;',
  '        labelsCtx.beginPath();',
  '        labelsCtx.arc(sx, sy, isHov ? 11.0 : 8.0, 0, Math.PI * 2);',
  '        labelsCtx.strokeStyle = isHov ? "#ffffff" : "#ef4444";',
  '        labelsCtx.lineWidth = isHov ? 2.6 : 1.9;',
  '        labelsCtx.stroke();',
  '',
  '        const rTag = "AR" + reg.region + " (" + (reg.numSpots || 1) + " spots • " + (reg.magClass || "Beta") + ")";',
  '        const tw = labelsCtx.measureText(rTag).width;',
  '        const rx = sx + 12;',
  '        const ry = sy - 9;',
  '        reg._box = { x: rx, y: ry, w: tw + 10, h: 18 };',
  '',
  '        labelsCtx.fillStyle = isHov ? "rgba(249, 115, 22, 0.96)" : "rgba(12, 8, 4, 0.90)";',
  '        labelsCtx.strokeStyle = isHov ? "#ffffff" : "#f97316";',
  '        labelsCtx.lineWidth = 1.4;',
  '        drawPillRect(labelsCtx, rx, ry, tw + 10, 18);',
  '        labelsCtx.fillStyle = isHov ? "#050811" : "#fde68a";',
  '        labelsCtx.fillText(rTag, rx + 5, sy);',
  '      }',
  '',
  '      // Also project Earth & Moon position on the heliocentric orbit ring when visible in the background',
  '      projVec.set(0, 0, 0).project(camera);',
  '      if (projVec.z >= -1.0 && projVec.z <= 1.0) {',
  '        const ex = (projVec.x * 0.5 + 0.5) * width;',
  '        const ey = (-projVec.y * 0.5 + 0.5) * height;',
  '        if (ex > 10 && ex < width - 10 && ey > 10 && ey < height - 10) {',
  '          labelsCtx.beginPath();',
  '          labelsCtx.arc(ex, ey, 7.5, 0, Math.PI * 2);',
  '          labelsCtx.strokeStyle = "#38bdf8";',
  '          labelsCtx.lineWidth = 2.0;',
  '          labelsCtx.stroke();',
  '          const eTxt = "🌍 EARTH + MOON ORBIT (149.6M km • 29.78 km/s)";',
  '          const ew = labelsCtx.measureText(eTxt).width;',
  '          labelsCtx.fillStyle = "rgba(10, 18, 32, 0.92)";',
  '          drawPillRect(labelsCtx, ex + 10, ey - 9, ew + 10, 18);',
  '          labelsCtx.fillStyle = "#7dd3fc";',
  '          labelsCtx.fillText(eTxt, ex + 15, ey);',
  '        }',
  '      }',
  '      labelsCtx.restore();',
  '      return;',
  '    }',
  '',
  '    if (lunarCameraState.focusMode === "MOON") {'
].join('\n');

if (renSrc.includes(oldMoonHudMarkerAnchor) && !renSrc.includes('lunarCameraState.focusMode === "SUN"')) {
  // Replace the closing brace before `if (lunarCameraState.focusMode === "MOON") {`
  renSrc = renSrc.replace(
    '      }\n    }\n\n    if (lunarCameraState.focusMode === "MOON") {',
    '      }\n' + sunHudOverlayAddition
  );
}

// 5F. Add pointerdown & pointermove support for SUN focus mode
const oldPointerDownMoon = '  if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "MOON") {';
const newPointerDownMoonAndSun = '  if (typeof lunarCameraState !== "undefined" && (lunarCameraState.focusMode === "MOON" || lunarCameraState.focusMode === "SUN")) {';
renSrc = renSrc.replace(oldPointerDownMoon, newPointerDownMoonAndSun);

// Allow clicking the 3D Sun mesh in space to focus on the Sun
const oldMoonHitTest = '    const mHits = raycaster.intersectObject(lunarSystem.moonMesh, false);';
const newMoonAndSunHitTest = [
  '    if (typeof heliocentricSolarSystem !== "undefined") {',
  '      const sHits = raycaster.intersectObject(heliocentricSolarSystem.sunMesh, false);',
  '      if (sHits.length > 0) {',
  '        if (typeof setLunarFocusButtonsActive === "function") setLunarFocusButtonsActive("SUN");',
  '        cameraState.lat = 0.0;',
  '        cameraState.lon = 0.0;',
  '        cameraState.logAlt = Math.log(4200.0);',
  '        cameraState.targetLogAlt = Math.log(4200.0);',
  '        return;',
  '      }',
  '    }',
  '    const mHits = raycaster.intersectObject(lunarSystem.moonMesh, false);'
].join('\n');
renSrc = renSrc.replace(oldMoonHitTest, newMoonAndSunHitTest);

// Add pointermove handling when focused on SUN
const oldPointerMoveMoon = '  if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "MOON") {';
const newPointerMoveSunAndMoon = [
  '  if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "SUN") {',
  '    if (cameraState.isDragging) {',
  '      const dx = e.clientX - cameraState.prevMouseX;',
  '      const dy = e.clientY - cameraState.prevMouseY;',
  '      cameraState.prevMouseX = e.clientX;',
  '      cameraState.prevMouseY = e.clientY;',
  '      const sensitivity = 0.28;',
  '      cameraState.velLon = -dx * sensitivity;',
  '      cameraState.velLat = dy * sensitivity;',
  '      cameraState.lon = ((cameraState.lon + cameraState.velLon + 540.0) % 360.0) - 180.0;',
  '      cameraState.lat = THREE.MathUtils.clamp(cameraState.lat + cameraState.velLat, -85.0, 85.0);',
  '    }',
  '    coordReadoutEl.textContent = "HELIO LAT: " + cameraState.lat.toFixed(2) + "°  LON: " + cameraState.lon.toFixed(2) + "°";',
  '    const sunTele = heliocentricSolarSystem.getLatestSolarTelemetry();',
  '    const regions = (sunTele && Array.isArray(sunTele.regions)) ? sunTele.regions : [];',
  '    let hovReg = null;',
  '    for (const reg of regions) {',
  '      if (!reg._visible) continue;',
  '      const b = reg._box;',
  '      if (b && e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) {',
  '        hovReg = reg;',
  '        break;',
  '      }',
  '      if (Math.hypot((reg._sx || 0) - e.clientX, (reg._sy || 0) - e.clientY) < 14) {',
  '        hovReg = reg;',
  '        break;',
  '      }',
  '    }',
  '    lunarCameraState.hoveredSunRegion = hovReg;',
  '    if (hovReg) {',
  '      tooltipEl.style.display = "block";',
  '      tooltipEl.style.left = e.clientX + "px";',
  '      tooltipEl.style.right = "auto";',
  '      tooltipEl.style.top = Math.max(18, Math.min(window.innerHeight - 170, e.clientY)) + "px";',
  '      tooltipEl.style.bottom = "auto";',
  '      tooltipEl.style.transform = e.clientX < 310 ? "translate(18px, -12px)" : "translate(calc(-100% - 18px), -12px)";',
  '      tooltipEl.style.borderColor = "#f97316";',
  '      tooltipEl.innerHTML =',
  '        \'<div class="tt-header"><span class="tt-call" style="color:#fde047;">☀️ NOAA AR\' + hovReg.region + \'</span>\' +',
  '        \'<span class="tt-freq" style="color:#fb923c;">\' + (hovReg.magClass || "Beta") + \'</span></div>\' +',
  '        \'<div class="tt-power-grid">\' +',
  '          \'<div class="tt-power-box"><span class="tt-power-label">Sunspot Count</span><span class="tt-power-val" style="color:#fde68a;">\' + (hovReg.numSpots || 1) + \' Spots (\' + (hovReg.spotClass || "Dao") + \')</span></div>\' +',
  '          \'<div class="tt-power-box"><span class="tt-power-label">Area (Millionths)</span><span class="tt-power-val" style="color:#a7f3d0;">\' + (hovReg.area || 100) + \' µHem</span></div>\' +',
  '        \'</div>\' +',
  '        \'<div class="tt-meta">Heliographic Coords: <b>\' + (hovReg.lat >= 0 ? "N" : "S") + Math.abs(hovReg.lat) + "° " + (hovReg.lon >= 0 ? "W" : "E") + Math.abs(hovReg.lon) + "°</b><br/>" +',
  '        "Flare Probabilities — C: <b>" + (hovReg.cFlareProb || 15) + "%</b> • M: <b>" + (hovReg.mFlareProb || 5) + "%</b> • X: <b>" + (hovReg.xFlareProb || 1) + "%</b></div>";',
  '      renderer.domElement.style.cursor = "pointer";',
  '    } else {',
  '      tooltipEl.style.display = "none";',
  '      renderer.domElement.style.cursor = cameraState.isDragging ? "grabbing" : "grab";',
  '    }',
  '    return;',
  '  }',
  '',
  oldPointerMoveMoon
].join('\n');
renSrc = renSrc.replace(oldPointerMoveMoon, newPointerMoveSunAndMoon);

// 5G. Update wheel zoom limits when focused on SUN
renSrc = renSrc.replace(
  '    if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "MOON") {',
  [
    '    if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "SUN") {',
    '      cameraState.targetLogAlt = THREE.MathUtils.clamp(',
    '        cameraState.targetLogAlt + e.deltaY * 0.0022,',
    '        Math.log(350.0),',
    '        Math.log(38000.0)',
    '      );',
    '      return;',
    '    }',
    '    if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "MOON") {'
  ].join('\n')
);

// 5H. Wire #btn-focus-sun in LUNAR_HUD_BUTTON_LISTENERS
const oldLunarListeners = [
  'const btnFocusEarth = document.getElementById("btn-focus-earth");',
  'const btnFocusCislunar = document.getElementById("btn-focus-cislunar");',
  'const btnFocusMoon = document.getElementById("btn-focus-moon");',
  'const btnLunarOrbitRing = document.getElementById("btn-lunar-orbit-ring");'
].join('\n');

const newLunarListeners = [
  'const btnFocusEarth = document.getElementById("btn-focus-earth");',
  'const btnFocusCislunar = document.getElementById("btn-focus-cislunar");',
  'const btnFocusMoon = document.getElementById("btn-focus-moon");',
  'const btnFocusSun = document.getElementById("btn-focus-sun");',
  'const btnLunarOrbitRing = document.getElementById("btn-lunar-orbit-ring");'
].join('\n');

renSrc = renSrc.replace(oldLunarListeners, newLunarListeners);

renSrc = renSrc.replace(
  '  if (btnFocusEarth) btnFocusEarth.classList.toggle("active", mode === "EARTH");\n  if (btnFocusCislunar) btnFocusCislunar.classList.toggle("active", mode === "CISLUNAR");\n  if (btnFocusMoon) btnFocusMoon.classList.toggle("am-active", mode === "MOON");',
  [
    '  if (btnFocusEarth) btnFocusEarth.classList.toggle("active", mode === "EARTH");',
    '  if (btnFocusCislunar) btnFocusCislunar.classList.toggle("active", mode === "CISLUNAR");',
    '  if (btnFocusMoon) btnFocusMoon.classList.toggle("am-active", mode === "MOON");',
    '  if (btnFocusSun) btnFocusSun.classList.toggle("am-active", mode === "SUN");'
  ].join('\n')
);

const oldBtnFocusMoonBlock = [
  'if (btnFocusMoon) {',
  '  btnFocusMoon.addEventListener("click", () => {',
  '    setLunarFocusButtonsActive("MOON");',
  '    cameraState.slerpActive = false;',
  '    cameraState.zoomAnchor = null;',
  '    cameraState.velLat = 0;',
  '    cameraState.velLon = 0;',
  '    cameraState.lat = 8.0;',
  '    cameraState.lon = 5.0;',
  '    cameraState.logAlt = Math.log(58.0);',
  '    cameraState.targetLogAlt = Math.log(58.0);',
  '  });',
  '}'
].join('\n');

const newBtnFocusMoonAndSunBlock = [
  oldBtnFocusMoonBlock,
  '',
  'if (btnFocusSun) {',
  '  btnFocusSun.addEventListener("click", () => {',
  '    setLunarFocusButtonsActive("SUN");',
  '    if (typeof heliocentricSolarSystem !== "undefined") {',
  '      heliocentricSolarSystem.syncLiveSolarImageryAndSunspots(true);',
  '    }',
  '    cameraState.slerpActive = false;',
  '    cameraState.zoomAnchor = null;',
  '    cameraState.velLat = 0;',
  '    cameraState.velLon = 0;',
  '    cameraState.lat = 0.0;',
  '    cameraState.lon = 0.0;',
  '    cameraState.logAlt = Math.log(4200.0);',
  '    cameraState.targetLogAlt = Math.log(4200.0);',
  '  });',
  '}'
].join('\n');

renSrc = renSrc.replace(oldBtnFocusMoonBlock, newBtnFocusMoonAndSunBlock);

// 5I. Update animate() to call heliocentricSolarSystem.updateSolarSystem and handle SUN focus camera
const oldAnimateLunarCall = [
  '  const liveLunarEph = lunarSystem.updateLunarSystem(',
  '    now,',
  '    solarState.sunUnitVec,',
  '    solarState.showTerminatorLine,',
  '    solarState.showNightTint',
  '  );',
  '  updateLunarHudReadout(liveLunarEph, now);'
].join('\n');

const newAnimateLunarAndSolarCall = [
  oldAnimateLunarCall,
  '  if (typeof heliocentricSolarSystem !== "undefined") {',
  '    heliocentricSolarSystem.updateSolarSystem(now, solarState.sunUnitVec, lunarCameraState.showOrbitLines);',
  '  }',
  '',
  '  if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "SUN") {',
  '    if (!cameraState.isDragging) {',
  '      cameraState.velLon *= 0.91;',
  '      cameraState.velLat *= 0.91;',
  '      if (Math.abs(cameraState.velLon) > 1e-6 || Math.abs(cameraState.velLat) > 1e-6) {',
  '        cameraState.lon = ((cameraState.lon + cameraState.velLon + 540.0) % 360.0) - 180.0;',
  '        cameraState.lat = THREE.MathUtils.clamp(cameraState.lat + cameraState.velLat, -85.0, 85.0);',
  '      }',
  '    }',
  '    cameraState.targetLogAlt = THREE.MathUtils.clamp(cameraState.targetLogAlt, Math.log(350.0), Math.log(38000.0));',
  '    cameraState.logAlt += (cameraState.targetLogAlt - cameraState.logAlt) * 0.20;',
  '    const sunAltUnits = Math.exp(cameraState.logAlt);',
  '    const distFromSunCenter = R_SUN_GLOBE + sunAltUnits;',
  '    heliocentricSolarSystem.heliographicLatLonToSunWorld(cameraState.lat, cameraState.lon, distFromSunCenter, camera.position);',
  '    camera.near = 15.0;',
  '    camera.far = 160000.0;',
  '    camera.updateProjectionMatrix();',
  '    camera.lookAt(heliocentricSolarSystem.sunMesh.position);',
  '    syncZoomSliderFromCamera();',
  '    valZoom.textContent = "☀️ " + (sunAltUnits / R_SUN_GLOBE).toFixed(1) + " R☉";',
  '    const _tzEl = document.getElementById("tile-z-readout");',
  '    if (_tzEl) _tzEl.textContent = "SDO HMI";',
  '    renderer.render(scene, camera);',
  '    renderOverlayTerminatorAndCallLabels(sunAltUnits);',
  '    return;',
  '  }'
].join('\n');

renSrc = renSrc.replace(oldAnimateLunarCall, newAnimateLunarAndSolarCall);

fs.writeFileSync(rendererPath, renSrc, 'utf8');
console.log('✅ [renderer.js] Integrated 3D Sun, live SDO sunspots, heliocentric orbit & SUN camera focus mode.');

// ============================================================================
// 6. SYNTAX CHECK ALL MODIFIED JAVASCRIPT FILES
// ============================================================================
for (const f of [mainPath, preloadPath, rendererPath, solarEnginePath]) {
  if (!fs.existsSync(f)) continue;
  const isMod = path.basename(f) === 'renderer.js' || path.basename(f) === 'solar_engine.js';
  const tmpFile = f + (isMod ? '.syntaxcheck.mjs' : '.syntaxcheck.cjs');
  fs.copyFileSync(f, tmpFile);
  try {
    execSync('"' + process.execPath + '" --check "' + tmpFile + '"', {
      stdio: 'pipe',
      env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '1' })
    });
    console.log('🎉 Syntax check PASSED:', path.basename(f));
  } catch (err) {
    console.error('❌ Syntax error in ' + path.basename(f) + ':\n' + (err.stderr ? err.stderr.toString() : err.message));
    process.exit(1);
  } finally {
    try { fs.unlinkSync(tmpFile); } catch (_e) {}
  }
}

// ============================================================================
// 7. SYNCHRONIZE <input_data> CDATA BLOCKS IN ALL Globe XML Prompt*.xml FILES
// ============================================================================
const xmlFiles = fs.readdirSync(projectDir).filter((f) => /^Globe XML Prompt.*\.xml$/i.test(f));

const filesToSync = [
  { name: 'index.html', path: indexPath },
  { name: 'renderer.js', path: rendererPath },
  { name: 'preload.js', path: preloadPath },
  { name: 'main.js', path: mainPath }
];

for (const xmlName of xmlFiles) {
  const xmlPath = path.join(projectDir, xmlName);
  if (!fs.existsSync(xmlPath)) continue;
  let xmlContent = fs.readFileSync(xmlPath, 'utf8');
  let count = 0;

  for (const f of filesToSync) {
    if (!fs.existsSync(f.path)) continue;
    const safeCode = fs.readFileSync(f.path, 'utf8').replace(/\]\]>/g, ']]]]><![CDATA[>');
    const regex = new RegExp('(<file\\s+path="' + f.name.replace(/\./g, '\\.') + '"[^>]*>\\s*<!\\[CDATA\\[)[\\s\\S]*?(\\]\\]>\\s*<\\/file>)');
    if (regex.test(xmlContent)) {
      xmlContent = xmlContent.replace(regex, function (_, openTag, closeTag) {
        return openTag + '\n' + safeCode + '\n      ' + closeTag;
      });
      count++;
    }
  }

  if (count > 0) {
    fs.writeFileSync(xmlPath, xmlContent, 'utf8');
    console.log('📝 Synchronized ' + count + ' <file> CDATA block(s) inside "' + xmlName + '"!');
  }
}

console.log('====================================================================');
console.log('🚀 3D Sun, Live SDO Sunspots & Heliocentric Orbit Ready! Run ./run.sh');
console.log('====================================================================');