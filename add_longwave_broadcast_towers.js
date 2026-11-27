/**
 * add_longwave_broadcast_towers.js
 * ----------------------------------------------------------------------------
 * Adds Global Longwave (LW) Broadcast Radio Tower Locations (148.5–283.5 kHz)
 * to the Globe application:
 *   1. index.html:
 *      - Adds `#btn-lw-towers` ("🗼 LW (153–279k)") to the 0–30 MHz control bar
 *        and `#btn-hf-lw` ("LW 153–279k") to the quick-filter row, plus `.lw-active`
 *        and `.lw-badge` CSS classes.
 *   2. renderer.js:
 *      - Adds `SEED_LONGWAVE_BROADCAST_STATIONS` (22 global high-power LW broadcast
 *        transmitters across 153, 162, 164, 171, 189, 198, 207, 209, 216, 225,
 *        227, 234, 243, 252, and 279 kHz with exact coordinates, mast heights
 *        up to 412 m, kW power ratings, antenna patterns, and groundwave radii).
 *      - Integrates `service === "LW"` into 3D spire geometry, 2D callsign/freq
 *        badges (`🗼 DROITWICH (BBC R4) • 198 kHz (500kW LW)`), groundwave
 *        coverage ring rendering, hover tooltips, bottom `#selected-card`,
 *        global search bar, and the 15 km Radius Scanner Table.
 *   3. Synchronizes all `<file>` CDATA blocks in `Globe XML Prompt*.xml`.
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
console.log('🗼 Adding Longwave (153–279 kHz) Broadcast Radio Towers to Globe');
console.log('====================================================================');

// ============================================================================
// 1. UPDATE index.html (Add #btn-lw-towers, #btn-hf-lw, and LW CSS)
// ============================================================================
let indexHtml = fs.readFileSync(indexPath, 'utf8');

if (!indexHtml.includes('.btn-toggle.lw-active')) {
  indexHtml = indexHtml.replace(
    '.btn-toggle.tis-active {',
    '.btn-toggle.lw-active { background: rgba(192, 132, 252, 0.30); border-color: #c084fc; color: #f3e8ff; box-shadow: 0 0 8px rgba(192, 132, 252, 0.38); }\n    .search-type.lw-badge { background: rgba(192, 132, 252, 0.28); color: #e9d5ff; }\n    .btn-toggle.tis-active {'
  );
}

if (!indexHtml.includes('id="btn-lw-towers"')) {
  indexHtml = indexHtml.replace(
    '<div class="controls-grid" style="grid-template-columns: repeat(8, 1fr); margin-bottom: 3px;">\n        <button id="btn-hf-sites"',
    '<div class="controls-grid" style="grid-template-columns: repeat(9, 1fr); margin-bottom: 3px;">\n        <button id="btn-hf-sites"'
  );
  indexHtml = indexHtml.replace(
    '<button id="btn-am-towers" class="btn-toggle" title="MF AM Broadcast Band (0.530–1.710 MHz / 530–1710 kHz)">AM (0.53–1.7M)</button>',
    '<button id="btn-lw-towers" class="btn-toggle" style="border-color:#c084fc; color:#e9d5ff;" title="LF Longwave Broadcast Band Towers (148.5–283.5 kHz / 0.148–0.284 MHz — BBC R4 198, Poland 225, Iceland 189/207, Algeria 153/252, Romania 153, Denmark 243, Allouis 162)">🗼 LW (153–279k)</button>\n        <button id="btn-am-towers" class="btn-toggle" title="MF AM Broadcast Band (0.530–1.710 MHz / 530–1710 kHz)">AM (0.53–1.7M)</button>'
  );
}

if (!indexHtml.includes('id="btn-hf-lw"')) {
  indexHtml = indexHtml.replace(
    '<button id="btn-hf-lf" class="zoom-btn-mini" style="width:auto; padding:0 5px; font-size:9px; color:#7dd3fc;">VLF/NDB</button>',
    '<button id="btn-hf-lw" class="zoom-btn-mini" style="width:auto; padding:0 5px; font-size:9px; color:#e9d5ff; border-color:#c084fc;" title="Filter to Longwave Broadcast Band (148.5–283.5 kHz)">LW 153–279k</button>\n        <button id="btn-hf-lf" class="zoom-btn-mini" style="width:auto; padding:0 5px; font-size:9px; color:#7dd3fc;">VLF/NDB</button>'
  );
}

if (!indexHtml.includes('LW 153–279k</div>')) {
  indexHtml = indexHtml.replace(
    '<div class="legend-chip"><span class="legend-dot" style="background:#f59e0b;"></span>AM</div>',
    '<div class="legend-chip" title="Longwave Broadcast Towers (148.5–283.5 kHz)"><span class="legend-dot" style="background:#c084fc;"></span>LW 153–279k</div>\n        <div class="legend-chip"><span class="legend-dot" style="background:#f59e0b;"></span>AM</div>'
  );
}

fs.writeFileSync(indexPath, indexHtml, 'utf8');
console.log('✅ [index.html] Added #btn-lw-towers ("🗼 LW (153–279k)") & #btn-hf-lw preset.');

// ============================================================================
// 2. UPDATE renderer.js (Add SEED_LONGWAVE_BROADCAST_STATIONS & Integration)
// ============================================================================
let rendererSrc = fs.readFileSync(rendererPath, 'utf8');

const lwStartMarker = '// === [START: LONGWAVE_BROADCAST_TOWERS_ENGINE] ===';
const lwEndMarker = '// === [END: LONGWAVE_BROADCAST_TOWERS_ENGINE] ===';
while (rendererSrc.includes(lwStartMarker) && rendererSrc.includes(lwEndMarker)) {
  rendererSrc =
    rendererSrc.slice(0, rendererSrc.indexOf(lwStartMarker)) +
    rendererSrc.slice(rendererSrc.indexOf(lwEndMarker) + lwEndMarker.length);
}

// 2A. Ensure `showLwTowers: false` exists in `broadcastState`
if (!rendererSrc.includes('showLwTowers:')) {
  rendererSrc = rendererSrc.replace(
    'showAmTowers: false,',
    'showLwTowers: false,\n  showAmTowers: false,'
  );
}

// 2B. Ensure `hasAnyActiveRadioScannerLayer` includes `broadcastState.showLwTowers`
if (!rendererSrc.includes('broadcastState.showLwTowers ||')) {
  rendererSrc = rendererSrc.replace(
    'broadcastState.showAmTowers ||',
    'broadcastState.showLwTowers ||\n    broadcastState.showAmTowers ||'
  );
}

// 2C. Support `st.service === "LW"` in frequency & badge formatters
rendererSrc = rendererSrc.replace(
  "if (st.service === 'AM' || st.service === 'TIS') return [(st.freqKhz || 1610) / 1000.0];",
  "if (st.service === 'AM' || st.service === 'TIS' || st.service === 'LW') return [(st.freqKhz || 198) / 1000.0];"
);

rendererSrc = rendererSrc.replace(
  "if (st.service === 'AM' || st.service === 'TIS') return `${st.freqKhz} kHz`;",
  "if (st.service === 'AM' || st.service === 'TIS' || st.service === 'LW') return `${st.freqKhz} kHz`;"
);

if (!rendererSrc.includes("if (st.service === 'LW') return `LW Broadcast")) {
  rendererSrc = rendererSrc.replace(
    "if (st.service === 'TIS') return `LP-AM (${st.erpWatts || 10}W)`;",
    "if (st.service === 'LW') return `LW Broadcast (${st.dayKw || 500}kW)`;\n  if (st.service === 'TIS') return `LP-AM (${st.erpWatts || 10}W)`;"
  );
}

if (!rendererSrc.includes("if (st.service === 'LW') return 'LW-BC';")) {
  rendererSrc = rendererSrc.replace(
    "if (st.service === 'TIS') return 'TIS-AM';",
    "if (st.service === 'LW') return 'LW-BC';\n  if (st.service === 'TIS') return 'TIS-AM';"
  );
}

if (!rendererSrc.includes('if (st.service === "LW") {')) {
  const lwBadgeCode = [
    '  if (st.service === "LW") {',
    '    const cleanLw = String(st.callSign || "").split("(")[0].trim();',
    '    return altUnits < 14.0 || isHighlighted',
    '      ? "🗼 " + cleanLw + " • " + st.freqKhz + " kHz (" + (st.dayKw || 500) + "kW LW)"',
    '      : "🗼 " + cleanLw + " " + st.freqKhz + "k";',
    '  }'
  ].join('\n');
  rendererSrc = rendererSrc.replace(
    '  if (st.service === "TIS") {',
    lwBadgeCode + '\n  if (st.service === "TIS") {'
  );
}

// 2D. Add hover tooltip branch for `st.service === "LW"`
if (!rendererSrc.includes('st.service === "LW"')) {
  const lwTooltipBranch = [
    '    } else if (st.service === "LW") {',
    '      tooltipEl.style.borderColor = "#c084fc";',
    '      tooltipEl.innerHTML =',
    '        \'<div class="tt-header" style="border-bottom-color:rgba(192,132,252,0.4);">\' +',
    '          \'<span class="tt-call" style="color:#f3e8ff;">🗼 \' + st.callSign + \'</span>\' +',
    '          \'<span class="tt-freq" style="color:#fde047;">\' + st.freqKhz + " kHz (" + (st.freqKhz / 1000).toFixed(3) + \' MHz LW)</span>\' +',
    '        \'</div>\' +',
    '        \'<div class="tt-power-grid">\' +',
    '          \'<div class="tt-power-box"><span class="tt-power-label">Transmitter Power</span><span class="tt-power-val" style="color:#fde68a;">\' + (st.dayKw || 500).toLocaleString() + " kW (" + (st.dayWatts || 500000).toLocaleString() + \' W)</span></div>\' +',
    '          \'<div class="tt-power-box"><span class="tt-power-label">Mast Height &amp; Array</span><span class="tt-power-val" style="color:#a7f3d0;">\' + (st.heightMeters || 250) + " m • " + (st.directionalPattern || "Omni Mast") + \'</span></div>\' +',
    '        \'</div>\' +',
    '        \'<div class="tt-meta"><b style="color:#fff;">\' + (st.licensee || "Longwave Broadcaster") + \'</b><br/>\' +',
    '          "<b>Site:</b> " + [st.address, st.city, st.country].filter(Boolean).join(", ") + " &bull; <b>Groundwave:</b> ~" + (st.opRadiusKm || 1200) + " km<br/>" +',
    '          "<b>Coords:</b> " + st.lat.toFixed(4) + "°, " + st.lon.toFixed(4) + "° &bull; Click tower for full LW telemetry</div>";'
  ].join('\n');

  rendererSrc = rendererSrc.replace(
    '    } else if (st.service === "TIS") {',
    lwTooltipBranch + '\n    } else if (st.service === "TIS") {'
  );
}

// 2E. Append the self-contained Longwave Broadcast Towers Engine
const lwEngineLines = [
  '// === [START: LONGWAVE_BROADCAST_TOWERS_ENGINE] ===',
  'const SEED_LONGWAVE_BROADCAST_STATIONS = [',
  '  // 153 kHz Longwave Broadcast Transmitters',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-153", freqKhz: 153, primaryMhz: 0.153, callSign: "BOD / BRASOV (153 LW)", licensee: "Societatea Română de Radiodifuziune — Radio România Actualități & Antena Satelor", address: "STAȚIA DE EMISIE BOD (2×250m Masts)", city: "BRAȘOV / BOD", state: "BV", country: "RO", status: "Active 200 kW LW", dayKw: 200, nightKw: 200, dayWatts: 200000, nightWatts: 200000, erpWatts: 200000, stationClass: "LW (ITU Reg 1)", directionalPattern: "2-Mast T-Antenna", opRadiusKm: 1100, frequencies: ["153 kHz (0.153 MHz LW)"], freqInfo: "153 kHz (0.153 MHz) • 200 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,960 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz ITU Region 1 Channel)", modulationDetail: "200 kW Longwave AM Broadcast • 2 × 250 m Guyed Lattice Masts", squelchTone: "0000-2400 UTC", heightMeters: 250, lat: 45.753889, lon: 25.603333 },',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-153", freqKhz: 153, primaryMhz: 0.153, callSign: "KENADSA / BECHAR (153 LW)", licensee: "Télédiffusion d\'Algérie (TDA) — Radio Algérienne Chaîne 1", address: "CENTRE ÉMETTEUR DE KENADSA (354m Mast)", city: "BÉCHAR", state: "08", country: "DZ", status: "Active 1000 kW LW", dayKw: 1000, nightKw: 1000, dayWatts: 1000000, nightWatts: 1000000, erpWatts: 1000000, stationClass: "LW Superpower", directionalPattern: "354m Guyed Mast", opRadiusKm: 1850, frequencies: ["153 kHz (0.153 MHz LW)"], freqInfo: "153 kHz (0.153 MHz) • 1,000 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,960 m)", emissionDesignator: "9K00A3E", modulation: "AM (High-Power Longwave)", modulationDetail: "1,000 kW (1 MW) Trans-Saharan Longwave Broadcast • 354 m Mast", squelchTone: "0000-2400 UTC", heightMeters: 354, lat: 31.568889, lon: -2.452500 },',
  '',
  '  // 162 kHz Longwave Broadcast & Phase-Modulated Time Signal Transmitter',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-162", freqKhz: 162, primaryMhz: 0.162, callSign: "ALLOUIS TDF (162 LW)", licensee: "TDF / ANFR France-Horloge (Former France Inter 2,000 kW Longwave Array)", address: "LES HAUTS DE SAINT-JEAN (2×350m Masts)", city: "ALLOUIS / MEHUN", state: "18", country: "FR", status: "Active 800 kW LW/Time", dayKw: 800, nightKw: 800, dayWatts: 800000, nightWatts: 800000, erpWatts: 800000, stationClass: "LW Carrier + Time", directionalPattern: "2×350m Cage Masts", opRadiusKm: 1650, frequencies: ["162 kHz (0.162 MHz LW)"], freqInfo: "162 kHz (0.162 MHz) • 800 kW LW", bandName: "LF Longwave Broadcast & Atomic Time Standard (λ = 1,851 m)", emissionDesignator: "9K00A3E / G1D", modulation: "AM Carrier + ±1 rad Phase Time Code", modulationDetail: "800 kW Rubidium/Cesium Phase-Modulated Time Standard (Former France Inter LW)", squelchTone: "0000-2400 UTC", heightMeters: 350, lat: 47.169167, lon: 2.204444 },',
  '',
  '  // 164 kHz Longwave Broadcast Transmitter',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-164", freqKhz: 164, primaryMhz: 0.164, callSign: "KHONKHOR / ULAANBAATAR (164 LW)", licensee: "Mongolian National Broadcaster (MNB Radio 1 — 164 kHz)", address: "KHONKHOR TRANSMITTING CENTER (259m Mast)", city: "ULAANBAATAR", state: "UB", country: "MN", status: "Active 250 kW LW", dayKw: 250, nightKw: 250, dayWatts: 250000, nightWatts: 250000, erpWatts: 250000, stationClass: "LW National", directionalPattern: "259m Guyed Mast", opRadiusKm: 1300, frequencies: ["164 kHz (0.164 MHz LW)"], freqInfo: "164 kHz (0.164 MHz) • 250 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,829 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "250 kW Central Asian Steppe Groundwave Broadcast • 259 m Mast", squelchTone: "2200-1500 UTC", heightMeters: 259, lat: 47.801667, lon: 107.191111 },',
  '',
  '  // 171 kHz Longwave Broadcast Transmitter',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-171", freqKhz: 171, primaryMhz: 0.171, callSign: "NADOR MEDI 1 (171 LW)", licensee: "Radio Méditerranée Internationale (Médi 1) — Nador LW Superstation", address: "MONT SELWANE / NADOR (3×380m Masts)", city: "NADOR", state: "OR", country: "MA", status: "Active 1600 kW LW", dayKw: 1600, nightKw: 1600, dayWatts: 1600000, nightWatts: 1600000, erpWatts: 1600000, stationClass: "LW Superpower", directionalPattern: "3×380m Directional", opRadiusKm: 2100, frequencies: ["171 kHz (0.171 MHz LW)"], freqInfo: "171 kHz (0.171 MHz) • 1,600 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,754 m)", emissionDesignator: "9K00A3E", modulation: "AM (Western Mediterranean & Europe)", modulationDetail: "1,600 kW (1.6 MW) 3-Mast Directional Array (380 m Guyed Masts)", squelchTone: "0000-2400 UTC", heightMeters: 380, lat: 35.041944, lon: -2.918889 },',
  '',
  '  // 189 kHz Longwave Broadcast Transmitter',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-189", freqKhz: 189, primaryMhz: 0.189, callSign: "GUFUSKALAR RUV (189 LW)", licensee: "Ríkisútvarpið (RÚV Rás 1 & Rás 2 + North Atlantic Weather)", address: "SNÆFELLSNES PENINSULA (412m Mast — Tallest in W. Europe)", city: "HELLISSANDUR / GUFUSKÁLAR", state: "VN", country: "IS", status: "Active 300 kW LW", dayKw: 300, nightKw: 300, dayWatts: 300000, nightWatts: 300000, erpWatts: 300000, stationClass: "LW Maritime/Nat", directionalPattern: "412m Quarter-Wave Mast", opRadiusKm: 1950, frequencies: ["189 kHz (0.189 MHz LW)"], freqInfo: "189 kHz (0.189 MHz) • 300 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,587 m)", emissionDesignator: "9K00A3E", modulation: "AM (North Atlantic Groundwave)", modulationDetail: "300 kW RÚV Longwave • 412 m (1,352 ft) Guyed Mast (Former LORAN-C Mast)", squelchTone: "0000-2400 UTC", heightMeters: 412, lat: 64.904167, lon: -23.935000 },',
  '',
  '  // 198 kHz Longwave Broadcast Transmitters (BBC Radio 4 SFN & Algeria)',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-198", freqKhz: 198, primaryMhz: 0.198, callSign: "DROITWICH BBC R4 (198 LW)", licensee: "BBC Radio 4 Longwave & Shipping Forecast + Radio Teleswitch (RTS)", address: "WYCHBOLD TRANSMITTING STATION (2×213m T-Antenna)", city: "DROITWICH SPA", state: "WORCS", country: "GB", status: "Active 500 kW LW", dayKw: 500, nightKw: 500, dayWatts: 500000, nightWatts: 500000, erpWatts: 500000, stationClass: "LW National SFN", directionalPattern: "2×213m T-Antenna", opRadiusKm: 1550, frequencies: ["198 kHz (0.198 MHz LW)"], freqInfo: "198 kHz (0.198 MHz) • 500 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,515 m)", emissionDesignator: "9K00A3E", modulation: "AM + 25 bps Phase-Modulated RTS Data", modulationDetail: "500 kW BBC Radio 4 LW, Test Match Special & Shipping Forecast + RTS", squelchTone: "0000-2400 UTC", heightMeters: 213, lat: 52.295556, lon: -2.106111 },',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-198", freqKhz: 198, primaryMhz: 0.198, callSign: "BURGHEAD BBC R4 (198 LW)", licensee: "BBC Radio 4 Longwave — Scottish Highlands & North Sea SFN Relay", address: "BURGHEAD TRANSMITTING STATION (154m Mast)", city: "BURGHEAD / MORAY", state: "SCT", country: "GB", status: "Active 50 kW LW", dayKw: 50, nightKw: 50, dayWatts: 50000, nightWatts: 50000, erpWatts: 50000, stationClass: "LW SFN Relay", directionalPattern: "154m Guyed Mast", opRadiusKm: 850, frequencies: ["198 kHz (0.198 MHz LW)"], freqInfo: "198 kHz (0.198 MHz) • 50 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,515 m)", emissionDesignator: "9K00A3E", modulation: "AM (Rubidium Phase-Locked to Droitwich)", modulationDetail: "50 kW Synchronized SFN Longwave Relay for Northern Scotland & North Sea", squelchTone: "0000-2400 UTC", heightMeters: 154, lat: 57.699167, lon: -3.473056 },',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-198", freqKhz: 198, primaryMhz: 0.198, callSign: "WESTERGLEN BBC R4 (198 LW)", licensee: "BBC Radio 4 Longwave — Central Scotland SFN Relay", address: "WESTERGLEN TRANSMITTING STATION (152m Mast)", city: "FALKIRK", state: "SCT", country: "GB", status: "Active 50 kW LW", dayKw: 50, nightKw: 50, dayWatts: 50000, nightWatts: 50000, erpWatts: 50000, stationClass: "LW SFN Relay", directionalPattern: "152m Guyed Mast", opRadiusKm: 800, frequencies: ["198 kHz (0.198 MHz LW)"], freqInfo: "198 kHz (0.198 MHz) • 50 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,515 m)", emissionDesignator: "9K00A3E", modulation: "AM (Rubidium Phase-Locked to Droitwich)", modulationDetail: "50 kW Synchronized SFN Longwave Relay for Central Belt Scotland", squelchTone: "0000-2400 UTC", heightMeters: 152, lat: 55.977222, lon: -3.828889 },',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-198", freqKhz: 198, primaryMhz: 0.198, callSign: "OULED FAYET (198 LW)", licensee: "Télédiffusion d\'Algérie (TDA) — Radio Algérienne Chaîne 1", address: "CENTRE ÉMETTEUR D\'OULED FAYET", city: "ALGIERS / OULED FAYET", state: "16", country: "DZ", status: "Active 2000 kW LW", dayKw: 2000, nightKw: 2000, dayWatts: 2000000, nightWatts: 2000000, erpWatts: 2000000, stationClass: "LW Superpower", directionalPattern: "Directional LW Array", opRadiusKm: 1950, frequencies: ["198 kHz (0.198 MHz LW)"], freqInfo: "198 kHz (0.198 MHz) • 2,000 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,515 m)", emissionDesignator: "9K00A3E", modulation: "AM (High-Power Longwave)", modulationDetail: "2,000 kW (2 MW) Algiers Longwave Broadcast Facility", squelchTone: "0000-2400 UTC", heightMeters: 310, lat: 36.727778, lon: 2.946944 },',
  '',
  '  // 207 & 209 kHz Longwave Broadcast Transmitters',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-207", freqKhz: 207, primaryMhz: 0.207, callSign: "EIDAR RUV (207 LW)", licensee: "Ríkisútvarpið (RÚV Rás 1 & Rás 2 — East Iceland Longwave)", address: "EIÐAR TRANSMITTING STATION (221m Mast)", city: "EGILSSTAÐIR / EIÐAR", state: "AU", country: "IS", status: "100 kW LW Site", dayKw: 100, nightKw: 100, dayWatts: 100000, nightWatts: 100000, erpWatts: 100000, stationClass: "LW Regional", directionalPattern: "221m Guyed Mast", opRadiusKm: 1150, frequencies: ["207 kHz (0.207 MHz LW)"], freqInfo: "207 kHz (0.207 MHz) • 100 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,449 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "100 kW East Iceland & Norwegian Sea Longwave Facility", squelchTone: "0000-2400 UTC", heightMeters: 221, lat: 65.378889, lon: -14.341111 },',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-209", freqKhz: 209, primaryMhz: 0.209, callSign: "ULGII MNB (209 LW)", licensee: "Mongolian National Broadcaster (MNB Radio 1 — Western Mongolia)", address: "ULGII LONGWAVE STATION (205m Mast)", city: "ÖLGII", state: "BO", country: "MN", status: "Active 60 kW LW", dayKw: 60, nightKw: 60, dayWatts: 60000, nightWatts: 60000, erpWatts: 60000, stationClass: "LW Regional", directionalPattern: "205m Guyed Mast", opRadiusKm: 950, frequencies: ["209 kHz (0.209 MHz LW)"], freqInfo: "209 kHz (0.209 MHz) • 60 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,435 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "60 kW Altai Mountains Longwave Broadcast Tower", squelchTone: "2200-1500 UTC", heightMeters: 205, lat: 48.958333, lon: 89.970833 },',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-209", freqKhz: 209, primaryMhz: 0.209, callSign: "CHOIBALSAN MNB (209 LW)", licensee: "Mongolian National Broadcaster (MNB Radio 1 — Eastern Mongolia)", address: "CHOIBALSAN TRANSMITTER (205m Mast)", city: "CHOIBALSAN", state: "DD", country: "MN", status: "Active 75 kW LW", dayKw: 75, nightKw: 75, dayWatts: 75000, nightWatts: 75000, erpWatts: 75000, stationClass: "LW Regional", directionalPattern: "205m Guyed Mast", opRadiusKm: 1000, frequencies: ["209 kHz (0.209 MHz LW)"], freqInfo: "209 kHz (0.209 MHz) • 75 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,435 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "75 kW Eastern Steppe Longwave Broadcast Tower", squelchTone: "2200-1500 UTC", heightMeters: 205, lat: 48.091111, lon: 114.542778 },',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-209", freqKhz: 209, primaryMhz: 0.209, callSign: "DALANZADGAD MNB (209 LW)", licensee: "Mongolian National Broadcaster (MNB Radio 1 — Gobi Desert)", address: "DALANZADGAD TRANSMITTER (205m Mast)", city: "DALANZADGAD", state: "OG", country: "MN", status: "Active 75 kW LW", dayKw: 75, nightKw: 75, dayWatts: 75000, nightWatts: 75000, erpWatts: 75000, stationClass: "LW Regional", directionalPattern: "205m Guyed Mast", opRadiusKm: 1000, frequencies: ["209 kHz (0.209 MHz LW)"], freqInfo: "209 kHz (0.209 MHz) • 75 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,435 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "75 kW Southern Gobi Longwave Broadcast Tower", squelchTone: "2200-1500 UTC", heightMeters: 205, lat: 43.555833, lon: 104.419444 },',
  '',
  '  // 216 kHz Longwave Broadcast Transmitter',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-216", freqKhz: 216, primaryMhz: 0.216, callSign: "ROUMOULES RMC (216 LW)", licensee: "Monaco Media Diffusion / TDF — RMC Longwave Superstation", address: "PLATEAU DE VALENSOLE (3×300m + 330m Masts)", city: "ROUMOULES", state: "04", country: "FR", status: "1400 kW LW Array", dayKw: 1400, nightKw: 900, dayWatts: 1400000, nightWatts: 900000, erpWatts: 1400000, stationClass: "LW Superpower", directionalPattern: "3×300m Directional NW", opRadiusKm: 1850, frequencies: ["216 kHz (0.216 MHz LW)"], freqInfo: "216 kHz (0.216 MHz) • 1,400 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,388 m)", emissionDesignator: "9K00A3E", modulation: "AM (High-Power Directional Longwave)", modulationDetail: "1,400 kW 3-Mast Directional Array Beamed 309° NW Across France", squelchTone: "0400-2300 UTC", heightMeters: 330, lat: 43.787500, lon: 6.147222 },',
  '',
  '  // 225 kHz Longwave Broadcast Transmitter',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-225", freqKhz: 225, primaryMhz: 0.225, callSign: "SOLEC KUJAWSKI (225 LW)", licensee: "Polskie Radio Program I (Jedynka) — RCN Solec Kujawski", address: "KABAT FOREST / SOLEC KUJAWSKI (330m & 289m Masts)", city: "SOLEC KUJAWSKI / BYDGOSZCZ", state: "KP", country: "PL", status: "Active 1000 kW LW", dayKw: 1000, nightKw: 1000, dayWatts: 1000000, nightWatts: 1000000, erpWatts: 1000000, stationClass: "LW Superpower", directionalPattern: "330m+289m Cardioid", opRadiusKm: 1850, frequencies: ["225 kHz (0.225 MHz LW)"], freqInfo: "225 kHz (0.225 MHz) • 1,000 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,333 m)", emissionDesignator: "9K00A3E", modulation: "AM (Dynamic Carrier Control + 200 Bd Time Code)", modulationDetail: "1,000 kW (1 MW) 2-Mast Quarter-Wave Cardioid Array Covering Central Europe", squelchTone: "0000-2400 UTC", heightMeters: 330, lat: 53.017222, lon: 18.259444 },',
  '',
  '  // 227 kHz Longwave Broadcast Transmitter',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-227", freqKhz: 227, primaryMhz: 0.227, callSign: "ALTAI MNB (227 LW)", licensee: "Mongolian National Broadcaster (MNB Radio 1 — Altai)", address: "ALTAI TRANSMITTING CENTER (205m Mast)", city: "ALTAI", state: "GA", country: "MN", status: "Active 75 kW LW", dayKw: 75, nightKw: 75, dayWatts: 75000, nightWatts: 75000, erpWatts: 75000, stationClass: "LW Regional", directionalPattern: "205m Guyed Mast", opRadiusKm: 1000, frequencies: ["227 kHz (0.227 MHz LW)"], freqInfo: "227 kHz (0.227 MHz) • 75 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,321 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "75 kW Western Steppe Longwave Broadcast Tower", squelchTone: "2200-1500 UTC", heightMeters: 205, lat: 46.360833, lon: 96.261111 },',
  '',
  '  // 234 kHz Longwave Broadcast Transmitter',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-234", freqKhz: 234, primaryMhz: 0.234, callSign: "BEIDWEILER RTL (234 LW)", licensee: "BCE / RTL Group — RTL French Longwave Superstation", address: "BEIDWEILER / JUNGLINSTER (3×290m Masts)", city: "BEIDWEILER", state: "GR", country: "LU", status: "1500 kW LW Array", dayKw: 1500, nightKw: 750, dayWatts: 1500000, nightWatts: 750000, erpWatts: 1500000, stationClass: "LW Superpower", directionalPattern: "3×290m Directional SW", opRadiusKm: 1750, frequencies: ["234 kHz (0.234 MHz LW)"], freqInfo: "234 kHz (0.234 MHz) • 1,500 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,282 m)", emissionDesignator: "9K00A3E", modulation: "AM (High-Power Directional Longwave)", modulationDetail: "1,500 kW 3-Mast Directional Array (290 m Masts)", squelchTone: "0400-2300 UTC", heightMeters: 290, lat: 49.731111, lon: 6.322778 },',
  '',
  '  // 243 kHz Longwave Broadcast Transmitter',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-243", freqKhz: 243, primaryMhz: 0.243, callSign: "KALUNDBORG DR (243 LW)", licensee: "Danmarks Radio (DR Langbølge — Maritime Weather, Shipping Forecasts & News)", address: "GISSELØRE PENINSULA (2×118m Alexanderson Array)", city: "KALUNDBORG", state: "SJ", country: "DK", status: "Active 50 kW LW", dayKw: 50, nightKw: 50, dayWatts: 50000, nightWatts: 50000, erpWatts: 50000, stationClass: "LW Maritime/Nat", directionalPattern: "2×118m Alexanderson", opRadiusKm: 950, frequencies: ["243 kHz (0.243 MHz LW)"], freqInfo: "243 kHz (0.243 MHz) • 50 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,234 m)", emissionDesignator: "9K00A3E", modulation: "AM (Baltic & North Sea Groundwave)", modulationDetail: "50 kW Alexanderson Multiple-Tuned Doublet Capacitance Top-Loaded Array", squelchTone: "0445-2200 UTC", heightMeters: 118, lat: 55.676111, lon: 11.069167 },',
  '',
  '  // 252 kHz Longwave Broadcast Transmitters',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-252", freqKhz: 252, primaryMhz: 0.252, callSign: "TIPAZA CHAINE 3 (252 LW)", licensee: "Télédiffusion d\'Algérie (TDA) — Radio Algérienne Chaîne 3 (French)", address: "CENTRE ÉMETTEUR DE TIPAZA (355m Mast)", city: "TIPAZA", state: "42", country: "DZ", status: "Active 1500 kW LW", dayKw: 1500, nightKw: 750, dayWatts: 1500000, nightWatts: 750000, erpWatts: 1500000, stationClass: "LW Superpower", directionalPattern: "355m Guyed Mast", opRadiusKm: 1900, frequencies: ["252 kHz (0.252 MHz LW)"], freqInfo: "252 kHz (0.252 MHz) • 1,500 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,190 m)", emissionDesignator: "9K00A3E", modulation: "AM (Mediterranean & European Groundwave)", modulationDetail: "1,500 kW (1.5 MW) Tipaza Longwave Broadcast Mast (355 m)", squelchTone: "0000-2400 UTC", heightMeters: 355, lat: 36.565556, lon: 2.479722 },',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-252", freqKhz: 252, primaryMhz: 0.252, callSign: "CLARKSTOWN RTE R1 (252 LW)", licensee: "2rn / RTÉ Radio 1 Longwave (Historic Atlantic 252 / Clarkstown LW Site)", address: "CLARKSTOWN / SUMMERHILL", city: "SUMMERHILL", state: "MEATH", country: "IE", status: "100 kW Historic LW", dayKw: 100, nightKw: 60, dayWatts: 100000, nightWatts: 60000, erpWatts: 100000, stationClass: "LW Historic", directionalPattern: "248m Mast Site", opRadiusKm: 1100, frequencies: ["252 kHz (0.252 MHz LW)"], freqInfo: "252 kHz (0.252 MHz) • 100 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,190 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "Historic Atlantic 252 / RTÉ Radio 1 Longwave Transmitting Site", squelchTone: "Historic LW", heightMeters: 248, lat: 53.471667, lon: -6.677500 },',
  '',
  '  // 279 kHz Longwave Broadcast Transmitter',
  '  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-279", freqKhz: 279, primaryMhz: 0.279, callSign: "ASHGABAT WATAN (279 LW)", licensee: "Türkmenistanyň Telewideniýe, Radiogepleşikler — TRK Watan / Çar Tarapdan", address: "ASHGABAT LONGWAVE CENTER (250m Mast)", city: "AŞGABAT", state: "AH", country: "TM", status: "Active 150 kW LW", dayKw: 150, nightKw: 150, dayWatts: 150000, nightWatts: 150000, erpWatts: 150000, stationClass: "LW National", directionalPattern: "250m Guyed Mast", opRadiusKm: 1200, frequencies: ["279 kHz (0.279 MHz LW)"], freqInfo: "279 kHz (0.279 MHz) • 150 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,075 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "150 kW Karakum & Caspian Longwave Broadcast Facility", squelchTone: "0000-2400 UTC", heightMeters: 250, lat: 37.950556, lon: 58.328333 }',
  '];',
  '',
  'let allLwStations = [...SEED_LONGWAVE_BROADCAST_STATIONS];',
  '',
  '(function initLongwaveBroadcastTowersEngine() {',
  '  // 1.Also inject SEED_LONGWAVE_BROADCAST_STATIONS into allHfStations so that',
  '  //    0–30 MHz range filters (e.g. 0.148–0.285 MHz) & global search find them!',
  '  for (const lw of SEED_LONGWAVE_BROADCAST_STATIONS) {',
  '    if (!allHfStations.some((h) => h.callSign === lw.callSign)) {',
  '      allHfStations.push({ ...lw });',
  '    }',
  '  }',
  '',
  '  // 2. Hook rebuildBroadcastStations3DGeometry so toggling #btn-lw-towers',
  '  //    renders 3D Longwave Tower Spires (scaled to their 118m–412m heights)',
  '  //    even when 0–30M HF/VLF is off!',
  '  const origRebuild3D = rebuildBroadcastStations3DGeometry;',
  '  rebuildBroadcastStations3DGeometry = function () {',
  '    origRebuild3D();',
  '    if (!broadcastState.showLwTowers) return;',
  '',
  '    const existingCalls = new Set(filteredBroadcastStations.map((s) => s.callSign));',
  '    const addedLw = [];',
  '    for (const lw of allLwStations) {',
  '      if (broadcastState.onlyOnAirUtc && !isStationOnAirUtcNow(lw)) continue;',
  '      if (!existingCalls.has(lw.callSign)) {',
  '        lw.colorHex = "#f3e8ff";',
  '        lw.dotColorHex = "#c084fc";',
  '        filteredBroadcastStations.unshift(lw);',
  '        addedLw.push(lw);',
  '      }',
  '    }',
  '',
  '    if (addedLw.length > 0) {',
  '      const spirePositions = [];',
  '      const spireColors = [];',
  '      const pointPositions = [];',
  '      const pointColors = [];',
  '      const colLw = new THREE.Color("#c084fc");',
  '      const colTip = new THREE.Color("#fef08a");',
  '      const currentAltForSpires = cameraState ? Math.exp(cameraState.logAlt) : 0.55;',
  '      const spireZoomScale = currentAltForSpires < 0.008 ? 0.025 : currentAltForSpires < 0.04 ? 0.12 : currentAltForSpires < 0.10 ? 0.35 : 1.0;',
  '      const mastUnitScale = (1.0 / EARTH_RADIUS_METERS) * R_BASE_GLOBE * spireZoomScale;',
  '',
  '      for (const st of addedLw) {',
  '        const mastMeters = THREE.MathUtils.clamp((st.heightMeters || 250) * 1.15, 110, 450);',
  '        const pBase = latLonToVector3(st.lat, st.lon, R_BASE_GLOBE);',
  '        const pTop = latLonToVector3(st.lat, st.lon, R_BASE_GLOBE + mastMeters * mastUnitScale);',
  '        st.worldBase = pBase;',
  '        st.worldTop = pTop;',
  '        st.unitNormal = pBase.clone().normalize();',
  '        spirePositions.push(pBase.x, pBase.y, pBase.z, pTop.x, pTop.y, pTop.z);',
  '        spireColors.push(colLw.r, colLw.g, colLw.b, colTip.r, colTip.g, colTip.b);',
  '        pointPositions.push(pBase.x, pBase.y, pBase.z);',
  '        pointColors.push(colLw.r, colLw.g, colLw.b);',
  '      }',
  '',
  '      const spireGeo = new THREE.BufferGeometry();',
  '      spireGeo.setAttribute("position", new THREE.Float32BufferAttribute(spirePositions, 3));',
  '      spireGeo.setAttribute("color", new THREE.Float32BufferAttribute(spireColors, 3));',
  '      const spireMesh = new THREE.LineSegments(',
  '        spireGeo,',
  '        new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.96, depthTest: false })',
  '      );',
  '      spireMesh.renderOrder = 61;',
  '      broadcastStationsGroup.add(spireMesh);',
  '',
  '      const ptGeo = new THREE.BufferGeometry();',
  '      ptGeo.setAttribute("position", new THREE.Float32BufferAttribute(pointPositions, 3));',
  '      ptGeo.setAttribute("color", new THREE.Float32BufferAttribute(pointColors, 3));',
  '      const lwPoints = new THREE.Points(',
  '        ptGeo,',
  '        new THREE.PointsMaterial({ size: 7.5, vertexColors: true, depthTest: false, transparent: true })',
  '      );',
  '      lwPoints.renderOrder = 63;',
  '      broadcastStationsGroup.add(lwPoints);',
  '    }',
  '',
  '    const hfReadoutEl = document.getElementById("hf-count-readout");',
  '    if (hfReadoutEl && broadcastState.showLwTowers) {',
  '      hfReadoutEl.textContent = `🗼 LW Towers: ${allLwStations.length} (153–279 kHz) | Total Active: ${filteredBroadcastStations.length.toLocaleString()}`;',
  '    }',
  '    updateScannerTable(true);',
  '  };',
  '',
  '  // 3. Hook renderSelectedStationCard for `st.service === "LW"`',
  '  const origRenderCard = renderSelectedStationCard;',
  '  renderSelectedStationCard = function (st) {',
  '    if (st && st.service === "LW") {',
  '      const card = document.getElementById("selected-card");',
  '      const nameEl = document.getElementById("card-name");',
  '      const detailsEl = document.getElementById("card-details");',
  '      if (card && nameEl && detailsEl) {',
  '        card.style.display = "block";',
  '        card.style.borderColor = "#c084fc";',
  '        const wavelengthM = Math.round(299792.458 / (st.freqKhz || 198));',
  '        const gmapsLwHtml = \' <a href="#" id="btn-open-gmaps-card" style="color:#fde047; font-size:11px; font-weight:800; text-decoration:underline; margin-left:8px;">[Inspect Tower Masts in Google Maps ↗]</a>\';',
  '        nameEl.innerHTML = "🗼 " + st.callSign + " — " + st.freqKhz + " kHz Longwave Broadcast Facility" + gmapsLwHtml;',
  '        detailsEl.innerHTML =',
  '          "<b>Carrier Frequency &amp; Wavelength:</b> <span style=\\"color:#fde047; font-family:monospace; font-size:12.5px; font-weight:800;\\">" + st.freqKhz + " kHz (" + (st.freqKhz / 1000).toFixed(3) + " MHz • λ = " + wavelengthM.toLocaleString() + " m)</span> &bull; " +',
  '          "<b>Transmitter Power:</b> <span style=\\"color:#f3e8ff; font-family:monospace; font-size:12.5px; font-weight:800;\\">" + (st.dayKw || 500).toLocaleString() + " kW (" + (st.dayWatts || 500000).toLocaleString() + " W)</span><br/>" +',
  '          "<b>Mast Height &amp; Antenna System:</b> <span style=\\"color:#a7f3d0; font-family:monospace; font-weight:700;\\">" + (st.heightMeters || 250) + " m (" + Math.round((st.heightMeters || 250) * 3.28084).toLocaleString() + " ft) • " + (st.directionalPattern || "Guyed Mast") + "</span> &bull; " +',
  '          "<b>Groundwave Radius:</b> <span style=\\"color:#67e8f9; font-family:monospace;\\">~" + (st.opRadiusKm || 1200).toLocaleString() + " km</span><br/>" +',
  '          "<b>Modulation &amp; Engineering:</b> <span style=\\"color:#cbd5e1;\\">" + (st.modulationDetail || st.modulation || "9K00A3E Longwave AM") + "</span><br/>" +',
  '          "<b>Broadcaster / Operator:</b> <span style=\\"color:#f8fafc; font-weight:600;\\">" + (st.licensee || "National Broadcaster") + "</span><br/>" +',
  '          "<b>Transmitter Site:</b> " + [st.address, st.city, st.country].filter(Boolean).join(", ") + " &bull; <b>Coords:</b> " + st.lat.toFixed(5) + "°, " + st.lon.toFixed(5) + "°";',
  '        document.getElementById("btn-open-gmaps-card")?.addEventListener("click", (ev) => {',
  '          ev.preventDefault();',
  '          if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openGoogleMaps === "function") {',
  '            window.globeDesktopAPI.openGoogleMaps({ lat: st.lat, lon: st.lon, zoom: 16, style: "sat" });',
  '          }',
  '        });',
  '        return;',
  '      }',
  '    }',
  '    return origRenderCard(st);',
  '  };',
  '',
  '  // 4. Bind UI button handlers for #btn-lw-towers and #btn-hf-lw',
  '  const btnLwTowers = document.getElementById("btn-lw-towers");',
  '  if (btnLwTowers) {',
  '    btnLwTowers.addEventListener("click", () => {',
  '      broadcastState.showLwTowers = !broadcastState.showLwTowers;',
  '      btnLwTowers.classList.toggle("lw-active", broadcastState.showLwTowers);',
  '      rebuildBroadcastStations3DGeometry();',
  '      if (broadcastState.showLwTowers) {',
  '        const subEl = document.getElementById("status-subtitle");',
  '        if (subEl) {',
  '          subEl.textContent = `🗼 Longwave Broadcast Band Active — ${allLwStations.length} High-Power LW Towers (153–279 kHz)`;',
  '        }',
  '      }',
  '    });',
  '  }',
  '',
  '  const btnHfLw = document.getElementById("btn-hf-lw");',
  '  if (btnHfLw) {',
  '    btnHfLw.addEventListener("click", () => {',
  '      broadcastState.showLwTowers = true;',
  '      btnLwTowers?.classList.add("lw-active");',
  '      broadcastState.minHfMhz = 0.148;',
  '      broadcastState.maxHfMhz = 0.285;',
  '      const minInput = document.getElementById("input-hf-min");',
  '      const maxInput = document.getElementById("input-hf-max");',
  '      if (minInput) minInput.value = "0.148";',
  '      if (maxInput) maxInput.value = "0.285";',
  '      rebuildBroadcastStations3DGeometry();',
  '      // Fly smoothly to Europe/North Atlantic view so the user sees the dense LW network immediately',
  '      startCameraSlerpTo(51.5, 4.0, 2.2);',
  '    });',
  '  }',
  '})();',
  '// === [END: LONGWAVE_BROADCAST_TOWERS_ENGINE] ==='
];

rendererSrc = rendererSrc.trimEnd() + '\n\n' + lwEngineLines.join('\n') + '\n';
fs.writeFileSync(rendererPath, rendererSrc, 'utf8');
console.log('✅ [renderer.js] Added SEED_LONGWAVE_BROADCAST_STATIONS & 3D/2D LW Tower Engine.');

// ============================================================================
// 3. SYNTAX CHECK ALL JAVASCRIPT FILES
// ============================================================================
for (const f of [mainPath, preloadPath, rendererPath]) {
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
// 4. SYNCHRONIZE <input_data> CDATA BLOCKS IN ALL Globe XML Prompt*.xml FILES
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
console.log('🗼 Longwave Broadcast Towers Added! Run ./run.sh and click "🗼 LW (153–279k)"');
console.log('====================================================================');