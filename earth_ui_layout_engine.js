/**
 * @file earth_ui_layout_engine.js
 * @module EarthUiLayoutEngine
 * @description
 * Dynamic Earth UI Layout Guard & Stale Space-Card Cleaner.
 *
 * Responsibilities:
 * 1. Clears stale Solar-System `#selected-card` inspection popups when returning to Earth Map.
 * 2. Stacks bottom-right weather telemetry pills (`#ocean-currents-pill`, `#jet-stream-pill`,
 *    `#synoptic-dynamics-pill`, `#severe-tropical-pill`, `#kc2g-map-card`) cleanly without overlap,
 *    capping `#active-data-ledger` height between `#enso-status-card` and the bottom pill stack.
 * 3. Computes `window.__EARTH_TOP_BANNER_OFFSET_Y` below `#global-nav-bar` and `#ui-shell-topbar`
 *    so 2D `#am-labels-canvas` status banners (e.g. Polar Vortex top pills) never collide with chrome.
 */

const SPACE_CARD_PATTERNS = [
  /Heliocentric Origin:/i,
  /Sun Distance:/i,
  /Main-Sequence Star/i,
  /Terrestrial Planet/i,
  /Gas Giant/i,
  /Ice Giant/i,
  /Dwarf Planet/i,
  /Cassini-Imaged/i,
  /SOLAR ORBITER/i,
  /AKATSUKI/i,
  /SHUKRAYAAN/i,
  /ENVISION/i
];

const BOTTOM_RIGHT_PILL_IDS = [
  "ocean-currents-pill",
  "jet-stream-pill",
  "synoptic-dynamics-pill",
  "severe-tropical-pill",
  "kc2g-map-card"
];

const TOP_PILL_EXCLUSION_IDS = new Set([
  "global-nav-bar",
  "ui-shell-topbar",
  "ui-shell-rail",
  "ui-shell-drawer",
  "polar-vortex-hud",
  "space-nav-bar",
  "lunar-context-bar",
  "saturn-imaged-moons-bar",
  "enso-status-card",
  "active-data-ledger",
  "solar-system-panel",
  "hover-tooltip",
  "selected-card",
  "nws-alert-full-card",
  "kc2g-map-card",
  "ocean-currents-pill",
  "jet-stream-pill",
  "synoptic-dynamics-pill",
  "severe-tropical-pill",
  "osm-attribution"
]);

function isElVisible(el) {
  if (!el || !el.isConnected) return false;
  const cs = window.getComputedStyle(el);
  if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
  const r = el.getBoundingClientRect();
  return r.width > 4 && r.height > 4;
}

function clearStaleSpaceCardInEarth() {
  const card = document.getElementById("selected-card");
  if (!card || !isElVisible(card)) return false;
  const txt = card.textContent || "";
  if (SPACE_CARD_PATTERNS.some((rx) => rx.test(txt))) {
    card.style.display = "none";
    return true;
  }
  return false;
}

function getTopChromeSafeY() {
  let y = 8;
  const gnb = document.getElementById("global-nav-bar");
  if (isElVisible(gnb)) {
    y = Math.max(y, Math.ceil(gnb.getBoundingClientRect().bottom + 8));
  }
  const uisBar = document.getElementById("ui-shell-topbar");
  if (isElVisible(uisBar)) {
    const r = uisBar.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.5) {
      y = Math.max(y, Math.ceil(r.bottom + 8));
    }
  }
  return y;
}

function layoutEarthOverlays() {
  const topSafeY = getTopChromeSafeY();
  const ctx = String(document.body?.dataset?.uiContext || "").toUpperCase();
  if (ctx !== "EARTH") {
    window.__EARTH_TOP_BANNER_OFFSET_Y = Math.max(10, topSafeY);
    return;
  }

  const clearedStaleCard = clearStaleSpaceCardInEarth();

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const hud = document.querySelector(".hud-panel");
  const drawer = document.getElementById("ui-shell-drawer");
  const rail = document.getElementById("ui-shell-rail");
  let leftSafeX = 12;
  if (hud && isElVisible(hud)) leftSafeX = Math.max(leftSafeX, Math.ceil(hud.getBoundingClientRect().right + 10));
  if (drawer && isElVisible(drawer)) leftSafeX = Math.max(leftSafeX, Math.ceil(drawer.getBoundingClientRect().right + 10));
  if (rail && isElVisible(rail)) leftSafeX = Math.max(leftSafeX, Math.ceil(rail.getBoundingClientRect().right + 10));

  // 1. Stack bottom-right weather pills upward from bottom: 36px with 6px gaps
  let curBottom = 36;
  const stackedBottomIds = [];
  for (const id of BOTTOM_RIGHT_PILL_IDS) {
    const el = document.getElementById(id);
    if (!isElVisible(el)) continue;
    el.style.bottom = `${curBottom}px`;
    const h = Math.ceil(el.getBoundingClientRect().height);
    curBottom += h + 6;
    stackedBottomIds.push(id);
  }
  const bottomStackTopY = vh - curBottom;

  // 2. Position #active-data-ledger cleanly between #enso-status-card (or top chrome) and bottom pill stack
  const enso = document.getElementById("enso-status-card");
  const ledger = document.getElementById("active-data-ledger");
  const ensoBottomY = isElVisible(enso)
    ? Math.max(topSafeY, Math.ceil(enso.getBoundingClientRect().bottom + 8))
    : topSafeY;
  let ledgerMaxH = null;

  if (ledger && isElVisible(ledger)) {
    ledger.style.top = `${ensoBottomY}px`;
    if (!ledger.classList.contains("adl-collapsed")) {
      const avail = Math.max(96, bottomStackTopY - ensoBottomY - 8);
      ledgerMaxH = Math.floor(avail);
      ledger.style.maxHeight = `${ledgerMaxH}px`;
    } else {
      ledger.style.maxHeight = "30px";
    }
  }

  // Compute safe right boundary for top-center DOM pills
  let rightColLeftX = vw - 12;
  if (isElVisible(enso)) rightColLeftX = Math.min(rightColLeftX, Math.floor(enso.getBoundingClientRect().left));
  if (isElVisible(ledger)) rightColLeftX = Math.min(rightColLeftX, Math.floor(ledger.getBoundingClientRect().left));
  const maxTopPillWidth = Math.max(260, rightColLeftX - leftSafeX - 10);

  // 3. Stack top-center DOM status pills (Clouds, Polar Vortex, etc.) cleanly without overlap
  const topDomPills = [];
  for (const child of Array.from(document.body.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (child.tagName === "CANVAS" || child.tagName === "SCRIPT" || child.tagName === "STYLE") continue;
    if (child.id && TOP_PILL_EXCLUSION_IDS.has(child.id)) continue;
    if (child.classList.contains("hud-panel")) continue;
    if (!isElVisible(child)) continue;

    const cs = window.getComputedStyle(child);
    if (cs.position !== "fixed") continue;
    const r = child.getBoundingClientRect();
    // Identify top-bar status pills sitting near top of viewport between left HUD and right column
    if (r.top <= Math.max(110, topSafeY + 60) && r.height <= 64 && r.left >= 280 && r.right <= vw - 20) {
      topDomPills.push(child);
    }
  }

  // Stable deterministic order by id so pills don't jump between ticks
  topDomPills.sort((a, b) => String(a.id || "").localeCompare(String(b.id || "")));

  let curTopY = topSafeY;
  for (const pill of topDomPills) {
    pill.style.top = `${curTopY}px`;
    pill.style.left = `${leftSafeX}px`;
    pill.style.right = "auto";
    pill.style.transform = "none";
    pill.style.maxWidth = `${maxTopPillWidth}px`;
    pill.style.whiteSpace = "nowrap";
    pill.style.overflow = "hidden";
    pill.style.textOverflow = "ellipsis";
    const h = Math.ceil(pill.getBoundingClientRect().height);
    curTopY += Math.max(20, h) + 4;
  }

  window.__EARTH_TOP_BANNER_OFFSET_Y = Math.max(topSafeY, curTopY + 2);
  window.__EARTH_UI_LAYOUT_DIAG = {
    rev: "12.26",
    clearedStaleCard,
    topDomPillIds: topDomPills.map((p) => p.id || p.className || "pill"),
    topCanvasStartY: window.__EARTH_TOP_BANNER_OFFSET_Y,
    ledgerTop: ensoBottomY,
    ledgerMaxHeight: ledgerMaxH,
    stackedBottomPills: stackedBottomIds
  };
}


window.__getEarthCanvasBannerY = function getEarthCanvasBannerY(slot) {
  let y = Math.max(10, Number(window.__EARTH_TOP_BANNER_OFFSET_Y) || 10);
  const isBtnActive = (id, cls) => {
    const el = document.getElementById(id);
    return Boolean(el && (el.classList.contains(cls) || el.classList.contains("active")));
  };
  const slots = [
    { key: "powergrid", active: isBtnActive("btn-overlay-infra", "infra-active"), h: 28 },
    { key: "vortex",    active: Boolean(window.__POLAR_VORTEX_STATE?.enabled) || isBtnActive("btn-wx-vortex", "vortex-active"), h: 26 },
    { key: "telecom",   active: isBtnActive("btn-telecom-cables", "telecom-active"), h: 26 },
    { key: "conflicts", active: isBtnActive("btn-military-conflicts", "conflict-active"), h: 26 }
  ];
  for (const s of slots) {
    if (s.key === slot) return y;
    if (s.active) y += s.h;
  }
  return y;
};

export function initEarthUiLayoutEngine() {
  if (window.__EARTH_UI_LAYOUT_INIT) return;
  window.__EARTH_UI_LAYOUT_INIT = true;

  // Immediate layout + stale-card sweep on context switch (Space -> Earth)
  const bodyObs = new MutationObserver(() => {
    setTimeout(layoutEarthOverlays, 40);
  });
  bodyObs.observe(document.body, { attributes: true, attributeFilter: ["data-ui-context"] });

  window.addEventListener("resize", layoutEarthOverlays);
  document.addEventListener("click", () => setTimeout(layoutEarthOverlays, 90), true);
  setInterval(layoutEarthOverlays, 450);
  setTimeout(layoutEarthOverlays, 500);

  console.log("[EARTH UI LAYOUT REV 12.25] Dynamic Earth banner/pill stacker & stale-card guard active.");
}
