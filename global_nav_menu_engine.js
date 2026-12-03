// ============================================================================
// GLOBES REV 12.88 — GLOBAL HIERARCHICAL TOP NAVIGATION BAR ENGINE
// Zero external dependencies. Recursive breadcrumb + hover-dropdown navigation.
// ============================================================================

const NAV_TREE = {
  id: 'overview_250au',
  label: '250 AU',
  icon: '🔭',
  type: 'ROOT',
  children: [
    {
      id: 'sun',
      label: 'Sun',
      icon: '☀️',
      type: 'STAR',
      children: [
        {
          id: 'mercury',
          label: 'Mercury',
          icon: '☿',
          type: 'PLANET',
          children: [
            { id: 'bepicolombo', label: 'BepiColombo', icon: '🛰️', type: 'SPACECRAFT' }
          ]
        },
        {
          id: 'venus',
          label: 'Venus',
          icon: '♁',
          type: 'PLANET',
          children: [
            { id: 'akatsuki', label: 'Akatsuki', icon: '🛰️', type: 'SPACECRAFT' }
          ]
        },
        {
          id: 'earth',
          label: 'Earth',
          icon: '🌍',
          type: 'PLANET',
          children: [
            {
              id: 'moon',
              label: 'Moon',
              icon: '🌕',
              type: 'MOON',
              children: [
                { id: 'LRO', label: 'LRO (NASA)', icon: '🛰️', type: 'LUNAR_ORBITER' },
                { id: 'CH2', label: 'Chandrayaan-2', icon: '🛰️', type: 'LUNAR_ORBITER' },
                { id: 'KPLO', label: 'Danuri (KPLO)', icon: '🛰️', type: 'LUNAR_ORBITER' },
                { id: 'QUEQIAO2', label: 'Queqiao-2', icon: '🛰️', type: 'LUNAR_ORBITER' },
                { id: 'CAPSTONE', label: 'CAPSTONE (NRHO)', icon: '🛰️', type: 'LUNAR_ORBITER' },
                { id: 'ARTEMIS_P1', label: 'ARTEMIS-P1', icon: '🛰️', type: 'LUNAR_ORBITER' },
                { id: 'ARTEMIS_P2', label: 'ARTEMIS-P2', icon: '🛰️', type: 'LUNAR_ORBITER' },
                { id: 'TIANDU12', label: 'Tiandu-1 / 2', icon: '🛰️', type: 'LUNAR_ORBITER' }
              ]
            },
            { id: 'iss', label: 'ISS (Zarya)', icon: '🛸', type: 'SPACECRAFT' },
            { id: 'tiangong', label: 'Tiangong (CSS)', icon: '🛸', type: 'SPACECRAFT' }
          ]
        },
        {
          id: 'mars',
          label: 'Mars',
          icon: '♂',
          type: 'PLANET',
          children: [
            { id: 'phobos', label: 'Phobos', icon: '🪨', type: 'MOON' },
            { id: 'deimos', label: 'Deimos', icon: '🪨', type: 'MOON' },
            { id: 'mro', label: 'MRO', icon: '🛰️', type: 'SPACECRAFT' },
            { id: 'maven', label: 'MAVEN', icon: '🛰️', type: 'SPACECRAFT' },
            { id: 'mars_odyssey', label: 'Mars Odyssey', icon: '🛰️', type: 'SPACECRAFT' }
          ]
        },
        { id: 'ceres', label: 'Ceres', icon: '⚳', type: 'DWARF_PLANET', children: [] },
        {
          id: 'jupiter',
          label: 'Jupiter',
          icon: '♃',
          type: 'PLANET',
          children: [
            { id: 'io', label: 'Io', icon: '🌕', type: 'MOON' },
            { id: 'europa', label: 'Europa', icon: '🌕', type: 'MOON' },
            { id: 'ganymede', label: 'Ganymede', icon: '🌕', type: 'MOON' },
            { id: 'callisto', label: 'Callisto', icon: '🌕', type: 'MOON' },
            { id: 'juno', label: 'Juno', icon: '🛰️', type: 'SPACECRAFT' }
          ]
        },
        {
          id: 'saturn',
          label: 'Saturn',
          icon: '♄',
          type: 'PLANET',
          children: [
            { id: 'mimas', label: 'Mimas', icon: '🌕', type: 'MOON' },
            { id: 'enceladus', label: 'Enceladus', icon: '🌕', type: 'MOON' },
            { id: 'tethys', label: 'Tethys', icon: '🌕', type: 'MOON' },
            { id: 'dione', label: 'Dione', icon: '🌕', type: 'MOON' },
            { id: 'rhea', label: 'Rhea', icon: '🌕', type: 'MOON' },
            { id: 'titan', label: 'Titan', icon: '🌕', type: 'MOON' },
            { id: 'iapetus', label: 'Iapetus', icon: '🌕', type: 'MOON' },
            { id: 'phoebe', label: 'Phoebe', icon: '🪨', type: 'MOON' }
          ]
        },
        {
          id: 'uranus',
          label: 'Uranus',
          icon: '♅',
          type: 'PLANET',
          children: [
            { id: 'miranda', label: 'Miranda', icon: '🌕', type: 'MOON' },
            { id: 'ariel', label: 'Ariel', icon: '🌕', type: 'MOON' },
            { id: 'umbriel', label: 'Umbriel', icon: '🌕', type: 'MOON' },
            { id: 'titania', label: 'Titania', icon: '🌕', type: 'MOON' },
            { id: 'oberon', label: 'Oberon', icon: '🌕', type: 'MOON' }
          ]
        },
        {
          id: 'neptune',
          label: 'Neptune',
          icon: '♆',
          type: 'PLANET',
          children: [
            { id: 'triton', label: 'Triton', icon: '🌕', type: 'MOON' },
            { id: 'proteus', label: 'Proteus', icon: '🪨', type: 'MOON' },
            { id: 'nereid', label: 'Nereid', icon: '🪨', type: 'MOON' }
          ]
        },
        {
          id: 'pluto',
          label: 'Pluto',
          icon: '♇',
          type: 'DWARF_PLANET',
          children: [
            { id: 'charon', label: 'Charon', icon: '🌕', type: 'MOON' }
          ]
        },
        { id: 'haumea', label: 'Haumea', icon: '🪐', type: 'DWARF_PLANET' },
        { id: 'makemake', label: 'Makemake', icon: '🪐', type: 'DWARF_PLANET' },
        { id: 'gonggong', label: 'Gonggong', icon: '🪐', type: 'DWARF_PLANET' },
        { id: 'eris', label: 'Eris', icon: '🪐', type: 'DWARF_PLANET' },
        { id: 'sedna', label: 'Sedna', icon: '🪐', type: 'DWARF_PLANET' },
        { id: 'parker_solar_probe', label: 'Parker Solar Probe', icon: '🛰️', type: 'HELIOCENTRIC_PROBE' },
        { id: 'solar_orbiter', label: 'Solar Orbiter', icon: '🛰️', type: 'HELIOCENTRIC_PROBE' },
        { id: 'stereo_a', label: 'STEREO-A', icon: '🛰️', type: 'HELIOCENTRIC_PROBE' },
        { id: 'soho', label: 'SOHO (L1)', icon: '🛰️', type: 'HELIOCENTRIC_PROBE' }
      ]
    },
    { id: 'voyager1', label: 'Voyager 1', icon: '🚀', type: 'DEPARTING_SPACECRAFT', meta: '~165+ AU • Interstellar' },
    { id: 'voyager2', label: 'Voyager 2', icon: '🚀', type: 'DEPARTING_SPACECRAFT', meta: '~138+ AU • Interstellar' },
    { id: 'new_horizons', label: 'New Horizons', icon: '🚀', type: 'DEPARTING_SPACECRAFT', meta: '~60+ AU • Kuiper Belt' },
    { id: 'pioneer10', label: 'Pioneer 10', icon: '🚀', type: 'DEPARTING_SPACECRAFT', meta: '~137+ AU • Departing' },
    { id: 'pioneer11', label: 'Pioneer 11', icon: '🚀', type: 'DEPARTING_SPACECRAFT', meta: '~115+ AU • Departing' }
  ]
};

// Build fast lookup maps for recursive path resolution
const NODE_BY_ID = new Map();
const PARENT_BY_ID = new Map();

function indexNavTree(node, parent = null) {
  const key = node.id.toLowerCase();
  NODE_BY_ID.set(key, node);
  if (parent) PARENT_BY_ID.set(key, parent);
  if (Array.isArray(node.children)) {
    for (const ch of node.children) indexNavTree(ch, node);
  }
}
indexNavTree(NAV_TREE);

function getBreadcrumbPath(nodeId) {
  const path = [];
  let cur = NODE_BY_ID.get(String(nodeId || 'overview_250au').toLowerCase()) || NAV_TREE;
  const guard = new Set();
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    path.unshift(cur);
    cur = PARENT_BY_ID.get(cur.id.toLowerCase()) || null;
  }
  if (path.length === 0 || path[0].id !== NAV_TREE.id) {
    path.unshift(NAV_TREE);
  }
  return path;
}

function navigateToNode(node) {
  if (!node) return;
  const id = node.id.toLowerCase();
  const nav = window.__SPACE_NAVIGATOR || window.__UNIFIED_SPACE_NAV;

  // 1. Root 250 AU Overview
  if (id === 'overview_250au') {
    const btn = document.getElementById('btn-space-overview-250') || document.getElementById('btn-hud-return-250au');
    if (btn) btn.click();
    else if (nav && typeof nav.enterOverview250AU === 'function') nav.enterOverview250AU();
    return;
  }

  // 2. Primary Built-in Views
  if (id === 'sun') {
    if (typeof window.__activateSunSpotsView === 'function') {
      window.__activateSunSpotsView();
    } else {
      document.getElementById('btn-focus-sun')?.click();
    }
    return;
  }
  if (id === 'earth') {
    const btn = document.getElementById('btn-space-return-earth') || document.getElementById('btn-focus-earth');
    if (btn) btn.click();
    return;
  }
  if (id === 'moon') {
    document.getElementById('btn-focus-moon')?.click();
    return;
  }
  if (id === 'bepicolombo') {
    if (typeof window.__activateBepiColomboView === 'function') { window.__activateBepiColomboView(); return; }
  }
  if (id === 'mercury') {
    document.getElementById('btn-focus-mercury')?.click();
    return;
  }
  if (id === 'venus') {
    document.getElementById('btn-focus-venus')?.click();
    return;
  }
  if (id === 'mars') {
    if (typeof window.__activateMarsView === 'function') window.__activateMarsView();
    else document.getElementById('btn-focus-mars')?.click();
    return;
  }
  if (id === 'iss') {
    document.getElementById('btn-space-return-earth')?.click();
    setTimeout(() => {
      const issBtn = document.getElementById('btn-iss-track');
      if (issBtn && !issBtn.classList.contains('active')) issBtn.click();
    }, 120);
    return;
  }

  // 3. Lunar Orbiters (focus Moon first, then select orbiter)
  if (node.type === 'LUNAR_ORBITER') {
    document.getElementById('btn-focus-moon')?.click();
    setTimeout(() => {
      const list = window.__LUNAR_SPACECRAFT_LIST || [];
      const match = list.find((s) => String(s.id).toLowerCase() === id);
      if (match && typeof window.__selectLunarOrbiter === 'function') {
        window.__selectLunarOrbiter(match);
      }
    }, 160);
    return;
  }

  // 4. Saturn Cassini-Imaged Moons shortcut buttons if present
  const satBtn = document.querySelector(`[data-saturn-jump="${id}"]`);
  if (satBtn) {
    satBtn.click();
    return;
  }

  // 5. Unified Space Navigator / Universal Object Focus fallback
  if (nav) {
    const fns = ['focusBodyById', 'focusBody', 'selectBody', 'jumpToBody', 'navigateTo'];
    for (const fn of fns) {
      if (typeof nav[fn] === 'function') {
        try {
          nav[fn](node.id);
          return;
        } catch (_e) {}
      }
    }
  }
  if (typeof window.__focusUniversalObject === 'function') {
    window.__focusUniversalObject(node.id);
    return;
  }
  // Fallback: trigger Solar System Explorer item if rendered
  const ssRow = document.querySelector(`[data-body-id="${node.id}"], [data-body-id="${id}"]`);
  if (ssRow) ssRow.click();
}

function detectCurrentNodeId() {
  const ctx = (document.body && document.body.dataset && document.body.dataset.uiContext) || 'OVERVIEW_250AU';
  const nav = window.__SPACE_NAVIGATOR || window.__UNIFIED_SPACE_NAV;

  if (ctx === 'OVERVIEW_250AU') return 'overview_250au';
  if (ctx === 'SUN') return 'sun';
  if (ctx === 'EARTH') return 'earth';
  if (ctx === 'MOON') return 'moon';
  if (ctx === 'BEPICOLOMBO') return 'bepicolombo';
  if (ctx === 'MERCURY') return 'mercury';
  if (ctx === 'VENUS') return 'venus';
  if (ctx === 'MARS') return 'mars';
  if (ctx === 'CERES') return 'ceres';
  if (ctx === 'JUPITER') return 'jupiter';
  if (ctx === 'SATURN') return 'saturn';
  if (ctx === 'URANUS') return 'uranus';
  if (ctx === 'NEPTUNE') return 'neptune';

  if (nav) {
    const activeId = nav.focusedBodyId || nav.activeBodyId || (nav.currentTarget && nav.currentTarget.id);
    if (activeId && NODE_BY_ID.has(String(activeId).toLowerCase())) {
      return String(activeId).toLowerCase();
    }
  }
  return 'sun';
}

export function initGlobalNavMenuEngine() {
  if (document.getElementById('global-nav-bar')) return;

  const bar = document.createElement('nav');
  bar.id = 'global-nav-bar';
  bar.setAttribute('aria-label', 'Global Hierarchical Navigation');
  bar.innerHTML = `
    <div id="global-nav-breadcrumbs" class="gnb-crumbs"></div>
    <div class="gnb-right">
      <span id="gnb-data-status" class="gnb-meta-pill" title="Active view data status">LIVE TELEMETRY</span>
      <span class="gnb-rev-pill">REV 12.88</span>
    </div>
  `;
  document.body.prepend(bar);
  document.body.classList.add('has-global-nav-bar');

  function syncGlobalNavHeight() {
    const h = Math.ceil(bar.getBoundingClientRect().height || 30);
    document.documentElement.style.setProperty('--gnb-offset', `${h}px`);
    if (typeof window.__syncUiShellTopOffsets === 'function') {
      window.__syncUiShellTopOffsets();
    }
  }
  syncGlobalNavHeight();
  if (typeof ResizeObserver !== 'undefined') {
    const gnbRo = new ResizeObserver(() => syncGlobalNavHeight());
    gnbRo.observe(bar);
  }
  window.addEventListener('resize', syncGlobalNavHeight);

  const crumbsEl = bar.querySelector('#global-nav-breadcrumbs');
  let activeNodeId = detectCurrentNodeId();
  let lastRenderedKey = '';
  let lastChangedTs = new Date().toISOString();

  function getDynamicChildren(node) {
    const base = Array.isArray(node.children) ? [...node.children] : [];
    // Dynamically append any extra orbiting bodies discovered in Space Navigator
    const nav = window.__SPACE_NAVIGATOR || window.__UNIFIED_SPACE_NAV;
    if (nav && typeof nav.getChildrenOf === 'function') {
      try {
        const dyn = nav.getChildrenOf(node.id) || [];
        const existing = new Set(base.map((c) => c.id.toLowerCase()));
        for (const item of dyn) {
          const cid = String(item.id || item.name || '').toLowerCase();
          if (cid && !existing.has(cid)) {
            const added = {
              id: cid,
              label: item.label || item.name || cid,
              icon: item.icon || '🛰️',
              type: item.type || 'OBJECT'
            };
            base.push(added);
            NODE_BY_ID.set(cid, added);
            PARENT_BY_ID.set(cid, node);
            existing.add(cid);
          }
        }
      } catch (_e) {}
    }
    return base;
  }

  function renderBreadcrumbs(targetId, force = false) {
    const path = getBreadcrumbPath(targetId);
    const key = path.map((n) => n.id).join('>');
    if (!force && key === lastRenderedKey) return;
    lastRenderedKey = key;
    activeNodeId = path[path.length - 1].id;
    lastChangedTs = new Date().toISOString();

    crumbsEl.innerHTML = '';

    path.forEach((node, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.className = 'gnb-sep';
        sep.textContent = '▸';
        crumbsEl.appendChild(sep);
      }

      const itemWrap = document.createElement('div');
      itemWrap.className = 'gnb-item';

      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'gnb-pill' + (idx === path.length - 1 ? ' gnb-pill-active' : '');
      pill.dataset.navId = node.id;

      const children = getDynamicChildren(node);
      const caret = children.length > 0 ? ' <span class="gnb-caret">▾</span>' : '';
      pill.innerHTML = `<span class="gnb-icon">${node.icon || ''}</span><span>${node.label}</span>${caret}`;

      pill.addEventListener('click', (ev) => {
        ev.stopPropagation();
        navigateToNode(node);
        renderBreadcrumbs(node.id, true);
      });

      itemWrap.appendChild(pill);

      if (children.length > 0) {
        const menu = document.createElement('div');
        menu.className = 'gnb-dropdown';

        // Group header for clarity at Root and Sun levels
        let lastType = null;
        for (const child of children) {
          if (node.id === 'overview_250au' && child.type !== lastType) {
            const hdr = document.createElement('div');
            hdr.className = 'gnb-dd-header';
            hdr.textContent = child.type === 'STAR' ? 'SOLAR SYSTEM' : 'DEPARTING SPACECRAFT';
            menu.appendChild(hdr);
            lastType = child.type;
          } else if (node.id === 'sun' && child.type !== lastType) {
            const hdr = document.createElement('div');
            hdr.className = 'gnb-dd-header';
            hdr.textContent =
              child.type === 'PLANET' ? 'PLANETS' :
              child.type === 'DWARF_PLANET' ? 'DWARF PLANETS' :
              'HELIOCENTRIC SPACECRAFT';
            menu.appendChild(hdr);
            lastType = child.type;
          }

          const row = document.createElement('button');
          row.type = 'button';
          row.className = 'gnb-dd-row';
          const hasSub = Array.isArray(child.children) && child.children.length > 0;
          row.innerHTML = `
            <span class="gnb-dd-left"><span>${child.icon || '•'}</span><span>${child.label}</span></span>
            <span class="gnb-dd-right">${child.meta || (hasSub ? `${child.children.length} objs ▸` : '')}</span>
          `;
          row.addEventListener('click', (ev) => {
            ev.stopPropagation();
            navigateToNode(child);
            renderBreadcrumbs(child.id, true);
            itemWrap.classList.remove('gnb-open');
          });
          menu.appendChild(row);
        }

        // Hover open/close with tiny leave grace period so mouse movement is effortless
        let closeTimer = null;
        itemWrap.addEventListener('mouseenter', () => {
          if (closeTimer) clearTimeout(closeTimer);
          bar.querySelectorAll('.gnb-item.gnb-open').forEach((el) => {
            if (el !== itemWrap) el.classList.remove('gnb-open');
          });
          itemWrap.classList.add('gnb-open');
        });
        itemWrap.addEventListener('mouseleave', () => {
          closeTimer = setTimeout(() => itemWrap.classList.remove('gnb-open'), 130);
        });

        itemWrap.appendChild(menu);
      }

      crumbsEl.appendChild(itemWrap);
    });

    window.__GLOBAL_NAV_DIAGNOSTICS = {
      rev: '12.87',
      activeNodeId,
      breadcrumbPath: path.map((n) => n.label),
      lastUpdatedUtc: lastChangedTs
    };
    requestAnimationFrame(syncGlobalNavHeight);
  }

  // Initial render
  renderBreadcrumbs(activeNodeId, true);

  // Sync automatically whenever body[data-ui-context] changes
  const mo = new MutationObserver(() => {
    const detected = detectCurrentNodeId();
    if (detected !== activeNodeId) {
      // Preserve deeper sub-object selection if parent matches
      const curParent = PARENT_BY_ID.get(activeNodeId);
      if (!curParent || curParent.id !== detected) {
        renderBreadcrumbs(detected);
      }
    }
  });
  mo.observe(document.body, { attributes: true, attributeFilter: ['data-ui-context'] });

  // Lightweight periodic sync for external Space Navigator focus changes
  setInterval(() => {
    const detected = detectCurrentNodeId();
    if (detected !== activeNodeId) {
      const curParent = PARENT_BY_ID.get(activeNodeId);
      if (!curParent || curParent.id !== detected) {
        renderBreadcrumbs(detected);
      }
    }
  }, 450);

  
  // === [START: LEGACY_TOP_LEFT_PILL_SUPPRESSOR] ===
  const suppressedLegacyPills = [];
  function suppressLegacyTopLeftPills() {
    const candidates = document.querySelectorAll("body > div, body > nav, body > button, body > header");
    for (const el of candidates) {
      if (!el || el.id === "global-nav-bar" || el.id === "canvas-container" || el.id === "am-labels-canvas") continue;
      if (el.id === "active-data-ledger" || el.classList.contains("hud-panel") || el.id === "space-nav-bar" || el.id === "lunar-context-bar") continue;
      if (el.id === "ui-shell-topbar" || el.id === "ui-shell-rail" || el.id === "ui-shell-drawer") continue;
      const st = window.getComputedStyle(el);
      if (st.position !== "fixed" && st.position !== "absolute") continue;
      const rect = el.getBoundingClientRect();
      // Target only small floating pills/bars overlapping the top-left corner of #global-nav-bar
      if (rect.width > 0 && rect.width < 320 && rect.height > 0 && rect.height < 52 && rect.top < 32 && rect.left < 120) {
        const txt = (el.textContent || "").trim();
        if (/250\s*AU/i.test(txt)) {
          el.style.setProperty("display", "none", "important");
          el.dataset.suppressedByGlobalNav = "1";
          const sig = `${el.tagName.toLowerCase()}#${el.id || "no-id"}.${String(el.className || "").trim().replace(/\s+/g, ".")}`;
          if (!suppressedLegacyPills.includes(sig)) {
            suppressedLegacyPills.push(sig);
            console.log("[GLOBAL NAV] Suppressed legacy top-left pill:", sig);
          }
        }
      }
    }
    if (window.__GLOBAL_NAV_DIAGNOSTICS) {
      window.__GLOBAL_NAV_DIAGNOSTICS.suppressedLegacyPills = suppressedLegacyPills;
    }
  }
  suppressLegacyTopLeftPills();
  const legacyMo = new MutationObserver(() => suppressLegacyTopLeftPills());
  legacyMo.observe(document.body, { childList: true, subtree: false });
  setTimeout(suppressLegacyTopLeftPills, 250);
  setTimeout(suppressLegacyTopLeftPills, 1000);
  // === [END: LEGACY_TOP_LEFT_PILL_SUPPRESSOR] ===

  window.__setGlobalNavPath = (id) => renderBreadcrumbs(id, true);
  console.log('[GLOBAL NAV REV 12.88] Top Navigation Bar initialized.');
}
