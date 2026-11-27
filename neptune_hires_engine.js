// ============================================================================
// Globes — Neptune & Moons 2K Hi-Res Surface Engine (REV 12.47)
// - Neptune 3-Mode Map Switcher:
//     0: 2024 True Color (Irwin et al. / Hubble WFC3 & Voyager 2 recalibration)
//     1: Voyager 2 Enhanced Blue (Classic stretched-contrast + Great Dark Spot)
//     2: JWST NIRCam Near-IR (Dark methane disk + bright high-altitude clouds & auroras)
// - Triton 2K Global Map + Bump Relief (South polar nitrogen cap, cantaloupe terrain, geyser streaks)
// - Proteus & Nereid dark cratered icy maps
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
    freq *= 2.02;
    amp *= 0.5;
  }
  return v;
}

const NEPTUNE_MODES = [
  { id: 'true2024', label: '2024 True Color', source: 'Irwin / Hubble WFC3' },
  { id: 'voyager2', label: 'Voyager 2 Blue',  source: 'NASA Voyager 2 (1989)' },
  { id: 'jwst_ir',  label: 'JWST NIRCam IR',  source: 'NASA/ESA/CSA JWST' },
];

function generateNeptuneTexture(renderer, modeId) {
  const W = 2048, H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  const d = img.data;

  for (let y = 0; y < H; y++) {
    const v = y / H;
    const lat = (v - 0.5) * Math.PI; // -pi/2 .. +pi/2
    const absLat = Math.abs(lat) / (Math.PI * 0.5);
    const bandWave =
      Math.sin(v * Math.PI * 10.0) * 0.45 +
      Math.sin(v * Math.PI * 22.0 + 0.8) * 0.25 +
      Math.cos(v * Math.PI * 6.0) * 0.30;

    for (let x = 0; x < W; x++) {
      const u = x / W;
      const lon = u * Math.PI * 2.0;
      const sx = Math.cos(lon) * 2.4 + 4.1;
      const sy = Math.sin(lon) * 2.4 + 2.7;
      const turb = fbm(sx * 1.5, v * 14.0 + sy * 0.35, 4);
      const streak = fbm(sx * 3.8 + turb * 0.9, v * 26.0, 4);

      let r, g, b;
      if (modeId === 'true2024') {
        // 2024 Irwin et al. true color: pale greenish-blue / soft azure (close to Uranus, slightly bluer)
        const polarBright = Math.pow(absLat, 2.0) * 18;
        r = 114 + bandWave * 10 + (turb - 0.5) * 16 + polarBright * 0.8;
        g = 158 + bandWave * 12 + (turb - 0.5) * 18 + polarBright * 0.9;
        b = 186 + bandWave * 11 + (turb - 0.5) * 16 + polarBright * 0.6;
        // Subtle high-altitude methane cirrus wisps
        if (streak > 0.72 && absLat < 0.72) {
          const w = (streak - 0.72) * 3.2;
          r += w * 70; g += w * 65; b += w * 55;
        }
      } else if (modeId === 'voyager2') {
        // Classic 1989 Voyager 2 contrast-enhanced deep cobalt/royal blue
        const polarTint = Math.pow(absLat, 2.4) * 22;
        r = 34 + bandWave * 14 + (turb - 0.5) * 22 + polarTint;
        g = 76 + bandWave * 18 + (turb - 0.5) * 26 + polarTint;
        b = 188 + bandWave * 20 + (turb - 0.5) * 24 + polarTint * 0.5;
        if (streak > 0.70 && absLat < 0.75) {
          const w = (streak - 0.70) * 3.8;
          r += w * 140; g += w * 135; b += w * 90;
        }
      } else {
        // JWST NIRCam near-infrared: methane absorbs deeply (dark charcoal-indigo disk),
        // high-altitude methane-ice clouds & mid-latitude/polar auroras glow bright cyan-white
        r = 16 + bandWave * 6 + turb * 14;
        g = 24 + bandWave * 9 + turb * 20;
        b = 46 + bandWave * 12 + turb * 28;
        if (streak > 0.66) {
          const w = Math.min(1.0, (streak - 0.66) * 4.2);
          r += w * 185; g += w * 215; b += w * 235;
        }
        // Subtle JWST cyan-green polar/mid-latitude auroral glow
        if (absLat > 0.52 && absLat < 0.82 && turb > 0.56) {
          const a = (turb - 0.56) * 2.4;
          r += a * 35; g += a * 185; b += a * 165;
        }
      }

      const idx = (y * W + x) * 4;
      d[idx]     = Math.max(0, Math.min(255, Math.round(r)));
      d[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      d[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Add Great Dark Spot + bright companion cirrus on Voyager 2 / subtle dark vortex on 2024 True Color
  if (modeId === 'voyager2' || modeId === 'true2024') {
    const cx = W * 0.42, cy = H * 0.62;
    const rx = W * 0.055, ry = H * 0.042;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1.0, ry / rx);
    const gds = ctx.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
    if (modeId === 'voyager2') {
      gds.addColorStop(0.0, 'rgba(12, 24, 92, 0.82)');
      gds.addColorStop(0.7, 'rgba(20, 42, 130, 0.55)');
      gds.addColorStop(1.0, 'rgba(20, 42, 130, 0.0)');
    } else {
      gds.addColorStop(0.0, 'rgba(72, 108, 138, 0.42)');
      gds.addColorStop(0.7, 'rgba(88, 126, 156, 0.22)');
      gds.addColorStop(1.0, 'rgba(88, 126, 156, 0.0)');
    }
    ctx.fillStyle = gds;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Bright methane-ice companion clouds along southern edge of GDS
    ctx.fillStyle = modeId === 'voyager2' ? 'rgba(235, 246, 255, 0.72)' : 'rgba(225, 242, 248, 0.42)';
    ctx.beginPath();
    ctx.ellipse(cx + rx * 0.12, cy + ry * 0.85, rx * 0.72, ry * 0.24, -0.08, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;
  return tex;
}

function generateTritonTextures(renderer) {
  const W = 2048, H = 1024;
  const diffC = document.createElement('canvas');
  diffC.width = W; diffC.height = H;
  const dctx = diffC.getContext('2d');

  const bumpC = document.createElement('canvas');
  bumpC.width = W; bumpC.height = H;
  const bctx = bumpC.getContext('2d');

  const dImg = dctx.createImageData(W, H);
  const bImg = bctx.createImageData(W, H);
  const dd = dImg.data, bd = bImg.data;

  for (let y = 0; y < H; y++) {
    const v = y / H;
    // South polar nitrogen-ice cap covers southern hemisphere (v > 0.56)
    const southCap = Math.max(0.0, Math.min(1.0, (v - 0.52) / 0.14));

    for (let x = 0; x < W; x++) {
      const u = x / W;
      const lon = u * Math.PI * 2.0;
      const nx = Math.cos(lon) * 3.0 + 2.3;
      const ny = Math.sin(lon) * 3.0 + 4.9;
      const nz = v * 6.0;

      const macro = fbm(nx + nz * 0.4, ny - nz * 0.3, 5);
      // Cantaloupe terrain dimples in northern/equatorial latitudes
      const cantaloupe = Math.sin(nx * 14.0 + macro * 5.0) * Math.cos(nz * 14.0 + macro * 5.0) * 0.5 + 0.5;
      const fine = fbm(nx * 5.0 + 9.0, nz * 5.0 + ny * 1.4, 4);

      // Cantaloupe tan-grey vs pinkish-white nitrogen-ice south polar cap
      let r = 152 + macro * 38 + cantaloupe * 18 + fine * 14;
      let g = 142 + macro * 32 + cantaloupe * 14 + fine * 12;
      let b = 136 + macro * 28 + cantaloupe * 12 + fine * 10;

      if (southCap > 0.0) {
        const capNoise = southCap * (0.82 + macro * 0.25);
        const t = Math.min(1.0, capNoise);
        r = r * (1 - t) + (222 + fine * 18) * t;
        g = g * (1 - t) + (194 + fine * 16) * t;
        b = b * (1 - t) + (182 + fine * 16) * t;
      }

      const idx = (y * W + x) * 4;
      dd[idx]     = Math.max(0, Math.min(255, Math.round(r)));
      dd[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      dd[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      dd[idx + 3] = 255;

      const hVal = Math.round(((1 - southCap * 0.6) * (cantaloupe * 0.45 + fine * 0.35 + macro * 0.20) + southCap * 0.35) * 255);
      bd[idx] = bd[idx + 1] = bd[idx + 2] = Math.max(0, Math.min(255, hVal));
      bd[idx + 3] = 255;
    }
  }
  dctx.putImageData(dImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  // Dark cryovolcanic nitrogen geyser wind-streaks across Triton's south polar cap
  let seed = 1846;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  dctx.save();
  for (let i = 0; i < 65; i++) {
    const gx = rand() * W;
    const gy = (0.58 + rand() * 0.32) * H;
    const len = 18 + rand() * 58;
    const ang = -0.35 + (rand() - 0.5) * 0.3;
    const grd = dctx.createLinearGradient(gx, gy, gx + Math.cos(ang) * len, gy + Math.sin(ang) * len);
    grd.addColorStop(0.0, 'rgba(42, 34, 30, 0.52)');
    grd.addColorStop(1.0, 'rgba(42, 34, 30, 0.0)');
    dctx.strokeStyle = grd;
    dctx.lineWidth = 2.5 + rand() * 4.5;
    dctx.beginPath();
    dctx.moveTo(gx, gy);
    dctx.lineTo(gx + Math.cos(ang) * len, gy + Math.sin(ang) * len);
    dctx.stroke();
  }
  dctx.restore();

  const maxAniso = renderer?.capabilities?.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;
  const map = new THREE.CanvasTexture(diffC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAniso;
  // Overlay official local USGS / NASA Voyager 2 Triton mosaic if present
  const localUrl = './assets/textures/neptune/triton_voyager2_usgs.jpg';
  const imgEl = new Image();
  imgEl.onload = () => {
    try {
      dctx.save();
      dctx.globalAlpha = 0.92;
      dctx.drawImage(imgEl, 0, 0, W, H);
      dctx.restore();
      map.needsUpdate = true;
      console.log('[NEPTUNE HIRES] Loaded local USGS/Voyager 2 Triton mosaic:', localUrl);
    } catch (e) {
      console.warn('[NEPTUNE HIRES] Triton mosaic draw fallback:', e);
    }
  };
  imgEl.onerror = () => {
    console.warn('[NEPTUNE HIRES] Local Triton mosaic not found; using 2K procedural Triton surface.');
  };
  imgEl.src = localUrl;

  return { map, bumpMap };
}

function generateCrateredMoonTexture(renderer, baseRgb, seedInit) {
  const W = 512, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n = fbm((x / W) * 6.0 + seedInit, (y / H) * 6.0 + seedInit * 0.5, 4);
      const idx = (y * W + x) * 4;
      d[idx]     = Math.max(0, Math.min(255, Math.round(baseRgb[0] * (0.72 + n * 0.55))));
      d[idx + 1] = Math.max(0, Math.min(255, Math.round(baseRgb[1] * (0.72 + n * 0.55))));
      d[idx + 2] = Math.max(0, Math.min(255, Math.round(baseRgb[2] * (0.72 + n * 0.55))));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  let seed = seedInit;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 45; i++) {
    const cx = rand() * W, cy = (0.1 + rand() * 0.8) * H, r = 3 + rand() * 16;
    const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    g.addColorStop(0.0, 'rgba(18, 18, 22, 0.45)');
    g.addColorStop(0.85, 'rgba(180, 180, 190, 0.22)');
    g.addColorStop(1.0, 'rgba(180, 180, 190, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function initNeptuneHiResEngine({ scene, renderer }) {
  if (window.__NEPTUNE_HIRES_INIT || !scene || !renderer) return;
  window.__NEPTUNE_HIRES_INIT = true;

  let modeIdx = 0;
  const neptuneTexCache = {};
  let tritonTextures = null;
  let proteusTex = null;
  let nereidTex = null;
  let neptuneMesh = null;
  const upgradedMoons = new Set();

  function getNeptuneTex(idx) {
    const m = NEPTUNE_MODES[idx % NEPTUNE_MODES.length];
    if (!neptuneTexCache[m.id]) {
      neptuneTexCache[m.id] = generateNeptuneTexture(renderer, m.id);
    }
    return { mode: m, tex: neptuneTexCache[m.id] };
  }

  function bindTextureToMaterial(mat, diffuseTex, bumpTex = null) {
    if (!mat) return false;
    let bound = false;
    if (diffuseTex) diffuseTex.needsUpdate = true;
    if (bumpTex) bumpTex.needsUpdate = true;

    // 1. Standard / Phong / Lambert material
    if ('map' in mat && !mat.isShaderMaterial) {
      mat.map = diffuseTex;
      if (bumpTex && 'bumpMap' in mat) {
        mat.bumpMap = bumpTex;
        mat.bumpScale = 0.03;
      }
      mat.needsUpdate = true;
      bound = true;
    }

    // 2. Custom ShaderMaterial (used by solar/space_navigator.js for day/night terminator)
    if (mat.uniforms) {
      const texKeys = ['uMap', 'map', 'uDayMap', 'uTex', 'uTexture', 'uSurfaceMap', 'tDiffuse', 'tMap'];
      for (const k of texKeys) {
        if (mat.uniforms[k] && mat.uniforms[k].value !== undefined) {
          mat.uniforms[k].value = diffuseTex;
          bound = true;
        }
      }
      // Fallback: update any uniform whose current value is already a THREE.Texture
      if (!bound) {
        for (const [k, u] of Object.entries(mat.uniforms)) {
          if (u && u.value && u.value.isTexture && !/night|cloud|bump|norm|spec|ring/i.test(k)) {
            u.value = diffuseTex;
            bound = true;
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

  function extractBodyId(obj) {
    const ud = obj.userData || {};
    const raw =
      ud.bodyId ||
      ud.__spaceBodyId ||
      ud.id ||
      ud.body?.id ||
      obj.name ||
      '';
    return String(raw).toLowerCase().trim();
  }

  function findPrimarySphereMesh(root) {
    if (root.isMesh && root.geometry?.type === 'SphereGeometry') return root;
    let best = null;
    root.traverse((ch) => {
      if (best) return;
      if (ch.isMesh && ch.geometry?.type === 'SphereGeometry') {
        const n = String(ch.name || '').toLowerCase();
        if (!/halo|glow|atmo|cloud|ring|beacon|hit/.test(n)) best = ch;
      }
    });
    return best;
  }

  function applyNeptuneMode(idx) {
    modeIdx = ((idx % NEPTUNE_MODES.length) + NEPTUNE_MODES.length) % NEPTUNE_MODES.length;
    const { mode, tex } = getNeptuneTex(modeIdx);
    if (neptuneMesh && neptuneMesh.material) {
      const mats = Array.isArray(neptuneMesh.material) ? neptuneMesh.material : [neptuneMesh.material];
      mats.forEach((m) => bindTextureToMaterial(m, tex));
    }
    const btn = document.getElementById('btn-space-neptune-map');
    if (btn) btn.textContent = `♆ Map: ${mode.label}`;
    window.__NEPTUNE_ACTIVE_MAP = mode;
  }

  function scanAndUpgradeBodies() {
    scene.traverse((obj) => {
      const id = extractBodyId(obj);
      if (!id) return;

      const isNeptune = id === 'neptune' || id === 'body_neptune' || id === 'space_neptune';
      const isTriton  = id === 'triton'  || id === 'body_triton';
      const isProteus = id === 'proteus' || id === 'body_proteus';
      const isNereid  = id === 'nereid'  || id === 'body_nereid';
      if (!isNeptune && !isTriton && !isProteus && !isNereid) return;

      const mesh = findPrimarySphereMesh(obj);
      if (!mesh || !mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

      if (isNeptune && !neptuneMesh) {
        neptuneMesh = mesh;
        applyNeptuneMode(modeIdx);
        console.log('[NEPTUNE HIRES] Bound 2K texture to Neptune:', {
          meshName: mesh.name,
          matType: mats[0]?.type,
          uniforms: mats[0]?.uniforms ? Object.keys(mats[0].uniforms) : []
        });
      } else if (isTriton && !upgradedMoons.has('triton')) {
        if (!tritonTextures) tritonTextures = generateTritonTextures(renderer);
        mats.forEach((m) => bindTextureToMaterial(m, tritonTextures.map, tritonTextures.bumpMap));
        upgradedMoons.add('triton');
        console.log('[NEPTUNE HIRES] Bound 2K Voyager 2 surface to Triton.');
      } else if (isProteus && !upgradedMoons.has('proteus')) {
        if (!proteusTex) proteusTex = generateCrateredMoonTexture(renderer, [92, 90, 96], 1989);
        mats.forEach((m) => bindTextureToMaterial(m, proteusTex));
        upgradedMoons.add('proteus');
      } else if (isNereid && !upgradedMoons.has('nereid')) {
        if (!nereidTex) nereidTex = generateCrateredMoonTexture(renderer, [128, 132, 140], 1949);
        mats.forEach((m) => bindTextureToMaterial(m, nereidTex));
        upgradedMoons.add('nereid');
      }
    });
  }

  // Wire Space Nav Neptune map button & visibility sync
  const btn = document.getElementById('btn-space-neptune-map');
  if (btn) {
    btn.addEventListener('click', () => applyNeptuneMode(modeIdx + 1));
  }

  function syncButtonVisibility() {
    const b = document.getElementById('btn-space-neptune-map');
    if (!b) return;
    const focusId = String(window.__SPACE_NAV?.getFocusId?.() || '').toLowerCase();
    b.style.display = focusId === 'neptune' ? 'inline-block' : 'none';
  }

  const prevRender = renderer.render.bind(renderer);
  let ticks = 0;
  renderer.render = function renderWithNeptuneHiRes(scn, cam) {
    ticks++;
    if ((!neptuneMesh || upgradedMoons.size < 3) && ticks % 20 === 0) {
      scanAndUpgradeBodies();
    }
    if (ticks % 15 === 0) syncButtonVisibility();
    return prevRender(scn, cam);
  };
}
