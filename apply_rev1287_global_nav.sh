#!/usr/bin/env bash
set -euo pipefail

echo "=== Applying Globes REV 12.87: Global Hierarchical Navigation Bar ==="

# ----------------------------------------------------------------------------
# 1. Create modular global_nav_menu_engine.js
# ----------------------------------------------------------------------------
cat << 'EOF_JS' > global_nav_menu_engine.js
// ============================================================================
// GLOBES REV 12.87 — GLOBAL HIERARCHICAL TOP NAVIGATION BAR ENGINE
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
      <span class="gnb-rev-pill">REV 12.87</span>
    </div>
  `;
  document.body.prepend(bar);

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

  window.__setGlobalNavPath = (id) => renderBreadcrumbs(id, true);
  console.log('[GLOBAL NAV REV 12.87] Top Navigation Bar initialized.');
}
EOF_JS

# ----------------------------------------------------------------------------
# 2. Patch index.html (REV 12.87 + Global Top Nav Bar CSS + layout offsets)
# ----------------------------------------------------------------------------
node -e '
const fs = require("fs");
let html = fs.readFileSync("index.html", "utf8");

// Bump GUI revision pill
html = html.replace(/REV 12\.86/g, "REV 12.87");

const cssBlock = `
/* === [START: GLOBAL_NAV_BAR_REV1287_CSS] === */
    :root { --gnb-height: 30px; }
    #global-nav-bar {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      height: var(--gnb-height);
      z-index: 90;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 10px;
      background: rgba(7, 12, 24, 0.94);
      backdrop-filter: blur(14px);
      border-bottom: 1px solid rgba(56, 189, 248, 0.38);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.55);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .gnb-crumbs {
      display: flex;
      align-items: center;
      gap: 4px;
      height: 100%;
    }
    .gnb-sep {
      color: #64748b;
      font-size: 10px;
      user-select: none;
    }
    .gnb-item {
      position: relative;
      display: flex;
      align-items: center;
      height: 100%;
    }
    .gnb-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 21px;
      padding: 0 8px;
      border-radius: 6px;
      border: 1px solid rgba(148, 163, 184, 0.34);
      background: rgba(30, 41, 59, 0.78);
      color: #e2e8f0;
      font: 700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
    }
    .gnb-pill:hover,
    .gnb-item.gnb-open > .gnb-pill {
      background: rgba(56, 189, 248, 0.24);
      border-color: #38bdf8;
      color: #ffffff;
    }
    .gnb-pill.gnb-pill-active {
      background: rgba(56, 189, 248, 0.28);
      border-color: #38bdf8;
      color: #fde047;
    }
    .gnb-caret {
      font-size: 9px;
      color: #7dd3fc;
      margin-left: 1px;
    }
    .gnb-dropdown {
      position: absolute;
      top: calc(100% + 1px);
      left: 0;
      min-width: 220px;
      max-height: 68vh;
      overflow-y: auto;
      display: none;
      flex-direction: column;
      gap: 2px;
      padding: 5px;
      background: rgba(9, 15, 29, 0.98);
      backdrop-filter: blur(16px);
      border: 1px solid rgba(56, 189, 248, 0.55);
      border-radius: 8px;
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.82);
      z-index: 95;
    }
    .gnb-item.gnb-open > .gnb-dropdown {
      display: flex;
    }
    .gnb-dd-header {
      font-size: 8.2px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #7dd3fc;
      padding: 4px 6px 2px;
      border-top: 1px solid rgba(148, 163, 184, 0.16);
      margin-top: 2px;
    }
    .gnb-dd-header:first-child {
      border-top: none;
      margin-top: 0;
    }
    .gnb-dd-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
      padding: 4.5px 7px;
      border-radius: 5px;
      border: 1px solid transparent;
      background: transparent;
      color: #f1f5f9;
      font: 700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      cursor: pointer;
      text-align: left;
      white-space: nowrap;
    }
    .gnb-dd-row:hover {
      background: rgba(56, 189, 248, 0.22);
      border-color: rgba(56, 189, 248, 0.45);
      color: #fde047;
    }
    .gnb-dd-left { display: flex; align-items: center; gap: 6px; }
    .gnb-dd-right { font-size: 8.6px; color: #94a3b8; font-weight: 600; }
    .gnb-right { display: flex; align-items: center; gap: 6px; }
    .gnb-meta-pill {
      font-size: 8.8px;
      color: #a7f3d0;
      padding: 1px 6px;
      border-radius: 4px;
      background: rgba(16, 185, 129, 0.16);
      border: 1px solid rgba(16, 185, 129, 0.4);
    }
    .gnb-rev-pill {
      font-size: 9px;
      font-weight: 800;
      color: #7dd3fc;
      padding: 1px 6px;
      border-radius: 4px;
      background: rgba(56, 189, 248, 0.2);
      border: 1px solid #38bdf8;
    }
    /* Reserve dedicated top navigation bar space across all views */
    .hud-panel { top: 38px !important; max-height: calc(100vh - 46px) !important; }
    #space-nav-bar { top: 38px !important; }
    #lunar-context-bar { top: 38px !important; }
    #active-data-ledger { top: 38px !important; }
    #enso-status-card { top: 38px !important; }
    #solar-system-panel { top: 38px !important; max-height: calc(100vh - 48px) !important; }
    body:not([data-ui-context="EARTH"]) #solar-system-panel { top: 82px !important; }
    #saturn-imaged-moons-bar { top: 80px !important; }
/* === [END: GLOBAL_NAV_BAR_REV1287_CSS] === */
`;

if (html.includes("/* === [START: GLOBAL_NAV_BAR_REV1287_CSS] === */")) {
  html = html.replace(/\/\* === \[START: GLOBAL_NAV_BAR_REV1287_CSS\] === \*\/[\s\S]*?\/\* === \[END: GLOBAL_NAV_BAR_REV1287_CSS\] === \*\//, cssBlock.trim());
} else {
  html = html.replace("</style>", cssBlock + "\n  </style>");
}

fs.writeFileSync("index.html", html, "utf8");
console.log("[OK] Updated index.html to REV 12.87");
'

# ----------------------------------------------------------------------------
# 3. Patch renderer.js (import & initialize global_nav_menu_engine.js)
# ----------------------------------------------------------------------------
node -e '
const fs = require("fs");
let js = fs.readFileSync("renderer.js", "utf8");

if (!js.includes("global_nav_menu_engine.js")) {
  js = js.replace(
    "// === [END: IMPORTS] ===",
    "import { initGlobalNavMenuEngine } from '\''./global_nav_menu_engine.js'\'';\n// === [END: IMPORTS] ==="
  );
}

if (!js.includes("initGlobalNavMenuEngine()")) {
  js = js.replace(
    "try { initUiShellEngine(); } catch (_e) { console.error('\''[INIT GUARD]'\'', '\''initUiShellEngine'\'', _e); }",
    "try { initUiShellEngine(); } catch (_e) { console.error('\''[INIT GUARD]'\'', '\''initUiShellEngine'\'', _e); }\ntry { initGlobalNavMenuEngine(); } catch (_e) { console.error('\''[INIT GUARD]'\'', '\''initGlobalNavMenuEngine'\'', _e); }"
  );
}

fs.writeFileSync("renderer.js", js, "utf8");
console.log("[OK] Updated renderer.js with initGlobalNavMenuEngine()");
'

# ----------------------------------------------------------------------------
# 4. Syntax verification
# ----------------------------------------------------------------------------
node --check global_nav_menu_engine.js
node --check renderer.js
echo "[OK] Syntax checks passed."

# ----------------------------------------------------------------------------
# 5. Auto-sync CDATA blocks in Globe XML Prompt.xml (if present in cwd)
# ----------------------------------------------------------------------------
if [ -f "Globe XML Prompt.xml" ]; then
  node -e '
  const fs = require("fs");
  let xml = fs.readFileSync("Globe XML Prompt.xml", "utf8");
  const idxHtml = fs.readFileSync("index.html", "utf8");
  const renJs = fs.readFileSync("renderer.js", "utf8");

  function replaceCdata(srcXml, filePath, content) {
    const re = new RegExp(`(<file\\s+path="${filePath}"[^>]*>\\s*<!\\[CDATA\\[)[\\s\\S]*?(\\]\\]>\\s*</file>)`);
    if (re.test(srcXml)) {
      return srcXml.replace(re, (_, p1, p2) => `${p1}\n${content}\n      ${p2}`);
    }
    return srcXml;
  }

  xml = replaceCdata(xml, "index.html", idxHtml);
  xml = replaceCdata(xml, "renderer.js", renJs);
  fs.writeFileSync("Globe XML Prompt.xml", xml, "utf8");
  console.log("[OK] Synced index.html and renderer.js CDATA blocks in Globe XML Prompt.xml");
  '
fi

echo "=== REV 12.87 Complete! Launch Globes to test the Top Navigation Bar. ==="
