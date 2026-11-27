// ============================================================================
// Globes REV 12.47 — Universal 250 AU Zoom-Out & Any Spacecraft / Moon Zoom-In
// - Zoom in to ANY spacecraft (ISS, LRO, Chandrayaan-2, Danuri, Queqiao-2,
//   CAPSTONE, ARTEMIS-P1/P2, Tiandu-1/2, Parker Solar Probe, Solar Orbiter,
//   STEREO-A, JWST, Roman, Euclid, SOHO, BepiColombo MPO/Mio, Akatsuki, MRO,
//   MAVEN, Mars Express, ExoMars TGO, Hope, Voyager 1/2, New Horizons, Pioneer)
//   or ANY moon (Moon, Phobos, Deimos, Galilean/Jovian, Saturnian, Uranian,
//   Neptunian, Charon) via mouse-wheel scroll-in, double-click, or one-click
//   "Zoom In Close" button in #selected-card.
// - Capture-phase orbit & wheel isolation while inspecting a spacecraft/moon
//   so parent planet controllers never fight close-up 3D inspection.
// - Zoom out to 250 AU from ANY view via outward wheel scroll or 250 AU pill.
// ============================================================================

import * as THREE from './node_modules/three/build/three.module.js';

const SKIP_NODE_RE = /(sky|star|milky|galaxy|helio|shock|belt|orbit|ring|line|grid|vortex|jet|ocean|cloud|building|tile|terminator|night|atmosphere|halo|corona|group|system|root)/i;

const DISPLAY_NAMES = {
  sun: 'Sun',
  mercury: 'Mercury',
  venus: 'Venus',
  earth: 'Earth',
  moon: 'Moon',
  mars: 'Mars',
  phobos: 'Phobos',
  deimos: 'Deimos',
  ceres: 'Ceres',
  jupiter: 'Jupiter',
  io: 'Io',
  europa: 'Europa',
  ganymede: 'Ganymede',
  callisto: 'Callisto',
  amalthea: 'Amalthea',
  himalia: 'Himalia',
  saturn: 'Saturn',
  mimas: 'Mimas',
  enceladus: 'Enceladus',
  tethys: 'Tethys',
  dione: 'Dione',
  rhea: 'Rhea',
  titan: 'Titan',
  hyperion: 'Hyperion',
  iapetus: 'Iapetus',
  phoebe: 'Phoebe',
  uranus: 'Uranus',
  miranda: 'Miranda',
  ariel: 'Ariel',
  umbriel: 'Umbriel',
  titania: 'Titania',
  oberon: 'Oberon',
  neptune: 'Neptune',
  triton: 'Triton',
  proteus: 'Proteus',
  nereid: 'Nereid',
  pluto: 'Pluto',
  charon: 'Charon',
  eris: 'Eris',
  haumea: 'Haumea',
  makemake: 'Makemake',
  sedna: 'Sedna',
  gonggong: 'Gonggong',
  quaoar: 'Quaoar',
  orcus: 'Orcus',
  arrokoth: 'Arrokoth',
  voyager1: 'Voyager 1',
  voyager2: 'Voyager 2',
  newhorizons: 'New Horizons',
  pioneer10: 'Pioneer 10',
  pioneer11: 'Pioneer 11'
};

function prettyBodyName(rawId) {
  const key = String(rawId || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (DISPLAY_NAMES[key]) return DISPLAY_NAMES[key];
  return String(rawId || 'Object')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function initUniversalZoomNavEngine({
  scene,
  camera,
  renderer,
  cameraState,
  lunarCameraState,
  baseGlobeMesh,
  lunarSystem,
  heliocentricSolarSystem,
  R_BASE_GLOBE,
  LUNAR_ORBITING_SPACECRAFT
}) {
  if (window.__UNIVERSAL_ZOOM_INIT || !scene || !camera || !renderer) return;
  window.__UNIVERSAL_ZOOM_INIT = true;

  if (Array.isArray(LUNAR_ORBITING_SPACECRAFT)) {
    window.__LUNAR_SPACECRAFT_LIST = LUNAR_ORBITING_SPACECRAFT;
    for (const sc of LUNAR_ORBITING_SPACECRAFT) sc._parentCtx = 'MOON';
  }

  const state = {
    rev: '12.47',
    outwardOverScrollCount: 0,
    lastOutwardScrollMs: 0,
    lastTransitionMs: 0,
    hoveredTarget: null,
    activeCustomLock: null, // { id, label, kind, obj3D, scRef, radius, dist, yaw, pitch }
    isDraggingCustom: false,
    dragStartX: 0,
    dragStartY: 0,
    catalogCount: 0,
    spacecraftCount: 0,
    moonCount: 0,
    oneAuUnits: 23481.0
  };

  const catalog = [];
  let lastCatalogBuildMs = 0;

  const tmpPos = new THREE.Vector3();
  const tmpScale = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();

  function getNav() {
    return window.__SPACE_NAV || window.__SPACE_NAVIGATOR || window.__UNIFIED_SPACE_NAV || null;
  }

  function getUiContext() {
    return String(document.body?.dataset?.uiContext || 'OVERVIEW_250AU').toUpperCase();
  }

  function measureOneAuUnits() {
    const sunObj = heliocentricSolarSystem?.sunMesh || heliocentricSolarSystem?.mesh;
    if (sunObj && baseGlobeMesh) {
      sunObj.getWorldPosition(tmpPos);
      baseGlobeMesh.getWorldPosition(tmpScale);
      const d = tmpPos.distanceTo(tmpScale);
      if (Number.isFinite(d) && d > 500) {
        state.oneAuUnits = d;
        return d;
      }
    }
    return state.oneAuUnits;
  }

  function estimateObjectRadius(obj, isSpacecraft = false) {
    if (!obj) return isSpacecraft ? 0.08 : 1.0;
    let maxR = 0;
    obj.updateWorldMatrix(true, false);
    obj.getWorldScale(tmpScale);
    const parentScale = Math.max(Math.abs(tmpScale.x), Math.abs(tmpScale.y), Math.abs(tmpScale.z)) || 1.0;

    if (obj.isMesh && obj.geometry) {
      if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
      if (obj.geometry.boundingSphere) {
        maxR = Math.max(maxR, obj.geometry.boundingSphere.radius * parentScale);
      }
    } else if (obj.isGroup) {
      for (let i = 0; i < obj.children.length; i++) {
        const ch = obj.children[i];
        if (!ch || !ch.isMesh || !ch.geometry) continue;
        const gType = String(ch.geometry.type || '');
        if (gType.includes('Ring') || gType.includes('Torus') || gType.includes('Plane')) continue;
        if (!ch.geometry.boundingSphere) ch.geometry.computeBoundingSphere();
        if (ch.geometry.boundingSphere) {
          ch.getWorldScale(tmpScale);
          const s = Math.max(Math.abs(tmpScale.x), Math.abs(tmpScale.y), Math.abs(tmpScale.z)) || 1.0;
          maxR = Math.max(maxR, ch.geometry.boundingSphere.radius * s);
        }
      }
    }
    const minFloor = isSpacecraft ? 0.015 : 0.002;
    return maxR > minFloor ? maxR : (isSpacecraft ? 0.08 : 0.5);
  }

  function getAllRegisteredSpacecraftEntries() {
    const out = [];
    const lists = [
      window.__LUNAR_SPACECRAFT_LIST,
      window.__SUN_SPACECRAFT_LIST,
      window.__MERCURY_SPACECRAFT_LIST,
      window.__VENUS_SPACECRAFT_LIST,
      window.__MARS_SPACECRAFT_LIST,
      window.__JUPITER_SPACECRAFT_LIST
    ];
    for (const arr of lists) {
      if (!Array.isArray(arr)) continue;
      for (const sc of arr) {
        if (!sc) continue;
        const mesh3D = sc._mesh || sc._satMesh || null;
        if (mesh3D) {
          mesh3D.userData.isSpacecraft = true;
          mesh3D.userData.spacecraftObj = sc;
          if (!mesh3D.name) mesh3D.name = sc.callSign || sc.id;
        }
        out.push(sc);
      }
    }
    return out;
  }

  function rebuildTargetCatalog(force = false) {
    const now = performance.now();
    if (!force && now - lastCatalogBuildMs < 900 && catalog.length > 0) return;
    lastCatalogBuildMs = now;
    catalog.length = 0;
    const seen = new Set();
    let scCount = 0;
    let mnCount = 0;

    const addEntry = (id, label, obj3D, explicitRadius = null, kind = 'BODY', scRef = null) => {
      if (!obj3D || seen.has(obj3D)) return;
      seen.add(obj3D);
      const isSc = kind === 'SPACECRAFT';
      const r = explicitRadius !== null ? explicitRadius : estimateObjectRadius(obj3D, isSc);
      if (isSc) scCount++;
      if (kind === 'MOON') mnCount++;
      catalog.push({
        id: String(id || label || 'object').trim(),
        label: String(label || prettyBodyName(id)),
        obj3D,
        scRef,
        radius: Math.max(isSc ? 0.012 : 0.002, r),
        kind
      });
    };

    if (baseGlobeMesh) addEntry('earth', 'Earth', baseGlobeMesh, R_BASE_GLOBE || 100.0, 'PLANET');
    if (lunarSystem?.moonMesh) addEntry('moon', 'Moon', lunarSystem.moonMesh, 27.27, 'MOON');
    const sunMesh = heliocentricSolarSystem?.sunMesh || heliocentricSolarSystem?.mesh;
    if (sunMesh) addEntry('sun', 'Sun', sunMesh, null, 'STAR');

    // 1. Register all explicit planetary/lunar/solar spacecraft first
    const allSc = getAllRegisteredSpacecraftEntries();
    for (const sc of allSc) {
      const mesh3D = sc._mesh || sc._satMesh;
      if (!mesh3D) continue;
      addEntry(
        String(sc.id || sc.callSign).toLowerCase(),
        sc.callSign || sc.name || sc.id,
        mesh3D,
        null,
        'SPACECRAFT',
        sc
      );
    }

    // 2. Traverse Three.js scene for all planets, moons, dwarf planets & deep-space probes
    scene.traverse((obj) => {
      if (!obj || seen.has(obj)) return;
      if (obj.renderOrder <= -900) return;

      const rawId =
        obj.userData?.__spaceBodyId ||
        obj.userData?.bodyId ||
        obj.userData?.moonId ||
        obj.userData?.planetId ||
        obj.userData?.probeId ||
        obj.userData?.id ||
        '';
      const rawName = String(obj.name || '').trim();
      const ident = String(rawId || rawName).trim();
      if (!ident) return;

      const isProbeName = /(voyager|new\s*horizons|pioneer|iss|spacecraft|orbiter|probe|telescope|jwst|roman|euclid|soho|bepi|mro|maven|tgo|hope|akatsuki|lro|danuri|capstone|queqiao)/i.test(ident);
      const isMoonTag = Boolean(obj.userData?.moonId || obj.userData?.isMoon || obj.userData?.parentPlanet);
      const hasBodyTag = Boolean(
        obj.userData?.__spaceBodyId ||
        obj.userData?.bodyId ||
        isMoonTag ||
        obj.userData?.planetId ||
        obj.userData?.isCelestialBody ||
        obj.userData?.isSpacecraft ||
        isProbeName
      );

      if (!isProbeName && SKIP_NODE_RE.test(ident)) return;
      if (!hasBodyTag && !obj.isMesh && !obj.isGroup) return;
      if (!hasBodyTag && obj.isGroup && obj.children.length === 0) return;
      if (obj.parent && seen.has(obj.parent)) return;

      const label = obj.userData?.displayName || obj.userData?.label || prettyBodyName(ident);
      const kind = (obj.userData?.isSpacecraft || isProbeName)
        ? 'SPACECRAFT'
        : isMoonTag
          ? 'MOON'
          : 'BODY';
      addEntry(ident.toLowerCase(), label, obj, null, kind, obj.userData?.spacecraftObj || null);
    });

    state.catalogCount = catalog.length;
    state.spacecraftCount = scCount;
    state.moonCount = mnCount;
  }

  function findTargetNearScreenXY(clientX, clientY, maxPx = 54) {
    rebuildTargetCatalog(false);
    const w = window.innerWidth;
    const h = window.innerHeight;
    let best = null;
    let bestScore = maxPx;

    // 1. Check 2D label boxes & markers for active spacecraft first (makes tiny orbiters easy to hit!)
    for (let i = 0; i < catalog.length; i++) {
      const item = catalog[i];
      if (item.kind !== 'SPACECRAFT' || !item.scRef) continue;
      const sc = item.scRef;
      if (!sc._visible2D && !sc._activeNow && !item.obj3D?.visible) continue;
      const b = sc._box;
      if (b && clientX >= b.x - 4 && clientX <= b.x + b.w + 4 && clientY >= b.y - 4 && clientY <= b.y + b.h + 4) {
        item.obj3D.getWorldPosition(tmpPos);
        return { ...item, sx: sc._sx || clientX, sy: sc._sy || clientY, worldPos: tmpPos.clone() };
      }
      if (Number.isFinite(sc._sx) && Number.isFinite(sc._sy)) {
        const d2D = Math.hypot(clientX - sc._sx, clientY - sc._sy);
        if (d2D <= 22) {
          item.obj3D.getWorldPosition(tmpPos);
          return { ...item, sx: sc._sx, sy: sc._sy, worldPos: tmpPos.clone() };
        }
      }
    }

    // 2. Project all visible 3D spacecraft, moons & planets into screen space
    for (let i = 0; i < catalog.length; i++) {
      const item = catalog[i];
      if (!item.obj3D) continue;
      // Check visibility up ancestor chain
      let vis = true;
      let cur = item.obj3D;
      while (cur) {
        if (cur.visible === false) { vis = false; break; }
        cur = cur.parent;
      }
      if (!vis) continue;

      item.obj3D.getWorldPosition(tmpPos);
      tmpProj.copy(tmpPos).project(camera);
      if (tmpProj.z < -1.0 || tmpProj.z > 1.0) continue;

      const sx = (tmpProj.x * 0.5 + 0.5) * w;
      const sy = (-tmpProj.y * 0.5 + 0.5) * h;
      if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;

      const dPx = Math.hypot(clientX - sx, clientY - sy);
      // Give spacecraft and moons priority over their huge parent planet when cursor is near them
      const priorityBias = item.kind === 'SPACECRAFT' ? -14.0 : item.kind === 'MOON' ? -8.0 : 0.0;
      const effectiveScore = dPx + priorityBias;
      if (dPx <= maxPx && effectiveScore < bestScore) {
        bestScore = effectiveScore;
        best = { ...item, sx, sy, worldPos: tmpPos.clone() };
      }
    }
    return best;
  }

  function clearCustomLock() {
    if (state.activeCustomLock) {
      state.activeCustomLock = null;
      updateCloseUpActionButtons();
    }
  }

  function engageCustomObjectLock(item) {
    if (!item || !item.obj3D) return false;
    item.obj3D.updateWorldMatrix(true, true);
    item.obj3D.getWorldPosition(tmpPos);
    const isSc = item.kind === 'SPACECRAFT';
    const r = Math.max(isSc ? 0.015 : 0.005, item.radius || estimateObjectRadius(item.obj3D, isSc));
    const initialDist = isSc ? Math.max(0.06, r * 3.8) : Math.max(0.02, r * 2.8);

    tmpDir.subVectors(camera.position, tmpPos);
    if (tmpDir.lengthSq() < 1e-8) tmpDir.set(0.62, 0.35, 0.70);
    tmpDir.normalize();

    const pitch = Math.asin(THREE.MathUtils.clamp(tmpDir.y, -0.92, 0.92));
    const yaw = Math.atan2(tmpDir.z, tmpDir.x);

    state.activeCustomLock = {
      id: item.id,
      label: item.label,
      kind: item.kind,
      obj3D: item.obj3D,
      scRef: item.scRef || null,
      radius: r,
      dist: initialDist,
      yaw,
      pitch
    };
    updateCloseUpActionButtons();
    console.log(`[UNIVERSAL ZOOM REV 12.47] Close-up lock on ${item.kind}: ${item.label} (r=${r.toFixed(4)}, dist=${initialDist.toFixed(4)}).`);
    return true;
  }

  function activateParentContext(parentCtx) {
    const p = String(parentCtx || '').toUpperCase();
    if (!p || getUiContext() === p) return false;
    if (p === 'MOON') {
      document.getElementById('btn-focus-moon')?.click();
      return true;
    }
    if (p === 'MERCURY') {
      document.getElementById('btn-focus-mercury')?.click();
      return true;
    }
    if (p === 'VENUS') {
      document.getElementById('btn-focus-venus')?.click();
      return true;
    }
    if (p === 'MARS') {
      if (typeof window.__activateMarsView === 'function') window.__activateMarsView();
      else document.getElementById('btn-focus-mars')?.click();
      return true;
    }
    if (p === 'JUPITER') {
      const nav = getNav();
      if (nav && typeof nav.focusBody === 'function') { nav.focusBody('jupiter'); return true; }
      return false;
    }
    if (p === 'SUN') {
      if (typeof window.__activateSunSpotsView === 'function') window.__activateSunSpotsView();
      else document.getElementById('btn-focus-sun')?.click();
      return true;
    }
    return false;
  }

  function focusAnyObject(target) {
    if (!target) return false;
    const idRaw = String(target.id || '').trim();
    const idLow = idRaw.toLowerCase();
    const labelLow = String(target.label || '').trim().toLowerCase();

    // 1. If target is ANY spacecraft, switch to its parent planet/Sun if needed, then lock directly onto the 3D spacecraft!
    if (target.kind === 'SPACECRAFT') {
      const parentCtx = target.scRef?._parentCtx;
      if (parentCtx && getUiContext() !== parentCtx) {
        activateParentContext(parentCtx);
        setTimeout(() => {
          rebuildTargetCatalog(true);
          const refreshed = catalog.find((c) => c.id === idLow) || target;
          engageCustomObjectLock(refreshed);
        }, 90);
        return true;
      }
      return engageCustomObjectLock(target);
    }

    clearCustomLock();

    // 2. Primary planet/moon shortcuts
    if (idLow === 'moon') {
      const btn = document.getElementById('btn-focus-moon');
      if (btn) { btn.click(); return true; }
    }
    if (idLow === 'mercury') {
      const btn = document.getElementById('btn-focus-mercury');
      if (btn) { btn.click(); return true; }
    }
    if (idLow === 'venus') {
      const btn = document.getElementById('btn-focus-venus');
      if (btn) { btn.click(); return true; }
    }
    if (idLow === 'mars') {
      if (typeof window.__activateMarsView === 'function') { window.__activateMarsView(); return true; }
      const btn = document.getElementById('btn-focus-mars');
      if (btn) { btn.click(); return true; }
    }
    if (idLow === 'sun') {
      if (typeof window.__activateSunSpotsView === 'function') { window.__activateSunSpotsView(); return true; }
      const btn = document.getElementById('btn-focus-sun');
      if (btn) { btn.click(); return true; }
    }

    // 3. Unified Space Navigator focus methods (works for ALL planets, moons & dwarf planets)
    const nav = getNav();
    if (nav) {
      const candidates = [idLow, idRaw, labelLow];
      for (const fnName of ['focusBody', 'selectBody', 'focusObject', 'flyToBody', 'setFocusBody']) {
        if (typeof nav[fnName] === 'function') {
          for (const cand of candidates) {
            if (!cand) continue;
            try {
              const out = nav[fnName](cand);
              if (out !== false) return true;
            } catch (_e) {}
          }
        }
      }
    }

    // 4. Saturn Cassini-imaged moons bar button
    const satBtn = document.querySelector(`[data-saturn-jump="${CSS.escape(idLow)}"]`);
    if (satBtn) {
      satBtn.click();
      return true;
    }

    // 5. Solar System Explorer row or moon chip
    const ssChips = document.querySelectorAll('#ss-list-body .ss-row, #ss-list-body .ss-moon-chip');
    for (const el of ssChips) {
      const dId = String(el.dataset.bodyId || el.dataset.moonId || el.dataset.id || '').toLowerCase();
      const txt = String(el.textContent || '').trim().toLowerCase();
      if ((dId && (dId === idLow || dId === labelLow)) || txt === labelLow || txt.startsWith(labelLow + ' ')) {
        el.click();
        return true;
      }
    }

    if (idLow === 'earth') {
      const btn = document.getElementById('btn-space-return-earth') || document.getElementById('btn-focus-earth');
      if (btn) { btn.click(); return true; }
    }

    // 6. Direct 3D close-up lock fallback (works for ANY moon, comet, or KBO!)
    return engageCustomObjectLock(target);
  }

  function transitionTo250AU(immediateMax = false) {
    const now = performance.now();
    if (now - state.lastTransitionMs < 450) return;
    state.lastTransitionMs = now;
    state.outwardOverScrollCount = 0;
    clearCustomLock();

    const ctx = getUiContext();
    if (ctx !== 'OVERVIEW_250AU') {
      const btn250 =
        document.getElementById('btn-space-overview-250') ||
        document.getElementById('btn-hud-return-250au');
      const nav = getNav();
      if (btn250) {
        btn250.click();
      } else if (nav && typeof nav.focusSolarOverview250Au === 'function') {
        nav.focusSolarOverview250Au();
      } else if (nav && typeof nav.setOverview250 === 'function') {
        nav.setOverview250(true);
      } else {
        document.body.dataset.uiContext = 'OVERVIEW_250AU';
      }
    }

    const oneAu = measureOneAuUnits();
    const target250Units = 250.0 * oneAu;
    const sunObj = heliocentricSolarSystem?.sunMesh || heliocentricSolarSystem?.mesh;
    const sunPos = sunObj ? sunObj.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 0, 0);

    setTimeout(() => {
      const curOffset = tmpDir.subVectors(camera.position, sunPos);
      const curDist = curOffset.length();
      if (curDist < 10) {
        curOffset.set(0.0, 0.52, 0.85).normalize();
      } else {
        curOffset.normalize();
      }
      if (immediateMax || curDist < target250Units * 0.92) {
        const nextDist = immediateMax
          ? target250Units
          : Math.min(target250Units, Math.max(curDist * 1.45, oneAu * 3.5));
        camera.position.copy(sunPos).addScaledVector(curOffset, nextDist);
        camera.lookAt(sunPos);
      }
    }, 40);
  }

  // Inject "Zoom In Close" / "Release Close-Up" button directly into #selected-card
  function updateCloseUpActionButtons() {
    const card = document.getElementById('selected-card');
    if (!card || card.style.display === 'none') return;

    let bar = document.getElementById('uzoom-card-action-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'uzoom-card-action-bar';
      bar.style.cssText = 'display:flex; gap:6px; flex-wrap:wrap; margin-top:7px; padding-top:6px; border-top:1px solid rgba(148,163,184,0.22);';
      card.appendChild(bar);
    }

    const titleTxt = document.getElementById('card-name')?.textContent || '';
    const ctx = getUiContext();
    const isSpaceOrMoon = ctx !== 'EARTH' || /🛰️|🌕|LRO|CHANDRAYAAN|DANURI|QUEQIAO|CAPSTONE|ARTEMIS|TIANDU/i.test(titleTxt);

    if (!isSpaceOrMoon && !state.activeCustomLock) {
      bar.style.display = 'none';
      return;
    }
    bar.style.display = 'flex';
    bar.innerHTML = '';

    const btnZoomIn = document.createElement('button');
    btnZoomIn.className = 'btn-toggle active';
    btnZoomIn.style.cssText = 'padding:4px 9px; font-size:10px; border-color:#38bdf8; color:#fde047;';
    btnZoomIn.textContent = '🔭 Zoom In Close';
    btnZoomIn.title = 'Lock camera onto this spacecraft or moon for close-up 3D inspection';
    btnZoomIn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      // Match selected card title against spacecraft or moon catalog
      rebuildTargetCatalog(true);
      const clean = titleTxt.replace(/\[.*?\]/g, '').replace(/🛰️|🌕|🚗/g, '').trim().toLowerCase();
      const hit = catalog.find((c) => clean.includes(c.label.toLowerCase()) || clean.includes(c.id.toLowerCase()))
        || state.hoveredTarget;
      if (hit) focusAnyObject(hit);
    });
    bar.appendChild(btnZoomIn);

    if (state.activeCustomLock) {
      const btnRelease = document.createElement('button');
      btnRelease.className = 'btn-toggle';
      btnRelease.style.cssText = 'padding:4px 9px; font-size:10px; border-color:#f59e0b; color:#fde68a;';
      btnRelease.textContent = '↩️ Zoom Out to Parent';
      btnRelease.title = 'Release close-up lock and return to parent planet or Sun';
      btnRelease.addEventListener('click', (ev) => {
        ev.stopPropagation();
        clearCustomLock();
      });
      bar.appendChild(btnRelease);
    }

    const btn250 = document.createElement('button');
    btn250.className = 'btn-toggle';
    btn250.style.cssText = 'padding:4px 9px; font-size:10px; border-color:#4ade80; color:#bbf7d0;';
    btn250.textContent = '🌌 250 AU';
    btn250.title = 'Zoom all the way out to 250 AU Solar System Overview';
    btn250.addEventListener('click', (ev) => {
      ev.stopPropagation();
      transitionTo250AU(true);
    });
    bar.appendChild(btn250);
  }

  const cardEl = document.getElementById('selected-card');
  if (cardEl) {
    new MutationObserver(() => updateCloseUpActionButtons()).observe(cardEl, {
      attributes: true,
      attributeFilter: ['style'],
      childList: true,
      subtree: true
    });
  }

  // Inject quick 250 AU pill in #clean-space-pill
  function enhanceCleanSpacePill() {
    const pill = document.getElementById('clean-space-pill');
    if (!pill || document.getElementById('btn-clean-zoom-250au')) return;
    const btn250 = document.createElement('button');
    btn250.id = 'btn-clean-zoom-250au';
    btn250.className = 'clean-pill-btn';
    btn250.style.cssText = 'color:#bbf7d0; border-color:#4ade80;';
    btn250.textContent = '🔭 250 AU';
    btn250.title = 'Zoom all the way out to 250 AU Solar System Overview';
    btn250.addEventListener('click', (e) => {
      e.stopPropagation();
      transitionTo250AU(true);
    });
    pill.appendChild(btn250);
  }
  enhanceCleanSpacePill();

  // Double-click ANY spacecraft or moon in any view to zoom right in on it
  renderer.domElement.addEventListener('dblclick', (e) => {
    const ctx = getUiContext();
    if (ctx === 'EARTH' && cameraState && Math.exp(cameraState.logAlt) < 25.0) return;

    const hit = findTargetNearScreenXY(e.clientX, e.clientY, 58);
    if (hit) {
      e.stopImmediatePropagation();
      focusAnyObject(hit);
    }
  }, true);

  // Capture-phase drag orbit while locked onto a spacecraft or moon
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (!state.activeCustomLock) return;
    state.isDraggingCustom = true;
    state.dragStartX = e.clientX;
    state.dragStartY = e.clientY;
    e.stopImmediatePropagation();
  }, true);

  window.addEventListener('pointermove', (e) => {
    if (state.isDraggingCustom && state.activeCustomLock) {
      const dx = e.clientX - state.dragStartX;
      const dy = e.clientY - state.dragStartY;
      state.dragStartX = e.clientX;
      state.dragStartY = e.clientY;
      state.activeCustomLock.yaw -= dx * 0.007;
      state.activeCustomLock.pitch = THREE.MathUtils.clamp(
        state.activeCustomLock.pitch + dy * 0.007,
        -1.45,
        1.45
      );
      e.stopImmediatePropagation();
      return;
    }

    const ctx = getUiContext();
    if (ctx === 'EARTH') {
      state.hoveredTarget = null;
      return;
    }
    state.hoveredTarget = findTargetNearScreenXY(e.clientX, e.clientY, 46);
  }, true);

  window.addEventListener('pointerup', (e) => {
    if (state.isDraggingCustom) {
      state.isDraggingCustom = false;
      e.stopImmediatePropagation();
    }
  }, true);

  // Capture-phase Wheel Handler:
  // 1. When locked onto a spacecraft/moon -> full zoom control down to 1.045x radius,
  //    and smooth release back to parent planet when scrolling far out.
  // 2. When scrolling IN over any spacecraft or moon -> steers & locks right onto it.
  // 3. When scrolling OUT past outer boundary in any view -> hands off to 250 AU.
  renderer.domElement.addEventListener('wheel', (e) => {
    const dy = Number(e.deltaY || 0);
    if (Math.abs(dy) < 0.01) return;

    const ctx = getUiContext();
    const oneAu = measureOneAuUnits();

    // A. Locked close-up inspection of a spacecraft or moon
    if (state.activeCustomLock) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const lk = state.activeCustomLock;
      const factor = dy > 0 ? 1.18 : 0.82;
      lk.dist *= factor;
      const minD = lk.kind === 'SPACECRAFT'
        ? Math.max(0.018, lk.radius * 1.35)
        : Math.max(0.006, lk.radius * 1.045);
      if (lk.dist < minD) lk.dist = minD;

      const releaseThresh = lk.kind === 'SPACECRAFT'
        ? Math.max(lk.radius * 26.0, 2.2)
        : Math.max(lk.radius * 22.0, 3.5);
      if (dy > 0 && lk.dist > releaseThresh) {
        clearCustomLock();
        if (e.shiftKey) transitionTo250AU(false);
      }
      return;
    }

    // B. ZOOMING OUT (dy > 0) -> Escape local view into 250 AU Overview
    if (dy > 0) {
      const now = performance.now();
      if (now - state.lastOutwardScrollMs > 900) {
        state.outwardOverScrollCount = 0;
      }
      state.lastOutwardScrollMs = now;

      if (ctx === 'EARTH' && cameraState) {
        const targetAlt = Math.exp(cameraState.targetLogAlt || cameraState.logAlt || 0);
        if (targetAlt >= 2200.0) {
          state.outwardOverScrollCount++;
          if (state.outwardOverScrollCount >= 2 || e.shiftKey) {
            transitionTo250AU(false);
          }
        }
        return;
      }

      if ((ctx === 'MOON' || ctx === 'CISLUNAR') && lunarCameraState) {
        const mAlt = Number(lunarCameraState.targetMoonAltUnits || lunarCameraState.moonAltUnits || 0);
        if (mAlt >= 1200.0) {
          state.outwardOverScrollCount++;
          if (state.outwardOverScrollCount >= 2 || e.shiftKey) {
            transitionTo250AU(false);
          }
        }
        return;
      }

      if (ctx === 'OVERVIEW_250AU') {
        const sunObj = heliocentricSolarSystem?.sunMesh || heliocentricSolarSystem?.mesh;
        const sunPos = sunObj ? sunObj.getWorldPosition(tmpPos) : tmpPos.set(0, 0, 0);
        const curDist = camera.position.distanceTo(sunPos);
        const maxOverviewDist = 260.0 * oneAu;
        if (curDist < maxOverviewDist) {
          const nextDist = Math.min(maxOverviewDist, curDist * 1.16);
          tmpDir.subVectors(camera.position, sunPos).normalize();
          if (tmpDir.lengthSq() < 0.01) tmpDir.set(0, 0.5, 0.86).normalize();
          camera.position.copy(sunPos).addScaledVector(tmpDir, nextDist);
        }
        return;
      }

      const nav = getNav();
      const focusedId = String(nav?.focusedBodyId || nav?.targetId || ctx).toLowerCase();
      rebuildTargetCatalog(false);
      const bodyEntry = catalog.find((c) => c.id === focusedId);
      const bodyPos = bodyEntry ? bodyEntry.obj3D.getWorldPosition(tmpPos) : tmpPos.set(0, 0, 0);
      const bodyR = bodyEntry ? bodyEntry.radius : 1.0;
      const distToBody = camera.position.distanceTo(bodyPos);

      const escapeThresh = focusedId === 'sun'
        ? oneAu * 18.0
        : Math.max(bodyR * 28.0, oneAu * 0.25);

      if (distToBody >= escapeThresh) {
        state.outwardOverScrollCount++;
        if (state.outwardOverScrollCount >= 2 || e.shiftKey) {
          transitionTo250AU(false);
        }
      }
      return;
    }

    // C. ZOOMING IN (dy < 0) -> Steer & lock onto ANY spacecraft, moon, or planet under cursor
    state.outwardOverScrollCount = 0;

    if (ctx === 'OVERVIEW_250AU') {
      const target = findTargetNearScreenXY(e.clientX, e.clientY, 58);
      if (!target) return;

      target.obj3D.getWorldPosition(tmpPos);
      const distToTarget = camera.position.distanceTo(tmpPos);
      const lockThreshold = target.kind === 'SPACECRAFT'
        ? Math.max(target.radius * 35.0, oneAu * 0.02)
        : Math.max(target.radius * 22.0, oneAu * 0.012);

      tmpDir.subVectors(tmpPos, camera.position);
      camera.position.addScaledVector(tmpDir.normalize(), distToTarget * 0.24);
      camera.lookAt(tmpPos);

      if (distToTarget <= lockThreshold) {
        focusAnyObject(target);
      }
      return;
    }

    // In Moon, Sun, Mercury, Venus, Mars, Jupiter, or Saturn view: zooming in over ANY spacecraft or moon locks right onto it!
    if (ctx !== 'EARTH') {
      const subHit = findTargetNearScreenXY(e.clientX, e.clientY, 44);
      const nav = getNav();
      const focusedId = String(nav?.focusedBodyId || nav?.targetId || ctx).toLowerCase();
      if (subHit && subHit.id !== focusedId && subHit.id !== 'sun') {
        subHit.obj3D.getWorldPosition(tmpPos);
        const dSub = camera.position.distanceTo(tmpPos);
        const triggerDist = subHit.kind === 'SPACECRAFT'
          ? Math.max(subHit.radius * 45.0, 6.0)
          : Math.max(subHit.radius * 20.0, 3.0);
        if (dSub <= triggerDist) {
          e.preventDefault();
          e.stopImmediatePropagation();
          focusAnyObject(subHit);
        }
      }
    }
  }, { capture: true, passive: false });

  // Render hook: keep camera locked onto moving spacecraft/moon and prevent near-plane clipping
  const prevRender = renderer.render.bind(renderer);
  let frameTick = 0;

  renderer.render = function renderWithUniversalZoom(scn, cam) {
    frameTick++;
    const ctx = getUiContext();

    if (state.activeCustomLock && state.activeCustomLock.obj3D) {
      const lk = state.activeCustomLock;
      lk.obj3D.updateWorldMatrix(true, false);
      lk.obj3D.getWorldPosition(tmpPos);
      const cosP = Math.cos(lk.pitch);
      const ox = lk.dist * cosP * Math.cos(lk.yaw);
      const oy = lk.dist * Math.sin(lk.pitch);
      const oz = lk.dist * cosP * Math.sin(lk.yaw);
      cam.position.set(tmpPos.x + ox, tmpPos.y + oy, tmpPos.z + oz);
      cam.lookAt(tmpPos);
    }

    if (ctx !== 'EARTH' && cam && cam.isPerspectiveCamera) {
      let minClearance = Infinity;
      if (state.activeCustomLock) {
        minClearance = Math.max(0.0005, state.activeCustomLock.dist - state.activeCustomLock.radius);
      } else if (state.hoveredTarget) {
        state.hoveredTarget.obj3D.getWorldPosition(tmpPos);
        minClearance = Math.max(0.001, cam.position.distanceTo(tmpPos) - state.hoveredTarget.radius);
      }
      if (Number.isFinite(minClearance)) {
        const desiredNear = THREE.MathUtils.clamp(minClearance * 0.10, 0.0001, 0.5);
        if (Math.abs(cam.near - desiredNear) > desiredNear * 0.25) {
          cam.near = desiredNear;
          cam.updateProjectionMatrix();
        }
      }
    }

    if ((frameTick & 31) === 0) {
      window.__UNIVERSAL_ZOOM_DIAG = {
        rev: state.rev,
        uiContext: ctx,
        oneAuUnits: Math.round(state.oneAuUnits),
        catalogObjects: state.catalogCount,
        spacecraftTracked: state.spacecraftCount,
        moonsTracked: state.moonCount,
        hoveredTarget: state.hoveredTarget ? `${state.hoveredTarget.label} (${state.hoveredTarget.kind})` : null,
        customLock: state.activeCustomLock
          ? { id: state.activeCustomLock.id, label: state.activeCustomLock.label, kind: state.activeCustomLock.kind, dist: Number(state.activeCustomLock.dist.toFixed(4)) }
          : null
      };
    }

    return prevRender(scn, cam);
  };

  window.__zoomTo250AU = () => transitionTo250AU(true);
  window.__zoomInOnObject = (query) => {
    rebuildTargetCatalog(true);
    const q = String(query || '').trim().toLowerCase();
    if (!q) return false;
    const match = catalog.find((c) => c.id === q || c.label.toLowerCase() === q)
      || catalog.find((c) => c.id.includes(q) || c.label.toLowerCase().includes(q));
    if (match) return focusAnyObject(match);
    return false;
  };

  setTimeout(() => rebuildTargetCatalog(true), 1200);
  console.log('[UNIVERSAL ZOOM REV 12.47] Any spacecraft & moon close-up zoom-in + 250 AU zoom-out active.');
}
