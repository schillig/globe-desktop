/**
 * @file venus_spacecraft_engine.js
 * @module VenusSpacecraftEngine
 * @description
 * 3D Cytherean SpacecraftOrbiter & Hyperbolic Gravity-Assist Flyby Propagation Engine.
 *
 * Spacecraft Modeled:
 * - `SOLO` Solar Orbiter (ESA/NASA Dec 2026 GAM-5 hyperbolic flyby), `AKATSUKI` (JAXA 10.8d orbit),
 *   and time-gated future orbiters (`Shukrayaan`, `EnVision` on 2031/2036 simulation jumps).
 */

import * as THREE from './node_modules/three/build/three.module.js';
import { drawRealSpacecraft2DThumb, buildSpacecraftPhotoCardHtml } from './spacecraft_media_registry.js';

const R_VENUS_KM = 6051.8;
const GM_VENUS_KM3_S2 = 324858.592;
const DEG2RAD = Math.PI / 180.0;

// Active & time-gated Venus spacecraft definitions
export const VENUS_SPACECRAFT = [
  {
    id: 'SOLO',
    callSign: 'SOLAR ORBITER',
    name: 'Solar Orbiter (ESA / NASA) — Venus Gravity Assist #5',
    agency: 'ESA / NASA',
    status: 'ACTIVE',
    statusBadge: 'LIVE FLYBY',
    trajectoryType: 'HYPERBOLIC_FLYBY',
    flybyEpochMs: Date.UTC(2026, 11, 24, 12, 0, 0), // 2026-12-24 UTC GAM-5
    activeWindowDays: 120,
    periapsisAltKm: 380.0,
    vInfKms: 11.4,
    incDeg: 23.8,
    raanDeg: 138.0,
    argPeriDeg: 15.0,
    colorHex: '#38bdf8',
    launchDate: 'Feb 10, 2020 (Atlas V 411)',
    massSpec: '1,800 kg wet (209 kg science payload)',
    orbitSummary: 'Hyperbolic Venus Gravity-Assist Flyby (Dec 24, 2026 UTC) — boosts heliocentric inclination to ~24° for solar pole imaging',
    frequencies: ['8420.0 MHz (X-Band Deep Space)', '2290.0 MHz (S-Band Backup)'],
    instruments: 'PHI, EUI, SPICE, STIX, SoloHI, Metis, MAG, RPW, SWA, EPD (Heat-shielded 10-instrument suite)',
    url: 'https://www.cosmos.esa.int/web/solar-orbiter'
  },
  {
    id: 'AKATSUKI',
    callSign: 'AKATSUKI',
    name: 'Akatsuki / PLANET-C (JAXA Venus Climate Orbiter)',
    agency: 'JAXA',
    status: 'DERELICT',
    statusBadge: 'DERELICT 2025',
    trajectoryType: 'ELLIPTICAL',
    startEpochMs: Date.UTC(2015, 11, 7, 0, 0, 0),
    periapsisAltKm: 4500.0,   // Oscillates 1,000–10,000 km
    apoapsisAltKm: 370000.0,  // ~10.8-day period
    incDeg: 177.0,            // 3° retrograde (westward equatorial)
    raanDeg: 42.0,
    argPeriDeg: 120.0,
    meanAnomalyEpochDeg: 68.0,
    colorHex: '#94a3b8',
    launchDate: 'May 20, 2010 (H-IIA) • Ended Sep 18, 2025',
    massSpec: '517.6 kg launch / 320 kg dry (non-operational)',
    orbitSummary: 'Decommissioned derelict remaining in 10.8-day retrograde equatorial ellipse (1,000–10,000 × 370,000 km; contact lost Apr 2024, ended Sep 18, 2025)',
    frequencies: ['8428.0 MHz (X-Band — Silent since Apr 2024)'],
    instruments: 'UVI, LIR, IR1, IR2, LAC, RS (Historical Venus cloud super-rotation archive)',
    url: 'https://akatsuki.isas.jaxa.jp/en/'
  },
  {
    id: 'ISRO_VOM',
    callSign: 'ISRO VOM (SHUKRAYAAN)',
    name: 'Venus Orbiter Mission / Shukrayaan (ISRO)',
    agency: 'ISRO',
    status: 'PLANNED',
    statusBadge: 'SIM 2028+',
    trajectoryType: 'ELLIPTICAL',
    startEpochMs: Date.UTC(2028, 6, 19, 0, 0, 0), // Planned VOI: July 19, 2028
    periapsisAltKm: 200.0,
    apoapsisAltKm: 600.0,
    incDeg: 89.5,
    raanDeg: 25.0,
    argPeriDeg: 90.0,
    meanAnomalyEpochDeg: 115.0,
    colorHex: '#fb923c',
    launchDate: 'Planned Mar 29, 2028 (LVM3) • VOI Jul 19, 2028',
    massSpec: '~2,500 kg wet (~100 kg payload, 500 W science power)',
    orbitSummary: 'Planned 200 × 600 km polar science orbit mapping volcanic hotspots, subsurface radar, and atmospheric chemistry',
    frequencies: ['8400 MHz X-Band SAR Downlink / S-Band TT&C'],
    instruments: 'VSAR (S-Band Synthetic Aperture Radar), VSEAM, VTC, VMC, VRA, Atmospheric Aerobot',
    url: 'https://www.isro.gov.in/'
  },
  {
    id: 'ENVISION',
    callSign: 'ESA ENVISION',
    name: 'EnVision Venus Orbiter (ESA)',
    agency: 'ESA',
    status: 'PLANNED',
    statusBadge: 'SIM 2034+',
    trajectoryType: 'ELLIPTICAL',
    startEpochMs: Date.UTC(2034, 0, 1, 0, 0, 0), // Planned science phase post-aerobraking
    periapsisAltKm: 220.0,
    apoapsisAltKm: 540.0,
    incDeg: 88.5,
    raanDeg: 115.0,
    argPeriDeg: 270.0,
    meanAnomalyEpochDeg: 230.0,
    colorHex: '#a78bfa',
    launchDate: 'Target 2031–2032 (Ariane 6) • Science ~2034+',
    massSpec: '~2,400 kg class polar orbiter',
    orbitSummary: 'Planned 220 × 540 km low polar orbit studying Venus core-to-upper-atmosphere evolution with European VeraSAR radar',
    frequencies: ['X-Band & Ka-Band Deep Space Gravity / Radar Downlink'],
    instruments: 'VeraSAR (10m S-Band Radar), SRS (Subsurface Radar Sounder), VenSpec-H/U/M Spectrometers, Radio Science',
    url: 'https://www.esa.int/Science_Exploration/Space_Science/Envision/'
  }
];
window.__VENUS_SPACECRAFT_LIST = VENUS_SPACECRAFT;
for (const _sc of VENUS_SPACECRAFT) { _sc._parentCtx = 'VENUS'; }


function solveEllipticalKepler(M, e) {
  let E = M;
  for (let i = 0; i < 8; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1.0 - e * Math.cos(E);
    E -= f / Math.max(1e-6, fp);
  }
  return E;
}

function solveHyperbolicKepler(Mh, e) {
  let H = Math.asinh(Mh / Math.max(1.01, e));
  for (let i = 0; i < 10; i++) {
    const f = e * Math.sinh(H) - H - Mh;
    const fp = e * Math.cosh(H) - 1.0;
    const step = f / Math.max(1e-6, fp);
    H -= step;
    if (Math.abs(step) < 1e-8) break;
  }
  return H;
}

function perifocalToEclipticDir(nuRad, sc) {
  const u = (sc.argPeriDeg || 0) * DEG2RAD + nuRad;
  const O = (sc.raanDeg || 0) * DEG2RAD;
  const I = (sc.incDeg || 0) * DEG2RAD;
  const cosU = Math.cos(u), sinU = Math.sin(u);
  const cosO = Math.cos(O), sinO = Math.sin(O);
  const cosI = Math.cos(I), sinI = Math.sin(I);
  return {
    x: cosO * cosU - sinO * sinU * cosI,
    y: sinU * sinI,
    z: sinO * cosU + cosO * sinU * cosI
  };
}

function propagateVenusSpacecraft(sc, simTimeMs, sampleParam = null) {
  if (sc.trajectoryType === 'HYPERBOLIC_FLYBY') {
    const rpKm = R_VENUS_KM + sc.periapsisAltKm;
    const aAbsKm = GM_VENUS_KM3_S2 / (sc.vInfKms * sc.vInfKms);
    const e = 1.0 + rpKm / aAbsKm;
    const nRadPerSec = Math.sqrt(GM_VENUS_KM3_S2 / (aAbsKm * aAbsKm * aAbsKm));

    let H;
    let dtSec = (simTimeMs - sc.flybyEpochMs) / 1000.0;
    if (sampleParam !== null) {
      H = sampleParam;
    } else {
      const Mh = nRadPerSec * dtSec;
      H = solveHyperbolicKepler(Mh, e);
    }

    const rKm = aAbsKm * (e * Math.cosh(H) - 1.0);
    const speedKms = Math.sqrt(GM_VENUS_KM3_S2 * (2.0 / rKm + 1.0 / aAbsKm));
    const altKm = rKm - R_VENUS_KM;

    // For display when spacecraft is > 9 Venus radii away (e.g. T-30 days), place 3D icon
    // on the true inbound/outbound asymptote at 4.3 R_Venus so it's visible around Venus
    const MAX_PLOT_H = 2.45;
    let plotH = H;
    let isClampedApproach = false;
    if (sampleParam === null && Math.abs(H) > MAX_PLOT_H) {
      plotH = Math.sign(H) * MAX_PLOT_H;
      isClampedApproach = true;
    }
    const plotRKm = aAbsKm * (e * Math.cosh(plotH) - 1.0);
    const plotNu = 2.0 * Math.atan(Math.sqrt((e + 1.0) / (e - 1.0)) * Math.tanh(plotH * 0.5));
    const dir = perifocalToEclipticDir(plotNu, sc);
    const rVenusUnits = Math.max(1.08, plotRKm / R_VENUS_KM);

    return {
      x: dir.x * rVenusUnits,
      y: dir.y * rVenusUnits,
      z: dir.z * rVenusUnits,
      rKm,
      altKm,
      speedKms,
      dtSec,
      isClampedApproach,
      periodMin: null
    };
  }

  // Elliptical Venus orbiter
  const rpKm = R_VENUS_KM + sc.periapsisAltKm;
  const raKm = R_VENUS_KM + sc.apoapsisAltKm;
  const aKm = 0.5 * (rpKm + raKm);
  const e = Math.max(0.0, (raKm - rpKm) / (raKm + rpKm));
  const periodSec = 2.0 * Math.PI * Math.sqrt((aKm * aKm * aKm) / GM_VENUS_KM3_S2);

  let nuRad;
  let rKm;
  if (sampleParam !== null) {
    nuRad = sampleParam;
    rKm = (aKm * (1.0 - e * e)) / (1.0 + e * Math.cos(nuRad));
  } else {
    const dtSec = (simTimeMs - 1767225600000) / 1000.0; // J2026.0 epoch
    const nRadPerSec = (2.0 * Math.PI) / periodSec;
    const M0 = (sc.meanAnomalyEpochDeg || 0) * DEG2RAD;
    const M = (((M0 + nRadPerSec * dtSec) % (Math.PI * 2.0)) + Math.PI * 2.0) % (Math.PI * 2.0);
    const E = solveEllipticalKepler(M, e);
    nuRad = 2.0 * Math.atan2(
      Math.sqrt(1.0 + e) * Math.sin(E * 0.5),
      Math.sqrt(1.0 - e) * Math.cos(E * 0.5)
    );
    rKm = aKm * (1.0 - e * Math.cos(E));
  }

  const speedKms = Math.sqrt(Math.max(0.01, GM_VENUS_KM3_S2 * (2.0 / rKm - 1.0 / aKm)));
  const altKm = rKm - R_VENUS_KM;
  const dir = perifocalToEclipticDir(nuRad, sc);
  const trueVenusUnits = rKm / R_VENUS_KM;
  const _tClr = Math.max(0.0, Math.min(1.0, 1.0 - altKm / 2200.0));
  const clearance = 0.05 * _tClr * _tClr * (3.0 - 2.0 * _tClr);
  const rVenusUnits = trueVenusUnits + clearance;

  return {
    x: dir.x * rVenusUnits,
    y: dir.y * rVenusUnits,
    z: dir.z * rVenusUnits,
    rKm,
    altKm,
    speedKms,
    dtSec: 0,
    isClampedApproach: false,
    periodMin: periodSec / 60.0
  };
}

function isSpacecraftVisibleAtSimTime(sc, simTimeMs) {
  if (sc.id === 'SOLO') {
    const diffDays = Math.abs(simTimeMs - sc.flybyEpochMs) / 86400000;
    return diffDays <= sc.activeWindowDays;
  }
  if (sc.id === 'AKATSUKI') {
    return simTimeMs >= sc.startEpochMs;
  }
  return simTimeMs >= (sc.startEpochMs || 0);
}

function createVenusSpacecraft3DMesh(sc) {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a83e, roughness: 0.35, metalness: 0.72, emissive: 0x332200, emissiveIntensity: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65, emissive: 0x0b1220, emissiveIntensity: 0.4 });
  const solarMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.25, metalness: 0.5, emissive: new THREE.Color(sc.colorHex), emissiveIntensity: sc.status === 'DERELICT' ? 0.12 : 0.45 });
  const dishMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.35, emissive: 0x222834, emissiveIntensity: 0.25 });

  if (sc.id === 'SOLO') {
    // Solar Orbiter: Black titanium heat shield + gold bus + twin long wings + boom
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.018), darkMat);
    shield.position.z = 0.06;
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.09), goldMat);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.008), solarMat);
    wingL.position.x = -0.21;
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.008), solarMat);
    wingR.position.x = 0.21;
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.16, 6), dishMat);
    boom.rotation.x = Math.PI * 0.5;
    boom.position.z = -0.11;
    g.add(shield, bus, wingL, wingR, boom);
  } else if (sc.id === 'AKATSUKI') {
    // Akatsuki: Compact silver/gold box + flat square high-gain antenna plate + 2 paddles
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.075), darkMat);
    const hga = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.095, 0.012), dishMat);
    hga.position.y = 0.05;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.05, 0.008), solarMat);
    wingL.position.x = -0.12;
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.05, 0.008), solarMat);
    wingR.position.x = 0.12;
    g.add(bus, hga, wingL, wingR);
  } else {
    // ISRO VOM / ESA EnVision: Polar radar orbiter with large SAR panel + solar wings
    const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.09, 6), goldMat);
    const sar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.01), dishMat);
    sar.position.z = 0.065;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.008), solarMat);
    wingL.position.x = -0.17;
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.008), solarMat);
    wingR.position.x = 0.17;
    g.add(bus, sar, wingL, wingR);
  }

  g.renderOrder = 66;
  return g;
}

function buildOrbitCurveLine(sc) {
  const pts = [];
  if (sc.trajectoryType === 'HYPERBOLIC_FLYBY') {
    const N = 120;
    const hMin = -2.85;
    const hMax = 2.85;
    for (let i = 0; i <= N; i++) {
      const H = hMin + (i / N) * (hMax - hMin);
      const st = propagateVenusSpacecraft(sc, sc.flybyEpochMs, H);
      pts.push(new THREE.Vector3(st.x, st.y, st.z));
    }
  } else {
    const N = 160;
    for (let i = 0; i <= N; i++) {
      const nu = (i / N) * Math.PI * 2.0;
      const st = propagateVenusSpacecraft(sc, Date.now(), nu);
      pts.push(new THREE.Vector3(st.x, st.y, st.z));
    }
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: new THREE.Color(sc.colorHex),
    transparent: true,
    opacity: sc.status === 'DERELICT' ? 0.36 : 0.72,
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
  const txt = document.getElementById('space-time-readout')?.textContent?.trim() || '';
  const m = txt.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const parsed = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
    if (Number.isFinite(parsed)) return parsed;
  }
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

function formatCountdown(dtSec) {
  const sign = dtSec < 0 ? 'T-' : 'T+';
  const abs = Math.abs(dtSec);
  const days = Math.floor(abs / 86400);
  const hrs = Math.floor((abs % 86400) / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  if (days >= 1) return `${sign}${days}d ${String(hrs).padStart(2, '0')}h`;
  return `${sign}${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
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

function renderVenusSpacecraftCard(sc, st) {
  if (window.__BEPICOLOMBO_VIEW_ACTIVE) return;
  const card = document.getElementById('selected-card');
  if (!card || !sc || !st) return;
  card.style.display = 'block';
  card.style.borderColor = sc.colorHex || '#38bdf8';

  const statusColor =
    sc.status === 'ACTIVE' ? '#4ade80' :
    sc.status === 'DERELICT' ? '#fbbf24' : '#38bdf8';

  const distLine = sc.trajectoryType === 'HYPERBOLIC_FLYBY'
    ? `<b>Flyby Countdown (Dec 24, 2026 UTC):</b> <span style="color:#fde047; font-family:monospace; font-weight:800;">${formatCountdown(st.dtSec)}</span> &bull; ` +
      `<b>True Venus Range:</b> <span style="color:#a7f3d0; font-family:monospace;">${st.rKm >= 1e6 ? (st.rKm / 1e6).toFixed(2) + 'M km' : Math.round(st.altKm).toLocaleString() + ' km alt'}</span> &bull; ` +
      `<b>Rel. Speed:</b> <span style="color:#7dd3fc; font-family:monospace;">${st.speedKms.toFixed(2)} km/s</span>`
    : `<b>Venus Altitude:</b> <span style="color:#fde047; font-family:monospace; font-weight:800;">${Math.round(st.altKm).toLocaleString()} km</span> &bull; ` +
      `<b>Orbital Speed:</b> <span style="color:#a7f3d0; font-family:monospace;">${st.speedKms.toFixed(2)} km/s</span> &bull; ` +
      `<b>Period:</b> <span style="color:#7dd3fc; font-family:monospace;">${st.periodMin >= 300 ? (st.periodMin / 1440).toFixed(1) + ' days' : st.periodMin.toFixed(1) + ' min'}</span>`;

  const linkHtml = sc.url
    ? ` <a href="#" id="btn-open-venus-sat-url" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:8px;">[Mission Page ↗]</a>`
    : '';

  document.getElementById('card-name').innerHTML =
    `🛰️ ${sc.name} <span style="color:${statusColor}; font-size:10.5px; font-family:monospace;">[${sc.statusBadge}]</span>` + linkHtml;

  document.getElementById('card-details').innerHTML =
    buildSpacecraftPhotoCardHtml(sc.id) +
    `${distLine}<br/>` +
    `<b>Agency &amp; Timeline:</b> <span style="color:#f8fafc; font-weight:700;">${sc.agency}</span> &bull; <span style="color:#cbd5e1; font-family:monospace;">${sc.launchDate}</span><br/>` +
    `<b>Orbit / Encounter:</b> <span style="color:#67e8f9;">${sc.orbitSummary}</span><br/>` +
    `<b>Spacecraft Bus:</b> <span style="color:#fde68a; font-family:monospace;">${sc.massSpec}</span><br/>` +
    `<b>Comms:</b> <span style="color:#cbd5e1; font-family:monospace;">${sc.frequencies.join(' • ')}</span><br/>` +
    `<b>Science Payload:</b> <span style="color:#cbd5e1;">${sc.instruments}</span>`;

  document.getElementById('btn-open-venus-sat-url')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openExternalUrl === 'function') {
      window.globeDesktopAPI.openExternalUrl(sc.url);
    } else {
      window.open(sc.url, '_blank', 'noopener');
    }
  });
}

export function initVenusSpacecraftEngine({ scene, camera, renderer }) {
  if (window.__VENUS_SPACECRAFT_INIT || !scene || !camera || !renderer) return;
  window.__VENUS_SPACECRAFT_INIT = true;

  // Dedicated lightweight 2D overlay canvas (never wiped by space_navigator's clearRect)
  let overlayCanvas = document.getElementById('venus-spacecraft-canvas');
  if (!overlayCanvas) {
    overlayCanvas = document.createElement('canvas');
    overlayCanvas.id = 'venus-spacecraft-canvas';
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

  // Build 3D Venus spacecraft group (attached to Venus's parent group once found)
  const scRootGroup = new THREE.Group();
  scRootGroup.name = 'VenusSpacecraftSystemRev1224';
  scRootGroup.visible = false;
  let attachedParent = null;
  let cachedVenusGroup = null;

  for (const sc of VENUS_SPACECRAFT) {
    sc._orbitLine = buildOrbitCurveLine(sc);
    sc._parentCtx = 'VENUS'; sc._mesh = createVenusSpacecraft3DMesh(sc);
    scRootGroup.add(sc._orbitLine, sc._mesh);
  }

  function findVenusSpaceGroup() {
    if (cachedVenusGroup && cachedVenusGroup.parent) return cachedVenusGroup;
    let found = null;
    scene.traverse((obj) => {
      if (found) return;
      if (obj && obj.isGroup && (obj.userData?.__spaceBodyId === 'venus' || obj.name === 'venus')) {
        found = obj;
      }
    });
    cachedVenusGroup = found;
    return found;
  }

  let hoveredSc = null;
  let selectedSc = null;
  let downX = 0;
  let downY = 0;
  const tmpWorld = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();
  const tmpToSat = new THREE.Vector3();
  const tmpToVenus = new THREE.Vector3();

  window.addEventListener('pointerdown', (e) => {
    downX = e.clientX;
    downY = e.clientY;
  }, true);

  (window.__SPACECRAFT_CLEAR_HOOKS = window.__SPACECRAFT_CLEAR_HOOKS || []).push(() => {
    selectedSc = null;
    hoveredSc = null;
    if (window.__HOVERED_SPACECRAFT_ENGINE === 'VENUS') window.__HOVERED_SPACECRAFT_ENGINE = null;
  });

  window.addEventListener('pointermove', (e) => {
    if (window.__BEPICOLOMBO_VIEW_ACTIVE || document.body?.dataset?.uiContext !== 'VENUS') {
      hoveredSc = null;
      if (window.__HOVERED_SPACECRAFT_ENGINE === 'VENUS') window.__HOVERED_SPACECRAFT_ENGINE = null;
      return;
    }
    let hit = null;
    for (const sc of VENUS_SPACECRAFT) {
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
      window.__HOVERED_SPACECRAFT_ENGINE = 'VENUS';
    } else if (window.__HOVERED_SPACECRAFT_ENGINE === 'VENUS') {
      window.__HOVERED_SPACECRAFT_ENGINE = null;
    }
    const tooltipEl = document.getElementById('hover-tooltip');
    if (hit && hit._lastState && tooltipEl) {
      const st = hit._lastState;
      const subMetric = hit.trajectoryType === 'HYPERBOLIC_FLYBY'
        ? `${formatCountdown(st.dtSec)} • ${st.speedKms.toFixed(2)} km/s`
        : `${Math.round(st.altKm).toLocaleString()} km • ${st.speedKms.toFixed(2)} km/s`;
      tooltipEl.style.display = 'block';
      tooltipEl.style.left = e.clientX + 'px';
      tooltipEl.style.right = 'auto';
      tooltipEl.style.top = Math.max(18, Math.min(window.innerHeight - 170, e.clientY)) + 'px';
      tooltipEl.style.bottom = 'auto';
      tooltipEl.style.transform = e.clientX < 310 ? 'translate(18px, -12px)' : 'translate(calc(-100% - 18px), -12px)';
      tooltipEl.style.borderColor = hit.colorHex;
      tooltipEl.innerHTML =
        `<div class="tt-header"><span class="tt-call" style="color:${hit.colorHex};">🛰️ ${hit.callSign}</span>` +
        `<span class="tt-freq" style="color:#fde047;">${hit.statusBadge}</span></div>` +
        `<div class="tt-meta"><b style="color:#fff;">${hit.name}</b><br/>` +
        `<span style="color:#a7f3d0; font-family:monospace;">${subMetric}</span><br/>` +
        `${hit.orbitSummary}<br/><i style="color:#94a3b8;">Click for full mission telemetry</i></div>`;
      renderer.domElement.style.cursor = 'pointer';
    }
  }, true);

  window.addEventListener('click', (e) => {
    if (window.__BEPICOLOMBO_VIEW_ACTIVE || document.body?.dataset?.uiContext !== 'VENUS') return;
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
      window.__claimSpaceInfoCard?.('venus_spacecraft', 'VENUS', selectedSc.id);
      renderVenusSpacecraftCard(selectedSc, selectedSc._lastState);
    } else if (e.target === renderer.domElement) {
      selectedSc = null;
      window.__releaseSpaceInfoCard?.('venus_spacecraft');
    }
  }, true);

  // Sync 3D spacecraft meshes before every frame render & draw 2D labels after render
  const prevRender = renderer.render.bind(renderer);
  let lastOverlayCleared = false;

  renderer.render = function renderWithVenusSpacecraft(scn, cam) {
    const isVenusCtx = !window.__BEPICOLOMBO_VIEW_ACTIVE && document.body?.dataset?.uiContext === 'VENUS';
    const vGroup = isVenusCtx ? findVenusSpaceGroup() : null;
    const simTimeMs = getSimTimeMsFallback();

    if (isVenusCtx && vGroup && vGroup.parent) {
      if (attachedParent !== vGroup.parent) {
        if (attachedParent) attachedParent.remove(scRootGroup);
        vGroup.parent.add(scRootGroup);
        attachedParent = vGroup.parent;
      }

      const rVenusScene = Math.max(0.001, vGroup.scale.x || 1.0);
      scRootGroup.visible = true;
      scRootGroup.position.copy(vGroup.position);
      scRootGroup.scale.setScalar(rVenusScene);
      scRootGroup.updateMatrixWorld(true);

      const showOrbits = areOrbitsEnabled();
      const camDistVenusRadii = cam.position.distanceTo(vGroup.position) / rVenusScene;
      const meshScale = THREE.MathUtils.clamp(camDistVenusRadii * 0.22, 0.45, 5.5);

      const activeNames = [];
      for (const sc of VENUS_SPACECRAFT) {
        const vis = isSpacecraftVisibleAtSimTime(sc, simTimeMs);
        sc._activeNow = vis;
        if (!vis) {
          sc._orbitLine.visible = false;
          sc._mesh.visible = false;
          continue;
        }
        const st = propagateVenusSpacecraft(sc, simTimeMs, null);
        sc._lastState = st;
        sc._orbitLine.visible = showOrbits;
        sc._mesh.visible = true;
        sc._mesh.position.set(st.x, st.y, st.z);
        sc._mesh.scale.setScalar(meshScale);
        if (sc.status === 'DERELICT') {
          sc._mesh.rotation.set(0.3, (Date.now() * 0.0004) % (Math.PI * 2), 0.2);
        } else {
          sc._mesh.lookAt(vGroup.position);
        }
        activeNames.push(`${sc.callSign} [${sc.statusBadge}]`);
      }

      window.__VENUS_SPACECRAFT_DIAG = {
        rev: '14.01',
        simTimeIso: new Date(simTimeMs).toISOString(),
        activeCount: activeNames.length,
        activeSpacecraft: activeNames
      };
    } else {
      scRootGroup.visible = false;
      selectedSc = null;
    }

    const res = prevRender(scn, cam);

    // Draw 2D labels on dedicated overlay canvas when in Venus context
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (!isVenusCtx || !vGroup) {
      if (!lastOverlayCleared) {
        octx.clearRect(0, 0, w, h);
        lastOverlayCleared = true;
      }
      return res;
    }

    lastOverlayCleared = false;
    octx.clearRect(0, 0, w, h);

    const showLabels = areLabelsEnabled();
    const rVenusScene = Math.max(0.001, vGroup.scale.x || 1.0);
    const vWorldPos = vGroup.position;
    const distCamToVenus = cam.position.distanceTo(vWorldPos);
    const placed = [];

    octx.save();
    octx.font = '800 9.6px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    octx.textBaseline = 'middle';

    for (const sc of VENUS_SPACECRAFT) {
      sc._visible2D = false;
      if (!sc._activeNow || !sc._lastState) continue;

      const st = sc._lastState;
      tmpWorld.set(
        vWorldPos.x + st.x * rVenusScene,
        vWorldPos.y + st.y * rVenusScene,
        vWorldPos.z + st.z * rVenusScene
      );

      // Solid-Venus horizon occlusion check
      tmpToSat.subVectors(tmpWorld, cam.position);
      const distCamToSat = tmpToSat.length();
      if (distCamToSat > distCamToVenus) {
        tmpToVenus.subVectors(vWorldPos, cam.position);
        const projRay = tmpToVenus.dot(tmpToSat) / Math.max(1e-5, distCamToSat);
        if (projRay > 0) {
          const perpSq = Math.max(0, distCamToVenus * distCamToVenus - projRay * projRay);
          if (perpSq < (rVenusScene * 0.97) * (rVenusScene * 0.97)) continue;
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

      const tagText = sc.trajectoryType === 'HYPERBOLIC_FLYBY'
        ? `🛰️ ${sc.callSign} • ${formatCountdown(st.dtSec)}${st.isClampedApproach ? (st.dtSec < 0 ? ' INBOUND' : ' OUTBOUND') : ` • ${Math.round(st.altKm).toLocaleString()} km`}`
        : `🛰️ ${sc.callSign} [${sc.status === 'DERELICT' ? 'DERELICT' : `${Math.round(st.altKm).toLocaleString()} km`}]`;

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
      octx.fillStyle = isHov ? '#050811' : (sc.status === 'DERELICT' ? '#cbd5e1' : '#f8fafc');
      octx.fillText(tagText, bx + 6, by + pillH * 0.5);
    }

    octx.restore();
    return res;
  };

  // Refresh open Venus spacecraft info card once per second
  setInterval(() => {
    if (
      !window.__BEPICOLOMBO_VIEW_ACTIVE &&
      selectedSc &&
      selectedSc._lastState &&
      document.body?.dataset?.uiContext === 'VENUS' &&
      window.__SPACE_CARD_LOCK?.owner === 'venus_spacecraft'
    ) {
      renderVenusSpacecraftCard(selectedSc, selectedSc._lastState);
    }
  }, 1000);

  console.log('[VENUS SPACECRAFT REV 14.01] Solar Orbiter (Dec 24 flyby), Akatsuki (Derelict 2025), ISRO VOM (2028+), and ESA EnVision (2034+) wired.');
}
