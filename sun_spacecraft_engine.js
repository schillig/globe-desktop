/**
 * @file sun_spacecraft_engine.js
 * @module SunSpacecraftEngine
 * @description
 * Live 3D Heliocentric Solar Probes & Sun–Earth L1/L2 Space Telescope Fleet Engine.
 *
 * Fleet Modeled:
 * - Heliocentric Solar Probes: Parker Solar Probe (0.0459 × 0.73 AU), Solar Orbiter (0.284 × 0.91 AU), STEREO-A.
 * - Sun–Earth L2 Space Telescopes (1.5M km anti-sunward): JWST, Nancy Grace Roman, Euclid.
 * - Sun–Earth L1 Solar Observatory (1.5M km sunward): SOHO.
 */

import * as THREE from './node_modules/three/build/three.module.js';
import { drawRealSpacecraft2DThumb, buildSpacecraftPhotoCardHtml } from './spacecraft_media_registry.js';

const AU_KM = 149597870.7;
const GM_SUN_AU3_DAY2 = 0.0002959122082855911; // k^2 (Gaussian gravitational constant squared)
const DEG2RAD = Math.PI / 180.0;
const EPOCH_J2026_MS = Date.UTC(2026, 0, 1, 0, 0, 0);

export const SUN_SPACECRAFT = [
  // --- Heliocentric Solar Probes ---
  {
    id: 'PSP',
    kind: 'HELIO',
    callSign: 'PARKER SOLAR PROBE',
    name: 'Parker Solar Probe — PSP (NASA / JHUAPL)',
    agency: 'NASA / JHUAPL',
    statusBadge: 'LIVE PROBE',
    perihelionAu: 0.0459, // 6.16M km (9.86 R_sun)
    aphelionAu: 0.730,
    incDeg: 3.4,
    raanDeg: 112.0,
    argPeriDeg: 28.0,
    meanAnomalyEpochDeg: 145.0,
    colorHex: '#fb923c',
    launchDate: 'Aug 12, 2018 (Delta IV Heavy) • 28+ Solar Passes',
    orbitSummary: '88-day extreme solar-corona ellipse (0.0459 × 0.73 AU) diving to 6.16M km from the Sun at up to 192 km/s',
    instruments: 'FIELDS, WISPR Coronagraph, SWEAP Solar Wind Cup, IS☉IS Energetic Particles',
    url: 'https://science.nasa.gov/mission/parker-solar-probe/'
  },
  {
    id: 'SOLO',
    kind: 'HELIO',
    callSign: 'SOLAR ORBITER',
    name: 'Solar Orbiter — SolO (ESA / NASA)',
    agency: 'ESA / NASA',
    statusBadge: 'LIVE PROBE',
    perihelionAu: 0.284,
    aphelionAu: 0.910,
    incDeg: 17.5, // Tilted out of ecliptic to image solar poles
    raanDeg: 215.0,
    argPeriDeg: 140.0,
    meanAnomalyEpochDeg: 62.0,
    colorHex: '#facc15',
    launchDate: 'Feb 10, 2020 (Atlas V)',
    orbitSummary: '168-day inclined heliocentric orbit (0.284 × 0.91 AU, 17.5° incl.) imaging the Sun\'s polar magnetic fields',
    instruments: 'EUI, PHI Magnetograph, Metis Coronagraph, SoloHI, SPICE, STIX, MAG, RPW, SWA, EPD',
    url: 'https://www.esa.int/Science_Exploration/Space_Science/Solar_Orbiter'
  },
  {
    id: 'STEREO_A',
    kind: 'HELIO',
    callSign: 'STEREO-A',
    name: 'STEREO-Ahead Solar Observatory (NASA)',
    agency: 'NASA',
    statusBadge: 'LIVE PROBE',
    perihelionAu: 0.956,
    aphelionAu: 1.008,
    incDeg: 0.12,
    raanDeg: 45.0,
    argPeriDeg: 85.0,
    meanAnomalyEpochDeg: 295.0,
    colorHex: '#38bdf8',
    launchDate: 'Oct 26, 2006 (Delta II)',
    orbitSummary: '346-day heliocentric orbit (~0.96–1.01 AU) providing stereoscopic CME & space-weather imaging',
    instruments: 'SECCHI (EUVI, COR1/2, HI1/2), IMPACT, PLASTIC, S/WAVES',
    url: 'https://stereo.gsfc.nasa.gov/'
  },

  // --- Sun–Earth L2 Space Telescopes ---
  {
    id: 'JWST',
    kind: 'L2',
    callSign: 'JWST (WEBB)',
    name: 'James Webb Space Telescope — JWST (NASA / ESA / CSA)',
    agency: 'NASA / ESA / CSA',
    statusBadge: 'LIVE L2',
    haloRadiusAu: 0.0052, // ~780,000 km halo amplitude
    haloPeriodDays: 180.0,
    haloPhaseDeg: 20.0,
    visualOffsetAngleDeg: 0.0,
    colorHex: '#fde047',
    launchDate: 'Dec 25, 2021 (Ariane 5) • L2 Arrival Jan 24, 2022',
    orbitSummary: 'Sun–Earth L2 halo orbit (~1.50M km anti-sunward of Earth) shielded at < 50 K by a 5-layer sunshield',
    instruments: '6.5m Gold Be Mirror • NIRCam, NIRSpec, MIRI (Mid-IR), FGS/NIRISS',
    url: 'https://science.nasa.gov/mission/webb/'
  },
  {
    id: 'ROMAN',
    kind: 'L2',
    callSign: 'ROMAN (RST)',
    name: 'Nancy Grace Roman Space Telescope (NASA)',
    agency: 'NASA / GSFC',
    statusBadge: 'LIVE L2',
    haloRadiusAu: 0.0046,
    haloPeriodDays: 180.0,
    haloPhaseDeg: 140.0,
    visualOffsetAngleDeg: 120.0,
    colorHex: '#c084fc',
    launchDate: 'Aug 30, 2026 (Falcon Heavy) • Sun–Earth L2',
    orbitSummary: 'Sun–Earth L2 halo orbit (~1.50M km anti-sunward of Earth) conducting wide-field dark-energy & exoplanet surveys',
    instruments: '2.4m Mirror • Wide Field Instrument (WFI, 200× Hubble FOV), Coronagraph Instrument (CGI)',
    url: 'https://science.nasa.gov/mission/roman-space-telescope/'
  },
  {
    id: 'EUCLID',
    kind: 'L2',
    callSign: 'EUCLID (ESA)',
    name: 'Euclid Dark-Universe Space Telescope (ESA)',
    agency: 'ESA',
    statusBadge: 'LIVE L2',
    haloRadiusAu: 0.0048,
    haloPeriodDays: 180.0,
    haloPhaseDeg: 260.0,
    visualOffsetAngleDeg: 240.0,
    colorHex: '#60a5fa',
    launchDate: 'Jul 1, 2023 (Falcon 9) • Sun–Earth L2',
    orbitSummary: 'Sun–Earth L2 halo orbit (~1.50M km anti-sunward of Earth) mapping 3D dark-matter & dark-energy geometry',
    instruments: '1.2m Korsch Telescope • VIS (600 MP Visible Imager), NISP (Near-IR Spectrometer & Photometer)',
    url: 'https://www.esa.int/Science_Exploration/Space_Science/Euclid'
  },

  // --- Sun–Earth L1 Solar Observatory ---
  {
    id: 'SOHO',
    kind: 'L1',
    callSign: 'SOHO (L1)',
    name: 'Solar and Heliospheric Observatory — SOHO (ESA / NASA)',
    agency: 'ESA / NASA',
    statusBadge: 'LIVE L1',
    haloRadiusAu: 0.0044,
    haloPeriodDays: 178.0,
    haloPhaseDeg: 75.0,
    visualOffsetAngleDeg: 0.0,
    colorHex: '#34d399',
    launchDate: 'Dec 2, 1995 (Atlas IIAS) • Sun–Earth L1',
    orbitSummary: 'Sun–Earth L1 halo orbit (~1.50M km sunward of Earth) providing continuous LASCO coronagraph CME alerts',
    instruments: 'LASCO C2/C3 Coronagraphs, EIT, MDI/HMI legacy, SWAN, CELIAS, COSTEP, ERNE',
    url: 'https://soho.nascom.nasa.gov/'
  }
];
window.__SUN_SPACECRAFT_LIST = SUN_SPACECRAFT;
for (const _sc of SUN_SPACECRAFT) { _sc._parentCtx = 'SUN'; }


function solveKepler(M, e) {
  let E = M;
  for (let i = 0; i < 8; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1.0 - e * Math.cos(E);
    E -= f / Math.max(1e-6, fp);
  }
  return E;
}

function propagateHelioProbe(sc, simTimeMs, nuOverrideRad = null) {
  const aAu = 0.5 * (sc.perihelionAu + sc.aphelionAu);
  const e = Math.max(0.0, (sc.aphelionAu - sc.perihelionAu) / (sc.aphelionAu + sc.perihelionAu));
  const periodDays = 2.0 * Math.PI * Math.sqrt((aAu * aAu * aAu) / GM_SUN_AU3_DAY2);

  let nuRad;
  let rAu;
  if (nuOverrideRad !== null) {
    nuRad = nuOverrideRad;
    rAu = (aAu * (1.0 - e * e)) / (1.0 + e * Math.cos(nuRad));
  } else {
    const dtDays = (simTimeMs - EPOCH_J2026_MS) / 86400000.0;
    const nRadPerDay = (2.0 * Math.PI) / periodDays;
    const M0 = (sc.meanAnomalyEpochDeg || 0) * DEG2RAD;
    const M = (((M0 + nRadPerDay * dtDays) % (Math.PI * 2.0)) + Math.PI * 2.0) % (Math.PI * 2.0);
    const E = solveKepler(M, e);
    nuRad = 2.0 * Math.atan2(
      Math.sqrt(1.0 + e) * Math.sin(E * 0.5),
      Math.sqrt(1.0 - e) * Math.cos(E * 0.5)
    );
    rAu = aAu * (1.0 - e * Math.cos(E));
  }

  // Vis-viva in km/s: GM_SUN = 1.3271244e11 km^3/s^2
  const rKm = rAu * AU_KM;
  const aKm = aAu * AU_KM;
  const speedKms = Math.sqrt(Math.max(1.0, 1.3271244e11 * (2.0 / rKm - 1.0 / aKm)));

  const u = (sc.argPeriDeg || 0) * DEG2RAD + nuRad;
  const O = (sc.raanDeg || 0) * DEG2RAD;
  const I = (sc.incDeg || 0) * DEG2RAD;
  const cosU = Math.cos(u), sinU = Math.sin(u);
  const cosO = Math.cos(O), sinO = Math.sin(O);
  const cosI = Math.cos(I), sinI = Math.sin(I);

  return {
    xAu: (cosO * cosU - sinO * sinU * cosI) * rAu,
    yAu: (sinU * sinI) * rAu,
    zAu: (sinO * cosU + cosO * sinU * cosI) * rAu,
    rAu,
    speedKms,
    periodDays
  };
}

function createSunSpacecraft3DMesh(sc) {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.85, emissive: 0x422006, emissiveIntensity: 0.45 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.30, metalness: 0.65, emissive: 0x1e293b, emissiveIntensity: 0.35 });
  const darkShieldMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.4, emissive: 0x0f172a, emissiveIntensity: 0.3 });
  const solarMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.25, metalness: 0.5, emissive: new THREE.Color(sc.colorHex), emissiveIntensity: 0.45 });

  if (sc.id === 'JWST') {
    // Iconic kite-shaped 5-layer sunshield + hexagonal gold primary mirror
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.014, 0.20), silverMat);
    const mirror = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.018, 6), goldMat);
    mirror.position.set(0, 0.07, 0);
    mirror.rotation.x = Math.PI * 0.5;
    g.add(shield, mirror);
  } else if (sc.id === 'ROMAN' || sc.id === 'EUCLID') {
    // Cylindrical telescope barrel + angled sunshield panel
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 12), silverMat);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.012), solarMat);
    shield.position.z = 0.065;
    g.add(barrel, shield);
  } else if (sc.id === 'PSP') {
    // Parker Solar Probe hexagonal TPS heat shield + compact bus
    const tps = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.018, 6), silverMat);
    tps.position.z = 0.05;
    tps.rotation.x = Math.PI * 0.5;
    const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.11, 6), darkShieldMat);
    bus.rotation.x = Math.PI * 0.5;
    g.add(tps, bus);
  } else {
    // Solar Orbiter / STEREO-A / SOHO: bus + dual solar wings
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), darkShieldMat);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.008), solarMat);
    wingL.position.x = -0.17;
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.008), solarMat);
    wingR.position.x = 0.17;
    g.add(bus, wingL, wingR);
  }

  g.renderOrder = 66;
  return g;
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

function renderSunSpacecraftCard(sc, st) {
  if (window.__BEPICOLOMBO_VIEW_ACTIVE) return;
  const card = document.getElementById('selected-card');
  if (!card || !sc || !st) return;
  card.style.display = 'block';
  card.style.borderColor = sc.colorHex || '#fde047';

  const linkHtml = sc.url
    ? ` <a href="#" id="btn-open-sun-sat-url" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:8px;">[Mission Page ↗]</a>`
    : '';

  document.getElementById('card-name').innerHTML =
    `🛰️ ${sc.name} <span style="color:#4ade80; font-size:10.5px; font-family:monospace;">[${sc.statusBadge}]</span>` + linkHtml;

  const distLine = sc.kind === 'HELIO'
    ? `<b>Sun Distance:</b> <span style="color:#fde047; font-family:monospace; font-weight:800;">${st.rAu.toFixed(3)} AU (${(st.rAu * AU_KM / 1e6).toFixed(1)}M km)</span> &bull; <b>Speed:</b> <span style="color:#a7f3d0; font-family:monospace;">${st.speedKms.toFixed(1)} km/s</span> &bull; <b>Period:</b> <span style="color:#7dd3fc; font-family:monospace;">${Math.round(st.periodDays)}d</span>`
    : `<b>Station:</b> <span style="color:#fde047; font-family:monospace; font-weight:800;">Sun–Earth ${sc.kind} (~1.50M km ${sc.kind === 'L2' ? 'anti-sunward' : 'sunward'} of Earth)</span> &bull; <b>Sun Dist:</b> <span style="color:#7dd3fc; font-family:monospace;">${st.rAu.toFixed(3)} AU</span>`;

  document.getElementById('card-details').innerHTML =
    buildSpacecraftPhotoCardHtml(sc.id) +
    `${distLine}<br/>` +
    `<b>Agency &amp; Launch:</b> <span style="color:#f8fafc; font-weight:700;">${sc.agency}</span> &bull; <span style="color:#cbd5e1; font-family:monospace;">${sc.launchDate}</span><br/>` +
    `<b>Orbit Regime:</b> <span style="color:#67e8f9;">${sc.orbitSummary}</span><br/>` +
    `<b>Instruments:</b> <span style="color:#cbd5e1;">${sc.instruments}</span>`;

  document.getElementById('btn-open-sun-sat-url')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openExternalUrl === 'function') {
      window.globeDesktopAPI.openExternalUrl(sc.url);
    } else {
      window.open(sc.url, '_blank', 'noopener');
    }
  });
}

export function initSunSpacecraftEngine({ scene, camera, renderer }) {
  if (window.__SUN_SPACECRAFT_INIT || !scene || !camera || !renderer) return;
  window.__SUN_SPACECRAFT_INIT = true;

  let overlayCanvas = document.getElementById('sun-spacecraft-canvas');
  if (!overlayCanvas) {
    overlayCanvas = document.createElement('canvas');
    overlayCanvas.id = 'sun-spacecraft-canvas';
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
  scRootGroup.name = 'SunSpacecraftAndTelescopesRev1245';
  scRootGroup.visible = false;
  let attachedParent = null;
  let cachedSunGroup = null;
  let cachedEarthGroup = null;
  let builtOrbitAuScale = 0;

  for (const sc of SUN_SPACECRAFT) {
    sc._parentCtx = 'SUN'; sc._mesh = createSunSpacecraft3DMesh(sc);
    scRootGroup.add(sc._mesh);
    if (sc.kind === 'HELIO') {
      const geo = new THREE.BufferGeometry();
      const mat = new THREE.LineBasicMaterial({
        color: new THREE.Color(sc.colorHex),
        transparent: true,
        opacity: 0.65,
        depthWrite: false
      });
      sc._orbitLine = new THREE.Line(geo, mat);
      sc._orbitLine.frustumCulled = false;
      sc._orbitLine.renderOrder = 56;
      scRootGroup.add(sc._orbitLine);
    }
  }

  function rebuildHelioOrbitLines(oneAuUnits) {
    builtOrbitAuScale = oneAuUnits;
    const N = 180;
    for (const sc of SUN_SPACECRAFT) {
      if (sc.kind !== 'HELIO' || !sc._orbitLine) continue;
      const pts = [];
      for (let i = 0; i <= N; i++) {
        const nu = (i / N) * Math.PI * 2.0;
        const st = propagateHelioProbe(sc, EPOCH_J2026_MS, nu);
        pts.push(new THREE.Vector3(st.xAu * oneAuUnits, st.yAu * oneAuUnits, st.zAu * oneAuUnits));
      }
      sc._orbitLine.geometry.dispose();
      sc._orbitLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    }
  }

  function findSunAndEarthGroups() {
    if (cachedSunGroup && cachedSunGroup.parent && cachedEarthGroup && cachedEarthGroup.parent) {
      return { sunGroup: cachedSunGroup, earthGroup: cachedEarthGroup };
    }
    scene.traverse((obj) => {
      if (!obj || !obj.isGroup) return;
      const id = obj.userData?.__spaceBodyId || obj.name;
      if (id === 'sun') cachedSunGroup = obj;
      else if (id === 'earth') cachedEarthGroup = obj;
    });
    return { sunGroup: cachedSunGroup, earthGroup: cachedEarthGroup };
  }

  let hoveredSc = null;
  let selectedSc = null;
  let downX = 0;
  let downY = 0;
  const tmpWorld = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();
  const tmpEarthDir = new THREE.Vector3();
  const tmpTangA = new THREE.Vector3();
  const tmpTangB = new THREE.Vector3();
  const tmpUp = new THREE.Vector3(0, 1, 0);

  window.addEventListener('pointerdown', (e) => {
    downX = e.clientX;
    downY = e.clientY;
  }, true);

  (window.__SPACECRAFT_CLEAR_HOOKS = window.__SPACECRAFT_CLEAR_HOOKS || []).push(() => {
    selectedSc = null;
    hoveredSc = null;
    if (window.__HOVERED_SPACECRAFT_ENGINE === 'SUN') window.__HOVERED_SPACECRAFT_ENGINE = null;
  });

  window.addEventListener('pointermove', (e) => {
    if (window.__BEPICOLOMBO_VIEW_ACTIVE || document.body?.dataset?.uiContext !== 'SUN') {
      hoveredSc = null;
      if (window.__HOVERED_SPACECRAFT_ENGINE === 'SUN') window.__HOVERED_SPACECRAFT_ENGINE = null;
      return;
    }
    let hit = null;
    for (const sc of SUN_SPACECRAFT) {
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
      window.__HOVERED_SPACECRAFT_ENGINE = 'SUN';
    } else if (window.__HOVERED_SPACECRAFT_ENGINE === 'SUN') {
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
      const metric = hit.kind === 'HELIO'
        ? `${st.rAu.toFixed(3)} AU • ${st.speedKms.toFixed(1)} km/s`
        : `Sun–Earth ${hit.kind} (1.50M km from Earth)`;
      tooltipEl.innerHTML =
        `<div class="tt-header"><span class="tt-call" style="color:${hit.colorHex};">🛰️ ${hit.callSign}</span>` +
        `<span class="tt-freq" style="color:#4ade80;">${hit.statusBadge}</span></div>` +
        `<div class="tt-meta"><b style="color:#fff;">${hit.name}</b><br/>` +
        `<span style="color:#a7f3d0; font-family:monospace;">${metric}</span><br/>` +
        `${hit.orbitSummary}<br/><i style="color:#94a3b8;">Click for full mission telemetry</i></div>`;
      renderer.domElement.style.cursor = 'pointer';
    }
  }, true);

  window.addEventListener('click', (e) => {
    if (window.__BEPICOLOMBO_VIEW_ACTIVE || document.body?.dataset?.uiContext !== 'SUN') return;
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
      window.__claimSpaceInfoCard?.('sun_spacecraft', 'SUN', selectedSc.id);
      renderSunSpacecraftCard(selectedSc, selectedSc._lastState);
    } else if (e.target === renderer.domElement) {
      selectedSc = null;
      window.__releaseSpaceInfoCard?.('sun_spacecraft');
    }
  }, true);

  const prevRender = renderer.render.bind(renderer);
  let lastOverlayCleared = false;

  renderer.render = function renderWithSunSpacecraft(scn, cam) {
    const isSunCtx = !window.__BEPICOLOMBO_VIEW_ACTIVE && document.body?.dataset?.uiContext === 'SUN';
    const { sunGroup, earthGroup } = isSunCtx ? findSunAndEarthGroups() : { sunGroup: null, earthGroup: null };
    const simTimeMs = getSimTimeMsFallback();

    if (isSunCtx && sunGroup && sunGroup.parent) {
      if (attachedParent !== sunGroup.parent) {
        if (attachedParent) attachedParent.remove(scRootGroup);
        sunGroup.parent.add(scRootGroup);
        attachedParent = sunGroup.parent;
      }

      // Measure live 1 AU scene scale directly from Earth's distance to the Sun
      const oneAuUnits = (earthGroup && earthGroup.position.distanceTo(sunGroup.position) > 10)
        ? earthGroup.position.distanceTo(sunGroup.position)
        : 23481.0;

      if (Math.abs(oneAuUnits - builtOrbitAuScale) > oneAuUnits * 0.02) {
        rebuildHelioOrbitLines(oneAuUnits);
      }

      scRootGroup.visible = true;
      scRootGroup.position.copy(sunGroup.position);
      scRootGroup.updateMatrixWorld(true);

      const showOrbits = areOrbitsEnabled();
      const dtDays = (simTimeMs - EPOCH_J2026_MS) / 86400000.0;

      // Compute Sun -> Earth unit vector and perpendicular halo basis
      if (earthGroup) {
        tmpEarthDir.subVectors(earthGroup.position, sunGroup.position).normalize();
      } else {
        tmpEarthDir.set(1, 0, 0);
      }
      tmpTangA.crossVectors(tmpUp, tmpEarthDir).normalize();
      if (tmpTangA.lengthSq() < 0.01) tmpTangA.set(0, 0, 1);
      tmpTangB.crossVectors(tmpEarthDir, tmpTangA).normalize();

      const activeNames = [];
      for (const sc of SUN_SPACECRAFT) {
        let px = 0, py = 0, pz = 0;
        let st;
        if (sc.kind === 'HELIO') {
          st = propagateHelioProbe(sc, simTimeMs, null);
          px = st.xAu * oneAuUnits;
          py = st.yAu * oneAuUnits;
          pz = st.zAu * oneAuUnits;
          if (sc._orbitLine) sc._orbitLine.visible = showOrbits;
        } else {
          // Sun-Earth L1 (0.990 AU) or L2 (1.010 AU) + halo orbit around the Lagrange point
          const lagrangeAu = sc.kind === 'L2' ? 1.0101 : 0.9900;
          const phase = ((sc.haloPhaseDeg || 0) * DEG2RAD) + (2.0 * Math.PI * dtDays) / (sc.haloPeriodDays || 180.0);
          // Slight visual halo fan-out so JWST, Roman & Euclid remain distinct at Sun-system zoom
          const haloR = (sc.haloRadiusAu || 0.005) * oneAuUnits * 2.4;
          const offA = Math.cos(phase) * haloR;
          const offB = Math.sin(phase) * haloR * 0.72;
          px = tmpEarthDir.x * (lagrangeAu * oneAuUnits) + tmpTangA.x * offA + tmpTangB.x * offB;
          py = tmpEarthDir.y * (lagrangeAu * oneAuUnits) + tmpTangA.y * offA + tmpTangB.y * offB;
          pz = tmpEarthDir.z * (lagrangeAu * oneAuUnits) + tmpTangA.z * offA + tmpTangB.z * offB;
          st = { rAu: lagrangeAu, speedKms: 29.78, periodDays: 365.25 };
        }

        sc._lastState = st;
        sc._mesh.visible = true;
        sc._mesh.position.set(px, py, pz);

        // Scale 3D model proportionally to camera distance so it stays visible across inner-system zooms
        tmpWorld.set(sunGroup.position.x + px, sunGroup.position.y + py, sunGroup.position.z + pz);
        const camDist = cam.position.distanceTo(tmpWorld);
        sc._mesh.scale.setScalar(THREE.MathUtils.clamp(camDist * 0.028, 1.5, oneAuUnits * 0.035));
        sc._mesh.lookAt(sunGroup.position);
        activeNames.push(`${sc.callSign} [${sc.statusBadge}]`);
      }

      window.__SUN_SPACECRAFT_DIAG = {
        rev: '14.01',
        oneAuUnits: Math.round(oneAuUnits),
        activeCount: activeNames.length,
        activeSpacecraft: activeNames
      };
    } else {
      scRootGroup.visible = false;
      selectedSc = null;
    }

    const res = prevRender(scn, cam);

    const w = window.innerWidth;
    const h = window.innerHeight;
    if (!isSunCtx || !sunGroup) {
      if (!lastOverlayCleared) {
        octx.clearRect(0, 0, w, h);
        lastOverlayCleared = true;
      }
      return res;
    }

    lastOverlayCleared = false;
    octx.clearRect(0, 0, w, h);

    const showLabels = areLabelsEnabled();
    const placed = [];

    octx.save();
    octx.font = '800 9.6px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    octx.textBaseline = 'middle';

    for (const sc of SUN_SPACECRAFT) {
      sc._visible2D = false;
      if (!sc._lastState || !sc._mesh) continue;

      tmpWorld.copy(sc._mesh.position).add(sunGroup.position);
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

      const st = sc._lastState;
      const suffix = sc.kind === 'HELIO' ? `${st.rAu.toFixed(2)} AU` : sc.kind;
      const tagText = `🛰️ ${sc.callSign} • ${suffix}`;
      const tw = Math.ceil(octx.measureText(tagText).width);
      const pillW = tw + 12;
      const pillH = 18;
      let bx = sx + 11;
      let by = sy - 9;
      if (bx + pillW > w - 12) bx = sx - pillW - 11;

      for (let pass = 0; pass < 8; pass++) {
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

  console.log('[SUN SPACECRAFT REV 14.01] Parker Solar Probe, Solar Orbiter, STEREO-A, JWST, Roman, Euclid & SOHO wired.');
}
