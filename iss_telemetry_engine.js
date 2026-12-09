/**
 * @file iss_telemetry_engine.js
 * @module IssTelemetryEngine
 * @description
 * Live NASA International Space Station (NORAD 25544 / NA1SS) Lightstreamer Telemetry Engine.
 *
 * Responsibilities:
 * 1. Connects to `wss://push.lightstreamer.com/lightstreamer` (`ISSLIVE` TLCP-2.1.0 stream)
 *    for real-time US Lab cabin pressure, temperature, ppO2/ppCO2, P4/P6/S4/S6 solar array
 *    voltages, and GNC attitude quaternions (`quatToEulerDeg` Roll/Pitch/Yaw).
 * 2. Exposes `window.__ISS_LS_CLIENT` so `view_state_manager_engine.js` cleanly pauses/resumes
 *    the live WebSocket when leaving/entering Earth view.
 */

import { buildSpacecraftPhotoCardHtml } from './spacecraft_media_registry.js';

const LS_WS_URL = 'wss://push.lightstreamer.com/lightstreamer';
const CACHE_KEY = 'globes_iss_lightstreamer_telemetry_v1';

// 1-indexed order matches Lightstreamer U,1,<idx> updates
const ISS_ITEMS = [
  'USLAB000058', // 1: Cabin Pressure (mmHg)
  'USLAB000059', // 2: Cabin Temperature (°C)
  'USLAB000053', // 3: ppO2 (mmHg)
  'USLAB000054', // 4: ppCO2 (mmHg)
  'P4000001',    // 5: Port 4 Solar Array Voltage (V)
  'P6000001',    // 6: Port 6 Solar Array Voltage (V)
  'S4000001',    // 7: Starboard 4 Solar Array Voltage (V)
  'S6000001',    // 8: Starboard 6 Solar Array Voltage (V)
  'USLAB000018', // 9: GNC Attitude Quaternion Q0
  'USLAB000019', // 10: GNC Attitude Quaternion Q1
  'USLAB000020', // 11: GNC Attitude Quaternion Q2
  'USLAB000021', // 12: GNC Attitude Quaternion Q3
];

function quatToEulerDeg(q0, q1, q2, q3) {
  const n = Math.hypot(q0, q1, q2, q3);
  if (!Number.isFinite(n) || n < 1e-6) return null;
  const w = q0 / n, x = q1 / n, y = q2 / n, z = q3 / n;
  const sinr = 2 * (w * x + y * z);
  const cosr = 1 - 2 * (x * x + y * y);
  const roll = Math.atan2(sinr, cosr) * (180 / Math.PI);

  const sinp = 2 * (w * y - z * x);
  const pitch = (Math.abs(sinp) >= 1 ? Math.sign(sinp) * 90 : Math.asin(sinp) * (180 / Math.PI));

  const siny = 2 * (w * z + x * y);
  const cosy = 1 - 2 * (y * y + z * z);
  const yaw = Math.atan2(siny, cosy) * (180 / Math.PI);
  return { roll, pitch, yaw };
}

export function initIssTelemetryEngine() {
  if (window.__ISS_TELEMETRY_ENGINE_INIT) return;
  window.__ISS_TELEMETRY_ENGINE_INIT = true;

  // Inject compact ISS Telemetry HUD styles
  if (!document.getElementById('iss-telemetry-hud-style')) {
    const st = document.createElement('style');
    st.id = 'iss-telemetry-hud-style';
    st.textContent = `
      #iss-telemetry-hud {
        position: fixed;
        right: 12px;
        bottom: 44px;
        z-index: 63;
        width: 312px;
        display: none;
        flex-direction: column;
        gap: 6px;
        padding: 9px 11px;
        border-radius: 10px;
        background: rgba(8, 14, 28, 0.92);
        backdrop-filter: blur(10px);
        border: 1px solid rgba(56, 189, 248, 0.60);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.78);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        color: #f8fafc;
        pointer-events: auto;
      }
      .iss-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        border-bottom: 1px solid rgba(56, 189, 248, 0.28);
        padding-bottom: 5px;
      }
      .iss-title {
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.04em;
        color: #7dd3fc;
      }
      .iss-status {
        font-size: 9px;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 4px;
        background: rgba(30, 41, 59, 0.9);
        border: 1px solid rgba(148, 163, 184, 0.35);
        color: #fde047;
      }
      .iss-status.live { color: #4ade80; border-color: rgba(74, 222, 128, 0.55); }
      .iss-close {
        padding: 1px 6px;
        border-radius: 5px;
        border: 1px solid rgba(248, 113, 113, 0.55);
        background: rgba(30, 41, 59, 0.85);
        color: #fecaca;
        font-size: 10px;
        font-weight: 700;
        cursor: pointer;
        font-family: inherit;
      }
      .iss-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 5px 7px;
      }
      .iss-cell {
        background: rgba(15, 23, 42, 0.78);
        border: 1px solid rgba(148, 163, 184, 0.16);
        border-radius: 6px;
        padding: 4px 6px;
      }
      .iss-lbl {
        font-size: 8.5px;
        color: #94a3b8;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .iss-val {
        font-size: 10.5px;
        font-weight: 700;
        color: #f8fafc;
        margin-top: 1px;
      }
      .iss-foot {
        display: flex;
        justify-content: space-between;
        font-size: 9px;
        color: #94a3b8;
      }
    `;
    document.head.appendChild(st);
  }

  const card = document.createElement('div');
  card.id = 'iss-telemetry-hud';
  card.innerHTML = `
    <div class="iss-head">
      <span class="iss-title">🛰️ NASA ISS LIVE TELEMETRY</span>
      <span id="iss-tel-status" class="iss-status">CONNECTING</span>
      <button id="iss-tel-close" class="iss-close" title="Hide ISS Telemetry HUD">&times;</button>
    </div>
    ${buildSpacecraftPhotoCardHtml('ISS', 'iss-hud-photo')}
    <div class="iss-grid">
      <div class="iss-cell">
        <div class="iss-lbl">Cabin Pressure</div>
        <div id="iss-tel-press" class="iss-val" style="color:#38bdf8;">--</div>
      </div>
      <div class="iss-cell">
        <div class="iss-lbl">Cabin Temp</div>
        <div id="iss-tel-temp" class="iss-val" style="color:#fb923c;">--</div>
      </div>
      <div class="iss-cell">
        <div class="iss-lbl">O2 Partial Press</div>
        <div id="iss-tel-o2" class="iss-val" style="color:#4ade80;">--</div>
      </div>
      <div class="iss-cell">
        <div class="iss-lbl">CO2 Partial Press</div>
        <div id="iss-tel-co2" class="iss-val" style="color:#facc15;">--</div>
      </div>
      <div class="iss-cell" style="grid-column: span 2;">
        <div class="iss-lbl">Solar Arrays (P4 / P6 / S4 / S6)</div>
        <div id="iss-tel-solar" class="iss-val" style="color:#fde047;">--</div>
      </div>
      <div class="iss-cell" style="grid-column: span 2;">
        <div class="iss-lbl">GNC Attitude (Roll / Pitch / Yaw)</div>
        <div id="iss-tel-att" class="iss-val" style="color:#c084fc;">--</div>
      </div>
    </div>
    <div class="iss-foot">
      <span>Feed: NASA ISSLIVE</span>
      <span id="iss-tel-updated">Waiting for AOS…</span>
    </div>
  `;
  document.body.appendChild(card);

  const values = {};
  let ws = null;
  let reconnectTimer = null;
  let backoffMs = 2000;
  let userPinnedOpen = false;
  let userDismissed = false;

  // Hydrate from local cache
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (cached && typeof cached === 'object') Object.assign(values, cached);
  } catch (_e) {}

  function setStatus(text, isLive = false) {
    const el = document.getElementById('iss-tel-status');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('live', isLive);
  }

  function renderTelemetry() {
    window.__ISS_LIVE_TELEMETRY = { ...values };
    const pMmHg = Number(values.USLAB000058);
    const tC = Number(values.USLAB000059);
    const o2 = Number(values.USLAB000053);
    const co2 = Number(values.USLAB000054);

    const pressEl = document.getElementById('iss-tel-press');
    const tempEl = document.getElementById('iss-tel-temp');
    const o2El = document.getElementById('iss-tel-o2');
    const co2El = document.getElementById('iss-tel-co2');
    const solarEl = document.getElementById('iss-tel-solar');
    const attEl = document.getElementById('iss-tel-att');

    if (pressEl && Number.isFinite(pMmHg)) {
      pressEl.innerHTML = `${pMmHg.toFixed(1)} mmHg <span style="color:#94a3b8;font-weight:500;">(${(pMmHg * 0.133322).toFixed(1)} kPa)</span>`;
    }
    if (tempEl && Number.isFinite(tC)) {
      const tF = (tC * 9) / 5 + 32;
      tempEl.innerHTML = `${tF.toFixed(1)}°F <span style="color:#94a3b8;font-weight:500;">(${tC.toFixed(1)}°C)</span>`;
    }
    if (o2El && Number.isFinite(o2)) o2El.textContent = `${o2.toFixed(1)} mmHg`;
    if (co2El && Number.isFinite(co2)) co2El.textContent = `${co2.toFixed(2)} mmHg`;

    const fmtV = (k) => (Number.isFinite(Number(values[k])) ? `${Number(values[k]).toFixed(1)}V` : '--');
    if (solarEl) {
      solarEl.textContent = `${fmtV('P4000001')} | ${fmtV('P6000001')} | ${fmtV('S4000001')} | ${fmtV('S6000001')}`;
    }

    const q0 = Number(values.USLAB000018), q1 = Number(values.USLAB000019);
    const q2 = Number(values.USLAB000020), q3 = Number(values.USLAB000021);
    if (attEl && Number.isFinite(q0) && Number.isFinite(q1) && Number.isFinite(q2) && Number.isFinite(q3)) {
      const eul = quatToEulerDeg(q0, q1, q2, q3);
      if (eul) {
        attEl.textContent = `R ${eul.roll.toFixed(1)}°  P ${eul.pitch.toFixed(1)}°  Y ${eul.yaw.toFixed(1)}°`;
      }
    }
  }
  renderTelemetry();

  window.__ISS_LS_RECONNECT = connectLightstreamer;
  function connectLightstreamer() {
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
    setStatus('CONNECTING', false);
    try {
      ws = new WebSocket(LS_WS_URL, 'TLCP-2.5.0.lightstreamer.com');
    } catch (_e) {
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      backoffMs = 2000;
      ws.send('create_session\r\nLS_adapter_set=ISSLIVE&LS_cid=mgQkwtwdysogQz2BJ4Ji%20kOj2Bg\r\n');
    };

    ws.onmessage = (ev) => {
      const lines = String(ev.data || '').split(/\r?\n/);
      let dirty = false;
      for (const line of lines) {
        if (!line) continue;
        if (line.startsWith('CONOK,')) {
          setStatus('LIVE', true);
          const group = ISS_ITEMS.join('+');
          ws.send(
            `control\r\nLS_reqId=1&LS_op=add&LS_subId=1&LS_mode=MERGE&LS_group=${group}&LS_schema=Value+TimeStamp&LS_snapshot=true\r\n`
          );
        } else if (line.startsWith('U,1,')) {
          const parts = line.split(',');
          const itemIdx = parseInt(parts[2], 10);
          const payload = parts.slice(3).join(',');
          const rawVal = payload.split('|')[0];
          const itemKey = ISS_ITEMS[itemIdx - 1];
          if (itemKey && rawVal !== '' && rawVal !== '$' && rawVal !== '#') {
            values[itemKey] = rawVal;
            dirty = true;
          }
        } else if (line.startsWith('REQERR,')) {
          console.warn('[ISS TELEMETRY] Server REQERR:', line);
        } else if (line.startsWith('END,') || line.startsWith('CONERR,')) {
          console.warn('[ISS TELEMETRY] Server closed session:', line);
          setStatus('RECONNECTING', false);
          try { ws.close(); } catch (_e) {}
        }
      }
      if (dirty) {
        renderTelemetry();
        const upd = document.getElementById('iss-tel-updated');
        if (upd) upd.textContent = `AOS ${new Date().toISOString().slice(11, 19)} UTC`;
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(values)); } catch (_e) {}
      }
    };

    ws.onerror = () => setStatus('OFFLINE', false);
    ws.onclose = () => {
      setStatus('RECONNECTING', false);
      scheduleReconnect();
    };
  }

  function scheduleReconnect() {
    if (reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      backoffMs = Math.min(30000, backoffMs * 1.5);
      if (card.style.display !== 'none') connectLightstreamer();
    }, backoffMs);
  }

  document.getElementById('iss-tel-close')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    userPinnedOpen = false;
    userDismissed = true;
    card.style.display = 'none';
    const b = document.getElementById('btn-iss-telemetry-toggle');
    if (b) b.classList.remove('active');
  });

  // Add a compact '🛰️ ISS Live' toggle button to the Earth HUD location bar
  function ensureToggleButton() {
    const bar = document.querySelector('.location-bar-wrap');
    if (!bar || document.getElementById('btn-iss-telemetry-toggle')) return;
    const b = document.createElement('button');
    b.id = 'btn-iss-telemetry-toggle';
    b.className = 'btn-toggle';
    b.style.cssText = 'padding:5px 7px; border-color:#38bdf8; color:#bae6fd; white-space:nowrap; font-size:9.8px;';
    b.textContent = '🛰️ ISS Live';
    b.title = 'Toggle Live NASA ISS Lightstreamer Telemetry HUD (Cabin Pressure, O2, Solar Power, Attitude)';
    b.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      userPinnedOpen = !userPinnedOpen;
      userDismissed = !userPinnedOpen;
      b.classList.toggle('active', userPinnedOpen);
      card.style.display = userPinnedOpen ? 'flex' : 'none';
      if (userPinnedOpen) connectLightstreamer();
    });
    bar.appendChild(b);
  }
  ensureToggleButton();
  setInterval(ensureToggleButton, 2000);

  // Auto-open when ISS is selected in #selected-card or focused in Space Nav
  setInterval(() => {
    const cardName = String(document.getElementById('card-name')?.textContent || '');
    const selVisible = document.getElementById('selected-card')?.style?.display !== 'none';
    const isIssSelected = selVisible && /\bISS\b|ZARYA|SPACE STATION/i.test(cardName);
    const shouldShow = userPinnedOpen || (isIssSelected && !userDismissed);

    if (shouldShow && card.style.display !== 'flex') {
      card.style.display = 'flex';
      connectLightstreamer();
    } else if (!shouldShow && card.style.display !== 'none') {
      card.style.display = 'none';
    }
    if (!isIssSelected && userDismissed && !userPinnedOpen) {
      userDismissed = false;
    }
  }, 600);
}

// === [START: ISS_CREW_AND_DOCK_REV1266] ===
(function attachIssCrewAndTelemetryDock() {
  const FALLBACK_ISS_CREW = [
    'Expedition 74/75 Crew (7 Aboard)',
    'NASA / Roscosmos / ESA / JAXA'
  ];

  function mountIssIntoDock() {
    const issCard = document.getElementById('iss-telemetry-hud');
    const dock = document.getElementById('spacecraft-telemetry-dock');
    if (issCard && dock && issCard.parentElement !== dock) {
      dock.prepend(issCard);
    }
    if (issCard && !document.getElementById('iss-crew-cell')) {
      const grid = issCard.querySelector('.iss-grid') || issCard;
      const cell = document.createElement('div');
      cell.id = 'iss-crew-cell';
      cell.className = 'iss-cell';
      cell.style.cssText = 'grid-column: span 2; background:rgba(15,23,42,0.78); border:1px solid rgba(56,189,248,0.22); border-radius:6px; padding:4px 6px; margin-top:2px;';
      cell.innerHTML = '<div style="font-size:8.2px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.04em;">ISS Crew Aboard (Live Roster)</div>'
        + '<div id="iss-crew-list" style="font-size:9.1px;font-weight:600;color:#bae6fd;line-height:1.32;margin-top:1px;">Loading ISS crew...</div>';
      grid.appendChild(cell);
      fetchIssCrew();
    }
  }

  async function fetchIssCrew() {
    const el = document.getElementById('iss-crew-list');
    if (!el) return;
    try {
      const resp = await fetch('https://corquaid.github.io/international-space-station-APIs/JSON/people-in-space.json', { cache: 'no-store' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const data = await resp.json();
      const issPeople = (data.people || []).filter(p => /iss/i.test(String(p.craft || '')));
      if (issPeople.length > 0) {
        el.textContent = `${issPeople.length} Aboard: ` + issPeople.map(p => p.name).join(', ');
        return;
      }
      throw new Error('No ISS crew in payload');
    } catch (_e) {
      el.textContent = FALLBACK_ISS_CREW.join(' · ');
    }
  }

  setInterval(mountIssIntoDock, 1500);
  setTimeout(mountIssIntoDock, 400);
})();
// === [END: ISS_CREW_AND_DOCK_REV1266] ===

// === [START: ISS_UNIFIED_REV1270] ===
(function installUnifiedIssEngineRev1270() {
  const ISS_GP_URL = 'https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=json';
  const ISS_WTIA_URL = 'https://api.wheretheiss.at/v1/satellites/25544';
  const ISS_CACHE_KEY = 'globes_iss_gp_cache_v1';

  const MU = 398600.4418;
  const RE = 6378.137;
  const J2 = 1.08262668e-3;
  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;

  const FALLBACK_ISS_GP = {
    OBJECT_NAME: 'ISS (ZARYA)',
    OBJECT_ID: '1998-067A',
    NORAD_CAT_ID: 25544,
    EPOCH: '2026-11-27T12:00:00.000000',
    MEAN_MOTION: 15.4981,
    ECCENTRICITY: 0.00062,
    INCLINATION: 51.6416,
    RA_OF_ASC_NODE: 215.4,
    ARG_OF_PERICENTER: 92.1,
    MEAN_ANOMALY: 268.0,
    BSTAR: 0.00014,
    REV_AT_EPOCH: 54120,
  };

  let activeIssGp = { ...FALLBACK_ISS_GP };
  try {
    const cached = JSON.parse(localStorage.getItem(ISS_CACHE_KEY) || 'null');
    if (cached && cached.MEAN_MOTION) activeIssGp = cached;
  } catch (_e) {}

  let lastWtiaPos = null;
  let lastWtiaFetchMs = 0;
  let lastGpFetchMs = 0;
  let userClosedIssHud = false;
  let lastLsTextSnapshot = '';
  let lastLsChangeMs = Date.now();
  let lastLsReconnectAttemptMs = 0;

  // CSS rules: hard-suppress duplicate #selected-card (0ms flash) and pin #iss-telemetry-hud solidly open
  if (!document.getElementById('iss-unified-rev1270-style')) {
    const st = document.createElement('style');
    st.id = 'iss-unified-rev1270-style';
    st.textContent = `
      #selected-card.iss-suppressed-rev1270 {
        display: none !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }
      #iss-telemetry-hud.iss-pinned-visible-rev1270 {
        display: flex !important;
      }
    `;
    document.head.appendChild(st);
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

  function propagateIssGp(gp, timeMs) {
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
    const velKmh = velKmS * 3600;

    const sun = getSunEciUnit(jd);
    const proj = xEci * sun.x + yEci * sun.y + zEci * sun.z;
    const perpSq = Math.max(0, r * r - proj * proj);
    const inEclipse = proj < 0 && Math.sqrt(perpSq) < RE;

    return {
      lat,
      lon,
      altKm,
      velKmS,
      velKmh,
      visibility: inEclipse ? 'ECLIPSED' : 'DAYLIGHT',
      timestampMs: timeMs,
      source: 'GP-LIVE',
    };
  }

  async function fetchIssCelesTrakGp() {
    try {
      const resp = await fetch(ISS_GP_URL, { cache: 'no-store' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const arr = await resp.json();
      if (Array.isArray(arr) && arr[0] && arr[0].MEAN_MOTION) {
        activeIssGp = arr[0];
        lastGpFetchMs = Date.now();
        try { localStorage.setItem(ISS_CACHE_KEY, JSON.stringify(activeIssGp)); } catch (_e) {}
      }
    } catch (_e) {}
  }

  async function fetchIssWhereTheIssAt() {
    try {
      const resp = await fetch(ISS_WTIA_URL, { cache: 'no-store' });
      if (!resp.ok) return;
      const d = await resp.json();
      if (Number.isFinite(d.latitude) && Number.isFinite(d.longitude)) {
        lastWtiaFetchMs = Date.now();
        lastWtiaPos = {
          lat: Number(d.latitude),
          lon: Number(d.longitude),
          altKm: Number(d.altitude || 408),
          velKmh: Number(d.velocity || 27600),
          velKmS: Number(d.velocity || 27600) / 3600,
          visibility: String(d.visibility || 'daylight').toUpperCase(),
          timestampMs: lastWtiaFetchMs,
          source: 'WTIA-LIVE',
        };
      }
    } catch (_e) {}
  }

  function computeLiveIssOrbit() {
    const now = Date.now();
    // Prefer fresh wheretheiss.at sample (< 18s old) when available, otherwise use smooth 1s J2 GP propagation
    if (lastWtiaPos && (now - lastWtiaFetchMs) < 18000) {
      const prop = propagateIssGp(activeIssGp, now);
      if (prop && lastGpFetchMs > 0) return prop;
      return { ...lastWtiaPos, timestampMs: now };
    }
    return propagateIssGp(activeIssGp, now) || lastWtiaPos;
  }

  function isIssLayerActive() {
    if (window.__ISS_ENGINE_BRIDGE && typeof window.__ISS_ENGINE_BRIDGE.isEnabled === 'function') {
      if (window.__ISS_ENGINE_BRIDGE.isEnabled()) return true;
    }
    const btn = document.getElementById('btn-iss-track');
    if (btn && Array.from(btn.classList).some((c) => /active/i.test(c))) return true;
    // Also detect active ISS row in Earth Map Data ledger
    const adl = document.querySelector('#active-data-ledger .adl-body');
    if (adl && /ISS Live Orbit|NORAD 25544/i.test(adl.textContent || '')) return true;
    return false;
  }

  function centerOnIss(zoomIn = false) {
    const pos = window.__ISS_LIVE_STATE || computeLiveIssOrbit();
    if (pos && typeof window.__globesCenterEarthOn === 'function') {
      window.__globesCenterEarthOn(pos.lat, pos.lon, zoomIn ? 85.0 : null);
    }
  }

  function updateIssTrackButtonUi() {
    const trackBtn = document.getElementById('iss-btn-track');
    if (!trackBtn) return;
    const isOn = typeof window.__getSpacecraftTracking === 'function' && window.__getSpacecraftTracking() === 'ISS';
    trackBtn.style.background = isOn ? 'rgba(16,185,129,0.35)' : 'rgba(30,41,59,0.88)';
    trackBtn.style.borderColor = isOn ? '#34d399' : 'rgba(56,189,248,0.6)';
    trackBtn.style.color = isOn ? '#a7f3d0' : '#bae6fd';
  }

  function syncSelectedCardSuppression() {
    const selCard = document.getElementById('selected-card');
    const cardName = document.getElementById('card-name');
    if (!selCard || !cardName) return;
    const isIssCard = /ISS\s*\(NA1SS|RS0ISS|NORAD\s*25544|Live Orbital Telemetry & ARISS/i.test(cardName.textContent || '');
    const active = isIssLayerActive();
    const shouldSuppress = isIssCard && active && !userClosedIssHud;
    selCard.classList.toggle('iss-suppressed-rev1270', shouldSuppress);
    if (shouldSuppress && window.__ISS_ENGINE_BRIDGE) {
      window.__ISS_ENGINE_BRIDGE.clearSelectedIssCard();
    }
  }

  function checkLightstreamerWatchdog(issCard) {
    const now = Date.now();
    // Monitor telemetry values (exclude our orbital cell) to detect frozen Lightstreamer feed
    const vals = Array.from(issCard.querySelectorAll('.iss-val'))
      .filter((el) => !el.closest('#iss-orb-unified-cell') && !el.closest('#iss-rf-unified-cell') && !el.closest('#iss-crew-cell'))
      .map((el) => el.textContent.trim())
      .join('|');
    if (vals && vals !== lastLsTextSnapshot) {
      lastLsTextSnapshot = vals;
      lastLsChangeMs = now;
    }
    const staleMs = now - lastLsChangeMs;
    if (staleMs > 45000 && (now - lastLsReconnectAttemptMs) > 45000) {
      lastLsReconnectAttemptMs = now;
      if (typeof window.__ISS_LS_RECONNECT === 'function') {
        console.log('[ISS WATCHDOG REV 12.70] Lightstreamer feed stale (>45s), reconnecting...');
        window.__ISS_LS_RECONNECT();
      }
    }
  }

  function tickIssUnified() {
    const issCard = document.getElementById('iss-telemetry-hud');
    const active = isIssLayerActive();

    // Always propagate & push live 1s ISS orbit while ISS layer is active
    if (active) {
      const livePos = computeLiveIssOrbit();
      if (livePos) {
        window.__ISS_LIVE_STATE = livePos;
        window.__ISS_LAST_UPDATE_MS = livePos.timestampMs;
        if (window.__ISS_ENGINE_BRIDGE) {
          window.__ISS_ENGINE_BRIDGE.pushLiveOrbit(livePos);
        }
      }
    }

    if (!issCard) return;

    if (!active) {
      userClosedIssHud = false;
      if (typeof window.__getSpacecraftTracking === 'function' && window.__getSpacecraftTracking() === 'ISS') {
        window.__setSpacecraftTracking(null);
      }
      issCard.classList.remove('iss-pinned-visible-rev1270');
      issCard.style.display = 'none';
      syncSelectedCardSuppression();
      return;
    }

    // Keep #iss-telemetry-hud solidly visible (zero 4-second flashing)
    if (!userClosedIssHud) {
      issCard.classList.add('iss-pinned-visible-rev1270');
    } else {
      issCard.classList.remove('iss-pinned-visible-rev1270');
      issCard.style.display = 'none';
    }

    // Header buttons: Center, Track, Refresh, Close
    const head = issCard.querySelector('.iss-head') || issCard.firstElementChild;
    const closeBtn = head ? head.querySelector('button:last-child') : null;
    if (closeBtn && !closeBtn.dataset.rev1270Bound) {
      closeBtn.dataset.rev1270Bound = '1';
      closeBtn.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        userClosedIssHud = true;
        if (typeof window.__getSpacecraftTracking === 'function' && window.__getSpacecraftTracking() === 'ISS') {
          window.__setSpacecraftTracking(null);
        }
        issCard.classList.remove('iss-pinned-visible-rev1270');
        issCard.style.display = 'none';
        syncSelectedCardSuppression();
      });
    }

    if (head && !document.getElementById('iss-btn-center')) {
      const btnWrap = document.createElement('div');
      btnWrap.style.cssText = 'display:flex; gap:4px; align-items:center; margin-left:auto;';
      btnWrap.innerHTML = `
        <button id="iss-btn-center" style="padding:2px 6px;border-radius:5px;font-size:8.8px;font-weight:700;border:1px solid rgba(56,189,248,0.6);background:rgba(30,41,59,0.88);color:#bae6fd;cursor:pointer;font-family:inherit;" title="Center Earth globe on ISS now">🎯 Center</button>
        <button id="iss-btn-track" style="padding:2px 6px;border-radius:5px;font-size:8.8px;font-weight:700;border:1px solid rgba(56,189,248,0.6);background:rgba(30,41,59,0.88);color:#bae6fd;cursor:pointer;font-family:inherit;" title="Continuously track ISS across Earth">🔒 Track</button>
        <button id="iss-btn-resync" style="padding:2px 5px;border-radius:5px;font-size:8.8px;font-weight:700;border:1px solid rgba(56,189,248,0.45);background:rgba(30,41,59,0.88);color:#7dd3fc;cursor:pointer;font-family:inherit;" title="Reconnect NASA Lightstreamer & refresh ISS GP elements">🔄</button>
      `;
      if (closeBtn) head.insertBefore(btnWrap, closeBtn);
      else head.appendChild(btnWrap);

      document.getElementById('iss-btn-center')?.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (typeof window.__setSpacecraftTracking === 'function' && window.__getSpacecraftTracking() === 'TIANGONG') {
          window.__setSpacecraftTracking(null);
        }
        centerOnIss(true);
      });
      document.getElementById('iss-btn-track')?.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        const cur = typeof window.__getSpacecraftTracking === 'function' ? window.__getSpacecraftTracking() : null;
        const next = cur === 'ISS' ? null : 'ISS';
        if (typeof window.__setSpacecraftTracking === 'function') window.__setSpacecraftTracking(next);
        if (next === 'ISS') centerOnIss(true);
        updateIssTrackButtonUi();
        syncSelectedCardSuppression();
      });
      document.getElementById('iss-btn-resync')?.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        fetchIssCelesTrakGp();
        fetchIssWhereTheIssAt();
        if (typeof window.__ISS_LS_RECONNECT === 'function') window.__ISS_LS_RECONNECT();
      });
    }

    // Unified Orbital + ARISS RF cells
    const grid = issCard.querySelector('.iss-grid') || issCard;
    if (grid && !document.getElementById('iss-orb-unified-cell')) {
      const orbCell = document.createElement('div');
      orbCell.id = 'iss-orb-unified-cell';
      orbCell.style.cssText = 'grid-column: span 2; background:rgba(15,23,42,0.78); border:1px solid rgba(56,189,248,0.22); border-radius:6px; padding:4px 6px;';
      orbCell.innerHTML = `
        <div style="font-size:8px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.04em;">Live Orbit (NORAD 25544 · 51.6° Incl)</div>
        <div id="iss-orb-unified-val" style="font-size:9.3px;font-weight:700;color:#38bdf8;margin-top:1px;">Syncing orbital position...</div>
      `;
      const rfCell = document.createElement('div');
      rfCell.id = 'iss-rf-unified-cell';
      rfCell.style.cssText = 'grid-column: span 2; background:rgba(15,23,42,0.78); border:1px solid rgba(56,189,248,0.22); border-radius:6px; padding:4px 6px;';
      rfCell.innerHTML = `
        <div style="font-size:8px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.04em;">ARISS VHF/UHF &amp; Telemetry Frequencies</div>
        <div style="font-size:8.9px;font-weight:600;color:#67e8f9;line-height:1.3;margin-top:1px;">
          Voice/SSTV: 145.800 MHz · APRS: 145.825 MHz<br/>
          Cross-Band Rptr: 437.800 MHz (Up 145.990 PL 67.0)
        </div>
      `;
      grid.prepend(rfCell);
      grid.prepend(orbCell);
    }

    // Update orbital readout & continuous tracking
    const pos = window.__ISS_LIVE_STATE;
    const orbEl = document.getElementById('iss-orb-unified-val');
    if (pos && orbEl) {
      const ns = pos.lat >= 0 ? 'N' : 'S';
      const ew = pos.lon >= 0 ? 'E' : 'W';
      orbEl.textContent = `${Math.abs(pos.lat).toFixed(2)}°${ns} ${Math.abs(pos.lon).toFixed(2)}°${ew} · ${pos.altKm.toFixed(1)} km · ${Math.round(pos.velKmh).toLocaleString()} km/h · ${pos.visibility}`;
      if (typeof window.__getSpacecraftTracking === 'function' && window.__getSpacecraftTracking() === 'ISS') {
        centerOnIss(false);
      }
    }

    checkLightstreamerWatchdog(issCard);
    updateIssTrackButtonUi();
    syncSelectedCardSuppression();
  }

  window.addEventListener('globes:spacecraft-track-changed', updateIssTrackButtonUi);

  // Instant 0ms suppression if anything tries to open #selected-card for ISS
  const selCard = document.getElementById('selected-card');
  if (selCard) {
    new MutationObserver(() => syncSelectedCardSuppression()).observe(selCard, {
      attributes: true,
      childList: true,
      subtree: true,
    });
  }

  document.getElementById('btn-iss-track')?.addEventListener('click', () => {
    userClosedIssHud = false;
    setTimeout(tickIssUnified, 60);
  });

  fetchIssCelesTrakGp();
  fetchIssWhereTheIssAt();
  setInterval(fetchIssCelesTrakGp, 30 * 60 * 1000);
  setInterval(fetchIssWhereTheIssAt, 15 * 1000);
  setInterval(tickIssUnified, 1000);
  setTimeout(tickIssUnified, 300);
})();
// === [END: ISS_UNIFIED_REV1270] ===
