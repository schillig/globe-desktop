/**
 * @file goes_satellite_engine.js
 * @module GoesSatelliteEngine
 * @description
 * Real-Time NOAA GOES-East (GOES-19 • 75.2°W) & GOES-West (GOES-18 • 137.2°W)
 * Full-Disk ABI Satellite Imagery Shader Engine (`#btn-wx-goes-east`, `#btn-wx-goes-west`).
 *
 * Responsibilities:
 * 1. Projects official NOAA/NESDIS STAR Full-Disk ABI imagery accurately onto the 3D Earth
 *    globe (`R_BASE_GLOBE`) using exact GOES-R PUG geostationary fixed-grid inverse geometry.
 * 2. Defaults to GeoColor (`GEOCOLOR`) and provides an interactive Info Card filter switcher
 *    (GeoColor, Band 13 Clean IR, Water Vapor Bands 8/9/10, Band 2 Visible, Sandwich,
 *    Cloud Phase Microphysics, Air Mass RGB) with exact UTC capture timestamps and Active Data Ledger sync.
 */
import { formatCaptureTimestamp, registerImageCapture, probeUrlCaptureTimestamp } from "./image_metadata_helper.js";

export const GOES_PRODUCTS = [
  { code: "GEOCOLOR", label: "GeoColor (Color)", short: "GeoColor", desc: "True Color Day + Multi-Band Night IR" },
  { code: "13", label: "Band 13 Clean IR", short: "IR 10.3µm", desc: "10.3 µm Clean Longwave Infrared" },
  { code: "08", label: "Band 8 Upper WV", short: "Upper WV", desc: "6.2 µm Upper-Level Water Vapor" },
  { code: "09", label: "Band 9 Mid WV", short: "Mid WV", desc: "6.9 µm Mid-Level Water Vapor" },
  { code: "10", label: "Band 10 Low WV", short: "Low WV", desc: "7.3 µm Lower-Level Water Vapor" },
  { code: "02", label: "Band 2 Visible", short: "VIS 0.64µm", desc: "0.64 µm High-Res Daytime Red Visible" },
  { code: "Sandwich", label: "Sandwich (VIS+IR)", short: "Sandwich", desc: "Daytime Visible Texture + IR Cloud Top Temp" },
  { code: "DayNightCloudMicroCombo", label: "Cloud Phase (D/N)", short: "Cloud Phase", desc: "Day/Night Cloud Microphysics RGB" },
  { code: "AirMass", label: "Air Mass RGB", short: "Air Mass", desc: "Dry Air, Jet Streaks & Tropopause Folding" }
];

const GOES_SPAN_RAD = 0.151872;
const GEO_RADIUS_KM = 42164.16;
const R_POLAR_KM = 6356.7523;
const ECC2 = 0.00669438;
const DEG2RAD = Math.PI / 180.0;

/**
 * Pure-JS GOES-R PUG ABI fixed-grid projection matching the WebGL fragment shader.
 * Returns `{ u, v, cosGamma }` in [0,1]x[0,1] (with v=1 north / v=0 south) or `null` if occluded.
 */
export function projectLatLonToGoesUv(latDeg, lonDeg, lon0Deg) {
  const lat = Number(latDeg) * DEG2RAD;
  const lon = Number(lonDeg) * DEG2RAD;
  const lon0 = Number(lon0Deg) * DEG2RAD;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(lon0)) return null;

  const dLon = Math.atan2(Math.sin(lon - lon0), Math.cos(lon - lon0));
  const cosGamma = Math.cos(lat) * Math.cos(dLon);
  if (cosGamma <= 0.1515) return null;

  const phiC = Math.atan(0.99330562 * Math.tan(lat));
  const cosPhi = Math.cos(phiC);
  const sinPhi = Math.sin(phiC);
  const rC = R_POLAR_KM / Math.sqrt(1.0 - ECC2 * cosPhi * cosPhi);

  const sx = GEO_RADIUS_KM - rC * cosPhi * Math.cos(dLon);
  const sy = -rC * cosPhi * Math.sin(dLon);
  const sz = rC * sinPhi;

  if (GEO_RADIUS_KM * (GEO_RADIUS_KM - sx) < sy * sy + 1.0067395 * sz * sz) return null;
  const sNorm = Math.hypot(sx, sy, sz);
  if (sNorm <= 0) return null;

  const scanY = Math.atan(sz / sx);
  const scanX = Math.asin(Math.max(-1.0, Math.min(1.0, -sy / sNorm)));

  const u = 0.5 + (scanX / GOES_SPAN_RAD) * 0.5;
  const v = 0.5 + (scanY / GOES_SPAN_RAD) * 0.5;
  // Crop NOAA STAR's bottom white timestamp footer (~28px of 1808px => v < 0.020)
  if (v < 0.020 || v > 0.998 || u < 0.002 || u > 0.998) return null;
  return { u, v, cosGamma };
}

function escHtml(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function readSavedWxOpacities() {
  try {
    return JSON.parse(localStorage.getItem("globes_wx_opacities_v1") || "{}");
  } catch (_e) {
    return {};
  }
}

function writeSavedWxOpacity(key, val) {
  try {
    const cur = readSavedWxOpacities();
    cur[key] = val;
    localStorage.setItem("globes_wx_opacities_v1", JSON.stringify(cur));
  } catch (_e) {}
}

export function initGoesSatelliteEngine(api) {
  const {
    THREE, globeGroup, renderer, cameraState, lunarCameraState,
    R_BASE_GLOBE, startCameraSlerpTo
  } = api;

  if (window.__GOES_SATELLITE_ENGINE_INIT || !THREE || !globeGroup || !renderer) return;
  window.__GOES_SATELLITE_ENGINE_INIT = true;

  const savedOp = readSavedWxOpacities();

  const SATS = {
    east: {
      key: "east",
      satId: "GOES19",
      fallbackSatId: "GOES16",
      activeSatId: "GOES19",
      ledgerKey: "goes_east",
      storageKey: "goes_east",
      btnId: "btn-wx-goes-east",
      pillId: "goes-east-pill",
      pillMetaId: "goes-east-pill-meta",
      pillSubId: "goes-east-pill-sub",
      title: "GOES-East (GOES-19 ABI)",
      slotLabel: "75.2°W",
      lon0Deg: -75.0,
      accentHex: "#38bdf8",
      renderOrder: 49,
      liftExtra: 0.000,
      enabled: false,
      loading: false,
      product: "GEOCOLOR",
      opacity: Number.isFinite(Number(savedOp.goes_east)) ? Number(savedOp.goes_east) : 0.85,
      capturedUtc: "--:-- UTC",
      lastFetchMs: 0,
      hasTexture: false,
      previewUrl: "",
      texture: null,
      mesh: null,
      mat: null,
      loadSeq: 0
    },
    west: {
      key: "west",
      satId: "GOES18",
      fallbackSatId: "GOES18",
      activeSatId: "GOES18",
      ledgerKey: "goes_west",
      storageKey: "goes_west",
      btnId: "btn-wx-goes-west",
      pillId: "goes-west-pill",
      pillMetaId: "goes-west-pill-meta",
      pillSubId: "goes-west-pill-sub",
      title: "GOES-West (GOES-18 ABI)",
      slotLabel: "137.2°W",
      lon0Deg: -137.0,
      accentHex: "#22d3ee",
      renderOrder: 50,
      liftExtra: 0.004,
      enabled: false,
      loading: false,
      product: "GEOCOLOR",
      opacity: Number.isFinite(Number(savedOp.goes_west)) ? Number(savedOp.goes_west) : 0.85,
      capturedUtc: "--:-- UTC",
      lastFetchMs: 0,
      hasTexture: false,
      previewUrl: "",
      texture: null,
      mesh: null,
      mat: null,
      loadSeq: 0
    }
  };

  window.__GOES_SAT_STATE = SATS;

  function createGoesShaderLayer(st) {
    const emptyCanvas = document.createElement("canvas");
    emptyCanvas.width = 4;
    emptyCanvas.height = 4;
    const initTex = new THREE.CanvasTexture(emptyCanvas);
    initTex.colorSpace = THREE.NoColorSpace;
    initTex.minFilter = THREE.LinearFilter;
    initTex.magFilter = THREE.LinearFilter;
    initTex.generateMipmaps = false;
    st.texture = initTex;

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: initTex },
        uLon0Rad: { value: st.lon0Deg * DEG2RAD },
        uOpacity: { value: st.opacity },
        uHasMap: { value: 0.0 }
      },
      vertexShader: `
        varying vec3 vUnitNormal;
        varying vec3 vWorldPos;
        void main() {
          vUnitNormal = normalize(position);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uLon0Rad;
        uniform float uOpacity;
        uniform float uHasMap;
        varying vec3 vUnitNormal;
        varying vec3 vWorldPos;

        void main() {
          if (uHasMap < 0.5) discard;
          vec3 N = normalize(vUnitNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          if (dot(N, V) <= 0.0) discard;

          float lat = asin(clamp(N.y, -1.0, 1.0));
          float lon = atan(-N.z, N.x);
          float dLon = atan(sin(lon - uLon0Rad), cos(lon - uLon0Rad));
          float cosGamma = cos(lat) * cos(dLon);
          if (cosGamma <= 0.1515) discard;

          float phi_c = atan(0.99330562 * tan(lat));
          float cosPhi = cos(phi_c);
          float r_c = 6356.7523 / sqrt(1.0 - 0.00669438 * cosPhi * cosPhi);
          float sx = 42164.16 - r_c * cosPhi * cos(dLon);
          float sy = -r_c * cosPhi * sin(dLon);
          float sz = r_c * sin(phi_c);
          if (42164.16 * (42164.16 - sx) < sy * sy + 1.0067395 * sz * sz) discard;

          float sNorm = sqrt(sx * sx + sy * sy + sz * sz);
          float scanY = atan(sz / sx);
          float scanX = asin(clamp(-sy / sNorm, -1.0, 1.0));
          float u = 0.5 + (scanX / 0.151872) * 0.5;
          float v = 0.5 + (scanY / 0.151872) * 0.5;

          // Exclude bottom white NOAA STAR metadata strip (~28px) & outer limb corner border
          if (v < 0.020 || v > 0.998 || u < 0.002 || u > 0.998) discard;

          vec4 texel = texture2D(uMap, vec2(u, v));
          float limbFade = smoothstep(0.155, 0.28, cosGamma);
          float a = uOpacity * limbFade * texel.a;
          if (a < 0.015) discard;
          gl_FragColor = vec4(texel.rgb, clamp(a, 0.0, 0.98));
        }
      `,
      transparent: true,
      depthTest: true,
      depthFunc: THREE.LessEqualDepth,
      depthWrite: false,
      side: THREE.FrontSide
    });

    const mesh = new THREE.Mesh(new THREE.SphereGeometry(R_BASE_GLOBE, 256, 192), mat);
    mesh.name = `goes_${st.key}_abi_mesh`;
    mesh.renderOrder = st.renderOrder;
    mesh.visible = false;
    globeGroup.add(mesh);

    st.mat = mat;
    st.mesh = mesh;
  }

  createGoesShaderLayer(SATS.east);
  createGoesShaderLayer(SATS.west);

  function getProductMeta(code) {
    return GOES_PRODUCTS.find((p) => p.code === code) || GOES_PRODUCTS[0];
  }

  function buildGoesStarUrl(satId, product, size = "1808x1808") {
    return `https://cdn.star.nesdis.noaa.gov/${satId}/ABI/FD/${product}/${size}.jpg`;
  }

  function updatePillUi(st) {
    const btn = document.getElementById(st.btnId);
    const prod = getProductMeta(st.product);
    if (btn) {
      btn.classList.toggle("goes-active", st.enabled);
      const shortTag = st.key === "east" ? "GOES-East" : "GOES-West";
      btn.textContent = st.enabled ? `🛰️ ${shortTag}: ${prod.short}` : `🛰️ ${shortTag} (GeoColor)`;
    }

    const pill = document.getElementById(st.pillId);
    const metaEl = document.getElementById(st.pillMetaId);
    const subEl = document.getElementById(st.pillSubId);
    if (pill) {
      pill.style.display = st.enabled ? "block" : "none";
    }
    if (metaEl) {
      metaEl.textContent = st.loading
        ? `${prod.short} • Syncing...`
        : `${prod.short} • ${st.capturedUtc}`;
    }
    if (subEl) {
      subEl.textContent = `${st.activeSatId} • Opacity ${Math.round(st.opacity * 100)}% • Click for spectral filters`;
    }
    window.__layoutGlobesOverlays?.();
  }

  function isGoesCardOpen(st) {
    const card = document.getElementById("selected-card");
    return Boolean(card && card.style.display !== "none" && card.dataset.goesSatKey === st.key);
  }

  function openGoesInfoCard(satKey) {
    const st = SATS[satKey] || SATS.east;
    const card = document.getElementById("selected-card");
    const cardName = document.getElementById("card-name");
    const cardDetails = document.getElementById("card-details");
    if (!card || !cardName || !cardDetails) return;

    const prod = getProductMeta(st.product);
    const cacheBust = Math.floor(Date.now() / 60000);
    const previewSrc = st.previewUrl || `${buildGoesStarUrl(st.activeSatId, st.product, "678x678")}?t=${cacheBust}`;

    card.dataset.goesSatKey = st.key;
    card.style.borderColor = st.accentHex;
    cardName.innerHTML = `<span style="color:${st.accentHex};">🛰️ ${escHtml(st.title)}</span> <span style="font-size:10px; color:#94a3b8; font-family:monospace;">[${escHtml(st.slotLabel)}]</span>`;

    const filterBtnsHtml = GOES_PRODUCTS.map((p) => {
      const isAct = p.code === st.product;
      const bg = isAct ? "rgba(56,189,248,0.28)" : "rgba(15,23,42,0.85)";
      const bd = isAct ? st.accentHex : "rgba(148,163,184,0.28)";
      const col = isAct ? "#fde047" : "#e2e8f0";
      return `<button type="button" class="clean-pill-btn goes-filter-btn" data-goes-prod="${escHtml(p.code)}" title="${escHtml(p.desc)}" style="background:${bg}; border-color:${bd}; color:${col}; font-size:9px; padding:3px 6px;">${escHtml(p.label)}</button>`;
    }).join("");

    cardDetails.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; font-family:monospace; font-size:9.8px; color:#cbd5e1; margin-bottom:5px;">
        <span>Product: <b style="color:#fde68a;">${escHtml(prod.label)}</b></span>
        <span style="color:#7dd3fc;">${escHtml(prod.desc)}</span>
      </div>
      <div style="border-radius:7px; overflow:hidden; border:1px solid rgba(56,189,248,0.34); background:#020617; margin-bottom:6px;">
        <img id="goes-card-preview-img" src="${escHtml(previewSrc)}" crossorigin="anonymous" alt="${escHtml(st.title)} ${escHtml(prod.label)}" style="width:100%; max-height:175px; object-fit:contain; display:block; background:#020617;" />
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:3px 7px; font-family:monospace; font-size:8.8px; color:#cbd5e1; background:rgba(8,14,28,0.95); border-top:1px solid rgba(148,163,184,0.2);">
          <span>📷 NOAA / NESDIS STAR ABI (${escHtml(st.activeSatId)})</span>
          <span id="goes-card-capture-ts" style="color:#fde68a; white-space:nowrap;">Captured: ${escHtml(st.capturedUtc)}</span>
        </div>
      </div>
      <div style="font-size:9px; font-weight:700; color:#7dd3fc; margin-bottom:4px; font-family:monospace;">SPECTRAL FILTERS (CLICK TO SWITCH LIVE ON GLOBE):</div>
      <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:4px; margin-bottom:7px;">
        ${filterBtnsHtml}
      </div>
      <div style="display:flex; align-items:center; gap:8px; margin-bottom:7px; font-family:monospace; font-size:9.5px; color:#cbd5e1;">
        <span>Opacity:</span>
        <input id="goes-card-opacity" type="range" min="15" max="100" value="${Math.round(st.opacity * 100)}" style="flex:1; accent-color:${st.accentHex}; cursor:pointer;" />
        <b id="goes-card-opacity-val" style="color:#fde68a; min-width:34px; text-align:right;">${Math.round(st.opacity * 100)}%</b>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:5px;">
        <button type="button" id="goes-card-center" class="clean-pill-btn" style="border-color:${st.accentHex}; color:#bae6fd;">🎯 Center Footprint</button>
        <button type="button" id="goes-card-refresh" class="clean-pill-btn" style="border-color:#34d399; color:#a7f3d0;">🔄 Refresh Imagery</button>
        <button type="button" id="goes-card-off" class="clean-pill-btn" style="border-color:#f43f5e; color:#fda4af;">✕ Layer Off</button>
      </div>
    `;

    card.style.display = "block";
    window.__layoutGlobesOverlays?.();

    const previewImg = cardDetails.querySelector("#goes-card-preview-img");
    if (previewImg) {
      previewImg.onerror = () => {
        if (previewImg.dataset.fbDone) return;
        previewImg.dataset.fbDone = "1";
        previewImg.src = `${buildGoesStarUrl(st.activeSatId, "GEOCOLOR", "678x678")}?t=${cacheBust}`;
      };
    }

    for (const fBtn of cardDetails.querySelectorAll(".goes-filter-btn")) {
      fBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const prodCode = fBtn.getAttribute("data-goes-prod");
        if (prodCode) setGoesProduct(st.key, prodCode);
      });
    }

    const opSlider = cardDetails.querySelector("#goes-card-opacity");
    const opVal = cardDetails.querySelector("#goes-card-opacity-val");
    opSlider?.addEventListener("input", () => {
      const pct = Number(opSlider.value);
      if (opVal) opVal.textContent = `${pct}%`;
      setGoesOpacity(st.key, pct / 100);
    });

    cardDetails.querySelector("#goes-card-center")?.addEventListener("click", () => {
      if (lunarCameraState?.focusMode !== "EARTH") {
        document.getElementById("btn-focus-earth")?.click();
      }
      if (typeof startCameraSlerpTo === "function") {
        startCameraSlerpTo(15.0, st.lon0Deg, 195.0);
      }
    });

    cardDetails.querySelector("#goes-card-refresh")?.addEventListener("click", () => {
      refreshGoesSatellite(st, true);
    });

    cardDetails.querySelector("#goes-card-off")?.addEventListener("click", () => {
      setGoesEnabled(st.key, false);
      card.style.display = "none";
    });
  }

  function loadCrossOriginImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      const timer = setTimeout(() => reject(new Error("timeout")), 25000);
      img.onload = () => {
        clearTimeout(timer);
        if (img.naturalWidth > 0 && img.naturalHeight > 0) resolve(img);
        else reject(new Error("empty image"));
      };
      img.onerror = () => {
        clearTimeout(timer);
        reject(new Error("image load error"));
      };
      img.src = url;
    });
  }

  async function refreshGoesSatellite(st, force = false) {
    if (!st.enabled) return;
    if (!force && st.loading) return;
    const seq = ++st.loadSeq;
    st.loading = true;
    updatePillUi(st);

    const product = st.product || "GEOCOLOR";
    let targetSat = st.satId;
    let capturedUtc = null;
    let imgUrl = `${buildGoesStarUrl(targetSat, product, "1808x1808")}?t=${Math.floor(Date.now() / 60000)}`;
    let previewUrl = `${buildGoesStarUrl(targetSat, product, "678x678")}?t=${Math.floor(Date.now() / 60000)}`;

    try {
      if (window.globeDesktopAPI?.fetchGoesMeta) {
        const meta = await window.globeDesktopAPI.fetchGoesMeta(targetSat, product, force);
        if (seq !== st.loadSeq) return;
        if (meta && meta.ok) {
          if (meta.capturedUtc) capturedUtc = meta.capturedUtc;
          if (meta.imageUrl) imgUrl = meta.imageUrl;
          if (meta.previewUrl) previewUrl = meta.previewUrl;
        }
      }
    } catch (_e) {}

    let img = null;
    try {
      img = await loadCrossOriginImage(imgUrl);
    } catch (_err) {
      if (st.fallbackSatId && st.fallbackSatId !== targetSat) {
        targetSat = st.fallbackSatId;
        imgUrl = `${buildGoesStarUrl(targetSat, product, "1808x1808")}?t=${Math.floor(Date.now() / 60000)}`;
        previewUrl = `${buildGoesStarUrl(targetSat, product, "678x678")}?t=${Math.floor(Date.now() / 60000)}`;
        try {
          img = await loadCrossOriginImage(imgUrl);
        } catch (_err2) {}
      }
    }

    if (seq !== st.loadSeq) return;

    if (!capturedUtc) {
      try {
        capturedUtc = await probeUrlCaptureTimestamp(imgUrl);
      } catch (_e) {}
    }
    if (!capturedUtc || capturedUtc.startsWith("--")) {
      capturedUtc = formatCaptureTimestamp(Date.now()).utcShort;
    }

    if (img) {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.NoColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      tex.flipY = true;
      tex.needsUpdate = true;

      const prevTex = st.texture;
      st.texture = tex;
      st.mat.uniforms.uMap.value = tex;
      st.mat.uniforms.uHasMap.value = 1.0;
      if (prevTex && prevTex !== tex) prevTex.dispose();

      st.hasTexture = true;
      st.activeSatId = targetSat;
      st.capturedUtc = capturedUtc;
      st.previewUrl = previewUrl;
      st.lastFetchMs = Date.now();

      const prodMeta = getProductMeta(product);
      registerImageCapture(st.ledgerKey, {
        capturedUtc,
        label: `${st.title} (${prodMeta.short})`,
        source: `NOAA NESDIS STAR ${targetSat} ABI`
      });

      const sub = document.getElementById("status-subtitle");
      if (sub) {
        sub.textContent = `🛰️ ${st.title} ${prodMeta.short} active • Captured: ${capturedUtc}`;
      }
    }

    st.loading = false;
    updatePillUi(st);
    if (isGoesCardOpen(st)) {
      openGoesInfoCard(st.key);
    }
  }

  function setGoesEnabled(satKey, on) {
    const st = SATS[satKey];
    if (!st) return;
    st.enabled = Boolean(on);
    if (st.enabled) {
      if (!st.product) st.product = "GEOCOLOR";
      if (lunarCameraState?.focusMode !== "EARTH") {
        document.getElementById("btn-focus-earth")?.click();
      }
      updatePillUi(st);
      openGoesInfoCard(satKey);
      refreshGoesSatellite(st, !st.hasTexture);
    } else {
      updatePillUi(st);
      const sub = document.getElementById("status-subtitle");
      if (sub) sub.textContent = `${st.title} Hidden.`;
    }
  }

  function setGoesProduct(satKey, productCode) {
    const st = SATS[satKey];
    if (!st) return;
    const valid = GOES_PRODUCTS.some((p) => p.code === productCode);
    st.product = valid ? productCode : "GEOCOLOR";
    if (!st.enabled) st.enabled = true;
    updatePillUi(st);
    if (isGoesCardOpen(st)) openGoesInfoCard(satKey);
    refreshGoesSatellite(st, true);
  }

  function setGoesOpacity(satKey, alpha) {
    const st = SATS[satKey];
    if (!st) return;
    const clamped = THREE.MathUtils.clamp(Number(alpha) || 0.85, 0.15, 1.0);
    st.opacity = clamped;
    if (st.mat) st.mat.uniforms.uOpacity.value = clamped;
    writeSavedWxOpacity(st.storageKey, clamped);
    updatePillUi(st);

    const uiShellSlider = document.getElementById(satKey === "east" ? "slider-goes-east-opacity" : "slider-goes-west-opacity");
    if (uiShellSlider && Number(uiShellSlider.value) !== Math.round(clamped * 100)) {
      uiShellSlider.value = String(Math.round(clamped * 100));
    }
  }

  function getGoesOpacity(satKey) {
    return SATS[satKey]?.opacity ?? 0.85;
  }

  window.__setGoesOpacity = setGoesOpacity;
  window.__getGoesOpacity = getGoesOpacity;
  window.__openGoesInfoCard = openGoesInfoCard;
  window.__setGoesProduct = setGoesProduct;

  window.addEventListener("click", (ev) => {
    const t = ev.target;
    if (!t || typeof t.closest !== "function") return;
    if (t.closest("#btn-wx-goes-east")) {
      setGoesEnabled("east", !SATS.east.enabled);
      return;
    }
    if (t.closest("#btn-wx-goes-west")) {
      setGoesEnabled("west", !SATS.west.enabled);
      return;
    }
    if (t.closest("#goes-east-pill")) {
      openGoesInfoCard("east");
      return;
    }
    if (t.closest("#goes-west-pill")) {
      openGoesInfoCard("west");
      return;
    }
    if (t.closest("#btn-radar-refresh")) {
      if (SATS.east.enabled) refreshGoesSatellite(SATS.east, true);
      if (SATS.west.enabled) refreshGoesSatellite(SATS.west, true);
    }
  }, true);

  setInterval(() => {
    if (SATS.east.enabled) refreshGoesSatellite(SATS.east, false);
    if (SATS.west.enabled) refreshGoesSatellite(SATS.west, false);
  }, 600000);

  function syncLoop() {
    const onEarth = (!lunarCameraState || lunarCameraState.focusMode === "EARTH") &&
      (document.body?.dataset?.uiContext === "EARTH" || !document.body?.dataset?.uiContext);
    const alt = cameraState && Number.isFinite(cameraState.logAlt) ? Math.exp(cameraState.logAlt) : 200;
    const aboveSurfaceFloor = alt > 0.025;
    const baseLift = THREE.MathUtils.clamp(alt * 0.08, 0.018, 0.13);
    const lowAltFade = THREE.MathUtils.smoothstep(alt, 0.025, 0.09);

    for (const st of [SATS.east, SATS.west]) {
      if (!st.mesh || !st.mat) continue;
      st.mesh.visible = Boolean(st.enabled && onEarth && aboveSurfaceFloor && st.hasTexture);
      if (st.mesh.visible) {
        st.mesh.scale.setScalar((R_BASE_GLOBE + baseLift + st.liftExtra) / R_BASE_GLOBE);
        st.mat.uniforms.uOpacity.value = st.opacity * (0.25 + 0.75 * lowAltFade);
      }
    }
    requestAnimationFrame(syncLoop);
  }
  requestAnimationFrame(syncLoop);

  console.log("[GOES REV 14.02] GOES-East (GOES-19) & GOES-West (GOES-18) Full-Disk GeoColor + Spectral Filter engine initialized.");
}
