/**
 * @file cloud_layer_engine.js
 * @module GlobalCloudLayerEngine
 * @description
 * 4K Real-Time Global Cloud Deck Shader Engine (`#btn-wx-clouds`).
 *
 * Responsibilities:
 * 1. Composites 4096×2048 NASA GIBS VIIRS Daylight TrueColor imagery (`visBuf`) with 4096×2048
 *    Nighttime 11.45 µm Thermal IR (`nightIrBuf`) and Daytime IR assist (`dayIrBuf`) inside a
 *    solar-terminator-aware custom GLSL `ShaderMaterial` (`uSunDir`).
 * 2. Renders on a dedicated spherical shell (`R_BASE_GLOBE * 1.0052`) with `polygonOffset` and
 *    `depthWrite: false` to prevent logarithmic depth Z-fighting against Z:4–Z:19 slippy tiles.
 */
import { formatCaptureTimestamp, registerImageCapture } from "./image_metadata_helper.js";

export function initGlobalCloudLayer(api) {
  const {
    THREE, globeGroup, renderer, cameraState, lunarCameraState,
    solarState, R_BASE_GLOBE
  } = api;

  const st = {
    enabled: false, loading: false, mode: 0, // 0=AUTO(VIS+IR), 1=VIS, 2=IR
    opacity: 0.88, lastFetchMs: 0, visSource: "Pending", irSource: "Pending",
    dayIrSource: "Pending", irInvert: 0.0, dayIrInvert: 0.0, updatedUtc: "--:--"
  };
  window.__CLOUD_LAYER_STATE = st;
  console.info('[CLOUD LAYER] 4K NASA GIBS VIIRS Daylight VIS + 11.45µm Thermal IR shader engine initialized.');

  function makeTexCanvas(w = 4096, h = 2048) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, w, h);
    const tex = new THREE.CanvasTexture(c);
    // CRITICAL: Keep raw sRGB [0..1] values for custom ShaderMaterial (no pow 2.2 crush)
    tex.colorSpace = THREE.NoColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return { canvas: c, ctx, texture: tex };
  }

  const visBuf     = makeTexCanvas(4096, 2048); // 4K Daylight Visible TrueColor
  const nightIrBuf = makeTexCanvas(4096, 2048); // 4K Nighttime 11.45 um Thermal IR
  const dayIrBuf   = makeTexCanvas(2048, 1024); // Co-registered Daytime 11.45 um Thermal IR assist

  const scratch = document.createElement("canvas");
  scratch.width = 1024; scratch.height = 1024;
  const sCtx = scratch.getContext("2d", { willReadFrequently: true });

  const cloudMat = new THREE.ShaderMaterial({
    uniforms: {
      uVisMap:      { value: visBuf.texture },
      uDayIrMap:    { value: dayIrBuf.texture },
      uNightIrMap:  { value: nightIrBuf.texture },
      uSunDir:      { value: solarState.sunUnitVec },
      uOpacity:     { value: st.opacity },
      uHasVis:      { value: 0.0 },
      uHasDayIr:    { value: 0.0 },
      uHasNightIr:  { value: 0.0 },
      uDayIrInvert: { value: 0.0 },
      uIrInvert:    { value: 0.0 },
      uMode:        { value: 0 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vUnitNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vUnitNormal = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uVisMap;
      uniform sampler2D uDayIrMap;
      uniform sampler2D uNightIrMap;
      uniform vec3 uSunDir;
      uniform float uOpacity;
      uniform float uHasVis;
      uniform float uHasDayIr;
      uniform float uHasNightIr;
      uniform float uDayIrInvert;
      uniform float uIrInvert;
      uniform int uMode;
      varying vec2 vUv;
      varying vec3 vUnitNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 N = normalize(vUnitNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        if (dot(N, V) <= 0.0) discard;

        float ndotl = dot(N, normalize(uSunDir));
        float dayBlend = smoothstep(-0.08, 0.14, ndotl);
        float twilight = exp(-pow((ndotl - 0.01) / 0.085, 2.0));

        // 1. Daylight Visible (4K VIIRS TrueColor in true sRGB space)
        vec4 visS = texture2D(uVisMap, vUv);
        float vLuma = dot(visS.rgb, vec3(0.299, 0.587, 0.114));
        float cMin  = min(visS.r, min(visS.g, visS.b));
        float cMax  = max(visS.r, max(visS.g, visS.b));
        float sat   = (cMax - cMin) / max(cMax, 0.001);
        float warmSand = smoothstep(0.05, 0.20, visS.r - visS.b);
        float neutralMask = 1.0 - smoothstep(0.16, 0.44, sat);
        float cloudScore  = vLuma * neutralMask * (1.0 - warmSand * 0.72);
        float visCloud    = uHasVis * visS.a * smoothstep(0.30, 0.74, cloudScore);

        // Co-registered Daytime 11.45 um IR assist (lifts high clouds over bright deserts)
        vec4 dIrS = texture2D(uDayIrMap, vUv);
        float dIrLuma = dot(dIrS.rgb, vec3(0.299, 0.587, 0.114));
        float dCold   = mix(dIrLuma, 1.0 - dIrLuma, uDayIrInvert);
        float dayIrCloud = uHasDayIr * dIrS.a * smoothstep(0.48, 0.84, dCold);

        float dayCloud = (uHasVis > 0.5)
          ? clamp(max(visCloud, dayIrCloud * 0.78), 0.0, 1.0)
          : dayIrCloud;

        // 2. Darkness 11.45 um Thermal IR (4K VIIRS Band I5 Night in true sRGB space)
        vec4 nIrS = texture2D(uNightIrMap, vUv);
        float nIrLuma = dot(nIrS.rgb, vec3(0.299, 0.587, 0.114));
        float nCold   = mix(nIrLuma, 1.0 - nIrLuma, uIrInvert);
        float nightIrCloud = uHasNightIr * nIrS.a * smoothstep(0.42, 0.84, nCold);
        float nightCloud = (uHasNightIr > 0.5) ? nightIrCloud : dayCloud * 0.70;

        // Daylight shading: crisp sunlit cloud tops + golden-amber twilight limb
        float solarLit = 0.72 + 0.28 * clamp(ndotl, 0.0, 1.0);
        vec3 dayCol = mix(vec3(0.84, 0.89, 0.96), vec3(1.0, 0.996, 0.99), smoothstep(0.18, 0.80, dayCloud)) * solarLit;
        dayCol += vec3(0.98, 0.52, 0.24) * twilight * 0.34 * dayCloud;

        // Nighttime simulation: realistic moonlit silver-slate clouds
        float limb = pow(1.0 - max(0.0, dot(N, V)), 2.5);
        vec3 nightCol = mix(vec3(0.18, 0.27, 0.42), vec3(0.66, 0.76, 0.90), smoothstep(0.16, 0.84, nightCloud));
        nightCol += vec3(0.12, 0.18, 0.30) * limb;

        float dayA   = smoothstep(0.03, 0.92, dayCloud) * 0.94;
        float nightA = smoothstep(0.04, 0.92, nightCloud) * 0.82;
        vec3 col = (uMode == 1) ? dayCol : (uMode == 2) ? nightCol : mix(nightCol, dayCol, dayBlend);
        float a  = (uMode == 1) ? dayA   : (uMode == 2) ? nightA   : mix(nightA, dayA, dayBlend);
        a *= uOpacity;
        if (a < 0.02) discard;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.96));
      }
    `,
    transparent: true, depthTest: true, depthFunc: THREE.LessEqualDepth, depthWrite: false, side: THREE.FrontSide
  });

  // Match base globe tessellation (256x192, max chord sagitta ~0.011) and lift above
  // Earth's base/overlay tiles (R_BASE_GLOBE + 0.003) so flat triangle centers never
  // dip below the surface and punch Z-fighting holes through the cloud deck.
  const cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(R_BASE_GLOBE, 256, 192), cloudMat);
  cloudMesh.scale.setScalar((R_BASE_GLOBE + 0.16) / R_BASE_GLOBE);
  cloudMesh.renderOrder = 51;
  cloudMesh.visible = false;
  globeGroup.add(cloudMesh);

  const pill = document.createElement("div");
  pill.id = "cloud-status-pill";
  pill.style.cssText =
    "position:fixed;top:var(--uis-below-topbar,84px);right:24px;z-index:36;display:none;cursor:pointer;" +
    "padding:5px 10px;border-radius:8px;background:rgba(10,16,30,0.92);backdrop-filter:blur(12px);" +
    "border:1px solid #7dd3fc;color:#e0f2fe;font:700 10px ui-monospace,SFMono-Regular,Menlo,monospace;" +
    "box-shadow:0 8px 24px rgba(0,0,0,0.65);";
  pill.title = "Click to cycle Cloud Mode: Auto (4K Day VIS + 4K Night IR) / Day Visible Only / Night IR Only";
  document.body.appendChild(pill);

  function updatePill() {
    const modes = ["AUTO: 4K DAY VIS + NIGHT IR", "4K DAY VISIBLE ONLY", "4K NIGHT 11.45µm IR ONLY"];
    pill.style.display = st.enabled ? "block" : "none";
    const cap = st.captureUtc || st.updatedUtc || "--:-- UTC";
    pill.textContent = `☁️ ${modes[st.mode]} • VIS:${st.visSource} • IR:${st.irSource} • Captured: ${cap} ⇄`;
  }

  pill.addEventListener("click", () => {
    st.mode = (st.mode + 1) % 3;
    cloudMat.uniforms.uMode.value = st.mode;
    updatePill();
  });

  function isoDay(daysBack) {
    return new Date(Date.now() - daysBack * 86400000).toISOString().slice(0, 10);
  }

  function gibsWmsUrl(layer, dateStr, bbox, w, h) {
    return (
      "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?" +
      `SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=${encodeURIComponent(layer)}` +
      `&STYLES=&SRS=EPSG:4326&BBOX=${bbox}&WIDTH=${w}&HEIGHT=${h}` +
      `&FORMAT=image/png&TRANSPARENT=TRUE&TIME=${dateStr}`
    );
  }

  function loadImg(url) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      const t = setTimeout(() => rej(new Error("timeout")), 22000);
      img.onload = () => { clearTimeout(t); res(img); };
      img.onerror = () => { clearTimeout(t); rej(new Error("img err")); };
      img.src = url;
    });
  }

  // Merge non-black opaque pixels from a fresh swath over an existing mosaic tile
  function mergeNonEmptySwath(img, dstCtx, dx, dy, tw, th) {
    if (scratch.width !== tw || scratch.height !== th) {
      scratch.width = tw; scratch.height = th;
    }
    sCtx.clearRect(0, 0, tw, th);
    sCtx.drawImage(img, 0, 0, tw, th);
    const src = sCtx.getImageData(0, 0, tw, th);
    const dst = dstCtx.getImageData(dx, dy, tw, th);
    const sd = src.data, dd = dst.data;
    let copied = 0;
    for (let i = 0; i < sd.length; i += 4) {
      if (sd[i + 3] > 24 && (sd[i] + sd[i + 1] + sd[i + 2]) > 18) {
        dd[i] = sd[i]; dd[i + 1] = sd[i + 1]; dd[i + 2] = sd[i + 2]; dd[i + 3] = sd[i + 3];
        copied++;
      }
    }
    if (copied > 200) dstCtx.putImageData(dst, dx, dy);
    return copied;
  }

  function sampleCoveragePct(buf) {
    const W = buf.canvas.width, H = buf.canvas.height;
    const d = buf.ctx.getImageData(0, H >> 2, W, H >> 1).data;
    let nonEmpty = 0, total = 0;
    for (let i = 0; i < d.length; i += 128) {
      total++;
      if (d[i + 3] > 20 && (d[i] + d[i + 1] + d[i + 2]) > 15) nonEmpty++;
    }
    return total ? Math.round((nonEmpty / total) * 100) : 0;
  }

  function calibrateIrPolarity(buf, uniformName) {
    const W = buf.canvas.width, H = buf.canvas.height;
    const bandMean = (y0, h) => {
      const d = buf.ctx.getImageData(0, y0, W, h).data;
      let sum = 0, n = 0;
      for (let i = 0; i < d.length; i += 64) {
        if (d[i + 3] > 180 && (d[i] + d[i + 1] + d[i + 2]) > 6) {
          sum += (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
          n++;
        }
      }
      return n ? sum / n : 0.5;
    };
    const antarcticLuma = bandMean(Math.floor(H * 0.89), Math.floor(H * 0.06));
    const tropicLuma    = bandMean(Math.floor(H * 0.44), Math.floor(H * 0.12));
    // Frigid Antarctica is coldest -> if darker than tropics, warm=bright so invert for cold=bright
    const invert = antarcticLuma < tropicLuma ? 1.0 : 0.0;
    cloudMat.uniforms[uniformName].value = invert;
    return { ant: +antarcticLuma.toFixed(3), trp: +tropicLuma.toFixed(3), invert };
  }

  // Loads a 4K (4x2 x 1024px) or 2K (1x1) GIBS layer: yesterday's full base + today's non-black swaths
  async function loadTiledGIBS(layers, buf, cols, rows, onProgress) {
    const W = buf.canvas.width, H = buf.canvas.height;
    const tw = W / cols, th = H / rows;
    const dToday = isoDay(0), dPrev = isoDay(1), dOld = isoDay(2);
    buf.ctx.clearRect(0, 0, W, H);

    const tiles = [];
    for (let r = 0; r < rows; r++) {
      const latMax = 90 - r * (180 / rows), latMin = latMax - (180 / rows);
      for (let c = 0; c < cols; c++) {
        const lonMin = -180 + c * (360 / cols), lonMax = lonMin + (360 / cols);
        tiles.push({ dx: c * tw, dy: r * th, bbox: `${lonMin},${latMin},${lonMax},${latMax}` });
      }
    }

    for (const layer of layers) {
      let baseOk = 0, baseDate = dPrev;
      // 1. Fetch yesterday's full global mosaic in parallel
      await Promise.all(tiles.map(async (t) => {
        try {
          let img;
          try { img = await loadImg(gibsWmsUrl(layer, dPrev, t.bbox, tw, th)); }
          catch (_e) { img = await loadImg(gibsWmsUrl(layer, dOld, t.bbox, tw, th)); baseDate = dOld; }
          buf.ctx.drawImage(img, t.dx, t.dy, tw, th);
          baseOk++;
          buf.texture.needsUpdate = true;
          if (onProgress) onProgress(baseOk, tiles.length);
        } catch (_e) {}
      }));

      const cov = sampleCoveragePct(buf);
      if (baseOk < Math.ceil(tiles.length * 0.5) || cov < 15) continue;

      // 2. Overlay today's fresh orbital swaths without letting black nodata erase yesterday
      let freshTiles = 0;
      await Promise.all(tiles.map(async (t) => {
        try {
          const img = await loadImg(gibsWmsUrl(layer, dToday, t.bbox, tw, th));
          if (mergeNonEmptySwath(img, buf.ctx, t.dx, t.dy, tw, th) > 4000) {
            freshTiles++;
            buf.texture.needsUpdate = true;
          }
        } catch (_e) {}
      }));

      const dateTag = freshTiles > 0 ? `${dToday}+${baseDate.slice(5)}` : baseDate;
      return { ok: true, layer, date: dateTag, baseDate, cov: sampleCoveragePct(buf), freshTiles };
    }
    return { ok: false, cov: 0 };
  }

  async function refreshClouds(force = false) {
    if (!st.enabled || st.loading) return;
    if (!force && Date.now() - st.lastFetchMs < 1800000 && cloudMat.uniforms.uHasVis.value > 0.5) return;
    st.loading = true;
    st.lastFetchMs = Date.now();
    st.updatedUtc = formatCaptureTimestamp(Date.now()).utcShort;
    st.captureUtc = st.updatedUtc;
    st.visSource = "Loading 4K..."; st.irSource = "Loading 4K...";
    updatePill();

    try {
      const [visRes, nightIrRes, dayIrRes] = await Promise.all([
        loadTiledGIBS([
          "VIIRS_NOAA20_CorrectedReflectance_TrueColor",
          "VIIRS_SNPP_CorrectedReflectance_TrueColor",
          "MODIS_Terra_CorrectedReflectance_TrueColor"
        ], visBuf, 4, 2, (n, tot) => {
          st.visSource = `4K VIS (${n}/${tot})`;
          cloudMat.uniforms.uHasVis.value = 1.0;
          updatePill();
        }),
        loadTiledGIBS([
          "VIIRS_NOAA20_Brightness_Temp_BandI5_Night",
          "VIIRS_SNPP_Brightness_Temp_BandI5_Night"
        ], nightIrBuf, 4, 2, (n, tot) => {
          st.irSource = `4K IR (${n}/${tot})`;
          cloudMat.uniforms.uHasNightIr.value = 1.0;
          updatePill();
        }),
        loadTiledGIBS([
          "VIIRS_NOAA20_Brightness_Temp_BandI5_Day",
          "VIIRS_SNPP_Brightness_Temp_BandI5_Day"
        ], dayIrBuf, 1, 1, null)
      ]);

      if (visRes.ok) {
        cloudMat.uniforms.uHasVis.value = 1.0;
        const p = visRes.layer.split("_");
        st.visSource = `4K ${p[0]}-${p[1]} (${visRes.date})`;
      } else {
        cloudMat.uniforms.uHasVis.value = 0.0;
        st.visSource = "Unavailable";
      }

      let calNight = null, calDay = null;
      if (nightIrRes.ok) {
        cloudMat.uniforms.uHasNightIr.value = 1.0;
        calNight = calibrateIrPolarity(nightIrBuf, "uIrInvert");
        st.irInvert = calNight.invert;
        st.irSource = `4K ${nightIrRes.layer.split("_")[0]}-I5 (${nightIrRes.date})`;
      } else {
        cloudMat.uniforms.uHasNightIr.value = 0.0;
        st.irSource = "Unavailable";
      }

      if (dayIrRes.ok) {
        cloudMat.uniforms.uHasDayIr.value = 1.0;
        calDay = calibrateIrPolarity(dayIrBuf, "uDayIrInvert");
        st.dayIrInvert = calDay.invert;
        st.dayIrSource = dayIrRes.layer;
      }

      const anyFresh = (visRes.freshTiles || 0) > 0 || (nightIrRes.freshTiles || 0) > 0;
      const baseDay = (visRes.ok ? visRes.baseDate : nightIrRes.ok ? nightIrRes.baseDate : isoDay(1));
      st.captureUtc = anyFresh
        ? formatCaptureTimestamp(Date.now()).utcShort
        : `${baseDay} 12:00 UTC`;
      st.updatedUtc = st.captureUtc;
      window.__CLOUDS_CAPTURE_UTC = st.captureUtc;
      registerImageCapture("global_clouds", { capturedUtc: st.captureUtc, label: "4K Global Clouds", source: `NASA GIBS ${st.visSource}` });

      console.log(
        `[CLOUDS REV 14.01] 4K GIBS Synced | VIS=${st.visSource} (cov=${visRes.cov}%, fresh=${visRes.freshTiles || 0}/8) | ` +
        `NightIR=${st.irSource} (cov=${nightIrRes.cov}%, cal=${JSON.stringify(calNight)}) | Captured=${st.captureUtc}`
      );
    } finally {
      st.loading = false;
      updatePill();
    }
  }

  window.addEventListener("click", (ev) => {
    const btn = ev.target?.closest?.("#btn-wx-clouds");
    if (btn) {
      st.enabled = !st.enabled;
      btn.classList.toggle("cloud-active", st.enabled);
      const sub = document.getElementById("status-subtitle");
      if (st.enabled) {
        if (lunarCameraState?.focusMode !== "EARTH") document.getElementById("btn-focus-earth")?.click();
        if (sub) sub.textContent = "☁️ 4K Global Cloud Layer Active (NASA GIBS VIIRS Daylight Visible + Night 11.45 µm Thermal IR)";
        refreshClouds(true);
      } else if (sub) {
        sub.textContent = "Global Cloud Layer Hidden.";
      }
      updatePill();
      return;
    }
    if (ev.target?.closest?.("#btn-radar-refresh") && st.enabled) {
      refreshClouds(true);
    }
  }, true);

  window.__setCloudOpacity = function (alpha) {
    st.opacity = THREE.MathUtils.clamp(Number(alpha) || 0.72, 0.10, 1.0);
  };
  window.__getCloudOpacity = function () {
    return st.opacity;
  };

  setInterval(() => { if (st.enabled) refreshClouds(false); }, 1800000);

  function syncLoop() {
    const onEarth = !lunarCameraState || lunarCameraState.focusMode === "EARTH";
    const alt = Math.exp(cameraState.logAlt);
    const aboveCloudFloor = alt > 0.032;
    cloudMesh.visible = st.enabled && onEarth && aboveCloudFloor;
    if (cloudMesh.visible) {
      cloudMat.uniforms.uSunDir.value.copy(solarState.sunUnitVec);
      // Keep cloud shell strictly above Earth tiles (+0.003) + 256x192 chord sagitta (~0.011),
      // while staying safely beneath the camera's near plane (alt * 0.85).
      const cloudLift = THREE.MathUtils.clamp(alt * 0.12, 0.024, 0.18);
      cloudMesh.scale.setScalar((R_BASE_GLOBE + cloudLift) / R_BASE_GLOBE);
      const lowAltFade = THREE.MathUtils.smoothstep(alt, 0.032, 0.08);
      const midAltFade = THREE.MathUtils.smoothstep(alt, 0.04, 0.35);
      cloudMat.uniforms.uOpacity.value = st.opacity * lowAltFade * (0.25 + 0.75 * midAltFade);
    }
    requestAnimationFrame(syncLoop);
  }
  requestAnimationFrame(syncLoop);
}
