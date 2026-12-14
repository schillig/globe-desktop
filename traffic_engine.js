/**
 * @file traffic_engine.js
 * @module TrafficEngine
 * @description
 * Real-Time Global Traffic Flow (TomTom Raster Tiles) & OHGO Ohio DOT Live
 * Incidents, Travel Delays & Highway Cameras Engine (`REV 14.06`).
 *
 * - Reads local API keys asynchronously from `traffic_config.local.json`
 *   (via Electron IPC `traffic:loadConfig` or `fetch('./traffic_config.local.json')`)
 *   with graceful independent degradation if one or both keys are absent.
 * - Drapes TomTom Flow tiles strictly at Z >= 9 onto `EarthSurfaceAnchorGroup`
 *   (`R_BASE_GLOBE + 0.004`) with immediate full GPU Texture/Material/BufferGeometry
 *   disposal on toggle-off or leaving `EARTH` view (Quadro P620 2 GB VRAM budget).
 * - Renders OHGO incidents, travel delays, and zoom-adaptive highway cameras on
 *   `#am-labels-canvas` pinned to `EarthSurfaceAnchorGroup` with solid-Earth
 *   horizon culling, hover tooltips, detail cards, and cache-busted camera refresh.
 */

const REFRESH_INTERVAL_MS = 180 * 1000;
const MAX_TRAFFIC_TILES = 64;
const TOMTOM_MIN_ZOOM = 9;
const TOMTOM_MAX_ZOOM = 18;

export function isPlaceholderApiKey(val) {
  const s = String(val == null ? '' : val).trim();
  return !s || /^YOUR_FREE_/i.test(s) || /^REPLACE_/i.test(s) || /^CHANGE_?ME/i.test(s);
}

export function buildTomTomFlowTileUrl(z, x, y, apiKey) {
  return `https://api.tomtom.com/traffic/map/4/tile/flow/relative0/${z}/${x}/${y}.png?key=${encodeURIComponent(String(apiKey || '').trim())}&tileSize=256`;
}

function escHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function appendCacheBust(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  const sep = raw.includes('?') ? '&' : '?';
  return `${raw}${sep}t=${Date.now()}`;
}

function extractLatLon(raw) {
  if (!raw || typeof raw !== 'object') return null;
  let lat = Number(raw.latitude ?? raw.Latitude ?? raw.lat ?? raw.Lat);
  let lon = Number(raw.longitude ?? raw.Longitude ?? raw.lon ?? raw.Lon);
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    return { lat, lon };
  }
  const coords =
    raw.geometry?.coordinates ||
    raw.roadClosureDetails?.closureEndLocation ||
    raw.RoadClosureDetails?.ClosureEndLocation ||
    raw.roadClosureDetails?.closureStartLocation ||
    raw.RoadClosureDetails?.ClosureStartLocation ||
    raw.locationPoint;
  if (Array.isArray(coords) && coords.length >= 2) {
    const a = Number(coords[0]);
    const b = Number(coords[1]);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      if (Math.abs(a) > 90 || (Math.abs(b) <= 90 && b > 20 && a < 0)) {
        return { lat: b, lon: a };
      }
      return { lat: a, lon: b };
    }
  }
  return null;
}

export function normalizeOhgoIncident(raw, idx = 0) {
  const ll = extractLatLon(raw);
  if (!ll) return null;
  const route = String(raw.routeName ?? raw.RouteName ?? raw.route ?? '').trim() || 'Ohio Route';
  const direction = String(raw.direction ?? raw.Direction ?? '').trim();
  const location = String(raw.location ?? raw.Location ?? '').trim();
  const description = String(raw.description ?? raw.Description ?? '').trim();
  const category = String(raw.category ?? raw.Category ?? 'Incident').trim();
  const roadStatus = String(raw.roadStatus ?? raw.RoadStatus ?? '').trim();
  const severity = String(raw.severity ?? raw.Severity ?? '').trim();
  const updatedRaw = raw.lastUpdated ?? raw.LastUpdated ?? raw.updated ?? raw.startDate ?? '';
  const isMajor = /closed|major|high|critical|severe|fatality/i.test(`${roadStatus} ${severity} ${category} ${description}`);

  return {
    kind: 'incident',
    id: String(raw.id ?? raw.Id ?? `inc-${ll.lat.toFixed(4)}-${ll.lon.toFixed(4)}-${idx}`),
    lat: ll.lat,
    lon: ll.lon,
    route,
    direction,
    location,
    description: description || `${category}${roadStatus ? ` (${roadStatus})` : ''}`,
    category,
    roadStatus: roadStatus || 'Active Incident',
    severity: severity || (isMajor ? 'Major' : 'Moderate'),
    isMajor,
    lastUpdated: updatedRaw ? String(updatedRaw).trim() : ''
  };
}

export function normalizeOhgoDelay(raw, idx = 0) {
  const ll = extractLatLon(raw);
  if (!ll) return null;
  const route = String(raw.routeName ?? raw.RouteName ?? raw.route ?? '').trim() || 'Ohio Corridor';
  const direction = String(raw.direction ?? raw.Direction ?? '').trim();
  const location = String(raw.location ?? raw.Location ?? '').trim();
  const description = String(raw.description ?? raw.Description ?? '').trim();
  const delayMinRaw = Number(raw.delayTime ?? raw.DelayTime ?? raw.delayMinutes ?? raw.delay);
  const travelMinRaw = Number(raw.travelTime ?? raw.TravelTime);
  const curSpd = Number(raw.currentAvgSpeed ?? raw.CurrentAvgSpeed);
  const normSpd = Number(raw.normalAvgSpeed ?? raw.NormalAvgSpeed);
  const updatedRaw = raw.lastUpdated ?? raw.LastUpdated ?? raw.updated ?? '';

  return {
    kind: 'delay',
    id: String(raw.id ?? raw.Id ?? `dly-${ll.lat.toFixed(4)}-${ll.lon.toFixed(4)}-${idx}`),
    lat: ll.lat,
    lon: ll.lon,
    route,
    direction,
    location,
    description: description || 'Active corridor congestion / travel delay',
    delayMinutes: Number.isFinite(delayMinRaw) ? Math.round(delayMinRaw) : null,
    travelTimeMinutes: Number.isFinite(travelMinRaw) ? Math.round(travelMinRaw) : null,
    currentAvgSpeed: Number.isFinite(curSpd) ? Math.round(curSpd) : null,
    normalAvgSpeed: Number.isFinite(normSpd) ? Math.round(normSpd) : null,
    startMileMarker: raw.startMileMarker ?? raw.StartMileMarker ?? null,
    endMileMarker: raw.endMileMarker ?? raw.EndMileMarker ?? null,
    lastUpdated: updatedRaw ? String(updatedRaw).trim() : ''
  };
}

export function normalizeOhgoCamera(raw, idx = 0) {
  const ll = extractLatLon(raw);
  if (!ll) return null;
  const route = String(raw.routeName ?? raw.RouteName ?? raw.route ?? '').trim() || 'OHGO Camera';
  const direction = String(raw.direction ?? raw.Direction ?? '').trim();
  const location = String(raw.location ?? raw.Location ?? '').trim();
  const description = String(raw.description ?? raw.Description ?? location ?? route).trim();
  const milepost = raw.milepost ?? raw.Milepost ?? raw.mileMarker ?? raw.MileMarker ?? null;
  const updatedRaw = raw.lastUpdated ?? raw.LastUpdated ?? raw.updated ?? '';

  const viewCandidates = [];
  const rawViews = Array.isArray(raw.cameras)
    ? raw.cameras
    : (Array.isArray(raw.cameraViews) ? raw.cameraViews : (Array.isArray(raw.views) ? raw.views : []));
  for (const v of rawViews) {
    if (!v || typeof v !== 'object') continue;
    const sUrl = String(v.smallUrl ?? v.SmallUrl ?? v.imageUrl ?? v.url ?? '').trim();
    const lUrl = String(v.largeUrl ?? v.LargeUrl ?? v.fullUrl ?? sUrl).trim();
    if (sUrl || lUrl) {
      viewCandidates.push({
        description: String(v.description ?? v.Description ?? v.direction ?? 'View').trim(),
        smallUrl: sUrl || lUrl,
        largeUrl: lUrl || sUrl
      });
    }
  }
  const topSmall = String(raw.smallUrl ?? raw.SmallUrl ?? raw.imageUrl ?? '').trim();
  const topLarge = String(raw.largeUrl ?? raw.LargeUrl ?? topSmall).trim();
  if (viewCandidates.length === 0 && (topSmall || topLarge)) {
    viewCandidates.push({
      description: direction || 'Live Snapshot',
      smallUrl: topSmall || topLarge,
      largeUrl: topLarge || topSmall
    });
  }
  if (viewCandidates.length === 0) return null;

  return {
    kind: 'camera',
    id: String(raw.id ?? raw.Id ?? `cam-${ll.lat.toFixed(4)}-${ll.lon.toFixed(4)}-${idx}`),
    lat: ll.lat,
    lon: ll.lon,
    route,
    direction,
    location,
    description,
    milepost: milepost != null && milepost !== '' ? String(milepost) : '',
    smallUrl: viewCandidates[0].smallUrl,
    largeUrl: viewCandidates[0].largeUrl,
    views: viewCandidates,
    activeViewIdx: 0,
    lastUpdated: updatedRaw ? String(updatedRaw).trim() : ''
  };
}

export function initTrafficEngine(deps = {}) {
  if (typeof window !== 'undefined' && window.__TRAFFIC_ENGINE_INIT) {
    return window.__TRAFFIC_ENGINE;
  }
  if (typeof window !== 'undefined') window.__TRAFFIC_ENGINE_INIT = true;

  const {
    THREE,
    globeGroup,
    earthSurfaceGroup,
    mountEarthSurfaceLayer,
    R_BASE_GLOBE = 100.0,
    EARTH_SURFACE_EPSILON = 0.004,
    latLonToVector3,
    latLonToTileXY,
    createSphericalMercatorTileGeometry,
    chooseOsmZoomForAltitude,
    computeScreenFullTileRadii,
    getCameraState,
    getCurrentActiveZoom,
    startCameraSlerpTo,
    setFocusToEarth
  } = deps;

  const state = {
    rev: '14.06',
    masterEnabled: false,
    flowEnabled: false,
    incidentsEnabled: false,
    camerasEnabled: false,
    loadingConfig: false,
    configLoaded: false,
    tomtomApiKey: '',
    ohgoApiKey: '',
    missingKeysNote: '',
    flowEpoch: 0,
    ohgoEpoch: 0,
    flowTimer: null,
    ohgoTimer: null,
    incidents: [],
    delays: [],
    cameras: [],
    hitTargets: [],
    lastFlowSyncUtc: null,
    lastOhgoSyncUtc: null,
    lastSyncUtc: null,
    flowError: null,
    ohgoError: null,
    lastFlowViewportSig: '',
    lastFlowZoom: 0
  };

  let trafficTilesGroup = null;
  const trafficTileCache = new Map();
  let warnedTomTomMissing = false;
  let warnedOhgoMissing = false;

  function isEarthContext() {
    return document.body?.dataset?.uiContext === 'EARTH';
  }

  function updateDiagnostics() {
    const ohgoEnabled = Boolean(state.incidentsEnabled || state.camerasEnabled);
    const missingKeys = [];
    if (state.flowEnabled && !state.tomtomApiKey) missingKeys.push('tomtomApiKey');
    if (ohgoEnabled && !state.ohgoApiKey) missingKeys.push('ohgoApiKey');

    const diag = {
      rev: '14.06',
      masterEnabled: state.masterEnabled,
      flowEnabled: state.flowEnabled,
      ohgoEnabled,
      incidentsEnabled: state.incidentsEnabled,
      camerasEnabled: state.camerasEnabled,
      tileCount: trafficTileCache.size,
      incidentCount: state.incidents.length,
      delayCount: state.delays.length,
      cameraCount: state.cameras.length,
      lastSyncUtc: state.lastSyncUtc,
      flowLastSyncUtc: state.lastFlowSyncUtc,
      ohgoLastSyncUtc: state.lastOhgoSyncUtc,
      missingKeys,
      statusNote: state.missingKeysNote || ''
    };
    if (typeof window !== 'undefined') window.__TRAFFIC_DIAGNOSTICS = diag;
    return diag;
  }

  function updateUiControls() {
    const anyOn = Boolean(state.flowEnabled || state.incidentsEnabled || state.camerasEnabled);
    state.masterEnabled = anyOn;

    const btnMaster = document.getElementById('btn-traffic-master');
    const btnFlow = document.getElementById('btn-traffic-flow');
    const btnInc = document.getElementById('btn-traffic-ohgo-incidents');
    const btnCam = document.getElementById('btn-traffic-ohgo-cameras');
    if (btnMaster) btnMaster.classList.toggle('traffic-active', anyOn);
    if (btnFlow) btnFlow.classList.toggle('traffic-active', state.flowEnabled);
    if (btnInc) btnInc.classList.toggle('traffic-active', state.incidentsEnabled);
    if (btnCam) btnCam.classList.toggle('traffic-active', state.camerasEnabled);

    const noteEl = document.getElementById('traffic-status-note');
    const needTomTom = state.flowEnabled && !state.tomtomApiKey;
    const needOhgo = (state.incidentsEnabled || state.camerasEnabled) && !state.ohgoApiKey;
    if (needTomTom || needOhgo) {
      const which = [needTomTom ? 'TomTom' : '', needOhgo ? 'OHGO' : ''].filter(Boolean).join(' & ');
      state.missingKeysNote = `Add keys to traffic_config.local.json (${which})`;
    } else if (state.flowError && state.flowEnabled) {
      state.missingKeysNote = state.flowError;
    } else if (state.ohgoError && (state.incidentsEnabled || state.camerasEnabled)) {
      state.missingKeysNote = state.ohgoError;
    } else {
      state.missingKeysNote = '';
    }
    if (noteEl) {
      noteEl.textContent = state.missingKeysNote;
      noteEl.style.display = state.missingKeysNote ? 'block' : 'none';
    }

    const pill = document.getElementById('traffic-status-pill');
    const metaEl = document.getElementById('traffic-pill-meta');
    const statsEl = document.getElementById('traffic-pill-stats');
    if (pill) {
      if (!anyOn || !isEarthContext()) {
        pill.style.display = 'none';
      } else {
        pill.style.display = 'block';
        if (metaEl) {
          if (state.missingKeysNote) {
            metaEl.textContent = state.missingKeysNote;
          } else if (state.flowEnabled && !state.lastFlowZoom) {
            metaEl.textContent = state.lastSyncUtc ? `${state.lastSyncUtc}` : 'Zoom Z9+ for Flow';
          } else {
            metaEl.textContent = state.lastSyncUtc ? `Updated ${state.lastSyncUtc}` : 'Active';
          }
        }
        if (statsEl) {
          const parts = [];
          if (state.flowEnabled) {
            const zTxt = state.lastFlowZoom >= TOMTOM_MIN_ZOOM ? `Z:${state.lastFlowZoom}` : 'Idle (<Z9)';
            parts.push(`<span style="color:#a7f3d0;">Flow Tiles: <b>${trafficTileCache.size}</b> (${zTxt})</span>`);
          }
          if (state.incidentsEnabled) {
            parts.push(`<span style="color:#fca5a5;">Incidents: <b>${state.incidents.length}</b></span>`);
            parts.push(`<span style="color:#fde047;">Delays: <b>${state.delays.length}</b></span>`);
          }
          if (state.camerasEnabled) {
            parts.push(`<span style="color:#67e8f9;">OHGO Cams: <b>${state.cameras.length}</b></span>`);
          }
          statsEl.innerHTML = parts.join(' ');
        }
      }
      window.__layoutGlobesOverlays?.();
    }

    updateDiagnostics();
  }

  async function ensureConfigLoaded(force = false) {
    if (state.configLoaded && !force) return state;
    if (state.loadingConfig) return state;
    state.loadingConfig = true;
    try {
      let cfg = null;
      if (typeof window !== 'undefined' && typeof window.globeDesktopAPI?.loadTrafficConfig === 'function') {
        cfg = await window.globeDesktopAPI.loadTrafficConfig();
      } else if (typeof fetch === 'function') {
        const res = await fetch('./traffic_config.local.json', { cache: 'no-store' });
        if (res.ok) cfg = await res.json();
      }
      if (cfg && typeof cfg === 'object') {
        state.tomtomApiKey = isPlaceholderApiKey(cfg.tomtomApiKey) ? '' : String(cfg.tomtomApiKey).trim();
        state.ohgoApiKey = isPlaceholderApiKey(cfg.ohgoApiKey) ? '' : String(cfg.ohgoApiKey).trim();
      }
      state.configLoaded = true;
    } catch (_err) {
      state.configLoaded = true;
    } finally {
      state.loadingConfig = false;
    }

    if (state.flowEnabled && !state.tomtomApiKey && !warnedTomTomMissing) {
      warnedTomTomMissing = true;
      console.warn('[TRAFFIC REV 14.06] TomTom API key not configured. Add keys to traffic_config.local.json.');
    }
    if ((state.incidentsEnabled || state.camerasEnabled) && !state.ohgoApiKey && !warnedOhgoMissing) {
      warnedOhgoMissing = true;
      console.warn('[TRAFFIC REV 14.06] OHGO API key not configured. Add keys to traffic_config.local.json.');
    }
    updateUiControls();
    return state;
  }

  function ensureTrafficTilesGroup() {
    if (!THREE || (!globeGroup && !earthSurfaceGroup)) return null;
    if (!trafficTilesGroup) {
      trafficTilesGroup = new THREE.Group();
      trafficTilesGroup.name = 'traffic_flow_tiles_group';
    }
    if (typeof mountEarthSurfaceLayer === 'function') {
      mountEarthSurfaceLayer(trafficTilesGroup, { altitudeMode: 'surface', layerId: 'map-traffic' });
    } else {
      const parent = earthSurfaceGroup || globeGroup;
      if (trafficTilesGroup.parent !== parent) parent.add(trafficTilesGroup);
      if (trafficTilesGroup.position?.set) trafficTilesGroup.position.set(0, 0, 0);
      if (trafficTilesGroup.rotation?.set) trafficTilesGroup.rotation.set(0, 0, 0);
      if (trafficTilesGroup.scale?.set) trafficTilesGroup.scale.set(1, 1, 1);
    }
    return trafficTilesGroup;
  }

  function disposeTileRecord(rec) {
    if (!rec) return;
    if (rec.mesh) {
      if (trafficTilesGroup) trafficTilesGroup.remove(rec.mesh);
      const mat = rec.mesh.material;
      if (mat) {
        if (mat.map && typeof mat.map.dispose === 'function') mat.map.dispose();
        if (typeof mat.dispose === 'function') mat.dispose();
      }
      if (rec.mesh.geometry && typeof rec.mesh.geometry.dispose === 'function') {
        rec.mesh.geometry.dispose();
      }
      rec.mesh = null;
    }
  }

  function disposeAllTrafficTiles() {
    state.flowEpoch++;
    for (const rec of trafficTileCache.values()) {
      disposeTileRecord(rec);
    }
    trafficTileCache.clear();
    if (trafficTilesGroup) {
      while (trafficTilesGroup.children.length > 0) {
        const ch = trafficTilesGroup.children[0];
        trafficTilesGroup.remove(ch);
        if (ch.material?.map?.dispose) ch.material.map.dispose();
        if (ch.material?.dispose) ch.material.dispose();
        if (ch.geometry?.dispose) ch.geometry.dispose();
      }
      trafficTilesGroup.visible = false;
    }
    state.lastFlowViewportSig = '';
    state.lastFlowZoom = 0;
    updateDiagnostics();
  }

  function evictExcessTrafficTiles(activeKeys) {
    if (trafficTileCache.size <= MAX_TRAFFIC_TILES) return;
    const candidates = Array.from(trafficTileCache.entries())
      .map(([k, rec]) => ({ k, rec, inView: activeKeys ? activeKeys.has(k) : false }))
      .sort((a, b) => (Number(a.inView) - Number(b.inView)) || (a.rec.lastUsed - b.rec.lastUsed));

    for (const item of candidates) {
      if (trafficTileCache.size <= MAX_TRAFFIC_TILES) break;
      disposeTileRecord(item.rec);
      trafficTileCache.delete(item.k);
    }
  }

  function loadTomTomTileImage(z, x, y, apiKey) {
    return new Promise((resolve, reject) => {
      if (typeof window !== 'undefined' && typeof window.globeDesktopAPI?.fetchTomTomTrafficTile === 'function') {
        window.globeDesktopAPI.fetchTomTomTrafficTile({ z, x, y, apiKey }).then((res) => {
          if (!res || !res.ok || !res.dataUrl) {
            reject(new Error(res?.error || `HTTP ${res?.status || 0}`));
            return;
          }
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('Image decode failed'));
          img.src = res.dataUrl;
        }).catch(reject);
        return;
      }
      if (typeof Image === 'undefined') {
        reject(new Error('Image constructor unavailable'));
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('TomTom tile load error'));
      img.src = buildTomTomFlowTileUrl(z, x, y, apiKey);
    });
  }

  function buildTileMeshFromImage(z, x, y, img) {
    const surfaceEps = Number.isFinite(EARTH_SURFACE_EPSILON) ? EARTH_SURFACE_EPSILON : 0.004;
    const radius = R_BASE_GLOBE + surfaceEps;
    let geo;
    if (typeof createSphericalMercatorTileGeometry === 'function') {
      geo = createSphericalMercatorTileGeometry(z, x, y, radius, 16);
    } else {
      geo = new THREE.BufferGeometry();
    }
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.88,
      depthTest: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 26;
    mesh.frustumCulled = false;
    return mesh;
  }

  function requestTrafficFlowTile(z, x, y, activeKeys, forceRefresh = false) {
    const key = `${z}/${x}/${y}`;
    const existing = trafficTileCache.get(key);
    if (existing && !forceRefresh) {
      existing.lastUsed = performance.now();
      if (existing.mesh) existing.mesh.visible = true;
      return;
    }

    const epoch = state.flowEpoch;
    const record = existing || { z, x, y, key, mesh: null, status: 'loading', lastUsed: performance.now() };
    record.status = 'loading';
    record.lastUsed = performance.now();
    trafficTileCache.set(key, record);

    loadTomTomTileImage(z, x, y, state.tomtomApiKey)
      .then((img) => {
        if (!state.flowEnabled || !isEarthContext() || epoch !== state.flowEpoch) {
          return;
        }
        const grp = ensureTrafficTilesGroup();
        if (!grp) return;
        const newMesh = buildTileMeshFromImage(z, x, y, img);
        if (record.mesh) disposeTileRecord(record);
        record.mesh = newMesh;
        record.status = 'ready';
        record.lastUsed = performance.now();
        grp.add(newMesh);
        newMesh.visible = !activeKeys || activeKeys.has(key);
        evictExcessTrafficTiles(activeKeys);

        const utc = new Date().toISOString().slice(11, 16) + ' UTC';
        state.flowError = null;
        state.lastFlowSyncUtc = utc;
        state.lastSyncUtc = utc;
        updateUiControls();
      })
      .catch((err) => {
        if (epoch !== state.flowEpoch) return;
        if (!record.mesh && trafficTileCache.get(key) === record) {
          trafficTileCache.delete(key);
        }
        const msg = String(err?.message || '');
        if (/401|403/i.test(msg)) {
          state.flowError = 'Invalid TomTom API key';
        }
        updateUiControls();
      });
  }

  function updateTrafficFlowTiles(lat, lon, altUnits, targetZoom, forceRefresh = false) {
    if (!state.flowEnabled || !isEarthContext()) {
      disposeAllTrafficTiles();
      return;
    }
    if (!state.tomtomApiKey) {
      if (trafficTilesGroup) trafficTilesGroup.visible = false;
      updateUiControls();
      return;
    }

    let z = Number.isFinite(targetZoom)
      ? Math.round(targetZoom)
      : (typeof getCurrentActiveZoom === 'function' ? getCurrentActiveZoom() : (typeof chooseOsmZoomForAltitude === 'function' ? chooseOsmZoomForAltitude(altUnits) : 10));

    if (z < TOMTOM_MIN_ZOOM) {
      state.lastFlowZoom = z;
      if (trafficTilesGroup) trafficTilesGroup.visible = false;
      for (const rec of trafficTileCache.values()) {
        if (rec.mesh) rec.mesh.visible = false;
      }
      updateUiControls();
      return;
    }

    z = Math.min(TOMTOM_MAX_ZOOM, z);
    state.lastFlowZoom = z;
    const grp = ensureTrafficTilesGroup();
    if (grp) grp.visible = true;

    let cx = 0, cy = 0;
    if (typeof latLonToTileXY === 'function') {
      const c = latLonToTileXY(lat, lon, z);
      cx = c.x; cy = c.y;
    }
    const radii = typeof computeScreenFullTileRadii === 'function'
      ? computeScreenFullTileRadii(lat, altUnits, z)
      : { radiusX: 2, radiusY: 2 };
    const rx = Math.max(1, Math.min(4, radii.radiusX || 2));
    const ry = Math.max(1, Math.min(3, radii.radiusY || 2));
    const sig = `${z}/${cx}/${cy}/${rx}x${ry}`;
    if (!forceRefresh && sig === state.lastFlowViewportSig) return;
    state.lastFlowViewportSig = sig;

    const n = Math.pow(2, z);
    const activeKeys = new Set();
    for (let dy = -ry; dy <= ry; dy++) {
      const ty = cy + dy;
      if (ty < 0 || ty >= n) continue;
      for (let dx = -rx; dx <= rx; dx++) {
        const tx = ((cx + dx) % n + n) % n;
        const key = `${z}/${tx}/${ty}`;
        activeKeys.add(key);
        requestTrafficFlowTile(z, tx, ty, activeKeys, forceRefresh);
      }
    }

    for (const [k, rec] of trafficTileCache.entries()) {
      if (rec.mesh) {
        rec.mesh.visible = activeKeys.has(k);
      }
    }
    evictExcessTrafficTiles(activeKeys);
    updateUiControls();
  }

  async function fetchOhgoEndpoint(endpoint) {
    if (typeof window !== 'undefined' && typeof window.globeDesktopAPI?.fetchOhgoTraffic === 'function') {
      return window.globeDesktopAPI.fetchOhgoTraffic({ endpoint, apiKey: state.ohgoApiKey });
    }
    const url = `https://publicapi.ohgo.com/api/v1/${endpoint}?page=1&page-size=500`;
    const res = await fetch(url, {
      headers: {
        'Authorization': `APIKEY ${state.ohgoApiKey}`,
        'Accept': 'application/json'
      }
    });
    if (!res.ok) return { ok: false, status: res.status, items: [], error: `OHGO HTTP ${res.status}` };
    const json = await res.json();
    const items = Array.isArray(json) ? json : (Array.isArray(json?.results) ? json.results : []);
    return { ok: true, status: res.status, endpoint, items, updatedUtc: new Date().toISOString().slice(11, 16) + ' UTC' };
  }

  async function refreshOhgoData(opts = {}) {
    if (!isEarthContext() || (!state.incidentsEnabled && !state.camerasEnabled)) return;
    await ensureConfigLoaded();
    const wantIncidents = state.incidentsEnabled && opts.includeIncidents !== false;
    const wantCameras = state.camerasEnabled && opts.includeCameras !== false;
    if (!state.ohgoApiKey || (!wantIncidents && !wantCameras)) {
      updateUiControls();
      return;
    }

    const reqEpoch = state.ohgoEpoch;
    const jobs = [];
    if (wantIncidents) {
      jobs.push(fetchOhgoEndpoint('incidents'));
      jobs.push(fetchOhgoEndpoint('travel-delays'));
    } else {
      jobs.push(Promise.resolve(null), Promise.resolve(null));
    }
    if (wantCameras) {
      jobs.push(fetchOhgoEndpoint('cameras'));
    } else {
      jobs.push(Promise.resolve(null));
    }

    const [incRes, dlyRes, camRes] = await Promise.allSettled(jobs);
    if (reqEpoch !== state.ohgoEpoch || !isEarthContext()) return;

    let anySuccess = false;
    let firstErr = null;

    if (wantIncidents && state.incidentsEnabled) {
      if (incRes.status === 'fulfilled' && incRes.value?.ok) {
        anySuccess = true;
        const rawList = incRes.value.items || [];
        state.incidents = rawList.map((r, i) => normalizeOhgoIncident(r, i)).filter(Boolean);
      } else if (incRes.status === 'fulfilled' && incRes.value?.error) {
        firstErr = firstErr || incRes.value.error;
      }

      if (dlyRes.status === 'fulfilled' && dlyRes.value?.ok) {
        anySuccess = true;
        const rawDly = dlyRes.value.items || [];
        state.delays = rawDly.map((r, i) => normalizeOhgoDelay(r, i)).filter(Boolean);
      } else if (dlyRes.status === 'fulfilled' && dlyRes.value?.error) {
        firstErr = firstErr || dlyRes.value.error;
      }
    }

    if (wantCameras && state.camerasEnabled) {
      if (camRes.status === 'fulfilled' && camRes.value?.ok) {
        anySuccess = true;
        const rawCams = camRes.value.items || [];
        state.cameras = rawCams.map((r, i) => normalizeOhgoCamera(r, i)).filter(Boolean);
      } else if (camRes.status === 'fulfilled' && camRes.value?.error) {
        firstErr = firstErr || camRes.value.error;
      }
    }

    if (anySuccess) {
      const utc = new Date().toISOString().slice(11, 16) + ' UTC';
      state.ohgoError = null;
      state.lastOhgoSyncUtc = utc;
      state.lastSyncUtc = utc;
    } else if (firstErr) {
      state.ohgoError = /401|403/i.test(firstErr) ? 'Invalid OHGO API key' : firstErr;
    }
    updateUiControls();
  }

  function syncTimers() {
    if (state.flowEnabled && isEarthContext()) {
      if (!state.flowTimer) {
        state.flowTimer = setInterval(() => {
          if (!state.flowEnabled || !isEarthContext()) return;
          const cam = typeof getCameraState === 'function' ? getCameraState() : null;
          if (cam) updateTrafficFlowTiles(cam.lat, cam.lon, cam.altUnits, undefined, true);
        }, REFRESH_INTERVAL_MS);
      }
    } else if (state.flowTimer) {
      clearInterval(state.flowTimer);
      state.flowTimer = null;
    }

    if ((state.incidentsEnabled || state.camerasEnabled) && isEarthContext()) {
      if (!state.ohgoTimer) {
        state.ohgoTimer = setInterval(() => {
          if ((state.incidentsEnabled || state.camerasEnabled) && isEarthContext()) {
            refreshOhgoData();
          }
        }, REFRESH_INTERVAL_MS);
      }
    } else if (state.ohgoTimer) {
      clearInterval(state.ohgoTimer);
      state.ohgoTimer = null;
    }
  }

  async function setFlowEnabled(next) {
    state.flowEnabled = Boolean(next);
    if (!state.flowEnabled) {
      disposeAllTrafficTiles();
      syncTimers();
      updateUiControls();
      return;
    }
    await ensureConfigLoaded();
    if (!state.flowEnabled) return;
    syncTimers();
    const cam = typeof getCameraState === 'function' ? getCameraState() : null;
    if (cam && isEarthContext()) {
      updateTrafficFlowTiles(cam.lat, cam.lon, cam.altUnits, undefined, true);
    } else {
      updateUiControls();
    }
  }

  async function setIncidentsEnabled(next) {
    state.incidentsEnabled = Boolean(next);
    if (!state.incidentsEnabled) {
      state.incidents = [];
      state.delays = [];
      state.ohgoEpoch++;
      if (!state.camerasEnabled) state.hitTargets.length = 0;
      syncTimers();
      updateUiControls();
      return;
    }
    await ensureConfigLoaded();
    if (!state.incidentsEnabled) return;
    syncTimers();
    await refreshOhgoData({ includeCameras: false });
  }

  async function setCamerasEnabled(next) {
    state.camerasEnabled = Boolean(next);
    if (!state.camerasEnabled) {
      state.cameras = [];
      state.ohgoEpoch++;
      if (!state.incidentsEnabled) state.hitTargets.length = 0;
      syncTimers();
      updateUiControls();
      return;
    }
    await ensureConfigLoaded();
    if (!state.camerasEnabled) return;
    syncTimers();
    await refreshOhgoData({ includeIncidents: false });
  }

  async function setTrafficEnabled(next) {
    const on = Boolean(next);
    if (!on) {
      state.flowEnabled = false;
      state.incidentsEnabled = false;
      state.camerasEnabled = false;
      disposeAllTrafficTiles();
      state.incidents = [];
      state.delays = [];
      state.cameras = [];
      state.ohgoEpoch++;
      state.hitTargets.length = 0;
      syncTimers();
      updateUiControls();
      return;
    }
    state.flowEnabled = true;
    state.incidentsEnabled = true;
    state.camerasEnabled = true;
    await ensureConfigLoaded();
    if (!state.flowEnabled && !state.incidentsEnabled && !state.camerasEnabled) return;
    syncTimers();
    const cam = typeof getCameraState === 'function' ? getCameraState() : null;
    if (cam && isEarthContext() && state.flowEnabled) {
      updateTrafficFlowTiles(cam.lat, cam.lon, cam.altUnits, undefined, true);
    }
    await refreshOhgoData();
    updateUiControls();
  }

  async function syncAllNow() {
    await ensureConfigLoaded(true);
    if (state.flowEnabled && isEarthContext()) {
      const cam = typeof getCameraState === 'function' ? getCameraState() : null;
      if (cam) updateTrafficFlowTiles(cam.lat, cam.lon, cam.altUnits, undefined, true);
    }
    if ((state.incidentsEnabled || state.camerasEnabled) && isEarthContext()) {
      await refreshOhgoData();
    }
  }

  function openIncidentOrDelayCard(item) {
    const card = document.getElementById('selected-card');
    const cardName = document.getElementById('card-name');
    const cardDetails = document.getElementById('card-details');
    if (!card || !cardName || !cardDetails) return;

    if (item.kind === 'delay') {
      card.style.borderColor = '#fb923c';
      cardName.innerHTML = `<span style="color:#fb923c;">⏳ OHGO Delay — ${escHtml(item.route)}${item.direction ? ` (${escHtml(item.direction)})` : ''}</span>`;
      const speedLine = (item.currentAvgSpeed != null || item.normalAvgSpeed != null)
        ? `Speed: <b style="color:#fde047;">${item.currentAvgSpeed ?? '--'} mph</b> (normal ${item.normalAvgSpeed ?? '--'} mph)`
        : '';
      cardDetails.innerHTML = `
        <div style="font-size:10px; color:#cbd5e1; margin-bottom:4px;">${escHtml(item.location || item.description)}</div>
        <div style="display:grid; grid-template-columns:repeat(2,1fr); gap:5px; margin-bottom:5px;">
          <div style="background:rgba(15,23,42,0.84); padding:4px 6px; border-radius:5px; border:1px solid rgba(251,146,60,0.28);">
            <span style="font-size:8.4px; color:#94a3b8; display:block;">DELAY ESTIMATE</span>
            <b style="color:#fb923c;">${item.delayMinutes != null ? `+${item.delayMinutes} min` : 'Slowdown'}</b>
          </div>
          <div style="background:rgba(15,23,42,0.84); padding:4px 6px; border-radius:5px; border:1px solid rgba(250,204,21,0.28);">
            <span style="font-size:8.4px; color:#94a3b8; display:block;">TRAVEL TIME</span>
            <b style="color:#fde047;">${item.travelTimeMinutes != null ? `${item.travelTimeMinutes} min` : '--'}</b>
          </div>
        </div>
        <div style="font-size:9.5px; color:#e2e8f0; margin-bottom:4px;">${escHtml(item.description)}</div>
        <div style="font-size:9px; color:#94a3b8; font-family:monospace;">
          ${speedLine ? `${speedLine} &bull; ` : ''}Updated: ${escHtml(item.lastUpdated || state.lastOhgoSyncUtc || 'Live')}
        </div>
      `;
    } else {
      const col = item.isMajor ? '#ef4444' : '#f59e0b';
      card.style.borderColor = col;
      cardName.innerHTML = `<span style="color:${col};">⚠️ ${escHtml(item.category)} — ${escHtml(item.route)}${item.direction ? ` (${escHtml(item.direction)})` : ''}</span>`;
      cardDetails.innerHTML = `
        <div style="display:flex; justify-content:space-between; font-size:9.6px; color:#94a3b8; font-family:monospace; margin-bottom:4px;">
          <span>Status: <b style="color:${col};">${escHtml(item.roadStatus)}</b></span>
          <span>Severity: <b style="color:#fde68a;">${escHtml(item.severity)}</b></span>
        </div>
        <div style="font-size:10px; color:#f8fafc; margin-bottom:4px;"><b>${escHtml(item.location)}</b></div>
        <div style="font-size:9.8px; color:#e2e8f0; margin-bottom:5px;">${escHtml(item.description)}</div>
        <div style="font-size:9px; color:#94a3b8; font-family:monospace;">
          Coords: ${item.lat.toFixed(4)}°, ${item.lon.toFixed(4)}° &bull; Updated: ${escHtml(item.lastUpdated || state.lastOhgoSyncUtc || 'Live')}
        </div>
      `;
    }
    card.style.display = 'block';
    window.__layoutGlobesOverlays?.();
  }

  function openCameraCard(cam) {
    const card = document.getElementById('selected-card');
    const cardName = document.getElementById('card-name');
    const cardDetails = document.getElementById('card-details');
    if (!card || !cardName || !cardDetails) return;

    const views = Array.isArray(cam.views) && cam.views.length ? cam.views : [{ description: 'Snapshot', smallUrl: cam.smallUrl, largeUrl: cam.largeUrl }];
    let viewIdx = Math.max(0, Math.min(views.length - 1, cam.activeViewIdx || 0));
    const activeView = views[viewIdx];
    const baseImgUrl = activeView.largeUrl || activeView.smallUrl;

    card.style.borderColor = '#22d3ee';
    cardName.innerHTML = `<span style="color:#22d3ee;">📷 OHGO Camera — ${escHtml(cam.route)}${cam.direction ? ` (${escHtml(cam.direction)})` : ''}</span>`;
    cardDetails.innerHTML = `
      <div style="font-size:10px; color:#e2e8f0; margin-bottom:5px;">
        <b>${escHtml(cam.description || cam.location)}</b>${cam.milepost ? ` &bull; <span style="color:#fde68a;">MP ${escHtml(cam.milepost)}</span>` : ''}
      </div>
      <div style="position:relative; background:rgba(9,14,26,0.9); border:1px solid rgba(34,211,238,0.3); border-radius:6px; overflow:hidden; margin-bottom:6px; text-align:center;">
        <img id="traffic-cam-img" src="${escHtml(appendCacheBust(baseImgUrl))}" alt="${escHtml(cam.description)}" style="width:100%; max-height:220px; object-fit:cover; display:block;" />
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
        <span id="traffic-cam-refreshed-at" style="font-size:9px; color:#94a3b8; font-family:monospace;">Snapshot: ${escHtml(cam.lastUpdated || new Date().toISOString().slice(11, 19) + ' UTC')}</span>
        <div style="display:flex; gap:5px; align-items:center;">
          ${views.length > 1 ? `<button id="btn-traffic-cam-next-view" class="zoom-btn-mini" style="width:auto; padding:0 7px; font-size:9px; border-color:#38bdf8; color:#bae6fd;">View ${viewIdx + 1}/${views.length}</button>` : ''}
          <button id="btn-traffic-cam-refresh" class="zoom-btn-mini" style="width:auto; padding:0 8px; font-size:9.2px; border-color:#22d3ee; color:#a5f3fc;">↻ Refresh Image</button>
        </div>
      </div>
    `;
    card.style.display = 'block';

    const imgEl = document.getElementById('traffic-cam-img');
    const tsEl = document.getElementById('traffic-cam-refreshed-at');
    if (imgEl && activeView.smallUrl && activeView.smallUrl !== activeView.largeUrl) {
      imgEl.onerror = () => {
        if (!imgEl.dataset.fallbackUsed) {
          imgEl.dataset.fallbackUsed = '1';
          imgEl.src = appendCacheBust(activeView.smallUrl);
        }
      };
    }

    document.getElementById('btn-traffic-cam-refresh')?.addEventListener('click', () => {
      const curView = views[viewIdx] || activeView;
      const freshUrl = appendCacheBust(curView.largeUrl || curView.smallUrl);
      if (imgEl) {
        delete imgEl.dataset.fallbackUsed;
        imgEl.src = freshUrl;
      }
      if (tsEl) tsEl.textContent = `Refreshed: ${new Date().toISOString().slice(11, 19)} UTC`;
    });

    document.getElementById('btn-traffic-cam-next-view')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      viewIdx = (viewIdx + 1) % views.length;
      cam.activeViewIdx = viewIdx;
      const v = views[viewIdx];
      if (imgEl) {
        delete imgEl.dataset.fallbackUsed;
        imgEl.src = appendCacheBust(v.largeUrl || v.smallUrl);
      }
      const btnNext = document.getElementById('btn-traffic-cam-next-view');
      if (btnNext) btnNext.textContent = `View ${viewIdx + 1}/${views.length}`;
      if (tsEl) tsEl.textContent = `${v.description || 'View'} • ${new Date().toISOString().slice(11, 19)} UTC`;
    });

    window.__layoutGlobesOverlays?.();
  }

  function renderTraffic2DOverlay({ labelsCtx, globeGroup: gGroup, earthSurfaceGroup: esGroup, camera, R_BASE_GLOBE: rGlobe, EARTH_SURFACE_EPSILON: rEps, latLonToVector3: ll2v, THREE: T3, currentAlt }) {
    state.hitTargets.length = 0;
    if ((!state.incidentsEnabled && !state.camerasEnabled) || !labelsCtx || !camera || !isEarthContext()) return;
    const anchorGroup = esGroup || earthSurfaceGroup || gGroup || globeGroup;
    const toVec = ll2v || latLonToVector3;
    if (!anchorGroup || !toVec || !T3) return;

    const baseR = Number.isFinite(rGlobe) ? rGlobe : R_BASE_GLOBE;
    const surfEps = Number.isFinite(rEps) ? rEps : (Number.isFinite(EARTH_SURFACE_EPSILON) ? EARTH_SURFACE_EPSILON : 0.004);
    const pinR = baseR + surfEps;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gCenter = new T3.Vector3();
    if (typeof anchorGroup.getWorldPosition === 'function') anchorGroup.getWorldPosition(gCenter);
    const camVec = camera.position.clone().sub(gCenter);
    const camDist = camVec.length();
    const camNorm = camVec.clone().normalize();
    const horizonDotMin = baseR / Math.max(baseR + 0.0001, camDist);
    const altUnits = Number.isFinite(currentAlt) ? currentAlt : Math.max(0.001, camDist - baseR);
    const worldPos = new T3.Vector3();
    const dirNorm = new T3.Vector3();

    const projectSurfacePt = (lat, lon) => {
      toVec(lat, lon, pinR, worldPos);
      anchorGroup.localToWorld(worldPos);
      dirNorm.copy(worldPos).sub(gCenter).normalize();
      if (dirNorm.dot(camNorm) < horizonDotMin) return null;
      const proj = worldPos.clone().project(camera);
      if (proj.z < -1 || proj.z > 1) return null;
      const sx = (proj.x * 0.5 + 0.5) * vw;
      const sy = (-proj.y * 0.5 + 0.5) * vh;
      if (sx < -12 || sx > vw + 12 || sy < -12 || sy > vh + 12) return null;
      return { sx, sy };
    };

    // 1. Zoom-adaptive OHGO cameras (clustered cleanly at statewide/regional zoom)
    if (state.camerasEnabled && state.cameras.length > 0) {
      const cellPx = altUnits >= 4.0 ? 42 : altUnits >= 0.8 ? 24 : altUnits >= 0.12 ? 12 : 0;
      const seenCells = new Set();
      for (const camItem of state.cameras) {
        const pt = projectSurfacePt(camItem.lat, camItem.lon);
        if (!pt) continue;
        if (cellPx > 0) {
          const ck = `${Math.floor(pt.sx / cellPx)}_${Math.floor(pt.sy / cellPx)}`;
          if (seenCells.has(ck)) continue;
          seenCells.add(ck);
        }
        labelsCtx.save();
        labelsCtx.fillStyle = '#22d3ee';
        labelsCtx.strokeStyle = '#09111f';
        labelsCtx.lineWidth = 1.4;
        labelsCtx.beginPath();
        labelsCtx.roundRect ? labelsCtx.roundRect(pt.sx - 4.5, pt.sy - 3.5, 9, 7, 2) : labelsCtx.rect(pt.sx - 4.5, pt.sy - 3.5, 9, 7);
        labelsCtx.fill();
        labelsCtx.stroke();
        labelsCtx.fillStyle = '#083344';
        labelsCtx.beginPath();
        labelsCtx.arc(pt.sx, pt.sy, 1.8, 0, Math.PI * 2);
        labelsCtx.fill();
        labelsCtx.restore();
        state.hitTargets.push({ kind: 'camera', x: pt.sx, y: pt.sy, r: 10, item: camItem });
      }
    }

    // 2. OHGO Travel Delays (orange/yellow badges)
    if (state.incidentsEnabled && state.delays.length > 0) {
      for (const dly of state.delays) {
        const pt = projectSurfacePt(dly.lat, dly.lon);
        if (!pt) continue;
        labelsCtx.save();
        labelsCtx.fillStyle = (dly.delayMinutes || 0) >= 15 ? '#fb923c' : '#facc15';
        labelsCtx.strokeStyle = '#09111f';
        labelsCtx.lineWidth = 1.5;
        labelsCtx.beginPath();
        labelsCtx.arc(pt.sx, pt.sy, 4.4, 0, Math.PI * 2);
        labelsCtx.fill();
        labelsCtx.stroke();
        if (altUnits < 2.5 && dly.delayMinutes != null) {
          labelsCtx.font = '700 8.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
          const lbl = `+${dly.delayMinutes}m`;
          const tw = labelsCtx.measureText(lbl).width;
          labelsCtx.fillStyle = 'rgba(9,15,29,0.88)';
          labelsCtx.fillRect(pt.sx + 6, pt.sy - 6, tw + 6, 12);
          labelsCtx.fillStyle = '#fde047';
          labelsCtx.fillText(lbl, pt.sx + 9, pt.sy + 3);
        }
        labelsCtx.restore();
        state.hitTargets.push({ kind: 'delay', x: pt.sx, y: pt.sy, r: 11, item: dly });
      }
    }

    // 3. OHGO Incidents (red/amber warning triangles on top)
    if (state.incidentsEnabled && state.incidents.length > 0) {
      for (const inc of state.incidents) {
        const pt = projectSurfacePt(inc.lat, inc.lon);
        if (!pt) continue;
        const fill = inc.isMajor ? '#ef4444' : '#f59e0b';
        labelsCtx.save();
        labelsCtx.fillStyle = fill;
        labelsCtx.strokeStyle = '#09111f';
        labelsCtx.lineWidth = 1.5;
        labelsCtx.beginPath();
        labelsCtx.moveTo(pt.sx, pt.sy - 6.0);
        labelsCtx.lineTo(pt.sx + 5.5, pt.sy + 4.5);
        labelsCtx.lineTo(pt.sx - 5.5, pt.sy + 4.5);
        labelsCtx.closePath();
        labelsCtx.fill();
        labelsCtx.stroke();
        labelsCtx.restore();
        state.hitTargets.push({ kind: 'incident', x: pt.sx, y: pt.sy, r: 12, item: inc });
      }
    }
  }

  if (typeof document !== 'undefined') {
    document.getElementById('btn-traffic-master')?.addEventListener('click', () => {
      const anyOn = Boolean(state.flowEnabled || state.incidentsEnabled || state.camerasEnabled);
      setTrafficEnabled(!anyOn);
    });
    document.getElementById('btn-traffic-flow')?.addEventListener('click', () => setFlowEnabled(!state.flowEnabled));
    document.getElementById('btn-traffic-ohgo-incidents')?.addEventListener('click', () => setIncidentsEnabled(!state.incidentsEnabled));
    document.getElementById('btn-traffic-ohgo-cameras')?.addEventListener('click', () => setCamerasEnabled(!state.camerasEnabled));
    document.getElementById('btn-traffic-sync')?.addEventListener('click', () => syncAllNow());

    if (typeof MutationObserver !== 'undefined' && document.body) {
      new MutationObserver(() => {
        if (!isEarthContext()) {
          disposeAllTrafficTiles();
          state.hitTargets.length = 0;
          syncTimers();
        } else if (state.flowEnabled || state.incidentsEnabled || state.camerasEnabled) {
          syncTimers();
          if (state.flowEnabled) {
            const cam = typeof getCameraState === 'function' ? getCameraState() : null;
            if (cam) updateTrafficFlowTiles(cam.lat, cam.lon, cam.altUnits, undefined, false);
          }
        }
        updateUiControls();
      }).observe(document.body, { attributes: true, attributeFilter: ['data-ui-context'] });
    }
  }

  if (typeof window !== 'undefined') {
    window.__EARTH_2D_OVERLAY_HOOKS = window.__EARTH_2D_OVERLAY_HOOKS || [];
    window.__EARTH_2D_OVERLAY_HOOKS.push(renderTraffic2DOverlay);

    window.__EARTH_HOVER_PICK_HOOKS = window.__EARTH_HOVER_PICK_HOOKS || [];
    window.__EARTH_HOVER_PICK_HOOKS.push((clientX, clientY) => {
      if (!state.incidentsEnabled && !state.camerasEnabled) return null;
      let best = null;
      let bestD = 999;
      for (const h of state.hitTargets) {
        const d = Math.hypot(clientX - h.x, clientY - h.y);
        if (d <= h.r && d < bestD) { bestD = d; best = h; }
      }
      if (!best) return null;
      const item = best.item;
      if (best.kind === 'camera') {
        return {
          service: 'TRAFFIC_OHGO',
          callSign: `${item.route} Cam`,
          lat: item.lat,
          lon: item.lon,
          renderTooltipHtml: () => `
            <div class="tt-header">
              <span class="tt-call" style="color:#22d3ee;">📷 ${escHtml(item.route)}</span>
              <span class="tt-freq">OHGO CAM</span>
            </div>
            <div class="tt-meta">
              <div>${escHtml(item.description || item.location)}</div>
              <div>${item.milepost ? `MP ${escHtml(item.milepost)} &bull; ` : ''}Click for live snapshot</div>
            </div>`,
          onSelect: () => openCameraCard(item)
        };
      }
      if (best.kind === 'delay') {
        return {
          service: 'TRAFFIC_OHGO',
          callSign: `${item.route} Delay`,
          lat: item.lat,
          lon: item.lon,
          renderTooltipHtml: () => `
            <div class="tt-header">
              <span class="tt-call" style="color:#fb923c;">⏳ ${escHtml(item.route)}</span>
              <span class="tt-freq">${item.delayMinutes != null ? `+${item.delayMinutes} min` : 'DELAY'}</span>
            </div>
            <div class="tt-meta">
              <div>${escHtml(item.location || item.description)}</div>
              <div>${item.currentAvgSpeed != null ? `${item.currentAvgSpeed} mph &bull; ` : ''}Click for delay details</div>
            </div>`,
          onSelect: () => openIncidentOrDelayCard(item)
        };
      }
      const incCol = item.isMajor ? '#ef4444' : '#f59e0b';
      return {
        service: 'TRAFFIC_OHGO',
        callSign: `${item.route} Incident`,
        lat: item.lat,
        lon: item.lon,
        renderTooltipHtml: () => `
          <div class="tt-header">
            <span class="tt-call" style="color:${incCol};">⚠️ ${escHtml(item.route)}</span>
            <span class="tt-freq">${escHtml(item.roadStatus || item.category)}</span>
          </div>
          <div class="tt-meta">
            <div>${escHtml(item.location || item.description)}</div>
            <div>Click for incident report</div>
          </div>`,
        onSelect: () => openIncidentOrDelayCard(item)
      };
    });
  }

  const api = {
    rev: '14.06',
    getState: () => state,
    setEnabled: setTrafficEnabled,
    setFlowEnabled,
    setIncidentsEnabled,
    setCamerasEnabled,
    syncAllNow,
    disposeAllTrafficTiles,
    refreshOhgoData,
    onCameraMoved: (lat, lon, altUnits, zoom) => {
      if (!state.flowEnabled || !isEarthContext()) return;
      updateTrafficFlowTiles(lat, lon, altUnits, zoom, false);
    }
  };

  if (typeof window !== 'undefined') window.__TRAFFIC_ENGINE = api;
  updateDiagnostics();
  console.log('[TRAFFIC REV 14.06] Real-Time TomTom Traffic Flow & OHGO Incidents/Cameras engine ready (All OFF by default).');
  return api;
}
