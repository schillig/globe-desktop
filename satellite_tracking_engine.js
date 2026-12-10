/**
 * @file satellite_tracking_engine.js
 * @module SatelliteTrackingEngine
 * @description
 * Multi-Constellation Live Orbital Tracking Engine (`REV 14.03`):
 * 1. Starlink (`#btn-track-starlink`) — High-efficiency pre-allocated buffer 3D Points propagation,
 *    hover orbit preview & click-to-inspect telemetry cards (CelesTrak / TLE API + Walker fallback).
 * 2. Chinese Space Plane (`#btn-track-csshq`) — CSSHQ / Shenlong (`NORAD 67689`, `2026-024A`)
 *    3D delta-wing orbiter, orbital ring, surface ground-track & horizon footprint.
 * 3. NOAA Weather Satellites (`#btn-track-noaa-wx`) — Active Polar (JPSS-1/2, Suomi NPP, NOAA-15/18/19)
 *    & Geostationary (GOES-19/18/16) satellites with orbit paths & surface sensor swath footprints.
 */

const MU = 398600.4418;
const RE = 6378.137;
const J2 = 1.08262668e-3;
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function escHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function parseBstarField(raw) {
  const s = String(raw || '').trim();
  if (!s) return 0;
  const m = s.match(/^([+-]?)(\d+)([+-]\d)$/);
  if (!m) return Number(s) || 0;
  const sign = m[1] === '-' ? -1 : 1;
  return sign * Number(`0.${m[2]}`) * Math.pow(10, Number(m[3]));
}

export function parseTleEpochIso(line1) {
  const raw = String(line1 || '').slice(18, 32).trim();
  const m = raw.match(/^(\d{2})(\d+(?:\.\d+)?)$/);
  if (!m) return new Date().toISOString();
  const yy = Number(m[1]);
  const fullYear = yy >= 57 ? 1900 + yy : 2000 + yy;
  const dayOfYear = Number(m[2]);
  if (!Number.isFinite(dayOfYear)) return new Date().toISOString();
  const jan1Ms = Date.UTC(fullYear, 0, 1, 0, 0, 0, 0);
  const ms = jan1Ms + (dayOfYear - 1) * 86400000;
  return new Date(ms).toISOString().replace('Z', '');
}

export function formatIntlDesignator(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{3}/.test(s)) return s;
  const m = s.match(/^(\d{2})(\d{3})([A-Za-z0-9]*)$/);
  if (!m) return s;
  const yy = Number(m[1]);
  const fullYear = yy >= 57 ? 1900 + yy : 2000 + yy;
  return `${fullYear}-${m[2]}${m[3]}`;
}

export function parseTleToGp(name, line1, line2, extra = {}) {
  const l1 = String(line1 || '');
  const l2 = String(line2 || '');
  const catnr = Number(extra.NORAD_CAT_ID || l1.slice(2, 7).trim()) || 0;
  const meanMotion = Number(l2.slice(52, 63).trim());
  const eccStr = l2.slice(26, 33).trim();
  const eccentricity = eccStr ? Number(`0.${eccStr}`) : 0;
  const inclination = Number(l2.slice(8, 16).trim());
  const raan = Number(l2.slice(17, 25).trim());
  const argp = Number(l2.slice(34, 42).trim());
  const meanAnomaly = Number(l2.slice(43, 51).trim());
  const revAtEpoch = Number(l2.slice(63, 68).trim()) || 0;

  return {
    OBJECT_NAME: String(extra.OBJECT_NAME || name || `NORAD ${catnr}`).trim(),
    OBJECT_ID: String(extra.OBJECT_ID || formatIntlDesignator(l1.slice(9, 17).trim())).trim(),
    NORAD_CAT_ID: catnr,
    EPOCH: extra.EPOCH || parseTleEpochIso(l1),
    MEAN_MOTION: Number.isFinite(meanMotion) ? meanMotion : 15.0,
    ECCENTRICITY: Number.isFinite(eccentricity) ? eccentricity : 0.0002,
    INCLINATION: Number.isFinite(inclination) ? inclination : 53.0,
    RA_OF_ASC_NODE: Number.isFinite(raan) ? raan : 0,
    ARG_OF_PERICENTER: Number.isFinite(argp) ? argp : 0,
    MEAN_ANOMALY: Number.isFinite(meanAnomaly) ? meanAnomaly : 0,
    BSTAR: extra.BSTAR != null ? Number(extra.BSTAR) : parseBstarField(l1.slice(53, 61)),
    REV_AT_EPOCH: revAtEpoch,
    ...extra
  };
}

function getSunEciUnit(jd) {
  const n = jd - 2451545.0;
  const L = ((280.460 + 0.9856474 * n) % 360 + 360) % 360;
  const g = (((357.528 + 0.9856003 * n) % 360 + 360) % 360) * DEG2RAD;
  const lam = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * DEG2RAD;
  const eps = (23.439 - 0.0000004 * n) * DEG2RAD;
  return {
    x: Math.cos(lam),
    y: Math.cos(eps) * Math.sin(lam),
    z: Math.sin(eps) * Math.sin(lam)
  };
}

export function propagateSatelliteGp(gp, timeMs = Date.now()) {
  if (!gp) return null;
  const nRevDay = Number(gp.MEAN_MOTION);
  const e = Math.max(0, Math.min(0.95, Number(gp.ECCENTRICITY) || 0));
  const inc = (Number(gp.INCLINATION) || 0) * DEG2RAD;
  const raan0 = (Number(gp.RA_OF_ASC_NODE) || 0) * DEG2RAD;
  const argp0 = (Number(gp.ARG_OF_PERICENTER) || 0) * DEG2RAD;
  const M0 = (Number(gp.MEAN_ANOMALY) || 0) * DEG2RAD;

  const epochStr = String(gp.EPOCH || '');
  const epochMs = Date.parse(epochStr.endsWith('Z') ? epochStr : `${epochStr}Z`);
  if (!Number.isFinite(nRevDay) || nRevDay <= 0 || !Number.isFinite(epochMs)) return null;

  const n = (nRevDay * 2 * Math.PI) / 86400;
  const a = Math.cbrt(MU / (n * n));
  const p = Math.max(RE * 0.9, a * (1 - e * e));
  const dt = (timeMs - epochMs) / 1000;

  const j2Factor = J2 * Math.pow(RE / p, 2);
  const cosInc0 = Math.cos(inc);
  const raan = raan0 - 1.5 * n * j2Factor * cosInc0 * dt;
  const argp = argp0 + 0.75 * n * j2Factor * (5 * cosInc0 * cosInc0 - 1) * dt;

  let M = (M0 + n * dt) % (2 * Math.PI);
  if (M < 0) M += 2 * Math.PI;

  let E = M;
  for (let i = 0; i < 6; i++) {
    E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  }

  const nu = 2 * Math.atan2(
    Math.sqrt(1 + e) * Math.sin(E / 2),
    Math.sqrt(1 - e) * Math.cos(E / 2)
  );
  const r = a * (1 - e * Math.cos(E));
  const u = argp + nu;

  const cosR = Math.cos(raan);
  const sinR = Math.sin(raan);
  const cosU = Math.cos(u);
  const sinU = Math.sin(u);
  const sinI = Math.sin(inc);

  const xEci = r * (cosR * cosU - sinR * sinU * cosInc0);
  const yEci = r * (sinR * cosU + cosR * sinU * cosInc0);
  const zEci = r * (sinU * sinI);

  const jd = timeMs / 86400000 + 2440587.5;
  const T = (jd - 2451545.0) / 36525.0;
  const gmstDeg = ((280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * T * T) % 360 + 360) % 360;
  const gmst = gmstDeg * DEG2RAD;

  const xEcef = xEci * Math.cos(gmst) + yEci * Math.sin(gmst);
  const yEcef = -xEci * Math.sin(gmst) + yEci * Math.cos(gmst);
  const zEcef = zEci;

  const lon = Math.atan2(yEcef, xEcef) * RAD2DEG;
  const lat = Math.atan2(zEcef, Math.hypot(xEcef, yEcef)) * RAD2DEG;
  const localRe = RE * (1 - 0.00335281 * Math.pow(Math.sin(lat * DEG2RAD), 2));
  const altKm = r - localRe;
  const velKmS = Math.sqrt(Math.max(0, MU * (2 / r - 1 / a)));

  const sun = getSunEciUnit(jd);
  const proj = xEci * sun.x + yEci * sun.y + zEci * sun.z;
  const perpSq = Math.max(0, r * r - proj * proj);
  const inEclipse = proj < 0 && Math.sqrt(perpSq) < RE;

  const periodMin = 1440 / nRevDay;
  const apogeeKm = a * (1 + e) - RE;
  const perigeeKm = a * (1 - e) - RE;
  const revNow = Math.floor((Number(gp.REV_AT_EPOCH) || 0) + (dt / 86400) * nRevDay);

  return {
    lat,
    lon,
    altKm,
    velKmS,
    velKmh: velKmS * 3600,
    inEclipse,
    periodMin,
    apogeeKm,
    perigeeKm,
    inclinationDeg: Number(gp.INCLINATION),
    bstar: Number(gp.BSTAR || 0),
    revNow,
    epochStr,
    xEcef,
    yEcef,
    zEcef
  };
}

export const CSSHQ_FALLBACK_GP = parseTleToGp(
  'CSSHQ / SHENLONG (PRC TEST SPACECRAFT 4)',
  '1 67689U 26024A   26343.72249207  .00000202  00000+0  43578-4 0  9995',
  '2 67689  49.9924 171.5825 0005290 358.9882   1.1048 14.91968126 45643',
  {
    MISSION_NAME: 'CSSHQ / Shenlong Reusable Spaceplane (Flight 4)',
    LAUNCH_VEHICLE: 'Long March 2F (CZ-2F/T) • Jiuquan Satellite Launch Center',
    LAUNCH_DATE: '2026-02-07 UTC'
  }
);

export const NOAA_WEATHER_CATALOG = {
  54234: {
    name: 'NOAA-21 (JPSS-2)',
    orbitClass: 'Polar SSO',
    isGeo: false,
    swathKm: 3040,
    swathDeg: 13.7,
    instruments: 'VIIRS • CrIS • ATMS • OMPS',
    downlink: 'HRPT 1702.5 MHz • X-Band 7812 MHz',
    color: '#38bdf8'
  },
  43013: {
    name: 'NOAA-20 (JPSS-1)',
    orbitClass: 'Polar SSO',
    isGeo: false,
    swathKm: 3040,
    swathDeg: 13.7,
    instruments: 'VIIRS • CrIS • ATMS • OMPS • CERES',
    downlink: 'HRPT 1702.5 MHz • X-Band 7812 MHz',
    color: '#22d3ee'
  },
  37849: {
    name: 'Suomi NPP',
    orbitClass: 'Polar SSO',
    isGeo: false,
    swathKm: 3040,
    swathDeg: 13.7,
    instruments: 'VIIRS • CrIS • ATMS • OMPS • CERES',
    downlink: 'HRPT 1702.5 MHz • X-Band 7812 MHz',
    color: '#67e8f9'
  },
  33591: {
    name: 'NOAA-19',
    orbitClass: 'Polar POES',
    isGeo: false,
    swathKm: 2900,
    swathDeg: 13.0,
    instruments: 'AVHRR/3 • AMSU-A • MHS • HIRS/4',
    downlink: 'APT 137.100 MHz • HRPT 1698.0 MHz',
    color: '#60a5fa'
  },
  28654: {
    name: 'NOAA-18',
    orbitClass: 'Polar POES',
    isGeo: false,
    swathKm: 2900,
    swathDeg: 13.0,
    instruments: 'AVHRR/3 • AMSU-A • MHS • SBUV/2',
    downlink: 'APT 137.9125 MHz • HRPT 1707.0 MHz',
    color: '#818cf8'
  },
  25338: {
    name: 'NOAA-15',
    orbitClass: 'Polar POES',
    isGeo: false,
    swathKm: 2900,
    swathDeg: 13.0,
    instruments: 'AVHRR/3 • AMSU-A • HIRS/3',
    downlink: 'APT 137.620 MHz • HRPT 1702.5 MHz',
    color: '#93c5fd'
  },
  60133: {
    name: 'GOES-19 (GOES-East)',
    orbitClass: 'Geostationary (75.2°W)',
    isGeo: true,
    swathKm: 12000,
    swathDeg: 76.0,
    instruments: 'ABI (16-band) • GLM • SUVI • EXIS • MAG',
    downlink: 'GRB 1686.6 MHz • HRIT 1694.1 MHz',
    color: '#facc15'
  },
  51850: {
    name: 'GOES-18 (GOES-West)',
    orbitClass: 'Geostationary (137.2°W)',
    isGeo: true,
    swathKm: 12000,
    swathDeg: 76.0,
    instruments: 'ABI (16-band) • GLM • SUVI • EXIS • MAG',
    downlink: 'GRB 1686.6 MHz • HRIT 1694.1 MHz',
    color: '#fde047'
  },
  41866: {
    name: 'GOES-16 (East Backup)',
    orbitClass: 'Geostationary Backup',
    isGeo: true,
    swathKm: 12000,
    swathDeg: 76.0,
    instruments: 'ABI (16-band) • GLM • SUVI • EXIS',
    downlink: 'GRB 1686.6 MHz • HRIT 1694.1 MHz',
    color: '#fbbf24'
  }
};

export const NOAA_FALLBACK_TLES = [
  ['NOAA 21 (JPSS-2)', '1 54234U 22150A   26343.54070911  .00000033  00000+0  36355-4 0  9994', '2 54234  98.7246 279.4990 0002724  65.1005 295.0454 14.19562940211428'],
  ['NOAA 20 (JPSS-1)', '1 43013U 17073A   26343.58095117  .00000061  00000+0  49531-4 0  9995', '2 43013  98.7383 281.5035 0001812 101.7395 258.3985 14.19553835469354'],
  ['SUOMI NPP',        '1 37849U 11061A   26343.50561492  .00002029  00000+0  16606-3 0  9994', '2 37849  98.8159 283.8080 0262168 234.2406 123.4169 14.77716307783342'],
  ['NOAA 19',          '1 33591U 09005A   26343.60050923  .00000044  00000+0  47078-4 0  9995', '2 33591  98.9348  54.4337 0012840 252.4520 107.5250 14.13497542919262'],
  ['NOAA 18',          '1 28654U 05018A   26343.57010413  .00000069  00000+0  59459-4 0  9998', '2 28654  98.7989  60.5825 0014406  16.7055 343.4589 14.13759002111092'],
  ['NOAA 15',          '1 25338U 98030A   26343.59803887  .00000100  00000+0  58469-4 0  9993', '2 25338  98.4976 359.4189 0010100 186.9825 173.1217 14.27190448486310'],
  ['GOES 19',          '1 60133U 24119A   26343.53899907 -.00000232  00000+0  00000+0 0  9994', '2 60133   0.0032  80.5253 0000905 239.2102 237.4192  1.00272176  8727'],
  ['GOES 18',          '1 51850U 22021A   26343.51546747  .00000113  00000+0  00000+0 0  9996', '2 51850   0.0660 101.7781 0000332 231.4358 153.6360  1.00273083  8356'],
  ['GOES 16',          '1 41866U 16071A   26343.58010350 -.00000075  00000+0  00000+0 0  9991', '2 41866   0.7702  83.3920 0002537 186.3259 272.7458  1.00272723 36861']
];

export const NOAA_FALLBACK_GPS = NOAA_FALLBACK_TLES.map(([name, l1, l2]) => parseTleToGp(name, l1, l2));

export function buildStarlinkFallbackShell(count = 240) {
  const planes = [
    { inc: 53.16, nRev: 15.064, altLabel: '540 km' },
    { inc: 43.00, nRev: 15.125, altLabel: '530 km' },
    { inc: 70.00, nRev: 14.980, altLabel: '570 km' },
    { inc: 97.60, nRev: 15.015, altLabel: '560 km' }
  ];
  const epoch = new Date().toISOString().replace('Z', '');
  const list = [];
  const total = Math.max(24, Number(count) || 240);
  const perPlane = Math.max(6, Math.ceil(total / 24));
  let idx = 0;
  for (let pIdx = 0; pIdx < 24 && list.length < total; pIdx++) {
    const shell = planes[pIdx % planes.length];
    const raan = (pIdx * 15) % 360;
    for (let sIdx = 0; sIdx < perPlane && list.length < total; sIdx++) {
      idx++;
      const m0 = (sIdx * (360 / perPlane) + pIdx * 13.7) % 360;
      list.push({
        OBJECT_NAME: `STARLINK-${1000 + idx}`,
        OBJECT_ID: `2025-${String(10 + (pIdx % 80)).padStart(3, '0')}A`,
        NORAD_CAT_ID: 70000 + idx,
        EPOCH: epoch,
        MEAN_MOTION: shell.nRev,
        ECCENTRICITY: 0.00018,
        INCLINATION: shell.inc,
        RA_OF_ASC_NODE: raan,
        ARG_OF_PERICENTER: 90,
        MEAN_ANOMALY: m0,
        BSTAR: 0.00012,
        REV_AT_EPOCH: 12000 + idx,
        _isFallbackShell: true
      });
    }
  }
  return list;
}

const MAX_STARLINK_RENDER = 2500;

function createGlowSpriteTexture(THREE, innerRgba, midRgba) {
  if (typeof document === 'undefined' || !THREE) return null;
  const cvs = document.createElement('canvas');
  cvs.width = 64;
  cvs.height = 64;
  const ctx = cvs.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, innerRgba);
  g.addColorStop(0.65, midRgba);
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cvs);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Ray-sphere intersection check: returns true if worldPos lies on the far side of
 * the solid Earth globe from camera.position (occluded by the sphere of radius rOcc).
 */
function isOccludedByEarthSphere(camPos, worldPos, globeCenter, occRadius) {
  const dx = worldPos.x - camPos.x;
  const dy = worldPos.y - camPos.y;
  const dz = worldPos.z - camPos.z;
  const fx = camPos.x - globeCenter.x;
  const fy = camPos.y - globeCenter.y;
  const fz = camPos.z - globeCenter.z;
  const a = dx * dx + dy * dy + dz * dz;
  if (a < 1e-8) return false;
  const b = 2 * (fx * dx + fy * dy + fz * dz);
  const c = (fx * fx + fy * fy + fz * fz) - occRadius * occRadius;
  const disc = b * b - 4 * a * c;
  if (disc <= 0) return false;
  const sq = Math.sqrt(disc);
  const t1 = (-b - sq) / (2 * a);
  const t2 = (-b + sq) / (2 * a);
  return (t1 > 0.001 && t1 < 0.999) || (t2 > 0.001 && t2 < 0.999);
}

export function initSatelliteTrackingEngine(deps = {}) {
  const { THREE, globeGroup, R_BASE_GLOBE = 100, latLonToVector3, startCameraSlerpTo, setFocusToEarth } = deps;
  if (typeof window !== 'undefined' && window.__SATELLITE_TRACKING_ENGINE_INIT) {
    return window.__SATELLITE_TRACKING_ENGINE;
  }
  if (typeof window !== 'undefined') window.__SATELLITE_TRACKING_ENGINE_INIT = true;

  const state = {
    starlink: {
      enabled: false,
      loading: false,
      gps: [],
      states: [],
      source: '',
      updatedUtc: '',
      fetchedMs: 0,
      selectedCatnr: null,
      hoveredCatnr: null,
      hitTargets: []
    },
    csshq: {
      enabled: false,
      loading: false,
      gp: CSSHQ_FALLBACK_GP,
      liveStatus: 'LATEST KNOWN ORBIT',
      source: 'Fallback Parameters (NORAD 67689)',
      updatedUtc: '',
      fetchedMs: 0,
      pos: null,
      hitTarget: null
    },
    noaa: {
      enabled: false,
      loading: false,
      gps: [...NOAA_FALLBACK_GPS],
      states: [],
      source: 'NOAA/GOES Fallback Catalog (9)',
      updatedUtc: '',
      fetchedMs: 0,
      selectedCatnr: null,
      hitTargets: []
    },
    lastPropagateMs: 0
  };

  let starlinkGroup = null;
  let starlinkPoints = null;
  let starlinkPositions = null;
  let starlinkColors = null;
  let starlinkOrbitLine = null;
  let csshqGroup = null;
  let csshqCraft = null;
  let noaaGroup = null;
  const noaaMeshMap = new Map();

  function build3DSpaceplaneMesh() {
    const grp = new THREE.Group();
    const bodyMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const wingMat = new THREE.MeshBasicMaterial({ color: 0xfb923c, side: THREE.DoubleSide });
    const heatMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.4, 8), bodyMat);
    nose.rotation.x = Math.PI / 2;
    grp.add(nose);

    const wingGeom = new THREE.BufferGeometry();
    wingGeom.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0.5,   -0.95, 0, -0.55,   0.95, 0, -0.55
    ], 3));
    grp.add(new THREE.Mesh(wingGeom, wingMat));

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.45), heatMat);
    tail.position.set(0, 0.24, -0.35);
    grp.add(tail);

    const engine = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), heatMat);
    engine.position.set(0, 0, -0.72);
    grp.add(engine);
    return grp;
  }

  function addSurfaceRing(targetGroup, lat, lon, angularDeg, colorHex, opacity = 0.65, radius = R_BASE_GLOBE + 0.16) {
    const pts = [];
    const lat0 = lat * DEG2RAD;
    const lon0 = lon * DEG2RAD;
    const d = Math.max(1, Math.min(82, angularDeg)) * DEG2RAD;
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const brg = (i / steps) * Math.PI * 2;
      const sinLat = Math.sin(lat0) * Math.cos(d) + Math.cos(lat0) * Math.sin(d) * Math.cos(brg);
      const pLat = Math.asin(Math.max(-1, Math.min(1, sinLat)));
      const pLon = lon0 + Math.atan2(
        Math.sin(brg) * Math.sin(d) * Math.cos(lat0),
        Math.cos(d) - Math.sin(lat0) * sinLat
      );
      pts.push(latLonToVector3(pLat * RAD2DEG, pLon * RAD2DEG, radius));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity });
    const line = new THREE.Line(g, m);
    line.frustumCulled = false;
    targetGroup.add(line);
  }

  function buildOrbitRingGeometry(gp, nowMs, radiusScaleFn, samples = 96) {
    const st0 = propagateSatelliteGp(gp, nowMs);
    if (!st0) return null;
    const periodMs = Math.max(600000, st0.periodMin * 60000);
    const pts = [];
    for (let i = 0; i <= samples; i++) {
      const t = nowMs + (i / samples) * periodMs;
      const s = propagateSatelliteGp(gp, t);
      if (!s) continue;
      pts.push(latLonToVector3(s.lat, s.lon, radiusScaleFn(s)));
    }
    if (pts.length < 3) return null;
    return new THREE.BufferGeometry().setFromPoints(pts);
  }

  function ensureStarlinkScene() {
    if (!THREE || !globeGroup || !latLonToVector3) return;
    if (!starlinkGroup) {
      starlinkGroup = new THREE.Group();
      starlinkGroup.name = 'sat_track_starlink_group';
      globeGroup.add(starlinkGroup);

      starlinkPositions = new Float32Array(MAX_STARLINK_RENDER * 3);
      starlinkColors = new Float32Array(MAX_STARLINK_RENDER * 3);
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(starlinkPositions, 3));
      geom.setAttribute('color', new THREE.BufferAttribute(starlinkColors, 3));
      geom.setDrawRange(0, 0);

      const spriteTex = createGlowSpriteTexture(THREE, 'rgba(56,189,248,0.95)', 'rgba(14,165,233,0.38)');
      const mat = new THREE.PointsMaterial({
        size: 6.5,
        sizeAttenuation: false,
        map: spriteTex || undefined,
        vertexColors: true,
        transparent: true,
        opacity: 0.94,
        depthTest: true,
        depthWrite: false
      });
      starlinkPoints = new THREE.Points(geom, mat);
      starlinkPoints.name = 'sat_track_starlink_points';
      starlinkPoints.frustumCulled = false;
      starlinkGroup.add(starlinkPoints);

      const orbGeom = new THREE.BufferGeometry();
      const orbMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 });
      starlinkOrbitLine = new THREE.Line(orbGeom, orbMat);
      starlinkOrbitLine.name = 'sat_track_starlink_orbit_line';
      starlinkOrbitLine.frustumCulled = false;
      starlinkOrbitLine.visible = false;
      starlinkGroup.add(starlinkOrbitLine);
    }
    starlinkGroup.visible = state.starlink.enabled;
  }

  function updateStarlinkPositions(nowMs) {
    ensureStarlinkScene();
    if (!starlinkGroup || !state.starlink.enabled || !starlinkPoints) return;
    const gps = state.starlink.gps;
    const count = Math.min(gps.length, MAX_STARLINK_RENDER);
    const outStates = new Array(count);
    const tmpC = new THREE.Color();
    const selCatnr = state.starlink.selectedCatnr || state.starlink.hoveredCatnr;
    let activeIdx = 0;

    for (let i = 0; i < count; i++) {
      const gp = gps[i];
      const st = propagateSatelliteGp(gp, nowMs);
      if (!st) continue;
      const rUnits = R_BASE_GLOBE * (1 + Math.max(0.025, Math.min(0.45, st.altKm / RE)));
      const v = latLonToVector3(st.lat, st.lon, rUnits);
      const j = activeIdx * 3;
      starlinkPositions[j] = v.x;
      starlinkPositions[j + 1] = v.y;
      starlinkPositions[j + 2] = v.z;

      const isSel = Number(gp.NORAD_CAT_ID) === Number(selCatnr);
      tmpC.set(isSel ? '#fde047' : st.inEclipse ? '#38bdf8' : '#a5f3fc');
      starlinkColors[j] = tmpC.r;
      starlinkColors[j + 1] = tmpC.g;
      starlinkColors[j + 2] = tmpC.b;
      outStates[activeIdx] = { gp, st, worldLocal: v };
      activeIdx++;
    }
    outStates.length = activeIdx;
    state.starlink.states = outStates;

    const geom = starlinkPoints.geometry;
    geom.attributes.position.needsUpdate = true;
    geom.attributes.color.needsUpdate = true;
    geom.setDrawRange(0, activeIdx);
    geom.computeBoundingSphere();

    // Update highlight orbit track when a specific Starlink is hovered or selected
    if (starlinkOrbitLine) {
      const target = outStates.find((x) => Number(x.gp.NORAD_CAT_ID) === Number(selCatnr));
      if (target) {
        const nextGeom = buildOrbitRingGeometry(
          target.gp,
          nowMs,
          (s) => R_BASE_GLOBE * (1 + Math.max(0.025, Math.min(0.45, s.altKm / RE))),
          72
        );
        if (nextGeom) {
          starlinkOrbitLine.geometry.dispose();
          starlinkOrbitLine.geometry = nextGeom;
          starlinkOrbitLine.visible = true;
        }
      } else {
        starlinkOrbitLine.visible = false;
      }
    }
  }

  function clearGroup(grp) {
    if (!grp) return;
    while (grp.children.length > 0) {
      const ch = grp.children[0];
      grp.remove(ch);
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material) {
        if (Array.isArray(ch.material)) ch.material.forEach((m) => m.dispose());
        else ch.material.dispose();
      }
    }
  }

  function rebuildCsshqStaticOrbits(nowMs) {
    if (!THREE || !globeGroup || !latLonToVector3) return;
    if (!csshqGroup) {
      csshqGroup = new THREE.Group();
      csshqGroup.name = 'sat_track_csshq_group';
      globeGroup.add(csshqGroup);
    }
    clearGroup(csshqGroup);
    if (!state.csshq.enabled || !state.csshq.gp) {
      csshqGroup.visible = false;
      return;
    }
    csshqGroup.visible = true;

    const stNow = propagateSatelliteGp(state.csshq.gp, nowMs);
    state.csshq.pos = stNow;

    // 1. 3D Orbit Ring (1.5 orbits for ascending/descending crossing clarity)
    const orbPts = [];
    const groundPts = [];
    if (stNow) {
      const spanMs = Math.max(600000, stNow.periodMin * 60000) * 1.5;
      for (let i = 0; i <= 140; i++) {
        const t = nowMs - spanMs * 0.25 + (i / 140) * spanMs;
        const s = propagateSatelliteGp(state.csshq.gp, t);
        if (!s) continue;
        orbPts.push(latLonToVector3(s.lat, s.lon, R_BASE_GLOBE * (1 + Math.max(0.03, s.altKm / RE))));
        groundPts.push(latLonToVector3(s.lat, s.lon, R_BASE_GLOBE + 0.17));
      }
    }
    if (orbPts.length >= 2) {
      const og = new THREE.BufferGeometry().setFromPoints(orbPts);
      const om = new THREE.LineBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.78 });
      const ol = new THREE.Line(og, om);
      ol.name = 'sat_track_csshq_orbit_line';
      ol.frustumCulled = false;
      csshqGroup.add(ol);
    }
    if (groundPts.length >= 2) {
      const gg = new THREE.BufferGeometry().setFromPoints(groundPts);
      const gm = new THREE.LineBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.55 });
      const gl = new THREE.Line(gg, gm);
      gl.name = 'sat_track_csshq_ground_track';
      gl.frustumCulled = false;
      csshqGroup.add(gl);
    }

    // 2. 3D Delta-wing Spaceplane Mesh + Nadir Tether + Horizon Ring
    csshqCraft = build3DSpaceplaneMesh();
    csshqCraft.name = 'sat_track_csshq_craft';
    csshqGroup.add(csshqCraft);

    if (stNow) {
      const rUnits = R_BASE_GLOBE * (1 + Math.max(0.03, stNow.altKm / RE));
      const pSat = latLonToVector3(stNow.lat, stNow.lon, rUnits);
      const pGround = latLonToVector3(stNow.lat, stNow.lon, R_BASE_GLOBE + 0.16);
      csshqCraft.position.copy(pSat);
      csshqCraft.lookAt(0, 0, 0);

      const nGeom = new THREE.BufferGeometry().setFromPoints([pSat, pGround]);
      const nMat = new THREE.LineBasicMaterial({ color: 0xfda4af, transparent: true, opacity: 0.65 });
      const nLine = new THREE.Line(nGeom, nMat);
      nLine.name = 'sat_track_csshq_nadir';
      csshqGroup.add(nLine);

      const horDeg = Math.acos(Math.min(1, RE / (RE + Math.max(100, stNow.altKm)))) * RAD2DEG;
      addSurfaceRing(csshqGroup, stNow.lat, stNow.lon, horDeg, 0xfb923c, 0.52, R_BASE_GLOBE + 0.16);
    }
  }

  function noaaRadiusUnits(gp, st) {
    const meta = NOAA_WEATHER_CATALOG[Number(gp.NORAD_CAT_ID)];
    const isGeo = meta ? meta.isGeo : st.altKm > 15000;
    return isGeo ? R_BASE_GLOBE * 2.15 : R_BASE_GLOBE * (1 + Math.max(0.04, Math.min(0.45, st.altKm / RE)));
  }

  function rebuildNoaaStaticScene(nowMs) {
    if (!THREE || !globeGroup || !latLonToVector3) return;
    if (!noaaGroup) {
      noaaGroup = new THREE.Group();
      noaaGroup.name = 'sat_track_noaa_group';
      globeGroup.add(noaaGroup);
    }
    clearGroup(noaaGroup);
    noaaMeshMap.clear();

    if (!state.noaa.enabled) {
      noaaGroup.visible = false;
      return;
    }
    noaaGroup.visible = true;

    const outStates = [];
    for (const gp of state.noaa.gps) {
      const catnr = Number(gp.NORAD_CAT_ID);
      const st = propagateSatelliteGp(gp, nowMs);
      if (!st) continue;
      const meta = NOAA_WEATHER_CATALOG[catnr] || {
        name: gp.OBJECT_NAME || `NOAA ${catnr}`,
        orbitClass: st.altKm > 15000 ? 'Geostationary' : 'Polar Weather',
        isGeo: st.altKm > 15000,
        swathKm: st.altKm > 15000 ? 12000 : 2900,
        swathDeg: st.altKm > 15000 ? 74 : 13.4,
        instruments: 'Meteorological Imager / Sounder',
        downlink: 'HRPT / GRB Weather Broadcast',
        color: '#38bdf8'
      };
      const colHex = new THREE.Color(meta.color).getHex();

      // Orbit ring (polar orbits + GEO arc)
      const oGeom = buildOrbitRingGeometry(gp, nowMs, (s) => noaaRadiusUnits(gp, s), meta.isGeo ? 48 : 84);
      if (oGeom) {
        const oMat = new THREE.LineBasicMaterial({ color: colHex, transparent: true, opacity: meta.isGeo ? 0.35 : 0.42 });
        const oLine = new THREE.Line(oGeom, oMat);
        oLine.name = `sat_track_noaa_orbit_${catnr}`;
        oLine.frustumCulled = false;
        noaaGroup.add(oLine);
      }

      // 3D satellite marker sphere
      const rUnits = noaaRadiusUnits(gp, st);
      const pSat = latLonToVector3(st.lat, st.lon, rUnits);
      const pGround = latLonToVector3(st.lat, st.lon, R_BASE_GLOBE + 0.16);
      const satMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(meta.isGeo ? 1.85 : 1.05, 0),
        new THREE.MeshBasicMaterial({ color: colHex })
      );
      satMesh.name = `sat_track_noaa_sat_${catnr}`;
      satMesh.position.copy(pSat);
      noaaGroup.add(satMesh);

      const nLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([pSat, pGround]),
        new THREE.LineBasicMaterial({ color: colHex, transparent: true, opacity: meta.isGeo ? 0.25 : 0.45 })
      );
      noaaGroup.add(nLine);

      // Sensor swath / footprint ring on Earth surface
      addSurfaceRing(noaaGroup, st.lat, st.lon, meta.swathDeg, colHex, meta.isGeo ? 0.28 : 0.48, R_BASE_GLOBE + 0.16);

      noaaMeshMap.set(catnr, { gp, meta, satMesh, rUnits });
      outStates.push({ gp, meta, st, localPos: pSat });
    }
    state.noaa.states = outStates;
  }

  function updateButtonUi() {
    const bStar = document.getElementById('btn-track-starlink');
    const bCss = document.getElementById('btn-track-csshq');
    const bNoaa = document.getElementById('btn-track-noaa-wx');
    if (bStar) bStar.classList.toggle('sat-track-active', state.starlink.enabled);
    if (bCss) bCss.classList.toggle('sat-track-active', state.csshq.enabled);
    if (bNoaa) bNoaa.classList.toggle('sat-track-active', state.noaa.enabled);

    const pill = document.getElementById('sat-tracking-status-pill');
    const metaEl = document.getElementById('sat-tracking-pill-meta');
    const statsEl = document.getElementById('sat-tracking-pill-stats');
    const anyOn = state.starlink.enabled || state.csshq.enabled || state.noaa.enabled;

    if (pill) {
      if (!anyOn || document.body?.dataset?.uiContext !== 'EARTH') {
        pill.style.display = 'none';
      } else {
        pill.style.display = 'block';
        if (metaEl) {
          const loadingAny = state.starlink.loading || state.csshq.loading || state.noaa.loading;
          const utc = state.starlink.updatedUtc || state.noaa.updatedUtc || state.csshq.updatedUtc || 'Live J2';
          metaEl.textContent = loadingAny ? 'Syncing TLEs...' : utc;
        }
        if (statsEl) {
          const parts = [];
          if (state.starlink.enabled) {
            parts.push(`<span style="color:#38bdf8;">Starlink: <b>${state.starlink.states.length || state.starlink.gps.length}</b></span>`);
          }
          if (state.csshq.enabled) {
            const p = state.csshq.pos;
            const altStr = p ? `${Math.round(p.altKm)} km` : 'Orbital';
            parts.push(`<span style="color:#fda4af;">CSSHQ: <b>${altStr}</b></span>`);
          }
          if (state.noaa.enabled) {
            parts.push(`<span style="color:#fde68a;">NOAA WX: <b>${state.noaa.states.length || state.noaa.gps.length}</b></span>`);
          }
          statsEl.innerHTML = parts.join(' ');
        }
      }
      window.__layoutGlobesOverlays?.();
    }
  }

  async function refreshGroup(groupName, force = false) {
    const g = state[groupName];
    if (!g || g.loading) return;
    g.loading = true;
    updateButtonUi();
    try {
      const res = window.globeDesktopAPI?.fetchTrackingSatellites
        ? await window.globeDesktopAPI.fetchTrackingSatellites({ group: groupName, force })
        : null;
      if (res && Array.isArray(res.satellites) && res.satellites.length > 0) {
        if (groupName === 'starlink') {
          g.gps = res.satellites;
          g.source = res.source || 'CelesTrak / TLE API';
          g.updatedUtc = res.updatedUtc || '';
          g.fetchedMs = res.fetchedMs || Date.now();
          updateStarlinkPositions(Date.now());
        } else if (groupName === 'csshq') {
          g.gp = { ...CSSHQ_FALLBACK_GP, ...res.satellites[0] };
          g.liveStatus = res.status || 'LIVE ON-ORBIT';
          g.source = res.source || 'CelesTrak / TLE API';
          g.updatedUtc = res.updatedUtc || '';
          g.fetchedMs = res.fetchedMs || Date.now();
          rebuildCsshqStaticOrbits(Date.now());
        } else if (groupName === 'noaa') {
          g.gps = res.satellites;
          g.source = res.source || 'NOAA/GOES CelesTrak GP';
          g.updatedUtc = res.updatedUtc || '';
          g.fetchedMs = res.fetchedMs || Date.now();
          rebuildNoaaStaticScene(Date.now());
        }
      }
    } catch (err) {
      console.warn(`[SAT TRACK REV 14.03] ${groupName} fetch warning:`, err.message);
    } finally {
      if (groupName === 'starlink' && g.gps.length === 0) {
        g.gps = buildStarlinkFallbackShell(240);
        g.source = 'Walker Fallback Shell (Offline)';
        g.updatedUtc = new Date().toISOString().slice(11, 16) + ' UTC';
        g.fetchedMs = Date.now();
        updateStarlinkPositions(Date.now());
      } else if (groupName === 'csshq' && !g.fetchedMs) {
        g.fetchedMs = Date.now();
        g.updatedUtc = new Date().toISOString().slice(11, 16) + ' UTC';
        rebuildCsshqStaticOrbits(Date.now());
      } else if (groupName === 'noaa' && !g.fetchedMs) {
        g.fetchedMs = Date.now();
        g.updatedUtc = new Date().toISOString().slice(11, 16) + ' UTC';
        rebuildNoaaStaticScene(Date.now());
      }
      g.loading = false;
      updateButtonUi();
    }
  }

  function setStarlinkEnabled(on) {
    state.starlink.enabled = Boolean(on);
    if (state.starlink.enabled && state.starlink.gps.length === 0) {
      state.starlink.gps = buildStarlinkFallbackShell(240);
      state.starlink.source = 'Warm-Start Shell (Syncing Live...)';
    }
    ensureStarlinkScene();
    updateStarlinkPositions(Date.now());
    updateButtonUi();
    if (state.starlink.enabled) refreshGroup('starlink', false);
  }

  function setCsshqEnabled(on) {
    state.csshq.enabled = Boolean(on);
    rebuildCsshqStaticOrbits(Date.now());
    updateButtonUi();
    if (state.csshq.enabled) refreshGroup('csshq', false);
  }

  function setNoaaWxEnabled(on) {
    state.noaa.enabled = Boolean(on);
    rebuildNoaaStaticScene(Date.now());
    updateButtonUi();
    if (state.noaa.enabled) refreshGroup('noaa', false);
  }

  function centerCameraOn(lat, lon, altUnits) {
    if (typeof setFocusToEarth === 'function' && document.body?.dataset?.uiContext !== 'EARTH') {
      setFocusToEarth();
    }
    if (typeof startCameraSlerpTo === 'function') {
      startCameraSlerpTo(lat, lon, altUnits);
    }
  }

  function openStarlinkCard(item) {
    const card = document.getElementById('selected-card');
    const cardName = document.getElementById('card-name');
    const cardDetails = document.getElementById('card-details');
    if (!card || !cardName || !cardDetails) return;
    const { gp, st } = item;
    state.starlink.selectedCatnr = gp.NORAD_CAT_ID;
    card.style.borderColor = '#38bdf8';
    cardName.innerHTML = `<span style="color:#7dd3fc;">🛰️ ${escHtml(gp.OBJECT_NAME)}</span> <button id="btn-sat-center-card" class="zoom-btn-mini" style="width:auto;padding:0 6px;font-size:9.5px;margin-left:6px;border-color:#38bdf8;color:#bae6fd;">🎯 Center</button>`;
    cardDetails.innerHTML = `
      <div style="display:flex;justify-content:space-between;font-size:10px;color:#94a3b8;font-family:monospace;margin-bottom:5px;">
        <span>NORAD: <b style="color:#fde68a;">${escHtml(gp.NORAD_CAT_ID)}</b></span>
        <span>COSPAR: <b style="color:#a7f3d0;">${escHtml(gp.OBJECT_ID || '--')}</b></span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;">
        <div style="background:rgba(15,23,42,0.82);padding:4px 6px;border-radius:5px;border:1px solid rgba(56,189,248,0.24);">
          <span style="font-size:8.4px;color:#94a3b8;display:block;">ALTITUDE</span>
          <b style="color:#38bdf8;">${st.altKm.toFixed(1)} km</b>
        </div>
        <div style="background:rgba(15,23,42,0.82);padding:4px 6px;border-radius:5px;border:1px solid rgba(56,189,248,0.24);">
          <span style="font-size:8.4px;color:#94a3b8;display:block;">VELOCITY</span>
          <b style="color:#34d399;">${st.velKmS.toFixed(2)} km/s</b>
        </div>
        <div style="background:rgba(15,23,42,0.82);padding:4px 6px;border-radius:5px;border:1px solid rgba(56,189,248,0.24);">
          <span style="font-size:8.4px;color:#94a3b8;display:block;">INCLINATION</span>
          <b style="color:#fde68a;">${st.inclinationDeg.toFixed(2)}°</b>
        </div>
      </div>
      <div style="font-size:9.5px;color:#cbd5e1;font-family:monospace;margin-top:5px;">
        Subpoint: ${st.lat.toFixed(2)}°, ${st.lon.toFixed(2)}° &bull; Period: ${st.periodMin.toFixed(1)} min &bull; ${st.inEclipse ? '🌑 Eclipse' : '☀️ Sunlit'}<br/>
        Source: ${escHtml(state.starlink.source)} &bull; Epoch: ${escHtml(String(st.epochStr).slice(0, 16).replace('T', ' '))} UTC
      </div>
    `;
    card.style.display = 'block';
    document.getElementById('btn-sat-center-card')?.addEventListener('click', () => {
      const live = state.starlink.states.find((x) => Number(x.gp.NORAD_CAT_ID) === Number(gp.NORAD_CAT_ID));
      const p = live ? live.st : st;
      centerCameraOn(p.lat, p.lon, 1.45);
    });
    window.__layoutGlobesOverlays?.();
  }

  function openCsshqCard() {
    const card = document.getElementById('selected-card');
    const cardName = document.getElementById('card-name');
    const cardDetails = document.getElementById('card-details');
    if (!card || !cardName || !cardDetails || !state.csshq.pos) return;
    const gp = state.csshq.gp;
    const st = state.csshq.pos;
    card.style.borderColor = '#f43f5e';
    cardName.innerHTML = `<span style="color:#fda4af;">🛸 Chinese Space Plane (CSSHQ / Shenlong)</span> <button id="btn-sat-center-card" class="zoom-btn-mini" style="width:auto;padding:0 6px;font-size:9.5px;margin-left:6px;border-color:#f43f5e;color:#fecdd3;">🎯 Center</button>`;
    cardDetails.innerHTML = `
      <div style="display:flex;justify-content:space-between;font-size:10px;color:#94a3b8;font-family:monospace;margin-bottom:5px;">
        <span>Status: <b style="color:#4ade80;">${escHtml(state.csshq.liveStatus)}</b></span>
        <span>NORAD: <b style="color:#fde68a;">${escHtml(gp.NORAD_CAT_ID)}</b> (${escHtml(gp.OBJECT_ID || '2026-024A')})</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;">
        <div style="background:rgba(15,23,42,0.82);padding:4px 6px;border-radius:5px;border:1px solid rgba(244,63,94,0.3);">
          <span style="font-size:8.4px;color:#94a3b8;display:block;">ALTITUDE</span>
          <b style="color:#fb923c;">${st.altKm.toFixed(1)} km</b>
        </div>
        <div style="background:rgba(15,23,42,0.82);padding:4px 6px;border-radius:5px;border:1px solid rgba(244,63,94,0.3);">
          <span style="font-size:8.4px;color:#94a3b8;display:block;">VELOCITY</span>
          <b style="color:#34d399;">${st.velKmS.toFixed(2)} km/s</b>
        </div>
        <div style="background:rgba(15,23,42,0.82);padding:4px 6px;border-radius:5px;border:1px solid rgba(244,63,94,0.3);">
          <span style="font-size:8.4px;color:#94a3b8;display:block;">INCLINATION</span>
          <b style="color:#fde68a;">${st.inclinationDeg.toFixed(2)}°</b>
        </div>
      </div>
      <div style="font-size:9.5px;color:#cbd5e1;font-family:monospace;margin-top:5px;">
        Apogee/Perigee: ${st.apogeeKm.toFixed(1)} × ${st.perigeeKm.toFixed(1)} km &bull; Period: ${st.periodMin.toFixed(1)} min &bull; Rev #${st.revNow}<br/>
        Subpoint: ${st.lat.toFixed(2)}°, ${st.lon.toFixed(2)}° &bull; ${st.inEclipse ? '🌑 Eclipse' : '☀️ Sunlit'}<br/>
        Launch: Long March 2F (Jiuquan • 2026-02-07 UTC) &bull; Element Epoch: ${escHtml(String(st.epochStr).slice(0, 16).replace('T', ' '))} UTC
      </div>
    `;
    card.style.display = 'block';
    document.getElementById('btn-sat-center-card')?.addEventListener('click', () => {
      const p = state.csshq.pos || st;
      centerCameraOn(p.lat, p.lon, 1.55);
    });
    window.__layoutGlobesOverlays?.();
  }

  function openNoaaCard(item) {
    const card = document.getElementById('selected-card');
    const cardName = document.getElementById('card-name');
    const cardDetails = document.getElementById('card-details');
    if (!card || !cardName || !cardDetails) return;
    const { gp, meta, st } = item;
    state.noaa.selectedCatnr = gp.NORAD_CAT_ID;
    card.style.borderColor = meta.color || '#38bdf8';
    cardName.innerHTML = `<span style="color:${meta.color || '#7dd3fc'};">🛰️ ${escHtml(meta.name)}</span> <button id="btn-sat-center-card" class="zoom-btn-mini" style="width:auto;padding:0 6px;font-size:9.5px;margin-left:6px;border-color:${meta.color || '#38bdf8'};color:#f8fafc;">🎯 Center</button>`;
    cardDetails.innerHTML = `
      <div style="display:flex;justify-content:space-between;font-size:10px;color:#94a3b8;font-family:monospace;margin-bottom:5px;">
        <span>Class: <b style="color:${meta.color || '#38bdf8'};">${escHtml(meta.orbitClass)}</b></span>
        <span>NORAD: <b style="color:#fde68a;">${escHtml(gp.NORAD_CAT_ID)}</b></span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;">
        <div style="background:rgba(15,23,42,0.82);padding:4px 6px;border-radius:5px;border:1px solid rgba(56,189,248,0.24);">
          <span style="font-size:8.4px;color:#94a3b8;display:block;">ALTITUDE</span>
          <b style="color:#38bdf8;">${Math.round(st.altKm).toLocaleString()} km</b>
        </div>
        <div style="background:rgba(15,23,42,0.82);padding:4px 6px;border-radius:5px;border:1px solid rgba(56,189,248,0.24);">
          <span style="font-size:8.4px;color:#94a3b8;display:block;">VELOCITY</span>
          <b style="color:#34d399;">${st.velKmS.toFixed(2)} km/s</b>
        </div>
        <div style="background:rgba(15,23,42,0.82);padding:4px 6px;border-radius:5px;border:1px solid rgba(56,189,248,0.24);">
          <span style="font-size:8.4px;color:#94a3b8;display:block;">SWATH WIDTH</span>
          <b style="color:#fde68a;">${meta.swathKm.toLocaleString()} km</b>
        </div>
      </div>
      <div style="font-size:9.5px;color:#cbd5e1;font-family:monospace;margin-top:5px;">
        Instruments: <b style="color:#f8fafc;">${escHtml(meta.instruments)}</b><br/>
        Downlink: <b style="color:#a5f3fc;">${escHtml(meta.downlink)}</b><br/>
        Subpoint: ${st.lat.toFixed(2)}°, ${st.lon.toFixed(2)}° &bull; Inc: ${st.inclinationDeg.toFixed(2)}° &bull; Period: ${st.periodMin.toFixed(1)} min<br/>
        Epoch: ${escHtml(String(st.epochStr).slice(0, 16).replace('T', ' '))} UTC
      </div>
    `;
    card.style.display = 'block';
    document.getElementById('btn-sat-center-card')?.addEventListener('click', () => {
      centerCameraOn(st.lat, st.lon, meta.isGeo ? 240.0 : 2.1);
    });
    window.__layoutGlobesOverlays?.();
  }

  function renderSatellites2DOverlay({ labelsCtx, globeGroup: gGroup, camera, THREE: T3, showLabels }) {
    state.starlink.hitTargets.length = 0;
    state.csshq.hitTarget = null;
    state.noaa.hitTargets.length = 0;

    const anyOn = state.starlink.enabled || state.csshq.enabled || state.noaa.enabled;
    if (!anyOn || !labelsCtx || !gGroup || !camera || document.body?.dataset?.uiContext !== 'EARTH') return;

    const nowMs = Date.now();
    if (nowMs - state.lastPropagateMs > 220) {
      state.lastPropagateMs = nowMs;
      if (state.starlink.enabled) updateStarlinkPositions(nowMs);
      if (state.csshq.enabled && state.csshq.gp) {
        const st = propagateSatelliteGp(state.csshq.gp, nowMs);
        state.csshq.pos = st;
        if (st && csshqCraft) {
          const rUnits = R_BASE_GLOBE * (1 + Math.max(0.03, st.altKm / RE));
          csshqCraft.position.copy(latLonToVector3(st.lat, st.lon, rUnits));
          csshqCraft.lookAt(0, 0, 0);
        }
      }
      if (state.noaa.enabled) {
        for (const item of state.noaa.states) {
          const st = propagateSatelliteGp(item.gp, nowMs);
          if (st) {
            item.st = st;
            const rUnits = noaaRadiusUnits(item.gp, st);
            item.localPos = latLonToVector3(st.lat, st.lon, rUnits);
            const entry = noaaMeshMap.get(Number(item.gp.NORAD_CAT_ID));
            if (entry?.satMesh) entry.satMesh.position.copy(item.localPos);
          }
        }
      }
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const globeCenter = new T3.Vector3();
    gGroup.getWorldPosition(globeCenter);
    const camPos = camera.position;
    const occRadius = R_BASE_GLOBE * 0.992;
    const worldPos = new T3.Vector3();

    // 1. Starlink hit targets (pickable + hovered name highlight)
    if (state.starlink.enabled) {
      for (let i = 0; i < state.starlink.states.length; i++) {
        const item = state.starlink.states[i];
        worldPos.copy(item.worldLocal);
        gGroup.localToWorld(worldPos);
        if (isOccludedByEarthSphere(camPos, worldPos, globeCenter, occRadius)) continue;
        const proj = worldPos.clone().project(camera);
        if (proj.z < -1 || proj.z > 1) continue;
        const sx = (proj.x * 0.5 + 0.5) * vw;
        const sy = (-proj.y * 0.5 + 0.5) * vh;
        if (sx < -10 || sx > vw + 10 || sy < -10 || sy > vh + 10) continue;

        if (Number(item.gp.NORAD_CAT_ID) === Number(state.starlink.selectedCatnr) ||
            Number(item.gp.NORAD_CAT_ID) === Number(state.starlink.hoveredCatnr)) {
          labelsCtx.save();
          labelsCtx.strokeStyle = '#fde047';
          labelsCtx.lineWidth = 1.6;
          labelsCtx.beginPath();
          labelsCtx.arc(sx, sy, 6.5, 0, Math.PI * 2);
          labelsCtx.stroke();
          labelsCtx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
          labelsCtx.fillStyle = 'rgba(9,15,29,0.88)';
          const tw = labelsCtx.measureText(item.gp.OBJECT_NAME).width;
          labelsCtx.fillRect(sx + 8, sy - 7, tw + 6, 13);
          labelsCtx.fillStyle = '#fde68a';
          labelsCtx.fillText(item.gp.OBJECT_NAME, sx + 11, sy + 3);
          labelsCtx.restore();
        }
        state.starlink.hitTargets.push({ x: sx, y: sy, r: 9, item });
      }
    }

    // 2. Chinese Space Plane badge
    if (state.csshq.enabled && state.csshq.pos) {
      const st = state.csshq.pos;
      const rUnits = R_BASE_GLOBE * (1 + Math.max(0.03, st.altKm / RE));
      latLonToVector3(st.lat, st.lon, rUnits, worldPos);
      gGroup.localToWorld(worldPos);
      if (!isOccludedByEarthSphere(camPos, worldPos, globeCenter, occRadius)) {
        const proj = worldPos.clone().project(camera);
        if (proj.z >= -1 && proj.z <= 1) {
          const sx = (proj.x * 0.5 + 0.5) * vw;
          const sy = (-proj.y * 0.5 + 0.5) * vh;
          if (sx >= -30 && sx <= vw + 30 && sy >= -30 && sy <= vh + 30) {
            labelsCtx.save();
            labelsCtx.fillStyle = '#f43f5e';
            labelsCtx.strokeStyle = '#fef2f2';
            labelsCtx.lineWidth = 1.6;
            labelsCtx.beginPath();
            labelsCtx.moveTo(sx, sy - 7);
            labelsCtx.lineTo(sx + 6, sy + 5);
            labelsCtx.lineTo(sx - 6, sy + 5);
            labelsCtx.closePath();
            labelsCtx.fill();
            labelsCtx.stroke();
            const txt = `CSSHQ · ${Math.round(st.altKm)}km`;
            labelsCtx.font = '700 9.8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
            const tw = labelsCtx.measureText(txt).width;
            labelsCtx.fillStyle = 'rgba(24, 10, 18, 0.88)';
            labelsCtx.fillRect(sx + 9, sy - 7, tw + 8, 14);
            labelsCtx.strokeStyle = 'rgba(244, 63, 94, 0.75)';
            labelsCtx.lineWidth = 1;
            labelsCtx.strokeRect(sx + 9, sy - 7, tw + 8, 14);
            labelsCtx.fillStyle = '#fecdd3';
            labelsCtx.fillText(txt, sx + 13, sy + 3);
            labelsCtx.restore();
            state.csshq.hitTarget = { x: sx, y: sy, r: 16 };
          }
        }
      }
    }

    // 3. NOAA Weather Satellites badges
    if (state.noaa.enabled) {
      for (const item of state.noaa.states) {
        worldPos.copy(item.localPos);
        gGroup.localToWorld(worldPos);
        if (isOccludedByEarthSphere(camPos, worldPos, globeCenter, occRadius)) continue;
        const proj = worldPos.clone().project(camera);
        if (proj.z < -1 || proj.z > 1) continue;
        const sx = (proj.x * 0.5 + 0.5) * vw;
        const sy = (-proj.y * 0.5 + 0.5) * vh;
        if (sx < -30 || sx > vw + 30 || sy < -30 || sy > vh + 30) continue;

        const col = item.meta.color || '#38bdf8';
        labelsCtx.save();
        labelsCtx.fillStyle = col;
        labelsCtx.strokeStyle = '#09111f';
        labelsCtx.lineWidth = 1.5;
        labelsCtx.beginPath();
        labelsCtx.arc(sx, sy, item.meta.isGeo ? 5.2 : 4.2, 0, Math.PI * 2);
        labelsCtx.fill();
        labelsCtx.stroke();
        if (showLabels) {
          const shortName = item.meta.name.replace(/\s*\([^)]*\)/, '');
          labelsCtx.font = '700 9.4px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
          const tw = labelsCtx.measureText(shortName).width;
          labelsCtx.fillStyle = 'rgba(9, 15, 29, 0.86)';
          labelsCtx.fillRect(sx + 7, sy - 7, tw + 6, 13);
          labelsCtx.fillStyle = col;
          labelsCtx.fillText(shortName, sx + 10, sy + 3);
        }
        labelsCtx.restore();
        state.noaa.hitTargets.push({ x: sx, y: sy, r: 13, item });
      }
    }
  }

  document.getElementById('btn-track-starlink')?.addEventListener('click', (ev) => {
    if (ev.shiftKey && state.starlink.enabled) refreshGroup('starlink', true);
    else setStarlinkEnabled(!state.starlink.enabled);
  });
  document.getElementById('btn-track-csshq')?.addEventListener('click', (ev) => {
    if (ev.shiftKey && state.csshq.enabled) refreshGroup('csshq', true);
    else setCsshqEnabled(!state.csshq.enabled);
  });
  document.getElementById('btn-track-noaa-wx')?.addEventListener('click', (ev) => {
    if (ev.shiftKey && state.noaa.enabled) refreshGroup('noaa', true);
    else setNoaaWxEnabled(!state.noaa.enabled);
  });

  if (typeof window !== 'undefined') {
    window.__EARTH_2D_OVERLAY_HOOKS = window.__EARTH_2D_OVERLAY_HOOKS || [];
    window.__EARTH_2D_OVERLAY_HOOKS.push(renderSatellites2DOverlay);

    window.__EARTH_HOVER_PICK_HOOKS = window.__EARTH_HOVER_PICK_HOOKS || [];
    window.__EARTH_HOVER_PICK_HOOKS.push((clientX, clientY) => {
      if (document.body?.dataset?.uiContext !== 'EARTH') return null;

      // 1. Chinese Space Plane priority pick
      if (state.csshq.enabled && state.csshq.hitTarget && state.csshq.pos) {
        const h = state.csshq.hitTarget;
        if (Math.hypot(clientX - h.x, clientY - h.y) <= h.r) {
          const gp = state.csshq.gp;
          const st = state.csshq.pos;
          return {
            service: 'SAT_CSSHQ',
            callSign: gp.OBJECT_NAME,
            lat: st.lat,
            lon: st.lon,
            renderTooltipHtml: () => `
              <div class="tt-header">
                <span class="tt-call" style="color:#fda4af;">🛸 CSSHQ / Shenlong Spaceplane</span>
                <span class="tt-freq" style="color:#4ade80;">NORAD ${escHtml(gp.NORAD_CAT_ID)}</span>
              </div>
              <div class="tt-meta">
                <div><b>${escHtml(state.csshq.liveStatus)}</b> &bull; Inc ${st.inclinationDeg.toFixed(2)}°</div>
                <div>Alt: <b>${st.altKm.toFixed(1)} km</b> &bull; Vel: <b>${st.velKmS.toFixed(2)} km/s</b></div>
              </div>`,
            onSelect: openCsshqCard
          };
        }
      }

      // 2. NOAA Weather Satellites
      if (state.noaa.enabled) {
        let bestN = null;
        let bestND = 999;
        for (const h of state.noaa.hitTargets) {
          const d = Math.hypot(clientX - h.x, clientY - h.y);
          if (d <= h.r && d < bestND) { bestND = d; bestN = h; }
        }
        if (bestN) {
          const { gp, meta, st } = bestN.item;
          return {
            service: 'SAT_NOAA_WX',
            callSign: meta.name,
            lat: st.lat,
            lon: st.lon,
            renderTooltipHtml: () => `
              <div class="tt-header">
                <span class="tt-call" style="color:${meta.color || '#38bdf8'};">🛰️ ${escHtml(meta.name)}</span>
                <span class="tt-freq">${escHtml(meta.orbitClass)}</span>
              </div>
              <div class="tt-meta">
                <div>NORAD ${escHtml(gp.NORAD_CAT_ID)} &bull; Alt <b>${Math.round(st.altKm).toLocaleString()} km</b> &bull; ${st.velKmS.toFixed(2)} km/s</div>
                <div>${escHtml(meta.instruments)}</div>
              </div>`,
            onSelect: () => openNoaaCard(bestN.item)
          };
        }
      }

      // 3. Starlink Constellation
      if (state.starlink.enabled) {
        let bestS = null;
        let bestSD = 999;
        for (const h of state.starlink.hitTargets) {
          const d = Math.hypot(clientX - h.x, clientY - h.y);
          if (d <= h.r && d < bestSD) { bestSD = d; bestS = h; }
        }
        if (bestS) {
          const { gp, st } = bestS.item;
          state.starlink.hoveredCatnr = gp.NORAD_CAT_ID;
          return {
            service: 'SAT_STARLINK',
            callSign: gp.OBJECT_NAME,
            lat: st.lat,
            lon: st.lon,
            renderTooltipHtml: () => `
              <div class="tt-header">
                <span class="tt-call" style="color:#7dd3fc;">🛰️ ${escHtml(gp.OBJECT_NAME)}</span>
                <span class="tt-freq">NORAD ${escHtml(gp.NORAD_CAT_ID)}</span>
              </div>
              <div class="tt-meta">
                <div>Alt <b>${st.altKm.toFixed(1)} km</b> &bull; Vel <b>${st.velKmS.toFixed(2)} km/s</b> &bull; Inc ${st.inclinationDeg.toFixed(1)}°</div>
                <div>Click to inspect &amp; highlight orbit ring</div>
              </div>`,
            onSelect: () => openStarlinkCard(bestS.item)
          };
        }
        state.starlink.hoveredCatnr = null;
      }

      return null;
    });

    setInterval(updateButtonUi, 1500);
  }

  const api = {
    rev: '14.03',
    getState: () => state,
    setStarlinkEnabled,
    setCsshqEnabled,
    setNoaaWxEnabled,
    refreshGroup,
    getLedgerSummary: () => ({
      starlink: {
        enabled: state.starlink.enabled,
        count: state.starlink.states.length || state.starlink.gps.length,
        fetchedMs: state.starlink.fetchedMs,
        source: state.starlink.source
      },
      csshq: {
        enabled: state.csshq.enabled,
        status: state.csshq.liveStatus,
        fetchedMs: state.csshq.fetchedMs,
        source: state.csshq.source
      },
      noaa: {
        enabled: state.noaa.enabled,
        count: state.noaa.states.length || state.noaa.gps.length,
        fetchedMs: state.noaa.fetchedMs,
        source: state.noaa.source
      }
    })
  };

  if (typeof window !== 'undefined') {
    window.__SATELLITE_TRACKING_ENGINE = api;
  }
  console.log('[SAT TRACK REV 14.03] Starlink, Chinese Space Plane (CSSHQ) & NOAA Weather Satellites engine ready.');
  return api;
}
