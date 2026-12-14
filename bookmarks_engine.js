/**
 * @file bookmarks_engine.js
 * @module BookmarksEngine
 * @description
 * Multi-bookmark manager replacing single Home QTH button.
 * Persists named locations (`{ id, name, lat, lon, altUnits, zoom, baseMapMode, activeLayers, isHome }`)
 * across `localStorage` and Electron `userData`/cache JSON via IPC.
 * Uses inline DOM input fields (no `window.prompt()` / `window.confirm()`).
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
  "btn-wx-flooding", "btn-wx-auroras", "btn-wx-goes-east", "btn-wx-goes-west",
  "btn-hf-sites", "btn-ubersdr", "btn-lw-towers", "btn-am-towers", "btn-tis-am",
  "btn-fm-towers", "btn-tv-towers", "btn-swpc-muf", "btn-nwr", "btn-ham",
  "btn-uls-pw", "btn-uls-ig", "btn-retail", "btn-airband", "btn-adsb", "btn-uls-mw",
  "btn-iss-track", "btn-tiangong-telemetry-toggle", "btn-shipping-ais", "btn-cyber-attacks",
  "btn-track-starlink", "btn-track-csshq", "btn-track-noaa-wx",
  "btn-telecom-cables", "btn-overlay-infra", "btn-military-conflicts",
  "btn-traffic-master", "btn-traffic-flow", "btn-traffic-ohgo-incidents", "btn-traffic-ohgo-cameras",
  "btn-cen-places", "btn-cen-twp", "btn-cen-cnty", "btn-cen-states", "btn-cen-tracts"
];

function isBtnOn(el) {
  if (!el) return false;
  for (const cls of el.classList) {
    if (cls === "active" || cls.endsWith("-active")) return true;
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
  const { THREE, globeGroup, R_BASE_GLOBE, latLonToVector3 } = bookmarksState.deps || {};
  if (!THREE || !globeGroup || !latLonToVector3) return;
  if (!bookmarksState.group) {
    bookmarksState.group = new THREE.Group();
    bookmarksState.group.name = "user_bookmarks_3d_group";
    globeGroup.add(bookmarksState.group);
  }
  clearGroup(bookmarksState.group);
  if (!bookmarksState.bookmarks.length) return;

  const verts = [];
  const colors = [];
  const cTmp = new THREE.Color();

  for (const bm of bookmarksState.bookmarks) {
    const lat = Number(bm?.lat);
    const lon = Number(bm?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const v = latLonToVector3(lat, lon, R_BASE_GLOBE);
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

function renderBookmarks2DOverlay({ labelsCtx, globeGroup, camera, R_BASE_GLOBE, latLonToVector3, THREE, currentAlt, showLabels }) {
  bookmarksState.hitTargets.length = 0;
  if (!labelsCtx || !globeGroup || !camera || !latLonToVector3 || !THREE) return;
  if (document.body?.dataset?.uiContext !== "EARTH") return;
  if (!bookmarksState.bookmarks.length) return;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const camNorm = camera.position.clone().normalize();
  const altUnits = Number.isFinite(currentAlt) ? currentAlt : Math.max(0.001, camera.position.length() - R_BASE_GLOBE);
  const horizonDotMin = R_BASE_GLOBE / (R_BASE_GLOBE + altUnits);
  const worldPos = new THREE.Vector3();
  const placedBoxes = [];

  for (const bm of bookmarksState.bookmarks) {
    const lat = Number(bm?.lat);
    const lon = Number(bm?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    latLonToVector3(lat, lon, R_BASE_GLOBE, worldPos);
    globeGroup.localToWorld(worldPos);
    if (worldPos.clone().normalize().dot(camNorm) < horizonDotMin) continue;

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
  const createdStr = bm.createdAtUtc ? String(bm.createdAtUtc).replace("T", " ").slice(0, 16) + " UTC" : "--";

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
    persistBookmarks();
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
    persistBookmarks();
  });
}

function captureCurrentCameraSnapshot() {
  const { getCameraState, getBaseMapMode, getUserQthState } = bookmarksState.deps;
  const cam = typeof getCameraState === "function" ? getCameraState() : null;
  const baseMapMode = typeof getBaseMapMode === "function" ? getBaseMapMode() : "osm";
  const qth = typeof getUserQthState === "function" ? getUserQthState() : null;
  const activeLayers = [];
  for (const id of TRACKED_LAYER_BUTTON_IDS) {
    const el = document.getElementById(id);
    if (isBtnOn(el)) activeLayers.push(id);
  }
  const lat = cam && Number.isFinite(cam.lat) ? cam.lat : (qth?.lat || 41.2842);
  const lon = cam && Number.isFinite(cam.lon) ? cam.lon : (qth?.lon || -81.2241);
  const altUnits = cam && Number.isFinite(cam.altUnits) ? cam.altUnits : 0.04;
  return { lat, lon, altUnits, zoom: altUnits, baseMapMode, activeLayers };
}

function syncHomeQthStateFromBookmarks() {
  const { setUserQthState } = bookmarksState.deps;
  const home = bookmarksState.bookmarks.find((b) => b.isHome) || bookmarksState.bookmarks[0];
  if (home && typeof setUserQthState === "function") {
    setUserQthState(home);
  }
}

async function persistBookmarks() {
  try {
    localStorage.setItem(LS_BOOKMARKS_KEY, JSON.stringify(bookmarksState.bookmarks));
  } catch (_e) {}
  syncHomeQthStateFromBookmarks();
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

function flyToBookmark(bm, applyLayers = false) {
  if (!bm) return;
  const { startCameraSlerpTo, switchBaseMapStyle, setFocusToEarth } = bookmarksState.deps;
  if (typeof setFocusToEarth === "function" && document.body?.dataset?.uiContext !== "EARTH") {
    setFocusToEarth();
  }
  if (bm.baseMapMode && typeof switchBaseMapStyle === "function") {
    switchBaseMapStyle(bm.baseMapMode);
  }
  if (typeof startCameraSlerpTo === "function") {
    startCameraSlerpTo(bm.lat, bm.lon, Number(bm.altUnits) || 0.04);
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
    sub.textContent = `⭐ Bookmark "${bm.name}" (${bm.lat.toFixed(4)}°, ${bm.lon.toFixed(4)}°)`;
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
      persistBookmarks();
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
      persistBookmarks();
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
        persistBookmarks();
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
  const addrVal = document.getElementById("input-us-address")?.value?.trim() || "";
  const rawName = String(customName || "").trim() ||
    addrVal ||
    `Loc ${snap.lat.toFixed(2)}°, ${snap.lon.toFixed(2)}°`;
  const isFirst = bookmarksState.bookmarks.length === 0;
  const nowIso = new Date().toISOString();
  const entry = {
    id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: rawName.slice(0, 80),
    lat: Number(snap.lat.toFixed(5)),
    lon: Number(snap.lon.toFixed(5)),
    altUnits: Number(snap.altUnits.toFixed(4)),
    zoom: Number(snap.zoom.toFixed(4)),
    baseMapMode: snap.baseMapMode,
    activeLayers: snap.activeLayers,
    isHome: isFirst,
    createdAtUtc: nowIso,
    updatedAtUtc: nowIso
  };
  bookmarksState.bookmarks.unshift(entry);
  const nameInp = document.getElementById("bm-new-name-input");
  if (nameInp) nameInp.value = "";
  persistBookmarks();
  return entry;
}

export async function initBookmarksEngine(deps = {}) {
  bookmarksState.deps = deps;
  if (window.__BOOKMARKS_ENGINE_INIT) return;
  window.__BOOKMARKS_ENGINE_INIT = true;

  // Load initial bookmarks from localStorage & IPC
  let loaded = [];
  try {
    const raw = localStorage.getItem(LS_BOOKMARKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) loaded = parsed;
    }
  } catch (_e) {}

  if (window.globeDesktopAPI?.loadBookmarks) {
    try {
      const res = await window.globeDesktopAPI.loadBookmarks();
      if (res?.ok && Array.isArray(res.bookmarks) && res.bookmarks.length) {
        loaded = res.bookmarks;
      }
    } catch (_e) {}
  }

  if (!loaded.length && typeof deps.getUserQthState === "function") {
    const q = deps.getUserQthState();
    if (q && Number.isFinite(q.lat) && Number.isFinite(q.lon)) {
      loaded = [{
        id: "bm_home_qth",
        name: q.label || "Home QTH",
        lat: q.lat,
        lon: q.lon,
        altUnits: q.altUnits || 0.025,
        zoom: q.altUnits || 0.025,
        baseMapMode: "osm",
        activeLayers: [],
        isHome: true,
        createdAtUtc: new Date().toISOString(),
        updatedAtUtc: new Date().toISOString()
      }];
    }
  }

  bookmarksState.bookmarks = loaded;
  renderBookmarksList();
  syncHomeQthStateFromBookmarks();
  rebuildBookmarks3DGeometry();

  const btnSaveHome = document.getElementById("btn-save-home");
  const btnAdd = document.getElementById("btn-bm-add-current");
  const nameInp = document.getElementById("bm-new-name-input");

  if (btnSaveHome) {
    btnSaveHome.addEventListener("click", (ev) => {
      if (ev.shiftKey) {
        addCurrentLocationBookmark(nameInp?.value || "");
        return;
      }
      // Ensure Map section is open & visible, and focus the bookmark input
      const panel = document.getElementById("bookmarks-manager-panel");
      const sec = panel?.closest(".hud-section");
      if (sec) {
        sec.classList.remove("hidden-by-tab", "collapsed");
      }
      if (nameInp) {
        nameInp.focus();
        nameInp.scrollIntoView({ behavior: "smooth", block: "nearest" });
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

  window.__BOOKMARKS_ENGINE = {
    getBookmarks: () => bookmarksState.bookmarks,
    addCurrentLocationBookmark,
    flyToBookmark,
    renderBookmarksList,
    rebuildBookmarks3DGeometry
  };
  console.log(`[BOOKMARKS REV 14.01] Multi-bookmark manager + 3D/2D map pins initialized (${bookmarksState.bookmarks.length} saved).`);
}
