/**
 * @file jupiter_hires_engine.js
 * @module JupiterHiResEngine
 * @description
 * 8K/Cassini/Juno-IR Jupiter Oblate Atmosphere Shader, Jovian Ring & 115-Moon Keplerian System.
 *
 * Responsibilities:
 * 1. Renders Jupiter (`R_JUPITER_KM = 71492.0`) with true 6.49% polar oblateness, Minnaert limb
 *    darkening, atmospheric rim scatter, and 3-mode map switching (`#btn-space-jupiter-map`).
 * 2. Applies local Galileo/Voyager global mosaics to Io, Europa, Ganymede, and Callisto, and
 *    propagates all 115 known Jovian moons with interactive group filters (`#btn-space-jupiter-moons`).
 */
import { buildCelestialPhotoCardHtml } from './celestial_media_registry.js';

export function initJupiterHiResEngine(api) {
  const { THREE, scene, camera, renderer } = api;

  const R_JUPITER_KM = 71492.0;
  const DEG2RAD = Math.PI / 180.0;

  const NATIVE_CATALOG_MOONS = new Set(["amalthea", "io", "europa", "ganymede", "callisto"]);
  function isNativeCatalogMoon(m) {
    const k = String(m?.name || "").trim().toLowerCase();
    return NATIVE_CATALOG_MOONS.has(k) || Boolean(window.__SPACE_BODY_MESHES && window.__SPACE_BODY_MESHES.has(k));
  }


  const GROUP_COLORS = {
    Inner:    "#38bdf8",
    Galilean: "#facc15",
    Themisto: "#34d399",
    Himalia:  "#4ade80",
    Carpo:    "#2dd4bf",
    Valetudo: "#a3e635",
    Ananke:   "#f472b6",
    Carme:    "#c084fc",
    Pasiphae: "#fb7185"
  };

  const FILTER_MODES = [
    { key: "ALL",        label: "All" },
    { key: "INNER_GAL",  label: "Inner+Gal (8)" },
    { key: "PROGRADE",   label: "Prograde" },
    { key: "RETROGRADE", label: "Retrograde" },
    { key: "OFF",        label: "Off" }
  ];

  const st = {
    rev: "11.5",
    bound: false,
    bindMethod: "none",
    sunSource: "pending",
    jupiterMaps: [],
    textures: [],
    activeMapIdx: 0,
    moonMaps: {},
    moonTextures: {},
    upgradedGalileans: new Set(),
    moons: [],
    filterIdx: 0,
    mesh: null,
    material: null,
    ringMesh: null,
    moonsGroup: null,
    orbitLinesByGroup: {},
    moonDotsMesh: null,
    moonPositionsLocal: [],
    spaceRoot: null,
    sunObj: null,
    baseRadius: 1.0,
    jupRadius: 1.0,
    loggedSunDiag: false,
    loggedMissDiag: false,
    hoveredMoon: null,
    selectedMoon: null,
    pointerDownX: 0,
    pointerDownY: 0,
    mouseX: -9999,
    mouseY: -9999
  };
  window.__JUPITER_HIRES_STATE = st;
  window.__setJupiterLonOffsetDeg = (deg) => {
    const u = ((deg / 360.0) % 1.0 + 1.0) % 1.0;
    if (st.material) st.material.uniforms.uLonOffset.value = u;
    console.log(`[JUPITER REV 11.5] Manual uLonOffset=${u.toFixed(4)} (${deg} deg)`);
  };

  const texLoader = new THREE.TextureLoader();
  const raycaster = new THREE.Raycaster();
  const tmpNdc    = new THREE.Vector2(0, 0);
  const tmpJupW   = new THREE.Vector3();
  const tmpJupS   = new THREE.Vector3(1, 1, 1);
  const tmpSunW   = new THREE.Vector3();
  const tmpMoonW  = new THREE.Vector3();
  const tmpProj   = new THREE.Vector3();
  const tmpBox3   = new THREE.Box3();
  const tmpSize   = new THREE.Vector3();
  const tmpDummy  = new THREE.Object3D();

  function loadTex(url) {
    return new Promise((resolve, reject) => {
      texLoader.load(
        url,
        (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          t.wrapS = THREE.RepeatWrapping;
          t.wrapT = THREE.ClampToEdgeWrapping;
          t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
          t.needsUpdate = true;
          resolve(t);
        },
        undefined,
        (err) => reject(err)
      );
    });
  }

  async function loadLocalAssets() {
    try {
      const mResp = await fetch("./assets/jupiter/manifest.json", { cache: "no-store" });
      if (mResp.ok) {
        const m = await mResp.json();
        st.jupiterMaps = Array.isArray(m.jupiterMaps) ? m.jupiterMaps : [];
        st.moonMaps = m.moonMaps || {};
      }
    } catch (e) {
      console.warn("[JUPITER REV 11.5] manifest.json missing:", e);
    }

    const loadedJup = [];
    for (const entry of st.jupiterMaps) {
      try {
        const tex = await loadTex(entry.file);
        loadedJup.push({ ...entry, tex });
      } catch (e) {
        console.warn(`[JUPITER REV 11.5] Failed loading ${entry.file}:`, e);
      }
    }
    st.textures = loadedJup;

    for (const [mKey, mFile] of Object.entries(st.moonMaps)) {
      try {
        st.moonTextures[mKey.toLowerCase()] = await loadTex(mFile);
      } catch (_e) {}
    }

    try {
      const moResp = await fetch("./assets/jupiter/jupiter_moons.json", { cache: "no-store" });
      if (moResp.ok) {
        const md = await moResp.json();
        st.moons = Array.isArray(md.moons) ? md.moons : [];
      }
    } catch (e) {
      console.warn("[JUPITER REV 11.5] jupiter_moons.json missing:", e);
    }

    updateButtons();
    console.log(
      `[JUPITER REV 11.5] Loaded ${st.textures.length} Jupiter map(s), ` +
      `${Object.keys(st.moonTextures).length} Galilean hi-res map(s), ` +
      `and ${st.moons.length} known Jovian moons.`
    );
    return st.textures.length > 0 || st.moons.length > 0;
  }

  function updateButtons() {
    const mapBtn = document.getElementById("btn-space-jupiter-map");
    if (mapBtn && st.textures.length > 0) {
      const cur = st.textures[st.activeMapIdx % st.textures.length];
      mapBtn.textContent = `♃ Map: ${cur.label}`;
      mapBtn.title = `Click to cycle Jupiter Hi-Res Maps (${st.textures.map((x) => x.label).join(" / ")})`;
    }
    const moonBtn = document.getElementById("btn-space-jupiter-moons");
    if (moonBtn) {
      const f = FILTER_MODES[st.filterIdx % FILTER_MODES.length];
      const lbl = f.key === "ALL" ? `All ${st.moons.length}` : f.label;
      moonBtn.textContent = `🌕 Moons: ${lbl}`;
      moonBtn.classList.toggle("active", f.key !== "OFF");
      moonBtn.title = `Click to filter Jupiter's ${st.moons.length} known moons (All / Inner+Galilean / Prograde / Retrograde / Off)`;
    }
  }

  function isMoonInFilter(m) {
    const f = FILTER_MODES[st.filterIdx % FILTER_MODES.length].key;
    if (f === "OFF") return false;
    if (f === "ALL") return true;
    if (f === "INNER_GAL") return m.group === "Inner" || m.group === "Galilean";
    if (f === "PROGRADE") return !m.retrograde;
    if (f === "RETROGRADE") return Boolean(m.retrograde);
    return true;
  }

  function createJupiterShaderMaterial(initialTex) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap:       { value: initialTex },
        uSunDir:    { value: new THREE.Vector3(0.85, 0.10, 0.50).normalize() },
        uThermalIR: { value: 0.0 },
        uLonOffset: { value: 0.0 },
        uTime:      { value: 0.0 }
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
        uniform float uThermalIR;
        uniform float uLonOffset;
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;

        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 L = normalize(uSunDir);
          vec3 V = normalize(cameraPosition - vWorldPos);

          float lat = (vUv.y - 0.5) * 3.14159265;
          float jetShear = sin(lat * 10.0) * 0.00018 * sin(uTime * 0.05);
          vec2 uv = vec2(fract(vUv.x + uLonOffset + jetShear), vUv.y);

          vec3 texCol = texture2D(uMap, uv).rgb;
          float ndotl = dot(N, L);
          float ndotv = max(dot(N, V), 0.001);
          float dayMask = smoothstep(-0.10, 0.16, ndotl);

          if (uThermalIR > 0.5) {
            float lum = dot(texCol, vec3(0.299, 0.587, 0.114));
            float heat = clamp(1.0 - pow(lum, 0.72), 0.0, 1.0);
            vec3 coldCol = vec3(0.03, 0.015, 0.05);
            vec3 midCol  = vec3(0.72, 0.18, 0.03);
            vec3 hotCol  = vec3(1.00, 0.88, 0.36);
            vec3 irCol = heat < 0.55
              ? mix(coldCol, midCol, heat / 0.55)
              : mix(midCol, hotCol, (heat - 0.55) / 0.45);
            float limb = pow(ndotv, 0.45);
            vec3 col = irCol * (0.45 + 0.85 * limb) + texCol * 0.08 * max(ndotl, 0.0);
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
            return;
          }

          float mu0 = max(ndotl, 0.0);
          float k = 0.82;
          float minnaert = pow(mu0, k) * pow(ndotv, k - 1.0);
          float diffuse = mix(mu0, clamp(minnaert, 0.0, 1.35), 0.55);

          vec3 albedo = pow(max(texCol, vec3(0.0001)), vec3(0.94)) * 1.18;
          vec3 dayCol = albedo * vec3(1.02, 1.00, 0.96) * (0.10 + 1.15 * diffuse);

          float fresnel = pow(1.0 - ndotv, 3.6);
          vec3 atmoRim = vec3(0.86, 0.74, 0.56) * fresnel * (0.06 + 0.38 * smoothstep(-0.22, 0.35, ndotl));
          vec3 nightCol = albedo * 0.028 + vec3(0.002, 0.0025, 0.004);

          vec3 col = mix(nightCol, dayCol, dayMask) + atmoRim;
          col = col / (vec3(1.0) + col * 0.14);

          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
      transparent: false,
      depthWrite: true,
      depthTest: true
    });
  }

  function createGalileanMoonMaterial(tex, moonKey) {
    const lift = moonKey === "callisto" ? 1.42 : moonKey === "ganymede" ? 1.24 : 1.16;
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap:    { value: tex },
        uSunDir: { value: new THREE.Vector3(0.85, 0.10, 0.50).normalize() },
        uLift:   { value: lift }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        void main() {
          vUv = uv;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform vec3 uSunDir;
        uniform float uLift;
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 L = normalize(uSunDir);
          float ndotl = dot(N, L);
          float dayMask = smoothstep(-0.08, 0.15, ndotl);
          vec3 albedo = pow(max(texture2D(uMap, vUv).rgb, vec3(0.0001)), vec3(0.88)) * uLift;
          vec3 dayCol = albedo * (0.10 + 1.15 * max(ndotl, 0.0));
          vec3 nightCol = albedo * 0.03 + vec3(0.0015, 0.002, 0.003);
          vec3 col = mix(nightCol, dayCol, dayMask);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
      transparent: false,
      depthWrite: true,
      depthTest: true
    });
  }

  function createJovianRingMesh(rLocal) {
    const geo = new THREE.RingGeometry(rLocal * 1.38, rLocal * 3.12, 160, 1);
    geo.rotateX(-Math.PI * 0.5);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uJupR: { value: rLocal } },
      vertexShader: `
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uJupR;
        varying vec3 vLocalPos;
        void main() {
          float r = length(vLocalPos.xz) / max(uJupR, 0.0001);
          float alpha = 0.0;
          vec3 col = vec3(0.76, 0.68, 0.58);
          if (r >= 1.40 && r < 1.72) {
            alpha = 0.055 * smoothstep(1.40, 1.56, r) * (1.0 - smoothstep(1.66, 1.72, r));
            col = vec3(0.62, 0.58, 0.56);
          } else if (r >= 1.72 && r <= 1.815) {
            alpha = 0.22 * smoothstep(1.715, 1.74, r) * (1.0 - smoothstep(1.80, 1.818, r));
            col = vec3(0.84, 0.75, 0.63);
          } else if (r > 1.815 && r <= 3.10) {
            alpha = 0.045 * (1.0 - smoothstep(1.82, 3.10, r));
            col = vec3(0.70, 0.62, 0.54);
          }
          if (alpha < 0.003) discard;
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const m = new THREE.Mesh(geo, mat);
    m.name = "JupiterFaintRingSystem";
    m.renderOrder = 12;
    return m;
  }

  function objStringsContain(obj, re) {
    if (!obj) return false;
    if (obj.name && re.test(obj.name)) return true;
    const ud = obj.userData;
    if (ud && typeof ud === "object") {
      if (typeof ud.__spaceBodyId === "string" && re.test(ud.__spaceBodyId)) return true;
      for (const k of Object.keys(ud)) {
        const v = ud[k];
        if (typeof v === "string" && re.test(v)) return true;
        if (v && typeof v === "object" && !v.isObject3D) {
          if (typeof v.id === "string" && re.test(v.id)) return true;
          if (typeof v.name === "string" && re.test(v.name)) return true;
        }
      }
    }
    return false;
  }

  function isWorldVisible(obj) {
    let cur = obj;
    while (cur) {
      if (cur.visible === false) return false;
      cur = cur.parent;
    }
    return true;
  }

  function isExcludedMesh(obj) {
    if (!obj || !obj.isMesh || !obj.geometry) return true;
    if (obj.renderOrder <= -500) return true;
    if (obj.userData?.__isCometHelio || obj.userData?.__liveEarthBound || obj.userData?.__jupiterMoonInst || obj.userData?.__ceresHiResBound) return true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    if (mats.some((m) => m && (m.wireframe || m.transparent))) return true;
    const tag = `${obj.name || ""} ${obj.parent?.name || ""}`;
    if (/orbit|ring|line|label|halo|glow|sky|star|belt|helio/i.test(tag)) return true;
    return false;
  }

  function isSphericalMesh(m) {
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox;
    if (!bb) return false;
    const sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y, sz = bb.max.z - bb.min.z;
    const mn = Math.min(sx, sy, sz), mx = Math.max(sx, sy, sz);
    return mx > 0 && mn / mx >= 0.55;
  }

  function isJupiterContext() {
    if (document.body.dataset.uiContext === "JUPITER") return true;
    const bc = document.getElementById("space-breadcrumbs");
    return Boolean(bc && /\b(jupiter|io|europa|ganymede|callisto|amalthea|himalia)\b/i.test(bc.textContent || ""));
  }

  function getFocusedBodyToken() {
    const bc = document.getElementById("space-breadcrumbs");
    if (!bc) return "";
    const parts = (bc.textContent || "").split(/[›>/]/).map((s) => s.trim()).filter(Boolean);
    return (parts[parts.length - 1] || "").toLowerCase();
  }

  function isJupiterDirectFocus() {
    const tok = getFocusedBodyToken();
    return /\bjupiter\b/.test(tok);
  }

  function findSpaceRoot(mesh) {
    let cur = mesh;
    while (cur && cur.parent) {
      if (cur.parent === scene) return cur;
      cur = cur.parent;
    }
    return scene;
  }

  function findSpaceSunInRoot(rootObj, jupMesh) {
    let lightC = null, meshC = null;
    rootObj.traverse((obj) => {
      if (obj === jupMesh) return;
      if (!lightC && obj.isPointLight && obj.visible) lightC = obj;
      if (!meshC && obj.visible) {
        const nm = String(obj.name || "");
        if (objStringsContain(obj, /\bsun\b/i) && !/system|orbit|ring|line|label|corona|halo|glow|belt|helio/i.test(nm)) {
          meshC = obj;
        }
      }
    });
    return lightC || meshC;
  }

  function getSimUtcMs() {
    const el = document.getElementById("space-time-readout");
    if (el && /\d{4}-\d{2}-\d{2}/.test(el.textContent || "")) {
      const m = (el.textContent || "").match(/(\d{4}-\d{2}-\d{2})/);
      if (m) {
        const t = Date.parse(m[1] + "T12:00:00Z");
        if (Number.isFinite(t)) return t;
      }
    }
    return Date.now();
  }

  function resolveSunDirection(targetMesh, radiusRef, outDir) {
    targetMesh.getWorldPosition(tmpJupW);
    const minValidDist = Math.max(radiusRef * 4.0, 0.05);

    if (!st.sunObj && st.spaceRoot) st.sunObj = findSpaceSunInRoot(st.spaceRoot, targetMesh);
    if (st.sunObj) {
      st.sunObj.getWorldPosition(tmpSunW);
      const d = tmpSunW.distanceTo(tmpJupW);
      if (d > minValidDist) {
        st.sunSource = `${st.sunObj.isPointLight ? "PointLight" : "SpaceSun"}(d=${d.toFixed(1)})`;
        return outDir.subVectors(tmpSunW, tmpJupW).normalize();
      }
    }
    const distFromOrigin = tmpJupW.length();
    if (distFromOrigin > minValidDist) {
      st.sunSource = `HeliocentricOrigin(d=${distFromOrigin.toFixed(1)})`;
      return outDir.copy(tmpJupW).negate().normalize();
    }
    const daysJ2000 = (getSimUtcMs() - Date.UTC(2000, 0, 1, 12, 0, 0)) / 86400000.0;
    const lon = ((34.4 + 0.08309 * daysJ2000) * Math.PI) / 180.0;
    st.sunSource = "J2000-Jupiter-Ephemeris";
    return outDir.set(-Math.cos(lon), 0.05, -Math.sin(lon)).normalize();
  }

  function computeMoonUnitRJPos(moon, utcMs, out) {
    const periodDays = Math.abs(moon.periodDays || 10.0);
    const dir = moon.retrograde ? -1.0 : 1.0;
    const dtDays = (utcMs - Date.UTC(2026, 0, 1)) / 86400000.0;
    const M = (((moon.meanAnomaly0Deg || 0) * DEG2RAD) + dir * (2.0 * Math.PI / periodDays) * dtDays) % (2.0 * Math.PI);
    const e = Math.min(0.65, Math.max(0.0, moon.e || 0.0));
    let E = M;
    for (let it = 0; it < 5; it++) E -= (E - e * Math.sin(E) - M) / (1.0 - e * Math.cos(E));

    const nu = 2.0 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E * 0.5), Math.sqrt(1 - e) * Math.cos(E * 0.5));
    const rRJ = (moon.aKm / R_JUPITER_KM) * (1.0 - e * Math.cos(E));

    const u = (moon.argPeriDeg || 0) * DEG2RAD + nu;
    const O = (moon.raanDeg || 0) * DEG2RAD;
    const I = (moon.incDeg || 0) * DEG2RAD;
    const cosU = Math.cos(u), sinU = Math.sin(u);
    const cosO = Math.cos(O), sinO = Math.sin(O);
    const cosI = Math.cos(I), sinI = Math.sin(I);

    return out.set(
      rRJ * (cosO * cosU - sinO * sinU * cosI),
      rRJ * (sinU * sinI),
      rRJ * (sinO * cosU + cosO * sinU * cosI)
    );
  }

  function buildAllMoons3DSystem() {
    if (st.moonsGroup || st.moons.length === 0) return;

    const grp = new THREE.Group();
    grp.name = "JupiterAllMoonsGroup";
    grp.visible = false;

    const segsByGroup = {};
    const SEGMENTS = 72;
    const pA = new THREE.Vector3(), pB = new THREE.Vector3();

    for (let i = 0; i < st.moons.length; i++) {
      const m = st.moons[i];
      if (isNativeCatalogMoon(m)) continue;
      const gKey = m.group || "Pasiphae";
      if (!segsByGroup[gKey]) segsByGroup[gKey] = [];
      const arr = segsByGroup[gKey];

      const e = Math.min(0.65, Math.max(0.0, m.e || 0.0));
      const O = (m.raanDeg || 0) * DEG2RAD;
      const I = (m.incDeg || 0) * DEG2RAD;
      const w = (m.argPeriDeg || 0) * DEG2RAD;
      const cosO = Math.cos(O), sinO = Math.sin(O);
      const cosI = Math.cos(I), sinI = Math.sin(I);
      const pSemiRJ = (m.aKm / R_JUPITER_KM) * (1.0 - e * e);

      for (let s = 0; s < SEGMENTS; s++) {
        const nu1 = (s / SEGMENTS) * Math.PI * 2.0;
        const nu2 = ((s + 1) / SEGMENTS) * Math.PI * 2.0;
        const r1 = pSemiRJ / (1.0 + e * Math.cos(nu1));
        const r2 = pSemiRJ / (1.0 + e * Math.cos(nu2));
        const u1 = w + nu1, u2 = w + nu2;

        pA.set(r1 * (cosO * Math.cos(u1) - sinO * Math.sin(u1) * cosI), r1 * (Math.sin(u1) * sinI), r1 * (sinO * Math.cos(u1) + cosO * Math.sin(u1) * cosI));
        pB.set(r2 * (cosO * Math.cos(u2) - sinO * Math.sin(u2) * cosI), r2 * (Math.sin(u2) * sinI), r2 * (sinO * Math.cos(u2) + cosO * Math.sin(u2) * cosI));
        arr.push(pA.x, pA.y, pA.z, pB.x, pB.y, pB.z);
      }
    }

    for (const [gKey, coords] of Object.entries(segsByGroup)) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(coords, 3));
      const isMajor = gKey === "Galilean" || gKey === "Inner";
      const mat = new THREE.LineBasicMaterial({
        color: new THREE.Color(GROUP_COLORS[gKey] || "#94a3b8"),
        transparent: true,
        opacity: isMajor ? 0.44 : 0.17,
        depthWrite: false
      });
      const lines = new THREE.LineSegments(geo, mat);
      lines.frustumCulled = false;
      lines.renderOrder = 8;
      grp.add(lines);
      st.orbitLinesByGroup[gKey] = lines;
    }

    const dotGeo = new THREE.SphereGeometry(1.0, 12, 10);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const inst = new THREE.InstancedMesh(dotGeo, dotMat, st.moons.length);
    inst.frustumCulled = false;
    inst.userData.__jupiterMoonInst = true;
    const colTmp = new THREE.Color();
    for (let i = 0; i < st.moons.length; i++) {
      colTmp.set(GROUP_COLORS[st.moons[i].group] || "#e2e8f0");
      inst.setColorAt(i, colTmp);
      st.moonPositionsLocal.push(new THREE.Vector3());
    }
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    grp.add(inst);
    st.moonDotsMesh = inst;

    scene.add(grp);
    st.moonsGroup = grp;
    console.log(`[JUPITER REV 11.5] Built 3D Keplerian orbital system for ${st.moons.length} Jovian moons (dynamic 1:1 R_J scale).`);
  }

  function updateAllMoons3DAndOverlay() {
    if (!st.bound || !st.mesh || !st.moonsGroup) return;
    if (st.material && st.mesh.material !== st.material) st.mesh.material = st.material;

    const inJupCtx = isJupiterContext();
    const filterKey = FILTER_MODES[st.filterIdx % FILTER_MODES.length].key;
    const orbitsBtn = document.getElementById("btn-space-orbits");
    const showOrbits = !orbitsBtn || orbitsBtn.classList.contains("active");

    st.mesh.getWorldPosition(tmpJupW);
    st.mesh.getWorldScale(tmpJupS);
    const liveRJ = Math.max(st.baseRadius * tmpJupS.x, 1e-5);
    st.jupRadius = liveRJ;

    const camDist = camera ? camera.position.distanceTo(tmpJupW) : 1e9;
    const nearJupiter = inJupCtx || camDist < liveRJ * 650.0;

    if (!nearJupiter || filterKey === "OFF") {
      st.moonsGroup.visible = false;
      return;
    }

    st.moonsGroup.visible = true;
    st.moonsGroup.position.copy(tmpJupW);
    st.moonsGroup.scale.setScalar(liveRJ);

    for (const [gKey, lines] of Object.entries(st.orbitLinesByGroup)) {
      const sample = { group: gKey, retrograde: (gKey === "Ananke" || gKey === "Carme" || gKey === "Pasiphae") };
      lines.visible = showOrbits && isMoonInFilter(sample);
    }

    const utcMs = getSimUtcMs();
    const inst = st.moonDotsMesh;
    const camDistRJ = camDist / liveRJ;

    for (let i = 0; i < st.moons.length; i++) {
      const m = st.moons[i];
      const locRJ = st.moonPositionsLocal[i];
      computeMoonUnitRJPos(m, utcMs, locRJ);

      const active = !isNativeCatalogMoon(m) && isMoonInFilter(m);
      if (!active) {
        tmpDummy.position.set(0, 0, 0);
        tmpDummy.scale.setScalar(0.000001);
      } else {
        tmpDummy.position.copy(locRJ);
        const physRRJ = (m.radiusKm || 1.0) / R_JUPITER_KM;
        const minVisRJ = Math.max(camDistRJ * 0.0022, 0.012);
        const rDrawRJ = m.group === "Galilean" && st.upgradedGalileans.has(m.name.toLowerCase())
          ? 0.000001
          : Math.max(physRRJ, minVisRJ);
        tmpDummy.scale.setScalar(rDrawRJ);
      }
      tmpDummy.updateMatrix();
      inst.setMatrixAt(i, tmpDummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;

    if (!inJupCtx) return;
    const canvas = document.getElementById("am-labels-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = window.innerWidth;
    const H = window.innerHeight;
    const labelsOn = window.__GLOBES_LABELS_ENABLED !== false;
    const placed = [];

    ctx.save();
    ctx.font = "700 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.textBaseline = "middle";

    for (let i = 0; i < st.moons.length; i++) {
      const m = st.moons[i];
      m._vis2d = false;
      if (isNativeCatalogMoon(m) || !isMoonInFilter(m)) continue;

      tmpMoonW.copy(st.moonPositionsLocal[i]).multiplyScalar(liveRJ).add(tmpJupW);
      tmpProj.copy(tmpMoonW).project(camera);
      if (tmpProj.z < -1.0 || tmpProj.z > 1.0) continue;

      const sx = (tmpProj.x * 0.5 + 0.5) * W;
      const sy = (-tmpProj.y * 0.5 + 0.5) * H;
      if (sx < 12 || sx > W - 12 || sy < 48 || sy > H - 42) continue;

      m._sx = sx;
      m._sy = sy;
      m._vis2d = true;

      const col = GROUP_COLORS[m.group] || "#e2e8f0";
      const isHov = st.hoveredMoon === m || st.selectedMoon === m;
      const isMajor = m.group === "Galilean" || m.group === "Inner";

      ctx.beginPath();
      ctx.arc(sx, sy, isHov ? 4.8 : (isMajor ? 3.2 : 2.2), 0, Math.PI * 2);
      ctx.fillStyle = isHov ? "#ffffff" : col;
      ctx.fill();
      ctx.lineWidth = 1.0;
      ctx.strokeStyle = "rgba(5, 8, 18, 0.85)";
      ctx.stroke();

      const nearMouse = Math.hypot(st.mouseX - sx, st.mouseY - sy) <= 36;
      const showLabel = isHov || nearMouse || (labelsOn && (isMajor || camDistRJ > 18.0));
      if (!showLabel) continue;

      if (!isHov && !nearMouse) {
        let hit = false;
        const minGap = isMajor ? 28 : 42;
        for (let j = 0; j < placed.length; j++) {
          if (Math.hypot(sx - placed[j].x, sy - placed[j].y) < minGap) { hit = true; break; }
        }
        if (hit) continue;
      }
      placed.push({ x: sx, y: sy });

      const tag = isMajor ? `${m.name}` : `${m.name} (${m.group[0]}${m.retrograde ? "↺" : ""})`;
      const tw = Math.ceil(ctx.measureText(tag).width);
      const bx = Math.round(sx + 7);
      const by = Math.round(sy - 8);
      const bw = tw + 8;
      const bh = 16;

      ctx.fillStyle = isHov ? col : "rgba(8, 13, 26, 0.86)";
      ctx.strokeStyle = isHov ? "#ffffff" : col;
      ctx.lineWidth = isHov ? 1.5 : 1.0;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, 4) : ctx.rect(bx, by, bw, bh);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isHov ? "#050811" : "#f8fafc";
      ctx.fillText(tag, bx + 4, by + 8);
    }
    ctx.restore();
  }

  function findJupiterMesh() {
    let jupMesh = null;
    let method = "none";

    // Strategy 1: Name / userData / __spaceBodyId match (prefer visible sphere)
    scene.traverse((obj) => {
      if (isExcludedMesh(obj) || !isSphericalMesh(obj)) return;
      if (objStringsContain(obj, /\bjupiter\b/i) || objStringsContain(obj.parent, /\bjupiter\b/i)) {
        if (!jupMesh || (isWorldVisible(obj) && !isWorldVisible(jupMesh))) {
          jupMesh = obj;
          method = obj.userData?.__spaceBodyId ? "__spaceBodyId" : "name/userData";
        }
      }
    });

    // Strategy 2: When focused on Jupiter, 5-point center raycast fan
    if (!jupMesh && isJupiterDirectFocus() && camera) {
      const offsets = [[0, 0], [0.06, 0], [-0.06, 0], [0, 0.06], [0, -0.06]];
      for (const [ox, oy] of offsets) {
        tmpNdc.set(ox, oy);
        raycaster.setFromCamera(tmpNdc, camera);
        const hits = raycaster.intersectObjects(scene.children, true);
        for (let i = 0; i < hits.length; i++) {
          const m = hits[i].object;
          if (!isWorldVisible(m) || isExcludedMesh(m) || !isSphericalMesh(m)) continue;
          jupMesh = m;
          method = `raycast-fan(d=${hits[i].distance.toFixed(2)})`;
          break;
        }
        if (jupMesh) break;
      }
    }

    // Strategy 3: Closest visible opaque sphere projected near screen center when focused on Jupiter
    if (!jupMesh && isJupiterDirectFocus() && camera) {
      let bestScore = Infinity;
      scene.traverse((obj) => {
        if (!isWorldVisible(obj) || isExcludedMesh(obj) || !isSphericalMesh(obj)) return;
        obj.getWorldPosition(tmpJupW);
        tmpProj.copy(tmpJupW).project(camera);
        if (tmpProj.z < -1.0 || tmpProj.z > 1.0) return;
        const centerErr = Math.hypot(tmpProj.x, tmpProj.y);
        if (centerErr > 0.35) return;
        const dist = camera.position.distanceTo(tmpJupW);
        const score = dist * (0.2 + centerErr);
        if (score < bestScore) {
          bestScore = score;
          jupMesh = obj;
          method = `center-proj(err=${centerErr.toFixed(3)}, d=${dist.toFixed(2)})`;
        }
      });
    }

    return { jupMesh, method };
  }

  function upgradeGalileanMoonMeshes() {
    const names = ["io", "europa", "ganymede", "callisto"];
    scene.traverse((obj) => {
      if (isExcludedMesh(obj) || obj.userData.__galileanHiResBound || !isSphericalMesh(obj)) return;
      for (const nm of names) {
        if (!st.moonTextures[nm]) continue;
        const rx = new RegExp(`\\b${nm}\\b`, "i");
        if (objStringsContain(obj, rx) || objStringsContain(obj.parent, rx)) {
          if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
          const r = obj.geometry.boundingSphere ? obj.geometry.boundingSphere.radius : 1.0;
          if (r > 0 && (obj.geometry.attributes?.position?.count || 0) < 2500) {
            const oldG = obj.geometry;
            obj.geometry = new THREE.SphereGeometry(r, 96, 64);
            if (oldG && oldG.dispose) oldG.dispose();
          }
          const mat = createGalileanMoonMaterial(st.moonTextures[nm], nm);
          const oldM = obj.material;
          obj.material = mat;
          if (oldM && oldM.dispose) oldM.dispose();
          obj.userData.__galileanHiResBound = true;
          st.upgradedGalileans.add(nm);

          const origBefore = obj.onBeforeRender;
          obj.onBeforeRender = function (rO, sc, ca, ge, ma, gr) {
            if (origBefore) origBefore.call(this, rO, sc, ca, ge, ma, gr);
            resolveSunDirection(obj, r, mat.uniforms.uSunDir.value);
          };
          console.log(`[JUPITER REV 11.5] Upgraded Galilean moon "${nm.toUpperCase()}" with local USGS/NASA mosaic.`);
          break;
        }
      }
    });

    // If user directly focuses a Galilean moon whose mesh had no name, raycast-upgrade it
    const tok = getFocusedBodyToken();
    for (const nm of names) {
      if (st.upgradedGalileans.has(nm) || !st.moonTextures[nm]) continue;
      if (new RegExp(`\\b${nm}\\b`, "i").test(tok) && camera) {
        tmpNdc.set(0, 0);
        raycaster.setFromCamera(tmpNdc, camera);
        const hits = raycaster.intersectObjects(scene.children, true);
        for (let i = 0; i < hits.length; i++) {
          const m = hits[i].object;
          if (!isWorldVisible(m) || isExcludedMesh(m) || !isSphericalMesh(m) || m === st.mesh) continue;
          if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
          const r = m.geometry.boundingSphere ? m.geometry.boundingSphere.radius : 1.0;
          const mat = createGalileanMoonMaterial(st.moonTextures[nm], nm);
          const oldM = m.material;
          m.material = mat;
          if (oldM && oldM.dispose) oldM.dispose();
          m.userData.__galileanHiResBound = true;
          st.upgradedGalileans.add(nm);
          const origBefore = m.onBeforeRender;
          m.onBeforeRender = function (rO, sc, ca, ge, ma, gr) {
            if (origBefore) origBefore.call(this, rO, sc, ca, ge, ma, gr);
            resolveSunDirection(m, r, mat.uniforms.uSunDir.value);
          };
          console.log(`[JUPITER REV 11.5] Upgraded Galilean moon "${nm.toUpperCase()}" via center raycast.`);
          break;
        }
      }
    }
  }

  function applyActiveJupiterMap() {
    if (!st.material || st.textures.length === 0) return;
    const item = st.textures[st.activeMapIdx % st.textures.length];
    st.material.uniforms.uMap.value = item.tex;
    st.material.uniforms.uThermalIR.value = item.key === "thermal_ir" ? 1.0 : 0.0;
    st.material.uniforms.uLonOffset.value = typeof item.lonOffset === "number" ? item.lonOffset : 0.0;
    st.material.needsUpdate = true;
    updateButtons();
    console.log(`[JUPITER REV 11.5] Active map -> ${item.label} (${item.width || 4096}x${item.height || 2048}, uLonOffset=${(item.lonOffset || 0).toFixed(4)})`);
  }

  function bindToJupiterMesh() {
    upgradeGalileanMoonMeshes();

    if (st.bound && st.mesh) {
      if (st.material && st.mesh.material !== st.material) {
        st.mesh.material = st.material;
      }
      return true;
    }

    const { jupMesh, method } = findJupiterMesh();
    if (!jupMesh) {
      if (!st.loggedMissDiag && isJupiterDirectFocus()) {
        st.loggedMissDiag = true;
        const visMeshes = [];
        scene.traverse((o) => {
          if (o.isMesh && isWorldVisible(o) && o.renderOrder > -500) {
            o.getWorldPosition(tmpJupW);
            visMeshes.push({
              name: o.name || "(unnamed)",
              parent: o.parent?.name || "(root)",
              mat: o.material?.type || "?",
              transp: Boolean(o.material?.transparent),
              dist: Number(camera.position.distanceTo(tmpJupW).toFixed(2))
            });
          }
        });
        visMeshes.sort((a, b) => a.dist - b.dist);
        console.warn("[JUPITER REV 11.5 DIAG] Focused Jupiter but no sphere matched. Closest visible meshes:", JSON.stringify(visMeshes.slice(0, 8)));
      }
      return false;
    }

    if (!jupMesh.geometry.boundingSphere) jupMesh.geometry.computeBoundingSphere();
    const r = jupMesh.geometry.boundingSphere ? jupMesh.geometry.boundingSphere.radius : 1.0;
    const oldG = jupMesh.geometry;
    const newGeo = new THREE.SphereGeometry(r > 0 ? r : 1.0, 128, 96);
    newGeo.scale(1.0, 0.9351, 1.0);
    jupMesh.geometry = newGeo;
    if (oldG && oldG.dispose) oldG.dispose();

    if (st.textures.length > 0) {
      const mat = createJupiterShaderMaterial(st.textures[0].tex);
      const oldM = jupMesh.material;
      jupMesh.material = mat;
      if (oldM && oldM.dispose) oldM.dispose();
      st.material = mat;
    }
    jupMesh.userData.__jupiterHiResBound = true;
    jupMesh.userData.__spaceSurfaceMesh = true;
    if (jupMesh.parent) jupMesh.parent.userData.__surfaceMesh = jupMesh;

    st.mesh = jupMesh;
    st.baseRadius = r > 0 ? r : 1.0;
    jupMesh.getWorldScale(tmpJupS);
    st.jupRadius = st.baseRadius * (tmpJupS.x || 1.0);
    st.spaceRoot = findSpaceRoot(jupMesh);
    st.sunObj = findSpaceSunInRoot(st.spaceRoot, jupMesh);
    st.bound = true;
    st.bindMethod = method;

    if (!st.ringMesh) {
      st.ringMesh = createJovianRingMesh(st.baseRadius);
      jupMesh.add(st.ringMesh);
    }

    buildAllMoons3DSystem();

    const origBefore = jupMesh.onBeforeRender;
    jupMesh.onBeforeRender = function (rO, sc, ca, ge, ma, gr) {
      if (origBefore) origBefore.call(this, rO, sc, ca, ge, ma, gr);
      if (st.material) {
        st.material.uniforms.uTime.value = performance.now() * 0.001;
        resolveSunDirection(jupMesh, st.jupRadius, st.material.uniforms.uSunDir.value);
        if (!st.loggedSunDiag && isJupiterContext()) {
          st.loggedSunDiag = true;
          const sd = st.material.uniforms.uSunDir.value;
          console.log(
            `[JUPITER REV 11.5] Sun lighting locked -> source=${st.sunSource} | ` +
            `uSunDir=(${sd.x.toFixed(3)}, ${sd.y.toFixed(3)}, ${sd.z.toFixed(3)}) | R_J=${st.jupRadius.toFixed(4)}`
          );
        }
      }
    };

    applyActiveJupiterMap();
    console.log(
      `[JUPITER REV 11.5] Bound Hi-Res Jupiter via ${method} to "${jupMesh.name || jupMesh.parent?.name || "(unnamed)"}" ` +
      `(maps=${st.textures.length}, rings=ON, moons=${st.moons.length})`
    );
    return true;
  }

  function showMoonTelemetryCard(m) {
    const card = document.getElementById("selected-card");
    if (!card || !m) return;
    const col = GROUP_COLORS[m.group] || "#facc15";
    card.style.display = "block";
    card.style.borderColor = col;
    const rjDist = (m.aKm / R_JUPITER_KM).toFixed(2);
    const orbitDir = m.retrograde ? "Retrograde ↺" : "Prograde ↻";
    document.getElementById("card-name").innerHTML =
      `🌕 ${m.name} <span style="font-size:11px; color:${col};">(${m.group} Group • Jupiter Moon)</span>`;
    document.getElementById("card-details").innerHTML =
      buildCelestialPhotoCardHtml(m.name, { parentId: "jupiter", fallbackName: m.name }) +
      `<b>Semi-Major Axis:</b> <span style="color:#fde047; font-family:monospace;">${Math.round(m.aKm).toLocaleString()} km (${rjDist} R_J)</span> &bull; ` +
      `<b>Orbital Period:</b> <span style="color:#67e8f9; font-family:monospace;">${Math.abs(m.periodDays).toFixed(2)} days (${orbitDir})</span><br/>` +
      `<b>Eccentricity / Inclination:</b> <span style="color:#a7f3d0; font-family:monospace;">e = ${m.e.toFixed(4)} &bull; i = ${m.incDeg.toFixed(2)}°</span> &bull; ` +
      `<b>Mean Radius:</b> <span style="color:#f8fafc; font-family:monospace;">~${m.radiusKm} km</span><br/>` +
      `<b>Discovery Year:</b> <span style="color:#cbd5e1; font-family:monospace;">${m.year}</span> &bull; ` +
      `<b>Jovian System Catalog:</b> <span style="color:#94a3b8;">1 of ${st.moons.length} officially known moons of Jupiter</span>`;
  }

  // Solar System Explorer (#solar-system-panel) 115-Moon Search Integration
  function injectExplorerJupiterMoons() {
    const listBody = document.getElementById("ss-list-body");
    const filterEl = document.getElementById("ss-filter-input");
    if (!listBody || st.moons.length === 0) return;

    const q = (filterEl?.value || "").trim().toLowerCase();
    const existing = document.getElementById("ss-jupiter-all-moons-group");
    if (existing) existing.remove();

    const matches = q
      ? st.moons.filter((m) => m.name.toLowerCase().includes(q) || m.group.toLowerCase().includes(q) || "jupiter".includes(q))
      : st.moons;
    if (q && matches.length === 0) return;

    const grpEl = document.createElement("div");
    grpEl.id = "ss-jupiter-all-moons-group";
    grpEl.className = "ss-group";
    grpEl.innerHTML =
      `<div class="ss-group-title"><span>♃ All Known Moons of Jupiter</span><span>${matches.length} / ${st.moons.length}</span></div>` +
      `<div class="ss-moons-wrap" style="margin-left:0; max-height:160px; overflow-y:auto;">` +
      matches.map((m) => {
        const col = GROUP_COLORS[m.group] || "#e2e8f0";
        return `<button class="ss-moon-chip" data-jup-moon-id="${m.id}" style="border-color:${col};" title="${m.group} Group • ${Math.round(m.aKm).toLocaleString()} km • ${Math.abs(m.periodDays).toFixed(1)}d">${m.name}</button>`;
      }).join("") +
      `</div>`;
    listBody.appendChild(grpEl);
  }

  document.getElementById("ss-filter-input")?.addEventListener("input", () => {
    setTimeout(injectExplorerJupiterMoons, 20);
  });

  window.addEventListener("click", (ev) => {
    const chip = ev.target?.closest?.("[data-jup-moon-id]");
    if (chip) {
      const m = st.moons.find((x) => x.id === chip.getAttribute("data-jup-moon-id"));
      if (m) {
        st.selectedMoon = m;
        showMoonTelemetryCard(m);
      }
      return;
    }
    const mapBtn = ev.target?.closest?.("#btn-space-jupiter-map");
    if (mapBtn && st.textures.length > 0) {
      st.activeMapIdx = (st.activeMapIdx + 1) % st.textures.length;
      applyActiveJupiterMap();
      return;
    }
    const moonBtn = ev.target?.closest?.("#btn-space-jupiter-moons");
    if (moonBtn) {
      st.filterIdx = (st.filterIdx + 1) % FILTER_MODES.length;
      updateButtons();
      console.log(`[JUPITER REV 11.5] Moon filter -> ${FILTER_MODES[st.filterIdx].label}`);
      return;
    }
    if (isJupiterContext() && st.hoveredMoon && Math.hypot(ev.clientX - st.pointerDownX, ev.clientY - st.pointerDownY) <= 6) {
      st.selectedMoon = st.hoveredMoon;
      showMoonTelemetryCard(st.selectedMoon);
    }
  }, true);

  window.addEventListener("pointerdown", (e) => {
    st.pointerDownX = e.clientX;
    st.pointerDownY = e.clientY;
  }, { passive: true });

  window.addEventListener("pointermove", (e) => {
    st.mouseX = e.clientX;
    st.mouseY = e.clientY;
    if (!isJupiterContext() || st.moons.length === 0) {
      st.hoveredMoon = null;
      return;
    }
    let best = null, bestD = 14;
    for (let i = 0; i < st.moons.length; i++) {
      const m = st.moons[i];
      if (!m._vis2d) continue;
      const d = Math.hypot(e.clientX - m._sx, e.clientY - m._sy);
      if (d < bestD) { bestD = d; best = m; }
    }
    st.hoveredMoon = best;
    const tt = document.getElementById("hover-tooltip");
    if (best && tt) {
      const col = GROUP_COLORS[best.group] || "#facc15";
      tt.style.display = "block";
      tt.style.left = e.clientX + "px";
      tt.style.top = Math.max(18, Math.min(window.innerHeight - 160, e.clientY)) + "px";
      tt.style.transform = e.clientX < 310 ? "translate(18px, -12px)" : "translate(calc(-100% - 18px), -12px)";
      tt.style.borderColor = col;
      tt.innerHTML =
        `<div class="tt-header"><span class="tt-call" style="color:${col};">🌕 ${best.name}</span>` +
        `<span class="tt-freq" style="color:#fde047;">${best.group}</span></div>` +
        `<div class="tt-meta">` +
        `Distance: <b>${Math.round(best.aKm).toLocaleString()} km</b> (${(best.aKm / R_JUPITER_KM).toFixed(1)} R_J)<br/>` +
        `Period: <b>${Math.abs(best.periodDays).toFixed(1)} d</b> (${best.retrograde ? "Retrograde ↺" : "Prograde ↻"}) &bull; i=${best.incDeg.toFixed(1)}°<br/>` +
        `Radius: <b>~${best.radiusKm} km</b> &bull; Discovered: <b>${best.year}</b> (Click for details)</div>`;
    }
  }, { passive: true });

  function rafLoop() {
    requestAnimationFrame(rafLoop);
    updateAllMoons3DAndOverlay();
  }

  loadLocalAssets().then(() => {
    setInterval(() => bindToJupiterMesh(), 300);
    const ssPanel = document.getElementById("solar-system-panel");
    if (ssPanel) {
      new MutationObserver(() => {
        if (!document.getElementById("ss-jupiter-all-moons-group")) injectExplorerJupiterMoons();
      }).observe(ssPanel, { attributes: true, childList: true, subtree: true });
    }
    requestAnimationFrame(rafLoop);
  });
}

// === [JUPITER_CASSINI_SHADER_AND_OCCLUSION_REV1254] ===
(function installJupiterCassiniAndOcclusionFix() {
  if (window.__JUPITER_REV1254_FIX) return;
  window.__JUPITER_REV1254_FIX = true;

  let cassiniTex = null;
  let lastAppliedMode = '';

  function getCassiniTexture() {
    if (cassiniTex) return cassiniTex;
    const loader = new THREE.TextureLoader();
    cassiniTex = loader.load('./assets/textures/jupiter/jupiter_cassini.jpg', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.needsUpdate = true;
      lastAppliedMode = ''; // force re-bind once loaded
      console.log('[JUPITER REV 12.54] Loaded local NASA/JPL Cassini mosaic (PIA07782).');
    });
    cassiniTex.colorSpace = THREE.SRGBColorSpace;
    cassiniTex.wrapS = THREE.RepeatWrapping;
    return cassiniTex;
  }

  function bindTexToMat(mat, tex) {
    if (!mat || !tex) return;
    tex.needsUpdate = true;
    if ('map' in mat && !mat.isShaderMaterial) {
      mat.map = tex;
      mat.needsUpdate = true;
    }
    if (mat.uniforms) {
      let bound = false;
      for (const k of ['uMap', 'map', 'uDayMap', 'uTex', 'uTexture', 'uSurfaceMap', 'tDiffuse', 'tMap']) {
        if (mat.uniforms[k] && mat.uniforms[k].value !== undefined) {
          mat.uniforms[k].value = tex;
          bound = true;
        }
      }
      if (!bound) {
        for (const [k, u] of Object.entries(mat.uniforms)) {
          if (u && u.value && u.value.isTexture && !/night|cloud|bump|norm|spec|ring/i.test(k)) {
            u.value = tex;
          }
        }
      }
      mat.needsUpdate = true;
    }
  }

  setInterval(() => {
    const btn = document.getElementById('btn-space-jupiter-map');
    const nav = window.__SPACE_NAV || window.__SPACE_NAVIGATOR;
    if (!btn || !nav) return;
    const focusId = String(nav.getFocusId?.() || '').toLowerCase();
    if (focusId !== 'jupiter') return;

    const btnTxt = String(btn.textContent || '');
    const isCassini = /cassini/i.test(btnTxt);

    // Find Jupiter mesh & enforce depthTest on all Jovian moon dots/sprites/lines
    const rootScene = window.__GLOBES_SCENE || null;
    if (!rootScene) return;

    rootScene.traverse((obj) => {
      const ud = obj.userData || {};
      const n = String(obj.name || ud.bodyId || ud.__spaceBodyId || '').toLowerCase();

      // 1. Bind Cassini texture to Jupiter's ShaderMaterial when Cassini mode is selected
      if (isCassini && (n === 'jupiter' || n === 'body_jupiter' || n === 'space_jupiter')) {
        const mesh = obj.isMesh ? obj : obj.children?.find((c) => c.isMesh && c.geometry?.type === 'SphereGeometry');
        if (mesh && mesh.material && lastAppliedMode !== btnTxt) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const tex = getCassiniTexture();
          mats.forEach((m) => bindTexToMat(m, tex));
          lastAppliedMode = btnTxt;
        }
      } else if (!isCassini && lastAppliedMode !== btnTxt) {
        lastAppliedMode = btnTxt;
      }

      // 2. Ensure Jovian moon dots/sprites/lines respect depth buffer so Jupiter occludes moons behind it
      if ((obj.isPoints || obj.isSprite || obj.isLine || obj.isMesh) && /jup|jovi|moon|amalthea|metis|adrastea|thebe|himalia|elara|pasiphae|carme|ananke|sinope|leda|lysithea|themisto/i.test(n)) {
        const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
        for (const m of mats) {
          if (m && m.depthTest === false) {
            m.depthTest = true;
            m.needsUpdate = true;
          }
        }
      }
    });
  }, 250);
})();

