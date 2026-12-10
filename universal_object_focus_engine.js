/**
 * @file universal_object_focus_engine.js
 * @module UniversalObjectFocusEngine
 * @description
 * Cross-View Celestial & Spacecraft Target-Lock Spherical Orbit Camera (`Shortcut: G`).
 *
 * Responsibilities:
 * 1. Collects all focusable 3D objects across `SOLAR_CATALOG`, Uranus (29 moons), Neptune (16 moons),
 *    Saturn Cassini-imaged moons, Lunar orbiters, Sun/Mercury/Venus/Mars spacecraft, ISS, and Tiangong.
 * 2. Provides a searchable modal (`G` hotkey or `🎯` Top Bar button) and smooth spherical orbit
 *    camera lock (`yaw`, `pitch`, logarithmic `dist`) around any selected moving 3D body.
 */

import * as THREE from './node_modules/three/build/three.module.js';
import * as CatalogMod from './solar/catalog.js';

const SOLAR_CATALOG = Array.isArray(CatalogMod.SOLAR_CATALOG) ? CatalogMod.SOLAR_CATALOG : [];

export function initUniversalObjectFocusEngine({ scene, camera, renderer }) {
  if (window.__UNIVERSAL_OBJECT_FOCUS_INIT || !scene || !camera || !renderer) return;
  window.__UNIVERSAL_OBJECT_FOCUS_INIT = true;

  // --------------------------------------------------------------------------
  // 1. Target-Lock Spherical Orbit Camera State
  // --------------------------------------------------------------------------
  const lockState = {
    active: false,
    entry: null,
    yaw: 0.75,
    pitch: 0.32,
    dist: 4.0,
    targetYaw: 0.75,
    targetPitch: 0.32,
    targetDist: 4.0,
    minDist: 0.15,
    maxDist: 100000.0,
    releaseDist: 90000.0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    savedNear: null,
    savedFar: null,
    pendingToken: 0,
  };

  const _targetPos = new THREE.Vector3();
  const _offset = new THREE.Vector3();
  const _tmpBox = new THREE.Box3();
  const _tmpSphere = new THREE.Sphere();
  const _proj = new THREE.Vector3();

  function getSpaceNav() {
    return window.__SPACE_NAV || window.__SPACE_NAVIGATOR || window.__UNIFIED_SPACE_NAV || null;
  }

  // --------------------------------------------------------------------------
  // 2. Dynamic Registry of ALL Focusable Objects Across Every View
  // --------------------------------------------------------------------------
  function inferParentFromGroup(obj) {
    let cur = obj;
    while (cur) {
      const n = String(cur.name || cur.userData?.parent || '').toLowerCase();
      if (n.includes('lunar') || n.includes('moon')) return 'moon';
      if (n.includes('sun') || n.includes('solar')) return 'sun';
      if (n.includes('mercury')) return 'mercury';
      if (n.includes('venus')) return 'venus';
      if (n.includes('mars')) return 'mars';
      if (n.includes('jupiter')) return 'jupiter';
      if (n.includes('saturn')) return 'saturn';
      if (n.includes('uranus')) return 'uranus';
      if (n.includes('neptune')) return 'neptune';
      if (n.includes('iss')) return 'earth';
      cur = cur.parent;
    }
    return 'sun';
  }

  function resolveWorldPosition(entry, outVec) {
    if (!entry) return false;
    try {
      if (typeof entry.getWorldPos === 'function') {
        const p = entry.getWorldPos();
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)) {
          outVec.copy(p);
          return true;
        }
      }
      const mesh = entry.mesh || entry.sc?._satMesh || entry.sc?.mesh || entry.sc?.group;
      if (mesh && mesh.getWorldPosition) {
        mesh.updateWorldMatrix(true, false);
        mesh.getWorldPosition(outVec);
        if (Number.isFinite(outVec.x) && Number.isFinite(outVec.y) && Number.isFinite(outVec.z)) {
          return true;
        }
      }
      const wp = entry.sc?.worldPos;
      if (wp && Number.isFinite(wp.x) && Number.isFinite(wp.y) && Number.isFinite(wp.z)) {
        outVec.copy(wp);
        return true;
      }
    } catch (_e) {}
    return false;
  }

  function estimateObjectRadius(entry) {
    const mesh = entry?.mesh || entry?.sc?._satMesh || entry?.sc?.mesh || entry?.sc?.group;
    if (mesh) {
      try {
        mesh.updateWorldMatrix(true, true);
        _tmpBox.setFromObject(mesh);
        if (!_tmpBox.isEmpty()) {
          _tmpBox.getBoundingSphere(_tmpSphere);
          if (Number.isFinite(_tmpSphere.radius) && _tmpSphere.radius > 1e-5) {
            return _tmpSphere.radius;
          }
        }
      } catch (_e) {}
    }
    return entry?.source === 'lunar_spacecraft' ? 0.6 : 0.25;
  }

  function collectAllFocusableObjects() {
    const list = [];
    const seen = new Set();
    const pushUnique = (item) => {
      const key = `${item.category}:${String(item.id || item.name).toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      list.push(item);
    };

    // A. Primary Views
    pushUnique({
      id: 'overview_250au',
      name: '250 AU Solar System Overview',
      icon: '🔭',
      category: 'view',
      badge: 'VIEW',
      parent: 'sun',
      source: 'view_250',
      keywords: 'overview 250 au heliosphere solar system',
    });
    pushUnique({
      id: 'earth_map',
      name: 'Earth (Z:19 Geospatial Map)',
      icon: '🌍',
      category: 'view',
      badge: 'EARTH Z:19',
      parent: 'sun',
      source: 'view_earth',
      keywords: 'earth map osm satellite radar weather rf',
    });
    pushUnique({
      id: 'moon_globe',
      name: 'Moon (Detailed 3D Globe & Orbiters)',
      icon: '🌕',
      category: 'moon',
      badge: 'EARTH MOON',
      parent: 'earth',
      source: 'view_moon',
      keywords: 'moon luna apollo artemis lro',
    });

    // B. SOLAR_CATALOG (Sun, Planets, Dwarf Planets, Catalog Moons, Interstellar Probes)
    const catalogIds = new Set();
    for (const b of SOLAR_CATALOG) {
      if (!b || !b.id) continue;
      const idLow = String(b.id).toLowerCase();
      catalogIds.add(idLow);
      const isSc = Boolean(b.isSpacecraft || b.group === 'probe');
      const isMoon = Boolean(b.group === 'moon' || (b.parent && b.parent !== 'sun' && !isSc));
      const cat = isSc ? 'spacecraft' : isMoon ? 'moon' : 'planet';
      pushUnique({
        id: b.id,
        name: b.name || b.id,
        icon: b.icon || (isSc ? '🛰️' : isMoon ? '🌑' : '🪐'),
        category: cat,
        badge: isSc ? 'PROBE' : isMoon ? `${String(b.parent || '').toUpperCase()} MOON` : String(b.type || b.group || 'BODY').toUpperCase(),
        parent: b.parent || 'sun',
        source: 'catalog',
        radiusKm: b.radiusKm || 100,
        keywords: `${b.id} ${b.name} ${b.parent || ''} ${b.type || ''} ${b.summary || ''}`.toLowerCase(),
      });
    }

    // C. Uranus 29 Moons & Neptune 16 Moons Registries
    const moonRegs = [
      ...(Array.isArray(window.__URANUS_MOONS_REGISTRY) ? window.__URANUS_MOONS_REGISTRY : []),
      ...(Array.isArray(window.__NEPTUNE_MOONS_REGISTRY) ? window.__NEPTUNE_MOONS_REGISTRY : []),
      ...(Array.isArray(window.__GONGGONG_MOONS_REGISTRY) ? window.__GONGGONG_MOONS_REGISTRY : []),
    ];
    for (const m of moonRegs) {
      if (!m || !m.id) continue;
      if (catalogIds.has(String(m.id).toLowerCase())) continue; // Catalog handles native globe focus
      pushUnique({
        id: m.id,
        name: m.name,
        icon: '🌑',
        category: 'moon',
        badge: `${String(m.parent || '').toUpperCase()} MOON`,
        parent: m.parent,
        source: 'orbit_moon',
        mesh: m.mesh,
        getWorldPos: m.getWorldPos,
        keywords: `${m.id} ${m.name} ${m.parent} ${m.group || ''} moon`.toLowerCase(),
      });
    }

    // D. Active Lunar Orbiting Spacecraft
    const lunarSats = Array.isArray(window.__LUNAR_SPACECRAFT_LIST) ? window.__LUNAR_SPACECRAFT_LIST : [];
    for (const sc of lunarSats) {
      if (!sc) continue;
      pushUnique({
        id: sc.id || sc.callSign,
        name: sc.callSign || sc.name,
        icon: '🛰️',
        category: 'spacecraft',
        badge: 'MOON ORBITER',
        parent: 'moon',
        source: 'lunar_spacecraft',
        sc,
        mesh: sc._satMesh,
        getWorldPos: () => sc.worldPos,
        keywords: `${sc.id || ''} ${sc.callSign || ''} ${sc.name || ''} ${sc.agency || ''} moon lunar orbiter spacecraft`.toLowerCase(),
      });
    }

    // E. Planetary & Solar Spacecraft Lists (Sun, Mercury, Venus, Mars, Jupiter)
    const scLists = [
      { arr: window.__SUN_SPACECRAFT_LIST,     parent: 'sun',     badge: 'SOLAR PROBE' },
      { arr: window.__MERCURY_SPACECRAFT_LIST, parent: 'mercury', badge: 'MERCURY PROBE' },
      { arr: window.__VENUS_SPACECRAFT_LIST,   parent: 'venus',   badge: 'VENUS ORBITER' },
      { arr: window.__MARS_SPACECRAFT_LIST,    parent: 'mars',    badge: 'MARS ORBITER' },
      { arr: window.__JUPITER_SPACECRAFT_LIST, parent: 'jupiter', badge: 'JUPITER ORBITER' },
    ];
    for (const grp of scLists) {
      if (!Array.isArray(grp.arr)) continue;
      for (const sc of grp.arr) {
        if (!sc) continue;
        pushUnique({
          id: sc.id || sc.callSign || sc.name,
          name: sc.callSign || sc.name || sc.id,
          icon: '🛰️',
          category: 'spacecraft',
          badge: grp.badge,
          parent: grp.parent,
          source: 'spacecraft',
          sc,
          mesh: sc._satMesh || sc.mesh || sc.group || null,
          getWorldPos: () => sc.worldPos || null,
          keywords: `${sc.id || ''} ${sc.callSign || ''} ${sc.name || ''} ${grp.parent} spacecraft orbiter probe`.toLowerCase(),
        });
      }
    }

    // F. Scene-Graph Auto-Discovery for any additional 3D spacecraft meshes (e.g. ISS, unexported probes)
    scene.traverse((obj) => {
      if (!obj || !obj.userData) return;
      if (obj.userData.isSpacecraft || obj.userData.spacecraftObj) {
        const sc = obj.userData.spacecraftObj || {};
        const name = sc.callSign || sc.name || obj.name;
        if (!name) return;
        const parent = sc.parent || inferParentFromGroup(obj);
        pushUnique({
          id: sc.id || name,
          name,
          icon: '🛰️',
          category: 'spacecraft',
          badge: `${parent.toUpperCase()} CRAFT`,
          parent,
          source: parent === 'moon' ? 'lunar_spacecraft' : 'spacecraft',
          sc,
          mesh: obj,
          keywords: `${name} ${sc.name || ''} ${parent} spacecraft`.toLowerCase(),
        });
      }
    });

    return list;
  }

  // --------------------------------------------------------------------------
  // 3. Universal Target-Lock & Cross-View Navigation
  // --------------------------------------------------------------------------
  function updateLockPillUI() {
    const pill = document.getElementById('universal-lock-pill');
    if (!pill) return;
    if (!lockState.active || !lockState.entry) {
      pill.style.display = 'none';
      return;
    }
    pill.style.display = 'flex';
    const lbl = document.getElementById('ulp-label');
    if (lbl) {
      const parentStr = lockState.entry.parent ? ` (${lockState.entry.parent.toUpperCase()})` : '';
      lbl.textContent = `🎯 ${lockState.entry.name}${parentStr}`;
    }
  }

  function unlockTarget(silent = false) {
    lockState.pendingToken++;
    if (lockState.active) {
      lockState.active = false;
      lockState.entry = null;
      lockState.dragging = false;
      if (lockState.savedNear !== null && lockState.savedFar !== null) {
        camera.near = lockState.savedNear;
        camera.far = lockState.savedFar;
        camera.updateProjectionMatrix();
        lockState.savedNear = null;
        lockState.savedFar = null;
      }
    }
    if (!silent) updateLockPillUI();
  }

  function engageTargetLock(entry) {
    if (!entry) return false;
    if (!resolveWorldPosition(entry, _targetPos)) return false;

    const rObj = estimateObjectRadius(entry);
    const startDist =
      entry.source === 'lunar_spacecraft' ? Math.max(rObj * 4.2, 2.8) :
      entry.source === 'orbit_moon'       ? Math.max(rObj * 5.0, 0.35) :
      Math.max(rObj * 4.5, 0.4);

    if (lockState.savedNear === null) {
      lockState.savedNear = camera.near;
      lockState.savedFar = camera.far;
    }

    lockState.entry = entry;
    lockState.active = true;
    lockState.yaw = 0.72;
    lockState.pitch = 0.32;
    lockState.targetYaw = 0.72;
    lockState.targetPitch = 0.32;
    lockState.dist = startDist * 1.45;
    lockState.targetDist = startDist;
    lockState.minDist = Math.max(rObj * 1.35, 0.008);
    lockState.maxDist = Math.max(startDist * 450.0, 2500.0);
    lockState.releaseDist = lockState.maxDist * 0.96;

    updateLockPillUI();
    return true;
  }

  function centerOnEntry(entry) {
    if (!entry) return;
    unlockTarget(true);
    const nav = getSpaceNav();

    // 1. Direct Views
    if (entry.source === 'view_250') {
      if (typeof window.__enterCleanOverview250 === 'function') window.__enterCleanOverview250(true);
      else if (nav && typeof nav.focusSolarOverview250Au === 'function') nav.focusSolarOverview250Au();
      else document.getElementById('btn-space-overview-250')?.click();
      updateLockPillUI();
      return;
    }

    if (entry.source === 'view_earth') {
      if (nav && nav.isActive?.() && typeof nav.exitToEarth === 'function') nav.exitToEarth();
      document.getElementById('btn-focus-earth')?.click();
      if (document.body) document.body.dataset.uiContext = 'EARTH';
      updateLockPillUI();
      return;
    }

    if (entry.source === 'view_moon') {
      if (nav && nav.isActive?.() && typeof nav.exitToMoon === 'function') nav.exitToMoon();
      document.getElementById('btn-focus-moon')?.click();
      if (document.body) document.body.dataset.uiContext = 'MOON';
      updateLockPillUI();
      return;
    }

    // 2. SOLAR_CATALOG bodies (Sun, Planets, Dwarf Planets, Catalog Moons, Interstellar Probes)
    if (entry.source === 'catalog') {
      if (nav && typeof nav.focusBody === 'function') {
        nav.focusBody(entry.id);
      } else if (typeof window.__focusSpaceBodyById === 'function') {
        window.__focusSpaceBodyById(entry.id);
      }
      updateLockPillUI();
      return;
    }

    // 3. Custom Moons & Orbiting Spacecraft (switch to parent view first, then lock orbit camera)
    const token = ++lockState.pendingToken;
    const parent = String(entry.parent || '').toLowerCase();

    if (entry.source === 'lunar_spacecraft' || parent === 'moon') {
      if (nav && nav.isActive?.() && typeof nav.exitToMoon === 'function') nav.exitToMoon();
      document.getElementById('btn-focus-moon')?.click();
      if (document.body) document.body.dataset.uiContext = 'MOON';
    } else if (parent === 'earth') {
      if (nav && nav.isActive?.() && typeof nav.exitToEarth === 'function') nav.exitToEarth();
      document.getElementById('btn-focus-earth')?.click();
    } else if (parent && nav && typeof nav.focusBody === 'function') {
      nav.focusBody(parent);
      // Ensure orbits are on so Uranus/Neptune moon meshes update
      const orbBtn = document.getElementById('btn-space-orbits');
      if (orbBtn && !orbBtn.classList.contains('active')) orbBtn.click();
    }

    let tries = 0;
    const waitAndLock = () => {
      if (lockState.pendingToken !== token) return;
      tries++;
      if (engageTargetLock(entry)) return;
      if (tries < 30) requestAnimationFrame(waitAndLock);
    };
    requestAnimationFrame(() => requestAnimationFrame(waitAndLock));
  }

  window.__centerOnAnyObject = (queryOrId) => {
    const q = String(queryOrId || '').toLowerCase().trim();
    if (!q) return false;
    const qNorm = q.replace(/[\s_-]+/g, '');
    const all = collectAllFocusableObjects();
    const match =
      all.find((o) => String(o.id).toLowerCase() === q) ||
      all.find((o) => String(o.id).toLowerCase().replace(/[\s_-]+/g, '') === qNorm) ||
      all.find((o) => String(o.name).toLowerCase() === q) ||
      all.find((o) => o.keywords.includes(q));
    if (match) {
      centerOnEntry(match);
      return true;
    }
    return false;
  };
  window.__unlockUniversalFocus = () => unlockTarget(false);

  // --------------------------------------------------------------------------
  // 4. Camera Render Hook (Smooth Tracking + Dynamic Near/Far)
  // --------------------------------------------------------------------------
  const prevRender = renderer.render.bind(renderer);
  renderer.render = function renderWithUniversalFocus(scn, cam) {
    if (lockState.active && lockState.entry && cam) {
      if (resolveWorldPosition(lockState.entry, _targetPos)) {
        lockState.yaw += (lockState.targetYaw - lockState.yaw) * 0.22;
        lockState.pitch += (lockState.targetPitch - lockState.pitch) * 0.22;
        lockState.dist += (lockState.targetDist - lockState.dist) * 0.22;

        const cosP = Math.cos(lockState.pitch);
        _offset.set(
          lockState.dist * cosP * Math.cos(lockState.yaw),
          lockState.dist * Math.sin(lockState.pitch),
          lockState.dist * cosP * Math.sin(lockState.yaw)
        );
        cam.position.copy(_targetPos).add(_offset);
        cam.up.set(0, 1, 0);
        cam.lookAt(_targetPos);

        const nextNear = Math.max(1e-5, lockState.dist * 0.01);
        const nextFar = Math.max(25000000, lockState.dist * 4000.0);
        if (Math.abs(cam.near - nextNear) > nextNear * 0.1 || cam.far < nextFar * 0.5) {
          cam.near = nextNear;
          cam.far = nextFar;
          cam.updateProjectionMatrix();
        }
        cam.updateMatrixWorld(true);
      }
    }
    return prevRender(scn, cam);
  };

  // --------------------------------------------------------------------------
  // 5. Capture-Phase Orbit Drag, Scroll Zoom & Double-Click to Center
  // --------------------------------------------------------------------------
  const dom = renderer.domElement;

  window.addEventListener('pointerdown', (e) => {
    if (!lockState.active || e.button !== 0) return;
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('.hud-panel, #selected-card, #solar-system-panel, #space-nav-bar, #bepi-view-card, .gnb-bar, #global-nav-dropdown, #global-nav-bar, #ui-shell-topbar, #ui-shell-rail, #ui-shell-drawer, #active-data-ledger, #universal-center-modal, #spacecraft-telemetry-dock .telemetry-card, button, a, input, select, textarea, label')) {
      return;
    }
    lockState.dragging = true;
    lockState.lastX = e.clientX;
    lockState.lastY = e.clientY;
    e.stopImmediatePropagation();
  }, true);

  window.addEventListener('pointermove', (e) => {
    if (!lockState.active || !lockState.dragging) return;
    const dx = e.clientX - lockState.lastX;
    const dy = e.clientY - lockState.lastY;
    lockState.lastX = e.clientX;
    lockState.lastY = e.clientY;
    lockState.targetYaw -= dx * 0.0065;
    lockState.targetPitch = THREE.MathUtils.clamp(lockState.targetPitch + dy * 0.0065, -1.48, 1.48);
    e.stopImmediatePropagation();
  }, true);

  window.addEventListener('pointerup', () => {
    lockState.dragging = false;
  }, true);

  dom.addEventListener('wheel', (e) => {
    if (!lockState.active) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const factor = Math.exp(THREE.MathUtils.clamp(e.deltaY, -240, 240) * 0.0016);
    const nextDist = lockState.targetDist * factor;
    if (nextDist > lockState.releaseDist && e.deltaY > 0) {
      // Seamless zoom-out release back to parent system view
      unlockTarget(false);
      return;
    }
    lockState.targetDist = THREE.MathUtils.clamp(nextDist, lockState.minDist, lockState.maxDist);
  }, { capture: true, passive: false });

  // Double-click any visible spacecraft or custom moon on canvas to center & lock on it
  dom.addEventListener('dblclick', (e) => {
    const w = window.innerWidth, h = window.innerHeight;
    const candidates = collectAllFocusableObjects().filter(
      (o) => o.source === 'lunar_spacecraft' || o.source === 'spacecraft' || o.source === 'orbit_moon'
    );
    let best = null, bestPx = 26;
    for (const entry of candidates) {
      if (!resolveWorldPosition(entry, _targetPos)) continue;
      _proj.copy(_targetPos).project(camera);
      if (_proj.z < -1.0 || _proj.z > 1.0) continue;
      const sx = (_proj.x * 0.5 + 0.5) * w;
      const sy = (-_proj.y * 0.5 + 0.5) * h;
      const d = Math.hypot(sx - e.clientX, sy - e.clientY);
      if (d < bestPx) {
        bestPx = d;
        best = entry;
      }
    }
    if (best) {
      e.preventDefault();
      e.stopImmediatePropagation();
      centerOnEntry(best);
    }
  }, true);

  // --------------------------------------------------------------------------
  // 6. Universal Search & Center Modal UI + Cross-View Trigger Buttons
  // --------------------------------------------------------------------------
  const styleEl = document.createElement('style');
  styleEl.textContent = `
    #universal-center-modal {
      position: fixed; inset: 0; z-index: 9500;
      display: none; align-items: flex-start; justify-content: center;
      padding-top: 68px; background: rgba(3, 7, 18, 0.58); backdrop-filter: blur(6px);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .ucm-box {
      width: min(560px, 92vw); max-height: 76vh; display: flex; flex-direction: column;
      background: rgba(9, 15, 29, 0.97); border: 1px solid rgba(56, 189, 248, 0.65);
      border-radius: 13px; box-shadow: 0 22px 60px rgba(0, 0, 0, 0.85); overflow: hidden;
    }
    .ucm-head {
      display: flex; align-items: center; justify-content: space-between;
      padding: 9px 13px; background: rgba(14, 165, 233, 0.18);
      border-bottom: 1px solid rgba(148, 163, 184, 0.25); color: #fde047; font-weight: 800; font-size: 12px;
    }
    .ucm-search-row { padding: 8px 11px; border-bottom: 1px solid rgba(148, 163, 184, 0.16); }
    #ucm-search {
      width: 100%; padding: 7px 10px; border-radius: 7px; outline: none;
      border: 1px solid rgba(56, 189, 248, 0.55); background: rgba(15, 23, 42, 0.95);
      color: #f8fafc; font-size: 12px; font-family: inherit;
    }
    .ucm-tabs {
      display: flex; gap: 4px; padding: 6px 11px; border-bottom: 1px solid rgba(148, 163, 184, 0.16);
      flex-wrap: wrap; background: rgba(5, 8, 17, 0.65);
    }
    .ucm-tab {
      padding: 3px 8px; border-radius: 5px; font-size: 10px; font-weight: 700; cursor: pointer;
      border: 1px solid rgba(148, 163, 184, 0.3); background: rgba(30, 41, 59, 0.7); color: #cbd5e1;
      font-family: inherit;
    }
    .ucm-tab.active { background: rgba(56, 189, 248, 0.32); border-color: #38bdf8; color: #fde047; }
    #ucm-list { overflow-y: auto; padding: 6px 8px; display: flex; flex-direction: column; gap: 3px; }
    .ucm-item {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 6px 9px; border-radius: 6px; cursor: pointer; font-size: 11px; color: #f8fafc;
      border: 1px solid transparent;
    }
    .ucm-item:hover, .ucm-item.ucm-selected {
      background: rgba(56, 189, 248, 0.24); border-color: rgba(56, 189, 248, 0.65);
    }
    .ucm-badge {
      font-size: 9px; padding: 1px 6px; border-radius: 4px; flex-shrink: 0;
      background: rgba(30, 41, 59, 0.9); border: 1px solid rgba(148, 163, 184, 0.35); color: #7dd3fc;
    }
    #universal-lock-pill {
      position: fixed; bottom: 12px; left: 50%; transform: translateX(-50%); z-index: 65;
      display: none; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 10px;
      background: rgba(8, 15, 30, 0.94); backdrop-filter: blur(12px);
      border: 1px solid rgba(56, 189, 248, 0.7); box-shadow: 0 10px 30px rgba(0, 0, 0, 0.75);
      font: 700 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; color: #f8fafc;
    }
    .ulp-btn {
      padding: 2px 7px; border-radius: 5px; cursor: pointer; font: 700 10px inherit;
      border: 1px solid rgba(148, 163, 184, 0.4); background: rgba(30, 41, 59, 0.85); color: #e2e8f0;
    }
    .ulp-btn:hover { border-color: #38bdf8; color: #ffffff; }
  `;
  document.head.appendChild(styleEl);

  const modal = document.createElement('div');
  modal.id = 'universal-center-modal';
  modal.innerHTML = `
    <div class="ucm-box">
      <div class="ucm-head">
        <span>🎯 UNIVERSAL CENTER &amp; ZOOM — ANY PLANET, MOON, OR SPACECRAFT</span>
        <button id="ucm-close" class="ulp-btn" style="border-color:#ef4444; color:#fecdd3;">&times;</button>
      </div>
      <div class="ucm-search-row">
        <input id="ucm-search" type="text" placeholder="Type planet, moon, or spacecraft (e.g. Triton, LRO, S/2025 U 1, Voyager, Mars, Earth)..." autocomplete="off" />
      </div>
      <div class="ucm-tabs">
        <button class="ucm-tab active" data-cat="all">All</button>
        <button class="ucm-tab" data-cat="view">🌌 Views</button>
        <button class="ucm-tab" data-cat="planet">🪐 Planets &amp; Dwarfs</button>
        <button class="ucm-tab" data-cat="moon">🌕 Moons</button>
        <button class="ucm-tab" data-cat="spacecraft">🛰️ Spacecraft</button>
      </div>
      <div id="ucm-list"></div>
    </div>
  `;
  document.body.appendChild(modal);

  const lockPill = document.createElement('div');
  lockPill.id = 'universal-lock-pill';
  lockPill.innerHTML = `
    <span id="ulp-label" style="color:#fde047;">🎯 LOCKED</span>
    <button id="ulp-zoom-out" class="ulp-btn" title="Zoom Out (-)">&minus;</button>
    <button id="ulp-zoom-in" class="ulp-btn" title="Zoom In (+)">+</button>
    <button id="ulp-parent" class="ulp-btn" style="border-color:#38bdf8; color:#bae6fd;" title="Return to Parent Body">🪐 Parent</button>
    <button id="ulp-switch" class="ulp-btn" style="border-color:#facc15; color:#fef08a;" title="Center Another Object (G)">🎯 Switch</button>
    <button id="ulp-250" class="ulp-btn" style="border-color:#4ade80; color:#bbf7d0;" title="250 AU Overview">🔭 250 AU</button>
    <button id="ulp-unlock" class="ulp-btn" style="border-color:#ef4444; color:#fecdd3;" title="Release Camera Lock (Esc)">✕ Unlock</button>
  `;
  document.body.appendChild(lockPill);

  let activeCat = 'all';
  let currentFiltered = [];
  let selectedIdx = 0;

  function renderModalList() {
    const q = String(document.getElementById('ucm-search')?.value || '').toLowerCase().trim();
    const all = collectAllFocusableObjects();
    currentFiltered = all.filter((o) => {
      if (activeCat !== 'all' && o.category !== activeCat) return false;
      if (!q) return true;
      return o.name.toLowerCase().includes(q) || o.keywords.includes(q);
    });
    selectedIdx = Math.max(0, Math.min(selectedIdx, Math.max(0, currentFiltered.length - 1)));

    const listEl = document.getElementById('ucm-list');
    if (!listEl) return;
    if (currentFiltered.length === 0) {
      listEl.innerHTML = `<div style="padding:14px; color:#94a3b8; text-align:center; font-size:11px;">No matching objects found.</div>`;
      return;
    }

    listEl.innerHTML = currentFiltered.slice(0, 120).map((o, idx) => `
      <div class="ucm-item ${idx === selectedIdx ? 'ucm-selected' : ''}" data-idx="${idx}">
        <span>${o.icon} <b>${o.name}</b></span>
        <span class="ucm-badge">${o.badge}</span>
      </div>
    `).join('');

    listEl.querySelectorAll('.ucm-item').forEach((row) => {
      row.addEventListener('click', () => {
        const idx = Number(row.dataset.idx);
        const item = currentFiltered[idx];
        closeModal();
        if (item) centerOnEntry(item);
      });
    });
  }

  function openModal() {
    modal.style.display = 'flex';
    selectedIdx = 0;
    const inp = document.getElementById('ucm-search');
    if (inp) { inp.value = ''; inp.focus(); }
    renderModalList();
  }

  function closeModal() {
    modal.style.display = 'none';
  }

  window.__openUniversalCenterModal = openModal;

  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.getElementById('ucm-close')?.addEventListener('click', closeModal);
  document.getElementById('ucm-search')?.addEventListener('input', () => { selectedIdx = 0; renderModalList(); });
  document.getElementById('ucm-search')?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); selectedIdx = Math.min(currentFiltered.length - 1, selectedIdx + 1); renderModalList(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); selectedIdx = Math.max(0, selectedIdx - 1); renderModalList(); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const item = currentFiltered[selectedIdx];
      closeModal();
      if (item) centerOnEntry(item);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeModal();
    }
  });
  modal.querySelectorAll('.ucm-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      activeCat = tab.dataset.cat || 'all';
      selectedIdx = 0;
      modal.querySelectorAll('.ucm-tab').forEach((t) => t.classList.toggle('active', t === tab));
      renderModalList();
    });
  });

  // Lock pill buttons
  document.getElementById('ulp-zoom-in')?.addEventListener('click', () => {
    if (lockState.active) lockState.targetDist = Math.max(lockState.minDist, lockState.targetDist * 0.62);
  });
  document.getElementById('ulp-zoom-out')?.addEventListener('click', () => {
    if (!lockState.active) return;
    const next = lockState.targetDist * 1.6;
    if (next > lockState.releaseDist) unlockTarget(false);
    else lockState.targetDist = next;
  });
  document.getElementById('ulp-parent')?.addEventListener('click', () => {
    const p = lockState.entry?.parent;
    unlockTarget(false);
    if (p === 'moon') centerOnEntry({ source: 'view_moon' });
    else if (p === 'earth') centerOnEntry({ source: 'view_earth' });
    else if (p) window.__centerOnAnyObject(p);
  });
  document.getElementById('ulp-switch')?.addEventListener('click', openModal);
  document.getElementById('ulp-250')?.addEventListener('click', () => centerOnEntry({ source: 'view_250' }));
  document.getElementById('ulp-unlock')?.addEventListener('click', () => unlockTarget(false));

  // Global hotkeys: G = open Universal Center modal, +/- = zoom when locked, Esc = unlock
  window.addEventListener('keydown', (e) => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/i.test(e.target.tagName)) return;
    if (e.key === 'g' || e.key === 'G') {
      e.preventDefault();
      if (modal.style.display === 'flex') closeModal();
      else openModal();
    } else if (lockState.active && (e.key === '+' || e.key === '=')) {
      e.preventDefault();
      lockState.targetDist = Math.max(lockState.minDist, lockState.targetDist * 0.72);
    } else if (lockState.active && (e.key === '-' || e.key === '_')) {
      e.preventDefault();
      const next = lockState.targetDist * 1.4;
      if (next > lockState.releaseDist) unlockTarget(false);
      else lockState.targetDist = next;
    } else if (e.key === 'Escape' && lockState.active) {
      unlockTarget(false);
    }
  });

  // Inject '🎯 Center' trigger buttons into ALL view bars without crowding #fps-counter
  function ensureTriggerButtons() {
    const addBtn = (parentEl, id, cls, styleCss, text) => {
      if (!parentEl || document.getElementById(id)) return;
      const b = document.createElement('button');
      b.id = id;
      b.className = cls;
      b.style.cssText = styleCss;
      b.textContent = text;
      b.title = 'Center camera on any Planet, Moon, or Spacecraft from any view (Shortcut: G)';
      b.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); openModal(); });
      parentEl.appendChild(b);
    };

    // 1. Space Nav Bar
    const snbGroups = document.querySelectorAll('#space-nav-bar .snb-group');
    if (snbGroups[1]) addBtn(snbGroups[1], 'btn-ucm-space', 'btn-toggle', 'border-color:#fde047; color:#fef08a;', '🎯 Center (G)');
    // 2. Earth HUD Location Row (keeps #fps-counter title bar untouched)
    addBtn(document.querySelector('.location-bar-wrap'), 'btn-ucm-earth', 'btn-toggle', 'padding:5px 7px; border-color:#fde047; color:#fef08a; white-space:nowrap; font-size:9.8px;', '🎯 Center');
    // 3. Lunar Context Bar
    addBtn(document.getElementById('lunar-context-bar'), 'btn-ucm-lunar', 'btn-toggle', 'border-color:#fde047; color:#fef08a;', '🎯 Center (G)');
  }
  ensureTriggerButtons();
  setInterval(ensureTriggerButtons, 1500);
  console.info('[OBJECT FOCUS] Universal Object Focus & Spherical Orbit Camera initialized (Shortcut: G).');

  // Add '🎯 Center & Track' button inside #selected-card when inspecting a spacecraft/moon
  const selCard = document.getElementById('selected-card');
  if (selCard) {
    const obs = new MutationObserver(() => {
      if (selCard.style.display === 'none') return;
      const h3 = document.getElementById('card-name');
      if (!h3 || document.getElementById('btn-card-center-track')) return;
      const txt = h3.textContent || '';
      const all = collectAllFocusableObjects();
      const matched = all.find((o) =>
        (o.category === 'spacecraft' || o.category === 'moon' || o.category === 'planet') &&
        o.name.length >= 3 &&
        txt.toLowerCase().includes(o.name.toLowerCase().split('(')[0].trim())
      );
      if (!matched) return;
      const b = document.createElement('button');
      b.id = 'btn-card-center-track';
      b.className = 'ulp-btn';
      b.style.cssText = 'margin-left:8px; border-color:#fde047; color:#fef08a; vertical-align:middle;';
      b.textContent = '🎯 Center & Track';
      b.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        centerOnEntry(matched);
      });
      h3.appendChild(b);
    });
    obs.observe(selCard, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
  }

  console.log('[UNIVERSAL FOCUS REV 12.53] Ready — Press G or click 🎯 Center in any view.');
}
