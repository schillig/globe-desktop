/**
 * @file mars_spacecraft_engine.js
 * @module MarsSpacecraftEngine
 * @description
 * Live 3D Areocentric Orbiter Fleet Propagation Engine (`GM = 42828.37 km^3/s^2`).
 *
 * Spacecraft Modeled:
 * - `MRO` (NASA), `MAVEN` (NASA), `Mars Express` (ESA), `ExoMars TGO` (ESA), `Hope / Al-Amal` (UAE),
 *   and `Mars Odyssey` (NASA) with 3D bus/solar-array meshes and interactive orbital rings.
 */

import * as THREE from './node_modules/three/build/three.module.js';
import { drawRealSpacecraft2DThumb, buildSpacecraftPhotoCardHtml } from './spacecraft_media_registry.js';

const R_MARS_KM = 3389.5;
const GM_MARS_KM3_S2 = 42828.37;
const DEG2RAD = Math.PI / 180.0;
const EPOCH_J2026_MS = Date.UTC(2026, 0, 1, 0, 0, 0);

export const MARS_SPACECRAFT = [
  {
    id: 'MRO',
    callSign: 'MRO (NASA)',
    name: 'Mars Reconnaissance Orbiter — MRO (NASA / JPL)',
    agency: 'NASA / JPL',
    status: 'ACTIVE',
    statusBadge: 'LIVE ORBITER',
    periapsisKm: 255.0,
    apoapsisKm: 320.0,
    incDeg: 92.7,
    raanDeg: 18.0,
    argPeriDeg: 270.0,
    meanAnomalyEpochDeg: 35.0,
    colorHex: '#38bdf8',
    launchDate: 'Aug 12, 2005 (Atlas V) • MOI Mar 10, 2006',
    massSpec: '2,180 kg launch / 1,031 kg dry • 3.0m HGA dish • 20m² solar wings',
    orbitSummary: 'Low sun-synchronous polar mapping orbit (255 × 320 km, 92.7° incl., 112 min) — primary Mars rover relay & HiRISE imager',
    frequencies: ['8439.4 MHz (X-Band Deep Space)', '32000 MHz (Ka-Band)', '401/437 MHz (Electra UHF Rover Relay)'],
    instruments: 'HiRISE (0.3m/px camera), CTX, MARCI, CRISM, MCS, SHARAD Subsurface Radar, Electra UHF',
    url: 'https://science.nasa.gov/mission/mars-reconnaissance-orbiter/'
  },
  {
    id: 'MAVEN',
    callSign: 'MAVEN (NASA)',
    name: 'Mars Atmosphere and Volatile Evolution — MAVEN (NASA)',
    agency: 'NASA / LASP',
    status: 'ACTIVE',
    statusBadge: 'LIVE ORBITER',
    periapsisKm: 150.0,
    apoapsisKm: 4500.0,
    incDeg: 74.8,
    raanDeg: 95.0,
    argPeriDeg: 120.0,
    meanAnomalyEpochDeg: 145.0,
    colorHex: '#34d399',
    launchDate: 'Nov 18, 2013 (Atlas V) • MOI Sep 22, 2014',
    massSpec: '2,454 kg launch / 809 kg dry • Gull-wing solar arrays with MAG tips',
    orbitSummary: 'Elliptical upper-atmosphere & relay orbit (150 × 4,500 km, 74.8° incl., 3.5 hrs) studying solar-wind atmospheric escape',
    frequencies: ['8425.0 MHz (X-Band DSN)', '401/437 MHz (Electra UHF Relay)'],
    instruments: 'NGIMS, IUVS, STATIC, SWIA, SWEA, SEP, LPW, MAG (Magnetometer), EUVM',
    url: 'https://science.nasa.gov/mission/maven/'
  },
  {
    id: 'MEX',
    callSign: 'MARS EXPRESS',
    name: 'Mars Express — MEX (ESA)',
    agency: 'ESA',
    status: 'ACTIVE',
    statusBadge: 'LIVE ORBITER',
    periapsisKm: 300.0,
    apoapsisKm: 10100.0,
    incDeg: 86.6,
    raanDeg: 175.0,
    argPeriDeg: 210.0,
    meanAnomalyEpochDeg: 240.0,
    colorHex: '#facc15',
    launchDate: 'Jun 2, 2003 (Soyuz-FG) • MOI Dec 25, 2003',
    massSpec: '1,123 kg launch • 40m MARSIS radar dipole booms • 1.6m HGA dish',
    orbitSummary: 'Elliptical near-polar science orbit (300 × 10,100 km, 86.6° incl., 7.0 hrs) with frequent close Phobos flybys',
    frequencies: ['8420.6 MHz (X-Band ESTRACK)', '2296.4 MHz (S-Band)', '437 MHz (MELACOM UHF)'],
    instruments: 'HRSC Stereo Camera, MARSIS 40m Subsurface Radar, OMEGA, SPICAM, PFS, ASPERA-3, MaRS',
    url: 'https://www.esa.int/Science_Exploration/Space_Science/Mars_Express'
  },
  {
    id: 'TGO',
    callSign: 'EXOMARS TGO',
    name: 'ExoMars Trace Gas Orbiter — TGO (ESA)',
    agency: 'ESA',
    status: 'ACTIVE',
    statusBadge: 'LIVE ORBITER',
    periapsisKm: 380.0,
    apoapsisKm: 420.0,
    incDeg: 74.0,
    raanDeg: 255.0,
    argPeriDeg: 45.0,
    meanAnomalyEpochDeg: 310.0,
    colorHex: '#a78bfa',
    launchDate: 'Mar 14, 2016 (Proton-M) • MOI Oct 19, 2016',
    massSpec: '4,332 kg launch • 17.5m solar span • 2.2m X-Band HGA dish',
    orbitSummary: 'Circular 400 km science & primary European/NASA surface relay orbit (380 × 420 km, 74.0° incl., 119 min)',
    frequencies: ['8427.0 MHz (X-Band ESTRACK)', '401/437 MHz (Electra UHF Rover Relay)'],
    instruments: 'NOMAD, ACS (Atmospheric Chemistry Suite), CaSSIS Stereo Imager, FREND Neutron Detector',
    url: 'https://www.esa.int/Science_Exploration/Human_and_Robotic_Exploration/Exploration/ExoMars'
  },
  {
    id: 'HOPE',
    callSign: 'HOPE (AL-AMAL)',
    name: 'Emirates Mars Mission — Hope / Al-Amal (MBRSC / UAE)',
    agency: 'UAE / MBRSC',
    status: 'ACTIVE',
    statusBadge: 'LIVE ORBITER',
    periapsisKm: 20000.0,
    apoapsisKm: 43000.0,
    incDeg: 25.0,
    raanDeg: 325.0,
    argPeriDeg: 15.0,
    meanAnomalyEpochDeg: 72.0,
    colorHex: '#fb923c',
    launchDate: 'Jul 19, 2020 (H-IIA) • MOI Feb 9, 2021',
    massSpec: '1,350 kg wet • Hexagonal aluminum bus • 1.85m HGA dish',
    orbitSummary: 'High equatorial global-weather orbit (20,000 × 43,000 km, 25° incl., 54.5 hrs) capturing full diurnal Mars weather & Deimos flybys',
    frequencies: ['8415.0 MHz (X-Band High-Gain DSN)'],
    instruments: 'EXI (Emirates eXploration Imager), EMIRS (Infrared Spectrometer), EMUS (Ultraviolet Spectrometer)',
    url: 'https://www.emiratesmarsmission.ae/'
  }
];
window.__MARS_SPACECRAFT_LIST = MARS_SPACECRAFT;
for (const _sc of MARS_SPACECRAFT) { _sc._parentCtx = 'MARS'; }


function solveKepler(M, e) {
  let E = M;
  for (let i = 0; i < 8; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1.0 - e * Math.cos(E);
    E -= f / Math.max(1e-6, fp);
  }
  return E;
}

function propagateMarsSpacecraft(sc, simTimeMs, nuOverrideRad = null) {
  const rpKm = R_MARS_KM + sc.periapsisKm;
  const raKm = R_MARS_KM + sc.apoapsisKm;
  const aKm = 0.5 * (rpKm + raKm);
  const e = Math.max(0.0, (raKm - rpKm) / (raKm + rpKm));
  const periodSec = 2.0 * Math.PI * Math.sqrt((aKm * aKm * aKm) / GM_MARS_KM3_S2);

  let nuRad;
  let rKm;
  if (nuOverrideRad !== null) {
    nuRad = nuOverrideRad;
    rKm = (aKm * (1.0 - e * e)) / (1.0 + e * Math.cos(nuRad));
  } else {
    const dtSec = (simTimeMs - EPOCH_J2026_MS) / 1000.0;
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

  const speedKms = Math.sqrt(Math.max(0.01, GM_MARS_KM3_S2 * (2.0 / rKm - 1.0 / aKm)));
  const altKm = rKm - R_MARS_KM;

  const u = (sc.argPeriDeg || 0) * DEG2RAD + nuRad;
  const O = (sc.raanDeg || 0) * DEG2RAD;
  const I = (sc.incDeg || 0) * DEG2RAD;
  const cosU = Math.cos(u), sinU = Math.sin(u);
  const cosO = Math.cos(O), sinO = Math.sin(O);
  const cosI = Math.cos(I), sinI = Math.sin(I);

  const dirX = cosO * cosU - sinO * sinU * cosI;
  const dirY = sinU * sinI;
  const dirZ = sinO * cosU + cosO * sinU * cosI;

  const trueMarsUnits = rKm / R_MARS_KM;
  const _tClr = Math.max(0.0, Math.min(1.0, 1.0 - altKm / 1500.0));
  const clearance = 0.045 * _tClr * _tClr * (3.0 - 2.0 * _tClr);
  const rUnits = trueMarsUnits + clearance;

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

function createMarsOrbiter3DMesh(sc) {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a83e, roughness: 0.35, metalness: 0.72, emissive: 0x332200, emissiveIntensity: 0.35 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.38, metalness: 0.25, emissive: 0x1e293b, emissiveIntensity: 0.32 });
  const solarMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.25, metalness: 0.5, emissive: new THREE.Color(sc.colorHex), emissiveIntensity: 0.45 });

  if (sc.id === 'MRO') {
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.08), goldMat);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.014, 0.022, 14), whiteMat);
    dish.position.y = 0.072;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.008), solarMat);
    wingL.position.x = -0.19;
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.008), solarMat);
    wingR.position.x = 0.19;
    g.add(bus, dish, wingL, wingR);
  } else if (sc.id === 'MAVEN') {
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), goldMat);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.012, 0.018, 12), whiteMat);
    dish.position.y = 0.055;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.052, 0.008), solarMat);
    wingL.position.set(-0.17, 0.02, 0);
    wingL.rotation.z = 0.22;
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.052, 0.008), solarMat);
    wingR.position.set(0.17, 0.02, 0);
    wingR.rotation.z = -0.22;
    g.add(bus, dish, wingL, wingR);
  } else if (sc.id === 'MEX') {
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.075), goldMat);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.012, 0.016, 12), whiteMat);
    dish.position.z = 0.05;
    dish.rotation.x = Math.PI * 0.5;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.052, 0.008), solarMat);
    wingL.position.x = -0.155;
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.052, 0.008), solarMat);
    wingR.position.x = 0.155;
    // 40m MARSIS dipole radar booms
    const marsis = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.42, 5), whiteMat);
    g.add(bus, dish, wingL, wingR, marsis);
  } else if (sc.id === 'HOPE') {
    const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.095, 6), goldMat);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.012, 0.018, 12), whiteMat);
    dish.position.y = 0.06;
    for (let k = 0; k < 3; k++) {
      const ang = (k * Math.PI * 2) / 3;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.055, 0.008), solarMat);
      panel.position.set(Math.cos(ang) * 0.145, 0, Math.sin(ang) * 0.145);
      panel.rotation.y = -ang;
      g.add(panel);
    }
    g.add(bus, dish);
  } else {
    // ExoMars TGO
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.085, 0.085), goldMat);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.014, 0.018, 12), whiteMat);
    dish.position.y = 0.058;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.058, 0.008), solarMat);
    wingL.position.x = -0.20;
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.058, 0.008), solarMat);
    wingR.position.x = 0.20;
    g.add(bus, dish, wingL, wingR);
  }

  g.renderOrder = 66;
  return g;
}

function buildOrbitCurveLine(sc) {
  const pts = [];
  const N = 160;
  for (let i = 0; i <= N; i++) {
    const nu = (i / N) * Math.PI * 2.0;
    const st = propagateMarsSpacecraft(sc, EPOCH_J2026_MS, nu);
    pts.push(new THREE.Vector3(st.x, st.y, st.z));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: new THREE.Color(sc.colorHex),
    transparent: true,
    opacity: sc.apoapsisKm > 15000 ? 0.55 : 0.72,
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

function renderMarsSpacecraftCard(sc, st) {
  if (window.__BEPICOLOMBO_VIEW_ACTIVE) return;
  const card = document.getElementById('selected-card');
  if (!card || !sc || !st) return;
  card.style.display = 'block';
  card.style.borderColor = sc.colorHex || '#38bdf8';

  const linkHtml = sc.url
    ? ` <a href="#" id="btn-open-mars-sat-url" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:8px;">[Mission Page ↗]</a>`
    : '';

  document.getElementById('card-name').innerHTML =
    `🛰️ ${sc.name} <span style="color:#4ade80; font-size:10.5px; font-family:monospace;">[${sc.statusBadge}]</span>` + linkHtml;

  document.getElementById('card-details').innerHTML =
    buildSpacecraftPhotoCardHtml(sc.id) +
    `<b>Mars Altitude:</b> <span style="color:#fde047; font-family:monospace; font-weight:800;">${Math.round(st.altKm).toLocaleString()} km</span> &bull; ` +
    `<b>Orbital Speed:</b> <span style="color:#a7f3d0; font-family:monospace;">${st.speedKms.toFixed(2)} km/s</span> &bull; ` +
    `<b>Period:</b> <span style="color:#7dd3fc; font-family:monospace;">${st.periodHrs >= 3 ? st.periodHrs.toFixed(1) + ' hrs' : Math.round(st.periodHrs * 60) + ' min'}</span><br/>` +
    `<b>Agency &amp; Timeline:</b> <span style="color:#f8fafc; font-weight:700;">${sc.agency}</span> &bull; <span style="color:#cbd5e1; font-family:monospace;">${sc.launchDate}</span><br/>` +
    `<b>Orbit Regime:</b> <span style="color:#67e8f9;">${sc.orbitSummary}</span><br/>` +
    `<b>Spacecraft Bus:</b> <span style="color:#fde68a; font-family:monospace;">${sc.massSpec}</span><br/>` +
    `<b>Comms:</b> <span style="color:#cbd5e1; font-family:monospace;">${sc.frequencies.join(' • ')}</span><br/>` +
    `<b>Science Payload:</b> <span style="color:#cbd5e1;">${sc.instruments}</span>`;

  document.getElementById('btn-open-mars-sat-url')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openExternalUrl === 'function') {
      window.globeDesktopAPI.openExternalUrl(sc.url);
    } else {
      window.open(sc.url, '_blank', 'noopener');
    }
  });
}


// === [START: MARS_SURFACE_ROVERS_REV1243] ===
const MARTIAN_SOL_MS = 88775244; // 24h 39m 35.244s

export const MARS_SURFACE_ROVERS = [
  {
    id: 'PERSEVERANCE',
    callSign: 'PERSEVERANCE',
    name: 'Mars 2020 Perseverance Rover (NASA / JPL)',
    agency: 'NASA / JPL',
    siteName: 'Jezero Crater (Western Rim)',
    lat: 18.447,
    lon: 77.402,
    landingEpochMs: Date.UTC(2021, 1, 18, 20, 55, 0),
    distanceKm: 45.25,
    elevationM: -1936,
    climbedM: 634,
    colorHex: '#4ade80',
    statusBadge: 'LIVE ROVER',
    powerSpec: 'MMRTG (~110 W nuclear) • 1,025 kg',
    commsSpec: 'UHF ~400 MHz (2 Mbps via MRO/TGO/MAVEN) • X-Band Direct',
    instruments: 'Mastcam-Z, SuperCam, PIXL, SHERLOC, RIMFAX GPR, MEDA Weather, Sample Caching',
    notes: 'Set new off-world driving record (45.25 km, surpassing Opportunity) while ascending Jezero Crater western rim.',
    url: 'https://science.nasa.gov/mission/mars-2020-perseverance/'
  },
  {
    id: 'CURIOSITY',
    callSign: 'CURIOSITY',
    name: 'Mars Science Laboratory Curiosity Rover (NASA / JPL)',
    agency: 'NASA / JPL',
    siteName: 'Gale Crater (Mount Sharp / Aeolis Mons)',
    lat: -4.700,
    lon: 137.390,
    landingEpochMs: Date.UTC(2012, 7, 6, 5, 17, 57),
    distanceKm: 38.35,
    elevationM: -3469,
    climbedM: 1032,
    colorHex: '#facc15',
    statusBadge: 'LIVE ROVER',
    powerSpec: 'MMRTG (~110 W nuclear) • 899 kg',
    commsSpec: 'UHF ~400 MHz (via MRO/MAVEN/TGO) • X-Band Direct',
    instruments: 'Mastcam, ChemCam, MAHLI, APXS, CheMin, SAM Lab, RAD, REMS Weather, DAN',
    notes: 'Ascending the lower sedimentary slopes of Mount Sharp (+1,032 m climbed since 2012 landing).',
    url: 'https://science.nasa.gov/mission/msl-curiosity/'
  }
];

function computeRoverSol(rover, simTimeMs) {
  return Math.max(0, Math.floor((simTimeMs - rover.landingEpochMs) / MARTIAN_SOL_MS));
}

function marsLatLonToLocalUnitVec(lat, lon, target = new THREE.Vector3()) {
  const phi = (90.0 - lat) * DEG2RAD;
  const theta = (lon + 180.0) * DEG2RAD;
  const sinPhi = Math.sin(phi);
  return target.set(
    -sinPhi * Math.cos(theta),
     Math.cos(phi),
     sinPhi * Math.sin(theta)
  );
}

function renderMarsRoverCard(rv, simTimeMs) {
  if (window.__BEPICOLOMBO_VIEW_ACTIVE) return;
  const card = document.getElementById('selected-card');
  if (!card || !rv) return;
  const sol = computeRoverSol(rv, simTimeMs);
  card.style.display = 'block';
  card.style.borderColor = rv.colorHex || '#4ade80';

  const linkHtml = rv.url
    ? ` <a href="#" id="btn-open-mars-rover-url" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:8px;">[Mission Page ↗]</a>`
    : '';

  document.getElementById('card-name').innerHTML =
    `🚗 ${rv.name} <span style="color:#4ade80; font-size:10.5px; font-family:monospace;">[SOL ${sol.toLocaleString()} • ${rv.statusBadge}]</span>` + linkHtml;

  document.getElementById('card-details').innerHTML =
    buildSpacecraftPhotoCardHtml(rv.id) +
    `<b>Landing / Traverse Site:</b> <span style="color:#fde047; font-weight:700;">${rv.siteName}</span> &bull; ` +
    `<b>Coords:</b> <span style="color:#7dd3fc; font-family:monospace;">${rv.lat.toFixed(3)}°, ${rv.lon.toFixed(3)}°</span><br/>` +
    `<b>Mission Sol:</b> <span style="color:#a7f3d0; font-family:monospace; font-weight:800;">Sol ${sol.toLocaleString()}</span> &bull; ` +
    `<b>Odometer:</b> <span style="color:#fde047; font-family:monospace; font-weight:800;">${rv.distanceKm.toFixed(2)} km</span> &bull; ` +
    `<b>Elevation:</b> <span style="color:#cbd5e1; font-family:monospace;">${rv.elevationM} m (+${rv.climbedM} m climbed)</span><br/>` +
    `<b>Power &amp; Mass:</b> <span style="color:#fde68a; font-family:monospace;">${rv.powerSpec}</span><br/>` +
    `<b>Comms:</b> <span style="color:#cbd5e1; font-family:monospace;">${rv.commsSpec}</span><br/>` +
    `<b>Science Payload:</b> <span style="color:#cbd5e1;">${rv.instruments}</span><br/>` +
    `<b>Status:</b> <span style="color:#a7f3d0;">${rv.notes}</span>`;

  document.getElementById('btn-open-mars-rover-url')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openExternalUrl === 'function') {
      window.globeDesktopAPI.openExternalUrl(rv.url);
    } else {
      window.open(rv.url, '_blank', 'noopener');
    }
  });
}
// === [END: MARS_SURFACE_ROVERS_REV1243] ===

export function initMarsSpacecraftEngine({ scene, camera, renderer }) {
  if (window.__MARS_SPACECRAFT_INIT || !scene || !camera || !renderer) return;
  window.__MARS_SPACECRAFT_INIT = true;

  let overlayCanvas = document.getElementById('mars-spacecraft-canvas');
  if (!overlayCanvas) {
    overlayCanvas = document.createElement('canvas');
    overlayCanvas.id = 'mars-spacecraft-canvas';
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
  scRootGroup.name = 'MarsSpacecraftSystemRev1240';
  scRootGroup.visible = false;
  let attachedParent = null;
  let cachedMarsGroup = null;

  for (const sc of MARS_SPACECRAFT) {
    sc._orbitLine = buildOrbitCurveLine(sc);
    sc._parentCtx = 'MARS'; sc._mesh = createMarsOrbiter3DMesh(sc);
    scRootGroup.add(sc._orbitLine, sc._mesh);
  }

  function findMarsSpaceGroup() {
    if (cachedMarsGroup && cachedMarsGroup.parent) return cachedMarsGroup;
    let found = null;
    scene.traverse((obj) => {
      if (found) return;
      if (obj && obj.isGroup && (obj.userData?.__spaceBodyId === 'mars' || obj.name === 'mars')) {
        found = obj;
      }
    });
    cachedMarsGroup = found;
    return found;
  }

  let hoveredSc = null;
  let selectedSc = null;
  let hoveredRover = null;
  let selectedRover = null;
  const tmpRoverLocal = new THREE.Vector3();
  const tmpRoverNorm = new THREE.Vector3();
  const tmpCamToRover = new THREE.Vector3();
  let downX = 0;
  let downY = 0;
  const tmpWorld = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();
  const tmpToSat = new THREE.Vector3();
  const tmpToMars = new THREE.Vector3();

  window.addEventListener('pointerdown', (e) => {
    downX = e.clientX;
    downY = e.clientY;
  }, true);

  (window.__SPACECRAFT_CLEAR_HOOKS = window.__SPACECRAFT_CLEAR_HOOKS || []).push(() => {
    selectedSc = null;
    hoveredSc = null;
    selectedRover = null;
    hoveredRover = null;
    if (window.__HOVERED_SPACECRAFT_ENGINE === 'MARS') window.__HOVERED_SPACECRAFT_ENGINE = null;
  });

  window.addEventListener('pointermove', (e) => {
    if (window.__BEPICOLOMBO_VIEW_ACTIVE || document.body?.dataset?.uiContext !== 'MARS') {
      hoveredSc = null;
      hoveredRover = null;
      if (window.__HOVERED_SPACECRAFT_ENGINE === 'MARS') window.__HOVERED_SPACECRAFT_ENGINE = null;
      return;
    }
    let hit = null;
    for (const sc of MARS_SPACECRAFT) {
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
    let hitRv = null;
    if (!hit) {
      for (const rv of MARS_SURFACE_ROVERS) {
        if (!rv._visible2D) continue;
        const b = rv._box;
        if (b && e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) {
          hitRv = rv;
          break;
        }
        if (Math.hypot((rv._sx || 0) - e.clientX, (rv._sy || 0) - e.clientY) <= 13) {
          hitRv = rv;
          break;
        }
      }
    }
    hoveredRover = hitRv;
    if (hit || hitRv) {
      window.__HOVERED_SPACECRAFT_ENGINE = 'MARS';
    } else if (window.__HOVERED_SPACECRAFT_ENGINE === 'MARS') {
      window.__HOVERED_SPACECRAFT_ENGINE = null;
    }
    const tooltipEl = document.getElementById('hover-tooltip');
    if (hitRv && tooltipEl) {
      const sol = computeRoverSol(hitRv, getSimTimeMsFallback());
      tooltipEl.style.display = 'block';
      tooltipEl.style.left = `${e.clientX}px`;
      tooltipEl.style.right = 'auto';
      tooltipEl.style.top = `${Math.max(18, Math.min(window.innerHeight - 170, e.clientY))}px`;
      tooltipEl.style.bottom = 'auto';
      tooltipEl.style.transform = e.clientX < 310 ? 'translate(18px, -12px)' : 'translate(calc(-100% - 18px), -12px)';
      tooltipEl.style.borderColor = hitRv.colorHex;
      tooltipEl.innerHTML =
        `<div class="tt-header"><span class="tt-call" style="color:${hitRv.colorHex};">🚗 ${hitRv.callSign}</span>` +
        `<span class="tt-freq" style="color:#4ade80;">SOL ${sol.toLocaleString()}</span></div>` +
        `<div class="tt-meta"><b style="color:#fff;">${hitRv.siteName}</b><br/>` +
        `<span style="color:#a7f3d0; font-family:monospace;">${hitRv.distanceKm.toFixed(2)} km driven • ${hitRv.elevationM} m elev</span><br/>` +
        `${hitRv.notes}<br/><i style="color:#94a3b8;">Click for full rover telemetry</i></div>`;
      renderer.domElement.style.cursor = 'pointer';
    }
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
        `<span style="color:#a7f3d0; font-family:monospace;">${Math.round(st.altKm).toLocaleString()} km alt • ${st.speedKms.toFixed(2)} km/s</span><br/>` +
        `${hit.orbitSummary}<br/><i style="color:#94a3b8;">Click for full mission telemetry</i></div>`;
      renderer.domElement.style.cursor = 'pointer';
    }
  }, true);

  window.addEventListener('click', (e) => {
    if (window.__BEPICOLOMBO_VIEW_ACTIVE || document.body?.dataset?.uiContext !== 'MARS') return;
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
      selectedRover = null;
      window.__claimSpaceInfoCard?.('mars_spacecraft', 'MARS', selectedSc.id);
      renderMarsSpacecraftCard(selectedSc, selectedSc._lastState);
    } else if (hoveredRover) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const clickedRv = hoveredRover;
      window.__LAST_SPACECRAFT_CLICK_MS = performance.now();
      window.__clearAllSpacecraftSelections?.();
      selectedRover = clickedRv;
      hoveredRover = clickedRv;
      selectedSc = null;
      window.__claimSpaceInfoCard?.('mars_spacecraft', 'MARS', selectedRover.id);
      renderMarsRoverCard(selectedRover, getSimTimeMsFallback());
    } else if (e.target === renderer.domElement) {
      selectedSc = null;
      selectedRover = null;
      window.__releaseSpaceInfoCard?.('mars_spacecraft');
    }
  }, true);

  const prevRender = renderer.render.bind(renderer);
  let lastOverlayCleared = false;

  renderer.render = function renderWithMarsSpacecraft(scn, cam) {
    const isMarsCtx = !window.__BEPICOLOMBO_VIEW_ACTIVE && document.body?.dataset?.uiContext === 'MARS';
    const mGroup = isMarsCtx ? findMarsSpaceGroup() : null;
    const simTimeMs = getSimTimeMsFallback();

    if (isMarsCtx && mGroup && mGroup.parent) {
      if (attachedParent !== mGroup.parent) {
        if (attachedParent) attachedParent.remove(scRootGroup);
        mGroup.parent.add(scRootGroup);
        attachedParent = mGroup.parent;
      }

      const rMarsScene = Math.max(0.001, mGroup.scale.x || 1.0);
      scRootGroup.visible = true;
      scRootGroup.position.copy(mGroup.position);
      scRootGroup.scale.setScalar(rMarsScene);
      scRootGroup.updateMatrixWorld(true);

      const showOrbits = areOrbitsEnabled();
      const camDistMarsRadii = cam.position.distanceTo(mGroup.position) / rMarsScene;
      const meshScale = THREE.MathUtils.clamp(camDistMarsRadii * 0.22, 0.45, 6.0);

      const activeNames = [];
      for (const sc of MARS_SPACECRAFT) {
        const st = propagateMarsSpacecraft(sc, simTimeMs, null);
        sc._lastState = st;
        sc._orbitLine.visible = showOrbits;
        sc._mesh.visible = true;
        sc._mesh.position.set(st.x, st.y, st.z);
        sc._mesh.scale.setScalar(meshScale);
        sc._mesh.lookAt(mGroup.position);
        activeNames.push(`${sc.callSign} (${Math.round(st.altKm)} km)`);
      }

      window.__MARS_SPACECRAFT_DIAG = {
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

    const w = window.innerWidth;
    const h = window.innerHeight;
    if (!isMarsCtx || !mGroup) {
      if (!lastOverlayCleared) {
        octx.clearRect(0, 0, w, h);
        lastOverlayCleared = true;
      }
      return res;
    }

    lastOverlayCleared = false;
    octx.clearRect(0, 0, w, h);

    const showLabels = areLabelsEnabled();
    const rMarsScene = Math.max(0.001, mGroup.scale.x || 1.0);
    const mWorldPos = mGroup.position;
    const distCamToMars = cam.position.distanceTo(mWorldPos);
    const placed = [];

    octx.save();
    octx.font = '800 9.6px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    octx.textBaseline = 'middle';

    for (const sc of MARS_SPACECRAFT) {
      sc._visible2D = false;
      if (!sc._lastState) continue;

      const st = sc._lastState;
      tmpWorld.set(
        mWorldPos.x + st.x * rMarsScene,
        mWorldPos.y + st.y * rMarsScene,
        mWorldPos.z + st.z * rMarsScene
      );

      // Solid-Mars horizon occlusion check
      tmpToSat.subVectors(tmpWorld, cam.position);
      const distCamToSat = tmpToSat.length();
      if (distCamToSat > distCamToMars) {
        tmpToMars.subVectors(mWorldPos, cam.position);
        const projRay = tmpToMars.dot(tmpToSat) / Math.max(1e-5, distCamToSat);
        if (projRay > 0) {
          const perpSq = Math.max(0, distCamToMars * distCamToMars - projRay * projRay);
          if (perpSq < (rMarsScene * 0.97) * (rMarsScene * 0.97)) continue;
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

      const altStr = st.altKm >= 1000 ? `${(st.altKm / 1000).toFixed(1)}k km` : `${Math.round(st.altKm)} km`;
      const tagText = `🛰️ ${sc.callSign} • ${altStr} • ${st.speedKms.toFixed(2)} km/s`;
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

    // Draw live surface-locked Mars rovers (Perseverance & Curiosity)
    mGroup.updateMatrixWorld(true);
    for (const rv of MARS_SURFACE_ROVERS) {
      rv._visible2D = false;
      marsLatLonToLocalUnitVec(rv.lat, rv.lon, tmpRoverLocal);
      // Transform local surface point into world space using Mars's live rotation & scale
      tmpWorld.copy(tmpRoverLocal).multiplyScalar(1.006).applyMatrix4(mGroup.matrixWorld);
      // Surface outward normal in world space for front-hemisphere check
      tmpRoverNorm.copy(tmpWorld).sub(mWorldPos).normalize();
      tmpCamToRover.subVectors(cam.position, tmpWorld).normalize();
      if (tmpRoverNorm.dot(tmpCamToRover) <= 0.05) continue;

      tmpProj.copy(tmpWorld).project(cam);
      if (tmpProj.z < -1.0 || tmpProj.z > 1.0) continue;
      const sx = (tmpProj.x * 0.5 + 0.5) * w;
      const sy = (-tmpProj.y * 0.5 + 0.5) * h;
      if (sx < 14 || sx > w - 14 || sy < 48 || sy > h - 22) continue;

      rv._sx = sx;
      rv._sy = sy;
      rv._visible2D = true;

      const isHov = hoveredRover === rv || selectedRover === rv;
      drawRealSpacecraft2DThumb(octx, rv.id, sx, sy, isHov ? 16 : 13, rv.colorHex, isHov);

      if (!showLabels && !isHov) {
        rv._box = null;
        continue;
      }

      const sol = computeRoverSol(rv, simTimeMs);
      const tagText = `🚗 ${rv.callSign} • Sol ${sol} • ${rv.distanceKm.toFixed(1)} km`;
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
      rv._box = box;

      octx.fillStyle = isHov ? rv.colorHex : 'rgba(8, 22, 16, 0.92)';
      octx.strokeStyle = isHov ? '#ffffff' : rv.colorHex;
      octx.lineWidth = isHov ? 1.8 : 1.3;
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
      document.body?.dataset?.uiContext === 'MARS' &&
      window.__SPACE_CARD_LOCK?.owner === 'mars_spacecraft'
    ) {
      renderMarsSpacecraftCard(selectedSc, selectedSc._lastState);
    }
  }, 1000);

  console.log('[MARS SPACECRAFT REV 14.01] MRO, MAVEN, Mars Express, ExoMars TGO, and Hope (Al-Amal) live orbiters wired.');
}
