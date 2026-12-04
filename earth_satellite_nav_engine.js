/**
 * @file earth_satellite_nav_engine.js
 * @module EarthSatelliteNavEngine
 * @description
 * Orbital Full-Disc Satellite Framing Transition Engine for Earth Entry.
 *
 * Responsibilities:
 * 1. Prewarms global satellite textures and intercepts transitions into `EARTH` from Space
 *    Navigator / Global Nav so Earth opens in a clean full-disc orbital satellite framing
 *    (`altUnits = 360.0` / ~22,935 km) matching all other planetary globe entrances.
 */

export function initEarthSatelliteNavEngine(api) {
  const {
    enterEarthSatelliteOverview,
    setEarthSatelliteStyle,
    prewarmSatelliteGlobalTexture
  } = api;

  const st = {
    rev: "11.6",
    lastUiContext: document.body?.dataset?.uiContext || "OVERVIEW_250AU",
    lastBreadcrumb: "",
    transitionTimer: null,
    prewarmed: false
  };
  window.__EARTH_SAT_NAV_STATE = st;

  function triggerEarthSatelliteOverview(reason, forceZoomOut = true) {
    if (typeof enterEarthSatelliteOverview !== "function") return;
    enterEarthSatelliteOverview({
      reason,
      forceZoomOut,
      altUnits: 360.0,      // ~22,935 km full-disc orbital view (~61% viewport height)
      startAltUnits: 640.0  // Smooth glide-in from orbital approach
    });

    // Follow-up frame guard in case a delayed return-to-Earth handler restores savedEarthLogAlt
    if (forceZoomOut) {
      if (st.transitionTimer) clearTimeout(st.transitionTimer);
      st.transitionTimer = setTimeout(() => {
        if (document.body?.dataset?.uiContext === "EARTH") {
          enterEarthSatelliteOverview({
            reason: `${reason}:confirm`,
            forceZoomOut: true,
            keepCurrentStartAlt: true,
            altUnits: 360.0
          });
        }
      }, 90);
    }
  }

  // 1. Pre-warm Z:2/Z:3 Satellite global sphere texture quietly in background after startup
  setTimeout(() => {
    if (!st.prewarmed && typeof prewarmSatelliteGlobalTexture === "function") {
      st.prewarmed = true;
      prewarmSatelliteGlobalTexture();
      console.log("[EARTH NAV REV 11.6] Background pre-warm queued for Esri Satellite global sphere.");
    }
  }, 2400);

  // 2. Watch body[data-ui-context] transitions: any non-EARTH -> EARTH triggers zoomed-out Satellite overview
  if (document.body) {
    const bodyObs = new MutationObserver(() => {
      const nextCtx = document.body.dataset.uiContext || "";
      if (nextCtx === st.lastUiContext) return;
      const prevCtx = st.lastUiContext;
      st.lastUiContext = nextCtx;
      if (nextCtx === "EARTH" && prevCtx && prevCtx !== "EARTH") {
        triggerEarthSatelliteOverview(`context:${prevCtx}->EARTH`, true);
      }
    });
    bodyObs.observe(document.body, { attributes: true, attributeFilter: ["data-ui-context"] });
  }

  // 3. Watch #space-breadcrumbs: if Earth is focused inside Space Navigator, switch live Earth texture to Satellite immediately
  const bcEl = document.getElementById("space-breadcrumbs");
  if (bcEl) {
    const checkBreadcrumbs = () => {
      const txt = (bcEl.textContent || "").trim();
      if (txt === st.lastBreadcrumb) return;
      st.lastBreadcrumb = txt;
      const parts = txt.split(/[›>/]/).map((s) => s.trim()).filter(Boolean);
      const leaf = (parts[parts.length - 1] || "").toLowerCase();
      if (/\bearth\b/.test(leaf) && !/\bmoon\b/.test(leaf)) {
        if (typeof setEarthSatelliteStyle === "function") {
          setEarthSatelliteStyle("space-breadcrumb-earth");
        }
      }
    };
    new MutationObserver(checkBreadcrumbs).observe(bcEl, { childList: true, subtree: true, characterData: true });
  }

  // 4. Capture clicks on Earth navigation triggers (Return-to-Earth button, HUD Earth button from space, or Earth row in Explorer)
  window.addEventListener("click", (ev) => {
    const target = ev.target;
    if (!target || typeof target.closest !== "function") return;

    // A. "#btn-space-return-earth" in #space-nav-bar
    if (target.closest("#btn-space-return-earth")) {
      setTimeout(() => triggerEarthSatelliteOverview("btn-space-return-earth", true), 0);
      return;
    }

    // B. "#btn-focus-earth" when transitioning from Moon/Sun/Space view
    if (target.closest("#btn-focus-earth") && document.body?.dataset?.uiContext !== "EARTH") {
      setTimeout(() => triggerEarthSatelliteOverview("btn-focus-earth", true), 0);
      return;
    }

    // C. Earth row inside Solar System Explorer (#solar-system-panel)
    const ssRow = target.closest("#solar-system-panel .ss-row");
    if (ssRow) {
      const nameEl = ssRow.querySelector(".ss-name");
      const labelTxt = (nameEl ? nameEl.textContent : ssRow.textContent || "").trim().toLowerCase();
      if (/^earth\b|\bearth\s*\(/.test(labelTxt) && !/\bmoon\b/.test(labelTxt)) {
        if (typeof setEarthSatelliteStyle === "function") {
          setEarthSatelliteStyle("explorer-earth-row");
        }
        setTimeout(() => {
          if (document.body?.dataset?.uiContext === "EARTH") {
            triggerEarthSatelliteOverview("explorer-earth-row", true);
          }
        }, 60);
      }
    }
  }, true);

  console.log("[EARTH NAV REV 11.6] Earth zoomed-out Satellite transition engine initialized.");
}
