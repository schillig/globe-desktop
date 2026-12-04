/**
 * @file venus_engine.js
 * @module VenusPlanetaryEngine
 * @description
 * 3D Planet Venus Keplerian Ephemeris, Retrograde Rotation & Magellan SAR / Cloud-Deck Shader Engine.
 *
 * Responsibilities:
 * 1. Propagates Venus's J2000 orbit (`a = 0.7233 AU`) and -243.025-day retrograde sidereal spin
 *    (`R_VENUS_GLOBE = 95.003` scene units = 6,051.8 km).
 * 2. Cycles 8K Magellan radar surface topography, 4K sulfuric-acid cloud tops, and 4K USGS Magellan
 *    SAR maps (`#btn-space-venus-map`) with highland/venera landmarks (Maxwell Montes, Ishtar/Aphrodite Terra).
 */
import * as THREE from './node_modules/three/build/three.module.js';
import { DIST_SUN_ORBIT } from './solar_engine.js';
console.info('[VENUS ENGINE] Magellan SAR topography & sulfuric cloud-deck shader loaded.');

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;

export const R_VENUS_KM = 6051.8;
export const R_EARTH_KM = 6371.0;
export const R_VENUS_GLOBE = 100.0 * (R_VENUS_KM / R_EARTH_KM); // 95.003 scene units
export const AU_KM = 149597870.7;
export const GM_SUN_KM3_S2 = 1.32712440018e11;

// J2000.0 Orbital Elements for Venus
const VENUS_ORBIT_ELEMENTS = {
  aAu: 0.72333199,           // Semi-major axis (AU)
  e: 0.00677323,             // Eccentricity
  iDeg: 3.39471,             // Inclination to ecliptic (deg)
  omegaNodeDeg: 76.68069,    // Longitude of ascending node Omega (deg)
  varpiDeg: 131.53298,       // Longitude of perihelion varpi (deg)
  L0Deg: 181.97973,          // Mean longitude at J2000 (deg)
  nDegPerDay: 1.6021306,     // Mean daily motion (deg/day) -> Period = 224.701 days
  rotPeriodDays: -243.025,   // Retrograde sidereal rotation period (243 days retrograde)
  axialTiltDeg: 177.36       // Nearly 180 deg obliquity (retrograde spin)
};

export const VENUS_SURFACE_SITES = [
  {
    callSign: "MAXWELL MONTES",
    name: "Maxwell Montes (Highest Mountain Range on Venus, 11 km high)",
    type: "HIGHLAND",
    lat: 65.2,
    lon: 3.3,
    diameterKm: 850,
    details: "Highest mountain massif on Venus, towering 11 km above the mean planetary radius, imaged brightly by Magellan radar."
  },
  {
    callSign: "ISHTAR TERRA",
    name: "Ishtar Terra Northern Highland Plateau",
    type: "HIGHLAND",
    lat: 70.0,
    lon: 0.0,
    diameterKm: 3000,
    details: "Vast northern highland continent comparable in size to Australia, featuring deformed tectonic tesserae terrain."
  },
  {
    callSign: "BETA REGIO",
    name: "Beta Regio Volcanic Rise & Theia Mons Shield Volcano",
    type: "VOLCANIC",
    lat: 25.3,
    lon: 282.8,
    diameterKm: 2100,
    details: "Major volcanic rise featuring two giant shield volcanoes (Theia Mons and Rhea Mons) straddling the Devana Chasma rift zone."
  },
  {
    callSign: "LADA TERRA",
    name: "Lada Terra Southern Highland Continent",
    type: "HIGHLAND",
    lat: -62.0,
    lon: 20.0,
    diameterKm: 2500,
    details: "Extensive southern hemisphere upland plateau marked by circular corona ring structures and radar-bright fracture belts."
  },
  {
    callSign: "ALPHA REGIO",
    name: "Alpha Regio Tessera Terrain",
    type: "TECTONIC",
    lat: -25.5,
    lon: 5.2,
    diameterKm: 1300,
    details: "Complex deformed tessera terrain characterized by intersecting sets of ridges and troughs formed by intense crustal compression."
  },
  {
    callSign: "LADA CORONA",
    name: "Quetzalpetlatl Corona (Mega-Volcano Ring Structure)",
    type: "CORONA",
    lat: -67.0,
    lon: 357.0,
    diameterKm: 800,
    details: "Massive circular corona ring structure formed by upwelling mantle plumes melting the basaltic Venusian crust."
  }
];

function solveKeplerEquation(Mrad, e) {
  let E = Mrad + e * Math.sin(Mrad) * (1.0 + e * Math.cos(Mrad));
  for (let iter = 0; iter < 8; iter++) {
    const f = E - e * Math.sin(E) - Mrad;
    const fPrime = 1.0 - e * Math.cos(E);
    E -= f / fPrime;
  }
  return E;
}

/**
 * Generates a 4096x2048 equirectangular Magellan radar + sulfuric-acid cloud texture
 * with Ishtar Terra, Maxwell Montes, Beta Regio, Alpha Regio, and swirling cloud bands.
 */
function createVenusSurfaceTexture(renderer) {
  const canvas = document.createElement("canvas");
  canvas.width = 4096;
  canvas.height = 2048;
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;

  const lonToX = (lon) => ((lon + 180.0) / 360.0) * W;
  const latToY = (lat) => ((90.0 - lat) / 180.0) * H;

  // 1. Sulfuric-acid cloud deck base gradient (warm ochre-cream & sulfur buff)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0.00, "#d8cbb2");
  bgGrad.addColorStop(0.25, "#e5d9c2");
  bgGrad.addColorStop(0.50, "#f0e6d0");
  bgGrad.addColorStop(0.75, "#e4d6bc");
  bgGrad.addColorStop(1.00, "#cfc1a4");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  let seed = 4096701;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296.0;
  };

  // 2. Swirling zonal cloud bands (jet stream streaks in upper atmosphere)
  for (let i = 0; i < 90; i++) {
    const cy = rand() * H;
    const h = 40 + rand() * 120;
    const g = ctx.createLinearGradient(0, cy - h, 0, cy + h);
    if (i % 2 === 0) {
      g.addColorStop(0.0, "rgba(255, 253, 245, 0.0)");
      g.addColorStop(0.5, "rgba(255, 252, 240, 0.38)");
      g.addColorStop(1.0, "rgba(255, 253, 245, 0.0)");
    } else {
      g.addColorStop(0.0, "rgba(200, 186, 158, 0.0)");
      g.addColorStop(0.5, "rgba(208, 194, 166, 0.28)");
      g.addColorStop(1.0, "rgba(200, 186, 158, 0.0)");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, cy - h, W, h * 2);
  }

  // 3. Major highland radar-bright continents (Ishtar Terra, Aphrodite Terra, Lada Terra)
  const highlands = [
    { lat: 70.0, lon: 0.0, r: 650, col: "rgba(246, 240, 228, 0.75)" },     // Ishtar Terra
    { lat: -5.0, lon: 100.0, r: 950, col: "rgba(242, 235, 220, 0.70)" },    // Aphrodite Terra West
    { lat: -10.0, lon: 290.0, r: 850, col: "rgba(244, 238, 224, 0.72)" },   // Aphrodite Terra East
    { lat: -62.0, lon: 20.0, r: 550, col: "rgba(238, 230, 214, 0.65)" },    // Lada Terra
    { lat: 25.3, lon: 282.8, r: 450, col: "rgba(248, 244, 234, 0.82)" }     // Beta Regio
  ];

  for (const hl of highlands) {
    const hx = lonToX(hl.lon);
    const hy = latToY(hl.lat);
    const hg = ctx.createRadialGradient(hx, hy, hl.r * 0.1, hx, hy, hl.r);
    hg.addColorStop(0.0, hl.col);
    hg.addColorStop(0.6, "rgba(225, 215, 196, 0.45)");
    hg.addColorStop(1.0, "rgba(200, 188, 168, 0.0)");
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(hx, hy, hl.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Maxwell Montes high-radar-backscatter massif
  const maxX = lonToX(3.3);
  const maxY = latToY(65.2);
  ctx.fillStyle = "rgba(255, 252, 245, 0.92)";
  ctx.beginPath();
  ctx.ellipse(maxX, maxY, 90, 45, 0.35, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  if (renderer && renderer.capabilities) {
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  }
  tex.needsUpdate = true;
  return tex;
}

export function createVenusPlanetarySystem(globeGroup, renderer, sunUnitVec, heliocentricSolarSystem) {
  const venusGroup = new THREE.Group();
  venusGroup.name = "VenusPlanetarySystemGroup";
  globeGroup.add(venusGroup);

  const surfaceTex = createVenusSurfaceTexture(renderer);
  // REV 8.5: Upgrade legacy venus_engine.js to local 8K Magellan Surface mosaic
  try {
    const _vLoader = new THREE.TextureLoader();
    const _vUrl = new URL('./assets/textures/venus_8k_surface.jpg', import.meta.url).href;
    _vLoader.load(_vUrl, (hiTex) => {
      hiTex.colorSpace = THREE.SRGBColorSpace;
      hiTex.wrapS = THREE.RepeatWrapping;
      hiTex.wrapT = THREE.ClampToEdgeWrapping;
      hiTex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
      hiTex.needsUpdate = true;
      if (venusMaterial && venusMaterial.uniforms && venusMaterial.uniforms.uMap) {
        venusMaterial.uniforms.uMap.value = hiTex;
        venusMaterial.needsUpdate = true;
      }
    });
  } catch (_e) {}

  // High-Luminosity Magellan Radar + Sulfuric-Acid Atmosphere ShaderMaterial
  const venusMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: surfaceTex },
      uSunWorldPos: { value: new THREE.Vector3(DIST_SUN_ORBIT, 0, 0) }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalNormal;
      void main() {
        vUv = uv;
        vLocalNormal = normalize(normal);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uSunWorldPos;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalNormal;

      float hash31(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      float valueNoise3D(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float n000 = hash31(i + vec3(0,0,0));
        float n100 = hash31(i + vec3(1,0,0));
        float n010 = hash31(i + vec3(0,1,0));
        float n110 = hash31(i + vec3(1,1,0));
        float n001 = hash31(i + vec3(0,0,1));
        float n101 = hash31(i + vec3(1,0,1));
        float n011 = hash31(i + vec3(0,1,1));
        float n111 = hash31(i + vec3(1,1,1));
        return mix(
          mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
          mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
          f.z
        );
      }

      float fbmClouds(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * valueNoise3D(p);
          p = p * 2.15 + vec3(9.1, 17.3, 5.4);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 texCol = texture2D(uMap, vUv).rgb;
        vec3 N = normalize(vWorldNormal);
        vec3 P = normalize(vLocalNormal);
        vec3 L = normalize(uSunWorldPos - vWorldPos);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Sulfuric acid cloud FBM turbulence overlay
        float cloudSwirl = fbmClouds(P * 12.0 + vec3(0.0, 3.0, 0.0)) * 0.22;
        vec3 baseAlbedo = clamp(texCol * 1.15 + cloudSwirl, 0.25, 0.98);

        float ndotl = max(0.0, dot(N, L));
        float ndotv = max(0.08, dot(N, V));

        // Venus has high albedo and severe greenhouse scattering (diffuse global illumination)
        float diffuse = ndotl * 0.72 + 0.35; 
        vec3 dayColor = baseAlbedo * diffuse * vec3(1.0, 0.96, 0.88);

        // Atmosphere limb glow (sulfuric acid cloud scattering)
        float limb = pow(1.0 - ndotv, 3.0) * 0.45;
        dayColor += vec3(1.0, 0.88, 0.65) * limb;

        // Illuminated nightside thermal/starlight glow
        vec3 nightColor = baseAlbedo * 0.32 * vec3(0.95, 0.85, 0.70);

        float termMask = smoothstep(-0.15, 0.15, dot(N, L));
        vec3 finalRgb = mix(nightColor, dayColor, termMask);
        finalRgb = pow(clamp(finalRgb, 0.0, 1.0), vec3(0.92));

        gl_FragColor = vec4(finalRgb, 1.0);
      }
    `
  });

  const venusMesh = new THREE.Mesh(
    new THREE.SphereGeometry(R_VENUS_GLOBE, 128, 96),
    venusMaterial
  );
  venusMesh.name = "VenusGlobeMesh";
  venusMesh.renderOrder = 14;
  venusGroup.add(venusMesh);

  // 360-segment Heliocentric Orbit Ring for Venus (inclined 3.395 deg, e = 0.0067)
  const ORBIT_SEGMENTS = 360;
  const orbitPositions = new Float32Array((ORBIT_SEGMENTS + 1) * 3);
  const orbitGeo = new THREE.BufferGeometry();
  orbitGeo.setAttribute("position", new THREE.BufferAttribute(orbitPositions, 3));
  const orbitLine = new THREE.Line(
    orbitGeo,
    new THREE.LineBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.65,
      depthWrite: false
    })
  );
  orbitLine.name = "VenusHeliocentricOrbitLine";
  orbitLine.renderOrder = 40;
  venusGroup.add(orbitLine);

  let latestTelemetry = null;
  let lastUpdateMs = 0;

  function computeHeliocentricState(utcMs, nuOverrideRad = null, sunBasis = null) {
    const dDays = (utcMs - 946728000000.0) / 86400000.0;
    const el = VENUS_ORBIT_ELEMENTS;

    const omegaRad = el.omegaNodeDeg * DEG2RAD;
    const argPeriRad = (el.varpiDeg - el.omegaNodeDeg) * DEG2RAD;
    const incRad = el.iDeg * DEG2RAD;

    let nuRad = 0;
    let rAu = el.aAu;

    if (nuOverrideRad !== null) {
      nuRad = nuOverrideRad;
      rAu = (el.aAu * (1.0 - el.e * el.e)) / (1.0 + el.e * Math.cos(nuRad));
    } else {
      const Ldeg = (el.L0Deg + el.nDegPerDay * dDays) % 360.0;
      const Mdeg = ((Ldeg - el.varpiDeg) % 360.0 + 360.0) % 360.0;
      const Mrad = Mdeg * DEG2RAD;
      const Erad = solveKeplerEquation(Mrad, el.e);

      nuRad = 2.0 * Math.atan2(
        Math.sqrt(1.0 + el.e) * Math.sin(Erad * 0.5),
        Math.sqrt(1.0 - el.e) * Math.cos(Erad * 0.5)
      );
      rAu = el.aAu * (1.0 - el.e * Math.cos(Erad));
    }

    const u = argPeriRad + nuRad;
    const cosO = Math.cos(omegaRad), sinO = Math.sin(omegaRad);
    const cosU = Math.cos(u), sinU = Math.sin(u);
    const cosI = Math.cos(incRad), sinI = Math.sin(incRad);

    const xEclAu = rAu * (cosO * cosU - sinO * sinU * cosI);
    const yEclAu = rAu * (sinO * cosU + cosO * sinU * cosI);
    const zEclAu = rAu * (sinU * sinI);

    const rSceneScale = DIST_SUN_ORBIT;
    let offsetVec;
    if (sunBasis) {
      offsetVec = new THREE.Vector3()
        .addScaledVector(sunBasis.e1, xEclAu * rSceneScale)
        .addScaledVector(sunBasis.e2, yEclAu * rSceneScale)
        .addScaledVector(sunBasis.nEcl, zEclAu * rSceneScale);
    } else {
      offsetVec = new THREE.Vector3(
        xEclAu * rSceneScale,
        zEclAu * rSceneScale,
        -yEclAu * rSceneScale
      );
    }

    return {
      rAu,
      nuDeg: ((nuRad * RAD2DEG) % 360.0 + 360.0) % 360.0,
      xEclAu,
      yEclAu,
      zEclAu,
      offsetVec,
      dDays
    };
  }

  function update(nowMs = performance.now(), showOrbitLine = true) {
    orbitLine.visible = Boolean(showOrbitLine);
    if (Math.abs(nowMs - lastUpdateMs) < 120 && latestTelemetry) {
      return latestTelemetry;
    }
    lastUpdateMs = nowMs;

    const utcMs = Date.now();
    const sunWorldPos =
      heliocentricSolarSystem && heliocentricSolarSystem.sunMesh
        ? heliocentricSolarSystem.sunMesh.position.clone()
        : sunUnitVec.clone().multiplyScalar(DIST_SUN_ORBIT);

    venusMaterial.uniforms.uSunWorldPos.value.copy(sunWorldPos);

    const e1 = sunWorldPos.clone().negate().normalize();
    const poleUp = new THREE.Vector3(0, 1, 0);
    const e2 = new THREE.Vector3().crossVectors(poleUp, e1).normalize();
    const nEcl = new THREE.Vector3().crossVectors(e1, e2).normalize();
    const sunBasis = { e1, e2, nEcl };

    const posAttr = orbitGeo.getAttribute("position");
    const arr = posAttr.array;
    for (let s = 0; s <= ORBIT_SEGMENTS; s++) {
      const nu = (s / ORBIT_SEGMENTS) * Math.PI * 2.0;
      const st = computeHeliocentricState(utcMs, nu, sunBasis);
      const idx = s * 3;
      arr[idx] = sunWorldPos.x + st.offsetVec.x;
      arr[idx + 1] = sunWorldPos.y + st.offsetVec.y;
      arr[idx + 2] = sunWorldPos.z + st.offsetVec.z;
    }
    posAttr.needsUpdate = true;

    const liveSt = computeHeliocentricState(utcMs, null, sunBasis);
    const venusWorldPos = sunWorldPos.clone().add(liveSt.offsetVec);
    venusMesh.position.copy(venusWorldPos);

    const rotAngle = ((liveSt.dDays / Math.abs(VENUS_ORBIT_ELEMENTS.rotPeriodDays)) * Math.PI * 2.0) % (Math.PI * 2.0);
    venusMesh.rotation.set(VENUS_ORBIT_ELEMENTS.axialTiltDeg * DEG2RAD, rotAngle, 0);

    const rSunKm = liveSt.rAu * AU_KM;
    const aKm = VENUS_ORBIT_ELEMENTS.aAu * AU_KM;
    const orbitalSpeedKms = Math.sqrt(GM_SUN_KM3_S2 * (2.0 / rSunKm - 1.0 / aKm));

    const earthToVenusScene = venusWorldPos.length();
    const distEarthAu = earthToVenusScene / DIST_SUN_ORBIT;
    const distEarthKm = distEarthAu * AU_KM;

    const venusToSun = sunWorldPos.clone().sub(venusWorldPos).normalize();
    const venusToEarth = venusWorldPos.clone().negate().normalize();
    const cosPhase = THREE.MathUtils.clamp(venusToSun.dot(venusToEarth), -1.0, 1.0);
    const illuminatedPct = Math.round(((1.0 + cosPhase) * 0.5) * 100.0);

    const earthToSunDir = sunWorldPos.clone().normalize();
    const earthToVenusDir = venusWorldPos.clone().normalize();
    const elongationDeg = Math.acos(THREE.MathUtils.clamp(earthToSunDir.dot(earthToVenusDir), -1.0, 1.0)) * RAD2DEG;

    latestTelemetry = {
      name: "Venus",
      worldPos: venusWorldPos,
      sunWorldPos,
      rAu: liveSt.rAu,
      rSunKm,
      distEarthAu,
      distEarthKm,
      orbitalSpeedKms,
      orbitalSpeedMph: Math.round(orbitalSpeedKms * 2236.936),
      trueAnomalyDeg: liveSt.nuDeg,
      illuminatedPct,
      elongationDeg,
      eccentricity: VENUS_ORBIT_ELEMENTS.e,
      inclinationDeg: VENUS_ORBIT_ELEMENTS.iDeg,
      periodDays: 224.701,
      rotPeriodDays: VENUS_ORBIT_ELEMENTS.rotPeriodDays
    };
    return latestTelemetry;
  }

  function latLonToVenusWorld(lat, lon, radius = R_VENUS_GLOBE, target = new THREE.Vector3()) {
    const phi = (90.0 - lat) * DEG2RAD;
    const theta = (lon + 180.0) * DEG2RAD;
    const sinPhi = Math.sin(phi);
    target.set(
      -radius * sinPhi * Math.cos(theta),
       radius * Math.cos(phi),
       radius * sinPhi * Math.sin(theta)
    );
    target.applyQuaternion(venusMesh.quaternion);
    target.add(venusMesh.position);
    return target;
  }

  update(performance.now(), true);

  return {
    venusGroup,
    venusMesh,
    orbitLine,
    update,
    getLatestVenusTelemetry: () => latestTelemetry || update(performance.now(), true),
    latLonToVenusWorld
  };
}
