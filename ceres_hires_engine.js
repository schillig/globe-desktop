/**
 * @file ceres_hires_engine.js
 * @module CeresHiResEngine
 * @description
 * 4K NASA Dawn Framing Camera Hi-Res Surface Shader Engine for Dwarf Planet `1 Ceres`.
 *
 * Responsibilities:
 * 1. Binds 4K NASA Dawn surface, enhanced-color mineral, and topography mosaics (`#btn-space-ceres-map`)
 *    onto the 3D Ceres mesh with Float64 heliocentric solar-terminator lighting (`uSunDir`).
 */

export function initCeresHiResEngine(api) {
  const { THREE, scene, camera, renderer } = api;

  const st = {
    rev: "10.8",
    bound: false,
    bindMethod: "none",
    sunSource: "pending",
    maps: [],
    textures: [],
    bumpTex: null,
    activeIdx: 0,
    mesh: null,
    material: null,
    spaceRoot: null,
    sunObj: null,
    ceresRadius: 1.0,
    loggedSunDiag: false
  };
  window.__CERES_HIRES_STATE = st;

  const texLoader = new THREE.TextureLoader();
  const raycaster = new THREE.Raycaster();
  const ndcCenter = new THREE.Vector2(0, 0);
  const tmpCeresW = new THREE.Vector3();
  const tmpSunW   = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();
  const tmpDir    = new THREE.Vector3(1, 0, 0);

  function loadTex(url, isColor = true) {
    return new Promise((resolve, reject) => {
      texLoader.load(
        url,
        (t) => {
          t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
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

  async function loadLocalManifest() {
    try {
      const resp = await fetch("./assets/ceres/manifest.json", { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const m = await resp.json();
      if (m && Array.isArray(m.maps) && m.maps.length > 0) st.maps = m.maps;
      if (m && m.bump) {
        try { st.bumpTex = await loadTex(m.bump, false); } catch (_e) {}
      }
    } catch (err) {
      console.warn("[CERES REV 10.8] Manifest read failed:", err);
      st.maps = [{ key: "surface", label: "4K Dawn Surface", file: "./assets/ceres/ceres_dawn_surface_4k.jpg" }];
    }

    const loaded = [];
    for (const entry of st.maps) {
      try {
        const tex = await loadTex(entry.file, true);
        loaded.push({ ...entry, tex });
      } catch (e) {
        console.warn(`[CERES REV 10.8] Failed loading ${entry.file}:`, e);
      }
    }
    st.textures = loaded;
    updateMapButton();
    console.log(`[CERES REV 10.8] Loaded ${loaded.length} local 4K NASA Dawn map(s), bump=${st.bumpTex ? "ON" : "OFF"}`);
    return loaded.length > 0;
  }

  function updateMapButton() {
    const btn = document.getElementById("btn-space-ceres-map");
    if (!btn || st.textures.length === 0) return;
    const cur = st.textures[st.activeIdx % st.textures.length];
    btn.textContent = `⚳ Map: ${cur.label}`;
    btn.title = `Click to cycle 4K NASA Dawn Ceres maps (${st.textures.map((x) => x.label).join(" / ")})`;
  }

  function createCeresShaderMaterial(initialTex, bumpTex) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap:          { value: initialTex },
        uBumpMap:      { value: bumpTex || initialTex },
        uHasBump:      { value: bumpTex ? 1.0 : 0.0 },
        uBumpStrength: { value: 0.58 },
        uSunDir:       { value: new THREE.Vector3(0.85, 0.15, 0.50).normalize() },
        uIsTopo:       { value: 0.0 }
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
        uniform sampler2D uBumpMap;
        uniform float uHasBump;
        uniform float uBumpStrength;
        uniform vec3 uSunDir;
        uniform float uIsTopo;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;

        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 L = normalize(uSunDir);
          vec3 V = normalize(cameraPosition - vWorldPos);

          float macroNdotL = dot(N, L);
          // Crisp airless-body solar terminator (smooth penumbra transition)
          float dayMask = smoothstep(-0.08, 0.16, macroNdotL);

          // Analytic sphere tangent basis for 3D crater rim relief on the sunlit hemisphere
          vec3 upRef = abs(N.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
          vec3 T = normalize(cross(upRef, N));
          vec3 B = normalize(cross(N, T));

          vec3 Nlit = N;
          if (uHasBump > 0.5 && uIsTopo < 0.5 && dayMask > 0.01) {
            vec2 du = vec2(1.0 / 4096.0, 0.0);
            vec2 dv = vec2(0.0, 1.0 / 2048.0);
            float hL = texture2D(uBumpMap, vUv - du).r;
            float hR = texture2D(uBumpMap, vUv + du).r;
            float hD = texture2D(uBumpMap, vUv - dv).r;
            float hU = texture2D(uBumpMap, vUv + dv).r;
            float bAmt = uBumpStrength * 2.2 * dayMask;
            Nlit = normalize(N - T * ((hR - hL) * bAmt) - B * ((hU - hD) * bAmt));
          }

          vec3 rawAlbedo = texture2D(uMap, vUv).rgb;
          vec3 albedo = rawAlbedo;
          if (uIsTopo < 0.5) {
            // Lift dark carbonaceous regolith in linear space so Dawn craters & bright salt faculae read crisply
            albedo = pow(max(rawAlbedo, vec3(0.0001)), vec3(0.76)) * 1.52;
          } else {
            albedo = rawAlbedo * 1.18;
          }

          // Lommel-Seeliger + Lambert blend (accurate for airless regolith bodies like Ceres/Moon)
          float mu0 = max(dot(Nlit, L), 0.0);
          float mu  = max(dot(Nlit, V), 0.12);
          float lommel = (mu0 / max(mu0 + mu, 0.16)) * 1.72;
          float diffuse = mix(mu0, lommel, 0.48);

          vec3 sunTint = uIsTopo < 0.5 ? vec3(1.03, 1.01, 0.98) : vec3(1.0);
          vec3 dayCol  = albedo * sunTint * (0.06 + 1.42 * diffuse);

          // Distinct dark side (subtle starlight floor so dark limb remains faintly readable against space)
          float nightFloor = uIsTopo > 0.5 ? 0.14 : 0.026;
          vec3 nightCol = albedo * nightFloor + vec3(0.0012, 0.0015, 0.0024);

          vec3 col = mix(nightCol, dayCol, dayMask);
          // Soft highlight roll-off so Occator bright sodium carbonate spots gleam without clipping flat
          col = col / (vec3(1.0) + col * 0.22);

          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
      transparent: false,
      depthWrite: true,
      depthTest: true
    });
  }

  function objStringsContain(obj, re) {
    if (!obj) return false;
    if (obj.name && re.test(obj.name)) return true;
    const ud = obj.userData;
    if (ud && typeof ud === "object") {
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

  function isExcludedMesh(obj) {
    if (!obj || !obj.isMesh || !obj.geometry) return true;
    if (obj.renderOrder <= -500) return true;
    if (obj.userData?.__isCometHelio || obj.userData?.__liveEarthBound) return true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    if (mats.some((m) => m && m.wireframe)) return true;
    const tag = `${obj.name || ""} ${obj.parent?.name || ""}`;
    if (/orbit|ring|line|label|halo|cloud|atmo|glow|sky|star|belt|helio/i.test(tag)) return true;
    return false;
  }

  function isCeresFocused() {
    if (document.body.dataset.uiContext === "CERES") return true;
    const bc = document.getElementById("space-breadcrumbs");
    return Boolean(bc && /\bceres\b/i.test(bc.textContent || ""));
  }

  function findSpaceRoot(mesh) {
    let cur = mesh;
    let best = scene;
    while (cur && cur.parent) {
      if (cur.parent === scene) {
        best = cur;
        break;
      }
      cur = cur.parent;
    }
    return best;
  }

  function findSpaceSunInRoot(rootObj, ceresMesh) {
    let lightCandidate = null;
    let meshCandidate = null;
    rootObj.traverse((obj) => {
      if (obj === ceresMesh) return;
      if (!lightCandidate && obj.isPointLight && obj.visible) {
        lightCandidate = obj;
      }
      if (!meshCandidate && obj.visible) {
        const nm = String(obj.name || "");
        if (objStringsContain(obj, /\bsun\b/i) && !/system|orbit|ring|line|label|corona|halo|glow|belt|helio/i.test(nm)) {
          meshCandidate = obj;
        }
      }
    });
    return lightCandidate || meshCandidate;
  }

  // Approximate J2000 heliocentric direction from 1 Ceres to the Sun (last-resort fallback)
  function computeJ2000CeresToSunDir(out) {
    const readEl = document.getElementById("space-time-readout");
    let ms = Date.now();
    if (readEl && /\d{4}-\d{2}-\d{2}/.test(readEl.textContent || "")) {
      const m = (readEl.textContent || "").match(/(\d{4}-\d{2}-\d{2})/);
      if (m) {
        const parsed = Date.parse(m[1] + "T00:00:00Z");
        if (Number.isFinite(parsed)) ms = parsed;
      }
    }
    const daysJ2000 = (ms - Date.UTC(2000, 0, 1, 12, 0, 0)) / 86400000.0;
    // 1 Ceres mean longitude: L0 ~ 153.9 deg at J2000, n ~ 0.21408 deg/day
    const lonRad = ((153.9 + 0.21408 * daysJ2000) * Math.PI) / 180.0;
    // Direction from Ceres toward Sun is opposite its heliocentric position vector
    return out.set(-Math.cos(lonRad), 0.12, -Math.sin(lonRad)).normalize();
  }

  function resolveSunDirection(ceresMesh, outDir) {
    ceresMesh.getWorldPosition(tmpCeresW);
    const minValidDist = Math.max(st.ceresRadius * 4.0, 0.05);

    // 1. Check Space Navigator's own Sun mesh or PointLight inside the same space root
    if (!st.sunObj && st.spaceRoot) {
      st.sunObj = findSpaceSunInRoot(st.spaceRoot, ceresMesh);
    }
    if (st.sunObj) {
      st.sunObj.getWorldPosition(tmpSunW);
      const d = tmpSunW.distanceTo(tmpCeresW);
      if (d > minValidDist) {
        st.sunSource = `${st.sunObj.isPointLight ? "PointLight" : "SpaceSun"}("${st.sunObj.name || "sun"}", d=${d.toFixed(1)})`;
        return outDir.subVectors(tmpSunW, tmpCeresW).normalize();
      }
    }

    // 2. Check any active DirectionalLight inside spaceRoot
    let dirLightFound = null;
    if (st.spaceRoot) {
      st.spaceRoot.traverse((o) => {
        if (!dirLightFound && o.isDirectionalLight && o.visible && o.intensity > 0.05) {
          dirLightFound = o;
        }
      });
    }
    if (dirLightFound) {
      dirLightFound.getWorldPosition(tmpSunW);
      if (dirLightFound.target) dirLightFound.target.getWorldPosition(tmpTarget);
      else tmpTarget.set(0, 0, 0);
      tmpDir.subVectors(tmpSunW, tmpTarget);
      if (tmpDir.lengthSq() > 1e-6) {
        st.sunSource = `DirectionalLight("${dirLightFound.name || "dir"}")`;
        return outDir.copy(tmpDir).normalize();
      }
    }

    // 3. Heliocentric coordinates where Sun sits at origin (0,0,0) and Ceres orbits away from origin
    const distFromOrigin = tmpCeresW.length();
    if (distFromOrigin > minValidDist) {
      st.sunSource = `HeliocentricOrigin(d=${distFromOrigin.toFixed(1)})`;
      return outDir.copy(tmpCeresW).negate().normalize();
    }

    // 4. Whole-scene visible PointLight / DirectionalLight fallback (e.g. if spaceRoot was scene)
    let sceneLight = null;
    scene.traverse((o) => {
      if (!sceneLight && o.isPointLight && o.visible && o.intensity > 0.05) {
        o.getWorldPosition(tmpSunW);
        if (tmpSunW.distanceTo(tmpCeresW) > minValidDist) sceneLight = o;
      }
    });
    if (sceneLight) {
      sceneLight.getWorldPosition(tmpSunW);
      st.sunSource = `ScenePointLight(d=${tmpSunW.distanceTo(tmpCeresW).toFixed(1)})`;
      return outDir.subVectors(tmpSunW, tmpCeresW).normalize();
    }

    // 5. Guaranteed non-degenerate J2000 Ceres->Sun vector
    st.sunSource = "J2000-Ceres-Ephemeris";
    return computeJ2000CeresToSunDir(outDir);
  }

  function findCeresMesh() {
    let ceresMesh = null;
    let method = "none";

    scene.traverse((obj) => {
      if (!ceresMesh && !isExcludedMesh(obj)) {
        if (objStringsContain(obj, /\bceres\b/i) || objStringsContain(obj.parent, /\bceres\b/i)) {
          ceresMesh = obj;
          method = "name/userData";
        }
      }
    });

    if (!ceresMesh && isCeresFocused() && camera) {
      raycaster.setFromCamera(ndcCenter, camera);
      const hits = raycaster.intersectObjects(scene.children, true);
      for (let i = 0; i < hits.length; i++) {
        const m = hits[i].object;
        if (isExcludedMesh(m)) continue;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        const bb = m.geometry.boundingBox;
        if (bb) {
          const sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y, sz = bb.max.z - bb.min.z;
          const mn = Math.min(sx, sy, sz), mx = Math.max(sx, sy, sz);
          if (mx <= 0 || mn / mx < 0.55) continue;
        }
        ceresMesh = m;
        method = `raycast-center(dist=${hits[i].distance.toFixed(2)})`;
        break;
      }
    }

    return { ceresMesh, method };
  }

  function applyActiveTexture() {
    if (!st.material || st.textures.length === 0) return;
    const item = st.textures[st.activeIdx % st.textures.length];
    st.material.uniforms.uMap.value = item.tex;
    st.material.uniforms.uIsTopo.value = item.key === "topo" ? 1.0 : 0.0;
    st.material.needsUpdate = true;
    updateMapButton();
    console.log(`[CERES REV 10.8] Active map -> ${item.label} (${item.width || 4096}x${item.height || 2048}, layer=${item.layer || "local"})`);
  }

  function bindToCeresMesh() {
    if (st.textures.length === 0) return false;
    if (st.bound && st.mesh) {
      if (st.mesh.material !== st.material) {
        st.mesh.material = st.material;
      }
      return true;
    }

    const { ceresMesh, method } = findCeresMesh();
    if (!ceresMesh) return false;

    if (!ceresMesh.geometry.boundingSphere) ceresMesh.geometry.computeBoundingSphere();
    const r = ceresMesh.geometry.boundingSphere ? ceresMesh.geometry.boundingSphere.radius : 1.0;
    const vCount = ceresMesh.geometry.attributes?.position?.count || 0;
    if (r > 0 && vCount < 4000) {
      const oldGeo = ceresMesh.geometry;
      ceresMesh.geometry = new THREE.SphereGeometry(r, 128, 96);
      if (oldGeo && typeof oldGeo.dispose === "function") oldGeo.dispose();
    }

    const mat = createCeresShaderMaterial(st.textures[0].tex, st.bumpTex);
    const oldMat = ceresMesh.material;
    ceresMesh.material = mat;
    if (oldMat && typeof oldMat.dispose === "function") oldMat.dispose();
    ceresMesh.userData.__ceresHiResBound = true;

    st.mesh = ceresMesh;
    st.material = mat;
    st.ceresRadius = r > 0 ? r : 1.0;
    st.spaceRoot = findSpaceRoot(ceresMesh);
    st.sunObj = findSpaceSunInRoot(st.spaceRoot, ceresMesh);
    st.bound = true;
    st.bindMethod = method;

    const origBefore = ceresMesh.onBeforeRender;
    ceresMesh.onBeforeRender = function (rObj, scn, cam, geo, m, grp) {
      if (origBefore) origBefore.call(this, rObj, scn, cam, geo, m, grp);
      resolveSunDirection(ceresMesh, mat.uniforms.uSunDir.value);
      if (!st.loggedSunDiag && isCeresFocused()) {
        st.loggedSunDiag = true;
        const sd = mat.uniforms.uSunDir.value;
        console.log(
          `[CERES REV 10.8] Sun lighting locked -> source=${st.sunSource} | ` +
          `uSunDir=(${sd.x.toFixed(3)}, ${sd.y.toFixed(3)}, ${sd.z.toFixed(3)}) | ` +
          `ceresWorld=(${tmpCeresW.x.toFixed(1)}, ${tmpCeresW.y.toFixed(1)}, ${tmpCeresW.z.toFixed(1)})`
        );
      }
    };

    applyActiveTexture();
    console.log(
      `[CERES REV 10.8] Bound 4K NASA Dawn shader via ${method} to "${ceresMesh.name || ceresMesh.parent?.name || "(unnamed)"}" ` +
      `(r=${st.ceresRadius.toFixed(4)}, maps=${st.textures.length}, bump=${st.bumpTex ? "ON" : "OFF"})`
    );
    return true;
  }

  window.addEventListener("click", (ev) => {
    const btn = ev.target?.closest?.("#btn-space-ceres-map");
    if (!btn || st.textures.length === 0) return;
    st.activeIdx = (st.activeIdx + 1) % st.textures.length;
    applyActiveTexture();
  }, true);

  loadLocalManifest().then((ok) => {
    if (!ok) return;
    setInterval(() => bindToCeresMesh(), 300);
  });
}
