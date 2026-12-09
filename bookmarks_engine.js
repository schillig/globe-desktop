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
  "btn-wx-flooding", "btn-wx-auroras",
  "btn-hf-sites", "btn-ubersdr", "btn-lw-towers", "btn-am-towers", "btn-tis-am",
  "btn-fm-towers", "btn-tv-towers", "btn-swpc-muf", "btn-nwr", "btn-ham",
  "btn-uls-pw", "btn-uls-ig", "btn-retail", "btn-airband", "btn-adsb", "btn-uls-mw",
  "btn-iss-track", "btn-tiangong-telemetry-toggle", "btn-shipping-ais",
  "btn-telecom-cables", "btn-overlay-infra", "btn-military-conflicts",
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
  deps: {}
};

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

  window.__BOOKMARKS_ENGINE = {
    getBookmarks: () => bookmarksState.bookmarks,
    addCurrentLocationBookmark,
    flyToBookmark,
    renderBookmarksList
  };
  console.log(`[BOOKMARKS REV 14.00] Multi-bookmark manager initialized (${bookmarksState.bookmarks.length} saved).`);
}
