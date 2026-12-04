/**
 * @file mercury_engine.js
 * @module MercuryPlanetaryEngine
 * @description
 * 3D Planet Mercury Keplerian Ephemeris, 3:2 Spin-Orbit Resonance & MESSENGER Regolith Shader Engine.
 *
 * Responsibilities:
 * 1. Propagates Mercury's J2000 eccentric orbit (`a = 0.3871 AU`, `e = 0.2056`) and 58.646-day
 *    3:2 spin-orbit sidereal rotation (`R_MERCURY_GLOBE = 38.2938` scene units).
 * 2. Renders NASA MESSENGER MDIS 8K/4K mosaics with a Lommel-Seeliger micro-crater normal shader
 *    and surface landmarks (Caloris Planitia, Rachmaninoff, Rembrandt, MESSENGER impact site).
 */
import * as THREE from './node_modules/three/build/three.module.js';
import { DIST_SUN_ORBIT } from './solar_engine.js';
console.info('[MERCURY ENGINE] MESSENGER MDIS regolith shader & 3:2 spin-orbit ephemeris loaded.');

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;

export const R_MERCURY_KM = 2439.7;
export const R_EARTH_KM = 6371.0;
export const R_MERCURY_GLOBE = 100.0 * (R_MERCURY_KM / R_EARTH_KM); // 38.2938 scene units
export const AU_KM = 149597870.7;
export const GM_SUN_KM3_S2 = 1.32712440018e11; // Sun gravitational parameter mu (km^3/s^2)

// J2000.0 Orbital Elements for Mercury (Epoch 2000 Jan 1.5 TT = JD 2451545.0)
const MERCURY_ORBIT_ELEMENTS = {
  aAu: 0.38709893,           // Semi-major axis (AU)
  e: 0.20563069,             // Eccentricity
  iDeg: 7.00487,             // Inclination to ecliptic (deg)
  omegaNodeDeg: 48.33167,    // Longitude of ascending node Omega (deg)
  varpiDeg: 77.45645,        // Longitude of perihelion varpi (deg)
  L0Deg: 252.25084,          // Mean longitude at J2000 (deg)
  nDegPerDay: 4.09233445,    // Mean daily motion (deg/day) -> Period = 87.9691 days
  rotPeriodDays: 58.6462,    // 3:2 Spin-Orbit Resonance sidereal rotation period
  axialTiltDeg: 0.034        // Nearly zero obliquity (2.04 arcmin)
};

export const MERCURY_SURFACE_SITES = [
  {
    callSign: "CALORIS PLANITIA",
    name: "Caloris Impact Basin (MESSENGER Mapping Sector)",
    type: "BASIN",
    lat: 31.65,
    lon: 162.0,
    diameterKm: 1550,
    details: "Largest impact basin on Mercury (1,550 km diameter), ringed by the 2 km high Caloris Montes and high-albedo volcanic plains."
  },
  {
    callSign: "PANTHEON FOSSAE",
    name: "Pantheon Fossae Radial Trough Complex ('The Spider')",
    type: "TECTONIC",
    lat: 30.2,
    lon: 162.8,
    diameterKm: 230,
    details: "Radial graben complex at the center of Caloris Basin with 40 km central crater Apollodorus."
  },
  {
    callSign: "RACHMANINOFF BASIN",
    name: "Rachmaninoff Peak-Ring Basin (Lowest Elevation on Mercury)",
    type: "BASIN",
    lat: 27.6,
    lon: 57.6,
    diameterKm: 306,
    details: "Double-ring impact basin containing smooth bright volcanic plains and the lowest terrain on Mercury (-5.38 km)."
  },
  {
    callSign: "KUIPER CRATER",
    name: "Kuiper Ray Crater (Mariner 10 / MESSENGER Albedo Landmark)",
    type: "CRATER",
    lat: -11.3,
    lon: -31.3,
    diameterKm: 62,
    details: "Young Kuiperian impact crater with brilliant high-albedo ejecta rays extending over 1,000 km."
  },
  {
    callSign: "DEBUSSY CRATER",
    name: "Debussy Southern Ray System",
    type: "CRATER",
    lat: -33.9,
    lon: 12.5,
    diameterKm: 81,
    details: "Prominent southern hemisphere impact crater with extensive bright ray streaks imaged by MESSENGER MDIS."
  },
  {
    callSign: "DISCOVERY RUPES",
    name: "Discovery Rupes Lobate Thrust Scarp",
    type: "SCARP",
    lat: -56.3,
    lon: -38.3,
    diameterKm: 650,
    details: "650 km long, 2 km high lobate thrust fault scarp formed as Mercury's iron core cooled and contracted."
  },
  {
    callSign: "REMBRANDT BASIN",
    name: "Rembrandt Impact Basin",
    type: "BASIN",
    lat: -32.9,
    lon: 87.9,
    diameterKm: 716,
    details: "Second-largest well-preserved impact basin on Mercury, featuring a wheel-like pattern of contractional wrinkles and grabens."
  },
  {
    callSign: "BOREALIS PLANITIA",
    name: "Borealis Northern Volcanic Plains & Polar Ice Craters",
    type: "PLAINS",
    lat: 73.4,
    lon: -79.5,
    diameterKm: 2200,
    details: "Vast northern flood-basalt plains bordering permanently shadowed polar craters (Prokofiev/Kandinsky) hosting water ice."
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
 * Generates a high-definition 4096x2048 equirectangular MESSENGER MDIS albedo &
 * relief basemap with high-luminosity silicate plains, Caloris/Rachmaninoff/Rembrandt
 * multi-ring basins, Pantheon Fossae radial troughs, lobate thrust scarps, 3,200
 * crisp terraced craters, and 12 bright Kuiperian ray systems.
 */
function createMercurySurfaceTexture(renderer) {
  const canvas = document.createElement("canvas");
  canvas.width = 4096;
  canvas.height = 2048;
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;

  const lonToX = (lon) => ((lon + 180.0) / 360.0) * W;
  const latToY = (lat) => ((90.0 - lat) / 180.0) * H;

  // 1. High-luminosity MESSENGER MDIS silicate regolith base gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0.00, "#b4ada3");
  bgGrad.addColorStop(0.18, "#c5beb3");
  bgGrad.addColorStop(0.50, "#d2cbc0");
  bgGrad.addColorStop(0.82, "#c2bbb0");
  bgGrad.addColorStop(1.00, "#afa89e");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Deterministic PRNG
  let seed = 58646201;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296.0;
  };

  // 2. Regional geological provinces: High-Reflectance Smooth Plains (HRP) & Low-Reflectance Material (LRM)
  for (let i = 0; i < 160; i++) {
    const cx = rand() * W;
    const cy = rand() * H;
    const r = 90 + rand() * 340;
    const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    const mode = rand();
    if (mode > 0.45) {
      // Bright volcanic smooth plains (warm buff-silver)
      g.addColorStop(0.0, "rgba(232, 224, 210, 0.34)");
      g.addColorStop(0.6, "rgba(214, 206, 192, 0.18)");
      g.addColorStop(1.0, "rgba(195, 188, 176, 0.0)");
    } else {
      // Ancient graphite-rich Low-Reflectance Material (LRM)
      g.addColorStop(0.0, "rgba(128, 122, 115, 0.30)");
      g.addColorStop(0.65, "rgba(142, 136, 128, 0.15)");
      g.addColorStop(1.0, "rgba(175, 168, 158, 0.0)");
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Borealis Planitia (72°N, -78°W) & Northern Smooth Volcanic Plains
  const borX = lonToX(-78.0);
  const borY = latToY(72.0);
  const borGrad = ctx.createRadialGradient(borX, borY, 30, borX, borY, 480);
  borGrad.addColorStop(0.0, "rgba(224, 217, 204, 0.48)");
  borGrad.addColorStop(0.7, "rgba(208, 200, 186, 0.25)");
  borGrad.addColorStop(1.0, "rgba(190, 182, 170, 0.0)");
  ctx.fillStyle = borGrad;
  ctx.beginPath();
  ctx.arc(borX, borY, 480, 0, Math.PI * 2);
  ctx.fill();

  // 4. Caloris Planitia (30.5°N, -170.2°W) — Multi-ring impact basin + Caloris Montes + Pantheon Fossae
  const calX = lonToX(-170.2);
  const calY = latToY(30.5);
  const calR = 340;
  const calGrad = ctx.createRadialGradient(calX, calY, 15, calX, calY, calR);
  calGrad.addColorStop(0.00, "rgba(242, 229, 204, 0.72)");
  calGrad.addColorStop(0.62, "rgba(228, 214, 188, 0.56)");
  calGrad.addColorStop(0.82, "rgba(145, 136, 124, 0.48)");
  calGrad.addColorStop(0.90, "rgba(246, 240, 228, 0.62)"); // Caloris Montes sunlit massif ring
  calGrad.addColorStop(0.96, "rgba(130, 122, 112, 0.35)");
  calGrad.addColorStop(1.00, "rgba(190, 182, 170, 0.0)");
  ctx.fillStyle = calGrad;
  ctx.beginPath();
  ctx.arc(calX, calY, calR, 0, Math.PI * 2);
  ctx.fill();

  // Pantheon Fossae ('The Spider') radial grabens inside Caloris Planitia
  const panX = lonToX(-162.9);
  const panY = latToY(30.3);
  ctx.save();
  ctx.translate(panX, panY);
  for (let gIdx = 0; gIdx < 36; gIdx++) {
    const ang = (gIdx / 36) * Math.PI * 2 + (rand() - 0.5) * 0.08;
    const len = 65 + rand() * 115;
    ctx.strokeStyle = "rgba(138, 128, 114, 0.48)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * 8, Math.sin(ang) * 8);
    ctx.lineTo(Math.cos(ang) * len, Math.sin(ang) * len);
    ctx.stroke();
  }
  ctx.restore();

  // 5. Rachmaninoff Peak-Ring Basin (27.6°N, 57.4°E) & Rembrandt Basin (-32.9°S, 87.9°E)
  const majorBasins = [
    { lat: 27.6, lon: 57.4, r: 95, innerCol: "rgba(238, 226, 204, 0.68)" },
    { lat: -32.9, lon: 87.9, r: 165, innerCol: "rgba(212, 204, 190, 0.55)" },
    { lat: -16.3, lon: -133.5, r: 130, innerCol: "rgba(218, 210, 196, 0.50)" }, // Tolstoj
    { lat: -20.8, lon: -123.0, r: 140, innerCol: "rgba(222, 214, 200, 0.48)" }  // Beethoven
  ];
  for (const mb of majorBasins) {
    const bx = lonToX(mb.lon);
    const by = latToY(mb.lat);
    const bg = ctx.createRadialGradient(bx, by, 4, bx, by, mb.r);
    bg.addColorStop(0.00, mb.innerCol);
    bg.addColorStop(0.46, "rgba(244, 238, 226, 0.58)"); // Inner peak ring
    bg.addColorStop(0.54, "rgba(132, 125, 116, 0.42)");
    bg.addColorStop(0.88, "rgba(242, 236, 224, 0.55)"); // Outer basin rim
    bg.addColorStop(0.95, "rgba(115, 108, 100, 0.38)");
    bg.addColorStop(1.00, "rgba(190, 182, 170, 0.0)");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, mb.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Multi-scale natural MESSENGER MDIS impact craters (3,200 craters with crisp sunlit rims,
  //    soft interior shadows, and central peaks — NO dark outer ring outlines)
  for (let i = 0; i < 3200; i++) {
    const cx = rand() * W;
    const cy = 24 + rand() * (H - 48);
    const r = Math.pow(rand(), 3.2) * 46 + 1.2;

    // Bright powdery ejecta halo around medium/large craters
    if (r > 5.0) {
      const ej = ctx.createRadialGradient(cx, cy, r * 0.85, cx, cy, r * 1.65);
      ej.addColorStop(0.0, "rgba(236, 230, 220, 0.24)");
      ej.addColorStop(0.5, "rgba(224, 218, 208, 0.11)");
      ej.addColorStop(1.0, "rgba(200, 194, 184, 0.0)");
      ctx.fillStyle = ej;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.65, 0, Math.PI * 2);
      ctx.fill();
    }

    // Directional crater bowl (NW shadow to SE sunlit terrace wall)
    const bowl = ctx.createRadialGradient(
      cx - r * 0.30, cy - r * 0.30, r * 0.04,
      cx + r * 0.16, cy + r * 0.16, r * 1.02
    );
    bowl.addColorStop(0.00, "rgba(86, 81, 75, 0.44)");
    bowl.addColorStop(0.52, "rgba(168, 161, 151, 0.25)");
    bowl.addColorStop(0.86, "rgba(246, 240, 230, 0.48)");
    bowl.addColorStop(0.96, "rgba(135, 128, 120, 0.18)");
    bowl.addColorStop(1.00, "rgba(190, 182, 170, 0.0)");
    ctx.fillStyle = bowl;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.02, 0, Math.PI * 2);
    ctx.fill();

    // Crisp sunlit SE rim arc
    if (r > 3.5) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.94, -0.35, Math.PI * 0.65);
      ctx.strokeStyle = "rgba(252, 248, 240, 0.46)";
      ctx.lineWidth = Math.max(0.7, r * 0.09);
      ctx.stroke();
    }

    // Central peak for complex craters
    if (r > 13.0) {
      const pk = ctx.createRadialGradient(cx, cy, 0.3, cx, cy, r * 0.22);
      pk.addColorStop(0.0, "rgba(250, 246, 238, 0.78)");
      pk.addColorStop(0.6, "rgba(220, 212, 200, 0.35)");
      pk.addColorStop(1.0, "rgba(180, 172, 160, 0.0)");
      ctx.fillStyle = pk;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 7. Lobate Thrust Scarps (Discovery Rupes, Enterprise Rupes, Beagle Rupes)
  const scarps = [
    { lat: -56.3, lon: -38.3, lenPx: 240, angle: 0.65 },
    { lat: -36.0, lon: 76.5, lenPx: 290, angle: -0.45 },
    { lat: -2.0, lon: 101.0, lenPx: 210, angle: 1.15 },
    { lat: 48.0, lon: -32.0, lenPx: 195, angle: 0.35 }
  ];
  for (const sc of scarps) {
    const sx = lonToX(sc.lon);
    const sy = latToY(sc.lat);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(sc.angle);
    // Sunlit scarp crest
    ctx.strokeStyle = "rgba(248, 242, 232, 0.55)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-sc.lenPx * 0.5, 0);
    ctx.bezierCurveTo(-sc.lenPx * 0.2, -18, sc.lenPx * 0.2, 18, sc.lenPx * 0.5, 0);
    ctx.stroke();
    // Adjacent scarp shadow
    ctx.strokeStyle = "rgba(88, 82, 74, 0.45)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-sc.lenPx * 0.5, 2.5);
    ctx.bezierCurveTo(-sc.lenPx * 0.2, -15.5, sc.lenPx * 0.2, 20.5, sc.lenPx * 0.5, 2.5);
    ctx.stroke();
    ctx.restore();
  }

  // 8. High-Albedo Kuiperian Ray Craters (Kuiper, Debussy, Hokusai, Degas, Snorri, Basho, Amaral)
  const rayCraters = [
    { lat: -11.3, lon: -31.3, r: 28, rays: 26, len: 340 },  // Kuiper
    { lat: -33.9, lon: 12.5, r: 32, rays: 24, len: 360 },   // Debussy
    { lat: 57.8, lon: 16.8, r: 26, rays: 22, len: 330 },    // Hokusai
    { lat: 27.6, lon: 57.4, r: 34, rays: 18, len: 220 },    // Rachmaninoff bright rays
    { lat: 37.1, lon: -127.0, r: 22, rays: 20, len: 260 },  // Degas
    { lat: -32.4, lon: -170.5, r: 20, rays: 18, len: 250 }, // Basho
    { lat: -9.2, lon: -83.2, r: 21, rays: 18, len: 240 },   // Snorri
    { lat: -26.4, lon: 117.7, r: 22, rays: 20, len: 255 }   // Amaral
  ];
  for (const rc of rayCraters) {
    const rx = lonToX(rc.lon);
    const ry = latToY(rc.lat);
    ctx.save();
    ctx.translate(rx, ry);
    for (let k = 0; k < rc.rays; k++) {
      const ang = (k / rc.rays) * Math.PI * 2 + (rand() - 0.5) * 0.18;
      const rayLen = rc.len * (0.45 + rand() * 0.75);
      const grad = ctx.createLinearGradient(0, 0, Math.cos(ang) * rayLen, Math.sin(ang) * rayLen);
      grad.addColorStop(0.00, "rgba(255, 252, 245, 0.78)");
      grad.addColorStop(0.25, "rgba(246, 241, 232, 0.46)");
      grad.addColorStop(0.65, "rgba(235, 229, 218, 0.18)");
      grad.addColorStop(1.00, "rgba(235, 229, 218, 0.0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6 + rand() * 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang) * rayLen, Math.sin(ang) * rayLen);
      ctx.stroke();
    }
    const coreGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, rc.r * 0.75);
    coreGrad.addColorStop(0.0, "rgba(255, 254, 250, 0.96)");
    coreGrad.addColorStop(0.6, "rgba(245, 239, 228, 0.65)");
    coreGrad.addColorStop(1.0, "rgba(230, 222, 210, 0.0)");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rc.r * 0.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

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

export function createMercuryPlanetarySystem(globeGroup, renderer, sunUnitVec, heliocentricSolarSystem) {
  const mercuryGroup = new THREE.Group();
  mercuryGroup.name = "MercuryPlanetarySystemGroup";
  globeGroup.add(mercuryGroup);

  const surfaceTex = createMercurySurfaceTexture(renderer);
  // REV 8.4: Upgrade legacy mercury_engine.js to local 8K NASA MESSENGER True-Color Mosaic
  try {
    const _mLoader = new THREE.TextureLoader();
    const _mUrl = new URL('./assets/textures/mercury_8k_truecolor.jpg', import.meta.url).href;
    _mLoader.load(_mUrl, (hiTex) => {
      hiTex.colorSpace = THREE.SRGBColorSpace;
      hiTex.wrapS = THREE.RepeatWrapping;
      hiTex.wrapT = THREE.ClampToEdgeWrapping;
      hiTex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
      hiTex.needsUpdate = true;
      if (mercuryMaterial && mercuryMaterial.uniforms && mercuryMaterial.uniforms.uMap) {
        mercuryMaterial.uniforms.uMap.value = hiTex;
        mercuryMaterial.needsUpdate = true;
      }
    });
  } catch (_e) {}

  // High-Luminosity MESSENGER MDIS ShaderMaterial:
  // - 7-Octave 3D Value Noise fBm + Cellular Voronoi Micro-Crater heightfield in GLSL
  // - Finite-difference per-pixel normal perturbation for razor-sharp close-up relief
  // - Lommel-Seeliger + Hapke opposition-surge photometry + camera headlight fill
  const mercuryMaterial = new THREE.ShaderMaterial({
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

      // High-precision 3D hash for procedural micro-regolith & Voronoi craters
      float hash31(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      vec3 hash33(vec3 p) {
        p = vec3(
          dot(p, vec3(127.1, 311.7, 74.7)),
          dot(p, vec3(269.5, 183.3, 246.1)),
          dot(p, vec3(113.5, 271.9, 124.6))
        );
        return fract(sin(p) * 43758.5453123);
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

      // 6-octave Fractal Brownian Motion for micro-ridges, ejecta texture & regolith roughness
      float fbmRegolith(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 6; i++) {
          v += a * valueNoise3D(p);
          p = p * 2.07 + vec3(13.7, 29.3, 7.1);
          a *= 0.48;
        }
        return v;
      }

      // 3D Cellular Voronoi bowl profile for high-frequency sub-pixel craters
      float craterBowl(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        float minD = 1.0;
        for (int z = -1; z <= 1; z++) {
          for (int y = -1; y <= 1; y++) {
            for (int x = -1; x <= 1; x++) {
              vec3 neighbor = vec3(float(x), float(y), float(z));
              vec3 pt = hash33(i + neighbor);
              vec3 diff = neighbor + pt - f;
              float d = length(diff);
              minD = min(minD, d);
            }
          }
        }
        // Bowl depression inside radius 0.36 + raised rim peak at 0.38
        float bowl = smoothstep(0.04, 0.36, minD);
        float rim = exp(-pow((minD - 0.37) * 14.0, 2.0)) * 0.28;
        return bowl + rim;
      }

      // Combined multi-scale procedural surface heightfield on the unit sphere
      float mercurySurfaceHeight(vec3 unitPos, vec3 texRgb) {
        float texLuma = dot(texRgb, vec3(0.3333));
        float fbm = fbmRegolith(unitPos * 28.0) * 0.55 + fbmRegolith(unitPos * 95.0) * 0.25;
        float c1 = craterBowl(unitPos * 18.0) * 0.42;
        float c2 = craterBowl(unitPos * 46.0) * 0.22;
        float c3 = craterBowl(unitPos * 110.0) * 0.11;
        return texLuma * 0.45 + fbm * 0.35 + c1 + c2 + c3;
      }

      void main() {
        vec3 texCol = texture2D(uMap, vUv).rgb;
        vec3 N = normalize(vWorldNormal);
        vec3 P = normalize(vLocalNormal);
        vec3 L = normalize(uSunWorldPos - vWorldPos);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Compute tangent basis on sphere for finite-difference normal perturbation
        vec3 upVec = abs(P.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 T = normalize(cross(upVec, P));
        vec3 B = normalize(cross(P, T));

        float eps = 0.0012;
        vec2 uvDx = vec2(eps * 0.25, 0.0);
        vec2 uvDy = vec2(0.0, eps * 0.5);
        float h0 = mercurySurfaceHeight(P, texCol);
        float hT = mercurySurfaceHeight(normalize(P + T * eps), texture2D(uMap, vUv + uvDx).rgb);
        float hB = mercurySurfaceHeight(normalize(P + B * eps), texture2D(uMap, vUv + uvDy).rgb);

        vec3 worldT = normalize(cross(abs(N.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), N));
        vec3 worldB = normalize(cross(N, worldT));
        float bumpStrength = 2.65;
        vec3 bumpedN = normalize(N - worldT * (hT - h0) * bumpStrength - worldB * (hB - h0) * bumpStrength);

        // High-frequency albedo micro-detail modulation matching MESSENGER MDIS NAC imagery
        float microGrain = (fbmRegolith(P * 140.0) - 0.5) * 0.16;
        float microRays = smoothstep(0.58, 0.85, fbmRegolith(P * 36.0)) * 0.10;
        vec3 baseAlbedo = clamp(texCol * 1.24 + microGrain + microRays, 0.18, 0.98);

        // Lommel-Seeliger + Hapke regolith photometry (bright limb & opposition surge)
        float mu0 = max(0.0, dot(bumpedN, L));
        float mu  = max(0.08, dot(bumpedN, V));
        float lommelSeeliger = mu0 / (mu0 + mu * 0.62 + 0.001);

        // Opposition surge (backscatter enhancement when Sun & Camera align)
        float cosAlpha = max(0.0, dot(L, V));
        float oppositionSurge = 1.0 + 0.28 * pow(cosAlpha, 3.0);

        // Soft macro terminator + crisp micro-relief shadows near terminator
        float macroNdotL = dot(N, L);
        float termMask = smoothstep(-0.14, 0.12, macroNdotL);
        float directLit = mix(mu0, lommelSeeliger, 0.72) * oppositionSurge;

        // Camera-aligned observer fill light so craters remain crisp & inspectable at all angles
        float cameraFill = max(0.0, dot(bumpedN, V)) * 0.34;

        // Specular/Fresnel mineral glint on crater rims
        vec3 Hvec = normalize(L + V);
        float rimGlint = pow(max(0.0, dot(bumpedN, Hvec)), 18.0) * 0.16 * termMask;
        float limbBright = pow(1.0 - max(0.0, dot(N, V)), 2.2) * 0.22 * termMask;

        vec3 dayColor = baseAlbedo * (0.36 + 1.18 * directLit + cameraFill * 0.45)
                      + vec3(1.0, 0.95, 0.86) * (rimGlint + limbBright);

        // Illuminated nightside inspection level (warm starlight + observer relief fill)
        vec3 nightColor = baseAlbedo * (0.24 + cameraFill * 0.55);

        vec3 finalRgb = mix(nightColor, dayColor, termMask);
        // Subtle gamma/contrast polish so highlights pop without clipping
        finalRgb = pow(clamp(finalRgb, 0.0, 1.0), vec3(0.92));

        gl_FragColor = vec4(finalRgb, 1.0);
      }
    `
  });

  const mercuryMesh = new THREE.Mesh(
    new THREE.SphereGeometry(R_MERCURY_GLOBE, 128, 96),
    mercuryMaterial
  );
  mercuryMesh.name = "MercuryGlobeMesh";
  mercuryMesh.renderOrder = 14;
  mercuryGroup.add(mercuryMesh);

  // 360-segment 3D Heliocentric Elliptical Orbit Ring for Mercury (inclined 7.005 deg, e = 0.20563)
  const ORBIT_SEGMENTS = 360;
  const orbitPositions = new Float32Array((ORBIT_SEGMENTS + 1) * 3);
  const orbitGeo = new THREE.BufferGeometry();
  orbitGeo.setAttribute("position", new THREE.BufferAttribute(orbitPositions, 3));
  const orbitLine = new THREE.Line(
    orbitGeo,
    new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.65,
      depthWrite: false
    })
  );
  orbitLine.name = "MercuryHeliocentricOrbitLine";
  orbitLine.renderOrder = 40;
  mercuryGroup.add(orbitLine);

  let latestTelemetry = null;
  let lastUpdateMs = 0;

  function computeHeliocentricState(utcMs, nuOverrideRad = null, sunBasis = null) {
    const dDays = (utcMs - 946728000000.0) / 86400000.0;
    const el = MERCURY_ORBIT_ELEMENTS;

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

    mercuryMaterial.uniforms.uSunWorldPos.value.copy(sunWorldPos);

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
    const mercuryWorldPos = sunWorldPos.clone().add(liveSt.offsetVec);
    mercuryMesh.position.copy(mercuryWorldPos);

    const rotAngle = ((liveSt.dDays / MERCURY_ORBIT_ELEMENTS.rotPeriodDays) * Math.PI * 2.0) % (Math.PI * 2.0);
    mercuryMesh.rotation.set(MERCURY_ORBIT_ELEMENTS.axialTiltDeg * DEG2RAD, rotAngle, 0);

    const rSunKm = liveSt.rAu * AU_KM;
    const aKm = MERCURY_ORBIT_ELEMENTS.aAu * AU_KM;
    const orbitalSpeedKms = Math.sqrt(GM_SUN_KM3_S2 * (2.0 / rSunKm - 1.0 / aKm));

    const earthToMercScene = mercuryWorldPos.length();
    const distEarthAu = earthToMercScene / DIST_SUN_ORBIT;
    const distEarthKm = distEarthAu * AU_KM;

    const mercToSun = sunWorldPos.clone().sub(mercuryWorldPos).normalize();
    const mercToEarth = mercuryWorldPos.clone().negate().normalize();
    const cosPhase = THREE.MathUtils.clamp(mercToSun.dot(mercToEarth), -1.0, 1.0);
    const illuminatedPct = Math.round(((1.0 + cosPhase) * 0.5) * 100.0);

    const earthToSunDir = sunWorldPos.clone().normalize();
    const earthToMercDir = mercuryWorldPos.clone().normalize();
    const elongationDeg = Math.acos(THREE.MathUtils.clamp(earthToSunDir.dot(earthToMercDir), -1.0, 1.0)) * RAD2DEG;

    latestTelemetry = {
      name: "Mercury",
      worldPos: mercuryWorldPos,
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
      eccentricity: MERCURY_ORBIT_ELEMENTS.e,
      inclinationDeg: MERCURY_ORBIT_ELEMENTS.iDeg,
      periodDays: 87.9691,
      rotPeriodDays: MERCURY_ORBIT_ELEMENTS.rotPeriodDays
    };
    return latestTelemetry;
  }

  function hermographicLatLonToMercuryWorld(lat, lon, radius = R_MERCURY_GLOBE, target = new THREE.Vector3()) {
    const phi = (90.0 - lat) * DEG2RAD;
    const theta = (lon + 180.0) * DEG2RAD;
    const sinPhi = Math.sin(phi);
    target.set(
      -radius * sinPhi * Math.cos(theta),
       radius * Math.cos(phi),
       radius * sinPhi * Math.sin(theta)
    );
    target.applyQuaternion(mercuryMesh.quaternion);
    target.add(mercuryMesh.position);
    return target;
  }

  update(performance.now(), true);

  return {
    mercuryGroup,
    mercuryMesh,
    orbitLine,
    update,
    getLatestMercuryTelemetry: () => latestTelemetry || update(performance.now(), true),
    hermographicLatLonToMercuryWorld
  };
}
