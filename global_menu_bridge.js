/* global_menu_bridge.js — Bridges global_menu.js to Globes' solar/space navigator */
(function (win) {
  "use strict";

  const ID_MAP = {
    "250au": "250au",
    "sun": "sun",
    "mercury": "mercury",
    "venus": "venus",
    "earth": "earth",
    "mars": "mars",
    "jupiter": "jupiter",
    "saturn": "saturn",
    "uranus": "uranus",
    "neptune": "neptune",
    "pluto": "pluto",
    "ceres": "ceres",
    "halley": "halley",
    "moon": "moon",
    "iss": "iss",
    "tiangong": "tiangong",
    "phobos": "phobos",
    "deimos": "deimos",
    "io": "io",
    "europa": "europa",
    "ganymede": "ganymede",
    "callisto": "callisto",
    "titan": "titan",
    "enceladus": "enceladus",
    "voyager1": "voyager1",
    "voyager2": "voyager2",
    "pioneer10": "pioneer10",
    "pioneer11": "pioneer11",
    "newhorizons": "newhorizons",
  };

  function findNavigator() {
    // Check common global names first
    const direct = [
      win.solarSpaceNav,
      win.spaceNavigator,
      win.solarNavigator,
      win.globesNav,
      win.__globesNav,
      win.nav,
    ];
    for (const candidate of direct) {
      if (candidate && typeof candidate.focusBody === "function") return candidate;
    }

    // Fallback: scan window properties for any object exposing focusBody()
    const skip = new Set(["window", "self", "top", "parent", "frames", "globalThis", "document", "location"]);
    for (const key of Object.keys(win)) {
      if (skip.has(key)) continue;
      try {
        const val = win[key];
        if (val && typeof val === "object" && typeof val.focusBody === "function") {
          return val;
        }
      } catch (_) {}
    }
    return null;
  }

  function switchTo250AU(nav) {
    if (nav && typeof nav.focusSolarOverview250Au === "function") {
      nav.focusSolarOverview250Au();
      return true;
    }
    const btn =
      document.getElementById("btn-hud-return-250au") ||
      document.getElementById("btn-clean-zoom-250au") ||
      document.getElementById("ss-btn-250au");
    if (btn) {
      btn.click();
      return true;
    }
    return false;
  }

  win.addEventListener("globes:select-object", (evt) => {
    const detail = (evt && evt.detail) || {};
    const normId = detail.normalizedId || String(detail.id || "").toLowerCase();
    const targetId = ID_MAP[normId] || normId;

    if (typeof win.GLOBES_SWITCH_VIEW === "function") {
      win.GLOBES_SWITCH_VIEW(targetId, detail.node, detail.path);
      return;
    }

    const nav = findNavigator();

    if (targetId === "250au") {
      if (switchTo250AU(nav)) {
        console.info("[GlobesMenuBridge] Switched to 250 AU Overview");
        return;
      }
    } else if (nav && typeof nav.focusBody === "function") {
      console.info(`[GlobesMenuBridge] Calling nav.focusBody("${targetId}")`);
      nav.focusBody(targetId);
      return;
    }

    console.warn(
      "[GlobesMenuBridge] Navigator with focusBody() not found on window for:",
      targetId
    );
  });

  console.info("[GlobesMenuBridge] Ready (navigator bridge active)");
})(window);
