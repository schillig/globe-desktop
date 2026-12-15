/**
 * @file bookmarks_engine.js
 * @module BookmarksEngine
 * @description
 * Multi-bookmark & Saved Locations manager (`REV 14.07`).
 * Persists named locations (`{ id, name, lat, lon, altitudeKm, altUnits, zoom, baseMapMode, activeLayers, isHome, savedAtUtc }`)
 * across `localStorage` and Electron `userData`/cache JSON via IPC.
 *
 * Coordinate accuracy guarantees:
 * - Captures active geocoded/selected pin first (preventing mid-slerp eye drift),
 *   else in-flight slerp target, else exact center-screen surface raycast through
 *   `earthSurfaceGroup.worldToLocal(...)` -> `vector3ToLatLon(...)`.
 * - Enforces strict `lat ∈ [-90, 90]`, `lon ∈ [-180, 180]` and detects/converts
 *   accidental GeoJSON `[lon, lat]` coordinate arrays.
 * - Records `window.__LOCATION_SAVE_DIAGNOSTICS` on every save.
 */

const LS_BOOKMARKS_KEY = "globes_user_bookmarks_v14";

function escHtml(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const TRACKED_LAYER_BUTTON_IDS = [
  "btn-radar-nexrad", "btn-radar-global", "btn-nws-alerts", "btn-usgs-quakes",
  "btn-wx-clouds", "btn-wx-temps", "btn-wx-wind", "btn-wx-vortex", "btn-wx-jetstream",
  "btn-wx-fronts", "btn-wx-ocean", "btn-wx-sst", "btn-wx-enso", "btn-wx-500hpa",
  "btn-wx-mslp", "btn-wx-llj850", "btn-wx-ivt", "btn-wx-mrms", "btn-wx-glm",
  "btn-wx-lightning", "btn-wx-conv", "btn-wx-spc", "btn-wx-tropical",
  "btn-wx-flooding", "btn-wx-auroras", "btn-wx-goes-east", "btn-wx-goes-west", "btn-wx-snowfall",
  "btn-hf-sites", "btn-ubersdr", "btn-lw-towers", "btn-am-towers", "btn-tis-am",
  "btn-fm-towers", "btn-tv-towers", "btn-swpc-muf", "btn-nwr", "btn-ham",
  "btn-uls-pw", "btn-uls-ig", "btn-retail", "btn-airband", "btn-adsb", "btn-uls-mw",
  "btn-iss-track", "btn-tiangong-telemetry-toggle", "btn-shipping-ais", "btn-cyber-attacks",
  "btn-track-starlink", "btn-track-csshq", "btn-track-noaa-wx",
  "btn-telecom-cables", "btn-overlay-infra", "btn-military-conflicts",
  "btn-cen-places", "btn-cen-twp", "btn-cen-cnty", "btn-cen-states", "btn-cen-tracts"
];

export function normalizeLocationCoords(input) {
  if (!input) return null;
  let lat = NaN;
  let lon = NaN;

  if (Array.isArray(input)) {
    if (input.length < 2) return null;
    // GeoJSON coordinate array convention is [lon, lat]
    lon = Number(input[0]);
    lat = Number(input[1]);
  } else if (typeof input === "object") {
    const geomCoords = input.geometry?.coordinates || input.coordinates;
    if (Array.isArray(geomCoords) && geomCoords.length >= 2) {
      lon = Number(geomCoords[0]);
      lat = Number(geomCoords[1]);
    } else {
      lat = Number(input.lat ?? input.latitude ?? input.Lat ?? input.Latitude);
      lon = Number(input.lon ?? input.lng ?? input.longitude ?? input.Lon ?? input.Longitude);
    }
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

export function computeRoundTripErrorDeg(THREE, anchorGroup, latLonToVector3, vector3ToLatLon, rGlobe = 100.0, lat = 0, lon = 0) {
  if (!THREE || typeof latLonToVector3 !== "function" || typeof vector3ToLatLon !== "function") return 0;
  try {
    const localPt = latLonToVector3(lat, lon, rGlobe, new THREE.Vector3());
    const worldPt = localPt.clone();
    if (anchorGroup) {
      anchorGroup.updateMatrixWorld?.();
      anchorGroup.localToWorld?.(worldPt);
    }
    const backLocal = worldPt.clone();
    if (anchorGroup) {
      anchorGroup.worldToLocal?.(backLocal);
    }
    const llBack = vector3ToLatLon(backLocal);
    const dLat = Math.abs(llBack.lat - lat);
    const dLon = Math.abs(((llBack.lon - lon + 540.0) % 360.0) - 180.0);
    return Number(Math.hypot(dLat, dLon).toFixed(8));
  } catch (_e) {
    return 0;
  }
}

function isBtnOn(el) {
  if (!el) return false;
  for (const cls of el.classList) {
    if (cls === "active" || cls.endsWith("-active") || cls === "snow-active") return true;
  }
  return false;
}

const bookmarksState = {
  bookmarks: [],
  editingId: null,
  deps: {},
  group: null,
  hitTargets: []
};

function clearGroup(grp) {
  if (!grp) return;
  while (grp.children.length > 0) {
    const ch = grp.children[0];
    grp.remove(ch);
    if (ch.geometry) ch.geometry.dispose();
    if (ch.material) ch.material.dispose();
  }
}

function rebuildBookmarks3DGeometry() {
  const { THREE, globeGroup, earthSurfaceGroup, mountEarthSurfaceLayer, R_BASE_GLOBE = 100.0, EARTH_SURFACE_EPSILON = 0.004, latLonToVector3 } = bookmarksState.deps || {};
  if (!THREE || (!globeGroup && !earthSurfaceGroup) || !latLonToVector3) return;
  if (!bookmarksState.group) {
    bookmarksState.group = new THREE.Group();
    bookmarksState.group.name = "user_bookmarks_3d_group";
  }
  if (typeof mountEarthSurfaceLayer === "function") {
    mountEarthSurfaceLayer(bookmarksState.group, { altitudeMode: "surface", layerId: "user-bookmarks" });
  } else {
    const parent = earthSurfaceGroup || globeGroup;
    if (bookmarksState.group.parent !== parent) parent.add(bookmarksState.group);
  }
  clearGroup(bookmarksState.group);
  if (!bookmarksState.bookmarks.length) return;

  const verts = [];
  const colors = [];
  const cTmp = new THREE.Color();
  const rPin = R_BASE_GLOBE + (Number.isFinite(EARTH_SURFACE_EPSILON) ? EARTH_SURFACE_EPSILON : 0.004);

  for (const bm of bookmarksState.bookmarks) {
    const coords = normalizeLocationCoords(bm);
    if (!coords) continue;
    const v = latLonToVector3(coords.lat, coords.lon, rPin);
    verts.push(v.x, v.y, v.z);
    cTmp.set(bm.isHome ? "#ef4444" : "#f59e0b");
    colors.push(cTmp.r, cTmp.g, cTmp.b);
  }

  if (verts.length >= 3) {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 7.5,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.98,
      depthTest: true,
      depthWrite: false
    });
    const ptsMesh = new THREE.Points(geom, mat);
    ptsMesh.renderOrder = 35;
    bookmarksState.group.add(ptsMesh);
  }
}

function drawRoundedPill(ctx, x, y, w, h, r = 5) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function renderBookmarks2DOverlay({ labelsCtx, globeGroup, earthSurfaceGroup, camera, R_BASE_GLOBE, EARTH_SURFACE_EPSILON, latLonToVector3, THREE, showLabels }) {
  bookmarksState.hitTargets.length = 0;
  const anchorGroup = earthSurfaceGroup || bookmarksState.deps?.earthSurfaceGroup || globeGroup || bookmarksState.deps?.globeGroup;
  if (!labelsCtx || !anchorGroup || !camera || !latLonToVector3 || !THREE) return;
  if (document.body?.dataset?.uiContext !== "EARTH") return;
  if (!bookmarksState.bookmarks.length) return;

  const baseR = Number.isFinite(R_BASE_GLOBE) ? R_BASE_GLOBE : 100.0;
  const eps = Number.isFinite(EARTH_SURFACE_EPSILON) ? EARTH_SURFACE_EPSILON : 0.004;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gCenter = new THREE.Vector3();
  anchorGroup.getWorldPosition?.(gCenter);
  const camVec = camera.position.clone().sub(gCenter);
  const camDist = camVec.length();
  const camNorm = camVec.clone().normalize();
  const horizonDotMin = baseR / Math.max(baseR + 0.0001, camDist);
  const worldPos = new THREE.Vector3();
  const dirNorm = new THREE.Vector3();
  const placedBoxes = [];

  for (const bm of bookmarksState.bookmarks) {
    const coords = normalizeLocationCoords(bm);
    if (!coords) continue;
    const { lat, lon } = coords;

    latLonToVector3(lat, lon, baseR + eps, worldPos);
    anchorGroup.localToWorld(worldPos);
    dirNorm.copy(worldPos).sub(gCenter).normalize();
    if (dirNorm.dot(camNorm) < horizonDotMin) continue;

    const proj = worldPos.clone().project(camera);
    if (proj.z < -1 || proj.z > 1) continue;
    const sx = (proj.x * 0.5 + 0.5) * vw;
    const sy = (-proj.y * 0.5 + 0.5) * vh;
    if (sx < 10 || sx > vw - 10 || sy < 10 || sy > vh - 10) continue;

    labelsCtx.save();
    if (bm.isHome) {
      const pulseR = 9.0 + 3.0 * Math.sin(performance.now() * 0.006);
      labelsCtx.beginPath();
      labelsCtx.arc(sx, sy, pulseR, 0, Math.PI * 2);
      labelsCtx.strokeStyle = "rgba(56, 189, 248, 0.85)";
      labelsCtx.lineWidth = 2.0;
      labelsCtx.stroke();

      labelsCtx.beginPath();
      labelsCtx.arc(sx, sy, 5.4, 0, Math.PI * 2);
      labelsCtx.fillStyle = "#ef4444";
      labelsCtx.fill();
      labelsCtx.lineWidth = 1.8;
      labelsCtx.strokeStyle = "#fde047";
      labelsCtx.stroke();
    } else {
      labelsCtx.beginPath();
      labelsCtx.arc(sx, sy, 8.2, 0, Math.PI * 2);
      labelsCtx.fillStyle = "rgba(245, 158, 11, 0.24)";
      labelsCtx.fill();

      labelsCtx.beginPath();
      labelsCtx.arc(sx, sy, 5.0, 0, Math.PI * 2);
      labelsCtx.fillStyle = "#f59e0b";
      labelsCtx.fill();
      labelsCtx.lineWidth = 1.7;
      labelsCtx.strokeStyle = "#ffffff";
      labelsCtx.stroke();
    }

    let labelBox = null;
    if (showLabels !== false || bm.isHome) {
      labelsCtx.font = "800 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      const iconPrefix = bm.isHome ? "🏠" : "⭐";
      const cleanName = String(bm.name || "Bookmark").slice(0, 26);
      const txt = `${iconPrefix} ${cleanName} (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)`;
      const tw = Math.ceil(labelsCtx.measureText(txt).width);
      const pillW = tw + 12;
      const pillH = 18;
      let bx = Math.round(sx + 10);
      let by = Math.round(sy - pillH * 0.5);
      if (bx + pillW > vw - 12) bx = Math.round(sx - pillW - 10);

      for (let pass = 0; pass < 6; pass++) {
        let hit = false;
        for (const p of placedBoxes) {
          if (bx < p.x + p.w + 3 && bx + pillW + 3 > p.x && by < p.y + p.h + 3 && by + pillH + 3 > p.y) {
            by = p.y + p.h + 3;
            hit = true;
          }
        }
        if (!hit) break;
      }

      labelBox = { x: bx, y: by, w: pillW, h: pillH };
      placedBoxes.push(labelBox);
      labelsCtx.fillStyle = "rgba(10, 18, 34, 0.92)";
      labelsCtx.strokeStyle = bm.isHome ? "#38bdf8" : "#f59e0b";
      labelsCtx.lineWidth = 1.4;
      drawRoundedPill(labelsCtx, bx, by, pillW, pillH, 5);
      labelsCtx.fillStyle = bm.isHome ? "#fde047" : "#fef08a";
      labelsCtx.textBaseline = "middle";
      labelsCtx.fillText(txt, bx + 6, by + pillH * 0.5);
    }
    labelsCtx.restore();

    bookmarksState.hitTargets.push({ x: sx, y: sy, r: 14, box: labelBox, bm });
  }
}

function openBookmarkCard(bm) {
  if (!bm) return;
  const card = document.getElementById("selected-card");
  const cardName = document.getElementById("card-name");
  const cardDetails = document.getElementById("card-details");
  if (!card || !cardName || !cardDetails) return;

  const lat = Number(bm.lat);
  const lon = Number(bm.lon);
  const layersCount = Array.isArray(bm.activeLayers) ? bm.activeLayers.length : 0;
  const createdStr = (bm.savedAtUtc || bm.createdAtUtc)
    ? String(bm.savedAtUtc || bm.createdAtUtc).replace("T", " ").slice(0, 16) + " UTC"
    : "--";

  card.style.borderColor = bm.isHome ? "#38bdf8" : "#f59e0b";
  cardName.innerHTML = `${bm.isHome ? "🏠" : "⭐"} ${escHtml(bm.name)} ${bm.isHome ? '<span style="color:#fde047; font-size:10px; font-family:monospace;">[HOME QTH]</span>' : ""}`;
  cardDetails.innerHTML = `
    <div style="font-family:monospace; font-size:10.2px; color:#7dd3fc;">
      <b>Coordinates:</b> ${lat.toFixed(5)}°, ${lon.toFixed(5)}° &bull; <b>Map:</b> ${escHtml(String(bm.baseMapMode || "osm").toUpperCase())}
    </div>
    <div style="font-family:monospace; font-size:10px; color:#cbd5e1; margin-top:2px;">
      <b>Saved Layers:</b> ${layersCount} active &bull; <b>Saved:</b> ${escHtml(createdStr)}
    </div>
    <div style="display:flex; flex-wrap:wrap; gap:5px; margin-top:7px;">
      <button type="button" id="bm-card-fly" class="clean-pill-btn" style="border-color:#38bdf8; color:#bae6fd;">🎯 Fly Here</button>
      <button type="button" id="bm-card-fly-layers" class="clean-pill-btn" style="border-color:#10b981; color:#a7f3d0;">🗂️ Fly + Layers (${layersCount})</button>
      ${bm.isHome ? "" : '<button type="button" id="bm-card-set-home" class="clean-pill-btn" style="border-color:#facc15; color:#fef08a;">🏠 Set Home</button>'}
      <button type="button" id="bm-card-gmaps" class="clean-pill-btn" style="border-color:#60a5fa; color:#bfdbfe;">🗺️ Google Maps ↗</button>
      <button type="button" id="bm-card-delete" class="clean-pill-btn" style="border-color:#f43f5e; color:#fda4af;">✕ Delete</button>
    </div>
  `;
  card.style.display = "block";
  window.__layoutGlobesOverlays?.();

  cardDetails.querySelector("#bm-card-fly")?.addEventListener("click", () => flyToBookmark(bm, false));
  cardDetails.querySelector("#bm-card-fly-layers")?.addEventListener("click", () => flyToBookmark(bm, true));
  cardDetails.querySelector("#bm-card-set-home")?.addEventListener("click", () => {
    for (const item of bookmarksState.bookmarks) item.isHome = (item.id === bm.id);
    persistBookmarks({ syncHome: true, silentSync: false });
    openBookmarkCard(bm);
  });
  cardDetails.querySelector("#bm-card-gmaps")?.addEventListener("click", () => {
    window.globeDesktopAPI?.openGoogleMaps?.({ lat, lon, zoom: 14, style: bm.baseMapMode || "osm" });
  });
  cardDetails.querySelector("#bm-card-delete")?.addEventListener("click", () => {
    const wasHome = bm.isHome;
    bookmarksState.bookmarks = bookmarksState.bookmarks.filter((x) => x.id !== bm.id);
    if (wasHome && bookmarksState.bookmarks.length) bookmarksState.bookmarks[0].isHome = true;
    card.style.display = "none";
    persistBookmarks({ syncHome: wasHome, silentSync: true });
  });
}

export function captureCurrentCameraSnapshot(depsOverride = null) {
  const deps = depsOverride || bookmarksState.deps || {};
  const {
    getActivePinnedLocation,
    getSlerpTarget,
    getViewportCenterEarthLatLon,
    getCameraState,
    getBaseMapMode,
    getUserQthState,
    R_BASE_GLOBE = 100.0,
    EARTH_RADIUS_KM = 6371.0
  } = deps;

  const cam = typeof getCameraState === "function" ? getCameraState() : null;
  const baseMapMode = typeof getBaseMapMode === "function" ? getBaseMapMode() : "osm";
  const qth = typeof getUserQthState === "function" ? getUserQthState() : null;
  const activePin = typeof getActivePinnedLocation === "function" ? getActivePinnedLocation() : null;
  const slerp = typeof getSlerpTarget === "function" ? getSlerpTarget() : null;
  const vpCenter = typeof getViewportCenterEarthLatLon === "function" ? getViewportCenterEarthLatLon() : null;

  const activeLayers = [];
  for (const id of TRACKED_LAYER_BUTTON_IDS) {
    const el = typeof document !== "undefined" ? document.getElementById(id) : null;
    if (isBtnOn(el)) activeLayers.push(id);
  }

  let coords = null;
  let source = "viewport_surface_raycast";
  let label = "";
  let altUnits = cam && Number.isFinite(cam.altUnits) ? cam.altUnits : 0.04;

  const pinCoords = normalizeLocationCoords(activePin);
  if (pinCoords) {
    coords = pinCoords;
    source = activePin.source ? `active_pin (${activePin.source})` : "active_pin";
    label = String(activePin.label || "").trim();
    if (Number.isFinite(activePin.altUnits) && activePin.altUnits > 0) altUnits = activePin.altUnits;
  } else {
    const slerpCoords = normalizeLocationCoords(slerp);
    if (slerpCoords) {
      coords = slerpCoords;
      source = "slerp_target";
      if (Number.isFinite(slerp.altUnits) && slerp.altUnits > 0) altUnits = slerp.altUnits;
    } else {
      const rayCoords = normalizeLocationCoords(vpCenter);
      if (rayCoords) {
        coords = rayCoords;
        source = vpCenter.source || "viewport_surface_raycast";
        if (Number.isFinite(vpCenter.altUnits) && vpCenter.altUnits > 0) altUnits = vpCenter.altUnits;
      } else {
        const camCoords = normalizeLocationCoords(cam) || normalizeLocationCoords(qth);
        coords = camCoords;
        source = cam && normalizeLocationCoords(cam) ? "camera_state_fallback" : "qth_fallback";
      }
    }
  }

  if (!coords) return null;
  const altitudeKm = Number(((altUnits / R_BASE_GLOBE) * EARTH_RADIUS_KM).toFixed(3));
  return {
    lat: coords.lat,
    lon: coords.lon,
    altUnits,
    altitudeKm,
    zoom: altUnits,
    baseMapMode,
    activeLayers,
    source,
    label
  };
}

function syncHomeQthStateFromBookmarks(silent = true) {
  const { setUserQthState } = bookmarksState.deps;
  const home = bookmarksState.bookmarks.find((b) => b.isHome) || bookmarksState.bookmarks[0];
  if (home && typeof setUserQthState === "function") {
    setUserQthState(home, { silent });
  }
}

async function persistBookmarks({ syncHome = false, silentSync = true } = {}) {
  try {
    localStorage.setItem(LS_BOOKMARKS_KEY, JSON.stringify(bookmarksState.bookmarks));
  } catch (_e) {}
  if (syncHome) {
    syncHomeQthStateFromBookmarks(silentSync);
  }
  if (window.globeDesktopAPI?.saveBookmarks) {
    try {
      const res = await window.globeDesktopAPI.saveBookmarks(bookmarksState.bookmarks);
      if (res?.ok && Array.isArray(res.bookmarks)) {
        bookmarksState.bookmarks = res.bookmarks;
      }
    } catch (_e) {}
  }
  rebuildBookmarks3DGeometry();
  renderBookmarksList();
}

export function flyToBookmark(bm, applyLayers = false) {
  if (!bm) return;
  const coords = normalizeLocationCoords(bm);
  if (!coords) return;
  const { startCameraSlerpTo, switchBaseMapStyle, setFocusToEarth, setUserQthState, setActivePinnedLocation } = bookmarksState.deps;
  if (typeof setFocusToEarth === "function" && document.body?.dataset?.uiContext !== "EARTH") {
    setFocusToEarth();
  }
  if (bm.baseMapMode && typeof switchBaseMapStyle === "function") {
    switchBaseMapStyle(bm.baseMapMode);
  }
  const targetAlt = Number(bm.altUnits) || 0.04;
  if (typeof setActivePinnedLocation === "function") {
    setActivePinnedLocation({
      lat: coords.lat,
      lon: coords.lon,
      label: bm.name,
      altUnits: targetAlt,
      source: bm.isHome ? "Saved Home QTH" : "Saved Bookmark"
    });
  }
  if (typeof setUserQthState === "function") {
    setUserQthState({ ...bm, lat: coords.lat, lon: coords.lon, altUnits: targetAlt }, { silent: false, flyTo: false });
  }
  if (typeof startCameraSlerpTo === "function") {
    startCameraSlerpTo(coords.lat, coords.lon, targetAlt);
  }
  if (applyLayers && Array.isArray(bm.activeLayers)) {
    const want = new Set(bm.activeLayers);
    for (const id of TRACKED_LAYER_BUTTON_IDS) {
      const el = document.getElementById(id);
      if (!el) continue;
      const cur = isBtnOn(el);
      if (want.has(id) && !cur) el.click();
    }
  }
  const sub = document.getElementById("status-subtitle");
  if (sub) {
    sub.textContent = `⭐ Bookmark "${bm.name}" (${coords.lat.toFixed(4)}°, ${coords.lon.toFixed(4)}°)`;
  }
}

function renderBookmarksList() {
  const listEl = document.getElementById("bm-list-container");
  const countEl = document.getElementById("bm-count-label");
  if (countEl) countEl.textContent = String(bookmarksState.bookmarks.length);
  if (!listEl) return;

  if (!bookmarksState.bookmarks.length) {
    listEl.innerHTML = `<div style="font-size:9.3px; color:#94a3b8; padding:3px 4px;">No bookmarks saved yet. Enter a name above and click <b>+ Save</b>.</div>`;
    return;
  }

  listEl.innerHTML = bookmarksState.bookmarks.map((bm) => {
    const isEditing = bookmarksState.editingId === bm.id;
    const homeStar = bm.isHome ? "🏠" : "☆";
    const homeColor = bm.isHome ? "#fde047" : "#94a3b8";
    const coordStr = `${Number(bm.lat).toFixed(2)}°, ${Number(bm.lon).toFixed(2)}°`;
    if (isEditing) {
      return `
        <div class="rev14-row-item" data-bm-id="${escHtml(bm.id)}">
          <input type="text" class="bm-rename-input" value="${escHtml(bm.name)}" maxlength="60" style="flex:1; min-width:80px; padding:2px 5px; border-radius:4px; border:1px solid #38bdf8; background:#0f172a; color:#fff; font-size:9.8px;" />
          <button type="button" class="zoom-btn-mini bm-btn-save-edit" style="width:auto; padding:0 5px; font-size:8.8px; color:#a7f3d0; border-color:#10b981;">OK</button>
          <button type="button" class="zoom-btn-mini bm-btn-cancel-edit" style="width:auto; padding:0 5px; font-size:8.8px; color:#cbd5e1;">Esc</button>
        </div>`;
    }
    return `
      <div class="rev14-row-item" data-bm-id="${escHtml(bm.id)}">
        <button type="button" class="zoom-btn-mini bm-btn-home" title="${bm.isHome ? "Default Home QTH" : "Set as Default Home QTH"}" style="width:20px; height:18px; font-size:10px; color:${homeColor}; border-color:rgba(148,163,184,0.28);">${homeStar}</button>
        <button type="button" class="bm-btn-fly" title="Fly to ${escHtml(bm.name)} (${coordStr}) — Shift+Click also restores layers" style="flex:1; min-width:0; text-align:left; background:transparent; border:none; color:#f8fafc; font-size:9.8px; font-weight:700; cursor:pointer; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; padding:0 3px;">
          ${escHtml(bm.name)} <span style="color:#7dd3fc; font-weight:400; font-size:8.8px;">(${coordStr})</span>
        </button>
        <button type="button" class="zoom-btn-mini bm-btn-edit" title="Rename Bookmark" style="width:20px; height:18px; font-size:9.5px; color:#bae6fd;">✎</button>
        <button type="button" class="zoom-btn-mini bm-btn-del" title="Delete Bookmark" style="width:20px; height:18px; font-size:10px; color:#fda4af; border-color:rgba(244,63,94,0.4);">✕</button>
      </div>`;
  }).join("");

  for (const row of listEl.querySelectorAll("[data-bm-id]")) {
    const id = row.getAttribute("data-bm-id");
    const bm = bookmarksState.bookmarks.find((x) => x.id === id);
    if (!bm) continue;

    row.querySelector(".bm-btn-fly")?.addEventListener("click", (ev) => {
      flyToBookmark(bm, Boolean(ev.shiftKey));
    });
    row.querySelector(".bm-btn-home")?.addEventListener("click", () => {
      for (const item of bookmarksState.bookmarks) item.isHome = (item.id === id);
      persistBookmarks({ syncHome: true, silentSync: true });
    });
    row.querySelector(".bm-btn-edit")?.addEventListener("click", () => {
      bookmarksState.editingId = id;
      renderBookmarksList();
      const inp = listEl.querySelector(`[data-bm-id="${id}"] .bm-rename-input`);
      if (inp) { inp.focus(); inp.select(); }
    });
    row.querySelector(".bm-btn-del")?.addEventListener("click", () => {
      const wasHome = bm.isHome;
      bookmarksState.bookmarks = bookmarksState.bookmarks.filter((x) => x.id !== id);
      if (wasHome && bookmarksState.bookmarks.length) {
        bookmarksState.bookmarks[0].isHome = true;
      }
      persistBookmarks({ syncHome: wasHome, silentSync: true });
    });

    const editInp = row.querySelector(".bm-rename-input");
    if (editInp) {
      const commit = () => {
        const nextName = editInp.value.trim();
        if (nextName) {
          bm.name = nextName.slice(0, 80);
          bm.updatedAtUtc = new Date().toISOString();
        }
        bookmarksState.editingId = null;
        persistBookmarks({ syncHome: bm.isHome, silentSync: true });
      };
      row.querySelector(".bm-btn-save-edit")?.addEventListener("click", commit);
      row.querySelector(".bm-btn-cancel-edit")?.addEventListener("click", () => {
        bookmarksState.editingId = null;
        renderBookmarksList();
      });
      editInp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") { ev.preventDefault(); commit(); }
        else if (ev.key === "Escape") { ev.preventDefault(); bookmarksState.editingId = null; renderBookmarksList(); }
      });
    }
  }
}

export function addCurrentLocationBookmark(customName = "") {
  const snap = captureCurrentCameraSnapshot();
  if (!snap) return null;

  const isFromPin = snap.source.startsWith("active_pin");
  const addrVal = isFromPin ? (document.getElementById("input-us-address")?.value?.trim() || "") : "";
  const rawName = String(customName || "").trim() ||
    snap.label ||
    addrVal ||
    `Loc ${snap.lat.toFixed(4)}°, ${snap.lon.toFixed(4)}°`;
  const isFirst = bookmarksState.bookmarks.length === 0;
  const nowIso = new Date().toISOString();
  const entry = {
    id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: rawName.slice(0, 80),
    lat: Number(snap.lat.toFixed(6)),
    lon: Number(snap.lon.toFixed(6)),
    altitudeKm: snap.altitudeKm,
    altUnits: Number(snap.altUnits.toFixed(4)),
    zoom: Number(snap.zoom.toFixed(4)),
    baseMapMode: snap.baseMapMode,
    activeLayers: snap.activeLayers,
    isHome: isFirst,
    savedAtUtc: nowIso,
    createdAtUtc: nowIso,
    updatedAtUtc: nowIso
  };
  bookmarksState.bookmarks.unshift(entry);
  const nameInp = document.getElementById("bm-new-name-input");
  if (nameInp) nameInp.value = "";

  const { THREE, earthSurfaceGroup, globeGroup, latLonToVector3, vector3ToLatLon, R_BASE_GLOBE = 100.0 } = bookmarksState.deps || {};
  const roundTripErrorDeg = computeRoundTripErrorDeg(
    THREE,
    earthSurfaceGroup || globeGroup,
    latLonToVector3,
    vector3ToLatLon,
    R_BASE_GLOBE,
    entry.lat,
    entry.lon
  );

  if (typeof window !== "undefined") {
    window.__LOCATION_SAVE_DIAGNOSTICS = {
      rev: "14.07",
      name: entry.name,
      lat: entry.lat,
      lon: entry.lon,
      altitudeKm: entry.altitudeKm,
      source: snap.source,
      savedAtUtc: entry.savedAtUtc,
      roundTripErrorDeg
    };
  }

  persistBookmarks({ syncHome: entry.isHome, silentSync: true });
  return entry;
}

export async function initBookmarksEngine(deps = {}) {
  bookmarksState.deps = deps;
  if (typeof window !== "undefined" && window.__BOOKMARKS_ENGINE_INIT) {
    return window.__BOOKMARKS_ENGINE;
  }
  if (typeof window !== "undefined") window.__BOOKMARKS_ENGINE_INIT = true;

  // Load initial bookmarks from localStorage & IPC, validating strict coordinate ranges
  let loaded = [];
  try {
    const raw = localStorage.getItem(LS_BOOKMARKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) loaded = parsed;
    }
  } catch (_e) {}

  if (typeof window !== "undefined" && window.globeDesktopAPI?.loadBookmarks) {
    try {
      const res = await window.globeDesktopAPI.loadBookmarks();
      if (res?.ok && Array.isArray(res.bookmarks) && res.bookmarks.length) {
        loaded = res.bookmarks;
      }
    } catch (_e) {}
  }

  loaded = loaded
    .map((b) => {
      const coords = normalizeLocationCoords(b);
      if (!coords) return null;
      return { ...b, lat: Number(coords.lat.toFixed(6)), lon: Number(coords.lon.toFixed(6)) };
    })
    .filter(Boolean);

  if (!loaded.length && typeof deps.getUserQthState === "function") {
    const q = deps.getUserQthState();
    const qCoords = normalizeLocationCoords(q);
    if (qCoords) {
      const nowIso = new Date().toISOString();
      loaded = [{
        id: "bm_home_qth",
        name: q.label || "Home QTH",
        lat: Number(qCoords.lat.toFixed(6)),
        lon: Number(qCoords.lon.toFixed(6)),
        altitudeKm: Number((((q.altUnits || 0.025) / (deps.R_BASE_GLOBE || 100.0)) * (deps.EARTH_RADIUS_KM || 6371.0)).toFixed(3)),
        altUnits: q.altUnits || 0.025,
        zoom: q.altUnits || 0.025,
        baseMapMode: "osm",
        activeLayers: [],
        isHome: true,
        savedAtUtc: nowIso,
        createdAtUtc: nowIso,
        updatedAtUtc: nowIso
      }];
    }
  }

  bookmarksState.bookmarks = loaded;
  renderBookmarksList();
  syncHomeQthStateFromBookmarks(true);
  rebuildBookmarks3DGeometry();

  if (typeof document !== "undefined") {
    const btnSaveHome = document.getElementById("btn-save-home");
    const btnAdd = document.getElementById("btn-bm-add-current");
    const nameInp = document.getElementById("bm-new-name-input");

    if (btnSaveHome) {
      btnSaveHome.addEventListener("click", (ev) => {
        if (ev.shiftKey) {
          addCurrentLocationBookmark(nameInp?.value || "");
          return;
        }
        window.__UI_SHELL?.openSection?.("earth-map");
        const panel = document.getElementById("bookmarks-manager-panel");
        const sec = panel?.closest(".hud-section");
        if (sec) {
          sec.classList.remove("hidden-by-tab", "collapsed");
        }
        if (nameInp) {
          nameInp.focus();
          nameInp.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
        }
      });
    }

    if (btnAdd) {
      btnAdd.addEventListener("click", () => addCurrentLocationBookmark(nameInp?.value || ""));
    }
    if (nameInp) {
      nameInp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          addCurrentLocationBookmark(nameInp.value);
        }
      });
    }
  }

  if (typeof window !== "undefined") {
    window.__EARTH_2D_OVERLAY_HOOKS = window.__EARTH_2D_OVERLAY_HOOKS || [];
    window.__EARTH_2D_OVERLAY_HOOKS.push(renderBookmarks2DOverlay);

    window.__EARTH_HOVER_PICK_HOOKS = window.__EARTH_HOVER_PICK_HOOKS || [];
    window.__EARTH_HOVER_PICK_HOOKS.push((clientX, clientY) => {
      let best = null;
      let bestD = 999;
      for (const h of bookmarksState.hitTargets) {
        if (h.box && clientX >= h.box.x && clientX <= h.box.x + h.box.w && clientY >= h.box.y && clientY <= h.box.y + h.box.h) {
          best = h;
          break;
        }
        const d = Math.hypot(clientX - h.x, clientY - h.y);
        if (d <= h.r && d < bestD) {
          bestD = d;
          best = h;
        }
      }
      if (!best) return null;
      const bm = best.bm;
      const lat = Number(bm.lat);
      const lon = Number(bm.lon);
      return {
        service: "BOOKMARK",
        callSign: bm.name,
        lat,
        lon,
        bookmark: bm,
        renderTooltipHtml: () => `
          <div class="tt-header">
            <span class="tt-call" style="color:${bm.isHome ? "#fde047" : "#f59e0b"};">${bm.isHome ? "🏠" : "⭐"} ${escHtml(bm.name)}</span>
            <span class="tt-freq" style="color:#7dd3fc;">${bm.isHome ? "HOME QTH" : "BOOKMARK"}</span>
          </div>
          <div class="tt-meta">
            <div>${lat.toFixed(4)}°, ${lon.toFixed(4)}° &bull; Base: ${escHtml(String(bm.baseMapMode || "osm").toUpperCase())}</div>
            <div style="color:#a7f3d0;">Click for bookmark actions &amp; fly-to</div>
          </div>`,
        onSelect: () => openBookmarkCard(bm)
      };
    });

    const bmApi = {
      rev: "14.07",
      getBookmarks: () => bookmarksState.bookmarks,
      addCurrentLocationBookmark,
      captureCurrentCameraSnapshot,
      flyToBookmark,
      renderBookmarksList,
      rebuildBookmarks3DGeometry,
      normalizeLocationCoords,
      computeRoundTripErrorDeg
    };
    window.__BOOKMARKS_ENGINE = bmApi;
    window.__LOCATION_SAVE_DIAGNOSTICS = window.__LOCATION_SAVE_DIAGNOSTICS || { rev: "14.07", savedAtUtc: null };
    console.log(`[BOOKMARKS REV 14.07] Multi-bookmark manager + exact surface coordinates initialized (${bookmarksState.bookmarks.length} saved).`);
    return bmApi;
  }
  return null;
}
