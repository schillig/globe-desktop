/**
 * @file solar/space_scene.js
 * @module UnifiedSolarSpaceScene
 * @description
 * Unified Floating-Origin 3D Solar System Scene Graph Builder (Sun to 260 AU).
 *
 * Responsibilities:
 * 1. Instantiates 3D planetary/lunar/dwarf-planet spheres, Keplerian orbital polylines, Asteroid
 *    & Kuiper Belt point clouds, and departing interstellar spacecraft trajectories (`SOLAR_CATALOG`).
 * 2. Updates mesh positions every frame in camera-relative floating-origin scene coordinates so
 *    sub-kilometer spacecraft and 250 AU outer orbits coexist without WebGL Float32 jitter.
 */
import * as THREE from '../node_modules/three/build/three.module.js';
import { AU_KM, SOLAR_CATALOG, CATALOG_BY_ID } from './catalog.js';
import { computeBodyOrbitPointsAu, computeMoonOrbitPointsMm, probePositionAuAtYear } from './ephemeris.js';
import { probeUrlCaptureTimestamp, registerImageCapture, formatCaptureTimestamp } from '../image_metadata_helper.js';
console.info('[SPACE SCENE] Floating-origin 3D Solar System scene builder loaded.');

function seededRand(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createProceduralBodyTexture(body) {
  const w = 512, h = 256;
  const cvs = document.createElement('canvas');
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext('2d');
  const rng = seededRand(hashString(body.id));
  const [c1, c2, c3] = body.palette || [body.color, '#475569', '#e2e8f0'];

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, c3);
  grad.addColorStop(0.2, c1);
  grad.addColorStop(0.5, c2);
  grad.addColorStop(0.8, c1);
  grad.addColorStop(1.0, c3);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (body.id === 'sun') {
    ctx.fillStyle = '#ffaa00';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) {
      const x = rng() * w, y = rng() * h;
      const r = 1.5 + rng() * 6;
      ctx.fillStyle = rng() > 0.45 ? 'rgba(255, 245, 190, 0.35)' : 'rgba(220, 65, 5, 0.35)';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    // Subtle sunspot groups in +/- 15..25 deg active belts
    for (let s = 0; s < 14; s++) {
      const x = rng() * w;
      const y = h * (rng() > 0.5 ? 0.38 : 0.62) + (rng() - 0.5) * 18;
      ctx.fillStyle = 'rgba(40, 12, 0, 0.72)';
      ctx.beginPath(); ctx.arc(x, y, 2.2 + rng() * 3.5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (body.id === 'earth') {
    ctx.fillStyle = '#0e4d92';
    ctx.fillRect(0, 0, w, h);
    // Stylized continents
    ctx.fillStyle = '#2d7a46';
    const blobs = [
      [110, 82, 52, 34], [148, 152, 26, 42], [268, 72, 48, 26],
      [278, 134, 34, 44], [356, 86, 68, 38], [418, 174, 28, 20]
    ];
    for (const [bx, by, rx, ry] of blobs) {
      ctx.beginPath(); ctx.ellipse(bx, by, rx, ry, 0.2, 0, Math.PI * 2); ctx.fill();
    }
    // Polar ice + cloud wisps
    ctx.fillStyle = 'rgba(245, 250, 255, 0.92)';
    ctx.fillRect(0, 0, w, 16); ctx.fillRect(0, h - 18, w, 18);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.ellipse(rng() * w, 18 + rng() * (h - 36), 8 + rng() * 32, 2 + rng() * 5, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (body.banded) {
    // Gas/Ice Giant atmospheric zonal bands
    for (let y = 0; y < h; y += 3) {
      const band = Math.sin(y * 0.16 + rng() * 0.4) * 0.5 + 0.5;
      ctx.fillStyle = band > 0.65 ? c3 : band > 0.35 ? c1 : c2;
      ctx.globalAlpha = 0.52;
      ctx.fillRect(0, y, w, 4);
    }
    ctx.globalAlpha = 1.0;
    if (body.greatRedSpot) {
      ctx.fillStyle = '#c84b28';
      ctx.beginPath(); ctx.ellipse(w * 0.39, h * 0.62, 24, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f5d0a9'; ctx.lineWidth = 2.5; ctx.stroke();
    }
  } else {
    // Rocky / Icy cratered surface
    for (let i = 0; i < 420; i++) {
      const x = rng() * w, y = rng() * h;
      const r = 1.5 + rng() * 14;
      ctx.fillStyle = rng() > 0.5 ? c2 : c3;
      ctx.globalAlpha = 0.18 + rng() * 0.25;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1.0;
    if (body.polarCaps) {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
      ctx.fillRect(0, 0, w, 12); ctx.fillRect(0, h - 14, w, 14);
    }
    if (body.id === 'pluto') {
      // Tombaugh Regio heart
      ctx.fillStyle = 'rgba(248, 240, 232, 0.85)';
      ctx.beginPath(); ctx.ellipse(w * 0.74, h * 0.43, 34, 26, -0.15, 0, Math.PI * 2); ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createRingTexture(ringCfg) {
  const cvs = document.createElement('canvas');
  cvs.width = 512; cvs.height = 16;
  const ctx = cvs.getContext('2d');
  ctx.clearRect(0, 0, 512, 16);
  const col = new THREE.Color(ringCfg.color || '#d9c59b');
  const r = Math.round(col.r * 255), g = Math.round(col.g * 255), b = Math.round(col.b * 255);

  for (let x = 0; x < 512; x++) {
    const t = x / 511.0;
    let alpha = ringCfg.opacity || 0.5;
    if (ringCfg.detailedSaturn) {
      // C ring (0.0-0.2), B ring (0.2-0.58), Cassini gap (0.58-0.65), A ring (0.65-0.92), Encke gap (0.85-0.865), F ring (0.97)
      if (t < 0.05) alpha = 0.08;
      else if (t < 0.20) alpha = 0.25 + 0.15 * Math.sin(t * 90);
      else if (t < 0.58) alpha = 0.78 + 0.18 * Math.sin(t * 170);
      else if (t < 0.65) alpha = 0.04; // Cassini Division
      else if (t < 0.845) alpha = 0.58 + 0.12 * Math.sin(t * 210);
      else if (t < 0.865) alpha = 0.06; // Encke Gap
      else if (t < 0.925) alpha = 0.52;
      else if (t > 0.965 && t < 0.985) alpha = 0.45; // F ring
      else alpha = 0.0;
    } else {
      alpha *= (0.4 + 0.6 * Math.sin(t * Math.PI)) * (0.65 + 0.35 * Math.sin(t * 120));
    }
    ctx.fillStyle = `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha))})`;
    ctx.fillRect(x, 0, 1, 16);
  }
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlanetShaderMaterial(tex, isSun = false, atmoHex = null, reliefOpts = null) {
  if (isSun) {
    return new THREE.MeshBasicMaterial({ map: tex });
  }
  const atmoCol = atmoHex ? new THREE.Color(atmoHex) : new THREE.Color(0x000000);
  const hasAtmo = atmoHex ? 1.0 : 0.0;
  const hasRelief = reliefOpts && reliefOpts.reliefTex ? 1.0 : 0.0;
  const reliefTex = (reliefOpts && reliefOpts.reliefTex) ? reliefOpts.reliefTex : tex;
  const reliefStrength = (reliefOpts && typeof reliefOpts.strength === 'number') ? reliefOpts.strength : 2.6;
  const texelX = (reliefOpts && reliefOpts.texelX) ? reliefOpts.texelX : (1.0 / 3840.0);
  const texelY = (reliefOpts && reliefOpts.texelY) ? reliefOpts.texelY : (1.0 / 1920.0);

  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: tex },
      uReliefMap: { value: reliefTex },
      uHasRelief: { value: hasRelief },
      uReliefStrength: { value: reliefStrength },
      uTexelSize: { value: new THREE.Vector2(texelX, texelY) },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
      uAtmoColor: { value: atmoCol },
      uHasAtmo: { value: hasAtmo },
      uLonOffset: { value: 0.0 },
      uNightFill: { value: 0.28 },
      uFullLit: { value: 0.0 }
    },
    vertexShader: `
      uniform float uLonOffset;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldUp;
      varying vec3 vViewDir;
      void main() {
        vUv = vec2(uv.x + uLonOffset, uv.y);
        mat3 nMat = mat3(modelMatrix);
        vWorldNormal = normalize(nMat * normal);
        vWorldUp = normalize(nMat * vec3(0.0, 1.0, 0.0));
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform sampler2D uReliefMap;
      uniform float uHasRelief;
      uniform float uReliefStrength;
      uniform vec2 uTexelSize;
      uniform vec3 uSunDir;
      uniform vec3 uAtmoColor;
      uniform float uHasAtmo;
      uniform float uNightFill;
      uniform float uFullLit;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldUp;
      varying vec3 vViewDir;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(vViewDir);
        vec3 Nshaded = N;

        if (uHasRelief > 0.5) {
          vec3 upRef = abs(dot(N, vWorldUp)) < 0.995 ? vWorldUp : vec3(1.0, 0.0, 0.0);
          vec3 T = normalize(cross(upRef, N));
          vec3 B = normalize(cross(N, T));
          vec2 du = vec2(uTexelSize.x * 1.5, 0.0);
          vec2 dv = vec2(0.0, uTexelSize.y * 1.5);
          float hL = texture2D(uReliefMap, vec2(fract(vUv.x - du.x), vUv.y)).r;
          float hR = texture2D(uReliefMap, vec2(fract(vUv.x + du.x), vUv.y)).r;
          float hD = texture2D(uReliefMap, vec2(vUv.x, clamp(vUv.y - dv.y, 0.002, 0.998))).r;
          float hU = texture2D(uReliefMap, vec2(vUv.x, clamp(vUv.y + dv.y, 0.002, 0.998))).r;
          // Dampen bump near poles to prevent pinch artifacts
          float poleFade = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
          float s = uReliefStrength * poleFade;
          Nshaded = normalize(N - ((hR - hL) * T + (hU - hD) * B) * s);
        }

        float ndotlMacro = dot(N, L);
        float ndotl = dot(Nshaded, L);
        float ndotv = max(0.05, dot(Nshaded, V));
        vec3 albedo = texture2D(uMap, vUv).rgb;

        vec3 base;
        if (uHasRelief > 0.5) {
          // Physically-inspired Lommel-Seeliger + Lambert regolith blend for airless cratered worlds
          float terminatorMask = smoothstep(-0.14, 0.08, ndotlMacro);
          float ls = max(0.0, ndotl) / max(0.22, max(0.0, ndotl) + ndotv);
          float lambert = max(0.0, ndotl);
          float sunlit = mix(lambert, ls * 1.65, 0.55) * terminatorMask;
          // Subtle micro-relief detail on dark side + starlight fill
          float nightFill = 0.09 + 0.05 * clamp(dot(Nshaded, V), 0.0, 1.0);
          base = albedo * (sunlit * 1.08 + nightFill);
        } else {
          // REV 8.7: Clean single-exposure spherical lighting (preserves baked spacecraft relief without double-rims)
          float terminator = smoothstep(-0.16, 0.24, ndotlMacro);
          float lambert = max(0.0, ndotlMacro);
          float sunlit = mix(pow(lambert, 0.68), terminator, 0.32);
          float nightFill = 0.11;
          base = albedo * (sunlit * 0.96 + nightFill);
        }

        if (uHasAtmo > 0.5) {
          float rim = pow(1.0 - max(0.0, dot(N, V)), 3.0);
          base += uAtmoColor * rim * (0.25 + 0.55 * max(0.0, ndotlMacro));
        }
        gl_FragColor = vec4(base, 1.0);
      
        // REV 12.23: Dark-side visibility lift & Full 360-deg inspection mode
        vec3 texBase1223 = texture2D(uMap, vUv).rgb;
        vec3 lifted1223 = max(gl_FragColor.rgb, texBase1223 * uNightFill);
        float limb1223 = 0.84 + 0.16 * max(dot(N, V), 0.0);
        vec3 fullLit1223 = texBase1223 * (1.06 * limb1223);
        gl_FragColor.rgb = mix(lifted1223, fullLit1223, uFullLit);
      }
    `
  });
}

function createDeepSpaceProbe3DMesh(colorHex) {
  const grp = new THREE.Group();
  // High-gain parabolic dish (radius ~1.0 in local units)
  const dishGeo = new THREE.CylinderGeometry(1.0, 0.15, 0.25, 24, 1, true);
  const dishMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.35,
    metalness: 0.25,
    emissive: 0x1e293b,
    emissiveIntensity: 0.25,
    side: THREE.DoubleSide
  });
  const dish = new THREE.Mesh(dishGeo, dishMat);
  dish.rotation.x = Math.PI * 0.5;
  grp.add(dish);

  // Decagonal MLI bus
  const bus = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 0.4, 10),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex),
      roughness: 0.35,
      metalness: 0.72,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: 0.22
    })
  );
  bus.rotation.x = Math.PI * 0.5;
  bus.position.z = -0.35;
  grp.add(bus);

  // RTG power boom + long magnetometer boom
  const rtg = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 2.2, 8),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.68, emissive: 0x331c00, emissiveIntensity: 0.25 })
  );
  rtg.rotation.z = Math.PI * 0.42;
  rtg.position.set(1.1, -0.3, -0.35);
  grp.add(rtg);

  const mag = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 4.2, 6),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.75, emissive: 0x1e293b, emissiveIntensity: 0.2 })
  );
  mag.rotation.z = -Math.PI * 0.35;
  mag.position.set(-1.8, 0.8, -0.35);
  grp.add(mag);
  return grp;
}

function createParticleBelt(count, innerAu, outerAu, thicknessAu, colorHex, seed) {
  const rng = seededRand(seed);
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = innerAu + (outerAu - innerAu) * Math.pow(rng(), 0.9);
    const theta = rng() * Math.PI * 2.0;
    const y = (rng() - 0.5) * 2.0 * thicknessAu * (0.3 + 0.7 * rng());
    pos[i * 3] = r * Math.cos(theta);
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = -r * Math.sin(theta);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: new THREE.Color(colorHex),
    size: 2.0,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.55,
    depthWrite: false
  });
  return new THREE.Points(geo, mat);
}

function createHeliosphereRing(radiusAu, colorHex, dashed = false) {
  const segs = 160;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2.0;
    pts.push(new THREE.Vector3(radiusAu * Math.cos(a), 0, -radiusAu * Math.sin(a)));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = dashed
    ? new THREE.LineDashedMaterial({ color: new THREE.Color(colorHex), dashSize: radiusAu * 0.06, gapSize: radiusAu * 0.04, transparent: true, opacity: 0.55, depthWrite: false })
    : new THREE.LineBasicMaterial({ color: new THREE.Color(colorHex), transparent: true, opacity: 0.45, depthWrite: false });
  const line = new THREE.Line(geo, mat);
  if (dashed) line.computeLineDistances();
  return line;
}

export function createUnifiedSolarSpaceScene(scene, renderer = null) {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'UnifiedSolarSpaceGroup';
  rootGroup.visible = false;
  scene.add(rootGroup);

  // Group for all AU-scaled heliocentric structures (planet/KBO orbits, belts, heliosphere, probe tracks)
  const helioGroup = new THREE.Group();
  helioGroup.name = 'HeliocentricAUGroup';
  rootGroup.add(helioGroup);

  const bodyMeshes = new Map();
  const bodyOrbits = new Map();
  const moonOrbitLines = new Map();

  // 1. Build 3D meshes & orbit lines for every catalog body
  const sphereGeoUltra = new THREE.SphereGeometry(1.0, 160, 112);
  function createTriaxialMoonGeometry(sx, sy, sz, widthSegs = 128, heightSegs = 96) {
    const g = new THREE.SphereGeometry(1, widthSegs, heightSegs);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, pos.getX(i) * sx, pos.getY(i) * sy, pos.getZ(i) * sz);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  // Authentic IAU/NASA triaxial shapes normalized by mean radius (Phobos 13.08x11.40x9.30 km, Deimos 7.5x6.1x5.2 km)
  const phobosEllipsoidGeo = createTriaxialMoonGeometry(1.161, 0.825, 1.012, 128, 96);
  const deimosEllipsoidGeo = createTriaxialMoonGeometry(1.210, 0.839, 0.984, 112, 84);
  const sphereGeoHi = new THREE.SphereGeometry(1.0, 64, 48);
  const sphereGeoMed = new THREE.SphereGeometry(1.0, 32, 24);

  for (const body of SOLAR_CATALOG) {
    let obj;
    if (body.isSpacecraft) {
      obj = createDeepSpaceProbe3DMesh(body.color);
    } else if (body.bilobed) {
      // Contact binary Arrokoth (2 joined flattened lobes)
      obj = new THREE.Group();
      const tex = createProceduralBodyTexture(body);
      const mat = createPlanetShaderMaterial(tex, false, null);
      const lobe1 = new THREE.Mesh(sphereGeoMed, mat);
      lobe1.scale.set(0.75, 0.52, 0.72);
      lobe1.position.set(-0.45, 0, 0);
      const lobe2 = new THREE.Mesh(sphereGeoMed, mat);
      lobe2.scale.set(0.55, 0.42, 0.54);
      lobe2.position.set(0.52, 0, 0);
      obj.add(lobe1, lobe2);
      obj.userData.shaderMat = mat;
    } else {
      obj = new THREE.Group();
      const tex = createProceduralBodyTexture(body);
      const mat = createPlanetShaderMaterial(tex, body.id === 'sun', body.atmoColor || null);
      const geo = body.id === 'phobos' ? phobosEllipsoidGeo : body.id === 'deimos' ? deimosEllipsoidGeo : ((body.id === 'mercury' || body.id === 'venus' || body.id === 'mars') ? sphereGeoUltra : ((body.group === 'planet' || body.id === 'sun') ? sphereGeoHi : sphereGeoMed));
      const mesh = new THREE.Mesh(geo, mat);
      if (body.shapeScale) mesh.scale.set(body.shapeScale[0], body.shapeScale[1], body.shapeScale[2]);
      obj.add(mesh);
      obj.userData.surfaceMesh = mesh;
      obj.userData.shaderMat = mat;

      // Tilt axis
      if (body.tiltDeg) {
        obj.rotation.z = THREE.MathUtils.degToRad(body.tiltDeg);
      }

      // Planetary rings
      if (body.rings) {
        const ringGeo = new THREE.RingGeometry(body.rings.innerMult, body.rings.outerMult, 128, 1);
        // Remap UVs radially (0 at inner edge, 1 at outer edge)
        const pos = ringGeo.attributes.position;
        const uv = ringGeo.attributes.uv;
        const span = body.rings.outerMult - body.rings.innerMult;
        for (let i = 0; i < pos.count; i++) {
          const r = Math.hypot(pos.getX(i), pos.getY(i));
          uv.setXY(i, (r - body.rings.innerMult) / span, 0.5);
        }
        const ringMat = new THREE.MeshBasicMaterial({
          map: createRingTexture(body.rings),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: body.rings.opacity || 0.8,
          depthWrite: false
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = -Math.PI * 0.5;
        obj.add(ringMesh);
      }

      // Solar glow halo sprite
      if (body.id === 'sun') {
        const glowCvs = document.createElement('canvas');
        glowCvs.width = 256; glowCvs.height = 256;
        const gCtx = glowCvs.getContext('2d');
        const g = gCtx.createRadialGradient(128, 128, 18, 128, 128, 128);
        g.addColorStop(0.0, 'rgba(255, 240, 180, 0.95)');
        g.addColorStop(0.28, 'rgba(255, 165, 30, 0.55)');
        g.addColorStop(0.65, 'rgba(255, 90, 0, 0.14)');
        g.addColorStop(1.0, 'rgba(255, 50, 0, 0.0)');
        gCtx.fillStyle = g; gCtx.fillRect(0, 0, 256, 256);
        const glowSpr = new THREE.Sprite(new THREE.SpriteMaterial({
          map: new THREE.CanvasTexture(glowCvs),
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          transparent: true
        }));
        glowSpr.scale.set(4.8, 4.8, 1);
        obj.add(glowSpr);
      }
    }

    obj.frustumCulled = false;
    rootGroup.add(obj);
    bodyMeshes.set(body.id, obj);

    // Heliocentric Orbit Ring
    if (body.orbit) {
      const pts = computeBodyOrbitPointsAu(body, body.orbit.e > 0.4 ? 384 : 220);
      if (pts) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
        const mat = new THREE.LineBasicMaterial({
          color: new THREE.Color(body.color || '#64748b'),
          transparent: true,
          opacity: body.group === 'planet' ? 0.48 : 0.28,
          depthWrite: false
        });
        const line = new THREE.Line(geo, mat);
        line.frustumCulled = false;
        helioGroup.add(line);
        bodyOrbits.set(body.id, line);
      }
    }

    // Moon Orbit Ring (in Mm relative to parent)
    if (body.moonOrbit) {
      const pBody = CATALOG_BY_ID.get(body.parent);
      const pts = computeMoonOrbitPointsMm(body, pBody ? pBody.tiltDeg : 0, 128);
      if (pts) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
        const mat = new THREE.LineBasicMaterial({
          color: new THREE.Color(body.color || '#94a3b8'),
          transparent: true,
          opacity: 0.42,
          depthWrite: false
        });
        const line = new THREE.Line(geo, mat);
        line.frustumCulled = false;
        rootGroup.add(line);
        moonOrbitLines.set(body.id, line);
      }
    }

    // Deep-Space Probe Hyperbolic Outbound Trajectory (Launch -> 2038)
    if (body.probe) {
      const p2026 = probePositionAuAtYear(body.probe, 2026.0);
      const p2038 = probePositionAuAtYear(body.probe, 2038.0);
      const pts = [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(p2026.x, p2026.y, p2026.z),
        new THREE.Vector3(p2038.x, p2038.y, p2038.z)
      ];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: new THREE.Color(body.color || '#4ade80'),
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      helioGroup.add(line);
      bodyOrbits.set(body.id, line);
    }
  }

  // 2. Asteroid Belt (2.1 - 3.3 AU), Kuiper Belt (30 - 50 AU) & Heliosphere Shells (90 / 120 / 220 AU)
  const beltsAndHelioGroup = new THREE.Group();
  helioGroup.add(beltsAndHelioGroup);

  const asteroidBelt = createParticleBelt(3500, 2.15, 3.25, 0.18, '#a8a29e', 101);
  const kuiperBelt = createParticleBelt(4500, 30.2, 50.0, 2.8, '#7dd3fc', 202);
  beltsAndHelioGroup.add(asteroidBelt, kuiperBelt);

  const termShockRing = createHeliosphereRing(90.0, '#f59e0b', true);
  const heliopauseRing = createHeliosphereRing(120.0, '#38bdf8', true);
  const voyager2036Ring = createHeliosphereRing(210.0, '#4ade80', true);
  const helioSphereMesh = new THREE.Mesh(
    new THREE.SphereGeometry(120.0, 48, 32),
    new THREE.MeshBasicMaterial({
      color: 0x0ea5e9, wireframe: true, transparent: true, opacity: 0.08, depthWrite: false
    })
  );
  beltsAndHelioGroup.add(termShockRing, heliopauseRing, voyager2036Ring, helioSphereMesh);

  const _tmpSunDir = new THREE.Vector3();

  /**
   * Synchronizes all 54 3D objects, rings, belts, and heliosphere in floating-origin coordinates
   * where `focusId` is anchored at exact (0, 0, 0) and camera sits at `1000.0` WebGL units.
   */
  function syncScene(stateMap, focusId, camDistKm, utcMs, opts) {
    const focusSt = stateMap.get(focusId) || stateMap.get('sun');
    const unitsPerKm = 1000.0 / Math.max(1.0, camDistKm);
    const enhancedScale = Boolean(opts && opts.enhancedScale);
    const showOrbits = opts ? Boolean(opts.showOrbits) : true;
    const showBelts = opts ? Boolean(opts.showBelts) : true;
    const camDistAu = camDistKm / AU_KM;

    // Position AU-scaled heliocentric group (only visible when not deep inside a tiny moon close-up)
    const showHelioGroup = camDistKm > 50000.0;
    helioGroup.visible = showHelioGroup;
    if (showHelioGroup) {
      helioGroup.position.set(
        -focusSt.xKm * unitsPerKm,
        -focusSt.yKm * unitsPerKm,
        -focusSt.zKm * unitsPerKm
      );
      helioGroup.scale.setScalar(AU_KM * unitsPerKm);
    }

    beltsAndHelioGroup.visible = showBelts && camDistAu > 0.35;
    asteroidBelt.visible = camDistAu > 0.4 && camDistAu < 35.0;
    kuiperBelt.visible = camDistAu > 4.0;
    helioSphereMesh.visible = camDistAu > 35.0;

    for (const [id, line] of bodyOrbits.entries()) {
      line.visible = showOrbits;
    }

    const sunSt = stateMap.get('sun');
    const hrsSinceJ2000 = (utcMs - Date.UTC(2000, 0, 1, 12, 0, 0)) / 3600000.0;

    for (const body of SOLAR_CATALOG) {
      const obj = bodyMeshes.get(body.id);
      const st = stateMap.get(body.id);
      if (!obj || !st) continue;

      const dxKm = st.xKm - focusSt.xKm;
      const dyKm = st.yKm - focusSt.yKm;
      const dzKm = st.zKm - focusSt.zKm;

      const px = dxKm * unitsPerKm;
      const py = dyKm * unitsPerKm;
      const pz = dzKm * unitsPerKm;
      const distUnits = Math.hypot(px, py, pz);

      // Hide far-off sub-pixel meshes beyond frustum so they never cause clipping artifacts
      if (distUnits > 1200000.0 && body.id !== focusId) {
        obj.visible = false;
      } else {
        obj.visible = true;
        obj.position.set(px, py, pz);

        let rUnits = body.radiusKm * unitsPerKm;
        if (body.isSpacecraft) {
          rUnits = body.id === focusId ? Math.max(rUnits, 120.0) : Math.max(rUnits, 6.0);
        } else if (enhancedScale) {
          // Smooth minimum size floor in Enhanced mode (shrinks back to true 1:1 as you zoom in!)
          const floor =
            body.id === 'sun' ? 44.0 :
            body.group === 'planet' ? (body.radiusKm > 20000 ? 24.0 : 14.0) :
            body.group === 'kbo' ? 8.5 :
            body.group === 'moon' ? (camDistAu < 0.15 ? 8.0 : 0.0) : 6.0;
          rUnits = Math.max(rUnits, floor);
        }
        obj.scale.setScalar(Math.max(0.001, rUnits));

        // Spin rotation
        if (body.rotHours && obj.userData.surfaceMesh) {
          obj.userData.surfaceMesh.rotation.y = ((hrsSinceJ2000 / body.rotHours) * Math.PI * 2.0) % (Math.PI * 2.0);
        }

        // Solar lighting direction uniform
        if (obj.userData.shaderMat && obj.userData.shaderMat.uniforms && obj.userData.shaderMat.uniforms.uSunDir) {
          _tmpSunDir.set(sunSt.xKm - st.xKm, sunSt.yKm - st.yKm, sunSt.zKm - st.zKm).normalize();
          obj.userData.shaderMat.uniforms.uSunDir.value.copy(_tmpSunDir);
        }
      }

      // Moon orbit ring positioning
      const mLine = moonOrbitLines.get(body.id);
      if (mLine) {
        const pSt = stateMap.get(body.parent);
        const parentDistKm = pSt ? Math.hypot(pSt.xKm - focusSt.xKm, pSt.yKm - focusSt.yKm, pSt.zKm - focusSt.zKm) : 1e12;
        const showMoonRing = showOrbits && (focusId === body.parent || focusId === body.id || (parentDistKm < AU_KM * 0.25 && camDistAu < 0.45));
        mLine.visible = showMoonRing;
        if (showMoonRing && pSt) {
          mLine.position.set(
            (pSt.xKm - focusSt.xKm) * unitsPerKm,
            (pSt.yKm - focusSt.yKm) * unitsPerKm,
            (pSt.zKm - focusSt.zKm) * unitsPerKm
          );
          mLine.scale.setScalar(1000.0 * unitsPerKm);
        }
      }
    }

    return { unitsPerKm, focusSt };
  }


  // --- REV 8.4: Local Hi-Res NASA MESSENGER 8K True Color + 4K Enhanced + 4K Relief ---
  const mercuryAssets = {
    mode: 'truecolor', // 'truecolor' | 'enhanced'
    trueColorTex: null,
    enhancedTex: null,
    reliefTex: null,
    loaded: { truecolor: false, enhanced: false, relief: false },
    lonOffsetDeg: { truecolor: 0.0, enhanced: 180.0 }
  };

  function configurePlanetTexture(tex, isColor = true) {
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    const maxAniso = (renderer && renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function')
      ? Math.min(16, renderer.capabilities.getMaxAnisotropy())
      : 8;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return tex;
  }

  function downscaleIfExceedsGpuMax(img, maxTexSize) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!maxTexSize || (w <= maxTexSize && h <= maxTexSize)) return null;
    const scale = Math.min(maxTexSize / w, maxTexSize / h);
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.floor(w * scale));
    c.height = Math.max(2, Math.floor(h * scale));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  }

  function applyMercuryTextureState() {
    const mObj = bodyMeshes.get('mercury');
    if (!mObj || !mObj.userData || !mObj.userData.shaderMat) return;
    const u = mObj.userData.shaderMat.uniforms;
    const activeTex = (mercuryAssets.mode === 'enhanced' && mercuryAssets.enhancedTex)
      ? mercuryAssets.enhancedTex
      : mercuryAssets.trueColorTex;
    if (activeTex && u.uMap) {
      u.uMap.value = activeTex;
    }
    if (u.uLonOffset) {
      const deg = (mercuryAssets.mode === 'enhanced')
        ? (mercuryAssets.lonOffsetDeg?.enhanced || 0.0)
        : (mercuryAssets.lonOffsetDeg?.truecolor || 0.0);
      u.uLonOffset.value = deg / 360.0;
    }
    // REV 8.7: Disable cross-source relief embossing (8K True Color & 4K Enhanced already carry authentic MESSENGER shading)
    if (u.uHasRelief) {
      u.uHasRelief.value = 0.0;
      u.uReliefStrength.value = 0.0;
    }
    if (false && mercuryAssets.reliefTex && u.uReliefMap) {
      u.uReliefMap.value = mercuryAssets.reliefTex;
      u.uHasRelief.value = 0.0;
      u.uReliefStrength.value = 0.0;
    }
    mObj.userData.shaderMat.needsUpdate = true;
    window.__MERCURY_HIRES_DIAG = {
      rev: '8.7',
      mode: mercuryAssets.mode,
      loaded: { ...mercuryAssets.loaded },
      lonOffsetDeg: { ...mercuryAssets.lonOffsetDeg },
      maxGpuTextureSize: (renderer && renderer.capabilities) ? renderer.capabilities.maxTextureSize : 'unknown'
    };
    window.__setMercuryLonOffset = (deg, mode = mercuryAssets.mode) => {
      const key = (mode === 'enhanced') ? 'enhanced' : 'truecolor';
      mercuryAssets.lonOffsetDeg[key] = Number(deg) || 0.0;
      applyMercuryTextureState();
      return window.__MERCURY_HIRES_DIAG;
    };
  }

  (function loadLocalHiResMercuryTextures() {
    const loader = new THREE.TextureLoader();
    const maxGpu = (renderer && renderer.capabilities) ? renderer.capabilities.maxTextureSize : 8192;
    const urlTrue = new URL('../assets/textures/mercury_8k_truecolor.jpg', import.meta.url).href;
    const urlEnh = new URL('../assets/textures/mercury_4k_enhanced.jpg', import.meta.url).href;
    const urlRel = new URL('../assets/textures/mercury_4k_relief.png', import.meta.url).href;

    loader.load(urlTrue, (tex) => {
      const resized = downscaleIfExceedsGpuMax(tex.image, maxGpu);
      const finalTex = resized ? new THREE.CanvasTexture(resized) : tex;
      if (resized) tex.dispose();
      mercuryAssets.trueColorTex = configurePlanetTexture(finalTex, true);
      mercuryAssets.loaded.truecolor = `${finalTex.image.width}x${finalTex.image.height}`;
      applyMercuryTextureState();
      console.log(`[MERCURY HIRES REV 8.4] Loaded 8K True Color MESSENGER mosaic: ${mercuryAssets.loaded.truecolor}`);
    }, undefined, (err) => console.warn('[MERCURY HIRES] True color load failed:', err));

    loader.load(urlEnh, (tex) => {
      const resized = downscaleIfExceedsGpuMax(tex.image, maxGpu);
      const finalTex = resized ? new THREE.CanvasTexture(resized) : tex;
      if (resized) tex.dispose();
      mercuryAssets.enhancedTex = configurePlanetTexture(finalTex, true);
      mercuryAssets.loaded.enhanced = `${finalTex.image.width}x${finalTex.image.height}`;
      applyMercuryTextureState();
      console.log(`[MERCURY HIRES REV 8.4] Loaded 4K Enhanced Color mineral map: ${mercuryAssets.loaded.enhanced}`);
    }, undefined, (err) => console.warn('[MERCURY HIRES] Enhanced color load failed:', err));

    loader.load(urlRel, (tex) => {
      const resized = downscaleIfExceedsGpuMax(tex.image, maxGpu);
      const finalTex = resized ? new THREE.CanvasTexture(resized) : tex;
      if (resized) tex.dispose();
      mercuryAssets.reliefTex = configurePlanetTexture(finalTex, false);
      mercuryAssets.loaded.relief = `${finalTex.image.width}x${finalTex.image.height}`;
      const mObj = bodyMeshes.get('mercury');
      if (mObj && mObj.userData && mObj.userData.shaderMat && mObj.userData.shaderMat.uniforms.uTexelSize) {
        mObj.userData.shaderMat.uniforms.uTexelSize.value.set(
          1.0 / (finalTex.image.width || 3840),
          1.0 / (finalTex.image.height || 1920)
        );
      }
      applyMercuryTextureState();
      console.log(`[MERCURY HIRES REV 8.4] Loaded 4K Morphology Relief normal map: ${mercuryAssets.loaded.relief}`);
    }, undefined, (err) => console.warn('[MERCURY HIRES] Relief map load failed:', err));
  })();

  function setMercuryTextureMode(mode) {
    mercuryAssets.mode = (mode === 'enhanced') ? 'enhanced' : 'truecolor';
    applyMercuryTextureState();
    return mercuryAssets.mode;
  }

  function getMercuryTextureMode() {
    return mercuryAssets.mode;
  }


  // --- REV 8.5: Local Hi-Res Venus 8K Magellan Surface + 4K Sulfuric Clouds + USGS 4K SAR ---
  const venusAssets = {
    mode: 'surface8k', // 'surface8k' | 'atmosphere4k' | 'magellanSar'
    surface8kTex: null,
    atmosphere4kTex: null,
    magellanSarTex: null,
    hasUsgsSarFile: true,
    loaded: { surface8k: false, atmosphere4k: false, magellanSar: false }
  };

  function applyVenusTextureState() {
    const vObj = bodyMeshes.get('venus');
    if (!vObj || !vObj.userData || !vObj.userData.shaderMat) return;
    const u = vObj.userData.shaderMat.uniforms;

    let activeTex = venusAssets.surface8kTex || venusAssets.magellanSarTex || venusAssets.atmosphere4kTex;
    if (venusAssets.mode === 'atmosphere4k' && venusAssets.atmosphere4kTex) {
      activeTex = venusAssets.atmosphere4kTex;
    } else if (venusAssets.mode === 'magellanSar' && venusAssets.magellanSarTex) {
      activeTex = venusAssets.magellanSarTex;
    }

    if (activeTex && u.uMap) {
      u.uMap.value = activeTex;
    }

    const relTex = venusAssets.magellanSarTex || venusAssets.surface8kTex;
    // REV 8.7: Disable cross-source relief embossing (Magellan SAR has a 63° longitude offset vs 8K Surface and is already radar-shaded)
    if (u.uHasRelief) {
      u.uHasRelief.value = 0.0;
      u.uReliefStrength.value = 0.0;
    }
    if (false && venusAssets.mode !== 'atmosphere4k' && relTex && u.uReliefMap) {
      u.uReliefMap.value = relTex;
      u.uHasRelief.value = 0.0;
      u.uReliefStrength.value = 0.0;
      if (u.uTexelSize && relTex.image) {
        u.uTexelSize.value.set(
          1.0 / (relTex.image.width || 4096),
          1.0 / (relTex.image.height || 2048)
        );
      }
    } else if (u.uHasRelief) {
      u.uHasRelief.value = 0.0;
    }

    vObj.userData.shaderMat.needsUpdate = true;
    window.__VENUS_HIRES_DIAG = {
      rev: '8.7',
      mode: venusAssets.mode,
      loaded: { ...venusAssets.loaded },
      maxGpuTextureSize: (renderer && renderer.capabilities) ? renderer.capabilities.maxTextureSize : 'unknown'
    };
  }

  (function loadLocalHiResVenusTextures() {
    const loader = new THREE.TextureLoader();
    const maxGpu = (renderer && renderer.capabilities) ? renderer.capabilities.maxTextureSize : 8192;
    const urlSurf8k = new URL('../assets/textures/venus_8k_surface.jpg', import.meta.url).href;
    const urlAtmo4k = new URL('../assets/textures/venus_4k_atmosphere.jpg', import.meta.url).href;

    loader.load(urlSurf8k, (tex) => {
      const resized = downscaleIfExceedsGpuMax(tex.image, maxGpu);
      const finalTex = resized ? new THREE.CanvasTexture(resized) : tex;
      if (resized) tex.dispose();
      venusAssets.surface8kTex = configurePlanetTexture(finalTex, true);
      venusAssets.loaded.surface8k = `${finalTex.image.width}x${finalTex.image.height}`;
      applyVenusTextureState();
      console.log(`[VENUS HIRES REV 8.5] Loaded 8K Magellan Surface mosaic: ${venusAssets.loaded.surface8k}`);
    }, undefined, (err) => console.warn('[VENUS HIRES] 8K surface load failed:', err));

    loader.load(urlAtmo4k, (tex) => {
      const resized = downscaleIfExceedsGpuMax(tex.image, maxGpu);
      const finalTex = resized ? new THREE.CanvasTexture(resized) : tex;
      if (resized) tex.dispose();
      venusAssets.atmosphere4kTex = configurePlanetTexture(finalTex, true);
      venusAssets.loaded.atmosphere4k = `${finalTex.image.width}x${finalTex.image.height}`;
      applyVenusTextureState();
      console.log(`[VENUS HIRES REV 8.5] Loaded 4K Sulfuric Cloud atmosphere: ${venusAssets.loaded.atmosphere4k}`);
    }, undefined, (err) => console.warn('[VENUS HIRES] 4K atmosphere load failed:', err));

    if (venusAssets.hasUsgsSarFile) {
      const urlSar4k = new URL('../assets/textures/venus_4k_magellan_sar.jpg', import.meta.url).href;
      loader.load(urlSar4k, (tex) => {
        const resized = downscaleIfExceedsGpuMax(tex.image, maxGpu);
        const finalTex = resized ? new THREE.CanvasTexture(resized) : tex;
        if (resized) tex.dispose();
        venusAssets.magellanSarTex = configurePlanetTexture(finalTex, true);
        venusAssets.loaded.magellanSar = `${finalTex.image.width}x${finalTex.image.height}`;
        applyVenusTextureState();
        console.log(`[VENUS HIRES REV 8.5] Loaded 4K USGS NASA Magellan SAR map: ${venusAssets.loaded.magellanSar}`);
      }, undefined, (err) => console.warn('[VENUS HIRES] 4K USGS SAR load failed:', err));
    }
  })();

  function setVenusTextureMode(mode) {
    if (mode === 'magellanSar' && !venusAssets.magellanSarTex) {
      venusAssets.mode = 'surface8k';
    } else if (mode === 'atmosphere4k' || mode === 'magellanSar') {
      venusAssets.mode = mode;
    } else {
      venusAssets.mode = 'surface8k';
    }
    applyVenusTextureState();
    return venusAssets.mode;
  }

  function getVenusTextureMode() {
    return venusAssets.mode;
  }

  function hasVenusSarMap() {
    return Boolean(venusAssets.magellanSarTex);
  }


  // --- REV 8.6: Local Hi-Res Mars 8K Surface + USGS MOLA Elevation/Relief + THEMIS IR ---
  const marsAssets = {
    mode: 'surface8k', // 'surface8k' | 'molaColor' | 'themisIr'
    surface8kTex: null,
    molaColorTex: null,
    molaReliefTex: null,
    themisIrTex: null,
    hasMolaColorFile: true,
    hasMolaReliefFile: true,
    hasThemisIrFile: true,
    loaded: { surface8k: false, molaColor: false, molaRelief: false, themisIr: false }
  };

  function applyMarsTextureState() {
    const mObj = bodyMeshes.get('mars');
    if (!mObj || !mObj.userData || !mObj.userData.shaderMat) return;
    const u = mObj.userData.shaderMat.uniforms;

    let activeTex = marsAssets.surface8kTex || marsAssets.molaColorTex || marsAssets.themisIrTex;
    if (marsAssets.mode === 'molaColor' && marsAssets.molaColorTex) {
      activeTex = marsAssets.molaColorTex;
    } else if (marsAssets.mode === 'themisIr' && marsAssets.themisIrTex) {
      activeTex = marsAssets.themisIrTex;
    }

    if (activeTex && u.uMap) {
      u.uMap.value = activeTex;
    }

    const relTex = marsAssets.molaReliefTex || marsAssets.themisIrTex || marsAssets.surface8kTex;
    // REV 8.7: Disable cross-source relief embossing (8K Surface, MOLA Topo & THEMIS IR already carry baked topographic shading)
    if (u.uHasRelief) {
      u.uHasRelief.value = 0.0;
      u.uReliefStrength.value = 0.0;
    }
    if (false && relTex && u.uReliefMap) {
      u.uReliefMap.value = relTex;
      u.uHasRelief.value = 0.0;
      u.uReliefStrength.value = 0.0;
      if (u.uTexelSize && relTex.image) {
        u.uTexelSize.value.set(
          1.0 / (relTex.image.width || 4096),
          1.0 / (relTex.image.height || 2048)
        );
      }
    } else if (u.uHasRelief) {
      u.uHasRelief.value = 0.0;
    }

    mObj.userData.shaderMat.needsUpdate = true;
    window.__MARS_HIRES_DIAG = {
      rev: '8.7',
      mode: marsAssets.mode,
      loaded: { ...marsAssets.loaded },
      maxGpuTextureSize: (renderer && renderer.capabilities) ? renderer.capabilities.maxTextureSize : 'unknown'
    };
  }

  (function loadLocalHiResMarsTextures() {
    const loader = new THREE.TextureLoader();
    const maxGpu = (renderer && renderer.capabilities) ? renderer.capabilities.maxTextureSize : 8192;
    const urlSurf8k = new URL('../assets/textures/mars_8k_surface.jpg', import.meta.url).href;

    loader.load(urlSurf8k, (tex) => {
      const resized = downscaleIfExceedsGpuMax(tex.image, maxGpu);
      const finalTex = resized ? new THREE.CanvasTexture(resized) : tex;
      if (resized) tex.dispose();
      marsAssets.surface8kTex = configurePlanetTexture(finalTex, true);
      marsAssets.loaded.surface8k = `${finalTex.image.width}x${finalTex.image.height}`;
      applyMarsTextureState();
      console.log(`[MARS HIRES REV 8.6] Loaded 8K Mars Surface mosaic: ${marsAssets.loaded.surface8k}`);
    }, undefined, (err) => console.warn('[MARS HIRES] 8K surface load failed:', err));

    if (marsAssets.hasMolaColorFile) {
      const urlMolaCol = new URL('../assets/textures/mars_4k_mola_color.jpg', import.meta.url).href;
      loader.load(urlMolaCol, (tex) => {
        const resized = downscaleIfExceedsGpuMax(tex.image, maxGpu);
        const finalTex = resized ? new THREE.CanvasTexture(resized) : tex;
        if (resized) tex.dispose();
        marsAssets.molaColorTex = configurePlanetTexture(finalTex, true);
        marsAssets.loaded.molaColor = `${finalTex.image.width}x${finalTex.image.height}`;
        applyMarsTextureState();
        console.log(`[MARS HIRES REV 8.6] Loaded USGS NASA MOLA Color Elevation map: ${marsAssets.loaded.molaColor}`);
      }, undefined, (err) => console.warn('[MARS HIRES] MOLA color load failed:', err));
    }

    if (marsAssets.hasMolaReliefFile) {
      const urlMolaRel = new URL('../assets/textures/mars_4k_mola_relief.jpg', import.meta.url).href;
      loader.load(urlMolaRel, (tex) => {
        const resized = downscaleIfExceedsGpuMax(tex.image, maxGpu);
        const finalTex = resized ? new THREE.CanvasTexture(resized) : tex;
        if (resized) tex.dispose();
        marsAssets.molaReliefTex = configurePlanetTexture(finalTex, false);
        marsAssets.loaded.molaRelief = `${finalTex.image.width}x${finalTex.image.height}`;
        applyMarsTextureState();
        console.log(`[MARS HIRES REV 8.6] Loaded USGS NASA MOLA 3D Relief DEM: ${marsAssets.loaded.molaRelief}`);
      }, undefined, (err) => console.warn('[MARS HIRES] MOLA relief load failed:', err));
    }

    if (marsAssets.hasThemisIrFile) {
      const urlThemis = new URL('../assets/textures/mars_4k_themis_ir.jpg', import.meta.url).href;
      loader.load(urlThemis, (tex) => {
        const resized = downscaleIfExceedsGpuMax(tex.image, maxGpu);
        const finalTex = resized ? new THREE.CanvasTexture(resized) : tex;
        if (resized) tex.dispose();
        marsAssets.themisIrTex = configurePlanetTexture(finalTex, true);
        marsAssets.loaded.themisIr = `${finalTex.image.width}x${finalTex.image.height}`;
        applyMarsTextureState();
        console.log(`[MARS HIRES REV 8.6] Loaded USGS NASA THEMIS IR / MDIM map: ${marsAssets.loaded.themisIr}`);
      }, undefined, (err) => console.warn('[MARS HIRES] THEMIS IR load failed:', err));
    }
  })();

  function setMarsTextureMode(mode) {
    if (mode === 'molaColor' && marsAssets.molaColorTex) {
      marsAssets.mode = 'molaColor';
    } else if (mode === 'themisIr' && marsAssets.themisIrTex) {
      marsAssets.mode = 'themisIr';
    } else {
      marsAssets.mode = 'surface8k';
    }
    applyMarsTextureState();
    return marsAssets.mode;
  }

  function getMarsTextureMode() {
    return marsAssets.mode;
  }

  function getMarsAvailableModes() {
    const modes = [{ id: 'surface8k', label: '♂ Map: 8K Surface', active: false }];
    if (marsAssets.molaColorTex) modes.push({ id: 'molaColor', label: '♂ Map: MOLA Topo', active: true });
    if (marsAssets.themisIrTex)  modes.push({ id: 'themisIr',  label: '♂ Map: THEMIS IR', active: true });
    return modes;
  }


  // --- REV 8.8: Local Hi-Res Mars Moons (Phobos & Deimos) — Single-Exposure ---
  (function loadLocalHiResMarsMoonsTextures() {
    const loader = new THREE.TextureLoader();
    const maxGpu = (renderer && renderer.capabilities) ? renderer.capabilities.maxTextureSize : 8192;
    const moonSpecs = [
      { id: 'phobos', label: 'Phobos', file: '../assets/textures/phobos_hires.jpg' },
      { id: 'deimos', label: 'Deimos', file: '../assets/textures/deimos_hires.jpg' }
    ];
    window.__MARS_MOONS_HIRES_DIAG = { rev: '8.8', loaded: {} };

    for (const spec of moonSpecs) {
      const url = new URL(spec.file, import.meta.url).href;
      loader.load(url, (tex) => {
        const resized = downscaleIfExceedsGpuMax(tex.image, maxGpu);
        const finalTex = resized ? new THREE.CanvasTexture(resized) : tex;
        if (resized) tex.dispose();
        const configured = configurePlanetTexture(finalTex, true);

        const mObj = bodyMeshes.get(spec.id);
        if (mObj && mObj.userData && mObj.userData.shaderMat) {
          const u = mObj.userData.shaderMat.uniforms;
          if (u.uMap) u.uMap.value = configured;
          if (u.uHasRelief) u.uHasRelief.value = 0.0;
          if (u.uReliefStrength) u.uReliefStrength.value = 0.0;
          mObj.userData.shaderMat.needsUpdate = true;
        }
        const dims = `${configured.image.width}x${configured.image.height}`;
        window.__MARS_MOONS_HIRES_DIAG.loaded[spec.id] = dims;
        console.log(`[MARS MOONS HIRES REV 8.8] Loaded ${spec.label} surface map: ${dims}`);
      }, undefined, (err) => console.warn(`[MARS MOONS HIRES] ${spec.label} load failed:`, err));
    }
  })();


  // --- REV 8.9: NASA/APL Ernst (2023) 3D Spacecraft Shape Models for Phobos & Deimos ---
  (function loadLocalNasaMarsMoonShapes() {
    const fileLoader = new THREE.FileLoader();
    fileLoader.setResponseType('arraybuffer');
    const shapeSpecs = [
      { id: 'phobos', label: 'Phobos (NASA/APL Ernst 2023)', file: '../assets/models/phobos_nasa_shape.bin' },
      { id: 'deimos', label: 'Deimos (NASA/APL Ernst 2023)', file: '../assets/models/deimos_nasa_shape.bin' }
    ];
    window.__MARS_MOONS_SHAPE_DIAG = { rev: '8.9', models: {} };

    for (const spec of shapeSpecs) {
      const url = new URL(spec.file, import.meta.url).href;
      fileLoader.load(url, (buf) => {
        const dv = new DataView(buf);
        if (dv.getUint32(0, true) !== 0x53485031) return;
        const vertCount = dv.getUint32(4, true);
        const idxCount  = dv.getUint32(8, true);
        let byteOff = 16;
        const positions = new Float32Array(buf, byteOff, vertCount * 3); byteOff += vertCount * 12;
        const normals   = new Float32Array(buf, byteOff, vertCount * 3); byteOff += vertCount * 12;
        const uvs       = new Float32Array(buf, byteOff, vertCount * 2); byteOff += vertCount * 8;
        const indices   = new Uint32Array(buf, byteOff, idxCount);

        const shapeGeo = new THREE.BufferGeometry();
        shapeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
        shapeGeo.setAttribute('normal',   new THREE.BufferAttribute(new Float32Array(normals), 3));
        shapeGeo.setAttribute('uv',       new THREE.BufferAttribute(new Float32Array(uvs), 2));
        shapeGeo.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));
        shapeGeo.computeBoundingSphere();

        const mObj = bodyMeshes.get(spec.id);
        if (mObj) {
          const targetMesh = mObj.isMesh ? mObj : (mObj.userData?.mesh || mObj.children.find((c) => c.isMesh));
          if (targetMesh) {
            const oldGeo = targetMesh.geometry;
            targetMesh.geometry = shapeGeo;
            if (oldGeo && oldGeo !== sphereGeoHi && oldGeo !== sphereGeoMed && oldGeo !== sphereGeoUltra) {
              oldGeo.dispose();
            }
          }
        }
        const summary = `${vertCount} verts, ${Math.floor(idxCount / 3)} tris`;
        window.__MARS_MOONS_SHAPE_DIAG.models[spec.id] = summary;
        console.log(`[MARS MOONS SHAPE REV 8.9] Loaded 3D spacecraft shape for ${spec.label}: ${summary}`);
      }, undefined, (err) => console.warn(`[MARS MOONS SHAPE REV 8.9] ${spec.label} load failed:`, err));
    }
  })();

  (function loadLocalRealBodyTextures() {
    const texSpecs = [
      { id: 'moon', path: './assets/textures/moon_lro_2k.jpg' },
      { id: 'pluto', path: './assets/textures/pluto_newhorizons_2k.jpg' },
      { id: 'charon', path: './assets/textures/charon_newhorizons_2k.jpg' },
      { id: 'vesta', path: './assets/textures/vesta_dawn_2k.jpg' },
      { id: 'hyperion', path: './assets/bodies/hyperion.jpg' },
      { id: 'amalthea', path: './assets/bodies/amalthea.jpg' },
      { id: 'proteus', path: './assets/bodies/proteus.jpg' },
      { id: 'arrokoth', path: './assets/bodies/arrokoth.jpg' },
      { id: 'halley', path: './assets/bodies/halley.jpg' },
      { id: 'pallas', path: './assets/bodies/pallas.jpg' },
      { id: 'hygiea', path: './assets/bodies/hygiea.jpg' },
      { id: 'nereid', path: './assets/bodies/nereid.jpg' }
    ];
    const loader = new THREE.TextureLoader();
    const maxGpu = renderer?.capabilities?.maxTextureSize || 4096;
    for (const spec of texSpecs) {
      const mObj = bodyMeshes.get(spec.id);
      if (!mObj) continue;
      loader.load(spec.path, (tex) => {
        if (tex.image) {
          const scaled = downscaleIfExceedsGpuMax(tex.image, maxGpu);
          if (scaled) tex.image = scaled;
        }
        configurePlanetTexture(tex, true);
        tex.needsUpdate = true;
        const shaderMat = mObj.userData?.shaderMat;
        if (shaderMat && shaderMat.uniforms) {
          if (shaderMat.uniforms.uMap) shaderMat.uniforms.uMap.value = tex;
          if (shaderMat.uniforms.uHasRelief) shaderMat.uniforms.uHasRelief.value = 0;
          if (shaderMat.uniforms.uTexelSize && tex.image) {
            shaderMat.uniforms.uTexelSize.value.set(1 / Math.max(1, tex.image.width), 1 / Math.max(1, tex.image.height));
          }
          shaderMat.needsUpdate = true;
        } else {
          mObj.traverse((child) => {
            if (child.isMesh && child.material && 'map' in child.material) {
              child.material.map = tex;
              child.material.needsUpdate = true;
            }
          });
        }
      }, undefined, (err) => console.warn(`[REAL BODY TEX REV 14.02] ${spec.id} load failed:`, err));
    }
  })();

  // --- REV 9.0: Live Hi-Res 3D NASA SDO Sun (6 Wavelengths + 3-Lobe 360° SDO Coverage + 3D Corona) ---
  const SUN_SDO_CHANNELS = [
    { id: '0171',  modeIdx: 0, label: 'AIA 171 Å (Corona)',       shortLabel: 'AIA 171 Å',       local: '../assets/textures/sun_sdo_0171.jpg',  liveUrl: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_2048_0171.jpg',  coronaHex: 0xffb338 },
    { id: 'hmiif', modeIdx: 1, label: 'HMI Photosphere (Spots)',  shortLabel: 'HMI Sunspots',    local: '../assets/textures/sun_sdo_hmiif.jpg', liveUrl: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_2048_HMIIF.jpg', coronaHex: 0xffaa33 },
    { id: '0304',  modeIdx: 2, label: 'AIA 304 Å (Chromosphere)', shortLabel: 'AIA 304 Å',       local: '../assets/textures/sun_sdo_0304.jpg',  liveUrl: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_2048_0304.jpg',  coronaHex: 0xff4518 },
    { id: '0193',  modeIdx: 3, label: 'AIA 193 Å (Coronal Holes)',shortLabel: 'AIA 193 Å',       local: '../assets/textures/sun_sdo_0193.jpg',  liveUrl: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_2048_0193.jpg',  coronaHex: 0xd98a36 },
    { id: '0131',  modeIdx: 4, label: 'AIA 131 Å (Solar Flares)', shortLabel: 'AIA 131 Å',       local: '../assets/textures/sun_sdo_0131.jpg',  liveUrl: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_2048_0131.jpg',  coronaHex: 0x38e8ff },
    { id: 'hmibc', modeIdx: 5, label: 'HMI Magnetogram (B-Field)',shortLabel: 'HMI Magnetogram', local: '../assets/textures/sun_sdo_hmibc.jpg', liveUrl: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_2048_HMIBC.jpg', coronaHex: 0x94a3b8 },
  ];

  const sunLiveState = {
    channelId: '0171',
    sdoTextures: {},
    sdoSourceTag: {},
    lastLiveSyncUtc: {},
    sdoCenter: new THREE.Vector2(0.5000, 0.5000),
    sdoRadius: 0.4020,
    shaderMat: null,
    coronaMat: null,
    sunMesh: null
  };

  window.__SUN_HIRES_DIAG = { rev: '9.0', channel: '0171', sdoLoaded: {}, liveUtc: {}, disk: [0.5000, 0.5000, 0.4020] };

  function measureHmiDiskCalibration(img) {
    try {
      const sz = 256;
      const cv = document.createElement('canvas');
      cv.width = sz; cv.height = sz;
      const cx = cv.getContext('2d');
      cx.drawImage(img, 0, 0, sz, sz);
      const data = cx.getImageData(0, 0, sz, sz).data;
      const lumAt = (x, y) => {
        const k = (y * sz + x) * 4;
        return 0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2];
      };
      let minX = sz, maxX = 0, minY = sz, maxY = 0;
      for (let x = 0; x < sz; x++) {
        let sum = 0;
        for (let y = 118; y < 138; y++) sum += lumAt(x, y);
        if (sum / 20 > 38) { if (x < minX) minX = x; if (x > maxX) maxX = x; }
      }
      for (let y = 0; y < Math.floor(sz * 0.93); y++) {
        let sum = 0;
        for (let x = 118; x < 138; x++) sum += lumAt(x, y);
        if (sum / 20 > 38) { if (y < minY) minY = y; if (y > maxY) maxY = y; }
      }
      if (maxX - minX > 80 && maxY - minY > 80) {
        const cX = 0.5 * (minX + maxX) / sz;
        const cY = 1.0 - (0.5 * (minY + maxY) / sz);
        const rad = 0.25 * ((maxX - minX) + (maxY - minY)) / sz * 0.992;
        if (cX >= 0.46 && cX <= 0.54 && cY >= 0.46 && cY <= 0.54 && rad >= 0.36 && rad <= 0.45) {
          sunLiveState.sdoCenter.set(cX, cY);
          sunLiveState.sdoRadius = rad;
          if (sunLiveState.shaderMat) {
            sunLiveState.shaderMat.uniforms.uSdoCenter.value.set(cX, cY);
            sunLiveState.shaderMat.uniforms.uSdoRadius.value = rad;
          }
          window.__SUN_HIRES_DIAG.disk = [Number(cX.toFixed(4)), Number(cY.toFixed(4)), Number(rad.toFixed(4))];
        }
      }
    } catch (_e) {}
  }

  function buildLive3DSunShaderMaterial(fallbackTex) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uSdoMap:     { value: fallbackTex },
        uHasSdo:     { value: 0.0 },
        uEarthDir:   { value: new THREE.Vector3(0.5, 0.0, 0.866).normalize() },
        uSdoCenter:  { value: sunLiveState.sdoCenter.clone() },
        uSdoRadius:  { value: sunLiveState.sdoRadius },
        uChannelIdx: { value: 0.0 },
        uTime:       { value: 0.0 }
      },
      vertexShader: `
        varying vec3 vWorldNormal;
        varying vec3 vLocalDir;
        varying vec3 vViewDir;
        void main() {
          vLocalDir = normalize(position);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform sampler2D uSdoMap;
        uniform float uHasSdo;
        uniform vec3 uEarthDir;
        uniform vec2 uSdoCenter;
        uniform float uSdoRadius;
        uniform float uChannelIdx;
        uniform float uTime;
        varying vec3 vWorldNormal;
        varying vec3 vLocalDir;
        varying vec3 vViewDir;

        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        float noise3(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
          float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
          float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
          float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
          float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
          float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
          float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
          float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
          return mix(
            mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
            mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
            f.z
          );
        }

        vec3 sampleSdoDisk(float dlon, float lat, float deLimbStrength) {
          float clat = cos(lat);
          vec2 xy = vec2(clat * sin(dlon), sin(lat));
          // Keep sampling cleanly inside the calibrated solar disk (no black-sky bleed)
          float rr = length(xy);
          if (rr > 0.945) xy *= (0.945 / rr);
          vec2 uv = clamp(uSdoCenter + xy * uSdoRadius, vec2(0.01), vec2(0.99));
          vec3 c = texture2D(uSdoMap, uv).rgb;
          if (deLimbStrength > 0.001) {
            // Compensate photographic limb darkening on HMI so 360-degree seams stay even
            float mu = sqrt(max(0.06, 1.0 - min(0.94, rr * rr)));
            float comp = mix(1.0, 1.0 / max(0.62, pow(mu, 0.34)), deLimbStrength);
            c *= comp;
          }
          return c;
        }

        vec3 coronaRimTint(float ch) {
          if (ch < 0.5) return vec3(1.00, 0.78, 0.28); // AIA 171
          if (ch < 1.5) return vec3(0.96, 0.38, 0.06); // HMI Photosphere
          if (ch < 2.5) return vec3(1.00, 0.36, 0.08); // AIA 304
          if (ch < 3.5) return vec3(0.92, 0.58, 0.24); // AIA 193
          if (ch < 4.5) return vec3(0.28, 0.92, 1.00); // AIA 131
          return vec3(0.65, 0.72, 0.80);               // HMI Magnetogram
        }

        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(vViewDir);
          float ndotv = clamp(dot(N, V), 0.0, 1.0);

          // Real-time Sun -> Earth heliographic basis
          vec3 E = normalize(uEarthDir);
          vec3 northPole = vec3(0.0, 1.0, 0.0);
          vec3 rightAxis = normalize(cross(northPole, E));
          vec3 upAxis = normalize(cross(E, rightAxis));

          float zE = dot(N, E);
          float xE = dot(N, rightAxis);
          float yE = dot(N, upAxis);

          float lon = atan(xE, zE);
          float lat = asin(clamp(yE, -1.0, 1.0));

          vec3 col = vec3(1.0, 0.65, 0.15);
          if (uHasSdo > 0.5) {
            bool isHmiPhoto = (uChannelIdx > 0.5 && uChannelIdx < 1.5);
            float deLimb = isHmiPhoto ? 0.85 : 0.0;

            // Lobe 0: Exact live NASA SDO Earth-facing hemisphere (unmodified near center)
            vec3 c0 = sampleSdoDisk(lon, lat, deLimb * smoothstep(0.55, 0.92, length(vec2(xE, yE))));
            float w0 = smoothstep(0.18, 0.48, cos(lon));

            // Lobes 1 & 2: Mirrored far-side lobes at +/-120 deg for crisp, seamless 360-deg NASA SDO detail
            float d1 = atan(sin(lon - 2.0943951), cos(lon - 2.0943951));
            float d2 = atan(sin(lon + 2.0943951), cos(lon + 2.0943951));
            float farGate = 1.0 - smoothstep(0.32, 0.58, cos(lon));
            float w1 = smoothstep(0.16, 0.62, cos(d1)) * farGate;
            float w2 = smoothstep(0.16, 0.62, cos(d2)) * farGate;

            vec3 c1 = (w1 > 0.001) ? sampleSdoDisk(-d1, lat, deLimb) : vec3(0.0);
            vec3 c2 = (w2 > 0.001) ? sampleSdoDisk(-d2, lat, deLimb) : vec3(0.0);

            float wSum = max(0.0001, w0 + w1 + w2);
            col = (c0 * w0 + c1 * w1 + c2 * w2) / wSum;
          }

          // Subtle animated 3D plasma shimmer so the live solar surface breathes
          float shimmer = noise3(vLocalDir * 38.0 + vec3(uTime * 0.14, -uTime * 0.11, uTime * 0.08));
          col *= (0.965 + 0.07 * shimmer);

          // Physically inspired 3D solar limb shading (view-dependent)
          bool isVisiblePhoto = (uChannelIdx > 0.5 && uChannelIdx < 1.5);
          bool isMagnetogram  = (uChannelIdx > 4.5);
          if (isVisiblePhoto) {
            float limbDark = mix(0.62, 1.08, pow(ndotv, 0.36));
            col *= limbDark;
            float rim = pow(1.0 - ndotv, 3.8);
            col += coronaRimTint(uChannelIdx) * rim * 0.42;
          } else if (isMagnetogram) {
            col *= mix(0.76, 1.04, pow(ndotv, 0.28));
          } else {
            // Extreme-UV AIA channels brighten optically along the coronal limb
            float limbBright = pow(1.0 - ndotv, 2.6);
            col = col * (0.94 + 0.14 * ndotv) + coronaRimTint(uChannelIdx) * limbBright * 0.58;
          }

          gl_FragColor = vec4(clamp(col, 0.0, 1.25), 1.0);
        }
      `
    });
  }

  function buildSunCoronaShellMaterial(hexColor) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(hexColor) },
        uTime:  { value: 0.0 }
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uTime;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          float rim = clamp(dot(-normalize(vNormalW), normalize(vViewDir)), 0.0, 1.0);
          float glow = pow(rim, 3.4) * (0.68 + 0.06 * sin(uTime * 1.4));
          gl_FragColor = vec4(uColor * 1.25, glow * 0.72);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide
    });
  }

  function applySunChannelState() {
    const ch = SUN_SDO_CHANNELS.find((c) => c.id === sunLiveState.channelId) || SUN_SDO_CHANNELS[0];
    if (!sunLiveState.shaderMat) return;
    const u = sunLiveState.shaderMat.uniforms;
    u.uChannelIdx.value = ch.modeIdx;
    const tex = sunLiveState.sdoTextures[ch.id] || sunLiveState.sdoTextures['0171'] || sunLiveState.sdoTextures['hmiif'];
    if (tex) {
      u.uSdoMap.value = tex;
      u.uHasSdo.value = 1.0;
    }
    if (sunLiveState.coronaMat) {
      sunLiveState.coronaMat.uniforms.uColor.value.setHex(ch.coronaHex);
    }
    window.__SUN_HIRES_DIAG.channel = ch.id;
  }

  function fetchLiveSdoChannelImage(ch, forceBust = false) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const bust = forceBust ? Date.now() : Math.floor(Date.now() / (15 * 60 * 1000));
    const url = `${ch.liveUrl}?t=${bust}`;
    img.onload = () => {
      const maxGpu = (renderer && renderer.capabilities) ? renderer.capabilities.maxTextureSize : 8192;
      const resized = downscaleIfExceedsGpuMax(img, maxGpu);
      const tex = new THREE.CanvasTexture(resized || img);
      const configured = configurePlanetTexture(tex, true);
      if (ch.id === 'hmiif') measureHmiDiskCalibration(img);
      const prev = sunLiveState.sdoTextures[ch.id];
      sunLiveState.sdoTextures[ch.id] = configured;
      sunLiveState.sdoSourceTag[ch.id] = 'LIVE NASA SDO';
      const fallbackCap = formatCaptureTimestamp(Date.now()).utcShort;
      sunLiveState.lastLiveSyncUtc[ch.id] = fallbackCap;
      window.__SDO_LAST_CAPTURE_UTC = fallbackCap;
      registerImageCapture('sun_sdo', { capturedUtc: fallbackCap, label: `NASA SDO ${ch.label}`, source: 'NASA SDO AIA/HMI', url });
      probeUrlCaptureTimestamp(url).then((probed) => {
        const probedUtc = probed?.utcShort || (typeof probed === 'string' ? probed : null);
        if (!probedUtc) return;
        sunLiveState.lastLiveSyncUtc[ch.id] = probedUtc;
        if (window.__SUN_HIRES_DIAG?.liveUtc) window.__SUN_HIRES_DIAG.liveUtc[ch.id] = probedUtc;
        if (sunLiveState.channelId === ch.id) {
          window.__SDO_LAST_CAPTURE_UTC = probedUtc;
          registerImageCapture('sun_sdo', { capturedUtc: probedUtc, label: `NASA SDO ${ch.label}`, source: 'NASA SDO AIA/HMI', url });
        }
      }).catch(() => {});
      if (prev && prev !== configured) prev.dispose();
      const dims = `${configured.image.width}x${configured.image.height}`;
      window.__SUN_HIRES_DIAG.sdoLoaded[ch.id] = `${dims} (LIVE)`;
      window.__SUN_HIRES_DIAG.liveUtc[ch.id] = sunLiveState.lastLiveSyncUtc[ch.id];
      if (sunLiveState.channelId === ch.id) applySunChannelState();
      console.log(`[SUN HIRES REV 14.01] Live NASA SDO ${ch.label} updated: ${dims} @ ${sunLiveState.lastLiveSyncUtc[ch.id]}`);
    };
    img.onerror = () => {};
    img.src = url;
  }

  function setSunChannelMode(channelId) {
    const ch = SUN_SDO_CHANNELS.find((c) => c.id === channelId) || SUN_SDO_CHANNELS[0];
    sunLiveState.channelId = ch.id;
    applySunChannelState();
    if (!sunLiveState.lastLiveSyncUtc[ch.id]) fetchLiveSdoChannelImage(ch, false);
    return ch;
  }

  function getSunChannelMode() { return sunLiveState.channelId; }
  function getSunChannels() { return SUN_SDO_CHANNELS; }
  function getSunChannelMeta() {
    const ch = SUN_SDO_CHANNELS.find((c) => c.id === sunLiveState.channelId) || SUN_SDO_CHANNELS[0];
    return {
      ...ch,
      source: sunLiveState.sdoSourceTag[ch.id] || 'LOCAL SDO CACHE',
      syncUtc: sunLiveState.lastLiveSyncUtc[ch.id] || 'Cached'
    };
  }
  function refreshLiveSunSdo() {
    const ch = SUN_SDO_CHANNELS.find((c) => c.id === sunLiveState.channelId) || SUN_SDO_CHANNELS[0];
    fetchLiveSdoChannelImage(ch, true);
    return ch;
  }

  (function initLiveHiRes3DSun() {
    const sunObj = bodyMeshes.get('sun');
    if (!sunObj) return;
    const sunMesh = sunObj.isMesh ? sunObj : (sunObj.userData?.mesh || sunObj.children.find((c) => c.isMesh));
    if (!sunMesh) return;
    sunLiveState.sunMesh = sunMesh;

    // Upgrade Sun geometry to ultra-smooth 160x112 sphere
    sunMesh.geometry = sphereGeoUltra;
    const initialTex = (sunMesh.material && sunMesh.material.map) ? sunMesh.material.map : null;
    const sunMat = buildLive3DSunShaderMaterial(initialTex);
    sunLiveState.shaderMat = sunMat;
    sunMesh.material = sunMat;
    if (sunObj.userData) sunObj.userData.sunShaderMat = sunMat;

    // Add volumetric 3D solar corona shell
    const coronaMat = buildSunCoronaShellMaterial(SUN_SDO_CHANNELS[0].coronaHex);
    sunLiveState.coronaMat = coronaMat;
    const coronaMesh = new THREE.Mesh(sphereGeoHi, coronaMat);
    coronaMesh.scale.setScalar(1.22);
    coronaMesh.renderOrder = 2;
    coronaMesh.name = 'sun_corona_shell_rev90';
    sunMesh.add(coronaMesh);

    // Real-time Sun -> Earth vector & plasma shimmer on every frame
    const _sunW = new THREE.Vector3();
    const _earthW = new THREE.Vector3();
    const _dirE = new THREE.Vector3();
    const prevBeforeRender = sunMesh.onBeforeRender;
    sunMesh.onBeforeRender = function(r, scn, cam, geo, mat, grp) {
      if (typeof prevBeforeRender === 'function') prevBeforeRender.call(this, r, scn, cam, geo, mat, grp);
      const tSec = performance.now() * 0.001;
      sunMat.uniforms.uTime.value = tSec;
      coronaMat.uniforms.uTime.value = tSec;
      const earthObj = bodyMeshes.get('earth');
      if (earthObj) {
        sunMesh.getWorldPosition(_sunW);
        earthObj.getWorldPosition(_earthW);
        _dirE.subVectors(_earthW, _sunW);
        if (_dirE.lengthSq() > 1e-8) {
          _dirE.normalize();
          sunMat.uniforms.uEarthDir.value.copy(_dirE);
        }
      }
    };

    const loader = new THREE.TextureLoader();
    const maxGpu = (renderer && renderer.capabilities) ? renderer.capabilities.maxTextureSize : 8192;

    // 1. Load local cached NASA SDO snapshots immediately (zero startup delay / offline safe)
    for (const ch of SUN_SDO_CHANNELS) {
      const localHref = new URL(ch.local, import.meta.url).href;
      loader.load(localHref, (tex) => {
        const resized = downscaleIfExceedsGpuMax(tex.image, maxGpu);
        const finalTex = resized ? new THREE.CanvasTexture(resized) : tex;
        if (resized) tex.dispose();
        const cfg = configurePlanetTexture(finalTex, true);
        if (ch.id === 'hmiif') measureHmiDiskCalibration(cfg.image);
        if (!sunLiveState.sdoTextures[ch.id]) {
          sunLiveState.sdoTextures[ch.id] = cfg;
          sunLiveState.sdoSourceTag[ch.id] = 'LOCAL SDO CACHE';
          window.__SUN_HIRES_DIAG.sdoLoaded[ch.id] = `${cfg.image.width}x${cfg.image.height} (CACHE)`;
          if (sunLiveState.channelId === ch.id) applySunChannelState();
          console.log(`[SUN HIRES REV 9.0] Loaded cached NASA SDO ${ch.label}: ${cfg.image.width}x${cfg.image.height}`);
        }
      }, undefined, () => {});
    }

    // 2. Stream LIVE latest NASA SDO images for active & photosphere channels + 15-min auto-refresh
    fetchLiveSdoChannelImage(SUN_SDO_CHANNELS[0], false);
    fetchLiveSdoChannelImage(SUN_SDO_CHANNELS[1], false);
    setInterval(() => {
      const active = SUN_SDO_CHANNELS.find((c) => c.id === sunLiveState.channelId) || SUN_SDO_CHANNELS[0];
      fetchLiveSdoChannelImage(active, true);
    }, 15 * 60 * 1000);
  })();

// === [START: LIVE_EARTH_SPACE_SCENE_REV91] ===
(function bindLiveEarthInSpaceScene() {
  if (typeof window === 'undefined') return;
  let bound = false;
  const tryBind = () => {
    if (bound || !window.__LIVE_EARTH_BRIDGE) return;
    const bridge = window.__LIVE_EARTH_BRIDGE;
    const entry = bodyMeshes.get('earth');
    const targetMesh = entry && (entry.mesh || entry.surfaceMesh || entry.globeMesh || (entry.isMesh ? entry : null));
    if (!targetMesh) {
      console.warn('[LIVE EARTH REV 9.1] Earth entry found but no mesh property:', entry ? Object.keys(entry) : entry);
      return;
    }
    const liveTex = bridge.ensureLoaded() || bridge.getMapTexture();
    const mat = targetMesh.material;
    if (mat && mat.uniforms && mat.uniforms.uMap) {
      mat.uniforms.uMap.value = liveTex;
      if (mat.uniforms.uHasRelief) mat.uniforms.uHasRelief.value = 0.0;
      mat.needsUpdate = true;
      const prevOBR = targetMesh.onBeforeRender;
      targetMesh.onBeforeRender = function(r, s, c, g, m, grp) {
        if (prevOBR) prevOBR.call(this, r, s, c, g, m, grp);
        const curTex = bridge.getMapTexture();
        if (curTex && mat.uniforms.uMap.value !== curTex) {
          mat.uniforms.uMap.value = curTex;
        }
      };
      bound = true;
      console.log('[LIVE EARTH REV 9.1] Bound Live Earth texture to Space Scene shader uniform uMap');
    } else if (mat && 'map' in mat) {
      mat.map = liveTex;
      mat.needsUpdate = true;
      const prevOBR = targetMesh.onBeforeRender;
      targetMesh.onBeforeRender = function(r, s, c, g, m, grp) {
        if (prevOBR) prevOBR.call(this, r, s, c, g, m, grp);
        const curTex = bridge.getMapTexture();
        if (curTex && mat.map !== curTex) {
          mat.map = curTex;
          mat.needsUpdate = true;
        }
      };
      bound = true;
      console.log('[LIVE EARTH REV 9.1] Bound Live Earth texture to Space Scene material.map');
    } else if (typeof window.__applyLiveEarthToMesh === 'function') {
      window.__applyLiveEarthToMesh(targetMesh, null);
      bound = true;
      console.log('[LIVE EARTH REV 9.1] Replaced Space Scene Earth material with Live Earth ShaderMaterial');
    }
  };
  tryBind();
  if (!bound) setTimeout(tryBind, 300);
  if (!bound) setTimeout(tryBind, 1200);
})();
// === [END: LIVE_EARTH_SPACE_SCENE_REV91] ===


  
  // --- REV 12.23: Universal Planet/Moon Dark-Side Lift & Full 360° Illumination Toggle ---
  const PLANET_LIGHTING_MODES = {
    night28:   { nightFill: 0.28, fullLit: 0.0, label: '☀️ Lit: Night +28%' },
    full:      { nightFill: 0.35, fullLit: 1.0, label: '☀️ Lit: Full 360°' },
    realistic: { nightFill: 0.05, fullLit: 0.0, label: '☀️ Lit: Realistic' }
  };
  const LIGHTING_ORDER = ['night28', 'full', 'realistic'];
  const planetLightingState = { mode: 'night28' };

  function applyPlanetLightingState() {
    const cfg = PLANET_LIGHTING_MODES[planetLightingState.mode] || PLANET_LIGHTING_MODES.night28;
    const applyMat = (m) => {
      if (!m || !m.uniforms) return;
      if (m.uniforms.uNightFill) m.uniforms.uNightFill.value = cfg.nightFill;
      if (m.uniforms.uFullLit) m.uniforms.uFullLit.value = cfg.fullLit;
    };
    for (const grp of bodyMeshes.values()) {
      if (!grp) continue;
      if (grp.userData && grp.userData.shaderMat) applyMat(grp.userData.shaderMat);
      grp.traverse((ch) => {
        if (!ch.material) return;
        const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
        for (const m of mats) applyMat(m);
      });
    }
    const btn = document.getElementById('btn-space-lighting');
    if (btn) {
      btn.textContent = cfg.label;
      btn.classList.toggle('active', planetLightingState.mode !== 'realistic');
    }
    window.__PLANET_LIGHTING_DIAG = {
      rev: '12.23',
      mode: planetLightingState.mode,
      nightFill: cfg.nightFill,
      fullLit: cfg.fullLit
    };
  }

  function setPlanetLightingMode(mode) {
    if (!PLANET_LIGHTING_MODES[mode]) return planetLightingState.mode;
    planetLightingState.mode = mode;
    applyPlanetLightingState();
    return planetLightingState.mode;
  }

  function getPlanetLightingMode() {
    return planetLightingState.mode;
  }

  window.__setSpaceLightingMode = setPlanetLightingMode;
  const _litBtn = document.getElementById('btn-space-lighting');
  if (_litBtn && !_litBtn.dataset.litWired1223) {
    _litBtn.dataset.litWired1223 = '1';
    _litBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const idx = LIGHTING_ORDER.indexOf(planetLightingState.mode);
      const next = LIGHTING_ORDER[(idx + 1) % LIGHTING_ORDER.length];
      setPlanetLightingMode(next);
    });
  }
  applyPlanetLightingState();

  
  // REV 12.38: suppress legacy spherical heliosphere shells until comet-tail heliosphere mounts
  if (helioGroup && typeof helioGroup.traverse === 'function') {
    helioGroup.traverse((obj) => {
      if (obj && obj.isMesh && obj.geometry && obj.geometry.type === 'SphereGeometry') {
        const n = String(obj.name || '').toLowerCase();
        if (!n.includes('sun') && !n.includes('planet') && !n.includes('moon')) {
          obj.visible = false;
          obj.userData.__legacyHelioSphere = true;
        }
      }
    });
  }

  return { rootGroup, helioGroup, bodyMeshes, syncScene, setMercuryTextureMode, getMercuryTextureMode, setVenusTextureMode, getVenusTextureMode, hasVenusSarMap, setMarsTextureMode, getMarsTextureMode, getMarsAvailableModes, setSunChannelMode, getSunChannelMode, getSunChannels, getSunChannelMeta, refreshLiveSunSdo, setPlanetLightingMode, getPlanetLightingMode };




}
