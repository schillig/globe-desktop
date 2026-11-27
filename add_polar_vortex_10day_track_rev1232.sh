#!/usr/bin/env bash
set -euo pipefail

cd /home/home/Development/globe-desktop

FILES=(
  "renderer.js"
  "index.html"
)

# 1. Idempotent backups
for f in "${FILES[@]}"; do
  if [ -f "${f}.bak_pre1232" ]; then
    cp -f "${f}.bak_pre1232" "$f"
  elif [ -f "$f" ]; then
    cp -f "$f" "${f}.bak_pre1232"
  fi
done

# 2. Create modular polar_vortex_track_engine.js
cat <<'JS_EOF' > polar_vortex_track_engine.js
// ============================================================================
// Globes REV 12.32 — 10-Day Polar Vortex Center Path Engine
// Computes a 10-day (D0 through +9d) daily center trajectory for both the
// Arctic and Antarctic Polar Vortices using Open-Meteo GFS/ECMWF stratospheric
// geopotential height forecasts, rendering a smooth great-circle path with a
// labeled dot for each day and hover telemetry tooltips.
// ============================================================================

import * as THREE from './node_modules/three/build/three.module.js';

const MODELS = {
  GFS_10:   { id: 'GFS_10',   label: 'GFS 10 hPa',   lvl: '10hPa', ep: 'https://api.open-meteo.com/v1/gfs' },
  GFS_30:   { id: 'GFS_30',   label: 'GFS 30 hPa',   lvl: '30hPa', ep: 'https://api.open-meteo.com/v1/gfs' },
  ECMWF_50: { id: 'ECMWF_50', label: 'ECMWF 50 hPa', lvl: '50hPa', ep: 'https://api.open-meteo.com/v1/ecmwf' }
};

// 4 polar rings x 12 longitudes = 48 pts/hemisphere (fast single-request 10-day query)
const TRACK_RING_LATS = [55, 65, 75, 84];
const TRACK_LONS = [-180, -150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150];
const FORECAST_DAYS = 10;

// 10-day color ramp: Day 0 (cyan) -> Day +4 (violet) -> Day +9 (amber/rose)
const DAY_COLORS = [
  '#22d3ee', '#38bdf8', '#60a5fa', '#818cf8', '#a78bfa',
  '#c084fc', '#e879f9', '#f472b6', '#fb7185', '#facc15'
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
    lastFetchMs: 0,
    lastFailMs: 0,
    arctic: [],
    antarctic: [],
    hoveredDot: null,
    lastError: null
  };

  function updateDiag() {
    window.__POLAR_VORTEX_TRACK_DIAG = {
      rev: '12.32',
      modelId: trackState.modelId,
      fetching: trackState.fetching,
      arcticDays: trackState.arctic.length,
      antarcticDays: trackState.antarctic.length,
      lastFetchUtc: trackState.lastFetchMs ? new Date(trackState.lastFetchMs).toISOString() : null,
      lastError: trackState.lastError
    };
  }

  async function fetchHemisphereTrack(hemi, model) {
    const sign = hemi === 'arctic' ? 1 : -1;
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
      `&hourly=${varName}&forecast_days=${FORECAST_DAYS}&timezone=GMT`;

    const resp = await fetch(url, { cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status} (${hemi})`);
    const raw = await resp.json();
    const list = Array.isArray(raw) ? raw : [raw];
    if (list.length < 12) throw new Error(`Incomplete grid (${list.length} pts)`);

    const times = list[0]?.hourly?.time || [];
    const totalHours = times.length;
    if (totalHours < 24) throw new Error('Insufficient forecast hours');

    const dailyPoints = [];
    for (let day = 0; day < FORECAST_DAYS; day++) {
      const hrIdx = Math.min(totalHours - 1, day * 24);
      const samples = [];
      let minZ = Infinity;
      let maxZ = -Infinity;

      for (let i = 0; i < list.length; i++) {
        const vals = list[i]?.hourly?.[varName];
        const z = vals ? Number(vals[hrIdx]) : NaN;
        if (!Number.isFinite(z)) continue;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
        samples.push({ lat: reqLats[i], lon: reqLons[i], z });
      }
      if (samples.length < 6 || !Number.isFinite(minZ)) continue;

      // Sort by lowest geopotential height and compute 3D spherical weighted centroid
      // of the deepest core points (avoids antimeridian & pole discontinuities)
      samples.sort((a, b) => a.z - b.z);
      const coreSlice = samples.slice(0, Math.min(6, samples.length));
      const refCeiling = coreSlice[coreSlice.length - 1].z + 25.0;

      let sx = 0, sy = 0, sz = 0, wSum = 0;
      for (const pt of coreSlice) {
        const w = Math.pow(Math.max(1.0, refCeiling - pt.z), 2);
        const phi = pt.lat * DEG2RAD;
        const lam = pt.lon * DEG2RAD;
        sx += w * Math.cos(phi) * Math.cos(lam);
        sy += w * Math.cos(phi) * Math.sin(lam);
        sz += w * Math.sin(phi);
        wSum += w;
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
        modelLabel: model.label,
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

    const now = Date.now();
    if (trackState.fetching) return;
    if (!force && trackState.modelId === modelId && trackState.arctic.length > 0 && now - trackState.lastFetchMs < 30 * 60000) {
      return;
    }
    if (!force && trackState.lastFailMs && now - trackState.lastFailMs < 20000) return;

    trackState.fetching = true;
    trackState.lastError = null;
    updateDiag();

    try {
      const [arc, ant] = await Promise.all([
        fetchHemisphereTrack('arctic', model),
        fetchHemisphereTrack('antarctic', model)
      ]);
      trackState.arctic = arc;
      trackState.antarctic = ant;
      trackState.modelId = modelId;
      trackState.lastFetchMs = Date.now();
      console.log(`[POLAR VORTEX 10D TRACK REV 12.32] Loaded ${arc.length} Arctic & ${ant.length} Antarctic daily centers (${model.label}).`);
    } catch (err) {
      trackState.lastFailMs = Date.now();
      trackState.lastError = String(err && err.message ? err.message : err);
      console.warn('[POLAR VORTEX 10D TRACK REV 12.32] Forecast fetch failed:', trackState.lastError);
    } finally {
      trackState.fetching = false;
      updateDiag();
    }
  }

  // Hover tooltip for daily vortex center dots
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
        `<b>Model:</b> <span style="color:#cbd5e1;">${hit.modelLabel} • 10-Day Trajectory</span></div>`;
      renderer.domElement.style.cursor = 'pointer';
    }
  });

  const tmpVec = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();
  let lastCleared = true;

  function projectSurfacePoint(lat, lon, w, h, cam) {
    latLonToVector3(lat, lon, R_BASE_GLOBE + 0.08, tmpVec);
    // Exact sphere horizon visibility test: P · C > R^2
    if (tmpVec.dot(cam.position) < R_BASE_GLOBE * R_BASE_GLOBE * 0.992) return null;
    tmpProj.copy(tmpVec).project(cam);
    if (tmpProj.z < -1.0 || tmpProj.z > 1.0) return null;
    const sx = (tmpProj.x * 0.5 + 0.5) * w;
    const sy = (-tmpProj.y * 0.5 + 0.5) * h;
    if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) return null;
    return { sx, sy };
  }

  function renderTrackList(points, w, h, cam, placedBoxes) {
    if (!points || points.length === 0) return;

    // 1. Draw great-circle path segments connecting consecutive daily centers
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

      // Dark outer casing for contrast over bright clouds/snow
      ctx.beginPath();
      ctx.moveTo(segPts[0].sx, segPts[0].sy);
      for (let k = 1; k < segPts.length; k++) ctx.lineTo(segPts[k].sx, segPts[k].sy);
      ctx.strokeStyle = 'rgba(5, 8, 18, 0.85)';
      ctx.lineWidth = 4.2;
      ctx.setLineDash([]);
      ctx.stroke();

      // Colored gradient track segment
      ctx.beginPath();
      ctx.moveTo(segPts[0].sx, segPts[0].sy);
      for (let k = 1; k < segPts.length; k++) ctx.lineTo(segPts[k].sx, segPts[k].sy);
      ctx.strokeStyle = a.color;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // 2. Draw daily dots + compact day labels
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
      const r = isHov ? 6.2 : (isStart || isEnd ? 5.0 : 4.0);

      // Outer contrast halo
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, r + 1.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(5, 8, 18, 0.92)';
      ctx.fill();

      // Daily dot fill
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
      ctx.fillStyle = pt.color;
      ctx.fill();
      ctx.lineWidth = isHov ? 1.8 : 1.1;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Compact day badge (collision-guarded so close days stay readable)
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
        ctx.fillStyle = isHov ? pt.color : 'rgba(8, 13, 26, 0.88)';
        ctx.strokeStyle = isHov ? '#ffffff' : pt.color;
        ctx.lineWidth = isHov ? 1.5 : 1.0;
        drawPill(ctx, bx, by, bw, bh);
        ctx.fillStyle = isHov ? '#050811' : '#f8fafc';
        ctx.fillText(txt, bx + 4, by + bh * 0.5);
      }
    }
  }

  // Wrap renderer.render to draw the 10-day path in lockstep with the Earth globe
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

    lastCleared = false;
    ctx.clearRect(0, 0, w, h);

    if (trackState.modelId !== pv.modelId || trackState.arctic.length === 0) {
      refreshTracks(false);
    }

    ctx.save();
    const placedBoxes = [];
    renderTrackList(trackState.arctic, w, h, cam, placedBoxes);
    renderTrackList(trackState.antarctic, w, h, cam, placedBoxes);
    ctx.restore();

    return res;
  };

  window.__refreshPolarVortex10DayTrack = () => refreshTracks(true);
  setInterval(() => refreshTracks(false), 1500);
  updateDiag();
  console.log('[POLAR VORTEX 10D TRACK REV 12.32] 10-day center trajectory engine ready.');
}
JS_EOF

# 3. Wire into renderer.js, bump index.html -> REV 12.32 & sync Globe XML Prompt.xml
python3 - <<'PY'
import re
from pathlib import Path

ROOT = Path.cwd()
NEW_REV = "REV 12.32"

rpath = ROOT / "renderer.js"
rsrc = rpath.read_text(encoding="utf-8")

rsrc = re.sub(r"\n?import\s*\{\s*initPolarVortexTrackEngine\s*\}\s*from\s*['\"]\.\/polar_vortex_track_engine\.js['\"];?", "", rsrc)
rsrc = re.sub(r"\n?initPolarVortexTrackEngine\(\{[\s\S]*?\}\);?", "", rsrc)

imp_end = "// === [END: IMPORTS] ==="
assert imp_end in rsrc, "Could not find // === [END: IMPORTS] === in renderer.js"
rsrc = rsrc.replace(
    imp_end,
    "import { initPolarVortexTrackEngine } from './polar_vortex_track_engine.js';\n" + imp_end,
    1,
)

dom_anchor = "container.appendChild(renderer.domElement);"
assert dom_anchor in rsrc, "Could not find container.appendChild(renderer.domElement); in renderer.js"
rsrc = rsrc.replace(
    dom_anchor,
    dom_anchor + "\ninitPolarVortexTrackEngine({ camera, renderer, R_BASE_GLOBE, DEG2RAD, latLonToVector3 });",
    1,
)
rpath.write_text(rsrc, encoding="utf-8")
print("[OK] Wired initPolarVortexTrackEngine() into renderer.js.")

# Bump index.html -> REV 12.32
ipath = ROOT / "index.html"
isrc = ipath.read_text(encoding="utf-8")
isrc = re.sub(
    r'(<span class="osm-pill" id="gui-version-pill"[^>]*>)REV\s*[0-9.]+(</span>)',
    rf"\g<1>{NEW_REV}\g<2>",
    isrc,
    count=1,
)
ipath.write_text(isrc, encoding="utf-8")
print(f"[OK] Updated index.html to {NEW_REV}.")

# Sync index.html + renderer.js into Globe XML Prompt.xml
xml_path = ROOT / "Globe XML Prompt.xml"
if xml_path.exists():
    xsrc = xml_path.read_text(encoding="utf-8")
    for rel in ["index.html", "renderer.js"]:
        fp = ROOT / rel
        if not fp.exists():
            continue
        pat = re.compile(
            rf'(<file\s+path="{re.escape(rel)}"[^>]*>\s*<!\[CDATA\[)(.*?)(\]\]>\s*</file>)',
            re.DOTALL,
        )
        if pat.search(xsrc):
            content = fp.read_text(encoding="utf-8")
            xsrc = pat.sub(lambda m, c=content: f"{m.group(1)}\n{c}\n      {m.group(3)}", xsrc, count=1)
            print(f"[OK] Synced {rel} into Globe XML Prompt.xml.")
    xml_path.write_text(xsrc, encoding="utf-8")
PY

# 4. Syntax verification with automatic rollback
FAILED=0
for f in "polar_vortex_track_engine.js" "renderer.js"; do
  if ! node --check "$f"; then
    echo "[ERROR] Syntax check failed for $f"
    FAILED=1
  fi
done

if [ "$FAILED" -ne 0 ]; then
  echo "[ROLLBACK] Restoring pre-12.32 backups..."
  for f in "${FILES[@]}"; do
    [ -f "${f}.bak_pre1232" ] && cp -f "${f}.bak_pre1232" "$f"
  done
  exit 1
fi

echo "[DONE] REV 12.32 applied and syntax-verified."
