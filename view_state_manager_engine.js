/**
 * @file view_state_manager_engine.js
 * @module ViewStateManagerEngine
 * @description
 * Per-View Configuration Persistence & Live Network Stream Lifecycle Governor.
 *
 * Responsibilities:
 * 1. Suspends view-specific network streams, WebSockets (e.g. ISS Lightstreamer, Blitzortung),
 *    and Earth-only DOM overlays immediately upon leaving a view so background contexts consume
 *    zero bandwidth or GPU budget, while snapshotting exact session state for seamless resumption.
 * 2. Protects `<canvas>` elements (such as `#am-labels-canvas`) from wildcard DOM hide rules.
 * 3. Provides `Save View` (`localStorage` startup persistence per `data-ui-context`) and
 *    `Global Reset` across all toolbars and `window.__VIEW_STATE_MANAGER`.
 */

const STORAGE_KEY = 'globes_saved_view_configs_v1';

// Earth toggleable streaming/overlay layers (suspended on exit, resumed on return)
const EARTH_STREAM_TOGGLE_IDS = [
  // Weather & Atmosphere
  'btn-radar-nexrad', 'btn-radar-global', 'btn-nws-alerts', 'btn-usgs-quakes',
  'btn-wx-clouds', 'btn-wx-temps', 'btn-wx-wind', 'btn-wx-vortex',
  'btn-wx-jetstream', 'btn-wx-fronts', 'btn-wx-ocean', 'btn-wx-sst', 'btn-wx-enso',
  'btn-wx-500hpa', 'btn-wx-mslp', 'btn-wx-llj850', 'btn-wx-ivt',
  'btn-wx-mrms', 'btn-wx-glm', 'btn-wx-lightning', 'btn-wx-conv', 'btn-wx-spc', 'btn-wx-tropical',
  'btn-wx-flooding', 'btn-wx-auroras',
  // Overlays, Maritime & Spacecraft
  'btn-overlay-infra', 'btn-telecom-cables', 'btn-military-conflicts',
  'btn-traffic-master', 'btn-traffic-flow', 'btn-traffic-ohgo-incidents', 'btn-traffic-ohgo-cameras',
  'btn-iss-track', 'btn-tiangong-telemetry-toggle', 'btn-shipping-ais', 'btn-cyber-attacks',
  'btn-track-starlink', 'btn-track-csshq', 'btn-track-noaa-wx',
  // Radio & VHF/UHF
  'btn-hf-sites', 'btn-ubersdr', 'btn-hf-onair', 'btn-lw-towers',
  'btn-am-towers', 'btn-tis-am', 'btn-fm-towers', 'btn-tv-towers', 'btn-swpc-muf',
  'btn-nwr', 'btn-ham', 'btn-uls-pw', 'btn-uls-ig', 'btn-retail',
  'btn-airband', 'btn-adsb', 'btn-uls-mw',
  // US Census
  'btn-cen-places', 'btn-cen-twp', 'btn-cen-cnty', 'btn-cen-tracts',
];

// Earth static display preference toggles
const EARTH_PREF_TOGGLE_IDS = [
  'btn-terminator', 'btn-night-tint', 'btn-osm-3d', 'btn-am-all-labels',
  'btn-am-calls', 'btn-cen-bounds', 'btn-lunar-orbit-ring',
];

const EARTH_BASE_MAP_IDS = [
  'btn-map-osm', 'btn-map-sat', 'btn-map-topo', 'btn-map-usgs', 'btn-map-night',
];

const EARTH_INPUT_IDS = [
  'slider-radar-opacity', 'slider-scanner-radius', 'slider-airport-density',
  'slider-nws-alert-intensity', 'slider-kc2g-3d-opacity',
  'input-hf-min', 'input-hf-max', 'input-am-min', 'input-am-max',
  'input-fm-min', 'input-fm-max',
];

// Space view cycling buttons (saved by exact label text)
const SPACE_CYCLE_BTN_IDS = [
  'btn-space-scale-mode', 'btn-space-lighting', 'btn-space-time-speed',
  'btn-space-sun-map', 'btn-space-mercury-map', 'btn-space-venus-map',
  'btn-space-mars-map', 'btn-space-ceres-map', 'btn-space-jupiter-map',
  'btn-space-jupiter-moons', 'btn-space-saturn-map', 'btn-space-saturn-moons',
  'btn-space-uranus-map', 'btn-space-uranus-moons', 'btn-space-neptune-map',
  'btn-space-neptune-moons',
];

const SPACE_BOOL_BTN_IDS = [
  'btn-space-orbits', 'btn-space-belts', 'btn-space-time-play',
];

const EARTH_ONLY_DOM_IDS = [
  'ocean-currents-pill', 'jet-stream-pill', 'synoptic-dynamics-pill',
  'severe-tropical-pill', 'flooding-status-pill', 'aurora-status-pill',
  'traffic-status-pill', 'cyber-attacks-pill', 'shipping-status-pill', 'sat-tracking-status-pill', 'enso-status-card', 'kc2g-map-card',
  'nws-alert-full-card', 'tiangong-2d-label', 'spacecraft-telemetry-dock',
  'polar-vortex-pill', 'polar-vortex-track-pill', 'polar-vortex-hud',
  'cloud-status-pill',
];

// URL matchers for view-owned external data streams
const EARTH_STREAM_URL_RE =
  /rainviewer\.com|mesonet\.agron\.iastate\.edu|api\.weather\.gov|water\.noaa\.gov|weatherradio\.org|digitraffic\.fi|openwaters\.io|kystdatahuset\.kystverket\.no|tle\.ivanstanojevic\.me|db\.satnogs\.org|feodotracker\.abuse\.ch|sslbl\.abuse\.ch|isc\.sans\.edu|blocklist\.de|emergingthreats\.net|cinsscore\.com|ip-api\.com|api\.tomtom\.com|publicapi\.ohgo\.com|earthquake\.usgs\.gov|aviationweather\.gov|open-meteo\.com|spc\.noaa\.gov|nhc\.noaa\.gov|mrms|tile\.openstreetmap\.org|arcgisonline\.com|opentopomap\.org|basemap\.nationalmap\.gov|gibs\.earthdata\.nasa\.gov|celestrak\.org|wheretheiss\.at|people-in-space\.json|submarinecablemap\.com|gdeltproject\.org|opensky-network\.org|adsb|prop\.kc2g\.com|tigerweb\.geo\.census\.gov|odin\.ornl\.gov|ovation|planetary_k|lightstreamer\.com|kiwisdr|ubersdr|blitzortung/i;

const SUN_STREAM_URL_RE =
  /sdo\.gsfc\.nasa\.gov|soho\.nascom\.nasa\.gov|helioviewer\.org|solar_regions|sunspot/i;

const MARS_STREAM_URL_RE =
  /insight_weather|mars\.nasa\.gov\/rss\/api|mars.*weather/i;

function getActiveViewContext() {
  return String(document.body?.dataset?.uiContext || 'OVERVIEW_250AU').toUpperCase();
}

function isToggleButtonOn(btn) {
  if (!btn) return false;
  if (btn.id === 'btn-hud-labels-toggle' || btn.id === 'btn-space-labels-toggle') {
    return btn.classList.contains('btn-labels-on');
  }
  for (const cls of btn.classList) {
    if (/active$/i.test(cls)) return true;
  }
  return false;
}

function setToggleButtonState(btn, desiredOn) {
  if (!btn) return;
  const curOn = isToggleButtonOn(btn);
  if (curOn !== Boolean(desiredOn)) {
    btn.click();
  }
}

function loadAllSavedConfigs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return (parsed && typeof parsed === 'object') ? parsed : {};
  } catch (_e) {
    return {};
  }
}

function writeAllSavedConfigs(obj) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
  } catch (err) {
    console.warn('[VIEW STATE] Failed to persist saved configs:', err);
  }
}

export function initViewStateManagerEngine() {
  if (window.__VIEW_STATE_MANAGER_INIT) return;
  window.__VIEW_STATE_MANAGER_INIT = true;

  const sessionViewStates = Object.create(null);
  const visitedViewsThisSession = new Set();
  const trackedWebSockets = new Set();

  let currentView = getActiveViewContext();
  let isTransitioning = false;
  let blockedStreamsCount = 0;
  let lastBlockedUrl = '';

  function notifyMainProcessView(viewName) {
    try {
      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.setActiveViewContext === 'function') {
        window.globeDesktopAPI.setActiveViewContext(viewName);
      }
    } catch (_e) {}
  }
  // __NOTIFY_MAIN_VIEW_REV1275
  window.__GLOBES_ACTIVE_VIEW_CONTEXT = currentView;
  notifyMainProcessView(currentView);
  window.__isViewActive = (viewName) => getActiveViewContext() === String(viewName || '').toUpperCase();

  // =========================================================================
  // 1. Network & WebSocket Stream Gate (Stops background polls for inactive views)
  // =========================================================================
  if (typeof window.fetch === 'function' && !window.fetch.__viewStateWrapped) {
    const nativeFetch = window.fetch.bind(window);
    const gatedFetch = function viewGatedFetch(input, init) {
      const url = typeof input === 'string' ? input : String(input?.url || '');
      const isExternal = /^https?:\/\//i.test(url) && !/^https?:\/\/(localhost|127\.0\.0\.1)\b/i.test(url);

      if (isExternal) {
        const active = getActiveViewContext();
        let ownerView = null;
        if (SUN_STREAM_URL_RE.test(url)) ownerView = 'SUN';
        else if (MARS_STREAM_URL_RE.test(url)) ownerView = 'MARS';
        else if (EARTH_STREAM_URL_RE.test(url)) ownerView = 'EARTH';

        if (ownerView && ownerView !== active) {
          blockedStreamsCount++;
          lastBlockedUrl = url.slice(0, 140);
          updateDiag();
          const err = new DOMException(`Paused ${ownerView} stream while in ${active} view`, 'AbortError');
          err.isViewStreamPaused = true;
          return Promise.reject(err);
        }
      }
      return nativeFetch(input, init);
    };
    gatedFetch.__viewStateWrapped = true;
    window.fetch = gatedFetch;
  }

  if (typeof window.WebSocket === 'function' && !window.WebSocket.__viewStateWrapped) {
    const NativeWS = window.WebSocket;
    function TrackedWebSocket(url, protocols) {
      const ws = protocols !== undefined ? new NativeWS(url, protocols) : new NativeWS(url);
      ws.__ownerView = getActiveViewContext();
      trackedWebSockets.add(ws);
      ws.addEventListener('close', () => trackedWebSockets.delete(ws));
      return ws;
    }
    TrackedWebSocket.prototype = NativeWS.prototype;
    TrackedWebSocket.CONNECTING = NativeWS.CONNECTING;
    TrackedWebSocket.OPEN = NativeWS.OPEN;
    TrackedWebSocket.CLOSING = NativeWS.CLOSING;
    TrackedWebSocket.CLOSED = NativeWS.CLOSED;
    TrackedWebSocket.__viewStateWrapped = true;
    window.WebSocket = TrackedWebSocket;
  }

  function closeStreamsForView(viewName) {
    const target = String(viewName || '').toUpperCase();
    for (const ws of Array.from(trackedWebSockets)) {
      if (ws.__ownerView === target && (ws.readyState === 0 || ws.readyState === 1)) {
        try { ws.close(1000, `Paused leaving ${target}`); } catch (_e) {}
      }
    }
    if (target === 'EARTH') {
      try {
        if (window.__ISS_LS_CLIENT && typeof window.__ISS_LS_CLIENT.disconnect === 'function') {
          window.__ISS_LS_CLIENT.disconnect();
          window.__ISS_STREAM_PAUSED_BY_VIEW = true;
        }
      } catch (_e) {}
    }
  }

  // =========================================================================
  // 2. Snapshot & Restore Configuration per View
  // =========================================================================
  function captureViewState(viewName) {
    const view = String(viewName || getActiveViewContext()).toUpperCase();
    const savedAt = new Date().toISOString();

    const labelsBtn = document.getElementById('btn-hud-labels-toggle') || document.getElementById('btn-space-labels-toggle');
    const labelsOn = labelsBtn ? labelsBtn.classList.contains('btn-labels-on') : true;

    if (view === 'EARTH') {
      const streamToggles = {};
      for (const id of EARTH_STREAM_TOGGLE_IDS) {
        const el = document.getElementById(id);
        if (el) streamToggles[id] = isToggleButtonOn(el);
      }
      const prefToggles = {};
      for (const id of EARTH_PREF_TOGGLE_IDS) {
        const el = document.getElementById(id);
        if (el) prefToggles[id] = isToggleButtonOn(el);
      }
      let activeBaseMap = 'btn-map-osm';
      for (const id of EARTH_BASE_MAP_IDS) {
        const el = document.getElementById(id);
        if (el && isToggleButtonOn(el)) {
          activeBaseMap = id;
          break;
        }
      }
      const inputs = {};
      for (const id of EARTH_INPUT_IDS) {
        const el = document.getElementById(id);
        if (el) inputs[id] = el.value;
      }
      const hudTabs = {};
      document.querySelectorAll('.hud-menu-tab[data-sec]').forEach((tab) => {
        hudTabs[tab.dataset.sec] = tab.classList.contains('active');
      });
      const hudMinimized = Boolean(document.querySelector('.hud-panel')?.classList.contains('minimized'));
      const activeTrack = typeof window.__getSpacecraftTracking === 'function' ? window.__getSpacecraftTracking() : null;
      const earthCam = typeof window.__getEarthCameraSnapshot === 'function' ? window.__getEarthCameraSnapshot() : null;

      return {
        view, savedAt, labelsOn,
        streamToggles, prefToggles, activeBaseMap,
        inputs, hudTabs, hudMinimized, activeTrack, earthCam,
      };
    }

    // Non-Earth views (SUN, MOON, planets, OVERVIEW_250AU, SPACE_BODY)
    const boolButtons = {};
    for (const id of SPACE_BOOL_BTN_IDS) {
      const el = document.getElementById(id);
      if (el) boolButtons[id] = isToggleButtonOn(el);
    }
    const cycleButtons = {};
    for (const id of SPACE_CYCLE_BTN_IDS) {
      const el = document.getElementById(id);
      if (el && el.style.display !== 'none') {
        cycleButtons[id] = el.textContent.trim();
      }
    }
    const lunarCam = (view === 'MOON' && typeof window.__getLunarCameraSnapshot === 'function')
      ? window.__getLunarCameraSnapshot()
      : null;

    return {
      view, savedAt, labelsOn, boolButtons, cycleButtons, lunarCam,
    };
  }

  function hideEarthOverlayDom() {
    for (const id of EARTH_ONLY_DOM_IDS) {
      const el = document.getElementById(id);
      if (el && el.tagName !== 'CANVAS') el.style.display = 'none';
    }
    // Hide Earth-only floating DOM cards/HUDs while protecting shared overlay canvases
    document.querySelectorAll('[id*="polar-vortex"], [id*="vortex-pill"], [id*="vortex-hud"]').forEach((el) => {
      if (el.tagName === 'CANVAS') return;
      el.style.display = 'none';
    });
  }

  function suspendView(fromView) {
    const view = String(fromView || '').toUpperCase();
    // 1. Capture live configuration before pausing
    const snap = captureViewState(view);
    sessionViewStates[view] = snap;

    // 2. Stop active network streams & WebSockets owned by this view
    closeStreamsForView(view);

    // 3. Deactivate active streaming layers cleanly so zero rendering or polling continues
    window.__VIEW_STATE_SUSPENDING = true;
    try {
      if (view === 'EARTH') {
        if (typeof window.__setSpacecraftTracking === 'function') {
          window.__setSpacecraftTracking(null);
        }
        for (const id of EARTH_STREAM_TOGGLE_IDS) {
          const el = document.getElementById(id);
          if (el && isToggleButtonOn(el)) {
            el.click();
          }
        }
        hideEarthOverlayDom();
        // Force-hide any 3D polar vortex or Earth weather overlays if exposed
        try {
          if (window.__POLAR_VORTEX_GROUP) window.__POLAR_VORTEX_GROUP.visible = false;
          if (window.__POLAR_VORTEX_TRACK_GROUP) window.__POLAR_VORTEX_TRACK_GROUP.visible = false;
        } catch (_e) {}
      } else if (view === 'MARS') {
        const mw = document.getElementById('mars-weather-hud');
        if (mw) mw.style.display = 'none';
      }
    } finally {
      window.__VIEW_STATE_SUSPENDING = false;
    }

    updateDiag();
    console.log(`[VIEW STATE] Paused ${view} streams & saved session config.`, snap);
  }

  function applyViewState(viewName, state, isInitialSavedLoad = false) {
    if (!state) return;
    const view = String(viewName || '').toUpperCase();
    window.__VIEW_STATE_RESTORING = true;
    try {
      // Labels On/Off sync
      if (typeof state.labelsOn === 'boolean') {
        const lBtn = view === 'EARTH'
          ? document.getElementById('btn-hud-labels-toggle')
          : (document.getElementById('btn-space-labels-toggle') || document.getElementById('btn-hud-labels-toggle'));
        if (lBtn) setToggleButtonState(lBtn, state.labelsOn);
      }

      if (view === 'EARTH') {
        // Restore base map
        if (state.activeBaseMap) {
          const bm = document.getElementById(state.activeBaseMap);
          if (bm && !isToggleButtonOn(bm)) bm.click();
        }
        // Restore HUD section tabs
        if (state.hudTabs) {
          document.querySelectorAll('.hud-menu-tab[data-sec]').forEach((tab) => {
            const want = state.hudTabs[tab.dataset.sec];
            if (typeof want === 'boolean' && tab.classList.contains('active') !== want) {
              tab.click();
            }
          });
        }
        // Restore HUD minimized state
        const hudPanel = document.querySelector('.hud-panel');
        if (hudPanel && typeof state.hudMinimized === 'boolean') {
          hudPanel.classList.toggle('minimized', state.hudMinimized);
        }
        // Restore sliders & inputs
        if (state.inputs) {
          for (const [id, val] of Object.entries(state.inputs)) {
            const el = document.getElementById(id);
            if (el && el.value !== String(val)) {
              el.value = String(val);
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
            }
          }
        }
        // Restore Earth display prefs
        if (state.prefToggles) {
          for (const [id, on] of Object.entries(state.prefToggles)) {
            setToggleButtonState(document.getElementById(id), on);
          }
        }
        // Restore Earth streaming layers
        if (state.streamToggles) {
          for (const [id, on] of Object.entries(state.streamToggles)) {
            setToggleButtonState(document.getElementById(id), on);
          }
          // Retry Tiangong button slightly later if dynamically injected
          if (state.streamToggles['btn-tiangong-telemetry-toggle']) {
            setTimeout(() => {
              if (getActiveViewContext() === 'EARTH') {
                setToggleButtonState(document.getElementById('btn-tiangong-telemetry-toggle'), true);
              }
            }, 350);
          }
        }
        // Reconnect ISS Lightstreamer if ISS is active
        if (state.streamToggles && state.streamToggles['btn-iss-track']) {
          setTimeout(() => {
            if (getActiveViewContext() === 'EARTH') {
              try {
                if (window.__ISS_LS_CLIENT && typeof window.__ISS_LS_CLIENT.connect === 'function') {
                  window.__ISS_LS_CLIENT.connect();
                  window.__ISS_STREAM_PAUSED_BY_VIEW = false;
                }
              } catch (_e) {}
            }
          }, 250);
        }
        // Restore spacecraft tracking lock if active
        if (state.activeTrack && typeof window.__setSpacecraftTracking === 'function') {
          setTimeout(() => {
            if (getActiveViewContext() === 'EARTH') {
              window.__setSpacecraftTracking(state.activeTrack);
            }
          }, 400);
        }
        // Restore saved Earth camera position on initial saved startup load
        if (isInitialSavedLoad && state.earthCam && typeof window.__globesCenterEarthOn === 'function') {
          setTimeout(() => {
            if (getActiveViewContext() === 'EARTH') {
              window.__globesCenterEarthOn(state.earthCam.lat, state.earthCam.lon, state.earthCam.altUnits);
            }
          }, 250);
        }
      } else {
        // Non-Earth views
        if (state.boolButtons) {
          for (const [id, on] of Object.entries(state.boolButtons)) {
            setToggleButtonState(document.getElementById(id), on);
          }
        }
        if (state.cycleButtons) {
          for (const [id, targetText] of Object.entries(state.cycleButtons)) {
            const btn = document.getElementById(id);
            if (!btn || btn.style.display === 'none') continue;
            for (let step = 0; step < 8; step++) {
              if (btn.textContent.trim() === targetText) break;
              btn.click();
            }
          }
        }
        if (view === 'MOON' && isInitialSavedLoad && state.lunarCam && typeof window.__setLunarCameraSnapshot === 'function') {
          setTimeout(() => {
            if (getActiveViewContext() === 'MOON') {
              window.__setLunarCameraSnapshot(state.lunarCam);
            }
          }, 200);
        }
      }
    } finally {
      window.__VIEW_STATE_RESTORING = false;
    }
  }

  function resumeView(toView) {
    const view = String(toView || getActiveViewContext()).toUpperCase();
    const savedConfigs = loadAllSavedConfigs();

    if (sessionViewStates[view]) {
      // Returning to a view visited earlier in this session -> restore exact session config
      setTimeout(() => {
        if (getActiveViewContext() === view) {
          applyViewState(view, sessionViewStates[view], false);
        }
      }, 120);
    } else if (savedConfigs[view]) {
      // First entry to this view -> start up with saved configuration
      setTimeout(() => {
        if (getActiveViewContext() === view) {
          applyViewState(view, savedConfigs[view], true);
          showToast(`📂 Loaded saved ${view} view configuration`, '#38bdf8');
        }
      }, 180);
    }
    visitedViewsThisSession.add(view);
    updateSaveButtonBadges();
    updateDiag();
  }

  function handleContextChange(nextViewRaw) {
    const nextView = String(nextViewRaw || getActiveViewContext()).toUpperCase();
    if (nextView === currentView || isTransitioning) return;

    isTransitioning = true;
    const prevView = currentView;
    currentView = nextView;
    window.__GLOBES_ACTIVE_VIEW_CONTEXT = currentView;
    notifyMainProcessView(currentView);

    try {
      suspendView(prevView);
      if (currentView !== 'EARTH') {
        hideEarthOverlayDom();
      }
      resumeView(currentView);
    } finally {
      isTransitioning = false;
    }
  }

  // =========================================================================
  // 3. Save Current View & Global View Reset Actions
  // =========================================================================
  function saveCurrentViewConfig() {
    const view = getActiveViewContext();
    const snap = captureViewState(view);
    const allSaved = loadAllSavedConfigs();
    allSaved[view] = snap;
    writeAllSavedConfigs(allSaved);
    sessionViewStates[view] = snap;

    flashButtons('[data-view-action="save"]', '✅ Saved');
    updateSaveButtonBadges();
    showToast(`💾 Saved ${view} view — will start up with this configuration`, '#4ade80');
    updateDiag();
  }

  function releaseSunLockForOverview() {
    window.__SUN_LOCK_ACTIVE = false;
    window.__OVERVIEW_250AU_ACTIVE = true;
    try {
      if (typeof window.__clearSunAndLunarFocus === 'function') window.__clearSunAndLunarFocus();
      const nav = window.__SPACE_NAVIGATOR || window.__UNIFIED_SPACE_NAV;
      if (nav) {
        if ('focusedBodyId' in nav) nav.focusedBodyId = null;
        if ('selectedBodyId' in nav) nav.selectedBodyId = null;
        if ('mode' in nav) nav.mode = 'OVERVIEW_250AU';
        if ('isOverview250' in nav) nav.isOverview250 = true;
      }
    } catch (_e) {}
    const sunMapBtn = document.getElementById('btn-space-sun-map');
    if (sunMapBtn) sunMapBtn.style.display = 'none';
    const selCard = document.getElementById('selected-card');
    if (selCard) selCard.style.display = 'none';
    document.body.classList.remove('ui-manual-menu');
    document.body.dataset.uiContext = 'OVERVIEW_250AU';
  }

  function globalViewReset() {
    const view = getActiveViewContext();
    // 1. Wipe all persisted saved view configs & session snapshots
    try { localStorage.removeItem(STORAGE_KEY); } catch (_e) {}
    for (const k of Object.keys(sessionViewStates)) delete sessionViewStates[k];

    // 2. Stop all active streams & spacecraft tracking
    closeStreamsForView('EARTH');
    closeStreamsForView(view);
    if (typeof window.__setSpacecraftTracking === 'function') {
      window.__setSpacecraftTracking(null);
    }

    window.__VIEW_STATE_RESTORING = true;
    try {
      // 3. Always turn off any active Earth streaming overlays & hide Earth floating cards
      for (const id of EARTH_STREAM_TOGGLE_IDS) {
        const el = document.getElementById(id);
        if (el && isToggleButtonOn(el)) el.click();
      }
      hideEarthOverlayDom();
      const selCard = document.getElementById('selected-card');
      if (selCard) selCard.style.display = 'none';

      if (view === 'EARTH') {
        // Reset Earth base map, display preferences, sliders, HUD sections & Earth camera
        const osmBtn = document.getElementById('btn-map-osm');
        if (osmBtn && !isToggleButtonOn(osmBtn)) osmBtn.click();

        const earthDefaultPrefs = {
          'btn-terminator': true,
          'btn-night-tint': true,
          'btn-osm-3d': false,
          'btn-am-all-labels': false,
          'btn-am-calls': true,
          'btn-cen-bounds': true,
          'btn-lunar-orbit-ring': true,
        };
        for (const [id, on] of Object.entries(earthDefaultPrefs)) {
          setToggleButtonState(document.getElementById(id), on);
        }

        const defaultInputs = {
          'slider-radar-opacity': '72',
          'slider-scanner-radius': '585',
          'input-hf-min': '0.01',
          'input-hf-max': '30.0',
          'input-am-min': '530',
          'input-am-max': '1710',
          'input-fm-min': '87.9',
          'input-fm-max': '107.9',
        };
        for (const [id, val] of Object.entries(defaultInputs)) {
          const el = document.getElementById(id);
          if (el) {
            el.value = val;
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }

        const defaultTabs = { map: true, wx: true, hf: false, vhf: false, census: false, scanner: true };
        document.querySelectorAll('.hud-menu-tab[data-sec]').forEach((tab) => {
          const want = defaultTabs[tab.dataset.sec];
          if (typeof want === 'boolean' && tab.classList.contains('active') !== want) {
            tab.click();
          }
        });
        document.querySelector('.hud-panel')?.classList.remove('minimized');
        setToggleButtonState(document.getElementById('btn-hud-labels-toggle'), true);
        document.getElementById('btn-reset')?.click();
      } else {
        // Space / Sun / Moon / Overview Reset:
        // First click 250 AU overview, release Sun lock, and force Orbits + Belts/Helio + Labels ON
        releaseSunLockForOverview();
        if (typeof window.__enterCleanOverview250 === 'function') window.__enterCleanOverview250();
        else document.getElementById('btn-space-overview-250')?.click();

        setTimeout(() => {
          window.__VIEW_STATE_RESTORING = true;
          try {
            releaseSunLockForOverview();
            setToggleButtonState(document.getElementById('btn-space-orbits'), true);
            setToggleButtonState(document.getElementById('btn-space-belts'), true);
            setToggleButtonState(document.getElementById('btn-space-labels-toggle'), true);
            const scaleBtn = document.getElementById('btn-space-scale-mode');
            if (scaleBtn && !/True 1:1/i.test(scaleBtn.textContent)) scaleBtn.click();
            const litBtn = document.getElementById('btn-space-lighting');
            if (litBtn) {
              for (let i = 0; i < 4 && !/Night \+28%/i.test(litBtn.textContent); i++) litBtn.click();
            }
            document.getElementById('btn-space-time-now')?.click();
          } finally {
            window.__VIEW_STATE_RESTORING = false;
          }
          updateSaveButtonBadges();
          updateDiag();
        }, 140);
      }
    } finally {
      window.__VIEW_STATE_RESTORING = false;
    }

    flashButtons('[data-view-action="reset"]', '✅ Reset');
    updateSaveButtonBadges();
    showToast('↺ Global View Reset — all saved views cleared & defaults restored', '#fda4af');
    updateDiag();
  }

  // =========================================================================
  // 4. UI Injection (Save View + Global Reset in EVERY View Toolbar)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('view-state-mgr-style')) return;
    const st = document.createElement('style');
    st.id = 'view-state-mgr-style';
    st.textContent = `
      .vsm-earth-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 5px;
        margin-bottom: 5px;
        padding: 3px 6px;
        border-radius: 7px;
        background: rgba(9, 14, 26, 0.80);
        border: 1px solid rgba(56, 189, 248, 0.28);
      }
      .vsm-btn-save {
        padding: 2.5px 7px !important;
        border-radius: 5px !important;
        border: 1px solid #10b981 !important;
        background: rgba(16, 185, 129, 0.18) !important;
        color: #a7f3d0 !important;
        font: 700 9.2px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important;
        cursor: pointer !important;
        white-space: nowrap !important;
      }
      .vsm-btn-save:hover {
        background: rgba(16, 185, 129, 0.34) !important;
        color: #ffffff !important;
      }
      .vsm-btn-save.has-saved {
        box-shadow: 0 0 7px rgba(16, 185, 129, 0.45);
      }
      .vsm-btn-reset {
        padding: 2.5px 7px !important;
        border-radius: 5px !important;
        border: 1px solid #f43f5e !important;
        background: rgba(244, 63, 94, 0.18) !important;
        color: #fecdd3 !important;
        font: 700 9.2px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important;
        cursor: pointer !important;
        white-space: nowrap !important;
      }
      .vsm-btn-reset:hover {
        background: rgba(244, 63, 94, 0.36) !important;
        color: #ffffff !important;
      }
      #vsm-toast {
        position: fixed;
        top: 52px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 95;
        display: none;
        padding: 6px 14px;
        border-radius: 8px;
        background: rgba(8, 13, 26, 0.95);
        backdrop-filter: blur(12px);
        border: 1.5px solid #38bdf8;
        color: #f8fafc;
        font: 700 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.78);
        pointer-events: none;
      }
    `;
    document.head.appendChild(st);
  }

  let toastTimer = null;
  function showToast(msg, borderColor = '#38bdf8') {
    let el = document.getElementById('vsm-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'vsm-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.borderColor = borderColor;
    el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.display = 'none'; }, 2800);
  }

  function flashButtons(selector, label) {
    document.querySelectorAll(selector).forEach((btn) => {
      if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
      btn.textContent = label;
      setTimeout(() => {
        if (btn.dataset.origLabel) btn.textContent = btn.dataset.origLabel;
      }, 1600);
    });
  }

  function createActionButtons(compact = false) {
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'vsm-btn-save';
    saveBtn.dataset.viewAction = 'save';
    saveBtn.textContent = compact ? '💾 Save' : '💾 Save View';
    saveBtn.title = 'Save current view configuration as default startup state for this view';
    saveBtn.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      saveCurrentViewConfig();
    });

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'vsm-btn-reset';
    resetBtn.dataset.viewAction = 'reset';
    resetBtn.textContent = compact ? '↺ Reset All' : '↺ Global Reset';
    resetBtn.title = 'Global View Reset: clear all saved views, pause overlays, and revert interface to defaults';
    resetBtn.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      globalViewReset();
    });

    return { saveBtn, resetBtn };
  }

  function updateSaveButtonBadges() {
    const view = getActiveViewContext();
    const allSaved = loadAllSavedConfigs();
    const hasSaved = Boolean(allSaved[view]);
    const savedAt = hasSaved && allSaved[view].savedAt
      ? ` (Saved ${allSaved[view].savedAt.slice(0, 19).replace('T', ' ')} UTC)`
      : '';
    document.querySelectorAll('[data-view-action="save"]').forEach((btn) => {
      btn.classList.toggle('has-saved', hasSaved);
      btn.title = `Save ${view} view configuration${savedAt}`;
    });
    const statusEl = document.getElementById('vsm-earth-status');
    if (statusEl) {
      statusEl.textContent = hasSaved ? `View State: Saved (${view})` : `View State: Default (${view})`;
      statusEl.style.color = hasSaved ? '#4ade80' : '#94a3b8';
    }
  }

  function ensureViewButtonsMounted() {
    // 1. Earth HUD panel
    const hudPanel = document.querySelector('.hud-panel');
    const hudTitle = hudPanel ? hudPanel.querySelector('.hud-title') : null;
    if (hudTitle && !document.getElementById('vsm-earth-bar')) {
      const bar = document.createElement('div');
      bar.id = 'vsm-earth-bar';
      bar.className = 'vsm-earth-bar';
      const lbl = document.createElement('span');
      lbl.id = 'vsm-earth-status';
      lbl.style.cssText = 'font:700 9px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#94a3b8;';
      lbl.textContent = 'View State: Default';
      const btnGroup = document.createElement('div');
      btnGroup.style.cssText = 'display:flex;gap:4px;align-items:center;';
      const { saveBtn, resetBtn } = createActionButtons(false);
      btnGroup.append(saveBtn, resetBtn);
      bar.append(lbl, btnGroup);
      hudTitle.insertAdjacentElement('afterend', bar);
    }

    // 2. Space Nav Bar (Sun, Mercury, Venus, Mars, Ceres, Jupiter, Saturn, Uranus, Neptune, Space Bodies)
    const spaceBar = document.getElementById('space-nav-bar');
    if (spaceBar && !spaceBar.querySelector('[data-view-action="save"]')) {
      const groups = spaceBar.querySelectorAll('.snb-group');
      const targetGroup = groups[groups.length - 1] || spaceBar;
      const { saveBtn, resetBtn } = createActionButtons(false);
      targetGroup.append(saveBtn, resetBtn);
    }

    // 3. Lunar Context Bar (Moon View)
    const lunarBar = document.getElementById('lunar-context-bar');
    if (lunarBar && !lunarBar.querySelector('[data-view-action="save"]')) {
      const { saveBtn, resetBtn } = createActionButtons(false);
      lunarBar.append(saveBtn, resetBtn);
    }

    updateSaveButtonBadges();
  }

  function updateDiag() {
    window.__VIEW_STATE_DIAG = {
      activeView: getActiveViewContext(),
      savedViews: Object.keys(loadAllSavedConfigs()),
      sessionSuspendedViews: Object.keys(sessionViewStates),
      blockedStreamsCount,
      lastBlockedUrl,
      openTrackedWebSockets: trackedWebSockets.size,
      issStreamPaused: Boolean(window.__ISS_STREAM_PAUSED_BY_VIEW),
    };
  }

  injectStyles();
  ensureViewButtonsMounted();
  setInterval(ensureViewButtonsMounted, 1500);

  // Observe document.body[data-ui-context] for instant view transitions
  const ctxObserver = new MutationObserver(() => {
    const next = getActiveViewContext();
    if (next !== currentView) {
      handleContextChange(next);
    }
  });
  ctxObserver.observe(document.body, { attributes: true, attributeFilter: ['data-ui-context'] });

  // Fallback poll in case context changes synchronously before observer fires
  setInterval(() => {
    const next = getActiveViewContext();
    if (next !== currentView) {
      handleContextChange(next);
    }
    if (next !== 'EARTH') {
      hideEarthOverlayDom();
    }
  }, 400);

  // Apply saved startup config for initial view if saved
  setTimeout(() => {
    const initView = getActiveViewContext();
    const saved = loadAllSavedConfigs();
    if (saved[initView]) {
      applyViewState(initView, saved[initView], true);
    }
    visitedViewsThisSession.add(initView);
    updateSaveButtonBadges();
    updateDiag();
  }, 900);

  window.__saveCurrentViewConfig = saveCurrentViewConfig;
  window.__globalViewReset = globalViewReset;
  // Ensure clicking "🔭 250 AU" from SUN view cleanly releases Sun lock & switches context to OVERVIEW_250AU
  ['btn-space-overview-250', 'btn-hud-return-250au'].forEach((btnId) => {
    const btn = document.getElementById(btnId);
    if (btn && !btn.dataset.vsm250Bound) {
      btn.dataset.vsm250Bound = '1';
      btn.addEventListener('click', () => {
        if (window.__SUN_LOCK_ACTIVE || getActiveViewContext() === 'SUN') {
          setTimeout(() => {
            releaseSunLockForOverview();
            updateSaveButtonBadges();
            updateDiag();
          }, 90);
        }
      });
    }
  });

  console.log('[VIEW STATE MANAGER] Initialized — stream gating, Save View & Global Reset active across all views.');
}
