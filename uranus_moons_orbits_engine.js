/**
 * @file uranus_moons_orbits_engine.js
 * @module UranusMoonsOrbitsEngine
 * @description
 * Complete 29-Moon Uranian 3D Keplerian Satellite System (`97.77°` Axial Obliquity).
 *
 * Responsibilities:
 * 1. Propagates all 29 confirmed moons of Uranus (14 inner regular incl. `S/2025 U 1`, 5 major
 *    equatorial moons, and 10 outer irregular prograde/retrograde moons incl. `S/2023 U 1`)
 *    with interactive orbit filtering (`#btn-space-uranus-moons`).
 */

import * as THREE from './node_modules/three/build/three.module.js';

const R_URANUS_KM = 25362.0;
const DEG2RAD = Math.PI / 180.0;
const URANUS_OBLIQUITY_RAD = 97.77 * DEG2RAD;

const URANUS_MOONS_29 = [
  // 14 Inner Regular Moons (Equatorial, Cyan)
  { id: 'cordelia',  name: 'Cordelia',   group: 'inner', aKm: 49751,    e: 0.0003, incDeg: 0.08,   periodDays: 0.3350,   raanDeg: 10,  argPeriDeg: 20,  m0Deg: 15,  color: '#38bdf8' },
  { id: 'ophelia',   name: 'Ophelia',    group: 'inner', aKm: 53764,    e: 0.0099, incDeg: 0.10,   periodDays: 0.3764,   raanDeg: 35,  argPeriDeg: 50,  m0Deg: 45,  color: '#38bdf8' },
  { id: 's2025u1',   name: 'S/2025 U 1', group: 'inner', aKm: 57844,    e: 0.0390, incDeg: 4.00,   periodDays: 0.4021,   raanDeg: 71,  argPeriDeg: 314, m0Deg: 276, color: '#fde047' },
  { id: 'bianca',    name: 'Bianca',     group: 'inner', aKm: 59165,    e: 0.0009, incDeg: 0.19,   periodDays: 0.4346,   raanDeg: 95,  argPeriDeg: 85,  m0Deg: 110, color: '#38bdf8' },
  { id: 'cressida',  name: 'Cressida',   group: 'inner', aKm: 61766,    e: 0.0004, incDeg: 0.01,   periodDays: 0.4636,   raanDeg: 120, argPeriDeg: 115, m0Deg: 140, color: '#38bdf8' },
  { id: 'desdemona', name: 'Desdemona',  group: 'inner', aKm: 62658,    e: 0.0001, incDeg: 0.11,   periodDays: 0.4737,   raanDeg: 145, argPeriDeg: 140, m0Deg: 175, color: '#38bdf8' },
  { id: 'juliet',    name: 'Juliet',     group: 'inner', aKm: 64360,    e: 0.0007, incDeg: 0.07,   periodDays: 0.4931,   raanDeg: 170, argPeriDeg: 165, m0Deg: 205, color: '#38bdf8' },
  { id: 'portia',    name: 'Portia',     group: 'inner', aKm: 66097,    e: 0.0001, incDeg: 0.06,   periodDays: 0.5132,   raanDeg: 195, argPeriDeg: 190, m0Deg: 235, color: '#7dd3fc' },
  { id: 'rosalind',  name: 'Rosalind',   group: 'inner', aKm: 69927,    e: 0.0001, incDeg: 0.28,   periodDays: 0.5585,   raanDeg: 220, argPeriDeg: 215, m0Deg: 265, color: '#7dd3fc' },
  { id: 'cupid',     name: 'Cupid',      group: 'inner', aKm: 74392,    e: 0.0013, incDeg: 0.10,   periodDays: 0.6132,   raanDeg: 245, argPeriDeg: 240, m0Deg: 295, color: '#7dd3fc' },
  { id: 'belinda',   name: 'Belinda',    group: 'inner', aKm: 75255,    e: 0.0001, incDeg: 0.03,   periodDays: 0.6235,   raanDeg: 270, argPeriDeg: 265, m0Deg: 325, color: '#7dd3fc' },
  { id: 'perdita',   name: 'Perdita',    group: 'inner', aKm: 76417,    e: 0.0033, incDeg: 0.47,   periodDays: 0.6380,   raanDeg: 295, argPeriDeg: 290, m0Deg: 20,  color: '#7dd3fc' },
  { id: 'puck',      name: 'Puck',       group: 'inner', aKm: 86004,    e: 0.0001, incDeg: 0.32,   periodDays: 0.7618,   raanDeg: 320, argPeriDeg: 315, m0Deg: 65,  color: '#bae6fd' },
  { id: 'mab',       name: 'Mab',        group: 'inner', aKm: 97736,    e: 0.0025, incDeg: 0.13,   periodDays: 0.9230,   raanDeg: 345, argPeriDeg: 340, m0Deg: 130, color: '#bae6fd' },
  // 5 Major Moons (Equatorial, Pink/Violet)
  { id: 'miranda',   name: 'Miranda',    group: 'major', aKm: 129390,   e: 0.0013, incDeg: 4.23,   periodDays: 1.4135,   raanDeg: 326, argPeriDeg: 68,  m0Deg: 311, color: '#f472b6' },
  { id: 'ariel',     name: 'Ariel',      group: 'major', aKm: 191020,   e: 0.0012, incDeg: 0.26,   periodDays: 2.5204,   raanDeg: 22,  argPeriDeg: 115, m0Deg: 156, color: '#e879f9' },
  { id: 'umbriel',   name: 'Umbriel',    group: 'major', aKm: 266300,   e: 0.0039, incDeg: 0.13,   periodDays: 4.1442,   raanDeg: 33,  argPeriDeg: 84,  m0Deg: 12,  color: '#c084fc' },
  { id: 'titania',   name: 'Titania',    group: 'major', aKm: 435910,   e: 0.0011, incDeg: 0.34,   periodDays: 8.7059,   raanDeg: 99,  argPeriDeg: 284, m0Deg: 24,  color: '#a78bfa' },
  { id: 'oberon',    name: 'Oberon',     group: 'major', aKm: 583520,   e: 0.0014, incDeg: 0.06,   periodDays: 13.4632,  raanDeg: 279, argPeriDeg: 104, m0Deg: 283, color: '#818cf8' },
  // 10 Outer Irregular Moons (Ecliptic 3D, Green=Prograde / Orange=Retrograde)
  { id: 'francisco', name: 'Francisco',  group: 'irreg', aKm: 4276000,  e: 0.1459, incDeg: 145.2,  periodDays: -266.56,  raanDeg: 280, argPeriDeg: 45,  m0Deg: 30,  color: '#fb923c' },
  { id: 'caliban',   name: 'Caliban',    group: 'irreg', aKm: 7231000,  e: 0.1588, incDeg: 140.9,  periodDays: -579.73,  raanDeg: 164, argPeriDeg: 335, m0Deg: 105, color: '#fb923c' },
  { id: 's2023u1',   name: 'S/2023 U 1', group: 'irreg', aKm: 7976600,  e: 0.2500, incDeg: 143.9,  periodDays: -680.0,   raanDeg: 215, argPeriDeg: 190, m0Deg: 220, color: '#fde047' },
  { id: 'stephano',  name: 'Stephano',   group: 'irreg', aKm: 8004000,  e: 0.2292, incDeg: 144.1,  periodDays: -677.37,  raanDeg: 190, argPeriDeg: 25,  m0Deg: 180, color: '#fb923c' },
  { id: 'trinculo',  name: 'Trinculo',   group: 'irreg', aKm: 8504000,  e: 0.2200, incDeg: 167.0,  periodDays: -749.24,  raanDeg: 245, argPeriDeg: 140, m0Deg: 290, color: '#fb923c' },
  { id: 'sycorax',   name: 'Sycorax',    group: 'irreg', aKm: 12179000, e: 0.5224, incDeg: 159.4,  periodDays: -1288.3,  raanDeg: 256, argPeriDeg: 18,  m0Deg: 60,  color: '#f97316' },
  { id: 'margaret',  name: 'Margaret',   group: 'irreg', aKm: 14345000, e: 0.6608, incDeg: 56.6,   periodDays: 1687.01,  raanDeg: 126, argPeriDeg: 350, m0Deg: 150, color: '#4ade80' },
  { id: 'prospero',  name: 'Prospero',   group: 'irreg', aKm: 16256000, e: 0.4448, incDeg: 152.0,  periodDays: -1978.3,  raanDeg: 319, argPeriDeg: 175, m0Deg: 210, color: '#f97316' },
  { id: 'setebos',   name: 'Setebos',    group: 'irreg', aKm: 17418000, e: 0.5914, incDeg: 158.2,  periodDays: -2225.2,  raanDeg: 251, argPeriDeg: 4,   m0Deg: 315, color: '#f97316' },
  { id: 'ferdinand', name: 'Ferdinand',  group: 'irreg', aKm: 20901000, e: 0.3682, incDeg: 169.8,  periodDays: -2887.2,  raanDeg: 183, argPeriDeg: 274, m0Deg: 85,  color: '#f97316' },
];

const FILTER_MODES = [
  { id: 'all',     label: 'All (29)' },
  { id: 'major',   label: 'Major (5)' },
  { id: 'regular', label: 'Inner+Major (19)' },
  { id: 'irreg',   label: 'Irregular (10)' },
  { id: 'off',     label: 'Off' },
];

function solveKepler(M, e) {
  let E = M;
  for (let i = 0; i < 6; i++) E -= (E - e * Math.sin(E) - M) / (1.0 - e * Math.cos(E));
  return E;
}

function keplerPosUranusRadii(m, nuRad) {
  const aR = m.aKm / R_URANUS_KM;
  const rR = (aR * (1.0 - m.e * m.e)) / (1.0 + m.e * Math.cos(nuRad));
  const u = m.argPeriDeg * DEG2RAD + nuRad;
  const O = m.raanDeg * DEG2RAD;
  const I = m.incDeg * DEG2RAD;
  const cosU = Math.cos(u), sinU = Math.sin(u);
  const cosO = Math.cos(O), sinO = Math.sin(O);
  const cosI = Math.cos(I), sinI = Math.sin(I);
  return {
    x: rR * (cosO * cosU - sinO * sinU * cosI),
    y: rR * (sinU * sinI),
    z: rR * (sinO * cosU + cosO * sinU * cosI),
  };
}

function propagateMoonNu(m, simMs) {
  const dtDays = (simMs - 1767225600000) / 86400000.0;
  const dir = m.periodDays < 0 ? -1.0 : 1.0;
  const P = Math.abs(m.periodDays);
  const M0 = m.m0Deg * DEG2RAD;
  const M = (((M0 + dir * (2.0 * Math.PI / P) * dtDays) % (2.0 * Math.PI)) + 2.0 * Math.PI) % (2.0 * Math.PI);
  const E = solveKepler(M, m.e);
  return 2.0 * Math.atan2(Math.sqrt(1.0 + m.e) * Math.sin(E * 0.5), Math.sqrt(1.0 - m.e) * Math.cos(E * 0.5));
}

function passesFilter(m, fid) {
  if (fid === 'off') return false;
  if (fid === 'all') return true;
  if (fid === 'major') return m.group === 'major';
  if (fid === 'regular') return m.group === 'inner' || m.group === 'major';
  if (fid === 'irreg') return m.group === 'irreg';
  return true;
}

export function initUranusMoonsOrbitsEngine({ scene, camera, renderer, labelsCtx, labelsCanvas }) {
  if (window.__URANUS_MOONS_ORBITS_INIT || !scene || !camera || !renderer) return;
  window.__URANUS_MOONS_ORBITS_INIT = true;

  let filterIdx = 0;
  let uranusMesh = null;
  const rootGroup = new THREE.Group();
  rootGroup.name = 'UranusAll29MoonsOrbitsGroup';
  rootGroup.visible = false;
  scene.add(rootGroup);

  // Regular moons (14 inner + 5 major) orbit in Uranus's 97.77° tilted equatorial plane
  const regularGroup = new THREE.Group();
  regularGroup.rotation.z = URANUS_OBLIQUITY_RAD;
  rootGroup.add(regularGroup);

  // Outer irregular moons orbit in ecliptic 3D space
  const irregGroup = new THREE.Group();
  rootGroup.add(irregGroup);

  const items = [];
  const SEGMENTS = 128;
  const dotGeo = new THREE.SphereGeometry(0.14, 10, 10);

  for (const m of URANUS_MOONS_29) {
    const pts = [];
    for (let s = 0; s <= SEGMENTS; s++) {
      const p = keplerPosUranusRadii(m, (s / SEGMENTS) * Math.PI * 2.0);
      pts.push(new THREE.Vector3(p.x, p.y, p.z));
    }
    const lineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(m.color),
      transparent: true,
      opacity: m.group === 'major' ? 0.80 : m.group === 'inner' ? 0.55 : 0.45,
      depthWrite: false,
    });
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat);
    line.frustumCulled = false; line.renderOrder = 40;

    const dot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(m.color) }));
    dot.frustumCulled = false; dot.renderOrder = 45;

    const parent = m.group === 'irreg' ? irregGroup : regularGroup;
    parent.add(line);
    parent.add(dot);
    items.push({ moon: m, line, dot, parent, worldPos: new THREE.Vector3() });
  }

  window.__URANUS_MOONS_REGISTRY = items.map((it) => ({
    id: it.moon.id,
    name: it.moon.name,
    parent: 'uranus',
    group: it.moon.group,
    color: it.moon.color,
    mesh: it.dot,
    getWorldPos: () => it.worldPos,
  }));

  function findUranusMesh() {
    if (uranusMesh && uranusMesh.parent) return uranusMesh;
    let found = null;
    scene.traverse((obj) => {
      if (found) return;
      const ud = obj.userData || {};
      const id = String(ud.bodyId || ud.__spaceBodyId || ud.id || ud.body?.id || obj.name || '').toLowerCase();
      if (id === 'uranus' || id === 'body_uranus' || id === 'space_uranus') {
        if (obj.isMesh && obj.geometry?.type === 'SphereGeometry') found = obj;
        else obj.traverse((ch) => { if (!found && ch.isMesh && ch.geometry?.type === 'SphereGeometry') found = ch; });
      }
    });
    uranusMesh = found;
    return uranusMesh;
  }

  const btn = document.getElementById('btn-space-uranus-moons');
  if (btn) {
    btn.addEventListener('click', () => {
      filterIdx = (filterIdx + 1) % FILTER_MODES.length;
      const f = FILTER_MODES[filterIdx];
      btn.textContent = `🌕 Moons: ${f.label}`;
      btn.classList.toggle('active', f.id !== 'off');
    });
  }

  const _uWorld = new THREE.Vector3();
  const _uScale = new THREE.Vector3();
  const _proj = new THREE.Vector3();

  function isUranusView() {
    const fid = String(window.__SPACE_NAV?.getFocusId?.() || '').toLowerCase();
    return fid === 'uranus' || URANUS_MOONS_29.some((m) => m.id === fid);
  }

  const prevRender = renderer.render.bind(renderer);
  renderer.render = function renderWithUranusMoonsOrbits(scn, cam) {
    const activeView = isUranusView();
    const b = document.getElementById('btn-space-uranus-moons');
    if (b) b.style.display = activeView ? 'inline-block' : 'none';

    const orbitsBtn = document.getElementById('btn-space-orbits');
    const orbitsEnabled = !orbitsBtn || orbitsBtn.classList.contains('active');
    const filterId = FILTER_MODES[filterIdx].id;

    if (!activeView || !orbitsEnabled || filterId === 'off') {
      rootGroup.visible = false;
      return prevRender(scn, cam);
    }

    const uMesh = findUranusMesh();
    if (!uMesh) { rootGroup.visible = false; return prevRender(scn, cam); }

    uMesh.updateWorldMatrix(true, false);
    uMesh.getWorldPosition(_uWorld);
    uMesh.getWorldScale(_uScale);
    if (!uMesh.geometry.boundingSphere) uMesh.geometry.computeBoundingSphere();
    const baseR = uMesh.geometry.boundingSphere ? uMesh.geometry.boundingSphere.radius : 1.0;
    const uRadiusUnits = Math.max(1e-4, baseR * Math.max(_uScale.x, _uScale.y, _uScale.z));

    rootGroup.visible = true;
    rootGroup.position.copy(_uWorld);
    rootGroup.scale.setScalar(uRadiusUnits);
    rootGroup.updateMatrixWorld(true);

    const simMs = window.__SPACE_NAV?.getState?.()?.simTimeMs || Date.now();
    const camDistUR = cam.position.distanceTo(_uWorld) / uRadiusUnits;
    const dotScale = THREE.MathUtils.clamp(camDistUR * 0.018, 0.25, 110.0);

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const show = passesFilter(it.moon, filterId);
      it.line.visible = show;
      it.dot.visible = show;
      if (!show) continue;

      const p = keplerPosUranusRadii(it.moon, propagateMoonNu(it.moon, simMs));
      it.dot.position.set(p.x, p.y, p.z);
      it.dot.scale.setScalar(dotScale);
      it.dot.getWorldPosition(it.worldPos);
    }

    const res = prevRender(scn, cam);

    if (window.__GLOBAL_LABELS_ENABLED !== false && labelsCtx && labelsCanvas) {
      const w = window.innerWidth, h = window.innerHeight;
      labelsCtx.save();
      labelsCtx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      labelsCtx.textBaseline = 'middle';
      const placed = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (!it.dot.visible) continue;
        _proj.copy(it.worldPos).project(cam);
        if (_proj.z < -1.0 || _proj.z > 1.0) continue;
        const sx = (_proj.x * 0.5 + 0.5) * w;
        const sy = (-_proj.y * 0.5 + 0.5) * h;
        if (sx < 20 || sx > w - 80 || sy < 52 || sy > h - 30) continue;
        let overlap = false;
        for (let j = 0; j < placed.length; j++) {
          if (Math.hypot(sx - placed[j].x, sy - placed[j].y) < 24) { overlap = true; break; }
        }
        if (overlap) continue;
        placed.push({ x: sx, y: sy });
        const tw = labelsCtx.measureText(it.moon.name).width;
        labelsCtx.fillStyle = 'rgba(8, 13, 26, 0.78)';
        labelsCtx.fillRect(sx + 6, sy - 7, tw + 6, 14);
        labelsCtx.fillStyle = it.moon.color;
        labelsCtx.fillText(it.moon.name, sx + 9, sy);
      }
      labelsCtx.restore();
    }

    return res;
  };
}
