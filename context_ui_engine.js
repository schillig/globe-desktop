/**
 * @file context_ui_engine.js
 * @module ContextUiEngine
 * @description
 * Context-Aware UI State Synchronizer (`document.body.dataset.uiContext`).
 *
 * Responsibilities:
 * 1. Boots the application cleanly into the `OVERVIEW_250AU` 1:1 Solar System view without
 *    flashing Earth menus (`startup-boot-lock` guard).
 * 2. Observes `#space-nav-bar` (`#space-breadcrumbs` + planet map buttons) and `lunarCameraState`
 *    to keep `document.body.dataset.uiContext` (`OVERVIEW_250AU`, `SUN`, `MERCURY`, `VENUS`,
 *    `EARTH`, `MOON`, `MARS`, `CERES`, `JUPITER`, `SATURN`, `URANUS`, `NEPTUNE`, `SPACE_BODY`)
 *    authoritatively synchronized for `global_nav_menu_engine.js`, `ui_shell_engine.js`, and
 *    `view_state_manager_engine.js`.
 * 3. Provides fallback 3D screen-space picking for clicking planets, dwarf planets, moons,
 *    and Voyagers directly in the viewport, plus `Escape` shortcut to return to `250 AU`.
 */

export function initContextAwareUI(api) {
  const { THREE, scene, camera, renderer, lunarCameraState } = api;

  const uiState = {
    context: "OVERVIEW_250AU",
    label: "Solar System (250 AU)",
    manualMenuOpen: false,
    explorerOpen: false,
    startupComplete: false,
    startupGuardUntil: performance.now() + 2600,
    lastSwitchMs: 0,
    pointerDownX: 0,
    pointerDownY: 0,
    pointerDownOnCanvas: false
  };
  window.__CONTEXT_UI_STATE = uiState;

  const body = document.body;

  // Backing Lunar Parameter Bar (mirrored by Modular UI Shell & ViewStateManager in MOON context)
  let lunarBar = document.getElementById("lunar-context-bar");
  if (!lunarBar) {
    lunarBar = document.createElement("div");
    lunarBar.id = "lunar-context-bar";
    lunarBar.innerHTML =
      `<span style="color:#fef08a; font-weight:800;">🌕 MOON</span>` +
      `<span id="lunar-ctx-phase" style="color:#fde68a;">--</span>` +
      `<span id="lunar-ctx-dist" style="color:#7dd3fc;">--</span>` +
      `<button id="btn-lunar-ctx-orbits" class="btn-toggle am-active" title="Toggle Lunar & Orbiter Path Rings">Orbit Lines</button>` +
      `<button id="btn-lunar-ctx-earth" class="btn-toggle" style="border-color:#38bdf8; color:#bae6fd;" title="Switch to Earth Geospatial Globe">🌍 Earth</button>` +
      `<button id="btn-lunar-ctx-250" class="btn-toggle" style="border-color:#4ade80; color:#bbf7d0;" title="Return to 250 AU Clean Overview (Esc)">🔭 250 AU</button>`;
    document.body.appendChild(lunarBar);
  }

  function setContext(nextCtx, nextLabel = "") {
    const prev = uiState.context;
    uiState.context = nextCtx;
    if (nextLabel) uiState.label = nextLabel;
    body.dataset.uiContext = nextCtx;

    if (nextCtx !== "OVERVIEW_250AU") {
      uiState.manualMenuOpen = false;
      body.classList.remove("ui-manual-menu");
    }

    if (uiState.explorerOpen && nextCtx !== prev) {
      uiState.explorerOpen = false;
      body.classList.remove("ui-explorer-open");
      const ssPanel = document.getElementById("solar-system-panel");
      if (ssPanel) ssPanel.style.display = "none";
      document.getElementById("btn-solar-system")?.classList.remove("solar-sys-active");
    }

    if (prev !== nextCtx) {
      uiState.lastSwitchMs = performance.now();
      console.info(`[CONTEXT UI] Transition ${prev} -> ${nextCtx} (${uiState.label})`);
    }
  }

  function enterOverview250(fromUser = true) {
    if (fromUser) uiState.startupGuardUntil = performance.now() + 600;
    uiState.manualMenuOpen = false;
    uiState.explorerOpen = false;
    body.classList.remove("ui-manual-menu", "ui-explorer-open");

    if (window.__BEPICOLOMBO_VIEW_ACTIVE && typeof window.__exitBepiColomboView === "function") {
      window.__exitBepiColomboView();
    }
    window.__BEPICOLOMBO_VIEW_ACTIVE = false;

    const ssPanel = document.getElementById("solar-system-panel");
    if (ssPanel) ssPanel.style.display = "none";
    const selCard = document.getElementById("selected-card");
    if (selCard) selCard.style.display = "none";

    window.__SUN_LOCK_ACTIVE = false;
    window.__OVERVIEW_250AU_ACTIVE = true;
    if (lunarCameraState) lunarCameraState.focusMode = 'EARTH';
    const btn250 = document.getElementById("btn-space-overview-250");
    if (btn250) btn250.click();

    setContext("OVERVIEW_250AU", "Solar System (250 AU)");
  }
  window.__enterCleanOverview250 = enterOverview250;

  function classifyLeafName(rawLeaf) {
    const t = String(rawLeaf || "").toLowerCase().trim();
    if (!t) return null;
    if (t.includes("250 au") || t.includes("overview") || t.includes("heliosphere") || t === "solar system") {
      return { ctx: "OVERVIEW_250AU", label: "Solar System (250 AU)" };
    }
    if (/\bsun\b|sol\b/.test(t) && !t.includes("system")) return { ctx: "SUN", label: "Sun (Live SDO)" };
    if (/\bmercury\b/.test(t)) return { ctx: "MERCURY", label: "Mercury" };
    if (/\bvenus\b/.test(t)) return { ctx: "VENUS", label: "Venus" };
    if (/\bmars\b|\bphobos\b|\bdeimos\b/.test(t)) return { ctx: "MARS", label: "Mars" };
    if (/\bceres\b/.test(t)) return { ctx: "CERES", label: "1 Ceres" };
    if (/\bjupiter\b|\bio\b|\beuropa\b|\bganymede\b|\bcallisto\b/.test(t)) return { ctx: "JUPITER", label: "Jupiter" };
    if (/\bsaturn\b|\btitan\b|\benceladus\b|\bmimas\b|\btethys\b|\bdione\b|\brhea\b|\biapetus\b|\bphoebe\b/.test(t)) return { ctx: "SATURN", label: "Saturn" };
    if (/\buranus\b|\bmiranda\b|\bariel\b|\bumbriel\b|\btitania\b|\boberon\b/.test(t)) return { ctx: "URANUS", label: "Uranus" };
    if (/\bneptune\b|\btriton\b|\bproteus\b|\bnereid\b/.test(t)) return { ctx: "NEPTUNE", label: "Neptune" };
    if (/\bmoon\b|\bluna\b/.test(t)) return { ctx: "MOON", label: "Moon" };
    if (/\bearth\b/.test(t)) return { ctx: "EARTH", label: "Earth" };
    return { ctx: "SPACE_BODY", label: rawLeaf.trim() };
  }

  function readSpaceBreadcrumbLeaf() {
    const bc = document.getElementById("space-breadcrumbs");
    if (!bc) return "";
    const txt = (bc.textContent || "").replace(/\s+/g, " ").trim();
    if (!txt) return "";
    const parts = txt.split(/[›>\/]/).map((s) => s.trim()).filter(Boolean);
    return parts.length ? parts[parts.length - 1] : txt;
  }

  function isSpaceNavInlineActive() {
    const nav = document.getElementById("space-nav-bar");
    return Boolean(nav && nav.style.display && nav.style.display !== "none");
  }

  function syncContextFromAppState() {
    if (uiState.context === "MOON") {
      const ph = document.getElementById("lunar-phase-readout");
      const ds = document.getElementById("lunar-dist-readout");
      const cPh = document.getElementById("lunar-ctx-phase");
      const cDs = document.getElementById("lunar-ctx-dist");
      if (ph && cPh) cPh.textContent = ph.textContent;
      if (ds && cDs) cDs.textContent = ds.textContent;
      const orbBtn = document.getElementById("btn-lunar-orbit-ring");
      const ctxOrb = document.getElementById("btn-lunar-ctx-orbits");
      if (orbBtn && ctxOrb) ctxOrb.classList.toggle("am-active", orbBtn.classList.contains("am-active"));
    }

    if (window.__BEPICOLOMBO_VIEW_ACTIVE || body.dataset.uiContext === "BEPICOLOMBO") {
      if (uiState.context !== "BEPICOLOMBO") {
        setContext("BEPICOLOMBO", "BepiColombo (ESA/JAXA)");
      }
      return;
    }

    if (performance.now() < uiState.startupGuardUntil) return;

    const navActive = isSpaceNavInlineActive();

    if (navActive) {
      const visInline = (id) => {
        const el = document.getElementById(id);
        return Boolean(el && el.style.display && el.style.display !== "none");
      };
      if (window.__OVERVIEW_250AU_ACTIVE) {
        const _sm = document.getElementById('btn-space-sun-map');
        if (_sm) _sm.style.display = 'none';
        setContext('OVERVIEW_250AU', 'Solar System (250 AU)');
        return;
      }
      if (visInline("btn-space-sun-map"))     { setContext("SUN", "Sun (Live SDO)"); return; }
      if (visInline("btn-space-mercury-map")) { setContext("MERCURY", "Mercury"); return; }
      if (visInline("btn-space-venus-map"))   { setContext("VENUS", "Venus"); return; }
      if (visInline("btn-space-mars-map"))    { setContext("MARS", "Mars"); return; }

      const leaf = readSpaceBreadcrumbLeaf();
      const cls = classifyLeafName(leaf);
      if (cls) {
        if (cls.ctx === "EARTH") {
          if (uiState.context !== "EARTH") {
            console.info("[CONTEXT UI] Earth selected in space view -> activating Earth Geospatial Globe");
            document.getElementById("btn-space-return-earth")?.click();
            setContext("EARTH", "Earth");
          }
          return;
        }
        if (cls.ctx === "MOON") {
          setContext("MOON", "Moon");
          return;
        }
        setContext(cls.ctx, cls.label);
      }
      return;
    }

    const fm = lunarCameraState ? lunarCameraState.focusMode : "EARTH";
    if (window.__SUN_LOCK_ACTIVE || fm === "SUN") { setContext("SUN", "Sun (Live SDO)"); return; }
    if (fm === "MOON")    { setContext("MOON", "Moon"); return; }
    if (fm === "MERCURY") { setContext("MERCURY", "Mercury"); return; }
    if (fm === "VENUS")   { setContext("VENUS", "Venus"); return; }
    if (fm === "MARS")    { setContext("MARS", "Mars"); return; }
    if (uiState.context !== "OVERVIEW_250AU") {
      setContext("EARTH", "Earth");
    }
  }

  const navEl = document.getElementById("space-nav-bar");
  if (navEl) {
    const mo = new MutationObserver(() => syncContextFromAppState());
    mo.observe(navEl, { attributes: true, subtree: true, childList: true, characterData: true });
  }

  const BODY_PATTERNS = [
    { key: "sun",      re: /\bsun\b|solar_photosphere|sun_mesh/i, btnId: "btn-focus-sun" },
    { key: "mercury",  re: /\bmercury\b/i,                        btnId: "btn-focus-mercury" },
    { key: "venus",    re: /\bvenus\b/i,                          btnId: "btn-focus-venus" },
    { key: "earth",    re: /\bearth\b|baseGlobe/i,                btnId: "btn-space-return-earth" },
    { key: "moon",     re: /\bmoon\b|lunar/i,                     btnId: "btn-focus-moon" },
    { key: "mars",     re: /\bmars\b/i,                           btnId: "btn-focus-mars" },
    { key: "jupiter",  re: /\bjupiter\b/i },
    { key: "saturn",   re: /\bsaturn\b/i },
    { key: "uranus",   re: /\buranus\b/i },
    { key: "neptune",  re: /\bneptune\b/i },
    { key: "pluto",    re: /\bpluto\b/i },
    { key: "ceres",    re: /\bceres\b/i },
    { key: "voyager_1", re: /voyager[\s_-]*1/i },
    { key: "voyager_2", re: /voyager[\s_-]*2/i },
    { key: "new_horizons", re: /new[\s_-]*horizons/i },
    { key: "pioneer_10", re: /pioneer[\s_-]*10/i },
    { key: "pioneer_11", re: /pioneer[\s_-]*11/i }
  ];

  const _wPos = new THREE.Vector3();
  const _pVec = new THREE.Vector3();

  function pickClosestSolarObjectOnScreen(clientX, clientY, maxPx = 28) {
    if (!scene || !camera) return null;
    const w = window.innerWidth, h = window.innerHeight;
    let best = null, bestDist = maxPx;

    scene.traverse((obj) => {
      if (!obj.visible) return;
      const metaName = (obj.userData && (obj.userData.bodyId || obj.userData.id || obj.userData.name)) || obj.name || "";
      if (!metaName) return;
      if (/orbit|ring|line|sky|star|belt|helio|label/i.test(metaName)) return;

      let matched = null;
      for (let i = 0; i < BODY_PATTERNS.length; i++) {
        if (BODY_PATTERNS[i].re.test(metaName)) { matched = BODY_PATTERNS[i]; break; }
      }
      if (!matched) return;

      obj.getWorldPosition(_wPos);
      _pVec.copy(_wPos).project(camera);
      if (_pVec.z < -1.0 || _pVec.z > 1.0) return;
      const sx = (_pVec.x * 0.5 + 0.5) * w;
      const sy = (-_pVec.y * 0.5 + 0.5) * h;
      const dist = Math.hypot(sx - clientX, sy - clientY);
      if (dist < bestDist) {
        bestDist = dist;
        best = { ...matched, dist: Math.round(dist), objName: metaName };
      }
    });
    return best;
  }

  function triggerBodyByKey(hit) {
    if (!hit) return;
    console.info(`[CONTEXT UI] Direct 3D object pick -> ${hit.key} (${hit.objName}, ${hit.dist}px)`);
    if (hit.key === "earth") {
      document.getElementById("btn-space-return-earth")?.click();
      document.getElementById("btn-focus-earth")?.click();
      setContext("EARTH", "Earth");
      return;
    }
    const rows = document.querySelectorAll("#ss-list-body .ss-row, #ss-list-body .ss-moon-chip");
    for (const row of rows) {
      const txt = (row.textContent || "").toLowerCase();
      if (txt.includes(hit.key.replace(/\d+$/, "")) && (hit.key !== "sun" || !txt.includes("system"))) {
        row.click();
        setTimeout(syncContextFromAppState, 50);
        return;
      }
    }
    if (hit.btnId) {
      document.getElementById(hit.btnId)?.click();
      setTimeout(syncContextFromAppState, 50);
    }
  }

  renderer.domElement.addEventListener("pointerdown", (e) => {
    uiState.pointerDownX = e.clientX;
    uiState.pointerDownY = e.clientY;
    uiState.pointerDownOnCanvas = true;
  }, true);

  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!uiState.pointerDownOnCanvas) return;
    uiState.pointerDownOnCanvas = false;
    if (Math.hypot(e.clientX - uiState.pointerDownX, e.clientY - uiState.pointerDownY) > 6) return;

    uiState.startupGuardUntil = 0;
    if (uiState.context === "EARTH" || uiState.context === "BEPICOLOMBO" || window.__BEPICOLOMBO_VIEW_ACTIVE) return;
    if (performance.now() - (window.__LAST_SPACECRAFT_CLICK_MS || 0) < 400) return;

    const beforeLeaf = readSpaceBreadcrumbLeaf();
    const beforeCtx = uiState.context;
    const cx = e.clientX, cy = e.clientY;

    setTimeout(() => {
      if (window.__BEPICOLOMBO_VIEW_ACTIVE || uiState.context === "BEPICOLOMBO" || uiState.context === "EARTH") return;
      if (performance.now() - (window.__LAST_SPACECRAFT_CLICK_MS || 0) < 400) return;
      if (window.__HOVERED_SPACECRAFT_ENGINE) return;
      syncContextFromAppState();
      const afterLeaf = readSpaceBreadcrumbLeaf();
      if (afterLeaf !== beforeLeaf || uiState.context !== beforeCtx) return;

      const hit = pickClosestSolarObjectOnScreen(cx, cy, 28);
      if (hit) triggerBodyByKey(hit);
    }, 65);
  }, false);

  window.addEventListener("click", (ev) => {
    const t = ev.target;
    if (!t || typeof t.closest !== "function") return;

    if (t.closest("#btn-ss-close")) {
      uiState.explorerOpen = false;
      body.classList.remove("ui-explorer-open");
      return;
    }

    if (t.closest("#btn-solar-system")) {
      setTimeout(() => {
        const p = document.getElementById("solar-system-panel");
        uiState.explorerOpen = Boolean(p && p.style.display !== "none");
        body.classList.toggle("ui-explorer-open", uiState.explorerOpen);
      }, 30);
      return;
    }

    if (t.closest("#btn-hud-return-250au") || t.closest("#btn-lunar-ctx-250")) {
      if (typeof window.__exitBepiColomboView === "function") window.__exitBepiColomboView();
      enterOverview250(true);
      return;
    }

    if (t.closest("#btn-space-overview-250")) {
      if (typeof window.__exitBepiColomboView === "function") window.__exitBepiColomboView();
      setContext("OVERVIEW_250AU", "Solar System (250 AU)");
      return;
    }

    if (t.closest("#btn-space-return-earth") || t.closest("#btn-focus-earth") || t.closest("#btn-lunar-ctx-earth")) {
      if (typeof window.__exitBepiColomboView === "function") window.__exitBepiColomboView();
      if (t.closest("#btn-lunar-ctx-earth")) {
        document.getElementById("btn-focus-earth")?.click();
      }
      uiState.startupGuardUntil = 0;
      setContext("EARTH", "Earth");
      return;
    }

    if (t.closest("#btn-lunar-ctx-orbits")) {
      document.getElementById("btn-lunar-orbit-ring")?.click();
      return;
    }

    if (t.closest("#btn-focus-moon"))    { if (typeof window.__exitBepiColomboView === "function") window.__exitBepiColomboView(); uiState.startupGuardUntil = 0; setContext("MOON", "Moon"); return; }
    if (t.closest("#btn-focus-sun"))     { if (typeof window.__exitBepiColomboView === "function") window.__exitBepiColomboView(); uiState.startupGuardUntil = 0; setContext("SUN", "Sun (Live SDO)"); return; }
    if (t.closest("#btn-focus-mercury")) { if (typeof window.__exitBepiColomboView === "function") window.__exitBepiColomboView(); uiState.startupGuardUntil = 0; setContext("MERCURY", "Mercury"); return; }
    if (t.closest("#btn-focus-venus"))   { if (typeof window.__exitBepiColomboView === "function") window.__exitBepiColomboView(); uiState.startupGuardUntil = 0; setContext("VENUS", "Venus"); return; }
    if (t.closest("#btn-focus-mars"))    { if (typeof window.__exitBepiColomboView === "function") window.__exitBepiColomboView(); uiState.startupGuardUntil = 0; setContext("MARS", "Mars"); return; }

    if (t.closest("#ss-list-body .ss-row") || t.closest("#ss-list-body .ss-moon-chip")) {
      if (typeof window.__exitBepiColomboView === "function") window.__exitBepiColomboView();
      uiState.startupGuardUntil = 0;
      uiState.explorerOpen = false;
      body.classList.remove("ui-explorer-open");
      setTimeout(syncContextFromAppState, 90);
    }
  }, true);

  window.addEventListener("keydown", (e) => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/i.test(e.target.tagName)) return;
    if (e.key === "Escape") {
      enterOverview250(true);
    }
  });

  setContext("OVERVIEW_250AU", "Solar System (250 AU)");

  let bootAttempts = 0;
  function bootTo250AU() {
    bootAttempts++;
    const btn250 = document.getElementById("btn-space-overview-250");
    if (btn250) {
      btn250.click();
    }
    if (isSpaceNavInlineActive() || bootAttempts >= 18) {
      uiState.startupComplete = true;
      setContext("OVERVIEW_250AU", "Solar System (250 AU)");
      console.info(`[CONTEXT UI] Startup 250 AU locked (attempts=${bootAttempts}, spaceNavReady=${isSpaceNavInlineActive()})`);
      return;
    }
    bootTo250AU();
  }
  requestAnimationFrame(() => requestAnimationFrame(bootTo250AU));

  setInterval(syncContextFromAppState, 250);
}
