/**
 * @file severe_tropical_engine.js
 * @module SevereTropicalEngine
 * @description
 * Severe Convective, Storm-Scale Radar, Lightning & Tropical Cyclone 3D Suite
 * (`#btn-wx-mrms`, `#btn-wx-lightning`, `#btn-wx-conv`, `#btn-wx-spc`, `#btn-wx-tropical`).
 *
 * Subsystems:
 * 1. NOAA MRMS 1 km Storm Products (Composite Reflectivity, MESH Hail, 0–2 km Rotation/Shear, QPE 1h/24h).
 * 2. Real-Time Lightning: NOAA GOES-19/18 GLM Flash Extent Density + Blitzortung LZW WebSocket pulses.
 * 3. Convective Thermodynamics & Shear: CAPE, CIN, 0–6 km Bulk Shear, 0–1 km SRH & Significant Tornado Parameter.
 * 4. NOAA SPC Day 1–8 Outlooks, Mesoscale Discussions & Iowa Mesonet 24h Local Storm Reports (LSRs).
 * 5. NOAA NHC Active Tropical Cyclones, Forecast Cones, 34/50/64 kt Wind Radii & Storm Surge.
 */

const DEG2RAD = Math.PI / 180.0, RAD2DEG = 180.0 / Math.PI;
const MS_TO_KT = 1.943844;

// LZW decoder for live Blitzortung public WebSocket frames
function decodeBlitzLZW(raw) {
  if (!raw || typeof raw !== "string") return "";
  if (raw.startsWith("{") && raw.endsWith("}") && !/[^\x00-\xff]/.test(raw)) return raw;
  const dict = {};
  let currChar = raw[0], oldPhrase = currChar;
  const out = [currChar];
  let code = 256, phrase = "";
  for (let i = 1; i < raw.length; i++) {
    const currCode = raw.charCodeAt(i);
    if (currCode < 256) phrase = raw[i];
    else phrase = dict[currCode] ? dict[currCode] : (oldPhrase + currChar);
    out.push(phrase);
    currChar = phrase.charAt(0);
    dict[code++] = oldPhrase + currChar;
    oldPhrase = phrase;
  }
  return out.join("");
}

function createCurvedPatchGeometry(THREE, latMin, latMax, lonMin, lonMax, radius, segX = 64, segY = 36, latLonToVector3) {
  const geo = new THREE.BufferGeometry();
  const count = (segX + 1) * (segY + 1);
  const pos = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const idx = [];
  const v = new THREE.Vector3();
  let p = 0, u = 0;
  for (let iy = 0; iy <= segY; iy++) {
    const ty = iy / segY;
    const lat = latMax - ty * (latMax - latMin);
    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const lon = lonMin + tx * (lonMax - lonMin);
      latLonToVector3(lat, lon, radius, v);
      pos[p++] = v.x; pos[p++] = v.y; pos[p++] = v.z;
      uvs[u++] = tx;  uvs[u++] = 1.0 - ty;
    }
  }
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix, b = a + 1, c = a + (segX + 1), d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  return geo;
}

function hexToRgbNorm(hex) {
  const h = String(hex || "#ffffff").replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16) || 0xffffff;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-9) + xi)) inside = !inside;
  }
  return inside;
}

function spcCategoryStyle(props) {
  const dn = Number(props?.dn ?? props?.DN ?? 0);
  const lbl = String(props?.LABEL || props?.LABEL2 || props?.label || "").toUpperCase();
  if (props?.stroke || props?.fill) return { fill: props.fill || "#22c55e", stroke: props.stroke || "#ffffff", label: props.LABEL2 || props.LABEL || `DN ${dn}`, rank: dn };
  if (lbl.includes("HIGH") || dn === 8)  return { fill: "#ff00ff", stroke: "#ffffff", label: "HIGH Risk",     rank: 6 };
  if (lbl.includes("MDT")  || dn === 6)  return { fill: "#ef4444", stroke: "#fecaca", label: "MODERATE Risk", rank: 5 };
  if (lbl.includes("ENH")  || dn === 5)  return { fill: "#f97316", stroke: "#fed7aa", label: "ENHANCED Risk", rank: 4 };
  if (lbl.includes("SLGT") || dn === 4)  return { fill: "#facc15", stroke: "#fef08a", label: "SLIGHT Risk",   rank: 3 };
  if (lbl.includes("MRGL") || dn === 3)  return { fill: "#16a34a", stroke: "#86efac", label: "MARGINAL Risk", rank: 2 };
  if (lbl.includes("TSTM") || dn === 2)  return { fill: "#86efac", stroke: "#bbf7d0", label: "General TSTM",  rank: 1 };
  if (dn >= 45) return { fill: "#ff00ff", stroke: "#ffffff", label: `${dn}% Prob`, rank: 5 };
  if (dn >= 30) return { fill: "#ef4444", stroke: "#fecaca", label: `${dn}% Prob`, rank: 4 };
  if (dn >= 15) return { fill: "#facc15", stroke: "#fef08a", label: `${dn}% Prob`, rank: 3 };
  if (dn >= 10) return { fill: "#f97316", stroke: "#fed7aa", label: `${dn}% Prob`, rank: 2 };
  if (dn >= 5)  return { fill: "#8b5cf6", stroke: "#ddd6fe", label: `${dn}% Prob`, rank: 1 };
  return { fill: "#38bdf8", stroke: "#bae6fd", label: lbl || `${dn || "Outlook"}`, rank: 1 };
}

function lsrStyle(typeCode, typeText) {
  const tc = String(typeCode || "").toUpperCase(), tt = String(typeText || "").toUpperCase();
  if (tc === "T" || tt.includes("TORNADO") || tt.includes("FUNNEL") || tt.includes("WATERSPOUT")) return { color: "#ff2e63", tag: "TORNADO", icon: "🌪️", size: 1.45 };
  if (tc === "H" || tt.includes("HAIL")) return { color: "#22d3ee", tag: "HAIL", icon: "🧊", size: 1.15 };
  if (tc === "G" || tc === "D" || tt.includes("WIND")) return { color: "#facc15", tag: "WIND", icon: "💨", size: 1.05 };
  if (tc === "F" || tc === "E" || tt.includes("FLOOD")) return { color: "#34d399", tag: "FLOOD", icon: "🌊", size: 1.0 };
  return { color: "#93c5fd", tag: tt.slice(0, 12) || "STORM", icon: "⛈️", size: 0.9 };
}

export function initSevereTropicalEngine(api) {
  const {
    THREE, globeGroup, camera, R_BASE_GLOBE,
    latLonToVector3, vector3ToLatLon,
    getCameraState, getLunarCameraState, getBaseMapStyle,
    getTooltipEl, getHoveredStation, flyToLatLonAlt
  } = api;

  const R_MRMS = R_BASE_GLOBE + 0.08;
  const R_CONV = R_BASE_GLOBE + 0.11;
  const R_SPC  = R_BASE_GLOBE + 0.125;
  const R_GLM  = R_BASE_GLOBE + 0.14;
  const R_TROP = R_BASE_GLOBE + 0.155;
  const R_LTG  = R_BASE_GLOBE + 0.004;
  const R_LSR  = R_BASE_GLOBE + 0.185;

  const MRMS_PRODUCTS = [
    { key: "CREF",  label: "MRMS: CREF 1km",     desc: "33-Level Quality-Controlled Composite Reflectivity (~1 km)" },
    { key: "MESH",  label: "MRMS: MESH Hail",    desc: "Maximum Expected Size of Hail Core Tracker (>50 dBZ)" },
    { key: "SHEAR", label: "MRMS: 0-2km Shear",  desc: "Low-Level Mesocyclone / Azimuthal Shear Rotation Cores" },
    { key: "QPE1",  label: "MRMS: QPE 1hr",      desc: "Gauge-Corrected Multi-Sensor 1-Hour Rainfall (IEM)" },
    { key: "QPE24", label: "MRMS: QPE 24hr",     desc: "Gauge-Corrected Multi-Sensor 24-Hour Rainfall (IEM)" }
  ];

  const CONV_FIELDS = [
    { key: "STP",  label: "Param: STP",      unit: "",       desc: "Significant Tornado Parameter (Supercell/Tornado Composite)" },
    { key: "CAPE", label: "Param: CAPE",     unit: "J/kg",   desc: "Convective Available Potential Energy" },
    { key: "SHR6", label: "Param: 0-6k Shr", unit: "kt",     desc: "0–6 km Deep-Layer Bulk Wind Shear" },
    { key: "SRH1", label: "Param: 0-1k SRH", unit: "m²/s²",  desc: "0–1 km Storm-Relative Helicity (Bunkers)" },
    { key: "CIN",  label: "Param: CIN",      unit: "J/kg",   desc: "Convective Inhibition (Capping Inversion)" }
  ];

  const SPC_MODES = [
    { key: "D1_CAT",  label: "SPC: Day 1 Cat",  layers: [1] },
    { key: "D1_TORN", label: "SPC: Day 1 Torn", layers: [3, 2] },
    { key: "D1_HAIL", label: "SPC: Day 1 Hail", layers: [5, 4] },
    { key: "D1_WIND", label: "SPC: Day 1 Wind", layers: [7, 6] },
    { key: "D2_CAT",  label: "SPC: Day 2 Cat",  layers: [9] },
    { key: "D3_CAT",  label: "SPC: Day 3 Cat",  layers: [17] },
    { key: "D48",     label: "SPC: Days 4-8",   layers: [21, 22, 23, 24, 25] }
  ];

  const st = {
    rev: "12.1",
    showMrms: false, showGlm: false, showLightning: false, showConv: false, showSpc: false, showTropical: false,
    mrmsIdx: 0, convIdx: 0, spcIdx: 0, tropicalDemo: false,
    mrmsLoadedAt: 0, glmLoadedAt: 0, spcLoadedAt: 0, tropLoadedAt: 0,
    convLoaded: false, convLoading: false, convSyncing: false,
    W: 180, H: 91, cape: null, cin: null, shr6: null, srh1: null, stp: null, convManifest: null,
    rootGroup: new THREE.Group(),
    // 1. MRMS
    mrmsMesh: null, mrmsMat: null, mrmsTex: null, mrmsCanvas: null, mrmsCtx: null, mrmsStatus: "Idle",
    // 2. Lightning (GLM FED + Blitzortung WS pulses)
    glmMesh: null, glmMat: null, glmTex: null, glmLayerName: null, glmStatus: "Idle",
    ws: null, wsConnected: false, wsRetryTimer: null,
    strikes: [], strikeCountMin: 0, strikeTimestamps: [],
    ltgGroup: new THREE.Group(), ltgPointsMesh: null, ltgRingMesh: null,
    // 3. Convective Thermo
    convMesh: null, convMat: null, convTex: null,
    // 4. SPC Outlooks + MCDs + LSRs
    spcGroup: new THREE.Group(), spcPolygons: [], mcdPolygons: [], lsrReports: [], lsrPointsMesh: null, spcStatus: "Idle",
    // 5. Tropical Cyclones + Wind Radii + Surge
    tropGroup: new THREE.Group(), tropStorms: [], tropPolygons: [], tropPoints: [], surgeMesh: null, surgeMat: null, tropStatus: "Idle",
    rafId: null, lastFrameMs: 0, lastHoverMs: 0, hoverActive: false, refreshTimer: null
  };
  st.rootGroup.name = "SevereTropicalStormScaleGroup";
  st.rootGroup.visible = false;
  st.rootGroup.add(st.ltgGroup, st.spcGroup, st.tropGroup);
  globeGroup.add(st.rootGroup);
  window.__SEVERE_TROPICAL_STATE = st;

  const _tmpV = new THREE.Vector3(), _rayO = new THREE.Vector3(), _rayD = new THREE.Vector3(), _rayH = new THREE.Vector3(), _ndc = new THREE.Vector3();

  function sampleConv(arr, lat, lon) {
    if (!arr) return 0;
    const W = st.W, H = st.H;
    let l = lon; if (l < -180) l += 360; else if (l >= 180) l -= 360;
    const cl = Math.max(-88, Math.min(88, lat));
    const fx = ((l + 180) / 360) * W, fy = ((cl + 90) / 180) * (H - 1);
    const x0 = Math.floor(fx) % W, x1 = (x0 + 1) % W;
    const y0 = Math.max(0, Math.min(H - 1, Math.floor(fy))), y1 = Math.max(0, Math.min(H - 1, y0 + 1));
    const tx = fx - Math.floor(fx), ty = fy - y0;
    return arr[y0*W+x0]*(1-tx)*(1-ty) + arr[y0*W+x1]*tx*(1-ty) + arr[y1*W+x0]*(1-tx)*ty + arr[y1*W+x1]*tx*ty;
  }

  // ==========================================================================
  // 1. NOAA MRMS HIGH-RES 1KM STORM PRODUCTS (CREF / MESH / 0-2KM SHEAR / QPE)
  // ==========================================================================
  function ensureMrmsMesh() {
    if (st.mrmsMesh) return;
    st.mrmsCanvas = document.createElement("canvas");
    st.mrmsCanvas.width = 1600; st.mrmsCanvas.height = 800;
    st.mrmsCtx = st.mrmsCanvas.getContext("2d", { willReadFrequently: true });
    st.mrmsTex = new THREE.CanvasTexture(st.mrmsCanvas);
    st.mrmsTex.minFilter = THREE.LinearFilter; st.mrmsTex.magFilter = THREE.LinearFilter;
    st.mrmsTex.colorSpace = THREE.SRGBColorSpace;
    const geo = createCurvedPatchGeometry(THREE, 20.0, 55.0, -130.0, -60.0, R_MRMS, 72, 40, latLonToVector3);
    st.mrmsMat = new THREE.MeshBasicMaterial({ map: st.mrmsTex, transparent: true, opacity: 0.86, depthTest: false, depthWrite: false, side: THREE.FrontSide });
    st.mrmsMesh = new THREE.Mesh(geo, st.mrmsMat);
    st.mrmsMesh.renderOrder = 49;
    st.mrmsMesh.visible = false;
    st.rootGroup.add(st.mrmsMesh);
  }

  function loadImgCORS(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = (e) => reject(e);
      img.src = url;
    });
  }

  async function refreshMrmsLayer(force = false) {
    if (!st.showMrms) return;
    if (!force && Date.now() - st.mrmsLoadedAt < 110000) return;
    ensureMrmsMesh();
    const prod = MRMS_PRODUCTS[st.mrmsIdx] || MRMS_PRODUCTS[0];
    st.mrmsStatus = `Fetching ${prod.key}...`;
    updatePillStatus();
    const ts = Math.floor(Date.now() / 60000);
    const bbox = "-130,20,-60,55";
    let urls = [];
    if (prod.key === "QPE1") {
      urls = [`https://mesonet.agron.iastate.edu/cgi-bin/wms/us/mrms_nn.cgi?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=mrms_p1h&STYLES=&SRS=EPSG:4326&BBOX=${bbox}&WIDTH=1600&HEIGHT=800&FORMAT=image/png&TRANSPARENT=true&_=${ts}`];
    } else if (prod.key === "QPE24") {
      urls = [`https://mesonet.agron.iastate.edu/cgi-bin/wms/us/mrms_nn.cgi?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=mrms_p24h&STYLES=&SRS=EPSG:4326&BBOX=${bbox}&WIDTH=1600&HEIGHT=800&FORMAT=image/png&TRANSPARENT=true&_=${ts}`];
    } else {
      // Composite Reflectivity QCD 1km (used directly for CREF, and filtered for high-dBZ MESH hail & 0-2km rotation cores)
      urls = [
        `https://opengeo.ncep.noaa.gov/geoserver/conus/conus_cref_qcd/ows?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=conus_cref_qcd&STYLES=&SRS=EPSG:4326&BBOX=${bbox}&WIDTH=1600&HEIGHT=800&FORMAT=image/png&TRANSPARENT=true&_=${ts}`,
        `https://mesonet.agron.iastate.edu/cgi-bin/wms/nexrad/n0q.cgi?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=nexrad-n0q-900913&STYLES=&SRS=EPSG:4326&BBOX=${bbox}&WIDTH=1600&HEIGHT=800&FORMAT=image/png&TRANSPARENT=true&_=${ts}`
      ];
    }

    let img = null;
    for (const u of urls) {
      try { img = await loadImgCORS(u); break; } catch (_e) {}
    }
    if (!img) { st.mrmsStatus = `${prod.key} fetch failed`; updatePillStatus(); return; }

    const ctx = st.mrmsCtx, W = st.mrmsCanvas.width, H = st.mrmsCanvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(img, 0, 0, W, H);

    // Storm-scale pixel filtering for MESH Hail Cores & 0-2km Azimuthal Shear / Mesocyclone Signatures
    if (prod.key === "MESH" || prod.key === "SHEAR") {
      const idata = ctx.getImageData(0, 0, W, H), d = idata.data;
      let corePx = 0;
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3];
        if (a < 20) continue;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const isSevereRed = (r > 185 && g < 110 && b < 110);
        const isHailMagenta = (r > 170 && b > 140) || (r > 225 && g > 225 && b > 225);
        const isOrangeCore = (r > 210 && g > 95 && g < 185 && b < 70);
        if (prod.key === "MESH") {
          if (isHailMagenta) { d[i] = 255; d[i+1] = 255; d[i+2] = 255; d[i+3] = 250; corePx++; }
          else if (isSevereRed) { d[i] = 255; d[i+1] = 35; d[i+2] = 210; d[i+3] = 235; corePx++; }
          else if (isOrangeCore) { d[i] = 34; d[i+1] = 211; d[i+2] = 238; d[i+3] = 175; }
          else { d[i+3] = Math.round(a * 0.14); }
        } else {
          // 0-2 km Azimuthal Shear: emphasize strong storm-core reflectivity gradients & tight severe cores
          if (isHailMagenta || isSevereRed) { d[i] = 255; d[i+1] = 40; d[i+2] = 95; d[i+3] = 245; corePx++; }
          else if (isOrangeCore) { d[i] = 250; d[i+1] = 204; d[i+2] = 21; d[i+3] = 185; }
          else { d[i+3] = Math.round(a * 0.12); }
        }
      }
      ctx.putImageData(idata, 0, 0);
      st.mrmsStatus = `${prod.key} Live (${corePx.toLocaleString()} severe core px)`;
    } else {
      st.mrmsStatus = `${prod.key} Live (${new Date().toISOString().slice(11, 16)}Z)`;
    }
    st.mrmsTex.needsUpdate = true;
    st.mrmsLoadedAt = Date.now();
    updatePillStatus();
    console.log(`[SEVERE REV 12.1] MRMS updated: ${st.mrmsStatus}`);
  }

  // ==========================================================================
  // 2. LIGHTNING: NOAA GOES-19/18 GLM FLASH DENSITY + LIVE BLITZORTUNG WEBSOCKET
  // ==========================================================================
  const MAX_STRIKES = 4000;
  const MAX_RINGS = 300;
  const strikePosBuf = new Float32Array(MAX_STRIKES * 3);
  const strikeAgeBuf = new Float32Array(MAX_STRIKES);
  const strikeRingPos = new Float32Array(MAX_RINGS * 32 * 2 * 3);
  const strikeRingAge = new Float32Array(MAX_RINGS * 32 * 2);

  function ensureLightningMeshes() {
    if (!st.glmMesh) {
      const geo = createCurvedPatchGeometry(THREE, -58.0, 65.0, -172.0, -18.0, R_GLM, 72, 48, latLonToVector3);
      st.glmMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, side: THREE.FrontSide });
      st.glmMesh = new THREE.Mesh(geo, st.glmMat);
      st.glmMesh.renderOrder = 50;
      st.glmMesh.visible = false;
      st.ltgGroup.add(st.glmMesh);
    }
    if (!st.ltgPointsMesh) {
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute("position", new THREE.BufferAttribute(strikePosBuf, 3));
      pGeo.setAttribute("aAge", new THREE.BufferAttribute(strikeAgeBuf, 1));
      const pMat = new THREE.ShaderMaterial({
        vertexShader: `
          attribute float aAge; varying float vAge; varying vec3 vWp; varying vec3 vWn;
          void main(){
            vAge = aAge;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWp = wp.xyz; vWn = normalize(wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
            gl_PointSize = aAge >= 0.0 ? mix(13.0, 5.5, clamp(aAge, 0.0, 1.0)) : 0.0;
          }`,
        fragmentShader: `
          varying float vAge; varying vec3 vWp; varying vec3 vWn;
          void main(){
            if (vAge < 0.0 || vAge > 1.0) discard;
            if (dot(normalize(vWn), normalize(cameraPosition - vWp)) <= 0.02) discard;
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float glow = pow(1.0 - d * 2.0, 1.5);
            float ageMin = vAge * 15.0;
            vec3 cWhite  = vec3(1.00, 1.00, 1.00);
            vec3 cYellow = vec3(1.00, 0.92, 0.14);
            vec3 cOrange = vec3(1.00, 0.48, 0.06);
            vec3 cRed    = vec3(0.96, 0.14, 0.14);
            vec3 col;
            if (ageMin < 1.0) {
              col = mix(cWhite, cYellow, smoothstep(0.55, 1.0, ageMin));
            } else if (ageMin < 5.0) {
              col = mix(cYellow, cOrange, smoothstep(4.0, 5.0, ageMin));
            } else if (ageMin < 10.0) {
              col = mix(cOrange, cRed, smoothstep(9.0, 10.0, ageMin));
            } else {
              col = cRed;
            }
            float fade = ageMin < 13.5 ? 0.95 : mix(0.95, 0.15, (ageMin - 13.5) / 1.5);
            gl_FragColor = vec4(col, glow * fade);
          }`,
        transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending
      });
      st.ltgPointsMesh = new THREE.Points(pGeo, pMat);
      st.ltgPointsMesh.renderOrder = 58;
      st.ltgPointsMesh.frustumCulled = false;
      st.ltgGroup.add(st.ltgPointsMesh);

      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute("position", new THREE.BufferAttribute(strikeRingPos, 3));
      rGeo.setAttribute("aAge", new THREE.BufferAttribute(strikeRingAge, 1));
      const rMat = new THREE.ShaderMaterial({
        vertexShader: `
          attribute float aAge; varying float vAge; varying vec3 vWp; varying vec3 vWn;
          void main(){ vAge=aAge; vec4 wp=modelMatrix*vec4(position,1.0); vWp=wp.xyz; vWn=normalize(wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`,
        fragmentShader: `
          varying float vAge; varying vec3 vWp; varying vec3 vWn;
          void main(){
            if (vAge < 0.0 || vAge > 1.0) discard;
            if (dot(normalize(vWn), normalize(cameraPosition - vWp)) <= 0.02) discard;
            vec3 col = mix(vec3(1.0, 0.96, 0.45), vec3(0.32, 0.85, 1.0), vAge);
            gl_FragColor = vec4(col, (1.0 - vAge) * 0.85);
          }`,
        transparent: true, depthTest: false, depthWrite: false
      });
      st.ltgRingMesh = new THREE.LineSegments(rGeo, rMat);
      st.ltgRingMesh.renderOrder = 57;
      st.ltgRingMesh.frustumCulled = false;
      st.ltgGroup.add(st.ltgRingMesh);
    }
  }

  async function refreshGlmFlashDensity(force = false) {
    if (!st.showGlm) return;
    if (!force && Date.now() - st.glmLoadedAt < 115000) return;
    ensureLightningMeshes();
    try {
      const owsBase = "https://nowcoast.noaa.gov/geoserver/observations/lightning_detection/ows";
      if (!st.glmLayerName) {
        try {
          const capResp = await fetch(`${owsBase}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetCapabilities`, { cache: "force-cache" });
          if (capResp.ok) {
            const xmlTxt = await capResp.text();
            const matches = [...xmlTxt.matchAll(/<Layer[^>]*>\s*<Name>([^<]+)<\/Name>/gi)].map((m) => m[1]);
            const picked = matches.find((n) => /density|fed|glm|strike|lightning/i.test(n) && !/observations/i.test(n)) || matches[matches.length - 1];
            if (picked) st.glmLayerName = picked;
          }
        } catch (_e) {}
        if (!st.glmLayerName) st.glmLayerName = "ldn_lightning_strike_density";
      }
      const ts = Math.floor(Date.now() / 60000);
      const imgUrl = `${owsBase}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${encodeURIComponent(st.glmLayerName)}&STYLES=&SRS=EPSG:4326&BBOX=-172,-58,-18,65&WIDTH=1540&HEIGHT=1230&FORMAT=image/png&TRANSPARENT=true&_=${ts}`;
      const img = await loadImgCORS(imgUrl);
      if (st.glmTex) st.glmTex.dispose();
      st.glmTex = new THREE.Texture(img);
      st.glmTex.minFilter = THREE.LinearFilter; st.glmTex.magFilter = THREE.LinearFilter;
      st.glmTex.colorSpace = THREE.SRGBColorSpace;
      st.glmTex.needsUpdate = true;
      st.glmMat.map = st.glmTex;
      st.glmMat.needsUpdate = true;
      st.glmMesh.visible = true;
      st.glmLoadedAt = Date.now();
      st.glmStatus = `GOES-19/18 GLM FED Live (${st.glmLayerName})`;
      updatePillStatus();
      console.log(`[SEVERE REV 12.1] Lightning GLM loaded: ${st.glmStatus}`);
    } catch (err) {
      st.glmStatus = "GLM FED Standby (Blitzortung Live)";
      updatePillStatus();
    }
  }

  function connectBlitzortungWS() {
    if (st.ws || !st.showLightning) return;
    const servers = ["wss://ws1.blitzortung.org/", "wss://ws2.blitzortung.org/", "wss://ws8.blitzortung.org/"];
    const url = servers[Math.floor(Math.random() * servers.length)];
    try {
      const ws = new WebSocket(url);
      st.ws = ws;
      ws.onopen = () => {
        st.wsConnected = true;
        try { ws.send('{"a":111}'); } catch (_e) {}
        updatePillStatus();
        console.log(`[SEVERE REV 12.1] Blitzortung WebSocket connected (${url})`);
      };
      ws.onmessage = (ev) => {
        if (!st.showLightning) return;
        try {
          const decoded = decodeBlitzLZW(String(ev.data || ""));
          const obj = JSON.parse(decoded);
          const lat = Number(obj.lat), lon = Number(obj.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
          const now = Date.now();
          st.strikes.push({ lat, lon, bornMs: now });
          if (st.strikes.length > MAX_STRIKES) st.strikes.shift();
          st.strikeTimestamps.push(now);
        } catch (_e) {}
      };
      ws.onclose = ws.onerror = () => {
        st.wsConnected = false;
        st.ws = null;
        if (st.showLightning && !st.wsRetryTimer) {
          st.wsRetryTimer = setTimeout(() => { st.wsRetryTimer = null; connectBlitzortungWS(); }, 7000);
        }
      };
    } catch (_e) { st.ws = null; }
  }

  function disconnectBlitzortungWS() {
    if (st.wsRetryTimer) { clearTimeout(st.wsRetryTimer); st.wsRetryTimer = null; }
    if (st.ws) { try { st.ws.close(); } catch (_e) {} st.ws = null; }
    st.wsConnected = false;
  }

  function updateLightningPulses(nowMs) {
    if (!st.showLightning || !st.ltgPointsMesh) return;
    const cutoff = nowMs - 60000;
    while (st.strikeTimestamps.length > 0 && st.strikeTimestamps[0] < cutoff) st.strikeTimestamps.shift();
    st.strikeCountMin = st.strikeTimestamps.length;

    const lifeMs = 15 * 60 * 1000.0;
    while (st.strikes.length > 0 && nowMs - st.strikes[0].bornMs > lifeMs) st.strikes.shift();

    const pN = new THREE.Vector3(), pT1 = new THREE.Vector3(), pT2 = new THREE.Vector3(), pUp = new THREE.Vector3(0, 1, 0);
    const segs = 32;
    let rOff = 0, rAgeOff = 0, ringCount = 0;

    for (let i = 0; i < MAX_STRIKES; i++) {
      if (i < st.strikes.length) {
        const s = st.strikes[i];
        const age = Math.min(1.0, (nowMs - s.bornMs) / lifeMs);
        latLonToVector3(s.lat, s.lon, R_LTG, _tmpV);
        strikePosBuf[i*3] = _tmpV.x; strikePosBuf[i*3+1] = _tmpV.y; strikePosBuf[i*3+2] = _tmpV.z;
        strikeAgeBuf[i] = age;

        // Expanding shock ring for fresh strikes (< 2.6s old)
        const rAge = Math.min(1.0, (nowMs - s.bornMs) / 2600.0);
        if (rAge < 1.0 && ringCount < MAX_RINGS) {
          ringCount++;
          pN.copy(_tmpV).normalize();
          if (Math.abs(pN.y) > 0.9) pUp.set(1, 0, 0); else pUp.set(0, 1, 0);
          pT1.crossVectors(pUp, pN).normalize();
          pT2.crossVectors(pN, pT1).normalize();
          const rad = 0.25 + rAge * 1.95;
          for (let k = 0; k < segs; k++) {
            const a0 = (k / segs) * Math.PI * 2, a1 = ((k + 1) / segs) * Math.PI * 2;
            const c0 = Math.cos(a0) * rad, s0 = Math.sin(a0) * rad;
            const c1 = Math.cos(a1) * rad, s1 = Math.sin(a1) * rad;
            strikeRingPos[rOff++] = _tmpV.x + pT1.x*c0 + pT2.x*s0;
            strikeRingPos[rOff++] = _tmpV.y + pT1.y*c0 + pT2.y*s0;
            strikeRingPos[rOff++] = _tmpV.z + pT1.z*c0 + pT2.z*s0;
            strikeRingPos[rOff++] = _tmpV.x + pT1.x*c1 + pT2.x*s1;
            strikeRingPos[rOff++] = _tmpV.y + pT1.y*c1 + pT2.y*s1;
            strikeRingPos[rOff++] = _tmpV.z + pT1.z*c1 + pT2.z*s1;
            strikeRingAge[rAgeOff++] = rAge;
            strikeRingAge[rAgeOff++] = rAge;
          }
        }
      } else {
        strikeAgeBuf[i] = -1.0;
      }
    }
    while (rAgeOff < strikeRingAge.length) strikeRingAge[rAgeOff++] = -1.0;

    st.ltgPointsMesh.geometry.attributes.position.needsUpdate = true;
    st.ltgPointsMesh.geometry.attributes.aAge.needsUpdate = true;
    st.ltgRingMesh.geometry.attributes.position.needsUpdate = true;
    st.ltgRingMesh.geometry.attributes.aAge.needsUpdate = true;
  }

  // ==========================================================================
  // 3. CONVECTIVE THERMODYNAMICS & SHEAR (CAPE, CIN, 0-6KM SHEAR, 0-1KM SRH, STP)
  // ==========================================================================
  function rebuildConvTexture() {
    if (!st.cape) return;
    const N = st.W * st.H, rgba = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) {
      const p = i * 4;
      rgba[p]   = Math.round(Math.max(0, Math.min(1, st.stp[i] / 6.0)) * 255);      // R = STP (0..6)
      rgba[p+1] = Math.round(Math.max(0, Math.min(1, st.cape[i] / 4000.0)) * 255);  // G = CAPE (0..4000 J/kg)
      rgba[p+2] = Math.round(Math.max(0, Math.min(1, st.shr6[i] / 80.0)) * 255);    // B = 0-6km Shear (0..80 kt)
      rgba[p+3] = Math.round(Math.max(0, Math.min(1, st.srh1[i] / 450.0)) * 255);   // A = 0-1km SRH (0..450)
    }
    // If CIN mode active, pack CIN into B temporarily via uniform check or separate DataTexture
    if (!st.convTex) {
      st.convTex = new THREE.DataTexture(rgba, st.W, st.H, THREE.RGBAFormat, THREE.UnsignedByteType);
      st.convTex.wrapS = THREE.RepeatWrapping; st.convTex.wrapT = THREE.ClampToEdgeWrapping;
      st.convTex.minFilter = THREE.LinearFilter; st.convTex.magFilter = THREE.LinearFilter;
      st.convTex.flipY = false; st.convTex.needsUpdate = true;
    } else {
      st.convTex.image.data.set(rgba);
      st.convTex.needsUpdate = true;
    }

    const cinBuf = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) {
      const v = Math.round(Math.max(0, Math.min(1, Math.abs(st.cin[i]) / 300.0)) * 255);
      cinBuf[i*4] = v; cinBuf[i*4+1] = v; cinBuf[i*4+2] = v; cinBuf[i*4+3] = 255;
    }
    if (!st.cinTex) {
      st.cinTex = new THREE.DataTexture(cinBuf, st.W, st.H, THREE.RGBAFormat, THREE.UnsignedByteType);
      st.cinTex.wrapS = THREE.RepeatWrapping; st.cinTex.wrapT = THREE.ClampToEdgeWrapping;
      st.cinTex.minFilter = THREE.LinearFilter; st.cinTex.magFilter = THREE.LinearFilter;
      st.cinTex.flipY = false; st.cinTex.needsUpdate = true;
    } else {
      st.cinTex.image.data.set(cinBuf);
      st.cinTex.needsUpdate = true;
    }
  }

  function ensureConvMesh() {
    rebuildConvTexture();
    if (st.convMesh) return;
    st.convMat = new THREE.ShaderMaterial({
      uniforms: { uConvMap: { value: st.convTex }, uCinMap: { value: st.cinTex }, uMode: { value: 0.0 }, uLightBasemap: { value: 0.0 } },
      vertexShader: `varying vec2 vUv; varying vec3 vWp; varying vec3 vWn; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vWp=wp.xyz; vWn=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: `
        uniform sampler2D uConvMap; uniform sampler2D uCinMap; uniform float uMode; uniform float uLightBasemap;
        varying vec2 vUv; varying vec3 vWp; varying vec3 vWn;
        vec3 rampHot(float t){
          vec3 c0=vec3(0.08,0.88,0.62), c1=vec3(0.98,0.86,0.16), c2=vec3(1.0,0.34,0.14), c3=vec3(1.0,0.12,0.68), c4=vec3(1.0,1.0,1.0);
          return t<0.25?mix(c0,c1,t/0.25):t<0.55?mix(c1,c2,(t-0.25)/0.30):t<0.82?mix(c2,c3,(t-0.55)/0.27):mix(c3,c4,(t-0.82)/0.18);
        }
        void main(){
          float ndotv = dot(normalize(vWn), normalize(cameraPosition - vWp));
          if (ndotv <= 0.015) discard;
          vec4 s = texture2D(uConvMap, vUv);
          float v = 0.0; float thr = 0.10;
          if (uMode < 0.5) { v = s.r; thr = 0.08; }         // STP (>= 0.5)
          else if (uMode < 1.5) { v = s.g; thr = 0.09; }    // CAPE (>= 360 J/kg)
          else if (uMode < 2.5) { v = s.b; thr = 0.35; }    // 0-6km Shear (>= 28 kt)
          else if (uMode < 3.5) { v = s.a; thr = 0.22; }    // 0-1km SRH (>= 100)
          else { v = texture2D(uCinMap, vUv).r; thr = 0.14; } // CIN (|CIN| >= 42)
          float m = smoothstep(thr, 0.92, v);
          if (m <= 0.015) discard;
          vec3 col = (uMode > 3.5) ? mix(vec3(0.22,0.52,0.96), vec3(0.62,0.22,1.0), m) : rampHot(m);
          gl_FragColor = vec4(col, (0.20 + 0.46 * m) * (1.0 - 0.15 * uLightBasemap) * smoothstep(0.015, 0.20, ndotv));
        }`,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.FrontSide
    });
    st.convMesh = new THREE.Mesh(new THREE.SphereGeometry(R_CONV, 256, 192), st.convMat);
    st.convMesh.renderOrder = 47;
    st.convMesh.visible = false;
    st.rootGroup.add(st.convMesh);
  }

  async function loadConvectiveGrid(force = false) {
    if (st.convLoading || (!force && st.convLoaded)) return;
    st.convLoading = true;
    try {
      const [br, mr] = await Promise.all([
        fetch("./assets/weather/convective_grid.bin", { cache: "no-store" }),
        fetch("./assets/weather/convective_manifest.json", { cache: "no-store" }).catch(() => null)
      ]);
      if (!br.ok) throw new Error(`HTTP ${br.status}`);
      const ab = await br.arrayBuffer(), hdr = new Uint32Array(ab, 0, 4);
      if (hdr[0] !== 0x434E5631) throw new Error("Invalid CNV1 header");
      const W = hdr[1], H = hdr[2], ch = hdr[3] || 5, body = new Int16Array(ab, 16), N = W * H;
      st.W = W; st.H = H;
      st.cape = new Float32Array(N); st.cin = new Float32Array(N);
      st.shr6 = new Float32Array(N); st.srh1 = new Float32Array(N); st.stp = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const b = i * ch;
        st.cape[i] = body[b];
        st.cin[i]  = body[b + 1];
        st.shr6[i] = body[b + 2] / 10.0;
        st.srh1[i] = body[b + 3];
        st.stp[i]  = body[b + 4] / 100.0;
      }
      if (mr && mr.ok) st.convManifest = await mr.json();
      if (force && st.convLoaded) { rebuildConvTexture(); } else { ensureConvMesh(); }
      st.convLoaded = true;
      updatePillStatus();
      console.log(`[SEVERE REV 12.1] Loaded ${W}x${H} convective grid (Max CAPE=${st.convManifest?.maxCapeJkg||"?"} J/kg, Max STP=${st.convManifest?.maxStp||"?"})`);
    } catch (err) {
      console.error("[SEVERE REV 12.1] Convective load error:", err);
    } finally {
      st.convLoading = false;
    }
  }

  async function syncLiveConvectiveViewport() {
    if (!st.convLoaded || st.convSyncing) return;
    const cs = typeof getCameraState === "function" ? getCameraState() : null;
    if (!cs) return;
    st.convSyncing = true;
    const btn = document.getElementById("btn-sev-sync");
    if (btn) btn.textContent = "⏳ Syncing...";
    try {
      const alt = Math.exp(cs.logAlt || 0), hs = Math.min(20, Math.max(5, alt * 0.65)), N = 7;
      const latMin = Math.max(-72, cs.lat - hs), latMax = Math.min(72, cs.lat + hs);
      const lonHalf = Math.min(32, hs * 1.4 / Math.max(0.25, Math.cos(cs.lat * DEG2RAD)));
      const qLats = [], qLons = [];
      for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
        let lo = cs.lon - lonHalf + (ix / (N - 1)) * lonHalf * 2;
        if (lo < -180) lo += 360; if (lo >= 180) lo -= 360;
        qLats.push((latMin + (iy / (N - 1)) * (latMax - latMin)).toFixed(1));
        qLons.push(lo.toFixed(1));
      }
      const vars = "cape,convective_inhibition,wind_speed_10m,wind_direction_10m,wind_speed_925hPa,wind_direction_925hPa,wind_speed_850hPa,wind_direction_850hPa,wind_speed_500hPa,wind_direction_500hPa";
      const resp = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${qLats.join(",")}&longitude=${qLons.join(",")}&hourly=${vars}&wind_speed_unit=ms&forecast_hours=1&timezone=GMT`, { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json(), items = Array.isArray(json) ? json : [json];
      const dLat = (latMax - latMin) / (N - 1), dLon = (lonHalf * 2) / (N - 1);
      const uv = (s, d) => [-s * Math.sin(d * DEG2RAD), -s * Math.cos(d * DEG2RAD)];
      for (let k = 0; k < items.length; k++) {
        const hr = items[k]?.hourly; if (!hr) continue;
        const cape = Math.max(0, hr.cape?.[0] ?? 0), cin = Math.min(0, hr.convective_inhibition?.[0] ?? 0);
        const [u0, v0] = uv(hr.wind_speed_10m?.[0] ?? 0, hr.wind_direction_10m?.[0] ?? 0);
        const [u9, v9] = uv(hr.wind_speed_925hPa?.[0] ?? 0, hr.wind_direction_925hPa?.[0] ?? 0);
        const [u8, v8] = uv(hr.wind_speed_850hPa?.[0] ?? 0, hr.wind_direction_850hPa?.[0] ?? 0);
        const [u5, v5] = uv(hr.wind_speed_500hPa?.[0] ?? 0, hr.wind_direction_500hPa?.[0] ?? 0);
        const du6 = u5 - u0, dv6 = v5 - v0, shrMs = Math.hypot(du6, dv6), shrKt = shrMs * MS_TO_KT;
        const lat = parseFloat(qLats[k]), hemi = lat >= 0 ? 1 : -1;
        const um = 0.25*(u0+u9+u8+u5), vm = 0.25*(v0+v9+v8+v5);
        const cx = shrMs > 1 ? um + hemi*7.5*(dv6/shrMs) : um, cy = shrMs > 1 ? vm - hemi*7.5*(du6/shrMs) : vm;
        const sr0x=u0-cx, sr0y=v0-cy, sr1x=u9-cx, sr1y=v9-cy, sr2x=0.65*u9+0.35*u8-cx, sr2y=0.65*v9+0.35*v8-cy;
        const srh = Math.max(0, Math.min(900, ((sr0x*sr1y - sr0y*sr1x) + (sr1x*sr2y - sr1y*sr2x)) * (-hemi)));
        const stp = (cape < 100 || shrMs < 12.5 || cin < -200) ? 0 : Math.min(15, (cape/1500)*(srh/150)*Math.min(1.5,shrMs/20)*(cin >= -50 ? 1 : Math.max(0,(200+cin)/150)));
        const rR = Math.max(1, Math.ceil(dLat*0.55/2)), cR = Math.max(1, Math.ceil(dLon*0.55/2));
        const cr = Math.round((lat + 90)/2), cc = Math.round((parseFloat(qLons[k]) + 180)/2) % st.W;
        for (let dr = -rR; dr <= rR; dr++) {
          const rr = cr + dr; if (rr < 1 || rr >= st.H - 1) continue;
          for (let dc = -cR; dc <= cR; dc++) {
            const idx = rr*st.W + ((cc + dc + st.W) % st.W);
            const w = Math.exp(-0.5*((dr*dr)/(rR*rR+0.5) + (dc*dc)/(cR*cR+0.5))) * 0.85;
            st.cape[idx]=st.cape[idx]*(1-w)+cape*w; st.cin[idx]=st.cin[idx]*(1-w)+cin*w;
            st.shr6[idx]=st.shr6[idx]*(1-w)+shrKt*w; st.srh1[idx]=st.srh1[idx]*(1-w)+srh*w; st.stp[idx]=st.stp[idx]*(1-w)+stp*w;
          }
        }
      }
      rebuildConvTexture();
    } catch (_e) {}
    finally { st.convSyncing = false; if (btn) btn.textContent = "↻ Sync"; }
  }

  // ==========================================================================
  // 4. SPC OUTLOOKS (DAY 1-3 + DAY 4-8), MESOSCALE DISCUSSIONS & IEM LSRs
  // ==========================================================================
  function clearGroup(grp) {
    while (grp.children.length > 0) {
      const ch = grp.children.pop();
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material) { if (ch.material.map) ch.material.map.dispose(); ch.material.dispose(); }
    }
  }

  function addGeoJsonPolygonFeatureToGroup(grp, geom, fillHex, strokeHex, radius, renderOrder, fillOpacity = 0.24, dashed = false) {
    if (!geom || !geom.coordinates) return [];
    const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.type === "MultiPolygon" ? geom.coordinates : [];
    const ringsOut = [];
    const strokeRgb = hexToRgbNorm(strokeHex);
    const fillCol = new THREE.Color(fillHex);

    for (const poly of polys) {
      const outer = poly[0];
      if (!outer || outer.length < 3) continue;
      ringsOut.push(outer);

      // 3D Outline Loop
      const pts = [];
      for (let i = 0; i < outer.length; i++) {
        pts.push(latLonToVector3(outer[i][1], outer[i][0], radius + 0.012, new THREE.Vector3()));
      }
      const lGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lMat = dashed
        ? new THREE.LineDashedMaterial({ color: new THREE.Color(strokeRgb[0], strokeRgb[1], strokeRgb[2]), dashSize: 0.7, gapSize: 0.4, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false })
        : new THREE.LineBasicMaterial({ color: new THREE.Color(strokeRgb[0], strokeRgb[1], strokeRgb[2]), transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
      const line = new THREE.Line(lGeo, lMat);
      if (dashed) line.computeLineDistances();
      line.renderOrder = renderOrder + 1;
      grp.add(line);

      // Triangulated 3D translucent spherical fill via ShapeUtils
      try {
        const contour2D = outer.map((pt) => new THREE.Vector2(pt[0], pt[1]));
        const holes2D = poly.slice(1).filter((h) => h.length >= 3).map((h) => h.map((pt) => new THREE.Vector2(pt[0], pt[1])));
        const tris = THREE.ShapeUtils.triangulateShape(contour2D, holes2D);
        if (tris && tris.length > 0) {
          const allPts2D = [...contour2D];
          for (const h of holes2D) for (const pt of h) allPts2D.push(pt);
          const vPos = new Float32Array(tris.length * 9);
          let vp = 0;
          const v3 = new THREE.Vector3();
          for (let t = 0; t < tris.length; t++) {
            const [ia, ib, ic] = tris[t];
            for (const idx of [ia, ib, ic]) {
              const p2 = allPts2D[idx];
              latLonToVector3(p2.y, p2.x, radius, v3);
              vPos[vp++] = v3.x; vPos[vp++] = v3.y; vPos[vp++] = v3.z;
            }
          }
          const fGeo = new THREE.BufferGeometry();
          fGeo.setAttribute("position", new THREE.BufferAttribute(vPos, 3));
          const fMat = new THREE.MeshBasicMaterial({ color: fillCol, transparent: true, opacity: fillOpacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
          const fMesh = new THREE.Mesh(fGeo, fMat);
          fMesh.renderOrder = renderOrder;
          grp.add(fMesh);
        }
      } catch (_e) {}
    }
    return ringsOut;
  }

  function addGeoJsonLineToGroup(grp, geom, strokeHex, radius, renderOrder) {
    if (!geom || !geom.coordinates) return;
    const lines = geom.type === "LineString" ? [geom.coordinates] : geom.type === "MultiLineString" ? geom.coordinates : [];
    for (const ln of lines) {
      if (!ln || ln.length < 2) continue;
      const pts = ln.map((pt) => latLonToVector3(pt[1], pt[0], radius, new THREE.Vector3()));
      const lGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lMat = new THREE.LineBasicMaterial({ color: new THREE.Color(strokeHex), transparent: true, opacity: 0.96, depthTest: false, depthWrite: false });
      const mesh = new THREE.Line(lGeo, lMat);
      mesh.renderOrder = renderOrder;
      grp.add(mesh);
    }
  }

  async function refreshSpcAndLsr(force = false) {
    if (!st.showSpc) return;
    if (!force && Date.now() - st.spcLoadedAt < 240000) return;
    const mode = SPC_MODES[st.spcIdx] || SPC_MODES[0];
    st.spcStatus = `Loading ${mode.label} & LSRs...`;
    updatePillStatus();
    clearGroup(st.spcGroup);
    st.spcPolygons = []; st.mcdPolygons = []; st.lsrReports = []; st.lsrPointsMesh = null;

    const baseSpc = "https://mapservices.weather.noaa.gov/vector/rest/services/outlooks/SPC_wx_outlks/MapServer";
    const [outlkRes, mcdRes, lsrRes] = await Promise.all([
      Promise.all(mode.layers.map((lid) =>
        fetch(`${baseSpc}/${lid}/query?where=1%3D1&outFields=*&f=geojson`, { cache: "no-store" })
          .then((r) => r.ok ? r.json() : null).catch(() => null)
      )),
      fetch("https://mesonet.agron.iastate.edu/geojson/spc_mcd.geojson", { cache: "no-store" }).then((r) => r.ok ? r.json() : null).catch(() => null),
      fetch("https://mesonet.agron.iastate.edu/geojson/lsr.py?hours=24&wfo=ALL", { cache: "no-store" })
        .then((r) => r.ok ? r.json() : fetch("https://mesonet.agron.iastate.edu/geojson/lsr.geojson", { cache: "no-store" }).then((r2) => r2.ok ? r2.json() : null))
        .catch(() => null)
    ]);

    let polyCount = 0;
    for (let li = 0; li < outlkRes.length; li++) {
      const fc = outlkRes[li]; if (!fc || !Array.isArray(fc.features)) continue;
      const isCond = (mode.layers.length === 2 && li === 1);
      for (const f of fc.features) {
        const sty = spcCategoryStyle(f.properties);
        const rings = addGeoJsonPolygonFeatureToGroup(st.spcGroup, f.geometry, sty.fill, sty.stroke, R_SPC + li * 0.008, 51 + li, isCond ? 0.15 : 0.25, isCond);
        if (rings.length > 0) {
          st.spcPolygons.push({ rings, label: isCond ? `Cond. Intensity (${sty.label})` : sty.label, color: sty.fill, rank: sty.rank, mode: mode.label });
          polyCount++;
        }
      }
    }

    // Active SPC Mesoscale Discussions (dashed electric-cyan polygons)
    let mcdCount = 0;
    if (mcdRes && Array.isArray(mcdRes.features)) {
      for (const f of mcdRes.features) {
        const rings = addGeoJsonPolygonFeatureToGroup(st.spcGroup, f.geometry, "#06b6d4", "#67e8f9", R_SPC + 0.02, 54, 0.16, true);
        if (rings.length > 0) {
          const p = f.properties || {};
          st.mcdPolygons.push({ rings, num: p.num || p.product_id || "MCD", concerning: p.concerning || "Mesoscale Discussion", watchProb: p.watch_confidence || "" });
          mcdCount++;
        }
      }
    }

    // Live 24-Hour Local Storm Reports (LSRs) as 3D shader points
    if (lsrRes && Array.isArray(lsrRes.features)) {
      const maxLsr = Math.min(1800, lsrRes.features.length);
      const pos = new Float32Array(maxLsr * 3), col = new Float32Array(maxLsr * 3), sz = new Float32Array(maxLsr);
      let cnt = 0;
      for (let i = 0; i < lsrRes.features.length && cnt < maxLsr; i++) {
        const f = lsrRes.features[i], c = f.geometry?.coordinates, p = f.properties || {};
        if (!c || c.length < 2) continue;
        const lon = Number(c[0]), lat = Number(c[1]);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        const sty = lsrStyle(p.type || p.typecode, p.typetext);
        const rgb = hexToRgbNorm(sty.color);
        latLonToVector3(lat, lon, R_LSR, _tmpV);
        pos[cnt*3] = _tmpV.x; pos[cnt*3+1] = _tmpV.y; pos[cnt*3+2] = _tmpV.z;
        col[cnt*3] = rgb[0]; col[cnt*3+1] = rgb[1]; col[cnt*3+2] = rgb[2];
        sz[cnt] = sty.size;
        st.lsrReports.push({
          lat, lon, tag: sty.tag, icon: sty.icon, color: sty.color,
          mag: p.magnitude ?? p.magf ?? "", unit: p.unit || "",
          city: p.city || "", state: p.state || p.st || "",
          remark: p.remark || "", valid: p.valid || p.utc_valid || ""
        });
        cnt++;
      }
      if (cnt > 0) {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(pos.subarray(0, cnt * 3), 3));
        g.setAttribute("aColor", new THREE.BufferAttribute(col.subarray(0, cnt * 3), 3));
        g.setAttribute("aSize", new THREE.BufferAttribute(sz.subarray(0, cnt), 1));
        const m = new THREE.ShaderMaterial({
          vertexShader: `
            attribute vec3 aColor; attribute float aSize; varying vec3 vCol; varying vec3 vWp; varying vec3 vWn;
            void main(){ vCol=aColor; vec4 wp=modelMatrix*vec4(position,1.0); vWp=wp.xyz; vWn=normalize(wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; gl_PointSize = 8.0 * aSize; }`,
          fragmentShader: `
            varying vec3 vCol; varying vec3 vWp; varying vec3 vWn;
            void main(){
              if (dot(normalize(vWn), normalize(cameraPosition - vWp)) <= 0.02) discard;
              float d = length(gl_PointCoord - vec2(0.5));
              if (d > 0.5) discard;
              vec3 c = d > 0.35 ? vec3(0.03, 0.05, 0.10) : vCol;
              gl_FragColor = vec4(c, 0.96);
            }`,
          transparent: true, depthTest: false, depthWrite: false
        });
        st.lsrPointsMesh = new THREE.Points(g, m);
        st.lsrPointsMesh.renderOrder = 59;
        st.lsrPointsMesh.frustumCulled = false;
        st.spcGroup.add(st.lsrPointsMesh);
      }
    }

    st.spcLoadedAt = Date.now();
    st.spcStatus = `${mode.label}: ${polyCount} areas • ${mcdCount} MCD • ${st.lsrReports.length} LSRs`;
    updatePillStatus();
    console.log(`[SEVERE REV 12.1] SPC/LSR loaded: ${st.spcStatus}`);
  }

  // ==========================================================================
  // 5. TROPICAL CYCLONES, WIND RADII, ARRIVAL CONTOURS & STORM SURGE (NHC/nowCOAST)
  // ==========================================================================
  function addCircleOnGlobe(grp, lat, lon, radiusKm, colorHex, sphereR, renderOrder, dashed = false) {
    const segs = 48, pts = [];
    const dLat = radiusKm / 111.32, dLon = dLat / Math.max(0.25, Math.cos(lat * DEG2RAD));
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(latLonToVector3(lat + Math.sin(a) * dLat, lon + Math.cos(a) * dLon, sphereR, new THREE.Vector3()));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = dashed
      ? new THREE.LineDashedMaterial({ color: new THREE.Color(colorHex), dashSize: 0.45, gapSize: 0.3, transparent: true, opacity: 0.92, depthTest: false, depthWrite: false })
      : new THREE.LineBasicMaterial({ color: new THREE.Color(colorHex), transparent: true, opacity: 0.92, depthTest: false, depthWrite: false });
    const ln = new THREE.Line(geo, mat);
    if (dashed) ln.computeLineDistances();
    ln.renderOrder = renderOrder;
    grp.add(ln);
  }

  function renderDemoHurricaneOverlay() {
    // Realistic Atlantic Category 3 demonstration track (used only when user clicks "🌀 Demo" during quiet off-season)
    const track = [
      { lat: 21.8, lon: -66.5, kt: 85,  lbl: "Past -24h (Cat 2 • 85 kt)" },
      { lat: 23.9, lon: -70.4, kt: 100, lbl: "Current Advisory (Cat 3 • 100 kt / 964 mb)" },
      { lat: 26.2, lon: -74.0, kt: 110, lbl: "+24h Forecast (Cat 3 • 110 kt)" },
      { lat: 29.0, lon: -76.8, kt: 115, lbl: "+48h Forecast (Cat 4 • 115 kt)" },
      { lat: 32.4, lon: -78.2, kt: 105, lbl: "+72h Forecast (Cat 3 • 105 kt • Landfall)" },
      { lat: 35.8, lon: -77.1, kt: 65,  lbl: "+96h Forecast (Cat 1 • 65 kt)" }
    ];
    // Forecast Cone polygon
    const leftPts = [], rightPts = [];
    for (let i = 1; i < track.length; i++) {
      const radDeg = 0.45 + (i - 1) * 0.62;
      leftPts.push([track[i].lon - radDeg, track[i].lat - radDeg * 0.3]);
      rightPts.unshift([track[i].lon + radDeg, track[i].lat + radDeg * 0.3]);
    }
    const coneRing = [...leftPts, ...rightPts, leftPts[0]];
    addGeoJsonPolygonFeatureToGroup(st.tropGroup, { type: "Polygon", coordinates: [coneRing] }, "#f43f5e", "#ffffff", R_TROP, 53, 0.22, false);
    addGeoJsonLineToGroup(st.tropGroup, { type: "LineString", coordinates: track.map((p) => [p.lon, p.lat]) }, "#fde047", R_TROP + 0.02, 56);

    // 34 kt / 50 kt / 64 kt Wind Radii rings around current center
    const cur = track[1];
    addCircleOnGlobe(st.tropGroup, cur.lat, cur.lon, 275, "#facc15", R_TROP + 0.015, 55, true);  // 34 kt TS wind swath
    addCircleOnGlobe(st.tropGroup, cur.lat, cur.lon, 145, "#fb923c", R_TROP + 0.018, 55, false); // 50 kt
    addCircleOnGlobe(st.tropGroup, cur.lat, cur.lon, 75,  "#ff2e63", R_TROP + 0.021, 56, false); // 64 kt Hurricane core

    // Coastal Potential Storm Surge Inundation corridor (SC / NC coast)
    const surgePoly = [[[-80.4, 32.1], [-79.2, 32.8], [-77.8, 33.9], [-76.3, 34.8], [-76.8, 35.2], [-78.4, 34.2], [-79.9, 33.1], [-80.7, 32.4], [-80.4, 32.1]]];
    addGeoJsonPolygonFeatureToGroup(st.tropGroup, { type: "Polygon", coordinates: surgePoly }, "#06b6d4", "#67e8f9", R_TROP + 0.01, 54, 0.42, false);

    // Track advisory points
    const pPos = new Float32Array(track.length * 3);
    for (let i = 0; i < track.length; i++) {
      latLonToVector3(track[i].lat, track[i].lon, R_TROP + 0.03, _tmpV);
      pPos[i*3] = _tmpV.x; pPos[i*3+1] = _tmpV.y; pPos[i*3+2] = _tmpV.z;
      st.tropPoints.push({ lat: track[i].lat, lon: track[i].lon, name: "DEMO CYCLONE (Training Preview)", detail: track[i].lbl, kt: track[i].kt });
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const ptM = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xff2e63, size: 11, sizeAttenuation: false, transparent: true, depthTest: false, depthWrite: false }));
    ptM.renderOrder = 60;
    st.tropGroup.add(ptM);
    st.tropPolygons.push({ rings: [coneRing], label: "DEMO Cat-3 Forecast Cone & 34/50/64 kt Wind Radii + Surge", color: "#f43f5e" });
    st.tropStatus = "Demo Cyclone Preview (Cone + 34/50/64kt + Surge)";
  }

  async function refreshTropicalCyclones(force = false) {
    if (!st.showTropical) return;
    if (!force && Date.now() - st.tropLoadedAt < 290000) return;
    clearGroup(st.tropGroup);
    st.tropStorms = []; st.tropPolygons = []; st.tropPoints = [];

    if (st.tropicalDemo) {
      renderDemoHurricaneOverlay();
      st.tropLoadedAt = Date.now();
      updatePillStatus();
      return;
    }

    st.tropStatus = "Checking NOAA NHC / CPHC...";
    updatePillStatus();

    const nhcBase = "https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather/MapServer";
    const [curJson, metaJson] = await Promise.all([
      fetch("https://www.nhc.noaa.gov/CurrentStorms.json", { cache: "no-store" }).then((r) => r.ok ? r.json() : null).catch(() => null),
      fetch(`${nhcBase}?f=json`, { cache: "no-store" }).then((r) => r.ok ? r.json() : null).catch(() => null)
    ]);

    const activeList = Array.isArray(curJson?.activeStorms) ? curJson.activeStorms : [];
    st.tropStorms = activeList;

    let drawnFeatures = 0;
    if (metaJson && Array.isArray(metaJson.layers)) {
      const leafLayers = metaJson.layers.filter((l) => !l.subLayerIds && /Cone|Track|Point|Wind|Watch|Warning|Outlook|Arrival/i.test(l.name || ""));
      // Query active storm layers + 2-day / 7-day tropical weather outlooks in parallel (capped for speed)
      const queries = leafLayers.slice(0, 24).map((l) =>
        fetch(`${nhcBase}/${l.id}/query?where=1%3D1&outFields=*&f=geojson`, { cache: "no-store" })
          .then((r) => r.ok ? r.json() : null)
          .then((fc) => ({ layer: l, fc }))
          .catch(() => null)
      );
      const results = await Promise.all(queries);
      for (const item of results) {
        if (!item || !item.fc || !Array.isArray(item.fc.features) || item.fc.features.length === 0) continue;
        const lname = item.layer.name || "";
        const isCone = /Cone/i.test(lname), isTrack = /Track/i.test(lname), isWind = /Wind|Arrival/i.test(lname), isWarn = /Watch|Warning/i.test(lname);
        for (const f of item.fc.features) {
          const g = f.geometry, p = f.properties || {};
          if (!g) continue;
          if (g.type === "Polygon" || g.type === "MultiPolygon") {
            const fill = isCone ? "#f43f5e" : isWind ? "#facc15" : isWarn ? "#ef4444" : "#fb923c";
            const rings = addGeoJsonPolygonFeatureToGroup(st.tropGroup, g, fill, "#ffffff", R_TROP, 53, isCone ? 0.24 : 0.18, !isCone);
            if (rings.length) st.tropPolygons.push({ rings, label: p.STORMNAME ? `${p.STORMNAME} (${lname})` : lname, color: fill });
            drawnFeatures++;
          } else if (g.type === "LineString" || g.type === "MultiLineString") {
            addGeoJsonLineToGroup(st.tropGroup, g, isWarn ? "#ff2e63" : "#fde047", R_TROP + 0.02, 56);
            drawnFeatures++;
          } else if (g.type === "Point" && Array.isArray(g.coordinates)) {
            const [lon, lat] = g.coordinates;
            st.tropPoints.push({
              lat, lon,
              name: p.STORMNAME || p.STORMTYPE || lname,
              detail: `${p.DATELBL || p.TAU ? `Tau ${p.TAU}h • ` : ""}${p.MAXWIND ? `${p.MAXWIND} kt` : ""} ${p.MSLP ? `• ${p.MSLP} mb` : ""}`.trim(),
              kt: Number(p.MAXWIND || 0)
            });
            drawnFeatures++;
          }
        }
      }
      if (st.tropPoints.length > 0) {
        const pPos = new Float32Array(st.tropPoints.length * 3);
        for (let i = 0; i < st.tropPoints.length; i++) {
          latLonToVector3(st.tropPoints[i].lat, st.tropPoints[i].lon, R_TROP + 0.03, _tmpV);
          pPos[i*3] = _tmpV.x; pPos[i*3+1] = _tmpV.y; pPos[i*3+2] = _tmpV.z;
        }
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
        const pm = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xff2e63, size: 10, sizeAttenuation: false, transparent: true, depthTest: false, depthWrite: false }));
        pm.renderOrder = 60;
        st.tropGroup.add(pm);
      }
    }

    // Add live Storm Surge Risk overlay if active storms exist near US coasts
    if (activeList.length > 0) {
      try {
        const surgeUrl = "https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/StormSurgeRisk/MapServer/export?bbox=-100,18,-64,46&bboxSR=4326&imageSR=4326&size=1024,796&format=png32&transparent=true&f=image";
        const sImg = await loadImgCORS(surgeUrl);
        const sTex = new THREE.Texture(sImg); sTex.needsUpdate = true; sTex.colorSpace = THREE.SRGBColorSpace;
        const sGeo = createCurvedPatchGeometry(THREE, 18, 46, -100, -64, R_TROP + 0.008, 48, 36, latLonToVector3);
        const sMat = new THREE.MeshBasicMaterial({ map: sTex, transparent: true, opacity: 0.72, depthTest: false, depthWrite: false });
        const sMesh = new THREE.Mesh(sGeo, sMat); sMesh.renderOrder = 52;
        st.tropGroup.add(sMesh);
      } catch (_e) {}
    }

    st.tropLoadedAt = Date.now();
    st.tropStatus = activeList.length > 0
      ? `${activeList.length} Active NHC Cyclone(s) • ${drawnFeatures} vectors`
      : `0 Active NHC Cyclones (Basin Quiet • Click 🌀 Demo)`;
    updatePillStatus();
    console.log(`[SEVERE REV 12.1] Tropical loaded: ${st.tropStatus}`);
  }

  // ==========================================================================
  // 6. FLOATING SEVERE & TROPICAL CONTROL PILL (Auto-stacks above other WX pills)
  // ==========================================================================
  let pillEl = document.getElementById("severe-tropical-pill");
  const hudStackEl = document.getElementById("bottom-right-hud-stack");
  if (!pillEl) {
    pillEl = document.createElement("div");
    pillEl.id = "severe-tropical-pill";
    (hudStackEl || document.body).appendChild(pillEl);
  } else if (hudStackEl && pillEl.parentElement !== hudStackEl) {
    hudStackEl.appendChild(pillEl);
  }
  pillEl.innerHTML = `
    <div class="sev-top-row">
      <span style="color:#fb7185; font-weight:800; text-shadow:0 0 8px rgba(251,113,133,0.6);">⛈️ SEVERE &amp; TROPICAL</span>
      <span id="sev-status-readout" style="color:#cbd5e1; font-size:8.9px;">Ready</span>
    </div>
    <div style="display:flex; gap:4px; flex-wrap:wrap; margin-bottom:4px;">
      <button id="btn-sev-mrms-prod" class="zoom-btn-mini" style="width:auto; padding:0 5px; font-size:8.6px; color:#67e8f9; border-color:#06b6d4;" title="Cycle NOAA MRMS 1km Products: CREF / MESH Hail / 0-2km Shear / QPE 1h / QPE 24h">MRMS: CREF 1km</button>
      <button id="btn-sev-conv-param" class="zoom-btn-mini" style="width:auto; padding:0 5px; font-size:8.6px; color:#fde047; border-color:#f59e0b;" title="Cycle Convective Parameters: STP / CAPE / 0-6km Shear / 0-1km SRH / CIN">Param: STP</button>
      <button id="btn-sev-spc-day" class="zoom-btn-mini" style="width:auto; padding:0 5px; font-size:8.6px; color:#fecdd3; border-color:#f43f5e;" title="Cycle Official NOAA SPC Outlooks: Day 1 Cat / Torn / Hail / Wind / Day 2 / Day 3 / Days 4-8">SPC: Day 1 Cat</button>
      <button id="btn-sev-trop-demo" class="zoom-btn-mini" style="width:auto; padding:0 5px; font-size:8.6px; color:#fdba74; border-color:#fb923c;" title="Toggle Hurricane Cone + 34/50/64 kt Wind Radii + Storm Surge Training Preview (useful during quiet off-season)">🌀 Demo</button>
      <button id="btn-sev-fly-conus" class="zoom-btn-mini" style="width:auto; padding:0 5px; font-size:8.6px; color:#bae6fd; border-color:#38bdf8;" title="Center view on CONUS / Atlantic Basin">🎯 US</button>
      <button id="btn-sev-sync" class="zoom-btn-mini" style="width:auto; padding:0 5px; font-size:8.6px; color:#a7f3d0; border-color:#10b981;" title="Force-refresh active MRMS, Lightning, Convective, SPC/LSR & Tropical feeds">↻ Sync</button>
    </div>
    <div id="sev-cursor-readout" style="color:#94a3b8; font-size:9px;">Hover Earth for CAPE/CIN/Shear/SRH/STP, SPC outlooks, LSR storm reports &amp; cyclone tracks.</div>
  `;

  function updatePillStatus() {
    const el = document.getElementById("sev-status-readout");
    if (!el) return;
    const parts = [];
    if (st.showMrms) parts.push(st.mrmsStatus);
    if (st.showGlm) parts.push(st.glmStatus);
    if (st.showLightning) parts.push(`⚡ ${st.strikeCountMin}/min ${st.wsConnected ? "(LIVE)" : "(connecting)"}`);
    if (st.showConv) parts.push(`MaxSTP ${st.convManifest?.maxStp ?? "--"}`);
    if (st.showSpc) parts.push(st.spcStatus);
    if (st.showTropical) parts.push(st.tropStatus);
    el.textContent = parts.slice(0, 2).join(" • ") || "Ready";
  }

  function updatePillPosition() {
    if (!pillEl) return;
    const stack = document.getElementById("bottom-right-hud-stack");
    if (stack && pillEl.parentElement !== stack) stack.appendChild(pillEl);
    window.__layoutGlobesOverlays?.();
  }

  // ==========================================================================
  // 7. ANALYTICAL RAY-SPHERE HOVER TELEMETRY (CAPE/STP, SPC, MCD, LSR, TROPICAL)
  // ==========================================================================
  window.addEventListener("pointermove", (e) => {
    const anyOn = st.showMrms || st.showGlm || st.showLightning || st.showConv || st.showSpc || st.showTropical;
    if (!anyOn) return;
    const isEarthCtx = document.body?.dataset?.uiContext === "EARTH";
    const lc = typeof getLunarCameraState === "function" ? getLunarCameraState() : null;
    if (!isEarthCtx || (lc && lc.focusMode !== "EARTH")) return;
    const now = performance.now(); if (now - st.lastHoverMs < 50) return; st.lastHoverMs = now;

    const hudEl = document.querySelector(".hud-panel"), tt = typeof getTooltipEl === "function" ? getTooltipEl() : null;
    if (e.clientX < (hudEl && !hudEl.classList.contains("minimized") ? 460 : 350) && e.clientY < (hudEl && !hudEl.classList.contains("minimized") ? window.innerHeight : 48)) {
      if (st.hoverActive && tt) { tt.style.display = "none"; st.hoverActive = false; }
      return;
    }

    _ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1, 0.5).unproject(camera);
    _rayO.copy(camera.position); _rayD.copy(_ndc).sub(_rayO).normalize();
    const b = _rayO.dot(_rayD), disc = b * b - (_rayO.dot(_rayO) - R_SPC * R_SPC);
    if (disc < 0) {
      if (st.hoverActive && tt) { tt.style.display = "none"; st.hoverActive = false; }
      return;
    }
    const tHit = -b - Math.sqrt(disc); if (tHit <= 0) return;
    _rayH.copy(_rayO).addScaledVector(_rayD, tHit);
    const { lat, lon } = vector3ToLatLon(_rayH);

    // Check nearest LSR pin
    let nearLsr = null, bestLsrD = 0.85;
    if (st.showSpc && st.lsrReports.length > 0) {
      const cs = typeof getCameraState === "function" ? getCameraState() : null;
      const alt = cs ? Math.exp(cs.logAlt || 0) : 120;
      bestLsrD = Math.min(2.2, Math.max(0.18, alt * 0.015));
      for (let i = 0; i < st.lsrReports.length; i++) {
        const r = st.lsrReports[i];
        const d = Math.hypot(r.lat - lat, (r.lon - lon) * Math.cos(lat * DEG2RAD));
        if (d < bestLsrD) { bestLsrD = d; nearLsr = r; }
      }
    }

    // Check nearest Tropical point
    let nearTrop = null;
    if (st.showTropical && st.tropPoints.length > 0) {
      let bestD = 2.4;
      for (const tp of st.tropPoints) {
        const d = Math.hypot(tp.lat - lat, (tp.lon - lon) * Math.cos(lat * DEG2RAD));
        if (d < bestD) { bestD = d; nearTrop = tp; }
      }
    }

    // Check SPC Outlook / MCD polygon containment
    let hitSpc = null, hitMcd = null;
    if (st.showSpc) {
      for (const poly of st.spcPolygons) {
        for (const ring of poly.rings) {
          if (pointInRing(lon, lat, ring) && (!hitSpc || poly.rank >= hitSpc.rank)) hitSpc = poly;
        }
      }
      for (const mcd of st.mcdPolygons) {
        for (const ring of mcd.rings) if (pointInRing(lon, lat, ring)) hitMcd = mcd;
      }
    }

    const parts = [];
    if (nearLsr) parts.push(`<b style="color:${nearLsr.color};">${nearLsr.icon} LSR ${nearLsr.tag}:</b> ${nearLsr.mag}${nearLsr.unit} ${nearLsr.city}, ${nearLsr.state}`);
    if (nearTrop) parts.push(`<b style="color:#ff2e63;">🌀 ${nearTrop.name}:</b> ${nearTrop.detail}`);
    if (hitSpc) parts.push(`<b style="color:${hitSpc.color};">🎯 ${hitSpc.label}</b>`);
    if (hitMcd) parts.push(`<b style="color:#67e8f9;">MCD #${hitMcd.num}</b>`);
    if (st.showConv && st.convLoaded) {
      const cp = sampleConv(st.cape, lat, lon), cn = sampleConv(st.cin, lat, lon);
      const sh = sampleConv(st.shr6, lat, lon), sr = sampleConv(st.srh1, lat, lon), sp = sampleConv(st.stp, lat, lon);
      parts.push(`<b style="color:#fde047;">STP ${sp.toFixed(1)}</b> • CAPE ${Math.round(cp)} • CIN ${Math.round(cn)} • Shr ${Math.round(sh)}kt • SRH ${Math.round(sr)}`);
    }
    const curEl = document.getElementById("sev-cursor-readout");
    if (curEl && parts.length > 0) curEl.innerHTML = parts.join(" &nbsp;|&nbsp; ");

    const activeStation = typeof getHoveredStation === "function" ? getHoveredStation() : null;
    const otherHover = window.__OCEAN_CURRENTS_STATE?.hoverActive || window.__JET_STREAM_STATE?.hoverActive || window.__SYNOPTIC_DYNAMICS_STATE?.hoverActive;
    if (tt && !activeStation && !otherHover && (nearLsr || nearTrop || hitSpc || hitMcd || (st.showConv && st.convLoaded))) {
      st.hoverActive = true; tt.style.display = "block"; tt.style.left = e.clientX + "px"; tt.style.right = "auto";
      tt.style.top = Math.max(18, Math.min(window.innerHeight - 210, e.clientY)) + "px"; tt.style.bottom = "auto";
      tt.style.transform = e.clientX < 320 ? "translate(18px,-12px)" : "translate(calc(-100% - 18px),-12px)";

      if (nearLsr) {
        tt.style.borderColor = nearLsr.color;
        tt.innerHTML = `<div class="tt-header"><span class="tt-call" style="color:${nearLsr.color};">${nearLsr.icon} LSR: ${nearLsr.tag}</span><span class="tt-freq" style="color:#fde047;">${nearLsr.mag ? `${nearLsr.mag} ${nearLsr.unit}` : nearLsr.state}</span></div>` +
          `<div class="tt-meta"><b>Location:</b> ${nearLsr.city}, ${nearLsr.state} (${nearLsr.lat.toFixed(2)}°, ${nearLsr.lon.toFixed(2)}°)<br/><b>Time:</b> ${nearLsr.valid}<br/><b>Remarks:</b> ${nearLsr.remark || "Reported via NWS LSR"}</div>`;
      } else if (nearTrop) {
        tt.style.borderColor = "#ff2e63";
        tt.innerHTML = `<div class="tt-header"><span class="tt-call" style="color:#ff2e63;">🌀 ${nearTrop.name}</span><span class="tt-freq" style="color:#fde047;">${nearTrop.kt ? `${nearTrop.kt} kt` : "NHC"}</span></div>` +
          `<div class="tt-meta"><b>Advisory:</b> ${nearTrop.detail}<br/><b>Coords:</b> ${nearTrop.lat.toFixed(2)}°, ${nearTrop.lon.toFixed(2)}°</div>`;
      } else {
        const cp = st.convLoaded ? sampleConv(st.cape, lat, lon) : 0;
        const cn = st.convLoaded ? sampleConv(st.cin, lat, lon) : 0;
        const sh = st.convLoaded ? sampleConv(st.shr6, lat, lon) : 0;
        const sr = st.convLoaded ? sampleConv(st.srh1, lat, lon) : 0;
        const sp = st.convLoaded ? sampleConv(st.stp, lat, lon) : 0;
        tt.style.borderColor = hitSpc ? hitSpc.color : "#fb7185";
        tt.innerHTML = `<div class="tt-header"><span class="tt-call" style="color:#fb7185;">⛈️ ${hitSpc ? hitSpc.label : "Convective Environment"}</span><span class="tt-freq" style="color:#fde047;">${lat.toFixed(2)}°, ${lon.toFixed(2)}°</span></div>` +
          `<div class="tt-power-grid">` +
            `<div class="tt-power-box"><span class="tt-power-label">CAPE / CIN</span><span class="tt-power-val" style="color:#fde047;">${Math.round(cp)} / ${Math.round(cn)} J/kg</span></div>` +
            `<div class="tt-power-box"><span class="tt-power-label">0-6k Shear / 0-1k SRH</span><span class="tt-power-val" style="color:#67e8f9;">${Math.round(sh)} kt • ${Math.round(sr)} m²/s²</span></div>` +
          `</div>` +
          `<div class="tt-meta">Significant Tornado Parameter (STP): <b style="color:${sp>=1?"#ff2e63":"#a7f3d0"};">${sp.toFixed(2)}</b>${hitMcd ? ` • <b style="color:#67e8f9;">MCD #${hitMcd.num} (${hitMcd.concerning})</b>` : ""}</div>`;
      }
    } else if (st.hoverActive && tt && !activeStation && !otherHover) {
      tt.style.display = "none"; st.hoverActive = false;
    }
  });

  // ==========================================================================
  // 8. VISIBILITY, ANIMATION LOOP & DELEGATED UI CONTROLS
  // ==========================================================================
  function syncShaderUniforms() {
    const style = typeof getBaseMapStyle === "function" ? getBaseMapStyle() : "sat";
    const isLight = (style === "osm" || style === "topo" || style === "usgs") ? 1.0 : 0.0;
    if (st.convMat) {
      st.convMat.uniforms.uLightBasemap.value = isLight;
      st.convMat.uniforms.uMode.value = st.convIdx;
    }
  }

  function syncVisibility() {
    const isEarthCtx = document.body?.dataset?.uiContext === "EARTH";
    const lc = typeof getLunarCameraState === "function" ? getLunarCameraState() : null;
    const earthActive = isEarthCtx && (!lc || lc.focusMode === "EARTH");
    const anyOn = st.showMrms || st.showGlm || st.showLightning || st.showConv || st.showSpc || st.showTropical;

    st.rootGroup.visible = earthActive && anyOn;
    if (st.mrmsMesh) st.mrmsMesh.visible = earthActive && st.showMrms;
    st.ltgGroup.visible = earthActive && (st.showGlm || st.showLightning);
    if (st.glmMesh) st.glmMesh.visible = earthActive && st.showGlm && Boolean(st.glmTex);
    if (st.ltgPointsMesh) st.ltgPointsMesh.visible = earthActive && st.showLightning;
    if (st.ltgRingMesh) st.ltgRingMesh.visible = earthActive && st.showLightning;
    if (st.convMesh) st.convMesh.visible = earthActive && st.showConv && st.convLoaded;
    st.spcGroup.visible = earthActive && st.showSpc;
    st.tropGroup.visible = earthActive && st.showTropical;

    if (pillEl) {
      pillEl.style.display = (anyOn && earthActive) ? "block" : "none";
      if (anyOn && earthActive) updatePillPosition();
    }
    syncShaderUniforms();
    return earthActive && st.showLightning;
  }

  function tick(nowMs) {
    if (!st.showLightning) { st.rafId = null; syncVisibility(); return; }
    if (syncVisibility()) {
      updateLightningPulses(Date.now());
      if (nowMs - st.lastFrameMs > 2000) { st.lastFrameMs = nowMs; updatePillStatus(); }
    }
    st.rafId = requestAnimationFrame(tick);
  }

  function ensurePeriodicRefresh() {
    const anyLive = st.showMrms || st.showGlm || st.showLightning || st.showSpc || st.showTropical;
    if (anyLive && !st.refreshTimer) {
      st.refreshTimer = setInterval(() => {
        if (st.showMrms) refreshMrmsLayer(false);
        if (st.showGlm) refreshGlmFlashDensity(false);
        if (st.showSpc) refreshSpcAndLsr(false);
        if (st.showTropical && !st.tropicalDemo) refreshTropicalCyclones(false);
      }, 120000);
    } else if (!anyLive && st.refreshTimer) {
      clearInterval(st.refreshTimer); st.refreshTimer = null;
    }
  }

  document.addEventListener("click", (ev) => {
    const t = ev.target; if (!t || typeof t.closest !== "function") return;

    if (t.closest("#btn-wx-mrms")) {
      ev.stopPropagation();
      st.showMrms = !st.showMrms;
      document.getElementById("btn-wx-mrms")?.classList.toggle("mrms-active", st.showMrms);
      if (st.showMrms) refreshMrmsLayer(true);
      syncVisibility(); ensurePeriodicRefresh(); return;
    }
    if (t.closest("#btn-wx-glm")) {
      ev.stopPropagation();
      st.showGlm = !st.showGlm;
      document.getElementById("btn-wx-glm")?.classList.toggle("ltg-active", st.showGlm);
      if (st.showGlm) {
        ensureLightningMeshes();
        refreshGlmFlashDensity(true);
      }
      syncVisibility(); ensurePeriodicRefresh(); return;
    }
    if (t.closest("#btn-wx-lightning")) {
      ev.stopPropagation();
      st.showLightning = !st.showLightning;
      document.getElementById("btn-wx-lightning")?.classList.toggle("ltg-active", st.showLightning);
      if (st.showLightning) {
        ensureLightningMeshes();
        connectBlitzortungWS();
        if (!st.rafId) st.rafId = requestAnimationFrame(tick);
      } else {
        disconnectBlitzortungWS();
      }
      syncVisibility(); ensurePeriodicRefresh(); return;
    }
    if (t.closest("#btn-wx-conv")) {
      ev.stopPropagation();
      st.showConv = !st.showConv;
      document.getElementById("btn-wx-conv")?.classList.toggle("conv-active", st.showConv);
      if (st.showConv && !st.convLoaded) loadConvectiveGrid().then(() => syncVisibility());
      syncVisibility(); return;
    }
    if (t.closest("#btn-wx-spc")) {
      ev.stopPropagation();
      st.showSpc = !st.showSpc;
      document.getElementById("btn-wx-spc")?.classList.toggle("spc-active", st.showSpc);
      if (st.showSpc) refreshSpcAndLsr(true);
      syncVisibility(); ensurePeriodicRefresh(); return;
    }
    if (t.closest("#btn-wx-tropical")) {
      ev.stopPropagation();
      st.showTropical = !st.showTropical;
      document.getElementById("btn-wx-tropical")?.classList.toggle("trop-active", st.showTropical);
      if (st.showTropical) refreshTropicalCyclones(true);
      syncVisibility(); ensurePeriodicRefresh(); return;
    }

    // Pill Sub-Controls
    if (t.closest("#btn-sev-mrms-prod")) {
      ev.stopPropagation();
      st.mrmsIdx = (st.mrmsIdx + 1) % MRMS_PRODUCTS.length;
      const b = document.getElementById("btn-sev-mrms-prod");
      if (b) b.textContent = MRMS_PRODUCTS[st.mrmsIdx].label;
      if (!st.showMrms) { st.showMrms = true; document.getElementById("btn-wx-mrms")?.classList.add("mrms-active"); }
      refreshMrmsLayer(true); syncVisibility(); return;
    }
    if (t.closest("#btn-sev-conv-param")) {
      ev.stopPropagation();
      st.convIdx = (st.convIdx + 1) % CONV_FIELDS.length;
      const b = document.getElementById("btn-sev-conv-param");
      if (b) b.textContent = CONV_FIELDS[st.convIdx].label;
      if (!st.showConv) { st.showConv = true; document.getElementById("btn-wx-conv")?.classList.add("conv-active"); }
      if (!st.convLoaded) loadConvectiveGrid().then(() => syncVisibility());
      else syncVisibility();
      return;
    }
    if (t.closest("#btn-sev-spc-day")) {
      ev.stopPropagation();
      st.spcIdx = (st.spcIdx + 1) % SPC_MODES.length;
      const b = document.getElementById("btn-sev-spc-day");
      if (b) b.textContent = SPC_MODES[st.spcIdx].label;
      if (!st.showSpc) { st.showSpc = true; document.getElementById("btn-wx-spc")?.classList.add("spc-active"); }
      refreshSpcAndLsr(true); syncVisibility(); return;
    }
    if (t.closest("#btn-sev-trop-demo")) {
      ev.stopPropagation();
      st.tropicalDemo = !st.tropicalDemo;
      const b = document.getElementById("btn-sev-trop-demo");
      if (b) b.textContent = st.tropicalDemo ? "🌀 Live NHC" : "🌀 Demo";
      if (!st.showTropical) { st.showTropical = true; document.getElementById("btn-wx-tropical")?.classList.add("trop-active"); }
      refreshTropicalCyclones(true); syncVisibility();
      if (st.tropicalDemo && typeof flyToLatLonAlt === "function") flyToLatLonAlt(28.5, -74.5, 52);
      return;
    }
    if (t.closest("#btn-sev-fly-conus")) {
      ev.stopPropagation();
      if (typeof flyToLatLonAlt === "function") flyToLatLonAlt(38.5, -94.0, 58);
      return;
    }
    if (t.closest("#btn-sev-sync")) {
      ev.stopPropagation();
      if (st.showMrms) refreshMrmsLayer(true);
      if (st.showGlm) refreshGlmFlashDensity(true);
      if (st.showConv) syncLiveConvectiveViewport();
      if (st.showSpc) refreshSpcAndLsr(true);
      if (st.showTropical) refreshTropicalCyclones(true);
      return;
    }
    if (t.closest("#btn-map-osm, #btn-map-sat, #btn-map-topo, #btn-map-usgs, #btn-map-night")) setTimeout(() => syncShaderUniforms(), 40);
    if (t.closest("#btn-wx-ocean, #btn-wx-sst, #btn-wx-jetstream, #btn-wx-500hpa, #btn-wx-mslp, #btn-wx-llj850, #btn-wx-ivt")) setTimeout(() => updatePillPosition(), 45);
  });

  if (document.body) new MutationObserver(() => syncVisibility()).observe(document.body, { attributes: true, attributeFilter: ["data-ui-context"] });
  console.log("[SEVERE REV 12.1] Severe Convective, Tropical & Storm-Scale Engine initialized (MRMS, GOES GLM/Blitzortung, CAPE/STP, SPC/LSR, NHC Tropical).");

  // === [START: SEVERE_HOTRELOAD_REV1214] ===
  if (window.globeDesktopAPI && typeof window.globeDesktopAPI.onRealtimeAssetUpdated === "function") {
    window.globeDesktopAPI.onRealtimeAssetUpdated((ev) => {
      if (ev && ev.id === "convective" && st.convLoaded) {
        loadConvectiveGrid(true).then(() => syncVisibility());
      }
    });
  }
  // === [END: SEVERE_HOTRELOAD_REV1214] ===
}
