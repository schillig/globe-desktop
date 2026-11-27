/**
 * add_location_and_us_address.js (v2 — Clean Single/Double Quote Escaping)
 * ----------------------------------------------------------------------------
 * Adds Computer Geolocation & Manual US Street Address / ZIP / Coordinate
 * Geocoding to the 'Globe' Linux Mint Electron application:
 *   1. index.html: Adds the "📍 Locate PC", US Address / ZIP / Lat,Lon input,
 *      "Go" button, "💾 Set Home" button, and address candidate dropdown.
 *   2. preload.js: Exposes `detectComputerLocation`, `geocodeUsAddress`,
 *      `getSavedUserLocation`, and `saveUserLocation`.
 *   3. main.js: Implements zero-cloud-key IPC handlers:
 *      - `location:detectComputer`: Queries ipwho.is, freeipapi.com, and ipapi.co.
 *      - `location:geocodeUsAddress`: Parses direct `lat, lon`, 5-digit US ZIPs,
 *        and queries the official U.S. Census Bureau Public Address Geocoder
 *        (`geocoding.geo.census.gov`) + OpenStreetMap Nominatim (`countrycodes=us`).
 *      - `location:getSavedHome` / `location:saveHome`: Persists your custom
 *        Home QTH to `cache/user_home_location.json`.
 *   4. renderer.js: Renders a 2D/3D pulsing QTH Location Pin on the globe,
 *      flies to Computer or US Street Address locations, and binds the "Reset"
 *      button to your saved Home QTH.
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

console.log('====================================================================');
console.log('📍 Installing Computer Location & US Street Address Geocoder (v2)...');
console.log('====================================================================');

// ============================================================================
// 1. UPDATE index.html — ADD LOCATION & US ADDRESS BAR
// ============================================================================
let indexHtml = fs.readFileSync(indexPath, 'utf8');

const LOCATION_HTML_START = '<!-- === [START: USER_LOCATION_AND_US_ADDRESS_BAR] === -->';
const LOCATION_HTML_END = '<!-- === [END: USER_LOCATION_AND_US_ADDRESS_BAR] === -->';

const locationBarHtml = [
  LOCATION_HTML_START,
  '    <div class="location-bar-wrap" style="position:relative; display:flex; gap:4px; margin-bottom:6px; align-items:center;">',
  '      <button id="btn-locate-pc" class="btn-toggle" style="padding:5px 7px; border-color:#38bdf8; color:#bae6fd; white-space:nowrap; font-size:9.8px;" title="Auto-detect Computer Location (Linux Mint Network / Geolocation)">📍 Locate PC</button>',
  '      <input',
  '        type="text"',
  '        id="input-us-address"',
  '        placeholder="US Street Address, City/State, ZIP, or Lat, Lon..."',
  '        autocomplete="off"',
  '        style="flex:1; padding:5px 8px; border-radius:7px; border:1px solid rgba(56,189,248,0.4); background:rgba(9,14,26,0.92); color:#f8fafc; font-size:11px; outline:none;"',
  '      />',
  '      <button id="btn-go-address" class="btn-toggle" style="padding:5px 8px; border-color:#10b981; color:#a7f3d0; white-space:nowrap; font-size:9.8px;" title="Geocode US Street Address (US Census Geocoder + OSM Nominatim)">Go</button>',
  '      <button id="btn-save-home" class="btn-toggle" style="padding:5px 7px; border-color:#f59e0b; color:#fde68a; white-space:nowrap; font-size:9.8px;" title="Save current map center or pin as your default Home QTH">💾 Set Home</button>',
  '      <div id="address-results-dropdown" style="position:absolute; top:calc(100% + 3px); left:0; right:0; max-height:220px; overflow-y:auto; background:rgba(12,19,34,0.98); border:1px solid rgba(56,189,248,0.45); border-radius:8px; display:none; z-index:40;"></div>',
  '    </div>',
  '    ' + LOCATION_HTML_END
].join('\n');

if (indexHtml.includes(LOCATION_HTML_START)) {
  const sIdx = indexHtml.indexOf(LOCATION_HTML_START);
  const eIdx = indexHtml.indexOf(LOCATION_HTML_END) + LOCATION_HTML_END.length;
  indexHtml = indexHtml.slice(0, sIdx) + locationBarHtml + indexHtml.slice(eIdx);
} else {
  const anchor = '<div id="search-results"></div>\n    </div>';
  if (indexHtml.includes(anchor)) {
    indexHtml = indexHtml.replace(anchor, anchor + '\n\n    ' + locationBarHtml);
  }
}

fs.writeFileSync(indexPath, indexHtml, 'utf8');
console.log('✅ [index.html] Added Computer Location & US Street Address bar.');

// ============================================================================
// 2. UPDATE preload.js — EXPOSE LOCATION & US ADDRESS GEOCODER IPCs
// ============================================================================
let preloadSrc = fs.readFileSync(preloadPath, 'utf8');

if (!preloadSrc.includes('detectComputerLocation:')) {
  preloadSrc = preloadSrc.replace(
    "  reverseOsmNominatim: (lat, lon, zoom) => ipcRenderer.invoke('osm:reverseNominatim', { lat, lon, zoom }),",
    [
      "  reverseOsmNominatim: (lat, lon, zoom) => ipcRenderer.invoke('osm:reverseNominatim', { lat, lon, zoom }),",
      "  detectComputerLocation: (forceRefresh = false) => ipcRenderer.invoke('location:detectComputer', forceRefresh),",
      "  geocodeUsAddress: (query) => ipcRenderer.invoke('location:geocodeUsAddress', query),",
      "  getSavedUserLocation: () => ipcRenderer.invoke('location:getSavedHome'),",
      "  saveUserLocation: (locObj) => ipcRenderer.invoke('location:saveHome', locObj),"
    ].join('\n')
  );
  fs.writeFileSync(preloadPath, preloadSrc, 'utf8');
  console.log('✅ [preload.js] Exposed location:detectComputer, location:geocodeUsAddress & location:saveHome.');
}

// ============================================================================
// 3. UPDATE main.js — APPEND COMPUTER LOCATION & US CENSUS/OSM GEOCODER IPCs
// ============================================================================
let mainSrc = fs.readFileSync(mainPath, 'utf8');

const LOC_IPC_START = '// === [START: COMPUTER_LOCATION_AND_US_ADDRESS_GEOCODER_IPC] ===';
const LOC_IPC_END = '// === [END: COMPUTER_LOCATION_AND_US_ADDRESS_GEOCODER_IPC] ===';

if (mainSrc.includes(LOC_IPC_START)) {
  const sIdx = mainSrc.indexOf(LOC_IPC_START);
  const eIdx = mainSrc.indexOf(LOC_IPC_END);
  if (sIdx !== -1 && eIdx !== -1) {
    mainSrc = mainSrc.slice(0, sIdx).trimEnd() + '\n';
  }
}

const locationIpcCode = [
  LOC_IPC_START,
  "const USER_HOME_LOCATION_FILE = path.join(CACHE_DIR, 'user_home_location.json');",
  "const COMPUTER_GEO_CACHE_FILE = path.join(CACHE_DIR, 'computer_geolocation_cache.json');",
  "",
  "try { ipcMain.removeHandler('location:getSavedHome'); } catch (_e) {}",
  "ipcMain.handle('location:getSavedHome', async () => {",
  "  try {",
  "    if (fs.existsSync(USER_HOME_LOCATION_FILE)) {",
  "      const data = JSON.parse(fs.readFileSync(USER_HOME_LOCATION_FILE, 'utf8'));",
  "      if (data && Number.isFinite(Number(data.lat)) && Number.isFinite(Number(data.lon))) {",
  "        return { ok: true, location: data };",
  "      }",
  "    }",
  "  } catch (_e) {}",
  "  return { ok: false, location: null };",
  "});",
  "",
  "try { ipcMain.removeHandler('location:saveHome'); } catch (_e) {}",
  "ipcMain.handle('location:saveHome', async (_event, locObj = {}) => {",
  "  const lat = Number(locObj.lat);",
  "  const lon = Number(locObj.lon);",
  "  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {",
  "    return { ok: false, error: 'Invalid coordinates' };",
  "  }",
  "  const cleanRecord = {",
  "    lat: Number(lat.toFixed(6)),",
  "    lon: Number(lon.toFixed(6)),",
  "    label: String(locObj.label || (lat.toFixed(4) + '°, ' + lon.toFixed(4) + '°')).slice(0, 140),",
  "    source: String(locObj.source || 'Manual QTH'),",
  "    altUnits: Number(locObj.altUnits) || 0.015,",
  "    savedAtUtc: new Date().toISOString()",
  "  };",
  "  try {",
  "    fs.writeFileSync(USER_HOME_LOCATION_FILE, JSON.stringify(cleanRecord, null, 2), 'utf8');",
  "    return { ok: true, location: cleanRecord };",
  "  } catch (err) {",
  "    return { ok: false, error: err.message };",
  "  }",
  "});",
  "",
  "try { ipcMain.removeHandler('location:detectComputer'); } catch (_e) {}",
  "ipcMain.handle('location:detectComputer', async (_event, forceRefresh = false) => {",
  "  if (!forceRefresh && fs.existsSync(COMPUTER_GEO_CACHE_FILE)) {",
  "    try {",
  "      const stat = fs.statSync(COMPUTER_GEO_CACHE_FILE);",
  "      if (Date.now() - stat.mtimeMs < 1800000) {",
  "        const cached = JSON.parse(fs.readFileSync(COMPUTER_GEO_CACHE_FILE, 'utf8'));",
  "        if (cached && Number.isFinite(cached.lat) && Number.isFinite(cached.lon)) {",
  "          return { ok: true, ...cached, cached: true };",
  "        }",
  "      }",
  "    } catch (_e) {}",
  "  }",
  "",
  "  const providers = [",
  "    {",
  "      name: 'ipwho.is',",
  "      url: 'https://ipwho.is/',",
  "      parse: (j) => {",
  "        if (!j || j.success === false || !Number.isFinite(Number(j.latitude))) return null;",
  "        return {",
  "          lat: Number(j.latitude),",
  "          lon: Number(j.longitude),",
  "          city: j.city || '',",
  "          state: j.region_code || j.region || '',",
  "          postal: j.postal || '',",
  "          country: j.country_code || 'US',",
  "          isp: (j.connection && (j.connection.isp || j.connection.org)) || '',",
  "          label: [j.city, j.region_code || j.region, j.postal].filter(Boolean).join(', ')",
  "        };",
  "      }",
  "    },",
  "    {",
  "      name: 'freeipapi.com',",
  "      url: 'https://freeipapi.com/api/json',",
  "      parse: (j) => {",
  "        if (!j || !Number.isFinite(Number(j.latitude))) return null;",
  "        return {",
  "          lat: Number(j.latitude),",
  "          lon: Number(j.longitude),",
  "          city: j.cityName || '',",
  "          state: j.regionName || '',",
  "          postal: j.zipCode || '',",
  "          country: j.countryCode || 'US',",
  "          isp: '',",
  "          label: [j.cityName, j.regionName, j.zipCode].filter(Boolean).join(', ')",
  "        };",
  "      }",
  "    },",
  "    {",
  "      name: 'ipapi.co',",
  "      url: 'https://ipapi.co/json/',",
  "      parse: (j) => {",
  "        if (!j || !Number.isFinite(Number(j.latitude))) return null;",
  "        return {",
  "          lat: Number(j.latitude),",
  "          lon: Number(j.longitude),",
  "          city: j.city || '',",
  "          state: j.region_code || j.region || '',",
  "          postal: j.postal || '',",
  "          country: j.country_code || 'US',",
  "          isp: j.org || '',",
  "          label: [j.city, j.region_code || j.region, j.postal].filter(Boolean).join(', ')",
  "        };",
  "      }",
  "    }",
  "  ];",
  "",
  "  for (const p of providers) {",
  "    try {",
  "      const buf = await downloadBuffer(p.url, 8500);",
  "      const json = JSON.parse(buf.toString('utf8'));",
  "      const parsed = p.parse(json);",
  "      if (parsed && Number.isFinite(parsed.lat) && Number.isFinite(parsed.lon)) {",
  "        const result = { ...parsed, source: 'Computer Network (' + p.name + ')' };",
  "        try {",
  "          fs.writeFileSync(COMPUTER_GEO_CACHE_FILE, JSON.stringify(result, null, 2), 'utf8');",
  "        } catch (_e) {}",
  "        return { ok: true, ...result };",
  "      }",
  "    } catch (_err) {}",
  "  }",
  "",
  "  return { ok: false, error: 'Could not auto-detect computer location' };",
  "});",
  "",
  "try { ipcMain.removeHandler('location:geocodeUsAddress'); } catch (_e) {}",
  "ipcMain.handle('location:geocodeUsAddress', async (_event, rawQuery) => {",
  "  const q = String(rawQuery || '').trim();",
  "  if (!q) return { ok: false, results: [] };",
  "",
  "  const coordMatch = q.match(/^([+-]?\\d+(?:\\.\\d+)?)\\s*[,\\s]\\s*([+-]?\\d+(?:\\.\\d+)?)$/);",
  "  if (coordMatch) {",
  "    const lat = parseFloat(coordMatch[1]);",
  "    const lon = parseFloat(coordMatch[2]);",
  "    if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {",
  "      return {",
  "        ok: true,",
  "        results: [",
  "          {",
  "            lat,",
  "            lon,",
  "            displayName: 'Coordinates: ' + lat.toFixed(5) + '°, ' + lon.toFixed(5) + '°',",
  "            source: 'Direct Lat/Lon',",
  "            zoomAltUnits: 0.008",
  "          }",
  "        ]",
  "      };",
  "    }",
  "  }",
  "",
  "  const results = [];",
  "  const seenKeys = new Set();",
  "  const addCandidate = (lat, lon, displayName, source, zoomAltUnits = 0.006) => {",
  "    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;",
  "    const key = lat.toFixed(4) + '_' + lon.toFixed(4);",
  "    if (seenKeys.has(key)) return;",
  "    seenKeys.add(key);",
  "    results.push({",
  "      lat: Number(lat.toFixed(6)),",
  "      lon: Number(lon.toFixed(6)),",
  "      displayName: String(displayName || '').trim(),",
  "      source,",
  "      zoomAltUnits",
  "    });",
  "  };",
  "",
  "  const censusUrl =",
  "    'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=' +",
  "    encodeURIComponent(q) +",
  "    '&benchmark=Public_AR_Current&format=json';",
  "",
  "  const isZipOnly = /^\\d{5}(-\\d{4})?$/.test(q);",
  "  const nominatimUrl = isZipOnly",
  "    ? 'https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&countrycodes=us&postalcode=' + encodeURIComponent(q.slice(0, 5))",
  "    : 'https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&countrycodes=us&q=' + encodeURIComponent(q);",
  "",
  "  const [censusSettled, nomSettled] = await Promise.allSettled([",
  "    downloadBuffer(censusUrl, 10000),",
  "    downloadBuffer(nominatimUrl, 10000)",
  "  ]);",
  "",
  "  if (censusSettled.status === 'fulfilled' && censusSettled.value) {",
  "    try {",
  "      const cJson = JSON.parse(censusSettled.value.toString('utf8'));",
  "      const matches = (cJson && cJson.result && Array.isArray(cJson.result.addressMatches))",
  "        ? cJson.result.addressMatches",
  "        : [];",
  "      for (const m of matches) {",
  "        if (m && m.coordinates) {",
  "          const lon = Number(m.coordinates.x);",
  "          const lat = Number(m.coordinates.y);",
  "          addCandidate(lat, lon, m.matchedAddress || q, 'US Census Address', 0.0035);",
  "        }",
  "      }",
  "    } catch (_e) {}",
  "  }",
  "",
  "  if (nomSettled.status === 'fulfilled' && nomSettled.value) {",
  "    try {",
  "      const nList = JSON.parse(nomSettled.value.toString('utf8'));",
  "      if (Array.isArray(nList)) {",
  "        for (const item of nList) {",
  "          const lat = parseFloat(item.lat);",
  "          const lon = parseFloat(item.lon);",
  "          const isStreetOrHouse =",
  "            item.class === 'building' ||",
  "            item.class === 'highway' ||",
  "            (item.class === 'place' && (item.type === 'house' || item.type === 'postcode'));",
  "          addCandidate(",
  "            lat,",
  "            lon,",
  "            item.display_name,",
  "            isZipOnly ? 'US ZIP Code' : 'OSM US Address',",
  "            isZipOnly ? 0.045 : isStreetOrHouse ? 0.004 : 0.035",
  "          );",
  "        }",
  "      }",
  "    } catch (_e) {}",
  "  }",
  "",
  "  if (results.length === 0) {",
  "    try {",
  "      const globalNomUrl = 'https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=' + encodeURIComponent(q);",
  "      const gBuf = await downloadBuffer(globalNomUrl, 9000);",
  "      const gList = JSON.parse(gBuf.toString('utf8'));",
  "      if (Array.isArray(gList)) {",
  "        for (const item of gList) {",
  "          addCandidate(parseFloat(item.lat), parseFloat(item.lon), item.display_name, 'OSM Global', 0.015);",
  "        }",
  "      }",
  "    } catch (_e) {}",
  "  }",
  "",
  "  return { ok: results.length > 0, results };",
  "});",
  LOC_IPC_END
].join('\n');

mainSrc = mainSrc.trimEnd() + '\n\n' + locationIpcCode + '\n';
fs.writeFileSync(mainPath, mainSrc, 'utf8');
console.log('✅ [main.js] Added Computer Geolocation & US Census/Nominatim Address Geocoder IPC handlers.');

// ============================================================================
// 4. UPDATE renderer.js — 2D/3D QTH PIN OVERLAY + LOCATION BAR LISTENERS
// ============================================================================
let renSrc = fs.readFileSync(rendererPath, 'utf8');

const QTH_RENDERER_START = '// === [START: USER_QTH_LOCATION_AND_US_ADDRESS_ENGINE] ===';
const QTH_RENDERER_END = '// === [END: USER_QTH_LOCATION_AND_US_ADDRESS_ENGINE] ===';

if (renSrc.includes(QTH_RENDERER_START)) {
  const sIdx = renSrc.indexOf(QTH_RENDERER_START);
  const eIdx = renSrc.indexOf(QTH_RENDERER_END) + QTH_RENDERER_END.length;
  renSrc = renSrc.slice(0, sIdx).trimEnd() + '\n' + renSrc.slice(eIdx).trimStart();
}

const overlayDrawHook = '  const cx = width * 0.5;\n  const cy = height * 0.5;\n  const radiusKm = broadcastState.scannerRadiusKm;';
const qthPinOverlaySnippet = [
  '  const cx = width * 0.5;',
  '  const cy = height * 0.5;',
  '  const radiusKm = broadcastState.scannerRadiusKm;',
  '',
  '  // === [START: USER_QTH_PIN_2D_HUD_MARKER] ===',
  '  if (typeof userQthState !== "undefined" && userQthState.active && Number.isFinite(userQthState.lat) && Number.isFinite(userQthState.lon)) {',
  '    latLonToVector3(userQthState.lat, userQthState.lon, R_BASE_GLOBE, ringWorldVec);',
  '    const qthDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;',
  '    if (qthDot > horizonDotMin) {',
  '      ringWorldVec.project(camera);',
  '      if (ringWorldVec.z >= -1.0 && ringWorldVec.z <= 1.0) {',
  '        const qx = (ringWorldVec.x * 0.5 + 0.5) * width;',
  '        const qy = (-ringWorldVec.y * 0.5 + 0.5) * height;',
  '        if (qx > 10 && qx < width - 10 && qy > 10 && qy < height - 10) {',
  '          labelsCtx.save();',
  '          const pulseR = 9.0 + 3.5 * Math.sin(performance.now() * 0.006);',
  '          labelsCtx.beginPath();',
  '          labelsCtx.arc(qx, qy, pulseR, 0, Math.PI * 2);',
  '          labelsCtx.strokeStyle = "rgba(56, 189, 248, 0.85)";',
  '          labelsCtx.lineWidth = 2.0;',
  '          labelsCtx.stroke();',
  '',
  '          labelsCtx.beginPath();',
  '          labelsCtx.arc(qx, qy, 5.2, 0, Math.PI * 2);',
  '          labelsCtx.fillStyle = "#ef4444";',
  '          labelsCtx.fill();',
  '          labelsCtx.lineWidth = 1.8;',
  '          labelsCtx.strokeStyle = "#ffffff";',
  '          labelsCtx.stroke();',
  '',
  '          labelsCtx.font = "800 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";',
  '          const qthTxt = "📍 " + (userQthState.shortLabel || "MY LOCATION") + " (" + userQthState.lat.toFixed(4) + "°, " + userQthState.lon.toFixed(4) + "°)";',
  '          const qw = labelsCtx.measureText(qthTxt).width;',
  '          labelsCtx.fillStyle = "rgba(10, 18, 34, 0.92)";',
  '          labelsCtx.strokeStyle = "#38bdf8";',
  '          labelsCtx.lineWidth = 1.4;',
  '          drawPillRect(labelsCtx, qx + 11, qy - 9, qw + 10, 18);',
  '          labelsCtx.fillStyle = "#fde047";',
  '          labelsCtx.textBaseline = "middle";',
  '          labelsCtx.fillText(qthTxt, qx + 16, qy);',
  '          labelsCtx.restore();',
  '        }',
  '      }',
  '    }',
  '  }',
  '  // === [END: USER_QTH_PIN_2D_HUD_MARKER] ==='
].join('\n');

if (!renSrc.includes('USER_QTH_PIN_2D_HUD_MARKER') && renSrc.includes(overlayDrawHook)) {
  renSrc = renSrc.replace(overlayDrawHook, qthPinOverlaySnippet);
}

// Update #btn-reset to fly back to saved Home QTH if active
renSrc = renSrc.replace(
  "document.getElementById('btn-reset')?.addEventListener('click', () => {\n  setLunarFocusButtonsActive(\"EARTH\");\n  startCameraSlerpTo(41.248, -81.355, 0.55);\n});",
  [
    "document.getElementById('btn-reset')?.addEventListener('click', () => {",
    '  setLunarFocusButtonsActive("EARTH");',
    '  if (typeof userQthState !== "undefined" && userQthState.active && Number.isFinite(userQthState.lat)) {',
    '    startCameraSlerpTo(userQthState.lat, userQthState.lon, userQthState.altUnits || 0.08);',
    '  } else {',
    '    startCameraSlerpTo(41.248, -81.355, 0.55);',
    '  }',
    '});'
  ].join('\n')
);

const qthEngineCode = [
  QTH_RENDERER_START,
  'const userQthState = {',
  '  active: true,',
  '  lat: 41.2842,',
  '  lon: -81.2241,',
  '  label: "Mantua, OH 44255",',
  '  shortLabel: "MANTUA, OH",',
  '  source: "Saved Home QTH",',
  '  altUnits: 0.025',
  '};',
  '',
  'const btnLocatePc = document.getElementById("btn-locate-pc");',
  'const inputUsAddress = document.getElementById("input-us-address");',
  'const btnGoAddress = document.getElementById("btn-go-address");',
  'const btnSaveHome = document.getElementById("btn-save-home");',
  'const addressDropdownEl = document.getElementById("address-results-dropdown");',
  '',
  'function formatShortQthLabel(fullLabel) {',
  '  const parts = String(fullLabel || "MY LOCATION").split(",").map((s) => s.trim()).filter(Boolean);',
  '  if (parts.length >= 2) {',
  '    return (parts[0] + ", " + parts[1]).slice(0, 32).toUpperCase();',
  '  }',
  '  return String(fullLabel || "MY LOCATION").slice(0, 32).toUpperCase();',
  '}',
  '',
  'function applyUserLocationPinAndFly(lat, lon, label, source = "US Address", targetAltUnits = 0.008, flyTo = true) {',
  '  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;',
  '  userQthState.active = true;',
  '  userQthState.lat = lat;',
  '  userQthState.lon = lon;',
  '  userQthState.label = label || (lat.toFixed(5) + "°, " + lon.toFixed(5) + "°");',
  '  userQthState.shortLabel = formatShortQthLabel(userQthState.label);',
  '  userQthState.source = source;',
  '  userQthState.altUnits = targetAltUnits;',
  '',
  '  const subEl = document.getElementById("status-subtitle");',
  '  if (subEl) {',
  '    subEl.textContent = "📍 Location Set: " + userQthState.label + " (" + lat.toFixed(4) + "°, " + lon.toFixed(4) + "° • " + source + ")";',
  '  }',
  '',
  '  const card = document.getElementById("selected-card");',
  '  if (card) {',
  '    card.style.display = "block";',
  '    card.style.borderColor = "#38bdf8";',
  "    const gmapsLink = ' <a href=\"#\" id=\"btn-open-gmaps-qth\" style=\"color:#fde047; font-size:11px; text-decoration:underline; margin-left:8px;\">[Open in Google Maps ↗]</a>';",
  '    document.getElementById("card-name").innerHTML = "📍 " + userQthState.shortLabel + " — " + source + gmapsLink;',
  '    document.getElementById("card-details").innerHTML =',
  "      '<b>Address / Location:</b> <span style=\"color:#fde68a;\">' + userQthState.label + '</span><br/>' +",
  "      '<b>Coordinates:</b> <span style=\"color:#67e8f9; font-family:monospace; font-weight:700;\">' +",
  "      lat.toFixed(6) + '°, ' + lon.toFixed(6) + '°</span> &bull; <b>Source:</b> ' + source + '<br/>' +",
  "      '<span style=\"color:#a7f3d0;\">Tip: Click <b>💾 Set Home</b> to save this address as your permanent startup QTH.</span>';",
  '    document.getElementById("btn-open-gmaps-qth")?.addEventListener("click", (ev) => {',
  '      ev.preventDefault();',
  '      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openGoogleMaps === "function") {',
  '        window.globeDesktopAPI.openGoogleMaps({ lat, lon, zoom: 17, style: currentBaseMapStyle });',
  '      }',
  '    });',
  '  }',
  '',
  '  if (flyTo) {',
  '    if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode !== "EARTH") {',
  '      if (typeof setLunarFocusButtonsActive === "function") setLunarFocusButtonsActive("EARTH");',
  '      else lunarCameraState.focusMode = "EARTH";',
  '    }',
  '    startCameraSlerpTo(lat, lon, targetAltUnits);',
  '  }',
  '}',
  '',
  '(async function initSavedUserLocation() {',
  '  try {',
  '    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.getSavedUserLocation === "function") {',
  '      const res = await window.globeDesktopAPI.getSavedUserLocation();',
  '      if (res && res.ok && res.location) {',
  '        const loc = res.location;',
  '        userQthState.active = true;',
  '        userQthState.lat = loc.lat;',
  '        userQthState.lon = loc.lon;',
  '        userQthState.label = loc.label;',
  '        userQthState.shortLabel = formatShortQthLabel(loc.label);',
  '        userQthState.source = loc.source || "Saved Home QTH";',
  '        userQthState.altUnits = loc.altUnits || 0.025;',
  '        if (inputUsAddress) inputUsAddress.value = loc.label;',
  '        cameraState.lat = loc.lat;',
  '        cameraState.lon = loc.lon;',
  '      }',
  '    }',
  '  } catch (_e) {}',
  '})();',
  '',
  'if (btnLocatePc) {',
  '  btnLocatePc.addEventListener("click", async () => {',
  '    const prevTxt = btnLocatePc.textContent;',
  '    btnLocatePc.textContent = "📍 Locating...";',
  '    try {',
  '      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.detectComputerLocation === "function") {',
  '        const res = await window.globeDesktopAPI.detectComputerLocation(true);',
  '        if (res && res.ok && Number.isFinite(res.lat) && Number.isFinite(res.lon)) {',
  '          if (inputUsAddress) inputUsAddress.value = res.label || (res.lat.toFixed(4) + ", " + res.lon.toFixed(4));',
  '          applyUserLocationPinAndFly(res.lat, res.lon, res.label, res.source || "Computer Location", 0.035, true);',
  '          btnLocatePc.textContent = "📍 PC Found!";',
  '          setTimeout(() => { btnLocatePc.textContent = prevTxt; }, 1600);',
  '          return;',
  '        }',
  '      }',
  '      if (navigator.geolocation) {',
  '        navigator.geolocation.getCurrentPosition(',
  '          (pos) => {',
  '            const lat = pos.coords.latitude;',
  '            const lon = pos.coords.longitude;',
  '            applyUserLocationPinAndFly(lat, lon, lat.toFixed(4) + "°, " + lon.toFixed(4) + "°", "HTML5 Geolocation", 0.02, true);',
  '          },',
  '          () => {}',
  '        );',
  '      }',
  '    } catch (err) {',
  '      console.warn("[LOCATE PC] Error:", err);',
  '    } finally {',
  '      setTimeout(() => { btnLocatePc.textContent = prevTxt; }, 1400);',
  '    }',
  '  });',
  '}',
  '',
  'function renderAddressCandidatesDropdown(candidates) {',
  '  if (!addressDropdownEl) return;',
  '  if (!Array.isArray(candidates) || candidates.length === 0) {',
  '    addressDropdownEl.style.display = "none";',
  '    addressDropdownEl.innerHTML = "";',
  '    return;',
  '  }',
  '  let html = "";',
  '  for (let i = 0; i < candidates.length; i++) {',
  '    const c = candidates[i];',
  '    html +=',
  "      '<div class=\"search-item addr-cand-item\" data-idx=\"' + i + '\">' +",
  "        '<span>📍 <b>' + c.displayName.slice(0, 68) + '</b></span>' +",
  "        '<span class=\"search-type uls-badge\">' + (c.source || 'US ADDR') + '</span>' +",
  "      '</div>';",
  '  }',
  '  addressDropdownEl.innerHTML = html;',
  '  addressDropdownEl.style.display = "block";',
  '',
  '  addressDropdownEl.querySelectorAll(".addr-cand-item").forEach((el) => {',
  '    el.addEventListener("click", () => {',
  '      const idx = parseInt(el.getAttribute("data-idx"), 10);',
  '      const chosen = candidates[idx];',
  '      if (chosen) {',
  '        if (inputUsAddress) inputUsAddress.value = chosen.displayName;',
  '        applyUserLocationPinAndFly(chosen.lat, chosen.lon, chosen.displayName, chosen.source, chosen.zoomAltUnits || 0.005, true);',
  '      }',
  '      addressDropdownEl.style.display = "none";',
  '    });',
  '  });',
  '}',
  '',
  'async function executeUsAddressGeocode() {',
  '  if (!inputUsAddress) return;',
  '  const q = inputUsAddress.value.trim();',
  '  if (!q) return;',
  '',
  '  if (btnGoAddress) btnGoAddress.textContent = "...";',
  '  try {',
  '    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.geocodeUsAddress === "function") {',
  '      const res = await window.globeDesktopAPI.geocodeUsAddress(q);',
  '      if (res && res.ok && Array.isArray(res.results) && res.results.length > 0) {',
  '        const best = res.results[0];',
  '        applyUserLocationPinAndFly(best.lat, best.lon, best.displayName, best.source, best.zoomAltUnits || 0.005, true);',
  '        if (res.results.length > 1) {',
  '          renderAddressCandidatesDropdown(res.results);',
  '        } else if (addressDropdownEl) {',
  '          addressDropdownEl.style.display = "none";',
  '        }',
  '      } else {',
  '        const subEl = document.getElementById("status-subtitle");',
  "        if (subEl) subEl.textContent = '⚠️ Address not found: \"' + q + '\" — Try adding City, State or 5-digit ZIP.';",
  '      }',
  '    }',
  '  } catch (err) {',
  '    console.warn("[US ADDRESS GEOCODER] Error:", err);',
  '  } finally {',
  '    if (btnGoAddress) btnGoAddress.textContent = "Go";',
  '  }',
  '}',
  '',
  'if (btnGoAddress) {',
  '  btnGoAddress.addEventListener("click", executeUsAddressGeocode);',
  '}',
  '',
  'if (inputUsAddress) {',
  '  inputUsAddress.addEventListener("keydown", (e) => {',
  '    if (e.key === "Enter") {',
  '      e.preventDefault();',
  '      executeUsAddressGeocode();',
  '    } else if (e.key === "Escape" && addressDropdownEl) {',
  '      addressDropdownEl.style.display = "none";',
  '    }',
  '  });',
  '}',
  '',
  'if (btnSaveHome) {',
  '  btnSaveHome.addEventListener("click", async () => {',
  '    const targetLat = cameraState.lat;',
  '    const targetLon = cameraState.lon;',
  '    const currentAlt = Math.exp(cameraState.logAlt);',
  '    let label = (inputUsAddress && inputUsAddress.value.trim()) || "";',
  '',
  '    btnSaveHome.textContent = "Saving...";',
  '    try {',
  '      if (!label || Math.hypot(targetLat - userQthState.lat, targetLon - userQthState.lon) > 0.005) {',
  '        if (window.globeDesktopAPI && typeof window.globeDesktopAPI.reverseOsmNominatim === "function") {',
  '          try {',
  '            const rev = await window.globeDesktopAPI.reverseOsmNominatim(targetLat, targetLon, 18);',
  '            if (rev && rev.display_name) {',
  '              label = rev.display_name;',
  '              if (inputUsAddress) inputUsAddress.value = label;',
  '            }',
  '          } catch (_e) {}',
  '        }',
  '      }',
  '      if (!label) {',
  '        label = targetLat.toFixed(5) + "°, " + targetLon.toFixed(5) + "°";',
  '      }',
  '',
  '      applyUserLocationPinAndFly(targetLat, targetLon, label, "Saved Home QTH", Math.min(currentAlt, 0.04), false);',
  '',
  '      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.saveUserLocation === "function") {',
  '        await window.globeDesktopAPI.saveUserLocation({',
  '          lat: targetLat,',
  '          lon: targetLon,',
  '          label,',
  '          source: "Saved Home QTH",',
  '          altUnits: Math.min(currentAlt, 0.04)',
  '        });',
  '      }',
  '      btnSaveHome.textContent = "✅ Saved!";',
  '    } catch (_err) {',
  '      btnSaveHome.textContent = "💾 Set Home";',
  '    } finally {',
  '      setTimeout(() => {',
  '        btnSaveHome.textContent = "💾 Set Home";',
  '      }, 1500);',
  '    }',
  '  });',
  '}',
  QTH_RENDERER_END
].join('\n');

renSrc = renSrc.trimEnd() + '\n\n' + qthEngineCode + '\n';
fs.writeFileSync(rendererPath, renSrc, 'utf8');
console.log('✅ [renderer.js] Added 2D/3D QTH Location Pin, PC Geolocation & US Address Geocoder controls.');

// ============================================================================
// 5. SYNTAX CHECK ALL JAVASCRIPT FILES
// ============================================================================
for (const f of [mainPath, preloadPath, rendererPath]) {
  if (!fs.existsSync(f)) continue;
  const isMod = path.basename(f) === 'renderer.js';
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
// 6. SYNCHRONIZE <input_data> CDATA BLOCKS IN ALL Globe XML Prompt*.xml FILES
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
console.log('🚀 Computer Location & US Street Address Geocoder Ready!');
console.log('====================================================================');