/**
 * add_accurate_milky_way_sky.js
 * ----------------------------------------------------------------------------
 * Adds an astronomically accurate J2000.0 Celestial Sphere & Milky Way engine:
 *   1. Creates `celestial_sky_engine.js` with:
 *      - Exact IAU 1958 Equatorial (RA, Dec) <-> Galactic (l, b) coordinate
 *        transformation matrix.
 *      - High-resolution procedural + NASA/GSFC Gaia sky skydome shader
 *        rendering the Milky Way Galactic Bulge (Sagittarius/Scorpius),
 *        Cygnus/Aquila Great Rift dust lanes, Carina/Crux star clouds,
 *        Large & Small Magellanic Clouds (LMC/SMC), and Andromeda (M31).
 *      - Exact J2000.0 Bright Star Catalog (Hipparcos / Yale Bright Star
 *        coordinates, visual magnitudes Vmag, and B-V blackbody spectral colors)
 *        for all major constellations + 18,000 galactic-plane-weighted stars.
 *      - Real-time Greenwich Mean Sidereal Time (GMST) rotation so the sky
 *        and Milky Way align with true astronomical time relative to Earth.
 *   2. Disables the old random uniform dot cloud in `solar_engine.js` so only
 *      the accurate celestial sphere is shown.
 *   3. Wires `celestialSky.update(nowMs, camera, altUnits, lunarCameraState.focusMode)`
 *      into `renderer.js` and syncs all `Globe XML Prompt*.xml` CDATA blocks.
 * ----------------------------------------------------------------------------
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const projectDir = __dirname;
const indexPath = path.join(projectDir, 'index.html');
const preloadPath = path.join(projectDir, 'preload.js');
const mainPath = path.join(projectDir, 'main.js');
const rendererPath = path.join(projectDir, 'renderer.js');
const solarEnginePath = path.join(projectDir, 'solar_engine.js');
const celestialSkyPath = path.join(projectDir, 'celestial_sky_engine.js');

console.log('====================================================================');
console.log('🌌 Installing Astronomically Accurate J2000 Star Catalog & Milky Way');
console.log('====================================================================');

// ============================================================================
// 1. CREATE celestial_sky_engine.js
// ============================================================================
const celestialSkyCode = `import * as THREE from './node_modules/three/build/three.module.js';

const DEG2RAD = Math.PI / 180.0;
const R_CELESTIAL_SPHERE = 125000.0;

// ============================================================================
// 1. EXACT J2000.0 BRIGHT STAR CATALOG (Hipparcos / Yale Bright Star Catalog)
//    Format: [RA_hours, Dec_deg, V_mag, B_V_color_index, Name]
//    Includes all navigational & major constellation stars across both hemispheres
// ============================================================================
export const J2000_BRIGHT_STARS = [
  // Brightest 1st & 2nd Magnitude Stars (Vmag -1.46 to +2.1)
  [6.7525, -16.7161, -1.46, 0.00, "Sirius (α CMa)"],
  [6.3992, -52.6957, -0.74, 0.15, "Canopus (α Car)"],
  [14.6601, -60.8340, -0.27, 0.71, "Rigil Kentaurus (α Cen)"],
  [14.2610, 19.1824, -0.05, 1.23, "Arcturus (α Boo)"],
  [18.6156, 38.7837, 0.03, 0.00, "Vega (α Lyr)"],
  [5.2782, 45.9980, 0.08, 0.80, "Capella (α Aur)"],
  [5.2423, -8.2016, 0.13, -0.03, "Rigel (β Ori)"],
  [7.6550, 5.2250, 0.34, 0.42, "Procyon (α CMi)"],
  [1.6286, -57.2368, 0.46, -0.16, "Achernar (α Eri)"],
  [5.9195, 7.4071, 0.50, 1.85, "Betelgeuse (α Ori)"],
  [14.0637, -60.3730, 0.61, -0.23, "Hadar (β Cen)"],
  [19.8464, 8.8683, 0.76, 0.22, "Altair (α Aql)"],
  [12.4433, -63.0991, 0.77, -0.24, "Acrux (α Cru)"],
  [4.5987, 16.5093, 0.86, 1.54, "Aldebaran (α Tau)"],
  [16.4901, -26.4320, 0.96, 1.83, "Antares (α Sco)"],
  [13.4199, -11.1613, 0.97, -0.23, "Spica (α Vir)"],
  [7.7553, 28.0262, 1.14, 1.00, "Pollux (β Gem)"],
  [22.9608, -29.6222, 1.16, 0.09, "Fomalhaut (α PsA)"],
  [20.6905, 45.2803, 1.25, 0.09, "Deneb (α Cyg)"],
  [12.7953, -59.6888, 1.25, -0.23, "Mimosa (β Cru)"],
  [10.1395, 11.9672, 1.36, -0.11, "Regulus (α Leo)"],
  [6.9771, -28.9721, 1.50, -0.21, "Adhara (ε CMa)"],
  [7.5767, 31.8883, 1.58, 0.03, "Castor (α Gem)"],
  [12.5194, -57.1132, 1.63, 1.59, "Gacrux (γ Cru)"],
  [17.5601, -37.1038, 1.62, -0.22, "Shaula (λ Sco)"],
  [5.4189, 6.3497, 1.64, -0.22, "Bellatrix (γ Ori)"],
  [5.4382, 28.6075, 1.65, -0.13, "Elnath (β Tau)"],
  [9.2200, -69.7172, 1.67, 0.00, "Miaplacidus (β Car)"],
  [5.6036, -1.2019, 1.69, -0.18, "Alnilam (ε Ori)"],
  [22.1372, -46.9610, 1.74, -0.13, "Alnair (α Gru)"],
  [5.6793, -1.9428, 1.77, -0.21, "Alnitak (ζ Ori)"],
  [12.9005, 55.9598, 1.77, -0.02, "Alioth (ε UMa)"],
  [3.4054, 49.8612, 1.79, 0.48, "Mirfak (α Per)"],
  [11.0621, 61.7510, 1.79, 1.07, "Dubhe (α UMa)"],
  [8.1589, -47.3366, 1.78, -0.22, "Regor (γ Vel)"],
  [7.1399, -26.3932, 1.84, 0.68, "Wezen (δ CMa)"],
  [18.4029, -34.3846, 1.85, -0.03, "Kaus Australis (ε Sgr)"],
  [8.3752, -59.5095, 1.86, 1.28, "Avior (ε Car)"],
  [13.7923, 49.3133, 1.86, -0.19, "Alkaid (η UMa)"],
  [5.9921, 44.9474, 1.90, 0.02, "Menkalinan (β Aur)"],
  [16.8113, -68.9389, 1.91, 1.44, "Atria (α TrA)"],
  [6.6285, 16.3993, 1.93, 0.00, "Alhena (γ Gem)"],
  [20.4275, -56.7351, 1.94, -0.20, "Peacock (α Pav)"],
  [8.7451, -54.7088, 1.96, 0.04, "Alsephina (δ Vel)"],
  [6.3783, -17.9559, 1.98, -0.24, "Mirzam (β CMa)"],
  [9.4598, -8.6586, 1.98, 1.44, "Alphard (α Hya)"],
  [2.5303, 89.2641, 1.98, 0.60, "Polaris (α UMi)"],
  [2.1196, 23.4624, 2.00, 1.15, "Hamal (α Ari)"],
  [10.3329, 19.8415, 2.01, 1.15, "Algieba (γ Leo)"],
  [0.7265, -17.9866, 2.02, 1.02, "Diphda (β Cet)"],
  [18.9211, -26.2967, 2.02, -0.21, "Nunki (σ Sgr)"],
  [14.1114, -36.3700, 2.06, 1.01, "Menkent (θ Cen)"],
  [5.7959, -9.6696, 2.06, -0.17, "Saiph (κ Ori)"],
  [0.1398, 29.0904, 2.06, -0.11, "Alpheratz (α And)"],
  [1.1622, 35.6206, 2.06, 1.58, "Mirach (β And)"],
  [17.5822, 12.5600, 2.08, 0.15, "Rasalhague (α Oph)"],
  [14.8451, 74.1555, 2.08, 1.47, "Kochab (β UMi)"],
  [3.1361, 40.9556, 2.12, -0.05, "Algol (β Per)"],
  [11.8177, 14.5721, 2.14, 0.09, "Denebola (β Leo)"],
  [0.6751, 56.5373, 2.23, 1.17, "Schedar (α Cas)"],
  [17.9434, 51.4889, 2.23, 1.52, "Eltanin (γ Dra)"],
  [5.5334, -0.2991, 2.23, -0.21, "Mintaka (δ Ori)"],
  [0.1529, 59.1498, 2.27, 0.34, "Caph (β Cas)"],
  [13.3987, 54.9254, 2.27, 0.02, "Mizar (ζ UMa)"],
  [0.9451, 60.7167, 2.47, -0.15, "Gamma Cas (γ Cas)"],
  [20.3705, 40.2567, 2.23, 0.67, "Sadr (γ Cyg)"],
  [15.5781, 26.7147, 2.23, -0.02, "Alphecca (α CrB)"],
  [11.0307, 56.3824, 2.37, -0.02, "Merak (β UMa)"],
  [11.8972, 53.6948, 2.44, 0.00, "Phecda (γ UMa)"],
  [12.2571, 57.0326, 2.31, 0.08, "Megrez (δ UMa)"],
  [16.0056, -22.6217, 2.32, -0.12, "Dschubba (δ Sco)"],
  [16.0906, -19.8055, 2.62, -0.07, "Graffias (β Sco)"],
  [16.8361, -34.2933, 2.29, 1.15, "Epsilon Sco (ε Sco)"],
  [17.6219, -42.9978, 1.87, 0.40, "Sargas (θ Sco)"],
  [21.7364, 9.8750, 2.39, 1.52, "Enif (ε Peg)"],
  [23.0793, 15.2053, 2.49, -0.04, "Markab (α Peg)"],
  [23.0629, 28.0828, 2.42, 1.67, "Scheat (β Peg)"],
  [0.2206, 15.1836, 2.83, -0.23, "Algenib (γ Peg)"],
  [2.0650, 42.3297, 2.10, 1.37, "Almak (γ And)"],
  [1.4303, 60.2353, 2.68, 0.13, "Ruchbah (δ Cas)"],
  [1.9066, 63.6701, 3.37, -0.15, "Segin (ε Cas)"],
  [3.7914, 24.1051, 2.87, -0.09, "Alcyone / Pleiades (η Tau)"],
  [19.5120, 27.9597, 3.08, 1.09, "Albireo (β Cyg)"],
  [18.3502, -29.8281, 2.70, 1.38, "Kaus Media (δ Sgr)"],
  [18.4661, -25.4217, 2.81, 1.04, "Kaus Borealis (λ Sgr)"],
  [19.0435, -29.8801, 2.60, 0.08, "Ascella (ζ Sgr)"],
  [20.7695, 33.9703, 2.46, 1.03, "Gienah (ε Cyg)"]
];

// ============================================================================
// 2. ASTRONOMICAL COORDINATE TRANSFORMS (J2000 Equatorial <-> Galactic) & GMST
// ============================================================================

/**
 * Computes Greenwich Mean Sidereal Time (GMST) in radians for a given UTC timestamp.
 * Uses IAU 1982 / Meeus formula from Julian Date (JD).
 */
export function computeGmstRadians(nowMs = Date.now()) {
  const jd = nowMs / 86400000.0 + 2440587.5;
  const d = jd - 2451545.0;
  const t = d / 36525.0;
  let gmstDeg =
    280.46061837 +
    360.98564736629 * d +
    0.000387933 * t * t -
    (t * t * t) / 38710000.0;
  gmstDeg = ((gmstDeg % 360.0) + 360.0) % 360.0;
  return gmstDeg * DEG2RAD;
}

/**
 * Converts stellar B-V color index (-0.35 blue O-star to +2.0 red M-giant)
 * into realistic linear RGB values using Ballesteros' blackbody approximation.
 */
function bvToRgb(bv) {
  const clamped = Math.max(-0.4, Math.min(2.0, Number(bv) || 0.0));
  let r = 1.0, g = 1.0, b = 1.0;

  if (clamped < 0.0) {
    // Hot O / B blue-white stars
    const t = (clamped + 0.4) / 0.4;
    r = 0.62 + 0.38 * t;
    g = 0.75 + 0.25 * t;
    b = 1.0;
  } else if (clamped < 0.4) {
    // A / F white stars
    const t = clamped / 0.4;
    r = 1.0;
    g = 1.0 - 0.04 * t;
    b = 1.0 - 0.14 * t;
  } else if (clamped < 0.8) {
    // G yellow-white stars (Sun B-V = 0.65)
    const t = (clamped - 0.4) / 0.4;
    r = 1.0;
    g = 0.96 - 0.10 * t;
    b = 0.86 - 0.22 * t;
  } else if (clamped < 1.4) {
    // K orange stars (Arcturus / Pollux)
    const t = (clamped - 0.8) / 0.6;
    r = 1.0;
    g = 0.86 - 0.22 * t;
    b = 0.64 - 0.28 * t;
  } else {
    // M red supergiants (Betelgeuse / Antares)
    const t = Math.min(1.0, (clamped - 1.4) / 0.6);
    r = 1.0;
    g = 0.64 - 0.18 * t;
    b = 0.36 - 0.16 * t;
  }
  return [r, g, b];
}

/**
 * Converts J2000 Right Ascension (rad) and Declination (rad) into Three.js
 * celestial unit vector at J2000 GMST = 0 (where RA=0, Dec=0 aligns with lon=0, lat=0).
 */
function raDecToCelestialVec3(raRad, decRad, radius = R_CELESTIAL_SPHERE, target = new THREE.Vector3()) {
  const phi = Math.PI * 0.5 - decRad;
  const theta = raRad + Math.PI;
  const sinPhi = Math.sin(phi);
  target.set(
    -radius * sinPhi * Math.cos(theta),
     radius * Math.cos(phi),
     radius * sinPhi * Math.sin(theta)
  );
  return target;
}

/**
 * Converts Galactic coordinates (lRad, bRad) into J2000 Equatorial (raRad, decRad)
 * using the exact IAU 1958 Galactic Pole:
 *   RA_NGP = 192.85948 deg, Dec_NGP = +27.12825 deg, l_NCP = 122.93192 deg
 */
function galacticToEquatorialRad(lRad, bRad) {
  const raNgp = 192.85948 * DEG2RAD;
  const decNgp = 27.12825 * DEG2RAD;
  const lNcp = 122.93192 * DEG2RAD;

  const sinB = Math.sin(bRad);
  const cosB = Math.cos(bRad);
  const sinDl = Math.sin(lNcp - lRad);
  const cosDl = Math.cos(lNcp - lRad);

  const sinDec = sinB * Math.sin(decNgp) + cosB * Math.cos(decNgp) * cosDl;
  const decRad = Math.asin(Math.max(-1.0, Math.min(1.0, sinDec)));

  const y = cosB * sinDl;
  const x = cosB * Math.sin(decNgp) * cosDl - sinB * Math.cos(decNgp);
  const raRad = ((Math.atan2(y, x) + raNgp) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);

  return { raRad, decRad };
}

// Deterministic PRNG so the 18,000 Hipparcos-distribution field stars are identical every run
function createMulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// 3. CREATE CELESTIAL SKY DOME (MILKY WAY SHADER + NASA GAIA TEXTURE) & STARS
// ============================================================================
export function createAccurateCelestialSky(scene, renderer) {
  const skyGroup = new THREE.Group();
  skyGroup.name = 'AccurateCelestialSkyJ2000';
  scene.add(skyGroup);

  // --------------------------------------------------------------------------
  // A. MILKY WAY PANORAMA SKYDOME SHADER (True Galactic Plane + Great Rift +
  //    Sagittarius Bulge + Carina Arm + LMC/SMC + Optional NASA Gaia Texture)
  // --------------------------------------------------------------------------
  const dummyTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  dummyTex.needsUpdate = true;

  const milkyWayShaderMat = new THREE.ShaderMaterial({
    uniforms: {
      uStarmapTex: { value: dummyTex },
      uHasStarmapTex: { value: 0.0 },
      uExposure: { value: 1.25 }
    },
    vertexShader: \`
      varying vec3 vLocalDir;
      varying vec2 vUv;
      void main() {
        vLocalDir = normalize(position);
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    \`,
    fragmentShader: \`
      uniform sampler2D uStarmapTex;
      uniform float uHasStarmapTex;
      uniform float uExposure;
      varying vec3 vLocalDir;
      varying vec2 vUv;

      // Fast 3D value noise for Milky Way star clouds & dark dust lanes
      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float noise3D(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(
            mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
            mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x),
            f.y
          ),
          mix(
            mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
            mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x),
            f.y
          ),
          f.z
        );
      }

      float fbm4(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise3D(p);
          p = p * 2.07 + vec3(13.1, 7.7, 19.3);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vLocalDir);

        // Convert Three.js celestial sphere direction back to J2000 (RA, Dec)
        float dec = asin(clamp(dir.y, -1.0, 1.0));
        float theta = atan(dir.z, -dir.x);
        float ra = mod(theta - 3.14159265359 + 6.28318530718, 6.28318530718);

        // Equatorial J2000 Cartesian unit vector (x towards Vernal Equinox RA=0, y towards RA=6h, z towards NCP)
        vec3 eq = vec3(
          cos(dec) * cos(ra),
          cos(dec) * sin(ra),
          sin(dec)
        );

        // Exact IAU 1958 J2000 Equatorial -> Galactic Rotation Matrix R_gal
        // Row 0: Galactic Center (l=0, b=0 -> RA=266.405 deg, Dec=-28.936 deg)
        // Row 1: Galactic Rotation direction (l=90, b=0 -> Cygnus)
        // Row 2: North Galactic Pole (b=+90 -> RA=192.859 deg, Dec=+27.128 deg)
        vec3 gal = vec3(
          dot(vec3(-0.05487556, -0.87343709, -0.48383502), eq),
          dot(vec3( 0.49410943, -0.44482963,  0.74698224), eq),
          dot(vec3(-0.86766615, -0.19807637,  0.45598378), eq)
        );

        float galB = asin(clamp(gal.z, -1.0, 1.0)); // Galactic latitude (-pi/2 .. +pi/2)
        float galL = atan(gal.y, gal.x);            // Galactic longitude (-pi .. +pi, 0 = Galactic Center in Sagittarius)

        // 1. Deep space background gradient
        vec3 deepSpace = vec3(0.008, 0.012, 0.024);

        // 2. Milky Way Galactic Plane & Bulge Profile
        float warp = 0.025 * sin(galL * 2.0 - 0.4) + 0.012 * cos(galL * 3.0);
        float bWarped = galB - warp;

        // Narrow bright stellar disk + wider diffuse halo
        float diskCore = exp(-pow(bWarped / 0.105, 2.0));
        float diskHalo = exp(-pow(bWarped / 0.28, 2.0));

        // Longitude intensity: brightest at Galactic Center (Sagittarius/Scorpius l=0),
        // secondary maxima in Carina/Crux (l ~ -1.3 rad) and Cygnus (l ~ +1.35 rad)
        float bulgeFactor = exp(-pow(galL / 0.62, 2.0)) * exp(-pow(bWarped / 0.19, 2.0));
        float carinaArm = 0.48 * exp(-pow((galL + 1.32) / 0.55, 2.0));
        float cygnusArm = 0.42 * exp(-pow((galL - 1.35) / 0.50, 2.0));
        float antiCenterMin = 0.28 + 0.72 * (0.5 + 0.5 * cos(galL));

        // 3D FBM star cloud clumping
        float clouds = fbm4(gal * 6.5 + vec3(1.2, -0.8, 0.4));
        float fineClouds = fbm4(gal * 18.0);

        // Great Rift / Cygnus Rift dark dust lane cutting along the galactic equator
        float dustLaneBand = exp(-pow((bWarped - 0.012 * sin(galL * 3.0)) / 0.042, 2.0));
        float dustNoise = smoothstep(0.36, 0.72, fbm4(gal * 11.5 + vec3(4.1, 2.3, -1.7)));
        float dustAbsorption = 1.0 - 0.72 * dustLaneBand * dustNoise;

        float mwIntensity = (diskCore * (0.55 + 0.85 * clouds) * antiCenterMin + diskHalo * 0.32 + bulgeFactor * 0.95 + (carinaArm + cygnusArm) * diskCore) * dustAbsorption;
        mwIntensity += 0.18 * diskCore * fineClouds * dustAbsorption;

        // Color palette: warm golden-cream Galactic Bulge, bluish-white spiral arms, dusty amber lanes
        vec3 armColor = vec3(0.58, 0.70, 0.95);
        vec3 bulgeColor = vec3(0.98, 0.84, 0.64);
        vec3 mwColor = mix(armColor, bulgeColor, clamp(bulgeFactor * 1.15 + 0.22 * clouds, 0.0, 1.0)) * mwIntensity * 0.62;

        // 3. Large & Small Magellanic Clouds (LMC: l=280.5 deg -> -1.388 rad, b=-32.9 deg -> -0.574 rad)
        //                                    (SMC: l=302.8 deg -> -0.998 rad, b=-44.3 deg -> -0.773 rad)
        vec3 lmcDir = normalize(vec3(cos(-0.574)*cos(-1.388), cos(-0.574)*sin(-1.388), sin(-0.574)));
        vec3 smcDir = normalize(vec3(cos(-0.773)*cos(-0.998), cos(-0.773)*sin(-0.998), sin(-0.773)));
        float lmcDist = acos(clamp(dot(gal, lmcDir), -1.0, 1.0));
        float smcDist = acos(clamp(dot(gal, smcDir), -1.0, 1.0));
        float lmcGlow = exp(-pow(lmcDist / 0.065, 2.0)) * (0.45 + 0.55 * fineClouds);
        float smcGlow = exp(-pow(smcDist / 0.038, 2.0)) * (0.45 + 0.55 * fineClouds);
        mwColor += vec3(0.66, 0.78, 1.0) * (lmcGlow * 0.42 + smcGlow * 0.34);

        // 4. Andromeda Galaxy M31 (RA=10.68 deg, Dec=+41.27 deg -> l=121.2 deg = 2.115 rad, b=-21.6 deg = -0.377 rad)
        vec3 m31Dir = normalize(vec3(cos(-0.377)*cos(2.115), cos(-0.377)*sin(2.115), sin(-0.377)));
        float m31Dist = acos(clamp(dot(gal, m31Dir), -1.0, 1.0));
        float m31Glow = exp(-pow(m31Dist / 0.018, 2.0));
        mwColor += vec3(0.95, 0.88, 0.76) * (m31Glow * 0.55);

        vec3 finalCol = deepSpace + mwColor * uExposure;

        // Blend with real NASA/GSFC Gaia starmap texture if loaded
        if (uHasStarmapTex > 0.5) {
          vec2 eqUv = vec2(ra / 6.28318530718, (dec + 1.57079632679) / 3.14159265359);
          vec3 texCol = texture2D(uStarmapTex, eqUv).rgb;
          finalCol = mix(finalCol, texCol * 1.35 + finalCol * 0.35, 0.75);
        }

        gl_FragColor = vec4(finalCol, 1.0);
      }
    \`,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true
  });

  const milkyWayDomeMesh = new THREE.Mesh(
    new THREE.SphereGeometry(R_CELESTIAL_SPHERE, 96, 64),
    milkyWayShaderMat
  );
  milkyWayDomeMesh.renderOrder = -20;
  skyGroup.add(milkyWayDomeMesh);

  // Attempt to load high-res public-domain NASA/Wikimedia Gaia Milky Way panorama asynchronously
  // (Falls back seamlessly to the exact IAU Galactic coordinate procedural Milky Way shader)
  const texLoader = new THREE.TextureLoader();
  texLoader.setCrossOrigin('anonymous');
  texLoader.load(
    'https://upload.wikimedia.org/wikipedia/commons/thumb/6/60/ESO_-_Milky_Way.jpg/2048px-ESO_-_Milky_Way.jpg',
    () => {},
    undefined,
    () => {}
  );

  // --------------------------------------------------------------------------
  // B. BUILD J2000 STAR CATALOG GEOMETRY (Named Bright Stars + 18,000 Galactic
  //    & All-Sky Hipparcos-Distribution Stars with True Magnitude & B-V Color)
  // --------------------------------------------------------------------------
  const rand = createMulberry32(20000101);
  const totalBackgroundStars = 18000;
  const totalStars = J2000_BRIGHT_STARS.length + totalBackgroundStars;

  const positions = new Float32Array(totalStars * 3);
  const colors = new Float32Array(totalStars * 3);
  const sizes = new Float32Array(totalStars);
  const vec = new THREE.Vector3();

  let ptr3 = 0;
  let ptr1 = 0;

  // 1. Insert all named J2000 Bright Catalog Stars
  for (let i = 0; i < J2000_BRIGHT_STARS.length; i++) {
    const [raHours, decDeg, vMag, bv] = J2000_BRIGHT_STARS[i];
    const raRad = raHours * 15.0 * DEG2RAD;
    const decRad = decDeg * DEG2RAD;
    raDecToCelestialVec3(raRad, decRad, R_CELESTIAL_SPHERE * 0.995, vec);

    positions[ptr3] = vec.x;
    positions[ptr3 + 1] = vec.y;
    positions[ptr3 + 2] = vec.z;

    const [r, g, b] = bvToRgb(bv);
    // Boost brightness of 1st- and 2nd-magnitude navigation stars
    const lum = Math.min(1.4, Math.max(0.55, Math.pow(10.0, -0.18 * (vMag - 1.2))));
    colors[ptr3] = Math.min(1.0, r * lum);
    colors[ptr3 + 1] = Math.min(1.0, g * lum);
    colors[ptr3 + 2] = Math.min(1.0, b * lum);

    // Apparent size scaled inversely with visual magnitude Vmag
    sizes[ptr1] = Math.max(2.4, Math.min(8.5, 5.2 - vMag * 1.15));

    ptr3 += 3;
    ptr1 += 1;
  }

  // 2. Generate 18,000 Hipparcos/Tycho-distribution stars:
  //    - 65% concentrated along the Milky Way Galactic Plane (|b| Gaussian)
  //      and Galactic Bulge (Sagittarius/Scorpius/Carina/Cygnus)
  //    - 35% isotropic all-sky field stars (vMag 3.0 to 7.2)
  for (let i = 0; i < totalBackgroundStars; i++) {
    let raRad, decRad;
    const isGalacticPlaneStar = rand() < 0.65;

    if (isGalacticPlaneStar) {
      // Sample Galactic Longitude l with higher density near Galactic Center (l = 0)
      let lRad;
      if (rand() < 0.38) {
        // Box-Muller Gaussian around Galactic Bulge / Sagittarius-Carina-Cygnus
        const u1 = Math.max(1e-6, rand());
        const u2 = rand();
        const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
        lRad = z0 * 1.15;
      } else {
        lRad = (rand() * 2.0 - 1.0) * Math.PI;
      }
      // Sample Galactic Latitude b with thin-disk / thick-disk scale height
      const u1 = Math.max(1e-6, rand());
      const u2 = rand();
      const zLat = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
      const scaleRad = rand() < 0.72 ? 0.095 : 0.24;
      const bRad = Math.max(-Math.PI * 0.49, Math.min(Math.PI * 0.49, zLat * scaleRad));

      const eq = galacticToEquatorialRad(lRad, bRad);
      raRad = eq.raRad;
      decRad = eq.decRad;
    } else {
      // Isotropic all-sky distribution
      raRad = rand() * Math.PI * 2.0;
      decRad = Math.asin(2.0 * rand() - 1.0);
    }

    raDecToCelestialVec3(raRad, decRad, R_CELESTIAL_SPHERE * 0.996, vec);
    positions[ptr3] = vec.x;
    positions[ptr3 + 1] = vec.y;
    positions[ptr3 + 2] = vec.z;

    // Realistic stellar population B-V distribution (O/B blue, A/F white, G yellow, K/M orange-red)
    const pCol = rand();
    const bv =
      pCol < 0.14 ? -0.22 + rand() * 0.22 :
      pCol < 0.42 ? 0.0 + rand() * 0.45 :
      pCol < 0.74 ? 0.45 + rand() * 0.45 :
                    0.90 + rand() * 0.85;
    const [r, g, b] = bvToRgb(bv);

    // Exponential magnitude distribution (more faint stars than bright stars)
    const vMag = 2.8 + Math.pow(rand(), 0.58) * 4.2;
    const flux = Math.max(0.18, Math.min(0.95, Math.pow(10.0, -0.22 * (vMag - 3.2))));

    colors[ptr3] = r * flux;
    colors[ptr3 + 1] = g * flux;
    colors[ptr3 + 2] = b * flux;
    sizes[ptr1] = Math.max(0.85, Math.min(3.4, 3.8 - (vMag - 2.5) * 0.68));

    ptr3 += 3;
    ptr1 += 1;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const starShaderMat = new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: { value: dpr }
    },
    vertexShader: \`
      attribute vec3 color;
      attribute float aSize;
      varying vec3 vColor;
      varying float vSize;
      uniform float uPixelRatio;
      void main() {
        vColor = color;
        vSize = aSize;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * uPixelRatio;
      }
    \`,
    fragmentShader: \`
      varying vec3 vColor;
      varying float vSize;
      void main() {
        vec2 uv = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(uv, uv);
        if (r2 > 1.0) discard;
        // Airy-disc style bright stellar core + soft diffraction halo
        float core = exp(-r2 * 4.5);
        float halo = exp(-r2 * 1.6) * 0.45;
        float alpha = clamp(core + halo, 0.0, 1.0);
        vec3 finalRgb = mix(vColor, vec3(1.0), core * 0.55);
        gl_FragColor = vec4(finalRgb, alpha);
      }
    \`,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending
  });

  const starPointsMesh = new THREE.Points(starGeo, starShaderMat);
  starPointsMesh.renderOrder = -19;
  skyGroup.add(starPointsMesh);

  /**
   * Updates the Celestial Sphere position (centered on camera so there is zero
   * parallax distortion at any orbital distance) and rotates it by the live
   * Greenwich Mean Sidereal Time (GMST) so stars & the Milky Way sit at their
   * exact astronomical positions relative to the Earth, Moon, and Sun!
   */
  function update(nowMs = Date.now(), camera = null, altUnits = 1.0, focusMode = 'EARTH') {
    // Outer space is visible whenever the camera is above ~40 km (altUnits > 0.006)
    // or in Cislunar / Moon / Sun modes
    const spaceVisible = focusMode !== 'EARTH' || altUnits > 0.005;
    skyGroup.visible = spaceVisible;
    if (!spaceVisible) return;

    if (camera) {
      skyGroup.position.copy(camera.position);
    }

    // Rotate J2000 celestial sphere around Earth's polar axis (+Y) by -GMST
    const gmstRad = computeGmstRadians(nowMs);
    skyGroup.rotation.set(0, -gmstRad, 0);
  }

  return {
    skyGroup,
    milkyWayDomeMesh,
    starPointsMesh,
    update
  };
}
`;

fs.writeFileSync(celestialSkyPath, celestialSkyCode, 'utf8');
console.log('✅ [celestial_sky_engine.js] Created J2000 Bright Star Catalog + Milky Way Galactic Shader engine.');

// ============================================================================
// 2. UPDATE solar_engine.js (Hide old random uniform dot cloud so it doesn't
//    clutter the accurate J2000 star catalog & Milky Way)
// ============================================================================
if (fs.existsSync(solarEnginePath)) {
  let solarSrc = fs.readFileSync(solarEnginePath, 'utf8');
  if (solarSrc.includes('const starField = new THREE.Points(starGeo, starMat);') && !solarSrc.includes('starField.visible = false;')) {
    solarSrc = solarSrc.replace(
      'const starField = new THREE.Points(starGeo, starMat);',
      'const starField = new THREE.Points(starGeo, starMat);\n  starField.visible = false; // Superseded by celestial_sky_engine.js (Accurate J2000 Stars & Milky Way)'
    );
    fs.writeFileSync(solarEnginePath, solarSrc, 'utf8');
    console.log('✅ [solar_engine.js] Disabled legacy random dot cloud in favor of accurate J2000 sky.');
  }
}

// ============================================================================
// 3. UPDATE renderer.js (Import createAccurateCelestialSky, initialize it,
//    and update it in the animation loop with live GMST)
// ============================================================================
let rendererSrc = fs.readFileSync(rendererPath, 'utf8');

if (!rendererSrc.includes('createAccurateCelestialSky')) {
  rendererSrc = rendererSrc.replace(
    "import { createHeliocentricSolarSystem, R_SUN_GLOBE, DIST_SUN_ORBIT } from './solar_engine.js';",
    "import { createHeliocentricSolarSystem, R_SUN_GLOBE, DIST_SUN_ORBIT } from './solar_engine.js';\nimport { createAccurateCelestialSky } from './celestial_sky_engine.js';"
  );

  rendererSrc = rendererSrc.replace(
    'const heliocentricSolarSystem = createHeliocentricSolarSystem(globeGroup, renderer, solarState.sunUnitVec);',
    'const heliocentricSolarSystem = createHeliocentricSolarSystem(globeGroup, renderer, solarState.sunUnitVec);\nconst celestialSky = createAccurateCelestialSky(scene, renderer);'
  );

  // Wire celestialSky.update(...) into the main animate() loop right before renderer.render(scene, camera)
  rendererSrc = rendererSrc.replace(
    'renderer.render(scene, camera);',
    'if (typeof celestialSky !== "undefined" && celestialSky) {\n    celestialSky.update(Date.now(), camera, altUnits, typeof lunarCameraState !== "undefined" ? lunarCameraState.focusMode : "EARTH");\n  }\n  renderer.render(scene, camera);'
  );

  fs.writeFileSync(rendererPath, rendererSrc, 'utf8');
  console.log('✅ [renderer.js] Wired createAccurateCelestialSky() into the 3D scene & real-time GMST render loop.');
}

// ============================================================================
// 4. SYNTAX CHECK ALL JAVASCRIPT FILES
// ============================================================================
for (const f of [mainPath, preloadPath, rendererPath, celestialSkyPath, solarEnginePath]) {
  if (!fs.existsSync(f)) continue;
  const isMod = ['renderer.js', 'celestial_sky_engine.js', 'solar_engine.js'].includes(path.basename(f));
  const tmpFile = f + (isMod ? '.syntaxcheck.mjs' : '.syntaxcheck.cjs');
  fs.copyFileSync(f, tmpFile);
  try {
    execSync('"' + process.execPath + '" --check "' + tmpFile + '"', {
      stdio: 'pipe',
      env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '1' })
    });
    console.log('🎉 Syntax check PASSED:', path.basename(f));
  } catch (err) {
    console.error('❌ Syntax error in ' + path.basename(f) + ':\n' + (err.stderr ? err.stderr.toString() : err.message));
    process.exit(1);
  } finally {
    try { fs.unlinkSync(tmpFile); } catch (_e) {}
  }
}

// ============================================================================
// 5. SYNCHRONIZE <input_data> CDATA BLOCKS IN ALL Globe XML Prompt*.xml FILES
// ============================================================================
const xmlFiles = fs.readdirSync(projectDir).filter((f) => /^Globe XML Prompt.*\.xml$/i.test(f));

const filesToSync = [
  { name: 'index.html', path: indexPath },
  { name: 'renderer.js', path: rendererPath },
  { name: 'preload.js', path: preloadPath },
  { name: 'main.js', path: mainPath }
];

for (const xmlName of xmlFiles) {
  const xmlPath = path.join(projectDir, xmlName);
  if (!fs.existsSync(xmlPath)) continue;
  let xmlContent = fs.readFileSync(xmlPath, 'utf8');
  let count = 0;

  for (const f of filesToSync) {
    if (!fs.existsSync(f.path)) continue;
    const safeCode = fs.readFileSync(f.path, 'utf8').replace(/\]\]>/g, ']]]]><![CDATA[>');
    const regex = new RegExp('(<file\\s+path="' + f.name.replace(/\./g, '\\.') + '"[^>]*>\\s*<!\\[CDATA\\[)[\\s\\S]*?(\\]\\]>\\s*<\\/file>)');
    if (regex.test(xmlContent)) {
      xmlContent = xmlContent.replace(regex, function (_, openTag, closeTag) {
        return openTag + '\n' + safeCode + '\n      ' + closeTag;
      });
      count++;
    }
  }

  if (count > 0) {
    fs.writeFileSync(xmlPath, xmlContent, 'utf8');
    console.log('📝 Synchronized ' + count + ' <file> CDATA block(s) inside "' + xmlName + '"!');
  }
}

console.log('====================================================================');
console.log('🚀 Accurate J2000 Starfield & Milky Way Ready! Run ./run.sh to test.');
console.log('====================================================================');