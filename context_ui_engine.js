// === [CONTEXT_UI_ENGINE — REV 12.18] ===
// Starts Globes at 250 AU with all UI menus hidden by default,
// and dynamically reveals only the menus/parameters relevant to the clicked object.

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

  // --- 1. Minimal bottom-left status pill for clean 250 AU view ---
  let cleanPill = document.getElementById("clean-space-pill");
  if (!cleanPill) {
    cleanPill = document.createElement("div");
    cleanPill.id = "clean-space-pill";
    cleanPill.innerHTML =
      `<span id="clean-space-label" style="color:#7dd3fc;">🌌 250 AU • REV 12.18</span>` +
      `<span style="color:#64748b;">|</span>` +
      `<span style="color:#94a3b8;">Click any object</span>` +
      `<button id="btn-clean-explorer" class="clean-pill-btn" title="Open Solar System Explorer (Planets, Moons & Probes)">🪐</button>` +
      `<button id="btn-clean-menu" class="clean-pill-btn" title="Toggle Space Controls Bar (Shortcut: M)">☰</button>`;
    document.body.appendChild(cleanPill);
  }

  // --- 2. Compact context-specific Lunar Parameter Bar (shown ONLY in MOON context) ---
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

    // Entering a specific object clears any temporary 250 AU manual menu override
    if (nextCtx !== "OVERVIEW_250AU") {
      uiState.manualMenuOpen = false;
      body.classList.remove("ui-manual-menu");
    }

    // Close the Solar System Explorer once an object is focused
    if (uiState.explorerOpen && nextCtx !== prev) {
      uiState.explorerOpen = false;
      body.classList.remove("ui-explorer-open");
      const ssPanel = document.getElementById("solar-system-panel");
      if (ssPanel) ssPanel.style.display = "none";
      document.getElementById("btn-solar-system")?.classList.remove("solar-sys-active");
    }

    const lblEl = document.getElementById("clean-space-label");
    if (lblEl) {
      lblEl.textContent = nextCtx === "OVERVIEW_250AU"
        ? "🌌 250 AU • REV 12.18"
        : `🛰️ ${uiState.label} • REV 12.18`;
    }

    if (prev !== nextCtx) {
      uiState.lastSwitchMs = performance.now();
      console.log(`[CONTEXT UI REV 12.18] ${prev} -> ${nextCtx} (${uiState.label})`);
    }
  }

  function enterOverview250(fromUser = true) {
    if (fromUser) uiState.startupGuardUntil = performance.now() + 600;
    uiState.manualMenuOpen = false;
    uiState.explorerOpen = false;
    body.classList.remove("ui-manual-menu", "ui-explorer-open");

    const ssPanel = document.getElementById("solar-system-panel");
    if (ssPanel) ssPanel.style.display = "none";
    const selCard = document.getElementById("selected-card");
    if (selCard) selCard.style.display = "none";

    // Trigger Space Navigator's 250 AU overview camera
    // __ENTER_OV250_UNLOCK_REV1274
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
    // Keep Lunar Context Bar telemetry in sync whenever visible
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

    // During startup guard, stay locked to clean 250 AU overview
    if (performance.now() < uiState.startupGuardUntil) return;

    const navActive = isSpaceNavInlineActive();

    if (navActive) {
      // Check planet-specific map buttons first (authoritative Space Navigator signal)
      const visInline = (id) => {
        const el = document.getElementById(id);
        return Boolean(el && el.style.display && el.style.display !== "none");
      };
      // __CONTEXT_UI_OV250_GUARD_REV1274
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
          // Clicking Earth in 3D space opens the full Z:3-Z:19 Earth geospatial globe & menus
          if (uiState.context !== "EARTH") {
            console.log("[CONTEXT UI REV 12.18] Earth selected in space view -> activating Earth Geospatial Globe");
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

    // Space Navigator is NOT active -> check Earth / Moon / legacy focus modes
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

  // Observe Space Navigator breadcrumb & button visibility mutations immediately
  const navEl = document.getElementById("space-nav-bar");
  if (navEl) {
    const mo = new MutationObserver(() => syncContextFromAppState());
    mo.observe(navEl, { attributes: true, subtree: true, childList: true, characterData: true });
  }

  // --- 3. Fallback 3D/Screen-Space Object Picker for clicking planets/moons/Sun ---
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
    { key: "voyager1", re: /voyager[\s_-]*1/i },
    { key: "voyager2", re: /voyager[\s_-]*2/i }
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
      // Only consider mesh or body root groups (skip skybox/orbits/rings)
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
    console.log(`[CONTEXT UI REV 12.18] Direct object click -> ${hit.key} (${hit.objName}, ${hit.dist}px)`);
    if (hit.key === "earth") {
      document.getElementById("btn-space-return-earth")?.click();
      document.getElementById("btn-focus-earth")?.click();
      setContext("EARTH", "Earth");
      return;
    }
    // Check Solar System Explorer rows first (covers all planets, dwarf planets, moons & Voyagers)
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

    // Allow user click to end startup guard immediately
    uiState.startupGuardUntil = 0;

    // Only run fallback object picker when in 250 AU or Space views (not Earth surface map)
    if (uiState.context === "EARTH") return;

    const beforeLeaf = readSpaceBreadcrumbLeaf();
    const beforeCtx = uiState.context;
    const cx = e.clientX, cy = e.clientY;

    // Let Space Navigator's own click handler fire first; if it changed context, just sync UI.
    setTimeout(() => {
      syncContextFromAppState();
      const afterLeaf = readSpaceBreadcrumbLeaf();
      if (afterLeaf !== beforeLeaf || uiState.context !== beforeCtx) return;

      const hit = pickClosestSolarObjectOnScreen(cx, cy, 28);
      if (hit) triggerBodyByKey(hit);
    }, 65);
  }, false);

  // --- 4. Wire buttons & keyboard shortcuts ---
  window.addEventListener("click", (ev) => {
    const t = ev.target;
    if (!t || typeof t.closest !== "function") return;

    if (t.closest("#btn-clean-menu")) {
      uiState.manualMenuOpen = !uiState.manualMenuOpen;
      body.classList.toggle("ui-manual-menu", uiState.manualMenuOpen);
      return;
    }

    if (t.closest("#btn-clean-explorer")) {
      uiState.explorerOpen = !uiState.explorerOpen;
      body.classList.toggle("ui-explorer-open", uiState.explorerOpen);
      if (typeof window.__toggleSolarSystemPanel === "function") {
        window.__toggleSolarSystemPanel(ev);
      } else {
        const p = document.getElementById("solar-system-panel");
        if (p) p.style.display = uiState.explorerOpen ? "flex" : "none";
      }
      return;
    }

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
      enterOverview250(true);
      return;
    }

    if (t.closest("#btn-space-overview-250")) {
      setContext("OVERVIEW_250AU", "Solar System (250 AU)");
      return;
    }

    if (t.closest("#btn-space-return-earth") || t.closest("#btn-focus-earth") || t.closest("#btn-lunar-ctx-earth")) {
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

    if (t.closest("#btn-focus-moon"))    { uiState.startupGuardUntil = 0; setContext("MOON", "Moon"); return; }
    if (t.closest("#btn-focus-sun"))     { uiState.startupGuardUntil = 0; setContext("SUN", "Sun (Live SDO)"); return; }
    if (t.closest("#btn-focus-mercury")) { uiState.startupGuardUntil = 0; setContext("MERCURY", "Mercury"); return; }
    if (t.closest("#btn-focus-venus"))   { uiState.startupGuardUntil = 0; setContext("VENUS", "Venus"); return; }
    if (t.closest("#btn-focus-mars"))    { uiState.startupGuardUntil = 0; setContext("MARS", "Mars"); return; }

    // Clicking any planet/moon item inside Solar System Explorer exits clean mode into that object's view
    if (t.closest("#ss-list-body .ss-row") || t.closest("#ss-list-body .ss-moon-chip")) {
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
    } else if (e.key === "m" || e.key === "M") {
      if (uiState.context === "OVERVIEW_250AU") {
        uiState.manualMenuOpen = !uiState.manualMenuOpen;
        body.classList.toggle("ui-manual-menu", uiState.manualMenuOpen);
      }
    }
  });

  // --- 5. Startup Sequence: Lock immediately into 250 AU with all menus hidden ---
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
      console.log(`[CONTEXT UI REV 12.18] Startup 250 AU locked (attempts=${bootAttempts}, spaceNavReady=${isSpaceNavInlineActive()}, menusHidden=true)`);
      return;
    }
    bootTo250AU(); // REV 12.18: immediate 250 AU startup (no Earth flash)
  }
  requestAnimationFrame(() => requestAnimationFrame(bootTo250AU));

  // Periodic state sync for non-DOM focus transitions (e.g., lunar/solar camera state changes)
  setInterval(syncContextFromAppState, 250);
}
