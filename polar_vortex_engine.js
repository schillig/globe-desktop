// ============================================================================
// GLOBES — STRATOSPHERIC POLAR VORTEX & SUDDEN WARMING (SSW) ENGINE
// ----------------------------------------------------------------------------
// Real-time 168-point polar cap analyzer per hemisphere (Arctic & Antarctic)
// across three selectable stratospheric pressure levels:
//   - NOAA GFS 10 hPa (~30 km altitude, primary SSW diagnostic surface)
//   - NOAA GFS 30 hPa (~24 km middle stratosphere)
//   - ECMWF IFS 50 hPa (~20 km lower stratosphere / tropospheric coupling)
//
// Scientific Pipeline:
//   1. Fetches live geopotential height, temperature, wind speed & direction
//      over 7 latitude rings (35°..88°) x 24 longitudes (15° spacing).
//   2. Computes zonal-mean wind at 65° (u65, WMO major SSW reversal criterion
//      u65 < 0 m/s), Fourier Wave-1 (displacement) & Wave-2 (split/elongation)
//      harmonics, inverse-height weighted vortex core centroid, and secondary
//      split-lobe detection.
//   3. Extracts Marching-Squares geopotential isoheight contours & +8°C / +14°C
//      stratospheric warming anomaly lobes.
//   4. Renders isoheight contours, advected wind streamlines, core/warming
//      markers, and invokes window.__drawPolarVortexForecastTrack() on the
//      shared #am-labels-canvas (labelsCtx) every animation frame.
// ============================================================================

export function initPolarVortexTracker(api) {
  const {
    THREE, camera, cameraState, lunarCameraState, labelsCtx,
    R_BASE_GLOBE, DEG2RAD, RAD2DEG, latLonToVector3
  } = api;

  const MODELS = {
    GFS_10:   { id: "GFS_10",   label: "GFS 10 hPa",   lvl: "10hPa", altKm: "~30 km", ep: "https://api.open-meteo.com/v1/gfs" },
    GFS_30:   { id: "GFS_30",   label: "GFS 30 hPa",   lvl: "30hPa", altKm: "~24 km", ep: "https://api.open-meteo.com/v1/gfs" },
    ECMWF_50: { id: "ECMWF_50", label: "ECMWF 50 hPa", lvl: "50hPa", altKm: "~20 km", ep: "https://api.open-meteo.com/v1/ecmwf" }
  };
  const RING_LATS = [35, 45, 55, 65, 75, 82, 88]; // 7 rings x 24 lons = 168 pts/hemisphere
  const N_LAT = RING_LATS.length, N_LON = 24, DLON = 15;

  const st = {
    enabled: false, fetching: false, modelId: "GFS_10",
    lastFetchMs: 0, lastFrameMs: performance.now(),
    arctic: null, antarctic: null, particles: [],
    jumpBoxes: [], coreBoxes: [], modelBox: null, downX: 0, downY: 0
  };
  window.__POLAR_VORTEX_STATE = st;
  console.info("[POLAR VORTEX] Initialized 168-pt Arctic/Antarctic stratospheric analyzer (models: GFS 10/30 hPa, ECMWF 50 hPa).");

  function drawPill(ctx, x, y, w, h) {
  // __PV_EARTH_ONLY_GUARD
  if (typeof document !== 'undefined' && document.body && document.body.dataset.uiContext && document.body.dataset.uiContext !== 'EARTH') return;
    const r = Math.min(5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  function extractContours(grid, lats, fieldFn, level) {
    const segs = [];
    const lerp = (a, b, va, vb) => {
      const d = vb - va;
      return Math.abs(d) < 1e-6 ? (a + b) * 0.5 : a + ((level - va) / d) * (b - a);
    };
    for (let i = 0; i < N_LAT - 1; i++) {
      const lat0 = lats[i], lat1 = lats[i + 1];
      for (let j = 0; j < N_LON; j++) {
        const j1 = (j + 1) % N_LON;
        const lon0 = -180 + j * DLON, lon1 = lon0 + DLON;
        const v0 = fieldFn(grid[i][j]),     v1 = fieldFn(grid[i][j1]);
        const v2 = fieldFn(grid[i + 1][j1]), v3 = fieldFn(grid[i + 1][j]);
        const pts = [];
        if ((v0 < level) !== (v1 < level)) pts.push([lat0, lerp(lon0, lon1, v0, v1)]);
        if ((v1 < level) !== (v2 < level)) pts.push([lerp(lat0, lat1, v1, v2), lon1]);
        if ((v2 < level) !== (v3 < level)) pts.push([lat1, lerp(lon1, lon0, v2, v3)]);
        if ((v3 < level) !== (v0 < level)) pts.push([lerp(lat1, lat0, v3, v0), lon0]);
        if (pts.length === 2) segs.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
        else if (pts.length === 4) {
          segs.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
          segs.push([pts[2][0], pts[2][1], pts[3][0], pts[3][1]]);
        }
      }
    }
    return segs;
  }

  function analyzeGrid(hemi, grid, lats, model, sourceLabel) {
    const isN = hemi === "NORTH";
    let minG = Infinity, maxG = -Infinity, minT = Infinity, maxKt = 0;
    let coreCell = grid[N_LAT - 1][0];
    let warmPeak = { lat: isN ? 60 : -60, lon: 0, tempC: -60, anomC: 0 };

    // 1. Zonal means per latitude ring & extrema
    for (let i = 0; i < N_LAT; i++) {
      let sumT = 0;
      for (let j = 0; j < N_LON; j++) sumT += grid[i][j].tempC;
      const meanT = sumT / N_LON;
      for (let j = 0; j < N_LON; j++) {
        const c = grid[i][j];
        c.anomC = c.tempC - meanT;
        if (c.gphM < minG) { minG = c.gphM; coreCell = c; }
        if (c.gphM > maxG) maxG = c.gphM;
        if (c.tempC < minT) minT = c.tempC;
        if (c.windKt > maxKt) maxKt = c.windKt;
        if (Math.abs(c.lat) >= 45 && c.anomC > warmPeak.anomC) {
          warmPeak = { lat: c.lat, lon: c.lon, tempC: c.tempC, anomC: c.anomC };
        }
      }
    }

    // 2. Inverse-height weighted vortex core centroid
    const flat = grid.flat().sort((a, b) => a.gphM - b.gphM).slice(0, 10);
    let sx = 0, sy = 0, sz = 0, sw = 0;
    for (const p of flat) {
      const w = 1 / (1 + Math.max(0, p.gphM - minG) * 0.008);
      const phi = (90 - p.lat) * DEG2RAD, lam = p.lon * DEG2RAD;
      sx += Math.sin(phi) * Math.cos(lam) * w;
      sy += Math.cos(phi) * w;
      sz += Math.sin(phi) * Math.sin(lam) * w;
      sw += w;
    }
    const r = Math.hypot(sx, sy, sz) || 1;
    const coreLat = sw > 0 ? 90 - Math.acos(THREE.MathUtils.clamp(sy / r, -1, 1)) * RAD2DEG : coreCell.lat;
    const coreLon = sw > 0 ? Math.atan2(sz, sx) * RAD2DEG : coreCell.lon;
    const poleDistKm = Math.round(Math.abs((isN ? 90 : -90) - coreLat) * 111.32);

    // 3. Wave-1 & Wave-2 Fourier harmonics + zonal-mean wind at 65 deg (index 3)
    const r65 = grid[3];
    let a1 = 0, b1 = 0, a2 = 0, b2 = 0, u65Sum = 0;
    for (let j = 0; j < N_LON; j++) {
      const lam = r65[j].lon * DEG2RAD, z = r65[j].gphM;
      a1 += z * Math.cos(lam);     b1 += z * Math.sin(lam);
      a2 += z * Math.cos(2 * lam); b2 += z * Math.sin(2 * lam);
      u65Sum += r65[j].uKt;
    }
    const wave1M = Math.round((2 / N_LON) * Math.hypot(a1, b1));
    const wave2M = Math.round((2 / N_LON) * Math.hypot(a2, b2));
    const u65Kt = u65Sum / N_LON;
    const u65Ms = u65Kt * 0.514444;

    // 4. Secondary split-lobe check (local minimum >= 90 deg longitude from primary core)
    let splitLobe = null;
    for (let i = 2; i < N_LAT - 1; i++) {
      for (let j = 0; j < N_LON; j++) {
        const c = grid[i][j];
        const dLon = Math.min(Math.abs(c.lon - coreLon), 360 - Math.abs(c.lon - coreLon));
        if (dLon < 95 || c.gphM > minG + 360) continue;
        const jP = (j + N_LON - 1) % N_LON, jN = (j + 1) % N_LON;
        if (c.gphM <= grid[i][jP].gphM && c.gphM <= grid[i][jN].gphM &&
            c.gphM <= grid[i - 1][j].gphM && c.gphM <= grid[i + 1][j].gphM) {
          if (!splitLobe || c.gphM < splitLobe.gphM) splitLobe = c;
        }
      }
    }

    // 5. Status & Cold-Air Outbreak Coupling classification
    let status = "INTACT / ZONAL", statusColor = "#38bdf8", risk = "Low — Cold air locked near pole";
    if (u65Ms < 0) {
      status = "MAJOR SSW (WIND REVERSAL)"; statusColor = "#ef4444";
      risk = "HIGH — Easterly reversal; severe mid-latitude cold outbreaks likely in 1–3 weeks";
    } else if (splitLobe && wave2M >= 220) {
      status = "SPLIT / TWIN-LOBE (WAVE-2)"; statusColor = "#f43f5e";
      risk = "HIGH — Split vortex lobes driving dual cold plunges";
    } else if (warmPeak.anomC >= 14 || poleDistKm > 1150 || wave1M >= 450) {
      status = "SSW WAVE-1 DISPLACED"; statusColor = "#fb923c";
      risk = "ELEVATED — Warm ridge displacing cold core toward " + (coreLon < -10 ? "North America" : coreLon < 60 ? "Europe" : "East Asia/Siberia");
    } else if (wave2M > wave1M * 0.85 && wave2M >= 160) {
      status = "ELONGATED / STRETCHED"; statusColor = "#facc15";
      risk = "MODERATE — Stretched polar vortex; watch tropospheric troughing";
    }

    // 6. Real Marching-Squares isoheight & warming anomaly contours
    const span = Math.max(200, maxG - minG);
    const isoLevels = [
      { val: minG + span * 0.16, col: "rgba(196, 181, 253, 0.92)", w: 2.1, dash: [] },
      { val: minG + span * 0.34, col: "rgba(129, 140, 248, 0.82)", w: 1.7, dash: [] },
      { val: minG + span * 0.54, col: "rgba(56, 189, 248, 0.68)",  w: 1.4, dash: [6, 4] },
      { val: minG + span * 0.74, col: "rgba(45, 212, 191, 0.45)",  w: 1.1, dash: [4, 6] }
    ];
    const isoContours = isoLevels.map(lv => ({ ...lv, segs: extractContours(grid, lats, c => c.gphM, lv.val) }));
    const warmContours = [
      { val: 8,  col: "rgba(251, 146, 60, 0.72)", w: 1.6, dash: [5, 3], segs: extractContours(grid, lats, c => c.anomC, 8) },
      { val: 14, col: "rgba(244, 63, 94, 0.92)",  w: 2.2, dash: [],     segs: extractContours(grid, lats, c => c.anomC, 14) }
    ];

    return {
      hemi, grid, lats, modelLabel: model.label, altKm: model.altKm,
      name: (isN ? "Arctic" : "Antarctic") + ` Polar Vortex (${model.label})`,
      shortName: isN ? "❄️ ARCTIC" : "🧊 ANTARCTIC",
      coreLat, coreLon, poleDistKm, splitLobe, warmPeak,
      minGphM: Math.round(minG), maxGphM: Math.round(maxG),
      minTempC: +minT.toFixed(1), minTempF: +(minT * 1.8 + 32).toFixed(1),
      maxWindKt: Math.round(maxKt), u65Kt: Math.round(u65Kt), u65Ms: +u65Ms.toFixed(1),
      wave1M, wave2M, status, statusColor, risk, sourceLabel,
      isoContours, warmContours, updatedUtc: new Date().toISOString().slice(11, 16) + " UTC"
    };
  }

  function makeFallback(hemi, model) {
    const isN = hemi === "NORTH", s = isN ? 1 : -1;
    const lats = RING_LATS.map(v => s * v);
    const grid = lats.map(lat => {
      const row = [];
      for (let j = 0; j < N_LON; j++) {
        const lon = -180 + j * DLON, rad = lon * DEG2RAD;
        const dist = Math.abs(lat - (isN ? 82 : -84));
        const w1 = (isN ? 280 : 120) * Math.cos(rad - 2.6) * Math.sin((90 - Math.abs(lat)) * 2 * DEG2RAD);
        const w2 = (isN ? 160 : 80) * Math.cos(2 * rad - 0.8) * Math.sin((90 - Math.abs(lat)) * 2 * DEG2RAD);
        const baseZ = model.lvl === "10hPa" ? 29200 : model.lvl === "30hPa" ? 22600 : 19400;
        const gphM = baseZ + dist * 34 + w1 + w2;
        const tempC = -70 + dist * 0.35 + (w1 > 0 ? w1 * 0.035 : 0);
        const spd = Math.max(10, 75 * Math.exp(-Math.pow((dist - 18) / 16, 2)));
        row.push({ lat, lon, gphM, tempC, windKt: spd, uKt: spd * 0.92, vKt: spd * 0.15 * Math.sin(rad) });
      }
      return row;
    });
    return analyzeGrid(hemi, grid, lats, model, "Offline Fallback (Wave-1/2 Model)");
  }

  async function fetchHemisphere(hemi, model) {
    const s = hemi === "NORTH" ? 1 : -1;
    const lats = RING_LATS.map(v => s * v);
    const reqLats = [], reqLons = [];
    for (const lat of lats) for (let j = 0; j < N_LON; j++) { reqLats.push(lat); reqLons.push(-180 + j * DLON); }
    const vars = `geopotential_height_${model.lvl},temperature_${model.lvl},wind_speed_${model.lvl},wind_direction_${model.lvl}`;
    const half = reqLats.length >> 1; // 2 clean 84-point batches
    const fetchChunk = async (a, b) => {
      const url = `${model.ep}?latitude=${reqLats.slice(a, b).join(",")}&longitude=${reqLons.slice(a, b).join(",")}&hourly=${vars}&forecast_hours=1&wind_speed_unit=kn&timezone=GMT`;
      const resp = await fetch(url, { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      return Array.isArray(json) ? json : [json];
    };
    const [c1, c2] = await Promise.all([fetchChunk(0, half), fetchChunk(half, reqLats.length)]);
    const all = [...c1, ...c2];
    const grid = [];
    let valid = 0;
    for (let i = 0; i < N_LAT; i++) {
      const row = [];
      for (let j = 0; j < N_LON; j++) {
        const idx = i * N_LON + j;
        const h = all[idx]?.hourly || {};
        const gphM = Number(h[`geopotential_height_${model.lvl}`]?.[0]);
        const tempC = Number(h[`temperature_${model.lvl}`]?.[0]);
        const windKt = Number(h[`wind_speed_${model.lvl}`]?.[0]);
        const wdir = Number(h[`wind_direction_${model.lvl}`]?.[0]);
        if (Number.isFinite(gphM) && Number.isFinite(windKt)) valid++;
        const spd = Number.isFinite(windKt) ? windKt : 20;
        const dirR = (Number.isFinite(wdir) ? wdir : 270) * DEG2RAD;
        row.push({
          lat: lats[i], lon: -180 + j * DLON,
          gphM: Number.isFinite(gphM) ? gphM : 23000,
          tempC: Number.isFinite(tempC) ? tempC : -60,
          windKt: spd, uKt: -spd * Math.sin(dirR), vKt: -spd * Math.cos(dirR)
        });
      }
      grid.push(row);
    }
    if (valid < 100) throw new Error(`Sparse grid (${valid}/${reqLats.length})`);
    return analyzeGrid(hemi, grid, lats, model, `Live Open-Meteo ${model.label} (${model.altKm}, 168-pt grid)`);
  }

  async function refresh(force = false) {
    if (!st.enabled || st.fetching) return;
    if (document.body?.dataset?.uiContext && document.body.dataset.uiContext !== "EARTH") return;
    const now = Date.now();
    if (!force && st.arctic && st.antarctic && now - st.lastFetchMs < 900000) return;
    st.fetching = true; st.lastFetchMs = now;
    const model = MODELS[st.modelId] || MODELS.GFS_10;
    try {
      const [n, s] = await Promise.allSettled([fetchHemisphere("NORTH", model), fetchHemisphere("SOUTH", model)]);
      st.arctic = n.status === "fulfilled" ? n.value : makeFallback("NORTH", model);
      st.antarctic = s.status === "fulfilled" ? s.value : makeFallback("SOUTH", model);
      console.log(`[POLAR VORTEX REV 10.1] ${model.label} | N: u65=${st.arctic.u65Ms}m/s W1=${st.arctic.wave1M}m W2=${st.arctic.wave2M}m warm=+${st.arctic.warmPeak.anomC.toFixed(1)}C (${st.arctic.status}) | S: u65=${st.antarctic.u65Ms}m/s (${st.antarctic.status})`);
    } finally { st.fetching = false; }
  }

  function sampleField(v, lat, lon) {
    const absLat = Math.abs(lat);
    if (absLat < 35 || absLat > 88) return null;
    let i0 = 0;
    while (i0 < N_LAT - 2 && absLat > RING_LATS[i0 + 1]) i0++;
    const fLat = THREE.MathUtils.clamp((absLat - RING_LATS[i0]) / (RING_LATS[i0 + 1] - RING_LATS[i0]), 0, 1);
    const normLon = ((lon + 180) % 360 + 360) % 360;
    const fj = normLon / DLON;
    const j0 = Math.floor(fj) % N_LON, j1 = (j0 + 1) % N_LON, fLon = fj - Math.floor(fj);
    const c00 = v.grid[i0][j0], c10 = v.grid[i0][j1], c01 = v.grid[i0 + 1][j0], c11 = v.grid[i0 + 1][j1];
    const bilerp = (k) => (c00[k] * (1 - fLon) + c10[k] * fLon) * (1 - fLat) + (c01[k] * (1 - fLon) + c11[k] * fLon) * fLat;
    const u = bilerp("uKt"), vv = bilerp("vKt");
    return { u, v: vv, kt: Math.hypot(u, vv), anomC: bilerp("anomC") };
  }

  function respawnP(p) {
    const s = p.hemi === "NORTH" ? 1 : -1;
    p.lat = s * (40 + Math.random() * 44);
    p.lon = -180 + Math.random() * 360;
    p.age = 0; p.maxAge = 2.0 + Math.random() * 1.8;
  }
  for (const hemi of ["NORTH", "SOUTH"]) {
    for (let i = 0; i < 140; i++) {
      const p = { hemi, lat: 0, lon: 0, age: 0, maxAge: 2.5 };
      respawnP(p); p.age = Math.random() * p.maxAge;
      st.particles.push(p);
    }
  }

  const pvVec = new THREE.Vector3(), pvCam = new THREE.Vector3();
  function proj(lat, lon, w, h, hMin) {
    latLonToVector3(lat, lon, R_BASE_GLOBE, pvVec);
    if ((pvVec.x * pvCam.x + pvVec.y * pvCam.y + pvVec.z * pvCam.z) / R_BASE_GLOBE < hMin) return null;
    pvVec.project(camera);
    if (pvVec.z < -1 || pvVec.z > 1) return null;
    return { x: (pvVec.x * 0.5 + 0.5) * w, y: (-pvVec.y * 0.5 + 0.5) * h };
  }

  function showCard(v) {
    const card = document.getElementById("selected-card");
    if (!card || !v) return;
    card.style.display = "block"; card.style.borderColor = v.statusColor;
    document.getElementById("card-name").innerHTML = `${v.name} — <span style="color:${v.statusColor};">[${v.status}]</span>`;
    document.getElementById("card-details").innerHTML =
      `<b>Zonal Wind (65°):</b> <span style="color:${v.u65Ms < 0 ? "#ef4444" : "#4ade80"};font-family:monospace;font-weight:700;">${v.u65Ms} m/s (${v.u65Kt} kt)</span> &bull; ` +
      `<b>Peak Jet:</b> <span style="color:#67e8f9;font-family:monospace;">${v.maxWindKt} kt</span> &bull; <b>Min Temp:</b> <span style="color:#a5f3fc;font-family:monospace;">${v.minTempC}°C (${v.minTempF}°F)</span><br/>` +
      `<b>Planetary Waves (65°):</b> <span style="color:#fde047;font-family:monospace;">Wave-1 = ${v.wave1M} m (Displacement) • Wave-2 = ${v.wave2M} m (Elongation/Split)</span><br/>` +
      `<b>Vortex Core:</b> <span style="font-family:monospace;color:#e0e7ff;">${v.coreLat.toFixed(1)}°, ${v.coreLon.toFixed(1)}°</span> (${v.poleDistKm.toLocaleString()} km off pole, ${v.minGphM.toLocaleString()} m)` +
      (v.splitLobe ? ` &bull; <b style="color:#f43f5e;">2nd Lobe:</b> ${v.splitLobe.lat.toFixed(1)}°, ${v.splitLobe.lon.toFixed(1)}°` : "") + `<br/>` +
      `<b>Warmest Wave-Breaking Lobe:</b> <span style="color:#fb923c;font-family:monospace;">+${v.warmPeak.anomC.toFixed(1)}°C anomaly (${v.warmPeak.tempC.toFixed(1)}°C) @ ${v.warmPeak.lat.toFixed(0)}°, ${v.warmPeak.lon.toFixed(0)}°</span><br/>` +
      `<b>Cold-Air Outbreak Coupling:</b> <span style="color:#f8fafc;">${v.risk}</span><br/>` +
      `<b>Source:</b> <span style="color:#94a3b8;">${v.sourceLabel} (${v.updatedUtc})</span>`;
  }

  function render(nowMs) {
  // __PV_EARTH_ONLY_GUARD
  if (typeof document !== 'undefined' && document.body && document.body.dataset.uiContext && document.body.dataset.uiContext !== 'EARTH') return;
    const dt = Math.min(0.05, Math.max(0.004, (nowMs - st.lastFrameMs) / 1000));
    st.lastFrameMs = nowMs;
    if (!st.enabled || (lunarCameraState && lunarCameraState.focusMode !== "EARTH")) return;
    const w = window.innerWidth, h = window.innerHeight;
    pvCam.copy(camera.position).normalize();
    const hMin = R_BASE_GLOBE / (R_BASE_GLOBE + Math.exp(cameraState.logAlt));
    st.coreBoxes = []; st.jumpBoxes = []; st.modelBox = null;

    labelsCtx.save();
    labelsCtx.lineCap = "round"; labelsCtx.lineJoin = "round";

    for (const v of [st.arctic, st.antarctic].filter(Boolean)) {
      // 1. Real Marching-Squares Isoheight Contours & SSW Warming Anomaly Contours
      for (const layer of [...v.isoContours, ...v.warmContours]) {
        labelsCtx.beginPath();
        for (const [la1, lo1, la2, lo2] of layer.segs) {
          const s1 = proj(la1, lo1, w, h, hMin), s2 = proj(la2, lo2, w, h, hMin);
          if (!s1 || !s2 || Math.hypot(s1.x - s2.x, s1.y - s2.y) > 140) continue;
          labelsCtx.moveTo(s1.x, s1.y); labelsCtx.lineTo(s2.x, s2.y);
        }
        labelsCtx.strokeStyle = layer.col; labelsCtx.lineWidth = layer.w;
        labelsCtx.setLineDash(layer.dash); labelsCtx.stroke();
      }
      labelsCtx.setLineDash([]);

      // 2. Primary Core Marker (+ Split Lobe if detected)
      const cs = proj(v.coreLat, v.coreLon, w, h, hMin);
      if (cs && cs.x > 16 && cs.x < w - 16 && cs.y > 16 && cs.y < h - 16) {
        labelsCtx.beginPath();
        labelsCtx.arc(cs.x, cs.y, 6 + 3 * Math.abs(Math.sin(nowMs * 0.004)), 0, Math.PI * 2);
        labelsCtx.strokeStyle = v.statusColor; labelsCtx.lineWidth = 1.8; labelsCtx.stroke();
        labelsCtx.beginPath(); labelsCtx.arc(cs.x, cs.y, 3.8, 0, Math.PI * 2);
        labelsCtx.fillStyle = "#e0e7ff"; labelsCtx.fill();
        const tag = `${v.shortName} • u65=${v.u65Ms}m/s • W1:${v.wave1M} W2:${v.wave2M}`;
        labelsCtx.font = "800 9.4px ui-monospace, monospace";
        const bw = Math.ceil(labelsCtx.measureText(tag).width) + 12, bh = 18;
        const bx = Math.round(cs.x - bw * 0.5), by = Math.round(cs.y - bh - 10);
        st.coreBoxes.push({ x: bx, y: by, w: bw, h: bh, v });
        labelsCtx.fillStyle = "rgba(15,23,42,0.94)"; labelsCtx.strokeStyle = v.statusColor;
        labelsCtx.lineWidth = 1.5; drawPill(labelsCtx, bx, by, bw, bh);
        labelsCtx.fillStyle = "#e0e7ff"; labelsCtx.textBaseline = "middle";
        labelsCtx.fillText(tag, bx + 6, by + bh * 0.5);
      }

      // 3. Stratospheric Warming / Wave-Breaking Lobe Marker
      if (v.warmPeak.anomC >= 8) {
        const ws = proj(v.warmPeak.lat, v.warmPeak.lon, w, h, hMin);
        if (ws && ws.x > 20 && ws.x < w - 20 && ws.y > 20 && ws.y < h - 20) {
          const wCol = v.warmPeak.anomC >= 14 ? "#f43f5e" : "#fb923c";
          labelsCtx.beginPath(); labelsCtx.arc(ws.x, ws.y, 12, 0, Math.PI * 2);
          labelsCtx.fillStyle = v.warmPeak.anomC >= 14 ? "rgba(244,63,94,0.22)" : "rgba(251,146,60,0.20)";
          labelsCtx.fill(); labelsCtx.strokeStyle = wCol; labelsCtx.lineWidth = 1.4; labelsCtx.stroke();
          const wt = `🔥 WARM LOBE +${v.warmPeak.anomC.toFixed(0)}°C`;
          labelsCtx.font = "800 8.8px ui-monospace, monospace";
          const wbw = Math.ceil(labelsCtx.measureText(wt).width) + 10;
          labelsCtx.fillStyle = "rgba(38,14,18,0.92)"; labelsCtx.strokeStyle = wCol;
          drawPill(labelsCtx, Math.round(ws.x - wbw * 0.5), Math.round(ws.y + 10), wbw, 16);
          labelsCtx.fillStyle = "#fde68a"; labelsCtx.textBaseline = "middle";
          labelsCtx.fillText(wt, Math.round(ws.x - wbw * 0.5) + 5, Math.round(ws.y + 18));
        }
      }
    }

    // 4. Advected Real Stratospheric Wind-Vector Streamlines
    for (const p of st.particles) {
      const v = p.hemi === "NORTH" ? st.arctic : st.antarctic;
      if (!v) continue;
      p.age += dt;
      const f = sampleField(v, p.lat, p.lon);
      if (!f || p.age >= p.maxAge || Math.abs(p.lat) < 36 || Math.abs(p.lat) > 87.5) { respawnP(p); continue; }
      const rate = 0.085;
      const lat0 = p.lat, lon0 = p.lon;
      p.lat += f.v * rate * dt;
      p.lon += (f.u * rate / Math.max(0.14, Math.cos(p.lat * DEG2RAD))) * dt;
      if (p.lon > 180) p.lon -= 360; else if (p.lon < -180) p.lon += 360;

      const s0 = proj(lat0 - f.v * 0.045, lon0 - (f.u * 0.045 / Math.max(0.14, Math.cos(lat0 * DEG2RAD))), w, h, hMin);
      const s1 = proj(p.lat, p.lon, w, h, hMin);
      if (!s0 || !s1 || Math.hypot(s1.x - s0.x, s1.y - s0.y) > 70) continue;
      const alpha = Math.sin((p.age / p.maxAge) * Math.PI) * 0.88;
      if (alpha < 0.08) continue;
      const col = f.anomC >= 10 ? "#fb923c" : f.kt >= 75 ? "#c084fc" : f.kt >= 45 ? "#38bdf8" : "#67e8f9";
      labelsCtx.beginPath(); labelsCtx.moveTo(s0.x, s0.y); labelsCtx.lineTo(s1.x, s1.y);
      labelsCtx.strokeStyle = col; labelsCtx.globalAlpha = alpha * 0.85; labelsCtx.lineWidth = 1.3; labelsCtx.stroke();
      const a = Math.atan2(s1.y - s0.y, s1.x - s0.x), hl = 4.0, hw = 2.0;
      labelsCtx.beginPath(); labelsCtx.moveTo(s1.x, s1.y);
      labelsCtx.lineTo(s1.x - hl * Math.cos(a) - hw * Math.sin(a), s1.y - hl * Math.sin(a) + hw * Math.cos(a));
      labelsCtx.lineTo(s1.x - hl * Math.cos(a) + hw * Math.sin(a), s1.y - hl * Math.sin(a) - hw * Math.cos(a));
      labelsCtx.closePath(); labelsCtx.fillStyle = col; labelsCtx.globalAlpha = alpha; labelsCtx.fill();
    }

    // 4b. 16-Day / 15-Day Polar Vortex Center Forecast Trajectory (drawn directly on shared labelsCtx)
    labelsCtx.globalAlpha = 1;
    if (typeof window.__drawPolarVortexForecastTrack === "function") {
      try {
        window.__drawPolarVortexForecastTrack(labelsCtx, proj, w, h, hMin, nowMs, st.coreBoxes);
      } catch (trackErr) {
        console.warn("[POLAR VORTEX] Center forecast overlay draw warning:", trackErr);
      }
    }

    // 5. Top Bar: Model Toggle + Arctic/Antarctic Jump Pills
    labelsCtx.globalAlpha = 1;
    labelsCtx.font = "800 9.4px ui-monospace, monospace";
    const mTxt = `📡 ${MODELS[st.modelId].label} ⇄`;
    const pills = [
      { kind: "MODEL", label: mTxt, col: "#fde047" },
      { kind: "HEMI", label: st.arctic ? `❄️ Arctic: u65=${st.arctic.u65Ms}m/s • ${st.arctic.status}` : "❄️ Arctic: Fetching 168 pts...", v: st.arctic, fLat: 72, fLon: -70, col: st.arctic?.statusColor || "#818cf8" },
      { kind: "HEMI", label: st.antarctic ? `🧊 Antarctic: u65=${st.antarctic.u65Ms}m/s • ${st.antarctic.status}` : "🧊 Antarctic: Fetching...", v: st.antarctic, fLat: -78, fLon: 20, col: st.antarctic?.statusColor || "#818cf8" }
    ];
    const pws = pills.map(p => Math.ceil(labelsCtx.measureText(p.label).width) + 14);
    const totalW = pws[0] + pws[1] + pws[2] + 12;
    const hudPanel = document.querySelector(".hud-panel");
    const leftFloor = (hudPanel && window.getComputedStyle(hudPanel).display !== "none") ? 468 : 62;
    const ledgerEl = document.getElementById("active-data-ledger");
    const rightCeil = (ledgerEl && window.getComputedStyle(ledgerEl).display !== "none")
      ? Math.floor(ledgerEl.getBoundingClientRect().left - 10)
      : w - 12;
    let cx = Math.max(leftFloor, Math.min(rightCeil - totalW, Math.round((w - totalW) * 0.5)));
    const pvY = (typeof window.__getEarthCanvasBannerY === "function") ? window.__getEarthCanvasBannerY("vortex") : 12;
    pills.forEach((pl, i) => {
      labelsCtx.fillStyle = "rgba(15,23,42,0.94)"; labelsCtx.strokeStyle = pl.col;
      labelsCtx.lineWidth = 1.5; drawPill(labelsCtx, cx, pvY, pws[i], 21);
      labelsCtx.fillStyle = pl.kind === "MODEL" ? "#fde047" : "#e0e7ff";
      labelsCtx.textBaseline = "middle"; labelsCtx.fillText(pl.label, cx + 7, pvY + 10.5);
      const box = { x: cx, y: pvY, w: pws[i], h: 21, pl };
      if (pl.kind === "MODEL") st.modelBox = box; else st.jumpBoxes.push(box);
      cx += pws[i] + 6;
    });
    labelsCtx.restore();
  }

  window.addEventListener("pointerdown", (e) => { st.downX = e.clientX; st.downY = e.clientY; });
  window.addEventListener("click", (ev) => {
    const btn = ev.target?.closest?.("#btn-wx-vortex");
    if (btn) {
      st.enabled = !st.enabled; btn.classList.toggle("vortex-active", st.enabled);
      console.info(`[POLAR VORTEX] Layer toggled ${st.enabled ? "ON" : "OFF"} (model=${st.modelId}).`);
      const sub = document.getElementById("status-subtitle");
      if (st.enabled) {
        if (lunarCameraState?.focusMode !== "EARTH") document.getElementById("btn-focus-earth")?.click();
        cameraState.slerpActive = false;
        cameraState.lat = 72; cameraState.lon = -65;
        cameraState.logAlt = Math.log(155); cameraState.targetLogAlt = Math.log(155);
        if (sub) sub.textContent = `❄️ Polar Vortex Wave/SSW Tracker Active (${MODELS[st.modelId].label} 168-pt Grid)`;
        refresh(true);
      } else if (sub) sub.textContent = "Polar Vortex Tracker Hidden.";
      return;
    }
    if (!st.enabled || Math.hypot(ev.clientX - st.downX, ev.clientY - st.downY) > 6) return;
    if (st.modelBox) {
      const b = st.modelBox;
      if (ev.clientX >= b.x && ev.clientX <= b.x + b.w && ev.clientY >= b.y && ev.clientY <= b.y + b.h) {
        const order = ["GFS_10", "GFS_30", "ECMWF_50"]; st.modelId = order[(order.indexOf(st.modelId) + 1) % order.length];
        console.info(`[POLAR VORTEX] Switched stratospheric pressure model to ${st.modelId}.`);
        st.arctic = null; st.antarctic = null; refresh(true);
        return;
      }
    }
    for (const b of st.jumpBoxes) {
      if (ev.clientX >= b.x && ev.clientX <= b.x + b.w && ev.clientY >= b.y && ev.clientY <= b.y + b.h) {
        cameraState.slerpActive = false;
        cameraState.lat = b.pl.v ? b.pl.v.coreLat : b.pl.fLat;
        cameraState.lon = b.pl.v ? b.pl.v.coreLon : b.pl.fLon;
        cameraState.logAlt = Math.log(155); cameraState.targetLogAlt = Math.log(155);
        if (b.pl.v) showCard(b.pl.v);
        return;
      }
    }
    for (const b of st.coreBoxes) {
      if (ev.clientX >= b.x && ev.clientX <= b.x + b.w && ev.clientY >= b.y && ev.clientY <= b.y + b.h) {
        showCard(b.v); return;
      }
    }
  }, true);

  st.focusLatLon = (lat, lon, alt = 155) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    if (lunarCameraState?.focusMode !== "EARTH") document.getElementById("btn-focus-earth")?.click();
    cameraState.slerpActive = false;
    cameraState.lat = lat;
    cameraState.lon = lon;
    cameraState.logAlt = Math.log(alt);
    cameraState.targetLogAlt = Math.log(alt);
  };
  st.cycleModel = () => {
    const order = ["GFS_10", "GFS_30", "ECMWF_50"];
    st.modelId = order[(order.indexOf(st.modelId) + 1) % order.length];
    console.info(`[POLAR VORTEX] Cycled stratospheric model to ${st.modelId}.`);
    st.arctic = null;
    st.antarctic = null;
    refresh(true);
    return st.modelId;
  };

  setInterval(() => { if (st.enabled) refresh(false); }, 60000);
  const loop = (t) => { render(t); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
