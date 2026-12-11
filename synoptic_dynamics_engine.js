/**
 * @file synoptic_dynamics_engine.js
 * @module SynopticDynamicsEngine
 * @description
 * Multi-Level 3D Synoptic & Upper-Air Dynamics Suite (`#btn-wx-500hpa`, `#btn-wx-mslp`,
 * `#btn-wx-llj850`, `#btn-wx-ivt`).
 *
 * Layers & Spherical Radii:
 * 1. `500 hPa` (`R + 0.35..0.37`): Geopotential height marching-squares contours (6-dam + 540 dam
 *    rain/snow threshold) & absolute vorticity / PVA shading.
 * 2. `MSLP / 3h` (`R + 0.06..0.09`): Mean Sea Level Pressure 4 hPa isobars & 3-hour tendency isallobars.
 * 3. `850 hPa LLJ` (`R + 0.16..0.20`): 6,000 Low-Level Jet streamlines, warm/cold advection & 0 °C isotherm.
 * 4. `AR / IVT` (`R + 0.25..0.27`): 7,500 Integrated Vapor Transport moisture streamlines (AR1–AR5) & PWAT.
 */

const DEG2RAD = Math.PI / 180.0, RAD2DEG = 180.0 / Math.PI;
const MS_TO_KT = 1.943844, MS_TO_MPH = 2.236936;
const COMPASS_16 = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];
const degToCompass = (d) => COMPASS_16[Math.round((((d % 360) + 360) % 360) / 22.5) % 16];

function classifyAR(ivt) {
  if (ivt >= 1250) return { tag: "AR5 (Exceptional)", color: "#ffffff" };
  if (ivt >= 1000) return { tag: "AR4 (Extreme)",     color: "#f472b6" };
  if (ivt >= 750)  return { tag: "AR3 (Strong)",      color: "#c084fc" };
  if (ivt >= 500)  return { tag: "AR2 (Moderate)",    color: "#38bdf8" };
  if (ivt >= 250)  return { tag: "AR1 (Weak AR)",     color: "#34d399" };
  return { tag: "Background Moisture", color: "#94a3b8" };
}

function specificHumidity(tempC, rhPct, pHpa) {
  const es = 6.112 * Math.exp((17.67 * tempC) / (tempC + 243.5));
  const e = Math.max(0, Math.min(100, rhPct)) * 0.01 * es;
  return Math.max(0, Math.min(0.045, (0.622 * e) / Math.max(1.0, pHpa - 0.378 * e)));
}

const MS_TABLE = [
  [], [[3,0]], [[0,1]], [[3,1]], [[1,2]], [[3,2],[0,1]], [[0,2]], [[3,2]],
  [[2,3]], [[0,2]], [[3,0],[1,2]], [[1,2]], [[1,3]], [[0,1]], [[3,0]], []
];

export function initSynopticDynamicsEngine(api) {
  const {
    THREE, globeGroup, camera, R_BASE_GLOBE,
    latLonToVector3, vector3ToLatLon,
    getCameraState, getLunarCameraState, getBaseMapStyle,
    getTooltipEl, getHoveredStation, flyToLatLonAlt
  } = api;

  const R_MSLP_HEAT = R_BASE_GLOBE + 0.06, R_MSLP_ISO = R_BASE_GLOBE + 0.09;
  const R_850_HEAT  = R_BASE_GLOBE + 0.16, R_850_ISO  = R_BASE_GLOBE + 0.18, R_850_FLOW = R_BASE_GLOBE + 0.20;
  const R_IVT_HEAT  = R_BASE_GLOBE + 0.25, R_IVT_FLOW = R_BASE_GLOBE + 0.27;
  const R_500_HEAT  = R_BASE_GLOBE + 0.35, R_500_ISO  = R_BASE_GLOBE + 0.37;

  const st = {
    rev: "12.0",
    loaded: false, loading: false, syncing: false,
    show500: false, showMslp: false, show850: false, showIvt: false,
    mode500: "VORT",
    mode850: "ADV",
    modeIvt: "IVT",
    W: 180, H: 91,
    z500: null, vort500: null, pva500: null,
    mslp: null, dp3h: null,
    t850: null, u850: null, v850: null, tadv850: null,
    ivtu: null, ivtv: null, pwat: null,
    lljPool: null, ivtPool: null,
    manifest: null,
    rootGroup: new THREE.Group(),
    tex500: null, mat500Heat: null, mesh500Heat: null, mesh500Iso: null,
    texMslp: null, matMslpHeat: null, meshMslpHeat: null, meshMslpIso: null, meshIsallobar: null,
    tex850: null, mat850Heat: null, mesh850Heat: null, mesh850Iso: null, lljStream: null,
    texIvt: null, matIvtHeat: null, meshIvtHeat: null, ivtStream: null,
    contourMat: null,
    rafId: null, lastFrameMs: 0, lastHoverMs: 0, hoverActive: false
  };
  st.rootGroup.name = "SynopticUpperAirDynamicsGroup";
  st.rootGroup.visible = false;
  globeGroup.add(st.rootGroup);
  window.__SYNOPTIC_DYNAMICS_STATE = st;

  const _tmpV = new THREE.Vector3(), _rayO = new THREE.Vector3(), _rayD = new THREE.Vector3(), _rayH = new THREE.Vector3(), _ndc = new THREE.Vector3();

  function sampleField(arr, lat, lon) {
    if (!arr) return 0;
    const W = st.W, H = st.H;
    let l = lon; if (l < -180) l += 360; else if (l >= 180) l -= 360;
    const cl = lat < -88 ? -88 : (lat > 88 ? 88 : lat);
    const fx = ((l + 180) / 360) * W, fy = ((cl + 90) / 180) * (H - 1);
    const x0 = Math.floor(fx) % W, x1 = (x0 + 1) % W;
    const y0 = Math.max(0, Math.min(H - 1, Math.floor(fy))), y1 = Math.max(0, Math.min(H - 1, y0 + 1));
    const tx = fx - Math.floor(fx), ty = fy - y0;
    const w00 = (1-tx)*(1-ty), w10 = tx*(1-ty), w01 = (1-tx)*ty, w11 = tx*ty;
    return arr[y0*W+x0]*w00 + arr[y0*W+x1]*w10 + arr[y1*W+x0]*w01 + arr[y1*W+x1]*w11;
  }

  function getContourMaterial() {
    if (!st.contourMat) {
      st.contourMat = new THREE.ShaderMaterial({
        uniforms: { uLightBasemap: { value: 0.0 } },
        vertexShader: `
          attribute vec3 aColor;
          attribute float aAlpha;
          attribute float aDash;
          varying vec3 vColor;
          varying float vAlpha;
          varying float vDash;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          void main() {
            vColor = aColor;
            vAlpha = aAlpha;
            vDash = aDash;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vWorldNormal = normalize(wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fragmentShader: `
          uniform float uLightBasemap;
          varying vec3 vColor;
          varying float vAlpha;
          varying float vDash;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          void main() {
            float ndotv = dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos));
            if (ndotv <= 0.025) discard;
            if (vDash > 0.0 && fract(vDash * 0.42) > 0.54) discard;
            vec3 col = mix(vColor, vColor * 0.68, uLightBasemap * 0.45);
            gl_FragColor = vec4(col, vAlpha * smoothstep(0.025, 0.16, ndotv));
          }`,
        transparent: true, depthTest: false, depthWrite: false
      });
    }
    return st.contourMat;
  }

  function buildMarchingSquaresLineSegments(grid, levelsSpec, radius, renderOrder) {
    const W = st.W, H = st.H;
    const dLat = 180.0 / (H - 1), dLon = 360.0 / W;
    const pos = [], col = [], alp = [], dsh = [];
    const pA = new THREE.Vector3(), pB = new THREE.Vector3();

    const edgePt = (e, r, c, v00, v10, v11, v01, thr) => {
      let t = 0.5, la = 0, lo = 0;
      const lat0 = -90.0 + r * dLat, lon0 = -180.0 + c * dLon;
      if (e === 0) { t = (thr - v00) / ((v10 - v00) || 1e-6); la = lat0; lo = lon0 + t * dLon; }
      else if (e === 1) { t = (thr - v10) / ((v11 - v10) || 1e-6); la = lat0 + t * dLat; lo = lon0 + dLon; }
      else if (e === 2) { t = (thr - v01) / ((v11 - v01) || 1e-6); la = lat0 + dLat; lo = lon0 + t * dLon; }
      else { t = (thr - v00) / ((v01 - v00) || 1e-6); la = lat0 + t * dLat; lo = lon0; }
      if (lo >= 180.0) lo -= 360.0;
      return [la, lo];
    };

    for (let li = 0; li < levelsSpec.length; li++) {
      const { val, rgb, alpha, dashed, doubleGlow } = levelsSpec[li];
      for (let r = 2; r < H - 3; r++) {
        const r0 = r * W, r1 = (r + 1) * W;
        for (let c = 0; c < W; c++) {
          const c1 = (c + 1) % W;
          const v00 = grid[r0 + c], v10 = grid[r0 + c1], v11 = grid[r1 + c1], v01 = grid[r1 + c];
          const idx = (v00 >= val ? 1 : 0) | (v10 >= val ? 2 : 0) | (v11 >= val ? 4 : 0) | (v01 >= val ? 8 : 0);
          if (idx === 0 || idx === 15) continue;
          const pairs = MS_TABLE[idx];
          for (let pi = 0; pi < pairs.length; pi++) {
            const [e1, e2] = pairs[pi];
            const [la1, lo1] = edgePt(e1, r, c, v00, v10, v11, v01, val);
            const [la2, lo2] = edgePt(e2, r, c, v00, v10, v11, v01, val);
            latLonToVector3(la1, lo1, radius, pA);
            latLonToVector3(la2, lo2, radius, pB);
            if (pA.distanceToSquared(pB) > 220.0) continue;
            const segLen = pA.distanceTo(pB);
            const d0 = dashed ? ((r * 3.1 + c * 1.7) % 10.0) : -1.0;
            const d1 = dashed ? (d0 + segLen) : -1.0;
            pos.push(pA.x, pA.y, pA.z, pB.x, pB.y, pB.z);
            col.push(rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2]);
            alp.push(alpha, alpha);
            dsh.push(d0, d1);
            if (doubleGlow) {
              const rHi = radius + 0.05;
              latLonToVector3(la1 + 0.08, lo1, rHi, pA);
              latLonToVector3(la2 + 0.08, lo2, rHi, pB);
              pos.push(pA.x, pA.y, pA.z, pB.x, pB.y, pB.z);
              col.push(rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2]);
              alp.push(alpha * 0.72, alpha * 0.72);
              dsh.push(d0, d1);
            }
          }
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("aColor", new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute("aAlpha", new THREE.Float32BufferAttribute(alp, 1));
    geo.setAttribute("aDash", new THREE.Float32BufferAttribute(dsh, 1));
    const mesh = new THREE.LineSegments(geo, getContourMaterial());
    mesh.renderOrder = renderOrder;
    mesh.frustumCulled = false;
    return mesh;
  }

  function createStreamlineLayer(cfg) {
    const { numParticles, trailSegs, radius, renderOrder, minSpdVis, speedScale, colorGlsl, sampleFn, getPoolFn } = cfg;
    const trailPts = trailSegs + 1, vertsPer = trailSegs * 2, totalVerts = numParticles * vertsPer;

    const pLat = new Float32Array(numParticles), pLon = new Float32Array(numParticles);
    const pAge = new Float32Array(numParticles), pMaxAge = new Float32Array(numParticles);
    const tX = new Float32Array(numParticles * trailPts), tY = new Float32Array(numParticles * trailPts);
    const tZ = new Float32Array(numParticles * trailPts), tSpd = new Float32Array(numParticles * trailPts);
    const posBuf = new Float32Array(totalVerts * 3), spdBuf = new Float32Array(totalVerts), fadeBuf = new Float32Array(totalVerts);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(posBuf, 3));
    geo.setAttribute("aSpeed", new THREE.BufferAttribute(spdBuf, 1));
    geo.setAttribute("aFade", new THREE.BufferAttribute(fadeBuf, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: { uLightBasemap: { value: 0.0 }, uOpacity: { value: 0.92 }, uMinSpd: { value: minSpdVis } },
      vertexShader: `
        attribute float aSpeed; attribute float aFade;
        varying float vSpeed; varying float vFade; varying vec3 vWorldPos; varying vec3 vWorldNormal;
        void main() {
          vSpeed = aSpeed; vFade = aFade;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz; vWorldNormal = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform float uLightBasemap; uniform float uOpacity; uniform float uMinSpd;
        varying float vSpeed; varying float vFade; varying vec3 vWorldPos; varying vec3 vWorldNormal;
        ${colorGlsl}
        void main() {
          if (vFade <= 0.01) discard;
          float ndotv = dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos));
          if (ndotv <= 0.02) discard;
          float gate = smoothstep(uMinSpd * 0.65, uMinSpd * 1.45, vSpeed);
          if (gate <= 0.02) discard;
          vec3 col = mix(rampDark(vSpeed), rampLight(vSpeed), uLightBasemap);
          col = mix(col, vec3(1.0), smoothstep(0.76, 1.0, vFade) * 0.38 * (1.0 - uLightBasemap * 0.5));
          gl_FragColor = vec4(col, vFade * gate * uOpacity * smoothstep(0.02, 0.16, ndotv));
        }`,
      transparent: true, depthTest: false, depthWrite: false
    });

    const mesh = new THREE.LineSegments(geo, mat);
    mesh.renderOrder = renderOrder;
    mesh.frustumCulled = false;
    mesh.visible = false;
    st.rootGroup.add(mesh);

    const spawn = (i) => {
      const pool = getPoolFn();
      let lat, lon;
      if (pool && pool.length > 0 && Math.random() < 0.88) {
        const cell = pool[(Math.random() * pool.length) | 0];
        const r = (cell / st.W) | 0, c = cell - r * st.W;
        lat = -90.0 + r * 2.0 + (Math.random() - 0.5) * 2.0;
        lon = -180.0 + c * 2.0 + (Math.random() - 0.5) * 2.0;
      } else {
        lat = Math.asin(Math.random() * 1.9 - 0.95) * RAD2DEG;
        lon = Math.random() * 360.0 - 180.0;
      }
      lat = Math.max(-82, Math.min(82, lat));
      if (lon < -180) lon += 360; else if (lon >= 180) lon -= 360;
      pLat[i] = lat; pLon[i] = lon; pAge[i] = 0; pMaxAge[i] = 38 + Math.random() * 54;
      const [, , spd0] = sampleFn(lat, lon);
      latLonToVector3(lat, lon, radius, _tmpV);
      const base = i * trailPts;
      for (let k = 0; k < trailPts; k++) { tX[base+k]=_tmpV.x; tY[base+k]=_tmpV.y; tZ[base+k]=_tmpV.z; tSpd[base+k]=spd0; }
    };

    const seed = () => { for (let i = 0; i < numParticles; i++) { spawn(i); pAge[i] = Math.random() * pMaxAge[i]; } };

    const step = (dtSec) => {
      const cs = typeof getCameraState === "function" ? getCameraState() : null;
      const alt = cs ? Math.exp(cs.logAlt || 0) : 220.0;
      const adv = Math.min(0.05, dtSec) * speedScale * Math.min(1.6, Math.max(0.14, alt / 135.0));
      const invSegs = 1.0 / trailSegs;
      for (let i = 0; i < numParticles; i++) {
        pAge[i] += 1.0;
        let lat = pLat[i], lon = pLon[i];
        const [u1, v1, s1] = sampleFn(lat, lon);
        if (pAge[i] >= pMaxAge[i] || s1 < minSpdVis * 0.35) {
          spawn(i);
        } else {
          const cos1 = Math.max(0.20, Math.cos(lat * DEG2RAD));
          lat = Math.max(-83, Math.min(83, lat + v1 * adv));
          lon += (u1 * adv) / cos1;
          if (lon < -180) lon += 360; else if (lon >= 180) lon -= 360;
          pLat[i] = lat; pLon[i] = lon;
          latLonToVector3(lat, lon, radius, _tmpV);
          const base = i * trailPts;
          for (let k = trailSegs; k >= 1; k--) { tX[base+k]=tX[base+k-1]; tY[base+k]=tY[base+k-1]; tZ[base+k]=tZ[base+k-1]; tSpd[base+k]=tSpd[base+k-1]; }
          tX[base]=_tmpV.x; tY[base]=_tmpV.y; tZ[base]=_tmpV.z; tSpd[base]=s1;
        }
        const lr = pAge[i] / pMaxAge[i], la = lr < 0.14 ? lr/0.14 : lr > 0.84 ? (1-lr)/0.16 : 1.0;
        const base = i * trailPts; let vOff = i * vertsPer;
        for (let k = 0; k < trailSegs; k++) {
          const i0 = base + k, i1 = i0 + 1;
          const x0=tX[i0], y0=tY[i0], z0=tZ[i0], x1=tX[i1], y1=tY[i1], z1=tZ[i1];
          const dx=x0-x1, dy=y0-y1, dz=z0-z1;
          if (dx*dx + dy*dy + dz*dz > 360.0) { fadeBuf[vOff]=0; fadeBuf[vOff+1]=0; vOff+=2; continue; }
          const p0 = vOff * 3;
          posBuf[p0]=x0; posBuf[p0+1]=y0; posBuf[p0+2]=z0; posBuf[p0+3]=x1; posBuf[p0+4]=y1; posBuf[p0+5]=z1;
          spdBuf[vOff]=tSpd[i0]; spdBuf[vOff+1]=tSpd[i1];
          fadeBuf[vOff]=(1-k*invSegs)*la; fadeBuf[vOff+1]=(1-(k+1)*invSegs)*la;
          vOff += 2;
        }
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aSpeed.needsUpdate = true;
      geo.attributes.aFade.needsUpdate = true;
    };

    return { mesh, mat, seed, step };
  }

  function makeDataTex(rgba, prevTex) {
    if (!prevTex) {
      const t = new THREE.DataTexture(rgba, st.W, st.H, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
      t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
      t.flipY = false; t.needsUpdate = true;
      return t;
    }
    prevTex.image.data.set(rgba);
    prevTex.needsUpdate = true;
    return prevTex;
  }

  function rebuildPools() {
    const p850 = [], pIvt = [];
    for (let r = 3; r < st.H - 3; r++) {
      const lw = Math.max(0.25, Math.cos((-90 + r * 2) * DEG2RAD)), ro = r * st.W;
      for (let c = 0; c < st.W; c++) {
        const idx = ro + c;
        const s8 = Math.hypot(st.u850[idx], st.v850[idx]);
        if (s8 >= 9.0) {
          const n = Math.max(1, Math.round((s8 >= 22 ? 6 : s8 >= 15 ? 3 : 1) * lw));
          for (let k = 0; k < n; k++) p850.push(idx);
        }
        const ivt = Math.hypot(st.ivtu[idx], st.ivtv[idx]);
        if (ivt >= 180.0) {
          const n = Math.max(1, Math.round((ivt >= 750 ? 8 : ivt >= 450 ? 5 : ivt >= 250 ? 3 : 1) * lw));
          for (let k = 0; k < n; k++) pIvt.push(idx);
        }
      }
    }
    st.lljPool = new Int32Array(p850);
    st.ivtPool = new Int32Array(pIvt);
  }

  function rebuildTexturesAndContours() {
    const N = st.W * st.H;
    const b500 = new Uint8Array(N * 4), bMslp = new Uint8Array(N * 4);
    const b850 = new Uint8Array(N * 4), bIvt = new Uint8Array(N * 4);

    for (let i = 0; i < N; i++) {
      const p = i * 4;
      const absVort = Math.abs(st.vort500[i]);
      b500[p]   = Math.round(Math.max(0, Math.min(1, absVort / 26.0)) * 255);
      b500[p+1] = Math.round(Math.max(0, Math.min(1, (st.pva500[i] + 80.0) / 160.0)) * 255);
      b500[p+2] = Math.round(Math.max(0, Math.min(1, (st.z500[i] - 480.0) / 120.0)) * 255);
      b500[p+3] = 255;

      bMslp[p]   = Math.round(Math.max(0, Math.min(1, (st.dp3h[i] + 8.0) / 16.0)) * 255);
      bMslp[p+1] = Math.round(Math.max(0, Math.min(1, (st.mslp[i] - 950.0) / 100.0)) * 255);
      bMslp[p+2] = 255; bMslp[p+3] = 255;

      b850[p]   = Math.round(Math.max(0, Math.min(1, (st.tadv850[i] + 3.5) / 7.0)) * 255);
      b850[p+1] = Math.round(Math.max(0, Math.min(1, (st.t850[i] + 32.0) / 64.0)) * 255);
      b850[p+2] = 255; b850[p+3] = 255;

      const ivtMag = Math.hypot(st.ivtu[i], st.ivtv[i]);
      bIvt[p]   = Math.round(Math.max(0, Math.min(1, ivtMag / 1250.0)) * 255);
      bIvt[p+1] = Math.round(Math.max(0, Math.min(1, st.pwat[i] / 75.0)) * 255);
      bIvt[p+2] = 255; bIvt[p+3] = 255;
    }

    st.tex500  = makeDataTex(b500,  st.tex500);
    st.texMslp = makeDataTex(bMslp, st.texMslp);
    st.tex850  = makeDataTex(b850,  st.tex850);
    st.texIvt  = makeDataTex(bIvt,  st.texIvt);

    const replaceMesh = (key, newMesh) => {
      if (st[key]) { st.rootGroup.remove(st[key]); st[key].geometry.dispose(); }
      st[key] = newMesh;
      st[key].visible = false;
      st.rootGroup.add(st[key]);
    };

    const specs500 = [];
    for (let z = 492; z <= 594; z += 6) {
      const is540 = (z === 540), is576 = (z === 576);
      specs500.push({
        val: z,
        rgb: is540 ? [0.15, 0.96, 1.00] : is576 ? [1.00, 0.72, 0.25] : [0.95, 0.96, 1.00],
        alpha: is540 ? 1.00 : is576 ? 0.85 : 0.62,
        dashed: false,
        doubleGlow: is540
      });
    }
    replaceMesh("mesh500Iso", buildMarchingSquaresLineSegments(st.z500, specs500, R_500_ISO, 55));

    const specsMslp = [];
    for (let p = 956; p <= 1048; p += 4) {
      const isLow = p <= 996, isHigh = p >= 1024, isIdx = (p === 1000 || p === 1012);
      specsMslp.push({
        val: p,
        rgb: isLow ? [1.0, 0.42, 0.56] : isHigh ? [0.46, 0.86, 1.0] : [0.92, 0.95, 1.0],
        alpha: isIdx ? 0.95 : 0.72,
        dashed: false,
        doubleGlow: isIdx
      });
    }
    replaceMesh("meshMslpIso", buildMarchingSquaresLineSegments(st.mslp, specsMslp, R_MSLP_ISO, 51));

    const specsDp = [
      { val: -6, rgb: [1.00, 0.14, 0.48], alpha: 0.96, dashed: true, doubleGlow: true },
      { val: -4, rgb: [1.00, 0.30, 0.52], alpha: 0.92, dashed: true, doubleGlow: false },
      { val: -2, rgb: [1.00, 0.58, 0.22], alpha: 0.84, dashed: true, doubleGlow: false },
      { val:  2, rgb: [0.22, 0.85, 1.00], alpha: 0.82, dashed: true, doubleGlow: false },
      { val:  4, rgb: [0.32, 0.62, 1.00], alpha: 0.90, dashed: true, doubleGlow: false },
      { val:  6, rgb: [0.55, 0.52, 1.00], alpha: 0.95, dashed: true, doubleGlow: false }
    ];
    replaceMesh("meshIsallobar", buildMarchingSquaresLineSegments(st.dp3h, specsDp, R_MSLP_ISO + 0.015, 51));

    const specs850 = [
      { val: -16, rgb: [0.45, 0.56, 1.00], alpha: 0.55, dashed: true,  doubleGlow: false },
      { val:  -8, rgb: [0.30, 0.75, 1.00], alpha: 0.65, dashed: true,  doubleGlow: false },
      { val:   0, rgb: [0.18, 0.98, 1.00], alpha: 1.00, dashed: false, doubleGlow: true  },
      { val:   8, rgb: [1.00, 0.78, 0.25], alpha: 0.60, dashed: true,  doubleGlow: false },
      { val:  16, rgb: [1.00, 0.42, 0.22], alpha: 0.65, dashed: true,  doubleGlow: false }
    ];
    replaceMesh("mesh850Iso", buildMarchingSquaresLineSegments(st.t850, specs850, R_850_ISO, 52));
  }

  function ensureMeshes() {
    rebuildPools();
    rebuildTexturesAndContours();

    const sphereVert = `varying vec2 vUv; varying vec3 vWorldPos; varying vec3 vWorldNormal; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vWorldPos=wp.xyz; vWorldNormal=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`;

    if (!st.mesh500Heat) {
      st.mat500Heat = new THREE.ShaderMaterial({
        uniforms: { uMap: { value: st.tex500 }, uMode: { value: 0.0 }, uLightBasemap: { value: 0.0 } },
        vertexShader: sphereVert,
        fragmentShader: `
          uniform sampler2D uMap; uniform float uMode; uniform float uLightBasemap;
          varying vec2 vUv; varying vec3 vWorldPos; varying vec3 vWorldNormal;
          void main() {
            float ndotv = dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos));
            if (ndotv <= 0.015) discard;
            vec4 s = texture2D(uMap, vUv);
            float limb = smoothstep(0.015, 0.20, ndotv);
            vec3 col; float alpha;
            if (uMode < 0.5) {
              float v = s.r;
              float m = smoothstep(0.42, 0.92, v);
              if (m < 0.015) discard;
              vec3 c0 = vec3(0.45, 0.24, 0.95), c1 = vec3(0.98, 0.34, 0.14), c2 = vec3(1.0, 0.88, 0.18), c3 = vec3(1.0, 1.0, 1.0);
              col = m < 0.45 ? mix(c0, c1, m/0.45) : m < 0.80 ? mix(c1, c2, (m-0.45)/0.35) : mix(c2, c3, (m-0.80)/0.20);
              alpha = m * (0.50 - 0.08 * uLightBasemap) * limb;
            } else {
              float pva = (s.g - 0.5) * 160.0;
              float mag = abs(pva);
              if (mag < 10.0) discard;
              float m = smoothstep(10.0, 68.0, mag);
              col = pva > 0.0 ? mix(vec3(0.96, 0.22, 0.65), vec3(1.0, 0.88, 0.22), m) : mix(vec3(0.10, 0.52, 0.98), vec3(0.32, 0.92, 1.0), m);
              alpha = m * 0.54 * limb;
            }
            gl_FragColor = vec4(col, alpha);
          }`,
        transparent: true, depthTest: false, depthWrite: false, side: THREE.FrontSide
      });
      st.mesh500Heat = new THREE.Mesh(new THREE.SphereGeometry(R_500_HEAT, 256, 192), st.mat500Heat);
      st.mesh500Heat.renderOrder = 49; st.mesh500Heat.visible = false; st.rootGroup.add(st.mesh500Heat);
    }

    if (!st.meshMslpHeat) {
      st.matMslpHeat = new THREE.ShaderMaterial({
        uniforms: { uMap: { value: st.texMslp }, uLightBasemap: { value: 0.0 } },
        vertexShader: sphereVert,
        fragmentShader: `
          uniform sampler2D uMap; uniform float uLightBasemap;
          varying vec2 vUv; varying vec3 vWorldPos; varying vec3 vWorldNormal;
          void main() {
            float ndotv = dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos));
            if (ndotv <= 0.015) discard;
            vec4 s = texture2D(uMap, vUv);
            float dp = (s.r - 0.5) * 16.0;
            float mag = abs(dp);
            if (mag < 1.2) discard;
            float m = smoothstep(1.2, 6.0, mag);
            vec3 col = dp < 0.0 ? mix(vec3(1.0, 0.42, 0.16), vec3(1.0, 0.12, 0.48), m) : mix(vec3(0.08, 0.72, 1.0), vec3(0.28, 0.36, 1.0), m);
            gl_FragColor = vec4(col, m * (0.46 - 0.06 * uLightBasemap) * smoothstep(0.015, 0.20, ndotv));
          }`,
        transparent: true, depthTest: false, depthWrite: false, side: THREE.FrontSide
      });
      st.meshMslpHeat = new THREE.Mesh(new THREE.SphereGeometry(R_MSLP_HEAT, 256, 192), st.matMslpHeat);
      st.meshMslpHeat.renderOrder = 46; st.meshMslpHeat.visible = false; st.rootGroup.add(st.meshMslpHeat);
    }

    if (!st.mesh850Heat) {
      st.mat850Heat = new THREE.ShaderMaterial({
        uniforms: { uMap: { value: st.tex850 }, uMode: { value: 0.0 }, uLightBasemap: { value: 0.0 } },
        vertexShader: sphereVert,
        fragmentShader: `
          uniform sampler2D uMap; uniform float uMode; uniform float uLightBasemap;
          varying vec2 vUv; varying vec3 vWorldPos; varying vec3 vWorldNormal;
          void main() {
            float ndotv = dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos));
            if (ndotv <= 0.015) discard;
            vec4 s = texture2D(uMap, vUv);
            float limb = smoothstep(0.015, 0.20, ndotv);
            vec3 col; float alpha;
            if (uMode < 0.5) {
              float adv = (s.r - 0.5) * 7.0;
              float mag = abs(adv);
              if (mag < 0.35) discard;
              float m = smoothstep(0.35, 2.4, mag);
              col = adv > 0.0 ? mix(vec3(1.0, 0.72, 0.14), vec3(1.0, 0.18, 0.32), m) : mix(vec3(0.10, 0.78, 1.0), vec3(0.45, 0.24, 1.0), m);
              alpha = m * 0.48 * limb;
            } else {
              float t = s.g;
              vec3 c0=vec3(0.36,0.16,0.96), c1=vec3(0.08,0.72,1.0), c2=vec3(0.14,0.92,0.56), c3=vec3(1.0,0.82,0.16), c4=vec3(1.0,0.22,0.36);
              col = t<0.25?mix(c0,c1,t/0.25):t<0.50?mix(c1,c2,(t-0.25)/0.25):t<0.75?mix(c2,c3,(t-0.50)/0.25):mix(c3,c4,(t-0.75)/0.25);
              alpha = (0.42 - 0.06 * uLightBasemap) * limb;
            }
            gl_FragColor = vec4(col, alpha);
          }`,
        transparent: true, depthTest: false, depthWrite: false, side: THREE.FrontSide
      });
      st.mesh850Heat = new THREE.Mesh(new THREE.SphereGeometry(R_850_HEAT, 256, 192), st.mat850Heat);
      st.mesh850Heat.renderOrder = 47; st.mesh850Heat.visible = false; st.rootGroup.add(st.mesh850Heat);
    }

    if (!st.meshIvtHeat) {
      st.matIvtHeat = new THREE.ShaderMaterial({
        uniforms: { uMap: { value: st.texIvt }, uMode: { value: 0.0 }, uLightBasemap: { value: 0.0 } },
        vertexShader: sphereVert,
        fragmentShader: `
          uniform sampler2D uMap; uniform float uMode; uniform float uLightBasemap;
          varying vec2 vUv; varying vec3 vWorldPos; varying vec3 vWorldNormal;
          void main() {
            float ndotv = dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos));
            if (ndotv <= 0.015) discard;
            vec4 s = texture2D(uMap, vUv);
            float limb = smoothstep(0.015, 0.20, ndotv);
            vec3 col; float alpha;
            if (uMode < 0.5) {
              float ivt = s.r;
              float m = smoothstep(0.18, 0.85, ivt);
              if (m < 0.015) discard;
              vec3 c1=vec3(0.08,0.88,0.62), c2=vec3(0.06,0.72,1.0), c3=vec3(0.68,0.34,1.0), c4=vec3(1.0,0.28,0.72), c5=vec3(1.0,1.0,1.0);
              col = ivt<0.40?mix(c1,c2,clamp((ivt-0.20)/0.20,0.0,1.0)):ivt<0.60?mix(c2,c3,(ivt-0.40)/0.20):ivt<0.80?mix(c3,c4,(ivt-0.60)/0.20):mix(c4,c5,clamp((ivt-0.80)/0.20,0.0,1.0));
              alpha = (0.24 + 0.44 * m) * limb;
            } else {
              float pw = s.g;
              float m = smoothstep(0.16, 0.88, pw);
              if (m < 0.015) discard;
              vec3 c0=vec3(0.06,0.52,0.86), c1=vec3(0.08,0.92,0.74), c2=vec3(0.98,0.84,0.22), c3=vec3(1.0,0.32,0.64);
              col = pw<0.42?mix(c0,c1,clamp((pw-0.16)/0.26,0.0,1.0)):pw<0.68?mix(c1,c2,(pw-0.42)/0.26):mix(c2,c3,clamp((pw-0.68)/0.25,0.0,1.0));
              alpha = m * (0.52 - 0.08 * uLightBasemap) * limb;
            }
            gl_FragColor = vec4(col, alpha);
          }`,
        transparent: true, depthTest: false, depthWrite: false, side: THREE.FrontSide
      });
      st.meshIvtHeat = new THREE.Mesh(new THREE.SphereGeometry(R_IVT_HEAT, 256, 192), st.matIvtHeat);
      st.meshIvtHeat.renderOrder = 48; st.meshIvtHeat.visible = false; st.rootGroup.add(st.meshIvtHeat);
    }

    if (!st.lljStream) {
      st.lljStream = createStreamlineLayer({
        numParticles: 12000, trailSegs: 8, radius: R_850_FLOW, renderOrder: 53,
        minSpdVis: 10.5, speedScale: 0.45,
        sampleFn: (lat, lon) => {
          const u = sampleField(st.u850, lat, lon), v = sampleField(st.v850, lat, lon);
          return [u, v, Math.hypot(u, v)];
        },
        getPoolFn: () => st.lljPool,
        colorGlsl: `
          vec3 rampDark(float s){ float n=clamp((s-8.0)/24.0,0.0,1.0); return n<0.5?mix(vec3(0.98,0.66,0.16),vec3(1.0,0.34,0.20),n*2.0):mix(vec3(1.0,0.34,0.20),vec3(1.0,0.96,0.65),(n-0.5)*2.0); }
          vec3 rampLight(float s){ float n=clamp((s-8.0)/24.0,0.0,1.0); return mix(vec3(0.76,0.32,0.0),vec3(0.86,0.06,0.14),n); }`
      });
    }

    if (!st.ivtStream) {
      st.ivtStream = createStreamlineLayer({
        numParticles: 7500, trailSegs: 9, radius: R_IVT_FLOW, renderOrder: 54,
        minSpdVis: 210.0, speedScale: 0.018,
        sampleFn: (lat, lon) => {
          const u = sampleField(st.ivtu, lat, lon), v = sampleField(st.ivtv, lat, lon);
          return [u, v, Math.hypot(u, v)];
        },
        getPoolFn: () => st.ivtPool,
        colorGlsl: `
          vec3 rampDark(float s){ float n=clamp((s-200.0)/900.0,0.0,1.0); vec3 c0=vec3(0.14,0.96,0.72),c1=vec3(0.14,0.76,1.0),c2=vec3(0.82,0.40,1.0),c3=vec3(1.0,1.0,1.0); return n<0.35?mix(c0,c1,n/0.35):n<0.70?mix(c1,c2,(n-0.35)/0.35):mix(c2,c3,(n-0.70)/0.30); }
          vec3 rampLight(float s){ float n=clamp((s-200.0)/900.0,0.0,1.0); return mix(vec3(0.02,0.52,0.46),vec3(0.46,0.12,0.82),n); }`
      });
    }

    st.lljStream.seed();
    st.ivtStream.seed();
  }

  async function loadSynopticGrid(force = false) {
    if (st.loading || (!force && st.loaded)) return;
    st.loading = true;
    updatePillSource("Loading synoptic upper-air grid...");
    try {
      const [br, mr] = await Promise.all([
        fetch("./assets/weather/synoptic_grid.bin", { cache: "no-store" }),
        fetch("./assets/weather/synoptic_manifest.json", { cache: "no-store" }).catch(() => null)
      ]);
      if (!br.ok) throw new Error(`HTTP ${br.status}`);
      const ab = await br.arrayBuffer(), hdr = new Uint32Array(ab, 0, 4);
      if (hdr[0] !== 0x53594E31) throw new Error("Invalid SYN1 header");
      const W = hdr[1], H = hdr[2], ch = hdr[3] || 12, body = new Int16Array(ab, 16);
      const N = W * H;
      st.W = W; st.H = H;
      st.z500 = new Float32Array(N); st.vort500 = new Float32Array(N); st.pva500 = new Float32Array(N);
      st.mslp = new Float32Array(N); st.dp3h = new Float32Array(N);
      st.t850 = new Float32Array(N); st.u850 = new Float32Array(N); st.v850 = new Float32Array(N); st.tadv850 = new Float32Array(N);
      st.ivtu = new Float32Array(N); st.ivtv = new Float32Array(N); st.pwat = new Float32Array(N);

      for (let i = 0; i < N; i++) {
        const b = i * ch;
        st.z500[i]    = body[b] / 10.0;
        st.vort500[i] = body[b + 1] / 10.0;
        st.pva500[i]  = body[b + 2] / 100.0;
        st.mslp[i]    = 1000.0 + body[b + 3] / 100.0;
        st.dp3h[i]    = body[b + 4] / 100.0;
        st.t850[i]    = body[b + 5] / 100.0;
        st.u850[i]    = body[b + 6] / 100.0;
        st.v850[i]    = body[b + 7] / 100.0;
        st.tadv850[i] = body[b + 8] / 100.0;
        st.ivtu[i]    = body[b + 9] / 10.0;
        st.ivtv[i]    = body[b + 10] / 10.0;
        st.pwat[i]    = body[b + 11] / 100.0;
      }
      if (mr && mr.ok) st.manifest = await mr.json();
      if (force && st.loaded) { rebuildPools(); rebuildTexturesAndContours(); } else { ensureMeshes(); }
      st.loaded = true;
      refreshPillHeader();
      console.log(
        `[SYNOPTIC REV 12.0] Loaded ${W}x${H} multi-level grid (source="${st.manifest?.shortSource||"Live"}", ` +
        `MSLP=${st.manifest?.minMslpHpa}..${st.manifest?.maxMslpHpa} hPa, MaxLLJ=${st.manifest?.maxLlj850Kt} kt, PeakIVT=${st.manifest?.maxIvtKgMs} kg/m/s)`
      );
    } catch (err) {
      console.error("[SYNOPTIC REV 12.0] Load error:", err);
      updatePillSource("Run scripts/fetch_synoptic_upper_air.py");
    } finally {
      st.loading = false;
    }
  }

  async function syncLiveRegionalSynoptic() {
    if (!st.loaded || st.syncing) return;
    const cs = typeof getCameraState === "function" ? getCameraState() : null;
    if (!cs) return;
    st.syncing = true;
    const btn = document.getElementById("btn-syn-live-sync");
    if (btn) btn.textContent = "⏳ Syncing...";
    try {
      const alt = Math.exp(cs.logAlt || 0), hs = Math.min(22, Math.max(6, alt * 0.65)), N = 7;
      const latMin = Math.max(-78, cs.lat - hs), latMax = Math.min(78, cs.lat + hs);
      const lonHalf = Math.min(34, hs * 1.4 / Math.max(0.25, Math.cos(cs.lat * DEG2RAD)));
      const qLats = [], qLons = [];
      for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
        let lo = cs.lon - lonHalf + (ix / (N - 1)) * lonHalf * 2;
        if (lo < -180) lo += 360; if (lo >= 180) lo -= 360;
        qLats.push((latMin + (iy / (N - 1)) * (latMax - latMin)).toFixed(1));
        qLons.push(lo.toFixed(1));
      }
      const vars = "pressure_msl,geopotential_height_500hPa,temperature_850hPa,relative_humidity_850hPa,wind_speed_850hPa,wind_direction_850hPa,temperature_700hPa,relative_humidity_700hPa,wind_speed_700hPa,wind_direction_700hPa";
      const resp = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${qLats.join(",")}&longitude=${qLons.join(",")}&hourly=${vars}&wind_speed_unit=ms&past_hours=3&forecast_hours=1&timezone=GMT`,
        { cache: "no-store" }
      );
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json(), items = Array.isArray(json) ? json : [json];
      const dLat = (latMax - latMin) / (N - 1), dLon = (lonHalf * 2) / (N - 1);
      let upd = 0, stamp = "";
      for (let k = 0; k < items.length; k++) {
        const hr = items[k]?.hourly; if (!hr || !hr.time?.length) continue;
        const iN = hr.time.length - 1;
        if (!stamp) stamp = String(hr.time[iN]).replace("T", " ") + "Z";
        const mslp = hr.pressure_msl?.[iN], mslp0 = hr.pressure_msl?.[0] ?? mslp;
        const z5 = hr.geopotential_height_500hPa?.[iN];
        const t8 = hr.temperature_850hPa?.[iN], rh8 = hr.relative_humidity_850hPa?.[iN] ?? 55;
        const s8 = hr.wind_speed_850hPa?.[iN], d8 = hr.wind_direction_850hPa?.[iN];
        const t7 = hr.temperature_700hPa?.[iN] ?? (t8 - 9), rh7 = hr.relative_humidity_700hPa?.[iN] ?? 45;
        const s7 = hr.wind_speed_700hPa?.[iN] ?? s8, d7 = hr.wind_direction_700hPa?.[iN] ?? d8;
        if (mslp == null || z5 == null || t8 == null || s8 == null || d8 == null) continue;
        const r8 = d8 * DEG2RAD, u8 = -s8 * Math.sin(r8), v8 = -s8 * Math.cos(r8);
        const r7 = (d7 ?? d8) * DEG2RAD, u7 = -(s7 ?? s8) * Math.sin(r7), v7 = -(s7 ?? s8) * Math.cos(r7);
        const q8 = specificHumidity(t8, rh8, 850), q7 = specificHumidity(t7, rh7, 700);
        const ivtU = ((q8 * u8 * 28000) + (q7 * u7 * 26000)) / 9.80665;
        const ivtV = ((q8 * v8 * 28000) + (q7 * v7 * 26000)) / 9.80665;
        const pw = (q8 * 28000 + q7 * 26000) / 9.80665;

        const rR = Math.max(1, Math.ceil(dLat * 0.55 / 2.0)), cR = Math.max(1, Math.ceil(dLon * 0.55 / 2.0));
        const cr = Math.round((parseFloat(qLats[k]) + 90) / 2.0), cc = Math.round((parseFloat(qLons[k]) + 180) / 2.0) % st.W;
        for (let dr = -rR; dr <= rR; dr++) {
          const rr = cr + dr; if (rr < 1 || rr >= st.H - 1) continue;
          for (let dc = -cR; dc <= cR; dc++) {
            const idx = rr * st.W + ((cc + dc + st.W) % st.W);
            const w = Math.exp(-0.5 * ((dr*dr)/(rR*rR+0.5) + (dc*dc)/(cR*cR+0.5))) * 0.80;
            st.mslp[idx] = st.mslp[idx]*(1-w) + mslp*w;
            st.dp3h[idx] = st.dp3h[idx]*(1-w) + (mslp - mslp0)*w;
            st.z500[idx] = st.z500[idx]*(1-w) + (z5/10.0)*w;
            st.t850[idx] = st.t850[idx]*(1-w) + t8*w;
            st.u850[idx] = st.u850[idx]*(1-w) + u8*w;
            st.v850[idx] = st.v850[idx]*(1-w) + v8*w;
            st.ivtu[idx] = st.ivtu[idx]*(1-w) + ivtU*w;
            st.ivtv[idx] = st.ivtv[idx]*(1-w) + ivtV*w;
            st.pwat[idx] = st.pwat[idx]*(1-w) + pw*w;
            upd++;
          }
        }
      }
      if (upd > 0) {
        rebuildPools();
        rebuildTexturesAndContours();
        syncVisibility();
        updatePillSource(`Live Patch • ${stamp || "Now"}`);
        console.log(`[SYNOPTIC REV 12.0] Regional live synoptic patch applied (${upd} cells)`);
      }
    } catch (err) {
      console.warn("[SYNOPTIC REV 12.0] Live sync skipped:", err);
    } finally {
      st.syncing = false;
      if (btn) btn.textContent = "↻ Live Sync";
    }
  }

  let pillEl = document.getElementById("synoptic-dynamics-pill");
  const hudStackEl = document.getElementById("bottom-right-hud-stack");
  if (!pillEl) {
    pillEl = document.createElement("div");
    pillEl.id = "synoptic-dynamics-pill";
    (hudStackEl || document.body).appendChild(pillEl);
  } else if (hudStackEl && pillEl.parentElement !== hudStackEl) {
    hudStackEl.appendChild(pillEl);
  }
  pillEl.innerHTML = `
    <div class="syn-top-row">
      <span style="color:#34d399; font-weight:800; text-shadow:0 0 8px rgba(52,211,153,0.55);">🌐 SYNOPTIC 3D</span>
      <span id="syn-source-readout" style="color:#cbd5e1; font-size:9px;">Ready</span>
      <div style="display:flex; gap:4px; flex-wrap:wrap; justify-content:flex-end;">
        <button id="btn-syn-mode500" class="zoom-btn-mini" style="width:auto; padding:0 5px; font-size:8.6px; color:#fde047; border-color:#a855f7;" title="Switch 500 hPa Shading between Absolute Vorticity and Positive Vorticity Advection (PVA)">500: Vort</button>
        <button id="btn-syn-mode850" class="zoom-btn-mini" style="width:auto; padding:0 5px; font-size:8.6px; color:#fed7aa; border-color:#fb923c;" title="Switch 850 hPa Shading between Thermal Advection (WAA/CAA) and 850 hPa Temperature">850: WAA/CAA</button>
        <button id="btn-syn-modeivt" class="zoom-btn-mini" style="width:auto; padding:0 5px; font-size:8.6px; color:#a7f3d0; border-color:#22d3ee;" title="Switch Moisture Shading between IVT (AR1-AR5) and Total Precipitable Water (PWAT)">AR: IVT</button>
        <button id="btn-syn-ar-peak" class="zoom-btn-mini" style="width:auto; padding:0 5px; font-size:8.6px; color:#67e8f9; border-color:#38bdf8;" title="Fly camera to the strongest global Atmospheric River (Peak IVT)">🎯 AR Peak</button>
        <button id="btn-syn-live-sync" class="zoom-btn-mini" style="width:auto; padding:0 5px; font-size:8.6px; color:#a7f3d0; border-color:#10b981;" title="Fetch live Open-Meteo synoptic fields for this viewport">↻ Live Sync</button>
      </div>
    </div>
    <div class="syn-legend-row">
      <span style="color:#67e8f9;">540 dam / 0°C</span>
      <span style="color:#fb7185;">-ΔP3h / WAA</span>
      <span style="color:#60a5fa;">+ΔP3h / CAA</span>
      <span style="color:#c084fc;">AR1–AR5 ≥250 IVT</span>
    </div>
    <div id="syn-cursor-readout" style="color:#94a3b8; font-size:9.1px; margin-top:4px;">Hover over Earth for live 500 hPa height/vort, MSLP/3h, 850 hPa LLJ &amp; IVT/PWAT.</div>
  `;

  function updatePillSource(txt) { const el = document.getElementById("syn-source-readout"); if (el) el.textContent = txt; }
  function refreshPillHeader() {
    const m = st.manifest;
    updatePillSource(`${m?.shortSource || "GFS Synoptic"}${m?.maxIvtKgMs ? ` • Peak IVT ${Math.round(m.maxIvtKgMs)}` : ""}`);
  }
  function updatePillPosition() {
    if (!pillEl) return;
    const stack = document.getElementById("bottom-right-hud-stack");
    if (stack && pillEl.parentElement !== stack) stack.appendChild(pillEl);
    window.__layoutGlobesOverlays?.();
  }

  window.addEventListener("pointermove", (e) => {
    const anyOn = st.show500 || st.showMslp || st.show850 || st.showIvt;
    if (!anyOn || !st.loaded) return;
    const isEarthCtx = document.body?.dataset?.uiContext === "EARTH";
    const lc = typeof getLunarCameraState === "function" ? getLunarCameraState() : null;
    if (!isEarthCtx || (lc && lc.focusMode !== "EARTH")) return;
    const now = performance.now(); if (now - st.lastHoverMs < 48) return; st.lastHoverMs = now;

    const hudEl = document.querySelector(".hud-panel"), tt = typeof getTooltipEl === "function" ? getTooltipEl() : null;
    if (e.clientX < (hudEl && !hudEl.classList.contains("minimized") ? 460 : 350) && e.clientY < (hudEl && !hudEl.classList.contains("minimized") ? window.innerHeight : 48)) {
      if (st.hoverActive && tt) { tt.style.display = "none"; st.hoverActive = false; }
      return;
    }

    _ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1, 0.5).unproject(camera);
    _rayO.copy(camera.position); _rayD.copy(_ndc).sub(_rayO).normalize();
    const R_HIT = R_BASE_GLOBE + 0.25;
    const b = _rayO.dot(_rayD), disc = b * b - (_rayO.dot(_rayO) - R_HIT * R_HIT);
    if (disc < 0) {
      if (st.hoverActive && tt) { tt.style.display = "none"; st.hoverActive = false; }
      return;
    }
    const tHit = -b - Math.sqrt(disc); if (tHit <= 0) return;
    _rayH.copy(_rayO).addScaledVector(_rayD, tHit);
    const { lat, lon } = vector3ToLatLon(_rayH);

    const z5 = sampleField(st.z500, lat, lon), vt = sampleField(st.vort500, lat, lon), pv = sampleField(st.pva500, lat, lon);
    const p = sampleField(st.mslp, lat, lon), dp = sampleField(st.dp3h, lat, lon);
    const t8 = sampleField(st.t850, lat, lon), u8 = sampleField(st.u850, lat, lon), v8 = sampleField(st.v850, lat, lon), adv8 = sampleField(st.tadv850, lat, lon);
    const iu = sampleField(st.ivtu, lat, lon), iv = sampleField(st.ivtv, lat, lon), pw = sampleField(st.pwat, lat, lon);
    const spd8Kt = Math.hypot(u8, v8) * MS_TO_KT;
    const dir8From = (Math.atan2(-u8, -v8) * RAD2DEG + 360) % 360;
    const ivtMag = Math.hypot(iu, iv), ar = classifyAR(ivtMag);
    const ivtTo = (Math.atan2(iu, iv) * RAD2DEG + 360) % 360;

    const parts = [];
    if (st.show500) parts.push(`<b style="color:#67e8f9;">500:</b> ${z5.toFixed(1)} dam • η=${vt>=0?"+":""}${vt.toFixed(1)} • PVA=${pv>=0?"+":""}${pv.toFixed(0)}`);
    if (st.showMslp) parts.push(`<b style="color:#fde047;">MSLP:</b> ${p.toFixed(1)} hPa (${dp>=0?"+":""}${dp.toFixed(1)}/3h)`);
    if (st.show850) parts.push(`<b style="color:#fb923c;">850:</b> ${t8.toFixed(1)}°C • ${Math.round(spd8Kt)}kt ${degToCompass(dir8From)} • ${adv8>=0?"WAA":"CAA"} ${adv8>=0?"+":""}${adv8.toFixed(1)}°/h`);
    if (st.showIvt) parts.push(`<b style="color:${ar.color};">IVT:</b> ${Math.round(ivtMag)} (${ar.tag.split(" ")[0]}) • PWAT ${pw.toFixed(1)}mm`);

    const curEl = document.getElementById("syn-cursor-readout");
    if (curEl) curEl.innerHTML = parts.join(" &nbsp;|&nbsp; ");

    const activeStation = typeof getHoveredStation === "function" ? getHoveredStation() : null;
    const otherHover = window.__OCEAN_CURRENTS_STATE?.hoverActive || window.__JET_STREAM_STATE?.hoverActive;
    if (tt && !activeStation && !otherHover) {
      st.hoverActive = true; tt.style.display = "block"; tt.style.left = e.clientX + "px"; tt.style.right = "auto";
      tt.style.top = Math.max(18, Math.min(window.innerHeight - 210, e.clientY)) + "px"; tt.style.bottom = "auto";
      tt.style.transform = e.clientX < 320 ? "translate(18px,-12px)" : "translate(calc(-100% - 18px),-12px)";
      tt.style.borderColor = "#34d399";
      tt.innerHTML =
        `<div class="tt-header"><span class="tt-call" style="color:#34d399;">🌐 Synoptic Profile</span><span class="tt-freq" style="color:#fde047;">${lat.toFixed(2)}°, ${lon.toFixed(2)}°</span></div>` +
        `<div class="tt-power-grid">` +
          `<div class="tt-power-box"><span class="tt-power-label">500 hPa Height / Vort</span><span class="tt-power-val" style="color:${z5<=540?"#67e8f9":"#f8fafc"};">${z5.toFixed(1)} dam • η=${vt.toFixed(1)}</span></div>` +
          `<div class="tt-power-box"><span class="tt-power-label">MSLP / 3h Tendency</span><span class="tt-power-val" style="color:${dp<=-2?"#fb7185":dp>=2?"#67e8f9":"#fde047"};">${p.toFixed(1)} hPa (${dp>=0?"+":""}${dp.toFixed(2)})</span></div>` +
          `<div class="tt-power-box"><span class="tt-power-label">850 hPa Temp / LLJ</span><span class="tt-power-val" style="color:${t8<=0?"#67e8f9":"#fdba74"};">${t8.toFixed(1)}°C • ${Math.round(spd8Kt)} kt (${degToCompass(dir8From)})</span></div>` +
          `<div class="tt-power-box"><span class="tt-power-label">IVT / PWAT</span><span class="tt-power-val" style="color:${ar.color};">${Math.round(ivtMag)} kg/m/s • ${pw.toFixed(1)} mm</span></div>` +
        `</div>` +
        `<div class="tt-meta">850 Advection: <b>${adv8>=0?"WAA":"CAA"} ${adv8>=0?"+":""}${adv8.toFixed(2)} °C/hr</b> • 500 PVA: <b>${pv>=0?"+":""}${pv.toFixed(1)} ×10⁻⁹ s⁻²</b><br/>Moisture Status: <b style="color:${ar.color};">${ar.tag}</b> • Flux Toward <b>${String(Math.round(ivtTo)).padStart(3,"0")}° ${degToCompass(ivtTo)}</b></div>`;
    }
  });

  function syncShaderUniforms() {
    const style = typeof getBaseMapStyle === "function" ? getBaseMapStyle() : "sat";
    const isLight = (style === "osm" || style === "topo" || style === "usgs") ? 1.0 : 0.0;
    if (st.mat500Heat) { st.mat500Heat.uniforms.uLightBasemap.value = isLight; st.mat500Heat.uniforms.uMode.value = st.mode500 === "PVA" ? 1.0 : 0.0; }
    if (st.matMslpHeat) st.matMslpHeat.uniforms.uLightBasemap.value = isLight;
    if (st.mat850Heat) { st.mat850Heat.uniforms.uLightBasemap.value = isLight; st.mat850Heat.uniforms.uMode.value = st.mode850 === "TEMP" ? 1.0 : 0.0; }
    if (st.matIvtHeat) { st.matIvtHeat.uniforms.uLightBasemap.value = isLight; st.matIvtHeat.uniforms.uMode.value = st.modeIvt === "PWAT" ? 1.0 : 0.0; }
    if (st.contourMat) st.contourMat.uniforms.uLightBasemap.value = isLight;
    if (st.lljStream) st.lljStream.mat.uniforms.uLightBasemap.value = isLight;
    if (st.ivtStream) st.ivtStream.mat.uniforms.uLightBasemap.value = isLight;
  }

  function syncVisibility() {
    const isEarthCtx = document.body?.dataset?.uiContext === "EARTH";
    const lc = typeof getLunarCameraState === "function" ? getLunarCameraState() : null;
    const earthActive = isEarthCtx && (!lc || lc.focusMode === "EARTH");
    const anyOn = st.show500 || st.showMslp || st.show850 || st.showIvt;
    const ready = Boolean(st.loaded && earthActive);

    st.rootGroup.visible = ready && anyOn;
    if (st.mesh500Heat) st.mesh500Heat.visible = ready && st.show500;
    if (st.mesh500Iso)  st.mesh500Iso.visible  = ready && st.show500;
    if (st.meshMslpHeat)  st.meshMslpHeat.visible  = ready && st.showMslp;
    if (st.meshMslpIso)   st.meshMslpIso.visible   = ready && st.showMslp;
    if (st.meshIsallobar) st.meshIsallobar.visible = ready && st.showMslp;
    if (st.mesh850Heat) st.mesh850Heat.visible = ready && st.show850;
    if (st.mesh850Iso)  st.mesh850Iso.visible  = ready && st.show850;
    if (st.lljStream)   st.lljStream.mesh.visible = ready && st.show850;
    if (st.meshIvtHeat) st.meshIvtHeat.visible = ready && st.showIvt;
    if (st.ivtStream)   st.ivtStream.mesh.visible = ready && st.showIvt;

    if (pillEl) {
      pillEl.style.display = (anyOn && earthActive) ? "block" : "none";
      if (anyOn && earthActive) updatePillPosition();
    }
    syncShaderUniforms();
    return ready && (st.show850 || st.showIvt);
  }

  function tick(nowMs) {
    if (!st.show850 && !st.showIvt) { st.rafId = null; syncVisibility(); return; }
    const dt = st.lastFrameMs ? Math.min(0.08, (nowMs - st.lastFrameMs) / 1000) : 0.016;
    st.lastFrameMs = nowMs;
    if (syncVisibility()) {
      if (st.show850 && st.lljStream) st.lljStream.step(dt);
      if (st.showIvt && st.ivtStream) st.ivtStream.step(dt);
    }
    st.rafId = requestAnimationFrame(tick);
  }

  function ensureRunning() {
    if (!st.loaded && !st.loading) loadSynopticGrid().then(() => syncVisibility());
    syncVisibility();
    if ((st.show850 || st.showIvt) && !st.rafId) {
      st.lastFrameMs = performance.now();
      st.rafId = requestAnimationFrame(tick);
    }
    if (!st.show500 && !st.showMslp && !st.show850 && !st.showIvt) {
      const tt = typeof getTooltipEl === "function" ? getTooltipEl() : null;
      if (st.hoverActive && tt) { tt.style.display = "none"; st.hoverActive = false; }
    }
  }

  document.addEventListener("click", (ev) => {
    const t = ev.target; if (!t || typeof t.closest !== "function") return;
    if (t.closest("#btn-wx-500hpa")) {
      ev.stopPropagation();
      st.show500 = !st.show500;
      document.getElementById("btn-wx-500hpa")?.classList.toggle("syn500-active", st.show500);
      ensureRunning(); return;
    }
    if (t.closest("#btn-wx-mslp")) {
      ev.stopPropagation();
      st.showMslp = !st.showMslp;
      document.getElementById("btn-wx-mslp")?.classList.toggle("synmslp-active", st.showMslp);
      ensureRunning(); return;
    }
    if (t.closest("#btn-wx-llj850")) {
      ev.stopPropagation();
      st.show850 = !st.show850;
      document.getElementById("btn-wx-llj850")?.classList.toggle("syn850-active", st.show850);
      ensureRunning(); return;
    }
    if (t.closest("#btn-wx-ivt")) {
      ev.stopPropagation();
      st.showIvt = !st.showIvt;
      document.getElementById("btn-wx-ivt")?.classList.toggle("synivt-active", st.showIvt);
      ensureRunning(); return;
    }
    if (t.closest("#btn-syn-mode500")) {
      ev.stopPropagation();
      st.mode500 = st.mode500 === "VORT" ? "PVA" : "VORT";
      const b = document.getElementById("btn-syn-mode500");
      if (b) b.textContent = st.mode500 === "PVA" ? "500: PVA" : "500: Vort";
      if (!st.show500) { st.show500 = true; document.getElementById("btn-wx-500hpa")?.classList.add("syn500-active"); ensureRunning(); }
      else syncShaderUniforms();
      return;
    }
    if (t.closest("#btn-syn-mode850")) {
      ev.stopPropagation();
      st.mode850 = st.mode850 === "ADV" ? "TEMP" : "ADV";
      const b = document.getElementById("btn-syn-mode850");
      if (b) b.textContent = st.mode850 === "TEMP" ? "850: Temp" : "850: WAA/CAA";
      if (!st.show850) { st.show850 = true; document.getElementById("btn-wx-llj850")?.classList.add("syn850-active"); ensureRunning(); }
      else syncShaderUniforms();
      return;
    }
    if (t.closest("#btn-syn-modeivt")) {
      ev.stopPropagation();
      st.modeIvt = st.modeIvt === "IVT" ? "PWAT" : "IVT";
      const b = document.getElementById("btn-syn-modeivt");
      if (b) b.textContent = st.modeIvt === "PWAT" ? "AR: PWAT" : "AR: IVT";
      if (!st.showIvt) { st.showIvt = true; document.getElementById("btn-wx-ivt")?.classList.add("synivt-active"); ensureRunning(); }
      else syncShaderUniforms();
      return;
    }
    if (t.closest("#btn-syn-ar-peak")) {
      ev.stopPropagation();
      if (st.manifest && typeof flyToLatLonAlt === "function") {
        flyToLatLonAlt(st.manifest.peakIvtLat || 38, st.manifest.peakIvtLon || -145, 130);
      }
      if (!st.showIvt) { st.showIvt = true; document.getElementById("btn-wx-ivt")?.classList.add("synivt-active"); ensureRunning(); }
      return;
    }
    if (t.closest("#btn-syn-live-sync")) { ev.stopPropagation(); syncLiveRegionalSynoptic(); return; }
    if (t.closest("#btn-map-osm, #btn-map-sat, #btn-map-topo, #btn-map-usgs, #btn-map-night")) setTimeout(() => syncShaderUniforms(), 40);
    if (t.closest("#btn-wx-ocean, #btn-wx-sst, #btn-wx-jetstream")) setTimeout(() => updatePillPosition(), 45);
  });

  if (document.body) new MutationObserver(() => syncVisibility()).observe(document.body, { attributes: true, attributeFilter: ["data-ui-context"] });
  console.log("[SYNOPTIC REV 12.0] Multi-Level Synoptic & Upper-Air Dynamics Engine initialized (500 hPa, MSLP/3h, 850 LLJ, IVT/PWAT).");

  // === [START: SYNOPTIC_HOTRELOAD_REV1214] ===
  if (window.globeDesktopAPI && typeof window.globeDesktopAPI.onRealtimeAssetUpdated === "function") {
    window.globeDesktopAPI.onRealtimeAssetUpdated((ev) => {
      if (ev && ev.id === "synoptic" && st.loaded) {
        loadSynopticGrid(true).then(() => syncVisibility());
      }
    });
  }
  // === [END: SYNOPTIC_HOTRELOAD_REV1214] ===
}
