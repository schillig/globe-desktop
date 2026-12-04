/**
 * @file mars_weather_engine.js
 * @module MarsWeatherEngine
 * @description
 * Live Mars Surface Meteorology HUD Engine (`#mars-weather-hud`, Curiosity REMS / Gale Crater).
 *
 * Responsibilities:
 * 1. Fetches NASA MSL Curiosity REMS weather bulletins (`mars.nasa.gov/rss/api/`) with local
 *    `localStorage` fallback caching (`globes_mars_rems_weather_v1`).
 * 2. Displays latest Sol, diurnal High/Low air temperatures (°F / °C), surface pressure (Pa / mbar),
 *    UV/sky opacity, and areocentric solar longitude (`Ls`) exclusively when viewing `MARS`.
 */

const NASA_MSL_WEATHER_URL = 'https://mars.nasa.gov/rss/api/?feed=weather&category=msl&feedtype=json';
const CACHE_KEY = 'globes_mars_rems_weather_v1';

function cToF(c) {
  const n = Number(c);
  if (!Number.isFinite(n)) return null;
  return (n * 9.0) / 5.0 + 32.0;
}

function fmtTemp(cVal) {
  const c = Number(cVal);
  if (!Number.isFinite(c)) return '--';
  const f = cToF(c);
  return `${Math.round(f)}°F <span style="color:#94a3b8;font-weight:500;">(${Math.round(c)}°C)</span>`;
}

function fmtPressure(paVal) {
  const pa = Number(paVal);
  if (!Number.isFinite(pa)) return '--';
  return `${Math.round(pa)} Pa <span style="color:#94a3b8;font-weight:500;">(${(pa / 100).toFixed(2)} mbar)</span>`;
}

function pickLatestSol(payload) {
  const arr = Array.isArray(payload?.soles) ? payload.soles : [];
  for (let i = 0; i < arr.length; i++) {
    const s = arr[i];
    if (s && s.sol && (s.max_temp !== '--' || s.min_temp !== '--' || s.pressure !== '--')) {
      return s;
    }
  }
  return arr[0] || null;
}

export function initMarsWeatherEngine() {
  if (window.__MARS_WEATHER_ENGINE_INIT) return;
  window.__MARS_WEATHER_ENGINE_INIT = true;

  // Inject compact Mars Weather HUD styles
  if (!document.getElementById('mars-weather-hud-style')) {
    const st = document.createElement('style');
    st.id = 'mars-weather-hud-style';
    st.textContent = `
      #mars-weather-hud {
        position: fixed;
        right: 12px;
        bottom: 44px;
        z-index: 62;
        width: 288px;
        display: none;
        flex-direction: column;
        gap: 6px;
        padding: 9px 11px;
        border-radius: 10px;
        background: rgba(12, 16, 28, 0.90);
        backdrop-filter: blur(10px);
        border: 1px solid rgba(251, 146, 60, 0.55);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.72);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        color: #f8fafc;
        pointer-events: auto;
      }
      .mwx-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        border-bottom: 1px solid rgba(251, 146, 60, 0.25);
        padding-bottom: 5px;
      }
      .mwx-title {
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.04em;
        color: #fdba74;
      }
      .mwx-btn {
        padding: 1px 6px;
        border-radius: 5px;
        border: 1px solid rgba(251, 146, 60, 0.45);
        background: rgba(30, 41, 59, 0.8);
        color: #fed7aa;
        font-size: 10px;
        font-weight: 700;
        cursor: pointer;
        font-family: inherit;
      }
      .mwx-btn:hover { background: rgba(251, 146, 60, 0.25); color: #ffffff; }
      .mwx-sol-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        font-size: 11px;
      }
      .mwx-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 5px 8px;
        font-size: 10.5px;
      }
      .mwx-cell {
        background: rgba(15, 23, 42, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.16);
        border-radius: 6px;
        padding: 4px 6px;
      }
      .mwx-lbl {
        font-size: 8.5px;
        color: #94a3b8;
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
      .mwx-val {
        font-size: 11px;
        font-weight: 700;
        color: #f8fafc;
        margin-top: 1px;
      }
      .mwx-foot {
        display: flex;
        justify-content: space-between;
        font-size: 9px;
        color: #94a3b8;
      }
    `;
    document.head.appendChild(st);
  }

  const card = document.createElement('div');
  card.id = 'mars-weather-hud';
  card.innerHTML = `
    <div class="mwx-head">
      <span class="mwx-title">🔴 GALE CRATER — CURIOSITY REMS</span>
      <button id="mwx-refresh" class="mwx-btn" title="Refresh NASA MSL Weather Feed">↻</button>
    </div>
    <div class="mwx-sol-row">
      <span id="mwx-sol" style="font-weight:800; color:#fde047;">Sol --</span>
      <span id="mwx-date" style="color:#cbd5e1; font-size:10px;">Loading NASA feed…</span>
    </div>
    <div class="mwx-grid">
      <div class="mwx-cell">
        <div class="mwx-lbl">High Temp</div>
        <div id="mwx-high" class="mwx-val" style="color:#fb923c;">--</div>
      </div>
      <div class="mwx-cell">
        <div class="mwx-lbl">Low Temp</div>
        <div id="mwx-low" class="mwx-val" style="color:#38bdf8;">--</div>
      </div>
      <div class="mwx-cell" style="grid-column: span 2;">
        <div class="mwx-lbl">Atmospheric Pressure</div>
        <div id="mwx-press" class="mwx-val">--</div>
      </div>
    </div>
    <div class="mwx-foot">
      <span id="mwx-sky">Sky: --</span>
      <span id="mwx-ls">Ls: --</span>
    </div>
  `;
  document.body.appendChild(card);

  let lastFetchMs = 0;
  let inFlight = false;

  function renderSol(solObj, fromCache = false) {
    if (!solObj) return;
    window.__MARS_REMS_LATEST = solObj;
    const solEl = document.getElementById('mwx-sol');
    const dateEl = document.getElementById('mwx-date');
    const hiEl = document.getElementById('mwx-high');
    const loEl = document.getElementById('mwx-low');
    const prEl = document.getElementById('mwx-press');
    const skyEl = document.getElementById('mwx-sky');
    const lsEl = document.getElementById('mwx-ls');

    if (solEl) solEl.textContent = `Sol ${solObj.sol || '--'}`;
    if (dateEl) dateEl.textContent = `${solObj.terrestrial_date || '--'}${fromCache ? ' (cached)' : ''}`;
    if (hiEl) hiEl.innerHTML = fmtTemp(solObj.max_temp);
    if (loEl) loEl.innerHTML = fmtTemp(solObj.min_temp);
    if (prEl) prEl.innerHTML = fmtPressure(solObj.pressure);
    if (skyEl) skyEl.textContent = `Sky: ${solObj.atmo_opacity || 'Sunny'}${solObj.local_uv_irradiance_index ? ` • UV: ${solObj.local_uv_irradiance_index}` : ''}`;
    if (lsEl) lsEl.textContent = `Ls: ${solObj.ls ?? '--'}°`;
  }

  // Hydrate immediately from local cache if available
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (cached && cached.sol) renderSol(cached, true);
  } catch (_e) {}

  async function fetchMarsWeather(force = false) {
    if (inFlight) return;
    const now = Date.now();
    if (!force && lastFetchMs && now - lastFetchMs < 15 * 60 * 1000) return;
    inFlight = true;
    try {
      let data = null;
      if (window.electronAPI && typeof window.electronAPI.fetchMarsWeather === 'function') {
        data = await window.electronAPI.fetchMarsWeather();
      } else {
        const resp = await fetch(NASA_MSL_WEATHER_URL, { cache: 'no-store' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        data = await resp.json();
      }
      const latest = pickLatestSol(data);
      if (latest) {
        lastFetchMs = Date.now();
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(latest)); } catch (_e) {}
        renderSol(latest, false);
        console.log('[MARS WEATHER] Updated Curiosity REMS Sol', latest.sol, latest.terrestrial_date);
      }
    } catch (err) {
      console.warn('[MARS WEATHER] Feed fetch failed (keeping cache if present):', err?.message || err);
      const dateEl = document.getElementById('mwx-date');
      if (dateEl && !window.__MARS_REMS_LATEST) dateEl.textContent = 'NASA feed offline';
    } finally {
      inFlight = false;
    }
  }

  document.getElementById('mwx-refresh')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const dateEl = document.getElementById('mwx-date');
    if (dateEl) dateEl.textContent = 'Refreshing…';
    fetchMarsWeather(true);
  });

  function isMarsFocus() {
    const nav = window.__SPACE_NAV || window.__SPACE_NAVIGATOR;
    if (!nav || (typeof nav.isActive === 'function' && !nav.isActive())) return false;
    const fid = String(nav.getFocusId?.() || '').toLowerCase();
    return fid === 'mars' || fid === 'phobos' || fid === 'deimos';
  }

  setInterval(() => {
    const show = isMarsFocus();
    card.style.display = show ? 'flex' : 'none';
    if (show && (!lastFetchMs || Date.now() - lastFetchMs > 30 * 60 * 1000)) {
      fetchMarsWeather(false);
    }
  }, 400);
}
