/**
 * @file neptune_moons_orbits_engine.js
 * @module NeptuneMoonsOrbitsEngine
 * @description
 * Complete 16-Moon Neptunian 3D Keplerian Satellite System (`IAU / JPL SSD Catalog`).
 *
 * Responsibilities:
 * 1. Propagates all 16 confirmed moons of Neptune (7 inner regular, retrograde Triton, 4 outer
 *    prograde irregular incl. `S/2002 N 5`, and 4 outer retrograde irregular incl. `S/2021 N 1`)
 *    with interactive orbit filtering (`#btn-space-neptune-moons`).
 */

import * as THREE from './node_modules/three/build/three.module.js';

const R_NEPTUNE_KM = 24622.0;
const DEG2RAD = Math.PI / 180.0;

// All 16 confirmed Neptunian moons (JPL SSD / IAU 2026 orbital elements)
const NEPTUNE_MOONS_16 = [
  // Inner Regular (7) — Prograde, near-equatorial
  { id: 'naiad',      name: 'Naiad',      group: 'inner',      aKm: 48224,    e: 0.0047, incDeg: 4.69,   periodDays: 0.2944,   raanDeg: 18,  argPeriDeg: 40,  m0Deg: 15,  color: '#38bdf8' },
  { id: 'thalassa',   name: 'Thalassa',   group: 'inner',      aKm: 50074,    e: 0.0018, incDeg: 0.14,   periodDays: 0.3115,   raanDeg: 72,  argPeriDeg: 110, m0Deg: 85,  color: '#38bdf8' },
  { id: 'despina',    name: 'Despina',    group: 'inner',      aKm: 52526,    e: 0.0004, incDeg: 0.06,   periodDays: 0.3347,   raanDeg: 125, argPeriDeg: 20,  m0Deg: 160, color: '#38bdf8' },
  { id: 'galatea',    name: 'Galatea',    group: 'inner',      aKm: 61953,    e: 0.0001, incDeg: 0.03,   periodDays: 0.4287,   raanDeg: 195, argPeriDeg: 80,  m0Deg: 230, color: '#38bdf8' },
  { id: 'larissa',    name: 'Larissa',    group: 'inner',      aKm: 73548,    e: 0.0012, incDeg: 0.20,   periodDays: 0.5547,   raanDeg: 250, argPeriDeg: 145, m0Deg: 300, color: '#7dd3fc' },
  { id: 'hippocamp',  name: 'Hippocamp',  group: 'inner',      aKm: 105283,   e: 0.0005, incDeg: 0.06,   periodDays: 0.9362,   raanDeg: 310, argPeriDeg: 210, m0Deg: 45,  color: '#7dd3fc' },
  { id: 'proteus',    name: 'Proteus',    group: 'inner',      aKm: 117646,   e: 0.0005, incDeg: 0.08,   periodDays: 1.1223,   raanDeg: 42,  argPeriDeg: 290, m0Deg: 130, color: '#bae6fd' },
  // Major Retrograde Moon (1)
  { id: 'triton',     name: 'Triton',     group: 'triton',     aKm: 354759,   e: 0.00002,incDeg: 156.87, periodDays: -5.8769,  raanDeg: 177, argPeriDeg: 220, m0Deg: 210, color: '#f472b6' },
  // Outer Irregular Prograde (4)
  { id: 'nereid',     name: 'Nereid',     group: 'prograde',   aKm: 5513818,  e: 0.7507, incDeg: 7.09,   periodDays: 360.136,  raanDeg: 326, argPeriDeg: 290, m0Deg: 35,  color: '#4ade80' },
  { id: 's2002n5',    name: 'S/2002 N 5', group: 'prograde',   aKm: 23365000, e: 0.5480, incDeg: 42.10,  periodDays: 3141.0,   raanDeg: 64,  argPeriDeg: 112, m0Deg: 120, color: '#4ade80' },
  { id: 'sao',        name: 'Sao',        group: 'prograde',   aKm: 22228000, e: 0.2960, incDeg: 49.91,  periodDays: 2912.7,   raanDeg: 148, argPeriDeg: 205, m0Deg: 245, color: '#34d399' },
  { id: 'laomedeia',  name: 'Laomedeia',  group: 'prograde',   aKm: 23567000, e: 0.4240, incDeg: 34.05,  periodDays: 3171.3,   raanDeg: 232, argPeriDeg: 74,  m0Deg: 310, color: '#34d399' },
  // Outer Irregular Retrograde (4)
  { id: 'halimede',   name: 'Halimede',   group: 'retrograde', aKm: 16611000, e: 0.2646, incDeg: 112.71, periodDays: -1879.1,  raanDeg: 115, argPeriDeg: 185, m0Deg: 60,  color: '#fb923c' },
  { id: 'psamathe',   name: 'Psamathe',   group: 'retrograde', aKm: 48096000, e: 0.3809, incDeg: 126.31, periodDays: -9074.3,  raanDeg: 295, argPeriDeg: 44,  m0Deg: 175, color: '#fb923c' },
  { id: 'neso',       name: 'Neso',       group: 'retrograde', aKm: 49285000, e: 0.5714, incDeg: 136.44, periodDays: -9740.7,  raanDeg: 48,  argPeriDeg: 262, m0Deg: 280, color: '#f97316' },
  { id: 's2021n1',    name: 'S/2021 N 1', group: 'retrograde', aKm: 50623000, e: 0.4410, incDeg: 134.50, periodDays: -10017.9, raanDeg: 210, argPeriDeg: 138, m0Deg: 10,  color: '#f97316' },
];

const FILTER_MODES = [
  { id: 'all',        label: 'All (16)' },
  { id: 'major',      label: 'Inner+Triton (8)' },
  { id: 'prograde',   label: 'Prograde (11)' },
  { id: 'retrograde', label: 'Retrograde (5)' },
  { id: 'off',        label: 'Off' },
];

function solveKepler(M, e) {
  let E = M;
  for (let i = 0; i < 6; i++) {
    E -= (E - e * Math.sin(E) - M) / (1.0 - e * Math.cos(E));
  }
  return E;
}

// Compute 3D offset in Neptune-radii units (multiply by Neptune's live scene radius)
function keplerPosNeptuneRadii(m, nuRad) {
  const aR = m.aKm / R_NEPTUNE_KM;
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
  const dtDays = (simMs - 1767225600000) / 86400000.0; // Epoch 2026-01-01
  const dir = m.periodDays < 0 ? -1.0 : 1.0;
  const P = Math.abs(m.periodDays);
  const M0 = m.m0Deg * DEG2RAD;
  const M = (((M0 + dir * (2.0 * Math.PI / P) * dtDays) % (2.0 * Math.PI)) + 2.0 * Math.PI) % (2.0 * Math.PI);
  const E = solveKepler(M, m.e);
  return 2.0 * Math.atan2(Math.sqrt(1.0 + m.e) * Math.sin(E * 0.5), Math.sqrt(1.0 - m.e) * Math.cos(E * 0.5));
}

function passesFilter(m, filterId) {
  if (filterId === 'off') return false;
  if (filterId === 'all') return true;
  if (filterId === 'major') return m.group === 'inner' || m.group === 'triton';
  if (filterId === 'prograde') return m.group === 'inner' || m.group === 'prograde';
  if (filterId === 'retrograde') return m.group === 'triton' || m.group === 'retrograde';
  return true;
}

export function initNeptuneMoonsOrbitsEngine({ scene, camera, renderer, labelsCtx, labelsCanvas }) {
  if (window.__NEPTUNE_MOONS_ORBITS_INIT || !scene || !camera || !renderer) return;
  window.__NEPTUNE_MOONS_ORBITS_INIT = true;

  let filterIdx = 0;
  let neptuneMesh = null;
  const rootGroup = new THREE.Group();
  rootGroup.name = 'NeptuneAll16MoonsOrbitsGroup';
  rootGroup.visible = false;
  scene.add(rootGroup);

  const items = [];
  const SEGMENTS = 144;
  const dotGeo = new THREE.SphereGeometry(0.14, 10, 10);

  for (const m of NEPTUNE_MOONS_16) {
    const pts = [];
    for (let s = 0; s <= SEGMENTS; s++) {
      const nu = (s / SEGMENTS) * Math.PI * 2.0;
      const p = keplerPosNeptuneRadii(m, nu);
      pts.push(new THREE.Vector3(p.x, p.y, p.z));
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const lineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(m.color),
      transparent: true,
      opacity: m.group === 'triton' ? 0.85 : m.group === 'inner' ? 0.62 : 0.48,
      depthWrite: false,
    });
    const line = new THREE.Line(lineGeo, lineMat);
    line.frustumCulled = false;
    line.renderOrder = 40;
    rootGroup.add(line);

    const dotMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(m.color) });
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.frustumCulled = false;
    dot.renderOrder = 45;
    rootGroup.add(dot);

    items.push({ moon: m, line, dot, worldPos: new THREE.Vector3() });
  }

  window.__NEPTUNE_MOONS_REGISTRY = items.map((it) => ({
    id: it.moon.id,
    name: it.moon.name,
    parent: 'neptune',
    group: it.moon.group,
    color: it.moon.color,
    mesh: it.dot,
    getWorldPos: () => it.worldPos,
  }));

  function findNeptuneMesh() {
    if (neptuneMesh && neptuneMesh.parent) return neptuneMesh;
    let found = null;
    scene.traverse((obj) => {
      if (found) return;
      const ud = obj.userData || {};
      const id = String(ud.bodyId || ud.__spaceBodyId || ud.id || ud.body?.id || obj.name || '').toLowerCase();
      if (id === 'neptune' || id === 'body_neptune' || id === 'space_neptune') {
        if (obj.isMesh && obj.geometry?.type === 'SphereGeometry') found = obj;
        else {
          obj.traverse((ch) => {
            if (!found && ch.isMesh && ch.geometry?.type === 'SphereGeometry') found = ch;
          });
        }
      }
    });
    neptuneMesh = found;
    return neptuneMesh;
  }

  const btn = document.getElementById('btn-space-neptune-moons');
  if (btn) {
    btn.addEventListener('click', () => {
      filterIdx = (filterIdx + 1) % FILTER_MODES.length;
      const f = FILTER_MODES[filterIdx];
      btn.textContent = `🌕 Moons: ${f.label}`;
      btn.classList.toggle('active', f.id !== 'off');
    });
  }

  const _nepWorld = new THREE.Vector3();
  const _nepScale = new THREE.Vector3();
  const _proj = new THREE.Vector3();

  function isNeptuneView() {
    const fid = String(window.__SPACE_NAV?.getFocusId?.() || '').toLowerCase();
    return fid === 'neptune' || NEPTUNE_MOONS_16.some((m) => m.id === fid);
  }

  const prevRender = renderer.render.bind(renderer);
  renderer.render = function renderWithNeptuneMoonsOrbits(scn, cam) {
    const activeView = isNeptuneView();
    const b = document.getElementById('btn-space-neptune-moons');
    if (b) b.style.display = activeView ? 'inline-block' : 'none';

    const orbitsBtn = document.getElementById('btn-space-orbits');
    const orbitsEnabled = !orbitsBtn || orbitsBtn.classList.contains('active');
    const filterId = FILTER_MODES[filterIdx].id;

    if (!activeView || !orbitsEnabled || filterId === 'off') {
      rootGroup.visible = false;
      return prevRender(scn, cam);
    }

    const nep = findNeptuneMesh();
    if (!nep) {
      rootGroup.visible = false;
      return prevRender(scn, cam);
    }

    nep.updateWorldMatrix(true, false);
    nep.getWorldPosition(_nepWorld);
    nep.getWorldScale(_nepScale);
    if (!nep.geometry.boundingSphere) nep.geometry.computeBoundingSphere();
    const baseR = nep.geometry.boundingSphere ? nep.geometry.boundingSphere.radius : 1.0;
    const nepRadiusUnits = Math.max(1e-4, baseR * Math.max(_nepScale.x, _nepScale.y, _nepScale.z));

    rootGroup.visible = true;
    rootGroup.position.copy(_nepWorld);
    rootGroup.scale.setScalar(nepRadiusUnits);

    const simMs = window.__SPACE_NAV?.getState?.()?.simTimeMs || Date.now();
    const camDistNepR = cam.position.distanceTo(_nepWorld) / nepRadiusUnits;
    const dotScale = THREE.MathUtils.clamp(camDistNepR * 0.018, 0.25, 120.0);

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const show = passesFilter(it.moon, filterId);
      it.line.visible = show;
      it.dot.visible = show;
      if (!show) continue;

      const nu = propagateMoonNu(it.moon, simMs);
      const p = keplerPosNeptuneRadii(it.moon, nu);
      it.dot.position.set(p.x, p.y, p.z);
      it.dot.scale.setScalar(dotScale);
      it.worldPos.set(
        _nepWorld.x + p.x * nepRadiusUnits,
        _nepWorld.y + p.y * nepRadiusUnits,
        _nepWorld.z + p.z * nepRadiusUnits
      );
    }

    const res = prevRender(scn, cam);

    // Draw clean 2D labels on #am-labels-canvas if global labels are ON
    const labelsOn = window.__GLOBAL_LABELS_ENABLED !== false;
    if (labelsOn && labelsCtx && labelsCanvas) {
      const w = window.innerWidth;
      const h = window.innerHeight;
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
          if (Math.hypot(sx - placed[j].x, sy - placed[j].y) < 26) { overlap = true; break; }
        }
        if (overlap) continue;
        placed.push({ x: sx, y: sy });

        const tag = `${it.moon.name}`;
        labelsCtx.fillStyle = 'rgba(8, 13, 26, 0.78)';
        const tw = labelsCtx.measureText(tag).width;
        labelsCtx.fillRect(sx + 6, sy - 7, tw + 6, 14);
        labelsCtx.fillStyle = it.moon.color;
        labelsCtx.fillText(tag, sx + 9, sy);
      }
      labelsCtx.restore();
    }

    return res;
  };
}
