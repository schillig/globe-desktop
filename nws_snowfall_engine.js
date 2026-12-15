/**
 * @file nws_snowfall_engine.js
 * @module NwsSnowfallEngine
 * @description
 * 100% Key-Free Official NOAA / National Weather Service (NWS) Snowfall Forecast
 * Layer in Inches (`REV 14.07`).
 *
 * Endpoints (Zero API Keys / Public Domain):
 * - CONUS Forecast Overlay: Official NWS NDFD WMS (`https://digital.weather.gov/ndfd/wms`)
 *   with automatic official NOAA MapServer fallback (`wpc_prob_winter_precip` &
 *   `NOHRSC_Snow_Analysis` on `mapservices.weather.noaa.gov`).
 * - US Point Forecast Totals (24h / 48h / 72h in Inches): Official NWS REST API
 *   (`https://api.weather.gov/points/{lat},{lon}` -> `properties.forecastGridData`).
 *
 * Strict 2 GB VRAM Management (Quadro P620):
 * - Drapes onto `EarthSurfaceAnchorGroup` (`R_BASE_GLOBE + 0.0045`) strictly in `EARTH` view.
 * - Immediately disposes `THREE.Texture`, `Material`, and `BufferGeometry` and clears
 *   cached gridpoints when toggled OFF or when leaving `EARTH` view.
 */

const REFRESH_INTERVAL_MS = 15 * 60 * 1000;
const POINT_CACHE_TTL_MS = 10 * 60 * 1000;
const POINT_CACHE_MAX = 48;
const SNOW_SURFACE_OFFSET = 0.0045;
const CONUS_BOUNDS = Object.freeze({
  west: -128.0,
  south: 23.0,
  east: -64.0,
  north: 51.0,
  projection: 'EPSG:3857'
});

const EARTH_RADIUS_MERC = 6378137.0;

function lonToMercX(lonDeg) {
  return (lonDeg * Math.PI / 180.0) * EARTH_RADIUS_MERC;
}

function latToMercY(latDeg) {
  const clamped = Math.max(-85.05112878, Math.min(85.05112878, latDeg));
  const rad = clamped * Math.PI / 180.0;
  return EARTH_RADIUS_MERC * Math.log(Math.tan(Math.PI / 4.0 + rad / 2.0));
}

function escHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function parseIso8601DurationHours(durStr) {
  const s = String(durStr || '').trim().toUpperCase();
  const m = s.match(/^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/);
  if (!m) return 0;
  const days = Number(m[1] || 0);
  const hours = Number(m[2] || 0);
  const mins = Number(m[3] || 0);
  const secs = Number(m[4] || 0);
  return days * 24 + hours + mins / 60 + secs / 3600;
}

export function convertSnowValueToInches(value, uom = 'wmoUnit:mm') {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  const u = String(uom || 'wmoUnit:mm').trim().toLowerCase();
  if (u === 'wmounit:m' || u === 'm' || u === 'meter' || u === 'meters') {
    return n * 39.3701;
  }
  if (u === 'wmounit:cm' || u === 'cm') {
    return n / 2.54;
  }
  if (u === 'wmounit:in' || u === 'in' || u === 'inch' || u === 'inches' || u === '[in_i]') {
    return n;
  }
  // Default NWS snowfallAmount UOM is wmoUnit:mm
  return n / 25.4;
}

export function computeSnowfallTotalsInches(snowfallAmountObj, refNowMs = Date.now()) {
  const uom = snowfallAmountObj?.uom || 'wmoUnit:mm';
  const rawValues = Array.isArray(snowfallAmountObj?.values) ? snowfallAmountObj.values : [];
  let total24 = 0;
  let total48 = 0;
  let total72 = 0;
  let peakRateInPer6h = 0;
  const intervals = [];

  const win24End = refNowMs + 24 * 3600 * 1000;
  const win48End = refNowMs + 48 * 3600 * 1000;
  const win72End = refNowMs + 72 * 3600 * 1000;

  for (const item of rawValues) {
    if (!item || item.value == null) continue;
    const vt = String(item.validTime || '');
    const slashIdx = vt.indexOf('/');
    if (slashIdx <= 0) continue;
    const t0 = Date.parse(vt.slice(0, slashIdx));
    const durHours = parseIso8601DurationHours(vt.slice(slashIdx + 1));
    if (!Number.isFinite(t0) || durHours <= 0) continue;
    const durMs = durHours * 3600 * 1000;
    const t1 = t0 + durMs;
    const valIn = Math.max(0, convertSnowValueToInches(item.value, uom));

    const overlapFrac = (wStart, wEnd) => {
      const ov = Math.min(t1, wEnd) - Math.max(t0, wStart);
      return ov > 0 ? ov / durMs : 0;
    };

    const f24 = overlapFrac(refNowMs, win24End);
    const f48 = overlapFrac(refNowMs, win48End);
    const f72 = overlapFrac(refNowMs, win72End);

    if (f24 > 0) total24 += valIn * f24;
    if (f48 > 0) total48 += valIn * f48;
    if (f72 > 0) {
      total72 += valIn * f72;
      const rate6h = (valIn / durHours) * 6;
      if (rate6h > peakRateInPer6h) peakRateInPer6h = rate6h;
      if (valIn > 0 && intervals.length < 12) {
        intervals.push({
          startIso: new Date(t0).toISOString(),
          hours: Number(durHours.toFixed(1)),
          inches: Number(valIn.toFixed(2))
        });
      }
    }
  }

  return {
    total24In: Number(total24.toFixed(2)),
    total48In: Number(total48.toFixed(2)),
    total72In: Number(total72.toFixed(2)),
    peakRateInPer6h: Number(peakRateInPer6h.toFixed(2)),
    intervals
  };
}

export function decodeNwsWinterHazard(phenomenon, significance) {
  const p = String(phenomenon || '').trim().toUpperCase();
  const s = String(significance || '').trim().toUpperCase();
  const code = `${p}.${s}`;
  const table = {
    'BZ.W': 'Blizzard Warning',
    'BZ.A': 'Blizzard Watch',
    'IS.W': 'Ice Storm Warning',
    'WS.W': 'Winter Storm Warning',
    'WS.A': 'Winter Storm Watch',
    'LE.W': 'Lake Effect Snow Warning',
    'LE.A': 'Lake Effect Snow Watch',
    'LE.Y': 'Lake Effect Snow Advisory',
    'WW.Y': 'Winter Weather Advisory',
    'SQ.W': 'Snow Squall Warning',
    'ZR.Y': 'Freezing Rain Advisory',
    'EC.W': 'Extreme Cold Warning',
    'EC.A': 'Extreme Cold Watch',
    'CW.Y': 'Cold Weather Advisory',
    'WC.W': 'Wind Chill Warning',
    'WC.A': 'Wind Chill Watch',
    'WC.Y': 'Wind Chill Advisory',
    'FZ.W': 'Freeze Warning',
    'FZ.A': 'Freeze Watch'
  };
  return table[code] || (p ? `${p}${s ? `.${s}` : ''}` : 'Winter Hazard');
}

export function extractSnowLevelAndHazards(props, refNowMs = Date.now()) {
  let minSnowLevelFt = null;
  let maxSnowLevelFt = null;
  const slUom = props?.snowLevel?.uom || 'wmoUnit:m';
  const slValues = Array.isArray(props?.snowLevel?.values) ? props.snowLevel.values : [];
  const win72End = refNowMs + 72 * 3600 * 1000;

  for (const item of slValues) {
    if (!item || item.value == null) continue;
    const vt = String(item.validTime || '');
    const slashIdx = vt.indexOf('/');
    const t0 = slashIdx > 0 ? Date.parse(vt.slice(0, slashIdx)) : NaN;
    const durH = slashIdx > 0 ? parseIso8601DurationHours(vt.slice(slashIdx + 1)) : 6;
    const t1 = Number.isFinite(t0) ? t0 + Math.max(1, durH) * 3600 * 1000 : Infinity;
    if (Number.isFinite(t0) && (t1 < refNowMs || t0 > win72End)) continue;
    const rawVal = Number(item.value);
    if (!Number.isFinite(rawVal)) continue;
    const ft = /ft/i.test(slUom) ? rawVal : rawVal * 3.28084;
    if (minSnowLevelFt == null || ft < minSnowLevelFt) minSnowLevelFt = Math.round(ft);
    if (maxSnowLevelFt == null || ft > maxSnowLevelFt) maxSnowLevelFt = Math.round(ft);
  }

  const hazardsSet = new Set();
  const hazValues = Array.isArray(props?.hazards?.values) ? props.hazards.values : [];
  for (const hBlock of hazValues) {
    if (!hBlock || !Array.isArray(hBlock.value) || hBlock.value.length === 0) continue;
    for (const hz of hBlock.value) {
      if (!hz) continue;
      hazardsSet.add(decodeNwsWinterHazard(hz.phenomenon, hz.significance));
    }
  }

  return {
    snowLevelMinFt: minSnowLevelFt,
    snowLevelMaxFt: maxSnowLevelFt,
    hazards: Array.from(hazardsSet)
  };
}

export function isUsDomainLatLon(lat, lon) {
  return Number.isFinite(lat) && Number.isFinite(lon) && lat >= 17.5 && lat <= 72.0 && lon >= -172.0 && lon <= -64.0;
}

export function buildSphericalMercatorPatchGeometry(THREE, latLonToVector3, bounds = CONUS_BOUNDS, radius = 100.0045, segLon = 48, segLat = 32) {
  const minX = lonToMercX(bounds.west);
  const maxX = lonToMercX(bounds.east);
  const minY = latToMercY(bounds.south);
  const maxY = latToMercY(bounds.north);
  const spanX = Math.max(1e-6, maxX - minX);
  const spanY = Math.max(1e-6, maxY - minY);

  const positions = [];
  const uvs = [];
  const indices = [];
  const tmp = new THREE.Vector3();

  for (let iy = 0; iy <= segLat; iy++) {
    const ty = iy / segLat;
    const lat = bounds.south + (bounds.north - bounds.south) * ty;
    const v = (latToMercY(lat) - minY) / spanY;
    for (let ix = 0; ix <= segLon; ix++) {
      const tx = ix / segLon;
      const lon = bounds.west + (bounds.east - bounds.west) * tx;
      const u = (lonToMercX(lon) - minX) / spanX;
      latLonToVector3(lat, lon, radius, tmp);
      positions.push(tmp.x, tmp.y, tmp.z);
      uvs.push(u, v);
    }
  }

  const rowStride = segLon + 1;
  for (let iy = 0; iy < segLat; iy++) {
    for (let ix = 0; ix < segLon; ix++) {
      const a = iy * rowStride + ix;
      const b = a + 1;
      const c = (iy + 1) * rowStride + ix;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function formatInches(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return '0.0 in';
  if (n < 0.1) return '<0.1 in';
  return `${n.toFixed(1)} in`;
}

export function initNwsSnowfallEngine(deps = {}) {
  if (typeof window !== 'undefined' && window.__NWS_SNOWFALL_INIT) {
    return window.__NWS_SNOWFALL_ENGINE;
  }
  if (typeof window !== 'undefined') window.__NWS_SNOWFALL_INIT = true;

  const {
    THREE,
    globeGroup,
    earthSurfaceGroup,
    mountEarthSurfaceLayer,
    R_BASE_GLOBE = 100.0,
    latLonToVector3,
    vector3ToLatLon,
    worldPointToEarthLatLon,
    intersectRaySphereAnalytical,
    camera
  } = deps;

  const state = {
    rev: '14.07',
    enabled: false,
    periodHours: 24,
    opacity: 0.78,
    loadingOverlay: false,
    lastSyncUtc: null,
    lastPointQuery: null,
    sourceLabel: 'NOAA / NWS NDFD & api.weather.gov',
    layerName: 'ndfd.conus.snow24exd',
    vtit: '',
    errorMsg: '',
    refreshTimer: null,
    overlayEpoch: 0
  };

  let snowfallGroup = null;
  let overlayMesh = null;
  const pointCache = new Map();
  let lastHoverReqMs = 0;
  const inFlightPoints = new Set();

  function isEarthContext() {
    return document.body?.dataset?.uiContext === 'EARTH';
  }

  function updateDiagnostics() {
    const diag = {
      rev: '14.07',
      enabled: state.enabled,
      periodHours: state.periodHours,
      lastSyncUtc: state.lastSyncUtc,
      lastPointQuery: state.lastPointQuery,
      sourceLabel: state.sourceLabel,
      layerName: state.layerName,
      vtit: state.vtit,
      overlayMeshCount: overlayMesh ? 1 : 0,
      cachedPointCount: pointCache.size,
      opacity: state.opacity
    };
    if (typeof window !== 'undefined') window.__NWS_SNOWFALL_DIAGNOSTICS = diag;
    return diag;
  }

  function ensureSnowfallGroup() {
    if (!THREE || (!earthSurfaceGroup && !globeGroup)) return null;
    if (!snowfallGroup) {
      snowfallGroup = new THREE.Group();
      snowfallGroup.name = 'nws_snowfall_overlay_group';
    }
    if (typeof mountEarthSurfaceLayer === 'function') {
      mountEarthSurfaceLayer(snowfallGroup, { altitudeMode: 'surface', layerId: 'wx-snowfall' });
    } else {
      const parent = earthSurfaceGroup || globeGroup;
      if (snowfallGroup.parent !== parent) parent.add(snowfallGroup);
      snowfallGroup.position?.set?.(0, 0, 0);
      snowfallGroup.rotation?.set?.(0, 0, 0);
      snowfallGroup.scale?.set?.(1, 1, 1);
    }
    return snowfallGroup;
  }

  function disposeSnowfallOverlay({ clearPoints = false } = {}) {
    state.overlayEpoch++;
    if (overlayMesh) {
      if (snowfallGroup) snowfallGroup.remove(overlayMesh);
      const mat = overlayMesh.material;
      if (mat) {
        if (mat.map && typeof mat.map.dispose === 'function') mat.map.dispose();
        if (typeof mat.dispose === 'function') mat.dispose();
      }
      if (overlayMesh.geometry && typeof overlayMesh.geometry.dispose === 'function') {
        overlayMesh.geometry.dispose();
      }
      overlayMesh = null;
    }
    if (snowfallGroup) {
      while (snowfallGroup.children.length > 0) {
        const ch = snowfallGroup.children[0];
        snowfallGroup.remove(ch);
        if (ch.material?.map?.dispose) ch.material.map.dispose();
        if (ch.material?.dispose) ch.material.dispose();
        if (ch.geometry?.dispose) ch.geometry.dispose();
      }
      snowfallGroup.visible = false;
    }
    if (clearPoints) {
      pointCache.clear();
      inFlightPoints.clear();
    }
    updateDiagnostics();
  }

  function syncUiControls() {
    const btnToggle = document.getElementById('btn-wx-snowfall');
    if (btnToggle) {
      btnToggle.classList.toggle('snow-active', state.enabled);
      btnToggle.classList.toggle('active', state.enabled);
    }
    for (const h of [24, 48, 72]) {
      const b = document.getElementById(`btn-wx-snow-${h}h`);
      if (b) b.classList.toggle('snow-active', state.periodHours === h);
    }
    const legendEl = document.getElementById('nws-snowfall-legend');
    if (legendEl) {
      legendEl.style.display = state.enabled ? 'flex' : 'none';
    }
    const statusNote = document.getElementById('nws-snowfall-status-note');
    if (statusNote) {
      statusNote.textContent = state.errorMsg || '';
      statusNote.style.display = state.errorMsg ? 'block' : 'none';
    }

    const pill = document.getElementById('nws-snowfall-pill');
    const metaEl = document.getElementById('nws-snowfall-pill-meta');
    const statsEl = document.getElementById('nws-snowfall-pill-stats');
    if (pill) {
      if (!state.enabled || !isEarthContext()) {
        pill.style.display = 'none';
      } else {
        pill.style.display = 'block';
        if (metaEl) {
          metaEl.textContent = state.loadingOverlay
            ? `Syncing ${state.periodHours}h...`
            : (state.errorMsg || (state.lastSyncUtc ? `${state.periodHours}h • ${state.lastSyncUtc}` : `${state.periodHours}h Ready`));
        }
        if (statsEl) {
          const lp = state.lastPointQuery;
          const ptSummary = lp && lp.ok
            ? `<span style="color:#a5f3fc;">${escHtml(lp.locationLabel || `${lp.lat.toFixed(2)}°,${lp.lon.toFixed(2)}°`)}: <b>24h ${formatInches(lp.total24In)}</b> | <b>48h ${formatInches(lp.total48In)}</b> | <b>72h ${formatInches(lp.total72In)}</b></span>`
            : `<span style="color:#cbd5e1;">Hover or click any US location for NWS inches forecast</span>`;
          statsEl.innerHTML = `<span style="color:#7dd3fc;">Source: <b>${escHtml(state.sourceLabel)}</b></span> ${ptSummary}`;
        }
      }
      window.__layoutGlobesOverlays?.();
    }

    updateDiagnostics();
  }

  function decodeDataUrlToImage(dataUrl) {
    return new Promise((resolve, reject) => {
      if (typeof Image === 'undefined') {
        reject(new Error('Image constructor unavailable'));
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Snowfall PNG decode error'));
      img.src = dataUrl;
    });
  }

  async function fetchSnowfallOverlayRaw(periodHours, forceRefresh = false) {
    if (typeof window !== 'undefined' && typeof window.globeDesktopAPI?.fetchNwsSnowfallOverlay === 'function') {
      return window.globeDesktopAPI.fetchNwsSnowfallOverlay({ periodHours, forceRefresh });
    }
    const minX = lonToMercX(CONUS_BOUNDS.west).toFixed(2);
    const minY = latToMercY(CONUS_BOUNDS.south).toFixed(2);
    const maxX = lonToMercX(CONUS_BOUNDS.east).toFixed(2);
    const maxY = latToMercY(CONUS_BOUNDS.north).toFixed(2);
    const layerName = periodHours === 72 ? 'ndfd.conus.snow72exd' : (periodHours === 48 ? 'ndfd.conus.snow48exd' : 'ndfd.conus.snow24exd');
    const url = `https://digital.weather.gov/ndfd/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${layerName}&STYLES=&CRS=EPSG:3857&BBOX=${minX},${minY},${maxX},${maxY}&WIDTH=1024&HEIGHT=512&FORMAT=image/png&TRANSPARENT=TRUE`;
    return {
      ok: true,
      dataUrl: url,
      periodHours,
      layerName,
      vtit: '',
      sourceLabel: 'NOAA / NWS NDFD',
      bounds: { ...CONUS_BOUNDS },
      updatedUtc: new Date().toISOString().slice(11, 16) + ' UTC'
    };
  }

  async function refreshOverlay(forceRefresh = false) {
    if (!state.enabled || !isEarthContext()) return;
    if (!THREE || !latLonToVector3) return;
    const reqEpoch = state.overlayEpoch;
    state.loadingOverlay = true;
    state.errorMsg = '';
    syncUiControls();

    try {
      const res = await fetchSnowfallOverlayRaw(state.periodHours, forceRefresh);
      if (reqEpoch !== state.overlayEpoch || !state.enabled || !isEarthContext()) return;
      if (!res || !res.ok || !res.dataUrl) {
        state.errorMsg = res?.error || 'NWS snowfall overlay unavailable';
        state.loadingOverlay = false;
        syncUiControls();
        return;
      }

      const img = await decodeDataUrlToImage(res.dataUrl);
      if (reqEpoch !== state.overlayEpoch || !state.enabled || !isEarthContext()) return;

      const grp = ensureSnowfallGroup();
      if (!grp) return;

      const geo = buildSphericalMercatorPatchGeometry(
        THREE,
        latLonToVector3,
        res.bounds || CONUS_BOUNDS,
        R_BASE_GLOBE + SNOW_SURFACE_OFFSET,
        48,
        32
      );
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;

      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: state.opacity,
        depthWrite: false,
        depthTest: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        side: THREE.FrontSide
      });

      const nextMesh = new THREE.Mesh(geo, mat);
      nextMesh.name = `nws_snowfall_mesh_${state.periodHours}h`;
      nextMesh.renderOrder = 24;
      nextMesh.frustumCulled = false;

      // Replace previous mesh with full GPU disposal
      if (overlayMesh) {
        grp.remove(overlayMesh);
        overlayMesh.material?.map?.dispose?.();
        overlayMesh.material?.dispose?.();
        overlayMesh.geometry?.dispose?.();
      }
      overlayMesh = nextMesh;
      grp.add(overlayMesh);
      grp.visible = true;

      state.sourceLabel = res.sourceLabel || 'NOAA / NWS NDFD & api.weather.gov';
      state.layerName = res.layerName || state.layerName;
      state.vtit = res.vtit || '';
      state.lastSyncUtc = res.updatedUtc || (new Date().toISOString().slice(11, 16) + ' UTC');
      state.errorMsg = '';
    } catch (err) {
      if (reqEpoch !== state.overlayEpoch) return;
      state.errorMsg = err?.message || 'Snowfall sync failed';
    } finally {
      state.loadingOverlay = false;
      syncUiControls();
    }
  }

  function syncTimers() {
    if (state.enabled && isEarthContext()) {
      if (!state.refreshTimer) {
        state.refreshTimer = setInterval(() => {
          if (state.enabled && isEarthContext()) refreshOverlay(true);
        }, REFRESH_INTERVAL_MS);
      }
    } else if (state.refreshTimer) {
      clearInterval(state.refreshTimer);
      state.refreshTimer = null;
    }
  }

  async function setEnabled(next) {
    state.enabled = Boolean(next);
    if (!state.enabled) {
      disposeSnowfallOverlay({ clearPoints: true });
      syncTimers();
      syncUiControls();
      return;
    }
    syncTimers();
    syncUiControls();
    await refreshOverlay(false);
  }

  async function setPeriodHours(hours) {
    const h = hours === 72 ? 72 : (hours === 48 ? 48 : 24);
    state.periodHours = h;
    syncUiControls();
    if (state.enabled && isEarthContext()) {
      await refreshOverlay(false);
    }
  }

  function setOpacity(val) {
    const num = Number(val);
    const clamped = Number.isFinite(num) ? Math.max(0.1, Math.min(1.0, num)) : 0.78;
    state.opacity = clamped;
    if (overlayMesh && overlayMesh.material) {
      overlayMesh.material.opacity = clamped;
      overlayMesh.material.needsUpdate = true;
    }
    updateDiagnostics();
  }

  async function queryPointForecast(lat, lon) {
    const key = `${lat.toFixed(1)},${lon.toFixed(1)}`;
    const existing = pointCache.get(key);
    if (existing && (Date.now() - existing.cachedAtMs) < POINT_CACHE_TTL_MS) {
      state.lastPointQuery = existing;
      syncUiControls();
      return existing;
    }

    let res = null;
    if (typeof window !== 'undefined' && typeof window.globeDesktopAPI?.fetchNwsSnowfallPoint === 'function') {
      res = await window.globeDesktopAPI.fetchNwsSnowfallPoint({ lat, lon });
    } else if (typeof fetch === 'function') {
      const ptResp = await fetch(`https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`, {
        headers: { 'Accept': 'application/geo+json' }
      });
      if (ptResp.ok) {
        const ptJson = await ptResp.json();
        const props = ptJson?.properties || {};
        const rel = props?.relativeLocation?.properties || {};
        const locationLabel = [rel.city, rel.state].filter(Boolean).join(', ') || `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
        const gridResp = await fetch(props.forecastGridData, {
          headers: { 'Accept': 'application/geo+json' }
        });
        if (gridResp.ok) {
          const gridJson = await gridResp.json();
          const gProps = gridJson?.properties || {};
          res = {
            ok: true,
            lat,
            lon,
            wfo: props.gridId || '',
            locationLabel,
            updateTime: gProps.updateTime || '',
            snowfallAmount: gProps.snowfallAmount || null,
            snowLevel: gProps.snowLevel || null,
            hazards: gProps.hazards || null
          };
        }
      } else {
        res = { ok: false, outsideUs: ptResp.status === 404, lat, lon, error: `HTTP ${ptResp.status}` };
      }
    }

    let record;
    if (res && res.ok) {
      const totals = computeSnowfallTotalsInches(res.snowfallAmount);
      const extra = extractSnowLevelAndHazards(res);
      record = {
        ok: true,
        lat: Number(lat.toFixed(4)),
        lon: Number(lon.toFixed(4)),
        wfo: res.wfo || '',
        locationLabel: res.locationLabel || `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`,
        updateTime: res.updateTime || '',
        total24In: totals.total24In,
        total48In: totals.total48In,
        total72In: totals.total72In,
        peakRateInPer6h: totals.peakRateInPer6h,
        intervals: totals.intervals,
        snowLevelMinFt: extra.snowLevelMinFt,
        snowLevelMaxFt: extra.snowLevelMaxFt,
        hazards: extra.hazards,
        source: 'NOAA / NWS api.weather.gov',
        cachedAtMs: Date.now()
      };
    } else {
      record = {
        ok: false,
        outsideUs: Boolean(res?.outsideUs),
        lat: Number(lat.toFixed(4)),
        lon: Number(lon.toFixed(4)),
        error: res?.error || 'NWS gridpoint forecast unavailable',
        cachedAtMs: Date.now()
      };
    }

    if (pointCache.size >= POINT_CACHE_MAX) {
      const firstKey = pointCache.keys().next().value;
      if (firstKey !== undefined) pointCache.delete(firstKey);
    }
    pointCache.set(key, record);
    state.lastPointQuery = record;
    syncUiControls();
    return record;
  }

  function renderSnowfallCard(rec) {
    const card = document.getElementById('selected-card');
    const cardName = document.getElementById('card-name');
    const cardDetails = document.getElementById('card-details');
    if (!card || !cardName || !cardDetails) return;

    card.style.display = 'block';
    card.style.borderColor = '#7dd3fc';

    if (!rec || !rec.ok) {
      cardName.innerHTML = `<span style="color:#7dd3fc;">❄️ NWS Snowfall Forecast</span>`;
      cardDetails.innerHTML = `
        <div style="font-size:10px; color:#fde68a;">${escHtml(rec?.outsideUs ? 'Selected point is outside NOAA/NWS US forecast coverage.' : (rec?.error || 'Unable to retrieve NWS point snowfall data.'))}</div>
        <div style="font-size:9px; color:#94a3b8; font-family:monospace; margin-top:4px;">Coords: ${Number(rec?.lat || 0).toFixed(4)}°, ${Number(rec?.lon || 0).toFixed(4)}° &bull; Source: NOAA / NWS (Key-Free)</div>
      `;
      window.__layoutGlobesOverlays?.();
      return;
    }

    const hazardsHtml = rec.hazards && rec.hazards.length
      ? `<div style="margin:4px 0; padding:4px 6px; border-radius:5px; background:rgba(192,132,252,0.16); border:1px solid rgba(192,132,252,0.45); color:#f3e8ff; font-size:9.5px;"><b>Active Winter Hazards:</b> ${rec.hazards.map(escHtml).join(' &bull; ')}</div>`
      : '';
    const snowLvlHtml = rec.snowLevelMinFt != null
      ? `<b>Snow Level:</b> ${rec.snowLevelMinFt.toLocaleString()}${rec.snowLevelMaxFt && rec.snowLevelMaxFt !== rec.snowLevelMinFt ? `–${rec.snowLevelMaxFt.toLocaleString()}` : ''} ft &bull; `
      : '';
    const updatedStr = rec.updateTime ? String(rec.updateTime).replace('T', ' ').slice(0, 16) + ' UTC' : (state.lastSyncUtc || 'Live');

    cardName.innerHTML = `<span style="color:#7dd3fc;">❄️ NWS Snowfall — ${escHtml(rec.locationLabel)}</span>`;
    cardDetails.innerHTML = `
      <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:5px; margin-bottom:5px;">
        <div style="background:rgba(15,23,42,0.85); padding:4px 6px; border-radius:5px; border:1px solid rgba(125,211,252,0.35);">
          <span style="font-size:8.4px; color:#94a3b8; display:block;">24-HR SNOW</span>
          <b style="color:#7dd3fc; font-size:12px;">${formatInches(rec.total24In)}</b>
        </div>
        <div style="background:rgba(15,23,42,0.85); padding:4px 6px; border-radius:5px; border:1px solid rgba(167,139,250,0.35);">
          <span style="font-size:8.4px; color:#94a3b8; display:block;">48-HR SNOW</span>
          <b style="color:#c4b5fd; font-size:12px;">${formatInches(rec.total48In)}</b>
        </div>
        <div style="background:rgba(15,23,42,0.85); padding:4px 6px; border-radius:5px; border:1px solid rgba(244,114,182,0.35);">
          <span style="font-size:8.4px; color:#94a3b8; display:block;">72-HR STORM TOTAL</span>
          <b style="color:#f9a8d4; font-size:12px;">${formatInches(rec.total72In)}</b>
        </div>
      </div>
      ${hazardsHtml}
      <div style="font-size:9.3px; color:#cbd5e1; margin-bottom:3px;">
        ${snowLvlHtml}<b>Peak 6h Rate:</b> ${formatInches(rec.peakRateInPer6h)} &bull; <b>WFO:</b> ${escHtml(rec.wfo || 'NWS')}
      </div>
      <div style="font-size:8.9px; color:#94a3b8; font-family:monospace;">
        ${rec.lat.toFixed(4)}°, ${rec.lon.toFixed(4)}° &bull; Updated: ${escHtml(updatedStr)} &bull; NOAA / NWS (Key-Free)
      </div>
    `;
    window.__layoutGlobesOverlays?.();
  }

  function raycastUsLatLonAtClientXY(clientX, clientY) {
    if (!THREE || !camera) return null;
    const anchorGroup = earthSurfaceGroup || globeGroup;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const ndcX = (clientX / vw) * 2.0 - 1.0;
    const ndcY = -(clientY / vh) * 2.0 + 1.0;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
    const center = new THREE.Vector3();
    anchorGroup?.getWorldPosition?.(center);
    const hitWorld = new THREE.Vector3();

    let hit = null;
    if (typeof intersectRaySphereAnalytical === 'function') {
      hit = intersectRaySphereAnalytical(raycaster.ray.origin, raycaster.ray.direction, center, R_BASE_GLOBE, hitWorld);
    } else {
      const oc = raycaster.ray.origin.clone().sub(center);
      const b = oc.dot(raycaster.ray.direction);
      const c = oc.lengthSq() - R_BASE_GLOBE * R_BASE_GLOBE;
      const disc = b * b - c;
      if (disc > 0) {
        const t = -b - Math.sqrt(disc);
        if (t > 0) hit = hitWorld.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, t);
      }
    }
    if (!hit) return null;

    if (typeof worldPointToEarthLatLon === 'function') {
      return worldPointToEarthLatLon(hit);
    }
    const localPt = hit.clone();
    anchorGroup?.updateMatrixWorld?.();
    anchorGroup?.worldToLocal?.(localPt);
    return typeof vector3ToLatLon === 'function' ? vector3ToLatLon(localPt) : null;
  }

  if (typeof document !== 'undefined') {
    document.getElementById('btn-wx-snowfall')?.addEventListener('click', () => setEnabled(!state.enabled));
    document.getElementById('btn-wx-snow-24h')?.addEventListener('click', () => setPeriodHours(24));
    document.getElementById('btn-wx-snow-48h')?.addEventListener('click', () => setPeriodHours(48));
    document.getElementById('btn-wx-snow-72h')?.addEventListener('click', () => setPeriodHours(72));
    document.getElementById('btn-wx-snow-sync')?.addEventListener('click', () => {
      if (state.enabled) refreshOverlay(true);
      else setEnabled(true);
    });

    if (typeof MutationObserver !== 'undefined' && document.body) {
      new MutationObserver(() => {
        if (!isEarthContext()) {
          disposeSnowfallOverlay({ clearPoints: true });
          syncTimers();
        } else if (state.enabled) {
          syncTimers();
          if (!overlayMesh) refreshOverlay(false);
        }
        syncUiControls();
      }).observe(document.body, { attributes: true, attributeFilter: ['data-ui-context'] });
    }
  }

  if (typeof window !== 'undefined') {
    window.__setSnowfallOpacity = setOpacity;
    window.__getSnowfallOpacity = () => state.opacity;

    window.__EARTH_HOVER_PICK_HOOKS = window.__EARTH_HOVER_PICK_HOOKS || [];
    window.__EARTH_HOVER_PICK_HOOKS.push((clientX, clientY) => {
      if (!state.enabled || !isEarthContext()) return null;
      const ll = raycastUsLatLonAtClientXY(clientX, clientY);
      if (!ll || !isUsDomainLatLon(ll.lat, ll.lon)) return null;

      const key = `${ll.lat.toFixed(1)},${ll.lon.toFixed(1)}`;
      const cached = pointCache.get(key);
      const isFresh = cached && (Date.now() - cached.cachedAtMs) < POINT_CACHE_TTL_MS;
      const nowMs = Date.now();
      if (!isFresh && !inFlightPoints.has(key) && (nowMs - lastHoverReqMs) > 350) {
        lastHoverReqMs = nowMs;
        inFlightPoints.add(key);
        queryPointForecast(ll.lat, ll.lon).finally(() => inFlightPoints.delete(key));
      }

      return {
        service: 'NWS_SNOWFALL',
        callSign: cached?.locationLabel || `NWS Snow ${ll.lat.toFixed(2)}°, ${ll.lon.toFixed(2)}°`,
        lat: ll.lat,
        lon: ll.lon,
        renderTooltipHtml: () => {
          const rec = pointCache.get(key);
          if (rec && rec.ok) {
            return `
              <div class="tt-header">
                <span class="tt-call" style="color:#7dd3fc;">❄️ ${escHtml(rec.locationLabel)}</span>
                <span class="tt-freq">NWS SNOW</span>
              </div>
              <div class="tt-meta">
                <div style="color:#e0f2fe; font-weight:700;">24h: ${formatInches(rec.total24In)} | 48h: ${formatInches(rec.total48In)} | 72h: ${formatInches(rec.total72In)}</div>
                <div>Click for snowfall details &amp; winter hazards</div>
              </div>`;
          }
          if (rec && rec.outsideUs) {
            return `
              <div class="tt-header">
                <span class="tt-call" style="color:#7dd3fc;">❄️ NWS Snowfall</span>
                <span class="tt-freq">US CONUS</span>
              </div>
              <div class="tt-meta"><div>Outside NWS US forecast domain</div></div>`;
          }
          return `
            <div class="tt-header">
              <span class="tt-call" style="color:#7dd3fc;">❄️ NWS Snowfall</span>
              <span class="tt-freq">${ll.lat.toFixed(2)}°, ${ll.lon.toFixed(2)}°</span>
            </div>
            <div class="tt-meta">
              <div>Querying NOAA api.weather.gov (in)...</div>
              <div>Click for exact 24h / 48h / 72h totals</div>
            </div>`;
        },
        onSelect: async () => {
          const rec = await queryPointForecast(ll.lat, ll.lon);
          renderSnowfallCard(rec);
        }
      };
    });
  }

  const api = {
    rev: '14.07',
    getState: () => state,
    setEnabled,
    setPeriodHours,
    setOpacity,
    refreshOverlay,
    queryPointForecast,
    renderSnowfallCard,
    disposeSnowfallOverlay
  };

  if (typeof window !== 'undefined') window.__NWS_SNOWFALL_ENGINE = api;
  syncUiControls();
  console.log('[NWS SNOWFALL REV 14.07] Key-free NOAA/NWS snowfall forecast engine ready (Off by default).');
  return api;
}
