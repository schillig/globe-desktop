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
  "radar-capture-pill",
  "flooding-status-pill",
  "aurora-status-pill",
  "traffic-status-pill",
  "cyber-attacks-pill",
  "shipping-status-pill",
  "sat-tracking-status-pill",
  "goes-east-pill",
  "goes-west-pill",
  "kc2g-map-card"
];

const TOP_PILL_EXCLUSION_IDS = new Set([
  "global-nav-bar",
  "ui-shell-topbar",
  "ui-shell-rail",
  "ui-shell-drawer",
  "bottom-right-hud-stack",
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
  "radar-capture-pill",
  "flooding-status-pill",
  "aurora-status-pill",
  "cyber-attacks-pill",
  "shipping-status-pill",
  "sat-tracking-status-pill",
  "goes-east-pill",
  "goes-west-pill",
  "bepi-view-card",
  "clean-space-pill",
  "am-radio-dial-bar",
  "fm-radio-dial-bar",
  "tv-radio-dial-bar",
  "hf-radio-dial-bar",
  "spacecraft-telemetry-dock",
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

let __isApplyingLayout = false;

function setStyleIfChanged(el, prop, val) {
  if (!el) return;
  if (el.style[prop] !== val) el.style[prop] = val;
}

function rectsOverlapX(leftA, rightA, leftB, rightB) {
  return leftA < rightB && rightA > leftB;
}

function layoutBottomLeftOverlays(topSafeY, ctx) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const card = document.getElementById("selected-card");
  if (!card || !isElVisible(card)) return;

  const isEarth = ctx === "EARTH";
  const isNarrow = vw < 960;

  let leftX = 14;
  const rail = document.getElementById("ui-shell-rail");
  if (isElVisible(rail)) {
    const r = rail.getBoundingClientRect();
    if (r.left < vw * 0.35) leftX = Math.max(leftX, Math.ceil(r.right + 10));
  }
  const drawer = document.getElementById("ui-shell-drawer");
  if (isElVisible(drawer)) {
    const r = drawer.getBoundingClientRect();
    if (r.left < vw * 0.55 && r.height > 120) {
      if (vw - r.right - 14 >= 280) leftX = Math.max(leftX, Math.ceil(r.right + 10));
    }
  }
  if (isEarth) {
    const hud = document.querySelector(".hud-panel");
    if (hud && isElVisible(hud) && !hud.classList.contains("minimized")) {
      const hr = hud.getBoundingClientRect();
      if (hr.bottom > vh * 0.45 && (vw - hr.right - 14 >= 280)) {
        leftX = Math.max(leftX, Math.ceil(hr.right + 10));
      }
    }
  } else {
    const ssPanel = document.getElementById("solar-system-panel");
    if (ssPanel && isElVisible(ssPanel)) {
      const sr = ssPanel.getBoundingClientRect();
      if (sr.left < vw * 0.4 && (vw - sr.right - 14 >= 280)) {
        leftX = Math.max(leftX, Math.ceil(sr.right + 10));
      }
    }
  }

  let baseMaxW = isEarth ? 440 : 500;
  let cardW = Math.min(baseMaxW, Math.max(260, vw - leftX - 14));

  // Avoid encroaching on right-hand cards/docks when viewport allows
  const rightObstacleIds = ["active-data-ledger", "kc2g-map-card", "nws-alert-full-card", "spacecraft-telemetry-dock"];
  for (const rid of rightObstacleIds) {
    const rel = document.getElementById(rid);
    if (!isElVisible(rel)) continue;
    const rr = rel.getBoundingClientRect();
    if (rr.left > leftX + 240 && rr.bottom > vh * 0.45) {
      const maxNoOverlap = Math.floor(rr.left - leftX - 10);
      if (maxNoOverlap >= 260) cardW = Math.min(cardW, maxNoOverlap);
    }
  }

  let bottomPx = 14;
  const bottomObstacleIds = [
    "ui-shell-topbar",
    "clean-space-pill",
    "bepi-view-card",
    "am-radio-dial-bar",
    "fm-radio-dial-bar",
    "tv-radio-dial-bar",
    "hf-radio-dial-bar"
  ];
  for (const bid of bottomObstacleIds) {
    const bel = document.getElementById(bid);
    if (!isElVisible(bel)) continue;
    const br = bel.getBoundingClientRect();
    // Only clear elements that sit in the bottom half and horizontally intersect #selected-card
    if (br.top > vh * 0.45 && rectsOverlapX(leftX, leftX + cardW, br.left, br.right)) {
      bottomPx = Math.max(bottomPx, Math.ceil(vh - br.top + 8));
    }
  }

  // Also avoid overlapping minimized .hud-panel if narrow and tall
  if (isEarth && isNarrow) {
    const hud = document.querySelector(".hud-panel");
    if (hud && isElVisible(hud) && hud.classList.contains("minimized")) {
      const hr = hud.getBoundingClientRect();
      if (hr.bottom > topSafeY) topSafeY = Math.max(topSafeY, Math.ceil(hr.bottom + 8));
    }
  }

  // Clamp top clearance against lunar/space nav bars
  let effectiveTopSafeY = topSafeY;
  for (const topId of ["lunar-context-bar", "space-nav-bar", "saturn-imaged-moons-bar"]) {
    const tel = document.getElementById(topId);
    if (isElVisible(tel)) {
      const tr = tel.getBoundingClientRect();
      if (tr.top < vh * 0.45) effectiveTopSafeY = Math.max(effectiveTopSafeY, Math.ceil(tr.bottom + 8));
    }
  }

  const maxH = Math.max(120, Math.min(Math.floor(vh * 0.56), vh - bottomPx - effectiveTopSafeY - 8));

  __isApplyingLayout = true;
  try {
    setStyleIfChanged(card, "left", `${leftX}px`);
    setStyleIfChanged(card, "right", "auto");
    setStyleIfChanged(card, "top", "auto");
    setStyleIfChanged(card, "bottom", `${bottomPx}px`);
    setStyleIfChanged(card, "width", `${cardW}px`);
    setStyleIfChanged(card, "maxHeight", `${maxH}px`);
  } finally {
    __isApplyingLayout = false;
  }
}

function layoutEarthOverlays() {
  if (__isApplyingLayout) return;
  const topSafeY = getTopChromeSafeY();
  const ctx = String(document.body?.dataset?.uiContext || "").toUpperCase();
  layoutBottomLeftOverlays(topSafeY, ctx);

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

  // 1. Unified bottom-right flex stack (#bottom-right-hud-stack) + #kc2g-map-card directly above
  let curBottom = 36;
  const uisBar = document.getElementById("ui-shell-topbar");
  if (isElVisible(uisBar)) {
    const r = uisBar.getBoundingClientRect();
    if (r.top > vh * 0.5) {
      curBottom = Math.max(curBottom, Math.ceil(vh - r.top + 8));
    }
  }
  let hudStack = document.getElementById("bottom-right-hud-stack");
  if (!hudStack) {
    hudStack = document.createElement("div");
    hudStack.id = "bottom-right-hud-stack";
    document.body.appendChild(hudStack);
  }
  setStyleIfChanged(hudStack, "bottom", `${curBottom}px`);

  const stackedBottomIds = [];
  for (const id of BOTTOM_RIGHT_PILL_IDS) {
    if (id === "kc2g-map-card") continue;
    const el = document.getElementById(id);
    if (!el) continue;
    if (id === "jet-stream-pill" && el.classList.contains("jet-floating-drag")) {
      continue;
    }
    if (el.parentElement !== hudStack) {
      hudStack.appendChild(el);
    }
    setStyleIfChanged(el, "bottom", "");
    setStyleIfChanged(el, "right", "");
    setStyleIfChanged(el, "top", "");
    setStyleIfChanged(el, "left", "");
    if (isElVisible(el)) stackedBottomIds.push(id);
  }

  let stackTopEdge = vh - curBottom;
  if (stackedBottomIds.length > 0 && isElVisible(hudStack)) {
    const sr = hudStack.getBoundingClientRect();
    if (sr.top > 0) stackTopEdge = Math.min(stackTopEdge, Math.floor(sr.top - 6));
  }

  const kc2gCard = document.getElementById("kc2g-map-card");
  if (kc2gCard && isElVisible(kc2gCard) && !kc2gCard.classList.contains("expanded")) {
    const kcBottom = Math.max(curBottom, Math.ceil(vh - stackTopEdge + 2));
    setStyleIfChanged(kc2gCard, "bottom", `${kcBottom}px`);
    const kr = kc2gCard.getBoundingClientRect();
    if (kr.top > 0) stackTopEdge = Math.min(stackTopEdge, Math.floor(kr.top - 6));
    stackedBottomIds.push("kc2g-map-card");
  }
  const bottomStackTopY = stackTopEdge;

  // 2. Position #active-data-ledger cleanly between #enso-status-card (or top chrome) and bottom pill stack
  const enso = document.getElementById("enso-status-card");
  const ledger = document.getElementById("active-data-ledger");
  const ensoBottomY = isElVisible(enso)
    ? Math.max(topSafeY, Math.ceil(enso.getBoundingClientRect().bottom + 8))
    : topSafeY;
  let ledgerMaxH = null;

  if (ledger && isElVisible(ledger)) {
    setStyleIfChanged(ledger, "top", `${ensoBottomY}px`);
    if (!ledger.classList.contains("adl-collapsed")) {
      const avail = Math.max(96, bottomStackTopY - ensoBottomY - 8);
      ledgerMaxH = Math.floor(avail);
      setStyleIfChanged(ledger, "maxHeight", `${ledgerMaxH}px`);
    } else {
      setStyleIfChanged(ledger, "maxHeight", "30px");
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
    if (r.top <= Math.max(110, topSafeY + 60) && r.height <= 64 && r.left >= 280 && r.right <= vw - 20) {
      topDomPills.push(child);
    }
  }

  topDomPills.sort((a, b) => String(a.id || "").localeCompare(String(b.id || "")));

  let curTopY = topSafeY;
  for (const pill of topDomPills) {
    setStyleIfChanged(pill, "top", `${curTopY}px`);
    setStyleIfChanged(pill, "left", `${leftSafeX}px`);
    setStyleIfChanged(pill, "right", "auto");
    setStyleIfChanged(pill, "transform", "none");
    setStyleIfChanged(pill, "maxWidth", `${maxTopPillWidth}px`);
    setStyleIfChanged(pill, "whiteSpace", "nowrap");
    setStyleIfChanged(pill, "overflow", "hidden");
    setStyleIfChanged(pill, "textOverflow", "ellipsis");
    const h = Math.ceil(pill.getBoundingClientRect().height);
    curTopY += Math.max(20, h) + 4;
  }

  window.__EARTH_TOP_BANNER_OFFSET_Y = Math.max(topSafeY, curTopY + 2);
  window.__EARTH_UI_LAYOUT_DIAG = {
    rev: "14.06",
    clearedStaleCard,
    topDomPillIds: topDomPills.map((p) => p.id || p.className || "pill"),
    topCanvasStartY: window.__EARTH_TOP_BANNER_OFFSET_Y,
    ledgerTop: ensoBottomY,
    ledgerMaxHeight: ledgerMaxH,
    stackedBottomPills: stackedBottomIds
  };
}

window.__layoutGlobesOverlays = layoutEarthOverlays;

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

  const scheduleLayout = () => {
    if (!__isApplyingLayout) requestAnimationFrame(layoutEarthOverlays);
  };

  const bodyObs = new MutationObserver(() => setTimeout(scheduleLayout, 35));
  bodyObs.observe(document.body, { attributes: true, attributeFilter: ["data-ui-context", "class"] });

  for (const id of ["selected-card", "ui-shell-drawer", "ui-shell-topbar", "bepi-view-card", "solar-system-panel"]) {
    const el = document.getElementById(id);
    if (el) {
      const obs = new MutationObserver(scheduleLayout);
      obs.observe(el, { attributes: true, attributeFilter: ["style", "class"] });
    }
  }
  const hud = document.querySelector(".hud-panel");
  if (hud) {
    const hudObs = new MutationObserver(scheduleLayout);
    hudObs.observe(hud, { attributes: true, attributeFilter: ["style", "class"] });
  }

  window.addEventListener("resize", layoutEarthOverlays);
  document.addEventListener("click", () => setTimeout(layoutEarthOverlays, 80), true);
  setInterval(layoutEarthOverlays, 450);
  setTimeout(layoutEarthOverlays, 300);

  console.log("[EARTH UI LAYOUT REV 14.06] Universal multi-context overlay layout & collision guard active.");
}

