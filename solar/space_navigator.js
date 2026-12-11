/**
 * @file solar/space_navigator.js
 * @module UnifiedSpaceNavigator
 * @description
 * Floating-Origin 1:1 Heliocentric Space Camera, Solar System Explorer & Time-Scrubber Engine.
 *
 * Responsibilities:
 * 1. Implements camera-relative floating-origin rendering from planetary low-orbit altitudes out
 *    to the `250 AU` Voyager/Heliopause overview without Float32 precision loss.
 * 2. Drives real-time and accelerated time simulation (`Now`, `2031`, `2036`, variable speed),
 *    2D `#am-labels-canvas` orbital plaques, and `#space-breadcrumbs` state synchronization.
 */
import * as THREE from '../node_modules/three/build/three.module.js';
import { AU_KM, SOLAR_CATALOG, CATALOG_BY_ID, CHILDREN_BY_PARENT } from './catalog.js';
import { computeAllPositionsKm, probePositionAuAtYear } from './ephemeris.js';
import { createUnifiedSolarSpaceScene } from './space_scene.js';
import { drawRealSpacecraft2DThumb, buildSpacecraftPhotoCardHtml, getSpacecraftMedia } from '../spacecraft_media_registry.js';
import { getCelestialMedia, buildCelestialPhotoCardHtml, getObjectThumbPath } from '../celestial_media_registry.js';
import { getRegisteredCaptureTimestamp } from '../image_metadata_helper.js';

const DEG2RAD = Math.PI / 180.0;

function drawPill(ctx, x, y, w, h, r = 5) {
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
  ctx.fill();
  ctx.stroke();
}

function formatKmOrAu(km) {
  if (!Number.isFinite(km)) return '--';
  if (km >= AU_KM * 0.2) return (km / AU_KM).toFixed(2) + ' AU';
  if (km >= 1e6) return (km / 1e6).toFixed(2) + 'M km';
  if (km >= 1000) return Math.round(km).toLocaleString() + ' km';
  return km.toFixed(1) + ' km';
}

function formatLightTime(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '0 s';
  if (sec < 120) return sec.toFixed(1) + ' lt-sec';
  if (sec < 7200) return (sec / 60.0).toFixed(1) + ' lt-min';
  return (sec / 3600.0).toFixed(2) + ' lt-hr';
}

export function initUnifiedSpaceNavigator(deps) {
  console.info(`[SPACE NAVIGATOR] Initializing floating-origin 250 AU Solar System (${SOLAR_CATALOG.length} catalog bodies)...`);
  const { scene, camera, renderer, globeGroup, labelsCanvas, labelsCtx, onExitToEarth, onExitToMoon, onOpenSdoModal } = deps;
  const spaceScene = createUnifiedSolarSpaceScene(scene, renderer);
  if (spaceScene && spaceScene.bodyMeshes) {
    window.__SPACE_BODY_MESHES = spaceScene.bodyMeshes;
    for (const [bid, grp] of spaceScene.bodyMeshes.entries()) {
      if (!grp) continue;
      grp.name = grp.name || bid;
      grp.userData.__spaceBodyId = bid;
      grp.traverse((ch) => {
        if (ch.isMesh && !ch.material?.transparent && ch.geometry?.type !== 'RingGeometry') {
          ch.name = ch.name || bid;
          ch.userData.__spaceBodyId = bid;
          if (!grp.userData.__surfaceMesh) {
            grp.userData.__surfaceMesh = ch;
            ch.userData.__spaceSurfaceMesh = true;
          }
        }
      });
    }
  }

  const state = {
    active: false,
    focusId: 'sun',
    camLatDeg: 24.0,
    camLonDeg: -35.0,
    velLat: 0.0,
    velLon: 0.0,
    camDistKm: 3200000.0,
    targetDistKm: 3200000.0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    downX: 0,
    downY: 0,
    enhancedScale: false, // Default: True 1:1 with clickable glowing markers!
    showOrbits: true,
    showBelts: true,
    showLabels: true,
    // Time simulation (defaults to live UTC; can scrub/play out to 2036+!)
    simTimeMs: Date.now(),
    timeOffsetMs: 0,
    timePlaying: true,
    timeSpeedIdx: 0, // 0=Live(1x), 1=1d/s, 2=30d/s, 3=1yr/s
    lastFrameMs: performance.now(),
    lastCardMs: 0,
    hoveredBeacon: null,
    beacons: [],
    explorerCat: 'all'
  };

  const TIME_SPEEDS = [
    { label: '1× Live', mult: 1 }, { label: '1 hr/s', mult: 3600 },
    { label: '1 d/s', mult: 86400 },
    { label: '30 d/s', mult: 86400 * 30 },
    { label: '1 yr/s', mult: 86400 * 365.25 }
  ];

  // --- DOM References ---
  const navBar = document.getElementById('space-nav-bar');
  const breadcrumbEl = document.getElementById('space-breadcrumbs');
  const btnOverview250 = document.getElementById('btn-space-overview-250');
  const btnScaleToggle = document.getElementById('btn-space-scale-mode');
  const btnOrbitsToggle = document.getElementById('btn-space-orbits');
  const btnBeltsToggle = document.getElementById('btn-space-belts');
  const btnMercuryMap = document.getElementById('btn-space-mercury-map');
  const btnVenusMap = document.getElementById('btn-space-venus-map');
  const btnMarsMap = document.getElementById('btn-space-mars-map');
  const sunMapBtn = document.getElementById('btn-space-sun-map');
  function syncSunMapBtnLabel() {
    if (!sunMapBtn || !spaceScene.getSunChannelMeta) return;
    const meta = spaceScene.getSunChannelMeta();
    const tag = meta.source === 'LIVE NASA SDO' ? `LIVE ${meta.syncUtc}` : 'SDO';
    sunMapBtn.textContent = `☀️ ${tag}: ${meta.shortLabel}`;
    sunMapBtn.title = `NASA SDO ${meta.label} (${meta.source}) • Click to cycle 6 live wavelengths • Shift+Click to force live sync`;
  }
  if (sunMapBtn && spaceScene.setSunChannelMode) {
    sunMapBtn.addEventListener('click', (ev) => {
      if (ev.shiftKey && spaceScene.refreshLiveSunSdo) {
        spaceScene.refreshLiveSunSdo();
        sunMapBtn.textContent = '☀️ Syncing Live NASA SDO...';
        setTimeout(syncSunMapBtnLabel, 2500);
        return;
      }
      const list = spaceScene.getSunChannels ? spaceScene.getSunChannels() : [];
      const cur = spaceScene.getSunChannelMode ? spaceScene.getSunChannelMode() : '0171';
      const idx = list.findIndex((c) => c.id === cur);
      const next = list[(idx + 1) % Math.max(1, list.length)];
      if (next) spaceScene.setSunChannelMode(next.id);
      syncSunMapBtnLabel();
    });
    syncSunMapBtnLabel();
    setInterval(syncSunMapBtnLabel, 5000);
    // === [START: SDO_AUTOREFRESH_REV1214] ===
    setInterval(() => {
      if (spaceScene && typeof spaceScene.refreshLiveSunSdo === 'function') {
        spaceScene.refreshLiveSunSdo();
      }
    }, 15 * 60 * 1000);
    // === [END: SDO_AUTOREFRESH_REV1214] ===
  }
  const btnTimeNow = document.getElementById('btn-space-time-now');
  const btnTime2031 = document.getElementById('btn-space-time-2031');
  const btnTime2036 = document.getElementById('btn-space-time-2036');
  const btnTimePlay = document.getElementById('btn-space-time-play');
  const btnTimeSpeed = document.getElementById('btn-space-time-speed');
  const timeDateEl = document.getElementById('space-time-readout');
  const btnReturnEarth = document.getElementById('btn-space-return-earth');
  if (btnMarsMap) {
    btnMarsMap.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (typeof spaceScene.setMarsTextureMode !== 'function') return;
      const marsModes = (typeof spaceScene.getMarsAvailableModes === 'function')
        ? spaceScene.getMarsAvailableModes()
        : [{ id: 'surface8k', label: '♂ Map: 8K Surface', active: false }];
      const cur = spaceScene.getMarsTextureMode();
      const idx = marsModes.findIndex((m) => m.id === cur);
      const nextObj = marsModes[(idx + 1) % marsModes.length];
      spaceScene.setMarsTextureMode(nextObj.id);
      btnMarsMap.textContent = nextObj.label;
      btnMarsMap.classList.toggle('active', nextObj.active);
    });
  }
  if (btnVenusMap) {
    btnVenusMap.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (typeof spaceScene.setVenusTextureMode !== 'function') return;
      const venusModes = [
        { id: 'surface8k',    label: '♁ Map: 8K Surface',   active: false },
        { id: 'atmosphere4k', label: '♁ Map: 4K Clouds',    active: true  }
      ];
      if (typeof spaceScene.hasVenusSarMap === 'function' && spaceScene.hasVenusSarMap()) {
        venusModes.push({ id: 'magellanSar', label: '♁ Map: 4K NASA SAR', active: true });
      }
      const cur = spaceScene.getVenusTextureMode();
      const idx = venusModes.findIndex((m) => m.id === cur);
      const nextObj = venusModes[(idx + 1) % venusModes.length];
      spaceScene.setVenusTextureMode(nextObj.id);
      btnVenusMap.textContent = nextObj.label;
      btnVenusMap.classList.toggle('active', nextObj.active);
    });
  }
  if (btnMercuryMap) {
    btnMercuryMap.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (typeof spaceScene.setMercuryTextureMode !== 'function') return;
      const cur = spaceScene.getMercuryTextureMode();
      const next = spaceScene.setMercuryTextureMode(cur === 'truecolor' ? 'enhanced' : 'truecolor');
      btnMercuryMap.textContent = next === 'enhanced' ? '☿ Map: 4K Enhanced' : '☿ Map: 8K True Color';
      btnMercuryMap.classList.toggle('active', next === 'enhanced');
    });
  }

  const panel = document.getElementById('solar-system-panel');
  const btnSolarHud = document.getElementById('btn-solar-system');
  const btnPanelClose = document.getElementById('btn-ss-close');
  const filterInput = document.getElementById('ss-filter-input');
  const listBody = document.getElementById('ss-list-body');
  const tooltipEl = document.getElementById('hover-tooltip');
  const zoomSliderEl = document.getElementById('slider-zoom');

  function getMinMaxDistKm(body) {
    if (!body) return { minKm: 100, maxKm: 680 * AU_KM };
    if (body.isSpacecraft) return { minKm: 0.05, maxKm: 680 * AU_KM };
    const minKm = Math.max(body.radiusKm * 1.35, 12.0);
    const maxKm = 680.0 * AU_KM;
    window.__focusSpaceBodyById = focusBody;
    return { minKm, maxKm };
  }

  function getDefaultDistKm(body) {
    if (!body) return 4.5 * 696340;
    if (body.isSpacecraft) return 0.5;
    if (body.id === 'sun') return body.radiusKm * 4.2;
    if (body.rings) return body.radiusKm * 4.8;
    return body.radiusKm * 3.8;
  }

  function syncNavBarUI() {
    if (navBar) navBar.style.display = state.active ? 'flex' : 'none';
    if (panel) panel.style.top = state.active ? '54px' : '8px';

    if (btnScaleToggle) {
      btnScaleToggle.textContent = state.enhancedScale ? 'Scale: Enhanced' : 'Scale: True 1:1';
      btnScaleToggle.classList.toggle('active', state.enhancedScale);
    }
    if (btnOrbitsToggle) btnOrbitsToggle.classList.toggle('active', state.showOrbits);
    if (btnBeltsToggle) btnBeltsToggle.classList.toggle('active', state.showBelts);
    if (btnTimePlay) btnTimePlay.textContent = state.timePlaying ? '⏸' : '▶';
    if (btnTimeSpeed) btnTimeSpeed.textContent = TIME_SPEEDS[state.timeSpeedIdx].label;

    // Build Breadcrumb Chain (e.g. Sun > Saturn > Titan)
    if (breadcrumbEl) {
      const chain = [];
      let cur = CATALOG_BY_ID.get(state.focusId);
      while (cur) {
        chain.unshift(cur);
        cur = cur.parent ? CATALOG_BY_ID.get(cur.parent) : null;
      }
      breadcrumbEl.innerHTML = '';
      chain.forEach((b, idx) => {
        if (idx > 0) {
          const sep = document.createElement('span');
          sep.textContent = '›';
          sep.style.color = '#64748b';
          breadcrumbEl.appendChild(sep);
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-toggle' + (idx === chain.length - 1 ? ' active' : '');
        btn.style.padding = '2px 6px';
        btn.style.fontSize = '10px';
        btn.textContent = `${b.icon} ${b.name}`;
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          focusBody(b.id);
        });
        breadcrumbEl.appendChild(btn);
      });
    }

    // Highlight active quick button on main HUD
    const btnMap = {
      sun: 'btn-focus-sun',
      mercury: 'btn-focus-mercury',
      venus: 'btn-focus-venus',
      mars: 'btn-focus-mars'
    };
    ['btn-focus-earth', 'btn-focus-moon', 'btn-focus-sun', 'btn-focus-mercury', 'btn-focus-venus', 'btn-focus-mars'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('active', state.active && btnMap[state.focusId] === id);
    });
  }

  function updateTelemetryCard(body, st) {
    if (window.__BEPICOLOMBO_VIEW_ACTIVE) return;
    const lock = window.__SPACE_CARD_LOCK;
    if (lock && lock.owner && lock.owner !== 'space_navigator' && (performance.now() - (lock.updatedMs || 0)) < 60000) {
      return;
    }
    const card = document.getElementById('selected-card');
    if (!card || !body || !st) return;
    card.style.display = 'block';
    card.style.borderColor = body.color || '#38bdf8';

    const nameEl = document.getElementById('card-name');
    const detEl = document.getElementById('card-details');
    if (!nameEl || !detEl) return;

    let extraBtns = '';
    if (body.hasEarthGeoMode) {
      extraBtns += ` <button id="btn-card-open-earth-geo" class="zoom-btn-mini" style="width:auto; padding:0 7px; font-size:10px; border-color:#38bdf8; color:#bae6fd; margin-left:6px;">🌍 Open Z:19 Earth Map</button>`;
    }
    if (body.hasLunarGeoMode) {
      extraBtns += ` <button id="btn-card-open-moon-geo" class="zoom-btn-mini" style="width:auto; padding:0 7px; font-size:10px; border-color:#facc15; color:#fef08a; margin-left:6px;">🌕 Open LRO Moon + 8 Orbiters</button>`;
    }
    if (body.id === 'sun') {
      extraBtns += ` <button id="btn-card-open-sdo" class="zoom-btn-mini" style="width:auto; padding:0 7px; font-size:10px; border-color:#f97316; color:#fed7aa; margin-left:6px;">☀️ Live NASA SDO Sunspots</button>`;
    }

    nameEl.innerHTML = `${body.icon} ${body.name} <span style="color:#94a3b8; font-family:monospace; font-size:10.5px;">[${body.type}]</span>${extraBtns}`;

    const parentLine = st.parentDistKm
      ? `<b>Parent Orbit Dist:</b> <span style="color:#fde68a; font-family:monospace;">${Math.round(st.parentDistKm).toLocaleString()} km</span> &bull; `
      : '';
    const helioLine = body.id === 'sun'
      ? `<b>Heliocentric Origin:</b> <span style="color:#fde047; font-family:monospace;">0.000 AU</span>`
      : `<b>Sun Distance:</b> <span style="color:#fde047; font-family:monospace;">${st.rAu.toFixed(3)} AU (${(st.rAu * AU_KM / 1e6).toFixed(1)}M km)</span>`;
    const earthLine = body.id === 'earth'
      ? `<b>Reference Frame:</b> <span style="color:#7dd3fc; font-family:monospace;">1.000 AU from Sun</span>`
      : `<b>Earth Distance:</b> <span style="color:#7dd3fc; font-family:monospace;">${st.earthDistAu.toFixed(3)} AU (${formatLightTime(st.lightSec)})</span>`;

    const children = CHILDREN_BY_PARENT.get(body.id) || [];
    const moonBtns = children.length > 0 && body.id !== 'sun'
      ? `<br/><b>Moons (${children.length}):</b> ` + children.map((m) => `<span style="color:#fef08a; font-family:monospace;">${m.name}</span>`).join(' &bull; ')
      : '';

    const probe2036Line = body.probe
      ? `<br/><b>2026 → 2036 Projection:</b> <span style="color:#4ade80; font-family:monospace;">${probePositionAuAtYear(body.probe, 2026.9).rAu.toFixed(1)} AU (2026) → ${probePositionAuAtYear(body.probe, 2036.9).rAu.toFixed(1)} AU (2036) • +${body.probe.vAuPerYr.toFixed(2)} AU/yr</span>`
      : '';

    let scMediaHtml = '';
    let captureLine = '';
    if (body.id === 'sun') {
      const sdoUrl = window.__SDO_ACTIVE_LIVE_URL || './assets/textures/sun_sdo_0171.jpg';
      const sdoCap = window.__SDO_LAST_CAPTURE_UTC || getRegisteredCaptureTimestamp('sun_sdo') || (new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC');
      scMediaHtml = `
        <div class="celestial-photo-card" style="margin:4px 0 6px 0; border-radius:7px; overflow:hidden; border:1px solid rgba(251,146,60,0.4); background:rgba(2,6,23,0.92);">
          <img src="${sdoUrl}" alt="Sun SDO" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='./assets/textures/sun_sdo_0171.jpg';}" style="width:100%; max-height:122px; object-fit:cover; display:block; background:#020617;" />
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:3px 7px; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; font-size:9px; color:#cbd5e1; background:rgba(8,14,28,0.95); border-top:1px solid rgba(148,163,184,0.2);">
            <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">📷 NASA / SDO AIA-HMI</span>
            <span style="color:#fde68a; white-space:nowrap;">Captured: ${sdoCap}</span>
          </div>
        </div>`;
      captureLine = `<br/><b>Captured:</b> <span style="color:#fed7aa; font-family:monospace;">${sdoCap}</span> &bull; <span style="color:#94a3b8;">NASA SDO AIA/HMI Near-Real-Time</span>`;
    } else if (body.isSpacecraft || body.group === 'probe') {
      const media = getSpacecraftMedia(body.id);
      if (media) {
        scMediaHtml = buildSpacecraftPhotoCardHtml(body.id);
        captureLine = `<br/><b>Captured:</b> <span style="color:#bae6fd; font-family:monospace;">${media.capturedUtc}</span>`;
      }
    } else {
      const media = getCelestialMedia(body.id, { parentId: body.parent, fallbackName: body.name });
      scMediaHtml = buildCelestialPhotoCardHtml(body.id, { parentId: body.parent, fallbackName: body.name });
      captureLine = `<br/><b>Captured:</b> <span style="color:#cbd5e1; font-family:monospace;">${media.capturedUtc}</span> &bull; <span style="color:#94a3b8;">${media.credit}</span>`;
    }

    detEl.innerHTML =
      scMediaHtml +
      `${parentLine}${helioLine} &bull; ${earthLine}<br/>` +
      `<b>Mean Radius:</b> <span style="color:#f8fafc; font-family:monospace;">${body.isSpacecraft ? 'Spacecraft' : body.radiusKm.toLocaleString() + ' km'}</span> &bull; ` +
      `<b>Speed:</b> <span style="color:#a7f3d0; font-family:monospace;">${st.speedKms.toFixed(2)} km/s</span> &bull; ` +
      `<b>Cam Dist:</b> <span style="color:#fdba74; font-family:monospace;">${formatKmOrAu(state.camDistKm)}</span>` +
      `${captureLine}${probe2036Line}${moonBtns}<br/>` +
      `<span style="color:#cbd5e1;">${body.summary || ''}</span>`;

    document.getElementById('btn-card-open-earth-geo')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      exitToEarth();
    });
    document.getElementById('btn-card-open-moon-geo')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      exitToMoon();
    });
    document.getElementById('btn-card-open-sdo')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (typeof onOpenSdoModal === 'function') onOpenSdoModal();
    });
  }

  function enterSpaceMode() {
    if (!state.active) {
      state.active = true;
      globeGroup.visible = false;
      spaceScene.rootGroup.visible = true;
      if (tooltipEl) tooltipEl.style.display = 'none';
    }
    syncNavBarUI();
  }

  function exitToEarth() {
    if (window.__BEPICOLOMBO_VIEW_ACTIVE && typeof window.__exitBepiColomboView === 'function') {
      window.__exitBepiColomboView(true);
    }
    if (state.active) {
      state.active = false;
      spaceScene.rootGroup.visible = false;
      globeGroup.visible = true;
      camera.up.set(0, 1, 0);
      camera.near = 0.05;
      camera.far = 25000000;
      camera.updateProjectionMatrix();
      if (tooltipEl) tooltipEl.style.display = 'none';
      syncNavBarUI();
    }
    if (typeof onExitToEarth === 'function') onExitToEarth();
  }

  function exitToMoon() {
    if (window.__BEPICOLOMBO_VIEW_ACTIVE && typeof window.__exitBepiColomboView === 'function') {
      window.__exitBepiColomboView(true);
    }
    if (state.active) {
      state.active = false;
      spaceScene.rootGroup.visible = false;
      globeGroup.visible = true;
      camera.up.set(0, 1, 0);
      camera.near = 0.05;
      camera.far = 25000000;
      camera.updateProjectionMatrix();
      if (tooltipEl) tooltipEl.style.display = 'none';
      syncNavBarUI();
    }
    if (typeof onExitToMoon === 'function') onExitToMoon();
  }

  function focusBody(bodyId, customDistKm = null) {
    if (window.__BEPICOLOMBO_VIEW_ACTIVE && typeof window.__exitBepiColomboView === 'function') {
      window.__exitBepiColomboView(true);
    }
    if (typeof window.__clearAllSpacecraftSelections === 'function') {
      window.__clearAllSpacecraftSelections();
    }
    if (typeof window.__claimSpaceInfoCard === 'function') {
      window.__claimSpaceInfoCard('space_navigator', String(bodyId || 'SUN').toUpperCase(), bodyId);
    } else {
      window.__SPACE_CARD_LOCK = {
        owner: 'space_navigator',
        context: String(bodyId || 'SUN').toUpperCase(),
        entityId: bodyId,
        updatedMs: performance.now()
      };
    }

    // __OVERVIEW_250AU_CLEARED_REV1274
    if (arguments[0] !== 'sun' || arguments[1] === undefined || arguments[1] === null || (typeof arguments[1] === 'number' && arguments[1] < 25.0 * AU_KM)) {
      window.__OVERVIEW_250AU_ACTIVE = false;
    }

    if (String(bodyId || '').toLowerCase() === 'earth' && typeof window.__setEarthSatelliteStyle === 'function') {
      window.__setEarthSatelliteStyle('space-nav-focus-earth');
    }
    // === [DIRECT_TO_LIVE_EARTH_REV92] ===
    if (String(bodyId || '').toLowerCase() === 'earth') {
      console.log('[SPACE NAV REV 9.2] Earth selected -> exiting directly to Live Earth');
      exitToEarth();
      return;
    }

    const CATALOG_ID_ALIASES = {
      voyager1: 'voyager_1',
      voyager2: 'voyager_2',
      pioneer10: 'pioneer_10',
      pioneer11: 'pioneer_11',
      newhorizons: 'new_horizons'
    };
    const key = String(bodyId || '').toLowerCase().trim();
    const resolvedId = CATALOG_ID_ALIASES[key] || key;
    const body = CATALOG_BY_ID.get(resolvedId);
    if (!body) return false;
    enterSpaceMode();
    state.focusId = resolvedId;
    window.__SOLAR_OVERVIEW_ACTIVE = false;
    if (document.body?.dataset) {
      if (resolvedId === 'sun') document.body.dataset.uiContext = 'SUN';
      else if (body.type === 'PLANET' || body.type === 'DWARF') document.body.dataset.uiContext = resolvedId.toUpperCase();
      else if (body.isSpacecraft) document.body.dataset.uiContext = 'SPACECRAFT';
      else document.body.dataset.uiContext = 'SPACE';
    }
    if (btnMarsMap) btnMarsMap.style.display = resolvedId === 'mars' ? 'inline-flex' : 'none';
    if (btnVenusMap) btnVenusMap.style.display = resolvedId === 'venus' ? 'inline-flex' : 'none';
    if (btnMercuryMap) btnMercuryMap.style.display = resolvedId === 'mercury' ? 'inline-flex' : 'none';
    const defKm = customDistKm !== null ? customDistKm : getDefaultDistKm(body);
    state.camDistKm = defKm;
    state.targetDistKm = defKm;
    state.velLat = 0;
    state.velLon = 0;
    state.camLatDeg = resolvedId === 'sun' && customDistKm && customDistKm > AU_KM * 10 ? 48.0 : 20.0;

    const { stateMap } = computeAllPositionsKm(state.simTimeMs);
    updateTelemetryCard(body, stateMap.get(resolvedId));
    syncNavBarUI();
    renderExplorerCatalog(filterInput ? filterInput.value : '');

    const subEl = document.getElementById('status-subtitle');
    if (subEl) {
      subEl.textContent = `${body.icon} Space Focus: ${body.name} • Scale: ${state.enhancedScale ? 'Enhanced' : 'True 1:1'} • Drag to Orbit, Scroll to Zoom (Surface → 250+ AU)`;
    }
    return true;
  }

  function focusSolarOverview250Au() {
    window.__SUN_LOCK_ACTIVE = false;
    window.__OVERVIEW_250AU_ACTIVE = true;
    try {
      if (typeof window.__clearSunAndLunarFocus === 'function') window.__clearSunAndLunarFocus();
    } catch (_e) {}

    focusBody('sun', 560.0 * AU_KM);
    state.camLatDeg = 46.0;
    state.camLonDeg = -32.0;

    // 250 AU overview is NOT close-up Sun view: keep Sun SDO button & Sun card hidden
    const sunMapBtn = document.getElementById('btn-space-sun-map');
    if (sunMapBtn) sunMapBtn.style.display = 'none';
    const selCard = document.getElementById('selected-card');
    if (selCard) selCard.style.display = 'none';
    if (typeof breadcrumbEl !== 'undefined' && breadcrumbEl) {
      breadcrumbEl.innerHTML = '<span class="btn-toggle active" style="border-color:#4ade80;color:#bbf7d0;cursor:default;">🔭 Solar System (250 AU)</span>';
    }
    if (document.body) {
      document.body.dataset.uiContext = 'OVERVIEW_250AU';
    }
  }

  // --- Explorer Panel Rendering ---
  function renderExplorerCatalog(query = '') {
    if (!listBody) return;
    const q = String(query || '').trim().toLowerCase();
    listBody.innerHTML = '';

    // Quick Action Strip at top of Explorer
    const quickBar = document.createElement('div');
    quickBar.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:5px; margin-bottom:4px;';
    quickBar.innerHTML =
      `<button type="button" id="ss-btn-250au" class="btn-toggle" style="border-color:#4ade80; color:#bbf7d0; font-size:10px;">🔭 250 AU Full System (Voyagers)</button>` +
      `<button type="button" id="ss-btn-inner" class="btn-toggle" style="border-color:#f59e0b; color:#fde68a; font-size:10px;">☀️ Inner System (Sun–Mars)</button>`;
    listBody.appendChild(quickBar);
    quickBar.querySelector('#ss-btn-250au')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      focusSolarOverview250Au();
    });
    quickBar.querySelector('#ss-btn-inner')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      focusBody('sun', 4.2 * AU_KM);
      state.camLatDeg = 42.0;
    });

    // Category filter bar
    const catBar = document.createElement('div');
    catBar.style.cssText = 'display:grid; grid-template-columns:repeat(5, 1fr); gap:3px; margin-bottom:4px;';
    const cats = [
      ['all', 'All'], ['planet', 'Planets'], ['moon', 'Moons'], ['kbo', 'KBOs'], ['probe', 'Probes']
    ];
    for (const [cid, clabel] of cats) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-toggle' + (state.explorerCat === cid ? ' active' : '');
      b.style.fontSize = '9px';
      b.textContent = clabel;
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        state.explorerCat = cid;
        renderExplorerCatalog(filterInput ? filterInput.value : '');
      });
      catBar.appendChild(b);
    }
    listBody.appendChild(catBar);

    const { stateMap } = computeAllPositionsKm(state.simTimeMs);

    const sections = [
      { title: 'Central Star', filter: (b) => b.group === 'star' },
      { title: 'Planets & Major Moons', filter: (b) => b.group === 'planet' },
      { title: 'Kuiper Belt, Dwarf Planets & Comets', filter: (b) => b.group === 'kbo' },
      { title: 'Interstellar Probes (2026 → 2036)', filter: (b) => b.group === 'probe' }
    ];

    for (const sec of sections) {
      const topBodies = SOLAR_CATALOG.filter(sec.filter);
      const rowsToRender = [];

      for (const b of topBodies) {
        const moons = CHILDREN_BY_PARENT.get(b.id) || [];
        const catMatchBody = state.explorerCat === 'all' || state.explorerCat === b.group;
        const catMatchMoon = state.explorerCat === 'all' || state.explorerCat === 'moon';
        const qMatchBody = !q || b.name.toLowerCase().includes(q) || b.type.toLowerCase().includes(q) || (b.summary || '').toLowerCase().includes(q);
        const matchedMoons = moons.filter((m) => catMatchMoon && (!q || qMatchBody || m.name.toLowerCase().includes(q) || (m.summary || '').toLowerCase().includes(q)));

        if ((catMatchBody && qMatchBody) || matchedMoons.length > 0) {
          rowsToRender.push({ body: b, moons: matchedMoons });
        }
      }
      if (rowsToRender.length === 0) continue;

      const grpEl = document.createElement('div');
      grpEl.className = 'ss-group';
      grpEl.innerHTML = `<div class="ss-group-title"><span>${sec.title}</span><span>${rowsToRender.length}</span></div>`;

      for (const { body: b, moons } of rowsToRender) {
        const st = stateMap.get(b.id);
        const distTag = b.id === 'sun' ? '0.00 AU' : st ? `${st.rAu.toFixed(2)} AU` : '';
        const thumbUrl = getObjectThumbPath(b.id, { parentId: b.parent });
        const row = document.createElement('div');
        row.className = 'ss-row' + (state.active && state.focusId === b.id ? ' ss-active' : '');
        row.innerHTML =
          `<div class="ss-row-main">` +
            `<img src="${thumbUrl}" alt="${b.name}" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='./assets/bodies/earth.jpg';}" style="width:22px;height:22px;border-radius:50%;object-fit:cover;flex-shrink:0;border:1px solid rgba(148,163,184,0.35);background:#020617;" />` +
            `<div><div class="ss-name">${b.name}</div><div class="ss-meta">${distTag} &bull; ${b.isSpacecraft ? b.type : 'R=' + b.radiusKm.toLocaleString() + ' km'}</div></div>` +
          `</div>` +
          `<span class="ss-badge-live">3D LIVE</span>`;
        row.addEventListener('click', (ev) => {
          ev.stopPropagation();
          focusBody(b.id);
        });
        grpEl.appendChild(row);

        if (moons.length > 0) {
          const mWrap = document.createElement('div');
          mWrap.className = 'ss-moons-wrap';
          for (const m of moons) {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'ss-moon-chip ss-moon-live' + (state.active && state.focusId === m.id ? ' ss-active' : '');
            chip.textContent = `${m.icon} ${m.name}`;
            chip.addEventListener('click', (ev) => {
              ev.stopPropagation();
              focusBody(m.id);
            });
            mWrap.appendChild(chip);
          }
          grpEl.appendChild(mWrap);
        }
      }
      listBody.appendChild(grpEl);
    }
  }

  function setPanelOpen(open) {
    if (!panel) return;
    panel.style.display = open ? 'flex' : 'none';
    btnSolarHud?.classList.toggle('solar-sys-active', open);
    if (open) renderExplorerCatalog(filterInput ? filterInput.value : '');
  }

  // --- 2D Glowing Beacons & Landmarks Overlay ---
  const _proj = new THREE.Vector3();
  const _surfPt = new THREE.Vector3();
  const _surfNorm = new THREE.Vector3();
  const _toCam = new THREE.Vector3();

  function drawSpace2DOverlay(stateMap, focusSt, unitsPerKm, decYear) {
    if (!labelsCtx) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    labelsCtx.clearRect(0, 0, w, h);
    state.beacons = [];
    if (!state.showLabels) return;

    const camDistAu = state.camDistKm / AU_KM;
    const focusBodyObj = CATALOG_BY_ID.get(state.focusId);

    labelsCtx.save();
    labelsCtx.textBaseline = 'middle';

    // 1. If zoomed close to a body with landmarks, draw surface landmark pins
    if (focusBodyObj && Array.isArray(focusBodyObj.landmarks) && state.camDistKm < focusBodyObj.radiusKm * 12.0) {
      // Ensure all Space Navigator body meshes carry __spaceBodyId for hi-res planetary & moon engines
      if (!spaceScene.__bodyIdsTagged && spaceScene.bodyMeshes) {
        spaceScene.__bodyIdsTagged = true;
        for (const [bid, grp] of spaceScene.bodyMeshes.entries()) {
          if (!grp) continue;
          grp.name = grp.name || bid;
          grp.userData.__spaceBodyId = bid;
          grp.traverse((ch) => {
            if (ch.isMesh && !ch.material?.transparent && ch.geometry?.type !== 'RingGeometry') {
              ch.name = ch.name || bid;
              ch.userData.__spaceBodyId = bid;
              if (!grp.userData.__surfaceMesh) {
                grp.userData.__surfaceMesh = ch;
                ch.userData.__spaceSurfaceMesh = true;
              }
            }
          });
        }
      }

      const meshGrp = spaceScene.bodyMeshes.get(focusBodyObj.id);
      if (meshGrp) {
        meshGrp.updateMatrixWorld(true);
        // Resolve the actual spinning surface sphere inside meshGrp so landmarks rotate in lockstep with the texture
        let surfMesh = meshGrp.userData?.__surfaceMesh || null;
        if (!surfMesh) {
          meshGrp.traverse((ch) => {
            if (!surfMesh && ch.isMesh && !ch.material?.transparent && ch.geometry?.type !== 'RingGeometry') {
              surfMesh = ch;
            }
          });
          if (surfMesh) meshGrp.userData.__surfaceMesh = surfMesh;
        }
        const _surfQuat = (meshGrp.userData.__tmpQuat ||= new THREE.Quaternion());
        (surfMesh || meshGrp).getWorldQuaternion(_surfQuat);
        const yOblate = focusBodyObj.id === 'jupiter' ? 0.9351 : 1.0;
        const rScene = focusBodyObj.radiusKm * unitsPerKm;
        const minSx = document.body.dataset.uiContext === 'EARTH' ? 462 : 16;
        labelsCtx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        for (const lm of focusBodyObj.landmarks) {
          const phi = (90.0 - lm.lat) * DEG2RAD;
          const theta = (lm.lon + 180.0) * DEG2RAD;
          _surfPt.set(
            -rScene * Math.sin(phi) * Math.cos(theta),
             rScene * Math.cos(phi) * yOblate,
             rScene * Math.sin(phi) * Math.sin(theta)
          );
          _surfPt.applyQuaternion(_surfQuat);
          _surfNorm.copy(_surfPt).normalize();
          _toCam.subVectors(camera.position, _surfPt).normalize();
          if (_surfNorm.dot(_toCam) < 0.12) continue;

          if (typeof window.__isWorldPointOccludedBySolidBody === 'function' && window.__isWorldPointOccludedBySolidBody(_surfPt, camera)) continue;
          _proj.copy(_surfPt).project(camera);
          if (_proj.z < -1 || _proj.z > 1) continue;
          const sx = (_proj.x * 0.5 + 0.5) * w;
          const sy = (-_proj.y * 0.5 + 0.5) * h;
          if (sx < minSx || sx > w - 16 || sy < 52 || sy > h - 20) continue;

          labelsCtx.beginPath();
          labelsCtx.arc(sx, sy, 3.6, 0, Math.PI * 2);
          labelsCtx.fillStyle = '#fde047';
          labelsCtx.fill();
          labelsCtx.strokeStyle = '#050811';
          labelsCtx.lineWidth = 1.2;
          labelsCtx.stroke();

          const txt = `📍 ${lm.name}`;
          const tw = Math.ceil(labelsCtx.measureText(txt).width) + 10;
          labelsCtx.fillStyle = 'rgba(10, 15, 28, 0.88)';
          labelsCtx.strokeStyle = focusBodyObj.color || '#38bdf8';
          drawPill(labelsCtx, sx + 8, sy - 8, tw, 16, 4);
          labelsCtx.fillStyle = '#f8fafc';
          labelsCtx.fillText(txt, sx + 13, sy);
        }
      }
    }

    // 2. Project clickable glowing beacons for all visible Solar System objects (with smart anti-clutter)
    const placedBoxes = [];
    labelsCtx.font = '700 9.4px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

    // Priority order: Sun -> Probes -> Planets -> KBOs -> Moons
    const priority = { star: 0, probe: 1, planet: 2, kbo: 3, moon: 4 };
    const sortedBodies = [...SOLAR_CATALOG].sort((a, b) => (priority[a.group] ?? 5) - (priority[b.group] ?? 5));

    for (const body of sortedBodies) {
      if (body.id === state.focusId) continue;
      const st = stateMap.get(body.id);
      if (!st) continue;

      // Smart moon culling: show moons only when near their parent planet or focused on a sibling
      if (body.group === 'moon') {
        const pSt = stateMap.get(body.parent);
        const sameSys = state.focusId === body.parent || (focusBodyObj && focusBodyObj.parent === body.parent);
        const distToParentAu = pSt ? Math.hypot(pSt.xKm - focusSt.xKm, pSt.yKm - focusSt.yKm, pSt.zKm - focusSt.zKm) / AU_KM : 999;
        if (!sameSys && !(distToParentAu < 0.2 && camDistAu < 0.4)) continue;
      }

      // Smart inner-planet crowding when zoomed way out (> 60 AU): keep Mercury/Venus subtle unless hovered
      const dxKm = st.xKm - focusSt.xKm;
      const dyKm = st.yKm - focusSt.yKm;
      const dzKm = st.zKm - focusSt.zKm;
      let px = dxKm * unitsPerKm;
      let py = dyKm * unitsPerKm;
      let pz = dzKm * unitsPerKm;
      const dU = Math.hypot(px, py, pz);
      if (dU < 1e-4) continue;

      // Clamp very distant objects onto a virtual projection sphere inside camera.far so beacons remain clickable
      if (dU > 900000.0) {
        const s = 900000.0 / dU;
        px *= s; py *= s; pz *= s;
      }

      if (typeof window.__isWorldPointOccludedBySolidBody === 'function' && window.__isWorldPointOccludedBySolidBody({ x: px, y: py, z: pz }, camera)) continue;
      _proj.set(px, py, pz).project(camera);
      if (_proj.z < -1.0 || _proj.z > 1.0) continue;
      const sx = (_proj.x * 0.5 + 0.5) * w;
      const sy = (-_proj.y * 0.5 + 0.5) * h;
      if (sx < 14 || sx > w - 14 || sy < 56 || sy > h - 16) continue;
      // Avoid painting right over the left HUD card
      if (sx < 460 && sy < 620) continue;

      const isHov = state.hoveredBeacon && state.hoveredBeacon.id === body.id;
      const dotR = isHov ? 6.2 : body.group === 'star' ? 5.5 : body.group === 'probe' ? 5.2 : body.group === 'planet' ? 4.4 : 3.4;

      if (body.group === 'probe') {
        drawRealSpacecraft2DThumb(labelsCtx, body.id, sx, sy, isHov ? 16 : 13, body.color || '#38bdf8', isHov);
      } else {
        // Glowing halo + core dot
        labelsCtx.beginPath();
        labelsCtx.arc(sx, sy, dotR + 3.2, 0, Math.PI * 2);
        labelsCtx.fillStyle = isHov ? 'rgba(255,255,255,0.35)' : 'rgba(56,189,248,0.18)';
        labelsCtx.fill();

        labelsCtx.beginPath();
        labelsCtx.arc(sx, sy, dotR, 0, Math.PI * 2);
        labelsCtx.fillStyle = body.color || '#38bdf8';
        labelsCtx.fill();
        labelsCtx.strokeStyle = isHov ? '#ffffff' : '#050811';
        labelsCtx.lineWidth = isHov ? 1.8 : 1.2;
        labelsCtx.stroke();
      }

      const lbl = body.group === 'probe'
        ? `${body.icon} ${body.name} (${st.rAu.toFixed(1)} AU)`
        : body.group === 'moon'
          ? `${body.name}`
          : `${body.icon} ${body.name}${camDistAu > 0.8 && body.id !== 'sun' ? ' (' + st.rAu.toFixed(1) + ' AU)' : ''}`;

      const tw = Math.ceil(labelsCtx.measureText(lbl).width) + 10;
      const th = 16;
      const bx = Math.round(sx + dotR + 5);
      const by = Math.round(sy - th * 0.5);

      let collides = false;
      if (!isHov) {
        for (const p of placedBoxes) {
          if (bx < p.x + p.w + 3 && bx + tw + 3 > p.x && by < p.y + p.h + 2 && by + th + 2 > p.y) {
            collides = true;
            break;
          }
        }
      }

      const hitBox = collides
        ? { x: sx - 8, y: sy - 8, w: 16, h: 16 }
        : { x: sx - 8, y: by - 2, w: tw + dotR + 14, h: th + 4 };
      state.beacons.push({ id: body.id, body, st, sx, sy, box: hitBox });

      if (!collides || isHov) {
        placedBoxes.push({ x: bx, y: by, w: tw, h: th });
        labelsCtx.fillStyle = isHov ? (body.color || '#38bdf8') : 'rgba(8, 13, 26, 0.86)';
        labelsCtx.strokeStyle = isHov ? '#ffffff' : (body.color || '#38bdf8');
        labelsCtx.lineWidth = isHov ? 1.6 : 1.0;
        drawPill(labelsCtx, bx, by, tw, th, 4);
        labelsCtx.fillStyle = isHov ? '#050811' : '#f8fafc';
        labelsCtx.fillText(lbl, bx + 5, sy);
      }
    }

    // 3. Draw Heliosphere Boundary Labels when zoomed out (> 35 AU)
    if (state.showBelts && camDistAu > 35.0) {
      const shells = [
        { rAu: 90, label: 'Termination Shock (~90 AU)', color: '#fbbf24' },
        { rAu: 120, label: 'Heliopause (~120 AU • Interstellar Boundary)', color: '#38bdf8' },
        { rAu: 210, label: '2036 Voyager Horizon (~210 AU)', color: '#4ade80' }
      ];
      labelsCtx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      for (const sh of shells) {
        const px = (sh.rAu * AU_KM - focusSt.xKm) * unitsPerKm;
        const py = -focusSt.yKm * unitsPerKm;
        const pz = -focusSt.zKm * unitsPerKm;
        if (typeof window.__isWorldPointOccludedBySolidBody === 'function' && window.__isWorldPointOccludedBySolidBody({ x: px, y: py, z: pz }, camera)) continue;
        _proj.set(px, py, pz).project(camera);
        if (_proj.z < -1 || _proj.z > 1) continue;
        const sx = (_proj.x * 0.5 + 0.5) * w;
        const sy = (-_proj.y * 0.5 + 0.5) * h;
        if (sx < 466 || sx > w - 160 || sy < 60 || sy > h - 24) continue;
        const tw = Math.ceil(labelsCtx.measureText(sh.label).width) + 10;
        labelsCtx.fillStyle = 'rgba(6, 10, 20, 0.82)';
        labelsCtx.strokeStyle = sh.color;
        drawPill(labelsCtx, sx, sy - 8, tw, 16, 4);
        labelsCtx.fillStyle = sh.color;
        labelsCtx.fillText(sh.label, sx + 5, sy);
      }
    }

    labelsCtx.restore();
  }

  // --- Main Per-Frame Render Loop (Called from animate() early return when active) ---
  function renderFrame(nowMs) {
    if (!state.active || window.__BEPICOLOMBO_VIEW_ACTIVE) return;
    const dtSec = Math.min(0.1, Math.max(0.0, (nowMs - state.lastFrameMs) / 1000.0));
    state.lastFrameMs = nowMs;

    // Advance simulation clock
    if (state.timePlaying) {
      const mult = TIME_SPEEDS[state.timeSpeedIdx].mult;
      if (mult === 1) {
        state.simTimeMs = Date.now() + state.timeOffsetMs;
      } else {
        state.simTimeMs += dtSec * 1000.0 * mult;
        state.timeOffsetMs = state.simTimeMs - Date.now();
      }
    }

    if (timeDateEl) {
      const d = new Date(state.simTimeMs);
      window.__SPACE_SIM_TIME_MS = (d && typeof d.getTime === 'function') ? d.getTime() : Number(d);
      timeDateEl.textContent = d.toISOString().slice(0, 10) + ' UTC';
    }

    const focusBodyObj = CATALOG_BY_ID.get(state.focusId) || CATALOG_BY_ID.get('sun');
    const { minKm, maxKm } = getMinMaxDistKm(focusBodyObj);
    state.targetDistKm = THREE.MathUtils.clamp(state.targetDistKm, minKm, maxKm);

    // Smooth logarithmic zoom interpolation
    const logCur = Math.log(Math.max(0.01, state.camDistKm));
    const logTgt = Math.log(Math.max(0.01, state.targetDistKm));
    state.camDistKm = Math.exp(THREE.MathUtils.lerp(logCur, logTgt, 0.20));

    // Smooth inertia coasting when not dragging
    if (!state.dragging) {
      state.velLon *= 0.88;
      state.velLat *= 0.88;
      if (Math.abs(state.velLon) > 1e-4 || Math.abs(state.velLat) > 1e-4) {
        state.camLonDeg = ((state.camLonDeg + state.velLon + 540.0) % 360.0) - 180.0;
        state.camLatDeg = THREE.MathUtils.clamp(state.camLatDeg + state.velLat, -86.0, 86.0);
      }
    }

    // 1. Compute double-precision positions for all 54 objects
    const { stateMap, decYear } = computeAllPositionsKm(state.simTimeMs);

    // 2. Sync floating-origin 3D meshes, rings, belts & heliosphere
    if (btnMercuryMap) btnMercuryMap.style.display = (state.active && state.focusId === 'mercury') ? '' : 'none';
    if (btnVenusMap) btnVenusMap.style.display = (state.active && state.focusId === 'venus') ? '' : 'none';
    if (btnMarsMap) btnMarsMap.style.display = (state.active && state.focusId === 'mars') ? '' : 'none';
    if (sunMapBtn) { sunMapBtn.style.display = (state.active && state.focusId === 'sun') ? '' : 'none'; if (sunMapBtn.style.display !== 'none') syncSunMapBtnLabel(); }
    const { unitsPerKm, focusSt } = spaceScene.syncScene(stateMap, state.focusId, state.camDistKm, state.simTimeMs, {
      enhancedScale: state.enhancedScale,
      showOrbits: state.showOrbits,
      showBelts: state.showBelts
    });

    // 3. Position camera on exact 1000-unit sphere around floating origin (0, 0, 0)
    const rCam = 1000.0;
    const phi = (90.0 - state.camLatDeg) * DEG2RAD;
    const theta = (state.camLonDeg + 180.0) * DEG2RAD;
    camera.position.set(
      -rCam * Math.sin(phi) * Math.cos(theta),
       rCam * Math.cos(phi),
       rCam * Math.sin(phi) * Math.sin(theta)
    );
    camera.near = 1.0;
    camera.far = 2000000.0;
    camera.updateProjectionMatrix();
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);

    // 4. Render 3D scene (skybox auto-locks around camera.position inside renderer.render!)
    renderer.render(scene, camera);

    // 5. Render 2D glowing beacons, landmarks & heliosphere labels
    window.__SPACE_SIM_STATE = { simTimeMs: state.simTimeMs, focusId: state.focusId, camDistKm: state.camDistKm, showOrbits: state.showOrbits, showLabels: state.showLabels, unitsPerKm };
    drawSpace2DOverlay(stateMap, focusSt, unitsPerKm, decYear);

    // 6. Update HUD telemetry readouts
    const valZoomEl = document.getElementById('val-zoom');
    if (valZoomEl) valZoomEl.textContent = formatKmOrAu(state.camDistKm);
    const tileZEl = document.getElementById('tile-z-readout');
    if (tileZEl) tileZEl.textContent = state.enhancedScale ? 'ENH' : '1:1';
    const coordEl = document.getElementById('coord-readout');
    if (coordEl) coordEl.textContent = `${focusBodyObj.name.toUpperCase()} LAT:${state.camLatDeg.toFixed(1)}° LON:${state.camLonDeg.toFixed(1)}°`;
    if (zoomSliderEl && document.activeElement !== zoomSliderEl) {
      const t = (Math.log(state.camDistKm) - Math.log(maxKm)) / (Math.log(minKm) - Math.log(maxKm));
      zoomSliderEl.value = String(Math.round(THREE.MathUtils.clamp(t, 0, 1) * 1000));
    }

    if (nowMs - state.lastCardMs > 750) {
      state.lastCardMs = nowMs;
      updateTelemetryCard(focusBodyObj, focusSt);
    }
  }

  // --- Wire Nav Bar & Panel Controls ---
  btnOverview250?.addEventListener('click', (ev) => { ev.stopPropagation(); focusSolarOverview250Au(); });
  btnScaleToggle?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    state.enhancedScale = !state.enhancedScale;
    syncNavBarUI();
  });
  btnOrbitsToggle?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    state.showOrbits = !state.showOrbits;
    syncNavBarUI();
  });
  btnBeltsToggle?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    state.showBelts = !state.showBelts;
    syncNavBarUI();
  });
  btnTimeNow?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    state.timeOffsetMs = 0;
    state.simTimeMs = Date.now();
    state.timeSpeedIdx = 0;
    state.timePlaying = true;
    syncNavBarUI();
  });
  btnTime2031?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    state.simTimeMs = Date.now() + 5 * 365.25 * 86400000;
    state.timeOffsetMs = state.simTimeMs - Date.now();
    syncNavBarUI();
  });
  btnTime2036?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    state.simTimeMs = Date.now() + 10 * 365.25 * 86400000;
    state.timeOffsetMs = state.simTimeMs - Date.now();
    syncNavBarUI();
  });
  btnTimePlay?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    state.timePlaying = !state.timePlaying;
    syncNavBarUI();
  });
  btnTimeSpeed?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    state.timeSpeedIdx = (state.timeSpeedIdx + 1) % TIME_SPEEDS.length;
    state.timePlaying = true;
    syncNavBarUI();
  });
  btnReturnEarth?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    exitToEarth();
  });
  btnPanelClose?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    setPanelOpen(false);
  });
  filterInput?.addEventListener('input', () => renderExplorerCatalog(filterInput.value));
  panel?.addEventListener('wheel', (ev) => ev.stopPropagation(), { passive: true });
  panel?.addEventListener('pointerdown', (ev) => ev.stopPropagation());

  // Zoom slider & +/- buttons while in Space mode
  zoomSliderEl?.addEventListener('input', (ev) => {
    if (!state.active) return;
    ev.stopPropagation();
    const b = CATALOG_BY_ID.get(state.focusId);
    const { minKm, maxKm } = getMinMaxDistKm(b);
    const t = THREE.MathUtils.clamp(Number(zoomSliderEl.value) / 1000.0, 0, 1);
    state.targetDistKm = maxKm * Math.pow(minKm / maxKm, t);
  }, true);

  // --- Capture-Phase Global Input Interceptors ---
  const UI_IGNORE_SEL = '.hud-panel, #selected-card, #solar-system-panel, #space-nav-bar, #nasa-sdo-photo-modal, #nws-alert-full-card, #kc2g-map-card, #bepi-view-card, .gnb-bar, #global-nav-dropdown, #global-nav-bar, #ui-shell-topbar, #ui-shell-rail, #ui-shell-drawer, #active-data-ledger, #universal-center-modal, #spacecraft-telemetry-dock .telemetry-card, button, a, input, select, textarea, label';

  window.addEventListener('wheel', (ev) => {
    if (!state.active || window.__BEPICOLOMBO_VIEW_ACTIVE) return;
    if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest(UI_IGNORE_SEL)) return;
    ev.preventDefault();
    ev.stopPropagation();
    ev.stopImmediatePropagation();
    const factor = ev.deltaY < 0 ? 0.80 : 1.25;
    const b = CATALOG_BY_ID.get(state.focusId);
    const { minKm, maxKm } = getMinMaxDistKm(b);
    state.targetDistKm = THREE.MathUtils.clamp(state.targetDistKm * factor, minKm, maxKm);
  }, { passive: false, capture: true });

  window.addEventListener('pointerdown', (ev) => {
    if (!state.active || window.__BEPICOLOMBO_VIEW_ACTIVE || ev.button !== 0) return;
    if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest(UI_IGNORE_SEL)) return;
    ev.stopPropagation();
    ev.stopImmediatePropagation();
    state.dragging = true;
    state.lastX = ev.clientX;
    state.lastY = ev.clientY;
    state.downX = ev.clientX;
    state.downY = ev.clientY;
    state.velLat = 0;
    state.velLon = 0;
  }, true);

  window.addEventListener('pointermove', (ev) => {
    if (!state.active || window.__BEPICOLOMBO_VIEW_ACTIVE) return;
    if (state.dragging) {
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      if (typeof ev.buttons === 'number' && (ev.buttons & 1) === 0) {
        state.dragging = false;
        return;
      }
      const dx = ev.clientX - state.lastX;
      const dy = ev.clientY - state.lastY;
      state.lastX = ev.clientX;
      state.lastY = ev.clientY;
      state.velLon = -dx * 0.25;
      state.velLat = dy * 0.25;
      state.camLonDeg = ((state.camLonDeg + state.velLon + 540.0) % 360.0) - 180.0;
      state.camLatDeg = THREE.MathUtils.clamp(state.camLatDeg + state.velLat, -86.0, 86.0);
      return;
    }

    if (window.__HOVERED_SPACECRAFT_ENGINE) {
      state.hoveredBeacon = null;
      return;
    }

    // Hover test over 2D beacons
    let hit = null;
    for (let i = 0; i < state.beacons.length; i++) {
      const bc = state.beacons[i];
      const b = bc.box;
      if (ev.clientX >= b.x && ev.clientX <= b.x + b.w && ev.clientY >= b.y && ev.clientY <= b.y + b.h) {
        hit = bc;
        break;
      }
    }
    state.hoveredBeacon = hit;
    if (hit && tooltipEl) {
      tooltipEl.style.display = 'block';
      tooltipEl.style.left = ev.clientX + 'px';
      tooltipEl.style.right = 'auto';
      tooltipEl.style.top = Math.max(18, Math.min(window.innerHeight - 160, ev.clientY)) + 'px';
      tooltipEl.style.bottom = 'auto';
      tooltipEl.style.transform = ev.clientX < 340 ? 'translate(18px, -12px)' : 'translate(calc(-100% - 18px), -12px)';
      tooltipEl.style.borderColor = hit.body.color || '#38bdf8';
      tooltipEl.innerHTML =
        `<div class="tt-header"><span class="tt-call" style="color:${hit.body.color || '#fde047'};">${hit.body.icon} ${hit.body.name}</span>` +
        `<span class="tt-freq">${hit.st.rAu.toFixed(2)} AU</span></div>` +
        `<div class="tt-meta"><b>${hit.body.type}</b><br/>` +
        `Earth Dist: <b>${hit.st.earthDistAu.toFixed(3)} AU</b> (${formatLightTime(hit.st.lightSec)})<br/>` +
        `Speed: <b>${hit.st.speedKms.toFixed(2)} km/s</b> • Click to fly here!</div>`;
      renderer.domElement.style.cursor = 'pointer';
    } else if (!hit && tooltipEl && state.active && !window.__HOVERED_SPACECRAFT_ENGINE) {
      tooltipEl.style.display = 'none';
      renderer.domElement.style.cursor = 'grab';
    }
  }, true);

  const stopDrag = () => { state.dragging = false; };
  window.addEventListener('pointerup', stopDrag, true);
  window.addEventListener('pointercancel', stopDrag, true);
  window.addEventListener('blur', stopDrag, true);

  // Unified HUD Button & Viewport Beacon Click Router (Capture Phase)
  let lastToggleMs = 0;
  window.addEventListener('click', (ev) => {
    const t = ev.target;
    if (t && typeof t.closest === 'function') {
      if (t.closest('#bepi-view-card, .gnb-bar, #global-nav-dropdown')) return;
      if (t.closest('#btn-solar-system')) {
        const now = performance.now();
        if (now - lastToggleMs > 120) {
          lastToggleMs = now;
          setPanelOpen(panel && panel.style.display !== 'flex');
        }
        ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
        return;
      }
      if (t.closest('#btn-focus-sun')) {
        ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
        focusBody('sun');
        return;
      }
      if (t.closest('#btn-focus-mercury')) {
        ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
        focusBody('mercury');
        return;
      }
      if (t.closest('#btn-focus-venus')) {
        ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
        focusBody('venus');
        return;
      }
      if (t.closest('#btn-focus-mars')) {
        ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
        focusBody('mars');
        return;
      }
      if (t.closest('#btn-focus-earth, #btn-reset')) {
        if (state.active || window.__BEPICOLOMBO_VIEW_ACTIVE) exitToEarth();
        return;
      }
      if (t.closest('#btn-focus-moon')) {
        if (state.active || window.__BEPICOLOMBO_VIEW_ACTIVE) exitToMoon();
        return;
      }
      if (t.closest('#btn-lunar-orbit-ring')) {
        state.showOrbits = !state.showOrbits;
        syncNavBarUI();
        return;
      }
      if (t.closest('#btn-zoom-in') && state.active && !window.__BEPICOLOMBO_VIEW_ACTIVE) {
        ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
        const { minKm, maxKm } = getMinMaxDistKm(CATALOG_BY_ID.get(state.focusId));
        state.targetDistKm = THREE.MathUtils.clamp(state.targetDistKm * 0.65, minKm, maxKm);
        return;
      }
      if (t.closest('#btn-zoom-out') && state.active && !window.__BEPICOLOMBO_VIEW_ACTIVE) {
        ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
        const { minKm, maxKm } = getMinMaxDistKm(CATALOG_BY_ID.get(state.focusId));
        state.targetDistKm = THREE.MathUtils.clamp(state.targetDistKm * 1.55, minKm, maxKm);
        return;
      }
    }

    // Click on a glowing 2D beacon -> fly straight there (only if not over/clicking a spacecraft engine pill)!
    if (
      state.active &&
      !window.__BEPICOLOMBO_VIEW_ACTIVE &&
      state.hoveredBeacon &&
      !window.__HOVERED_SPACECRAFT_ENGINE &&
      (performance.now() - (window.__LAST_SPACECRAFT_CLICK_MS || 0)) > 250
    ) {
      if (Math.hypot(ev.clientX - state.downX, ev.clientY - state.downY) <= 6) {
        ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
        focusBody(state.hoveredBeacon.id);
      }
    }
  }, true);

  const api = {
    rev: '14.04',
    isActive: () => state.active,
    getFocusId: () => state.focusId,
    getState: () => state,
    spaceScene,
    focusBody,
    focusSolarOverview250Au,
    exitToEarth,
    exitToMoon,
    openExplorer: () => setPanelOpen(true),
    closeExplorer: () => setPanelOpen(false),
    toggleExplorer: () => setPanelOpen(panel && panel.style.display !== 'flex'),
    renderFrame,
    bodyCount: SOLAR_CATALOG.length
  };

  window.__SPACE_NAV = api;
  window.__toggleSolarSystemPanel = (ev) => {
    if (ev) { ev.preventDefault(); ev.stopPropagation(); }
    api.toggleExplorer();
  };
  window.__activateSunSpotsView = (ev) => {
    if (ev) { ev.preventDefault(); ev.stopPropagation(); }
    focusBody('sun');
  };
  window.__activateMarsView = (ev) => {
    if (ev) { ev.preventDefault(); ev.stopPropagation(); }
    focusBody('mars');
  };

  console.log('[SPACE NAV REV 9.0] Unified Floating-Origin Solar System Ready:', {
    bodies: SOLAR_CATALOG.length,
    rangeAu: '0 -> 260 AU (Voyager 2036 Horizon)',
    defaultScale: 'True 1:1 + Clickable Beacons'
  });

  return api;
}
