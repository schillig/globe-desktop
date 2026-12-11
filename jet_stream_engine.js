/**
 * @file jet_stream_engine.js
 * @module JetStreamEngine
 * @description
 * Real-Time Global Upper-Tropospheric Jet Stream Engine (`#btn-wx-jetstream`).
 *
 * Responsibilities:
 * 1. Ingests FL340 (250 hPa) & FL300 (300 hPa) global wind fields (`u`, `v`, speed) from the
 *    local Python asset cache (`assets/jet_streams/*`) with live Open-Meteo Shift+Click sync.
 * 2. Solves circular dynamic-programming jet core centerlines (`solveCircularAxisDP`) for Polar
 *    and Subtropical jets, rendering 10,000 animated neon GPU streamlines and 3D directional chevrons.
 */
const DEG2RAD = Math.PI / 180.0, RAD2DEG = 180.0 / Math.PI;
const MS_TO_KT = 1.943844, MS_TO_MPH = 2.236936, MS_TO_KMH = 3.6;
const COMPASS_16 = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];
const degToCompass = (d) => COMPASS_16[Math.round((((d % 360) + 360) % 360) / 22.5) % 16];

function classifyJetStream(lat, lon, u, spdMs) {
  if (spdMs * MS_TO_KT < 45) return "Upper-Tropospheric Flow";
  if (Math.abs(lat) < 18 && u < -15) return "Tropical Easterly Jet (TEJ)";
  if (lat >= 41) return (lon >= -125 && lon <= -55) ? "North American Polar Jet" : (lon > -55 && lon <= 10) ? "North Atlantic Polar Jet" : (lon > 10 && lon <= 135) ? "Eurasian Polar Front Jet" : "North Pacific Polar Jet";
  if (lat >= 18) return (lon >= 115 || lon <= -130) ? "North Pacific Subtropical Jet" : (lon >= -130 && lon <= -50) ? "North American Subtropical Jet" : "Northern Subtropical Jet";
  return lat <= -42 ? "Southern Ocean Polar Jet" : lat <= -18 ? "Southern Subtropical Jet" : "Equatorial Upper-Air Stream";
}

function smoothGrid(src, W, H, passes = 2) {
  let cur = new Float32Array(src);
  let tmp = new Float32Array(W * H);
  for (let p = 0; p < passes; p++) {
    // Horizontal 5-tap wrap
    for (let r = 0; r < H; r++) {
      const ro = r * W;
      for (let c = 0; c < W; c++) {
        const cm2 = (c + W - 2) % W, cm1 = (c + W - 1) % W, cp1 = (c + 1) % W, cp2 = (c + 2) % W;
        tmp[ro + c] = (cur[ro + cm2] + 2 * cur[ro + cm1] + 3 * cur[ro + c] + 2 * cur[ro + cp1] + cur[ro + cp2]) / 9.0;
      }
    }
    // Vertical 3-tap clamp
    for (let r = 0; r < H; r++) {
      const rm = Math.max(0, r - 1) * W, r0 = r * W, rp = Math.min(H - 1, r + 1) * W;
      for (let c = 0; c < W; c++) {
        cur[r0 + c] = 0.25 * tmp[rm + c] + 0.5 * tmp[r0 + c] + 0.25 * tmp[rp + c];
      }
    }
  }
  return cur;
}

function solveCircularAxisDP(spdSm, uSm, vSm, W, latMin, latMax, maskLats = null) {
  const N = 180; // 2-degree longitude steps
  const M = latMax - latMin + 1;
  const TOTAL = N * 2;
  const scores = new Float32Array(TOTAL * M);
  const prevIdx = new Int16Array(TOTAL * M);
  const maxStep = 4;

  const rewardAt = (kMod, j) => {
    const c = kMod * 2;
    const lat = latMin + j;
    const r = lat + 90;
    const idx = r * W + c;
    let s = spdSm[idx];
    const u = uSm[idx];
    if (maskLats) {
      const d = Math.abs(lat - maskLats[kMod]);
      if (d < 10.5) return -50.0 + s * 0.05;
      if (d < 13.5) s *= (d - 10.5) / 3.0;
    }
    const rUp = Math.min(180, r + 1) * W + c, rDn = Math.max(0, r - 1) * W + c;
    const peakBonus = (s >= spdSm[rUp] && s >= spdSm[rDn] && s >= 12.0) ? 3.5 : 0.0;
    return s + 0.32 * Math.max(-4.0, u) + peakBonus;
  };

  for (let j = 0; j < M; j++) {
    scores[j] = rewardAt(0, j);
    prevIdx[j] = j;
  }

  for (let step = 1; step < TOTAL; step++) {
    const kCur = step % N, kPrev = (step - 1) % N;
    const cCur = kCur * 2, cPrev = kPrev * 2;
    const baseCur = step * M, basePrev = (step - 1) * M;
    for (let j = 0; j < M; j++) {
      const rew = rewardAt(kCur, j);
      const rCur = (latMin + j) + 90;
      const uCur = uSm[rCur * W + cCur], vCur = vSm[rCur * W + cCur];
      const pjMin = Math.max(0, j - maxStep), pjMax = Math.min(M - 1, j + maxStep);
      let bestVal = -1e9, bestPj = j;
      for (let pj = pjMin; pj <= pjMax; pj++) {
        const rPrev = (latMin + pj) + 90;
        const uMid = 0.5 * (uCur + uSm[rPrev * W + cPrev]);
        const vMid = 0.5 * (vCur + vSm[rPrev * W + cPrev]);
        const midLat = latMin + 0.5 * (j + pj);
        const uEff = Math.max(9.0, uMid);
        const cosL = Math.max(0.26, Math.cos(midLat * DEG2RAD));
        const expDLat = Math.max(-3.6, Math.min(3.6, (vMid / (uEff * cosL)) * 2.0));
        const dLat = j - pj;
        const diff = dLat - expDLat;
        const pen = 2.0 * diff * diff + 0.35 * dLat * dLat;
        const val = scores[basePrev + pj] + rew - pen;
        if (val > bestVal) { bestVal = val; bestPj = pj; }
      }
      scores[baseCur + j] = bestVal;
      prevIdx[baseCur + j] = bestPj;
    }
  }

  let bestEndJ = 0, bestEndScore = -1e9;
  const lastBase = (TOTAL - 1) * M;
  for (let j = 0; j < M; j++) {
    if (scores[lastBase + j] > bestEndScore) { bestEndScore = scores[lastBase + j]; bestEndJ = j; }
  }

  const fullPath = new Int16Array(TOTAL);
  let curJ = bestEndJ;
  for (let step = TOTAL - 1; step >= 0; step--) {
    fullPath[step] = curJ;
    curJ = prevIdx[step * M + curJ];
  }

  // Extract converged middle cycle (steps 90..269) mapped to k = 0..179
  const lats = new Float32Array(N);
  for (let step = 90; step < 90 + N; step++) {
    lats[step % N] = latMin + fullPath[step];
  }

  // Cyclic smoothing (4 passes) for crisp Rossby wave curves
  const tmp = new Float32Array(N);
  for (let p = 0; p < 4; p++) {
    for (let k = 0; k < N; k++) {
      tmp[k] = 0.25 * lats[(k + N - 1) % N] + 0.5 * lats[k] + 0.25 * lats[(k + 1) % N];
    }
    lats.set(tmp);
  }
  return lats;
}

export function initJetStreamEngine(api) {
  const { THREE, globeGroup, camera, R_BASE_GLOBE, latLonToVector3, vector3ToLatLon, getCameraState, getLunarCameraState, getBaseMapStyle, getTooltipEl, getHoveredStation, flyToLatLonAlt } = api;

  const R_JET = R_BASE_GLOBE + 0.55;
  const R_AXIS = R_JET + 0.14;
  const NUM_PARTICLES = 10000, TRAIL_SEGS = 10, TRAIL_PTS = TRAIL_SEGS + 1;
  const VERTS_PER_PARTICLE = TRAIL_SEGS * 2, TOTAL_VERTS = NUM_PARTICLES * VERTS_PER_PARTICLE;
  const DISPLAY_MODES = [
    { key: "CORE_ISOTACH", label: "Core + Isotachs", showField: true,  minSpdVis: 22.0, opacity: 0.94 },
    { key: "RIBBONS_ONLY", label: "Neon Ribbons",    showField: false, minSpdVis: 20.0, opacity: 0.98 },
    { key: "ALL_UPPER",    label: "All Upper Air",   showField: true,  minSpdVis: 4.0,  opacity: 0.88 }
  ];
  const AXIS_MODES = [
    { key: "ON",   label: "〰️ Axis: On",   showAxis: true,  showParticles: true  },
    { key: "ONLY", label: "〰️ Axis: Only", showAxis: true,  showParticles: false },
    { key: "OFF",  label: "〰️ Axis: Off",  showAxis: false, showParticles: true  }
  ];

  const st = {
    rev: "14.04", enabled: false, loaded: false, loading: false, syncing: false,
    level: "250", modeIdx: 0, axisModeIdx: 0,
    W: 360, H: 181, u250: null, v250: null, u300: null, v300: null,
    jetCellPool250: null, jetCellPool300: null, manifest: null,
    jetAxes: [],
    jetGroup: new THREE.Group(),
    fieldTex: null, fieldMat: null, fieldMesh: null,
    lineMat: null, lineMesh: null,
    axisMat: null, axisMesh: null,
    chevronMat: null, chevronMesh: null,
    rafId: null, lastFrameMs: 0, lastHoverMs: 0, hoverActive: false,
    pLat: new Float32Array(NUM_PARTICLES), pLon: new Float32Array(NUM_PARTICLES),
    pAge: new Float32Array(NUM_PARTICLES), pMaxAge: new Float32Array(NUM_PARTICLES), pSpd: new Float32Array(NUM_PARTICLES),
    tX: new Float32Array(NUM_PARTICLES * TRAIL_PTS), tY: new Float32Array(NUM_PARTICLES * TRAIL_PTS),
    tZ: new Float32Array(NUM_PARTICLES * TRAIL_PTS), tSpd: new Float32Array(NUM_PARTICLES * TRAIL_PTS),
    posBuf: new Float32Array(TOTAL_VERTS * 3), spdBuf: new Float32Array(TOTAL_VERTS), fadeBuf: new Float32Array(TOTAL_VERTS)
  };
  st.jetGroup.name = "GlobalJetStreamsGroup";
  st.jetGroup.visible = false;
  globeGroup.add(st.jetGroup);
  window.__JET_STREAM_STATE = st;

  const _tmpVec = new THREE.Vector3(), _rayOrigin = new THREE.Vector3(), _rayDir = new THREE.Vector3(), _rayHit = new THREE.Vector3(), _ndcVec = new THREE.Vector3();
  const _uvOut = { u: 0, v: 0, spd: 0 };
  const activeUV = () => st.level === "300" ? [st.u300, st.v300, st.jetCellPool300] : [st.u250, st.v250, st.jetCellPool250];

  function sampleUV(lat, lon) {
    const [uGrid, vGrid] = activeUV();
    if (!uGrid) { _uvOut.u = _uvOut.v = _uvOut.spd = 0; return _uvOut; }
    const W = st.W, H = st.H;
    let l = lon; if (l < -180) l += 360; else if (l >= 180) l -= 360;
    const cl = lat < -88 ? -88 : (lat > 88 ? 88 : lat);
    const fx = ((l + 180) / 360) * W, fy = ((cl + 90) / 180) * (H - 1);
    const x0 = Math.floor(fx) % W, x1 = (x0 + 1) % W, y0 = Math.max(0, Math.min(H - 1, Math.floor(fy))), y1 = Math.max(0, Math.min(H - 1, y0 + 1));
    const tx = fx - Math.floor(fx), ty = fy - y0;
    const w00 = (1-tx)*(1-ty), w10 = tx*(1-ty), w01 = (1-tx)*ty, w11 = tx*ty;
    const i00 = y0*W+x0, i10 = y0*W+x1, i01 = y1*W+x0, i11 = y1*W+x1;
    _uvOut.u = uGrid[i00]*w00 + uGrid[i10]*w10 + uGrid[i01]*w01 + uGrid[i11]*w11;
    _uvOut.v = vGrid[i00]*w00 + vGrid[i10]*w10 + vGrid[i01]*w01 + vGrid[i11]*w11;
    _uvOut.spd = Math.hypot(_uvOut.u, _uvOut.v);
    return _uvOut;
  }

  function estimateCatShear(lat, lon) {
    const grad = Math.abs(sampleUV(Math.min(86, lat + 2), lon).spd - sampleUV(Math.max(-86, lat - 2), lon).spd) * MS_TO_KT;
    return grad >= 55 ? { label: "SEVERE CAT RISK", color: "#ff2e93" } : grad >= 34 ? { label: "MODERATE CAT", color: "#facc15" } : grad >= 18 ? { label: "LIGHT CHOP", color: "#c084fc" } : { label: "SMOOTH", color: "#a7f3d0" };
  }

  function findNearAxisTag(lat, lon) {
    let bestD = 2.8, bestLbl = null;
    for (let a = 0; a < st.jetAxes.length; a++) {
      const ax = st.jetAxes[a];
      const pts = ax.points;
      for (let i = 0; i < pts.length; i++) {
        let dLon = Math.abs(pts[i].lon - lon);
        if (dLon > 180) dLon = 360 - dLon;
        if (dLon > 3.2) continue;
        const d = Math.hypot(pts[i].lat - lat, dLon * Math.cos(lat * DEG2RAD));
        if (d < bestD) { bestD = d; bestLbl = ax.label; }
      }
    }
    return bestLbl;
  }

  function buildJetCellPool(uGrid, vGrid) {
    const pool = [];
    for (let r = 4; r < st.H - 4; r++) {
      const lw = Math.max(0.25, Math.cos((-90 + r) * DEG2RAD)), ro = r * st.W;
      for (let c = 0; c < st.W; c++) {
        const idx = ro + c, spd = Math.hypot(uGrid[idx], vGrid[idx]);
        if (spd < 14.0) continue;
        const n = Math.max(1, Math.round((spd >= 60 ? 8 : spd >= 45 ? 5 : spd >= 30 ? 3 : 1) * lw));
        for (let k = 0; k < n; k++) pool.push(idx);
      }
    }
    return new Int32Array(pool);
  }

  function ensureAxisMaterials() {
    if (!st.axisMat) {
      st.axisMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0.0 }, uWidthScale: { value: 1.0 }, uLightBasemap: { value: 0.0 }, uOpacity: { value: 0.96 } },
        vertexShader: `
          attribute vec3 aBinormal;
          attribute float aAcross;
          attribute float aSpeed;
          attribute float aAlong;
          attribute float aBranch;
          uniform float uWidthScale;
          varying float vAcross;
          varying float vSpeed;
          varying float vAlong;
          varying float vBranch;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          void main() {
            vec4 baseWp = modelMatrix * vec4(position, 1.0);
            float camDist = length(cameraPosition - baseWp.xyz);
            float halfW = clamp(camDist * 0.0044, 0.14, 1.80) * uWidthScale * (aBranch > 0.5 ? 0.80 : 1.0);
            vec3 offPos = position + aBinormal * (aAcross * halfW);
            vec4 wp = modelMatrix * vec4(offPos, 1.0);
            vAcross = aAcross;
            vSpeed = aSpeed;
            vAlong = aAlong;
            vBranch = aBranch;
            vWorldPos = wp.xyz;
            vWorldNormal = normalize(wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fragmentShader: `
          uniform float uTime;
          uniform float uLightBasemap;
          uniform float uOpacity;
          varying float vAcross;
          varying float vSpeed;
          varying float vAlong;
          varying float vBranch;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;

          vec3 axisCol(float spd) {
            vec3 cSlow0 = vec3(0.04, 0.78, 1.00);
            vec3 cSlow1 = vec3(0.24, 0.92, 1.00);
            vec3 cMed   = vec3(0.98, 0.28, 0.78);
            vec3 cFast  = vec3(1.00, 0.86, 0.16);
            vec3 cMax   = vec3(1.00, 1.00, 1.00);
            if (spd < 23.0) return mix(cSlow0, cSlow1, clamp(spd / 23.0, 0.0, 1.0));
            if (spd < 44.0) return mix(cSlow1, cMed, (spd - 23.0) / 21.0);
            if (spd < 67.0) return mix(cMed, cFast, (spd - 44.0) / 23.0);
            return mix(cFast, cMax, clamp((spd - 67.0) / 22.0, 0.0, 1.0));
          }

          void main() {
            float ndotv = dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos));
            if (ndotv <= 0.02) discard;
            float d = abs(vAcross);
            if (d > 1.0) discard;

            float pulseFreq = 0.085;
            float flowRate = 0.28 + clamp(vSpeed * 0.012, 0.0, 0.85);
            float ph = fract(vAlong * pulseFreq - uTime * flowRate);
            float pulse = smoothstep(0.0, 0.16, ph) * (1.0 - smoothstep(0.28, 0.56, ph));

            float dashMask = 1.0;
            if (vBranch > 0.5) {
              dashMask = smoothstep(0.14, 0.24, fract(vAlong * 0.16));
              if (dashMask < 0.06) discard;
            }

            vec3 core = axisCol(vSpeed);
            core = mix(core, vec3(1.0), pulse * 0.42);
            vec3 casing = mix(vec3(0.02, 0.04, 0.12), vec3(0.03, 0.07, 0.16), uLightBasemap);

            float coreMix = 1.0 - smoothstep(0.35, 0.52, d);
            float edgeAlpha = 1.0 - smoothstep(0.78, 1.0, d);
            float limb = smoothstep(0.02, 0.16, ndotv);
            float alpha = edgeAlpha * dashMask * (0.90 + 0.10 * coreMix) * uOpacity * limb;
            if (alpha < 0.02) discard;
            gl_FragColor = vec4(mix(casing, core, coreMix), alpha);
          }`,
        transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide
      });
    }
    if (!st.chevronMat) {
      st.chevronMat = new THREE.ShaderMaterial({
        uniforms: { uOpacity: { value: 0.98 } },
        vertexShader: `
          attribute vec3 aOffset;
          attribute float aSpeed;
          varying float vSpeed;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          void main() {
            vec4 baseWp = modelMatrix * vec4(position, 1.0);
            float camDist = length(cameraPosition - baseWp.xyz);
            float s = clamp(camDist * 0.0046, 0.15, 1.85);
            vec4 wp = modelMatrix * vec4(position + aOffset * s, 1.0);
            vSpeed = aSpeed;
            vWorldPos = wp.xyz;
            vWorldNormal = normalize(wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fragmentShader: `
          uniform float uOpacity;
          varying float vSpeed;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          vec3 chevCol(float spd) {
            vec3 cSlow = vec3(0.24, 0.94, 1.00);
            vec3 cMed  = vec3(1.00, 0.40, 0.84);
            vec3 cFast = vec3(1.00, 0.92, 0.30);
            vec3 cMax  = vec3(1.00, 1.00, 1.00);
            if (spd < 23.0) return cSlow;
            if (spd < 44.0) return mix(cSlow, cMed, (spd - 23.0) / 21.0);
            if (spd < 67.0) return mix(cMed, cFast, (spd - 44.0) / 23.0);
            return mix(cFast, cMax, clamp((spd - 67.0) / 22.0, 0.0, 1.0));
          }
          void main() {
            float ndotv = dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos));
            if (ndotv <= 0.02) discard;
            float limb = smoothstep(0.02, 0.16, ndotv);
            gl_FragColor = vec4(chevCol(vSpeed), uOpacity * limb);
          }`,
        transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide
      });
    }
  }

  function rebuildJetCenterlines() {
    const [uGrid, vGrid] = activeUV();
    if (!uGrid || !vGrid) return;
    ensureAxisMaterials();

    const W = st.W, H = st.H;
    const rawSpd = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) rawSpd[i] = Math.hypot(uGrid[i], vGrid[i]);
    const spdSm = smoothGrid(rawSpd, W, H, 2);
    const uSm = smoothGrid(uGrid, W, H, 2);
    const vSm = smoothGrid(vGrid, W, H, 2);

    const N = 180;
    const axes = [];
    const hemispheres = [
      { tag: "NH", latMin: 18, latMax: 74, primaryLbl: "NH Jet Core Axis", splitLbl: "NH Split Jet Axis" },
      { tag: "SH", latMin: -74, latMax: -18, primaryLbl: "SH Jet Core Axis", splitLbl: "SH Split Jet Axis" }
    ];

    let minPrimaryKt = 999, maxPrimaryKt = 0, splitBranchCount = 0;

    for (const hemi of hemispheres) {
      // 1. Primary 360-degree continuous jet axis
      const primLats = solveCircularAxisDP(spdSm, uSm, vSm, W, hemi.latMin, hemi.latMax, null);
      const primPts = [];
      for (let k = 0; k < N; k++) {
        const lon = -180.0 + k * 2.0;
        const lat = primLats[k];
        const s = sampleUV(lat, lon);
        const kt = s.spd * MS_TO_KT;
        if (kt < minPrimaryKt) minPrimaryKt = kt;
        if (kt > maxPrimaryKt) maxPrimaryKt = kt;
        primPts.push({ lat, lon, spd: s.spd, u: s.u, v: s.v });
      }
      axes.push({ label: hemi.primaryLbl, closed: true, branch: 0.0, points: primPts });

      // 2. Secondary split-jet branches (e.g. separated Subtropical / Polar Jet)
      const secLats = solveCircularAxisDP(spdSm, uSm, vSm, W, hemi.latMin, hemi.latMax, primLats);
      const ok = new Uint8Array(N);
      const secSpd = new Float32Array(N);
      let startK = 0, minVal = 1e9;
      for (let k = 0; k < N; k++) {
        const lon = -180.0 + k * 2.0;
        const lat = secLats[k];
        const s = sampleUV(lat, lon);
        secSpd[k] = s.spd;
        const sep = Math.abs(lat - primLats[k]);
        if (sep >= 10.5 && s.spd >= 12.5 && s.u > 2.5) ok[k] = 1;
        if (s.spd < minVal) { minVal = s.spd; startK = k; }
      }
      // Bridge 1-2 step slow pinches inside a genuine split jet
      for (let k = 0; k < N; k++) {
        if (!ok[k] && Math.abs(secLats[k] - primLats[k]) >= 10.5 && secSpd[k] >= 8.5) {
          if (ok[(k + N - 1) % N] && ok[(k + 1) % N]) ok[k] = 1;
        }
      }
      let run = [];
      const flushRun = () => {
        if (run.length >= 12) {
          let peak = 0;
          for (let q = 0; q < run.length; q++) if (run[q].spd > peak) peak = run[q].spd;
          if (peak >= 23.0) {
            // Smooth open segment
            const sm = run.map((pt) => pt.lat);
            for (let p = 0; p < 3; p++) {
              for (let q = 1; q < sm.length - 1; q++) sm[q] = 0.25 * sm[q - 1] + 0.5 * sm[q] + 0.25 * sm[q + 1];
            }
            const segPts = run.map((pt, idx) => {
              const s = sampleUV(sm[idx], pt.lon);
              return { lat: sm[idx], lon: pt.lon, spd: s.spd, u: s.u, v: s.v };
            });
            axes.push({ label: hemi.splitLbl, closed: false, branch: 1.0, points: segPts });
            splitBranchCount++;
          }
        }
        run = [];
      };
      for (let step = 0; step < N; step++) {
        const k = (startK + step) % N;
        if (ok[k]) {
          const lon = -180.0 + k * 2.0, lat = secLats[k], s = sampleUV(lat, lon);
          run.push({ lat, lon, spd: s.spd, u: s.u, v: s.v });
        } else {
          flushRun();
        }
      }
      flushRun();
    }

    st.jetAxes = axes;

    // Build combined 3D ribbon geometry + 3D chevron geometry
    const rPos = [], rBin = [], rAcr = [], rSpd = [], rAln = [], rBrn = [], rIdx = [];
    const cPos = [], cOff = [], cSpd = [];
    let vBase = 0, chevronCount = 0;

    const pPrev = new THREE.Vector3(), pCur = new THREE.Vector3(), pNext = new THREE.Vector3();
    const tVec = new THREE.Vector3(), nVec = new THREE.Vector3(), bVec = new THREE.Vector3();

    for (let a = 0; a < axes.length; a++) {
      const ax = axes[a];
      const pts = ax.points;
      const count = pts.length;
      if (count < 2) continue;

      const worldPts = new Array(count);
      for (let i = 0; i < count; i++) {
        worldPts[i] = latLonToVector3(pts[i].lat, pts[i].lon, R_AXIS, new THREE.Vector3());
      }

      const emitCount = ax.closed ? count + 1 : count;
      let along = 0.0;

      for (let i = 0; i < emitCount; i++) {
        const idx = i % count;
        const iPrev = ax.closed ? (idx + count - 1) % count : Math.max(0, idx - 1);
        const iNext = ax.closed ? (idx + 1) % count : Math.min(count - 1, idx + 1);

        pCur.copy(worldPts[idx]);
        pPrev.copy(worldPts[iPrev]);
        pNext.copy(worldPts[iNext]);

        if (i > 0) along += pCur.distanceTo(worldPts[(i - 1) % count]);

        tVec.subVectors(pNext, pPrev).normalize();
        nVec.copy(pCur).normalize();
        bVec.crossVectors(nVec, tVec).normalize();

        const spd = pts[idx].spd;
        for (const side of [-1.0, 1.0]) {
          rPos.push(pCur.x, pCur.y, pCur.z);
          rBin.push(bVec.x, bVec.y, bVec.z);
          rAcr.push(side);
          rSpd.push(spd);
          rAln.push(along);
          rBrn.push(ax.branch);
        }

        if (i < emitCount - 1) {
          const i0 = vBase + i * 2;
          rIdx.push(i0, i0 + 1, i0 + 2, i0 + 2, i0 + 1, i0 + 3);
        }

        // Emit crisp 3D directional chevron arrow every 6 samples (~12° longitude)
        if (i < count && (i % 6 === 3) && (ax.closed || (i > 1 && i < count - 2))) {
          const cx = pCur.x * 1.0004, cy = pCur.y * 1.0004, cz = pCur.z * 1.0004;
          const sc = ax.branch > 0.5 ? 0.85 : 1.0;
          const tipX = tVec.x * 1.95 * sc, tipY = tVec.y * 1.95 * sc, tipZ = tVec.z * 1.95 * sc;
          const nchX = -tVec.x * 0.25 * sc, nchY = -tVec.y * 0.25 * sc, nchZ = -tVec.z * 0.25 * sc;
          const lftX = (-tVec.x * 1.35 + bVec.x * 1.55) * sc, lftY = (-tVec.y * 1.35 + bVec.y * 1.55) * sc, lftZ = (-tVec.z * 1.35 + bVec.z * 1.55) * sc;
          const rgtX = (-tVec.x * 1.35 - bVec.x * 1.55) * sc, rgtY = (-tVec.y * 1.35 - bVec.y * 1.55) * sc, rgtZ = (-tVec.z * 1.35 - bVec.z * 1.55) * sc;

          // Left dart wing
          cPos.push(cx, cy, cz, cx, cy, cz, cx, cy, cz);
          cOff.push(tipX, tipY, tipZ, lftX, lftY, lftZ, nchX, nchY, nchZ);
          cSpd.push(spd, spd, spd);
          // Right dart wing
          cPos.push(cx, cy, cz, cx, cy, cz, cx, cy, cz);
          cOff.push(tipX, tipY, tipZ, nchX, nchY, nchZ, rgtX, rgtY, rgtZ);
          cSpd.push(spd, spd, spd);
          chevronCount++;
        }
      }
      vBase += emitCount * 2;
    }

    const axisGeo = new THREE.BufferGeometry();
    axisGeo.setAttribute("position", new THREE.Float32BufferAttribute(rPos, 3));
    axisGeo.setAttribute("aBinormal", new THREE.Float32BufferAttribute(rBin, 3));
    axisGeo.setAttribute("aAcross", new THREE.Float32BufferAttribute(rAcr, 1));
    axisGeo.setAttribute("aSpeed", new THREE.Float32BufferAttribute(rSpd, 1));
    axisGeo.setAttribute("aAlong", new THREE.Float32BufferAttribute(rAln, 1));
    axisGeo.setAttribute("aBranch", new THREE.Float32BufferAttribute(rBrn, 1));
    axisGeo.setIndex(rIdx);

    if (!st.axisMesh) {
      st.axisMesh = new THREE.Mesh(axisGeo, st.axisMat);
      st.axisMesh.renderOrder = 56;
      st.axisMesh.frustumCulled = false;
      st.jetGroup.add(st.axisMesh);
    } else {
      st.axisMesh.geometry.dispose();
      st.axisMesh.geometry = axisGeo;
    }

    const chevGeo = new THREE.BufferGeometry();
    chevGeo.setAttribute("position", new THREE.Float32BufferAttribute(cPos, 3));
    chevGeo.setAttribute("aOffset", new THREE.Float32BufferAttribute(cOff, 3));
    chevGeo.setAttribute("aSpeed", new THREE.Float32BufferAttribute(cSpd, 1));

    if (!st.chevronMesh) {
      st.chevronMesh = new THREE.Mesh(chevGeo, st.chevronMat);
      st.chevronMesh.renderOrder = 57;
      st.chevronMesh.frustumCulled = false;
      st.jetGroup.add(st.chevronMesh);
    } else {
      st.chevronMesh.geometry.dispose();
      st.chevronMesh.geometry = chevGeo;
    }

    console.log(`[JET REV 14.04] Centerlines built (${st.level === "300" ? "FL300" : "FL340"}): 2 continuous 360° axes + ${splitBranchCount} split branches (${chevronCount} chevrons, slow-min=${Math.round(minPrimaryKt)} kt, peak=${Math.round(maxPrimaryKt)} kt)`);
  }

  function rebuildIsotachTexture() {
    const [uGrid, vGrid] = activeUV(); if (!uGrid) return;
    const W = st.W, H = st.H, rgba = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      const spd = Math.hypot(uGrid[i], vGrid[i]), p = i * 4;
      rgba[p] = Math.round(Math.max(0, Math.min(1, spd / 85.0)) * 255);
      rgba[p+1] = Math.max(0, Math.min(255, Math.round((uGrid[i]/90*0.5+0.5)*255)));
      rgba[p+2] = Math.max(0, Math.min(255, Math.round((vGrid[i]/90*0.5+0.5)*255)));
      rgba[p+3] = 255;
    }
    if (!st.fieldTex) {
      st.fieldTex = new THREE.DataTexture(rgba, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
      st.fieldTex.wrapS = THREE.RepeatWrapping; st.fieldTex.wrapT = THREE.ClampToEdgeWrapping;
      st.fieldTex.minFilter = THREE.LinearFilter; st.fieldTex.magFilter = THREE.LinearFilter;
      st.fieldTex.flipY = false; st.fieldTex.needsUpdate = true;
    } else { st.fieldTex.image.data.set(rgba); st.fieldTex.needsUpdate = true; }
  }

  function ensureJet3DMeshes() {
    rebuildIsotachTexture();
    if (!st.fieldMesh) {
      st.fieldMat = new THREE.ShaderMaterial({
        uniforms: { uJetMap: { value: st.fieldTex }, uOpacity: { value: 0.44 }, uLightBasemap: { value: 0.0 } },
        vertexShader: `varying vec2 vUv; varying vec3 vWorldPos; varying vec3 vWorldNormal; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vWorldPos=wp.xyz; vWorldNormal=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
        fragmentShader: `
          uniform sampler2D uJetMap; uniform float uOpacity; uniform float uLightBasemap;
          varying vec2 vUv; varying vec3 vWorldPos; varying vec3 vWorldNormal;
          vec3 iso(float s){ vec3 c0=vec3(0.45,0.22,0.96),c1=vec3(0.96,0.20,0.72),c2=vec3(1.0,0.76,0.16),c3=vec3(0.95,0.98,1.0); return s<0.45?mix(c0,c1,clamp((s-0.25)/0.20,0.0,1.0)):s<0.72?mix(c1,c2,(s-0.45)/0.27):mix(c2,c3,clamp((s-0.72)/0.28,0.0,1.0)); }
          void main(){
            float ndotv = dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos));
            if (ndotv <= 0.015) discard;
            float s = texture2D(uJetMap, vUv).r;
            float mask = smoothstep(0.30, 0.62, s);
            if (mask <= 0.01) discard;
            vec3 col = mix(iso(s), iso(s)*0.78, uLightBasemap*0.65);
            gl_FragColor = vec4(col, mask * uOpacity * smoothstep(0.015, 0.20, ndotv));
          }`,
        transparent: true, depthTest: false, depthWrite: false, side: THREE.FrontSide
      });
      st.fieldMesh = new THREE.Mesh(new THREE.SphereGeometry(R_JET - 0.08, 192, 128), st.fieldMat);
      st.fieldMesh.renderOrder = 48; st.fieldMesh.visible = false; st.jetGroup.add(st.fieldMesh);
    }
    if (!st.lineMesh) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(st.posBuf, 3));
      geo.setAttribute("aSpeed", new THREE.BufferAttribute(st.spdBuf, 1));
      geo.setAttribute("aFade", new THREE.BufferAttribute(st.fadeBuf, 1));
      st.lineMat = new THREE.ShaderMaterial({
        uniforms: { uLightBasemap: { value: 0.0 }, uOpacity: { value: 0.94 }, uMinSpd: { value: 22.0 } },
        vertexShader: `attribute float aSpeed; attribute float aFade; varying float vSpeed; varying float vFade; varying vec3 vWorldPos; varying vec3 vWorldNormal; void main(){ vSpeed=aSpeed; vFade=aFade; vec4 wp=modelMatrix*vec4(position,1.0); vWorldPos=wp.xyz; vWorldNormal=normalize(wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`,
        fragmentShader: `
          uniform float uLightBasemap; uniform float uOpacity; uniform float uMinSpd;
          varying float vSpeed; varying float vFade; varying vec3 vWorldPos; varying vec3 vWorldNormal;
          vec3 jD(float s){ vec3 c0=vec3(0.58,0.36,1.0),c1=vec3(1.0,0.22,0.68),c2=vec3(1.0,0.84,0.22),c3=vec3(0.92,0.99,1.0); return s<0.35?mix(c0,c1,s/0.35):s<0.72?mix(c1,c2,(s-0.35)/0.37):mix(c2,c3,clamp((s-0.72)/0.28,0.0,1.0)); }
          vec3 jL(float s){ vec3 c0=vec3(0.38,0.14,0.78),c1=vec3(0.78,0.06,0.46),c2=vec3(0.86,0.44,0.0),c3=vec3(0.92,0.08,0.12); return s<0.35?mix(c0,c1,s/0.35):s<0.72?mix(c1,c2,(s-0.35)/0.37):mix(c2,c3,clamp((s-0.72)/0.28,0.0,1.0)); }
          void main(){
            if (vFade <= 0.01) discard;
            float ndotv = dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos));
            if (ndotv <= 0.02) discard;
            float gate = smoothstep(uMinSpd * 0.65, uMinSpd + 14.0, vSpeed);
            if (gate <= 0.02) discard;
            float sN = clamp((vSpeed - 15.0) / 65.0, 0.0, 1.0);
            vec3 col = mix(jD(sN), jL(sN), uLightBasemap);
            col = mix(col, mix(vec3(1.0), vec3(0.15,0.02,0.25), uLightBasemap*0.5), smoothstep(0.74,1.0,vFade)*0.45);
            gl_FragColor = vec4(col, vFade * gate * (0.34 + 0.66*sN) * uOpacity * smoothstep(0.02, 0.18, ndotv));
          }`,
        transparent: true, depthTest: false, depthWrite: false
      });
      st.lineMesh = new THREE.LineSegments(geo, st.lineMat);
      st.lineMesh.renderOrder = 54; st.lineMesh.frustumCulled = false; st.lineMesh.visible = false; st.jetGroup.add(st.lineMesh);
    }
    rebuildJetCenterlines();
  }

  function getViewportBounds() {
    const cs = typeof getCameraState === "function" ? getCameraState() : null;
    if (!cs) return null;
    const alt = Math.exp(cs.logAlt || 0); if (alt >= 60.0) return null;
    const ls = Math.min(72, Math.max(2, alt * 1.45));
    return { latMin: Math.max(-80, cs.lat - ls), latMax: Math.min(80, cs.lat + ls), lonCenter: cs.lon || 0, lonHalf: Math.min(165, ls * 1.65 / Math.max(0.22, Math.cos((cs.lat||0)*DEG2RAD))) };
  }

  function spawnParticle(idx, vp) {
    const [, , pool] = activeUV(), mode = DISPLAY_MODES[st.modeIdx] || DISPLAY_MODES[0];
    let lat = 0, lon = 0, ok = false;
    if (vp && idx >= Math.floor(NUM_PARTICLES * 0.62)) {
      for (let t = 0; t < 6; t++) {
        const cLat = vp.latMin + Math.random() * (vp.latMax - vp.latMin);
        let cLon = vp.lonCenter + (Math.random() * 2 - 1) * vp.lonHalf;
        if (cLon < -180) cLon += 360; if (cLon >= 180) cLon -= 360;
        if (sampleUV(cLat, cLon).spd >= mode.minSpdVis * 0.8 || t === 5) { lat = cLat; lon = cLon; ok = true; break; }
      }
    }
    if (!ok) {
      if (mode.key !== "ALL_UPPER" && pool && pool.length > 0 && Math.random() < 0.88) {
        const cell = pool[(Math.random() * pool.length) | 0], r = (cell / st.W) | 0, c = cell - r * st.W;
        lat = -90 + r + (Math.random() - 0.5); lon = -180 + c + (Math.random() - 0.5);
      } else { lat = Math.asin(Math.random() * 1.92 - 0.96) * RAD2DEG; lon = Math.random() * 360 - 180; }
    }
    lat = Math.max(-84, Math.min(84, lat)); if (lon < -180) lon += 360; else if (lon >= 180) lon -= 360;
    st.pLat[idx] = lat; st.pLon[idx] = lon; st.pAge[idx] = 0; st.pMaxAge[idx] = 38 + Math.random() * 58;
    const s0 = sampleUV(lat, lon); st.pSpd[idx] = s0.spd;
    latLonToVector3(lat, lon, R_JET, _tmpVec);
    const base = idx * TRAIL_PTS;
    for (let k = 0; k < TRAIL_PTS; k++) { st.tX[base+k] = _tmpVec.x; st.tY[base+k] = _tmpVec.y; st.tZ[base+k] = _tmpVec.z; st.tSpd[base+k] = s0.spd; }
  }

  function seedAllParticles() { const vp = getViewportBounds(); for (let i = 0; i < NUM_PARTICLES; i++) { spawnParticle(i, vp); st.pAge[i] = Math.random() * st.pMaxAge[i]; } }

  function stepParticles(dtSec) {
    const cs = typeof getCameraState === "function" ? getCameraState() : null, alt = cs ? Math.exp(cs.logAlt || 0) : 220.0, vp = getViewportBounds();
    const degPerMs = Math.min(0.0135, Math.max(0.00055, alt * 0.000145)) * Math.min(0.05, dtSec) * 32.0;
    const posBuf = st.posBuf, spdBuf = st.spdBuf, fadeBuf = st.fadeBuf, tX = st.tX, tY = st.tY, tZ = st.tZ, tSpd = st.tSpd, invSegs = 1 / TRAIL_SEGS;

    for (let i = 0; i < NUM_PARTICLES; i++) {
      const age = st.pAge[i] + 1.0; st.pAge[i] = age;
      let lat = st.pLat[i], lon = st.pLon[i];
      const s1 = sampleUV(lat, lon);
      if (age >= st.pMaxAge[i] || s1.spd < 2.0) { spawnParticle(i, vp); }
      else {
        const cosL1 = Math.max(0.18, Math.cos(lat * DEG2RAD));
        const midLat = Math.max(-85, Math.min(85, lat + s1.v * degPerMs * 0.5));
        let midLon = lon + (s1.u * degPerMs * 0.5) / cosL1; if (midLon < -180) midLon += 360; else if (midLon >= 180) midLon -= 360;
        const s2 = sampleUV(midLat, midLon);
        if (s2.spd < 2.0) { spawnParticle(i, vp); }
        else {
          lat = Math.max(-85, Math.min(85, lat + s2.v * degPerMs));
          lon += (s2.u * degPerMs) / Math.max(0.18, Math.cos(midLat * DEG2RAD));
          if (lon < -180) lon += 360; else if (lon >= 180) lon -= 360;
          st.pLat[i] = lat; st.pLon[i] = lon; st.pSpd[i] = s2.spd;
          latLonToVector3(lat, lon, R_JET, _tmpVec);
          const base = i * TRAIL_PTS;
          for (let k = TRAIL_SEGS; k >= 1; k--) { tX[base+k]=tX[base+k-1]; tY[base+k]=tY[base+k-1]; tZ[base+k]=tZ[base+k-1]; tSpd[base+k]=tSpd[base+k-1]; }
          tX[base]=_tmpVec.x; tY[base]=_tmpVec.y; tZ[base]=_tmpVec.z; tSpd[base]=s2.spd;
        }
      }
      const lr = st.pAge[i] / st.pMaxAge[i], la = lr < 0.12 ? lr/0.12 : lr > 0.85 ? (1-lr)/0.15 : 1.0;
      const base = i * TRAIL_PTS; let vOff = i * VERTS_PER_PARTICLE;
      for (let k = 0; k < TRAIL_SEGS; k++) {
        const i0 = base + k, i1 = i0 + 1;
        const x0=tX[i0], y0=tY[i0], z0=tZ[i0], x1=tX[i1], y1=tY[i1], z1=tZ[i1], dx=x0-x1, dy=y0-y1, dz=z0-z1;
        if (dx*dx + dy*dy + dz*dz > 420.0) { fadeBuf[vOff]=0; fadeBuf[vOff+1]=0; vOff+=2; continue; }
        const p0 = vOff * 3;
        posBuf[p0]=x0; posBuf[p0+1]=y0; posBuf[p0+2]=z0; posBuf[p0+3]=x1; posBuf[p0+4]=y1; posBuf[p0+5]=z1;
        spdBuf[vOff]=tSpd[i0]; spdBuf[vOff+1]=tSpd[i1]; fadeBuf[vOff]=(1-k*invSegs)*la; fadeBuf[vOff+1]=(1-(k+1)*invSegs)*la;
        vOff += 2;
      }
    }
    if (st.lineMesh) {
      const geo = st.lineMesh.geometry;
      geo.attributes.position.needsUpdate = true; geo.attributes.aSpeed.needsUpdate = true; geo.attributes.aFade.needsUpdate = true;
    }
  }

  function syncShaderUniforms() {
    const style = typeof getBaseMapStyle === "function" ? getBaseMapStyle() : "sat";
    const isLight = (style === "osm" || style === "topo" || style === "usgs") ? 1.0 : 0.0;
    const mode = DISPLAY_MODES[st.modeIdx] || DISPLAY_MODES[0];
    if (st.lineMat) { st.lineMat.uniforms.uLightBasemap.value = isLight; st.lineMat.uniforms.uOpacity.value = mode.opacity; st.lineMat.uniforms.uMinSpd.value = mode.minSpdVis; }
    if (st.fieldMat) { st.fieldMat.uniforms.uLightBasemap.value = isLight; st.fieldMat.uniforms.uOpacity.value = isLight > 0.5 ? 0.36 : 0.44; }
    if (st.axisMat) { st.axisMat.uniforms.uLightBasemap.value = isLight; st.axisMat.uniforms.uWidthScale.value = (AXIS_MODES[st.axisModeIdx]?.key === "ONLY") ? 1.22 : 1.0; }
  }

  const JET_LIVE_CACHE_KEY = "globes_live_jet_global_v1";
  const JET_STALE_MS = 3 * 3600 * 1000; // Refresh global upper-air grid every 3 hours
  const GLOBAL_LATS = [-70, -60, -50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50, 60, 70]; // 15 rows (10 deg)
  const GLOBAL_LONS = [];
  for (let lo = -180; lo < 180; lo += 15) GLOBAL_LONS.push(lo); // 24 cols (15 deg) -> 360 global pts

  window.__JET_STREAM_DIAG = window.__JET_STREAM_DIAG || { rev: "14.04" };

  function getManifestAgeMs() {
    const raw = st.manifest?.fetchedUtc || st.manifest?.datasetTimeUtc;
    if (!raw) return Infinity;
    const ms = Date.parse(raw);
    return Number.isFinite(ms) ? Math.max(0, Date.now() - ms) : Infinity;
  }

  function applyGlobalLatticeToGrid(latGrid, lonGrid, u250Lat, v250Lat, u300Lat, v300Lat, datasetTimeUtc, fetchedUtc) {
    const nLat = latGrid.length, nLon = lonGrid.length;
    const W = st.W || 360, H = st.H || 181;
    st.W = W; st.H = H;
    if (!st.u250 || st.u250.length !== W * H) {
      st.u250 = new Float32Array(W * H);
      st.v250 = new Float32Array(W * H);
      st.u300 = new Float32Array(W * H);
      st.v300 = new Float32Array(W * H);
    }

    const latMin = latGrid[0], latMax = latGrid[nLat - 1];
    const dLat = (latMax - latMin) / (nLat - 1);
    const dLon = 360.0 / nLon;

    let max250 = 0, max300 = 0, peak250Lat = 40, peak250Lon = -80;

    for (let r = 0; r < H; r++) {
      const lat = r - 90;
      let polarTaper = 1.0;
      let clampedLat = lat;
      if (lat < latMin) {
        clampedLat = latMin;
        polarTaper = Math.max(0.0, (lat + 90) / (latMin + 90));
      } else if (lat > latMax) {
        clampedLat = latMax;
        polarTaper = Math.max(0.0, (90 - lat) / (90 - latMax));
      }

      const fy = Math.min(nLat - 1.0001, Math.max(0, (clampedLat - latMin) / dLat));
      const y0 = Math.floor(fy), y1 = Math.min(nLat - 1, y0 + 1), ty = fy - y0;

      for (let c = 0; c < W; c++) {
        const lon = c - 180;
        const fx = ((lon + 180) / dLon) % nLon;
        const x0 = Math.floor(fx), x1 = (x0 + 1) % nLon, tx = fx - x0;

        const i00 = y0 * nLon + x0, i10 = y0 * nLon + x1;
        const i01 = y1 * nLon + x0, i11 = y1 * nLon + x1;
        const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;

        const u2 = (u250Lat[i00] * w00 + u250Lat[i10] * w10 + u250Lat[i01] * w01 + u250Lat[i11] * w11) * polarTaper;
        const v2 = (v250Lat[i00] * w00 + v250Lat[i10] * w10 + v250Lat[i01] * w01 + v250Lat[i11] * w11) * polarTaper;
        const u3 = (u300Lat[i00] * w00 + u300Lat[i10] * w10 + u300Lat[i01] * w01 + u300Lat[i11] * w11) * polarTaper;
        const v3 = (v300Lat[i00] * w00 + v300Lat[i10] * w10 + v300Lat[i01] * w01 + v300Lat[i11] * w11) * polarTaper;

        const idx = r * W + c;
        st.u250[idx] = u2; st.v250[idx] = v2;
        st.u300[idx] = u3; st.v300[idx] = v3;

        const s2 = Math.hypot(u2, v2);
        if (s2 > max250) { max250 = s2; peak250Lat = lat; peak250Lon = lon; }
        const s3 = Math.hypot(u3, v3);
        if (s3 > max300) max300 = s3;
      }
    }

    st.manifest = {
      ...(st.manifest || {}),
      source: `Open-Meteo Live Global Upper-Air (250 & 300 hPa • ${datasetTimeUtc})`,
      shortSource: "GFS/ECMWF Live",
      datasetTimeUtc,
      fetchedUtc,
      rev: "14.04",
      width: W,
      height: H,
      max250Ms: Number(max250.toFixed(2)),
      max250Kt: Number((max250 * MS_TO_KT).toFixed(1)),
      max300Ms: Number(max300.toFixed(2)),
      max300Kt: Number((max300 * MS_TO_KT).toFixed(1)),
      peak250Lat,
      peak250Lon
    };

    st.jetCellPool250 = buildJetCellPool(st.u250, st.v250);
    st.jetCellPool300 = buildJetCellPool(st.u300, st.v300);
    if (st.loaded) {
      rebuildIsotachTexture();
      rebuildJetCenterlines();
      seedAllParticles();
      refreshPillHeader();
    }
    window.__JET_STREAM_DIAG = {
      rev: "14.04",
      source: st.manifest.shortSource,
      datasetTimeUtc,
      fetchedUtc,
      max250Kt: st.manifest.max250Kt,
      max300Kt: st.manifest.max300Kt,
      peak250Lat,
      peak250Lon,
      autoRefreshActive: true,
      lastError: null
    };
  }

  function tryApplyFreshCachedGlobalLattice() {
    try {
      const raw = localStorage.getItem(JET_LIVE_CACHE_KEY);
      if (!raw) return false;
      const obj = JSON.parse(raw);
      if (!obj || !obj.fetchedUtc || !Array.isArray(obj.u250) || obj.u250.length !== GLOBAL_LATS.length * GLOBAL_LONS.length) return false;
      const ageMs = Date.now() - Date.parse(obj.fetchedUtc);
      if (!Number.isFinite(ageMs) || ageMs > JET_STALE_MS) return false;
      const binMs = Date.parse(st.manifest?.fetchedUtc || 0);
      if (Number.isFinite(binMs) && binMs > Date.parse(obj.fetchedUtc)) return false;
      applyGlobalLatticeToGrid(GLOBAL_LATS, GLOBAL_LONS, obj.u250, obj.v250, obj.u300, obj.v300, obj.datasetTimeUtc, obj.fetchedUtc);
      console.log(`[JET REV 14.04] Applied fresh cached live global grid (${obj.datasetTimeUtc}, peak ${st.manifest.max250Kt} kt).`);
      return true;
    } catch (_e) {
      return false;
    }
  }

  async function syncLiveGlobalJetGrid(force = false) {
    if (st.syncing) return;
    if (!force && getManifestAgeMs() < JET_STALE_MS) return;

    st.syncing = true;
    const btn = document.getElementById("btn-jet-live-sync");
    if (btn) btn.textContent = "⏳ Live Global...";
    updatePillSource("Syncing live global 250/300 hPa...");

    try {
      const nLat = GLOBAL_LATS.length, nLon = GLOBAL_LONS.length;
      const totalPts = nLat * nLon;
      const u250Lat = new Array(totalPts).fill(0);
      const v250Lat = new Array(totalPts).fill(0);
      const u300Lat = new Array(totalPts).fill(0);
      const v300Lat = new Array(totalPts).fill(0);

      // 5 lightweight batches of 72 points (3 lat bands x 24 lons) to stay well under Open-Meteo rate limits
      const ROWS_PER_BATCH = 3;
      let stamp = "";
      let okCount = 0;

      for (let r0 = 0; r0 < nLat; r0 += ROWS_PER_BATCH) {
        const rEnd = Math.min(nLat, r0 + ROWS_PER_BATCH);
        const qLats = [], qLons = [], qIdx = [];
        for (let ry = r0; ry < rEnd; ry++) {
          for (let cx = 0; cx < nLon; cx++) {
            qLats.push(GLOBAL_LATS[ry]);
            qLons.push(GLOBAL_LONS[cx]);
            qIdx.push(ry * nLon + cx);
          }
        }
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${qLats.join(",")}&longitude=${qLons.join(",")}&current=wind_speed_250hPa,wind_direction_250hPa,wind_speed_300hPa,wind_direction_300hPa&wind_speed_unit=ms&timezone=GMT`;
        const resp = await fetch(url, { cache: "no-store" });
        if (!resp.ok) throw new Error(`Open-Meteo HTTP ${resp.status}`);
        const json = await resp.json();
        const items = Array.isArray(json) ? json : [json];

        for (let k = 0; k < items.length && k < qIdx.length; k++) {
          const cur = items[k]?.current;
          if (!cur) continue;
          if (!stamp && cur.time) stamp = String(cur.time).endsWith("Z") ? String(cur.time) : `${cur.time}Z`;
          const s2 = cur.wind_speed_250hPa, d2 = cur.wind_direction_250hPa;
          const s3 = cur.wind_speed_300hPa, d3 = cur.wind_direction_300hPa;
          if (s2 == null || d2 == null) continue;
          const idx = qIdx[k];
          u250Lat[idx] = Number((-s2 * Math.sin(d2 * DEG2RAD)).toFixed(2));
          v250Lat[idx] = Number((-s2 * Math.cos(d2 * DEG2RAD)).toFixed(2));
          const rad3 = (d3 ?? d2) * DEG2RAD;
          const spd3 = s3 ?? s2 * 0.9;
          u300Lat[idx] = Number((-spd3 * Math.sin(rad3)).toFixed(2));
          v300Lat[idx] = Number((-spd3 * Math.cos(rad3)).toFixed(2));
          okCount++;
        }

        if (rEnd < nLat) await new Promise((res) => setTimeout(res, 180));
      }

      if (okCount < totalPts * 0.7) throw new Error(`Incomplete global jet fetch (${okCount}/${totalPts})`);

      const fetchedUtc = new Date().toISOString().replace(/\.\d+Z$/, "Z");
      const datasetTimeUtc = stamp || fetchedUtc.slice(0, 16) + "Z";
      applyGlobalLatticeToGrid(GLOBAL_LATS, GLOBAL_LONS, u250Lat, v250Lat, u300Lat, v300Lat, datasetTimeUtc, fetchedUtc);

      try {
        localStorage.setItem(JET_LIVE_CACHE_KEY, JSON.stringify({
          datasetTimeUtc, fetchedUtc, u250: u250Lat, v250: v250Lat, u300: u300Lat, v300: v300Lat
        }));
      } catch (_e) {}

      console.log(`[JET REV 14.04] Synced live global 250/300 hPa jet streams (${okCount} pts, ${datasetTimeUtc}, peak FL340=${st.manifest.max250Kt} kt).`);
    } catch (err) {
      console.warn("[JET REV 14.04] Global live sync failed:", err);
      window.__JET_STREAM_DIAG = { ...(window.__JET_STREAM_DIAG || {}), lastError: String(err) };
      refreshPillHeader();
    } finally {
      st.syncing = false;
      if (btn) btn.textContent = "↻ Live Sync";
    }
  }

  let toggleEpoch = 0;

  function disposeJet3DMeshes() {
    const meshes = ['fieldMesh', 'lineMesh', 'axisMesh', 'chevronMesh'];
    for (const key of meshes) {
      const m = st[key];
      if (m) {
        st.jetGroup.remove(m);
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
          else m.material.dispose();
        }
        st[key] = null;
      }
    }
    for (const mk of ['fieldMat', 'lineMat', 'axisMat', 'chevronMat']) {
      if (st[mk]) {
        st[mk].dispose();
        st[mk] = null;
      }
    }
    if (st.fieldTex) {
      st.fieldTex.dispose();
      st.fieldTex = null;
    }
    st.jetGroup.visible = false;
  }

  async function loadJetGrid(force = false) {
    if (st.loading || (!force && st.loaded)) return;
    const reqEpoch = toggleEpoch;
    st.loading = true; updatePillSource("Loading global jet grid...");
    try {
      const [br, mr] = await Promise.all([
        fetch("./assets/weather/jet_streams_grid.bin", { cache: "no-store" }),
        fetch("./assets/weather/jet_manifest.json", { cache: "no-store" }).catch(() => null)
      ]);
      if (!br.ok) throw new Error(`HTTP ${br.status}`);
      const ab = await br.arrayBuffer(), hdr = new Uint32Array(ab, 0, 4);
      if (hdr[0] !== 0x4A455431) throw new Error("Invalid JET1 header");
      const W = hdr[1], H = hdr[2], scale = hdr[3] || 100, body = new Int16Array(ab, 16);
      st.W = W; st.H = H;
      st.u250 = new Float32Array(W * H); st.v250 = new Float32Array(W * H);
      st.u300 = new Float32Array(W * H); st.v300 = new Float32Array(W * H);
      for (let i = 0; i < W * H; i++) {
        const b = i * 4;
        st.u250[i] = body[b] / scale; st.v250[i] = body[b + 1] / scale;
        st.u300[i] = body[b + 2] / scale; st.v300[i] = body[b + 3] / scale;
      }
      st.jetCellPool250 = buildJetCellPool(st.u250, st.v250);
      st.jetCellPool300 = buildJetCellPool(st.u300, st.v300);
      if (mr && mr.ok) st.manifest = await mr.json();

      if (!force) tryApplyFreshCachedGlobalLattice();
      st.loaded = true;
      if (!st.enabled || reqEpoch !== toggleEpoch) {
        st.jetGroup.visible = false;
        return;
      }

      if (force && st.lineMesh) {
        rebuildIsotachTexture(); rebuildJetCenterlines(); seedAllParticles(); refreshPillHeader();
      } else {
        ensureJet3DMeshes(); seedAllParticles(); refreshPillHeader();
      }
      console.log(`[JET REV 14.04] Loaded ${W}x${H} jet stream grid (time=${st.manifest?.datasetTimeUtc || "?"}, peakFL340=${st.manifest?.max250Kt || "?"} kt)`);

      if (getManifestAgeMs() >= JET_STALE_MS && st.enabled) {
        syncLiveGlobalJetGrid(false);
      }
    } catch (err) {
      console.error("[JET REV 14.04] Local grid load error, fetching live global grid:", err);
      st.W = 360; st.H = 181;
      st.u250 = new Float32Array(360 * 181); st.v250 = new Float32Array(360 * 181);
      st.u300 = new Float32Array(360 * 181); st.v300 = new Float32Array(360 * 181);
      st.loaded = true;
      if (st.enabled && reqEpoch === toggleEpoch) {
        ensureJet3DMeshes();
        await syncLiveGlobalJetGrid(true);
      }
    } finally {
      st.loading = false;
    }
  }

  async function syncLiveRegionalJetPatch() {
    return syncLiveGlobalJetGrid(true);
  }

  let pillEl = document.getElementById("jet-stream-pill");
  const hudStackEl = document.getElementById("bottom-right-hud-stack");
  if (!pillEl) {
    pillEl = document.createElement("div");
    pillEl.id = "jet-stream-pill";
    (hudStackEl || document.body).appendChild(pillEl);
  } else if (hudStackEl && !pillEl.classList.contains("jet-floating-drag") && pillEl.parentElement !== hudStackEl) {
    hudStackEl.appendChild(pillEl);
  }
  pillEl.innerHTML = `
    <div class="jet-top-row">
      <span style="display:inline-flex; align-items:center; gap:3px;">
        <span id="jet-drag-handle" class="jet-drag-handle" title="Drag to undock • Double-click to re-dock">⋮⋮</span>
        <span style="color:#f472b6; font-weight:800; text-shadow:0 0 8px rgba(244,114,182,0.65);">✈️ JET STREAMS</span>
      </span>
      <span id="jet-source-readout" style="color:#cbd5e1; font-size:9px;">Ready</span>
      <div style="display:flex; gap:4px; flex-wrap:wrap; justify-content:flex-end; align-items:center;">
        <button id="btn-jet-level" class="zoom-btn-mini" style="width:auto; padding:0 6px; font-size:8.7px; color:#fde047; border-color:#f472b6;">FL340 (250hPa)</button>
        <button id="btn-jet-axis" class="zoom-btn-mini" style="width:auto; padding:0 6px; font-size:8.7px; color:#67e8f9; border-color:#22d3ee;" title="Cycle Jet Core Centerline: On (with streamlines) / Only (clean centerline) / Off">〰️ Axis: On</button>
        <button id="btn-jet-mode" class="zoom-btn-mini" style="width:auto; padding:0 6px; font-size:8.7px; color:#e9d5ff; border-color:#a855f7;">Core + Isotachs</button>
        <button id="btn-jet-peak" class="zoom-btn-mini" style="width:auto; padding:0 5px; font-size:8.7px; color:#fda4af; border-color:#ff2e93;">🎯 Peak</button>
        <button id="btn-jet-live-sync" class="zoom-btn-mini" style="width:auto; padding:0 6px; font-size:8.7px; color:#a7f3d0; border-color:#10b981;">↻ Live Sync</button>
        <button id="btn-jet-close" class="zoom-btn-mini" style="width:19px; height:17px; font-size:11px; color:#fecdd3; border-color:#f472b6;" title="Close Jet Stream">&times;</button>
      </div>
    </div>
    <div class="jet-scale-row"><span style="color:#67e8f9; min-width:44px;">AXIS/JET</span><span style="color:#38bdf8;">&lt;45kt</span><div class="jet-gradient-bar"></div><span style="color:#ffffff;">155+ kt (180 mph)</span></div>
    <div id="jet-cursor-readout" style="color:#94a3b8; font-size:9.2px; margin-top:4px;">Hover globe for live FL340/FL300 jet speed &amp; centerline axis. Drag ⋮⋮ handle to undock.</div>
  `;

  function updatePillSource(t) { const el = document.getElementById("jet-source-readout"); if (el) el.textContent = t; }
  function refreshPillHeader() {
    const m = st.manifest, pk = st.level === "300" ? m?.max300Kt : m?.max250Kt;
    const tsRaw = m?.datasetTimeUtc || "";
    const tsShort = tsRaw ? tsRaw.replace(/^\d{4}-/, "").replace("T", " ") : "";
    updatePillSource(`${m?.shortSource || "GFS Live"}${tsShort ? ` • ${tsShort}` : ""}${pk ? ` • Peak ${Math.round(pk)} kt` : ""}`);
    const b = document.getElementById("btn-jet-level"); if (b) b.textContent = st.level === "300" ? "FL300 (300hPa)" : "FL340 (250hPa)";
  }

  let dragActive = false;
  let dragStartX = 0, dragStartY = 0, dragOrigLeft = 0, dragOrigTop = 0;

  function onDragMove(ev) {
    if (!dragActive || !pillEl) return;
    const dx = ev.clientX - dragStartX;
    const dy = ev.clientY - dragStartY;
    const w = pillEl.offsetWidth || 420;
    const h = pillEl.offsetHeight || 72;
    const nextL = Math.max(8, Math.min(window.innerWidth - w - 8, dragOrigLeft + dx));
    const nextT = Math.max(8, Math.min(window.innerHeight - h - 8, dragOrigTop + dy));
    pillEl.style.left = `${Math.round(nextL)}px`;
    pillEl.style.top = `${Math.round(nextT)}px`;
    pillEl.style.right = "auto";
    pillEl.style.bottom = "auto";
  }

  function onDragEnd() {
    if (!dragActive) return;
    dragActive = false;
    window.removeEventListener("pointermove", onDragMove);
    window.removeEventListener("pointerup", onDragEnd);
    window.removeEventListener("pointercancel", onDragEnd);
  }

  function resetJetPillDock() {
    onDragEnd();
    if (!pillEl) return;
    pillEl.classList.remove("jet-floating-drag");
    pillEl.style.left = "";
    pillEl.style.top = "";
    pillEl.style.right = "";
    pillEl.style.bottom = "";
    const stack = document.getElementById("bottom-right-hud-stack");
    if (stack && pillEl.parentElement !== stack) stack.appendChild(pillEl);
    window.__layoutGlobesOverlays?.();
  }

  const dragHandle = document.getElementById("jet-drag-handle");
  if (dragHandle) {
    dragHandle.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0 || !pillEl) return;
      ev.preventDefault();
      ev.stopPropagation();
      const rect = pillEl.getBoundingClientRect();
      if (!pillEl.classList.contains("jet-floating-drag")) {
        document.body.appendChild(pillEl);
        pillEl.classList.add("jet-floating-drag");
      }
      dragActive = true;
      dragStartX = ev.clientX;
      dragStartY = ev.clientY;
      dragOrigLeft = rect.left;
      dragOrigTop = rect.top;
      pillEl.style.left = `${Math.round(rect.left)}px`;
      pillEl.style.top = `${Math.round(rect.top)}px`;
      pillEl.style.right = "auto";
      pillEl.style.bottom = "auto";
      window.addEventListener("pointermove", onDragMove);
      window.addEventListener("pointerup", onDragEnd);
      window.addEventListener("pointercancel", onDragEnd);
    });
    dragHandle.addEventListener("dblclick", (ev) => {
      ev.stopPropagation();
      resetJetPillDock();
    });
  }

  function updatePillPosition() {
    if (!pillEl) return;
    if (!pillEl.classList.contains("jet-floating-drag")) {
      const stack = document.getElementById("bottom-right-hud-stack");
      if (stack && pillEl.parentElement !== stack) stack.appendChild(pillEl);
    }
    window.__layoutGlobesOverlays?.();
  }

  let pointerListenerAttached = false;
  function onJetPointerMove(e) {
    if (!st.enabled || !st.loaded) return;
    const isEarthCtx = document.body?.dataset?.uiContext === "EARTH", lc = typeof getLunarCameraState === "function" ? getLunarCameraState() : null;
    if (!isEarthCtx || (lc && lc.focusMode !== "EARTH")) return;
    const now = performance.now(); if (now - st.lastHoverMs < 45) return; st.lastHoverMs = now;
    if (e.target && typeof e.target.closest === "function" && e.target.closest(".hud-panel, #selected-card, #ui-shell-drawer, #ui-shell-topbar, #ui-shell-rail, #global-nav-bar, #active-data-ledger, #bottom-right-hud-stack, #jet-stream-pill")) {
      return;
    }
    _ndcVec.set((e.clientX/window.innerWidth)*2 - 1, -(e.clientY/window.innerHeight)*2 + 1, 0.5).unproject(camera);
    _rayOrigin.copy(camera.position); _rayDir.copy(_ndcVec).sub(_rayOrigin).normalize();
    const b = _rayOrigin.dot(_rayDir), disc = b*b - (_rayOrigin.dot(_rayOrigin) - R_JET*R_JET);
    if (disc < 0) return;
    const tHit = -b - Math.sqrt(disc); if (tHit <= 0) return;
    _rayHit.copy(_rayOrigin).addScaledVector(_rayDir, tHit);
    const { lat, lon } = vector3ToLatLon(_rayHit), s = sampleUV(lat, lon);
    const kt = s.spd*MS_TO_KT, mph = s.spd*MS_TO_MPH;
    const dFrom = (Math.atan2(-s.u, -s.v)*RAD2DEG + 360) % 360;
    const jName = classifyJetStream(lat, lon, s.u, s.spd), cat = estimateCatShear(lat, lon);
    const axisLbl = findNearAxisTag(lat, lon);
    const curEl = document.getElementById("jet-cursor-readout");
    if (curEl) {
      curEl.innerHTML = `<b style="color:#fde047;">${jName}</b>${axisLbl ? ` <span style="color:#67e8f9; font-weight:700;">[〰️ ${axisLbl}]</span>` : ""} • <span style="color:#f472b6; font-weight:700;">${Math.round(kt)} kt (${Math.round(mph)} mph)</span> <span style="color:#e9d5ff;">FROM ${String(Math.round(dFrom)).padStart(3,"0")}° ${degToCompass(dFrom)}</span> • <span style="color:${cat.color};">${cat.label}</span>`;
    }
  }

  function attachJetPointerListener() {
    if (!pointerListenerAttached) {
      window.addEventListener("pointermove", onJetPointerMove);
      pointerListenerAttached = true;
    }
  }

  function detachJetPointerListener() {
    if (pointerListenerAttached) {
      window.removeEventListener("pointermove", onJetPointerMove);
      pointerListenerAttached = false;
    }
  }

  function syncVisibility() {
    const isEarthCtx = document.body?.dataset?.uiContext === "EARTH", lc = typeof getLunarCameraState === "function" ? getLunarCameraState() : null;
    const earthActive = isEarthCtx && (!lc || lc.focusMode === "EARTH");
    const show = Boolean(st.enabled && st.loaded && earthActive);
    const axMode = AXIS_MODES[st.axisModeIdx] || AXIS_MODES[0];
    st.jetGroup.visible = show;
    if (st.lineMesh) st.lineMesh.visible = show && axMode.showParticles;
    if (st.fieldMesh) st.fieldMesh.visible = show && axMode.showParticles && (DISPLAY_MODES[st.modeIdx]?.showField ?? true);
    if (st.axisMesh) st.axisMesh.visible = show && axMode.showAxis;
    if (st.chevronMesh) st.chevronMesh.visible = show && axMode.showAxis;
    if (pillEl) {
      pillEl.style.display = (st.enabled && earthActive) ? "block" : "none";
      if (st.enabled && earthActive) updatePillPosition();
    }
    syncShaderUniforms();
    window.__layoutGlobesOverlays?.();
    return show;
  }

  function tick(nowMs) {
    if (!st.enabled) { st.rafId = null; syncVisibility(); return; }
    const dt = st.lastFrameMs ? Math.min(0.08, (nowMs - st.lastFrameMs) / 1000) : 0.016;
    st.lastFrameMs = nowMs;
    if (syncVisibility()) {
      const axMode = AXIS_MODES[st.axisModeIdx] || AXIS_MODES[0];
      if (axMode.showParticles) stepParticles(dt);
      if (st.axisMat) st.axisMat.uniforms.uTime.value = nowMs * 0.001;
    }
    st.rafId = requestAnimationFrame(tick);
  }

  function setEnabled(next) {
    toggleEpoch++;
    const reqEpoch = toggleEpoch;
    st.enabled = Boolean(next);
    const btn = document.getElementById("btn-wx-jetstream");
    if (btn) {
      btn.classList.toggle("jet-active", st.enabled);
      if (!st.enabled) btn.classList.remove("active");
    }
    if (st.enabled) {
      attachJetPointerListener();
      if (!st.loaded && !st.loading) {
        loadJetGrid().then(() => {
          if (st.enabled && reqEpoch === toggleEpoch) syncVisibility();
        });
      } else if (st.loaded) {
        if (!st.lineMesh || !st.fieldMesh) {
          ensureJet3DMeshes();
          seedAllParticles();
          refreshPillHeader();
        }
        if (getManifestAgeMs() >= JET_STALE_MS) syncLiveGlobalJetGrid(false);
      }
      if (pillEl && document.body?.dataset?.uiContext === "EARTH") {
        pillEl.style.display = "block";
      }
      st.lastFrameMs = performance.now();
      if (!st.rafId) st.rafId = requestAnimationFrame(tick);
      syncVisibility();
      const s = document.getElementById("status-subtitle");
      if (s) s.textContent = `✈️ Global Jet Streams + Core Centerlines Active (${st.level==="300"?"FL300":"FL340"})`;
    } else {
      if (st.rafId) {
        cancelAnimationFrame(st.rafId);
        st.rafId = null;
      }
      detachJetPointerListener();
      resetJetPillDock();
      if (pillEl) pillEl.style.display = "none";
      const tt = typeof getTooltipEl === "function" ? getTooltipEl() : null;
      if (st.hoverActive && tt) { tt.style.display = "none"; }
      st.hoverActive = false;
      disposeJet3DMeshes();
      syncVisibility();
    }
  }

  document.addEventListener("click", (ev) => {
    const t = ev.target; if (!t || typeof t.closest !== "function") return;
    if (t.closest("#btn-wx-jetstream")) { ev.stopPropagation(); if (ev.shiftKey && st.enabled) syncLiveRegionalJetPatch(); else setEnabled(!st.enabled); return; }
    if (t.closest("#btn-jet-close")) { ev.stopPropagation(); setEnabled(false); return; }
    if (t.closest("#btn-jet-level")) {
      ev.stopPropagation();
      st.level = st.level === "250" ? "300" : "250";
      rebuildIsotachTexture();
      rebuildJetCenterlines();
      seedAllParticles();
      refreshPillHeader();
      return;
    }
    if (t.closest("#btn-jet-axis")) {
      ev.stopPropagation();
      st.axisModeIdx = (st.axisModeIdx + 1) % AXIS_MODES.length;
      const b = document.getElementById("btn-jet-axis");
      if (b) {
        b.textContent = AXIS_MODES[st.axisModeIdx].label;
        b.style.borderColor = AXIS_MODES[st.axisModeIdx].showAxis ? "#22d3ee" : "#64748b";
        b.style.color = AXIS_MODES[st.axisModeIdx].showAxis ? "#67e8f9" : "#94a3b8";
      }
      syncVisibility();
      return;
    }
    if (t.closest("#btn-jet-mode")) { ev.stopPropagation(); st.modeIdx = (st.modeIdx + 1) % DISPLAY_MODES.length; const b = document.getElementById("btn-jet-mode"); if (b) b.textContent = DISPLAY_MODES[st.modeIdx].label; seedAllParticles(); syncVisibility(); return; }
    if (t.closest("#btn-jet-peak")) { ev.stopPropagation(); if (st.manifest && typeof flyToLatLonAlt === "function") flyToLatLonAlt(st.manifest.peak250Lat || 36, st.manifest.peak250Lon || 150, 125); return; }
    if (t.closest("#btn-jet-live-sync")) { ev.stopPropagation(); syncLiveRegionalJetPatch(); return; }
    if (t.closest("#btn-map-osm, #btn-map-sat, #btn-map-topo, #btn-map-usgs, #btn-map-night")) setTimeout(() => syncShaderUniforms(), 40);
    if (t.closest("#btn-wx-ocean, #btn-wx-sst")) setTimeout(() => updatePillPosition(), 40);
  });

  if (document.body) new MutationObserver(() => syncVisibility()).observe(document.body, { attributes: true, attributeFilter: ["data-ui-context"] });
  setInterval(() => { if (st.enabled && st.loaded && getManifestAgeMs() >= JET_STALE_MS) syncLiveGlobalJetGrid(false); }, 60 * 60 * 1000);
  window.__syncLiveGlobalJetGrid = () => syncLiveGlobalJetGrid(true);
  window.__toggleJetStreams = () => setEnabled(!st.enabled);
  console.log("[JET REV 14.04] Global Jet Streams + Continuous Core Centerlines Engine initialized (FL340 / FL300).");

  // === [START: JET_DAEMON_HOTRELOAD_REV1214] ===
  if (window.globeDesktopAPI && typeof window.globeDesktopAPI.onRealtimeAssetUpdated === "function") {
    window.globeDesktopAPI.onRealtimeAssetUpdated((ev) => {
      if (ev && ev.id === "jet_streams" && st.loaded) {
        loadJetGrid(true).then(() => syncVisibility());
      }
    });
  }
  // === [END: JET_DAEMON_HOTRELOAD_REV1214] ===
}
