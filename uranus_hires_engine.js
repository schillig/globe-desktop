// ============================================================================
// Globes — Uranus & Imaged Moons 2K Hi-Res Surface Engine (REV 12.52)
// - Uranus 3-Mode Map Switcher:
//     0: 2024 True Color (Irwin / Hubble WFC3 pale cyan-green)
//     1: Voyager 2 Cyan (1986 flyby)
//     2: JWST NIRCam IR (Bright northern polar cap + discrete methane clouds)
// - Imaged Moons: Miranda, Ariel, Umbriel, Titania, Oberon + Puck (Voyager 2)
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
  const a = hash2(ix, iy), b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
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

const URANUS_MODES = [
  { id: 'true2024', label: '2024 True Color', source: 'Irwin / Hubble WFC3' },
  { id: 'voyager2', label: 'Voyager 2 Cyan',  source: 'NASA Voyager 2 (1986)' },
  { id: 'jwst_ir',  label: 'JWST NIRCam IR',  source: 'NASA/ESA/CSA JWST' },
];

function generateUranusTexture(renderer, modeId) {
  const W = 2048, H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  const d = img.data;

  for (let y = 0; y < H; y++) {
    const v = y / H;
    const northCap = Math.max(0.0, Math.min(1.0, (0.30 - v) / 0.24));
    const band = Math.sin(v * Math.PI * 8.0) * 0.4 + Math.sin(v * Math.PI * 18.0) * 0.15;

    for (let x = 0; x < W; x++) {
      const lon = (x / W) * Math.PI * 2.0;
      const sx = Math.cos(lon) * 2.2 + 3.1;
      const sy = Math.sin(lon) * 2.2 + 6.4;
      const turb = fbm(sx * 1.4, v * 12.0 + sy * 0.3, 4);

      let r, g, b;
      if (modeId === 'true2024') {
        r = 162 + band * 7 + (turb - 0.5) * 10 + northCap * 36;
        g = 206 + band * 8 + (turb - 0.5) * 10 + northCap * 26;
        b = 212 + band * 7 + (turb - 0.5) * 9  + northCap * 18;
      } else if (modeId === 'voyager2') {
        r = 132 + band * 6 + (turb - 0.5) * 8 + northCap * 18;
        g = 214 + band * 6 + (turb - 0.5) * 8 + northCap * 16;
        b = 224 + band * 6 + (turb - 0.5) * 8 + northCap * 14;
      } else {
        // JWST NIRCam IR: bright white-cyan northern polar cap, darker equatorial methane band, bright storm clouds
        const storm = fbm(sx * 4.2 + turb, v * 22.0, 4);
        r = 52 + band * 12 + turb * 24 + northCap * 175;
        g = 94 + band * 16 + turb * 32 + northCap * 145;
        b = 148 + band * 18 + turb * 36 + northCap * 95;
        if (storm > 0.74 && v > 0.22 && v < 0.78) {
          const w = (storm - 0.74) * 3.8;
          r += w * 180; g += w * 190; b += w * 200;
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
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;
  return tex;
}

const MOON_STYLES = {
  miranda: { rgb: [168, 166, 162], seed: 1948, craters: 70, canyons: 18, file: 'miranda_voyager2.jpg' },
  ariel:   { rgb: [184, 182, 178], seed: 1851, craters: 85, canyons: 24, file: 'ariel_voyager2.jpg' },
  umbriel: { rgb: [98,  96,  94],  seed: 1852, craters: 110,canyons: 6,  file: 'umbriel_voyager2.jpg' },
  titania: { rgb: [164, 158, 152], seed: 1787, craters: 95, canyons: 16, file: 'titania_voyager2.jpg' },
  oberon:  { rgb: [148, 138, 132], seed: 1788, craters: 105,canyons: 10, file: 'oberon_voyager2.jpg' },
  puck:    { rgb: [82,  82,  86],  seed: 1985, craters: 55, canyons: 2,  file: null },
};

function generateUranianMoonTextures(renderer, moonId) {
  const st = MOON_STYLES[moonId] || MOON_STYLES.titania;
  const W = 1024, H = 512;
  const diffC = document.createElement('canvas'); diffC.width = W; diffC.height = H;
  const dctx = diffC.getContext('2d');
  const bumpC = document.createElement('canvas'); bumpC.width = W; bumpC.height = H;
  const bctx = bumpC.getContext('2d');

  const dImg = dctx.createImageData(W, H);
  const bImg = bctx.createImageData(W, H);
  const dd = dImg.data, bd = bImg.data;

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const lon = (x / W) * Math.PI * 2.0;
      const n = fbm(Math.cos(lon) * 3.0 + st.seed * 0.01, Math.sin(lon) * 3.0 + v * 6.0, 5);
      const idx = (y * W + x) * 4;
      const f = 0.72 + n * 0.56;
      dd[idx]     = Math.max(0, Math.min(255, Math.round(st.rgb[0] * f)));
      dd[idx + 1] = Math.max(0, Math.min(255, Math.round(st.rgb[1] * f)));
      dd[idx + 2] = Math.max(0, Math.min(255, Math.round(st.rgb[2] * f)));
      dd[idx + 3] = 255;
      const hv = Math.max(0, Math.min(255, Math.round(n * 255)));
      bd[idx] = bd[idx + 1] = bd[idx + 2] = hv;
      bd[idx + 3] = 255;
    }
  }
  dctx.putImageData(dImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  let s = st.seed;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  // Tectonic chasms / coronae (Miranda Verona Rupes, Ariel Kachina Chasmata, Titania Messina Chasma)
  for (let i = 0; i < st.canyons; i++) {
    const x1 = rand() * W, y1 = (0.15 + rand() * 0.7) * H;
    const x2 = x1 + (rand() - 0.5) * 240, y2 = y1 + (rand() - 0.5) * 110;
    dctx.strokeStyle = 'rgba(28, 26, 28, 0.45)';
    dctx.lineWidth = 2 + rand() * 4;
    dctx.beginPath(); dctx.moveTo(x1, y1); dctx.lineTo(x2, y2); dctx.stroke();
    bctx.strokeStyle = 'rgba(15, 15, 15, 0.75)';
    bctx.lineWidth = 3 + rand() * 4;
    bctx.beginPath(); bctx.moveTo(x1, y1); bctx.lineTo(x2, y2); bctx.stroke();
  }

  // Impact craters + bright icy rays
  for (let i = 0; i < st.craters; i++) {
    const cx = rand() * W, cy = (0.08 + rand() * 0.84) * H, r = 3 + rand() * 24;
    const dg = dctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    dg.addColorStop(0.0, 'rgba(30, 30, 34, 0.42)');
    dg.addColorStop(0.82, 'rgba(220, 224, 232, 0.28)');
    dg.addColorStop(1.0, 'rgba(220, 224, 232, 0.0)');
    dctx.fillStyle = dg; dctx.beginPath(); dctx.arc(cx, cy, r, 0, Math.PI * 2); dctx.fill();

    const bg = bctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    bg.addColorStop(0.0, 'rgba(20, 20, 20, 0.65)');
    bg.addColorStop(0.88, 'rgba(235, 235, 235, 0.55)');
    bg.addColorStop(1.0, 'rgba(128, 128, 128, 0.0)');
    bctx.fillStyle = bg; bctx.beginPath(); bctx.arc(cx, cy, r, 0, Math.PI * 2); bctx.fill();
  }

  const maxAniso = renderer?.capabilities?.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;
  const map = new THREE.CanvasTexture(diffC);
  map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.anisotropy = maxAniso;
  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = THREE.RepeatWrapping; bumpMap.anisotropy = maxAniso;

  if (st.file) {
    const imgEl = new Image();
    imgEl.onload = () => {
      try {
        dctx.save(); dctx.globalAlpha = 0.88; dctx.drawImage(imgEl, 0, 0, W, H); dctx.restore();
        map.needsUpdate = true;
        console.log(`[URANUS HIRES] Loaded local Voyager 2 imagery for ${moonId}`);
      } catch (_e) {}
    };
    imgEl.src = `./assets/textures/uranus/${st.file}`;
  }
  return { map, bumpMap };
}

export function initUranusHiResEngine({ scene, renderer }) {
  if (window.__URANUS_HIRES_INIT || !scene || !renderer) return;
  window.__URANUS_HIRES_INIT = true;

  let modeIdx = 0;
  const uranusTexCache = {};
  const moonTexCache = {};
  let uranusMesh = null;
  const upgradedMoons = new Set();

  function bindTextureToMaterial(mat, diffuseTex, bumpTex = null) {
    if (!mat) return false;
    let bound = false;
    if (diffuseTex) diffuseTex.needsUpdate = true;
    if (bumpTex) bumpTex.needsUpdate = true;

    if ('map' in mat && !mat.isShaderMaterial) {
      mat.map = diffuseTex;
      if (bumpTex && 'bumpMap' in mat) { mat.bumpMap = bumpTex; mat.bumpScale = 0.03; }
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

  function extractBodyId(obj) {
    const ud = obj.userData || {};
    return String(ud.bodyId || ud.__spaceBodyId || ud.id || ud.body?.id || obj.name || '').toLowerCase().trim();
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

  function applyUranusMode(idx) {
    modeIdx = ((idx % URANUS_MODES.length) + URANUS_MODES.length) % URANUS_MODES.length;
    const mode = URANUS_MODES[modeIdx];
    if (!uranusTexCache[mode.id]) uranusTexCache[mode.id] = generateUranusTexture(renderer, mode.id);
    if (uranusMesh && uranusMesh.material) {
      const mats = Array.isArray(uranusMesh.material) ? uranusMesh.material : [uranusMesh.material];
      mats.forEach((m) => bindTextureToMaterial(m, uranusTexCache[mode.id]));
    }
    const btn = document.getElementById('btn-space-uranus-map');
    if (btn) btn.textContent = `♅ Map: ${mode.label}`;
    window.__URANUS_ACTIVE_MAP = mode;
  }

  function scanAndUpgradeBodies() {
    scene.traverse((obj) => {
      const id = extractBodyId(obj);
      if (!id) return;
      const cleanId = id.replace(/^(body_|space_)/, '');
      if (cleanId !== 'uranus' && !MOON_STYLES[cleanId]) return;

      const mesh = findPrimarySphereMesh(obj);
      if (!mesh || !mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

      if (cleanId === 'uranus' && !uranusMesh) {
        uranusMesh = mesh;
        applyUranusMode(modeIdx);
        console.log('[URANUS HIRES] Bound 2K surface to Uranus.');
      } else if (MOON_STYLES[cleanId] && !upgradedMoons.has(cleanId)) {
        if (!moonTexCache[cleanId]) moonTexCache[cleanId] = generateUranianMoonTextures(renderer, cleanId);
        mats.forEach((m) => bindTextureToMaterial(m, moonTexCache[cleanId].map, moonTexCache[cleanId].bumpMap));
        upgradedMoons.add(cleanId);
      }
    });
  }

  const btn = document.getElementById('btn-space-uranus-map');
  if (btn) btn.addEventListener('click', () => applyUranusMode(modeIdx + 1));

  const prevRender = renderer.render.bind(renderer);
  let ticks = 0;
  renderer.render = function renderWithUranusHiRes(scn, cam) {
    ticks++;
    if ((!uranusMesh || upgradedMoons.size < 6) && ticks % 20 === 0) scanAndUpgradeBodies();
    if (ticks % 15 === 0) {
      const b = document.getElementById('btn-space-uranus-map');
      if (b) {
        const fid = String(window.__SPACE_NAV?.getFocusId?.() || '').toLowerCase();
        b.style.display = fid === 'uranus' ? 'inline-block' : 'none';
      }
    }
    return prevRender(scn, cam);
  };
}
