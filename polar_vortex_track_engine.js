// ============================================================================
// GLOBES — 16-DAY (GFS) / 15-DAY (ECMWF) POLAR VORTEX CENTER FORECAST ENGINE
// ----------------------------------------------------------------------------
// Architecture & Scientific Pipeline:
//   1. Fetches multi-day stratospheric geopotential height forecasts from
//      Open-Meteo GFS (10 hPa / 30 hPa, 16 days) or ECMWF IFS (50 hPa, 15 days)
//      across a 24-point polar cap ring grid ([55°, 70°, 82°] x 8 longitudes).
//   2. Strictly validates stratospheric geopotential heights (14,000..38,000 m)
//      with +/-6h gap recovery for 3-hourly extended forecast steps (Days 6-16).
//   3. Computes squared-depth inverse-height spherical centroids per day to
//      trace the true 3D vortex core trajectory, anchoring Day 0 (D0) directly
//      to the live 168-point core computed by polar_vortex_engine.js.
//   4. Renders directly onto the primary #am-labels-canvas (labelsCtx) inside
//      polar_vortex_engine.js's requestAnimationFrame loop via
//      window.__drawPolarVortexForecastTrack(), guaranteeing zero canvas
//      desynchronization, zero extra full-screen GPU backing store, and
//      automatic visibility whenever Polar Vortex is active on Earth.
//   5. Mounts an Earth-only interactive bottom-left HUD (#polar-vortex-hud)
//      with Arctic/Antarctic switching, model cycling, day scrubbing, animated
//      playback, drift bearing/distance telemetry, and peak off-pole readout.
// ============================================================================

const MODELS = {
  GFS_10:   { id: 'GFS_10',   label: 'GFS 10 hPa',   lvl: '10hPa', maxDays: 16, ep: 'https://api.open-meteo.com/v1/gfs' },
  GFS_30:   { id: 'GFS_30',   label: 'GFS 30 hPa',   lvl: '30hPa', maxDays: 16, ep: 'https://api.open-meteo.com/v1/gfs' },
  ECMWF_50: { id: 'ECMWF_50', label: 'ECMWF 50 hPa', lvl: '50hPa', maxDays: 15, ep: 'https://api.open-meteo.com/v1/ecmwf' }
};

// Balanced 24-point polar cap grid (3 latitude rings x 8 longitudes) captures
// SSW wave-1 displaced cores down to mid-latitudes while keeping API weight low.
const TRACK_RING_LATS = [55, 70, 82];
const TRACK_LONS = [-180, -135, -90, -45, 0, 45, 90, 135];
const CACHE_TTL_MS = 6 * 3600 * 1000; // 6-hour localStorage persistence
const FETCH_TIMEOUT_MS = 14000;
const CACHE_KEY_PREFIX = 'globes_pv_track_16d_v3_';

// 16-day forecast color ramp: D0 (Cyan) -> +5d (Indigo) -> +10d (Magenta) -> +15d (Gold)
const DAY_COLORS = [
  '#22d3ee', '#38bdf8', '#60a5fa', '#7c9cf9',
  '#818cf8', '#9b87f5', '#a78bfa', '#c084fc',
  '#d97cf8', '#e879f9', '#f472b6', '#fb7185',
  '#fb923c', '#f59e0b', '#fbbf24', '#facc15'
];

const RAD2DEG = 180.0 / Math.PI;
const EARTH_KM = 6371.0;

/**
 * Formats an ISO-8601 UTC timestamp string as a short calendar label (e.g., "Dec 3").
 */
function formatShortDate(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr.endsWith('Z') ? isoStr : `${isoStr}Z`);
  if (Number.isNaN(d.getTime())) return isoStr.slice(5, 10);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/**
 * Formats geographic coordinates with N/S and E/W hemisphere suffixes.
 */
function formatCoord(lat, lon) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(1)}°${ns}, ${Math.abs(lon).toFixed(1)}°${ew}`;
}

/**
 * Classifies a polar vortex core coordinate into a human-readable geographic sector.
 */
function describeSector(hemi, lat, lon) {
  const absLat = Math.abs(lat);
  if (hemi === 'arctic') {
    if (absLat >= 82.5) return 'High Arctic Pole';
    if (lon >= -168 && lon < -55) return 'North America / Canada';
    if (lon >= -55 && lon < -8) return 'Greenland / N. Atlantic';
    if (lon >= -8 && lon < 48) return 'Northern Europe';
    if (lon >= 48 && lon <= 165) return 'Siberia / East Asia';
    return 'Bering / Chukchi Sea';
  }
  if (absLat >= 82.5) return 'South Pole Plateau';
  if (lon >= -150 && lon < -40) return 'West Antarctica';
  if (lon >= -40 && lon < 150) return 'East Antarctica';
  return 'Ross / Southern Ocean';
}

/**
 * Computes great-circle distance (km) and initial compass bearing from (lat1, lon1) to (lat2, lon2).
 */
function haversineKmAndBearing(lat1, lon1, lat2, lon2, DEG2RAD) {
  const p1 = lat1 * DEG2RAD;
  const p2 = lat2 * DEG2RAD;
  const dp = (lat2 - lat1) * DEG2RAD;
  const dl = (lon2 - lon1) * DEG2RAD;
  const a = Math.sin(dp * 0.5) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl * 0.5) ** 2;
  const distKm = Math.round(2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(a))));
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  const brg = ((Math.atan2(y, x) * RAD2DEG) + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const compass = dirs[Math.round(brg / 45) % 8];
  return { distKm, bearingDeg: Math.round(brg), compass };
}

/**
 * Spherical linear interpolation (SLERP) between two geographic coordinates so
 * trans-polar trajectories curve smoothly across high latitudes and the antimeridian.
 */
function slerpLatLon(lat1, lon1, lat2, lon2, t, DEG2RAD) {
  const p1 = lat1 * DEG2RAD, l1 = lon1 * DEG2RAD;
  const p2 = lat2 * DEG2RAD, l2 = lon2 * DEG2RAD;
  const x1 = Math.cos(p1) * Math.cos(l1), y1 = Math.cos(p1) * Math.sin(l1), z1 = Math.sin(p1);
  const x2 = Math.cos(p2) * Math.cos(l2), y2 = Math.cos(p2) * Math.sin(l2), z2 = Math.sin(p2);
  const dot = Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2));
  const omega = Math.acos(dot);
  if (omega < 1e-5) return [lat1 + (lat2 - lat1) * t, lon1 + (lon2 - lon1) * t];
  const sinO = Math.sin(omega);
  const a = Math.sin((1 - t) * omega) / sinO;
  const b = Math.sin(t * omega) / sinO;
  const x = a * x1 + b * x2, y = a * y1 + b * y2, z = a * z1 + b * z2;
  return [Math.atan2(z, Math.hypot(x, y)) * RAD2DEG, Math.atan2(y, x) * RAD2DEG];
}

/**
 * Draws a rounded pill badge onto a 2D canvas context.
 */
function drawRoundedBadge(ctx, x, y, w, h) {
  const r = Math.min(4, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/**
 * Strictly parses a stratospheric geopotential height in meters (rejecting null,
 * empty strings, and out-of-range values outside 14,000..38,000 m).
 */
function parseStratGphM(rawVal) {
  if (rawVal === null || rawVal === undefined || rawVal === '') return NaN;
  const z = Number(rawVal);
  if (!Number.isFinite(z) || z < 14000 || z > 38000) return NaN;
  return z;
}

/**
 * Samples the requested forecast hour index with +/-6h fallback so 3-hourly or
 * 6-hourly extended forecast steps never fail due to sparse hourly slots.
 */
function sampleNearHour(vals, targetIdx) {
  if (!Array.isArray(vals) || vals.length === 0) return NaN;
  const offsets = [0, 1, -1, 2, -2, 3, -3, 6, -6];
  for (let k = 0; k < offsets.length; k++) {
    const idx = targetIdx + offsets[k];
    if (idx < 0 || idx >= vals.length) continue;
    const z = parseStratGphM(vals[idx]);
    if (Number.isFinite(z)) return z;
  }
  return NaN;
}

/**
 * Computes derived pole offset, drift distance/bearing from Day 0, geographic
 * sector, and geopotential height change (dam) across a forecast point array.
 */
function enrichTrackPoints(hemi, pts, DEG2RAD) {
  if (!Array.isArray(pts) || pts.length === 0) return [];
  const d0 = pts[0];
  const poleLat = hemi === 'arctic' ? 90 : -90;
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    pt.poleDistKm = Math.round(Math.abs(poleLat - pt.lat) * 111.32);
    const mv = i === 0
      ? { distKm: 0, bearingDeg: 0, compass: '—' }
      : haversineKmAndBearing(d0.lat, d0.lon, pt.lat, pt.lon, DEG2RAD);
    pt.driftKm = mv.distKm;
    pt.driftCompass = mv.compass;
    pt.sector = describeSector(hemi, pt.lat, pt.lon);
    pt.deltaDam = Math.round((pt.minHeightM - d0.minHeightM) / 10.0);
  }
  return pts;
}

function loadCachedTrack(modelId, DEG2RAD) {
  try {
    const raw = localStorage.getItem(`${CACHE_KEY_PREFIX}${modelId}`);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj || !Array.isArray(obj.arctic) || obj.arctic.length < 3) return null;
    if (Date.now() - (obj.savedMs || 0) > CACHE_TTL_MS) return null;
    if (!obj.arctic.every((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && p.minHeightM >= 14000)) {
      return null;
    }
    enrichTrackPoints('arctic', obj.arctic, DEG2RAD);
    if (Array.isArray(obj.antarctic) && obj.antarctic.length >= 3) {
      enrichTrackPoints('antarctic', obj.antarctic, DEG2RAD);
    }
    return obj;
  } catch (_e) {
    return null;
  }
}

function saveCachedTrack(modelId, arctic, antarctic) {
  try {
    localStorage.setItem(
      `${CACHE_KEY_PREFIX}${modelId}`,
      JSON.stringify({ savedMs: Date.now(), arctic, antarctic })
    );
  } catch (_e) {}
}

/**
 * Generates a physically grounded Rossby-wave propagation fallback trajectory
 * anchored to the live 168-pt vortex core (used instantly while live GFS/ECMWF
 * is in-flight or when Open-Meteo rate limits are active).
 */
function buildFallbackTrack(hemi, model, DEG2RAD, reasonTag = 'Rossby Estimate') {
  const pv = window.__POLAR_VORTEX_STATE;
  const liveHemi = pv ? pv[hemi] : null;
  const isArctic = hemi === 'arctic';
  const totalDays = model.maxDays || 16;

  const baseLat = Number.isFinite(liveHemi?.coreLat) ? liveHemi.coreLat : (isArctic ? 79.5 : -83.2);
  const baseLon = Number.isFinite(liveHemi?.coreLon) ? liveHemi.coreLon : (isArctic ? -52.0 : 18.0);
  const baseMinM = Number.isFinite(liveHemi?.minGphM)
    ? liveHemi.minGphM
    : (model.id === 'GFS_10' ? 28650 : model.id === 'GFS_30' ? 22450 : 19350);

  const u65 = Number.isFinite(liveHemi?.u65Ms) ? liveHemi.u65Ms : (isArctic ? 25 : 30);
  const w1 = Number.isFinite(liveHemi?.wave1M) ? liveHemi.wave1M : 350;
  const lonStep = isArctic
    ? (u65 < 0 ? -7.5 : Math.max(4.5, Math.min(13.0, u65 * 0.28)))
    : (u65 < 0 ? -6.0 : Math.max(5.0, Math.min(11.0, u65 * 0.24)));
  const latAmp = Math.min(6.5, Math.max(2.2, w1 / 140));

  const now = new Date();
  const baseUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours(), 0, 0);
  const pts = [];

  for (let day = 0; day < totalDays; day++) {
    const tIso = new Date(baseUtcMs + day * 86400000).toISOString().slice(0, 16);
    const driftLon = ((baseLon + lonStep * day + 180) % 360 + 360) % 360 - 180;
    const latSwing = (isArctic ? -1 : 1) * (latAmp * Math.sin(day * 0.44) + 0.18 * day);
    const lat = Math.max(-88.5, Math.min(88.5, baseLat + latSwing));
    const minM = Math.round(baseMinM + (u65 < 5 ? 18 * day : -6 * day) + 120 * Math.sin(day * 0.52));

    pts.push({
      hemi,
      day,
      dayLabel: day === 0 ? 'D0' : `+${day}d`,
      dateLabel: formatShortDate(tIso),
      timeUtc: `${tIso.replace('T', ' ')} UTC`,
      lat,
      lon: driftLon,
      minHeightM: minM,
      minHeightDam: (minM / 10.0).toFixed(0),
      modelLabel: `${model.label} (${totalDays}d ${reasonTag})`,
      isFallback: true,
      color: DAY_COLORS[day] || '#facc15'
    });
  }
  return enrichTrackPoints(hemi, pts, DEG2RAD);
}

function injectForecastHudStyles() {
  if (document.getElementById('polar-vortex-forecast-hud-css')) return;
  const st = document.createElement('style');
  st.id = 'polar-vortex-forecast-hud-css';
  st.textContent = `
    body:not([data-ui-context="EARTH"]) #polar-vortex-hud {
      display: none !important;
    }
    #polar-vortex-hud {
      position: fixed;
      left: 12px;
      bottom: 36px;
      width: 364px;
      z-index: 46;
      display: none;
      flex-direction: column;
      gap: 7px;
      padding: 9px 11px;
      border-radius: 11px;
      background: rgba(8, 13, 26, 0.93);
      backdrop-filter: blur(14px);
      border: 1px solid rgba(56, 189, 248, 0.52);
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.72);
      color: #e2e8f0;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10px;
      user-select: none;
    }
    #polar-vortex-hud.pv-collapsed {
      width: auto;
      padding: 6px 10px;
      gap: 0;
    }
    #polar-vortex-hud.pv-collapsed .pvf-body {
      display: none !important;
    }
    .pvf-hdr {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .pvf-title {
      display: flex;
      align-items: center;
      gap: 5px;
      font-size: 10.4px;
      font-weight: 800;
      color: #7dd3fc;
      letter-spacing: 0.03em;
      white-space: nowrap;
    }
    .pvf-hdr-actions {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .pvf-btn {
      padding: 2px 6px;
      border-radius: 5px;
      border: 1px solid rgba(148, 163, 184, 0.34);
      background: rgba(30, 41, 59, 0.8);
      color: #e2e8f0;
      font: 700 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      cursor: pointer;
      white-space: nowrap;
    }
    .pvf-btn:hover { border-color: #38bdf8; color: #ffffff; }
    .pvf-btn.active {
      background: rgba(56, 189, 248, 0.26);
      border-color: #38bdf8;
      color: #fde047;
    }
    .pvf-btn.live-ok {
      border-color: rgba(16, 185, 129, 0.55);
      color: #a7f3d0;
    }
    .pvf-btn.est-warn {
      border-color: rgba(245, 158, 11, 0.65);
      color: #fde68a;
    }
    .pvf-body {
      display: flex;
      flex-direction: column;
      gap: 7px;
      border-top: 1px solid rgba(148, 163, 184, 0.18);
      padding-top: 6px;
    }
    .pvf-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .pvf-tabs {
      display: flex;
      gap: 4px;
    }
    .pvf-scrubber {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    #pvf-day-slider {
      flex: 1;
      accent-color: #38bdf8;
      cursor: pointer;
      height: 14px;
    }
    .pvf-quick-days {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
    }
    .pvf-quick-days .pvf-btn {
      flex: 1;
      text-align: center;
      padding: 2px 4px;
    }
    .pvf-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 5px;
    }
    .pvf-cell {
      background: rgba(15, 23, 42, 0.82);
      border: 1px solid rgba(148, 163, 184, 0.2);
      border-radius: 6px;
      padding: 4px 7px;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .pvf-cell small {
      font-size: 8px;
      color: #94a3b8;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .pvf-cell b {
      font-size: 9.8px;
      color: #f8fafc;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .pvf-peak {
      font-size: 9px;
      color: #cbd5e1;
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid rgba(148, 163, 184, 0.18);
      border-radius: 6px;
      padding: 4px 7px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .pvf-legend {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 8.4px;
      color: #94a3b8;
    }
    .pvf-ramp {
      flex: 1;
      height: 5px;
      border-radius: 999px;
      background: linear-gradient(90deg, #22d3ee 0%, #818cf8 33%, #e879f9 66%, #facc15 100%);
    }
  `;
  document.head.appendChild(st);
}

export function initPolarVortexTrackEngine({
  camera,
  renderer,
  DEG2RAD
}) {
  if (window.__POLAR_VORTEX_TRACK_INIT || !camera || !renderer) return;
  window.__POLAR_VORTEX_TRACK_INIT = true;

  injectForecastHudStyles();

  const trackState = {
    fetching: false,
    modelId: null,
    maxDays: 16,
    lastFetchMs: 0,
    lastFailMs: 0,
    usingFallback: false,
    showTrack: true,
    activeHemi: 'arctic',
    selectedDay: 0,
    playing: false,
    playTimer: null,
    collapsed: false,
    anchoredCoreKey: '',
    arctic: [],
    antarctic: [],
    hoveredDot: null,
    lastError: null,
    renderedFrames: 0
  };

  // --- Interactive Bottom-Left Forecast HUD DOM ---
  let hud = document.getElementById('polar-vortex-hud');
  if (!hud) {
    hud = document.createElement('div');
    hud.id = 'polar-vortex-hud';
    hud.innerHTML = `
      <div class="pvf-hdr">
        <div class="pvf-title">🌀 VORTEX CENTER FORECAST</div>
        <div class="pvf-hdr-actions">
          <button type="button" class="pvf-btn" id="pvf-btn-model" title="Cycle Stratospheric Model (GFS 10/30 hPa, ECMWF 50 hPa)">GFS 10 hPa</button>
          <button type="button" class="pvf-btn active" id="pvf-btn-vis" title="Toggle 16-Day Forecast Path Overlay">Path ON</button>
          <button type="button" class="pvf-btn" id="pvf-btn-refresh" title="Force Refresh Live Center Forecast">↻</button>
          <button type="button" class="pvf-btn" id="pvf-btn-collapse" title="Collapse / Expand Forecast Panel">−</button>
        </div>
      </div>
      <div class="pvf-body">
        <div class="pvf-row">
          <div class="pvf-tabs">
            <button type="button" class="pvf-btn active" id="pvf-tab-arctic">❄️ Arctic</button>
            <button type="button" class="pvf-btn" id="pvf-tab-antarctic">🧊 Antarctic</button>
          </div>
          <span class="pvf-btn" id="pvf-status-badge" style="cursor:default;">LOADING...</span>
        </div>
        <div class="pvf-scrubber">
          <button type="button" class="pvf-btn" id="pvf-btn-play" title="Animate 16-Day Center Forecast Path">▶ Play</button>
          <input type="range" id="pvf-day-slider" min="0" max="15" value="0" />
          <span id="pvf-day-badge" style="min-width:66px;text-align:right;font-weight:800;color:#22d3ee;">D0</span>
        </div>
        <div class="pvf-quick-days" id="pvf-quick-days"></div>
        <div class="pvf-grid">
          <div class="pvf-cell"><small>Forecast Valid</small><b id="pvf-val-time">--</b></div>
          <div class="pvf-cell"><small>Center Position</small><b id="pvf-val-coords">--</b></div>
          <div class="pvf-cell"><small>Pole Offset / Drift</small><b id="pvf-val-drift">--</b></div>
          <div class="pvf-cell"><small>Core Min Height</small><b id="pvf-val-gph">--</b></div>
        </div>
        <div class="pvf-peak">
          <span id="pvf-peak-text">Peak Displacement: --</span>
          <span id="pvf-sector-text" style="color:#fde68a;font-weight:700;">--</span>
        </div>
        <div class="pvf-legend">
          <span style="color:#22d3ee;font-weight:700;">D0</span>
          <div class="pvf-ramp"></div>
          <span id="pvf-legend-end" style="color:#facc15;font-weight:700;">+15d</span>
        </div>
      </div>
    `;
    document.body.appendChild(hud);
  }

  const elModelBtn = hud.querySelector('#pvf-btn-model');
  const elVisBtn = hud.querySelector('#pvf-btn-vis');
  const elRefreshBtn = hud.querySelector('#pvf-btn-refresh');
  const elCollapseBtn = hud.querySelector('#pvf-btn-collapse');
  const elTabArctic = hud.querySelector('#pvf-tab-arctic');
  const elTabAntarctic = hud.querySelector('#pvf-tab-antarctic');
  const elStatusBadge = hud.querySelector('#pvf-status-badge');
  const elPlayBtn = hud.querySelector('#pvf-btn-play');
  const elSlider = hud.querySelector('#pvf-day-slider');
  const elDayBadge = hud.querySelector('#pvf-day-badge');
  const elQuickDays = hud.querySelector('#pvf-quick-days');
  const elValTime = hud.querySelector('#pvf-val-time');
  const elValCoords = hud.querySelector('#pvf-val-coords');
  const elValDrift = hud.querySelector('#pvf-val-drift');
  const elValGph = hud.querySelector('#pvf-val-gph');
  const elPeakText = hud.querySelector('#pvf-peak-text');
  const elSectorText = hud.querySelector('#pvf-sector-text');
  const elLegendEnd = hud.querySelector('#pvf-legend-end');

  function getActivePoints() {
    return trackState.activeHemi === 'antarctic' ? trackState.antarctic : trackState.arctic;
  }

  function stopPlayback() {
    if (trackState.playing) {
      console.info('[POLAR VORTEX FORECAST] Stopped center forecast playback.');
    }
    trackState.playing = false;
    if (trackState.playTimer) {
      clearInterval(trackState.playTimer);
      trackState.playTimer = null;
    }
    if (elPlayBtn) {
      elPlayBtn.textContent = '▶ Play';
      elPlayBtn.classList.remove('active');
    }
  }

  function startPlayback() {
    stopPlayback();
    const pts = getActivePoints();
    if (!pts || pts.length < 2) return;
    trackState.showTrack = true;
    trackState.playing = true;
    console.info(`[POLAR VORTEX FORECAST] Started ${pts.length}-day playback (${trackState.activeHemi}).`);
    updateHudDom();
    if (elPlayBtn) {
      elPlayBtn.textContent = '⏸ Pause';
      elPlayBtn.classList.add('active');
    }
    trackState.playTimer = setInterval(() => {
      const curPts = getActivePoints();
      if (!curPts || curPts.length < 2 || !window.__POLAR_VORTEX_STATE?.enabled) {
        stopPlayback();
        return;
      }
      trackState.selectedDay = (trackState.selectedDay + 1) % curPts.length;
      updateHudDom();
    }, 850);
  }

  function selectDay(dayIdx, focusCamera = false) {
    const pts = getActivePoints();
    if (!pts || pts.length === 0) return;
    trackState.showTrack = true;
    trackState.selectedDay = Math.max(0, Math.min(pts.length - 1, dayIdx));
    updateHudDom();
    const pt = pts[trackState.selectedDay];
    if (pt) {
      console.info(`[POLAR VORTEX FORECAST] Selected ${pt.hemi} ${pt.dayLabel} (${pt.dateLabel}) @ ${formatCoord(pt.lat, pt.lon)}.`);
      if (focusCamera && typeof window.__POLAR_VORTEX_STATE?.focusLatLon === 'function') {
        window.__POLAR_VORTEX_STATE.focusLatLon(pt.lat, pt.lon, 150);
      }
    }
  }

  function updateHudDom() {
    const pv = window.__POLAR_VORTEX_STATE;
    const isEarth = document.body?.dataset?.uiContext === 'EARTH';
    const visible = Boolean(isEarth && pv && pv.enabled);
    hud.style.display = visible ? 'flex' : 'none';
    if (!visible) {
      if (trackState.playing) stopPlayback();
      return;
    }

    hud.classList.toggle('pv-collapsed', trackState.collapsed);
    elCollapseBtn.textContent = trackState.collapsed ? '+' : '−';
    elVisBtn.textContent = trackState.showTrack ? 'Path ON' : 'Path OFF';
    elVisBtn.classList.toggle('active', trackState.showTrack);

    const model = MODELS[pv.modelId || trackState.modelId || 'GFS_10'] || MODELS.GFS_10;
    elModelBtn.textContent = `${model.label} · ${model.maxDays}d`;

    elTabArctic.classList.toggle('active', trackState.activeHemi === 'arctic');
    elTabAntarctic.classList.toggle('active', trackState.activeHemi === 'antarctic');

    if (trackState.fetching) {
      elStatusBadge.textContent = 'SYNCING LIVE...';
      elStatusBadge.className = 'pvf-btn est-warn';
    } else if (trackState.usingFallback) {
      elStatusBadge.textContent = 'ROSSBY EST';
      elStatusBadge.className = 'pvf-btn est-warn';
    } else if (trackState.arctic.length >= 3) {
      elStatusBadge.textContent = `LIVE ${model.maxDays}D`;
      elStatusBadge.className = 'pvf-btn live-ok';
    } else {
      elStatusBadge.textContent = 'READY';
      elStatusBadge.className = 'pvf-btn';
    }

    const pts = getActivePoints();
    const maxIdx = Math.max(0, pts.length - 1);
    elSlider.max = String(maxIdx);
    if (trackState.selectedDay > maxIdx) trackState.selectedDay = maxIdx;
    elSlider.value = String(trackState.selectedDay);
    elLegendEnd.textContent = maxIdx > 0 ? `+${maxIdx}d` : '+15d';

    const desiredSteps = maxIdx >= 14 ? [0, 3, 7, 10, maxIdx] : [0, 2, 5, Math.min(8, maxIdx), maxIdx];
    const uniqueSteps = [...new Set(desiredSteps.filter((d) => d >= 0 && d <= maxIdx))];
    const chipsKey = `${uniqueSteps.join(',')}:${trackState.selectedDay}`;
    if (elQuickDays.dataset.key !== chipsKey) {
      elQuickDays.dataset.key = chipsKey;
      elQuickDays.innerHTML = '';
      for (const d of uniqueSteps) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pvf-btn' + (d === trackState.selectedDay ? ' active' : '');
        b.textContent = d === 0 ? 'D0' : `+${d}d`;
        b.onclick = () => {
          stopPlayback();
          selectDay(d, true);
        };
        elQuickDays.appendChild(b);
      }
    }

    const pt = pts[trackState.selectedDay];
    if (!pt) {
      elDayBadge.textContent = 'D0';
      elValTime.textContent = 'Fetching...';
      elValCoords.textContent = '--';
      elValDrift.textContent = '--';
      elValGph.textContent = '--';
      elPeakText.textContent = 'Peak Displacement: --';
      elSectorText.textContent = '--';
      return;
    }

    elDayBadge.textContent = `${pt.dayLabel} ${pt.dateLabel}`;
    elDayBadge.style.color = pt.color || '#22d3ee';
    elValTime.textContent = pt.timeUtc;
    elValCoords.textContent = formatCoord(pt.lat, pt.lon);
    elValDrift.textContent = pt.day === 0
      ? `${pt.poleDistKm.toLocaleString()} km off pole`
      : `${pt.poleDistKm.toLocaleString()} km (${pt.driftKm.toLocaleString()} km ${pt.driftCompass})`;

    const dDam = pt.deltaDam || 0;
    const trendLabel = pt.day === 0
      ? 'Base'
      : (dDam > 15 ? `+${dDam} Weakening` : dDam < -15 ? `${dDam} Deepening` : `${dDam >= 0 ? '+' : ''}${dDam} Steady`);
    elValGph.textContent = `${pt.minHeightDam} dam (${trendLabel})`;
    elValGph.style.color = dDam > 20 ? '#fb923c' : dDam < -20 ? '#38bdf8' : '#f8fafc';
    elSectorText.textContent = pt.sector;

    let peak = pts[0];
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].poleDistKm > peak.poleDistKm) peak = pts[i];
    }
    elPeakText.textContent = `Peak: ${peak.dayLabel} (${peak.dateLabel}) · ${peak.poleDistKm.toLocaleString()} km off pole`;
  }

  elModelBtn.addEventListener('click', () => {
    stopPlayback();
    if (typeof window.__POLAR_VORTEX_STATE?.cycleModel === 'function') {
      window.__POLAR_VORTEX_STATE.cycleModel();
    }
    setTimeout(() => refreshTracks(false), 120);
  });
  elVisBtn.addEventListener('click', () => {
    trackState.showTrack = !trackState.showTrack;
    console.info(`[POLAR VORTEX FORECAST] Path visibility toggled ${trackState.showTrack ? 'ON' : 'OFF'}.`);
    updateHudDom();
  });
  elRefreshBtn.addEventListener('click', () => {
    console.info('[POLAR VORTEX FORECAST] Manual refresh requested.');
    refreshTracks(true);
  });
  elCollapseBtn.addEventListener('click', () => {
    trackState.collapsed = !trackState.collapsed;
    updateHudDom();
  });
  elTabArctic.addEventListener('click', () => {
    stopPlayback();
    trackState.activeHemi = 'arctic';
    trackState.showTrack = true;
    trackState.selectedDay = 0;
    updateHudDom();
    const d0 = trackState.arctic[0] || window.__POLAR_VORTEX_STATE?.arctic;
    const lat = Number.isFinite(d0?.lat) ? d0.lat : (Number.isFinite(d0?.coreLat) ? d0.coreLat : 76);
    const lon = Number.isFinite(d0?.lon) ? d0.lon : (Number.isFinite(d0?.coreLon) ? d0.coreLon : -65);
    window.__POLAR_VORTEX_STATE?.focusLatLon?.(lat, lon, 155);
  });
  elTabAntarctic.addEventListener('click', () => {
    stopPlayback();
    trackState.activeHemi = 'antarctic';
    trackState.showTrack = true;
    trackState.selectedDay = 0;
    updateHudDom();
    const d0 = trackState.antarctic[0] || window.__POLAR_VORTEX_STATE?.antarctic;
    const lat = Number.isFinite(d0?.lat) ? d0.lat : (Number.isFinite(d0?.coreLat) ? d0.coreLat : -78);
    const lon = Number.isFinite(d0?.lon) ? d0.lon : (Number.isFinite(d0?.coreLon) ? d0.coreLon : 20);
    window.__POLAR_VORTEX_STATE?.focusLatLon?.(lat, lon, 155);
  });
  elPlayBtn.addEventListener('click', () => {
    if (trackState.playing) stopPlayback();
    else startPlayback();
  });
  elSlider.addEventListener('input', () => {
    stopPlayback();
    selectDay(Number(elSlider.value), false);
  });

  function updateDiag() {
    if (typeof document !== 'undefined' && document.body && document.body.dataset.uiContext && document.body.dataset.uiContext !== 'EARTH') return;
    window.__POLAR_VORTEX_TRACK_DIAG = {
      rev: '13.0',
      renderTarget: 'labelsCtx (#am-labels-canvas)',
      modelId: trackState.modelId,
      maxDays: trackState.maxDays,
      fetching: trackState.fetching,
      usingFallback: trackState.usingFallback,
      showTrack: trackState.showTrack,
      activeHemi: trackState.activeHemi,
      selectedDay: trackState.selectedDay,
      arcticDays: trackState.arctic.length,
      antarcticDays: trackState.antarctic.length,
      renderedFrames: trackState.renderedFrames,
      lastFetchUtc: trackState.lastFetchMs ? new Date(trackState.lastFetchMs).toISOString() : null,
      lastError: trackState.lastError
    };
  }

  /**
   * Anchors Day 0 (D0) of both hemispheres to the higher-resolution 168-point
   * live vortex core computed by polar_vortex_engine.js.
   */
  function syncLiveCoreAnchor() {
    const pv = window.__POLAR_VORTEX_STATE;
    if (!pv || !pv.enabled) return;
    const a = pv.arctic;
    const s = pv.antarctic;
    const key = `${pv.modelId}:${a ? `${a.coreLat.toFixed(1)},${a.coreLon.toFixed(1)}` : 'na'}:${s ? `${s.coreLat.toFixed(1)},${s.coreLon.toFixed(1)}` : 'na'}`;
    if (key === trackState.anchoredCoreKey) return;
    trackState.anchoredCoreKey = key;

    const model = MODELS[pv.modelId || 'GFS_10'] || MODELS.GFS_10;
    if (trackState.usingFallback) {
      trackState.arctic = buildFallbackTrack('arctic', model, DEG2RAD, 'Rossby Estimate');
      trackState.antarctic = buildFallbackTrack('antarctic', model, DEG2RAD, 'Rossby Estimate');
    } else {
      if (a && trackState.arctic.length > 0 && Number.isFinite(a.coreLat) && Number.isFinite(a.coreLon)) {
        trackState.arctic[0].lat = a.coreLat;
        trackState.arctic[0].lon = a.coreLon;
        if (Number.isFinite(a.minGphM)) {
          trackState.arctic[0].minHeightM = a.minGphM;
          trackState.arctic[0].minHeightDam = (a.minGphM / 10.0).toFixed(0);
        }
        enrichTrackPoints('arctic', trackState.arctic, DEG2RAD);
      }
      if (s && trackState.antarctic.length > 0 && Number.isFinite(s.coreLat) && Number.isFinite(s.coreLon)) {
        trackState.antarctic[0].lat = s.coreLat;
        trackState.antarctic[0].lon = s.coreLon;
        if (Number.isFinite(s.minGphM)) {
          trackState.antarctic[0].minHeightM = s.minGphM;
          trackState.antarctic[0].minHeightDam = (s.minGphM / 10.0).toFixed(0);
        }
        enrichTrackPoints('antarctic', trackState.antarctic, DEG2RAD);
      }
    }
    updateHudDom();
  }

  async function fetchWithTimeout(url) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS) : null;
    try {
      return await fetch(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function fetchHemisphereTrack(hemi, model) {
    const sign = hemi === 'arctic' ? 1 : -1;
    const totalDays = model.maxDays || 16;
    const reqLats = [];
    const reqLons = [];
    for (const latAbs of TRACK_RING_LATS) {
      for (const lon of TRACK_LONS) {
        reqLats.push(sign * latAbs);
        reqLons.push(lon);
      }
    }

    const varName = `geopotential_height_${model.lvl}`;
    const url =
      `${model.ep}?latitude=${reqLats.join(',')}&longitude=${reqLons.join(',')}` +
      `&hourly=${varName}&forecast_days=${totalDays}&timezone=GMT`;

    console.info(`[POLAR VORTEX FORECAST] Fetching ${hemi} ${totalDays}-day ${model.label} grid (${reqLats.length} polar cap nodes)...`);
    const resp = await fetchWithTimeout(url);
    const raw = await resp.json().catch(() => null);
    if (!resp.ok || (raw && raw.error)) {
      const reason = raw && raw.reason ? raw.reason : `HTTP ${resp.status}`;
      throw new Error(reason);
    }

    const list = Array.isArray(raw) ? raw : [raw];
    if (list.length < 8) throw new Error(`Incomplete grid (${list.length} pts)`);

    const times = list[0]?.hourly?.time || [];
    const totalHours = times.length;
    if (totalHours < 24) throw new Error('Insufficient forecast hours');

    const pvLive = window.__POLAR_VORTEX_STATE?.[hemi] || null;
    const dailyPoints = [];

    for (let day = 0; day < totalDays; day++) {
      const hrIdx = Math.min(totalHours - 1, day * 24);
      const samples = [];
      let minZ = Infinity;

      for (let i = 0; i < list.length; i++) {
        const vals = list[i]?.hourly?.[varName];
        const z = sampleNearHour(vals, hrIdx);
        if (!Number.isFinite(z)) continue;
        if (z < minZ) minZ = z;
        samples.push({ lat: reqLats[i], lon: reqLons[i], z });
      }
      if (samples.length < 6 || !Number.isFinite(minZ)) continue;

      samples.sort((a, b) => a.z - b.z);
      const coreSlice = samples.slice(0, Math.min(6, samples.length));
      const refCeiling = coreSlice[coreSlice.length - 1].z + 28.0;

      let sx = 0, sy = 0, sz = 0;
      for (const pt of coreSlice) {
        const w = Math.pow(Math.max(1.0, refCeiling - pt.z), 2);
        const phi = pt.lat * DEG2RAD;
        const lam = pt.lon * DEG2RAD;
        sx += w * Math.cos(phi) * Math.cos(lam);
        sy += w * Math.cos(phi) * Math.sin(lam);
        sz += w * Math.sin(phi);
      }

      const norm = Math.hypot(sx, sy, sz) || 1.0;
      let centerLat = Math.atan2(sz / norm, Math.hypot(sx / norm, sy / norm)) * RAD2DEG;
      let centerLon = Math.atan2(sy / norm, sx / norm) * RAD2DEG;
      let pointMinM = Math.round(minZ);

      if (day === 0 && pvLive && Number.isFinite(pvLive.coreLat) && Number.isFinite(pvLive.coreLon)) {
        centerLat = pvLive.coreLat;
        centerLon = pvLive.coreLon;
        if (Number.isFinite(pvLive.minGphM)) pointMinM = Math.round(pvLive.minGphM);
      }

      const timeStr = times[hrIdx] || '';
      dailyPoints.push({
        hemi,
        day,
        dayLabel: day === 0 ? 'D0' : `+${day}d`,
        dateLabel: formatShortDate(timeStr),
        timeUtc: timeStr ? `${timeStr.replace('T', ' ')} UTC` : `Day +${day}`,
        lat: centerLat,
        lon: centerLon,
        minHeightM: pointMinM,
        minHeightDam: (pointMinM / 10.0).toFixed(0),
        modelLabel: `${model.label} (${totalDays}-Day Live Forecast)`,
        isFallback: false,
        color: DAY_COLORS[day] || '#facc15'
      });
    }

    if (dailyPoints.length < 3) {
      throw new Error(`Insufficient valid stratospheric forecast days (${dailyPoints.length})`);
    }

    return enrichTrackPoints(hemi, dailyPoints, DEG2RAD);
  }

  async function refreshTracks(force = false) {
    const pv = window.__POLAR_VORTEX_STATE;
    if (!pv || !pv.enabled) return;
    const modelId = pv.modelId || 'GFS_10';
    const model = MODELS[modelId] || MODELS.GFS_10;
    trackState.maxDays = model.maxDays || 16;

    const now = Date.now();
    if (trackState.fetching) return;

    if (!force && trackState.modelId !== modelId) {
      const cached = loadCachedTrack(modelId, DEG2RAD);
      if (cached) {
        trackState.arctic = cached.arctic;
        trackState.antarctic = cached.antarctic || [];
        trackState.modelId = modelId;
        trackState.lastFetchMs = cached.savedMs;
        trackState.usingFallback = false;
        trackState.lastError = null;
        syncLiveCoreAnchor();
        updateDiag();
        updateHudDom();
        console.info(`[POLAR VORTEX FORECAST] Restored ${cached.arctic.length}-day cached forecast (${model.label}).`);
        return;
      }
    }

    if (!force && trackState.modelId === modelId && trackState.arctic.length >= 3 && !trackState.usingFallback && now - trackState.lastFetchMs < CACHE_TTL_MS) {
      return;
    }

    const lastErr = trackState.lastError || '';
    const backoffMs = /too many concurrent|abort|timeout/i.test(lastErr)
      ? 4000
      : /minutely/i.test(lastErr)
        ? 70000
        : 10 * 60000;
    if (!force && trackState.lastFailMs && trackState.arctic.length >= 3 && now - trackState.lastFailMs < backoffMs) {
      return;
    }

    trackState.fetching = true;
    trackState.lastError = null;
    if (trackState.arctic.length < 3 || trackState.modelId !== modelId) {
      trackState.modelId = modelId;
      trackState.usingFallback = true;
      trackState.arctic = buildFallbackTrack('arctic', model, DEG2RAD, 'Loading Live...');
      trackState.antarctic = buildFallbackTrack('antarctic', model, DEG2RAD, 'Loading Live...');
    }
    updateDiag();
    updateHudDom();

    try {
      const waitStart = Date.now();
      while (pv.fetching && Date.now() - waitStart < 3200) {
        await new Promise((r) => setTimeout(r, 250));
      }
      await new Promise((r) => setTimeout(r, 250));

      const arc = await fetchHemisphereTrack('arctic', model);
      trackState.arctic = arc;
      trackState.modelId = modelId;
      trackState.lastFetchMs = Date.now();
      trackState.usingFallback = false;
      updateDiag();
      updateHudDom();

      await new Promise((r) => setTimeout(r, 750));
      let ant = [];
      try {
        ant = await fetchHemisphereTrack('antarctic', model);
        trackState.antarctic = ant;
      } catch (_antErr) {
        ant = buildFallbackTrack('antarctic', model, DEG2RAD, 'Rossby Estimate');
        trackState.antarctic = ant;
      }
      saveCachedTrack(modelId, arc, ant);
      console.info(`[POLAR VORTEX FORECAST] Synced & cached live ${arc.length}-day forecast (${model.label}).`);
    } catch (err) {
      trackState.lastFailMs = Date.now();
      trackState.lastError = String(err && err.message ? err.message : err);
      trackState.modelId = modelId;
      trackState.usingFallback = true;
      trackState.arctic = buildFallbackTrack('arctic', model, DEG2RAD, 'Rossby Estimate');
      trackState.antarctic = buildFallbackTrack('antarctic', model, DEG2RAD, 'Rossby Estimate');
      console.warn(`[POLAR VORTEX FORECAST] Open-Meteo limit/error — displaying ${model.maxDays}-day Rossby-wave estimate:`, trackState.lastError);
    } finally {
      trackState.fetching = false;
      updateDiag();
      updateHudDom();
    }
  }

  function findHitDot(clientX, clientY) {
    for (const list of [trackState.arctic, trackState.antarctic]) {
      for (const pt of list) {
        if (!pt._vis) continue;
        if (Math.hypot(clientX - pt._sx, clientY - pt._sy) <= 11) {
          return pt;
        }
      }
    }
    return null;
  }

  window.addEventListener('pointermove', (e) => {
    const pv = window.__POLAR_VORTEX_STATE;
    if (document.body?.dataset?.uiContext !== 'EARTH' || !pv?.enabled || !trackState.showTrack) {
      trackState.hoveredDot = null;
      return;
    }
    const hit = findHitDot(e.clientX, e.clientY);
    trackState.hoveredDot = hit;

    const tooltipEl = document.getElementById('hover-tooltip');
    if (hit && tooltipEl) {
      const hemiTitle = hit.hemi === 'arctic' ? '❄️ Arctic Vortex Center Forecast' : '🧊 Antarctic Vortex Center Forecast';
      const dDam = hit.deltaDam || 0;
      const trendStr = hit.day === 0
        ? 'Current Base'
        : (dDam > 15 ? `+${dDam} dam (Weakening)` : dDam < -15 ? `${dDam} dam (Deepening)` : `${dDam >= 0 ? '+' : ''}${dDam} dam (Steady)`);
      tooltipEl.style.display = 'block';
      tooltipEl.style.left = `${e.clientX}px`;
      tooltipEl.style.right = 'auto';
      tooltipEl.style.top = `${Math.max(18, Math.min(window.innerHeight - 180, e.clientY))}px`;
      tooltipEl.style.bottom = 'auto';
      tooltipEl.style.transform = e.clientX < 310 ? 'translate(18px, -12px)' : 'translate(calc(-100% - 18px), -12px)';
      tooltipEl.style.borderColor = hit.color;
      tooltipEl.innerHTML =
        `<div class="tt-header"><span class="tt-call" style="color:${hit.color};">${hemiTitle}</span>` +
        `<span class="tt-freq" style="color:#fde047;">${hit.dayLabel} (${hit.dateLabel})</span></div>` +
        `<div class="tt-meta">` +
        `<b>Forecast Valid:</b> <span style="color:#a7f3d0; font-family:monospace;">${hit.timeUtc}</span><br/>` +
        `<b>Center Coords:</b> <span style="color:#7dd3fc; font-family:monospace;">${formatCoord(hit.lat, hit.lon)}</span> (${hit.sector})<br/>` +
        `<b>Pole Offset:</b> <span style="color:#e0e7ff; font-family:monospace;">${hit.poleDistKm.toLocaleString()} km</span>` +
        (hit.day > 0 ? ` &bull; <b>Drift:</b> <span style="color:#f9a8d4; font-family:monospace;">${hit.driftKm.toLocaleString()} km ${hit.driftCompass}</span>` : '') + `<br/>` +
        `<b>Core Min Height:</b> <span style="color:#fde68a; font-family:monospace;">${hit.minHeightDam} dam</span> (${trendStr})<br/>` +
        `<b>Model:</b> <span style="color:#cbd5e1;">${hit.modelLabel}</span></div>`;
      renderer.domElement.style.cursor = 'pointer';
    }
  });

  let downX = 0, downY = 0;
  window.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; });
  window.addEventListener('click', (e) => {
    const pv = window.__POLAR_VORTEX_STATE;
    if (document.body?.dataset?.uiContext !== 'EARTH' || !pv?.enabled || !trackState.showTrack) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    if (hud.contains(e.target)) return;
    const hit = findHitDot(e.clientX, e.clientY);
    if (hit) {
      stopPlayback();
      trackState.activeHemi = hit.hemi;
      selectDay(hit.day, false);
    }
  });

  function drawArrowhead(drawCtx, x1, y1, x2, y2, color) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    if (dist < 13) return;
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5;
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const len = 6.6;
    const wid = 3.6;
    drawCtx.beginPath();
    drawCtx.moveTo(mx + Math.cos(ang) * 2.2, my + Math.sin(ang) * 2.2);
    drawCtx.lineTo(mx - len * Math.cos(ang) - wid * Math.sin(ang), my - len * Math.sin(ang) + wid * Math.cos(ang));
    drawCtx.lineTo(mx - len * Math.cos(ang) + wid * Math.sin(ang), my - len * Math.sin(ang) - wid * Math.cos(ang));
    drawCtx.closePath();
    drawCtx.fillStyle = color;
    drawCtx.fill();
  }

  function renderTrackListOnSharedCanvas(drawCtx, projFn, points, w, h, hMin, placedBoxes, nowMs) {
    if (!points || points.length === 0) return;
    const isSelectedHemi = points[0].hemi === trackState.activeHemi;

    // 1. Draw spherical-SLERP trajectory segments + directional motion arrowheads
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const steps = 10;
      const segPts = [];
      for (let s = 0; s <= steps; s++) {
        const [ilat, ilon] = slerpLatLon(a.lat, a.lon, b.lat, b.lon, s / steps, DEG2RAD);
        const p = projFn(ilat, ilon, w, h, hMin);
        if (p) segPts.push(p);
      }
      if (segPts.length < 2) continue;

      const isReached = !isSelectedHemi || i < trackState.selectedDay;

      drawCtx.beginPath();
      drawCtx.moveTo(segPts[0].x, segPts[0].y);
      for (let k = 1; k < segPts.length; k++) drawCtx.lineTo(segPts[k].x, segPts[k].y);
      drawCtx.strokeStyle = 'rgba(5, 8, 18, 0.92)';
      drawCtx.lineWidth = isReached ? 5.8 : 4.6;
      drawCtx.setLineDash(a.isFallback ? [6, 4] : []);
      drawCtx.stroke();

      drawCtx.beginPath();
      drawCtx.moveTo(segPts[0].x, segPts[0].y);
      for (let k = 1; k < segPts.length; k++) drawCtx.lineTo(segPts[k].x, segPts[k].y);
      drawCtx.strokeStyle = a.color;
      drawCtx.globalAlpha = isReached ? 1.0 : 0.84;
      drawCtx.lineWidth = isReached ? 3.3 : 2.4;
      drawCtx.stroke();
      drawCtx.setLineDash([]);
      drawCtx.globalAlpha = 1.0;

      const midA = segPts[Math.floor(segPts.length * 0.35)];
      const midB = segPts[Math.floor(segPts.length * 0.70)];
      if (midA && midB) drawArrowhead(drawCtx, midA.x, midA.y, midB.x, midB.y, a.color);
    }

    drawCtx.font = '800 8.9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    drawCtx.textBaseline = 'middle';

    // 2. Project & draw all daily forecast center dots (+ spread halo & pulsing beacon on selected day)
    const visiblePts = [];
    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      pt._vis = false;
      const p = projFn(pt.lat, pt.lon, w, h, hMin);
      if (!p || p.x < -30 || p.x > w + 30 || p.y < -30 || p.y > h + 30) continue;
      pt._sx = p.x;
      pt._sy = p.y;
      pt._vis = true;

      const isHov = trackState.hoveredDot === pt;
      const isSel = isSelectedHemi && pt.day === trackState.selectedDay;
      const isStart = pt.day === 0;
      const isEnd = pt.day === points.length - 1;
      const r = isHov ? 7.0 : isSel ? 6.4 : (isStart || isEnd ? 5.3 : 4.1);
      visiblePts.push({ pt, p, isHov, isSel, isStart, isEnd, r });

      if (isSel) {
        if (pt.day > 0) {
          const haloR = Math.min(34, 11 + pt.day * 1.45);
          drawCtx.beginPath();
          drawCtx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
          drawCtx.fillStyle = 'rgba(56, 189, 248, 0.16)';
          drawCtx.fill();
          drawCtx.strokeStyle = pt.color;
          drawCtx.globalAlpha = 0.62;
          drawCtx.lineWidth = 1.2;
          drawCtx.setLineDash([3, 3]);
          drawCtx.stroke();
          drawCtx.setLineDash([]);
          drawCtx.globalAlpha = 1.0;
        }
        const pulse = 9.5 + 3.5 * Math.abs(Math.sin(nowMs * 0.005));
        drawCtx.beginPath();
        drawCtx.arc(p.x, p.y, pulse, 0, Math.PI * 2);
        drawCtx.strokeStyle = '#ffffff';
        drawCtx.lineWidth = 1.7;
        drawCtx.stroke();
      }

      drawCtx.beginPath();
      drawCtx.arc(p.x, p.y, r + 1.7, 0, Math.PI * 2);
      drawCtx.fillStyle = 'rgba(5, 8, 18, 0.95)';
      drawCtx.fill();

      drawCtx.beginPath();
      drawCtx.arc(p.x, p.y, r, 0, Math.PI * 2);
      drawCtx.fillStyle = pt.color;
      drawCtx.fill();
      drawCtx.lineWidth = (isHov || isSel) ? 2.0 : 1.25;
      drawCtx.strokeStyle = '#ffffff';
      drawCtx.stroke();
    }

    // 3. Draw collision-free day pills above all dots (priority labels placed first)
    const labelOrder = [
      ...visiblePts.filter((v) => v.isHov || v.isSel || v.isStart || v.isEnd),
      ...visiblePts.filter((v) => !(v.isHov || v.isSel || v.isStart || v.isEnd))
    ];
    for (let i = 0; i < labelOrder.length; i++) {
      const { pt, p, isHov, isSel, isStart, isEnd } = labelOrder[i];
      const txt = isStart
        ? `D0 (${pt.dateLabel})`
        : (isEnd || isSel || isHov ? `${pt.dayLabel} (${pt.dateLabel})` : pt.dayLabel);
      const tw = Math.ceil(drawCtx.measureText(txt).width);
      const bw = tw + 8;
      const bh = 14;
      const priorityLabel = isHov || isSel || isStart || isEnd;

      const candidates = [
        [Math.round(p.x + 9), Math.round(p.y - 7)],
        [Math.round(p.x - bw - 9), Math.round(p.y - 7)],
        [Math.round(p.x - bw * 0.5), Math.round(p.y + 9)],
        [Math.round(p.x - bw * 0.5), Math.round(p.y - bh - 9)]
      ];
      let chosen = null;
      for (const [cx, cy] of candidates) {
        if (cx < 8 || cx + bw > w - 8 || cy < 8 || cy + bh > h - 8) continue;
        const hitsBox = placedBoxes.some((box) =>
          cx < box.x + box.w + 3 && cx + bw + 3 > box.x && cy < box.y + box.h + 3 && cy + bh + 3 > box.y
        );
        const hitsDot = !priorityLabel && visiblePts.some((v) =>
          v.pt !== pt && v.p.x + v.r + 2 > cx && v.p.x - v.r - 2 < cx + bw && v.p.y + v.r + 2 > cy && v.p.y - v.r - 2 < cy + bh
        );
        if (!hitsBox && !hitsDot) {
          chosen = [cx, cy];
          break;
        }
      }
      if (!chosen && priorityLabel) {
        const fx = Math.min(w - bw - 8, Math.max(8, Math.round(p.x + 9)));
        const fy = Math.min(h - bh - 8, Math.max(8, Math.round(p.y + 9)));
        chosen = [fx, fy];
      }
      if (!chosen) continue;

      const [bx, by] = chosen;
      placedBoxes.push({ x: bx, y: by, w: bw, h: bh });
      const highlight = isHov || isSel;
      drawCtx.fillStyle = highlight ? pt.color : 'rgba(8, 13, 26, 0.93)';
      drawCtx.strokeStyle = highlight ? '#ffffff' : pt.color;
      drawCtx.lineWidth = highlight ? 1.5 : 1.05;
      drawRoundedBadge(drawCtx, bx, by, bw, bh);
      drawCtx.fillStyle = highlight ? '#050811' : '#f8fafc';
      drawCtx.fillText(txt, bx + 4, by + bh * 0.5);
    }
  }

  let wasActive = false;

  /**
   * Primary draw hook invoked directly by polar_vortex_engine.js on #am-labels-canvas
   * every animation frame while Polar Vortex is enabled in Earth view.
   */
  window.__drawPolarVortexForecastTrack = function drawPolarVortexForecastTrack(
    drawCtx,
    projFn,
    w,
    h,
    hMin,
    nowMs,
    seedCoreBoxes = []
  ) {
    const pv = window.__POLAR_VORTEX_STATE;
    const isEarth = document.body?.dataset?.uiContext === 'EARTH';
    const active = Boolean(isEarth && pv && pv.enabled);

    if (active && !wasActive) {
      wasActive = true;
      trackState.showTrack = true;
      updateHudDom();
      refreshTracks(false);
    }
    if (!active) return;

    syncLiveCoreAnchor();
    if (trackState.modelId !== pv.modelId || trackState.arctic.length < 3) {
      refreshTracks(false);
    }
    if (!trackState.showTrack) return;

    trackState.renderedFrames++;
    const placedBoxes = Array.isArray(seedCoreBoxes)
      ? seedCoreBoxes.map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h }))
      : [];

    drawCtx.save();
    drawCtx.lineCap = 'round';
    drawCtx.lineJoin = 'round';
    renderTrackListOnSharedCanvas(drawCtx, projFn, trackState.arctic, w, h, hMin, placedBoxes, nowMs);
    renderTrackListOnSharedCanvas(drawCtx, projFn, trackState.antarctic, w, h, hMin, placedBoxes, nowMs);

    if (trackState.usingFallback && !trackState.fetching) {
      const msg = `⚠️ ${trackState.maxDays}-Day Vortex Path: Showing Rossby-wave estimate (${trackState.lastError ? 'API rate/network fallback' : 'cached estimate'})`;
      drawCtx.font = '700 8.8px ui-monospace, monospace';
      const mw = Math.ceil(drawCtx.measureText(msg).width) + 14;
      const mx = Math.max(62, (w - mw) * 0.5);
      const my = ((typeof window.__getEarthCanvasBannerY === 'function') ? window.__getEarthCanvasBannerY('vortex') : 12) + 25;
      drawCtx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      drawCtx.strokeStyle = '#f59e0b';
      drawCtx.lineWidth = 1.2;
      drawRoundedBadge(drawCtx, mx, my, mw, 18);
      drawCtx.fillStyle = '#fde68a';
      drawCtx.textBaseline = 'middle';
      drawCtx.fillText(msg, mx + 7, my + 9);
    }
    drawCtx.restore();

    if ((trackState.renderedFrames & 31) === 1) {
      updateDiag();
    }
  };

  // Sync HUD visibility whenever Earth context or Polar Vortex button changes
  const syncVisibilityState = () => {
    const pv = window.__POLAR_VORTEX_STATE;
    const isEarth = document.body?.dataset?.uiContext === 'EARTH';
    const active = Boolean(isEarth && pv && pv.enabled);
    if (active !== wasActive) {
      wasActive = active;
      if (active) {
        trackState.showTrack = true;
        refreshTracks(false);
      } else {
        for (const pt of [...trackState.arctic, ...trackState.antarctic]) pt._vis = false;
      }
    }
    updateHudDom();
  };

  window.addEventListener('click', () => setTimeout(syncVisibilityState, 30), true);
  if (document.body) {
    new MutationObserver(syncVisibilityState).observe(document.body, {
      attributes: true,
      attributeFilter: ['data-ui-context']
    });
  }

  window.__refreshPolarVortex10DayTrack = () => refreshTracks(true);
  setInterval(() => {
    syncVisibilityState();
    syncLiveCoreAnchor();
    refreshTracks(false);
  }, 3000);
  updateDiag();
  console.info('[POLAR VORTEX FORECAST] Initialized shared-canvas 16d GFS / 15d ECMWF center trajectory & HUD.');
}
