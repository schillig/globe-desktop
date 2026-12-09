/**
 * @file tiangong_telemetry_engine.js
 * @module TiangongTelemetryEngine
 * @description
 * Chinese Space Station Tiangong (`CSS / TIANHE`, NORAD 48274) 3D Orbit, RF & Telemetry Engine.
 *
 * Responsibilities:
 * 1. Fetches live NORAD GP orbital elements from CelesTrak (`CATNR=48274`) with 30-minute caching
 *    and J2-perturbed Keplerian orbital propagation (`MU`, `RE`, `J2`).
 * 2. Renders 3D station geometry, ground-track footprint, RF downlink metadata, and unified
 *    `#spacecraft-telemetry-dock` controls with camera target lock.
 */

import { buildSpacecraftPhotoCardHtml, drawRealSpacecraft2DThumb } from './spacecraft_media_registry.js';

const CELESTRAK_GP_URL = 'https://celestrak.org/NORAD/elements/gp.php?CATNR=48274&FORMAT=json';
const CACHE_KEY = 'globes_tiangong_gp_cache_v1';
const REFRESH_MS = 30 * 60 * 1000;

const MU = 398600.4418;
const RE = 6378.137;
const J2 = 1.08262668e-3;
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

const FALLBACK_GP = {
  OBJECT_NAME: 'CSS (TIANHE)',
  OBJECT_ID: '2021-035A',
  NORAD_CAT_ID: 48274,
  EPOCH: '2026-11-26T09:04:39.000000',
  MEAN_MOTION: 15.5955,
  ECCENTRICITY: 0.00045,
  INCLINATION: 41.473,
  RA_OF_ASC_NODE: 142.5,
  ARG_OF_PERICENTER: 88.2,
  MEAN_ANOMALY: 271.9,
  BSTAR: 0.00018,
  REV_AT_EPOCH: 32120,
};

function getSpacecraftTelemetryDock() {
  let dock = document.getElementById('spacecraft-telemetry-dock');
  if (!dock) {
    if (!document.getElementById('spacecraft-telemetry-dock-style')) {
      const st = document.createElement('style');
      st.id = 'spacecraft-telemetry-dock-style';
      st.textContent = `
        #spacecraft-telemetry-dock {
          position: fixed;
          right: 12px;
          bottom: 42px;
          z-index: 64;
          display: flex;
          flex-direction: column;
          gap: 6px;
          width: 344px;
          max-height: calc(100vh - 220px);
          overflow-y: auto;
          pointer-events: none;
        }
        #spacecraft-telemetry-dock > * {
          position: relative !important;
          right: auto !important;
          bottom: auto !important;
          top: auto !important;
          left: auto !important;
          width: 100% !important;
          pointer-events: auto;
        }
        body:not([data-ui-context="EARTH"]) #spacecraft-telemetry-dock {
          display: none !important;
        }
      `;
      document.head.appendChild(st);
    }
    dock = document.createElement('div');
    dock.id = 'spacecraft-telemetry-dock';
    document.body.appendChild(dock);
  }
  return dock;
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
    z: Math.sin(eps) * Math.sin(lam),
  };
}

function propagateGp(gp, timeMs) {
  const nRevDay = Number(gp.MEAN_MOTION);
  const e = Number(gp.ECCENTRICITY);
  const inc = Number(gp.INCLINATION) * DEG2RAD;
  const raan0 = Number(gp.RA_OF_ASC_NODE) * DEG2RAD;
  const argp0 = Number(gp.ARG_OF_PERICENTER) * DEG2RAD;
  const M0 = Number(gp.MEAN_ANOMALY) * DEG2RAD;

  const epochStr = String(gp.EPOCH || '');
  const epochMs = Date.parse(epochStr.endsWith('Z') ? epochStr : epochStr + 'Z');
  if (!Number.isFinite(nRevDay) || !Number.isFinite(epochMs)) return null;

  const n = (nRevDay * 2 * Math.PI) / 86400;
  const a = Math.cbrt(MU / (n * n));
  const p = a * (1 - e * e);
  const dt = (timeMs - epochMs) / 1000;

  const j2Factor = J2 * Math.pow(RE / p, 2);
  const raan = raan0 - 1.5 * n * j2Factor * Math.cos(inc) * dt;
  const argp = argp0 + 0.75 * n * j2Factor * (5 * Math.cos(inc) * Math.cos(inc) - 1) * dt;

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

  const cosR = Math.cos(raan), sinR = Math.sin(raan);
  const cosU = Math.cos(u), sinU = Math.sin(u);
  const cosI = Math.cos(inc), sinI = Math.sin(inc);

  const xEci = r * (cosR * cosU - sinR * sinU * cosI);
  const yEci = r * (sinR * cosU + cosR * sinU * cosI);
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
  const velKmS = Math.sqrt(MU * (2 / r - 1 / a));

  const sun = getSunEciUnit(jd);
  const proj = xEci * sun.x + yEci * sun.y + zEci * sun.z;
  const perpSq = Math.max(0, r * r - proj * proj);
  const inEclipse = proj < 0 && Math.sqrt(perpSq) < RE;

  const periodMin = 1440 / nRevDay;
  const apogeeKm = a * (1 + e) - RE;
  const perigeeKm = a * (1 - e) - RE;
  const revNow = Math.floor(Number(gp.REV_AT_EPOCH || 0) + (dt / 86400) * nRevDay);

  return {
    lat, lon, altKm, velKmS, inEclipse,
    periodMin, apogeeKm, perigeeKm,
    inclinationDeg: Number(gp.INCLINATION),
    bstar: Number(gp.BSTAR || 0),
    revNow, epochStr,
  };
}

function latLonAltToVec3(THREE, lat, lon, altKm, earthRadius) {
  const phi = (90 - lat) * DEG2RAD;
  const theta = (lon + 180) * DEG2RAD;
  const R = earthRadius * (1 + Math.max(0.062, altKm / RE));
  return new THREE.Vector3(
    -R * Math.sin(phi) * Math.cos(theta),
    R * Math.cos(phi),
    R * Math.sin(phi) * Math.sin(theta)
  );
}

function buildTiangong3DModel(THREE, earthRadius) {
  const s = Math.max(0.8, earthRadius * 0.022);
  const group = new THREE.Group();
  group.name = 'Tiangong_CSS_3D_Station';

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0, metalness: 0.55, roughness: 0.35,
    emissive: 0x1e293b, emissiveIntensity: 0.35,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b, metalness: 0.7, roughness: 0.25,
    emissive: 0xd97706, emissiveIntensity: 0.5,
  });

  const tianhe = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.22 * s, 1.35 * s, 12), hullMat);
  tianhe.rotation.z = Math.PI / 2;
  group.add(tianhe);

  const labs = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * s, 0.17 * s, 2.2 * s, 12), hullMat);
  labs.position.x = 0.42 * s;
  group.add(labs);

  const wingGeo = new THREE.BoxGeometry(0.45 * s, 2.9 * s, 0.04 * s);
  const wingL = new THREE.Mesh(wingGeo, solarMat);
  wingL.position.set(0.42 * s, 1.85 * s, 0);
  const wingR = new THREE.Mesh(wingGeo, solarMat);
  wingR.position.set(0.42 * s, -1.85 * s, 0);
  group.add(wingL, wingR);

  return group;
}

export function initTiangongTelemetryEngine(opts = {}) {
  if (window.__TIANGONG_TELEMETRY_ENGINE_INIT) return;
  window.__TIANGONG_TELEMETRY_ENGINE_INIT = true;

  const THREE = opts.THREE || window.THREE || null;
  const scene = opts.globeGroup || opts.scene || window.__GLOBES_SCENE || null;
  const camera = opts.camera || window.camera || null;
  const explicitEarthRadius = Number(opts.earthRadius) || 100.0;

  if (!document.getElementById('tiangong-telemetry-hud-style')) {
    const st = document.createElement('style');
    st.id = 'tiangong-telemetry-hud-style';
    st.textContent = `
      #tiangong-telemetry-hud {
        display: none;
        flex-direction: column;
        gap: 6px;
        padding: 9px 11px;
        border-radius: 10px;
        background: rgba(14, 12, 24, 0.93);
        backdrop-filter: blur(10px);
        border: 1px solid rgba(245, 158, 11, 0.65);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.78);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        color: #f8fafc;
      }
      .css-head {
        display: flex; align-items: center; justify-content: space-between; gap: 5px;
        border-bottom: 1px solid rgba(245, 158, 11, 0.30); padding-bottom: 5px;
      }
      .css-title { font-size: 9.8px; font-weight: 800; letter-spacing: 0.03em; color: #fcd34d; }
      .css-status {
        font-size: 8.6px; font-weight: 700; padding: 1px 5px; border-radius: 4px;
        background: rgba(30, 41, 59, 0.9); border: 1px solid rgba(148, 163, 184, 0.35); color: #fde047;
      }
      .css-status.live { color: #4ade80; border-color: rgba(74, 222, 128, 0.55); }
      .css-btn-row { display: flex; gap: 4px; align-items: center; }
      .css-mini-btn {
        padding: 2px 6px; border-radius: 5px; font-size: 9px; font-weight: 700;
        border: 1px solid rgba(245, 158, 11, 0.55); background: rgba(30, 41, 59, 0.88);
        color: #fde68a; cursor: pointer; font-family: inherit;
      }
      .css-mini-btn:hover { background: rgba(245, 158, 11, 0.28); color: #fff; }
      .css-mini-btn.active { background: rgba(16, 185, 129, 0.32); border-color: #34d399; color: #a7f3d0; }
      .css-close {
        padding: 1px 6px; border-radius: 5px; border: 1px solid rgba(248, 113, 113, 0.55);
        background: rgba(30, 41, 59, 0.85); color: #fecaca; font-size: 10px; font-weight: 700;
        cursor: pointer; font-family: inherit;
      }
      .css-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 7px; }
      .css-cell {
        background: rgba(15, 23, 42, 0.78); border: 1px solid rgba(148, 163, 184, 0.16);
        border-radius: 6px; padding: 4px 6px;
      }
      .css-lbl { font-size: 8.2px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.04em; }
      .css-val { font-size: 10px; font-weight: 700; color: #f8fafc; margin-top: 1px; }
      .css-foot { display: flex; justify-content: space-between; font-size: 8.6px; color: #94a3b8; }
    `;
    document.head.appendChild(st);
  }

  const card = document.createElement('div');
  card.id = 'tiangong-telemetry-hud';
  card.innerHTML = `
    <div class="css-head">
      <span class="css-title">🛰️ TIANGONG (CSS) · 48274</span>
      <span id="css-tel-status" class="css-status">SYNCING</span>
      <div class="css-btn-row">
        <button id="css-btn-center" class="css-mini-btn" title="Center Earth globe on Tiangong now">🎯 Center</button>
        <button id="css-btn-track" class="css-mini-btn" title="Continuously track Tiangong across Earth">🔒 Track</button>
        <button id="css-tel-close" class="css-close" title="Hide Tiangong HUD">&times;</button>
      </div>
    </div>
    ${buildSpacecraftPhotoCardHtml('TIANGONG')}
    <div class="css-grid">
      <div class="css-cell">
        <div class="css-lbl">Sub-Satellite Pos</div>
        <div id="css-tel-pos" class="css-val" style="color:#38bdf8;">--</div>
      </div>
      <div class="css-cell">
        <div class="css-lbl">Altitude</div>
        <div id="css-tel-alt" class="css-val" style="color:#4ade80;">--</div>
      </div>
      <div class="css-cell">
        <div class="css-lbl">Velocity</div>
        <div id="css-tel-vel" class="css-val" style="color:#fb923c;">--</div>
      </div>
      <div class="css-cell">
        <div class="css-lbl">Illumination</div>
        <div id="css-tel-sun" class="css-val" style="color:#fde047;">--</div>
      </div>
      <div class="css-cell" style="grid-column: span 2;">
        <div class="css-lbl">Orbit (Incl / Period / Apo–Peri / Rev)</div>
        <div id="css-tel-orb" class="css-val" style="color:#c084fc;">--</div>
      </div>
      <div class="css-cell" style="grid-column: span 2;">
        <div class="css-lbl">RF Downlink &amp; Telemetry Frequencies</div>
        <div class="css-val" style="font-size:9.1px;font-weight:600;color:#67e8f9;line-height:1.32;">
          S-Band TT&amp;C/Voice: 2216.0 &amp; 2280.0 MHz<br/>
          Shenzhou: 2208.0 MHz · Rescue: 243.0 MHz AM<br/>
          Ka-Band Tianlian Relay: 25.5–27.0 GHz
        </div>
      </div>
      <div class="css-cell" style="grid-column: span 2;">
        <div class="css-lbl">Crew &amp; Modules (Tianhe · Wentian · Mengtian)</div>
        <div class="css-val" style="font-size:9.1px;font-weight:600;color:#e2e8f0;line-height:1.3;">
          SZ-24: Tang Hongbo, Wu Yi, M. Zeeshan Ali (PK)<br/>
          SZ-23 1-Yr: Zhu Yangshu · Mass ~100 t
        </div>
      </div>
    </div>
    <div class="css-foot">
      <span id="css-tel-feed">CelesTrak GP · 2021-035A</span>
      <span id="css-tel-epoch">Epoch: --</span>
    </div>
  `;
  getSpacecraftTelemetryDock().appendChild(card);

  let activeGp = { ...FALLBACK_GP };
  let isVisible = false;
  let isTracking = false;
  let station3D = null;
  let orbitLine3D = null;
  let earthAnchor = null;
  let lastFetchMs = Date.now();

  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (cached && cached.MEAN_MOTION) activeGp = cached;
  } catch (_e) {}

  function setStatus(text, isLive = false) {
    const el = document.getElementById('css-tel-status');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('live', isLive);
  }

  function centerOnTiangong(zoomIn = false) {
    const st = window.__TIANGONG_LIVE_TELEMETRY;
    if (!st) return;
    if (typeof window.__globesCenterEarthOn === 'function') {
      window.__globesCenterEarthOn(st.lat, st.lon, zoomIn ? 85.0 : null);
    }
  }

  function ensure3DObjects() {
    if (!THREE || !scene || station3D) return;
    earthAnchor = { parent: scene, radius: explicitEarthRadius };
    if (!earthAnchor.parent) return;

    station3D = buildTiangong3DModel(THREE, earthAnchor.radius);
    station3D.visible = false;
    earthAnchor.parent.add(station3D);

    const trackGeo = new THREE.BufferGeometry();
    const trackMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b, transparent: true, opacity: 0.78,
    });
    orbitLine3D = new THREE.Line(trackGeo, trackMat);
    orbitLine3D.name = 'Tiangong_CSS_Orbit_Track';
    orbitLine3D.visible = false;
    earthAnchor.parent.add(orbitLine3D);
  }

  function rebuildOrbitTrack(nowMs) {
    if (!THREE || !orbitLine3D || !earthAnchor) return;
    const pts = [];
    const steps = 96;
    const periodMs = (1440 / Number(activeGp.MEAN_MOTION || 15.6)) * 60000;
    for (let i = 0; i <= steps; i++) {
      const st = propagateGp(activeGp, nowMs + (i / steps) * periodMs);
      if (st) pts.push(latLonAltToVec3(THREE, st.lat, st.lon, st.altKm, earthAnchor.radius));
    }
    if (pts.length > 2) orbitLine3D.geometry.setFromPoints(pts);
  }

  async function fetchLiveCelesTrakGp() {
    setStatus('SYNCING', false);
    try {
      const resp = await fetch(CELESTRAK_GP_URL, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const arr = await resp.json();
      if (Array.isArray(arr) && arr[0] && arr[0].MEAN_MOTION) {
        activeGp = arr[0];
        lastFetchMs = Date.now();
        window.__TIANGONG_LAST_UPDATE_MS = lastFetchMs;
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(activeGp)); } catch (_e) {}
        setStatus('LIVE', true);
        rebuildOrbitTrack(Date.now());
        return;
      }
      throw new Error('Empty GP payload');
    } catch (err) {
      console.warn('[TIANGONG] CelesTrak fetch failed, using cached/fallback GP:', err);
      setStatus('CACHED', false);
      rebuildOrbitTrack(Date.now());
    }
  }

  function updateTick() {
    const nowMs = Date.now();
    const st = propagateGp(activeGp, nowMs);
    if (!st) return;

    window.__TIANGONG_LIVE_TELEMETRY = st;
    window.__TIANGONG_ACTIVE = isVisible;
    window.__TIANGONG_LAST_UPDATE_MS = nowMs;

    ensure3DObjects();
    if (station3D && orbitLine3D && earthAnchor) {
      station3D.visible = isVisible;
      orbitLine3D.visible = isVisible;
      if (isVisible) {
        const pos = latLonAltToVec3(THREE, st.lat, st.lon, st.altKm, earthAnchor.radius);
        station3D.position.copy(pos);
        station3D.lookAt(0, 0, 0);
      }
    }

    if (!isVisible) return;
    if (isTracking) centerOnTiangong(false);

    const posEl = document.getElementById('css-tel-pos');
    const altEl = document.getElementById('css-tel-alt');
    const velEl = document.getElementById('css-tel-vel');
    const sunEl = document.getElementById('css-tel-sun');
    const orbEl = document.getElementById('css-tel-orb');
    const epEl = document.getElementById('css-tel-epoch');

    const ns = st.lat >= 0 ? 'N' : 'S';
    const ew = st.lon >= 0 ? 'E' : 'W';
    if (posEl) posEl.textContent = `${Math.abs(st.lat).toFixed(2)}°${ns} ${Math.abs(st.lon).toFixed(2)}°${ew}`;
    if (altEl) altEl.innerHTML = `${st.altKm.toFixed(1)} km <span style="color:#94a3b8;font-weight:500;">(${(st.altKm * 0.621371).toFixed(1)} mi)</span>`;
    if (velEl) velEl.innerHTML = `${st.velKmS.toFixed(2)} km/s <span style="color:#94a3b8;font-weight:500;">(${Math.round(st.velKmS * 2236.936)} mph)</span>`;
    if (sunEl) {
      sunEl.textContent = st.inEclipse ? '🌑 ECLIPSE' : '☀️ SUNLIT';
      sunEl.style.color = st.inEclipse ? '#94a3b8' : '#fde047';
    }
    if (orbEl) {
      orbEl.textContent = `${st.inclinationDeg.toFixed(2)}° · ${st.periodMin.toFixed(1)}m · ${st.apogeeKm.toFixed(0)}/${st.perigeeKm.toFixed(0)}km · #${st.revNow}`;
    }
    if (epEl) {
      epEl.textContent = `GP ${String(st.epochStr).slice(0, 16).replace('T', ' ')}Z`;
    }
  }

  function setVisible(show) {
    isVisible = Boolean(show);
    window.__TIANGONG_ACTIVE = isVisible;
    card.style.display = isVisible ? 'flex' : 'none';
    const b = document.getElementById('btn-tiangong-telemetry-toggle');
    if (b) {
      b.classList.toggle('active', isVisible);
      b.classList.toggle('tiangong-active', isVisible);
    }
    if (isVisible) {
      ensure3DObjects();
      rebuildOrbitTrack(Date.now());
      updateTick();
    } else {
      isTracking = false;
      document.getElementById('css-btn-track')?.classList.remove('active');
      if (station3D && orbitLine3D) {
        station3D.visible = false;
        orbitLine3D.visible = false;
      }
    }
  }

  window.addEventListener('globes:spacecraft-track-changed', (ev) => {
    isTracking = (ev.detail === 'TIANGONG');
    document.getElementById('css-btn-track')?.classList.toggle('active', isTracking);
  });

  document.getElementById('css-btn-center')?.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (typeof window.__setSpacecraftTracking === 'function' && window.__getSpacecraftTracking() === 'ISS') {
      window.__setSpacecraftTracking(null);
    }
    centerOnTiangong(true);
  });

  document.getElementById('css-btn-track')?.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    isTracking = !isTracking;
    if (typeof window.__setSpacecraftTracking === 'function') {
      window.__setSpacecraftTracking(isTracking ? 'TIANGONG' : null);
    }
    e.currentTarget.classList.toggle('active', isTracking);
    if (isTracking) centerOnTiangong(true);
  });

  document.getElementById('css-tel-close')?.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    setVisible(false);
  });

  function openTiangongSelectedCard() {
    const st = window.__TIANGONG_LIVE_TELEMETRY || propagateGp(activeGp, Date.now());
    if (!st) return;
    const card = document.getElementById('selected-card');
    const cardName = document.getElementById('card-name');
    const cardDetails = document.getElementById('card-details');
    if (!card || !cardName || !cardDetails) return;
    const mph = Math.round(st.velKmS * 2236.936).toLocaleString();
    const mi = (st.altKm * 0.621371).toFixed(1);
    const ns = st.lat >= 0 ? 'N' : 'S';
    const ew = st.lon >= 0 ? 'E' : 'W';
    const footprintKm = Math.round(6371 * Math.acos(6371 / (6371 + Math.max(120, st.altKm))));
    cardName.innerHTML = `<span style="color:#fde047;">🛰️ TIANGONG SPACE STATION (CSS • CATNR 48274)</span>`;
    cardDetails.innerHTML = `
      ${buildSpacecraftPhotoCardHtml('TIANGONG')}
      <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:5px; margin-bottom:6px;">
        <div style="background:rgba(15,23,42,0.8); padding:4px 6px; border-radius:5px; border:1px solid rgba(245,158,11,0.3);">
          <span style="font-size:8.6px; color:#94a3b8; display:block;">SUB-SATELLITE</span>
          <b style="color:#fde68a;">${Math.abs(st.lat).toFixed(2)}°${ns} ${Math.abs(st.lon).toFixed(2)}°${ew}</b>
        </div>
        <div style="background:rgba(15,23,42,0.8); padding:4px 6px; border-radius:5px; border:1px solid rgba(245,158,11,0.3);">
          <span style="font-size:8.6px; color:#94a3b8; display:block;">ALTITUDE</span>
          <b style="color:#38bdf8;">${st.altKm.toFixed(1)} km (${mi} mi)</b>
        </div>
        <div style="background:rgba(15,23,42,0.8); padding:4px 6px; border-radius:5px; border:1px solid rgba(245,158,11,0.3);">
          <span style="font-size:8.6px; color:#94a3b8; display:block;">VELOCITY</span>
          <b style="color:#34d399;">${st.velKmS.toFixed(2)} km/s (${mph} mph)</b>
        </div>
      </div>
      <div style="font-size:10px; color:#cbd5e1; font-family:monospace;">
        Orbit: Inc ${st.inclinationDeg.toFixed(2)}° &bull; Period ${st.periodMin.toFixed(1)} min &bull; Rev #${st.revNow} &bull; ${st.inEclipse ? '🌑 Eclipse' : '☀️ Sunlit'}<br/>
        RF Comms: S-Band 2216 / 2280 MHz &bull; Footprint Radius: ~${footprintKm.toLocaleString()} km
      </div>
      <div style="display:flex; gap:6px; margin-top:6px;">
        <button type="button" id="css-card-center-btn" class="clean-pill-btn" style="border-color:#f59e0b; color:#fde68a;">🎯 Center Earth Camera</button>
        <button type="button" id="css-card-follow-btn" class="clean-pill-btn" style="border-color:#38bdf8; color:#bae6fd;">${isTracking ? '⏹ Stop Follow' : '🔁 Auto-Follow CSS'}</button>
      </div>
    `;
    card.style.display = 'block';
    document.getElementById('css-card-center-btn')?.addEventListener('click', () => centerOnTiangong(true));
    document.getElementById('css-card-follow-btn')?.addEventListener('click', () => {
      document.getElementById('css-btn-track')?.click();
      openTiangongSelectedCard();
    });
    window.__layoutGlobesOverlays?.();
  }

  function ensureToggleButton() {
    let b = document.getElementById('btn-tiangong-telemetry-toggle');
    if (!b) {
      const issBtn = document.getElementById('btn-iss-track');
      const host = issBtn ? issBtn.parentElement : document.querySelector('.location-bar-wrap');
      if (!host) return;
      b = document.createElement('button');
      b.id = 'btn-tiangong-telemetry-toggle';
      b.className = 'btn-toggle';
      b.style.cssText = 'border-color:#f59e0b; color:#fde68a;';
      b.textContent = '🛰️ Tiangong';
      b.title = 'Toggle Tiangong Space Station (CSS / NORAD 48274) 3D Orbit, RF & Live Telemetry HUD';
      if (issBtn) issBtn.insertAdjacentElement('afterend', b);
      else host.appendChild(b);
    }
    if (b.dataset.tiangongBound !== '1') {
      b.dataset.tiangongBound = '1';
      b.addEventListener('click', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        setVisible(!isVisible);
        if (isVisible) openTiangongSelectedCard();
      });
    }
    b.classList.toggle('active', isVisible);
    b.classList.toggle('tiangong-active', isVisible);
  }

  ensureToggleButton();
  setInterval(ensureToggleButton, 2000);

  fetchLiveCelesTrakGp();
  setInterval(fetchLiveCelesTrakGp, REFRESH_MS);
  setInterval(updateTick, 1000);

  // === [START: TIANGONG_2D_LABEL_REV1400] ===
  const labelEl = document.createElement('div');
  labelEl.id = 'tiangong-2d-label';
  labelEl.style.cssText = [
    'position:fixed',
    'left:0',
    'top:0',
    'z-index:18',
    'display:none',
    'pointer-events:auto',
    'cursor:pointer',
    'padding:2px 7px',
    'border-radius:5px',
    'background:rgba(10, 14, 26, 0.90)',
    'border:1px solid #f59e0b',
    'color:#fde68a',
    'font:700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    'white-space:nowrap',
    'box-shadow:0 4px 14px rgba(0,0,0,0.65)',
    'transform:translate(14px, -50%)'
  ].join(';');
  labelEl.title = 'Click to inspect Tiangong (CSS) Telemetry & RF Comms';
  labelEl.addEventListener('click', (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    openTiangongSelectedCard();
  });
  document.body.appendChild(labelEl);

  const _tmpWorld = THREE ? new THREE.Vector3() : null;
  const _tmpProj = THREE ? new THREE.Vector3() : null;
  const _tmpCamToSat = THREE ? new THREE.Vector3() : null;
  const _tmpCamToEarth = THREE ? new THREE.Vector3() : null;
  let _lastScreenHit = null;

  // Register 2D horizon footprint ring & interactive hit point
  window.__EARTH_2D_OVERLAY_HOOKS = window.__EARTH_2D_OVERLAY_HOOKS || [];
  window.__EARTH_2D_OVERLAY_HOOKS.push(({ labelsCtx, globeGroup, camera: cam, R_BASE_GLOBE, latLonToVector3, THREE: T3 }) => {
    _lastScreenHit = null;
    if (!isVisible || !labelsCtx || !globeGroup || !cam || !T3) return;
    if (document.body?.dataset?.uiContext !== 'EARTH') return;
    const st = window.__TIANGONG_LIVE_TELEMETRY;
    if (!st) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const camNorm = cam.position.clone().normalize();
    const angRad = Math.acos(6371 / (6371 + Math.max(120, st.altKm)));
    const lat0 = (st.lat * Math.PI) / 180;
    const lon0 = (st.lon * Math.PI) / 180;
    const vec = new T3.Vector3();

    // Dashed surface radio horizon footprint ring
    labelsCtx.save();
    labelsCtx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
    labelsCtx.lineWidth = 1.4;
    labelsCtx.setLineDash([5, 4]);
    labelsCtx.beginPath();
    let penDown = false;
    for (let i = 0; i <= 64; i++) {
      const brg = (i / 64) * Math.PI * 2;
      const sinLat = Math.sin(lat0) * Math.cos(angRad) + Math.cos(lat0) * Math.sin(angRad) * Math.cos(brg);
      const pLat = Math.asin(Math.max(-1, Math.min(1, sinLat)));
      const pLon = lon0 + Math.atan2(
        Math.sin(brg) * Math.sin(angRad) * Math.cos(lat0),
        Math.cos(angRad) - Math.sin(lat0) * sinLat
      );
      latLonToVector3((pLat * 180) / Math.PI, (pLon * 180) / Math.PI, R_BASE_GLOBE + 0.12, vec);
      globeGroup.localToWorld(vec);
      if (vec.clone().normalize().dot(camNorm) < 0.02) {
        penDown = false;
        continue;
      }
      const p = vec.clone().project(cam);
      if (p.z < -1 || p.z > 1) {
        penDown = false;
        continue;
      }
      const sx = (p.x * 0.5 + 0.5) * vw;
      const sy = (-p.y * 0.5 + 0.5) * vh;
      if (!penDown) {
        labelsCtx.moveTo(sx, sy);
        penDown = true;
      } else {
        labelsCtx.lineTo(sx, sy);
      }
    }
    labelsCtx.stroke();
    labelsCtx.restore();

    if (station3D) {
      const wPos = new T3.Vector3();
      station3D.getWorldPosition(wPos);
      const occluded = (typeof window.__isWorldPointOccludedBySolidBody === 'function')
        ? window.__isWorldPointOccludedBySolidBody(wPos, cam)
        : false;
      if (!occluded) {
        const pr = wPos.clone().project(cam);
        if (pr.z >= -1 && pr.z <= 1) {
          const sx = (pr.x * 0.5 + 0.5) * vw;
          const sy = (-pr.y * 0.5 + 0.5) * vh;
          if (sx >= 10 && sx <= vw - 10 && sy >= 10 && sy <= vh - 10) {
            _lastScreenHit = { x: sx, y: sy, r: 20 };
            drawRealSpacecraft2DThumb(labelsCtx, 'TIANGONG', sx, sy, 17, '#f59e0b', false);
          }
        }
      }
    }
  });

  window.__EARTH_HOVER_PICK_HOOKS = window.__EARTH_HOVER_PICK_HOOKS || [];
  window.__EARTH_HOVER_PICK_HOOKS.push((clientX, clientY) => {
    if (!isVisible || !_lastScreenHit) return null;
    if (Math.hypot(clientX - _lastScreenHit.x, clientY - _lastScreenHit.y) > _lastScreenHit.r) return null;
    const st = window.__TIANGONG_LIVE_TELEMETRY;
    if (!st) return null;
    const mph = Math.round(st.velKmS * 2236.936).toLocaleString();
    const mi = Math.round(st.altKm * 0.621371);
    return {
      service: 'TIANGONG_CSS',
      callSign: 'TIANGONG (CSS)',
      lat: st.lat,
      lon: st.lon,
      renderTooltipHtml: () => `
        <div class="tt-header">
          <span class="tt-call" style="color:#fde047;">🛰️ TIANGONG (CSS)</span>
          <span class="tt-freq" style="color:#f59e0b;">CATNR 48274</span>
        </div>
        <div class="tt-meta">
          <div>Alt: ${st.altKm.toFixed(1)} km (${mi} mi) &bull; Speed: ${mph} mph</div>
          <div>Pos: ${st.lat.toFixed(2)}°, ${st.lon.toFixed(2)}° &bull; ${st.inEclipse ? 'Eclipse' : 'Sunlit'}</div>
          <div style="color:#7dd3fc;">Click for full Tiangong telemetry &amp; camera lock</div>
        </div>`,
      onSelect: () => openTiangongSelectedCard()
    };
  });

  function renderTiangong2DLabelLoop() {
    requestAnimationFrame(renderTiangong2DLabelLoop);
    if (!isVisible || !station3D || !camera || !THREE) {
      labelEl.style.display = 'none';
      return;
    }
    if (document.body.dataset.uiContext !== 'EARTH') {
      labelEl.style.display = 'none';
      return;
    }
    const labelsBtn = document.getElementById('btn-hud-labels-toggle');
    if (labelsBtn && labelsBtn.classList.contains('btn-labels-off')) {
      labelEl.style.display = 'none';
      return;
    }

    station3D.getWorldPosition(_tmpWorld);
    if (typeof window.__isWorldPointOccludedBySolidBody === 'function' && window.__isWorldPointOccludedBySolidBody(_tmpWorld, camera)) { labelEl.style.display = 'none'; return; }

    _tmpCamToSat.subVectors(_tmpWorld, camera.position);
    const distSat = _tmpCamToSat.length();
    _tmpCamToEarth.set(0, 0, 0).sub(camera.position);
    const distEarth = _tmpCamToEarth.length();
    if (distSat > distEarth) {
      const proj = _tmpCamToEarth.dot(_tmpCamToSat) / Math.max(1e-5, distSat);
      if (proj > 0) {
        const perpSq = Math.max(0, distEarth * distEarth - proj * proj);
        const rOcc = explicitEarthRadius * 0.985;
        if (perpSq < rOcc * rOcc) {
          labelEl.style.display = 'none';
          return;
        }
      }
    }

    _tmpProj.copy(_tmpWorld).project(camera);
    if (_tmpProj.z < -1 || _tmpProj.z > 1) {
      labelEl.style.display = 'none';
      return;
    }
    const sx = (_tmpProj.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-_tmpProj.y * 0.5 + 0.5) * window.innerHeight;
    if (sx < 10 || sx > window.innerWidth - 10 || sy < 10 || sy > window.innerHeight - 10) {
      labelEl.style.display = 'none';
      return;
    }

    const st = window.__TIANGONG_LIVE_TELEMETRY;
    if (st) {
      const mph = Math.round(st.velKmS * 2236.936).toLocaleString();
      const mi = Math.round(st.altKm * 0.621371);
      labelEl.textContent = `🛰️ TIANGONG (CSS) • ${mph} mph • ${mi} mi • S-Band 2216 / 2280 MHz`;
    }
    labelEl.style.left = `${sx.toFixed(1)}px`;
    labelEl.style.top = `${sy.toFixed(1)}px`;
    labelEl.style.display = 'block';
  }
  requestAnimationFrame(renderTiangong2DLabelLoop);
  // === [END: TIANGONG_2D_LABEL_REV1400] ===

  window.__TIANGONG_TELEMETRY = {
    setVisible,
    openCard: openTiangongSelectedCard,
    centerOnTiangong,
    getTelemetry: () => window.__TIANGONG_LIVE_TELEMETRY
  };
}

