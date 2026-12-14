/**
 * @file button_sync_indicator_engine.js
 * @module ButtonSyncIndicatorEngine
 * @description
 * Non-Intrusive Per-Button Live Network/IPC "⟳ Syncing..." Badge Engine.
 *
 * Responsibilities:
 * 1. Observes `window.fetch`, `globeDesktopAPI.onIpcSyncActivity`, `HTMLImageElement` / Three.js
 *    `TextureLoader` requests, and background Python daemon job state (`onRealtimeSyncState`).
 * 2. Maps each in-flight network/IPC channel to its corresponding toggle button(s) and renders
 *    an animated overlay badge without mutating `button.textContent` or shifting CSS layouts.
 */

const MIN_DWELL_MS = 450;
const SAFETY_TIMEOUT_MS = 45000;
const CLICK_ATTRIBUTION_MS = 320;

const btnTrackers = new WeakMap(); // HTMLElement -> { tokens: Map<string, number>, minUntil: number, hideTimer: any }
const activeButtonSet = new Set(); // Currently syncing HTMLElements (for diagnostics)

let lastClickedBtn = null;
let lastClickedAt = 0;
let seqCounter = 0;

function isBtnActiveClass(el) {
  if (!el || !el.classList) return false;
  for (const cls of el.classList) {
    if (cls === "active" || cls.endsWith("-active")) return true;
  }
  return false;
}

function getElById(id) {
  return document.getElementById(id);
}

function getActiveOrAll(ids) {
  const els = ids.map(getElById).filter(Boolean);
  const active = els.filter(isBtnActiveClass);
  return active.length > 0 ? active : els;
}

function pickSyncLabelForButton(btn) {
  const w = btn.offsetWidth || btn.getBoundingClientRect().width || 0;
  if (w > 0 && w < 44) return "⟳";
  if (w > 0 && w < 66) return "⟳ Sync";
  return "⟳ Syncing...";
}

function applySyncVisual(btn, syncing) {
  if (!btn || !btn.isConnected) {
    activeButtonSet.delete(btn);
    return;
  }
  if (syncing) {
    try {
      if (window.getComputedStyle(btn).position === "static") {
        btn.classList.add("sync-pos-rel");
      }
    } catch (_e) {}
    btn.setAttribute("data-sync-label", pickSyncLabelForButton(btn));
    btn.classList.add("is-data-syncing");
    btn.setAttribute("aria-busy", "true");
    activeButtonSet.add(btn);
  } else {
    btn.classList.remove("is-data-syncing");
    btn.removeAttribute("aria-busy");
    activeButtonSet.delete(btn);
  }
  refreshDiagnostics();
}

function getTracker(btn) {
  let tr = btnTrackers.get(btn);
  if (!tr) {
    tr = { tokens: new Map(), minUntil: 0, hideTimer: null };
    btnTrackers.set(btn, tr);
  }
  return tr;
}

function beginButtonSync(btn, token, persist = false) {
  if (!btn || !(btn instanceof HTMLElement)) return;
  const tr = getTracker(btn);
  if (tr.hideTimer) {
    clearTimeout(tr.hideTimer);
    tr.hideTimer = null;
  }
  const expiresAt = persist ? Infinity : (Date.now() + SAFETY_TIMEOUT_MS);
  tr.tokens.set(token, expiresAt);
  tr.minUntil = Math.max(tr.minUntil, Date.now() + MIN_DWELL_MS);
  applySyncVisual(btn, true);
}

function endButtonSync(btn, token) {
  if (!btn || !(btn instanceof HTMLElement)) return;
  const tr = btnTrackers.get(btn);
  if (!tr) return;
  tr.tokens.delete(token);
  if (tr.tokens.size > 0) return;

  const remaining = Math.max(0, tr.minUntil - Date.now());
  if (remaining > 0) {
    if (tr.hideTimer) clearTimeout(tr.hideTimer);
    tr.hideTimer = setTimeout(() => {
      tr.hideTimer = null;
      if (tr.tokens.size === 0) applySyncVisual(btn, false);
    }, remaining);
  } else {
    applySyncVisual(btn, false);
  }
}

function refreshDiagnostics() {
  const list = [];
  for (const btn of activeButtonSet) {
    if (!btn || !btn.isConnected) {
      activeButtonSet.delete(btn);
      continue;
    }
    list.push(btn.id || btn.getAttribute("data-saturn-jump") || btn.textContent.trim().slice(0, 28));
  }
  window.__BUTTON_SYNC_DIAG = {
    rev: "12.16",
    syncingCount: list.length,
    activeButtons: list
  };
}

// Map URL strings (fetch & Image/TextureLoader) to exact button elements across all views
function resolveButtonsForUrl(urlStr) {
  const u = String(urlStr || "").toLowerCase();
  const out = new Set();
  const addId = (id) => { const el = getElById(id); if (el) out.add(el); };
  const addList = (els) => { for (const el of els) if (el) out.add(el); };

  // Earth Base Maps
  if (u.includes("tile.openstreetmap.org") || u.includes("tile.openstreetmap.fr")) addId("btn-map-osm");
  if (u.includes("arcgisonline.com") && u.includes("world_imagery")) addId("btn-map-sat");
  if (u.includes("opentopomap.org") || u.includes("world_topo_map")) addId("btn-map-topo");
  if (u.includes("basemap.nationalmap.gov") || u.includes("usa_topo_maps")) addId("btn-map-usgs");
  if (u.includes("viirs_citylights") || u.includes("viirs_black_marble")) addId("btn-map-night");

  // Earth Overlays & Feeds
  if (u.includes("api.gdeltproject.org")) addId("btn-military-conflicts");
  if (u.includes("submarinecablemap.com")) addId("btn-telecom-cables");
  if (u.includes("electric_power") || u.includes("county_power_outages") || u.includes("openinframap")) addId("btn-overlay-infra");
  if (u.includes("overpass")) addId("btn-osm-3d");
  if (u.includes("api.tomtom.com/traffic")) addList(getActiveOrAll(["btn-traffic-master", "btn-traffic-flow"]));
  if (u.includes("publicapi.ohgo.com")) addList(getActiveOrAll(["btn-traffic-master", "btn-traffic-ohgo-incidents", "btn-traffic-ohgo-cameras"]));
  if (u.includes("nominatim.openstreetmap.org/search")) addId("btn-search");
  if (u.includes("geocoding.geo.census.gov")) addId("btn-go-address");
  if (u.includes("ipwho.is") || u.includes("freeipapi") || u.includes("ipapi.co")) addId("btn-locate-pc");

  // Weather & Ocean
  if (u.includes("rainviewer.com")) { addId("btn-radar-global"); addId("btn-radar-refresh"); }
  if (u.includes("nexrad-n0q") || u.includes("conus_bref")) { addId("btn-radar-nexrad"); addId("btn-radar-refresh"); }
  if (u.includes("api.weather.gov/alerts") || u.includes("sbw.geojson") || u.includes("watch_warn_adv")) { addId("btn-nws-alerts"); addId("btn-radar-refresh"); }
  if (u.includes("earthquake.usgs.gov")) addId("btn-usgs-quakes");
  if (u.includes("gibs.earthdata.nasa.gov/wms")) addId("btn-wx-clouds");
  if (u.includes("star.nesdis.noaa.gov") && (u.includes("goes19") || u.includes("goes16"))) addId("btn-wx-goes-east");
  if (u.includes("star.nesdis.noaa.gov") && u.includes("goes18")) addId("btn-wx-goes-west");
  if (u.includes("opensensemap.org") || u.includes("aviationweather.gov")) addList(getActiveOrAll(["btn-wx-temps", "btn-wx-wind"]));
  if (u.includes("api.open-meteo.com/v1/gfs") || u.includes("api.open-meteo.com/v1/ecmwf")) addId("btn-wx-vortex");
  if (u.includes("jet_manifest.json") || u.includes("jet_streams_grid.bin") || (u.includes("open-meteo.com") && (u.includes("250hpa") || u.includes("300hpa")))) addId("btn-wx-jetstream");
  if (u.includes("codsus") || u.includes("natl_fcst_wx_chart") || u.includes("national_forecast_chart")) addId("btn-wx-fronts");
  if (u.includes("ocean_currents_grid.bin") || u.includes("assets/ocean/manifest.json") || u.includes("marine-api.open-meteo.com")) addId("btn-wx-ocean");
  if (u.includes("ocean_sst_grid.bin") || u.includes("sst_manifest.json")) addId("btn-wx-sst");
  if (u.includes("enso_status.json")) addId("btn-wx-enso");
  if (u.includes("synoptic_grid.bin") || u.includes("synoptic_manifest.json") || (u.includes("open-meteo.com") && (u.includes("500hpa") || u.includes("850hpa") || u.includes("pressure_msl")))) {
    addList(getActiveOrAll(["btn-wx-500hpa", "btn-wx-mslp", "btn-wx-llj850", "btn-wx-ivt"]));
  }
  if (u.includes("mrms_nn") || u.includes("conus_cref")) addId("btn-wx-mrms");
  if (u.includes("lightning_detection")) addId("btn-wx-glm");
  if (u.includes("convective_grid.bin") || u.includes("convective_manifest.json") || (u.includes("open-meteo.com") && u.includes("cape"))) addId("btn-wx-conv");
  if (u.includes("spc_wx_outlks") || u.includes("spc_mcd") || u.includes("lsr.py") || u.includes("lsr.geojson")) addId("btn-wx-spc");
  if (u.includes("nhc_tropical") || u.includes("currentstorms.json") || u.includes("stormsurgerisk")) addId("btn-wx-tropical");

  // Radio / Tracking / Space WX
  if (u.includes("eibispace.de")) { addId("btn-hf-sites"); addId("btn-hf-sync"); }
  if (u.includes("ubersdr") || u.includes("kiwisdr") || u.includes("sdr-list.xyz") || u.includes("rx-tx.info") || u.includes("receiverbook.de")) addId("btn-ubersdr");
  if (u.includes("hearham.com")) addId("btn-ham");
  if (u.includes("water.noaa.gov") || u.includes("riv_gauges")) addId("btn-wx-flooding");
  if (u.includes("ovation_aurora") || u.includes("hemi-power")) addId("btn-wx-auroras");
  if (u.includes("weatherradio.org") || u.includes("wxradio.org")) addId("btn-nwr");
  if (u.includes("digitraffic.fi") || u.includes("openwaters.io") || u.includes("kystdatahuset.kystverket.no")) addId("btn-shipping-ais");
  if (u.includes("feodotracker.abuse.ch") || u.includes("sslbl.abuse.ch") || u.includes("isc.sans.edu") || u.includes("blocklist.de") || u.includes("emergingthreats.net") || u.includes("cinsscore.com")) addId("btn-cyber-attacks");
  if (u.includes("celestrak.org") || u.includes("tle.ivanstanojevic.me") || u.includes("db.satnogs.org")) {
    if (u.includes("starlink")) addId("btn-track-starlink");
    else if (u.includes("67689") || u.includes("csshq") || u.includes("shenlong")) addId("btn-track-csshq");
    else if (u.includes("noaa") || u.includes("43013") || u.includes("54234") || u.includes("60133") || u.includes("51850")) addId("btn-track-noaa-wx");
    else addList(getActiveOrAll(["btn-track-starlink", "btn-track-csshq", "btn-track-noaa-wx"]));
  }
  if (u.includes("prop.kc2g.com") || (u.includes("services.swpc.noaa.gov") && !u.includes("solar_regions"))) { addId("btn-swpc-muf"); addId("btn-kc2g-metric"); }
  if (u.includes("adsb.fi") || u.includes("airplanes.live") || u.includes("adsb.lol") || u.includes("opensky-network")) addId("btn-adsb");
  if (u.includes("wheretheiss.at") || u.includes("open-notify.org")) addId("btn-iss-track");
  if (u.includes("tigerweb.geo.census.gov")) addList(getActiveOrAll(["btn-cen-places", "btn-cen-twp", "btn-cen-cnty", "btn-cen-tracts"]));

  // Sun, Moon & Solar System Views
  if (u.includes("sdo.gsfc.nasa.gov") || u.includes("soho.nascom.nasa.gov") || u.includes("solar_regions.json")) {
    addId("btn-focus-sun");
    addId("btn-space-sun-map");
  }
  if (u.includes("trek.nasa.gov/tiles/moon") || u.includes("lroc_color_poles") || u.includes("moon_1024")) {
    addId("btn-focus-moon");
    document.querySelectorAll("#lunar-context-bar button").forEach((b) => out.add(b));
  }
  if (u.includes("mercury")) { addId("btn-focus-mercury"); addId("btn-space-mercury-map"); }
  if (u.includes("venus")) { addId("btn-focus-venus"); addId("btn-space-venus-map"); }
  if (u.includes("mars") || u.includes("phobos") || u.includes("deimos")) { addId("btn-focus-mars"); addId("btn-space-mars-map"); }
  if (u.includes("assets/ceres") || u.includes("ceres")) addId("btn-space-ceres-map");
  if (u.includes("assets/jupiter") || u.includes("jupiter")) { addId("btn-space-jupiter-map"); addId("btn-space-jupiter-moons"); }
  if (u.includes("saturn")) { addId("btn-space-saturn-map"); addId("btn-space-saturn-moons"); }

  // Cassini-imaged Saturn moons
  for (const moon of ["mimas", "enceladus", "tethys", "dione", "rhea", "titan", "iapetus", "phoebe"]) {
    if (u.includes(moon)) {
      const mBtn = document.querySelector(`#saturn-imaged-moons-bar [data-saturn-jump="${moon}"]`);
      if (mBtn) out.add(mBtn);
    }
  }

  return Array.from(out);
}

// Map Electron IPC channels + first argument metadata to exact buttons
function resolveButtonsForIpc(channel, meta) {
  const ch = String(channel || "").toLowerCase();
  const out = new Set();
  const addId = (id) => { const el = getElById(id); if (el) out.add(el); };
  const addList = (els) => { for (const el of els) if (el) out.add(el); };

  if (ch === "osm:fetchtile") {
    const st = String(meta?.style || "").toLowerCase();
    if (st === "sat" || st === "satellite") addId("btn-map-sat");
    else if (st === "topo" || st === "opentopo") addId("btn-map-topo");
    else if (st === "usgs") addId("btn-map-usgs");
    else if (st === "night") addId("btn-map-night");
    else addId("btn-map-osm");
  } else if (ch === "osm:fetchoverpass") {
    addId("btn-osm-3d");
  } else if (ch === "osm:searchnominatim") {
    addId("btn-search");
  } else if (ch === "location:detectcomputer") {
    addId("btn-locate-pc");
  } else if (ch === "location:geocodeusaddress") {
    addId("btn-go-address");
  } else if (ch === "location:savehome" || ch === "bookmarks:save" || ch === "bookmarks:load") {
    addId("btn-save-home");
    addId("btn-bm-add-current");
  } else if (ch === "weather:fetchradartile" || ch === "weather:getradarmeta" || ch === "radar:fetchmeta" || ch === "radar:fetchtile") {
    const mode = String(meta?.mode || "").toLowerCase();
    if (mode === "global" || mode === "rainviewer" || ch.startsWith("radar:")) addId("btn-radar-global");
    else addId("btn-radar-nexrad");
    addId("btn-radar-refresh");
  } else if (ch === "weather:fetchgoesmeta") {
    addList(getActiveOrAll(["btn-wx-goes-east", "btn-wx-goes-west"]));
  } else if (ch === "weather:fetchalerts") {
    addId("btn-nws-alerts");
    addId("btn-radar-refresh");
  } else if (ch === "weather:fetchobservations" || ch === "fetch-global-metar-temps" || ch === "weather:fetchairporttaf") {
    addList(getActiveOrAll(["btn-wx-temps", "btn-wx-wind"]));
  } else if (ch === "weather:fetchfloodgauges" || ch === "weather:fetchgaugedetail") {
    addId("btn-wx-flooding");
  } else if (ch === "swpc:fetchauroraovation") {
    addId("btn-wx-auroras");
  } else if (ch === "nwr:fetchstreams") {
    addId("btn-nwr");
  } else if (ch === "shipping:fetchais") {
    addId("btn-shipping-ais");
  } else if (ch === "cyber:fetchthreats") {
    addId("btn-cyber-attacks");
  } else if (ch === "traffic:fetchtomtomtile") {
    addList(getActiveOrAll(["btn-traffic-master", "btn-traffic-flow"]));
  } else if (ch === "traffic:fetchohgo") {
    addList(getActiveOrAll(["btn-traffic-master", "btn-traffic-ohgo-incidents", "btn-traffic-ohgo-cameras"]));
  } else if (ch === "tracking:fetchsatellites") {
    const grp = String(meta?.group || "").toLowerCase();
    if (grp === "starlink") addId("btn-track-starlink");
    else if (grp === "csshq") addId("btn-track-csshq");
    else if (grp === "noaa") addId("btn-track-noaa-wx");
    else addList(getActiveOrAll(["btn-track-starlink", "btn-track-csshq", "btn-track-noaa-wx"]));
  } else if (ch === "weather:fetchfronts") {
    addId("btn-wx-fronts");
  } else if (ch === "usgs:fetchearthquakes") {
    addId("btn-usgs-quakes");
  } else if (ch === "swpc:fetchspaceweather" || ch === "swpc:fetchkc2gmap") {
    addId("btn-swpc-muf");
    addId("btn-kc2g-metric");
  } else if (ch === "adsb:fetchaircraft" || ch === "adsb:fetchrouteandtrack") {
    addId("btn-adsb");
  } else if (ch === "iss:fetchtelemetry") {
    addId("btn-iss-track");
  } else if (ch === "powergrid:fetchbbox") {
    addId("btn-overlay-infra");
  } else if (ch === "moon:fetchtexture" || ch === "moon:fetchtile") {
    addId("btn-focus-moon");
    document.querySelectorAll("#lunar-context-bar button").forEach((b) => out.add(b));
  } else if (ch === "sun:fetchliveimageryandspots") {
    addId("btn-focus-sun");
    addId("btn-space-sun-map");
  } else if (ch === "realtime:refreshnow") {
    addId("btn-adl-refresh");
  } else if (ch.includes("eibi") || ch.includes("hf")) {
    addId("btn-hf-sites");
    addId("btn-hf-sync");
  } else if (ch.includes("sdr") || ch.includes("ubersdr")) {
    addId("btn-ubersdr");
  } else if (ch.includes("ham") || ch.includes("repeater")) {
    addId("btn-ham");
  } else if (ch.includes("uls")) {
    addList(getActiveOrAll(["btn-uls-pw", "btn-uls-ig", "btn-uls-mw", "btn-retail", "btn-airband"]));
    addId("btn-uls-scan");
  } else if (ch.includes("census")) {
    addList(getActiveOrAll(["btn-cen-places", "btn-cen-twp", "btn-cen-cnty", "btn-cen-tracts"]));
  } else if (ch.includes("am")) {
    addId("btn-am-towers");
  } else if (ch.includes("fm")) {
    addId("btn-fm-towers");
  }

  return Array.from(out);
}

// Map main.js background Python daemon job IDs to Earth HUD buttons
function resolveButtonsForDaemonJob(jobId) {
  const out = [];
  const addId = (id) => { const el = getElById(id); if (el) out.push(el); };
  if (jobId === "convective") addId("btn-wx-conv");
  else if (jobId === "jet_streams") addId("btn-wx-jetstream");
  else if (jobId === "synoptic") {
    for (const id of ["btn-wx-500hpa", "btn-wx-mslp", "btn-wx-llj850", "btn-wx-ivt"]) addId(id);
  } else if (jobId === "ocean_currents") addId("btn-wx-ocean");
  else if (jobId === "ocean_sst_enso") { addId("btn-wx-sst"); addId("btn-wx-enso"); }
  addId("btn-adl-refresh");
  return out;
}

function attachClickFallback(buttons) {
  if (lastClickedBtn && lastClickedBtn.isConnected && (Date.now() - lastClickedAt) <= CLICK_ATTRIBUTION_MS) {
    if (!buttons.includes(lastClickedBtn)) {
      buttons.push(lastClickedBtn);
    }
  }
  return buttons;
}

function installFetchSyncHook() {
  if (window.__BTN_SYNC_FETCH_WRAPPED || typeof window.fetch !== "function") return;
  window.__BTN_SYNC_FETCH_WRAPPED = true;
  const origFetch = window.fetch.bind(window);

  window.fetch = function syncTrackedFetch(input, init) {
    const urlStr = typeof input === "string" ? input : (input && input.url) || "";
    const targets = attachClickFallback(resolveButtonsForUrl(urlStr));
    const token = `fetch:${++seqCounter}`;

    for (const btn of targets) beginButtonSync(btn, token, false);

    const p = origFetch(input, init);
    if (targets.length > 0 && p && typeof p.finally === "function") {
      p.finally(() => {
        for (const btn of targets) endButtonSync(btn, token);
      });
    }
    return p;
  };
}

function installImageSyncHook() {
  if (window.__BTN_SYNC_IMG_WRAPPED) return;
  const desc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
  if (!desc || !desc.set || !desc.get) return;
  window.__BTN_SYNC_IMG_WRAPPED = true;

  Object.defineProperty(HTMLImageElement.prototype, "src", {
    configurable: true,
    enumerable: true,
    get() {
      return desc.get.call(this);
    },
    set(val) {
      const urlStr = String(val || "");
      if (urlStr && !urlStr.startsWith("data:") && !urlStr.startsWith("blob:") && urlStr !== "about:blank") {
        const targets = attachClickFallback(resolveButtonsForUrl(urlStr));
        if (targets.length > 0) {
          const token = `img:${++seqCounter}`;
          for (const btn of targets) beginButtonSync(btn, token, false);
          const done = () => {
            for (const btn of targets) endButtonSync(btn, token);
          };
          this.addEventListener("load", done, { once: true });
          this.addEventListener("error", done, { once: true });
          this.addEventListener("abort", done, { once: true });
        }
      }
      return desc.set.call(this, val);
    }
  });
}

function installIpcAndDaemonSyncHooks() {
  const api = window.globeDesktopAPI;
  if (!api) return;

  const ipcInFlightButtons = new Map(); // reqId -> HTMLElement[]
  if (typeof api.onIpcSyncActivity === "function") {
    api.onIpcSyncActivity((ev) => {
      if (!ev || !ev.reqId) return;
      if (ev.phase === "start") {
        if (ev.channel === "realtime:getStatus") return;
        const targets = attachClickFallback(resolveButtonsForIpc(ev.channel, ev.meta));
        if (targets.length === 0) return;
        ipcInFlightButtons.set(ev.reqId, targets);
        for (const btn of targets) beginButtonSync(btn, ev.reqId, false);
      } else if (ev.phase === "end") {
        const targets = ipcInFlightButtons.get(ev.reqId);
        if (!targets) return;
        ipcInFlightButtons.delete(ev.reqId);
        for (const btn of targets) endButtonSync(btn, ev.reqId);
      }
    });
  }

  const daemonJobButtons = new Map(); // jobId -> HTMLElement[]
  function applyDaemonJobState(jobId, status) {
    const token = `daemon:${jobId}`;
    if (status === "fetching") {
      const targets = resolveButtonsForDaemonJob(jobId);
      daemonJobButtons.set(jobId, targets);
      for (const btn of targets) beginButtonSync(btn, token, true);
    } else {
      const prev = daemonJobButtons.get(jobId) || resolveButtonsForDaemonJob(jobId);
      daemonJobButtons.delete(jobId);
      for (const btn of prev) endButtonSync(btn, token);
    }
  }

  if (typeof api.onRealtimeSyncState === "function") {
    api.onRealtimeSyncState((ev) => {
      if (!ev || !ev.id) return;
      applyDaemonJobState(ev.id, ev.status);
    });
  }

  if (typeof api.getRealtimeStatus === "function") {
    const syncDaemonSnapshot = () => {
      api.getRealtimeStatus().then((st) => {
        if (!st || !st.jobs) return;
        for (const [id, job] of Object.entries(st.jobs)) {
          applyDaemonJobState(id, job.status);
        }
      }).catch(() => {});
    };
    setTimeout(syncDaemonSnapshot, 1500);
    setInterval(syncDaemonSnapshot, 15000);
  }
}

export function initButtonSyncIndicatorEngine() {
  if (window.__BUTTON_SYNC_ENGINE_INIT) return;
  window.__BUTTON_SYNC_ENGINE_INIT = true;

  // Capture any clicked button across ALL views (including dynamically created buttons)
  document.addEventListener("click", (ev) => {
    const t = ev.target;
    if (!t || typeof t.closest !== "function") return;
    const btn = t.closest("button");
    if (!btn) return;
    // Ignore purely cosmetic HUD expand/minimize or close buttons
    if (["btn-minimize-hud", "btn-adl-toggle", "btn-ss-close", "btn-nws-alert-close"].includes(btn.id)) return;
    lastClickedBtn = btn;
    lastClickedAt = Date.now();
  }, true);

  installFetchSyncHook();
  installImageSyncHook();
  installIpcAndDaemonSyncHooks();

  // Safety sweep for any timed-out tokens so no button can ever stick on "Syncing..."
  setInterval(() => {
    const now = Date.now();
    for (const btn of Array.from(activeButtonSet)) {
      const tr = btnTrackers.get(btn);
      if (!tr || !btn.isConnected) {
        activeButtonSet.delete(btn);
        continue;
      }
      for (const [tok, exp] of tr.tokens.entries()) {
        if (exp <= now) tr.tokens.delete(tok);
      }
      if (tr.tokens.size === 0 && now >= tr.minUntil) {
        applySyncVisual(btn, false);
      }
    }
  }, 2000);

  // Public helper for manual/engine sync calls & DevTools testing
  window.__markButtonSyncing = (btnOrId, token = "manual", syncing = true) => {
    const btn = typeof btnOrId === "string" ? document.getElementById(btnOrId) : btnOrId;
    if (!btn) return;
    if (syncing) beginButtonSync(btn, token, false);
    else endButtonSync(btn, token);
  };

  refreshDiagnostics();
  console.log("[BTN SYNC REV 12.16] Universal per-button 'Syncing...' indicator engine active across all views.");
}

// === [START: STUCK_SYNC_BADGE_WATCHDOG_REV1235] ===
(function installStuckSyncBadgeWatchdogRev1235() {
  if (window.__STUCK_SYNC_WATCHDOG_REV1235) return;
  window.__STUCK_SYNC_WATCHDOG_REV1235 = true;

  const MAX_SYNC_MS = 15000;
  const INACTIVE_GRACE_MS = 2500;

  function isToggleActive(btn) {
    if (!btn || !btn.classList) return false;
    for (const cls of btn.classList) {
      if (cls === "active" || cls.endsWith("-active")) return true;
    }
    return false;
  }

  function clearBadge(btn) {
    if (!btn) return;
    btn.classList.remove("is-data-syncing");
    delete btn.dataset.syncStartedMs;
    if (btn.id === "btn-wx-conv" && /syncing/i.test(btn.textContent || "")) {
      btn.textContent = "🌪️ CAPE/STP";
    }
  }

  function sweepStuckSyncBadges(forceAll = false) {
    const now = Date.now();
    const btns = document.querySelectorAll("button.is-data-syncing");
    let cleared = 0;
    for (const btn of btns) {
      if (!btn.dataset.syncStartedMs) {
        btn.dataset.syncStartedMs = String(now);
      }
      const elapsed = now - Number(btn.dataset.syncStartedMs || now);
      const isInactiveToggle =
        btn.classList.contains("btn-toggle") &&
        !isToggleActive(btn) &&
        elapsed >= INACTIVE_GRACE_MS;

      if (forceAll || elapsed >= MAX_SYNC_MS || isInactiveToggle) {
        clearBadge(btn);
        cleared++;
      }
    }
    // Also guard against literal "Syncing..." text left on #btn-wx-conv when inactive
    const convBtn = document.getElementById("btn-wx-conv");
    if (convBtn && !isToggleActive(convBtn) && /syncing/i.test(convBtn.textContent || "")) {
      clearBadge(convBtn);
      cleared++;
    }
    return cleared;
  }

  // Stamp start time the instant .is-data-syncing is added to any button
  const obs = new MutationObserver((muts) => {
    const nowStr = String(Date.now());
    for (const m of muts) {
      const el = m.target;
      if (!(el instanceof HTMLButtonElement)) continue;
      if (el.classList.contains("is-data-syncing")) {
        if (!el.dataset.syncStartedMs) el.dataset.syncStartedMs = nowStr;
      } else if (el.dataset.syncStartedMs) {
        delete el.dataset.syncStartedMs;
      }
    }
  });

  const startWatchdog = () => {
    if (!document.body) return;
    obs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"] });
    // Clear immediately if a user clicks a toggle button OFF
    document.addEventListener("click", (ev) => {
      const btn = ev.target?.closest?.("button.btn-toggle");
      if (!btn) return;
      setTimeout(() => {
        if (!isToggleActive(btn) && btn.classList.contains("is-data-syncing")) {
          clearBadge(btn);
        }
      }, 180);
    }, true);
    setInterval(() => sweepStuckSyncBadges(false), 1200);
    setTimeout(() => sweepStuckSyncBadges(false), 400);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startWatchdog, { once: true });
  } else {
    startWatchdog();
  }

  window.__clearStuckSyncBadges = () => sweepStuckSyncBadges(true);
  console.log("[SYNC WATCHDOG REV 12.35] Auto-clears stuck Syncing badges after 15s or when toggled off.");
})();
// === [END: STUCK_SYNC_BADGE_WATCHDOG_REV1235] ===
