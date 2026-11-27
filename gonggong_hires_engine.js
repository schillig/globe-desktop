// ============================================================================
// Globes — 225088 Gonggong 2K Spectroscopic Surface & Xiangliu Orbit (REV 12.56)
// - Gonggong: 2048x1024 dark-red tholin (~14% albedo) + patchy cryovolcanic
//   H2O / CO2 ice frost & crater bump relief (JWST NIRSpec spectroscopy).
// - Xiangliu: 3D Keplerian orbit (a=24,021 km, e=0.2908, P=25.22073 d, i=83.08°)
//   + less-red icy moon mesh registered in the Universal Center (G) picker.
// ============================================================================

import * as THREE from './node_modules/three/build/three.module.js';

const R_GONGGONG_KM = 615.0;
const DEG2RAD = Math.PI / 180.0;

const XIANGLIU = {
  id: 'xiangliu',
  name: 'Xiangliu',
  parent: 'gonggong',
  aKm: 24021.0,
  e: 0.2908,
  incDeg: 83.08,
  raanDeg: 31.99,
  argPeriDeg: 145.0,
  periodDays: 25.22073,
  m0Deg: 42.0,
  color: '#e2e8f0',
};

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x, y, octaves = 5) {
  let v = 0.0, amp = 0.5, freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    v += amp * valueNoise(x * freq, y * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return v;
}

function solveKepler(M, e) {
  let E = M;
  for (let i = 0; i < 6; i++) E -= (E - e * Math.sin(E) - M) / (1.0 - e * Math.cos(E));
  return E;
}

function keplerPosGonggongRadii(m, nuRad) {
  const aR = m.aKm / R_GONGGONG_KM;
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

function propagateNu(m, simMs) {
  const dtDays = (simMs - 1767225600000) / 86400000.0;
  const M0 = m.m0Deg * DEG2RAD;
  const M = (((M0 + (2.0 * Math.PI / m.periodDays) * dtDays) % (2.0 * Math.PI)) + 2.0 * Math.PI) % (2.0 * Math.PI);
  const E = solveKepler(M, m.e);
  return 2.0 * Math.atan2(Math.sqrt(1.0 + m.e) * Math.sin(E * 0.5), Math.sqrt(1.0 - m.e) * Math.cos(E * 0.5));
}

function generateGonggongTextures(renderer) {
  const W = 2048, H = 1024;
  const diffC = document.createElement('canvas'); diffC.width = W; diffC.height = H;
  const dctx = diffC.getContext('2d');
  const bumpC = document.createElement('canvas'); bumpC.width = W; bumpC.height = H;
  const bctx = bumpC.getContext('2d');

  const dImg = dctx.createImageData(W, H);
  const bImg = bctx.createImageData(W, H);
  const dd = dImg.data, bd = bImg.data;

  for (let y = 0; y < H; y++) {
    const v = y / H;
    const lat = (v - 0.5) * Math.PI;
    const polar = Math.pow(Math.abs(Math.sin(lat)), 2.4);

    for (let x = 0; x < W; x++) {
      const lon = (x / W) * Math.PI * 2.0;
      const nx = Math.cos(lon) * 2.4 + 1.9;
      const ny = Math.sin(lon) * 2.4 + 4.3;
      const nz = v * 4.8;

      const macro = fbm(nx + nz * 0.4, ny - nz * 0.35, 5);
      const detail = fbm(nx * 3.6 + 8.1, ny * 3.6 + nz * 2.9, 4);
      const ridge = 1.0 - Math.abs(fbm(nx * 2.2 + 5.0, nz * 2.8 + ny * 0.9, 4) * 2.0 - 1.0);

      // Patchy bright H2O / CO2 cryovolcanic frost against dark ~14% albedo tholin crust
      const iceFrost = Math.max(0.0, (macro * 0.6 + detail * 0.4 + polar * 0.22) - 0.65) * 2.2;

      const r = 68 + macro * 78 + detail * 24 + ridge * 14 + iceFrost * 74;
      const g = 22 + macro * 28 + detail * 12 + ridge * 7  + iceFrost * 68;
      const b = 18 + macro * 20 + detail * 10 + ridge * 6  + iceFrost * 66;

      const idx = (y * W + x) * 4;
      dd[idx]     = Math.max(0, Math.min(255, Math.round(r)));
      dd[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      dd[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      dd[idx + 3] = 255;

      const hv = Math.max(0, Math.min(255, Math.round((macro * 0.55 + detail * 0.30 + ridge * 0.15) * 255)));
      bd[idx] = bd[idx + 1] = bd[idx + 2] = hv;
      bd[idx + 3] = 255;
    }
  }
  dctx.putImageData(dImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  let seed = 225088;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 120; i++) {
    const cx = rand() * W, cy = (0.08 + rand() * 0.84) * H;
    const rad = i < 12 ? (20 + rand() * 48) : (4 + rand() * 16);

    const dg = dctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
    dg.addColorStop(0.0, 'rgba(26, 8, 7, 0.45)');
    dg.addColorStop(0.74, 'rgba(54, 16, 12, 0.24)');
    dg.addColorStop(0.90, 'rgba(182, 134, 118, 0.26)');
    dg.addColorStop(1.0, 'rgba(182, 134, 118, 0.0)');
    dctx.fillStyle = dg; dctx.beginPath(); dctx.arc(cx, cy, rad, 0, Math.PI * 2); dctx.fill();

    const bg = bctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
    bg.addColorStop(0.0, 'rgba(20, 20, 20, 0.65)');
    bg.addColorStop(0.90, 'rgba(235, 235, 235, 0.55)');
    bg.addColorStop(1.0, 'rgba(128, 128, 128, 0.0)');
    bctx.fillStyle = bg; bctx.beginPath(); bctx.arc(cx, cy, rad, 0, Math.PI * 2); bctx.fill();
  }

  const maxAniso = renderer?.capabilities?.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;
  const map = new THREE.CanvasTexture(diffC);
  map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.anisotropy = maxAniso;
  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.anisotropy = maxAniso;
  return { map, bumpMap };
}

function bindTextureToMaterial(mat, diffuseTex, bumpTex = null) {
  if (!mat) return false;
  let bound = false;
  if (diffuseTex) diffuseTex.needsUpdate = true;
  if (bumpTex) bumpTex.needsUpdate = true;

  if ('map' in mat && !mat.isShaderMaterial) {
    mat.map = diffuseTex;
    if (bumpTex && 'bumpMap' in mat) { mat.bumpMap = bumpTex; mat.bumpScale = 0.035; }
    mat.needsUpdate = true;
    bound = true;
  }
  if (mat.uniforms) {
    for (const k of ['uMap', 'map', 'uDayMap', 'uTex', 'uTexture', 'uSurfaceMap', 'tDiffuse', 'tMap']) {
      if (mat.uniforms[k] && mat.uniforms[k].value !== undefined) {
        mat.uniforms[k].value = diffuseTex;
        bound = true;
      }
    }
    if (!bound) {
      for (const [k, u] of Object.entries(mat.uniforms)) {
        if (u && u.value && u.value.isTexture && !/night|cloud|bump|norm|spec|ring/i.test(k)) {
          u.value = diffuseTex; bound = true;
        }
      }
    }
    if (bumpTex) {
      for (const k of ['uBumpMap', 'bumpMap', 'uNormalMap']) {
        if (mat.uniforms[k]) mat.uniforms[k].value = bumpTex;
      }
    }
    mat.needsUpdate = true;
  }
  return bound;
}

export function initGonggongHiResEngine({ scene, camera, renderer, labelsCtx, labelsCanvas }) {
  if (window.__GONGGONG_HIRES_INIT || !scene || !camera || !renderer) return;
  window.__GONGGONG_HIRES_INIT = true;

  let gonggongMesh = null;
  let textures = null;

  // Build Xiangliu's 3D eccentric orbit & icy moon mesh
  const moonRoot = new THREE.Group();
  moonRoot.name = 'GonggongXiangliuOrbitGroup';
  moonRoot.visible = false;
  scene.add(moonRoot);

  const pts = [];
  for (let s = 0; s <= 128; s++) {
    const p = keplerPosGonggongRadii(XIANGLIU, (s / 128) * Math.PI * 2.0);
    pts.push(new THREE.Vector3(p.x, p.y, p.z));
  }
  const orbitLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.72, depthWrite: false })
  );
  orbitLine.frustumCulled = false;
  orbitLine.renderOrder = 40;
  moonRoot.add(orbitLine);

  const xiangliuMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.9, metalness: 0.05 })
  );
  xiangliuMesh.name = 'Xiangliu';
  xiangliuMesh.frustumCulled = false;
  xiangliuMesh.renderOrder = 45;
  moonRoot.add(xiangliuMesh);

  const xiangliuWorldPos = new THREE.Vector3();
  window.__GONGGONG_MOONS_REGISTRY = [{
    id: XIANGLIU.id,
    name: XIANGLIU.name,
    parent: 'gonggong',
    group: 'moon',
    color: XIANGLIU.color,
    mesh: xiangliuMesh,
    getWorldPos: () => xiangliuWorldPos,
  }];

  function findGonggongMesh() {
    if (gonggongMesh && gonggongMesh.parent) return gonggongMesh;
    let found = null;
    scene.traverse((obj) => {
      if (found) return;
      const ud = obj.userData || {};
      const id = String(ud.bodyId || ud.__spaceBodyId || ud.id || ud.body?.id || obj.name || '').toLowerCase();
      if (id.includes('gonggong') || id.includes('225088')) {
        if (obj.isMesh && obj.geometry?.type === 'SphereGeometry') found = obj;
        else obj.traverse((ch) => { if (!found && ch.isMesh && ch.geometry?.type === 'SphereGeometry') found = ch; });
      }
    });
    if (found && !gonggongMesh) {
      gonggongMesh = found;
      if (!textures) textures = generateGonggongTextures(renderer);
      const mats = Array.isArray(found.material) ? found.material : [found.material];
      mats.forEach((m) => bindTextureToMaterial(m, textures.map, textures.bumpMap));
      console.log('[GONGGONG HIRES] Bound 2K JWST spectroscopic surface to 225088 Gonggong.');
    }
    return gonggongMesh;
  }

  const _gWorld = new THREE.Vector3();
  const _gScale = new THREE.Vector3();
  const _proj = new THREE.Vector3();

  const prevRender = renderer.render.bind(renderer);
  let ticks = 0;
  renderer.render = function renderWithGonggongHiRes(scn, cam) {
    if (!gonggongMesh && (++ticks % 20 === 0)) findGonggongMesh();

    const fid = String(window.__SPACE_NAV?.getFocusId?.() || '').toLowerCase();
    const isGonggongView = fid.includes('gonggong') || fid.includes('225088') || fid === 'xiangliu';
    const orbitsBtn = document.getElementById('btn-space-orbits');
    const orbitsEnabled = !orbitsBtn || orbitsBtn.classList.contains('active');

    if (!isGonggongView || !gonggongMesh) {
      moonRoot.visible = false;
      return prevRender(scn, cam);
    }

    gonggongMesh.updateWorldMatrix(true, false);
    gonggongMesh.getWorldPosition(_gWorld);
    gonggongMesh.getWorldScale(_gScale);
    if (!gonggongMesh.geometry.boundingSphere) gonggongMesh.geometry.computeBoundingSphere();
    const baseR = gonggongMesh.geometry.boundingSphere ? gonggongMesh.geometry.boundingSphere.radius : 1.0;
    const gRadius = Math.max(1e-4, baseR * Math.max(_gScale.x, _gScale.y, _gScale.z));

    moonRoot.visible = true;
    moonRoot.position.copy(_gWorld);
    moonRoot.scale.setScalar(gRadius);
    orbitLine.visible = orbitsEnabled;

    const simMs = window.__SPACE_NAV?.getState?.()?.simTimeMs || Date.now();
    const p = keplerPosGonggongRadii(XIANGLIU, propagateNu(XIANGLIU, simMs));
    xiangliuMesh.position.set(p.x, p.y, p.z);
    const camDistR = cam.position.distanceTo(_gWorld) / gRadius;
    xiangliuMesh.scale.setScalar(THREE.MathUtils.clamp(camDistR * 0.015, 0.35, 10.0));
    xiangliuWorldPos.set(_gWorld.x + p.x * gRadius, _gWorld.y + p.y * gRadius, _gWorld.z + p.z * gRadius);

    const res = prevRender(scn, cam);

    if (window.__GLOBAL_LABELS_ENABLED !== false && labelsCtx && labelsCanvas) {
      _proj.copy(xiangliuWorldPos).project(cam);
      if (_proj.z >= -1.0 && _proj.z <= 1.0) {
        const sx = (_proj.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-_proj.y * 0.5 + 0.5) * window.innerHeight;
        if (sx > 20 && sx < window.innerWidth - 90 && sy > 52 && sy < window.innerHeight - 30) {
          labelsCtx.save();
          labelsCtx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
          labelsCtx.textBaseline = 'middle';
          const tag = 'Xiangliu';
          const tw = labelsCtx.measureText(tag).width;
          labelsCtx.fillStyle = 'rgba(8, 13, 26, 0.80)';
          labelsCtx.fillRect(sx + 6, sy - 7, tw + 6, 14);
          labelsCtx.fillStyle = '#e2e8f0';
          labelsCtx.fillText(tag, sx + 9, sy);
          labelsCtx.restore();
        }
      }
    }
    return res;
  };
}
