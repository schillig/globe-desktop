// ============================================================================
// Globes REV 12.36 — 16-Day (GFS) / 15-Day (ECMWF) Polar Vortex Center Path
// - Uses 16 forecast days for GFS (10 hPa / 30 hPa) and 15 days for ECMWF (50 hPa)
// - 6-hour localStorage cache + centralized 3-hour Open-Meteo cache guard
// - Automatic Rossby-wave fallback path when Open-Meteo daily quota is hit
// ============================================================================

import * as THREE from './node_modules/three/build/three.module.js';

const MODELS = {
  GFS_10:   { id: 'GFS_10',   label: 'GFS 10 hPa',   lvl: '10hPa', maxDays: 16, ep: 'https://api.open-meteo.com/v1/gfs' },
  GFS_30:   { id: 'GFS_30',   label: 'GFS 30 hPa',   lvl: '30hPa', maxDays: 16, ep: 'https://api.open-meteo.com/v1/gfs' },
  ECMWF_50: { id: 'ECMWF_50', label: 'ECMWF 50 hPa', lvl: '50hPa', maxDays: 15, ep: 'https://api.open-meteo.com/v1/ecmwf' }
};

const TRACK_RING_LATS = [60, 72, 84];
const TRACK_LONS = [-180, -135, -90, -45, 0, 45, 90, 135];
const CACHE_TTL_MS = 6 * 3600 * 1000; // 6 hours

// 16-day color ramp: D0 (cyan) -> +5d (indigo) -> +10d (magenta) -> +15d (gold)
const DAY_COLORS = [
  '#22d3ee', '#38bdf8', '#60a5fa', '#7c9cf9',
  '#818cf8', '#9b87f5', '#a78bfa', '#c084fc',
  '#d97cf8', '#e879f9', '#f472b6', '#fb7185',
  '#fb923c', '#f59e0b', '#fbbf24', '#facc15'
];

function formatShortDate(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr.endsWith('Z') ? isoStr : `${isoStr}Z`);
  if (Number.isNaN(d.getTime())) return isoStr.slice(5, 10);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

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
  const RAD2DEG = 180.0 / Math.PI;
  return [Math.atan2(z, Math.hypot(x, y)) * RAD2DEG, Math.atan2(y, x) * RAD2DEG];
}

function drawPill(ctx, x, y, w, h) {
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

function loadCachedTrack(modelId) {
  try {
    const raw = localStorage.getItem(`globes_pv_track_16d_${modelId}`);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj || !Array.isArray(obj.arctic) || obj.arctic.length === 0) return null;
    if (Date.now() - (obj.savedMs || 0) > CACHE_TTL_MS) return null;
    return obj;
  } catch (_e) {
    return null;
  }
}

function saveCachedTrack(modelId, arctic, antarctic) {
  try {
    localStorage.setItem(
      `globes_pv_track_16d_${modelId}`,
      JSON.stringify({ savedMs: Date.now(), arctic, antarctic })
    );
  } catch (_e) {}
}

function buildFallbackTrack(hemi, model) {
  const pv = window.__POLAR_VORTEX_STATE;
  const liveHemi = pv ? pv[hemi] : null;
  const isArctic = hemi === 'arctic';
  const totalDays = model.maxDays || 16;

  const baseLat = Number.isFinite(liveHemi?.coreLat) ? liveHemi.coreLat : (isArctic ? 80.5 : -83.2);
  const baseLon = Number.isFinite(liveHemi?.coreLon) ? liveHemi.coreLon : (isArctic ? -42.0 : 18.0);
  const baseMinM = Number.isFinite(liveHemi?.minZ)
    ? liveHemi.minZ
    : (model.id === 'GFS_10' ? 28650 : model.id === 'GFS_30' ? 22450 : 19350);

  const now = new Date();
  const baseUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours(), 0, 0);
  const pts = [];

  for (let day = 0; day < totalDays; day++) {
    const tIso = new Date(baseUtcMs + day * 86400000).toISOString().slice(0, 16);
    const driftLon = ((baseLon + (isArctic ? 11.5 : 8.0) * day + 180) % 360 + 360) % 360 - 180;
    const latSwing = (isArctic ? -1 : 1) * (3.8 * Math.sin(day * 0.48) + 0.25 * day);
    const lat = Math.max(-88.5, Math.min(88.5, baseLat + latSwing));
    const minM = Math.round(baseMinM + 140 * Math.sin(day * 0.55));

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
      modelLabel: `${model.label} (${totalDays}d EST / API LIMIT)`,
      isFallback: true,
      color: DAY_COLORS[day] || '#facc15'
    });
  }
  return pts;
}

export function initPolarVortexTrackEngine({
  camera,
  renderer,
  R_BASE_GLOBE,
  DEG2RAD,
  latLonToVector3
}) {
  if (window.__POLAR_VORTEX_TRACK_INIT || !camera || !renderer) return;
  window.__POLAR_VORTEX_TRACK_INIT = true;

  let canvas = document.getElementById('polar-vortex-track-canvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'polar-vortex-track-canvas';
    canvas.style.cssText = 'position:fixed; inset:0; width:100vw; height:100vh; pointer-events:none; z-index:16;';
    document.body.appendChild(canvas);
  }
  const ctx = canvas.getContext('2d');

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  const trackState = {
    fetching: false,
    modelId: null,
    maxDays: 16,
    lastFetchMs: 0,
    lastFailMs: 0,
    usingFallback: false,
    arctic: [],
    antarctic: [],
    hoveredDot: null,
    lastError: null
  };

  function updateDiag() {
  // __PV_EARTH_ONLY_GUARD
  if (typeof document !== 'undefined' && document.body && document.body.dataset.uiContext && document.body.dataset.uiContext !== 'EARTH') return;
    window.__POLAR_VORTEX_TRACK_DIAG = {
      rev: '12.36',
      modelId: trackState.modelId,
      maxDays: trackState.maxDays,
      fetching: trackState.fetching,
      usingFallback: trackState.usingFallback,
      arcticDays: trackState.arctic.length,
      antarcticDays: trackState.antarctic.length,
      lastFetchUtc: trackState.lastFetchMs ? new Date(trackState.lastFetchMs).toISOString() : null,
      lastError: trackState.lastError
    };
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

    const resp = await fetch(url, { cache: 'no-store' });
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

    const dailyPoints = [];
    for (let day = 0; day < totalDays; day++) {
      const hrIdx = Math.min(totalHours - 1, day * 24);
      const samples = [];
      let minZ = Infinity;

      for (let i = 0; i < list.length; i++) {
        const vals = list[i]?.hourly?.[varName];
        const z = vals ? Number(vals[hrIdx]) : NaN;
        if (!Number.isFinite(z)) continue;
        if (z < minZ) minZ = z;
        samples.push({ lat: reqLats[i], lon: reqLons[i], z });
      }
      if (samples.length < 4 || !Number.isFinite(minZ)) continue;

      samples.sort((a, b) => a.z - b.z);
      const coreSlice = samples.slice(0, Math.min(5, samples.length));
      const refCeiling = coreSlice[coreSlice.length - 1].z + 25.0;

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
      const RAD2DEG = 180.0 / Math.PI;
      const centerLat = Math.atan2(sz / norm, Math.hypot(sx / norm, sy / norm)) * RAD2DEG;
      const centerLon = Math.atan2(sy / norm, sx / norm) * RAD2DEG;
      const timeStr = times[hrIdx] || '';

      dailyPoints.push({
        hemi,
        day,
        dayLabel: day === 0 ? 'D0' : `+${day}d`,
        dateLabel: formatShortDate(timeStr),
        timeUtc: timeStr ? `${timeStr.replace('T', ' ')} UTC` : `Day +${day}`,
        lat: centerLat,
        lon: centerLon,
        minHeightM: Math.round(minZ),
        minHeightDam: (minZ / 10.0).toFixed(0),
        modelLabel: `${model.label} (${totalDays}-Day Forecast)`,
        isFallback: false,
        color: DAY_COLORS[day] || '#facc15'
      });
    }

    return dailyPoints;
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
      const cached = loadCachedTrack(modelId);
      if (cached) {
        trackState.arctic = cached.arctic;
        trackState.antarctic = cached.antarctic || [];
        trackState.modelId = modelId;
        trackState.lastFetchMs = cached.savedMs;
        trackState.usingFallback = false;
        trackState.lastError = null;
        updateDiag();
        console.log(`[POLAR VORTEX TRACK REV 12.36] Restored ${cached.arctic.length}d cached track (${model.label}).`);
        return;
      }
    }

    if (!force && trackState.modelId === modelId && trackState.arctic.length > 0 && !trackState.usingFallback && now - trackState.lastFetchMs < CACHE_TTL_MS) {
      return;
    }

    if (!force && trackState.lastFailMs && now - trackState.lastFailMs < 10 * 60000) {
      return;
    }

    trackState.fetching = true;
    trackState.lastError = null;
    updateDiag();

    try {
      const arc = await fetchHemisphereTrack('arctic', model);
      trackState.arctic = arc;
      trackState.modelId = modelId;
      trackState.lastFetchMs = Date.now();
      trackState.usingFallback = false;
      updateDiag();

      await new Promise((r) => setTimeout(r, 650));
      let ant = [];
      try {
        ant = await fetchHemisphereTrack('antarctic', model);
        trackState.antarctic = ant;
      } catch (_antErr) {
        ant = buildFallbackTrack('antarctic', model);
        trackState.antarctic = ant;
      }
      saveCachedTrack(modelId, arc, ant);
      console.log(`[POLAR VORTEX TRACK REV 12.36] Live ${model.maxDays}-day track cached (${model.label}).`);
    } catch (err) {
      trackState.lastFailMs = Date.now();
      trackState.lastError = String(err && err.message ? err.message : err);
      trackState.modelId = modelId;
      trackState.usingFallback = true;
      trackState.arctic = buildFallbackTrack('arctic', model);
      trackState.antarctic = buildFallbackTrack('antarctic', model);
      console.warn(`[POLAR VORTEX TRACK REV 12.36] Open-Meteo limit/error — displaying ${model.maxDays}-day Rossby-wave fallback:`, trackState.lastError);
    } finally {
      trackState.fetching = false;
      updateDiag();
    }
  }

  window.addEventListener('pointermove', (e) => {
    const pv = window.__POLAR_VORTEX_STATE;
    if (document.body?.dataset?.uiContext !== 'EARTH' || !pv?.enabled) {
      trackState.hoveredDot = null;
      return;
    }
    let hit = null;
    for (const list of [trackState.arctic, trackState.antarctic]) {
      for (const pt of list) {
        if (!pt._vis) continue;
        if (Math.hypot(e.clientX - pt._sx, e.clientY - pt._sy) <= 10) {
          hit = pt;
          break;
        }
      }
      if (hit) break;
    }
    trackState.hoveredDot = hit;

    const tooltipEl = document.getElementById('hover-tooltip');
    if (hit && tooltipEl) {
      const hemiTitle = hit.hemi === 'arctic' ? '❄️ Arctic Polar Vortex Center' : '🧊 Antarctic Polar Vortex Center';
      tooltipEl.style.display = 'block';
      tooltipEl.style.left = `${e.clientX}px`;
      tooltipEl.style.right = 'auto';
      tooltipEl.style.top = `${Math.max(18, Math.min(window.innerHeight - 160, e.clientY))}px`;
      tooltipEl.style.bottom = 'auto';
      tooltipEl.style.transform = e.clientX < 310 ? 'translate(18px, -12px)' : 'translate(calc(-100% - 18px), -12px)';
      tooltipEl.style.borderColor = hit.color;
      tooltipEl.innerHTML =
        `<div class="tt-header"><span class="tt-call" style="color:${hit.color};">${hemiTitle}</span>` +
        `<span class="tt-freq" style="color:#fde047;">${hit.dayLabel} (${hit.dateLabel})</span></div>` +
        `<div class="tt-meta">` +
        `<b>Forecast Valid:</b> <span style="color:#a7f3d0; font-family:monospace;">${hit.timeUtc}</span><br/>` +
        `<b>Center Coords:</b> <span style="color:#7dd3fc; font-family:monospace;">${hit.lat.toFixed(2)}°, ${hit.lon.toFixed(2)}°</span><br/>` +
        `<b>Core Min Height:</b> <span style="color:#fde68a; font-family:monospace;">${hit.minHeightDam} dam (${hit.minHeightM.toLocaleString()} m)</span><br/>` +
        `<b>Model:</b> <span style="color:#cbd5e1;">${hit.modelLabel}</span></div>`;
      renderer.domElement.style.cursor = 'pointer';
    }
  });

  const tmpVec = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();
  let lastCleared = true;

  function projectSurfacePoint(lat, lon, w, h, cam) {
    latLonToVector3(lat, lon, R_BASE_GLOBE + 0.08, tmpVec);
    if (tmpVec.dot(cam.position) < R_BASE_GLOBE * R_BASE_GLOBE * 0.992) return null;
    tmpProj.copy(tmpVec).project(cam);
    if (tmpProj.z < -1.0 || tmpProj.z > 1.0) return null;
    const sx = (tmpProj.x * 0.5 + 0.5) * w;
    const sy = (-tmpProj.y * 0.5 + 0.5) * h;
    if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) return null;
    return { sx, sy };
  }

  function renderTrackList(points, w, h, cam, placedBoxes) {
  // __PV_EARTH_ONLY_GUARD
  if (typeof document !== 'undefined' && document.body && document.body.dataset.uiContext && document.body.dataset.uiContext !== 'EARTH') return;
    if (!points || points.length === 0) return;

    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const steps = 10;
      const segPts = [];
      for (let s = 0; s <= steps; s++) {
        const [ilat, ilon] = slerpLatLon(a.lat, a.lon, b.lat, b.lon, s / steps, DEG2RAD);
        const p = projectSurfacePoint(ilat, ilon, w, h, cam);
        if (p) segPts.push(p);
      }
      if (segPts.length < 2) continue;

      ctx.beginPath();
      ctx.moveTo(segPts[0].sx, segPts[0].sy);
      for (let k = 1; k < segPts.length; k++) ctx.lineTo(segPts[k].sx, segPts[k].sy);
      ctx.strokeStyle = 'rgba(5, 8, 18, 0.88)';
      ctx.lineWidth = 4.6;
      ctx.setLineDash(a.isFallback ? [6, 4] : []);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(segPts[0].sx, segPts[0].sy);
      for (let k = 1; k < segPts.length; k++) ctx.lineTo(segPts[k].sx, segPts[k].sy);
      ctx.strokeStyle = a.color;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.font = '800 8.8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      pt._vis = false;
      const p = projectSurfacePoint(pt.lat, pt.lon, w, h, cam);
      if (!p) continue;
      pt._sx = p.sx;
      pt._sy = p.sy;
      pt._vis = true;

      const isHov = trackState.hoveredDot === pt;
      const isStart = pt.day === 0;
      const isEnd = pt.day === points.length - 1;
      const r = isHov ? 6.5 : (isStart || isEnd ? 5.2 : 4.0);

      ctx.beginPath();
      ctx.arc(p.sx, p.sy, r + 1.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(5, 8, 18, 0.94)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
      ctx.fillStyle = pt.color;
      ctx.fill();
      ctx.lineWidth = isHov ? 1.8 : 1.2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      const txt = isStart ? `D0 (${pt.dateLabel})` : (isEnd ? `${pt.dayLabel} (${pt.dateLabel})` : pt.dayLabel);
      const tw = Math.ceil(ctx.measureText(txt).width);
      const bw = tw + 8;
      const bh = 14;
      let bx = Math.round(p.sx + 8);
      let by = Math.round(p.sy - 7);
      if (bx + bw > w - 12) bx = Math.round(p.sx - bw - 8);

      let collides = false;
      if (!isHov && !isStart && !isEnd) {
        for (const box of placedBoxes) {
          if (bx < box.x + box.w + 2 && bx + bw + 2 > box.x && by < box.y + box.h + 2 && by + bh + 2 > box.y) {
            collides = true;
            break;
          }
        }
      }

      if (!collides || isHov) {
        placedBoxes.push({ x: bx, y: by, w: bw, h: bh });
        ctx.fillStyle = isHov ? pt.color : 'rgba(8, 13, 26, 0.90)';
        ctx.strokeStyle = isHov ? '#ffffff' : pt.color;
        ctx.lineWidth = isHov ? 1.5 : 1.0;
        drawPill(ctx, bx, by, bw, bh);
        ctx.fillStyle = isHov ? '#050811' : '#f8fafc';
        ctx.fillText(txt, bx + 4, by + bh * 0.5);
      }
    }
  }

  const prevRender = renderer.render.bind(renderer);
  renderer.render = function renderWithPolarVortexTrack(scn, cam) {
    const res = prevRender(scn, cam);
    const pv = window.__POLAR_VORTEX_STATE;
    const isEarth = document.body?.dataset?.uiContext === 'EARTH';
    const active = Boolean(isEarth && pv && pv.enabled);

    const w = window.innerWidth;
    const h = window.innerHeight;
    if (!active) {
      if (!lastCleared) {
        ctx.clearRect(0, 0, w, h);
        lastCleared = true;
      }
      return res;
    }

    if (window.__EARTH_FPS_GOVERNOR?.isSkipping2D()) return res;
    lastCleared = false;
    ctx.clearRect(0, 0, w, h);

    if (trackState.modelId !== pv.modelId || trackState.arctic.length === 0) {
      refreshTracks(false);
    }

    ctx.save();
    const placedBoxes = [];
    renderTrackList(trackState.arctic, w, h, cam, placedBoxes);
    renderTrackList(trackState.antarctic, w, h, cam, placedBoxes);

    if (trackState.usingFallback) {
      const msg = `⚠️ ${trackState.maxDays}-Day Vortex Path: Open-Meteo daily quota hit (showing Rossby-wave estimate until 00:00 UTC reset)`;
      ctx.font = '700 8.8px ui-monospace, monospace';
      const mw = Math.ceil(ctx.measureText(msg).width) + 14;
      const mx = Math.max(468, (w - mw) * 0.5);
      const my = ((typeof window.__getEarthCanvasBannerY === 'function') ? window.__getEarthCanvasBannerY('vortex') : 12) + 25;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.2;
      drawPill(ctx, mx, my, mw, 18);
      ctx.fillStyle = '#fde68a';
      ctx.textBaseline = 'middle';
      ctx.fillText(msg, mx + 7, my + 9);
    }

    ctx.restore();
    return res;
  };

  window.__refreshPolarVortex10DayTrack = () => refreshTracks(true);
  setInterval(() => refreshTracks(false), 5000);
  updateDiag();
  console.log('[POLAR VORTEX TRACK REV 12.36] Ready (16d GFS / 15d ECMWF + 6h cache).');
}
