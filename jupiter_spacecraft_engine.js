// ============================================================================
// Globes REV 12.48 — Live 3D Jupiter Spacecraft Engine
// Real-time Keplerian propagation around Jupiter (GM = 126,686,534 km^3/s^2):
//   1. Juno (NASA / SwRI)      — Live now: 4,100 x 5,785,000 km, 90.0° polar (33.0d)
//   2. Europa Clipper (NASA)    — Time-gated JOI Apr 11, 2030: 1,500 x 3,450,000 km (21d)
//   3. JUICE (ESA)              — Time-gated JOI Jul 21, 2031: 45,000 x 2,850,000 km (26d)
// ============================================================================

import * as THREE from './node_modules/three/build/three.module.js';

const R_JUPITER_KM = 71492.0;
const GM_JUPITER_KM3_S2 = 126686534.0;
const DEG2RAD = Math.PI / 180.0;

const EPOCH_J2026_MS = Date.UTC(2026, 0, 1, 0, 0, 0);
export const CLIPPER_JOI_MS = Date.UTC(2030, 3, 11, 0, 0, 0); // 2030-04-11 UTC
export const JUICE_JOI_MS = Date.UTC(2031, 6, 21, 0, 0, 0);   // 2031-07-21 UTC

export const JUPITER_SPACECRAFT = [
  {
    id: 'JUNO',
    callSign: 'JUNO (NASA)',
    name: 'Juno Jupiter Polar Orbiter (NASA / JPL / SwRI)',
    agency: 'NASA / JPL / SwRI',
    activeFromMs: null,
    statusBadge: 'LIVE ORBITER',
    periapsisKm: 4100.0,
    apoapsisKm: 5785000.0, // 33.0-day extended-mission polar orbit
    incDeg: 90.0,
    raanDeg: 28.0,
    argPeriDeg: 255.0,
    meanAnomalyEpochDeg: 48.0,
    colorHex: '#38bdf8',
    launchDate: 'Aug 5, 2011 (Atlas V) • JOI Jul 4, 2016',
    massSpec: '3,625 kg launch • 3× 8.9m solar wings (20m span) • 2.5m HGA • 2 rpm spin-stabilized',
    orbitSummary: '33-day high-eccentricity polar orbit (4,100 × 5,785,000 km, 90° incl.) skimming cloud tops & radiation belts',
    frequencies: ['8404.0 MHz (X-Band Deep Space)', '32000 MHz (Ka-Band Gravity Science)'],
    instruments: 'JunoCam, MWR Microwave Radiometer, JIRAM, UVS, JADE, JEDI, MAG, Waves, Gravity Science',
    url: 'https://science.nasa.gov/mission/juno/'
  },
  {
    id: 'EUROPA_CLIPPER',
    callSign: 'EUROPA CLIPPER',
    name: 'Europa Clipper (NASA / JPL / JHUAPL)',
    agency: 'NASA / JPL',
    activeFromMs: CLIPPER_JOI_MS,
    statusBadge: 'LIVE (2030+)',
    periapsisKm: 1500.0,
    apoapsisKm: 3450000.0,
    incDeg: 4.2,
    raanDeg: 115.0,
    argPeriDeg: 40.0,
    meanAnomalyEpochDeg: 165.0,
    colorHex: '#22d3ee',
    launchDate: 'Oct 14, 2024 (Falcon Heavy) • Jupiter Arrival Apr 11, 2030',
    massSpec: '6,065 kg wet • 30.5m dual 5-panel solar arrays • 3.0m HGA • 10m REASON radar antennas',
    orbitSummary: '21-day elliptical Jovian tour (1,500 × 3,450,000 km, 4.2° incl.) executing 49 close Europa flybys down to 25 km',
    frequencies: ['8430.0 MHz (X-Band DSN)', '32000 MHz (Ka-Band High-Rate Science)'],
    instruments: 'EIS Cameras, REASON Ice-Penetrating Radar, E-THEMIS, Europa-UVS, MISE, MASPEX, SUDA, ECM, PIMS',
    url: 'https://science.nasa.gov/mission/europa-clipper/'
  },
  {
    id: 'JUICE',
    callSign: 'JUICE (ESA)',
    name: 'Jupiter Icy Moons Explorer — JUICE (ESA)',
    agency: 'ESA',
    activeFromMs: JUICE_JOI_MS,
    statusBadge: 'LIVE (2031+)',
    periapsisKm: 45000.0,
    apoapsisKm: 2850000.0,
    incDeg: 22.0,
    raanDeg: 210.0,
    argPeriDeg: 135.0,
    meanAnomalyEpochDeg: 280.0,
    colorHex: '#facc15',
    launchDate: 'Apr 14, 2023 (Ariane 5) • Jupiter Arrival Jul 21, 2031',
    massSpec: '6,070 kg wet • 85 m² cross-shaped solar wings (27m span) • 2.5m HGA • 16m RIME radar boom',
    orbitSummary: '26-day elliptical icy-moon tour (45,000 × 2,850,000 km, 22° incl.) conducting 35 Ganymede, Callisto & Europa flybys',
    frequencies: ['8420.0 MHz (X-Band ESTRACK)', '32000 MHz (Ka-Band 3GM Radio Science)'],
    instruments: 'JANUS Camera, MAJIS, UVS, SWI, GALA Laser Altimeter, RIME Ice Radar, J-MAG, PEP, RPWI, 3GM',
    url: 'https://www.esa.int/Science_Exploration/Space_Science/Juice'
  }
];

window.__JUPITER_SPACECRAFT_LIST = JUPITER_SPACECRAFT;
for (const _sc of JUPITER_SPACECRAFT) {
  _sc._parentCtx = 'JUPITER';
}

function solveKepler(M, e) {
  let E = M;
  for (let i = 0; i < 8; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1.0 - e * Math.cos(E);
    E -= f / Math.max(1e-6, fp);
  }
  return E;
}

function propagateJupiterSpacecraft(sc, simTimeMs, nuOverrideRad = null) {
  const rpKm = R_JUPITER_KM + sc.periapsisKm;
  const raKm = R_JUPITER_KM + sc.apoapsisKm;
  const aKm = 0.5 * (rpKm + raKm);
  const e = Math.max(0.0, (raKm - rpKm) / (raKm + rpKm));
  const periodSec = 2.0 * Math.PI * Math.sqrt((aKm * aKm * aKm) / GM_JUPITER_KM3_S2);

  let nuRad;
  let rKm;
  if (nuOverrideRad !== null) {
    nuRad = nuOverrideRad;
    rKm = (aKm * (1.0 - e * e)) / (1.0 + e * Math.cos(nuRad));
  } else {
    const refEpochMs = sc.activeFromMs || EPOCH_J2026_MS;
    const dtSec = (simTimeMs - refEpochMs) / 1000.0;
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

  const speedKms = Math.sqrt(Math.max(0.01, GM_JUPITER_KM3_S2 * (2.0 / rKm - 1.0 / aKm)));
  const altKm = rKm - R_JUPITER_KM;

  const u = (sc.argPeriDeg || 0) * DEG2RAD + nuRad;
  const O = (sc.raanDeg || 0) * DEG2RAD;
  const I = (sc.incDeg || 0) * DEG2RAD;
  const cosU = Math.cos(u), sinU = Math.sin(u);
  const cosO = Math.cos(O), sinO = Math.sin(O);
  const cosI = Math.cos(I), sinI = Math.sin(I);

  const dirX = cosO * cosU - sinO * sinU * cosI;
  const dirY = sinU * sinI;
  const dirZ = sinO * cosU + cosO * sinU * cosI;

  // Smooth C1 cubic periapsis clearance so low perijove passes never z-fight or show step jogs
  const trueJupUnits = rKm / R_JUPITER_KM;
  const _tClr = Math.max(0.0, Math.min(1.0, 1.0 - altKm / 25000.0));
  const clearance = 0.055 * _tClr * _tClr * (3.0 - 2.0 * _tClr);
  const rUnits = trueJupUnits + clearance;

  return {
    x: dirX * rUnits,
    y: dirY * rUnits,
    z: dirZ * rUnits,
    rKm,
    altKm,
    speedKms,
    periodDays: periodSec / 86400.0
  };
}

function isSpacecraftActiveAtTime(sc, simTimeMs) {
  if (!sc.activeFromMs) return true;
  return simTimeMs >= sc.activeFromMs;
}

function createJupiterOrbiter3DMesh(sc) {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a83e, roughness: 0.35, metalness: 0.72, emissive: 0x332200, emissiveIntensity: 0.35 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.25, emissive: 0x1e293b, emissiveIntensity: 0.35 });
  const solarMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.25, metalness: 0.5, emissive: new THREE.Color(sc.colorHex), emissiveIntensity: 0.45 });

  if (sc.id === 'JUNO') {
    // Hexagonal titanium-vault bus + central 2.5m white HGA dish + 3 symmetric solar wings at 120°
    const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.065, 6), goldMat);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.014, 0.02, 14), whiteMat);
    dish.position.y = 0.044;
    g.add(bus, dish);
    for (let k = 0; k < 3; k++) {
      const ang = (k * Math.PI * 2.0) / 3.0;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.008, 0.062), solarMat);
      wing.position.set(Math.cos(ang) * 0.195, 0, Math.sin(ang) * 0.195);
      wing.rotation.y = -ang;
      g.add(wing);
    }
  } else if (sc.id === 'EUROPA_CLIPPER') {
    // Central bus + 3.0m HGA + dual 5-panel solar wings + REASON VHF/HF ice-radar dipole booms
    const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 8), goldMat);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.015, 0.022, 14), whiteMat);
    dish.position.y = 0.072;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.068, 0.008), solarMat);
    wingL.position.x = -0.235;
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.068, 0.008), solarMat);
    wingR.position.x = 0.235;
    const radarBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.34, 5), whiteMat);
    radarBoom.position.set(-0.22, 0, 0);
    radarBoom.rotation.x = Math.PI * 0.5;
    g.add(bus, dish, wingL, wingR, radarBoom);
  } else {
    // JUICE (ESA): Bus + 2.5m HGA + cross-shaped solar wings + 16m RIME radar antenna
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.09, 0.09), goldMat);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.014, 0.02, 14), whiteMat);
    dish.position.y = 0.058;
    const mainWingL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.062, 0.008), solarMat);
    mainWingL.position.x = -0.21;
    const mainWingR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.062, 0.008), solarMat);
    mainWingR.position.x = 0.21;
    const crossWingL = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.20, 0.008), solarMat);
    crossWingL.position.x = -0.21;
    const crossWingR = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.20, 0.008), solarMat);
    crossWingR.position.x = 0.21;
    const rimeBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.40, 5), whiteMat);
    rimeBoom.rotation.x = Math.PI * 0.5;
    g.add(bus, dish, mainWingL, mainWingR, crossWingL, crossWingR, rimeBoom);
  }

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 10, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(sc.colorHex) })
  );
  g.add(beacon);
  g.renderOrder = 66;
  return g;
}

function buildOrbitCurveLine(sc) {
  const pts = [];
  const N = 220;
  for (let i = 0; i <= N; i++) {
    const nu = (i / N) * Math.PI * 2.0;
    const st = propagateJupiterSpacecraft(sc, EPOCH_J2026_MS, nu);
    pts.push(new THREE.Vector3(st.x, st.y, st.z));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: new THREE.Color(sc.colorHex),
    transparent: true,
    opacity: 0.62,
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

function formatAltKm(altKm) {
  if (altKm >= 1000000) return `${(altKm / 1000000).toFixed(2)}M km`;
  if (altKm >= 10000) return `${Math.round(altKm / 1000).toLocaleString()}k km`;
  if (altKm >= 1000) return `${(altKm / 1000).toFixed(1)}k km`;
  return `${Math.round(altKm).toLocaleString()} km`;
}

function renderJupiterSpacecraftCard(sc, st) {
  const card = document.getElementById('selected-card');
  if (!card || !sc || !st) return;
  card.style.display = 'block';
  card.style.borderColor = sc.colorHex || '#38bdf8';

  const linkHtml = sc.url
    ? ` <a href="#" id="btn-open-jupiter-sat-url" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:8px;">[Mission Page ↗]</a>`
    : '';

  document.getElementById('card-name').innerHTML =
    `🛰️ ${sc.name} <span style="color:#4ade80; font-size:10.5px; font-family:monospace;">[${sc.statusBadge}]</span>` + linkHtml;

  document.getElementById('card-details').innerHTML =
    `<b>Jupiter Altitude:</b> <span style="color:#fde047; font-family:monospace; font-weight:800;">${Math.round(st.altKm).toLocaleString()} km (${(st.rKm / R_JUPITER_KM).toFixed(2)} R♃)</span> &bull; ` +
    `<b>Orbital Speed:</b> <span style="color:#a7f3d0; font-family:monospace;">${st.speedKms.toFixed(2)} km/s</span> &bull; ` +
    `<b>Period:</b> <span style="color:#7dd3fc; font-family:monospace;">${st.periodDays.toFixed(1)} days</span><br/>` +
    `<b>Agency &amp; Timeline:</b> <span style="color:#f8fafc; font-weight:700;">${sc.agency}</span> &bull; <span style="color:#cbd5e1; font-family:monospace;">${sc.launchDate}</span><br/>` +
    `<b>Orbit Regime:</b> <span style="color:#67e8f9;">${sc.orbitSummary}</span><br/>` +
    `<b>Spacecraft Bus:</b> <span style="color:#fde68a; font-family:monospace;">${sc.massSpec}</span><br/>` +
    `<b>Comms:</b> <span style="color:#cbd5e1; font-family:monospace;">${sc.frequencies.join(' • ')}</span><br/>` +
    `<b>Science Payload:</b> <span style="color:#cbd5e1;">${sc.instruments}</span>`;

  document.getElementById('btn-open-jupiter-sat-url')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openExternalUrl === 'function') {
      window.globeDesktopAPI.openExternalUrl(sc.url);
    } else {
      window.open(sc.url, '_blank', 'noopener');
    }
  });
}

export function initJupiterSpacecraftEngine({ scene, camera, renderer }) {
  if (window.__JUPITER_SPACECRAFT_INIT || !scene || !camera || !renderer) return;
  window.__JUPITER_SPACECRAFT_INIT = true;

  let overlayCanvas = document.getElementById('jupiter-spacecraft-canvas');
  if (!overlayCanvas) {
    overlayCanvas = document.createElement('canvas');
    overlayCanvas.id = 'jupiter-spacecraft-canvas';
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
  scRootGroup.name = 'JupiterSpacecraftSystemRev1248';
  scRootGroup.visible = false;
  let attachedParent = null;
  let cachedJupiterGroup = null;

  for (const sc of JUPITER_SPACECRAFT) {
    sc._orbitLine = buildOrbitCurveLine(sc);
    sc._mesh = createJupiterOrbiter3DMesh(sc);
    sc._mesh.userData.isSpacecraft = true;
    sc._mesh.userData.spacecraftObj = sc;
    sc._mesh.name = sc.callSign;
    scRootGroup.add(sc._orbitLine, sc._mesh);
  }

  function findJupiterSpaceGroup() {
    if (cachedJupiterGroup && cachedJupiterGroup.parent) return cachedJupiterGroup;
    let found = null;
    scene.traverse((obj) => {
      if (found) return;
      if (obj && obj.isGroup && (obj.userData?.__spaceBodyId === 'jupiter' || obj.name === 'jupiter')) {
        found = obj;
      }
    });
    cachedJupiterGroup = found;
    return found;
  }

  function measureJupiterSceneRadius(jGroup) {
    if (!jGroup) return 1.0;
    let bestR = jGroup.scale.x || 1.0;
    jGroup.updateWorldMatrix(true, false);
    for (let i = 0; i < jGroup.children.length; i++) {
      const ch = jGroup.children[i];
      if (!ch || !ch.isMesh || !ch.geometry || ch.geometry.type !== 'SphereGeometry') continue;
      if (!ch.geometry.boundingSphere) ch.geometry.computeBoundingSphere();
      if (ch.geometry.boundingSphere) {
        const ws = new THREE.Vector3();
        ch.getWorldScale(ws);
        const r = ch.geometry.boundingSphere.radius * Math.max(Math.abs(ws.x), Math.abs(ws.y), Math.abs(ws.z));
        if (r > 0.001) {
          bestR = r;
          break;
        }
      }
    }
    return Math.max(0.001, bestR);
  }

  let hoveredSc = null;
  let selectedSc = null;
  let downX = 0;
  let downY = 0;
  const tmpWorld = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();
  const tmpToSat = new THREE.Vector3();
  const tmpToJup = new THREE.Vector3();

  window.addEventListener('pointerdown', (e) => {
    downX = e.clientX;
    downY = e.clientY;
  }, true);

  window.addEventListener('pointermove', (e) => {
    if (document.body?.dataset?.uiContext !== 'JUPITER') {
      hoveredSc = null;
      return;
    }
    let hit = null;
    for (const sc of JUPITER_SPACECRAFT) {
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
        `<span style="color:#a7f3d0; font-family:monospace;">${formatAltKm(st.altKm)} alt • ${st.speedKms.toFixed(2)} km/s • ${st.periodDays.toFixed(1)}d</span><br/>` +
        `${hit.orbitSummary}<br/><i style="color:#94a3b8;">Click for telemetry • Double-click to zoom in</i></div>`;
      renderer.domElement.style.cursor = 'pointer';
    }
  });

  window.addEventListener('click', (e) => {
    if (document.body?.dataset?.uiContext !== 'JUPITER') return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    if (hoveredSc && hoveredSc._lastState) {
      selectedSc = hoveredSc;
      renderJupiterSpacecraftCard(selectedSc, selectedSc._lastState);
    } else if (e.target === renderer.domElement) {
      selectedSc = null;
    }
  });

  const prevRender = renderer.render.bind(renderer);
  let lastOverlayCleared = false;

  renderer.render = function renderWithJupiterSpacecraft(scn, cam) {
    const isJupCtx = document.body?.dataset?.uiContext === 'JUPITER';
    const jGroup = isJupCtx ? findJupiterSpaceGroup() : null;
    const simTimeMs = getSimTimeMsFallback();
    let rJupScene = 1.0;

    if (isJupCtx && jGroup && jGroup.parent) {
      if (attachedParent !== jGroup.parent) {
        if (attachedParent) attachedParent.remove(scRootGroup);
        jGroup.parent.add(scRootGroup);
        attachedParent = jGroup.parent;
      }

      rJupScene = measureJupiterSceneRadius(jGroup);
      scRootGroup.visible = true;
      scRootGroup.position.copy(jGroup.position);
      scRootGroup.scale.setScalar(rJupScene);
      scRootGroup.updateMatrixWorld(true);

      const showOrbits = areOrbitsEnabled();
      const camDistJupRadii = cam.position.distanceTo(jGroup.position) / rJupScene;
      const meshScale = THREE.MathUtils.clamp(camDistJupRadii * 0.045, 0.22, 8.0);

      const activeNames = [];
      for (const sc of JUPITER_SPACECRAFT) {
        const vis = isSpacecraftActiveAtTime(sc, simTimeMs);
        sc._activeNow = vis;
        if (!vis) {
          sc._orbitLine.visible = false;
          sc._mesh.visible = false;
          continue;
        }
        const st = propagateJupiterSpacecraft(sc, simTimeMs, null);
        sc._lastState = st;
        sc._orbitLine.visible = showOrbits;
        sc._mesh.visible = true;
        sc._mesh.position.set(st.x, st.y, st.z);
        sc._mesh.scale.setScalar(meshScale);
        if (sc.id === 'JUNO') {
          sc._mesh.rotation.set(0.18, (Date.now() * 0.00021) % (Math.PI * 2), 0); // 2 rpm spin-stabilized
        } else {
          sc._mesh.lookAt(jGroup.position);
        }
        activeNames.push(`${sc.callSign} (${formatAltKm(st.altKm)})`);
      }

      window.__JUPITER_SPACECRAFT_DIAG = {
        rev: '12.48',
        simTimeIso: new Date(simTimeMs).toISOString(),
        rJupScene: Number(rJupScene.toFixed(4)),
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
    if (!isJupCtx || !jGroup) {
      if (!lastOverlayCleared) {
        octx.clearRect(0, 0, w, h);
        lastOverlayCleared = true;
      }
      return res;
    }

    lastOverlayCleared = false;
    octx.clearRect(0, 0, w, h);

    const showLabels = areLabelsEnabled();
    const jWorldPos = jGroup.position;
    const distCamToJup = cam.position.distanceTo(jWorldPos);
    const placed = [];

    octx.save();
    octx.font = '800 9.6px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    octx.textBaseline = 'middle';

    // Top-center Jupiter Fleet Banner showing live vs 2030/2031 time-gated arrivals
    const clipperLive = simTimeMs >= CLIPPER_JOI_MS;
    const juiceLive = simTimeMs >= JUICE_JOI_MS;
    const hdrTxt = clipperLive && juiceLive
      ? '🛰️ JUPITER FLEET (2031+): JUNO • EUROPA CLIPPER • JUICE ALL ACTIVE AT JUPITER'
      : clipperLive
        ? '🛰️ JUPITER FLEET (2030): JUNO & EUROPA CLIPPER ACTIVE • JUICE ARRIVES JUL 2031'
        : '🛰️ JUPITER FLEET: JUNO LIVE • EUROPA CLIPPER (APR 2030) & JUICE (JUL 2031) — CLICK 2031 / 2036';
    const hw = octx.measureText(hdrTxt).width;
    const hx = Math.max(14, (w - hw) * 0.5 - 10);
    octx.fillStyle = 'rgba(8, 13, 26, 0.90)';
    octx.strokeStyle = '#38bdf8';
    octx.lineWidth = 1.3;
    drawRoundedPill(octx, hx, 50, hw + 20, 20, 6);
    octx.fillStyle = '#bae6fd';
    octx.fillText(hdrTxt, hx + 10, 60);

    for (const sc of JUPITER_SPACECRAFT) {
      sc._visible2D = false;
      if (!sc._activeNow || !sc._lastState) continue;

      const st = sc._lastState;
      tmpWorld.set(
        jWorldPos.x + st.x * rJupScene,
        jWorldPos.y + st.y * rJupScene,
        jWorldPos.z + st.z * rJupScene
      );

      // Solid-Jupiter horizon occlusion check
      tmpToSat.subVectors(tmpWorld, cam.position);
      const distCamToSat = tmpToSat.length();
      if (distCamToSat > distCamToJup) {
        tmpToJup.subVectors(jWorldPos, cam.position);
        const projRay = tmpToJup.dot(tmpToSat) / Math.max(1e-5, distCamToSat);
        if (projRay > 0) {
          const perpSq = Math.max(0, distCamToJup * distCamToJup - projRay * projRay);
          if (perpSq < (rJupScene * 0.97) * (rJupScene * 0.97)) continue;
        }
      }

      tmpProj.copy(tmpWorld).project(cam);
      if (tmpProj.z < -1.0 || tmpProj.z > 1.0) continue;
      const sx = (tmpProj.x * 0.5 + 0.5) * w;
      const sy = (-tmpProj.y * 0.5 + 0.5) * h;
      if (sx < 14 || sx > w - 14 || sy < 72 || sy > h - 22) continue;

      sc._sx = sx;
      sc._sy = sy;
      sc._visible2D = true;

      const isHov = hoveredSc === sc || selectedSc === sc;

      octx.beginPath();
      octx.arc(sx, sy, isHov ? 7.5 : 5.2, 0, Math.PI * 2);
      octx.strokeStyle = isHov ? '#ffffff' : sc.colorHex;
      octx.lineWidth = isHov ? 2.0 : 1.4;
      octx.stroke();

      octx.beginPath();
      octx.arc(sx, sy, 2.5, 0, Math.PI * 2);
      octx.fillStyle = sc.colorHex;
      octx.fill();

      if (!showLabels && !isHov) {
        sc._box = null;
        continue;
      }

      const tagText = `🛰️ ${sc.callSign} • ${formatAltKm(st.altKm)} • ${st.speedKms.toFixed(1)} km/s`;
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

  setInterval(() => {
    if (selectedSc && selectedSc._lastState && document.body?.dataset?.uiContext === 'JUPITER') {
      renderJupiterSpacecraftCard(selectedSc, selectedSc._lastState);
    }
  }, 1000);

  console.log('[JUPITER SPACECRAFT REV 12.48] Juno (live) + Europa Clipper (2030+) & JUICE (2031+) engine wired.');
}
