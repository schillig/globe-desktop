/**
 * add_gmaps_and_adsb.js
 * ----------------------------------------------------------------------------
 * Senior Linux Mint / Electron / Three.js Engineer Upgrade:
 *  1. Adds "🗺️ G-Maps" button (#btn-google-maps) to launch the active Linux Mint
 *     browser at the exact current Globe coordinates, zoom level, and map mode.
 *  2. Adds "✈️ ADS-B" button (#btn-adsb) for real-time 1090 MHz Mode-S ADS-B
 *     aircraft tracking using 100% free open-data sources (adsb.fi, airplanes.live,
 *     adsb.lol, and OpenSky Network fallback) strictly on demand.
 *  3. Renders 3D aircraft altitude spires, 2D heading vector arrows, rich
 *     telemetry tooltips/cards, FlightAware external links, and 1090 MHz scanner rows.
 *  4. Automatically synchronizes the updated source files into the <input_data>
 *     CDATA sections of "Globe XML Prompt.xml" (and _2 / _3 variants).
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
console.log('✈️ Adding Google Maps Browser Launcher & Live 1090 MHz ADS-B Tracking...');
console.log('====================================================================');

// ============================================================================
// 1. UPDATE index.html
// ============================================================================
if (!fs.existsSync(indexPath)) {
  console.error('❌ Could not find index.html!');
  process.exit(1);
}
let html = fs.readFileSync(indexPath, 'utf8');
fs.writeFileSync(indexPath + '.pre_adsb.bak', html, 'utf8');

// 1A. Add .adsb-active CSS class and search badge
if (!html.includes('.btn-toggle.adsb-active')) {
  html = html.replace(
    '.btn-toggle.air-active { background: rgba(56, 189, 248, 0.26); border-color: var(--air-sky); color: #bae6fd; }',
    '.btn-toggle.air-active { background: rgba(56, 189, 248, 0.26); border-color: var(--air-sky); color: #bae6fd; }\n    .btn-toggle.adsb-active { background: rgba(14, 165, 233, 0.34); border-color: #38bdf8; color: #e0f2fe; box-shadow: 0 0 8px rgba(56, 189, 248, 0.35); }'
  );
}

// 1B. Add #btn-google-maps next to Reset in Map Configuration & Overlays
if (!html.includes('id="btn-google-maps"')) {
  html = html.replace(
    /<div class="controls-grid" style="grid-template-columns: repeat\(6, 1fr\); margin-bottom: 0;">\s*<button id="btn-terminator" class="btn-toggle am-active">Sun Line<\/button>\s*<button id="btn-night-tint" class="btn-toggle am-active">Night<\/button>\s*<button id="btn-osm-3d" class="btn-toggle active">3D Bldgs<\/button>\s*<button id="btn-am-all-labels" class="btn-toggle">Dense<\/button>\s*<button id="btn-overlay-infra" class="btn-toggle" title="OpenInfraMap High Voltage Power Grid &amp; Telecom Lines">Power Grid<\/button>\s*<button id="btn-reset" class="btn-toggle">Reset<\/button>\s*<\/div>/,
    `<div class="controls-grid" style="grid-template-columns: repeat(7, 1fr); margin-bottom: 0;">
        <button id="btn-terminator" class="btn-toggle am-active">Sun Line</button>
        <button id="btn-night-tint" class="btn-toggle am-active">Night</button>
        <button id="btn-osm-3d" class="btn-toggle active">3D Bldgs</button>
        <button id="btn-am-all-labels" class="btn-toggle">Dense</button>
        <button id="btn-overlay-infra" class="btn-toggle" title="OpenInfraMap High Voltage Power Grid &amp; Telecom Lines">Power Grid</button>
        <button id="btn-google-maps" class="btn-toggle" style="border-color:#38bdf8; color:#bae6fd;" title="Launch active Linux Mint browser to this exact location &amp; zoom in Google Maps">🗺️ G-Maps</button>
        <button id="btn-reset" class="btn-toggle">Reset</button>
      </div>`
  );
}

// 1C. Add #btn-adsb in Section 4 (VHF/UHF & Aviation Services)
if (!html.includes('id="btn-adsb"')) {
  html = html.replace(
    /<div class="controls-grid" style="margin-bottom: 0;">\s*<button id="btn-retail" class="btn-toggle">Retail \(MURS\/Dot\)<\/button>\s*<button id="btn-airband" class="btn-toggle">Airband \(VHF\)<\/button>\s*<button id="btn-uls-mw" class="btn-toggle">Microwave \(QAM\)<\/button>\s*<button id="btn-uls-scan" class="btn-toggle" style="border-color:#ec4899; color:#fbcfe8;">Scan Area Here<\/button>\s*<\/div>/,
    `<div class="controls-grid" style="grid-template-columns: repeat(5, 1fr); margin-bottom: 0;">
        <button id="btn-retail" class="btn-toggle">Retail (MURS/Dot)</button>
        <button id="btn-airband" class="btn-toggle">Airband (VHF)</button>
        <button id="btn-adsb" class="btn-toggle" style="border-color:#38bdf8; color:#bae6fd;" title="Live 1090 MHz Mode-S ADS-B Aircraft Tracking (On-Demand)">✈️ ADS-B</button>
        <button id="btn-uls-mw" class="btn-toggle">Microwave (QAM)</button>
        <button id="btn-uls-scan" class="btn-toggle" style="border-color:#ec4899; color:#fbcfe8;">Scan Area Here</button>
      </div>`
  );

  // Add ADS-B legend dot
  html = html.replace(
    '<div class="legend-chip"><span class="legend-dot" style="background:#ec4899;"></span>Retail</div>',
    '<div class="legend-chip"><span class="legend-dot" style="background:#ec4899;"></span>Retail</div>\n        <div class="legend-chip"><span class="legend-dot" style="background:#38bdf8;"></span>ADS-B 1090M</div>'
  );
}

fs.writeFileSync(indexPath, html, 'utf8');
console.log('✅ [index.html] Added #btn-google-maps ("🗺️ G-Maps") and #btn-adsb ("✈️ ADS-B").');

// ============================================================================
// 2. UPDATE preload.js
// ============================================================================
if (fs.existsSync(preloadPath)) {
  let preloadSrc = fs.readFileSync(preloadPath, 'utf8');
  fs.writeFileSync(preloadPath + '.pre_adsb.bak', preloadSrc, 'utf8');

  if (!preloadSrc.includes('openGoogleMaps:')) {
    preloadSrc = preloadSrc.replace(
      'openFccLicensePage: (station) => ipcRenderer.invoke(\'fcc:openLicenseUrl\', station),',
      `openFccLicensePage: (station) => ipcRenderer.invoke('fcc:openLicenseUrl', station),\n  openGoogleMaps: (payload) => ipcRenderer.invoke('map:openGoogleMaps', payload),\n  fetchAdsbAircraft: (opts) => ipcRenderer.invoke('adsb:fetchAircraft', opts),`
    );
    fs.writeFileSync(preloadPath, preloadSrc, 'utf8');
    console.log('✅ [preload.js] Exposed openGoogleMaps() and fetchAdsbAircraft() on window.globeDesktopAPI.');
  }
}

// ============================================================================
// 3. UPDATE main.js — Add "map:openGoogleMaps" & "adsb:fetchAircraft" IPC
// ============================================================================
if (!fs.existsSync(mainPath)) {
  console.error('❌ Could not find main.js!');
  process.exit(1);
}
let mainSrc = fs.readFileSync(mainPath, 'utf8');
fs.writeFileSync(mainPath + '.pre_adsb.bak', mainSrc, 'utf8');

// Also support opening FlightAware / ADSBexchange URLs in fcc:openLicenseUrl when service === 'ADSB'
if (!mainSrc.includes("st.service === 'ADSB'")) {
  mainSrc = mainSrc.replace(
    "if (st.service === 'QUAKE' && st.usgsUrl) {",
    "if (st.service === 'ADSB') {\n    const ident = String(st.flightCall || st.callSign || '').replace(/[^A-Z0-9]/gi, '');\n    targetUrl = st.flightUrl || ('https://www.flightaware.com/live/flight/' + encodeURIComponent(ident));\n  } else if (st.service === 'QUAKE' && st.usgsUrl) {"
  );
}

const ADSB_MAIN_START = '// === [START: GOOGLE_MAPS_AND_ADSB_IPC_ENGINE] ===';
const ADSB_MAIN_END = '// === [END: GOOGLE_MAPS_AND_ADSB_IPC_ENGINE] ===';

const adsbMainCode = `${ADSB_MAIN_START}
// ============================================================================
// 1. GOOGLE MAPS ACTIVE BROWSER LAUNCHER ("map:openGoogleMaps")
//    Opens the active Linux Mint web browser to the exact Globe coordinates,
//    zoom level, and satellite/map view mode.
// ============================================================================
ipcMain.handle('map:openGoogleMaps', async (_event, payload = {}) => {
  const lat = Number(payload.lat);
  const lon = Number(payload.lon);
  const zoom = Math.max(3, Math.min(20, Math.round(Number(payload.zoom) || 12)));
  const style = String(payload.style || 'osm').toLowerCase();

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { opened: false, error: 'Invalid coordinates' };
  }

  // If Satellite mode is active on the Globe, open Google Maps in Satellite view (!3m1!1e3)
  const gmapsUrl = style === 'sat'
    ? \`https://www.google.com/maps/@\${lat.toFixed(6)},\${lon.toFixed(6)},\${zoom}z/data=!3m1!1e3\`
    : \`https://www.google.com/maps/@\${lat.toFixed(6)},\${lon.toFixed(6)},\${zoom}z\`;

  console.log('[GOOGLE MAPS LAUNCHER] Opening active browser to:', gmapsUrl);
  await shell.openExternal(gmapsUrl);
  return { opened: true, url: gmapsUrl };
});

// ============================================================================
// 2. LIVE 1090 MHz ADS-B AIRCRAFT TRACKING ENGINE ("adsb:fetchAircraft")
//    Strictly On-Demand, 100% Free & Unauthenticated Multi-Source Fetcher:
//      - Tier 1: adsb.fi OpenData API v2 (https://opendata.adsb.fi/api/v2/...)
//      - Tier 2: airplanes.live API v2 (https://api.airplanes.live/v2/point/...)
//      - Tier 3: adsb.lol API v2 (https://api.adsb.lol/v2/point/...)
//      - Tier 4: OpenSky Network REST API (https://opensky-network.org/api/states/all)
// ============================================================================
function normalizeAdsbV2AircraftList(acList, sourceName) {
  if (!Array.isArray(acList)) return [];
  const out = [];

  for (const ac of acList) {
    const lat = typeof ac.lat === 'number' ? ac.lat : parseFloat(ac.lat);
    const lon = typeof ac.lon === 'number' ? ac.lon : parseFloat(ac.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const hex = String(ac.hex || ac.icao || '').trim().toUpperCase();
    const rawFlight = String(ac.flight || ac.call || '').trim().toUpperCase();
    const reg = String(ac.r || ac.reg || '').trim().toUpperCase();
    const acType = String(ac.t || ac.type || 'ACFT').trim().toUpperCase();
    const desc = String(ac.desc || ac.ownOp || '').trim();
    const squawk = String(ac.squawk || '----').trim();
    const category = String(ac.category || 'A0').trim();

    const isGround = ac.alt_baro === 'ground' || ac.on_ground === true;
    const altFt = isGround
      ? 0
      : Math.max(0, Math.round(Number(ac.alt_baro ?? ac.alt_geom ?? ac.altitude ?? 0) || 0));
    const altMeters = Math.round(altFt * 0.3048);
    const gsKnots = Math.max(0, Math.round(Number(ac.gs ?? ac.mach ?? 0) || 0));
    const trackDeg = Number.isFinite(Number(ac.track)) ? Math.round(Number(ac.track)) : 0;
    const baroRateFpm = Math.round(Number(ac.baro_rate ?? ac.geom_rate ?? 0) || 0);

    const displayCall = rawFlight || reg || (hex ? 'ICAO-' + hex : 'ADSB-ACFT');
    const flStr = isGround
      ? 'GND'
      : altFt >= 18000
        ? 'FL' + String(Math.round(altFt / 100)).padStart(3, '0')
        : altFt.toLocaleString() + ' ft';

    out.push({
      service: 'ADSB',
      ulsCategory: 'ADSB',
      radioServiceCode: acType || 'ADSB',
      primaryMhz: 1090.0,
      callSign: displayCall,
      flightCall: rawFlight || displayCall,
      icaoHex: hex,
      registration: reg,
      aircraftType: acType,
      aircraftDesc: desc,
      squawk,
      category,
      altFt,
      altMeters,
      gsKnots,
      trackDeg,
      baroRateFpm,
      onGround: isGround,
      flLabel: flStr,
      licensee: [
        desc || ('Aircraft Type: ' + acType),
        reg ? 'Reg: ' + reg : '',
        hex ? 'ICAO24: ' + hex : ''
      ].filter(Boolean).join(' • '),
      address: \`Alt: \${altFt.toLocaleString()} ft (\${altMeters.toLocaleString()} m) • GS: \${gsKnots} kt • HDG: \${trackDeg}°\`,
      city: flStr,
      state: acType,
      country: '',
      status: isGround ? 'On Ground (Surface Mode-S)' : \`In Flight (\${flStr} • \${gsKnots} kt)\`,
      frequencies: ['1090.0000 MHz (ADS-B Mode-S)', '978.0000 MHz (UAT)'],
      freqInfo: \`1090.0 MHz • \${flStr} • \${gsKnots} kt\`,
      bandName: \`1090 MHz Mode-S Extended Squitter (\${sourceName})\`,
      emissionDesignator: '1M00M1D',
      modulation: \`ADS-B 1090ES (\${acType} • \${gsKnots} kt)\`,
      modulationDetail: \`ICAO 24-bit \${hex || '--'} • Squawk \${squawk} • V/S \${baroRateFpm >= 0 ? '+' : ''}\${baroRateFpm} fpm\`,
      squelchTone: \`SQK \${squawk} / \${flStr}\`,
      heightMeters: Math.max(45, altMeters),
      flightUrl: rawFlight
        ? \`https://www.flightaware.com/live/flight/\${encodeURIComponent(rawFlight)}\`
        : \`https://globe.adsbexchange.com/?icao=\${encodeURIComponent(hex.toLowerCase())}\`,
      lat: Number(lat.toFixed(5)),
      lon: Number(lon.toFixed(5))
    });
  }

  return out;
}

function normalizeOpenSkyStates(statesArray) {
  if (!Array.isArray(statesArray)) return [];
  const out = [];

  for (const s of statesArray) {
    if (!Array.isArray(s) || s.length < 11) continue;
    const lon = s[5];
    const lat = s[6];
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;

    const hex = String(s[0] || '').trim().toUpperCase();
    const rawFlight = String(s[1] || '').trim().toUpperCase();
    const originCountry = String(s[2] || '').trim();
    const onGround = Boolean(s[8]);
    const velMs = Number(s[9]) || 0;
    const trackDeg = Math.round(Number(s[10]) || 0);
    const vRateMs = Number(s[11]) || 0;
    const baroMeters = Number(s[7] ?? s[13] ?? 0) || 0;

    const altMeters = onGround ? 0 : Math.max(0, Math.round(baroMeters));
    const altFt = Math.round(altMeters * 3.28084);
    const gsKnots = Math.round(velMs * 1.94384);
    const baroRateFpm = Math.round(vRateMs * 196.85);
    const squawk = String(s[14] || '----').trim();

    const displayCall = rawFlight || (hex ? 'ICAO-' + hex : 'ADSB');
    const flStr = onGround
      ? 'GND'
      : altFt >= 18000
        ? 'FL' + String(Math.round(altFt / 100)).padStart(3, '0')
        : altFt.toLocaleString() + ' ft';

    out.push({
      service: 'ADSB',
      ulsCategory: 'ADSB',
      radioServiceCode: 'ADSB',
      primaryMhz: 1090.0,
      callSign: displayCall,
      flightCall: rawFlight || displayCall,
      icaoHex: hex,
      registration: '',
      aircraftType: 'MODE-S',
      aircraftDesc: originCountry ? 'Origin: ' + originCountry : 'OpenSky ADS-B',
      squawk,
      category: 'A0',
      altFt,
      altMeters,
      gsKnots,
      trackDeg,
      baroRateFpm,
      onGround,
      flLabel: flStr,
      licensee: \`\${originCountry || 'International'} • ICAO24: \${hex}\`,
      address: \`Alt: \${altFt.toLocaleString()} ft (\${altMeters.toLocaleString()} m) • GS: \${gsKnots} kt • HDG: \${trackDeg}°\`,
      city: flStr,
      state: 'ADSB',
      country: originCountry,
      status: onGround ? 'On Ground' : \`In Flight (\${flStr} • \${gsKnots} kt)\`,
      frequencies: ['1090.0000 MHz (ADS-B Mode-S)'],
      freqInfo: \`1090.0 MHz • \${flStr} • \${gsKnots} kt\`,
      bandName: '1090 MHz Mode-S Extended Squitter (OpenSky)',
      emissionDesignator: '1M00M1D',
      modulation: \`ADS-B 1090ES (\${gsKnots} kt)\`,
      modulationDetail: \`ICAO24 \${hex} • Squawk \${squawk} • V/S \${baroRateFpm >= 0 ? '+' : ''}\${baroRateFpm} fpm\`,
      squelchTone: \`SQK \${squawk} / \${flStr}\`,
      heightMeters: Math.max(45, altMeters),
      flightUrl: rawFlight
        ? \`https://www.flightaware.com/live/flight/\${encodeURIComponent(rawFlight)}\`
        : \`https://globe.adsbexchange.com/?icao=\${encodeURIComponent(hex.toLowerCase())}\`,
      lat: Number(lat.toFixed(5)),
      lon: Number(lon.toFixed(5))
    });
  }

  return out;
}

ipcMain.handle('adsb:fetchAircraft', async (_event, opts = {}) => {
  const lat = Number(opts.lat);
  const lon = Number(opts.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { source: 'none', aircraft: [] };
  }

  // Convert radius in km to nautical miles (clamped 25..250 NM for free ADS-B APIs)
  const radiusKm = Math.max(25, Math.min(450, Number(opts.radiusKm) || 180));
  const distNm = Math.max(20, Math.min(250, Math.round(radiusKm * 0.539957)));

  const v2Candidates = [
    {
      name: 'adsb.fi',
      url: \`https://opendata.adsb.fi/api/v2/lat/\${lat.toFixed(4)}/lon/\${lon.toFixed(4)}/dist/\${distNm}\`
    },
    {
      name: 'airplanes.live',
      url: \`https://api.airplanes.live/v2/point/\${lat.toFixed(4)}/\${lon.toFixed(4)}/\${distNm}\`
    },
    {
      name: 'adsb.lol',
      url: \`https://api.adsb.lol/v2/point/\${lat.toFixed(4)}/\${lon.toFixed(4)}/\${distNm}\`
    }
  ];

  for (const cand of v2Candidates) {
    try {
      const buf = await downloadBuffer(cand.url, 9500, false);
      const parsed = JSON.parse(buf.toString('utf8'));
      const rawList = parsed.aircraft || parsed.ac;
      if (Array.isArray(rawList)) {
        const aircraft = normalizeAdsbV2AircraftList(rawList, cand.name);
        console.log(\`[ADS-B 1090M] Loaded \${aircraft.length} live aircraft within \${distNm} NM from \${cand.name}\`);
        return { source: cand.name, aircraft };
      }
    } catch (err) {
      console.warn(\`[ADS-B 1090M] \${cand.name} notice:\`, err.message);
    }
  }

  // Fallback: OpenSky Network bounding box query
  try {
    const degLat = Math.max(1.2, Math.min(6.0, radiusKm / 111.0));
    const degLon = Math.max(1.5, Math.min(8.0, degLat / Math.max(0.25, Math.cos((lat * Math.PI) / 180.0))));
    const lamin = (lat - degLat).toFixed(3);
    const lamax = (lat + degLat).toFixed(3);
    const lomin = (lon - degLon).toFixed(3);
    const lomax = (lon + degLon).toFixed(3);
    const openSkyUrl = \`https://opensky-network.org/api/states/all?lamin=\${lamin}&lomin=\${lomin}&lamax=\${lamax}&lomax=\${lomax}\`;

    const buf = await downloadBuffer(openSkyUrl, 10000, false);
    const parsed = JSON.parse(buf.toString('utf8'));
    if (parsed && Array.isArray(parsed.states)) {
      const aircraft = normalizeOpenSkyStates(parsed.states);
      console.log(\`[ADS-B 1090M] Loaded \${aircraft.length} live aircraft from OpenSky Network\`);
      return { source: 'opensky', aircraft };
    }
  } catch (err) {
    console.warn('[ADS-B 1090M] OpenSky fallback notice:', err.message);
  }

  return { source: 'unavailable', aircraft: [] };
});
${ADSB_MAIN_END}`;

if (mainSrc.includes(ADSB_MAIN_START)) {
  const s = mainSrc.indexOf(ADSB_MAIN_START);
  const e = mainSrc.indexOf(ADSB_MAIN_END);
  mainSrc = mainSrc.slice(0, s) + adsbMainCode + mainSrc.slice(e + ADSB_MAIN_END.length);
} else {
  mainSrc += '\n\n' + adsbMainCode + '\n';
}

fs.writeFileSync(mainPath, mainSrc, 'utf8');
console.log('✅ [main.js] Added map:openGoogleMaps and adsb:fetchAircraft IPC handlers.');

// ============================================================================
// 4. UPDATE renderer.js — Wire Google Maps Launcher & Live ADS-B Tracking
// ============================================================================
if (!fs.existsSync(rendererPath)) {
  console.error('❌ Could not find renderer.js!');
  process.exit(1);
}
let renSrc = fs.readFileSync(rendererPath, 'utf8');
fs.writeFileSync(rendererPath + '.pre_adsb.bak', renSrc, 'utf8');

// 4A. Add allAdsbStations array next to allQuakeStations
if (!renSrc.includes('let allAdsbStations = [];')) {
  renSrc = renSrc.replace(
    'let allQuakeStations = [];',
    'let allQuakeStations = [];\nlet allAdsbStations = [];'
  );
}

// 4B. Add showAdsb: false to broadcastState
if (!renSrc.includes('showAdsb:')) {
  renSrc = renSrc.replace(
    'showAirband: false,',
    'showAirband: false,\n  showAdsb: false,'
  );
}

// 4C. Include showAdsb in strict0To30Lock reset and active station filtering
renSrc = renSrc.replace(
  'broadcastState.showAirband = false;',
  'broadcastState.showAirband = false;\n  broadcastState.showAdsb = false;'
);
renSrc = renSrc.replace(
  "if (btnAirband) btnAirband.classList.remove('air-active');",
  "if (btnAirband) btnAirband.classList.remove('air-active');\n  if (typeof btnAdsb !== 'undefined' && btnAdsb) btnAdsb.classList.remove('adsb-active');"
);

// 4D. Include activeAdsb in rebuildBroadcastStations3DGeometry()
if (!renSrc.includes('const activeAdsb =')) {
  renSrc = renSrc.replace(
    'const activeAirband = allowAbove30Mhz && broadcastState.showAirband ? allAirbandStations : [];',
    'const activeAirband = allowAbove30Mhz && broadcastState.showAirband ? allAirbandStations : [];\n  const activeAdsb = allowAbove30Mhz && broadcastState.showAdsb ? allAdsbStations : [];'
  );

  renSrc = renSrc.replace(
    '...activeAirband,',
    '...activeAdsb,\n    ...activeAirband,'
  );

  renSrc = renSrc.replace(
    'NWR: ${activeNwr.length} | Ham: ${activeHam.length} | ULS: ${activeUls.length} | Ret: ${activeRetail.length} | Cen: ${activeCensus.length}',
    'NWR: ${activeNwr.length} | Ham: ${activeHam.length} | ULS: ${activeUls.length} | Ret: ${activeRetail.length} | ADS-B: ${activeAdsb.length} | Cen: ${activeCensus.length}'
  );

  // Add ADSB spire color and true barometric altitude scaling in rebuildBroadcastStations3DGeometry()
  renSrc = renSrc.replace(
    "const colAirband = new THREE.Color('#38bdf8');",
    "const colAirband = new THREE.Color('#38bdf8');\n  const colAdsb = new THREE.Color('#00f5d4');"
  );

  renSrc = renSrc.replace(
    "if (st.service === 'QUAKE') {",
    `if (st.service === 'ADSB') {
      baseCol = st.onGround ? new THREE.Color('#94a3b8') : colAdsb;
      st.colorHex = '#7dd3fc';
      st.dotColorHex = '#38bdf8';
      // Scale aircraft 3D spire to true flight-level altitude above the globe (minimum 85m visibility)
      mastMeters = THREE.MathUtils.clamp((st.altMeters || 1200) * 0.35, 85, 4200);
    } else if (st.service === 'QUAKE') {`
  );
}

// 4E. Format ADS-B map badge text, selected station card, and hover tooltip
if (!renSrc.includes('if (st.service === "ADSB")')) {
  renSrc = renSrc.replace(
    'function formatMapBadgeText(st, altUnits, isHighlighted) {',
    `function formatMapBadgeText(st, altUnits, isHighlighted) {
  if (st.service === "ADSB") {
    const typeTag = st.aircraftType && st.aircraftType !== "ACFT" ? " [" + st.aircraftType + "]" : "";
    if (altUnits < 2.5 || isHighlighted) {
      return "✈️ " + st.callSign + typeTag + " • " + (st.flLabel || "GND") + " • " + (st.gsKnots || 0) + "kt";
    }
    return "✈️ " + st.callSign + " • " + (st.flLabel || "");
  }`
  );

  renSrc = renSrc.replace(
    'function renderSelectedStationCard(st) {\n  const locStr = [st.city, st.state, st.country].filter(Boolean).join(", ");\n  const card = document.getElementById("selected-card");\n  card.style.display = "block";',
    `function renderSelectedStationCard(st) {
  const locStr = [st.city, st.state, st.country].filter(Boolean).join(", ");
  const card = document.getElementById("selected-card");
  card.style.display = "block";

  if (st.service === "ADSB") {
    card.style.borderColor = "#38bdf8";
    const faLinkHtml = ' <a href="#" id="btn-open-fcc-card" style="color:#7dd3fc; font-size:11px; text-decoration:underline; margin-left:8px;">[Track on FlightAware ↗]</a>';
    const gmapsFlightHtml = ' <a href="#" id="btn-open-gmaps-card" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:6px;">[Google Maps ↗]</a>';
    document.getElementById("card-name").innerHTML = "✈️ " + st.callSign + (st.aircraftType ? " (" + st.aircraftType + ")" : "") + " — 1090 MHz ADS-B Transponder" + faLinkHtml + gmapsFlightHtml;
    document.getElementById("card-details").innerHTML =
      "<b>Altitude:</b> <span style=\\"color:#fde047; font-family:monospace; font-size:12px; font-weight:700;\\">" + (st.onGround ? "ON GROUND" : st.altFt.toLocaleString() + " ft (" + st.flLabel + ")") + "</span> &bull; " +
      "<b>Ground Speed:</b> <span style=\\"color:#a7f3d0; font-family:monospace; font-size:12px; font-weight:700;\\">" + st.gsKnots + " knots (" + Math.round(st.gsKnots * 1.15078) + " mph)</span><br/>" +
      "<b>Heading / Track:</b> <span style=\\"color:#67e8f9; font-family:monospace;\\">" + st.trackDeg + "° True</span> &bull; " +
      "<b>Vertical Rate:</b> <span style=\\"font-family:monospace;\\">" + (st.baroRateFpm >= 0 ? "+" : "") + st.baroRateFpm + " ft/min</span> &bull; " +
      "<b>Squawk:</b> <span style=\\"color:#fbcfe8; font-family:monospace; font-weight:700;\\">" + st.squawk + "</span><br/>" +
      "<b>Aircraft / Operator:</b> " + (st.licensee || "Mode-S Extended Squitter") + "<br/>" +
      "<b>Live Position:</b> " + st.lat.toFixed(4) + "°, " + st.lon.toFixed(4) + "° &bull; <b>Downlink:</b> 1090.000 MHz (1M00M1D)";
    document.getElementById("btn-open-fcc-card")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openFccLicensePage === "function") {
        window.globeDesktopAPI.openFccLicensePage(st);
      }
    });
    document.getElementById("btn-open-gmaps-card")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openGoogleMaps === "function") {
        window.globeDesktopAPI.openGoogleMaps({ lat: st.lat, lon: st.lon, zoom: 14, style: currentBaseMapStyle });
      }
    });
    return;
  }`
  );

  // Add ADSB hover tooltip in pointermove
  renSrc = renSrc.replace(
    'if (st.service === "NWS_ALERT" && st.alertObj) {',
    `if (st.service === "ADSB") {
      tooltipEl.style.borderColor = "#38bdf8";
      tooltipEl.innerHTML =
        '<div class="tt-header" style="border-bottom-color:rgba(56,189,248,0.35);">' +
          '<span class="tt-call" style="color:#7dd3fc;">✈️ ' + st.callSign + (st.aircraftType ? ' (' + st.aircraftType + ')' : '') + '</span>' +
          '<span class="tt-freq" style="color:#fde047;">1090 MHz ADS-B • SQK ' + st.squawk + '</span>' +
        '</div>' +
        '<div class="tt-power-grid">' +
          '<div class="tt-power-box"><span class="tt-power-label">Barometric Altitude</span><span class="tt-power-val" style="color:#fde047;">' + (st.onGround ? 'ON GROUND' : st.altFt.toLocaleString() + ' ft (' + st.flLabel + ')') + '</span></div>' +
          '<div class="tt-power-box"><span class="tt-power-label">Ground Speed &amp; Track</span><span class="tt-power-val" style="color:#a7f3d0;">' + st.gsKnots + ' kt @ ' + st.trackDeg + '°</span></div>' +
        '</div>' +
        '<div class="tt-meta"><b style="color:#fff;">' + (st.licensee || '1090 MHz Mode-S Transponder') + '</b><br/>' +
          'Vertical Rate: <b>' + (st.baroRateFpm >= 0 ? '+' : '') + st.baroRateFpm + ' fpm</b> &bull; Pos: ' + st.lat.toFixed(3) + '°, ' + st.lon.toFixed(3) + '°</div>';
    } else if (st.service === "NWS_ALERT" && st.alertObj) {`
  );
}

// 4F. Draw 2D directional aircraft heading vectors on the overlay canvas when ADS-B is active
if (!renSrc.includes('// === [START: ADSB_HEADING_VECTOR_OVERLAY] ===')) {
  const adsbOverlayDraw = `  // === [START: ADSB_HEADING_VECTOR_OVERLAY] ===
  if (broadcastState.showAdsb && Array.isArray(allAdsbStations) && allAdsbStations.length > 0) {
    labelsCtx.save();
    for (let i = 0; i < allAdsbStations.length; i++) {
      const ac = allAdsbStations[i];
      if (!ac.unitNormal || !ac.worldBase) continue;
      if (ac.unitNormal.dot(camNormal) < horizonDotMin) continue;

      projVec.copy(ac.worldBase).project(camera);
      if (projVec.z < -1.0 || projVec.z > 1.0) continue;
      const sx = (projVec.x * 0.5 + 0.5) * width;
      const sy = (-projVec.y * 0.5 + 0.5) * height;
      if (sx < 10 || sx > width - 10 || sy < 10 || sy > height - 10) continue;

      // Project a point 15 km ahead along the aircraft's true track heading to orient the 2D vector arrow
      const aheadPt = destinationLatLon(ac.lat, ac.lon, 15.0, ac.trackDeg || 0);
      latLonToVector3(aheadPt.lat, aheadPt.lon, R_BASE_GLOBE, ringWorldVec);
      ringWorldVec.project(camera);
      const ax = (ringWorldVec.x * 0.5 + 0.5) * width;
      const ay = (-ringWorldVec.y * 0.5 + 0.5) * height;
      const ang = Math.atan2(ay - sy, ax - sx);

      labelsCtx.save();
      labelsCtx.translate(sx, sy);
      labelsCtx.rotate(ang);

      // Draw velocity leader line + directional delta-wing aircraft icon
      const isFoc = ac === hoveredStation || ac === selectedStation;
      labelsCtx.strokeStyle = isFoc ? "#fef08a" : "#38bdf8";
      labelsCtx.fillStyle = isFoc ? "#fef08a" : "#0284c7";
      labelsCtx.lineWidth = isFoc ? 2.2 : 1.5;

      labelsCtx.beginPath();
      labelsCtx.moveTo(0, 0);
      labelsCtx.lineTo(16, 0);
      labelsCtx.stroke();

      labelsCtx.beginPath();
      labelsCtx.moveTo(9, 0);
      labelsCtx.lineTo(-6, -5.5);
      labelsCtx.lineTo(-3, 0);
      labelsCtx.lineTo(-6, 5.5);
      labelsCtx.closePath();
      labelsCtx.fill();
      labelsCtx.stroke();
      labelsCtx.restore();
    }
    labelsCtx.restore();
  }
  // === [END: ADSB_HEADING_VECTOR_OVERLAY] ===\n\n`;

  renSrc = renSrc.replace(
    '  // === [START: NWS_ALERT_POLYGON_OVERLAY] ===',
    adsbOverlayDraw + '  // === [START: NWS_ALERT_POLYGON_OVERLAY] ==='
  );
}

// 4G. Add Google Maps button listener & Live On-Demand ADS-B controller in renderer.js
const GMAPS_ADSB_START = '// === [START: GOOGLE_MAPS_AND_ADSB_CONTROLS] ===';
const GMAPS_ADSB_END = '// === [END: GOOGLE_MAPS_AND_ADSB_CONTROLS] ===';

const gmapsAndAdsbRendererCode = `${GMAPS_ADSB_START}
// ============================================================================
// 1. GOOGLE MAPS ACTIVE BROWSER LAUNCHER (#btn-google-maps)
//    Opens the active Linux Mint browser to the exact current Globe coordinates
//    (or selected station/aircraft coordinates) and Web Mercator zoom level.
// ============================================================================
const btnGoogleMaps = document.getElementById("btn-google-maps");
if (btnGoogleMaps) {
  btnGoogleMaps.addEventListener("click", async () => {
    const targetLat = selectedStation && Number.isFinite(selectedStation.lat)
      ? selectedStation.lat
      : cameraState.lat;
    const targetLon = selectedStation && Number.isFinite(selectedStation.lon)
      ? selectedStation.lon
      : cameraState.lon;
    const currentAlt = Math.exp(cameraState.logAlt);
    const zoom = THREE.MathUtils.clamp(chooseOsmZoomForAltitude(currentAlt), 3, 20);

    console.log(\`[GOOGLE MAPS] Launching active browser at (\${targetLat.toFixed(5)}, \${targetLon.toFixed(5)}) Z:\${zoom}\`);
    const prevText = btnGoogleMaps.textContent;
    btnGoogleMaps.textContent = "Opening...";

    try {
      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openGoogleMaps === "function") {
        await window.globeDesktopAPI.openGoogleMaps({
          lat: targetLat,
          lon: targetLon,
          zoom,
          style: currentBaseMapStyle
        });
      } else {
        const fallbackUrl = \`https://www.google.com/maps/@\${targetLat.toFixed(6)},\${targetLon.toFixed(6)},\${zoom}z\`;
        window.open(fallbackUrl, "_blank", "noopener");
      }
    } catch (err) {
      console.warn("[GOOGLE MAPS] Launch error:", err);
    } finally {
      setTimeout(() => {
        btnGoogleMaps.textContent = prevText;
      }, 900);
    }
  });
}

// ============================================================================
// 2. STRICTLY ON-DEMAND 1090 MHz ADS-B AIRCRAFT TRACKER (#btn-adsb)
//    Only queries live ADS-B traffic when #btn-adsb is toggled ON!
// ============================================================================
const btnAdsb = document.getElementById("btn-adsb");
let adsbPollTimer = null;
let isFetchingAdsb = false;
let lastAdsbFetchCenter = { lat: 999, lon: 999 };

async function syncAdsbAircraftInViewport(forceRefresh = false) {
  if (!broadcastState.showAdsb) {
    allAdsbStations = [];
    if (btnAdsb) btnAdsb.textContent = "✈️ ADS-B";
    rebuildBroadcastStations3DGeometry();
    return;
  }

  if (isFetchingAdsb) return;
  isFetchingAdsb = true;

  if (btnAdsb && allAdsbStations.length === 0) {
    btnAdsb.textContent = "✈️ Syncing...";
  }

  const currentAlt = Math.exp(cameraState.logAlt);
  const equivKm = (currentAlt / R_BASE_GLOBE) * EARTH_RADIUS_KM;
  // Scale query radius automatically with camera altitude & scanner radius (min 80 km, max 420 km)
  const searchRadiusKm = THREE.MathUtils.clamp(
    Math.max(broadcastState.scannerRadiusKm * 2.5, equivKm * 1.35, 110.0),
    80.0,
    420.0
  );

  try {
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchAdsbAircraft === "function") {
      const res = await window.globeDesktopAPI.fetchAdsbAircraft({
        lat: cameraState.lat,
        lon: cameraState.lon,
        radiusKm: searchRadiusKm,
        forceRefresh
      });

      if (res && Array.isArray(res.aircraft) && broadcastState.showAdsb) {
        allAdsbStations = res.aircraft;
        lastAdsbFetchCenter = { lat: cameraState.lat, lon: cameraState.lon };
        console.log(\`[ADS-B UI] Displaying \${allAdsbStations.length} live aircraft (source: \${res.source})\`);
      }
    }
  } catch (err) {
    console.warn("[ADS-B UI] Fetch warning:", err);
  } finally {
    isFetchingAdsb = false;
    if (btnAdsb) {
      btnAdsb.textContent = broadcastState.showAdsb
        ? \`✈️ ADS-B (\${allAdsbStations.length})\`
        : "✈️ ADS-B";
    }
    rebuildBroadcastStations3DGeometry();
  }
}

function startOrStopAdsbPolling() {
  if (adsbPollTimer) {
    clearInterval(adsbPollTimer);
    adsbPollTimer = null;
  }
  if (broadcastState.showAdsb) {
    syncAdsbAircraftInViewport(true);
    // Poll live ADS-B positions every 10 seconds ONLY while #btn-adsb is active
    adsbPollTimer = setInterval(() => {
      if (broadcastState.showAdsb && (!lunarCameraState || lunarCameraState.focusMode === "EARTH")) {
        syncAdsbAircraftInViewport(true);
      }
    }, 10000);
  } else {
    allAdsbStations = [];
    if (btnAdsb) btnAdsb.textContent = "✈️ ADS-B";
    rebuildBroadcastStations3DGeometry();
  }
}

if (btnAdsb) {
  btnAdsb.addEventListener("click", () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showAdsb = !broadcastState.showAdsb;
    btnAdsb.classList.toggle("adsb-active", broadcastState.showAdsb);
    startOrStopAdsbPolling();
  });
}
${GMAPS_ADSB_END}`;

if (renSrc.includes(GMAPS_ADSB_START)) {
  const s = renSrc.indexOf(GMAPS_ADSB_START);
  const e = renSrc.indexOf(GMAPS_ADSB_END);
  renSrc = renSrc.slice(0, s) + gmapsAndAdsbRendererCode + renSrc.slice(e + GMAPS_ADSB_END.length);
} else {
  const anchor = '// === [END: BASE_MAP_SWITCHER_LISTENERS] ===';
  const aIdx = renSrc.indexOf(anchor);
  if (aIdx !== -1) {
    renSrc = renSrc.slice(0, aIdx + anchor.length) + '\n\n' + gmapsAndAdsbRendererCode + renSrc.slice(aIdx + anchor.length);
  } else {
    renSrc += '\n\n' + gmapsAndAdsbRendererCode + '\n';
  }
}

// Refresh ADS-B when panning significantly across the globe (only if showAdsb is ON)
if (!renSrc.includes('lastAdsbFetchCenter')) {
  renSrc = renSrc.replace(
    'if (currentAlt < 4.5 && !cameraState.isDragging && !cameraState.slerpActive && hasAnyActiveViewportScanLayer()) {',
    `if (broadcastState.showAdsb && !cameraState.isDragging && !cameraState.slerpActive) {
    if (Math.hypot(cameraState.lat - lastAdsbFetchCenter.lat, cameraState.lon - lastAdsbFetchCenter.lon) > 0.45) {
      syncAdsbAircraftInViewport(false);
    }
  }
  if (currentAlt < 4.5 && !cameraState.isDragging && !cameraState.slerpActive && hasAnyActiveViewportScanLayer()) {`
  );
}

fs.writeFileSync(rendererPath, renSrc, 'utf8');
console.log('✅ [renderer.js] Wired #btn-google-maps and live on-demand 1090 MHz ADS-B tracking.');

// ============================================================================
// 5. SYNTAX CHECK ALL UPDATED FILES
// ============================================================================
for (const f of [mainPath, preloadPath, rendererPath]) {
  if (!fs.existsSync(f)) continue;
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

// ============================================================================
// 6. AUTO-UPDATE <input_data> CDATA IN ALL "Globe XML Prompt*.xml" FILES
// ============================================================================
function syncXmlPrompts(xmlFileNames, filesToSync) {
  for (const xmlName of xmlFileNames) {
    const xmlPath = path.join(projectDir, xmlName);
    if (!fs.existsSync(xmlPath)) continue;

    let xmlContent = fs.readFileSync(xmlPath, 'utf8');
    let updated = 0;

    for (const { relPath, fullPath } of filesToSync) {
      if (!fs.existsSync(fullPath)) continue;
      const rawCode = fs.readFileSync(fullPath, 'utf8');
      const safeCode = rawCode.replace(/\]\]>/g, ']]]]><![CDATA[>');

      const regex = new RegExp(
        `(<file\\s+path="${relPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>\\s*<!\\[CDATA\\[)[\\s\\S]*?(\\]\\]>\\s*<\\/file>)`
      );
      if (regex.test(xmlContent)) {
        xmlContent = xmlContent.replace(regex, (_, openTag, closeTag) => `${openTag}\n${safeCode}\n      ${closeTag}`);
        updated++;
      }
    }

    if (updated > 0) {
      fs.writeFileSync(xmlPath, xmlContent, 'utf8');
      console.log(`📝 Synchronized ${updated} <file> CDATA block(s) inside "${xmlName}"!`);
    }
  }
}

syncXmlPrompts(
  ['Globe XML Prompt.xml', 'Globe XML Prompt_2.xml', 'Globe XML Prompt_3.xml'],
  [
    { relPath: 'index.html', fullPath: indexPath },
    { relPath: 'renderer.js', fullPath: rendererPath },
    { relPath: 'preload.js', fullPath: preloadPath },
    { relPath: 'main.js', fullPath: mainPath }
  ]
);

console.log('====================================================================');
console.log('🚀 Done! Run ./run.sh to use "🗺️ G-Maps" and "✈️ ADS-B".');
console.log('====================================================================');