/**
 * @file aurora_layer_engine.js
 * @module AuroraLayerEngine
 * @description
 * Real-time NOAA SWPC OVATION Auroral Oval global 3D textured spherical shell
 * supporting Northern and Southern hemispheres, Kp index, NOAA G-scale,
 * and North/South hemispheric power (GW) readout.
 */

function escHtml(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const auroraState = {
  enabled: false,
  loading: false,
  lastFetchMs: 0,
  obsTime: "",
  forecastTime: "",
  updatedUtc: "",
  kp: null,
  gScale: "G0",
  hemiPowerNorthGw: null,
  hemiPowerSouthGw: null,
  maxProb: 0,
  northPeakProb: 0,
  southPeakProb: 0,
  deps: {},
  mesh: null,
  texture: null,
  canvas: null,
  refreshTimer: null
};

function decodeBase64Bytes(b64) {
  const bin = atob(b64);
  const len = bin.length;
  const arr = new Uint8Array(len);
  for (let i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

function auroraColorRgba(prob) {
  if (prob < 4) return [0, 0, 0, 0];
  const t = Math.min(1, (prob - 4) / 96);
  // Green-to-cyan-to-magenta smooth intensity curve
  let r, g, b, a;
  if (t < 0.45) {
    const k = t / 0.45;
    r = Math.round(16 + k * 24);
    g = Math.round(180 + k * 75);
    b = Math.round(115 - k * 25);
    a = Math.round(35 + k * 155);
  } else if (t < 0.78) {
    const k = (t - 0.45) / 0.33;
    r = Math.round(40 + k * 140);
    g = Math.round(255 - k * 90);
    b = Math.round(90 + k * 125);
    a = Math.round(190 + k * 45);
  } else {
    const k = (t - 0.78) / 0.22;
    r = Math.round(180 + k * 68);
    g = Math.round(165 - k * 115);
    b = Math.round(215 + k * 40);
    a = Math.round(235 + k * 20);
  }
  return [r, g, b, Math.min(248, a)];
}

function paintAuroraCanvas(gridBytes) {
  const W = 720;
  const H = 362;
  if (!auroraState.canvas) {
    auroraState.canvas = document.createElement("canvas");
    auroraState.canvas.width = W;
    auroraState.canvas.height = H;
  }
  const ctx = auroraState.canvas.getContext("2d");
  const imgData = ctx.createImageData(W, H);
  const dst = imgData.data;

  const sample = (lat, lon) => {
    const ilat = Math.max(0, Math.min(180, Math.floor(lat) + 90));
    const ilon = ((Math.floor(lon) % 360) + 360) % 360;
    return gridBytes[ilat * 360 + ilon] || 0;
  };

  for (let py = 0; py < H; py++) {
    // Canvas y=0 corresponds to +90 deg North (flipY=true on Three.CanvasTexture)
    const latDeg = 90 - (py / (H - 1)) * 180;
    const latFloor = Math.floor(latDeg);
    const fy = latDeg - latFloor;
    for (let px = 0; px < W; px++) {
      // Three.js SphereGeometry u = (lon + 180) / 360 -> u=0 is lon=-180, u=0.5 is lon=0
      const lonDeg = -180 + (px / W) * 360;
      const lonFloor = Math.floor(lonDeg);
      const fx = lonDeg - lonFloor;

      const p00 = sample(latFloor, lonFloor);
      const p10 = sample(latFloor, lonFloor + 1);
      const p01 = sample(latFloor + 1, lonFloor);
      const p11 = sample(latFloor + 1, lonFloor + 1);

      const p0 = p00 + (p10 - p00) * fx;
      const p1 = p01 + (p11 - p01) * fx;
      const prob = p0 + (p1 - p0) * fy;

      const idx = (py * W + px) * 4;
      if (prob < 4) {
        dst[idx + 3] = 0;
      } else {
        const [r, g, b, a] = auroraColorRgba(prob);
        dst[idx] = r;
        dst[idx + 1] = g;
        dst[idx + 2] = b;
        dst[idx + 3] = a;
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

function ensureAuroraMesh(visible) {
  const { THREE, globeGroup, R_BASE_GLOBE } = auroraState.deps;
  if (!THREE || !globeGroup || !auroraState.canvas) return;
  if (!auroraState.texture) {
    const tex = new THREE.CanvasTexture(auroraState.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.flipY = true;
    auroraState.texture = tex;
  }
  if (!auroraState.mesh) {
    const geom = new THREE.SphereGeometry(R_BASE_GLOBE + 0.32, 96, 64);
    const mat = new THREE.MeshBasicMaterial({
      map: auroraState.texture,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide
    });
    auroraState.mesh = new THREE.Mesh(geom, mat);
    auroraState.mesh.name = "noaa_swpc_aurora_oval_shell";
    auroraState.mesh.renderOrder = 14;
    globeGroup.add(auroraState.mesh);
  }
  auroraState.texture.needsUpdate = true;
  auroraState.mesh.visible = Boolean(visible);
}

function updateAuroraPillUi() {
  const pill = document.getElementById("aurora-status-pill");
  const metaEl = document.getElementById("aurora-pill-meta");
  const statsEl = document.getElementById("aurora-pill-stats");
  const btn = document.getElementById("btn-wx-auroras");
  if (btn) btn.classList.toggle("aurora-active", auroraState.enabled);

  if (!pill) return;
  if (!auroraState.enabled || document.body?.dataset?.uiContext !== "EARTH") {
    pill.style.display = "none";
    window.__layoutGlobesOverlays?.();
    return;
  }

  pill.style.display = "block";
  if (metaEl) {
    metaEl.textContent = auroraState.loading
      ? "Syncing SWPC OVATION..."
      : `${auroraState.gScale || "G0"} • ${auroraState.updatedUtc || "Live"}`;
  }
  if (statsEl) {
    statsEl.innerHTML = `
      <span style="color:#fde68a;">Kp: <b>${auroraState.kp != null ? auroraState.kp : "--"}</b></span>
      <span style="color:#34d399;">N Peak: <b>${auroraState.northPeakProb || 0}%</b></span>
      <span style="color:#a78bfa;">S Peak: <b>${auroraState.southPeakProb || 0}%</b></span>
      <span style="color:#38bdf8;">Power N/S: <b>${auroraState.hemiPowerNorthGw ?? "--"}/${auroraState.hemiPowerSouthGw ?? "--"} GW</b></span>
    `;
  }
  window.__layoutGlobesOverlays?.();
}

export async function refreshAuroraOvation(force = false) {
  if (auroraState.loading) return;
  if (!window.globeDesktopAPI?.fetchAuroraOvation) return;
  auroraState.loading = true;
  updateAuroraPillUi();
  try {
    const res = await window.globeDesktopAPI.fetchAuroraOvation(force);
    if (res && res.gridBase64) {
      const grid = decodeBase64Bytes(res.gridBase64);
      auroraState.obsTime = res.obsTime || "";
      auroraState.forecastTime = res.forecastTime || "";
      auroraState.updatedUtc = res.updatedUtc || "";
      auroraState.kp = res.kp ?? null;
      auroraState.gScale = res.gScale || "G0";
      auroraState.hemiPowerNorthGw = res.hemiPowerNorthGw ?? null;
      auroraState.hemiPowerSouthGw = res.hemiPowerSouthGw ?? null;
      auroraState.maxProb = res.maxProb || 0;
      auroraState.northPeakProb = res.northPeakProb || 0;
      auroraState.southPeakProb = res.southPeakProb || 0;
      auroraState.lastFetchMs = Date.now();
      paintAuroraCanvas(grid);
      ensureAuroraMesh(auroraState.enabled);
    }
  } catch (err) {
    console.warn("[AURORA REV 14.00] Fetch warning:", err.message);
  } finally {
    auroraState.loading = false;
    updateAuroraPillUi();
  }
}

export function setAuroraLayerEnabled(on) {
  auroraState.enabled = Boolean(on);
  if (auroraState.mesh) auroraState.mesh.visible = auroraState.enabled;
  updateAuroraPillUi();
  if (auroraState.enabled) {
    refreshAuroraOvation(false);
    if (!auroraState.refreshTimer) {
      auroraState.refreshTimer = setInterval(() => {
        if (auroraState.enabled) refreshAuroraOvation(false);
      }, 180000);
    }
  }
}

export function initAuroraLayerEngine(deps = {}) {
  auroraState.deps = deps;
  if (window.__AURORA_ENGINE_INIT) return;
  window.__AURORA_ENGINE_INIT = true;

  const btn = document.getElementById("btn-wx-auroras");
  if (btn) {
    btn.addEventListener("click", (ev) => {
      if (ev.shiftKey && auroraState.enabled) refreshAuroraOvation(true);
      else setAuroraLayerEnabled(!auroraState.enabled);
    });
  }

  window.__AURORA_ENGINE = {
    getState: () => auroraState,
    setEnabled: setAuroraLayerEnabled,
    refresh: refreshAuroraOvation
  };
  console.log("[AURORA REV 14.00] Dedicated NOAA SWPC OVATION North/South Auroral Oval engine initialized.");
}
