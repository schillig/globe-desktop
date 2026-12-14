/**
 * @file preload.js
 * @module PreloadIpcBridge
 * @description
 * Electron Context-Isolated Preload Bridge (`window.globeDesktopAPI`).
 *
 * Responsibilities:
 * 1. Intercepts and instruments every `ipcRenderer.invoke` call via `__trackedInvoke`,
 *    computing lightweight payload fingerprints and upstream dataset timestamps for
 *    `active_data_ledger_engine.js` (`getIpcDataLedger()`) and live sync spinners
 *    in `button_sync_indicator_engine.js` (`onIpcSyncActivity()`).
 * 2. Exposes sanitized, strictly typed IPC methods on `window.globeDesktopAPI` across
 *    Earth tiles, Weather/NEXRAD/METAR, NOAA Space Weather, FCC/EiBi/SDR radio databases,
 *    ADS-B/ISS telemetry, US Census TIGERweb, and the Realtime Python Asset Daemon.
 */
const { contextBridge, ipcRenderer } = require('electron');

// === [START: PRELOAD_IPC_DATA_LEDGER_REV1215] ===
const __ipcDataLedger = {};
const __rawIpcInvoke = ipcRenderer.invoke.bind(ipcRenderer);

function __parseAnyDateMs(val) {
  if (val == null || val === "") return null;
  if (typeof val === "number" && Number.isFinite(val)) {
    if (val > 1e12) return val;
    if (val > 1e9) return val * 1000;
    return null;
  }
  const s = String(val).trim();
  if (!s) return null;
  const iso = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(s) ? s.replace(" ", "T") + "Z" : s;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function __fingerprintPayload(res) {
  if (res == null) return "null";
  if (typeof res === "string") {
    return `s:${res.length}:${res.slice(0, 64)}:${res.slice(-32)}`;
  }
  if (Array.isArray(res)) {
    const first = res.length ? JSON.stringify(res[0]).slice(0, 120) : "";
    const last = res.length > 1 ? JSON.stringify(res[res.length - 1]).slice(0, 120) : "";
    return `a:${res.length}:${first}:${last}`;
  }
  if (typeof res === "object") {
    const keys = Object.keys(res);
    const parts = [`o:${keys.length}`];
    for (const k of ["timestamp", "updatedUtc", "fetchedUtc", "datasetTimeUtc", "updated", "generated", "radarTime", "time", "obsTime", "count", "total", "frameTime"]) {
      if (res[k] != null) parts.push(`${k}=${res[k]}`);
    }
    for (const arrKey of ["features", "stations", "aircraft", "alerts", "earthquakes", "items", "data", "fronts", "outages", "regions", "spots", "metars", "gauges", "vessels", "transmitters", "streams", "floodAlerts", "bookmarks"]) {
      if (Array.isArray(res[arrKey])) {
        const a = res[arrKey];
        const f = a.length ? JSON.stringify(a[0]).slice(0, 90) : "";
        parts.push(`${arrKey}=${a.length}:${f}`);
      }
    }
    if (parts.length === 1) {
      parts.push(JSON.stringify(res).slice(0, 220));
    }
    return parts.join("|");
  }
  return String(res);
}

function __extractUpstreamMs(res) {
  if (!res || typeof res !== "object") return null;
  const candidates = [
    res.datasetTimeUtc, res.fetchedUtc, res.updatedUtc, res.lastUpdated,
    res.updated, res.generated, res.radarTime, res.frameTime, res.obsTime,
    res.timestamp, res.time, res.meta?.generated, res.metadata?.generated,
    res.iss?.timestamp, res.syncUtc, res.fetchedAt, res.updatedAt, res.sdoUtc, res.observed_date, res.regions?.[0]?.observed_date, res.spots?.[0]?.observed_date, (Array.isArray(res) ? res[0]?.observed_date : null)
  ];
  for (const c of candidates) {
    const ms = __parseAnyDateMs(c);
    if (ms) return ms;
  }
  return null;
}

const __ipcSyncListeners = new Set();
let __ipcReqSeq = 0;
function __emitIpcSync(payload) {
  for (const fn of __ipcSyncListeners) {
    try { fn(payload); } catch (_e) {}
  }
}

function __trackedInvoke(channel, ...args) {
  const reqId = `ipc:${++__ipcReqSeq}`;
  const arg0 = args && args.length > 0 && typeof args[0] === "object" && args[0] !== null ? args[0] : null;
  const meta = arg0 ? { style: arg0.style || null, mode: arg0.mode || null, metric: arg0.metric || null } : null;
  __emitIpcSync({ reqId, channel, meta, phase: "start" });
  const promise = __rawIpcInvoke(channel, ...args);
  promise.then((res) => {
    try {
      if (channel === "realtime:getStatus") return;
      const now = Date.now();
      const fp = __fingerprintPayload(res);
      const upstreamMs = __extractUpstreamMs(res);
      const prev = __ipcDataLedger[channel];
      let lastChangedMs = prev ? prev.lastChangedMs : now;
      if (upstreamMs) {
        lastChangedMs = upstreamMs;
      } else if (!prev || prev.hash !== fp) {
        lastChangedMs = now;
      }
      __ipcDataLedger[channel] = {
        channel,
        lastCheckedMs: now,
        lastChangedMs,
        datasetUtc: upstreamMs ? new Date(upstreamMs).toISOString() : (prev?.datasetUtc || null),
        hash: fp
      };
    } catch (_e) {}
  }).catch(() => {});
  promise.finally(() => __emitIpcSync({ reqId, channel, meta, phase: "end" }));
  return promise;
}
// === [END: PRELOAD_IPC_DATA_LEDGER_REV1215] ===

console.info('[PRELOAD] Context-isolated globeDesktopAPI IPC bridge & Data Ledger initialized.');

contextBridge.exposeInMainWorld('globeDesktopAPI', {
  setActiveViewContext: (viewName) => ipcRenderer.send('globes:view-context-changed', String(viewName || 'OVERVIEW_250AU')),
  loadEiBiStations: (forceRefresh = false) => __trackedInvoke('fcc:loadEiBiStations', forceRefresh),
  loadFccAmStations: (forceRefresh = false) => __trackedInvoke('fcc:loadAmStations', forceRefresh),
  onFccAmProgress: (callback) => {
    ipcRenderer.on('fcc:amProgress', (_event, payload) => callback(payload));
  },
  loadFccFmStations: (forceRefresh = false) => __trackedInvoke('fcc:loadFmStations', forceRefresh),
  onFccFmProgress: (callback) => {
    ipcRenderer.on('fcc:fmProgress', (_event, payload) => callback(payload));
  },
  fetchFccUlsBbox: (bbox, forceRefresh = false) => __trackedInvoke('fcc:fetchUlsBbox', bbox, forceRefresh),
  fetchFccTisBbox: (bbox, forceRefresh = false) => __trackedInvoke("tis:fetchBbox", { bbox, forceRefresh }),
  fetchRetailPois: (bbox, forceRefresh = false) => __trackedInvoke('osm:fetchRetailPois', bbox, forceRefresh),
  fetchNwrAndHamBbox: (bbox) => __trackedInvoke('fcc:fetchNwrAndHamBbox', bbox),
  // === [START: PRELOAD_US_CENSUS_API] ===
  fetchUsCensusBbox: (bbox, includeTracts = false, forceRefresh = false) =>
    __trackedInvoke('census:fetchBbox', bbox, includeTracts, forceRefresh),
  // === [END: PRELOAD_US_CENSUS_API] ===
  lookupFccUlsCallsignFreqs: (callSign) => __trackedInvoke('fcc:lookupUlsCallsignFreqs', callSign),
  // === [START: PRELOAD_OPEN_FCC_URL] ===
  fetchUberSdrInstances: (forceRefresh = false) => __trackedInvoke('fetch-ubersdr-instances', forceRefresh),
  openExternalUrl: (url) => __trackedInvoke('open-external-url', url),
  openFccLicensePage: (station) => __trackedInvoke('fcc:openLicenseUrl', station),
  openGoogleMaps: (payload) => __trackedInvoke('map:openGoogleMaps', payload),
  fetchAdsbAircraft: (opts) => __trackedInvoke('adsb:fetchAircraft', opts),
  fetchAdsbRouteAndTrack: (payload) => __trackedInvoke("adsb:fetchRouteAndTrack", payload),
  fetchIssTelemetry: () => __trackedInvoke('iss:fetchTelemetry'),
  // === [END: PRELOAD_OPEN_FCC_URL] ===
  fetchOsmTile: (z, x, y, style = 'osm') => __trackedInvoke('osm:fetchTile', { z, x, y, style }),
  evictBadTile: (opts) => __trackedInvoke('osm:evictBadTile', opts),
  headLastModified: (url) => __trackedInvoke('net:headLastModified', url),
  fetchGlobalMetarTemps: (force = false) => __trackedInvoke('fetch-global-metar-temps', force),
  fetchPowerGridBbox: (bbox, forceRefresh = false) => __trackedInvoke("powerGrid:fetchBbox", { bbox, forceRefresh }),
    // === [START: PRELOAD_WEATHER_RADAR_API] ===
  fetchWeatherRadarTile: (z, x, y, mode = 'nexrad', forceRefresh = false) =>
    __trackedInvoke('weather:fetchRadarTile', { z, x, y, mode, forceRefresh }),
  getWeatherRadarMeta: (mode = 'nexrad', forceRefresh = false) =>
    __trackedInvoke('weather:getRadarMeta', { mode, forceRefresh }),
  fetchGoesMeta: (sat = 'GOES19', product = 'GEOCOLOR', forceRefresh = false) =>
    __trackedInvoke('weather:fetchGoesMeta', { sat, product, forceRefresh }),
  fetchNwsAlerts: () => __trackedInvoke('weather:fetchAlerts'),
  fetchWeatherObservations: (opts) => __trackedInvoke('weather:fetchObservations', opts),
  fetchWeatherFronts: (opts) => __trackedInvoke('weather:fetchFronts', opts),
  fetchLunarTexture: () => __trackedInvoke("moon:fetchTexture"),
  fetchLunarTile: (z, y, x) => __trackedInvoke("moon:fetchTile", z, y, x),
  fetchSolarSunspots: (forceRefresh = false) => __trackedInvoke("sun:fetchLiveImageryAndSpots", forceRefresh),
  fetchKc2gPropagationMap: (metric = 'mufd', forceRefresh = false) =>
    __trackedInvoke('swpc:fetchKc2gMap', { metric, forceRefresh }),
  fetchSpaceWeatherAndMuf: (forceRefresh = false) => __trackedInvoke('swpc:fetchSpaceWeather', forceRefresh),
  fetchUsgsEarthquakes: (forceRefresh = false) => __trackedInvoke('usgs:fetchEarthquakes', forceRefresh),
  // === [END: PRELOAD_WEATHER_RADAR_API] ===
  fetchOsmOverpass: (bbox) => __trackedInvoke('osm:fetchOverpass', bbox),
  searchOsmNominatim: (query) => __trackedInvoke('osm:searchNominatim', query),
  reverseOsmNominatim: (lat, lon, zoom) => __trackedInvoke('osm:reverseNominatim', { lat, lon, zoom }),
  detectComputerLocation: (forceRefresh = false) => __trackedInvoke('location:detectComputer', forceRefresh),
  geocodeUsAddress: (query) => __trackedInvoke('location:geocodeUsAddress', query),
  getSavedUserLocation: () => __trackedInvoke('location:getSavedHome'),
  saveUserLocation: (locObj) => __trackedInvoke('location:saveHome', locObj),
  loadBookmarks: () => __trackedInvoke('bookmarks:load'),
  saveBookmarks: (bookmarks) => __trackedInvoke('bookmarks:save', bookmarks),
  fetchAirportTaf: (icao) => __trackedInvoke('weather:fetchAirportTaf', icao),
  fetchFloodGauges: (force = false) => __trackedInvoke('weather:fetchFloodGauges', force),
  fetchGaugeDetail: (lid) => __trackedInvoke('weather:fetchGaugeDetail', lid),
  fetchAuroraOvation: (force = false) => __trackedInvoke('swpc:fetchAuroraOvation', force),
  fetchNwrStreams: (force = false) => __trackedInvoke('nwr:fetchStreams', force),
  fetchShippingAis: (opts = false) => __trackedInvoke('shipping:fetchAis', opts),
  fetchTrackingSatellites: (opts) => __trackedInvoke('tracking:fetchSatellites', opts),
  fetchCyberThreats: (opts = false) => __trackedInvoke('cyber:fetchThreats', opts),
  loadTrafficConfig: () => __trackedInvoke('traffic:loadConfig'),
  fetchOhgoTraffic: (opts = {}) => __trackedInvoke('traffic:fetchOhgo', opts),
  fetchTomTomTrafficTile: (opts = {}) => __trackedInvoke('traffic:fetchTomTomTile', opts),
  fetchRadarMeta: (forceRefresh = false) => __trackedInvoke("radar:fetchMeta", forceRefresh),
  fetchRadarTile: (opts) => __trackedInvoke("radar:fetchTile", opts),
  // === [START: PRELOAD_REALTIME_REV1214] ===
  getRealtimeStatus: () => __trackedInvoke("realtime:getStatus"),
  triggerRealtimeRefresh: (targetId = "all") => __trackedInvoke("realtime:refreshNow", targetId),
  onRealtimeAssetUpdated: (cb) => {
    if (typeof cb !== "function") return () => {};
    const handler = (_ev, payload) => cb(payload);
    ipcRenderer.on("realtime:assetUpdated", handler);
    return () => ipcRenderer.removeListener("realtime:assetUpdated", handler);
  },
  getIpcDataLedger: () => ({ ...__ipcDataLedger }),
  // === [START: PRELOAD_BTN_SYNC_REV1216] ===
  onIpcSyncActivity: (cb) => {
    if (typeof cb !== "function") return () => {};
    __ipcSyncListeners.add(cb);
    return () => __ipcSyncListeners.delete(cb);
  },
  onRealtimeSyncState: (cb) => {
    if (typeof cb !== "function") return () => {};
    const handler = (_ev, payload) => cb(payload);
    ipcRenderer.on("realtime:syncState", handler);
    return () => ipcRenderer.removeListener("realtime:syncState", handler);
  }
  // === [END: PRELOAD_BTN_SYNC_REV1216] ===
  // === [END: PRELOAD_REALTIME_REV1214] ===
});
