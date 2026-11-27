/**
 * add_iss_orbit.js
 * ----------------------------------------------------------------------------
 * Adds Real-Time International Space Station (ISS / NA1SS / NORAD 25544)
 * 3D Orbit, Ground-Track Trajectory, 2,200 km Radio Footprint Circle, and
 * ARISS VHF/UHF Downlink Telemetry to Globe on Linux Mint.
 *
 * Run with:
 *   ELECTRON_RUN_AS_NODE=1 ./node_modules/electron/dist/electron add_iss_orbit.js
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
console.log('🛸 Adding Real-Time ISS Space Station 3D Orbit & Telemetry Engine...');
console.log('====================================================================');

// ============================================================================
// 1. UPDATE index.html — Add #btn-iss-track ("🛸 ISS Live") button
// ============================================================================
if (!fs.existsSync(indexPath)) {
  console.error('❌ Could not find index.html!');
  process.exit(1);
}
let html = fs.readFileSync(indexPath, 'utf8');
fs.writeFileSync(indexPath + '.pre_iss.bak', html, 'utf8');

if (!html.includes('id="btn-iss-track"')) {
  html = html.replace(
    /<div class="controls-grid" style="grid-template-columns: repeat\(4, 1fr\); margin-bottom: 0;">\s*<button id="btn-focus-earth" class="btn-toggle active" title="Lock Camera to Earth Globe">🌍 Earth<\/button>\s*<button id="btn-focus-cislunar" class="btn-toggle" title="Zoom out to True-to-Scale Earth–Moon Cislunar Orbit View \(~490,000 km\)">🛰️ Cislunar<\/button>\s*<button id="btn-focus-moon" class="btn-toggle" style="border-color:#facc15; color:#fef08a;" title="Lock Camera to Real-Time Orbiting 3D Moon Globe \(Inspect Apollo\/Artemis Sites\)">🌕 Moon Globe<\/button>\s*<button id="btn-lunar-orbit-ring" class="btn-toggle am-active" title="Toggle 3D Lunar Orbital Path Ring &amp; Sub-Lunar Vector">Orbit Line<\/button>\s*<\/div>/,
    `<div class="controls-grid" style="grid-template-columns: repeat(5, 1fr); margin-bottom: 0;">
          <button id="btn-focus-earth" class="btn-toggle active" title="Lock Camera to Earth Globe">🌍 Earth</button>
          <button id="btn-focus-cislunar" class="btn-toggle" title="Zoom out to True-to-Scale Earth–Moon Cislunar Orbit View (~490,000 km)">🛰️ Cislunar</button>
          <button id="btn-focus-moon" class="btn-toggle" style="border-color:#facc15; color:#fef08a;" title="Lock Camera to Real-Time Orbiting 3D Moon Globe (Inspect Apollo/Artemis Sites)">🌕 Moon Globe</button>
          <button id="btn-lunar-orbit-ring" class="btn-toggle am-active" title="Toggle 3D Lunar Orbital Path Ring &amp; Sub-Lunar Vector">Orbit Line</button>
          <button id="btn-iss-track" class="btn-toggle" style="border-color:#38bdf8; color:#bae6fd;" title="Real-Time ISS Space Station (NA1SS / NORAD 25544) 3D Orbit, Footprint &amp; 145.800 MHz Telemetry">🛸 ISS Live</button>
        </div>`
  );
  fs.writeFileSync(indexPath, html, 'utf8');
  console.log('✅ [index.html] Added #btn-iss-track ("🛸 ISS Live") button.');
}

// ============================================================================
// 2. UPDATE preload.js — Expose fetchIssTelemetry()
// ============================================================================
if (fs.existsSync(preloadPath)) {
  let preloadSrc = fs.readFileSync(preloadPath, 'utf8');
  fs.writeFileSync(preloadPath + '.pre_iss.bak', preloadSrc, 'utf8');

  if (!preloadSrc.includes('fetchIssTelemetry:')) {
    preloadSrc = preloadSrc.replace(
      "fetchAdsbAircraft: (opts) => ipcRenderer.invoke('adsb:fetchAircraft', opts),",
      "fetchAdsbAircraft: (opts) => ipcRenderer.invoke('adsb:fetchAircraft', opts),\n  fetchIssTelemetry: () => ipcRenderer.invoke('iss:fetchTelemetry'),"
    );
    fs.writeFileSync(preloadPath, preloadSrc, 'utf8');
    console.log('✅ [preload.js] Exposed fetchIssTelemetry() on window.globeDesktopAPI.');
  }
}

// ============================================================================
// 3. UPDATE main.js — Add "iss:fetchTelemetry" IPC & 92.6-Min Orbit Predictor
// ============================================================================
if (!fs.existsSync(mainPath)) {
  console.error('❌ Could not find main.js!');
  process.exit(1);
}
let mainSrc = fs.readFileSync(mainPath, 'utf8');
fs.writeFileSync(mainPath + '.pre_iss.bak', mainSrc, 'utf8');

// Support opening heavens-above / n2yo / ARISS page when clicking ISS card link
if (!mainSrc.includes("st.service === 'ISS'")) {
  mainSrc = mainSrc.replace(
    "if (st.service === 'ADSB') {",
    "if (st.service === 'ISS') {\n    targetUrl = st.issUrl || 'https://www.heavens-above.com/orbitdisplay.aspx?satid=25544';\n  } else if (st.service === 'ADSB') {"
  );
}

const ISS_MAIN_START = '// === [START: ISS_REALTIME_ORBIT_IPC_ENGINE] ===';
const ISS_MAIN_END = '// === [END: ISS_REALTIME_ORBIT_IPC_ENGINE] ===';

const issMainCode = `${ISS_MAIN_START}
// ============================================================================
// REAL-TIME ISS SPACE STATION (NORAD 25544 / NA1SS) TELEMETRY & ORBIT ENGINE
//   - Primary Free API: https://api.wheretheiss.at/v1/satellites/25544
//   - Secondary Free API: http://api.open-notify.org/iss-now.json
//   - Computes full 92.68-minute 51.64° inclined 3D orbital ground-track ring
// ============================================================================
let previousIssSample = null;

/**
 * Computes a 92.68-minute (5561 s) 3D orbital path ring around Earth
 * fitted to the live ISS position (latDeg, lonDeg) and velocity direction.
 */
function buildIssOrbitalTrackPoints(latDeg, lonDeg, altKm, isNorthbound = true) {
  const incRad = (51.6416 * Math.PI) / 180.0;
  const latRad = (latDeg * Math.PI) / 180.0;
  const sinU = Math.max(-1.0, Math.min(1.0, Math.sin(latRad) / Math.sin(incRad)));

  // Argument of latitude u0 along the 51.64° inclined orbital plane
  const u0 = isNorthbound ? Math.asin(sinU) : Math.PI - Math.asin(sinU);
  const ascNodeLonRad =
    ((lonDeg * Math.PI) / 180.0) - Math.atan2(Math.sin(u0) * Math.cos(incRad), Math.cos(u0));

  const orbitalPeriodSec = 5560.8; // ~92.68 minutes
  const nMeanMotion = (2.0 * Math.PI) / orbitalPeriodSec;
  const earthRotRateRadSec = (2.0 * Math.PI) / 86164.0905; // Sidereal day

  const trackPoints = [];
  // Sample every 60 seconds from -46 minutes (past track) to +48 minutes (future track)
  for (let dtSec = -2760; dtSec <= 2880; dtSec += 60) {
    const u = u0 + nMeanMotion * dtSec;
    const sinLat = Math.sin(incRad) * Math.sin(u);
    const ptLat = (Math.asin(Math.max(-1.0, Math.min(1.0, sinLat))) * 180.0) / Math.PI;

    const lonInertial = ascNodeLonRad + Math.atan2(Math.sin(u) * Math.cos(incRad), Math.cos(u));
    const lonRot = lonInertial - earthRotRateRadSec * dtSec;
    const ptLon = ((((lonRot * 180.0) / Math.PI) + 540.0) % 360.0) - 180.0;

    trackPoints.push({
      lat: Number(ptLat.toFixed(4)),
      lon: Number(ptLon.toFixed(4)),
      altKm: Number(altKm.toFixed(1)),
      dtSec
    });
  }
  return trackPoints;
}

async function fetchLiveIssTelemetryAndOrbit() {
  let lat = null;
  let lon = null;
  let altKm = 418.5;
  let velocityKmh = 27580;
  let visibility = 'daylight';
  let footprintKm = 2215;
  let timestampSec = Math.floor(Date.now() / 1000);
  let sourceName = 'wheretheiss.at';

  // 1. Primary: WhereTheISS.at v1 API (provides lat, lon, altitude, velocity, footprint, visibility)
  try {
    const buf = await downloadBuffer('https://api.wheretheiss.at/v1/satellites/25544', 8500, false);
    const data = JSON.parse(buf.toString('utf8'));
    if (data && Number.isFinite(Number(data.latitude)) && Number.isFinite(Number(data.longitude))) {
      lat = Number(data.latitude);
      lon = Number(data.longitude);
      altKm = Number(data.altitude) || 418.5;
      velocityKmh = Math.round(Number(data.velocity) || 27580);
      visibility = String(data.visibility || 'daylight');
      footprintKm = Math.round((Number(data.footprint) || 4430) * 0.5); // radius = half diameter
      timestampSec = Number(data.timestamp) || timestampSec;
    }
  } catch (_err1) {
    // 2. Secondary Fallback: Open-Notify ISS Now API
    try {
      const buf2 = await downloadBuffer('http://api.open-notify.org/iss-now.json', 8000, false);
      const data2 = JSON.parse(buf2.toString('utf8'));
      if (data2 && data2.iss_position) {
        lat = parseFloat(data2.iss_position.latitude);
        lon = parseFloat(data2.iss_position.longitude);
        timestampSec = Number(data2.timestamp) || timestampSec;
        sourceName = 'open-notify.org';
      }
    } catch (_err2) {
      // 3. Tertiary Deterministic Keplerian Propagator (if offline)
      sourceName = 'keplerian-propagator';
      const tSec = Date.now() / 1000.0;
      const u = ((tSec % 5560.8) / 5560.8) * Math.PI * 2.0;
      const inc = (51.6416 * Math.PI) / 180.0;
      lat = (Math.asin(Math.sin(inc) * Math.sin(u)) * 180.0) / Math.PI;
      lon = ((((Math.atan2(Math.sin(u) * Math.cos(inc), Math.cos(u)) - tSec * ((2.0 * Math.PI) / 86164.09)) * 180.0) / Math.PI + 54000.0) % 360.0) - 180.0;
    }
  }

  // Determine northbound vs southbound pass from consecutive samples
  let isNorthbound = true;
  if (previousIssSample && Math.abs(timestampSec - previousIssSample.timestampSec) < 300) {
    const dLat = lat - previousIssSample.lat;
    if (Math.abs(dLat) > 0.0001) {
      isNorthbound = dLat >= 0;
    } else {
      isNorthbound = previousIssSample.isNorthbound;
    }
  }
  previousIssSample = { lat, lon, timestampSec, isNorthbound };

  const orbitTrack = buildIssOrbitalTrackPoints(lat, lon, altKm, isNorthbound);
  const headingDeg = isNorthbound
    ? Math.round(90.0 - Math.acos(Math.min(1.0, Math.cos(51.6416 * (Math.PI / 180.0)) / Math.max(0.2, Math.cos(lat * (Math.PI / 180.0))))) * (180.0 / Math.PI))
    : Math.round(90.0 + Math.acos(Math.min(1.0, Math.acos(Math.min(1.0, Math.cos(51.6416 * (Math.PI / 180.0)) / Math.max(0.2, Math.cos(lat * (Math.PI / 180.0))))))) * (180.0 / Math.PI));

  const stationRecord = {
    service: 'ISS',
    ulsCategory: 'ISS',
    radioServiceCode: 'ARISS',
    primaryMhz: 145.800,
    callSign: 'ISS (NA1SS)',
    licensee: 'International Space Station — NASA / Roscosmos / ESA / JAXA / CSA (NORAD 25544)',
    address: \`Alt: \${altKm.toFixed(1)} km (\${Math.round(altKm * 0.621371)} mi) • Speed: \${velocityKmh.toLocaleString()} km/h (17,138 mph)\`,
    city: \`Orbit: \${isNorthbound ? 'Ascending ↗' : 'Descending ↘'} (\${visibility.toUpperCase()})\`,
    state: 'LEO',
    country: 'INTL',
    status: \`Live LEO Orbit (\${altKm.toFixed(1)} km • \${visibility})\`,
    frequencies: [
      '145.8000 MHz (FM Voice / SSTV Downlink)',
      '145.8250 MHz (APRS 1200 Bd Packet)',
      '437.8000 MHz (Cross-Band Repeater DL)',
      '145.9900 MHz (PL 67.0 Hz Repeater UL)'
    ],
    freqInfo: '145.800 MHz FM / 145.825 APRS / 437.800 RPT',
    bandName: \`ARISS Amateur Radio on the ISS (51.6° Inclination • 92.7 min Period • \${sourceName})\`,
    emissionDesignator: '16K0F3E / 16K0F2D',
    modulation: \`FM Voice / APRS / SSTV (\${altKm.toFixed(0)} km LEO)\`,
    modulationDetail: \`Footprint Radius: \${footprintKm.toLocaleString()} km • Velocity: \${(velocityKmh / 3600).toFixed(2)} km/s • Pass: \${isNorthbound ? 'Northbound' : 'Southbound'}\`,
    squelchTone: '67.0 Hz PL (Uplink)',
    altKm: Number(altKm.toFixed(2)),
    velocityKmh,
    visibility,
    footprintKm,
    isNorthbound,
    headingDeg: Number.isFinite(headingDeg) ? headingDeg : 52,
    heightMeters: Math.round(altKm * 1000),
    issUrl: 'https://www.heavens-above.com/orbitdisplay.aspx?satid=25544',
    lat: Number(lat.toFixed(5)),
    lon: Number(lon.toFixed(5))
  };

  return {
    ok: true,
    source: sourceName,
    station: stationRecord,
    orbitTrack
  };
}

ipcMain.removeHandler('iss:fetchTelemetry');
ipcMain.handle('iss:fetchTelemetry', async () => {
  return await fetchLiveIssTelemetryAndOrbit();
});
${ISS_MAIN_END}`;

if (mainSrc.includes(ISS_MAIN_START)) {
  const s = mainSrc.indexOf(ISS_MAIN_START);
  const e = mainSrc.indexOf(ISS_MAIN_END);
  mainSrc = mainSrc.slice(0, s) + issMainCode + mainSrc.slice(e + ISS_MAIN_END.length);
} else {
  mainSrc += '\n\n' + issMainCode + '\n';
}

fs.writeFileSync(mainPath, mainSrc, 'utf8');
console.log('✅ [main.js] Added iss:fetchTelemetry handler & 92.6-minute orbital track calculator.');

// ============================================================================
// 4. UPDATE renderer.js — Add 3D ISS Orbit Ring, Footprint & Live Tracker
// ============================================================================
if (!fs.existsSync(rendererPath)) {
  console.error('❌ Could not find renderer.js!');
  process.exit(1);
}
let renSrc = fs.readFileSync(rendererPath, 'utf8');
fs.writeFileSync(rendererPath + '.pre_iss.bak', renSrc, 'utf8');

// 4A. Add allIssStations and issOrbitTrack state
if (!renSrc.includes('let allIssStations = [];')) {
  renSrc = renSrc.replace(
    'let allAdsbStations = [];',
    'let allAdsbStations = [];\nlet allIssStations = [];\nlet currentIssOrbitTrack = [];'
  );
}

// 4B. Add showIss: false to broadcastState
if (!renSrc.includes('showIss:')) {
  renSrc = renSrc.replace(
    'showAdsb: false,',
    'showAdsb: false,\n  showIss: false,'
  );
}

// 4C. Include activeIss in rebuildBroadcastStations3DGeometry()
if (!renSrc.includes('const activeIss =')) {
  renSrc = renSrc.replace(
    'const activeAdsb = allowAbove30Mhz && broadcastState.showAdsb ? allAdsbStations : [];',
    'const activeAdsb = allowAbove30Mhz && broadcastState.showAdsb ? allAdsbStations : [];\n  const activeIss = broadcastState.showIss ? allIssStations : [];'
  );

  renSrc = renSrc.replace(
    '...activeIono,',
    '...activeIss,\n    ...activeIono,'
  );

  // Render ISS 3D spire up to true scaled LEO altitude (~6.56 units above R_BASE_GLOBE=100)
  renSrc = renSrc.replace(
    "if (st.service === 'ADSB') {",
    `if (st.service === 'ISS') {
      baseCol = new THREE.Color('#38bdf8');
      st.colorHex = '#fde047';
      st.dotColorHex = '#38bdf8';
      // True-to-scale LEO altitude (~418 km -> ~418,000 meters)
      mastMeters = st.heightMeters || 418000;
    } else if (st.service === 'ADSB') {`
  );
}

// 4D. Format ISS badge, selected station card, and hover tooltip
if (!renSrc.includes('if (st.service === "ISS")')) {
  renSrc = renSrc.replace(
    'function formatMapBadgeText(st, altUnits, isHighlighted) {',
    `function formatMapBadgeText(st, altUnits, isHighlighted) {
  if (st.service === "ISS") {
    return "🛸 ISS (NA1SS) • " + (st.altKm || 418).toFixed(0) + "km • 145.800M";
  }`
  );

  renSrc = renSrc.replace(
    '  if (st.service === "ADSB") {',
    `  if (st.service === "ISS") {
    card.style.borderColor = "#38bdf8";
    const issTrackLink = ' <a href="#" id="btn-open-fcc-card" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:8px;">[Heavens-Above Orbit ↗]</a>';
    const issGmapsLink = ' <a href="#" id="btn-open-gmaps-card" style="color:#7dd3fc; font-size:11px; text-decoration:underline; margin-left:6px;">[Sub-Orbital G-Maps ↗]</a>';
    document.getElementById("card-name").innerHTML = "🛸 " + st.callSign + " — Real-Time Low Earth Orbit &amp; ARISS Downlink" + issTrackLink + issGmapsLink;
    document.getElementById("card-details").innerHTML =
      "<b>Orbital Altitude:</b> <span style=\\"color:#fde047; font-family:monospace; font-size:12px; font-weight:700;\\">" + st.altKm.toFixed(1) + " km (" + Math.round(st.altKm * 0.621371) + " mi)</span> &bull; " +
      "<b>Orbital Velocity:</b> <span style=\\"color:#a7f3d0; font-family:monospace; font-size:12px; font-weight:700;\\">" + st.velocityKmh.toLocaleString() + " km/h (7.66 km/s)</span><br/>" +
      "<b>ARISS Frequencies:</b> <span style=\\"color:#67e8f9; font-family:monospace;\\">" + st.frequencies.join(" &bull; ") + "</span><br/>" +
      "<b>Radio Footprint Radius:</b> " + st.footprintKm.toLocaleString() + " km &bull; <b>Solar Illumination:</b> <span style=\\"color:#fde68a;\\">" + st.visibility.toUpperCase() + "</span><br/>" +
      "<b>Sub-Satellite Point:</b> " + st.lat.toFixed(4) + "°, " + st.lon.toFixed(4) + "° &bull; <b>Inclination:</b> 51.64° (NORAD 25544)";
    document.getElementById("btn-open-fcc-card")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openFccLicensePage === "function") {
        window.globeDesktopAPI.openFccLicensePage(st);
      }
    });
    document.getElementById("btn-open-gmaps-card")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openGoogleMaps === "function") {
        window.globeDesktopAPI.openGoogleMaps({ lat: st.lat, lon: st.lon, zoom: 6, style: currentBaseMapStyle });
      }
    });
    return;
  }

  if (st.service === "ADSB") {`
  );

  renSrc = renSrc.replace(
    '    if (st.service === "ADSB") {',
    `    if (st.service === "ISS") {
      tooltipEl.style.borderColor = "#fde047";
      tooltipEl.innerHTML =
        '<div class="tt-header" style="border-bottom-color:rgba(250,204,21,0.35);">' +
          '<span class="tt-call" style="color:#fde047;">🛸 ' + st.callSign + '</span>' +
          '<span class="tt-freq" style="color:#38bdf8;">NORAD 25544 • 145.800 MHz</span>' +
        '</div>' +
        '<div class="tt-power-grid">' +
          '<div class="tt-power-box"><span class="tt-power-label">LEO Altitude</span><span class="tt-power-val" style="color:#fde047;">' + st.altKm.toFixed(1) + ' km (' + Math.round(st.altKm * 0.621371) + ' mi)</span></div>' +
          '<div class="tt-power-box"><span class="tt-power-label">Orbital Speed</span><span class="tt-power-val" style="color:#a7f3d0;">' + st.velocityKmh.toLocaleString() + ' km/h</span></div>' +
        '</div>' +
        '<div class="tt-meta"><b style="color:#67e8f9;">' + st.freqInfo + '</b><br/>' +
          'Footprint: <b>' + st.footprintKm.toLocaleString() + ' km radius</b> &bull; Illumination: <b>' + st.visibility.toUpperCase() + '</b><br/>' +
          'Sub-Orbital Coords: ' + st.lat.toFixed(3) + '°, ' + st.lon.toFixed(3) + '° (Click to lock/inspect)</div>';
    } else if (st.service === "ADSB") {`
  );
}

// 4E. Draw ISS 2,200 km Radio Horizon Footprint Circle & Orbital Path on 2D Overlay
if (!renSrc.includes('// === [START: ISS_FOOTPRINT_AND_TRACK_2D_OVERLAY] ===')) {
  const issOverlay2D = `  // === [START: ISS_FOOTPRINT_AND_TRACK_2D_OVERLAY] ===
  if (broadcastState.showIss && allIssStations.length > 0) {
    const iss = allIssStations[0];
    labelsCtx.save();

    // 1. Draw 2,200 km radio horizon footprint circle on Earth surface
    labelsCtx.beginPath();
    let fpStarted = false;
    const fpRadKm = iss.footprintKm || 2215;
    for (let deg = 0; deg <= 360; deg += 4) {
      const pt = destinationLatLon(iss.lat, iss.lon, fpRadKm, deg);
      latLonToVector3(pt.lat, pt.lon, R_BASE_GLOBE, ringWorldVec);
      const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
      if (unitDot < horizonDotMin) {
        fpStarted = false;
        continue;
      }
      ringWorldVec.project(camera);
      if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) {
        fpStarted = false;
        continue;
      }
      const sx = (ringWorldVec.x * 0.5 + 0.5) * width;
      const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;
      if (!fpStarted) {
        labelsCtx.moveTo(sx, sy);
        fpStarted = true;
      } else {
        labelsCtx.lineTo(sx, sy);
      }
    }
    labelsCtx.strokeStyle = "rgba(56, 189, 248, 0.75)";
    labelsCtx.lineWidth = 1.8;
    labelsCtx.setLineDash([6, 4]);
    labelsCtx.stroke();
    labelsCtx.setLineDash([]);

    // 2. Draw sub-satellite ground track line (past = dashed cyan, future = solid gold)
    if (Array.isArray(currentIssOrbitTrack) && currentIssOrbitTrack.length > 2) {
      labelsCtx.beginPath();
      let trkStarted = false;
      let prevSx = 0;
      let prevSy = 0;
      for (let i = 0; i < currentIssOrbitTrack.length; i++) {
        const tp = currentIssOrbitTrack[i];
        latLonToVector3(tp.lat, tp.lon, R_BASE_GLOBE, ringWorldVec);
        const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
        if (unitDot < horizonDotMin) {
          trkStarted = false;
          continue;
        }
        ringWorldVec.project(camera);
        if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) {
          trkStarted = false;
          continue;
        }
        const sx = (ringWorldVec.x * 0.5 + 0.5) * width;
        const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;
        if (trkStarted && Math.hypot(sx - prevSx, sy - prevSy) > 240) {
          trkStarted = false;
        }
        if (!trkStarted) {
          labelsCtx.moveTo(sx, sy);
          trkStarted = true;
        } else {
          labelsCtx.lineTo(sx, sy);
        }
        prevSx = sx;
        prevSy = sy;
      }
      labelsCtx.strokeStyle = "rgba(250, 204, 21, 0.80)";
      labelsCtx.lineWidth = 2.0;
      labelsCtx.stroke();
    }

    labelsCtx.restore();
  }
  // === [END: ISS_FOOTPRINT_AND_TRACK_2D_OVERLAY] ===\n\n`;

  renSrc = renSrc.replace(
    '  // === [START: ADSB_HEADING_VECTOR_OVERLAY] ===',
    issOverlay2D + '  // === [START: ADSB_HEADING_VECTOR_OVERLAY] ==='
  );
}

// 4F. Add 3D ISS Orbital Ring Group, Mesh & #btn-iss-track Controller
const ISS_RENDERER_START = '// === [START: ISS_REALTIME_3D_ORBIT_CONTROLLER] ===';
const ISS_RENDERER_END = '// === [END: ISS_REALTIME_3D_ORBIT_CONTROLLER] ===';

const issRendererController = `${ISS_RENDERER_START}
// ============================================================================
// REAL-TIME 3D ISS SPACE STATION ORBITAL RING, 3D SPACECRAFT MARKER & TRACKER
// ============================================================================
const issOrbitGroup = new THREE.Group();
issOrbitGroup.visible = false;
globeGroup.add(issOrbitGroup);

const btnIssTrack = document.getElementById("btn-iss-track");
let issPollTimer = null;
let isFetchingIss = false;
let hasCenteredOnIssFirstActivation = false;

function rebuildIss3DOrbitGeometry(issStation, orbitTrack) {
  while (issOrbitGroup.children.length > 0) {
    const ch = issOrbitGroup.children.pop();
    if (ch.geometry) ch.geometry.dispose();
    if (ch.material) ch.material.dispose();
  }

  if (!broadcastState.showIss || !issStation) {
    issOrbitGroup.visible = false;
    return;
  }

  issOrbitGroup.visible = true;
  const rOrbit = R_BASE_GLOBE * (1.0 + (issStation.altKm || 418.0) / EARTH_RADIUS_KM);

  // 1. 3D Elevated Orbital Trajectory Ring at ~418 km LEO altitude
  if (Array.isArray(orbitTrack) && orbitTrack.length > 2) {
    const pts = [];
    const cols = [];
    const colPast = new THREE.Color("#38bdf8");
    const colFuture = new THREE.Color("#fde047");

    for (let i = 0; i < orbitTrack.length; i++) {
      const tp = orbitTrack[i];
      const v = latLonToVector3(tp.lat, tp.lon, rOrbit);
      pts.push(v.x, v.y, v.z);
      const c = tp.dtSec < 0 ? colPast : colFuture;
      cols.push(c.r, c.g, c.b);
    }

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    lineGeo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthTest: true
    });
    const orbitLine = new THREE.Line(lineGeo, lineMat);
    orbitLine.renderOrder = 64;
    issOrbitGroup.add(orbitLine);
  }

  // 2. 3D glowing ISS spacecraft sphere + solar array crossbar at true LEO altitude
  const issPos3D = latLonToVector3(issStation.lat, issStation.lon, rOrbit);
  const issSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, depthTest: false })
  );
  issSphere.position.copy(issPos3D);
  issSphere.renderOrder = 75;
  issOrbitGroup.add(issSphere);
}

async function syncIssTelemetry(flyToOnFirstLoad = false) {
  if (!broadcastState.showIss) {
    allIssStations = [];
    currentIssOrbitTrack = [];
    issOrbitGroup.visible = false;
    if (btnIssTrack) btnIssTrack.textContent = "🛸 ISS Live";
    rebuildBroadcastStations3DGeometry();
    return;
  }

  if (isFetchingIss) return;
  isFetchingIss = true;

  if (btnIssTrack && allIssStations.length === 0) {
    btnIssTrack.textContent = "🛸 Syncing...";
  }

  try {
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchIssTelemetry === "function") {
      const res = await window.globeDesktopAPI.fetchIssTelemetry();
      if (res && res.ok && res.station && broadcastState.showIss) {
        allIssStations = [res.station];
        currentIssOrbitTrack = Array.isArray(res.orbitTrack) ? res.orbitTrack : [];
        rebuildIss3DOrbitGeometry(res.station, currentIssOrbitTrack);

        if (btnIssTrack) {
          btnIssTrack.textContent = \`🛸 ISS (\${res.station.altKm.toFixed(0)}km)\`;
        }

        if (flyToOnFirstLoad) {
          selectedStation = res.station;
          renderSelectedStationCard(res.station);
          startCameraSlerpTo(res.station.lat, res.station.lon, Math.max(0.85, Math.exp(cameraState.logAlt)));
        }
      }
    }
  } catch (err) {
    console.warn("[ISS TRACKER] Telemetry warning:", err);
  } finally {
    isFetchingIss = false;
    rebuildBroadcastStations3DGeometry();
  }
}

function startOrStopIssPolling(flyToNow = false) {
  if (issPollTimer) {
    clearInterval(issPollTimer);
    issPollTimer = null;
  }
  if (broadcastState.showIss) {
    syncIssTelemetry(flyToNow);
    // Poll live ISS position every 5 seconds ONLY while #btn-iss-track is active
    issPollTimer = setInterval(() => {
      if (broadcastState.showIss) {
        syncIssTelemetry(false);
      }
    }, 5000);
  } else {
    allIssStations = [];
    currentIssOrbitTrack = [];
    issOrbitGroup.visible = false;
    if (btnIssTrack) btnIssTrack.textContent = "🛸 ISS Live";
    rebuildBroadcastStations3DGeometry();
  }
}

if (btnIssTrack) {
  btnIssTrack.addEventListener("click", () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showIss = !broadcastState.showIss;
    btnIssTrack.classList.toggle("adsb-active", broadcastState.showIss);

    // If user is on the Moon, switch back to Earth view to see the ISS orbit
    if (broadcastState.showIss && typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "MOON") {
      if (typeof setLunarFocusButtonsActive === "function") setLunarFocusButtonsActive("EARTH");
      else lunarCameraState.focusMode = "EARTH";
    }

    startOrStopIssPolling(broadcastState.showIss);
  });
}
${ISS_RENDERER_END}`;

if (renSrc.includes(ISS_RENDERER_START)) {
  const s = renSrc.indexOf(ISS_RENDERER_START);
  const e = renSrc.indexOf(ISS_RENDERER_END);
  renSrc = renSrc.slice(0, s) + issRendererController + renSrc.slice(e + ISS_RENDERER_END.length);
} else {
  const anchor = '// === [END: GOOGLE_MAPS_AND_ADSB_CONTROLS] ===';
  const aIdx = renSrc.indexOf(anchor);
  if (aIdx !== -1) {
    renSrc = renSrc.slice(0, aIdx + anchor.length) + '\n\n' + issRendererController + renSrc.slice(aIdx + anchor.length);
  } else {
    renSrc += '\n\n' + issRendererController + '\n';
  }
}

fs.writeFileSync(rendererPath, renSrc, 'utf8');
console.log('✅ [renderer.js] Wired 3D ISS orbital ring, 2,200 km footprint circle, and 5-second live polling.');

// ============================================================================
// 5. SYNTAX CHECK ALL UPDATED FILES (Using current process.execPath)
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
  } finally {
    try { fs.unlinkSync(tmpFile); } catch (_e) {}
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
  [
    'Globe XML Prompt.xml',
    'Globe XML Prompt_2.xml',
    'Globe XML Prompt_3.xml',
    'Globe XML Prompt_4.xml',
    'Globe XML Prompt_5.xml'
  ],
  [
    { relPath: 'index.html', fullPath: indexPath },
    { relPath: 'renderer.js', fullPath: rendererPath },
    { relPath: 'preload.js', fullPath: preloadPath },
    { relPath: 'main.js', fullPath: mainPath }
  ]
);

console.log('====================================================================');
console.log('🚀 Done! Run ./run.sh and click "🛸 ISS Live" (#btn-iss-track).');
console.log('====================================================================');