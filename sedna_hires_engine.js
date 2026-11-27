// ============================================================================
// Globes — 90377 Sedna 2K Spectroscopic Surface & Relief Engine
// Replaces flat procedural circles with a 2048x1024 tholin-red / CH4-N2-H2O
// ice frost diffuse + bump map based on Sedna's real optical/NIR spectroscopy.
// ============================================================================

import * as THREE from './node_modules/three/build/three.module.js';

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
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

function generateSednaTextures(renderer) {
  const W = 2048, H = 1024;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = W;
  diffCanvas.height = H;
  const dctx = diffCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bctx = bumpCanvas.getContext('2d');

  const dImg = dctx.createImageData(W, H);
  const bImg = bctx.createImageData(W, H);
  const dd = dImg.data;
  const bd = bImg.data;

  // Base multi-octave tholin + methane/nitrogen frost terrain
  for (let y = 0; y < H; y++) {
    const v = y / H;
    const lat = (v - 0.5) * Math.PI;
    const polarFactor = Math.pow(Math.abs(Math.sin(lat)), 2.2);

    for (let x = 0; x < W; x++) {
      const u = x / W;
      const lon = u * Math.PI * 2.0;
      // Seamless cylindrical-ish sampling via trig wrap
      const nx = Math.cos(lon) * 2.2 + 3.1;
      const ny = Math.sin(lon) * 2.2 + 5.7;
      const nz = v * 4.4;

      const macro = fbm(nx + nz * 0.45, ny - nz * 0.35, 5);
      const detail = fbm(nx * 3.4 + 11.2, ny * 3.4 + nz * 2.8, 4);
      const ridge = 1.0 - Math.abs(fbm(nx * 2.1 + 4.0, nz * 2.6 + ny * 0.8, 4) * 2.0 - 1.0);

      // Frost accumulation in higher albedo patches & polar caps
      const frost = Math.max(0.0, (macro * 0.65 + detail * 0.35 + polarFactor * 0.28) - 0.62) * 2.1;

      // Deep reddish-ochre tholin palette (B-V=1.24, V-R=0.78)
      let r = 82 + macro * 92 + detail * 28 + ridge * 16 + frost * 58;
      let g = 26 + macro * 34 + detail * 14 + ridge * 8  + frost * 44;
      let b = 20 + macro * 22 + detail * 11 + ridge * 6  + frost * 38;

      const idx = (y * W + x) * 4;
      dd[idx]     = Math.max(0, Math.min(255, Math.round(r)));
      dd[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      dd[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      dd[idx + 3] = 255;

      const hVal = Math.max(0, Math.min(255, Math.round((macro * 0.55 + detail * 0.30 + ridge * 0.15) * 255)));
      bd[idx] = bd[idx + 1] = bd[idx + 2] = hVal;
      bd[idx + 3] = 255;
    }
  }

  dctx.putImageData(dImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  // Overlay soft-rimmed impact craters & bright methane-frost ejecta basins
  let seed = 90377;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 140; i++) {
    const cx = rand() * W;
    const cy = (0.08 + rand() * 0.84) * H;
    const rad = i < 14 ? (22 + rand() * 52) : (4 + rand() * 18);

    // Diffuse crater shading (darker floor, subtle frost rim)
    const dg = dctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
    dg.addColorStop(0.0, 'rgba(34, 10, 8, 0.42)');
    dg.addColorStop(0.72, 'rgba(58, 18, 14, 0.22)');
    dg.addColorStop(0.90, 'rgba(195, 118, 92, 0.24)');
    dg.addColorStop(1.0, 'rgba(195, 118, 92, 0.0)');
    dctx.fillStyle = dg;
    dctx.beginPath();
    dctx.arc(cx, cy, rad, 0, Math.PI * 2);
    dctx.fill();

    // Bump crater depression + raised rim
    const bg = bctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
    bg.addColorStop(0.0, 'rgba(20, 20, 20, 0.65)');
    bg.addColorStop(0.75, 'rgba(70, 70, 70, 0.35)');
    bg.addColorStop(0.92, 'rgba(235, 235, 235, 0.55)');
    bg.addColorStop(1.0, 'rgba(128, 128, 128, 0.0)');
    bctx.fillStyle = bg;
    bctx.beginPath();
    bctx.arc(cx, cy, rad, 0, Math.PI * 2);
    bctx.fill();
  }

  const maxAniso = renderer?.capabilities?.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;
  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

export function initSednaHiResEngine({ scene, renderer }) {
  if (window.__SEDNA_HIRES_INIT || !scene || !renderer) return;
  window.__SEDNA_HIRES_INIT = true;

  let applied = false;
  let textures = null;

  function applyToSedna() {
    if (applied) return;
    let sednaMesh = null;
    scene.traverse((obj) => {
      if (sednaMesh) return;
      const id = String(obj.userData?.__spaceBodyId || obj.name || '').toLowerCase();
      if (id === 'sedna' || id === '90377_sedna') {
        if (obj.isMesh) sednaMesh = obj;
        else if (obj.isGroup) {
          sednaMesh = obj.children.find((c) => c.isMesh && c.geometry?.type === 'SphereGeometry') || null;
        }
      }
    });
    if (!sednaMesh || !sednaMesh.material) return;

    if (!textures) textures = generateSednaTextures(renderer);
    const mat = sednaMesh.material;
    mat.map = textures.map;
    mat.bumpMap = textures.bumpMap;
    mat.bumpScale = 0.035;
    if ('roughness' in mat) mat.roughness = 0.92;
    if ('metalness' in mat) mat.metalness = 0.04;
    mat.needsUpdate = true;
    applied = true;
    console.log('[SEDNA HIRES] Applied 2K spectroscopic tholin/CH4-N2 ice surface & bump relief to 90377 Sedna.');
  }

  const prevRender = renderer.render.bind(renderer);
  let ticks = 0;
  renderer.render = function renderWithSednaHiRes(scn, cam) {
    if (!applied && (++ticks % 15 === 0)) applyToSedna();
    return prevRender(scn, cam);
  };
}
