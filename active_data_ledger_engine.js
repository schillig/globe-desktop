/**
 * @file active_data_ledger_engine.js
 * @module ActiveDataLedgerEngine
 * @description
 * Per-View Active Dataset & Upstream Timestamp Ledger (`#active-data-ledger`).
 *
 * Responsibilities:
 * 1. Intercepts `window.fetch`, queries `window.globeDesktopAPI.getIpcDataLedger()`, and reads
 *    local Python asset manifests (`realtime:getStatus`) to track the exact UTC timestamp when
 *    each upstream dataset last changed.
 * 2. Renders a collapsible right-hand telemetry card listing only the datasets currently active
 *    in the user's visible view (`OVERVIEW_250AU`, `EARTH`, `MOON`, `SUN`, or planetary focus).
 */

const fetchLedger = new Map(); // key -> { lastChangedMs, lastCheckedMs, datasetUtc, source, hash }
const manifestMeta = {};       // id -> { datasetUtc, fetchedUtc, shortSource, lastModifiedMs }
let realtimeDaemonCache = null;

function quickHash(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || "");
  const step = s.length > 4096 ? Math.floor(s.length / 2048) : 1;
  for (let i = 0; i < s.length; i += step) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return `${s.length}:${h.toString(16)}`;
}

function parseDateMs(val) {
  if (val == null || val === "") return null;
  if (typeof val === "number" && Number.isFinite(val)) {
    if (val > 1e12) return val;
    if (val > 1e9) return val * 1000;
    return null;
  }
  const s = String(val).trim();
  if (!s) return null;
  const isoCandidate = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(s)
    ? s.replace(" ", "T") + "Z"
    : s;
  const ms = Date.parse(isoCandidate);
  return Number.isFinite(ms) ? ms : null;
}

function formatUtcDateTime(msOrStr, includeSeconds = false) {
  const ms = typeof msOrStr === "number" ? msOrStr : parseDateMs(msOrStr);
  if (!ms || !Number.isFinite(ms)) return "Awaiting sync";
  const d = new Date(ms);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  const ss = String(d.getUTCSeconds()).padStart(2, "0");
  return includeSeconds ? `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss} UTC` : `${yyyy}-${mm}-${dd} ${hh}:${mi} UTC`;
}

function formatAgeBadge(ms) {
  if (!ms || !Number.isFinite(ms)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 90) return "just now";
  const m = Math.floor(diffSec / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 365) return `${d}d ago`;
  return `${Math.floor(d / 365)}y+`;
}

function classifyUrlKey(urlStr) {
  const u = String(urlStr || "").toLowerCase();
  if (u.includes("api.gdeltproject.org")) return "gdelt_conflicts";
  if (u.includes("submarinecablemap.com")) return "telecom_cables";
  if (u.includes("api.rainviewer.com") || u.includes("tilecache.rainviewer.com")) return "global_radar";
  if (u.includes("nexrad-n0q") || u.includes("conus_bref")) return "nexrad_radar";
  if (u.includes("mrms_nn") || u.includes("conus_cref")) return "mrms_radar";
  if (u.includes("lightning_detection")) return "glm_lightning";
  if (u.includes("spc_wx_outlks") || u.includes("spc_mcd") || u.includes("lsr")) return "spc_lsr";
  if (u.includes("nhc_tropical") || u.includes("currentstorms.json") || u.includes("stormsurgerisk")) return "nhc_tropical";
  if (u.includes("gibs.earthdata.nasa.gov") && u.includes("wms")) return "global_clouds";
  if (u.includes("star.nesdis.noaa.gov") && (u.includes("goes19") || u.includes("goes16"))) return "goes_east";
  if (u.includes("star.nesdis.noaa.gov") && u.includes("goes18")) return "goes_west";
  if (u.includes("gibs.earthdata.nasa.gov") && (u.includes("viirs") || u.includes("black_marble"))) return "map_night";
  if (u.includes("open-meteo.com") && (u.includes("10hpa") || u.includes("/v1/gfs") || u.includes("/v1/ecmwf") || u.includes("geopotential_height_10"))) return "polar_vortex";
  if (u.includes("api.open-meteo.com") && u.includes("250hpa")) return "jet_streams";
  if (u.includes("api.open-meteo.com") && (u.includes("cape") || u.includes("500hpa"))) return "synoptic_or_conv";
  if (u.includes("marine-api.open-meteo.com")) return "ocean_currents";
  if (u.includes("opensensemap.org") || u.includes("aviationweather.gov/api/data/metar")) return "metar_temps";
  if (u.includes("sdo.gsfc.nasa.gov") || u.includes("soho.nascom.nasa.gov")) return "sun_sdo";
  if (u.includes("services.swpc.noaa.gov/json/solar_regions")) return "sun_regions";
  if (u.includes("water.noaa.gov") || u.includes("riv_gauges")) return "flooding";
  if (u.includes("ovation_aurora") || u.includes("hemi-power")) return "aurora_ovation";
  if (u.includes("weatherradio.org") || u.includes("wxradio.org")) return "nwr_streams";
  if (u.includes("digitraffic.fi") || u.includes("openwaters.io") || u.includes("kystdatahuset.kystverket.no")) return "shipping_ais";
  if (u.includes("celestrak.org") || u.includes("tle.ivanstanojevic.me") || u.includes("db.satnogs.org")) return "sat_tracking";
  if (u.includes("feodotracker.abuse.ch") || u.includes("sslbl.abuse.ch") || u.includes("isc.sans.edu") || u.includes("blocklist.de") || u.includes("emergingthreats.net") || u.includes("cinsscore.com") || u.includes("ip-api.com")) return "cyber_threats";
  if (u.includes("api.tomtom.com/traffic")) return "traffic_flow";
  if (u.includes("publicapi.ohgo.com")) return "traffic_ohgo";
  if (u.includes("prop.kc2g.com") || u.includes("services.swpc.noaa.gov")) return "space_wx";
  if (u.includes("trek.nasa.gov/tiles/moon")) return "lunar_tiles";
  if (u.includes("jet_manifest.json") || u.includes("jet_streams_grid.bin")) return "jet_streams";
  if (u.includes("synoptic_manifest.json") || u.includes("synoptic_grid.bin")) return "synoptic";
  if (u.includes("convective_manifest.json") || u.includes("convective_grid.bin")) return "convective";
  if (u.includes("assets/ocean/manifest.json") || u.includes("ocean_currents_grid.bin")) return "ocean_currents";
  if (u.includes("sst_manifest.json") || u.includes("ocean_sst_grid.bin")) return "ocean_sst";
  if (u.includes("enso_status.json")) return "enso_status";
  if (u.includes("saturn_moons.json")) return "saturn_moons";
  if (u.includes("jupiter_moons.json") || u.includes("assets/jupiter/manifest.json")) return "jupiter_moons";
  return null;
}

function recordFetchChange(key, hash, upstreamMs = null, source = null) {
  if (!key) return;
  const now = Date.now();
  const prev = fetchLedger.get(key);
  let changedMs = prev ? prev.lastChangedMs : now;

  if (upstreamMs && Number.isFinite(upstreamMs)) {
    changedMs = upstreamMs;
  } else if (!prev || (hash && prev.hash !== hash)) {
    changedMs = now;
  }

  fetchLedger.set(key, {
    lastChangedMs: changedMs,
    lastCheckedMs: now,
    datasetUtc: upstreamMs ? new Date(upstreamMs).toISOString() : (prev?.datasetUtc || null),
    source: source || prev?.source || null,
    hash: hash || prev?.hash || null
  });
}

// Non-invasive window.fetch observer to capture exact upstream timestamps & payload changes
function installFetchObserver() {
  if (window.__ACTIVE_DATA_FETCH_WRAPPED || typeof window.fetch !== "function") return;
  window.__ACTIVE_DATA_FETCH_WRAPPED = true;
  const origFetch = window.fetch.bind(window);

  window.fetch = function observedFetch(input, init) {
    const urlStr = typeof input === "string" ? input : (input && input.url) || "";
    const key = classifyUrlKey(urlStr);
    const p = origFetch(input, init);
    if (!key) return p;

    p.then((resp) => {
      if (!resp || !resp.ok) return;
      const lmHeader = resp.headers ? resp.headers.get("last-modified") : null;
      const lmMs = parseDateMs(lmHeader);
      const ct = String((resp.headers && resp.headers.get("content-type")) || "").toLowerCase();

      if (ct.includes("json") || ct.includes("text")) {
        resp.clone().text().then((txt) => {
          let upstreamMs = lmMs;
          if (ct.includes("json") && txt.length < 2_500_000) {
            try {
              const obj = JSON.parse(txt);
              const cand =
                obj?.datasetTimeUtc || obj?.fetchedUtc || obj?.updatedUtc ||
                obj?.updated || obj?.generated || obj?.metadata?.generated ||
                obj?.current?.time || (Array.isArray(obj) ? obj[0]?.current?.time : null) ||
                obj?.radar?.past?.[obj.radar.past.length - 1]?.time;
              const parsed = parseDateMs(cand);
              if (parsed) upstreamMs = parsed;
            } catch (_e) {}
          }
          recordFetchChange(key, quickHash(txt), upstreamMs);
        }).catch(() => recordFetchChange(key, null, lmMs));
      } else {
        const etag = (resp.headers && (resp.headers.get("etag") || resp.headers.get("content-length"))) || "";
        recordFetchChange(key, `${lmHeader || ""}|${etag}`, lmMs);
      }
    }).catch(() => {});

    return p;
  };
}


function installImageObserver() {
  if (window.__ACTIVE_DATA_IMG_WRAPPED) return;
  const desc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
  if (!desc || !desc.set || !desc.get) return;
  window.__ACTIVE_DATA_IMG_WRAPPED = true;

  Object.defineProperty(HTMLImageElement.prototype, "src", {
    configurable: true,
    enumerable: true,
    get() { return desc.get.call(this); },
    set(val) {
      const urlStr = String(val || "");
      const key = classifyUrlKey(urlStr);
      if (key) {
        this.addEventListener("load", () => {
          recordFetchChange(key, urlStr, Date.now());
        }, { once: true });
      }
      return desc.set.call(this, val);
    }
  });
}

function parseSunButtonMeta() {
  const raw = document.getElementById("btn-space-sun-map")?.textContent?.trim() || "";
  let liveUtcIso = null;
  const mTime = raw.match(/LIVE\s+(\d{1,2}):(\d{2})\s*UTC/i);
  if (mTime) {
    const hh = Number(mTime[1]);
    const mi = Number(mTime[2]);
    if (hh >= 0 && hh <= 23 && mi >= 0 && mi <= 59) {
      const now = new Date();
      let ts = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hh, mi, 0);
      if (ts > Date.now() + 10 * 60000) ts -= 86400000;
      liveUtcIso = new Date(ts).toISOString();
    }
  }
  const cleanWave = raw
    .replace(/^[^\w]+/, "")
    .replace(/^SDO\s*Live\s*:\s*/i, "")
    .replace(/^LIVE\s+\d{1,2}:\d{2}\s*UTC\s*:\s*/i, "")
    .trim();
  return {
    wavelength: cleanWave || "AIA 171 Å",
    liveUtcIso
  };
}

let __pvLiveObservedUtc = null;
function resolvePolarVortexUtc() {
  const d = window.__POLAR_VORTEX_STATE || window.__POLAR_VORTEX_DIAG || null;
  if (d) {
    if (typeof d.lastFetchMs === "number" && d.lastFetchMs > 1e12) {
      return new Date(d.lastFetchMs).toISOString();
    }
    const isoCand = d.fetchedUtc || d.updatedUtc || d.lastSyncUtc || d.updatedAt || d.validTime || d.timestampUtc;
    if (typeof isoCand === "string" && isoCand.length >= 16 && !Number.isNaN(Date.parse(isoCand))) {
      return isoCand;
    }
    const hhmm = d.arctic?.updatedUtc || d.antarctic?.updatedUtc || "";
    const m = String(hhmm).match(/^(\d{1,2}):(\d{2})\s*UTC$/i);
    if (m) {
      const now = new Date();
      let ts = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), Number(m[1]), Number(m[2]), 0);
      if (ts > Date.now() + 10 * 60000) ts -= 86400000;
      return new Date(ts).toISOString();
    }
    if (d.arctic || d.antarctic) {
      if (!__pvLiveObservedUtc) __pvLiveObservedUtc = new Date().toISOString();
      return __pvLiveObservedUtc;
    }
  }
  return null;
}

function isBtnOn(id) {
  const el = document.getElementById(id);
  if (!el) return false;
  for (const cls of el.classList) {
    if (cls === "active" || cls.endsWith("-active")) return true;
  }
  return false;
}

async function hydrateLocalManifests() {
  const jobs = [
    ["jet_streams",    "./assets/weather/jet_manifest.json"],
    ["synoptic",       "./assets/weather/synoptic_manifest.json"],
    ["convective",     "./assets/weather/convective_manifest.json"],
    ["ocean_currents", "./assets/ocean/manifest.json"],
    ["ocean_sst",      "./assets/ocean/sst_manifest.json"],
    ["enso_status",    "./assets/ocean/enso_status.json"],
    ["jupiter_moons",  "./assets/jupiter/manifest.json"],
    ["ceres_map",      "./assets/ceres/manifest.json"]
  ];
  await Promise.all(jobs.map(async ([id, path]) => {
    try {
      const r = await fetch(path, { cache: "no-store" });
      if (!r.ok) return;
      const lm = parseDateMs(r.headers.get("last-modified"));
      const data = await r.json();
      const ds = data.datasetTimeUtc || data.fetchedUtc || data.updatedUtc || data.discussionDate || null;
      manifestMeta[id] = {
        datasetUtc: ds,
        fetchedUtc: data.fetchedUtc || null,
        shortSource: data.shortSource || data.source || null,
        lastModifiedMs: parseDateMs(ds) || lm
      };
    } catch (_e) {}
  }));

  try {
    const r = await fetch("./saturn_moons.json", { method: "HEAD", cache: "no-store" });
    if (r.ok) {
      manifestMeta.saturn_moons = { lastModifiedMs: parseDateMs(r.headers.get("last-modified")) };
    }
  } catch (_e) {}
}

async function pollRealtimeDaemonStatus() {
  if (!window.globeDesktopAPI || typeof window.globeDesktopAPI.getRealtimeStatus !== "function") return;
  try {
    realtimeDaemonCache = await window.globeDesktopAPI.getRealtimeStatus();
  } catch (_e) {}
}

function getIpcEntry(channels) {
  if (!window.globeDesktopAPI || typeof window.globeDesktopAPI.getIpcDataLedger !== "function") return null;
  const map = window.globeDesktopAPI.getIpcDataLedger() || {};
  const list = (Array.isArray(channels) ? channels : [channels]).map((c) => String(c || "").toLowerCase());
  let best = null;
  for (const [k, rec] of Object.entries(map)) {
    const kl = k.toLowerCase();
    const matched = list.some((c) => kl === c || (c.startsWith("*") && c.endsWith("*") && c.length > 2 && kl.includes(c.slice(1, -1))) || (c.endsWith("*") && kl.startsWith(c.slice(0, -1))));
    if (matched && rec && (!best || (rec.lastChangedMs || 0) > (best.lastChangedMs || 0))) {
      best = rec;
    }
  }
  return best;
}

function resolveFreshness(opts) {
  const { daemonId, manifestId, ipcChannels, fetchKey, diagUtc, staticLabel, liveContinuous } = opts;

  if (liveContinuous) {
    return {
      text: formatUtcDateTime(Date.now(), true),
      dot: "#22d3ee",
      tag: "LIVE",
      title: "Continuously computed in real time from UTC clock"
    };
  }

  let bestMs = null;
  let checkedMs = null;
  let note = "";

  if (diagUtc) {
    const ms = parseDateMs(diagUtc);
    if (ms && (!bestMs || ms > bestMs)) bestMs = ms;
  }
  if (daemonId && realtimeDaemonCache?.jobs?.[daemonId]) {
    const dj = realtimeDaemonCache.jobs[daemonId];
    const ms = parseDateMs(dj.datasetUtc);
    if (ms && (!bestMs || ms > bestMs)) bestMs = ms;
    if (dj.status === "fetching") note = " (updating...)";
  }
  if (manifestId && manifestMeta[manifestId]?.lastModifiedMs) {
    const ms = manifestMeta[manifestId].lastModifiedMs;
    if (!bestMs || ms > bestMs) bestMs = ms;
  }
  if (ipcChannels) {
    const rec = getIpcEntry(ipcChannels);
    if (rec) {
      if (rec.lastChangedMs && (!bestMs || rec.lastChangedMs > bestMs)) bestMs = rec.lastChangedMs;
      checkedMs = rec.lastCheckedMs || checkedMs;
    }
  }
  if (fetchKey && typeof window !== "undefined" && window.__IMAGE_CAPTURE_REGISTRY?.[fetchKey]) {
    const imgReg = window.__IMAGE_CAPTURE_REGISTRY[fetchKey];
    const ms = parseDateMs(imgReg.capturedUtc || imgReg.ms);
    if (ms && (!bestMs || ms > bestMs)) bestMs = ms;
  }
  if (fetchKey && fetchLedger.has(fetchKey)) {
    const rec = fetchLedger.get(fetchKey);
    if (rec.lastChangedMs && (!bestMs || rec.lastChangedMs > bestMs)) bestMs = rec.lastChangedMs;
    checkedMs = rec.lastCheckedMs || checkedMs;
  }

  if (bestMs) {
    const ageMin = (Date.now() - bestMs) / 60000;
    const dot = ageMin < 180 ? "#4ade80" : ageMin < 1440 ? "#facc15" : "#fb923c";
    const ageTxt = formatAgeBadge(bestMs);
    const localStr = new Date(bestMs).toLocaleString();
    const chkStr = checkedMs ? ` • Last polled: ${formatUtcDateTime(checkedMs, true)}` : "";
    return {
      text: `${formatUtcDateTime(bestMs)}${note}`,
      age: ageTxt,
      dot,
      title: `Captured / Updated: ${localStr} local (${formatUtcDateTime(bestMs, true)})${chkStr}`
    };
  }

  if (staticLabel) {
    return {
      text: staticLabel,
      dot: "#60a5fa",
      tag: "REF",
      title: `Reference dataset vintage: ${staticLabel}`
    };
  }

  return {
    text: "Pending first update",
    dot: "#94a3b8",
    title: "Layer active; waiting for first payload timestamp"
  };
}

function getActiveViewDescriptor() {
  const ctx = String(document.body?.dataset?.uiContext || "OVERVIEW_250AU").toUpperCase();
  const nav = window.__SPACE_NAV || window.__SPACE_NAVIGATOR || window.__UNIFIED_SPACE_NAV;
  const rawNavId = String((nav && (nav.focusedBodyId || nav.focusId || (nav.focusedBody && nav.focusedBody.id))) || "");
  const bcEl = document.getElementById("space-breadcrumbs");
  let bcLast = "";
  if (bcEl) {
    const parts = Array.from(bcEl.querySelectorAll("button, span")).map((n) => n.textContent.trim()).filter(Boolean);
    bcLast = parts.length ? parts[parts.length - 1] : bcEl.textContent.trim();
  }

  const stripSymbols = (s) => String(s || "").replace(/[›>/]/g, "").replace(/^[^a-zA-Z0-9]+/, "").trim();
  const cleanBc = stripSymbols(bcLast);
  const cleanNav = stripSymbols(rawNavId);
  const normId = (cleanNav || cleanBc || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

  if (ctx === "EARTH") return { ctx, focusId: "earth", title: "Earth Map" };
  if (ctx === "BEPICOLOMBO") return { ctx, focusId: "bepicolombo", title: "BepiColombo (ESA / JAXA)" };
  if (ctx === "MOON") return { ctx, focusId: "moon", title: "Moon" };
  if (ctx === "OVERVIEW_250AU") return { ctx, focusId: "overview_250au", title: "250 AU Solar System" };
  if (ctx === "SUN" || normId === "sun") return { ctx: "SUN", focusId: "sun", title: "Sun" };
  if (ctx === "MERCURY" || normId === "mercury") return { ctx: "MERCURY", focusId: "mercury", title: "Mercury" };
  if (ctx === "VENUS" || normId === "venus") return { ctx: "VENUS", focusId: "venus", title: "Venus" };
  if (ctx === "MARS" || normId === "mars") return { ctx: "MARS", focusId: "mars", title: "Mars" };
  if (ctx === "CERES" || normId === "ceres") return { ctx: "CERES", focusId: "ceres", title: "Ceres" };
  if (ctx === "JUPITER" || normId === "jupiter") return { ctx: "JUPITER", focusId: "jupiter", title: "Jupiter" };
  if (ctx === "SATURN" || normId === "saturn") return { ctx: "SATURN", focusId: "saturn", title: "Saturn" };

  return { ctx, focusId: normId || "space body", title: cleanBc || cleanNav || "Space View" };
}

function collectViewDataItems(view) {
  const rows = [];
  const add = (name, meta) => rows.push({ name, ...meta });

  // ==========================================================================
  // 1. EARTH VIEW
  // ==========================================================================
  if (view.ctx === "EARTH") {
    // Active Base Map
    if (isBtnOn("btn-map-sat")) {
      add("Base: Esri World Imagery", resolveFreshness({ ipcChannels: "osm:fetchTile", staticLabel: "Esri Satellite Imagery" }));
    } else if (isBtnOn("btn-map-topo")) {
      add("Base: OpenTopoMap", resolveFreshness({ ipcChannels: "osm:fetchTile", staticLabel: "OpenTopoMap Contours" }));
    } else if (isBtnOn("btn-map-usgs")) {
      add("Base: USGS National Topo", resolveFreshness({ ipcChannels: "osm:fetchTile", staticLabel: "USGS Topo Quads" }));
    } else if (isBtnOn("btn-map-night")) {
      add("Base: NASA VIIRS Night Lights", resolveFreshness({ fetchKey: "map_night", staticLabel: "NASA Black Marble" }));
    } else {
      add("Base: OpenStreetMap Tiles", resolveFreshness({ ipcChannels: "osm:fetchTile", staticLabel: "OSM Live Tiles" }));
    }

    if (isBtnOn("btn-terminator") || isBtnOn("btn-night-tint")) {
      add("Solar Terminator & Night", resolveFreshness({ liveContinuous: true }));
    }
    if (isBtnOn("btn-osm-3d")) {
      const zTxt = document.getElementById("tile-z-readout")?.textContent || "";
      const zNum = Number(zTxt.replace(/[^0-9]/g, "")) || 0;
      const altTxt = document.getElementById("val-zoom")?.textContent?.trim() || "";
      let altKm = null;
      const mKm = altTxt.match(/([0-9,.]+)\s*km/i);
      const mM = altTxt.match(/([0-9,.]+)\s*m\b/i);
      if (mKm) altKm = Number(mKm[1].replace(/,/g, ""));
      else if (mM) altKm = Number(mM[1].replace(/,/g, "")) / 1000.0;

      const d3d = window.__OSM_3D_BUILDINGS_DIAG || null;
      const bldFresh = resolveFreshness({
        ipcChannels: ["osm:fetchOverpass", "osm:fetchBuildings", "*overpass*"],
        fetchKey: "osm_3d",
        diagUtc: d3d?.updatedUtc || null
      });
      const isPending = !bldFresh || bldFresh.tag === "PENDING" || /pending/i.test(bldFresh.text || "");
      const outOfRange = (zNum > 0 && zNum < 15) && (altKm === null || altKm > 3.5);

      if (d3d?.fetching && isPending) {
        add("3D OSM Buildings", { text: "Fetching Overpass...", dot: "#38bdf8", tag: "SYNC" });
      } else if (isPending && outOfRange) {
        add("3D OSM Buildings", { text: "Idle (Zoom Z15+)", dot: "#64748b", tag: "IDLE" });
      } else {
        const label = (d3d && d3d.buildingCount > 0)
          ? `3D OSM Buildings (${d3d.buildingCount})`
          : "3D OSM Buildings";
        add(label, bldFresh);
      }
    }

    // Real-Time Traffic Feeds (TomTom Flow Tiles & OHGO Incidents/Delays/Cameras)
    if (isBtnOn("btn-traffic-flow")) {
      const tDiag = window.__TRAFFIC_DIAGNOSTICS || null;
      const missingTomTom = Array.isArray(tDiag?.missingKeys) && tDiag.missingKeys.includes("tomtomApiKey");
      const zTxt = document.getElementById("tile-z-readout")?.textContent || "";
      const zNum = Number(zTxt.replace(/[^0-9]/g, "")) || 0;
      if (missingTomTom) {
        add("TomTom Live Traffic Flow", { text: "Key Needed (Local Config)", dot: "#f59e0b", tag: "CFG" });
      } else if (zNum > 0 && zNum < 9 && (!tDiag || tDiag.tileCount === 0)) {
        add("TomTom Live Traffic Flow", { text: "Idle (Zoom Z9+)", dot: "#64748b", tag: "IDLE" });
      } else {
        const flowLabel = (tDiag && tDiag.tileCount > 0) ? `TomTom Traffic Flow (${tDiag.tileCount} tiles)` : "TomTom Traffic Flow";
        add(flowLabel, resolveFreshness({
          ipcChannels: ["traffic:fetchTomTomTile"],
          fetchKey: "traffic_flow",
          diagUtc: tDiag?.flowLastSyncUtc || null
        }));
      }
    }
    if (isBtnOn("btn-traffic-ohgo-incidents")) {
      const tDiag = window.__TRAFFIC_DIAGNOSTICS || null;
      const missingOhgo = Array.isArray(tDiag?.missingKeys) && tDiag.missingKeys.includes("ohgoApiKey");
      if (missingOhgo) {
        add("OHGO Incidents & Delays", { text: "Key Needed (Local Config)", dot: "#f59e0b", tag: "CFG" });
      } else {
        const incCount = (tDiag?.incidentCount || 0) + (tDiag?.delayCount || 0);
        add(incCount > 0 ? `OHGO Incidents/Delays (${incCount})` : "OHGO Incidents & Delays", resolveFreshness({
          ipcChannels: ["traffic:fetchOhgo"],
          fetchKey: "traffic_ohgo",
          diagUtc: tDiag?.ohgoLastSyncUtc || null
        }));
      }
    }
    if (isBtnOn("btn-traffic-ohgo-cameras")) {
      const tDiag = window.__TRAFFIC_DIAGNOSTICS || null;
      const missingOhgo = Array.isArray(tDiag?.missingKeys) && tDiag.missingKeys.includes("ohgoApiKey");
      if (missingOhgo) {
        add("OHGO Highway Cameras", { text: "Key Needed (Local Config)", dot: "#f59e0b", tag: "CFG" });
      } else {
        add(tDiag?.cameraCount > 0 ? `OHGO Highway Cameras (${tDiag.cameraCount})` : "OHGO Highway Cameras", resolveFreshness({
          ipcChannels: ["traffic:fetchOhgo"],
          fetchKey: "traffic_ohgo",
          diagUtc: tDiag?.ohgoLastSyncUtc || null
        }));
      }
    }

    // Weather & Ocean Layers
    if (isBtnOn("btn-radar-nexrad")) {
      add("US NEXRAD Radar (N0Q)", resolveFreshness({ ipcChannels: ["weather:getRadarMeta", "weather:fetchRadarTile", "radar:fetchMeta"], fetchKey: "nexrad_radar" }));
    }
    if (isBtnOn("btn-radar-global")) {
      add("Global Weather Radar", resolveFreshness({ ipcChannels: ["weather:getRadarMeta", "radar:fetchMeta"], fetchKey: "global_radar" }));
    }
    if (isBtnOn("btn-nws-alerts")) {
      add("NWS Active Alerts", resolveFreshness({ ipcChannels: "weather:fetchAlerts" }));
    }
    if (isBtnOn("btn-usgs-quakes")) {
      add("USGS Earthquakes (M2.5+)", resolveFreshness({ ipcChannels: "usgs:fetchEarthquakes" }));
    }
    if (isBtnOn("btn-wx-clouds")) {
      add("4K Global Clouds (NASA GIBS)", resolveFreshness({ fetchKey: "global_clouds" }));
    }
    if (isBtnOn("btn-wx-temps")) {
      add("Worldwide METAR Air Temps", resolveFreshness({ ipcChannels: ["fetch-global-metar-temps", "weather:fetchObservations"], fetchKey: "metar_temps" }));
    }
    if (isBtnOn("btn-wx-wind")) {
      add("Surface Wind Vectors", resolveFreshness({ ipcChannels: ["weather:fetchObservations", "fetch-global-metar-temps"], fetchKey: "metar_temps" }));
    }
    if (isBtnOn("btn-wx-vortex")) {
      add("Polar Vortex (GFS/ECMWF)", resolveFreshness({ fetchKey: "polar_vortex", diagUtc: resolvePolarVortexUtc() }));
    }
    if (isBtnOn("btn-wx-jetstream")) {
      add("Jet Streams (250/300 hPa)", resolveFreshness({
        daemonId: "jet_streams",
        manifestId: "jet_streams",
        fetchKey: "jet_streams",
        diagUtc: window.__JET_STREAM_DIAG?.datasetTimeUtc || window.__JET_STREAM_DIAG?.fetchedUtc
      }));
    }
    if (isBtnOn("btn-wx-fronts")) {
      add("NOAA WPC Surface Fronts", resolveFreshness({ ipcChannels: "weather:fetchFronts" }));
    }
    if (isBtnOn("btn-wx-ocean")) {
      add("Global Ocean Currents", resolveFreshness({ daemonId: "ocean_currents", manifestId: "ocean_currents", fetchKey: "ocean_currents" }));
    }
    if (isBtnOn("btn-wx-sst")) {
      add("Global Ocean SST (OISST)", resolveFreshness({ daemonId: "ocean_sst_enso", manifestId: "ocean_sst", fetchKey: "ocean_sst" }));
    }
    if (isBtnOn("btn-wx-enso")) {
      add("NOAA CPC ENSO Index", resolveFreshness({ daemonId: "ocean_sst_enso", manifestId: "enso_status", fetchKey: "enso_status" }));
    }
    if (isBtnOn("btn-wx-500hpa")) {
      add("500 hPa Height & Vorticity", resolveFreshness({ daemonId: "synoptic", manifestId: "synoptic", fetchKey: "synoptic" }));
    }
    if (isBtnOn("btn-wx-mslp")) {
      add("MSLP & 3h Tendency", resolveFreshness({ daemonId: "synoptic", manifestId: "synoptic", fetchKey: "synoptic" }));
    }
    if (isBtnOn("btn-wx-llj850")) {
      add("850 hPa Low-Level Jet", resolveFreshness({ daemonId: "synoptic", manifestId: "synoptic", fetchKey: "synoptic" }));
    }
    if (isBtnOn("btn-wx-ivt")) {
      add("Atmospheric Rivers / IVT", resolveFreshness({ daemonId: "synoptic", manifestId: "synoptic", fetchKey: "synoptic" }));
    }
    if (isBtnOn("btn-wx-mrms")) {
      add("NOAA MRMS 1km Storm", resolveFreshness({ fetchKey: "mrms_radar" }));
    }
    if (isBtnOn("btn-wx-glm")) {
      add("GOES-19/18 GLM Flash Density", resolveFreshness({ fetchKey: "glm_lightning" }));
    }
    if (isBtnOn("btn-wx-lightning")) {
      const sevSt = window.__SEVERE_TROPICAL_STATE;
      const connected = Boolean(sevSt && sevSt.wsConnected);
      const rate = sevSt && Number.isFinite(sevSt.strikeCountMin) ? sevSt.strikeCountMin : 0;
      add("Live Global Lightning (Blitzortung)", {
        text: connected ? `WebSocket • ${rate}/min` : "Connecting WebSocket...",
        dot: connected ? "#4ade80" : "#facc15",
        tag: connected ? "LIVE" : "SYNC",
        title: connected
          ? `Blitzortung real-time WebSocket stream active (${rate} strikes/min, 15-min persistence)`
          : "Connecting to Blitzortung real-time lightning WebSocket..."
      });
    }
    if (isBtnOn("btn-wx-conv")) {
      add("Convective CAPE/Shear/STP", resolveFreshness({ daemonId: "convective", manifestId: "convective", fetchKey: "convective" }));
    }
    if (isBtnOn("btn-wx-spc")) {
      add("NOAA SPC Outlooks & LSRs", resolveFreshness({ fetchKey: "spc_lsr" }));
    }
    if (isBtnOn("btn-wx-tropical")) {
      add("NOAA NHC Tropical Cyclones", resolveFreshness({ fetchKey: "nhc_tropical" }));
    }
    if (isBtnOn("btn-wx-flooding")) {
      add("NOAA NWPS River Flooding", resolveFreshness({ ipcChannels: ["weather:fetchFloodGauges", "weather:fetchGaugeDetail"], fetchKey: "flooding", staticLabel: "NOAA NWPS / NWS" }));
    }
    if (isBtnOn("btn-wx-auroras")) {
      add("NOAA SWPC Aurora OVATION", resolveFreshness({ ipcChannels: "swpc:fetchAuroraOvation", fetchKey: "aurora_ovation", staticLabel: "NOAA SWPC OVATION" }));
    }
    if (isBtnOn("btn-wx-goes-east")) {
      const gSt = window.__GOES_SAT_STATE?.east;
      add(`GOES-East ABI (${gSt?.product || "GEOCOLOR"})`, resolveFreshness({
        fetchKey: "goes_east",
        diagUtc: gSt?.capturedUtc,
        staticLabel: "NOAA NESDIS STAR GOES-19"
      }));
    }
    if (isBtnOn("btn-wx-goes-west")) {
      const gSt = window.__GOES_SAT_STATE?.west;
      add(`GOES-West ABI (${gSt?.product || "GEOCOLOR"})`, resolveFreshness({
        fetchKey: "goes_west",
        diagUtc: gSt?.capturedUtc,
        staticLabel: "NOAA NESDIS STAR GOES-18"
      }));
    }

    // Tracking, Infrastructure & Geopolitics
    if (isBtnOn("btn-iss-track")) {
      add("ISS Live Orbit (NORAD 25544)", resolveFreshness({ ipcChannels: "iss:fetchTelemetry" }));
    }
    if (isBtnOn("btn-tiangong-telemetry-toggle")) {
      add("Tiangong (CSS • CATNR 48274)", window.__TIANGONG_LAST_UPDATE_MS
        ? resolveFreshness({ diagMs: window.__TIANGONG_LAST_UPDATE_MS, staticLabel: "CelesTrak GP" })
        : resolveFreshness({ liveContinuous: true }));
    }
    if (isBtnOn("btn-shipping-ais")) {
      const shipSt = window.__MARITIME_SHIPPING_ENGINE?.getState?.();
      const vCnt = shipSt?.vessels?.length || 0;
      add("Ships & Marine Traffic (AIS)", resolveFreshness({
        ipcChannels: "shipping:fetchAis",
        fetchKey: "shipping_ais",
        fetchedMs: shipSt?.lastFetchMs,
        staticLabel: vCnt ? `${vCnt.toLocaleString()} Vessels (${shipSt.source || "Multi-AIS"})` : "OpenWaters / Kystdatahuset / Digitraffic"
      }));
    }
    if (window.__KML_KMZ_ENGINE?.getLayers?.().length > 0) {
      const kLayers = window.__KML_KMZ_ENGINE.getLayers();
      const kStats = window.__KML_KMZ_ENGINE.getFilteredStats?.();
      const kPts = kStats ? ` • ${kStats.shown}/${kStats.total} pts` : "";
      const latestMs = kLayers.reduce((m, l) => Math.max(m, Number(l?.loadedAtMs) || 0), 0);
      add(`KML/KMZ Layers (${kLayers.length}${kPts})`, resolveFreshness({
        diagMs: latestMs > 0 ? latestMs : undefined,
        staticLabel: "Local KML/KMZ Overlay"
      }));
    }
    if (isBtnOn("btn-adsb")) {
      add("Aircraft (Multi-Feed ADS-B)", resolveFreshness({
        ipcChannels: "adsb:fetchAircraft",
        staticLabel: "adsb.lol + adsb.fi + airplanes.live + OpenSky"
      }));
    }
    if (isBtnOn("btn-cyber-attacks")) {
      const cySummary = window.__CYBER_ATTACKS_ENGINE?.getLedgerSummary?.();
      const aCnt = cySummary?.count || 0;
      add("Live Cyber Attacks Telemetry", resolveFreshness({
        ipcChannels: ["cyber:fetchThreats"],
        fetchKey: "cyber_threats",
        fetchedMs: cySummary?.fetchedMs,
        staticLabel: aCnt ? `${aCnt} Arcs (${cySummary?.source || "Public Feeds"})` : "Feodo / DShield / Blocklist.de"
      }));
    }
    if (isBtnOn("btn-overlay-infra")) {
      add("Power Grid & DOE Outages", resolveFreshness({ ipcChannels: "powerGrid:fetchBbox" }));
    }
    if (isBtnOn("btn-telecom-cables")) {
      add("Global Telecom Fiber Cables", resolveFreshness({ fetchKey: "telecom_cables", staticLabel: "TeleGeography + Optical Sim" }));
    }
    if (isBtnOn("btn-military-conflicts")) {
      add("Military Conflicts & GDELT", resolveFreshness({ fetchKey: "gdelt_conflicts", staticLabel: "Built-in Frontlines + GDELT" }));
    }
    const satSummary = window.__SATELLITE_TRACKING_ENGINE?.getLedgerSummary?.();
    if (isBtnOn("btn-track-starlink")) {
      const cnt = satSummary?.starlink?.count || 0;
      add("Starlink Constellation (CelesTrak GP)", resolveFreshness({
        ipcChannels: ["tracking:fetchSatellites"],
        fetchedMs: satSummary?.starlink?.fetchedMs,
        staticLabel: cnt ? `${cnt.toLocaleString()} Active Sats` : "CelesTrak / TLE API"
      }));
    }
    if (isBtnOn("btn-track-csshq")) {
      const st = satSummary?.csshq?.status || "NORAD 67689 • 2026-024A";
      add("Chinese Space Plane (CSSHQ · 67689)", resolveFreshness({
        ipcChannels: ["tracking:fetchSatellites"],
        fetchedMs: satSummary?.csshq?.fetchedMs,
        staticLabel: st
      }));
    }
    if (isBtnOn("btn-track-noaa-wx")) {
      const cnt = satSummary?.noaa?.count || 9;
      add("NOAA Weather Satellites (JPSS/GOES)", resolveFreshness({
        ipcChannels: ["tracking:fetchSatellites"],
        fetchedMs: satSummary?.noaa?.fetchedMs,
        staticLabel: `${cnt} Polar & GEO Sats`
      }));
    }

    // Radio & Spectrum Layers
    if (isBtnOn("btn-hf-sites")) add("0–30 MHz EiBi / NDB / FCC HF", resolveFreshness({ daemonId: "us_hf_ndb", ipcChannels: ["hf:fetchEibi", "eibi:fetch", "radio:fetchHf"], staticLabel: "EiBi + US NDB/HF" }));
    if (isBtnOn("btn-ubersdr")) add("Live Web SDR Network", resolveFreshness({ ipcChannels: ["sdr:fetchUberSdr", "ubersdr:fetch", "radio:fetchWebSdrs"] }));
    if (isBtnOn("btn-lw-towers")) add("LF Longwave Broadcast", resolveFreshness({ staticLabel: "Global LF Registry" }));
    if (isBtnOn("btn-am-towers")) add("FCC AM Broadcast Towers", resolveFreshness({ daemonId: "fcc_am", ipcChannels: ["fcc:fetchAm", "radio:fetchAm"], staticLabel: "FCC AM Database" }));
    if (isBtnOn("btn-tis-am")) add("FCC Part 90.242 TIS (AM)", resolveFreshness({ daemonId: "fcc_tis", staticLabel: "FCC Part 90.242 Catalog" }));
    if (isBtnOn("btn-fm-towers")) add("FCC FM Broadcast Towers", resolveFreshness({ daemonId: "fcc_fm", ipcChannels: ["fcc:fetchFm", "radio:fetchFm"], staticLabel: "FCC FM Database" }));
    if (isBtnOn("btn-tv-towers")) add("FCC TV Broadcast (Ch 2–36)", resolveFreshness({ daemonId: "fcc_tv", staticLabel: "FCC TV Database" }));
    if (isBtnOn("btn-swpc-muf")) add("Space WX / MUF / foF2", resolveFreshness({ ipcChannels: ["swpc:fetchSpaceWeather", "swpc:fetchKc2gMap"], fetchKey: "kc2g_muf_map" }));
    if (isBtnOn("btn-nwr")) add("NOAA Weather Radio + Streams", resolveFreshness({ ipcChannels: "nwr:fetchStreams", fetchKey: "nwr_streams", staticLabel: "NOAA NWR + GWES Audio" }));
    if (isBtnOn("btn-ham")) add("2m/70cm Ham Repeaters", resolveFreshness({ ipcChannels: ["ham:fetchRepeaters", "radio:fetchHam"], staticLabel: "HearHam / Seed Catalog" }));
    if (isBtnOn("btn-uls-pw") || isBtnOn("btn-uls-ig") || isBtnOn("btn-uls-mw") || isBtnOn("btn-retail") || isBtnOn("btn-airband")) {
      add("FCC ULS / VHF-UHF Services", resolveFreshness({ daemonId: "fcc_uls", ipcChannels: ["uls:fetchArea", "fcc:fetchUls"], staticLabel: "FCC ULS / HIFLD" }));
    }
    if (isBtnOn("btn-cen-places") || isBtnOn("btn-cen-twp") || isBtnOn("btn-cen-cnty") || isBtnOn("btn-cen-tracts")) {
      add("US Census 2020 TIGERweb", resolveFreshness({ ipcChannels: ["census:fetchArea", "census:fetch"], staticLabel: "2020 Decennial Census" }));
    }

    return rows;
  }

  // ==========================================================================
  // 1B. BEPICOLOMBO 3D INSPECTION VIEW
  // ==========================================================================
  if (view.ctx === "BEPICOLOMBO") {
    add("BepiColombo Hermean Telemetry", resolveFreshness({ liveContinuous: true }));
    add("MPO / MOSIF / Mio Stack Model", resolveFreshness({ staticLabel: "ESA / JAXA ESTEC Hardware" }));
    add("ESA/JAXA Hardware Imagery", resolveFreshness({ fetchKey: "bepicolombo_photos", staticLabel: "ESA / JAXA Archive" }));
    return rows;
  }

  // ==========================================================================
  // 2. MOON VIEW
  // ==========================================================================
  if (view.ctx === "MOON") {
    add("Lunar Ephemeris & Phase", resolveFreshness({ liveContinuous: true }));
    add("8 Lunar Orbiters (Kepler)", resolveFreshness({ liveContinuous: true }));
    add("NASA LRO WAC Moon Tiles", resolveFreshness({ ipcChannels: ["moon:fetchTile", "moon:fetchTexture"], fetchKey: "lunar_tiles", staticLabel: "NASA LRO WAC v02" }));
    add("Apollo / Artemis Sites", resolveFreshness({ staticLabel: "NASA Lunar Site Catalog" }));
    return rows;
  }

  // ==========================================================================
  // 3. 250 AU SOLAR SYSTEM OVERVIEW
  // ==========================================================================
  if (view.ctx === "OVERVIEW_250AU") {
    const simTxt = document.getElementById("space-time-readout")?.textContent?.trim();
    const isWarped = simTxt && /\d{4}-\d{2}-\d{2}/.test(simTxt) && !document.getElementById("btn-space-time-speed")?.textContent?.includes("Live");
    add("J2000 Solar System Ephemeris", isWarped
      ? { text: `Sim ${simTxt}`, dot: "#38bdf8", tag: "SIM", title: "Accelerated Keplerian ephemeris" }
      : resolveFreshness({ liveContinuous: true })
    );
    add("Voyager / Pioneer / NH Probes", resolveFreshness({ liveContinuous: true }));
    if (isBtnOn("btn-space-belts")) {
      add("Asteroid, Kuiper & Heliopause", resolveFreshness({ staticLabel: "JPL/IBEX Heliosphere Model" }));
    }
    add("Celestial Starfield & Milky Way", resolveFreshness({ staticLabel: "Hipparcos / Gaia Star Map" }));
    return rows;
  }

  // ==========================================================================
  // 4. SUN, PLANETS, DWARF PLANETS & MOONS VIEWS
  // ==========================================================================
  const simTxt = document.getElementById("space-time-readout")?.textContent?.trim();
  const spdTxt = document.getElementById("btn-space-time-speed")?.textContent?.trim() || "1× Live";
  const isLiveSpeed = spdTxt.toLowerCase().includes("live") || spdTxt === "1×";

  add(`${view.title} Ephemeris`, isLiveSpeed
    ? resolveFreshness({ liveContinuous: true })
    : { text: `Sim ${simTxt || "Active"} (${spdTxt})`, dot: "#38bdf8", tag: "SIM", title: "Time-warped orbital simulation" }
  );

  if (view.ctx === "SUN" || view.focusId === "sun") {
    const sunMeta = parseSunButtonMeta();
    const sunDiagUtc =
      sunMeta.liveUtcIso ||
      window.__SUN_SDO_DIAG?.fetchedUtc ||
      window.__SUN_DIAG?.fetchedUtc ||
      null;
    add(`NASA SDO (${sunMeta.wavelength})`, resolveFreshness({
      ipcChannels: ["sun:*", "sdo:*"],
      fetchKey: "sun_sdo",
      diagUtc: sunDiagUtc,
      staticLabel: "NASA SDO Latest"
    }));
    add("NOAA SWPC Sunspots", resolveFreshness({
      ipcChannels: ["sun:*", "swpc:*"],
      fetchKey: "sun_regions",
      diagUtc: sunDiagUtc,
      staticLabel: "NOAA SWPC Regions"
    }));
  } else if (view.ctx === "MERCURY" || view.focusId === "mercury") {
    const lbl = document.getElementById("btn-space-mercury-map")?.textContent?.replace(/^☿\s*Map:\s*/, "") || "8K True Color";
    const simMs = window.__SPACE_SIM_STATE?.simTimeMs || Date.now();
    const isSeparated = simMs >= Date.UTC(2026, 11, 9, 18, 0, 0);
    if (isSeparated) {
      add("BepiColombo MPO (ESA)", isLiveSpeed
        ? resolveFreshness({ liveContinuous: true })
        : { text: `Sim ${simTxt || "Active"}`, dot: "#38bdf8", tag: "SIM" }
      );
      add("BepiColombo Mio (JAXA)", isLiveSpeed
        ? resolveFreshness({ liveContinuous: true })
        : { text: `Sim ${simTxt || "Active"}`, dot: "#facc15", tag: "SIM" }
      );
    } else {
      add("BepiColombo (MPO + Mio)", isLiveSpeed
        ? resolveFreshness({ liveContinuous: true })
        : { text: `Sim ${simTxt || "75h Capture"}`, dot: "#38bdf8", tag: "SIM" }
      );
    }
    add(`Surface (${lbl})`, resolveFreshness({ staticLabel: "NASA MESSENGER (2015)" }));
    add("Mercury Landmarks Catalog", resolveFreshness({ staticLabel: "IAU / MESSENGER Catalog" }));
  } else if (view.ctx === "VENUS" || view.focusId === "venus") {
    const lbl = document.getElementById("btn-space-venus-map")?.textContent?.replace(/^♁\s*Map:\s*/, "") || "8K Surface";
    const simMs = window.__SPACE_SIM_STATE?.simTimeMs || Date.now();
    if (Math.abs(simMs - Date.UTC(2026, 11, 24, 12, 0, 0)) <= 120 * 86400000) {
      add("Solar Orbiter (Dec 24 Flyby)", isLiveSpeed
        ? resolveFreshness({ liveContinuous: true })
        : { text: `Sim ${simTxt || "Active"}`, dot: "#38bdf8", tag: "SIM" }
      );
    }
    if (simMs >= Date.UTC(2028, 6, 19, 0, 0, 0)) {
      add("ISRO VOM (Shukrayaan)", { text: `Sim ${simTxt || "2028+"}`, dot: "#fb923c", tag: "SIM" });
    }
    if (simMs >= Date.UTC(2034, 0, 1, 0, 0, 0)) {
      add("ESA EnVision Orbiter", { text: `Sim ${simTxt || "2034+"}`, dot: "#a78bfa", tag: "SIM" });
    }
    add("Akatsuki (Derelict 2025)", resolveFreshness({ staticLabel: "JAXA Ended 2025-09-18" }));
    add(`Surface (${lbl})`, resolveFreshness({ staticLabel: "NASA Magellan / Akatsuki" }));
    add("Venus Landmarks Catalog", resolveFreshness({ staticLabel: "IAU / Magellan SAR" }));
  } else if (view.ctx === "MARS" || view.focusId === "mars" || view.focusId === "phobos" || view.focusId === "deimos") {
    const lbl = document.getElementById("btn-space-mars-map")?.textContent?.replace(/^♂\s*Map:\s*/, "") || "8K Surface";
    const orbFresh = isLiveSpeed
      ? resolveFreshness({ liveContinuous: true })
      : { text: `Sim ${simTxt || "Active"}`, dot: "#38bdf8", tag: "SIM" };
    add("MRO (NASA) • 255×320 km", orbFresh);
    add("MAVEN (NASA) • Aeronomy", orbFresh);
    add("Mars Express (ESA)", orbFresh);
    add("ExoMars TGO (ESA)", orbFresh);
    add("Hope / Al-Amal (UAE)", orbFresh);
    add("Perseverance (Jezero)", orbFresh);
    add("Curiosity (Gale Crater)", orbFresh);
    add(`Surface (${lbl})`, resolveFreshness({ staticLabel: "NASA MOLA / Viking / THEMIS" }));
    add("Mars Landmarks & Moons", resolveFreshness({ staticLabel: "IAU / Phobos & Deimos" }));
  } else if (view.ctx === "CERES" || view.focusId === "ceres") {
    const lbl = document.getElementById("btn-space-ceres-map")?.textContent?.replace(/^⚳\s*Map:\s*/, "") || "4K Dawn Surface";
    add(`Ceres Map (${lbl})`, resolveFreshness({ manifestId: "ceres_map", staticLabel: "NASA Dawn HAMO (2018)" }));
  } else if (view.ctx === "JUPITER" || view.focusId === "jupiter" || ["io", "europa", "ganymede", "callisto", "amalthea"].includes(view.focusId)) {
    const lbl = document.getElementById("btn-space-jupiter-map")?.textContent?.replace(/^♃\s*Map:\s*/, "") || "8K True Color";
    if (isBtnOn("btn-space-jupiter-moons")) {
      add("115 Jovian Moons Pos.", isLiveSpeed
        ? resolveFreshness({ liveContinuous: true })
        : { text: `Sim ${simTxt || "Active"}`, dot: "#38bdf8", tag: "SIM" }
      );
      add("Jovian Moon Catalog", resolveFreshness({ manifestId: "jupiter_moons", fetchKey: "jupiter_moons", staticLabel: "IAU / MPC Catalog" }));
    }
    add(`Jupiter (${lbl})`, resolveFreshness({ staticLabel: "NASA Cassini / Juno" }));
  } else if (
    view.ctx === "SATURN" || view.focusId === "saturn" ||
    ["mimas", "enceladus", "tethys", "dione", "rhea", "titan", "hyperion", "iapetus", "phoebe"].includes(view.focusId)
  ) {
    const lbl = document.getElementById("btn-space-saturn-map")?.textContent?.replace(/^♄\s*Map:\s*/, "") || "8K Cassini Color";
    const cnt = window.__SATURN_HIRES_DIAG?.totalCatalogMoons || 293;
    if (isBtnOn("btn-space-saturn-moons")) {
      add(`${cnt} Saturnian Moons Pos.`, isLiveSpeed
        ? resolveFreshness({ liveContinuous: true })
        : { text: `Sim ${simTxt || "Active"}`, dot: "#38bdf8", tag: "SIM" }
      );
      add("Saturn Moon Catalog", resolveFreshness({ manifestId: "saturn_moons", fetchKey: "saturn_moons", staticLabel: "IAU/MPC 2026 Catalog" }));
    }
    add(`Saturn & Rings (${lbl})`, resolveFreshness({ staticLabel: "NASA/JPL Cassini (2017)" }));
    add("8 Cassini Moon Maps", resolveFreshness({ staticLabel: "JPL PIA18434–39 / 22770" }));
  } else if (view.focusId === "uranus" || ["miranda", "ariel", "umbriel", "titania", "oberon"].includes(view.focusId)) {
    add("Uranian Moons Orbits", isLiveSpeed ? resolveFreshness({ liveContinuous: true }) : { text: `Sim ${simTxt || "Active"}`, dot: "#38bdf8", tag: "SIM" });
    add(`${view.title} Imagery`, resolveFreshness({ staticLabel: "NASA Voyager 2 (1986)" }));
  } else if (view.focusId === "neptune" || view.focusId === "triton") {
    add("Neptunian Moons Orbits", isLiveSpeed ? resolveFreshness({ liveContinuous: true }) : { text: `Sim ${simTxt || "Active"}`, dot: "#38bdf8", tag: "SIM" });
    add(`${view.title} Imagery`, resolveFreshness({ staticLabel: "NASA Voyager 2 (1989)" }));
  } else if (view.focusId === "pluto" || view.focusId === "charon") {
    add(`${view.title} Imagery`, resolveFreshness({ staticLabel: "NASA New Horizons (2015)" }));
  } else {
    add(`${view.title} Surface & Map`, resolveFreshness({ staticLabel: "NASA Planetary Archive" }));
  }

  if (isBtnOn("btn-space-orbits")) {
    add("3D Keplerian Orbit Paths", resolveFreshness({ staticLabel: "JPL J2000 Elements" }));
  }
  add("Celestial Starfield Skybox", resolveFreshness({ staticLabel: "Hipparcos / Gaia Catalog" }));

  return rows;
}

export function initActiveDataLedgerEngine() {
  installFetchObserver();
  installImageObserver();

  if (window.__ACTIVE_DATA_LEDGER_INIT) return;
  window.__ACTIVE_DATA_LEDGER_INIT = true;

  let panelEl = null;
  let bodyEl = null;
  let titleEl = null;
  let countEl = null;
  let collapsed = false;
  let userToggledCollapse = false;

  function mountDom() {
    if (panelEl || !document.body) return;
    panelEl = document.createElement("div");
    panelEl.id = "active-data-ledger";
    panelEl.innerHTML = `
      <div class="adl-header" id="adl-header">
        <div class="adl-title-wrap">
          <span class="adl-title" id="adl-title">📊 DATA DISPLAYED</span>
          <span class="adl-count" id="adl-count">0</span>
        </div>
        <div class="adl-actions">
          <button id="btn-adl-refresh" class="adl-btn" title="Refresh live feeds for the current view">↻</button>
          <button id="btn-adl-toggle" class="adl-btn" title="Collapse / Expand Active Data List">&minus;</button>
        </div>
      </div>
      <div class="adl-body" id="adl-body"></div>
    `;
    document.body.appendChild(panelEl);

    titleEl = document.getElementById("adl-title");
    countEl = document.getElementById("adl-count");
    bodyEl = document.getElementById("adl-body");

    document.getElementById("btn-adl-toggle")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      userToggledCollapse = true;
      collapsed = !collapsed;
      applyCollapsedUi();
    });

    document.getElementById("adl-header")?.addEventListener("click", (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest("button")) return;
      userToggledCollapse = true;
      collapsed = !collapsed;
      applyCollapsedUi();
    });

    document.getElementById("btn-adl-refresh")?.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      const btn = ev.currentTarget;
      btn.textContent = "⏳";
      try {
        const view = getActiveViewDescriptor();
        if (view.ctx === "EARTH") {
          document.getElementById("btn-radar-refresh")?.click();
          if (typeof window.__syncLiveGlobalJetGrid === "function" && isBtnOn("btn-wx-jetstream")) {
            window.__syncLiveGlobalJetGrid();
          }
        }
        if (window.globeDesktopAPI && typeof window.globeDesktopAPI.triggerRealtimeRefresh === "function") {
          window.globeDesktopAPI.triggerRealtimeRefresh("all");
        }
        await Promise.all([hydrateLocalManifests(), pollRealtimeDaemonStatus()]);
        renderLedger();
      } finally {
        setTimeout(() => { btn.textContent = "↻"; }, 1200);
      }
    });
  }

  function applyCollapsedUi() {
    if (!panelEl) return;
    panelEl.classList.toggle("adl-collapsed", collapsed);
    const btn = document.getElementById("btn-adl-toggle");
    if (btn) btn.textContent = collapsed ? "+" : "−";
  }

  function syncPosition(ctx) {
    if (!panelEl) return;
    let topPx = 10;
    const gnb = document.getElementById("global-nav-bar");
    if (gnb && gnb.offsetHeight > 0 && window.getComputedStyle(gnb).display !== "none") {
      topPx = Math.max(topPx, Math.ceil(gnb.getBoundingClientRect().bottom + 8));
    }
    const uisBar = document.getElementById("ui-shell-topbar");
    if (uisBar && uisBar.offsetHeight > 0 && window.getComputedStyle(uisBar).display !== "none") {
      const r = uisBar.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.5) {
        topPx = Math.max(topPx, Math.ceil(r.bottom + 8));
      }
    }
    if (ctx === "EARTH") {
      const enso = document.getElementById("enso-status-card");
      if (enso && enso.style.display !== "none" && enso.offsetHeight > 0) {
        topPx = Math.max(topPx, Math.ceil(enso.getBoundingClientRect().bottom + 8));
      }
    } else if (ctx === "MOON") {
      const lunarBar = document.getElementById("lunar-context-bar");
      if (lunarBar && lunarBar.offsetHeight > 0 && window.getComputedStyle(lunarBar).display !== "none") {
        topPx = Math.max(topPx, Math.ceil(lunarBar.getBoundingClientRect().bottom + 8));
      }
    } else if (ctx !== "OVERVIEW_250AU") {
      const navBar = document.getElementById("space-nav-bar");
      if (navBar && navBar.offsetHeight > 0 && window.getComputedStyle(navBar).display !== "none") {
        topPx = Math.max(topPx, Math.ceil(navBar.getBoundingClientRect().bottom + 8));
      }
    }
    panelEl.style.top = `${topPx}px`;
  }
  window.__syncActiveDataLedgerPosition = () => {
    syncPosition(String(document.body?.dataset?.uiContext || "OVERVIEW_250AU").toUpperCase());
  };

  function renderLedger() {
    mountDom();
    if (!panelEl || !bodyEl) return;

    const view = getActiveViewDescriptor();
    // Auto-compact slightly in 250 AU unless user explicitly opened/closed it
    if (!userToggledCollapse) {
      collapsed = false;
      applyCollapsedUi();
    }
    syncPosition(view.ctx);

    const rows = collectViewDataItems(view);
    if (titleEl) titleEl.textContent = `📊 ${view.title.toUpperCase()} DATA`;
    if (countEl) countEl.textContent = String(rows.length);

    if (!collapsed) {
      const html = rows.map((r) => {
        const ageChip = r.tag
          ? `<span class="adl-tag">${r.tag}</span>`
          : (r.age ? `<span class="adl-age">(${r.age})</span>` : "");
        return `<div class="adl-row" title="${String(r.title || "").replace(/"/g, "&quot;")}">` +
          `<span class="adl-name"><span class="adl-dot" style="background:${r.dot};"></span>${r.name}</span>` +
          `<span class="adl-time">${r.text} ${ageChip}</span>` +
        `</div>`;
      }).join("");
      bodyEl.innerHTML = html;
    }

    window.__ACTIVE_DATA_LEDGER_DIAG = {
      rev: "12.45",
      view: view.title,
      context: view.ctx,
      activeDatasets: rows.length,
      items: rows.map((r) => ({ name: r.name, lastChanged: r.text }))
    };
  }

  // Listen for background daemon hot-reload events
  if (window.globeDesktopAPI && typeof window.globeDesktopAPI.onRealtimeAssetUpdated === "function") {
    window.globeDesktopAPI.onRealtimeAssetUpdated(() => {
      hydrateLocalManifests().then(() => pollRealtimeDaemonStatus()).then(renderLedger);
    });
  }

  const start = () => {
    mountDom();
    hydrateLocalManifests().then(renderLedger);
    pollRealtimeDaemonStatus().then(renderLedger);

    // Update live ledger every 1 second for continuous UTC clocks & instant toggle reflection
    setInterval(renderLedger, 1000);
    // Refresh background daemon manifest statuses every 30 seconds
    setInterval(() => {
      pollRealtimeDaemonStatus().then(renderLedger);
    }, 30000);

    document.addEventListener("click", () => setTimeout(renderLedger, 80), true);
    if (document.body) {
      new MutationObserver(() => renderLedger()).observe(document.body, {
        attributes: true,
        attributeFilter: ["data-ui-context"]
      });
    }
    console.log("[DATA LEDGER REV 12.15] Per-view Active Data & Last-Changed Timestamp Ledger initialized.");
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
}

// === [START: SPACECRAFT_LEDGER_REV1270] ===
(function attachSpacecraftLedgerSyncRev1270() {
  let updating = false;

  function fmtUtc(ms) {
    const d = new Date(ms || Date.now());
    return d.toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
  }

  function syncSpacecraftLedgerRows() {
    if (updating) return;
    if (document.body.dataset.uiContext !== 'EARTH') return;
    const ledger = document.getElementById('active-data-ledger');
    const body = ledger ? ledger.querySelector('.adl-body') : null;
    if (!body) return;

    updating = true;
    try {
      // 1. Tiangong persistent row (UTC + clean "LIVE" badge, no "GP" suffix)
      const existingCss = document.getElementById('adl-row-tiangong-css');
      const cssActive = Boolean(window.__TIANGONG_ACTIVE);
      if (!cssActive) {
        if (existingCss) existingCss.remove();
      } else {
        const ts = window.__TIANGONG_LAST_UPDATE_MS || Date.now();
        const row = existingCss || document.createElement('div');
        row.id = 'adl-row-tiangong-css';
        row.className = 'adl-row';
        row.innerHTML = `<span class="adl-name"><span class="adl-dot" style="background:#f59e0b;"></span>Tiangong (CSS · 48274)</span>`
          + `<span class="adl-time">${fmtUtc(ts)} <span class="adl-tag">LIVE</span></span>`;
        if (!existingCss) body.appendChild(row);
      }

      // 2. Refresh ISS Live Orbit row timestamp so it reflects live 1s propagation
      if (window.__ISS_LAST_UPDATE_MS && (Date.now() - window.__ISS_LAST_UPDATE_MS) < 10000) {
        const rows = body.querySelectorAll('.adl-row');
        for (const r of rows) {
          if (/ISS Live Orbit|NORAD 25544/i.test(r.textContent || '')) {
            const tEl = r.querySelector('.adl-time');
            if (tEl) {
              tEl.innerHTML = `${fmtUtc(window.__ISS_LAST_UPDATE_MS)} <span class="adl-tag">LIVE</span>`;
            }
          }
        }
      }

      const countEl = ledger.querySelector('.adl-count');
      if (countEl) {
        countEl.textContent = String(body.querySelectorAll('.adl-row').length);
      }
    } finally {
      updating = false;
    }
  }

  function observeLedger() {
    const body = document.querySelector('#active-data-ledger .adl-body');
    if (!body) {
      setTimeout(observeLedger, 600);
      return;
    }
    const obs = new MutationObserver(() => syncSpacecraftLedgerRows());
    obs.observe(body, { childList: true });
    syncSpacecraftLedgerRows();
    setInterval(syncSpacecraftLedgerRows, 1000);
  }

  observeLedger();
})();
// === [END: SPACECRAFT_LEDGER_REV1270] ===
