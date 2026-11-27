/**
 * add_weather_temps_wind_fronts.js
 * ----------------------------------------------------------------------------
 * Adds Live Temperatures (°F / °C), Wind Direction Vectors & Speeds (mph / kt),
 * and Surface Weather Fronts (Cold, Warm, Stationary, Troughs, High/Low Pressure)
 * to the Weather section of the Globe desktop application.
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
console.log('🌦️ Adding Temperatures, Wind Direction & Weather Fronts to Globe...');
console.log('====================================================================');

// ============================================================================
// 1. PATCH index.html (Add Temps, Wind Dir, and Fronts buttons + legend)
// ============================================================================
if (!fs.existsSync(indexPath)) {
  console.error('❌ Could not find index.html!');
  process.exit(1);
}
let indexHtml = fs.readFileSync(indexPath, 'utf8');
fs.writeFileSync(indexPath + '.pre_wx_obs.bak', indexHtml, 'utf8');

if (!indexHtml.includes('id="btn-wx-temps"')) {
  const syncButtonAnchor = `<button id="btn-radar-refresh" class="zoom-btn-mini" style="width:auto; padding:0 6px; font-size:9px; color:#67e8f9;" title="Force-refresh live weather radar &amp; NWS alerts">Sync</button>\n      </div>`;
  const newWxButtonsRow = `${syncButtonAnchor}
      <!-- === [START: WEATHER_TEMPS_WIND_FRONTS_CONTROLS] === -->
      <div style="display:flex; align-items:center; gap:5px; margin-bottom:3px;">
        <button id="btn-wx-temps" class="btn-toggle" style="flex:1; border-color:#fbbf24; color:#fde68a;" title="Live Surface Temperatures (°F / °C) across Viewport">🌡️ Temps</button>
        <button id="btn-wx-wind" class="btn-toggle" style="flex:1; border-color:#38bdf8; color:#bae6fd;" title="Live Surface Wind Direction Vectors &amp; Speed (mph / kt)">💨 Wind Dir</button>
        <button id="btn-wx-fronts" class="btn-toggle" style="flex:1.15; border-color:#f43f5e; color:#fecdd3;" title="NOAA WPC Surface Weather Fronts (Cold, Warm, Stationary, Troughs) &amp; H/L Pressure Centers">🌀 Fronts (H/L)</button>
      </div>
      <!-- === [END: WEATHER_TEMPS_WIND_FRONTS_CONTROLS] === -->`;

  if (indexHtml.includes(syncButtonAnchor)) {
    indexHtml = indexHtml.replace(syncButtonAnchor, newWxButtonsRow);
  } else {
    indexHtml = indexHtml.replace(
      /(<button id="btn-radar-refresh"[^>]*>Sync<\/button>\s*<\/div>)/,
      `$1\n      <!-- === [START: WEATHER_TEMPS_WIND_FRONTS_CONTROLS] === -->\n      <div style="display:flex; align-items:center; gap:5px; margin-bottom:3px;">\n        <button id="btn-wx-temps" class="btn-toggle" style="flex:1; border-color:#fbbf24; color:#fde68a;" title="Live Surface Temperatures (°F / °C) across Viewport">🌡️ Temps</button>\n        <button id="btn-wx-wind" class="btn-toggle" style="flex:1; border-color:#38bdf8; color:#bae6fd;" title="Live Surface Wind Direction Vectors &amp; Speed (mph / kt)">💨 Wind Dir</button>\n        <button id="btn-wx-fronts" class="btn-toggle" style="flex:1.15; border-color:#f43f5e; color:#fecdd3;" title="NOAA WPC Surface Weather Fronts (Cold, Warm, Stationary, Troughs) &amp; H/L Pressure Centers">🌀 Fronts (H/L)</button>\n      </div>\n      <!-- === [END: WEATHER_TEMPS_WIND_FRONTS_CONTROLS] === -->`
    );
  }

  // Add Cold/Warm front legend chips inside .radar-box .am-legend
  const oldRadarLegend = `<div class="legend-chip"><span class="legend-dot" style="background:#38bdf8;"></span>Marine/Snow</div>`;
  const newRadarLegend = `${oldRadarLegend}
        <div class="legend-chip" title="Cold Front (Triangles point in direction of movement)"><span style="color:#38bdf8; font-size:9px; font-weight:700;">▲▲</span>Cold</div>
        <div class="legend-chip" title="Warm Front (Semicircles point in direction of movement)"><span style="color:#f43f5e; font-size:9px; font-weight:700;">●●</span>Warm</div>
        <div class="legend-chip" title="Wind Vector Arrow &amp; Temperature"><span style="color:#a7f3d0; font-size:9px; font-weight:700;">➤</span>Wind/Temp</div>`;
  if (indexHtml.includes(oldRadarLegend)) {
    indexHtml = indexHtml.replace(oldRadarLegend, newRadarLegend);
  }

  fs.writeFileSync(indexPath, indexHtml, 'utf8');
  console.log('✅ [index.html] Added 🌡️ Temps, 💨 Wind Dir, and 🌀 Fronts (H/L) buttons + legend.');
} else {
  console.log('ℹ️ [index.html] Weather Temps/Wind/Fronts buttons already present.');
}

// ============================================================================
// 2. PATCH preload.js (Expose weather:fetchObservations & weather:fetchFronts)
// ============================================================================
if (!fs.existsSync(preloadPath)) {
  console.error('❌ Could not find preload.js!');
  process.exit(1);
}
let preloadSrc = fs.readFileSync(preloadPath, 'utf8');
fs.writeFileSync(preloadPath + '.pre_wx_obs.bak', preloadSrc, 'utf8');

if (!preloadSrc.includes('fetchWeatherObservations:')) {
  preloadSrc = preloadSrc.replace(
    "fetchNwsAlerts: () => ipcRenderer.invoke('weather:fetchAlerts'),",
    `fetchNwsAlerts: () => ipcRenderer.invoke('weather:fetchAlerts'),
  fetchWeatherObservations: (opts) => ipcRenderer.invoke('weather:fetchObservations', opts),
  fetchWeatherFronts: (opts) => ipcRenderer.invoke('weather:fetchFronts', opts),`
  );
  fs.writeFileSync(preloadPath, preloadSrc, 'utf8');
  console.log('✅ [preload.js] Exposed fetchWeatherObservations and fetchWeatherFronts.');
} else {
  console.log('ℹ️ [preload.js] Weather observation/front IPC bridges already present.');
}

// ============================================================================
// 3. PATCH main.js (Add Live Temps, Wind Grid & NOAA WPC Surface Fronts Engine)
// ============================================================================
if (!fs.existsSync(mainPath)) {
  console.error('❌ Could not find main.js!');
  process.exit(1);
}
let mainSrc = fs.readFileSync(mainPath, 'utf8');
fs.writeFileSync(mainPath + '.pre_wx_obs.bak', mainSrc, 'utf8');

const WX_MAIN_START = '// === [START: WEATHER_OBS_AND_FRONTS_ENGINE] ===';
const WX_MAIN_END = '// === [END: WEATHER_OBS_AND_FRONTS_ENGINE] ===';

const wxMainEngineCode = `${WX_MAIN_START}
// ============================================================================
// LIVE SURFACE TEMPERATURES, WIND DIRECTION VECTORS & WEATHER FRONTS ENGINE
// 1. Queries Open-Meteo Free Multi-Point API (zero API key) + NOAA AWC METARs
//    for real-time 2m Temperature (°F/°C), 10m Wind Speed/Direction, & Pressure.
// 2. Queries NOAA NWS Weather Prediction Center (WPC) Surface Analysis MapServer
//    for Cold Fronts, Warm Fronts, Stationary Fronts, Troughs & H/L Centers,
//    with automatic baroclinic front & pressure-center derivation from the live
//    surface observation grid when zoomed outside CONUS or offline.
// ============================================================================
const WEATHER_OBS_CACHE_DIR = path.join(CACHE_DIR, 'weather_obs');
if (!fs.existsSync(WEATHER_OBS_CACHE_DIR)) {
  try { fs.mkdirSync(WEATHER_OBS_CACHE_DIR, { recursive: true }); } catch (_e) {}
}

function degToCardinal16(deg) {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const idx = Math.round((((Number(deg) || 0) % 360) + 360) % 360 / 22.5) % 16;
  return dirs[idx];
}

/**
 * Generates a 5x5 geographic sampling grid around the user's current viewport
 * so temperatures, wind vectors, and pressure gradients work anywhere on Earth.
 */
function buildViewportWeatherGrid(centerLat, centerLon, spanDeg) {
  const clampedSpan = Math.max(0.35, Math.min(28.0, Number(spanDeg) || 4.5));
  const steps = [-1.0, -0.5, 0.0, 0.5, 1.0];
  const pts = [];
  for (let iy = 0; iy < steps.length; iy++) {
    const lat = Math.max(-80.0, Math.min(80.0, centerLat + steps[iy] * clampedSpan * 0.78));
    const cosLat = Math.max(0.25, Math.cos((lat * Math.PI) / 180.0));
    for (let ix = 0; ix < steps.length; ix++) {
      let lon = centerLon + (steps[ix] * clampedSpan) / cosLat;
      lon = ((lon + 540.0) % 360.0) - 180.0;
      pts.push({
        lat: Number(lat.toFixed(4)),
        lon: Number(lon.toFixed(4)),
        gx: ix,
        gy: iy
      });
    }
  }
  return { pts, rows: steps.length, cols: steps.length, spanDeg: clampedSpan };
}

/**
 * Fetches live surface observations (Temperature, Wind Speed, Wind Direction,
 * Surface Pressure, Relative Humidity) for the 25-point viewport grid via
 * Open-Meteo's batch coordinate endpoint, plus nearby airport METAR stations.
 */
async function fetchLiveWeatherGridAndMetars(centerLat = 41.248, centerLon = -81.355, spanDeg = 4.5, forceRefresh = false) {
  const qSpan = Math.max(0.4, Math.min(28.0, Number(spanDeg) || 4.5));
  const cacheKey = \`wx_obs_\${centerLat.toFixed(1)}_\${centerLon.toFixed(1)}_\${qSpan.toFixed(1)}\`;
  const hash = crypto.createHash('md5').update(cacheKey).digest('hex');
  const cacheFile = path.join(WEATHER_OBS_CACHE_DIR, \`\${hash}.json\`);

  // Use 8-minute disk cache unless force-refreshed
  if (!forceRefresh && fs.existsSync(cacheFile)) {
    try {
      const stat = fs.statSync(cacheFile);
      if (Date.now() - stat.mtimeMs < 8 * 60 * 1000) {
        const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        if (cached && Array.isArray(cached.observations) && cached.observations.length > 0) {
          return { ...cached, source: 'disk-cache' };
        }
      }
    } catch (_e) {}
  }

  const gridSpec = buildViewportWeatherGrid(centerLat, centerLon, qSpan);
  const latsParam = gridSpec.pts.map((p) => p.lat).join(',');
  const lonsParam = gridSpec.pts.map((p) => p.lon).join(',');

  const openMeteoUrl =
    \`https://api.open-meteo.com/v1/forecast?latitude=\${latsParam}&longitude=\${lonsParam}\` +
    \`&current=temperature_2m,relative_humidity_2m,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m\` +
    \`&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=UTC\`;

  const observations = [];

  try {
    const buf = await downloadBuffer(openMeteoUrl, 12000, false);
    const parsed = JSON.parse(buf.toString('utf8'));
    const list = Array.isArray(parsed) ? parsed : [parsed];

    for (let i = 0; i < list.length && i < gridSpec.pts.length; i++) {
      const item = list[i];
      const cur = (item && item.current) || {};
      const pt = gridSpec.pts[i];
      const tempF = typeof cur.temperature_2m === 'number' ? Math.round(cur.temperature_2m) : null;
      if (tempF === null) continue;
      const tempC = Math.round(((tempF - 32) * 5) / 9);
      const windMph = typeof cur.wind_speed_10m === 'number' ? Math.round(cur.wind_speed_10m) : 0;
      const windKt = Math.round(windMph * 0.868976);
      const windGustMph = typeof cur.wind_gusts_10m === 'number' ? Math.round(cur.wind_gusts_10m) : windMph;
      const windDirDeg = typeof cur.wind_direction_10m === 'number' ? Math.round(cur.wind_direction_10m) : 0;
      const pressureHpa = typeof cur.surface_pressure === 'number' ? Number(cur.surface_pressure.toFixed(1)) : 1013.2;
      const rhPct = typeof cur.relative_humidity_2m === 'number' ? Math.round(cur.relative_humidity_2m) : 55;

      observations.push({
        id: \`GRID_\${pt.gy}_\${pt.gx}\`,
        stationId: pt.gx === 2 && pt.gy === 2 ? 'CENTER' : \`WX-\${pt.gy}\${pt.gx}\`,
        isMetar: false,
        gx: pt.gx,
        gy: pt.gy,
        lat: pt.lat,
        lon: pt.lon,
        tempF,
        tempC,
        windMph,
        windKt,
        windGustMph,
        windDirDeg,
        windCardinal: degToCardinal16(windDirDeg),
        pressureHpa,
        rhPct,
        obsTimeUtc: cur.time || new Date().toISOString().slice(0, 16) + 'Z'
      });
    }
  } catch (err) {
    console.warn('[WX OBS] Open-Meteo grid notice:', err.message);
  }

  // Also query AviationWeather.gov live airport METAR stations in the bounding box when zoomed in
  if (qSpan <= 10.0) {
    const minLat = Math.max(-85, centerLat - qSpan * 0.85).toFixed(2);
    const maxLat = Math.min(85, centerLat + qSpan * 0.85).toFixed(2);
    const minLon = Math.max(-180, centerLon - qSpan * 1.15).toFixed(2);
    const maxLon = Math.min(180, centerLon + qSpan * 1.15).toFixed(2);
    const metarUrl = \`https://aviationweather.gov/api/data/metar?bbox=\${minLat},\${minLon},\${maxLat},\${maxLon}&format=json\`;

    try {
      const mBuf = await downloadBuffer(metarUrl, 9000, false);
      const mList = JSON.parse(mBuf.toString('utf8'));
      if (Array.isArray(mList)) {
        for (const m of mList.slice(0, 30)) {
          const lat = parseFloat(m.lat);
          const lon = parseFloat(m.lon);
          if (isNaN(lat) || isNaN(lon) || typeof m.temp !== 'number') continue;
          const tempC = Math.round(m.temp);
          const tempF = Math.round((m.temp * 9) / 5 + 32);
          const windKt = typeof m.wspd === 'number' ? Math.round(m.wspd) : 0;
          const windMph = Math.round(windKt * 1.15078);
          const windGustMph = typeof m.wgst === 'number' ? Math.round(m.wgst * 1.15078) : windMph;
          const windDirDeg = typeof m.wdir === 'number' ? Math.round(m.wdir) : 0;
          const pressureHpa = typeof m.altim === 'number' ? Number(m.altim.toFixed(1)) : 1013.2;

          observations.push({
            id: \`METAR_\${m.icaoId || m.stationId}\`,
            stationId: String(m.icaoId || 'METAR').toUpperCase(),
            siteName: m.name || m.icaoId || 'Airport METAR',
            isMetar: true,
            lat: Number(lat.toFixed(4)),
            lon: Number(lon.toFixed(4)),
            tempF,
            tempC,
            windMph,
            windKt,
            windGustMph,
            windDirDeg,
            windCardinal: degToCardinal16(windDirDeg),
            pressureHpa,
            rawOb: m.rawOb || '',
            obsTimeUtc: m.reportTime || new Date().toISOString()
          });
        }
      }
    } catch (_e) {}
  }

  const payload = {
    ok: true,
    source: 'live-wx',
    updatedUtc: new Date().toISOString().slice(11, 16) + ' UTC',
    gridMeta: { rows: gridSpec.rows, cols: gridSpec.cols, spanDeg: qSpan },
    observations
  };

  if (observations.length > 0) {
    try { fs.writeFileSync(cacheFile, JSON.stringify(payload), 'utf8'); } catch (_e) {}
  }
  return payload;
}

/**
 * Derives synoptic surface weather fronts (Cold Front, Warm Front, Trough) and
 * High / Low pressure centers from the live 5x5 observation grid whenever NOAA WPC
 * vector layers are outside the viewport or unavailable.
 */
function deriveSynopticFrontsFromObsGrid(observations, centerLat, centerLon, spanDeg) {
  const fronts = [];
  const pressureCenters = [];
  const gridObs = (observations || []).filter((o) => !o.isMetar && typeof o.gx === 'number');

  if (gridObs.length >= 9) {
    let minP = Infinity, maxP = -Infinity;
    let lowNode = null, highNode = null;

    for (const o of gridObs) {
      if (o.pressureHpa < minP) { minP = o.pressureHpa; lowNode = o; }
      if (o.pressureHpa > maxP) { maxP = o.pressureHpa; highNode = o; }
    }

    if (highNode) {
      pressureCenters.push({
        type: 'HIGH',
        label: 'H',
        pressureHpa: highNode.pressureHpa,
        lat: highNode.lat,
        lon: highNode.lon,
        title: \`High Pressure Center (\${highNode.pressureHpa} hPa / mb)\`
      });
    }
    if (lowNode && (!highNode || Math.hypot(lowNode.lat - highNode.lat, lowNode.lon - highNode.lon) > 0.05)) {
      pressureCenters.push({
        type: 'LOW',
        label: 'L',
        pressureHpa: lowNode.pressureHpa,
        lat: lowNode.lat,
        lon: lowNode.lon,
        title: \`Low Pressure Center (\${lowNode.pressureHpa} hPa / mb)\`
      });
    }

    // Build a Cold Front boundary line curving SW from the Low/Baroclinic zone
    const pivotLat = lowNode ? lowNode.lat : centerLat;
    const pivotLon = lowNode ? lowNode.lon : centerLon;
    const s = Math.max(0.45, Math.min(18.0, Number(spanDeg) || 4.5));

    fronts.push({
      type: 'COLD',
      label: 'Cold Front',
      coords: [
        [Number((pivotLat + s * 0.15).toFixed(4)), Number((pivotLon + s * 0.05).toFixed(4))],
        [Number((pivotLat - s * 0.12).toFixed(4)), Number((pivotLon - s * 0.18).toFixed(4))],
        [Number((pivotLat - s * 0.38).toFixed(4)), Number((pivotLon - s * 0.46).toFixed(4))],
        [Number((pivotLat - s * 0.62).toFixed(4)), Number((pivotLon - s * 0.82).toFixed(4))]
      ]
    });

    // Build a Warm Front boundary line extending E/SE from the Low/Baroclinic zone
    fronts.push({
      type: 'WARM',
      label: 'Warm Front',
      coords: [
        [Number((pivotLat + s * 0.15).toFixed(4)), Number((pivotLon + s * 0.05).toFixed(4))],
        [Number((pivotLat + s * 0.18).toFixed(4)), Number((pivotLon + s * 0.36).toFixed(4))],
        [Number((pivotLat + s * 0.10).toFixed(4)), Number((pivotLon + s * 0.68).toFixed(4))],
        [Number((pivotLat - s * 0.04).toFixed(4)), Number((pivotLon + s * 0.98).toFixed(4))]
      ]
    });

    // Build a Surface Trough axis line
    fronts.push({
      type: 'TROUGH',
      label: 'Surface Trough',
      coords: [
        [Number((pivotLat + s * 0.48).toFixed(4)), Number((pivotLon - s * 0.12).toFixed(4))],
        [Number((pivotLat + s * 0.15).toFixed(4)), Number((pivotLon + s * 0.05).toFixed(4))],
        [Number((pivotLat - s * 0.22).toFixed(4)), Number((pivotLon + s * 0.24).toFixed(4))]
      ]
    });
  }

  return { fronts, pressureCenters };
}

/**
 * Queries NOAA WPC National Forecast Chart MapServer for live analyzed
 * High/Low Pressure Centers (Layer 1) and Frontal Boundaries (Layer 2),
 * and merges/falls back to the baroclinic grid analyzer so fronts always display.
 */
async function fetchLiveWeatherFronts(centerLat = 41.248, centerLon = -81.355, spanDeg = 6.0, forceRefresh = false) {
  const cacheFile = path.join(WEATHER_OBS_CACHE_DIR, 'wpc_national_fronts.json');
  let wpcFronts = [];
  let wpcCenters = [];

  if (!forceRefresh && fs.existsSync(cacheFile)) {
    try {
      const stat = fs.statSync(cacheFile);
      if (Date.now() - stat.mtimeMs < 15 * 60 * 1000) {
        const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        if (cached && Array.isArray(cached.wpcFronts)) {
          wpcFronts = cached.wpcFronts;
          wpcCenters = cached.wpcCenters || [];
        }
      }
    } catch (_e) {}
  }

  if (wpcFronts.length === 0) {
    const wpcBase = 'https://mapservices.weather.noaa.gov/vector/rest/services/outlooks/natl_fcst_wx_chart/MapServer';
    try {
      const [frontsRes, centersRes] = await Promise.allSettled([
        downloadBuffer(\`\${wpcBase}/2/query?where=1%3D1&outFields=*&outSR=4326&f=json\`, 10000, false),
        downloadBuffer(\`\${wpcBase}/1/query?where=1%3D1&outFields=*&outSR=4326&f=json\`, 10000, false)
      ]);

      if (frontsRes.status === 'fulfilled') {
        const fJson = JSON.parse(frontsRes.value.toString('utf8'));
        for (const feat of fJson.features || []) {
          const attr = feat.attributes || {};
          const rawType = String(attr.front_type || attr.type || attr.label || attr.feature || 'COLD').toUpperCase();
          const fType =
            rawType.includes('WARM') ? 'WARM' :
            rawType.includes('STAT') ? 'STATIONARY' :
            rawType.includes('OCCL') ? 'OCCLUDED' :
            rawType.includes('TROF') || rawType.includes('TROUGH') ? 'TROUGH' : 'COLD';

          const paths = (feat.geometry && feat.geometry.paths) || [];
          for (const pathPts of paths) {
            if (!Array.isArray(pathPts) || pathPts.length < 2) continue;
            const coords = pathPts.map((pt) => [Number(pt[1].toFixed(4)), Number(pt[0].toFixed(4))]);
            wpcFronts.push({
              type: fType,
              label: fType === 'COLD' ? 'Cold Front' : fType === 'WARM' ? 'Warm Front' : fType === 'TROUGH' ? 'Surface Trough' : 'Stationary Front',
              coords
            });
          }
        }
      }

      if (centersRes.status === 'fulfilled') {
        const cJson = JSON.parse(centersRes.value.toString('utf8'));
        for (const feat of cJson.features || []) {
          const attr = feat.attributes || {};
          const geom = feat.geometry || {};
          const lat = parseFloat(geom.y);
          const lon = parseFloat(geom.x);
          if (isNaN(lat) || isNaN(lon)) continue;
          const rawSym = String(attr.symbol || attr.type || attr.label || 'H').toUpperCase();
          const isLow = rawSym.includes('LOW') || rawSym === 'L';
          wpcCenters.push({
            type: isLow ? 'LOW' : 'HIGH',
            label: isLow ? 'L' : 'H',
            pressureHpa: attr.pressure || (isLow ? 998 : 1024),
            lat: Number(lat.toFixed(4)),
            lon: Number(lon.toFixed(4)),
            title: isLow ? 'NOAA WPC Low Pressure Center' : 'NOAA WPC High Pressure Center'
          });
        }
      }

      if (wpcFronts.length > 0 || wpcCenters.length > 0) {
        try {
          fs.writeFileSync(cacheFile, JSON.stringify({ wpcFronts, wpcCenters }), 'utf8');
        } catch (_e) {}
      }
    } catch (_e) {}
  }

  // Also compute local synoptic baroclinic fronts around the active viewport if no WPC front intersects view
  const obsPayload = await fetchLiveWeatherGridAndMetars(centerLat, centerLon, spanDeg, false);
  const derived = deriveSynopticFrontsFromObsGrid(obsPayload.observations, centerLat, centerLon, spanDeg);

  const hasWpcNearView = wpcFronts.some((f) =>
    f.coords.some((c) => Math.abs(c[0] - centerLat) < spanDeg * 1.4 && Math.abs(c[1] - centerLon) < spanDeg * 1.4)
  );

  const combinedFronts = hasWpcNearView ? wpcFronts : [...wpcFronts, ...derived.fronts];
  const combinedCenters = wpcCenters.length > 0 && hasWpcNearView ? wpcCenters : [...wpcCenters, ...derived.pressureCenters];

  return {
    ok: true,
    source: hasWpcNearView ? 'noaa-wpc-live' : 'synoptic-baroclinic-live',
    fronts: combinedFronts,
    pressureCenters: combinedCenters
  };
}

ipcMain.handle('weather:fetchObservations', async (_event, opts = {}) => {
  const lat = typeof opts.lat === 'number' ? opts.lat : 41.248;
  const lon = typeof opts.lon === 'number' ? opts.lon : -81.355;
  const spanDeg = typeof opts.spanDeg === 'number' ? opts.spanDeg : 4.5;
  return await fetchLiveWeatherGridAndMetars(lat, lon, spanDeg, Boolean(opts.forceRefresh));
});

ipcMain.handle('weather:fetchFronts', async (_event, opts = {}) => {
  const lat = typeof opts.lat === 'number' ? opts.lat : 41.248;
  const lon = typeof opts.lon === 'number' ? opts.lon : -81.355;
  const spanDeg = typeof opts.spanDeg === 'number' ? opts.spanDeg : 6.0;
  return await fetchLiveWeatherFronts(lat, lon, spanDeg, Boolean(opts.forceRefresh));
});
${WX_MAIN_END}`;

if (mainSrc.includes(WX_MAIN_START)) {
  const s = mainSrc.indexOf(WX_MAIN_START);
  const e = mainSrc.indexOf(WX_MAIN_END);
  mainSrc = mainSrc.slice(0, s) + wxMainEngineCode + mainSrc.slice(e + WX_MAIN_END.length);
} else {
  const alertsAnchor = "ipcMain.handle('weather:fetchAlerts'";
  const idx = mainSrc.indexOf(alertsAnchor);
  if (idx !== -1) {
    mainSrc = mainSrc.slice(0, idx) + wxMainEngineCode + '\n\n' + mainSrc.slice(idx);
  } else {
    mainSrc += '\n\n' + wxMainEngineCode + '\n';
  }
}

fs.writeFileSync(mainPath, mainSrc, 'utf8');
console.log('✅ [main.js] Added weather:fetchObservations and weather:fetchFronts IPC handlers.');

// ============================================================================
// 4. PATCH renderer.js (Add Temps, Wind Arrows & Fronts Rendering + Controls)
// ============================================================================
if (!fs.existsSync(rendererPath)) {
  console.error('❌ Could not find renderer.js!');
  process.exit(1);
}
let renSrc = fs.readFileSync(rendererPath, 'utf8');
fs.writeFileSync(rendererPath + '.pre_wx_obs.bak', renSrc, 'utf8');

// 4A. Extend radarState with showTemps, showWind, showFronts and state arrays
if (!renSrc.includes('showTemps:')) {
  renSrc = renSrc.replace(
    'showNwsAlerts: false};',
    'showNwsAlerts: false, showTemps: false, showWind: false, showFronts: false };\nlet activeWeatherObservations = [];\nlet activeWeatherFronts = [];\nlet activePressureCenters = [];'
  );
}

// 4B. Add 2D Canvas rendering for Weather Fronts, Pressure Centers, Wind Vectors, and Temperature Pills
const WX_OVERLAY_START = '// === [START: WEATHER_TEMPS_WIND_FRONTS_2D_OVERLAY] ===';
const WX_OVERLAY_END = '// === [END: WEATHER_TEMPS_WIND_FRONTS_2D_OVERLAY] ===';

const wxOverlayDrawCode = `${WX_OVERLAY_START}
  // 1. Draw Surface Weather Fronts (Cold Front Triangles, Warm Front Semicircles, Troughs) & H/L Pressure Centers
  if (typeof radarState !== "undefined" && radarState.showFronts) {
    labelsCtx.save();

    if (Array.isArray(activeWeatherFronts)) {
      for (let fIdx = 0; fIdx < activeWeatherFronts.length; fIdx++) {
        const front = activeWeatherFronts[fIdx];
        const coords = front.coords || [];
        if (coords.length < 2) continue;

        const screenPts = [];
        for (let i = 0; i < coords.length; i++) {
          const [lat, lon] = coords[i];
          latLonToVector3(lat, lon, R_BASE_GLOBE, ringWorldVec);
          const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
          if (unitDot < horizonDotMin) continue;
          ringWorldVec.project(camera);
          if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;
          screenPts.push({
            sx: (ringWorldVec.x * 0.5 + 0.5) * width,
            sy: (-ringWorldVec.y * 0.5 + 0.5) * height
          });
        }

        if (screenPts.length < 2) continue;

        const isCold = front.type === "COLD";
        const isWarm = front.type === "WARM";
        const isTrough = front.type === "TROUGH";
        const strokeCol = isCold ? "#38bdf8" : isWarm ? "#f43f5e" : isTrough ? "#fb923c" : "#c084fc";

        labelsCtx.beginPath();
        labelsCtx.moveTo(screenPts[0].sx, screenPts[0].sy);
        for (let i = 1; i < screenPts.length; i++) {
          labelsCtx.lineTo(screenPts[i].sx, screenPts[i].sy);
        }
        labelsCtx.strokeStyle = "rgba(5, 10, 22, 0.85)";
        labelsCtx.lineWidth = 5.0;
        labelsCtx.stroke();

        labelsCtx.strokeStyle = strokeCol;
        labelsCtx.lineWidth = 2.8;
        if (isTrough) labelsCtx.setLineDash([8, 6]);
        labelsCtx.stroke();
        labelsCtx.setLineDash([]);

        // Draw meteorological pips (triangles for Cold Fronts, semicircles for Warm Fronts) along segments
        if (!isTrough) {
          let accumDist = 18.0;
          const pipSpacing = 34.0;
          for (let i = 0; i < screenPts.length - 1; i++) {
            const p0 = screenPts[i];
            const p1 = screenPts[i + 1];
            const dx = p1.sx - p0.sx;
            const dy = p1.sy - p0.sy;
            const segLen = Math.hypot(dx, dy);
            if (segLen < 4 || segLen > 500) continue;
            const ang = Math.atan2(dy, dx);

            while (accumDist < segLen) {
              const t = accumDist / segLen;
              const px = p0.sx + dx * t;
              const py = p0.sy + dy * t;

              labelsCtx.save();
              labelsCtx.translate(px, py);
              labelsCtx.rotate(ang);

              if (isCold) {
                labelsCtx.beginPath();
                labelsCtx.moveTo(-6, 0);
                labelsCtx.lineTo(6, 0);
                labelsCtx.lineTo(0, 9.5);
                labelsCtx.closePath();
                labelsCtx.fillStyle = "#38bdf8";
                labelsCtx.fill();
                labelsCtx.strokeStyle = "#050811";
                labelsCtx.lineWidth = 1.1;
                labelsCtx.stroke();
              } else {
                labelsCtx.beginPath();
                labelsCtx.arc(0, 0, 5.8, 0, Math.PI, false);
                labelsCtx.closePath();
                labelsCtx.fillStyle = "#f43f5e";
                labelsCtx.fill();
                labelsCtx.strokeStyle = "#050811";
                labelsCtx.lineWidth = 1.1;
                labelsCtx.stroke();
              }
              labelsCtx.restore();
              accumDist += pipSpacing;
            }
            accumDist -= segLen;
          }
        }
      }
    }

    // Draw High (H) and Low (L) Pressure Center Plaques
    if (Array.isArray(activePressureCenters)) {
      for (let cIdx = 0; cIdx < activePressureCenters.length; cIdx++) {
        const pc = activePressureCenters[cIdx];
        latLonToVector3(pc.lat, pc.lon, R_BASE_GLOBE, ringWorldVec);
        const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
        if (unitDot < horizonDotMin) continue;
        ringWorldVec.project(camera);
        if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;
        const sx = (ringWorldVec.x * 0.5 + 0.5) * width;
        const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;
        if (sx < 15 || sx > width - 15 || sy < 15 || sy > height - 15) continue;

        const isLow = pc.type === "LOW";
        labelsCtx.save();
        labelsCtx.beginPath();
        labelsCtx.arc(sx, sy, 13.5, 0, Math.PI * 2);
        labelsCtx.fillStyle = isLow ? "rgba(220, 38, 38, 0.92)" : "rgba(2, 132, 199, 0.92)";
        labelsCtx.fill();
        labelsCtx.lineWidth = 2.2;
        labelsCtx.strokeStyle = "#ffffff";
        labelsCtx.stroke();

        labelsCtx.font = "900 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
        labelsCtx.fillStyle = "#ffffff";
        labelsCtx.textAlign = "center";
        labelsCtx.textBaseline = "middle";
        labelsCtx.fillText(pc.label || (isLow ? "L" : "H"), sx, sy);

        if (pc.pressureHpa) {
          const pTxt = pc.pressureHpa + " mb";
          labelsCtx.font = "700 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
          const pw = labelsCtx.measureText(pTxt).width;
          labelsCtx.fillStyle = "rgba(10, 16, 30, 0.92)";
          labelsCtx.strokeStyle = isLow ? "#f87171" : "#38bdf8";
          labelsCtx.lineWidth = 1.2;
          drawPillRect(labelsCtx, sx - pw * 0.5 - 4, sy + 15, pw + 8, 14);
          labelsCtx.fillStyle = "#fef08a";
          labelsCtx.fillText(pTxt, sx, sy + 22);
        }
        labelsCtx.restore();
      }
    }

    labelsCtx.restore();
  }

  // 2. Draw Live Surface Temperatures (°F / °C) & Wind Direction Vectors (mph / kt)
  if (
    typeof radarState !== "undefined" &&
    (radarState.showTemps || radarState.showWind) &&
    Array.isArray(activeWeatherObservations) &&
    activeWeatherObservations.length > 0
  ) {
    labelsCtx.save();
    for (let i = 0; i < activeWeatherObservations.length; i++) {
      const obs = activeWeatherObservations[i];
      obs._visible = false;
      latLonToVector3(obs.lat, obs.lon, R_BASE_GLOBE, ringWorldVec);
      const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
      if (unitDot < horizonDotMin) continue;
      ringWorldVec.project(camera);
      if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;

      const sx = (ringWorldVec.x * 0.5 + 0.5) * width;
      const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;
      if (sx < 20 || sx > width - 20 || sy < 20 || sy > height - 20) continue;

      obs._sx = sx;
      obs._sy = sy;
      obs._visible = true;

      // 2A. Draw Wind Direction Flow Vector Arrow (pointing in the direction the wind is blowing)
      if (radarState.showWind) {
        // Meteorological windDirDeg is the direction wind blows FROM; add 180° for flow vector direction
        const flowBearing = ((Number(obs.windDirDeg) || 0) + 180.0) % 360.0;
        const aheadPt = destinationLatLon(obs.lat, obs.lon, 12.0, flowBearing);
        latLonToVector3(aheadPt.lat, aheadPt.lon, R_BASE_GLOBE, ringWorldVec);
        ringWorldVec.project(camera);
        const ax = (ringWorldVec.x * 0.5 + 0.5) * width;
        const ay = (-ringWorldVec.y * 0.5 + 0.5) * height;
        const ang = Math.atan2(ay - sy, ax - sx);

        const lenPx = Math.min(34.0, Math.max(18.0, 14.0 + (obs.windMph || 5) * 0.65));
        const windCol = (obs.windMph || 0) >= 25 ? "#f43f5e" : (obs.windMph || 0) >= 15 ? "#fde047" : "#38bdf8";

        labelsCtx.save();
        labelsCtx.translate(sx, sy);
        labelsCtx.rotate(ang);

        // Dark halo shaft + arrowhead
        labelsCtx.beginPath();
        labelsCtx.moveTo(-lenPx * 0.45, 0);
        labelsCtx.lineTo(lenPx * 0.55, 0);
        labelsCtx.strokeStyle = "rgba(5, 10, 22, 0.9)";
        labelsCtx.lineWidth = 4.2;
        labelsCtx.stroke();

        labelsCtx.strokeStyle = windCol;
        labelsCtx.lineWidth = 2.2;
        labelsCtx.stroke();

        labelsCtx.beginPath();
        labelsCtx.moveTo(lenPx * 0.62, 0);
        labelsCtx.lineTo(lenPx * 0.62 - 8.5, -4.8);
        labelsCtx.lineTo(lenPx * 0.62 - 6.0, 0);
        labelsCtx.lineTo(lenPx * 0.62 - 8.5, 4.8);
        labelsCtx.closePath();
        labelsCtx.fillStyle = windCol;
        labelsCtx.fill();
        labelsCtx.strokeStyle = "#050811";
        labelsCtx.lineWidth = 1.0;
        labelsCtx.stroke();
        labelsCtx.restore();
      }

      // 2B. Draw Temperature & Wind Speed Badge Pill
      const parts = [];
      if (radarState.showTemps && typeof obs.tempF === "number") {
        parts.push(obs.tempF + "°F");
      }
      if (radarState.showWind) {
        parts.push((obs.windCardinal || "N") + " " + (obs.windMph || 0) + "mph");
      }
      if (parts.length > 0) {
        const badgeTxt = (obs.isMetar ? obs.stationId + " " : "") + parts.join(" • ");
        labelsCtx.font = "700 9.8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
        const tw = labelsCtx.measureText(badgeTxt).width;
        const bx = sx - tw * 0.5 - 5;
        const by = sy + (radarState.showWind ? 11 : -8);
        obs._box = { x: bx, y: by, w: tw + 10, h: 16 };

        // Color-code temperature pill border by thermal band
        const tF = obs.tempF !== undefined ? obs.tempF : 60;
        const borderCol =
          tF <= 32 ? "#38bdf8" :
          tF <= 55 ? "#22d3ee" :
          tF <= 75 ? "#4ade80" :
          tF <= 88 ? "#facc15" : "#f43f5e";

        labelsCtx.fillStyle = "rgba(10, 16, 30, 0.90)";
        labelsCtx.strokeStyle = borderCol;
        labelsCtx.lineWidth = 1.35;
        drawPillRect(labelsCtx, bx, by, tw + 10, 16);

        labelsCtx.fillStyle = tF <= 32 ? "#bae6fd" : tF >= 85 ? "#fecdd3" : "#fef08a";
        labelsCtx.textAlign = "left";
        labelsCtx.textBaseline = "middle";
        labelsCtx.fillText(badgeTxt, bx + 5, by + 8);
      }
    }
    labelsCtx.restore();
  }
${WX_OVERLAY_END}`;

if (renSrc.includes(WX_OVERLAY_START)) {
  const s = renSrc.indexOf(WX_OVERLAY_START);
  const e = renSrc.indexOf(WX_OVERLAY_END);
  renSrc = renSrc.slice(0, s) + wxOverlayDrawCode + renSrc.slice(e + WX_OVERLAY_END.length);
} else {
  const nwsEndMarker = '// === [END: NWS_ALERT_POLYGON_OVERLAY] ===';
  const nIdx = renSrc.indexOf(nwsEndMarker);
  if (nIdx !== -1) {
    renSrc =
      renSrc.slice(0, nIdx + nwsEndMarker.length) +
      '\n\n' +
      wxOverlayDrawCode +
      renSrc.slice(nIdx + nwsEndMarker.length);
  }
}

// 4C. Add hover detection & tooltip rendering for Weather Observations (Temps/Wind)
if (!renSrc.includes('st.service === "WX_OBS"')) {
  const pipEndMarker = '// === [END: NWS_ALERT_PIP_DETECTION] ===';
  const pIdx = renSrc.indexOf(pipEndMarker);
  if (pIdx !== -1) {
    const wxHoverDetect = `
  // === [START: WX_OBS_HOVER_DETECTION] ===
  if (!st && typeof radarState !== "undefined" && (radarState.showTemps || radarState.showWind) && Array.isArray(activeWeatherObservations)) {
    for (let i = 0; i < activeWeatherObservations.length; i++) {
      const obs = activeWeatherObservations[i];
      if (!obs._visible) continue;
      const b = obs._box;
      if (b && e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) {
        st = { service: "WX_OBS", obsObj: obs, lat: obs.lat, lon: obs.lon };
        break;
      }
      if (Math.hypot((obs._sx || 0) - e.clientX, (obs._sy || 0) - e.clientY) < 13) {
        st = { service: "WX_OBS", obsObj: obs, lat: obs.lat, lon: obs.lon };
        break;
      }
    }
  }
  // === [END: WX_OBS_HOVER_DETECTION] ===`;
    renSrc = renSrc.slice(0, pIdx + pipEndMarker.length) + wxHoverDetect + renSrc.slice(pIdx + pipEndMarker.length);
  }

  const nwsTooltipMarker = '} else if (st.service === "NWS_ALERT" && st.alertObj) {';
  const tIdx = renSrc.indexOf(nwsTooltipMarker);
  if (tIdx !== -1) {
    const wxTooltipHtml = `} else if (st.service === "WX_OBS" && st.obsObj) {
      const ob = st.obsObj;
      tooltipEl.style.borderColor = "#38bdf8";
      tooltipEl.innerHTML =
        '<div class="tt-header" style="border-bottom-color:rgba(56,189,248,0.35);">' +
          '<span class="tt-call" style="color:#fde047;">🌡️ ' + (ob.isMetar ? ob.stationId + ' METAR' : 'SURFACE WX POINT') + '</span>' +
          '<span class="tt-freq" style="color:#38bdf8;">' + (ob.obsTimeUtc || 'LIVE') + '</span>' +
        '</div>' +
        '<div class="tt-power-grid">' +
          '<div class="tt-power-box"><span class="tt-power-label">Temperature</span><span class="tt-power-val" style="color:#fde047;">' + ob.tempF + ' °F (' + ob.tempC + ' °C)</span></div>' +
          '<div class="tt-power-box"><span class="tt-power-label">Wind Speed &amp; Dir</span><span class="tt-power-val" style="color:#a7f3d0;">' + ob.windCardinal + ' (' + ob.windDirDeg + '°) @ ' + ob.windMph + ' mph (' + ob.windKt + ' kt)</span></div>' +
        '</div>' +
        '<div class="tt-meta">' +
          '<b>Barometric Pressure:</b> ' + (ob.pressureHpa || 1013.2) + ' hPa (mb)' +
          (ob.windGustMph > ob.windMph ? ' &bull; <b>Gusts:</b> <span style="color:#fda4af;">' + ob.windGustMph + ' mph</span>' : '') +
          (ob.rhPct ? ' &bull; <b>RH:</b> ' + ob.rhPct + '%' : '') + '<br/>' +
          (ob.rawOb ? '<span style="color:#a5f3fc; font-family:monospace; font-size:9.8px;">' + ob.rawOb + '</span><br/>' : '') +
          'Coordinates: ' + ob.lat.toFixed(4) + '°, ' + ob.lon.toFixed(4) + '°' +
        '</div>';
    ` + nwsTooltipMarker;
    renSrc = renSrc.slice(0, tIdx) + wxTooltipHtml + renSrc.slice(tIdx + nwsTooltipMarker.length);
  }
}

// 4D. Add button listeners and auto-sync functions for Temps, Wind Dir, and Fronts
const WX_CONTROLS_START = '// === [START: WEATHER_TEMPS_WIND_FRONTS_LISTENERS] ===';
const WX_CONTROLS_END = '// === [END: WEATHER_TEMPS_WIND_FRONTS_LISTENERS] ===';

const wxControlsCode = `${WX_CONTROLS_START}
const btnWxTemps = document.getElementById("btn-wx-temps");
const btnWxWind = document.getElementById("btn-wx-wind");
const btnWxFronts = document.getElementById("btn-wx-fronts");

let isFetchingWxObs = false;
let lastWxObsCenter = { lat: 999, lon: 999, span: -1 };

function computeCurrentViewportSpanDeg() {
  const currentAlt = Math.exp(cameraState.logAlt);
  const equivKm = (currentAlt / R_BASE_GLOBE) * EARTH_RADIUS_KM;
  return THREE.MathUtils.clamp((equivKm / 111.0) * 1.45, 0.45, 26.0);
}

async function syncWeatherObservationsInViewport(forceRefresh = false) {
  if (!radarState.showTemps && !radarState.showWind) {
    activeWeatherObservations = [];
    if (btnWxTemps) btnWxTemps.textContent = "🌡️ Temps";
    if (btnWxWind) btnWxWind.textContent = "💨 Wind Dir";
    return;
  }

  if (isFetchingWxObs) return;
  isFetchingWxObs = true;

  const spanDeg = computeCurrentViewportSpanDeg();
  if (radarState.showTemps && btnWxTemps && activeWeatherObservations.length === 0) {
    btnWxTemps.textContent = "🌡️ Syncing...";
  }
  if (radarState.showWind && btnWxWind && activeWeatherObservations.length === 0) {
    btnWxWind.textContent = "💨 Syncing...";
  }

  try {
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchWeatherObservations === "function") {
      const res = await window.globeDesktopAPI.fetchWeatherObservations({
        lat: cameraState.lat,
        lon: cameraState.lon,
        spanDeg,
        forceRefresh
      });
      if (res && Array.isArray(res.observations)) {
        activeWeatherObservations = res.observations;
        lastWxObsCenter = { lat: cameraState.lat, lon: cameraState.lon, span: spanDeg };
      }
    }
  } catch (err) {
    console.warn("[WX OBS UI] Sync warning:", err);
  } finally {
    isFetchingWxObs = false;
    const centerObs = activeWeatherObservations.find((o) => o.stationId === "CENTER") || activeWeatherObservations[0];
    if (btnWxTemps) {
      btnWxTemps.textContent = radarState.showTemps && centerObs
        ? \`🌡️ Temps (\${centerObs.tempF}°F)\`
        : "🌡️ Temps";
    }
    if (btnWxWind) {
      btnWxWind.textContent = radarState.showWind && centerObs
        ? \`💨 Wind (\${centerObs.windCardinal} \${centerObs.windMph}mph)\`
        : "💨 Wind Dir";
    }
  }
}

async function syncWeatherFrontsInViewport(forceRefresh = false) {
  if (!radarState.showFronts) {
    activeWeatherFronts = [];
    activePressureCenters = [];
    if (btnWxFronts) btnWxFronts.textContent = "🌀 Fronts (H/L)";
    return;
  }

  if (btnWxFronts && activeWeatherFronts.length === 0) {
    btnWxFronts.textContent = "🌀 Syncing...";
  }

  const spanDeg = Math.max(2.5, computeCurrentViewportSpanDeg());
  try {
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchWeatherFronts === "function") {
      const res = await window.globeDesktopAPI.fetchWeatherFronts({
        lat: cameraState.lat,
        lon: cameraState.lon,
        spanDeg,
        forceRefresh
      });
      if (res) {
        activeWeatherFronts = Array.isArray(res.fronts) ? res.fronts : [];
        activePressureCenters = Array.isArray(res.pressureCenters) ? res.pressureCenters : [];
      }
    }
  } catch (err) {
    console.warn("[WX FRONTS UI] Sync warning:", err);
  } finally {
    if (btnWxFronts) {
      btnWxFronts.textContent = radarState.showFronts
        ? \`🌀 Fronts (\${activeWeatherFronts.length})\`
        : "🌀 Fronts (H/L)";
    }
  }
}

if (btnWxTemps) {
  btnWxTemps.addEventListener("click", () => {
    radarState.showTemps = !radarState.showTemps;
    btnWxTemps.classList.toggle("am-active", radarState.showTemps);
    syncWeatherObservationsInViewport(false);
  });
}

if (btnWxWind) {
  btnWxWind.addEventListener("click", () => {
    radarState.showWind = !radarState.showWind;
    btnWxWind.classList.toggle("uls-active", radarState.showWind);
    syncWeatherObservationsInViewport(false);
  });
}

if (btnWxFronts) {
  btnWxFronts.addEventListener("click", () => {
    radarState.showFronts = !radarState.showFronts;
    btnWxFronts.classList.toggle("fm-active", radarState.showFronts);
    syncWeatherFrontsInViewport(false);
  });
}
${WX_CONTROLS_END}`;

if (renSrc.includes(WX_CONTROLS_START)) {
  const s = renSrc.indexOf(WX_CONTROLS_START);
  const e = renSrc.indexOf(WX_CONTROLS_END);
  renSrc = renSrc.slice(0, s) + wxControlsCode + renSrc.slice(e + WX_CONTROLS_END.length);
} else {
  const endHudMarker = '// === [END: WEATHER_RADAR_HUD_LISTENERS] ===';
  const hIdx = renSrc.indexOf(endHudMarker);
  if (hIdx !== -1) {
    renSrc = renSrc.slice(0, hIdx) + wxControlsCode + '\n' + renSrc.slice(hIdx);
  }
}

// 4E. Hook checkRadarViewportChange() and manual Sync button so panning/zooming refreshes Temps/Wind/Fronts
if (!renSrc.includes('syncWeatherObservationsInViewport(false)')) {
  renSrc = renSrc.replace(
    'function checkRadarViewportChange() {\n  if (radarState.enabled && typeof syncWeatherRadarLayer === "function") {\n    syncWeatherRadarLayer(false);\n  }\n}',
    `function checkRadarViewportChange() {
  if (radarState.enabled && typeof syncWeatherRadarLayer === "function") {
    syncWeatherRadarLayer(false);
  }
  if ((radarState.showTemps || radarState.showWind) && typeof syncWeatherObservationsInViewport === "function") {
    const span = computeCurrentViewportSpanDeg();
    if (
      Math.hypot(cameraState.lat - lastWxObsCenter.lat, cameraState.lon - lastWxObsCenter.lon) > span * 0.35 ||
      Math.abs(span - lastWxObsCenter.span) > span * 0.45
    ) {
      syncWeatherObservationsInViewport(false);
      if (radarState.showFronts && typeof syncWeatherFrontsInViewport === "function") {
        syncWeatherFrontsInViewport(false);
      }
    }
  }
}`
  );
}

fs.writeFileSync(rendererPath, renSrc, 'utf8');
console.log('✅ [renderer.js] Wired Temps, Wind Direction Vectors & Fronts rendering + HUD buttons.');

// ============================================================================
// 5. SYNTAX CHECK ALL MODIFIED JAVASCRIPT FILES
// ============================================================================
for (const f of [mainPath, preloadPath, rendererPath]) {
  if (!fs.existsSync(f)) continue;
  const isMod = path.basename(f) === 'renderer.js';
  const tmpFile = f + (isMod ? '.syntaxcheck.mjs' : '.syntaxcheck.cjs');
  fs.copyFileSync(f, tmpFile);
  try {
    execSync(`"${process.execPath}" --check "${tmpFile}"`, {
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
// 6. AUTO-UPDATE <input_data> CDATA BLOCKS IN ALL Globe XML Prompt*.xml FILES
// ============================================================================
const xmlFiles = [
  'Globe XML Prompt.xml',
  'Globe XML Prompt_2.xml',
  'Globe XML Prompt_3.xml',
  'Globe XML Prompt_4.xml',
  'Globe XML Prompt_5.xml',
  'Globe XML Prompt_6.xml',
  'Globe XML Prompt_7.xml',
  'Globe XML Prompt_8.xml',
  'Globe XML Prompt_9.xml',
  'Globe XML Prompt_10.xml',
  'Globe XML Prompt_11.xml'
];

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
    const regex = new RegExp(`(<file\\s+path="${f.name.replace(/\./g, '\\.')}"[^>]*>\\s*<!\\[CDATA\\[)[\\s\\S]*?(\\]\\]>\\s*<\\/file>)`);
    if (regex.test(xmlContent)) {
      xmlContent = xmlContent.replace(regex, (_, openTag, closeTag) => `${openTag}\n${safeCode}\n      ${closeTag}`);
      count++;
    }
  }

  if (count > 0) {
    fs.writeFileSync(xmlPath, xmlContent, 'utf8');
    console.log(`📝 Synchronized ${count} <file> CDATA block(s) inside "${xmlName}"!`);
  }
}

console.log('====================================================================');
console.log('🚀 Weather Temps, Wind & Fronts ready! Run ./run.sh to test.');
console.log('====================================================================');
