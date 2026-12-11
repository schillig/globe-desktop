/**
 * @file ocean_currents_engine.js
 * @module OceanCurrentsEngine
 * @description
 * Real-Time Global Ocean Currents, Sea Surface Temperature (SST) & ENSO Telemetry Engine
 * (`#btn-wx-ocean`, `#btn-wx-sst`, `#btn-wx-enso`).
 *
 * Responsibilities:
 * 1. Advects 27,000 neon GPU surface-current streamlines across 25 named gyres & boundary
 *    currents (`MAJOR_CURRENTS`) with live Shift+Click viewport patching.
 * 2. Renders global SST thermal overlays (°F/°C) and NOAA CPC Niño 1+2 / 3 / 3.4 / 4 3D boxes
 *    with `#enso-status-card` telemetry.
 */
const DEG2RAD = Math.PI / 180.0, RAD2DEG = 180.0 / Math.PI;
const MS_TO_KT = 1.943844, MS_TO_KMH = 3.6, MAX_PHYS_SPEED_MS = 2.6;

const MAJOR_CURRENTS = [
  { name: "Gulf Stream", latMin: 24, latMax: 44, lonMin: -82, lonMax: -45 },
  { name: "Loop Current (Gulf of Mexico)", latMin: 21, latMax: 29, lonMin: -95, lonMax: -82 },
  { name: "North Atlantic Drift", latMin: 44, latMax: 65, lonMin: -45, lonMax: 5 },
  { name: "Labrador Current", latMin: 43, latMax: 65, lonMin: -66, lonMax: -45 },
  { name: "Canary Current", latMin: 12, latMax: 38, lonMin: -28, lonMax: -8 },
  { name: "North Equatorial Current (Atlantic)", latMin: 8, latMax: 23, lonMin: -68, lonMax: -18 },
  { name: "Caribbean Current", latMin: 10, latMax: 22, lonMin: -88, lonMax: -60 },
  { name: "Brazil Current", latMin: -38, latMax: -8, lonMin: -56, lonMax: -30 },
  { name: "Malvinas (Falkland) Current", latMin: -55, latMax: -36, lonMin: -68, lonMax: -48 },
  { name: "Benguela Current", latMin: -35, latMax: -10, lonMin: 4, lonMax: 19 },
  { name: "Agulhas Current", latMin: -42, latMax: -22, lonMin: 16, lonMax: 42 },
  { name: "Mozambique Current", latMin: -26, latMax: -10, lonMin: 32, lonMax: 46 },
  { name: "Somali Current", latMin: -2, latMax: 16, lonMin: 42, lonMax: 62 },
  { name: "Kuroshio Current", latMin: 20, latMax: 40, lonMin: 121, lonMax: 155 },
  { name: "Oyashio Current", latMin: 40, latMax: 58, lonMin: 140, lonMax: 168 },
  { name: "North Pacific Drift", latMin: 35, latMax: 52, lonMin: 155, lonMax: -135 },
  { name: "Alaska Current", latMin: 50, latMax: 62, lonMin: -165, lonMax: -130 },
  { name: "California Current", latMin: 18, latMax: 48, lonMin: -134, lonMax: -112 },
  { name: "East Australian Current", latMin: -42, latMax: -15, lonMin: 147, lonMax: 166 },
  { name: "Leeuwin Current", latMin: -36, latMax: -18, lonMin: 108, lonMax: 120 },
  { name: "Humboldt (Peru) Current", latMin: -45, latMax: -4, lonMin: -88, lonMax: -70 },
  { name: "Indonesian Throughflow", latMin: -12, latMax: 4, lonMin: 105, lonMax: 132 },
  { name: "Equatorial Countercurrent", latMin: 2, latMax: 10, lonMin: -180, lonMax: 180 },
  { name: "South Equatorial Current", latMin: -16, latMax: 1, lonMin: -180, lonMax: 180 },
  { name: "Antarctic Circumpolar Current (ACC)", latMin: -68, latMax: -42, lonMin: -180, lonMax: 180 }
];
const NINO_ZONES = [
  { name: "Niño 1+2", latMin: -10, latMax: 0, lonMin: -90, lonMax: -80 },
  { name: "Niño 3.4", latMin: -5, latMax: 5, lonMin: -170, lonMax: -120 },
  { name: "Niño 3",   latMin: -5, latMax: 5, lonMin: -150, lonMax: -90 },
  { name: "Niño 4",   latMin: -5, latMax: 5, lonMin: 160, lonMax: -150 }
];
const COMPASS_16 = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];
const headingToCompass = (d) => COMPASS_16[Math.round((((d % 360) + 360) % 360) / 22.5) % 16];

function identifyCurrentName(lat, lon) {
  for (let i = 0; i < MAJOR_CURRENTS.length; i++) {
    const c = MAJOR_CURRENTS[i];
    if (lat < c.latMin || lat > c.latMax) continue;
    if (c.lonMin <= c.lonMax ? (lon >= c.lonMin && lon <= c.lonMax) : (lon >= c.lonMin || lon <= c.lonMax)) return c.name;
  }
  return Math.abs(lat) < 22 ? "Tropical Surface Drift" : Math.abs(lat) > 64 ? "Polar Gyre Drift" : "Open Ocean Surface Flow";
}
function identifyNinoZone(lat, lon) {
  for (let i = 0; i < NINO_ZONES.length; i++) {
    const z = NINO_ZONES[i];
    if (lat < z.latMin || lat > z.latMax) continue;
    if (z.lonMin <= z.lonMax ? (lon >= z.lonMin && lon <= z.lonMax) : (lon >= z.lonMin || lon <= z.lonMax)) return z.name;
  }
  return null;
}
function formatSourceBadge(man) {
  if (!man) return "Global 0.5° Ocean Grid";
  const raw = String(man.source || man.shortSource || "");
  if (/BLENDEDNRT/i.test(raw)) return "NOAA STAR Blended NRT";
  if (/hycom/i.test(raw)) return "HYCOM Global 1/12°";
  if (/cmems|open-meteo/i.test(raw)) return "Copernicus CMEMS 1/12°";
  return man.shortSource || "Global Ocean Grid";
}
function buildSparklineSvg(history, strokeHex) {
  if (!Array.isArray(history) || history.length < 2) return "";
  const w = 132, h = 24, pad = 3;
  const vals = history.map((d) => Number(d.anomC || 0));
  const minV = Math.min(-1.0, ...vals), maxV = Math.max(1.0, ...vals), span = Math.max(0.5, maxV - minV);
  const yOf = (v) => pad + (1.0 - (v - minV) / span) * (h - pad * 2);
  const pts = vals.map((v, i) => `${(pad + (i / (vals.length - 1)) * (w - pad * 2)).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block;"><line x1="${pad}" y1="${yOf(0).toFixed(1)}" x2="${w-pad}" y2="${yOf(0).toFixed(1)}" stroke="rgba(148,163,184,0.35)" stroke-dasharray="2,2" stroke-width="1"/><polyline fill="none" stroke="${strokeHex}" stroke-width="1.8" points="${pts}" style="filter:drop-shadow(0 0 3px ${strokeHex});"/></svg>`;
}

export function initOceanCurrentsEngine(api) {
  const { THREE, globeGroup, camera, R_BASE_GLOBE, latLonToVector3, vector3ToLatLon, getCameraState, getLunarCameraState, getBaseMapStyle, getTooltipEl, getHoveredStation, flyToLatLonAlt } = api;

  const NUM_PARTICLES = 27000, TRAIL_SEGS = 8, TRAIL_PTS = TRAIL_SEGS + 1;
  const VERTS_PER_PARTICLE = TRAIL_SEGS * 2, TOTAL_VERTS = NUM_PARTICLES * VERTS_PER_PARTICLE;
  const FLOW_MODES = [
    { key: "FLOW_FIELD", label: "6× Flow + Sheen", showField: true,  opacity: 0.90 },
    { key: "FLOW_ONLY",  label: "6× Neon Flow",    showField: false, opacity: 0.95 },
    { key: "ULTRA_GLOW", label: "6× High Glow",    showField: true,  opacity: 1.00 }
  ];

  const st = {
    rev: "11.9", enabled: false, loaded: false, loading: false, patching: false, modeIdx: 0,
    W: 720, H: 360, uGrid: null, vGrid: null, mGrid: null, oceanCellIndices: null, manifest: null,
    sstEnabled: false, sstMode: "TEMP", sstLoaded: false, sstLoading: false,
    sstW: 720, sstH: 360, sstGrid: null, anomGrid: null, sstMask: null, sstManifest: null,
    ensoEnabled: false, ensoLoaded: false, ensoLoading: false, ensoData: null,
    oceanGroup: new THREE.Group(), sstTex: null, sstMat: null, sstMesh: null,
    fieldTex: null, fieldMat: null, fieldMesh: null, lineMat: null, lineMesh: null,
    ninoBoxMesh: null, ninoBoxMat: null, rafId: null, lastFrameMs: 0, lastHoverSampleMs: 0, hoverActive: false,
    pLat: new Float32Array(NUM_PARTICLES), pLon: new Float32Array(NUM_PARTICLES),
    pAge: new Float32Array(NUM_PARTICLES), pMaxAge: new Float32Array(NUM_PARTICLES), pSpd: new Float32Array(NUM_PARTICLES),
    tX: new Float32Array(NUM_PARTICLES * TRAIL_PTS), tY: new Float32Array(NUM_PARTICLES * TRAIL_PTS),
    tZ: new Float32Array(NUM_PARTICLES * TRAIL_PTS), tSpd: new Float32Array(NUM_PARTICLES * TRAIL_PTS),
    posBuf: new Float32Array(TOTAL_VERTS * 3), spdBuf: new Float32Array(TOTAL_VERTS), fadeBuf: new Float32Array(TOTAL_VERTS)
  };
  st.oceanGroup.name = "GlobalOceanCurrentsAndSSTGroup";
  st.oceanGroup.visible = false;
  globeGroup.add(st.oceanGroup);
  window.__OCEAN_CURRENTS_STATE = st;

  const _tmpVec = new THREE.Vector3(), _rayOrigin = new THREE.Vector3(), _rayDir = new THREE.Vector3(), _rayHit = new THREE.Vector3(), _ndcVec = new THREE.Vector3();
  const _uvOut = { u: 0, v: 0, m: 0, spd: 0 }, _sstOut = { tempC: 0, anomC: 0, m: 0 };

  function sampleUV(lat, lon) {
    if (!st.uGrid) { _uvOut.u = _uvOut.v = _uvOut.m = _uvOut.spd = 0; return _uvOut; }
    const W = st.W, H = st.H;
    let l = lon; if (l < -180) l += 360; else if (l >= 180) l -= 360;
    const cl = lat < -88 ? -88 : (lat > 88 ? 88 : lat);
    const fx = ((l + 180) / 360) * W, fy = ((cl + 90) / 180) * (H - 1);
    const x0 = Math.floor(fx) % W, x1 = (x0 + 1) % W, y0 = Math.max(0, Math.min(H - 1, Math.floor(fy))), y1 = Math.max(0, Math.min(H - 1, y0 + 1));
    const tx = fx - Math.floor(fx), ty = fy - y0;
    const w00 = (1-tx)*(1-ty), w10 = tx*(1-ty), w01 = (1-tx)*ty, w11 = tx*ty;
    const i00 = y0*W+x0, i10 = y0*W+x1, i01 = y1*W+x0, i11 = y1*W+x1;
    const m = st.mGrid[i00]*w00 + st.mGrid[i10]*w10 + st.mGrid[i01]*w01 + st.mGrid[i11]*w11;
    if (m < 0.25) { _uvOut.u = _uvOut.v = _uvOut.spd = 0; _uvOut.m = m; return _uvOut; }
    const invM = 1 / m;
    _uvOut.u = (st.uGrid[i00]*w00 + st.uGrid[i10]*w10 + st.uGrid[i01]*w01 + st.uGrid[i11]*w11) * invM;
    _uvOut.v = (st.vGrid[i00]*w00 + st.vGrid[i10]*w10 + st.vGrid[i01]*w01 + st.vGrid[i11]*w11) * invM;
    _uvOut.m = m; _uvOut.spd = Math.hypot(_uvOut.u, _uvOut.v);
    return _uvOut;
  }

  function sampleSST(lat, lon) {
    if (!st.sstGrid) { _sstOut.tempC = _sstOut.anomC = _sstOut.m = 0; return _sstOut; }
    const W = st.sstW, H = st.sstH;
    let l = lon; if (l < -180) l += 360; else if (l >= 180) l -= 360;
    const cl = lat < -88 ? -88 : (lat > 88 ? 88 : lat);
    const fx = ((l + 180) / 360) * W, fy = ((cl + 90) / 180) * (H - 1);
    const x0 = Math.floor(fx) % W, x1 = (x0 + 1) % W, y0 = Math.max(0, Math.min(H - 1, Math.floor(fy))), y1 = Math.max(0, Math.min(H - 1, y0 + 1));
    const tx = fx - Math.floor(fx), ty = fy - y0;
    const w00 = (1-tx)*(1-ty), w10 = tx*(1-ty), w01 = (1-tx)*ty, w11 = tx*ty;
    const i00 = y0*W+x0, i10 = y0*W+x1, i01 = y1*W+x0, i11 = y1*W+x1;
    const m = st.sstMask[i00]*w00 + st.sstMask[i10]*w10 + st.sstMask[i01]*w01 + st.sstMask[i11]*w11;
    if (m < 0.25) { _sstOut.tempC = _sstOut.anomC = 0; _sstOut.m = m; return _sstOut; }
    const invM = 1 / m;
    _sstOut.tempC = (st.sstGrid[i00]*w00 + st.sstGrid[i10]*w10 + st.sstGrid[i01]*w01 + st.sstGrid[i11]*w11) * invM;
    _sstOut.anomC = (st.anomGrid[i00]*w00 + st.anomGrid[i10]*w10 + st.anomGrid[i01]*w01 + st.anomGrid[i11]*w11) * invM;
    _sstOut.m = m;
    return _sstOut;
  }

  function rebuildVelocityDataTexture() {
    const W = st.W, H = st.H, rgba = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      const p = i * 4;
      if (st.mGrid[i] < 0.5) { rgba[p] = 128; rgba[p+1] = 128; rgba[p+2] = 0; rgba[p+3] = 0; continue; }
      const u = st.uGrid[i], v = st.vGrid[i], spd = Math.hypot(u, v);
      rgba[p] = Math.max(0, Math.min(255, Math.round((u/2.4*0.5+0.5)*255)));
      rgba[p+1] = Math.max(0, Math.min(255, Math.round((v/2.4*0.5+0.5)*255)));
      rgba[p+2] = Math.max(0, Math.min(255, Math.round(Math.min(1, spd/1.65)*255)));
      rgba[p+3] = 255;
    }
    if (!st.fieldTex) {
      st.fieldTex = new THREE.DataTexture(rgba, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
      st.fieldTex.wrapS = THREE.RepeatWrapping; st.fieldTex.wrapT = THREE.ClampToEdgeWrapping;
      st.fieldTex.minFilter = THREE.LinearFilter; st.fieldTex.magFilter = THREE.LinearFilter;
      st.fieldTex.flipY = false; st.fieldTex.needsUpdate = true;
    } else { st.fieldTex.image.data.set(rgba); st.fieldTex.needsUpdate = true; }
  }

  function rebuildSstDataTexture() {
    const W = st.sstW, H = st.sstH, rgba = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      const p = i * 4;
      if (st.sstMask[i] < 0.5) { rgba[p] = 0; rgba[p+1] = 128; rgba[p+2] = 0; rgba[p+3] = 0; continue; }
      rgba[p] = Math.round(Math.max(0, Math.min(1, (st.sstGrid[i] + 2.0) / 35.0)) * 255);
      rgba[p+1] = Math.round(Math.max(0, Math.min(1, (st.anomGrid[i] + 4.0) / 8.0)) * 255);
      rgba[p+2] = 255; rgba[p+3] = 255;
    }
    if (!st.sstTex) {
      st.sstTex = new THREE.DataTexture(rgba, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
      st.sstTex.wrapS = THREE.RepeatWrapping; st.sstTex.wrapT = THREE.ClampToEdgeWrapping;
      st.sstTex.minFilter = THREE.LinearFilter; st.sstTex.magFilter = THREE.LinearFilter;
      st.sstTex.flipY = false; st.sstTex.needsUpdate = true;
    } else { st.sstTex.image.data.set(rgba); st.sstTex.needsUpdate = true; }
  }

  function ensureCurrents3DMeshes() {
    rebuildVelocityDataTexture();
    if (!st.fieldMesh) {
      st.fieldMat = new THREE.ShaderMaterial({
        uniforms: { uFieldMap: { value: st.fieldTex }, uOpacity: { value: 0.36 }, uLightBasemap: { value: 0.0 } },
        vertexShader: `varying vec2 vUv; varying vec3 vWorldPos; varying vec3 vWorldNormal; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vWorldPos=wp.xyz; vWorldNormal=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
        fragmentShader: `
          uniform sampler2D uFieldMap; uniform float uOpacity; uniform float uLightBasemap;
          varying vec2 vUv; varying vec3 vWorldPos; varying vec3 vWorldNormal;
          vec3 rampD(float s){ vec3 c0=vec3(0.02,0.34,0.62),c1=vec3(0.0,0.84,0.96),c2=vec3(0.16,0.96,0.72),c3=vec3(0.99,0.88,0.24),c4=vec3(1.0,0.24,0.44); return s<0.25?mix(c0,c1,s/0.25):s<0.5?mix(c1,c2,(s-0.25)/0.25):s<0.75?mix(c2,c3,(s-0.5)/0.25):mix(c3,c4,clamp((s-0.75)/0.25,0.0,1.0)); }
          vec3 rampL(float s){ vec3 c0=vec3(0.02,0.35,0.66),c1=vec3(0.02,0.56,0.64),c2=vec3(0.05,0.64,0.42),c3=vec3(0.86,0.48,0.04),c4=vec3(0.84,0.12,0.24); return s<0.25?mix(c0,c1,s/0.25):s<0.5?mix(c1,c2,(s-0.25)/0.25):s<0.75?mix(c2,c3,(s-0.5)/0.25):mix(c3,c4,clamp((s-0.75)/0.25,0.0,1.0)); }
          void main(){
            float ndotv = dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos));
            if (ndotv <= 0.015) discard;
            vec4 samp = texture2D(uFieldMap, vUv); if (samp.a < 0.45) discard;
            float alpha = smoothstep(0.08, 0.70, samp.b) * uOpacity * samp.a * smoothstep(0.015, 0.18, ndotv);
            if (alpha < 0.01) discard;
            gl_FragColor = vec4(mix(rampD(samp.b), rampL(samp.b), uLightBasemap), alpha);
          }`,
        transparent: true,
        depthTest: true,
        depthFunc: THREE.LessEqualDepth,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        side: THREE.FrontSide
      });
      // 320x224 tessellation (max chord sagitta ~0.0073) + radial lift keeps all
      // flat triangle interiors strictly above Z:3..Z:19 slippy tiles (R_BASE_GLOBE..+0.003).
      st.fieldMesh = new THREE.Mesh(new THREE.SphereGeometry(R_BASE_GLOBE, 320, 224), st.fieldMat);
      st.fieldMesh.scale.setScalar((R_BASE_GLOBE + 0.044) / R_BASE_GLOBE);
      st.fieldMesh.renderOrder = 46; st.fieldMesh.visible = false; st.oceanGroup.add(st.fieldMesh);
    }
    if (!st.lineMesh) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(st.posBuf, 3));
      geo.setAttribute("aSpeed", new THREE.BufferAttribute(st.spdBuf, 1));
      geo.setAttribute("aFade", new THREE.BufferAttribute(st.fadeBuf, 1));
      st.lineMat = new THREE.ShaderMaterial({
        uniforms: { uLightBasemap: { value: 0.0 }, uOpacity: { value: 0.86 } },
        vertexShader: `attribute float aSpeed; attribute float aFade; varying float vSpeed; varying float vFade; varying vec3 vWorldPos; varying vec3 vWorldNormal; void main(){ vSpeed=aSpeed; vFade=aFade; vec4 wp=modelMatrix*vec4(position,1.0); vWorldPos=wp.xyz; vWorldNormal=normalize(wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`,
        fragmentShader: `
          uniform float uLightBasemap; uniform float uOpacity;
          varying float vSpeed; varying float vFade; varying vec3 vWorldPos; varying vec3 vWorldNormal;
          vec3 colD(float s){ vec3 c0=vec3(0.06,0.82,1.0),c1=vec3(0.10,0.98,0.80),c2=vec3(1.0,0.89,0.24),c3=vec3(1.0,0.24,0.46); return s<0.33?mix(c0,c1,s/0.33):s<0.68?mix(c1,c2,(s-0.33)/0.35):mix(c2,c3,clamp((s-0.68)/0.32,0.0,1.0)); }
          vec3 colL(float s){ vec3 c0=vec3(0.01,0.38,0.76),c1=vec3(0.02,0.56,0.58),c2=vec3(0.86,0.42,0.02),c3=vec3(0.86,0.08,0.22); return s<0.33?mix(c0,c1,s/0.33):s<0.68?mix(c1,c2,(s-0.33)/0.35):mix(c2,c3,clamp((s-0.68)/0.32,0.0,1.0)); }
          void main(){
            if (vFade <= 0.01) discard;
            float ndotv = dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos));
            if (ndotv <= 0.02) discard;
            float sNorm = clamp(vSpeed / 1.45, 0.0, 1.0);
            vec3 col = mix(colD(sNorm), colL(sNorm), uLightBasemap);
            col = mix(col, mix(vec3(1.0), vec3(0.04,0.10,0.20), uLightBasemap*0.45), smoothstep(0.76,1.0,vFade)*0.48);
            float alpha = vFade * (0.28 + 0.72 * smoothstep(0.02, 0.56, sNorm)) * uOpacity * smoothstep(0.02, 0.16, ndotv);
            gl_FragColor = vec4(col, alpha);
          }`,
        transparent: true,
        depthTest: true,
        depthFunc: THREE.LessEqualDepth,
        depthWrite: false
      });
      st.lineMesh = new THREE.LineSegments(geo, st.lineMat);
      st.lineMesh.scale.setScalar((R_BASE_GLOBE + 0.056) / R_BASE_GLOBE);
      st.lineMesh.renderOrder = 52; st.lineMesh.frustumCulled = false; st.lineMesh.visible = false; st.oceanGroup.add(st.lineMesh);
    }
  }

  function ensureSst3DMesh() {
    rebuildSstDataTexture();
    if (!st.sstMesh) {
      st.sstMat = new THREE.ShaderMaterial({
        uniforms: { uSstMap: { value: st.sstTex }, uMode: { value: 0.0 }, uOpacity: { value: 0.62 }, uLightBasemap: { value: 0.0 } },
        vertexShader: `varying vec2 vUv; varying vec3 vWorldPos; varying vec3 vWorldNormal; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vWorldPos=wp.xyz; vWorldNormal=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
        fragmentShader: `
          uniform sampler2D uSstMap; uniform float uMode; uniform float uOpacity; uniform float uLightBasemap;
          varying vec2 vUv; varying vec3 vWorldPos; varying vec3 vWorldNormal;
          vec3 sstPal(float t){ vec3 c0=vec3(0.22,0.14,0.86),c1=vec3(0.04,0.50,0.98),c2=vec3(0.0,0.88,0.96),c3=vec3(0.12,0.94,0.58),c4=vec3(0.99,0.84,0.16),c5=vec3(1.0,0.22,0.44); return t<0.20?mix(c0,c1,t/0.20):t<0.42?mix(c1,c2,(t-0.20)/0.22):t<0.62?mix(c2,c3,(t-0.42)/0.20):t<0.82?mix(c3,c4,(t-0.62)/0.20):mix(c4,c5,clamp((t-0.82)/0.18,0.0,1.0)); }
          vec3 anomPal(float a){ float m=clamp(abs(a)/3.2,0.0,1.0); return a<0.0?mix(vec3(0.06,0.78,1.0),vec3(0.28,0.34,1.0),m):(m<0.5?mix(vec3(1.0,0.84,22.0/100.0),vec3(1.0,0.40,0.16),m/0.5):mix(vec3(1.0,0.40,0.16),vec3(1.0,0.12,0.48),(m-0.5)/0.5)); }
          void main(){
            float ndotv = dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos));
            if (ndotv <= 0.015) discard;
            vec4 samp = texture2D(uSstMap, vUv); if (samp.a < 0.45) discard;
            float limb = smoothstep(0.015, 0.20, ndotv);
            vec3 col; float alpha;
            if (uMode < 0.5) { col = mix(sstPal(samp.r), sstPal(samp.r)*0.86, uLightBasemap*0.65); alpha = uOpacity * limb; }
            else { float aS = (samp.g - 0.5) * 8.0; if (abs(aS) < 0.30) discard; col = anomPal(aS); alpha = smoothstep(0.30, 2.20, abs(aS)) * (uOpacity + 0.16) * limb; }
            if (alpha < 0.015) discard;
            gl_FragColor = vec4(col, alpha);
          }`,
        transparent: true,
        depthTest: true,
        depthFunc: THREE.LessEqualDepth,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
        side: THREE.FrontSide
      });
      st.sstMesh = new THREE.Mesh(new THREE.SphereGeometry(R_BASE_GLOBE, 320, 224), st.sstMat);
      st.sstMesh.scale.setScalar((R_BASE_GLOBE + 0.036) / R_BASE_GLOBE);
      st.sstMesh.renderOrder = 45; st.sstMesh.visible = false; st.oceanGroup.add(st.sstMesh);
    }
  }

  (function ensureNinoBox() {
    const pts = [], r = R_BASE_GLOBE + 0.08;
    const edge = (a0, o0, a1, o1, n) => { for (let i = 0; i < n; i++) { const f = i/n, v = new THREE.Vector3(); latLonToVector3(a0+(a1-a0)*f, o0+(o1-o0)*f, r, v); pts.push(v); } };
    edge(5,-170,5,-120,24); edge(5,-120,-5,-120,8); edge(-5,-120,-5,-170,24); edge(-5,-170,5,-170,8);
    st.ninoBoxMat = new THREE.LineBasicMaterial({ color: 0xff3b6b, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false });
    st.ninoBoxMesh = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), st.ninoBoxMat);
    st.ninoBoxMesh.renderOrder = 53; st.ninoBoxMesh.visible = false; st.oceanGroup.add(st.ninoBoxMesh);
  })();

  function getViewportBounds() {
    const cs = typeof getCameraState === "function" ? getCameraState() : null;
    if (!cs) return null;
    const alt = Math.exp(cs.logAlt || 0);
    if (alt >= 55.0) return null;
    const latSpan = Math.min(72.0, Math.max(1.2, alt * 1.45));
    const cosLat = Math.max(0.22, Math.cos((cs.lat || 0) * DEG2RAD));
    return { latMin: Math.max(-78, cs.lat - latSpan), latMax: Math.min(78, cs.lat + latSpan), lonCenter: cs.lon || 0, lonHalf: Math.min(160, latSpan * 1.65 / cosLat) };
  }

  function spawnParticle(idx, vp) {
    let lat = 0, lon = 0, ok = false;
    if (vp && idx >= Math.floor(NUM_PARTICLES * 0.58)) {
      for (let t = 0; t < 6; t++) {
        const cLat = vp.latMin + Math.random() * (vp.latMax - vp.latMin);
        let cLon = vp.lonCenter + (Math.random() * 2 - 1) * vp.lonHalf;
        if (cLon < -180) cLon += 360; if (cLon >= 180) cLon -= 360;
        const s = sampleUV(cLat, cLon);
        if (s.m > 0.5 && s.spd > 0.015) { lat = cLat; lon = cLon; ok = true; break; }
      }
    }
    if (!ok && st.oceanCellIndices && st.oceanCellIndices.length > 0) {
      for (let t = 0; t < 3; t++) {
        const cell = st.oceanCellIndices[(Math.random() * st.oceanCellIndices.length) | 0];
        const r = (cell / st.W) | 0, c = cell - r * st.W;
        lat = -90 + ((r + Math.random()) / (st.H - 1)) * 180;
        lon = -180 + ((c + Math.random()) / st.W) * 360;
        if (sampleUV(lat, lon).spd > 0.22 || t === 2) break;
      }
    }
    st.pLat[idx] = lat; st.pLon[idx] = lon; st.pAge[idx] = 0; st.pMaxAge[idx] = 44 + Math.random() * 72;
    const s0 = sampleUV(lat, lon); st.pSpd[idx] = s0.spd;
    latLonToVector3(lat, lon, R_BASE_GLOBE, _tmpVec);
    const base = idx * TRAIL_PTS;
    for (let k = 0; k < TRAIL_PTS; k++) { st.tX[base+k] = _tmpVec.x; st.tY[base+k] = _tmpVec.y; st.tZ[base+k] = _tmpVec.z; st.tSpd[base+k] = s0.spd; }
  }

  function seedAllParticles() {
    const vp = getViewportBounds();
    for (let i = 0; i < NUM_PARTICLES; i++) { spawnParticle(i, vp); st.pAge[i] = Math.random() * st.pMaxAge[i]; }
  }

  function stepParticles(dtSec) {
    const cs = typeof getCameraState === "function" ? getCameraState() : null;
    const alt = cs ? Math.exp(cs.logAlt || 0) : 200.0;
    const vp = getViewportBounds();
    const degPerMs = Math.min(0.40, Math.max(0.011, alt * 0.0044)) * Math.min(0.05, dtSec) * 28.0;
    const posBuf = st.posBuf, spdBuf = st.spdBuf, fadeBuf = st.fadeBuf;
    const tX = st.tX, tY = st.tY, tZ = st.tZ, tSpd = st.tSpd, invSegs = 1.0 / TRAIL_SEGS;

    for (let i = 0; i < NUM_PARTICLES; i++) {
      const age = st.pAge[i] + 1.0; st.pAge[i] = age;
      let lat = st.pLat[i], lon = st.pLon[i];
      const s1 = sampleUV(lat, lon);
      if (age >= st.pMaxAge[i] || s1.m < 0.35 || s1.spd < 0.008) {
        spawnParticle(i, vp);
      } else {
        const cosL1 = Math.max(0.18, Math.cos(lat * DEG2RAD));
        const midLat = Math.max(-84, Math.min(84, lat + s1.v * degPerMs * 0.5));
        let midLon = lon + (s1.u * degPerMs * 0.5) / cosL1;
        if (midLon < -180) midLon += 360; else if (midLon >= 180) midLon -= 360;
        const s2 = sampleUV(midLat, midLon);
        if (s2.m < 0.35 || s2.spd < 0.008) {
          spawnParticle(i, vp);
        } else {
          const cosL2 = Math.max(0.18, Math.cos(midLat * DEG2RAD));
          lat = Math.max(-84, Math.min(84, lat + s2.v * degPerMs));
          lon += (s2.u * degPerMs) / cosL2;
          if (lon < -180) lon += 360; else if (lon >= 180) lon -= 360;
          st.pLat[i] = lat; st.pLon[i] = lon; st.pSpd[i] = s2.spd;
          latLonToVector3(lat, lon, R_BASE_GLOBE, _tmpVec);
          const base = i * TRAIL_PTS;
          for (let k = TRAIL_SEGS; k >= 1; k--) {
            tX[base+k] = tX[base+k-1]; tY[base+k] = tY[base+k-1]; tZ[base+k] = tZ[base+k-1]; tSpd[base+k] = tSpd[base+k-1];
          }
          tX[base] = _tmpVec.x; tY[base] = _tmpVec.y; tZ[base] = _tmpVec.z; tSpd[base] = s2.spd;
        }
      }
      const lr = st.pAge[i] / st.pMaxAge[i];
      const la = lr < 0.12 ? lr/0.12 : lr > 0.85 ? (1-lr)/0.15 : 1.0;
      const base = i * TRAIL_PTS; let vOff = i * VERTS_PER_PARTICLE;
      for (let k = 0; k < TRAIL_SEGS; k++) {
        const i0 = base + k, i1 = i0 + 1;
        const x0 = tX[i0], y0 = tY[i0], z0 = tZ[i0], x1 = tX[i1], y1 = tY[i1], z1 = tZ[i1];
        const dx = x0-x1, dy = y0-y1, dz = z0-z1;
        if (dx*dx + dy*dy + dz*dz > 400.0) { fadeBuf[vOff] = 0; fadeBuf[vOff+1] = 0; vOff += 2; continue; }
        const p0 = vOff * 3;
        posBuf[p0]=x0; posBuf[p0+1]=y0; posBuf[p0+2]=z0; posBuf[p0+3]=x1; posBuf[p0+4]=y1; posBuf[p0+5]=z1;
        spdBuf[vOff] = tSpd[i0]; spdBuf[vOff+1] = tSpd[i1];
        fadeBuf[vOff] = (1 - k*invSegs)*la; fadeBuf[vOff+1] = (1 - (k+1)*invSegs)*la;
        vOff += 2;
      }
    }
    if (st.lineMesh) {
      const geo = st.lineMesh.geometry;
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aSpeed.needsUpdate = true;
      geo.attributes.aFade.needsUpdate = true;
      syncShaderUniforms();
    }
  }

  function syncShaderUniforms() {
    const style = typeof getBaseMapStyle === "function" ? getBaseMapStyle() : "sat";
    const isLight = (style === "osm" || style === "topo" || style === "usgs") ? 1.0 : 0.0;
    const mode = FLOW_MODES[st.modeIdx] || FLOW_MODES[0];
    const cs = typeof getCameraState === "function" ? getCameraState() : null;
    const alt = cs ? Math.exp(cs.logAlt || 0) : 200.0;

    // Keep shells strictly above Z:3..Z:19 slippy tiles (+0.003) + 320x224 chord sagitta (~0.0073),
    // while staying safely below camera.near (alt * 0.85) at ultra-low street zoom.
    const maxSafeLift = Math.max(0.004, alt * 0.55);
    const lowAltFade = alt < 0.020 ? 0.0 : alt < 0.055 ? (alt - 0.020) / 0.035 : 1.0;
    const sstLift   = Math.min(maxSafeLift * 0.72, Math.min(0.036, Math.max(0.016, alt * 0.16)));
    const fieldLift = Math.min(maxSafeLift * 0.85, Math.min(0.044, Math.max(0.019, alt * 0.19)));
    const lineLift  = Math.min(maxSafeLift,        Math.min(0.056, Math.max(0.023, alt * 0.24)));

    if (st.sstMesh)   st.sstMesh.scale.setScalar((R_BASE_GLOBE + sstLift) / R_BASE_GLOBE);
    if (st.fieldMesh) st.fieldMesh.scale.setScalar((R_BASE_GLOBE + fieldLift) / R_BASE_GLOBE);
    if (st.lineMesh)  st.lineMesh.scale.setScalar((R_BASE_GLOBE + lineLift) / R_BASE_GLOBE);

    if (st.lineMat) {
      st.lineMat.uniforms.uLightBasemap.value = isLight;
      st.lineMat.uniforms.uOpacity.value = (st.sstEnabled ? Math.min(1, mode.opacity + 0.10) : mode.opacity) * lowAltFade;
    }
    if (st.fieldMat) {
      st.fieldMat.uniforms.uLightBasemap.value = isLight;
      st.fieldMat.uniforms.uOpacity.value = (st.sstEnabled ? 0.16 : (isLight > 0.5 ? 0.30 : 0.36)) * lowAltFade;
    }
    if (st.sstMat) {
      st.sstMat.uniforms.uLightBasemap.value = isLight;
      st.sstMat.uniforms.uMode.value = st.sstMode === "ANOM" ? 1.0 : 0.0;
      st.sstMat.uniforms.uOpacity.value = (isLight > 0.5 ? 0.58 : 0.62) * lowAltFade;
    }
  }

  async function loadCurrentsGrid(force = false) {
    if (st.loading || (!force && st.loaded)) return;
    st.loading = true; updatePillSource("Loading 3× ocean currents...");
    try {
      const [br, mr] = await Promise.all([fetch("./assets/ocean/ocean_currents_grid.bin", { cache: "no-store" }), fetch("./assets/ocean/manifest.json", { cache: "no-store" }).catch(() => null)]);
      if (!br.ok) throw new Error(`HTTP ${br.status}`);
      const ab = await br.arrayBuffer(), hdr = new Uint32Array(ab, 0, 4);
      if (hdr[0] !== 0x4F434E31) throw new Error("Invalid OCN1 header");
      const W = hdr[1], H = hdr[2], scale = hdr[3] || 1000, body = new Int16Array(ab, 16);
      st.W = W; st.H = H; st.uGrid = new Float32Array(W*H); st.vGrid = new Float32Array(W*H); st.mGrid = new Float32Array(W*H);
      const oc = [];
      for (let i = 0; i < W*H; i++) {
        const b = i*3, m = body[b+2] > 500 ? 1.0 : 0.0; st.mGrid[i] = m;
        if (m > 0.5) {
          let u = body[b]/scale, v = body[b+1]/scale, spd = Math.hypot(u, v);
          if (spd > MAX_PHYS_SPEED_MS) { const k = MAX_PHYS_SPEED_MS/spd; u *= k; v *= k; }
          st.uGrid[i] = u; st.vGrid[i] = v; oc.push(i);
        }
      }
      st.oceanCellIndices = new Int32Array(oc);
      if (mr && mr.ok) st.manifest = await mr.json();
      ensureCurrents3DMeshes(); seedAllParticles(); st.loaded = true; refreshPillLegend();
      console.log(`[OCEAN REV 11.9] Loaded 3x currents (${NUM_PARTICLES.toLocaleString()} neon streamlines, ${oc.length.toLocaleString()} ocean cells, source="${formatSourceBadge(st.manifest)}")`);
    } catch (err) { console.error("[OCEAN REV 11.9] Currents load error:", err); updatePillSource("Run scripts/fetch_ocean_currents.py"); }
    finally { st.loading = false; }
  }

  async function loadSstGrid(force = false) {
    if (st.sstLoading || (!force && st.sstLoaded)) return;
    st.sstLoading = true; updatePillSource("Loading live SST grid...");
    try {
      const [br, mr] = await Promise.all([fetch("./assets/ocean/ocean_sst_grid.bin", { cache: "no-store" }), fetch("./assets/ocean/sst_manifest.json", { cache: "no-store" }).catch(() => null)]);
      if (!br.ok) throw new Error(`HTTP ${br.status}`);
      const ab = await br.arrayBuffer(), hdr = new Uint32Array(ab, 0, 4);
      if (hdr[0] !== 0x53535431) throw new Error("Invalid SST1 header");
      const W = hdr[1], H = hdr[2], scale = hdr[3] || 100, body = new Int16Array(ab, 16);
      st.sstW = W; st.sstH = H; st.sstGrid = new Float32Array(W*H); st.anomGrid = new Float32Array(W*H); st.sstMask = new Float32Array(W*H);
      let oc = 0;
      for (let i = 0; i < W*H; i++) {
        const b = i*3, m = body[b+2] > 500 ? 1.0 : 0.0; st.sstMask[i] = m;
        if (m > 0.5) { st.sstGrid[i] = body[b]/scale; st.anomGrid[i] = body[b+1]/scale; oc++; }
      }
      if (mr && mr.ok) st.sstManifest = await mr.json();
      ensureSst3DMesh(); if (force) rebuildSstDataTexture(); st.sstLoaded = true; refreshPillLegend();
      console.log(`[OCEAN REV 11.9] Loaded Live SST (${W}x${H}, ${oc.toLocaleString()} ocean cells, source="${st.sstManifest?.shortSource || "NOAA SST"}")`);
    } catch (err) { console.error("[OCEAN REV 11.9] SST load error:", err); updatePillSource("SST data not fetched yet"); }
    finally { st.sstLoading = false; }
  }

  async function loadEnsoStatus(force = false) {
    if (st.ensoLoading || (!force && st.ensoLoaded)) return;
    st.ensoLoading = true;
    try {
      const r = await fetch("./assets/ocean/enso_status.json", { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      st.ensoData = await r.json(); st.ensoLoaded = true;
      renderEnsoStatusCard(); syncEnsoHudButton();
      console.log(`[OCEAN REV 11.9] ENSO Status loaded: ${st.ensoData.phaseLabel} (${st.ensoData.strength}) | Niño3.4=${st.ensoData.nino34?.anomC ?? st.ensoData.gridNino34?.anomC}°C`);
    } catch (err) { console.warn("[OCEAN REV 11.9] ENSO JSON not found yet:", err); }
    finally { st.ensoLoading = false; }
  }

  async function fetchLiveRegionalPatch() {
    if (!st.loaded || st.patching) return;
    const cs = typeof getCameraState === "function" ? getCameraState() : null;
    if (!cs) return;
    st.patching = true;
    const btn = document.getElementById("btn-ocean-live-patch"); if (btn) btn.textContent = "⏳ Syncing...";
    try {
      const alt = Math.exp(cs.logAlt || 0), hs = Math.min(18, Math.max(2.5, alt * 0.65)), N = 10;
      const latMin = Math.max(-78, cs.lat - hs), latMax = Math.min(78, cs.lat + hs), lonHalf = Math.min(28, hs * 1.4 / Math.max(0.25, Math.cos(cs.lat * DEG2RAD)));
      const qLats = [], qLons = [];
      for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
        let lo = cs.lon - lonHalf + (ix / (N - 1)) * lonHalf * 2; if (lo < -180) lo += 360; if (lo >= 180) lo -= 360;
        qLats.push((latMin + (iy / (N - 1)) * (latMax - latMin)).toFixed(2)); qLons.push(lo.toFixed(2));
      }
      const resp = await fetch(`https://marine-api.open-meteo.com/v1/marine?latitude=${qLats.join(",")}&longitude=${qLons.join(",")}&current=ocean_current_velocity,ocean_current_direction,sea_surface_temperature`, { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json(), items = Array.isArray(json) ? json : [json];
      const dLat = (latMax - latMin) / (N - 1), dLon = (lonHalf * 2) / (N - 1);
      let uvCnt = 0, sCnt = 0, stamp = "";
      for (let k = 0; k < items.length; k++) {
        const cur = items[k]?.current; if (!cur) continue;
        if (!stamp && cur.time) stamp = String(cur.time).replace("T", " ");
        const hasUV = cur.ocean_current_velocity != null && cur.ocean_current_direction != null;
        let uV = 0, vV = 0;
        if (hasUV) {
          const unit = String(items[k]?.current_units?.ocean_current_velocity || "km/h").toLowerCase();
          const spd = Math.min(MAX_PHYS_SPEED_MS, unit.includes("km") ? cur.ocean_current_velocity / 3.6 : cur.ocean_current_velocity);
          uV = spd * Math.sin(cur.ocean_current_direction * DEG2RAD); vV = spd * Math.cos(cur.ocean_current_direction * DEG2RAD);
        }
        const hasS = st.sstLoaded && cur.sea_surface_temperature != null, sV = hasS ? Number(cur.sea_surface_temperature) : 0;
        const rRad = Math.max(1, Math.ceil(dLat * 0.55 / (180 / st.H))), cRad = Math.max(1, Math.ceil(dLon * 0.55 / (360 / st.W)));
        const cr = Math.round(((parseFloat(qLats[k]) + 90) / 180) * (st.H - 1)), cc = Math.round(((parseFloat(qLons[k]) + 180) / 360) * st.W) % st.W;
        for (let dr = -rRad; dr <= rRad; dr++) {
          const rr = cr + dr; if (rr < 0 || rr >= st.H) continue;
          for (let dc = -cRad; dc <= cRad; dc++) {
            const idx = rr * st.W + ((cc + dc + st.W) % st.W);
            const w = Math.exp(-0.5 * ((dr*dr)/(rRad*rRad+0.5) + (dc*dc)/(cRad*cRad+0.5)));
            if (hasUV && st.mGrid[idx] > 0.5) { st.uGrid[idx] = st.uGrid[idx]*(1-w*0.85) + uV*w*0.85; st.vGrid[idx] = st.vGrid[idx]*(1-w*0.85) + vV*w*0.85; uvCnt++; }
            if (hasS && st.sstMask[idx] > 0.5) { const pT = st.sstGrid[idx], nT = pT*(1-w*0.75) + sV*w*0.75; st.anomGrid[idx] += nT - pT; st.sstGrid[idx] = nT; sCnt++; }
          }
        }
      }
      if (uvCnt > 0) rebuildVelocityDataTexture();
      if (sCnt > 0) rebuildSstDataTexture();
      if (uvCnt || sCnt) updatePillSource(`Live Patch • ${stamp || "Now"} (${uvCnt} UV / ${sCnt} SST)`);
    } catch (err) { console.warn("[OCEAN REV 11.9] Regional live patch skipped:", err); }
    finally { st.patching = false; if (btn) btn.textContent = "↻ Live Patch"; }
  }

  let pillEl = document.getElementById("ocean-currents-pill");
  const hudStackEl = document.getElementById("bottom-right-hud-stack");
  if (!pillEl) {
    pillEl = document.createElement("div");
    pillEl.id = "ocean-currents-pill";
    (hudStackEl || document.body).appendChild(pillEl);
  } else if (hudStackEl && pillEl.parentElement !== hudStackEl) {
    hudStackEl.appendChild(pillEl);
  }
  pillEl.innerHTML = `
    <div class="oc-top-row">
      <span style="color:#22d3ee; font-weight:800; text-shadow:0 0 8px rgba(34,211,238,0.6);">🌊 OCEAN SUITE (6×)</span>
      <span id="oc-source-readout" style="color:#cbd5e1; font-size:9px;">Ready</span>
      <div style="display:flex; gap:4px;">
        <button id="btn-ocean-mode" class="zoom-btn-mini" style="width:auto; padding:0 6px; font-size:8.8px; color:#fde047; border-color:#22d3ee;">6× Flow + Sheen</button>
        <button id="btn-sst-mode" class="zoom-btn-mini" style="width:auto; padding:0 6px; font-size:8.8px; color:#fda4af; border-color:#f43f5e;">SST: Temp</button>
        <button id="btn-ocean-live-patch" class="zoom-btn-mini" style="width:auto; padding:0 6px; font-size:8.8px; color:#a7f3d0; border-color:#10b981;">↻ Live Patch</button>
      </div>
    </div>
    <div id="oc-flow-scale-row" class="oc-scale-row"><span style="color:#67e8f9; min-width:34px;">FLOW</span><span style="color:#94a3b8;">0.0</span><div class="oc-gradient-bar"></div><span style="color:#fda4af;">1.6+ m/s (3.1 kt)</span></div>
    <div id="oc-sst-scale-row" class="oc-scale-row" style="display:none; margin-top:3px;"><span id="oc-sst-scale-lbl" style="color:#fda4af; min-width:34px;">SST</span><span id="oc-sst-scale-min" style="color:#93c5fd;">-2°C</span><div id="oc-sst-gradient-bar" class="oc-sst-temp-bar"></div><span id="oc-sst-scale-max" style="color:#fda4af;">32°C (90°F)</span></div>
    <div id="oc-cursor-readout" style="color:#94a3b8; font-size:9.2px; margin-top:4px;">Hover over any ocean for live velocity, SST (°F/°C) &amp; anomaly.</div>
  `;

  let ensoEl = document.getElementById("enso-status-card");
  if (!ensoEl) { ensoEl = document.createElement("div"); ensoEl.id = "enso-status-card"; document.body.appendChild(ensoEl); }

  function updatePillSource(txt) { const el = document.getElementById("oc-source-readout"); if (el) el.textContent = txt; }

  function refreshPillLegend() {
    const parts = [];
    if (st.enabled && st.loaded) parts.push(`${formatSourceBadge(st.manifest)} ${(st.manifest?.datasetTimeUtc||"").slice(0,10)}`.trim());
    if (st.sstEnabled && st.sstLoaded) parts.push(`${st.sstManifest?.shortSource||"NOAA SST"} ${(st.sstManifest?.datasetTimeUtc||"").slice(0,10)}`.trim());
    updatePillSource(parts.join(" • ") || "Ready");
    const fr = document.getElementById("oc-flow-scale-row"), sr = document.getElementById("oc-sst-scale-row"), sb = document.getElementById("oc-sst-gradient-bar");
    const sMin = document.getElementById("oc-sst-scale-min"), sMax = document.getElementById("oc-sst-scale-max"), sLbl = document.getElementById("oc-sst-scale-lbl"), sBtn = document.getElementById("btn-sst-mode");
    if (fr) fr.style.display = st.enabled ? "flex" : "none";
    if (sr) sr.style.display = st.sstEnabled ? "flex" : "none";
    if (sBtn) { sBtn.textContent = st.sstMode === "ANOM" ? "SST: Anomaly" : "SST: Temp"; sBtn.style.borderColor = st.sstMode === "ANOM" ? "#fb923c" : "#f43f5e"; }
    if (sb && sMin && sMax && sLbl) {
      if (st.sstMode === "ANOM") { sLbl.textContent = "ΔSST"; sMin.textContent = "-3.5°C"; sMax.textContent = "+3.5°C"; sb.className = "oc-sst-anom-bar"; }
      else { sLbl.textContent = "SST"; sMin.textContent = "-2°C"; sMax.textContent = "32°C (90°F)"; sb.className = "oc-sst-temp-bar"; }
    }
  }

  function syncEnsoHudButton() {
    const btn = document.getElementById("btn-wx-enso");
    if (!btn || !st.ensoData) return;
    const d = st.ensoData, a = d.nino34?.anomC ?? d.gridNino34?.anomC ?? 0, sg = a >= 0 ? "+" : "";
    if (d.phaseCode === "EL_NINO") { btn.textContent = `🔥 El Niño ${sg}${a.toFixed(1)}°`; btn.style.borderColor = "#ff3b6b"; btn.style.color = "#fecdd3"; }
    else if (d.phaseCode === "LA_NINA") { btn.textContent = `❄️ La Niña ${sg}${a.toFixed(1)}°`; btn.style.borderColor = "#22d3ee"; btn.style.color = "#cffafe"; }
    else { btn.textContent = `⚖️ ENSO ${sg}${a.toFixed(1)}°`; btn.style.borderColor = "#34d399"; btn.style.color = "#a7f3d0"; }
  }

  function renderEnsoStatusCard() {
    if (!ensoEl) return;
    const d = st.ensoData;
    if (!d) { ensoEl.innerHTML = `<div style="color:#94a3b8; padding:4px;">Loading NOAA CPC ENSO status...</div>`; return; }
    const isNino = d.phaseCode === "EL_NINO", isNina = d.phaseCode === "LA_NINA";
    const accent = isNino ? "#ff3b6b" : isNina ? "#22d3ee" : "#34d399";
    const glow = isNino ? "rgba(255,59,107,0.42)" : isNina ? "rgba(34,211,238,0.42)" : "rgba(52,211,153,0.38)";
    ensoEl.style.borderColor = accent; ensoEl.style.boxShadow = `0 12px 34px rgba(0,0,0,0.78), 0 0 18px ${glow}`;
    if (st.ninoBoxMat) st.ninoBoxMat.color.set(accent);
    const n34 = d.nino34?.anomC ?? d.gridNino34?.anomC ?? 0, n34T = d.nino34?.sstC ?? d.gridNino34?.sstC ?? 0;
    const oni = d.oni ? `${d.oni.anomC>=0?"+":""}${d.oni.anomC.toFixed(2)}°C` : "--", oniS = d.oni ? `${d.oni.season} ${d.oni.year}` : "3-Mo";
    const n12 = d.nino12 ? `${d.nino12.anomC>=0?"+":""}${d.nino12.anomC.toFixed(1)}°C` : "--", n4 = d.nino4 ? `${d.nino4.anomC>=0?"+":""}${d.nino4.anomC.toFixed(1)}°C` : "--";
    const pct = Math.max(2, Math.min(98, ((n34 + 3.0) / 6.5) * 100));
    ensoEl.innerHTML = `
      <div class="enso-hdr"><span style="color:${accent}; font-weight:800; text-shadow:0 0 8px ${glow};">${isNino?"🔥":isNina?"❄️":"⚖️"} ${d.phaseLabel} — ${d.strength.toUpperCase()}</span><div style="display:flex; gap:4px; align-items:center;"><span style="color:#94a3b8; font-size:8.6px;">${d.weeklyDate||"LIVE"}</span><button id="btn-enso-close" class="zoom-btn-mini" style="width:19px; height:17px; font-size:11px; color:#fecdd3; border-color:${accent};">&times;</button></div></div>
      <div class="enso-advisory" style="border-left:2.5px solid ${accent};"><b style="color:#fde047;">CPC Alert:</b> ${d.advisoryStatus||d.phaseLabel}<br/><span style="color:#cbd5e1;">${d.synopsis||""}</span></div>
      <div class="enso-gauge-wrap"><div class="enso-gauge-labels"><span style="color:#22d3ee;">La Niña (-3°)</span><span style="color:#94a3b8;">Neutral</span><span style="color:#ff3b6b;">El Niño (+3.5°)</span></div><div class="enso-gauge-bar"><div class="enso-gauge-marker" style="left:${pct.toFixed(1)}%; background:${accent}; box-shadow:0 0 10px ${accent};"></div></div></div>
      <div class="enso-grid"><div class="enso-cell"><span>NIÑO 3.4</span><b style="color:${accent};">${n34>=0?"+":""}${n34.toFixed(2)}°C</b><small>${n34T.toFixed(1)}°C</small></div><div class="enso-cell"><span>ONI (${oniS})</span><b style="color:#fde047;">${oni}</b><small>NOAA CPC</small></div><div class="enso-cell"><span>NIÑO 1+2</span><b style="color:#fb923c;">${n12}</b><small>Coastal</small></div><div class="enso-cell"><span>NIÑO 4</span><b style="color:#67e8f9;">${n4}</b><small>Dateline</small></div></div>
      <div class="enso-footer"><div><div style="font-size:8.2px; color:#94a3b8; margin-bottom:1px;">12-Week Niño 3.4 Trend</div>${buildSparklineSvg(d.weeklyHistory, accent)}</div><div style="display:flex; flex-direction:column; gap:3px;"><button id="btn-enso-fly-nino34" class="zoom-btn-mini" style="width:auto; padding:0 7px; height:18px; font-size:8.8px; color:#fde047; border-color:${accent};">🎯 Fly Niño 3.4</button><button id="btn-enso-toggle-anom" class="zoom-btn-mini" style="width:auto; padding:0 7px; height:18px; font-size:8.8px; color:#67e8f9; border-color:#22d3ee;">🌡️ SST Anomaly</button></div></div>
    `;
  }

  let oceanPointerAttached = false;
  function onOceanPointerMove(e) {
    if ((!st.enabled && !st.sstEnabled) || (!st.loaded && !st.sstLoaded)) return;
    const isEarthCtx = document.body?.dataset?.uiContext === "EARTH", lc = typeof getLunarCameraState === "function" ? getLunarCameraState() : null;
    if (!isEarthCtx || (lc && lc.focusMode !== "EARTH")) return;
    const now = performance.now(); if (now - st.lastHoverSampleMs < 45) return; st.lastHoverSampleMs = now;
    const hudEl = document.querySelector(".hud-panel"), tt = typeof getTooltipEl === "function" ? getTooltipEl() : null;
    if (e.clientX < (hudEl && !hudEl.classList.contains("minimized") ? 460 : 350) && e.clientY < (hudEl && !hudEl.classList.contains("minimized") ? window.innerHeight : 48)) {
      if (st.hoverActive && tt) { tt.style.display = "none"; st.hoverActive = false; } return;
    }
    _ndcVec.set((e.clientX / window.innerWidth)*2 - 1, -(e.clientY / window.innerHeight)*2 + 1, 0.5).unproject(camera);
    _rayOrigin.copy(camera.position); _rayDir.copy(_ndcVec).sub(_rayOrigin).normalize();
    const b = _rayOrigin.dot(_rayDir), disc = b*b - (_rayOrigin.dot(_rayOrigin) - R_BASE_GLOBE*R_BASE_GLOBE);
    const curEl = document.getElementById("oc-cursor-readout");
    if (disc < 0) { if (st.hoverActive && tt) { tt.style.display = "none"; st.hoverActive = false; } return; }
    const tHit = -b - Math.sqrt(disc); if (tHit <= 0) return;
    _rayHit.copy(_rayOrigin).addScaledVector(_rayDir, tHit);
    const { lat, lon } = vector3ToLatLon(_rayHit);
    const uv = st.loaded ? sampleUV(lat, lon) : { u:0,v:0,m:0,spd:0 }, sst = st.sstLoaded ? sampleSST(lat, lon) : { tempC:0,anomC:0,m:0 };
    if (uv.m < 0.45 && sst.m < 0.45) {
      if (curEl) curEl.innerHTML = `<span style="color:#64748b;">Land (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)</span>`;
      if (st.hoverActive && tt) { tt.style.display = "none"; st.hoverActive = false; } return;
    }
    const curName = identifyCurrentName(lat, lon), ninoZ = identifyNinoZone(lat, lon);
    const kt = uv.spd * MS_TO_KT, kmh = uv.spd * MS_TO_KMH, hdg = (Math.atan2(uv.u, uv.v)*RAD2DEG + 360) % 360, comp = headingToCompass(hdg);
    const tempF = sst.tempC * 9 / 5 + 32, aCol = sst.anomC >= 0.5 ? "#ff3b6b" : sst.anomC <= -0.5 ? "#22d3ee" : "#a7f3d0";
    if (curEl) curEl.innerHTML = `<b style="color:#fde047;">${ninoZ ? ninoZ+" • " : ""}${curName}</b> ` +
      [uv.m>=0.45?`<span style="color:#67e8f9;">${uv.spd.toFixed(2)} m/s (${kt.toFixed(2)} kt) → ${String(Math.round(hdg)).padStart(3,"0")}° ${comp}</span>`:"",
       sst.m>=0.45?`<span style="color:#fda4af;">${tempF.toFixed(1)}°F (${sst.tempC.toFixed(1)}°C)</span> <span style="color:${aCol};">Δ${sst.anomC>=0?"+":""}${sst.anomC.toFixed(2)}°C</span>`:""].filter(Boolean).join(" • ");
    const activeStation = typeof getHoveredStation === "function" ? getHoveredStation() : null;
    if (tt && !activeStation) {
      st.hoverActive = true; tt.style.display = "block"; tt.style.left = e.clientX + "px"; tt.style.right = "auto";
      tt.style.top = Math.max(18, Math.min(window.innerHeight - 175, e.clientY)) + "px"; tt.style.bottom = "auto";
      tt.style.transform = e.clientX < 320 ? "translate(18px,-12px)" : "translate(calc(-100% - 18px),-12px)";
      tt.style.borderColor = st.sstEnabled && !st.enabled ? "#f43f5e" : "#22d3ee";
      tt.innerHTML = `<div class="tt-header"><span class="tt-call" style="color:#67e8f9;">🌊 ${curName}${ninoZ?` [${ninoZ}]`:""}</span><span class="tt-freq" style="color:#fde047;">${sst.m>=0.45?tempF.toFixed(1)+"°F":kt.toFixed(2)+" kt"}</span></div>` +
        `<div class="tt-power-grid">` +
        (uv.m>=0.45?`<div class="tt-power-box"><span class="tt-power-label">Surface Current</span><span class="tt-power-val" style="color:#a7f3d0;">${uv.spd.toFixed(2)} m/s (${kt.toFixed(2)} kt)</span></div><div class="tt-power-box"><span class="tt-power-label">Flow Set</span><span class="tt-power-val" style="color:#67e8f9;">${String(Math.round(hdg)).padStart(3,"0")}° ${comp} (${kmh.toFixed(1)} km/h)</span></div>`:"") +
        (sst.m>=0.45?`<div class="tt-power-box"><span class="tt-power-label">Ocean Surface Temp</span><span class="tt-power-val" style="color:#fda4af;">${tempF.toFixed(1)}°F (${sst.tempC.toFixed(2)}°C)</span></div><div class="tt-power-box"><span class="tt-power-label">SST Anomaly</span><span class="tt-power-val" style="color:${aCol};">${sst.anomC>=0?"+":""}${sst.anomC.toFixed(2)}°C</span></div>`:"") +
        `</div><div class="tt-meta">Coords: <b>${lat.toFixed(3)}°, ${lon.toFixed(3)}°</b></div>`;
    }
  }

  function syncOceanPointerListener() {
    const need = Boolean(st.enabled || st.sstEnabled);
    if (need && !oceanPointerAttached) {
      window.addEventListener("pointermove", onOceanPointerMove);
      oceanPointerAttached = true;
    } else if (!need && oceanPointerAttached) {
      window.removeEventListener("pointermove", onOceanPointerMove);
      oceanPointerAttached = false;
    }
  }

  function syncVisibility() {
    const isEarthCtx = document.body?.dataset?.uiContext === "EARTH", lc = typeof getLunarCameraState === "function" ? getLunarCameraState() : null;
    const earthActive = isEarthCtx && (!lc || lc.focusMode === "EARTH");
    const showFlow = Boolean(st.enabled && st.loaded && earthActive), showSst = Boolean(st.sstEnabled && st.sstLoaded && earthActive);
    const showEnso = Boolean(st.ensoEnabled && earthActive), showBox = Boolean((showEnso || (showSst && st.sstMode === "ANOM")) && earthActive);
    st.oceanGroup.visible = showFlow || showSst || showBox;
    if (st.lineMesh) st.lineMesh.visible = showFlow;
    if (st.fieldMesh) st.fieldMesh.visible = showFlow && (FLOW_MODES[st.modeIdx]?.showField ?? true);
    if (st.sstMesh) st.sstMesh.visible = showSst;
    if (st.ninoBoxMesh) st.ninoBoxMesh.visible = showBox;
    const showPill = Boolean((st.enabled || st.sstEnabled) && earthActive);
    const stack = document.getElementById("bottom-right-hud-stack");
    if (pillEl) {
      if (stack && pillEl.parentElement !== stack) stack.appendChild(pillEl);
      pillEl.style.display = showPill ? "block" : "none";
    }
    if (ensoEl) ensoEl.style.display = showEnso ? "block" : "none";
    syncOceanPointerListener();
    syncShaderUniforms();
    window.__layoutGlobesOverlays?.();
    return showFlow;
  }

  function tick(nowMs) {
    if (!st.enabled && !st.sstEnabled) { st.rafId = null; syncVisibility(); return; }
    const dt = st.lastFrameMs ? Math.min(0.08, (nowMs - st.lastFrameMs) / 1000) : 0.016;
    st.lastFrameMs = nowMs;
    if (syncVisibility()) stepParticles(dt);
    st.rafId = requestAnimationFrame(tick);
  }

  function setCurrentsEnabled(next) {
    st.enabled = Boolean(next); document.getElementById("btn-wx-ocean")?.classList.toggle("ocean-active", st.enabled);
    if (st.enabled) {
      if (!st.loaded && !st.loading) loadCurrentsGrid().then(() => syncVisibility());
      if (!st.sstLoaded && !st.sstLoading) loadSstGrid();
      st.lastFrameMs = performance.now(); if (!st.rafId) st.rafId = requestAnimationFrame(tick);
      const s = document.getElementById("status-subtitle"); if (s) s.textContent = `🌊 6× Ocean Currents Active (${NUM_PARTICLES.toLocaleString()} Neon GPU Streamlines)`;
    } else { syncVisibility(); const tt = typeof getTooltipEl === "function" ? getTooltipEl() : null; if (st.hoverActive && !st.sstEnabled && tt) { tt.style.display = "none"; st.hoverActive = false; } }
    refreshPillLegend();
  }

  function setSstEnabled(next, mode = null) {
    if (mode) st.sstMode = mode; st.sstEnabled = Boolean(next);
    document.getElementById("btn-wx-sst")?.classList.toggle("sst-active", st.sstEnabled);
    if (st.sstEnabled) {
      if (!st.sstLoaded && !st.sstLoading) loadSstGrid().then(() => syncVisibility());
      st.lastFrameMs = performance.now(); if (!st.rafId) st.rafId = requestAnimationFrame(tick);
    } else {
      const tt = typeof getTooltipEl === "function" ? getTooltipEl() : null;
      if (st.hoverActive && !st.enabled && tt) { tt.style.display = "none"; st.hoverActive = false; }
    }
    syncVisibility(); refreshPillLegend();
  }

  function setEnsoEnabled(next) {
    st.ensoEnabled = Boolean(next); document.getElementById("btn-wx-enso")?.classList.toggle("enso-active", st.ensoEnabled);
    if (st.ensoEnabled && !st.ensoLoaded && !st.ensoLoading) loadEnsoStatus().then(() => syncVisibility());
    else if (st.ensoEnabled) renderEnsoStatusCard();
    syncVisibility();
  }

  setTimeout(() => { loadEnsoStatus(); }, 1200);

  document.addEventListener("click", (ev) => {
    const t = ev.target; if (!t || typeof t.closest !== "function") return;
    if (t.closest("#btn-wx-ocean")) { ev.stopPropagation(); if (ev.shiftKey && st.enabled) fetchLiveRegionalPatch(); else setCurrentsEnabled(!st.enabled); return; }
    if (t.closest("#btn-wx-sst")) { ev.stopPropagation(); setSstEnabled(!st.sstEnabled); return; }
    if (t.closest("#btn-wx-enso")) { ev.stopPropagation(); setEnsoEnabled(!st.ensoEnabled); return; }
    if (t.closest("#btn-enso-close")) { ev.stopPropagation(); setEnsoEnabled(false); return; }
    if (t.closest("#btn-ocean-mode")) { ev.stopPropagation(); st.modeIdx = (st.modeIdx + 1) % FLOW_MODES.length; const b = document.getElementById("btn-ocean-mode"); if (b) b.textContent = FLOW_MODES[st.modeIdx].label; syncVisibility(); return; }
    if (t.closest("#btn-sst-mode")) { ev.stopPropagation(); st.sstMode = st.sstMode === "TEMP" ? "ANOM" : "TEMP"; if (!st.sstEnabled) setSstEnabled(true, st.sstMode); else { syncVisibility(); refreshPillLegend(); } return; }
    if (t.closest("#btn-ocean-live-patch")) { ev.stopPropagation(); fetchLiveRegionalPatch(); return; }
    if (t.closest("#btn-enso-toggle-anom")) { ev.stopPropagation(); if (st.sstEnabled && st.sstMode === "ANOM") setSstEnabled(false); else setSstEnabled(true, "ANOM"); return; }
    if (t.closest("#btn-enso-fly-nino34")) { ev.stopPropagation(); if (typeof flyToLatLonAlt === "function") flyToLatLonAlt(0.0, -145.0, 145.0); setSstEnabled(true, "ANOM"); if (!st.enabled) setCurrentsEnabled(true); return; }
    if (t.closest("#btn-map-osm, #btn-map-sat, #btn-map-topo, #btn-map-usgs, #btn-map-night")) setTimeout(() => syncShaderUniforms(), 40);
  });

  if (document.body) new MutationObserver(() => syncVisibility()).observe(document.body, { attributes: true, attributeFilter: ["data-ui-context"] });
  window.__toggleOceanCurrents = () => setCurrentsEnabled(!st.enabled);
  window.__toggleOceanSst = () => setSstEnabled(!st.sstEnabled);
  window.__toggleEnsoStatus = () => setEnsoEnabled(!st.ensoEnabled);
  console.log(`[OCEAN REV 11.9] Ocean Suite initialized: ${NUM_PARTICLES.toLocaleString()} streamlines (6×), Live SST & Neon ENSO.`);

  // === [START: OCEAN_HOTRELOAD_REV1214] ===
  if (window.globeDesktopAPI && typeof window.globeDesktopAPI.onRealtimeAssetUpdated === "function") {
    window.globeDesktopAPI.onRealtimeAssetUpdated((ev) => {
      if (!ev) return;
      if (ev.id === "ocean_currents" && st.loaded) {
        loadCurrentsGrid(true).then(() => syncVisibility());
      } else if (ev.id === "ocean_sst_enso") {
        if (st.sstLoaded) loadSstGrid(true).then(() => syncVisibility());
        if (st.ensoLoaded) loadEnsoStatus(true);
      }
    });
  }
  // === [END: OCEAN_HOTRELOAD_REV1214] ===
}
