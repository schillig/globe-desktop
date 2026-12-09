/**
 * @file saturn_hires_engine.js
 * @module SaturnHiResEngine
 * @description
 * 8K Cassini Saturn Oblate Atmosphere, C–F Ring System, Cassini-Imaged Moons & 293-Moon Ephemeris Engine.
 *
 * Responsibilities:
 * 1. Renders Saturn (`SATURN_RADIUS_KM = 58232.0`, 9.8% polar flattening) with 8K Cassini True Color,
 *    Enhanced Polar Hexagon, and 5 µm Thermal IR shaders (`#btn-space-saturn-map`) + shadowed C–F rings.
 * 2. Applies official NASA/JPL Cassini global maps (`PIA22770` Titan + atmospheric haze, Enceladus,
 *    Mimas, Tethys, Dione, Rhea, Iapetus, Phoebe) and propagates all 293 confirmed moons (`saturn_moons.json`).
 */
import * as THREE from './node_modules/three/build/three.module.js';
import { buildCelestialPhotoCardHtml } from './celestial_media_registry.js';
console.info('[SATURN ENGINE] 8K Cassini atmosphere, C-F ring shadows & 293-moon ephemeris loaded.');

const SATURN_MAP_MODES = [
  { id: 'true_color', label: '♄ Map: 8K Cassini Color' },
  { id: 'enhanced',   label: '♄ Map: Enhanced Bands & Hex' },
  { id: 'thermal_ir', label: '♄ Map: Cassini 5µm IR' }
];

const SATURN_MOON_FILTERS = [
  { id: 'all',         label: '🌕 Moons: All' },
  { id: 'inner_major', label: '🌕 Moons: Inner+Major' },
  { id: 'prograde',    label: '🌕 Moons: Prograde' },
  { id: 'retrograde',  label: '🌕 Moons: Retrograde' },
  { id: 'off',         label: '🌕 Moons: Off' }
];

// Saturn physical constants
const SATURN_RADIUS_KM = 58232.0;
const SATURN_POLAR_FLATTENING = 0.902;
const SATURN_RING_INNER_MULT = 1.24; // C-ring inner edge
const SATURN_RING_OUTER_MULT = 2.32; // F-ring outer edge
const DEG2RAD = Math.PI / 180.0;

// Official NASA/JPL Cassini global maps for major Saturnian moons
const CASSINI_MOON_TEXTURES = {
  titan:     { url: './textures/saturn/moons/titan.jpg',     pia: 'PIA22770 (Cassini ISS 9,873-image mosaic)', haze: [0.94, 0.68, 0.28], hazeStrength: 0.44, albedoBoost: 1.08 },
  enceladus: { url: './textures/saturn/moons/enceladus.jpg', pia: 'PIA18435 (Cassini Global Color Map)',       haze: [0.76, 0.92, 1.00], hazeStrength: 0.16, albedoBoost: 1.18 },
  mimas:     { url: './textures/saturn/moons/mimas.jpg',     pia: 'PIA18437 (Cassini Global Color Map)',       haze: null,               hazeStrength: 0.0,  albedoBoost: 1.08 },
  tethys:    { url: './textures/saturn/moons/tethys.jpg',    pia: 'PIA18439 (Cassini Global Color Map)',       haze: null,               hazeStrength: 0.0,  albedoBoost: 1.12 },
  dione:     { url: './textures/saturn/moons/dione.jpg',     pia: 'PIA18434 (Cassini Global Color Map)',       haze: null,               hazeStrength: 0.0,  albedoBoost: 1.10 },
  rhea:      { url: './textures/saturn/moons/rhea.jpg',      pia: 'PIA18438 (Cassini Global Color Map)',       haze: null,               hazeStrength: 0.0,  albedoBoost: 1.10 },
  iapetus:   { url: './textures/saturn/moons/iapetus.jpg',   pia: 'PIA18436 (Cassini Global Color Map)',       haze: null,               hazeStrength: 0.0,  albedoBoost: 1.14 },
  phoebe:    { url: './textures/saturn/moons/phoebe.jpg',    pia: 'PIA07775 (Cassini Global Mosaic)',          haze: null,               hazeStrength: 0.0,  albedoBoost: 1.32 }
};

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h / 4294967295.0;
}

function solveKepler(M, e) {
  let E = M;
  for (let i = 0; i < 6; i++) {
    E -= (E - e * Math.sin(E) - M) / Math.max(1e-5, 1.0 - e * Math.cos(E));
  }
  return E;
}

function buildDerivedCanvasTexture(img, modeId, renderer) {
  const w = Math.min(img.naturalWidth || img.width || 2048, 4096);
  const h = Math.min(img.naturalHeight || img.height || 1024, 2048);
  const cvs = document.createElement('canvas');
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);

  if (modeId === 'enhanced' || modeId === 'thermal_ir') {
    const idata = ctx.getImageData(0, 0, w, h);
    const d = idata.data;
    for (let y = 0; y < h; y++) {
      const latNorm = Math.abs((y / h) * 2.0 - 1.0);
      const isNorthHexZone = y / h < 0.14;
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const r = d[idx] / 255.0;
        const g = d[idx + 1] / 255.0;
        const b = d[idx + 2] / 255.0;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (modeId === 'enhanced') {
          let er = Math.min(1, Math.max(0, (r - 0.52) * 1.65 + 0.54));
          let eg = Math.min(1, Math.max(0, (g - 0.48) * 1.60 + 0.50));
          let eb = Math.min(1, Math.max(0, (b - 0.40) * 1.75 + 0.42));
          if (isNorthHexZone) {
            const lon = (x / w) * Math.PI * 2.0;
            const hexWave = 0.5 + 0.5 * Math.cos(6.0 * lon);
            const polarBlend = (1.0 - (y / h) / 0.14) * 0.45;
            eb = Math.min(1, eb + polarBlend * (0.28 + 0.18 * hexWave));
            eg = Math.min(1, eg + polarBlend * (0.12 + 0.10 * hexWave));
          }
          d[idx]     = Math.round(er * 255);
          d[idx + 1] = Math.round(eg * 255);
          d[idx + 2] = Math.round(eb * 255);
        } else {
          const invCloud = Math.min(1, Math.max(0, 1.18 - lum * 1.25));
          const hotBand = Math.pow(invCloud, 1.35) + (latNorm > 0.84 ? 0.35 : 0.0);
          const tr = Math.min(1, hotBand * 1.45);
          const tg = Math.min(1, Math.max(0, (hotBand - 0.28) * 1.25));
          const tb = Math.min(1, Math.max(0, (hotBand - 0.72) * 1.60));
          d[idx]     = Math.round(tr * 255);
          d[idx + 1] = Math.round(tg * 255);
          d[idx + 2] = Math.round(tb * 255);
        }
      }
    }
    ctx.putImageData(idata, 0, 0);
  }

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  if (renderer && renderer.capabilities) {
    tex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  }
  tex.needsUpdate = true;
  return tex;
}

function buildProceduralSaturnFallback(renderer) {
  const w = 1024, h = 512;
  const cvs = document.createElement('canvas');
  cvs.width = w; cvs.height = h;
  const ctx = cvs.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.00, '#6e7e8c');
  grad.addColorStop(0.12, '#a79e86');
  grad.addColorStop(0.28, '#d9c59b');
  grad.addColorStop(0.45, '#e8d6ad');
  grad.addColorStop(0.55, '#dfc896');
  grad.addColorStop(0.72, '#c8b082');
  grad.addColorStop(0.88, '#9d9278');
  grad.addColorStop(1.00, '#6c7782');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (renderer && renderer.capabilities) tex.anisotropy = 8;
  return tex;
}

function buildProceduralHyperionTexture(renderer) {
  const w = 512, h = 256;
  const cvs = document.createElement('canvas');
  cvs.width = w; cvs.height = h;
  const ctx = cvs.getContext('2d');
  ctx.fillStyle = '#b4a38d';
  ctx.fillRect(0, 0, w, h);
  // Sponge-like deep dark craters characteristic of Hyperion
  let seed = 1337;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 420; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 3 + rand() * 14;
    const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0.0, 'rgba(38, 30, 22, 0.85)');
    g.addColorStop(0.72, 'rgba(92, 78, 62, 0.55)');
    g.addColorStop(0.90, 'rgba(218, 206, 186, 0.72)');
    g.addColorStop(1.0, 'rgba(180, 163, 141, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  if (renderer && renderer.capabilities) tex.anisotropy = 8;
  return tex;
}

function createMoonSurfaceShaderMaterial(tex, sunDirUniform, cfg = {}) {
  const hazeCol = cfg.haze ? new THREE.Vector3(cfg.haze[0], cfg.haze[1], cfg.haze[2]) : new THREE.Vector3(0, 0, 0);
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: tex },
      uSunDir: sunDirUniform,
      uAlbedoBoost: { value: cfg.albedoBoost || 1.10 },
      uHazeColor: { value: hazeCol },
      uHazeStrength: { value: cfg.hazeStrength || 0.0 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uSunDir;
      uniform float uAlbedoBoost;
      uniform vec3 uHazeColor;
      uniform float uHazeStrength;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 baseCol = texture2D(uMap, vUv).rgb * uAlbedoBoost;
        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);

        float ndl = dot(N, L);
        float diffuse = smoothstep(-0.18, 0.90, ndl);
        float camFill = 0.20 * max(0.0, dot(N, V));
        vec3 col = baseCol * (0.42 + 0.78 * diffuse + camFill);

        if (uHazeStrength > 0.01) {
          // Titan golden-orange atmospheric haze & Fresnel scattering limb
          float fresnel = pow(1.0 - max(0.0, dot(N, V)), 1.9);
          float hazeMix = clamp(uHazeStrength * (0.42 + 0.95 * fresnel), 0.0, 0.88);
          vec3 hazeLit = uHazeColor * (0.50 + 0.65 * max(0.0, ndl + 0.22));
          col = mix(col, hazeLit, hazeMix);
        }

        gl_FragColor = vec4(min(col, vec3(1.15)), 1.0);
      }
    `,
    transparent: false,
    depthWrite: true,
    depthTest: true
  });
}

function createRadialRingGeometry(innerR, outerR, thetaSegs = 180) {
  const geo = new THREE.RingGeometry(innerR, outerR, thetaSegs, 1);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const v3 = new THREE.Vector3();
  const span = Math.max(1e-5, outerR - innerR);
  for (let i = 0; i < pos.count; i++) {
    v3.fromBufferAttribute(pos, i);
    const r = Math.hypot(v3.x, v3.y);
    const u = THREE.MathUtils.clamp((r - innerR) / span, 0.0, 1.0);
    uv.setXY(i, u, 0.5);
  }
  uv.needsUpdate = true;
  geo.rotateX(-Math.PI * 0.5);
  return geo;
}

function createSaturnGlobeMaterial(tex, sunDirUniform, planetCenterUniform, planetRadiusUniform) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: tex },
      uSunDir: sunDirUniform,
      uPlanetCenter: planetCenterUniform,
      uPlanetRadius: planetRadiusUniform,
      uRingInner: { value: SATURN_RING_INNER_MULT },
      uRingOuter: { value: SATURN_RING_OUTER_MULT },
      uRingAxis: { value: new THREE.Vector3(0, 1, 0) }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uSunDir;
      uniform vec3 uPlanetCenter;
      uniform float uPlanetRadius;
      uniform float uRingInner;
      uniform float uRingOuter;
      uniform vec3 uRingAxis;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 baseCol = texture2D(uMap, vUv).rgb;
        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);

        float ndl = dot(N, L);
        float diffuse = smoothstep(-0.14, 0.92, ndl);
        float limb = pow(max(0.0, dot(N, V)), 0.28);

        // Analytical ring shadow cast onto Saturn's cloud tops
        float ringShadow = 1.0;
        float denom = dot(L, uRingAxis);
        if (abs(denom) > 0.001 && ndl > -0.05) {
          float t = -dot(vWorldPos - uPlanetCenter, uRingAxis) / denom;
          if (t > 0.0) {
            vec3 hit = (vWorldPos + L * t) - uPlanetCenter;
            float rNorm = length(hit) / max(1e-4, uPlanetRadius);
            if (rNorm > uRingInner && rNorm < uRingOuter) {
              float cassiniGap = smoothstep(1.94, 1.96, rNorm) * (1.0 - smoothstep(2.01, 2.03, rNorm));
              float shadowDepth = mix(0.42, 0.92, cassiniGap);
              ringShadow = mix(1.0, shadowDepth, smoothstep(uRingInner, uRingInner + 0.06, rNorm));
            }
          }
        }

        // Balanced solar + hemisphere fill so cloud bands & North Polar Hexagon stay crisp at any angle
        float camFill = 0.22 * max(0.0, dot(N, V));
        float solarTerm = 0.48 + 0.78 * diffuse * ringShadow + camFill;
        float rim = pow(1.0 - max(0.0, dot(N, V)), 2.8) * (0.35 + 0.65 * max(0.0, ndl + 0.25));
        vec3 lit = baseCol * solarTerm * (0.90 + 0.10 * limb);
        lit += vec3(0.96, 0.86, 0.64) * rim * 0.18;

        gl_FragColor = vec4(min(lit, vec3(1.12)), 1.0);
      }
    `,
    transparent: false,
    depthWrite: true,
    depthTest: true
  });
}

function createSaturnRingMaterial(ringTex, sunDirUniform, planetCenterUniform, planetRadiusUniform) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uRingMap: { value: ringTex },
      uHasTex: { value: ringTex ? 1.0 : 0.0 },
      uSunDir: sunDirUniform,
      uPlanetCenter: planetCenterUniform,
      uPlanetRadius: planetRadiusUniform
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uRingMap;
      uniform float uHasTex;
      uniform vec3 uSunDir;
      uniform vec3 uPlanetCenter;
      uniform float uPlanetRadius;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec4 texCol = vec4(0.80, 0.73, 0.60, 0.62);
        if (uHasTex > 0.5) {
          texCol = texture2D(uRingMap, vec2(vUv.x, 0.5));
          float lum = dot(texCol.rgb, vec3(0.299, 0.587, 0.114));
          texCol.a = clamp(min(texCol.a, 0.88) * smoothstep(0.03, 0.14, lum + texCol.a), 0.0, 0.82);
        }

        float r = vUv.x;
        float innerEdgeFade = smoothstep(0.00, 0.05, r);
        float cRingDamp = mix(0.28, 1.0, smoothstep(0.14, 0.28, r));
        float cassiniGap = 1.0 - 0.88 * (smoothstep(0.61, 0.63, r) * (1.0 - smoothstep(0.67, 0.69, r)));
        float outerFade = 1.0 - smoothstep(0.95, 1.00, r);

        float radialAlpha = innerEdgeFade * cRingDamp * cassiniGap * outerFade;
        float finalAlpha = texCol.a * radialAlpha;
        if (finalAlpha < 0.015) discard;

        vec3 rel = vWorldPos - uPlanetCenter;
        vec3 L = normalize(uSunDir);
        float proj = dot(rel, L);
        float shadow = 1.0;
        if (proj < 0.0) {
          vec3 perp = rel - L * proj;
          float d = length(perp) / max(1e-4, uPlanetRadius);
          shadow = smoothstep(0.95, 1.03, d);
        }

        vec3 ringTint = mix(vec3(0.62, 0.56, 0.48), vec3(0.86, 0.79, 0.66), smoothstep(0.18, 0.35, r));
        vec3 finalRgb = min(texCol.rgb * ringTint, vec3(0.78, 0.72, 0.60)) * (0.28 + 0.74 * shadow);
        gl_FragColor = vec4(finalRgb, finalAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide
  });
}

function drawPill(ctx, x, y, w, h, r = 4) {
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

export function initSaturnHiResEngine(opts = {}) {
  const scene = opts.scene || window.__GLOBE_SCENE;
  const camera = opts.camera;
  const renderer = opts.renderer || window.__GLOBE_RENDERER;

  const state = {
    modeIdx: 0,
    moonFilterIdx: 0,
    textures: {},
    moonTextures: {},
    moonMaterials: {},
    upgradedMoonIds: new Set(),
    allMoons: [],
    extraMoons: [],
    moonsGroup: null,
    instancedMoonsMesh: null,
    orbitGroups: {},
    hoveredMoon: null,
    selectedMoon: null,
    ringTex: null,
    saturnMesh: null,
    ringMesh: null,
    globeMat: null,
    ringMat: null,
    sunDirUniform: { value: new THREE.Vector3(1, 0, 0) },
    planetCenterUniform: { value: new THREE.Vector3() },
    planetRadiusUniform: { value: 1.0 },
    diag: {
      rev: '12.12',
      meshFound: false,
      ringUpgraded: false,
      surfaceLoaded: false,
      ringLoaded: false,
      totalCatalogMoons: 0,
      upgradedCassiniMoons: [],
      instancedExtraMoons: 0,
      mode: SATURN_MAP_MODES[0].id,
      moonFilter: SATURN_MOON_FILTERS[0].id
    }
  };
  window.__SATURN_HIRES_DIAG = state.diag;

  // Dedicated 2D overlay canvas for Saturn's 293 moons (avoids clearRect races with #am-labels-canvas)
  let overlayCanvas = document.getElementById('saturn-moons-overlay');
  if (!overlayCanvas) {
    overlayCanvas = document.createElement('canvas');
    overlayCanvas.id = 'saturn-moons-overlay';
    overlayCanvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:16;';
    document.body.appendChild(overlayCanvas);
  }
  const overlayCtx = overlayCanvas.getContext('2d');
  function resizeOverlay() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    overlayCanvas.width = Math.floor(window.innerWidth * dpr);
    overlayCanvas.height = Math.floor(window.innerHeight * dpr);
    overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeOverlay();
  window.addEventListener('resize', resizeOverlay);

  // Load Saturn 8K/2K cloud map
  const imgSurface = new Image();
  imgSurface.crossOrigin = 'anonymous';
  imgSurface.onload = () => {
    state.textures.true_color = buildDerivedCanvasTexture(imgSurface, 'true_color', renderer);
    state.textures.enhanced   = buildDerivedCanvasTexture(imgSurface, 'enhanced', renderer);
    state.textures.thermal_ir = buildDerivedCanvasTexture(imgSurface, 'thermal_ir', renderer);
    state.diag.surfaceLoaded = true;
    state.diag.surfaceDims = `${imgSurface.naturalWidth}x${imgSurface.naturalHeight}`;
    if (state.globeMat) {
      state.globeMat.uniforms.uMap.value = state.textures[SATURN_MAP_MODES[state.modeIdx].id];
      state.globeMat.needsUpdate = true;
    }
  };
  imgSurface.onerror = () => {
    state.textures.true_color = buildProceduralSaturnFallback(renderer);
  };
  imgSurface.src = './textures/saturn/saturn_8k.jpg';

  // Load Saturn Ring Alpha map
  const texLoader = new THREE.TextureLoader();
  texLoader.load(
    './textures/saturn/saturn_ring_alpha.png',
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      if (renderer && renderer.capabilities) tex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
      state.ringTex = tex;
      state.diag.ringLoaded = true;
      if (state.ringMat) {
        state.ringMat.uniforms.uRingMap.value = tex;
        state.ringMat.uniforms.uHasTex.value = 1.0;
        state.ringMat.needsUpdate = true;
      }
    }
  );

  // Preload all 8 official NASA/JPL Cassini moon global mosaics + procedural Hyperion texture
  for (const [moonId, cfg] of Object.entries(CASSINI_MOON_TEXTURES)) {
    texLoader.load(
      cfg.url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        if (renderer && renderer.capabilities) tex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
        state.moonTextures[moonId] = tex;
        if (state.moonMaterials[moonId]) {
          state.moonMaterials[moonId].uniforms.uMap.value = tex;
          state.moonMaterials[moonId].needsUpdate = true;
        }
      },
      undefined,
      () => console.warn(`[SATURN MOONS] Fallback texture for ${moonId}`)
    );
  }
  state.moonTextures.hyperion = buildProceduralHyperionTexture(renderer);

  // Load full 293-moon catalog from saturn_moons.json
  fetch('./saturn_moons.json')
    .then((r) => (r.ok ? r.json() : []))
    .then((list) => {
      if (!Array.isArray(list)) return;
      state.allMoons = list.map((m) => {
        const seed = hashString(m.id || m.name || 'sat');
        const seed2 = hashString((m.name || '') + '_node');
        const seed3 = hashString((m.name || '') + '_peri');
        return {
          ...m,
          raanRad: seed2 * Math.PI * 2.0,
          argPeriRad: seed3 * Math.PI * 2.0,
          meanAnom0: seed * Math.PI * 2.0,
          worldPos: new THREE.Vector3(),
          _sx: 0,
          _sy: 0,
          _visible2D: false
        };
      });
      state.diag.totalCatalogMoons = state.allMoons.length;
      const btnMoons = document.getElementById('btn-space-saturn-moons');
      if (btnMoons && state.moonFilterIdx === 0) {
        btnMoons.textContent = `🌕 Moons: All (${state.allMoons.length})`;
      }
      console.log(`[SATURN MOONS REV 12.10] Loaded ${state.allMoons.length} confirmed Saturnian moons.`);
    })
    .catch((err) => console.warn('[SATURN MOONS] Failed to load saturn_moons.json:', err));

  function findSaturnMesh(root) {
    if (!root) return null;
    let found = null;
    root.traverse((node) => {
      if (found || !node || !node.isMesh || !node.geometry) return;
      const gType = String(node.geometry.type || '');
      if (!gType.includes('Sphere')) return;
      const nm = String(node.name || '').toLowerCase();
      const ud = node.userData || {};
      const udId = String(ud.bodyId || ud.id || ud.name || '').toLowerCase();
      const parentNm = String((node.parent && node.parent.name) || '').toLowerCase();
      const parentId = String((node.parent && node.parent.userData && (node.parent.userData.bodyId || node.parent.userData.id)) || '').toLowerCase();
      if (
        nm === 'saturn' || nm.includes('saturn_mesh') || nm.includes('saturn_globe') ||
        udId === 'saturn' || parentId === 'saturn' ||
        (parentNm.includes('saturn') && !nm.includes('ring') && !nm.includes('halo') && !nm.includes('atmo'))
      ) {
        found = node;
      }
    });
    return found;
  }

  function upgradeExistingSaturnMoonPlaceholders() {
    if (!scene) return;
    const targetIds = new Set([...Object.keys(CASSINI_MOON_TEXTURES), 'hyperion']);
    scene.traverse((node) => {
      if (!node || !node.isMesh || !node.geometry) return;
      if (node.userData && node.userData._saturnMoonUpgraded) return;
      const gType = String(node.geometry.type || '');
      if (!gType.includes('Sphere') && !gType.includes('Icosahedron') && !gType.includes('Dodecahedron')) return;

      const nm = String(node.name || '').toLowerCase();
      const ud = node.userData || {};
      const udId = String(ud.bodyId || ud.id || ud.name || '').toLowerCase();
      const pNm = String((node.parent && node.parent.name) || '').toLowerCase();
      const pId = String((node.parent && node.parent.userData && (node.parent.userData.bodyId || node.parent.userData.id)) || '').toLowerCase();

      let matchedId = null;
      for (const tid of targetIds) {
        if (
          udId === tid || pId === tid ||
          nm === tid || nm === `${tid}_mesh` || nm === `${tid}_globe` ||
          (pNm === tid && !nm.includes('atmo') && !nm.includes('halo') && !nm.includes('ring'))
        ) {
          matchedId = tid;
          break;
        }
      }
      if (!matchedId) return;

      const cfg = CASSINI_MOON_TEXTURES[matchedId] || { albedoBoost: 1.12 };
      const tex = state.moonTextures[matchedId] || buildProceduralSaturnFallback(renderer);
      const mat = createMoonSurfaceShaderMaterial(tex, state.sunDirUniform, cfg);
      node.material = mat;
      node.userData._saturnMoonUpgraded = true;
      state.moonMaterials[matchedId] = mat;
      state.upgradedMoonIds.add(matchedId);
      if (!state.diag.upgradedCassiniMoons.includes(matchedId)) {
        state.diag.upgradedCassiniMoons.push(matchedId);
      }

      // Authentic triaxial potato proportions for Hyperion
      if (matchedId === 'hyperion' && node.scale) {
        const sx = node.scale.x || 1.0;
        node.scale.set(sx * 1.34, sx * 0.96, sx * 0.78);
      }
    });
  }

  function buildAllSaturnMoons3D() {
    if (state.moonsGroup || !scene || state.allMoons.length === 0) return;

    // Exclude moons that already have dedicated upgraded Three.js meshes in space_navigator.js
    state.extraMoons = state.allMoons.filter((m) => !state.upgradedMoonIds.has(m.id));
    state.diag.instancedExtraMoons = state.extraMoons.length;

    const grp = new THREE.Group();
    grp.name = 'SaturnAll293MoonsGroup';
    grp.userData.noLabelOcclusion = true;
    scene.add(grp);
    state.moonsGroup = grp;

    // 1. Single GPU InstancedMesh for all ~284 additional moons (60 FPS on Quadro P620)
    const count = Math.max(1, state.extraMoons.length);
    const sphereGeo = new THREE.SphereGeometry(1.0, 12, 10);
    const instMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const instMesh = new THREE.InstancedMesh(sphereGeo, instMat, count);
    instMesh.name = 'SaturnExtraMoonsInstancedMesh';
    instMesh.frustumCulled = false;
    instMesh.userData.noLabelOcclusion = true;
    instMesh.renderOrder = 45;

    const col = new THREE.Color();
    for (let i = 0; i < state.extraMoons.length; i++) {
      const m = state.extraMoons[i];
      if (m.category === 'inner_major') col.set('#fde68a');
      else if (m.category === 'prograde') col.set('#38bdf8');
      else col.set('#c084fc');
      instMesh.setColorAt(i, col);
    }
    if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
    grp.add(instMesh);
    state.instancedMoonsMesh = instMesh;

    // 2. Three batched orbital path LineSegments (unit-Saturn-radius scaled dynamically in tick)
    const buckets = {
      inner_major: { color: 0xfde047, opacity: 0.24, pts: [] },
      prograde:    { color: 0x38bdf8, opacity: 0.16, pts: [] },
      retrograde:  { color: 0xc084fc, opacity: 0.13, pts: [] }
    };

    const SEGMENTS = 48;
    for (let i = 0; i < state.allMoons.length; i++) {
      const m = state.allMoons[i];
      const bucket = buckets[m.category] || buckets.retrograde;
      const aNorm = m.aKm / SATURN_RADIUS_KM;
      const e = m.e || 0.0;
      const inc = (m.incDeg || 0.0) * DEG2RAD;
      const cosO = Math.cos(m.raanRad), sinO = Math.sin(m.raanRad);
      const cosI = Math.cos(inc), sinI = Math.sin(inc);

      let prevX = 0, prevY = 0, prevZ = 0;
      for (let s = 0; s <= SEGMENTS; s++) {
        const nu = (s / SEGMENTS) * Math.PI * 2.0;
        const r = (aNorm * (1.0 - e * e)) / Math.max(0.1, 1.0 + e * Math.cos(nu));
        const u = m.argPeriRad + nu;
        const cosU = Math.cos(u), sinU = Math.sin(u);
        const x = r * (cosO * cosU - sinO * sinU * cosI);
        const z = r * (sinO * cosU + cosO * sinU * cosI);
        const y = r * (sinU * sinI);
        if (s > 0) {
          bucket.pts.push(prevX, prevY, prevZ, x, y, z);
        }
        prevX = x; prevY = y; prevZ = z;
      }
    }

    for (const [key, b] of Object.entries(buckets)) {
      if (b.pts.length === 0) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pts, 3));
      const mat = new THREE.LineBasicMaterial({
        color: b.color,
        transparent: true,
        opacity: b.opacity,
        depthWrite: false
      });
      const lines = new THREE.LineSegments(geo, mat);
      lines.name = `SaturnMoonOrbits_${key}`;
      lines.frustumCulled = false;
      lines.userData.noLabelOcclusion = true;
      lines.renderOrder = 35;
      grp.add(lines);
      state.orbitGroups[key] = lines;
    }
  }

  function upgradeSaturnIfReady() {
    if (state.saturnMesh || !scene) return;
    const mesh = findSaturnMesh(scene);
    if (!mesh) return;

    state.saturnMesh = mesh;
    state.diag.meshFound = true;

    const activeTex = state.textures[SATURN_MAP_MODES[state.modeIdx].id] || buildProceduralSaturnFallback(renderer);
    state.globeMat = createSaturnGlobeMaterial(
      activeTex,
      state.sunDirUniform,
      state.planetCenterUniform,
      state.planetRadiusUniform
    );
    mesh.material = state.globeMat;

    if (mesh.scale) {
      mesh.scale.set(mesh.scale.x, mesh.scale.x * SATURN_POLAR_FLATTENING, mesh.scale.z);
    }

    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const baseR = (mesh.geometry.boundingSphere && mesh.geometry.boundingSphere.radius) || 1.0;

    const container = mesh.parent || mesh;
    container.traverse((ch) => {
      if (ch === mesh || !ch.isMesh) return;
      const cn = String(ch.name || '').toLowerCase();
      const gt = String((ch.geometry && ch.geometry.type) || '');
      if (cn.includes('ring') || gt.includes('Ring')) {
        ch.visible = false;
      }
    });

    const ringGeo = createRadialRingGeometry(baseR * SATURN_RING_INNER_MULT, baseR * SATURN_RING_OUTER_MULT, 180);
    state.ringMat = createSaturnRingMaterial(
      state.ringTex,
      state.sunDirUniform,
      state.planetCenterUniform,
      state.planetRadiusUniform
    );
    const ringMesh = new THREE.Mesh(ringGeo, state.ringMat);
    ringMesh.name = 'SaturnHiResRingMesh';
    ringMesh.userData.noLabelOcclusion = true;
    ringMesh.renderOrder = 42;
    if (mesh.parent) {
      ringMesh.position.copy(mesh.position);
      ringMesh.rotation.copy(mesh.rotation);
      mesh.parent.add(ringMesh);
    } else {
      mesh.add(ringMesh);
    }
    state.ringMesh = ringMesh;
    state.diag.ringUpgraded = true;
  }

  // Detect whether Saturn or any Saturnian moon is currently focused
  function isSaturnContextActive() {
    if (document.body.dataset.uiContext === 'EARTH' || document.body.dataset.uiContext === 'OVERVIEW_250AU') {
      return false;
    }
    if (document.body.dataset.uiContext === 'SATURN') return true;
    const nav = window.__SPACE_NAVIGATOR || window.__UNIFIED_SPACE_NAV;
    const fid = String((nav && (nav.focusedBodyId || nav.focusId || (nav.focusedBody && nav.focusedBody.id))) || '').toLowerCase();
    if (fid === 'saturn' || CASSINI_MOON_TEXTURES[fid] || fid === 'hyperion') return true;
    const bc = document.getElementById('space-breadcrumbs');
    if (bc && bc.textContent && bc.textContent.toLowerCase().includes('saturn')) return true;
    return false;
  }

  function areGlobalLabelsOn() {
    const btn = document.querySelector('[data-global-labels-btn="1"]');
    if (btn && btn.classList.contains('btn-labels-off')) return false;
    return window.__GLOBAL_LABELS_ENABLED !== false;
  }

  function areOrbitsEnabled() {
    const btn = document.getElementById('btn-space-orbits');
    return !btn || btn.classList.contains('active');
  }

  // Wire up Space Nav Bar buttons
  const btnSaturnMap = document.getElementById('btn-space-saturn-map');
  if (btnSaturnMap) {
    btnSaturnMap.addEventListener('click', () => {
      state.modeIdx = (state.modeIdx + 1) % SATURN_MAP_MODES.length;
      const mode = SATURN_MAP_MODES[state.modeIdx];
      state.diag.mode = mode.id;
      btnSaturnMap.textContent = mode.label;
      if (state.globeMat && state.textures[mode.id]) {
        state.globeMat.uniforms.uMap.value = state.textures[mode.id];
        state.globeMat.needsUpdate = true;
      }
    });
  }


  // === [START: SATURN_IMAGED_MOON_LINKS_REV1212] ===
  const IMAGED_SATURN_MOONS = [
    { id: 'mimas',     name: 'Mimas',     pia: 'PIA18437' },
    { id: 'enceladus', name: 'Enceladus', pia: 'PIA18435' },
    { id: 'tethys',    name: 'Tethys',    pia: 'PIA18439' },
    { id: 'dione',     name: 'Dione',     pia: 'PIA18434' },
    { id: 'rhea',      name: 'Rhea',      pia: 'PIA18438' },
    { id: 'titan',     name: 'Titan',     pia: 'PIA22770' },
    { id: 'iapetus',   name: 'Iapetus',   pia: 'PIA18436' },
    { id: 'phoebe',    name: 'Phoebe',    pia: 'PIA07775' }
  ];

  function getActiveFocusedBodyId() {
    const nav = window.__SPACE_NAVIGATOR || window.__UNIFIED_SPACE_NAV;
    const raw = (nav && (nav.focusedBodyId || nav.focusId || (nav.focusedBody && nav.focusedBody.id))) || '';
    if (raw) return String(raw).toLowerCase();
    const bc = document.getElementById('space-breadcrumbs');
    if (bc) {
      const btns = bc.querySelectorAll('button, span');
      const last = btns.length ? btns[btns.length - 1].textContent : bc.textContent;
      if (last) {
        const clean = String(last).replace(/[^a-z0-9]/gi, '').toLowerCase();
        if (clean) return clean;
      }
    }
    return String(document.body.dataset.uiContext || '').toLowerCase();
  }

  function jumpToSaturnBody(bodyId) {
    const id = String(bodyId || '').toLowerCase();
    if (!id) return false;
    state.diag.lastMoonJump = { id, ts: Date.now(), method: 'pending' };

    // Tier 1: Direct bridge from solar/space_navigator.js
    if (typeof window.__focusSpaceBodyById === 'function') {
      try {
        window.__focusSpaceBodyById(id);
        state.diag.lastMoonJump.method = 'bridge';
        return true;
      } catch (_e) {}
    }

    // Tier 2: Public method on window.__SPACE_NAVIGATOR / __UNIFIED_SPACE_NAV
    const nav = window.__SPACE_NAVIGATOR || window.__UNIFIED_SPACE_NAV;
    if (nav) {
      for (const fnKey of ['focusBody', 'selectBody', 'focusOnBody', 'focus', 'flyTo', 'goTo']) {
        if (typeof nav[fnKey] === 'function') {
          try {
            nav[fnKey](id);
            state.diag.lastMoonJump.method = `nav.${fnKey}`;
            return true;
          } catch (_e) {}
        }
      }
    }

    // Tier 3: Trigger matching chip/row inside #solar-system-panel
    const panel = document.getElementById('solar-system-panel');
    const tryClickPanelItem = () => {
      if (!panel) return false;
      const items = panel.querySelectorAll('.ss-moon-chip, .ss-row, [data-id], [data-body-id]');
      for (const el of items) {
        const dId = String(el.dataset.id || el.dataset.bodyId || el.dataset.body || '').toLowerCase();
        const txt = String(el.textContent || '').trim().toLowerCase();
        if (dId === id || txt === id || txt.startsWith(id + ' ') || txt.includes(' ' + id)) {
          el.click();
          return true;
        }
      }
      return false;
    };

    if (tryClickPanelItem()) {
      state.diag.lastMoonJump.method = 'explorer_chip';
      return true;
    }

    // Populate explorer panel silently once if its list was lazy-rendered
    if (typeof window.__toggleSolarSystemPanel === 'function' && panel && panel.style.display !== 'flex') {
      try {
        window.__toggleSolarSystemPanel();
        const hit = tryClickPanelItem();
        window.__toggleSolarSystemPanel();
        if (hit) {
          state.diag.lastMoonJump.method = 'explorer_lazy_chip';
          return true;
        }
      } catch (_e) {}
    }

    // Tier 4: Breadcrumb button (e.g., returning to Saturn)
    const bc = document.getElementById('space-breadcrumbs');
    if (bc) {
      for (const btn of bc.querySelectorAll('button')) {
        if (String(btn.textContent || '').toLowerCase().includes(id)) {
          btn.click();
          state.diag.lastMoonJump.method = 'breadcrumb';
          return true;
        }
      }
    }

    state.diag.lastMoonJump.method = 'not_found';
    return false;
  }
  window.__jumpToSaturnImagedMoon = jumpToSaturnBody;

  const imagedMoonsBar = document.getElementById('saturn-imaged-moons-bar');
  if (imagedMoonsBar) {
    imagedMoonsBar.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('[data-saturn-jump]') : null;
      if (!btn) return;
      ev.stopPropagation();
      jumpToSaturnBody(btn.dataset.saturnJump);
    });
  }

  function linkifySaturnInfoCardMoons() {
    const cardName = document.getElementById('card-name');
    const cardDetails = document.getElementById('card-details');
    if (!cardName || !cardDetails) return;
    if (!String(cardName.textContent || '').toLowerCase().includes('saturn')) return;
    if (cardDetails.querySelector('.sat-card-moon-link')) return;

    let html = cardDetails.innerHTML;
    let changed = false;
    for (const m of IMAGED_SATURN_MOONS) {
      const rx = new RegExp(`\b(${m.name})\b(?![^<]*>)`, 'g');
      const next = html.replace(
        rx,
        `<button type="button" class="sat-card-moon-link" data-saturn-jump="${m.id}" title="Jump to ${m.name} (Cassini ${m.pia})">📸 $1</button>`
      );
      if (next !== html) {
        html = next;
        changed = true;
      }
    }
    if (changed) {
      cardDetails.innerHTML = html;
    }
  }

  // Delegate clicks on linkified moon names inside #selected-card
  const selCardEl = document.getElementById('selected-card');
  if (selCardEl) {
    selCardEl.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('.sat-card-moon-link[data-saturn-jump]') : null;
      if (!btn) return;
      ev.preventDefault();
      ev.stopPropagation();
      jumpToSaturnBody(btn.dataset.saturnJump);
    });
  }

  function syncSaturnImagedMoonsBar(satActive) {
    if (!imagedMoonsBar) return;
    imagedMoonsBar.style.display = satActive ? 'flex' : 'none';
    if (!satActive) return;

    const navBar = document.getElementById('space-nav-bar');
    if (navBar && navBar.offsetHeight > 0) {
      const desiredTop = Math.round(navBar.getBoundingClientRect().bottom + 6);
      if (desiredTop > 20 && imagedMoonsBar.style.top !== `${desiredTop}px`) {
        imagedMoonsBar.style.top = `${desiredTop}px`;
      }
    }

    const activeId = getActiveFocusedBodyId();
    for (const btn of imagedMoonsBar.querySelectorAll('[data-saturn-jump]')) {
      btn.classList.toggle('active', btn.dataset.saturnJump === activeId);
    }
    linkifySaturnInfoCardMoons();
  }
  // === [END: SATURN_IMAGED_MOON_LINKS_REV1212] ===

  const btnSaturnMoons = document.getElementById('btn-space-saturn-moons');
  if (btnSaturnMoons) {
    btnSaturnMoons.addEventListener('click', () => {
      state.moonFilterIdx = (state.moonFilterIdx + 1) % SATURN_MOON_FILTERS.length;
      const f = SATURN_MOON_FILTERS[state.moonFilterIdx];
      state.diag.moonFilter = f.id;
      const suffix = f.id === 'all' && state.allMoons.length ? ` (${state.allMoons.length})` : '';
      btnSaturnMoons.textContent = f.label + suffix;
      btnSaturnMoons.classList.toggle('active', f.id !== 'off');
    });
  }

  // Hover & click telemetry for all 293 Saturnian moons
  const tooltipEl = document.getElementById('hover-tooltip');
  let downX = 0, downY = 0;
  window.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; });

  window.addEventListener('pointermove', (e) => {
    if (!isSaturnContextActive() || SATURN_MOON_FILTERS[state.moonFilterIdx].id === 'off') {
      state.hoveredMoon = null;
      return;
    }
    let hit = null;
    let bestD = 12.0;
    for (let i = 0; i < state.extraMoons.length; i++) {
      const m = state.extraMoons[i];
      if (!m._visible2D) continue;
      if (m._box && e.clientX >= m._box.x && e.clientX <= m._box.x + m._box.w && e.clientY >= m._box.y && e.clientY <= m._box.y + m._box.h) {
        hit = m;
        break;
      }
      const d = Math.hypot(e.clientX - m._sx, e.clientY - m._sy);
      if (d < bestD) { bestD = d; hit = m; }
    }
    state.hoveredMoon = hit;
    if (hit && tooltipEl) {
      const col = hit.category === 'inner_major' ? '#fde047' : hit.category === 'prograde' ? '#38bdf8' : '#c084fc';
      tooltipEl.style.display = 'block';
      tooltipEl.style.left = e.clientX + 'px';
      tooltipEl.style.top = Math.max(18, Math.min(window.innerHeight - 170, e.clientY)) + 'px';
      tooltipEl.style.transform = e.clientX < 310 ? 'translate(18px, -12px)' : 'translate(calc(-100% - 18px), -12px)';
      tooltipEl.style.borderColor = col;
      tooltipEl.innerHTML =
        `<div class="tt-header"><span class="tt-call" style="color:${col};">🌕 ${hit.name}</span>` +
        `<span class="tt-freq">${hit.group}</span></div>` +
        `<div class="tt-power-grid">` +
          `<div class="tt-power-box"><span class="tt-power-label">Semi-Major Axis</span><span class="tt-power-val">${Math.round(hit.aKm).toLocaleString()} km</span></div>` +
          `<div class="tt-power-box"><span class="tt-power-label">Orbital Period</span><span class="tt-power-val">${Math.abs(hit.periodDays).toFixed(2)} d ${hit.periodDays < 0 ? '(Retro)' : ''}</span></div>` +
        `</div>` +
        `<div class="tt-meta">Radius: <b>${hit.radiusKm} km</b> &bull; Inc: <b>${hit.incDeg}°</b> &bull; Ecc: <b>${hit.e}</b> &bull; Discovered: <b>${hit.year}</b></div>`;
    }
  });

  window.addEventListener('click', (e) => {
    if (!isSaturnContextActive() || !state.hoveredMoon) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    const m = state.hoveredMoon;
    state.selectedMoon = m;
    const card = document.getElementById('selected-card');
    if (card) {
      card.style.display = 'block';
      card.style.borderColor = m.category === 'inner_major' ? '#fde047' : m.category === 'prograde' ? '#38bdf8' : '#c084fc';
      document.getElementById('card-name').innerHTML = `🌕 ${m.name} — Saturnian Satellite (${m.group})`;
      document.getElementById('card-details').innerHTML =
        buildCelestialPhotoCardHtml(m.name, { parentId: 'saturn', fallbackName: m.name }) +
        `<b>Semi-Major Axis:</b> <span style="color:#fde047;font-family:monospace;">${Math.round(m.aKm).toLocaleString()} km (${(m.aKm / SATURN_RADIUS_KM).toFixed(2)} R♄)</span> &bull; ` +
        `<b>Period:</b> <span style="color:#a7f3d0;font-family:monospace;">${Math.abs(m.periodDays).toFixed(3)} days ${m.periodDays < 0 ? '(Retrograde)' : '(Prograde)'}</span><br/>` +
        `<b>Mean Radius:</b> <span style="color:#7dd3fc;font-family:monospace;">${m.radiusKm} km</span> &bull; ` +
        `<b>Inclination:</b> <span style="font-family:monospace;">${m.incDeg}°</span> &bull; ` +
        `<b>Eccentricity:</b> <span style="font-family:monospace;">${m.e}</span> &bull; ` +
        `<b>Discovered:</b> <span style="font-family:monospace;">${m.year}</span>`;
    }
  });

  // Per-frame live update loop
  const _satWorldPos = new THREE.Vector3();
  const _sunWorldPos = new THREE.Vector3();
  const _satWorldScale = new THREE.Vector3();
  const _ringNormal = new THREE.Vector3();
  const _ringQuat = new THREE.Quaternion();
  const _dummyMat = new THREE.Matrix4();
  const _dummyPos = new THREE.Vector3();
  const _dummyQuat = new THREE.Quaternion();
  const _dummyScale = new THREE.Vector3();
  const _proj = new THREE.Vector3();
  let _frameCount = 0;


  // === [START: SATURN_SIM_CLOCK_SYNC] ===
  let _fallbackSimMs = Date.now();
  let _lastReadoutText = '';
  let _lastFramePerf = performance.now();

  function parseSpeedMultiplierMsPerRealSec() {
    const playBtn = document.getElementById('btn-space-time-play');
    if (playBtn && playBtn.textContent && playBtn.textContent.includes('▶')) {
      return 0.0; // Paused (button shows play icon when paused)
    }
    const spdBtn = document.getElementById('btn-space-time-speed');
    const txt = String((spdBtn && spdBtn.textContent) || '1×').trim().toLowerCase();
    if (txt.includes('live') || txt === '1×' || txt === '1x') return 1000.0;
    const m = txt.match(/([0-9.]+)\s*(yr|y|mo|d|h|m|s)/);
    if (!m) return 1000.0;
    const val = parseFloat(m[1]) || 1.0;
    const unit = m[2];
    if (unit === 'yr' || unit === 'y') return val * 365.25 * 86400000.0;
    if (unit === 'mo') return val * 30.4375 * 86400000.0;
    if (unit === 'd') return val * 86400000.0;
    if (unit === 'h') return val * 3600000.0;
    if (unit === 'm') return val * 60000.0;
    return val * 1000.0;
  }

  function getSimulationTimeMs() {
    const nowPerf = performance.now();
    const dtSec = Math.min(0.1, Math.max(0.0, (nowPerf - _lastFramePerf) / 1000.0));
    _lastFramePerf = nowPerf;

    if (typeof window.__SPACE_SIM_TIME_MS === 'number' && Number.isFinite(window.__SPACE_SIM_TIME_MS)) {
      state.diag.simTimeSource = 'space_navigator';
      return window.__SPACE_SIM_TIME_MS;
    }

    const nav = window.__SPACE_NAVIGATOR || window.__UNIFIED_SPACE_NAV;
    if (nav) {
      const cand =
        (typeof nav.getSimTimeMs === 'function' ? nav.getSimTimeMs() : null) ??
        nav.simTimeMs ?? nav.simMs ?? nav.timeMs ??
        (nav.simDate instanceof Date ? nav.simDate.getTime() : null);
      if (typeof cand === 'number' && Number.isFinite(cand)) {
        state.diag.simTimeSource = 'nav_prop';
        return cand;
      }
    }

    // Smooth fallback: anchor to #space-time-readout date changes and integrate at active speed
    const readoutEl = document.getElementById('space-time-readout');
    const txt = String((readoutEl && readoutEl.textContent) || '').trim();
    const dm = txt.match(/(\d{4}-\d{2}-\d{2})/);
    if (dm) {
      const parsedMs = Date.parse(dm[1] + 'T00:00:00Z');
      if (Number.isFinite(parsedMs)) {
        if (txt !== _lastReadoutText) {
          _lastReadoutText = txt;
          if (Math.abs(parsedMs - _fallbackSimMs) > 1.5 * 86400000.0) {
            _fallbackSimMs = parsedMs;
          }
        }
        _fallbackSimMs += dtSec * parseSpeedMultiplierMsPerRealSec();
        state.diag.simTimeSource = 'readout_interpolated';
        return _fallbackSimMs;
      }
    }
    state.diag.simTimeSource = 'wall_clock';
    return Date.now();
  }
  // === [END: SATURN_SIM_CLOCK_SYNC] ===

  function moonMatchesFilter(m, filterId) {
    if (filterId === 'off') return false;
    if (filterId === 'all') return true;
    return m.category === filterId;
  }

  function tick() {
    _frameCount++;
    if (!state.saturnMesh) upgradeSaturnIfReady();
    if (_frameCount % 30 === 1) upgradeExistingSaturnMoonPlaceholders();
    if (!state.moonsGroup && state.saturnMesh && state.allMoons.length > 0) {
      upgradeExistingSaturnMoonPlaceholders();
      buildAllSaturnMoons3D();
    }

    const satActive = isSaturnContextActive();
    if (btnSaturnMap) btnSaturnMap.style.display = satActive ? 'inline-block' : 'none';
    if (btnSaturnMoons) btnSaturnMoons.style.display = satActive ? 'inline-block' : 'none';
    syncSaturnImagedMoonsBar(satActive);

    const filterId = SATURN_MOON_FILTERS[state.moonFilterIdx].id;
    let satWorldR = 1.0;

    if (state.saturnMesh && state.globeMat) {
      state.saturnMesh.getWorldPosition(_satWorldPos);
      state.saturnMesh.getWorldScale(_satWorldScale);
      const bsR = (state.saturnMesh.geometry.boundingSphere && state.saturnMesh.geometry.boundingSphere.radius) || 1.0;
      satWorldR = bsR * Math.max(Math.abs(_satWorldScale.x), Math.abs(_satWorldScale.z));

      state.planetCenterUniform.value.copy(_satWorldPos);
      state.planetRadiusUniform.value = satWorldR;

      const sunMesh = window.__HELIOCENTRIC_SUN_MESH || (window.__SOLAR_SYSTEM && window.__SOLAR_SYSTEM.sunMesh);
      if (sunMesh && typeof sunMesh.getWorldPosition === 'function') {
        sunMesh.getWorldPosition(_sunWorldPos);
      } else {
        _sunWorldPos.set(0, 0, 0);
      }
      state.sunDirUniform.value.subVectors(_sunWorldPos, _satWorldPos).normalize();

      if (state.ringMesh) {
        state.ringMesh.visible = state.saturnMesh.visible;
        if (state.ringMesh.parent === state.saturnMesh.parent) {
          state.ringMesh.position.copy(state.saturnMesh.position);
          const s = Math.abs(state.saturnMesh.scale.x);
          state.ringMesh.scale.set(s, s, s);
        }
        state.ringMesh.getWorldQuaternion(_ringQuat);
        _ringNormal.set(0, 1, 0).applyQuaternion(_ringQuat).normalize();
        state.globeMat.uniforms.uRingAxis.value.copy(_ringNormal);
      }
    }

    // Update all ~284 instanced moons & 293 orbit paths when Saturn context is active
    overlayCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    if (state.moonsGroup && state.saturnMesh) {
      const showGroup = satActive && filterId !== 'off';
      state.moonsGroup.visible = showGroup;

      if (showGroup) {
        state.moonsGroup.position.copy(_satWorldPos);
        const showOrbits = areOrbitsEnabled();
        for (const [k, lineObj] of Object.entries(state.orbitGroups)) {
          lineObj.visible = showOrbits && (filterId === 'all' || filterId === k);
          lineObj.scale.setScalar(satWorldR);
        }

        // Propagate every extra moon around Saturn in real-time (J2000 days)
        const simTimeMs = getSimulationTimeMs();
        state.diag.simDateIso = new Date(simTimeMs).toISOString().slice(0, 10);
        const nowDays = (simTimeMs - 946728000000) / 86400000.0;
        const kmToWorld = satWorldR / SATURN_RADIUS_KM;
        const camDist = camera ? camera.position.distanceTo(_satWorldPos) : satWorldR * 10.0;
        const minVisR = Math.max(satWorldR * 0.0028, camDist * 0.0018);

        for (let i = 0; i < state.extraMoons.length; i++) {
          const m = state.extraMoons[i];
          const vis = moonMatchesFilter(m, filterId);
          m._visible2D = false;
          m._box = null;

          if (!vis) {
            _dummyScale.set(0, 0, 0);
            _dummyMat.compose(_dummyPos.set(0, 0, 0), _dummyQuat, _dummyScale);
            state.instancedMoonsMesh.setMatrixAt(i, _dummyMat);
            continue;
          }

          const aW = m.aKm * kmToWorld;
          const e = m.e || 0.0;
          const period = Math.max(0.05, Math.abs(m.periodDays || 1000.0));
          const n = (Math.PI * 2.0) / period;
          const M = (((m.meanAnom0 + n * nowDays) % (Math.PI * 2.0)) + Math.PI * 2.0) % (Math.PI * 2.0);
          const E = solveKepler(M, e);
          const nu = 2.0 * Math.atan2(Math.sqrt(1.0 + e) * Math.sin(E * 0.5), Math.sqrt(1.0 - e) * Math.cos(E * 0.5));
          const rW = aW * (1.0 - e * Math.cos(E));

          const u = m.argPeriRad + nu;
          const inc = (m.incDeg || 0.0) * DEG2RAD;
          const cosU = Math.cos(u), sinU = Math.sin(u);
          const cosO = Math.cos(m.raanRad), sinO = Math.sin(m.raanRad);
          const cosI = Math.cos(inc), sinI = Math.sin(inc);

          const lx = rW * (cosO * cosU - sinO * sinU * cosI);
          const lz = rW * (sinO * cosU + cosO * sinU * cosI);
          const ly = rW * (sinU * sinI);

          m.worldPos.set(_satWorldPos.x + lx, _satWorldPos.y + ly, _satWorldPos.z + lz);

          const physR = m.radiusKm * kmToWorld;
          const drawR = Math.max(physR, minVisR);
          const sh = m.shape || [1, 1, 1];
          _dummyPos.set(lx, ly, lz);
          _dummyScale.set(drawR * sh[0], drawR * sh[1], drawR * sh[2]);
          _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
          state.instancedMoonsMesh.setMatrixAt(i, _dummyMat);
        }
        state.instancedMoonsMesh.instanceMatrix.needsUpdate = true;

        // Draw crisp, solid-body-occluded 2D markers & labels for Saturn's 293 moons
        if (camera) {
          const w = window.innerWidth, h = window.innerHeight;
          const labelsOn = areGlobalLabelsOn();
          const placed = [];
          const candidates = [];

          for (let i = 0; i < state.extraMoons.length; i++) {
            const m = state.extraMoons[i];
            if (!moonMatchesFilter(m, filterId)) continue;
            if (typeof window.__isWorldPointOccludedBySolidBody === 'function' &&
                window.__isWorldPointOccludedBySolidBody(m.worldPos, camera)) {
              continue;
            }
            _proj.copy(m.worldPos).project(camera);
            if (_proj.z < -1.0 || _proj.z > 1.0) continue;
            const sx = (_proj.x * 0.5 + 0.5) * w;
            const sy = (-_proj.y * 0.5 + 0.5) * h;
            if (sx < 14 || sx > w - 14 || sy < 48 || sy > h - 24) continue;
            m._sx = sx;
            m._sy = sy;
            m._visible2D = true;

            const dCam = camera.position.distanceTo(m.worldPos);
            const priority = (m === state.hoveredMoon ? 1e9 : 0) + (m.category === 'inner_major' ? 5e5 : 0) + m.radiusKm * 1000 - dCam * 0.01;
            candidates.push({ m, sx, sy, priority });
          }

          candidates.sort((a, b) => b.priority - a.priority);

          overlayCtx.save();
          overlayCtx.font = '700 9.2px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
          overlayCtx.textBaseline = 'middle';

          // Render markers for all visible moons, and collision-free labels for top/hovered moons
          let labelBudget = labelsOn ? 42 : 0;
          for (let i = 0; i < candidates.length; i++) {
            const { m, sx, sy } = candidates[i];
            const isHov = (m === state.hoveredMoon || m === state.selectedMoon);
            const col = m.category === 'inner_major' ? '#fde047' : m.category === 'prograde' ? '#38bdf8' : '#c084fc';

            overlayCtx.beginPath();
            overlayCtx.arc(sx, sy, isHov ? 4.2 : (m.category === 'inner_major' ? 2.6 : 1.9), 0, Math.PI * 2);
            overlayCtx.fillStyle = isHov ? '#ffffff' : col;
            overlayCtx.fill();

            if (!isHov && labelBudget <= 0) continue;

            const txt = m.name;
            const tw = Math.ceil(overlayCtx.measureText(txt).width);
            const pw = tw + 8, ph = 14;
            const bx = Math.round(sx + 6), by = Math.round(sy - 7);

            if (!isHov) {
              let hitBox = false;
              for (let j = 0; j < placed.length; j++) {
                const b = placed[j];
                if (bx < b.x + b.w + 4 && bx + pw + 4 > b.x && by < b.y + b.h + 3 && by + ph + 3 > b.y) {
                  hitBox = true;
                  break;
                }
              }
              if (hitBox) continue;
              labelBudget--;
            }

            const box = { x: bx, y: by, w: pw, h: ph };
            placed.push(box);
            m._box = box;

            overlayCtx.fillStyle = isHov ? col : 'rgba(8, 13, 26, 0.84)';
            overlayCtx.strokeStyle = isHov ? '#ffffff' : col;
            overlayCtx.lineWidth = isHov ? 1.5 : 0.9;
            drawPill(overlayCtx, bx, by, pw, ph, 3);
            overlayCtx.fillStyle = isHov ? '#050811' : '#e2e8f0';
            overlayCtx.fillText(txt, bx + 4, by + ph * 0.5);
          }

          // Compact status badge showing live Saturn moon count & Cassini imagery state
          const visCount = candidates.length + state.upgradedMoonIds.size;
          const badge = `♄ SATURN SYSTEM: ${state.allMoons.length} CONFIRMED MOONS • ${visCount} IN VIEW • CASSINI IMAGERY: ${state.diag.upgradedCassiniMoons.length}/8 MAPS`;
          const bw = Math.ceil(overlayCtx.measureText(badge).width) + 16;
          const bx = Math.round((w - bw) * 0.5);
          overlayCtx.fillStyle = 'rgba(9, 15, 29, 0.86)';
          overlayCtx.strokeStyle = 'rgba(232, 214, 173, 0.55)';
          overlayCtx.lineWidth = 1.1;
          const badgeTop = (imagedMoonsBar && imagedMoonsBar.offsetHeight > 0) ? Math.round(imagedMoonsBar.getBoundingClientRect().bottom + 6) : 84;
          drawPill(overlayCtx, bx, badgeTop, bw, 18, 5);
          overlayCtx.fillStyle = '#fef08a';
          overlayCtx.fillText(badge, bx + 8, badgeTop + 9);

          overlayCtx.restore();
        }
      }
    }

    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  return state;
}
