/**
 * @file earth_fps_governor_engine.js
 * @module EarthFpsGovernorEngine
 * @description
 * Adaptive 4-Tier (`NORMAL`, `MODERATE`, `HEAVY`, `ECO`) Earth FPS Governor.
 *
 * Responsibilities:
 * 1. Measures exponential moving-average frame time (`emaFps`) and counts active heavy Earth
 *    weather/RF/3D layers (`HEAVY_LAYER_BUTTON_IDS`).
 * 2. Dynamically scales GPU streamline `BufferGeometry.drawRange` budgets (Ocean Currents,
 *    Jet Stream, 850 hPa LLJ, AR/IVT), skips redundant `#am-labels-canvas` 2D redraws on idle
 *    frames while preserving the rendered bitmap, and caps WebGL `devicePixelRatio` under load.
 */

const HEAVY_LAYER_BUTTON_IDS = [
  'btn-wx-ocean',
  'btn-wx-jetstream',
  'btn-wx-llj850',
  'btn-wx-ivt',
  'btn-wx-500hpa',
  'btn-wx-mslp',
  'btn-wx-vortex',
  'btn-wx-mrms',
  'btn-wx-glm',
  'btn-wx-lightning',
  'btn-wx-conv',
  'btn-wx-spc',
  'btn-wx-tropical',
  'btn-wx-flooding',
  'btn-wx-auroras',
  'btn-wx-temps',
  'btn-wx-wind',
  'btn-wx-fronts',
  'btn-shipping-ais',
  'btn-cyber-attacks',
  'btn-adsb',
  'btn-track-starlink',
  'btn-track-csshq',
  'btn-track-noaa-wx',
  'btn-telecom-cables',
  'btn-military-conflicts',
  'btn-overlay-infra',
  'btn-osm-3d',
  'btn-traffic-master',
  'btn-traffic-flow',
  'btn-traffic-ohgo-incidents',
  'btn-traffic-ohgo-cameras'
];

const TIER_CONFIG = [
  // T0: Normal — full fidelity
  { tier: 0, name: 'NORMAL',   density: 1.00, moveStride2D: 1, idleStride2D: 1, maxDpr: 2.50, color: '#fde68a', border: '#f59e0b' },
  // T1: Moderate — slight streamline trim + idle 2D canvas throttling
  { tier: 1, name: 'MODERATE', density: 0.72, moveStride2D: 1, idleStride2D: 3, maxDpr: 1.75, color: '#7dd3fc', border: '#38bdf8' },
  // T2: Heavy — half streamline budget + 2D stride + mild DPR cap
  { tier: 2, name: 'HEAVY',    density: 0.48, moveStride2D: 2, idleStride2D: 4, maxDpr: 1.25, color: '#fbbf24', border: '#f59e0b' },
  // T3: Eco — aggressive streamline + 2D stride + 1.0 DPR cap
  { tier: 3, name: 'ECO',      density: 0.30, moveStride2D: 3, idleStride2D: 6, maxDpr: 1.00, color: '#fda4af', border: '#f43f5e' }
];

function isBtnActive(id) {
  const el = document.getElementById(id);
  if (!el || !el.classList) return false;
  for (const c of el.classList) {
    if (c === 'active' || c.endsWith('-active')) return true;
  }
  return false;
}

function countActiveHeavyEarthLayers() {
  let n = 0;
  for (let i = 0; i < HEAVY_LAYER_BUTTON_IDS.length; i++) {
    if (isBtnActive(HEAVY_LAYER_BUTTON_IDS[i])) n++;
  }
  return n;
}

function isSkyOrBuildingNode(node) {
  let cur = node;
  while (cur) {
    if (cur.renderOrder <= -900) return true;
    const nm = String(cur.name || '').toLowerCase();
    if (nm.includes('sky') || nm.includes('star') || nm.includes('milky') || nm.includes('building') || nm.includes('space')) {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}

export function initEarthFpsGovernorEngine({
  scene,
  camera,
  renderer,
  labelsCanvas,
  labelsCtx
}) {
  if (window.__EARTH_FPS_GOVERNOR_INIT || !scene || !camera || !renderer) return;
  window.__EARTH_FPS_GOVERNOR_INIT = true;

  const baseDpr = Math.min(window.devicePixelRatio || 1, 2.5);
  let appliedDpr = baseDpr;
  let lastDprChangeMs = 0;

  const state = {
    enabled: true,
    tier: 0,
    emaMs: 16.67,
    emaFps: 60.0,
    activeLayers: 0,
    cameraMoving: false,
    lastMoveMs: 0,
    frameIndex: 0,
    skip2DThisFrame: false,
    skipped2DFrames: 0,
    rendered2DFrames: 0,
    trackedStreamlines: 0,
    lastTierChangeMs: 0,
    lastScanMs: 0,
    lastRenderMs: performance.now(),
    lastHudMs: 0
  };

  let prevCamX = NaN, prevCamY = NaN, prevCamZ = NaN;
  let prevQx = NaN, prevQy = NaN, prevQz = NaN, prevQw = NaN;

  // Map<THREE.BufferGeometry, { fullCount: number, isLineSegments: boolean }>
  const trackedGeos = new Map();

  function scanStreamlineGeometries(scn) {
    trackedGeos.clear();
    if (!scn) return;
    scn.traverse((obj) => {
      if (!obj || !obj.visible || !obj.geometry) return;
      if (!obj.isLineSegments && !obj.isPoints) return;
      if (isSkyOrBuildingNode(obj)) return;

      const geo = obj.geometry;
      const posAttr = geo.attributes && geo.attributes.position;
      if (!posAttr || posAttr.count < 2000) return;

      // Preserve the geometry's true full count once on first discovery
      if (geo.userData.__govFullCount === undefined) {
        const curCount = geo.drawRange && Number.isFinite(geo.drawRange.count) && geo.drawRange.count < posAttr.count
          ? geo.drawRange.count
          : posAttr.count;
        geo.userData.__govFullCount = Math.max(curCount, posAttr.count);
      }
      trackedGeos.set(geo, {
        fullCount: geo.userData.__govFullCount,
        isLineSegments: Boolean(obj.isLineSegments)
      });
    });
    state.trackedStreamlines = trackedGeos.size;
  }

  function applyStreamlineDensity(density) {
    for (const [geo, info] of trackedGeos.entries()) {
      if (!geo || !geo.drawRange) continue;
      if (density >= 0.999) {
        geo.setDrawRange(0, info.fullCount);
      } else {
        let target = Math.max(200, Math.floor(info.fullCount * density));
        if (info.isLineSegments) target = Math.max(2, target - (target % 2));
        geo.setDrawRange(0, Math.min(info.fullCount, target));
      }
    }
  }

  function applyPixelRatio(maxDpr, nowMs) {
    const desired = Math.min(baseDpr, maxDpr);
    if (Math.abs(desired - appliedDpr) < 0.05) return;
    if (nowMs - lastDprChangeMs < 1800 && desired < appliedDpr) return;
    if (nowMs - lastDprChangeMs < 3500 && desired > appliedDpr) return;
    appliedDpr = desired;
    lastDprChangeMs = nowMs;
    renderer.setPixelRatio(appliedDpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }

  function restoreFullQuality() {
    if (state.tier !== 0) {
      state.tier = 0;
      applyStreamlineDensity(1.0);
    }
    if (Math.abs(appliedDpr - baseDpr) > 0.05) {
      appliedDpr = baseDpr;
      renderer.setPixelRatio(baseDpr);
      renderer.setSize(window.innerWidth, window.innerHeight, false);
    }
    state.skip2DThisFrame = false;
  }

  function evaluateTier(nowMs) {
    const fps = state.emaFps;
    const layers = state.activeLayers;

    let desired = 0;
    if (fps < 22 || layers >= 8) desired = 3;
    else if (fps < 34 || layers >= 5) desired = 2;
    else if (fps < 48 || layers >= 3) desired = 1;

    // Hysteresis: step UP immediately under load, step DOWN only after 2.5s of headroom
    if (desired > state.tier) {
      if (nowMs - state.lastTierChangeMs > 600) {
        state.tier = desired;
        state.lastTierChangeMs = nowMs;
      }
    } else if (desired < state.tier) {
      const recoveryMargin = state.tier === 3 ? 28 : state.tier === 2 ? 40 : 53;
      if (fps >= recoveryMargin && nowMs - state.lastTierChangeMs > 2500) {
        state.tier = desired;
        state.lastTierChangeMs = nowMs;
      }
    }
  }

  function updateHudBadge(nowMs) {
    if (nowMs - state.lastHudMs < 450) return;
    state.lastHudMs = nowMs;
    const pill = document.getElementById('fps-counter');
    if (!pill) return;

    const cfg = TIER_CONFIG[state.tier] || TIER_CONFIG[0];
    pill.style.cursor = 'pointer';
    if (!state.enabled) {
      pill.style.borderColor = '#64748b';
      pill.style.color = '#cbd5e1';
      pill.title = 'Adaptive FPS Governor: OFF (Click to re-enable)';
      return;
    }

    pill.style.borderColor = cfg.border;
    pill.style.color = cfg.color;
    const suffix = state.tier > 0 ? ` • T${state.tier}` : '';
    const baseText = `${Math.round(state.emaFps)} FPS${suffix}`;
    if (pill.textContent !== baseText) {
      pill.textContent = baseText;
    }
    pill.title =
      `Adaptive FPS Governor: ON (${cfg.name})\n` +
      `Layers: ${state.activeLayers} • Streamlines: ${Math.round(cfg.density * 100)}% • DPR: ${appliedDpr.toFixed(2)}x\n` +
      `Click to toggle Adaptive Throttling ON/OFF`;
  }

  function syncDiagnostics() {
    const cfg = TIER_CONFIG[state.tier] || TIER_CONFIG[0];
    window.__EARTH_FPS_GOVERNOR_DIAG = {
      rev: '12.44',
      enabled: state.enabled,
      tier: state.tier,
      tierName: cfg.name,
      emaFps: Number(state.emaFps.toFixed(1)),
      activeLayers: state.activeLayers,
      cameraMoving: state.cameraMoving,
      streamlineDensityPct: Math.round(cfg.density * 100),
      trackedStreamlines: state.trackedStreamlines,
      appliedDpr: Number(appliedDpr.toFixed(2)),
      overlayStride: state.cameraMoving ? cfg.moveStride2D : cfg.idleStride2D,
      rendered2DFrames: state.rendered2DFrames,
      skipped2DFrames: state.skipped2DFrames
    };
  }

  // Click #fps-counter to toggle Adaptive Governor ON / OFF
  document.getElementById('fps-counter')?.addEventListener('click', () => {
    state.enabled = !state.enabled;
    if (!state.enabled) {
      restoreFullQuality();
    }
    updateHudBadge(performance.now() + 500);
    syncDiagnostics();
    console.log(`[EARTH FPS GOVERNOR REV 12.44] Adaptive throttling ${state.enabled ? 'ENABLED' : 'DISABLED'}.`);
  });

  // Intercept #am-labels-canvas 2D context so skipped frames preserve the previous
  // frame cleanly without clearing or running expensive Skia fillText/stroke calls
  if (labelsCtx && !labelsCtx.__govPatched) {
    labelsCtx.__govPatched = true;
    const origClearRect = labelsCtx.clearRect.bind(labelsCtx);
    let skippingCtx = false;

    labelsCtx.clearRect = function guardedClearRect(x, y, w, h) {
      const isEarth = document.body?.dataset?.uiContext === 'EARTH';
      if (isEarth && state.enabled && state.skip2DThisFrame) {
        skippingCtx = true;
        return;
      }
      skippingCtx = false;
      return origClearRect(x, y, w, h);
    };

    const noopWhenSkipped = [
      'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo',
      'quadraticCurveTo', 'bezierCurveTo', 'rect', 'stroke', 'fill',
      'fillRect', 'strokeRect', 'fillText', 'strokeText', 'drawImage',
      'setLineDash'
    ];
    for (const fnName of noopWhenSkipped) {
      if (typeof labelsCtx[fnName] !== 'function') continue;
      const origFn = labelsCtx[fnName].bind(labelsCtx);
      labelsCtx[fnName] = function guardedDraw(...args) {
        if (skippingCtx) return;
        return origFn(...args);
      };
    }

    const origMeasure = labelsCtx.measureText.bind(labelsCtx);
    labelsCtx.measureText = function guardedMeasureText(txt) {
      if (skippingCtx) return { width: String(txt || '').length * 5.8 };
      return origMeasure(txt);
    };
  }

  // Wrap renderer.render to update frame telemetry, camera motion & streamline drawRanges
  const prevRender = renderer.render.bind(renderer);
  renderer.render = function renderWithEarthFpsGovernor(scn, cam) {
    const nowMs = performance.now();
    const dt = nowMs - state.lastRenderMs;
    state.lastRenderMs = nowMs;

    if (dt > 1 && dt < 500) {
      state.emaMs = state.emaMs * 0.90 + dt * 0.10;
      state.emaFps = Math.min(144, 1000.0 / Math.max(4.0, state.emaMs));
    }

    const isEarth = document.body?.dataset?.uiContext === 'EARTH';
    if (!isEarth || !state.enabled) {
      restoreFullQuality();
      return prevRender(scn, cam);
    }

    state.frameIndex++;

    // Detect camera motion directly from Three.js camera transform
    if (cam && cam.position && cam.quaternion) {
      const dx = cam.position.x - prevCamX;
      const dy = cam.position.y - prevCamY;
      const dz = cam.position.z - prevCamZ;
      const qDot = Math.abs(
        cam.quaternion.x * prevQx +
        cam.quaternion.y * prevQy +
        cam.quaternion.z * prevQz +
        cam.quaternion.w * prevQw
      );
      const moved = Number.isNaN(prevCamX) || (dx * dx + dy * dy + dz * dz > 1e-7) || (qDot < 0.9999995);
      if (moved) {
        state.lastMoveMs = nowMs;
      }
      state.cameraMoving = (nowMs - state.lastMoveMs) < 180;
      prevCamX = cam.position.x; prevCamY = cam.position.y; prevCamZ = cam.position.z;
      prevQx = cam.quaternion.x; prevQy = cam.quaternion.y; prevQz = cam.quaternion.z; prevQw = cam.quaternion.w;
    }

    // Re-scan active layers & streamline geometries once per second
    if (nowMs - state.lastScanMs > 900) {
      state.lastScanMs = nowMs;
      state.activeLayers = countActiveHeavyEarthLayers();
      scanStreamlineGeometries(scn);
      evaluateTier(nowMs);
    }

    const cfg = TIER_CONFIG[state.tier] || TIER_CONFIG[0];
    applyStreamlineDensity(cfg.density);
    applyPixelRatio(cfg.maxDpr, nowMs);

    const stride2D = state.cameraMoving ? cfg.moveStride2D : cfg.idleStride2D;
    state.skip2DThisFrame = stride2D > 1 && (state.frameIndex % stride2D !== 0);
    if (state.skip2DThisFrame) state.skipped2DFrames++;
    else state.rendered2DFrames++;

    updateHudBadge(nowMs);
    if ((state.frameIndex & 31) === 0) syncDiagnostics();

    return prevRender(scn, cam);
  };

  window.__EARTH_FPS_GOVERNOR = {
    isSkipping2D: () => Boolean(state.enabled && state.skip2DThisFrame && document.body?.dataset?.uiContext === 'EARTH'),
    getTier: () => state.tier,
    getDensityScale: () => (TIER_CONFIG[state.tier] || TIER_CONFIG[0]).density,
    setEnabled: (flag) => {
      state.enabled = Boolean(flag);
      if (!state.enabled) restoreFullQuality();
      syncDiagnostics();
    }
  };

  syncDiagnostics();
  console.log('[EARTH FPS GOVERNOR REV 12.44] Adaptive 2D overlay & GPU streamline throttling active.');
}
