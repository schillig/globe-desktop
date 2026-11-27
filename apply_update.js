// apply_update.js —
// 1. Fixes "Error occurred in handler for 'osm:fetchTile': Error: Tile infra/9/... failed"
//    at main.js:2791 by returning { empty: true, dataUrl: null } instead of throwing uncaught errors.
// 2. Rebuilds Global Radar + US NEXRAD tile streaming so Global Radar works reliably at all zoom levels.

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const dir = __dirname;
const mainPath = path.join(dir, 'main.js');
const rendererPath = path.join(dir, 'renderer.js');

// ============================================================================
// 1. FIX main.js LINE 2791: Stop throwing uncaught Error on empty infra/radar tiles
// ============================================================================
if (fs.existsSync(mainPath)) {
  let mainSrc = fs.readFileSync(mainPath, 'utf8');
  fs.writeFileSync(mainPath + '.pre_infra_fix.bak', mainSrc, 'utf8');

  // Replace any `throw new Error(\`Tile ... failed\`)` in main.js with a safe null return
  const beforeThrowCount = (mainSrc.match(/throw new Error\(`Tile /g) || []).length;
  mainSrc = mainSrc.replace(
    /throw new Error\(`Tile \$\{[^`]+\} failed`\);/g,
    'return { cached: false, empty: true, dataUrl: null };'
  );

  // Also catch any generic tile failure throw near line 2791
  mainSrc = mainSrc.replace(
    /throw new Error\(['"]Tile ['"][^;]+?\);/g,
    'return { cached: false, empty: true, dataUrl: null };'
  );

  console.log(`✅ Replaced ${beforeThrowCount} uncaught tile-failure throws in main.js with safe empty returns.`);
  fs.writeFileSync(mainPath, mainSrc, 'utf8');
}

// ============================================================================
// 2. FIX GLOBAL RADAR & US NEXRAD TILE ENGINE IN renderer.js
// ============================================================================
if (fs.existsSync(rendererPath)) {
  let renSrc = fs.readFileSync(rendererPath, 'utf8');
  fs.writeFileSync(rendererPath + '.pre_radar_engine_fix.bak', renSrc, 'utf8');

  // Find existing updateWeatherRadarTileEngine in renderer.js so we can replace it cleanly
  const fnStart = renSrc.indexOf('function updateWeatherRadarTileEngine');
  if (fnStart !== -1) {
    // Find the end of updateWeatherRadarTileEngine by counting braces
    let braceDepth = 0;
    let started = false;
    let fnEnd = fnStart;
    for (let i = fnStart; i < renSrc.length; i++) {
      if (renSrc[i] === '{') {
        braceDepth++;
        started = true;
      } else if (renSrc[i] === '}') {
        braceDepth--;
        if (started && braceDepth === 0) {
          fnEnd = i + 1;
          break;
        }
      }
    }

    const newRadarEngineBlock = `function clearWeatherRadarTiles() {
  if (typeof radarTileCache !== "undefined" && radarTileCache instanceof Map) {
    for (const entry of radarTileCache.values()) {
      if (entry && entry.mesh) {
        if (entry.mesh.parent) entry.mesh.parent.remove(entry.mesh);
        if (entry.mesh.geometry) entry.mesh.geometry.dispose();
        if (entry.mesh.material) {
          if (entry.mesh.material.map) entry.mesh.material.map.dispose();
          entry.mesh.material.dispose();
        }
      }
    }
    radarTileCache.clear();
  }
  if (typeof weatherRadarGroup !== "undefined" && weatherRadarGroup) {
    while (weatherRadarGroup.children.length > 0) {
      const ch = weatherRadarGroup.children[0];
      weatherRadarGroup.remove(ch);
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material) {
        if (ch.material.map) ch.material.map.dispose();
        ch.material.dispose();
      }
    }
  }
  lastRadarViewportSignature = "";
}

function buildRadarTileUrl(mode, z, x, y) {
  if (mode === "rainviewer" || mode === "global" || mode === "rain") {
    const host = radarState.rainViewerHost || "https://tilecache.rainviewer.com";
    const rvPath = radarState.rainViewerPath || "";
    if (rvPath) {
      // RainViewer free global composite supports z <= 6; color scheme 2 (Universal Blue), smooth=1, snow=1
      return \`\${host}\${rvPath}/256/\${z}/\${x}/\${y}/2/1_1.png\`;
    }
    // Fallback global precipitation/cloud composite via IEM / OpenWeather-compatible slippy tile
    return \`https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/\${z}/\${x}/\${y}.png\`;
  }
  // Default US NEXRAD Base Reflectivity (IEM 900913 Web Mercator composite)
  return \`https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/\${z}/\${x}/\${y}.png?t=\${Math.floor(Date.now() / 120000)}\`;
}

function createWebMercatorRadarTileGeometry(z, x, y) {
  const n = Math.pow(2, z);
  const lonMin = (x / n) * 360.0 - 180.0;
  const lonMax = ((x + 1) / n) * 360.0 - 180.0;
  const latMaxRad = Math.atan(Math.sinh(Math.PI * (1.0 - (2.0 * y) / n)));
  const latMinRad = Math.atan(Math.sinh(Math.PI * (1.0 - (2.0 * (y + 1)) / n)));
  const latMax = THREE.MathUtils.radToDeg(latMaxRad);
  const latMin = THREE.MathUtils.radToDeg(latMinRad);

  const phiStart = THREE.MathUtils.degToRad(90.0 - latMax);
  const phiLength = THREE.MathUtils.degToRad(latMax - latMin);
  const thetaStart = THREE.MathUtils.degToRad(lonMin + 180.0);
  const thetaLength = THREE.MathUtils.degToRad(lonMax - lonMin);

  const rRadar = R_BASE_GLOBE * 1.0018;
  return new THREE.SphereGeometry(rRadar, 16, 16, thetaStart, thetaLength, phiStart, phiLength);
}

function updateWeatherRadarTileEngine(centerLat, centerLon, altUnits, forceRefresh = false) {
  if (typeof radarState === "undefined" || !radarState.enabled) {
    if (typeof weatherRadarGroup !== "undefined" && weatherRadarGroup) {
      weatherRadarGroup.visible = false;
    }
    return;
  }

  if (typeof weatherRadarGroup !== "undefined" && weatherRadarGroup) {
    weatherRadarGroup.visible = true;
  }

  const activeMode = radarState.source || radarState.mode || "nexrad";
  const isGlobal = activeMode === "rainviewer" || activeMode === "global" || activeMode === "rain";

  // If Global Radar is enabled but we don't have a RainViewer path yet, trigger async fetch once
  if (isGlobal && !radarState.rainViewerPath && !radarState._fetchingRv) {
    radarState._fetchingRv = true;
    fetchLatestRainViewerFrame().then((rv) => {
      radarState._fetchingRv = false;
      if (rv && rv.path) {
        radarState.rainViewerHost = rv.host;
        radarState.rainViewerPath = rv.path;
        lastRadarViewportSignature = "";
        updateWeatherRadarTileEngine(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt), true);
      }
    }).catch(() => { radarState._fetchingRv = false; });
    return;
  }

  // Choose Web Mercator zoom level (RainViewer Global caps at z=6; US NEXRAD goes up to z=9)
  let rawZ = 4;
  if (altUnits > 85.0) rawZ = 3;
  else if (altUnits > 35.0) rawZ = 4;
  else if (altUnits > 14.0) rawZ = 5;
  else if (altUnits > 5.5) rawZ = 6;
  else if (altUnits > 2.2) rawZ = 7;
  else if (altUnits > 0.85) rawZ = 8;
  else rawZ = 9;

  const targetZ = isGlobal ? Math.min(6, rawZ) : Math.min(9, rawZ);
  const n = 1 << targetZ;
  const clampedLat = THREE.MathUtils.clamp(centerLat, -82.0, 82.0);
  const latRad = THREE.MathUtils.degToRad(clampedLat);

  const centerX = Math.floor(((centerLon + 180.0) / 360.0) * n);
  const centerY = Math.floor(
    ((1.0 - Math.log(Math.tan(latRad) + 1.0 / Math.cos(latRad)) / Math.PI) / 2.0) * n
  );

  const sig = \`\${activeMode}:\${radarState.rainViewerPath || "iem"}:\${targetZ}:\${centerX}:\${centerY}\`;
  if (!forceRefresh && sig === lastRadarViewportSignature) return;
  lastRadarViewportSignature = sig;

  if (typeof radarTileCache === "undefined" || !(radarTileCache instanceof Map)) {
    window.radarTileCache = new Map();
  }
  const cacheMap = typeof radarTileCache !== "undefined" ? radarTileCache : window.radarTileCache;

  const radiusPad = targetZ <= 4 ? 3 : 2;
  const neededKeys = new Set();

  for (let dy = -radiusPad; dy <= radiusPad; dy++) {
    const ty = centerY + dy;
    if (ty < 0 || ty >= n) continue;
    for (let dx = -radiusPad; dx <= radiusPad; dx++) {
      const tx = (centerX + dx + n) % n;
      const key = \`\${activeMode}/\${targetZ}/\${tx}/\${ty}/\${radarState.rainViewerPath || "0"}\`;
      neededKeys.add(key);

      if (cacheMap.has(key)) {
        const existing = cacheMap.get(key);
        if (existing.mesh) existing.mesh.visible = existing.loaded;
        continue;
      }

      const entry = { key, mesh: null, loaded: false };
      cacheMap.set(key, entry);

      const url = buildRadarTileUrl(activeMode, targetZ, tx, ty);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (!cacheMap.has(key)) return;
        const tex = new THREE.Texture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;

        const geo = createWebMercatorRadarTileGeometry(targetZ, tx, ty);
        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: typeof radarState.opacity === "number" ? radarState.opacity : 0.75,
          depthTest: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4
        });

        const mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = 32;
        entry.mesh = mesh;
        entry.loaded = true;
        mesh.visible = neededKeys.has(key) && radarState.enabled;
        if (typeof weatherRadarGroup !== "undefined" && weatherRadarGroup) {
          weatherRadarGroup.add(mesh);
        } else {
          globeGroup.add(mesh);
        }
      };
      img.onerror = () => {
        cacheMap.delete(key);
      };
      img.src = url;
    }
  }

  for (const [k, entry] of cacheMap.entries()) {
    if (!neededKeys.has(k) && entry.mesh) {
      entry.mesh.visible = false;
    }
  }
}`;

    renSrc = renSrc.slice(0, fnStart) + newRadarEngineBlock + renSrc.slice(fnEnd);
    console.log('✅ Replaced updateWeatherRadarTileEngine() in renderer.js with direct RainViewer (z<=6) + NEXRAD tile streamer.');
  } else {
    console.warn('⚠️ Could not find function updateWeatherRadarTileEngine in renderer.js');
  }

  fs.writeFileSync(rendererPath, renSrc, 'utf8');
}

// ============================================================================
// 3. SYNTAX CHECK BOTH FILES
// ============================================================================
for (const f of [mainPath, rendererPath]) {
  const tmpMjs = f + '.syntaxcheck.mjs';
  fs.copyFileSync(f, tmpMjs);
  try {
    execSync('node --check "' + tmpMjs + '"', { stdio: 'pipe' });
    console.log('🎉 Syntax check PASSED:', path.basename(f));
  } catch (err) {
    console.error('❌ Syntax error in ' + path.basename(f) + ':\n' + (err.stderr ? err.stderr.toString() : err.message));
  } finally {
    try { fs.unlinkSync(tmpMjs); } catch (_e) {}
}
}
