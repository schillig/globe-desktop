/**
 * apply_nws_station_plots.js
 * ----------------------------------------------------------------------------
 * Replaces the rectangular temperature labels with official NOAA / NWS Surface
 * Station Plots featuring:
 *   - Wind Barbs (pointing into the wind, with 5kt half-feathers, 10kt full
 *     feathers, 50kt pennants, and calm concentric circles)
 *   - Sky Cover Circle (Clear, Few, Scattered, Broken, Overcast)
 *   - Upper-Left Temperature (°F), Lower-Left Dew Point (°F), Middle-Left
 *     Present Weather Symbol (Thunderstorm, Snow, Rain, Fog), Upper-Right
 *     3-digit Coded Sea-Level Pressure (e.g. 1004.8 mb -> 048), and Top ID.
 *   - Updates main.js, renderer.js, index.html, and all Globe XML Prompt files.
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
console.log('🌤️ Installing NOAA / NWS Surface Station Plots & Wind Barbs...');
console.log('====================================================================');

// ============================================================================
// 1. UPDATE main.js — INCLUDE DEW POINT, SKY COVER & PRESENT WEATHER CODE
// ============================================================================
if (!fs.existsSync(mainPath)) {
  console.error('❌ Could not find main.js!');
  process.exit(1);
}
let mainSrc = fs.readFileSync(mainPath, 'utf8');
fs.writeFileSync(mainPath + '.pre_nws_plots.bak', mainSrc, 'utf8');

// Bump weather observation cache key to v3 so old cached entries without dewpoint/skyCover refresh immediately
mainSrc = mainSrc.replace(/wx_hier_v2_/g, 'wx_hier_v3_');

// Upgrade Open-Meteo batch query parameters to include dewpoint_2m, weather_code, and cloud_cover
mainSrc = mainSrc.replace(
  '&current=temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=mph',
  '&current=temperature_2m,dew_point_2m,relative_humidity_2m,pressure_msl,surface_pressure,cloud_cover,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=mph'
);

// Enrich METAR station objects with dewpF, skyOctas, skyCode, wxSymbol, and pressureCode3
const oldMetarPushAnchor = [
  '        const windMph = Math.round(windKt * 1.15078);',
  '        const windGustMph = Math.round(windGustKt * 1.15078);',
  '        const cleanName = String(p.name || id).split(\',\')[0].replace(/\\b(INTL|RGNL|MUNI|AIRPORT|ARPT|FIELD|FLD|AFB)\\b/gi, \'\').trim() || id;'
].join('\n');

const newMetarPushAnchor = [
  '        const windMph = Math.round(windKt * 1.15078);',
  '        const windGustMph = Math.round(windGustKt * 1.15078);',
  '        const dewpC = typeof p.dewp === \'number\' ? p.dewp : Number((tempC - 3.5).toFixed(1));',
  '        const dewpF = Math.round((dewpC * 9.0) / 5.0 + 32.0);',
  '        const rawCover = String(p.cover || (Array.isArray(p.clouds) && p.clouds[0] ? p.clouds[0].cover : \'SCT\')).toUpperCase();',
  '        const skyOctas = rawCover === \'OVC\' || rawCover === \'VV\' ? 8 : rawCover === \'BKN\' ? 6 : rawCover === \'SCT\' ? 4 : rawCover === \'FEW\' ? 2 : 0;',
  '        const wxString = String(p.wxString || \'\').toUpperCase();',
  '        const presMb = Number(p.altim || p.slp || 1013.2);',
  '        const presTenths = Math.round(presMb * 10) % 1000;',
  '        const pressureCode3 = String(presTenths).padStart(3, \'0\');',
  '        const cleanName = String(p.name || id).split(\',\')[0].replace(/\\b(INTL|RGNL|MUNI|AIRPORT|ARPT|FIELD|FLD|AFB)\\b/gi, \'\').trim() || id;'
].join('\n');

if (mainSrc.includes(oldMetarPushAnchor)) {
  mainSrc = mainSrc.replace(oldMetarPushAnchor, newMetarPushAnchor);
}

const oldMetarObjProps = [
  '          tempC: Number(tempC.toFixed(1)),',
  '          tempF,',
  '          windDirDeg: Math.round(windDir),',
  '          windCardinal: degToCardinal16(windDir),',
  '          windMph,',
  '          windGustMph,',
  '          windKt: Math.round(windKt),',
  '          pressureHpa: Math.round(p.altim || p.slp || 1013),'
].join('\n');

const newMetarObjProps = [
  '          tempC: Number(tempC.toFixed(1)),',
  '          tempF,',
  '          dewpC: Number(dewpC.toFixed(1)),',
  '          dewpF,',
  '          skyOctas,',
  '          skyCover: rawCover,',
  '          wxString,',
  '          pressureCode3,',
  '          windDirDeg: Math.round(windDir),',
  '          windCardinal: degToCardinal16(windDir),',
  '          windMph,',
  '          windGustMph,',
  '          windKt: Math.round(windKt),',
  '          pressureHpa: Number((p.altim || p.slp || 1013.2).toFixed(1)),'
].join('\n');

if (mainSrc.includes(oldMetarObjProps)) {
  mainSrc = mainSrc.replace(oldMetarObjProps, newMetarObjProps);
}

// Enrich Open-Meteo city objects with dewpF, skyOctas, wxString, and pressureCode3
const oldOmParseBlock = [
  '        const tempC = Number(c.temperature_2m);',
  '        const tempF = Math.round((tempC * 9.0) / 5.0 + 32.0);',
  '        const windMph = Math.round(Number(c.wind_speed_10m) || 0);',
  '        const windGustMph = Math.round(Number(c.wind_gusts_10m) || windMph);',
  '        const windDir = Number(c.wind_direction_10m) || 0;'
].join('\n');

const newOmParseBlock = [
  '        const tempC = Number(c.temperature_2m);',
  '        const tempF = Math.round((tempC * 9.0) / 5.0 + 32.0);',
  '        const rh = Number(c.relative_humidity_2m) || 65;',
  '        const dewpC = typeof c.dew_point_2m === \'number\' ? Number(c.dew_point_2m) : Number((tempC - ((100.0 - rh) / 5.0)).toFixed(1));',
  '        const dewpF = Math.round((dewpC * 9.0) / 5.0 + 32.0);',
  '        const cloudPct = typeof c.cloud_cover === \'number\' ? c.cloud_cover : 25;',
  '        const skyOctas = cloudPct >= 88 ? 8 : cloudPct >= 60 ? 6 : cloudPct >= 30 ? 4 : cloudPct >= 10 ? 2 : 0;',
  '        const skyCover = skyOctas === 8 ? \'OVC\' : skyOctas === 6 ? \'BKN\' : skyOctas === 4 ? \'SCT\' : skyOctas === 2 ? \'FEW\' : \'CLR\';',
  '        const wmo = Number(c.weather_code) || 0;',
  '        const wxString = wmo >= 95 ? \'TS\' : (wmo >= 71 && wmo <= 77) || wmo === 85 || wmo === 86 ? \'SN\' : (wmo >= 51 && wmo <= 67) || (wmo >= 80 && wmo <= 82) ? \'RA\' : wmo === 45 || wmo === 48 ? \'FG\' : \'\';',
  '        const presMb = Number(c.pressure_msl || c.surface_pressure || 1013.2);',
  '        const presTenths = Math.round(presMb * 10) % 1000;',
  '        const pressureCode3 = String(presTenths).padStart(3, \'0\');',
  '        const windMph = Math.round(Number(c.wind_speed_10m) || 0);',
  '        const windGustMph = Math.round(Number(c.wind_gusts_10m) || windMph);',
  '        const windDir = Number(c.wind_direction_10m) || 0;'
].join('\n');

if (mainSrc.includes(oldOmParseBlock)) {
  mainSrc = mainSrc.replace(oldOmParseBlock, newOmParseBlock);
}

const oldOmObjProps = [
  '          tempC: Number(tempC.toFixed(1)),',
  '          tempF,',
  '          windDirDeg: Math.round(windDir),',
  '          windCardinal: degToCardinal16(windDir),',
  '          windMph,',
  '          windGustMph,',
  '          windKt: Math.round(windMph * 0.868976),',
  '          pressureHpa: Math.round(Number(c.surface_pressure) || 1013),'
].join('\n');

const newOmObjProps = [
  '          tempC: Number(tempC.toFixed(1)),',
  '          tempF,',
  '          dewpC: Number(dewpC.toFixed(1)),',
  '          dewpF,',
  '          skyOctas,',
  '          skyCover,',
  '          wxString,',
  '          pressureCode3,',
  '          windDirDeg: Math.round(windDir),',
  '          windCardinal: degToCardinal16(windDir),',
  '          windMph,',
  '          windGustMph,',
  '          windKt: Math.round(windMph * 0.868976),',
  '          pressureHpa: Number(presMb.toFixed(1)),'
].join('\n');

if (mainSrc.includes(oldOmObjProps)) {
  mainSrc = mainSrc.replace(oldOmObjProps, newOmObjProps);
}

fs.writeFileSync(mainPath, mainSrc, 'utf8');
console.log('✅ [main.js] Added Dew Point, Sky Cover (Octas), Present Weather & 3-digit Pressure Code.');

// ============================================================================
// 2. UPDATE renderer.js — DRAW NWS STATION PLOTS & WIND BARBS ON 2D CANVAS
// ============================================================================
if (!fs.existsSync(rendererPath)) {
  console.error('❌ Could not find renderer.js!');
  process.exit(1);
}
let renSrc = fs.readFileSync(rendererPath, 'utf8');
fs.writeFileSync(rendererPath + '.pre_nws_plots.bak', renSrc, 'utf8');

const WX_OVERLAY_START = '// === [START: WEATHER_TEMPS_WIND_FRONTS_2D_OVERLAY] ===';
const WX_OVERLAY_END = '// === [END: WEATHER_TEMPS_WIND_FRONTS_2D_OVERLAY] ===';

// Build the replacement section for the 2D Weather Overlay in renderer.js
const nwsStationPlotOverlayLines = [
  WX_OVERLAY_START,
  '  // 1. Draw Surface Weather Fronts (Cold Front Triangles, Warm Front Semicircles, Troughs) & H/L Pressure Centers',
  '  if (typeof radarState !== "undefined" && radarState.showFronts) {',
  '    labelsCtx.save();',
  '',
  '    if (Array.isArray(activeWeatherFronts)) {',
  '      for (let fIdx = 0; fIdx < activeWeatherFronts.length; fIdx++) {',
  '        const front = activeWeatherFronts[fIdx];',
  '        const coords = front.coords || [];',
  '        if (coords.length < 2) continue;',
  '',
  '        const screenPts = [];',
  '        for (let i = 0; i < coords.length; i++) {',
  '          const [lat, lon] = coords[i];',
  '          latLonToVector3(lat, lon, R_BASE_GLOBE, ringWorldVec);',
  '          const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;',
  '          if (unitDot < horizonDotMin) continue;',
  '          ringWorldVec.project(camera);',
  '          if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;',
  '          screenPts.push({',
  '            sx: (ringWorldVec.x * 0.5 + 0.5) * width,',
  '            sy: (-ringWorldVec.y * 0.5 + 0.5) * height',
  '          });',
  '        }',
  '',
  '        if (screenPts.length < 2) continue;',
  '',
  '        const isCold = front.type === "COLD";',
  '        const isWarm = front.type === "WARM";',
  '        const isTrough = front.type === "TROUGH";',
  '        const strokeCol = isCold ? "#38bdf8" : isWarm ? "#f43f5e" : isTrough ? "#fb923c" : "#c084fc";',
  '',
  '        labelsCtx.beginPath();',
  '        labelsCtx.moveTo(screenPts[0].sx, screenPts[0].sy);',
  '        for (let i = 1; i < screenPts.length; i++) {',
  '          labelsCtx.lineTo(screenPts[i].sx, screenPts[i].sy);',
  '        }',
  '        labelsCtx.strokeStyle = "rgba(5, 10, 22, 0.85)";',
  '        labelsCtx.lineWidth = 5.0;',
  '        labelsCtx.stroke();',
  '',
  '        labelsCtx.strokeStyle = strokeCol;',
  '        labelsCtx.lineWidth = 2.8;',
  '        if (isTrough) labelsCtx.setLineDash([8, 6]);',
  '        labelsCtx.stroke();',
  '        labelsCtx.setLineDash([]);',
  '',
  '        if (!isTrough) {',
  '          let accumDist = 18.0;',
  '          const pipSpacing = 34.0;',
  '          for (let i = 0; i < screenPts.length - 1; i++) {',
  '            const p0 = screenPts[i];',
  '            const p1 = screenPts[i + 1];',
  '            const dx = p1.sx - p0.sx;',
  '            const dy = p1.sy - p0.sy;',
  '            const segLen = Math.hypot(dx, dy);',
  '            if (segLen < 4 || segLen > 500) continue;',
  '            const ang = Math.atan2(dy, dx);',
  '',
  '            while (accumDist < segLen) {',
  '              const t = accumDist / segLen;',
  '              const px = p0.sx + dx * t;',
  '              const py = p0.sy + dy * t;',
  '',
  '              labelsCtx.save();',
  '              labelsCtx.translate(px, py);',
  '              labelsCtx.rotate(ang);',
  '',
  '              if (isCold) {',
  '                labelsCtx.beginPath();',
  '                labelsCtx.moveTo(-6, 0);',
  '                labelsCtx.lineTo(6, 0);',
  '                labelsCtx.lineTo(0, 9.5);',
  '                labelsCtx.closePath();',
  '                labelsCtx.fillStyle = "#38bdf8";',
  '                labelsCtx.fill();',
  '                labelsCtx.strokeStyle = "#050811";',
  '                labelsCtx.lineWidth = 1.1;',
  '                labelsCtx.stroke();',
  '              } else {',
  '                labelsCtx.beginPath();',
  '                labelsCtx.arc(0, 0, 5.8, 0, Math.PI, false);',
  '                labelsCtx.closePath();',
  '                labelsCtx.fillStyle = "#f43f5e";',
  '                labelsCtx.fill();',
  '                labelsCtx.strokeStyle = "#050811";',
  '                labelsCtx.lineWidth = 1.1;',
  '                labelsCtx.stroke();',
  '              }',
  '              labelsCtx.restore();',
  '              accumDist += pipSpacing;',
  '            }',
  '            accumDist -= segLen;',
  '          }',
  '        }',
  '      }',
  '    }',
  '',
  '    if (Array.isArray(activePressureCenters)) {',
  '      for (let cIdx = 0; cIdx < activePressureCenters.length; cIdx++) {',
  '        const pc = activePressureCenters[cIdx];',
  '        latLonToVector3(pc.lat, pc.lon, R_BASE_GLOBE, ringWorldVec);',
  '        const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;',
  '        if (unitDot < horizonDotMin) continue;',
  '        ringWorldVec.project(camera);',
  '        if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;',
  '        const sx = (ringWorldVec.x * 0.5 + 0.5) * width;',
  '        const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;',
  '        if (sx < 15 || sx > width - 15 || sy < 15 || sy > height - 15) continue;',
  '',
  '        const isLow = pc.type === "LOW";',
  '        labelsCtx.save();',
  '        labelsCtx.beginPath();',
  '        labelsCtx.arc(sx, sy, 13.5, 0, Math.PI * 2);',
  '        labelsCtx.fillStyle = isLow ? "rgba(220, 38, 38, 0.92)" : "rgba(2, 132, 199, 0.92)";',
  '        labelsCtx.fill();',
  '        labelsCtx.lineWidth = 2.2;',
  '        labelsCtx.strokeStyle = "#ffffff";',
  '        labelsCtx.stroke();',
  '',
  '        labelsCtx.font = "900 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";',
  '        labelsCtx.fillStyle = "#ffffff";',
  '        labelsCtx.textAlign = "center";',
  '        labelsCtx.textBaseline = "middle";',
  '        labelsCtx.fillText(pc.label || (isLow ? "L" : "H"), sx, sy);',
  '',
  '        if (pc.pressureHpa) {',
  '          const pTxt = pc.pressureHpa + " mb";',
  '          labelsCtx.font = "700 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";',
  '          const pw = labelsCtx.measureText(pTxt).width;',
  '          labelsCtx.fillStyle = "rgba(10, 16, 30, 0.92)";',
  '          labelsCtx.strokeStyle = isLow ? "#f87171" : "#38bdf8";',
  '          labelsCtx.lineWidth = 1.2;',
  '          drawPillRect(labelsCtx, sx - pw * 0.5 - 4, sy + 15, pw + 8, 14);',
  '          labelsCtx.fillStyle = "#fef08a";',
  '          labelsCtx.fillText(pTxt, sx, sy + 22);',
  '        }',
  '        labelsCtx.restore();',
  '      }',
  '    }',
  '',
  '    labelsCtx.restore();',
  '  }',
  '',
  '  // 2. Draw Official NOAA / NWS Surface Station Plots (Wind Barbs, Sky Cover Circle, Temp, DewPt, Pressure & Wx Symbol)',
  '  if (',
  '    typeof radarState !== "undefined" &&',
  '    (radarState.showTemps || radarState.showWind) &&',
  '    Array.isArray(activeWeatherObservations) &&',
  '    activeWeatherObservations.length > 0',
  '  ) {',
  '    labelsCtx.save();',
  '    const maxTierForAlt = altUnits > 35.0 ? 1 : altUnits > 12.0 ? 2 : altUnits > 2.2 ? 3 : 4;',
  '    const placedWxBoxes = [];',
  '',
  '    const drawHaloText = (txt, x, y, fillCol, fontStr, align = "center") => {',
  '      if (!txt) return;',
  '      labelsCtx.font = fontStr;',
  '      labelsCtx.textAlign = align;',
  '      labelsCtx.textBaseline = "middle";',
  '      labelsCtx.lineJoin = "round";',
  '      labelsCtx.lineWidth = 3.4;',
  '      labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.96)";',
  '      labelsCtx.strokeText(txt, x, y);',
  '      labelsCtx.fillStyle = fillCol;',
  '      labelsCtx.fillText(txt, x, y);',
  '    };',
  '',
  '    for (let i = 0; i < activeWeatherObservations.length; i++) {',
  '      const obs = activeWeatherObservations[i];',
  '      obs._visible = false;',
  '',
  '      const obsTier = obs.tier || 3;',
  '      if (obsTier > maxTierForAlt) continue;',
  '',
  '      latLonToVector3(obs.lat, obs.lon, R_BASE_GLOBE, ringWorldVec);',
  '      const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;',
  '      if (unitDot < horizonDotMin) continue;',
  '      ringWorldVec.project(camera);',
  '      if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;',
  '',
  '      const sx = (ringWorldVec.x * 0.5 + 0.5) * width;',
  '      const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;',
  '      if (sx < 36 || sx > width - 36 || sy < 30 || sy > height - 30) continue;',
  '      if (sx < 468 && sy < 865) continue;',
  '',
  '      // Bounding box for the NWS Station Plot (68x48 px centered on station circle)',
  '      const boxW = 68;',
  '      const boxH = 46;',
  '      const bx = sx - boxW * 0.5;',
  '      const by = sy - boxH * 0.5;',
  '',
  '      let collides = false;',
  '      const pad = 4;',
  '      for (let bIdx = 0; bIdx < placedWxBoxes.length; bIdx++) {',
  '        const eb = placedWxBoxes[bIdx];',
  '        if (',
  '          bx - pad < eb.x + eb.w &&',
  '          bx + boxW + pad > eb.x &&',
  '          by - pad < eb.y + eb.h &&',
  '          by + boxH + pad > eb.y',
  '        ) {',
  '          collides = true;',
  '          break;',
  '        }',
  '      }',
  '      if (collides) continue;',
  '',
  '      placedWxBoxes.push({ x: bx, y: by, w: boxW, h: boxH });',
  '      obs._sx = sx;',
  '      obs._sy = sy;',
  '      obs._box = { x: bx, y: by, w: boxW, h: boxH };',
  '      obs._visible = true;',
  '',
  '      const isHovOrSel = hoveredStation && hoveredStation.service === "WX_OBS" && hoveredStation.obsObj === obs;',
  '      const circleR = obsTier === 1 ? 6.2 : 5.4;',
  '',
  '      // --- A. OFFICIAL NWS WIND BARB (Points in direction wind is coming FROM) ---',
  '      const kt = typeof obs.windKt === "number" ? obs.windKt : Math.round((obs.windMph || 0) * 0.868976);',
  '      const fromBearing = Number(obs.windDirDeg) || 0;',
  '      const fromPt = destinationLatLon(obs.lat, obs.lon, Math.max(4.0, Math.min(80.0, altUnits * 3.5)), fromBearing);',
  '      latLonToVector3(fromPt.lat, fromPt.lon, R_BASE_GLOBE, ringWorldVec);',
  '      ringWorldVec.project(camera);',
  '      const fx = (ringWorldVec.x * 0.5 + 0.5) * width;',
  '      const fy = (-ringWorldVec.y * 0.5 + 0.5) * height;',
  '      const barbAngle = Math.atan2(fy - sy, fx - sx);',
  '',
  '      // Color-code wind barb by NWS Marine Warning thresholds (Gale >=34kt, Storm >=48kt)',
  '      const barbCol = isHovOrSel ? "#fef08a" : kt >= 48 ? "#f43f5e" : kt >= 34 ? "#fb923c" : "#38bdf8";',
  '',
  '      if (kt < 3) {',
  '        // Calm wind (< 3 kt): concentric outer circle around sky-cover circle',
  '        labelsCtx.beginPath();',
  '        labelsCtx.arc(sx, sy, circleR + 3.4, 0, Math.PI * 2);',
  '        labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.95)";',
  '        labelsCtx.lineWidth = 3.2;',
  '        labelsCtx.stroke();',
  '        labelsCtx.strokeStyle = barbCol;',
  '        labelsCtx.lineWidth = 1.6;',
  '        labelsCtx.stroke();',
  '      } else {',
  '        const shaftLen = 28.0;',
  '        labelsCtx.save();',
  '        labelsCtx.translate(sx, sy);',
  '        labelsCtx.rotate(barbAngle);',
  '',
  '        // Dark halo under shaft',
  '        labelsCtx.beginPath();',
  '        labelsCtx.moveTo(circleR, 0);',
  '        labelsCtx.lineTo(shaftLen, 0);',
  '        labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.95)";',
  '        labelsCtx.lineWidth = 3.8;',
  '        labelsCtx.stroke();',
  '',
  '        // Main wind barb shaft',
  '        labelsCtx.beginPath();',
  '        labelsCtx.moveTo(circleR, 0);',
  '        labelsCtx.lineTo(shaftLen, 0);',
  '        labelsCtx.strokeStyle = barbCol;',
  '        labelsCtx.lineWidth = 1.9;',
  '        labelsCtx.stroke();',
  '',
  '        // Decompose speed into 50kt pennants, 10kt long feathers, and 5kt half-feathers',
  '        let remKt = Math.round(kt / 5.0) * 5;',
  '        let pos = shaftLen;',
  '        const stepPx = 4.2;',
  '        const barbSign = obs.lat < 0 ? 1 : -1; // Northern hemisphere feathers on clockwise side',
  '',
  '        while (remKt >= 50) {',
  '          labelsCtx.beginPath();',
  '          labelsCtx.moveTo(pos, 0);',
  '          labelsCtx.lineTo(pos - 3.2, barbSign * 9.5);',
  '          labelsCtx.lineTo(pos - 6.4, 0);',
  '          labelsCtx.closePath();',
  '          labelsCtx.fillStyle = barbCol;',
  '          labelsCtx.fill();',
  '          labelsCtx.strokeStyle = "#050811";',
  '          labelsCtx.lineWidth = 0.9;',
  '          labelsCtx.stroke();',
  '          pos -= 6.8;',
  '          remKt -= 50;',
  '        }',
  '',
  '        while (remKt >= 10) {',
  '          labelsCtx.beginPath();',
  '          labelsCtx.moveTo(pos, 0);',
  '          labelsCtx.lineTo(pos + 2.4, barbSign * 9.5);',
  '          labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.95)";',
  '          labelsCtx.lineWidth = 3.4;',
  '          labelsCtx.stroke();',
  '          labelsCtx.strokeStyle = barbCol;',
  '          labelsCtx.lineWidth = 1.8;',
  '          labelsCtx.stroke();',
  '          pos -= stepPx;',
  '          remKt -= 10;',
  '        }',
  '',
  '        if (remKt >= 5) {',
  '          // If only a 5kt barb (no 50 or 10), inset slightly from tip per WMO/NWS standard',
  '          const fivePos = kt < 8 ? shaftLen - 3.5 : pos;',
  '          labelsCtx.beginPath();',
  '          labelsCtx.moveTo(fivePos, 0);',
  '          labelsCtx.lineTo(fivePos + 1.4, barbSign * 5.2);',
  '          labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.95)";',
  '          labelsCtx.lineWidth = 3.2;',
  '          labelsCtx.stroke();',
  '          labelsCtx.strokeStyle = barbCol;',
  '          labelsCtx.lineWidth = 1.8;',
  '          labelsCtx.stroke();',
  '        }',
  '',
  '        labelsCtx.restore();',
  '      }',
  '',
  '      // --- B. CENTER SKY COVER CIRCLE (CLR, FEW, SCT, BKN, OVC) ---',
  '      const octas = typeof obs.skyOctas === "number" ? obs.skyOctas : 2;',
  '      labelsCtx.beginPath();',
  '      labelsCtx.arc(sx, sy, circleR, 0, Math.PI * 2);',
  '      labelsCtx.fillStyle = "rgba(8, 13, 26, 0.92)";',
  '      labelsCtx.fill();',
  '      labelsCtx.lineWidth = 2.0;',
  '      labelsCtx.strokeStyle = isHovOrSel ? "#fef08a" : "#38bdf8";',
  '      labelsCtx.stroke();',
  '',
  '      if (octas >= 7) {',
  '        // Overcast (OVC): solid filled sky circle',
  '        labelsCtx.beginPath();',
  '        labelsCtx.arc(sx, sy, circleR - 0.8, 0, Math.PI * 2);',
  '        labelsCtx.fillStyle = isHovOrSel ? "#fef08a" : "#38bdf8";',
  '        labelsCtx.fill();',
  '      } else if (octas >= 5) {',
  '        // Broken (BKN): 3/4 filled sky circle',
  '        labelsCtx.beginPath();',
  '        labelsCtx.moveTo(sx, sy);',
  '        labelsCtx.arc(sx, sy, circleR - 0.8, -Math.PI * 0.5, Math.PI);',
  '        labelsCtx.closePath();',
  '        labelsCtx.fillStyle = isHovOrSel ? "#fef08a" : "#38bdf8";',
  '        labelsCtx.fill();',
  '      } else if (octas >= 3) {',
  '        // Scattered (SCT): 1/2 right half filled',
  '        labelsCtx.beginPath();',
  '        labelsCtx.moveTo(sx, sy);',
  '        labelsCtx.arc(sx, sy, circleR - 0.8, -Math.PI * 0.5, Math.PI * 0.5);',
  '        labelsCtx.closePath();',
  '        labelsCtx.fillStyle = isHovOrSel ? "#fef08a" : "#38bdf8";',
  '        labelsCtx.fill();',
  '      } else if (octas >= 1) {',
  '        // Few (FEW): vertical line or 1/4 wedge',
  '        labelsCtx.beginPath();',
  '        labelsCtx.moveTo(sx, sy);',
  '        labelsCtx.arc(sx, sy, circleR - 0.8, -Math.PI * 0.5, 0);',
  '        labelsCtx.closePath();',
  '        labelsCtx.fillStyle = isHovOrSel ? "#fef08a" : "#38bdf8";',
  '        labelsCtx.fill();',
  '      }',
  '',
  '      // --- C. NWS STATION PLOT QUADRANTS (When Temps is On, or Detailed View) ---',
  '      if (radarState.showTemps) {',
  '        // 1. Upper-Left (NW): Temperature (°F) — Red/Warm above freezing, Cyan below freezing',
  '        const tF = typeof obs.tempF === "number" ? obs.tempF : 60;',
  '        const tempCol = tF <= 32 ? "#38bdf8" : tF >= 80 ? "#f87171" : "#fb7185";',
  '        drawHaloText(String(tF), sx - circleR - 4, sy - 9, tempCol, "800 10.8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", "right");',
  '',
  '        // 2. Lower-Left (SW): Dew Point (°F) — Green per NWS Station Plot standard',
  '        const dpF = typeof obs.dewpF === "number" ? obs.dewpF : tF - 6;',
  '        drawHaloText(String(dpF), sx - circleR - 4, sy + 10, "#4ade80", "800 10.2px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", "right");',
  '',
  '        // 3. Upper-Right (NE): Coded Sea-Level Pressure (3 digits in tenths of mb, e.g., 1004.8 -> 048)',
  '        const pres3 = obs.pressureCode3 || String(Math.round((obs.pressureHpa || 1013.2) * 10) % 1000).padStart(3, "0");',
  '        drawHaloText(pres3, sx + circleR + 4, sy - 9, "#f8fafc", "700 9.8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", "left");',
  '',
  '        // 4. Middle-Left (W): Present Weather Symbol (Thunderstorm, Snow, Rain, Fog)',
  '        const wxUp = String(obs.wxString || "").toUpperCase();',
  '        let wxGlyph = "";',
  '        if (wxUp.includes("TS")) wxGlyph = "☈";',
  '        else if (wxUp.includes("SN") || wxUp.includes("BLSN")) wxGlyph = "**";',
  '        else if (wxUp.includes("FZ")) wxGlyph = "∾";',
  '        else if (wxUp.includes("RA") || wxUp.includes("SH")) wxGlyph = "••";',
  '        else if (wxUp.includes("DZ")) wxGlyph = ",,";',
  '        else if (wxUp.includes("FG") || wxUp.includes("BR")) wxGlyph = "≡";',
  '        if (wxGlyph) {',
  '          drawHaloText(wxGlyph, sx - circleR - 5, sy + 1, "#e879f9", "900 10.5px sans-serif", "right");',
  '        }',
  '',
  '        // 5. Top Center: Station / City Identifier (Gold per NWS Station Plot diagram)',
  '        const rawId = obs.isMetar && obs.stationId ? obs.stationId : (obs.cityName || obs.stationId || "").slice(0, 11).toUpperCase();',
  '        drawHaloText(rawId, sx, sy - circleR - 11, "#f59e0b", "700 8.8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", "center");',
  '      } else if (radarState.showWind) {',
  '        // Wind-only mode: show compact station/city ID + wind speed in knots below circle',
  '        const rawId = (obs.cityName || obs.stationId || "").slice(0, 10);',
  '        drawHaloText(rawId + " " + kt + "kt", sx, sy + circleR + 10, "#bae6fd", "700 9.2px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", "center");',
  '      }',
  '    }',
  '    labelsCtx.restore();',
  '  }',
  WX_OVERLAY_END
];

if (renSrc.includes(WX_OVERLAY_START) && renSrc.includes(WX_OVERLAY_END)) {
  const sIdx = renSrc.indexOf(WX_OVERLAY_START);
  const eIdx = renSrc.indexOf(WX_OVERLAY_END);
  renSrc = renSrc.slice(0, sIdx) + nwsStationPlotOverlayLines.join('\n') + renSrc.slice(eIdx + WX_OVERLAY_END.length);
  console.log('✅ [renderer.js] Replaced temperature text pills with NOAA/NWS Station Plots & Wind Barbs.');
} else {
  console.error('❌ Could not locate WEATHER_TEMPS_WIND_FRONTS_2D_OVERLAY markers in renderer.js!');
  process.exit(1);
}

// Upgrade WX_OBS hover tooltip & selected card to also show Dew Point, Sky Cover, and 3-digit Pressure Code
const oldWxTooltip = [
  '        \'<div class="tt-power-grid">\' +',
  '          \'<div class="tt-power-box"><span class="tt-power-label">Temperature</span><span class="tt-power-val" style="color:#fde047;">\' + ob.tempF + \' °F (\' + ob.tempC + \' °C)</span></div>\' +',
  '          \'<div class="tt-power-box"><span class="tt-power-label">Wind Speed &amp; Dir</span><span class="tt-power-val" style="color:#a7f3d0;">\' + ob.windCardinal + \' (\' + ob.windDirDeg + \'°) @ \' + ob.windMph + \' mph (\' + ob.windKt + \' kt)</span></div>\' +',
  '        \'</div>\' +'
].join('\n');

const newWxTooltip = [
  '        \'<div class="tt-power-grid">\' +',
  '          \'<div class="tt-power-box"><span class="tt-power-label">Temp / Dew Point</span><span class="tt-power-val" style="color:#fb7185;">\' + ob.tempF + \'°F <span style="color:#4ade80;">/ DP \' + (ob.dewpF !== undefined ? ob.dewpF : (ob.tempF - 6)) + \'°F</span></span></div>\' +',
  '          \'<div class="tt-power-box"><span class="tt-power-label">Wind Barb (\' + (ob.skyCover || "SCT") + \' Sky)</span><span class="tt-power-val" style="color:#38bdf8;">\' + ob.windCardinal + \' (\' + ob.windDirDeg + \'°) @ \' + ob.windKt + \' kt (\' + ob.windMph + \' mph)</span></div>\' +',
  '        \'</div>\' +'
].join('\n');

if (renSrc.includes(oldWxTooltip)) {
  renSrc = renSrc.replace(oldWxTooltip, newWxTooltip);
}

fs.writeFileSync(rendererPath, renSrc, 'utf8');

// ============================================================================
// 3. UPDATE index.html — NWS STATION PLOT & WIND BARB LEGEND
// ============================================================================
if (fs.existsSync(indexPath)) {
  let htmlSrc = fs.readFileSync(indexPath, 'utf8');
  htmlSrc = htmlSrc.replace(
    '<div class="legend-chip" title="Wind Vector Arrow &amp; Temperature"><span style="color:#a7f3d0; font-size:9px; font-weight:700;">➤</span>Wind/Temp</div>',
    '<div class="legend-chip" title="NWS Station Plot: Red=Temp(°F), Green=DewPt(°F), White=Pres(mb), Circle=Sky Cover, Barb=Wind(kt)"><span style="color:#38bdf8; font-size:9.5px; font-weight:700;">◓🎏</span>NWS Plot/Barb</div>'
  );
  fs.writeFileSync(indexPath, htmlSrc, 'utf8');
  console.log('✅ [index.html] Updated weather legend chip for NWS Station Plots & Wind Barbs.');
}

// ============================================================================
// 4. SYNTAX CHECK ALL MODIFIED JAVASCRIPT FILES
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
// 5. SYNCHRONIZE <input_data> CDATA BLOCKS IN ALL Globe XML Prompt*.xml FILES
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
  'Globe XML Prompt_11.xml',
  'Globe XML Prompt_12.xml',
  'Globe XML Prompt_13.xml',
  'Globe XML Prompt_14.xml',
  'Globe XML Prompt_15.xml',
  'Globe XML Prompt_16.xml'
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
console.log('🚀 NOAA / NWS Surface Station Plots & Wind Barbs Ready! Run ./run.sh');
console.log('====================================================================');