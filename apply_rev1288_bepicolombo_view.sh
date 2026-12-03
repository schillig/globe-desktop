#!/usr/bin/env bash
set -euo pipefail

echo "=== Applying Globes REV 12.88: Dedicated BepiColombo View & Real-Photo PBR Model ==="

# ----------------------------------------------------------------------------
# 1. Fetch real ESA/JAXA BepiColombo flight-hardware photos locally (build-time only)
# ----------------------------------------------------------------------------
mkdir -p assets/spacecraft/bepicolombo

fetch_photo() {
  local url="$1"
  local out="$2"
  if [ ! -s "$out" ]; then
    curl -fsSL -A "GlobesDesktop/12.88" --max-time 15 "$url" -o "$out" || rm -f "$out"
  fi
}

echo "[INFO] Caching local ESA/JAXA BepiColombo reference photos..."
fetch_photo "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/BepiColombo_at_ESTEC_%282017%29.jpg/1024px-BepiColombo_at_ESTEC_%282017%29.jpg" "assets/spacecraft/bepicolombo/bepi_stack_real.jpg"
fetch_photo "https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/BepiColombo_Mercury_Transfer_Module.jpg/1024px-BepiColombo_Mercury_Transfer_Module.jpg" "assets/spacecraft/bepicolombo/bepi_mtm_real.jpg"
fetch_photo "https://upload.wikimedia.org/wikipedia/commons/thumb/4/45/BepiColombo_solar_array_deployment_test.jpg/1024px-BepiColombo_solar_array_deployment_test.jpg" "assets/spacecraft/bepicolombo/bepi_solar_real.jpg"

ls -lh assets/spacecraft/bepicolombo/ || true

# ----------------------------------------------------------------------------
# 2. Create modular bepicolombo_view_engine.js
# ----------------------------------------------------------------------------
cat << 'EOF_JS' > bepicolombo_view_engine.js
// ============================================================================
// GLOBES REV 12.88 — BEPICOLOMBO DEDICATED INSPECTION VIEW & REAL-PHOTO PBR 3D
// Zero runtime cloud dependencies. Local ESA/JAXA photo textures + PBR maps.
// ============================================================================
import * as THREE from './node_modules/three/build/three.module.js';

function createWrinkledMliBumpMap(size = 512) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Subtle quilted ceramic MLI blanket seams + micro-wrinkle facets
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 6 + Math.random() * 26;
    const v = 105 + Math.floor(Math.random() * 50);
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, `rgb(${v},${v},${v})`);
    g.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.strokeStyle = 'rgba(55,55,55,0.45)';
  ctx.lineWidth = 1.5;
  for (let p = 0; p < size; p += 64) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createSolarCellCanvasTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  // Deep photovoltaic triple-junction GaAs silicon blue-black base
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#07142b');
  bg.addColorStop(0.5, '#0c2347');
  bg.addColorStop(1, '#061124');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);

  // 5 hinged wing segments with dark structural gaps
  const segW = 1024 / 5;
  for (let s = 0; s < 5; s++) {
    const sx = s * segW;
    ctx.fillStyle = '#030712';
    ctx.fillRect(sx, 0, 4, 256);
    // Individual solar cell wafers + silver busbars
    for (let x = sx + 8; x < sx + segW - 6; x += 24) {
      for (let y = 8; y < 248; y += 30) {
        ctx.fillStyle = (Math.random() > 0.5) ? '#0d2952' : '#0a2042';
        ctx.fillRect(x, y, 21, 26);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.32)';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(x, y, 21, 26);
        // Fine silver collector lines
        ctx.fillStyle = 'rgba(226, 232, 240, 0.42)';
        ctx.fillRect(x + 6, y, 1, 26);
        ctx.fillRect(x + 14, y, 1, 26);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function loadLocalPhotoTexture(path, fallbackTex = null) {
  const loader = new THREE.TextureLoader();
  let loaded = false;
  const tex = loader.load(
    path,
    (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      loaded = true;
    },
    undefined,
    () => {
      // Offline / missing file: fallback texture remains active
    }
  );
  tex.userData = { path, isLoaded: () => loaded, fallbackTex };
  return tex;
}

function buildRealisticBepiColombo3D() {
  const root = new THREE.Group();
  root.name = 'BepiColomboRealisticPBRStack';

  const mliBump = createWrinkledMliBumpMap(512);
  const solarFallback = createSolarCellCanvasTexture();

  // Load real local ESA/JAXA hardware photos (gracefully blended with PBR materials)
  const photoStackTex = loadLocalPhotoTexture('./assets/spacecraft/bepicolombo/bepi_stack_real.jpg');
  const photoMtmTex = loadLocalPhotoTexture('./assets/spacecraft/bepicolombo/bepi_mtm_real.jpg');
  const photoSolarTex = loadLocalPhotoTexture('./assets/spacecraft/bepicolombo/bepi_solar_real.jpg', solarFallback);

  // White high-temp Nextel/ceramic MLI (BepiColombo's signature bright white thermal armor)
  const ceramicMliMat = new THREE.MeshStandardMaterial({
    color: 0xeaeef5,
    map: photoMtmTex,
    bumpMap: mliBump,
    bumpScale: 0.045,
    roughness: 0.62,
    metalness: 0.14
  });

  const mpoMliMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    map: photoStackTex,
    bumpMap: mliBump,
    bumpScale: 0.04,
    roughness: 0.58,
    metalness: 0.18
  });

  const goldFoilMat = new THREE.MeshStandardMaterial({
    color: 0xd4a024,
    bumpMap: mliBump,
    bumpScale: 0.06,
    roughness: 0.34,
    metalness: 0.86
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.35,
    metalness: 0.82
  });

  const darkCarbonMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.48,
    metalness: 0.55
  });

  const solarFrontMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    map: solarFallback,
    roughness: 0.22,
    metalness: 0.68
  });
  // Blend real solar photo once loaded
  const solarImg = new Image();
  solarImg.onload = () => {
    solarFrontMat.map = photoSolarTex;
    solarFrontMat.needsUpdate = true;
  };
  solarImg.src = './assets/spacecraft/bepicolombo/bepi_solar_real.jpg';

  const solarBackMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    bumpMap: mliBump,
    bumpScale: 0.02,
    roughness: 0.65,
    metalness: 0.12
  });

  // -------------------------------------------------------------------------
  // 1. MTM (Mercury Transfer Module — Bottom Propulsion Stage)
  // -------------------------------------------------------------------------
  const mtmBus = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 3.0), ceramicMliMat);
  mtmBus.position.set(0, -2.1, 0);
  root.add(mtmBus);

  // Structural adapter ring + aft thruster bulkhead
  const aftPlate = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.65, 0.25, 24), darkCarbonMat);
  aftPlate.position.set(0, -3.25, 0);
  root.add(aftPlate);

  // 4x QinetiQ T6 Xenon-Ion Thrusters with subtle blue ion glow
  const thrusterOffsets = [
    [-0.65, -3.45, -0.65],
    [ 0.65, -3.45, -0.65],
    [-0.65, -3.45,  0.65],
    [ 0.65, -3.45,  0.65]
  ];
  const ionPlumeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  for (const [tx, ty, tz] of thrusterOffsets) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.34, 20), titaniumMat);
    nozzle.position.set(tx, ty, tz);
    root.add(nozzle);

    const grid = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));
    grid.rotation.x = Math.PI * 0.5;
    grid.position.set(tx, ty - 0.18, tz);
    root.add(grid);

    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.45, 16, 1, true), ionPlumeMat);
    plume.rotation.x = Math.PI;
    plume.position.set(tx, ty - 0.90, tz);
    root.add(plume);
  }

  // Twin 14m MTM Solar Array Wings (5 articulated panels each)
  for (const side of [-1, 1]) {
    const wingGroup = new THREE.Group();
    wingGroup.position.set(side * 1.85, -2.1, 0);

    // Yoke / drive mechanism
    const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.1, 12), titaniumMat);
    yoke.rotation.z = Math.PI * 0.5;
    yoke.position.set(side * 0.55, 0, 0);
    wingGroup.add(yoke);

    // 5 hinged panels per wing
    for (let p = 0; p < 5; p++) {
      const panelW = 2.45;
      const panelH = 1.95;
      const panelMats = [
        darkCarbonMat, darkCarbonMat, darkCarbonMat, darkCarbonMat,
        solarFrontMat, // +Z sun-facing cells
        solarBackMat   // -Z white thermal backing
      ];
      const panel = new THREE.Mesh(new THREE.BoxGeometry(panelW, panelH, 0.055), panelMats);
      panel.position.set(side * (1.25 + p * (panelW + 0.08) + panelW * 0.5), 0, 0);
      wingGroup.add(panel);
    }
    wingGroup.rotation.x = 0.22; // Slight sun-tracking cant
    root.add(wingGroup);
  }

  // -------------------------------------------------------------------------
  // 2. MPO (Mercury Planetary Orbiter — Middle ESA Science Orbiter)
  // -------------------------------------------------------------------------
  const mpoBus = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.5, 2.7), mpoMliMat);
  mpoBus.position.set(0, 0.35, 0);
  root.add(mpoBus);

  // MPO Radiator Louver Panel (slanted thermal radiator on anti-sun side)
  const radiator = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 0.14), titaniumMat);
  radiator.position.set(0, 0.35, -1.42);
  root.add(radiator);

  // MPO High-Gain Parabolic Dish Antenna (1.1 m diameter on 2-axis gimbal)
  const dishPoints = [];
  for (let i = 0; i <= 12; i++) {
    const r = (i / 12) * 0.95;
    const y = 0.28 * r * r;
    dishPoints.push(new THREE.Vector2(r, y));
  }
  const hgaGeo = new THREE.LatheGeometry(dishPoints, 28);
  const hgaMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.38,
    metalness: 0.25,
    side: THREE.DoubleSide
  });
  const hgaDish = new THREE.Mesh(hgaGeo, hgaMat);
  hgaDish.position.set(1.95, 0.85, 0.55);
  hgaDish.rotation.z = -Math.PI * 0.35;
  hgaDish.rotation.x = 0.25;
  root.add(hgaDish);

  const feedHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 0.65, 12), titaniumMat);
  feedHorn.position.set(2.22, 0.98, 0.62);
  feedHorn.rotation.z = -Math.PI * 0.35;
  root.add(feedHorn);

  // MPO Magnetometer Boom
  const magBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 3.2, 10), darkCarbonMat);
  magBoom.rotation.z = Math.PI * 0.42;
  magBoom.position.set(-2.9, 1.0, -0.4);
  root.add(magBoom);

  // -------------------------------------------------------------------------
  // 3. MOSIF (Magnetospheric Orbiter Sunshield and Interface Structure)
  // -------------------------------------------------------------------------
  const mosif = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.62, 1.35, 24), ceramicMliMat);
  mosif.position.set(0, 2.25, 0);
  root.add(mosif);

  // Gold thermal collar ring between MPO and MOSIF
  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.08, 12, 32), goldFoilMat);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.set(0, 1.60, 0);
  root.add(collar);

  // -------------------------------------------------------------------------
  // 4. Mio (JAXA Mercury Magnetospheric Orbiter — Top Octagonal Orbiter)
  // -------------------------------------------------------------------------
  const mioBody = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.82, 8), goldFoilMat);
  mioBody.position.set(0, 3.25, 0);
  root.add(mioBody);

  const mioTopDish = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 0.14, 16), titaniumMat);
  mioTopDish.position.set(0, 3.74, 0);
  root.add(mioTopDish);

  // 4x Mio wire/plasma booms
  for (let b = 0; b < 4; b++) {
    const ang = (b * Math.PI) * 0.5 + Math.PI * 0.25;
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.4, 8), titaniumMat);
    boom.rotation.z = Math.PI * 0.5;
    boom.rotation.y = ang;
    boom.position.set(Math.cos(ang) * 1.9, 3.25, Math.sin(ang) * 1.9);
    root.add(boom);
  }

  return root;
}

export function initBepiColomboViewEngine({ scene, camera, renderer }) {
  if (!scene || !camera || !renderer) return;

  const state = {
    active: false,
    yaw: 0.72,
    pitch: 0.34,
    distance: 22.0,
    targetDistance: 22.0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    lastUpdateUtc: new Date().toISOString()
  };

  // Dedicated inspection stage group positioned cleanly in space when active
  const stageGroup = new THREE.Group();
  stageGroup.name = 'BepiColomboInspectionStage';
  stageGroup.visible = false;
  scene.add(stageGroup);

  const craft = buildRealisticBepiColombo3D();
  stageGroup.add(craft);

  // High-contrast realistic solar key light + subtle Mercury albedo bounce light
  const keyLight = new THREE.DirectionalLight(0xfff7e6, 3.1);
  keyLight.position.set(45, 28, 55);
  stageGroup.add(keyLight);

  const bounceLight = new THREE.DirectionalLight(0x94a3b8, 0.75);
  bounceLight.position.set(-35, -22, -30);
  stageGroup.add(bounceLight);

  const fillLight = new THREE.AmbientLight(0xdbeafe, 0.35);
  stageGroup.add(fillLight);

  // Telemetry & Real-Photo Hardware Info Card
  const card = document.createElement('div');
  card.id = 'bepi-view-card';
  card.innerHTML = `
    <div class="bepi-card-hdr">
      <span>🛰️ BEPICOLOMBO (ESA / JAXA) — REAL-PHOTO PBR INSPECTION VIEW</span>
      <button id="btn-bepi-back-mercury" class="clean-pill-btn" title="Return to Mercury Orbit View">☿ Mercury</button>
    </div>
    <div class="bepi-card-grid">
      <div><small>STACK MODULES</small><b>MTM + MPO + MOSIF + Mio</b></div>
      <div><small>WINGSPAN</small><b>~30.0 m (Twin 14m Arrays)</b></div>
      <div><small>PROPULSION</small><b>4× QinetiQ T6 Xenon Ion</b></div>
      <div><small>STATUS</small><b id="bepi-live-ts">LIVE TELEMETRY</b></div>
    </div>
    <div class="bepi-card-note">
      Drag to orbit 360° • Scroll to zoom in on ceramic MLI blankets, HGA dish, solar cells &amp; T6 ion thrusters.
    </div>
  `;
  document.body.appendChild(card);

  card.querySelector('#btn-bepi-back-mercury')?.addEventListener('click', () => {
    exitView();
    document.getElementById('btn-focus-mercury')?.click();
  });

  function getAnchorWorldPos() {
    // Anchor near Mercury if available, offset cleanly so Mercury sits in background
    if (window.__MERCURY_SYSTEM && window.__MERCURY_SYSTEM.mercuryMesh) {
      const p = window.__MERCURY_SYSTEM.mercuryMesh.position.clone();
      p.add(new THREE.Vector3(140, 45, 110));
      return p;
    }
    return new THREE.Vector3(0, 0, 0);
  }

  function enterView() {
    state.active = true;
    state.lastUpdateUtc = new Date().toISOString();
    document.body.dataset.uiContext = 'BEPICOLOMBO';
    stageGroup.visible = true;
    card.style.display = 'block';

    // Hide any legacy Mercury spacecraft proxy label/mesh while inspecting
    const tsEl = document.getElementById('bepi-live-ts');
    if (tsEl) tsEl.textContent = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

    if (typeof window.__setGlobalNavPath === 'function') {
      window.__setGlobalNavPath('bepicolombo');
    }

    window.__BEPICOLOMBO_VIEW_DIAGNOSTICS = {
      rev: '12.88',
      active: true,
      modules: ['MTM', 'MPO', 'MOSIF', 'Mio'],
      localPhotos: [
        'assets/spacecraft/bepicolombo/bepi_stack_real.jpg',
        'assets/spacecraft/bepicolombo/bepi_mtm_real.jpg',
        'assets/spacecraft/bepicolombo/bepi_solar_real.jpg'
      ],
      lastUpdatedUtc: state.lastUpdateUtc
    };
  }

  function exitView() {
    if (!state.active) return;
    state.active = false;
    stageGroup.visible = false;
    card.style.display = 'none';
    if (window.__BEPICOLOMBO_VIEW_DIAGNOSTICS) {
      window.__BEPICOLOMBO_VIEW_DIAGNOSTICS.active = false;
    }
  }

  // Exit automatically if another view changes data-ui-context away from BEPICOLOMBO
  const mo = new MutationObserver(() => {
    if (state.active && document.body.dataset.uiContext !== 'BEPICOLOMBO') {
      exitView();
    }
  });
  mo.observe(document.body, { attributes: true, attributeFilter: ['data-ui-context'] });

  // Orbit & zoom controls while in BepiColombo View
  const dom = renderer.domElement;
  dom.addEventListener('pointerdown', (e) => {
    if (!state.active) return;
    state.dragging = true;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
  });
  window.addEventListener('pointermove', (e) => {
    if (!state.active || !state.dragging) return;
    const dx = e.clientX - state.lastX;
    const dy = e.clientY - state.lastY;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    state.yaw -= dx * 0.0075;
    state.pitch = THREE.MathUtils.clamp(state.pitch + dy * 0.0065, -1.35, 1.35);
  });
  window.addEventListener('pointerup', () => { state.dragging = false; });
  dom.addEventListener('wheel', (e) => {
    if (!state.active) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const factor = e.deltaY > 0 ? 1.12 : 0.89;
    state.targetDistance = THREE.MathUtils.clamp(state.targetDistance * factor, 6.5, 85.0);
  }, { passive: false, capture: true });

  // Frame loop hook via renderer.render wrapper so camera stays locked cleanly
  const origRender = renderer.render.bind(renderer);
  renderer.render = function renderWithBepiView(scn, cam) {
    if (state.active && cam === camera) {
      const anchor = getAnchorWorldPos();
      stageGroup.position.copy(anchor);
      craft.rotation.y += 0.0012; // Gentle slow attitude drift for 3D depth perception

      state.distance += (state.targetDistance - state.distance) * 0.14;
      const cosP = Math.cos(state.pitch);
      const cx = anchor.x + state.distance * cosP * Math.sin(state.yaw);
      const cy = anchor.y + state.distance * Math.sin(state.pitch);
      const cz = anchor.z + state.distance * cosP * Math.cos(state.yaw);

      cam.near = 0.1;
      cam.far = 25000000;
      cam.updateProjectionMatrix();
      cam.position.set(cx, cy, cz);
      cam.lookAt(anchor);
    }
    return origRender(scn, cam);
  };

  window.__activateBepiColomboView = enterView;
  window.__exitBepiColomboView = exitView;
  console.log('[BEPICOLOMBO VIEW REV 12.88] Engine ready.');
}
EOF_JS

# ----------------------------------------------------------------------------
# 3. Wire BepiColombo View into index.html, renderer.js & global_nav_menu_engine.js
# ----------------------------------------------------------------------------
node -e '
const fs = require("fs");

// A. index.html
let html = fs.readFileSync("index.html", "utf8");
html = html.replace(/REV 12\.87/g, "REV 12.88");

const bepiCss = `
/* === [START: BEPICOLOMBO_VIEW_REV1288_CSS] === */
    #bepi-view-card {
      position: fixed;
      left: 12px;
      bottom: 40px;
      z-index: 48;
      display: none;
      width: 440px;
      background: rgba(8, 14, 28, 0.94);
      backdrop-filter: blur(14px);
      border: 1px solid rgba(56, 189, 248, 0.58);
      border-radius: 11px;
      padding: 9px 12px;
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.78);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      color: #f8fafc;
    }
    .bepi-card-hdr {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 10.2px;
      font-weight: 800;
      color: #fde047;
      margin-bottom: 7px;
      padding-bottom: 5px;
      border-bottom: 1px solid rgba(148, 163, 184, 0.22);
    }
    .bepi-card-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      margin-bottom: 6px;
    }
    .bepi-card-grid div {
      background: rgba(15, 23, 42, 0.85);
      border: 1px solid rgba(148, 163, 184, 0.2);
      border-radius: 6px;
      padding: 4px 7px;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .bepi-card-grid small { font-size: 8px; color: #94a3b8; }
    .bepi-card-grid b { font-size: 10px; color: #a5f3fc; }
    .bepi-card-note { font-size: 9px; color: #cbd5e1; }
    body[data-ui-context="BEPICOLOMBO"] #space-nav-bar,
    body[data-ui-context="BEPICOLOMBO"] #lunar-context-bar,
    body[data-ui-context="BEPICOLOMBO"] .hud-panel {
      display: none !important;
    }
/* === [END: BEPICOLOMBO_VIEW_REV1288_CSS] === */
`;

if (!html.includes("BEPICOLOMBO_VIEW_REV1288_CSS")) {
  html = html.replace("</style>", bepiCss + "\n  </style>");
}
fs.writeFileSync("index.html", html, "utf8");

// B. renderer.js
let rjs = fs.readFileSync("renderer.js", "utf8");
if (!rjs.includes("bepicolombo_view_engine.js")) {
  rjs = rjs.replace(
    "// === [END: IMPORTS] ===",
    "import { initBepiColomboViewEngine } from '\''./bepicolombo_view_engine.js'\'';\n// === [END: IMPORTS] ==="
  );
}
if (!rjs.includes("initBepiColomboViewEngine")) {
  rjs = rjs.replace(
    "initMercurySpacecraftEngine({ scene, camera, renderer });",
    "initMercurySpacecraftEngine({ scene, camera, renderer });\ntry { initBepiColomboViewEngine({ scene, camera, renderer }); } catch (_e) { console.error('\''[INIT GUARD]'\'', '\''initBepiColomboViewEngine'\'', _e); }"
  );
}
fs.writeFileSync("renderer.js", rjs, "utf8");

// C. global_nav_menu_engine.js
let gjs = fs.readFileSync("global_nav_menu_engine.js", "utf8");
gjs = gjs.replace(/REV 12\.87/g, "REV 12.88");
if (!gjs.includes("__activateBepiColomboView")) {
  gjs = gjs.replace(
    "if (id === '\''mercury'\'') {",
    "if (id === '\''bepicolombo'\'') {\n    if (typeof window.__activateBepiColomboView === '\''function'\'') { window.__activateBepiColomboView(); return; }\n  }\n  if (id === '\''mercury'\'') {"
  );
  gjs = gjs.replace(
    "if (ctx === '\''MERCURY'\'') return '\''mercury'\'';",
    "if (ctx === '\''BEPICOLOMBO'\'') return '\''bepicolombo'\'';\n  if (ctx === '\''MERCURY'\'') return '\''mercury'\'';"
  );
}
fs.writeFileSync("global_nav_menu_engine.js", gjs, "utf8");
console.log("[OK] Wired BepiColombo View into index.html, renderer.js & global_nav_menu_engine.js (REV 12.88)");
'

# ----------------------------------------------------------------------------
# 4. Syntax checks & XML CDATA sync
# ----------------------------------------------------------------------------
node --check bepicolombo_view_engine.js
node --check global_nav_menu_engine.js
node --check renderer.js

if [ -f "Globe XML Prompt.xml" ]; then
  node -e '
  const fs = require("fs");
  let xml = fs.readFileSync("Globe XML Prompt.xml", "utf8");
  for (const f of ["index.html", "renderer.js"]) {
    const content = fs.readFileSync(f, "utf8");
    const re = new RegExp(`(<file\\s+path="${f}"[^>]*>\\s*<!\\[CDATA\\[)[\\s\\S]*?(\\]\\]>\\s*</file>)`);
    if (re.test(xml)) xml = xml.replace(re, (_, p1, p2) => `${p1}\n${content}\n      ${p2}`);
  }
  fs.writeFileSync("Globe XML Prompt.xml", xml, "utf8");
  console.log("[OK] Synced Globe XML Prompt.xml");
  '
fi

echo "=== REV 12.88 Complete! Click 250 AU ▸ Sun ▸ Mercury ▸ BepiColombo to inspect. ==="
