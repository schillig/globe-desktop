/**
 * @file mercury_spacecraft_engine.js
 * @module MercurySpacecraftEngine
 * @description
 * Live 3D ESA/JAXA BepiColombo (`MPO` & `Mio`) Hermean Orbital Propagation Engine.
 *
 * Responsibilities:
 * 1. Propagates BepiColombo around Mercury (`GM = 22032.09 km^3/s^2`), transitioning automatically
 *    at the Dec 9, 2026 separation epoch from the 75-hour composite capture stack (`635 × 63,270 km`)
 *    into independent ESA MPO (`480 × 1,500 km`) and JAXA Mio (`590 × 11,640 km`) science orbits.
 */

import * as THREE from './node_modules/three/build/three.module.js';
import { drawRealSpacecraft2DThumb, buildSpacecraftPhotoCardHtml } from './spacecraft_media_registry.js';

const R_MERCURY_KM = 2439.7;
const GM_MERCURY_KM3_S2 = 22032.09;
const DEG2RAD = Math.PI / 180.0;

const MOI_EPOCH_MS = Date.UTC(2026, 10, 21, 18, 24, 0); // 2026-11-21 18:24 UTC
const SEP_EPOCH_MS = Date.UTC(2026, 11, 9, 18, 0, 0);   // 2026-12-09 UTC (MPO/Mio separation)

export const MERCURY_SPACECRAFT = [
  {
    id: 'BEPI_STACK',
    callSign: 'BEPICOLOMBO (MPO+MIO)',
    name: 'BepiColombo Composite Stack — MPO + MOSIF + Mio (ESA / JAXA)',
    agency: 'ESA / JAXA',
    status: 'ACTIVE',
    statusBadge: 'LIVE CAPTURE',
    phaseMode: 'PRE_SEP', // Visible Nov 21 – Dec 9, 2026
    perihermionKm: 635.0,
    apohermionKm: 63270.0, // Real 75-hour capture orbit achieved Nov 21, 2026
    incDeg: 90.0,
    raanDeg: 38.0,
    argPeriDeg: 270.0,
    meanAnomalyEpochDeg: 42.0,
    colorHex: '#38bdf8',
    launchDate: 'Oct 20, 2018 (Ariane 5) • MOI Nov 21, 2026',
    massSpec: '1,485 kg stacked (MPO 1,230 kg + Mio 255 kg + MOSIF)',
    orbitSummary: '75-hour polar capture orbit (635 × 63,270 km) following Nov 21, 2026 MOI; MPO & Mio separate Dec 9–10, 2026',
    frequencies: ['8420.0 MHz (X-Band Cebreros DSN)', '32000 MHz (Ka-Band Science)'],
    instruments: '16 combined instruments (SIMBIO-SYS, BELA, MERTIS, MIXS, MORE, MGF, MPPE, PWI, MSASI, MDM)',
    url: 'https://www.esa.int/bepicolombo'
  },
  {
    id: 'BEPI_MPO',
    callSign: 'BEPICOLOMBO MPO',
    name: 'Mercury Planetary Orbiter — MPO (ESA)',
    agency: 'ESA',
    status: 'ACTIVE',
    statusBadge: 'LIVE SCIENCE',
    phaseMode: 'POST_SEP', // Visible from Dec 9, 2026 onward
    perihermionKm: 480.0,
    apohermionKm: 1500.0, // 2.36-hour polar science orbit
    incDeg: 90.0,
    raanDeg: 38.0,
    argPeriDeg: 270.0,
    meanAnomalyEpochDeg: 110.0,
    colorHex: '#38bdf8',
    launchDate: 'Oct 20, 2018 • MOI Nov 21, 2026 • Science Apr 2027',
    massSpec: '1,230 kg wet • 3-axis nadir-pointing • 1-wing solar array + radiator',
    orbitSummary: '2.36-hour low polar mapping orbit (480 × 1,500 km, 90° incl.) for global geology, gravity & thermal spectroscopy',
    frequencies: ['8420.0 MHz (X-Band TT&C)', '32000 MHz (Ka-Band MORE Gravity & High-Rate)'],
    instruments: 'SIMBIO-SYS, BELA Laser Altimeter, MERTIS, MIXS, SIXS, MGNS, MORE, ISA, MPO-MAG, PHEBUS, SERENA',
    url: 'https://www.esa.int/bepicolombo'
  },
  {
    id: 'BEPI_MIO',
    callSign: 'BEPICOLOMBO MIO',
    name: 'Mercury Magnetospheric Orbiter — Mio / MMO (JAXA)',
    agency: 'JAXA',
    status: 'ACTIVE',
    statusBadge: 'LIVE SCIENCE',
    phaseMode: 'POST_SEP', // Visible from Dec 9, 2026 onward
    perihermionKm: 590.0,
    apohermionKm: 11640.0, // 9.3-hour polar magnetospheric orbit
    incDeg: 90.0,
    raanDeg: 44.0,
    argPeriDeg: 270.0,
    meanAnomalyEpochDeg: 225.0,
    colorHex: '#facc15',
    launchDate: 'Oct 20, 2018 • Deployed from MPO Dec 9–10, 2026',
    massSpec: '255 kg octagonal drum • 15 rpm spin-stabilized • 4× 15m wire antennas',
    orbitSummary: '9.3-hour elliptical polar magnetospheric orbit (590 × 11,640 km, 90° incl.) probing Mercury magnetic field & solar wind',
    frequencies: ['8428.0 MHz (X-Band Phased Array HGA — Usuda/Misasa)'],
    instruments: 'MGF Magnetometer (2× 5m masts), MPPE Plasma Suite, PWI Plasma Waves, MSASI Sodium Imager, MDM Dust Monitor',
    url: 'https://www.isas.jaxa.jp/en/missions/spacecraft/current/mmo.html'
  }
];
window.__MERCURY_SPACECRAFT_LIST = MERCURY_SPACECRAFT;
for (const _sc of MERCURY_SPACECRAFT) { _sc._parentCtx = 'MERCURY'; }


function solveKepler(M, e) {
  let E = M;
  for (let i = 0; i < 8; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1.0 - e * Math.cos(E);
    E -= f / Math.max(1e-6, fp);
  }
  return E;
}

function propagateMercurySpacecraft(sc, simTimeMs, nuOverrideRad = null) {
  const rpKm = R_MERCURY_KM + sc.perihermionKm;
  const raKm = R_MERCURY_KM + sc.apohermionKm;
  const aKm = 0.5 * (rpKm + raKm);
  const e = Math.max(0.0, (raKm - rpKm) / (raKm + rpKm));
  const periodSec = 2.0 * Math.PI * Math.sqrt((aKm * aKm * aKm) / GM_MERCURY_KM3_S2);

  let nuRad;
  let rKm;
  if (nuOverrideRad !== null) {
    nuRad = nuOverrideRad;
    rKm = (aKm * (1.0 - e * e)) / (1.0 + e * Math.cos(nuRad));
  } else {
    const dtSec = (simTimeMs - MOI_EPOCH_MS) / 1000.0;
    const nRadPerSec = (2.0 * Math.PI) / periodSec;
    const M0 = (sc.meanAnomalyEpochDeg || 0) * DEG2RAD;
    const M = (((M0 + nRadPerSec * dtSec) % (Math.PI * 2.0)) + Math.PI * 2.0) % (Math.PI * 2.0);
    const E = solveKepler(M, e);
    nuRad = 2.0 * Math.atan2(
      Math.sqrt(1.0 + e) * Math.sin(E * 0.5),
      Math.sqrt(1.0 - e) * Math.cos(E * 0.5)
    );
    rKm = aKm * (1.0 - e * Math.cos(E));
  }

  const speedKms = Math.sqrt(Math.max(0.01, GM_MERCURY_KM3_S2 * (2.0 / rKm - 1.0 / aKm)));
  const altKm = rKm - R_MERCURY_KM;

  const u = (sc.argPeriDeg || 0) * DEG2RAD + nuRad;
  const O = (sc.raanDeg || 0) * DEG2RAD;
  const I = (sc.incDeg || 0) * DEG2RAD;
  const cosU = Math.cos(u), sinU = Math.sin(u);
  const cosO = Math.cos(O), sinO = Math.sin(O);
  const cosI = Math.cos(I), sinI = Math.sin(I);

  const dirX = cosO * cosU - sinO * sinU * cosI;
  const dirY = sinU * sinI;
  const dirZ = sinO * cosU + cosO * sinU * cosI;

  const trueMercuryUnits = rKm / R_MERCURY_KM;
  const _tClr = Math.max(0.0, Math.min(1.0, 1.0 - altKm / 1500.0));
  const clearance = 0.045 * _tClr * _tClr * (3.0 - 2.0 * _tClr);
  const rUnits = trueMercuryUnits + clearance;

  return {
    x: dirX * rUnits,
    y: dirY * rUnits,
    z: dirZ * rUnits,
    rKm,
    altKm,
    speedKms,
    periodHrs: periodSec / 3600.0
  };
}

function isSpacecraftActiveAtTime(sc, simTimeMs) {
  if (sc.phaseMode === 'PRE_SEP') {
    return simTimeMs >= MOI_EPOCH_MS - 30 * 86400000 && simTimeMs < SEP_EPOCH_MS;
  }
  return simTimeMs >= SEP_EPOCH_MS;
}

function createBepiColombo3DMesh(sc) {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.25, emissive: 0x1e293b, emissiveIntensity: 0.35 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a83e, roughness: 0.35, metalness: 0.72, emissive: 0x332200, emissiveIntensity: 0.35 });
  const solarMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.25, metalness: 0.5, emissive: new THREE.Color(sc.colorHex), emissiveIntensity: 0.45 });

  if (sc.id === 'BEPI_MIO') {
    // Mio (MMO): Octagonal silver/gold drum + 4 thin wire antennas + 2 magnetometer masts
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.055, 8), goldMat);
    const wire1 = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.34, 4), whiteMat);
    wire1.rotation.z = Math.PI * 0.5;
    const wire2 = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.34, 4), whiteMat);
    wire2.rotation.x = Math.PI * 0.5;
    g.add(drum, wire1, wire2);
  } else {
    // MPO (or MPO + MOSIF stack): White ceramic MLI bus + single long solar wing + HGA dish
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.09), whiteMat);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.065, 0.008), solarMat);
    wing.position.x = 0.21;
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.012, 0.018, 12), whiteMat);
    dish.position.set(-0.04, 0.055, 0);
    g.add(bus, wing, dish);

    if (sc.id === 'BEPI_STACK') {
      // MOSIF sunshield cone cradling Mio on top of MPO
      const mosif = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.075, 8), goldMat);
      mosif.position.y = 0.082;
      g.add(mosif);
    }
  }

  g.renderOrder = 66;
  return g;
}

function buildOrbitCurveLine(sc) {
  const pts = [];
  const N = 160;
  for (let i = 0; i <= N; i++) {
    const nu = (i / N) * Math.PI * 2.0;
    const st = propagateMercurySpacecraft(sc, MOI_EPOCH_MS, nu);
    pts.push(new THREE.Vector3(st.x, st.y, st.z));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: new THREE.Color(sc.colorHex),
    transparent: true,
    opacity: 0.72,
    depthWrite: false
  });
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  line.renderOrder = 58;
  return line;
}

function getSimTimeMsFallback() {
  const s = window.__SPACE_SIM_STATE;
  if (s && Number.isFinite(s.simTimeMs)) return s.simTimeMs;
  return Date.now();
}

function areLabelsEnabled() {
  const s = window.__SPACE_SIM_STATE;
  if (s && typeof s.showLabels === 'boolean') return s.showLabels;
  const btn = document.getElementById('btn-space-labels-toggle');
  return !btn || btn.classList.contains('btn-labels-on');
}

function areOrbitsEnabled() {
  const s = window.__SPACE_SIM_STATE;
  if (s && typeof s.showOrbits === 'boolean') return s.showOrbits;
  const btn = document.getElementById('btn-space-orbits');
  return !btn || btn.classList.contains('active');
}

function drawRoundedPill(ctx, x, y, w, h, r = 5) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function renderMercurySpacecraftCard(sc, st) {
  if (window.__BEPICOLOMBO_VIEW_ACTIVE) return;
  const card = document.getElementById('selected-card');
  if (!card || !sc || !st) return;
  card.style.display = 'block';
  card.style.borderColor = sc.colorHex || '#38bdf8';

  const linkHtml = sc.url
    ? ` <a href="#" id="btn-open-mercury-sat-url" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:8px;">[Mission Page ↗]</a>`
    : '';
  const inspectBtnHtml = String(sc.id || '').startsWith('BEPI')
    ? ` <button id="btn-open-bepi-3d-inspect" class="zoom-btn-mini" style="width:auto;padding:0 7px;font-size:10px;border-color:#fde047;color:#fde047;margin-left:6px;">🛰️ Open 3D BepiColombo View</button>`
    : '';

  document.getElementById('card-name').innerHTML =
    `🛰️ ${sc.name} <span style="color:#4ade80; font-size:10.5px; font-family:monospace;">[${sc.statusBadge}]</span>` + linkHtml + inspectBtnHtml;

  const photoHtml = buildSpacecraftPhotoCardHtml(sc.id);
  document.getElementById('card-details').innerHTML =
    photoHtml +
    `<b>Mercury Altitude:</b> <span style="color:#fde047; font-family:monospace; font-weight:800;">${Math.round(st.altKm).toLocaleString()} km</span> &bull; ` +
    `<b>Orbital Speed:</b> <span style="color:#a7f3d0; font-family:monospace;">${st.speedKms.toFixed(2)} km/s</span> &bull; ` +
    `<b>Period:</b> <span style="color:#7dd3fc; font-family:monospace;">${st.periodHrs.toFixed(1)} hrs</span><br/>` +
    `<b>Agency &amp; Timeline:</b> <span style="color:#f8fafc; font-weight:700;">${sc.agency}</span> &bull; <span style="color:#cbd5e1; font-family:monospace;">${sc.launchDate}</span><br/>` +
    `<b>Orbit Regime:</b> <span style="color:#67e8f9;">${sc.orbitSummary}</span><br/>` +
    `<b>Spacecraft Bus:</b> <span style="color:#fde68a; font-family:monospace;">${sc.massSpec}</span><br/>` +
    `<b>Comms:</b> <span style="color:#cbd5e1; font-family:monospace;">${sc.frequencies.join(' • ')}</span><br/>` +
    `<b>Science Payload:</b> <span style="color:#cbd5e1;">${sc.instruments}</span>`;

  document.getElementById('btn-open-bepi-3d-inspect')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (typeof window.__activateBepiColomboView === 'function') {
      window.__activateBepiColomboView();
    }
  });

  document.getElementById('btn-open-mercury-sat-url')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openExternalUrl === 'function') {
      window.globeDesktopAPI.openExternalUrl(sc.url);
    } else {
      window.open(sc.url, '_blank', 'noopener');
    }
  });
}

export function initMercurySpacecraftEngine({ scene, camera, renderer }) {
  if (window.__MERCURY_SPACECRAFT_INIT || !scene || !camera || !renderer) return;
  window.__MERCURY_SPACECRAFT_INIT = true;

  let overlayCanvas = document.getElementById('mercury-spacecraft-canvas');
  if (!overlayCanvas) {
    overlayCanvas = document.createElement('canvas');
    overlayCanvas.id = 'mercury-spacecraft-canvas';
    overlayCanvas.style.cssText = 'position:fixed; inset:0; width:100vw; height:100vh; pointer-events:none; z-index:16;';
    document.body.appendChild(overlayCanvas);
  }
  const octx = overlayCanvas.getContext('2d');

  function resizeOverlay() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    overlayCanvas.width = Math.floor(window.innerWidth * dpr);
    overlayCanvas.height = Math.floor(window.innerHeight * dpr);
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeOverlay();
  window.addEventListener('resize', resizeOverlay);

  const scRootGroup = new THREE.Group();
  scRootGroup.name = 'MercurySpacecraftSystemRev1237';
  scRootGroup.visible = false;
  let attachedParent = null;
  let cachedMercuryGroup = null;

  for (const sc of MERCURY_SPACECRAFT) {
    sc._orbitLine = buildOrbitCurveLine(sc);
    sc._parentCtx = 'MERCURY'; sc._mesh = createBepiColombo3DMesh(sc);
    scRootGroup.add(sc._orbitLine, sc._mesh);
  }

  function findMercurySpaceGroup() {
    if (cachedMercuryGroup && cachedMercuryGroup.parent) return cachedMercuryGroup;
    let found = null;
    scene.traverse((obj) => {
      if (found) return;
      if (obj && obj.isGroup && (obj.userData?.__spaceBodyId === 'mercury' || obj.name === 'mercury')) {
        found = obj;
      }
    });
    cachedMercuryGroup = found;
    return found;
  }

  let hoveredSc = null;
  let selectedSc = null;
  let downX = 0;
  let downY = 0;
  const tmpWorld = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();
  const tmpToSat = new THREE.Vector3();
  const tmpToMerc = new THREE.Vector3();

  window.addEventListener('pointerdown', (e) => {
    downX = e.clientX;
    downY = e.clientY;
  }, true);

  (window.__SPACECRAFT_CLEAR_HOOKS = window.__SPACECRAFT_CLEAR_HOOKS || []).push(() => {
    selectedSc = null;
    hoveredSc = null;
    if (window.__HOVERED_SPACECRAFT_ENGINE === 'MERCURY') window.__HOVERED_SPACECRAFT_ENGINE = null;
  });

  window.addEventListener('pointermove', (e) => {
    if (window.__BEPICOLOMBO_VIEW_ACTIVE || document.body?.dataset?.uiContext !== 'MERCURY') {
      hoveredSc = null;
      if (window.__HOVERED_SPACECRAFT_ENGINE === 'MERCURY') window.__HOVERED_SPACECRAFT_ENGINE = null;
      return;
    }
    let hit = null;
    for (const sc of MERCURY_SPACECRAFT) {
      if (!sc._visible2D) continue;
      const b = sc._box;
      if (b && e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) {
        hit = sc;
        break;
      }
      if (Math.hypot((sc._sx || 0) - e.clientX, (sc._sy || 0) - e.clientY) <= 13) {
        hit = sc;
        break;
      }
    }
    hoveredSc = hit;
    if (hit) {
      window.__HOVERED_SPACECRAFT_ENGINE = 'MERCURY';
    } else if (window.__HOVERED_SPACECRAFT_ENGINE === 'MERCURY') {
      window.__HOVERED_SPACECRAFT_ENGINE = null;
    }
    const tooltipEl = document.getElementById('hover-tooltip');
    if (hit && hit._lastState && tooltipEl) {
      const st = hit._lastState;
      tooltipEl.style.display = 'block';
      tooltipEl.style.left = `${e.clientX}px`;
      tooltipEl.style.right = 'auto';
      tooltipEl.style.top = `${Math.max(18, Math.min(window.innerHeight - 170, e.clientY))}px`;
      tooltipEl.style.bottom = 'auto';
      tooltipEl.style.transform = e.clientX < 310 ? 'translate(18px, -12px)' : 'translate(calc(-100% - 18px), -12px)';
      tooltipEl.style.borderColor = hit.colorHex;
      tooltipEl.innerHTML =
        `<div class="tt-header"><span class="tt-call" style="color:${hit.colorHex};">🛰️ ${hit.callSign}</span>` +
        `<span class="tt-freq" style="color:#4ade80;">${hit.statusBadge}</span></div>` +
        `<div class="tt-meta"><b style="color:#fff;">${hit.name}</b><br/>` +
        `<span style="color:#a7f3d0; font-family:monospace;">${Math.round(st.altKm).toLocaleString()} km alt • ${st.speedKms.toFixed(2)} km/s • ${st.periodHrs.toFixed(1)}h</span><br/>` +
        `${hit.orbitSummary}<br/><i style="color:#94a3b8;">Click for full mission telemetry</i></div>`;
      renderer.domElement.style.cursor = 'pointer';
    }
  }, true);

  window.addEventListener('click', (e) => {
    if (window.__BEPICOLOMBO_VIEW_ACTIVE || document.body?.dataset?.uiContext !== 'MERCURY') return;
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('#selected-card, .hud-panel, .gnb-bar, #global-nav-dropdown, #bepi-view-card')) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    if (hoveredSc && hoveredSc._lastState) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const clicked = hoveredSc;
      window.__LAST_SPACECRAFT_CLICK_MS = performance.now();
      window.__clearAllSpacecraftSelections?.();
      selectedSc = clicked;
      hoveredSc = clicked;
      window.__claimSpaceInfoCard?.('mercury_spacecraft', 'MERCURY', selectedSc.id);
      renderMercurySpacecraftCard(selectedSc, selectedSc._lastState);
    } else if (e.target === renderer.domElement) {
      selectedSc = null;
      window.__releaseSpaceInfoCard?.('mercury_spacecraft');
    }
  }, true);

  const prevRender = renderer.render.bind(renderer);
  let lastOverlayCleared = false;

  renderer.render = function renderWithMercurySpacecraft(scn, cam) {
    const isMercuryCtx = !window.__BEPICOLOMBO_VIEW_ACTIVE && document.body?.dataset?.uiContext === 'MERCURY';
    const mGroup = isMercuryCtx ? findMercurySpaceGroup() : null;
    const simTimeMs = getSimTimeMsFallback();

    if (isMercuryCtx && mGroup && mGroup.parent) {
      if (attachedParent !== mGroup.parent) {
        if (attachedParent) attachedParent.remove(scRootGroup);
        mGroup.parent.add(scRootGroup);
        attachedParent = mGroup.parent;
      }

      const rMercScene = Math.max(0.001, mGroup.scale.x || 1.0);
      scRootGroup.visible = true;
      scRootGroup.position.copy(mGroup.position);
      scRootGroup.scale.setScalar(rMercScene);
      scRootGroup.updateMatrixWorld(true);

      const showOrbits = areOrbitsEnabled();
      const camDistMercRadii = cam.position.distanceTo(mGroup.position) / rMercScene;
      const meshScale = THREE.MathUtils.clamp(camDistMercRadii * 0.22, 0.45, 6.0);

      const activeNames = [];
      for (const sc of MERCURY_SPACECRAFT) {
        const vis = isSpacecraftActiveAtTime(sc, simTimeMs);
        sc._activeNow = vis;
        if (!vis) {
          sc._orbitLine.visible = false;
          sc._mesh.visible = false;
          continue;
        }
        const st = propagateMercurySpacecraft(sc, simTimeMs, null);
        sc._lastState = st;
        sc._orbitLine.visible = showOrbits;
        sc._mesh.visible = true;
        sc._mesh.position.set(st.x, st.y, st.z);
        sc._mesh.scale.setScalar(meshScale);
        if (sc.id === 'BEPI_MIO') {
          sc._mesh.rotation.set(0.2, (Date.now() * 0.0016) % (Math.PI * 2), 0); // 15 rpm spin-stabilized
        } else {
          sc._mesh.lookAt(mGroup.position);
        }
        activeNames.push(`${sc.callSign} [${sc.statusBadge}]`);
      }

      window.__MERCURY_SPACECRAFT_DIAG = {
        rev: '14.01',
        simTimeIso: new Date(simTimeMs).toISOString(),
        phase: simTimeMs < SEP_EPOCH_MS ? 'CAPTURE_STACK_75H' : 'SEPARATED_MPO_MIO',
        activeCount: activeNames.length,
        activeSpacecraft: activeNames
      };
    } else {
      scRootGroup.visible = false;
      if (!window.__BEPICOLOMBO_VIEW_ACTIVE) selectedSc = null;
    }

    const res = prevRender(scn, cam);

    const w = window.innerWidth;
    const h = window.innerHeight;
    if (!isMercuryCtx || !mGroup) {
      if (!lastOverlayCleared) {
        octx.clearRect(0, 0, w, h);
        lastOverlayCleared = true;
      }
      return res;
    }

    lastOverlayCleared = false;
    octx.clearRect(0, 0, w, h);

    const showLabels = areLabelsEnabled();
    const rMercScene = Math.max(0.001, mGroup.scale.x || 1.0);
    const mWorldPos = mGroup.position;
    const distCamToMerc = cam.position.distanceTo(mWorldPos);
    const placed = [];

    octx.save();
    octx.font = '800 9.6px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    octx.textBaseline = 'middle';

    for (const sc of MERCURY_SPACECRAFT) {
      sc._visible2D = false;
      if (!sc._activeNow || !sc._lastState) continue;

      const st = sc._lastState;
      tmpWorld.set(
        mWorldPos.x + st.x * rMercScene,
        mWorldPos.y + st.y * rMercScene,
        mWorldPos.z + st.z * rMercScene
      );

      // Solid-Mercury horizon occlusion check
      tmpToSat.subVectors(tmpWorld, cam.position);
      const distCamToSat = tmpToSat.length();
      if (distCamToSat > distCamToMerc) {
        tmpToMerc.subVectors(mWorldPos, cam.position);
        const projRay = tmpToMerc.dot(tmpToSat) / Math.max(1e-5, distCamToSat);
        if (projRay > 0) {
          const perpSq = Math.max(0, distCamToMerc * distCamToMerc - projRay * projRay);
          if (perpSq < (rMercScene * 0.97) * (rMercScene * 0.97)) continue;
        }
      }

      tmpProj.copy(tmpWorld).project(cam);
      if (tmpProj.z < -1.0 || tmpProj.z > 1.0) continue;
      const sx = (tmpProj.x * 0.5 + 0.5) * w;
      const sy = (-tmpProj.y * 0.5 + 0.5) * h;
      if (sx < 14 || sx > w - 14 || sy < 48 || sy > h - 22) continue;

      sc._sx = sx;
      sc._sy = sy;
      sc._visible2D = true;

      const isHov = hoveredSc === sc || selectedSc === sc;

      drawRealSpacecraft2DThumb(octx, sc.id, sx, sy, isHov ? 16 : 13, sc.colorHex, isHov);

      if (!showLabels && !isHov) {
        sc._box = null;
        continue;
      }

      const tagText = `🛰️ ${sc.callSign} • ${Math.round(st.altKm).toLocaleString()} km • ${st.speedKms.toFixed(2)} km/s`;
      const tw = Math.ceil(octx.measureText(tagText).width);
      const pillW = tw + 12;
      const pillH = 18;
      let bx = sx + 11;
      let by = sy - 9;
      if (bx + pillW > w - 12) bx = sx - pillW - 11;

      for (let pass = 0; pass < 6; pass++) {
        let hit = false;
        for (const b of placed) {
          if (bx < b.x + b.w + 3 && bx + pillW + 3 > b.x && by < b.y + b.h + 3 && by + pillH + 3 > b.y) {
            by = b.y + b.h + 3;
            hit = true;
          }
        }
        if (!hit) break;
      }

      const box = { x: bx, y: by, w: pillW, h: pillH };
      placed.push(box);
      sc._box = box;

      octx.fillStyle = isHov ? sc.colorHex : 'rgba(8, 13, 26, 0.90)';
      octx.strokeStyle = isHov ? '#ffffff' : sc.colorHex;
      octx.lineWidth = isHov ? 1.8 : 1.25;
      drawRoundedPill(octx, bx, by, pillW, pillH);
      octx.fillStyle = isHov ? '#050811' : '#f8fafc';
      octx.fillText(tagText, bx + 6, by + pillH * 0.5);
    }

    octx.restore();
    return res;
  };

  setInterval(() => {
    if (
      !window.__BEPICOLOMBO_VIEW_ACTIVE &&
      selectedSc &&
      selectedSc._lastState &&
      document.body?.dataset?.uiContext === 'MERCURY' &&
      window.__SPACE_CARD_LOCK?.owner === 'mercury_spacecraft'
    ) {
      renderMercurySpacecraftCard(selectedSc, selectedSc._lastState);
    }
  }, 1000);

  console.log('[MERCURY SPACECRAFT REV 14.01] BepiColombo (MPO + Mio) live Mercury orbiter engine wired.');
}
