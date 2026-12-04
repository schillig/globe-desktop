/**
 * @file solar/ephemeris.js
 * @module SolarEphemerisSolver
 * @description
 * Double-Precision (`Float64`) Heliocentric Keplerian & Interstellar Trajectory Solver.
 *
 * Responsibilities:
 * 1. Solves Kepler's Equation (`M = E - e sin E`) via 18-step damped Newton-Raphson (`solveKepler`),
 *    converging to `< 1e-11 rad` even for extreme eccentricities (Halley `e = 0.967`, Sedna `e = 0.85`).
 * 2. Transforms perifocal orbital coordinates into the Three.js Y-up Ecliptic J2000 frame
 *    (`+X` = Vernal Equinox, `+Y` = North Ecliptic Pole, `-Z` = `+90°` ecliptic longitude).
 */
import { AU_KM, SOLAR_CATALOG, CATALOG_BY_ID } from './catalog.js';
console.info('[SOLAR EPHEMERIS] Float64 J2000 Newton-Raphson Keplerian ephemeris solver loaded.');

const DEG2RAD = Math.PI / 180.0;
const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
const MS_PER_DAY = 86400000.0;
const DAYS_PER_CENTURY = 36525.0;
const DAYS_PER_YEAR = 365.25;

// Robust Newton-Raphson solver for Kepler's Equation M = E - e*sin(E)
// Converges smoothly even for Halley (e=0.967) and Sedna (e=0.85)
export function solveKepler(Mrad, e) {
  const M = ((Mrad + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  let E = e < 0.8 ? M + e * Math.sin(M) : (M >= 0 ? Math.PI * 0.8 : -Math.PI * 0.8);
  for (let k = 0; k < 18; k++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1.0 - e * Math.cos(E);
    const dE = f / Math.max(1e-7, fp);
    E -= dE;
    if (Math.abs(dE) < 1e-11) break;
  }
  return E;
}

// Converts perifocal orbital plane coordinates to Three.js Y-up Ecliptic frame
// (+X = Vernal Equinox, +Y = North Ecliptic Pole, -Z = +90 deg ecliptic longitude -> CCW prograde!)
export function elementsToHelioAu(a, e, iDeg, nodeDeg, argPeriDeg, Mrad) {
  const E = solveKepler(Mrad, e);
  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const xOrb = a * (cosE - e);
  const yOrb = a * Math.sqrt(Math.max(0.0, 1.0 - e * e)) * sinE;

  const inc = iDeg * DEG2RAD;
  const om = nodeDeg * DEG2RAD;
  const w = argPeriDeg * DEG2RAD;

  const cO = Math.cos(om), sO = Math.sin(om);
  const cI = Math.cos(inc), sI = Math.sin(inc);
  const cW = Math.cos(w), sW = Math.sin(w);

  const px = cO * cW - sO * sW * cI;
  const py = sO * cW + cO * sW * cI;
  const pz = sW * sI;

  const qx = -cO * sW - sO * cW * cI;
  const qy = -sO * sW + cO * cW * cI;
  const qz = cW * sI;

  const xEcl = px * xOrb + qx * yOrb;
  const yEcl = py * xOrb + qy * yOrb;
  const zEcl = pz * xOrb + qz * yOrb;

  return { x: xEcl, y: zEcl, z: -yEcl };
}

export function computeBodyOrbitPointsAu(body, segments = 256) {
  if (!body.orbit) return null;
  const o = body.orbit;
  const wDeg = o.w !== undefined ? o.w : (o.wBar - o.node);
  const pts = new Float32Array((segments + 1) * 3);
  for (let s = 0; s <= segments; s++) {
    // Sample uniformly in Eccentric Anomaly so high-e orbits (Halley/Sedna) stay smooth at perihelion & aphelion
    const E = (s / segments) * Math.PI * 2.0;
    const M = E - o.e * Math.sin(E);
    const p = elementsToHelioAu(o.a, o.e, o.i, o.node, wDeg, M);
    pts[s * 3] = p.x;
    pts[s * 3 + 1] = p.y;
    pts[s * 3 + 2] = p.z;
  }
  return pts;
}

export function computeMoonOrbitPointsMm(body, parentTiltDeg = 0, segments = 128) {
  if (!body.moonOrbit) return null;
  const mo = body.moonOrbit;
  const tiltRad = mo.ecliptic ? 0 : (parentTiltDeg * DEG2RAD);
  const cT = Math.cos(tiltRad), sT = Math.sin(tiltRad);
  const pts = new Float32Array((segments + 1) * 3);
  for (let s = 0; s <= segments; s++) {
    const E = (s / segments) * Math.PI * 2.0;
    const M = E - mo.e * Math.sin(E);
    const p = elementsToHelioAu(mo.aKm / 1000.0, mo.e, mo.i, mo.node, mo.argPeri, M);
    // Tilt local orbital plane by parent planet's obliquity around X axis
    const ty = p.y * cT - p.z * sT;
    const tz = p.y * sT + p.z * cT;
    pts[s * 3] = p.x;
    pts[s * 3 + 1] = ty;
    pts[s * 3 + 2] = tz;
  }
  return pts;
}

export function probePositionAuAtYear(probe, decYear) {
  const rAu = Math.max(1.0, probe.r0Au + probe.vAuPerYr * (decYear - probe.epochYear));
  const lon = probe.eclLonDeg * DEG2RAD;
  const lat = probe.eclLatDeg * DEG2RAD;
  const cosLat = Math.cos(lat);
  const xEcl = rAu * cosLat * Math.cos(lon);
  const yEcl = rAu * cosLat * Math.sin(lon);
  const zEcl = rAu * Math.sin(lat);
  return { x: xEcl, y: zEcl, z: -yEcl, rAu };
}

export function computeAllPositionsKm(utcMs) {
  const daysSinceJ2000 = (utcMs - J2000_MS) / MS_PER_DAY;
  const T = daysSinceJ2000 / DAYS_PER_CENTURY;
  const yrsSinceJ2000 = daysSinceJ2000 / DAYS_PER_YEAR;
  const decYear = 2000.0 + yrsSinceJ2000;

  const stateMap = new Map();

  // 1. Sun at exact heliocentric (0,0,0)
  stateMap.set('sun', {
    xKm: 0, yKm: 0, zKm: 0, rAu: 0, speedKms: 0, earthDistAu: 1.0, earthDistKm: AU_KM
  });

  // 2. Heliocentric bodies (planets, KBOs, asteroids, comets, probes)
  for (const b of SOLAR_CATALOG) {
    if (b.id === 'sun' || b.parent !== 'sun') continue;

    if (b.probe) {
      const p = probePositionAuAtYear(b.probe, decYear);
      const speedKms = (b.probe.vAuPerYr * AU_KM) / (DAYS_PER_YEAR * 86400.0);
      stateMap.set(b.id, {
        xKm: p.x * AU_KM,
        yKm: p.y * AU_KM,
        zKm: p.z * AU_KM,
        rAu: p.rAu,
        speedKms,
        earthDistAu: 0,
        earthDistKm: 0
      });
    } else if (b.orbit) {
      const o = b.orbit;
      let Mdeg, wDeg;
      if (o.L0 !== undefined) {
        const L = o.L0 + o.LRate * T;
        Mdeg = L - o.wBar;
        wDeg = o.wBar - o.node;
      } else {
        Mdeg = (o.M0 || 0) + (360.0 / o.periodYr) * yrsSinceJ2000;
        wDeg = o.w || 0;
      }
      const pAu = elementsToHelioAu(o.a, o.e, o.i, o.node, wDeg, Mdeg * DEG2RAD);
      const rAu = Math.hypot(pAu.x, pAu.y, pAu.z);
      // Vis-viva orbital speed in km/s (mu_sun = 1.3271244e11 km^3/s^2)
      const speedKms = Math.sqrt(Math.max(0.01, 1.3271244e11 * (2.0 / (rAu * AU_KM) - 1.0 / (o.a * AU_KM))));
      stateMap.set(b.id, {
        xKm: pAu.x * AU_KM,
        yKm: pAu.y * AU_KM,
        zKm: pAu.z * AU_KM,
        rAu,
        speedKms,
        earthDistAu: 0,
        earthDistKm: 0
      });
    }
  }

  // 3. Moons (planetocentric + parent heliocentric position)
  for (const b of SOLAR_CATALOG) {
    if (!b.moonOrbit) continue;
    const parentSt = stateMap.get(b.parent);
    const parentBody = CATALOG_BY_ID.get(b.parent);
    if (!parentSt || !parentBody) continue;

    const mo = b.moonOrbit;
    const Mdeg = (mo.M0 || 0) + (360.0 / mo.periodDays) * daysSinceJ2000;
    const localKm = elementsToHelioAu(mo.aKm, mo.e, mo.i, mo.node, mo.argPeri, Mdeg * DEG2RAD);

    const tiltRad = mo.ecliptic ? 0 : ((parentBody.tiltDeg || 0) * DEG2RAD);
    const cT = Math.cos(tiltRad), sT = Math.sin(tiltRad);
    const ty = localKm.y * cT - localKm.z * sT;
    const tz = localKm.y * sT + localKm.z * cT;

    const xKm = parentSt.xKm + localKm.x;
    const yKm = parentSt.yKm + ty;
    const zKm = parentSt.zKm + tz;
    const rAu = Math.hypot(xKm, yKm, zKm) / AU_KM;
    const localDistKm = Math.hypot(localKm.x, ty, tz);
    const speedKms = (2.0 * Math.PI * mo.aKm) / (mo.periodDays * 86400.0);

    stateMap.set(b.id, {
      xKm, yKm, zKm, rAu,
      speedKms,
      parentDistKm: localDistKm,
      earthDistAu: 0,
      earthDistKm: 0
    });
  }

  // 4. Fill Earth distances & light-time for all bodies
  const earthSt = stateMap.get('earth');
  if (earthSt) {
    for (const [id, st] of stateMap.entries()) {
      const dx = st.xKm - earthSt.xKm;
      const dy = st.yKm - earthSt.yKm;
      const dz = st.zKm - earthSt.zKm;
      st.earthDistKm = Math.hypot(dx, dy, dz);
      st.earthDistAu = st.earthDistKm / AU_KM;
      st.lightSec = st.earthDistKm / 299792.458;
    }
  }

  return { stateMap, decYear };
}
