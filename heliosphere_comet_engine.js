/**
 * @file heliosphere_comet_engine.js
 * @module HeliosphereCometEngine
 * @description
 * 3D Parker-Rankine Comet-Tail Heliopause, Asymmetric Termination Shock & Interstellar Inflow Engine.
 *
 * Responsibilities:
 * 1. Constructs a physically shaped Parker-Rankine half-body heliopause with IBEX 4-lobe heliotail
 *    modulation, inner termination shock, upwind bow wave, and curved interstellar neutral-gas
 *    inflow streamlines oriented toward `λ = 255.4°`, `β = +5.1°` (Voyager 1/2 exit sector).
 * 2. Signals `window.__COMET_HELIOSPHERE_READY = true` once bound for clean 250 AU startup unlock.
 */

export function initCometHeliosphere(api) {
  const { THREE, scene, camera } = api;

  const DEG2RAD = Math.PI / 180.0;
  const RAD2DEG = 180.0 / Math.PI;
  const st = {
    bound: false,
    heliopauseRadius: 0,
    hiddenWireframes: 0,
    noseSource: "pending",
    cometGroup: null,
    uniformsList: [],
    hostMesh: null
  };
  window.__HELIOSPHERE_COMET_STATE = st;

  const smoothstep = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  // Parker Rankine half-body heliopause + subtle IBEX 4-lobe heliotail modulation
  // Local +Z = upwind stagnation nose (+1.0 R0); local -Z = trailing heliotail (-3.5 R0)
  function createParkerHeliopauseGeometry(R0, segTheta = 64, segPhi = 72) {
    const geo = new THREE.BufferGeometry();
    const verts = [], uvs = [], idx = [];
    const maxTheta = 151.0 * DEG2RAD;

    for (let it = 0; it <= segTheta; it++) {
      const u = it / segTheta; // 0 = nose apex, 1 = far open tail
      const theta = u * maxTheta;
      const rParker = R0 / Math.max(0.22, Math.cos(theta * 0.5));
      const zBase = rParker * Math.cos(theta);
      const tailTaper = 1.0 - 0.08 * smoothstep(0.70, 1.0, u);
      const rhoBase = rParker * Math.sin(theta) * 0.88 * tailTaper;
      const lobeAmp = 0.065 * smoothstep(0.30, 0.88, u);

      for (let ip = 0; ip <= segPhi; ip++) {
        const v = ip / segPhi;
        const phi = v * Math.PI * 2.0;
        const rho = rhoBase * (1.0 + lobeAmp * Math.cos(4.0 * phi + Math.PI * 0.25));
        verts.push(rho * Math.cos(phi), rho * Math.sin(phi), zBase);
        uvs.push(v, u);
      }
    }

    const row = segPhi + 1;
    for (let it = 0; it < segTheta; it++) {
      for (let ip = 0; ip < segPhi; ip++) {
        const a = it * row + ip;
        const b = a + 1;
        const c = (it + 1) * row + ip;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // Asymmetric inner Termination Shock (~90 AU nose / ~129 AU tail, offset downwind)
  function createTerminationShockGeometry(R0) {
    const geo = new THREE.SphereGeometry(1.0, 56, 36);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      // Slightly blunted upwind nose (+z), elongated downwind tail (-z)
      const zStretch = z >= 0 ? 0.76 : 1.06;
      pos.setXYZ(i, x * 0.84 * R0, y * 0.82 * R0, (z * zStretch - 0.04) * R0);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  // Upwind Bow Wave / Interstellar Hydrogen Wall crescent ahead of the nose
  function createBowWaveGeometry(R0, segTheta = 28, segPhi = 56) {
    const geo = new THREE.BufferGeometry();
    const verts = [], uvs = [], idx = [];
    const maxTheta = 82.0 * DEG2RAD;

    for (let it = 0; it <= segTheta; it++) {
      const u = it / segTheta;
      const theta = u * maxTheta;
      const rArc = (1.36 * R0) / Math.max(0.45, Math.cos(theta * 0.55));
      const z = rArc * Math.cos(theta);
      const rho = rArc * Math.sin(theta) * 0.96;
      for (let ip = 0; ip <= segPhi; ip++) {
        const v = ip / segPhi;
        const phi = v * Math.PI * 2.0;
        verts.push(rho * Math.cos(phi), rho * Math.sin(phi), z);
        uvs.push(v, u);
      }
    }
    const row = segPhi + 1;
    for (let it = 0; it < segTheta; it++) {
      for (let ip = 0; ip < segPhi; ip++) {
        const a = it * row + ip, b = a + 1, c = (it + 1) * row + ip, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function createHeliopauseMaterial() {
    const uniforms = {
      uTime: { value: 0 },
      uCamFade: { value: 1.0 }
    };
    st.uniformsList.push(uniforms);
    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uCamFade;
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float ndotv = abs(dot(N, V));
          float fresnel = pow(1.0 - ndotv, 1.95);

          float t = vUv.y; // 0 = upwind nose, 1 = far tail
          float noseBoost = exp(-pow(t / 0.24, 2.0));
          float tailFade  = 1.0 - smoothstep(0.62, 0.99, t);

          // Subtle solar-wind plasma ripples streaming from nose toward heliotail
          float ripple = 0.86 + 0.14 * sin(t * 26.0 - uTime * 1.15 + sin(vUv.x * 25.1327) * 0.7);
          float streak = 0.90 + 0.10 * cos(vUv.x * 25.1327 + t * 5.0);

          vec3 noseCol  = vec3(0.60, 0.94, 1.00);
          vec3 flankCol = vec3(0.10, 0.72, 0.92);
          vec3 tailCol  = vec3(0.18, 0.36, 0.78);
          vec3 col = mix(flankCol, tailCol, smoothstep(0.28, 0.88, t));
          col = mix(col, noseCol, noseBoost * 0.78);

          float alpha = (0.045 + 0.42 * fresnel + 0.14 * noseBoost) * tailFade * ripple * streak * uCamFade;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.62));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
  }

  function createTerminationShockMaterial() {
    const uniforms = { uTime: { value: 0 }, uCamFade: { value: 1.0 } };
    st.uniformsList.push(uniforms);
    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = normalize(position);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uCamFade;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        varying vec3 vLocalDir;
        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - abs(dot(N, V)), 2.3);
          float nose = smoothstep(-0.2, 0.95, vLocalDir.z);
          float pulse = 0.92 + 0.08 * sin(uTime * 1.4 - vLocalDir.z * 8.0);
          vec3 col = mix(vec3(0.95, 0.55, 0.14), vec3(1.00, 0.88, 0.42), nose);
          float alpha = (0.02 + 0.24 * fresnel) * pulse * uCamFade;
          if (alpha < 0.003) discard;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.36));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
  }

  function createBowWaveMaterial() {
    const uniforms = { uTime: { value: 0 }, uCamFade: { value: 1.0 } };
    st.uniformsList.push(uniforms);
    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uCamFade;
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - abs(dot(N, V)), 1.6);
          float edgeFade = 1.0 - smoothstep(0.42, 0.98, vUv.y);
          vec3 col = mix(vec3(0.48, 0.56, 0.98), vec3(0.75, 0.86, 1.0), 1.0 - vUv.y);
          float alpha = (0.03 + 0.20 * fresnel) * edgeFade * uCamFade;
          if (alpha < 0.003) discard;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.32));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
  }

  function createInterstellarStreamlines(R0) {
    const grp = new THREE.Group();
    grp.name = "HeliosphereInterstellarStreamlines";
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    const count = 12;
    for (let i = 0; i < count; i++) {
      const phi = (i / count) * Math.PI * 2.0 + 0.13;
      const layerR = (i % 2 === 0 ? 1.18 : 1.44) * R0;
      const pts = [];
      const steps = 44;
      for (let s = 0; s <= steps; s++) {
        const f = s / steps;
        const theta = (0.06 + f * 0.78) * Math.PI;
        const rP = layerR / Math.max(0.24, Math.cos(theta * 0.5));
        const z = rP * Math.cos(theta);
        const rho = rP * Math.sin(theta) * 0.90;
        pts.push(new THREE.Vector3(rho * Math.cos(phi), rho * Math.sin(phi), z));
      }
      const lGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(lGeo, lineMat);
      line.renderOrder = 14;
      grp.add(line);
    }
    return grp;
  }

  // Compute the true interstellar wind inflow vector (nose direction, lambda=255.4°, beta=+5.1°)
  // anchored directly to Voyager 1 & Voyager 2 world positions when present in the scene.
  function resolveInflowNoseVector(sunWorldPos, hostWorldQuatInv) {
    let v1Pos = null, v2Pos = null;
    const tmp = new THREE.Vector3();

    scene.traverse((obj) => {
      if (v1Pos && v2Pos) return;
      const tag = String(obj.name || obj.userData?.id || obj.userData?.bodyId || obj.userData?.name || "");
      if (!tag || /orbit|ring|line|trail|label/i.test(tag)) return;
      if (!v1Pos && /voyager[\s_-]*1|\bvgr1\b/i.test(tag)) {
        obj.getWorldPosition(tmp);
        if (tmp.distanceTo(sunWorldPos) > 1.0) v1Pos = tmp.clone();
      } else if (!v2Pos && /voyager[\s_-]*2|\bvgr2\b/i.test(tag)) {
        obj.getWorldPosition(tmp);
        if (tmp.distanceTo(sunWorldPos) > 1.0) v2Pos = tmp.clone();
      }
    });

    const noseBetaRad = 5.1 * DEG2RAD;
    let noseWorld = null;
    let eclNorthWorld = new THREE.Vector3(0, 1, 0);

    if (v1Pos) {
      const u1 = v1Pos.clone().sub(sunWorldPos).normalize();
      const u2 = v2Pos ? v2Pos.clone().sub(sunWorldPos).normalize() : null;
      // Voyager 1 exited North (+35°), Voyager 2 exited South (-32°) -> verify ecliptic North sign
      if (u2 && u1.y < u2.y) eclNorthWorld.set(0, -1, 0);
      // Voyager 1's ecliptic longitude (~255°) matches the interstellar nose (255.4°) to within 0.4°
      const u1Horiz = new THREE.Vector3(u1.x, 0, u1.z);
      if (u1Horiz.lengthSq() > 1e-4) {
        u1Horiz.normalize();
        noseWorld = u1Horiz.multiplyScalar(Math.cos(noseBetaRad))
          .addScaledVector(eclNorthWorld, Math.sin(noseBetaRad))
          .normalize();
        st.noseSource = u2
          ? `Voyager 1/2 Sector Lock (V1=${(Math.acos(THREE.MathUtils.clamp(u1.dot(noseWorld), -1, 1)) * RAD2DEG).toFixed(1)}°, V2=${(Math.acos(THREE.MathUtils.clamp(u2.dot(noseWorld), -1, 1)) * RAD2DEG).toFixed(1)}° from nose)`
          : "Voyager 1 Sector Lock";
      }
    }

    if (!noseWorld) {
      // Standard right-handed Three.js heliocentric ecliptic frame (X = vernal equinox, Y = North, -Z = +90° lon)
      const lam = 255.4 * DEG2RAD;
      noseWorld = new THREE.Vector3(
        Math.cos(noseBetaRad) * Math.cos(lam),
        Math.sin(noseBetaRad),
        -Math.cos(noseBetaRad) * Math.sin(lam)
      ).normalize();
      st.noseSource = "J2000 Ecliptic (λ=255.4°, β=+5.1°)";
    }

    const noseLocal = noseWorld.clone().applyQuaternion(hostWorldQuatInv).normalize();
    const northLocal = eclNorthWorld.clone().applyQuaternion(hostWorldQuatInv).normalize();
    return { noseLocal, northLocal };
  }

  function findWireframeHeliosphereMeshes() {
    const candidates = [];
    scene.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry || !obj.material) return;
      if (obj.userData && obj.userData.__isCometHelio) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const isWire = mats.some((m) => m && m.wireframe === true);
      const nameStr = String(obj.name || obj.parent?.name || "");
      const isHelioNamed = /helio|pause|termination[\s_-]*shock/i.test(nameStr);
      if (!isWire && !isHelioNamed) return;
      if (/sky|star|celestial/i.test(nameStr)) return;

      if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
      const bsR = obj.geometry.boundingSphere ? obj.geometry.boundingSphere.radius : 0;
      if (bsR <= 5.0) return;

      // Require spherical-like proportions (ignore flat orbit rings)
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      const bb = obj.geometry.boundingBox;
      if (bb) {
        const sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y, sz = bb.max.z - bb.min.z;
        const minSide = Math.min(sx, sy, sz), maxSide = Math.max(sx, sy, sz);
        if (maxSide > 0 && minSide / maxSide < 0.35) return;
      }

      const worldScale = new THREE.Vector3();
      obj.getWorldScale(worldScale);
      const effR = bsR * Math.max(worldScale.x, worldScale.y, worldScale.z);
      candidates.push({ obj, bsR, effR, nameStr });
    });

    candidates.sort((a, b) => b.effR - a.effR);
    return candidates;
  }

  function tryBindAndUpgradeHeliosphere() {
    if (st.bound) return true;
    const found = findWireframeHeliosphereMeshes();
    if (found.length === 0) return false;

    // Largest wireframe sphere = Heliopause (~120 AU); hide all concentric wireframe shells
    const primary = found[0];
    const hpMesh = primary.obj;
    const R0 = primary.bsR;

    for (const item of found) {
      const mats = Array.isArray(item.obj.material) ? item.obj.material : [item.obj.material];
      for (const m of mats) {
        if (m) m.visible = false;
      }
      st.hiddenWireframes++;
    }

    const cometGroup = new THREE.Group();
    cometGroup.name = "CometTailHeliosphereRev106";
    cometGroup.userData.__isCometHelio = true;

    const hpShell = new THREE.Mesh(createParkerHeliopauseGeometry(R0), createHeliopauseMaterial());
    hpShell.name = "CometHeliopauseShell";
    hpShell.userData.__isCometHelio = true;
    hpShell.renderOrder = 12;
    hpShell.frustumCulled = false;
    cometGroup.add(hpShell);

    const tsShell = new THREE.Mesh(createTerminationShockGeometry(R0), createTerminationShockMaterial());
    tsShell.name = "AsymmetricTerminationShockShell";
    tsShell.userData.__isCometHelio = true;
    tsShell.renderOrder = 11;
    tsShell.frustumCulled = false;
    cometGroup.add(tsShell);

    const bowShell = new THREE.Mesh(createBowWaveGeometry(R0), createBowWaveMaterial());
    bowShell.name = "UpwindBowWaveHydrogenWall";
    bowShell.userData.__isCometHelio = true;
    bowShell.renderOrder = 13;
    bowShell.frustumCulled = false;
    cometGroup.add(bowShell);

    cometGroup.add(createInterstellarStreamlines(R0));

    // Attach as child of hpMesh so it automatically inherits Sun position, scale, and Belts/Helio visibility
    hpMesh.add(cometGroup);
    hpMesh.updateMatrixWorld(true);

    const sunWorldPos = new THREE.Vector3();
    hpMesh.getWorldPosition(sunWorldPos);
    const invQ = new THREE.Quaternion();
    hpMesh.getWorldQuaternion(invQ).invert();

    const { noseLocal, northLocal } = resolveInflowNoseVector(sunWorldPos, invQ);
    const right = new THREE.Vector3().crossVectors(northLocal, noseLocal);
    if (right.lengthSq() < 1e-5) right.set(1, 0, 0);
    right.normalize();
    const upOrtho = new THREE.Vector3().crossVectors(noseLocal, right).normalize();
    const basis = new THREE.Matrix4().makeBasis(right, upOrtho, noseLocal);
    cometGroup.quaternion.setFromRotationMatrix(basis);

    st.bound = true;
    st.heliopauseRadius = R0;
    st.cometGroup = cometGroup;
    st.hostMesh = hpMesh;

    console.log(
      `[HELIOSPHERE REV 10.6] Upgraded ${st.hiddenWireframes} wireframe shell(s) -> Parker Comet-Tail Heliopause ` +
      `(R_nose=${R0.toFixed(1)}, tail=${(R0 * 3.5).toFixed(1)}, noseDir=[${noseLocal.x.toFixed(2)},${noseLocal.y.toFixed(2)},${noseLocal.z.toFixed(2)}], src=${st.noseSource})`
    );
    return true;
  }

  // Re-verify orientation once Voyagers settle after first Space Navigator ephemeris tick
  let reoriented = false;
  const _sunPos = new THREE.Vector3();
  const _invQ = new THREE.Quaternion();
  const _scaleVec = new THREE.Vector3();

  function tick(nowMs) {
    if (!st.bound) {
      if (Math.floor(nowMs / 250) !== Math.floor((nowMs - 16) / 250)) {
        tryBindAndUpgradeHeliosphere();
      }
    } else if (st.hostMesh && st.cometGroup) {
      if (!reoriented && nowMs > 2200) {
        reoriented = true;
        st.hostMesh.getWorldPosition(_sunPos);
        st.hostMesh.getWorldQuaternion(_invQ).invert();
        const { noseLocal, northLocal } = resolveInflowNoseVector(_sunPos, _invQ);
        const right = new THREE.Vector3().crossVectors(northLocal, noseLocal);
        if (right.lengthSq() > 1e-5) {
          right.normalize();
          const upOrtho = new THREE.Vector3().crossVectors(noseLocal, right).normalize();
          st.cometGroup.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, upOrtho, noseLocal));
          console.log(`[HELIOSPHERE REV 10.6] Re-locked inflow axis -> ${st.noseSource}`);
        }
      }

      // Smoothly attenuate heliosphere haze when camera zooms deep into the inner Solar System (< 0.35 R_hp)
      st.hostMesh.getWorldPosition(_sunPos);
      st.hostMesh.getWorldScale(_scaleVec);
      const effR = st.heliopauseRadius * Math.max(_scaleVec.x, _scaleVec.y, _scaleVec.z);
      const camDist = camera.position.distanceTo(_sunPos);
      const camFade = effR > 0 ? smoothstep(effR * 0.25, effR * 0.75, camDist) : 1.0;

      const tSec = nowMs * 0.001;
      for (let i = 0; i < st.uniformsList.length; i++) {
        st.uniformsList[i].uTime.value = tSec;
        st.uniformsList[i].uCamFade.value = camFade;
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
window.__COMET_HELIOSPHERE_READY = true;
