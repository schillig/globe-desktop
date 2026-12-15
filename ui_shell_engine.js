/**
 * @file ui_shell_engine.js
 * @module ModularUiShellEngine
 * @description
 * Modular UI Shell Engine (`#ui-shell-topbar`, `#ui-shell-rail`, `#ui-shell-drawer`).
 *
 * Architectural Overview:
 * 1. Top Command Bar (`#ui-shell-topbar`):
 *    - Sits directly beneath `#global-nav-bar` (`top: calc(var(--gnb-offset, 0px) + 6px)`).
 *    - Renders context-aware planetary/lunar/time controls (`#uis-context-slot`), unified
 *      registry search (`#uis-search-input`), Save/Reset/Center actions, global Labels toggle,
 *      and live FPS/Revision readouts.
 * 2. Left Icon Rail (`#ui-shell-rail`) & Modular Drawer (`#ui-shell-drawer`):
 *    - Displays category tabs for the active celestial body (`earth-map`, `earth-wx`, `earth-rf-hf`,
 *      `earth-rf-vhf`, `earth-census`, `earth-scanner`, or `🪐` Solar System objects).
 *    - Reversibly portals live DOM widgets (`.search-wrapper`, `.location-bar-wrap`, `.slider-row`,
 *      `.scanner-box`) from the hidden backing `.hud-panel` into `#ui-shell-drawer` with zero
 *      WebGL render-loop overhead.
 */

let shellInitialized = false;
const shellEnabled = true;
let activeSectionId = null;
let hudSyncTimer = null;

const activePortals = [];

function portalNodeInto(node, targetContainer) {
  if (!node || !targetContainer || !node.parentNode) return false;
  const placeholder = document.createComment('uis-portal-anchor');
  node.parentNode.insertBefore(placeholder, node);
  targetContainer.appendChild(node);
  activePortals.push({ node, placeholder });
  return true;
}

function restoreAllPortals() {
  while (activePortals.length > 0) {
    const { node, placeholder } = activePortals.pop();
    try {
      if (placeholder && placeholder.parentNode) {
        placeholder.parentNode.insertBefore(node, placeholder);
        placeholder.parentNode.removeChild(placeholder);
      }
    } catch (_e) {}
  }
}

function injectShellStyles() {
  if (document.getElementById('globes-ui-shell-v2-css')) return;
  const style = document.createElement('style');
  style.id = 'globes-ui-shell-v2-css';
  style.textContent = `
    body.ui-shell-v2-active .hud-panel,
    body.ui-shell-v2-active #space-nav-bar,
    body.ui-shell-v2-active #lunar-context-bar {
      display: none !important;
    }

    /* Keep Saturn Cassini-imaged moons bar clear of Top Bar & Left Rail */
    body.ui-shell-v2-active #saturn-imaged-moons-bar {
      top: var(--uis-below-topbar, 86px) !important;
      left: 58px !important;
    }

    /* Universal Bottom Command Bar — docked at the very bottom on all views */
    #ui-shell-topbar {
      position: fixed;
      bottom: 6px; top: auto; left: 8px; right: 8px;
      min-height: 36px;
      z-index: 55;
      display: none;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 4px 10px;
      background: rgba(9, 15, 29, 0.94);
      backdrop-filter: blur(14px);
      border: 1px solid rgba(56, 189, 248, 0.45);
      border-radius: 10px;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10px;
      color: #f8fafc;
    }
    body.ui-shell-v2-active #ui-shell-topbar { display: flex; }

    .uis-group { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; min-width: 0; }

    .uis-divider {
      width: 1px; height: 18px;
      background: rgba(148, 163, 184, 0.28);
      margin: 0 2px;
      flex-shrink: 0;
    }

    .uis-readout {
      padding: 2px 6px;
      border-radius: 5px;
      background: rgba(15, 23, 42, 0.85);
      border: 1px solid rgba(250, 204, 21, 0.35);
      color: #fde68a;
      font-size: 9.4px;
      font-weight: 700;
      white-space: nowrap;
    }

    .uis-search-wrap { position: relative; width: 205px; flex-shrink: 1; }
    #uis-search-input {
      width: 100%; padding: 3.5px 8px; border-radius: 6px;
      border: 1px solid rgba(56, 189, 248, 0.38);
      background: rgba(5, 8, 17, 0.9); color: #f8fafc; font-size: 10px; outline: none;
    }
    #uis-search-results {
      position: absolute; bottom: calc(100% + 4px); top: auto; left: 0; right: 0;
      max-height: 300px; overflow-y: auto;
      background: rgba(9, 15, 29, 0.98);
      border: 1px solid rgba(56, 189, 248, 0.55);
      border-radius: 8px; box-shadow: 0 14px 32px rgba(0, 0, 0, 0.8);
      display: none; z-index: 70;
    }
    .uis-search-item {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding: 6px 8px; cursor: pointer;
      border-bottom: 1px solid rgba(255, 255, 255, 0.06); font-size: 10.2px;
    }
    .uis-search-item:hover { background: rgba(56, 189, 248, 0.22); }
    .uis-search-tag {
      font-size: 8.4px; padding: 1px 5px; border-radius: 4px;
      background: rgba(148, 163, 184, 0.18); color: #94a3b8; text-transform: uppercase;
    }

    .uis-btn {
      padding: 3px 7px; border-radius: 6px;
      border: 1px solid rgba(148, 163, 184, 0.32);
      background: rgba(30, 41, 59, 0.78); color: #e2e8f0;
      font: 700 9.4px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      cursor: pointer; white-space: nowrap; flex-shrink: 0;
    }
    .uis-btn:hover { border-color: #38bdf8; color: #ffffff; }
    .uis-btn.active { background: rgba(16, 185, 129, 0.26); border-color: #10b981; color: #a7f3d0; }
    .uis-pill {
      padding: 2px 5px; border-radius: 5px;
      background: rgba(56, 189, 248, 0.18); border: 1px solid rgba(56, 189, 248, 0.5);
      color: #7dd3fc; font-size: 9.2px; white-space: nowrap; flex-shrink: 0;
      font-variant-numeric: tabular-nums;
    }
    #uis-fps-pill {
      display: inline-block;
      width: 78px;
      text-align: center;
      overflow: hidden;
      box-sizing: border-box;
    }

    /* Left Icon Rail */
    #ui-shell-rail {
      position: fixed; top: var(--uis-below-topbar, 86px); left: 8px; width: 44px; z-index: 54;
      display: none; flex-direction: column; align-items: center; gap: 6px;
      padding: 6px 4px; background: rgba(9, 15, 29, 0.92); backdrop-filter: blur(14px);
      border: 1px solid rgba(56, 189, 248, 0.4); border-radius: 10px;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65);
    }
    body.ui-shell-v2-active #ui-shell-rail { display: flex; }
    .uis-rail-btn {
      width: 34px; height: 34px; border-radius: 8px;
      border: 1px solid rgba(148, 163, 184, 0.24);
      background: rgba(30, 41, 59, 0.7); color: #e2e8f0; font-size: 15px;
      cursor: pointer; display: flex; align-items: center; justify-content: center;
      transition: all 0.14s ease;
    }
    .uis-rail-btn:hover { border-color: #38bdf8; background: rgba(56, 189, 248, 0.2); }
    .uis-rail-btn.active {
      border-color: #fde047; background: rgba(56, 189, 248, 0.32);
      box-shadow: 0 0 10px rgba(56, 189, 248, 0.45);
    }

    /* Modular Left Drawer */
    #ui-shell-drawer {
      position: fixed; top: var(--uis-below-topbar, 86px); left: 58px;
      width: 396px; max-height: calc(100vh - var(--uis-below-topbar, 40px) - 56px);
      z-index: 53; display: none; flex-direction: column;
      background: rgba(9, 15, 29, 0.95); backdrop-filter: blur(16px);
      border: 1px solid rgba(56, 189, 248, 0.48); border-radius: 12px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.78);
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
    }
    #ui-shell-drawer.wide { width: 454px; }
    body.ui-shell-v2-active #ui-shell-drawer.open { display: flex; }

    .uis-drawer-hdr {
      display: flex; align-items: center; justify-content: space-between;
      padding: 8px 12px; background: rgba(15, 23, 42, 0.94);
      border-bottom: 1px solid rgba(148, 163, 184, 0.22);
      font: 800 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      color: #7dd3fc;
    }
    .uis-drawer-scroll {
      padding: 10px;
      overflow-y: auto;
      overflow-x: hidden;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .uis-subhdr {
      font: 700 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #94a3b8;
      margin-bottom: 5px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .uis-card {
      background: rgba(5, 8, 17, 0.62);
      border: 1px solid rgba(148, 163, 184, 0.22);
      border-radius: 8px;
      padding: 8px;
    }
    .uis-basemap-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; }
    .uis-layer-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
    .uis-layer-btn {
      padding: 6.5px 8px; border-radius: 7px;
      border: 1px solid rgba(148, 163, 184, 0.25);
      background: rgba(30, 41, 59, 0.72); color: #f1f5f9;
      font-size: 10.8px; font-weight: 600; text-align: left;
      cursor: pointer; display: flex; align-items: center; gap: 6px;
      min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .uis-layer-btn:hover { border-color: #38bdf8; background: rgba(56, 189, 248, 0.2); }
    .uis-layer-btn.active { border-color: #10b981; background: rgba(16, 185, 129, 0.28); color: #a7f3d0; }

    #ui-shell-drawer .search-wrapper { margin-bottom: 6px; }
    #ui-shell-drawer .location-bar-wrap { margin-bottom: 0 !important; flex-wrap: wrap; }
    #ui-shell-drawer .scanner-box { margin-bottom: 0; border-color: rgba(236, 72, 153, 0.45); }
    #ui-shell-drawer .scanner-table-wrap { max-height: calc(100vh - 245px); }

    body.ui-shell-v2-active #enso-status-card { top: var(--uis-below-topbar, 86px) !important; }
    body.ui-shell-v2-active #active-data-ledger { top: var(--uis-below-topbar, 86px); }
  `;
  document.head.appendChild(style);
}

function getCurrentContext() {
  return String(document.body?.dataset?.uiContext || 'OVERVIEW_250AU').toUpperCase();
}

function getContextObjectId(ctx) {
  const map = {
    OVERVIEW_250AU: 'overview_250au',
    SUN: 'sun', MERCURY: 'mercury', VENUS: 'venus', EARTH: 'earth',
    MOON: 'moon', MARS: 'mars', CERES: 'ceres', JUPITER: 'jupiter',
    SATURN: 'saturn', URANUS: 'uranus', NEPTUNE: 'neptune'
  };
  return map[ctx] || 'overview_250au';
}

function makeBridgedButton(legacyId, fallbackLabel, styleOverrides = null) {
  const legacyBtn = document.getElementById(legacyId);
  const b = document.createElement('button');
  b.className = 'uis-btn';
  if (legacyBtn) {
    const isAct = legacyBtn.classList.contains('active') || legacyBtn.classList.contains('am-active');
    if (isAct) b.classList.add('active');
    b.textContent = legacyBtn.textContent.trim() || fallbackLabel;
    b.title = legacyBtn.title || fallbackLabel;
  } else {
    b.textContent = fallbackLabel;
  }
  if (styleOverrides) Object.assign(b.style, styleOverrides);
  b.onclick = () => {
    const target = document.getElementById(legacyId);
    if (target) target.click();
    setTimeout(renderTopBar, 100);
  };
  return b;
}

function renderTopBar() {
  const reg = window.__GLOBES_REGISTRY;
  const bar = document.getElementById('ui-shell-topbar');
  if (!bar || !reg) return;

  const ctx = getCurrentContext();
  const curObjId = getContextObjectId(ctx);

  // Context-Aware Left/Center Slot (Space / Lunar / Earth / Time Controls)
  const ctxSlot = bar.querySelector('#uis-context-slot');
  if (ctxSlot) {
    ctxSlot.innerHTML = '';
    const obj = reg.getObject(curObjId);

    // Body-specific map/moon buttons from Registry
    if (obj && Array.isArray(obj.contextControls)) {
      for (const ctrl of obj.contextControls) {
        if (ctrl.buttonId) {
          ctxSlot.appendChild(makeBridgedButton(ctrl.buttonId, ctrl.label));
        }
      }
    }

    if (ctx === 'MOON') {
      const phaseEl = document.getElementById('lunar-phase-readout');
      const distEl = document.getElementById('lunar-dist-readout');
      const readout = document.createElement('span');
      readout.id = 'uis-lunar-readout';
      readout.className = 'uis-readout';
      readout.textContent = `${phaseEl?.textContent?.trim() || '🌕 Moon'} • ${distEl?.textContent?.trim() || ''}`;
      ctxSlot.appendChild(readout);
      ctxSlot.appendChild(makeBridgedButton('btn-lunar-orbit-ring', 'Orbit Line'));
    } else if (ctx !== 'EARTH') {
      ctxSlot.appendChild(makeBridgedButton('btn-space-scale-mode', 'Scale'));
      ctxSlot.appendChild(makeBridgedButton('btn-space-orbits', 'Orbits'));
      if (ctx !== 'SUN') {
        ctxSlot.appendChild(makeBridgedButton('btn-space-lighting', '☀️ Lit'));
      }
      if (ctx === 'OVERVIEW_250AU' || ctx === 'SPACE_BODY') {
        ctxSlot.appendChild(makeBridgedButton('btn-space-belts', 'Belts/Helio'));
      }

      // Unified Time Simulation Strip
      const div = document.createElement('span');
      div.className = 'uis-divider';
      ctxSlot.appendChild(div);

      ctxSlot.appendChild(makeBridgedButton('btn-space-time-now', 'Now'));
      ctxSlot.appendChild(makeBridgedButton('btn-space-time-2031', '2031'));
      ctxSlot.appendChild(makeBridgedButton('btn-space-time-2036', '2036', { borderColor: '#4ade80', color: '#bbf7d0' }));
      ctxSlot.appendChild(makeBridgedButton('btn-space-time-play', '⏸'));
      ctxSlot.appendChild(makeBridgedButton('btn-space-time-speed', '1×'));

      const timeReadout = document.createElement('span');
      timeReadout.id = 'uis-space-time-readout';
      timeReadout.className = 'uis-readout';
      timeReadout.textContent = document.getElementById('space-time-readout')?.textContent?.trim() || 'LIVE';
      ctxSlot.appendChild(timeReadout);
    }

    // Quick View Jumpers
    if (ctx !== 'OVERVIEW_250AU' || ctx !== 'EARTH') {
      const div2 = document.createElement('span');
      div2.className = 'uis-divider';
      ctxSlot.appendChild(div2);
    }

    if (ctx !== 'OVERVIEW_250AU') {
      const b250 = document.createElement('button');
      b250.className = 'uis-btn';
      b250.style.borderColor = '#4ade80';
      b250.style.color = '#bbf7d0';
      b250.textContent = '🔭 250 AU';
      b250.onclick = () => reg.getObject('overview_250au')?.focusHandler?.();
      ctxSlot.appendChild(b250);
    }
    if (ctx !== 'EARTH') {
      const bEarth = document.createElement('button');
      bEarth.className = 'uis-btn';
      bEarth.style.borderColor = '#38bdf8';
      bEarth.style.color = '#bae6fd';
      bEarth.textContent = '🌍 Earth';
      bEarth.onclick = () => reg.getObject('earth')?.focusHandler?.();
      ctxSlot.appendChild(bEarth);
    }
  }

  syncLiveReadouts();
  requestAnimationFrame(syncTopLayoutMetrics);
}

function syncLiveReadouts() {
  const bar = document.getElementById('ui-shell-topbar');
  if (!bar) return;

  const revPill = bar.querySelector('#uis-rev-pill');
  const legacyRev = document.getElementById('gui-version-pill');
  if (revPill && legacyRev) revPill.textContent = legacyRev.textContent.trim();

  const fpsPill = bar.querySelector('#uis-fps-pill');
  const legacyFps = document.getElementById('fps-counter');
  if (fpsPill && legacyFps) fpsPill.textContent = legacyFps.textContent.trim();

  const tReadout = bar.querySelector('#uis-space-time-readout');
  const legacyTime = document.getElementById('space-time-readout');
  if (tReadout && legacyTime) tReadout.textContent = legacyTime.textContent.trim() || 'LIVE';

  const lReadout = bar.querySelector('#uis-lunar-readout');
  if (lReadout) {
    const p = document.getElementById('lunar-phase-readout')?.textContent?.trim() || '';
    const d = document.getElementById('lunar-dist-readout')?.textContent?.trim() || '';
    if (p || d) lReadout.textContent = `${p}${p && d ? ' • ' : ''}${d}`;
  }

  const lblBtn = bar.querySelector('#uis-btn-labels');
  const legacyLbl = document.querySelector('[data-global-labels-btn="1"]');
  if (lblBtn && legacyLbl) {
    const isOn = legacyLbl.classList.contains('btn-labels-on');
    lblBtn.classList.toggle('active', isOn);
    lblBtn.textContent = isOn ? '🏷️ On' : '🏷️ Off';
  }
}

function buildEarthMapTabContent(scrollWrap, layers) {
  const searchCard = document.createElement('div');
  searchCard.className = 'uis-card';
  const sHdr = document.createElement('div');
  sHdr.className = 'uis-subhdr';
  sHdr.innerHTML = '<span>🔎 Station, City &amp; US Address Search</span>';
  searchCard.appendChild(sHdr);

  const searchWrap = document.querySelector('.hud-panel .search-wrapper');
  const locWrap = document.querySelector('.hud-panel .location-bar-wrap');
  if (searchWrap) portalNodeInto(searchWrap, searchCard);
  if (locWrap) portalNodeInto(locWrap, searchCard);
  scrollWrap.appendChild(searchCard);

  const bmCard = document.createElement('div');
  bmCard.className = 'uis-card';
  const bmHdr = document.createElement('div');
  bmHdr.className = 'uis-subhdr';
  bmHdr.innerHTML = '<span>🗺️ Base Map Tiles</span>';
  bmCard.appendChild(bmHdr);

  const bmGrid = document.createElement('div');
  bmGrid.className = 'uis-basemap-grid';
  const baseMaps = [
    ['btn-map-osm', '🗺️ OSM Street'],
    ['btn-map-sat', '🛰️ Satellite'],
    ['btn-map-topo', '⛰️ OpenTopo'],
    ['btn-map-usgs', '🇺🇸 USGS Topo'],
    ['btn-map-night', '🌃 Night Lights']
  ];
  for (const [id, label] of baseMaps) {
    const legacy = document.getElementById(id);
    const b = document.createElement('button');
    b.className = 'uis-layer-btn' + (legacy && legacy.classList.contains('active') ? ' active' : '');
    b.textContent = label;
    b.onclick = () => {
      legacy?.click();
      setTimeout(renderRailAndDrawer, 80);
    };
    bmGrid.appendChild(b);
  }
  bmCard.appendChild(bmGrid);
  scrollWrap.appendChild(bmCard);

  const zoomRow = document.querySelector('.hud-panel .control-box .slider-row');
  if (zoomRow) {
    const zCard = document.createElement('div');
    zCard.className = 'uis-card';
    const zHdr = document.createElement('div');
    zHdr.className = 'uis-subhdr';
    zHdr.innerHTML = '<span>🔭 Camera Altitude &amp; Tile Zoom</span>';
    zCard.appendChild(zHdr);
    portalNodeInto(zoomRow, zCard);
    scrollWrap.appendChild(zCard);
  }

  const ovCard = document.createElement('div');
  ovCard.className = 'uis-card';
  const ovHdr = document.createElement('div');
  ovHdr.className = 'uis-subhdr';
  ovHdr.innerHTML = `<span>🧭 Map Overlays (${layers.length})</span>`;
  ovCard.appendChild(ovHdr);
  const grid = document.createElement('div');
  grid.className = 'uis-layer-grid';
  for (const layer of layers) {
    const btn = document.createElement('button');
    btn.className = 'uis-layer-btn' + (layer.isActive() ? ' active' : '');
    btn.title = layer.label;
    btn.innerHTML = `<span>${layer.icon}</span><span style="overflow:hidden;text-overflow:ellipsis;">${layer.label}</span>`;
    btn.onclick = () => {
      layer.toggle();
      setTimeout(renderRailAndDrawer, 80);
    };
    grid.appendChild(btn);
  }
  ovCard.appendChild(grid);
  scrollWrap.appendChild(ovCard);

  const bmPanel = document.getElementById('bookmarks-manager-panel');
  if (bmPanel) {
    const bmCard = document.createElement('div');
    bmCard.className = 'uis-card';
    portalNodeInto(bmPanel, bmCard);
    scrollWrap.appendChild(bmCard);
  }
  const kmlPanel = document.getElementById('kml-kmz-panel');
  if (kmlPanel) {
    const kmlCard = document.createElement('div');
    kmlCard.className = 'uis-card';
    portalNodeInto(kmlPanel, kmlCard);
    scrollWrap.appendChild(kmlCard);
    window.__KML_KMZ_ENGINE?.refreshTimeUi?.();
  }
}

function buildEarthScannerTabContent(scrollWrap) {
  const capBanner = document.getElementById('cap-warning-banner');
  const scannerBox = document.querySelector('.hud-panel .scanner-box');
  const scannerHeader = document.getElementById('scanner-header-title')?.closest('.section-label');

  if (capBanner) portalNodeInto(capBanner, scrollWrap);
  if (scannerHeader) portalNodeInto(scannerHeader, scrollWrap);
  if (scannerBox) portalNodeInto(scannerBox, scrollWrap);
}

function renderRailAndDrawer() {
  const reg = window.__GLOBES_REGISTRY;
  const rail = document.getElementById('ui-shell-rail');
  const drawer = document.getElementById('ui-shell-drawer');
  if (!rail || !drawer || !reg) return;

  restoreAllPortals();

  const ctx = getCurrentContext();
  const sections = reg.getSections(ctx);
  rail.innerHTML = '';

  if (sections.length === 0) {
    rail.style.display = 'none';
    activeSectionId = null;
    drawer.classList.remove('open', 'wide');
    return;
  }
  rail.style.display = '';

  for (const sec of sections) {
    const btn = document.createElement('button');
    btn.className = 'uis-rail-btn' + (activeSectionId === sec.id ? ' active' : '');
    btn.title = sec.label;
    btn.textContent = sec.icon;
    btn.onclick = () => {
      activeSectionId = activeSectionId === sec.id ? null : sec.id;
      console.info(`[UI SHELL] Drawer section -> ${activeSectionId || 'CLOSED'} (context=${ctx})`);
      renderRailAndDrawer();
    };
    rail.appendChild(btn);
  }

  if (!activeSectionId || !sections.some((s) => s.id === activeSectionId)) {
    drawer.classList.remove('open', 'wide');
    return;
  }

  const secObj = sections.find((s) => s.id === activeSectionId);
  const layers = reg.getLayersByCategory(ctx, activeSectionId);
  const scrollWrap = drawer.querySelector('#uis-drawer-scroll');
  scrollWrap.innerHTML = '';

  drawer.classList.toggle('wide', activeSectionId === 'earth-scanner');

  if (activeSectionId === 'earth-map') {
    drawer.querySelector('#uis-drawer-title').textContent = '🗺️ EARTH MAP, SEARCH & TILES';
    buildEarthMapTabContent(scrollWrap, layers);
  } else if (activeSectionId === 'earth-scanner') {
    drawer.querySelector('#uis-drawer-title').textContent = '🔍 LIVE FREQUENCY SCANNER';
    buildEarthScannerTabContent(scrollWrap);
  } else {
    drawer.querySelector('#uis-drawer-title').textContent = `${secObj.icon} ${secObj.label.toUpperCase()} (${layers.length})`;
    const grid = document.createElement('div');
    grid.className = 'uis-layer-grid';
    for (const layer of layers) {
      const btn = document.createElement('button');
      btn.className = 'uis-layer-btn' + (layer.isActive() ? ' active' : '');
      btn.title = layer.label;
      btn.innerHTML = `<span>${layer.icon}</span><span style="overflow:hidden;text-overflow:ellipsis;">${layer.label}</span>`;
      btn.onclick = () => {
        layer.toggle();
        setTimeout(renderRailAndDrawer, 80);
      };
      grid.appendChild(btn);
    }
    scrollWrap.appendChild(grid);

    if (activeSectionId === 'earth-wx') {
      const snowPanel = document.getElementById('nws-snowfall-controls-panel');
      if (snowPanel) {
        const snowCard = document.createElement('div');
        snowCard.className = 'uis-card';
        portalNodeInto(snowPanel, snowCard);
        scrollWrap.appendChild(snowCard);
      }

      const saved = (() => {
        try { return JSON.parse(localStorage.getItem('globes_wx_opacities_v1') || '{}'); }
        catch { return {}; }
      })();
      const curRadar = typeof window.__getRadarOpacities === 'function' ? window.__getRadarOpacities() : { nexrad: 0.72, global: 0.72 };
      const curCloud = typeof window.__getCloudOpacity === 'function' ? window.__getCloudOpacity() : 0.72;
      const curGoesEast = typeof window.__getGoesOpacity === 'function' ? window.__getGoesOpacity('east') : 0.85;
      const curGoesWest = typeof window.__getGoesOpacity === 'function' ? window.__getGoesOpacity('west') : 0.85;
      const curSnow = typeof window.__getSnowfallOpacity === 'function' ? window.__getSnowfallOpacity() : 0.78;
      const initNexrad = Math.round((saved.nexrad ?? curRadar.nexrad ?? 0.72) * 100);
      const initGlobal = Math.round((saved.global ?? curRadar.global ?? 0.72) * 100);
      const initCloud  = Math.round((saved.cloud  ?? curCloud ?? 0.72) * 100);
      const initGoesEast = Math.round((saved.goes_east ?? curGoesEast ?? 0.85) * 100);
      const initGoesWest = Math.round((saved.goes_west ?? curGoesWest ?? 0.85) * 100);
      const initSnowfall = Math.round((saved.snowfall ?? curSnow ?? 0.78) * 100);

      const box = document.createElement('div');
      box.style.cssText = 'margin-top:8px; padding:8px 10px; border-radius:8px; background:rgba(15,23,42,0.72); border:1px solid rgba(56,189,248,0.28); display:flex; flex-direction:column; gap:7px;';
      box.innerHTML = `<div style="font-size:9.5px; font-weight:800; letter-spacing:0.6px; color:#7dd3fc;">LAYER OPACITY</div>`;

      const sliders = [
        { id: 'slider-nexrad-opacity',       label: '🌧️ US NEXRAD Radar',  accent: '#10b981', val: initNexrad,   key: 'nexrad',    fn: (v) => window.__setNexradOpacity?.(v) },
        { id: 'slider-global-radar-opacity', label: '🌐 Global Radar',     accent: '#38bdf8', val: initGlobal,   key: 'global',    fn: (v) => window.__setGlobalRadarOpacity?.(v) },
        { id: 'slider-cloud-opacity',        label: '☁️ 4K Live Clouds',   accent: '#e2e8f0', val: initCloud,    key: 'cloud',     fn: (v) => window.__setCloudOpacity?.(v) },
        { id: 'slider-goes-east-opacity',    label: '🛰️ GOES-East (ABI)',  accent: '#38bdf8', val: initGoesEast, key: 'goes_east', fn: (v) => window.__setGoesOpacity?.('east', v) },
        { id: 'slider-goes-west-opacity',    label: '🛰️ GOES-West (ABI)',  accent: '#22d3ee', val: initGoesWest, key: 'goes_west', fn: (v) => window.__setGoesOpacity?.('west', v) },
        { id: 'slider-snowfall-opacity',     label: '❄️ NWS Snowfall (in)', accent: '#7dd3fc', val: initSnowfall, key: 'snowfall',  fn: (v) => window.__setSnowfallOpacity?.(v) }
      ];

      for (const s of sliders) {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:10.5px; color:#e2e8f0;';
        const lbl = document.createElement('span');
        lbl.style.cssText = 'min-width:128px; white-space:nowrap;';
        lbl.textContent = s.label;
        const inp = document.createElement('input');
        inp.type = 'range';
        inp.id = s.id;
        inp.min = '10';
        inp.max = '100';
        inp.value = String(s.val);
        inp.style.cssText = `flex:1; accent-color:${s.accent}; cursor:pointer;`;
        const readout = document.createElement('span');
        readout.style.cssText = 'min-width:34px; text-align:right; font-family:ui-monospace,monospace; font-size:10px; color:#94a3b8;';
        readout.textContent = `${s.val}%`;
        inp.addEventListener('input', () => {
          const pct = Number(inp.value);
          readout.textContent = `${pct}%`;
          s.fn(pct / 100);
          try {
            const cur = JSON.parse(localStorage.getItem('globes_wx_opacities_v1') || '{}');
            cur[s.key] = pct / 100;
            localStorage.setItem('globes_wx_opacities_v1', JSON.stringify(cur));
          } catch {}
        });
        row.append(lbl, inp, readout);
        box.appendChild(row);
      }

      // Airport METAR Density (1-5) synced with main HUD
      const densityLabels = ['', 'Minimal', 'Low', 'Balanced', 'High', 'Max'];
      const curDens = typeof window.__getAirportDensity === 'function' ? window.__getAirportDensity() : 3;
      const dRow = document.createElement('div');
      dRow.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:10.5px; color:#e2e8f0; border-top:1px solid rgba(148,163,184,0.18); padding-top:6px;';
      const dLbl = document.createElement('span');
      dLbl.style.cssText = 'min-width:128px; white-space:nowrap;';
      dLbl.textContent = '✈️ Airport METAR Density';
      const dInp = document.createElement('input');
      dInp.type = 'range';
      dInp.min = '1';
      dInp.max = '5';
      dInp.step = '1';
      dInp.value = String(curDens);
      dInp.style.cssText = 'flex:1; accent-color:#fbbf24; cursor:pointer;';
      const dOut = document.createElement('span');
      dOut.style.cssText = 'min-width:48px; text-align:right; font-family:ui-monospace,monospace; font-size:10px; color:#fde68a;';
      dOut.textContent = densityLabels[curDens] || 'Balanced';
      dInp.addEventListener('input', () => {
        const lvl = Number(dInp.value);
        dOut.textContent = densityLabels[lvl] || 'Balanced';
        window.__setAirportDensity?.(lvl);
      });
      dRow.append(dLbl, dInp, dOut);
      box.appendChild(dRow);

      // NWS Alert Intensity (10-100%) synced with main HUD
      const curNwsPct = Math.round((typeof window.__getNwsAlertIntensity === 'function' ? window.__getNwsAlertIntensity() : 0.55) * 100);
      const nRow = document.createElement('div');
      nRow.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:10.5px; color:#e2e8f0;';
      const nLbl = document.createElement('span');
      nLbl.style.cssText = 'min-width:128px; white-space:nowrap;';
      nLbl.textContent = '⚠️ NWS Alert Intensity';
      const nInp = document.createElement('input');
      nInp.type = 'range';
      nInp.min = '10';
      nInp.max = '100';
      nInp.step = '5';
      nInp.value = String(curNwsPct);
      nInp.style.cssText = 'flex:1; accent-color:#f59e0b; cursor:pointer;';
      const nOut = document.createElement('span');
      nOut.style.cssText = 'min-width:48px; text-align:right; font-family:ui-monospace,monospace; font-size:10px; color:#fde68a;';
      nOut.textContent = `${curNwsPct}%`;
      nInp.addEventListener('input', () => {
        const pct = Number(nInp.value);
        nOut.textContent = `${pct}%`;
        window.__setNwsAlertIntensity?.(pct);
      });
      nRow.append(nLbl, nInp, nOut);
      box.appendChild(nRow);

      scrollWrap.appendChild(box);
    }
  }

  drawer.classList.add('open');
}

function renderDrawerObjects() {
  const reg = window.__GLOBES_REGISTRY;
  const drawer = document.getElementById('ui-shell-drawer');
  if (!drawer || !reg) return;
  restoreAllPortals();
  drawer.classList.remove('wide');

  if (activeSectionId !== '__objects__') {
    drawer.classList.remove('open');
    return;
  }
  const objs = reg.getAllObjects().filter((o) => o.type !== 'moon');
  drawer.querySelector('#uis-drawer-title').textContent = `🪐 SOLAR SYSTEM & SPACECRAFT (${objs.length})`;
  const scrollWrap = drawer.querySelector('#uis-drawer-scroll');
  scrollWrap.innerHTML = '';
  const grid = document.createElement('div');
  grid.className = 'uis-layer-grid';
  for (const o of objs) {
    const btn = document.createElement('button');
    btn.className = 'uis-layer-btn';
    btn.innerHTML = `<span>${o.icon}</span><span style="overflow:hidden;text-overflow:ellipsis;">${o.name}</span>`;
    btn.onclick = () => {
      o.focusHandler?.();
      activeSectionId = null;
      drawer.classList.remove('open');
    };
    grid.appendChild(btn);
  }
  scrollWrap.appendChild(grid);
  drawer.classList.add('open');
}

function syncTopLayoutMetrics() {
  const gnb = document.getElementById('global-nav-bar');
  const hasGnb = Boolean(gnb && gnb.isConnected && window.getComputedStyle(gnb).display !== 'none');
  document.body.classList.toggle('has-global-nav-bar', hasGnb);

  const gnbH = hasGnb ? Math.ceil(gnb.getBoundingClientRect().height || 30) : 0;
  document.documentElement.style.setProperty('--gnb-offset', `${gnbH}px`);

  const topbar = document.getElementById('ui-shell-topbar');
  const belowTopbar = gnbH + 8;
  const barH = (topbar && topbar.isConnected) ? Math.ceil(topbar.getBoundingClientRect().height || 40) : 40;
  document.documentElement.style.setProperty('--uis-below-topbar', `${belowTopbar}px`);
  document.documentElement.style.setProperty('--uis-bottom-bar-offset', `${barH + 14}px`);
  if (typeof window.__syncActiveDataLedgerPosition === 'function') {
    window.__syncActiveDataLedgerPosition();
  }
}

function triggerGlobalAction(kind) {
  if (kind === 'save') {
    if (typeof window.__VIEW_STATE_MANAGER?.saveCurrentView === 'function') {
      window.__VIEW_STATE_MANAGER.saveCurrentView();
      return;
    }
    document.querySelector('[data-view-action="save"], [data-vsm-action="save"], #btn-vsm-save, #vsm-save-btn')?.click();
  } else if (kind === 'reset') {
    if (typeof window.__VIEW_STATE_MANAGER?.resetAllViews === 'function') {
      window.__VIEW_STATE_MANAGER.resetAllViews();
      return;
    }
    document.querySelector('[data-view-action="reset"], [data-vsm-action="reset"], #btn-vsm-reset, #btn-reset')?.click();
  } else if (kind === 'center') {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'g', code: 'KeyG', bubbles: true }));
  }
}

function buildShellDom() {
  const topbar = document.createElement('div');
  topbar.id = 'ui-shell-topbar';
  topbar.innerHTML = `
    <div class="uis-group" id="uis-context-slot"></div>
    <div class="uis-group">
      <div class="uis-search-wrap">
        <input id="uis-search-input" type="text" placeholder="Jump to body, probe, or layer..." autocomplete="off" />
        <div id="uis-search-results"></div>
      </div>
      <button class="uis-btn" id="uis-btn-gmaps" title="Open Google Maps centered on current Earth view">🗺️ Maps</button>
      <button class="uis-btn" id="uis-btn-save" title="Save Current View State">💾 Save</button>
      <button class="uis-btn" id="uis-btn-reset" title="Global Reset All Views">↺ Reset</button>
      <button class="uis-btn" id="uis-btn-center" title="Center Active Object (G)">🎯</button>
      <button class="uis-btn" id="uis-btn-labels" title="Toggle Global Labels (L)">🏷️ On</button>
      <span class="uis-pill" id="uis-fps-pill">60 FPS</span>
      <span class="uis-pill" id="uis-rev-pill">REV 14.07</span>
    </div>
  `;
  document.body.appendChild(topbar);
  if (typeof ResizeObserver !== 'undefined') {
    const topbarRo = new ResizeObserver(() => syncTopLayoutMetrics());
    topbarRo.observe(topbar);
  }
  window.addEventListener('resize', syncTopLayoutMetrics);
  window.__syncUiShellTopOffsets = syncTopLayoutMetrics;

  const rail = document.createElement('div');
  rail.id = 'ui-shell-rail';
  document.body.appendChild(rail);

  const drawer = document.createElement('div');
  drawer.id = 'ui-shell-drawer';
  drawer.innerHTML = `
    <div class="uis-drawer-hdr">
      <span id="uis-drawer-title">LAYERS</span>
      <button class="uis-btn" id="uis-drawer-close" style="padding:1px 6px;">&times;</button>
    </div>
    <div class="uis-drawer-scroll" id="uis-drawer-scroll"></div>
  `;
  document.body.appendChild(drawer);

  topbar.querySelector('#uis-btn-gmaps').onclick = () => {
    const cam = typeof window.__getEarthCameraCenter === 'function' ? window.__getEarthCameraCenter() : null;
    const lat = (cam && Number.isFinite(cam.lat)) ? cam.lat.toFixed(5) : '41.28420';
    const lon = (cam && Number.isFinite(cam.lon)) ? cam.lon.toFixed(5) : '-81.22410';
    const zoom = (cam && Number.isFinite(cam.zoom)) ? cam.zoom : 6;
    const url = `https://www.google.com/maps/@${lat},${lon},${zoom}z`;
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openExternalUrl === 'function') {
      window.globeDesktopAPI.openExternalUrl(url);
    } else {
      window.open(url, '_blank', 'noopener');
    }
  };
  topbar.querySelector('#uis-btn-save').onclick = () => triggerGlobalAction('save');
  topbar.querySelector('#uis-btn-reset').onclick = () => triggerGlobalAction('reset');
  topbar.querySelector('#uis-btn-center').onclick = () => triggerGlobalAction('center');
  topbar.querySelector('#uis-btn-labels').onclick = () => {
    document.querySelector('[data-global-labels-btn="1"]')?.click();
    setTimeout(syncLiveReadouts, 80);
  };
  drawer.querySelector('#uis-drawer-close').onclick = () => {
    activeSectionId = null;
    restoreAllPortals();
    drawer.classList.remove('open', 'wide');
    renderRailAndDrawer();
  };

  const sInput = topbar.querySelector('#uis-search-input');
  const sResults = topbar.querySelector('#uis-search-results');
  sInput.addEventListener('input', () => {
    const reg = window.__GLOBES_REGISTRY;
    if (!reg) return;
    const q = sInput.value.trim();
    if (!q) { sResults.style.display = 'none'; return; }
    const hits = reg.search(q, { limit: 12 });
    sResults.innerHTML = '';
    if (hits.length === 0) { sResults.style.display = 'none'; return; }
    for (const h of hits) {
      const row = document.createElement('div');
      row.className = 'uis-search-item';
      const label = h.kind === 'object' ? `${h.item.icon} ${h.item.name}` : `${h.item.icon} ${h.item.label}`;
      const tag = h.kind === 'object' ? h.item.type : `${h.item.scope} layer`;
      row.innerHTML = `<span>${label}</span><span class="uis-search-tag">${tag}</span>`;
      row.onclick = () => {
        if (h.kind === 'object') h.item.focusHandler?.();
        else h.item.toggle?.();
        sInput.value = '';
        sResults.style.display = 'none';
        setTimeout(() => { renderTopBar(); renderRailAndDrawer(); }, 120);
      };
      sResults.appendChild(row);
    }
    sResults.style.display = 'block';
  });

  document.addEventListener('click', (ev) => {
    if (!topbar.contains(ev.target)) sResults.style.display = 'none';
    if (ev.target && ev.target.closest && ev.target.closest('#btn-jet-close')) {
      setTimeout(() => { renderTopBar(); renderRailAndDrawer(); }, 50);
    }
  });
}

export function initUiShellEngine() {
  if (shellInitialized) return;
  shellInitialized = true;

  injectShellStyles();
  buildShellDom();
  document.body.classList.add('ui-shell-v2-active');

  const reg = window.__GLOBES_REGISTRY;
  if (reg && typeof reg.on === 'function') {
    reg.on('context:changed', (payload) => {
      activeSectionId = null;
      restoreAllPortals();
      renderTopBar();
      renderRailAndDrawer();
      console.info(`[UI SHELL] Context synchronized -> ${payload?.context || getCurrentContext()}`);
    });
  }

  renderTopBar();
  renderRailAndDrawer();
  requestAnimationFrame(syncTopLayoutMetrics);

  if (!hudSyncTimer) {
    hudSyncTimer = setInterval(syncLiveReadouts, 500);
  }

  const shellApi = {
    isEnabled: () => shellEnabled,
    openSection: (secId) => {
      if (!secId) return;
      activeSectionId = secId;
      renderRailAndDrawer();
      syncTopLayoutMetrics();
    },
    refresh: () => {
      renderTopBar();
      renderRailAndDrawer();
      syncTopLayoutMetrics();
    }
  };
  window.__GLOBES_UI_SHELL = shellApi;
  window.__UI_SHELL = shellApi;

  console.info('[UI SHELL] Modular UI Shell v2 initialized (Top Command Bar + Left Icon Rail + Portal Drawer).');
}
