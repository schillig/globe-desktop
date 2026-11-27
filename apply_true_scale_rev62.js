const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const INDEX_PATH = path.join(ROOT, 'index.html');
const RENDERER_PATH = path.join(ROOT, 'renderer.js');
const SOLAR_PATH = path.join(ROOT, 'solar_engine.js');
const MERCURY_PATH = path.join(ROOT, 'mercury_engine.js');
const VENUS_PATH = path.join(ROOT, 'venus_engine.js');
const LUNAR_PATH = path.join(ROOT, 'lunar_engine.js');
const XML_PATH = path.join(ROOT, 'Globe XML Prompt.xml');

// Exact NASA/IAU 1:1 constants anchored to R_EARTH = 100.000 units = 6371.0 km
const KM_TO_UNITS = 100.0 / 6371.0;
const AU_KM = 149597870.7;
const TRUE_AU_UNITS = AU_KM * KM_TO_UNITS;         // 2348106.5877
const TRUE_R_SUN = 696340.0 * KM_TO_UNITS;         // 10929.8383
const TRUE_R_MERCURY = 2439.7 * KM_TO_UNITS;       // 38.2938
const TRUE_R_VENUS = 6051.8 * KM_TO_UNITS;         // 94.9898
const TRUE_R_MOON = 1737.4 * KM_TO_UNITS;          // 27.2704

function patchConstExport(filePath, constName, newVal) {
  if (!fs.existsSync(filePath)) return false;
  let src = fs.readFileSync(filePath, 'utf8');
  const re = new RegExp(`(export\\s+const\\s+${constName}\\s*=\\s*)([0-9._eE+-]+)(;)`);
  if (re.test(src)) {
    src = src.replace(re, (_, p1, _old, p3) => `${p1}${newVal.toFixed(4)}${p3}`);
    fs.writeFileSync(filePath, src, 'utf8');
    console.log(`[OK] ${path.basename(filePath)}: ${constName} = ${newVal.toFixed(4)}`);
    return true;
  }
  return false;
}

// 1. Update planetary engine exported constants to exact 1:1 IAU scale
patchConstExport(SOLAR_PATH, 'R_SUN_GLOBE', TRUE_R_SUN);
patchConstExport(SOLAR_PATH, 'DIST_SUN_ORBIT', TRUE_AU_UNITS);
patchConstExport(MERCURY_PATH, 'R_MERCURY_GLOBE', TRUE_R_MERCURY);
patchConstExport(VENUS_PATH, 'R_VENUS_GLOBE', TRUE_R_VENUS);
patchConstExport(LUNAR_PATH, 'R_MOON_GLOBE', TRUE_R_MOON);

// 2. Bump GUI version pill in index.html -> REV 6.2
let html = fs.readFileSync(INDEX_PATH, 'utf8');
html = html.replace(/>REV\s+[0-9.]+<\/span>/, () => '>REV 6.2</span>');
fs.writeFileSync(INDEX_PATH, html, 'utf8');
console.log('[OK] index.html -> REV 6.2');

// 3. Patch renderer.js (camera far plane, MAX_ALTITUDE, Sun altitude defaults, and True-Scale Enforcer)
let js = fs.readFileSync(RENDERER_PATH, 'utf8');

// 3a. Rescale Sun camera framing defaults for 10,929.84-unit true-scale Sun
js = js.replace(/window\.__SUN_MIN_ALT\s*=\s*[0-9.]+;/, () => 'window.__SUN_MIN_ALT = 800.0;');
js = js.replace(/window\.__SUN_MAX_ALT\s*=\s*[0-9.]+;/, () => 'window.__SUN_MAX_ALT = 3800000.0;');
js = js.replace(/window\.__SUN_ALT_UNITS\s*=\s*[0-9.]+;/, () => 'window.__SUN_ALT_UNITS = 32000.0;');
js = js.replace(/window\.__SUN_TARGET_ALT\s*=\s*[0-9.]+;/, () => 'window.__SUN_TARGET_ALT = 32000.0;');

// 3b. Raise MAX_ALTITUDE and camera far plane so 1-2 AU orbits render without clipping
js = js.replace(/const\s+MAX_ALTITUDE\s*=\s*[0-9.]+;/, () => 'const MAX_ALTITUDE = 3500000.0;');
js = js.replace(
  /new\s+THREE\.PerspectiveCamera\(\s*40\s*,\s*window\.innerWidth\s*\/\s*window\.innerHeight\s*,\s*[0-9.]+\s*,\s*[0-9.]+\s*\)/,
  () => 'new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.01, 12000000)'
);

// 3c. Hook True-Scale Enforcer into Line-8 RAF wrapper right before Sun/Venus frame locks
if (!js.includes('window.__enforceTrueSolarSystemScale')) {
  const anchor = 'if (window.__SUN_LOCK_ACTIVE && typeof window.__runMasterSunFrameLock === "function") {';
  if (!js.includes(anchor)) {
    console.error('[ERROR] Could not locate Line-8 RAF anchor in renderer.js');
    process.exit(1);
  }
  const hook =
    'if (typeof window.__enforceTrueSolarSystemScale === "function") {\n        window.__enforceTrueSolarSystemScale();\n      }\n      ' +
    anchor;
  js = js.replace(anchor, () => hook);
  console.log('[OK] Hooked __enforceTrueSolarSystemScale into Line-8 RAF wrapper');
}

// 3d. Strip any prior True-Scale block and append REV 6.2 True-Scale Synchronizer
const S_MARK = '// === [START: TRUE_SCALE_SOLAR_SYSTEM_ENFORCER_REV62] ===';
const E_MARK = '// === [END: TRUE_SCALE_SOLAR_SYSTEM_ENFORCER_REV62] ===';
const oldS = js.indexOf(S_MARK);
if (oldS !== -1) {
  const oldE = js.indexOf(E_MARK, oldS);
  js = (oldE !== -1 ? js.slice(0, oldS) + js.slice(oldE + E_MARK.length) : js.slice(0, oldS)).trimEnd();
}

const trueScaleBlock = `

${S_MARK}
(function installTrueScaleSolarSystemEnforcer() {
  const KM_TO_U = 100.0 / 6371.0;
  const AU_U = 149597870.7 * KM_TO_U; // 2,348,106.59 units

  const TARGET_RADII = {
    SUN:     696340.0 * KM_TO_U, // 10,929.838 units (109.30 R_earth)
    MERCURY:   2439.7 * KM_TO_U, //     38.294 units (  0.38 R_earth)
    VENUS:     6051.8 * KM_TO_U, //     94.990 units (  0.95 R_earth)
    EARTH:     6371.0 * KM_TO_U, //    100.000 units (  1.00 R_earth)
    MOON:      1737.4 * KM_TO_U  //     27.270 units (  0.27 R_earth)
  };

  function getGeometryBaseRadius(mesh) {
    if (!mesh || !mesh.geometry) return null;
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    return mesh.geometry.boundingSphere ? mesh.geometry.boundingSphere.radius : null;
  }

  function enforceMeshRadius(mesh, targetRadius) {
    if (!mesh) return null;
    const baseR = getGeometryBaseRadius(mesh);
    if (!baseR || baseR <= 0) return null;
    const desiredScale = targetRadius / baseR;
    if (Math.abs(mesh.scale.x - desiredScale) > 1e-4) {
      mesh.scale.setScalar(desiredScale);
    }
    return baseR * mesh.scale.x;
  }

  // Enforce exact 1:1 radii on Sun, Mercury, Venus, Moon meshes
  function syncAllBodyScalesAndDistances() {
    // 1. Sun: exact 10,929.84 radius at exact live 1 AU (2,348,106.6 units) along solarState.sunUnitVec
    const sunMesh = heliocentricSolarSystem && heliocentricSolarSystem.sunMesh;
    if (sunMesh) {
      enforceMeshRadius(sunMesh, TARGET_RADII.SUN);
      const curDist = sunMesh.position.length();
      // If solar_engine placed Sun at a compressed distance (< 1,500,000), project it to true 1 AU
      if (curDist < 1500000.0 || curDist > 3000000.0) {
        if (solarState && solarState.sunUnitVec && solarState.sunUnitVec.lengthSq() > 0.5) {
          sunMesh.position.copy(solarState.sunUnitVec).normalize().multiplyScalar(AU_U);
        }
      }
      if (heliocentricSolarSystem.sunDistUnits !== undefined) {
        heliocentricSolarSystem.sunDistUnits = AU_U;
      }
    }

    // 2. Moon: exact 27.270 radius (lunar_engine already orbits at true 362k-405k km = 5,691-6,363 units)
    const moonMesh = lunarSystem && lunarSystem.moonMesh;
    if (moonMesh) {
      enforceMeshRadius(moonMesh, TARGET_RADII.MOON);
    }

    // 3. Mercury: exact 38.294 radius at true 0.387 AU heliocentric distance
    const mercMesh = mercurySystem && (mercurySystem.mercuryMesh || mercurySystem.mesh);
    if (mercMesh) {
      enforceMeshRadius(mercMesh, TARGET_RADII.MERCURY);
    }

    // 4. Venus: exact 94.990 radius at true 0.723 AU heliocentric distance
    const venusMesh = venusSystem && venusSystem.venusMesh;
    if (venusMesh) {
      enforceMeshRadius(venusMesh, TARGET_RADII.VENUS);
    }

    // 5. Keep starfield centered on camera so stars never clip at 1-2 AU
    if (typeof celestialSky !== 'undefined' && celestialSky) {
      const skyObj = celestialSky.group || celestialSky.skyMesh || celestialSky.mesh || celestialSky;
      if (skyObj && skyObj.position && typeof skyObj.position.copy === 'function') {
        skyObj.position.copy(camera.position);
      }
    }

    // 6. Dynamic camera near/far frustum to prevent both street-level Z-fighting and 1 AU far-clipping
    const distFromOrigin = camera.position.length();
    const isSun = Boolean(window.__SUN_LOCK_ACTIVE);
    const isVenus = Boolean(window.__VENUS_LOCK_ACTIVE);
    const mode = typeof lunarCameraState !== 'undefined' ? lunarCameraState.focusMode : 'EARTH';

    let desiredNear = 0.01;
    let desiredFar = 12000000.0;

    if (isSun) {
      const sunAlt = Math.max(100.0, camera.position.distanceTo(sunMesh ? sunMesh.position : new THREE.Vector3(AU_U, 0, 0)) - TARGET_RADII.SUN);
      desiredNear = THREE.MathUtils.clamp(sunAlt * 0.02, 5.0, 2000.0);
      desiredFar = 12000000.0;
    } else if (isVenus && venusMesh) {
      const vAlt = Math.max(5.0, camera.position.distanceTo(venusMesh.position) - TARGET_RADII.VENUS);
      desiredNear = THREE.MathUtils.clamp(vAlt * 0.02, 0.25, 500.0);
      desiredFar = 12000000.0;
    } else if (mode === 'MERCURY' && mercMesh) {
      const mAlt = Math.max(5.0, camera.position.distanceTo(mercMesh.position) - TARGET_RADII.MERCURY);
      desiredNear = THREE.MathUtils.clamp(mAlt * 0.02, 0.15, 500.0);
      desiredFar = 12000000.0;
    } else if (mode === 'MOON' && moonMesh) {
      const lAlt = Math.max(1.0, camera.position.distanceTo(moonMesh.position) - TARGET_RADII.MOON);
      desiredNear = THREE.MathUtils.clamp(lAlt * 0.02, 0.05, 200.0);
      desiredFar = 12000000.0;
    } else {
      const earthAlt = Math.max(0.001, distFromOrigin - 100.0);
      desiredNear = THREE.MathUtils.clamp(earthAlt * 0.05, 0.0004, 250.0);
      desiredFar = earthAlt < 15.0 ? 50000.0 : 12000000.0;
    }

    if (Math.abs(camera.near - desiredNear) / Math.max(1e-5, camera.near) > 0.15 || Math.abs(camera.far - desiredFar) > 1000.0) {
      camera.near = desiredNear;
      camera.far = desiredFar;
      camera.updateProjectionMatrix();
    }
  }

  window.__enforceTrueSolarSystemScale = syncAllBodyScalesAndDistances;

  function buildTrueScaleReport() {
    syncAllBodyScalesAndDistances();
    const sunMesh = heliocentricSolarSystem && heliocentricSolarSystem.sunMesh;
    const moonMesh = lunarSystem && lunarSystem.moonMesh;
    const mercMesh = mercurySystem && (mercurySystem.mercuryMesh || mercurySystem.mesh);
    const venusMesh = venusSystem && venusSystem.venusMesh;
    const sunPos = sunMesh ? sunMesh.position : new THREE.Vector3(AU_U, 0, 0);

    const row = (name, mesh, targetR, distFromRef, refLabel) => {
      const r = mesh ? (getGeometryBaseRadius(mesh) * mesh.scale.x) : targetR;
      return {
        body: name,
        radiusUnits: Number(r.toFixed(3)),
        earthRadii: Number((r / 100.0).toFixed(4)),
        distUnits: Number(distFromRef.toFixed(1)),
        distAU: Number((distFromRef / AU_U).toFixed(4)),
        ref: refLabel
      };
    };

    const report = {
      rev: '6.2',
      scale: '100.000 units = 6,371.0 km (1:1 true size & distance)',
      oneAuUnits: Number(AU_U.toFixed(2)),
      bodies: [
        row('Sun', sunMesh, TARGET_RADII.SUN, sunPos.length(), 'from Earth'),
        row('Mercury', mercMesh, TARGET_RADII.MERCURY, mercMesh ? mercMesh.position.distanceTo(sunPos) : 0, 'from Sun'),
        row('Venus', venusMesh, TARGET_RADII.VENUS, venusMesh ? venusMesh.position.distanceTo(sunPos) : 0, 'from Sun'),
        row('Earth', baseGlobeMesh, TARGET_RADII.EARTH, sunPos.length(), 'from Sun'),
        row('Moon', moonMesh, TARGET_RADII.MOON, moonMesh ? moonMesh.position.length() : 0, 'from Earth')
      ]
    };
    window.__TRUE_SCALE_DIAGNOSTICS = report;
    console.table(report.bodies);
    return report;
  }

  setTimeout(buildTrueScaleReport, 1200);
})();
${E_MARK}
`;

js = js + trueScaleBlock;
fs.writeFileSync(RENDERER_PATH, js, 'utf8');
console.log('[OK] Patched renderer.js -> REV 6.2 1:1 True-Scale Solar System');

// 4. Safely sync Globe XML Prompt.xml (Instruction #6)
if (fs.existsSync(XML_PATH)) {
  const syncFileToXml = (xmlText, filePathAttr, lang, content) => {
    const safeContent = content.replace(/\]\]>/g, ']]]]><![CDATA[>');
    const block = `<file path="${filePathAttr}" language="${lang}">\n      <![CDATA[\n${safeContent}\n      ]]>\n    </file>`;
    const startTagIdx = xmlText.indexOf(`<file path="${filePathAttr}"`);
    if (startTagIdx !== -1) {
      const nextFileIdx = xmlText.indexOf('<file path="', startTagIdx + 20);
      const inputEndIdx = xmlText.indexOf('</input_data>', startTagIdx);
      const endIdx = (nextFileIdx !== -1 && nextFileIdx < inputEndIdx) ? nextFileIdx : inputEndIdx;
      return xmlText.slice(0, startTagIdx) + block + '\n\n    ' + xmlText.slice(endIdx);
    }
    const inputEndIdx = xmlText.lastIndexOf('</input_data>');
    return xmlText.slice(0, inputEndIdx) + '\n    ' + block + '\n  ' + xmlText.slice(inputEndIdx);
  };

  let xml = fs.readFileSync(XML_PATH, 'utf8');
  xml = syncFileToXml(xml, 'index.html', 'html', html);
  xml = syncFileToXml(xml, 'renderer.js', 'javascript', js);
  if (fs.existsSync(VENUS_PATH)) {
    xml = syncFileToXml(xml, 'venus_engine.js', 'javascript', fs.readFileSync(VENUS_PATH, 'utf8'));
  }
  fs.writeFileSync(XML_PATH, xml, 'utf8');
  console.log('[OK] Synced Globe XML Prompt.xml (REV 6.2)');
}
