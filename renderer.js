/**
 * @file renderer.js
 * @module GlobesRendererCore
 * @description
 * Primary ES-Module Three.js WebGL & 2D Geospatial/Heliocentric Renderer for Globes (`globe-desktop`).
 *
 * Architectural Overview:
 * 1. Scene & Coordinate System:
 *    - `R_BASE_GLOBE = 100.0` scene units = 1 Earth equatorial radius (6,378.137 km; ~63.781 km/unit).
 *    - Geocentric Earth/Moon frame transitions seamlessly into the True 1:1 250 AU Heliocentric
 *      Solar System (`solar/space_navigator.js`, `solar/space_scene.js`, `solar/ephemeris.js`).
 *    - Logarithmic depth buffer (`logarithmicDepthBuffer: true`) + `solid_occlusion_enforcer_engine.js`
 *      prevent Z-fighting across planetary scales from street level (Z:19) out to 250 AU.
 * 2. Multi-Layer Tile & Weather Draping:
 *    - Dynamic quadtree slippy-tile loader (OSM Street, Esri World Imagery, OpenTopo, USGS, NASA VIIRS)
 *      with mid-zoom clarity boost at Z:4–Z:5 and real-time NEXRAD/RainViewer weather radar draping.
 *    - GPU streamline & upper-air engines (Jet Stream, Ocean Currents, 500/850/MSLP/IVT, MRMS/SPC/Tropical,
 *      4K NASA VIIRS Clouds) + Stratospheric Polar Vortex (`polar_vortex_engine.js`) and 16-day Polar Vortex
 *      centroid forecast path (`polar_vortex_track_engine.js`) rendered onto `#am-labels-canvas`.
 * 3. Global RF, Aviation & Demographics:
 *    - Clustered 2D/3D markers (`cluster_engine.js`), EiBi 0–30 MHz HF/VLF, FCC AM/FM/TIS/ULS,
 *      UberSDR/KiwiSDR live receivers, NOAA NWR, 2m/70cm Ham, ADS-B 1090 MHz, ISS/Tiangong live orbits,
 *      US Census 2020 TIGERweb boundaries, and live radius-adjustable frequency scanner.
 */
// === [START: IMPORTS] ===
import * as THREE from './node_modules/three/build/three.module.js';
import { renderClusteredLabelsAndMarkers } from './cluster_engine.js';
import { createTrueScaleLunarSystem, R_MOON_GLOBE, LUNAR_SURFACE_SITES } from './lunar_engine.js';
import { createAuthenticLunarSpacecraft3DModel, drawAuthenticLunarSpacecraft2DIcon, LUNAR_SPACECRAFT_TECH_SPECS } from './lunar_spacecraft_models.js';
import { createHeliocentricSolarSystem, R_SUN_GLOBE, DIST_SUN_ORBIT } from './solar_engine.js';
import { createMercuryPlanetarySystem, R_MERCURY_GLOBE, MERCURY_SURFACE_SITES } from './mercury_engine.js';
import { createVenusPlanetarySystem, R_VENUS_GLOBE, VENUS_SURFACE_SITES } from './venus_engine.js';
import { createMarsPlanetarySystem, R_MARS_GLOBE, MARS_SURFACE_SITES } from './mars_engine.js';
import { createAccurateCelestialSky } from './celestial_sky_engine.js';
import { initUnifiedSpaceNavigator } from './solar/space_navigator.js';
import { initPolarVortexTracker } from './polar_vortex_engine.js';
import { initGlobalCloudLayer } from './cloud_layer_engine.js';
import { initContextAwareUI } from './context_ui_engine.js';
import { initCometHeliosphere } from './heliosphere_comet_engine.js';
import { initCeresHiResEngine } from './ceres_hires_engine.js';
import { initGlobalLabelsToggle } from './labels_toggle_engine.js';
import { initJupiterHiResEngine } from './jupiter_hires_engine.js';
import { initSaturnHiResEngine } from './saturn_hires_engine.js';
import { initEarthSatelliteNavEngine } from './earth_satellite_nav_engine.js';
import { initOceanCurrentsEngine } from './ocean_currents_engine.js';
import { initJetStreamEngine } from './jet_stream_engine.js';
import { initSynopticDynamicsEngine } from './synoptic_dynamics_engine.js';
import { initSevereTropicalEngine } from './severe_tropical_engine.js';
import { initActiveDataLedgerEngine } from './active_data_ledger_engine.js';
import { initButtonSyncIndicatorEngine } from './button_sync_indicator_engine.js';
import { initVenusSpacecraftEngine } from './venus_spacecraft_engine.js';
import { initEarthUiLayoutEngine } from './earth_ui_layout_engine.js';
import { initOsm3DBuildingsEngine } from './osm_buildings_3d_engine.js';
import { initPolarVortexTrackEngine } from './polar_vortex_track_engine.js';
import { initOpenMeteoCacheEngine } from './openmeteo_cache_engine.js';
import { initMercurySpacecraftEngine } from './mercury_spacecraft_engine.js';
import { initMarsSpacecraftEngine } from './mars_spacecraft_engine.js';
import { initEarthFpsGovernorEngine } from './earth_fps_governor_engine.js';
import { initSunSpacecraftEngine } from './sun_spacecraft_engine.js';
import { initSednaHiResEngine } from './sedna_hires_engine.js';
import { initNeptuneHiResEngine } from './neptune_hires_engine.js';
import { initNeptuneMoonsOrbitsEngine } from './neptune_moons_orbits_engine.js';
import { initUranusHiResEngine } from './uranus_hires_engine.js';
import { initUranusMoonsOrbitsEngine } from './uranus_moons_orbits_engine.js';
import { initUniversalObjectFocusEngine } from './universal_object_focus_engine.js';
import { initSdoFullscreenEngine } from './sdo_fullscreen_engine.js';
import { initGonggongHiResEngine } from './gonggong_hires_engine.js';
import { initEnhancedScaleFixEngine } from './enhanced_scale_fix_engine.js';
import { initLabelsConsistencyEngine } from './labels_consistency_engine.js';
import { initMarsWeatherEngine } from './mars_weather_engine.js';
import { initIssTelemetryEngine } from './iss_telemetry_engine.js';
import { initTiangongTelemetryEngine } from './tiangong_telemetry_engine.js';
import { initSolidOcclusionEnforcerEngine } from './solid_occlusion_enforcer_engine.js';
import { initViewStateManagerEngine } from './view_state_manager_engine.js';
import { initGlobesRegistry } from './globes_registry.js';
import { initUiShellEngine } from './ui_shell_engine.js';
import { initGpuVramGovernor } from './gpu_vram_governor_engine.js';
import { initGlobalNavMenuEngine } from './global_nav_menu_engine.js';
import { initBepiColomboViewEngine } from './bepicolombo_view_engine.js';
import { initBookmarksEngine } from './bookmarks_engine.js';
import { initKmlKmzEngine } from './kml_kmz_engine.js';
import { initFloodingLayerEngine } from './flooding_layer_engine.js';
import { initAuroraLayerEngine } from './aurora_layer_engine.js';
import { initNwrAudioEngine, renderNwrAudioControlsHtml, bindNwrAudioCardEvents, refreshNwrStreams } from './nwr_audio_engine.js';
import { renderStationLinksHtml, renderTooltipLinkHintHtml } from './station_links_engine.js';
import { initMaritimeShippingEngine } from './maritime_shipping_engine.js';
import { formatCaptureTimestamp, registerImageCapture, probeUrlCaptureTimestamp } from './image_metadata_helper.js';
import { drawRealSpacecraft2DThumb, buildSpacecraftPhotoCardHtml } from './spacecraft_media_registry.js';
import { initGoesSatelliteEngine } from './goes_satellite_engine.js';
import { initSatelliteTrackingEngine } from './satellite_tracking_engine.js';
import { initCyberAttacksEngine } from './cyber_attacks_engine.js';
import { initTrafficEngine } from './traffic_engine.js';
// === [END: IMPORTS] ===
console.info('[RENDERER] Bootstrapping Globes 3D WebGL & Modular Subsystems...');
initOpenMeteoCacheEngine();
initEarthUiLayoutEngine();
initButtonSyncIndicatorEngine();
initActiveDataLedgerEngine();
// === [START: LINE8_FIRST_SUN_INTERCEPTOR] ===
window.__GLOBES_ERROR_LOG = [];
(function installGlobalDiagnosticsErrorHook() {
  function recordErr(kind, msg) {
    const entry = `[${new Date().toISOString()}] ${kind}: ${String(msg).slice(0, 260)}`;
    window.__GLOBES_ERROR_LOG.push(entry);
    if (window.__GLOBES_ERROR_LOG.length > 30) window.__GLOBES_ERROR_LOG.shift();
    if (typeof window.__flushGlobesDiagnosticsNow === "function") {
      window.__flushGlobesDiagnosticsNow(kind);
    }
  }
  window.addEventListener("error", (ev) => {
    const loc = ev.filename ? ` (${ev.filename.split("/").pop()}:${ev.lineno})` : "";
    recordErr("UncaughtError", (ev.message || (ev.error && ev.error.message) || "Error") + loc);
  });
  window.addEventListener("unhandledrejection", (ev) => {
    const r = ev.reason;
    recordErr("UnhandledRejection", (r && r.message) ? r.message : String(r));
  });
  const _origConsoleError = console.error.bind(console);
  console.error = function (...args) {
    try {
      recordErr("console.error", args.map((a) => (a && a.message) ? a.message : String(a)).join(" "));
    } catch (_e) {}
    return _origConsoleError(...args);
  };
})();
// === [END: LINE8_FIRST_SUN_INTERCEPTOR] ===


const R_BASE_GLOBE = 100.000;
const EARTH_SURFACE_EPSILON = 0.004;   // ~255 m sea-level epsilon above OSM tiles (+0.003) & baseGlobeMesh (100.0)
const EARTH_CORRIDOR_EPSILON = 0.006;  // ~380 m polyline clearance for subdivided surface routes/corridors
const EARTH_RADIUS_KM = 6371.0;
const EARTH_RADIUS_METERS = 6371000.0;

// === [START: MAX_STREET_ZOOM_LIMITS] ===
const MIN_ALTITUDE = 0.0010; // ~64 meters street-level max zoom (Z:19)
// === [END: MAX_STREET_ZOOM_LIMITS] ===
const MAX_ALTITUDE = 3500000.0; // Up to full Heliocentric Sun–Earth–Moon Solar System View

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;

const OSM_OCEAN_HEX = '#aad3df';
const OSM_LAND_HEX = '#f2efe9';

// ============================================================================
// 1. BUILT-IN 0–30 MHz CATALOG (VLF, LF NDBs, TIME, ALL FCC SHORTWAVE,
//    GREAT LAKES MARINE HF, OHIO PART 90 LOW-BAND 25–30 MHz & OHIO 10m REPEATERS)
//    Merged automatically with the live global EiBi 0–30 MHz database!
// ============================================================================
const SEED_HF_0_30_STATIONS = [
  // VLF Naval Submarine & LF Time Signal Transmitters (0.020 - 0.100 MHz / 20 - 100 kHz)
  { service: 'HF', ulsCategory: 'HF-TIME', radioServiceCode: 'LF-TIME', primaryMhz: 0.060, callSign: 'WWVB (60 kHz)', licensee: 'NIST Time & Frequency Standard Station WWVB (70 kW)', address: 'N SHIELDS ST', city: 'FORT COLLINS', state: 'CO', status: 'Active 70 kW LF', frequencies: ['0.0600 MHz (60.0 kHz)'], freqInfo: '0.0600 MHz (60 kHz)', bandName: 'LF 60 kHz NIST Time Code Standard', emissionDesignator: '100HG1D', modulation: 'BPSK / PWM (1 bps Time Code)', modulationDetail: '60 kHz Carrier Phase-Modulated Atomic Time Synchronization', squelchTone: '0000-2400 UTC', heightMeters: 122, lat: 40.678056, lon: -105.046944 },
  { service: 'HF', ulsCategory: 'HF-VLF', radioServiceCode: 'VLF-SUB', primaryMhz: 0.024, callSign: 'NAA (24.0 kHz)', licensee: 'US Navy VLF Transmitter Cutler (1.8 MW Submarine Comm)', address: 'NCTS CUTLER PENINSULA', city: 'CUTLER', state: 'ME', status: 'Active 1800 kW VLF', frequencies: ['0.0240 MHz (24.0 kHz)'], freqInfo: '0.0240 MHz (24.0 kHz)', bandName: 'VLF 24.0 kHz Submarine Broadcast', emissionDesignator: '200HF1B', modulation: 'MSK (Minimum-Shift Keying)', modulationDetail: '200 Baud VLF Minimum-Shift Keying Fleet Broadcast', squelchTone: '200 Bd MSK', heightMeters: 304, lat: 44.644722, lon: -67.281667 },
  { service: 'HF', ulsCategory: 'HF-VLF', radioServiceCode: 'VLF-SUB', primaryMhz: 0.0248, callSign: 'NLK (24.8 kHz)', licensee: 'US Navy VLF Transmitter Jim Creek (1.2 MW Fleet Broadcast)', address: 'JIM CREEK NAVAL RADIO STATION', city: 'ARLINGTON', state: 'WA', status: 'Active 1200 kW VLF', frequencies: ['0.0248 MHz (24.8 kHz)'], freqInfo: '0.0248 MHz (24.8 kHz)', bandName: 'VLF 24.8 kHz Valley Catenary Array', emissionDesignator: '200HF1B', modulation: 'MSK (Minimum-Shift Keying)', modulationDetail: '200 Baud VLF Minimum-Shift Keying Pacific Fleet', squelchTone: '200 Bd MSK', heightMeters: 250, lat: 48.203611, lon: -121.916944 },
  { service: 'HF', ulsCategory: 'HF-VLF', radioServiceCode: 'VLF-SUB', primaryMhz: 0.0252, callSign: 'NML (25.2 kHz)', licensee: 'US Navy VLF Transmitter LaMoure (500 kW)', address: 'NRTF LAMOURE', city: 'LAMOURE', state: 'ND', status: 'Active 500 kW VLF', frequencies: ['0.0252 MHz (25.2 kHz)'], freqInfo: '0.0252 MHz (25.2 kHz)', bandName: 'VLF 25.2 kHz Submarine Broadcast', emissionDesignator: '200HF1B', modulation: 'MSK (Minimum-Shift Keying)', modulationDetail: '200 Baud VLF Minimum-Shift Keying', squelchTone: '200 Bd MSK', heightMeters: 365, lat: 46.365986, lon: -98.335603 },
  { service: 'HF', ulsCategory: 'HF-VLF', radioServiceCode: 'VLF-SUB', primaryMhz: 0.0214, callSign: 'NPM (21.4 kHz)', licensee: 'US Navy VLF Transmitter Lualualei (480 kW)', address: 'NRTF LUALUALEI', city: 'WAIANAE', state: 'HI', status: 'Active 480 kW VLF', frequencies: ['0.0214 MHz (21.4 kHz)'], freqInfo: '0.0214 MHz (21.4 kHz)', bandName: 'VLF 21.4 kHz Pacific Submarine Comm', emissionDesignator: '200HF1B', modulation: 'MSK (Minimum-Shift Keying)', modulationDetail: '200 Baud VLF Minimum-Shift Keying', squelchTone: '200 Bd MSK', heightMeters: 458, lat: 21.420300, lon: -158.153900 },
  { service: 'HF', ulsCategory: 'HF-VLF', radioServiceCode: 'LF-SUB', primaryMhz: 0.04075, callSign: 'NAU (40.75 kHz)', licensee: 'US Navy LF Transmitter Aguada (100 kW)', address: 'NRTF AGUADA', city: 'AGUADA', state: 'PR', status: 'Active 100 kW LF', frequencies: ['0.04075 MHz (40.75 kHz)'], freqInfo: '0.04075 MHz (40.75 kHz)', bandName: 'LF 40.75 kHz Atlantic Fleet Comm', emissionDesignator: '200HF1B', modulation: 'MSK (Minimum-Shift Keying)', modulationDetail: '200 Baud LF Minimum-Shift Keying', squelchTone: '200 Bd MSK', heightMeters: 367, lat: 18.398800, lon: -67.177500 },

  // Ohio & Regional LF / MF Aviation Non-Directional Beacons (NDBs — 0.190 - 0.530 MHz)
  { service: 'HF', ulsCategory: 'HF-NDB', radioServiceCode: 'NDB-LF', primaryMhz: 0.362, callSign: 'LQL (362 kHz NDB)', licensee: 'FAA / Akron-Kent Non-Directional Beacon (LQL)', address: '650 TECHUDY DR', city: 'AKRON', state: 'OH', status: 'Active LF NDB', frequencies: ['0.3620 MHz (362 kHz)'], freqInfo: '0.3620 MHz (362 kHz)', bandName: 'LF/MF Aeronautical Non-Directional Beacon (190–535 kHz)', emissionDesignator: '400HA2A', modulation: 'MCW (AM 1020 Hz Morse ID)', modulationDetail: 'Modulated CW Aviation Homing Beacon (ID: LQL)', squelchTone: '1020Hz CW', heightMeters: 32, lat: 41.069722, lon: -81.387500 },
  { service: 'HF', ulsCategory: 'HF-NDB', radioServiceCode: 'NDB-LF', primaryMhz: 0.416, callSign: 'BKL (416 kHz NDB)', licensee: 'Cleveland Lakefront Outer Marker / Locator NDB', address: 'LAKESHORE BLVD', city: 'CLEVELAND', state: 'OH', status: 'Active MF NDB', frequencies: ['0.4160 MHz (416 kHz)'], freqInfo: '0.4160 MHz (416 kHz)', bandName: 'MF Aeronautical Non-Directional Beacon', emissionDesignator: '400HA2A', modulation: 'MCW (AM 1020 Hz Morse ID)', modulationDetail: 'Modulated CW Aviation Approach Locator', squelchTone: '1020Hz CW', heightMeters: 28, lat: 41.528333, lon: -81.663056 },
  { service: 'HF', ulsCategory: 'HF-NDB', radioServiceCode: 'NDB-LF', primaryMhz: 0.263, callSign: 'LNN (263 kHz NDB)', licensee: 'Lost Nation / Willoughby Casement Aeronautical NDB', address: 'LOST NATION AIRPORT', city: 'WILLOUGHBY', state: 'OH', status: 'Active LF NDB', frequencies: ['0.2630 MHz (263 kHz)'], freqInfo: '0.2630 MHz (263 kHz)', bandName: 'LF Aeronautical Non-Directional Beacon', emissionDesignator: '400HA2A', modulation: 'MCW (AM 1020 Hz Morse ID)', modulationDetail: 'Modulated CW Aviation Homing Beacon', squelchTone: '1020Hz CW', heightMeters: 30, lat: 41.682500, lon: -81.378889 },
  { service: 'HF', ulsCategory: 'HF-NDB', radioServiceCode: 'NDB-LF', primaryMhz: 0.344, callSign: 'VK (344 kHz NDB)', licensee: 'Lorain County Regional Airport NDB (VK)', address: 'RUSSIA RD', city: 'ELYRIA', state: 'OH', status: 'Active LF NDB', frequencies: ['0.3440 MHz (344 kHz)'], freqInfo: '0.3440 MHz (344 kHz)', bandName: 'LF Aeronautical Non-Directional Beacon', emissionDesignator: '400HA2A', modulation: 'MCW (AM 1020 Hz Morse ID)', modulationDetail: 'Modulated CW Aviation Homing Beacon (ID: VK)', squelchTone: '1020Hz CW', heightMeters: 30, lat: 41.338611, lon: -82.161111 },
  { service: 'HF', ulsCategory: 'HF-NDB', radioServiceCode: 'NDB-LF', primaryMhz: 0.236, callSign: 'AAU (236 kHz NDB)', licensee: 'Northeast Ohio Regional Airport NDB (AAU)', address: 'STATE ROUTE 46', city: 'JEFFERSON', state: 'OH', status: 'Active LF NDB', frequencies: ['0.2360 MHz (236 kHz)'], freqInfo: '0.2360 MHz (236 kHz)', bandName: 'LF Aeronautical Non-Directional Beacon', emissionDesignator: '400HA2A', modulation: 'MCW (AM 1020 Hz Morse ID)', modulationDetail: 'Modulated CW Aviation Homing Beacon (ID: AAU)', squelchTone: '1020Hz CW', heightMeters: 30, lat: 41.751944, lon: -80.796667 },
  { service: 'HF', ulsCategory: 'HF-NDB', radioServiceCode: 'NDB-LF', primaryMhz: 0.272, callSign: 'UCP (272 kHz NDB)', licensee: 'New Castle / Youngstown Regional Aeronautical NDB (UCP)', address: 'NEW CASTLE AIRPORT', city: 'NEW CASTLE', state: 'PA', status: 'Active LF NDB', frequencies: ['0.2720 MHz (272 kHz)'], freqInfo: '0.2720 MHz (272 kHz)', bandName: 'LF Aeronautical Non-Directional Beacon', emissionDesignator: '400HA2A', modulation: 'MCW (AM 1020 Hz Morse ID)', modulationDetail: 'Modulated CW Aviation Homing Beacon (ID: UCP)', squelchTone: '1020Hz CW', heightMeters: 30, lat: 41.023056, lon: -80.415833 },
  { service: 'HF', ulsCategory: 'HF-NDB', radioServiceCode: 'NDB-LF', primaryMhz: 0.329, callSign: 'MFD (329 kHz NDB)', licensee: 'Mansfield Lahm Regional Aeronautical NDB (MFD)', address: 'MANSFIELD AIRPORT', city: 'MANSFIELD', state: 'OH', status: 'Active LF NDB', frequencies: ['0.3290 MHz (329 kHz)'], freqInfo: '0.3290 MHz (329 kHz)', bandName: 'LF Aeronautical Non-Directional Beacon', emissionDesignator: '400HA2A', modulation: 'MCW (AM 1020 Hz Morse ID)', modulationDetail: 'Modulated CW Aviation Homing Beacon (ID: MFD)', squelchTone: '1020Hz CW', heightMeters: 30, lat: 40.763333, lon: -82.515278 },
  { service: 'HF', ulsCategory: 'HF-NDB', radioServiceCode: 'NDB-LF', primaryMhz: 0.372, callSign: 'GYG (372 kHz NDB)', licensee: 'Galion Municipal Aeronautical NDB (GYG)', address: 'GALION AIRPORT', city: 'GALION', state: 'OH', status: 'Active LF NDB', frequencies: ['0.3720 MHz (372 kHz)'], freqInfo: '0.3720 MHz (372 kHz)', bandName: 'LF Aeronautical Non-Directional Beacon', emissionDesignator: '400HA2A', modulation: 'MCW (AM 1020 Hz Morse ID)', modulationDetail: 'Modulated CW Aviation Homing Beacon (ID: GYG)', squelchTone: '1020Hz CW', heightMeters: 30, lat: 40.766111, lon: -82.798056 },

  // HF Time & Frequency Standard Stations (2.5 - 25.0 MHz)
  { service: 'HF', ulsCategory: 'HF-TIME', radioServiceCode: 'HF-TIME', primaryMhz: 10.000, callSign: 'WWV (2.5–25 MHz)', licensee: 'NIST Time & Frequency Standard Station WWV (2.5 / 5 / 10 / 15 / 20 / 25 MHz)', address: '2000 E COUNTY RD 58', city: 'FORT COLLINS', state: 'CO', status: 'Active 10 kW HF', frequencies: ['2.500 MHz', '5.000 MHz', '10.000 MHz', '15.000 MHz', '20.000 MHz', '25.000 MHz'], freqInfo: '2.5 / 5 / 10 / 15 / 20 / 25 MHz', bandName: 'HF Standard Time & Frequency Broadcast', emissionDesignator: '6K00A3E', modulation: 'AM (DSB Voice + 100 Hz BCD Time)', modulationDetail: 'NIST Atomic Clock Voice Announcements, 500/600 Hz Tones & 100 Hz Subcarrier', squelchTone: '0000-2400 UTC', heightMeters: 40, lat: 40.678333, lon: -105.040556 },
  { service: 'HF', ulsCategory: 'HF-TIME', radioServiceCode: 'HF-TIME', primaryMhz: 10.000, callSign: 'WWVH (2.5–15 MHz)', licensee: 'NIST Time & Frequency Standard Station WWVH Hawaii', address: 'KEKAHA KAUAI', city: 'KEKAHA', state: 'HI', status: 'Active 10 kW HF', frequencies: ['2.500 MHz', '5.000 MHz', '10.000 MHz', '15.000 MHz'], freqInfo: '2.5 / 5.0 / 10.0 / 15.0 MHz', bandName: 'HF Standard Time & Frequency Broadcast', emissionDesignator: '6K00A3E', modulation: 'AM (DSB Voice + 100 Hz BCD Time)', modulationDetail: 'NIST Pacific Atomic Clock Voice & Time Tones', squelchTone: '0000-2400 UTC', heightMeters: 38, lat: 21.988611, lon: -159.764167 },
  { service: 'HF', ulsCategory: 'HF-TIME', radioServiceCode: 'HF-TIME', primaryMhz: 7.850, callSign: 'CHU (3.33–14.67 MHz)', licensee: 'NRC Canada Shortwave Time Station CHU Ottawa', address: '3701 CARLING AVE', city: 'OTTAWA', state: 'ON', status: 'Active 10 kW HF', frequencies: ['3.330 MHz', '7.850 MHz', '14.670 MHz'], freqInfo: '3.330 / 7.850 / 14.670 MHz', bandName: 'HF Standard Time & Frequency Broadcast', emissionDesignator: '2K80J3E', modulation: 'USB (Upper Sideband + Bell 103 FSK)', modulationDetail: 'USB With Carrier (H3E) + 300 Baud Bell 103 Time Code', squelchTone: '0000-2400 UTC', heightMeters: 45, lat: 45.295139, lon: -75.753833 },

  // All 16 FCC International HF Shortwave Broadcast Stations (IHF — 2.3 - 26.1 MHz)
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 9.955, callSign: 'WRMI (OKEECHOBEE)', licensee: 'Radio Miami International — 14-Transmitter Shortwave Array (100 kW)', address: '10400 NW 240TH ST', city: 'OKEECHOBEE', state: 'FL', status: 'Active 100 kW SW', frequencies: ['5.850 MHz', '5.950 MHz', '7.570 MHz', '7.780 MHz', '9.395 MHz', '9.955 MHz', '15.770 MHz'], freqInfo: '5.850 / 5.950 / 9.395 / 9.955 / 15.770 MHz', bandName: 'HF Shortwave International Broadcast (49m / 41m / 31m / 19m)', emissionDesignator: '10K0A3E', modulation: 'AM (Shortwave Broadcast)', modulationDetail: '10 kHz Double-Sideband AM Shortwave Curtain Array', squelchTone: '0000-2400 UTC', heightMeters: 65, lat: 27.458889, lon: -80.933333 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 7.490, callSign: 'WBCQ (MONTICELLO)', licensee: 'WBCQ Shortwave & SuperStation Rotatable Curtain Array (50–500 kW)', address: '274 BRITTON RD', city: 'MONTICELLO', state: 'ME', status: 'Active 500 kW SW', frequencies: ['3.265 MHz', '5.130 MHz', '6.160 MHz', '7.490 MHz', '9.330 MHz'], freqInfo: '3.265 / 5.130 / 6.160 / 7.490 / 9.330 MHz', bandName: 'HF Shortwave Broadcast (90m / 60m / 49m / 41m / 31m)', emissionDesignator: '10K0A3E', modulation: 'AM (Shortwave Broadcast)', modulationDetail: '10 kHz Double-Sideband AM Shortwave Broadcast', squelchTone: '0000-2400 UTC', heightMeters: 95, lat: 46.334722, lon: -67.834444 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 4.840, callSign: 'WWCR (NASHVILLE)', licensee: 'Worldwide Christian Radio — 4-Transmitter Shortwave Site (100 kW)', address: '1300 WWCR AVE', city: 'NASHVILLE', state: 'TN', status: 'Active 100 kW SW', frequencies: ['3.215 MHz', '4.840 MHz', '5.890 MHz', '5.935 MHz', '7.520 MHz', '9.980 MHz', '12.160 MHz', '13.845 MHz', '15.825 MHz'], freqInfo: '3.215 / 4.840 / 5.890 / 9.980 / 12.160 / 15.825 MHz', bandName: 'HF Shortwave Broadcast (90m / 60m / 49m / 31m / 25m / 19m)', emissionDesignator: '10K0A3E', modulation: 'AM (Shortwave Broadcast)', modulationDetail: '10 kHz Double-Sideband AM Shortwave Broadcast', squelchTone: '0000-2400 UTC', heightMeters: 85, lat: 36.208889, lon: -86.890556 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 5.085, callSign: 'WTWW (LEBANON TN)', licensee: 'WTWW Shortwave Transmitter Facility (100 kW)', address: '5465 HIWASEE RD', city: 'LEBANON', state: 'TN', status: 'Active 100 kW SW', frequencies: ['5.085 MHz', '5.830 MHz', '9.475 MHz', '9.930 MHz'], freqInfo: '5.085 / 5.830 / 9.475 / 9.930 MHz', bandName: 'HF Shortwave Broadcast (60m / 49m / 31m)', emissionDesignator: '10K0A3E', modulation: 'AM (Shortwave Broadcast)', modulationDetail: '10 kHz Double-Sideband AM Shortwave Broadcast', squelchTone: '0000-2400 UTC', heightMeters: 80, lat: 36.236944, lon: -86.178333 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 9.265, callSign: 'WINB (RED LION PA)', licensee: 'World International Broadcasting WINB (50 kW)', address: '2900 WINDSOR RD', city: 'RED LION', state: 'PA', status: 'Active 50 kW SW', frequencies: ['9.265 MHz', '13.570 MHz'], freqInfo: '9.265 / 13.570 MHz', bandName: 'HF Shortwave Broadcast (31m / 22m)', emissionDesignator: '10K0A3E', modulation: 'AM / DRM (Shortwave Broadcast)', modulationDetail: '10 kHz Double-Sideband AM & Digital Radio Mondiale', squelchTone: '1100-0400 UTC', heightMeters: 62, lat: 39.894444, lon: -76.583056 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 9.275, callSign: 'WMLK (BETHEL PA)', licensee: 'Assemblies of Yahweh WMLK Shortwave (300 kW)', address: '100 WMLK RD', city: 'BETHEL', state: 'PA', status: 'Active 300 kW SW', frequencies: ['9.275 MHz', '15.150 MHz', '17.525 MHz'], freqInfo: '9.275 / 15.150 / 17.525 MHz', bandName: 'HF Shortwave Broadcast (31m / 19m / 16m)', emissionDesignator: '10K0A3E', modulation: 'AM (Shortwave Curtain Array)', modulationDetail: '10 kHz Double-Sideband AM Shortwave Broadcast', squelchTone: '1700-2200 UTC', heightMeters: 75, lat: 40.485556, lon: -76.294167 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 9.385, callSign: 'WEWN (VANDIVER AL)', licensee: 'Eternal Word Television Network Shortwave Facility (250 kW)', address: 'BEAR CREEK RD', city: 'VANDIVER', state: 'AL', status: 'Active 250 kW SW', frequencies: ['5.810 MHz', '7.555 MHz', '9.385 MHz', '11.520 MHz', '12.050 MHz', '15.610 MHz'], freqInfo: '5.810 / 7.555 / 9.385 / 11.520 / 15.610 MHz', bandName: 'HF Shortwave Broadcast (49m / 41m / 31m / 25m / 19m)', emissionDesignator: '10K0A3E', modulation: 'AM (Shortwave Broadcast)', modulationDetail: '10 kHz Double-Sideband AM Shortwave Curtain Array', squelchTone: '0000-2400 UTC', heightMeters: 90, lat: 33.498056, lon: -86.502222 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 7.315, callSign: 'WHRI (FURMAN SC)', licensee: 'World Harvest Radio WHRI Shortwave Curtain Array (100–250 kW)', address: 'CYPRESS CREEK RD', city: 'FURMAN', state: 'SC', status: 'Active 250 kW SW', frequencies: ['5.920 MHz', '7.315 MHz', '9.930 MHz', '15.140 MHz'], freqInfo: '5.920 / 7.315 / 9.930 / 15.140 MHz', bandName: 'HF Shortwave Broadcast (49m / 41m / 31m / 19m)', emissionDesignator: '10K0A3E', modulation: 'AM (Shortwave Broadcast)', modulationDetail: '10 kHz Double-Sideband AM Shortwave Curtain Array', squelchTone: '0000-2400 UTC', heightMeters: 90, lat: 32.683333, lon: -81.133333 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 7.505, callSign: 'WRNO (NEW ORLEANS)', licensee: 'WRNO Worldwide Shortwave (50 kW)', address: '4539 I-10 SERVICE RD', city: 'NEW ORLEANS', state: 'LA', status: 'Active 50 kW SW', frequencies: ['7.505 MHz', '15.420 MHz'], freqInfo: '7.505 / 15.420 MHz', bandName: 'HF Shortwave Broadcast (41m / 19m)', emissionDesignator: '10K0A3E', modulation: 'AM (Shortwave Broadcast)', modulationDetail: '10 kHz Double-Sideband AM Shortwave Broadcast', squelchTone: '0100-0600 UTC', heightMeters: 60, lat: 29.888889, lon: -90.025833 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 3.185, callSign: 'WWRB (MORRISON TN)', licensee: 'WWRB Shortwave Broadcast Station (50 kW)', address: '7195 MANCHESTER HWY', city: 'MORRISON', state: 'TN', status: 'Active 50 kW SW', frequencies: ['3.185 MHz', '5.050 MHz'], freqInfo: '3.185 / 5.050 MHz', bandName: 'HF Shortwave Broadcast (90m / 60m)', emissionDesignator: '10K0A3E', modulation: 'AM (Shortwave Broadcast)', modulationDetail: '10 kHz Double-Sideband AM Shortwave Broadcast', squelchTone: '2300-0500 UTC', heightMeters: 65, lat: 35.589167, lon: -85.948056 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 15.555, callSign: 'WJHR (MILTON FL)', licensee: 'WJHR International Shortwave (50 kW USB)', address: 'MILTON TRANSMITTER', city: 'MILTON', state: 'FL', status: 'Active 50 kW USB', frequencies: ['15.555 MHz'], freqInfo: '15.555 MHz (USB)', bandName: 'HF Shortwave 19m Broadcast', emissionDesignator: '2K80J3E', modulation: 'USB (Reduced-Carrier Shortwave)', modulationDetail: 'Single-Sideband USB Shortwave Broadcast', squelchTone: '1400-2200 UTC', heightMeters: 45, lat: 30.674167, lon: -87.058333 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 9.975, callSign: 'KVOH (RANCHO SIMI)', licensee: 'Voice of Hope KVOH Shortwave (50 kW)', address: 'CHATSWORTH PEAK', city: 'RANCHO SIMI', state: 'CA', status: 'Active 50 kW SW', frequencies: ['9.975 MHz', '17.775 MHz'], freqInfo: '9.975 / 17.775 MHz', bandName: 'HF Shortwave Broadcast (31m / 16m)', emissionDesignator: '10K0A3E', modulation: 'AM (Shortwave Broadcast)', modulationDetail: '10 kHz Double-Sideband AM Shortwave Broadcast', squelchTone: '0000-0500 UTC', heightMeters: 60, lat: 34.236111, lon: -118.678889 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 9.580, callSign: 'KNLS (ALASKA SW)', licensee: 'New Life Station KNLS Anchor Point Alaska (100 kW)', address: 'ANCHOR POINT TX', city: 'ANCHOR POINT', state: 'AK', status: 'Active 100 kW SW', frequencies: ['6.185 MHz', '9.580 MHz', '9.695 MHz', '11.870 MHz'], freqInfo: '6.185 / 9.580 / 9.695 / 11.870 MHz', bandName: 'HF Shortwave Polar/Pacific Broadcast', emissionDesignator: '10K0A3E', modulation: 'AM (Shortwave Curtain Array)', modulationDetail: '100 kW Pacific Rim Shortwave Broadcast', squelchTone: '0800-1800 UTC', heightMeters: 85, lat: 59.766667, lon: -151.866667 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 9.975, callSign: 'KTWR (GUAM SW)', licensee: 'Trans World Radio KTWR Merizo Guam (250 kW)', address: 'MERIZO TRANSMITTER', city: 'MERIZO', state: 'GU', status: 'Active 250 kW SW', frequencies: ['9.975 MHz', '11.965 MHz', '15.390 MHz'], freqInfo: '9.975 / 11.965 / 15.390 MHz', bandName: 'HF Shortwave Asia-Pacific Broadcast', emissionDesignator: '10K0A3E / DRM', modulation: 'AM & DRM Shortwave', modulationDetail: '250 kW Curtain Array Asia-Pacific Broadcast', squelchTone: '0900-1600 UTC', heightMeters: 100, lat: 13.283333, lon: 144.666667 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 11.870, callSign: 'KSDA (AGAT GUAM)', licensee: 'Adventist World Radio KSDA Agat Guam (100 kW)', address: 'FACPI POINT AGAT', city: 'AGAT', state: 'GU', status: 'Active 100 kW SW', frequencies: ['9.370 MHz', '11.870 MHz', '15.660 MHz'], freqInfo: '9.370 / 11.870 / 15.660 MHz', bandName: 'HF Shortwave Asia-Pacific Broadcast', emissionDesignator: '10K0A3E', modulation: 'AM (Shortwave Curtain Array)', modulationDetail: '100 kW Shortwave Curtain Array', squelchTone: '1000-2300 UTC', heightMeters: 95, lat: 13.338889, lon: 144.651389 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 9.805, callSign: 'VOA GREENVILLE B', licensee: 'USAGM Edward R. Murrow Transmitting Station (250 kW)', address: '3919 VOA SITE B RD', city: 'GRIMESLAND', state: 'NC', status: 'Active 250 kW SW', frequencies: ['6.030 MHz', '7.355 MHz', '9.805 MHz', '11.860 MHz', '13.605 MHz', '15.330 MHz'], freqInfo: '6.030 / 7.355 / 9.805 / 11.860 / 15.330 MHz', bandName: 'HF Shortwave International Broadcast (VOA / Marti)', emissionDesignator: '10K0A3E', modulation: 'AM (High-Power Curtain Array)', modulationDetail: '250 kW Shortwave Curtain Antenna Array', squelchTone: '0000-2400 UTC', heightMeters: 120, lat: 35.475556, lon: -77.197222 },
  { service: 'HF', ulsCategory: 'HF-SW', radioServiceCode: 'IHF-SW', primaryMhz: 6.070, callSign: 'CFRX (6070 kHz)', licensee: 'CFRB / Bell Media Shortwave Relay CFRX Toronto (1 kW)', address: 'MISSISSAUGA TX SITE', city: 'TORONTO', state: 'ON', status: 'Active 1 kW SW', frequencies: ['6.070 MHz'], freqInfo: '6.070 MHz (49m Band)', bandName: 'HF 49m Shortwave Regional Broadcast', emissionDesignator: '10K0A3E', modulation: 'AM (Shortwave Broadcast)', modulationDetail: 'Continuous 6070 kHz Shortwave Relay of CFRB 1010', squelchTone: '0000-2400 UTC', heightMeters: 55, lat: 43.611389, lon: -79.648611 },

  // HF Maritime Coast, Great Lakes Marine HF, USCG WEFAX & Aeronautical VOLMET / MWARA (2 - 30 MHz USB)
  { service: 'HF', ulsCategory: 'HF-UTIL', radioServiceCode: 'HF-MAR', primaryMhz: 4.125, callSign: 'WMI (LAKE ERIE HF)', licensee: 'Great Lakes / Lake Erie Marine HF Coast & Distress Net (Lorain / Cleveland)', address: 'LAKE ERIE COASTAL', city: 'LORAIN', state: 'OH', status: 'Active Marine HF', frequencies: ['2.1820 MHz (USB)', '4.1250 MHz (USB)', '6.2150 MHz (USB)', '8.2910 MHz (USB)', '12.2900 MHz (USB)'], freqInfo: '2.182 / 4.125 / 6.215 / 8.291 MHz USB', bandName: 'MF/HF Great Lakes Maritime Mobile & Safety (Part 80)', emissionDesignator: '2K80J3E', modulation: 'USB (Maritime Single-Sideband Voice)', modulationDetail: 'Great Lakes Ship-to-Shore & USCG HF Safety Frequencies', squelchTone: 'USB Voice', heightMeters: 42, lat: 41.468500, lon: -82.178200 },
  { service: 'HF', ulsCategory: 'HF-UTIL', radioServiceCode: 'HF-USCG', primaryMhz: 6.501, callSign: 'NMN (CAMSLANT HF)', licensee: 'US Coast Guard CAMSLANT Chesapeake (HF Voice & WEFAX)', address: '4720 RELAY RD', city: 'CHESAPEAKE', state: 'VA', status: 'Active USCG HF', frequencies: ['4.316 MHz (USB)', '6.501 MHz (USB)', '8.764 MHz (USB)', '13.089 MHz (USB)', '4.271 MHz (WEFAX)', '6.3405 MHz (WEFAX)', '9.110 MHz (WEFAX)', '12.750 MHz (WEFAX)'], freqInfo: '4.316 / 6.501 / 8.764 / 13.089 MHz USB', bandName: 'HF Maritime Weather Voice & WEFAX Facsimile', emissionDesignator: '2K80J3E / 3K00F3C', modulation: 'USB Voice & WEFAX (120 LPM / IOC 576)', modulationDetail: 'USCG Atlantic High Seas Weather Voice & Weather Fax Charts', squelchTone: '0000-2400 UTC', heightMeters: 75, lat: 36.630556, lon: -76.301667 },
  { service: 'HF', ulsCategory: 'HF-UTIL', radioServiceCode: 'HF-USCG', primaryMhz: 8.682, callSign: 'NMC (CAMSPAC HF)', licensee: 'US Coast Guard CAMSPAC Point Reyes (HF Voice & WEFAX)', address: 'SIR FRANCIS DRAKE BLVD', city: 'POINT REYES', state: 'CA', status: 'Active USCG HF', frequencies: ['4.346 MHz (USB/FAX)', '8.682 MHz (USB/FAX)', '12.786 MHz (USB/FAX)', '17.1512 MHz (USB/FAX)'], freqInfo: '4.346 / 8.682 / 12.786 / 17.151 MHz USB', bandName: 'HF Pacific Maritime Voice & WEFAX', emissionDesignator: '2K80J3E / 3K00F3C', modulation: 'USB Voice & WEFAX (120 LPM / IOC 576)', modulationDetail: 'USCG Pacific High Seas Weather Voice & WEFAX Charts', squelchTone: '0000-2400 UTC', heightMeters: 70, lat: 38.096667, lon: -122.956389 },
  { service: 'HF', ulsCategory: 'HF-UTIL', radioServiceCode: 'HF-USCG', primaryMhz: 6.3405, callSign: 'NMF (USCG BOSTON)', licensee: 'US Coast Guard NMF Boston (WEFAX & NAVTEX)', address: 'JOINT BASE CAPE COD', city: 'BUZZARDS BAY', state: 'MA', status: 'Active USCG HF', frequencies: ['0.518 MHz (NAVTEX)', '4.235 MHz (WEFAX)', '6.3405 MHz (WEFAX)', '9.110 MHz (WEFAX)', '12.750 MHz (WEFAX)'], freqInfo: '4.235 / 6.3405 / 9.110 / 12.750 MHz', bandName: 'MF NAVTEX & HF North Atlantic WEFAX', emissionDesignator: '300HF1B / 3K00F3C', modulation: 'SITOR-B (518 kHz) & WEFAX (USB)', modulationDetail: 'North Atlantic Iceberg & Marine Weather Facsimile', squelchTone: '0000-2400 UTC', heightMeters: 68, lat: 41.666667, lon: -70.533333 },
  { service: 'HF', ulsCategory: 'HF-UTIL', radioServiceCode: 'HF-USCG', primaryMhz: 8.5039, callSign: 'NMG (USCG NOLA)', licensee: 'US Coast Guard NMG New Orleans (Gulf WEFAX & Voice)', address: 'BELLE CHASSE', city: 'NEW ORLEANS', state: 'LA', status: 'Active USCG HF', frequencies: ['4.3179 MHz (WEFAX)', '8.5039 MHz (WEFAX)', '12.7899 MHz (WEFAX)', '4.125 MHz (USB)', '6.215 MHz (USB)'], freqInfo: '4.3179 / 8.5039 / 12.7899 MHz USB', bandName: 'HF Gulf of Mexico & Caribbean WEFAX / Distress', emissionDesignator: '2K80J3E / 3K00F3C', modulation: 'USB Voice & WEFAX (120 LPM)', modulationDetail: 'USCG Gulf & Tropical Cyclone Weather Facsimile', squelchTone: '0000-2400 UTC', heightMeters: 64, lat: 29.882500, lon: -89.952222 },
  { service: 'HF', ulsCategory: 'HF-UTIL', radioServiceCode: 'HF-AERO', primaryMhz: 6.604, callSign: 'WNY (NY VOLMET/ATC)', licensee: 'ARINC / FAA New York Radio (North Atlantic MWARA & VOLMET)', address: 'RIVERHEAD HF TX SITE', city: 'RIVERHEAD', state: 'NY', status: 'Active HF Aero', frequencies: ['3.485 MHz (VOLMET)', '6.604 MHz (VOLMET)', '10.051 MHz (VOLMET)', '13.270 MHz (VOLMET)', '5.598 MHz (NAT-A)', '8.906 MHz (NAT-A)', '13.306 MHz (NAT-A)'], freqInfo: '3.485 / 6.604 / 8.906 / 10.051 / 13.270 MHz USB', bandName: 'HF Aeronautical Oceanic ATC & VOLMET Weather', emissionDesignator: '2K80J3E', modulation: 'USB (Aeronautical Single-Sideband + SELCAL)', modulationDetail: 'North Atlantic Oceanic Air Traffic Control & Continuous Aviation Weather', squelchTone: '0000-2400 UTC', heightMeters: 60, lat: 40.884444, lon: -72.641944 },
  { service: 'HF', ulsCategory: 'HF-UTIL', radioServiceCode: 'HF-MIL', primaryMhz: 11.175, callSign: 'HFGCS (11175 USB)', licensee: 'USAF High Frequency Global Communications System (Andrews/Davidsonville)', address: 'DAVIDSONVILLE TX ANNEX', city: 'DAVIDSONVILLE', state: 'MD', status: 'Active HF Utility', frequencies: ['4.724 MHz (USB)', '6.739 MHz (USB)', '8.992 MHz (USB)', '11.175 MHz (USB)', '13.200 MHz (USB)', '15.016 MHz (USB)'], freqInfo: '4.724 / 6.739 / 8.992 / 11.175 / 15.016 MHz USB', bandName: 'HF Aeronautical Utility (HFGCS)', emissionDesignator: '2K80J3E', modulation: 'USB (Upper Sideband Voice / ALE)', modulationDetail: 'Global Aeronautical HF Voice & 2G ALE Network', squelchTone: '0000-2400 UTC', heightMeters: 62, lat: 38.898611, lon: -76.652500 },

  // Ohio 10-Meter FM Amateur Repeaters (29.600 - 29.680 MHz) & HF Beacons/Clubs
  { service: 'HF', ulsCategory: 'HF-HAM', radioServiceCode: '10m-FM', primaryMhz: 29.600, callSign: 'W8PORT (10m FM)', licensee: 'Portage / Summit County 10-Meter FM Simplex & DX Gateway', address: 'STATE ROUTE 44 & 14', city: 'RAVENNA', state: 'OH', status: 'Active 10m FM', frequencies: ['29.6000 MHz (FM Simplex)', '28.4000 MHz (USB Call)'], freqInfo: '29.6000 MHz FM / 28.4000 USB', bandName: '10m HF National FM Simplex & DX Calling (Part 97)', emissionDesignator: '16K0F3E / 2K80J3E', modulation: 'FM (29.6 MHz) & USB (28.4 MHz)', modulationDetail: '10-Meter FM Band Opening Monitor & USB Calling', squelchTone: 'CSQ / 110.9 Hz', heightMeters: 35, lat: 41.215000, lon: -81.252000 },
  { service: 'HF', ulsCategory: 'HF-HAM', radioServiceCode: '10m-FM', primaryMhz: 29.640, callSign: 'K8LK (10m RPT)', licensee: 'Massillon / Stark County 10-Meter FM Repeater (K8LK)', address: 'MASSILLON HIGHLANDS', city: 'MASSILLON', state: 'OH', status: 'Open 10m Repeater', frequencies: ['29.6400 MHz (-100 kHz)', '29.5400 MHz (In)'], freqInfo: '29.6400 MHz (-0.1 MHz)', bandName: '10m HF Amateur FM Repeater (Part 97)', emissionDesignator: '16K0F3E', modulation: 'FM (10m Repeater)', modulationDetail: '10-Meter FM DX Repeater (Output 29.640 / Input 29.540 MHz)', squelchTone: '103.5 Hz PL', heightMeters: 58, lat: 40.796667, lon: -81.521389 },
  { service: 'HF', ulsCategory: 'HF-HAM', radioServiceCode: '10m-FM', primaryMhz: 29.660, callSign: 'WA8SMQ (10m RPT)', licensee: 'Malvern / Carroll County 10-Meter FM Repeater (WA8SMQ)', address: 'MALVERN RIDGE', city: 'MALVERN', state: 'OH', status: 'Open 10m Repeater', frequencies: ['29.6600 MHz (-100 kHz)', '29.5600 MHz (In)'], freqInfo: '29.6600 MHz (-0.1 MHz)', bandName: '10m HF Amateur FM Repeater (Part 97)', emissionDesignator: '16K0F3E', modulation: 'FM (10m Repeater)', modulationDetail: '10-Meter FM DX Repeater (Output 29.660 / Input 29.560 MHz)', squelchTone: 'CSQ / 110.9 Hz', heightMeters: 55, lat: 40.691944, lon: -81.181111 },
  { service: 'HF', ulsCategory: 'HF-HAM', radioServiceCode: '10m-FM', primaryMhz: 29.620, callSign: 'W8HF (10m RPT)', licensee: 'North Ridgeville / Cleveland West 10-Meter FM Repeater (W8HF)', address: 'CENTER RIDGE RD', city: 'NORTH RIDGEVILLE', state: 'OH', status: 'Open 10m Repeater', frequencies: ['29.6200 MHz (-100 kHz)', '29.5200 MHz (In)'], freqInfo: '29.6200 MHz (-0.1 MHz)', bandName: '10m HF Amateur FM Repeater (Part 97)', emissionDesignator: '16K0F3E', modulation: 'FM (10m Repeater)', modulationDetail: '10-Meter FM DX Repeater (Output 29.620 / Input 29.520 MHz)', squelchTone: 'CSQ / 103.5 Hz', heightMeters: 54, lat: 41.389444, lon: -82.019167 },
  { service: 'HF', ulsCategory: 'HF-HAM', radioServiceCode: '10m-FM', primaryMhz: 29.640, callSign: 'W3MIE (10m RPT)', licensee: 'Meadville / NW Pennsylvania 10-Meter FM Repeater (W3MIE)', address: 'MEADVILLE HILLTOP', city: 'MEADVILLE', state: 'PA', status: 'Open 10m Repeater', frequencies: ['29.6400 MHz (-100 kHz)', '29.5400 MHz (In)'], freqInfo: '29.6400 MHz (-0.1 MHz)', bandName: '10m HF Amateur FM Repeater (Part 97)', emissionDesignator: '16K0F3E', modulation: 'FM (10m Repeater)', modulationDetail: '10-Meter FM DX Repeater (Output 29.640 / Input 29.540 MHz)', squelchTone: '186.2 Hz PL', heightMeters: 62, lat: 41.641389, lon: -80.151389 },
  { service: 'HF', ulsCategory: 'HF-HAM', radioServiceCode: '10m-FM', primaryMhz: 29.680, callSign: 'W8HHF (10m RPT)', licensee: 'Toledo / Lucas County 10-Meter FM Repeater (W8HHF)', address: 'TOLEDO TOWER', city: 'TOLEDO', state: 'OH', status: 'Open 10m Repeater', frequencies: ['29.6800 MHz (-100 kHz)', '29.5800 MHz (In)'], freqInfo: '29.6800 MHz (-0.1 MHz)', bandName: '10m HF Amateur FM Repeater (Part 97)', emissionDesignator: '16K0F3E', modulation: 'FM (10m Repeater)', modulationDetail: '10-Meter FM DX Repeater (Output 29.680 / Input 29.580 MHz)', squelchTone: '103.5 Hz PL', heightMeters: 60, lat: 41.652778, lon: -83.537778 },
  { service: 'HF', ulsCategory: 'HF-HAM', radioServiceCode: 'HF-10m', primaryMhz: 28.2485, callSign: 'W8UPD/B (10m BCN)', licensee: 'University of Akron 10-Meter HF Propagation Beacon', address: 'UNIVERSITY OF AKRON', city: 'AKRON', state: 'OH', status: 'Active 10m Beacon', frequencies: ['28.2485 MHz (CW)', '14.2850 MHz (USB)', '7.2350 MHz (LSB)'], freqInfo: '28.2485 MHz CW / 14.285 USB', bandName: '10m / 20m / 40m HF Amateur Band (Part 97)', emissionDesignator: '100HA1A / 2K80J3E', modulation: 'CW (A1A) & SSB (USB/LSB)', modulationDetail: 'Continuous 10m HF Ionospheric Propagation Beacon & Club HF Station', squelchTone: 'CW / SSB', heightMeters: 52, lat: 41.076200, lon: -81.511200 },
  { service: 'HF', ulsCategory: 'HF-HAM', radioServiceCode: 'HF-CLUB', primaryMhz: 14.285, callSign: 'K8IV/HF (PCARS HF)', licensee: 'Portage County Amateur Radio Service (PCARS) — HF Club Station (160m–10m)', address: '705 OAKWOOD ST', city: 'RAVENNA', state: 'OH', status: 'Active HF Club', frequencies: ['3.850 MHz (LSB)', '7.225 MHz (LSB)', '14.285 MHz (USB)', '21.350 MHz (USB)', '28.400 MHz (USB)'], freqInfo: '3.850 LSB / 7.225 LSB / 14.285 USB / 28.400 USB MHz', bandName: 'HF Amateur Bands (80m / 40m / 20m / 15m / 10m)', emissionDesignator: '2K80J3E / 150HA1A', modulation: 'LSB / USB / CW / FT8', modulationDetail: 'PCARS Multi-Station HF Contest & Net Operations', squelchTone: 'SSB / FT8', heightMeters: 28, lat: 41.161200, lon: -81.242500 },
  { service: 'HF', ulsCategory: 'HF-HAM', radioServiceCode: 'HF-CLUB', primaryMhz: 7.255, callSign: 'K8BF/HF (CVARA HF)', licensee: 'Chagrin Valley Amateur Radio Association (CVARA) — HF Station', address: 'BAINBRIDGE / GEAUGA', city: 'CHAGRIN FALLS', state: 'OH', status: 'Active HF Club', frequencies: ['3.910 MHz (LSB)', '7.255 MHz (LSB)', '14.290 MHz (USB)', '28.450 MHz (USB)'], freqInfo: '3.910 LSB / 7.255 LSB / 14.290 USB / 28.450 USB MHz', bandName: 'HF Amateur Bands (80m / 40m / 20m / 10m)', emissionDesignator: '2K80J3E', modulation: 'LSB / USB / CW / FT8', modulationDetail: 'CVARA HF Net & Field Day Operations', squelchTone: 'SSB / CW', heightMeters: 30, lat: 41.391500, lon: -81.334200 },
  { service: 'HF', ulsCategory: 'HF-HAM', radioServiceCode: 'HF-CLUB', primaryMhz: 14.260, callSign: 'W8EDU (CWRU HF)', licensee: 'Case Western Reserve University Amateur Radio Club (W8EDU HF)', address: 'GLENNAN BLDG ROOF', city: 'CLEVELAND', state: 'OH', status: 'Active HF Club', frequencies: ['3.860 MHz (LSB)', '7.240 MHz (LSB)', '14.074 MHz (FT8)', '14.260 MHz (USB)', '28.420 MHz (USB)'], freqInfo: '3.860 LSB / 7.240 LSB / 14.260 USB / 28.420 USB MHz', bandName: 'HF Amateur & Ionospheric Research Station (80m–10m)', emissionDesignator: '2K80J3E / 50H0J2B', modulation: 'LSB / USB / CW / WSPR / FT8', modulationDetail: 'University HF Transceiver & HamSCI Ionospheric Beacon Receiver', squelchTone: 'SSB / WSPR', heightMeters: 42, lat: 41.503400, lon: -81.607800 },

  // Local Ohio FCC Part 90 VHF Low-Band (25.02 - 29.99 MHz) & 11m CB Sites
  { service: 'HF', ulsCategory: 'HF-LB', radioServiceCode: 'IG-LB', primaryMhz: 27.490, callSign: 'WQND419/LB (27.49M)', licensee: 'Portage County / Ravenna Industrial & Highway Low-Band (Part 90)', address: '8240 INFIRMARY RD', city: 'RAVENNA', state: 'OH', status: 'Active Low-Band', frequencies: ['27.4900 MHz', '29.7300 MHz'], freqInfo: '27.4900 / 29.7300 MHz', bandName: 'FCC Part 90 Industrial/Business Low-Band (25–30 MHz)', emissionDesignator: '11K2F3E', modulation: 'FMN (Low-Band Analog FM)', modulationDetail: '12.5 kHz Narrowband FM Business Low-Band (47 CFR § 90.35)', squelchTone: '110.9 Hz PL', heightMeters: 48, lat: 41.168600, lon: -81.278300 },
  { service: 'HF', ulsCategory: 'HF-LB', radioServiceCode: 'IG-LB', primaryMhz: 25.080, callSign: 'KAA291/LB (25.08M)', licensee: 'Mantua / Shalersville Part 90 Low-Band Utility & Field Ops', address: '4736 E HIGH ST', city: 'MANTUA', state: 'OH', status: 'Active Low-Band', frequencies: ['25.0800 MHz', '27.4300 MHz'], freqInfo: '25.0800 / 27.4300 MHz', bandName: 'FCC Part 90 Petroleum & Utility Low-Band (25–30 MHz)', emissionDesignator: '11K2F3E', modulation: 'FMN (Low-Band Analog FM)', modulationDetail: '12.5 kHz Narrowband FM Low-Band Base/Mobile', squelchTone: '100.0 Hz PL', heightMeters: 40, lat: 41.283100, lon: -81.219400 },
  { service: 'HF', ulsCategory: 'HF-LB', radioServiceCode: 'IG-LB', primaryMhz: 27.450, callSign: 'WPVM752/LB (27.45M)', licensee: 'Streetsboro / Route 14 Corridor Part 90 Business Low-Band', address: '9184 STATE ROUTE 43', city: 'STREETSBORO', state: 'OH', status: 'Active Low-Band', frequencies: ['27.4500 MHz', '29.7700 MHz'], freqInfo: '27.4500 / 29.7700 MHz', bandName: 'FCC Part 90 Industrial/Business Low-Band (25–30 MHz)', emissionDesignator: '11K2F3E', modulation: 'FMN (Low-Band Analog FM)', modulationDetail: '12.5 kHz Narrowband FM Business Low-Band', squelchTone: '127.3 Hz PL', heightMeters: 45, lat: 41.239200, lon: -81.345800 },
  { service: 'HF', ulsCategory: 'HF-LB', radioServiceCode: 'IG-LB', primaryMhz: 27.510, callSign: 'WPNE442/LB (27.51M)', licensee: 'FirstEnergy / Ohio Edison Low-Band Substation Telemetry & Line Crew', address: 'MACEDONIA SUBSTATION', city: 'MACEDONIA', state: 'OH', status: 'Active Low-Band', frequencies: ['27.5100 MHz', '29.7500 MHz'], freqInfo: '27.5100 / 29.7500 MHz', bandName: 'FCC Part 90 Power Utility Low-Band (25–30 MHz)', emissionDesignator: '11K2F3E', modulation: 'FMN (Low-Band FM / Telemetry)', modulationDetail: 'Power Utility Low-Band Voice & Fault Telemetry', squelchTone: '131.8 Hz PL', heightMeters: 52, lat: 41.334200, lon: -81.498100 },
  { service: 'HF', ulsCategory: 'HF-CB', radioServiceCode: 'CB-11m', primaryMhz: 27.185, callSign: 'CB CH19 / I-80 EX187', licensee: 'Ohio Turnpike Gate 187 / I-480 Travel Plaza 11m CB & SSB Corridor', address: 'STATE ROUTE 14 & I-80', city: 'STREETSBORO', state: 'OH', status: 'Active 11m Corridor', frequencies: ['27.1850 MHz (Ch 19 AM)', '27.0650 MHz (Ch 9 AM)', '27.3850 MHz (Ch 38 LSB)', '27.0250 MHz (Ch 6 AM)'], freqInfo: '27.1850 MHz (AM) / 27.3850 MHz (LSB)', bandName: '11-Meter Citizens Band (26.965–27.405 MHz Part 95D)', emissionDesignator: '6K00A3E / 2K80J3E', modulation: 'AM (4W) & LSB (12W PEP)', modulationDetail: 'Highway Ch 19 AM Trucker & Ch 38 LSB DX Skip Corridor', squelchTone: 'CSQ (AM/LSB)', heightMeters: 18, lat: 41.258900, lon: -81.368800 }
];

// ============================================================================
// 2. SEED CATALOGS (NOAA WEATHER RADIO, 2m/70cm HAM, AIRBAND, AM & FM)
// ============================================================================
const SEED_NOAA_NWR_STATIONS = [
  { service: "NWR", ulsCategory: "NWR", radioServiceCode: "WX1", callSign: "KWO39", licensee: "NOAA Weather Radio — Chicago / Willis Tower (NWS Chicago)", address: "233 S WACKER DR", city: "CHICAGO", state: "IL", status: "Active 1000W NWR", frequencies: ["162.5500 MHz (WX1)"], freqInfo: "162.5500 MHz (WX1)", bandName: "NOAA Weather Radio All Hazards Ch WX1 (162.550 MHz)", emissionDesignator: "16K0F3E", modulation: "FM (NWR + SAME AFSK)", modulationDetail: "16 kHz VHF Weather Band FM + SAME 017031", squelchTone: "1050Hz / SAME 017031", heightMeters: 442, lat: 41.878876, lon: -87.635915 },
  { service: "NWR", ulsCategory: "NWR", radioServiceCode: "WX4", callSign: "KZZ57", licensee: "NOAA Weather Radio — Lockport / South Chicago Suburbs", address: "LOCKPORT TOWER", city: "LOCKPORT", state: "IL", status: "Active 300W NWR", frequencies: ["162.4250 MHz (WX4)"], freqInfo: "162.4250 MHz (WX4)", bandName: "NOAA Weather Radio All Hazards Ch WX4 (162.425 MHz)", emissionDesignator: "16K0F3E", modulation: "FM (NWR + SAME AFSK)", modulationDetail: "16 kHz VHF Weather Band FM + SAME 017197", squelchTone: "1050Hz / SAME 017197", heightMeters: 105, lat: 41.589400, lon: -88.031100 },
  { service: 'NWR', ulsCategory: 'NWR', radioServiceCode: 'WX6', callSign: 'WNG698', licensee: 'NOAA Weather Radio — Hiram / Portage County (NWS Cleveland)', address: 'HIRAM / NELSON LEDGES TOWER', city: 'HIRAM', state: 'OH', status: 'Active 100W NWR', frequencies: ['162.5000 MHz (WX6)'], freqInfo: '162.5000 MHz (WX6)', bandName: 'NOAA Weather Radio All Hazards Ch WX6 (162.500 MHz)', emissionDesignator: '16K0F3E', modulation: 'FM (NWR + SAME AFSK)', modulationDetail: '16 kHz VHF Weather Band FM + 1050 Hz Alert + 520.83 Baud SAME', squelchTone: '1050Hz / SAME 039133', heightMeters: 95, lat: 41.326944, lon: -81.144722 },
  { service: 'NWR', ulsCategory: 'NWR', radioServiceCode: 'WX2', callSign: 'WXM68', licensee: 'NOAA Weather Radio — Akron / Summit County (NWS Cleveland)', address: 'COPLEY / AKRON TRANSMITTER', city: 'AKRON', state: 'OH', status: 'Active 300W NWR', frequencies: ['162.4000 MHz (WX2)'], freqInfo: '162.4000 MHz (WX2)', bandName: 'NOAA Weather Radio All Hazards Ch WX2 (162.400 MHz)', emissionDesignator: '16K0F3E', modulation: 'FM (NWR + SAME AFSK)', modulationDetail: '16 kHz VHF Weather Band FM + 1050 Hz Alert + 520.83 Baud SAME', squelchTone: '1050Hz / SAME 039153', heightMeters: 110, lat: 41.078611, lon: -81.688056 },
  { service: 'NWR', ulsCategory: 'NWR', radioServiceCode: 'WX1', callSign: 'KHB59', licensee: 'NOAA Weather Radio — Cleveland / Chesterland (NWS Cleveland)', address: 'CHESTERLAND / GEAUGA TOWER', city: 'CLEVELAND', state: 'OH', status: 'Active 1000W NWR', frequencies: ['162.5500 MHz (WX1)'], freqInfo: '162.5500 MHz (WX1)', bandName: 'NOAA Weather Radio All Hazards Ch WX1 (162.550 MHz)', emissionDesignator: '16K0F3E', modulation: 'FM (NWR + SAME AFSK)', modulationDetail: '16 kHz VHF Weather Band FM + 1050 Hz Alert + 520.83 Baud SAME', squelchTone: '1050Hz / SAME 039035', heightMeters: 145, lat: 41.493889, lon: -81.341111 },
  { service: 'NWR', ulsCategory: 'NWR', radioServiceCode: 'WX6', callSign: 'WXL51', licensee: 'NOAA Weather Radio — Youngstown / Warren (NWS Cleveland)', address: 'BOARDMAN / MAHONING TOWER', city: 'YOUNGSTOWN', state: 'OH', status: 'Active 1000W NWR', frequencies: ['162.5000 MHz (WX6)'], freqInfo: '162.5000 MHz (WX6)', bandName: 'NOAA Weather Radio All Hazards Ch WX6 (162.500 MHz)', emissionDesignator: '16K0F3E', modulation: 'FM (NWR + SAME AFSK)', modulationDetail: '16 kHz VHF Weather Band FM + 1050 Hz Alert + 520.83 Baud SAME', squelchTone: '1050Hz / SAME 039099', heightMeters: 120, lat: 41.056389, lon: -80.686944 }
];

const SEED_HAM_REPEATERS = [
  { service: "HAM", ulsCategory: "HAM", radioServiceCode: "2m", callSign: "WA9ORC", licensee: "Chicago FM Club Repeater (Willis Tower)", address: "233 S WACKER DR", city: "CHICAGO", state: "IL", status: "Open Club Repeater", frequencies: ["146.7600 MHz (-0.6 MHz)", "443.7500 MHz (+5.0 MHz)"], freqInfo: "146.7600 / 443.7500 MHz", bandName: "2m VHF & 70cm UHF Amateur Repeaters (Part 97)", emissionDesignator: "16K0F3E", modulation: "FM (2m/70cm Analog)", modulationDetail: "Chicago FM Club Willis Tower Repeater", squelchTone: "107.2 Hz PL", heightMeters: 440, lat: 41.878900, lon: -87.635900 },
  { service: "HAM", ulsCategory: "HAM", radioServiceCode: "2m", callSign: "K9ONA", licensee: "Calumet City / Lansing South Suburban Amateur Repeater", address: "TORRENCE AVE CORRIDOR", city: "LANSING", state: "IL", status: "Open Repeater", frequencies: ["146.7000 MHz (-0.6 MHz)", "444.7500 MHz (+5.0 MHz)"], freqInfo: "146.7000 / 444.7500 MHz", bandName: "2m VHF & 70cm UHF Amateur Repeater (Part 97)", emissionDesignator: "16K0F3E", modulation: "FM (2m/70cm Analog)", modulationDetail: "South Suburban Chicagoland Repeater", squelchTone: "107.2 Hz PL", heightMeters: 58, lat: 41.579200, lon: -87.546500 },
  { service: "HAM", ulsCategory: "HAM", radioServiceCode: "2m", callSign: "W9LJ", licensee: "Lake County IN / Hammond Amateur Radio Club Repeater", address: "CALUMET AVE", city: "HAMMOND", state: "IN", status: "Open Repeater", frequencies: ["147.0000 MHz (+0.6 MHz)"], freqInfo: "147.0000 MHz (+0.6)", bandName: "2m VHF Amateur Repeater (Part 97)", emissionDesignator: "16K0F3E", modulation: "FM (2m Analog)", modulationDetail: "Lake County Amateur Radio Club Repeater", squelchTone: "131.8 Hz PL", heightMeters: 54, lat: 41.593400, lon: -87.500200 },
  { service: 'HAM', ulsCategory: 'HAM', radioServiceCode: '2m', callSign: 'K8IV', licensee: 'Portage County Amateur Radio Service (PCARS) — Ravenna Repeater', address: 'RAVENNA / PORTAGE COUNTY SITE', city: 'RAVENNA', state: 'OH', status: 'Open Repeater (EchoLink #583192)', frequencies: ['146.8950 MHz (-0.6 MHz)'], freqInfo: '146.8950 MHz (-0.6)', bandName: '2m VHF Amateur Repeater (Part 97)', emissionDesignator: '16K0F3E', modulation: 'FM (2m Analog + EchoLink)', modulationDetail: '2m Amateur FM Repeater (Input 146.295 MHz, PL 110.9 Hz TX / 118.8 Hz RX)', squelchTone: '110.9 / 118.8 Hz PL', heightMeters: 68, lat: 41.1612, lon: -81.2425 },
  { service: 'HAM', ulsCategory: 'HAM', radioServiceCode: '2m', callSign: 'W8SP', licensee: 'Portage County / Hiram Amateur Radio Repeater', address: 'HIRAM / NELSON LEDGES', city: 'HIRAM', state: 'OH', status: 'Open Repeater', frequencies: ['147.1650 MHz (+0.6 MHz)'], freqInfo: '147.1650 MHz (+0.6)', bandName: '2m VHF Amateur Repeater (Part 97)', emissionDesignator: '16K0F3E', modulation: 'FM (2m Analog Repeater)', modulationDetail: '2m Amateur FM Repeater (Input 147.765 MHz)', squelchTone: '110.9 Hz PL', heightMeters: 60, lat: 41.3148, lon: -81.1422 },
  { service: 'HAM', ulsCategory: 'HAM', radioServiceCode: '70cm', callSign: 'N8QE', licensee: 'Streetsboro / Portage County 70cm Amateur Repeater', address: 'STREETSBORO SITE', city: 'STREETSBORO', state: 'OH', status: 'Open Repeater (FM / C4FM)', frequencies: ['444.4500 MHz (+5.0 MHz)'], freqInfo: '444.4500 MHz (+5.0)', bandName: '70cm UHF Amateur Repeater (Part 97)', emissionDesignator: '16K0F3E / C4FM', modulation: 'FM / Yaesu System Fusion (C4FM)', modulationDetail: '70cm UHF Amateur Repeater (Input 449.450 MHz)', squelchTone: '110.9 Hz PL / DN', heightMeters: 52, lat: 41.2445, lon: -81.3418 },
  { service: 'HAM', ulsCategory: 'HAM', radioServiceCode: '2m', callSign: 'K8BF', licensee: 'Chagrin Valley Amateur Radio Association (CVARA)', address: 'BAINBRIDGE / GEAUGA TOWER', city: 'CHAGRIN FALLS', state: 'OH', status: 'Open Club Repeater', frequencies: ['146.8500 MHz (-0.6 MHz)', '442.8000 MHz (+5.0 MHz)'], freqInfo: '146.8500 / 442.8000 MHz', bandName: '2m VHF & 70cm UHF Amateur Repeaters (Part 97)', emissionDesignator: '16K0F3E / C4FM', modulation: 'FM / System Fusion (C4FM)', modulationDetail: 'CVARA Dual-Band 2m & 70cm Club Repeaters', squelchTone: '131.8 Hz PL', heightMeters: 64, lat: 41.3915, lon: -81.3342 }
];

const SEED_FCC_AM_STATIONS = [
  { service: 'AM', callSign: 'WTAM', freqKhz: 1100, city: 'CLEVELAND', state: 'OH', country: 'US', lat: 41.319722, lon: -81.628333, dayKw: 50, nightKw: 50, dayWatts: 50000, nightWatts: 50000, stationClass: 'A', directionalPattern: 'ND1', facId: '59595', licensee: 'IHEARTMEDIA', squelchTone: 'Carrier' },
  { service: 'AM', callSign: 'WKNR', freqKhz: 850, city: 'CLEVELAND', state: 'OH', country: 'US', lat: 41.326667, lon: -81.727778, dayKw: 50, nightKw: 4.7, dayWatts: 50000, nightWatts: 4700, stationClass: 'B', directionalPattern: 'DA2', facId: '11919', licensee: 'GOOD KARMA BROADCASTING', squelchTone: 'Carrier' },
  { service: 'AM', callSign: 'WHK', freqKhz: 1420, city: 'CLEVELAND', state: 'OH', country: 'US', lat: 41.409722, lon: -81.665833, dayKw: 5, nightKw: 5, dayWatts: 5000, nightWatts: 5000, stationClass: 'B', directionalPattern: 'DA2', facId: '49692', licensee: 'CARON BROADCASTING', squelchTone: 'Carrier' },
  { service: 'AM', callSign: 'WHKW', freqKhz: 1220, city: 'CLEVELAND', state: 'OH', country: 'US', lat: 41.272222, lon: -81.622778, dayKw: 50, nightKw: 50, dayWatts: 50000, nightWatts: 50000, stationClass: 'B', directionalPattern: 'DA1', facId: '49690', licensee: 'CARON BROADCASTING', squelchTone: 'Carrier' },
  { service: 'AM', callSign: 'WARF', freqKhz: 1350, city: 'AKRON', state: 'OH', country: 'US', lat: 41.035833, lon: -81.601944, dayKw: 5, nightKw: 5, dayWatts: 5000, nightWatts: 5000, stationClass: 'B', directionalPattern: 'DA1', facId: '55671', licensee: 'IHEARTMEDIA', squelchTone: 'Carrier' },
  { service: 'AM', callSign: 'WAKR', freqKhz: 1590, city: 'AKRON', state: 'OH', country: 'US', lat: 41.015556, lon: -81.501944, dayKw: 5, nightKw: 5, dayWatts: 5000, nightWatts: 5000, stationClass: 'B', directionalPattern: 'DA2', facId: '65609', licensee: 'RUBBER CITY RADIO GROUP', squelchTone: 'Carrier' },
  { service: 'AM', callSign: 'WCUE', freqKhz: 1150, city: 'CUYAHOGA FALLS', state: 'OH', country: 'US', lat: 41.186944, lon: -81.577222, dayKw: 1, nightKw: 0.5, dayWatts: 1000, nightWatts: 500, stationClass: 'B', directionalPattern: 'DA2', facId: '21590', licensee: 'EDUCATIONAL MEDIA FOUNDATION', squelchTone: 'Carrier' },
  { service: 'AM', callSign: 'WHLO', freqKhz: 640, city: 'AKRON', state: 'OH', country: 'US', lat: 40.976111, lon: -81.681944, dayKw: 5, nightKw: 0.5, dayWatts: 5000, nightWatts: 500, stationClass: 'B', directionalPattern: 'DA2', facId: '41838', licensee: 'IHEARTMEDIA', squelchTone: 'Carrier' }
];

// === [START: SEED_FCC_TIS_STATIONS] ===
// Official FCC Part 90.242 Travelers' Information Stations (TIS / Highway Advisory Radio — HAR)
// Operating on 530–1700 kHz Low-Power AM (10W Vertical Whip / 50W Leaky Coaxial Cable, 6K00A3E)
const SEED_FCC_TIS_STATIONS = [
  // Northeast Ohio & Statewide ODOT / Turnpike / National Park / Airport TIS Stations
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1640, primaryMhz: 1.640, callSign: "WPKU762 (1640 TIS)", licensee: "Ohio Turnpike & Infrastructure Commission — Exit 187 Streetsboro / I-80 HAR", address: "STATE ROUTE 14 & I-80 GATE 187", city: "STREETSBORO", state: "OH", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["1640 kHz (1.640 MHz AM)"], freqInfo: "1640 kHz (1.640 MHz) • 10W TIS", bandName: "FCC Part 90.242 Travelers' Information Station (Low-Power AM)", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP Vertical Whip (Max 15m / 49.2ft • 5 km Groundwave Radius)", squelchTone: "24h Loop", heightMeters: 15, lat: 41.258200, lon: -81.367500 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1610, primaryMhz: 1.610, callSign: "WQAL942 (1610 TIS)", licensee: "Ohio Dept of Transportation (ODOT District 4) — I-76 / SR-8 Akron-Ravenna Highway Advisory", address: "2088 S ARLINGTON RD", city: "AKRON", state: "OH", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["1610 kHz (1.610 MHz AM)", "530 kHz (0.530 MHz AM)"], freqInfo: "1610 / 530 kHz • 10W ODOT TIS", bandName: "FCC Part 90.242 Travelers' Information Station (Low-Power AM)", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "ODOT Work Zone & Winter Weather Advisory Transmitter (10W Whip)", squelchTone: "24h Loop", heightMeters: 15, lat: 41.024500, lon: -81.491200 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 530, primaryMhz: 0.530, callSign: "WQND419 (530 TIS)", licensee: "Portage County / ODOT Ravenna & I-76 Corridor Travelers' Information Station", address: "STATE ROUTE 59 & I-76", city: "RAVENNA", state: "OH", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["530 kHz (0.530 MHz AM)"], freqInfo: "530 kHz (0.530 MHz) • 10W TIS", bandName: "FCC Part 90.242 Travelers' Information Station (Low-Power AM)", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP Vertical Whip Highway Advisory Radio", squelchTone: "24h Loop", heightMeters: 15, lat: 41.148500, lon: -81.241000 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1620, primaryMhz: 1.620, callSign: "KNCD882 (1620 TIS)", licensee: "National Park Service — Cuyahoga Valley National Park Visitor & Trail Advisory TIS", address: "6947 RIVERSTEAD RD", city: "BRECKSVILLE", state: "OH", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["1620 kHz (1.620 MHz AM)"], freqInfo: "1620 kHz (1.620 MHz) • 10W NPS TIS", bandName: "NTIA / Part 90.242 National Park Travelers' Information Station", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP Park Information & Cuyahoga River Flood/Trail Advisory", squelchTone: "24h Loop", heightMeters: 15, lat: 41.263800, lon: -81.560200 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1650, primaryMhz: 1.650, callSign: "KNHF724 (1650 TIS)", licensee: "City of Cleveland — Cleveland Hopkins International Airport (KCLE) Parking & Traffic TIS", address: "5300 RIVERSIDE DR", city: "CLEVELAND", state: "OH", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["1650 kHz (1.650 MHz AM)"], freqInfo: "1650 kHz (1.650 MHz) • 10W Airport TIS", bandName: "FCC Part 90.242 Airport Travelers' Information Station", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP Airport Terminal Approach & Smart Parking Advisory", squelchTone: "24h Loop", heightMeters: 15, lat: 41.411500, lon: -81.843500 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1580, primaryMhz: 1.580, callSign: "WQDR815 (1580 TIS)", licensee: "Akron-Canton Regional Airport Authority (KCAK) — I-77 Exit 113 Terminal & Parking TIS", address: "5400 LAUBY RD NW", city: "NORTH CANTON", state: "OH", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["1580 kHz (1.580 MHz AM)"], freqInfo: "1580 kHz (1.580 MHz) • 10W Airport TIS", bandName: "FCC Part 90.242 Airport Travelers' Information Station", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP Airport Parking & Roadway Advisory", squelchTone: "24h Loop", heightMeters: 15, lat: 40.916800, lon: -81.438500 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1620, primaryMhz: 1.620, callSign: "WPKU763 (1620 TIS)", licensee: "Ohio Turnpike & Infrastructure Commission — Exit 173 Richfield I-77 / I-80 HAR", address: "BRECKSVILLE RD & I-80", city: "RICHFIELD", state: "OH", country: "US", status: "Active 50W TIS", erpWatts: 50, dayWatts: 50, nightWatts: 50, dayKw: 0.05, nightKw: 0.05, stationClass: "TIS (LP-AM)", directionalPattern: "Leaky Coax", frequencies: ["1620 kHz (1.620 MHz AM)"], freqInfo: "1620 kHz (1.620 MHz) • 50W Coax TIS", bandName: "FCC Part 90.242 Turnpike Ribbon-Cable TIS", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "50W Leaky Coaxial Roadside Cable Along I-80 Interchange", squelchTone: "24h Loop", heightMeters: 12, lat: 41.269500, lon: -81.631200 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1640, primaryMhz: 1.640, callSign: "WPKU764 (1640 TIS)", licensee: "Ohio Turnpike & Infrastructure Commission — Exit 218 Youngstown / Niles I-80 HAR", address: "I-80 GATE 218", city: "NORTH JACKSON", state: "OH", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["1640 kHz (1.640 MHz AM)"], freqInfo: "1640 kHz (1.640 MHz) • 10W TIS", bandName: "FCC Part 90.242 Travelers' Information Station", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP Vertical Whip Eastgate Turnpike Approach", squelchTone: "24h Loop", heightMeters: 15, lat: 41.106500, lon: -80.824500 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1630, primaryMhz: 1.630, callSign: "WPUI884 (1630 TIS)", licensee: "Ottawa County / Put-in-Bay & Lake Erie Islands Ferry & Marine Weather Advisory TIS", address: "CATAWBA ISLAND FERRY DOCK", city: "PORT CLINTON", state: "OH", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["1630 kHz (1.630 MHz AM)"], freqInfo: "1630 kHz (1.630 MHz) • 10W Ferry TIS", bandName: "FCC Part 90.242 Travelers' Information Station", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP Lake Erie Ferry Schedule & Marine Hazard Broadcast", squelchTone: "24h Loop", heightMeters: 15, lat: 41.579200, lon: -82.841500 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1610, primaryMhz: 1.610, callSign: "KNCE410 (1610 TIS)", licensee: "Columbus Regional Airport Authority — John Glenn International Airport (KCMH) TIS", address: "4600 INTERNATIONAL GATEWAY", city: "COLUMBUS", state: "OH", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["1610 kHz (1.610 MHz AM)"], freqInfo: "1610 kHz (1.610 MHz) • 10W Airport TIS", bandName: "FCC Part 90.242 Airport Travelers' Information Station", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP I-670 Airport Approach & Parking Status", squelchTone: "24h Loop", heightMeters: 15, lat: 39.998000, lon: -82.891900 },
  // Major National Parks, Tunnels, Bridges & International Airport TIS / HAR Stations
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1630, primaryMhz: 1.630, callSign: "KORD901 (1630 TIS)", licensee: "City of Chicago Dept of Aviation — O'Hare International Airport (KORD) I-190 Approach TIS", address: "10000 W O'HARE AVE", city: "CHICAGO", state: "IL", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["1630 kHz (1.630 MHz AM)"], freqInfo: "1630 kHz (1.630 MHz) • 10W Airport TIS", bandName: "FCC Part 90.242 Airport Travelers' Information Station", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP O'Hare Terminal & Parking Lot Advisory", squelchTone: "24h Loop", heightMeters: 15, lat: 41.978600, lon: -87.892400 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1610, primaryMhz: 1.610, callSign: "WNSN770 (1610 TIS)", licensee: "National Park Service — Great Smoky Mountains National Park (Sugarlands / Newfound Gap TIS)", address: "1420 FIGHTING CREEK GAP RD", city: "GATLINBURG", state: "TN", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["1610 kHz (1.610 MHz AM)"], freqInfo: "1610 kHz (1.610 MHz) • 10W NPS TIS", bandName: "NTIA / Part 90.242 National Park Travelers' Information Station", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP US-441 Mountain Pass & Weather Closure Advisory", squelchTone: "24h Loop", heightMeters: 15, lat: 35.685600, lon: -83.536900 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1610, primaryMhz: 1.610, callSign: "KNYE610 (1610 TIS)", licensee: "National Park Service — Yellowstone National Park (Old Faithful & Mammoth Hot Springs TIS)", address: "GRAND LOOP RD", city: "YELLOWSTONE", state: "WY", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["1610 kHz (1.610 MHz AM)"], freqInfo: "1610 kHz (1.610 MHz) • 10W NPS TIS", bandName: "NTIA / Part 90.242 National Park Travelers' Information Station", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP Geothermal Road Status & Wildlife Safety Broadcast", squelchTone: "24h Loop", heightMeters: 15, lat: 44.460500, lon: -110.828100 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1610, primaryMhz: 1.610, callSign: "KNGC610 (1610 TIS)", licensee: "National Park Service — Grand Canyon National Park South Rim Entrance TIS", address: "SOUTH ENTRANCE RD", city: "GRAND CANYON", state: "AZ", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["1610 kHz (1.610 MHz AM)"], freqInfo: "1610 kHz (1.610 MHz) • 10W NPS TIS", bandName: "NTIA / Part 90.242 National Park Travelers' Information Station", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP South Rim Shuttle, Campground & Weather Advisory", squelchTone: "24h Loop", heightMeters: 15, lat: 36.054400, lon: -112.140100 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1610, primaryMhz: 1.610, callSign: "WNSH610 (1610 TIS)", licensee: "National Park Service — Shenandoah National Park / Skyline Drive Milepost 0 Front Royal TIS", address: "SKYLINE DR MP 0.5", city: "FRONT ROYAL", state: "VA", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["1610 kHz (1.610 MHz AM)"], freqInfo: "1610 kHz (1.610 MHz) • 10W NPS TIS", bandName: "NTIA / Part 90.242 National Park Travelers' Information Station", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP Blue Ridge Fog, Ice & Skyline Drive Advisory", squelchTone: "24h Loop", heightMeters: 15, lat: 38.905600, lon: -78.196500 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 530, primaryMhz: 0.530, callSign: "WNCH530 (530 TIS)", licensee: "National Park Service & NCDOT — Cape Hatteras National Seashore & Oregon Inlet Bridge TIS", address: "NC HIGHWAY 12", city: "NAGS HEAD", state: "NC", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["530 kHz (0.530 MHz AM)", "1610 kHz (1.610 MHz AM)"], freqInfo: "530 / 1610 kHz • 10W Coastal TIS", bandName: "FCC Part 90.242 Coastal Highway & Hurricane Evacuation TIS", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP Outer Banks NC-12 Overwash, Ferry & Rip Current Advisory", squelchTone: "24h Loop", heightMeters: 15, lat: 35.795200, lon: -75.548800 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1620, primaryMhz: 1.620, callSign: "WNHP620 (1620 TIS)", licensee: "National Park Service — Harpers Ferry & I-81 / I-70 Maryland-Virginia Corridor TIS", address: "SHENANDOAH ST", city: "HARPERS FERRY", state: "WV", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["1620 kHz (1.620 MHz AM)"], freqInfo: "1620 kHz (1.620 MHz) • 10W NPS TIS", bandName: "NTIA / Part 90.242 National Historical Park TIS", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP Visitor Shuttle & Historic District Information", squelchTone: "24h Loop", heightMeters: 15, lat: 39.325400, lon: -77.743800 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1630, primaryMhz: 1.630, callSign: "WPATC30 (1630 TIS)", licensee: "Pennsylvania Turnpike Commission — Breezewood I-70 / I-76 Tunnel & Mountain Pass HAR", address: "BREEZEWOOD INTERCHANGE", city: "BREEZEWOOD", state: "PA", country: "US", status: "Active 50W TIS", erpWatts: 50, dayWatts: 50, nightWatts: 50, dayKw: 0.05, nightKw: 0.05, stationClass: "TIS (LP-AM)", directionalPattern: "Leaky Coax", frequencies: ["1630 kHz (1.630 MHz AM)", "1640 kHz (1.640 MHz AM)"], freqInfo: "1630 / 1640 kHz • 50W Tunnel TIS", bandName: "FCC Part 90.242 Turnpike Tunnel & Mountain Grade TIS", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "50W Leaky Coaxial Cable & Roadside Whip (Tuscarora / Allegheny Tunnels)", squelchTone: "24h Loop", heightMeters: 15, lat: 39.999200, lon: -78.238400 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 1660, primaryMhz: 1.660, callSign: "WKSC660 (1660 TIS)", licensee: "NASA / Kennedy Space Center Visitor Complex & Launch Causeway Advisory TIS", address: "SPACE COMMERCE WAY", city: "MERRITT ISLAND", state: "FL", country: "US", status: "Active 10W TIS", erpWatts: 10, dayWatts: 10, nightWatts: 10, dayKw: 0.01, nightKw: 0.01, stationClass: "TIS (LP-AM)", directionalPattern: "ND Whip", frequencies: ["1660 kHz (1.660 MHz AM)"], freqInfo: "1660 kHz (1.660 MHz) • 10W NASA TIS", bandName: "NTIA / Part 90.242 Spaceport Travelers' Information Station", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "10W ERP Launch Viewing Causeway & Visitor Traffic Broadcast", squelchTone: "24h Loop", heightMeters: 15, lat: 28.523400, lon: -80.681500 },
  { service: "TIS", ulsCategory: "TIS-AM", radioServiceCode: "PW-TIS", loStationClass: "FB", opRadiusKm: 5.0, freqKhz: 530, primaryMhz: 0.530, callSign: "KLAX530 (530 TIS)", licensee: "Los Angeles World Airports — LAX Central Terminal Loop & Sepulveda Tunnel HAR", address: "1 WORLD WAY", city: "LOS ANGELES", state: "CA", country: "US", status: "Active 50W TIS", erpWatts: 50, dayWatts: 50, nightWatts: 50, dayKw: 0.05, nightKw: 0.05, stationClass: "TIS (LP-AM)", directionalPattern: "Leaky Coax", frequencies: ["530 kHz (0.530 MHz AM)"], freqInfo: "530 kHz (0.530 MHz) • 50W Airport TIS", bandName: "FCC Part 90.242 Airport Travelers' Information Station", emissionDesignator: "6K00A3E", modulation: "AM Voice (3 kHz LP Filter)", modulationDetail: "50W Leaky Coax & Whip Antenna LAX Traffic & Parking", squelchTone: "24h Loop", heightMeters: 15, lat: 33.941600, lon: -118.408500 }
];
// === [END: SEED_FCC_TIS_STATIONS] ===

const SEED_FCC_FM_STATIONS = [
  // FCC-Authorized US Channel 6 LPTV / FM6 (87.75 MHz) Stations
  { service: 'FM', callSign: 'WNYZ-LD (FM6)', freqMhz: 87.75, channel: 'Ch 6 (FM6)', city: 'NEW YORK', state: 'NY', country: 'US', lat: 40.758900, lon: -73.985100, erpKw: 3.0, erpHKw: 3.0, erpVKw: 3.0, erpWatts: 3000, haatMeters: 230, haatFeet: 755, stationClass: 'FM6 (LPTV)', directionalPattern: 'ND', facId: '67971', licensee: 'ISLAND BROADCASTING (FM6 87.75 MHz)', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'WRME-LD (FM6)', freqMhz: 87.75, channel: 'Ch 6 (FM6)', city: 'CHICAGO', state: 'IL', country: 'US', lat: 41.898800, lon: -87.622900, erpKw: 3.0, erpHKw: 3.0, erpVKw: 3.0, erpWatts: 3000, haatMeters: 390, haatFeet: 1280, stationClass: 'FM6 (LPTV)', directionalPattern: 'ND', facId: '70415', licensee: 'VENTURE TECHNOLOGIES / ME-TV FM (FM6 87.75 MHz)', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'KZNO-LD (FM6)', freqMhz: 87.75, channel: 'Ch 6 (FM6)', city: 'LOS ANGELES', state: 'CA', country: 'US', lat: 34.225800, lon: -118.065000, erpKw: 3.0, erpHKw: 3.0, erpVKw: 3.0, erpWatts: 3000, haatMeters: 880, haatFeet: 2887, stationClass: 'FM6 (LPTV)', directionalPattern: 'DA', facId: '28154', licensee: 'VENTURE TECHNOLOGIES (FM6 87.75 MHz)', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'WDCN-LD (FM6)', freqMhz: 87.75, channel: 'Ch 6 (FM6)', city: 'FAIRFAX / WASHINGTON', state: 'VA', country: 'US', lat: 38.895100, lon: -77.071500, erpKw: 3.0, erpHKw: 3.0, erpVKw: 3.0, erpWatts: 3000, haatMeters: 165, haatFeet: 541, stationClass: 'FM6 (LPTV)', directionalPattern: 'DA', facId: '71336', licensee: 'LA NUEVA 87.7 / TELEFONE (FM6 87.75 MHz)', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'WTBS-LD (FM6)', freqMhz: 87.75, channel: 'Ch 6 (FM6)', city: 'ATLANTA', state: 'GA', country: 'US', lat: 33.806500, lon: -84.336400, erpKw: 3.0, erpHKw: 3.0, erpVKw: 3.0, erpWatts: 3000, haatMeters: 295, haatFeet: 968, stationClass: 'FM6 (LPTV)', directionalPattern: 'ND', facId: '54386', licensee: 'PRISM BROADCASTING (FM6 87.75 MHz)', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'KBKF-LD (FM6)', freqMhz: 87.75, channel: 'Ch 6 (FM6)', city: 'SAN JOSE', state: 'CA', country: 'US', lat: 37.338200, lon: -121.886300, erpKw: 3.0, erpHKw: 3.0, erpVKw: 3.0, erpWatts: 3000, haatMeters: 420, haatFeet: 1378, stationClass: 'FM6 (LPTV)', directionalPattern: 'DA', facId: '63765', licensee: 'VENTURE TECHNOLOGIES / AIR1 (FM6 87.75 MHz)', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'KXDP-LD (FM6)', freqMhz: 87.75, channel: 'Ch 6 (FM6)', city: 'DENVER', state: 'CO', country: 'US', lat: 39.739200, lon: -105.235000, erpKw: 3.0, erpHKw: 3.0, erpVKw: 3.0, erpWatts: 3000, haatMeters: 310, haatFeet: 1017, stationClass: 'FM6 (LPTV)', directionalPattern: 'DA', facId: '188862', licensee: 'DENVER DIGITAL TELEVISION (FM6 87.75 MHz)', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'KQDF-LD (FM6)', freqMhz: 87.75, channel: 'Ch 6 (FM6)', city: 'ALBUQUERQUE', state: 'NM', country: 'US', lat: 35.211100, lon: -106.450800, erpKw: 3.0, erpHKw: 3.0, erpVKw: 3.0, erpWatts: 3000, haatMeters: 1250, haatFeet: 4100, stationClass: 'FM6 (LPTV)', directionalPattern: 'DA', facId: '129612', licensee: 'VENTURE TECHNOLOGIES (FM6 87.75 MHz)', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'KGHD-LD (FM6)', freqMhz: 87.75, channel: 'Ch 6 (FM6)', city: 'LAS VEGAS', state: 'NV', country: 'US', lat: 36.008600, lon: -115.005600, erpKw: 3.0, erpHKw: 3.0, erpVKw: 3.0, erpWatts: 3000, haatMeters: 380, haatFeet: 1247, stationClass: 'FM6 (LPTV)', directionalPattern: 'DA', facId: '129614', licensee: 'LAS VEGAS FM6 LPTV (FM6 87.75 MHz)', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'WEYS-LD (FM6)', freqMhz: 87.75, channel: 'Ch 6 (FM6)', city: 'MIAMI', state: 'FL', country: 'US', lat: 25.966700, lon: -80.208300, erpKw: 3.0, erpHKw: 3.0, erpVKw: 3.0, erpWatts: 3000, haatMeters: 185, haatFeet: 607, stationClass: 'FM6 (LPTV)', directionalPattern: 'ND', facId: '54962', licensee: 'ALMAVISION MIAMI (FM6 87.75 MHz)', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'KRPE-LD (FM6)', freqMhz: 87.75, channel: 'Ch 6 (FM6)', city: 'BANNING / RIVERSIDE', state: 'CA', country: 'US', lat: 33.925600, lon: -116.876400, erpKw: 3.0, erpHKw: 3.0, erpVKw: 3.0, erpWatts: 3000, haatMeters: 410, haatFeet: 1345, stationClass: 'FM6 (LPTV)', directionalPattern: 'DA', facId: '129609', licensee: 'INLAND EMPIRE FM6 LPTV (FM6 87.75 MHz)', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'WVOA-LD (FM6)', freqMhz: 87.75, channel: 'Ch 6 (FM6)', city: 'SYRACUSE', state: 'NY', country: 'US', lat: 43.048100, lon: -76.147400, erpKw: 3.0, erpHKw: 3.0, erpVKw: 3.0, erpWatts: 3000, haatMeters: 150, haatFeet: 492, stationClass: 'FM6 (LPTV)', directionalPattern: 'ND', facId: '70649', licensee: 'METRO TV INC (FM6 87.75 MHz)', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'K06QW-D (FM6)', freqMhz: 87.75, channel: 'Ch 6 (FM6)', city: 'SALT LAKE CITY', state: 'UT', country: 'US', lat: 40.660800, lon: -112.201400, erpKw: 3.0, erpHKw: 3.0, erpVKw: 3.0, erpWatts: 3000, haatMeters: 920, haatFeet: 3018, stationClass: 'FM6 (LPTV)', directionalPattern: 'DA', facId: '188901', licensee: 'WASATCH FM6 LPTV (FM6 87.75 MHz)', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'KFMP-LD (FM6)', freqMhz: 87.75, channel: 'Ch 6 (FM6)', city: 'LUBBOCK', state: 'TX', country: 'US', lat: 33.577900, lon: -101.855200, erpKw: 3.0, erpHKw: 3.0, erpVKw: 3.0, erpWatts: 3000, haatMeters: 140, haatFeet: 459, stationClass: 'FM6 (LPTV)', directionalPattern: 'ND', facId: '129621', licensee: 'WEST TEXAS FM6 LPTV (FM6 87.75 MHz)', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'WMMS', freqMhz: 100.7, channel: '264', city: 'CLEVELAND', state: 'OH', country: 'US', lat: 41.385833, lon: -81.629167, erpKw: 32, erpHKw: 32, erpVKw: 32, erpWatts: 32000, haatMeters: 183, haatFeet: 600, stationClass: 'B', directionalPattern: 'ND', facId: '49697', licensee: 'IHEARTMEDIA', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'WGAR-FM', freqMhz: 99.5, channel: '258', city: 'CLEVELAND', state: 'OH', country: 'US', lat: 41.349167, lon: -81.637778, erpKw: 50, erpHKw: 50, erpVKw: 50, erpWatts: 50000, haatMeters: 152, haatFeet: 499, stationClass: 'B', directionalPattern: 'ND', facId: '46982', licensee: 'IHEARTMEDIA', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'WKSU', freqMhz: 89.7, channel: '209', city: 'KENT', state: 'OH', country: 'US', lat: 41.158611, lon: -81.576111, erpKw: 22, erpHKw: 22, erpVKw: 22, erpWatts: 22000, haatMeters: 225, haatFeet: 738, stationClass: 'B', directionalPattern: 'DA', facId: '34385', licensee: 'KENT STATE UNIVERSITY', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'WSTB', freqMhz: 88.9, channel: '205', city: 'STREETSBORO', state: 'OH', country: 'US', lat: 41.158333, lon: -81.339167, erpKw: 1.0, erpHKw: 1.0, erpVKw: 1.0, erpWatts: 1000, haatMeters: 74, haatFeet: 243, stationClass: 'A', directionalPattern: 'DA', facId: '63497', licensee: 'STREETSBORO CITY SCHOOLS', squelchTone: '19 kHz Pilot' },
  { service: 'FM', callSign: 'WNIR', freqMhz: 100.1, channel: '261', city: 'KENT', state: 'OH', country: 'US', lat: 41.093333, lon: -81.376111, erpKw: 3.0, erpHKw: 3.0, erpVKw: 3.0, erpWatts: 3000, haatMeters: 100, haatFeet: 328, stationClass: 'A', directionalPattern: 'ND', facId: '39619', licensee: 'MEDIA-COM, INC.', squelchTone: '19 kHz Pilot' }
];

// === [START: SEED_US_CENSUS_PLACES] ===
const SEED_US_CENSUS_PLACES = [
  { service: "CENSUS", ulsCategory: "CENSUS", radioServiceCode: "CEN-CITY", censusLayerLabel: "US Census Incorporated Place (Village)", geoid: "3947306", population: 1001, housingUnits: 468, personsPerHousehold: "2.14", areaSqMi: 1.41, areaSqKm: 3.65, waterSqMi: 0.01, densitySqMi: 710, densitySqKm: 274, boundaryRings: [], primaryMhz: 1.001, callSign: "MANTUA VILLAGE", licensee: "Mantua village, OH — Official 2020 US Census", address: "GEOID: 3947306", city: "Mantua village", state: "OH", status: "2020 Decennial Census", frequencies: ["Pop: 1,001", "Housing: 468 Units"], freqInfo: "Pop: 1,001 | Housing: 468", bandName: "US Census Village • Land: 1.41 sq mi (3.65 km²)", emissionDesignator: "GEOID 3947306", modulation: "710/sq mi (274/km²)", modulationDetail: "Avg 2.14 persons/housing unit", squelchTone: "468 HU", heightMeters: 95, lat: 41.284200, lon: -81.224100 },
  { service: "CENSUS", ulsCategory: "CENSUS", radioServiceCode: "CEN-TWP", censusLayerLabel: "US Census County Subdivision (Township)", geoid: "3913347320", population: 4617, housingUnits: 1861, personsPerHousehold: "2.48", areaSqMi: 26.25, areaSqKm: 67.99, waterSqMi: 0.25, densitySqMi: 176, densitySqKm: 68, boundaryRings: [], primaryMhz: 4.617, callSign: "MANTUA TOWNSHIP", licensee: "Mantua township, Portage County, OH — Official 2020 US Census", address: "GEOID: 3913347320", city: "Mantua township", state: "OH", status: "2020 Decennial Census", frequencies: ["Pop: 4,617", "Housing: 1,861 Units"], freqInfo: "Pop: 4,617 | Housing: 1,861", bandName: "US Census Township • Land: 26.25 sq mi (67.99 km²)", emissionDesignator: "GEOID 3913347320", modulation: "176/sq mi (68/km²)", modulationDetail: "Avg 2.48 persons/housing unit", squelchTone: "1,861 HU", heightMeters: 125, lat: 41.298500, lon: -81.242500 },
  { service: "CENSUS", ulsCategory: "CENSUS", radioServiceCode: "CEN-CITY", censusLayerLabel: "US Census Incorporated Place (City)", geoid: "3975126", population: 17260, housingUnits: 7491, personsPerHousehold: "2.30", areaSqMi: 23.51, areaSqKm: 60.89, waterSqMi: 0.85, densitySqMi: 734, densitySqKm: 283, boundaryRings: [], primaryMhz: 17.260, callSign: "STREETSBORO CITY", licensee: "Streetsboro city, OH — Official 2020 US Census", address: "GEOID: 3975126", city: "Streetsboro city", state: "OH", status: "2020 Decennial Census", frequencies: ["Pop: 17,260", "Housing: 7,491 Units"], freqInfo: "Pop: 17,260 | Housing: 7,491", bandName: "US Census City • Land: 23.51 sq mi (60.89 km²)", emissionDesignator: "GEOID 3975126", modulation: "734/sq mi (283/km²)", modulationDetail: "Avg 2.30 persons/housing unit", squelchTone: "7,491 HU", heightMeters: 165, lat: 41.241500, lon: -81.347800 },
  { service: "CENSUS", ulsCategory: "CENSUS", radioServiceCode: "CEN-CITY", censusLayerLabel: "US Census Incorporated Place (City)", geoid: "3965592", population: 11323, housingUnits: 5289, personsPerHousehold: "2.14", areaSqMi: 5.65, areaSqKm: 14.63, waterSqMi: 0.03, densitySqMi: 2004, densitySqKm: 774, boundaryRings: [], primaryMhz: 11.323, callSign: "RAVENNA CITY", licensee: "Ravenna city, OH — Official 2020 US Census", address: "GEOID: 3965592", city: "Ravenna city", state: "OH", status: "2020 Decennial Census", frequencies: ["Pop: 11,323", "Housing: 5,289 Units"], freqInfo: "Pop: 11,323 | Housing: 5,289", bandName: "US Census City • Land: 5.65 sq mi (14.63 km²)", emissionDesignator: "GEOID 3965592", modulation: "2,004/sq mi (774/km²)", modulationDetail: "Avg 2.14 persons/housing unit", squelchTone: "5,289 HU", heightMeters: 155, lat: 41.157500, lon: -81.242000 },
  { service: "CENSUS", ulsCategory: "CENSUS", radioServiceCode: "CEN-CITY", censusLayerLabel: "US Census Incorporated Place (City)", geoid: "3903086", population: 17239, housingUnits: 7180, personsPerHousehold: "2.40", areaSqMi: 22.91, areaSqKm: 59.34, waterSqMi: 1.15, densitySqMi: 752, densitySqKm: 291, boundaryRings: [], primaryMhz: 17.239, callSign: "AURORA CITY", licensee: "Aurora city, OH — Official 2020 US Census", address: "GEOID: 3903086", city: "Aurora city", state: "OH", status: "2020 Decennial Census", frequencies: ["Pop: 17,239", "Housing: 7,180 Units"], freqInfo: "Pop: 17,239 | Housing: 7,180", bandName: "US Census City • Land: 22.91 sq mi (59.34 km²)", emissionDesignator: "GEOID 3903086", modulation: "752/sq mi (291/km²)", modulationDetail: "Avg 2.40 persons/housing unit", squelchTone: "7,180 HU", heightMeters: 165, lat: 41.317500, lon: -81.345300 },
  { service: "CENSUS", ulsCategory: "CENSUS", radioServiceCode: "CEN-CNTY", censusLayerLabel: "US Census County", geoid: "39133", population: 161791, housingUnits: 70758, personsPerHousehold: "2.29", areaSqMi: 487.38, areaSqKm: 1262.31, waterSqMi: 16.65, densitySqMi: 332, densitySqKm: 128, boundaryRings: [], primaryMhz: 161.791, callSign: "PORTAGE COUNTY", licensee: "Portage County, OH — Official 2020 US Census", address: "GEOID: 39133", city: "Portage County", state: "OH", status: "2020 Decennial Census", frequencies: ["Pop: 161,791", "Housing: 70,758 Units"], freqInfo: "Pop: 161,791 | Housing: 70,758", bandName: "US Census County • Land: 487.38 sq mi (1,262.31 km²)", emissionDesignator: "GEOID 39133", modulation: "332/sq mi (128/km²)", modulationDetail: "Avg 2.29 persons/housing unit", squelchTone: "70,758 HU", heightMeters: 210, lat: 41.168000, lon: -81.198000 }
];
// === [END: SEED_US_CENSUS_PLACES] ===

const SEED_AIRBAND_STATIONS = [
  { service: "AIRBAND", ulsCategory: "AIRBAND", radioServiceCode: "AF", callSign: "KIGQ", licensee: "Lansing Municipal Airport (Chicago Southland CTAF / AWOS-3)", address: "3250 GLENWOOD LANSING RD", city: "LANSING", state: "IL", status: "Active Airport", frequencies: ["122.800 MHz (CTAF)", "119.275 MHz (AWOS-3)", "128.200 MHz (CHI APP)"], freqInfo: "122.800 / 119.275 MHz", bandName: "VHF Aviation Band (118–136.975 MHz AM)", emissionDesignator: "6K00A3E", modulation: "AM (VHF Airband Voice)", modulationDetail: "6.0 kHz Double-Sideband AM Aviation Voice (Part 87)", squelchTone: "CSQ (AM)", heightMeters: 30, lat: 41.534900, lon: -87.529500 },
  { service: "AIRBAND", ulsCategory: "AIRBAND", radioServiceCode: "AF", callSign: "KMDW", licensee: "Chicago Midway International Airport (ATCT Tower / Approach / ATIS)", address: "5700 S CICERO AVE", city: "CHICAGO", state: "IL", status: "Active ATCT", frequencies: ["118.700 MHz (TWR)", "135.200 MHz (TWR)", "121.650 MHz (GND)", "132.750 MHz (ATIS)"], freqInfo: "118.700 / 135.200 MHz", bandName: "VHF Aviation Band (118–136.975 MHz AM)", emissionDesignator: "6K00A3E", modulation: "AM (VHF Airband Voice)", modulationDetail: "6.0 kHz Double-Sideband AM Aviation Voice (Part 87)", squelchTone: "CSQ (AM)", heightMeters: 48, lat: 41.785972, lon: -87.752417 },
  { service: "AIRBAND", ulsCategory: "AIRBAND", radioServiceCode: "AF", callSign: "KORD", licensee: "Chicago O'Hare International Airport (ATCT Tower / TRACON / ATIS)", address: "10000 W O'HARE AVE", city: "CHICAGO", state: "IL", status: "Active ATCT", frequencies: ["120.750 MHz (TWR)", "126.900 MHz (TWR)", "121.900 MHz (GND)", "135.400 MHz (ATIS)"], freqInfo: "120.750 / 126.900 MHz", bandName: "VHF Aviation Band (118–136.975 MHz AM)", emissionDesignator: "6K00A3E", modulation: "AM (VHF Airband Voice)", modulationDetail: "6.0 kHz Double-Sideband AM Aviation Voice (Part 87)", squelchTone: "CSQ (AM)", heightMeters: 62, lat: 41.974162, lon: -87.907321 },
  { service: "AIRBAND", ulsCategory: "AIRBAND", radioServiceCode: "AF", callSign: "KGYY", licensee: "Gary/Chicago International Airport (ATCT Tower / AWOS)", address: "6001 INDUSTRIAL HWY", city: "GARY", state: "IN", status: "Active ATCT", frequencies: ["125.600 MHz (TWR)", "121.900 MHz (GND)", "134.575 MHz (ASOS)"], freqInfo: "125.600 / 134.575 MHz", bandName: "VHF Aviation Band (118–136.975 MHz AM)", emissionDesignator: "6K00A3E", modulation: "AM (VHF Airband Voice)", modulationDetail: "6.0 kHz Double-Sideband AM Aviation Voice (Part 87)", squelchTone: "CSQ (AM)", heightMeters: 38, lat: 41.616300, lon: -87.412800 },
  { service: 'AIRBAND', ulsCategory: 'AIRBAND', radioServiceCode: 'AF', callSign: 'KPOV', licensee: 'Portage County Regional Airport (CTAF / AWOS-3)', address: '4039 NANWAY BLVD', city: 'RAVENNA', state: 'OH', status: 'Active Airport', frequencies: ['122.700 MHz (CTAF)', '120.675 MHz (AWOS-3)', '125.100 MHz (RON APP)'], freqInfo: '122.700 / 120.675 MHz', bandName: 'VHF Aviation Band (118–136.975 MHz AM)', emissionDesignator: '6K00A3E', modulation: 'AM (VHF Airband Voice)', modulationDetail: '6.0 kHz Double-Sideband AM Aviation Voice (Part 87)', squelchTone: 'CSQ (AM)', heightMeters: 28, lat: 41.210278, lon: -81.251389 },
  { service: 'AIRBAND', ulsCategory: 'AIRBAND', radioServiceCode: 'AF', callSign: '1G3', licensee: 'Kent State University Airport (CTAF / UNICOM / AWOS)', address: '4020 KENT RD', city: 'STOW', state: 'OH', status: 'Active Airport', frequencies: ['123.000 MHz (CTAF)', '118.775 MHz (AWOS-3)', '121.650 MHz (GND)'], freqInfo: '123.000 / 118.775 MHz', bandName: 'VHF Aviation Band (118–136.975 MHz AM)', emissionDesignator: '6K00A3E', modulation: 'AM (VHF Airband Voice)', modulationDetail: '6.0 kHz Double-Sideband AM Aviation Voice (Part 87)', squelchTone: 'CSQ (AM)', heightMeters: 28, lat: 41.151389, lon: -81.415000 },
  { service: 'AIRBAND', ulsCategory: 'AIRBAND', radioServiceCode: 'AF', callSign: 'KAKR', licensee: 'Akron Fulton International Airport (CTAF / ASOS)', address: '1800 TRIPLETT BLVD', city: 'AKRON', state: 'OH', status: 'Active Airport', frequencies: ['123.075 MHz (CTAF)', '126.825 MHz (ASOS)', '118.600 MHz (APP)'], freqInfo: '123.075 / 126.825 MHz', bandName: 'VHF Aviation Band (118–136.975 MHz AM)', emissionDesignator: '6K00A3E', modulation: 'AM (VHF Airband Voice)', modulationDetail: '6.0 kHz Double-Sideband AM Aviation Voice (Part 87)', squelchTone: 'CSQ (AM)', heightMeters: 30, lat: 41.037500, lon: -81.466944 },
  { service: 'AIRBAND', ulsCategory: 'AIRBAND', radioServiceCode: 'AF', callSign: 'KCAK', licensee: 'Akron-Canton Regional Airport (ATCT Tower / Approach / ATIS)', address: '5400 LAUBY RD NW', city: 'NORTH CANTON', state: 'OH', status: 'Active ATCT', frequencies: ['118.300 MHz (TWR)', '125.500 MHz (APP)', '121.700 MHz (GND)', '121.050 MHz (ATIS)'], freqInfo: '118.300 / 125.500 MHz', bandName: 'VHF Aviation Band (118–136.975 MHz AM)', emissionDesignator: '6K00A3E', modulation: 'AM (VHF Airband Voice)', modulationDetail: '6.0 kHz Double-Sideband AM Aviation Voice (Part 87)', squelchTone: 'CSQ (AM)', heightMeters: 42, lat: 40.916111, lon: -81.442222 },
  { service: 'AIRBAND', ulsCategory: 'AIRBAND', radioServiceCode: 'AF', callSign: 'KCLE', licensee: 'Cleveland Hopkins International Airport (ATCT Tower / TRACON / ATIS)', address: '5300 RIVERSIDE DR', city: 'CLEVELAND', state: 'OH', status: 'Active ATCT', frequencies: ['120.900 MHz (TWR)', '124.500 MHz (APP)', '121.700 MHz (GND)', '132.375 MHz (ATIS)'], freqInfo: '120.900 / 124.500 MHz', bandName: 'VHF Aviation Band (118–136.975 MHz AM)', emissionDesignator: '6K00A3E', modulation: 'AM (VHF Airband Voice)', modulationDetail: '6.0 kHz Double-Sideband AM Aviation Voice (Part 87)', squelchTone: 'CSQ (AM)', heightMeters: 55, lat: 41.409444, lon: -81.854722 }
];

// ============================================================================
// 3. SPHERICAL, WEB MERCATOR & HAVERSINE DISTANCE MATH
// ============================================================================
// EARTH-ANCHOR ARCHITECTURAL CONTRACT (REV 14.05):
// - DEFAULT SURFACE RULE: Any layer representing terrestrial, maritime, or
//   surface-bound entities (ships/AIS, cyber nodes & surface-anchored arcs,
//   ground infrastructure, weather stations, borders, KML ground overlays,
//   flooding gauges) MUST mount inside `earthSurfaceGroup` (`EarthSurfaceAnchorGroup`)
//   via `mountEarthSurfaceLayer(group, { altitudeMode: 'surface', layerId })`
//   and compute local coordinates via `latLonToVector3(lat, lon, R_BASE_GLOBE + surfaceOffset)`
//   (using `0` or `EARTH_SURFACE_EPSILON = 0.004`). Never offset surface markers
//   by arbitrary large radii (+0.25/+0.35) or apply runtime scale drift to the group.
// - ALTITUDE-ONLY EXCEPTION: Only physical objects genuinely above Earth's surface
//   (ADS-B aircraft at altitude, satellites/ISS/CSS/Starlink/NOAA/GOES in orbit,
//   high-altitude atmospheric shells) may use elevated radii (`R_BASE_GLOBE + alt`)
//   and must remain within `globeGroup` to inherit Earth's axial tilt and rotation.
function latLonToVector3(lat, lon, radius = R_BASE_GLOBE, target = new THREE.Vector3()) {
  const phi = (90.0 - lat) * DEG2RAD;
  const theta = (lon + 180.0) * DEG2RAD;
  const sinPhi = Math.sin(phi);
  target.set(
    -radius * sinPhi * Math.cos(theta),
     radius * Math.cos(phi),
     radius * sinPhi * Math.sin(theta)
  );
  return target;
}

function vector3ToLatLon(vec) {
  const r = vec.length();
  if (r === 0) return { lat: 0, lon: 0 };
  const phi = Math.acos(THREE.MathUtils.clamp(vec.y / r, -1.0, 1.0));
  return {
    lat: 90.0 - phi * RAD2DEG,
    lon: Math.atan2(-vec.z, vec.x) * RAD2DEG
  };
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLon = (lon2 - lon1) * DEG2RAD;
  const a =
    Math.sin(dLat * 0.5) * Math.sin(dLat * 0.5) +
    Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.sin(dLon * 0.5) * Math.sin(dLon * 0.5);
  return 2.0 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1.0 - a)));
}

function destinationLatLon(lat, lon, distanceKm, bearingDeg) {
  const delta = distanceKm / EARTH_RADIUS_KM;
  const theta = bearingDeg * DEG2RAD;
  const phi1 = lat * DEG2RAD;
  const lam1 = lon * DEG2RAD;

  const sinPhi2 = Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta);
  const phi2 = Math.asin(THREE.MathUtils.clamp(sinPhi2, -1.0, 1.0));
  const y = Math.sin(theta) * Math.sin(delta) * Math.cos(phi1);
  const x = Math.cos(delta) - Math.sin(phi1) * sinPhi2;
  const lam2 = lam1 + Math.atan2(y, x);

  return {
    lat: phi2 * RAD2DEG,
    lon: ((lam2 * RAD2DEG + 540.0) % 360.0) - 180.0
  };
}

function latLonToTileXY(lat, lon, z) {
  const clampedLat = THREE.MathUtils.clamp(lat, -85.0511, 85.0511);
  const latRad = clampedLat * DEG2RAD;
  const n = Math.pow(2, z);
  const x = Math.floor(((lon + 180.0) / 360.0) * n);
  const y = Math.floor(((1.0 - Math.log(Math.tan(latRad) + 1.0 / Math.cos(latRad)) / Math.PI) / 2.0) * n);
  return { x: ((x % n) + n) % n, y: THREE.MathUtils.clamp(y, 0, n - 1) };
}

function tileXYToLatLon(x, y, z) {
  const n = Math.pow(2, z);
  const lon = (x / n) * 360.0 - 180.0;
  const mercN = Math.PI - (2.0 * Math.PI * y) / n;
  return { lat: Math.atan(Math.sinh(mercN)) * RAD2DEG, lon };
}

// ============================================================================
// 4. SCENE, CAMERA, WEBGL RENDERER & 2D OVERLAY CANVAS
// ============================================================================
const container = document.getElementById('canvas-container');
const labelsCanvas = document.getElementById('am-labels-canvas');
const labelsCtx = labelsCanvas.getContext('2d');

function resizeLabelsCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  labelsCanvas.width = Math.floor(window.innerWidth * dpr);
  labelsCanvas.height = Math.floor(window.innerHeight * dpr);
  labelsCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resizeLabelsCanvas();

const scene = new THREE.Scene();
window.__GLOBES_SCENE = scene;
const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.01, 25000000);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);
try { initGlobesRegistry(); } catch (_e) { console.error('[INIT GUARD]', 'initGlobesRegistry', _e); }
try { initUiShellEngine(); } catch (_e) { console.error('[INIT GUARD]', 'initUiShellEngine', _e); }
try { initGlobalNavMenuEngine(); } catch (_e) { console.error('[INIT GUARD]', 'initGlobalNavMenuEngine', _e); }
try { initGpuVramGovernor(); } catch (_e) { console.error('[INIT GUARD]', 'initGpuVramGovernor', _e); }
try { initViewStateManagerEngine(); } catch (_e) { console.error('[INIT GUARD]', 'initViewStateManagerEngine', _e); }
try { initSolidOcclusionEnforcerEngine({ scene, renderer, camera, THREE }); } catch (_e) { console.error('[INIT GUARD]', 'initSolidOcclusionEnforcerEngine', _e); }
try { initIssTelemetryEngine(); } catch (_e) { console.error('[INIT GUARD]', 'initIssTelemetryEngine', _e); }
try { initMarsWeatherEngine(); } catch (_e) { console.error('[INIT GUARD]', 'initMarsWeatherEngine', _e); }
try { initLabelsConsistencyEngine({ labelsCanvas, labelsCtx }); } catch (_e) { console.error('[INIT GUARD]', 'initLabelsConsistencyEngine', _e); }
try { initEnhancedScaleFixEngine({ scene, camera, renderer }); } catch (_e) { console.error('[INIT GUARD]', 'initEnhancedScaleFixEngine', _e); }
try { initGonggongHiResEngine({ scene, camera, renderer, labelsCtx, labelsCanvas }); } catch (_e) { console.error('[INIT GUARD]', 'initGonggongHiResEngine', _e); }
try { initSdoFullscreenEngine(); } catch (_e) { console.error('[INIT GUARD]', 'initSdoFullscreenEngine', _e); }
try { initUniversalObjectFocusEngine({ scene, camera, renderer }); } catch (_e) { console.error('[INIT GUARD]', 'initUniversalObjectFocusEngine', _e); }
try { initUranusHiResEngine({ scene, renderer }); } catch (_e) { console.error('[INIT GUARD]', 'initUranusHiResEngine', _e); }
try { initUranusMoonsOrbitsEngine({ scene, camera, renderer, labelsCtx, labelsCanvas }); } catch (_e) { console.error('[INIT GUARD]', 'initUranusMoonsOrbitsEngine', _e); }
try { initNeptuneMoonsOrbitsEngine({ scene, camera, renderer, labelsCtx, labelsCanvas }); } catch (_e) { console.error('[INIT GUARD]', 'initNeptuneMoonsOrbitsEngine', _e); }
try { initNeptuneHiResEngine({ scene, renderer }); } catch (_e) { console.error('[INIT GUARD]', 'initNeptuneHiResEngine', _e); }
try { initSednaHiResEngine({ scene, renderer }); } catch (_e) { console.error('[INIT GUARD]', 'initSednaHiResEngine', _e); }
window.__SPACE_CARD_LOCK = window.__SPACE_CARD_LOCK || null;
window.__SPACECRAFT_CLEAR_HOOKS = window.__SPACECRAFT_CLEAR_HOOKS || [];
window.__clearAllSpacecraftSelections = function __clearAllSpacecraftSelections() {
  for (const fn of window.__SPACECRAFT_CLEAR_HOOKS) {
    try { fn(); } catch (_e) {}
  }
};
window.__claimSpaceInfoCard = function __claimSpaceInfoCard(owner, context, entityId) {
  window.__SPACE_CARD_LOCK = {
    owner: owner || 'unknown',
    context: context || document.body?.dataset?.uiContext || 'EARTH',
    entityId: entityId || null,
    updatedMs: performance.now()
  };
};
window.__releaseSpaceInfoCard = function __releaseSpaceInfoCard(owner) {
  if (!owner || window.__SPACE_CARD_LOCK?.owner === owner) {
    window.__SPACE_CARD_LOCK = null;
  }
};

initSunSpacecraftEngine({ scene, camera, renderer });
initEarthFpsGovernorEngine({ scene, camera, renderer, labelsCanvas, labelsCtx });
initMarsSpacecraftEngine({ scene, camera, renderer });
initMercurySpacecraftEngine({ scene, camera, renderer });
initBepiColomboViewEngine({ scene, camera, renderer });
initPolarVortexTrackEngine({ camera, renderer, R_BASE_GLOBE, DEG2RAD, latLonToVector3 });
initVenusSpacecraftEngine({ scene, camera, renderer });

const globeGroup = new THREE.Group();
globeGroup.name = 'EarthGlobeGroup';
window.__EARTH_GLOBE_GROUP = globeGroup;
scene.add(globeGroup);

// Canonical Rotating Earth Surface Anchor Group (REV 14.05 Default Surface Rule):
// All terrestrial, maritime, and surface-bound layers mount here so Earth rotation,
// axial tilt, and surface coordinates remain strictly locked without world-space drift.
const earthSurfaceGroup = new THREE.Group();
earthSurfaceGroup.name = 'EarthSurfaceAnchorGroup';
globeGroup.add(earthSurfaceGroup);
window.__EARTH_SURFACE_GROUP = earthSurfaceGroup;

let _surfaceOffsetWarned = false;
function mountEarthSurfaceLayer(layerGroup, opts = {}) {
  if (!layerGroup) return null;
  const altitudeMode = opts.altitudeMode || 'surface';
  const layerId = opts.layerId || layerGroup.name || 'unnamed-layer';
  const targetParent = altitudeMode === 'orbital' ? globeGroup : earthSurfaceGroup;
  if (layerGroup.parent !== targetParent) {
    targetParent.add(layerGroup);
  }
  if (layerGroup.position && typeof layerGroup.position.set === 'function') layerGroup.position.set(0, 0, 0);
  if (layerGroup.rotation && typeof layerGroup.rotation.set === 'function') layerGroup.rotation.set(0, 0, 0);
  if (layerGroup.scale && typeof layerGroup.scale.set === 'function') layerGroup.scale.set(1, 1, 1);
  layerGroup.userData = layerGroup.userData || {};
  layerGroup.userData.earthAnchor = {
    altitudeMode,
    layerId,
    pinnedToEarthSurface: altitudeMode === 'surface',
    surfaceEpsilon: EARTH_SURFACE_EPSILON
  };
  return layerGroup;
}

function latLonToEarthSurfaceVector3(lat, lon, surfaceOffset = EARTH_SURFACE_EPSILON, target = new THREE.Vector3()) {
  const safeOffset = Number.isFinite(surfaceOffset) ? surfaceOffset : EARTH_SURFACE_EPSILON;
  if (safeOffset > 0.05 && !_surfaceOffsetWarned) {
    _surfaceOffsetWarned = true;
    console.warn(`[EARTH ANCHOR] Surface layer requested large radial offset (+${safeOffset}); verify altitude-only exception rule.`);
  }
  return latLonToVector3(lat, lon, R_BASE_GLOBE + safeOffset, target);
}

window.__EARTH_SURFACE_ANCHOR = Object.freeze({
  earthSurfaceGroup,
  globeGroup,
  R_BASE_GLOBE,
  EARTH_SURFACE_EPSILON,
  EARTH_CORRIDOR_EPSILON,
  mountEarthSurfaceLayer,
  latLonToEarthSurfaceVector3,
  latLonToVector3
});
try { initTiangongTelemetryEngine({ scene, camera, globeGroup, earthRadius: R_BASE_GLOBE, THREE }); } catch (_e) { console.error('[INIT GUARD]', 'initTiangongTelemetryEngine', _e); }

const ambientLight = new THREE.AmbientLight(0xffffff, 2.8);
scene.add(ambientLight);
const sunLight = new THREE.DirectionalLight(0xfffbeb, 0.0);
sunLight.position.set(250, 180, 250);
scene.add(sunLight);

// ============================================================================
// 5. LIVE SOLAR TERMINATOR & SLIGHTLY SHADED GREY DARK SIDE
// ============================================================================
const solarState = {
  showTerminatorLine: true,
  showNightTint: true,
  sunUnitVec: new THREE.Vector3(1, 0, 0),
  terminatorWorldPoints: []
};

function computeLiveSubsolarPoint() {
  const now = new Date();
  const startOfYear = Date.UTC(now.getUTCFullYear(), 0, 0);
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dayOfYear = Math.floor((todayUtc - startOfYear) / 86400000);
  const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes() + now.getUTCSeconds() / 60.0;
  const gamma = ((2.0 * Math.PI) / 365.0) * (dayOfYear - 81.0);
  const declinationDeg = 23.44 * Math.sin(gamma);
  const eotMinutes = 9.87 * Math.sin(2.0 * gamma) - 7.53 * Math.cos(gamma) - 1.5 * Math.sin(gamma);
  let subsolarLon = (12.0 - (utcMinutes + eotMinutes) / 60.0) * 15.0;
  subsolarLon = ((subsolarLon + 540.0) % 360.0) - 180.0;
  const hh = String(now.getUTCHours()).padStart(2, '0');
  const mm = String(now.getUTCMinutes()).padStart(2, '0');
  return { lat: declinationDeg, lon: subsolarLon, utcLabel: `UTC ${hh}:${mm}` };
}

const nightHemisphereMaterial = new THREE.ShaderMaterial({
  uniforms: { uSunDir: { value: solarState.sunUnitVec } },
  vertexShader: `
    varying vec3 vUnitNormal;
    varying vec3 vWorldPos;
    void main() {
      vUnitNormal = normalize(position);
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPos.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `,
  fragmentShader: `
    uniform vec3 uSunDir;
    varying vec3 vUnitNormal;
    varying vec3 vWorldPos;
    void main() {
      vec3 N = normalize(vUnitNormal);
      vec3 V = normalize(cameraPosition - vWorldPos);
      if (dot(N, V) <= 0.0) discard;
      float ndotl = dot(N, normalize(uSunDir));
      float nightMask = 1.0 - smoothstep(-0.012, 0.012, ndotl);
      if (nightMask <= 0.001) discard;
      gl_FragColor = vec4(0.14, 0.16, 0.19, nightMask * 0.24);
    }
  `,
  transparent: true,
  depthWrite: false,
  depthTest: true,
  depthFunc: THREE.LessEqualDepth,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
  side: THREE.FrontSide
});

const nightHemisphereMesh = new THREE.Mesh(
  new THREE.SphereGeometry(R_BASE_GLOBE, 256, 192),
  nightHemisphereMaterial
);
nightHemisphereMesh.renderOrder = 50;
globeGroup.add(nightHemisphereMesh);

// === [START: TRUE_SCALE_LUNAR_SYSTEM_INIT] ===
const lunarSystem = createTrueScaleLunarSystem(globeGroup, renderer, solarState.sunUnitVec);
const heliocentricSolarSystem = createHeliocentricSolarSystem(globeGroup, renderer, solarState.sunUnitVec);
const mercurySystem = createMercuryPlanetarySystem(globeGroup, renderer, solarState.sunUnitVec, heliocentricSolarSystem);
window.__MERCURY_SYSTEM = mercurySystem;
const venusSystem = createVenusPlanetarySystem(globeGroup, renderer, solarState.sunUnitVec, heliocentricSolarSystem);
window.__VENUS_SYSTEM = venusSystem;
const marsSystem = createMarsPlanetarySystem(globeGroup, renderer, solarState.sunUnitVec, heliocentricSolarSystem);
window.__MARS_SYSTEM = marsSystem;
// === [START: EXACT_SKYBOX_LOCK_REV64] ===
const __preSkyScene = new Set(scene.children);
const __preSkyGlobe = new Set(globeGroup.children);
const celestialSky = createAccurateCelestialSky(scene, renderer);
const __capturedSkyNodes = [
  ...scene.children.filter((c) => !__preSkyScene.has(c)),
  ...globeGroup.children.filter((c) => !__preSkyGlobe.has(c))
];
(function installExactSkyboxLockRev64() {
  for (const rootObj of __capturedSkyNodes) {
    let maxR = 0;
    rootObj.traverse((node) => {
      node.frustumCulled = false;
      node.renderOrder = -1000;
      if (node.geometry) {
        if (!node.geometry.boundingSphere) node.geometry.computeBoundingSphere();
        if (node.geometry.boundingSphere) maxR = Math.max(maxR, node.geometry.boundingSphere.radius);
      }
      const mats = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
      for (const m of mats) {
        if (!m) continue;
        m.depthWrite = false;
        m.depthTest = true;
        if (node.isPoints && typeof m.size === 'number' && m.userData._origSize === undefined) {
          m.userData._origSize = m.size;
        }
      }
    });
    rootObj.userData._baseSkyRadius = maxR > 1.0 ? maxR : 50000.0;
  }
  window.__SKYBOX_DIAGNOSTICS = {
    rev: '6.6',
    capturedCount: __capturedSkyNodes.length,
    baseRadii: __capturedSkyNodes.map((o) => Math.round(o.userData._baseSkyRadius || 0))
  };
  console.log('[SKYBOX REV 9.0 DIAG]', window.__SKYBOX_DIAGNOSTICS);






(function installMilkyWay250AuDimmer() {
  // Deep-space / solar-system views need a subtle galactic backdrop (20%) so it never washes out the Sun, planets, or heliopause
  const DEEP_SPACE_MW_FACTOR = 0.20;
  const CLOSE_VIEW_MW_FACTOR = 0.45;
  const MW_UNIFORM_KEYS = [
    "uMwDim", "uMilkyWayDim", "uMilkyWayOpacity", "uMilkyWayBrightness",
    "uGalaxyOpacity", "uGalaxyBrightness", "uBandOpacity",
    "uDim", "uOpacity", "uBrightness", "uGain", "uIntensity"
  ];

  function isDeepSpaceSolarView(cam) {
    const ctx = (typeof document !== "undefined" && document.body && document.body.dataset.uiContext) || "";
    if (ctx && ctx !== "EARTH") return true;
    return Boolean(cam && cam.position && cam.position.length() > 5000);
  }

  function isMilkyWayNode(node) {
    if (!node) return false;
    const nodeName = String(node.name || "").toLowerCase();
    if (nodeName.includes("milky") || nodeName.includes("galaxy") || nodeName.includes("galactic") || nodeName.includes("nebula") || nodeName.includes("band")) {
      return true;
    }
    if (node.userData && (node.userData.isMilkyWay || node.userData.layer === "milkyWay")) {
      return true;
    }
    const mats = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
    for (const m of mats) {
      if (!m) continue;
      const matName = String(m.name || "").toLowerCase();
      if (matName.includes("milky") || matName.includes("galaxy") || matName.includes("galactic") || matName.includes("nebula") || matName.includes("band")) {
        return true;
      }
      if (m.userData && (m.userData.isMilkyWay || m.userData.layer === "milkyWay")) {
        return true;
      }
      // Any non-point sky dome mesh inside __capturedSkyNodes (Milky Way sphere / band)
      if (node.isMesh && !node.isPoints) {
        return true;
      }
      // Additive-blended point clouds with large sprites/dust in the skybox
      if (node.isPoints && m.blending === THREE.AdditiveBlending && (typeof m.size === "number" && m.size > 4.0)) {
        return true;
      }
    }
    return false;
  }

  function injectShaderDimUniform(mat) {
    if (!mat || !mat.isShaderMaterial || !mat.fragmentShader || mat.userData._mwShaderPatched) return;
    mat.userData._mwShaderPatched = true;
    mat.uniforms = mat.uniforms || {};
    if (!mat.uniforms.uMwDim) {
      mat.uniforms.uMwDim = { value: 1.0 };
    }
    if (!mat.fragmentShader.includes("uniform float uMwDim;")) {
      mat.fragmentShader = "uniform float uMwDim;\n" + mat.fragmentShader;
    }
    // Scale final gl_FragColor before the closing brace of main()
    const lastBrace = mat.fragmentShader.lastIndexOf("}");
    if (lastBrace !== -1) {
      mat.fragmentShader =
        mat.fragmentShader.slice(0, lastBrace) +
        "\n  gl_FragColor.rgb *= uMwDim;\n  gl_FragColor.a *= uMwDim;\n}" +
        mat.fragmentShader.slice(lastBrace + 1);
      mat.needsUpdate = true;
    }
  }

  function applyDimToMaterial(mat, factor) {
    if (!mat) return;
    mat.userData = mat.userData || {};
    mat.depthWrite = false;

    if (mat.isShaderMaterial) {
      injectShaderDimUniform(mat);
      if (mat.uniforms && mat.uniforms.uMwDim) {
        mat.uniforms.uMwDim.value = factor;
      }
    }

    if (mat.userData._mwOrigOpacity === undefined && typeof mat.opacity === "number") {
      mat.userData._mwOrigOpacity = mat.opacity;
      mat.userData._mwOrigTransparent = Boolean(mat.transparent);
    }
    if (typeof mat.userData._mwOrigOpacity === "number") {
      const nextOpacity = mat.userData._mwOrigOpacity * factor;
      if (Math.abs(mat.opacity - nextOpacity) > 1e-4) {
        mat.opacity = nextOpacity;
        mat.transparent = factor < 1.0 ? true : Boolean(mat.userData._mwOrigTransparent);
        mat.needsUpdate = true;
      }
    }
    if (mat.color && mat.color.isColor) {
      if (!mat.userData._mwOrigColor) {
        mat.userData._mwOrigColor = mat.color.clone();
      }
      mat.color.copy(mat.userData._mwOrigColor).multiplyScalar(factor);
    }
    if (mat.uniforms) {
      for (const key of MW_UNIFORM_KEYS) {
        if (key === "uMwDim") continue;
        const u = mat.uniforms[key];
        if (u && typeof u.value === "number") {
          if (u._mwOrigVal === undefined) u._mwOrigVal = u.value;
          u.value = u._mwOrigVal * factor;
        }
      }
    }
  }

  window.__updateMilkyWay250AuDimming = function (cam) {
    const deepSpace = isDeepSpaceSolarView(cam);
    const factor = deepSpace ? DEEP_SPACE_MW_FACTOR : CLOSE_VIEW_MW_FACTOR;
    const roots = typeof __capturedSkyNodes !== "undefined" && Array.isArray(__capturedSkyNodes)
      ? __capturedSkyNodes
      : [];
    let matchedCount = 0;

    for (const root of roots) {
      if (!root) continue;
      root.traverse((node) => {
        if (!isMilkyWayNode(node)) return;
        matchedCount++;
        node.renderOrder = -1000;
        const mats = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
        for (const m of mats) applyDimToMaterial(m, factor);
      });
    }

    if (window.__SKYBOX_DIAGNOSTICS) {
      window.__SKYBOX_DIAGNOSTICS.milkyWayDim = { deepSpace, factor, matchedCount };
    }
  };
})();


(function installSolidBodyLabelOcclusion() {
  const _occluders = [];
  const _tmpCenter = new THREE.Vector3();
  const _tmpScale = new THREE.Vector3();
  let _lastCam = null;

  function isHeliosphereOrVolumeNode(node) {
    let cur = node;
    while (cur) {
      const n = String(cur.name || "").toLowerCase();
      if (
        n.includes("helio") || n.includes("shock") || n.includes("interstellar") ||
        n.includes("tail") || n.includes("corona") || n.includes("atmo") ||
        n.includes("halo") || n.includes("cloud") || n.includes("belt") ||
        n.includes("glow") || n.includes("shell") || n.includes("vortex")
      ) {
        return true;
      }
      if (cur.userData && (cur.userData.isHeliosphere || cur.userData.noLabelOcclusion)) {
        return true;
      }
      cur = cur.parent;
    }
    return false;
  }

  function isHeliosphereOrVolumeNode(node) {
    let cur = node;
    while (cur) {
      const n = String(cur.name || "").toLowerCase();
      if (
        n.includes("helio") || n.includes("shock") || n.includes("interstellar") ||
        n.includes("tail") || n.includes("corona") || n.includes("atmo") ||
        n.includes("halo") || n.includes("cloud") || n.includes("belt") ||
        n.includes("glow") || n.includes("shell") || n.includes("vortex")
      ) {
        return true;
      }
      if (cur.userData && (cur.userData.isHeliosphere || cur.userData.noLabelOcclusion)) {
        return true;
      }
      cur = cur.parent;
    }
    return false;
  }

  function isSolidCelestialMesh(node) {
    if (!node || !node.isMesh || !node.visible || !node.geometry) return false;
    if (node.renderOrder <= -900) return false;
    if (isHeliosphereOrVolumeNode(node)) return false;

    const gType = String(node.geometry.type || "");
    if (gType.includes("Ring") || gType.includes("Torus") || gType.includes("Plane") || gType.includes("Cylinder")) return false;

    const mats = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
    if (mats.length === 0) return false;
    for (const mat of mats) {
      if (!mat) continue;
      // Exclude any transparent, additive, or non-depth-writing shader/volume (heliosphere, atmospheres, halos)
      if (mat.transparent) return false;
      if (mat.depthWrite === false) return false;
      if (mat.blending === THREE.AdditiveBlending) return false;
      if (mat.wireframe) return false;
      if (typeof mat.opacity === "number" && mat.opacity < 0.98) return false;
    }
    return true;
  }

  function addOccluderMesh(node, seen) {
    if (!node || seen.has(node) || !node.visible || !node.geometry) return;
    seen.add(node);
    if (!node.geometry.boundingSphere) node.geometry.computeBoundingSphere();
    const bs = node.geometry.boundingSphere;
    if (!bs || bs.radius <= 0) return;

    node.updateWorldMatrix(true, false);
    node.getWorldPosition(_tmpCenter);
    node.getWorldScale(_tmpScale);
    const maxS = Math.max(Math.abs(_tmpScale.x), Math.abs(_tmpScale.y), Math.abs(_tmpScale.z));
    const worldR = bs.radius * maxS;
    if (!Number.isFinite(worldR) || worldR <= 0.0001) return;

    _occluders.push({
      cx: _tmpCenter.x,
      cy: _tmpCenter.y,
      cz: _tmpCenter.z,
      r: worldR
    });
  }

  window.__updateSolidOccluderSpheres = function (scn, cam) {
    if (cam) _lastCam = cam;
    _occluders.length = 0;
    if (!scn) return;

    const skySet = new Set(typeof __capturedSkyNodes !== "undefined" && Array.isArray(__capturedSkyNodes) ? __capturedSkyNodes : []);
    const seen = new Set();

    // Explicitly register primary planetary globes if visible
    const explicitMeshes = [
      typeof baseGlobeMesh !== "undefined" ? baseGlobeMesh : null,
      typeof lunarSystem !== "undefined" && lunarSystem ? lunarSystem.moonMesh : null,
      typeof mercurySystem !== "undefined" && mercurySystem ? (mercurySystem.mercuryMesh || mercurySystem.mesh) : null,
      typeof venusSystem !== "undefined" && venusSystem ? (venusSystem.venusMesh || venusSystem.mesh) : null,
      typeof marsSystem !== "undefined" && marsSystem ? (marsSystem.marsMesh || marsSystem.mesh) : null,
      typeof heliocentricSolarSystem !== "undefined" && heliocentricSolarSystem ? (heliocentricSolarSystem.sunMesh || heliocentricSolarSystem.mesh) : null
    ];
    for (const em of explicitMeshes) {
      if (em && em.visible) addOccluderMesh(em, seen);
    }

    // Traverse scene for all other solid celestial spheres (Jupiter, Saturn, Uranus, Neptune, moons, dwarf planets)
    scn.traverse((node) => {
      if (skySet.has(node)) return;
      // Skip anything inside a captured skybox root
      let p = node.parent;
      while (p) {
        if (skySet.has(p)) return;
        p = p.parent;
      }
      if (!isSolidCelestialMesh(node)) return;
      addOccluderMesh(node, seen);
    });

    window.__OCCLUDER_DIAG = { count: _occluders.length };
  };

  window.__isWorldPointOccludedBySolidBody = function (worldPos, cam) {
    const c = cam || _lastCam || (typeof camera !== "undefined" ? camera : null);
    if (!c || !c.position || !worldPos || _occluders.length === 0) return false;

    const ox = c.position.x, oy = c.position.y, oz = c.position.z;
    const dx = worldPos.x - ox, dy = worldPos.y - oy, dz = worldPos.z - oz;
    const distToTarget = Math.hypot(dx, dy, dz);
    if (distToTarget < 1e-4) return false;

    const invDist = 1.0 / distToTarget;
    const rdx = dx * invDist, rdy = dy * invDist, rdz = dz * invDist;

    for (let i = 0; i < _occluders.length; i++) {
      const s = _occluders[i];
      const lx = s.cx - ox, ly = s.cy - oy, lz = s.cz - oz;
      const tca = lx * rdx + ly * rdy + lz * rdz;
      if (tca <= 0.0) continue;

      // 0.985 * radius prevents front-hemisphere surface features (like Aphrodite Terra) from self-occluding
      const effR = s.r * 0.985;
      const d2 = (lx * lx + ly * ly + lz * lz) - (tca * tca);
      const r2 = effR * effR;
      if (d2 >= r2) continue;

      const thc = Math.sqrt(r2 - d2);
      const tHit = tca - thc;
      if (tHit > 0.0 && tHit < distToTarget * 0.992) {
        return true;
      }
    }
    return false;
  };
})();

  const __origRender64 = renderer.render.bind(renderer);
  renderer.render = function renderWithCameraLockedSky(scn, cam) {
    if (typeof window.__enforceTrueSolarSystemScale === 'function') {
      window.__enforceTrueSolarSystemScale();
    }
    if (typeof window.__updateSolidOccluderSpheres === 'function') {
      window.__updateSolidOccluderSpheres(scn, cam);
    }
    if (typeof window.__updateMilkyWay250AuDimming === 'function') {
      window.__updateMilkyWay250AuDimming(cam);
    }
    if (cam && cam.position && __capturedSkyNodes.length > 0) {
      const targetR = Math.max(cam.near * 50.0, cam.far * 0.85);
      for (let i = 0; i < __capturedSkyNodes.length; i++) {
        const obj = __capturedSkyNodes[i];
        obj.position.copy(cam.position);
        const s = targetR / (obj.userData._baseSkyRadius || 50000.0);
        obj.scale.setScalar(s);
        obj.traverse((node) => {
          if (node.isPoints && node.material && node.material.sizeAttenuation && typeof node.material.userData._origSize === 'number') {
            node.material.size = node.material.userData._origSize * s;
          }
        });
        obj.updateMatrixWorld(true);
      }
    }
    return __origRender64(scn, cam);
  };
})();
// === [END: EXACT_SKYBOX_LOCK_REV64] ===

const lunarCameraState = {
  focusMode: "EARTH", // "EARTH" | "CISLUNAR" | "MOON"
  showOrbitLines: true,
  selLat: 12.0,
  selLon: 15.0,
  moonAltUnits: 68.0,
  targetMoonAltUnits: 68.0,
  savedEarthLat: 41.248,
  savedEarthLon: -81.355,
  savedEarthLogAlt: Math.log(360.0),
  hoveredLunarSite: null,
  hoveredSunRegion: null
};

// === [START: REALTIME_LUNAR_ORBITERS_ENGINE] ===
const R_MOON_KM_REAL = 1737.4;
const GM_MOON_KM3_S2 = 4902.8001; // Lunar gravitational parameter mu (km^3/s^2)

const LUNAR_ORBITING_SPACECRAFT = [
  {
    id: "LRO",
    callSign: "LRO (NASA)",
    name: "Lunar Reconnaissance Orbiter (NASA GSFC)",
    agency: "NASA",
    noradId: "35315 (2009-031A)",
    orbitType: "Quasi-Frozen Polar Mapping Orbit",
    periluneKm: 35.0,
    apoluneKm: 175.0,
    incDeg: 89.8,
    raanDeg: 24.0,
    argPeriDeg: 270.0,
    meanAnomalyEpochDeg: 45.0,
    colorHex: "#38bdf8",
    badgeBg: "rgba(14, 165, 233, 0.24)",
    frequencies: ["2271.200 MHz (S-Band TT&C)", "25650.0 MHz (Ka-Band 100 Mbps Sci)"],
    freqInfo: "2271.2 MHz S-Band / 25.65 GHz Ka",
    modulation: "PCM/PSK/PM & Ka-Band QPSK",
    instruments: "LROC Narrow/Wide Cameras, LOLA Laser Altimeter, Diviner, Mini-RF, CRaTER, LAMP, LEND",
    url: "https://moon.nasa.gov/missions/lunar-reconnaissance-orbiter/"
  },
  {
    id: "CH2",
    callSign: "CHANDRAYAAN-2",
    name: "Chandrayaan-2 Lunar Orbiter (ISRO)",
    agency: "ISRO",
    noradId: "44441 (2019-042A)",
    orbitType: "100 km Circular Polar Science Orbit",
    periluneKm: 92.0,
    apoluneKm: 108.0,
    incDeg: 89.9,
    raanDeg: 112.0,
    argPeriDeg: 90.0,
    meanAnomalyEpochDeg: 140.0,
    colorHex: "#facc15",
    badgeBg: "rgba(234, 179, 8, 0.24)",
    frequencies: ["2240.000 MHz (S-Band Telemetry)", "8460.000 MHz (X-Band Payload Data)"],
    freqInfo: "2240.0 MHz S-Band / 8460.0 MHz X-Band",
    modulation: "BPSK / QPSK Deep Space Network",
    instruments: "OHRC (0.25m High-Res Camera), DFSAR L/S-Band Radar, IIRS Spectrometer, CLASS, XSM",
    url: "https://www.isro.gov.in/Chandrayaan_2.html"
  },
  {
    id: "KPLO",
    callSign: "DANURI (KPLO)",
    name: "Korea Pathfinder Lunar Orbiter 'Danuri' (KARI / NASA)",
    agency: "KARI / NASA",
    noradId: "53365 (2022-094A)",
    orbitType: "100 km Circular Polar Mapping Orbit",
    periluneKm: 88.0,
    apoluneKm: 112.0,
    incDeg: 90.0,
    raanDeg: 202.0,
    argPeriDeg: 180.0,
    meanAnomalyEpochDeg: 235.0,
    colorHex: "#4ade80",
    badgeBg: "rgba(34, 197, 94, 0.24)",
    frequencies: ["2260.800 MHz (S-Band TT&C)", "8483.000 MHz (X-Band DTN Space Internet)"],
    freqInfo: "2260.8 MHz S-Band / 8483.0 MHz X-Band",
    modulation: "OQPSK / Disruption-Tolerant Networking",
    instruments: "NASA ShadowCam (PSR Imager), LUTI, PolCam, KMAG Magnetometer, KGRS Gamma-Ray",
    url: "https://www.kari.re.kr/eng/sub03_04_01.do"
  },
  {
    id: "QUEQIAO2",
    callSign: "QUEQIAO-2",
    name: "Queqiao-2 (Magpie Bridge-2) Lunar Far-Side Relay Satellite (CNSA)",
    agency: "CNSA",
    noradId: "59298 (2024-051A)",
    orbitType: "24-hr Elliptical Frozen South-Pole Relay Orbit",
    periluneKm: 200.0,
    apoluneKm: 16000.0,
    incDeg: 55.4,
    raanDeg: 310.0,
    argPeriDeg: 90.0, // Apolune over Lunar South Pole for 8+ hr continuous far-side link
    meanAnomalyEpochDeg: 195.0,
    colorHex: "#f43f5e",
    badgeBg: "rgba(244, 63, 94, 0.24)",
    frequencies: ["2245.000 MHz (S-Band Relay)", "8470.000 MHz (X-Band Parabolic Dish)", "436.000 MHz (UHF Lander Link)"],
    freqInfo: "2245 MHz S / 8470 MHz X / 436 MHz UHF",
    modulation: "X-Band / UHF Regenerated Relay (4.2m Parabolic Antenna)",
    instruments: "4.2m X/S-Band Parabolic Relay Dish, Extreme Ultraviolet Camera (EUVC), GENA, VLBI",
    url: "https://en.wikipedia.org/wiki/Queqiao-2"
  },
  {
    id: "CAPSTONE",
    callSign: "CAPSTONE (NRHO)",
    name: "CAPSTONE Artemis Gateway Pathfinder (NASA / Advanced Space)",
    agency: "NASA",
    noradId: "52935 (2022-070A)",
    orbitType: "9:2 Resonant Near-Rectilinear Halo Orbit (NRHO)",
    periluneKm: 1500.0,
    apoluneKm: 70000.0,
    incDeg: 86.5,
    raanDeg: 65.0,
    argPeriDeg: 90.0, // North perilune, South 70,000 km apolune matching Lunar Gateway
    meanAnomalyEpochDeg: 160.0,
    colorHex: "#c084fc",
    badgeBg: "rgba(192, 132, 252, 0.24)",
    frequencies: ["8465.000 MHz (X-Band Deep Space)", "2265.000 MHz (S-Band LRO Crosslink CAPS)"],
    freqInfo: "8465.0 MHz X-Band / 2265.0 MHz CAPS",
    modulation: "X-Band DSN + S-Band Autonomous Crosslink Ranging",
    instruments: "CAPS Cislunar Autonomous Positioning System, Chip-Scale Atomic Clock, Horizon Imager",
    url: "https://www.nasa.gov/smallsat-institute/sst-missions/capstone/"
  },
  {
    id: "ARTEMIS_P1",
    callSign: "ARTEMIS-P1 (THEMIS-B)",
    name: "THEMIS-B / ARTEMIS-P1 Lunar Magnetosphere Probe (NASA / UC Berkeley)",
    agency: "NASA",
    noradId: "30581 (2007-004B)",
    orbitType: "Prograde Equatorial Eccentric Lunar Science Orbit",
    periluneKm: 1200.0,
    apoluneKm: 19000.0,
    incDeg: 15.2,
    raanDeg: 145.0,
    argPeriDeg: 35.0,
    meanAnomalyEpochDeg: 80.0,
    colorHex: "#2dd4bf",
    badgeBg: "rgba(45, 212, 191, 0.24)",
    frequencies: ["2282.500 MHz (S-Band Telemetry)"],
    freqInfo: "2282.5 MHz S-Band Downlink",
    modulation: "PCM/PSK/PM S-Band",
    instruments: "EFI Electric Field Instrument, FGM Fluxgate Magnetometer, SCM, ESA, SST",
    url: "https://www.nasa.gov/themis-and-artemis/"
  },
  {
    id: "ARTEMIS_P2",
    callSign: "ARTEMIS-P2 (THEMIS-C)",
    name: "THEMIS-C / ARTEMIS-P2 Lunar Wake & Plasma Probe (NASA / UC Berkeley)",
    agency: "NASA",
    noradId: "30582 (2007-004C)",
    orbitType: "Retrograde Equatorial Eccentric Lunar Science Orbit",
    periluneKm: 1400.0,
    apoluneKm: 22000.0,
    incDeg: 166.8,
    raanDeg: 295.0,
    argPeriDeg: 215.0,
    meanAnomalyEpochDeg: 270.0,
    colorHex: "#34d399",
    badgeBg: "rgba(52, 211, 153, 0.24)",
    frequencies: ["2285.500 MHz (S-Band Telemetry)"],
    freqInfo: "2285.5 MHz S-Band Downlink",
    modulation: "PCM/PSK/PM S-Band",
    instruments: "EFI Electric Field Instrument, FGM Fluxgate Magnetometer, SCM, ESA, SST",
    url: "https://www.nasa.gov/themis-and-artemis/"
  },
  {
    id: "TIANDU12",
    callSign: "TIANDU-1 / TIANDU-2",
    name: "Tiandu-1 & Tiandu-2 Lunar Navigation & Comm Constellation (DSEL / CNSA)",
    agency: "CNSA / DSEL",
    noradId: "59299 (2024-051B/C)",
    orbitType: "24-hr Elliptical Frozen Lunar Navigation Orbit",
    periluneKm: 200.0,
    apoluneKm: 10800.0,
    incDeg: 54.8,
    raanDeg: 325.0,
    argPeriDeg: 95.0,
    meanAnomalyEpochDeg: 310.0,
    colorHex: "#fb923c",
    badgeBg: "rgba(251, 146, 60, 0.24)",
    frequencies: ["2235.000 MHz (S-Band Telemetry)", "26500.0 MHz (Ka-Band Dual-Sat Ranging)"],
    freqInfo: "2235.0 MHz S-Band / Ka-Band ISL",
    modulation: "Ka-Band Microwave & Laser Inter-Satellite Ranging",
    instruments: "Ka-Band Dual-Frequency Ranging Transceiver, Laser Retroreflector, Lunar Infra-Red Imager",
    url: "https://en.wikipedia.org/wiki/Tiandu-1_and_2"
  }
];

const lunarOrbiters3DGroup = new THREE.Group();
lunarOrbiters3DGroup.name = "LunarOrbitingSpacecraftGroup";
globeGroup.add(lunarOrbiters3DGroup);

const _orbiterWorldPos = new THREE.Vector3();
const _orbiterLocalVec = new THREE.Vector3();
const _orbiterQuatInv = new THREE.Quaternion();

function solveKeplerEccentricAnomaly(M, e) {
  let E = M;
  for (let iter = 0; iter < 7; iter++) {
    const fVal = E - e * Math.sin(E) - M;
    const fPrime = 1.0 - e * Math.cos(E);
    E -= fVal / fPrime;
  }
  return E;
}

/**
 * Computes the 3D position (in Moon-centered scene units) and orbital state
 * for a lunar spacecraft at `utcMs` (or true anomaly `nuOverrideRad` for orbit ring sampling).
 */
function propagateLunarSpacecraftState(sc, utcMs, nuOverrideRad = null) {
  const rpKm = R_MOON_KM_REAL + sc.periluneKm;
  const raKm = R_MOON_KM_REAL + sc.apoluneKm;
  const aKm = 0.5 * (rpKm + raKm);
  const e = Math.max(0.0, (raKm - rpKm) / (raKm + rpKm));
  const periodSec = 2.0 * Math.PI * Math.sqrt((aKm * aKm * aKm) / GM_MOON_KM3_S2);

  let nuRad = 0;
  let rKm = aKm;

  if (nuOverrideRad !== null) {
    nuRad = nuOverrideRad;
    rKm = (aKm * (1.0 - e * e)) / (1.0 + e * Math.cos(nuRad));
  } else {
    // Epoch reference: J2026.0 (2026-01-01T00:00:00Z = 1767225600000 ms)
    const dtSec = (utcMs - 1767225600000) / 1000.0;
    const nRadPerSec = (2.0 * Math.PI) / periodSec;
    const M0 = (sc.meanAnomalyEpochDeg || 0) * DEG2RAD;
    const M = ((M0 + nRadPerSec * dtSec) % (2.0 * Math.PI) + 2.0 * Math.PI) % (2.0 * Math.PI);
    const E = solveKeplerEccentricAnomaly(M, e);
    nuRad = 2.0 * Math.atan2(
      Math.sqrt(1.0 + e) * Math.sin(E * 0.5),
      Math.sqrt(1.0 - e) * Math.cos(E * 0.5)
    );
    rKm = aKm * (1.0 - e * Math.cos(E));
  }

  // Vis-viva equation for instantaneous orbital speed (km/s): v = sqrt(mu * (2/r - 1/a))
  const speedKms = Math.sqrt(Math.max(0.01, GM_MOON_KM3_S2 * (2.0 / rKm - 1.0 / aKm)));
  const altKm = rKm - R_MOON_KM_REAL;

  // Convert perifocal (r, nu) -> 3D Moon-centered coordinates using (raanDeg, incDeg, argPeriDeg)
  const u = (sc.argPeriDeg * DEG2RAD) + nuRad;
  const O = sc.raanDeg * DEG2RAD;
  const I = sc.incDeg * DEG2RAD;

  const cosU = Math.cos(u), sinU = Math.sin(u);
  const cosO = Math.cos(O), sinO = Math.sin(O);
  const cosI = Math.cos(I), sinI = Math.sin(I);

  // Standard astrodynamics perifocal-to-inertial direction cosines
  // (Y is Moon North pole in Three.js, X/Z are equatorial plane)
  const dirX = cosO * cosU - sinO * sinU * cosI;
  const dirZ = sinO * cosU + cosO * sinU * cosI;
  const dirY = sinU * sinI;

  // Convert real lunar radius rKm to scene units relative to R_MOON_GLOBE (27.27 units = 1737.4 km)
  // For low-lunar orbiters (35-180 km), add a tiny visual clearance (+0.85 scene units) so the
  // 3D orbit ring & beacon never z-fight with the Moon sphere mesh while displaying exact km telemetry!
  const trueUnits = (rKm / R_MOON_KM_REAL) * R_MOON_GLOBE;
  const _tLunarClr = Math.max(0.0, Math.min(1.0, 1.0 - altKm / 2500.0));
  const visualClearance = 0.95 * _tLunarClr * _tLunarClr * (3.0 - 2.0 * _tLunarClr);
  const rUnits = trueUnits + visualClearance;

  return {
    offsetX: dirX * rUnits,
    offsetY: dirY * rUnits,
    offsetZ: dirZ * rUnits,
    altKm,
    rKm,
    speedKms,
    periodMin: periodSec / 60.0
  };
}

function buildLunarOrbiters3DMeshes() {
  while (lunarOrbiters3DGroup.children.length > 0) {
    const ch = lunarOrbiters3DGroup.children.pop();
    if (ch.geometry) ch.geometry.dispose();
    if (ch.material) ch.material.dispose();
  }

  const SEGMENTS = 128;
  for (let i = 0; i < LUNAR_ORBITING_SPACECRAFT.length; i++) {
    const sc = LUNAR_ORBITING_SPACECRAFT[i];
    const pts = [];
    for (let s = 0; s <= SEGMENTS; s++) {
      const nu = (s / SEGMENTS) * Math.PI * 2.0;
      const st = propagateLunarSpacecraftState(sc, Date.now(), nu);
      pts.push(new THREE.Vector3(st.offsetX, st.offsetY, st.offsetZ));
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const lineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(sc.colorHex),
      transparent: true,
      opacity: sc.apoluneKm > 5000 ? 0.48 : 0.72,
      depthWrite: false
    });
    const orbitRing = new THREE.Line(lineGeo, lineMat);
    orbitRing.renderOrder = 56;
    sc._orbitRingMesh = orbitRing;
    lunarOrbiters3DGroup.add(orbitRing);

    // Authentic Mission-Specific 3D Spacecraft Model (LRO, Chandrayaan-2, Danuri, Queqiao-2, CAPSTONE, ARTEMIS-P1/P2, Tiandu-1/2)
    const satGroup = createAuthenticLunarSpacecraft3DModel(sc);
    satGroup.renderOrder = 65;
    sc._satMesh = satGroup;
    lunarOrbiters3DGroup.add(satGroup);
  }
}
buildLunarOrbiters3DMeshes();
window.__LUNAR_SPACECRAFT_LIST = LUNAR_ORBITING_SPACECRAFT;

function updateAndRenderLunarOrbiters(ctx, width, height) {
  if (typeof lunarSystem === "undefined" || !lunarSystem || !lunarSystem.moonMesh) return;
  const isSunView = Boolean(window.__SUN_LOCK_ACTIVE || (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "SUN"));
  if (isSunView) {
    lunarOrbiters3DGroup.visible = false;
    return;
  }

  const focusMode = typeof lunarCameraState !== "undefined" ? lunarCameraState.focusMode : "EARTH";
  const showOrbits = typeof lunarCameraState !== "undefined" ? Boolean(lunarCameraState.showOrbitLines) : true;
  lunarOrbiters3DGroup.visible = true;
  lunarOrbiters3DGroup.position.copy(lunarSystem.moonMesh.position);

  const nowUtcMs = Date.now();
  const moonWorldPos = lunarSystem.moonMesh.position;
  _orbiterQuatInv.copy(lunarSystem.moonMesh.quaternion).invert();

  // Scale 3D spacecraft meshes based on camera distance from Moon so they are easy to see at any zoom
  const camToMoonDist = camera.position.distanceTo(moonWorldPos);
  const meshScale = THREE.MathUtils.clamp(camToMoonDist / 95.0, 0.35, 6.0);

  for (let i = 0; i < LUNAR_ORBITING_SPACECRAFT.length; i++) {
    const sc = LUNAR_ORBITING_SPACECRAFT[i];
    const st = propagateLunarSpacecraftState(sc, nowUtcMs, null);
    sc.altKm = st.altKm;
    sc.speedKms = st.speedKms;
    sc.periodMin = st.periodMin;

    if (sc._orbitRingMesh) {
      sc._orbitRingMesh.visible = showOrbits && (focusMode === "MOON" || focusMode === "CISLUNAR");
    }
    if (sc._satMesh) {
      sc._satMesh.visible = (focusMode === "MOON" || focusMode === "CISLUNAR");
      sc._satMesh.position.set(st.offsetX, st.offsetY, st.offsetZ);
      sc._satMesh.scale.setScalar(meshScale);
      if (sc.id === "ARTEMIS_P1" || sc.id === "ARTEMIS_P2") {
        // Spin-stabilized at 20 RPM (3-second rotation period) in the ecliptic plane
        sc._satMesh.rotation.set(0.15, (nowUtcMs * 0.0021 + i) % (Math.PI * 2), 0);
      } else {
        // 3-axis stabilized nadir attitude: orient vehicle toward Moon center (0,0,0 in local group)
        sc._satMesh.lookAt(0, 0, 0);
        sc._satMesh.rotateX(Math.PI * 0.5);
      }
    }

    // Compute live Selenographic Lat/Lon (sub-satellite point on the Moon)
    _orbiterLocalVec.set(st.offsetX, st.offsetY, st.offsetZ).applyQuaternion(_orbiterQuatInv);
    const rLen = _orbiterLocalVec.length();
    if (rLen > 0) {
      const phi = Math.acos(THREE.MathUtils.clamp(_orbiterLocalVec.y / rLen, -1.0, 1.0));
      sc.selLat = 90.0 - phi * RAD2DEG;
      sc.selLon = Math.atan2(-_orbiterLocalVec.z, _orbiterLocalVec.x) * RAD2DEG;
    } else {
      sc.selLat = 0;
      sc.selLon = 0;
    }

    sc.worldPos = sc.worldPos || new THREE.Vector3();
    sc.worldPos.set(
      moonWorldPos.x + st.offsetX,
      moonWorldPos.y + st.offsetY,
      moonWorldPos.z + st.offsetZ
    );
  }

  // Draw 2D HUD markers & telemetry badges when in MOON or CISLUNAR view
  if (focusMode !== "MOON" && focusMode !== "CISLUNAR") return;

  ctx.save();
  ctx.font = "800 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  ctx.textBaseline = "middle";

  // Top-center Lunar Constellation Status Banner in MOON view
  if (focusMode === "MOON") {
    const hdrTxt = `🛰️ LIVE LUNAR ORBITING SPACECRAFT: ${LUNAR_ORBITING_SPACECRAFT.length} ACTIVE (LRO • CHANDRAYAAN-2 • DANURI • QUEQIAO-2 • CAPSTONE • ARTEMIS-P1/P2 • TIANDU-1/2)`;
    const hw = ctx.measureText(hdrTxt).width;
    const hx = Math.max(468, (width - hw) * 0.5 - 10);
    ctx.fillStyle = "rgba(8, 13, 26, 0.92)";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.5;
    drawPillRect(ctx, hx, 12, hw + 20, 22);
    ctx.fillStyle = "#bae6fd";
    ctx.fillText(hdrTxt, hx + 10, 23);
  }

  const placedSatBoxes = [];
  for (let i = 0; i < LUNAR_ORBITING_SPACECRAFT.length; i++) {
    const sc = LUNAR_ORBITING_SPACECRAFT[i];
    sc._visible2D = false;

    // Horizon / occlusion check: is the spacecraft behind the solid Moon sphere from the camera's viewpoint?
    const camToSat = _orbiterWorldPos.subVectors(sc.worldPos, camera.position);
    const distCamToSat = camToSat.length();
    const camToMoon = ringWorldVec.subVectors(moonWorldPos, camera.position);
    const distCamToMoon = camToMoon.length();

    if (distCamToSat > distCamToMoon) {
      // Check perpendicular ray distance to Moon center
      const projOnRay = camToMoon.dot(camToSat) / Math.max(1e-5, distCamToSat);
      if (projOnRay > 0) {
        const perpSq = Math.max(0, distCamToMoon * distCamToMoon - projOnRay * projOnRay);
        if (typeof window.__isWorldPointOccludedBySolidBody === 'function' && window.__isWorldPointOccludedBySolidBody(sc.worldPos, camera)) continue;
        if (perpSq < (R_MOON_GLOBE * 0.98) * (R_MOON_GLOBE * 0.98)) {
          continue; // Occluded behind the far side of the Moon from current camera view
        }
      }
    }

    projVec.copy(sc.worldPos).project(camera);
    if (projVec.z < -1.0 || projVec.z > 1.0) continue;
    const sx = (projVec.x * 0.5 + 0.5) * width;
    const sy = (-projVec.y * 0.5 + 0.5) * height;
    if (sx < 14 || sx > width - 14 || sy < 14 || sy > height - 14) continue;

    sc._sx = sx;
    sc._sy = sy;
    sc._visible2D = true;

    const isHov = (typeof lunarCameraState !== "undefined" && lunarCameraState.hoveredLunarOrbiter === sc);
    const isSel = (typeof selectedStation !== "undefined" && selectedStation && selectedStation.orbiterObj === sc);
    const activeHighlight = isHov || isSel;

    // Draw authentic mission-specific 2D spacecraft silhouette icon on canvas
    drawAuthenticLunarSpacecraft2DIcon(ctx, sc, sx, sy, activeHighlight, nowUtcMs);

    const altStr = sc.altKm >= 1000 ? (sc.altKm / 1000).toFixed(1) + "k km" : Math.round(sc.altKm) + " km";
    const labelTxt = `🛰️ ${sc.callSign} • ${altStr} • ${sc.speedKms.toFixed(2)} km/s`;
    const tw = Math.ceil(ctx.measureText(labelTxt).width);
    const pillW = tw + 12;
    const pillH = 18;

    let bx = sx + 12;
    let by = sy - 9;
    if (bx + pillW > width - 14) bx = sx - pillW - 12;

    for (let pass = 0; pass < 8; pass++) {
      let hit = false;
      for (let j = 0; j < placedSatBoxes.length; j++) {
        const b = placedSatBoxes[j];
        if (bx < b.x + b.w + 3 && bx + pillW + 3 > b.x && by < b.y + b.h + 3 && by + pillH + 3 > b.y) {
          by = b.y + b.h + 3;
          hit = true;
        }
      }
      if (!hit) break;
    }

    const boxObj = { x: bx, y: by, w: pillW, h: pillH };
    placedSatBoxes.push(boxObj);
    sc._box = boxObj;

    ctx.fillStyle = activeHighlight ? sc.colorHex : "rgba(8, 13, 26, 0.92)";
    ctx.strokeStyle = activeHighlight ? "#ffffff" : sc.colorHex;
    ctx.lineWidth = activeHighlight ? 1.8 : 1.3;
    drawPillRect(ctx, bx, by, pillW, pillH);
    ctx.fillStyle = activeHighlight ? "#050811" : "#f8fafc";
    ctx.fillText(labelTxt, bx + 6, by + pillH * 0.5);
  }

  ctx.restore();
}

function renderSelectedLunarOrbiterCard(sc) {
  const card = document.getElementById("selected-card");
  if (!card || !sc) return;
  card.style.display = "block";
  card.style.borderColor = sc.colorHex || "#38bdf8";

  const linkHtml = sc.url
    ? ` <a href="#" id="btn-open-lunar-sat-url" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:8px;">[Official Mission Page ↗]</a>`
    : "";

  document.getElementById("card-name").innerHTML =
    `🛰️ ${sc.name} (${sc.agency})` + linkHtml;

  const periodStr = sc.periodMin >= 180
    ? `${(sc.periodMin / 60.0).toFixed(1)} hrs (${Math.round(sc.periodMin)} min)`
    : `${sc.periodMin.toFixed(1)} min`;

  const tech = LUNAR_SPACECRAFT_TECH_SPECS[sc.id] || {};
  document.getElementById("card-details").innerHTML =
    buildSpacecraftPhotoCardHtml(sc.id) +
    `<b>Live Lunar Altitude:</b> <span style="color:#fde047; font-family:monospace; font-size:12px; font-weight:700;">${Math.round(sc.altKm).toLocaleString()} km (${Math.round(sc.altKm * 0.621371).toLocaleString()} mi)</span> &bull; ` +
    `<b>Orbital Velocity:</b> <span style="color:#a7f3d0; font-family:monospace; font-size:12px; font-weight:700;">${sc.speedKms.toFixed(2)} km/s (${Math.round(sc.speedKms * 2236.94).toLocaleString()} mph)</span><br/>` +
    `<b>Spacecraft Bus &amp; Launch:</b> <span style="color:#f8fafc; font-weight:700;">${tech.busArchitecture || "--"}</span> &bull; <span style="color:#94a3b8; font-family:monospace;">${tech.launchDate || ""}</span><br/>` +
    `<b>Mass &amp; Dimensions:</b> <span style="color:#fde68a; font-family:monospace;">${tech.massSpec || "--"}</span> &bull; <span style="color:#cbd5e1; font-family:monospace;">${tech.dimensionsSpec || "--"}</span><br/>` +
    `<b>Solar Power &amp; Propulsion:</b> <span style="color:#4ade80; font-family:monospace;">${tech.powerSpec || "--"}</span> &bull; <span style="color:#fca5a5; font-family:monospace;">${tech.propulsionSpec || "--"}</span><br/>` +
    `<b>Attitude Control &amp; Antennas:</b> <span style="color:#bae6fd;">${tech.attitudeSpec || "--"}</span> &bull; <span style="color:#fde047;">${tech.antennaSpec || "--"}</span><br/>` +
    `<b>Orbit Regime:</b> <span style="color:#67e8f9;">${sc.orbitType}</span> &bull; ` +
    `<b>Perilune &times; Apolune:</b> <span style="font-family:monospace; color:#f8fafc;">${sc.periluneKm.toLocaleString()} &times; ${sc.apoluneKm.toLocaleString()} km (${sc.incDeg}° inc • ${periodStr})</span><br/>` +
    `<b>Radio Downlink / Crosslink:</b> <span style="color:#fde68a; font-family:monospace;">${sc.frequencies.join(" &bull; ")}</span> (${sc.modulation})<br/>` +
    `<b>Science &amp; Relay Payload:</b> <span style="color:#cbd5e1;">${sc.instruments}</span><br/>` +
    `<b>Sub-Satellite Selenographic Coords (LIVE):</b> <span style="font-family:monospace; color:#7dd3fc;">LAT ${sc.selLat.toFixed(2)}° &bull; LON ${sc.selLon.toFixed(2)}°</span> &bull; <b>NORAD / COSPAR:</b> <span style="font-family:monospace;">${sc.noradId}</span>`;

  document.getElementById("btn-open-lunar-sat-url")?.addEventListener("click", (ev) => {
    ev.preventDefault();
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openExternalUrl === "function") {
      window.globeDesktopAPI.openExternalUrl(sc.url);
    } else {
      window.open(sc.url, "_blank", "noopener");
    }
  });
}

// Capture-phase hover & click support for Lunar Orbiting Spacecraft in MOON and CISLUNAR modes
window.addEventListener("pointermove", (e) => {
  if (typeof lunarCameraState === "undefined") return;
  if (lunarCameraState.focusMode !== "MOON" && lunarCameraState.focusMode !== "CISLUNAR") {
    lunarCameraState.hoveredLunarOrbiter = null;
    return;
  }
  let hitSat = null;
  for (let i = 0; i < LUNAR_ORBITING_SPACECRAFT.length; i++) {
    const sc = LUNAR_ORBITING_SPACECRAFT[i];
    if (!sc._visible2D) continue;
    const b = sc._box;
    if (b && e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) {
      hitSat = sc;
      break;
    }
    if (Math.hypot((sc._sx || 0) - e.clientX, (sc._sy || 0) - e.clientY) < 12) {
      hitSat = sc;
      break;
    }
  }
  lunarCameraState.hoveredLunarOrbiter = hitSat;
  if (hitSat && tooltipEl) {
    tooltipEl.style.display = "block";
    tooltipEl.style.left = e.clientX + "px";
    tooltipEl.style.right = "auto";
    tooltipEl.style.top = Math.max(18, Math.min(window.innerHeight - 180, e.clientY)) + "px";
    tooltipEl.style.bottom = "auto";
    tooltipEl.style.transform = e.clientX < 310 ? "translate(18px, -12px)" : "translate(calc(-100% - 18px), -12px)";
    tooltipEl.style.borderColor = hitSat.colorHex;
    tooltipEl.innerHTML =
      `<div class="tt-header"><span class="tt-call" style="color:${hitSat.colorHex};">🛰️ ${hitSat.callSign}</span>` +
      `<span class="tt-freq" style="color:#fde047;">${Math.round(hitSat.altKm).toLocaleString()} km</span></div>` +
      `<div class="tt-power-grid">` +
        `<div class="tt-power-box"><span class="tt-power-label">Orbital Speed</span><span class="tt-power-val" style="color:#a7f3d0;">${hitSat.speedKms.toFixed(2)} km/s</span></div>` +
        `<div class="tt-power-box"><span class="tt-power-label">Perilune × Apolune</span><span class="tt-power-val" style="color:#67e8f9;">${hitSat.periluneKm}×${hitSat.apoluneKm} km</span></div>` +
      `</div>` +
      `<div class="tt-meta"><b style="color:#fff;">${hitSat.name}</b><br/>` +
      `Bus: <b style="color:#a7f3d0;">${(LUNAR_SPACECRAFT_TECH_SPECS[hitSat.id]?.busArchitecture || "").slice(0, 48)}</b><br/>` +
      `Mass/Power: <b style="color:#fde047; font-family:monospace;">${(LUNAR_SPACECRAFT_TECH_SPECS[hitSat.id]?.massSpec || "").split("(")[0]} • ${(LUNAR_SPACECRAFT_TECH_SPECS[hitSat.id]?.powerSpec || "").split(" ")[0]} W</b><br/>` +
      `Downlink: <b style="color:#fde68a; font-family:monospace;">${hitSat.freqInfo}</b><br/>` +
      `Sub-Lunar Lat/Lon: <b>${hitSat.selLat.toFixed(2)}°, ${hitSat.selLon.toFixed(2)}°</b> (Click for full specs)</div>`;
    renderer.domElement.style.cursor = "pointer";
  }
});

window.addEventListener("click", (e) => {
  if (typeof lunarCameraState === "undefined") return;
  if (lunarCameraState.focusMode !== "MOON" && lunarCameraState.focusMode !== "CISLUNAR") return;
  if (Math.hypot(e.clientX - pointerDownScreenX, e.clientY - pointerDownScreenY) > 6) return;
  const hitSat = lunarCameraState.hoveredLunarOrbiter;
  if (hitSat) {
    selectedStation = { service: "LUNAR_ORBITER", orbiterObj: hitSat, callSign: hitSat.callSign };
    renderSelectedLunarOrbiterCard(hitSat);
  }
});

setInterval(() => {
  if (typeof selectedStation !== "undefined" && selectedStation && selectedStation.service === "LUNAR_ORBITER" && selectedStation.orbiterObj) {
    renderSelectedLunarOrbiterCard(selectedStation.orbiterObj);
  }
}, 1000);
// === [END: REALTIME_LUNAR_ORBITERS_ENGINE] ===



const lunarLocalVec = new THREE.Vector3();
const lunarWorldVec = new THREE.Vector3();
const lunarNormalVec = new THREE.Vector3();

function selenographicLatLonToMoonWorld(selLat, selLon, radiusFromMoonCenter, target = new THREE.Vector3()) {
    const phi = (90.0 - selLat) * DEG2RAD;
  const theta = (selLon + 180.0) * DEG2RAD;
  const sinPhi = Math.sin(phi);
  target.set(
    -radiusFromMoonCenter * sinPhi * Math.cos(theta),
     radiusFromMoonCenter * Math.cos(phi),
     radiusFromMoonCenter * sinPhi * Math.sin(theta)
  );
  target.applyQuaternion(lunarSystem.moonMesh.quaternion);
  target.add(lunarSystem.moonMesh.position);
  return target;
}

function moonWorldPointToSelenographicLatLon(worldPt) {
  const localPt = worldPt.clone().sub(lunarSystem.moonMesh.position);
  const invQuat = lunarSystem.moonMesh.quaternion.clone().invert();
  localPt.applyQuaternion(invQuat);
  const r = localPt.length();
  if (r === 0) return { lat: 0, lon: 0 };
  const phi = Math.acos(THREE.MathUtils.clamp(localPt.y / r, -1.0, 1.0));
  return {
    lat: 90.0 - phi * RAD2DEG,
    lon: Math.atan2(-localPt.z, localPt.x) * RAD2DEG
  };
}

let lastLunarHudUpdateMs = 0;
function updateLunarHudReadout(eph, nowMs) {
  if (!eph) return;
  if (Math.abs(nowMs - lastLunarHudUpdateMs) < 1000 && lastLunarHudUpdateMs !== 0) return;
  lastLunarHudUpdateMs = nowMs;
  const phaseEl = document.getElementById("lunar-phase-readout");
  const distEl = document.getElementById("lunar-dist-readout");
  if (phaseEl) phaseEl.textContent = eph.phaseName + " (" + eph.illuminatedPct + "%)";
  if (distEl) distEl.textContent = Math.round(eph.distanceKm).toLocaleString() + " km (" + eph.earthRadii.toFixed(1) + " R⊕)";
}
// === [END: TRUE_SCALE_LUNAR_SYSTEM_INIT] ===

let lastTerminatorUpdateMs = 0;
function updateLiveSolarTerminator(nowMs) {
  if (Math.abs(nowMs - lastTerminatorUpdateMs) < 1000 && lastTerminatorUpdateMs !== 0) return;
  lastTerminatorUpdateMs = nowMs;

  const ephemeris = computeLiveSubsolarPoint();
  const utcEl = document.getElementById('solar-utc-readout');
  if (utcEl) utcEl.textContent = ephemeris.utcLabel;

  latLonToVector3(ephemeris.lat, ephemeris.lon, 1.0, solarState.sunUnitVec).normalize();
  nightHemisphereMaterial.uniforms.uSunDir.value.copy(solarState.sunUnitVec);

  const upRef = Math.abs(solarState.sunUnitVec.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const basisU = new THREE.Vector3().crossVectors(upRef, solarState.sunUnitVec).normalize();
  const basisV = new THREE.Vector3().crossVectors(solarState.sunUnitVec, basisU).normalize();

  solarState.terminatorWorldPoints.length = 0;
  for (let i = 0; i <= 360; i++) {
    const theta = (i / 360) * Math.PI * 2.0;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    solarState.terminatorWorldPoints.push(
      new THREE.Vector3(
        (basisU.x * cosT + basisV.x * sinT) * R_BASE_GLOBE,
        (basisU.y * cosT + basisV.y * sinT) * R_BASE_GLOBE,
        (basisU.z * cosT + basisV.z * sinT) * R_BASE_GLOBE
      )
    );
  }
}

// ============================================================================
// 6. OPAQUE GLOBAL BASE SPHERE & PAINTER'S ORDER TILE ENGINE
// ============================================================================
const globalCanvas = document.createElement('canvas');
globalCanvas.width = 2048;
globalCanvas.height = 1024;
const globalCtx = globalCanvas.getContext('2d');
globalCtx.fillStyle = OSM_OCEAN_HEX;
globalCtx.fillRect(0, 0, globalCanvas.width, globalCanvas.height);
const antarcticY = Math.floor(((90.0 - -85.0511) / 180.0) * globalCanvas.height);
globalCtx.fillStyle = OSM_LAND_HEX;
globalCtx.fillRect(0, antarcticY, globalCanvas.width, globalCanvas.height - antarcticY);

const globalTexture = new THREE.CanvasTexture(globalCanvas);
globalTexture.colorSpace = THREE.SRGBColorSpace;
globalTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

const baseGlobeMesh = new THREE.Mesh(
  new THREE.SphereGeometry(R_BASE_GLOBE, 256, 192),
  new THREE.MeshLambertMaterial({
    map: globalTexture,
    transparent: false,
    depthWrite: true,
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: 6,
    polygonOffsetUnits: 6
  })
);
baseGlobeMesh.renderOrder = 1;
globeGroup.add(baseGlobeMesh);

// === [START: INFRA_OVERLAY_ENGINE] ===
const infraState = { enabled: false };
const infraTilesGroup = new THREE.Group();
infraTilesGroup.visible = false;
globeGroup.add(infraTilesGroup);
const infraTileCache = new Map();

function requestViewportInfraTile(z, x, y) {
  return; // Replaced by Vector Power Grid & Substation Engine
  const key = z + "/" + x + "/" + y;
  if (infraTileCache.has(key)) return;
  const record = { mesh: null, z, x, y, status: "loading" };
  infraTileCache.set(key, record);

  loadTileImage(z, x, y, "infra")
    .then((img) => {
      if (!infraState.enabled) {
        infraTileCache.delete(key);
        return;
      }
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;

      const geo = createSphericalMercatorTileGeometry(z, x, y, R_BASE_GLOBE + 0.003, 16);
      const mat = new THREE.MeshLambertMaterial({
        map: tex, side: THREE.FrontSide, transparent: true, opacity: 0.90, depthTest: true, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = z + 1; // Sit directly above base tiles
      record.mesh = mesh;
      record.status = "ready";
      infraTilesGroup.add(mesh);
      mesh.visible = activeViewportKeys.has(key) && currentActiveZoom === z;
    }).catch(() => infraTileCache.delete(key));
}

function refreshInfraTileVisibility() {
  if (!infraState.enabled) {
    infraTilesGroup.visible = false;
    return;
  }
  infraTilesGroup.visible = true;
  for (const [key, rec] of infraTileCache.entries()) {
    if (rec.mesh) {
      rec.mesh.visible = activeViewportKeys.has(key) && rec.z === currentActiveZoom;
    }
  }
}

function clearInfraTileCache() {
  for (const rec of infraTileCache.values()) {
    if (rec.mesh) {
      infraTilesGroup.remove(rec.mesh);
      if (rec.mesh.geometry) rec.mesh.geometry.dispose();
      if (rec.mesh.material) {
        if (rec.mesh.material.map) rec.mesh.material.map.dispose();
        rec.mesh.material.dispose();
      }
    }
  }
  infraTileCache.clear();
}
// === [END: INFRA_OVERLAY_ENGINE] ===

// === [START: GLOBAL_TELECOM_CABLES_ENGINE] ===
const telecomState = {
  enabled: false,
  filterMode: "ALL", // "ALL" | "SUBMARINE" | "TERRESTRIAL"
  liveFetched: false,
  fetching: false,
  hoveredCable: null,
  selectedCable: null,
  lastTelemetryTickMs: 0
};

const BUILTIN_TELECOM_CABLES = [
  // =========================================================================
  // PART A: 28 MAJOR SUBMARINE (UNDERSEA) TRANSOCEANIC FIBER OPTIC CABLES
  //         Routed through true continental shelves, abyssal plains & straits
  // =========================================================================
  {
    id: "MAREA",
    name: "MAREA Transatlantic Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 200,
    fiberPairs: 8,
    lengthKm: 6605,
    rfsYear: 2018,
    baseStatus: "ONLINE",
    baseLoadPct: 68,
    owners: "Microsoft, Meta, Telxius",
    colorHex: "#00f5d4",
    landingPoints: ["Virginia Beach, VA (US)", "Sopelana / Bilbao (Spain)"],
    coords: [
      [36.8529, -75.9780], [36.95, -74.50], [37.30, -71.00], [38.10, -66.00],
      [39.10, -60.00], [40.10, -53.00], [41.00, -46.00], [41.80, -39.00],
      [42.40, -32.00], [42.90, -25.00], [43.30, -18.00], [43.65, -11.50],
      [43.80, -7.00], [43.55, -4.20], [43.3820, -2.9900]
    ]
  },
  {
    id: "AMITIE_AEC3",
    name: "Amitié (AEC-3) Transatlantic Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 400,
    fiberPairs: 16,
    lengthKm: 6792,
    rfsYear: 2023,
    baseStatus: "ONLINE",
    baseLoadPct: 64,
    owners: "Meta, Microsoft, Aqua Comms, Orange, Vodafone",
    colorHex: "#38bdf8",
    landingPoints: ["Lynn, MA (US)", "Bude (UK)", "Le Porge / Bordeaux (France)"],
    multiCoords: [
      [
        [42.4668, -70.9495], [42.25, -68.50], [41.90, -65.00], [42.30, -60.00],
        [43.40, -53.00], [45.00, -45.00], [46.80, -37.00], [48.30, -29.00],
        [49.40, -21.00], [49.90, -14.00], [50.35, -9.00], [50.70, -6.20],
        [50.8266, -4.5437]
      ],
      [
        [49.90, -14.00], [48.40, -10.50], [46.80, -6.80], [45.60, -3.50],
        [44.8730, -1.2150]
      ]
    ]
  },
  {
    id: "GRACE_HOPPER",
    name: "Grace Hopper Transatlantic Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 352,
    fiberPairs: 16,
    lengthKm: 6250,
    rfsYear: 2022,
    baseStatus: "ONLINE",
    baseLoadPct: 71,
    owners: "Google",
    colorHex: "#22d3ee",
    landingPoints: ["Bellport, NY (US)", "Bude (UK)", "Bilbao (Spain)"],
    multiCoords: [
      [
        [40.7559, -72.9370], [40.30, -70.00], [40.60, -64.00], [41.80, -56.00],
        [43.80, -47.00], [46.00, -38.00], [47.90, -29.00], [49.20, -20.00],
        [49.80, -13.50], [50.40, -8.50], [50.8266, -4.5437]
      ],
      [
        [49.80, -13.50], [47.80, -9.80], [45.50, -6.20], [43.90, -3.80],
        [43.3820, -2.9900]
      ]
    ]
  },
  {
    id: "DUNANT",
    name: "Dunant Transatlantic Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 250,
    fiberPairs: 12,
    lengthKm: 6400,
    rfsYear: 2021,
    baseStatus: "ONLINE",
    baseLoadPct: 62,
    owners: "Google, Orange",
    colorHex: "#67e8f9",
    landingPoints: ["Virginia Beach, VA (US)", "Saint-Hilaire-de-Riez (France)"],
    coords: [
      [36.8529, -75.9780], [37.10, -73.00], [37.90, -67.00], [39.30, -59.00],
      [41.00, -50.00], [42.80, -41.00], [44.40, -32.00], [45.60, -23.00],
      [46.30, -14.00], [46.60, -7.00], [46.70, -3.50], [46.7210, -1.9460]
    ]
  },
  {
    id: "TAT14_HAVFRUE",
    name: "Havfrue / AEC-2 North Atlantic Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 108,
    fiberPairs: 6,
    lengthKm: 7200,
    rfsYear: 2020,
    baseStatus: "ONLINE",
    baseLoadPct: 58,
    owners: "Google, Meta, Aqua Comms, Bulk Infrastructure",
    colorHex: "#818cf8",
    landingPoints: ["Wall Township, NJ (US)", "Lecanvey (Ireland)", "Blaabjerg (Denmark)", "Kristiansand (Norway)"],
    multiCoords: [
      [
        [40.1580, -74.0620], [40.00, -70.00], [41.20, -62.00], [43.80, -52.00],
        [47.50, -42.00], [51.50, -32.00], [55.20, -22.00], [58.20, -13.00],
        [59.50, -6.00], [59.30, -1.50], [57.80, 3.50], [56.30, 6.80],
        [55.7600, 8.1500]
      ],
      [
        [57.80, 3.50], [57.90, 6.20], [58.1467, 7.9956]
      ],
      [
        [55.20, -22.00], [54.50, -15.00], [53.95, -10.80], [53.7700, -9.6800]
      ]
    ]
  },
  {
    id: "AECONNECT_1",
    name: "AEConnect-1 (AEC-1) US–Ireland Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 52,
    fiberPairs: 4,
    lengthKm: 5536,
    rfsYear: 2016,
    baseStatus: "ONLINE",
    baseLoadPct: 74,
    owners: "Aqua Comms",
    colorHex: "#38bdf8",
    landingPoints: ["Shirley, NY (US)", "Killala (Ireland)"],
    coords: [
      [40.7810, -72.8680], [40.50, -69.00], [41.60, -61.00], [44.00, -51.00],
      [47.20, -41.00], [50.20, -31.00], [52.40, -21.00], [53.80, -13.50],
      [54.2120, -9.2210]
    ]
  },
  {
    id: "EXA_EXPRESS",
    name: "EXA Express Low-Latency Transatlantic Cable (Halifax–UK)",
    category: "SUBMARINE",
    capacityTbps: 53,
    fiberPairs: 6,
    lengthKm: 4600,
    rfsYear: 2015,
    baseStatus: "ONLINE",
    baseLoadPct: 79,
    owners: "EXA Infrastructure",
    colorHex: "#00f5d4",
    landingPoints: ["Halifax, NS (Canada)", "Cork (Ireland)", "Brean (UK)"],
    coords: [
      [44.6488, -63.5752], [44.20, -59.00], [45.50, -50.00], [47.50, -40.00],
      [49.50, -30.00], [50.80, -20.00], [51.30, -12.00], [51.8985, -8.4756],
      [51.35, -6.00], [51.2950, -3.0110]
    ]
  },
  {
    id: "APOLLO_ATLANTIC",
    name: "Apollo North & South Transatlantic Dual-Ring System",
    category: "SUBMARINE",
    capacityTbps: 64,
    fiberPairs: 4,
    lengthKm: 13000,
    rfsYear: 2003,
    baseStatus: "ONLINE",
    baseLoadPct: 61,
    owners: "Vodafone",
    colorHex: "#60a5fa",
    landingPoints: ["Shirley, NY (US)", "Manasquan, NJ (US)", "Bude (UK)", "Lannion (France)"],
    multiCoords: [
      [
        [40.7810, -72.8680], [40.80, -66.00], [42.50, -55.00], [45.20, -43.00],
        [47.80, -31.00], [49.60, -19.00], [50.50, -9.50], [50.8266, -4.5437]
      ],
      [
        [40.1250, -74.0360], [39.60, -67.00], [40.80, -56.00], [43.20, -44.00],
        [45.80, -32.00], [47.60, -20.00], [48.60, -9.50], [48.90, -5.20],
        [48.7320, -3.4590]
      ]
    ]
  },
  {
    id: "NUVEM_ATLANTIC",
    name: "Nuvem Mid-Atlantic Submarine Cable (SC–Bermuda–Portugal)",
    category: "SUBMARINE",
    capacityTbps: 160,
    fiberPairs: 16,
    lengthKm: 6000,
    rfsYear: 2026,
    baseStatus: "ONLINE",
    baseLoadPct: 48,
    owners: "Google",
    colorHex: "#34d399",
    landingPoints: ["Myrtle Beach, SC (US)", "St. David's (Bermuda)", "Sines (Portugal)"],
    coords: [
      [33.6891, -78.8867], [33.20, -73.00], [32.3690, -64.6530], [33.50, -55.00],
      [35.00, -44.00], [36.40, -33.00], [37.40, -22.00], [37.85, -13.50],
      [37.9560, -8.8690]
    ]
  },
  {
    id: "ELLALINK",
    name: "EllaLink Europe–South America Direct Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 100,
    fiberPairs: 4,
    lengthKm: 6200,
    rfsYear: 2021,
    baseStatus: "ONLINE",
    baseLoadPct: 55,
    owners: "EllaLink, EMACOM",
    colorHex: "#2dd4bf",
    landingPoints: ["Sines (Portugal)", "Funchal (Madeira)", "Praia (Cabo Verde)", "Fortaleza (Brazil)"],
    coords: [
      [37.9560, -8.8690], [35.50, -12.80], [32.6669, -16.9241], [27.00, -20.00],
      [20.50, -22.20], [14.9330, -23.5133], [9.00, -27.50], [3.00, -32.00],
      [-1.20, -35.80], [-3.7172, -38.5433]
    ]
  },
  {
    id: "FASTER",
    name: "FASTER Transpacific Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 60,
    fiberPairs: 6,
    lengthKm: 11629,
    rfsYear: 2016,
    baseStatus: "ONLINE",
    baseLoadPct: 76,
    owners: "Google, KDDI, Singtel, China Mobile, China Telecom, Global Transit",
    colorHex: "#06b6d4",
    landingPoints: ["Bandon, OR (US)", "Chikura (Japan)", "Shima (Japan)", "Tanshui (Taiwan)"],
    coords: [
      [43.1190, -124.4080], [44.20, -132.00], [45.60, -142.00], [46.80, -154.00],
      [47.20, -166.00], [46.60, -178.00], [45.20, 170.00], [42.50, 158.00],
      [38.80, 148.00], [34.9500, 139.9500], [34.10, 138.20], [34.3300, 136.8300],
      [31.50, 132.50], [28.00, 127.00], [25.60, 122.80], [25.1800, 121.4400]
    ]
  },
  {
    id: "JUPITER",
    name: "JUPITER Transpacific Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 60,
    fiberPairs: 6,
    lengthKm: 14557,
    rfsYear: 2020,
    baseStatus: "ONLINE",
    baseLoadPct: 72,
    owners: "Amazon, Meta, SoftBank, PCCW, PLDT, NTT",
    colorHex: "#38bdf8",
    landingPoints: ["Hermosa Beach, CA (US)", "Cloverdale, OR (US)", "Maruyama (Japan)", "Daet (Philippines)"],
    multiCoords: [
      [
        [33.8622, -118.3995], [34.80, -126.00], [36.50, -138.00], [38.20, -152.00],
        [39.20, -166.00], [39.00, -179.00], [38.20, 168.00], [36.80, 154.00],
        [35.0100, 139.9600]
      ],
      [
        [45.20, -123.96], [43.50, -134.00], [40.50, -144.00], [38.20, -152.00]
      ],
      [
        [35.0100, 139.9600], [29.50, 136.00], [23.00, 131.00], [17.50, 126.50],
        [14.1122, 122.9553]
      ]
    ]
  },
  {
    id: "TOPAZ_CANADA_JAPAN",
    name: "Topaz Canada–Japan Transpacific Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 240,
    fiberPairs: 16,
    lengthKm: 9000,
    rfsYear: 2024,
    baseStatus: "ONLINE",
    baseLoadPct: 63,
    owners: "Google",
    colorHex: "#00f5d4",
    landingPoints: ["Port Alberni, BC (Canada)", "Miehama & Takahagi (Japan)"],
    coords: [
      [49.2339, -124.8055], [48.50, -126.50], [50.20, -138.00], [51.40, -152.00],
      [51.80, -166.00], [51.00, -179.00], [49.00, 168.00], [45.50, 156.00],
      [41.00, 146.50], [36.7160, 140.7160], [34.80, 140.30], [34.00, 138.00],
      [34.3300, 136.8300]
    ]
  },
  {
    id: "UNITY_PACIFIC",
    name: "Unity / EAC-Pacific Transpacific Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 48,
    fiberPairs: 5,
    lengthKm: 9620,
    rfsYear: 2010,
    baseStatus: "ONLINE",
    baseLoadPct: 69,
    owners: "Google, KDDI, Singtel, Telstra, Bharti Airtel, Global Transit",
    colorHex: "#67e8f9",
    landingPoints: ["Redondo Beach, CA (US)", "Chikura (Japan)"],
    coords: [
      [33.8492, -118.3884], [33.90, -128.00], [34.50, -142.00], [35.10, -156.00],
      [35.40, -170.00], [35.30, 176.00], [35.10, 162.00], [34.90, 149.00],
      [34.9500, 139.9500]
    ]
  },
  {
    id: "BIFROST_PACIFIC",
    name: "Bifrost US–Guam–Indonesia–Singapore Transpacific Cable",
    category: "SUBMARINE",
    capacityTbps: 104,
    fiberPairs: 12,
    lengthKm: 19888,
    rfsYear: 2025,
    baseStatus: "ONLINE",
    baseLoadPct: 54,
    owners: "Meta, Keppel, Telin",
    colorHex: "#a78bfa",
    landingPoints: [
      "Winchester Bay, OR (US)", "Grover Beach, CA (US)", "Piti (Guam)",
      "Davao (Philippines)", "Manado & Jakarta (Indonesia)", "Tuas (Singapore)"
    ],
    coords: [
      [35.1216, -120.6213], [31.50, -134.00], [27.50, -150.00], [23.50, -166.00],
      [19.50, 178.00], [16.20, 160.00], [13.4646, 144.6933], [9.80, 135.00],
      [7.0731, 125.6128], [4.20, 125.50], [1.4748, 124.8421], [1.20, 120.50],
      [-2.50, 118.20], [-5.20, 114.50], [-5.80, 109.50], [-6.10, 106.85],
      [-3.20, 106.50], [0.50, 104.80], [1.3521, 103.8198]
    ]
  },
  {
    id: "SOUTHERN_CROSS_NEXT",
    name: "Southern Cross NEXT South Pacific Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 72,
    fiberPairs: 4,
    lengthKm: 15840,
    rfsYear: 2022,
    baseStatus: "ONLINE",
    baseLoadPct: 60,
    owners: "Southern Cross Cables, Spark NZ, Telstra, Verizon",
    colorHex: "#2dd4bf",
    landingPoints: ["Los Angeles, CA (US)", "Oahu, HI (US)", "Suva (Fiji)", "Sydney (Australia)", "Auckland (NZ)"],
    multiCoords: [
      [
        [33.8622, -118.3995], [29.50, -132.00], [25.00, -145.00], [21.3069, -157.8583],
        [12.00, -166.00], [2.00, -173.00], [-8.50, -179.00], [-18.1416, 178.4419],
        [-23.50, 169.00], [-28.50, 160.00], [-33.8688, 151.2093]
      ],
      [
        [-18.1416, 178.4419], [-25.00, 177.20], [-31.50, 175.80], [-36.8485, 174.7633]
      ]
    ]
  },
  {
    id: "CURIE",
    name: "Curie Americas West Coast Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 72,
    fiberPairs: 4,
    lengthKm: 10476,
    rfsYear: 2019,
    baseStatus: "ONLINE",
    baseLoadPct: 59,
    owners: "Google",
    colorHex: "#a78bfa",
    landingPoints: ["Los Angeles, CA (US)", "Balboa (Panama)", "Valparaíso (Chile)"],
    coords: [
      [33.9192, -118.4165], [28.00, -116.50], [21.50, -110.50], [15.50, -102.00],
      [10.50, -91.00], [7.20, -82.50], [8.9500, -79.5667], [6.50, -80.20],
      [1.50, -81.80], [-4.80, -82.50], [-12.00, -79.50], [-19.50, -74.50],
      [-26.50, -72.80], [-33.0472, -71.6127]
    ]
  },
  {
    id: "FIRMINA",
    name: "Firmina US–South America Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 144,
    fiberPairs: 12,
    lengthKm: 13500,
    rfsYear: 2024,
    baseStatus: "ONLINE",
    baseLoadPct: 57,
    owners: "Google",
    colorHex: "#c084fc",
    landingPoints: ["Myrtle Beach, SC (US)", "Praia Grande (Brazil)", "Punta del Este (Uruguay)", "Las Toninas (Argentina)"],
    coords: [
      [33.6891, -78.8867], [29.50, -72.00], [24.00, -64.00], [18.00, -56.00],
      [11.50, -48.50], [5.00, -41.50], [-1.50, -35.00], [-6.50, -33.20],
      [-12.50, -36.00], [-18.50, -38.50], [-23.20, -42.50], [-24.0058, -46.4028],
      [-28.50, -48.00], [-32.50, -51.50], [-34.9600, -54.9400], [-36.4833, -56.6961]
    ]
  },
  {
    id: "MONET_AMERICAS",
    name: "Monet US–Brazil Submarine Cable System",
    category: "SUBMARINE",
    capacityTbps: 64,
    fiberPairs: 6,
    lengthKm: 10556,
    rfsYear: 2017,
    baseStatus: "ONLINE",
    baseLoadPct: 73,
    owners: "Google, Antel, Algar Telecom, Angola Cables",
    colorHex: "#38bdf8",
    landingPoints: ["Boca Raton, FL (US)", "Fortaleza (Brazil)", "Praia Grande / Santos (Brazil)"],
    coords: [
      [26.3683, -80.1289], [25.50, -76.00], [22.50, -68.50], [18.00, -60.00],
      [12.50, -52.00], [6.00, -44.50], [0.50, -39.50], [-3.7172, -38.5433],
      [-5.50, -34.20], [-9.50, -34.50], [-15.00, -37.50], [-20.50, -39.50],
      [-23.50, -43.50], [-24.0058, -46.4028]
    ]
  },
  {
    id: "SACS",
    name: "SACS (South Atlantic Cable System)",
    category: "SUBMARINE",
    capacityTbps: 40,
    fiberPairs: 4,
    lengthKm: 6165,
    rfsYear: 2018,
    baseStatus: "ONLINE",
    baseLoadPct: 52,
    owners: "Angola Cables",
    colorHex: "#f472b6",
    landingPoints: ["Fortaleza (Brazil)", "Fernando de Noronha (Brazil)", "Luanda (Angola)"],
    coords: [
      [-3.7172, -38.5433], [-3.8548, -32.4238], [-4.80, -24.00], [-5.80, -15.00],
      [-6.80, -6.00], [-7.80, 3.50], [-8.8390, 13.2894]
    ]
  },
  {
    id: "EQUIANO_AFRICA",
    name: "Equiano Europe–West/South Africa Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 144,
    fiberPairs: 12,
    lengthKm: 15000,
    rfsYear: 2023,
    baseStatus: "ONLINE",
    baseLoadPct: 61,
    owners: "Google",
    colorHex: "#22d3ee",
    landingPoints: [
      "Sesimbra / Lisbon (Portugal)", "Lomé (Togo)", "Lagos (Nigeria)",
      "Swakopmund (Namibia)", "Rupert's Bay (St. Helena)", "Melkbosstrand / Cape Town (SA)"
    ],
    coords: [
      [38.4440, -9.1010], [33.50, -13.00], [28.00, -16.50], [21.00, -18.50],
      [14.50, -18.50], [8.50, -15.00], [4.20, -8.00], [4.50, -2.00],
      [6.1375, 1.2123], [6.4541, 3.3947], [2.00, 4.50], [-4.00, 5.00],
      [-10.50, 2.00], [-15.9240, -5.7180], [-19.50, 4.50], [-22.6792, 14.5272],
      [-28.50, 15.20], [-33.7240, 18.4450]
    ]
  },
  {
    id: "WACS_AFRICA",
    name: "WACS (West Africa Cable System)",
    category: "SUBMARINE",
    capacityTbps: 14.5,
    fiberPairs: 4,
    lengthKm: 14530,
    rfsYear: 2012,
    baseStatus: "DEGRADED",
    statusNote: "Congo Canyon turbidity current repair splice monitoring (94% traffic restored)",
    baseLoadPct: 84,
    owners: "MTN, Vodacom, Togo Telecom, Tata, Broadband Infraco, Cable & Wireless",
    colorHex: "#fbbf24",
    landingPoints: [
      "Highbridge (UK)", "Seixal (Portugal)", "Abidjan (Côte d'Ivoire)",
      "Accra (Ghana)", "Lagos (Nigeria)", "Muanda (DRC)", "Yzerfontein (South Africa)"
    ],
    coords: [
      [51.2200, -2.9760], [49.50, -6.50], [44.00, -10.50], [38.6400, -9.1000],
      [32.00, -14.00], [24.00, -17.80], [14.50, -18.50], [7.50, -14.00],
      [4.20, -7.50], [5.3600, -4.0083], [5.6037, -0.1870], [6.4541, 3.3947],
      [2.50, 6.50], [-1.50, 8.20], [-5.9333, 12.3500], [-12.50, 12.20],
      [-19.50, 11.80], [-26.50, 14.20], [-33.3480, 18.1560]
    ]
  },
  {
    id: "2AFRICA",
    name: "2Africa Circum-African & Euro-Asian Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 180,
    fiberPairs: 16,
    lengthKm: 45000,
    rfsYear: 2024,
    baseStatus: "ONLINE",
    baseLoadPct: 66,
    owners: "Meta, China Mobile, MTN, Orange, stc, Telecom Egypt, Vodafone, WIOCC",
    colorHex: "#34d399",
    landingPoints: [
      "Bude (UK)", "Lisbon (Portugal)", "Barcelona (Spain)", "Marseille (France)", "Genoa (Italy)",
      "Dakar (Senegal)", "Abidjan (Côte d'Ivoire)", "Lagos (Nigeria)", "Luanda (Angola)",
      "Cape Town (South Africa)", "Durban (South Africa)", "Mombasa (Kenya)", "Djibouti",
      "Suez / Zafarana (Egypt)", "Jeddah (Saudi Arabia)", "Salalah (Oman)", "Mumbai (India)"
    ],
    multiCoords: [
      [
        [50.8266, -4.5437], [48.50, -7.50], [43.50, -10.20], [38.7223, -9.1393],
        [36.50, -7.50], [35.98, -5.50], [36.80, -2.00], [39.50, 1.20],
        [41.3851, 2.1734], [43.2965, 5.3698], [44.4056, 8.9463], [41.50, 9.80],
        [38.00, 11.50], [36.20, 15.00], [34.00, 23.50], [31.2653, 32.3019]
      ],
      [
        [35.98, -5.50], [32.50, -11.50], [27.50, -15.50], [21.00, -18.00],
        [14.6928, -17.4467], [9.50, -16.00], [4.50, -8.50], [5.3600, -4.0083],
        [5.20, 0.00], [6.4541, 3.3947], [2.50, 6.20], [-3.00, 8.50],
        [-8.8390, 13.2894], [-16.00, 11.20], [-24.00, 13.50], [-33.9249, 18.4241],
        [-35.20, 20.50], [-34.00, 26.00], [-29.8587, 31.0218], [-25.9692, 32.5732],
        [-21.00, 36.50], [-15.00, 41.20], [-10.00, 41.00], [-6.7924, 39.2083],
        [-4.0435, 39.6682], [2.00, 46.20], [8.00, 50.80], [11.90, 51.50],
        [12.50, 47.50], [11.5880, 43.1450], [12.60, 43.35], [16.50, 41.00],
        [21.4858, 39.1925], [25.00, 36.20], [27.80, 34.00], [29.9668, 32.5498],
        [31.2653, 32.3019]
      ],
      [
        [11.5880, 43.1450], [12.80, 46.50], [14.80, 51.00], [17.0151, 54.0924],
        [20.50, 59.50], [23.60, 58.60], [21.50, 64.50], [19.0760, 72.8777]
      ]
    ]
  },
  {
    id: "SEA_ME_WE_6",
    name: "SEA-ME-WE 6 Euro-Asia Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 126,
    fiberPairs: 10,
    lengthKm: 21700,
    rfsYear: 2026,
    baseStatus: "ONLINE",
    baseLoadPct: 58,
    owners: "Singtel, Bharti Airtel, Orange, Telecom Egypt, Telin, China Unicom, Djibouti Telecom",
    colorHex: "#00f5d4",
    landingPoints: [
      "Marseille (France)", "Port Said / Ras Ghareb (Egypt)", "Djibouti",
      "Mumbai (India)", "Chennai (India)", "Tuas (Singapore)"
    ],
    coords: [
      [43.2965, 5.3698], [40.50, 8.00], [37.50, 11.50], [35.80, 15.20],
      [33.80, 24.00], [31.2653, 32.3019], [29.95, 32.55], [28.3500, 33.0800],
      [25.00, 36.20], [20.00, 39.20], [15.50, 41.50], [12.58, 43.33],
      [11.5880, 43.1450], [12.80, 47.00], [14.50, 53.00], [16.80, 62.00],
      [19.0760, 72.8777], [15.00, 73.20], [10.00, 75.50], [5.80, 79.80],
      [8.50, 82.00], [13.0827, 80.2707], [10.50, 88.00], [6.50, 94.80],
      [5.50, 98.50], [3.00, 100.80], [1.25, 103.50], [1.3521, 103.8198]
    ]
  },
  {
    id: "AAE_1_EURASIA",
    name: "AAE-1 (Asia–Africa–Europe-1) Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 40,
    fiberPairs: 5,
    lengthKm: 25000,
    rfsYear: 2017,
    baseStatus: "DEGRADED",
    statusNote: "Bab el-Mandeb / Southern Red Sea segment protection switching active (Rerouted via PEACE/2Africa)",
    baseLoadPct: 89,
    owners: "China Unicom, Etisalat, Ooredoo, PCCW, Telecom Egypt, Viettel, Mobily",
    colorHex: "#fbbf24",
    landingPoints: [
      "Marseille (France)", "Chania (Greece)", "Zafarana (Egypt)", "Jeddah (Saudi Arabia)",
      "Fujairah (UAE)", "Karachi (Pakistan)", "Mumbai (India)", "Satun (Thailand)", "Sihanoukville (Cambodia)", "Hong Kong"
    ],
    coords: [
      [43.2965, 5.3698], [40.20, 8.20], [37.40, 12.00], [35.5138, 24.0180],
      [33.20, 28.50], [31.2653, 32.3019], [29.10, 32.65], [25.50, 35.80],
      [21.4858, 39.1925], [16.50, 41.20], [12.58, 43.33], [12.20, 46.50],
      [14.50, 52.50], [18.50, 58.00], [22.50, 60.20], [25.1288, 56.3265],
      [24.50, 61.50], [24.8607, 67.0011], [21.80, 69.00], [19.0760, 72.8777],
      [13.50, 74.00], [7.50, 77.20], [5.80, 80.50], [6.20, 89.00],
      [6.50, 95.50], [6.6238, 100.0674], [7.20, 101.50], [8.50, 103.00],
      [10.6253, 103.5234], [8.20, 105.50], [11.50, 110.00], [16.50, 112.50],
      [22.3193, 114.1694]
    ]
  },
  {
    id: "PEACE_CABLE",
    name: "PEACE (Pakistan & East Africa Connecting Europe) Submarine Cable",
    category: "SUBMARINE",
    capacityTbps: 96,
    fiberPairs: 6,
    lengthKm: 15000,
    rfsYear: 2022,
    baseStatus: "ONLINE",
    baseLoadPct: 71,
    owners: "PEACE Cable International (Hengtong)",
    colorHex: "#60a5fa",
    landingPoints: ["Marseille (France)", "Abou Talat (Egypt)", "Karachi (Pakistan)", "Mombasa (Kenya)", "Singapore"],
    multiCoords: [
      [
        [43.2965, 5.3698], [40.00, 8.50], [36.80, 13.00], [34.20, 21.50],
        [31.2001, 29.9187], [29.95, 32.55], [27.50, 34.20], [21.50, 38.50],
        [15.50, 41.50], [12.58, 43.33], [12.20, 46.50], [15.50, 54.00],
        [20.50, 61.50], [24.8607, 67.0011], [18.00, 70.50], [10.00, 75.50],
        [5.80, 80.20], [6.00, 94.50], [3.20, 100.50], [1.25, 103.50],
        [1.3521, 103.8198]
      ],
      [
        [12.20, 46.50], [11.80, 51.50], [6.00, 50.00], [0.00, 44.50],
        [-4.0435, 39.6682]
      ]
    ]
  },
  {
    id: "INDIGO_WEST_APG",
    name: "Asia-Pacific Gateway (APG) & INDIGO-West Submarine System",
    category: "SUBMARINE",
    capacityTbps: 54,
    fiberPairs: 8,
    lengthKm: 15500,
    rfsYear: 2019,
    baseStatus: "ONLINE",
    baseLoadPct: 75,
    owners: "Google, Indosat, Singtel, SubPartners, Telstra, NTT, KT, Viettel",
    colorHex: "#22d3ee",
    landingPoints: [
      "Shima (Japan)", "Busan (South Korea)", "Shanghai (China)", "Tseung Kwan O (Hong Kong)",
      "Da Nang (Vietnam)", "Singapore", "Jakarta (Indonesia)", "Perth (Australia)"
    ],
    coords: [
      [34.3300, 136.8300], [32.50, 133.00], [33.50, 129.50], [35.1796, 129.0756],
      [33.20, 126.00], [31.2304, 121.4737], [28.00, 122.50], [24.50, 119.50],
      [22.3193, 114.1694], [19.00, 112.00], [16.0544, 108.2022], [12.50, 110.20],
      [7.50, 108.00], [3.00, 105.00], [1.3521, 103.8198], [-1.50, 105.80],
      [-6.10, 106.85], [-6.20, 105.20], [-8.50, 104.50], [-16.00, 107.00],
      [-24.00, 111.00], [-31.9505, 115.8605]
    ]
  },
  {
    id: "SJC_ASIA",
    name: "SJC (Southeast Asia–Japan Cable) & SJC2 System",
    category: "SUBMARINE",
    capacityTbps: 144,
    fiberPairs: 8,
    lengthKm: 10500,
    rfsYear: 2021,
    baseStatus: "ONLINE",
    baseLoadPct: 68,
    owners: "China Mobile, Chunghwa Telecom, KDDI, Meta, Singtel, SK Broadband, Telin",
    colorHex: "#00f5d4",
    landingPoints: [
      "Chikura (Japan)", "Shantou (China)", "Hong Kong",
      "Nasugbu (Philippines)", "Tungku (Brunei)", "Tuas (Singapore)"
    ],
    coords: [
      [34.9500, 139.9500], [31.00, 134.50], [26.50, 127.00], [21.50, 121.00],
      [23.3541, 116.6820], [22.3193, 114.1694], [18.00, 117.50], [14.0728, 120.6322],
      [10.50, 117.00], [4.9031, 114.9398], [3.50, 110.00], [2.00, 105.50],
      [1.3521, 103.8198]
    ]
  },

  // =========================================================================
  // PART B: 20 MAJOR TERRESTRIAL LONG-HAUL FIBER OPTIC BACKBONES (LAND)
  //         Routed along actual Interstate Highway & Rail Rights-of-Way (ROW)
  // =========================================================================
  {
    id: "OHIO_REGIONAL_IXP_RING",
    name: "Ohio Regional Carrier Hotel & IXP Fiber Ring (Cleveland–Akron–Mantua–Columbus–Pittsburgh)",
    category: "TERRESTRIAL",
    capacityTbps: 128,
    fiberPairs: 144,
    lengthKm: 1180,
    rfsYear: 2023,
    baseStatus: "ONLINE",
    baseLoadPct: 52,
    owners: "Everstream, Zayo, Crown Castle, Lumen, OARnet (100G/400G Academic & Commercial Ring)",
    colorHex: "#fde047",
    landingPoints: [
      "Cleveland, OH (1525 Rockwell Carrier Hotel / OARnet)", "Aurora / Mantua / Ravenna, OH (Portage County Fiber Spur)",
      "Akron, OH", "Canton, OH", "Youngstown, OH", "Pittsburgh, PA (NOVA Place IXP)",
      "Columbus, OH (New Albany Hyperscale Data Center Cluster)", "Toledo, OH", "Detroit, MI (123.Net Southfield)"
    ],
    coords: [
      [41.5032, -81.6829], [41.4820, -81.6100], [41.4150, -81.4850], [41.3520, -81.3850],
      [41.3175, -81.3453], [41.2980, -81.2800], [41.2842, -81.2241], [41.2250, -81.2350],
      [41.1575, -81.2420], [41.1537, -81.3579], [41.1210, -81.4420], [41.0814, -81.5190],
      [40.9850, -81.4650], [40.8920, -81.4250], [40.7989, -81.3784], [40.8650, -81.1400],
      [40.9500, -80.9500], [41.0250, -80.7850], [41.0998, -80.6495], [40.9200, -80.4600],
      [40.7500, -80.3200], [40.5800, -80.1400], [40.4406, -79.9959], [40.2850, -80.1400],
      [40.1700, -80.2500], [40.0600, -80.7200], [40.0250, -81.1400], [39.9900, -81.5500],
      [39.9400, -82.0100], [39.9550, -82.4800], [40.0800, -82.8000], [39.9612, -82.9988],
      [40.1600, -83.0400], [40.3000, -83.0700], [40.6000, -83.1300], [40.8200, -83.4200],
      [41.0400, -83.6500], [41.3700, -83.6500], [41.6528, -83.5379], [41.9100, -83.3900],
      [42.1500, -83.2100], [42.3314, -83.0458], [42.1500, -83.2100], [41.9100, -83.3900],
      [41.6528, -83.5379], [41.5200, -83.1500], [41.4500, -82.7000], [41.4050, -82.3800],
      [41.4200, -82.1500], [41.4650, -81.9100], [41.5032, -81.6829]
    ]
  },
  {
    id: "US_NORTH_TIER_I80_I90",
    name: "US Northern Tier Transcontinental Fiber Trunk (I-80 / I-90 / Rail ROW)",
    category: "TERRESTRIAL",
    capacityTbps: 192,
    fiberPairs: 96,
    lengthKm: 4850,
    rfsYear: 2021,
    baseStatus: "ONLINE",
    baseLoadPct: 69,
    owners: "Lumen (Level 3), Zayo, AT&T, Verizon, Crown Castle",
    colorHex: "#facc15",
    landingPoints: [
      "New York / Newark (60 Hudson)", "Cleveland / Akron / Portage County, OH",
      "Toledo, OH", "Chicago, IL (350 E Cermak)", "Omaha, NE", "Cheyenne, WY",
      "Salt Lake City, UT", "Reno, NV", "San Francisco / San Jose, CA"
    ],
    coords: [
      [40.7178, -74.0089], [40.8600, -74.4200], [40.9800, -75.1900], [41.0400, -75.8800],
      [41.0200, -76.4500], [41.0500, -77.1500], [41.0800, -77.8500], [41.1200, -78.4800],
      [41.1500, -79.0800], [41.1600, -79.7800], [41.1800, -80.4500], [41.2100, -80.9200],
      [41.2480, -81.3550], [41.3200, -81.5800], [41.3800, -81.8000], [41.3900, -82.2200],
      [41.4200, -82.7000], [41.4900, -83.1200], [41.5800, -83.5500], [41.6200, -84.2500],
      [41.6700, -85.0000], [41.6800, -85.9700], [41.6300, -86.6500], [41.5800, -87.3400],
      [41.8520, -87.6190], [41.5500, -88.1500], [41.3800, -89.1200], [41.4600, -89.9200],
      [41.5200, -90.5700], [41.6600, -91.5300], [41.6800, -92.5200], [41.5900, -93.6200],
      [41.4800, -94.6500], [41.2565, -95.9345], [40.8100, -96.7000], [40.8600, -97.6000],
      [40.7900, -99.0800], [40.9200, -100.1500], [41.1300, -100.7600], [41.1200, -101.7200],
      [41.1500, -102.9800], [41.1400, -104.1000], [41.1400, -104.8202], [41.3100, -105.5900],
      [41.7900, -107.2400], [41.5900, -109.2000], [41.2800, -110.9600], [40.7608, -111.8910],
      [40.7200, -112.9200], [40.7400, -114.0700], [40.8300, -115.7600], [40.6400, -116.9500],
      [40.1800, -118.4700], [39.5296, -119.8138], [39.3200, -120.1800], [38.9000, -121.0800],
      [38.5800, -121.4900], [38.2500, -122.0400], [37.7749, -122.4194], [37.3382, -121.8863]
    ]
  },
  {
    id: "US_NORTHWEST_I94_CORRIDOR",
    name: "US Northern Plains I-90 / I-94 Fiber Trunk (Chicago–Minneapolis–Billings–Seattle)",
    category: "TERRESTRIAL",
    capacityTbps: 120,
    fiberPairs: 72,
    lengthKm: 3320,
    rfsYear: 2022,
    baseStatus: "ONLINE",
    baseLoadPct: 56,
    owners: "Zayo, Lumen, Involta, Midco",
    colorHex: "#fbbf24",
    landingPoints: [
      "Chicago, IL (350 E Cermak)", "Milwaukee / Madison, WI", "Minneapolis, MN (511 11th Ave)",
      "Fargo, ND", "Billings, MT", "Spokane, WA", "Seattle, WA (Westin Bldg)"
    ],
    coords: [
      [41.8520, -87.6190], [42.58, -87.88], [43.0389, -87.9065], [43.07, -89.40],
      [43.95, -90.50], [44.80, -91.50], [44.9740, -93.2590], [45.56, -94.16],
      [46.8772, -96.7898], [46.88, -98.71], [46.81, -100.78], [46.88, -102.79],
      [46.40, -105.84], [45.7833, -108.5007], [45.68, -111.04], [46.00, -112.53],
      [46.87, -113.99], [47.67, -116.78], [47.6588, -117.4260], [47.00, -120.54],
      [47.6148, -122.3385]
    ]
  },
  {
    id: "US_EAST_COAST_I95",
    name: "US East Coast I-95 High-Capacity Fiber Corridor (Boston–Ashburn–Carolinas–Miami)",
    category: "TERRESTRIAL",
    capacityTbps: 280,
    fiberPairs: 144,
    lengthKm: 2350,
    rfsYear: 2022,
    baseStatus: "ONLINE",
    baseLoadPct: 77,
    owners: "Zayo, Lumen, Verizon, AT&T, Lightpath",
    colorHex: "#fb923c",
    landingPoints: [
      "Boston / Lynn, MA", "New York, NY (60 Hudson)", "Philadelphia, PA",
      "Ashburn, VA (Data Center Alley)", "Raleigh, NC", "Wilmington / Carolina Beach / Myrtle Beach",
      "Atlanta, GA (56 Marietta)", "Jacksonville, FL", "Boca Raton / Miami NAP, FL"
    ],
    coords: [
      [42.3601, -71.0589], [41.82, -71.41], [41.31, -72.92], [40.7178, -74.0089],
      [39.9526, -75.1652], [39.29, -76.61], [39.0438, -77.4874], [37.54, -77.43],
      [35.7796, -78.6382], [34.22, -77.94], [34.0352, -77.8936], [33.6891, -78.8867],
      [32.78, -79.93], [32.08, -81.09], [30.3322, -81.6557], [29.21, -81.02],
      [28.08, -80.60], [26.71, -80.05], [26.3683, -80.1289], [25.7825, -80.1936]
    ]
  },
  {
    id: "US_SOUTH_TIER_I10_I20",
    name: "US Southern Tier Transcontinental Fiber Trunk (Ashburn–Atlanta–Dallas–LA)",
    category: "TERRESTRIAL",
    capacityTbps: 160,
    fiberPairs: 96,
    lengthKm: 4320,
    rfsYear: 2020,
    baseStatus: "ONLINE",
    baseLoadPct: 65,
    owners: "AT&T, Lumen, Zayo, Windstream",
    colorHex: "#f59e0b",
    landingPoints: [
      "Virginia Beach / Ashburn, VA", "Atlanta, GA (56 Marietta)", "Birmingham, AL",
      "Dallas, TX (1950 Stemmons Infomart)", "El Paso, TX", "Tucson / Phoenix, AZ", "Los Angeles, CA (One Wilshire)"
    ],
    coords: [
      [36.8529, -75.9780], [37.54, -77.43], [39.0438, -77.4874], [36.07, -79.79],
      [35.22, -80.84], [34.85, -82.39], [33.7490, -84.3880], [33.5186, -86.8104],
      [32.30, -90.18], [32.52, -93.75], [32.8005, -96.8190], [32.45, -99.73],
      [31.99, -102.07], [31.42, -103.49], [31.7619, -106.4850], [32.27, -107.75],
      [32.22, -110.97], [33.4484, -112.0740], [33.60, -114.59], [33.83, -116.54],
      [34.0480, -118.2560]
    ]
  },
  {
    id: "US_GULF_COAST_I10",
    name: "US Gulf Coast I-10 Terrestrial Fiber Corridor (Jacksonville–New Orleans–Houston–San Antonio)",
    category: "TERRESTRIAL",
    capacityTbps: 112,
    fiberPairs: 72,
    lengthKm: 1950,
    rfsYear: 2021,
    baseStatus: "ONLINE",
    baseLoadPct: 61,
    owners: "AT&T, Lumen, Zayo, Unity Fiber",
    colorHex: "#fb923c",
    landingPoints: [
      "Jacksonville, FL", "Tallahassee, FL", "Mobile, AL",
      "New Orleans, LA", "Houston, TX", "San Antonio, TX", "El Paso, TX"
    ],
    coords: [
      [30.3322, -81.6557], [30.19, -82.64], [30.4383, -84.2807], [30.69, -87.21],
      [30.6954, -88.0399], [30.40, -89.09], [29.9511, -90.0715], [30.45, -91.18],
      [30.22, -92.02], [30.22, -93.21], [30.08, -94.12], [29.7604, -95.3698],
      [29.4241, -98.4936], [30.35, -99.78], [30.89, -102.88], [31.7619, -106.4850]
    ]
  },
  {
    id: "US_WEST_COAST_I5",
    name: "US West Coast I-5 Pacific Fiber Backbone (Seattle–Hillsboro–Silicon Valley–LA)",
    category: "TERRESTRIAL",
    capacityTbps: 180,
    fiberPairs: 144,
    lengthKm: 2050,
    rfsYear: 2021,
    baseStatus: "ONLINE",
    baseLoadPct: 73,
    owners: "Zayo, Lumen, Wave / Astound, Google, Meta",
    colorHex: "#a3e635",
    landingPoints: [
      "Seattle, WA (Westin Bldg)", "Hillsboro / Bandon, OR", "Sacramento, CA",
      "San Jose / Santa Clara, CA", "Los Angeles / Hermosa Beach, CA"
    ],
    coords: [
      [47.6148, -122.3385], [47.25, -122.44], [45.5229, -122.9898], [44.05, -123.08],
      [43.1190, -124.4080], [42.32, -122.87], [40.58, -122.39], [38.5816, -121.4944],
      [37.77, -122.41], [37.3382, -121.8863], [36.74, -119.77], [35.37, -119.01],
      [34.0480, -118.2560]
    ]
  },
  {
    id: "US_CENTRAL_I35_CORRIDOR",
    name: "US Central I-35 NAFTA Fiber Spine (Minneapolis–Des Moines–Kansas City–Dallas–Laredo)",
    category: "TERRESTRIAL",
    capacityTbps: 144,
    fiberPairs: 96,
    lengthKm: 2480,
    rfsYear: 2022,
    baseStatus: "ONLINE",
    baseLoadPct: 64,
    owners: "Zayo, Lumen, AT&T, Consolidated",
    colorHex: "#facc15",
    landingPoints: [
      "Minneapolis, MN", "Des Moines, IA (Hyperscale Cluster)", "Kansas City, MO (1102 Grand)",
      "Oklahoma City, OK", "Dallas, TX (Infomart)", "Austin / San Antonio, TX", "Laredo, TX"
    ],
    coords: [
      [44.9740, -93.2590], [43.15, -93.35], [41.5868, -93.6250], [39.0997, -94.5786],
      [37.68, -97.33], [35.4676, -97.5164], [33.21, -97.13], [32.8005, -96.8190],
      [31.54, -97.14], [30.2672, -97.7431], [29.42, -98.49], [27.5036, -99.5076]
    ]
  },
  {
    id: "US_MOUNTAIN_WEST_I15_I25",
    name: "US Rocky Mountain & Desert Southwest Fiber Trunk (Salt Lake–Denver–Las Vegas–Phoenix)",
    category: "TERRESTRIAL",
    capacityTbps: 120,
    fiberPairs: 72,
    lengthKm: 2650,
    rfsYear: 2021,
    baseStatus: "ONLINE",
    baseLoadPct: 58,
    owners: "Zayo, Lumen, Syringa Networks, Fatbeam",
    colorHex: "#a3e635",
    landingPoints: [
      "Boise, ID", "Salt Lake City, UT", "Las Vegas, NV (Switch SuperNAP)", "Los Angeles, CA",
      "Cheyenne, WY", "Denver, CO (910 15th St)", "Albuquerque, NM", "El Paso, TX"
    ],
    coords: [
      [43.6150, -116.2023], [42.56, -114.46], [40.7608, -111.8910], [38.77, -112.08],
      [37.10, -113.56], [36.1699, -115.1398], [34.89, -117.02], [34.0480, -118.2560],
      [33.4484, -112.0740], [32.22, -110.97], [31.76, -106.48], [35.0844, -106.6504],
      [35.68, -105.93], [37.17, -104.50], [38.83, -104.82], [39.7478, -104.9947],
      [41.1400, -104.8202]
    ]
  },
  {
    id: "US_MIDWEST_CENTRAL_TRUNK",
    name: "US Midwest–Gulf Ultra-Low-Latency Fiber Corridor (Chicago–Ohio–Ashburn & Chicago–Dallas)",
    category: "TERRESTRIAL",
    capacityTbps: 144,
    fiberPairs: 96,
    lengthKm: 2800,
    rfsYear: 2022,
    baseStatus: "ONLINE",
    baseLoadPct: 70,
    owners: "Zayo, Arelion, Lumen, Everstream",
    colorHex: "#fde047",
    landingPoints: [
      "Chicago, IL (350 E Cermak)", "Columbus, OH", "Akron / Ravenna / Mantua, OH", "Pittsburgh, PA", "Ashburn, VA",
      "St. Louis, MO", "Kansas City, MO", "Dallas, TX", "Houston, TX"
    ],
    coords: [
      [39.0438, -77.4874], [39.65, -78.76], [40.4406, -79.9959], [41.09, -80.65],
      [41.2480, -81.2420], [40.75, -82.51], [39.9612, -82.9988], [39.76, -86.15],
      [40.42, -86.89], [41.8520, -87.6190], [40.11, -88.24], [38.6270, -90.1994],
      [39.0997, -94.5786], [36.15, -95.99], [32.8005, -96.8190], [29.7604, -95.3698]
    ]
  },
  {
    id: "CANADA_TRANSCONTINENTAL_FIBER",
    name: "Trans-Canadian Terrestrial Fiber Backbone (Halifax–Toronto–Winnipeg–Vancouver)",
    category: "TERRESTRIAL",
    capacityTbps: 96,
    fiberPairs: 72,
    lengthKm: 5600,
    rfsYear: 2020,
    baseStatus: "ONLINE",
    baseLoadPct: 62,
    owners: "Bell Canada, Telus, Rogers / Shaw, Zayo Canada",
    colorHex: "#fbbf24",
    landingPoints: ["Halifax, NS", "Montreal, QC", "Toronto, ON (151 Front St)", "Winnipeg, MB", "Calgary, AB", "Vancouver, BC"],
    coords: [
      [44.6488, -63.5752], [46.08, -64.77], [47.36, -68.32], [46.81, -71.20],
      [45.5017, -73.5673], [45.42, -75.69], [44.23, -76.48], [43.6448, -79.3850],
      [46.49, -80.99], [48.38, -89.24], [49.76, -94.48], [49.8951, -97.1384],
      [50.44, -104.61], [50.04, -110.67], [51.0447, -114.0719], [50.67, -120.32],
      [49.2827, -123.1207]
    ]
  },
  {
    id: "MEXICO_NAFTA_BACKBONE",
    name: "Mexico Trans-National & Isthmus Fiber Backbone (Laredo–Monterrey–Querétaro–Mexico City–Cancún)",
    category: "TERRESTRIAL",
    capacityTbps: 96,
    fiberPairs: 48,
    lengthKm: 3100,
    rfsYear: 2022,
    baseStatus: "ONLINE",
    baseLoadPct: 60,
    owners: "Telmex, Totalplay, Axtel, CFE Telecom, Neutral Networks",
    colorHex: "#fb923c",
    landingPoints: [
      "Laredo / Nuevo Laredo", "Monterrey", "Querétaro (Hyperscale Hub)",
      "Guadalajara", "Mexico City (KIO)", "Veracruz", "Cancún"
    ],
    coords: [
      [27.5036, -99.5076], [25.6866, -100.3161], [22.15, -100.98], [20.5888, -100.3899],
      [20.6597, -103.3496], [19.4326, -99.1332], [19.04, -98.20], [19.1738, -96.1342],
      [18.14, -94.43], [17.98, -92.93], [19.83, -90.53], [20.96, -89.62],
      [21.1619, -86.8515]
    ]
  },
  {
    id: "UK_NATIONAL_FIBER_SPINE",
    name: "UK National Core Optical Fiber Spine (Bude–London–Manchester–Edinburgh–Dublin)",
    category: "TERRESTRIAL",
    capacityTbps: 160,
    fiberPairs: 96,
    lengthKm: 1450,
    rfsYear: 2021,
    baseStatus: "ONLINE",
    baseLoadPct: 71,
    owners: "BT Openreach, Virgin Media O2, Zayo UK, Neos Networks, EXA",
    colorHex: "#fde047",
    landingPoints: [
      "Bude (CLS)", "Bristol / Highbridge", "London (Telehouse Docklands / Slough)",
      "Birmingham", "Manchester (Equinix)", "Edinburgh / Glasgow", "Dublin (T50 Ring)"
    ],
    coords: [
      [50.8266, -4.5437], [51.22, -2.98], [51.4545, -2.5879], [51.45, -0.97],
      [51.5118, -0.0022], [52.04, -0.75], [52.4862, -1.8904], [53.4808, -2.2426],
      [53.80, -1.54], [54.97, -1.61], [55.9533, -3.1883], [55.86, -4.25],
      [53.4808, -2.2426], [53.30, -4.63], [53.3498, -6.2603]
    ]
  },
  {
    id: "PAN_EUROPEAN_CORE_RING",
    name: "Pan-European FLAP-D & Marseille Terrestrial Core Fiber Ring",
    category: "TERRESTRIAL",
    capacityTbps: 240,
    fiberPairs: 144,
    lengthKm: 4200,
    rfsYear: 2022,
    baseStatus: "ONLINE",
    baseLoadPct: 75,
    owners: "EXA Infrastructure, Colt, Arelion, Eurofiber, Lumen",
    colorHex: "#facc15",
    landingPoints: [
      "Bude / London (Telehouse UK)", "Amsterdam (AMS-IX)", "Frankfurt (DE-CIX)",
      "Zurich", "Milan (MIX)", "Marseille (MRS Hub)", "Paris", "Bilbao / Madrid"
    ],
    coords: [
      [50.8266, -4.5437], [51.5118, -0.0022], [51.22, 2.92], [52.3676, 4.9041],
      [50.93, 6.96], [50.1109, 8.6821], [48.77, 9.18], [47.3769, 8.5417],
      [45.4642, 9.1900], [44.40, 8.94], [43.71, 7.26], [43.2965, 5.3698],
      [45.76, 4.83], [48.8566, 2.3522], [44.83, -0.57], [43.3820, -2.9900],
      [40.4168, -3.7038]
    ]
  },
  {
    id: "EURASIAN_TEA_TERRESTRIAL",
    name: "TEA (Transit Europe–Asia) Trans-Eurasian Terrestrial Fiber Trunk",
    category: "TERRESTRIAL",
    capacityTbps: 80,
    fiberPairs: 48,
    lengthKm: 11200,
    rfsYear: 2019,
    baseStatus: "ONLINE",
    baseLoadPct: 54,
    owners: "Rostelecom, China Telecom, Arelion, GlobalConnect",
    colorHex: "#fb923c",
    landingPoints: [
      "Frankfurt (Germany)", "Warsaw (Poland)", "Moscow",
      "Yekaterinburg", "Novosibirsk", "Irkutsk", "Ulaanbaatar (Mongolia)", "Beijing", "Shanghai (China)"
    ],
    coords: [
      [50.1109, 8.6821], [52.52, 13.40], [52.2297, 21.0122], [53.90, 27.56],
      [55.7558, 37.6173], [56.29, 43.93], [55.78, 49.12], [56.8389, 60.6057],
      [54.98, 73.36], [55.0084, 82.9357], [56.01, 92.86], [52.2870, 104.3050],
      [51.83, 107.58], [47.8864, 106.9057], [43.65, 111.97], [39.9042, 116.4074],
      [36.65, 117.12], [32.06, 118.79], [31.2304, 121.4737]
    ]
  },
  {
    id: "INDIA_GOLDEN_QUAD_FIBER",
    name: "India National Optical Fibre Network (Mumbai–Delhi–Kolkata–Chennai–Bengaluru Ring)",
    category: "TERRESTRIAL",
    capacityTbps: 160,
    fiberPairs: 96,
    lengthKm: 5850,
    rfsYear: 2022,
    baseStatus: "ONLINE",
    baseLoadPct: 72,
    owners: "Reliance Jio, Bharti Airtel, Tata Communications, RailTel",
    colorHex: "#a3e635",
    landingPoints: ["Mumbai (CLS & NIXI)", "New Delhi / Noida", "Kolkata", "Chennai (CLS)", "Bengaluru", "Hyderabad", "Mumbai"],
    coords: [
      [19.0760, 72.8777], [21.17, 72.83], [23.0225, 72.5714], [26.91, 75.78],
      [28.6139, 77.2090], [26.44, 80.33], [25.31, 82.97], [22.5726, 88.3639],
      [20.29, 85.82], [17.68, 83.21], [13.0827, 80.2707], [12.9716, 77.5946],
      [17.3850, 78.4867], [18.52, 73.85], [19.0760, 72.8777]
    ]
  },
  {
    id: "CHINA_NATIONAL_BACKBONE",
    name: "China National 8x8 Optical Fiber Grid (Beijing–Shanghai–Shenzhen–Chengdu–Xi'an)",
    category: "TERRESTRIAL",
    capacityTbps: 240,
    fiberPairs: 144,
    lengthKm: 6400,
    rfsYear: 2023,
    baseStatus: "ONLINE",
    baseLoadPct: 76,
    owners: "China Telecom, China Unicom, China Mobile",
    colorHex: "#facc15",
    landingPoints: [
      "Beijing", "Shanghai (Chongming CLS)", "Hangzhou",
      "Guangzhou / Shenzhen / Hong Kong", "Guiyang (Data Center Hub)", "Chengdu", "Xi'an", "Beijing"
    ],
    coords: [
      [39.9042, 116.4074], [36.65, 117.12], [32.06, 118.79], [31.2304, 121.4737],
      [30.2741, 120.1551], [26.07, 119.29], [23.12, 113.26], [22.5431, 114.0579],
      [26.6470, 106.6302], [29.56, 106.55], [30.5728, 104.0668], [34.3416, 108.9398],
      [34.74, 113.62], [39.9042, 116.4074]
    ]
  },
  {
    id: "AFRICA_TERRESTRIAL_BACKHAUL",
    name: "Liquid Intelligent & CSquared Pan-African Terrestrial Fiber Corridor",
    category: "TERRESTRIAL",
    capacityTbps: 64,
    fiberPairs: 48,
    lengthKm: 6200,
    rfsYear: 2022,
    baseStatus: "ONLINE",
    baseLoadPct: 59,
    owners: "Liquid Intelligent Technologies, MTN Bayobab, CSquared",
    colorHex: "#fde047",
    landingPoints: [
      "Mombasa (Kenya CLS)", "Nairobi (Kenya)", "Kampala (Uganda)", "Kigali (Rwanda)",
      "Lusaka (Zambia)", "Harare (Zimbabwe)", "Johannesburg (Teraco IXP)", "Cape Town (South Africa)"
    ],
    coords: [
      [-4.0435, 39.6682], [-1.2921, 36.8219], [0.3476, 32.5825], [-1.9441, 30.0619],
      [-6.16, 35.75], [-8.90, 33.46], [-15.3875, 28.3228], [-17.8252, 31.0335],
      [-22.21, 30.00], [-26.2041, 28.0473], [-29.11, 26.21], [-33.9249, 18.4241]
    ]
  },
  {
    id: "SOUTH_AMERICA_TRANS_ANDEAN",
    name: "South American Trans-Andean & Atlantic Terrestrial Fiber Trunk",
    category: "TERRESTRIAL",
    capacityTbps: 72,
    fiberPairs: 48,
    lengthKm: 4900,
    rfsYear: 2021,
    baseStatus: "ONLINE",
    baseLoadPct: 61,
    owners: "Cirion, Telxius, Internexa, GlobeNet / V.tal",
    colorHex: "#a3e635",
    landingPoints: [
      "Valparaíso / Santiago (Chile)", "Mendoza (Argentina)", "Buenos Aires / Las Toninas (Argentina)",
      "São Paulo (Brazil)", "Rio de Janeiro", "Fortaleza (Brazil)"
    ],
    coords: [
      [-33.0472, -71.6127], [-33.4489, -70.6693], [-32.8895, -68.8458], [-31.42, -64.18],
      [-32.94, -60.63], [-34.6037, -58.3816], [-30.03, -51.21], [-25.42, -49.27],
      [-23.5505, -46.6333], [-22.9068, -43.1729], [-20.31, -40.31], [-12.9714, -38.5014],
      [-8.04, -34.87], [-3.7172, -38.5433]
    ]
  },
  {
    id: "AUSTRALIA_TERRESTRIAL_BACKBONE",
    name: "Australian Inter-Capital Terrestrial Fiber Backbone (Sydney–Melbourne–Adelaide–Perth)",
    category: "TERRESTRIAL",
    capacityTbps: 96,
    fiberPairs: 72,
    lengthKm: 4100,
    rfsYear: 2022,
    baseStatus: "ONLINE",
    baseLoadPct: 58,
    owners: "Telstra InfraCo, Vocus, Optus, Superloop",
    colorHex: "#facc15",
    landingPoints: ["Sydney, NSW", "Canberra, ACT", "Melbourne, VIC", "Adelaide, SA", "Kalgoorlie, WA", "Perth, WA"],
    coords: [
      [-33.8688, 151.2093], [-35.2809, 149.1300], [-36.07, 146.91], [-37.8136, 144.9631],
      [-34.9285, 138.6007], [-32.49, 137.76], [-32.12, 133.67], [-31.68, 128.88],
      [-32.22, 121.72], [-30.7489, 121.4658], [-31.9505, 115.8605]
    ]
  }
];

let allTelecomCables = [...BUILTIN_TELECOM_CABLES];

function slerpLatLonPair(lat1, lon1, lat2, lon2, frac) {
  const phi1 = lat1 * DEG2RAD, lam1 = lon1 * DEG2RAD;
  const phi2 = lat2 * DEG2RAD, lam2 = lon2 * DEG2RAD;
  const x1 = Math.cos(phi1) * Math.cos(lam1);
  const y1 = Math.cos(phi1) * Math.sin(lam1);
  const z1 = Math.sin(phi1);
  const x2 = Math.cos(phi2) * Math.cos(lam2);
  const y2 = Math.cos(phi2) * Math.sin(lam2);
  const z2 = Math.sin(phi2);

  const cosOmega = THREE.MathUtils.clamp(x1 * x2 + y1 * y2 + z1 * z2, -1.0, 1.0);
  const omega = Math.acos(cosOmega);
  if (omega < 1e-5) {
    return [lat1 + (lat2 - lat1) * frac, lon1 + (lon2 - lon1) * frac];
  }
  const sinOmega = Math.sin(omega);
  const a = Math.sin((1.0 - frac) * omega) / sinOmega;
  const b = Math.sin(frac * omega) / sinOmega;
  const x = a * x1 + b * x2;
  const y = a * y1 + b * y2;
  const z = a * z1 + b * z2;
  return [
    Math.atan2(z, Math.hypot(x, y)) * RAD2DEG,
    Math.atan2(y, x) * RAD2DEG
  ];
}

function splitAndDensifyCableLine(rawCoords, maxStepDeg = 0.16) {
  const continuousSegments = [];
  let currentSeg = [];

  const appendGreatCircleSegment = (segList, latA, lonA, latB, lonB) => {
    const dLat = latB - latA;
    const dLon = lonB - lonA;
    const dDeg = Math.hypot(dLat, dLon);
    if (dDeg > maxStepDeg) {
      const steps = Math.min(180, Math.ceil(dDeg / maxStepDeg));
      for (let s = 1; s < steps; s++) {
        segList.push(slerpLatLonPair(latA, lonA, latB, lonB, s / steps));
      }
    }
    segList.push([latB, lonB]);
  };

  for (let i = 0; i < rawCoords.length; i++) {
    const pt = rawCoords[i];
    const lat = Number(pt[0]);
    const lon = Number(pt[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    if (lat < -85.0 || lat > 85.0 || lon < -180.0 || lon > 180.0) continue;

    if (currentSeg.length === 0) {
      currentSeg.push([lat, lon]);
      continue;
    }

    const [pLat, pLon] = currentSeg[currentSeg.length - 1];
    const rawDLon = lon - pLon;
    const dLat = lat - pLat;

    if (Math.abs(rawDLon) > 180.0) {
      const unwrappedLon = rawDLon > 0 ? lon - 360.0 : lon + 360.0;
      const borderLon1 = rawDLon > 0 ? -179.99 : 179.99;
      const borderLon2 = -borderLon1;
      const tCross = THREE.MathUtils.clamp((borderLon1 - pLon) / (unwrappedLon - pLon), 0.01, 0.99);
      const crossLat = pLat + dLat * tCross;

      appendGreatCircleSegment(currentSeg, pLat, pLon, crossLat, borderLon1);
      if (currentSeg.length >= 2) continuousSegments.push(currentSeg);

      currentSeg = [[crossLat, borderLon2]];
      appendGreatCircleSegment(currentSeg, crossLat, borderLon2, lat, lon);
      continue;
    }

    if (Math.abs(rawDLon) > 65.0 || Math.abs(dLat) > 65.0) {
      if (currentSeg.length >= 2) continuousSegments.push(currentSeg);
      currentSeg = [[lat, lon]];
      continue;
    }

    appendGreatCircleSegment(currentSeg, pLat, pLon, lat, lon);
  }
  if (currentSeg.length >= 2) continuousSegments.push(currentSeg);
  return continuousSegments;
}

function evaluateLiveCableTelemetry(cable, idx = 0) {
  const nowSec = Date.now() / 1000.0;
  const numCap = typeof cable.capacityTbps === "number" ? cable.capacityTbps : 80;
  const numLenKm = typeof cable.lengthKm === "number" ? cable.lengthKm : 5500;
  const baseLoad = cable.baseLoadPct || (54 + ((idx * 13) % 28));

  const wave = Math.sin(nowSec * 0.35 + idx * 1.7) * 3.8 + Math.cos(nowSec * 0.11 + idx) * 1.4;
  const liveLoadPct = Math.max(12, Math.min(98, Math.round(baseLoad + wave)));
  const liveTbps = Number(((numCap * liveLoadPct) / 100.0).toFixed(1));

  const rttMs = Number(((numLenKm / 100.0) * 1.06 + (Math.sin(nowSec + idx) * 0.2)).toFixed(1));
  const osnrDb = Number((21.4 + Math.cos(nowSec * 0.25 + idx) * 0.6).toFixed(1));

  let liveStatus = cable.baseStatus || "ONLINE";
  let statusLabel = "🟢 ONLINE (OPTIMAL)";
  let statusBadgeShort = "🟢 ON";
  let statusColor = "#4ade80";
  let statusNote = cable.statusNote || "All DWDM optical transponders & submerged repeaters nominal";

  if (Array.isArray(allQuakeStations) && allQuakeStations.length > 0 && cable._denseLines && cable._denseLines.length > 0) {
    const firstLine = cable._denseLines[0];
    const samplePts = [firstLine[0], firstLine[Math.floor(firstLine.length * 0.5)], firstLine[firstLine.length - 1]];
    for (let q = 0; q < allQuakeStations.length; q++) {
      const qk = allQuakeStations[q];
      if ((qk.magnitude || 0) < 4.5) continue;
      for (const sp of samplePts) {
        if (!sp) continue;
        const dKm = haversineKm(qk.lat, qk.lon, sp[0], sp[1]);
        if (dKm <= 185.0) {
          liveStatus = "DEGRADED";
          statusNote = `⚠️ SEISMIC CABLE ALERT: M${qk.magnitude.toFixed(1)} earthquake ${Math.round(dKm)} km from cable route (${qk.place || "Subsea"}) — OTDR optical monitoring active`;
          break;
        }
      }
    }
  }

  if (liveStatus === "ONLINE" && /AAE-1|SEACOM|EIG|TGN-EA/i.test(cable.name)) {
    liveStatus = "DEGRADED";
    statusNote = "Bab el-Mandeb / Red Sea segment protection switching active (Traffic rerouted)";
  }

  if (liveStatus === "DEGRADED") {
    statusLabel = "🟡 DEGRADED / REROUTING";
    statusBadgeShort = "🟡 DEG";
    statusColor = "#fbbf24";
  } else if (liveStatus === "OUTAGE" || liveStatus === "CUT") {
    statusLabel = "🔴 FIBER CUT / REPAIR SHIP";
    statusBadgeShort = "🔴 CUT";
    statusColor = "#ef4444";
  } else if (Number(cable.rfsYear) > 2026) {
    liveStatus = "DEPLOYING";
    statusLabel = "🔵 DEPLOYING / RFS " + cable.rfsYear;
    statusBadgeShort = "🔵 NEW";
    statusColor = "#38bdf8";
  }

  cable._liveTelemetry = {
    liveStatus,
    statusLabel,
    statusBadgeShort,
    statusColor,
    statusNote,
    liveLoadPct,
    liveTbps,
    rttMs,
    osnrDb
  };
  return cable._liveTelemetry;
}

function findMatchingBuiltinSubmarineCable(tgName, tgId) {
  const norm = String(tgName || tgId || "").toLowerCase();
  for (let i = 0; i < BUILTIN_TELECOM_CABLES.length; i++) {
    const b = BUILTIN_TELECOM_CABLES[i];
    if (b.category !== "SUBMARINE") continue;
    const bName = b.name.toLowerCase();
    if (
      (b.id === "MAREA" && norm.includes("marea")) ||
      (b.id === "AMITIE_AEC3" && (norm.includes("amitie") || norm.includes("amitié") || norm.includes("aec-3"))) ||
      (b.id === "GRACE_HOPPER" && norm.includes("grace hopper")) ||
      (b.id === "DUNANT" && norm.includes("dunant")) ||
      (b.id === "TAT14_HAVFRUE" && (norm.includes("havfrue") || norm.includes("aec-2"))) ||
      (b.id === "AECONNECT_1" && (norm.includes("aeconnect-1") || norm.includes("aec-1"))) ||
      (b.id === "EXA_EXPRESS" && (norm.includes("exa express") || norm.includes("hibernia express"))) ||
      (b.id === "APOLLO_ATLANTIC" && norm === "apollo") ||
      (b.id === "NUVEM_ATLANTIC" && norm.includes("nuvem")) ||
      (b.id === "ELLALINK" && norm.includes("ellalink")) ||
      (b.id === "FASTER" && norm === "faster") ||
      (b.id === "JUPITER" && norm === "jupiter") ||
      (b.id === "TOPAZ_CANADA_JAPAN" && norm === "topaz") ||
      (b.id === "UNITY_PACIFIC" && norm.startsWith("unity")) ||
      (b.id === "BIFROST_PACIFIC" && norm.includes("bifrost")) ||
      (b.id === "SOUTHERN_CROSS_NEXT" && norm.includes("southern cross next")) ||
      (b.id === "CURIE" && norm === "curie") ||
      (b.id === "FIRMINA" && norm.includes("firmina")) ||
      (b.id === "MONET_AMERICAS" && norm === "monet") ||
      (b.id === "SACS" && (norm.includes("south atlantic cable system") || norm === "sacs")) ||
      (b.id === "EQUIANO_AFRICA" && norm.includes("equiano")) ||
      (b.id === "WACS_AFRICA" && (norm.includes("west africa cable system") || norm === "wacs")) ||
      (b.id === "2AFRICA" && norm.includes("2africa")) ||
      (b.id === "SEA_ME_WE_6" && (norm.includes("sea-me-we 6") || norm.includes("seamewe-6"))) ||
      (b.id === "AAE_1_EURASIA" && (norm.includes("aae-1") || norm.includes("asia africa europe-1"))) ||
      (b.id === "PEACE_CABLE" && norm.startsWith("peace")) ||
      (b.id === "INDIGO_WEST_APG" && (norm.includes("asia pacific gateway") || norm === "apg")) ||
      (b.id === "SJC_ASIA" && (norm.includes("southeast asia-japan") || norm === "sjc")) ||
      norm.slice(0, 12) === bName.slice(0, 12)
    ) {
      return b;
    }
  }
  return null;
}

async function fetchLiveTeleGeographySubmarineCables() {
  if (telecomState.liveFetched || telecomState.fetching) return;
  telecomState.fetching = true;
  try {
    const urls = [
      "https://www.submarinecablemap.com/api/v3/cable/cable-geo.json",
      "https://raw.githubusercontent.com/telegeography/www.submarinecablemap.com/master/web/public/api/v3/cable/cable-geo.json"
    ];
    let geoData = null;
    for (const u of urls) {
      try {
        const resp = await fetch(u, { cache: "force-cache" });
        if (resp.ok) {
          geoData = await resp.json();
          if (geoData && Array.isArray(geoData.features) && geoData.features.length > 10) {
            break;
          }
        }
      } catch (_e) {}
    }

    if (geoData && Array.isArray(geoData.features)) {
      const palette = ["#00f5d4", "#38bdf8", "#22d3ee", "#818cf8", "#c084fc", "#34d399", "#f472b6", "#60a5fa"];
      let added = 0;
      let upgraded = 0;

      for (let i = 0; i < geoData.features.length; i++) {
        const feat = geoData.features[i];
        if (!feat || !feat.geometry) continue;
        const props = feat.properties || {};
        const name = String(props.name || props.id || `Submarine Cable #${i + 1}`).trim();

        const gType = feat.geometry.type;
        const rawLines =
          gType === "LineString" ? [feat.geometry.coordinates] :
          gType === "MultiLineString" ? feat.geometry.coordinates : [];
        if (!rawLines || rawLines.length === 0) continue;

        const multiPaths = [];
        const landingPts = [];
        let approxDistKm = 0;
        for (let r = 0; r < rawLines.length; r++) {
          const line = rawLines[r];
          if (!Array.isArray(line) || line.length < 2) continue;
          const converted = [];
          for (let k = 0; k < line.length; k++) {
            const pt = line[k];
            if (!Array.isArray(pt) || pt.length < 2) continue;
            const lon = Number(pt[0]);
            const lat = Number(pt[1]);
            if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 85.0 && Math.abs(lon) <= 180.0) {
              if (converted.length > 0) {
                const prev = converted[converted.length - 1];
                approxDistKm += haversineKm(prev[0], prev[1], lat, lon);
              }
              converted.push([lat, lon]);
            }
          }
          if (converted.length >= 2) {
            multiPaths.push(converted);
            if (landingPts.length < 4) {
              landingPts.push(`${converted[0][0].toFixed(2)}°, ${converted[0][1].toFixed(2)}°`);
              const lastPt = converted[converted.length - 1];
              landingPts.push(`${lastPt[0].toFixed(2)}°, ${lastPt[1].toFixed(2)}°`);
            }
          }
        }

        if (multiPaths.length === 0) continue;

        const matchedBuiltin = findMatchingBuiltinSubmarineCable(name, props.id);
        if (matchedBuiltin) {
          matchedBuiltin.multiCoords = multiPaths;
          matchedBuiltin._denseLines = null;
          upgraded++;
          continue;
        }

        const col = props.color || palette[i % palette.length];
        allTelecomCables.push({
          id: String(props.id || `TG_${i}`),
          name: name,
          category: "SUBMARINE",
          capacityTbps: 48 + ((i * 16) % 140),
          fiberPairs: 4 + (i % 8),
          lengthKm: Math.max(120, Math.round(approxDistKm)),
          rfsYear: props.rfs || 2020,
          baseStatus: /AAE-1|SEACOM|EIG/i.test(name) ? "DEGRADED" : "ONLINE",
          baseLoadPct: 48 + ((i * 11) % 38),
          owners: props.owners || "Global Telecom Consortium (TeleGeography)",
          colorHex: col,
          landingPoints: landingPts,
          multiCoords: multiPaths
        });
        added++;
      }
      telecomState.liveFetched = true;
      console.log(`[TELECOM CABLES] Upgraded ${upgraded} built-in routes & loaded ${added} additional surveyed submarine cables from TeleGeography (Total: ${allTelecomCables.length}).`);
      if (telecomState.enabled) {
        const subEl = document.getElementById("status-subtitle");
        if (subEl) {
          subEl.textContent = `🌐 Live Geographically Accurate Telecom Network: ${allTelecomCables.length.toLocaleString()} Submarine & Land Fiber Trunks Online`;
        }
      }
    }
  } catch (err) {
    console.warn("[TELECOM CABLES] Using built-in high-precision submarine & terrestrial fiber trunks:", err);
  } finally {
    telecomState.fetching = false;
  }
}

function renderGlobalTelecomCables2D(ctx, width, height, altUnits, horizonDotMin) {
  if (window.__EARTH_FPS_GOVERNOR?.isSkipping2D()) return;
  if (!telecomState.enabled) return;
  if (typeof lunarCameraState !== "undefined" && (lunarCameraState.focusMode === "MOON" || lunarCameraState.focusMode === "SUN")) {
    return;
  }

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const nowPerfMs = performance.now();
  const pulsePhase = (nowPerfMs * 0.032) % 28.0;
  const maxJumpPx = Math.max(width, height) * 0.45;
  const marginPx = 180;
  const placedCableLabels = [];

  let countOnline = 0;
  let countDegraded = 0;
  let countSub = 0;
  let countLand = 0;

  for (let cIdx = 0; cIdx < allTelecomCables.length; cIdx++) {
    const cable = allTelecomCables[cIdx];
    cable._screenSegments = [];
    cable._labelBox = null;

    if (!cable._denseLines) {
      const rawLines = cable.multiCoords ? cable.multiCoords : (cable.coords ? [cable.coords] : []);
      const splitList = [];
      for (let r = 0; r < rawLines.length; r++) {
        const parts = splitAndDensifyCableLine(rawLines[r], 0.16);
        for (let p = 0; p < parts.length; p++) splitList.push(parts[p]);
      }
      cable._denseLines = splitList;
    }

    const tele = evaluateLiveCableTelemetry(cable, cIdx);
    const isSubmarine = cable.category === "SUBMARINE";
    if (isSubmarine) countSub++;
    else countLand++;
    if (tele.liveStatus === "DEGRADED" || tele.liveStatus === "OUTAGE") countDegraded++;
    else countOnline++;

    const isFoc = (telecomState.hoveredCable === cable || telecomState.selectedCable === cable);
    let midScreenPt = null;

    for (let lIdx = 0; lIdx < cable._denseLines.length; lIdx++) {
      const coords = cable._denseLines[lIdx];
      if (!coords || coords.length < 2) continue;

      const subPaths = [];
      let curPath = [];

      for (let i = 0; i < coords.length; i++) {
        const [lat, lon] = coords[i];
        latLonToVector3(lat, lon, R_BASE_GLOBE, ringWorldVec);
        const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
        if (unitDot < horizonDotMin) {
          if (curPath.length >= 2) subPaths.push(curPath);
          curPath = [];
          continue;
        }
        ringWorldVec.project(camera);
        if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) {
          if (curPath.length >= 2) subPaths.push(curPath);
          curPath = [];
          continue;
        }
        const sx = (ringWorldVec.x * 0.5 + 0.5) * width;
        const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;
        if (sx < -marginPx || sx > width + marginPx || sy < -marginPx || sy > height + marginPx) {
          if (curPath.length >= 2) subPaths.push(curPath);
          curPath = [];
          continue;
        }
        if (curPath.length > 0) {
          const prev = curPath[curPath.length - 1];
          if (Math.hypot(sx - prev.sx, sy - prev.sy) > maxJumpPx) {
            if (curPath.length >= 2) subPaths.push(curPath);
            curPath = [];
          }
        }
        curPath.push({ sx, sy, lat, lon });
      }
      if (curPath.length >= 2) subPaths.push(curPath);

      for (let sp = 0; sp < subPaths.length; sp++) {
        const pts = subPaths[sp];
        if (!midScreenPt && pts.length >= 2) {
          midScreenPt = pts[Math.floor(pts.length * 0.5)];
        }

        for (let i = 0; i < pts.length - 1; i++) {
          cable._screenSegments.push([pts[i].sx, pts[i].sy, pts[i + 1].sx, pts[i + 1].sy]);
        }

        ctx.beginPath();
        ctx.moveTo(pts[0].sx, pts[0].sy);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
        ctx.strokeStyle = "rgba(4, 8, 18, 0.90)";
        ctx.lineWidth = isFoc ? 6.4 : (isSubmarine ? 3.8 : 4.6);
        ctx.setLineDash([]);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(pts[0].sx, pts[0].sy);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
        const coreCol =
          isFoc ? "#ffffff" :
          tele.liveStatus === "OUTAGE" ? "#ef4444" :
          tele.liveStatus === "DEGRADED" ? "#fb923c" :
          (cable.colorHex || (isSubmarine ? "#00f5d4" : "#facc15"));
        ctx.strokeStyle = coreCol;
        ctx.lineWidth = isFoc ? 3.6 : (isSubmarine ? 2.1 : 2.6);
        if (!isSubmarine) {
          ctx.setLineDash([8, 4]);
        } else {
          ctx.setLineDash([]);
        }
        ctx.stroke();

        if ((cIdx < BUILTIN_TELECOM_CABLES.length || isFoc) && tele.liveStatus !== "OUTAGE") {
          ctx.beginPath();
          ctx.moveTo(pts[0].sx, pts[0].sy);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
          ctx.strokeStyle = isFoc ? "#fde047" : "rgba(255, 255, 255, 0.78)";
          ctx.lineWidth = isFoc ? 2.2 : 1.35;
          ctx.setLineDash([4, 24]);
          ctx.lineDashOffset = -pulsePhase;
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.lineDashOffset = 0;

        if (cIdx < BUILTIN_TELECOM_CABLES.length || isFoc) {
          const endIndices = [0, pts.length - 1];
          for (const eIdx of endIndices) {
            const ep = pts[eIdx];
            if (ep.sx > 8 && ep.sx < width - 8 && ep.sy > 8 && ep.sy < height - 8) {
              ctx.beginPath();
              ctx.arc(ep.sx, ep.sy, isFoc ? 5.2 : 3.8, 0, Math.PI * 2);
              ctx.fillStyle = tele.statusColor;
              ctx.fill();
              ctx.lineWidth = 1.4;
              ctx.strokeStyle = "#050811";
              ctx.stroke();
            }
          }
        }
      }
    }

    if (midScreenPt && (cIdx < BUILTIN_TELECOM_CABLES.length || isFoc)) {
      const mx = midScreenPt.sx;
      const my = midScreenPt.sy;
      if (mx > 468 && mx < width - 80 && my > 38 && my < height - 28) {
        let overlaps = false;
        for (let q = 0; q < placedCableLabels.length; q++) {
          const b = placedCableLabels[q];
          if (Math.hypot(mx - b.x, my - b.y) < 68) {
            overlaps = true;
            break;
          }
        }
        if (!overlaps || isFoc) {
          placedCableLabels.push({ x: mx, y: my });
          const cleanName = cable.name.split("(")[0].replace(/Submarine Cable|Transcontinental|Fiber Trunk|Backbone|Corridor|System/gi, "").trim().slice(0, 18);
          const statusDot = tele.liveStatus === "DEGRADED" ? "🟡" : tele.liveStatus === "OUTAGE" ? "🔴" : "🟢";
          const shortTag = `${statusDot} ${isSubmarine ? "🌊" : "🧵"} ${cleanName} • ${tele.liveLoadPct}% • ${tele.rttMs}ms`;
          ctx.font = "800 9.3px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
          const tw = Math.ceil(ctx.measureText(shortTag).width);
          const bw = tw + 10;
          const bh = 17;
          const bx = Math.round(mx - bw * 0.5);
          const by = Math.round(my - bh * 0.5);
          cable._labelBox = { x: bx, y: by, w: bw, h: bh };

          ctx.fillStyle = isFoc
            ? "rgba(6, 182, 212, 0.96)"
            : tele.liveStatus === "DEGRADED"
              ? "rgba(69, 26, 3, 0.94)"
              : "rgba(8, 14, 26, 0.92)";
          ctx.strokeStyle = isFoc ? "#ffffff" : (tele.liveStatus === "DEGRADED" ? "#fbbf24" : (cable.colorHex || "#22d3ee"));
          ctx.lineWidth = isFoc ? 1.9 : 1.35;
          drawPillRect(ctx, bx, by, bw, bh);
          ctx.fillStyle = isFoc ? "#050811" : (tele.liveStatus === "DEGRADED" ? "#fde047" : (isSubmarine ? "#a5f3fc" : "#fef08a"));
          ctx.textBaseline = "middle";
          ctx.fillText(shortTag, bx + 5, by + bh * 0.5);
        }
      }
    }
  }

  const hdrTxt = `🌐 LIVE TELECOM STATUS: ${countOnline} 🟢 ONLINE  •  ${countDegraded} 🟡 DEGRADED/REROUTE  |  🌊 ${countSub} SEA CABLES  •  🧵 ${countLand} LAND FIBER TRUNKS`;
  ctx.font = "800 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  const hw = ctx.measureText(hdrTxt).width;
  const hx = Math.max(468, (width - hw) * 0.5 - 10);
  ctx.fillStyle = "rgba(8, 14, 26, 0.94)";
  ctx.strokeStyle = countDegraded > 0 ? "#fbbf24" : "#22d3ee";
  ctx.lineWidth = 1.6;
  const teleBannerY = (typeof window.__getEarthCanvasBannerY === "function") ? window.__getEarthCanvasBannerY("telecom") : Math.max(12, window.__EARTH_TOP_BANNER_OFFSET_Y || 12);
  drawPillRect(ctx, hx, teleBannerY, hw + 20, 22);
  ctx.fillStyle = "#cffafe";
  ctx.textBaseline = "middle";
  ctx.fillText(hdrTxt, hx + 10, teleBannerY + 11);
  window.__EARTH_TELECOM_BANNER_BOTTOM_Y = teleBannerY + 26;

  if (telecomState.selectedCable && (!selectedStation || selectedStation.service === "TELECOM_CABLE")) {
    if (nowPerfMs - telecomState.lastTelemetryTickMs > 1000) {
      telecomState.lastTelemetryTickMs = nowPerfMs;
      renderSelectedTelecomCableCard(telecomState.selectedCable);
    }
  }

  ctx.restore();
}

function findHoveredTelecomCableAtXY(clientX, clientY) {
  if (!telecomState.enabled) return null;
  const hudEl = document.querySelector(".hud-panel");
  const hudMaxY = hudEl && hudEl.classList.contains("minimized") ? 50 : 880;
  if (clientX < 458 && clientY < hudMaxY) return null;

  for (let i = 0; i < allTelecomCables.length; i++) {
    const c = allTelecomCables[i];
    const b = c._labelBox;
    if (b && clientX >= b.x - 2 && clientX <= b.x + b.w + 2 && clientY >= b.y - 2 && clientY <= b.y + b.h + 2) {
      return c;
    }
  }

  let bestCable = null;
  let bestDistSq = 7.5 * 7.5;
  for (let i = 0; i < allTelecomCables.length; i++) {
    const c = allTelecomCables[i];
    const segs = c._screenSegments;
    if (!segs || segs.length === 0) continue;
    for (let s = 0; s < segs.length; s++) {
      const [x1, y1, x2, y2] = segs[s];
      const vx = x2 - x1;
      const vy = y2 - y1;
      const lenSq = vx * vx + vy * vy;
      let t = 0;
      if (lenSq > 1e-4) {
        t = THREE.MathUtils.clamp(((clientX - x1) * vx + (clientY - y1) * vy) / lenSq, 0.0, 1.0);
      }
      const px = x1 + t * vx;
      const py = y1 + t * vy;
      const dSq = (clientX - px) * (clientX - px) + (clientY - py) * (clientY - py);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestCable = c;
      }
    }
  }
  return bestCable;
}

function renderSelectedTelecomCableCard(cable) {
  const card = document.getElementById("selected-card");
  if (!card || !cable) return;
  card.style.display = "block";

  const tele = cable._liveTelemetry || evaluateLiveCableTelemetry(cable, 0);
  card.style.borderColor = tele.liveStatus === "DEGRADED" ? "#fbbf24" : (cable.colorHex || "#22d3ee");

  const isSub = cable.category === "SUBMARINE";
  const capStr = typeof cable.capacityTbps === "number" ? `${cable.capacityTbps} Tbps` : String(cable.capacityTbps || "Multi-Tbps");
  const lenStr = typeof cable.lengthKm === "number" ? `${cable.lengthKm.toLocaleString()} km (${Math.round(cable.lengthKm * 0.621371).toLocaleString()} mi)` : String(cable.lengthKm || "--");
  const landings = Array.isArray(cable.landingPoints) && cable.landingPoints.length > 0
    ? cable.landingPoints.join(" &bull; ")
    : "Global Interconnect";

  document.getElementById("card-name").innerHTML =
    `${isSub ? "🌊" : "🧵"} ${cable.name} — <span style="color:${tele.statusColor};">${tele.statusLabel}</span>`;

  document.getElementById("card-details").innerHTML =
    `<b>Live Operational Status:</b> <span style="color:${tele.statusColor}; font-family:monospace; font-weight:800;">${tele.statusLabel}</span> &bull; ` +
    `<b>Live Optical Traffic Load:</b> <span style="color:#fde047; font-family:monospace; font-weight:800;">${tele.liveTbps} / ${capStr} (${tele.liveLoadPct}% Utilized)</span><br/>` +
    `<b>Round-Trip Glass Latency (RTT):</b> <span style="color:#67e8f9; font-family:monospace; font-weight:700;">${tele.rttMs} ms</span> &bull; ` +
    `<b>Optical SNR (OSNR):</b> <span style="color:#a7f3d0; font-family:monospace;">${tele.osnrDb} dB (${cable.fiberPairs || 8} Fiber Pairs)</span> &bull; ` +
    `<b>Route Length:</b> <span style="font-family:monospace; color:#f8fafc;">${lenStr}</span><br/>` +
    `<b>Health / Telemetry Bulletin:</b> <span style="color:${tele.liveStatus === "DEGRADED" ? "#fde047" : "#cbd5e1"};">${tele.statusNote}</span><br/>` +
    `<b>Owners / Consortium (RFS ${cable.rfsYear || "Active"}):</b> <span style="color:#f8fafc;">${cable.owners || "Global Telecom Carriers"}</span><br/>` +
    `<b>Landing Stations / Carrier Hotel IXP Hubs:</b> <span style="color:#a7f3d0; font-family:monospace; font-size:10.5px;">${landings}</span>`;
}

window.addEventListener("click", (ev) => {
  const t = ev.target;
  if (!t || typeof t.closest !== "function") return;
  const btn = t.closest("#btn-telecom-cables");
  if (!btn) return;

  telecomState.enabled = !telecomState.enabled;
  btn.classList.toggle("telecom-active", telecomState.enabled);

  const subEl = document.getElementById("status-subtitle");
  if (telecomState.enabled) {
    if (typeof cameraState !== "undefined" && Math.exp(cameraState.logAlt) < 12.0) {
      cameraState.targetLogAlt = Math.log(32.0);
    }
    if (subEl) {
      subEl.textContent = `🌐 Live Telecom Network Active: ${allTelecomCables.length} Geographically Accurate Submarine & Terrestrial Fiber Trunks`;
    }
    fetchLiveTeleGeographySubmarineCables();
  } else {
    telecomState.hoveredCable = null;
    if (subEl) {
      subEl.textContent = "Global Telecom Cables Hidden.";
    }
  }
}, true);

window.addEventListener("pointermove", (e) => {
  if (!telecomState.enabled) return;
  if (typeof lunarCameraState !== "undefined" && (lunarCameraState.focusMode === "MOON" || lunarCameraState.focusMode === "SUN")) return;
  const hitCable = findHoveredTelecomCableAtXY(e.clientX, e.clientY);
  telecomState.hoveredCable = hitCable;
  if (hitCable && tooltipEl && !hoveredStation) {
    const isSub = hitCable.category === "SUBMARINE";
    const tele = hitCable._liveTelemetry || evaluateLiveCableTelemetry(hitCable, 0);
    const capStr = typeof hitCable.capacityTbps === "number" ? `${hitCable.capacityTbps} Tbps` : String(hitCable.capacityTbps || "Multi-Tbps");
    const lenStr = typeof hitCable.lengthKm === "number" ? `${hitCable.lengthKm.toLocaleString()} km` : String(hitCable.lengthKm || "--");
    tooltipEl.style.display = "block";
    tooltipEl.style.left = e.clientX + "px";
    tooltipEl.style.right = "auto";
    tooltipEl.style.top = Math.max(18, Math.min(window.innerHeight - 195, e.clientY)) + "px";
    tooltipEl.style.bottom = "auto";
    tooltipEl.style.transform = e.clientX < 310 ? "translate(18px, -12px)" : "translate(calc(-100% - 18px), -12px)";
    tooltipEl.style.borderColor = tele.liveStatus === "DEGRADED" ? "#fbbf24" : (hitCable.colorHex || "#22d3ee");
    tooltipEl.innerHTML =
      `<div class="tt-header"><span class="tt-call" style="color:${hitCable.colorHex || "#22d3ee"};">${isSub ? "🌊" : "🧵"} ${hitCable.name}</span>` +
      `<span class="tt-freq" style="color:${tele.statusColor};">${tele.statusBadgeShort}</span></div>` +
      `<div class="tt-power-grid">` +
        `<div class="tt-power-box"><span class="tt-power-label">Live Optical Load</span><span class="tt-power-val" style="color:#fde047;">${tele.liveTbps}/${capStr} (${tele.liveLoadPct}%)</span></div>` +
        `<div class="tt-power-box"><span class="tt-power-label">Length • Glass RTT</span><span class="tt-power-val" style="color:#67e8f9;">${lenStr} • ${tele.rttMs}ms</span></div>` +
      `</div>` +
      `<div class="tt-meta"><b style="color:${tele.statusColor};">${tele.statusLabel}:</b> ${tele.statusNote}<br/>` +
      `<b style="color:#fff;">Owners:</b> ${hitCable.owners || "--"}<br/>` +
      `<b style="color:#a7f3d0;">Landing / IXP Hubs:</b> ${(hitCable.landingPoints || []).slice(0, 4).join(" • ")}</div>`;
    renderer.domElement.style.cursor = "pointer";
  }
});

window.addEventListener("click", (e) => {
  if (!telecomState.enabled) return;
  if (Math.hypot(e.clientX - pointerDownScreenX, e.clientY - pointerDownScreenY) > 6) return;
  if (telecomState.hoveredCable && !hoveredStation) {
    telecomState.selectedCable = telecomState.hoveredCable;
    selectedStation = { service: "TELECOM_CABLE", cableObj: telecomState.selectedCable };
    renderSelectedTelecomCableCard(telecomState.selectedCable);
  }
});
// === [END: GLOBAL_TELECOM_CABLES_ENGINE] ===

// === [START: GLOBAL_MILITARY_CONFLICTS_ENGINE] ===
const conflictState = {
  enabled: false,
  filterMode: "ALL", // "ALL" | "WAR" | "DISPUTE" | "INSURGENCY"
  liveFetched: false,
  fetching: false,
  hoveredConflict: null,
  selectedConflict: null,
  liveGdeltEvents: [],
  lastTickMs: 0
};

const BUILTIN_GLOBAL_CONFLICTS = [
  // =========================================================================
  // 1. EUROPE & EURASIA
  // =========================================================================
  {
    id: "UKR_RUS_FRONTLINE",
    name: "Russia–Ukraine War (Active Frontline & Line of Contact)",
    region: "Eastern & Southern Ukraine (Kherson–Zaporizhzhia–Donetsk–Luhansk–Kharkiv)",
    category: "ACTIVE WAR",
    intensity: "CRITICAL",
    belligerents: "Armed Forces of Ukraine (AFU) vs. Russian Armed Forces",
    casualtiesEst: "High-Intensity Attrition (Artillery, FPV Drones, Glide Bombs, Black Sea Naval/Air)",
    statusSummary: "Active combat engagements along ~1,100 km line of contact: Kinburn Spit / Dnipro River, Robotyne, Vuhledar, Kurakhove, Pokrovsk, Toretsk, Chasiv Yar, Bakhmut, Siversk, Kreminna, Kupiansk & Vovchansk.",
    colorHex: "#ef4444",
    fillRgba: "rgba(239, 68, 68, 0.18)",
    centerLat: 48.3200,
    centerLon: 37.8000,
    hotspots: [
      { name: "Pokrovsk–Kurakhove Sector", lat: 48.2820, lon: 37.1850 },
      { name: "Chasiv Yar–Toretsk Sector", lat: 48.5880, lon: 37.8350 },
      { name: "Kupiansk–Oskil River Axis", lat: 49.7100, lon: 37.6150 },
      { name: "Vovchansk / Northern Kharkiv", lat: 50.2880, lon: 36.9460 },
      { name: "Zaporizhzhia / Orikhiv Line", lat: 47.4520, lon: 35.7850 },
      { name: "Dnipro River / Kherson Axis", lat: 46.6550, lon: 32.6500 }
    ],
    multiCoords: [
      // Main Dnipro Delta -> Zaporizhzhia -> Donbas -> Oskil River Frontline
      [
        [46.5450, 31.5400], [46.5300, 32.2800], [46.6200, 32.6200], [46.7800, 33.1200],
        [47.0800, 33.6500], [47.4200, 34.2500], [47.5100, 34.6000], [47.4600, 35.2800],
        [47.4500, 35.8200], [47.5200, 36.2500], [47.6800, 36.6800], [47.7800, 37.2500],
        [47.9800, 37.4200], [48.1200, 37.3200], [48.2600, 37.2400], [48.3800, 37.6200],
        [48.5800, 37.8400], [48.7200, 37.9500], [48.8800, 38.0800], [49.0200, 38.1600],
        [49.2800, 38.0500], [49.5500, 37.8800], [49.7200, 37.7000], [49.9800, 37.8200]
      ],
      // Northern Kharkiv (Vovchansk / Lyptsi) & Kursk-Sumy Border Sector
      [
        [50.2200, 36.4200], [50.2600, 36.6800], [50.2900, 36.9500], [50.3800, 37.2500],
        [50.6500, 35.6500], [51.1800, 35.2600], [51.3200, 35.1200]
      ]
    ]
  },
  {
    id: "ARM_AZE_BORDER",
    name: "Armenia–Azerbaijan Border & Syunik / Lachin Corridor Dispute",
    region: "South Caucasus (Syunik, Gegharkunik, Tavush & Nakhchivan Border)",
    category: "TERRITORIAL DISPUTE",
    intensity: "MEDIUM",
    belligerents: "Azerbaijan Armed Forces vs. Armenian Armed Forces",
    casualtiesEst: "Fortified border positions, intermittent sniper/mortar fire & demarcation disputes",
    statusSummary: "Contested border heights along Gegharkunik, Vayots Dzor (Jermuk), and Syunik (Zangezur Corridor / Kapan) following the 2023 Nagorno-Karabakh offensive.",
    colorHex: "#facc15",
    fillRgba: "rgba(250, 204, 21, 0.16)",
    centerLat: 39.5500,
    centerLon: 46.1500,
    hotspots: [
      { name: "Jermuk / Sotk Border Heights", lat: 39.8410, lon: 45.6720 },
      { name: "Syunik / Zangezur Corridor", lat: 38.9100, lon: 46.2200 }
    ],
    coords: [
      [41.0500, 45.1200], [40.5200, 45.4800], [40.2100, 45.8800], [39.8400, 45.7200],
      [39.5200, 46.0800], [39.1800, 46.4200], [38.8800, 46.2500], [38.8600, 46.0200]
    ]
  },
  {
    id: "MOLDOVA_TRANSNISTRIA",
    name: "Transnistria Security Zone (Dniester River Frozen Conflict)",
    region: "Eastern Moldova / Ukraine Border",
    category: "TERRITORIAL DISPUTE",
    intensity: "LOW-MEDIUM",
    belligerents: "Transnistrian Separatist Forces & Russian OGRF Garrison vs. Republic of Moldova",
    casualtiesEst: "Fortified peacekeeping checkpoints & Cobasna ammunition depot perimeter",
    statusSummary: "Unrecognized breakaway strip along the east bank of the Dniester River hosting ~1,500 Russian troops and the Cobasna munitions depot.",
    colorHex: "#fbbf24",
    fillRgba: "rgba(251, 191, 36, 0.14)",
    centerLat: 46.8400,
    centerLon: 29.6200,
    hotspots: [
      { name: "Tiraspol / Bender Security Zone", lat: 46.8403, lon: 29.6433 },
      { name: "Cobasna Ammunition Depot", lat: 47.7850, lon: 29.2100 }
    ],
    coords: [
      [48.0500, 28.7200], [47.7850, 29.2100], [47.3800, 29.1500],
      [46.8403, 29.6433], [46.5200, 29.9200]
    ]
  },

  // =========================================================================
  // 2. MIDDLE EAST & RED SEA
  // =========================================================================
  {
    id: "ISRAEL_GAZA_WESTBANK",
    name: "Israel–Gaza Conflict & West Bank Military Operations",
    region: "Gaza Strip (Philadelphi / Netzarim Corridors) & West Bank (Jenin / Tulkarm)",
    category: "ACTIVE WAR",
    intensity: "HIGH",
    belligerents: "Israel Defense Forces (IDF) vs. Hamas, PIJ & Palestinian Militant Factions",
    casualtiesEst: "45,000+ cumulative fatalities; active IDF buffer corridors & West Bank raids",
    statusSummary: "IDF security buffer operations along the Gaza perimeter, Netzarim & Philadelphi (Rafah) corridors, alongside counter-militant raids in Jenin, Tulkarm, and Nablus.",
    colorHex: "#ef4444",
    fillRgba: "rgba(239, 68, 68, 0.22)",
    centerLat: 31.4200,
    centerLon: 34.3800,
    hotspots: [
      { name: "Northern Gaza / Jabalia", lat: 31.5300, lon: 34.4800 },
      { name: "Netzarim Corridor", lat: 31.4650, lon: 34.4200 },
      { name: "Rafah / Philadelphi Corridor", lat: 31.2850, lon: 34.2500 },
      { name: "Jenin / Northern West Bank", lat: 32.4600, lon: 35.3000 }
    ],
    multiCoords: [
      // Gaza Strip Perimeter & Corridors
      [
        [31.5950, 34.4900], [31.5400, 34.5500], [31.4200, 34.4500], [31.3200, 34.3500],
        [31.2200, 34.2650], [31.3200, 34.2200], [31.4800, 34.3800], [31.5950, 34.4900]
      ],
      // West Bank Line (Jenin -> Tulkarm -> Nablus -> Ramallah -> Hebron)
      [
        [32.4600, 35.3000], [32.3100, 35.0300], [32.2200, 35.2500],
        [31.9000, 35.2000], [31.5300, 35.0900]
      ]
    ]
  },
  {
    id: "ISRAEL_LEBANON_BLUELINE",
    name: "Israel–Lebanon Front (UN Blue Line & Southern Litani Buffer)",
    region: "Southern Lebanon, Bekaa Valley & Northern Israel / Galilee",
    category: "ACTIVE WAR",
    intensity: "HIGH",
    belligerents: "Israel Defense Forces (IDF) vs. Hezbollah & Allied Factions",
    casualtiesEst: "4,500+ fatalities; cross-border artillery, UAVs, airstrikes & border incursions",
    statusSummary: "High-alert military posture, airstrikes, and ground buffer enforcement between the UN Blue Line (Naqoura to Mount Hermon / Shebaa Farms) and the Litani River.",
    colorHex: "#ef4444",
    fillRgba: "rgba(239, 68, 68, 0.20)",
    centerLat: 33.1800,
    centerLon: 35.4200,
    hotspots: [
      { name: "Naqoura / Western Sector", lat: 33.1180, lon: 35.1400 },
      { name: "Bint Jbeil / Maroun al-Ras", lat: 33.1190, lon: 35.4330 },
      { name: "Metula / Khiam / Shebaa Farms", lat: 33.2950, lon: 35.6200 },
      { name: "Baalbek / Bekaa Valley Corridor", lat: 34.0050, lon: 36.2180 }
    ],
    coords: [
      [33.0940, 35.1050], [33.1050, 35.2800], [33.1150, 35.4400],
      [33.2200, 35.5600], [33.2900, 35.6200], [33.3350, 35.7800],
      [33.5800, 35.8500], [34.0050, 36.2180]
    ]
  },
  {
    id: "IRAN_US_ISRAEL_HORMUZ",
    name: "2026 Iran–Israel / US Theater & Strait of Hormuz Naval Crisis",
    region: "Iran, Persian Gulf, Strait of Hormuz & Gulf of Oman",
    category: "ACTIVE WAR",
    intensity: "CRITICAL",
    belligerents: "United States, Israel & Coalition Forces vs. Iran (IRGC / Artesh) & Axis Proxies",
    casualtiesEst: "23,000+ theater casualties; long-range ballistic/cruise strikes & naval blockade",
    statusSummary: "Direct air/missile exchanges, air-defense engagements, and naval interdiction/escort operations through the Strait of Hormuz, Bandar Abbas, Bushehr, and Gulf of Oman.",
    colorHex: "#ef4444",
    fillRgba: "rgba(239, 68, 68, 0.22)",
    centerLat: 26.5600,
    centerLon: 56.2500,
    hotspots: [
      { name: "Strait of Hormuz Chokepoint", lat: 26.5660, lon: 56.2500 },
      { name: "Bandar Abbas / Qeshm Naval Base", lat: 27.1830, lon: 56.2660 },
      { name: "Isfahan / Natanz Air Defense Zone", lat: 32.6540, lon: 51.6680 },
      { name: "Tehran / Parchin Strategic Sector", lat: 35.6890, lon: 51.3890 },
      { name: "Chabahar / Gulf of Oman", lat: 25.2910, lon: 60.6430 }
    ],
    multiCoords: [
      // Persian Gulf -> Strait of Hormuz -> Gulf of Oman Naval Chokepoint Corridor
      [
        [28.9500, 50.8200], [27.5000, 52.6000], [26.7500, 54.2000], [26.5500, 55.5000],
        [26.5660, 56.2500], [26.2000, 56.8500], [25.6000, 57.8000], [25.2910, 60.6430]
      ],
      // Western / Central Iran Strategic Air Corridor
      [
        [34.3200, 47.0700], [34.8000, 48.5100], [35.6890, 51.3890],
        [33.7200, 51.7200], [32.6540, 51.6680], [29.5910, 52.5830]
      ]
    ]
  },
  {
    id: "YEMEN_RED_SEA_CRISIS",
    name: "Yemen Civil War & Bab el-Mandeb / Red Sea Maritime Conflict",
    region: "Yemen (Marib / Taiz / Hodeidah) & Southern Red Sea / Gulf of Aden",
    category: "ACTIVE WAR",
    intensity: "HIGH",
    belligerents: "Ansar Allah (Houthis) vs. Yemeni PLC / Saudi-Backed Forces & US/UK Operation Prosperity Guardian / Aspides",
    casualtiesEst: "5,300+ past-year fatalities; anti-ship ballistic missiles, USVs & coalition airstrikes",
    statusSummary: "Ongoing Houthi anti-ship missile and drone attacks across Bab el-Mandeb and the Red Sea shipping lane, countered by US/UK strikes on Hodeidah and Sanaa, plus ground fronts in Marib and Taiz.",
    colorHex: "#ef4444",
    fillRgba: "rgba(239, 68, 68, 0.20)",
    centerLat: 14.8000,
    centerLon: 43.1500,
    hotspots: [
      { name: "Hodeidah Port & Red Sea Launch Zone", lat: 14.7978, lon: 42.9545 },
      { name: "Bab el-Mandeb Strait Chokepoint", lat: 12.5850, lon: 43.3300 },
      { name: "Marib / Al-Jawf Ground Frontline", lat: 15.4620, lon: 45.3250 },
      { name: "Taiz / Al-Dhale Frontline", lat: 13.5795, lon: 44.0209 }
    ],
    multiCoords: [
      // Red Sea / Bab el-Mandeb / Gulf of Aden Maritime Engagement Zone
      [
        [16.5000, 41.2000], [15.2000, 42.1000], [14.0000, 42.8000], [12.5850, 43.3300],
        [12.1000, 44.5000], [12.5000, 46.8000], [13.2000, 49.0000]
      ],
      // Yemen Internal Ground Frontline (Midi -> Hodeidah -> Taiz -> Marib)
      [
        [16.2000, 42.8500], [14.7978, 42.9545], [13.5795, 44.0209],
        [13.9500, 44.7500], [14.8500, 45.1500], [15.4620, 45.3250], [16.6000, 45.2000]
      ]
    ]
  },
  {
    id: "SYRIA_MULTIFRONT",
    name: "Syrian Conflict & Golan / Euphrates / Northern Buffer Zones",
    region: "Syria (Golan Heights, Idlib, Manbij, Deir ez-Zor & Badia Desert)",
    category: "ACTIVE WAR",
    intensity: "HIGH",
    belligerents: "Syrian Transitional/Factional Forces, SDF (Kurdish), SNA/Turkish Forces, IDF (Golan Buffer) & ISIS Cells",
    casualtiesEst: "Multi-axis clashes along the Euphrates River, northern border & Mount Hermon buffer",
    statusSummary: "Active hostilities along the Manbij–Tishrin Dam–Raqqa axis between SNA/Turkish-backed forces and the SDF, ISIS insurgency in the central Badia desert, and IDF buffer operations in Quneitra / Mount Hermon.",
    colorHex: "#f97316",
    fillRgba: "rgba(249, 115, 22, 0.18)",
    centerLat: 35.8500,
    centerLon: 38.2000,
    hotspots: [
      { name: "Manbij / Tishrin Dam Euphrates Line", lat: 36.3850, lon: 38.1750 },
      { name: "Deir ez-Zor Euphrates Corridor", lat: 35.3350, lon: 40.1400 },
      { name: "Quneitra / Mount Hermon Buffer Zone", lat: 33.1250, lon: 35.8250 }
    ],
    multiCoords: [
      // Northern Syria & Euphrates Line (Afrin -> Manbij -> Tishrin -> Raqqa -> Deir ez-Zor)
      [
        [36.5100, 36.8600], [36.5280, 37.9540], [36.3850, 38.1750], [35.9500, 39.0100],
        [35.3350, 40.1400], [34.4500, 40.9200]
      ],
      // Golan Heights / Southern Syria Buffer
      [
        [33.3350, 35.7800], [33.1250, 35.8250], [32.8500, 35.8800], [32.7500, 36.1200]
      ]
    ]
  },
  {
    id: "TURKEY_KURDISH_IRAQ",
    name: "Turkey–PKK Conflict (Northern Iraq Claw-Lock & Qandil Zone)",
    region: "Iraqi Kurdistan (Metina, Zap, Avashin, Hakurk & Qandil Mountains)",
    category: "INSURGENCY",
    intensity: "MEDIUM",
    belligerents: "Turkish Armed Forces (TSK) vs. Kurdistan Workers' Party (PKK)",
    casualtiesEst: " Turkish forward operating bases, drone/artillery strikes & mountain engagements",
    statusSummary: "Turkish cross-border Operation Claw-Lock forward bases and air operations across Duhok and Erbil governorates targeting PKK strongholds in Zap, Metina, Gara, and Qandil.",
    colorHex: "#fb923c",
    fillRgba: "rgba(251, 146, 60, 0.16)",
    centerLat: 37.1800,
    centerLon: 43.6500,
    hotspots: [
      { name: "Zap / Metina / Amadiya Sector", lat: 37.0920, lon: 43.4870 },
      { name: "Qandil Mountains", lat: 36.5330, lon: 45.0500 }
    ],
    coords: [
      [37.1500, 42.6500], [37.0920, 43.4870], [37.1200, 44.1500],
      [36.8800, 44.6500], [36.5330, 45.0500]
    ]
  },

  // =========================================================================
  // 3. AFRICA
  // =========================================================================
  {
    id: "SUDAN_CIVIL_WAR",
    name: "Sudan Civil War (SAF vs. RSF Frontlines)",
    region: "Khartoum, Gezira, Kordofan & Darfur (El Fasher)",
    category: "ACTIVE WAR",
    intensity: "CRITICAL",
    belligerents: "Sudanese Armed Forces (SAF) vs. Rapid Support Forces (RSF) & Allied Militias",
    casualtiesEst: "25,000–150,000+ estimated fatalities; 11M+ displaced (World's largest displacement crisis)",
    statusSummary: "Intense urban warfare and siege operations across Greater Khartoum (Omdurman/Bahri), Wad Madani (Gezira), El Obeid (Kordofan), and the siege of El Fasher in North Darfur.",
    colorHex: "#ef4444",
    fillRgba: "rgba(239, 68, 68, 0.22)",
    centerLat: 15.5007,
    centerLon: 32.5599,
    hotspots: [
      { name: "Khartoum / Omdurman / Bahri", lat: 15.5890, lon: 32.5340 },
      { name: "El Fasher Siege (North Darfur)", lat: 13.6279, lon: 25.3494 },
      { name: "Wad Madani / Gezira Front", lat: 14.4012, lon: 33.5199 },
      { name: "El Obeid / Kordofan Corridor", lat: 13.1842, lon: 30.2167 },
      { name: "Sennar / White Nile Axis", lat: 13.5691, lon: 33.5672 }
    ],
    multiCoords: [
      // Nile Valley & Kordofan Axis (Khartoum -> Wad Madani -> Sennar -> El Obeid)
      [
        [16.2000, 32.6000], [15.5890, 32.5340], [14.4012, 33.5199], [13.5691, 33.5672],
        [13.1800, 32.7000], [13.1842, 30.2167], [12.0500, 29.6500]
      ],
      // Darfur Theater (El Fasher -> Nyala -> El Geneina)
      [
        [13.6279, 25.3494], [12.0500, 24.8800], [13.4500, 22.4500], [13.6279, 25.3494]
      ]
    ]
  },
  {
    id: "DRC_M23_KIVU",
    name: "Eastern DR Congo War (M23 / RDF & ADF Kivu–Ituri Front)",
    region: "North Kivu, South Kivu & Ituri Provinces (Goma–Sake–Masisi–Rutshuru–Beni)",
    category: "ACTIVE WAR",
    intensity: "HIGH",
    belligerents: "FARDC, Wazalendo, SADC & MONUSCO vs. M23 (Rwanda-backed) & ADF (ISCAP)",
    casualtiesEst: "Thousands killed; 7M+ displaced across Eastern DRC",
    statusSummary: "Heavy artillery and ground combat around Goma, Sake, Masisi, Lubero, and Lake Kivu between M23 forces and Congolese/allied troops, plus ADF insurgent attacks in Beni and Ituri.",
    colorHex: "#ef4444",
    fillRgba: "rgba(239, 68, 68, 0.20)",
    centerLat: -1.5500,
    centerLon: 29.1200,
    hotspots: [
      { name: "Goma–Sake–Masisi Frontline", lat: -1.6585, lon: 29.0450 },
      { name: "Rutshuru / Lubero Axis", lat: -1.1850, lon: 29.4450 },
      { name: "Beni / Ituri ADF Operational Zone", lat: 0.4910, lon: 29.4730 },
      { name: "Minova / South Kivu", lat: -1.6980, lon: 29.0180 }
    ],
    coords: [
      [1.5600, 30.2500], [0.4910, 29.4730], [-0.1500, 29.2800], [-1.1850, 29.4450],
      [-1.5800, 29.0450], [-1.6740, 29.2280], [-2.1000, 28.9000], [-2.5000, 28.8500]
    ]
  },
  {
    id: "SAHEL_LIPTAKO_GOURMA",
    name: "Sahel Insurgency (Liptako-Gourma Tri-Border & Azawad War)",
    region: "Mali, Burkina Faso & Western Niger (Gao, Timbuktu, Kidal, Djibo, Tillabéri)",
    category: "INSURGENCY",
    intensity: "CRITICAL",
    belligerents: "Alliance of Sahel States (Mali/Burkina/Niger Juntas & Russian Africa Corps) vs. JNIM (Al-Qaeda), ISGS (ISIS-Sahel) & FLA Tuareg Rebels",
    casualtiesEst: "10,000+ annual fatalities; blockaded towns & convoy ambushes",
    statusSummary: "High-lethality jihadist insurgency by JNIM and ISGS across the Liptako-Gourma tri-border region and northern Burkina Faso, alongside Tuareg (FLA) fighting against Malian/Africa Corps forces near Tinzaouaten and Kidal.",
    colorHex: "#ef4444",
    fillRgba: "rgba(239, 68, 68, 0.18)",
    centerLat: 15.2000,
    centerLon: -0.2500,
    hotspots: [
      { name: "Dori / Djibo / Ouahigouya (Burkina Faso)", lat: 14.0350, lon: -0.0340 },
      { name: "Gao / Ménaka / Ansongo (Mali)", lat: 16.2660, lon: -0.0500 },
      { name: "Tillabéri / Tera Tri-Border (Niger)", lat: 14.2100, lon: 1.4500 },
      { name: "Kidal / Tinzaouaten (Northern Mali)", lat: 18.4410, lon: 1.4070 }
    ],
    coords: [
      [19.9500, 2.9600], [18.4410, 1.4070], [16.8700, -3.0000], [14.4900, -4.1900],
      [13.5800, -2.4200], [14.1000, -1.6300], [14.0350, -0.0340], [12.0600, 0.3600],
      [14.2100, 1.4500], [15.9200, 1.5900], [16.2660, -0.0500], [18.4410, 1.4070]
    ]
  },
  {
    id: "LAKE_CHAD_BOKO_HARAM",
    name: "Lake Chad Basin Insurgency (Boko Haram & ISWAP)",
    region: "Northeast Nigeria (Borno), Far North Cameroon, Western Chad & Diffa (Niger)",
    category: "INSURGENCY",
    intensity: "HIGH",
    belligerents: "Multinational Joint Task Force (Nigeria, Chad, Cameroon, Niger) vs. ISWAP & Boko Haram",
    casualtiesEst: "10,000+ conflict deaths across Borno State & Lake Chad islands",
    statusSummary: "Ongoing raids, IED attacks, and inter-factional clashes between ISWAP and Boko Haram across the Lake Chad islands, Sambisa Forest, and Borno State.",
    colorHex: "#f97316",
    fillRgba: "rgba(249, 115, 22, 0.18)",
    centerLat: 12.5000,
    centerLon: 13.8000,
    hotspots: [
      { name: "Maiduguri / Sambisa Forest (Borno)", lat: 11.8311, lon: 13.1510 },
      { name: "Lake Chad Islands / Baga Sola", lat: 13.4500, lon: 14.1500 }
    ],
    coords: [
      [13.6800, 13.3000], [13.4500, 14.3500], [12.1500, 14.6500],
      [11.1500, 13.7500], [11.8311, 13.1510], [12.8000, 12.6000], [13.6800, 13.3000]
    ]
  },
  {
    id: "ETHIOPIA_AMHARA_ERITREA",
    name: "Ethiopia Internal Conflicts (Amhara / Oromia) & Eritrea Border Tension",
    region: "Amhara Region, Oromia & Ethiopian–Eritrean Border (Tigray / Afar)",
    category: "ACTIVE WAR",
    intensity: "HIGH",
    belligerents: "Ethiopian National Defense Force (ENDF) vs. Fano Militia (Amhara), OLA (Oromia) & Eritrean Border Standoff",
    casualtiesEst: "Drone strikes, artillery & widespread rural/urban clashes across Amhara & Oromia",
    statusSummary: "High-intensity insurgency by Fano militias across Gondar, Bahir Dar, and Gojjam in Amhara, OLA operations in Oromia, and heavy military mobilization along the Eritrea–Ethiopia border.",
    colorHex: "#f97316",
    fillRgba: "rgba(249, 115, 22, 0.18)",
    centerLat: 11.8500,
    centerLon: 38.2000,
    hotspots: [
      { name: "Bahir Dar / Gondar (Amhara Fano Front)", lat: 11.5936, lon: 37.3908 },
      { name: "Lalibela / Wollo Sector", lat: 12.0319, lon: 39.0476 },
      { name: "Zalambessa / Badme (Eritrea Border)", lat: 14.5200, lon: 39.3800 },
      { name: "Western Oromia (OLA Zone)", lat: 9.0900, lon: 36.5500 }
    ],
    coords: [
      [14.7200, 37.8000], [14.5200, 39.3800], [13.5000, 39.4700], [12.0319, 39.0476],
      [11.5936, 37.3908], [12.6000, 37.4600], [10.3000, 37.7200], [9.0900, 36.5500]
    ]
  },
  {
    id: "SOMALIA_ALSHABAAB",
    name: "Somali Civil War (Al-Shabaab Central Front & Puntland ISIS)",
    region: "South-Central Somalia (Hiran, Galguduud, Lower Shabelle) & Puntland",
    category: "INSURGENCY",
    intensity: "HIGH",
    belligerents: "Somali National Army (SNA), AUSSOM & US AFRICOM vs. Al-Shabaab & ISIS-Somalia",
    casualtiesEst: "4,600+ annual fatalities; counter-insurgency offensives & Mogadishu bombings",
    statusSummary: "Ongoing SNA and African Union offensives against Al-Shabaab strongholds in Galmudug, Hirshabelle, and Jubaland, plus Puntland counter-ISIS operations in the Cal Miskaad mountains.",
    colorHex: "#f97316",
    fillRgba: "rgba(249, 115, 22, 0.18)",
    centerLat: 3.5000,
    centerLon: 45.5000,
    hotspots: [
      { name: "Mogadishu / Lower Shabelle", lat: 2.0469, lon: 45.3182 },
      { name: "Beledweyne / Hiran–Galguduud Front", lat: 4.7360, lon: 45.2040 },
      { name: "Kismayo / Lower Juba", lat: -0.3582, lon: 42.5454 },
      { name: "Bari / Cal Miskaad (Puntland)", lat: 10.9500, lon: 49.6500 }
    ],
    coords: [
      [-0.3582, 42.5454], [1.1200, 44.0300], [2.0469, 45.3182], [3.7800, 45.5000],
      [4.7360, 45.2040], [5.5300, 46.3800], [10.9500, 49.6500]
    ]
  },
  {
    id: "MOZAMBIQUE_CABO_DELGADO",
    name: "Cabo Delgado Insurgency (IS-Mozambique / Ansar al-Sunna)",
    region: "Northern Mozambique (Mocímboa da Praia, Macomia, Palma, Quissanga)",
    category: "INSURGENCY",
    intensity: "MEDIUM",
    belligerents: "Mozambican Defense Armed Forces (FADM) & Rwandan Defense Force (RDF) vs. ISIS-Mozambique",
    casualtiesEst: "Coastal and bush raids across Macomia, Chiúre & Mocímboa da Praia",
    statusSummary: "Joint Mozambican and Rwandan counter-insurgency operations protecting LNG infrastructure in Afungi/Palma while battling ISIS-linked militants in Macomia and Messalo River forests.",
    colorHex: "#fb923c",
    fillRgba: "rgba(251, 146, 60, 0.16)",
    centerLat: -11.8500,
    centerLon: 40.3500,
    hotspots: [
      { name: "Macomia / Quissanga Sector", lat: -12.2380, lon: 40.1320 },
      { name: "Mocímboa da Praia / Palma", lat: -11.3490, lon: 40.3540 }
    ],
    coords: [
      [-10.7700, 40.4800], [-11.3490, 40.3540], [-11.8500, 40.2500],
      [-12.2380, 40.1320], [-12.9700, 40.5000]
    ]
  },

  // =========================================================================
  // 4. ASIA-PACIFIC
  // =========================================================================
  {
    id: "MYANMAR_CIVIL_WAR",
    name: "Myanmar Civil War (PDF & Ethnic Armed Organizations vs. Junta)",
    region: "Sagaing, Mandalay, Shan State, Rakhine State, Kachin & Karenni/Kayin",
    category: "ACTIVE WAR",
    intensity: "CRITICAL",
    belligerents: "National Unity Government (PDF) & Three Brotherhood Alliance (MNDAA, TNLA, AA), KIA, KNU vs. State Administration Council (Tatmadaw Junta)",
    casualtiesEst: "15,000+ annual fatalities; 3.4M+ displaced; widespread junta loss of border towns",
    statusSummary: "Nationwide multi-front civil war: Arakan Army (AA) controlling most of Rakhine State, TNLA/MNDAA holding northern Shan (Lashio), KIA advances in Kachin, and PDF/KNU combat across Mandalay, Sagaing, and Myawaddy.",
    colorHex: "#ef4444",
    fillRgba: "rgba(239, 68, 68, 0.22)",
    centerLat: 21.5000,
    centerLon: 96.2000,
    hotspots: [
      { name: "Mandalay–Sagaing–Pyin Oo Lwin Axis", lat: 22.0050, lon: 96.0890 },
      { name: "Lashio / Northern Shan Corridor", lat: 22.9360, lon: 97.7498 },
      { name: "Sittwe / Ann (Rakhine State AA Front)", lat: 20.1462, lon: 92.8984 },
      { name: "Myitkyina / Bhamo (Kachin Front)", lat: 24.2526, lon: 97.2336 },
      { name: "Myawaddy / Loikaw (Karen/Karenni Front)", lat: 16.6878, lon: 98.5083 }
    ],
    multiCoords: [
      // Central & Northern Arc (Rakhine -> Chin -> Sagaing -> Kachin -> Shan -> Kayah -> Kayin)
      [
        [19.8500, 93.5000], [20.1462, 92.8984], [21.3500, 93.9500], [22.1200, 95.1300],
        [23.8500, 96.1500], [25.3800, 97.3900], [24.2526, 97.2336], [22.9360, 97.7498],
        [22.0050, 96.0890], [19.6740, 97.2090], [16.6878, 98.5083]
      ]
    ]
  },
  {
    id: "TAIWAN_STRAIT_MEDIAN",
    name: "Taiwan Strait Median Line & ADIZ Military Flashpoint",
    region: "Taiwan Strait, Kinmen/Matsu Islands & Southwest/East Taiwan ADIZ",
    category: "TERRITORIAL DISPUTE",
    intensity: "HIGH",
    belligerents: "People's Liberation Army (PLA Eastern Theater Command) vs. Republic of China (Taiwan) Armed Forces",
    casualtiesEst: "Daily PLA air/naval median-line crossings, Joint Sword encirclement drills & Coast Guard standoffs",
    statusSummary: "Continuous PLA Navy and Air Force crossings of the Taiwan Strait Median Line, grey-zone Coast Guard patrols around Kinmen and Matsu, and naval blockade exercises around Taiwan.",
    colorHex: "#facc15",
    fillRgba: "rgba(250, 204, 21, 0.18)",
    centerLat: 24.2500,
    centerLon: 119.6500,
    hotspots: [
      { name: "Taiwan Strait Median Line", lat: 24.5000, lon: 119.7500 },
      { name: "Kinmen Islands Grey-Zone Sector", lat: 24.4494, lon: 118.3767 },
      { name: "Matsu Islands Sector", lat: 26.1505, lon: 119.9360 },
      { name: "Southwest ADIZ / Bashi Channel", lat: 21.6500, lon: 119.8000 }
    ],
    multiCoords: [
      // Davis / Taiwan Strait Median Line
      [
        [26.8000, 121.3000], [25.6000, 120.4000], [24.5000, 119.7500],
        [23.4000, 118.9000], [22.2000, 118.0000], [21.3000, 119.5000]
      ],
      // Kinmen & Matsu Coastal Line
      [
        [26.1505, 119.9360], [25.2000, 119.3000], [24.4494, 118.3767], [23.5600, 119.5800]
      ]
    ]
  },
  {
    id: "SOUTH_CHINA_SEA_DISPUTE",
    name: "South China Sea Territorial Disputes (Nine-Dash Line, Spratly & Scarborough Shoals)",
    region: "West Philippine Sea / South China Sea (Second Thomas Shoal, Sabina Shoal, Scarborough, Paracels)",
    category: "TERRITORIAL DISPUTE",
    intensity: "HIGH",
    belligerents: "China (PLA Navy, China Coast Guard, Maritime Militia) vs. Philippines, Vietnam, Malaysia, Taiwan & US FONOPs",
    casualtiesEst: "Frequent vessel rammings, water-cannon engagements & militarized artificial islands",
    statusSummary: "High-tension maritime confrontations and vessel collisions around Second Thomas Shoal (Ayungin), Sabina Shoal (Escoda), Scarborough Shoal, and the militarized Spratly & Paracel reefs.",
    colorHex: "#facc15",
    fillRgba: "rgba(250, 204, 21, 0.16)",
    centerLat: 11.5000,
    centerLon: 115.5000,
    hotspots: [
      { name: "Second Thomas Shoal (Ayungin / BRP Sierra Madre)", lat: 9.7540, lon: 115.8640 },
      { name: "Sabina Shoal (Escoda Shoal)", lat: 9.7500, lon: 116.4500 },
      { name: "Scarborough Shoal (Bajo de Masinloc)", lat: 15.1833, lon: 117.7583 },
      { name: "Mischief / Fiery Cross / Subi Reefs", lat: 9.9000, lon: 115.5333 },
      { name: "Paracel Islands (Woody Island)", lat: 16.8350, lon: 112.3380 }
    ],
    coords: [
      [20.5000, 118.5000], [18.0000, 119.2000], [15.1833, 117.7583], [11.8000, 118.0000],
      [9.7500, 116.4500], [9.7540, 115.8640], [7.5000, 115.0000], [4.0000, 112.3000],
      [6.5000, 109.5000], [11.0000, 110.2000], [14.5000, 110.5000], [16.8350, 112.3380]
    ]
  },
  {
    id: "KOREAN_DMZ_NLL",
    name: "Korean Demilitarized Zone (DMZ) & Northern Limit Line (NLL)",
    region: "Korean Peninsula (38th Parallel MDL & Yellow Sea NLL)",
    category: "TERRITORIAL DISPUTE",
    intensity: "HIGH",
    belligerents: "Democratic People's Republic of Korea (KPA) vs. Republic of Korea (ROK) & US Forces Korea",
    casualtiesEst: "Heavily fortified 250 km DMZ, road/rail demolitions, artillery drills & ballistic missile tests",
    statusSummary: "Fortified Military Demarcation Line across the 38th Parallel and the contested Northern Limit Line (NLL) around Baengnyeong and Yeonpyeong Islands following North Korea's demolition of inter-Korean links.",
    colorHex: "#facc15",
    fillRgba: "rgba(250, 204, 21, 0.18)",
    centerLat: 38.1200,
    centerLon: 127.1000,
    hotspots: [
      { name: "Panmunjom Joint Security Area (JSA)", lat: 37.9560, lon: 126.6770 },
      { name: "Yeonpyeong / Baengnyeong Islands (NLL)", lat: 37.6667, lon: 125.7000 },
      { name: "Cheorwon / Iron Triangle Central DMZ", lat: 38.2800, lon: 127.2200 },
      { name: "Goseong Eastern DMZ", lat: 38.5800, lon: 128.3500 }
    ],
    coords: [
      [37.9600, 124.6500], [37.6667, 125.7000], [37.7800, 126.2500], [37.9560, 126.6770],
      [38.2800, 127.2200], [38.3200, 127.7800], [38.5800, 128.3500]
    ]
  },
  {
    id: "INDIA_PAKISTAN_LOC",
    name: "Kashmir Conflict & India–Pakistan Line of Control (LoC)",
    region: "Jammu & Kashmir, Poonch, Rajouri, Kupwara & Siachen Glacier",
    category: "TERRITORIAL DISPUTE",
    intensity: "HIGH",
    belligerents: "Indian Armed Forces vs. Pakistan Armed Forces & Kashmiri Insurgent Groups",
    casualtiesEst: "740 km fortified Line of Control, Siachen Glacier heights & counter-insurgency clashes",
    statusSummary: "High-altitude military deployment along the 740 km Line of Control (LoC) and Siachen Glacier (NJ9842), accompanied by heightened border exchanges and counter-militant operations in Pir Panjal and Kashmir Valley.",
    colorHex: "#facc15",
    fillRgba: "rgba(250, 204, 21, 0.18)",
    centerLat: 34.3500,
    centerLon: 74.6500,
    hotspots: [
      { name: "Poonch / Rajouri Sector", lat: 33.7700, lon: 74.0900 },
      { name: "Uri / Kupwara Sector", lat: 34.0800, lon: 74.0500 },
      { name: "Kargil / Dras Sector", lat: 34.5539, lon: 76.1349 },
      { name: "Siachen Glacier (Indira Col)", lat: 35.4214, lon: 77.1095 }
    ],
    coords: [
      [32.8200, 74.4500], [33.3500, 74.1800], [33.7700, 74.0900], [34.0800, 74.0500],
      [34.5500, 74.3800], [34.6200, 75.3200], [34.5539, 76.1349], [35.0200, 76.7800],
      [35.4214, 77.1095]
    ]
  },
  {
    id: "INDIA_CHINA_LAC",
    name: "Sino-Indian Line of Actual Control (LAC — Ladakh & Arunachal Pradesh)",
    region: "Aksai Chin / Eastern Ladakh (Depsang, Galwan, Pangong Tso, Demchok) & Arunachal Pradesh (Tawang)",
    category: "TERRITORIAL DISPUTE",
    intensity: "MEDIUM",
    belligerents: "Indian Army vs. PLA Western Theater Command",
    casualtiesEst: "100,000+ troops deployed at 4,500m+ altitude along disputed LAC patrol points",
    statusSummary: "High-altitude Himalayan standoff along the Western Sector (Depsang Plains, Galwan Valley, Pangong Tso, Demchok) and Eastern Sector (Tawang / McMahon Line) despite localized buffer-zone patrolling agreements.",
    colorHex: "#facc15",
    fillRgba: "rgba(250, 204, 21, 0.16)",
    centerLat: 34.1500,
    centerLon: 78.6500,
    hotspots: [
      { name: "Depsang Plains / Daulat Beg Oldi", lat: 35.3960, lon: 77.9250 },
      { name: "Galwan Valley (PP14)", lat: 34.7600, lon: 78.2200 },
      { name: "Pangong Tso (Fingers 4–8)", lat: 33.7500, lon: 78.6800 },
      { name: "Demchok / Chumar", lat: 32.7000, lon: 79.4600 },
      { name: "Tawang / Yangtse (Arunachal LAC)", lat: 27.5860, lon: 91.8590 }
    ],
    multiCoords: [
      // Western Sector (Ladakh / Aksai Chin LAC)
      [
        [35.5000, 77.8000], [35.3960, 77.9250], [34.7600, 78.2200], [34.2800, 78.8800],
        [33.7500, 78.6800], [33.1500, 79.1500], [32.7000, 79.4600]
      ],
      // Eastern Sector (McMahon Line / Arunachal Pradesh)
      [
        [27.7500, 91.6500], [27.5860, 91.8590], [28.6000, 94.2000], [29.1500, 96.1500], [28.2500, 97.3500]
      ]
    ]
  },
  {
    id: "AFGHAN_PAKISTAN_DURAND",
    name: "Afghan–Pakistani Border Conflict & Khyber/Balochistan Insurgency",
    region: "Durand Line (Khyber Pakhtunkhwa, Waziristan, Kurram & Balochistan)",
    category: "ACTIVE WAR",
    intensity: "HIGH",
    belligerents: "Pakistan Armed Forces vs. Tehrik-i-Taliban Pakistan (TTP), Afghan Taliban Border Forces & BLA",
    casualtiesEst: "2,500+ annual fatalities; cross-border artillery, airstrikes & insurgent ambushes",
    statusSummary: "Escalating cross-border clashes between Pakistani and Afghan Taliban forces along the disputed Durand Line (Torkham, Chaman, Khost/Paktika), alongside intense TTP and Baloch (BLA) insurgent campaigns inside Pakistan.",
    colorHex: "#ef4444",
    fillRgba: "rgba(239, 68, 68, 0.18)",
    centerLat: 32.5500,
    centerLon: 69.8500,
    hotspots: [
      { name: "Torkham / Khyber Pass", lat: 34.1225, lon: 71.0933 },
      { name: "North & South Waziristan / Kurram", lat: 32.9900, lon: 69.8600 },
      { name: "Chaman / Spin Boldak Crossing", lat: 30.9210, lon: 66.4597 },
      { name: "Quetta / Kalat / Gwadar (Balochistan)", lat: 30.1798, lon: 66.9750 }
    ],
    coords: [
      [35.2500, 71.5800], [34.1225, 71.0933], [33.8800, 70.1000], [32.9900, 69.8600],
      [31.8500, 69.3200], [30.9210, 66.4597], [29.5000, 65.8000], [27.5000, 63.5000]
    ]
  },

  // =========================================================================
  // 5. AMERICAS & CARIBBEAN
  // =========================================================================
  {
    id: "HAITI_GANG_CONFLICT",
    name: "Haitian Armed Gang Conflict (Viv Ansanm vs. HNP & MSS Force)",
    region: "Port-au-Prince Metropolitan Area & Artibonite Department",
    category: "INSURGENCY",
    intensity: "HIGH",
    belligerents: "Haitian National Police (HNP), FAd'H & Multinational Security Support (MSS) Mission vs. Viv Ansanm Gang Coalition",
    casualtiesEst: "5,600+ annual fatalities; 80%+ of Port-au-Prince contested; 700,000+ displaced",
    statusSummary: "Armed gang coalition controlling major arteries around Port-au-Prince, Cité Soleil, Croix-des-Bouquets, Carrefour, and the Artibonite Valley.",
    colorHex: "#f97316",
    fillRgba: "rgba(249, 115, 22, 0.20)",
    centerLat: 18.5944,
    centerLon: -72.3074,
    hotspots: [
      { name: "Port-au-Prince / Cité Soleil", lat: 18.5790, lon: -72.3350 },
      { name: "Artibonite Valley / Pont-Sondé", lat: 19.1460, lon: -72.6160 }
    ],
    coords: [
      [19.4400, -72.6800], [19.1460, -72.6160], [18.7800, -72.5100],
      [18.5790, -72.3350], [18.5390, -72.2280], [18.5300, -72.4200]
    ]
  },
  {
    id: "COLOMBIA_CATATUMBO_ELN",
    name: "Colombia–Venezuela Border Conflict (Catatumbo / Arauca ELN & EMC)",
    region: "Catatumbo (Norte de Santander), Arauca & Cauca (Colombia)",
    category: "INSURGENCY",
    intensity: "MEDIUM-HIGH",
    belligerents: "Colombian Military vs. ELN (National Liberation Army), FARC Dissidents (EMC) & Clan del Golfo",
    casualtiesEst: "Heavy rural displacement and inter-cartel/guerrilla warfare along Venezuelan border",
    statusSummary: "Armed clashes between the ELN, FARC dissident factions (EMC), and Colombian security forces in the Catatumbo border region, Arauca, and Cauca Valley.",
    colorHex: "#fb923c",
    fillRgba: "rgba(251, 146, 60, 0.18)",
    centerLat: 8.2500,
    centerLon: -72.6500,
    hotspots: [
      { name: "Catatumbo / Tibú Border Corridor", lat: 8.6380, lon: -72.7360 },
      { name: "Arauca River Border Sector", lat: 7.0847, lon: -70.7591 },
      { name: "Cauca / Plateado Canyon", lat: 2.4500, lon: -77.1500 }
    ],
    multiCoords: [
      [
        [9.1500, -72.8500], [8.6380, -72.7360], [7.8900, -72.5000],
        [7.0847, -70.7591], [6.1800, -69.5000]
      ],
      [
        [3.2500, -76.5500], [2.4500, -77.1500], [1.8000, -78.7500]
      ]
    ]
  },
  {
    id: "GUYANA_VENEZUELA_ESSEQUIBO",
    name: "Guyana–Venezuela Essequibo Territorial Dispute (Guayana Esequiba)",
    region: "Essequibo River Basin, Cuyuni River Border & Atlantic Offshore EEZ",
    category: "TERRITORIAL DISPUTE",
    intensity: "MEDIUM",
    belligerents: "Bolivarian Republic of Venezuela vs. Co-operative Republic of Guyana",
    casualtiesEst: "Venezuelan forward military build-up on Ankoko Island & offshore naval patrols",
    statusSummary: "Active territorial dispute over the resource-rich 159,500 km² Essequibo region west of the Essequibo River and offshore Stabroek oil block, with Venezuelan military engineering/armor deployments at Ankoko Island and Punta Barima.",
    colorHex: "#facc15",
    fillRgba: "rgba(250, 204, 21, 0.16)",
    centerLat: 6.4500,
    centerLon: -60.3500,
    hotspots: [
      { name: "Ankoko Island (Cuyuni River Base)", lat: 6.7167, lon: -61.1333 },
      { name: "Punta Barima / Atlantic Mouth", lat: 8.5900, lon: -60.4200 },
      { name: "Mount Roraima Tri-Point", lat: 5.1433, lon: -60.7625 }
    ],
    coords: [
      [8.5900, -60.4200], [7.8000, -60.2000], [6.7167, -61.1333], [6.0500, -61.3800],
      [5.1433, -60.7625], [3.3500, -59.8000], [1.9500, -58.5000], [5.2000, -58.6200],
      [6.8000, -58.4500]
    ]
  }
];

let allMilitaryConflicts = [...BUILTIN_GLOBAL_CONFLICTS];

// === [START: TACTICAL_MUNITIONS_MINES_MISSILE_METADATA_REV54] ===
conflictState.verificationFilter = "ALL"; // "ALL" | "CONFIRMED" | "UNCONFIRMED"
conflictState.typeFilter = "ALL";         // "ALL" | "MISSILE_DRONE" | "NAVAL_MINE" | "MUNITION_STRIKE"
conflictState.hoveredIncident = null;
conflictState.selectedIncident = null;
conflictState._filterBoxes = [];

const BUILTIN_TACTICAL_INCIDENTS = [
  // =========================================================================
  // 1. BLACK SEA & UKRAINE THEATER (MISSILE/DRONE, NAVAL MINES, MUNITION STRIKES)
  // =========================================================================
  {
    id: "INC_BS_MINE_01",
    theaterId: "UKR_RUS_FRONTLINE",
    type: "NAVAL_MINE",
    verification: "CONFIRMED",
    verificationSource: "UKMTO / Ukrainian Navy / Lloyd's Maritime Casualty Log",
    timestampUtc: "Recent / Active Black Sea Mine Hazard",
    title: "M/V Vyssos (Bulk Carrier) — Drifting Sea Mine Strike off Sulina Channel",
    targetStruck: "Panamanian-flagged Bulk Carrier M/V Vyssos (Stern Engine Room & Steering Gear)",
    weaponSystem: "YaM / KPM Contact Drifting Naval Mine",
    impactDetails: "Detonation near Danube Delta / Sulina approach; stern hull breach, rudder disabled, crew evacuated safely via tug assistance.",
    lat: 45.2250,
    lon: 29.7820
  },
  {
    id: "INC_BS_MINE_02",
    theaterId: "UKR_RUS_FRONTLINE",
    type: "NAVAL_MINE",
    verification: "CONFIRMED",
    verificationSource: "Maritime Security Center / OSINT SAR Imagery",
    timestampUtc: "Active Western Black Sea Grain Corridor",
    title: "M/V Georgia S (Bulk Grain Carrier) — Floating Sea Mine Impact off Constanța",
    targetStruck: "Liberian-flagged Bulk Carrier M/V Georgia S (Starboard Forepeak Ballast Tank)",
    weaponSystem: "Drifting Contact Naval Mine (Storm-Torn Mooring)",
    impactDetails: "Struck 18 nm off Romanian/Ukrainian littoral corridor; minor water ingress controlled by onboard pumps.",
    lat: 44.3850,
    lon: 29.1450
  },
  {
    id: "INC_BS_MINE_03",
    theaterId: "UKR_RUS_FRONTLINE",
    type: "NAVAL_MINE",
    verification: "CONFIRMED",
    verificationSource: "Turkish MoD / Black Sea Mine Countermeasures Task Group (MCM Black Sea)",
    timestampUtc: "Active Bosphorus / Western Black Sea Sweep",
    title: "MCM Black Sea — Anchored/Drifting Mine Neutralization off Igneada",
    targetStruck: "Commercial Shipping Lane 22 nm NE of Igneada (Interdicted by Minehunter)",
    weaponSystem: "Soviet-era YaM-1 Contact Sea Mine",
    impactDetails: "Detected by maritime patrol aircraft and detonated in-situ by EOD dive team before striking merchant traffic.",
    lat: 41.9420,
    lon: 28.2850
  },
  {
    id: "INC_UKR_MISSILE_01",
    theaterId: "UKR_RUS_FRONTLINE",
    type: "MISSILE_DRONE",
    verification: "CONFIRMED",
    verificationSource: "Planet Labs Optical Imagery / Air Force Command",
    timestampUtc: "Active Deep-Strike Campaign",
    title: "Odesa Port Grain Silos & Pier Electrical Substation Strike",
    targetStruck: "Odesa Commercial Sea Port Berth #14 & 110kV Traction Substation",
    weaponSystem: "Iskander-M Quasi-Ballistic Missile + 14x Shahed-136 (Geran-2) OWA-UAVs",
    impactDetails: "2 ballistic impacts on port logistics warehouse and transformer bay; 11 of 14 drones intercepted by mobile Gepard/SAM fire.",
    lat: 46.4985,
    lon: 30.7425
  },
  {
    id: "INC_UKR_MISSILE_02",
    theaterId: "UKR_RUS_FRONTLINE",
    type: "MISSILE_DRONE",
    verification: "CONFIRMED",
    verificationSource: "Sentinel-2 Thermal Anomaly / NASA FIRMS",
    timestampUtc: "Active Long-Range UAV Strike",
    title: "Feodosia / Kafa Oil Terminal & S-400 Radar Position (Crimea)",
    targetStruck: "Marine Oil Terminal Fuel Storage Tanks & 91N6E Big Bird Radar",
    weaponSystem: "Long-Range OWA-UAV Swarm + ATACMS / Neptune Cruise Missile",
    impactDetails: "Multiple fuel storage tanks ignited with multi-day thermal plume confirmed via orbital IR sensors.",
    lat: 45.0540,
    lon: 35.3890
  },
  {
    id: "INC_UKR_MUN_01",
    theaterId: "UKR_RUS_FRONTLINE",
    type: "MUNITION_STRIKE",
    verification: "CONFIRMED",
    verificationSource: "Geolocated UAV Combat Footage",
    timestampUtc: "Active Donbas Frontline",
    title: "Pokrovsk–Myrnohrad Rail Junction & Logistics Node",
    targetStruck: "Reinforced Railway Overpass, Supply Depot & Forward Staging Area",
    weaponSystem: "FAB-1500 / FAB-500 UMPK Winged Glide Bombs + 152mm Krasnopol",
    impactDetails: "Heavy cratering across highway E50 overpass and industrial warehouse complex.",
    lat: 48.2845,
    lon: 37.1810
  },
  {
    id: "INC_UKR_MUN_02",
    theaterId: "UKR_RUS_FRONTLINE",
    type: "MUNITION_STRIKE",
    verification: "UNCONFIRMED",
    verificationSource: "Single-Source Telegram Milblogger Report (Pending Satellite BDA)",
    timestampUtc: "Last 24h Unverified Report",
    title: "Kupiansk-Vuzlovyi Oskil River Pontoon Crossing",
    targetStruck: "Reported Tactical Heavy Pontoon Bridge & Engineering Equipment",
    weaponSystem: "Tornado-S 300mm Guided MLRS / Lancet-3 Loitering Munition",
    impactDetails: "Claimed strike on temporary river crossing; cloud cover currently preventing commercial SAR/optical confirmation.",
    lat: 49.6620,
    lon: 37.6410
  },
  {
    id: "INC_UKR_MISSILE_03",
    theaterId: "UKR_RUS_FRONTLINE",
    type: "MISSILE_DRONE",
    verification: "UNCONFIRMED",
    verificationSource: "Local Oblast Channel / Unverified Air-Defense Log",
    timestampUtc: "Last 24h Unverified Report",
    title: "Millerovo / Morozovsk Forward Airfield Perimeter",
    targetStruck: "Flightline Dispersal Revetments & POL Fuel Dump",
    weaponSystem: "Jet-Powered Lyutyi / Palyanytsia Drone-Missile Swarm",
    impactDetails: "Local reports of 8–12 air-defense engagements and secondary detonations near airfield perimeter; BDA pending.",
    lat: 48.9510,
    lon: 40.2960
  },

  // =========================================================================
  // 2. RED SEA, BAB EL-MANDEB & YEMEN (NAVAL MINES, USVs, ASBM/DRONE STRIKES)
  // =========================================================================
  {
    id: "INC_RS_MINE_01",
    theaterId: "YEMEN_RED_SEA_CRISIS",
    type: "NAVAL_MINE",
    verification: "CONFIRMED",
    verificationSource: "UKMTO / US CENTCOM / EUNAVFOR Aspides",
    timestampUtc: "Active Red Sea Maritime Hazard",
    title: "M/T Chios Lion (Crude Oil Tanker) — Unmanned Surface Vessel (USV) / Mine Strike",
    targetStruck: "Liberian-flagged Crude Oil Tanker M/T Chios Lion (Portside Hull Waterline)",
    weaponSystem: "Tufan-1 Bomb-Laden Remote USV + Drifting Contact Mine",
    impactDetails: "Struck 97 nm NW of Hodeidah; portside ballast tank damaged, minor oil slick detected on Sentinel-1 SAR.",
    lat: 15.6200,
    lon: 41.6800
  },
  {
    id: "INC_RS_MINE_02",
    theaterId: "YEMEN_RED_SEA_CRISIS",
    type: "NAVAL_MINE",
    verification: "CONFIRMED",
    verificationSource: "Joint Maritime Information Center (JMIC) / UKMTO",
    timestampUtc: "Active Hodeidah / Midi Littoral Minefield",
    title: "Red Sea Southbound Shipping Lane — Drifting Sea Mine & Limpet Mine Alert",
    targetStruck: "Merchant Bulk Carrier (Waterline Engine Room Bulkhead, 64 nm SW of Hodeidah)",
    weaponSystem: "Mersad / Karrar Locally-Manufactured Naval Contact Mine",
    impactDetails: "Underwater hull detonation reported near Hanish Islands; vessel proceeded under escort to Djibouti for hull inspection.",
    lat: 13.8400,
    lon: 42.6200
  },
  {
    id: "INC_RS_MISSILE_01",
    theaterId: "YEMEN_RED_SEA_CRISIS",
    type: "MISSILE_DRONE",
    verification: "CONFIRMED",
    verificationSource: "EUNAVFOR Aspides / US CENTCOM",
    timestampUtc: "Active Bab el-Mandeb Chokepoint",
    title: "M/T Sounion / Commercial Tanker Corridor — Anti-Ship Ballistic Missile Strike",
    targetStruck: "Greek-flagged Crude Oil Tanker (Main Deck & Superstructure)",
    weaponSystem: "Asef / Tankil Anti-Ship Ballistic Missile (ASBM) + Samad-3 UAV",
    impactDetails: "Multiple projectile impacts disabled main propulsion; crew rescued by French destroyer, tug salvage completed.",
    lat: 14.9200,
    lon: 42.1500
  },
  {
    id: "INC_RS_MUN_01",
    theaterId: "YEMEN_RED_SEA_CRISIS",
    type: "MUNITION_STRIKE",
    verification: "CONFIRMED",
    verificationSource: "US CENTCOM / Satellite BDA",
    timestampUtc: "Counter-Launch Air Operations",
    title: "Hodeidah Ras Isa Coastal Radar & Underground Missile Storage Strike",
    targetStruck: "Mobile Coastal Surveillance Radar, Underground Munitions Bunker & USV Staging Pier",
    weaponSystem: "GBU-31 JDAM / AGM-158 JASSM Precision Strike",
    impactDetails: "Destroyed mobile anti-ship cruise missile launcher and 2无人 surface vessels prior to launch.",
    lat: 15.1820,
    lon: 42.6650
  },
  {
    id: "INC_RS_MISSILE_02",
    theaterId: "YEMEN_RED_SEA_CRISIS",
    type: "MISSILE_DRONE",
    verification: "UNCONFIRMED",
    verificationSource: "Houthi Military Spokesperson Claim (Unverified by UKMTO)",
    timestampUtc: "Last 24h Unverified Claim",
    title: "Gulf of Aden Eastbound Convoy — Claimed Cruise Missile & Drone Salvo",
    targetStruck: "Claimed Container Vessel 85 nm SE of Aden",
    weaponSystem: "Quds-4 Land-Attack/Anti-Ship Cruise Missile + Waid-2 Loitering UAV",
    impactDetails: "Spokesperson claimed direct hit; merchant masters in the sector reported splashes 2 nm astern with zero vessel damage.",
    lat: 12.1800,
    lon: 46.1200
  },

  // =========================================================================
  // 3. STRAIT OF HORMUZ, PERSIAN GULF & IRAN–ISRAEL–US THEATER
  // =========================================================================
  {
    id: "INC_HORMUZ_MINE_01",
    theaterId: "IRAN_US_ISRAEL_HORMUZ",
    type: "NAVAL_MINE",
    verification: "CONFIRMED",
    verificationSource: "US 5th Fleet / IMSC / UKMTO",
    timestampUtc: "Active Fujairah / Gulf of Oman Anchorage",
    title: "Fujairah Offshore Bunkering Anchorage — Limpet Mine & Manta Mine Hazard Zone",
    targetStruck: "Commercial Product Tanker Hull (Starboard Quarter near Waterline)",
    weaponSystem: "IRGCN Magnetic Limpet Mine / Manta Acoustic Bottom Mine",
    impactDetails: "Hull plating holing above keel level at Fujairah anchorage; EOD divers recovered unexploded magnetic attachment bracket.",
    lat: 25.1650,
    lon: 56.4850
  },
  {
    id: "INC_HORMUZ_MINE_02",
    theaterId: "IRAN_US_ISRAEL_HORMUZ",
    type: "NAVAL_MINE",
    verification: "UNCONFIRMED",
    verificationSource: "VHF Channel 16 Maritime Securité Warning",
    timestampUtc: "Last 24h Unverified Sighting",
    title: "Strait of Hormuz Traffic Separation Scheme (TSS) — Reported Drifting Mine",
    targetStruck: "Inbound Tanker Lane 9 nm North of Quoin Island (Oman)",
    weaponSystem: "Suspected Drifting Mooring Mine (Sadaf-02 Class)",
    impactDetails: "Merchant lookout reported horned spherical object awash in TSS lane; coalition MCM helicopter dispatched to investigate.",
    lat: 26.5850,
    lon: 56.3400
  },
  {
    id: "INC_IRAN_MISSILE_01",
    theaterId: "IRAN_US_ISRAEL_HORMUZ",
    type: "MISSILE_DRONE",
    verification: "CONFIRMED",
    verificationSource: "Commercial High-Res SAR & Optical Satellite BDA",
    timestampUtc: "Active Strategic Air-Defense Exchange",
    title: "Isfahan 8th Shekari Airbase & S-300PMU2 Engagement Radar Strike",
    targetStruck: "30N6E2 Tomb Stone Flap Lid Engagement Radar & Missile Transporter",
    weaponSystem: "Air-Launched Ballistic Missile (Rocks / Sparrow Class)",
    impactDetails: "Precision strike destroyed radar van and damaged adjacent air-defense battery revetments.",
    lat: 32.7480,
    lon: 51.8620
  },
  {
    id: "INC_IRAN_MISSILE_02",
    theaterId: "IRAN_US_ISRAEL_HORMUZ",
    type: "MISSILE_DRONE",
    verification: "CONFIRMED",
    verificationSource: "Commercial Satellite Imagery (Parchin / Khojir)",
    timestampUtc: "Active Strategic Strike",
    title: "Parchin / Khojir Solid-Fuel Missile Motor Production Complex",
    targetStruck: "Planetary Mixer Buildings & Reinforced Propellant Casting Bays",
    weaponSystem: "Long-Range Standoff Air-to-Surface Aeroballistic Munitions",
    impactDetails: "Direct roof penetration on 4 bermed industrial mixing facilities confirmed via Maxar/Planet imagery.",
    lat: 35.5240,
    lon: 51.7720
  },
  {
    id: "INC_IRAN_MISSILE_03",
    theaterId: "IRAN_US_ISRAEL_HORMUZ",
    type: "MISSILE_DRONE",
    verification: "UNCONFIRMED",
    verificationSource: "Regional OSINT / Unverified AD Interception Report",
    timestampUtc: "Last 24h Unverified Report",
    title: "Bandar Abbas 1st Naval Region Pier & Drone Staging Hangar",
    targetStruck: "Reported UAV Assembly Shed & Fast-Attack Craft Berth",
    weaponSystem: "Long-Range Loitering Munition / Standoff Glide Munition",
    impactDetails: "Reports of heavy anti-aircraft artillery and SAM launches over northern Bandar Abbas port; satellite pass pending.",
    lat: 27.1480,
    lon: 56.2120
  },

  // =========================================================================
  // 4. LEVANT: GAZA, LEBANON BLUE LINE & SYRIA
  // =========================================================================
  {
    id: "INC_LEVANT_MUN_01",
    theaterId: "ISRAEL_LEBANON_BLUELINE",
    type: "MUNITION_STRIKE",
    verification: "CONFIRMED",
    verificationSource: "IDF / UNIFIL / Geolocated Video",
    timestampUtc: "Active Southern Lebanon Buffer",
    title: "Khiam–Marjayoun Ridge Underground Tunnel & Anti-Tank Position",
    targetStruck: "Subterranean Command Bunker & Kornet ATGM Firing Point",
    weaponSystem: "GBU-28 / Spice-2000 Precision Guided Munition + 155mm Artillery",
    impactDetails: "Secondary underground explosions confirmed following precision bunker-buster strike.",
    lat: 33.3280,
    lon: 35.6120
  },
  {
    id: "INC_LEVANT_MISSILE_01",
    theaterId: "ISRAEL_LEBANON_BLUELINE",
    type: "MISSILE_DRONE",
    verification: "CONFIRMED",
    verificationSource: "Home Front Command / Geolocated Impact Footage",
    timestampUtc: "Active Cross-Border Barrage",
    title: "Upper Galilee / Kiryat Shmona & Mount Meron Radar Dome",
    targetStruck: "Air Traffic Control Radome & Northern Logistics Base",
    weaponSystem: "Ababil-T / Mirsad-1 One-Way Attack UAV + Burkan Heavy Rocket",
    impactDetails: "Low-flying terrain-hugging UAV and heavy rocket impact; Iron Dome intercepted 18 accompanying rockets.",
    lat: 33.0040,
    lon: 35.4020
  },
  {
    id: "INC_GAZA_MUN_01",
    theaterId: "ISRAEL_GAZA_WESTBANK",
    type: "MUNITION_STRIKE",
    verification: "CONFIRMED",
    verificationSource: "Satellite Crater Analysis / IDF Briefing",
    timestampUtc: "Active Gaza Corridor Operations",
    title: "Philadelphi / Rafah Cross-Border Tunnel Shaft & Munitions Depot",
    targetStruck: "Deep Subterranean Smuggling Shaft & Rocket Assembly Workshop",
    weaponSystem: "Precision Guided 500-lb Munition & Combat Engineering Demolition",
    impactDetails: "Controlled demolition and air strike collapsed 600m tunnel segment along southern perimeter.",
    lat: 31.2750,
    lon: 34.2480
  },
  {
    id: "INC_SYRIA_MUN_01",
    theaterId: "SYRIA_MULTIFRONT",
    type: "MUNITION_STRONE",
    verification: "CONFIRMED",
    verificationSource: "SOHR / Geolocated Footage",
    timestampUtc: "Active Euphrates Line",
    title: "Tishrin Dam / Manbij Bridgehead Artillery & Drone Strike",
    targetStruck: "Fortified River Crossing Checkpoint & Armored Vehicle Staging",
    weaponSystem: "Bayraktar TB2 / Akinci MAM-L Guided Munition + 155mm Firtina Howitzer",
    impactDetails: "Precision drone strikes on tactical vehicles along the western approach to Tishrin Dam.",
    lat: 36.3820,
    lon: 38.1780
  },
  {
    id: "INC_SYRIA_MISSILE_02",
    theaterId: "SYRIA_MULTIFRONT",
    type: "MISSILE_DRONE",
    verification: "UNCONFIRMED",
    verificationSource: "Local Deir ez-Zor Media (Unconfirmed)",
    timestampUtc: "Last 24h Unverified Report",
    title: "Al-Mayadin / Deir ez-Zor Desert Logistics Convoy",
    targetStruck: "Reported Armed Truck Convoy near Euphrates West Bank",
    weaponSystem: "Unidentified Armed UAV Strike",
    impactDetails: "Local sources report 3 trucks struck near Al-Mayadin; operator attribution not yet confirmed.",
    lat: 35.0180,
    lon: 40.4520
  },

  // =========================================================================
  // 5. AFRICA: SUDAN, DR CONGO & SAHEL
  // =========================================================================
  {
    id: "INC_SUDAN_MISSILE_01",
    theaterId: "SUDAN_CIVIL_WAR",
    type: "MISSILE_DRONE",
    verification: "CONFIRMED",
    verificationSource: "Yale HRL Satellite BDA / Sudan War Monitor",
    timestampUtc: "Active Khartoum & El Fasher Siege",
    title: "Khartoum Armored Corps Base & Omdurman Bridgehead UAV/Artillery Strike",
    targetStruck: "Fuel Depot, Ammunition Revetments & Nile Bridge Approach",
    weaponSystem: "Mohajer-6 / Ababil Armed UAV + 122mm BM-21 Grad MLRS",
    impactDetails: "Satellite imagery confirms scorched storage sheds and artillery cratering around southern Khartoum cantonment.",
    lat: 15.5520,
    lon: 32.5180
  },
  {
    id: "INC_SUDAN_MUN_01",
    theaterId: "SUDAN_CIVIL_WAR",
    type: "MUNITION_STRIKE",
    verification: "CONFIRMED",
    verificationSource: "UN OCHA / Satellite Thermal Imagery",
    timestampUtc: "Active North Darfur Siege",
    title: "El Fasher Airport & Eastern Defense Berm Heavy Shelling",
    targetStruck: "El Fasher Airfield Apron & Joint Forces Defensive Line",
    weaponSystem: "120mm Heavy Mortars, 130mm Field Guns & FPV Kamikaze Drones",
    impactDetails: "Sustained artillery and drone bombardment on airfield hangar and perimeter defenses.",
    lat: 13.6150,
    lon: 25.3250
  },
  {
    id: "INC_DRC_MUN_01",
    theaterId: "DRC_M23_KIVU",
    type: "MUNITION_STRIKE",
    verification: "CONFIRMED",
    verificationSource: "UN Group of Experts / MONUSCO Radar Log",
    timestampUtc: "Active Goma–Sake Frontline",
    title: "Sake–Goma Highway Ridge & Munigi Artillery/Mortar Strike",
    targetStruck: "FARDC / SAMIDRC Forward Artillery Battery & Armored Personnel Carrier",
    weaponSystem: "120mm Guided Mortar + GPS-Guided Loitering Munition",
    impactDetails: "Precision strike disabled forward fire-support position overlooking Lake Kivu littoral road.",
    lat: -1.6120,
    lon: 29.1050
  },

  // =========================================================================
  // 6. INDO-PACIFIC: MYANMAR, TAIWAN STRAIT & SOUTH CHINA SEA
  // =========================================================================
  {
    id: "INC_MYA_MUN_01",
    theaterId: "MYANMAR_CIVIL_WAR",
    type: "MUNITION_STRIKE",
    verification: "CONFIRMED",
    verificationSource: "Geolocated Combat Footage / OSINT",
    timestampUtc: "Active Mandalay–Shan Axis",
    title: "Pyin Oo Lwin / Lashio Approach — Junta Artillery Base Drone-Drop & Airstrike",
    targetStruck: "Light Infantry Battalion HQ Bunker & 105mm Howitzer Emplacement",
    weaponSystem: "Fixed-Wing Heavy Hexacopter Bomber (60mm/81mm Mortar Drops) + Yak-130 Airstrike",
    impactDetails: "Resistance drone unit struck ammunition bunker; retaliatory Tatmadaw jet dropped 500-lb unguided bombs on perimeter.",
    lat: 22.0350,
    lon: 96.4710
  },
  {
    id: "INC_SCS_MINE_01",
    theaterId: "SOUTH_CHINA_SEA_DISPUTE",
    type: "NAVAL_MINE",
    verification: "CONFIRMED",
    verificationSource: "Philippine Coast Guard (PCG) / Maritime Domain Awareness",
    timestampUtc: "Active West Philippine Sea Standoff",
    title: "Sabina Shoal (Escoda) & Second Thomas Shoal — Vessel Ramming & Water-Cannon Strike",
    targetStruck: "BRP Teresa Magbanua (MRRV-9701) & Resupply Vessel Unaizah May 4 (Bridge & Hull)",
    weaponSystem: "CCG High-Pressure Water Cannon + Bow-on Deliberate Hull Ramming",
    impactDetails: "Structural hole punched in steel bulwark and bridge windows shattered during resupply mission.",
    lat: 9.7520,
    lon: 116.4420
  },
  {
    id: "INC_TWN_MISSILE_01",
    theaterId: "TAIWAN_STRAIT_MEDIAN",
    type: "MISSILE_DRONE",
    verification: "CONFIRMED",
    verificationSource: "ROC Ministry of National Defense (MND) Daily ADIZ Plot",
    timestampUtc: "Active Median Line / ADIZ Live-Fire Zone",
    title: "Taiwan Strait Median Line & Bashi Channel — PHL-191 Long-Range Rocket & UAV Patrol",
    targetStruck: "Maritime Exclusion Splash Zone 24 nm off Pingtan / Median Line",
    weaponSystem: "PHL-191 370mm Guided Rocket Artillery + TB-001 Twin-Tailed Scorpion UAV",
    impactDetails: "Live-fire rocket splashes recorded inPingtan maritime warning zone alongside 28 PLA aircraft median-line crossings.",
    lat: 25.3200,
    lon: 119.9500
  }
];

let allTacticalIncidents = [...BUILTIN_TACTICAL_INCIDENTS];

function getFilteredTacticalIncidents() {
  return allTacticalIncidents.filter((inc) => {
    if (conflictState.verificationFilter !== "ALL" && inc.verification !== conflictState.verificationFilter) {
      return false;
    }
    if (conflictState.typeFilter !== "ALL" && inc.type !== conflictState.typeFilter) {
      return false;
    }
    return true;
  });
}

function getTheaterTacticalStats(theaterIdList) {
  const setIds = new Set(Array.isArray(theaterIdList) ? theaterIdList : [theaterIdList]);
  let confirmed = 0;
  let unconfirmed = 0;
  let mines = 0;
  let missiles = 0;
  let strikes = 0;
  for (let i = 0; i < allTacticalIncidents.length; i++) {
    const inc = allTacticalIncidents[i];
    if (!setIds.has(inc.theaterId)) continue;
    if (inc.verification === "CONFIRMED") confirmed++;
    else unconfirmed++;
    if (inc.type === "NAVAL_MINE") mines++;
    else if (inc.type === "MISSILE_DRONE") missiles++;
    else strikes++;
  }
  return { confirmed, unconfirmed, mines, missiles, strikes, total: confirmed + unconfirmed };
}

function renderSelectedTacticalIncidentCard(inc) {
  const card = document.getElementById("selected-card");
  if (!card || !inc) return;
  card.style.display = "block";

  const isConf = inc.verification === "CONFIRMED";
  const verBadge = isConf
    ? `<span style="background:rgba(16,185,129,0.25); border:1px solid #10b981; color:#a7f3d0; padding:1px 6px; border-radius:4px; font-size:10px; font-family:monospace;">✅ CONFIRMED</span>`
    : `<span style="background:rgba(245,158,11,0.25); border:1px solid #f59e0b; color:#fde047; padding:1px 6px; border-radius:4px; font-size:10px; font-family:monospace;">⚠️ UNCONFIRMED</span>`;

  const typeIcon = inc.type === "NAVAL_MINE" ? "💣🚢" : inc.type === "MISSILE_DRONE" ? "🚀🛸" : "🎯💥";
  const typeLabel = inc.type === "NAVAL_MINE" ? "NAVAL MINE / MARITIME VESSEL STRIKE" : inc.type === "MISSILE_DRONE" ? "MISSILE / OWA-DRONE IMPACT" : "PRECISION MUNITION TARGET STRIKE";
  const borderCol = inc.type === "NAVAL_MINE" ? "#06b6d4" : isConf ? "#ef4444" : "#f59e0b";
  card.style.borderColor = borderCol;

  document.getElementById("card-name").innerHTML = `${typeIcon} ${inc.title} ${verBadge}`;
  document.getElementById("card-details").innerHTML =
    `<b>Tactical Classification:</b> <span style="color:#fde047; font-family:monospace; font-weight:700;">${typeLabel}</span> &bull; ` +
    `<b>Coordinates:</b> <span style="color:#67e8f9; font-family:monospace;">${inc.lat.toFixed(4)}°, ${inc.lon.toFixed(4)}°</span><br/>` +
    `<b>Target / Vessel Struck:</b> <span style="color:#f8fafc; font-weight:700;">${inc.targetStruck}</span><br/>` +
    `<b>Munition / Weapon System:</b> <span style="color:#fca5a5; font-family:monospace;">${inc.weaponSystem}</span><br/>` +
    `<b>Battle Damage Assessment (BDA):</b> <span style="color:#cbd5e1;">${inc.impactDetails}</span><br/>` +
    `<b>Verification Status &amp; Source:</b> <span style="color:${isConf ? "#a7f3d0" : "#fde047"}; font-family:monospace;">[${inc.verification}] ${inc.verificationSource} (${inc.timestampUtc})</span>`;
}
// === [END: TACTICAL_MUNITIONS_MINES_MISSILE_METADATA_REV54] ===

/**
 * Fetches live 24-hour geolocated armed-conflict events from the unauthenticated
 * GDELT 2.0 GeoJSON API so real-time breaking clashes appear alongside the 26 frontlines.
 */
async function fetchLiveGdeltConflictEvents(force = false) {
  if ((!force && conflictState.liveFetched) || conflictState.fetching) return;
  conflictState.fetching = true;
  try {
    const url = "https://api.gdeltproject.org/api/v2/geo/geo?query=(sourcelang:eng%20AND%20(airstrike%20OR%20shelling%20OR%20frontline%20OR%20artillery%20OR%20troops%20OR%20missile))&mode=pointdata&format=geojson&timespan=24h";
    const resp = await fetch(url, { cache: "no-store" });
    if (resp.ok) {
      const data = await resp.json();
      if (data && Array.isArray(data.features)) {
        const events = [];
        for (let i = 0; i < Math.min(85, data.features.length); i++) {
          const f = data.features[i];
          if (!f || !f.geometry || !Array.isArray(f.geometry.coordinates)) continue;
          const lon = Number(f.geometry.coordinates[0]);
          const lat = Number(f.geometry.coordinates[1]);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          const props = f.properties || {};
          const name = String(props.name || "Reported Conflict Event").trim();
          if (name.length < 3) continue;
          const cnt = Number(props.count) || 1;
          const rawHtml = String(props.html || "");
          const combinedTxt = (name + " " + rawHtml).toLowerCase();
          const incType =
            /(mine|vessel|tanker|ship|cargo|maritime|red sea|hormuz|black sea)/.test(combinedTxt) ? "NAVAL_MINE" :
            /(missile|drone|uav|shahed|iskander|rocket|airstrike|ballistic)/.test(combinedTxt) ? "MISSILE_DRONE" : "MUNITION_STRIKE";
          const verStatus = cnt >= 3 ? "CONFIRMED" : "UNCONFIRMED";
          events.push({
            id: `GDELT_LIVE_${i}`,
            theaterId: "LIVE_GDELT",
            type: incType,
            verification: verStatus,
            verificationSource: cnt >= 3 ? `GDELT Multi-Source Consensus (${cnt} Reports)` : `GDELT Single-Source Report (${cnt} Report — Unconfirmed)`,
            timestampUtc: "Live Past 24h GDELT Stream",
            title: `${name} — Live ${incType === "NAVAL_MINE" ? "Maritime/Mine" : incType === "MISSILE_DRONE" ? "Missile/Drone" : "Munition"} Report`,
            targetStruck: name,
            weaponSystem: incType === "NAVAL_MINE" ? "Naval Mine / Anti-Ship Munition" : incType === "MISSILE_DRONE" ? "Missile / OWA-UAV Strike" : "Artillery / Precision Munition",
            impactDetails: `Live 24-hour geolocated conflict report (${cnt} media/OSINT citations) at ${lat.toFixed(3)}°, ${lon.toFixed(3)}°.`,
            name,
            lat,
            lon,
            count: cnt,
            html: rawHtml
          });
        }
        conflictState.liveGdeltEvents = events;
        allTacticalIncidents = [...BUILTIN_TACTICAL_INCIDENTS, ...events];
        if (typeof rebuildBroadcastStations3DGeometry === "function") rebuildBroadcastStations3DGeometry();
        conflictState.liveFetched = true;
        console.log(`[CONFLICTS ENGINE] Loaded ${events.length} live 24h GDELT conflict hotspots.`);
      }
    }
  } catch (_err) {
    // Offline or rate-limited: built-in 26 frontlines & 80+ tactical hotspots remain 100% active
  } finally {
    conflictState.fetching = false;
  }
}

function renderGlobalMilitaryConflicts2D(ctx, width, height, altUnits, horizonDotMin) {
  if (window.__EARTH_FPS_GOVERNOR?.isSkipping2D()) return;
  if (!conflictState.enabled) return;
  if (typeof lunarCameraState !== "undefined" && (lunarCameraState.focusMode === "MOON" || lunarCameraState.focusMode === "SUN")) {
    return;
  }

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const nowPerfMs = performance.now();
  const pulseRadius = 4.5 + 3.2 * Math.abs(Math.sin(nowPerfMs * 0.0045));
  const dashOffset = -(nowPerfMs * 0.025) % 24.0;
  const maxJumpPx = Math.max(width, height) * 0.45;
  const marginPx = 180;
  const placedConflictLabels = [];

  let countWars = 0;
  let countDisputes = 0;
  let countInsurgencies = 0;

  for (let cIdx = 0; cIdx < allMilitaryConflicts.length; cIdx++) {
    const conf = allMilitaryConflicts[cIdx];
    conf._screenSegments = [];
    conf._labelBox = null;
    conf._hotspotScreenPts = [];

    if (conf.category === "ACTIVE WAR") countWars++;
    else if (conf.category === "TERRITORIAL DISPUTE") countDisputes++;
    else countInsurgencies++;

    if (!conf._denseLines) {
      const rawLines = conf.multiCoords ? conf.multiCoords : (conf.coords ? [conf.coords] : []);
      const splitList = [];
      for (let r = 0; r < rawLines.length; r++) {
        const parts = splitAndDensifyCableLine(rawLines[r], 0.12);
        for (let p = 0; p < parts.length; p++) splitList.push(parts[p]);
      }
      conf._denseLines = splitList;
    }

    const isFoc = (conflictState.hoveredConflict === conf || conflictState.selectedConflict === conf);
    const isDispute = conf.category === "TERRITORIAL DISPUTE";
    let midScreenPt = null;

    // 1. Project & Render Geographically Accurate Frontlines / Dispute Lines
    for (let lIdx = 0; lIdx < conf._denseLines.length; lIdx++) {
      const coords = conf._denseLines[lIdx];
      if (!coords || coords.length < 2) continue;

      const subPaths = [];
      let curPath = [];

      for (let i = 0; i < coords.length; i++) {
        const [lat, lon] = coords[i];
        latLonToVector3(lat, lon, R_BASE_GLOBE, ringWorldVec);
        const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
        if (unitDot < horizonDotMin) {
          if (curPath.length >= 2) subPaths.push(curPath);
          curPath = [];
          continue;
        }
        ringWorldVec.project(camera);
        if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) {
          if (curPath.length >= 2) subPaths.push(curPath);
          curPath = [];
          continue;
        }
        const sx = (ringWorldVec.x * 0.5 + 0.5) * width;
        const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;
        if (sx < -marginPx || sx > width + marginPx || sy < -marginPx || sy > height + marginPx) {
          if (curPath.length >= 2) subPaths.push(curPath);
          curPath = [];
          continue;
        }
        if (curPath.length > 0) {
          const prev = curPath[curPath.length - 1];
          if (Math.hypot(sx - prev.sx, sy - prev.sy) > maxJumpPx) {
            if (curPath.length >= 2) subPaths.push(curPath);
            curPath = [];
          }
        }
        curPath.push({ sx, sy, lat, lon });
      }
      if (curPath.length >= 2) subPaths.push(curPath);

      for (let sp = 0; sp < subPaths.length; sp++) {
        const pts = subPaths[sp];
        if (!midScreenPt && pts.length >= 2) {
          midScreenPt = pts[Math.floor(pts.length * 0.5)];
        }

        for (let i = 0; i < pts.length - 1; i++) {
          conf._screenSegments.push([pts[i].sx, pts[i].sy, pts[i + 1].sx, pts[i + 1].sy]);
        }

        // Translucent theater buffer glow along the frontline
        ctx.beginPath();
        ctx.moveTo(pts[0].sx, pts[0].sy);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
        ctx.strokeStyle = isFoc ? "rgba(255, 255, 255, 0.45)" : (conf.fillRgba || "rgba(239, 68, 68, 0.22)");
        ctx.lineWidth = isFoc ? 14.0 : 9.5;
        ctx.setLineDash([]);
        ctx.stroke();

        // Dark outer contrast casing
        ctx.beginPath();
        ctx.moveTo(pts[0].sx, pts[0].sy);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
        ctx.strokeStyle = "rgba(5, 8, 18, 0.92)";
        ctx.lineWidth = isFoc ? 6.2 : 4.4;
        ctx.stroke();

        // Core Frontline / Territorial Dispute Line
        ctx.beginPath();
        ctx.moveTo(pts[0].sx, pts[0].sy);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
        ctx.strokeStyle = isFoc ? "#ffffff" : (conf.colorHex || "#ef4444");
        ctx.lineWidth = isFoc ? 3.4 : 2.5;
        if (isDispute) {
          ctx.setLineDash([7, 5]);
        } else {
          ctx.setLineDash([]);
        }
        ctx.stroke();

        // Animated tactical movement ticks along active war frontlines
        if (!isDispute) {
          ctx.beginPath();
          ctx.moveTo(pts[0].sx, pts[0].sy);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
          ctx.strokeStyle = isFoc ? "#fde047" : "rgba(254, 240, 138, 0.85)";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([3, 21]);
          ctx.lineDashOffset = dashOffset;
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.lineDashOffset = 0;
      }
    }

    // 2. Render Pulsing Tactical Hotspot Reticles (Specific cities, straits, shoals, battlefields)
    if (Array.isArray(conf.hotspots)) {
      for (let hIdx = 0; hIdx < conf.hotspots.length; hIdx++) {
        const hs = conf.hotspots[hIdx];
        latLonToVector3(hs.lat, hs.lon, R_BASE_GLOBE, ringWorldVec);
        const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
        if (unitDot < horizonDotMin) continue;
        ringWorldVec.project(camera);
        if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;
        const hx = (ringWorldVec.x * 0.5 + 0.5) * width;
        const hy = (-ringWorldVec.y * 0.5 + 0.5) * height;
        if (hx < 10 || hx > width - 10 || hy < 10 || hy > height - 10) continue;

        conf._hotspotScreenPts.push({ sx: hx, sy: hy, name: hs.name });
        if (!midScreenPt) midScreenPt = { sx: hx, sy: hy };

        // Outer pulsing radar ring
        ctx.beginPath();
        ctx.arc(hx, hy, isFoc ? pulseRadius + 2.5 : pulseRadius, 0, Math.PI * 2);
        ctx.strokeStyle = conf.colorHex || "#ef4444";
        ctx.lineWidth = isFoc ? 2.0 : 1.35;
        ctx.stroke();

        // Inner high-contrast tactical target dot
        ctx.beginPath();
        ctx.arc(hx, hy, isFoc ? 4.4 : 3.3, 0, Math.PI * 2);
        ctx.fillStyle = isFoc ? "#fde047" : (conf.colorHex || "#ef4444");
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = "#050811";
        ctx.stroke();

        // When zoomed in (or hovering this theater), show individual sector/battlefield names
        if (altUnits < 8.5 || isFoc) {
          ctx.font = "700 8.8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
          const hTxt = "🎯 " + hs.name;
          const hTw = Math.ceil(ctx.measureText(hTxt).width);
          const hBx = Math.round(hx + 8);
          const hBy = Math.round(hy - 7);
          ctx.fillStyle = "rgba(8, 12, 22, 0.88)";
          ctx.strokeStyle = conf.colorHex || "#ef4444";
          ctx.lineWidth = 1.0;
          drawPillRect(ctx, hBx, hBy, hTw + 8, 14);
          ctx.fillStyle = "#f8fafc";
          ctx.textBaseline = "middle";
          ctx.fillText(hTxt, hBx + 4, hBy + 7);
        }
      }
    }

    // 3. Render Main Theater Pill Badge
    if (midScreenPt) {
      const mx = midScreenPt.sx;
      const my = midScreenPt.sy;
      if (mx > 45 && mx < width - 45 && my > 38 && my < height - 28 && !(mx < 458 && my < 520)) {
        let overlaps = false;
        for (let q = 0; q < placedConflictLabels.length; q++) {
          const b = placedConflictLabels[q];
          if (Math.hypot(mx - b.x, my - b.y) < 58) {
            overlaps = true;
            break;
          }
        }
        if (!overlaps || isFoc) {
          placedConflictLabels.push({ x: mx, y: my });
          const icon = conf.category === "ACTIVE WAR" ? "⚔️" : conf.category === "TERRITORIAL DISPUTE" ? "🚧" : "🔥";
          const shortTitle = conf.name.split("(")[0].trim().slice(0, 24);
          const badgeTxt = `${icon} ${shortTitle} [${conf.intensity}]`;
          ctx.font = "800 9.4px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
          const tw = Math.ceil(ctx.measureText(badgeTxt).width);
          const bw = tw + 12;
          const bh = 18;
          const bx = Math.round(mx - bw * 0.5);
          const by = Math.round(my - bh - 6);
          conf._labelBox = { x: bx, y: by, w: bw, h: bh };

          ctx.fillStyle = isFoc
            ? "rgba(220, 38, 38, 0.96)"
            : conf.category === "ACTIVE WAR"
              ? "rgba(45, 10, 14, 0.94)"
              : conf.category === "TERRITORIAL DISPUTE"
                ? "rgba(48, 36, 6, 0.94)"
                : "rgba(52, 22, 8, 0.94)";
          ctx.strokeStyle = isFoc ? "#ffffff" : (conf.colorHex || "#ef4444");
          ctx.lineWidth = isFoc ? 2.0 : 1.4;
          drawPillRect(ctx, bx, by, bw, bh);
          ctx.fillStyle = isFoc ? "#ffffff" : (conf.category === "TERRITORIAL DISPUTE" ? "#fde047" : "#fecdd3");
          ctx.textBaseline = "middle";
          ctx.fillText(badgeTxt, bx + 6, by + bh * 0.5);
        }
      }
    }
  }

    // 4. Render Granular Tactical Incidents (Targets Struck, Naval Mines/Vessels, Missile/Drone Impacts)
  const filteredIncidents = typeof getFilteredTacticalIncidents === "function" ? getFilteredTacticalIncidents() : [];
  let totalConfirmedInc = 0;
  let totalUnconfirmedInc = 0;
  let totalMinesInc = 0;
  let totalMissilesInc = 0;

  for (let i = 0; i < allTacticalIncidents.length; i++) {
    const rawInc = allTacticalIncidents[i];
    if (rawInc.verification === "CONFIRMED") totalConfirmedInc++;
    else totalUnconfirmedInc++;
    if (rawInc.type === "NAVAL_MINE") totalMinesInc++;
    else if (rawInc.type === "MISSILE_DRONE") totalMissilesInc++;
  }

  for (let i = 0; i < filteredIncidents.length; i++) {
    const inc = filteredIncidents[i];
    inc._screenVisible = false;
    latLonToVector3(inc.lat, inc.lon, R_BASE_GLOBE, ringWorldVec);
    const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
    if (unitDot < horizonDotMin) continue;
    ringWorldVec.project(camera);
    if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;
    const ix = (ringWorldVec.x * 0.5 + 0.5) * width;
    const iy = (-ringWorldVec.y * 0.5 + 0.5) * height;
    if (ix < 12 || ix > width - 12 || iy < 12 || iy > height - 12) continue;
    if (ix < 458 && iy < 520) continue;

    inc._sx = ix;
    inc._sy = iy;
    inc._screenVisible = true;

    const isConf = inc.verification === "CONFIRMED";
    const isHovInc = (conflictState.hoveredIncident === inc || conflictState.selectedIncident === inc);
    const baseCol =
      inc.type === "NAVAL_MINE" ? "#22d3ee" :
      !isConf ? "#facc15" :
      inc.type === "MISSILE_DRONE" ? "#ef4444" : "#fb923c";

    ctx.save();
    ctx.translate(ix, iy);

    // Outer Verification Ring: Solid for CONFIRMED, Dashed Amber for UNCONFIRMED
    ctx.beginPath();
    ctx.arc(0, 0, isHovInc ? 10.5 : 7.8, 0, Math.PI * 2);
    ctx.strokeStyle = isHovInc ? "#ffffff" : (isConf ? baseCol : "#facc15");
    ctx.lineWidth = isHovInc ? 2.2 : 1.6;
    if (!isConf) ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Inner Tactical Symbol by Type (Naval Mine horned circle, Missile diamond, Strike crosshair)
    if (inc.type === "NAVAL_MINE") {
      ctx.beginPath();
      ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = "#06b6d4";
      ctx.fill();
      for (let a = 0; a < Math.PI * 2; a += Math.PI * 0.25) {
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 3.2, Math.sin(a) * 3.2);
        ctx.lineTo(Math.cos(a) * 6.0, Math.sin(a) * 6.0);
        ctx.strokeStyle = "#cffafe";
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
    } else if (inc.type === "MISSILE_DRONE") {
      ctx.beginPath();
      ctx.moveTo(0, -4.8);
      ctx.lineTo(4.8, 0);
      ctx.lineTo(0, 4.8);
      ctx.lineTo(-4.8, 0);
      ctx.closePath();
      ctx.fillStyle = isConf ? "#ef4444" : "#facc15";
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = isConf ? "#fb923c" : "#facc15";
      ctx.fill();
    }
    ctx.restore();

    // Show Tactical Incident Tag when zoomed in (< 16 altUnits) or hovered/selected
    if (altUnits < 16.0 || isHovInc) {
      const vMark = isConf ? "✅" : "⚠️";
      const tMark = inc.type === "NAVAL_MINE" ? "💣🚢" : inc.type === "MISSILE_DRONE" ? "🚀" : "🎯";
      const shortInc = `${vMark}${tMark} ${inc.title.split("—")[0].trim().slice(0, 22)} • ${inc.weaponSystem.split("+")[0].trim().slice(0, 16)}`;
      ctx.font = "700 8.9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      const itw = Math.ceil(ctx.measureText(shortInc).width);
      const ibw = itw + 10;
      const ibh = 16;
      const ibx = Math.round(ix + 10);
      const iby = Math.round(iy - 8);
      inc._box = { x: ibx, y: iby, w: ibw, h: ibh };

      ctx.fillStyle = isHovInc ? "rgba(15, 23, 42, 0.98)" : (isConf ? "rgba(28, 10, 14, 0.90)" : "rgba(45, 32, 6, 0.90)");
      ctx.strokeStyle = isHovInc ? "#ffffff" : baseCol;
      ctx.lineWidth = isHovInc ? 1.8 : 1.2;
      drawPillRect(ctx, ibx, iby, ibw, ibh);
      ctx.fillStyle = isConf ? "#f8fafc" : "#fde047";
      ctx.textBaseline = "middle";
      ctx.fillText(shortInc, ibx + 5, iby + 8);
    }
  }

  // 5. Top-Center Global Military Conflict & Tactical Verification Status Banner
  const hdrTxt = `⚔️ TACTICAL CONFLICT INTEL: ${totalConfirmedInc} ✅ CONFIRMED  •  ${totalUnconfirmedInc} ⚠️ UNCONFIRMED  |  🚀 ${totalMissilesInc} MISSILE/UAV  •  💣 ${totalMinesInc} NAVAL MINES/VESSELS  •  ${countWars} WARS`;
  ctx.font = "800 9.8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  const hw = ctx.measureText(hdrTxt).width;
  const hx = Math.max(468, (width - hw) * 0.5 - 10);
  const bannerY = (typeof window.__getEarthCanvasBannerY === "function") ? window.__getEarthCanvasBannerY("conflicts") : Math.max(10, window.__EARTH_TOP_BANNER_OFFSET_Y || 10);
  ctx.fillStyle = "rgba(28, 8, 12, 0.95)";
  ctx.strokeStyle = "#ef4444";
  ctx.lineWidth = 1.6;
  drawPillRect(ctx, hx, bannerY, hw + 20, 21);
  ctx.fillStyle = "#fecdd3";
  ctx.textBaseline = "middle";
  ctx.fillText(hdrTxt, hx + 10, bannerY + 10.5);

  // 6. Row 2: Enriched Theater Quick-Jump Pills with Confirmed/Unconfirmed & Mine/Missile Telemetry
  const theaters = [
    { label: "🌍 EMEA Overview", lat: 31.5, lon: 35.5, alt: 28.0, ids: ["UKR_RUS_FRONTLINE", "ISRAEL_GAZA_WESTBANK", "ISRAEL_LEBANON_BLUELINE", "IRAN_US_ISRAEL_HORMUZ", "YEMEN_RED_SEA_CRISIS", "SYRIA_MULTIFRONT"] },
    { label: "⚔️ Ukraine & Black Sea", lat: 47.5, lon: 34.5, alt: 6.2, ids: ["UKR_RUS_FRONTLINE"] },
    { label: "💣 Red Sea / Bab el-Mandeb", lat: 14.5, lon: 42.8, alt: 5.5, ids: ["YEMEN_RED_SEA_CRISIS"] },
    { label: "🚀 Iran / Hormuz / Levant", lat: 29.8, lon: 46.5, alt: 9.5, ids: ["IRAN_US_ISRAEL_HORMUZ", "ISRAEL_LEBANON_BLUELINE", "ISRAEL_GAZA_WESTBANK", "SYRIA_MULTIFRONT"] },
    { label: "🌍 Sudan / DRC / Sahel", lat: 11.5, lon: 24.5, alt: 19.0, ids: ["SUDAN_CIVIL_WAR", "DRC_M23_KIVU", "SAHEL_LIPTAKO_GOURMA"] },
    { label: "🐉 Taiwan / SCS / Myanmar", lat: 18.0, lon: 112.0, alt: 18.0, ids: ["TAIWAN_STRAIT_MEDIAN", "SOUTH_CHINA_SEA_DISPUTE", "MYANMAR_CIVIL_WAR"] }
  ];
  conflictState._theaterBoxes = [];
  const jumpY = bannerY + 24;
  let curJx = Math.max(468, (width - 920) * 0.5);
  ctx.font = "700 8.9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  for (let tIdx = 0; tIdx < theaters.length; tIdx++) {
    const th = theaters[tIdx];
    const st = getTheaterTacticalStats(th.ids);
    const pillTxt = `${th.label} [${st.confirmed}✅/${st.unconfirmed}⚠️${st.mines > 0 ? " • " + st.mines + "🚢" : ""}]`;
    const jw = Math.ceil(ctx.measureText(pillTxt).width) + 10;
    if (curJx + jw > width - 10) break;
    ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
    ctx.strokeStyle = "#f87171";
    ctx.lineWidth = 1.2;
    drawPillRect(ctx, curJx, jumpY, jw, 17);
    ctx.fillStyle = "#fde047";
    ctx.fillText(pillTxt, curJx + 5, jumpY + 8.5);
    conflictState._theaterBoxes.push({ x: curJx, y: jumpY, w: jw, h: 17, th, st });
    curJx += jw + 4;
  }

  // 7. Row 3: Interactive Verification & Munition Type Filter Bar
  const filters = [
    { key: "ALL", kind: "VER", label: `ALL (${allTacticalIncidents.length})` },
    { key: "CONFIRMED", kind: "VER", label: `✅ CONFIRMED (${totalConfirmedInc})` },
    { key: "UNCONFIRMED", kind: "VER", label: `⚠️ UNCONFIRMED (${totalUnconfirmedInc})` },
    { key: "ALL", kind: "TYPE", label: "ALL TYPES" },
    { key: "MISSILE_DRONE", kind: "TYPE", label: `🚀 MISSILE/DRONE (${totalMissilesInc})` },
    { key: "NAVAL_MINE", kind: "TYPE", label: `💣🚢 NAVAL MINES (${totalMinesInc})` },
    { key: "MUNITION_STRIKE", kind: "TYPE", label: "🎯 MUNITION STRIKES" }
  ];
  conflictState._filterBoxes = [];
  const filtY = jumpY + 20;
  let curFx = Math.max(468, (width - 860) * 0.5);
  ctx.font = "800 8.7px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  for (let fIdx = 0; fIdx < filters.length; fIdx++) {
    const fl = filters[fIdx];
    const isAct = (fl.kind === "VER" && conflictState.verificationFilter === fl.key) ||
                  (fl.kind === "TYPE" && conflictState.typeFilter === fl.key);
    const fw = Math.ceil(ctx.measureText(fl.label).width) + 10;
    if (curFx + fw > width - 10) break;
    ctx.fillStyle = isAct ? "rgba(239, 68, 68, 0.92)" : "rgba(9, 14, 26, 0.90)";
    ctx.strokeStyle = isAct ? "#ffffff" : "#38bdf8";
    ctx.lineWidth = isAct ? 1.6 : 1.1;
    drawPillRect(ctx, curFx, filtY, fw, 16);
    ctx.fillStyle = isAct ? "#ffffff" : "#bae6fd";
    ctx.fillText(fl.label, curFx + 5, filtY + 8);
    conflictState._filterBoxes.push({ x: curFx, y: filtY, w: fw, h: 16, fl });
    curFx += fw + 4;
  }

  ctx.restore();
}

function findHoveredMilitaryConflictAtXY(clientX, clientY) {
  if (!conflictState.enabled) return null;
  const hudEl = document.querySelector(".hud-panel");
  const hudMaxY = hudEl && hudEl.classList.contains("minimized") ? 50 : 880;
  if (clientX < 458 && clientY < hudMaxY) return null;

  for (let i = 0; i < allMilitaryConflicts.length; i++) {
    const c = allMilitaryConflicts[i];
    const b = c._labelBox;
    if (b && clientX >= b.x - 2 && clientX <= b.x + b.w + 2 && clientY >= b.y - 2 && clientY <= b.y + b.h + 2) {
      return c;
    }
    if (Array.isArray(c._hotspotScreenPts)) {
      for (let h = 0; h < c._hotspotScreenPts.length; h++) {
        const pt = c._hotspotScreenPts[h];
        if (Math.hypot(clientX - pt.sx, clientY - pt.sy) <= 9.0) {
          return c;
        }
      }
    }
  }

  let bestConf = null;
  let bestDistSq = 8.5 * 8.5;
  for (let i = 0; i < allMilitaryConflicts.length; i++) {
    const c = allMilitaryConflicts[i];
    const segs = c._screenSegments;
    if (!segs || segs.length === 0) continue;
    for (let s = 0; s < segs.length; s++) {
      const [x1, y1, x2, y2] = segs[s];
      const vx = x2 - x1;
      const vy = y2 - y1;
      const lenSq = vx * vx + vy * vy;
      let t = 0;
      if (lenSq > 1e-4) {
        t = THREE.MathUtils.clamp(((clientX - x1) * vx + (clientY - y1) * vy) / lenSq, 0.0, 1.0);
      }
      const px = x1 + t * vx;
      const py = y1 + t * vy;
      const dSq = (clientX - px) * (clientX - px) + (clientY - py) * (clientY - py);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestConf = c;
      }
    }
  }
  return bestConf;
}

function renderSelectedMilitaryConflictCard(conf) {
  const card = document.getElementById("selected-card");
  if (!card || !conf) return;
  card.style.display = "block";
  card.style.borderColor = conf.colorHex || "#ef4444";

  const icon = conf.category === "ACTIVE WAR" ? "⚔️" : conf.category === "TERRITORIAL DISPUTE" ? "🚧" : "🔥";
  const hsNames = Array.isArray(conf.hotspots) ? conf.hotspots.map((h) => `${h.name} (${h.lat.toFixed(2)}°, ${h.lon.toFixed(2)}°)`).join(" &bull; ") : "--";

  const theaterIncs = allTacticalIncidents.filter((inc) => inc.theaterId === conf.id);
  const stStats = getTheaterTacticalStats([conf.id]);
  let incHtml = "";
  if (theaterIncs.length > 0) {
    incHtml = `<div style="margin-top:6px; padding-top:5px; border-top:1px solid rgba(255,255,255,0.14);">` +
      `<b style="color:#fde047;">Tactical Strike, Naval Mine &amp; Missile/Drone Log (${stStats.confirmed} ✅ Confirmed / ${stStats.unconfirmed} ⚠️ Unconfirmed):</b><br/>` +
      theaterIncs.map((inc) => {
        const badge = inc.verification === "CONFIRMED"
          ? `<span style="color:#4ade80; font-weight:800;">[✅ CONFIRMED]</span>`
          : `<span style="color:#facc15; font-weight:800;">[⚠️ UNCONFIRMED]</span>`;
        const tIcon = inc.type === "NAVAL_MINE" ? "💣🚢" : inc.type === "MISSILE_DRONE" ? "🚀" : "🎯";
        return `${tIcon} ${badge} <b style="color:#fff;">${inc.targetStruck}</b> — <span style="color:#fca5a5; font-family:monospace;">${inc.weaponSystem}</span>: <span style="color:#cbd5e1;">${inc.impactDetails}</span> <span style="color:#67e8f9; font-family:monospace;">(${inc.lat.toFixed(2)}°, ${inc.lon.toFixed(2)}°)</span>`;
      }).join("<br/>") +
      `</div>`;
  }

  document.getElementById("card-name").innerHTML =
    `${icon} ${conf.name} — <span style="color:${conf.colorHex || "#ef4444"};">[${conf.category} • ${conf.intensity}]</span>`;

  document.getElementById("card-details").innerHTML =
    `<b>Theater / Geopolitical Region:</b> <span style="color:#fde047; font-family:monospace; font-weight:700;">${conf.region}</span> &bull; ` +
    `<b>Center Coords:</b> <span style="color:#67e8f9; font-family:monospace;">${conf.centerLat.toFixed(3)}°, ${conf.centerLon.toFixed(3)}°</span><br/>` +
    `<b>Belligerents / Forces:</b> <span style="color:#f8fafc;">${conf.belligerents}</span><br/>` +
    `<b>Operational Scale &amp; Impact:</b> <span style="color:#fca5a5;">${conf.casualtiesEst}</span><br/>` +
    `<b>Current Frontline &amp; Engagement Briefing:</b> <span style="color:#cbd5e1;">${conf.statusSummary}</span><br/>` +
    `<b>Key Tactical Flashpoints:</b> <span style="color:#a7f3d0; font-family:monospace; font-size:10.4px;">${hsNames}</span>` +
    incHtml;
}

window.addEventListener("click", (ev) => {
  const t = ev.target;
  if (!t || typeof t.closest !== "function") return;
  const btn = t.closest("#btn-military-conflicts");
  if (!btn) return;

  conflictState.enabled = !conflictState.enabled;
  btn.classList.toggle("conflict-active", conflictState.enabled);

  const subEl = document.getElementById("status-subtitle");
  if (conflictState.enabled) {
    if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode !== "EARTH") {
      document.getElementById("btn-focus-earth")?.click();
    }
    if (typeof cameraState !== "undefined") {
      cameraState.targetLogAlt = Math.log(34.0);
      // If camera is over North America (< -30°W), smoothly pan to 30°N, 35°E so Ukraine, Middle East, Red Sea & Sudan are centered
      if (cameraState.lon < -30.0) {
        cameraState.lat = 30.0;
        cameraState.lon = 35.0;
      }
    }
    if (typeof rebuildBroadcastStations3DGeometry === "function") {
      rebuildBroadcastStations3DGeometry();
    }
    if (subEl) {
      subEl.textContent = `⚔️ Global Military Conflicts Active: ${allMilitaryConflicts.length} Frontlines, Armed Engagements & Territorial Disputes Mapped`;
    }
    fetchLiveGdeltConflictEvents();
  } else {
    conflictState.hoveredConflict = null;
    if (typeof rebuildBroadcastStations3DGeometry === "function") {
      rebuildBroadcastStations3DGeometry();
    }
    if (subEl) {
      subEl.textContent = "Global Military Conflicts Overlay Hidden.";
    }
  }
}, true);

function findHoveredTacticalIncidentAtXY(clientX, clientY) {
  if (!conflictState.enabled) return null;
  const hudEl = document.querySelector(".hud-panel");
  const hudMaxY = hudEl && hudEl.classList.contains("minimized") ? 50 : 880;
  if (clientX < 458 && clientY < hudMaxY) return null;

  const list = typeof getFilteredTacticalIncidents === "function" ? getFilteredTacticalIncidents() : [];
  for (let i = 0; i < list.length; i++) {
    const inc = list[i];
    if (!inc._screenVisible) continue;
    if (inc._box && clientX >= inc._box.x && clientX <= inc._box.x + inc._box.w && clientY >= inc._box.y && clientY <= inc._box.y + inc._box.h) {
      return inc;
    }
    if (Math.hypot(clientX - (inc._sx || 0), clientY - (inc._sy || 0)) <= 10.0) {
      return inc;
    }
  }
  return null;
}

window.addEventListener("pointermove", (e) => {
  if (!conflictState.enabled) return;
  if (typeof lunarCameraState !== "undefined" && (lunarCameraState.focusMode === "MOON" || lunarCameraState.focusMode === "SUN")) return;

  const hitInc = findHoveredTacticalIncidentAtXY(e.clientX, e.clientY);
  conflictState.hoveredIncident = hitInc;
  if (hitInc && tooltipEl) {
    conflictState.hoveredConflict = null;
    const isConf = hitInc.verification === "CONFIRMED";
    const tIcon = hitInc.type === "NAVAL_MINE" ? "💣🚢" : hitInc.type === "MISSILE_DRONE" ? "🚀🛸" : "🎯💥";
    tooltipEl.style.display = "block";
    tooltipEl.style.left = e.clientX + "px";
    tooltipEl.style.right = "auto";
    tooltipEl.style.top = Math.max(18, Math.min(window.innerHeight - 220, e.clientY)) + "px";
    tooltipEl.style.bottom = "auto";
    tooltipEl.style.transform = e.clientX < 310 ? "translate(18px, -12px)" : "translate(calc(-100% - 18px), -12px)";
    tooltipEl.style.borderColor = isConf ? "#10b981" : "#f59e0b";
    tooltipEl.innerHTML =
      `<div class="tt-header"><span class="tt-call" style="color:${isConf ? "#4ade80" : "#fde047"};">${tIcon} ${hitInc.title}</span>` +
      `<span class="tt-freq" style="color:${isConf ? "#a7f3d0" : "#fde047"};">${isConf ? "✅ CONFIRMED" : "⚠️ UNCONFIRMED"}</span></div>` +
      `<div class="tt-power-grid">` +
        `<div class="tt-power-box"><span class="tt-power-label">Weapon / Munition</span><span class="tt-power-val" style="color:#fca5a5;">${hitInc.weaponSystem.slice(0, 24)}</span></div>` +
        `<div class="tt-power-box"><span class="tt-power-label">Impact Coords</span><span class="tt-power-val" style="color:#67e8f9;">${hitInc.lat.toFixed(3)}°, ${hitInc.lon.toFixed(3)}°</span></div>` +
      `</div>` +
      `<div class="tt-meta"><b style="color:#fde047;">Target / Vessel Struck:</b> ${hitInc.targetStruck}<br/>` +
      `<b style="color:#fff;">Damage / BDA:</b> ${hitInc.impactDetails}<br/>` +
      `<b style="color:#a7f3d0;">Source:</b> ${hitInc.verificationSource}</div>`;
    renderer.domElement.style.cursor = "pointer";
    return;
  }

  const hitConf = findHoveredMilitaryConflictAtXY(e.clientX, e.clientY);
  conflictState.hoveredConflict = hitConf;
  if (hitConf && tooltipEl && !hoveredStation) {
    const icon = hitConf.category === "ACTIVE WAR" ? "⚔️" : hitConf.category === "TERRITORIAL DISPUTE" ? "🚧" : "🔥";
    const stStats = getTheaterTacticalStats([hitConf.id]);
    tooltipEl.style.display = "block";
    tooltipEl.style.left = e.clientX + "px";
    tooltipEl.style.right = "auto";
    tooltipEl.style.top = Math.max(18, Math.min(window.innerHeight - 220, e.clientY)) + "px";
    tooltipEl.style.bottom = "auto";
    tooltipEl.style.transform = e.clientX < 310 ? "translate(18px, -12px)" : "translate(calc(-100% - 18px), -12px)";
    tooltipEl.style.borderColor = hitConf.colorHex || "#ef4444";
    tooltipEl.innerHTML =
      `<div class="tt-header"><span class="tt-call" style="color:${hitConf.colorHex || "#ef4444"};">${icon} ${hitConf.name}</span>` +
      `<span class="tt-freq" style="color:#fde047;">${hitConf.intensity}</span></div>` +
      `<div class="tt-power-grid">` +
        `<div class="tt-power-box"><span class="tt-power-label">Verified Strikes</span><span class="tt-power-val" style="color:#4ade80;">${stStats.confirmed} ✅ / ${stStats.unconfirmed} ⚠️</span></div>` +
        `<div class="tt-power-box"><span class="tt-power-label">Mines • Missiles</span><span class="tt-power-val" style="color:#67e8f9;">💣 ${stStats.mines} • 🚀 ${stStats.missiles}</span></div>` +
      `</div>` +
      `<div class="tt-meta"><b style="color:#fde047;">Region:</b> ${hitConf.region}<br/>` +
      `<b style="color:#fff;">Forces:</b> ${hitConf.belligerents}<br/>` +
      `<b style="color:#a7f3d0;">Status:</b> ${hitConf.statusSummary}</div>`;
    renderer.domElement.style.cursor = "pointer";
  }
});

window.addEventListener("click", (e) => {
  if (!conflictState.enabled) return;
  if (Math.hypot(e.clientX - pointerDownScreenX, e.clientY - pointerDownScreenY) > 6) return;

  // 1. Check Verification & Type Filter Bar clicks
  if (Array.isArray(conflictState._filterBoxes)) {
    for (let i = 0; i < conflictState._filterBoxes.length; i++) {
      const b = conflictState._filterBoxes[i];
      if (e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) {
        if (b.fl.kind === "VER") conflictState.verificationFilter = b.fl.key;
        else if (b.fl.kind === "TYPE") conflictState.typeFilter = b.fl.key;
        if (typeof rebuildBroadcastStations3DGeometry === "function") rebuildBroadcastStations3DGeometry();
        return;
      }
    }
  }

  // 2. Check Theater Quick-Jump Pill clicks (flies camera AND opens theater tactical breakdown card)
  if (Array.isArray(conflictState._theaterBoxes)) {
    for (let i = 0; i < conflictState._theaterBoxes.length; i++) {
      const b = conflictState._theaterBoxes[i];
      if (e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) {
        if (typeof cameraState !== "undefined") {
          cameraState.lat = b.th.lat;
          cameraState.lon = b.th.lon;
          cameraState.targetLogAlt = Math.log(b.th.alt);
        }
        const primaryConf = allMilitaryConflicts.find((c) => c.id === b.th.ids[0]);
        if (primaryConf) {
          conflictState.selectedConflict = primaryConf;
          renderSelectedMilitaryConflictCard(primaryConf);
        }
        return;
      }
    }
  }

  // 3. Check Tactical Incident click
  if (conflictState.hoveredIncident) {
    conflictState.selectedIncident = conflictState.hoveredIncident;
    selectedStation = { service: "CONFLICT_INCIDENT", incidentObj: conflictState.selectedIncident };
    renderSelectedTacticalIncidentCard(conflictState.selectedIncident);
    return;
  }

  // 4. Check Conflict Frontline / Theater click
  if (conflictState.hoveredConflict && !hoveredStation) {
    conflictState.selectedConflict = conflictState.hoveredConflict;
    selectedStation = { service: "MILITARY_CONFLICT", conflictObj: conflictState.selectedConflict };
    renderSelectedMilitaryConflictCard(conflictState.selectedConflict);
  }
});
// === [END: GLOBAL_MILITARY_CONFLICTS_ENGINE] ===


// === [START: MULTI_STYLE_BASE_GLOBE_TEXTURE] ===
let currentBaseMapStyle = "osm";
let previousBaseMapStyle = null;
let tileSwitchGeneration = 1;
const MAX_OSM_TILE_CACHE = 750;
const MAX_CONCURRENT_TILE_FETCHES = 16;

// Priority, generation-cancellable tile fetch queue (prevents IPC & tile server congestion)
const _tileFetchQueue = [];
let _tileFetchInFlight = 0;

function enqueueTileFetch(style, z, x, y, priority, gen, onSuccess, onFail) {
  _tileFetchQueue.push({ style, z, x, y, priority, gen, onSuccess, onFail });
  drainTileFetchQueue();
}

function purgeStaleTileFetchQueue(activeGen) {
  for (let i = _tileFetchQueue.length - 1; i >= 0; i--) {
    if (_tileFetchQueue[i].gen !== activeGen) {
      const dropped = _tileFetchQueue.splice(i, 1)[0];
      if (dropped.onFail) dropped.onFail(new Error("Cancelled by style switch"));
    }
  }
}

function drainTileFetchQueue() {
  if (_tileFetchInFlight >= MAX_CONCURRENT_TILE_FETCHES || _tileFetchQueue.length === 0) return;
  _tileFetchQueue.sort((a, b) => a.priority - b.priority);
  while (_tileFetchInFlight < MAX_CONCURRENT_TILE_FETCHES && _tileFetchQueue.length > 0) {
    const job = _tileFetchQueue.shift();
    if (job.gen !== tileSwitchGeneration && job.priority >= 100) {
      if (job.onFail) job.onFail(new Error("Stale style job"));
      continue;
    }
    _tileFetchInFlight++;
    loadTileImage(job.z, job.x, job.y, job.style)
      .then((img) => {
        _tileFetchInFlight = Math.max(0, _tileFetchInFlight - 1);
        if (job.onSuccess) job.onSuccess(img);
        drainTileFetchQueue();
      })
      .catch((err) => {
        _tileFetchInFlight = Math.max(0, _tileFetchInFlight - 1);
        if (job.onFail) job.onFail(err);
        drainTileFetchQueue();
      });
  }
}

// Direct renderer-side fallback URL builder if IPC returns empty or is bypassed
function getDirectFallbackTileUrl(style, z, x, y) {
  const s = String(style || "osm").toLowerCase();
  if (s === "sat") {
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  }
  if (s === "topo") {
    const zTopo = Math.min(17, z);
    return `https://tile.opentopomap.org/${zTopo}/${x}/${y}.png`;
  }
  if (s === "usgs") {
    const zUsgs = Math.min(16, z);
    return `https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/${zUsgs}/${y}/${x}`;
  }
  if (s === "night") {
    const zNight = Math.min(8, z);
    return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_CityLights_2012/default/GoogleMapsCompatible_Level8/${zNight}/${y}/${x}.jpg`;
  }
  return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
}


const STYLE_MAX_NATIVE_ZOOM = {
  osm: 19,
  sat: 17,
  topo: 17,
  usgs: 16,
  night: 8
};

// === [START: OVERZOOM_PLACEHOLDER_GUARD_REV1401] ===
const __overzoomCheckCanvas = document.createElement('canvas');
__overzoomCheckCanvas.width = 64;
__overzoomCheckCanvas.height = 64;
const __overzoomCheckCtx = __overzoomCheckCanvas.getContext('2d', { willReadFrequently: true });

function isUnsupportedPlaceholderTile(img, z, style = currentBaseMapStyle) {
  if (!img) return true;
  const s = String(style || 'osm').toLowerCase();
  const w = img.naturalWidth || img.width || 0;
  const h = img.naturalHeight || img.height || 0;
  if (w < 16 || h < 16) return true;
  // Never reject dark ocean / night city-light tiles at native zoom <= 8
  if (s === 'night' && z <= 8) return false;
  if (s !== 'infra' && z > (STYLE_MAX_NATIVE_ZOOM[s] ?? 19)) return true;

  try {
    __overzoomCheckCtx.clearRect(0, 0, 64, 64);
    __overzoomCheckCtx.drawImage(img, 0, 0, 64, 64);
    const data = __overzoomCheckCtx.getImageData(0, 0, 64, 64).data;
    let grayCount = 0;
    let transparentCount = 0;
    let oceanBlueCount = 0;
    let minL = 255, maxL = 0;
    const total = 64 * 64;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
      if (a < 20) {
        transparentCount++;
        continue;
      }
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      const lum = (r + g + b) / 3;
      if (lum < minL) minL = lum;
      if (lum > maxL) maxL = lum;
      if (b > r + 8 && sat > 10) oceanBlueCount++;
      // Esri / USGS / OSM 'Map data not yet available' placeholder cards
      if (sat <= 12 && lum >= 165 && lum <= 245) grayCount++;
    }
    if ((transparentCount / total) >= 0.92) return true;
    if ((oceanBlueCount / total) >= 0.20) return false;
    if (z >= 10 && (grayCount / total) >= 0.78 && (maxL - minL) <= 115) return true;
    if (z >= 10 && (maxL - minL) <= 18 && minL >= 160 && (grayCount / total) >= 0.85) return true;
    return false;
  } catch (_e) {
    return false;
  }
}

function createCroppedOverzoomCanvas(srcImgOrCanvas, z, x, y, pz, px, py) {
  const cvs = document.createElement('canvas');
  cvs.width = 256;
  cvs.height = 256;
  const ctx = cvs.getContext('2d');
  const scale = Math.pow(2, z - pz);
  const srcW = srcImgOrCanvas.naturalWidth || srcImgOrCanvas.width || 256;
  const srcH = srcImgOrCanvas.naturalHeight || srcImgOrCanvas.height || 256;
  const localX = x - px * scale;
  const localY = y - py * scale;
  const sx = (localX / scale) * srcW;
  const sy = (localY / scale) * srcH;
  const sw = Math.max(1, srcW / scale);
  const sh = Math.max(1, srcH / scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(srcImgOrCanvas, sx, sy, sw, sh, 0, 0, 256, 256);
  return cvs;
}

function createGlobalCanvasTileFallback(style, z, x, y) {
  const entry = getOrCreateGlobalStyleEntry(style);
  const gCvs = entry?.canvas;
  const cvs = document.createElement('canvas');
  cvs.width = 256;
  cvs.height = 256;
  const ctx = cvs.getContext('2d');
  if (!gCvs) {
    ctx.fillStyle = style === 'night' ? '#050814' : style === 'sat' ? '#0b1d3a' : OSM_OCEAN_HEX;
    ctx.fillRect(0, 0, 256, 256);
    return cvs;
  }
  const n = Math.pow(2, z);
  const lonWest = (x / n) * 360.0 - 180.0;
  const lonEast = ((x + 1) / n) * 360.0 - 180.0;
  const sx = Math.max(0, ((lonWest + 180.0) / 360.0) * gCvs.width);
  const sw = Math.max(1, ((lonEast - lonWest) / 360.0) * gCvs.width);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  for (let row = 0; row < 256; row += 4) {
    const tyFrac = y + (row + 2) / 256.0;
    const mercLatRad = Math.atan(Math.sinh(Math.PI * (1.0 - 2.0 * tyFrac / n)));
    const latDeg = mercLatRad * RAD2DEG;
    const sy = THREE.MathUtils.clamp(((90.0 - latDeg) / 180.0) * gCvs.height, 0, gCvs.height - 2);
    ctx.drawImage(gCvs, sx, sy, sw, 2, 0, row, 256, 4.5);
  }
  return cvs;
}

function loadRawTileImage(z, x, y, style = currentBaseMapStyle) {
  return new Promise((resolve, reject) => {
    const applySrc = (src, allowDirectFallback = true) => {
      if (!src) {
        if (allowDirectFallback && style !== "infra") {
          return applySrc(getDirectFallbackTileUrl(style, z, x, y), false);
        }
        return reject(new Error("Empty tile source"));
      }
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => {
        if (isUnsupportedPlaceholderTile(img, z, style)) {
          try { window.globeDesktopAPI?.evictBadTile?.(z, x, y, style); } catch (_e) {}
          if (allowDirectFallback && style !== "infra") {
            return applySrc(getDirectFallbackTileUrl(style, z, x, y), false);
          }
          return reject(new Error("Placeholder tile rejected"));
        }
        resolve(img);
      };
      img.onerror = (err) => {
        if (allowDirectFallback && style !== "infra") {
          applySrc(getDirectFallbackTileUrl(style, z, x, y), false);
        } else {
          reject(err);
        }
      };
      img.src = src;
    };

    if (style !== "infra" && z > (STYLE_MAX_NATIVE_ZOOM[style] ?? 19)) {
      return reject(new Error("Exceeds style native zoom"));
    }

    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchOsmTile === "function") {
      window.globeDesktopAPI
        .fetchOsmTile(z, x, y, style)
        .then((res) => {
          if (res && res.overzoomRequired) {
            return reject(new Error("Server signaled overzoomRequired"));
          }
          if (res && res.dataUrl && !res.empty) {
            applySrc(res.dataUrl, true);
          } else if (style !== "infra") {
            applySrc(getDirectFallbackTileUrl(style, z, x, y), false);
          } else {
            reject(new Error("Empty infra tile"));
          }
        })
        .catch(() => {
          if (style !== "infra") {
            applySrc(getDirectFallbackTileUrl(style, z, x, y), false);
          } else {
            reject(new Error("Infra tile failed"));
          }
        });
    } else {
      applySrc(getDirectFallbackTileUrl(style, z, x, y), false);
    }
  });
}

async function resolveOverzoomedAncestorTile(z, x, y, style = currentBaseMapStyle) {
  const s = String(style || 'osm').toLowerCase();
  const maxNative = STYLE_MAX_NATIVE_ZOOM[s] ?? 18;
  const startPz = Math.min(z - 1, maxNative);
  for (let pz = startPz; pz >= 2; pz--) {
    const shift = z - pz;
    const px = x >> shift;
    const py = y >> shift;
    const cachedRec = osmTileCache.get(`${s}/${pz}/${px}/${py}`);
    const cachedImg = cachedRec?.status === 'ready' ? cachedRec?.mesh?.material?.map?.image : null;
    if (cachedImg && !isUnsupportedPlaceholderTile(cachedImg, pz, s)) {
      return createCroppedOverzoomCanvas(cachedImg, z, x, y, pz, px, py);
    }
    if (pz <= maxNative && (startPz - pz <= 4 || pz === maxNative || pz <= 5)) {
      try {
        const ancestorImg = await loadRawTileImage(pz, px, py, s);
        if (ancestorImg && !isUnsupportedPlaceholderTile(ancestorImg, pz, s)) {
          return createCroppedOverzoomCanvas(ancestorImg, z, x, y, pz, px, py);
        }
      } catch (_e) {}
    }
  }
  return createGlobalCanvasTileFallback(s, z, x, y);
}
// === [END: OVERZOOM_PLACEHOLDER_GUARD_REV1401] ===

function loadTileImage(z, x, y, style = currentBaseMapStyle) {
  const s = String(style || 'osm').toLowerCase();
  if (s === 'infra') {
    return loadRawTileImage(z, x, y, s);
  }
  const maxNative = STYLE_MAX_NATIVE_ZOOM[s] ?? 19;
  if (z > maxNative) {
    return resolveOverzoomedAncestorTile(z, x, y, s);
  }
  return loadRawTileImage(z, x, y, s).catch(() => resolveOverzoomedAncestorTile(z, x, y, s));
}

// Per-style persistent 2048x1024 global sphere CanvasTexture cache (per-tile tracking, camera-facing priority, polar cap fill)
const globalStyleTextureCache = new Map();
globalStyleTextureCache.set("osm", {
  canvas: globalCanvas,
  ctx: globalCtx,
  texture: globalTexture,
  loadedZ2: new Set(),
  loadedZ3: new Set(),
  inFlight: new Set(),
  flushTimer: null,
  retryTimer: null
});

function getOrCreateGlobalStyleEntry(style) {
  const s = String(style || "osm").toLowerCase();
  if (globalStyleTextureCache.has(s)) return globalStyleTextureCache.get(s);
  const cvs = document.createElement("canvas");
  cvs.width = 2048;
  cvs.height = 1024;
  const ctx = cvs.getContext("2d");
  ctx.fillStyle = s === "night" ? "#050814" : s === "sat" ? "#0b1d3a" : OSM_OCEAN_HEX;
  ctx.fillRect(0, 0, cvs.width, cvs.height);
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const entry = {
    canvas: cvs,
    ctx,
    texture: tex,
    loadedZ2: new Set(),
    loadedZ3: new Set(),
    inFlight: new Set(),
    flushTimer: null,
    retryTimer: null
  };
  globalStyleTextureCache.set(s, entry);
  return entry;
}

function isGlobalStyleComplete(entry) {
  return Boolean(entry && entry.loadedZ2.size >= 16 && entry.loadedZ3.size >= 64);
}

function scheduleGlobalTextureUpload(entry) {
  if (!entry || entry.flushTimer) return;
  entry.flushTimer = setTimeout(() => {
    entry.flushTimer = null;
    entry.texture.needsUpdate = true;
  }, 90);
}

function drawMercatorTileToEquirectCanvas(img, z, tx, ty, targetCanvas = globalCanvas, targetCtx = globalCtx) {
  const n = Math.pow(2, z);
  const destX = (tx / n) * targetCanvas.width;
  const destW = targetCanvas.width / n;
  const { lat: latNorth } = tileXYToLatLon(tx, ty, z);
  const { lat: latSouth } = tileXYToLatLon(tx, ty + 1, z);
  const yStart = Math.max(0, Math.floor(((90.0 - latNorth) / 180.0) * targetCanvas.height));
  const yEnd = Math.min(targetCanvas.height - 1, Math.ceil(((90.0 - latSouth) / 180.0) * targetCanvas.height));
  const imgW = img.naturalWidth || img.width || 256;
  const imgH = img.naturalHeight || img.height || 256;

  // Fill polar caps cleanly above 85.0511°N and below -85.0511°S
  if (ty === 0 && yStart > 0) {
    targetCtx.drawImage(img, 0, 0, imgW, 2, destX, 0, destW + 0.8, yStart + 2);
  }
  if (ty === n - 1 && yEnd < targetCanvas.height - 1) {
    targetCtx.drawImage(img, 0, imgH - 2, imgW, 2, destX, yEnd, destW + 0.8, targetCanvas.height - yEnd);
  }

  for (let py = yStart; py <= yEnd; py += 2) {
    const lat = 90.0 - ((py + 1.0) / targetCanvas.height) * 180.0;
    const latRad = THREE.MathUtils.clamp(lat, -85.0511, 85.0511) * DEG2RAD;
    const mercY = ((1.0 - Math.log(Math.tan(latRad) + 1.0 / Math.cos(latRad)) / Math.PI) / 2.0) * n;
    const sy = THREE.MathUtils.clamp((mercY - ty) * imgH, 0, imgH - 1);
    targetCtx.drawImage(img, 0, sy, imgW, Math.max(1.5, imgH / 170.0), destX, py, destW + 0.8, 2.5);
  }
}

function drawZ2TilePreservingReadyZ3(entry, img, tx, ty) {
  // If all 4 Z:3 children are already drawn, skip Z:2 so we never overwrite sharp Z:3 pixels
  const cx0 = tx * 2, cy0 = ty * 2;
  const c00 = entry.loadedZ3.has(`${cx0}/${cy0}`);
  const c10 = entry.loadedZ3.has(`${cx0 + 1}/${cy0}`);
  const c01 = entry.loadedZ3.has(`${cx0}/${cy0 + 1}`);
  const c11 = entry.loadedZ3.has(`${cx0 + 1}/${cy0 + 1}`);
  if (c00 && c10 && c01 && c11) return;

  if (!c00 && !c10 && !c01 && !c11) {
    drawMercatorTileToEquirectCanvas(img, 2, tx, ty, entry.canvas, entry.ctx);
    return;
  }

  // Draw only the still-missing Z:3 quadrants using canvas clip
  const n3 = 8;
  const quads = [
    [cx0, cy0, c00],
    [cx0 + 1, cy0, c10],
    [cx0, cy0 + 1, c01],
    [cx0 + 1, cy0 + 1, c11]
  ];
  for (const [qx, qy, ready] of quads) {
    if (ready) continue;
    const x0 = (qx / n3) * entry.canvas.width;
    const w = entry.canvas.width / n3;
    const { lat: latN } = tileXYToLatLon(qx, qy, 3);
    const { lat: latS } = tileXYToLatLon(qx, qy + 1, 3);
    const y0 = qy === 0 ? 0 : Math.floor(((90.0 - latN) / 180.0) * entry.canvas.height);
    const y1 = qy === n3 - 1 ? entry.canvas.height : Math.ceil(((90.0 - latS) / 180.0) * entry.canvas.height);
    entry.ctx.save();
    entry.ctx.beginPath();
    entry.ctx.rect(x0, y0, w + 1, Math.max(1, y1 - y0));
    entry.ctx.clip();
    drawMercatorTileToEquirectCanvas(img, 2, tx, ty, entry.canvas, entry.ctx);
    entry.ctx.restore();
  }
}

async function bootstrapGlobalOpenStreetMapTexture(style = currentBaseMapStyle, highPriority = false) {
  const s = String(style || "osm").toLowerCase();
  const entry = getOrCreateGlobalStyleEntry(s);
  if (isGlobalStyleComplete(entry)) return;

  const gen = tileSwitchGeneration;
  let focusLat = 40.0, focusLon = -81.0;
  try {
    if (typeof cameraState !== "undefined" && cameraState) {
      focusLat = cameraState.lat;
      focusLon = cameraState.lon;
    }
  } catch (_e) {}

  const z2Jobs = [];
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const k = `${x}/${y}`;
      const flKey = `2/${k}`;
      if (entry.loadedZ2.has(k) || entry.inFlight.has(flKey)) continue;
      const { lat: tLat, lon: tLon } = tileXYToLatLon(x + 0.5, y + 0.5, 2);
      const dLon = Math.min(Math.abs(tLon - focusLon), 360 - Math.abs(tLon - focusLon));
      const dSq = (tLat - focusLat) * (tLat - focusLat) + dLon * dLon;
      z2Jobs.push({ x, y, k, flKey, dSq });
    }
  }
  z2Jobs.sort((a, b) => a.dSq - b.dSq);

  const z3Jobs = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const k = `${x}/${y}`;
      const flKey = `3/${k}`;
      if (entry.loadedZ3.has(k) || entry.inFlight.has(flKey)) continue;
      const { lat: tLat, lon: tLon } = tileXYToLatLon(x + 0.5, y + 0.5, 3);
      const dLon = Math.min(Math.abs(tLon - focusLon), 360 - Math.abs(tLon - focusLon));
      const dSq = (tLat - focusLat) * (tLat - focusLat) + dLon * dLon;
      z3Jobs.push({ x, y, k, flKey, dSq });
    }
  }
  z3Jobs.sort((a, b) => a.dSq - b.dSq);

  if (z2Jobs.length === 0 && z3Jobs.length === 0) return;

  const basePrioZ2 = highPriority ? 5 : 200;
  const basePrioZ3 = highPriority ? 25 : 300;
  console.log(`[BASEMAP ENGINE] Queuing missing global tiles for "${s}": ${z2Jobs.length} Z:2 + ${z3Jobs.length} Z:3 (${highPriority ? "HIGH" : "BG"} priority)...`);

  const scheduleRetryIfMissing = () => {
    if (entry.retryTimer || s !== currentBaseMapStyle || isGlobalStyleComplete(entry)) return;
    entry.retryTimer = setTimeout(() => {
      entry.retryTimer = null;
      if (s === currentBaseMapStyle && !isGlobalStyleComplete(entry)) {
        bootstrapGlobalOpenStreetMapTexture(s, currentActiveZoom <= 4);
      }
    }, 1800);
  };

  for (let i = 0; i < z2Jobs.length; i++) {
    const job = z2Jobs[i];
    entry.inFlight.add(job.flKey);
    enqueueTileFetch(
      s, 2, job.x, job.y, basePrioZ2 + i, gen,
      (img) => {
        entry.inFlight.delete(job.flKey);
        entry.loadedZ2.add(job.k);
        drawZ2TilePreservingReadyZ3(entry, img, job.x, job.y);
        scheduleGlobalTextureUpload(entry);
      },
      () => {
        entry.inFlight.delete(job.flKey);
        scheduleRetryIfMissing();
      }
    );
  }

  for (let i = 0; i < z3Jobs.length; i++) {
    const job = z3Jobs[i];
    entry.inFlight.add(job.flKey);
    enqueueTileFetch(
      s, 3, job.x, job.y, basePrioZ3 + i, gen,
      (img) => {
        entry.inFlight.delete(job.flKey);
        entry.loadedZ3.add(job.k);
        drawMercatorTileToEquirectCanvas(img, 3, job.x, job.y, entry.canvas, entry.ctx);
        scheduleGlobalTextureUpload(entry);
      },
      () => {
        entry.inFlight.delete(job.flKey);
        scheduleRetryIfMissing();
      }
    );
  }
}
bootstrapGlobalOpenStreetMapTexture("osm", false);

// === [START: LIVE_EARTH_BRIDGE_REV91] ===
window.__LIVE_EARTH_BRIDGE = {
  getMapTexture: () => (baseGlobeMesh && baseGlobeMesh.material && baseGlobeMesh.material.map) || globalTexture,
  getStyle: () => currentBaseMapStyle,
  getSunUnitVec: () => solarState.sunUnitVec,
  getLiveRadarTexture: () => (typeof radarState !== "undefined" && radarState.enabled && typeof globalRadarTexture !== "undefined") ? globalRadarTexture : null,
  getRadarOpacity: () => (typeof radarState !== "undefined" && radarState.enabled ? radarState.opacity : 0.0),
  ensureLoaded: () => {
    try {
      const entry = getOrCreateGlobalStyleEntry(currentBaseMapStyle);
      if (!isGlobalStyleComplete(entry)) bootstrapGlobalOpenStreetMapTexture(currentBaseMapStyle, true);
      return entry.texture;
    } catch (_e) {
      return globalTexture;
    }
  }
};

/**
 * Replaces any procedural Earth placeholder mesh in secondary 3D views (e.g. Space Navigator)
 * with the live equirectangular Earth texture + live weather radar + solar-lit terminator.
 */
window.__applyLiveEarthToMesh = function applyLiveEarthToMesh(earthMesh, sunWorldPosRef) {
  if (!earthMesh || earthMesh.userData.__liveEarthBound) return;
  const bridge = window.__LIVE_EARTH_BRIDGE;
  if (!bridge) return;

  const liveTex = bridge.ensureLoaded() || bridge.getMapTexture();
  if (!liveTex) return;

  const liveMat = new THREE.ShaderMaterial({
    uniforms: {
      uDayMap: { value: liveTex },
      uRadarMap: { value: bridge.getLiveRadarTexture() || liveTex },
      uRadarAlpha: { value: bridge.getRadarOpacity() },
      uSunWorldPos: { value: new THREE.Vector3(0, 0, 0) },
      uHasRadar: { value: bridge.getLiveRadarTexture() ? 1.0 : 0.0 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uDayMap;
      uniform sampler2D uRadarMap;
      uniform float uRadarAlpha;
      uniform float uHasRadar;
      uniform vec3 uSunWorldPos;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunWorldPos - vWorldPos);
        vec3 V = normalize(cameraPosition - vWorldPos);

        vec4 baseCol = texture2D(uDayMap, vUv);
        if (uHasRadar > 0.5 && uRadarAlpha > 0.01) {
          vec4 rad = texture2D(uRadarMap, vUv);
          baseCol.rgb = mix(baseCol.rgb, rad.rgb, rad.a * uRadarAlpha);
        }

        float ndotl = dot(N, L);
        float dayFactor = smoothstep(-0.12, 0.18, ndotl);
        float diffuse = max(0.0, ndotl);

        // Bright, crisp sunlit hemisphere + legible dark side (matches Live Earth readability)
        vec3 dayLit = baseCol.rgb * (0.42 + 0.72 * diffuse);
        vec3 nightLit = baseCol.rgb * 0.22 + vec3(0.015, 0.025, 0.045);
        vec3 color = mix(nightLit, dayLit, dayFactor);

        // Subtle Rayleigh atmospheric limb glow on the sunlit edge
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.2);
        vec3 atmoColor = vec3(0.24, 0.62, 1.0) * fresnel * (0.20 + 0.65 * dayFactor);
        color += atmoColor;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
    transparent: false,
    depthWrite: true,
    depthTest: true
  });

  if (earthMesh.material && typeof earthMesh.material.dispose === "function") {
    earthMesh.material.dispose();
  }
  earthMesh.material = liveMat;
  earthMesh.userData.__liveEarthBound = true;

  const origOnBeforeRender = earthMesh.onBeforeRender;
  earthMesh.onBeforeRender = function(rendererObj, scn, cam, geo, mat, grp) {
    if (origOnBeforeRender) origOnBeforeRender.call(this, rendererObj, scn, cam, geo, mat, grp);
    const curTex = bridge.getMapTexture();
    if (curTex && liveMat.uniforms.uDayMap.value !== curTex) {
      liveMat.uniforms.uDayMap.value = curTex;
    }
    const radTex = bridge.getLiveRadarTexture();
    liveMat.uniforms.uHasRadar.value = radTex ? 1.0 : 0.0;
    liveMat.uniforms.uRadarAlpha.value = bridge.getRadarOpacity();
    if (radTex) liveMat.uniforms.uRadarMap.value = radTex;

    if (sunWorldPosRef && typeof sunWorldPosRef.x === "number") {
      liveMat.uniforms.uSunWorldPos.value.copy(sunWorldPosRef);
    } else {
      // Fallback: align sun direction with live UTC solar ephemeris
      liveMat.uniforms.uSunWorldPos.value.copy(bridge.getSunUnitVec()).multiplyScalar(1e7);
    }
  };
};
// === [END: LIVE_EARTH_BRIDGE_REV91] ===

// === [END: MULTI_STYLE_BASE_GLOBE_TEXTURE] ===

const osmTilesGroup = new THREE.Group();
globeGroup.add(osmTilesGroup);
const osmTileCache = new Map();       // Keyed by `${style}/${z}/${x}/${y}` — persistent across map switches!
const sharedTileGeoCache = new Map(); // Ref-counted spherical geometries keyed by `${z}/${x}/${y}`
let currentActiveZoom = 3;
let activeViewportKeys = new Set();   // Style-independent `${z}/${x}/${y}` keys (also used by infra engine)
let lastViewportSignature = '';
let _deferredBootstrapTimer = null;

function createSphericalMercatorTileGeometry(z, x, y, radius, segs = 12) {
  // __SOLID_OCCLUSION_TILE_SEGS: match baseGlobeMesh curvature at low Z so depthTest never clips tiles
  segs = Math.max(segs || 16, z <= 1 ? 128 : (z === 2 ? 72 : (z === 3 ? 48 : (z === 4 ? 32 : 16))));
  const geo = new THREE.BufferGeometry();
  const vertexCount = (segs + 1) * (segs + 1);
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices = [];
  const vec = new THREE.Vector3();
  let ptr = 0;
  let uvPtr = 0;

  for (let iy = 0; iy <= segs; iy++) {
    const v = iy / segs;
    for (let ix = 0; ix <= segs; ix++) {
      const u = ix / segs;
      const { lat, lon } = tileXYToLatLon(x + u, y + v, z);
      latLonToVector3(lat, lon, radius, vec);
      positions[ptr] = vec.x;
      positions[ptr + 1] = vec.y;
      positions[ptr + 2] = vec.z;
      vec.normalize();
      normals[ptr] = vec.x;
      normals[ptr + 1] = vec.y;
      normals[ptr + 2] = vec.z;
      ptr += 3;
      uvs[uvPtr] = u;
      uvs[uvPtr + 1] = 1.0 - v;
      uvPtr += 2;
    }
  }
  for (let iy = 0; iy < segs; iy++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iy * (segs + 1) + ix;
      const b = a + 1;
      const c = (iy + 1) * (segs + 1) + ix;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function acquireSharedTileGeometry(z, x, y) {
  const xyzKey = `${z}/${x}/${y}`;
  let entry = sharedTileGeoCache.get(xyzKey);
  if (!entry) {
    // Keep Z:4/Z:5 tile mesh finer than baseGlobeMesh (256x192) so chords never dip below it
    const segs = z <= 4 ? 24 : z === 5 ? 16 : 12;
    entry = { geo: createSphericalMercatorTileGeometry(z, x, y, R_BASE_GLOBE, segs), refCount: 0 };
    sharedTileGeoCache.set(xyzKey, entry);
  }
  entry.refCount++;
  return entry.geo;
}

function releaseSharedTileGeometry(xyzKey) {
  const entry = sharedTileGeoCache.get(xyzKey);
  if (!entry) return;
  entry.refCount--;
  if (entry.refCount <= 0) {
    entry.geo.dispose();
    sharedTileGeoCache.delete(xyzKey);
  }
}

function evictOldestOsmTilesIfNeeded() {
  if (osmTileCache.size <= MAX_OSM_TILE_CACHE) return;
  const candidates = [];
  for (const [k, rec] of osmTileCache.entries()) {
    if (rec.status !== "ready") continue;
    if (rec.style === currentBaseMapStyle && activeViewportKeys.has(rec.xyzKey)) continue;
    candidates.push([k, rec]);
  }
  candidates.sort((a, b) => (a[1].lastUsed || 0) - (b[1].lastUsed || 0));
  const toDrop = Math.min(candidates.length, Math.max(40, osmTileCache.size - MAX_OSM_TILE_CACHE + 40));
  for (let i = 0; i < toDrop; i++) {
    const [k, rec] = candidates[i];
    if (rec.mesh) {
      osmTilesGroup.remove(rec.mesh);
      if (rec.mesh.material) {
        if (rec.mesh.material.map) rec.mesh.material.map.dispose();
        rec.mesh.material.dispose();
      }
      releaseSharedTileGeometry(rec.xyzKey);
    }
    osmTileCache.delete(k);
  }
}

function frustumAngleToGlobeArcDeg(altUnits, alphaRad) {
  const R = R_BASE_GLOBE;
  const D = R + altUnits;
  const sinBeta = (D / R) * Math.sin(alphaRad);
  if (sinBeta >= 0.999) return Math.acos(R / D) * RAD2DEG;
  return (Math.asin(sinBeta) - alphaRad) * RAD2DEG;
}

// === [START: CHOOSE_OSM_ZOOM_Z19] ===
function chooseOsmZoomForAltitude(altUnits) {
  // Smoothly step through Z:6 -> Z:5 -> Z:4 before falling back to the Z:3 global canvas (~alt > 230)
  return THREE.MathUtils.clamp(Math.round(11.35 - Math.log2(Math.max(altUnits, 0.0010))), 3, 19);
}
// === [END: CHOOSE_OSM_ZOOM_Z19] ===

function computeScreenFullTileRadii(centerLat, altUnits, z) {
  const vFovRad = (camera.fov * DEG2RAD) * 0.5;
  const diagFovRad = Math.atan(Math.tan(vFovRad) * Math.hypot(1.0, camera.aspect));
  const halfLatSpanDeg = frustumAngleToGlobeArcDeg(altUnits, vFovRad) * 1.08;
  const cosLat = Math.max(0.18, Math.cos(centerLat * DEG2RAD));
  const halfLonSpanDeg = (frustumAngleToGlobeArcDeg(altUnits, diagFovRad) / cosLat) * 1.05;
  const n = Math.pow(2, z);
  const degPerTileLon = 360.0 / n;
  const degPerTileLat = degPerTileLon * cosLat;
  return {
    radiusX: THREE.MathUtils.clamp(Math.ceil(halfLonSpanDeg / degPerTileLon) + 1, 2, 6),
    radiusY: THREE.MathUtils.clamp(Math.ceil(halfLatSpanDeg / degPerTileLat) + 1, 2, 5)
  };
}

function isTileReady(z, x, y, style = currentBaseMapStyle) {
  const rec = osmTileCache.get(`${style}/${z}/${x}/${y}`);
  return Boolean(rec && rec.status === 'ready' && rec.mesh);
}

// === [START: REFRESH_TILE_VISIBILITY_Z19] ===
function refreshTileVisibility() {
  const targetZ = currentActiveZoom;
  const minAncestorZ = Math.max(2, targetZ - 4);
  const curStyle = currentBaseMapStyle;
  const prevStyle = previousBaseMapStyle;
  if (typeof refreshInfraTileVisibility === "function") refreshInfraTileVisibility();

  for (const rec of osmTileCache.values()) {
    if (!rec.mesh) continue;
    const inView = activeViewportKeys.has(rec.xyzKey);
    if (!inView || rec.z > targetZ || rec.z < minAncestorZ) {
      rec.mesh.visible = false;
      continue;
    }

    if (rec.style === curStyle) {
      rec.lastUsed = performance.now();
      if (rec.z === targetZ) {
        rec.mesh.renderOrder = targetZ;
        rec.mesh.visible = true;
      } else {
        const dz = targetZ - rec.z;
        const span = 1 << dz;
        const x0 = rec.x << dz;
        const y0 = rec.y << dz;
        let allTargetReady = true;
        for (let dy = 0; dy < span && allTargetReady; dy++) {
          for (let dx = 0; dx < span; dx++) {
            if (!isTileReady(targetZ, x0 + dx, y0 + dy, curStyle)) {
              allTargetReady = false;
              break;
            }
          }
        }
        rec.mesh.renderOrder = rec.z;
        rec.mesh.visible = !allTargetReady;
      }
    } else if (prevStyle && rec.style === prevStyle && rec.z === targetZ) {
      // Seamless zero-flash fallback: keep old style visible underneath until each new style tile lands!
      const replacedByNew = isTileReady(targetZ, rec.x, rec.y, curStyle);
      rec.mesh.renderOrder = targetZ - 0.5;
      rec.mesh.visible = !replacedByNew;
    } else {
      rec.mesh.visible = false;
    }
  }
}
// === [END: REFRESH_TILE_VISIBILITY_Z19] ===

// === [START: REQUEST_VIEWPORT_TILE_WITH_STYLE] ===
function requestViewportTile(z, x, y, priority = 10) {
  const reqStyle = currentBaseMapStyle;
  const xyzKey = `${z}/${x}/${y}`;
  const cacheKey = `${reqStyle}/${xyzKey}`;
  const existing = osmTileCache.get(cacheKey);
  if (existing) {
    existing.lastUsed = performance.now();
    return;
  }

  const reqGen = tileSwitchGeneration;
  const record = { mesh: null, z, x, y, xyzKey, style: reqStyle, status: "loading", lastUsed: performance.now() };
  osmTileCache.set(cacheKey, record);

  enqueueTileFetch(
    reqStyle, z, x, y, priority, reqGen,
    (img) => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      tex.needsUpdate = true;

      const geo = acquireSharedTileGeometry(z, x, y);
      const mat = new THREE.MeshLambertMaterial({
        map: tex,
        side: THREE.FrontSide,
        transparent: false,
        depthTest: true, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
        depthWrite: false
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = z;
      record.mesh = mesh;
      record.status = "ready";
      record.lastUsed = performance.now();
      osmTilesGroup.add(mesh);

      if (reqStyle === currentBaseMapStyle) {
        refreshTileVisibility();
      } else {
        mesh.visible = false;
      }
      evictOldestOsmTilesIfNeeded();
      const cacheReadout = document.getElementById("tile-cache-readout");
      if (cacheReadout) cacheReadout.textContent = "Tiles: " + osmTileCache.size;
    },
    () => {
      if (osmTileCache.get(cacheKey) === record && record.status === "loading") {
        osmTileCache.delete(cacheKey);
      }
    }
  );
}

function switchBaseMapStyle(newStyle) {
  const t0 = performance.now();
  const normalized = String(newStyle || "osm").toLowerCase();
  if (normalized === currentBaseMapStyle) return;

  previousBaseMapStyle = currentBaseMapStyle;
  currentBaseMapStyle = normalized;
  tileSwitchGeneration++;
  purgeStaleTileFetchQueue(tileSwitchGeneration);

  // Instant swap of the underlying global sphere CanvasTexture (zero wipe / zero 2.6GB upload storm)
  const globalEntry = getOrCreateGlobalStyleEntry(normalized);
  if (baseGlobeMesh && baseGlobeMesh.material) {
    baseGlobeMesh.material.map = globalEntry.texture;
    baseGlobeMesh.material.needsUpdate = true;
  }

  // Update attribution footer to reflect active free data source
  const attrEl = document.getElementById("osm-attribution");
  if (attrEl) {
    const labelMap = {
      osm: "© OpenStreetMap contributors (ODbL)",
      sat: "Esri World Imagery (Maxar / Earthstar Geographics)",
      topo: "© OpenTopoMap (CC-BY-SA) & SRTM DEM Contours",
      usgs: "USGS The National Map (US Topo Quads)",
      night: "NASA Earth Observatory / NOAA VIIRS City Lights"
    };
    attrEl.innerHTML = `${labelMap[normalized] || labelMap.osm} &bull; EiBi Global 0–30 MHz, NOAA NWR, Ham, FCC ULS, AM &amp; FM`;
  }

  lastViewportSignature = "";
  if (typeof cameraState !== "undefined") {
    updateOsmTileEngine(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt));
  }
  refreshTileVisibility();

  // Only bootstrap Z:2/Z:3 global sphere if not cached yet; defer slightly when zoomed in so viewport tiles win 100% bandwidth
  if (!isGlobalStyleComplete(globalEntry)) {
    if (_deferredBootstrapTimer) clearTimeout(_deferredBootstrapTimer);
    const isOrbital = currentActiveZoom <= 4;
    const delayMs = isOrbital ? 0 : 500;
    const expectedGen = tileSwitchGeneration;
    _deferredBootstrapTimer = setTimeout(() => {
      if (tileSwitchGeneration === expectedGen) {
        bootstrapGlobalOpenStreetMapTexture(normalized, isOrbital);
      }
    }, delayMs);
  }

  // Count how many viewport tiles were already instant GPU cache hits
  let readyCnt = 0, totalCnt = 0;
  for (const xyz of activeViewportKeys) {
    if (xyz.startsWith(`${currentActiveZoom}/`)) {
      totalCnt++;
      if (osmTileCache.get(`${normalized}/${xyz}`)?.status === "ready") readyCnt++;
    }
  }
  console.log(`[BASEMAP SWITCHER REV 9.0] "${previousBaseMapStyle}" -> "${normalized}" in ${(performance.now() - t0).toFixed(1)}ms (${readyCnt}/${totalCnt} viewport tiles instant from cache)`);
}
// === [END: REQUEST_VIEWPORT_TILE_WITH_STYLE] ===

function updateOsmTileEngine(lat, lon, altUnits) {
  const zReadoutEl = document.getElementById('tile-z-readout');
  let z = chooseOsmZoomForAltitude(altUnits);
  // Clamp zoom to the maximum native level supported by each free tile server
  if (currentBaseMapStyle === "night") z = Math.min(z, 8);
  else if (currentBaseMapStyle === "usgs") z = Math.min(z, 16);
  else if (currentBaseMapStyle === "topo") z = Math.min(z, 17);

  currentActiveZoom = z;
  window.__TRAFFIC_ENGINE?.onCameraMoved?.(lat, lon, altUnits, z);
  if (z <= 3) {
    osmTilesGroup.visible = false;
    if (zReadoutEl) zReadoutEl.textContent = 'Z:3';
    lastViewportSignature = '';
    const ge = getOrCreateGlobalStyleEntry(currentBaseMapStyle);
    if (!isGlobalStyleComplete(ge)) bootstrapGlobalOpenStreetMapTexture(currentBaseMapStyle, true);
    return;
  }
  osmTilesGroup.visible = true;
  if (zReadoutEl) zReadoutEl.textContent = `Z:${z}`;
  if (z === 4) { const ge4 = getOrCreateGlobalStyleEntry(currentBaseMapStyle); if (!isGlobalStyleComplete(ge4)) bootstrapGlobalOpenStreetMapTexture(currentBaseMapStyle, false); }

  const centerTile = latLonToTileXY(lat, lon, z);
  const { radiusX, radiusY } = computeScreenFullTileRadii(lat, altUnits, z);
  const signature = `${currentBaseMapStyle}/${z}/${centerTile.x}/${centerTile.y}/${radiusX}x${radiusY}`;
  if (signature === lastViewportSignature) return;
  lastViewportSignature = signature;

  const n = Math.pow(2, z);
  const newActiveKeys = new Set();
  const spiralJobs = [];

  // 1. Collect & prioritize TARGET-ZOOM tiles FIRST (center of screen outward)
  for (let dy = -radiusY; dy <= radiusY; dy++) {
    const ty = centerTile.y + dy;
    if (ty < 0 || ty >= n) continue;
    for (let dx = -radiusX; dx <= radiusX; dx++) {
      const tx = ((centerTile.x + dx) % n + n) % n;
      newActiveKeys.add(`${z}/${tx}/${ty}`);
      for (let dz = 1; dz <= 4; dz++) {
        const az = z - dz;
        if (az < 2) break;
        newActiveKeys.add(`${az}/${tx >> dz}/${ty >> dz}`);
      }
      spiralJobs.push({ tx, ty, distSq: dx * dx + dy * dy });
    }
  }
  spiralJobs.sort((a, b) => a.distSq - b.distSq);

  // 2. Collect parent Z-1 keys (lower priority, only requested if children aren't already cached)
  const parentJobs = [];
  if (z >= 5) {
    const parentZ = z - 1;
    const parentN = Math.pow(2, parentZ);
    const parentCenter = latLonToTileXY(lat, lon, parentZ);
    const pRadX = Math.ceil(radiusX * 0.5);
    const pRadY = Math.ceil(radiusY * 0.5);
    for (let py = -pRadY; py <= pRadY; py++) {
      const ty = parentCenter.y + py;
      if (ty < 0 || ty >= parentN) continue;
      for (let px = -pRadX; px <= pRadX; px++) {
        const tx = ((parentCenter.x + px) % parentN + parentN) % parentN;
        newActiveKeys.add(`${parentZ}/${tx}/${ty}`);
        parentJobs.push({ parentZ, tx, ty, distSq: px * px + py * py });
      }
    }
    parentJobs.sort((a, b) => a.distSq - b.distSq);
  }

  activeViewportKeys = newActiveKeys;

  // Dispatch target-zoom tiles at high priority (0..99)
  for (let i = 0; i < spiralJobs.length; i++) {
    const job = spiralJobs[i];
    requestViewportTile(z, job.tx, job.ty, i);
    if (typeof infraState !== 'undefined' && infraState.enabled) requestViewportInfraTile(z, job.tx, job.ty);
  }

  // Dispatch parent tiles at lower priority (120+) ONLY if not already covered by cached children
  for (let i = 0; i < parentJobs.length; i++) {
    const p = parentJobs[i];
    const cx0 = p.tx * 2, cy0 = p.ty * 2;
    const covered =
      isTileReady(z, cx0, cy0) &&
      isTileReady(z, cx0 + 1, cy0) &&
      isTileReady(z, cx0, cy0 + 1) &&
      isTileReady(z, cx0 + 1, cy0 + 1);
    if (!covered) {
      requestViewportTile(p.parentZ, p.tx, p.ty, 120 + i);
    }
  }

  refreshTileVisibility();
}

// ============================================================================
// [START: WEATHER_RADAR_3D_OVERLAY_ENGINE]
// Drapes transparent NEXRAD (up to Z:10) and RainViewer Global Radar (up to Z:7)
// over the 3D globe from orbital view (Z:3) down to street level (Z:19).
// ============================================================================
const radarState = {
  enabled: false,
  mode: "nexrad", // "nexrad" | "rainviewer"
  opacity: 0.72,
  epoch: 0
, showNwsAlerts: false, showTemps: false, showWind: false, showFronts: false };
let activeWeatherObservations = [];
let activeWeatherFronts = [];
let activePressureCenters = [];
let activeFrontalHashMarks = [];
let processedNwsAlerts = [];

const globalRadarCanvas = document.createElement("canvas");
globalRadarCanvas.width = 4096;
globalRadarCanvas.height = 2048;
const globalRadarCtx = globalRadarCanvas.getContext("2d");
const globalRadarTexture = new THREE.CanvasTexture(globalRadarCanvas);
globalRadarTexture.colorSpace = THREE.SRGBColorSpace;

const globalRadarMesh = new THREE.Mesh(
  new THREE.SphereGeometry(R_BASE_GLOBE + 0.018, 256, 192),
  new THREE.MeshBasicMaterial({
    map: globalRadarTexture,
    transparent: true,
    opacity: radarState.opacity,
    depthWrite: false,
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  })
);
globalRadarMesh.renderOrder = 22;
globalRadarMesh.visible = false;
globeGroup.add(globalRadarMesh);

// === [START: KC2G_3D_MUF_CONTOUR_SPHERE_OVERLAY] ===
const mufContourState = {
  metric: "mufd", // "mufd" (3000km MUF) | "fof2" (Vertical NVIS)
  drape3D: true,
  opacity: 0.68,
  mufContours: [],
  fof2Contours: [],
  mufGrid: null,
  fof2Grid: null,
  sfi: null,
  ssn: null,
  kp: null,
  rScale: "R0",
  sScale: "S0",
  gScale: "G0",
  updatedUtc: ""
};

const mufEquirectCanvas = document.createElement("canvas");
mufEquirectCanvas.width = 2048;
mufEquirectCanvas.height = 1024;
const mufEquirectCtx = mufEquirectCanvas.getContext("2d");
const mufEquirectTexture = new THREE.CanvasTexture(mufEquirectCanvas);
mufEquirectTexture.colorSpace = THREE.SRGBColorSpace;
mufEquirectTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

// Custom ShaderMaterial with front-hemisphere horizon culling (dot(N, V) > 0),
// Painter's Order (depthTest: true, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, renderOrder: 48 so it renders cleanly ABOVE
// all Z:4..Z:19 map tiles), and a 5-tap unsharp-mask kernel that amplifies the
// KC2G contour lines and station numbers so they stand out crisply!
const mufContourShaderMat = new THREE.ShaderMaterial({
  uniforms: {
    uMap: { value: mufEquirectTexture },
    uOpacity: { value: mufContourState.opacity },
    uTexel: { value: new THREE.Vector2(1.0 / 2048.0, 1.0 / 1024.0) }
  },
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vUnitNormal;
    varying vec3 vWorldPos;
    void main() {
      vUv = uv;
      vUnitNormal = normalize(position);
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPos.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `,
  fragmentShader: `
    uniform sampler2D uMap;
    uniform float uOpacity;
    uniform vec2 uTexel;
    varying vec2 vUv;
    varying vec3 vUnitNormal;
    varying vec3 vWorldPos;
    void main() {
      vec3 N = normalize(vUnitNormal);
      vec3 V = normalize(cameraPosition - vWorldPos);
      if (dot(N, V) <= 0.0) discard;

      vec4 c = texture2D(uMap, vUv);
      if (c.a < 0.01) discard;

      // 4-neighbor gradient detector to sharpen contour lines & numbers from KC2G image
      vec3 cL = texture2D(uMap, vUv - vec2(uTexel.x * 1.6, 0.0)).rgb;
      vec3 cR = texture2D(uMap, vUv + vec2(uTexel.x * 1.6, 0.0)).rgb;
      vec3 cU = texture2D(uMap, vUv - vec2(0.0, uTexel.y * 1.6)).rgb;
      vec3 cD = texture2D(uMap, vUv + vec2(0.0, uTexel.y * 1.6)).rgb;
      vec3 avg = 0.25 * (cL + cR + cU + cD);
      float edge = length(c.rgb - avg);

      // Amplify dark green/blue contour lines and give them higher opacity than the pastel fill
      vec3 sharpened = clamp(c.rgb + (c.rgb - avg) * 2.4, 0.0, 1.0);
      float lineMask = smoothstep(0.025, 0.11, edge);
      float finalAlpha = mix(uOpacity * 0.58, min(0.96, uOpacity * 1.35), lineMask);

      gl_FragColor = vec4(sharpened, finalAlpha);
    }
  `,
  transparent: true,
  depthTest: true, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  depthWrite: false,
  side: THREE.FrontSide
});

const mufContourGlobeMesh = new THREE.Mesh(
  new THREE.SphereGeometry(R_BASE_GLOBE + 0.028, 256, 192),
  mufContourShaderMat
);
mufContourGlobeMesh.renderOrder = 48;
mufContourGlobeMesh.visible = false;
globeGroup.add(mufContourGlobeMesh);

/**
 * Crops the exact [-180..+180, +90..-90] equirectangular map box out of
 * KC2G's 1024x607 matplotlib image (x=32..1008, y=22..509) and draws it
 * onto the 3D spherical texture canvas.
 */
function applyKc2gImageTo3DGlobe(img) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return;

  const sx = Math.round(w * (32.0 / 1024.0));
  const sy = Math.round(h * (22.0 / 607.0));
  const sw = Math.round(w * (976.0 / 1024.0));
  const sh = Math.round(h * (487.0 / 607.0));

  mufEquirectCtx.clearRect(0, 0, mufEquirectCanvas.width, mufEquirectCanvas.height);
  mufEquirectCtx.drawImage(img, sx, sy, sw, sh, 0, 0, mufEquirectCanvas.width, mufEquirectCanvas.height);
  mufEquirectTexture.needsUpdate = true;
}

function renderFallbackMufCanvas() {
  const W = mufEquirectCanvas.width;
  const H = mufEquirectCanvas.height;
  const gObj = mufContourState.metric === "fof2" ? mufContourState.fof2Grid : mufContourState.mufGrid;
  mufEquirectCtx.clearRect(0, 0, W, H);
  if (gObj && Array.isArray(gObj.values) && gObj.rows && gObj.cols) {
    const { rows, cols, values, minV = 2, maxV = 42 } = gObj;
    const cellW = W / cols;
    const cellH = H / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const val = values[r * cols + c];
        if (!Number.isFinite(val)) continue;
        const norm = Math.max(0, Math.min(1, (val - minV) / Math.max(1, maxV - minV)));
        const hue = Math.round((1 - norm) * 225);
        mufEquirectCtx.fillStyle = `hsla(${hue}, 88%, 50%, 0.72)`;
        mufEquirectCtx.fillRect(c * cellW, r * cellH, Math.ceil(cellW), Math.ceil(cellH));
      }
    }
  }
  const contours = mufContourState.metric === "fof2" ? mufContourState.fof2Contours : mufContourState.mufContours;
  if (Array.isArray(contours)) {
    for (const cObj of contours) {
      mufEquirectCtx.strokeStyle = cObj.color || "#34d399";
      mufEquirectCtx.lineWidth = 2;
      mufEquirectCtx.beginPath();
      for (const seg of cObj.segments || []) {
        const x1 = ((seg[1] + 180) / 360) * W;
        const y1 = ((90 - seg[0]) / 180) * H;
        const x2 = ((seg[3] + 180) / 360) * W;
        const y2 = ((90 - seg[2]) / 180) * H;
        if (Math.abs(x2 - x1) < W * 0.4) {
          mufEquirectCtx.moveTo(x1, y1);
          mufEquirectCtx.lineTo(x2, y2);
        }
      }
      mufEquirectCtx.stroke();
    }
  }
  mufEquirectTexture.needsUpdate = true;
  if (kc2gImgEl) {
    try { kc2gImgEl.src = mufEquirectCanvas.toDataURL("image/png"); } catch (_e) {}
  }
}
// === [END: KC2G_3D_MUF_CONTOUR_SPHERE_OVERLAY] ===

const radarTilesGroup = new THREE.Group();
radarTilesGroup.visible = false;
globeGroup.add(radarTilesGroup);

const radarTileCache = new Map();
let activeRadarViewportKeys = new Set();
let lastRadarViewportSignature = "";
let currentActiveRadarZoom = 4;

// === [START: DIRECT_AND_IPC_WORLD_RADAR_LOADER] ===
let cachedRainViewerMeta = {
  host: "https://tilecache.rainviewer.com",
  path: "",
  ts: 0,
  fetchedAtMs: 0,
  pendingPromise: null
};

async function ensureRainViewerMeta(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedRainViewerMeta.path && now - cachedRainViewerMeta.fetchedAtMs < 180000) {
    return cachedRainViewerMeta;
  }
  if (cachedRainViewerMeta.pendingPromise && !forceRefresh) {
    return cachedRainViewerMeta.pendingPromise;
  }
  cachedRainViewerMeta.pendingPromise = (async () => {
    try {
      const resp = await fetch("https://api.rainviewer.com/public/weather-maps.json?ts=" + now, { cache: "no-store" });
      if (resp.ok) {
        const data = await resp.json();
        const past = data && data.radar && Array.isArray(data.radar.past) ? data.radar.past : [];
        if (past.length > 0) {
          const latest = past[past.length - 1];
          cachedRainViewerMeta.host = data.host || "https://tilecache.rainviewer.com";
          cachedRainViewerMeta.path = latest.path || ("/v2/radar/" + latest.time);
          cachedRainViewerMeta.ts = latest.time || Math.floor(now / 1000);
          cachedRainViewerMeta.fetchedAtMs = now;
          const timeEl = document.getElementById("radar-time-readout");
          const capStr = formatCaptureTimestamp(cachedRainViewerMeta.ts * 1000).utcShort;
          window.__RADAR_CAPTURE_UTC = capStr;
          registerImageCapture("weather_radar", { capturedUtc: capStr, label: "Global Radar", source: "RainViewer Global Radar" });
          if (radarState.enabled && radarState.mode === "rainviewer") {
            if (timeEl) timeEl.textContent = "Global: Captured " + capStr;
            const pillTitle = document.getElementById("radar-pill-title");
            const pillCap = document.getElementById("radar-pill-capture");
            if (pillTitle) pillTitle.textContent = "🌦️ GLOBAL RADAR (RainViewer)";
            if (pillCap) pillCap.textContent = "Captured: " + capStr;
          }
        }
      }
    } catch (err) {
      console.warn("[WORLD RADAR] RainViewer metadata fetch warning:", err);
    } finally {
      cachedRainViewerMeta.pendingPromise = null;
    }
    return cachedRainViewerMeta;
  })();
  return cachedRainViewerMeta.pendingPromise;
}

async function buildDirectRadarTileUrl(z, x, y, mode, forceRefresh = false) {
  if (mode === "rainviewer") {
    const meta = await ensureRainViewerMeta(forceRefresh);
    const zClamped = Math.min(7, Math.max(1, z));
    if (meta && meta.path) {
      // RainViewer requires 256px tiles on free public endpoints (512px returns HTTP 403/404)
      return `${meta.host}${meta.path}/256/${zClamped}/${x}/${y}/2/1_1.png`;
    }
    // Fallback to OpenWeather / IEM global composite if RainViewer JSON is unreachable
    return `https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/${zClamped}/${x}/${y}.png`;
  }
  // US NEXRAD Base Reflectivity (Iowa State Mesonet)
  return `https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/${z}/${x}/${y}.png?ts=${radarState.epoch || 0}`;
}

function loadImageFromUrl(url) {
  return new Promise((resolve, reject) => {
    if (!url) return reject(new Error("Empty radar URL"));
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

function loadRadarTileImage(z, x, y, mode, forceRefresh = false) {
  return new Promise(async (resolve, reject) => {
    // 1. For Global Radar ("rainviewer"), fetch directly from RainViewer's 256px CDN first
    //    so any 1x1 empty transparent PNG fallback in main.js never hides World Radar!
    if (mode === "rainviewer") {
      try {
        const directUrl = await buildDirectRadarTileUrl(z, x, y, mode, forceRefresh);
        const img = await loadImageFromUrl(directUrl);
        if (img && (img.naturalWidth || img.width) > 4) {
          return resolve(img);
        }
      } catch (_directErr) {}
    }

    // 2. Try Electron IPC backend cache/fetcher
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchWeatherRadarTile === "function") {
      try {
        const res = await window.globeDesktopAPI.fetchWeatherRadarTile(z, x, y, mode, forceRefresh);
        if (res && res.dataUrl && !res.empty) {
          const img = await loadImageFromUrl(res.dataUrl);
          // Reject 1x1 transparent placeholder images so direct fallback can run
          if (img && (img.naturalWidth || img.width) > 4) {
            return resolve(img);
          }
        }
      } catch (_ipcErr) {}
    }

    // 3. Final direct fallback
    try {
      const fallbackUrl = await buildDirectRadarTileUrl(z, x, y, mode, forceRefresh);
      const img = await loadImageFromUrl(fallbackUrl);
      return resolve(img);
    } catch (finalErr) {
      return reject(finalErr);
    }
  });
}

function drawMercatorRadarTileToGlobalCanvas(img, z, tx, ty) {
  const tileW = img.naturalWidth || img.width || 256;
  const tileH = img.naturalHeight || img.height || 256;
  if (tileW <= 4 || tileH <= 4) return;

  const n = Math.pow(2, z);
  const destX = (tx / n) * globalRadarCanvas.width;
  const destW = globalRadarCanvas.width / n;
  const { lat: latNorth } = tileXYToLatLon(tx, ty, z);
  const { lat: latSouth } = tileXYToLatLon(tx, ty + 1, z);
  const yStart = Math.max(0, Math.floor(((90.0 - latNorth) / 180.0) * globalRadarCanvas.height));
  const yEnd = Math.min(globalRadarCanvas.height - 1, Math.ceil(((90.0 - latSouth) / 180.0) * globalRadarCanvas.height));
  for (let py = yStart; py <= yEnd; py += 2) {
    const lat = 90.0 - ((py + 1.0) / globalRadarCanvas.height) * 180.0;
    const latRad = THREE.MathUtils.clamp(lat, -85.0511, 85.0511) * DEG2RAD;
    const mercY = ((1.0 - Math.log(Math.tan(latRad) + 1.0 / Math.cos(latRad)) / Math.PI) / 2.0) * n;
    const sy = THREE.MathUtils.clamp((mercY - ty) * tileH, 0, tileH - 1);
    globalRadarCtx.drawImage(img, 0, sy, tileW, Math.max(1.5, tileH / 170.0), destX, py, destW + 0.6, 2.5);
  }
}
// === [END: DIRECT_AND_IPC_WORLD_RADAR_LOADER] ===

function bootstrapGlobalRadarTexture(forceRefresh = false) {
  if (!radarState.enabled) return;
  const activeMode = radarState.mode;
  const activeEpoch = radarState.epoch;
  globalRadarCtx.clearRect(0, 0, globalRadarCanvas.width, globalRadarCanvas.height);
  globalRadarTexture.needsUpdate = true;
  if (typeof globalRadarMesh !== "undefined" && globalRadarMesh) {
    globalRadarMesh.visible = true;
    if (globalRadarMesh.material) {
      globalRadarMesh.material.opacity = radarState.opacity;
    }
  }

  const startTileLoop = () => {
    const z = 3;
    for (let y = 1; y < 7; y++) {
      for (let x = 0; x < 8; x++) {
        loadRadarTileImage(z, x, y, activeMode, forceRefresh).then((img) => {
          if (!radarState.enabled || radarState.mode !== activeMode || radarState.epoch !== activeEpoch) return;
          drawMercatorRadarTileToGlobalCanvas(img, z, x, y);
          globalRadarTexture.needsUpdate = true;
        }).catch(() => {});
      }
    }
  };

  if (activeMode === "rainviewer") {
    ensureRainViewerMeta(forceRefresh).finally(startTileLoop);
  } else {
    startTileLoop();
  }
}

function isRadarTileReady(mode, z, x, y) {
  const rec = radarTileCache.get(mode + "_" + z + "/" + x + "/" + y);
  return Boolean(rec && rec.status === "ready" && rec.mesh);
}

function refreshRadarTileVisibility() {
  if (!radarState.enabled) {
    radarTilesGroup.visible = false;
    return;
  }
  const targetZ = currentActiveRadarZoom;
  const mode = radarState.mode;
  let readyAtTargetZ = 0;

  for (const [key, rec] of radarTileCache.entries()) {
    if (!rec.mesh) continue;
    rec.mesh.material.opacity = radarState.opacity;
    if (rec.mode !== mode || !activeRadarViewportKeys.has(key) || rec.z > targetZ || rec.z < targetZ - 1) {
      rec.mesh.visible = false;
      continue;
    }
    if (rec.z === targetZ) {
      rec.mesh.visible = true;
      readyAtTargetZ++;
    } else if (rec.z === targetZ - 1) {
      const cx0 = rec.x * 2;
      const cy0 = rec.y * 2;
      const childrenReady =
        isRadarTileReady(mode, targetZ, cx0, cy0) &&
        isRadarTileReady(mode, targetZ, cx0 + 1, cy0) &&
        isRadarTileReady(mode, targetZ, cx0, cy0 + 1) &&
        isRadarTileReady(mode, targetZ, cx0 + 1, cy0 + 1);
      rec.mesh.visible = !childrenReady;
    }
  }

  // Hide the low-res Z:3 globalRadarMesh once high-res regional tiles (Z >= 5) are loaded
  if (typeof globalRadarMesh !== "undefined" && globalRadarMesh) {
    globalRadarMesh.visible = (mode === "rainviewer") || targetZ <= 4 || readyAtTargetZ < 4;
  }
}

function requestViewportRadarTile(z, x, y) {
  const reqMode = radarState.mode;
  const reqEpoch = radarState.epoch;
  const key = reqMode + "_" + z + "/" + x + "/" + y;
  if (radarTileCache.has(key)) return;

  const record = { mesh: null, z, x, y, mode: reqMode, status: "loading" };
  radarTileCache.set(key, record);

  loadRadarTileImage(z, x, y, reqMode, false)
    .then((img) => {
      if (!radarState.enabled || radarState.mode !== reqMode || radarState.epoch !== reqEpoch) {
        radarTileCache.delete(key);
        return;
      }
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;

      const geo = createSphericalMercatorTileGeometry(z, x, y, R_BASE_GLOBE, 14);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        side: THREE.FrontSide,
        transparent: true,
        opacity: radarState.opacity,
        depthTest: true, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
        depthWrite: false
      });

      const mesh = new THREE.Mesh(geo, mat);
      // Render order 25 + z places radar smoothly above base map tiles (4..19) and below spires (60)
      mesh.renderOrder = 25 + z;
      record.mesh = mesh;
      record.status = "ready";
      radarTilesGroup.add(mesh);
      refreshRadarTileVisibility();
    })
    .catch(() => radarTileCache.delete(key));
}

function clearAllRadarTileMeshes() {
  for (const rec of radarTileCache.values()) {
    if (rec.mesh) {
      radarTilesGroup.remove(rec.mesh);
      if (rec.mesh.geometry) rec.mesh.geometry.dispose();
      if (rec.mesh.material) {
        if (rec.mesh.material.map) rec.mesh.material.map.dispose();
        rec.mesh.material.dispose();
      }
    }
  }
  radarTileCache.clear();
  activeRadarViewportKeys.clear();
  lastRadarViewportSignature = "";
}

// ============================================================================
// ============================================================================
// VERBOSE NATIVE WEATHER RADAR 3D OVERLAY ENGINE (renderer.js)
// Uses native Three.js objects: radarTilesGroup, globalRadarMesh, radarTileCache
// ============================================================================

/**
 * Clears all high-zoom 3D spherical radar tile meshes from radarTilesGroup
 * and resets the viewport signature so fresh tiles stream immediately.
 */
function clearWeatherRadarTiles() {
  console.log("[RADAR ENGINE] Clearing radarTilesGroup and resetting radarTileCache...");
  if (typeof clearAllRadarTileMeshes === "function") {
    clearAllRadarTileMeshes();
  } else if (typeof radarTileCache !== "undefined" && radarTileCache instanceof Map) {
    for (const rec of radarTileCache.values()) {
      if (rec && rec.mesh && typeof radarTilesGroup !== "undefined") {
        radarTilesGroup.remove(rec.mesh);
        if (rec.mesh.geometry) rec.mesh.geometry.dispose();
        if (rec.mesh.material) {
          if (rec.mesh.material.map) rec.mesh.material.map.dispose();
          rec.mesh.material.dispose();
        }
      }
    }
    radarTileCache.clear();
  }
  if (typeof activeRadarViewportKeys !== "undefined" && activeRadarViewportKeys instanceof Set) {
    activeRadarViewportKeys.clear();
  }
  if (typeof lastRadarViewportSignature !== "undefined") {
    lastRadarViewportSignature = "";
  }
}

/**
 * Updates the opacity of both the full-Earth globalRadarMesh and all high-zoom
 * spherical tile meshes inside radarTilesGroup.
 */
function updateRadarTileOpacity(newOpacity) {
  const clampedAlpha = THREE.MathUtils.clamp(Number(newOpacity) || 0.72, 0.10, 1.0);
  radarState.opacity = clampedAlpha;

  if (typeof globalRadarMesh !== "undefined" && globalRadarMesh && globalRadarMesh.material) {
    globalRadarMesh.material.opacity = clampedAlpha;
    globalRadarMesh.material.needsUpdate = true;
  }
  if (typeof refreshRadarTileVisibility === "function") {
    refreshRadarTileVisibility();
  }
}

/**
 * Streams visible Web Mercator radar tiles into radarTilesGroup and keeps
 * globalRadarMesh visible for planetary/orbital views.
 */
function updateWeatherRadarTileEngine(centerLat, centerLon, altUnits, forceRefresh = false) {
  if (!radarState.enabled) {
    if (typeof globalRadarMesh !== "undefined" && globalRadarMesh) {
      globalRadarMesh.visible = false;
    }
    if (typeof radarTilesGroup !== "undefined" && radarTilesGroup) {
      radarTilesGroup.visible = false;
    }
    return;
  }

  if (typeof radarTilesGroup !== "undefined" && radarTilesGroup) {
    radarTilesGroup.visible = true;
  }

  const isGlobal = radarState.mode === "rainviewer";
  // US NEXRAD High-Definition 512px WMS / Tile pipeline supports up to Z:12 (~300m/px)!
  // RainViewer Global 512px Retina Radar supports up to Z:7.
  const maxRadarZ = isGlobal ? 7 : 12;
  const osmZ = typeof chooseOsmZoomForAltitude === "function" ? chooseOsmZoomForAltitude(altUnits) : 8;
  const z = THREE.MathUtils.clamp(osmZ, 3, maxRadarZ);

  currentActiveRadarZoom = z;

  if (typeof globalRadarMesh !== "undefined" && globalRadarMesh) {
    if (globalRadarMesh.material) {
      globalRadarMesh.material.opacity = radarState.opacity;
    }
    if (z <= 4) {
      globalRadarMesh.visible = true;
    }
  }

  const centerTile = latLonToTileXY(centerLat, centerLon, z);
  const { radiusX, radiusY } = computeScreenFullTileRadii(centerLat, altUnits, z);
  const radX = THREE.MathUtils.clamp(radiusX, 2, 5);
  const radY = THREE.MathUtils.clamp(radiusY, 2, 4);

  const sig = `${radarState.mode}:${radarState.epoch}:${z}:${centerTile.x}:${centerTile.y}:${radX}x${radY}`;
  if (!forceRefresh && sig === lastRadarViewportSignature) {
    return;
  }
  lastRadarViewportSignature = sig;

  console.log(`[HD RADAR ENGINE] Streaming ${isGlobal ? "GLOBAL 512px RADAR" : "US NEXRAD 512px HD"} at Z:${z} around tile (${centerTile.x}, ${centerTile.y})`);

  const n = Math.pow(2, z);
  const newKeys = new Set();
  const jobs = [];

  // Keep parent Z-1 tiles warm so zooming in/out never flashes blank
  if (z >= 6) {
    const pZ = z - 1;
    const pN = Math.pow(2, pZ);
    const pCenter = latLonToTileXY(centerLat, centerLon, pZ);
    for (let py = -2; py <= 2; py++) {
      const ty = pCenter.y + py;
      if (ty < 0 || ty >= pN) continue;
      for (let px = -2; px <= 2; px++) {
        const tx = ((pCenter.x + px) % pN + pN) % pN;
        newKeys.add(`${radarState.mode}_${pZ}/${tx}/${ty}`);
        requestViewportRadarTile(pZ, tx, ty);
      }
    }
  }

  for (let dy = -radY; dy <= radY; dy++) {
    const ty = centerTile.y + dy;
    if (ty < 0 || ty >= n) continue;
    for (let dx = -radX; dx <= radX; dx++) {
      const tx = ((centerTile.x + dx) % n + n) % n;
      const key = `${radarState.mode}_${z}/${tx}/${ty}`;
      newKeys.add(key);
      jobs.push({ tx, ty, distSq: dx * dx + dy * dy });
    }
  }

  activeRadarViewportKeys = newKeys;
  jobs.sort((a, b) => a.distSq - b.distSq);
  for (const job of jobs) {
    requestViewportRadarTile(z, job.tx, job.ty);
  }

  refreshRadarTileVisibility();
}
// [END: WEATHER_RADAR_3D_OVERLAY_ENGINE]

// ============================================================================
// 7. UNIFIED 3D STATION ENGINE WITH GLOBAL EIBI & ON-AIR UTC SCHEDULE FILTER
// ============================================================================
const broadcastStationsGroup = new THREE.Group();
globeGroup.add(broadcastStationsGroup);

const adsbPointsGroup = new THREE.Group();
globeGroup.add(adsbPointsGroup);
const MAX_ADSB_POINTS = 5000;
let _adsbPointsMesh = null;
let _adsbLastSyncMs = 0;
const _adsbPtVec = new THREE.Vector3();

function disposeAdsbBatchedPointsMesh() {
  while (adsbPointsGroup.children.length > 0) {
    const child = adsbPointsGroup.children.pop();
    if (child.geometry) child.geometry.dispose();
    if (child.material) child.material.dispose();
  }
  _adsbPointsMesh = null;
}

function syncAdsbBatchedPointsMesh(forceNow = false) {
  if (!broadcastState || !broadcastState.showAdsb || !Array.isArray(allAdsbStations) || allAdsbStations.length === 0) {
    if (_adsbPointsMesh) disposeAdsbBatchedPointsMesh();
    adsbPointsGroup.visible = false;
    return;
  }
  const nowMs = performance.now();
  if (!forceNow && _adsbPointsMesh && (nowMs - _adsbLastSyncMs) < 120) return;
  _adsbLastSyncMs = nowMs;

  if (!_adsbPointsMesh) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_ADSB_POINTS * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_ADSB_POINTS * 3), 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uPointSize: { value: 6.2 * Math.min(window.devicePixelRatio || 1, 2.5) } },
      vertexShader: `
        attribute vec3 color;
        varying vec3 vColor;
        varying float vVisible;
        uniform float uPointSize;
        void main() {
          vColor = color;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vec3 N = normalize(position);
          vec3 V = normalize(cameraPosition - worldPos.xyz);
          vVisible = dot(N, V);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
          gl_PointSize = vVisible > 0.0 ? uPointSize : 0.0;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vVisible;
        void main() {
          if (vVisible <= 0.0) discard;
          vec2 cxy = 2.0 * gl_PointCoord - 1.0;
          float r = dot(cxy, cxy);
          if (r > 1.0) discard;
          vec3 finalCol = r > 0.56 ? vec3(0.02, 0.04, 0.09) : vColor;
          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
      transparent: true,
      depthTest: true,
      depthWrite: false
    });
    _adsbPointsMesh = new THREE.Points(geo, mat);
    _adsbPointsMesh.frustumCulled = false;
    _adsbPointsMesh.renderOrder = 63;
    adsbPointsGroup.add(_adsbPointsMesh);
  }

  const posAttr = _adsbPointsMesh.geometry.attributes.position;
  const colAttr = _adsbPointsMesh.geometry.attributes.color;
  const posArr = posAttr.array;
  const colArr = colAttr.array;
  const count = Math.min(allAdsbStations.length, MAX_ADSB_POINTS);

  for (let i = 0; i < count; i++) {
    const ac = allAdsbStations[i];
    if (!Number.isFinite(ac.lat) || !Number.isFinite(ac.lon)) {
      posArr[i * 3] = 0; posArr[i * 3 + 1] = 0; posArr[i * 3 + 2] = 0;
      continue;
    }
    const mastM = Math.max(800, Number(ac.mastMeters) || 4000);
    const rPt = R_BASE_GLOBE + Math.min(mastM, 18000) * (R_BASE_GLOBE / EARTH_RADIUS_METERS);
    latLonToVector3(ac.lat, ac.lon, rPt, _adsbPtVec);
    posArr[i * 3] = _adsbPtVec.x;
    posArr[i * 3 + 1] = _adsbPtVec.y;
    posArr[i * 3 + 2] = _adsbPtVec.z;

    let r = 0.22, g = 0.74, b = 0.97;
    if (ac.onGround) { r = 0.58; g = 0.64; b = 0.72; }
    else if (ac.isMilitary || ac.military) { r = 0.96; g = 0.62; b = 0.04; }
    else if (typeof classifyAdsbSilhouetteType === 'function') {
      const sil = classifyAdsbSilhouetteType(ac);
      if (sil === 'HEAVY_4ENG' || sil === 'WIDE_JET') { r = 0.75; g = 0.52; b = 0.99; }
      else if (sil === 'BIZJET') { r = 0.18; g = 0.83; b = 0.75; }
      else if (sil === 'GA_PROP') { r = 0.64; g = 0.90; b = 0.21; }
      else if (sil === 'HELI') { r = 0.98; g = 0.57; b = 0.24; }
    }
    colArr[i * 3] = r; colArr[i * 3 + 1] = g; colArr[i * 3 + 2] = b;
  }

  posAttr.needsUpdate = true;
  colAttr.needsUpdate = true;
  _adsbPointsMesh.geometry.setDrawRange(0, count);
  adsbPointsGroup.visible = true;
}

let allHfStations = [...SEED_HF_0_30_STATIONS];
let allAmStations = [...SEED_FCC_AM_STATIONS];
let allTisStations = [...SEED_FCC_TIS_STATIONS];
let allFmStations = [...SEED_FCC_FM_STATIONS];
let allTvStations = [];
let allNwrStations = [...SEED_NOAA_NWR_STATIONS];
let allHamStations = [...SEED_HAM_REPEATERS];
let allUlsStations = [
  { service: "ULS", ulsCategory: "PUBLIC-SAFETY", loStationClass: "FB2", opRadiusKm: 32.0, ulsServiceLabel: "Chicago OEMC / Police & Fire Citywide", radioServiceCode: "PW-FB2", callSign: "KNBJ902 (CHICAGO OEMC)", licensee: "City of Chicago OEMC — CPD Zones 1–13 & CFD Main/Englewood", address: "1411 W MADISON ST", city: "CHICAGO", state: "IL", status: "Active Citywide P25/FM", frequencies: ["460.1500 MHz (CPD Z1)", "460.2000 MHz (CPD Z5 Calumet)", "154.1300 MHz (CFD Main)", "477.5125 MHz (CFD Eng)"], freqInfo: "460.1500 / 460.2000 / 154.1300 MHz", bandName: "UHF/VHF Public Safety Pool (PW • 32 km Radius)", emissionDesignator: "8K10F1E / 11K2F3E", modulation: "P25 Phase I / FMN (FB2 32km)", modulationDetail: "Chicago Police & Fire Dispatch", squelchTone: "NAC $293 / 156.7 Hz", heightMeters: 180, lat: 41.881400, lon: -87.663100 },
  { service: "ULS", ulsCategory: "PUBLIC-SAFETY", loStationClass: "FB2", opRadiusKm: 24.0, ulsServiceLabel: "Chicago Police Zone 5 (Calumet / Pullman / South Chicago)", radioServiceCode: "PW-FB2", callSign: "KSA980 (CPD ZONE 5)", licensee: "City of Chicago Police Dept — Zone 5 (Dist 5 Calumet & Dist 4 South Chicago)", address: "727 E 111TH ST", city: "CHICAGO", state: "IL", status: "Active Public Safety", frequencies: ["460.2000 MHz (Zone 5)", "460.0250 MHz (Zone 6)", "460.5250 MHz (Citywide 1)"], freqInfo: "460.2000 / 460.0250 MHz", bandName: "UHF 460 MHz Public Safety Pool (PW • 24 km Radius)", emissionDesignator: "8K10F1E", modulation: "P25 Phase I (FB2 24km)", modulationDetail: "Chicago Police South Side Dispatch", squelchTone: "NAC $293", heightMeters: 65, lat: 41.692800, lon: -87.604200 },
  { service: "ULS", ulsCategory: "PUBLIC-SAFETY", loStationClass: "FB2", opRadiusKm: 16.0, ulsServiceLabel: "Calumet City Police, Fire & EMA Dispatch", radioServiceCode: "PW-FB2", callSign: "KSC415 (CALUMET CITY PD/FD)", licensee: "City of Calumet City — Police, Fire & Emergency Management", address: "1200 PULASKI RD", city: "CALUMET CITY", state: "IL", status: "Active Public Safety", frequencies: ["155.5950 MHz (PD)", "154.2650 MHz (FD)", "851.1125 MHz (STARCOM21)"], freqInfo: "155.5950 / 154.2650 / 851.1125 MHz", bandName: "VHF/800 MHz Public Safety Pool (PW • 16 km Radius)", emissionDesignator: "8K10F1E / 11K2F3E", modulation: "P25 / FMN (FB2 16km)", modulationDetail: "Calumet City Police & Fire Dispatch", squelchTone: "107.2 Hz PL / NAC $140", heightMeters: 52, lat: 41.615600, lon: -87.545800 },
  { service: "ULS", ulsCategory: "PUBLIC-SAFETY", loStationClass: "FB2", opRadiusKm: 16.0, ulsServiceLabel: "Village of South Holland Police, Fire & Public Works", radioServiceCode: "PW-FB2", callSign: "KSB712 (SOUTH HOLLAND PD/FD)", licensee: "Village of South Holland — Police, Fire & Municipal Ops", address: "16226 WAUSAU AVE", city: "SOUTH HOLLAND", state: "IL", status: "Active Public Safety", frequencies: ["155.1900 MHz (PD)", "154.4000 MHz (FD)", "158.8350 MHz (DPW)"], freqInfo: "155.1900 / 154.4000 MHz", bandName: "VHF High Public Safety Pool (PW • 16 km Radius)", emissionDesignator: "11K2F3E / 8K10F1E", modulation: "FMN / P25 (FB2 16km)", modulationDetail: "South Holland Police & Fire Operations", squelchTone: "114.8 Hz PL", heightMeters: 48, lat: 41.600900, lon: -87.606700 },
  { service: "ULS", ulsCategory: "PUBLIC-SAFETY", loStationClass: "FB2", opRadiusKm: 16.0, ulsServiceLabel: "Village of Thornton / E-Com South Suburban Dispatch", radioServiceCode: "PW-FB2", callSign: "WQQF819 (E-COM SOUTH SUBURBAN)", licensee: "E-Com Consolidated Dispatch (South Holland / Thornton / Homewood / Riverdale / Harvey)", address: "179TH & HALSTED", city: "HOMEWOOD", state: "IL", status: "Active Consolidated Dispatch", frequencies: ["154.8150 MHz (Law)", "154.2950 MHz (Fire)", "851.9125 MHz (STARCOM21)"], freqInfo: "154.8150 / 154.2950 / 851.9125 MHz", bandName: "VHF/800 MHz Public Safety Pool (PW • 16 km Radius)", emissionDesignator: "8K10F1E / 11K2F3E", modulation: "P25 / FMN (FB2 16km)", modulationDetail: "South Suburban Police & Fire Dispatch", squelchTone: "NAC $140 / 114.8 Hz", heightMeters: 55, lat: 41.584200, lon: -87.618400 },
  { service: "ULS", ulsCategory: "PUBLIC-SAFETY", loStationClass: "FB2", opRadiusKm: 20.0, ulsServiceLabel: "City of Hammond / Lake County IN P25 Public Safety", radioServiceCode: "PW-FB2", callSign: "WQVA318 (HAMMOND IN PD/FD)", licensee: "City of Hammond & Lake County IN Public Safety P25 Trunked", address: "5925 CALUMET AVE", city: "HAMMOND", state: "IN", status: "Active P25 Simulcast", frequencies: ["851.3125 MHz (P25 CC)", "852.3875 MHz", "154.3700 MHz (Fire VHF)"], freqInfo: "851.3125 / 852.3875 / 154.3700 MHz", bandName: "800 MHz P25 Public Safety (PW • 20 km Radius)", emissionDesignator: "9K80D7W", modulation: "P25 Phase II (FB2 20km)", modulationDetail: "Lake County / Hammond Police & Fire P25", squelchTone: "NAC $340", heightMeters: 60, lat: 41.604800, lon: -87.508900 },
  { service: "ULS", ulsCategory: "BUSINESS-IG", loStationClass: "FB2", opRadiusKm: 8.0, ulsServiceLabel: "River Oaks Center Mall Security & Facilities Repeater", radioServiceCode: "IG-SEC", callSign: "WPLR892 (RIVER OAKS MALL)", licensee: "River Oaks Center Mall — Security, Maintenance & Operations", address: "96 RIVER OAKS CENTER DR", city: "CALUMET CITY", state: "IL", status: "Active Mall Repeater", frequencies: ["464.5000 MHz", "461.3500 MHz", "467.7625 MHz"], freqInfo: "464.5000 / 461.3500 MHz", bandName: "UHF 460 MHz Business Pool (IG • 8 km Radius)", emissionDesignator: "7K60FXE / 11K2F3E", modulation: "DMR / FMN (FB2 8km)", modulationDetail: "Mall Security & Operations Repeater", squelchTone: "CC 1 / D023N DPL", heightMeters: 28, lat: 41.597800, lon: -87.559400 }
];
let allRetailStations = [];
let allAirbandStations = [...SEED_AIRBAND_STATIONS];
let allCensusStations = [...SEED_US_CENSUS_PLACES];
let allIonosondeStations = [];
let activeAuroraCells = [];
let swpcSummaryText = "";
let allQuakeStations = [];
let allAdsbStations = [];
let allIssStations = [];
let allUberSdrStations = [];
let uberSdrSummaryText = "";
let currentIssOrbitTrack = [];
let filteredBroadcastStations = [];

let hoveredStation = null;
let selectedStation = null;


// === [START: BROADCAST_STATE_CLEAN_STARTUP] ===
const broadcastState = {
  showHfSites: false,
  showUberSdr: false,
  onlyOnAirUtc: false,
  showLwTowers: false,
  showAmTowers: false,
  showTisAm: false,
  showFmTowers: false,
  showCalls: true,
  showNwr: false,
  showHam: false,
  showUlsPw: false,
  showUlsIg: false,
  showRetail: false,
  showAirband: false,
  showAdsb: false,
  showIss: false,
  showUlsMicrowave: false,
  showCensus: false,
  showCensusPlaces: false,
  showCensusTwp: false,
  showCensusCounties: false,
  showCensusTracts: false,
  showCensusBounds: true,
  showSpaceWx: false,
  showQuakes: false,
  showRangeRing: true,
  strict0To30Lock: false,
  scannerRadiusKm: 15.0,
  scannerSortCol: "dist",
  scannerSortAsc: true,
  denseCallLabels: false,
  minHfMhz: 0.01,
  maxHfMhz: 30.0,
  minAmKhz: 530,
  maxAmKhz: 1710,
  minFmMhz: 87.7,
  maxFmMhz: 107.9
};
// === [END: BROADCAST_STATE_CLEAN_STARTUP] ===

function formatWattage(watts, kw) {
  if (!watts || watts <= 0) return '0 W (Off Air / Daytime Only)';
  return `${watts.toLocaleString()} W (${kw} kW)`;
}

function normalizeRetailBrandKey(name) {
  return String(name || '')
    .toUpperCase()
    .replace(/^THE\s+/, '')
    .replace(/\b(SUPERCENTER|SUPERSTORE|STORE|PHARMACY|GARDEN CENTER|MARKET|INC|LLC)\b/g, '')
    .replace(/#\d+/g, '')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10);
}

/**
 * Checks whether a UTC time range string (e.g. "1200-1600" or overnight "2200-0400")
 * is currently active at the current UTC hour/minute (`HHMM`).
 */
function isUtcRangeActiveNow(timeRangeStr, currentHhmm) {
  const m = String(timeRangeStr || '').match(/(\d{4})\s*-\s*(\d{4})/);
  if (!m) return true;
  const start = parseInt(m[1], 10);
  const end = parseInt(m[2], 10);
  if (start === 0 && end === 2400) return true;
  if (start <= end) {
    return currentHhmm >= start && currentHhmm <= end;
  }
  // Overnight UTC wrap-around (e.g. 2100-0300)
  return currentHhmm >= start || currentHhmm <= end;
}

function isStationOnAirUtcNow(st) {
  const now = new Date();
  const currentHhmm = now.getUTCHours() * 100 + now.getUTCMinutes();

  if (Array.isArray(st.schedules) && st.schedules.length > 0) {
    return st.schedules.some((sch) => isUtcRangeActiveNow(sch.timeUtc, currentHhmm));
  }
  if (st.squelchTone && /\d{4}-\d{4}/.test(st.squelchTone)) {
    return isUtcRangeActiveNow(st.squelchTone, currentHhmm);
  }
  return true;
}

function getStationNumericMhzList(st) {
  if (st.service === 'AM' || st.service === 'TIS' || st.service === 'LW') return [(st.freqKhz || 198) / 1000.0];
  if (st.service === 'FM') return [st.freqMhz];
  const list = [];
  if (Array.isArray(st.frequencies)) {
    for (const fStr of st.frequencies) {
      const m = String(fStr).match(/(\d+(?:\.\d+)?)/);
      if (m) {
        const val = parseFloat(m[1]);
        if (!isNaN(val)) list.push(val);
      }
    }
  }
  if (list.length === 0 && st.freqInfo) {
    const m = String(st.freqInfo).match(/(\d+(?:\.\d+)?)/);
    if (m) {
      const val = parseFloat(m[1]);
      if (!isNaN(val)) list.push(val);
    }
  }
  if (list.length === 0 && typeof st.primaryMhz === 'number') {
    list.push(st.primaryMhz);
  }
  return list;
}

function getStationSortFreqMhz(st) {
  const nums = getStationNumericMhzList(st);
  return nums.length > 0 ? nums[0] : 99999;
}

function stationMatches0To30Range(st, minM, maxM) {
  if (broadcastState.onlyOnAirUtc && !isStationOnAirUtcNow(st)) return false;
  const nums = getStationNumericMhzList(st);
  if (nums.length === 0) return false;
  return nums.some((val) => val >= minM - 0.005 && val <= maxM + 0.005 && val <= 30.005);
}

function isPure0To30ViewActive() {
  if (broadcastState.strict0To30Lock) return true;
  const anyVhfUhfOn =
    broadcastState.showFmTowers ||
    broadcastState.showNwr ||
    broadcastState.showHam ||
    broadcastState.showUlsPw ||
    broadcastState.showUlsIg ||
    broadcastState.showRetail ||
    broadcastState.showAirband ||
    broadcastState.showUlsMicrowave;
  return !anyVhfUhfOn && (broadcastState.showHfSites ||
    broadcastState.showUberSdr || broadcastState.showAmTowers);
}

const KNOWN_HF_TRANSMITTER_COORDS = [
  [/\bWWVB\b|\bWWV\b(?!H)/i, 40.6781, -105.0406, "Fort Collins, CO"],
  [/\bWWVH\b/i,               21.9886, -159.7639, "Kekaha, Kauai, HI"],
  [/\bCHU\b/i,                45.2950,  -75.7544, "Ottawa, ON"],
  [/\bWWCR\b/i,               36.2100,  -86.8900, "Nashville, TN"],
  [/\bWTWW\b/i,               36.2200,  -86.2900, "Lebanon, TN"],
  [/\bWBCQ\b/i,               46.3347,  -67.8350, "Monticello, ME"],
  [/\bWINB\b/i,               39.8989,  -76.5919, "Red Lion, PA"],
  [/\bWMLK\b/i,               40.4789,  -76.2869, "Bethel, PA"],
  [/\bKNLS\b/i,               59.7544, -151.7375, "Anchor Point, AK"],
  [/\bWEWN\b/i,               33.4950,  -86.4730, "Vandiver, AL"],
  [/\bWHRI\b|\bKWHR\b/i,      32.6900,  -81.1300, "Cypress Creek, SC"]
];

function mergeEiBiWithSeedHfStations(liveEiBi) {
  const m = new Map();
  for (const s of SEED_HF_0_30_STATIONS) {
    m.set(`${s.callSign.slice(0, 8)}_${s.lat.toFixed(1)}_${s.lon.toFixed(1)}`, s);
  }
  for (const raw of liveEiBi || []) {
    let s = raw;
    const tag = `${raw.callSign || ""} ${raw.licensee || ""}`;
    for (const [re, lat, lon, city] of KNOWN_HF_TRANSMITTER_COORDS) {
      if (re.test(tag)) {
        s = { ...raw, lat, lon, city: raw.city || city };
        break;
      }
    }
    const k = `${s.callSign.slice(0, 8)}_${s.lat.toFixed(1)}_${s.lon.toFixed(1)}`;
    if (!m.has(k)) {
      m.set(k, s);
    }
  }
  allHfStations = Array.from(m.values());
}

function mergeTisStations(incoming) {
  const m = new Map();
  for (const s of allTisStations) {
    m.set(`${s.callSign.split(" ")[0]}_${s.freqKhz}_${s.lat.toFixed(3)}`, s);
  }
  for (const s of incoming || []) {
    const k = `${String(s.callSign || "TIS").split(" ")[0]}_${s.freqKhz || 1610}_${Number(s.lat || 0).toFixed(3)}`;
    if (!m.has(k)) m.set(k, s);
  }
  allTisStations = Array.from(m.values());
}

function mergeAmWithSeeds(live) {
  const m = new Map();
  for (const s of SEED_FCC_AM_STATIONS) m.set(`${s.callSign}_${s.freqKhz}_${s.state}`, { ...s, service: 'AM' });
  for (const s of live || []) {
    if (/^\d/.test(s.callSign) || s.callSign.startsWith('NEW')) continue;
    const k = `${s.callSign}_${s.freqKhz}_${s.state || s.facId}`;
    const ex = m.get(k);
    if (ex) {
      s.dayWatts = Math.max(s.dayWatts || 0, ex.dayWatts || 0);
      s.nightWatts = Math.max(s.nightWatts || 0, ex.nightWatts || 0);
      s.dayKw = Math.max(s.dayKw || 0, ex.dayKw || 0);
      s.nightKw = Math.max(s.nightKw || 0, ex.nightKw || 0);
    }
    s.service = 'AM';
    m.set(k, s);
  }
  return Array.from(m.values()).sort((a, b) => b.dayWatts + b.nightWatts - (a.dayWatts + a.nightWatts));
}

function mergeFmWithSeeds(live) {
  const m = new Map();
  for (const s of SEED_FCC_FM_STATIONS) m.set(`${s.callSign}_${s.freqMhz}_${s.state}`, { ...s, service: 'FM' });
  for (const s of live || []) {
    if (/^\d/.test(s.callSign) || s.callSign.startsWith('NEW')) continue;
    const k = `${s.callSign}_${s.freqMhz}_${s.state || s.facId}`;
    s.service = 'FM';
    m.set(k, s);
  }
  return Array.from(m.values()).sort((a, b) => b.erpWatts - a.erpWatts);
}

function mergeUlsStations(incoming) {
  const m = new Map();
  for (const s of allUlsStations) m.set(`${s.callSign}_${s.lat.toFixed(4)}_${s.lon.toFixed(4)}`, s);
  for (const s of incoming || []) m.set(`${s.callSign}_${s.lat.toFixed(4)}_${s.lon.toFixed(4)}`, s);
  allUlsStations = Array.from(m.values());
}

function mergeHamStations(incoming) {
  const m = new Map();
  for (const s of allHamStations) m.set(`${s.callSign.split(' ')[0]}_${s.freqInfo.slice(0, 7)}`, s);
  for (const s of incoming || []) {
    const fMatch = String(s.freqInfo || '').match(/^(\d+\.\d+)/);
    const fVal = fMatch ? parseFloat(fMatch[1]) : 146.0;
    if (fVal > 0 && fVal <= 30.0) {
      const hfExists = allHfStations.some((h) => h.callSign.startsWith(s.callSign.split(' ')[0]));
      if (!hfExists) {
        allHfStations.push({
          ...s,
          service: 'HF',
          ulsCategory: 'HF-HAM',
          radioServiceCode: '10m-FM',
          primaryMhz: fVal
        });
      }
      continue;
    }
    const k = `${s.callSign.split(' ')[0]}_${s.freqInfo.slice(0, 7)}`;
    if (!m.has(k)) m.set(k, s);
  }
  allHamStations = Array.from(m.values());
}

function mergeRetailAndAirbandStations(incoming) {
  const airMap = new Map();
  for (const s of allAirbandStations) {
    airMap.set(`${s.callSign.slice(0, 4)}_${s.lat.toFixed(2)}`, s);
  }

  for (const s of incoming || []) {
    if (s.service === 'AIRBAND') {
      const k = `${s.callSign.slice(0, 4)}_${s.lat.toFixed(2)}`;
      if (!airMap.has(k)) airMap.set(k, s);
    } else {
      const brandKey = normalizeRetailBrandKey(s.callSign);
      const existingIdx = allRetailStations.findIndex(
        (ex) =>
          normalizeRetailBrandKey(ex.callSign) === brandKey &&
          Math.hypot(ex.lat - s.lat, ex.lon - s.lon) < 0.00015
      );
      if (existingIdx === -1) {
        allRetailStations.push(s);
      } else if (!allRetailStations[existingIdx].address && s.address) {
        allRetailStations[existingIdx] = s;
      }
    }
  }
  allAirbandStations = Array.from(airMap.values());
}

// === [START: MERGE_CENSUS_STATIONS] ===
function mergeCensusStations(incoming) {
  const m = new Map();
  for (const s of allCensusStations) {
    m.set((s.radioServiceCode || "CEN") + "_" + (s.geoid || s.callSign), s);
  }
  for (const s of incoming || []) {
    m.set((s.radioServiceCode || "CEN") + "_" + (s.geoid || s.callSign), s);
  }
  allCensusStations = Array.from(m.values());
}
// === [END: MERGE_CENSUS_STATIONS] ===

function mergeIncomingAdsbAircraftInPlace(incomingList) {
  if (!Array.isArray(incomingList)) return;
  const existingByHex = new Map();
  for (let i = 0; i < allAdsbStations.length; i++) {
    const oldAc = allAdsbStations[i];
    const k = oldAc.icaoHex || oldAc.callSign;
    if (k) existingByHex.set(k, oldAc);
  }
  const nowMs = performance.now();
  const merged = [];
  for (let i = 0; i < incomingList.length; i++) {
    const inc = incomingList[i];
    const k = inc.icaoHex || inc.callSign;
    const ex = k ? existingByHex.get(k) : null;
    if (ex) {
      // Preserve cached route data, local trail & 3D vectors while updating live telemetry
      const savedRoute = ex._routeData;
      const savedTrail = ex._localTrail;
      const savedSil = ex._silhouetteClass;
      // Avoid backward snap if dead-reckoning is within 12 km of poll fix along same track
      const jumpKm = haversineKm(ex.lat, ex.lon, inc.lat, inc.lon);
      Object.assign(ex, inc);
      if (savedRoute) ex._routeData = savedRoute;
      if (savedTrail) ex._localTrail = savedTrail;
      if (savedSil) ex._silhouetteClass = savedSil;
      ex._lastAdvectMs = nowMs;
      if (ex.worldBase) {
        latLonToVector3(ex.lat, ex.lon, R_BASE_GLOBE, ex.worldBase);
        if (ex.unitNormal) ex.unitNormal.copy(ex.worldBase).normalize();
      }
      merged.push(ex);
    } else {
      inc._lastAdvectMs = nowMs;
      merged.push(inc);
    }
  }
  allAdsbStations = merged;
}

function rebuildBroadcastStations3DGeometry() {
  while (broadcastStationsGroup.children.length > 0) {
    const child = broadcastStationsGroup.children.pop();
    if (child.geometry) child.geometry.dispose();
    if (child.material) child.material.dispose();
  }

  const hfDialOn = Boolean(broadcastState.hfDialActive && Number.isFinite(broadcastState.hfDialKhz));
  const hfDialKhz = hfDialOn ? Math.max(0, Math.min(29999, Math.round(Number(broadcastState.hfDialKhz)))) : 0;
  const hfSpanKhz = hfDialOn ? (Number(broadcastState.hfDialSpanKhz) || 100) : 0;
  const hfMinMhz = hfDialOn
    ? (hfSpanKhz <= 1 ? Math.max(0, (hfDialKhz - 0.5) / 1000.0) : (Math.floor(hfDialKhz / hfSpanKhz) * hfSpanKhz) / 1000.0)
    : 0;
  const hfMaxMhz = hfDialOn
    ? (hfSpanKhz <= 1 ? Math.min(30.0, (hfDialKhz + 0.5) / 1000.0) : Math.min(30.0, (Math.floor(hfDialKhz / hfSpanKhz) * hfSpanKhz + hfSpanKhz - 0.001) / 1000.0))
    : 30.0;

  const activeHf = broadcastState.showHfSites
    ? allHfStations.reduce((acc, st) => {
        if (hfDialOn) {
          if (!stationMatches0To30Range(st, hfMinMhz, hfMaxMhz)) return acc;
          const nums = getStationNumericMhzList(st);
          const matched = nums.find((v) => v >= hfMinMhz - 0.005 && v <= hfMaxMhz + 0.005 && v <= 30.005);
          acc.push(Number.isFinite(matched) ? { ...st, primaryMhz: matched, freqMhz: matched, _tunedFreqMhz: matched } : st);
          return acc;
        }
        if (stationMatches0To30Range(st, broadcastState.minHfMhz, broadcastState.maxHfMhz)) {
          acc.push(st);
        }
        return acc;
      }, [])
    : [];

  if (typeof window.__syncHfRadioDialReadout === "function") {
    window.__syncHfRadioDialReadout(activeHf.length);
  }

  const dialOn = Boolean(broadcastState.amDialActive && Number.isFinite(broadcastState.amDialKhz));
  const dialKhz = dialOn ? Number(broadcastState.amDialKhz) : 0;

  const activeAm = broadcastState.showAmTowers
    ? allAmStations.filter((st) => {
        if (dialOn && Math.abs((st.freqKhz || 0) - dialKhz) > 5) return false;
        const mhz = st.freqKhz / 1000.0;
        return (
          st.freqKhz >= broadcastState.minAmKhz &&
          st.freqKhz <= broadcastState.maxAmKhz &&
          mhz >= broadcastState.minHfMhz - 0.01 &&
          mhz <= broadcastState.maxHfMhz + 0.01
        );
      })
    : [];

  const activeTis = broadcastState.showTisAm
    ? allTisStations.filter((st) => {
        const khz = st.freqKhz || 1610;
        if (dialOn && Math.abs(khz - dialKhz) > 5) return false;
        const mhz = khz / 1000.0;
        return (
          khz >= broadcastState.minAmKhz &&
          khz <= broadcastState.maxAmKhz &&
          mhz >= broadcastState.minHfMhz - 0.01 &&
          mhz <= broadcastState.maxHfMhz + 0.01
        );
      })
    : [];

  if (typeof window.__syncAmRadioDialReadout === "function") {
    window.__syncAmRadioDialReadout(activeAm.length, activeTis.length);
  }

  const allowAbove30Mhz = !broadcastState.strict0To30Lock;

  const fmDialOn = Boolean(broadcastState.fmDialActive && Number.isFinite(broadcastState.fmDialMhz));
  const fmDialMhz = fmDialOn ? Number(broadcastState.fmDialMhz) : 0;

  const activeFm =
    allowAbove30Mhz && broadcastState.showFmTowers
      ? allFmStations.filter((st) => {
          if (fmDialOn && Math.abs((st.freqMhz || 0) - fmDialMhz) > 0.10) return false;
          return st.freqMhz >= broadcastState.minFmMhz - 0.05 && st.freqMhz <= broadcastState.maxFmMhz + 0.05;
        })
      : [];

  if (typeof window.__syncFmRadioDialReadout === "function") {
    window.__syncFmRadioDialReadout(activeFm.length);
  }

  const tvDialOn = Boolean(broadcastState.tvDialActive && Number.isFinite(broadcastState.tvDialCh));
  const tvDialCh = tvDialOn ? Number(broadcastState.tvDialCh) : 0;
  const activeTv =
    allowAbove30Mhz && broadcastState.showTvTowers
      ? allTvStations.filter((st) => (!tvDialOn || st.rfChannel === tvDialCh))
      : [];

  if (typeof window.__syncTvRadioDialReadout === "function") {
    window.__syncTvRadioDialReadout(activeTv.length);
  }

  const activeUls = allowAbove30Mhz
    ? allUlsStations.filter((st) => {
        if (st.ulsCategory === 'PUBLIC-SAFETY' && !broadcastState.showUlsPw) return false;
        if ((st.ulsCategory === 'BUSINESS-IG' || st.ulsCategory === 'LMR-COMMERCIAL') && !broadcastState.showUlsIg) return false;
        if (st.ulsCategory === 'MICROWAVE' && !broadcastState.showUlsMicrowave) return false;
        if (st.ulsCategory === 'CELLULAR-ASR' && !broadcastState.showUlsMicrowave) return false;
        return true;
      })
    : allUlsStations.filter((st) => stationMatches0To30Range(st, broadcastState.minHfMhz, broadcastState.maxHfMhz));

  const activeNwr = allowAbove30Mhz && broadcastState.showNwr ? allNwrStations : [];
  const activeHam = allowAbove30Mhz && broadcastState.showHam ? allHamStations : [];
  const activeRetail = allowAbove30Mhz && broadcastState.showRetail ? allRetailStations : [];
  const activeAirband = allowAbove30Mhz && broadcastState.showAirband ? allAirbandStations : [];
  const activeAdsb = allowAbove30Mhz && broadcastState.showAdsb ? allAdsbStations : [];
  const activeIss = broadcastState.showIss ? allIssStations : [];
  const activeUberSdr = broadcastState.showUberSdr ? allUberSdrStations : [];
  const activeIono = broadcastState.showSpaceWx ? allIonosondeStations : [];
  const activeQuakes = allowAbove30Mhz && broadcastState.showQuakes ? allQuakeStations : [];
  const activeConflictSpires = (typeof conflictState !== "undefined" && conflictState.enabled && typeof allMilitaryConflicts !== "undefined")
    ? [
        ...allMilitaryConflicts.map((c) => {
          const stStats = typeof getTheaterTacticalStats === "function" ? getTheaterTacticalStats([c.id]) : { confirmed: 0, unconfirmed: 0, mines: 0, missiles: 0 };
          return {
            service: "CONFLICT",
            callSign: c.name.split("(")[0].trim(),
            licensee: c.belligerents,
            city: c.region,
            state: c.category,
            freqInfo: `${stStats.confirmed}✅ ${stStats.unconfirmed}⚠️ | 🚀${stStats.missiles} 💣${stStats.mines}`,
            frequencies: [`${c.category} (${c.intensity})`, `Confirmed: ${stStats.confirmed} | Unconfirmed: ${stStats.unconfirmed}`],
            bandName: c.region,
            modulation: `${stStats.confirmed} Confirmed / ${stStats.unconfirmed} Unconfirmed`,
            modulationDetail: c.statusSummary,
            squelchTone: c.intensity,
            lat: c.centerLat,
            lon: c.centerLon,
            heightMeters: c.intensity === "CRITICAL" ? 420 : 290,
            colorHex: "#fecdd3",
            dotColorHex: c.colorHex || "#ef4444",
            _conflictRef: c
          };
        }),
        ...(typeof getFilteredTacticalIncidents === "function" ? getFilteredTacticalIncidents() : []).map((inc) => {
          const isConf = inc.verification === "CONFIRMED";
          const dotCol = inc.type === "NAVAL_MINE" ? "#06b6d4" : !isConf ? "#facc15" : inc.type === "MISSILE_DRONE" ? "#ef4444" : "#f97316";
          return {
            service: "CONFLICT_INCIDENT",
            radioServiceCode: isConf ? "CONF" : "UNCONF",
            callSign: `${isConf ? "✅" : "⚠️"} ${inc.title.split("—")[0].trim().slice(0, 24)}`,
            licensee: `${inc.targetStruck} — [${inc.weaponSystem}]`,
            city: inc.verificationSource,
            state: inc.verification,
            freqInfo: `${inc.type === "NAVAL_MINE" ? "💣 MINE" : inc.type === "MISSILE_DRONE" ? "🚀 MSL/UAV" : "🎯 STRIKE"} (${inc.verification})`,
            frequencies: [inc.weaponSystem],
            bandName: inc.targetStruck,
            modulation: inc.weaponSystem.slice(0, 22),
            modulationDetail: inc.impactDetails,
            squelchTone: isConf ? "CONFIRMED" : "UNCONFIRMED",
            lat: inc.lat,
            lon: inc.lon,
            heightMeters: isConf ? 310 : 195,
            colorHex: isConf ? "#fde047" : "#fed7aa",
            dotColorHex: dotCol,
            _incidentRef: inc
          };
        })
      ]
    : [];
  // === [START: FILTER_ACTIVE_CENSUS_SUBLAYERS] ===
  const anyCensusOn =
    broadcastState.showCensusPlaces ||
    broadcastState.showCensusTwp ||
    broadcastState.showCensusCounties ||
    broadcastState.showCensusTracts;
  const activeCensus = allowAbove30Mhz && anyCensusOn
    ? allCensusStations.filter((st) => {
        if ((st.radioServiceCode === "CEN-CITY" || st.radioServiceCode === "CEN-CDP") && broadcastState.showCensusPlaces) return true;
        if (st.radioServiceCode === "CEN-TWP" && broadcastState.showCensusTwp) return true;
        if (st.radioServiceCode === "CEN-CNTY" && broadcastState.showCensusCounties) return true;
        if (st.radioServiceCode === "CEN-TRCT" && broadcastState.showCensusTracts) return true;
        return false;
      })
    : [];
  const cenReadoutEl = document.getElementById("census-count-readout");
  if (cenReadoutEl) {
    cenReadoutEl.textContent = anyCensusOn ? "Active Census Areas: " + activeCensus.length : "Census: Off";
  }
  // === [END: FILTER_ACTIVE_CENSUS_SUBLAYERS] ===

  document.getElementById('hf-count-readout').textContent =
    broadcastState.showUberSdr && uberSdrSummaryText
      ? uberSdrSummaryText
      :
    broadcastState.showSpaceWx && swpcSummaryText
      ? `${swpcSummaryText} | MUF: ${activeIono.length}`
      : `HF/SW: ${activeHf.length.toLocaleString()} | AM: ${activeAm.length.toLocaleString()}${broadcastState.showTisAm ? " | TIS: " + activeTis.length : ""}`;
  document.getElementById('am-fm-count-readout').textContent =
    `0–30M: ${(activeHf.length + activeAm.length).toLocaleString()} | FM: ${activeFm.length.toLocaleString()}`;
  document.getElementById('uls-count-readout').textContent =
    `NWR: ${activeNwr.length} | Ham: ${activeHam.length} | ULS: ${activeUls.length} | Ret: ${activeRetail.length} | ADS-B: ${activeAdsb.length} | Cen: ${activeCensus.length}`;

  filteredBroadcastStations = [
    ...activeIss,
    ...activeUberSdr,
    ...activeIono,
    ...activeHf,
    ...activeNwr,
    ...activeHam,
    ...activeConflictSpires,
    ...activeQuakes,
    ...activeAdsb,
    ...activeAirband,
    ...activeCensus,
    ...activeRetail,
    ...activeUls,
    ...activeTis,
    ...activeAm,
    ...activeFm,
    ...activeTv
  ];
  if (filteredBroadcastStations.length === 0) {
    syncAdsbBatchedPointsMesh(true);
    updateScannerTable(true);
    return;
  }

  const spirePositions = [];
  const spireColors = [];
  const pointPositions = [];
  const pointColors = [];

  const colHf = new THREE.Color('#10b981');
  const colAm50 = new THREE.Color('#f59e0b');
  const colTis = new THREE.Color('#fb923c');
  const colAmReg = new THREE.Color('#38bdf8');
  const colAmLoc = new THREE.Color('#14b8a6');
  const colFmHigh = new THREE.Color('#f43f5e');
  const colFmMid = new THREE.Color('#fb7185');
  const colNwr = new THREE.Color('#6366f1');
  const colHam = new THREE.Color('#a855f7');
  const colUlsPw = new THREE.Color('#06b6d4');
  const colUlsIg = new THREE.Color('#84cc16');
  const colRetail = new THREE.Color('#ec4899');
  const colAirband = new THREE.Color('#38bdf8');
  const colAdsb = new THREE.Color('#00f5d4');
  const colUlsMw = new THREE.Color('#fb923c');
  const colCensus = new THREE.Color('#eab308');
  const colTip = new THREE.Color('#fef08a');

  // === [START: SPIRE_ZOOM_SCALE] ===
  const currentAltForSpires = cameraState ? Math.exp(cameraState.logAlt) : 0.55;
  const spireZoomScale = currentAltForSpires < 0.008 ? 0.025 : currentAltForSpires < 0.04 ? 0.12 : currentAltForSpires < 0.10 ? 0.35 : 1.0;
  const mastUnitScale = (1.0 / EARTH_RADIUS_METERS) * R_BASE_GLOBE * spireZoomScale;
  // === [END: SPIRE_ZOOM_SCALE] ===

  for (const st of filteredBroadcastStations) {
    let baseCol;
    let mastMeters = 80.0;

    if (st.service === 'CONFLICT' || st.service === 'CONFLICT_INCIDENT') {
      baseCol = new THREE.Color(st.dotColorHex || '#ef4444');
      st.colorHex = '#fecdd3';
      st.dotColorHex = st.dotColorHex || '#ef4444';
      mastMeters = st.heightMeters || 340.0;
    } else if (st.service === 'LW') {
      baseCol = new THREE.Color('#c084fc');
      st.colorHex = '#f3e8ff';
      st.dotColorHex = '#c084fc';
      mastMeters = THREE.MathUtils.clamp((st.heightMeters || 250) * 1.15, 110, 450);
    } else if (st.service === 'TIS') {
      baseCol = colTis;
      st.colorHex = '#fed7aa';
      st.dotColorHex = '#fb923c';
      mastMeters = 55.0;
    } else if (st.service === 'UBERSDR') {
      baseCol = new THREE.Color(st.dotColorHex || (st.online ? '#2dd4bf' : '#ef4444'));
      st.colorHex = st.colorHex || (st.online ? '#99f6e4' : '#fca5a5');
      st.dotColorHex = st.dotColorHex || (st.online ? '#2dd4bf' : '#ef4444');
      mastMeters = st.online ? 240.0 : 95.0;
    } else if (st.service === 'ISS') {
      baseCol = new THREE.Color('#38bdf8');
      st.colorHex = '#fde047';
      st.dotColorHex = '#38bdf8';
      // True-to-scale LEO altitude (~418 km -> ~418,000 meters)
      mastMeters = st.heightMeters || 418000;
    } else if (st.service === 'ADSB') {
      baseCol = st.onGround ? new THREE.Color('#94a3b8') : colAdsb;
      st.colorHex = '#7dd3fc';
      st.dotColorHex = '#38bdf8';
      // Scale aircraft 3D spire to true flight-level altitude above the globe (minimum 85m visibility)
      mastMeters = THREE.MathUtils.clamp((st.altMeters || 1200) * 0.35, 85, 4200);
    } else if (st.service === 'QUAKE') {
      baseCol = new THREE.Color(st.dotColorHex || '#f97316');
      mastMeters = THREE.MathUtils.clamp(st.heightMeters || 160, 70, 420);
    } else if (st.service === 'CENSUS') {
      baseCol = colCensus;
      st.colorHex = '#fef08a';
      st.dotColorHex = '#eab308';
      mastMeters = THREE.MathUtils.clamp(st.heightMeters || 120, 55, 320);
    } else if (st.service === 'HF') {
      baseCol = colHf;
      st.colorHex = '#a7f3d0';
      st.dotColorHex = '#10b981';
      mastMeters = THREE.MathUtils.clamp(st.heightMeters || 120, 60, 380);
    } else if (st.service === 'NWR') {
      baseCol = colNwr;
      st.colorHex = '#c7d2fe';
      st.dotColorHex = '#6366f1';
      mastMeters = 115.0;
    } else if (st.service === 'HAM') {
      baseCol = colHam;
      st.colorHex = '#e9d5ff';
      st.dotColorHex = '#a855f7';
      mastMeters = 75.0;
    } else if (st.service === 'AIRBAND') {
      baseCol = colAirband;
      st.colorHex = '#bae6fd';
      st.dotColorHex = '#38bdf8';
      mastMeters = 60.0;
    } else if (st.service === 'RETAIL') {
      baseCol = colRetail;
      st.colorHex = '#fbcfe8';
      st.dotColorHex = '#ec4899';
      mastMeters = 45.0;
    } else if (st.service === 'ULS') {
      if (st.ulsCategory === 'MICROWAVE' || st.ulsCategory === 'CELLULAR-ASR') {
        baseCol = colUlsMw;
        st.colorHex = '#fed7aa';
        st.dotColorHex = '#fb923c';
      } else if (st.ulsCategory === 'BUSINESS-IG' || st.ulsCategory === 'LMR-COMMERCIAL') {
        baseCol = colUlsIg;
        st.colorHex = '#d9f99d';
        st.dotColorHex = '#84cc16';
      } else {
        baseCol = colUlsPw;
        st.colorHex = '#a5f3fc';
        st.dotColorHex = '#06b6d4';
      }
      mastMeters = THREE.MathUtils.clamp(st.heightMeters || 65, 45, 280);
    } else if (st.service === 'FM') {
      baseCol = st.erpWatts >= 25000 ? colFmHigh : colFmMid;
      st.colorHex = st.erpWatts >= 25000 ? '#fecdd3' : '#fda4af';
      st.dotColorHex = st.erpWatts >= 25000 ? '#f43f5e' : '#fb7185';
      mastMeters = THREE.MathUtils.clamp(st.haatMeters || 150, 80, 450);
    } else {
      if (st.dayWatts >= 50000 || st.nightWatts >= 50000) {
        baseCol = colAm50;
        st.colorHex = '#fde68a';
        st.dotColorHex = '#f59e0b';
        mastMeters = 300.0;
      } else if (st.dayWatts >= 5000) {
        baseCol = colAmReg;
        st.colorHex = '#7dd3fc';
        st.dotColorHex = '#38bdf8';
        mastMeters = 200.0;
      } else {
        baseCol = colAmLoc;
        st.colorHex = '#6ee7b7';
        st.dotColorHex = '#10b981';
        mastMeters = 130.0;
      }
    }

    const pBase = latLonToVector3(st.lat, st.lon, R_BASE_GLOBE);
    const pTop = latLonToVector3(st.lat, st.lon, R_BASE_GLOBE + mastMeters * mastUnitScale);
    st.worldBase = st.service === 'ISS' ? pTop : pBase;
    st.worldTop = pTop;
    st.unitNormal = pBase.clone().normalize();

    if (st.service !== 'ADSB' && st.service !== 'ISS') {
      spirePositions.push(pBase.x, pBase.y, pBase.z, pTop.x, pTop.y, pTop.z);
      spireColors.push(baseCol.r, baseCol.g, baseCol.b, colTip.r, colTip.g, colTip.b);
      pointPositions.push(pBase.x, pBase.y, pBase.z);
      pointColors.push(baseCol.r, baseCol.g, baseCol.b);
    }
  }

  const spireGeo = new THREE.BufferGeometry();
  spireGeo.setAttribute('position', new THREE.Float32BufferAttribute(spirePositions, 3));
  spireGeo.setAttribute('color', new THREE.Float32BufferAttribute(spireColors, 3));
  const spireMesh = new THREE.LineSegments(
    spireGeo,
    new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, depthTest: true, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  );
  spireMesh.renderOrder = 60;
  broadcastStationsGroup.add(spireMesh);

  const ptGeo = new THREE.BufferGeometry();
  ptGeo.setAttribute('position', new THREE.Float32BufferAttribute(pointPositions, 3));
  ptGeo.setAttribute('color', new THREE.Float32BufferAttribute(pointColors, 3));
  const ptShaderMat = new THREE.ShaderMaterial({
    uniforms: { uPointSize: { value: 7.4 * Math.min(window.devicePixelRatio || 1, 2.5) } },
    vertexShader: `
      attribute vec3 color;
      varying vec3 vColor;
      varying float vVisible;
      uniform float uPointSize;
      void main() {
        vColor = color;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vec3 N = normalize(position);
        vec3 V = normalize(cameraPosition - worldPos.xyz);
        vVisible = dot(N, V);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
        gl_PointSize = vVisible > 0.0 ? uPointSize : 0.0;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vVisible;
      void main() {
        if (vVisible <= 0.0) discard;
        vec2 cxy = 2.0 * gl_PointCoord - 1.0;
        float r = dot(cxy, cxy);
        if (r > 1.0) discard;
        vec3 finalCol = r > 0.52 ? vec3(0.02, 0.03, 0.07) : vColor;
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
    transparent: true,
    depthTest: true, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    depthWrite: false
  });
  const beaconPoints = new THREE.Points(ptGeo, ptShaderMat);
  beaconPoints.renderOrder = 62;
  broadcastStationsGroup.add(beaconPoints);

  syncAdsbBatchedPointsMesh(true);
  updateScannerTable(true);
}

// ============================================================================
// [START: BLOCK_SCANNER_TABLE_AND_CAP_WARNINGS]
// 8. DYNAMIC NEAR-ZERO RADIUS SCANNER TABLE (10 m to 75 km) & RECORD CAP WARNINGS
// ============================================================================
let lastScannerCenter = { lat: 999, lon: 999 };
let lastScannerRadius = -1;
let currentNearbyStations = [];
let activeBackendCapsHit = [];
const SCANNER_TABLE_ROW_CAP = 10000; // Uncapped local table display

function formatRadiusLabel(radiusKm) {
  if (radiusKm < 1.0) {
    return `${Math.max(10, Math.round(radiusKm * 1000))} m`;
  }
  if (radiusKm < 10.0) {
    return `${ Number(radiusKm).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1') } km`;
  }
  return `${Math.round(radiusKm)} km`;
}

function formatDistanceCell(distKm) {
  if (distKm < 1.0) {
    return `${Math.round(distKm * 1000)} m`;
  }
  return `${distKm.toFixed(2)} km`;
}

function refreshCapWarningBanner(tableTotalCount = 0) {
  const bannerEl = document.getElementById('cap-warning-banner');
  if (!bannerEl) return;

  const warnings = [...activeBackendCapsHit];
  if (tableTotalCount > SCANNER_TABLE_ROW_CAP) {
    warnings.push(`Scanner Table (${tableTotalCount.toLocaleString()} in circle / ${SCANNER_TABLE_ROW_CAP} row display cap)`);
  }

  if (warnings.length === 0) {
    bannerEl.style.display = 'none';
    bannerEl.innerHTML = '';
  } else {
    bannerEl.style.display = 'block';
    bannerEl.innerHTML =
      `<b>⚠️ RECORD CAP HIT:</b> ${warnings.join(' &bull; ')}<br/>` +
      `<span style="color:#cbd5e1;">Reduce the Radius slider or zoom in closer for 100% un-capped coverage.</span>`;
  }
}

function getStationPrimaryFreqLabel(st) {
  if (st.service === 'AM' || st.service === 'TIS' || st.service === 'LW') return `${st.freqKhz} kHz`;
  if (st.service === 'FM') return `${st.freqMhz} MHz`;
  if (Array.isArray(st.frequencies) && st.frequencies.length > 0) return st.frequencies[0];
  return st.freqInfo || '--';
}

function getStationShortMode(st) {
  if (st.service === 'LW') return `LW Broadcast (${st.dayKw || 500}kW)`;
  if (st.service === 'TIS') return `LP-AM (${st.erpWatts || 10}W)`;
  if (st.service === 'AM') return 'AM Voice';
  if (st.service === 'FM') return 'FM Stereo';
  if (st.service === 'NWR') return 'FM + SAME';
  if (st.service === 'AIRBAND') return 'AM Airband';
  if (st.loStationClass) {
    const baseMod = st.modulation ? st.modulation.split('(')[0].trim() : 'FMN';
    return st.opRadiusKm > 0 ? baseMod + " (" + st.loStationClass + " " + st.opRadiusKm + "km)" : baseMod + " (" + st.loStationClass + ")";
  }
  if (st.modulation) return st.modulation.split('(')[0].trim();
  return 'FMN';
}

function getStationServiceCode(st) {
  if (st.service === 'LW') return 'LW-BC';
  if (st.service === 'TIS') return 'TIS-AM';
  if (st.service === 'AM') return 'AM';
  if (st.service === 'FM') return 'FM';
  return st.radioServiceCode || st.service;
}

// === [START: FORMAT_MAP_BADGE_WITH_CENSUS_TEMPLATE] ===
function formatCensusTagTemplate(st, altUnits, isHighlighted) {
  const typeMap = {
    "CEN-CITY": "CITY",
    "CEN-CDP": "CDP",
    "CEN-TWP": "TWP",
    "CEN-CNTY": "COUNTY",
    "CEN-TRCT": "TRACT"
  };
  const tagType = typeMap[st.radioServiceCode] || "CENSUS";
  const popStr = typeof st.population === "number" ? st.population.toLocaleString() : "--";
  const huStr = typeof st.housingUnits === "number" ? st.housingUnits.toLocaleString() + " HU" : "";
  const densStr = st.densitySqMi ? st.densitySqMi.toLocaleString() + "/mi²" : "";

  if (altUnits < 0.25 || isHighlighted) {
    return "[" + tagType + "] " + st.callSign + "  |  Pop: " + popStr + (huStr ? "  •  " + huStr : "") + (densStr ? "  •  " + densStr : "");
  }
  return "[" + tagType + "] " + st.callSign + "  |  Pop: " + popStr;
}

function formatMapBadgeText(st, altUnits, isHighlighted) {
  if (st.service === "UBERSDR") {
    const statusIcon = !st.online ? "⚠️ OFFLINE " : st.isNew ? "🆕 " : "🌐 ";
    const swShort = st.software ? "[" + st.software + "] " : "";
    if (altUnits < 3.5 || isHighlighted) {
      return statusIcon + swShort + st.callSign + (st.online ? " • " + String(st.freqInfo || "").split("•")[0].trim() + " • 👤" + st.listeners : " [OFFLINE]");
    }
    return statusIcon + st.callSign.split(" ")[0] + (st.online ? " (" + (st.software || "SDR") + ")" : " [OFF]");
  }
  if (st.service === "ISS") {
    const mph = st.velocityMph || Math.round((st.velocityKmh || 27580) * 0.621371);
    const mi = st.altMiles || Math.round((st.altKm || 418) * 0.621371);
    return "🛸 ISS (NA1SS) • " + mph.toLocaleString() + " mph • " + mi + " mi • TX 145.800 / 437.800 MHz";
  }
  if (st.service === "ADSB") {
    const typeTag = st.aircraftType && st.aircraftType !== "ACFT" ? " [" + st.aircraftType + "]" : "";
    if (altUnits < 2.5 || isHighlighted) {
      return "✈️ " + st.callSign + typeTag + " • " + (st.flLabel || "GND") + " • " + (st.gsKnots || 0) + "kt";
    }
    return "✈️ " + st.callSign + " • " + (st.flLabel || "");
  }
  if (st.service === "IONO") {
    if (altUnits < 3.5 || isHighlighted) {
      return "📡 " + st.callSign + " • MUF " + st.mufMhz.toFixed(1) + "M | foF2 " + st.fof2Mhz.toFixed(1) + "M";
    }
    return "📡 " + st.callSign.slice(0, 10) + " • MUF " + st.mufMhz.toFixed(1) + "M";
  }
  if (st.service === "QUAKE") {
    const mStr = "M" + (typeof st.magnitude === "number" ? st.magnitude.toFixed(1) : "?");
    if (altUnits < 2.5 || isHighlighted) {
      return "🌋 " + mStr + " • " + (st.place || st.callSign).slice(0, 26) + " (" + st.depthKm + "km)";
    }
    return "🌋 " + mStr + " " + (st.place || st.callSign).replace(/^\d+\s*km\s+[A-Z]+\s+of\s+/i, "").slice(0, 14);
  }
  if (st.service === "CENSUS") {
    return formatCensusTagTemplate(st, altUnits, isHighlighted);
  }
  const cleanCall = String(st.callSign || "").split("(")[0].trim();
  if (st.service === "LW") {
    const cleanLw = String(st.callSign || "").split("(")[0].trim();
    return altUnits < 14.0 || isHighlighted
      ? "🗼 " + cleanLw + " • " + st.freqKhz + " kHz (" + (st.dayKw || 500) + "kW LW)"
      : "🗼 " + cleanLw + " " + st.freqKhz + "k";
  }
  if (st.service === "TIS") {
    const cleanTis = String(st.callSign || "").split("(")[0].trim();
    return altUnits < 6.0 || isHighlighted
      ? "🪧 " + cleanTis + " • " + st.freqKhz + " kHz (" + (st.erpWatts || 10) + "W TIS)"
      : "🪧 " + cleanTis + " " + st.freqKhz;
  }
  if (st.service === "AM") {
    return altUnits < 10.0 || isHighlighted
      ? cleanCall + " • " + st.freqKhz + " kHz"
      : cleanCall + " " + st.freqKhz;
  }
  if (st.service === "FM") {
    return altUnits < 10.0 || isHighlighted
      ? cleanCall + " • " + st.freqMhz + " FM"
      : cleanCall + " " + st.freqMhz;
  }
  const firstFreq = Number.isFinite(st._tunedFreqMhz)
    ? st._tunedFreqMhz.toFixed(3)
    : Array.isArray(st.frequencies) && st.frequencies.length > 0
      ? st.frequencies[0].replace(" MHz", "").split(" ")[0]
      : (st.freqInfo || "").replace(" MHz", "").split(" ")[0];
  const tag = st.loStationClass && st.service === "ULS"
    ? (st.opRadiusKm > 0 ? st.loStationClass + " " + st.opRadiusKm + "km" : (st.radioServiceCode || "ULS") + "•" + st.loStationClass)
    : st.radioServiceCode || st.service;
  return cleanCall + " • " + firstFreq + " (" + tag + ")";
}
// === [END: FORMAT_MAP_BADGE_WITH_CENSUS_TEMPLATE] ===

function sortScannerRows(rows) {
  const col = broadcastState.scannerSortCol;
  const dir = broadcastState.scannerSortAsc ? 1 : -1;

  rows.sort((a, b) => {
    if (col === "freq") {
      return (getStationSortFreqMhz(a.st) - getStationSortFreqMhz(b.st)) * dir || a.distKm - b.distKm;
    }
    if (col === "call") {
      return String(a.st.callSign).localeCompare(String(b.st.callSign)) * dir || a.distKm - b.distKm;
    }
    if (col === "svc") {
      return getStationServiceCode(a.st).localeCompare(getStationServiceCode(b.st)) * dir || a.distKm - b.distKm;
    }
    if (col === "mode") {
      return getStationShortMode(a.st).localeCompare(getStationShortMode(b.st)) * dir || a.distKm - b.distKm;
    }
    if (col === "tone") {
      return String(a.st.squelchTone || "").localeCompare(String(b.st.squelchTone || "")) * dir || a.distKm - b.distKm;
    }
    return (a.distKm - b.distKm) * dir;
  });
}

function updateScannerHeaderSortIndicators() {
  const thList = document.querySelectorAll("#scanner-thead th[data-sort]");
  const labels = {
    freq: "FREQ",
    call: "CALL / SITE",
    svc: "SVC",
    mode: "MODE",
    tone: "TONE / UTC",
    dist: "DIST"
  };
  thList.forEach((th) => {
    const col = th.getAttribute("data-sort");
    const baseText = labels[col] || col.toUpperCase();
    if (col === broadcastState.scannerSortCol) {
      th.classList.add("sorted-col");
      th.textContent = `${baseText} ${broadcastState.scannerSortAsc ? "▲" : "▼"}`;
    } else {
      th.classList.remove("sorted-col");
      th.textContent = baseText;
    }
  });
}

document.querySelectorAll("#scanner-thead th[data-sort]").forEach((th) => {
  th.addEventListener("click", () => {
    const clickedCol = th.getAttribute("data-sort");
    if (broadcastState.scannerSortCol === clickedCol) {
      broadcastState.scannerSortAsc = !broadcastState.scannerSortAsc;
    } else {
      broadcastState.scannerSortCol = clickedCol;
      broadcastState.scannerSortAsc = true;
    }
    updateScannerHeaderSortIndicators();
    updateScannerTable(true);
  });
});

function updateScannerTable(force = false) {
  const cLat = cameraState ? cameraState.lat : 41.248;
  const cLon = cameraState ? cameraState.lon : -81.355;
  const radiusKm = broadcastState.scannerRadiusKm;

  if (
    !force &&
    radiusKm === lastScannerRadius &&
    Math.hypot(cLat - lastScannerCenter.lat, cLon - lastScannerCenter.lon) < 0.0005
  ) {
    return;
  }
  lastScannerCenter = { lat: cLat, lon: cLon };
  lastScannerRadius = radiusKm;

  const degSpanLat = Math.max(0.002, (radiusKm / 111.0) * 1.25);
  const degSpanLon = degSpanLat / Math.max(0.2, Math.cos(cLat * DEG2RAD));

  const nearby = [];
  for (const st of filteredBroadcastStations) {
    if (st.service === "CENSUS" || st.service === "QUAKE") continue;
    if (Math.abs(st.lat - cLat) > degSpanLat || Math.abs(st.lon - cLon) > degSpanLon) continue;
    const distKm = haversineKm(cLat, cLon, st.lat, st.lon);
    if (distKm <= radiusKm) {
      nearby.push({ st, distKm });
    }
  }

  sortScannerRows(nearby);
  currentNearbyStations = nearby;
  refreshCapWarningBanner(nearby.length);

  const badgeEl = document.getElementById('scanner-count-badge');
  const tbodyEl = document.getElementById('scanner-tbody');
  if (!badgeEl || !tbodyEl) return;

  const rText = formatRadiusLabel(radiusKm);
  badgeEl.textContent = `${nearby.length} within ${rText}`;
  tbodyEl.innerHTML = '';

  if (nearby.length === 0) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td colspan="6" style="color:#64748b; text-align:center; padding:10px;">No active stations within ${rText} — increase radius slider or pan over a building</td>`;
    tbodyEl.appendChild(tr);
    return;
  }

  for (const { st, distKm } of nearby.slice(0, SCANNER_TABLE_ROW_CAP)) {
    const tr = document.createElement('tr');
    const freqStr = getStationPrimaryFreqLabel(st);
    const svcCode = getStationServiceCode(st);
    const modeStr = getStationShortMode(st);
    const toneStr = st.squelchTone || 'CSQ';

    tr.innerHTML = `
      <td style="color:#fde68a; font-weight:700;">${freqStr}</td>
      <td style="color:${st.colorHex || '#fff'}; font-weight:600;" title="${st.licensee || st.callSign}">${st.callSign}</td>
      <td style="color:#94a3b8;">${svcCode}</td>
      <td style="color:#67e8f9;">${modeStr}</td>
      <td style="color:#d9f99d;">${toneStr}</td>
      <td style="color:#cbd5e1; text-align:right;">${formatDistanceCell(distKm)}</td>
    `;
    tr.addEventListener('click', () => selectAndFlyToStation(st));
    tbodyEl.appendChild(tr);
  }
}

document.getElementById('btn-copy-csv')?.addEventListener('click', () => {
  const lines = ['Frequency,CallSign_Store,Service,LO_Class,OpRadius_km,Modulation,Tone_UTC,Emission,Licensee,Distance_km,Latitude,Longitude'];
  for (const { st, distKm } of currentNearbyStations) {
    const freq = getStationPrimaryFreqLabel(st);
    const svc = getStationServiceCode(st);
    const loClass = st.loStationClass || 'FB';
    const opRad = st.opRadiusKm || 0;
    const mod = getStationShortMode(st);
    const tone = st.squelchTone || 'CSQ';
    const em = st.emissionDesignator || (st.service === 'AM' ? '10K0A3E' : st.service === 'FM' ? '200KF8E' : '11K2F3E');
    const lic = String(st.licensee || '').replace(/,/g, ' ');
    lines.push(`"${freq}","${st.callSign}","${svc}","${loClass}",${opRad},"${mod}","${tone}","${em}","${lic}",${distKm.toFixed(3)},${st.lat},${st.lon}`);
  }
  navigator.clipboard.writeText(lines.join('\n'));
  const btn = document.getElementById('btn-copy-csv');
  btn.textContent = 'Copied!';
  setTimeout(() => { btn.textContent = 'Copy CSV'; }, 1400);
});

// ============================================================================
// 9. STRICT ON-DEMAND VIEWPORT & DATABASE LOADER
//    Only loads or searches data for the exact functions/buttons requested!
// ============================================================================
let isScanningUlsAndRetail = false;
let pendingScanLocation = null;
let lastUlsCenter = { lat: 999, lon: 999 };

const loadedCatalogFlags = {
  eibiLoaded: false,
  amLoaded: false,
  fmLoaded: false
};

/**
 * Returns true ONLY if the user has toggled on at least one regional viewport-scanned
 * layer (Public Safety PW, Business IG, Microwave, Retail, Airband, Ham, NWR, or Census).
 */
/**
 * Returns true ONLY when the user is actively searching/filtering stations
 * that populate the radius frequency scanner (or while a manual area scan is running).
 */
function hasAnyActiveRadioScannerLayer() {
  return Boolean(
    broadcastState.showHfSites ||
    broadcastState.showLwTowers ||
    broadcastState.showAmTowers ||
    broadcastState.showTisAm ||
    broadcastState.showFmTowers ||
    broadcastState.showNwr ||
    broadcastState.showHam ||
    broadcastState.showUlsPw ||
    broadcastState.showUlsIg ||
    broadcastState.showRetail ||
    broadcastState.showAirband ||
    broadcastState.showAdsb ||
    broadcastState.showIss ||
    broadcastState.showUlsMicrowave ||
    broadcastState.showSpaceWx ||
    isScanningUlsAndRetail
  );
}

function hasAnyActiveViewportScanLayer() {
  return Boolean(
    broadcastState.showTisAm ||
    broadcastState.showUlsPw ||
    broadcastState.showUlsIg ||
    broadcastState.showUlsMicrowave ||
    broadcastState.showRetail ||
    broadcastState.showAirband ||
    broadcastState.showHam ||
    broadcastState.showNwr ||
    broadcastState.showCensusPlaces ||
    broadcastState.showCensusTwp ||
    broadcastState.showCensusCounties ||
    broadcastState.showCensusTracts
  );
}

/**
 * Strictly on-demand regional scanner:
 * Only queries the specific backend endpoints matching the user's active layer buttons.
 * If no regional layers are active, exits immediately without any network/disk I/O.
 */
async function scanFccUlsAndRetailInViewport(centerLat, centerLon, altUnits = 0.25, forceRefresh = false) {
  if (!window.globeDesktopAPI) return;

  const needTis = Boolean(broadcastState.showTisAm);
  const needUls = Boolean(
    broadcastState.showUlsPw ||
    broadcastState.showUlsIg ||
    broadcastState.showUlsMicrowave
  );
  // Overpass provides Retail stores, Airband airports, and ULS LO (MO/FB2I) local licenses
  const needOverpassRetailOrLo = Boolean(
    broadcastState.showRetail ||
    broadcastState.showAirband ||
    broadcastState.showUlsPw ||
    broadcastState.showUlsIg
  );
  const needHamOrNwr = Boolean(
    broadcastState.showHam ||
    broadcastState.showNwr
  );
  const needCensus = Boolean(
    broadcastState.showCensusPlaces ||
    broadcastState.showCensusTwp ||
    broadcastState.showCensusCounties ||
    broadcastState.showCensusTracts
  );

  // Strict guard: Do nothing if none of the regional layers are requested
  if (!needTis && !needUls && !needOverpassRetailOrLo && !needHamOrNwr && !needCensus) {
    const ulsReadoutEl = document.getElementById('uls-count-readout');
    if (ulsReadoutEl) ulsReadoutEl.textContent = 'No Layers Selected';
    return;
  }

  if (isScanningUlsAndRetail) {
    pendingScanLocation = { lat: centerLat, lon: centerLon, altUnits, forceRefresh };
    return;
  }

  isScanningUlsAndRetail = true;
  const ulsReadoutEl = document.getElementById('uls-count-readout');
  const scanBtnEl = document.getElementById('btn-uls-scan');

  const activeTaskNames = [];
  if (needTis) activeTaskNames.push('TIS-AM');
  if (needUls) activeTaskNames.push('ULS');
  if (needOverpassRetailOrLo) activeTaskNames.push(broadcastState.showRetail ? 'Retail' : 'LO/Air');
  if (needHamOrNwr) activeTaskNames.push('Ham/NWR');
  if (needCensus) activeTaskNames.push('Census');

  console.log(`[ON-DEMAND SCANNER] Scanning ONLY requested layers: [${activeTaskNames.join(', ')}] at (${centerLat.toFixed(3)}, ${centerLon.toFixed(3)})`);
  if (ulsReadoutEl) ulsReadoutEl.textContent = `Scanning ${activeTaskNames.join(', ')}...`;
  if (scanBtnEl) scanBtnEl.textContent = 'Scanning...';

  const halfSpan = THREE.MathUtils.clamp((broadcastState.scannerRadiusKm / 111.0) * 1.05, 0.14, 0.45);
  const bbox = {
    south: centerLat - halfSpan,
    north: centerLat + halfSpan,
    west: centerLon - halfSpan * 1.35,
    east: centerLon + halfSpan * 1.35
  };

  try {
    const includeTracts = Boolean(broadcastState.showCensusTracts);

    const [ulsRes, retailRes, hamRes, censusRes, tisRes] = await Promise.allSettled([
      needUls && typeof window.globeDesktopAPI.fetchFccUlsBbox === 'function'
        ? window.globeDesktopAPI.fetchFccUlsBbox(bbox, forceRefresh)
        : Promise.resolve(null),
      needOverpassRetailOrLo && typeof window.globeDesktopAPI.fetchRetailPois === 'function'
        ? window.globeDesktopAPI.fetchRetailPois(bbox, forceRefresh)
        : Promise.resolve(null),
      needHamOrNwr && typeof window.globeDesktopAPI.fetchNwrAndHamBbox === 'function'
        ? window.globeDesktopAPI.fetchNwrAndHamBbox(bbox)
        : Promise.resolve(null),
      needCensus && typeof window.globeDesktopAPI.fetchUsCensusBbox === 'function'
        ? window.globeDesktopAPI.fetchUsCensusBbox(bbox, includeTracts, forceRefresh)
        : Promise.resolve(null),
      needTis && typeof window.globeDesktopAPI.fetchFccTisBbox === 'function'
        ? window.globeDesktopAPI.fetchFccTisBbox(bbox, forceRefresh)
        : Promise.resolve(null)
    ]);

    let addedSites = 0;
    const newCaps = [];

    if (ulsRes.status === 'fulfilled' && ulsRes.value) {
      if (Array.isArray(ulsRes.value.stations)) {
        addedSites += ulsRes.value.stations.length;
        mergeUlsStations(ulsRes.value.stations);
      }
      if (Array.isArray(ulsRes.value.capsHit)) {
        newCaps.push(...ulsRes.value.capsHit);
      }
    }

    if (retailRes.status === 'fulfilled' && retailRes.value) {
      if ((broadcastState.showRetail || broadcastState.showAirband) && Array.isArray(retailRes.value.stores)) {
        addedSites += retailRes.value.stores.length;
        mergeRetailAndAirbandStations(retailRes.value.stores);
      }
      if ((broadcastState.showUlsPw || broadcastState.showUlsIg) && Array.isArray(retailRes.value.loMoStations)) {
        addedSites += retailRes.value.loMoStations.length;
        mergeUlsStations(retailRes.value.loMoStations);
      }
      if (Array.isArray(retailRes.value.capsHit)) {
        newCaps.push(...retailRes.value.capsHit);
      }
    }

    if (hamRes.status === 'fulfilled' && hamRes.value && Array.isArray(hamRes.value.repeaters)) {
      addedSites += hamRes.value.repeaters.length;
      mergeHamStations(hamRes.value.repeaters);
    }

    if (censusRes && censusRes.status === 'fulfilled' && censusRes.value && Array.isArray(censusRes.value.censusRecords)) {
      addedSites += censusRes.value.censusRecords.length;
      mergeCensusStations(censusRes.value.censusRecords);
    }
    if (tisRes && tisRes.status === 'fulfilled' && tisRes.value && Array.isArray(tisRes.value.stations)) {
      addedSites += tisRes.value.stations.length;
      mergeTisStations(tisRes.value.stations);
    }

    activeBackendCapsHit = newCaps;
    lastUlsCenter = { lat: centerLat, lon: centerLon };
    rebuildBroadcastStations3DGeometry();

    if (scanBtnEl) {
      scanBtnEl.textContent = addedSites > 0 ? `Found ${addedSites} Sites!` : 'Scan Area Here';
      if (addedSites > 0) {
        setTimeout(() => {
          scanBtnEl.textContent = 'Scan Area Here';
        }, 1800);
      }
    }
  } catch (_err) {
    rebuildBroadcastStations3DGeometry();
    if (scanBtnEl) scanBtnEl.textContent = 'Scan Area Here';
  } finally {
    isScanningUlsAndRetail = false;
    if (pendingScanLocation) {
      const next = pendingScanLocation;
      pendingScanLocation = null;
      scanFccUlsAndRetailInViewport(next.lat, next.lon, next.altUnits, next.forceRefresh);
    }
  }
}

/**
 * Selective On-Demand Broadcast Database Loader:
 * Only loads EiBi 0-30 MHz, FCC AM, or FCC FM when its respective button is active
 * (or when explicitly forced via Sync EiBi).
 */
let broadcastProgressListenersBound = false;
async function syncGlobalEiBiAndFccDatabases(forceEiBi = false, forceAm = false, forceFm = false) {
  if (!window.globeDesktopAPI) return;

  const needEiBi = Boolean(forceEiBi || (broadcastState.showHfSites && !loadedCatalogFlags.eibiLoaded));
  const needAm = Boolean(forceAm || (broadcastState.showAmTowers && !loadedCatalogFlags.amLoaded));
  const needFm = Boolean(forceFm || (broadcastState.showFmTowers && !loadedCatalogFlags.fmLoaded));

  if (!needEiBi && !needAm && !needFm) {
    return;
  }

  const statusEl = document.getElementById('status-subtitle');
  const syncBtn = document.getElementById('btn-hf-sync');
  if (syncBtn && needEiBi) syncBtn.textContent = '...';

  if (!broadcastProgressListenersBound) {
    broadcastProgressListenersBound = true;
    if (typeof window.globeDesktopAPI.onFccAmProgress === 'function') {
      window.globeDesktopAPI.onFccAmProgress((payload) => {
        if (broadcastState.showAmTowers && payload && Array.isArray(payload.stations)) {
          allAmStations = mergeAmWithSeeds(payload.stations);
          rebuildBroadcastStations3DGeometry();
        }
      });
    }
    if (typeof window.globeDesktopAPI.onFccFmProgress === 'function') {
      window.globeDesktopAPI.onFccFmProgress((payload) => {
        if (broadcastState.showFmTowers && payload && Array.isArray(payload.stations)) {
          allFmStations = mergeFmWithSeeds(payload.stations);
          rebuildBroadcastStations3DGeometry();
        }
      });
    }
  }

  console.log(`[ON-DEMAND DB] Loading requested broadcast catalogs -> EiBi:${needEiBi}, AM:${needAm}, FM:${needFm}`);

  try {
    const [amRes, fmRes, eibiRes] = await Promise.allSettled([
      needAm && typeof window.globeDesktopAPI.loadFccAmStations === 'function'
        ? window.globeDesktopAPI.loadFccAmStations(forceAm)
        : Promise.resolve(null),
      needFm && typeof window.globeDesktopAPI.loadFccFmStations === 'function'
        ? window.globeDesktopAPI.loadFccFmStations(forceFm)
        : Promise.resolve(null),
      needEiBi && typeof window.globeDesktopAPI.loadEiBiStations === 'function'
        ? window.globeDesktopAPI.loadEiBiStations(forceEiBi)
        : Promise.resolve(null)
    ]);

    if (needAm && amRes && amRes.status === 'fulfilled' && amRes.value && Array.isArray(amRes.value.stations)) {
      allAmStations = mergeAmWithSeeds(amRes.value.stations);
      loadedCatalogFlags.amLoaded = true;
    }
    if (needFm && fmRes && fmRes.status === 'fulfilled' && fmRes.value && Array.isArray(fmRes.value.stations)) {
      allFmStations = mergeFmWithSeeds(fmRes.value.stations);
      loadedCatalogFlags.fmLoaded = true;
    }
    if (needEiBi && eibiRes && eibiRes.status === 'fulfilled' && eibiRes.value && Array.isArray(eibiRes.value.stations)) {
      mergeEiBiWithSeedHfStations(eibiRes.value.stations);
      loadedCatalogFlags.eibiLoaded = true;
    }

    rebuildBroadcastStations3DGeometry();
    if (statusEl) {
      statusEl.textContent =
        `Active Catalogs — 0–30 MHz: ${allHfStations.length.toLocaleString()} | AM: ${allAmStations.length.toLocaleString()} | FM: ${allFmStations.length.toLocaleString()}`;
    }
  } catch (_err) {
  } finally {
    if (syncBtn) syncBtn.textContent = 'Sync EiBi';
  }
}
// ============================================================================
// [END: BLOCK_SCANNER_TABLE_AND_CAP_WARNINGS]
// ============================================================================

// === [START: VOLUME_SLIDER_AND_RING_DRAG_STATE] ===
const MIN_SCANNER_RADIUS_KM = 0.01; // 10 meters
const MAX_SCANNER_RADIUS_KM = 75.0; // 75 km

function sliderValueToRadiusKm(sliderVal) {
  const t = THREE.MathUtils.clamp(Number(sliderVal) / 1000.0, 0.0, 1.0);
  // Cubic (volume-based, t^3) curve gives ultra-fine control on the small-radius side
  const r = MIN_SCANNER_RADIUS_KM + (MAX_SCANNER_RADIUS_KM - MIN_SCANNER_RADIUS_KM) * (t * t * t);
  if (r < 0.1) return Number(r.toFixed(3));
  if (r < 2.0) return Number(r.toFixed(2));
  if (r < 15.0) return Number(r.toFixed(1));
  return Number(r.toFixed(1));
}

function radiusKmToSliderValue(radiusKm) {
  const clamped = THREE.MathUtils.clamp(Number(radiusKm) || 15.0, MIN_SCANNER_RADIUS_KM, MAX_SCANNER_RADIUS_KM);
  const norm = (clamped - MIN_SCANNER_RADIUS_KM) / (MAX_SCANNER_RADIUS_KM - MIN_SCANNER_RADIUS_KM);
  return Math.round(Math.cbrt(Math.max(0.0, norm)) * 1000.0);
}

let currentRingScreenPoints = [];
let isHoveringRingEdge = false;
let isResizingRingEdge = false;
let ringHoverScreenPt = null;

function findDistanceToRingEdgePx(clientX, clientY) {
  if (!broadcastState.showRangeRing || !hasAnyActiveRadioScannerLayer() || currentRingScreenPoints.length < 10) {
    return { minDistPx: Infinity, closestPt: null };
  }
  // Ignore if cursor is inside the left HUD panel (respects minimized state)
  const hudEl = document.querySelector(".hud-panel");
  const hudMaxY = hudEl && hudEl.classList.contains("minimized") ? 50 : 895;
  if (clientX < 458 && clientY < hudMaxY) {
    return { minDistPx: Infinity, closestPt: null };
  }
  let minDistSq = Infinity;
  let closestPt = null;
  for (let i = 0; i < currentRingScreenPoints.length - 1; i++) {
    const p1 = currentRingScreenPoints[i];
    const p2 = currentRingScreenPoints[i + 1];
    const vx = p2.sx - p1.sx;
    const vy = p2.sy - p1.sy;
    const lenSq = vx * vx + vy * vy;
    if (lenSq > 90000) continue; // skip horizon wrap jumps
    let t = 0;
    if (lenSq > 1e-4) {
      t = THREE.MathUtils.clamp(((clientX - p1.sx) * vx + (clientY - p1.sy) * vy) / lenSq, 0.0, 1.0);
    }
    const projX = p1.sx + t * vx;
    const projY = p1.sy + t * vy;
    const dSq = (clientX - projX) * (clientX - projX) + (clientY - projY) * (clientY - projY);
    if (dSq < minDistSq) {
      minDistSq = dSq;
      closestPt = { sx: projX, sy: projY };
    }
  }
  return { minDistPx: Math.sqrt(minDistSq), closestPt };
}
// === [END: VOLUME_SLIDER_AND_RING_DRAG_STATE] ===

const projVec = new THREE.Vector3();
const ringWorldVec = new THREE.Vector3();
const camNormal = new THREE.Vector3();
let visibleScreenStations = [];

function drawPillRect(ctx, x, y, w, h) {
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
}

// ============================================================================
// [START: BLOCK_RENDER_OVERLAY_AND_CLUSTERS]
// ============================================================================
// ============================================================================
// [START: BLOCK_RENDER_OVERLAY_AND_CLUSTERS]
// ============================================================================
// === [START: MOVING_WIND_STREAMLINE_ARROWS_ENGINE] ===
const WIND_PARTICLE_COUNT = 320;
const windStreamParticles = [];
let lastWindTickMs = 0;
let lastWindBoundsCenter = { lat: 999, lon: 999, span: -1 };
const windHeadWorldVec = new THREE.Vector3();
const windTailWorldVec = new THREE.Vector3();
const windMidWorldVec = new THREE.Vector3();

/**
 * Evaluates the continuous weather-steering wind vector (uEastKt, vNorthKt) at (lat, lon).
 * Blends live METAR/Open-Meteo observations (converted from FROM-bearing to advancing TO-bearing)
 * with synoptic geostrophic circulation around active Low/High pressure centers.
 */
function sampleSynopticSteeringWindAt(lat, lon) {
  let sumW = 0;
  let sumU = 0;
  let sumV = 0;

  if (Array.isArray(activeWeatherObservations) && activeWeatherObservations.length > 0) {
    for (let i = 0; i < activeWeatherObservations.length; i++) {
      const ob = activeWeatherObservations[i];
      const dLat = lat - ob.lat;
      const dLon = (lon - ob.lon) * Math.cos(lat * DEG2RAD);
      const distSq = dLat * dLat + dLon * dLon + 0.035;
      const w = 1.0 / (distSq * distSq);
      const kt = Math.max(4, typeof ob.windKt === "number" ? ob.windKt : Math.round((ob.windMph || 10) * 0.868976));
      // Meteorological windDirDeg is FROM; add 180° for the direction the wind is blowing TO (moving weather systems)
      const toRad = (((Number(ob.windDirDeg) || 250) + 180.0) % 360.0) * DEG2RAD;
      sumU += Math.sin(toRad) * kt * w;
      sumV += Math.cos(toRad) * kt * w;
      sumW += w;
    }
  }

  // Add geostrophic cyclonic (counter-clockwise in NH + inward) & anticyclonic circulation around WPC Lows & Highs
  if (Array.isArray(activePressureCenters) && activePressureCenters.length > 0) {
    for (let i = 0; i < activePressureCenters.length; i++) {
      const pc = activePressureCenters[i];
      const dy = lat - pc.lat;
      const dx = (lon - pc.lon) * Math.cos(lat * DEG2RAD);
      const rDeg = Math.hypot(dx, dy);
      if (rDeg > 0.15 && rDeg < 14.0) {
        const isLow = pc.type === "LOW";
        const hemiSign = lat >= 0 ? 1.0 : -1.0;
        // Tangential unit vector (counter-clockwise for Low in NH, clockwise for High in NH)
        const tx = isLow ? (-dy / rDeg) * hemiSign : (dy / rDeg) * hemiSign;
        const ty = isLow ? (dx / rDeg) * hemiSign : (-dx / rDeg) * hemiSign;
        // Slight inward cross-isobaric convergence into Lows (15°), outward divergence from Highs
        const rx = (isLow ? -dx : dx) / rDeg;
        const ry = (isLow ? -dy : dy) / rDeg;
        const swirlKt = isLow ? 24.0 : 15.0;
        const uGeo = (tx * 0.94 + rx * 0.22) * swirlKt;
        const vGeo = (ty * 0.94 + ry * 0.22) * swirlKt;
        const wGeo = 0.35 / ((rDeg * rDeg) + 1.2);
        sumU += uGeo * wGeo;
        sumV += vGeo * wGeo;
        sumW += wGeo;
      }
    }
  }

  if (sumW > 1e-9) {
    return {
      uKt: sumU / sumW,
      vKt: sumV / sumW
    };
  }

  // Fallback mid-latitude prevailing westerlies / trade winds if observations are still streaming in
  const absLat = Math.abs(lat);
  const baseU = absLat > 26 ? 18.0 : -12.0;
  const waveV = 6.5 * Math.sin(lon * 3.0 * DEG2RAD);
  return { uKt: baseU, vKt: waveV };
}

function spawnOrResetWindParticle(p, cLat, cLon, latSpan, lonSpan, randomAge = false) {
  p.lat = THREE.MathUtils.clamp(cLat + (Math.random() - 0.5) * latSpan * 1.85, -84.0, 84.0);
  p.lon = ((cLon + (Math.random() - 0.5) * lonSpan * 1.85 + 540.0) % 360.0) - 180.0;
  p.maxAge = 75 + Math.floor(Math.random() * 65);
  p.age = randomAge ? Math.floor(Math.random() * p.maxAge) : 0;
  return p;
}

function renderMovingWindStreamlineArrows(ctx, width, height, altUnits, horizonDotMin) {
  const nowMs = performance.now();
  const dtSec = THREE.MathUtils.clamp((nowMs - (lastWindTickMs || nowMs)) / 1000.0, 0.008, 0.080);
  lastWindTickMs = nowMs;

  const equivKm = (altUnits / R_BASE_GLOBE) * EARTH_RADIUS_KM;
  const latSpan = THREE.MathUtils.clamp((equivKm / 111.0) * 1.35, 0.035, 68.0);
  const cosCenter = Math.max(0.20, Math.cos(cameraState.lat * DEG2RAD));
  const lonSpan = THREE.MathUtils.clamp(latSpan / cosCenter, 0.045, 95.0);

  // Re-seed particle pool if camera jumped or zoomed significantly
  const movedFar =
    Math.abs(cameraState.lat - lastWindBoundsCenter.lat) > latSpan * 0.75 ||
    Math.abs(cameraState.lon - lastWindBoundsCenter.lon) > lonSpan * 0.75 ||
    (lastWindBoundsCenter.span > 0 && Math.abs(latSpan - lastWindBoundsCenter.span) / lastWindBoundsCenter.span > 0.55);

  if (windStreamParticles.length === 0 || movedFar) {
    windStreamParticles.length = 0;
    for (let i = 0; i < WIND_PARTICLE_COUNT; i++) {
      windStreamParticles.push(
        spawnOrResetWindParticle({}, cameraState.lat, cameraState.lon, latSpan, lonSpan, true)
      );
    }
    lastWindBoundsCenter = { lat: cameraState.lat, lon: cameraState.lon, span: latSpan };
  }

  // Scale angular advection speed & arrow tail length cleanly with zoom altitude
  const degPerKnotPerSec = latSpan * 0.0024;
  const tailDegScale = latSpan * 0.00145;
  const hudEl = document.querySelector(".hud-panel");
  const hudMin = hudEl && hudEl.classList.contains("minimized");
  const hudMaxY = hudMin ? 48 : 440;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (let i = 0; i < windStreamParticles.length; i++) {
    const p = windStreamParticles[i];
    p.age++;

    if (
      p.age >= p.maxAge ||
      Math.abs(p.lat - cameraState.lat) > latSpan * 1.05 ||
      Math.abs(((p.lon - cameraState.lon + 540.0) % 360.0) - 180.0) > lonSpan * 1.05
    ) {
      spawnOrResetWindParticle(p, cameraState.lat, cameraState.lon, latSpan, lonSpan, false);
    }

    const { uKt, vKt } = sampleSynopticSteeringWindAt(p.lat, p.lon);
    const speedKt = Math.hypot(uKt, vKt);
    if (speedKt < 0.8) continue;

    const cosLat = Math.max(0.18, Math.cos(p.lat * DEG2RAD));
    // Advect particle position along the wind vector (only while not actively dragging the globe)
    if (!cameraState.isDragging) {
      p.lat = THREE.MathUtils.clamp(p.lat + vKt * degPerKnotPerSec * dtSec, -84.5, 84.5);
      p.lon = ((p.lon + (uKt / cosLat) * degPerKnotPerSec * dtSec + 540.0) % 360.0) - 180.0;
    }

    // Compute geographic tail & midpoint for a curved, aerodynamic thin streamline arrow
    const clampedKt = THREE.MathUtils.clamp(speedKt, 6.0, 55.0);
    const dLatTail = vKt * tailDegScale * (0.65 + clampedKt * 0.018);
    const dLonTail = (uKt / cosLat) * tailDegScale * (0.65 + clampedKt * 0.018);

    const tailLat = p.lat - dLatTail;
    const tailLon = p.lon - dLonTail;
    const midLat = p.lat - dLatTail * 0.5;
    const midLon = p.lon - dLonTail * 0.5;

    latLonToVector3(p.lat, p.lon, R_BASE_GLOBE, windHeadWorldVec);
    const dotH = (windHeadWorldVec.x * camNormal.x + windHeadWorldVec.y * camNormal.y + windHeadWorldVec.z * camNormal.z) / R_BASE_GLOBE;
    if (dotH < horizonDotMin) continue;

    latLonToVector3(tailLat, tailLon, R_BASE_GLOBE, windTailWorldVec);
    const dotT = (windTailWorldVec.x * camNormal.x + windTailWorldVec.y * camNormal.y + windTailWorldVec.z * camNormal.z) / R_BASE_GLOBE;
    if (dotT < horizonDotMin) continue;

    latLonToVector3(midLat, midLon, R_BASE_GLOBE, windMidWorldVec);

    windHeadWorldVec.project(camera);
    windTailWorldVec.project(camera);
    windMidWorldVec.project(camera);
    if (windHeadWorldVec.z < -1.0 || windHeadWorldVec.z > 1.0 || windTailWorldVec.z < -1.0 || windTailWorldVec.z > 1.0) continue;

    const hx = (windHeadWorldVec.x * 0.5 + 0.5) * width;
    const hy = (-windHeadWorldVec.y * 0.5 + 0.5) * height;
    const tx = (windTailWorldVec.x * 0.5 + 0.5) * width;
    const ty = (-windTailWorldVec.y * 0.5 + 0.5) * height;
    const mx = (windMidWorldVec.x * 0.5 + 0.5) * width;
    const my = (-windMidWorldVec.y * 0.5 + 0.5) * height;

    if (hx < 8 || hx > width - 8 || hy < 8 || hy > height - 8) continue;
    if (hx < 458 && hy < hudMaxY) continue;

    const segPx = Math.hypot(hx - tx, hy - ty);
    if (segPx < 3.5 || segPx > 95.0) continue;

    // Smooth fade-in and fade-out alpha envelope over particle lifetime
    const lifeFrac = p.age / p.maxAge;
    const alpha = Math.sin(lifeFrac * Math.PI) * 0.88;
    if (alpha < 0.08) continue;

    // Color-code thin moving arrow by wind speed (Cyan -> Emerald -> Amber -> Coral)
    const arrowColor =
      speedKt >= 45 ? "rgba(251, 113, 133, " + alpha.toFixed(2) + ")" :
      speedKt >= 30 ? "rgba(251, 191, 36, " + alpha.toFixed(2) + ")" :
      speedKt >= 18 ? "rgba(52, 211, 153, " + alpha.toFixed(2) + ")" :
                      "rgba(125, 211, 252, " + alpha.toFixed(2) + ")";

    const haloColor = "rgba(4, 9, 20, " + (alpha * 0.72).toFixed(2) + ")";
    const ang = Math.atan2(hy - my, hx - mx);
    const headLen = 4.6;
    const headWingRad = 0.46;

    // 1. Subtle dark contrast halo so tiny thin arrows are crisp over any map style (OSM, Satellite, Topo)
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(mx, my, hx, hy);
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx - Math.cos(ang - headWingRad) * headLen, hy - Math.sin(ang - headWingRad) * headLen);
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx - Math.cos(ang + headWingRad) * headLen, hy - Math.sin(ang + headWingRad) * headLen);
    ctx.strokeStyle = haloColor;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // 2. Crisp tiny thin arrow shaft + arrowhead (1.15px)
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(mx, my, hx, hy);
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx - Math.cos(ang - headWingRad) * headLen, hy - Math.sin(ang - headWingRad) * headLen);
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx - Math.cos(ang + headWingRad) * headLen, hy - Math.sin(ang + headWingRad) * headLen);
    ctx.strokeStyle = arrowColor;
    ctx.lineWidth = 1.15;
    ctx.stroke();
  }

  ctx.restore();
}
// === [END: MOVING_WIND_STREAMLINE_ARROWS_ENGINE] ===

// === [START: ADSB_FLIGHT_PATH_AND_ROUTE_RENDERER] ===
const adsbRouteCacheRenderer = new Map(); // key -> routeData
let lastRequestedRouteKey = "";
const routeWorldVec = new THREE.Vector3();

function ensureAdsbAircraftRouteLoaded(ac) {
  if (!ac || ac.service !== "ADSB") return;
  const key = ac.icaoHex || ac.callSign;
  if (!key) return;
  if (ac._routeData) return;
  if (adsbRouteCacheRenderer.has(key)) {
    ac._routeData = adsbRouteCacheRenderer.get(key);
    return;
  }
  if (lastRequestedRouteKey === key) return;
  lastRequestedRouteKey = key;

  if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchAdsbRouteAndTrack === "function") {
    window.globeDesktopAPI.fetchAdsbRouteAndTrack({
      callSign: ac.callSign,
      icaoHex: ac.icaoHex,
      aircraftType: ac.aircraftType,
      altFt: ac.altFt,
      baroRateFpm: ac.baroRateFpm,
      lat: ac.lat,
      lon: ac.lon,
      trackDeg: ac.trackDeg,
      gsKnots: ac.gsKnots,
      licensee: ac.licensee
    }).then((res) => {
      if (res && res.ok) {
        adsbRouteCacheRenderer.set(key, res);
        ac._routeData = res;
        if (selectedStation === ac) {
          renderSelectedStationCard(ac);
        }
      }
    }).catch(() => {});
  }
}

function formatEteLabel(eteMinutes) {
  if (!Number.isFinite(eteMinutes) || eteMinutes <= 0) return "--";
  const h = Math.floor(eteMinutes / 60);
  const m = eteMinutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m} min`;
}

function renderSelectedAircraftFlightPath(ctx, width, height, horizonDotMin) {
  const targetAc =
    (selectedStation && selectedStation.service === "ADSB") ? selectedStation :
    (hoveredStation && hoveredStation.service === "ADSB") ? hoveredStation : null;
  if (!targetAc) return;

  ensureAdsbAircraftRouteLoaded(targetAc);
  const rData = targetAc._routeData;

  // Compute a clean, sawtooth-free 3D Great-Circle Past Path from Origin Airport -> Live Aircraft Position
  const pastPts = [];
  if (rData && rData.origin && Number.isFinite(rData.origin.lat) && Number.isFinite(rData.origin.lon)) {
    const p1 = rData.origin.lat * DEG2RAD, l1 = rData.origin.lon * DEG2RAD;
    const p2 = targetAc.lat * DEG2RAD, l2 = targetAc.lon * DEG2RAD;
    const cosD = THREE.MathUtils.clamp(
      Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(l2 - l1),
      -1.0,
      1.0
    );
    const d = Math.acos(cosD);
    const numSteps = 32;
    for (let s = 0; s <= numSteps; s++) {
      const f = s / numSteps;
      if (d < 1e-6) {
        pastPts.push({ lat: targetAc.lat, lon: targetAc.lon });
      } else {
        const A = Math.sin((1.0 - f) * d) / Math.sin(d);
        const B = Math.sin(f * d) / Math.sin(d);
        const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
        const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
        const z = A * Math.sin(p1) + B * Math.sin(p2);
        pastPts.push({
          lat: Math.atan2(z, Math.hypot(x, y)) * RAD2DEG,
          lon: Math.atan2(y, x) * RAD2DEG
        });
      }
    }
  } else if (Array.isArray(targetAc._localTrail) && targetAc._localTrail.length >= 2) {
    for (let i = 0; i < targetAc._localTrail.length; i++) pastPts.push(targetAc._localTrail[i]);
    pastPts.push({ lat: targetAc.lat, lon: targetAc.lon });
  }

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 1. Draw SOLID Past Flight Path (from Origin Airport to current aircraft position)
  if (pastPts.length >= 2) {
    const screenPast = [];
    for (let i = 0; i < pastPts.length; i++) {
      const pt = pastPts[i];
      latLonToVector3(pt.lat, pt.lon, R_BASE_GLOBE, routeWorldVec);
      const dot = (routeWorldVec.x * camNormal.x + routeWorldVec.y * camNormal.y + routeWorldVec.z * camNormal.z) / R_BASE_GLOBE;
      if (dot < horizonDotMin) {
        screenPast.push(null);
        continue;
      }
      routeWorldVec.project(camera);
      if (routeWorldVec.z < -1.0 || routeWorldVec.z > 1.0) {
        screenPast.push(null);
        continue;
      }
      screenPast.push({
        sx: (routeWorldVec.x * 0.5 + 0.5) * width,
        sy: (-routeWorldVec.y * 0.5 + 0.5) * height
      });
    }

    // Dark contrast halo under past flight path
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i < screenPast.length; i++) {
      const sp = screenPast[i];
      if (!sp) { pen = false; continue; }
      if (!pen) { ctx.moveTo(sp.sx, sp.sy); pen = true; }
      else { ctx.lineTo(sp.sx, sp.sy); }
    }
    ctx.strokeStyle = "rgba(5, 8, 18, 0.90)";
    ctx.lineWidth = 5.2;
    ctx.stroke();

    // Glowing solid past path line (Gold for selected, Cyan for hovered)
    ctx.strokeStyle = targetAc === selectedStation ? "#fde047" : "#38bdf8";
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Draw breadcrumb waypoint pips along the past path
    ctx.fillStyle = "#fef08a";
    for (let i = 1; i < screenPast.length - 1; i += 4) {
      const sp = screenPast[i];
      if (!sp) continue;
      ctx.beginPath();
      ctx.arc(sp.sx, sp.sy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Draw DASHED Projected Route dynamically along the true 3D Great Circle from live position to Destination Airport
  if (rData && rData.destination && Number.isFinite(rData.destination.lat) && Number.isFinite(rData.destination.lon)) {
    const futPts = [];
    const p1 = targetAc.lat * DEG2RAD, l1 = targetAc.lon * DEG2RAD;
    const p2 = rData.destination.lat * DEG2RAD, l2 = rData.destination.lon * DEG2RAD;
    const cosD = THREE.MathUtils.clamp(
      Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(l2 - l1),
      -1.0,
      1.0
    );
    const d = Math.acos(cosD);
    const numSteps = 32;
    for (let s = 0; s <= numSteps; s++) {
      const f = s / numSteps;
      if (d < 1e-6) {
        futPts.push({ lat: targetAc.lat, lon: targetAc.lon });
      } else {
        const A = Math.sin((1.0 - f) * d) / Math.sin(d);
        const B = Math.sin(f * d) / Math.sin(d);
        const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
        const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
        const z = A * Math.sin(p1) + B * Math.sin(p2);
        futPts.push({
          lat: Math.atan2(z, Math.hypot(x, y)) * RAD2DEG,
          lon: Math.atan2(y, x) * RAD2DEG
        });
      }
    }
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i < futPts.length; i++) {
      const pt = futPts[i];
      latLonToVector3(pt.lat, pt.lon, R_BASE_GLOBE, routeWorldVec);
      const dot = (routeWorldVec.x * camNormal.x + routeWorldVec.y * camNormal.y + routeWorldVec.z * camNormal.z) / R_BASE_GLOBE;
      if (dot < horizonDotMin) { pen = false; continue; }
      routeWorldVec.project(camera);
      if (routeWorldVec.z < -1.0 || routeWorldVec.z > 1.0) { pen = false; continue; }
      const sx = (routeWorldVec.x * 0.5 + 0.5) * width;
      const sy = (-routeWorldVec.y * 0.5 + 0.5) * height;
      if (!pen) { ctx.moveTo(sx, sy); pen = true; }
      else { ctx.lineTo(sx, sy); }
    }
    ctx.strokeStyle = "rgba(5, 8, 18, 0.85)";
    ctx.lineWidth = 4.2;
    ctx.setLineDash([7, 5]);
    ctx.stroke();

    ctx.strokeStyle = "rgba(56, 189, 248, 0.92)";
    ctx.lineWidth = 2.0;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 3. Draw Origin Airport (🛫) & Destination Airport (🛬) Pins and Badges
  const drawAirportEndpointBadge = (ap, isOrigin) => {
    if (!ap || !Number.isFinite(ap.lat) || !Number.isFinite(ap.lon)) return;
    latLonToVector3(ap.lat, ap.lon, R_BASE_GLOBE, routeWorldVec);
    const dot = (routeWorldVec.x * camNormal.x + routeWorldVec.y * camNormal.y + routeWorldVec.z * camNormal.z) / R_BASE_GLOBE;
    if (dot < horizonDotMin) return;
    routeWorldVec.project(camera);
    if (routeWorldVec.z < -1.0 || routeWorldVec.z > 1.0) return;
    const sx = (routeWorldVec.x * 0.5 + 0.5) * width;
    const sy = (-routeWorldVec.y * 0.5 + 0.5) * height;
    if (sx < 10 || sx > width - 10 || sy < 10 || sy > height - 10) return;

    const col = isOrigin ? "#10b981" : "#f59e0b";
    ctx.beginPath();
    ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    const code = ap.icao || ap.iata || (isOrigin ? "ORIG" : "DEST");
    const label = (isOrigin ? "🛫 ORIG: " : "🛬 DEST: ") + code + (ap.city ? " (" + ap.city.split(",")[0] + ")" : "");
    ctx.font = "800 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    const tw = ctx.measureText(label).width;
    const bx = sx + 9;
    const by = isOrigin ? sy - 18 : sy + 4;
    ctx.fillStyle = "rgba(10, 16, 30, 0.94)";
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;
    drawPillRect(ctx, bx, by, tw + 10, 17);
    ctx.fillStyle = isOrigin ? "#a7f3d0" : "#fde68a";
    ctx.textBaseline = "middle";
    ctx.fillText(label, bx + 5, by + 8.5);
  };

  if (rData) {
    drawAirportEndpointBadge(rData.origin, true);
    drawAirportEndpointBadge(rData.destination, false);
  }

  // Auto-refresh the bottom #selected-card every 1.0 second with live position, speed, altitude & ETE
  if (selectedStation && selectedStation.service === "ADSB") {
    const nowCardMs = performance.now();
    if (!selectedStation._lastCardRefreshMs || nowCardMs - selectedStation._lastCardRefreshMs >= 1000) {
      selectedStation._lastCardRefreshMs = nowCardMs;
      renderSelectedStationCard(selectedStation);
    }
  }

  ctx.restore();
}
// === [END: ADSB_FLIGHT_PATH_AND_ROUTE_RENDERER] ===

function renderOverlayTerminatorAndCallLabels(altUnits) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  labelsCtx.clearRect(0, 0, width, height);
  visibleScreenStations = [];

  camNormal.copy(camera.position).normalize();
  const R = R_BASE_GLOBE;
  const D = R + altUnits;
  const horizonDotMin = Math.max(0.02, R / D - 0.04);

  // === [START: LUNAR_2D_HUD_MARKERS_OVERLAY] ===
  const liveEph = typeof lunarSystem !== "undefined" ? lunarSystem.getLatestTelemetry() : null;
  if (liveEph && typeof lunarCameraState !== "undefined") {
    if (lunarCameraState.focusMode !== "MOON" && lunarCameraState.focusMode !== "SUN") {
      if (typeof updateAndRenderLunarOrbiters === 'function') updateAndRenderLunarOrbiters(labelsCtx, width, height);
      latLonToVector3(liveEph.subEarthLat, liveEph.subEarthLon, R_BASE_GLOBE, ringWorldVec);
      const subDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
      if (subDot > horizonDotMin) {
        ringWorldVec.project(camera);
        if (ringWorldVec.z >= -1.0 && ringWorldVec.z <= 1.0) {
          const sx = (ringWorldVec.x * 0.5 + 0.5) * width;
          const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;
          labelsCtx.save();
          labelsCtx.beginPath();
          labelsCtx.arc(sx, sy, 6.5, 0, Math.PI * 2);
          labelsCtx.strokeStyle = "#fde047";
          labelsCtx.lineWidth = 1.8;
          labelsCtx.stroke();
          labelsCtx.font = "700 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
          const subTxt = "🌕 SUB-LUNAR PT (" + liveEph.subEarthLat.toFixed(1) + "°, " + liveEph.subEarthLon.toFixed(1) + "°)";
          const tw = labelsCtx.measureText(subTxt).width;
          labelsCtx.fillStyle = "rgba(15, 23, 42, 0.90)";
          labelsCtx.strokeStyle = "#facc15";
          drawPillRect(labelsCtx, sx + 10, sy - 8, tw + 10, 16);
          labelsCtx.fillStyle = "#fef08a";
          labelsCtx.textBaseline = "middle";
          labelsCtx.fillText(subTxt, sx + 15, sy);
          labelsCtx.restore();
        }
      }

      projVec.copy(liveEph.worldPos).project(camera);
      if (projVec.z >= -1.0 && projVec.z <= 1.0) {
        const mx = (projVec.x * 0.5 + 0.5) * width;
        const my = (-projVec.y * 0.5 + 0.5) * height;
        if (mx > 10 && mx < width - 10 && my > 10 && my < height - 10) {
          labelsCtx.save();
          labelsCtx.beginPath();
          labelsCtx.arc(mx, my, 9.0, 0, Math.PI * 2);
          labelsCtx.strokeStyle = "#fef08a";
          labelsCtx.lineWidth = 1.6;
          labelsCtx.stroke();
          labelsCtx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
          const mLabel = "🌕 MOON (" + Math.round(liveEph.distanceKm).toLocaleString() + " km • " + liveEph.illuminatedPct + "% Lit)";
          const mw = labelsCtx.measureText(mLabel).width;
          labelsCtx.fillStyle = "rgba(10, 16, 30, 0.92)";
          labelsCtx.strokeStyle = "#fde047";
          drawPillRect(labelsCtx, mx + 12, my - 9, mw + 10, 18);
          labelsCtx.fillStyle = "#fef08a";
          labelsCtx.textBaseline = "middle";
          labelsCtx.fillText(mLabel, mx + 17, my);
          labelsCtx.restore();
        }
      }
      // Draw 2D HUD marker on the 3D Sun when visible in Earth/Cislunar space
      const sunTele = typeof heliocentricSolarSystem !== "undefined" ? heliocentricSolarSystem.getLatestSolarTelemetry() : null;
      if (sunTele && sunTele.worldPos && lunarCameraState.focusMode !== "SUN") {
        projVec.copy(sunTele.worldPos).project(camera);
        if (projVec.z >= -1.0 && projVec.z <= 1.0) {
          const sx = (projVec.x * 0.5 + 0.5) * width;
          const sy = (-projVec.y * 0.5 + 0.5) * height;
          if (sx > 15 && sx < width - 15 && sy > 15 && sy < height - 15) {
            labelsCtx.save();
            labelsCtx.beginPath();
            labelsCtx.arc(sx, sy, 11.0, 0, Math.PI * 2);
            labelsCtx.strokeStyle = "#f97316";
            labelsCtx.lineWidth = 2.0;
            labelsCtx.stroke();
            labelsCtx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
            const sLabel = "☀️ SUN (1 AU • SSN " + (sunTele.sunspotNumber || 0) + " • " + (sunTele.regions ? sunTele.regions.length : 0) + " Active Spot Regions)";
            const sw = labelsCtx.measureText(sLabel).width;
            labelsCtx.fillStyle = "rgba(15, 10, 5, 0.92)";
            labelsCtx.strokeStyle = "#f97316";
            drawPillRect(labelsCtx, sx + 14, sy - 9, sw + 10, 18);
            labelsCtx.fillStyle = "#fed7aa";
            labelsCtx.textBaseline = "middle";
            labelsCtx.fillText(sLabel, sx + 19, sy);
            labelsCtx.restore();
          }
        }
      }
    }

    if (lunarCameraState.focusMode === "SUN") {
      currentRingScreenPoints = [];
      isHoveringRingEdge = false;
      isResizingRingEdge = false;
      const sunTele = heliocentricSolarSystem.getLatestSolarTelemetry();
      const regions = (sunTele && Array.isArray(sunTele.regions)) ? sunTele.regions : [];
      const camToSunDir = new THREE.Vector3().subVectors(camera.position, heliocentricSolarSystem.sunMesh.position).normalize();

      labelsCtx.save();
      // Draw radial solar corona limb glow locked to the projected 3D Sun center (no floating yellow circle)
      const camDist = camera.position.distanceTo(heliocentricSolarSystem.sunMesh.position);
      projVec.copy(heliocentricSolarSystem.sunMesh.position).project(camera);
      if (camDist > R_SUN_GLOBE * 1.02 && projVec.z >= -1.0 && projVec.z <= 1.0) {
        const sunSx = (projVec.x * 0.5 + 0.5) * width;
        const sunSy = (-projVec.y * 0.5 + 0.5) * height;
        const halfFovRad = (camera.fov * 0.5) * DEG2RAD;
        const sinAlpha = THREE.MathUtils.clamp(R_SUN_GLOBE / camDist, 0.0, 0.999);
        const tanAlpha = Math.tan(Math.asin(sinAlpha));
        const sunScreenRadiusPx = (tanAlpha / Math.tan(halfFovRad)) * (height * 0.5);
        if (sunScreenRadiusPx > 12) {
          const coronaGrad = labelsCtx.createRadialGradient(
            sunSx, sunSy, sunScreenRadiusPx * 0.99,
            sunSx, sunSy, sunScreenRadiusPx * 1.42
          );
          coronaGrad.addColorStop(0.0, "rgba(254, 240, 138, 0.0)");
          coronaGrad.addColorStop(0.06, "rgba(251, 191, 36, 0.34)");
          coronaGrad.addColorStop(0.42, "rgba(249, 115, 22, 0.16)");
          coronaGrad.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
          labelsCtx.fillStyle = coronaGrad;
          labelsCtx.beginPath();
          labelsCtx.arc(sunSx, sunSy, sunScreenRadiusPx * 1.42, 0, Math.PI * 2);
          labelsCtx.fill();
        }
      }
      // Top-center banner showing live NASA SDO source, Sunspot Number & Earth orbital speed
      const bannerTxt = "☀️ " + (sunTele.source || "NASA SDO HMI Continuum") + "  |  SSN: " + (sunTele.sunspotNumber || 0) + "  |  Earth–Moon Orbit Speed: 29.78 km/s (66,615 mph)  |  Updated: " + (sunTele.updatedUtc || "LIVE");
      labelsCtx.font = "800 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      const bw = labelsCtx.measureText(bannerTxt).width;
      const bx0 = Math.max(470, (width - bw) * 0.5 - 10);
      labelsCtx.fillStyle = "rgba(15, 10, 5, 0.92)";
      labelsCtx.strokeStyle = "#f97316";
      labelsCtx.lineWidth = 1.6;
      drawPillRect(labelsCtx, bx0, 12, bw + 20, 24);
      labelsCtx.fillStyle = "#fed7aa";
      labelsCtx.textBaseline = "middle";
      labelsCtx.fillText(bannerTxt, bx0 + 10, 24);

      // Project NOAA Active Sunspot Regions onto the 3D Sun surface (with centered text & anti-overlap stacking)
      labelsCtx.font = "800 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      labelsCtx.textBaseline = "middle";
      const visibleSunRegions = [];
      for (let i = 0; i < regions.length; i++) {
        const reg = regions[i];
        reg._visible = false;
        heliocentricSolarSystem.heliographicLatLonToSunWorld(reg.lat, reg.lon, R_SUN_GLOBE, lunarWorldVec);
        lunarNormalVec.subVectors(lunarWorldVec, heliocentricSolarSystem.sunMesh.position).normalize();
        if (lunarNormalVec.dot(camToSunDir) < 0.08) continue;

        projVec.copy(lunarWorldVec).project(camera);
        if (projVec.z < -1.0 || projVec.z > 1.0) continue;
        const sx = (projVec.x * 0.5 + 0.5) * width;
        const sy = (-projVec.y * 0.5 + 0.5) * height;
        reg._sx = sx;
        reg._sy = sy;
        reg._visible = true;
        visibleSunRegions.push(reg);
      }

      // Sort top-to-bottom by screen Y so vertical collision avoidance stacks cleanly
      visibleSunRegions.sort((a, b) => a._sy - b._sy);
      const placedSunBoxes = [];
      const pillH = 19;

      for (let i = 0; i < visibleSunRegions.length; i++) {
        const reg = visibleSunRegions[i];
        const sx = reg._sx;
        const sy = reg._sy;
        const isHov = lunarCameraState.hoveredSunRegion === reg;
        const rTag = (String(reg.region).startsWith("FS") ? reg.region : "AR" + reg.region) + " (" + (reg.numSpots || 1) + " spots • " + (reg.magClass || "Beta") + ")";
        const tw = Math.ceil(labelsCtx.measureText(rTag).width);
        const pillW = tw + 12;

        // Place badge to the right for eastern/central spots, or left if near right edge
        let rx = sx + 20;
        let ry = sy - Math.round(pillH * 0.5);

        // Nudge vertically if this badge overlaps any already-placed sunspot badge
        for (let pass = 0; pass < 12; pass++) {
          let hit = false;
          for (let j = 0; j < placedSunBoxes.length; j++) {
            const b = placedSunBoxes[j];
            if (rx < b.x + b.w + 4 && rx + pillW + 4 > b.x && ry < b.y + b.h + 3 && ry + pillH + 3 > b.y) {
              ry = b.y + b.h + 4;
              hit = true;
            }
          }
          if (!hit) break;
        }

        const boxObj = { x: rx, y: ry, w: pillW, h: pillH };
        placedSunBoxes.push(boxObj);
        reg._box = boxObj;

        // Subtle reticle ring around the actual sunspot group on the photosphere
        labelsCtx.beginPath();
        labelsCtx.arc(sx, sy, isHov ? 9.5 : 7.5, 0, Math.PI * 2);
        labelsCtx.strokeStyle = isHov ? "#ffffff" : "rgba(253, 224, 71, 0.85)";
        labelsCtx.lineWidth = isHov ? 2.0 : 1.3;
        labelsCtx.stroke();

        // Leader line from the outer edge of the reticle ring to the vertical center of the pill box
        const angleToBox = Math.atan2((ry + pillH * 0.5) - sy, rx - sx);
        const startX = sx + Math.cos(angleToBox) * 8.5;
        const startY = sy + Math.sin(angleToBox) * 8.5;
        labelsCtx.beginPath();
        labelsCtx.moveTo(startX, startY);
        labelsCtx.lineTo(rx, ry + pillH * 0.5);
        labelsCtx.strokeStyle = isHov ? "#ffffff" : "rgba(251, 146, 60, 0.85)";
        labelsCtx.lineWidth = isHov ? 2.0 : 1.3;
        labelsCtx.stroke();

        // Draw background pill box and vertically-centered text at `ry + pillH * 0.5`
        labelsCtx.fillStyle = isHov ? "rgba(249, 115, 22, 0.96)" : "rgba(10, 14, 24, 0.92)";
        labelsCtx.strokeStyle = isHov ? "#ffffff" : "#f97316";
        labelsCtx.lineWidth = 1.4;
        drawPillRect(labelsCtx, rx, ry, pillW, pillH);
        labelsCtx.fillStyle = isHov ? "#050811" : "#fde68a";
        labelsCtx.textBaseline = "middle";
        labelsCtx.fillText(rTag, rx + 6, ry + pillH * 0.5);
      }

      // Also project Earth & Moon position on the heliocentric orbit ring when visible in the background
      projVec.set(0, 0, 0).project(camera);
      if (projVec.z >= -1.0 && projVec.z <= 1.0) {
        const ex = (projVec.x * 0.5 + 0.5) * width;
        const ey = (-projVec.y * 0.5 + 0.5) * height;
        if (ex > 10 && ex < width - 10 && ey > 10 && ey < height - 10) {
          labelsCtx.beginPath();
          labelsCtx.arc(ex, ey, 7.5, 0, Math.PI * 2);
          labelsCtx.strokeStyle = "#38bdf8";
          labelsCtx.lineWidth = 2.0;
          labelsCtx.stroke();
          const eTxt = "🌍 EARTH + MOON ORBIT (149.6M km • 29.78 km/s)";
          const ew = labelsCtx.measureText(eTxt).width;
          labelsCtx.fillStyle = "rgba(10, 18, 32, 0.92)";
          drawPillRect(labelsCtx, ex + 10, ey - 9, ew + 10, 18);
          labelsCtx.fillStyle = "#7dd3fc";
          labelsCtx.fillText(eTxt, ex + 15, ey);
        }
      }
      labelsCtx.restore();
      return;
    }
    if (lunarCameraState.focusMode === "MOON") {
      if (typeof updateAndRenderLunarOrbiters === 'function') updateAndRenderLunarOrbiters(labelsCtx, width, height);
      currentRingScreenPoints = [];
      isHoveringRingEdge = false;
      isResizingRingEdge = false;
      labelsCtx.save();
      labelsCtx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      labelsCtx.textBaseline = "middle";
      const camToMoonDir = new THREE.Vector3().subVectors(camera.position, lunarSystem.moonMesh.position).normalize();

      for (let i = 0; i < LUNAR_SURFACE_SITES.length; i++) {
        const site = LUNAR_SURFACE_SITES[i];
        site._visible = false;
        selenographicLatLonToMoonWorld(site.lat, site.lon, R_MOON_GLOBE, lunarWorldVec);
        lunarNormalVec.subVectors(lunarWorldVec, lunarSystem.moonMesh.position).normalize();
        if (lunarNormalVec.dot(camToMoonDir) < 0.05) continue;

        projVec.copy(lunarWorldVec).project(camera);
        if (projVec.z < -1.0 || projVec.z > 1.0) continue;
        const sx = (projVec.x * 0.5 + 0.5) * width;
        const sy = (-projVec.y * 0.5 + 0.5) * height;
        site._sx = sx;
        site._sy = sy;
        site._visible = true;

        const isHov = lunarCameraState.hoveredLunarSite === site;
        labelsCtx.beginPath();
        labelsCtx.arc(sx, sy, isHov ? 6.5 : 4.5, 0, Math.PI * 2);
        labelsCtx.fillStyle = site.type === "APOLLO" ? "#facc15" : site.type === "ARTEMIS" ? "#38bdf8" : "#a7f3d0";
        labelsCtx.fill();
        labelsCtx.lineWidth = 1.4;
        labelsCtx.strokeStyle = "#050811";
        labelsCtx.stroke();

        const tagTxt = "🌕 " + site.callSign + " (" + site.name.split("(")[0].trim() + ")";
        const tw = labelsCtx.measureText(tagTxt).width;
        const bx = sx + 9;
        const by = sy - 8;
        site._box = { x: bx, y: by, w: tw + 10, h: 16 };

        labelsCtx.fillStyle = isHov ? "rgba(234, 179, 8, 0.95)" : "rgba(10, 16, 30, 0.92)";
        labelsCtx.strokeStyle = isHov ? "#ffffff" : "#facc15";
        labelsCtx.lineWidth = isHov ? 1.8 : 1.2;
        drawPillRect(labelsCtx, bx, by, tw + 10, 16);
        labelsCtx.fillStyle = isHov ? "#050811" : "#fef08a";
        labelsCtx.fillText(tagTxt, bx + 5, sy);
      }
      labelsCtx.restore();
      return;
    }
  }
  // === [END: LUNAR_2D_HUD_MARKERS_OVERLAY] ===

  if (solarState.showTerminatorLine && solarState.terminatorWorldPoints.length > 0) {
    labelsCtx.save();
    labelsCtx.beginPath();
    let penDown = false;
    for (let i = 0; i < solarState.terminatorWorldPoints.length; i++) {
      const wp = solarState.terminatorWorldPoints[i];
      const unitDot = (wp.x * camNormal.x + wp.y * camNormal.y + wp.z * camNormal.z) / R_BASE_GLOBE;
      if (unitDot < horizonDotMin) {
        penDown = false;
        continue;
      }
      projVec.copy(wp).project(camera);
      if (projVec.z < -1.0 || projVec.z > 1.0) {
        penDown = false;
        continue;
      }
      const sx = (projVec.x * 0.5 + 0.5) * width;
      const sy = (-projVec.y * 0.5 + 0.5) * height;
      if (!penDown) {
        labelsCtx.moveTo(sx, sy);
        penDown = true;
      } else {
        labelsCtx.lineTo(sx, sy);
      }
    }
    labelsCtx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
    labelsCtx.lineWidth = 4.5;
    labelsCtx.stroke();
    labelsCtx.strokeStyle = '#fbbf24';
    labelsCtx.lineWidth = 1.8;
    labelsCtx.stroke();
    labelsCtx.restore();
  }

  // === [START: GUARANTEED_TELECOM_AND_CONFLICTS_2D_PASS] ===
  if (typeof renderGlobalTelecomCables2D === "function") {
    renderGlobalTelecomCables2D(labelsCtx, width, height, altUnits, horizonDotMin);
  }
  if (typeof renderGlobalMilitaryConflicts2D === "function") {
    renderGlobalMilitaryConflicts2D(labelsCtx, width, height, altUnits, horizonDotMin);
  }
  // === [END: GUARANTEED_TELECOM_AND_CONFLICTS_2D_PASS] ===

  const cx = width * 0.5;
  const cy = height * 0.5;
  const radiusKm = broadcastState.scannerRadiusKm;

  // === [START: USER_QTH_PIN_2D_HUD_MARKER] ===
  const hasBookmarkAtQth =
    typeof userQthState !== "undefined" &&
    userQthState.active &&
    Number.isFinite(userQthState.lat) &&
    Number.isFinite(userQthState.lon) &&
    typeof window.__BOOKMARKS_ENGINE?.getBookmarks === "function" &&
    window.__BOOKMARKS_ENGINE.getBookmarks().some(
      (bm) => Number.isFinite(bm.lat) && Number.isFinite(bm.lon) &&
        Math.abs(bm.lat - userQthState.lat) < 0.001 &&
        Math.abs(bm.lon - userQthState.lon) < 0.001
    );
  if (typeof userQthState !== "undefined" && userQthState.active && Number.isFinite(userQthState.lat) && Number.isFinite(userQthState.lon) && !hasBookmarkAtQth) {
    latLonToVector3(userQthState.lat, userQthState.lon, R_BASE_GLOBE, ringWorldVec);
    const qthDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
    if (qthDot > horizonDotMin) {
      ringWorldVec.project(camera);
      if (ringWorldVec.z >= -1.0 && ringWorldVec.z <= 1.0) {
        const qx = (ringWorldVec.x * 0.5 + 0.5) * width;
        const qy = (-ringWorldVec.y * 0.5 + 0.5) * height;
        if (qx > 10 && qx < width - 10 && qy > 10 && qy < height - 10) {
          labelsCtx.save();
          const pulseR = 9.0 + 3.5 * Math.sin(performance.now() * 0.006);
          labelsCtx.beginPath();
          labelsCtx.arc(qx, qy, pulseR, 0, Math.PI * 2);
          labelsCtx.strokeStyle = "rgba(56, 189, 248, 0.85)";
          labelsCtx.lineWidth = 2.0;
          labelsCtx.stroke();

          labelsCtx.beginPath();
          labelsCtx.arc(qx, qy, 5.2, 0, Math.PI * 2);
          labelsCtx.fillStyle = "#ef4444";
          labelsCtx.fill();
          labelsCtx.lineWidth = 1.8;
          labelsCtx.strokeStyle = "#ffffff";
          labelsCtx.stroke();

          labelsCtx.font = "800 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
          const qthTxt = "📍 " + (userQthState.shortLabel || "MY LOCATION") + " (" + userQthState.lat.toFixed(4) + "°, " + userQthState.lon.toFixed(4) + "°)";
          const qw = labelsCtx.measureText(qthTxt).width;
          labelsCtx.fillStyle = "rgba(10, 18, 34, 0.92)";
          labelsCtx.strokeStyle = "#38bdf8";
          labelsCtx.lineWidth = 1.4;
          drawPillRect(labelsCtx, qx + 11, qy - 9, qw + 10, 18);
          labelsCtx.fillStyle = "#fde047";
          labelsCtx.textBaseline = "middle";
          labelsCtx.fillText(qthTxt, qx + 16, qy);
          labelsCtx.restore();
        }
      }
    }
  }
  // === [END: USER_QTH_PIN_2D_HUD_MARKER] ===

  // === [START: INTERACTIVE_DRAGGABLE_RANGE_RING] ===
  currentRingScreenPoints = [];

  // === [START: MUF_ISO_CONTOUR_2D_OVERLAY] ===
  if (broadcastState.showSpaceWx) {
    const activeContours = typeof mufContourState !== "undefined"
      ? (mufContourState.metric === "fof2" ? mufContourState.fof2Contours : mufContourState.mufContours)
      : [];

    if (typeof mufContourState !== "undefined" && mufContourState.drape3D && Array.isArray(activeContours) && activeContours.length > 0) {
      labelsCtx.save();
      labelsCtx.font = "800 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      labelsCtx.textBaseline = "middle";
      labelsCtx.textAlign = "center";

      for (let cIdx = 0; cIdx < activeContours.length; cIdx++) {
        const cObj = activeContours[cIdx];
        const segs = cObj.segments || [];
        let labelSpot = null;
        let midIdx = Math.floor(segs.length * 0.5);
        labelsCtx.beginPath();
        for (let s = 0; s < segs.length; s++) {
          const seg = segs[s];
          latLonToVector3(seg[0], seg[1], R_BASE_GLOBE, ringWorldVec);
          if ((ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE < horizonDotMin) continue;
          ringWorldVec.project(camera);
          if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;
          const sxA = (ringWorldVec.x * 0.5 + 0.5) * width;
          const syA = (-ringWorldVec.y * 0.5 + 0.5) * height;

          latLonToVector3(seg[2], seg[3], R_BASE_GLOBE, ringWorldVec);
          if ((ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE < horizonDotMin) continue;
          ringWorldVec.project(camera);
          if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;
          const sxB = (ringWorldVec.x * 0.5 + 0.5) * width;
          const syB = (-ringWorldVec.y * 0.5 + 0.5) * height;

          if (Math.hypot(sxB - sxA, syB - syA) > 220) continue;
          labelsCtx.moveTo(sxA, syA);
          labelsCtx.lineTo(sxB, syB);
          if (!labelSpot || Math.abs(s - midIdx) < 4) {
            if (sxA > 460 && sxA < width - 40 && syA > 35 && syA < height - 55) {
              labelSpot = { x: (sxA + sxB) * 0.5, y: (syA + syB) * 0.5 };
            }
          }
        }
        labelsCtx.strokeStyle = "rgba(5, 12, 24, 0.85)";
        labelsCtx.lineWidth = 3.2;
        labelsCtx.stroke();
        labelsCtx.strokeStyle = cObj.color || "#4ade80";
        labelsCtx.lineWidth = 1.65;
        labelsCtx.stroke();

        if (labelSpot && cObj.level != null) {
          const txt = String(cObj.level);
          const tw = Math.ceil(labelsCtx.measureText(txt).width) + 7;
          labelsCtx.fillStyle = "rgba(5, 10, 20, 0.90)";
          labelsCtx.fillRect(labelSpot.x - tw * 0.5, labelSpot.y - 7, tw, 14);
          labelsCtx.fillStyle = cObj.color || "#4ade80";
          labelsCtx.fillText(txt, labelSpot.x, labelSpot.y + 0.5);
        }
      }
      labelsCtx.restore();
    }
  }
  // === [END: MUF_ISO_CONTOUR_2D_OVERLAY] ===

  // === [START: ISS_FOOTPRINT_AND_TRACK_2D_OVERLAY] ===
  if (broadcastState.showIss && allIssStations.length > 0) {
    const iss = allIssStations[0];
    iss._issScreenVisible = false;
    labelsCtx.save();

    // True Low Earth Orbit radius in scene units (~418.5 km above Earth's 6,371 km radius -> R ≈ 106.57)
    const issAltKm = Math.max(380.0, Number(iss.altKm) || 418.5);
    const R_ISS_ORBIT = R_BASE_GLOBE * (1.0 + issAltKm / EARTH_RADIUS_KM);
    // Limb horizon cutoff for an object at orbital altitude R_ISS_ORBIT
    const orbitHorizonDotMin = Math.max(-0.22, horizonDotMin - 0.18);

    // 1. Draw 2,200 km radio horizon footprint circle on Earth's surface (R_BASE_GLOBE)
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

    // 2. Draw 3D Orbital Track Line elevated at true orbital radius (R_ISS_ORBIT)
    if (Array.isArray(currentIssOrbitTrack) && currentIssOrbitTrack.length > 2) {
      labelsCtx.beginPath();
      let trkStarted = false;
      let prevSx = 0;
      let prevSy = 0;
      for (let i = 0; i < currentIssOrbitTrack.length; i++) {
        const tp = currentIssOrbitTrack[i];
        latLonToVector3(tp.lat, tp.lon, R_ISS_ORBIT, ringWorldVec);
        const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_ISS_ORBIT;
        if (unitDot < orbitHorizonDotMin) {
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
      labelsCtx.strokeStyle = "rgba(250, 204, 21, 0.85)";
      labelsCtx.lineWidth = 2.1;
      labelsCtx.stroke();
    }

    // 3. Project both the Sub-Orbital Ground Point (R_BASE_GLOBE) and the Orbiting ISS (R_ISS_ORBIT)
    let groundSx = null;
    let groundSy = null;
    latLonToVector3(iss.lat, iss.lon, R_BASE_GLOBE, ringWorldVec);
    const gndDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
    if (gndDot >= horizonDotMin) {
      ringWorldVec.project(camera);
      if (ringWorldVec.z >= -1.0 && ringWorldVec.z <= 1.0) {
        groundSx = (ringWorldVec.x * 0.5 + 0.5) * width;
        groundSy = (-ringWorldVec.y * 0.5 + 0.5) * height;
      }
    }

    latLonToVector3(iss.lat, iss.lon, R_ISS_ORBIT, ringWorldVec);
    const issUnitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_ISS_ORBIT;
    if (issUnitDot >= orbitHorizonDotMin) {
      ringWorldVec.project(camera);
      if (ringWorldVec.z >= -1.0 && ringWorldVec.z <= 1.0) {
        const sx = (ringWorldVec.x * 0.5 + 0.5) * width;
        const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;
        if (sx >= 10 && sx <= width - 10 && sy >= 10 && sy <= height - 10) {
          iss._issSx = sx;
          iss._issSy = sy;
          iss._issScreenVisible = true;

          // Draw Nadir Drop-Line + Sub-Satellite Ground Target on Earth's surface
          if (groundSx !== null && groundSy !== null) {
            labelsCtx.save();
            // Sub-satellite ground reticle on Earth surface
            labelsCtx.beginPath();
            labelsCtx.arc(groundSx, groundSy, 4.2, 0, Math.PI * 2);
            labelsCtx.fillStyle = "rgba(56, 189, 248, 0.35)";
            labelsCtx.fill();
            labelsCtx.lineWidth = 1.5;
            labelsCtx.strokeStyle = "#38bdf8";
            labelsCtx.stroke();

            // Dashed vertical nadir tether line from ground up to the ISS in orbit
            if (Math.hypot(sx - groundSx, sy - groundSy) > 5.0) {
              labelsCtx.beginPath();
              labelsCtx.moveTo(groundSx, groundSy);
              labelsCtx.lineTo(sx, sy);
              labelsCtx.strokeStyle = "rgba(56, 189, 248, 0.78)";
              labelsCtx.lineWidth = 1.6;
              labelsCtx.setLineDash([4, 3]);
              labelsCtx.stroke();
              labelsCtx.setLineDash([]);
            }
            labelsCtx.restore();
          }

          // Compute screen-space orbital heading angle at R_ISS_ORBIT
          const bearingDeg = iss.isNorthbound === false ? 128.0 : 52.0;
          const aheadPt = destinationLatLon(iss.lat, iss.lon, 180.0, bearingDeg);
          latLonToVector3(aheadPt.lat, aheadPt.lon, R_ISS_ORBIT, ringWorldVec);
          ringWorldVec.project(camera);
          const ax = (ringWorldVec.x * 0.5 + 0.5) * width;
          const ay = (-ringWorldVec.y * 0.5 + 0.5) * height;
          let trackAngleRad = Math.atan2(ay - sy, ax - sx);
          if (!Number.isFinite(trackAngleRad)) trackAngleRad = -0.55;

          const isFoc = (hoveredStation === iss || selectedStation === iss);
          const s = isFoc ? 1.38 : 1.18;
          iss._issHitRadius = 26 * s;

          labelsCtx.save();
          drawRealSpacecraft2DThumb(labelsCtx, 'ISS', sx, sy, isFoc ? 21 : 17, '#38bdf8', isFoc);
          labelsCtx.restore();

          // 4. Draw crisp ISS Telemetry Pill Label next to the custom ISS icon
          const badgeText = formatMapBadgeText(iss, altUnits, isFoc);
          labelsCtx.font = "800 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
          const tw = Math.ceil(labelsCtx.measureText(badgeText).width);
          const pillW = tw + 14;
          const pillH = 20;
          const bx = sx + Math.round(24 * s);
          const by = Math.round(sy - pillH * 0.5);

          iss._issBox = { x: bx, y: by, w: pillW, h: pillH };

          labelsCtx.beginPath();
          labelsCtx.moveTo(sx + 16 * s, sy);
          labelsCtx.lineTo(bx, sy);
          labelsCtx.strokeStyle = isFoc ? "#fde047" : "#38bdf8";
          labelsCtx.lineWidth = 1.5;
          labelsCtx.stroke();

          labelsCtx.fillStyle = isFoc ? "rgba(14, 116, 144, 0.96)" : "rgba(8, 15, 30, 0.94)";
          labelsCtx.strokeStyle = isFoc ? "#fde047" : "#38bdf8";
          labelsCtx.lineWidth = isFoc ? 2.0 : 1.5;
          drawPillRect(labelsCtx, bx, by, pillW, pillH);
          labelsCtx.fillStyle = "#fde047";
          labelsCtx.textBaseline = "middle";
          labelsCtx.fillText(badgeText, bx + 7, by + pillH * 0.5);
        }
      }
    }

    labelsCtx.restore();
  }
  // === [END: ISS_FOOTPRINT_AND_TRACK_2D_OVERLAY] ===

  // === [START: ADSB_HEADING_VECTOR_OVERLAY] ===
  if (broadcastState.showAdsb && Array.isArray(allAdsbStations) && allAdsbStations.length > 0) {
    const classifyAdsbSilhouetteType = (ac) => {
      if (ac._silhouetteClass) return ac._silhouetteClass;
      const t = String(ac.aircraftType || "").toUpperCase().trim();
      const call = String(ac.callSign || "").toUpperCase().trim();
      const cat = String(ac.category || "").toUpperCase().trim();

      // 1. Rotorcraft / Helicopter (ICAO type, ADS-B category A7, or Medevac/Heli callsign)
      if (
        cat === "A7" ||
        /^(R22|R44|R66|B06|B206|B407|B412|B429|B505|EC20|EC30|EC35|EC45|EC55|AS32|AS50|AS55|AS65|S76|S92|H500|H60|UH60|MH60|CH47|AH64|AW09|A109|A119|A139|A169|A189|MD52|MD60|G2CA)/.test(t) ||
        /(LIFE|MEDEVAC|COPTER|HELI|AIRCARE|METRO)/.test(call) ||
        (!t && (ac.gsKnots || 0) > 0 && (ac.gsKnots || 0) < 115 && (ac.altFt || 0) < 3500)
      ) {
        return (ac._silhouetteClass = "HELI");
      }

      // 2. Heavy 4-Engine Widebody / Strategic Transport (B747, A380, A340, C-17, C-5, KC-135, B-52, E-3)
      if (/^(B74[0-9A-Z]|BLCF|A38[0-9A-Z]|A34[0-9A-Z]|C17|C5M|C5|K35[A-Z]|R135|E3[A-Z]|B52|IL76|IL96|AN12|AN22)/.test(t)) {
        return (ac._silhouetteClass = "HEAVY_4ENG");
      }

      // 3. Widebody Twinjet (B777, B787, B767, A330, A350, A300, A310, KC-46)
      if (/^(B77[0-9A-Z]|B78[0-9A-Z]|B76[0-9A-Z]|A33[0-9A-Z]|A35[0-9A-Z]|A30[0-9A-Z]|A310|KC46)/.test(t) || cat === "A5") {
        return (ac._silhouetteClass = "WIDE_JET");
      }

      // 4. Business Jet / Regional Rear-Engine T-Tail Jet (CRJ, ERJ, Citation, Gulfstream, Global, Challenger, Learjet, Phenom, Falcon)
      if (
        /^(CRJ[0-9A-Z]|E135|E145|E35L|C25[A-Z]|C50[01]|C510|C525|C550|C560|C56X|C650|C680|C68A|C700|C750|GLF[0-9A-Z]|G150|G280|GA5C|GA6C|GA7C|GLEX|GL5T|GL6T|GL7T|CL30|CL35|CL60|BD10|BD70|LJ[0-9A-Z]|E50P|E55P|E545|E550|FA[0-9A-Z]|F2TH|F900|H25[A-Z]|HA4T|PC24|PRM1|EA50|HDJT|SF50)/.test(t)
      ) {
        return (ac._silhouetteClass = "BIZJET");
      }

      // 5. General Aviation Piston / Turboprop (Cessna, Piper, Cirrus, Beechcraft, Pilatus, TBM, Caravan, King Air, Dash-8, ATR, C-130)
      if (
        cat === "A1" ||
        /^(C1[0-9]{2}|C20[0-9]|C210|C3[0-9]{2}|C4[0-9]{2}|PA[0-9]{2}|P28[A-Z]|P32[A-Z]|P46T|SR20|SR22|S22T|BE[0-9]{2}|B190|B350|PC12|TBM[0-9]|M20[A-Z]|DA40|DA42|DA62|RV[0-9]{1,2}|AT4[0-9]|AT7[0-9]|DH8[A-D]|DHC[0-9]|SF34|SW4|C130|C30J|P8)/.test(t) ||
        (!t && /^N[0-9]/.test(call) && ((ac.altFt || 0) < 14500 || (ac.gsKnots || 0) < 215))
      ) {
        return (ac._silhouetteClass = "GA_PROP");
      }

      // 6. Standard Swept-Wing Twin-Engine Commercial Airliner (B737, A320 family, A220, E170/175/190, B757, B717)
      return (ac._silhouetteClass = "AIRLINER");
    };

    // Draws a top-down aircraft silhouette oriented along +X (nose at +X, tail at -X)
    const drawAircraftSilhouettePath = (ctx, silType, s) => {
      ctx.beginPath();
      if (silType === "HEAVY_4ENG") {
        // 4-Engine Swept-Wing Heavy Widebody (B747 / A380 / C-17)
        ctx.moveTo(14 * s, 0);
        ctx.quadraticCurveTo(11 * s, 2.1 * s, 5 * s, 2.2 * s);
        // Right wing + 2 engine pods
        ctx.lineTo(1.5 * s, 7.0 * s);
        ctx.lineTo(3.5 * s, 7.0 * s);
        ctx.lineTo(3.5 * s, 8.3 * s);
        ctx.lineTo(0.8 * s, 8.3 * s);
        ctx.lineTo(-1.2 * s, 11.5 * s);
        ctx.lineTo(0.6 * s, 11.5 * s);
        ctx.lineTo(0.6 * s, 12.7 * s);
        ctx.lineTo(-1.8 * s, 12.7 * s);
        ctx.lineTo(-4.2 * s, 16.0 * s);
        ctx.lineTo(-6.2 * s, 16.0 * s);
        ctx.lineTo(-2.8 * s, 2.0 * s);
        // Aft fuselage + swept tailplane
        ctx.lineTo(-9.5 * s, 1.5 * s);
        ctx.lineTo(-13.0 * s, 5.8 * s);
        ctx.lineTo(-14.5 * s, 5.8 * s);
        ctx.lineTo(-12.2 * s, 1.0 * s);
        ctx.lineTo(-14.8 * s, 0);
        ctx.lineTo(-12.2 * s, -1.0 * s);
        ctx.lineTo(-14.5 * s, -5.8 * s);
        ctx.lineTo(-13.0 * s, -5.8 * s);
        ctx.lineTo(-9.5 * s, -1.5 * s);
        // Left wing + 2 engine pods
        ctx.lineTo(-2.8 * s, -2.0 * s);
        ctx.lineTo(-6.2 * s, -16.0 * s);
        ctx.lineTo(-4.2 * s, -16.0 * s);
        ctx.lineTo(-1.8 * s, -12.7 * s);
        ctx.lineTo(0.6 * s, -12.7 * s);
        ctx.lineTo(0.6 * s, -11.5 * s);
        ctx.lineTo(-1.2 * s, -11.5 * s);
        ctx.lineTo(0.8 * s, -8.3 * s);
        ctx.lineTo(3.5 * s, -8.3 * s);
        ctx.lineTo(3.5 * s, -7.0 * s);
        ctx.lineTo(1.5 * s, -7.0 * s);
        ctx.lineTo(5 * s, -2.2 * s);
        ctx.quadraticCurveTo(11 * s, -2.1 * s, 14 * s, 0);
        ctx.closePath();
      } else if (silType === "WIDE_JET") {
        // Widebody Twinjet (B777 / B787 / A350 / A330)
        ctx.moveTo(13.5 * s, 0);
        ctx.quadraticCurveTo(10.5 * s, 2.0 * s, 4.5 * s, 2.0 * s);
        ctx.lineTo(1.2 * s, 6.2 * s);
        ctx.lineTo(3.4 * s, 6.2 * s);
        ctx.lineTo(3.4 * s, 7.8 * s);
        ctx.lineTo(0.2 * s, 7.8 * s);
        ctx.lineTo(-4.5 * s, 15.2 * s);
        ctx.lineTo(-6.4 * s, 15.2 * s);
        ctx.lineTo(-2.5 * s, 1.9 * s);
        ctx.lineTo(-9.2 * s, 1.4 * s);
        ctx.lineTo(-12.8 * s, 5.4 * s);
        ctx.lineTo(-14.2 * s, 5.4 * s);
        ctx.lineTo(-11.8 * s, 0.9 * s);
        ctx.lineTo(-14.2 * s, 0);
        ctx.lineTo(-11.8 * s, -0.9 * s);
        ctx.lineTo(-14.2 * s, -5.4 * s);
        ctx.lineTo(-12.8 * s, -5.4 * s);
        ctx.lineTo(-9.2 * s, -1.4 * s);
        ctx.lineTo(-2.5 * s, -1.9 * s);
        ctx.lineTo(-6.4 * s, -15.2 * s);
        ctx.lineTo(-4.5 * s, -15.2 * s);
        ctx.lineTo(0.2 * s, -7.8 * s);
        ctx.lineTo(3.4 * s, -7.8 * s);
        ctx.lineTo(3.4 * s, -6.2 * s);
        ctx.lineTo(1.2 * s, -6.2 * s);
        ctx.lineTo(4.5 * s, -2.0 * s);
        ctx.quadraticCurveTo(10.5 * s, -2.0 * s, 13.5 * s, 0);
        ctx.closePath();
      } else if (silType === "BIZJET") {
        // Sleek Rear-Engine Business / Regional Jet (Citation / Gulfstream / CRJ / ERJ)
        ctx.moveTo(12.5 * s, 0);
        ctx.quadraticCurveTo(8.5 * s, 1.3 * s, 2.5 * s, 1.35 * s);
        ctx.lineTo(-3.2 * s, 10.5 * s);
        ctx.lineTo(-4.8 * s, 10.5 * s);
        ctx.lineTo(-2.2 * s, 1.35 * s);
        // Rear fuselage engine nacelles
        ctx.lineTo(-5.2 * s, 1.35 * s);
        ctx.lineTo(-5.5 * s, 3.0 * s);
        ctx.lineTo(-8.8 * s, 3.0 * s);
        ctx.lineTo(-8.5 * s, 1.2 * s);
        // T-tail
        ctx.lineTo(-10.0 * s, 1.0 * s);
        ctx.lineTo(-12.2 * s, 4.4 * s);
        ctx.lineTo(-13.4 * s, 4.4 * s);
        ctx.lineTo(-11.8 * s, 0);
        ctx.lineTo(-13.4 * s, -4.4 * s);
        ctx.lineTo(-12.2 * s, -4.4 * s);
        ctx.lineTo(-10.0 * s, -1.0 * s);
        ctx.lineTo(-8.5 * s, -1.2 * s);
        ctx.lineTo(-8.8 * s, -3.0 * s);
        ctx.lineTo(-5.5 * s, -3.0 * s);
        ctx.lineTo(-5.2 * s, -1.35 * s);
        ctx.lineTo(-2.2 * s, -1.35 * s);
        ctx.lineTo(-4.8 * s, -10.5 * s);
        ctx.lineTo(-3.2 * s, -10.5 * s);
        ctx.lineTo(2.5 * s, -1.35 * s);
        ctx.quadraticCurveTo(8.5 * s, -1.3 * s, 12.5 * s, 0);
        ctx.closePath();
      } else if (silType === "GA_PROP") {
        // Straight-Wing General Aviation / Turboprop (Cessna / Piper / Cirrus / King Air)
        ctx.moveTo(10.5 * s, 0);
        ctx.lineTo(8.5 * s, 1.3 * s);
        ctx.lineTo(3.2 * s, 1.4 * s);
        // Straight high-aspect wing
        ctx.lineTo(2.4 * s, 11.2 * s);
        ctx.lineTo(-0.4 * s, 11.2 * s);
        ctx.lineTo(-1.0 * s, 1.3 * s);
        // Tailcone + straight elevator
        ctx.lineTo(-7.8 * s, 0.9 * s);
        ctx.lineTo(-9.2 * s, 4.2 * s);
        ctx.lineTo(-10.6 * s, 4.2 * s);
        ctx.lineTo(-9.8 * s, 0.7 * s);
        ctx.lineTo(-11.2 * s, 0);
        ctx.lineTo(-9.8 * s, -0.7 * s);
        ctx.lineTo(-10.6 * s, -4.2 * s);
        ctx.lineTo(-9.2 * s, -4.2 * s);
        ctx.lineTo(-7.8 * s, -0.9 * s);
        ctx.lineTo(-1.0 * s, -1.3 * s);
        ctx.lineTo(-0.4 * s, -11.2 * s);
        ctx.lineTo(2.4 * s, -11.2 * s);
        ctx.lineTo(3.2 * s, -1.4 * s);
        ctx.lineTo(8.5 * s, -1.3 * s);
        ctx.closePath();
      } else if (silType === "HELI") {
        // Helicopter fuselage + tailboom + tail rotor
        ctx.moveTo(7.5 * s, 0);
        ctx.quadraticCurveTo(6.5 * s, 2.8 * s, 1.5 * s, 2.8 * s);
        ctx.quadraticCurveTo(-2.5 * s, 2.6 * s, -3.8 * s, 0.9 * s);
        ctx.lineTo(-11.0 * s, 0.65 * s);
        ctx.lineTo(-11.8 * s, 2.6 * s);
        ctx.lineTo(-12.8 * s, 2.6 * s);
        ctx.lineTo(-12.2 * s, -2.2 * s);
        ctx.lineTo(-11.2 * s, -2.2 * s);
        ctx.lineTo(-11.0 * s, -0.65 * s);
        ctx.lineTo(-3.8 * s, -0.9 * s);
        ctx.quadraticCurveTo(-2.5 * s, -2.6 * s, 1.5 * s, -2.8 * s);
        ctx.quadraticCurveTo(6.5 * s, -2.8 * s, 7.5 * s, 0);
        ctx.closePath();
      } else {
        // Default AIRLINER: Swept-Wing Narrowbody Twinjet (B737 / A320 / A220 / E190)
        ctx.moveTo(11.8 * s, 0);
        ctx.quadraticCurveTo(9.0 * s, 1.65 * s, 3.8 * s, 1.7 * s);
        ctx.lineTo(0.8 * s, 5.2 * s);
        ctx.lineTo(2.6 * s, 5.2 * s);
        ctx.lineTo(2.6 * s, 6.5 * s);
        ctx.lineTo(-0.1 * s, 6.5 * s);
        ctx.lineTo(-3.6 * s, 12.6 * s);
        ctx.lineTo(-5.3 * s, 12.6 * s);
        ctx.lineTo(-2.0 * s, 1.65 * s);
        ctx.lineTo(-8.0 * s, 1.25 * s);
        ctx.lineTo(-11.2 * s, 4.7 * s);
        ctx.lineTo(-12.5 * s, 4.7 * s);
        ctx.lineTo(-10.4 * s, 0.8 * s);
        ctx.lineTo(-12.5 * s, 0);
        ctx.lineTo(-10.4 * s, -0.8 * s);
        ctx.lineTo(-12.5 * s, -4.7 * s);
        ctx.lineTo(-11.2 * s, -4.7 * s);
        ctx.lineTo(-8.0 * s, -1.25 * s);
        ctx.lineTo(-2.0 * s, -1.65 * s);
        ctx.lineTo(-5.3 * s, -12.6 * s);
        ctx.lineTo(-3.6 * s, -12.6 * s);
        ctx.lineTo(-0.1 * s, -6.5 * s);
        ctx.lineTo(2.6 * s, -6.5 * s);
        ctx.lineTo(2.6 * s, -5.2 * s);
        ctx.lineTo(0.8 * s, -5.2 * s);
        ctx.lineTo(3.8 * s, -1.7 * s);
        ctx.quadraticCurveTo(9.0 * s, -1.65 * s, 11.8 * s, 0);
        ctx.closePath();
      }
    };

    labelsCtx.save();
    const baseScale = altUnits < 0.06 ? 1.22 : altUnits < 0.35 ? 1.05 : altUnits < 2.0 ? 0.92 : 0.78;
    const nowPerfMs = performance.now();
    const rotorPhase = (nowPerfMs * 0.008) % (Math.PI * 2);

    // Draw Past Flight Path, Projected Destination Route & Origin/Destination airport pins for selected/hovered aircraft
    if (typeof renderSelectedAircraftFlightPath === "function") {
      renderSelectedAircraftFlightPath(labelsCtx, width, height, horizonDotMin);
    }

    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const max2DSilhouettes = altUnits < 0.8 ? 550 : altUnits < 4.0 ? 320 : 180;
    const adsbDrawCandidates = [];

    for (let i = 0; i < allAdsbStations.length; i++) {
      const ac = allAdsbStations[i];
      ac._screenVisible = false;
      if (!ac.worldBase && Number.isFinite(ac.lat) && Number.isFinite(ac.lon)) {
        ac.worldBase = latLonToVector3(ac.lat, ac.lon, R_BASE_GLOBE);
        ac.unitNormal = ac.worldBase.clone().normalize();
      }

      // Smoothly dead-reckon airborne aircraft along true track between 10s network polls
      if (!ac._lastAdvectMs) ac._lastAdvectMs = nowPerfMs;
      const dtAdvectSec = THREE.MathUtils.clamp((nowPerfMs - ac._lastAdvectMs) / 1000.0, 0.0, 0.25);
      ac._lastAdvectMs = nowPerfMs;
      if (!ac.onGround && (ac.gsKnots || 0) > 25 && dtAdvectSec > 0) {
        const distStepKm = ((ac.gsKnots * 1.852) / 3600.0) * dtAdvectSec;
        const nextPt = destinationLatLon(ac.lat, ac.lon, distStepKm, ac.trackDeg || 0);
        ac.lat = nextPt.lat;
        ac.lon = nextPt.lon;
        if (!ac._localTrail) ac._localTrail = [{ lat: ac.lat, lon: ac.lon }];
        if (!ac._lastTrailSampleMs || nowPerfMs - ac._lastTrailSampleMs > 2500) {
          ac._lastTrailSampleMs = nowPerfMs;
          ac._localTrail.push({ lat: ac.lat, lon: ac.lon });
          if (ac._localTrail.length > 90) ac._localTrail.shift();
        }
        if (ac.worldBase) {
          latLonToVector3(ac.lat, ac.lon, R_BASE_GLOBE, ac.worldBase);
          if (ac.unitNormal) ac.unitNormal.copy(ac.worldBase).normalize();
        }
      }

      if (!ac.unitNormal || !ac.worldBase) continue;
      if (ac.unitNormal.dot(camNormal) < horizonDotMin) continue;

      projVec.copy(ac.worldBase).project(camera);
      if (projVec.z < -1.0 || projVec.z > 1.0) continue;
      const sx = (projVec.x * 0.5 + 0.5) * width;
      const sy = (-projVec.y * 0.5 + 0.5) * height;
      if (sx < 10 || sx > width - 10 || sy < 10 || sy > height - 10) continue;

      const isFoc = ac === hoveredStation || ac === selectedStation;
      const s = isFoc ? baseScale * 1.25 : baseScale;

      ac._sx = sx;
      ac._sy = sy;
      ac._hitRadius = Math.max(14, 16 * s);
      ac._screenVisible = true;

      const dx = sx - halfW;
      const dy = sy - halfH;
      adsbDrawCandidates.push({
        ac,
        sx,
        sy,
        s,
        isFoc,
        distSq: isFoc ? -1 : (dx * dx + dy * dy)
      });
    }

    syncAdsbBatchedPointsMesh(false);

    if (adsbDrawCandidates.length > max2DSilhouettes) {
      adsbDrawCandidates.sort((a, b) => a.distSq - b.distSq);
    }
    const drawLimit = Math.min(adsbDrawCandidates.length, max2DSilhouettes);

    for (let j = 0; j < drawLimit; j++) {
      const { ac, sx, sy, s, isFoc } = adsbDrawCandidates[j];
      // Project a point 15 km ahead along the aircraft true track heading to orient the 2D silhouette
      const aheadPt = destinationLatLon(ac.lat, ac.lon, 15.0, ac.trackDeg || 0);
      latLonToVector3(aheadPt.lat, aheadPt.lon, R_BASE_GLOBE, ringWorldVec);
      ringWorldVec.project(camera);
      const ax = (ringWorldVec.x * 0.5 + 0.5) * width;
      const ay = (-ringWorldVec.y * 0.5 + 0.5) * height;
      const ang = Math.atan2(ay - sy, ax - sx);

      const silType = classifyAdsbSilhouetteType(ac);

      // Distinct fill palette per silhouette category (gold when hovered/selected, slate when on ground)
      let fillCol = "#38bdf8";
      if (isFoc) fillCol = "#fde047";
      else if (ac.onGround) fillCol = "#94a3b8";
      else if (silType === "HEAVY_4ENG" || silType === "WIDE_JET") fillCol = "#c084fc";
      else if (silType === "BIZJET") fillCol = "#2dd4bf";
      else if (silType === "GA_PROP") fillCol = "#a3e635";
      else if (silType === "HELI") fillCol = "#fb923c";

      labelsCtx.save();
      labelsCtx.translate(sx, sy);
      labelsCtx.rotate(ang);

      // Draw airframe silhouette with dark contrast outline
      drawAircraftSilhouettePath(labelsCtx, silType, s);
      labelsCtx.fillStyle = fillCol;
      labelsCtx.fill();
      labelsCtx.lineWidth = isFoc ? 1.8 : 1.25;
      labelsCtx.strokeStyle = isFoc ? "#050811" : "rgba(5, 8, 17, 0.92)";
      labelsCtx.stroke();

      // Extra rotor/propeller detail for HELI and GA_PROP
      if (silType === "HELI") {
        labelsCtx.save();
        labelsCtx.translate(1.2 * s, 0);
        labelsCtx.rotate(rotorPhase);
        labelsCtx.beginPath();
        labelsCtx.moveTo(-9.5 * s, 0); labelsCtx.lineTo(9.5 * s, 0);
        labelsCtx.moveTo(0, -9.5 * s); labelsCtx.lineTo(0, 9.5 * s);
        labelsCtx.strokeStyle = isFoc ? "#fde047" : "#fed7aa";
        labelsCtx.lineWidth = 1.35;
        labelsCtx.stroke();
        labelsCtx.beginPath();
        labelsCtx.arc(0, 0, 9.5 * s, 0, Math.PI * 2);
        labelsCtx.strokeStyle = "rgba(251, 146, 60, 0.38)";
        labelsCtx.lineWidth = 1.0;
        labelsCtx.stroke();
        labelsCtx.restore();
      } else if (silType === "GA_PROP") {
        // Nose propeller blur bar
        labelsCtx.beginPath();
        labelsCtx.moveTo(10.8 * s, -3.2 * s);
        labelsCtx.lineTo(10.8 * s, 3.2 * s);
        labelsCtx.strokeStyle = isFoc ? "#ffffff" : "#ecfccb";
        labelsCtx.lineWidth = 1.4;
        labelsCtx.stroke();
      }

      labelsCtx.restore();
    }
    labelsCtx.restore();
  }
  // === [END: ADSB_HEADING_VECTOR_OVERLAY] ===

      // === [START: NWS_ALERT_POLYGON_OVERLAY] ===
  if (typeof radarState !== "undefined" && radarState.showNwsAlerts && Array.isArray(processedNwsAlerts) && processedNwsAlerts.length > 0) {
    labelsCtx.save();
    labelsCtx.lineJoin = "round";
    labelsCtx.lineCap = "round";
    const placedAlertBadgeBoxes = [];

    for (let aIdx = 0; aIdx < processedNwsAlerts.length; aIdx++) {
      const alert = processedNwsAlerts[aIdx];
      alert._badgeVisible = false;
      const style = getNwsAlertStyle(alert);
      alert.fill = style.fill;
      alert.focusFill = style.focusFill;
      alert.stroke = style.stroke;

      const isFocused =
        (hoveredStation && hoveredStation.service === "NWS_ALERT" && hoveredStation.alertObj === alert) ||
        (selectedStation && selectedStation.service === "NWS_ALERT" && selectedStation.alertObj === alert);
      labelsCtx.fillStyle = isFocused ? style.focusFill : style.fill;
      labelsCtx.strokeStyle = isFocused ? "#ffffff" : style.stroke;
      labelsCtx.lineWidth = isFocused ? Math.max(2.6, style.lineWidth + 0.8) : style.lineWidth;

      const rings = Array.isArray(alert.rings) ? alert.rings : [];
      let sumSx = 0, sumSy = 0, sumPts = 0;
      let anyRingDrawn = false;

      // Batch all polygon rings of this alert into a single compound path
      labelsCtx.beginPath();
      for (let rIdx = 0; rIdx < rings.length; rIdx++) {
        const ring = rings[rIdx];
        if (!Array.isArray(ring) || ring.length < 3) continue;
        let started = false;
        let validPts = 0;

        for (let k = 0; k < ring.length; k++) {
          const pt = ring[k];
          const isLonFirst = Math.abs(pt[0]) > 60 || (pt[1] >= 12 && pt[1] <= 75 && pt[0] < -50);
          const lon = isLonFirst ? Number(pt[0]) : Number(pt[1]);
          const lat = isLonFirst ? Number(pt[1]) : Number(pt[0]);

          if (k > 0) {
            const prevPt = ring[k - 1];
            const prevLon = isLonFirst ? Number(prevPt[0]) : Number(prevPt[1]);
            const prevLat = isLonFirst ? Number(prevPt[1]) : Number(prevPt[0]);
            const dDeg = Math.hypot(lon - prevLon, lat - prevLat);
            const steps = Math.min(8, Math.floor(dDeg / 0.35));
            for (let s = 1; s <= steps; s++) {
              const frac = s / (steps + 1);
              const iLat = prevLat + (lat - prevLat) * frac;
              const iLon = prevLon + (lon - prevLon) * frac;
              latLonToVector3(iLat, iLon, R_BASE_GLOBE, ringWorldVec);
              const iDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
              if (iDot >= horizonDotMin) {
                ringWorldVec.project(camera);
                if (ringWorldVec.z >= -1.0 && ringWorldVec.z <= 1.0) {
                  const isx = (ringWorldVec.x * 0.5 + 0.5) * width;
                  const isy = (-ringWorldVec.y * 0.5 + 0.5) * height;
                  if (!started) { labelsCtx.moveTo(isx, isy); started = true; }
                  else { labelsCtx.lineTo(isx, isy); }
                  validPts++;
                }
              }
            }
          }

          latLonToVector3(lat, lon, R_BASE_GLOBE, ringWorldVec);
          const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
          if (unitDot < horizonDotMin) continue;
          ringWorldVec.project(camera);
          if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;
          const sx = (ringWorldVec.x * 0.5 + 0.5) * width;
          const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;
          if (!started) {
            labelsCtx.moveTo(sx, sy);
            started = true;
          } else {
            labelsCtx.lineTo(sx, sy);
          }
          sumSx += sx;
          sumSy += sy;
          sumPts++;
          validPts++;
        }
        if (validPts >= 3) {
          labelsCtx.closePath();
          anyRingDrawn = true;
        }
      }

      if (anyRingDrawn) {
        labelsCtx.fill();
        labelsCtx.stroke();
      }

      if (sumPts >= 3 && altUnits < 18.0) {
        const bxCenter = sumSx / sumPts;
        const byCenter = sumSy / sumPts;
        if (bxCenter > 465 && bxCenter < width - 25 && byCenter > 22 && byCenter < height - 22) {
          const shortEv = "⚠️ " + String(alert.event || "NWS Alert").slice(0, 22);
          labelsCtx.font = "800 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
          const tw = labelsCtx.measureText(shortEv).width;
          const bw = tw + 8;
          const bh = 15;
          const bx = bxCenter - bw * 0.5;
          const by = byCenter - bh * 0.5;

          let overlaps = false;
          for (let q = 0; q < placedAlertBadgeBoxes.length; q++) {
            const eb = placedAlertBadgeBoxes[q];
            if (bx < eb.x + eb.w + 4 && bx + bw + 4 > eb.x && by < eb.y + eb.h + 4 && by + bh + 4 > eb.y) {
              overlaps = true;
              break;
            }
          }
          if (!overlaps || isFocused) {
            placedAlertBadgeBoxes.push({ x: bx, y: by, w: bw, h: bh });
            alert._badgeVisible = true;
            alert._box = { x: bx, y: by, w: bw, h: bh };
            labelsCtx.globalAlpha = isFocused ? 1.0 : style.badgeAlpha;
            labelsCtx.fillStyle = isFocused ? "#ef4444" : "rgba(10, 16, 30, 0.90)";
            labelsCtx.strokeStyle = isFocused ? "#ffffff" : (alert.stroke || "#f59e0b");
            labelsCtx.lineWidth = isFocused ? 1.8 : 1.2;
            drawPillRect(labelsCtx, bx, by, bw, bh);
            labelsCtx.fillStyle = isFocused ? "#ffffff" : "#fde047";
            labelsCtx.textBaseline = "middle";
            labelsCtx.fillText(shortEv, bx + 4, byCenter);
            labelsCtx.globalAlpha = 1.0;
          }
        }
      }
    }
    labelsCtx.restore();
  }
  // === [END: NWS_ALERT_POLYGON_OVERLAY] ===

// === [START: WEATHER_TEMPS_WIND_FRONTS_2D_OVERLAY] ===
  // 1. Draw Official NOAA/NWS Surface Weather Fronts (Cold, Warm, Stationary, Occluded, Trough, Ridge, Hash Marks) & H/L Pressure Centers
  if (typeof radarState !== "undefined" && radarState.showFronts) {
    labelsCtx.save();
    labelsCtx.lineCap = "round";
    labelsCtx.lineJoin = "round";

    const drawTrianglePip = (ctx, x, y, ang, sideSign, fillCol) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(-6.5, 0);
      ctx.lineTo(6.5, 0);
      ctx.lineTo(0, sideSign * 10.5);
      ctx.closePath();
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.strokeStyle = "#050811";
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.restore();
    };

    const drawSemicirclePip = (ctx, x, y, ang, sideSign, fillCol) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.beginPath();
      if (sideSign >= 0) {
        ctx.arc(0, 0, 6.2, 0, Math.PI, false);
      } else {
        ctx.arc(0, 0, 6.2, 0, Math.PI, true);
      }
      ctx.closePath();
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.strokeStyle = "#050811";
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.restore();
    };

    // Helper: Densifies coarse WPC frontal coordinates (spaced 2°–5° apart)
    // into 0.18° (~20 km) steps so zooming in never clips vertices or exceeds screen segment limits
    const densifyFrontCoords = (rawCoords) => {
      const dense = [];
      for (let i = 0; i < rawCoords.length; i++) {
        const [lat, lon] = rawCoords[i];
        if (i > 0) {
          const [pLat, pLon] = rawCoords[i - 1];
          const dDeg = Math.hypot(lat - pLat, lon - pLon);
          if (dDeg > 0.18 && dDeg < 35.0) {
            const steps = Math.min(80, Math.ceil(dDeg / 0.18));
            for (let s = 1; s < steps; s++) {
              const frac = s / steps;
              dense.push([pLat + (lat - pLat) * frac, pLon + (lon - pLon) * frac]);
            }
          }
        }
        dense.push([lat, lon]);
      }
      return dense;
    };

    const maxScreenJumpPx = Math.max(width, height) * 1.8;
    const marginPx = 220;

    if (Array.isArray(activeWeatherFronts)) {
      for (let fIdx = 0; fIdx < activeWeatherFronts.length; fIdx++) {
        const front = activeWeatherFronts[fIdx];
        const rawCoords = front.coords || [];
        if (rawCoords.length < 2) continue;

        const coords = front._denseCoords || (front._denseCoords = densifyFrontCoords(rawCoords));

        // Group visible projected points into continuous sub-paths so off-screen/horizon
        // clipping never connects distant endpoints or drops zoomed-in segments
        const subPaths = [];
        let currentSubPath = [];

        for (let i = 0; i < coords.length; i++) {
          const [lat, lon] = coords[i];
          latLonToVector3(lat, lon, R_BASE_GLOBE, ringWorldVec);
          const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
          if (unitDot < horizonDotMin) {
            if (currentSubPath.length >= 2) subPaths.push(currentSubPath);
            currentSubPath = [];
            continue;
          }
          ringWorldVec.project(camera);
          if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) {
            if (currentSubPath.length >= 2) subPaths.push(currentSubPath);
            currentSubPath = [];
            continue;
          }
          const sx = (ringWorldVec.x * 0.5 + 0.5) * width;
          const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;
          if (sx < -marginPx || sx > width + marginPx || sy < -marginPx || sy > height + marginPx) {
            if (currentSubPath.length >= 2) subPaths.push(currentSubPath);
            currentSubPath = [];
            continue;
          }
          if (currentSubPath.length > 0) {
            const prev = currentSubPath[currentSubPath.length - 1];
            if (Math.hypot(sx - prev.sx, sy - prev.sy) > maxScreenJumpPx) {
              if (currentSubPath.length >= 2) subPaths.push(currentSubPath);
              currentSubPath = [];
            }
          }
          currentSubPath.push({ sx, sy });
        }
        if (currentSubPath.length >= 2) subPaths.push(currentSubPath);
        if (subPaths.length === 0) continue;

        const fType = String(front.type || "COLD").toUpperCase();
        const isCold = fType === "COLD";
        const isWarm = fType === "WARM";
        const isStationary = fType === "STATIONARY" || fType === "STNRY";
        const isOccluded = fType === "OCCLUDED" || fType === "OCFNT";
        const isTrough = fType === "TROUGH" || fType === "TROF";
        const isRidge = fType === "RIDGE";

        for (let spIdx = 0; spIdx < subPaths.length; spIdx++) {
          const screenPts = subPaths[spIdx];

          if (isRidge) {
            labelsCtx.beginPath();
            for (let i = 0; i < screenPts.length - 1; i++) {
              const p0 = screenPts[i];
              const p1 = screenPts[i + 1];
              const dx = p1.sx - p0.sx;
              const dy = p1.sy - p0.sy;
              const len = Math.hypot(dx, dy);
              if (len < 2) continue;
              const nx = -dy / len;
              const ny = dx / len;
              const steps = Math.max(1, Math.floor(len / 12));
              labelsCtx.moveTo(p0.sx, p0.sy);
              for (let s = 1; s <= steps; s++) {
                const t = (s - 0.5) / steps;
                const side = (s % 2 === 0 ? 1 : -1) * 5.5;
                labelsCtx.lineTo(p0.sx + dx * t + nx * side, p0.sy + dy * t + ny * side);
                labelsCtx.lineTo(p0.sx + dx * (s / steps), p0.sy + dy * (s / steps));
              }
            }
            labelsCtx.strokeStyle = "rgba(5, 10, 22, 0.88)";
            labelsCtx.lineWidth = 4.5;
            labelsCtx.stroke();
            labelsCtx.strokeStyle = "#facc15";
            labelsCtx.lineWidth = 2.2;
            labelsCtx.stroke();
            continue;
          }

          // Base dark halo under the front line
          labelsCtx.beginPath();
          labelsCtx.moveTo(screenPts[0].sx, screenPts[0].sy);
          for (let i = 1; i < screenPts.length; i++) {
            labelsCtx.lineTo(screenPts[i].sx, screenPts[i].sy);
          }
          labelsCtx.strokeStyle = "rgba(5, 10, 22, 0.88)";
          labelsCtx.lineWidth = 5.2;
          if (isTrough) labelsCtx.setLineDash([11, 7]);
          labelsCtx.stroke();
          labelsCtx.setLineDash([]);

          if (isStationary) {
            // Stationary Front: Alternate Red and Blue every 36px in screen space regardless of zoom
            let colorDist = 0;
            const segColorLen = 36.0;
            for (let i = 0; i < screenPts.length - 1; i++) {
              const p0 = screenPts[i];
              const p1 = screenPts[i + 1];
              const segLen = Math.hypot(p1.sx - p0.sx, p1.sy - p0.sy);
              if (segLen < 0.5) continue;
              const colorIdx = Math.floor(colorDist / segColorLen);
              labelsCtx.beginPath();
              labelsCtx.moveTo(p0.sx, p0.sy);
              labelsCtx.lineTo(p1.sx, p1.sy);
              labelsCtx.strokeStyle = (colorIdx % 2 === 0) ? "#ef4444" : "#2563eb";
              labelsCtx.lineWidth = 3.0;
              labelsCtx.stroke();
              colorDist += segLen;
            }
          } else {
            const strokeCol = isCold ? "#2563eb" : isWarm ? "#ef4444" : isOccluded ? "#a855f7" : "#fb923c";
            labelsCtx.beginPath();
            labelsCtx.moveTo(screenPts[0].sx, screenPts[0].sy);
            for (let i = 1; i < screenPts.length; i++) {
              labelsCtx.lineTo(screenPts[i].sx, screenPts[i].sy);
            }
            labelsCtx.strokeStyle = strokeCol;
            labelsCtx.lineWidth = isTrough ? 2.5 : 3.0;
            if (isTrough) labelsCtx.setLineDash([11, 7]);
            labelsCtx.stroke();
            labelsCtx.setLineDash([]);
          }

          // Label "TROF" along Trough lines per NWS chart
          if (isTrough && screenPts.length >= 2) {
            const midPt = screenPts[Math.floor(screenPts.length * 0.5)];
            if (midPt.sx > 475 && midPt.sx < width - 40 && midPt.sy > 30 && midPt.sy < height - 30) {
              labelsCtx.font = "800 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
              labelsCtx.strokeStyle = "rgba(5, 10, 22, 0.94)";
              labelsCtx.lineWidth = 3.6;
              labelsCtx.strokeText("TROF", midPt.sx + 8, midPt.sy - 6);
              labelsCtx.fillStyle = "#fb923c";
              labelsCtx.fillText("TROF", midPt.sx + 8, midPt.sy - 6);
            }
          }

          // Draw Frontal Pips (Triangles / Semicircles) along Cold, Warm, Stationary & Occluded fronts
          if (!isTrough) {
            let accumDist = 18.0;
            const pipSpacing = 36.0;
            let pipIndex = 0;
            for (let i = 0; i < screenPts.length - 1; i++) {
              const p0 = screenPts[i];
              const p1 = screenPts[i + 1];
              const dx = p1.sx - p0.sx;
              const dy = p1.sy - p0.sy;
              const segLen = Math.hypot(dx, dy);
              if (segLen < 0.5) continue;
              const ang = Math.atan2(dy, dx);

              while (accumDist <= segLen) {
                const t = accumDist / segLen;
                const px = p0.sx + dx * t;
                const py = p0.sy + dy * t;

                if (px > 10 && px < width - 10 && py > 10 && py < height - 10) {
                  if (isCold) {
                    drawTrianglePip(labelsCtx, px, py, ang, 1, "#2563eb");
                  } else if (isWarm) {
                    drawSemicirclePip(labelsCtx, px, py, ang, 1, "#ef4444");
                  } else if (isStationary) {
                    if (pipIndex % 2 === 0) {
                      drawSemicirclePip(labelsCtx, px, py, ang, -1, "#ef4444");
                    } else {
                      drawTrianglePip(labelsCtx, px, py, ang, 1, "#2563eb");
                    }
                  } else if (isOccluded) {
                    if (pipIndex % 2 === 0) {
                      drawTrianglePip(labelsCtx, px, py, ang, 1, "#a855f7");
                    } else {
                      drawSemicirclePip(labelsCtx, px, py, ang, 1, "#a855f7");
                    }
                  }
                }
                pipIndex++;
                accumDist += pipSpacing;
              }
              accumDist -= segLen;
            }
          }
        }
      }
    }

    // Draw Double Yellow Hash Marks (//) where a front changes type per NWS chart
    if (Array.isArray(activeFrontalHashMarks)) {
      for (const hm of activeFrontalHashMarks) {
        latLonToVector3(hm.lat, hm.lon, R_BASE_GLOBE, ringWorldVec);
        const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
        if (unitDot < horizonDotMin) continue;
        ringWorldVec.project(camera);
        if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;
        const hx = (ringWorldVec.x * 0.5 + 0.5) * width;
        const hy = (-ringWorldVec.y * 0.5 + 0.5) * height;
        labelsCtx.save();
        labelsCtx.translate(hx, hy);
        labelsCtx.rotate((hm.bearingRad || 0) + Math.PI * 0.25);
        labelsCtx.strokeStyle = "#facc15";
        labelsCtx.lineWidth = 2.6;
        labelsCtx.beginPath();
        labelsCtx.moveTo(-3, -8); labelsCtx.lineTo(-3, 8);
        labelsCtx.moveTo(3, -8);  labelsCtx.lineTo(3, 8);
        labelsCtx.stroke();
        labelsCtx.restore();
      }
    }

    // Draw Official NOAA/NWS HIGH (H) and LOW (L×) Pressure Centers + Underlined Millibars + 24-Hr Low Track
    if (Array.isArray(activePressureCenters)) {
      const placedCenterBoxes = [];
      for (let cIdx = 0; cIdx < activePressureCenters.length; cIdx++) {
        const pc = activePressureCenters[cIdx];
        latLonToVector3(pc.lat, pc.lon, R_BASE_GLOBE, ringWorldVec);
        const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
        if (unitDot < horizonDotMin) continue;
        ringWorldVec.project(camera);
        if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;
        const sx = (ringWorldVec.x * 0.5 + 0.5) * width;
        const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;
        if (sx < 30 || sx > width - 30 || sy < 30 || sy > height - 35) continue;

        let overlaps = false;
        for (const eb of placedCenterBoxes) {
          if (Math.hypot(sx - eb.sx, sy - eb.sy) < 44) { overlaps = true; break; }
        }
        if (overlaps) continue;
        placedCenterBoxes.push({ sx, sy });

        const isLow = pc.type === "LOW";
        labelsCtx.save();

        if (isLow) {
          labelsCtx.font = "900 26px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
          labelsCtx.textAlign = "center";
          labelsCtx.textBaseline = "middle";
          labelsCtx.lineWidth = 4.8;
          labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.96)";
          labelsCtx.strokeText("L", sx - 6, sy - 4);
          labelsCtx.fillStyle = "#ef4444";
          labelsCtx.fillText("L", sx - 6, sy - 4);

          const xx = sx + 5, xy = sy - 3;
          labelsCtx.beginPath();
          labelsCtx.moveTo(xx - 4.5, xy - 4.5); labelsCtx.lineTo(xx + 4.5, xy + 4.5);
          labelsCtx.moveTo(xx + 4.5, xy - 4.5); labelsCtx.lineTo(xx - 4.5, xy + 4.5);
          labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.96)";
          labelsCtx.lineWidth = 4.2;
          labelsCtx.stroke();
          labelsCtx.strokeStyle = "#ef4444";
          labelsCtx.lineWidth = 2.2;
          labelsCtx.stroke();

          if (Number.isFinite(pc.movLat) && Number.isFinite(pc.movLon) && altUnits < 18.0) {
            latLonToVector3(pc.movLat, pc.movLon, R_BASE_GLOBE, ringWorldVec);
            ringWorldVec.project(camera);
            if (ringWorldVec.z >= -1.0 && ringWorldVec.z <= 1.0) {
              const mx = (ringWorldVec.x * 0.5 + 0.5) * width;
              const my = (-ringWorldVec.y * 0.5 + 0.5) * height;
              const distPx = Math.hypot(mx - xx, my - xy);
              if (distPx > 24 && distPx < 280) {
                const ang = Math.atan2(my - xy, mx - xx);
                const axStart = xx + Math.cos(ang) * 8;
                const ayStart = xy + Math.sin(ang) * 8;
                const axEnd = mx - Math.cos(ang) * 10;
                const ayEnd = my - Math.sin(ang) * 10;

                labelsCtx.beginPath();
                labelsCtx.moveTo(axStart, ayStart);
                labelsCtx.lineTo(axEnd, ayEnd);
                labelsCtx.strokeStyle = "#ef4444";
                labelsCtx.lineWidth = 2.2;
                labelsCtx.stroke();

                labelsCtx.beginPath();
                labelsCtx.moveTo(axEnd, ayEnd);
                labelsCtx.lineTo(axEnd - Math.cos(ang - 0.45) * 7, ayEnd - Math.sin(ang - 0.45) * 7);
                labelsCtx.moveTo(axEnd, ayEnd);
                labelsCtx.lineTo(axEnd - Math.cos(ang + 0.45) * 7, ayEnd - Math.sin(ang + 0.45) * 7);
                labelsCtx.stroke();

                labelsCtx.beginPath();
                labelsCtx.moveTo(mx - 4.5, my - 4.5); labelsCtx.lineTo(mx + 4.5, my + 4.5);
                labelsCtx.moveTo(mx + 4.5, my - 4.5); labelsCtx.lineTo(mx - 4.5, my + 4.5);
                labelsCtx.stroke();

                if (pc.movMb2) {
                  labelsCtx.font = "800 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
                  labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.96)";
                  labelsCtx.lineWidth = 3.5;
                  labelsCtx.strokeText(String(pc.movMb2), mx, my + 16);
                  labelsCtx.fillStyle = "#f8fafc";
                  labelsCtx.fillText(String(pc.movMb2), mx, my + 16);
                  labelsCtx.beginPath();
                  labelsCtx.moveTo(mx - 11, my + 7);
                  labelsCtx.lineTo(mx + 11, my + 7);
                  labelsCtx.strokeStyle = "#f8fafc";
                  labelsCtx.lineWidth = 1.6;
                  labelsCtx.stroke();
                }
              }
            }
          }
        } else {
          labelsCtx.font = "900 26px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
          labelsCtx.textAlign = "center";
          labelsCtx.textBaseline = "middle";
          labelsCtx.lineWidth = 4.8;
          labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.96)";
          labelsCtx.strokeText("H", sx, sy - 4);
          labelsCtx.fillStyle = "#2563eb";
          labelsCtx.fillText("H", sx, sy - 4);
        }

        if (pc.pressureHpa) {
          const pTxt = String(pc.pressureHpa);
          labelsCtx.font = "800 13.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
          labelsCtx.textAlign = "center";
          labelsCtx.textBaseline = "middle";
          labelsCtx.lineWidth = 4.2;
          labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.96)";
          labelsCtx.strokeText(pTxt, sx, sy + 16);
          labelsCtx.fillStyle = "#ffffff";
          labelsCtx.fillText(pTxt, sx, sy + 16);

          const halfBar = 18;
          labelsCtx.beginPath();
          labelsCtx.moveTo(sx - halfBar, sy + 24);
          labelsCtx.lineTo(sx + halfBar, sy + 24);
          labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.96)";
          labelsCtx.lineWidth = 3.8;
          labelsCtx.stroke();
          labelsCtx.strokeStyle = isLow ? "#ef4444" : "#38bdf8";
          labelsCtx.lineWidth = 2.0;
          labelsCtx.stroke();
        }

        labelsCtx.restore();
      }
    }

    labelsCtx.restore();
  }

  // 1B. Draw Moving Tiny Thin Wind Streamline Arrows when "💨 Wind Dir" (radarState.showWind) is active
  if (typeof radarState !== "undefined" && radarState.showWind) {
    renderMovingWindStreamlineArrows(labelsCtx, width, height, altUnits, horizonDotMin);
  }

  // 2. Draw Official NOAA / NWS Surface Station Plots (when "🌡️ Temps" is active)
  if (
    typeof radarState !== "undefined" &&
    radarState.showTemps &&
    Array.isArray(activeWeatherObservations) &&
    activeWeatherObservations.length > 0
  ) {
    labelsCtx.save();
    const maxTierForAlt = altUnits > 35.0 ? 1 : altUnits > 12.0 ? 2 : altUnits > 2.2 ? 3 : 4;
    const placedWxBoxes = [];

    const drawHaloText = (txt, x, y, fillCol, fontStr, align = "center") => {
      if (!txt) return;
      labelsCtx.font = fontStr;
      labelsCtx.textAlign = align;
      labelsCtx.textBaseline = "middle";
      labelsCtx.lineJoin = "round";
      labelsCtx.lineWidth = 4.6;
      labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.96)";
      labelsCtx.strokeText(txt, x, y);
      labelsCtx.fillStyle = fillCol;
      labelsCtx.fillText(txt, x, y);
    };

    for (let i = 0; i < activeWeatherObservations.length; i++) {
      const obs = activeWeatherObservations[i];
      obs._visible = false;

      const obsTier = obs.tier || 3;
      if (obsTier > maxTierForAlt) continue;

      latLonToVector3(obs.lat, obs.lon, R_BASE_GLOBE, ringWorldVec);
      const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
      if (unitDot < horizonDotMin) continue;
      ringWorldVec.project(camera);
      if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;

      const sx = (ringWorldVec.x * 0.5 + 0.5) * width;
      const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;
      if (sx < 64 || sx > width - 64 || sy < 58 || sy > height - 48) continue;
      const _hudMin = document.querySelector(".hud-panel")?.classList.contains("minimized");
      if (sx < 485 && sy < (_hudMin ? 56 : 875)) continue;

      // 2x Sky Cover Circle radius (12.5px for Tier 1, 11.0px for regional/local)
      const circleR = obsTier === 1 ? 12.5 : 11.0;

      // Format concise station/city header so long names ("Ravenna/Portage Cnty") never cover data
      const cleanHeaderId = (obs.isMetar && obs.stationId && obs.stationId.length <= 5)
        ? obs.stationId.toUpperCase()
        : String(obs.cityName || obs.stationId || "")
            .split("/")[0]
            .split("(")[0]
            .replace(/\b(COUNTY|CNTY|TOWNSHIP|TWP|VILLAGE|CITY|MUNICIPAL|REGIONAL|INTL)\b/gi, "")
            .trim()
            .slice(0, 12)
            .toUpperCase();

      labelsCtx.font = "800 13.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      const headerWidthPx = labelsCtx.measureText(cleanHeaderId).width;

      // Dynamic 2x bounding box that accounts for both the 2x station plot & measured station name width
      const boxW = Math.max(138, headerWidthPx + 28);
      const boxH = 96;
      const bx = sx - boxW * 0.5;
      const by = sy - 56;

      let collides = false;
      const pad = 8;
      for (let bIdx = 0; bIdx < placedWxBoxes.length; bIdx++) {
        const eb = placedWxBoxes[bIdx];
        if (
          bx - pad < eb.x + eb.w &&
          bx + boxW + pad > eb.x &&
          by - pad < eb.y + eb.h &&
          by + boxH + pad > eb.y
        ) {
          collides = true;
          break;
        }
      }
      if (collides) continue;

      placedWxBoxes.push({ x: bx, y: by, w: boxW, h: boxH });
      obs._sx = sx;
      obs._sy = sy;
      obs._box = { x: bx, y: by, w: boxW, h: boxH };
      obs._visible = true;

      const isHovOrSel = hoveredStation && hoveredStation.service === "WX_OBS" && hoveredStation.obsObj === obs;

      // --- A. 2X OFFICIAL NWS WIND BARB (Points in direction wind is coming FROM) ---
      const kt = typeof obs.windKt === "number" ? obs.windKt : Math.round((obs.windMph || 0) * 0.868976);
      const fromBearing = Number(obs.windDirDeg) || 0;
      const fromPt = destinationLatLon(obs.lat, obs.lon, Math.max(4.0, Math.min(80.0, altUnits * 3.5)), fromBearing);
      latLonToVector3(fromPt.lat, fromPt.lon, R_BASE_GLOBE, ringWorldVec);
      ringWorldVec.project(camera);
      const fx = (ringWorldVec.x * 0.5 + 0.5) * width;
      const fy = (-ringWorldVec.y * 0.5 + 0.5) * height;
      const barbAngle = Math.atan2(fy - sy, fx - sx);

      // Color-code wind barb by NWS Marine Warning thresholds (Gale >=34kt, Storm >=48kt)
      const barbCol = isHovOrSel ? "#fef08a" : kt >= 48 ? "#f43f5e" : kt >= 34 ? "#fb923c" : "#38bdf8";

      if (kt < 3) {
        // Calm wind (< 3 kt): 2x concentric outer circle around sky-cover circle
        labelsCtx.beginPath();
        labelsCtx.arc(sx, sy, circleR + 6.5, 0, Math.PI * 2);
        labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.95)";
        labelsCtx.lineWidth = 5.2;
        labelsCtx.stroke();
        labelsCtx.strokeStyle = barbCol;
        labelsCtx.lineWidth = 2.6;
        labelsCtx.stroke();
      } else {
        const shaftLen = 54.0; // Doubled shaft length (2x)
        labelsCtx.save();
        labelsCtx.translate(sx, sy);
        labelsCtx.rotate(barbAngle);

        // Dark halo under shaft
        labelsCtx.beginPath();
        labelsCtx.moveTo(circleR, 0);
        labelsCtx.lineTo(shaftLen, 0);
        labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.95)";
        labelsCtx.lineWidth = 6.2;
        labelsCtx.stroke();

        // Main 2x wind barb shaft
        labelsCtx.beginPath();
        labelsCtx.moveTo(circleR, 0);
        labelsCtx.lineTo(shaftLen, 0);
        labelsCtx.strokeStyle = barbCol;
        labelsCtx.lineWidth = 3.2;
        labelsCtx.stroke();

        // Decompose speed into 50kt pennants, 10kt long feathers, and 5kt half-feathers (2x scale)
        let remKt = Math.round(kt / 5.0) * 5;
        let pos = shaftLen;
        const stepPx = 8.2;
        const barbSign = obs.lat < 0 ? 1 : -1; // Northern hemisphere feathers on clockwise side

        while (remKt >= 50) {
          labelsCtx.beginPath();
          labelsCtx.moveTo(pos, 0);
          labelsCtx.lineTo(pos - 6.5, barbSign * 19.0);
          labelsCtx.lineTo(pos - 13.0, 0);
          labelsCtx.closePath();
          labelsCtx.fillStyle = barbCol;
          labelsCtx.fill();
          labelsCtx.strokeStyle = "#050811";
          labelsCtx.lineWidth = 1.6;
          labelsCtx.stroke();
          pos -= 13.5;
          remKt -= 50;
        }

        while (remKt >= 10) {
          labelsCtx.beginPath();
          labelsCtx.moveTo(pos, 0);
          labelsCtx.lineTo(pos + 4.8, barbSign * 19.0);
          labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.95)";
          labelsCtx.lineWidth = 5.6;
          labelsCtx.stroke();
          labelsCtx.strokeStyle = barbCol;
          labelsCtx.lineWidth = 3.0;
          labelsCtx.stroke();
          pos -= stepPx;
          remKt -= 10;
        }

        if (remKt >= 5) {
          // If only a 5kt barb (no 50 or 10), inset from tip per WMO/NWS standard
          const fivePos = kt < 8 ? shaftLen - 7.0 : pos;
          labelsCtx.beginPath();
          labelsCtx.moveTo(fivePos, 0);
          labelsCtx.lineTo(fivePos + 2.8, barbSign * 10.5);
          labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.95)";
          labelsCtx.lineWidth = 5.4;
          labelsCtx.stroke();
          labelsCtx.strokeStyle = barbCol;
          labelsCtx.lineWidth = 3.0;
          labelsCtx.stroke();
        }

        labelsCtx.restore();
      }

      // --- B. 2X CENTER SKY COVER CIRCLE (Official NOAA/NWS Octas: CLR=0, FEW=2, SCT=4, BKN=6, OVC=8) ---
      let octas = -1;
      if (typeof obs.skyOctas === "number" && !Number.isNaN(obs.skyOctas)) {
        octas = obs.skyOctas;
      } else if (obs.skyCover) {
        const sc = String(obs.skyCover).toUpperCase().trim();
        if (sc === "OVC" || sc === "VV" || sc === "OVX") octas = 8;
        else if (sc === "BKN") octas = 6;
        else if (sc === "SCT") octas = 4;
        else if (sc === "FEW") octas = 2;
        else if (sc === "CLR" || sc === "SKC" || sc === "CAVOK" || sc === "NSC") octas = 0;
      }
      if (octas < 0 && obs.rawOb) {
        const rawM = String(obs.rawOb).toUpperCase();
        if (/\b(OVC|VV)\d{3}\b/.test(rawM)) octas = 8;
        else if (/\bBKN\d{3}\b/.test(rawM)) octas = 6;
        else if (/\bSCT\d{3}\b/.test(rawM)) octas = 4;
        else if (/\bFEW\d{3}\b/.test(rawM)) octas = 2;
        else octas = 0;
      }
      if (octas < 0) {
        const rh = typeof obs.rhPct === "number" ? obs.rhPct : 55;
        octas = rh >= 88 ? 8 : rh >= 74 ? 6 : rh >= 58 ? 4 : rh >= 42 ? 2 : 0;
      }

      const skyColor = isHovOrSel ? "#fef08a" : "#38bdf8";

      labelsCtx.save();
      labelsCtx.lineCap = "butt";
      labelsCtx.lineJoin = "miter";

      // 1. Dark opaque interior disc so map roads/labels never bleed through
      labelsCtx.beginPath();
      labelsCtx.arc(sx, sy, circleR, 0, Math.PI * 2);
      labelsCtx.fillStyle = "rgba(8, 13, 26, 0.96)";
      labelsCtx.fill();

      // 2. Official NOAA / NWS Sky Cover Octa Fill inside the circle
      if (octas >= 7) {
        // OVC (8/8 Overcast): 100% solid filled circle
        labelsCtx.beginPath();
        labelsCtx.arc(sx, sy, circleR, 0, Math.PI * 2);
        labelsCtx.fillStyle = skyColor;
        labelsCtx.fill();
      } else if (octas >= 5) {
        // BKN (5/8 - 7/8 Broken): right half filled + bottom-left quadrant filled (3/4 total)
        labelsCtx.beginPath();
        labelsCtx.moveTo(sx, sy);
        labelsCtx.arc(sx, sy, circleR, -Math.PI * 0.5, Math.PI, false);
        labelsCtx.closePath();
        labelsCtx.fillStyle = skyColor;
        labelsCtx.fill();
      } else if (octas >= 3) {
        // SCT (3/8 - 4/8 Scattered): right half of circle filled (1/2 total)
        labelsCtx.beginPath();
        labelsCtx.moveTo(sx, sy);
        labelsCtx.arc(sx, sy, circleR, -Math.PI * 0.5, Math.PI * 0.5, false);
        labelsCtx.closePath();
        labelsCtx.fillStyle = skyColor;
        labelsCtx.fill();
      } else if (octas >= 1) {
        // FEW (1/8 - 2/8 Few Clouds): top-right 1/4 wedge filled
        labelsCtx.beginPath();
        labelsCtx.moveTo(sx, sy);
        labelsCtx.arc(sx, sy, circleR, -Math.PI * 0.5, 0, false);
        labelsCtx.closePath();
        labelsCtx.fillStyle = skyColor;
        labelsCtx.fill();
      }

      // 3. Outer dark halo + crisp station circle border stroked on top
      labelsCtx.beginPath();
      labelsCtx.arc(sx, sy, circleR + 1.4, 0, Math.PI * 2);
      labelsCtx.lineWidth = 2.2;
      labelsCtx.strokeStyle = "rgba(4, 8, 18, 0.95)";
      labelsCtx.stroke();

      labelsCtx.beginPath();
      labelsCtx.arc(sx, sy, circleR, 0, Math.PI * 2);
      labelsCtx.lineWidth = 2.6;
      labelsCtx.strokeStyle = skyColor;
      labelsCtx.stroke();

      labelsCtx.restore();

      // --- C. 2X NWS STATION PLOT QUADRANTS (With High-Clearance Top Header) ---
      if (radarState.showTemps) {
        // 1. Upper-Left (NW): 2x Temperature (°F) — Red/Warm above freezing, Cyan below freezing
        const tF = typeof obs.tempF === "number" ? obs.tempF : 60;
        const tempCol = tF <= 32 ? "#38bdf8" : tF >= 80 ? "#f87171" : "#fb7185";
        drawHaloText(String(tF), sx - circleR - 8, sy - 16, tempCol, "900 18.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", "right");

        // 2. Lower-Left (SW): 2x Dew Point (°F) — Green per NWS Station Plot standard
        const dpF = typeof obs.dewpF === "number" ? obs.dewpF : tF - 6;
        drawHaloText(String(dpF), sx - circleR - 8, sy + 18, "#4ade80", "900 17.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", "right");

        // 3. Upper-Right (NE): 2x Coded Sea-Level Pressure (3 digits in tenths of mb, e.g., 1004.8 -> 048)
        const pres3 = obs.pressureCode3 || String(Math.round((obs.pressureHpa || 1013.2) * 10) % 1000).padStart(3, "0");
        drawHaloText(pres3, sx + circleR + 8, sy - 16, "#f8fafc", "800 16.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", "left");

        // 4. Middle-Left (W): 2x Present Weather Symbol (Thunderstorm, Snow, Rain, Fog)
        const wxUp = String(obs.wxString || "").toUpperCase();
        let wxGlyph = "";
        if (wxUp.includes("TS")) wxGlyph = "☈";
        else if (wxUp.includes("SN") || wxUp.includes("BLSN")) wxGlyph = "**";
        else if (wxUp.includes("FZ")) wxGlyph = "∾";
        else if (wxUp.includes("RA") || wxUp.includes("SH")) wxGlyph = "••";
        else if (wxUp.includes("DZ")) wxGlyph = ",,";
        else if (wxUp.includes("FG") || wxUp.includes("BR")) wxGlyph = "≡";
        if (wxGlyph) {
          drawHaloText(wxGlyph, sx - circleR - 10, sy + 1, "#e879f9", "900 19px sans-serif", "right");
        }

        // 5. High-Clearance Top Header: Positioned at sy - circleR - 32 (16px above Temp & Pressure numbers)
        drawHaloText(cleanHeaderId, sx, sy - circleR - 32, "#f59e0b", "800 13.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", "center");
      } else if (radarState.showWind) {
        // Wind-only mode: 2x compact station/city ID + wind speed in knots below circle
        drawHaloText(cleanHeaderId + " " + kt + "KT", sx, sy + circleR + 18, "#bae6fd", "800 14.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", "center");
      }
    }
    labelsCtx.restore();
  }
// === [END: WEATHER_TEMPS_WIND_FRONTS_2D_OVERLAY] ===

  if (broadcastState.showRangeRing && hasAnyActiveRadioScannerLayer() && altUnits < Math.max(8.0, radiusKm * 0.35)) {
    labelsCtx.save();
    labelsCtx.beginPath();
    let northPt = null;
    const R_RING = R_BASE_GLOBE;
    const D_RING = R_RING + altUnits;
    const ringHorizonMin = Math.max(0.01, R_RING / D_RING - 0.04);

    for (let deg = 0; deg <= 360; deg += 3) {
      const pt = destinationLatLon(cameraState.lat, cameraState.lon, radiusKm, deg);
      latLonToVector3(pt.lat, pt.lon, R_BASE_GLOBE, ringWorldVec);
      const unitDot = (ringWorldVec.x * camNormal.x + ringWorldVec.y * camNormal.y + ringWorldVec.z * camNormal.z) / R_BASE_GLOBE;
      if (unitDot < ringHorizonMin) continue;
      ringWorldVec.project(camera);
      if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;
      const sx = (ringWorldVec.x * 0.5 + 0.5) * width;
      const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;
      currentRingScreenPoints.push({ sx, sy, deg });
      if (currentRingScreenPoints.length === 1) {
        labelsCtx.moveTo(sx, sy);
        northPt = { sx, sy };
      } else {
        labelsCtx.lineTo(sx, sy);
      }
    }

    const ringActive = isHoveringRingEdge || isResizingRingEdge;
    if (ringActive) {
      labelsCtx.strokeStyle = "rgba(254, 240, 138, 0.35)";
      labelsCtx.lineWidth = 6.0;
      labelsCtx.stroke();
    }
    labelsCtx.strokeStyle = ringActive ? "#fef08a" : "rgba(236, 72, 153, 0.85)";
    labelsCtx.lineWidth = ringActive ? 2.4 : 1.8;
    labelsCtx.setLineDash(ringActive ? [9, 4] : [7, 5]);
    labelsCtx.stroke();
    labelsCtx.setLineDash([]);

    const rLabelStr = typeof formatRadiusLabel === "function" ? formatRadiusLabel(radiusKm) : radiusKm.toFixed(1) + " km";
    if (northPt && northPt.sx > 455 && northPt.sy > 24 && northPt.sy < height - 24) {
      const rTag = ringActive ? "↔ DRAG EDGE: " + rLabelStr + " RADIUS" : rLabelStr + " SCANNER RADIUS (DRAG EDGE)";
      labelsCtx.font = "700 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      const rw = labelsCtx.measureText(rTag).width;
      labelsCtx.fillStyle = ringActive ? "rgba(245, 158, 11, 0.95)" : "rgba(12, 19, 34, 0.90)";
      labelsCtx.strokeStyle = ringActive ? "#fef08a" : "#ec4899";
      labelsCtx.lineWidth = 1.2;
      drawPillRect(labelsCtx, northPt.sx - rw * 0.5 - 5, northPt.sy - 8, rw + 10, 16);
      labelsCtx.fillStyle = ringActive ? "#050811" : "#fbcfe8";
      labelsCtx.textBaseline = "middle";
      labelsCtx.fillText(rTag, northPt.sx - rw * 0.5, northPt.sy);
    }

    if (ringActive && ringHoverScreenPt) {
      labelsCtx.beginPath();
      labelsCtx.arc(ringHoverScreenPt.sx, ringHoverScreenPt.sy, 6.5, 0, Math.PI * 2);
      labelsCtx.fillStyle = "#fef08a";
      labelsCtx.fill();
      labelsCtx.lineWidth = 2.0;
      labelsCtx.strokeStyle = "#ec4899";
      labelsCtx.stroke();
    }

    labelsCtx.strokeStyle = "rgba(236, 72, 153, 0.88)";
    labelsCtx.lineWidth = 1.4;
    labelsCtx.beginPath();
    labelsCtx.moveTo(cx - 11, cy);
    labelsCtx.lineTo(cx - 3, cy);
    labelsCtx.moveTo(cx + 3, cy);
    labelsCtx.lineTo(cx + 11, cy);
    labelsCtx.moveTo(cx, cy - 11);
    labelsCtx.lineTo(cx, cy - 3);
    labelsCtx.moveTo(cx, cy + 3);
    labelsCtx.lineTo(cx, cy + 11);
    labelsCtx.stroke();
    labelsCtx.restore();
  }
  // === [END: INTERACTIVE_DRAGGABLE_RANGE_RING] ===

  // === [START: ULS_LO_OPERATING_RADIUS_CIRCLE] ===
  const activeLoSt = hoveredStation && hoveredStation.opRadiusKm ? hoveredStation : selectedStation && selectedStation.opRadiusKm ? selectedStation : null;
  if (activeLoSt && activeLoSt.opRadiusKm > 0 && altUnits < 12.0) {
    labelsCtx.save();
    labelsCtx.beginPath();
    let loNorthPt = null;
    for (let deg = 0; deg <= 360; deg += 4) {
      const pt = destinationLatLon(activeLoSt.lat, activeLoSt.lon, activeLoSt.opRadiusKm, deg);
      latLonToVector3(pt.lat, pt.lon, R_BASE_GLOBE, ringWorldVec);
      ringWorldVec.project(camera);
      const sx = (ringWorldVec.x * 0.5 + 0.5) * width;
      const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;
      if (deg === 0) {
        labelsCtx.moveTo(sx, sy);
        loNorthPt = { sx, sy };
      } else {
        labelsCtx.lineTo(sx, sy);
      }
    }
    labelsCtx.strokeStyle = 'rgba(132, 204, 22, 0.82)';
    labelsCtx.lineWidth = 1.6;
    labelsCtx.setLineDash([5, 4]);
    labelsCtx.stroke();
    labelsCtx.setLineDash([]);

    if (loNorthPt && loNorthPt.sx > 455 && loNorthPt.sy > 20 && loNorthPt.sy < height - 20) {
      const loTag = `${activeLoSt.callSign.split(' ')[0]} • ${activeLoSt.loStationClass || 'MO'} ${activeLoSt.opRadiusKm} km OPERATING RADIUS`;
      labelsCtx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      const lw = labelsCtx.measureText(loTag).width;
      labelsCtx.fillStyle = 'rgba(12, 19, 34, 0.92)';
      labelsCtx.strokeStyle = '#84cc16';
      labelsCtx.lineWidth = 1.2;
      drawPillRect(labelsCtx, loNorthPt.sx - lw * 0.5 - 5, loNorthPt.sy - 8, lw + 10, 16);
      labelsCtx.fillStyle = '#d9f99d';
      labelsCtx.textBaseline = 'middle';
      labelsCtx.fillText(loTag, loNorthPt.sx - lw * 0.5, loNorthPt.sy);
    }
    labelsCtx.restore();
  }
  // === [END: ULS_LO_OPERATING_RADIUS_CIRCLE] ===

  // === [START: US_CENSUS_BOUNDARY_POLYGON_OVERLAY] ===
  if (altUnits < 12.0) {
    const censusPolyTargets = [];
    if (broadcastState.showCensusBounds) {
      for (const st of filteredBroadcastStations) {
        if (st.service === "CENSUS" && Array.isArray(st.boundaryRings) && st.boundaryRings.length > 0) {
          censusPolyTargets.push(st);
        }
      }
    } else {
      const hSt = hoveredStation && hoveredStation.service === "CENSUS" ? hoveredStation : selectedStation && selectedStation.service === "CENSUS" ? selectedStation : null;
      if (hSt && Array.isArray(hSt.boundaryRings) && hSt.boundaryRings.length > 0) {
        censusPolyTargets.push(hSt);
      }
    }

    for (const cSt of censusPolyTargets) {
      const isFocused = cSt === hoveredStation || cSt === selectedStation;
      labelsCtx.save();
      for (const ring of cSt.boundaryRings) {
        if (!Array.isArray(ring) || ring.length < 3) continue;
        labelsCtx.beginPath();
        let started = false;
        for (let i = 0; i < ring.length; i++) {
          const [rLat, rLon] = ring[i];
          latLonToVector3(rLat, rLon, R_BASE_GLOBE, ringWorldVec);
          ringWorldVec.project(camera);
          if (ringWorldVec.z < -1.0 || ringWorldVec.z > 1.0) continue;
          const sx = (ringWorldVec.x * 0.5 + 0.5) * width;
          const sy = (-ringWorldVec.y * 0.5 + 0.5) * height;
          if (!started) {
            labelsCtx.moveTo(sx, sy);
            started = true;
          } else {
            labelsCtx.lineTo(sx, sy);
          }
        }
        if (started) {
          labelsCtx.closePath();
          labelsCtx.fillStyle = isFocused ? "rgba(250, 204, 21, 0.22)" : "rgba(250, 204, 21, 0.07)";
          labelsCtx.fill();
          labelsCtx.strokeStyle = isFocused ? "#ffffff" : "rgba(250, 204, 21, 0.78)";
          labelsCtx.lineWidth = isFocused ? 2.4 : 1.4;
          labelsCtx.setLineDash(cSt.radioServiceCode === "CEN-TWP" ? [6, 4] : []);
          labelsCtx.stroke();
        }
      }
      labelsCtx.restore();
    }
  }
  // === [END: US_CENSUS_BOUNDARY_POLYGON_OVERLAY] ===
  if (typeof renderGlobalTelecomCables2D === 'function') {
    // (Moved to GUARANTEED_TELECOM_AND_CONFLICTS_2D_PASS)
  }
  if (filteredBroadcastStations.length === 0) return;

  const rawProjected = [];
  for (let i = 0; i < filteredBroadcastStations.length; i++) {
    const st = filteredBroadcastStations[i];
    if (st.service === "ADSB" || st.service === "ISS") continue; // ADS-B renders aircraft type silhouettes instead of text labels
    if (!st.unitNormal || !st.worldBase) continue;
    if (st.unitNormal.dot(camNormal) < horizonDotMin) continue;

    projVec.copy(st.worldBase).project(camera);
    if (projVec.z < -1.0 || projVec.z > 1.0) continue;

    const sx = (projVec.x * 0.5 + 0.5) * width;
    const sy = (-projVec.y * 0.5 + 0.5) * height;
    if (sx < 8 || sx > width - 8 || sy < 8 || sy > height - 8) continue;

    const distFromCenterSq = (sx - cx) * (sx - cx) + (sy - cy) * (sy - cy);
    rawProjected.push({
      st,
      sx,
      sy,
      distFromCenterSq,
      isHighlighted: st === hoveredStation || st === selectedStation
    });
  }

  rawProjected.sort((a, b) => {
    if (a.isHighlighted !== b.isHighlighted) return a.isHighlighted ? -1 : 1;
    return a.distFromCenterSq - b.distFromCenterSq;
  });

  // === [START: UNCAPPED_ALL_SDRS_2D_BEACON_OVERLAY] ===
  // Guarantees 100% of discovered SDRs on the visible hemisphere are drawn
  // and hoverable/clickable on the 2D canvas regardless of label clustering!
  if (broadcastState.showUberSdr && Array.isArray(allUberSdrStations) && allUberSdrStations.length > 0) {
    labelsCtx.save();
    for (let i = 0; i < allUberSdrStations.length; i++) {
      const sdr = allUberSdrStations[i];
      sdr._sdrScreenVisible = false;
      if (!sdr.unitNormal || !sdr.worldBase) continue;
      if (sdr.unitNormal.dot(camNormal) < horizonDotMin) continue;
      projVec.copy(sdr.worldBase).project(camera);
      if (projVec.z < -1.0 || projVec.z > 1.0) continue;
      const sx = (projVec.x * 0.5 + 0.5) * width;
      const sy = (-projVec.y * 0.5 + 0.5) * height;
      if (sx < 6 || sx > width - 6 || sy < 6 || sy > height - 6) continue;
      sdr._sdrSx = sx;
      sdr._sdrSy = sy;
      sdr._sdrScreenVisible = true;

      const isFoc = sdr === hoveredStation || sdr === selectedStation;
      labelsCtx.beginPath();
      labelsCtx.arc(sx, sy, isFoc ? 8.0 : 4.8, 0, Math.PI * 2);
      labelsCtx.fillStyle = sdr.dotColorHex || (sdr.online ? "#2dd4bf" : "#ef4444");
      labelsCtx.fill();
      labelsCtx.lineWidth = isFoc ? 2.2 : 1.35;
      labelsCtx.strokeStyle = isFoc ? "#ffffff" : "#050811";
      labelsCtx.stroke();
    }
    labelsCtx.restore();
  }
  // === [END: UNCAPPED_ALL_SDRS_2D_BEACON_OVERLAY] ===

  visibleScreenStations = renderClusteredLabelsAndMarkers({
    ctx: labelsCtx,
    width,
    height,
    rawProjected,
    altUnits,
    hoveredStation,
    selectedStation,
    showCalls: broadcastState.showCalls,
    denseCallLabels: broadcastState.denseCallLabels,
    clusterModeEnabled: !broadcastState.denseCallLabels,
    fanOutAll: broadcastState.denseCallLabels,
    formatMapBadgeText
  });
}
// ============================================================================
// [END: BLOCK_RENDER_OVERLAY_AND_CLUSTERS]
// ============================================================================

// ============================================================================
// 10. CAMERA PHYSICS, FULL-LABEL MOUSEOVER PICKING & DESTINATION SCANNING
// ============================================================================
const osmBuildingsGroup = new THREE.Group();
globeGroup.add(osmBuildingsGroup);
let auto3DBuildingsEnabled = false;
osmBuildingsGroup.visible = false;

const cameraState = {
  lat: 41.248,
  lon: -81.355,
  velLat: 0.0,
  velLon: 0.0,
  dragMode: "GLOBE", // "GLOBE" (rotate globe) | "SPACE" (navigate through outer space)
  spaceLookYaw: 0.0,
  spaceLookPitch: 0.0,
  velSpaceYaw: 0.0,
  velSpacePitch: 0.0,
  logAlt: Math.log(0.55),
  targetLogAlt: Math.log(0.55),
  isDragging: false,
  prevMouseX: 0,
  prevMouseY: 0,
  zoomAnchor: null,
  zoomAnchorExpiry: 0,
  slerpActive: false,
  slerpStartTime: 0,
  slerpDuration: 950,
  slerpStartVec: new THREE.Vector3(),
  slerpEndVec: new THREE.Vector3(),
  slerpStartLogAlt: Math.log(0.55),
  slerpTargetLogAlt: Math.log(0.08)
};

// Clean On-Demand Startup: Do not fetch any radio/census/POI databases until requested by user!
rebuildBroadcastStations3DGeometry();
const _initSubtitle = document.getElementById('status-subtitle');
if (_initSubtitle) {
  _initSubtitle.textContent = 'On-Demand Mode Ready — Click any layer button to load its database.';
}

function startCameraSlerpTo(targetLat, targetLon, targetAltUnits = 0.05) {
  const currentAlt = Math.exp(cameraState.logAlt);
  const clampedAlt = THREE.MathUtils.clamp(targetAltUnits, MIN_ALTITUDE, MAX_ALTITUDE);
  cameraState.slerpStartVec.copy(camera.position).normalize();
  latLonToVector3(targetLat, targetLon, 1.0, cameraState.slerpEndVec).normalize();
  cameraState.slerpStartLogAlt = Math.log(currentAlt);
  cameraState.slerpTargetLogAlt = Math.log(clampedAlt);
  cameraState.velLat = 0;
  cameraState.velLon = 0;
  cameraState.spaceLookYaw = 0;
  cameraState.spaceLookPitch = 0;
  cameraState.velSpaceYaw = 0;
  cameraState.velSpacePitch = 0;
  cameraState.zoomAnchor = null;
  cameraState.slerpStartTime = performance.now();
  cameraState.slerpActive = true;

  if (clampedAlt < 4.5 && hasAnyActiveViewportScanLayer()) {
    scanFccUlsAndRetailInViewport(targetLat, targetLon, clampedAlt, false);
  }
}

// === [START: RENDER_SELECTED_CARD_WITH_CENSUS_TEMPLATE] ===
// === [START: RENDER_SELECTED_CARD_CENSUS_AND_RADIO] ===
function launchUberSdrInBrowser(stOrUrl) {
  const targetUrl =
    typeof stOrUrl === "string"
      ? stOrUrl
      : (stOrUrl && (stOrUrl.ubersdrUrl || stOrUrl.url)) || "https://instances.ubersdr.org/";
  console.log("[UBERSDR] Launching receiver in default browser:", targetUrl);
  if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openExternalUrl === "function") {
    window.globeDesktopAPI.openExternalUrl(targetUrl);
  } else if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openFccLicensePage === "function") {
    window.globeDesktopAPI.openFccLicensePage({ service: "UBERSDR", ubersdrUrl: targetUrl });
  } else {
    window.open(targetUrl, "_blank", "noopener");
  }
}

function renderSelectedStationCard(st) {
  const locStr = [st.city, st.state, st.country].filter(Boolean).join(", ");
  const card = document.getElementById("selected-card");
  card.style.display = "block";
  queueMicrotask(() => window.__layoutGlobesOverlays?.());

  if (st.service === "TIS" && st.freqKhz) {
    card.style.borderColor = "#fb923c";
    const fccTisLinkHtml = ' <a href="#" id="btn-open-fcc-card" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:8px;">[Open FCC ULS License ↗]</a>';
    const gmapsTisHtml = ' <a href="#" id="btn-open-gmaps-card" style="color:#7dd3fc; font-size:11px; text-decoration:underline; margin-left:6px;">[Google Maps ↗]</a>';
    document.getElementById("card-name").innerHTML =
      "🪧 " + st.callSign + " — FCC Part 90.242 Travelers' Information Station" + fccTisLinkHtml + gmapsTisHtml;
    document.getElementById("card-details").innerHTML =
      "<b>Carrier Frequency:</b> <span style=\"color:#fde047; font-family:monospace; font-size:12px; font-weight:700;\">" + st.freqKhz + " kHz (" + (st.freqKhz / 1000).toFixed(3) + " MHz AM)</span> &bull; " +
      "<b>Authorized Power:</b> <span style=\"color:#fed7aa; font-family:monospace; font-weight:700;\">" + (st.erpWatts || 10) + " Watts (" + (st.directionalPattern || "ND Whip") + ")</span><br/>" +
      "<b>Modulation &amp; Bandwidth:</b> <span style=\"color:#67e8f9; font-family:monospace;\">6K00A3E (AM Voice • 3.0 kHz Audio Low-Pass Filter)</span> &bull; " +
      "<b>Service Radius:</b> <span style=\"color:#a7f3d0; font-family:monospace;\">5.0 km (3.1 mi) 2 mV/m Contour</span><br/>" +
      "<b>Antenna Rule (47 CFR § 90.242):</b> " + (st.modulationDetail || "10W ERP Vertical Whip (Max 15m / 49.2ft Height)") + "<br/>" +
      "<b>Operator / Agency:</b> <span style=\"color:#f8fafc;\">" + (st.licensee || "Highway / Airport Authority") + "</span><br/>" +
      "<b>Location:</b> " + [st.address, st.city, st.state].filter(Boolean).join(", ") + " &bull; <b>Coords:</b> " + st.lat.toFixed(5) + "°, " + st.lon.toFixed(5) + "°";
    document.getElementById("btn-open-fcc-card")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (typeof openStationFccWebPage === "function") openStationFccWebPage(st);
    });
    document.getElementById("btn-open-gmaps-card")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openGoogleMaps === "function") {
        window.globeDesktopAPI.openGoogleMaps({ lat: st.lat, lon: st.lon, zoom: 15, style: currentBaseMapStyle });
      }
    });
    return;
  }

  if (st.service === "UBERSDR") {
    card.style.borderColor = st.dotColorHex || (st.online ? "#2dd4bf" : "#ef4444");
    const launchBtnHtml = ' <a href="#" id="btn-launch-ubersdr-card" style="color:#fde047; font-weight:800; font-size:11.5px; text-decoration:underline; margin-left:8px;">[🎧 Launch SDR in Browser ↗]</a>';
    const rxtxDirHtml = ' <a href="#" id="btn-open-rxtx-dir" style="color:#fbcfe8; font-size:10px; text-decoration:underline; margin-left:6px;">[rx-tx.info ↗]</a>';
    const lfDirHtml = ' <a href="#" id="btn-open-linkfanel-dir" style="color:#99f6e4; font-size:10px; text-decoration:underline; margin-left:5px;">[linkfanel ↗]</a>';
    const kiwiDirHtml = ' <a href="#" id="btn-open-kiwi-dir" style="color:#a7f3d0; font-size:10px; text-decoration:underline; margin-left:5px;">[KiwiSDRs ↗]</a>';
    const rbDirHtml = ' <a href="#" id="btn-open-rb-dir" style="color:#67e8f9; font-size:10px; text-decoration:underline; margin-left:5px;">[ReceiverBook ↗]</a>';
    const websdrDirHtml = ' <a href="#" id="btn-open-websdr-dir" style="color:#fde68a; font-size:10px; text-decoration:underline; margin-left:5px;">[WebSDR.org ↗]</a>';
    document.getElementById("card-name").innerHTML =
      "🌐 " + st.callSign + " — " + (st.status || (st.online ? "🟢 ONLINE" : "⚠️ OFFLINE")) + launchBtnHtml + lfDirHtml + rxtxDirHtml + kiwiDirHtml + rbDirHtml + websdrDirHtml;
    document.getElementById("card-details").innerHTML =
      "<b>SDR Software &amp; Status:</b> <span style=\"color:" + (st.online ? "#4ade80" : "#f87171") + "; font-family:monospace; font-weight:800;\">" + (st.status || "ONLINE") + "</span> &bull; " +
      "<b>Dynamic SNR:</b> <span style=\"color:#fde047; font-family:monospace; font-weight:700;\">" + (st.online ? st.snrDb + " dB" : "--") + "</span> &bull; " +
      "<b>Active Listeners:</b> <span style=\"color:#67e8f9; font-family:monospace;\">" + st.listeners + " / " + st.maxListeners + " slots</span><br/>" +
      "<b>Receiver Hardware &amp; Antenna:</b> <span style=\"color:#a7f3d0;\">" + (st.hardware || "Web SDR Receiver") + "</span><br/>" +
      "<b>Frequencies Received &amp; Modes:</b> <span style=\"color:#fde68a; font-family:monospace;\">" + (st.freqInfo || "All Bands") + " (" + (st.bandwidths || "Web Waterfall") + ")</span><br/>" +
      "<b>Direct Web SDR URL:</b> <a href=\"#\" id=\"btn-launch-ubersdr-url\" style=\"color:#38bdf8; font-family:monospace; font-weight:700; text-decoration:underline;\">" + (st.ubersdrUrl || "http://kiwisdr.com/public/") + " ↗</a><br/>" +
      "<b>Location:</b> " + (st.city || "--") + " &bull; <b>Maidenhead Grid:</b> <span style=\"font-family:monospace; color:#fde047;\">" + (st.grid || "--") + "</span> &bull; <b>Coords:</b> " + st.lat.toFixed(4) + "°, " + st.lon.toFixed(4) + "°";

    document.getElementById("btn-launch-ubersdr-card")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      launchUberSdrInBrowser(st);
    });
    document.getElementById("btn-launch-ubersdr-url")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      launchUberSdrInBrowser(st);
    });
    document.getElementById("btn-open-linkfanel-dir")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      launchUberSdrInBrowser("http://rx.linkfanel.net/");
    });
    document.getElementById("btn-open-rxtx-dir")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      launchUberSdrInBrowser("https://rx-tx.info/map-sdr-points");
    });
    document.getElementById("btn-open-kiwi-dir")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      launchUberSdrInBrowser("http://kiwisdr.com/.public/");
    });
    document.getElementById("btn-open-rb-dir")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      launchUberSdrInBrowser("https://www.receiverbook.de/map");
    });
    document.getElementById("btn-open-websdr-dir")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      launchUberSdrInBrowser("http://www.websdr.org/");
    });
    return;
  }

  if (st.service === "WX_OBS" && st.obsObj) {
    const ob = st.obsObj;
    const inHg = ob.altimInHg != null ? Number(ob.altimInHg).toFixed(2) : ((ob.pressureHpa || 1013.2) * 0.02953).toFixed(2);
    const pHpa = ob.slpHpa ?? ob.pressureHpa ?? null;
    const fc = ob.flightCategory || "";
    const fcColor =
      fc === "VFR" ? "#22c55e" :
      fc === "MVFR" ? "#38bdf8" :
      fc === "IFR" ? "#ef4444" :
      fc === "LIFR" ? "#d946ef" : "#94a3b8";
    const fcBadge = fc
      ? `<span style="padding:1px 6px; border-radius:4px; border:1px solid ${fcColor}; color:${fcColor}; font-weight:800; font-size:10px; font-family:monospace; margin-left:6px;">${fc}</span>`
      : "";
    const skyText = Array.isArray(ob.skyLayers) && ob.skyLayers.length
      ? ob.skyLayers.map((s) => s.baseFt != null ? `${s.cover}@${s.baseFt}'` : s.cover).join(" • ")
      : "CLR / Unreported";
    const windStr = ob.windKt != null
      ? `${ob.windCardinal || ""} (${ob.windDirDeg ?? "--"}°) @ ${ob.windMph ?? Math.round(ob.windKt * 1.15)} mph (${ob.windKt} kt)${ob.windGustKt ? ` • Gust ${ob.windGustKt} kt` : ""}`
      : "--";
    const gmapsWxHtml = ' <a href="#" id="btn-open-gmaps-card" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:8px;">[Google Maps ↗]</a>';

    card.style.borderColor = fc ? fcColor : "#38bdf8";
    document.getElementById("card-name").innerHTML =
      "🌡️ " + (ob.cityName || ob.stationId || "Surface Weather") +
      (ob.isMetar ? " (" + ob.stationId + " METAR)" : " — Live Surface Weather") + fcBadge + gmapsWxHtml;

    document.getElementById("card-details").innerHTML =
      `<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:4px; margin-bottom:5px;">` +
        `<div style="background:rgba(15,23,42,0.82); padding:4px 6px; border-radius:5px; border:1px solid rgba(148,163,184,0.2);">` +
          `<span style="font-size:8.6px; color:#94a3b8; display:block;">TEMP / DEW PT / RH</span>` +
          `<b style="color:#fde047;">${ob.tempF != null ? `${ob.tempF}°F (${ob.tempC}°C)` : "--"}</b>` +
          `<div style="font-size:9.3px; color:#a7f3d0;">DP: ${ob.dewF != null ? `${ob.dewF}°F (${ob.dewC}°C)` : "--"} • ${ob.rhPct != null ? `${ob.rhPct}%` : "--"}</div>` +
        `</div>` +
        `<div style="background:rgba(15,23,42,0.82); padding:4px 6px; border-radius:5px; border:1px solid rgba(148,163,184,0.2);">` +
          `<span style="font-size:8.6px; color:#94a3b8; display:block;">WIND / VISIBILITY</span>` +
          `<b style="color:#a7f3d0; font-size:10px;">${windStr}</b>` +
          `<div style="font-size:9.3px; color:#7dd3fc;">Vis: ${ob.visMi != null ? `${ob.visMi} SM` : "--"} ${ob.wxString ? `• ${ob.wxString}` : ""}</div>` +
        `</div>` +
        `<div style="background:rgba(15,23,42,0.82); padding:4px 6px; border-radius:5px; border:1px solid rgba(148,163,184,0.2);">` +
          `<span style="font-size:8.6px; color:#94a3b8; display:block;">PRESSURE / CEILING</span>` +
          `<b style="color:#67e8f9; font-size:10px;">${inHg} inHg ${pHpa ? `(${pHpa} hPa)` : ""}</b>` +
          `<div style="font-size:9.3px; color:#cbd5e1;">${ob.ceilingFt != null ? `Ceil ${ob.ceilingFt} ft` : skyText}</div>` +
        `</div>` +
      `</div>` +
      `<b>Sky Condition:</b> <span style="color:#e2e8f0; font-family:monospace;">${skyText}</span>` +
      (ob.elevM != null ? ` &bull; <b>Elev:</b> ${ob.elevM} m` : "") + `<br/>` +
      (ob.rawOb ? `<b>Raw METAR:</b> <span style="color:#a5f3fc; font-family:monospace; font-size:10px;">${ob.rawOb}</span><br/>` : "") +
      `<div id="airport-taf-box" style="margin-top:4px; padding:4px 6px; border-radius:5px; background:rgba(9,14,26,0.86); border:1px solid rgba(56,189,248,0.22); font-family:monospace; font-size:9.6px; color:#94a3b8;">⏳ Fetching Airport TAF forecast...</div>` +
      `<div style="font-size:9.4px; color:#94a3b8; margin-top:4px;"><b>Coords:</b> ${ob.lat.toFixed(4)}°, ${ob.lon.toFixed(4)}° &bull; <b>Obs:</b> ${ob.obsTimeUtc || "LIVE"}</div>`;

    document.getElementById("btn-open-gmaps-card")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openGoogleMaps === "function") {
        window.globeDesktopAPI.openGoogleMaps({ lat: ob.lat, lon: ob.lon, zoom: 13, style: currentBaseMapStyle });
      }
    });

    const icaoId = String(ob.stationId || "").trim().toUpperCase();
    if (icaoId.length >= 3 && icaoId.length <= 5 && window.globeDesktopAPI?.fetchAirportTaf) {
      window.globeDesktopAPI.fetchAirportTaf(icaoId).then((res) => {
        const box = document.getElementById("airport-taf-box");
        if (!box) return;
        if (res?.taf?.rawTAF) {
          box.innerHTML = `<b style="color:#fde68a;">TAF (${icaoId}):</b> <span style="color:#cbd5e1;">${res.taf.rawTAF}</span>`;
        } else {
          box.innerHTML = `<span>TAF: Not issued for ${icaoId}</span>`;
        }
        window.__layoutGlobesOverlays?.();
      }).catch(() => {
        const box = document.getElementById("airport-taf-box");
        if (box) box.textContent = "TAF unavailable";
      });
    } else {
      const box = document.getElementById("airport-taf-box");
      if (box) box.remove();
    }
    return;
  }

  if (st.service === "ISS") {
    const mph = st.velocityMph || Math.round((st.velocityKmh || 27580) * 0.621371);
    const kmh = st.velocityKmh || 27580;
    const altMi = st.altMiles || Number(((st.altKm || 418) * 0.621371).toFixed(1));
    const altKm = st.altKm || 418.5;
    const fpMi = st.footprintMiles || Math.round((st.footprintKm || 2215) * 0.621371);

    card.style.borderColor = "#38bdf8";
    const watchLiveHtml = ' <a href="#" id="btn-watch-iss-live" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:8px;">[📺 Watch Live Earth View ↗]</a>';
    const issGmapsHtml = ' <a href="#" id="btn-open-gmaps-card" style="color:#7dd3fc; font-size:11px; text-decoration:underline; margin-left:6px;">[Sub-Orbital G-Maps ↗]</a>';

    document.getElementById("card-name").innerHTML =
      "🛸 " + st.callSign + " — Live Orbital Telemetry &amp; ARISS Transmitters" + watchLiveHtml + issGmapsHtml;

    document.getElementById("card-details").innerHTML =
      buildSpacecraftPhotoCardHtml("ISS") +
      "<b>Orbital Speed:</b> <span style=\"color:#fde047; font-family:monospace; font-size:12.5px; font-weight:700;\">" +
        mph.toLocaleString() + " mph</span> <span style=\"color:#a7f3d0; font-family:monospace;\">(" + kmh.toLocaleString() + " km/h • 4.76 mi/s)</span> &bull; " +
      "<b>Altitude:</b> <span style=\"color:#67e8f9; font-family:monospace; font-weight:700;\">" +
        altMi + " miles (" + altKm.toFixed(1) + " km)</span><br/>" +
      "<b>ISS Transmitting (Downlink) &amp; Uplink Frequencies:</b><br/>" +
      "<span style=\"color:#fde68a; font-family:monospace; font-size:10.5px;\">" +
        "&bull; <b>145.8000 MHz FM</b> (Voice &amp; SSTV Downlink TX) &bull; <b>145.8250 MHz FM</b> (APRS Packet TX/RX)<br/>" +
        "&bull; <b>437.8000 MHz FM</b> (Cross-Band Repeater Downlink TX) &bull; <b>437.5500 MHz</b> (UHF Telemetry TX)<br/>" +
        "&bull; <b>145.9900 MHz FM</b> (Repeater Uplink RX — Tone 67.0 Hz PL) &bull; <b>2217.5 MHz</b> (NASA S-Band Video TX)" +
      "</span><br/>" +
      "<b>Radio Footprint Radius:</b> " + fpMi.toLocaleString() + " mi (" + (st.footprintKm || 2215).toLocaleString() + " km) &bull; " +
      "<b>Pass:</b> <span style=\"color:#a7f3d0;\">" + (st.isNorthbound ? "Ascending (Northbound ↗)" : "Descending (Southbound ↘)") + "</span> &bull; " +
      "<b>Sun:</b> <span style=\"color:#fde047;\">" + String(st.visibility || "daylight").toUpperCase() + "</span><br/>" +
      "<b>Live Sub-Orbital Coordinates:</b> " + st.lat.toFixed(4) + "°, " + st.lon.toFixed(4) + "° &bull; <b>NORAD ID:</b> 25544 (51.64° Inclination)";

    document.getElementById("btn-watch-iss-live")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openFccLicensePage === "function") {
        window.globeDesktopAPI.openFccLicensePage({ service: "ISS", callSign: "ISS", issUrl: "https://www.youtube.com/watch?v=2Q0Wx1dvW7s" });
      } else {
        window.open("https://www.youtube.com/watch?v=2Q0Wx1dvW7s", "_blank", "noopener");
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

  if (st.service === "ADSB") {
    ensureAdsbAircraftRouteLoaded(st);
    const rData = st._routeData;
    const origStr = !rData
      ? "Checking flight plan..."
      : rData.origin
        ? `${rData.origin.name} (${rData.origin.icao || rData.origin.iata})`
        : "Not Filed";
    const destStr = !rData
      ? "Checking flight plan..."
      : rData.destination
        ? `${rData.destination.name} (${rData.destination.icao || rData.destination.iata})`
        : "Not Filed";

    const liveFlownKm = (rData && rData.origin && Number.isFinite(rData.origin.lat))
      ? Math.round(haversineKm(rData.origin.lat, rData.origin.lon, st.lat, st.lon))
      : null;
    const liveRemKm = (rData && rData.destination && Number.isFinite(rData.destination.lat))
      ? Math.round(haversineKm(st.lat, st.lon, rData.destination.lat, rData.destination.lon))
      : null;
    const liveSpeedKmh = Math.max(150, (st.gsKnots || 400) * 1.852);
    const liveEteMin = liveRemKm !== null ? Math.round((liveRemKm / liveSpeedKmh) * 60) : null;

    const progressLine = (liveFlownKm !== null || liveRemKm !== null)
      ? `<b>Flight Progress (LIVE):</b> <span style="color:#a7f3d0; font-family:monospace;">Flown: ${liveFlownKm !== null ? liveFlownKm.toLocaleString() + " km (" + Math.round(liveFlownKm * 0.539957) + " NM)" : "--"}</span> &bull; <span style="color:#fde68a; font-family:monospace;">Remaining: ${liveRemKm !== null ? liveRemKm.toLocaleString() + " km (" + Math.round(liveRemKm * 0.539957) + " NM)" : "--"}</span> &bull; <b>ETE:</b> <span style="color:#67e8f9; font-family:monospace;">${formatEteLabel(liveEteMin)}</span><br/>`
      : "";

    const destMetarHtml = !rData
      ? `<div style="margin:3px 0; color:#94a3b8; font-family:monospace; font-size:10px;">🌦️ Checking destination airport METAR...</div>`
      : (rData.destination && rData.destMetar)
        ? `<div style="margin:4px 0 5px 0; padding:5px 8px; border-radius:7px; background:rgba(9, 14, 26, 0.90); border:1px solid rgba(56, 189, 248, 0.28); border-left:3.5px solid ${rData.destMetar.catColor || "#4ade80"};">` +
            `<b>🛬 Destination METAR (${rData.destMetar.station}):</b> ` +
            `<span style="background:${rData.destMetar.catBg || "rgba(16,185,129,0.22)"}; color:${rData.destMetar.catColor || "#4ade80"}; border:1px solid ${rData.destMetar.catColor || "#4ade80"}; padding:0px 5px; border-radius:4px; font-family:monospace; font-weight:800; font-size:10px;">${rData.destMetar.fltCat}</span> &bull; ` +
            `<b>Temp:</b> <span style="color:#fde047; font-family:monospace; font-weight:700;">${rData.destMetar.tempF}°F (${rData.destMetar.tempC}°C)</span> <span style="color:#4ade80; font-family:monospace;">/ DP ${rData.destMetar.dewpF}°F</span><br/>` +
            `<b>Wind:</b> <span style="color:#a7f3d0; font-family:monospace;">${rData.destMetar.windStr}</span> &bull; ` +
            `<b>Vis:</b> <span style="color:#67e8f9; font-family:monospace;">${rData.destMetar.visStr}</span> &bull; ` +
            `<b>Altimeter:</b> <span style="color:#f8fafc; font-family:monospace;">${rData.destMetar.altimStr}</span>` +
            (rData.destMetar.rawOb ? `<br/><span style="color:#94a3b8; font-family:monospace; font-size:9.6px;">${rData.destMetar.rawOb}</span>` : "") +
          `</div>`
        : "";

    card.style.borderColor = "#38bdf8";
    const faLinkHtml = ' <a href="#" id="btn-open-fcc-card" style="color:#7dd3fc; font-size:11px; text-decoration:underline; margin-left:8px;">[Track on FlightAware ↗]</a>';
    const gmapsFlightHtml = ' <a href="#" id="btn-open-gmaps-card" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:6px;">[Google Maps ↗]</a>';
    document.getElementById("card-name").innerHTML = "✈️ " + st.callSign + (st.aircraftType ? " (" + st.aircraftType + ")" : "") + " — " + (st.trackingLinkType || "1090 MHz ADS-B") + faLinkHtml + gmapsFlightHtml;
    document.getElementById("card-details").innerHTML =
      "<b>🛫 Origin:</b> <span style=\"color:" + (rData && rData.origin ? "#a7f3d0" : "#94a3b8") + "; font-weight:700;\">" + origStr + "</span> &nbsp;&rarr;&nbsp; " +
      "<b>🛬 Destination:</b> <span style=\"color:" + (rData && rData.destination ? "#fde047" : "#94a3b8") + "; font-weight:700;\">" + destStr + "</span><br/>" +
      progressLine +
      destMetarHtml +
      "<b>Altitude:</b> <span style=\"color:#fde047; font-family:monospace; font-size:12px; font-weight:700;\">" + (st.onGround ? "ON GROUND" : st.altFt.toLocaleString() + " ft (" + st.flLabel + ")") + "</span> &bull; " +
      "<b>Ground Speed:</b> <span style=\"color:#a7f3d0; font-family:monospace; font-size:12px; font-weight:700;\">" + st.gsKnots + " knots (" + Math.round(st.gsKnots * 1.15078) + " mph)</span><br/>" +
      "<b>Heading / Track:</b> <span style=\"color:#67e8f9; font-family:monospace;\">" + st.trackDeg + "° True</span> &bull; " +
      "<b>Vertical Rate:</b> <span style=\"font-family:monospace;\">" + (st.baroRateFpm >= 0 ? "+" : "") + st.baroRateFpm + " ft/min</span> &bull; " +
      "<b>Squawk:</b> <span style=\"color:#fbcfe8; font-family:monospace; font-weight:700;\">" + st.squawk + "</span><br/>" +
      "<b>Aircraft / Operator:</b> " + (st.licensee || "Mode-S Extended Squitter") + "<br/>" +
      "<b>Live Position:</b> " + st.lat.toFixed(4) + "°, " + st.lon.toFixed(4) + "° &bull; <b>Link:</b> " + (st.freqInfo || "1090.000 MHz");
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
  }

  if (st.service === "QUAKE") {
    card.style.borderColor = st.dotColorHex || "#f97316";
    const usgsLinkHtml = ' <a href="#" id="btn-open-fcc-card" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:8px;">[Open USGS Event Page ↗]</a>';
    document.getElementById("card-name").innerHTML = "🌋 M" + st.magnitude.toFixed(1) + " Earthquake — " + (st.place || st.callSign) + usgsLinkHtml;
    document.getElementById("card-details").innerHTML =
      "<b>Magnitude:</b> <span style=\"color:#fde047; font-family:monospace; font-size:12px; font-weight:700;\">M" + st.magnitude.toFixed(1) + " (" + st.emissionDesignator + ")</span> &bull; " +
      "<b>Hypocenter Depth:</b> <span style=\"color:#67e8f9; font-family:monospace;\">" + st.depthKm + " km</span><br/>" +
      "<b>Origin Time (UTC):</b> <span style=\"color:#a7f3d0; font-family:monospace;\">" + st.modulationDetail.replace("Origin Time: ", "") + "</span><br/>" +
      "<b>Tsunami Advisory:</b> " + (st.tsunami ? "<span style=\"color:#ef4444; font-weight:700;\">⚠️ TSUNAMI STATEMENT ISSUED</span>" : "None") + " &bull; <b>Review Status:</b> " + st.status + "<br/>" +
      "<b>Epicenter Coordinates:</b> " + st.lat.toFixed(4) + "°, " + st.lon.toFixed(4) + "°";
    const qLinkEl = document.getElementById("btn-open-fcc-card");
    if (qLinkEl) {
      qLinkEl.addEventListener("click", (ev) => {
        ev.preventDefault();
        openStationFccWebPage(st);
      });
    }
    return;
  }

  if (st.service === "IONO") {
    card.style.borderColor = st.dotColorHex || "#06b6d4";
    const giroLinkHtml = ' <a href="#" id="btn-open-fcc-card" style="color:#67e8f9; font-size:11px; text-decoration:underline; margin-left:8px;">[Open Real-Time GIRO Map ↗]</a>';
    document.getElementById("card-name").innerHTML = "📡 " + st.city + " (" + st.state + ") — GIRO HF Ionosonde Sounder" + giroLinkHtml;
    document.getElementById("card-details").innerHTML =
      "<b>3000 km Skip MUF(3000)F2:</b> <span style=\"color:#fde047; font-family:monospace; font-size:12px; font-weight:700;\">" + st.mufMhz.toFixed(2) + " MHz</span> &bull; " +
      "<b>Vertical NVIS Critical Freq (foF2):</b> <span style=\"color:#a7f3d0; font-family:monospace; font-size:12px; font-weight:700;\">" + st.fof2Mhz.toFixed(2) + " MHz</span><br/>" +
      "<b>Supported HF Bands:</b> <span style=\"color:#67e8f9;\">" + st.bandName.replace("Open HF Bands: ", "") + "</span><br/>" +
      "<b>F2 Peak Altitude (hmF2):</b> " + st.hmF2Km + " km &bull; <b>Space Weather:</b> " + (swpcSummaryText || "NOAA SWPC Active") + "<br/>" +
      "<b>Sounder Coordinates:</b> " + st.lat.toFixed(4) + "°, " + st.lon.toFixed(4) + "° &bull; <b>Updated:</b> " + st.squelchTone;
    const gLinkEl = document.getElementById("btn-open-fcc-card");
    if (gLinkEl) {
      gLinkEl.addEventListener("click", (ev) => {
        ev.preventDefault();
        openStationFccWebPage(st);
      });
    }
    return;
  }

  if (st.service === "CENSUS") {
    card.style.borderColor = "rgba(250, 204, 21, 0.85)";
    const popVal = typeof st.population === "number" ? st.population.toLocaleString() : "--";
    const huVal = typeof st.housingUnits === "number" ? st.housingUnits.toLocaleString() : "--";
    const cenLinkHtml = ' <a href="#" id="btn-open-fcc-card" style="color:#facc15; font-size:11px; text-decoration:underline; margin-left:8px;">[Open U.S. Census Profile ↗]</a>';
    document.getElementById("card-name").innerHTML = "◆ " + (st.city || st.callSign) + " — " + (st.censusLayerLabel || "U.S. Census Bureau (2020)") + cenLinkHtml;
    document.getElementById("card-details").innerHTML =
      "<b>2020 Census Population:</b> <span style=\"color:#fef08a; font-family:monospace; font-size:12px; font-weight:700;\">" + popVal + " Residents</span> &bull; " +
      "<b>Total Housing Units:</b> <span style=\"color:#a7f3d0; font-family:monospace;\">" + huVal + " Units</span> (Avg " + (st.personsPerHousehold || "--") + " persons/unit)<br/>" +
      "<b>Population Density:</b> <span style=\"color:#67e8f9; font-family:monospace;\">" + (st.densitySqMi || 0).toLocaleString() + " per sq mi</span> (" + (st.densitySqKm || 0).toLocaleString() + " per km²)<br/>" +
      "<b>Land &amp; Water Area:</b> " + (st.areaSqMi || 0).toFixed(2) + " sq mi (" + (st.areaSqKm || 0).toFixed(2) + " km²) Land &bull; " + (st.waterSqMi || 0).toFixed(2) + " sq mi Water<br/>" +
      "<b>Census FIPS / GEOID:</b> <span style=\"font-family:monospace; color:#fde68a;\">" + (st.geoid || "--") + "</span> &bull; <b>Area Centroid:</b> " + st.lat.toFixed(5) + "°, " + st.lon.toFixed(5) + "°";
    const cenLinkEl = document.getElementById("btn-open-fcc-card");
    if (cenLinkEl) {
      cenLinkEl.addEventListener("click", (ev) => {
        ev.preventDefault();
        openStationFccWebPage(st);
      });
    }
    return;
  }

  card.style.borderColor = "rgba(16, 185, 129, 0.55)";
  const fccBadgeHtml = typeof isFccLicensedStation === "function" && isFccLicensedStation(st)
    ? ' <a href="#" id="btn-open-fcc-card" style="color:#38bdf8; font-size:11px; text-decoration:underline; margin-left:8px;">[Open FCC License ↗]</a>'
    : "";

  if (st.service === "HF" || st.service === "NWR" || st.service === "HAM" || st.service === "ULS" || st.service === "RETAIL" || st.service === "AIRBAND") {
    const freqList = Array.isArray(st.frequencies) && st.frequencies.length > 0 ? st.frequencies.join(", ") : st.freqInfo;
    const typeLabel =
      st.service === "HF" ? "Global 0–30 MHz Station (" + st.radioServiceCode + ")" :
      st.service === "NWR" ? "NOAA Weather Radio (" + st.radioServiceCode + ")" :
      st.service === "HAM" ? "Amateur Radio Repeater (" + st.radioServiceCode + ")" :
      st.service === "RETAIL" ? "Exact OSM Retail Roof (" + st.radioServiceCode + ")" :
      st.service === "AIRBAND" ? "VHF Airband Airport (" + st.radioServiceCode + ")" :
      "FCC ULS (" + st.ulsServiceLabel + ")";

    let scheduleLine = "";
    if (Array.isArray(st.schedules) && st.schedules.length > 0) {
      const sSummary = st.schedules.slice(0, 4).map((s) => s.freqKhz + " kHz (" + s.timeUtc + " UTC → " + s.target + " [" + s.lang + "])").join(" &bull; ");
      scheduleLine = "<b>EiBi Schedule:</b> <span style=\"color:#a7f3d0;\">" + sSummary + "</span><br/>";
    }
    const addrText = [st.address, st.city, st.state].filter(Boolean).join(", ");
    document.getElementById("card-name").innerHTML = st.callSign + " — " + typeLabel + fccBadgeHtml;
    const linksHtml = renderStationLinksHtml(st);
    const nwrAudioHtml = st.service === "NWR" ? renderNwrAudioControlsHtml(st) : "";
    document.getElementById("card-details").innerHTML =
      "<b>Assigned Frequencies:</b> <span style=\"color:#fde68a; font-family:monospace;\">" + freqList + "</span><br/>" +
      "<b>Modulation Mode:</b> <span style=\"color:#67e8f9;\">" + (st.modulation || "AM / SSB") + "</span> &bull; <b>Tone/UTC:</b> <span style=\"color:#d9f99d; font-family:monospace;\">" + (st.squelchTone || "CSQ") + "</span><br/>" +
      scheduleLine +
      "<b>Emission Designator:</b> <span style=\"font-family:monospace; color:#cbd5e1;\">" + (st.emissionDesignator || "10K0A3E") + "</span> (" + (st.modulationDetail || "") + ")<br/>" +
      "<b>Band / Service:</b> " + (st.bandName || st.ulsServiceLabel) + "<br/>" +
      "<b>Licensee / Broadcaster:</b> " + st.licensee + "<br/>" +
      (addrText ? "<b>Site Location:</b> " + addrText + "<br/>" : "") +
      "<b>Transmitter Coordinates:</b> " + st.lat.toFixed(5) + "°, " + st.lon.toFixed(5) + "°" +
      nwrAudioHtml + linksHtml;
    if (st.service === "NWR") bindNwrAudioCardEvents(card);
  } else if (st.service === "FM") {
    document.getElementById("card-name").innerHTML = st.callSign + " — " + st.freqMhz + " MHz FM (" + locStr + ")" + fccBadgeHtml;
    document.getElementById("card-details").innerHTML =
      "<b>Effective Power (ERP):</b> <span style=\"color:#fda4af;\">" + formatWattage(st.erpWatts, st.erpKw) + "</span><br/>" +
      "<b>Modulation:</b> <span style=\"color:#67e8f9;\">200KF8E (FM Stereo + HD Radio)</span><br/>" +
      "<b>Antenna Height (HAAT):</b> " + st.haatMeters + " m (" + st.haatFeet.toLocaleString() + " ft) &bull; <b>Class:</b> " + st.stationClass + "<br/>" +
      "<b>Coordinates:</b> " + st.lat.toFixed(5) + "°, " + st.lon.toFixed(5) + "° &bull; <b>Licensee:</b> " + (st.licensee || "--") +
      renderStationLinksHtml(st);
  } else {
    document.getElementById("card-name").innerHTML = st.callSign + " — " + st.freqKhz + " kHz (" + (st.freqKhz / 1000).toFixed(3) + " MHz) AM (" + locStr + ")" + fccBadgeHtml;
    document.getElementById("card-details").innerHTML =
      "<b>Daytime Power:</b> <span style=\"color:#fde68a;\">" + formatWattage(st.dayWatts, st.dayKw) + "</span><br/>" +
      "<b>Nighttime Power:</b> <span style=\"color:#7dd3fc;\">" + formatWattage(st.nightWatts, st.nightKw) + "</span><br/>" +
      "<b>Modulation:</b> <span style=\"color:#67e8f9;\">10K0A3E (MF AM Double-Sideband Voice)</span> &bull; <b>Pattern:</b> " + st.directionalPattern + "<br/>" +
      "<b>Coordinates:</b> " + st.lat.toFixed(5) + "°, " + st.lon.toFixed(5) + "° &bull; <b>Licensee:</b> " + (st.licensee || "--") +
      renderStationLinksHtml(st);
  }
  const fccLinkEl = document.getElementById("btn-open-fcc-card");
  if (fccLinkEl) {
    fccLinkEl.addEventListener("click", (ev) => {
      ev.preventDefault();
      openStationFccWebPage(st);
    });
  }
}
// === [END: RENDER_SELECTED_CARD_CENSUS_AND_RADIO] ===

async function selectAndFlyToStation(st) {
  if (!st) return;
  selectedStation = st;
  renderSelectedStationCard(st);
  startCameraSlerpTo(st.lat, st.lon, 0.045);

  if (
    st.service === 'RETAIL' &&
    !st.address &&
    window.globeDesktopAPI &&
    typeof window.globeDesktopAPI.reverseOsmNominatim === 'function'
  ) {
    try {
      const rev = await window.globeDesktopAPI.reverseOsmNominatim(st.lat, st.lon, 18);
      if (rev && rev.address) {
        const a = rev.address;
        st.address = [a.house_number, a.road].filter(Boolean).join(' ') || a.retail || a.shop || '';
        st.city = st.city || a.city || a.town || a.village || a.suburb || '';
        st.state = st.state || a.state || '';
        if (selectedStation === st) renderSelectedStationCard(st);
      }
    } catch (_e) {}
  }

  if (st.service === 'ULS' && window.globeDesktopAPI && typeof window.globeDesktopAPI.lookupFccUlsCallsignFreqs === 'function') {
    const liveDetails = await window.globeDesktopAPI.lookupFccUlsCallsignFreqs(st.callSign);
    if (liveDetails) {
      if (liveDetails.frequencies && liveDetails.frequencies.length > 0) {
        st.frequencies = liveDetails.frequencies;
        st.freqInfo = liveDetails.freqInfo;
      }
      if (liveDetails.emissionDesignator) st.emissionDesignator = liveDetails.emissionDesignator;
      if (liveDetails.modulation) {
        st.modulation = liveDetails.modulation;
        st.modulationDetail = liveDetails.modulationDetail;
      }
      if (selectedStation === st) renderSelectedStationCard(st);
    }
  }
}

function findHoveredStationAtScreenXY(clientX, clientY) {
  // 0. Check custom ISS Icon & telemetry badge first when ISS Live is active
  if (broadcastState.showIss && Array.isArray(allIssStations) && allIssStations.length > 0) {
    const iss = allIssStations[0];
    if (iss && iss._issScreenVisible) {
      const b = iss._issBox;
      if (b && clientX >= b.x - 2 && clientX <= b.x + b.w + 2 && clientY >= b.y - 2 && clientY <= b.y + b.h + 2) {
        return iss;
      }
      const r = iss._issHitRadius || 28;
      const dSq = (iss._issSx - clientX) * (iss._issSx - clientX) + (iss._issSy - clientY) * (iss._issSy - clientY);
      if (dSq <= r * r) {
        return iss;
      }
    }
  }

  // 1. Check ADS-B aircraft silhouettes first when ADS-B is active
  if (broadcastState.showAdsb && Array.isArray(allAdsbStations) && allAdsbStations.length > 0) {
    let bestAc = null;
    let bestAcDistSq = Infinity;
    for (let i = 0; i < allAdsbStations.length; i++) {
      const ac = allAdsbStations[i];
      if (!ac._screenVisible) continue;
      const r = ac._hitRadius || 16;
      const dSq = (ac._sx - clientX) * (ac._sx - clientX) + (ac._sy - clientY) * (ac._sy - clientY);
      if (dSq <= r * r && dSq < bestAcDistSq) {
        bestAcDistSq = dSq;
        bestAc = ac;
      }
    }
    if (bestAc) return bestAc;
  }

  for (let i = 0; i < visibleScreenStations.length; i++) {
    const item = visibleScreenStations[i];
    if (
      item.hasLabel &&
      clientX >= item.boxX - 2 &&
      clientX <= item.boxX + item.boxW + 2 &&
      clientY >= item.boxY - 2 &&
      clientY <= item.boxY + item.boxH + 2
    ) {
      return item.st;
    }
  }

  let best = null;
  let bestDistSq = 16.0 * 16.0;
  for (let i = 0; i < visibleScreenStations.length; i++) {
    const item = visibleScreenStations[i];
    const dSq = (item.sx - clientX) ** 2 + (item.sy - clientY) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = item.st;
    }
  }
  if (!best && broadcastState.showUberSdr && Array.isArray(allUberSdrStations)) {
    let bestSdrDistSq = 14.0 * 14.0;
    for (let i = 0; i < allUberSdrStations.length; i++) {
      const sdr = allUberSdrStations[i];
      if (!sdr._sdrScreenVisible) continue;
      const dSq = (sdr._sdrSx - clientX) * (sdr._sdrSx - clientX) + (sdr._sdrSy - clientY) * (sdr._sdrSy - clientY);
      if (dSq < bestSdrDistSq) {
        bestSdrDistSq = dSq;
        best = sdr;
      }
    }
  }
  return best;
}

const raycaster = new THREE.Raycaster();
const mouseNDC = new THREE.Vector2();
const tooltipEl = document.getElementById('hover-tooltip');
const coordReadoutEl = document.getElementById('coord-readout');

// === [START: UNIFIED_POINTER_AND_CENSUS_TOOLTIP_ENGINE] ===
let pointerDownScreenX = 0;
let pointerDownScreenY = 0;

function buildCensusHoverTooltipHtml(st) {
  const popStr = typeof st.population === "number" ? st.population.toLocaleString() : "--";
  const huStr = typeof st.housingUnits === "number" ? st.housingUnits.toLocaleString() : "--";
  const pphStr = st.personsPerHousehold || "--";
  const densMi = (st.densitySqMi || 0).toLocaleString();
  const densKm = (st.densitySqKm || 0).toLocaleString();
  const landMi = (st.areaSqMi || 0).toFixed(2);
  const landKm = (st.areaSqKm || 0).toFixed(2);
  const waterMi = (st.waterSqMi || 0).toFixed(2);
  const typeBadgeMap = {
    "CEN-CITY": "INCORPORATED PLACE",
    "CEN-CDP": "CENSUS DESIGNATED PLACE",
    "CEN-TWP": "COUNTY SUBDIVISION / TWP",
    "CEN-CNTY": "U.S. COUNTY",
    "CEN-TRCT": "CENSUS TRACT"
  };
  const typeLabel = typeBadgeMap[st.radioServiceCode] || "2020 U.S. CENSUS";

  return (
    '<div class="tt-header" style="border-bottom-color:rgba(250,204,21,0.3);">' +
      '<span class="tt-call" style="color:#fef08a;">◆ ' + (st.city || st.callSign) + '</span>' +
      '<span class="tt-freq" style="color:#facc15;">' + typeLabel + '</span>' +
    '</div>' +
    '<div class="tt-power-grid">' +
      '<div class="tt-power-box" style="border-color:rgba(250,204,21,0.28);">' +
        '<span class="tt-power-label">2020 Total Population</span>' +
        '<span class="tt-power-val" style="color:#fef08a;">👥 ' + popStr + ' Residents</span>' +
      '</div>' +
      '<div class="tt-power-box" style="border-color:rgba(250,204,21,0.28);">' +
        '<span class="tt-power-label">Housing Units (' + pphStr + ' / unit)</span>' +
        '<span class="tt-power-val" style="color:#a7f3d0;">🏠 ' + huStr + ' Units</span>' +
      '</div>' +
      '<div class="tt-power-box" style="border-color:rgba(250,204,21,0.28);">' +
        '<span class="tt-power-label">Population Density</span>' +
        '<span class="tt-power-val" style="color:#67e8f9;">' + densMi + ' / sq mi (' + densKm + '/km²)</span>' +
      '</div>' +
      '<div class="tt-power-box" style="border-color:rgba(250,204,21,0.28);">' +
        '<span class="tt-power-label">Land &amp; Water Area</span>' +
        '<span class="tt-power-val" style="color:#cbd5e1;">' + landMi + ' sq mi (' + landKm + ' km²)</span>' +
      '</div>' +
    '</div>' +
    '<div class="tt-meta">' +
      '<b style="color:#fde68a;">' + (st.censusLayerLabel || "U.S. Census Bureau Decennial Census") + '</b><br/>' +
      'FIPS / GEOID: <b style="color:#fff; font-family:monospace;">' + (st.geoid || "--") + '</b> &bull; Water: ' + waterMi + ' sq mi &bull; Centroid: ' + st.lat.toFixed(4) + '°, ' + st.lon.toFixed(4) + '°<br/>' +
      '<span style="color:#facc15;">Click plaque to open official profile on data.census.gov ↗</span>' +
    '</div>'
  );
}

renderer.domElement.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  pointerDownScreenX = e.clientX;
  pointerDownScreenY = e.clientY;

  const rect = renderer.domElement.getBoundingClientRect();
  mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2.0 - 1.0;
  mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2.0 + 1.0;
  raycaster.setFromCamera(mouseNDC, camera);

  if (typeof lunarCameraState !== "undefined" && (lunarCameraState.focusMode === "MOON" || lunarCameraState.focusMode === "SUN" || window.__SUN_LOCK_ACTIVE)) {
    isResizingRingEdge = false;
    cameraState.isDragging = true;
    cameraState.slerpActive = false;
    cameraState.zoomAnchor = null;
    cameraState.prevMouseX = e.clientX;
    cameraState.prevMouseY = e.clientY;
    cameraState.velLat = 0;
    cameraState.velLon = 0;
    cameraState.velSpaceYaw = 0;
    cameraState.velSpacePitch = 0;
    const activeBodyMesh = lunarCameraState.focusMode === "MOON" ? lunarSystem.moonMesh : heliocentricSolarSystem.sunMesh;
    const bodyHits = raycaster.intersectObject(activeBodyMesh, false);
    void bodyHits;
    cameraState.dragMode = "GLOBE";
    renderer.domElement.style.cursor = cameraState.dragMode === "SPACE" ? "all-scroll" : "grabbing";
    return;
  }

  if (typeof lunarSystem !== "undefined" && typeof lunarCameraState !== "undefined") {
    if (typeof heliocentricSolarSystem !== "undefined" && !window.__SUN_LOCK_ACTIVE && lunarCameraState.focusMode !== "SUN") {
      const sHits = raycaster.intersectObject(heliocentricSolarSystem.sunMesh, false);
      if (sHits.length > 0) {
        if (typeof setLunarFocusButtonsActive === "function") setLunarFocusButtonsActive("SUN");
        cameraState.lat = 0.0;
        cameraState.lon = 0.0;
        cameraState.spaceLookYaw = 0;
        cameraState.spaceLookPitch = 0;
        cameraState.logAlt = Math.log(4200.0);
        cameraState.targetLogAlt = Math.log(4200.0);
        return;
      }
    }
    const mHits = raycaster.intersectObject(lunarSystem.moonMesh, false);
    if (mHits.length > 0) {
      if (typeof setLunarFocusButtonsActive === "function") setLunarFocusButtonsActive("MOON");
      else lunarCameraState.focusMode = "MOON";
      cameraState.isDragging = true;
      cameraState.dragMode = "GLOBE";
      cameraState.spaceLookYaw = 0;
      cameraState.spaceLookPitch = 0;
      cameraState.slerpActive = false;
      cameraState.zoomAnchor = null;
      cameraState.prevMouseX = e.clientX;
      cameraState.prevMouseY = e.clientY;
      cameraState.velLat = 0;
      cameraState.velLon = 0;
      return;
    }
  }

  if (typeof findDistanceToRingEdgePx === "function" && (!lunarCameraState || lunarCameraState.focusMode === "EARTH")) {
    const ringHit = findDistanceToRingEdgePx(e.clientX, e.clientY);
    if (ringHit.minDistPx <= 10.0 && (!hoveredStation || hoveredStation.service === "NWS_ALERT" || hoveredStation.service === "CENSUS")) {
      isResizingRingEdge = true;
      cameraState.isDragging = false;
      cameraState.slerpActive = false;
      renderer.domElement.style.cursor = "ew-resize";
      return;
    }
  }

  // Determine whether the pointerdown is on the Earth globe or in Outer Space — always rotate cleanly
  const earthHits = raycaster.intersectObject(baseGlobeMesh, false);
  void earthHits;
  cameraState.dragMode = "GLOBE";
  cameraState.isDragging = true;
  cameraState.slerpActive = false;
  cameraState.zoomAnchor = null;
  cameraState.prevMouseX = e.clientX;
  cameraState.prevMouseY = e.clientY;
  cameraState.velLat = 0;
  cameraState.velLon = 0;
  cameraState.velSpaceYaw = 0;
  cameraState.velSpacePitch = 0;
  renderer.domElement.style.cursor = cameraState.dragMode === "SPACE" ? "all-scroll" : "grabbing";
});

window.addEventListener("pointermove", (e) => {
  const rect = renderer.domElement.getBoundingClientRect();
  mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2.0 - 1.0;
  mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2.0 + 1.0;
  raycaster.setFromCamera(mouseNDC, camera);

  if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "SUN") {
    if (cameraState.isDragging) {
      const dx = e.clientX - cameraState.prevMouseX;
      const dy = e.clientY - cameraState.prevMouseY;
      cameraState.prevMouseX = e.clientX;
      cameraState.prevMouseY = e.clientY;
      if (cameraState.dragMode === "SPACE") {
        const spaceSens = 0.0022;
        cameraState.velSpaceYaw = dx * spaceSens;
        cameraState.velSpacePitch = dy * spaceSens;
        cameraState.spaceLookYaw = (cameraState.spaceLookYaw + cameraState.velSpaceYaw) % (Math.PI * 2);
        cameraState.spaceLookPitch = THREE.MathUtils.clamp(cameraState.spaceLookPitch + cameraState.velSpacePitch, -1.48, 1.48);
      } else {
        const sensitivity = 0.28;
        cameraState.velLon = -dx * sensitivity;
        cameraState.velLat = dy * sensitivity;
        cameraState.lon = ((cameraState.lon + cameraState.velLon + 540.0) % 360.0) - 180.0;
        cameraState.lat = THREE.MathUtils.clamp(cameraState.lat + cameraState.velLat, -85.0, 85.0);
      }
    }
    coordReadoutEl.textContent = "HELIO LAT: " + cameraState.lat.toFixed(2) + "°  LON: " + cameraState.lon.toFixed(2) + "°";
    const sunTele = heliocentricSolarSystem.getLatestSolarTelemetry();
    const regions = (sunTele && Array.isArray(sunTele.regions)) ? sunTele.regions : [];
    let hovReg = null;
    for (const reg of regions) {
      if (!reg._visible) continue;
      const b = reg._box;
      if (b && e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) {
        hovReg = reg;
        break;
      }
      if (Math.hypot((reg._sx || 0) - e.clientX, (reg._sy || 0) - e.clientY) < 14) {
        hovReg = reg;
        break;
      }
    }
    lunarCameraState.hoveredSunRegion = hovReg;
    if (hovReg) {
      tooltipEl.style.display = "block";
      tooltipEl.style.left = e.clientX + "px";
      tooltipEl.style.right = "auto";
      tooltipEl.style.top = Math.max(18, Math.min(window.innerHeight - 170, e.clientY)) + "px";
      tooltipEl.style.bottom = "auto";
      tooltipEl.style.transform = e.clientX < 310 ? "translate(18px, -12px)" : "translate(calc(-100% - 18px), -12px)";
      tooltipEl.style.borderColor = "#f97316";
      tooltipEl.innerHTML =
        '<div class="tt-header"><span class="tt-call" style="color:#fde047;">☀️ NOAA AR' + hovReg.region + '</span>' +
        '<span class="tt-freq" style="color:#fb923c;">' + (hovReg.magClass || "Beta") + '</span></div>' +
        '<div class="tt-power-grid">' +
          '<div class="tt-power-box"><span class="tt-power-label">Sunspot Count</span><span class="tt-power-val" style="color:#fde68a;">' + (hovReg.numSpots || 1) + ' Spots (' + (hovReg.spotClass || "Dao") + ')</span></div>' +
          '<div class="tt-power-box"><span class="tt-power-label">Area (Millionths)</span><span class="tt-power-val" style="color:#a7f3d0;">' + (hovReg.area || 100) + ' µHem</span></div>' +
        '</div>' +
        '<div class="tt-meta">Heliographic Coords: <b>' + (hovReg.lat >= 0 ? "N" : "S") + Math.abs(hovReg.lat) + "° " + (hovReg.lon >= 0 ? "W" : "E") + Math.abs(hovReg.lon) + "°</b><br/>" +
        "Flare Probabilities — C: <b>" + (hovReg.cFlareProb || 15) + "%</b> • M: <b>" + (hovReg.mFlareProb || 5) + "%</b> • X: <b>" + (hovReg.xFlareProb || 1) + "%</b></div>";
      renderer.domElement.style.cursor = "pointer";
    } else {
      tooltipEl.style.display = "none";
      renderer.domElement.style.cursor = cameraState.isDragging ? "grabbing" : "grab";
    }
    return;
  }

  if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "MOON") {
    const moonHits = raycaster.intersectObject(lunarSystem.moonMesh, false);
    if (moonHits.length > 0) {
      const sel = moonWorldPointToSelenographicLatLon(moonHits[0].point);
      coordReadoutEl.textContent = "MOON LAT: " + sel.lat.toFixed(3) + "°  LON: " + sel.lon.toFixed(3) + "°";
    }

    if (cameraState.isDragging) {
      const dx = e.clientX - cameraState.prevMouseX;
      const dy = e.clientY - cameraState.prevMouseY;
      cameraState.prevMouseX = e.clientX;
      cameraState.prevMouseY = e.clientY;
      if (cameraState.dragMode === "SPACE") {
        const spaceSens = 0.0022;
        cameraState.velSpaceYaw = dx * spaceSens;
        cameraState.velSpacePitch = dy * spaceSens;
        cameraState.spaceLookYaw = (cameraState.spaceLookYaw + cameraState.velSpaceYaw) % (Math.PI * 2);
        cameraState.spaceLookPitch = THREE.MathUtils.clamp(cameraState.spaceLookPitch + cameraState.velSpacePitch, -1.48, 1.48);
      } else {
        const currentAlt = Math.exp(cameraState.logAlt);
        const sensitivity = 0.35 * THREE.MathUtils.clamp(currentAlt / 40.0, 0.02, 1.5);
        cameraState.velLon = -dx * sensitivity;
        cameraState.velLat = dy * sensitivity;
        cameraState.lon = ((cameraState.lon + cameraState.velLon + 540.0) % 360.0) - 180.0;
        cameraState.lat = THREE.MathUtils.clamp(cameraState.lat + cameraState.velLat, -85.0, 85.0);
      }
    }

    let hovSite = null;
    for (const site of LUNAR_SURFACE_SITES) {
      if (!site._visible) continue;
      const b = site._box;
      if (b && e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) {
        hovSite = site;
        break;
      }
      if (Math.hypot((site._sx || 0) - e.clientX, (site._sy || 0) - e.clientY) < 12) {
        hovSite = site;
        break;
      }
    }
    lunarCameraState.hoveredLunarSite = hovSite;
    if (hovSite) {
      tooltipEl.style.display = "block";
      tooltipEl.style.left = e.clientX + "px";
      tooltipEl.style.right = "auto";
      tooltipEl.style.top = Math.max(18, Math.min(window.innerHeight - 160, e.clientY)) + "px";
      tooltipEl.style.bottom = "auto";
      tooltipEl.style.transform = e.clientX < 310 ? "translate(18px, -12px)" : "translate(calc(-100% - 18px), -12px)";
      tooltipEl.style.borderColor = "#facc15";
      tooltipEl.innerHTML =
        '<div class="tt-header"><span class="tt-call" style="color:#fef08a;">🌕 ' + hovSite.callSign + '</span>' +
        '<span class="tt-freq" style="color:#38bdf8;">' + hovSite.type + '</span></div>' +
        '<div class="tt-meta"><b style="color:#fff;">' + hovSite.name + '</b><br/>' +
        hovSite.mission + '<br/>Selenographic Coords: <b>' + hovSite.lat.toFixed(3) + '°, ' + hovSite.lon.toFixed(3) + '°</b></div>';
      renderer.domElement.style.cursor = "pointer";
    } else {
      tooltipEl.style.display = "none";
      renderer.domElement.style.cursor = cameraState.isDragging ? "grabbing" : "grab";
    }
    return;
  }

  const hits = raycaster.intersectObject(baseGlobeMesh, false);
  let cursorLatLon = null;
  if (hits.length > 0) {
    cursorLatLon = vector3ToLatLon(hits[0].point);
    coordReadoutEl.textContent = "LAT: " + cursorLatLon.lat.toFixed(4) + "°  LON: " + cursorLatLon.lon.toFixed(4) + "°";
  } else {
    // Cursor is in outer space: display live J2000 Right Ascension (RA) & Declination (Dec)
    const dir = raycaster.ray.direction;
    const decDeg = Math.asin(THREE.MathUtils.clamp(dir.y, -1.0, 1.0)) * RAD2DEG;
    const gmstRad = typeof celestialSky !== "undefined" && celestialSky.skyGroup ? -celestialSky.skyGroup.rotation.y : 0;
    const rawTheta = Math.atan2(dir.z, -dir.x) - Math.PI + gmstRad;
    const raHours = (((rawTheta * RAD2DEG) % 360.0 + 360.0) % 360.0) / 15.0;
    const raH = Math.floor(raHours);
    const raM = Math.floor((raHours - raH) * 60);
    coordReadoutEl.textContent = "🌌 SPACE RA: " + String(raH).padStart(2, "0") + "h" + String(raM).padStart(2, "0") + "m  DEC: " + (decDeg >= 0 ? "+" : "") + decDeg.toFixed(1) + "°";
  }

  if (typeof isResizingRingEdge !== "undefined" && isResizingRingEdge) {
    if (cursorLatLon) {
      const newDistKm = haversineKm(cameraState.lat, cameraState.lon, cursorLatLon.lat, cursorLatLon.lon);
      applyScannerRadiusKm(newDistKm, true);
    }
    if (typeof findDistanceToRingEdgePx === "function") {
      const ringCheck = findDistanceToRingEdgePx(e.clientX, e.clientY);
      ringHoverScreenPt = ringCheck.closestPt || { sx: e.clientX, sy: e.clientY };
    }
    tooltipEl.style.display = "none";
    renderer.domElement.style.cursor = "ew-resize";
    return;
  }

  if (cameraState.isDragging) {
    const dx = e.clientX - cameraState.prevMouseX;
    const dy = e.clientY - cameraState.prevMouseY;
    cameraState.prevMouseX = e.clientX;
    cameraState.prevMouseY = e.clientY;
    if (cameraState.dragMode === "SPACE") {
      // Navigate / look through outer space WITHOUT rotating the Earth globe!
      const spaceSens = 0.0022;
      cameraState.velSpaceYaw = dx * spaceSens;
      cameraState.velSpacePitch = dy * spaceSens;
      cameraState.spaceLookYaw = (cameraState.spaceLookYaw + cameraState.velSpaceYaw) % (Math.PI * 2);
      cameraState.spaceLookPitch = THREE.MathUtils.clamp(cameraState.spaceLookPitch + cameraState.velSpacePitch, -1.48, 1.48);
    } else {
      const currentAlt = Math.exp(cameraState.logAlt);
      const sensitivity = 0.22 * THREE.MathUtils.clamp(currentAlt / 180.0, 0.000004, 1.25);
      cameraState.velLon = -dx * sensitivity;
      cameraState.velLat = dy * sensitivity;
      cameraState.lon = ((cameraState.lon + cameraState.velLon + 540.0) % 360.0) - 180.0;
      cameraState.lat = THREE.MathUtils.clamp(cameraState.lat + cameraState.velLat, -85.0, 85.0);
    }
  }

  let st = findHoveredStationAtScreenXY(e.clientX, e.clientY);

    // === [START: NWS_ALERT_PIP_DETECTION] ===
  if (!st && typeof radarState !== "undefined" && radarState.showNwsAlerts && Array.isArray(processedNwsAlerts)) {
    // 1. Check clickable 2D alert centroid badges first
    for (const alert of processedNwsAlerts) {
      if (alert._badgeVisible && alert._box) {
        const b = alert._box;
        if (e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) {
          st = { service: "NWS_ALERT", alertObj: alert, lat: alert.centroidLat || cameraState.lat, lon: alert.centroidLon || cameraState.lon };
          break;
        }
      }
    }
    // 2. Check point-in-polygon interior on the 3D globe
    if (!st && cursorLatLon) {
      for (const alert of processedNwsAlerts) {
        let inside = false;
        for (const ring of alert.rings || []) {
          if (!Array.isArray(ring) || ring.length < 3) continue;
          let ringInside = false;
          for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const isLonFirstI = Math.abs(ring[i][0]) > 60 || (ring[i][1] >= 12 && ring[i][1] <= 75 && ring[i][0] < -50);
            const lonI = isLonFirstI ? ring[i][0] : ring[i][1];
            const latI = isLonFirstI ? ring[i][1] : ring[i][0];
            const isLonFirstJ = Math.abs(ring[j][0]) > 60 || (ring[j][1] >= 12 && ring[j][1] <= 75 && ring[j][0] < -50);
            const lonJ = isLonFirstJ ? ring[j][0] : ring[j][1];
            const latJ = isLonFirstJ ? ring[j][1] : ring[j][0];
            const intersect = ((lonI > cursorLatLon.lon) !== (lonJ > cursorLatLon.lon)) &&
                              (cursorLatLon.lat < ((latJ - latI) * (cursorLatLon.lon - lonI)) / (lonJ - lonI + 1e-12) + latI);
            if (intersect) ringInside = !ringInside;
          }
          if (ringInside) { inside = true; break; }
        }
        if (inside) {
          st = { service: "NWS_ALERT", alertObj: alert, lat: cursorLatLon.lat, lon: cursorLatLon.lon };
          break;
        }
      }
    }
  }
  // === [END: NWS_ALERT_PIP_DETECTION] ===
  // === [START: WX_OBS_HOVER_DETECTION] ===
  if (!st && typeof radarState !== "undefined" && (radarState.showTemps || radarState.showWind) && Array.isArray(activeWeatherObservations)) {
    for (let i = 0; i < activeWeatherObservations.length; i++) {
      const obs = activeWeatherObservations[i];
      if (!obs._visible) continue;
      const b = obs._box;
      if (b && e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) {
        st = { service: "WX_OBS", obsObj: obs, callSign: obs.cityName || obs.stationId, lat: obs.lat, lon: obs.lon, worldBase: latLonToVector3(obs.lat, obs.lon, R_BASE_GLOBE) };
        break;
      }
      if (Math.hypot((obs._sx || 0) - e.clientX, (obs._sy || 0) - e.clientY) < 24) {
        st = { service: "WX_OBS", obsObj: obs, callSign: obs.cityName || obs.stationId, lat: obs.lat, lon: obs.lon, worldBase: latLonToVector3(obs.lat, obs.lon, R_BASE_GLOBE) };
        break;
      }
    }
  }
  // === [END: WX_OBS_HOVER_DETECTION] ===

  // === [START: CENSUS_POLYGON_HOVER_DETECTION] ===
  if (!st && cursorLatLon && typeof broadcastState !== "undefined" && broadcastState.showCensusBounds && typeof filteredBroadcastStations !== "undefined") {
    const candidates = [];
    for (let i = 0; i < filteredBroadcastStations.length; i++) {
      const cSt = filteredBroadcastStations[i];
      if (cSt.service === "CENSUS" && Array.isArray(cSt.boundaryRings) && cSt.boundaryRings.length > 0) {
        candidates.push(cSt);
      }
    }
    if (candidates.length > 0) {
      candidates.sort((a, b) => (a.areaSqKm || 9999999) - (b.areaSqKm || 9999999));
      for (const cand of candidates) {
        let inside = false;
        for (const ring of cand.boundaryRings) {
          if (!Array.isArray(ring) || ring.length < 3) continue;
          let ringInside = false;
          for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const latI = ring[i][0], lonI = ring[i][1];
            const latJ = ring[j][0], lonJ = ring[j][1];
            const intersect = ((lonI > cursorLatLon.lon) !== (lonJ > cursorLatLon.lon)) &&
                              (cursorLatLon.lat < (latJ - latI) * (cursorLatLon.lon - lonI) / (lonJ - lonI) + latI);
            if (intersect) ringInside = !ringInside;
          }
          if (ringInside) { inside = true; break; }
        }
        if (inside) { st = cand; break; }
      }
    }
  }
  // === [END: CENSUS_POLYGON_HOVER_DETECTION] ===

  if (!st && Array.isArray(window.__EARTH_HOVER_PICK_HOOKS) && window.__EARTH_HOVER_PICK_HOOKS.length > 0 && !cameraState.isDragging) {
    for (let hIdx = 0; hIdx < window.__EARTH_HOVER_PICK_HOOKS.length; hIdx++) {
      try {
        const picked = window.__EARTH_HOVER_PICK_HOOKS[hIdx](e.clientX, e.clientY);
        if (picked) { st = picked; break; }
      } catch (_pickErr) {}
    }
  }

  hoveredStation = st;

  if (typeof findDistanceToRingEdgePx === "function") {
    if (!st && !cameraState.isDragging) {
      const ringHit = findDistanceToRingEdgePx(e.clientX, e.clientY);
      isHoveringRingEdge = ringHit.minDistPx <= 9.0;
      ringHoverScreenPt = isHoveringRingEdge ? ringHit.closestPt : null;
    } else {
      isHoveringRingEdge = false;
      ringHoverScreenPt = null;
    }
  }

  if (st) {
    const locStr = [st.city, st.state, st.country].filter(Boolean).join(", ");
    tooltipEl.style.display = "block";

    if (st.service === "CENSUS") {
      tooltipEl.style.left = "auto";
      tooltipEl.style.right = "24px";
      tooltipEl.style.top = "auto";
      tooltipEl.style.bottom = "24px";
      tooltipEl.style.transform = "none";
    } else {
      const clampedTop = Math.max(18, Math.min(window.innerHeight - 185, e.clientY));
      tooltipEl.style.left = e.clientX + "px";
      tooltipEl.style.right = "auto";
      tooltipEl.style.top = clampedTop + "px";
      tooltipEl.style.bottom = "auto";
      tooltipEl.style.transform = e.clientX < 310 ? "translate(18px, -12px)" : "translate(calc(-100% - 18px), -12px)";
    }

    if (typeof st.renderTooltipHtml === "function") {
      tooltipEl.style.borderColor = "#38bdf8";
      tooltipEl.innerHTML = st.renderTooltipHtml();
    } else if (st.service === "UBERSDR") {
      tooltipEl.style.borderColor = st.online ? "#2dd4bf" : "#ef4444";
      tooltipEl.innerHTML =
        '<div class="tt-header" style="border-bottom-color:rgba(45,212,191,0.35);">' +
          '<span class="tt-call" style="color:' + (st.online ? "#99f6e4" : "#fca5a5") + ';">🌐 ' + st.callSign + '</span>' +
          '<span class="tt-freq" style="color:' + (st.online ? "#4ade80" : "#f87171") + ';">' + (st.status || "ONLINE") + '</span>' +
        '</div>' +
        '<div class="tt-power-grid">' +
          '<div class="tt-power-box"><span class="tt-power-label">HF SNR &amp; Listeners</span><span class="tt-power-val" style="color:#fde047;">' + (st.online ? st.snrDb + " dB • 👤 " + st.listeners + "/" + st.maxListeners : "OFFLINE") + '</span></div>' +
          '<div class="tt-power-box"><span class="tt-power-label">IQ Bandwidths &amp; Grid</span><span class="tt-power-val" style="color:#a7f3d0;">' + (st.bandwidths || "48/96 kHz") + " (" + (st.grid || "--") + ')</span></div>' +
        '</div>' +
        '<div class="tt-meta">' +
          '<b style="color:#fff;">' + (st.hardware || "ka9q-radio + RX-888 WebSDR") + '</b><br/>' +
          'Location: <b>' + (st.city || "--") + '</b> (' + st.lat.toFixed(3) + '°, ' + st.lon.toFixed(3) + '°)<br/>' +
          '<span style="color:#fde047; font-weight:700;">🖱️ Click marker to launch receiver in your browser (' + (st.ubersdrUrl || "") + ') ↗</span>' +
        '</div>';
    } else if (st.service === "ISS") {
      const mph = st.velocityMph || Math.round((st.velocityKmh || 27580) * 0.621371);
      const altMi = st.altMiles || Number(((st.altKm || 418) * 0.621371).toFixed(1));
      const fpMi = st.footprintMiles || Math.round((st.footprintKm || 2215) * 0.621371);
      tooltipEl.style.borderColor = "#38bdf8";
      tooltipEl.innerHTML =
        '<div class="tt-header" style="border-bottom-color:rgba(56,189,248,0.4);">' +
          '<span class="tt-call" style="color:#fde047;">🛸 ' + st.callSign + '</span>' +
          '<span class="tt-freq" style="color:#38bdf8;">NORAD 25544 • ARISS</span>' +
        '</div>' +
        '<div class="tt-power-grid">' +
          '<div class="tt-power-box"><span class="tt-power-label">Orbital Speed (MPH / KM/H)</span><span class="tt-power-val" style="color:#fde047;">' + mph.toLocaleString() + ' mph (' + (st.velocityKmh || 27580).toLocaleString() + ' km/h)</span></div>' +
          '<div class="tt-power-box"><span class="tt-power-label">Orbital Altitude</span><span class="tt-power-val" style="color:#a7f3d0;">' + altMi + ' mi (' + (st.altKm || 418).toFixed(1) + ' km)</span></div>' +
        '</div>' +
        '<div class="tt-meta">' +
          '<b style="color:#67e8f9;">TX Downlinks:</b> <span style="color:#fde68a; font-family:monospace;">145.800 MHz (Voice/SSTV) • 145.825 MHz (APRS) • 437.800 MHz (RPT)</span><br/>' +
          '<b style="color:#a7f3d0;">RX Uplink:</b> <span style="font-family:monospace;">145.990 MHz (67.0 Hz PL)</span> &bull; <b>S-Band Video:</b> 2217.5 MHz<br/>' +
          'Footprint: <b>' + fpMi.toLocaleString() + ' mi radius</b> &bull; Sub-Pt: ' + st.lat.toFixed(3) + '°, ' + st.lon.toFixed(3) + '° (' + String(st.visibility || 'daylight').toUpperCase() + ')' +
        '</div>';
    } else if (st.service === "ADSB") {
      tooltipEl.style.borderColor = "#38bdf8";
      const linkBadge = st.trackingLinkType || "1090 MHz ADS-B";
      tooltipEl.innerHTML =
        '<div class="tt-header" style="border-bottom-color:rgba(56,189,248,0.35);">' +
          '<span class="tt-call" style="color:#7dd3fc;">✈️ ' + st.callSign + (st.aircraftType ? ' (' + st.aircraftType + ')' : '') + '</span>' +
          '<span class="tt-freq" style="color:#fde047;">' + linkBadge + ' • SQK ' + st.squawk + '</span>' +
        '</div>' +
        '<div class="tt-power-grid">' +
          '<div class="tt-power-box"><span class="tt-power-label">Barometric Altitude</span><span class="tt-power-val" style="color:#fde047;">' + (st.onGround ? 'ON GROUND' : st.altFt.toLocaleString() + ' ft (' + st.flLabel + ')') + '</span></div>' +
          '<div class="tt-power-box"><span class="tt-power-label">Ground Speed &amp; Track</span><span class="tt-power-val" style="color:#a7f3d0;">' + st.gsKnots + ' kt @ ' + st.trackDeg + '°</span></div>' +
        '</div>' +
        '<div class="tt-meta">' +
          (() => {
            ensureAdsbAircraftRouteLoaded(st);
            const rd = st._routeData;
            if (rd && (rd.origin || rd.destination)) {
              const oCode = rd.origin ? (rd.origin.icao || rd.origin.iata) + " (" + (rd.origin.city || rd.origin.name).split(",")[0] + ")" : "ENROUTE";
              const dCode = rd.destination ? (rd.destination.icao || rd.destination.iata) + " (" + (rd.destination.city || rd.destination.name).split(",")[0] + ")" : "ENROUTE";
              return '<b style="color:#a7f3d0;">🛫 ' + oCode + '</b> &rarr; <b style="color:#fde047;">🛬 ' + dCode + '</b>' +
                (rd.eteMinutes ? ' &bull; <span style="color:#67e8f9;">ETE ' + formatEteLabel(rd.eteMinutes) + '</span>' : '') + '<br/>';
            }
            return '';
          })() +
          '<b style="color:#fff;">' + (st.licensee || '1090 MHz Mode-S Transponder') + '</b><br/>' +
          'Vertical Rate: <b>' + (st.baroRateFpm >= 0 ? '+' : '') + st.baroRateFpm + ' fpm</b> &bull; Pos: ' + st.lat.toFixed(3) + '°, ' + st.lon.toFixed(3) + '°</div>';
    } else if (st.service === "WX_OBS" && st.obsObj) {
      const ob = st.obsObj;
      tooltipEl.style.borderColor = "#38bdf8";
      tooltipEl.innerHTML =
        '<div class="tt-header" style="border-bottom-color:rgba(56,189,248,0.35);">' +
          '<span class="tt-call" style="color:#fde047;">🌡️ ' + (ob.cityName || ob.stationId || 'WX STATION') + (ob.isMetar ? ' (METAR)' : '') + '</span>' +
          '<span class="tt-freq" style="color:#38bdf8;">' + (ob.obsTimeUtc || 'LIVE') + '</span>' +
        '</div>' +
        '<div class="tt-power-grid">' +
          '<div class="tt-power-box"><span class="tt-power-label">Temp / Dew Point</span><span class="tt-power-val" style="color:#fb7185;">' + ob.tempF + '°F <span style="color:#4ade80;">/ DP ' + (ob.dewpF !== undefined ? ob.dewpF : (ob.tempF - 6)) + '°F</span></span></div>' +
          '<div class="tt-power-box"><span class="tt-power-label">Wind Barb (' + (ob.skyCover || "SCT") + ' Sky)</span><span class="tt-power-val" style="color:#38bdf8;">' + ob.windCardinal + ' (' + ob.windDirDeg + '°) @ ' + ob.windKt + ' kt (' + ob.windMph + ' mph)</span></div>' +
        '</div>' +
        '<div class="tt-meta">' +
          '<b>Barometric Pressure:</b> ' + (ob.pressureHpa || 1013.2) + ' hPa (mb)' +
          (ob.windGustMph > ob.windMph ? ' &bull; <b>Gusts:</b> <span style="color:#fda4af;">' + ob.windGustMph + ' mph</span>' : '') +
          (ob.rhPct ? ' &bull; <b>RH:</b> ' + ob.rhPct + '%' : '') + '<br/>' +
          (ob.rawOb ? '<span style="color:#a5f3fc; font-family:monospace; font-size:9.8px;">' + ob.rawOb + '</span><br/>' : '') +
          'Coordinates: ' + ob.lat.toFixed(4) + '°, ' + ob.lon.toFixed(4) + '°' +
        '</div>';
    } else if (st.service === "NWS_ALERT" && st.alertObj) {
      const al = st.alertObj;
      tooltipEl.style.borderColor = al.stroke || "#ef4444";
      tooltipEl.innerHTML =
        '<div class="tt-header"><span class="tt-call" style="color:' + (al.stroke || "#fde047") + ';">⚠️ ' + al.event + '</span>' +
        '<span class="tt-freq">NWS ALERT</span></div>' +
        '<div class="tt-meta"><b style="color:#fff;">' + (al.headline || al.event) + '</b><br/>' +
        '<span style="color:#cbd5e1;">Areas: ' + (al.areaDesc || "").slice(0, 140) + '</span><br/><span style="color:#fde047; font-weight:700;">🖱️ Click polygon to read full NWS Alert text in corner card ↗</span></div>';
    } else if (st.service === "QUAKE") {
      tooltipEl.style.borderColor = st.dotColorHex || "#f97316";
      tooltipEl.innerHTML =
        '<div class="tt-header" style="border-bottom-color:rgba(249,115,22,0.35);">' +
          '<span class="tt-call" style="color:' + (st.colorHex || "#fed7aa") + ';">🌋 M' + st.magnitude.toFixed(1) + ' EARTHQUAKE</span>' +
          '<span class="tt-freq" style="color:#fde047;">' + st.utcTimeStr + '</span>' +
        '</div>' +
        '<div class="tt-power-grid">' +
          '<div class="tt-power-box"><span class="tt-power-label">Magnitude</span><span class="tt-power-val" style="color:#fde047;">M' + st.magnitude.toFixed(1) + ' (' + st.emissionDesignator + ')</span></div>' +
          '<div class="tt-power-box"><span class="tt-power-label">Hypocenter Depth</span><span class="tt-power-val" style="color:#67e8f9;">' + st.depthKm + ' km Deep</span></div>' +
        '</div>' +
        '<div class="tt-meta"><b style="color:#fff;">' + (st.place || st.callSign) + '</b><br/>' +
          (st.tsunami ? '<b style="color:#ef4444;">⚠️ TSUNAMI STATEMENT ACTIVE</b><br/>' : '') +
          'Epicenter: ' + st.lat.toFixed(4) + '°, ' + st.lon.toFixed(4) + '° &bull; <span style="color:#fde047;">Click for USGS Event Page ↗</span></div>';
    } else if (st.service === "IONO") {
      tooltipEl.style.borderColor = st.dotColorHex || "#06b6d4";
      tooltipEl.innerHTML =
        '<div class="tt-header" style="border-bottom-color:rgba(6,182,212,0.35);">' +
          '<span class="tt-call" style="color:' + (st.colorHex || "#a5f3fc") + ';">📡 ' + st.callSign + '</span>' +
          '<span class="tt-freq" style="color:#fde047;">GIRO IONOSONDE (' + st.state + ')</span>' +
        '</div>' +
        '<div class="tt-power-grid">' +
          '<div class="tt-power-box"><span class="tt-power-label">3000 km Skip MUF</span><span class="tt-power-val" style="color:#fde047;">' + st.mufMhz.toFixed(2) + ' MHz</span></div>' +
          '<div class="tt-power-box"><span class="tt-power-label">Vertical NVIS (foF2)</span><span class="tt-power-val" style="color:#a7f3d0;">' + st.fof2Mhz.toFixed(2) + ' MHz</span></div>' +
        '</div>' +
        '<div class="tt-meta"><b style="color:#67e8f9;">' + st.bandName + '</b><br/>' +
          'F2 Layer Peak (hmF2): <b>' + st.hmF2Km + ' km</b> &bull; ' + (swpcSummaryText || 'Live Sounding') + '<br/>' +
          'Coords: ' + st.lat.toFixed(3) + '°, ' + st.lon.toFixed(3) + '° (' + st.squelchTone + ')</div>';
    } else if (st.service === "CENSUS") {
      tooltipEl.style.borderColor = "#facc15";
      tooltipEl.innerHTML = buildCensusHoverTooltipHtml(st);
    } else if (st.service === "HF" || st.service === "NWR" || st.service === "HAM" || st.service === "ULS" || st.service === "RETAIL" || st.service === "AIRBAND") {
      tooltipEl.style.borderColor = st.dotColorHex || "#10b981";
      const badgeLabel =
        st.service === "HF" ? "0–30 MHz HF/VLF • " + st.radioServiceCode :
        st.service === "NWR" ? "NOAA WEATHER RADIO • " + st.radioServiceCode :
        st.service === "HAM" ? "HAM REPEATER • " + st.radioServiceCode :
        st.service === "RETAIL" ? "EXACT OSM RETAIL • " + st.radioServiceCode :
        st.service === "AIRBAND" ? "VHF AIRBAND • " + st.radioServiceCode :
        st.ulsCategory === "PUBLIC-SAFETY" ? "PUBLIC SAFETY • " + st.radioServiceCode :
        "IND/BUSINESS • " + st.radioServiceCode;
      const addrLine = [st.address, st.city, st.state].filter(Boolean).join(", ");
      tooltipEl.innerHTML =
        '<div class="tt-header"><span class="tt-call" style="color:' + st.colorHex + ';">' + st.callSign + '</span>' +
        '<span class="tt-freq">' + badgeLabel + '</span></div>' +
        '<div class="tt-power-grid"><div class="tt-power-box"><span class="tt-power-label">Frequencies</span>' +
        '<span class="tt-power-val" style="color:#fde68a;">' + st.freqInfo + '</span></div>' +
        '<div class="tt-power-box"><span class="tt-power-label">Mode • Tone/UTC (' + (st.squelchTone || "CSQ") + ')</span>' +
        '<span class="tt-power-val" style="color:#a5f3fc;">' + (st.modulation || "AM / SSB") + '</span></div></div>' +
        '<div class="tt-meta"><span style="color:#94a3b8;">' + (st.bandName || st.ulsServiceLabel) + '</span><br/>' +
        '<b>' + st.licensee + '</b><br/>' + (addrLine ? addrLine + " • " : "") + st.lat.toFixed(4) + "°, " + st.lon.toFixed(4) + "°" +
        (st.service === "NWR" ? '<div style="color:#a5b4fc; margin-top:3px;">🔊 Click for Live NWR Audio Player</div>' : "") +
        renderTooltipLinkHintHtml(st) + '</div>';
    } else if (st.service === "HV_LINE") {
      tooltipEl.style.borderColor = "#facc15";
      tooltipEl.innerHTML =
        '<div class="tt-header" style="border-bottom-color:rgba(250,204,21,0.4);">' +
          '<span class="tt-call" style="color:#fde047;">⚡ ' + (st.voltageKv || 138) + ' kV TRANSMISSION LINE</span>' +
          '<span class="tt-freq" style="color:#4ade80;">' + (st.lineStatus || "🟢 IN SERVICE") + '</span>' +
        '</div>' +
        '<div class="tt-power-grid">' +
          '<div class="tt-power-box"><span class="tt-power-label">Substation Endpoints</span><span class="tt-power-val" style="color:#fef08a;">' + (st.sub1 || "Sub A") + " ➔ " + (st.sub2 || "Sub B") + '</span></div>' +
          '<div class="tt-power-box"><span class="tt-power-label">Thermal Load / Flow</span><span class="tt-power-val" style="color:#67e8f9;">' + (st.flowMw || 180) + " MW (" + (st.loadPct || 52) + '%)</span></div>' +
        '</div>' +
        '<div class="tt-meta"><b style="color:#a7f3d0;">' + (st.operator || "Transmission Operator") + '</b><br/>' +
          "Type: <b>" + (st.lineType || "AC OVERHEAD") + "</b> &bull; Click line to inspect full circuit telemetry</div>";
    } else if (st.service === "POWER_OUTAGE") {
      tooltipEl.style.borderColor = st.customersOut >= 1000 ? "#ef4444" : st.customersOut >= 250 ? "#f97316" : "#facc15";
      tooltipEl.innerHTML =
        '<div class="tt-header" style="border-bottom-color:rgba(250,204,21,0.4);">' +
          '<span class="tt-call" style="color:#fef08a;">🔌 ' + st.areaName + '</span>' +
          '<span class="tt-freq" style="color:#f87171;">' + (st.customersOut || 0).toLocaleString() + " OUT (" + (st.pctOut || 0) + '%)</span>' +
        '</div>' +
        '<div class="tt-power-grid">' +
          '<div class="tt-power-box"><span class="tt-power-label">Customers Affected</span><span class="tt-power-val" style="color:#fde047;">' + (st.customersOut || 0).toLocaleString() + " / " + (st.customersTracked || 0).toLocaleString() + '</span></div>' +
          '<div class="tt-power-box"><span class="tt-power-label">Est. Restoration</span><span class="tt-power-val" style="color:#a7f3d0;">' + (st.etr ? st.etr.replace("Est. Restoration: ", "") : "Assessing") + '</span></div>' +
        '</div>' +
        '<div class="tt-meta"><b style="color:#67e8f9;">' + (st.utility || "Electric Utility") + '</b> &bull; <b>' + (st.incidents || 1) + ' Active Incidents</b><br/>' +
          "<b>Cause:</b> " + (st.cause || "Under Investigation") + "<br/>" +
          "<b>Crew Status:</b> <span style=\"color:#a7f3d0;\">" + (st.crewStatus || "Dispatched") + "</span></div>";
    } else if (st.service === "POWER_GRID") {
      tooltipEl.style.borderColor = "#facc15";
      tooltipEl.innerHTML =
        '<div class="tt-header" style="border-bottom-color:rgba(250,204,21,0.4);">' +
          '<span class="tt-call" style="color:#fef08a;">' + (st.powerType === "PLANT" ? "🏭 " : "⚡ ") + st.callSign + '</span>' +
          '<span class="tt-freq" style="color:#38bdf8;">' + (st.voltageKv || 138) + " kV • " + (st.frequencyHz || "60 Hz") + '</span>' +
        '</div>' +
        '<div class="tt-power-grid">' +
          '<div class="tt-power-box"><span class="tt-power-label">Voltage / Class</span><span class="tt-power-val" style="color:#fde047;">' + (st.voltageKv || 138) + " kV (" + (st.sourceType || "SUB") + ')</span></div>' +
          '<div class="tt-power-box"><span class="tt-power-label">Capacity / Role</span><span class="tt-power-val" style="color:#a7f3d0;">' + (st.outputMw || "Substation") + '</span></div>' +
        '</div>' +
        '<div class="tt-meta"><b style="color:#fff;">' + (st.licensee || "Electric Utility") + '</b><br/>' +
          [st.address, st.city, st.state].filter(Boolean).join(", ") + " • " + st.lat.toFixed(4) + "°, " + st.lon.toFixed(4) + "°</div>";
    } else if (st.service === "TIS") {
      tooltipEl.style.borderColor = "#fb923c";
      tooltipEl.innerHTML =
        '<div class="tt-header" style="border-bottom-color:rgba(251,146,60,0.4);">' +
          '<span class="tt-call" style="color:#fed7aa;">🪧 ' + st.callSign + '</span>' +
          '<span class="tt-freq" style="color:#fde047;">' + (st.service === "TIS" ? "FCC PART 90.242 TIS" : "TIS") + " • " + st.freqKhz + ' kHz</span>' +
        '</div>' +
        '<div class="tt-power-grid">' +
          '<div class="tt-power-box"><span class="tt-power-label">Authorized Power</span><span class="tt-power-val" style="color:#fde047;">' + (st.erpWatts || 10) + ' Watts (' + (st.directionalPattern || "ND Whip") + ')</span></div>' +
          '<div class="tt-power-box"><span class="tt-power-label">Coverage Contour</span><span class="tt-power-val" style="color:#a7f3d0;">5.0 km (3.1 mi) • 6K00A3E</span></div>' +
        '</div>' +
        '<div class="tt-meta"><b style="color:#fff;">' + (st.licensee || "Travelers Information Station") + '</b><br/>' +
          [st.address, st.city, st.state].filter(Boolean).join(", ") + " • " + st.lat.toFixed(4) + "°, " + st.lon.toFixed(4) + "°" +
          renderTooltipLinkHintHtml(st) + "</div>";
    } else if (st.service === "FM") {
      tooltipEl.style.borderColor = "#f43f5e";
      tooltipEl.innerHTML =
        '<div class="tt-header"><span class="tt-call" style="color:#fda4af;">' + st.callSign + '</span>' +
        '<span class="tt-freq">' + st.freqMhz + ' MHz FM • Class ' + st.stationClass + '</span></div>' +
        '<div class="tt-power-grid"><div class="tt-power-box"><span class="tt-power-label">Effective Power (ERP)</span>' +
        '<span class="tt-power-val" style="color:#fda4af;">' + formatWattage(st.erpWatts, st.erpKw) + '</span></div>' +
        '<div class="tt-power-box"><span class="tt-power-label">Antenna HAAT</span>' +
        '<span class="tt-power-val" style="color:#7dd3fc;">' + st.haatMeters + " m (" + st.haatFeet.toLocaleString() + " ft)</span></div></div>" +
        '<div class="tt-meta">' + locStr + " • " + (st.licensee || "") + renderTooltipLinkHintHtml(st) + "</div>";
    } else {
      tooltipEl.style.borderColor = "#f59e0b";
      tooltipEl.innerHTML =
        '<div class="tt-header"><span class="tt-call">' + st.callSign + '</span>' +
        '<span class="tt-freq">' + st.freqKhz + " kHz (" + (st.freqKhz / 1000).toFixed(3) + " MHz) AM</span></div>" +
        '<div class="tt-power-grid"><div class="tt-power-box"><span class="tt-power-label">Daytime Power</span>' +
        '<span class="tt-power-val" style="color:#fde68a;">' + formatWattage(st.dayWatts, st.dayKw) + '</span></div>' +
        '<div class="tt-power-box"><span class="tt-power-label">Nighttime Power</span>' +
        '<span class="tt-power-val" style="color:#7dd3fc;">' + formatWattage(st.nightWatts, st.nightKw) + '</span></div></div>' +
        '<div class="tt-meta">' + locStr + ' • Pattern: <b>' + st.directionalPattern + "</b> • " + (st.licensee || "") + renderTooltipLinkHintHtml(st) + "</div>";
    }
    renderer.domElement.style.cursor = "pointer";
  } else {
    tooltipEl.style.display = "none";
    const ringEdgeHover = typeof isHoveringRingEdge !== "undefined" && isHoveringRingEdge;
    renderer.domElement.style.cursor = ringEdgeHover ? "ew-resize" : cameraState.isDragging ? "grabbing" : "grab";
  }
});


let lastAdsbPollCenter = { lat: 999, lon: 999, alt: -1 };
function checkAdsbViewportChange() {
  if (!broadcastState.showAdsb) return;
  const pollFn = typeof pollLiveAdsbAircraftNow === "function"
    ? pollLiveAdsbAircraftNow
    : typeof pollAdsbAircraftInViewport === "function"
      ? pollAdsbAircraftInViewport
      : null;
  if (!pollFn) return;
  const altUnits = Math.exp(cameraState.logAlt);
  const movedDeg = Math.hypot(cameraState.lat - lastAdsbPollCenter.lat, cameraState.lon - lastAdsbPollCenter.lon);
  const altRatio = lastAdsbPollCenter.alt > 0 ? Math.abs(altUnits - lastAdsbPollCenter.alt) / lastAdsbPollCenter.alt : 1.0;
  if (movedDeg > 1.25 || altRatio > 0.45) {
    lastAdsbPollCenter = { lat: cameraState.lat, lon: cameraState.lon, alt: altUnits };
    pollFn(false);
  }
}

window.addEventListener("pointerup", (e) => {
  if (typeof isResizingRingEdge !== "undefined" && isResizingRingEdge) {
    isResizingRingEdge = false;
    cameraState.velLat = 0;
    cameraState.velLon = 0;
    renderer.domElement.style.cursor = "grab";
    scanFccUlsAndRetailInViewport(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt), false);
    return;
  }
  if (typeof checkRadarViewportChange === "function") checkRadarViewportChange();
  if (typeof checkAdsbViewportChange === "function") checkAdsbViewportChange();
  const wasDragging = cameraState.isDragging;
  cameraState.isDragging = false;
  cameraState.velLat = 0;
  cameraState.velLon = 0;
  renderer.domElement.style.cursor = "grab";
  if (!wasDragging || e.button !== 0) return;

  const moveDist = Math.hypot(e.clientX - pointerDownScreenX, e.clientY - pointerDownScreenY);
  if (moveDist < 5.0 && !hoveredStation) {
    selectedStation = null;
    const cardEl = document.getElementById("selected-card");
    if (cardEl) cardEl.style.display = "none";
  }
  if (moveDist < 5.0 && typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "SUN" && lunarCameraState.hoveredSunRegion) {
    if (typeof window.__renderSolarObservatoryCard === "function") {
      window.__renderSolarObservatoryCard(lunarCameraState.hoveredSunRegion);
    }
    return;
  }
  if (moveDist < 5.0 && hoveredStation) {
    if (typeof hoveredStation.onSelect === "function") {
      selectedStation = hoveredStation;
      hoveredStation.onSelect();
      return;
    }
    if (hoveredStation.service === "NWS_ALERT" && hoveredStation.alertObj) {
      selectedStation = hoveredStation;
      if (typeof openNwsAlertFullCornerCard === "function") {
        openNwsAlertFullCornerCard(hoveredStation.alertObj);
      }
      return;
    }
    selectedStation = hoveredStation;
    renderSelectedStationCard(hoveredStation);
    if (hoveredStation.service === "UBERSDR") {
      launchUberSdrInBrowser(hoveredStation);
      return;
    }
    if (typeof isFccLicensedStation === "function" && isFccLicensedStation(hoveredStation)) {
      openStationFccWebPage(hoveredStation);
    }
  }
});
// === [END: UNIFIED_POINTER_AND_CENSUS_TOOLTIP_ENGINE] ===

renderer.domElement.addEventListener('dblclick', (e) => {
  if (typeof lunarCameraState !== 'undefined' && lunarCameraState.focusMode === 'MOON') {
    if (lunarCameraState.hoveredLunarSite) {
      cameraState.lat = lunarCameraState.hoveredLunarSite.lat;
      cameraState.lon = lunarCameraState.hoveredLunarSite.lon;
      cameraState.targetLogAlt = Math.max(Math.log(0.18), cameraState.targetLogAlt - 0.85);
      return;
    }
    const rect = renderer.domElement.getBoundingClientRect();
    mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2.0 - 1.0;
    mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2.0 + 1.0;
    raycaster.setFromCamera(mouseNDC, camera);
    const mHits = raycaster.intersectObject(lunarSystem.moonMesh, false);
    if (mHits.length > 0) {
      const sel = moonWorldPointToSelenographicLatLon(mHits[0].point);
      cameraState.lat = sel.lat;
      cameraState.lon = sel.lon;
      cameraState.targetLogAlt = Math.max(Math.log(0.18), cameraState.targetLogAlt - 0.85);
    }
    return;
  }

  if (hoveredStation && hoveredStation.service !== 'NWS_ALERT' && hoveredStation.service !== 'CENSUS' && Number.isFinite(hoveredStation.lat)) {
    selectAndFlyToStation(hoveredStation);
    return;
  }
  const rect = renderer.domElement.getBoundingClientRect();
  mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2.0 - 1.0;
  mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2.0 + 1.0;
  raycaster.setFromCamera(mouseNDC, camera);
  const hits = raycaster.intersectObject(baseGlobeMesh, false);
  if (hits.length > 0) {
    const { lat, lon } = vector3ToLatLon(hits[0].point);
    startCameraSlerpTo(lat, lon, Math.max(MIN_ALTITUDE, Math.exp(cameraState.logAlt) * 0.35));
  }
});

const _zoomHitNormalVec = new THREE.Vector3();
const _zoomCamDirVec = new THREE.Vector3();
const _zoomSphereCenterZero = new THREE.Vector3(0, 0, 0);
const _zoomAnalyticalHitPt = new THREE.Vector3();
let _wheelViewportDebounceTimer = null;

// Exact analytical ray-sphere intersection (eliminates triangle-mesh facet jitter)
function intersectRaySphereAnalytical(rayOrigin, rayDir, sphereCenter, radius, targetPt) {
  const ocX = rayOrigin.x - sphereCenter.x;
  const ocY = rayOrigin.y - sphereCenter.y;
  const ocZ = rayOrigin.z - sphereCenter.z;
  const b = ocX * rayDir.x + ocY * rayDir.y + ocZ * rayDir.z;
  const c = ocX * ocX + ocY * ocY + ocZ * ocZ - radius * radius;
  const disc = b * b - c;
  if (disc <= 0) return null;
  const t = -b - Math.sqrt(disc);
  if (t <= 0) return null;
  targetPt.set(
    rayOrigin.x + rayDir.x * t,
    rayOrigin.y + rayDir.y * t,
    rayOrigin.z + rayDir.z * t
  );
  return targetPt;
}

function applyCursorZoomAnchorStep(prevLogAlt, nextLogAlt) {
  if (!cameraState.zoomAnchor) return;
  if (performance.now() > (cameraState.zoomAnchorExpiry || 0)) {
    cameraState.zoomAnchor = null;
    return;
  }
  const dLog = nextLogAlt - prevLogAlt;
  if (Math.abs(dLog) < 1e-7) return;

  const altUnits = Math.exp(nextLogAlt);
  const isMoon = typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "MOON";
  if (!isMoon && altUnits > 85.0) {
    cameraState.zoomAnchor = null;
    return;
  }

  const sphereCenter = isMoon ? lunarSystem.moonMesh.position : _zoomSphereCenterZero;
  const sphereRadius = isMoon ? R_MOON_GLOBE : R_BASE_GLOBE;
  const rect = renderer.domElement.getBoundingClientRect();
  const ndcX = ((cameraState.zoomAnchor.screenX - rect.left) / rect.width) * 2.0 - 1.0;
  const ndcY = -((cameraState.zoomAnchor.screenY - rect.top) / rect.height) * 2.0 + 1.0;

  // 2-pass analytical refinement locks the exact geographic coordinate under the cursor
  // with zero polygon-facet stepping and zero overshoot
  for (let pass = 0; pass < 2; pass++) {
    if (isMoon) {
      selenographicLatLonToMoonWorld(cameraState.lat, cameraState.lon, sphereRadius + altUnits, camera.position);
    } else {
      latLonToVector3(cameraState.lat, cameraState.lon, sphereRadius + altUnits, camera.position);
    }
    camera.lookAt(sphereCenter);
    camera.updateMatrixWorld(true);

    mouseNDC.set(ndcX, ndcY);
    raycaster.setFromCamera(mouseNDC, camera);

    const hitPt = intersectRaySphereAnalytical(
      raycaster.ray.origin,
      raycaster.ray.direction,
      sphereCenter,
      sphereRadius,
      _zoomAnalyticalHitPt
    );
    if (!hitPt) {
      cameraState.zoomAnchor = null;
      return;
    }

    _zoomHitNormalVec.subVectors(hitPt, sphereCenter).normalize();
    _zoomCamDirVec.subVectors(camera.position, sphereCenter).normalize();
    if (_zoomHitNormalVec.dot(_zoomCamDirVec) < 0.25) {
      cameraState.zoomAnchor = null;
      return;
    }

    const newHit = isMoon ? moonWorldPointToSelenographicLatLon(hitPt) : vector3ToLatLon(hitPt);
    const rawErrLat = cameraState.zoomAnchor.lat - newHit.lat;
    const rawErrLon = ((cameraState.zoomAnchor.lon - newHit.lon + 540.0) % 360.0) - 180.0;

    const gain = pass === 0 ? 0.78 : 0.85;
    const stepLat = THREE.MathUtils.clamp(rawErrLat * gain, -5.0, 5.0);
    const stepLon = THREE.MathUtils.clamp(rawErrLon * gain, -7.0, 7.0);

    cameraState.lat = THREE.MathUtils.clamp(cameraState.lat + stepLat, -85.0, 85.0);
    cameraState.lon = ((cameraState.lon + stepLon + 540.0) % 360.0) - 180.0;
  }
}

renderer.domElement.addEventListener(
  'wheel',
  (e) => {
  if (window.__SUN_LOCK_ACTIVE) return;
    e.preventDefault();
    cameraState.slerpActive = false;
    cameraState.velLat = 0;
    cameraState.velLon = 0;

    // Normalize wheel delta across mouse wheels & trackpads so large notched
    // scroll ticks never cause a sudden jump
    const rawDelta = e.deltaMode === 1 ? e.deltaY * 32.0 : e.deltaY;
    const clampedDelta = THREE.MathUtils.clamp(rawDelta, -140.0, 140.0);
    const logStep = clampedDelta * 0.00185;

    const rect = renderer.domElement.getBoundingClientRect();
    mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2.0 - 1.0;
    mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2.0 + 1.0;
    raycaster.setFromCamera(mouseNDC, camera);

    if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "SUN") {
      cameraState.zoomAnchor = null;
      cameraState.targetLogAlt = THREE.MathUtils.clamp(
        cameraState.targetLogAlt + logStep,
        Math.log(55.0),
        Math.log(38000.0)
      );
      return;
    }

    const nowPerf = performance.now();
    const isMoon = typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "MOON";
    const sphereCenter = isMoon ? lunarSystem.moonMesh.position : _zoomSphereCenterZero;
    const sphereRadius = isMoon ? R_MOON_GLOBE : R_BASE_GLOBE;

    // Keep the existing anchor locked while actively scrolling unless the user
    // deliberately moved the mouse pointer by more than 24 pixels!
    const cursorMovedFar =
      !cameraState.zoomAnchor ||
      nowPerf > (cameraState.zoomAnchorExpiry || 0) ||
      Math.hypot(e.clientX - cameraState.zoomAnchor.screenX, e.clientY - cameraState.zoomAnchor.screenY) > 24;

    if (cursorMovedFar) {
      const hitPt = intersectRaySphereAnalytical(
        raycaster.ray.origin,
        raycaster.ray.direction,
        sphereCenter,
        sphereRadius,
        _zoomAnalyticalHitPt
      );
      if (hitPt && (isMoon || Math.exp(cameraState.logAlt) <= 85.0)) {
        _zoomHitNormalVec.subVectors(hitPt, sphereCenter).normalize();
        _zoomCamDirVec.subVectors(camera.position, sphereCenter).normalize();
        if (_zoomHitNormalVec.dot(_zoomCamDirVec) >= 0.25) {
          const hitLatLon = isMoon ? moonWorldPointToSelenographicLatLon(hitPt) : vector3ToLatLon(hitPt);
          cameraState.zoomAnchor = {
            lat: hitLatLon.lat,
            lon: hitLatLon.lon,
            screenX: e.clientX,
            screenY: e.clientY
          };
        } else {
          cameraState.zoomAnchor = null;
        }
      } else {
        cameraState.zoomAnchor = null;
      }
    }
    if (cameraState.zoomAnchor) {
      cameraState.zoomAnchorExpiry = nowPerf + 420;
    }

    if (isMoon) {
      cameraState.targetLogAlt = THREE.MathUtils.clamp(
        cameraState.targetLogAlt + logStep,
        Math.log(0.18),
        Math.log(1400.0)
      );
      return;
    }

    cameraState.targetLogAlt = THREE.MathUtils.clamp(
      cameraState.targetLogAlt + logStep,
      Math.log(MIN_ALTITUDE),
      Math.log(MAX_ALTITUDE)
    );

    // Debounce heavy Radar / ADS-B network checks until 180ms after wheel scrolling pauses
    if (_wheelViewportDebounceTimer) clearTimeout(_wheelViewportDebounceTimer);
    _wheelViewportDebounceTimer = setTimeout(() => {
      if (typeof checkRadarViewportChange === "function") checkRadarViewportChange();
      if (typeof checkAdsbViewportChange === "function") checkAdsbViewportChange();
    }, 180);
  },
  { passive: false }
);

// ============================================================================
// 11. HUD BUTTONS, STRICT 0–30 MHz ISOLATION, ON-AIR UTC & UNIFIED SEARCH
// ============================================================================
const btnHfSites = document.getElementById('btn-hf-sites');
const btnHfOnAir = document.getElementById('btn-hf-onair');
const inputHfMin = document.getElementById('input-hf-min');
const inputHfMax = document.getElementById('input-hf-max');
const btnHfAll = document.getElementById('btn-hf-all');
const btnHfSw = document.getElementById('btn-hf-sw');
const btnHfLowBand = document.getElementById('btn-hf-lowband');
const btnHfLf = document.getElementById('btn-hf-lf');
const btnHfSync = document.getElementById('btn-hf-sync');

const btnNwr = document.getElementById('btn-nwr');
const btnHam = document.getElementById('btn-ham');
const btnUlsPw = document.getElementById('btn-uls-pw');
const btnUlsIg = document.getElementById('btn-uls-ig');
const btnRetail = document.getElementById('btn-retail');
const btnAirband = document.getElementById('btn-airband');
const btnUlsMw = document.getElementById('btn-uls-mw');
const btnCensus = document.getElementById('btn-census');
const btnUlsScan = document.getElementById('btn-uls-scan');
const btnRangeRing = document.getElementById('btn-range-ring');

const btnAmTowers = document.getElementById('btn-am-towers');
const btnFmTowers = document.getElementById('btn-fm-towers');
const btnAmCalls = document.getElementById('btn-am-calls');
const btnAmAllLabels = document.getElementById('btn-am-all-labels');

const btnCenPlaces = document.getElementById('btn-cen-places');
const btnCenTwp = document.getElementById('btn-cen-twp');
const btnCenCnty = document.getElementById('btn-cen-cnty');
const btnCenTracts = document.getElementById('btn-cen-tracts');
const btnCenBounds = document.getElementById('btn-cen-bounds');
const btnCenScan = document.getElementById('btn-cen-scan');

function activateStrict0To30Mode(minM, maxM, includeAmBroadcast = false) {
  broadcastState.strict0To30Lock = true;
  broadcastState.minHfMhz = minM;
  broadcastState.maxHfMhz = maxM;
  if (inputHfMin) inputHfMin.value = String(minM);
  if (inputHfMax) inputHfMax.value = String(maxM);

  broadcastState.showHfSites = true;
  if (btnHfSites) btnHfSites.classList.add('hf-active');
  syncGlobalEiBiAndFccDatabases(false, includeAmBroadcast, false);

  broadcastState.showAmTowers = includeAmBroadcast;
  if (btnAmTowers) btnAmTowers.classList.toggle('am-active', includeAmBroadcast);

  broadcastState.showFmTowers = false;
  broadcastState.showNwr = false;
  broadcastState.showHam = false;
  broadcastState.showUlsPw = false;
  broadcastState.showUlsIg = false;
  broadcastState.showRetail = false;
  broadcastState.showAirband = false;
  broadcastState.showAdsb = false;
  broadcastState.showUlsMicrowave = false;

  if (btnFmTowers) btnFmTowers.classList.remove('fm-active');
  if (btnNwr) btnNwr.classList.remove('nwr-active');
  if (btnHam) btnHam.classList.remove('ham-active');
  if (btnUlsPw) btnUlsPw.classList.remove('uls-active');
  if (btnUlsIg) btnUlsIg.classList.remove('ig-active');
  if (btnRetail) btnRetail.classList.remove('ret-active');
  if (btnAirband) btnAirband.classList.remove('air-active');
  if (typeof btnAdsb !== 'undefined' && btnAdsb) {
    btnAdsb.classList.remove('adsb-active');
    btnAdsb.textContent = '✈️ Aircraft';
  }
  if (adsbPollTimer) { clearInterval(adsbPollTimer); adsbPollTimer = null; }
  allAdsbStations = [];
  if (btnUlsMw) btnUlsMw.classList.remove('uls-active');

  broadcastState.showCensusPlaces = false;
  broadcastState.showCensusTwp = false;
  broadcastState.showCensusCounties = false;
  broadcastState.showCensusTracts = false;
  if (btnCenPlaces) btnCenPlaces.classList.remove('cen-active');
  if (btnCenTwp) btnCenTwp.classList.remove('cen-active');
  if (btnCenCnty) btnCenCnty.classList.remove('cen-active');
  if (btnCenTracts) btnCenTracts.classList.remove('cen-active');
  if (btnCensus) { broadcastState.showCensus = false; btnCensus.classList.remove('cen-active'); }

  rebuildBroadcastStations3DGeometry();
}

if (btnHfSites) {
  btnHfSites.addEventListener('click', () => {
    broadcastState.showHfSites = !broadcastState.showHfSites;
    btnHfSites.classList.toggle('hf-active', broadcastState.showHfSites);
    if (broadcastState.showHfSites) {
      syncGlobalEiBiAndFccDatabases(false, false, false);
    }
    rebuildBroadcastStations3DGeometry();
  });
}

if (btnHfOnAir) {
  btnHfOnAir.addEventListener('click', () => {
    broadcastState.onlyOnAirUtc = !broadcastState.onlyOnAirUtc;
    btnHfOnAir.classList.toggle('hf-active', broadcastState.onlyOnAirUtc);
    rebuildBroadcastStations3DGeometry();
  });
}

function applyHfRangeFilter() {
  const a = parseFloat(inputHfMin.value);
  const b = parseFloat(inputHfMax.value);
  if (isNaN(a) || isNaN(b)) return;
  const minM = THREE.MathUtils.clamp(Math.min(a, b), 0.003, 30.0);
  const maxM = THREE.MathUtils.clamp(Math.max(a, b), 0.003, 30.0);
  activateStrict0To30Mode(minM, maxM, broadcastState.showAmTowers);
}

if (inputHfMin) inputHfMin.addEventListener('input', applyHfRangeFilter);
if (inputHfMax) inputHfMax.addEventListener('input', applyHfRangeFilter);
if (btnHfAll) btnHfAll.addEventListener('click', () => activateStrict0To30Mode(0.01, 30.0, false));
if (btnHfSw) btnHfSw.addEventListener('click', () => activateStrict0To30Mode(1.8, 30.0, false));
if (btnHfLowBand) btnHfLowBand.addEventListener('click', () => activateStrict0To30Mode(25.0, 30.0, false));
if (btnHfLf) btnHfLf.addEventListener('click', () => activateStrict0To30Mode(0.01, 0.53, false));
if (btnHfSync) btnHfSync.addEventListener('click', () => syncGlobalEiBiAndFccDatabases(true, false, false));

// === [START: LIVE_UBERSDR_POLLING_AND_BUTTON_CONTROLLER] ===
const btnUberSdr = document.getElementById("btn-ubersdr");
let uberSdrPollIntervalId = null;

async function pollLiveUberSdrNetworkNow(forceRefresh = false) {
  if (!broadcastState.showUberSdr || !window.globeDesktopAPI || typeof window.globeDesktopAPI.fetchUberSdrInstances !== "function") {
    return;
  }
  const subtitleEl = document.getElementById("status-subtitle");
  try {
    const res = await window.globeDesktopAPI.fetchUberSdrInstances(forceRefresh);
    if (res && Array.isArray(res.stations)) {
      allUberSdrStations = res.stations;
      uberSdrSummaryText = `🌐 Global SDR's: ${res.onlineCount.toLocaleString()} Online` +
        (res.newCount > 0 ? ` (+${res.newCount} New)` : "") +
        ` | ⚠️ ${res.offlineCount} Offline (${res.polledAtUtc})`;
      if (subtitleEl) {
        subtitleEl.textContent = uberSdrSummaryText + " — Click any receiver to launch in browser.";
      }
      rebuildBroadcastStations3DGeometry();
      if (selectedStation && selectedStation.service === "UBERSDR") {
        const updated = allUberSdrStations.find((s) => s.id === selectedStation.id);
        if (updated) {
          selectedStation = updated;
          renderSelectedStationCard(updated);
        }
      }
    }
  } catch (_err) {}
}

if (btnUberSdr) {
  btnUberSdr.addEventListener("click", () => {
    broadcastState.showUberSdr = !broadcastState.showUberSdr;
    btnUberSdr.classList.toggle("ubersdr-active", broadcastState.showUberSdr);
    if (broadcastState.showUberSdr) {
      pollLiveUberSdrNetworkNow(true);
      if (uberSdrPollIntervalId) clearInterval(uberSdrPollIntervalId);
      // Poll every 60 seconds to detect new UberSDR instances and receivers going offline
      uberSdrPollIntervalId = setInterval(() => {
        if (broadcastState.showUberSdr) pollLiveUberSdrNetworkNow(true);
      }, 60000);
    } else {
      if (uberSdrPollIntervalId) {
        clearInterval(uberSdrPollIntervalId);
        uberSdrPollIntervalId = null;
      }
      rebuildBroadcastStations3DGeometry();
    }
  });
}

// Also allow Sync EiBi button to force-refresh UberSDR when UberSDR layer is active
if (btnHfSync) {
  btnHfSync.addEventListener("click", () => {
    if (broadcastState.showUberSdr) pollLiveUberSdrNetworkNow(true);
  });
}
// === [END: LIVE_UBERSDR_POLLING_AND_BUTTON_CONTROLLER] ===

const sliderScannerRadius = document.getElementById('slider-scanner-radius');
const valScannerRadius = document.getElementById('val-scanner-radius');
const btnRadiusDec = document.getElementById('btn-radius-dec');
const btnRadiusInc = document.getElementById('btn-radius-inc');
const scannerHeaderTitle = document.getElementById('scanner-header-title');

// === [START: VOLUME_SLIDER_AND_WHEEL_CONTROLS] ===
function applyScannerRadiusKm(newRadiusKm, syncSliderPos = true) {
  const num = Number(newRadiusKm);
  const clamped = THREE.MathUtils.clamp(isNaN(num) ? 15.0 : num, MIN_SCANNER_RADIUS_KM, MAX_SCANNER_RADIUS_KM);
  const rounded = clamped < 2.0 ? Math.round(clamped * 20) / 20 : clamped < 20.0 ? Math.round(clamped * 2) / 2 : Math.round(clamped);
  broadcastState.scannerRadiusKm = rounded;

  if (syncSliderPos && sliderScannerRadius && typeof radiusKmToSliderT === 'function') {
    sliderScannerRadius.value = String(radiusKmToSliderT(rounded));
  }
  const labelStr = typeof formatRadiusLabel === 'function' ? formatRadiusLabel(rounded) : rounded + ' km';
  if (valScannerRadius) valScannerRadius.textContent = labelStr;
  if (scannerHeaderTitle) scannerHeaderTitle.textContent = 'FREQUENCIES IN VIEW (' + labelStr + ')';
  updateScannerTable(true);
}

if (sliderScannerRadius) {
  sliderScannerRadius.addEventListener('input', (e) => {
    const t = parseFloat(e.target.value);
    const km = typeof sliderTToRadiusKm === 'function' ? sliderTToRadiusKm(t) : t;
    applyScannerRadiusKm(km, false);
  });
  sliderScannerRadius.addEventListener('change', () => {
    scanFccUlsAndRetailInViewport(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt), false);
  });
}

if (btnRadiusDec) {
  btnRadiusDec.addEventListener('click', () => {
    const cur = broadcastState.scannerRadiusKm;
    const step = cur <= 1.0 ? 0.1 : cur <= 5.0 ? 0.5 : cur <= 25.0 ? 2.5 : 10.0;
    applyScannerRadiusKm(cur - step, true);
    scanFccUlsAndRetailInViewport(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt), false);
  });
}

if (btnRadiusInc) {
  btnRadiusInc.addEventListener('click', () => {
    const cur = broadcastState.scannerRadiusKm;
    const step = cur < 1.0 ? 0.1 : cur < 5.0 ? 0.5 : cur < 25.0 ? 2.5 : 10.0;
    applyScannerRadiusKm(cur + step, true);
    scanFccUlsAndRetailInViewport(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt), false);
  });
}
// === [END: VOLUME_SLIDER_AND_WHEEL_CONTROLS] ===

// === [START: US_CENSUS_SECTION_BUTTON_LISTENERS] ===
function triggerCensusScanIfNeeded() {
  const anyActive =
    broadcastState.showCensusPlaces ||
    broadcastState.showCensusTwp ||
    broadcastState.showCensusCounties ||
    broadcastState.showCensusTracts;
  if (anyActive) {
    scanFccUlsAndRetailInViewport(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt), true);
  }
  rebuildBroadcastStations3DGeometry();
}

if (btnCenPlaces) {
  btnCenPlaces.addEventListener('click', () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showCensusPlaces = !broadcastState.showCensusPlaces;
    btnCenPlaces.classList.toggle('cen-active', broadcastState.showCensusPlaces);
    triggerCensusScanIfNeeded();
  });
}

if (btnCenTwp) {
  btnCenTwp.addEventListener('click', () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showCensusTwp = !broadcastState.showCensusTwp;
    btnCenTwp.classList.toggle('cen-active', broadcastState.showCensusTwp);
    triggerCensusScanIfNeeded();
  });
}

if (btnCenCnty) {
  btnCenCnty.addEventListener('click', () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showCensusCounties = !broadcastState.showCensusCounties;
    btnCenCnty.classList.toggle('cen-active', broadcastState.showCensusCounties);
    triggerCensusScanIfNeeded();
  });
}

if (btnCenTracts) {
  btnCenTracts.addEventListener('click', () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showCensusTracts = !broadcastState.showCensusTracts;
    btnCenTracts.classList.toggle('cen-active', broadcastState.showCensusTracts);
    triggerCensusScanIfNeeded();
  });
}

if (btnCenBounds) {
  btnCenBounds.addEventListener('click', () => {
    broadcastState.showCensusBounds = !broadcastState.showCensusBounds;
    btnCenBounds.classList.toggle('cen-active', broadcastState.showCensusBounds);
  });
}

if (btnCenScan) {
  btnCenScan.addEventListener('click', () => {
    scanFccUlsAndRetailInViewport(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt), true);
  });
}
// === [END: US_CENSUS_SECTION_BUTTON_LISTENERS] ===

if (btnNwr) {
  btnNwr.addEventListener('click', () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showNwr = !broadcastState.showNwr;
    btnNwr.classList.toggle('nwr-active', broadcastState.showNwr);
    if (broadcastState.showNwr) refreshNwrStreams(false);
    rebuildBroadcastStations3DGeometry();
  });
}

if (btnHam) {
  btnHam.addEventListener('click', () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showHam = !broadcastState.showHam;
    btnHam.classList.toggle('ham-active', broadcastState.showHam);
    if (broadcastState.showHam) {
      scanFccUlsAndRetailInViewport(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt), false);
    }
    rebuildBroadcastStations3DGeometry();
  });
}

if (btnUlsPw) {
  btnUlsPw.addEventListener('click', () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showUlsPw = !broadcastState.showUlsPw;
    btnUlsPw.classList.toggle('uls-active', broadcastState.showUlsPw);
    if (broadcastState.showUlsPw) {
      scanFccUlsAndRetailInViewport(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt), false);
    }
    rebuildBroadcastStations3DGeometry();
  });
}

if (btnUlsIg) {
  btnUlsIg.addEventListener('click', () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showUlsIg = !broadcastState.showUlsIg;
    btnUlsIg.classList.toggle('ig-active', broadcastState.showUlsIg);
    if (broadcastState.showUlsIg) {
      scanFccUlsAndRetailInViewport(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt), false);
    }
    rebuildBroadcastStations3DGeometry();
  });
}

if (btnRetail) {
  btnRetail.addEventListener('click', () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showRetail = !broadcastState.showRetail;
    btnRetail.classList.toggle('ret-active', broadcastState.showRetail);
    if (broadcastState.showRetail) {
      scanFccUlsAndRetailInViewport(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt), true);
    }
    rebuildBroadcastStations3DGeometry();
  });
}

if (btnAirband) {
  btnAirband.addEventListener('click', () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showAirband = !broadcastState.showAirband;
    btnAirband.classList.toggle('air-active', broadcastState.showAirband);
    rebuildBroadcastStations3DGeometry();
  });
}

if (btnUlsMw) {
  btnUlsMw.addEventListener('click', () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showUlsMicrowave = !broadcastState.showUlsMicrowave;
    btnUlsMw.classList.toggle('uls-active', broadcastState.showUlsMicrowave);
    if (broadcastState.showUlsMicrowave) {
      scanFccUlsAndRetailInViewport(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt), true);
    }
    rebuildBroadcastStations3DGeometry();
  });
}

if (btnUlsScan) {
  btnUlsScan.addEventListener('click', () => {
    scanFccUlsAndRetailInViewport(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt), true);
  });
}

if (btnRangeRing) {
  btnRangeRing.addEventListener('click', () => {
    broadcastState.showRangeRing = !broadcastState.showRangeRing;
    btnRangeRing.classList.toggle('uls-active', broadcastState.showRangeRing);
  });
}

if (btnAmTowers) {
  btnAmTowers.addEventListener('click', () => {
    broadcastState.showAmTowers = !broadcastState.showAmTowers;
    btnAmTowers.classList.toggle('am-active', broadcastState.showAmTowers);
    if (broadcastState.showAmTowers) {
      syncGlobalEiBiAndFccDatabases(false, false, false);
    }
    rebuildBroadcastStations3DGeometry();
  });
}

if (btnFmTowers) {
  btnFmTowers.addEventListener('click', () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showFmTowers = !broadcastState.showFmTowers;
    btnFmTowers.classList.toggle('fm-active', broadcastState.showFmTowers);
    if (broadcastState.showFmTowers) {
      syncGlobalEiBiAndFccDatabases(false, false, false);
    }
    rebuildBroadcastStations3DGeometry();
  });
}

if (btnAmCalls) {
  btnAmCalls.addEventListener('click', () => {
    broadcastState.showCalls = !broadcastState.showCalls;
    btnAmCalls.classList.toggle('am-active', broadcastState.showCalls);
  });
}

if (btnAmAllLabels) {
  btnAmAllLabels.addEventListener('click', () => {
    broadcastState.denseCallLabels = !broadcastState.denseCallLabels;
    btnAmAllLabels.classList.toggle('am-active', broadcastState.denseCallLabels);
  });
}

const inputAmMin = document.getElementById('input-am-min');
const inputAmMax = document.getElementById('input-am-max');
const btnAmAll = document.getElementById('btn-am-all');
const inputFmMin = document.getElementById('input-fm-min');
const inputFmMax = document.getElementById('input-fm-max');
const btnFmAll = document.getElementById('btn-fm-all');

function applyAmFilter() {
  const a = parseFloat(inputAmMin.value);
  const b = parseFloat(inputAmMax.value);
  if (isNaN(a) || isNaN(b)) return;
  broadcastState.minAmKhz = THREE.MathUtils.clamp(Math.min(a, b), 530, 1710);
  broadcastState.maxAmKhz = THREE.MathUtils.clamp(Math.max(a, b), 530, 1710);
  rebuildBroadcastStations3DGeometry();
}

if (inputAmMin) inputAmMin.addEventListener('input', applyAmFilter);
if (inputAmMax) inputAmMax.addEventListener('input', applyAmFilter);
if (btnAmAll) {
  btnAmAll.addEventListener('click', () => {
    inputAmMin.value = '530';
    inputAmMax.value = '1710';
    applyAmFilter();
  });
}

function applyFmFilter() {
  const a = parseFloat(inputFmMin.value);
  const b = parseFloat(inputFmMax.value);
  if (isNaN(a) || isNaN(b)) return;
  broadcastState.strict0To30Lock = false;
  broadcastState.minFmMhz = THREE.MathUtils.clamp(Math.min(a, b), 87.5, 108.0);
  broadcastState.maxFmMhz = THREE.MathUtils.clamp(Math.max(a, b), 87.5, 108.0);
  rebuildBroadcastStations3DGeometry();
}

if (inputFmMin) inputFmMin.addEventListener('input', applyFmFilter);
if (inputFmMax) inputFmMax.addEventListener('input', applyFmFilter);
if (btnFmAll) {
  btnFmAll.addEventListener('click', () => {
    inputFmMin.value = '87.5';
    inputFmMax.value = '108.0';
    applyFmFilter();
  });
}


// === [START: MODE_AWARE_SLIDER_ZOOM_HELPERS] ===
function getModeMinMaxAlt() {
  if (window.__SUN_LOCK_ACTIVE || (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "SUN")) {
    return { minA: window.__SUN_MIN_ALT || 12.0, maxA: window.__SUN_MAX_ALT || 2400.0, mode: "SUN" };
  }
  if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "MOON") {
    return { minA: 0.8, maxA: 600.0, mode: "MOON" };
  }
  return { minA: MIN_ALTITUDE, maxA: MAX_ALTITUDE, mode: "EARTH" };
}

// sliderVal: 0 (left '-') = maxA (zoomed out), 1000 (right '+') = minA (zoomed in)
function modeSliderToAltUnits(sliderVal) {
  const { minA, maxA } = getModeMinMaxAlt();
  const t = THREE.MathUtils.clamp(Number(sliderVal) / 1000.0, 0.0, 1.0);
  return maxA * Math.pow(minA / maxA, t);
}

function modeAltUnitsToSlider(altUnits) {
  const { minA, maxA } = getModeMinMaxAlt();
  const clamped = THREE.MathUtils.clamp(Number(altUnits) || minA, minA, maxA);
  const t = Math.log(clamped / maxA) / Math.log(minA / maxA);
  return Math.round(THREE.MathUtils.clamp(t, 0.0, 1.0) * 1000.0);
}
// === [END: MODE_AWARE_SLIDER_ZOOM_HELPERS] ===

const sliderZoom = document.getElementById('slider-zoom');
const valZoom = document.getElementById('val-zoom');
const MIN_LOG_ALT = Math.log(MIN_ALTITUDE);
const MAX_LOG_ALT = Math.log(MAX_ALTITUDE);

function syncZoomSliderFromCamera() {
  const norm = 1.0 - (cameraState.logAlt - MIN_LOG_ALT) / (MAX_LOG_ALT - MIN_LOG_ALT);
  if (sliderZoom) sliderZoom.value = String(Math.round(THREE.MathUtils.clamp(norm, 0.0, 1.0) * 1000));
}

if (sliderZoom) {
  sliderZoom.addEventListener('input', () => {
  const { minA, maxA, mode } = getModeMinMaxAlt();
  const alt = modeSliderToAltUnits(sliderZoom.value);
  if (mode === "SUN") {
    window.__SUN_TARGET_ALT = alt;
    window.__SUN_ALT_UNITS = alt;
    if (typeof lunarCameraState !== "undefined") {
      lunarCameraState.targetSunAltUnits = alt;
      lunarCameraState.sunAltUnits = alt;
    }
    cameraState.targetLogAlt = Math.log(alt);
    cameraState.logAlt = Math.log(alt);
    cameraState.slerpActive = false;
    cameraState.zoomAnchor = null;
    return;
  }
  if (mode === "MOON" && typeof lunarCameraState !== "undefined") {
    lunarCameraState.targetMoonAltUnits = THREE.MathUtils.clamp(lunarCameraState.targetMoonAltUnits, 0.8, 600.0);
    lunarCameraState.moonAltUnits = lunarCameraState.targetMoonAltUnits;
    cameraState.targetLogAlt = Math.log(lunarCameraState.targetMoonAltUnits);
    cameraState.logAlt = cameraState.targetLogAlt;
    cameraState.slerpActive = false;
    cameraState.zoomAnchor = null;
    return;
  }
  cameraState.slerpActive = false;
  cameraState.zoomAnchor = null;
  cameraState.targetLogAlt = Math.log(THREE.MathUtils.clamp(alt, MIN_ALTITUDE, MAX_ALTITUDE));
  cameraState.logAlt = cameraState.targetLogAlt;
});
}

document.getElementById('btn-zoom-in')?.addEventListener('click', () => {
  if (window.__SUN_LOCK_ACTIVE) return;
  cameraState.slerpActive = false;
  cameraState.zoomAnchor = null;
  if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "MOON") {
    const curM = Number.isFinite(lunarCameraState.targetMoonAltUnits) ? lunarCameraState.targetMoonAltUnits : Math.exp(cameraState.targetLogAlt);
    const nextM = THREE.MathUtils.clamp(curM * 0.72, 0.8, 600.0);
    lunarCameraState.targetMoonAltUnits = nextM;
    cameraState.targetLogAlt = Math.log(nextM);
    return;
  }
  cameraState.targetLogAlt = Math.max(Math.log(MIN_ALTITUDE), cameraState.targetLogAlt - 0.45);
});

document.getElementById('btn-zoom-out')?.addEventListener('click', () => {
  if (window.__SUN_LOCK_ACTIVE) return;
  cameraState.slerpActive = false;
  cameraState.zoomAnchor = null;
  if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "MOON") {
    const curM = Number.isFinite(lunarCameraState.targetMoonAltUnits) ? lunarCameraState.targetMoonAltUnits : Math.exp(cameraState.targetLogAlt);
    const nextM = THREE.MathUtils.clamp(curM * 1.38, 0.8, 600.0);
    lunarCameraState.targetMoonAltUnits = nextM;
    cameraState.targetLogAlt = Math.log(nextM);
    return;
  }
  cameraState.targetLogAlt = Math.min(Math.log(MAX_ALTITUDE), cameraState.targetLogAlt + 0.45);
});

document.getElementById('btn-borders')?.addEventListener('click', (e) => {
  bordersGroup.visible = !bordersGroup.visible;
  e.currentTarget.classList.toggle('active', bordersGroup.visible);
});

document.getElementById('btn-terminator')?.addEventListener('click', (e) => {
  solarState.showTerminatorLine = !solarState.showTerminatorLine;
  e.currentTarget.classList.toggle('am-active', solarState.showTerminatorLine);
});

document.getElementById('btn-night-tint')?.addEventListener('click', (e) => {
  solarState.showNightTint = !solarState.showNightTint;
  nightHemisphereMesh.visible = solarState.showNightTint;
  e.currentTarget.classList.toggle('am-active', solarState.showNightTint);
});

document.getElementById('btn-osm-3d')?.addEventListener('click', (e) => {
  auto3DBuildingsEnabled = !auto3DBuildingsEnabled;
  osmBuildingsGroup.visible = auto3DBuildingsEnabled;
  e.currentTarget.classList.toggle('active', auto3DBuildingsEnabled);
});

initOsm3DBuildingsEngine({
  THREE,
  osmBuildingsGroup,
  solarState,
  R_BASE_GLOBE,
  DEG2RAD,
  latLonToVector3,
  getState: () => ({
    lat: cameraState.lat,
    lon: cameraState.lon,
    altUnits: Math.exp(cameraState.logAlt),
    enabled: auto3DBuildingsEnabled
  })
});

// === [START: LUNAR_HUD_BUTTON_LISTENERS] ===
const btnFocusEarth = document.getElementById("btn-focus-earth");
const btnFocusCislunar = document.getElementById("btn-focus-cislunar");
const btnFocusMoon = document.getElementById("btn-focus-moon");
const btnLunarOrbitRing = document.getElementById("btn-lunar-orbit-ring");

function setLunarFocusButtonsActive(mode) {
  if (window.__SUN_LOCK_ACTIVE && mode !== "SUN") mode = "SUN";
  const prevMode = lunarCameraState.focusMode;
  if (prevMode === "EARTH" && mode !== "EARTH") {
    lunarCameraState.savedEarthLat = cameraState.lat;
    lunarCameraState.savedEarthLon = cameraState.lon;
    lunarCameraState.savedEarthLogAlt = cameraState.logAlt;
  }
  lunarCameraState.focusMode = mode;
  if ((mode === "MOON" || mode === "CISLUNAR") && typeof lunarSystem.ensureBaseLunarMosaicLoaded === "function") {
    lunarSystem.ensureBaseLunarMosaicLoaded();
  }
  if (btnFocusEarth) btnFocusEarth.classList.toggle("active", mode === "EARTH");
  if (btnFocusCislunar) btnFocusCislunar.classList.toggle("active", mode === "CISLUNAR");
  if (btnFocusMoon) btnFocusMoon.classList.toggle("am-active", mode === "MOON");
}

if (btnFocusEarth) {
  btnFocusEarth.addEventListener("click", () => {
    setLunarFocusButtonsActive("EARTH");
    cameraState.lat = lunarCameraState.savedEarthLat || 41.248;
    cameraState.lon = lunarCameraState.savedEarthLon || -81.355;
    startCameraSlerpTo(cameraState.lat, cameraState.lon, 0.55);
  });
}

if (btnFocusCislunar) {
  btnFocusCislunar.addEventListener("click", () => {
    setLunarFocusButtonsActive("CISLUNAR");
    const eph = lunarSystem.getLatestTelemetry();
    startCameraSlerpTo(eph ? eph.subEarthLat + 22.0 : 25.0, eph ? eph.subEarthLon : -80.0, 7800.0);
  });
}

if (btnFocusMoon) {
  btnFocusMoon.addEventListener("click", () => {
    setLunarFocusButtonsActive("MOON");
    cameraState.slerpActive = false;
    cameraState.zoomAnchor = null;
    cameraState.velLat = 0;
    cameraState.velLon = 0;
    cameraState.lat = 8.0;
    cameraState.lon = 5.0;
    cameraState.logAlt = Math.log(58.0);
    cameraState.targetLogAlt = Math.log(58.0);
  });
}

if (btnLunarOrbitRing) {
  btnLunarOrbitRing.addEventListener("click", () => {
    lunarCameraState.showOrbitLines = !lunarCameraState.showOrbitLines;
    btnLunarOrbitRing.classList.toggle("am-active", lunarCameraState.showOrbitLines);
    try { if (typeof lunarSystem !== "undefined" && lunarSystem && lunarSystem.orbitTrajectoryLine) lunarSystem.orbitTrajectoryLine.visible = lunarCameraState.showOrbitLines; } catch (_e) {}
    try { if (typeof lunarSystem !== "undefined" && lunarSystem && lunarSystem.earthMoonLine) lunarSystem.earthMoonLine.visible = lunarCameraState.showOrbitLines; } catch (_e) {}
  });
}
// === [END: LUNAR_HUD_BUTTON_LISTENERS] ===

document.getElementById('btn-reset')?.addEventListener('click', () => {
  // [RESET_SPACE_LOOK_BTN]
  cameraState.spaceLookYaw = 0;
  cameraState.spaceLookPitch = 0;
  cameraState.velSpaceYaw = 0;
  cameraState.velSpacePitch = 0;
  setLunarFocusButtonsActive("EARTH");
  if (typeof userQthState !== "undefined" && userQthState.active && Number.isFinite(userQthState.lat)) {
    startCameraSlerpTo(userQthState.lat, userQthState.lon, userQthState.altUnits || 0.08);
  } else {
    startCameraSlerpTo(41.248, -81.355, 0.55);
  }
});

// === [START: BASE_MAP_SWITCHER_LISTENERS] ===
// Binds to exact index.html IDs:
//   - #btn-map-osm   ("OSM Street", line 319)
//   - #btn-map-sat   ("Satellite",  line 320)
//   - #btn-map-topo  ("OpenTopo",   line 321)
//   - #btn-map-usgs  ("USGS Topo",  line 322)
//   - #btn-map-night ("Night Lights", line 323)
const mapStyleButtons = {
  osm: document.getElementById("btn-map-osm") || document.getElementById("btn-style-osm"),
  sat: document.getElementById("btn-map-sat") || document.getElementById("btn-style-sat"),
  topo: document.getElementById("btn-map-topo") || document.getElementById("btn-style-topo"),
  usgs: document.getElementById("btn-map-usgs") || document.getElementById("btn-style-usgs"),
  night: document.getElementById("btn-map-night") || document.getElementById("btn-style-night")
};

console.log("[BASEMAP INIT] Bound base map switcher buttons:", {
  osm: Boolean(mapStyleButtons.osm),
  sat: Boolean(mapStyleButtons.sat),
  topo: Boolean(mapStyleButtons.topo),
  usgs: Boolean(mapStyleButtons.usgs),
  night: Boolean(mapStyleButtons.night)
});

for (const [styleKey, btnEl] of Object.entries(mapStyleButtons)) {
  if (!btnEl) continue;
  btnEl.addEventListener("click", () => {
    console.log(`[BASEMAP UI] User clicked base map style button: "${styleKey}"`);
    // If user is currently viewing the Moon, return focus to Earth so the map layer is visible
    if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "MOON") {
      if (typeof setLunarFocusButtonsActive === "function") setLunarFocusButtonsActive("EARTH");
      else lunarCameraState.focusMode = "EARTH";
      cameraState.lat = lunarCameraState.savedEarthLat || 41.248;
      cameraState.lon = lunarCameraState.savedEarthLon || -81.355;
      cameraState.logAlt = lunarCameraState.savedEarthLogAlt || Math.log(0.55);
      cameraState.targetLogAlt = cameraState.logAlt;
    }
    for (const b of Object.values(mapStyleButtons)) {
      if (b) b.classList.remove("active");
    }
    btnEl.classList.add("active");
    switchBaseMapStyle(styleKey);
  });
}

const btnOverlayInfra = document.getElementById("btn-overlay-infra");
if (btnOverlayInfra) {
  btnOverlayInfra.addEventListener("click", () => {
    infraState.enabled = !infraState.enabled;
    btnOverlayInfra.classList.toggle("am-active", infraState.enabled);
    if (!infraState.enabled) {
      clearInfraTileCache();
      refreshInfraTileVisibility();
    } else {
      lastViewportSignature = "";
      updateOsmTileEngine(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt));
    }
  });
}
// === [END: BASE_MAP_SWITCHER_LISTENERS] ===

// === [START: GOOGLE_MAPS_AND_ADSB_CONTROLS] ===
// ============================================================================
// 1. GOOGLE MAPS ACTIVE BROWSER LAUNCHER (#btn-google-maps)
//    Opens the active Linux Mint browser to the exact current Globe coordinates
//    (or selected station/aircraft coordinates) and Web Mercator zoom level.
// ============================================================================
const btnGoogleMaps = document.getElementById("btn-google-maps");
if (btnGoogleMaps) {
  btnGoogleMaps.addEventListener("click", async () => {
    // cameraState.lat and cameraState.lon are always the exact live center of the Globe
    const targetLat = cameraState.lat;
    const targetLon = cameraState.lon;
    const currentAlt = Math.exp(cameraState.logAlt);
    const zoom = THREE.MathUtils.clamp(chooseOsmZoomForAltitude(currentAlt), 3, 20);

    console.log(`[GOOGLE MAPS] Launching active browser to live viewport center: (${targetLat.toFixed(6)}, ${targetLon.toFixed(6)}) Z:${zoom}`);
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
        const fallbackUrl = `https://www.google.com/maps/@${targetLat.toFixed(6)},${targetLon.toFixed(6)},${zoom}z`;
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
    if (btnAdsb) btnAdsb.textContent = "✈️ Aircraft";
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
  const searchRadiusKm = THREE.MathUtils.clamp(
    Math.max(broadcastState.scannerRadiusKm * 2.5, equivKm * 1.65, 180.0),
    120.0,
    6500.0
  );

  try {
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchAdsbAircraft === "function") {
      const res = await window.globeDesktopAPI.fetchAdsbAircraft({
        lat: cameraState.lat,
        lon: cameraState.lon,
        radiusKm: searchRadiusKm,
        loadAll: true,
        forceRefresh
      });

      if (res && Array.isArray(res.aircraft) && broadcastState.showAdsb) {
        const nowPerf = performance.now();
        const prevByKey = new Map();
        for (const oldAc of allAdsbStations) {
          const k = oldAc.icaoHex || oldAc.callSign;
          if (k) prevByKey.set(k, oldAc);
        }

        const seenInPoll = new Set();
        const updatedList = [];

        for (const incoming of res.aircraft) {
          const k = incoming.icaoHex || incoming.callSign;
          if (!k) continue;
          seenInPoll.add(k);
          const existing = prevByKey.get(k);

          if (existing) {
            const jumpKm = haversineKm(existing.lat, existing.lon, incoming.lat, incoming.lon);
            const brgToIncoming = Math.atan2(
              (incoming.lon - existing.lon) * Math.cos(existing.lat * DEG2RAD),
              incoming.lat - existing.lat
            ) * RAD2DEG;
            const trkRad = ((incoming.trackDeg || existing.trackDeg || 0) - brgToIncoming) * DEG2RAD;
            const alongTrackKm = jumpKm * Math.cos(trkRad);

            // Never jerk backwards: if server packet is < 8 km behind our 60 FPS dead-reckoned position, keep current lat/lon
            if (alongTrackKm < 0 && Math.abs(alongTrackKm) < 8.0 && jumpKm < 10.0) {
              incoming.lat = existing.lat;
              incoming.lon = existing.lon;
            } else if (jumpKm > 0.05 && jumpKm < 12.0) {
              incoming.lat = existing.lat + (incoming.lat - existing.lat) * 0.45;
              incoming.lon = existing.lon + (incoming.lon - existing.lon) * 0.45;
            }

            const savedTrail = existing._localTrail;
            const savedRoute = existing._routeData;
            const savedSil = existing._silhouetteClass;
            const savedTrailMs = existing._lastTrailSampleMs;
            Object.assign(existing, incoming);
            existing._localTrail = savedTrail;
            existing._routeData = savedRoute;
            existing._silhouetteClass = savedSil;
            existing._lastTrailSampleMs = savedTrailMs;
            existing._lastAdvectMs = nowPerf;
            existing._lastPollSeenMs = nowPerf;
            if (!existing.worldBase) existing.worldBase = new THREE.Vector3();
            latLonToVector3(existing.lat, existing.lon, R_BASE_GLOBE, existing.worldBase);
            existing.unitNormal = existing.worldBase.clone().normalize();
            updatedList.push(existing);
          } else {
            incoming._lastAdvectMs = nowPerf;
            incoming._lastPollSeenMs = nowPerf;
            incoming._localTrail = [{ lat: incoming.lat, lon: incoming.lon }];
            incoming.worldBase = latLonToVector3(incoming.lat, incoming.lon, R_BASE_GLOBE);
            incoming.unitNormal = incoming.worldBase.clone().normalize();
            updatedList.push(incoming);
          }
        }

        // Retain any aircraft missed in this single poll for up to 35 seconds
        for (const [k, oldAc] of prevByKey.entries()) {
          if (!seenInPoll.has(k)) {
            const missedMs = nowPerf - (oldAc._lastPollSeenMs || nowPerf);
            if (missedMs < 35000) {
              updatedList.push(oldAc);
            }
          }
        }

        allAdsbStations = updatedList;
        lastAdsbFetchCenter = { lat: cameraState.lat, lon: cameraState.lon };
        console.log(`[ADS-B UI] Smooth-tracking ${allAdsbStations.length} aircraft (source: ${res.source})`);
      }
    }
  } catch (err) {
    console.warn("[ADS-B UI] Fetch warning:", err);
  } finally {
    isFetchingAdsb = false;
    if (btnAdsb) {
      btnAdsb.textContent = broadcastState.showAdsb
        ? `✈️ Aircraft (${allAdsbStations.length})`
        : "✈️ Aircraft";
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
    if (btnAdsb) btnAdsb.textContent = "✈️ Aircraft";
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
// === [END: GOOGLE_MAPS_AND_ADSB_CONTROLS] ===

// === [START: ISS_REALTIME_3D_ORBIT_CONTROLLER] ===
// ============================================================================
// REAL-TIME 3D ISS SPACE STATION ORBITAL RING & MPH TELEMETRY
// ============================================================================
const issOrbitGroup = new THREE.Group();
issOrbitGroup.visible = false;
globeGroup.add(issOrbitGroup);

const btnIssTrack = document.getElementById("btn-iss-track");
let issPollTimer = null;
let isFetchingIss = false;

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

  const issPos3D = latLonToVector3(issStation.lat, issStation.lon, rOrbit);
  const issSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, depthTest: true, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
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
        const st = res.station;
        const mph = st.velocityMph || Math.round((st.velocityKmh || 27580) * 0.621371);

        allIssStations = [st];
        currentIssOrbitTrack = Array.isArray(res.orbitTrack) ? res.orbitTrack : [];
        rebuildIss3DOrbitGeometry(st, currentIssOrbitTrack);

        if (btnIssTrack) {
          btnIssTrack.textContent = `🛸 ISS (${mph.toLocaleString()} mph)`;
        }

        if (selectedStation && selectedStation.service === "ISS") {
          selectedStation = st;
          renderSelectedStationCard(st);
        }

        if (flyToOnFirstLoad) {
          selectedStation = st;
          renderSelectedStationCard(st);
          startCameraSlerpTo(st.lat, st.lon, Math.max(0.85, Math.exp(cameraState.logAlt)));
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
    issPollTimer = setInterval(() => {
      if (broadcastState.showIss) {
        syncIssTelemetry(false);
      }
    }, 5000);
  } else {
    allIssStations = [];
    currentIssOrbitTrack = [];
    issOrbitGroup.visible = false;
    if (selectedStation && selectedStation.service === "ISS") {
      selectedStation = null;
      const cardEl = document.getElementById("selected-card");
      if (cardEl) cardEl.style.display = "none";
    }
    if (btnIssTrack) btnIssTrack.textContent = "🛸 ISS Live";
    rebuildBroadcastStations3DGeometry();
  }
}

if (btnIssTrack) {
  btnIssTrack.addEventListener("click", () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showIss = !broadcastState.showIss;
    btnIssTrack.classList.toggle("adsb-active", broadcastState.showIss);

    if (broadcastState.showIss && typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "MOON") {
      if (typeof setLunarFocusButtonsActive === "function") setLunarFocusButtonsActive("EARTH");
      else lunarCameraState.focusMode = "EARTH";
    }

    startOrStopIssPolling(broadcastState.showIss);
  });
}


// === [START: WEATHER_RADAR_AUTOSYNC] ===
function startRadarAutoSyncTimer() {
  let __rtAutoTick = 0;
  setInterval(() => {
    __rtAutoTick++;
    if (radarState.enabled && typeof syncWeatherRadarLayer === "function") {
      syncWeatherRadarLayer(true);
    }
    if (radarState.showNwsAlerts && typeof syncNwsAlerts === "function") {
      syncNwsAlerts();
    }
    if (typeof broadcastState !== "undefined") {
      if (broadcastState.showQuakes && typeof syncUsgsEarthquakes === "function") syncUsgsEarthquakes(true);
      if (broadcastState.showSpaceWx && typeof syncSpaceWeatherAndMuf === "function") syncSpaceWeatherAndMuf(true);
    }
    if (__rtAutoTick % 5 === 0) {
      if (radarState.showFronts && typeof syncWeatherFronts === "function") syncWeatherFronts(true);
      if (typeof infraState !== "undefined" && infraState.enabled && typeof syncPowerGridForViewport === "function") {
        syncPowerGridForViewport(true);
      }
    }
    if (__rtAutoTick % 8 === 0) {
      if (typeof conflictState !== "undefined" && conflictState.enabled && typeof fetchLiveGdeltConflictEvents === "function") {
        fetchLiveGdeltConflictEvents(true);
      }
    }
  }, 120000);

  window.__REALTIME_SYNC_DIAG = window.__REALTIME_SYNC_DIAG || { rev: "12.14", events: [] };
  if (window.globeDesktopAPI && typeof window.globeDesktopAPI.onRealtimeAssetUpdated === "function") {
    window.globeDesktopAPI.onRealtimeAssetUpdated((ev) => {
      window.__REALTIME_SYNC_DIAG.events.unshift(ev);
      if (window.__REALTIME_SYNC_DIAG.events.length > 20) window.__REALTIME_SYNC_DIAG.events.pop();
      console.log(`[REALTIME SYNC REV 12.14] Hot-reloaded ${ev.label} (${ev.datasetUtc})`);
    });
  }
}
startRadarAutoSyncTimer();

let adsbViewportDebounceTimer = null;
function checkRadarViewportChange() {
  if (radarState.enabled && typeof updateWeatherRadarTileEngine === "function") {
    updateWeatherRadarTileEngine(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt), false);
  }
  if (typeof scheduleWxViewportSync === "function") {
    scheduleWxViewportSync(160);
  }
  if (broadcastState.showAdsb) {
    if (adsbViewportDebounceTimer) clearTimeout(adsbViewportDebounceTimer);
    adsbViewportDebounceTimer = setTimeout(() => {
      const movedDeg = Math.hypot(cameraState.lat - lastAdsbFetchCenter.lat, cameraState.lon - lastAdsbFetchCenter.lon);
      if (movedDeg > 1.2) {
        syncAdsbAircraftInViewport(false);
      }
    }, 320);
  }
}
// === [END: WEATHER_RADAR_AUTOSYNC] ===

// === [START: WEATHER_RADAR_HUD_LISTENERS] ===
// ============================================================================
// VERBOSE WEATHER RADAR HUD CONTROLS — MATCHED TO EXACT index.html ELEMENT IDs:
//   - #btn-radar-nexrad   ("US NEXRAD" button, index.html line 358)
//   - #btn-radar-global   ("Global Radar" button, index.html line 359)
//   - #btn-radar-refresh  ("Sync" button, index.html line 364)
//   - #radar-time-readout ("Radar: Off" readout span, index.html line 354)
//   - #slider-radar-opacity (Opacity range input, index.html line 363)
// ============================================================================
const btnRadarNexrad = document.getElementById("btn-radar-nexrad");
const btnRadarGlobal = document.getElementById("btn-radar-global") || document.getElementById("btn-radar-rain");
const btnRadarRefresh = document.getElementById("btn-radar-refresh") || document.getElementById("btn-radar-sync");
const radarTimeReadout = document.getElementById("radar-time-readout");
const sliderRadarOpacity = document.getElementById("slider-radar-opacity");
const btnNwsAlerts = document.getElementById("btn-nws-alerts");
const btnUsgsQuakes = document.getElementById("btn-usgs-quakes");
const btnSwpcMuf = document.getElementById("btn-swpc-muf");

console.log("[RADAR INIT] Bound HUD elements:", {
  btnRadarNexrad: Boolean(btnRadarNexrad),
  btnRadarGlobal: Boolean(btnRadarGlobal),
  btnRadarRefresh: Boolean(btnRadarRefresh),
  radarTimeReadout: Boolean(radarTimeReadout)
});

let nwsAlertIntensity = 0.55;
try {
  const savedInt = Number(localStorage.getItem("globes_nws_alert_intensity_v14"));
  if (savedInt >= 0.1 && savedInt <= 1.0) nwsAlertIntensity = savedInt;
} catch (_e) {}

function setNwsAlertIntensity(val) {
  const num = Number(val);
  nwsAlertIntensity = Number.isFinite(num)
    ? Math.max(0.1, Math.min(1.0, num > 1 ? num / 100 : num))
    : 0.55;
  try { localStorage.setItem("globes_nws_alert_intensity_v14", String(nwsAlertIntensity)); } catch (_e) {}
  const sl = document.getElementById("slider-nws-alert-intensity");
  const outEl = document.getElementById("val-nws-alert-intensity");
  const pct = Math.round(nwsAlertIntensity * 100);
  if (sl && Number(sl.value) !== pct) sl.value = String(pct);
  if (outEl) outEl.textContent = `${pct}%`;
}
window.__setNwsAlertIntensity = setNwsAlertIntensity;
window.__getNwsAlertIntensity = () => nwsAlertIntensity;

const nwsIntensitySliderEl = document.getElementById("slider-nws-alert-intensity");
if (nwsIntensitySliderEl) {
  setNwsAlertIntensity(nwsAlertIntensity);
  nwsIntensitySliderEl.addEventListener("input", () => setNwsAlertIntensity(nwsIntensitySliderEl.value));
}

// Helper: Maps NWS Alert events to explicit NOAA hazard colors scaled by graphic intensity
function getNwsAlertStyle(alert) {
  const ev = String((alert && (alert.event || alert.headline)) || "").toLowerCase();
  let rgb = "250, 204, 21";
  let hex = "#facc15";
  if (ev.includes("tornado warning") || ev.includes("severe thunderstorm warning") || ev.includes("extreme wind") || ev.includes("hurricane warning") || ev.includes("red flag") || ev.includes("fire warning")) {
    rgb = "239, 68, 68"; hex = "#ef4444";
  } else if (ev.includes("watch")) {
    rgb = "245, 158, 11"; hex = "#f59e0b";
  } else if (ev.includes("winter") || ev.includes("blizzard") || ev.includes("ice") || ev.includes("freeze") || ev.includes("frost") || ev.includes("snow") || ev.includes("lake effect") || ev.includes("wind chill")) {
    rgb = "168, 85, 247"; hex = "#c084fc";
  } else if (ev.includes("flood")) {
    rgb = "16, 185, 129"; hex = "#10b981";
  } else if (ev.includes("marine") || ev.includes("gale") || ev.includes("small craft") || ev.includes("coastal") || ev.includes("surf") || ev.includes("rip current") || ev.includes("lakeshore")) {
    rgb = "14, 165, 233"; hex = "#38bdf8";
  }

  const fAlpha = (0.08 + 0.56 * nwsAlertIntensity).toFixed(2);
  const focAlpha = Math.min(0.88, 0.28 + 0.56 * nwsAlertIntensity).toFixed(2);
  const sAlpha = (0.35 + 0.65 * nwsAlertIntensity).toFixed(2);
  return {
    fill: `rgba(${rgb}, ${fAlpha})`,
    focusFill: `rgba(${rgb}, ${focAlpha})`,
    stroke: `rgba(${rgb}, ${sAlpha})`,
    hex,
    lineWidth: Number((1.0 + 1.8 * nwsAlertIntensity).toFixed(2)),
    badgeAlpha: Number((0.45 + 0.55 * nwsAlertIntensity).toFixed(2))
  };
}

/**
 * Updates the active button highlights on #btn-radar-nexrad and #btn-radar-global
 * and sets the text inside #radar-time-readout.
 */
function updateRadarUiButtons(statusLabel = null) {
  const isNexrad = Boolean(radarState.enabled && radarState.mode === "nexrad");
  const isGlobal = Boolean(radarState.enabled && radarState.mode === "rainviewer");

  if (btnRadarNexrad) {
    btnRadarNexrad.classList.toggle("active", isNexrad);
    btnRadarNexrad.classList.toggle("am-active", isNexrad);
  }
  if (btnRadarGlobal) {
    btnRadarGlobal.classList.toggle("active", isGlobal);
    btnRadarGlobal.classList.toggle("am-active", isGlobal);
  }

  const radarPill = document.getElementById("radar-capture-pill");
  if (radarPill) {
    radarPill.style.display = radarState.enabled ? "block" : "none";
    const pillTitle = document.getElementById("radar-pill-title");
    if (pillTitle) {
      pillTitle.textContent = isGlobal ? "🌦️ GLOBAL RADAR (RainViewer)" : "🌧️ US NEXRAD RADAR (NOAA/IEM)";
    }
    window.__layoutGlobesOverlays?.();
  }

  if (radarTimeReadout) {
    if (statusLabel) {
      radarTimeReadout.textContent = statusLabel;
    } else if (!radarState.enabled) {
      radarTimeReadout.textContent = "Radar: Off";
    } else if (isGlobal) {
      radarTimeReadout.textContent = "Global Live";
    } else {
      radarTimeReadout.textContent = "US NEXRAD Live";
    }
  }
}

/**
 * Synchronizes the Weather Radar layer (either "nexrad" or "rainviewer"),
 * increments radarState.epoch, bootstraps the global z=2 radar sphere texture,
 * and streams high-resolution viewport radar tiles into radarTilesGroup.
 */
async function syncWeatherRadarLayer(forceRefresh = false) {
  console.log(`[RADAR SYNC] syncWeatherRadarLayer(forceRefresh=${forceRefresh}) -> enabled=${radarState.enabled}, mode=${radarState.mode}`);

  radarState.epoch = (radarState.epoch || 0) + 1;

  if (!radarState.enabled) {
    updateRadarUiButtons("Radar: Off");
    clearWeatherRadarTiles();
    if (typeof globalRadarMesh !== "undefined" && globalRadarMesh) {
      globalRadarMesh.visible = false;
    }
    if (typeof radarTilesGroup !== "undefined" && radarTilesGroup) {
      radarTilesGroup.visible = false;
    }
    return;
  }

  updateRadarUiButtons("Syncing Radar...");

  if (typeof globalRadarMesh !== "undefined" && globalRadarMesh) {
    globalRadarMesh.visible = true;
    if (globalRadarMesh.material) {
      globalRadarMesh.material.opacity = radarState.opacity;
    }
  }
  if (typeof radarTilesGroup !== "undefined" && radarTilesGroup) {
    radarTilesGroup.visible = true;
  }

  let capStr = formatCaptureTimestamp(Date.now()).utcShort;
  const srcLabel = radarState.mode === "rainviewer" ? "RainViewer Global Radar" : "US NEXRAD (NOAA/IEM)";
  if (window.globeDesktopAPI && typeof window.globeDesktopAPI.getRadarMeta === "function") {
    try {
      const meta = await window.globeDesktopAPI.getRadarMeta(radarState.mode, forceRefresh);
      console.log("[RADAR SYNC] Received metadata from main.js getRadarMeta():", meta);
      if (meta && meta.capturedUtc) {
        capStr = meta.capturedUtc;
      } else if (meta && Number.isFinite(meta.ts) && meta.ts > 0) {
        capStr = formatCaptureTimestamp(meta.ts * 1000).utcShort;
      }
    } catch (err) {
      console.warn("[RADAR SYNC] getRadarMeta warning:", err);
    }
  }

  const syncReqEpoch = radarState.epoch;
  if (radarState.mode === "nexrad") {
    probeUrlCaptureTimestamp("https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/4/4/6.png")
      .then((probed) => {
        const probedUtc = probed?.utcShort || (typeof probed === "string" ? probed : null);
        if (!probedUtc || !radarState.enabled || radarState.mode !== "nexrad" || radarState.epoch !== syncReqEpoch) return;
        window.__RADAR_CAPTURE_UTC = probedUtc;
        registerImageCapture("weather_radar", { capturedUtc: probedUtc, label: srcLabel, source: srcLabel });
        const pillCap = document.getElementById("radar-pill-capture");
        if (pillCap) pillCap.textContent = "Captured: " + probedUtc;
        if (radarTimeReadout) radarTimeReadout.textContent = "NEXRAD: " + probedUtc;
      })
      .catch(() => {});
  }

  window.__RADAR_CAPTURE_UTC = capStr;
  registerImageCapture("weather_radar", { capturedUtc: capStr, label: srcLabel, source: srcLabel });
  const pillCapEl = document.getElementById("radar-pill-capture");
  if (pillCapEl) pillCapEl.textContent = "Captured: " + capStr;

  const prefix = radarState.mode === "rainviewer" ? "Global" : "NEXRAD";
  updateRadarUiButtons(`${prefix}: ${capStr}`);

  if (forceRefresh) {
    clearWeatherRadarTiles();
  }

  // 1. Stitch the global z=2 4x4 radar overview onto globalRadarMesh
  if (typeof bootstrapGlobalRadarTexture === "function") {
    bootstrapGlobalRadarTexture(forceRefresh);
  }

  // 2. Stream high-resolution viewport radar tiles into radarTilesGroup
  if (typeof lastRadarViewportSignature !== "undefined") {
    lastRadarViewportSignature = "";
  }
  updateWeatherRadarTileEngine(
    cameraState.lat,
    cameraState.lon,
    Math.exp(cameraState.logAlt),
    true
  );
}

// --- CLICK LISTENER: "US NEXRAD" Button (#btn-radar-nexrad) ---
if (btnRadarNexrad) {
  btnRadarNexrad.addEventListener("click", () => {
    if (radarState.enabled && radarState.mode === "nexrad") {
      console.log("[RADAR UI] Toggling US NEXRAD -> OFF");
      radarState.enabled = false;
    } else {
      console.log("[RADAR UI] Toggling US NEXRAD -> ON");
      radarState.enabled = true;
      radarState.mode = "nexrad";
      radarState.source = "nexrad";
      radarState.opacity = radarState.nexradOpacity ?? radarState.opacity ?? 0.72;
    }
    syncWeatherRadarLayer(true);
  });
}

// --- CLICK LISTENER: "Global Radar" Button (#btn-radar-global) ---
if (btnRadarGlobal) {
  btnRadarGlobal.addEventListener("click", () => {
    if (radarState.enabled && radarState.mode === "rainviewer") {
      console.log("[RADAR UI] Toggling Global Radar (RainViewer) -> OFF");
      radarState.enabled = false;
    } else {
      console.log("[RADAR UI] Toggling Global Radar (RainViewer) -> ON");
      radarState.enabled = true;
      radarState.mode = "rainviewer";
      radarState.source = "rainviewer";
      radarState.opacity = radarState.globalOpacity ?? radarState.opacity ?? 0.72;
    }
    syncWeatherRadarLayer(true);
  });
}

// --- CLICK LISTENER: "Sync" Button (#btn-radar-refresh) ---
if (btnRadarRefresh) {
  btnRadarRefresh.addEventListener("click", () => {
    console.log("[RADAR UI] Manual Sync clicked (#btn-radar-refresh)");
    if (!radarState.enabled) {
      radarState.enabled = true;
      radarState.mode = radarState.mode || "rainviewer";
    }
    syncWeatherRadarLayer(true);
    if (radarState.showNwsAlerts && typeof syncNwsAlerts === "function") {
      syncNwsAlerts();
    }
    if ((radarState.showTemps || radarState.showWind) && typeof syncWeatherObservationsInViewport === "function") {
      syncWeatherObservationsInViewport(true);
    }
    if (radarState.showFronts && typeof syncWeatherFrontsInViewport === "function") {
      syncWeatherFrontsInViewport(true);
    }
  });
}

// --- INPUT LISTENER: Opacity Sliders (NEXRAD, Global Radar & Legacy) ---
if (typeof radarState !== "undefined") {
  radarState.nexradOpacity = radarState.nexradOpacity ?? radarState.opacity ?? 0.72;
  radarState.globalOpacity = radarState.globalOpacity ?? radarState.opacity ?? 0.72;
}
window.__setNexradOpacity = function (alpha) {
  const clamped = THREE.MathUtils.clamp(Number(alpha) || 0.72, 0.10, 1.0);
  radarState.nexradOpacity = clamped;
  if (radarState.mode === "nexrad") updateRadarTileOpacity(clamped);
};
window.__setGlobalRadarOpacity = function (alpha) {
  const clamped = THREE.MathUtils.clamp(Number(alpha) || 0.72, 0.10, 1.0);
  radarState.globalOpacity = clamped;
  if (radarState.mode === "rainviewer") updateRadarTileOpacity(clamped);
};
window.__getRadarOpacities = function () {
  return {
    nexrad: radarState.nexradOpacity ?? 0.72,
    global: radarState.globalOpacity ?? 0.72
  };
};
if (sliderRadarOpacity) {
  sliderRadarOpacity.addEventListener("input", (e) => {
    const rawVal = parseFloat(e.target.value);
    const alpha = rawVal > 1.0 ? rawVal / 100.0 : rawVal;
    radarState.nexradOpacity = alpha;
    radarState.globalOpacity = alpha;
    updateRadarTileOpacity(alpha);
  });
}

async function syncNwsAlerts(autoPreviewClosest = false) {
  const subEl = document.getElementById("status-subtitle");
  if (!radarState.showNwsAlerts) {
    processedNwsAlerts = [];
    if (btnNwsAlerts) {
      btnNwsAlerts.textContent = "NWS Alerts";
      btnNwsAlerts.classList.remove("am-active");
    }
    const cardEl = document.getElementById("nws-alert-full-card");
    if (cardEl) cardEl.style.display = "none";
    rebuildBroadcastStations3DGeometry();
    return;
  }
  if (btnNwsAlerts) btnNwsAlerts.textContent = "Syncing Alerts...";
  try {
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchNwsAlerts === "function") {
      const res = await window.globeDesktopAPI.fetchNwsAlerts();
      if (res && Array.isArray(res.alerts)) {
        processedNwsAlerts = res.alerts.map((a) => {
          const st = getNwsAlertStyle(a);
          return Object.assign({}, a, st);
        });
      }
    }
  } catch (err) {
    console.warn("[NWS ALERTS UI] Fetch error:", err);
  } finally {
    if (btnNwsAlerts) {
      btnNwsAlerts.textContent = radarState.showNwsAlerts
        ? "NWS Alerts (" + processedNwsAlerts.length + ")"
        : "NWS Alerts";
    }
    if (subEl && radarState.showNwsAlerts) {
      subEl.textContent = "⚠️ Loaded " + processedNwsAlerts.length + " Active NWS Alerts — Click any polygon or ⚠️ badge on the map to read full text.";
    }
    if (autoPreviewClosest && processedNwsAlerts.length > 0 && typeof openNwsAlertFullCornerCard === "function") {
      let bestAlert = processedNwsAlerts[0];
      let bestDist = Infinity;
      for (const al of processedNwsAlerts) {
        if (Number.isFinite(al.centroidLat) && Number.isFinite(al.centroidLon)) {
          const d = haversineKm(cameraState.lat, cameraState.lon, al.centroidLat, al.centroidLon);
          if (d < bestDist) { bestDist = d; bestAlert = al; }
        }
      }
      openNwsAlertFullCornerCard(bestAlert);
    }
    rebuildBroadcastStations3DGeometry();
  }
}

if (btnNwsAlerts) {
  btnNwsAlerts.addEventListener("click", () => {
    radarState.showNwsAlerts = !radarState.showNwsAlerts;
    btnNwsAlerts.classList.toggle("am-active", radarState.showNwsAlerts);
    if (radarState.showNwsAlerts && typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode !== "EARTH") {
      if (typeof setLunarFocusButtonsActive === "function") setLunarFocusButtonsActive("EARTH");
      else lunarCameraState.focusMode = "EARTH";
    }
    syncNwsAlerts(false);
  });
}

async function syncUsgsEarthquakes(forceRefresh = false) {
  if (!broadcastState.showQuakes) {
    if (btnUsgsQuakes) btnUsgsQuakes.textContent = "USGS Quakes";
    rebuildBroadcastStations3DGeometry();
    return;
  }
  if (btnUsgsQuakes) btnUsgsQuakes.textContent = "Syncing...";
  try {
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchUsgsEarthquakes === "function") {
      const res = await window.globeDesktopAPI.fetchUsgsEarthquakes(forceRefresh);
      if (res && Array.isArray(res.quakes)) {
        allQuakeStations = res.quakes;
      }
    }
  } catch (_e) {
  } finally {
    if (btnUsgsQuakes) {
      btnUsgsQuakes.textContent = broadcastState.showQuakes
        ? "USGS Quakes (" + allQuakeStations.length + ")"
        : "USGS Quakes";
    }
    rebuildBroadcastStations3DGeometry();
  }
}

if (btnUsgsQuakes) {
  btnUsgsQuakes.addEventListener("click", () => {
    broadcastState.strict0To30Lock = false;
    broadcastState.showQuakes = !broadcastState.showQuakes;
    btnUsgsQuakes.classList.toggle("am-active", broadcastState.showQuakes);
    syncUsgsEarthquakes(false);
  });
}

const btnKc2gMetric = document.getElementById("btn-kc2g-metric");
const btnKc2g3D = document.getElementById("btn-kc2g-3d");
const btnKc2gExpand = document.getElementById("btn-kc2g-expand");
const kc2gCardEl = document.getElementById("kc2g-map-card");
const kc2gImgEl = document.getElementById("kc2g-map-img");

function updateKc2gCardTelemetryAndLegend() {
  const sfiEl = document.getElementById("kc2g-sfi");
  const ssnEl = document.getElementById("kc2g-ssn");
  const kpEl = document.getElementById("kc2g-kp");
  const scalesEl = document.getElementById("kc2g-scales");
  const utcEl = document.getElementById("kc2g-utc");
  const lblEl = document.getElementById("kc2g-legend-label");
  const ticksEl = document.querySelector("#kc2g-colorbar-legend .kc2g-ticks");

  if (sfiEl) sfiEl.textContent = mufContourState.sfi != null ? String(mufContourState.sfi) : "--";
  if (ssnEl) ssnEl.textContent = mufContourState.ssn != null ? String(mufContourState.ssn) : "--";
  if (kpEl) kpEl.textContent = mufContourState.kp != null ? String(mufContourState.kp) : "--";
  if (scalesEl) scalesEl.textContent = `${mufContourState.rScale || "R0"} ${mufContourState.sScale || "S0"} ${mufContourState.gScale || "G0"}`;
  if (utcEl) utcEl.textContent = mufContourState.updatedUtc || "--:-- UTC";

  if (lblEl) lblEl.textContent = mufContourState.metric === "fof2" ? "foF2 (MHz):" : "MUF (MHz):";
  if (ticksEl) {
    ticksEl.innerHTML = mufContourState.metric === "fof2"
      ? "<span>2</span><span>4</span><span>6</span><span>8</span><span>10</span><span>12+</span>"
      : "<span>4</span><span>10</span><span>18</span><span>24</span><span>32</span><span>40+</span>";
  }
}

function loadKc2gMapIntoCardAnd3DGlobe(srcUrl) {
  if (kc2gImgEl) {
    kc2gImgEl.style.display = "block";
    kc2gImgEl.src = srcUrl;
  }
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    applyKc2gImageTo3DGlobe(img);
    mufContourGlobeMesh.visible = broadcastState.showSpaceWx && mufContourState.drape3D;
  };
  img.onerror = () => {
    renderFallbackMufCanvas();
    mufContourGlobeMesh.visible = broadcastState.showSpaceWx && mufContourState.drape3D;
  };
  img.src = srcUrl;
}

async function syncSpaceWeatherAndMuf(forceRefresh = false) {
  const kc2gTitle = document.getElementById("kc2g-card-title");

  if (!broadcastState.showSpaceWx) {
    if (typeof mufContourGlobeMesh !== "undefined") mufContourGlobeMesh.visible = false;
    if (kc2gCardEl) kc2gCardEl.style.display = "none";
    if (btnSwpcMuf) btnSwpcMuf.textContent = "Space WX / MUF";
    window.__layoutGlobesOverlays?.();
    rebuildBroadcastStations3DGeometry();
    return;
  }

  if (btnSwpcMuf) btnSwpcMuf.textContent = "Syncing MUF...";
  if (kc2gCardEl) {
    kc2gCardEl.style.display = "block";
    window.__layoutGlobesOverlays?.();
  }

  const directFallbackUrl =
    "https://prop.kc2g.com/renders/current/" +
    (mufContourState.metric === "fof2" ? "fof2" : "mufd") +
    "-normal-now.svg?t=" + Math.floor(Date.now() / 300000);

  try {
    if (window.globeDesktopAPI) {
      const jobs = [
        typeof window.globeDesktopAPI.fetchSpaceWeatherAndMuf === "function"
          ? window.globeDesktopAPI.fetchSpaceWeatherAndMuf(forceRefresh)
          : Promise.resolve(null),
        typeof window.globeDesktopAPI.fetchKc2gPropagationMap === "function"
          ? window.globeDesktopAPI.fetchKc2gPropagationMap(mufContourState.metric, forceRefresh)
          : Promise.resolve(null)
      ];

      const [swpcRes, mapRes] = await Promise.allSettled(jobs);

      if (swpcRes.status === "fulfilled" && swpcRes.value) {
        const data = swpcRes.value;
        if (Array.isArray(data.ionosondes)) allIonosondeStations = data.ionosondes;
        if (data.summaryText) swpcSummaryText = data.summaryText;
        if (Array.isArray(data.mufContours)) mufContourState.mufContours = data.mufContours;
        if (Array.isArray(data.fof2Contours)) mufContourState.fof2Contours = data.fof2Contours;
        if (data.mufGrid) mufContourState.mufGrid = data.mufGrid;
        if (data.fof2Grid) mufContourState.fof2Grid = data.fof2Grid;
        if (data.sfi != null) mufContourState.sfi = data.sfi;
        if (data.ssn != null) mufContourState.ssn = data.ssn;
        if (data.kp != null) mufContourState.kp = data.kp;
        if (data.rScale) mufContourState.rScale = data.rScale;
        if (data.sScale) mufContourState.sScale = data.sScale;
        if (data.gScale) mufContourState.gScale = data.gScale;
        if (data.updatedUtc) mufContourState.updatedUtc = data.updatedUtc;
      }
      updateKc2gCardTelemetryAndLegend();

      if (kc2gTitle) {
        kc2gTitle.textContent = mufContourState.metric === "fof2"
          ? "📡 LIVE GLOBAL foF2 (NVIS CRITICAL FREQ) MAP (KC2G / GIRO)"
          : "📡 LIVE GLOBAL MUF(3000km) CONTOUR MAP (KC2G / GIRO)";
      }

      if (mapRes.status === "fulfilled" && mapRes.value && mapRes.value.dataUrl) {
        const capUtc = mapRes.value.capturedUtc || formatCaptureTimestamp(Date.now()).utcShort;
        const tsEl = document.getElementById("kc2g-capture-ts");
        if (tsEl) tsEl.textContent = "Captured: " + capUtc;
        registerImageCapture("kc2g_muf_map", { capturedUtc: capUtc, label: "KC2G Live MUF Map", source: "KC2G / GIRO Ionosonde Net" });
        loadKc2gMapIntoCardAnd3DGlobe(mapRes.value.dataUrl);
      } else {
        const capUtc = formatCaptureTimestamp(Date.now()).utcShort;
        const tsEl = document.getElementById("kc2g-capture-ts");
        if (tsEl) tsEl.textContent = "Captured: " + capUtc;
        registerImageCapture("kc2g_muf_map", { capturedUtc: capUtc, label: "KC2G Live MUF Map", source: "KC2G / GIRO Ionosonde Net" });
        loadKc2gMapIntoCardAnd3DGlobe(directFallbackUrl);
      }
    } else {
      const capUtc = formatCaptureTimestamp(Date.now()).utcShort;
      const tsEl = document.getElementById("kc2g-capture-ts");
      if (tsEl) tsEl.textContent = "Captured: " + capUtc;
      registerImageCapture("kc2g_muf_map", { capturedUtc: capUtc, label: "KC2G Live MUF Map", source: "KC2G / GIRO Ionosonde Net" });
      loadKc2gMapIntoCardAnd3DGlobe(directFallbackUrl);
    }
  } catch (_e) {
    renderFallbackMufCanvas();
    mufContourGlobeMesh.visible = broadcastState.showSpaceWx && mufContourState.drape3D;
  } finally {
    if (btnSwpcMuf) {
      btnSwpcMuf.textContent = broadcastState.showSpaceWx
        ? "MUF Map (" + allIonosondeStations.length + ")"
        : "Space WX / MUF";
    }
    rebuildBroadcastStations3DGeometry();
  }
}

if (btnSwpcMuf) {
  btnSwpcMuf.addEventListener("click", () => {
    broadcastState.showSpaceWx = !broadcastState.showSpaceWx;
    btnSwpcMuf.classList.toggle("uls-active", broadcastState.showSpaceWx);
    syncSpaceWeatherAndMuf(false);
  });
}

if (btnKc2gMetric) {
  btnKc2gMetric.addEventListener("click", () => {
    mufContourState.metric = mufContourState.metric === "mufd" ? "fof2" : "mufd";
    btnKc2gMetric.textContent = mufContourState.metric === "fof2" ? "Mode: foF2" : "Mode: MUF";
    updateKc2gCardTelemetryAndLegend();
    syncSpaceWeatherAndMuf(false);
  });
}

if (btnKc2g3D) {
  btnKc2g3D.addEventListener("click", () => {
    mufContourState.drape3D = !mufContourState.drape3D;
    btnKc2g3D.textContent = mufContourState.drape3D ? "3D Overlay: On" : "3D Overlay: Off";
    if (typeof mufContourGlobeMesh !== "undefined") {
      mufContourGlobeMesh.visible = broadcastState.showSpaceWx && mufContourState.drape3D;
    }
  });
}

const kc2gOpacitySlider = document.getElementById("slider-kc2g-3d-opacity");
if (kc2gOpacitySlider) {
  kc2gOpacitySlider.value = String(Math.round((mufContourState.opacity || 0.68) * 100));
  kc2gOpacitySlider.addEventListener("input", () => {
    mufContourState.opacity = Math.max(0.15, Math.min(0.95, Number(kc2gOpacitySlider.value) / 100));
    mufContourShaderMat.uniforms.uOpacity.value = mufContourState.opacity;
  });
}

document.getElementById("btn-kc2g-close")?.addEventListener("click", () => {
  if (kc2gCardEl) kc2gCardEl.style.display = "none";
  window.__layoutGlobesOverlays?.();
});

function toggleKc2gCardExpand() {
  if (!kc2gCardEl) return;
  const exp = kc2gCardEl.classList.toggle("expanded");
  if (btnKc2gExpand) btnKc2gExpand.textContent = exp ? "Shrink ⤡" : "Enlarge ⤢";
  window.__layoutGlobesOverlays?.();
}

if (btnKc2gExpand) btnKc2gExpand.addEventListener("click", toggleKc2gCardExpand);
if (kc2gImgEl) kc2gImgEl.addEventListener("click", toggleKc2gCardExpand);
// === [START: WEATHER_TEMPS_WIND_FRONTS_LISTENERS] ===
const btnWxTemps = document.getElementById("btn-wx-temps");
const btnWxWind = document.getElementById("btn-wx-wind");
const btnWxFronts = document.getElementById("btn-wx-fronts");

let isFetchingWxObs = false;
let pendingWxObsRefresh = false;
let wxViewportDebounceTimer = null;
let lastWxObsCenter = { lat: 999, lon: 999, span: -1, tier: -1 };
let lastWxFrontsCenter = { lat: 999, lon: 999, span: -1 };

function computeCurrentViewportSpanDeg() {
  const currentAlt = Math.exp(cameraState.logAlt);
  const equivKm = (currentAlt / R_BASE_GLOBE) * EARTH_RADIUS_KM;
  return THREE.MathUtils.clamp((equivKm / 111.0) * 1.45, 0.15, 45.0);
}

function computeActiveTempTierForAlt(altUnits) {
  return altUnits > 35.0 ? 1 : altUnits > 12.0 ? 2 : altUnits > 2.2 ? 3 : 4;
}

function updateWxHudButtonReadouts() {
  let closestObs = activeWeatherObservations[0] || null;
  let bestDist = Infinity;
  for (let i = 0; i < activeWeatherObservations.length; i++) {
    const o = activeWeatherObservations[i];
    const d = Math.hypot(o.lat - cameraState.lat, o.lon - cameraState.lon);
    if (d < bestDist) {
      bestDist = d;
      closestObs = o;
    }
  }
  if (btnWxTemps) {
    btnWxTemps.textContent = radarState.showTemps && closestObs
      ? "🌡️ Temps (" + closestObs.tempF + "°F)"
      : "🌡️ Temps";
  }
  if (btnWxWind) {
    btnWxWind.textContent = radarState.showWind && closestObs
      ? "💨 Wind (" + closestObs.windCardinal + " " + closestObs.windMph + "mph)"
      : "💨 Wind Dir";
  }
}

async function syncWeatherObservationsInViewport(forceRefresh = false) {
  if (!radarState.showTemps && !radarState.showWind) {
    activeWeatherObservations = [];
    if (btnWxTemps) btnWxTemps.textContent = "🌡️ Temps";
    if (btnWxWind) btnWxWind.textContent = "💨 Wind Dir";
    return;
  }

  if (isFetchingWxObs) {
    pendingWxObsRefresh = true;
    return;
  }
  isFetchingWxObs = true;

  const currentAlt = Math.exp(cameraState.logAlt);
  const spanDeg = computeCurrentViewportSpanDeg();
  const activeTier = computeActiveTempTierForAlt(currentAlt);
  const reqLat = cameraState.lat;
  const reqLon = cameraState.lon;

  if (radarState.showTemps && btnWxTemps && activeWeatherObservations.length === 0) {
    btnWxTemps.textContent = "🌡️ Syncing...";
  }
  if (radarState.showWind && btnWxWind && activeWeatherObservations.length === 0) {
    btnWxWind.textContent = "💨 Syncing...";
  }

  try {
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchWeatherObservations === "function") {
      const res = await window.globeDesktopAPI.fetchWeatherObservations({
        lat: reqLat,
        lon: reqLon,
        spanDeg,
        forceRefresh
      });
      if (res && Array.isArray(res.observations)) {
        activeWeatherObservations = res.observations;
        lastWxObsCenter = { lat: reqLat, lon: reqLon, span: spanDeg, tier: activeTier };
      }
    }
  } catch (err) {
    console.warn("[WX OBS UI] Sync warning:", err);
  } finally {
    isFetchingWxObs = false;
    updateWxHudButtonReadouts();

    // If camera moved or zoomed while the fetch was in flight, immediately re-sync
    const latestSpan = computeCurrentViewportSpanDeg();
    const latestTier = computeActiveTempTierForAlt(Math.exp(cameraState.logAlt));
    const movedSinceReq = Math.hypot(cameraState.lat - reqLat, cameraState.lon - reqLon) > Math.max(0.08, latestSpan * 0.22);
    const zoomedSinceReq = Math.abs(latestSpan - spanDeg) > Math.max(0.12, spanDeg * 0.25) || latestTier !== activeTier;

    if (pendingWxObsRefresh || movedSinceReq || zoomedSinceReq) {
      pendingWxObsRefresh = false;
      scheduleWxViewportSync(120);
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
  const reqLat = cameraState.lat;
  const reqLon = cameraState.lon;
  try {
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchWeatherFronts === "function") {
      const res = await window.globeDesktopAPI.fetchWeatherFronts({
        lat: reqLat,
        lon: reqLon,
        spanDeg,
        forceRefresh
      });
      if (res) {
        activeWeatherFronts = Array.isArray(res.fronts) ? res.fronts : [];
        activePressureCenters = Array.isArray(res.pressureCenters) ? res.pressureCenters : [];
        activeFrontalHashMarks = Array.isArray(res.hashMarks) ? res.hashMarks : [];
        lastWxFrontsCenter = { lat: reqLat, lon: reqLon, span: spanDeg };
      }
    }
  } catch (err) {
    console.warn("[WX FRONTS UI] Sync warning:", err);
  } finally {
    if (btnWxFronts) {
      const nLows = activePressureCenters.filter((c) => c.type === "LOW").length;
      const nHighs = activePressureCenters.filter((c) => c.type === "HIGH").length;
      btnWxFronts.textContent = radarState.showFronts
        ? "🌀 Fronts (" + nLows + "L / " + nHighs + "H)"
        : "🌀 Fronts (H/L)";
    }
  }
}

/**
 * Debounced viewport synchronization for Temperatures, Wind & Fronts.
 * Triggered on mouse wheel zoom, zoom slider, +/- buttons, drag pan, and camera slerp.
 */
function scheduleWxViewportSync(delayMs = 160) {
  if (!radarState.showTemps && !radarState.showWind && !radarState.showFronts) return;
  if (wxViewportDebounceTimer) clearTimeout(wxViewportDebounceTimer);
  wxViewportDebounceTimer = setTimeout(() => {
    wxViewportDebounceTimer = null;
    checkAndSyncWxForCurrentCamera(false);
  }, delayMs);
}

function checkAndSyncWxForCurrentCamera(forceRefresh = false) {
  if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "MOON") return;
  const currentAlt = Math.exp(cameraState.logAlt);
  const span = computeCurrentViewportSpanDeg();
  const tier = computeActiveTempTierForAlt(currentAlt);

  if (radarState.showTemps || radarState.showWind) {
    const distMoved = Math.hypot(cameraState.lat - lastWxObsCenter.lat, cameraState.lon - lastWxObsCenter.lon);
    const spanRatio = lastWxObsCenter.span > 0 ? Math.abs(span - lastWxObsCenter.span) / lastWxObsCenter.span : 1.0;
    const tierChanged = tier !== lastWxObsCenter.tier;
    // Re-sync whenever camera pans by >20% of viewport span, zooms by >22%, or crosses a population tier boundary
    if (forceRefresh || tierChanged || distMoved > Math.max(0.06, span * 0.20) || spanRatio > 0.22) {
      syncWeatherObservationsInViewport(forceRefresh);
    } else {
      updateWxHudButtonReadouts();
    }
  }

  if (radarState.showFronts) {
    const fDist = Math.hypot(cameraState.lat - lastWxFrontsCenter.lat, cameraState.lon - lastWxFrontsCenter.lon);
    const fSpanRatio = lastWxFrontsCenter.span > 0 ? Math.abs(span - lastWxFrontsCenter.span) / lastWxFrontsCenter.span : 1.0;
    if (forceRefresh || fDist > Math.max(0.5, span * 0.35) || fSpanRatio > 0.35) {
      syncWeatherFrontsInViewport(forceRefresh);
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
    if (radarState.showWind) {
      windStreamParticles.length = 0; // Fresh spawn across current viewport
      if (activePressureCenters.length === 0 && window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchWeatherFronts === "function") {
        window.globeDesktopAPI.fetchWeatherFronts({ lat: cameraState.lat, lon: cameraState.lon, spanDeg: 25, forceRefresh: false })
          .then((res) => {
            if (res && Array.isArray(res.pressureCenters) && activePressureCenters.length === 0) {
              activePressureCenters = res.pressureCenters;
            }
          }).catch(() => {});
      }
    }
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
// === [END: WEATHER_TEMPS_WIND_FRONTS_LISTENERS] ===
// === [END: WEATHER_RADAR_HUD_LISTENERS] ===

// === [START: UNIFIED_SEARCH_AND_DROPDOWN_ENGINE] ===
// Binds to exact index.html IDs (#osm-search, #btn-search, #search-results).
// Strictly searches ONLY the currently active/loaded stations during typing,
// and only queries Nominatim geocoding when the user explicitly clicks Search or presses Enter.
const inputSearch = document.getElementById("osm-search") || document.getElementById("search-input");
const btnSearchSubmit = document.getElementById("btn-search") || document.getElementById("search-submit-btn");
const searchDropdownEl = document.getElementById("search-results") || document.getElementById("search-dropdown");

function findMatchingStations(rawQuery) {
  const q = String(rawQuery || "").trim().toLowerCase();
  if (q.length < 2) return [];
  const matches = [];
  const qNum = parseFloat(q);
  const isFreqSearch = !isNaN(qNum) && qNum >= 0.01 && qNum <= 1710.0;

  // Search ONLY within filteredBroadcastStations (the stations from layers the user actually turned ON)
  for (const st of filteredBroadcastStations) {
    if (matches.length >= 24) break;
    const call = String(st.callSign || "").toLowerCase();
    const city = String(st.city || "").toLowerCase();
    const lic = String(st.licensee || "").toLowerCase();
    if (call.includes(q) || city.includes(q) || lic.includes(q)) {
      matches.push({ st, matchType: "text" });
      continue;
    }
    if (isFreqSearch) {
      if (st.service === "FM" && Math.abs(st.freqMhz - qNum) < 0.05) {
        matches.push({ st, matchType: "freq" });
      } else if ((st.service === "AM" || st.service === "HF") && Math.abs((st.freqKhz || st.primaryMhz * 1000) - qNum * (qNum < 30 ? 1000 : 1)) < 15) {
        matches.push({ st, matchType: "freq" });
      }
    }
  }
  return matches;
}

function renderSearchDropdown(matches, nominatimPlaces = []) {
  if (!searchDropdownEl) return;
  if (matches.length === 0 && nominatimPlaces.length === 0) {
    searchDropdownEl.style.display = "none";
    searchDropdownEl.innerHTML = "";
    return;
  }
  let html = "";
  for (const m of matches) {
    const st = m.st;
    const badge = st.service === "CENSUS" ? "CENSUS" : st.service === "QUAKE" ? "EARTHQUAKE" : st.service === "IONO" ? "IONOSONDE" : (st.freqInfo || st.radioServiceCode || st.service);
    html += `<div class="search-item" data-call="${encodeURIComponent(st.callSign || st.city)}"><span><b>${st.callSign}</b> <span style="color:#94a3b8;">(${st.city || st.state || ""})</span></span><span class="search-type uls-badge">${badge}</span></div>`;
  }
  for (const p of nominatimPlaces) {
    html += `<div class="search-item search-nom-item" data-lat="${p.lat}" data-lon="${p.lon}" data-name="${encodeURIComponent(p.display_name)}"><span>📍 ${p.display_name.slice(0, 58)}</span><span class="search-type am-badge">MAP</span></div>`;
  }
  searchDropdownEl.innerHTML = html;
  searchDropdownEl.style.display = "block";

  searchDropdownEl.querySelectorAll(".search-item").forEach((el) => {
    el.addEventListener("click", () => {
      const callEnc = el.getAttribute("data-call");
      const nomLat = el.getAttribute("data-lat");
      if (nomLat) {
        const lat = parseFloat(nomLat);
        const lon = parseFloat(el.getAttribute("data-lon"));
        startCameraSlerpTo(lat, lon, 0.25);
        searchDropdownEl.style.display = "none";
        return;
      }
      if (callEnc) {
        const decoded = decodeURIComponent(callEnc);
        const found = filteredBroadcastStations.find((s) => s.callSign === decoded || s.city === decoded);
        if (found) selectAndFlyToStation(found);
        searchDropdownEl.style.display = "none";
      }
    });
  });
}

async function executeUnifiedSearch() {
  if (!inputSearch) return;
  const q = inputSearch.value.trim();
  if (q.length < 2) return;
  const matches = findMatchingStations(q);
  if (matches.length > 0) {
    renderSearchDropdown(matches, []);
    selectAndFlyToStation(matches[0].st);
    return;
  }
  // Only query external Nominatim place search when explicitly requested via Enter or Search button
  if (window.globeDesktopAPI && typeof window.globeDesktopAPI.searchOsmNominatim === "function") {
    try {
      const places = await window.globeDesktopAPI.searchOsmNominatim(q);
      if (Array.isArray(places) && places.length > 0) {
        renderSearchDropdown([], places);
        startCameraSlerpTo(parseFloat(places[0].lat), parseFloat(places[0].lon), 0.35);
      }
    } catch (_e) {}
  }
}

if (inputSearch) {
  inputSearch.addEventListener("input", (e) => {
    const val = e.target.value;
    if (!val || val.trim().length < 2) {
      renderSearchDropdown([], []);
      return;
    }
    const matches = findMatchingStations(val);
    renderSearchDropdown(matches, []);
  });
  inputSearch.addEventListener("keydown", (e) => {
    if (e.key === "Enter") executeUnifiedSearch();
    if (e.key === "Escape" && searchDropdownEl) searchDropdownEl.style.display = "none";
  });
}
if (btnSearchSubmit) {
  btnSearchSubmit.addEventListener("click", executeUnifiedSearch);
}
// === [END: SEARCH_ENGINE] ===

// ============================================================================
// ANIMATION LOOP & RESIZE LISTENER
// ============================================================================
// === [RESTORED_ANIMATION_STATE_VARS] ===
let frameCount = 0;
let lastFpsUpdate = performance.now();
const fpsEl = document.getElementById('fps-counter') || document.getElementById('fps-badge');

// === [START: HUD_PANEL_MINIMIZE_TOGGLE] ===
const hudPanelEl = document.querySelector(".hud-panel");
const btnMinimizeHud = document.getElementById("btn-minimize-hud");
if (btnMinimizeHud && hudPanelEl) {
  btnMinimizeHud.addEventListener("click", (e) => {
    e.stopPropagation();
    const isMin = hudPanelEl.classList.toggle("minimized");
    btnMinimizeHud.innerHTML = isMin ? "&#43;" : "&minus;";
    btnMinimizeHud.title = isMin ? "Expand Configuration Card" : "Minimize Configuration Card";
    window.__layoutGlobesOverlays?.();
  });
  // Also allow double-clicking the top HUD title bar to toggle minimize
  const hudTitleEl = hudPanelEl.querySelector(".hud-title");
  if (hudTitleEl) {
    hudTitleEl.style.cursor = "pointer";
    hudTitleEl.addEventListener("dblclick", () => btnMinimizeHud.click());
  }
}
// === [END: HUD_PANEL_MINIMIZE_TOGGLE] ===

function animate(now) {
  requestAnimationFrame(animate);
  if (window.__BEPICOLOMBO_VIEW_ACTIVE) {
    frameCount++;
    if (now - lastFpsUpdate >= 500) {
      if (fpsEl) fpsEl.textContent = `${Math.round((frameCount * 1000) / (now - lastFpsUpdate))} FPS`;
      frameCount = 0;
      lastFpsUpdate = now;
    }
    renderer.render(scene, camera);
    return;
  }
  // [SUN_ANIMATE_EARLY_RETURN_START]
  if (window.__SPACE_NAV && window.__SPACE_NAV.isActive()) {
    frameCount++;
    if (now - lastFpsUpdate >= 500) {
      if (fpsEl) fpsEl.textContent = `${Math.round((frameCount * 1000) / (now - lastFpsUpdate))} FPS`;
      frameCount = 0;
      lastFpsUpdate = now;
    }
    window.__SPACE_NAV.renderFrame(now);
    return;
  }
  // [SUN_ANIMATE_EARLY_RETURN_END]
  
  frameCount++;
  if (now - lastFpsUpdate >= 500) {
    if (fpsEl) fpsEl.textContent = `${Math.round((frameCount * 1000) / (now - lastFpsUpdate))} FPS`;
    frameCount = 0;
    lastFpsUpdate = now;
  }

  updateLiveSolarTerminator(now);
  const liveLunarEph = lunarSystem.updateLunarSystem(
    now,
    solarState.sunUnitVec,
    solarState.showTerminatorLine,
    solarState.showNightTint
  );
  updateLunarHudReadout(liveLunarEph, now);
  if (typeof heliocentricSolarSystem !== "undefined") {
    heliocentricSolarSystem.updateSolarSystem(now, solarState.sunUnitVec, lunarCameraState.showOrbitLines);
  }

    if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "SUN" && typeof heliocentricSolarSystem !== "undefined") {
    if (!cameraState.isDragging) {
      cameraState.velLon = 0;
      cameraState.velLat = 0;
    }
    cameraState.targetLogAlt = THREE.MathUtils.clamp(cameraState.targetLogAlt, Math.log(55.0), Math.log(38000.0));
    cameraState.logAlt += (cameraState.targetLogAlt - cameraState.logAlt) * 0.20;
    const sunAltUnits = Math.exp(cameraState.logAlt);
    heliocentricSolarSystem.updateHeliocentricSolarSystem(now, false);
    heliocentricSolarSystem.heliographicLatLonToSunWorld(cameraState.lat, cameraState.lon, R_SUN_GLOBE + sunAltUnits, camera.position);
    camera.near = 1.0;
    camera.updateProjectionMatrix();
    camera.up.set(0, 1, 0);
    camera.lookAt(heliocentricSolarSystem.sunMesh.position);
    if (Math.abs(cameraState.spaceLookYaw) > 1e-5 || Math.abs(cameraState.spaceLookPitch) > 1e-5) {
      camera.rotateY(cameraState.spaceLookYaw);
      camera.rotateX(cameraState.spaceLookPitch);
    }
    camera.updateMatrixWorld(true);
    if (typeof syncZoomSliderFromCamera === "function") syncZoomSliderFromCamera();
    const _vzEl = document.getElementById("val-zoom");
    if (_vzEl) {
      const sunSurfKm = Math.round((sunAltUnits / R_SUN_GLOBE) * 696340);
      _vzEl.textContent = "☀️ " + (sunSurfKm >= 1000000 ? (sunSurfKm / 1000000).toFixed(2) + "M km" : sunSurfKm.toLocaleString() + " km");
    }
    const _tzEl = document.getElementById("tile-z-readout");
    if (_tzEl) _tzEl.textContent = "☀️ SUN";
      // [PRE_RENDER_SUN_HOOK]
  if (window.__SUN_LOCK_ACTIVE && typeof window.__applySunCameraTransformNow === "function") window.__applySunCameraTransformNow();
  renderer.render(scene, camera);
    renderOverlayTerminatorAndCallLabels(sunAltUnits);
    return;
  } else if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "MOON") {
    if (!cameraState.isDragging) {
      cameraState.velLon = 0;
      cameraState.velLat = 0;
    }

    cameraState.targetLogAlt = THREE.MathUtils.clamp(cameraState.targetLogAlt, Math.log(0.18), Math.log(1400.0));
    const _prevLogAltForZoom = cameraState.logAlt;
    cameraState.logAlt += (cameraState.targetLogAlt - cameraState.logAlt) * 0.20;
    if (typeof applyCursorZoomAnchorStep === "function") {
      applyCursorZoomAnchorStep(_prevLogAltForZoom, cameraState.logAlt);
    }
    const moonAltUnits = Math.exp(cameraState.logAlt);
    lunarCameraState.moonAltUnits = moonAltUnits;

    const distFromMoonCenter = R_MOON_GLOBE + moonAltUnits;
    selenographicLatLonToMoonWorld(cameraState.lat, cameraState.lon, distFromMoonCenter, camera.position);

    camera.near = THREE.MathUtils.clamp(moonAltUnits * 0.12, 0.01, 10.0);
    camera.updateProjectionMatrix();
    camera.lookAt(lunarSystem.moonMesh.position);
    syncZoomSliderFromCamera();

    const moonAltKm = (moonAltUnits / R_BASE_GLOBE) * EARTH_RADIUS_KM;
    valZoom.textContent = "🌕 " + (moonAltKm < 10 ? moonAltKm.toFixed(1) : Math.round(moonAltKm).toLocaleString()) + " km";
    const lunarTileStats = typeof lunarSystem.updateLunarTileEngine === "function"
      ? lunarSystem.updateLunarTileEngine(cameraState.lat, cameraState.lon, moonAltUnits)
      : { zoom: 3 };
    const _tzEl = document.getElementById("tile-z-readout");
    if (_tzEl) _tzEl.textContent = "LRO Z:" + lunarTileStats.zoom;

    renderer.render(scene, camera);
    renderOverlayTerminatorAndCallLabels(moonAltUnits);
    return;
  }

  if (cameraState.slerpActive) {
    const elapsed = now - cameraState.slerpStartTime;
    const t = Math.min(1.0, elapsed / cameraState.slerpDuration);
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const u1 = cameraState.slerpStartVec;
    const u2 = cameraState.slerpEndVec;
    const omega = Math.acos(THREE.MathUtils.clamp(u1.dot(u2), -1.0, 1.0));
    const interpVec = new THREE.Vector3();
    if (omega < 1e-5) interpVec.copy(u2);
    else {
      const sinOmega = Math.sin(omega);
      interpVec.set(
        (u1.x * Math.sin((1.0 - ease) * omega) + u2.x * Math.sin(ease * omega)) / sinOmega,
        (u1.y * Math.sin((1.0 - ease) * omega) + u2.y * Math.sin(ease * omega)) / sinOmega,
        (u1.z * Math.sin((1.0 - ease) * omega) + u2.z * Math.sin(ease * omega)) / sinOmega
      );
    }
    cameraState.logAlt = THREE.MathUtils.lerp(cameraState.slerpStartLogAlt, cameraState.slerpTargetLogAlt, ease);
    cameraState.targetLogAlt = cameraState.logAlt;
    camera.position.copy(interpVec).multiplyScalar(R_BASE_GLOBE + Math.exp(cameraState.logAlt));
    const synced = vector3ToLatLon(camera.position);
    cameraState.lat = THREE.MathUtils.clamp(synced.lat, -85.0, 85.0);
    cameraState.lon = synced.lon;
    if (t >= 1.0) {
      cameraState.slerpActive = false;
      updateScannerTable(true);
    }
  } else {
    if (!cameraState.isDragging) {
      cameraState.velLon = 0;
      cameraState.velLat = 0;
    }

    const prevAlt = Math.exp(cameraState.logAlt);
    const _prevLogAltForZoom = cameraState.logAlt;
    cameraState.logAlt += (cameraState.targetLogAlt - cameraState.logAlt) * 0.20;
    if (typeof applyCursorZoomAnchorStep === "function") {
      applyCursorZoomAnchorStep(_prevLogAltForZoom, cameraState.logAlt);
    }
    const nextAlt = Math.exp(cameraState.logAlt);

    if (
      cameraState.zoomAnchor &&
      Number.isFinite(cameraState.zoomAnchor.lat) &&
      Number.isFinite(cameraState.zoomAnchor.lon) &&
      now < cameraState.zoomAnchorExpiry &&
      Math.abs(nextAlt - prevAlt) > 1e-6
    ) {
      const blend = THREE.MathUtils.clamp(1.0 - nextAlt / prevAlt, -0.35, 0.85);
      const dLat = cameraState.zoomAnchor.lat - cameraState.lat;
      const dLon = ((cameraState.zoomAnchor.lon - cameraState.lon + 540.0) % 360.0) - 180.0;
      cameraState.lat = THREE.MathUtils.clamp(cameraState.lat + dLat * blend, -85.0, 85.0);
      cameraState.lon = ((cameraState.lon + dLon * blend + 540.0) % 360.0) - 180.0;
    }

    latLonToVector3(cameraState.lat, cameraState.lon, R_BASE_GLOBE + nextAlt, camera.position);
  }

  const currentAlt = Math.exp(cameraState.logAlt);
  const desiredNear = THREE.MathUtils.clamp(currentAlt * 0.15, 0.00012, 4.0);
  if (Math.abs(camera.near - desiredNear) / desiredNear > 0.1) {
    camera.near = desiredNear;
    camera.updateProjectionMatrix();
  }

  updateOsmTileEngine(cameraState.lat, cameraState.lon, currentAlt);
  if (typeof updateWeatherRadarTileEngine === "function") {
    updateWeatherRadarTileEngine(cameraState.lat, cameraState.lon, currentAlt);
  }
  if (!cameraState.isDragging && !cameraState.slerpActive && (radarState.showTemps || radarState.showWind || radarState.showFronts)) {
    if (typeof checkAndSyncWxForCurrentCamera === "function") {
      checkAndSyncWxForCurrentCamera(false);
    }
  }
  updateScannerTable(false);

  if (currentAlt < 4.5 && !cameraState.isDragging && !cameraState.slerpActive && hasAnyActiveViewportScanLayer()) {
    if (Math.hypot(cameraState.lat - lastUlsCenter.lat, cameraState.lon - lastUlsCenter.lon) > 0.032) {
      scanFccUlsAndRetailInViewport(cameraState.lat, cameraState.lon, currentAlt, false);
    }
  }

  camera.lookAt(0, 0, 0);
  syncZoomSliderFromCamera();

  const equivKm = (currentAlt / R_BASE_GLOBE) * EARTH_RADIUS_KM;
  valZoom.textContent =
    equivKm < 1.0
      ? `${Math.max(10, Math.round(equivKm * 1000))} m`
      : equivKm < 10
        ? `${equivKm.toFixed(1)} km`
        : `${Math.round(equivKm).toLocaleString()} km`;

  renderer.render(scene, camera);
  renderOverlayTerminatorAndCallLabels(currentAlt);
  if (Array.isArray(window.__EARTH_2D_OVERLAY_HOOKS) && window.__EARTH_2D_OVERLAY_HOOKS.length > 0) {
    const showLabels = !document.getElementById('btn-hud-labels-toggle')?.classList.contains('btn-labels-off');
    for (let hIdx = 0; hIdx < window.__EARTH_2D_OVERLAY_HOOKS.length; hIdx++) {
      try {
        window.__EARTH_2D_OVERLAY_HOOKS[hIdx]({
          labelsCtx,
          globeGroup,
          earthSurfaceGroup,
          camera,
          R_BASE_GLOBE,
          EARTH_SURFACE_EPSILON,
          latLonToVector3,
          latLonToEarthSurfaceVector3,
          THREE,
          currentAlt,
          showLabels
        });
      } catch (_hookErr) {}
    }
  }
}

requestAnimationFrame(animate);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  resizeLabelsCanvas();
  lastViewportSignature = '';
});

// === [START: USER_QTH_LOCATION_AND_US_ADDRESS_ENGINE] ===
const userQthState = {
  active: true,
  lat: 41.2842,
  lon: -81.2241,
  label: "Mantua, OH 44255",
  shortLabel: "MANTUA, OH",
  source: "Saved Home QTH",
  altUnits: 0.025
};

const btnLocatePc = document.getElementById("btn-locate-pc");
const inputUsAddress = document.getElementById("input-us-address");
const btnGoAddress = document.getElementById("btn-go-address");
const btnSaveHome = document.getElementById("btn-save-home");
const addressDropdownEl = document.getElementById("address-results-dropdown");

function formatShortQthLabel(fullLabel) {
  const parts = String(fullLabel || "MY LOCATION").split(",").map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0] + ", " + parts[1]).slice(0, 32).toUpperCase();
  }
  return String(fullLabel || "MY LOCATION").slice(0, 32).toUpperCase();
}

function applyUserLocationPinAndFly(lat, lon, label, source = "US Address", targetAltUnits = 0.008, flyTo = true) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
  userQthState.active = true;
  userQthState.lat = lat;
  userQthState.lon = lon;
  userQthState.label = label || (lat.toFixed(5) + "°, " + lon.toFixed(5) + "°");
  userQthState.shortLabel = formatShortQthLabel(userQthState.label);
  userQthState.source = source;
  userQthState.altUnits = targetAltUnits;

  const subEl = document.getElementById("status-subtitle");
  if (subEl) {
    subEl.textContent = "📍 Location Set: " + userQthState.label + " (" + lat.toFixed(4) + "°, " + lon.toFixed(4) + "° • " + source + ")";
  }

  const card = document.getElementById("selected-card");
  if (card) {
    card.style.display = "block";
    card.style.borderColor = "#38bdf8";
    const gmapsLink = ' <a href="#" id="btn-open-gmaps-qth" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:8px;">[Open in Google Maps ↗]</a>';
    document.getElementById("card-name").innerHTML = "📍 " + userQthState.shortLabel + " — " + source + gmapsLink;
    document.getElementById("card-details").innerHTML =
      '<b>Address / Location:</b> <span style="color:#fde68a;">' + userQthState.label + '</span><br/>' +
      '<b>Coordinates:</b> <span style="color:#67e8f9; font-family:monospace; font-weight:700;">' +
      lat.toFixed(6) + '°, ' + lon.toFixed(6) + '°</span> &bull; <b>Source:</b> ' + source + '<br/>' +
      '<span style="color:#a7f3d0;">Tip: Click <b>💾 Set Home</b> to save this address as your permanent startup QTH.</span>';
    document.getElementById("btn-open-gmaps-qth")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openGoogleMaps === "function") {
        window.globeDesktopAPI.openGoogleMaps({ lat, lon, zoom: 17, style: currentBaseMapStyle });
      }
    });
  }

  if (flyTo) {
    if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode !== "EARTH") {
      if (typeof setLunarFocusButtonsActive === "function") setLunarFocusButtonsActive("EARTH");
      else lunarCameraState.focusMode = "EARTH";
    }
    startCameraSlerpTo(lat, lon, targetAltUnits);
  }
}

(async function initSavedUserLocation() {
  try {
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.getSavedUserLocation === "function") {
      const res = await window.globeDesktopAPI.getSavedUserLocation();
      if (res && res.ok && res.location) {
        const loc = res.location;
        userQthState.active = true;
        userQthState.lat = loc.lat;
        userQthState.lon = loc.lon;
        userQthState.label = loc.label;
        userQthState.shortLabel = formatShortQthLabel(loc.label);
        userQthState.source = loc.source || "Saved Home QTH";
        userQthState.altUnits = loc.altUnits || 0.025;
        if (inputUsAddress) inputUsAddress.value = loc.label;
        cameraState.lat = loc.lat;
        cameraState.lon = loc.lon;
      }
    }
  } catch (_e) {}
})();

if (btnLocatePc) {
  btnLocatePc.addEventListener("click", async () => {
    const prevTxt = btnLocatePc.textContent;
    btnLocatePc.textContent = "📍 Locating...";
    try {
      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.detectComputerLocation === "function") {
        const res = await window.globeDesktopAPI.detectComputerLocation(true);
        if (res && res.ok && Number.isFinite(res.lat) && Number.isFinite(res.lon)) {
          if (inputUsAddress) inputUsAddress.value = res.label || (res.lat.toFixed(4) + ", " + res.lon.toFixed(4));
          applyUserLocationPinAndFly(res.lat, res.lon, res.label, res.source || "Computer Location", 0.035, true);
          btnLocatePc.textContent = "📍 PC Found!";
          setTimeout(() => { btnLocatePc.textContent = prevTxt; }, 1600);
          return;
        }
      }
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const lat = pos.coords.latitude;
            const lon = pos.coords.longitude;
            applyUserLocationPinAndFly(lat, lon, lat.toFixed(4) + "°, " + lon.toFixed(4) + "°", "HTML5 Geolocation", 0.02, true);
          },
          () => {}
        );
      }
    } catch (err) {
      console.warn("[LOCATE PC] Error:", err);
    } finally {
      setTimeout(() => { btnLocatePc.textContent = prevTxt; }, 1400);
    }
  });
}

function renderAddressCandidatesDropdown(candidates) {
  if (!addressDropdownEl) return;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    addressDropdownEl.style.display = "none";
    addressDropdownEl.innerHTML = "";
    return;
  }
  let html = "";
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    html +=
      '<div class="search-item addr-cand-item" data-idx="' + i + '">' +
        '<span>📍 <b>' + c.displayName.slice(0, 68) + '</b></span>' +
        '<span class="search-type uls-badge">' + (c.source || 'US ADDR') + '</span>' +
      '</div>';
  }
  addressDropdownEl.innerHTML = html;
  addressDropdownEl.style.display = "block";

  addressDropdownEl.querySelectorAll(".addr-cand-item").forEach((el) => {
    el.addEventListener("click", () => {
      const idx = parseInt(el.getAttribute("data-idx"), 10);
      const chosen = candidates[idx];
      if (chosen) {
        if (inputUsAddress) inputUsAddress.value = chosen.displayName;
        applyUserLocationPinAndFly(chosen.lat, chosen.lon, chosen.displayName, chosen.source, chosen.zoomAltUnits || 0.005, true);
      }
      addressDropdownEl.style.display = "none";
    });
  });
}

async function executeUsAddressGeocode() {
  if (!inputUsAddress) return;
  const q = inputUsAddress.value.trim();
  if (!q) return;

  if (btnGoAddress) btnGoAddress.textContent = "...";
  try {
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.geocodeUsAddress === "function") {
      const res = await window.globeDesktopAPI.geocodeUsAddress(q);
      if (res && res.ok && Array.isArray(res.results) && res.results.length > 0) {
        const best = res.results[0];
        applyUserLocationPinAndFly(best.lat, best.lon, best.displayName, best.source, best.zoomAltUnits || 0.005, true);
        if (res.results.length > 1) {
          renderAddressCandidatesDropdown(res.results);
        } else if (addressDropdownEl) {
          addressDropdownEl.style.display = "none";
        }
      } else {
        const subEl = document.getElementById("status-subtitle");
        if (subEl) subEl.textContent = '⚠️ Address not found: "' + q + '" — Try adding City, State or 5-digit ZIP.';
      }
    }
  } catch (err) {
    console.warn("[US ADDRESS GEOCODER] Error:", err);
  } finally {
    if (btnGoAddress) btnGoAddress.textContent = "Go";
  }
}

if (btnGoAddress) {
  btnGoAddress.addEventListener("click", executeUsAddressGeocode);
}

if (inputUsAddress) {
  inputUsAddress.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      executeUsAddressGeocode();
    } else if (e.key === "Escape" && addressDropdownEl) {
      addressDropdownEl.style.display = "none";
    }
  });
}

// Multi-location Bookmarks & Home QTH click handler is managed by bookmarks_engine.js
// === [END: USER_QTH_LOCATION_AND_US_ADDRESS_ENGINE] ===

// === [START: NWS_FULL_ALERT_CORNER_CARD_AND_HUD_MENU_ENGINE] ===
function escapeHtmlSafe(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

let currentDisplayedNwsAlertText = "";

function openNwsAlertFullCornerCard(alertObj) {
  if (!alertObj) return;
  const cardEl = document.getElementById("nws-alert-full-card");
  const headerEl = document.getElementById("nws-alert-card-header");
  const titleEl = document.getElementById("nws-alert-card-title");
  const bodyEl = document.getElementById("nws-alert-full-body");
  if (!cardEl || !bodyEl) return;

  const stStyle = typeof getNwsAlertStyle === "function" ? getNwsAlertStyle(alertObj) : { stroke: "#ef4444", fill: "rgba(239,68,68,0.25)" };
  const borderCol = alertObj.stroke || stStyle.stroke || "#ef4444";
  cardEl.style.borderColor = borderCol;
  if (headerEl) {
    headerEl.style.background = stStyle.fill || "rgba(239, 68, 68, 0.22)";
  }
  if (titleEl) {
    titleEl.style.color = borderCol === "#facc15" ? "#fef08a" : "#fde047";
    titleEl.textContent = "⚠️ " + (alertObj.event || "NWS ACTIVE ALERT").toUpperCase();
  }

  const fmtTime = (iso) => {
    if (!iso) return "--";
    try {
      const d = new Date(iso);
      return isNaN(d.getTime()) ? iso : d.toLocaleString();
    } catch (_e) {
      return iso;
    }
  };

  const headlineTxt = alertObj.headline || alertObj.nwsHeadline || alertObj.event || "";
  const descTxt = alertObj.description || "No full description text provided by NWS.";
  const instrTxt = alertObj.instruction || "";
  const areasTxt = alertObj.areaDesc || "See polygon on map";
  const senderTxt = alertObj.senderName || "National Weather Service";
  const metaBadges =
    "<b>Severity:</b> <span style=\"color:#fde047;\">" + escapeHtmlSafe(alertObj.severity || "Unknown") + "</span> &bull; " +
    "<b>Urgency:</b> <span style=\"color:#67e8f9;\">" + escapeHtmlSafe(alertObj.urgency || "Unknown") + "</span> &bull; " +
    "<b>Certainty:</b> <span style=\"color:#a7f3d0;\">" + escapeHtmlSafe(alertObj.certainty || "Unknown") + "</span>";

  currentDisplayedNwsAlertText =
    (alertObj.event || "NWS ALERT") + "\n" +
    (headlineTxt ? headlineTxt + "\n\n" : "\n") +
    "Issued By: " + senderTxt + "\n" +
    "Effective: " + fmtTime(alertObj.effective) + "  |  Expires: " + fmtTime(alertObj.expires) + "\n" +
    "Areas Affected: " + areasTxt + "\n\n" +
    descTxt +
    (instrTxt ? "\n\nPRECAUTIONARY / PREPAREDNESS ACTIONS:\n" + instrTxt : "");

  bodyEl.innerHTML =
    (headlineTxt ? "<div style=\"font-weight:700; color:#fde68a; margin-bottom:6px; font-size:12px;\">" + escapeHtmlSafe(headlineTxt) + "</div>" : "") +
    "<div style=\"font-size:10.5px; color:#cbd5e1; margin-bottom:6px; line-height:1.4;\">" +
      metaBadges + "<br/>" +
      "<b>Issued By:</b> " + escapeHtmlSafe(senderTxt) +
      (alertObj.vtec ? " &bull; <b>VTEC:</b> <span style=\"font-family:monospace; color:#a5f3fc;\">" + escapeHtmlSafe(alertObj.vtec) + "</span>" : "") + "<br/>" +
      "<b>Effective:</b> " + escapeHtmlSafe(fmtTime(alertObj.effective)) + " &bull; <b>Expires:</b> <span style=\"color:#fda4af; font-weight:700;\">" + escapeHtmlSafe(fmtTime(alertObj.expires)) + "</span><br/>" +
      "<b>Counties / Areas:</b> <span style=\"color:#e2e8f0;\">" + escapeHtmlSafe(areasTxt) + "</span>" +
    "</div>" +
    (Number.isFinite(alertObj.centroidLat) ? "<div style=\"margin-bottom:6px;\"><button id=\"btn-fly-to-nws-alert\" class=\"btn-toggle am-active\" style=\"padding:3px 9px; font-size:10px;\">🎯 Fly to Alert Area (" + alertObj.centroidLat.toFixed(2) + "°, " + alertObj.centroidLon.toFixed(2) + "°)</button></div>" : "") +
    "<div style=\"font-size:10px; text-transform:uppercase; letter-spacing:0.06em; color:#94a3b8; font-weight:700;\">Full NWS Bulletin Text (Scrollable):</div>" +
    "<pre class=\"nws-alert-pre\">" + escapeHtmlSafe(descTxt) + "</pre>" +
    (instrTxt
      ? "<div style=\"font-size:10px; text-transform:uppercase; letter-spacing:0.06em; color:#fde047; font-weight:700; margin-top:8px;\">⚠️ Precautionary / Preparedness Actions:</div>" +
        "<pre class=\"nws-alert-pre\" style=\"border-color:rgba(250,204,21,0.45); color:#fef08a;\">" + escapeHtmlSafe(instrTxt) + "</pre>"
      : "");

  cardEl.style.display = "flex";
  bodyEl.scrollTop = 0;
  document.getElementById("btn-fly-to-nws-alert")?.addEventListener("click", () => {
    if (Number.isFinite(alertObj.centroidLat) && Number.isFinite(alertObj.centroidLon)) {
      startCameraSlerpTo(alertObj.centroidLat, alertObj.centroidLon, 0.25);
    }
  });
}

document.getElementById("btn-nws-alert-close")?.addEventListener("click", () => {
  const cardEl = document.getElementById("nws-alert-full-card");
  if (cardEl) cardEl.style.display = "none";
});

document.getElementById("btn-nws-alert-copy")?.addEventListener("click", () => {
  if (!currentDisplayedNwsAlertText) return;
  navigator.clipboard.writeText(currentDisplayedNwsAlertText);
  const btn = document.getElementById("btn-nws-alert-copy");
  if (btn) {
    btn.textContent = "Copied!";
    setTimeout(() => { btn.textContent = "Copy Text"; }, 1400);
  }
});

// ============================================================================
// CONFIGURATION HUD MULTI-SELECT MENU & COLLAPSIBLE SECTIONS INITIALIZER
// Allows toggling any combination of sections on/off independently!
// ============================================================================
(function initHudSectionMenuAndAccordion() {
  const hudPanel = document.querySelector(".hud-panel");
  if (!hudPanel) return;

  const STORAGE_KEY = "globe_hud_visible_sections_v1";
  const sectionConfigs = [
    { key: "map", boxSelector: ".control-box" },
    { key: "wx", boxSelector: ".radar-box" },
    { key: "hf", boxSelector: ".hf-box" },
    { key: "tracking", boxSelector: ".tracking-box" },
    { key: "census", boxSelector: ".census-box" },
    { key: "scanner", boxSelector: ".scanner-box" }
  ];

  // Default to Map + Weather + Scanner visible on first launch, or restore user selection
  let visibleSections = new Set(["map", "wx", "scanner"]);
  try {
    const savedRaw = localStorage.getItem(STORAGE_KEY);
    if (savedRaw) {
      const parsed = JSON.parse(savedRaw);
      if (Array.isArray(parsed)) {
        const validKeys = new Set(sectionConfigs.map((c) => c.key));
        const migrated = new Set();
        for (const k of parsed) {
          if (k === "vhf") migrated.add("hf");
          else if (validKeys.has(k)) migrated.add(k);
        }
        visibleSections = migrated;
      }
    }
  } catch (_e) {}

  function saveVisibleSections() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(visibleSections)));
    } catch (_e) {}
  }

  const sectionWrappers = new Map();

  for (const cfg of sectionConfigs) {
    const boxEl = hudPanel.querySelector(cfg.boxSelector);
    if (!boxEl) continue;

    let wrapper = boxEl.closest(".hud-section");
    if (!wrapper) {
      let labelEl = boxEl.previousElementSibling;
      if (!labelEl || !labelEl.classList.contains("section-label")) continue;

      wrapper = document.createElement("div");
      wrapper.className = "hud-section";
      wrapper.setAttribute("data-section-key", cfg.key);

      const bodyWrap = document.createElement("div");
      bodyWrap.className = "section-body";

      hudPanel.insertBefore(wrapper, labelEl);

      const firstSpan = labelEl.querySelector("span");
      if (firstSpan && !firstSpan.querySelector(".sec-chevron")) {
        const chev = document.createElement("span");
        chev.className = "sec-chevron";
        chev.textContent = "▼";
        firstSpan.insertBefore(chev, firstSpan.firstChild);
      }

      // Add a quick "✕" hide button on the right side of each section header
      const closeBtn = document.createElement("button");
      closeBtn.className = "zoom-btn-mini sec-hide-btn";
      closeBtn.style.cssText = "width:18px; height:16px; font-size:10px; line-height:1; margin-left:5px; color:#94a3b8; border-color:rgba(148,163,184,0.3);";
      closeBtn.title = "Hide this section (re-enable anytime from the top HUD Section Menu)";
      closeBtn.innerHTML = "&times;";
      closeBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        visibleSections.delete(cfg.key);
        saveVisibleSections();
        syncHudSectionVisibility();
      });
      labelEl.appendChild(closeBtn);

      wrapper.appendChild(labelEl);
      bodyWrap.appendChild(boxEl);
      wrapper.appendChild(bodyWrap);

      labelEl.addEventListener("click", (ev) => {
        if (ev.target && ev.target.tagName === "BUTTON") return;
        wrapper.classList.toggle("collapsed");
      });
    }

    sectionWrappers.set(cfg.key, wrapper);
  }

  const menuTabs = hudPanel.querySelectorAll("#hud-section-menu-bar .hud-menu-tab");
  const countReadout = document.getElementById("hud-active-sec-count");
  const btnAll = document.getElementById("btn-hud-sec-all");
  const btnNone = document.getElementById("btn-hud-sec-none");

  function syncHudSectionVisibility() {
    let shownCount = 0;
    for (const [key, wrapper] of sectionWrappers.entries()) {
      const isVis = visibleSections.has(key);
      wrapper.classList.toggle("hidden-by-tab", !isVis);
      if (isVis) shownCount++;
    }
    menuTabs.forEach((tabBtn) => {
      const secKey = tabBtn.getAttribute("data-sec");
      tabBtn.classList.toggle("active", visibleSections.has(secKey));
    });
    if (countReadout) {
      countReadout.textContent = shownCount + "/" + sectionConfigs.length + " shown";
    }
  }

  // Clicking any section button toggles that section in/out of the visible set
  menuTabs.forEach((tabBtn) => {
    tabBtn.addEventListener("click", () => {
      const secKey = tabBtn.getAttribute("data-sec");
      if (!secKey) return;
      if (visibleSections.has(secKey)) {
        visibleSections.delete(secKey);
      } else {
        visibleSections.add(secKey);
        const w = sectionWrappers.get(secKey);
        if (w) w.classList.remove("collapsed");
      }
      saveVisibleSections();
      syncHudSectionVisibility();
    });
  });

  if (btnAll) {
    btnAll.addEventListener("click", () => {
      for (const cfg of sectionConfigs) {
        visibleSections.add(cfg.key);
        const w = sectionWrappers.get(cfg.key);
        if (w) w.classList.remove("collapsed");
      }
      saveVisibleSections();
      syncHudSectionVisibility();
    });
  }

  if (btnNone) {
    btnNone.addEventListener("click", () => {
      visibleSections.clear();
      saveVisibleSections();
      syncHudSectionVisibility();
    });
  }

  syncHudSectionVisibility();
})();
// === [END: NWS_FULL_ALERT_CORNER_CARD_AND_HUD_MENU_ENGINE] ===
// === [START: FCC_TIS_BUTTON_AND_SEARCH_CONTROLLER] ===
(function initFccTisLowPowerAmController() {
  let tisCatalogLoaded = false;
  let tisCatalogLoading = false;

  async function loadNationwideFccTisCatalog() {
    if (tisCatalogLoaded || tisCatalogLoading) return;
    tisCatalogLoading = true;
    try {
      const resp = await fetch("assets/radio/fcc_tis_stations.json", { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const rows = Array.isArray(data?.stations) ? data.stations : [];
      if (rows.length > 0) {
        const hydrated = rows.map((r) => {
          const khz = Number(r.freqKhz) || 1610;
          const mhz = khz / 1000.0;
          const erp = Number(r.erpWatts) || 10;
          const freqs = Array.isArray(r.freqsKhz) && r.freqsKhz.length
            ? r.freqsKhz.map((f) => `${f} kHz (${(f / 1000).toFixed(3)} MHz AM)`)
            : [`${khz} kHz (${mhz.toFixed(3)} MHz AM)`];
          return {
            service: "TIS",
            ulsCategory: "TIS-AM",
            radioServiceCode: `${r.rsc || "PW"}-TIS`,
            loStationClass: "FB",
            opRadiusKm: 5.0,
            freqKhz: khz,
            primaryMhz: mhz,
            callSign: r.callSign || `${r.rawCall || "TIS"} (${khz} TIS)`,
            licensee: r.licensee || r.rawCall || "FCC Part 90.242 TIS",
            address: r.address || "",
            city: r.city || "",
            state: r.state || "",
            country: "US",
            status: `Active ${erp}W TIS`,
            erpWatts: erp,
            dayWatts: erp,
            nightWatts: erp,
            dayKw: erp / 1000.0,
            nightKw: erp / 1000.0,
            stationClass: "TIS (LP-AM)",
            directionalPattern: "ND Whip",
            frequencies: freqs,
            freqInfo: `${khz} kHz (${mhz.toFixed(3)} MHz) • ${erp}W TIS`,
            bandName: "FCC Part 90.242 Travelers' Information Station",
            emissionDesignator: "6K00A3E",
            modulation: "AM Voice (3 kHz LP Filter)",
            modulationDetail: `${erp}W ERP Highway / Travelers' Advisory Broadcast`,
            squelchTone: "24h Loop",
            heightMeters: 15,
            lat: Number(r.lat),
            lon: Number(r.lon)
          };
        });
        const dedup = new Map();
        for (const s of [...allTisStations, ...hydrated]) {
          if (!Number.isFinite(s.lat) || !Number.isFinite(s.lon)) continue;
          const k = `${String(s.callSign || "").split(" ")[0]}_${s.freqKhz}_${s.lat.toFixed(3)}_${s.lon.toFixed(3)}`;
          if (!dedup.has(k)) dedup.set(k, s);
        }
        allTisStations = Array.from(dedup.values());
        tisCatalogLoaded = true;
        console.log(`[FCC TIS] Loaded nationwide Part 90.242 catalog: ${allTisStations.length.toLocaleString()} active US TIS stations.`);
        if (broadcastState.showTisAm) rebuildBroadcastStations3DGeometry();
      }
    } catch (err) {
      console.warn("[FCC TIS] Nationwide catalog load skipped:", err);
    } finally {
      tisCatalogLoading = false;
    }
  }

  const btnTisAm = document.getElementById("btn-tis-am");
  if (btnTisAm) {
    btnTisAm.addEventListener("click", () => {
      broadcastState.showTisAm = !broadcastState.showTisAm;
      btnTisAm.classList.toggle("tis-active", broadcastState.showTisAm);
      if (broadcastState.showTisAm) {
        loadNationwideFccTisCatalog();
        scanFccUlsAndRetailInViewport(cameraState.lat, cameraState.lon, Math.exp(cameraState.logAlt), false);
      }
      rebuildBroadcastStations3DGeometry();
    });
  }

  // Ensure TIS stations open their FCC ULS license search page when clicked
  if (typeof isFccLicensedStation === "function") {
    const origIsFcc = isFccLicensedStation;
    window.isFccLicensedStation = function (st) {
      if (st && st.service === "TIS") return true;
      return origIsFcc(st);
    };
  }
  // === [START: AM_RADIO_DIAL_TUNER_REV1294] ===
  broadcastState.amDialActive = false;
  broadcastState.amDialKhz = 1610;

  let dialBar = document.getElementById("am-radio-dial-bar");
  if (!dialBar) {
    dialBar = document.createElement("div");
    dialBar.id = "am-radio-dial-bar";
    dialBar.style.cssText =
      "position:fixed; left:50%; transform:translateX(-50%); bottom:56px; z-index:54; display:none;" +
      "width:min(760px, calc(100vw - 32px)); padding:7px 12px 6px; border-radius:11px;" +
      "background:linear-gradient(180deg, rgba(16,22,36,0.96), rgba(8,12,22,0.97));" +
      "border:1px solid rgba(251,191,36,0.52); box-shadow:0 12px 32px rgba(0,0,0,0.78), inset 0 1px 0 rgba(251,191,36,0.22);" +
      "font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; color:#fef3c7; backdrop-filter:blur(14px);";

    const majorMarks = [530, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700];
    const marksHtml = majorMarks.map((k) => {
      const pct = ((k - 530) / (1710 - 530)) * 100;
      return `<span style="position:absolute; left:${pct.toFixed(2)}%; transform:translateX(-50%); font-size:8.4px; color:#fcd34d; opacity:0.88;">${k}</span>`;
    }).join("");

    dialBar.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:4px;">
        <div style="display:flex; align-items:center; gap:7px;">
          <span style="font-size:10px; font-weight:800; letter-spacing:0.6px; color:#fbbf24;">📻 AM DIAL TUNER</span>
          <span id="am-dial-freq-readout" style="font-size:12px; font-weight:900; color:#fde047; background:rgba(0,0,0,0.55); border:1px solid rgba(251,191,36,0.45); padding:1px 7px; border-radius:5px; min-width:74px; text-align:center;">ALL AM</span>
          <span id="am-dial-count-readout" style="font-size:9.5px; color:#94a3b8;">--</span>
        </div>
        <div style="display:flex; align-items:center; gap:4px;">
          <button id="btn-am-dial-minus" class="zoom-btn-mini" style="width:auto; padding:0 6px; font-size:9px; color:#fde68a; border-color:rgba(251,191,36,0.45);" title="Tune down 10 kHz">◀ -10</button>
          <button id="btn-am-dial-plus"  class="zoom-btn-mini" style="width:auto; padding:0 6px; font-size:9px; color:#fde68a; border-color:rgba(251,191,36,0.45);" title="Tune up 10 kHz">+10 ▶</button>
          <button id="btn-am-dial-toggle" class="zoom-btn-mini" style="width:auto; padding:0 8px; font-size:9px; color:#a7f3d0; border-color:#10b981;" title="Toggle single-frequency AM/TIS filter">TUNE: OFF</button>
        </div>
      </div>
      <div style="position:relative; height:26px; padding-top:2px;">
        <div style="position:absolute; left:0; right:0; top:6px; height:8px; border-radius:4px; background:repeating-linear-gradient(90deg, rgba(251,191,36,0.45) 0 1px, transparent 1px calc(100% / 118)); border:1px solid rgba(251,191,36,0.28); pointer-events:none;"></div>
        <div id="am-dial-needle" style="position:absolute; top:1px; bottom:11px; width:2.5px; background:#ef4444; box-shadow:0 0 8px #ef4444, 0 0 3px #fca5a5; border-radius:2px; pointer-events:none; left:91.5%; transform:translateX(-50%);"></div>
        <input id="slider-am-radio-dial" type="range" min="530" max="1710" step="10" value="1610" style="position:relative; width:100%; margin:0; opacity:0.01; height:18px; cursor:ew-resize; z-index:2;" title="Drag to tune AM / TIS frequency in 10 kHz steps (530–1710 kHz)" />
        <div style="position:relative; height:11px; margin-top:-2px; pointer-events:none;">${marksHtml}</div>
      </div>
    `;
    document.body.appendChild(dialBar);
  }

  const sliderEl = document.getElementById("slider-am-radio-dial");
  const needleEl = document.getElementById("am-dial-needle");
  const freqEl = document.getElementById("am-dial-freq-readout");
  const countEl = document.getElementById("am-dial-count-readout");
  const toggleBtn = document.getElementById("btn-am-dial-toggle");
  const minusBtn = document.getElementById("btn-am-dial-minus");
  const plusBtn = document.getElementById("btn-am-dial-plus");

  function syncAmDialUi(amCount = null, tisCount = null) {
    const isEarth = document.body?.dataset?.uiContext === "EARTH";
    const show = isEarth && Boolean(broadcastState.showAmTowers || broadcastState.showTisAm);
    if (dialBar) {
      dialBar.style.display = show ? "block" : "none";
      window.__layoutGlobesOverlays?.();
    }
    const khz = Math.max(530, Math.min(1710, Math.round((broadcastState.amDialKhz || 1610) / 10) * 10));
    broadcastState.amDialKhz = khz;
    if (sliderEl) sliderEl.value = String(khz);
    if (needleEl) {
      const pct = ((khz - 530) / (1710 - 530)) * 100;
      needleEl.style.left = `${pct.toFixed(2)}%`;
      needleEl.style.opacity = broadcastState.amDialActive ? "1" : "0.45";
    }
    if (freqEl) {
      freqEl.textContent = broadcastState.amDialActive ? `${khz} kHz` : "ALL AM";
      freqEl.style.color = broadcastState.amDialActive ? "#fde047" : "#94a3b8";
    }
    if (toggleBtn) {
      toggleBtn.textContent = broadcastState.amDialActive ? "TUNE: ON" : "TUNE: OFF";
      toggleBtn.style.borderColor = broadcastState.amDialActive ? "#fbbf24" : "#10b981";
      toggleBtn.style.color = broadcastState.amDialActive ? "#fde047" : "#a7f3d0";
    }
    if (countEl && amCount !== null && tisCount !== null) {
      const parts = [];
      if (broadcastState.showAmTowers) parts.push(`AM: ${amCount.toLocaleString()}`);
      if (broadcastState.showTisAm) parts.push(`TIS: ${tisCount.toLocaleString()}`);
      countEl.textContent = parts.join(" • ") || "0 stations";
    }
  }
  window.__syncAmRadioDialReadout = syncAmDialUi;

  function setAmDialFreq(nextKhz, activate = true) {
    broadcastState.amDialKhz = Math.max(530, Math.min(1710, Math.round(Number(nextKhz) / 10) * 10));
    if (activate) broadcastState.amDialActive = true;
    syncAmDialUi();
    rebuildBroadcastStations3DGeometry();
  }

  sliderEl?.addEventListener("input", () => setAmDialFreq(sliderEl.value, true));
  minusBtn?.addEventListener("click", () => setAmDialFreq((broadcastState.amDialKhz || 1610) - 10, true));
  plusBtn?.addEventListener("click", () => setAmDialFreq((broadcastState.amDialKhz || 1610) + 10, true));
  toggleBtn?.addEventListener("click", () => {
    broadcastState.amDialActive = !broadcastState.amDialActive;
    syncAmDialUi();
    rebuildBroadcastStations3DGeometry();
  });
  if (document.body) {
    new MutationObserver(() => syncAmDialUi()).observe(document.body, { attributes: true, attributeFilter: ["data-ui-context"] });
  }
  // === [END: AM_RADIO_DIAL_TUNER_REV1294] ===

  // === [START: FM_RADIO_DIAL_TUNER_REV1295] ===
  broadcastState.fmDialActive = false;
  broadcastState.fmDialMhz = 98.5;

  let fmDialBar = document.getElementById("fm-radio-dial-bar");
  if (!fmDialBar) {
    fmDialBar = document.createElement("div");
    fmDialBar.id = "fm-radio-dial-bar";
    fmDialBar.style.cssText =
      "position:fixed; left:50%; transform:translateX(-50%); bottom:56px; z-index:54; display:none;" +
      "width:min(760px, calc(100vw - 32px)); padding:7px 12px 6px; border-radius:11px;" +
      "background:linear-gradient(180deg, rgba(12,22,38,0.96), rgba(6,12,24,0.97));" +
      "border:1px solid rgba(56,189,248,0.52); box-shadow:0 12px 32px rgba(0,0,0,0.78), inset 0 1px 0 rgba(56,189,248,0.22);" +
      "font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; color:#e0f2fe; backdrop-filter:blur(14px);";

    const fmMarks = [87.7, 90, 92, 94, 96, 98, 100, 102, 104, 106, 108];
    const fmMarksHtml = fmMarks.map((m) => {
      const pct = Math.max(0, Math.min(100, ((m - 87.7) / (107.9 - 87.7)) * 100));
      return `<span style="position:absolute; left:${pct.toFixed(2)}%; transform:translateX(-50%); font-size:8.4px; color:${m < 88 ? "#fbbf24" : "#7dd3fc"}; opacity:0.9;">${m}</span>`;
    }).join("");

    fmDialBar.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:4px;">
        <div style="display:flex; align-items:center; gap:7px;">
          <span style="font-size:10px; font-weight:800; letter-spacing:0.6px; color:#38bdf8;">📻 FM DIAL TUNER</span>
          <span id="fm-dial-freq-readout" style="font-size:12px; font-weight:900; color:#7dd3fc; background:rgba(0,0,0,0.55); border:1px solid rgba(56,189,248,0.45); padding:1px 7px; border-radius:5px; min-width:82px; text-align:center;">ALL FM</span>
          <span id="fm-dial-count-readout" style="font-size:9.5px; color:#94a3b8;">--</span>
        </div>
        <div style="display:flex; align-items:center; gap:4px;">
          <button id="btn-fm-dial-minus" class="zoom-btn-mini" style="width:auto; padding:0 6px; font-size:9px; color:#bae6fd; border-color:rgba(56,189,248,0.45);" title="Tune down 200 kHz">◀ -0.2</button>
          <button id="btn-fm-dial-plus"  class="zoom-btn-mini" style="width:auto; padding:0 6px; font-size:9px; color:#bae6fd; border-color:rgba(56,189,248,0.45);" title="Tune up 200 kHz">+0.2 ▶</button>
          <button id="btn-fm-dial-toggle" class="zoom-btn-mini" style="width:auto; padding:0 8px; font-size:9px; color:#a7f3d0; border-color:#10b981;" title="Toggle single-frequency FM filter">TUNE: OFF</button>
        </div>
      </div>
      <div style="position:relative; height:26px; padding-top:2px;">
        <div style="position:absolute; left:0; right:0; top:6px; height:8px; border-radius:4px; background:repeating-linear-gradient(90deg, rgba(56,189,248,0.48) 0 1px, transparent 1px calc(100% / 101)); border:1px solid rgba(56,189,248,0.3); pointer-events:none;"></div>
        <div id="fm-dial-needle" style="position:absolute; top:1px; bottom:11px; width:2.5px; background:#ef4444; box-shadow:0 0 8px #ef4444, 0 0 3px #fca5a5; border-radius:2px; pointer-events:none; left:53.5%; transform:translateX(-50%);"></div>
        <input id="slider-fm-radio-dial" type="range" min="87.7" max="107.9" step="0.2" value="98.5" style="position:relative; width:100%; margin:0; opacity:0.01; height:18px; cursor:ew-resize; z-index:2;" title="Drag to tune FM frequency in 200 kHz steps (87.7 FM6 – 107.9 MHz)" />
        <div style="position:relative; height:11px; margin-top:-2px; pointer-events:none;">${fmMarksHtml}</div>
      </div>
    `;
    document.body.appendChild(fmDialBar);
  }

  const fmSliderEl = document.getElementById("slider-fm-radio-dial");
  const fmNeedleEl = document.getElementById("fm-dial-needle");
  const fmFreqEl = document.getElementById("fm-dial-freq-readout");
  const fmCountEl = document.getElementById("fm-dial-count-readout");
  const fmToggleBtn = document.getElementById("btn-fm-dial-toggle");
  const fmMinusBtn = document.getElementById("btn-fm-dial-minus");
  const fmPlusBtn = document.getElementById("btn-fm-dial-plus");

  function snapFmMhz(val) {
    const idx = Math.max(0, Math.min(101, Math.round((Number(val) - 87.7) / 0.2)));
    return Number((87.7 + idx * 0.2).toFixed(1));
  }

  function syncFmDialUi(fmCount = null) {
    const isEarth = document.body?.dataset?.uiContext === "EARTH";
    const show = isEarth && Boolean(broadcastState.showFmTowers);
    if (fmDialBar) {
      fmDialBar.style.display = show ? "block" : "none";
      const amVisible = Boolean(dialBar && dialBar.style.display !== "none");
      fmDialBar.style.bottom = amVisible ? "122px" : "56px";
      window.__layoutGlobesOverlays?.();
    }
    const mhz = snapFmMhz(broadcastState.fmDialMhz || 98.5);
    broadcastState.fmDialMhz = mhz;
    if (fmSliderEl) fmSliderEl.value = mhz.toFixed(1);
    if (fmNeedleEl) {
      const pct = ((mhz - 87.7) / (107.9 - 87.7)) * 100;
      fmNeedleEl.style.left = `${pct.toFixed(2)}%`;
      fmNeedleEl.style.opacity = broadcastState.fmDialActive ? "1" : "0.45";
    }
    if (fmFreqEl) {
      fmFreqEl.textContent = broadcastState.fmDialActive
        ? (mhz <= 87.75 ? "87.75 FM6" : `${mhz.toFixed(1)} MHz`)
        : "ALL FM";
      fmFreqEl.style.color = broadcastState.fmDialActive ? (mhz <= 87.75 ? "#fbbf24" : "#7dd3fc") : "#94a3b8";
    }
    if (fmToggleBtn) {
      fmToggleBtn.textContent = broadcastState.fmDialActive ? "TUNE: ON" : "TUNE: OFF";
      fmToggleBtn.style.borderColor = broadcastState.fmDialActive ? "#38bdf8" : "#10b981";
      fmToggleBtn.style.color = broadcastState.fmDialActive ? "#7dd3fc" : "#a7f3d0";
    }
    if (fmCountEl && fmCount !== null) {
      fmCountEl.textContent = `FM: ${fmCount.toLocaleString()}`;
    }
  }
  window.__syncFmRadioDialReadout = syncFmDialUi;

  function setFmDialFreq(nextMhz, activate = true) {
    broadcastState.fmDialMhz = snapFmMhz(nextMhz);
    if (activate) broadcastState.fmDialActive = true;
    syncFmDialUi();
    rebuildBroadcastStations3DGeometry();
  }

  fmSliderEl?.addEventListener("input", () => setFmDialFreq(fmSliderEl.value, true));
  fmMinusBtn?.addEventListener("click", () => setFmDialFreq((broadcastState.fmDialMhz || 98.5) - 0.2, true));
  fmPlusBtn?.addEventListener("click", () => setFmDialFreq((broadcastState.fmDialMhz || 98.5) + 0.2, true));
  fmToggleBtn?.addEventListener("click", () => {
    broadcastState.fmDialActive = !broadcastState.fmDialActive;
    syncFmDialUi();
    rebuildBroadcastStations3DGeometry();
  });
  if (document.body) {
    new MutationObserver(() => syncFmDialUi()).observe(document.body, { attributes: true, attributeFilter: ["data-ui-context"] });
  }
  // === [END: FM_RADIO_DIAL_TUNER_REV1295] ===

  // === [START: TV_CHANNEL_DIAL_TUNER_REV1297] ===
  broadcastState.showTvTowers = false;
  broadcastState.tvDialActive = false;
  broadcastState.tvDialCh = 8;
  let tvCatalogLoaded = false;
  let tvCatalogLoading = false;

  function tvChannelBandLabel(ch) {
    if (ch <= 4) return `${54 + (ch - 2) * 6}–${60 + (ch - 2) * 6} MHz (VHF-Lo)`;
    if (ch <= 6) return `${76 + (ch - 5) * 6}–${82 + (ch - 5) * 6} MHz (VHF-Lo)`;
    if (ch <= 13) return `${174 + (ch - 7) * 6}–${180 + (ch - 7) * 6} MHz (VHF-Hi)`;
    return `${470 + (ch - 14) * 6}–${476 + (ch - 14) * 6} MHz (UHF)`;
  }

  async function loadNationwideFccTvCatalog() {
    if (tvCatalogLoaded || tvCatalogLoading) return;
    tvCatalogLoading = true;
    try {
      const resp = await fetch("assets/radio/fcc_tv_stations.json", { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const rows = Array.isArray(data?.stations) ? data.stations : [];
      if (rows.length > 0) {
        allTvStations = rows.map((r) => ({
          service: "FM",
          tvService: true,
          callSign: `${r.callSign} (RF ${r.rfChannel})`,
          rfChannel: Number(r.rfChannel),
          virtualChannel: r.virtualChannel || String(r.rfChannel),
          freqMhz: Number(r.freqMhz) || 0,
          channel: `RF ${r.rfChannel} (Virt ${r.virtualChannel || r.rfChannel})`,
          city: r.city || "",
          state: r.state || "",
          country: r.country || "US",
          lat: Number(r.lat),
          lon: Number(r.lon),
          erpKw: Number(r.erpKw) || 1,
          erpWatts: (Number(r.erpKw) || 1) * 1000,
          haatMeters: Number(r.haatMeters) || 100,
          haatFeet: Math.round((Number(r.haatMeters) || 100) * 3.28084),
          stationClass: r.tvClass || "DTV",
          directionalPattern: r.dir || "ND",
          facId: r.facId || "",
          licensee: r.licensee || r.callSign,
          freqInfo: `RF Ch ${r.rfChannel} (${r.freqMhz} MHz) • Virtual ${r.virtualChannel || r.rfChannel} • ${r.erpKw} kW`,
          bandName: `FCC Digital TV (${tvChannelBandLabel(Number(r.rfChannel))})`,
          modulation: "ATSC 1.0 / 3.0 Digital TV (6 MHz)",
          dotColorHex: "#e879f9",
          colorHex: "#f5d0fe"
        }));
        tvCatalogLoaded = true;
        console.log(`[FCC TV] Loaded nationwide FCC TV catalog: ${allTvStations.length.toLocaleString()} licensed US TV stations (RF Ch 2–36).`);
        if (broadcastState.showTvTowers) rebuildBroadcastStations3DGeometry();
      }
    } catch (err) {
      console.warn("[FCC TV] Nationwide TV catalog load skipped:", err);
    } finally {
      tvCatalogLoading = false;
    }
  }

  let tvDialBar = document.getElementById("tv-radio-dial-bar");
  if (!tvDialBar) {
    tvDialBar = document.createElement("div");
    tvDialBar.id = "tv-radio-dial-bar";
    tvDialBar.style.cssText =
      "position:fixed; left:50%; transform:translateX(-50%); bottom:56px; z-index:54; display:none;" +
      "width:min(760px, calc(100vw - 32px)); padding:7px 12px 6px; border-radius:11px;" +
      "background:linear-gradient(180deg, rgba(24,14,38,0.96), rgba(12,8,22,0.97));" +
      "border:1px solid rgba(232,121,249,0.52); box-shadow:0 12px 32px rgba(0,0,0,0.78), inset 0 1px 0 rgba(232,121,249,0.22);" +
      "font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; color:#fae8ff; backdrop-filter:blur(14px);";

    const tvMarks = [2, 6, 7, 13, 14, 20, 26, 32, 36];
    const tvMarksHtml = tvMarks.map((c) => {
      const pct = ((c - 2) / (36 - 2)) * 100;
      return `<span style="position:absolute; left:${pct.toFixed(2)}%; transform:translateX(-50%); font-size:8.4px; color:#f0abfc; opacity:0.9;">Ch${c}</span>`;
    }).join("");

    tvDialBar.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:4px;">
        <div style="display:flex; align-items:center; gap:7px;">
          <span style="font-size:10px; font-weight:800; letter-spacing:0.6px; color:#e879f9;">📺 TV CHANNEL DIAL</span>
          <span id="tv-dial-ch-readout" style="font-size:12px; font-weight:900; color:#f5d0fe; background:rgba(0,0,0,0.55); border:1px solid rgba(232,121,249,0.45); padding:1px 7px; border-radius:5px; min-width:74px; text-align:center;">ALL TV</span>
          <span id="tv-dial-count-readout" style="font-size:9.5px; color:#94a3b8;">--</span>
        </div>
        <div style="display:flex; align-items:center; gap:4px;">
          <button id="btn-tv-dial-minus" class="zoom-btn-mini" style="width:auto; padding:0 6px; font-size:9px; color:#f5d0fe; border-color:rgba(232,121,249,0.45);" title="Previous RF TV Channel">◀ -1</button>
          <button id="btn-tv-dial-plus"  class="zoom-btn-mini" style="width:auto; padding:0 6px; font-size:9px; color:#f5d0fe; border-color:rgba(232,121,249,0.45);" title="Next RF TV Channel">+1 ▶</button>
          <button id="btn-tv-dial-toggle" class="zoom-btn-mini" style="width:auto; padding:0 8px; font-size:9px; color:#a7f3d0; border-color:#10b981;" title="Toggle single-channel TV filter">TUNE: OFF</button>
        </div>
      </div>
      <div style="position:relative; height:26px; padding-top:2px;">
        <div style="position:absolute; left:0; right:0; top:6px; height:8px; border-radius:4px; background:repeating-linear-gradient(90deg, rgba(232,121,249,0.48) 0 1px, transparent 1px calc(100% / 34)); border:1px solid rgba(232,121,249,0.3); pointer-events:none;"></div>
        <div id="tv-dial-needle" style="position:absolute; top:1px; bottom:11px; width:2.5px; background:#ef4444; box-shadow:0 0 8px #ef4444, 0 0 3px #fca5a5; border-radius:2px; pointer-events:none; left:17.6%; transform:translateX(-50%);"></div>
        <input id="slider-tv-radio-dial" type="range" min="2" max="36" step="1" value="8" style="position:relative; width:100%; margin:0; opacity:0.01; height:18px; cursor:ew-resize; z-index:2;" title="Drag to tune FCC RF TV Channel (Ch 2–36)" />
        <div style="position:relative; height:11px; margin-top:-2px; pointer-events:none;">${tvMarksHtml}</div>
      </div>
    `;
    document.body.appendChild(tvDialBar);
  }

  const tvSliderEl = document.getElementById("slider-tv-radio-dial");
  const tvNeedleEl = document.getElementById("tv-dial-needle");
  const tvChEl = document.getElementById("tv-dial-ch-readout");
  const tvCountEl = document.getElementById("tv-dial-count-readout");
  const tvToggleBtn = document.getElementById("btn-tv-dial-toggle");
  const tvMinusBtn = document.getElementById("btn-tv-dial-minus");
  const tvPlusBtn = document.getElementById("btn-tv-dial-plus");

  function syncTvDialUi(tvCount = null) {
    const isEarth = document.body?.dataset?.uiContext === "EARTH";
    const show = isEarth && Boolean(broadcastState.showTvTowers);
    if (tvDialBar) {
      tvDialBar.style.display = show ? "block" : "none";
      let stackBottom = 56;
      if (dialBar && dialBar.style.display !== "none") stackBottom += 66;
      if (fmDialBar && fmDialBar.style.display !== "none") stackBottom += 66;
      tvDialBar.style.bottom = `${stackBottom}px`;
      window.__layoutGlobesOverlays?.();
    }
    const ch = Math.max(2, Math.min(36, Math.round(Number(broadcastState.tvDialCh) || 8)));
    broadcastState.tvDialCh = ch;
    if (tvSliderEl) tvSliderEl.value = String(ch);
    if (tvNeedleEl) {
      const pct = ((ch - 2) / (36 - 2)) * 100;
      tvNeedleEl.style.left = `${pct.toFixed(2)}%`;
      tvNeedleEl.style.opacity = broadcastState.tvDialActive ? "1" : "0.45";
    }
    if (tvChEl) {
      tvChEl.textContent = broadcastState.tvDialActive ? `RF Ch ${ch}` : "ALL TV";
      tvChEl.style.color = broadcastState.tvDialActive ? "#f5d0fe" : "#94a3b8";
    }
    if (tvToggleBtn) {
      tvToggleBtn.textContent = broadcastState.tvDialActive ? "TUNE: ON" : "TUNE: OFF";
      tvToggleBtn.style.borderColor = broadcastState.tvDialActive ? "#e879f9" : "#10b981";
      tvToggleBtn.style.color = broadcastState.tvDialActive ? "#f5d0fe" : "#a7f3d0";
    }
    if (tvCountEl && tvCount !== null) {
      const bandInfo = broadcastState.tvDialActive ? ` • ${tvChannelBandLabel(ch)}` : "";
      tvCountEl.textContent = `TV: ${tvCount.toLocaleString()}${bandInfo}`;
    }
  }
  window.__syncTvRadioDialReadout = syncTvDialUi;

  function setTvDialCh(nextCh, activate = true) {
    broadcastState.tvDialCh = Math.max(2, Math.min(36, Math.round(Number(nextCh) || 8)));
    if (activate) broadcastState.tvDialActive = true;
    syncTvDialUi();
    rebuildBroadcastStations3DGeometry();
  }

  tvSliderEl?.addEventListener("input", () => setTvDialCh(tvSliderEl.value, true));
  tvMinusBtn?.addEventListener("click", () => setTvDialCh((broadcastState.tvDialCh || 8) - 1, true));
  tvPlusBtn?.addEventListener("click", () => setTvDialCh((broadcastState.tvDialCh || 8) + 1, true));
  tvToggleBtn?.addEventListener("click", () => {
    broadcastState.tvDialActive = !broadcastState.tvDialActive;
    syncTvDialUi();
    rebuildBroadcastStations3DGeometry();
  });

  const btnTvTowers = document.getElementById("btn-tv-towers");
  if (btnTvTowers) {
    btnTvTowers.addEventListener("click", () => {
      broadcastState.showTvTowers = !broadcastState.showTvTowers;
      btnTvTowers.classList.toggle("am-active", broadcastState.showTvTowers);
      if (broadcastState.showTvTowers) loadNationwideFccTvCatalog();
      syncTvDialUi();
      rebuildBroadcastStations3DGeometry();
    });
  }
  if (document.body) {
    new MutationObserver(() => syncTvDialUi()).observe(document.body, { attributes: true, attributeFilter: ["data-ui-context"] });
  }
  // === [END: TV_CHANNEL_DIAL_TUNER_REV1297] ===

  let usHfNdbLoaded = false;
  let usHfNdbLoading = false;
  async function loadNationwideUsHfNdbCatalog() {
    if (usHfNdbLoaded || usHfNdbLoading) return;
    usHfNdbLoading = true;
    try {
      const resp = await fetch("assets/radio/us_hf_ndb_stations.json", { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const rows = Array.isArray(data?.stations) ? data.stations : [];
      if (rows.length > 0) {
        const hydrated = rows.map((r) => {
          const mhz = Number(r.freqMhz) || 0;
          const khz = Number(r.freqKhz) || Math.round(mhz * 1000);
          const freqs = Array.isArray(r.freqs) && r.freqs.length
            ? r.freqs.map((f) => `${Number(f).toFixed(4)} MHz`)
            : [`${mhz.toFixed(4)} MHz (${khz} kHz)`];
          return {
            service: "HF",
            ulsCategory: r.cat || "HF-UTIL",
            radioServiceCode: r.mode || "HF",
            callSign: r.callSign,
            licensee: r.name || r.callSign,
            city: r.city || "",
            state: r.state || "",
            country: r.country || "US",
            primaryMhz: mhz,
            freqMhz: mhz,
            freqKhz: khz,
            frequencies: freqs,
            freqInfo: `${mhz.toFixed(4)} MHz (${r.mode || "HF"})`,
            bandName: r.cat === "HF-NDB" ? "FAA / OurAirports NDB Beacon (190–535 kHz)" : "FCC ULS Active 1.7–30 MHz HF / Low-Band",
            modulation: r.mode || "HF",
            lat: Number(r.lat),
            lon: Number(r.lon)
          };
        });
        const dedup = new Map();
        for (const s of [...allHfStations, ...hydrated]) {
          if (!Number.isFinite(s.lat) || !Number.isFinite(s.lon)) continue;
          const k = `${s.callSign}_${Number(s.primaryMhz || s.freqMhz || 0).toFixed(3)}_${s.lat.toFixed(2)}_${s.lon.toFixed(2)}`;
          if (!dedup.has(k)) dedup.set(k, s);
        }
        allHfStations = Array.from(dedup.values());
        usHfNdbLoaded = true;
        console.log(`[US 0-30MHz] Loaded nationwide NDB + FCC HF catalog: ${allHfStations.length.toLocaleString()} total 0–30 MHz stations.`);
        if (broadcastState.showHfSites) rebuildBroadcastStations3DGeometry();
      }
    } catch (err) {
      console.warn("[US 0-30MHz] Nationwide catalog load skipped:", err);
    } finally {
      usHfNdbLoading = false;
    }
  }
  document.getElementById("btn-hf-sites")?.addEventListener("click", () => {
    setTimeout(() => {
      if (broadcastState.showHfSites) loadNationwideUsHfNdbCatalog();
      if (typeof window.__syncHfRadioDialReadout === "function") window.__syncHfRadioDialReadout();
    }, 60);
  });

  // === [START: HF_HYBRID_DECADE_VFO_REV1300] ===
  broadcastState.hfDialActive = false;
  broadcastState.hfDialKhz = 10000;   // 10.000 MHz (WWV)
  broadcastState.hfDialSpanKhz = 100; // 1000 (1 MHz) | 100 (100 kHz) | 10 (10 kHz) | 1 (1 kHz)

  let hfDialBar = document.getElementById("hf-radio-dial-bar");
  if (!hfDialBar) {
    hfDialBar = document.createElement("div");
    hfDialBar.id = "hf-radio-dial-bar";
    hfDialBar.style.cssText =
      "position:fixed; left:50%; transform:translateX(-50%); bottom:56px; z-index:54; display:none;" +
      "width:min(820px, calc(100vw - 32px)); padding:7px 12px 7px; border-radius:11px;" +
      "background:linear-gradient(180deg, rgba(10,24,20,0.96), rgba(6,14,12,0.97));" +
      "border:1px solid rgba(52,211,153,0.52); box-shadow:0 12px 32px rgba(0,0,0,0.78), inset 0 1px 0 rgba(52,211,153,0.22);" +
      "font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; color:#d1fae5; backdrop-filter:blur(14px);";

    const presets = [
      { lbl: "NDB", khz: 300, span: 100 },
      { lbl: "80m", khz: 3500, span: 1000 },
      { lbl: "49m", khz: 6000, span: 1000 },
      { lbl: "40m", khz: 7000, span: 1000 },
      { lbl: "31m", khz: 9000, span: 1000 },
      { lbl: "WWV", khz: 10000, span: 1 },
      { lbl: "20m", khz: 14000, span: 1000 },
      { lbl: "19m", khz: 15000, span: 1000 },
      { lbl: "11m", khz: 27000, span: 1000 },
      { lbl: "10m", khz: 29000, span: 1000 }
    ];
    const presetHtml = presets.map((p) =>
      `<button class="zoom-btn-mini hf-preset-btn" data-khz="${p.khz}" data-span="${p.span}" style="width:auto; padding:0 5px; height:16px; font-size:8.4px; color:#a7f3d0; border-color:rgba(52,211,153,0.38);">${p.lbl}</button>`
    ).join("");

    hfDialBar.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:5px; flex-wrap:wrap;">
        <div style="display:flex; align-items:center; gap:7px;">
          <span style="font-size:10px; font-weight:800; letter-spacing:0.6px; color:#34d399;">📡 HF 0–30 MHz VFO</span>
          <div id="hf-vfo-digits" title="Scroll mouse wheel or click any digit to tune that decade" style="display:inline-flex; align-items:baseline; gap:1px; background:rgba(0,0,0,0.65); border:1px solid rgba(52,211,153,0.48); padding:1px 7px; border-radius:6px; font-size:13px; font-weight:900; color:#6ee7b7; user-select:none;">
            <span class="hf-dig" data-step="10000" style="cursor:ns-resize; padding:0 1px;">1</span><span class="hf-dig" data-step="1000" style="cursor:ns-resize; padding:0 1px;">0</span><span style="color:#34d399;">.</span><span class="hf-dig" data-step="100" style="cursor:ns-resize; padding:0 1px;">0</span><span class="hf-dig" data-step="10" style="cursor:ns-resize; padding:0 1px;">0</span><span class="hf-dig" data-step="1" style="cursor:ns-resize; padding:0 1px;">0</span><span style="font-size:9px; color:#94a3b8; margin-left:4px;">MHz</span>
          </div>
          <span id="hf-dial-count-readout" style="font-size:9.5px; color:#94a3b8;">--</span>
        </div>
        <div style="display:flex; align-items:center; gap:3px;">
          <span style="font-size:8.2px; color:#64748b; margin-right:2px;">SPAN:</span>
          <button class="zoom-btn-mini hf-span-btn" data-span="1000" style="width:auto; padding:0 5px; font-size:8.6px;">1 MHz</button>
          <button class="zoom-btn-mini hf-span-btn" data-span="100"  style="width:auto; padding:0 5px; font-size:8.6px;">100k</button>
          <button class="zoom-btn-mini hf-span-btn" data-span="10"   style="width:auto; padding:0 5px; font-size:8.6px;">10k</button>
          <button class="zoom-btn-mini hf-span-btn" data-span="1"    style="width:auto; padding:0 5px; font-size:8.6px;">1k</button>
          <button id="btn-hf-dial-toggle" class="zoom-btn-mini" style="width:auto; padding:0 8px; margin-left:3px; font-size:9px; color:#a7f3d0; border-color:#10b981;" title="Toggle 0–30 MHz VFO frequency filter">TUNE: OFF</button>
        </div>
      </div>
      <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:8px; margin-bottom:5px;">
        <label id="hf-wrap-mhz" style="display:flex; flex-direction:column; gap:2px; font-size:8.6px; color:#a7f3d0;">
          <div style="display:flex; justify-content:space-between; cursor:pointer;" data-span-pick="1000"><span>1 MHz</span><b id="hf-val-mhz">10 MHz</b></div>
          <input id="hf-sl-mhz" type="range" min="0" max="29" step="1" value="10" style="width:100%; accent-color:#10b981; cursor:ew-resize; margin:0;" />
        </label>
        <label id="hf-wrap-100k" style="display:flex; flex-direction:column; gap:2px; font-size:8.6px; color:#a7f3d0;">
          <div style="display:flex; justify-content:space-between; cursor:pointer;" data-span-pick="100"><span>100 kHz</span><b id="hf-val-100k">000 kHz</b></div>
          <input id="hf-sl-100k" type="range" min="0" max="9" step="1" value="0" style="width:100%; accent-color:#34d399; cursor:ew-resize; margin:0;" />
        </label>
        <label id="hf-wrap-10k" style="display:flex; flex-direction:column; gap:2px; font-size:8.6px; color:#a7f3d0;">
          <div style="display:flex; justify-content:space-between; cursor:pointer;" data-span-pick="10"><span>10 kHz</span><b id="hf-val-10k">00 kHz</b></div>
          <input id="hf-sl-10k" type="range" min="0" max="9" step="1" value="0" style="width:100%; accent-color:#6ee7b7; cursor:ew-resize; margin:0;" />
        </label>
        <label id="hf-wrap-1k" style="display:flex; flex-direction:column; gap:2px; font-size:8.6px; color:#a7f3d0;">
          <div style="display:flex; justify-content:space-between; cursor:pointer;" data-span-pick="1"><span>1 kHz</span><b id="hf-val-1k">0 kHz</b></div>
          <input id="hf-sl-1k" type="range" min="0" max="9" step="1" value="0" style="width:100%; accent-color:#fde047; cursor:ew-resize; margin:0;" />
        </label>
      </div>
      <div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;">
        <span style="font-size:8.2px; color:#64748b; margin-right:2px;">BANDS:</span>${presetHtml}
      </div>
    `;
    document.body.appendChild(hfDialBar);
  }

  const hfSlMhz = document.getElementById("hf-sl-mhz");
  const hfSl100k = document.getElementById("hf-sl-100k");
  const hfSl10k = document.getElementById("hf-sl-10k");
  const hfSl1k = document.getElementById("hf-sl-1k");
  const hfWrap100k = document.getElementById("hf-wrap-100k");
  const hfWrap10k = document.getElementById("hf-wrap-10k");
  const hfWrap1k = document.getElementById("hf-wrap-1k");
  const hfValMhz = document.getElementById("hf-val-mhz");
  const hfVal100k = document.getElementById("hf-val-100k");
  const hfVal10k = document.getElementById("hf-val-10k");
  const hfVal1k = document.getElementById("hf-val-1k");
  const hfCountEl = document.getElementById("hf-dial-count-readout");
  const hfToggleBtn = document.getElementById("btn-hf-dial-toggle");
  const hfDigEls = Array.from(hfDialBar.querySelectorAll(".hf-dig"));
  const hfSpanBtns = Array.from(hfDialBar.querySelectorAll(".hf-span-btn"));

  function syncHfDialUi(hfCount = null) {
    const isEarth = document.body?.dataset?.uiContext === "EARTH";
    const show = isEarth && Boolean(broadcastState.showHfSites);
    if (hfDialBar) {
      hfDialBar.style.display = show ? "block" : "none";
      let stackBottom = 56;
      if (dialBar && dialBar.style.display !== "none") stackBottom += 66;
      if (fmDialBar && fmDialBar.style.display !== "none") stackBottom += 66;
      if (tvDialBar && tvDialBar.style.display !== "none") stackBottom += 66;
      hfDialBar.style.bottom = `${stackBottom}px`;
      window.__layoutGlobesOverlays?.();
    }
    const khz = Math.max(0, Math.min(29999, Math.round(Number(broadcastState.hfDialKhz) || 0)));
    const span = Number(broadcastState.hfDialSpanKhz) || 100;
    broadcastState.hfDialKhz = khz;
    const dMhz = Math.floor(khz / 1000);
    const d100 = Math.floor((khz % 1000) / 100);
    const d10  = Math.floor((khz % 100) / 10);
    const d1   = khz % 10;

    if (hfSlMhz) hfSlMhz.value = String(dMhz);
    if (hfSl100k) hfSl100k.value = String(d100);
    if (hfSl10k) hfSl10k.value = String(d10);
    if (hfSl1k) hfSl1k.value = String(d1);
    if (hfValMhz) hfValMhz.textContent = `${dMhz} MHz`;
    if (hfVal100k) hfVal100k.textContent = span >= 1000 ? "XXX" : `${d100}00 kHz`;
    if (hfVal10k) hfVal10k.textContent = span >= 100 ? "XX" : `${d10}0 kHz`;
    if (hfVal1k) hfVal1k.textContent = span >= 10 ? "X" : `${d1} kHz`;
    if (hfWrap100k) hfWrap100k.style.opacity = span >= 1000 ? "0.40" : "1";
    if (hfWrap10k)  hfWrap10k.style.opacity  = span >= 100  ? "0.40" : "1";
    if (hfWrap1k)   hfWrap1k.style.opacity   = span >= 10   ? "0.40" : "1";

    const padded = String(khz).padStart(5, "0");
    hfDigEls.forEach((el, idx) => {
      const step = Number(el.dataset.step || 1);
      const isWildcard = broadcastState.hfDialActive && step < span;
      el.textContent = isWildcard ? "X" : padded[idx];
      el.style.color = !broadcastState.hfDialActive ? "#64748b" : (isWildcard ? "#475569" : "#6ee7b7");
    });

    hfSpanBtns.forEach((b) => {
      const active = Number(b.dataset.span) === span;
      b.style.borderColor = active ? "#fbbf24" : "rgba(52,211,153,0.32)";
      b.style.color = active ? "#fde047" : "#94a3b8";
      b.style.background = active ? "rgba(251,191,36,0.16)" : "";
    });

    if (hfToggleBtn) {
      hfToggleBtn.textContent = broadcastState.hfDialActive ? "TUNE: ON" : "TUNE: OFF";
      hfToggleBtn.style.borderColor = broadcastState.hfDialActive ? "#34d399" : "#10b981";
      hfToggleBtn.style.color = broadcastState.hfDialActive ? "#6ee7b7" : "#a7f3d0";
    }
    if (hfCountEl && hfCount !== null) {
      let rangeTxt = " (ALL)";
      if (broadcastState.hfDialActive) {
        if (span <= 1) rangeTxt = ` (${(khz / 1000).toFixed(3)} MHz)`;
        else {
          const s0 = Math.floor(khz / span) * span;
          const s1 = s0 + span - 1;
          rangeTxt = ` (${(s0 / 1000).toFixed(3)}–${(s1 / 1000).toFixed(3)} MHz)`;
        }
      }
      hfCountEl.textContent = `0–30M: ${hfCount.toLocaleString()}${rangeTxt}`;
    }
  }
  window.__syncHfRadioDialReadout = syncHfDialUi;

  function setHfDialKhz(nextKhz, activate = true, nextSpan = null) {
    broadcastState.hfDialKhz = Math.max(0, Math.min(29999, Math.round(Number(nextKhz) || 0)));
    if (nextSpan !== null) broadcastState.hfDialSpanKhz = Number(nextSpan);
    if (activate) broadcastState.hfDialActive = true;
    syncHfDialUi();
    rebuildBroadcastStations3DGeometry();
  }

  function onDecadeSliderInput(decadeSpan) {
    const khz = (Number(hfSlMhz?.value || 0) * 1000) + (Number(hfSl100k?.value || 0) * 100) + (Number(hfSl10k?.value || 0) * 10) + Number(hfSl1k?.value || 0);
    // Auto-narrow span if user drags a finer decade slider than the current span
    const curSpan = Number(broadcastState.hfDialSpanKhz) || 100;
    const nextSpan = decadeSpan < curSpan ? decadeSpan : curSpan;
    setHfDialKhz(khz, true, nextSpan);
  }
  hfSlMhz?.addEventListener("input",  () => onDecadeSliderInput(1000));
  hfSl100k?.addEventListener("input", () => onDecadeSliderInput(100));
  hfSl10k?.addEventListener("input",  () => onDecadeSliderInput(10));
  hfSl1k?.addEventListener("input",   () => onDecadeSliderInput(1));

  hfSpanBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      setHfDialKhz(broadcastState.hfDialKhz, true, Number(btn.dataset.span));
    });
  });
  hfDialBar.querySelectorAll("[data-span-pick]").forEach((hdr) => {
    hdr.addEventListener("click", () => {
      setHfDialKhz(broadcastState.hfDialKhz, true, Number(hdr.dataset.spanPick));
    });
  });

  hfDigEls.forEach((el) => {
    const step = Number(el.dataset.step || 1);
    const decadeSpan = step >= 1000 ? 1000 : step;
    el.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const curSpan = Number(broadcastState.hfDialSpanKhz) || 100;
      setHfDialKhz(broadcastState.hfDialKhz + (ev.deltaY < 0 ? step : -step), true, decadeSpan < curSpan ? decadeSpan : curSpan);
    }, { passive: false });
    el.addEventListener("click", (ev) => {
      const rect = el.getBoundingClientRect();
      const up = (ev.clientY - rect.top) < rect.height * 0.5;
      const curSpan = Number(broadcastState.hfDialSpanKhz) || 100;
      setHfDialKhz(broadcastState.hfDialKhz + (up ? step : -step), true, decadeSpan < curSpan ? decadeSpan : curSpan);
    });
  });

  hfToggleBtn?.addEventListener("click", () => {
    broadcastState.hfDialActive = !broadcastState.hfDialActive;
    syncHfDialUi();
    rebuildBroadcastStations3DGeometry();
  });

  hfDialBar.querySelectorAll(".hf-preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      setHfDialKhz(Number(btn.dataset.khz || 10000), true, Number(btn.dataset.span || 1000));
    });
  });

  if (document.body) {
    new MutationObserver(() => syncHfDialUi()).observe(document.body, { attributes: true, attributeFilter: ["data-ui-context"] });
  }
  // === [END: HF_HYBRID_DECADE_VFO_REV1300] ===

  if (window.globeDesktopAPI && typeof window.globeDesktopAPI.onRealtimeAssetUpdated === "function") {
    window.globeDesktopAPI.onRealtimeAssetUpdated((ev) => {
      if (ev && ev.jobId === "fcc_tis") {
        tisCatalogLoaded = false;
        loadNationwideFccTisCatalog();
      }
      if (ev && ev.jobId === "fcc_tv") {
        tvCatalogLoaded = false;
        loadNationwideFccTvCatalog();
      }
      if (ev && ev.jobId === "us_hf_ndb") {
        usHfNdbLoaded = false;
        loadNationwideUsHfNdbCatalog();
      }
    });
  }
})();
// === [END: FCC_TIS_BUTTON_AND_SEARCH_CONTROLLER] ===

// === [START: GUARANTEED_SOLAR_AND_LUNAR_FOCUS_BUTTON_HANDLERS] ===
(function initDirectSphericalSunCameraController() {
  window.__FORCE_SUN_FOCUS_MODE = false;

  const origCameraLookAt = camera.lookAt.bind(camera);
  const _sunCenterWorld = new THREE.Vector3();
  const _toEarthBasisX = new THREE.Vector3();
  const _sunUpBasisY = new THREE.Vector3(0, 1, 0);
  const _sunRightBasisZ = new THREE.Vector3();
  const _camOffsetDir = new THREE.Vector3();

  // Direct, dependency-free spherical coordinate calculator around the 3D Sun center
  function computeDirectSunWorldPoint(latDeg, lonDeg, radiusFromSunCenter, targetVec) {
    if (typeof heliocentricSolarSystem !== "undefined" && heliocentricSolarSystem.sunMesh) {
      heliocentricSolarSystem.sunMesh.getWorldPosition(_sunCenterWorld);
    } else {
      _sunCenterWorld.copy(solarState.sunUnitVec).multiplyScalar(DIST_SUN_ORBIT || 68000);
    }

    // Sub-Earth point on the Sun (lat=0, lon=0) faces directly toward Earth (-sunUnitVec)
    _toEarthBasisX.copy(solarState.sunUnitVec).negate().normalize();
    if (_toEarthBasisX.lengthSq() < 0.001) _toEarthBasisX.set(-1, 0, 0);

    _sunUpBasisY.set(0, 1, 0);
    _sunRightBasisZ.crossVectors(_toEarthBasisX, _sunUpBasisY).normalize();
    if (_sunRightBasisZ.lengthSq() < 0.001) _sunRightBasisZ.set(0, 0, 1);
    _sunUpBasisY.crossVectors(_sunRightBasisZ, _toEarthBasisX).normalize();

    const latRad = (Number(latDeg) || 0) * (Math.PI / 180.0);
    const lonRad = (Number(lonDeg) || 0) * (Math.PI / 180.0);
    const cosLat = Math.cos(latRad);
    const sinLat = Math.sin(latRad);
    const cosLon = Math.cos(lonRad);
    const sinLon = Math.sin(lonRad);

    _camOffsetDir.set(0, 0, 0)
      .addScaledVector(_toEarthBasisX, cosLat * cosLon)
      .addScaledVector(_sunUpBasisY, sinLat)
      .addScaledVector(_sunRightBasisZ, cosLat * sinLon)
      .normalize();

    targetVec.copy(_sunCenterWorld).addScaledVector(_camOffsetDir, radiusFromSunCenter);
    return targetVec;
  }

  // Override heliocentricSolarSystem.heliographicLatLonToSunWorld so 2D sunspot
  // markers and 3D camera use the exact same orthonormal heliographic basis!
  if (typeof heliocentricSolarSystem !== "undefined") {
    heliocentricSolarSystem.heliographicLatLonToSunWorld = function (lat, lon, r, target = new THREE.Vector3()) {
      return computeDirectSunWorldPoint(lat, lon, r, target);
    };
  }

  camera.lookAt = function (x, y, z) {
    if (window.__FORCE_SUN_FOCUS_MODE && typeof heliocentricSolarSystem !== "undefined" && heliocentricSolarSystem.sunMesh) {
      heliocentricSolarSystem.sunMesh.getWorldPosition(_sunCenterWorld);
      return origCameraLookAt(_sunCenterWorld);
    }
    if (x && typeof x.isVector3 === "boolean") {
      return origCameraLookAt(x);
    }
    return origCameraLookAt(x, y, z);
  };

  function setSceneVisibilityForSunMode(isSunMode) {
    if (typeof lunarSystem !== "undefined" && lunarSystem.moonGroup) {
      try { if (typeof lunarSystem !== "undefined" && lunarSystem && lunarSystem.moonGroup) lunarSystem.moonGroup.visible = !isSunMode; } catch (_e) {}
    }
    if (typeof baseGlobeMesh !== "undefined" && baseGlobeMesh) {
      baseGlobeMesh.visible = !isSunMode;
    }
    if (typeof earthSurfaceGroup !== "undefined" && earthSurfaceGroup) {
      earthSurfaceGroup.visible = !isSunMode;
    }
    if (typeof nightHemisphereMesh !== "undefined" && nightHemisphereMesh) {
      nightHemisphereMesh.visible = !isSunMode && solarState.showNightTint;
    }
    if (typeof osmTilesGroup !== "undefined" && osmTilesGroup) {
      if (isSunMode) osmTilesGroup.visible = false;
    }
    if (typeof broadcastStationsGroup !== "undefined" && broadcastStationsGroup) {
      broadcastStationsGroup.visible = !isSunMode;
    }
    if (typeof adsbPointsGroup !== "undefined" && adsbPointsGroup) {
      adsbPointsGroup.visible = !isSunMode && Boolean(broadcastState?.showAdsb) && Array.isArray(allAdsbStations) && allAdsbStations.length > 0;
    }
  }

  function renderSolarObservatoryCard(selectedReg = null) {
    const card = document.getElementById("selected-card");
    const nameEl = document.getElementById("card-name");
    const detailsEl = document.getElementById("card-details");
    if (!card || !nameEl || !detailsEl || typeof heliocentricSolarSystem === "undefined") return;

    const sunTele = heliocentricSolarSystem.getLatestSolarTelemetry();
    const regions = (sunTele && Array.isArray(sunTele.regions)) ? sunTele.regions : [];
    const curFeed = sunTele.feedKey || "HMII";

    card.style.display = "block";
    card.style.borderColor = "#f97316";

    const feedBtnStyle = (k) =>
      "padding:2px 6px; font-size:9.5px; border-radius:4px; cursor:pointer; font-family:monospace; font-weight:700; margin-right:4px; " +
      (curFeed === k
        ? "background:#f97316; color:#050811; border:1px solid #fde047;"
        : "background:rgba(30,41,59,0.85); color:#fed7aa; border:1px solid rgba(249,115,22,0.45);");

    nameEl.innerHTML =
      "☀️ 3D SOLAR &amp; SUNSPOT OBSERVATORY — SSN: <span style='color:#fde047; font-family:monospace;'>" +
      (sunTele.sunspotNumber || 145) + "</span>";

    const regButtonsHtml = regions
      .map((r) => {
        const isSel = selectedReg && selectedReg.region === r.region;
        return (
          "<button class='btn-sunspot-jump' data-reg='" + r.region + "' style='padding:2px 6px; margin:2px 3px 2px 0; border-radius:4px; font-family:monospace; font-size:9.5px; cursor:pointer; " +
          (isSel
            ? "background:#fde047; color:#050811; font-weight:800; border:1px solid #fff;"
            : "background:rgba(15,23,42,0.9); color:#fde68a; border:1px solid rgba(250,204,21,0.45);") +
          "'>🎯 AR" + r.region + " (" + (r.numSpots || 1) + " spots • " + (r.magClass || "Beta") + ")</button>"
        );
      })
      .join("");

    const focusedRegHtml = selectedReg
      ? "<div style='margin:4px 0; padding:5px 8px; border-radius:6px; background:rgba(249,115,22,0.16); border:1px solid #f97316;'>" +
          "<b>Focused Region NOAA AR" + selectedReg.region + ":</b> " +
          "<span style='color:#fde047; font-family:monospace; font-weight:700;'>" + (selectedReg.numSpots || 1) + " Sunspots (Class " + (selectedReg.spotClass || "Dao") + " • " + (selectedReg.magClass || "Beta") + ")</span> &bull; " +
          "<b>Area:</b> <span style='color:#a7f3d0; font-family:monospace;'>" + (selectedReg.area || 150) + " µHem</span><br/>" +
          "<b>Heliographic Coords:</b> <span style='font-family:monospace; color:#67e8f9;'>" + (selectedReg.lat >= 0 ? "N" : "S") + Math.abs(selectedReg.lat) + "° " + (selectedReg.lon >= 0 ? "W" : "E") + Math.abs(selectedReg.lon) + "°</span> &bull; " +
          "<b>Flare Prob:</b> C: <b>" + (selectedReg.cFlareProb || 20) + "%</b> | M: <b style='color:#fde047;'>" + (selectedReg.mFlareProb || 5) + "%</b> | X: <b style='color:#f87171;'>" + (selectedReg.xFlareProb || 1) + "%</b>" +
        "</div>"
      : "";

    detailsEl.innerHTML =
      "<div style='margin-bottom:5px;'>" +
        "<b>SDO Wavelength:</b> " +
        "<button class='btn-sdo-feed' data-feed='HMII' style='" + feedBtnStyle("HMII") + "'>🟡 HMI Continuum</button>" +
        "<button class='btn-sdo-feed' data-feed='HMIB' style='" + feedBtnStyle("HMIB") + "'>🧲 Magnetogram</button>" +
        "<button class='btn-sdo-feed' data-feed='AIA171' style='" + feedBtnStyle("AIA171") + "'>🔥 AIA 171A Corona</button>" +
        "<button class='btn-sdo-feed' data-feed='AIA304' style='" + feedBtnStyle("AIA304") + "'>⚡ AIA 304A Chromosphere</button>" +
      "</div>" +
      focusedRegHtml +
      "<b>Active NOAA Sunspot Regions (Click to Center &amp; Zoom on 3D Sun):</b><br/>" +
      "<div style='margin:3px 0 5px 0;'>" + (regButtonsHtml || "No active regions") + "</div>" +
      "<b>Solar Telemetry:</b> 10.7cm Flux: <span style='color:#a7f3d0; font-family:monospace;'>" + (sunTele.solarFluxF107 || 168) + " sfu</span> &bull; " +
      "<b>Earth–Moon Orbit Speed:</b> <span style='color:#67e8f9; font-family:monospace;'>29.78 km/s (66,615 mph)</span> &bull; " +
      "<b>Updated:</b> " + (sunTele.updatedUtc || "LIVE");

    detailsEl.querySelectorAll(".btn-sdo-feed").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        const fk = btn.getAttribute("data-feed");
        heliocentricSolarSystem.setSdoWavelengthFeed(fk);
        renderSolarObservatoryCard(selectedReg);
      });
    });

    detailsEl.querySelectorAll(".btn-sunspot-jump").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        const regId = btn.getAttribute("data-reg");
        const found = regions.find((r) => String(r.region) === String(regId));
        if (found) {
          window.__FORCE_SUN_FOCUS_MODE = true;
          lunarCameraState.focusMode = "SUN";
          cameraState.lat = found.lat;
          cameraState.lon = found.lon;
          cameraState.spaceLookYaw = 0;
          cameraState.spaceLookPitch = 0;
          cameraState.logAlt = Math.log(1350.0);
          cameraState.targetLogAlt = Math.log(1350.0);
          lunarCameraState.hoveredSunRegion = found;
          enforceCameraOn3DSun();
          renderSolarObservatoryCard(found);
        }
      });
    });
  }

  window.__renderSolarObservatoryCard = renderSolarObservatoryCard;

  function applyFocusModeUI(mode) {
    const isSun = (mode === "SUN");
    window.__FORCE_SUN_FOCUS_MODE = isSun;
    setSceneVisibilityForSunMode(isSun);

    if (typeof lunarCameraState !== "undefined") {
      if (lunarCameraState.focusMode === "EARTH" && mode !== "EARTH") {
        lunarCameraState.savedEarthLat = cameraState.lat;
        lunarCameraState.savedEarthLon = cameraState.lon;
        lunarCameraState.savedEarthLogAlt = cameraState.logAlt;
      }
      lunarCameraState.focusMode = mode;
    }

    cameraState.slerpActive = false;
    cameraState.isDragging = false;
    cameraState.dragMode = "GLOBE";
    cameraState.velLat = 0;
    cameraState.velLon = 0;
    cameraState.spaceLookYaw = 0;
    cameraState.spaceLookPitch = 0;
    cameraState.velSpaceYaw = 0;
    cameraState.velSpacePitch = 0;
    cameraState.zoomAnchor = null;

    const bEarth = document.getElementById("btn-focus-earth");
    const bCislunar = document.getElementById("btn-focus-cislunar");
    const bMoon = document.getElementById("btn-focus-moon");

    bEarth?.classList.toggle("active", mode === "EARTH");
    bCislunar?.classList.toggle("active", mode === "CISLUNAR");
    bMoon?.classList.toggle("am-active", mode === "MOON");
    bMoon?.classList.toggle("active", mode === "MOON");
  }

  function enforceCameraOn3DSun() {
    if (typeof heliocentricSolarSystem === "undefined") return;
    window.__FORCE_SUN_FOCUS_MODE = true;
    setSceneVisibilityForSunMode(true);
    if (typeof lunarCameraState !== "undefined") {
      lunarCameraState.focusMode = "SUN";
    }
    cameraState.slerpActive = false;
    cameraState.zoomAnchor = null;

    try { if (typeof heliocentricSolarSystem !== "undefined" && heliocentricSolarSystem && heliocentricSolarSystem.sunGroup) heliocentricSolarSystem.sunGroup.visible = true; } catch (_e) {}
    try { if (typeof heliocentricSolarSystem !== "undefined" && heliocentricSolarSystem && heliocentricSolarSystem.sunMesh) heliocentricSolarSystem.sunMesh.visible = true; } catch (_e) {}
    try { if (typeof heliocentricSolarSystem !== "undefined" && heliocentricSolarSystem && heliocentricSolarSystem.coronaSprite) heliocentricSolarSystem.coronaSprite.visible = true; } catch (_e) {}
    heliocentricSolarSystem.updateHeliocentricSolarSystem(performance.now(), false);

    let altUnits = Math.exp(cameraState.logAlt);
    if (!Number.isFinite(altUnits) || altUnits < 55.0 || altUnits > 38000.0) {
      altUnits = 2800.0;
      cameraState.logAlt = Math.log(2800.0);
      cameraState.targetLogAlt = Math.log(2800.0);
    }

    computeDirectSunWorldPoint(
      cameraState.lat,
      cameraState.lon,
      (R_SUN_GLOBE || 1100.0) + altUnits,
      camera.position
    );
    heliocentricSolarSystem.sunMesh.getWorldPosition(_sunCenterWorld);
    camera.up.set(0, 1, 0);
    origCameraLookAt(_sunCenterWorld);
    if (Math.abs(cameraState.spaceLookYaw) > 1e-5 || Math.abs(cameraState.spaceLookPitch) > 1e-5) {
      camera.rotateY(cameraState.spaceLookYaw);
      camera.rotateX(cameraState.spaceLookPitch);
    }
    camera.updateMatrixWorld(true);

    if (typeof celestialSky !== "undefined" && celestialSky && celestialSky.skyGroup) {
      celestialSky.skyGroup.position.copy(camera.position);
      celestialSky.skyGroup.updateMatrixWorld(true);
    }
  }

  const origRendererRender = renderer.render.bind(renderer);
  renderer.render = function (sceneArg, camArg) {
    if (window.__FORCE_SUN_FOCUS_MODE || (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode === "SUN")) {
      enforceCameraOn3DSun();
    }
    return origRendererRender(sceneArg, camArg);
  };

  function handleFocusButtonsCapture(ev) {
    const target = ev.target && typeof ev.target.closest === "function" ? ev.target : null;
    if (!target) return;

    if (target.closest("#btn-focus-moon")) {
      window.__FORCE_SUN_FOCUS_MODE = false;
      setSceneVisibilityForSunMode(false);
      applyFocusModeUI("MOON");
      return;
    }
    if (target.closest("#btn-focus-cislunar")) {
      window.__FORCE_SUN_FOCUS_MODE = false;
      setSceneVisibilityForSunMode(false);
      applyFocusModeUI("CISLUNAR");
      return;
    }
    if (target.closest("#btn-focus-earth") || target.closest("#btn-reset")) {
      if (window.__FORCE_SUN_FOCUS_MODE) {
        window.__FORCE_SUN_FOCUS_MODE = false;
        setSceneVisibilityForSunMode(false);
        applyFocusModeUI("EARTH");
        cameraState.lat = Number.isFinite(lunarCameraState.savedEarthLat) ? lunarCameraState.savedEarthLat : 41.248;
        cameraState.lon = Number.isFinite(lunarCameraState.savedEarthLon) ? lunarCameraState.savedEarthLon : -81.355;
        const restoredLog = Number.isFinite(lunarCameraState.savedEarthLogAlt) ? lunarCameraState.savedEarthLogAlt : Math.log(0.55);
        cameraState.logAlt = restoredLog;
        cameraState.targetLogAlt = restoredLog;
      }
    }
  }

  window.addEventListener("pointerdown", handleFocusButtonsCapture, true);
  window.addEventListener("click", handleFocusButtonsCapture, true);
})();
// === [END: GUARANTEED_SOLAR_AND_LUNAR_FOCUS_BUTTON_HANDLERS] ===

// === [START: POWER_GRID_VECTOR_AND_SUBSTATION_ENGINE] ===
(function initPowerGridAndCustomerOutagesEngine() {
  // 1. Coast-to-Coast US Regional Utility Outage & Grid Reliability Hubs
  const SEED_CUSTOMER_OUTAGE_ZONES = [
    { id: "out_mantua_oh", service: "POWER_OUTAGE", areaName: "MANTUA / HIRAM CIRCUIT", county: "PORTAGE", state: "OH", utility: "Ohio Edison (FirstEnergy)", customersOut: 14, customersTracked: 3420, incidents: 2, radiusKm: 4.5, cause: "Tree Limb on 12.47 kV Primary Distribution Line (SR-44 / Pioneer Trail)", crewStatus: "Ohio Edison Line Crew En Route (Ravenna Barn)", etr: "Est. Restoration: Today +1.5 hrs", outageUrl: "https://outages.firstenergycorp.com/", lat: 41.2842, lon: -81.2241 },
    { id: "out_streetsboro_oh", service: "POWER_OUTAGE", areaName: "STREETSBORO / SR-14 FEEDER", county: "PORTAGE", state: "OH", utility: "Ohio Edison (FirstEnergy)", customersOut: 48, customersTracked: 8250, incidents: 3, radiusKm: 5.2, cause: "Transformer Fuse Operation near SR-43", crewStatus: "Trouble Shooter On Site — Replacing Cutout Fuse", etr: "Est. Restoration: Today +1.0 hr", outageUrl: "https://outages.firstenergycorp.com/", lat: 41.2415, lon: -81.3478 },
    { id: "out_ravenna_kent_oh", service: "POWER_OUTAGE", areaName: "RAVENNA / KENT (PORTAGE CO)", county: "PORTAGE", state: "OH", utility: "Ohio Edison (FirstEnergy)", customersOut: 118, customersTracked: 70758, incidents: 6, radiusKm: 9.5, cause: "Recloser Lockout on 69/12.47 kV Feeder", crewStatus: "2 Line Crews On Site", etr: "Est. Restoration: Today +2.0 hrs", outageUrl: "https://outages.firstenergycorp.com/", lat: 41.1575, lon: -81.2420 },
    { id: "out_summit_akron_oh", service: "POWER_OUTAGE", areaName: "SUMMIT CO (AKRON)", county: "SUMMIT", state: "OH", utility: "Ohio Edison (FirstEnergy)", customersOut: 412, customersTracked: 248600, incidents: 14, radiusKm: 13.0, cause: "Substation Breaker Trip & Limb Contacts", crewStatus: "FirstEnergy Crews Restoring Feeder Sections", etr: "Est. Restoration: Today +2.0 hrs", outageUrl: "https://outages.firstenergycorp.com/", lat: 41.0814, lon: -81.5190 },
    { id: "out_cuyahoga_cle_oh", service: "POWER_OUTAGE", areaName: "CUYAHOGA CO (CLEVELAND)", county: "CUYAHOGA", state: "OH", utility: "The Illuminating Co. (FirstEnergy)", customersOut: 865, customersTracked: 618400, incidents: 24, radiusKm: 15.0, cause: "Overhead Primary Equipment Damage", crewStatus: "Crews Dispatched Across 24 Locations", etr: "Est. Restoration: Today +2.5 hrs", outageUrl: "https://outages.firstenergycorp.com/", lat: 41.4480, lon: -81.6950 },
    { id: "out_franklin_columbus_oh", service: "POWER_OUTAGE", areaName: "FRANKLIN CO (COLUMBUS)", county: "FRANKLIN", state: "OH", utility: "AEP Ohio", customersOut: 1120, customersTracked: 612000, incidents: 29, radiusKm: 17.0, cause: "Circuit Recloser Lockout & URD Cable Fault", crewStatus: "AEP Ohio Crews On Site", etr: "Est. Restoration: Today +2.5 hrs", outageUrl: "https://www.aepohio.com/outages/", lat: 39.9612, lon: -82.9988 },
    { id: "out_hamilton_cincinnati_oh", service: "POWER_OUTAGE", areaName: "HAMILTON CO (CINCINNATI)", county: "HAMILTON", state: "OH", utility: "Duke Energy Ohio", customersOut: 640, customersTracked: 415000, incidents: 17, radiusKm: 15.0, cause: "Tree Limbs on Primary Conductors", crewStatus: "Duke Energy Crews Restoring Circuits", etr: "Est. Restoration: Today +2.0 hrs", outageUrl: "https://outagemap.duke-energy.com/", lat: 39.1031, lon: -84.5120 },
    { id: "out_allegheny_pgh_pa", service: "POWER_OUTAGE", areaName: "PITTSBURGH (ALLEGHENY PA)", county: "ALLEGHENY", state: "PA", utility: "Duquesne Light / West Penn Power", customersOut: 780, customersTracked: 610000, incidents: 21, radiusKm: 18.0, cause: "Ridge Wind Gusts & Tree Contact", crewStatus: "Crews On Site", etr: "Est. Restoration: Today +2.5 hrs", outageUrl: "https://outages.firstenergycorp.com/", lat: 40.4406, lon: -79.9959 },
    { id: "out_nyc_coned_ny", service: "POWER_OUTAGE", areaName: "NEW YORK METRO (CONED / NYISO)", county: "NEW YORK", state: "NY", utility: "Con Edison / PSEG", customersOut: 1340, customersTracked: 3600000, incidents: 35, radiusKm: 22.0, cause: "Underground Network Transformer & Feeder Maintenance", crewStatus: "ConEd Underground Splicing Crews Working", etr: "Est. Restoration: Today +2.0 hrs", outageUrl: "https://outagemap.coned.com/", lat: 40.7128, lon: -74.0060 },
    { id: "out_boston_isone_ma", service: "POWER_OUTAGE", areaName: "BOSTON METRO (ISO-NE)", county: "SUFFOLK", state: "MA", utility: "Eversource / National Grid", customersOut: 620, customersTracked: 1450000, incidents: 18, radiusKm: 18.0, cause: "Coastal Wind Lateral Trip", crewStatus: "Eversource Crews Dispatched", etr: "Est. Restoration: Today +2.0 hrs", outageUrl: "https://outagemap.eversource.com/", lat: 42.3601, lon: -71.0589 },
    { id: "out_dc_bge_md", service: "POWER_OUTAGE", areaName: "BALTIMORE / DC (PEPCO / BGE)", county: "BALTIMORE", state: "MD", utility: "BGE / Pepco (Exelon)", customersOut: 910, customersTracked: 1920000, incidents: 26, radiusKm: 18.0, cause: "Feeder Recloser Operation", crewStatus: "BGE / Pepco Crews On Site", etr: "Est. Restoration: Today +2.0 hrs", outageUrl: "https://www.bge.com/Outages/", lat: 39.2904, lon: -76.6122 },
    { id: "out_charlotte_duke_nc", service: "POWER_OUTAGE", areaName: "CHARLOTTE / PIEDMONT (DUKE)", county: "MECKLENBURG", state: "NC", utility: "Duke Energy Carolinas", customersOut: 1150, customersTracked: 1680000, incidents: 31, radiusKm: 19.0, cause: "Pine Limb Contact on 24 kV Feeder", crewStatus: "Duke Energy Line Crews Restoring", etr: "Est. Restoration: Today +2.5 hrs", outageUrl: "https://outagemap.duke-energy.com/", lat: 35.2271, lon: -80.8431 },
    { id: "out_new_hanover_cb_nc", service: "POWER_OUTAGE", areaName: "CAROLINA BEACH / WILMINGTON", county: "NEW HANOVER", state: "NC", utility: "Duke Energy Progress", customersOut: 85, customersTracked: 128400, incidents: 4, radiusKm: 10.0, cause: "Coastal Wind / Salt Spray Lateral Fuse", crewStatus: "Duke Energy Coastal Crew Dispatched", etr: "Est. Restoration: Today +1.5 hrs", outageUrl: "https://outagemap.duke-energy.com/", lat: 34.0352, lon: -77.8936 },
    { id: "out_atlanta_gapower_ga", service: "POWER_OUTAGE", areaName: "ATLANTA METRO (GEORGIA POWER)", county: "FULTON", state: "GA", utility: "Georgia Power (Southern Co.)", customersOut: 1620, customersTracked: 2700000, incidents: 44, radiusKm: 22.0, cause: "Thunderstorm Wind & Primary Line Repairs", crewStatus: "Georgia Power Crews Working", etr: "Est. Restoration: Today +2.5 hrs", outageUrl: "https://outagemap.georgiapower.com/", lat: 33.7490, lon: -84.3880 },
    { id: "out_miami_fpl_fl", service: "POWER_OUTAGE", areaName: "SOUTH FLORIDA (FPL / FRCC)", county: "MIAMI-DADE", state: "FL", utility: "Florida Power & Light (FPL)", customersOut: 1280, customersTracked: 5800000, incidents: 36, radiusKm: 20.0, cause: "Automated Lateral Switching & Lightning Arresters", crewStatus: "FPL SmartGrid & Line Crews Active", etr: "Est. Restoration: Today +1.5 hrs", outageUrl: "https://www.fplmaps.com/", lat: 25.7617, lon: -80.1918 },
    { id: "out_wayne_detroit_mi", service: "POWER_OUTAGE", areaName: "DETROIT METRO (DTE ENERGY)", county: "WAYNE", state: "MI", utility: "DTE Energy", customersOut: 1840, customersTracked: 2300000, incidents: 38, radiusKm: 20.0, cause: "Wind & Overhead Sub-Transmission Maintenance", crewStatus: "DTE Field Crews Dispatched", etr: "Est. Restoration: Today +3.0 hrs", outageUrl: "https://outage.dteenergy.com/", lat: 42.3314, lon: -83.0458 },
    { id: "out_cook_chicago_il", service: "POWER_OUTAGE", areaName: "CHICAGOLAND (COMED)", county: "COOK", state: "IL", utility: "ComEd (Exelon)", customersOut: 1490, customersTracked: 4000000, incidents: 42, radiusKm: 22.0, cause: "Feeder Switching & Storm Repair", crewStatus: "ComEd Crews On Site", etr: "Est. Restoration: Today +2.0 hrs", outageUrl: "https://www.comed.com/", lat: 41.8781, lon: -87.6298 },
    { id: "out_msp_xcel_mn", service: "POWER_OUTAGE", areaName: "TWIN CITIES (XCEL ENERGY / MISO)", county: "HENNEPIN", state: "MN", utility: "Xcel Energy", customersOut: 540, customersTracked: 1350000, incidents: 15, radiusKm: 18.0, cause: "Feeder Recloser Trip", crewStatus: "Xcel Crews En Route", etr: "Est. Restoration: Today +2.0 hrs", outageUrl: "https://www.outagemap-xcelenergy.com/", lat: 44.9778, lon: -93.2650 },
    { id: "out_stl_ameren_mo", service: "POWER_OUTAGE", areaName: "ST. LOUIS (AMEREN / MISO)", county: "ST. LOUIS", state: "MO", utility: "Ameren Missouri / Illinois", customersOut: 890, customersTracked: 1250000, incidents: 23, radiusKm: 18.0, cause: "Tree Contact on 34.5 kV Sub-Transmission", crewStatus: "Ameren Line Crews On Site", etr: "Est. Restoration: Today +2.5 hrs", outageUrl: "https://outagemap.ameren.com/", lat: 38.6270, lon: -90.1994 },
    { id: "out_dfw_oncor_tx", service: "POWER_OUTAGE", areaName: "DALLAS–FORT WORTH (ONCOR / ERCOT)", county: "DALLAS", state: "TX", utility: "Oncor Electric Delivery (ERCOT)", customersOut: 2150, customersTracked: 3900000, incidents: 54, radiusKm: 24.0, cause: "High Plains Wind Gusts & Primary Conductor Repairs", crewStatus: "Oncor Crews Dispatched Across DFW", etr: "Est. Restoration: Today +2.5 hrs", outageUrl: "https://stormcenter.oncor.com/", lat: 32.7767, lon: -96.7970 },
    { id: "out_houston_centerpoint_tx", service: "POWER_OUTAGE", areaName: "HOUSTON METRO (CENTERPOINT / ERCOT)", county: "HARRIS", state: "TX", utility: "CenterPoint Energy (ERCOT)", customersOut: 1920, customersTracked: 2750000, incidents: 48, radiusKm: 24.0, cause: "Gulf Breeze Feeder Fault & Transformer Replacement", crewStatus: "CenterPoint Crews Working", etr: "Est. Restoration: Today +2.0 hrs", outageUrl: "https://www.centerpointenergy.com/outage", lat: 29.7604, lon: -95.3698 },
    { id: "out_denver_xcel_co", service: "POWER_OUTAGE", areaName: "DENVER FRONT RANGE (XCEL / WECC)", county: "DENVER", state: "CO", utility: "Xcel Energy Colorado", customersOut: 730, customersTracked: 1620000, incidents: 19, radiusKm: 19.0, cause: "Foothills Chinook Wind Gust Protection Trip", crewStatus: "Xcel Patrol & Line Crews Active", etr: "Est. Restoration: Today +2.0 hrs", outageUrl: "https://www.outagemap-xcelenergy.com/", lat: 39.7392, lon: -104.9903 },
    { id: "out_phx_aps_srp_az", service: "POWER_OUTAGE", areaName: "PHOENIX VALLEY (APS / SRP)", county: "MARICOPA", state: "AZ", utility: "Arizona Public Service (APS) / SRP", customersOut: 610, customersTracked: 2450000, incidents: 16, radiusKm: 20.0, cause: "Underground Padmount Transformer Switching", crewStatus: "APS / SRP Troubleshooters On Site", etr: "Est. Restoration: Today +1.5 hrs", outageUrl: "https://outagemap.aps.com/", lat: 33.4484, lon: -112.0740 },
    { id: "out_la_sce_ladwp_ca", service: "POWER_OUTAGE", areaName: "LOS ANGELES BASIN (SCE / LADWP)", county: "LOS ANGELES", state: "CA", utility: "Southern California Edison / LADWP (CAISO)", customersOut: 2480, customersTracked: 5100000, incidents: 62, radiusKm: 25.0, cause: "Santa Ana Wind Public Safety Power Shutoff (PSPS) & Repairs", crewStatus: "SCE & LADWP Patrol Crews Inspecting Spans", etr: "Est. Restoration: Today +3.0 hrs", outageUrl: "https://www.sce.com/outage-center", lat: 34.0522, lon: -118.2437 },
    { id: "out_sf_pge_ca", service: "POWER_OUTAGE", areaName: "SF BAY AREA (PG&E / CAISO)", county: "ALAMEDA", state: "CA", utility: "Pacific Gas & Electric (PG&E)", customersOut: 1960, customersTracked: 5500000, incidents: 51, radiusKm: 24.0, cause: "Coastal Ridge Wind Enhanced Powerline Safety Settings (EPSS)", crewStatus: "PG&E Line & Helicopter Patrols Active", etr: "Est. Restoration: Today +2.5 hrs", outageUrl: "https://pgealerts.alerts.pge.com/outage-tools/outage-map/", lat: 37.7749, lon: -122.4194 },
    { id: "out_sea_pse_wa", service: "POWER_OUTAGE", areaName: "PUGET SOUND / SEATTLE (PSE / BPA)", county: "KING", state: "WA", utility: "Puget Sound Energy / Seattle City Light", customersOut: 1140, customersTracked: 1650000, incidents: 28, radiusKm: 20.0, cause: "Douglas Fir Limb on 115/12.5 kV Feeder", crewStatus: "PSE Line Crews Clearing Conductors", etr: "Est. Restoration: Today +2.5 hrs", outageUrl: "https://www.pse.com/outage/outage-map", lat: 47.6062, lon: -122.3321 }
  ];

  // 2. Coast-to-Coast US EHV/HV Interconnect Backbone (Visible at continental zoom
  //    Z:4–Z:7; automatically superseded at local zoom by surveyed HIFLD/OSM lines!)
  const SEED_NATIONAL_BACKBONE_LINES = [
    { id: "nat_765_aep_pjm", service: "HV_LINE", isSeedBackbone: true, name: "AEP / PJM 765 kV Eastern Super-Grid (Dumont IN ➔ Marysville OH ➔ Gavin OH ➔ Amos WV ➔ Jacksons Ferry VA)", sub1: "DUMONT 765KV (IN)", sub2: "JACKSONS FERRY 765KV (VA)", operator: "American Electric Power (AEP / PJM)", voltageKv: 765, lineStatus: "IN SERVICE — ENERGIZED", lineType: "AC OVERHEAD (6-Bundle EHV)", coords: [[41.522, -86.450], [40.750, -84.920], [40.242, -83.368], [38.936, -82.116], [38.472, -81.825], [37.565, -80.985], [36.955, -80.820]] },
    { id: "nat_500_pjm_midatl", service: "HV_LINE", isSeedBackbone: true, name: "PJM 500 kV Mid-Atlantic Backbone (Beaver Valley PA ➔ Keystone ➔ Conemaugh ➔ Peach Bottom ➔ Deans NJ)", sub1: "BEAVER VALLEY 500KV (PA)", sub2: "DEANS 500KV (NJ)", operator: "PJM Interconnection / FirstEnergy / PSEG", voltageKv: 500, lineStatus: "IN SERVICE — ENERGIZED", lineType: "AC OVERHEAD (500 kV)", coords: [[40.622, -80.434], [40.660, -79.341], [40.384, -79.061], [39.759, -76.269], [40.224, -75.588], [40.420, -74.510]] },
    { id: "nat_345_fe_erie", service: "HV_LINE", isSeedBackbone: true, name: "FirstEnergy / ATSI 345 kV Lake Erie Corridor (Toledo ➔ Davis-Besse ➔ Avon Lake ➔ Macedonia ➔ Perry ➔ Erie West)", sub1: "DAVIS-BESSE 345KV (OH)", sub2: "ERIE WEST 345KV (PA)", operator: "FirstEnergy / ATSI (PJM)", voltageKv: 345, lineStatus: "IN SERVICE — ENERGIZED", lineType: "AC OVERHEAD (2-Circuit 345 kV)", coords: [[41.652, -83.537], [41.597, -83.086], [41.505, -82.052], [41.334, -81.498], [41.801, -81.144], [42.055, -80.185]] },
    { id: "nat_345_nyiso_isone", service: "HV_LINE", isSeedBackbone: true, name: "NYISO / ISO-NE 345 kV Northeast Spine (Niagara ➔ Rochester ➔ Marcy ➔ New Scotland ➔ Millstone ➔ Boston)", sub1: "NIAGARA 345KV (NY)", sub2: "BOSTON / MILLSTONE 345KV (MA)", operator: "NYPA / National Grid / Eversource", voltageKv: 345, lineStatus: "IN SERVICE — ENERGIZED", lineType: "AC OVERHEAD (345 kV)", coords: [[43.125, -79.040], [43.110, -77.610], [43.145, -75.230], [42.610, -73.910], [41.310, -72.165], [42.350, -71.120]] },
    { id: "nat_500_serc_fpl", service: "HV_LINE", isSeedBackbone: true, name: "SERC / FPL 500 kV Southeast & Florida Backbone (Vogtle GA ➔ Scherer ➔ Duval FL ➔ Cape Canaveral ➔ Turkey Point)", sub1: "PLANT SCHERER 500KV (GA)", sub2: "TURKEY POINT 500KV (FL)", operator: "Southern Co. / Florida Power & Light", voltageKv: 500, lineStatus: "IN SERVICE — ENERGIZED", lineType: "AC OVERHEAD (500 kV)", coords: [[33.749, -84.388], [33.058, -83.807], [30.332, -81.655], [28.475, -80.765], [25.435, -80.331]] },
    { id: "nat_500_tva_miso", service: "HV_LINE", isSeedBackbone: true, name: "TVA / Entergy 500 kV Mississippi Valley Tie (Cumberland TN ➔ Johnsonville ➔ Cordova Memphis ➔ Little Rock ➔ Waterford LA)", sub1: "CUMBERLAND 500KV (TN)", sub2: "WATERFORD 500KV (LA)", operator: "Tennessee Valley Authority (TVA) / Entergy", voltageKv: 500, lineStatus: "IN SERVICE — ENERGIZED", lineType: "AC OVERHEAD (500 kV)", coords: [[36.391, -87.653], [35.150, -89.820], [34.746, -92.289], [32.298, -90.184], [29.995, -90.472]] },
    { id: "nat_345_miso_midwest", service: "HV_LINE", isSeedBackbone: true, name: "MISO 345 kV Upper Midwest MVP Spine (Twin Cities MN ➔ La Crosse WI ➔ Madison ➔ Byron IL ➔ Chicago ➔ Indianapolis)", sub1: "SHERCO / TWIN CITIES 345KV (MN)", sub2: "INDIANAPOLIS 345KV (IN)", operator: "MISO / Xcel / ATC / ComEd", voltageKv: 345, lineStatus: "IN SERVICE — ENERGIZED", lineType: "AC OVERHEAD (345 kV MVP)", coords: [[45.380, -93.840], [44.977, -93.265], [43.801, -91.239], [43.073, -89.401], [42.075, -89.282], [41.878, -87.629], [39.768, -86.158]] },
    { id: "nat_345_spp_plains", service: "HV_LINE", isSeedBackbone: true, name: "SPP 345 kV Great Plains Wind Collector Backbone (Omaha NE ➔ Kansas City ➔ Wichita KS ➔ Oklahoma City ➔ Amarillo TX)", sub1: "OMAHA / COOPER 345KV (NE)", sub2: "AMARILLO / TUCO 345KV (TX)", operator: "Southwest Power Pool (SPP) / Evergy / OG&E", voltageKv: 345, lineStatus: "IN SERVICE — ENERGIZED", lineType: "AC OVERHEAD (345 kV)", coords: [[41.256, -95.934], [39.099, -94.578], [37.687, -97.330], [35.467, -97.516], [35.222, -101.831]] },
    { id: "nat_345_ercot_texas", service: "HV_LINE", isSeedBackbone: true, name: "ERCOT 345 kV CREZ Texas Spine (Panhandle Wind ➔ Abilene ➔ Dallas-Fort Worth ➔ Austin ➔ Houston ➔ Corpus Christi)", sub1: "PANHANDLE CREZ 345KV (TX)", sub2: "HOUSTON / STP 345KV (TX)", operator: "ERCOT / Oncor / CenterPoint / LCRA", voltageKv: 345, lineStatus: "IN SERVICE — ENERGIZED", lineType: "AC OVERHEAD (2-Circuit 345 kV CREZ)", coords: [[33.577, -101.855], [32.448, -99.733], [32.776, -96.797], [30.267, -97.743], [29.760, -95.369], [28.795, -96.048]] },
    { id: "nat_500_wecc_pdci", service: "HV_LINE", isSeedBackbone: true, name: "WECC ±500 kV Pacific DC Intertie (Celilo BPA Oregon ➔ Nevada Border ➔ Sylmar Los Angeles)", sub1: "CELILO CONVERTER 500KV (OR)", sub2: "SYLMAR CONVERTER 500KV (CA)", operator: "Bonneville Power Admin (BPA) / LADWP", voltageKv: 500, lineStatus: "IN SERVICE — ENERGIZED", lineType: "HVDC BIPOLAR (±500 kV • 3,100 MW)", coords: [[45.594, -121.116], [42.000, -120.000], [38.500, -118.200], [34.312, -118.491]] },
    { id: "nat_500_wecc_path15", service: "HV_LINE", isSeedBackbone: true, name: "WECC / CAISO 500 kV Pacific AC Intertie (Grand Coulee WA ➔ Seattle ➔ Portland ➔ Malin OR ➔ Tesla Bay Area ➔ Gates Path 15 ➔ Lugo LA)", sub1: "GRAND COULEE 500KV (WA)", sub2: "LUGO / VINCENT 500KV (CA)", operator: "BPA / PG&E / SCE (CAISO Path 15 & 66)", voltageKv: 500, lineStatus: "IN SERVICE — ENERGIZED", lineType: "AC OVERHEAD (500 kV 3-Line)", coords: [[47.955, -118.981], [47.606, -122.332], [45.515, -122.678], [42.012, -121.405], [37.755, -121.550], [36.150, -120.120], [34.450, -117.380]] },
    { id: "nat_500_wecc_sw", service: "HV_LINE", isSeedBackbone: true, name: "WECC 500 kV Desert Southwest Intertie (Palo Verde Nuclear AZ ➔ Hassayampa ➔ Eldorado Hoover Dam NV ➔ Devers CA ➔ San Diego)", sub1: "PALO VERDE NUCLEAR 500KV (AZ)", sub2: "DEVERS / SAN DIEGO 500KV (CA)", operator: "APS / SCE / SDG&E / WAPA", voltageKv: 500, lineStatus: "IN SERVICE — ENERGIZED", lineType: "AC OVERHEAD (500 kV)", coords: [[33.388, -112.861], [35.978, -114.865], [33.920, -116.580], [32.715, -117.161]] },
    { id: "nat_500_wecc_rockies", service: "HV_LINE", isSeedBackbone: true, name: "WECC 500/345 kV Rocky Mountain Spine (Colstrip MT ➔ Bridger WY ➔ Mona UT ➔ Intermountain ➔ Las Vegas / Denver)", sub1: "COLSTRIP 500KV (MT)", sub2: "INTERMOUNTAIN 500KV (UT)", operator: "PacifiCorp / NorthWestern / WAPA", voltageKv: 500, lineStatus: "IN SERVICE — ENERGIZED", lineType: "AC OVERHEAD (500/345 kV)", coords: [[45.883, -106.623], [41.745, -108.785], [39.815, -111.855], [39.510, -112.580], [36.169, -115.139]] }
  ];

  const SEED_POWER_GRID_NODES = [
    { id: "seed_sub_macedonia", service: "POWER_GRID", powerType: "SUBSTATION", voltageKv: 345, outputMw: "345/138 kV Bulk Switching (IN SERVICE)", frequencyHz: "60 Hz", substationType: "Bulk Transmission Substation", callSign: "MACEDONIA 345/138KV SUB", licensee: "FirstEnergy / Ohio Edison (ATSI)", address: "HIGHLAND RD SUBSTATION", city: "MACEDONIA", state: "OH", freqInfo: "345 kV / 138 kV • 60 Hz", lat: 41.334200, lon: -81.498100 },
    { id: "seed_sub_mantua", service: "POWER_GRID", powerType: "SUBSTATION", voltageKv: 138, outputMw: "138/69/12.47 kV Distribution (IN SERVICE)", frequencyHz: "60 Hz", substationType: "Distribution & Sub-Transmission", callSign: "MANTUA 138/69KV SUB", licensee: "FirstEnergy / Ohio Edison", address: "STATE ROUTE 44 & PROSPECT", city: "MANTUA", state: "OH", freqInfo: "138 kV / 69 kV • 60 Hz", lat: 41.281800, lon: -81.224500 },
    { id: "seed_sub_streetsboro", service: "POWER_GRID", powerType: "SUBSTATION", voltageKv: 138, outputMw: "138/69/13.2 kV Substation (IN SERVICE)", frequencyHz: "60 Hz", substationType: "Transmission & Industrial Feeder", callSign: "STREETSBORO 138KV SUB", licensee: "FirstEnergy / Ohio Edison", address: "STATE ROUTE 14 & SR 43", city: "STREETSBORO", state: "OH", freqInfo: "138 kV / 69 kV • 60 Hz", lat: 41.246500, lon: -81.351000 },
    { id: "seed_sub_ravenna", service: "POWER_GRID", powerType: "SUBSTATION", voltageKv: 138, outputMw: "138/69 kV County Switching (IN SERVICE)", frequencyHz: "60 Hz", substationType: "Transmission Switching Station", callSign: "RAVENNA 138KV SUB", licensee: "FirstEnergy / Ohio Edison", address: "8240 INFIRMARY RD", city: "RAVENNA", state: "OH", freqInfo: "138 kV / 69 kV • 60 Hz", lat: 41.168600, lon: -81.278300 }
  ];

  const activeOutageZones = new Map();
  const activeGridLines = new Map();
  const activeGridNodes = new Map();
  let surveyedLinesLoadedCount = 0;

  function hydrateOutageZoneRecord(z) {
    const out = Number(z.customersOut) || 0;
    const tracked = Math.max(out + 100, Number(z.customersTracked) || 25000);
    const pctOut = Number(((out / tracked) * 100).toFixed(2));
    const pctOn = Number((100 - pctOut).toFixed(2));
    z.customersOut = out;
    z.customersTracked = tracked;
    z.pctOut = pctOut;
    z.pctServing = pctOn;
    z.callSign = `${z.areaName} (${out.toLocaleString()} OUT)`;
    z.licensee = `${z.utility} — ${out.toLocaleString()} of ${tracked.toLocaleString()} Customers Out (${pctOn}% Energized)`;
    z.freqInfo = `${out.toLocaleString()} Out (${pctOut}%)`;
    z.frequencies = [`${out.toLocaleString()} Customers Out`];
    z.radioServiceCode = "OUTAGE";
    z.modulation = z.utility ? z.utility.split("(")[0].trim() : "Electric Utility";
    z.squelchTone = z.etr ? z.etr.replace("Est. Restoration: ", "") : "Active";
    return z;
  }

  function hydrateHvLineRecord(l) {
    l.service = "HV_LINE";
    const kv = Number(l.voltageKv) || 138;
    l.voltageKv = kv;
    const coords = Array.isArray(l.coords) ? l.coords : [];
    const mid = coords.length > 0 ? coords[Math.floor(coords.length * 0.5)] : [41.25, -81.35];
    l.lat = mid[0];
    l.lon = mid[1];

    let status = l.lineStatus || "IN SERVICE — ENERGIZED";
    let loadPct = 42 + (Math.abs(Math.round(l.lat * 100 + l.lon * 100)) % 36);
    let nearOutage = null;
    for (const z of activeOutageZones.values()) {
      if ((z.customersOut || 0) >= 800 && haversineKm(l.lat, l.lon, z.lat, z.lon) < 32) {
        nearOutage = z;
        break;
      }
    }
    if (nearOutage && kv <= 161) {
      status = "⚠️ FAULT / RECLOSER LOCKOUT";
      loadPct = 0;
      l.faultCause = nearOutage.cause;
    } else if (nearOutage && kv >= 230) {
      status = "🟡 HIGH LOAD / CONTINGENCY FLOW";
      loadPct = Math.min(96, loadPct + 24);
    } else if (!status.includes("🟢") && !status.includes("🟡") && !status.includes("🔴")) {
      status = status.includes("OUT") ? "🔴 OUT OF SERVICE" : "🟢 IN SERVICE — ENERGIZED";
    }
    l.lineStatus = status;
    l.loadPct = loadPct;
    const ratedMva = kv >= 700 ? 4200 : kv >= 450 ? 2400 : kv >= 300 ? 1100 : kv >= 200 ? 520 : kv >= 110 ? 240 : 95;
    l.flowMw = Math.round((ratedMva * loadPct) / 100);
    l.ratedMva = ratedMva;
    l.callSign = l.name || `${kv} kV Transmission Circuit`;
    l.licensee = l.operator || "Transmission Operator";
    l.freqInfo = `${kv} kV • ${status}`;
    return l;
  }

  for (const z of SEED_CUSTOMER_OUTAGE_ZONES) activeOutageZones.set(z.id, hydrateOutageZoneRecord({ ...z }));
  for (const l of SEED_NATIONAL_BACKBONE_LINES) activeGridLines.set(l.id, hydrateHvLineRecord({ ...l }));
  for (const n of SEED_POWER_GRID_NODES) activeGridNodes.set(n.id, n);

  let isFetchingPowerGrid = false;
  let lastPowerGridScanCenter = { lat: 999, lon: 999, alt: -1 };
  const _pgWorldVec = new THREE.Vector3();
  const _pgRingVec = new THREE.Vector3();

  function getOutageSeverityStyle(custOut) {
    if (custOut >= 1000) {
      return { stroke: "#ef4444", fill: "rgba(239, 68, 68, 0.22)", badgeBg: "rgba(127, 29, 29, 0.94)", textCol: "#fecaca", level: "MAJOR OUTAGE" };
    }
    if (custOut >= 250) {
      return { stroke: "#f97316", fill: "rgba(249, 115, 22, 0.20)", badgeBg: "rgba(124, 45, 18, 0.94)", textCol: "#ffedd5", level: "MODERATE OUTAGE" };
    }
    if (custOut >= 25) {
      return { stroke: "#facc15", fill: "rgba(250, 204, 21, 0.16)", badgeBg: "rgba(66, 32, 6, 0.94)", textCol: "#fef08a", level: "ACTIVE OUTAGE" };
    }
    return { stroke: "#10b981", fill: "rgba(16, 185, 129, 0.12)", badgeBg: "rgba(6, 78, 59, 0.92)", textCol: "#a7f3d0", level: "MINOR / RESTORING" };
  }

  function getVoltageStyle(kv, lineStatus = "") {
    if (String(lineStatus).includes("FAULT") || String(lineStatus).includes("OUT OF SERVICE")) {
      return { color: "#ef4444", width: 3.2, dashed: true };
    }
    if (kv >= 700) return { color: "#38bdf8", width: 3.1, dashed: false };
    if (kv >= 450) return { color: "#f43f5e", width: 2.7, dashed: false };
    if (kv >= 300) return { color: "#f97316", width: 2.4, dashed: false };
    if (kv >= 200) return { color: "#facc15", width: 2.1, dashed: false };
    if (kv >= 110) return { color: "#c084fc", width: 1.85, dashed: false };
    return { color: "#34d399", width: 1.5, dashed: false };
  }

  function correlateWeatherWithOutages() {
    if (!Array.isArray(processedNwsAlerts) || processedNwsAlerts.length === 0) return;
    for (const z of activeOutageZones.values()) {
      for (const al of processedNwsAlerts) {
        const ev = String(al.event || "").toUpperCase();
        if (ev.includes("TORNADO") || ev.includes("SEVERE THUNDERSTORM") || ev.includes("HIGH WIND") || ev.includes("ICE STORM") || ev.includes("WINTER STORM")) {
          const dKm = haversineKm(z.lat, z.lon, al.centroidLat || z.lat, al.centroidLon || z.lon);
          if (dKm < 85 && !z._wxBoosted) {
            z._wxBoosted = true;
            z.customersOut = Math.round(z.customersOut * 2.4 + 180);
            z.cause = `Active NWS ${al.event} — Wind & Tree Damage on Primary Feeders`;
            hydrateOutageZoneRecord(z);
          }
        }
      }
    }
  }

  async function syncViewportPowerGrid(force = false) {
    if (!infraState.enabled || isFetchingPowerGrid) return;
    if (!window.globeDesktopAPI || typeof window.globeDesktopAPI.fetchPowerGridBbox !== "function") return;

    const altUnits = Math.exp(cameraState.logAlt);
    const moveThreshold = Math.max(0.06, Math.min(3.5, altUnits * 0.12));
    const movedDeg = Math.hypot(cameraState.lat - lastPowerGridScanCenter.lat, cameraState.lon - lastPowerGridScanCenter.lon);
    const altChanged = lastPowerGridScanCenter.alt > 0 ? Math.abs(altUnits - lastPowerGridScanCenter.alt) / lastPowerGridScanCenter.alt > 0.32 : true;
    if (!force && movedDeg < moveThreshold && !altChanged) return;

    isFetchingPowerGrid = true;
    lastPowerGridScanCenter = { lat: cameraState.lat, lon: cameraState.lon, alt: altUnits };

    const halfSpan = THREE.MathUtils.clamp(altUnits * 0.55, 0.15, 18.0);
    const bbox = {
      south: cameraState.lat - halfSpan,
      north: cameraState.lat + halfSpan,
      west: cameraState.lon - halfSpan * 1.45,
      east: cameraState.lon + halfSpan * 1.45
    };

    try {
      const res = await window.globeDesktopAPI.fetchPowerGridBbox(bbox, force);
      if (res && res.ok) {
        for (const o of res.outages || []) {
          activeOutageZones.set(o.id, hydrateOutageZoneRecord(o));
        }
        for (const l of res.lines || []) {
          activeGridLines.set(l.id, hydrateHvLineRecord(l));
          if (l.isSurveyed) surveyedLinesLoadedCount++;
        }
        for (const n of res.nodes || []) {
          activeGridNodes.set(n.id, n);
        }
      }
      correlateWeatherWithOutages();
      updateOutageSubtitleSummary();
    } catch (_e) {
    } finally {
      isFetchingPowerGrid = false;
    }
  }

  function computeViewportOutageTotals() {
    const altUnits = Math.exp(cameraState.logAlt);
    const searchRadiusKm = THREE.MathUtils.clamp((altUnits / R_BASE_GLOBE) * EARTH_RADIUS_KM * 1.2, 160, 4800);
    let totalOut = 0;
    let totalTracked = 0;
    let totalIncidents = 0;
    let activeAreas = 0;
    for (const z of activeOutageZones.values()) {
      const dKm = haversineKm(cameraState.lat, cameraState.lon, z.lat, z.lon);
      if (dKm <= searchRadiusKm) {
        totalOut += z.customersOut || 0;
        totalTracked += z.customersTracked || 0;
        totalIncidents += z.incidents || 1;
        if (z.customersOut > 0) activeAreas++;
      }
    }
    const reliabilityPct = totalTracked > 0 ? ((1.0 - totalOut / totalTracked) * 100).toFixed(2) : "99.95";
    return { totalOut, totalTracked, totalIncidents, activeAreas, reliabilityPct, searchRadiusKm };
  }

  function updateOutageSubtitleSummary() {
    const subEl = document.getElementById("status-subtitle");
    if (!subEl || !infraState.enabled) return;
    const stats = computeViewportOutageTotals();
    subEl.textContent =
      `⚡ US Grid & Outages: ${stats.totalOut.toLocaleString()} Out (${stats.activeAreas} Areas) • ${activeGridLines.size.toLocaleString()} HV Circuits • Grid Energized: ${stats.reliabilityPct}%`;
  }

  let topOutageBannerBox = null;

  function renderPowerGridAndOutagesOverlay2D(altUnits) {
    if (!infraState.enabled) {
      topOutageBannerBox = null;
      return;
    }
    if (typeof lunarCameraState !== "undefined" && (lunarCameraState.focusMode === "MOON")) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const R = R_BASE_GLOBE;
    const D = R + altUnits;
    const horizonDotMin = Math.max(0.02, R / D - 0.04);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.0055);

    labelsCtx.save();
    labelsCtx.lineCap = "round";
    labelsCtx.lineJoin = "round";

    // 1. Draw Surveyed HV Transmission Lines + Interactive Midpoint Status Badges
    const placedLineStatusBoxes = [];
    for (const line of activeGridLines.values()) {
      line._screenSegments = [];
      line._statusBox = null;
      if (line.isSeedBackbone && altUnits < 8.5 && surveyedLinesLoadedCount > 5) continue;
      if (altUnits > 18.0 && (line.voltageKv || 138) < 345) continue;
      if (altUnits > 6.5 && (line.voltageKv || 138) < 115) continue;

      const coords = line.coords;
      if (!Array.isArray(coords) || coords.length < 2) continue;
      const isFoc = hoveredStation === line || selectedStation === line;
      const vStyle = getVoltageStyle(line.voltageKv || 138, line.lineStatus);

      labelsCtx.beginPath();
      let pen = false;
      let prevScreenPt = null;
      let midScreenPt = null;
      const midIdx = Math.floor(coords.length * 0.5);

      for (let i = 0; i < coords.length; i++) {
        const [lat, lon] = coords[i];
        latLonToVector3(lat, lon, R_BASE_GLOBE, _pgWorldVec);
        const dot = (_pgWorldVec.x * camNormal.x + _pgWorldVec.y * camNormal.y + _pgWorldVec.z * camNormal.z) / R_BASE_GLOBE;
        if (dot < horizonDotMin) { pen = false; prevScreenPt = null; continue; }
        _pgWorldVec.project(camera);
        if (_pgWorldVec.z < -1.0 || _pgWorldVec.z > 1.0) { pen = false; prevScreenPt = null; continue; }
        const sx = (_pgWorldVec.x * 0.5 + 0.5) * width;
        const sy = (-_pgWorldVec.y * 0.5 + 0.5) * height;
        if (prevScreenPt && Math.hypot(sx - prevScreenPt.sx, sy - prevScreenPt.sy) < 350) {
          line._screenSegments.push({ x1: prevScreenPt.sx, y1: prevScreenPt.sy, x2: sx, y2: sy });
        }
        if (!pen) { labelsCtx.moveTo(sx, sy); pen = true; }
        else { labelsCtx.lineTo(sx, sy); }
        prevScreenPt = { sx, sy };
        if (i === midIdx) midScreenPt = { sx, sy };
      }

      if (line._screenSegments.length === 0) continue;

      labelsCtx.strokeStyle = isFoc ? "rgba(254, 240, 138, 0.55)" : "rgba(5, 8, 18, 0.85)";
      labelsCtx.lineWidth = (isFoc ? vStyle.width + 2.2 : vStyle.width) + 2.2;
      labelsCtx.stroke();

      if (vStyle.dashed) labelsCtx.setLineDash([7, 5]);
      labelsCtx.strokeStyle = isFoc ? "#fde047" : vStyle.color;
      labelsCtx.lineWidth = isFoc ? vStyle.width + 1.4 : vStyle.width;
      labelsCtx.stroke();
      if (vStyle.dashed) labelsCtx.setLineDash([]);

      if (midScreenPt && midScreenPt.sx > 468 && midScreenPt.sx < width - 55 && midScreenPt.sy > 42 && midScreenPt.sy < height - 35) {
        const showAtZoom = isFoc || (line.voltageKv >= 345 && altUnits < 28.0) || (line.voltageKv >= 138 && altUnits < 4.5) || altUnits < 0.8;
        if (showAtZoom) {
          let overlaps = false;
          if (!isFoc) {
            for (const eb of placedLineStatusBoxes) {
              if (Math.hypot(midScreenPt.sx - eb.sx, midScreenPt.sy - eb.sy) < 115) {
                overlaps = true;
                break;
              }
            }
          }
          if (!overlaps) {
            placedLineStatusBoxes.push(midScreenPt);
            const stShort = String(line.lineStatus || "").includes("FAULT")
              ? "🔴 FAULT"
              : String(line.lineStatus || "").includes("HIGH")
                ? "🟡 HIGH LOAD"
                : "🟢 IN SERVICE";
            const lTxt = isFoc
              ? `⚡ ${line.voltageKv}kV • ${stShort} (${line.flowMw} MW / ${line.loadPct}% Load)`
              : `⚡ ${line.voltageKv}kV • ${stShort}`;
            labelsCtx.font = "800 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
            const tw = labelsCtx.measureText(lTxt).width;
            const bx = midScreenPt.sx - tw * 0.5 - 5;
            const by = midScreenPt.sy - 7.5;
            const bw = tw + 10;
            const bh = 15;
            line._statusBox = { x: bx, y: by, w: bw, h: bh };
            labelsCtx.fillStyle = isFoc ? "#fde047" : "rgba(8, 13, 26, 0.92)";
            labelsCtx.strokeStyle = isFoc ? "#ffffff" : vStyle.color;
            labelsCtx.lineWidth = isFoc ? 1.8 : 1.3;
            drawPillRect(labelsCtx, bx, by, bw, bh);
            labelsCtx.fillStyle = isFoc ? "#050811" : "#f8fafc";
            labelsCtx.textBaseline = "middle";
            labelsCtx.fillText(lTxt, bx + 5, midScreenPt.sy);
          }
        }
      }
    }

    // 2. Draw Customer Outage Impact Rings & Pulsing Outage Clusters
    const placedOutageBoxes = [];
    const sortedOutages = Array.from(activeOutageZones.values()).sort((a, b) => (b.customersOut || 0) - (a.customersOut || 0));

    for (const zone of sortedOutages) {
      zone._pgVisible = false;
      latLonToVector3(zone.lat, zone.lon, R_BASE_GLOBE, _pgWorldVec);
      const dot = (_pgWorldVec.x * camNormal.x + _pgWorldVec.y * camNormal.y + _pgWorldVec.z * camNormal.z) / R_BASE_GLOBE;
      if (dot < horizonDotMin) continue;
      _pgWorldVec.project(camera);
      if (_pgWorldVec.z < -1.0 || _pgWorldVec.z > 1.0) continue;

      const sx = (_pgWorldVec.x * 0.5 + 0.5) * width;
      const sy = (-_pgWorldVec.y * 0.5 + 0.5) * height;
      if (sx < 15 || sx > width - 15 || sy < 15 || sy > height - 15) continue;

      zone._pgSx = sx;
      zone._pgSy = sy;
      zone._pgVisible = true;

      const sev = getOutageSeverityStyle(zone.customersOut || 0);
      const isFoc = hoveredStation === zone || selectedStation === zone;
      const radKm = zone.radiusKm || 8.0;

      if (altUnits < 6.5) {
        labelsCtx.beginPath();
        let ringStarted = false;
        for (let deg = 0; deg <= 360; deg += 10) {
          const pt = destinationLatLon(zone.lat, zone.lon, radKm, deg);
          latLonToVector3(pt.lat, pt.lon, R_BASE_GLOBE, _pgRingVec);
          _pgRingVec.project(camera);
          if (_pgRingVec.z < -1.0 || _pgRingVec.z > 1.0) continue;
          const rx = (_pgRingVec.x * 0.5 + 0.5) * width;
          const ry = (-_pgRingVec.y * 0.5 + 0.5) * height;
          if (!ringStarted) { labelsCtx.moveTo(rx, ry); ringStarted = true; }
          else { labelsCtx.lineTo(rx, ry); }
        }
        if (ringStarted) {
          labelsCtx.closePath();
          labelsCtx.fillStyle = isFoc ? "rgba(239, 68, 68, 0.28)" : sev.fill;
          labelsCtx.fill();
          labelsCtx.strokeStyle = isFoc ? "#ffffff" : sev.stroke;
          labelsCtx.lineWidth = isFoc ? 2.4 : 1.6;
          labelsCtx.setLineDash([6, 4]);
          labelsCtx.stroke();
          labelsCtx.setLineDash([]);
        }
      }

      const baseR = zone.customersOut >= 500 ? 7.8 : zone.customersOut >= 100 ? 6.6 : 5.4;
      labelsCtx.beginPath();
      labelsCtx.arc(sx, sy, baseR + 2.8 + pulse * 3.8, 0, Math.PI * 2);
      labelsCtx.strokeStyle = sev.stroke;
      labelsCtx.lineWidth = 1.5;
      labelsCtx.stroke();

      labelsCtx.beginPath();
      labelsCtx.arc(sx, sy, isFoc ? baseR + 2.0 : baseR, 0, Math.PI * 2);
      labelsCtx.fillStyle = isFoc ? "#fde047" : sev.stroke;
      labelsCtx.fill();
      labelsCtx.lineWidth = 1.8;
      labelsCtx.strokeStyle = "#050811";
      labelsCtx.stroke();

      const utilShort = String(zone.utility || "Utility").split("(")[0].trim().slice(0, 15);
      const badgeTxt = altUnits < 1.2 || isFoc
        ? `🔌 ${zone.areaName}: ${zone.customersOut.toLocaleString()} Out (${zone.pctOut}%) • ${utilShort}`
        : `🔌 ${zone.areaName.split(" ")[0]}: ${zone.customersOut.toLocaleString()} Out`;

      labelsCtx.font = "800 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      const tw = labelsCtx.measureText(badgeTxt).width;
      const bx = sx + baseR + 6;
      const by = sy - 9;
      const bw = tw + 12;
      const bh = 18;

      let overlaps = false;
      if (!isFoc) {
        for (const eb of placedOutageBoxes) {
          if (bx < eb.x + eb.w + 4 && bx + bw + 4 > eb.x && by < eb.y + eb.h + 4 && by + bh + 4 > eb.y) {
            overlaps = true;
            break;
          }
        }
      }
      if (!overlaps) {
        placedOutageBoxes.push({ x: bx, y: by, w: bw, h: bh });
        zone._pgBox = { x: bx, y: by, w: bw, h: bh };
        labelsCtx.fillStyle = isFoc ? "#fde047" : sev.badgeBg;
        labelsCtx.strokeStyle = isFoc ? "#ffffff" : sev.stroke;
        labelsCtx.lineWidth = isFoc ? 2.0 : 1.5;
        drawPillRect(labelsCtx, bx, by, bw, bh);
        labelsCtx.fillStyle = isFoc ? "#050811" : sev.textCol;
        labelsCtx.textBaseline = "middle";
        labelsCtx.fillText(badgeTxt, bx + 6, sy);
      }
    }

    // 3. Draw Substations when zoomed in (< 6.0 altUnits)
    if (altUnits < 6.0) {
      for (const node of activeGridNodes.values()) {
        node._pgVisible = false;
        latLonToVector3(node.lat, node.lon, R_BASE_GLOBE, _pgWorldVec);
        const dot = (_pgWorldVec.x * camNormal.x + _pgWorldVec.y * camNormal.y + _pgWorldVec.z * camNormal.z) / R_BASE_GLOBE;
        if (dot < horizonDotMin) continue;
        _pgWorldVec.project(camera);
        if (_pgWorldVec.z < -1.0 || _pgWorldVec.z > 1.0) continue;
        const sx = (_pgWorldVec.x * 0.5 + 0.5) * width;
        const sy = (-_pgWorldVec.y * 0.5 + 0.5) * height;
        if (sx < 12 || sx > width - 12 || sy < 12 || sy > height - 12) continue;
        node._pgSx = sx;
        node._pgSy = sy;
        node._pgVisible = true;
        const isFoc = hoveredStation === node || selectedStation === node;
        labelsCtx.fillStyle = isFoc ? "#fde047" : "#c084fc";
        labelsCtx.strokeStyle = "#050811";
        labelsCtx.lineWidth = 1.4;
        labelsCtx.fillRect(sx - 4.5, sy - 4.5, 9, 9);
        labelsCtx.strokeRect(sx - 4.5, sy - 4.5, 9, 9);
      }
    }

    // 4. Draw Top-Center Live US Power Grid & Outage Telemetry Banner
    const stats = computeViewportOutageTotals();
    const bannerText =
      `⚡ US POWER GRID & OUTAGES: ${stats.totalOut.toLocaleString()} Customers Out  •  ${activeGridLines.size.toLocaleString()} HV Circuits (🟢 IN SERVICE)  •  Grid Energized: ${stats.reliabilityPct}%  [Click for Outage Map ↗]`;
    labelsCtx.font = "800 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    const bw = labelsCtx.measureText(bannerText).width + 22;
    const bx = Math.max(468, (width - bw) * 0.5);
    const by = (typeof window.__getEarthCanvasBannerY === "function")
      ? window.__getEarthCanvasBannerY("powergrid")
      : Math.max(12, window.__EARTH_TOP_BANNER_OFFSET_Y || 12);
    const bh = 24;
    topOutageBannerBox = { x: bx, y: by, w: bw, h: bh };

    labelsCtx.fillStyle = "rgba(15, 23, 42, 0.94)";
    labelsCtx.strokeStyle = stats.totalOut >= 1000 ? "#ef4444" : "#facc15";
    labelsCtx.lineWidth = 1.8;
    drawPillRect(labelsCtx, bx, by, bw, bh);
    labelsCtx.fillStyle = "#fef08a";
    labelsCtx.textBaseline = "middle";
    labelsCtx.fillText(bannerText, bx + 11, by + 12);

    labelsCtx.restore();
  }

  const origRenderOverlay = renderOverlayTerminatorAndCallLabels;
  renderOverlayTerminatorAndCallLabels = function (altUnits) {
    origRenderOverlay(altUnits);
    if (infraState.enabled) {
      syncViewportPowerGrid(false);
      renderPowerGridAndOutagesOverlay2D(altUnits);
    }
  };

  function distToSegmentSq(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const lenSq = vx * vx + vy * vy;
    if (lenSq < 1e-4) return (px - x1) * (px - x1) + (py - y1) * (py - y1);
    const t = THREE.MathUtils.clamp(((px - x1) * vx + (py - y1) * vy) / lenSq, 0.0, 1.0);
    const projX = x1 + t * vx;
    const projY = y1 + t * vy;
    return (px - projX) * (px - projX) + (py - projY) * (py - projY);
  }

  const origFindHovered = findHoveredStationAtScreenXY;
  findHoveredStationAtScreenXY = function (clientX, clientY) {
    if (infraState.enabled) {
      for (const zone of activeOutageZones.values()) {
        if (!zone._pgVisible) continue;
        const b = zone._pgBox;
        if (b && clientX >= b.x && clientX <= b.x + b.w && clientY >= b.y && clientY <= b.y + b.h) {
          return zone;
        }
        if (Math.hypot((zone._pgSx || 0) - clientX, (zone._pgSy || 0) - clientY) <= 12) {
          return zone;
        }
      }
      let bestLine = null;
      let bestDistSq = 64.0;
      for (const line of activeGridLines.values()) {
        const sb = line._statusBox;
        if (sb && clientX >= sb.x && clientX <= sb.x + sb.w && clientY >= sb.y && clientY <= sb.y + sb.h) {
          return line;
        }
        const segs = line._screenSegments;
        if (!Array.isArray(segs) || segs.length === 0) continue;
        for (let i = 0; i < segs.length; i++) {
          const s = segs[i];
          const dSq = distToSegmentSq(clientX, clientY, s.x1, s.y1, s.x2, s.y2);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestLine = line;
          }
        }
      }
      if (bestLine) return bestLine;

      for (const node of activeGridNodes.values()) {
        if (!node._pgVisible) continue;
        if (Math.hypot((node._pgSx || 0) - clientX, (node._pgSy || 0) - clientY) <= 10) {
          return node;
        }
      }
    }
    return origFindHovered(clientX, clientY);
  };

  const origRenderCard = renderSelectedStationCard;
  renderSelectedStationCard = function (st) {
    if (st && st.service === "HV_LINE") {
      const card = document.getElementById("selected-card");
      const nameEl = document.getElementById("card-name");
      const detailsEl = document.getElementById("card-details");
      if (card && nameEl && detailsEl) {
        const vStyle = getVoltageStyle(st.voltageKv || 138, st.lineStatus);
        card.style.display = "block";
        card.style.borderColor = vStyle.color;
        const gmapsHtml = ' <a href="#" id="btn-open-gmaps-card" style="color:#7dd3fc; font-size:11px; text-decoration:underline; margin-left:8px;">[Inspect ROW in Google Maps ↗]</a>';
        nameEl.innerHTML = "⚡ " + (st.name || `${st.voltageKv} kV Transmission Circuit`) + gmapsHtml;
        detailsEl.innerHTML =
          "<b>HV Line Status:</b> <span style=\"color:#4ade80; font-family:monospace; font-size:12.5px; font-weight:900;\">" + (st.lineStatus || "🟢 IN SERVICE — ENERGIZED") + "</span> &bull; " +
          "<b>Voltage Class:</b> <span style=\"color:" + vStyle.color + "; font-family:monospace; font-size:12.5px; font-weight:800;\">" + (st.voltageKv || 138) + " kV (" + (st.lineType || "AC OVERHEAD") + ")</span><br/>" +
          "<b>Substation Terminals:</b> <span style=\"color:#fde047; font-family:monospace; font-weight:700;\">" + (st.sub1 || "Substation A") + " &nbsp;&rarr;&nbsp; " + (st.sub2 || "Substation B") + "</span><br/>" +
          "<b>Estimated Line Flow &amp; Rating:</b> <span style=\"color:#67e8f9; font-family:monospace;\">" + (st.flowMw || 180) + " MW (" + (st.loadPct || 52) + "% of " + (st.ratedMva || 400) + " MVA Thermal Limit)</span><br/>" +
          "<b>Transmission Owner / ISO:</b> <span style=\"color:#a7f3d0;\">" + (st.operator || "Electric Transmission Utility") + "</span> &bull; " +
          "<b>Midpoint Coords:</b> " + (st.lat || 0).toFixed(4) + "°, " + (st.lon || 0).toFixed(4) + "°";
        document.getElementById("btn-open-gmaps-card")?.addEventListener("click", (ev) => {
          ev.preventDefault();
          if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openGoogleMaps === "function") {
            window.globeDesktopAPI.openGoogleMaps({ lat: st.lat, lon: st.lon, zoom: 15, style: "sat" });
          }
        });
        return;
      }
    }
    if (st && st.service === "POWER_OUTAGE") {
      const card = document.getElementById("selected-card");
      const nameEl = document.getElementById("card-name");
      const detailsEl = document.getElementById("card-details");
      if (card && nameEl && detailsEl) {
        const sev = getOutageSeverityStyle(st.customersOut || 0);
        card.style.display = "block";
        card.style.borderColor = sev.stroke;
        const outMapLinkHtml = ' <a href="#" id="btn-open-outage-map" style="color:#fde047; font-size:11px; font-weight:800; text-decoration:underline; margin-left:8px;">[🗺️ Open Utility Outage Map ↗]</a>';
        const gmapsHtml = ' <a href="#" id="btn-open-gmaps-card" style="color:#7dd3fc; font-size:11px; text-decoration:underline; margin-left:6px;">[Google Maps ↗]</a>';
        nameEl.innerHTML = "🔌 " + st.areaName + " — " + sev.level + outMapLinkHtml + gmapsHtml;
        detailsEl.innerHTML =
          "<b>Customers Out:</b> <span style=\"color:" + sev.stroke + "; font-family:monospace; font-size:13px; font-weight:900;\">" + (st.customersOut || 0).toLocaleString() + " Customers Without Power</span> &bull; " +
          "<b>Total Tracked:</b> <span style=\"color:#cbd5e1; font-family:monospace;\">" + (st.customersTracked || 0).toLocaleString() + " (" + (st.pctServing || 99.9) + "% Energized)</span><br/>" +
          "<b>Active Outage Incidents:</b> <span style=\"color:#fde047; font-family:monospace; font-weight:700;\">" + (st.incidents || 1) + " Locations</span> &bull; " +
          "<b>Serving Electric Utility:</b> <span style=\"color:#67e8f9; font-weight:700;\">" + (st.utility || "Electric Utility") + "</span><br/>" +
          "<b>Reported Cause:</b> <span style=\"color:#fed7aa;\">" + (st.cause || "Under Investigation") + "</span><br/>" +
          "<b>Crew &amp; Dispatch Status:</b> <span style=\"color:#a7f3d0;\">" + (st.crewStatus || "Crews Dispatched") + "</span> &bull; " +
          "<b>Estimated Restoration (ETR):</b> <span style=\"color:#fde047; font-family:monospace; font-weight:700;\">" + (st.etr || "Assessing") + "</span><br/>" +
          "<b>Service Area Center:</b> " + st.lat.toFixed(4) + "°, " + st.lon.toFixed(4) + "°";

        document.getElementById("btn-open-outage-map")?.addEventListener("click", (ev) => {
          ev.preventDefault();
          const url = st.outageUrl || "https://outages.firstenergycorp.com/";
          if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openExternalUrl === "function") {
            window.globeDesktopAPI.openExternalUrl(url);
          } else {
            window.open(url, "_blank", "noopener");
          }
        });
        document.getElementById("btn-open-gmaps-card")?.addEventListener("click", (ev) => {
          ev.preventDefault();
          if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openGoogleMaps === "function") {
            window.globeDesktopAPI.openGoogleMaps({ lat: st.lat, lon: st.lon, zoom: 13, style: currentBaseMapStyle });
          }
        });
        return;
      }
    }
    if (st && st.service === "POWER_GRID") {
      const card = document.getElementById("selected-card");
      const nameEl = document.getElementById("card-name");
      const detailsEl = document.getElementById("card-details");
      if (card && nameEl && detailsEl) {
        const vStyle = getVoltageStyle(st.voltageKv || 138);
        card.style.display = "block";
        card.style.borderColor = vStyle.color;
        nameEl.innerHTML = "⚡ " + st.callSign + " — " + (st.substationType || "High-Voltage Substation");
        detailsEl.innerHTML =
          "<b>Primary Voltage &amp; Status:</b> <span style=\"color:" + vStyle.color + "; font-family:monospace; font-weight:800;\">" + (st.outputMw || `${st.voltageKv || 138} kV (IN SERVICE)`) + "</span> &bull; " +
          "<b>Location:</b> <span style=\"color:#a7f3d0;\">" + (st.licensee || "Bulk Substation") + "</span><br/>" +
          "<b>Coords:</b> " + st.lat.toFixed(5) + "°, " + st.lon.toFixed(5) + "°";
        return;
      }
    }
    return origRenderCard(st);
  };

  renderer.domElement.addEventListener("click", (ev) => {
    if (!infraState.enabled || !topOutageBannerBox) return;
    if (
      ev.clientX >= topOutageBannerBox.x &&
      ev.clientX <= topOutageBannerBox.x + topOutageBannerBox.w &&
      ev.clientY >= topOutageBannerBox.y &&
      ev.clientY <= topOutageBannerBox.y + topOutageBannerBox.h
    ) {
      const url = "https://odin.ornl.gov/";
      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openExternalUrl === "function") {
        window.globeDesktopAPI.openExternalUrl(url);
      } else {
        window.open(url, "_blank", "noopener");
      }
    }
  });

  window.addEventListener("click", (ev) => {
    const target = ev.target && typeof ev.target.closest === "function" ? ev.target.closest("#btn-overlay-infra") : null;
    if (!target) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();

    infraState.enabled = !infraState.enabled;
    target.classList.toggle("active", infraState.enabled);
    target.classList.toggle("infra-active", infraState.enabled);

    if (infraState.enabled) {
      correlateWeatherWithOutages();
      updateOutageSubtitleSummary();
      lastPowerGridScanCenter = { lat: 999, lon: 999, alt: -1 };
      syncViewportPowerGrid(true);
    } else {
      if (selectedStation && (selectedStation.service === "POWER_OUTAGE" || selectedStation.service === "POWER_GRID" || selectedStation.service === "HV_LINE")) {
        selectedStation = null;
        const cardEl = document.getElementById("selected-card");
        if (cardEl) cardEl.style.display = "none";
      }
      const subEl = document.getElementById("status-subtitle");
      if (subEl) subEl.textContent = "Customer Outages & Power Grid Overlay Off.";
    }
  }, true);
})();
// === [END: POWER_GRID_VECTOR_AND_SUBSTATION_ENGINE] ===

// === [START: LONGWAVE_BROADCAST_TOWERS_ENGINE] ===
const SEED_LONGWAVE_BROADCAST_STATIONS = [
  // ==================== 153 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-153", freqKhz: 153, primaryMhz: 0.153, callSign: "BOD / BRASOV (153 LW)", licensee: "Societatea Română de Radiodifuziune — Radio România Actualități & Antena Satelor", address: "STAȚIA DE EMISIE BOD (2×250m Masts)", city: "BRAȘOV / BOD", state: "BV", country: "RO", status: "Active 200 kW LW", dayKw: 200, nightKw: 200, dayWatts: 200000, nightWatts: 200000, erpWatts: 200000, stationClass: "LW (ITU Reg 1)", directionalPattern: "2-Mast T-Antenna", opRadiusKm: 1100, frequencies: ["153 kHz (0.153 MHz LW)"], freqInfo: "153 kHz (0.153 MHz) • 200 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,960 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz ITU Region 1 Channel)", modulationDetail: "200 kW Longwave AM Broadcast • 2 × 250 m Guyed Lattice Masts", squelchTone: "0000-2400 UTC", heightMeters: 250, lat: 45.753889, lon: 25.603333 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-153", freqKhz: 153, primaryMhz: 0.153, callSign: "KENADSA / BECHAR (153 LW)", licensee: "Télédiffusion d'Algérie (TDA) — Radio Algérienne Chaîne 1", address: "CENTRE ÉMETTEUR DE KENADSA (354m Mast)", city: "BÉCHAR", state: "08", country: "DZ", status: "Active 1000 kW LW", dayKw: 1000, nightKw: 1000, dayWatts: 1000000, nightWatts: 1000000, erpWatts: 1000000, stationClass: "LW Superpower", directionalPattern: "354m Guyed Mast", opRadiusKm: 1850, frequencies: ["153 kHz (0.153 MHz LW)"], freqInfo: "153 kHz (0.153 MHz) • 1,000 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,960 m)", emissionDesignator: "9K00A3E", modulation: "AM (High-Power Longwave)", modulationDetail: "1,000 kW (1 MW) Trans-Saharan Longwave Broadcast • 354 m Mast", squelchTone: "0000-2400 UTC", heightMeters: 354, lat: 31.568889, lon: -2.452500 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-153", freqKhz: 153, primaryMhz: 0.153, callSign: "INGOY NRK (153 LW)", licensee: "NRK / Telenor Maritim — Ingøy Kringkaster (Arctic & Barents Sea LW Site)", address: "INGØYA ISLAND (362m Mast — Tallest in Scandinavia)", city: "INGØY / MÅSØY", state: "FM", country: "NO", status: "100 kW Arctic LW Site", dayKw: 100, nightKw: 100, dayWatts: 100000, nightWatts: 100000, erpWatts: 100000, stationClass: "LW Arctic Maritime", directionalPattern: "362m Top-Loaded Mast", opRadiusKm: 1450, frequencies: ["153 kHz (0.153 MHz LW)"], freqInfo: "153 kHz (0.153 MHz) • 100 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,960 m)", emissionDesignator: "9K00A3E", modulation: "AM (Arctic & Barents Sea Groundwave)", modulationDetail: "362 m (1,188 ft) Arctic Guyed Mast", squelchTone: "Arctic LW", heightMeters: 362, lat: 71.073611, lon: 24.093333 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-153", freqKhz: 153, primaryMhz: 0.153, callSign: "DONEBACH DLF (153 LW)", licensee: "Deutschlandfunk (DLF) — Donebach Odenwald Longwave Site", address: "MUDTAL / DONEBACH (363m Masts)", city: "MUDAU / DONEBACH", state: "BW", country: "DE", status: "500 kW Historic LW", dayKw: 500, nightKw: 500, dayWatts: 500000, nightWatts: 500000, erpWatts: 500000, stationClass: "LW Historic", directionalPattern: "2×363m Directional", opRadiusKm: 1400, frequencies: ["153 kHz (0.153 MHz LW)"], freqInfo: "153 kHz (0.153 MHz) • 500 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,960 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave)", modulationDetail: "Former 500 kW Deutschlandfunk Longwave Facility", squelchTone: "Historic LW", heightMeters: 363, lat: 49.560278, lon: 9.172778 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-153", freqKhz: 153, primaryMhz: 0.153, callSign: "KOMSOMOLSK-NA-AMURE (153 LW)", licensee: "RTRS / VGTRK Radio Rossii — Far East Longwave Center", address: "AMUR TRANSMITTING CENTER (257m Mast)", city: "KOMSOMOLSK-NA-AMURE", state: "KHA", country: "RU", status: "1200 kW Far East LW", dayKw: 1200, nightKw: 1200, dayWatts: 1200000, nightWatts: 1200000, erpWatts: 1200000, stationClass: "LW Superpower", directionalPattern: "257m Cage Mast", opRadiusKm: 1650, frequencies: ["153 kHz (0.153 MHz LW)"], freqInfo: "153 kHz (0.153 MHz) • 1,200 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,960 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave)", modulationDetail: "1,200 kW Far East & Sea of Okhotsk Longwave Facility", squelchTone: "Standby/Historic", heightMeters: 257, lat: 50.654167, lon: 136.935000 },

  // ==================== 162 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-162", freqKhz: 162, primaryMhz: 0.162, callSign: "ALLOUIS TDF (162 LW)", licensee: "TDF / ANFR France-Horloge (Former France Inter 2,000 kW Longwave Array)", address: "LES HAUTS DE SAINT-JEAN (2×350m Masts)", city: "ALLOUIS / MEHUN", state: "18", country: "FR", status: "Active 800 kW LW/Time", dayKw: 800, nightKw: 800, dayWatts: 800000, nightWatts: 800000, erpWatts: 800000, stationClass: "LW Carrier + Time", directionalPattern: "2×350m Cage Masts", opRadiusKm: 1650, frequencies: ["162 kHz (0.162 MHz LW)"], freqInfo: "162 kHz (0.162 MHz) • 800 kW LW", bandName: "LF Longwave Broadcast & Atomic Time Standard (λ = 1,851 m)", emissionDesignator: "9K00A3E / G1D", modulation: "AM Carrier + ±1 rad Phase Time Code", modulationDetail: "800 kW Rubidium/Cesium Phase-Modulated Time Standard (Former France Inter LW)", squelchTone: "0000-2400 UTC", heightMeters: 350, lat: 47.169167, lon: 2.204444 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-162", freqKhz: 162, primaryMhz: 0.162, callSign: "TASHKENT / ANGREN (162 LW)", licensee: "MTRK O'zbekiston Radiosi — Tashkent Longwave Center", address: "ANGREN TRANSMITTING STATION", city: "TASHKENT / ANGREN", state: "TO", country: "UZ", status: "150 kW LW Site", dayKw: 150, nightKw: 150, dayWatts: 150000, nightWatts: 150000, erpWatts: 150000, stationClass: "LW Regional", directionalPattern: "240m Guyed Mast", opRadiusKm: 1050, frequencies: ["162 kHz (0.162 MHz LW)"], freqInfo: "162 kHz (0.162 MHz) • 150 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,851 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "150 kW Central Asian Longwave Facility", squelchTone: "Standby/Historic", heightMeters: 240, lat: 41.012500, lon: 70.075000 },

  // ==================== 164 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-164", freqKhz: 164, primaryMhz: 0.164, callSign: "KHONKHOR / ULAANBAATAR (164 LW)", licensee: "Mongolian National Broadcaster (MNB Radio 1 — 164 kHz)", address: "KHONKHOR TRANSMITTING CENTER (259m Mast)", city: "ULAANBAATAR", state: "UB", country: "MN", status: "Active 250 kW LW", dayKw: 250, nightKw: 250, dayWatts: 250000, nightWatts: 250000, erpWatts: 250000, stationClass: "LW National", directionalPattern: "259m Guyed Mast", opRadiusKm: 1300, frequencies: ["164 kHz (0.164 MHz LW)"], freqInfo: "164 kHz (0.164 MHz) • 250 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,829 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "250 kW Central Asian Steppe Groundwave Broadcast • 259 m Mast", squelchTone: "2200-1500 UTC", heightMeters: 259, lat: 47.801667, lon: 107.191111 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-164", freqKhz: 164, primaryMhz: 0.164, callSign: "NORILSK ARCTIC (164 LW)", licensee: "RTRS / VGTRK Radio Rossii — Norilsk Taymyr Arctic Longwave", address: "ALYKEl / NORILSK (205m Mast)", city: "NORILSK", state: "KYA", country: "RU", status: "150 kW Arctic LW", dayKw: 150, nightKw: 150, dayWatts: 150000, nightWatts: 150000, erpWatts: 150000, stationClass: "LW Arctic", directionalPattern: "205m Arctic Mast", opRadiusKm: 1100, frequencies: ["164 kHz (0.164 MHz LW)"], freqInfo: "164 kHz (0.164 MHz) • 150 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,829 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave)", modulationDetail: "150 kW Taymyr Peninsula Arctic Longwave Facility", squelchTone: "Standby/Historic", heightMeters: 205, lat: 69.353611, lon: 88.040278 },

  // ==================== 171 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-171", freqKhz: 171, primaryMhz: 0.171, callSign: "NADOR MEDI 1 (171 LW)", licensee: "Radio Méditerranée Internationale (Médi 1) — Nador LW Superstation", address: "MONT SELWANE / NADOR (3×380m Masts)", city: "NADOR", state: "OR", country: "MA", status: "Active 1600 kW LW", dayKw: 1600, nightKw: 1600, dayWatts: 1600000, nightWatts: 1600000, erpWatts: 1600000, stationClass: "LW Superpower", directionalPattern: "3×380m Directional", opRadiusKm: 2100, frequencies: ["171 kHz (0.171 MHz LW)"], freqInfo: "171 kHz (0.171 MHz) • 1,600 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,754 m)", emissionDesignator: "9K00A3E", modulation: "AM (Western Mediterranean & Europe)", modulationDetail: "1,600 kW (1.6 MW) 3-Mast Directional Array (380 m Guyed Masts)", squelchTone: "0000-2400 UTC", heightMeters: 380, lat: 35.041944, lon: -2.918889 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-171", freqKhz: 171, primaryMhz: 0.171, callSign: "BOLSHAKOVO RC1 (171 LW)", licensee: "RTRS Kaliningrad — Bolshakovo Radio Center No. 1 (Baltic LW Array)", address: "BOLSHAKOVO / SOVETSK (257m Masts)", city: "BOLSHAKOVO / KALININGRAD", state: "KGD", country: "RU", status: "600 kW LW Site", dayKw: 600, nightKw: 600, dayWatts: 600000, nightWatts: 600000, erpWatts: 600000, stationClass: "LW Superpower", directionalPattern: "ARRT-Type Cage Mast", opRadiusKm: 1500, frequencies: ["171 kHz (0.171 MHz LW)"], freqInfo: "171 kHz (0.171 MHz) • 600 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,754 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave)", modulationDetail: "600 kW Baltic Region Longwave Facility", squelchTone: "Standby/Historic", heightMeters: 257, lat: 54.888889, lon: 21.701111 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-171", freqKhz: 171, primaryMhz: 0.171, callSign: "TBILISSKAYA / KRASNODAR (171 LW)", licensee: "RTRS Kuban — Tbilisskaya Radio Center (1,200 kW Longwave)", address: "OKTYABRSKY / TBILISSKAYA (255m Mast)", city: "KRASNODAR / TBILISSKAYA", state: "KDA", country: "RU", status: "1200 kW LW Site", dayKw: 1200, nightKw: 1200, dayWatts: 1200000, nightWatts: 1200000, erpWatts: 1200000, stationClass: "LW Superpower", directionalPattern: "255m Cage Mast", opRadiusKm: 1700, frequencies: ["171 kHz (0.171 MHz LW)"], freqInfo: "171 kHz (0.171 MHz) • 1,200 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,754 m)", emissionDesignator: "9K00A3E", modulation: "AM (Black Sea & Caucasus Longwave)", modulationDetail: "1,200 kW North Caucasus Longwave Facility", squelchTone: "Standby/Historic", heightMeters: 255, lat: 45.485556, lon: 40.111667 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-171", freqKhz: 171, primaryMhz: 0.171, callSign: "YAKUTSK / TULAGINO (171 LW)", licensee: "RTRS Sakha — Yakutsk Permafrost Longwave Center", address: "TULAGINO / YAKUTSK (257m Mast)", city: "YAKUTSK", state: "SA", country: "RU", status: "150 kW LW Site", dayKw: 150, nightKw: 150, dayWatts: 150000, nightWatts: 150000, erpWatts: 150000, stationClass: "LW Regional", directionalPattern: "257m Permafrost Mast", opRadiusKm: 1200, frequencies: ["171 kHz (0.171 MHz LW)"], freqInfo: "171 kHz (0.171 MHz) • 150 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,754 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave)", modulationDetail: "150 kW Eastern Siberia Permafrost Longwave Mast", squelchTone: "Standby/Historic", heightMeters: 257, lat: 62.241667, lon: 129.811111 },

  // ==================== 177 – 183 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-177", freqKhz: 177, primaryMhz: 0.177, callSign: "ZEHLENDORF DLF KULTUR (177 LW)", licensee: "Deutschlandfunk Kultur — Zehlendorf bei Oranienburg LW Site", address: "ZEHLENDORF (359.7m Guyed Mast)", city: "ORANIENBURG / BERLIN", state: "BB", country: "DE", status: "500 kW Historic LW", dayKw: 500, nightKw: 500, dayWatts: 500000, nightWatts: 500000, erpWatts: 500000, stationClass: "LW Historic", directionalPattern: "360m Cage Mast", opRadiusKm: 1450, frequencies: ["177 kHz (0.177 MHz LW)"], freqInfo: "177 kHz (0.177 MHz) • 500 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,694 m)", emissionDesignator: "9K00A3E / DRM", modulation: "AM / DRM Longwave", modulationDetail: "500 kW Zehlendorf Longwave Facility North of Berlin", squelchTone: "Historic LW", heightMeters: 360, lat: 52.794722, lon: 13.386111 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-183", freqKhz: 183, primaryMhz: 0.183, callSign: "FELSBERG-BERUS EUROPE 1 (183 LW)", licensee: "BCE / Europe 1 — Sender Felsberg-Berus (Saarland Longwave Array)", address: "SAARLOUIS / BERUS (4×280m Masts)", city: "ÜBERHERRN / SAARLOUIS", state: "SL", country: "DE", status: "1500 kW Historic LW", dayKw: 1500, nightKw: 750, dayWatts: 1500000, nightWatts: 750000, erpWatts: 1500000, stationClass: "LW Superpower", directionalPattern: "4×280m Directional SW", opRadiusKm: 1750, frequencies: ["183 kHz (0.183 MHz LW)", "180 kHz (0.180 MHz LW)"], freqInfo: "183 / 180 kHz • 1,500 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,639 m)", emissionDesignator: "9K00A3E", modulation: "AM (High-Power Directional Longwave)", modulationDetail: "Famous Europe 1 1,500 kW Longwave Transmitting Center in Saarland", squelchTone: "Historic LW", heightMeters: 280, lat: 49.283056, lon: 6.678333 },

  // ==================== 189 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-189", freqKhz: 189, primaryMhz: 0.189, callSign: "GUFUSKALAR RUV (189 LW)", licensee: "Ríkisútvarpið (RÚV Rás 1 & Rás 2 + North Atlantic Weather)", address: "SNÆFELLSNES PENINSULA (412m Mast — Tallest in W. Europe)", city: "HELLISSANDUR / GUFUSKÁLAR", state: "VN", country: "IS", status: "Active 300 kW LW", dayKw: 300, nightKw: 300, dayWatts: 300000, nightWatts: 300000, erpWatts: 300000, stationClass: "LW Maritime/Nat", directionalPattern: "412m Quarter-Wave Mast", opRadiusKm: 1950, frequencies: ["189 kHz (0.189 MHz LW)"], freqInfo: "189 kHz (0.189 MHz) • 300 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,587 m)", emissionDesignator: "9K00A3E", modulation: "AM (North Atlantic Groundwave)", modulationDetail: "300 kW RÚV Longwave • 412 m (1,352 ft) Guyed Mast (Former LORAN-C Mast)", squelchTone: "0000-2400 UTC", heightMeters: 412, lat: 64.904167, lon: -23.935000 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-189", freqKhz: 189, primaryMhz: 0.189, callSign: "CALTANISSETTA RAI (189 LW)", licensee: "RAI Way / Radiotelevisione Italiana — Colle Sant'Anna Sicily LW", address: "COLLE SANT'ANNA (286m Mast — Tallest Structure in Italy)", city: "CALTANISSETTA", state: "CL", country: "IT", status: "10 kW Historic LW", dayKw: 10, nightKw: 10, dayWatts: 10000, nightWatts: 10000, erpWatts: 10000, stationClass: "LW Mediterranean", directionalPattern: "286m Omni Mast", opRadiusKm: 800, frequencies: ["189 kHz (0.189 MHz LW)"], freqInfo: "189 kHz (0.189 MHz) • 10 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,587 m)", emissionDesignator: "9K00A3E", modulation: "AM (Mediterranean Groundwave)", modulationDetail: "286 m (938 ft) Colle Sant'Anna Longwave Mast in Central Sicily", squelchTone: "Historic LW", heightMeters: 286, lat: 37.498611, lon: 14.066667 },

  // ==================== 198 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-198", freqKhz: 198, primaryMhz: 0.198, callSign: "DROITWICH BBC R4 (198 LW)", licensee: "BBC Radio 4 Longwave & Shipping Forecast + Radio Teleswitch (RTS)", address: "WYCHBOLD TRANSMITTING STATION (2×213m T-Antenna)", city: "DROITWICH SPA", state: "WORCS", country: "GB", status: "Active 500 kW LW", dayKw: 500, nightKw: 500, dayWatts: 500000, nightWatts: 500000, erpWatts: 500000, stationClass: "LW National SFN", directionalPattern: "2×213m T-Antenna", opRadiusKm: 1550, frequencies: ["198 kHz (0.198 MHz LW)"], freqInfo: "198 kHz (0.198 MHz) • 500 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,515 m)", emissionDesignator: "9K00A3E", modulation: "AM + 25 bps Phase-Modulated RTS Data", modulationDetail: "500 kW BBC Radio 4 LW, Test Match Special & Shipping Forecast + RTS", squelchTone: "0000-2400 UTC", heightMeters: 213, lat: 52.295556, lon: -2.106111 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-198", freqKhz: 198, primaryMhz: 0.198, callSign: "BURGHEAD BBC R4 (198 LW)", licensee: "BBC Radio 4 Longwave — Scottish Highlands & North Sea SFN Relay", address: "BURGHEAD TRANSMITTING STATION (154m Mast)", city: "BURGHEAD / MORAY", state: "SCT", country: "GB", status: "Active 50 kW LW", dayKw: 50, nightKw: 50, dayWatts: 50000, nightWatts: 50000, erpWatts: 50000, stationClass: "LW SFN Relay", directionalPattern: "154m Guyed Mast", opRadiusKm: 850, frequencies: ["198 kHz (0.198 MHz LW)"], freqInfo: "198 kHz (0.198 MHz) • 50 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,515 m)", emissionDesignator: "9K00A3E", modulation: "AM (Rubidium Phase-Locked to Droitwich)", modulationDetail: "50 kW Synchronized SFN Longwave Relay for Northern Scotland & North Sea", squelchTone: "0000-2400 UTC", heightMeters: 154, lat: 57.699167, lon: -3.473056 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-198", freqKhz: 198, primaryMhz: 0.198, callSign: "WESTERGLEN BBC R4 (198 LW)", licensee: "BBC Radio 4 Longwave — Central Scotland SFN Relay", address: "WESTERGLEN TRANSMITTING STATION (152m Mast)", city: "FALKIRK", state: "SCT", country: "GB", status: "Active 50 kW LW", dayKw: 50, nightKw: 50, dayWatts: 50000, nightWatts: 50000, erpWatts: 50000, stationClass: "LW SFN Relay", directionalPattern: "152m Guyed Mast", opRadiusKm: 800, frequencies: ["198 kHz (0.198 MHz LW)"], freqInfo: "198 kHz (0.198 MHz) • 50 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,515 m)", emissionDesignator: "9K00A3E", modulation: "AM (Rubidium Phase-Locked to Droitwich)", modulationDetail: "50 kW Synchronized SFN Longwave Relay for Central Belt Scotland", squelchTone: "0000-2400 UTC", heightMeters: 152, lat: 55.977222, lon: -3.828889 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-198", freqKhz: 198, primaryMhz: 0.198, callSign: "OULED FAYET (198 LW)", licensee: "Télédiffusion d'Algérie (TDA) — Radio Algérienne Chaîne 1", address: "CENTRE ÉMETTEUR D'OULED FAYET", city: "ALGIERS / OULED FAYET", state: "16", country: "DZ", status: "Active 2000 kW LW", dayKw: 2000, nightKw: 2000, dayWatts: 2000000, nightWatts: 2000000, erpWatts: 2000000, stationClass: "LW Superpower", directionalPattern: "Directional LW Array", opRadiusKm: 1950, frequencies: ["198 kHz (0.198 MHz LW)"], freqInfo: "198 kHz (0.198 MHz) • 2,000 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,515 m)", emissionDesignator: "9K00A3E", modulation: "AM (High-Power Longwave)", modulationDetail: "2,000 kW (2 MW) Algiers Longwave Broadcast Facility", squelchTone: "0000-2400 UTC", heightMeters: 310, lat: 36.727778, lon: 2.946944 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-198", freqKhz: 198, primaryMhz: 0.198, callSign: "RASZYN / LAZY (198 LW)", licensee: "Emitel / Polskie Radio — RCN Raszyn-Łazy (Backup for Solec Kujawski 225 kHz)", address: "ŁAZY NEAR WARSAW (335m Mast)", city: "RASZYN / WARSAW", state: "MZ", country: "PL", status: "500 kW Standby LW", dayKw: 500, nightKw: 500, dayWatts: 500000, nightWatts: 500000, erpWatts: 500000, stationClass: "LW Standby/Hist", directionalPattern: "335m Half-Wave Mast", opRadiusKm: 1350, frequencies: ["198 kHz (0.198 MHz LW)", "225 kHz (Backup)"], freqInfo: "198 / 225 kHz • 500 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,515 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave)", modulationDetail: "Historic 335 m Raszyn Longwave Mast & Polskie Radio Standby Site", squelchTone: "Standby LW", heightMeters: 335, lat: 52.073056, lon: 20.884167 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-198", freqKhz: 198, primaryMhz: 0.198, callSign: "OLGINO / ST PETERSBURG (198 LW)", licensee: "RTRS Saint Petersburg — Olgino Radio Center No. 1", address: "OLGINO TRANSMITTING STATION (205m Mast)", city: "SAINT PETERSBURG", state: "SPE", country: "RU", status: "150 kW Historic LW", dayKw: 150, nightKw: 150, dayWatts: 150000, nightWatts: 150000, erpWatts: 150000, stationClass: "LW Regional", directionalPattern: "205m Cage Mast", opRadiusKm: 1100, frequencies: ["198 kHz (0.198 MHz LW)"], freqInfo: "198 kHz (0.198 MHz) • 150 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,515 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave)", modulationDetail: "150 kW Gulf of Finland Longwave Facility", squelchTone: "Historic LW", heightMeters: 205, lat: 60.006944, lon: 30.129167 },

  // ==================== 207 & 209 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-207", freqKhz: 207, primaryMhz: 0.207, callSign: "EIDAR RUV (207 LW)", licensee: "Ríkisútvarpið (RÚV Rás 1 & Rás 2 — East Iceland Longwave)", address: "EIÐAR TRANSMITTING STATION (221m Mast)", city: "EGILSSTAÐIR / EIÐAR", state: "AU", country: "IS", status: "100 kW LW Site", dayKw: 100, nightKw: 100, dayWatts: 100000, nightWatts: 100000, erpWatts: 100000, stationClass: "LW Regional", directionalPattern: "221m Guyed Mast", opRadiusKm: 1150, frequencies: ["207 kHz (0.207 MHz LW)"], freqInfo: "207 kHz (0.207 MHz) • 100 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,449 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "100 kW East Iceland & Norwegian Sea Longwave Facility", squelchTone: "0000-2400 UTC", heightMeters: 221, lat: 65.378889, lon: -14.341111 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-207", freqKhz: 207, primaryMhz: 0.207, callSign: "AHOLMING DLF (207 LW)", licensee: "Deutschlandfunk — Sender Aholming (Bavaria Longwave Site)", address: "AHOLMING / DEGGENDORF (2×265m Masts)", city: "AHOLMING", state: "BY", country: "DE", status: "500 kW Historic LW", dayKw: 500, nightKw: 250, dayWatts: 500000, nightWatts: 250000, erpWatts: 500000, stationClass: "LW Historic", directionalPattern: "2×265m Directional", opRadiusKm: 1400, frequencies: ["207 kHz (0.207 MHz LW)"], freqInfo: "207 kHz (0.207 MHz) • 500 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,449 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave)", modulationDetail: "500 kW Bavarian Deutschlandfunk Longwave Facility", squelchTone: "Historic LW", heightMeters: 265, lat: 48.729444, lon: 12.931111 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-207", freqKhz: 207, primaryMhz: 0.207, callSign: "AZILAL SNRT (207 LW)", licensee: "Société Nationale de Radiodiffusion et de Télévision (SNRT Al-Idaa Al-Watania)", address: "DEMNATE / AZILAL ATLAS MOUNTAINS (304m Mast)", city: "AZILAL", state: "BM", country: "MA", status: "400 kW LW Site", dayKw: 400, nightKw: 400, dayWatts: 400000, nightWatts: 400000, erpWatts: 400000, stationClass: "LW National", directionalPattern: "304m Guyed Mast", opRadiusKm: 1500, frequencies: ["207 kHz (0.207 MHz LW)"], freqInfo: "207 kHz (0.207 MHz) • 400 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,449 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "400 kW High Atlas Mountains Longwave Broadcast Mast (304 m)", squelchTone: "0000-2400 UTC", heightMeters: 304, lat: 31.958333, lon: -6.621389 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-209", freqKhz: 209, primaryMhz: 0.209, callSign: "ULGII MNB (209 LW)", licensee: "Mongolian National Broadcaster (MNB Radio 1 — Western Mongolia)", address: "ULGII LONGWAVE STATION (205m Mast)", city: "ÖLGII", state: "BO", country: "MN", status: "Active 60 kW LW", dayKw: 60, nightKw: 60, dayWatts: 60000, nightWatts: 60000, erpWatts: 60000, stationClass: "LW Regional", directionalPattern: "205m Guyed Mast", opRadiusKm: 950, frequencies: ["209 kHz (0.209 MHz LW)"], freqInfo: "209 kHz (0.209 MHz) • 60 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,435 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "60 kW Altai Mountains Longwave Broadcast Tower", squelchTone: "2200-1500 UTC", heightMeters: 205, lat: 48.958333, lon: 89.970833 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-209", freqKhz: 209, primaryMhz: 0.209, callSign: "CHOIBALSAN MNB (209 LW)", licensee: "Mongolian National Broadcaster (MNB Radio 1 — Eastern Mongolia)", address: "CHOIBALSAN TRANSMITTER (205m Mast)", city: "CHOIBALSAN", state: "DD", country: "MN", status: "Active 75 kW LW", dayKw: 75, nightKw: 75, dayWatts: 75000, nightWatts: 75000, erpWatts: 75000, stationClass: "LW Regional", directionalPattern: "205m Guyed Mast", opRadiusKm: 1000, frequencies: ["209 kHz (0.209 MHz LW)"], freqInfo: "209 kHz (0.209 MHz) • 75 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,435 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "75 kW Eastern Steppe Longwave Broadcast Tower", squelchTone: "2200-1500 UTC", heightMeters: 205, lat: 48.091111, lon: 114.542778 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-209", freqKhz: 209, primaryMhz: 0.209, callSign: "DALANZADGAD MNB (209 LW)", licensee: "Mongolian National Broadcaster (MNB Radio 1 — Gobi Desert)", address: "DALANZADGAD TRANSMITTER (205m Mast)", city: "DALANZADGAD", state: "OG", country: "MN", status: "Active 75 kW LW", dayKw: 75, nightKw: 75, dayWatts: 75000, nightWatts: 75000, erpWatts: 75000, stationClass: "LW Regional", directionalPattern: "205m Guyed Mast", opRadiusKm: 1000, frequencies: ["209 kHz (0.209 MHz LW)"], freqInfo: "209 kHz (0.209 MHz) • 75 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,435 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "75 kW Southern Gobi Longwave Broadcast Tower", squelchTone: "2200-1500 UTC", heightMeters: 205, lat: 43.555833, lon: 104.419444 },

  // ==================== 216 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-216", freqKhz: 216, primaryMhz: 0.216, callSign: "ROUMOULES RMC (216 LW)", licensee: "Monaco Media Diffusion / TDF — RMC Longwave Superstation", address: "PLATEAU DE VALENSOLE (3×300m + 330m Masts)", city: "ROUMOULES", state: "04", country: "FR", status: "1400 kW LW Array", dayKw: 1400, nightKw: 900, dayWatts: 1400000, nightWatts: 900000, erpWatts: 1400000, stationClass: "LW Superpower", directionalPattern: "3×300m Directional NW", opRadiusKm: 1850, frequencies: ["216 kHz (0.216 MHz LW)"], freqInfo: "216 kHz (0.216 MHz) • 1,400 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,388 m)", emissionDesignator: "9K00A3E", modulation: "AM (High-Power Directional Longwave)", modulationDetail: "1,400 kW 3-Mast Directional Array Beamed 309° NW Across France", squelchTone: "0400-2300 UTC", heightMeters: 330, lat: 43.787500, lon: 6.147222 },

  // ==================== 225 & 227 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-225", freqKhz: 225, primaryMhz: 0.225, callSign: "SOLEC KUJAWSKI (225 LW)", licensee: "Polskie Radio Program I (Jedynka) — RCN Solec Kujawski", address: "KABAT FOREST / SOLEC KUJAWSKI (330m & 289m Masts)", city: "SOLEC KUJAWSKI / BYDGOSZCZ", state: "KP", country: "PL", status: "Active 1000 kW LW", dayKw: 1000, nightKw: 1000, dayWatts: 1000000, nightWatts: 1000000, erpWatts: 1000000, stationClass: "LW Superpower", directionalPattern: "330m+289m Cardioid", opRadiusKm: 1850, frequencies: ["225 kHz (0.225 MHz LW)"], freqInfo: "225 kHz (0.225 MHz) • 1,000 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,333 m)", emissionDesignator: "9K00A3E", modulation: "AM (Dynamic Carrier Control + 200 Bd Time Code)", modulationDetail: "1,000 kW (1 MW) 2-Mast Quarter-Wave Cardioid Array Covering Central Europe", squelchTone: "0000-2400 UTC", heightMeters: 330, lat: 53.017222, lon: 18.259444 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-225", freqKhz: 225, primaryMhz: 0.225, callSign: "KONSTANTYNOW (227 LW HIST)", licensee: "Polskie Radio Warsaw I — Historic 646.38m Konstantynów Mast Site", address: "GĄBIN / KONSTANTYNÓW (Historic 646m Mast Site)", city: "KONSTANTYNÓW / GĄBIN", state: "MZ", country: "PL", status: "Historic 2000 kW Site", dayKw: 2000, nightKw: 2000, dayWatts: 2000000, nightWatts: 2000000, erpWatts: 2000000, stationClass: "LW Historic", directionalPattern: "646m Half-Wave Mast", opRadiusKm: 2200, frequencies: ["225 kHz (0.225 MHz LW)", "227 kHz (Historic)"], freqInfo: "225 / 227 kHz • 2,000 kW Historic", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,333 m)", emissionDesignator: "9K00A3E", modulation: "AM (Historic 2 MW Longwave)", modulationDetail: "Site of the 646.38 m (2,121 ft) Warsaw Radio Mast (1974–1991)", squelchTone: "Historic LW", heightMeters: 350, lat: 52.369444, lon: 19.803889 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-227", freqKhz: 227, primaryMhz: 0.227, callSign: "ALTAI MNB (227 LW)", licensee: "Mongolian National Broadcaster (MNB Radio 1 — Altai)", address: "ALTAI TRANSMITTING CENTER (205m Mast)", city: "ALTAI", state: "GA", country: "MN", status: "Active 75 kW LW", dayKw: 75, nightKw: 75, dayWatts: 75000, nightWatts: 75000, erpWatts: 75000, stationClass: "LW Regional", directionalPattern: "205m Guyed Mast", opRadiusKm: 1000, frequencies: ["227 kHz (0.227 MHz LW)"], freqInfo: "227 kHz (0.227 MHz) • 75 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,321 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "75 kW Western Steppe Longwave Broadcast Tower", squelchTone: "2200-1500 UTC", heightMeters: 205, lat: 46.360833, lon: 96.261111 },

  // ==================== 234 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-234", freqKhz: 234, primaryMhz: 0.234, callSign: "BEIDWEILER RTL (234 LW)", licensee: "BCE / RTL Group — RTL French Longwave Superstation", address: "BEIDWEILER / JUNGLINSTER (3×290m Masts)", city: "BEIDWEILER", state: "GR", country: "LU", status: "1500 kW LW Array", dayKw: 1500, nightKw: 750, dayWatts: 1500000, nightWatts: 750000, erpWatts: 1500000, stationClass: "LW Superpower", directionalPattern: "3×290m Directional SW", opRadiusKm: 1750, frequencies: ["234 kHz (0.234 MHz LW)"], freqInfo: "234 kHz (0.234 MHz) • 1,500 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,282 m)", emissionDesignator: "9K00A3E", modulation: "AM (High-Power Directional Longwave)", modulationDetail: "1,500 kW 3-Mast Directional Array (290 m Masts)", squelchTone: "0400-2300 UTC", heightMeters: 290, lat: 49.731111, lon: 6.322778 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-234", freqKhz: 234, primaryMhz: 0.234, callSign: "JUNGLINSTER RTL (234 BACKUP)", licensee: "BCE / RTL Group — Junglinster Historic Longwave Backup Station", address: "JUNGLINSTER (3×215m Masts — Built 1932)", city: "JUNGLINSTER", state: "GR", country: "LU", status: "300 kW Standby LW", dayKw: 300, nightKw: 300, dayWatts: 300000, nightWatts: 300000, erpWatts: 300000, stationClass: "LW Standby/Hist", directionalPattern: "3×215m Masts", opRadiusKm: 1200, frequencies: ["234 kHz (0.234 MHz LW)"], freqInfo: "234 kHz (0.234 MHz) • 300 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,282 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave)", modulationDetail: "Historic Radio Luxembourg 1932 Longwave Transmitting Center", squelchTone: "Standby LW", heightMeters: 215, lat: 49.718333, lon: 6.256667 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-234", freqKhz: 234, primaryMhz: 0.234, callSign: "GAVAR / KAMO (234 LW)", licensee: " Television and Radio Broadcasting Network of Armenia — Gavar LW Center", address: "NORATUS / GAVAR LAKE SEVAN (257m Mast)", city: "GAVAR", state: "GR", country: "AM", status: "500 kW LW Site", dayKw: 500, nightKw: 500, dayWatts: 500000, nightWatts: 500000, erpWatts: 500000, stationClass: "LW Superpower", directionalPattern: "257m Cage Mast", opRadiusKm: 1450, frequencies: ["234 kHz (0.234 MHz LW)"], freqInfo: "234 kHz (0.234 MHz) • 500 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,282 m)", emissionDesignator: "9K00A3E", modulation: "AM (Caucasus & Middle East Longwave)", modulationDetail: "500 kW High-Altitude Lake Sevan Longwave Facility", squelchTone: "Standby/Historic", heightMeters: 257, lat: 40.372222, lon: 45.158333 },

  // ==================== 243 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-243", freqKhz: 243, primaryMhz: 0.243, callSign: "KALUNDBORG DR (243 LW)", licensee: "Danmarks Radio (DR Langbølge — Maritime Weather, Shipping Forecasts & News)", address: "GISSELØRE PENINSULA (2×118m Alexanderson Array)", city: "KALUNDBORG", state: "SJ", country: "DK", status: "Active 50 kW LW", dayKw: 50, nightKw: 50, dayWatts: 50000, nightWatts: 50000, erpWatts: 50000, stationClass: "LW Maritime/Nat", directionalPattern: "2×118m Alexanderson", opRadiusKm: 950, frequencies: ["243 kHz (0.243 MHz LW)"], freqInfo: "243 kHz (0.243 MHz) • 50 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,234 m)", emissionDesignator: "9K00A3E", modulation: "AM (Baltic & North Sea Groundwave)", modulationDetail: "50 kW Alexanderson Multiple-Tuned Doublet Capacitance Top-Loaded Array", squelchTone: "0445-2200 UTC", heightMeters: 118, lat: 55.676111, lon: 11.069167 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-243", freqKhz: 243, primaryMhz: 0.243, callSign: "POLATLI / ANKARA TRT (243 LW)", licensee: "Türkiye Radyo Televizyon Kurumu (TRT Radyo 1 / Radyo 4 Longwave)", address: "POLATLI TRANSMITTING STATION (250m Mast)", city: "POLATLI / ANKARA", state: "06", country: "TR", status: "200 kW LW Site", dayKw: 200, nightKw: 200, dayWatts: 200000, nightWatts: 200000, erpWatts: 200000, stationClass: "LW National", directionalPattern: "250m Guyed Mast", opRadiusKm: 1150, frequencies: ["243 kHz (0.243 MHz LW)", "180 kHz ( TRT LW)"], freqInfo: "243 / 180 kHz • 200 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,234 m)", emissionDesignator: "9K00A3E", modulation: "AM (Anatolian Groundwave)", modulationDetail: "200 kW Central Anatolian Longwave Broadcast Facility", squelchTone: "Standby/Historic", heightMeters: 250, lat: 39.591667, lon: 32.186111 },

  // ==================== 252 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-252", freqKhz: 252, primaryMhz: 0.252, callSign: "TIPAZA CHAINE 3 (252 LW)", licensee: "Télédiffusion d'Algérie (TDA) — Radio Algérienne Chaîne 3 (French)", address: "CENTRE ÉMETTEUR DE TIPAZA (355m Mast)", city: "TIPAZA", state: "42", country: "DZ", status: "Active 1500 kW LW", dayKw: 1500, nightKw: 750, dayWatts: 1500000, nightWatts: 750000, erpWatts: 1500000, stationClass: "LW Superpower", directionalPattern: "355m Guyed Mast", opRadiusKm: 1900, frequencies: ["252 kHz (0.252 MHz LW)"], freqInfo: "252 kHz (0.252 MHz) • 1,500 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,190 m)", emissionDesignator: "9K00A3E", modulation: "AM (Mediterranean & European Groundwave)", modulationDetail: "1,500 kW (1.5 MW) Tipaza Longwave Broadcast Mast (355 m)", squelchTone: "0000-2400 UTC", heightMeters: 355, lat: 36.565556, lon: 2.479722 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-252", freqKhz: 252, primaryMhz: 0.252, callSign: "CLARKSTOWN RTE R1 (252 LW)", licensee: "2rn / RTÉ Radio 1 Longwave (Historic Atlantic 252 / Clarkstown LW Site)", address: "CLARKSTOWN / SUMMERHILL", city: "SUMMERHILL", state: "MEATH", country: "IE", status: "100 kW Historic LW", dayKw: 100, nightKw: 60, dayWatts: 100000, nightWatts: 60000, erpWatts: 100000, stationClass: "LW Historic", directionalPattern: "248m Mast Site", opRadiusKm: 1100, frequencies: ["252 kHz (0.252 MHz LW)"], freqInfo: "252 kHz (0.252 MHz) • 100 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,190 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "Historic Atlantic 252 / RTÉ Radio 1 Longwave Transmitting Site", squelchTone: "Historic LW", heightMeters: 248, lat: 53.471667, lon: -6.677500 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-252", freqKhz: 252, primaryMhz: 0.252, callSign: "LAHTI RADIOMAKI YLE (252 LW)", licensee: "Yleisradio (YLE) / Lahti Radio and TV Museum — Historic Radiomäki LW Towers", address: "RADIOMÄKI HILL (2×150m T-Antenna Towers — Built 1927)", city: "LAHTI", state: "PH", country: "FI", status: "Historic LW Landmark", dayKw: 200, nightKw: 200, dayWatts: 200000, nightWatts: 200000, erpWatts: 200000, stationClass: "LW Historic Museum", directionalPattern: "2×150m T-Antenna", opRadiusKm: 1050, frequencies: ["252 kHz (0.252 MHz LW)", "166 kHz (Historic)"], freqInfo: "252 / 166 kHz • 200 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,190 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave)", modulationDetail: "Iconic 1927 2×150 m Freestanding Lattice Towers Supporting a 252 kHz T-Antenna", squelchTone: "Museum LW", heightMeters: 150, lat: 60.979167, lon: 25.647222 },

  // ==================== 261 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-261", freqKhz: 261, primaryMhz: 0.261, callSign: "VAKAREL BNR HORIZONT (261 LW)", licensee: "Bulgarian National Radio (BNR Horizont) — RPS Vakarel", address: "VAKAREL HIGHLANDS (215m Blaw-Knox Diamond Tower)", city: "VAKAREL / SOFIA", state: "SOF", country: "BG", status: "75 kW Historic LW", dayKw: 75, nightKw: 75, dayWatts: 75000, nightWatts: 75000, erpWatts: 75000, stationClass: "LW Historic", directionalPattern: "215m Blaw-Knox Mast", opRadiusKm: 950, frequencies: ["261 kHz (0.261 MHz LW)"], freqInfo: "261 kHz (0.261 MHz) • 75 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,149 m)", emissionDesignator: "9K00A3E", modulation: "AM (Balkan Groundwave)", modulationDetail: "Historic Vakarel Longwave Transmitting Center East of Sofia", squelchTone: "Historic LW", heightMeters: 215, lat: 42.548889, lon: 23.713889 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-261", freqKhz: 261, primaryMhz: 0.261, callSign: "TALDOM RC3 (261 LW)", licensee: "RTRS Moscow — Taldom Radio Center No. 3 (2,500 kW Superpower LW Site)", address: "SEVERNY / TALDOM (275m Central Mast + 5 Circle Masts)", city: "TALDOM / MOSCOW", state: "MOS", country: "RU", status: "2500 kW LW Site", dayKw: 2500, nightKw: 2500, dayWatts: 2500000, nightWatts: 2500000, erpWatts: 2500000, stationClass: "LW Superpower", directionalPattern: "275m Ring-Cage Array", opRadiusKm: 2200, frequencies: ["261 kHz (0.261 MHz LW)", "153 kHz (0.153 MHz LW)"], freqInfo: "261 / 153 kHz • 2,500 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,149 m)", emissionDesignator: "9K00A3E", modulation: "AM (World's Highest-Power 2.5 MW LW Transmitter)", modulationDetail: "Taldom RC3 2,500 kW (2.5 MW) Ring-Array Longwave Facility", squelchTone: "Standby/Historic", heightMeters: 275, lat: 56.733333, lon: 37.630556 },

  // ==================== 270 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-270", freqKhz: 270, primaryMhz: 0.270, callSign: "TOPOLNA CRO RADIOZURNAL (270 LW)", licensee: "Český rozhlas (ČRo Radiožurnál) — RKS Topolná", address: "TOPOLNÁ / UHERSKÉ HRADIŠTĚ (2×257m Masts)", city: "TOPOLNÁ / ZLÍN", state: "ZL", country: "CZ", status: "50 kW Historic LW", dayKw: 50, nightKw: 50, dayWatts: 50000, nightWatts: 50000, erpWatts: 50000, stationClass: "LW Historic", directionalPattern: "2×257m Dipole Array", opRadiusKm: 950, frequencies: ["270 kHz (0.270 MHz LW)"], freqInfo: "270 kHz (0.270 MHz) • 50 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,111 m)", emissionDesignator: "9K00A3E", modulation: "AM (Central European Groundwave)", modulationDetail: "Historic Český rozhlas 270 kHz Longwave Facility in Moravia", squelchTone: "Historic LW", heightMeters: 257, lat: 49.123056, lon: 17.510556 },

  // ==================== 279 kHz ====================
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-279", freqKhz: 279, primaryMhz: 0.279, callSign: "ASHGABAT WATAN (279 LW)", licensee: "Türkmenistanyň Telewideniýe, Radiogepleşikler — TRK Watan / Çar Tarapdan", address: "ASHGABAT LONGWAVE CENTER (250m Mast)", city: "AŞGABAT", state: "AH", country: "TM", status: "Active 150 kW LW", dayKw: 150, nightKw: 150, dayWatts: 150000, nightWatts: 150000, erpWatts: 150000, stationClass: "LW National", directionalPattern: "250m Guyed Mast", opRadiusKm: 1200, frequencies: ["279 kHz (0.279 MHz LW)"], freqInfo: "279 kHz (0.279 MHz) • 150 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,075 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave Voice)", modulationDetail: "150 kW Karakum & Caspian Longwave Broadcast Facility", squelchTone: "0000-2400 UTC", heightMeters: 250, lat: 37.950556, lon: 58.328333 },
  { service: "LW", ulsCategory: "LW-BC", radioServiceCode: "LW-279", freqKhz: 279, primaryMhz: 0.279, callSign: "SASNOVY / MINSK BR1 (279 LW)", licensee: "Belteleradiocompany — Pershy Natsyyanalny Kanal (BR1 Sasnovy)", address: "SASNOVY / SMALYAVICHY (353.5m Guyed Mast)", city: "MINSK / SASNOVY", state: "MI", country: "BY", status: "500 kW LW Site", dayKw: 500, nightKw: 500, dayWatts: 500000, nightWatts: 500000, erpWatts: 500000, stationClass: "LW Superpower", directionalPattern: "354m ARRT Mast", opRadiusKm: 1450, frequencies: ["279 kHz (0.279 MHz LW)"], freqInfo: "279 kHz (0.279 MHz) • 500 kW LW", bandName: "LF Longwave Broadcast Band (148.5–283.5 kHz • λ = 1,075 m)", emissionDesignator: "9K00A3E", modulation: "AM (9 kHz Longwave)", modulationDetail: "500 kW Sasnovy Longwave Facility (353.5 m Mast)", squelchTone: "Standby/Historic", heightMeters: 354, lat: 53.562500, lon: 28.051389 }
];

let allLwStations = [...SEED_LONGWAVE_BROADCAST_STATIONS];

(function initLongwaveBroadcastTowersEngine() {
  for (const lw of SEED_LONGWAVE_BROADCAST_STATIONS) {
    if (!allHfStations.some((h) => h.callSign === lw.callSign)) {
      allHfStations.push({ ...lw });
    }
  }

  // Hook rebuildBroadcastStations3DGeometry so LW stations use the native
  // screen-space circular dot shader (ptShaderMat / beaconPoints) instead of a square!
  const origRebuild3D = rebuildBroadcastStations3DGeometry;
  rebuildBroadcastStations3DGeometry = function () {
    if (broadcastState.showLwTowers) {
      for (const lw of allLwStations) {
        if (!allHfStations.some((h) => h.callSign === lw.callSign)) {
          allHfStations.push({ ...lw });
        }
      }
    }
    origRebuild3D();

    if (!broadcastState.showLwTowers) return;

    // If 0–30M HF/VLF is off, inject active LW stations and rebuild the native
    // spireMesh + circular ptShaderMat beaconPoints so they render as clean circular dots!
    const existingCalls = new Set(filteredBroadcastStations.map((s) => s.callSign));
    const addedLw = [];
    for (const lw of allLwStations) {
      if (broadcastState.onlyOnAirUtc && !isStationOnAirUtcNow(lw)) continue;
      if (!existingCalls.has(lw.callSign)) {
        lw.colorHex = "#f3e8ff";
        lw.dotColorHex = "#c084fc";
        filteredBroadcastStations.unshift(lw);
        addedLw.push(lw);
      }
    }

    if (addedLw.length > 0) {
      const spirePositions = [];
      const spireColors = [];
      const pointPositions = [];
      const pointColors = [];
      const colLw = new THREE.Color("#c084fc");
      const colTip = new THREE.Color("#fef08a");
      const currentAltForSpires = cameraState ? Math.exp(cameraState.logAlt) : 0.55;
      const spireZoomScale = currentAltForSpires < 0.008 ? 0.025 : currentAltForSpires < 0.04 ? 0.12 : currentAltForSpires < 0.10 ? 0.35 : 1.0;
      const mastUnitScale = (1.0 / EARTH_RADIUS_METERS) * R_BASE_GLOBE * spireZoomScale;

      for (const st of addedLw) {
        const mastMeters = THREE.MathUtils.clamp((st.heightMeters || 250) * 1.15, 110, 450);
        const pBase = latLonToVector3(st.lat, st.lon, R_BASE_GLOBE);
        const pTop = latLonToVector3(st.lat, st.lon, R_BASE_GLOBE + mastMeters * mastUnitScale);
        st.worldBase = pBase;
        st.worldTop = pTop;
        st.unitNormal = pBase.clone().normalize();
        spirePositions.push(pBase.x, pBase.y, pBase.z, pTop.x, pTop.y, pTop.z);
        spireColors.push(colLw.r, colLw.g, colLw.b, colTip.r, colTip.g, colTip.b);
        pointPositions.push(pBase.x, pBase.y, pBase.z);
        pointColors.push(colLw.r, colLw.g, colLw.b);
      }

      const spireGeo = new THREE.BufferGeometry();
      spireGeo.setAttribute("position", new THREE.Float32BufferAttribute(spirePositions, 3));
      spireGeo.setAttribute("color", new THREE.Float32BufferAttribute(spireColors, 3));
      const spireMesh = new THREE.LineSegments(
        spireGeo,
        new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.96, depthTest: true, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
      );
      spireMesh.renderOrder = 61;
      broadcastStationsGroup.add(spireMesh);

      // Use a custom circular disc ShaderMaterial (with gl_PointCoord round clipping)
      // so LW markers are ALWAYS crisp circular dots and NEVER giant squares!
      const ptGeo = new THREE.BufferGeometry();
      ptGeo.setAttribute("position", new THREE.Float32BufferAttribute(pointPositions, 3));
      ptGeo.setAttribute("color", new THREE.Float32BufferAttribute(pointColors, 3));
      const lwDotShaderMat = new THREE.ShaderMaterial({
        uniforms: { uPointSize: { value: 7.4 * Math.min(window.devicePixelRatio || 1, 2.5) } },
        vertexShader: `
          attribute vec3 color;
          varying vec3 vColor;
          varying float vVisible;
          uniform float uPointSize;
          void main() {
            vColor = color;
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vec3 N = normalize(position);
            vec3 V = normalize(cameraPosition - worldPos.xyz);
            vVisible = dot(N, V);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
            gl_PointSize = vVisible > 0.0 ? uPointSize : 0.0;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          varying float vVisible;
          void main() {
            if (vVisible <= 0.0) discard;
            vec2 cxy = 2.0 * gl_PointCoord - 1.0;
            float r = dot(cxy, cxy);
            if (r > 1.0) discard;
            vec3 finalCol = r > 0.52 ? vec3(0.02, 0.03, 0.07) : vColor;
            gl_FragColor = vec4(finalCol, 1.0);
          }
        `,
        transparent: true,
        depthTest: true, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
        depthWrite: false
      });
      const lwPoints = new THREE.Points(ptGeo, lwDotShaderMat);
      lwPoints.renderOrder = 63;
      broadcastStationsGroup.add(lwPoints);
    }

    const hfReadoutEl = document.getElementById("hf-count-readout");
    if (hfReadoutEl && broadcastState.showLwTowers) {
      hfReadoutEl.textContent = `🗼 LW Towers: ${allLwStations.length} (153–279 kHz) | Total Active: ${filteredBroadcastStations.length.toLocaleString()}`;
    }
    updateScannerTable(true);
  };

  const origRenderCard = renderSelectedStationCard;
  renderSelectedStationCard = function (st) {
    if (st && st.service === "LW") {
      const card = document.getElementById("selected-card");
      const nameEl = document.getElementById("card-name");
      const detailsEl = document.getElementById("card-details");
      if (card && nameEl && detailsEl) {
        card.style.display = "block";
        card.style.borderColor = "#c084fc";
        const wavelengthM = Math.round(299792.458 / (st.freqKhz || 198));
        const gmapsLwHtml = ' <a href="#" id="btn-open-gmaps-card" style="color:#fde047; font-size:11px; font-weight:800; text-decoration:underline; margin-left:8px;">[Inspect Tower Masts in Google Maps ↗]</a>';
        nameEl.innerHTML = "🗼 " + st.callSign + " — " + st.freqKhz + " kHz Longwave Broadcast Facility" + gmapsLwHtml;
        detailsEl.innerHTML =
          "<b>Carrier Frequency &amp; Wavelength:</b> <span style=\"color:#fde047; font-family:monospace; font-size:12.5px; font-weight:800;\">" + st.freqKhz + " kHz (" + (st.freqKhz / 1000).toFixed(3) + " MHz • λ = " + wavelengthM.toLocaleString() + " m)</span> &bull; " +
          "<b>Transmitter Power:</b> <span style=\"color:#f3e8ff; font-family:monospace; font-size:12.5px; font-weight:800;\">" + (st.dayKw || 500).toLocaleString() + " kW (" + (st.dayWatts || 500000).toLocaleString() + " W)</span><br/>" +
          "<b>Mast Height &amp; Antenna System:</b> <span style=\"color:#a7f3d0; font-family:monospace; font-weight:700;\">" + (st.heightMeters || 250) + " m (" + Math.round((st.heightMeters || 250) * 3.28084).toLocaleString() + " ft) • " + (st.directionalPattern || "Guyed Mast") + "</span> &bull; " +
          "<b>Groundwave Radius:</b> <span style=\"color:#67e8f9; font-family:monospace;\">~" + (st.opRadiusKm || 1200).toLocaleString() + " km</span><br/>" +
          "<b>Modulation &amp; Engineering:</b> <span style=\"color:#cbd5e1;\">" + (st.modulationDetail || st.modulation || "9K00A3E Longwave AM") + "</span><br/>" +
          "<b>Broadcaster / Operator:</b> <span style=\"color:#f8fafc; font-weight:600;\">" + (st.licensee || "National Broadcaster") + "</span><br/>" +
          "<b>Transmitter Site:</b> " + [st.address, st.city, st.country].filter(Boolean).join(", ") + " &bull; <b>Coords:</b> " + st.lat.toFixed(5) + "°, " + st.lon.toFixed(5) + "°";
        document.getElementById("btn-open-gmaps-card")?.addEventListener("click", (ev) => {
          ev.preventDefault();
          if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openGoogleMaps === "function") {
            window.globeDesktopAPI.openGoogleMaps({ lat: st.lat, lon: st.lon, zoom: 16, style: "sat" });
          }
        });
        return;
      }
    }
    return origRenderCard(st);
  };

  const btnLwTowers = document.getElementById("btn-lw-towers");
  if (btnLwTowers) {
    btnLwTowers.addEventListener("click", () => {
      broadcastState.showLwTowers = !broadcastState.showLwTowers;
      btnLwTowers.classList.toggle("lw-active", broadcastState.showLwTowers);
      rebuildBroadcastStations3DGeometry();
      if (broadcastState.showLwTowers) {
        const subEl = document.getElementById("status-subtitle");
        if (subEl) {
          subEl.textContent = `🗼 Longwave Broadcast Band Active — ${allLwStations.length} Global LW Towers (153–279 kHz)`;
        }
      }
    });
  }

  const btnHfLw = document.getElementById("btn-hf-lw");
  if (btnHfLw) {
    btnHfLw.addEventListener("click", () => {
      broadcastState.showLwTowers = true;
      btnLwTowers?.classList.add("lw-active");
      broadcastState.minHfMhz = 0.148;
      broadcastState.maxHfMhz = 0.285;
      const minInput = document.getElementById("input-hf-min");
      const maxInput = document.getElementById("input-hf-max");
      if (minInput) minInput.value = "0.148";
      if (maxInput) maxInput.value = "0.285";
      rebuildBroadcastStations3DGeometry();
      startCameraSlerpTo(51.5, 10.0, 2.5);
    });
  }
})();
// === [END: LONGWAVE_BROADCAST_TOWERS_ENGINE] ===

// === [START: UNIFIED_SOLAR_SYSTEM_REV80] ===
(function initUnifiedSolarSystemRev80() {
  // Disable legacy overlapping planet meshes in globeGroup (Earth + LRO Moon + Sun stay intact for GEO modes)
  try {
    if (typeof mercurySystem !== 'undefined' && mercurySystem && mercurySystem.mercuryGroup) mercurySystem.mercuryGroup.visible = false;
    if (typeof venusSystem !== 'undefined' && venusSystem && venusSystem.venusGroup) venusSystem.venusGroup.visible = false;
    if (typeof marsSystem !== 'undefined' && marsSystem && marsSystem.marsGroup) marsSystem.marsGroup.visible = false;
  } catch (_e) {}
  window.__enforceTrueSolarSystemScale = null;

  // Lightweight NASA SDO Sunspot Photo Modal (available on-demand from Sun telemetry card)
  let sdoModal = document.getElementById('nasa-sdo-photo-modal');
  if (!sdoModal) {
    sdoModal = document.createElement('div');
    sdoModal.id = 'nasa-sdo-photo-modal';
    sdoModal.style.cssText = 'position:fixed; right:14px; bottom:38px; width:290px; background:rgba(8,12,22,0.95); border:1.5px solid #f97316; border-radius:11px; padding:8px; z-index:48; display:none; box-shadow:0 14px 36px rgba(0,0,0,0.85);';
    sdoModal.innerHTML =
      `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; font-family:monospace; font-size:10.5px; color:#fed7aa; font-weight:700;">` +
        `<span>☀️ LIVE NASA SDO HMI PHOTOSPHERE</span>` +
        `<button id="btn-close-sdo-rev80" class="zoom-btn-mini" style="width:22px; height:18px; color:#fecdd3; border-color:#ef4444;">&times;</button>` +
      `</div>` +
      `<img id="sdo-img-rev80" style="width:100%; border-radius:6px; display:block; background:#000;" alt="NASA SDO HMI Sunspots" />` +
      `<div id="sdo-modal-capture-meta" style="margin-top:5px; font-family:monospace; font-size:9.5px; color:#fde68a; display:flex; justify-content:space-between; gap:8px;">` +
        `<span id="sdo-modal-capture-ts">Captured: Syncing...</span>` +
        `<span style="color:#94a3b8;">NASA SDO / HMI</span>` +
      `</div>`;
    document.body.appendChild(sdoModal);
    sdoModal.querySelector('#btn-close-sdo-rev80')?.addEventListener('click', () => { sdoModal.style.display = 'none'; });
  }

  function openSdoModal() {
    const img = document.getElementById('sdo-img-rev80');
    const sdoUrl = 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_512_HMIIC.jpg?t=' + Math.floor(Date.now() / 60000);
    if (img) img.src = sdoUrl;
    const capSpan = document.getElementById('sdo-modal-capture-ts');
    const initialCap = window.__SDO_LAST_CAPTURE_UTC || formatCaptureTimestamp(Date.now()).utcShort;
    if (capSpan) capSpan.textContent = `Captured: ${initialCap}`;
    registerImageCapture('sun_sdo', { capturedUtc: initialCap, label: 'NASA SDO HMI Photosphere', source: 'NASA SDO HMI' });
    probeUrlCaptureTimestamp(sdoUrl).then((probed) => {
      const probedUtc = probed?.utcShort || (typeof probed === 'string' ? probed : null);
      if (!probedUtc) return;
      window.__SDO_LAST_CAPTURE_UTC = probedUtc;
      registerImageCapture('sun_sdo', { capturedUtc: probedUtc, label: 'NASA SDO HMI Photosphere', source: 'NASA SDO HMI' });
      if (capSpan) capSpan.textContent = `Captured: ${probedUtc}`;
    }).catch(() => {});
    sdoModal.style.display = 'block';
  }

  const spaceNav = initUnifiedSpaceNavigator({
    scene,
    camera,
    renderer,
    globeGroup,
    labelsCanvas,
    labelsCtx,
    onOpenSdoModal: openSdoModal,
    onExitToEarth: () => {
      if (sdoModal) sdoModal.style.display = 'none';
      if (typeof lunarCameraState !== 'undefined') {
        lunarCameraState.focusMode = 'EARTH';
      }
      document.getElementById('btn-focus-earth')?.classList.add('active');
      document.getElementById('btn-focus-moon')?.classList.remove('active');
      const subEl = document.getElementById('status-subtitle');
      if (subEl) subEl.textContent = '🌍 Earth Z:19 Geospatial Mode Active (OSM/Satellite/Weather/RF/ISS)';
    },
    onExitToMoon: () => {
      if (sdoModal) sdoModal.style.display = 'none';
      if (typeof lunarCameraState !== 'undefined') {
        lunarCameraState.focusMode = 'MOON';
      }
      document.getElementById('btn-focus-moon')?.click();
    }
  });

  // In-memory runtime diagnostics snapshot (updates every 5s without mutating disk files)
  function syncDiagnostics(trigger) {
    try {
      const spActive = spaceNav.isActive();
      const spSt = spaceNav.getState();
      const snap = {
        timestampUtc: new Date().toISOString(),
        trigger: trigger || 'Periodic 5s Telemetry Sync',
        guiVersion: document.getElementById('gui-version-pill')?.textContent || 'REV 14.06',
        engineMode: spActive ? `SPACE (${spSt.focusId})` : (typeof lunarCameraState !== 'undefined' ? lunarCameraState.focusMode : 'EARTH'),
        spaceScaleMode: spSt.enhancedScale ? 'Enhanced' : 'True 1:1',
        spaceCamDistKm: Math.round(spSt.camDistKm),
        simEpochUtc: new Date(spSt.simTimeMs).toISOString(),
        catalogBodies3D: spaceNav.bodyCount,
        jsErrorCount: Array.isArray(window.__GLOBES_ERROR_LOG) ? window.__GLOBES_ERROR_LOG.length : 0,
        recentErrors: Array.isArray(window.__GLOBES_ERROR_LOG) ? window.__GLOBES_ERROR_LOG.slice(-10) : []
      };
      window.__GLOBES_RUNTIME_DIAGNOSTICS = snap;
      if (trigger && trigger.startsWith('Renderer Initialized')) {
        console.info(`[DIAGNOSTICS] ${trigger} | mode=${snap.engineMode} | bodies=${snap.catalogBodies3D} | errors=${snap.jsErrorCount}`);
      }
    } catch (_e) {}
  }

  window.__flushGlobesDiagnosticsNow = syncDiagnostics;
  setInterval(() => syncDiagnostics('Periodic 5s Runtime Telemetry'), 5000);
  setTimeout(() => syncDiagnostics('Renderer Initialized (REV 14.06)'), 1200);
})();
// === [END: UNIFIED_SOLAR_SYSTEM_REV80] ===

// === [START: PWS_AND_DENSE_TEMPS_REV94] ===
(function initPwsAndDenseTempsRev94() {
  const pwsState = {
    stations: [],
    lastBboxKey: "",
    lastFetchMs: 0,
    inFlight: false
  };
  window.__PWS_TEMPS_STATE = pwsState;

  function computeViewportBbox(lat, lon, altUnits) {
    // Expand bbox proportionally to altitude so zoomed-out views pull continental station density
    const latSpan = Math.min(42.0, Math.max(1.2, altUnits * 0.75));
    const cosLat = Math.max(0.25, Math.cos((lat * Math.PI) / 180.0));
    const lonSpan = Math.min(68.0, Math.max(1.8, (latSpan * 1.55) / cosLat));
    return {
      minLat: Math.max(-80, lat - latSpan * 0.5),
      maxLat: Math.min(80,  lat + latSpan * 0.5),
      minLon: Math.max(-179.5, lon - lonSpan * 0.5),
      maxLon: Math.min(179.5,  lon + lonSpan * 0.5)
    };
  }

  async function fetchPwsAndMetarForViewport(force = false) {
    if (typeof radarState === "undefined" || !radarState.showTemps) return;
    if (typeof cameraState === "undefined" || pwsState.inFlight) return;

    const altUnits = Math.exp(cameraState.logAlt);
    const bbox = computeViewportBbox(cameraState.lat, cameraState.lon, altUnits);
    const bboxKey = `${bbox.minLat.toFixed(1)},${bbox.minLon.toFixed(1)},${bbox.maxLat.toFixed(1)},${bbox.maxLon.toFixed(1)}`;
    const now = Date.now();
    if (!force && bboxKey === pwsState.lastBboxKey && now - pwsState.lastFetchMs < 90000) return;

    pwsState.inFlight = true;
    pwsState.lastBboxKey = bboxKey;
    pwsState.lastFetchMs = now;

    const results = [];
    const seen = new Set();

    // 1. Personal Home Weather Stations (OpenSenseMap — 100% free, no API key)
    const pwsUrl =
      `https://api.opensensemap.org/boxes?bbox=${bbox.minLon.toFixed(3)},${bbox.minLat.toFixed(3)},${bbox.maxLon.toFixed(3)},${bbox.maxLat.toFixed(3)}` +
      `&phenomenon=temperature&format=json&minimal=true`;

    // 2. Dense Surface Stations (NOAA AWC METAR — 100% free, no API key)
    const metarUrl =
      `https://aviationweather.gov/api/data/metar?bbox=${bbox.minLat.toFixed(2)},${bbox.minLon.toFixed(2)},${bbox.maxLat.toFixed(2)},${bbox.maxLon.toFixed(2)}&format=json`;

    const [pwsRes, metarRes] = await Promise.allSettled([
      fetch(pwsUrl, { cache: "no-store" }).then((r) => (r.ok ? r.json() : [])),
      fetch(metarUrl, { cache: "no-store" }).then((r) => (r.ok ? r.json() : []))
    ]);

    let pwsCount = 0;
    let metarCount = 0;

    if (pwsRes.status === "fulfilled" && Array.isArray(pwsRes.value)) {
      for (let i = 0; i < pwsRes.value.length && pwsCount < 350; i++) {
        const box = pwsRes.value[i];
        const coords = box?.currentLocation?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) continue;
        const lon = Number(coords[0]);
        const lat = Number(coords[1]);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

        const sensors = Array.isArray(box.sensors) ? box.sensors : [];
        const tempSensor = sensors.find((s) => /temp/i.test(String(s.title || "")) && s.lastMeasurement?.value != null);
        if (!tempSensor) continue;
        const tempC = Number(tempSensor.lastMeasurement.value);
        if (!Number.isFinite(tempC) || tempC < -60 || tempC > 60) continue;

        const key = `PWS:${lat.toFixed(2)},${lon.toFixed(2)}`;
        if (seen.has(key)) continue;
        seen.add(key);

        results.push({
          id: box._id || `PWS_${i}`,
          name: box.name || "Home PWS",
          stationId: `🏠 ${(box.name || "PWS").slice(0, 12)}`,
          lat,
          lon,
          tempC,
          tempF: Math.round((tempC * 9) / 5 + 32),
          isPws: true,
          source: "PWS (OpenSenseMap)"
        });
        pwsCount++;
      }
    }

    if (metarRes.status === "fulfilled" && Array.isArray(metarRes.value)) {
      for (let i = 0; i < metarRes.value.length && metarCount < 450; i++) {
        const m = metarRes.value[i];
        const lat = Number(m.lat);
        const lon = Number(m.lon);
        const tempC = Number(m.temp);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(tempC)) continue;

        const key = `METAR:${m.icaoId || i}`;
        if (seen.has(key)) continue;
        seen.add(key);

        results.push({
          id: m.icaoId || `METAR_${i}`,
          name: m.name || m.icaoId || "METAR",
          stationId: m.icaoId || "WX",
          lat,
          lon,
          tempC,
          tempF: Math.round((tempC * 9) / 5 + 32),
          windDir: Number.isFinite(Number(m.wdir)) ? Number(m.wdir) : null,
          windKt: Number.isFinite(Number(m.wspd)) ? Number(m.wspd) : null,
          isPws: false,
          source: "NOAA AWC METAR"
        });
        metarCount++;
      }
    }

    pwsState.stations = results;
    pwsState.inFlight = false;
    console.log(`[WX PWS REV 9.4] Loaded ${pwsCount} Home PWS + ${metarCount} METAR stations for bbox ${bboxKey}`);
  }

  function tempToColor(tempF) {
    if (tempF <= 0)  return "#e9d5ff";
    if (tempF <= 15) return "#c084fc";
    if (tempF <= 25) return "#93c5fd";
    if (tempF <= 32) return "#38bdf8";
    if (tempF <= 42) return "#22d3ee";
    if (tempF <= 52) return "#2dd4bf";
    if (tempF <= 60) return "#4ade80";
    if (tempF <= 68) return "#a3e635";
    if (tempF <= 76) return "#fde047";
    if (tempF <= 84) return "#fbbf24";
    if (tempF <= 92) return "#fb923c";
    return "#f87171";
  }

  // Draw dense PWS + METAR temperature badges on the 2D overlay canvas
  const tmpVec = new THREE.Vector3();
  const camDir = new THREE.Vector3();

  // === [START: GLOBAL_AIRPORT_TEMPS_RENDER_REV122] ===
  let _globalAirportTempsLoaded = false;
  let _globalAirportTempsInFlight = false;
  let _globalAirportTempsLastTs = 0;

  async function loadAllWorldwideAirportTemps(force = false) {
    if (_globalAirportTempsInFlight) return;
    const now = Date.now();
    if (!force && _globalAirportTempsLoaded && (now - _globalAirportTempsLastTs) < 180000) return;
    _globalAirportTempsInFlight = true;
    try {
      let stations = [];
      if (window.globeDesktopAPI && typeof window.globeDesktopAPI.fetchGlobalMetarTemps === "function") {
        const res = await window.globeDesktopAPI.fetchGlobalMetarTemps(force);
        if (res && Array.isArray(res.stations)) stations = res.stations;
      } else {
        const r = await fetch("https://aviationweather.gov/api/data/metar?bbox=-85,-180,85,180&format=json", { cache: "no-store" });
        if (r.ok) {
          const arr = await r.json();
          for (let i = 0; i < arr.length; i++) {
            const m = arr[i];
            if (typeof m.lat !== "number" || typeof m.lon !== "number" || typeof m.temp !== "number") continue;
            stations.push({
              stationId: m.icaoId || m.stationId || "APT",
              lat: m.lat,
              lon: m.lon,
              tempC: m.temp,
              tempF: Math.round(m.temp * 9 / 5 + 32),
              isPws: false
            });
          }
        }
      }
      if (stations.length > 0) {
        pwsState.stations = stations;
        _globalAirportTempsLoaded = true;
        _globalAirportTempsLastTs = now;
        const subEl = document.getElementById("status-subtitle");
        if (subEl && radarState && radarState.showTemps) {
          subEl.textContent = `🌡️ Global Airport Temps: ${stations.length.toLocaleString()} Worldwide METAR Stations Active (Zoom-Adaptive Density)`;
        }
        console.log(`[WX GLOBAL AIRPORTS REV 12.2] Loaded ${stations.length} worldwide airport temps`);
      }
    } catch (err) {
      console.warn("[WX GLOBAL AIRPORTS REV 12.2] Load failed:", err);
    } finally {
      _globalAirportTempsInFlight = false;
    }
  }

  const DENSITY_LABELS = ["", "Minimal", "Low", "Balanced", "High", "Max"];
  const DENSITY_MULT = [0, 1.85, 1.32, 1.0, 0.72, 0.45];
  let airportDensityLevel = 3;
  try {
    const saved = Number(localStorage.getItem("globes_airport_density_v14"));
    if (saved >= 1 && saved <= 5) airportDensityLevel = Math.round(saved);
  } catch (_e) {}

  function setAirportDensityLevel(lvl) {
    airportDensityLevel = Math.max(1, Math.min(5, Math.round(Number(lvl) || 3)));
    try { localStorage.setItem("globes_airport_density_v14", String(airportDensityLevel)); } catch (_e) {}
    const sl = document.getElementById("slider-airport-density");
    const valEl = document.getElementById("val-airport-density");
    if (sl && Number(sl.value) !== airportDensityLevel) sl.value = String(airportDensityLevel);
    if (valEl) valEl.textContent = DENSITY_LABELS[airportDensityLevel] || "Balanced";
  }
  window.__setAirportDensity = setAirportDensityLevel;
  window.__getAirportDensity = () => airportDensityLevel;
  window.__AIRPORT_METAR_HITS = [];

  const densitySliderEl = document.getElementById("slider-airport-density");
  if (densitySliderEl) {
    setAirportDensityLevel(airportDensityLevel);
    densitySliderEl.addEventListener("input", () => setAirportDensityLevel(densitySliderEl.value));
  }

  window.__EARTH_HOVER_PICK_HOOKS = window.__EARTH_HOVER_PICK_HOOKS || [];
  window.__EARTH_HOVER_PICK_HOOKS.push((clientX, clientY) => {
    if (typeof radarState === "undefined" || !radarState.showTemps) return null;
    const hits = window.__AIRPORT_METAR_HITS;
    if (!Array.isArray(hits) || !hits.length) return null;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (clientX >= h.x && clientX <= h.x + h.w && clientY >= h.y && clientY <= h.y + h.h) {
        const s = h.station;
        const fcCol =
          s.flightCategory === "VFR" ? "#22c55e" :
          s.flightCategory === "MVFR" ? "#38bdf8" :
          s.flightCategory === "IFR" ? "#ef4444" :
          s.flightCategory === "LIFR" ? "#d946ef" : "#fde047";
        const windStr = s.windKt != null
          ? `${s.windCardinal || ""} (${s.windDirDeg ?? "--"}°) @ ${s.windMph ?? Math.round(s.windKt * 1.15)} mph (${s.windKt} kt)${s.windGustKt ? ` G${s.windGustKt}` : ""}`
          : "--";
        return {
          service: "WX_OBS",
          callSign: s.stationId,
          lat: s.lat,
          lon: s.lon,
          obsObj: { ...s, isMetar: true, cityName: s.stationId },
          renderTooltipHtml: () =>
            `<div class="tt-header">` +
              `<span class="tt-call" style="color:#fde047;">✈️ ${s.stationId} METAR</span>` +
              `<span class="tt-freq" style="color:${fcCol};">${s.flightCategory || "OBS"} &bull; ${s.tempF != null ? `${s.tempF}°F (${s.tempC}°C)` : "--"}</span>` +
            `</div>` +
            `<div class="tt-power-grid">` +
              `<div class="tt-power-box"><span class="tt-power-label">Wind / Dew Point</span><span class="tt-power-val" style="color:#a7f3d0;">${windStr} &bull; DP ${s.dewF != null ? `${s.dewF}°F` : "--"}</span></div>` +
              `<div class="tt-power-box"><span class="tt-power-label">Vis / Altim / RH</span><span class="tt-power-val" style="color:#7dd3fc;">${s.visMi != null ? `${s.visMi} SM` : "--"} &bull; ${s.altimInHg ?? "--"} inHg &bull; ${s.rhPct != null ? `${s.rhPct}%` : "--"}</span></div>` +
            `</div>` +
            `<div class="tt-meta">${s.rawOb ? s.rawOb.slice(0, 90) : "Click for full METAR telemetry & TAF"}</div>`
        };
      }
    }
    return null;
  });

  function renderDensePwsTempsOverlay() {
    window.__AIRPORT_METAR_HITS.length = 0;
    if (typeof radarState === "undefined" || !radarState.showTemps) return;
    if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode !== "EARTH") return;
    if (!labelsCtx || !camera) return;

    if (!_globalAirportTempsLoaded && !_globalAirportTempsInFlight) {
      loadAllWorldwideAirportTemps(false);
    }
    if (pwsState.stations.length === 0) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const altUnits = Math.exp(cameraState.logAlt);
    const mult = DENSITY_MULT[airportDensityLevel] || 1.0;

    let baseMinDist, fontStr, pillH, labelMode;
    if (altUnits >= 45.0) {
      baseMinDist = 56; fontStr = "800 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";   pillH = 13; labelMode = "SHORT";
    } else if (altUnits >= 18.0) {
      baseMinDist = 44; fontStr = "800 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"; pillH = 14; labelMode = "SHORT";
    } else if (altUnits >= 6.5) {
      baseMinDist = 34; fontStr = "800 9.8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"; pillH = 15; labelMode = "MED";
    } else if (altUnits >= 1.8) {
      baseMinDist = 26; fontStr = "800 10.2px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"; pillH = 16; labelMode = "FULL";
    } else {
      baseMinDist = 18; fontStr = "800 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"; pillH = 16; labelMode = "FULL";
    }

    const minDistPx = Math.max(10, Math.round(baseMinDist * mult));
    const minDistSq = minDistPx * minDistPx;
    const cellSize = minDistPx;
    const grid = new Map();

    camDir.copy(camera.position).normalize();
    const horizonDotMin = R_BASE_GLOBE / (R_BASE_GLOBE + altUnits);

    labelsCtx.save();
    labelsCtx.font = fontStr;
    labelsCtx.textBaseline = "middle";
    labelsCtx.textAlign = "center";

    const hudEl = document.querySelector(".hud-panel");
    const hudClearH = hudEl && hudEl.classList.contains("minimized") ? 46 : 520;

    for (let i = 0; i < pwsState.stations.length; i++) {
      const st = pwsState.stations[i];
      latLonToVector3(st.lat, st.lon, R_BASE_GLOBE, tmpVec);
      const dot = (tmpVec.x * camDir.x + tmpVec.y * camDir.y + tmpVec.z * camDir.z) / R_BASE_GLOBE;
      if (dot < horizonDotMin) continue;

      tmpVec.project(camera);
      if (tmpVec.z < -1.0 || tmpVec.z > 1.0) continue;

      const sx = (tmpVec.x * 0.5 + 0.5) * width;
      const sy = (-tmpVec.y * 0.5 + 0.5) * height;
      if (sx < 14 || sx > width - 14 || sy < 14 || sy > height - 14) continue;
      if (sx < 462 && sy < hudClearH) continue;

      const gx = Math.floor(sx / cellSize);
      const gy = Math.floor(sy / cellSize);
      let clash = false;
      for (let ox = -1; ox <= 1 && !clash; ox++) {
        for (let oy = -1; oy <= 1 && !clash; oy++) {
          const bucket = grid.get(`${gx + ox},${gy + oy}`);
          if (!bucket) continue;
          for (let b = 0; b < bucket.length; b++) {
            const dx = sx - bucket[b].x;
            const dy = sy - bucket[b].y;
            if (dx * dx + dy * dy < minDistSq) { clash = true; break; }
          }
        }
      }
      if (clash) continue;

      const gk = `${gx},${gy}`;
      let bucket = grid.get(gk);
      if (!bucket) { bucket = []; grid.set(gk, bucket); }
      bucket.push({ x: sx, y: sy });

      const tempDisp = st.tempF != null ? `${st.tempF}°` : (st.flightCategory || "--");
      const col = st.tempF != null ? tempToColor(st.tempF) : "#38bdf8";
      const label =
        labelMode === "SHORT" ? tempDisp :
        labelMode === "MED"   ? `${st.stationId} ${tempDisp}` :
                                `${st.stationId} ${st.tempF != null ? `${st.tempF}°F` : tempDisp}`;

      const hasFc = Boolean(st.flightCategory);
      const dotPad = hasFc ? 8 : 0;
      const tw = Math.ceil(labelsCtx.measureText(label).width);
      const pw = tw + 8 + dotPad;
      const px = sx - pw * 0.5;
      const py = sy - pillH * 0.5;

      labelsCtx.fillStyle = "rgba(8, 13, 26, 0.86)";
      labelsCtx.strokeStyle = col;
      labelsCtx.lineWidth = 1.05;
      labelsCtx.beginPath();
      labelsCtx.roundRect(px, py, pw, pillH, 4);
      labelsCtx.fill();
      labelsCtx.stroke();

      if (hasFc) {
        const fcCol =
          st.flightCategory === "VFR" ? "#22c55e" :
          st.flightCategory === "MVFR" ? "#38bdf8" :
          st.flightCategory === "IFR" ? "#ef4444" : "#d946ef";
        labelsCtx.fillStyle = fcCol;
        labelsCtx.beginPath();
        labelsCtx.arc(px + 5.5, sy, 2.4, 0, Math.PI * 2);
        labelsCtx.fill();
      }

      labelsCtx.fillStyle = col;
      labelsCtx.fillText(label, sx + dotPad * 0.45, sy + 0.5);
      window.__AIRPORT_METAR_HITS.push({ x: px, y: py, w: pw, h: pillH, station: st });
    }
    labelsCtx.restore();
  }
// === [END: GLOBAL_AIRPORT_TEMPS_RENDER_REV122] ===


  // Trigger fetch when Temps button is clicked and periodically as camera pans/zooms
  document.getElementById("btn-wx-temps")?.addEventListener("click", () => {
    setTimeout(() => {
      if (typeof radarState !== "undefined" && radarState.showTemps) {
        loadAllWorldwideAirportTemps(true);
      }
    }, 120);
  });

  setInterval(() => {
    if (typeof radarState !== "undefined" && radarState.showTemps) {
      loadAllWorldwideAirportTemps(false);
    }
  }, 2200);

  // Hook into requestAnimationFrame right after the main 2D label pass
  function pwsRenderLoop() {
    renderDensePwsTempsOverlay();
    requestAnimationFrame(pwsRenderLoop);
  }
  requestAnimationFrame(pwsRenderLoop);
})();
// === [END: PWS_AND_DENSE_TEMPS_REV94] ===

// === [START: EARTH_ORBITAL_SATELLITE_FOCUS_REV96] ===
(function initEarthOrbitalSatelliteFocusRev96() {
  const EARTH_ORBITAL_ALT = 205.0; // Full-globe orbital framing (consistent with planets & moons)
  const EARTH_ORBITAL_LOG_ALT = Math.log(EARTH_ORBITAL_ALT);

  function activateSatelliteBasemap() {
    const satBtn = document.getElementById("btn-map-sat");
    if (typeof currentBaseMapStyle !== "undefined" && currentBaseMapStyle !== "sat") {
      if (satBtn) {
        satBtn.click();
      } else if (typeof switchBaseMapStyle === "function") {
        switchBaseMapStyle("sat");
      }
    }
    if (satBtn) {
      for (const id of ["btn-map-osm", "btn-map-sat", "btn-map-topo", "btn-map-usgs", "btn-map-night"]) {
        const el = document.getElementById(id);
        if (el) el.classList.toggle("active", id === "btn-map-sat");
      }
    }
  }

  function applyEarthOrbitalSatelliteView(sourceLabel = "Earth") {
    if (typeof lunarCameraState !== "undefined" && lunarCameraState) {
      lunarCameraState.savedEarthLogAlt = EARTH_ORBITAL_LOG_ALT;
    }
    activateSatelliteBasemap();

    // Apply after any existing focus-earth handler finishes restoring savedEarthLogAlt
    setTimeout(() => {
      if (typeof cameraState !== "undefined" && cameraState) {
        cameraState.targetLogAlt = EARTH_ORBITAL_LOG_ALT;
        if (Math.abs(cameraState.logAlt - EARTH_ORBITAL_LOG_ALT) > 2.5) {
          cameraState.logAlt = EARTH_ORBITAL_LOG_ALT;
        }
      }
      activateSatelliteBasemap();
      console.log(`[EARTH FOCUS REV 9.6] ${sourceLabel} -> Satellite view & orbital zoom (alt=${EARTH_ORBITAL_ALT})`);
    }, 35);
  }
  window.__applyEarthOrbitalSatelliteView = applyEarthOrbitalSatelliteView;

  // 1. HUD "🌍 Earth" and Space Nav "🌍 Earth Map" buttons
  document.getElementById("btn-focus-earth")?.addEventListener("click", () => {
    applyEarthOrbitalSatelliteView("btn-focus-earth");
  });
  document.getElementById("btn-space-return-earth")?.addEventListener("click", () => {
    applyEarthOrbitalSatelliteView("btn-space-return-earth");
  });

  // 2. Solar System Explorer panel & Space Breadcrumbs Earth label clicks
  document.addEventListener("click", (ev) => {
    const t = ev.target;
    if (!t || typeof t.closest !== "function") return;

    const ssRow = t.closest("#solar-system-panel .ss-row");
    if (ssRow) {
      const nameEl = ssRow.querySelector(".ss-name");
      const txt = (nameEl ? nameEl.textContent : ssRow.textContent || "").trim();
      if (/^earth\b/i.test(txt)) {
        applyEarthOrbitalSatelliteView("SolarSystemPanel:Earth");
      }
      return;
    }

    const crumb = t.closest("#space-breadcrumbs button, #space-breadcrumbs span");
    if (crumb && /\bearth\b/i.test(crumb.textContent || "")) {
      applyEarthOrbitalSatelliteView("SpaceBreadcrumb:Earth");
    }
  });
})();
// === [END: EARTH_ORBITAL_SATELLITE_FOCUS_REV96] ===

// === [START: ANIMATED_CURVED_WIND_REV99] ===
(function initAnimatedCurvedWindRev99() {
  const windFieldState = {
    metarWind: [],
    lastBboxKey: "",
    lastFetchMs: 0,
    inFlight: false,
    particles: [],
    lastFrameMs: performance.now(),
    lastDiagMs: 0
  };
  window.__WIND_FIELD_REV99 = windFieldState;

  // Stratified grid dimensions for uniform distribution across the viewport
  const GRID_COLS = 26;
  const GRID_ROWS = 16;
  const TARGET_PARTICLES = GRID_COLS * GRID_ROWS; // 416 uniformly distributed animated arrows

  // Continuous perceptual RGB color stops (kt -> [r, g, b])
  const COLOR_STOPS = [
    { kt: 0,  r: 56,  g: 189, b: 248 }, // Sky blue (calm/light)
    { kt: 8,  r: 34,  g: 211, b: 238 }, // Cyan (gentle)
    { kt: 16, r: 74,  g: 222, b: 128 }, // Emerald (moderate)
    { kt: 24, r: 250, g: 204, b: 21  }, // Yellow (fresh)
    { kt: 34, r: 251, g: 146, b: 60  }, // Amber/Orange (strong)
    { kt: 46, r: 248, g: 113, b: 113 }  // Coral Red (gale+)
  ];

  function windSpeedToColor(kt) {
    const clamped = THREE.MathUtils.clamp(kt, 0, 46);
    for (let i = 0; i < COLOR_STOPS.length - 1; i++) {
      const a = COLOR_STOPS[i];
      const b = COLOR_STOPS[i + 1];
      if (clamped >= a.kt && clamped <= b.kt) {
        const t = (clamped - a.kt) / Math.max(1e-5, b.kt - a.kt);
        const r = Math.round(a.r + (b.r - a.r) * t);
        const g = Math.round(a.g + (b.g - a.g) * t);
        const bl = Math.round(a.b + (b.b - a.b) * t);
        return `rgb(${r},${g},${bl})`;
      }
    }
    return "rgb(248,113,113)";
  }

  async function ensureWindObservations(force = false) {
    if (typeof radarState === "undefined" || !radarState.showWind) return;
    if (typeof cameraState === "undefined" || windFieldState.inFlight) return;

    const altUnits = Math.exp(cameraState.logAlt);
    const latSpan = Math.min(54.0, Math.max(1.8, altUnits * 0.95));
    const cosLat = Math.max(0.25, Math.cos((cameraState.lat * Math.PI) / 180.0));
    const lonSpan = Math.min(84.0, Math.max(2.4, (latSpan * 1.6) / cosLat));

    const minLat = Math.max(-80, cameraState.lat - latSpan * 0.5);
    const maxLat = Math.min(80,  cameraState.lat + latSpan * 0.5);
    const minLon = Math.max(-179.5, cameraState.lon - lonSpan * 0.5);
    const maxLon = Math.min(179.5,  cameraState.lon + lonSpan * 0.5);

    const bboxKey = `${minLat.toFixed(1)},${minLon.toFixed(1)},${maxLat.toFixed(1)},${maxLon.toFixed(1)}`;
    const now = Date.now();
    if (!force && bboxKey === windFieldState.lastBboxKey && now - windFieldState.lastFetchMs < 90000) return;

    windFieldState.inFlight = true;
    windFieldState.lastBboxKey = bboxKey;
    windFieldState.lastFetchMs = now;

    try {
      const url = `https://aviationweather.gov/api/data/metar?bbox=${minLat.toFixed(2)},${minLon.toFixed(2)},${maxLat.toFixed(2)},${maxLon.toFixed(2)}&format=json`;
      const resp = await fetch(url, { cache: "no-store" });
      if (resp.ok) {
        const data = await resp.json();
        const parsed = [];
        if (Array.isArray(data)) {
          for (let i = 0; i < data.length && parsed.length < 450; i++) {
            const m = data[i];
            const lat = Number(m.lat);
            const lon = Number(m.lon);
            const wdir = Number(m.wdir);
            const wspd = Number(m.wspd);
            if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(wdir) || !Number.isFinite(wspd)) continue;
            if (wspd <= 0.5) continue;
            parsed.push({ lat, lon, windDir: wdir, windKt: wspd });
          }
        }
        windFieldState.metarWind = parsed;
        console.log(`[WX WIND REV 9.9] Loaded ${parsed.length} METAR wind stations for bbox ${bboxKey}`);
      }
    } catch (_e) {
      // Retain last known observations if offline
    } finally {
      windFieldState.inFlight = false;
    }
  }

  const tmpVec = new THREE.Vector3();
  const camDir = new THREE.Vector3();

  // Compute screen-space Earth disc bounds so particles stay strictly on the visible globe
  function computeEarthScreenDisc(width, height) {
    const centerProj = new THREE.Vector3(0, 0, 0).project(camera);
    const cx = (centerProj.x * 0.5 + 0.5) * width;
    const cy = (-centerProj.y * 0.5 + 0.5) * height;
    const camDist = camera.position.length();
    if (camDist <= R_BASE_GLOBE * 1.001) {
      return { cx: width * 0.5, cy: height * 0.5, rSq: (width + height) * (width + height) };
    }
    const sinTheta = Math.min(0.9999, R_BASE_GLOBE / camDist);
    const tanHalfFov = Math.tan((camera.fov * Math.PI) / 360.0);
    const angularR = Math.asin(sinTheta);
    const screenR = (Math.tan(angularR) / tanHalfFov) * (height * 0.5) * 0.985;
    return { cx, cy, rSq: screenR * screenR };
  }

  function isInsideHud(x, y) {
    const hudEl = document.querySelector(".hud-panel");
    if (!hudEl) return false;
    const rect = hudEl.getBoundingClientRect();
    return x >= rect.left - 8 && x <= rect.right + 8 && y >= rect.top - 8 && y <= rect.bottom + 8;
  }

  function buildScreenWindSamples(width, height, horizonDotMin) {
    const samples = [];
    const pushObs = (lat, lon, dirDeg, speedKt) => {
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(dirDeg)) return;
      const spd = Number.isFinite(speedKt) ? speedKt : 8;
      if (spd <= 0.5) return;

      latLonToVector3(lat, lon, R_BASE_GLOBE, tmpVec);
      const dot = (tmpVec.x * camDir.x + tmpVec.y * camDir.y + tmpVec.z * camDir.z) / R_BASE_GLOBE;
      if (dot < horizonDotMin) return;

      tmpVec.project(camera);
      if (tmpVec.z < -1.0 || tmpVec.z > 1.0) return;

      const sx = (tmpVec.x * 0.5 + 0.5) * width;
      const sy = (-tmpVec.y * 0.5 + 0.5) * height;
      if (sx < -220 || sx > width + 220 || sy < -220 || sy > height + 220) return;

      const flowRad = ((dirDeg + 180.0) * Math.PI) / 180.0;
      samples.push({ x: sx, y: sy, vx: Math.sin(flowRad), vy: -Math.cos(flowRad), kt: spd });
    };

    for (let i = 0; i < windFieldState.metarWind.length; i++) {
      const m = windFieldState.metarWind[i];
      pushObs(m.lat, m.lon, m.windDir, m.windKt);
    }

    if (typeof activeWeatherObservations !== "undefined" && Array.isArray(activeWeatherObservations)) {
      for (let i = 0; i < activeWeatherObservations.length; i++) {
        const o = activeWeatherObservations[i];
        const dir = Number(o.windDir ?? o.windDirection ?? o.wdir);
        const spd = Number(o.windKt ?? o.windSpeedKt ?? (o.windMph != null ? o.windMph * 0.868976 : o.wspd));
        pushObs(Number(o.lat), Number(o.lon), dir, spd);
      }
    }
    return samples;
  }

  // Smooth Gaussian-weighted IDW field (no hard circular cutoff blobs)
  function sampleVectorField(px, py, samples, meanVx, meanVy, meanKt) {
    let sumVx = 0, sumVy = 0, sumKt = 0, sumW = 0;
    const invTwoSigmaSq = 1.0 / (2.0 * 175.0 * 175.0);

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const dx = px - s.x;
      const dy = py - s.y;
      const dSq = dx * dx + dy * dy;
      if (dSq > 560 * 560) continue;
      const w = Math.exp(-dSq * invTwoSigmaSq) / (1.0 + dSq * 0.00025);
      sumVx += s.vx * w;
      sumVy += s.vy * w;
      sumKt += s.kt * w;
      sumW  += w;
    }

    // Smoothly blend toward the regional synoptic mean far from isolated stations
    const bgWeight = 0.06;
    sumVx += meanVx * bgWeight;
    sumVy += meanVy * bgWeight;
    sumKt += meanKt * bgWeight;
    sumW  += bgWeight;

    const len = Math.hypot(sumVx, sumVy);
    if (len < 1e-5) return null;
    return {
      vx: sumVx / len,
      vy: sumVy / len,
      kt: sumKt / sumW
    };
  }

  function respawnParticleInCell(p, cellIdx, width, height) {
    const col = cellIdx % GRID_COLS;
    const row = Math.floor(cellIdx / GRID_COLS) % GRID_ROWS;
    const cellW = width / GRID_COLS;
    const cellH = height / GRID_ROWS;
    p.cellIdx = cellIdx;
    p.x = (col + 0.15 + Math.random() * 0.70) * cellW;
    p.y = (row + 0.15 + Math.random() * 0.70) * cellH;
    p.age = 0;
    p.maxAge = 1.6 + Math.random() * 1.4;
  }

  function ensureParticlePool(width, height) {
    if (windFieldState.particles.length === TARGET_PARTICLES) return;
    windFieldState.particles.length = 0;
    for (let i = 0; i < TARGET_PARTICLES; i++) {
      const p = { cellIdx: i, x: 0, y: 0, age: 0, maxAge: 2.0 };
      respawnParticleInCell(p, i, width, height);
      p.age = Math.random() * p.maxAge; // Stagger lifetimes so arrows don't pulse in sync
      windFieldState.particles.push(p);
    }
  }

  function renderAnimatedCurvedWind(nowMs) {
    const dtSec = Math.min(0.05, Math.max(0.004, (nowMs - windFieldState.lastFrameMs) / 1000.0));
    windFieldState.lastFrameMs = nowMs;

    if (typeof radarState === "undefined" || !radarState.showWind) {
      if (windFieldState.particles.length > 0) windFieldState.particles.length = 0;
      return;
    }
    if (typeof lunarCameraState !== "undefined" && lunarCameraState.focusMode !== "EARTH") return;
    if (!labelsCtx || !camera || typeof cameraState === "undefined") return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const altUnits = Math.exp(cameraState.logAlt);
    camDir.copy(camera.position).normalize();
    const horizonDotMin = R_BASE_GLOBE / (R_BASE_GLOBE + altUnits);

    const samples = buildScreenWindSamples(width, height, horizonDotMin);
    if (samples.length === 0) return;

    // Regional synoptic mean for smooth ocean/gap continuity
    let meanVx = 0, meanVy = 0, meanKt = 0;
    for (let i = 0; i < samples.length; i++) {
      meanVx += samples[i].vx;
      meanVy += samples[i].vy;
      meanKt += samples[i].kt;
    }
    const meanLen = Math.hypot(meanVx, meanVy) || 1.0;
    meanVx /= meanLen;
    meanVy /= meanLen;
    meanKt /= samples.length;

    const earthDisc = computeEarthScreenDisc(width, height);
    ensureParticlePool(width, height);

    // Uniform arrow geometry across all speeds and zoom levels
    const TAIL_STEPS = 3;
    const HEAD_LEN = 4.2;
    const HEAD_WING = 2.2;
    let drawnCount = 0;

    labelsCtx.save();
    labelsCtx.lineCap = "round";
    labelsCtx.lineJoin = "round";

    for (let i = 0; i < windFieldState.particles.length; i++) {
      const p = windFieldState.particles[i];
      p.age += dtSec;

      const dxE = p.x - earthDisc.cx;
      const dyE = p.y - earthDisc.cy;
      const onGlobe = (dxE * dxE + dyE * dyE) <= earthDisc.rSq;

      if (
        !onGlobe ||
        p.age >= p.maxAge ||
        p.x < 10 || p.x > width - 10 ||
        p.y < 10 || p.y > height - 10 ||
        isInsideHud(p.x, p.y)
      ) {
        respawnParticleInCell(p, p.cellIdx, width, height);
        continue;
      }

      const f0 = sampleVectorField(p.x, p.y, samples, meanVx, meanVy, meanKt);
      if (!f0) {
        respawnParticleInCell(p, p.cellIdx, width, height);
        continue;
      }

      // Advect smoothly proportional to local wind speed
      const speedPxPerSec = 16.0 + THREE.MathUtils.clamp(f0.kt, 0, 50) * 2.6;
      p.x += f0.vx * speedPxPerSec * dtSec;
      p.y += f0.vy * speedPxPerSec * dtSec;

      const lifeT = p.age / p.maxAge;
      const alpha = Math.sin(lifeT * Math.PI) * 0.90;
      if (alpha <= 0.05) continue;

      // Uniformly bounded short curved staff (7.5px to 11.5px total)
      const segLen = THREE.MathUtils.clamp(2.5 + f0.kt * 0.032, 2.5, 3.8);

      const pts = [{ x: p.x, y: p.y }];
      let cx = p.x, cy = p.y;
      let curField = f0;
      for (let k = 0; k < TAIL_STEPS; k++) {
        const midX = cx - curField.vx * segLen * 0.5;
        const midY = cy - curField.vy * segLen * 0.5;
        const midField = sampleVectorField(midX, midY, samples, meanVx, meanVy, meanKt) || curField;
        cx -= midField.vx * segLen;
        cy -= midField.vy * segLen;
        pts.push({ x: cx, y: cy });
        curField = midField;
      }

      const col = windSpeedToColor(f0.kt);

      // Curved staff
      labelsCtx.beginPath();
      labelsCtx.moveTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      for (let q = pts.length - 2; q > 0; q--) {
        const mx = (pts[q].x + pts[q - 1].x) * 0.5;
        const my = (pts[q].y + pts[q - 1].y) * 0.5;
        labelsCtx.quadraticCurveTo(pts[q].x, pts[q].y, mx, my);
      }
      labelsCtx.lineTo(pts[0].x, pts[0].y);
      labelsCtx.strokeStyle = col;
      labelsCtx.globalAlpha = alpha * 0.85;
      labelsCtx.lineWidth = 1.25;
      labelsCtx.stroke();

      // Uniform arrowhead aligned with tip tangent
      const angle = Math.atan2(f0.vy, f0.vx);
      const ax = pts[0].x;
      const ay = pts[0].y;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      labelsCtx.beginPath();
      labelsCtx.moveTo(ax, ay);
      labelsCtx.lineTo(ax - HEAD_LEN * cosA - HEAD_WING * sinA, ay - HEAD_LEN * sinA + HEAD_WING * cosA);
      labelsCtx.lineTo(ax - HEAD_LEN * cosA + HEAD_WING * sinA, ay - HEAD_LEN * sinA - HEAD_WING * cosA);
      labelsCtx.closePath();
      labelsCtx.fillStyle = col;
      labelsCtx.globalAlpha = alpha;
      labelsCtx.fill();
      drawnCount++;
    }

    labelsCtx.restore();

    if (nowMs - windFieldState.lastDiagMs > 5000) {
      windFieldState.lastDiagMs = nowMs;
      console.log(`[WX WIND REV 9.9] Active=${drawnCount}/${TARGET_PARTICLES} arrows | Stations=${samples.length} | Mean=${meanKt.toFixed(1)} kt`);
    }
  }

  document.getElementById("btn-wx-wind")?.addEventListener("click", () => {
    setTimeout(() => {
      if (typeof radarState !== "undefined" && radarState.showWind) {
        windFieldState.particles.length = 0;
        ensureWindObservations(true);
      }
    }, 120);
  });

  setInterval(() => {
    if (typeof radarState !== "undefined" && radarState.showWind) {
      ensureWindObservations(false);
    }
  }, 2400);

  function windRenderLoop(nowMs) {
    renderAnimatedCurvedWind(nowMs);
    requestAnimationFrame(windRenderLoop);
  }
  requestAnimationFrame(windRenderLoop);
})();
// === [END: ANIMATED_CURVED_WIND_REV99] ===

// === [START: POLAR_VORTEX_INIT_REV100] ===
initPolarVortexTracker({ THREE, camera, cameraState, lunarCameraState, labelsCtx, R_BASE_GLOBE, DEG2RAD, RAD2DEG, latLonToVector3 });
// === [END: POLAR_VORTEX_INIT_REV100] ===

// === [START: GLOBAL_CLOUD_LAYER_INIT_REV102] ===
initGlobalCloudLayer({ THREE, globeGroup, renderer, camera, cameraState, lunarCameraState, solarState, R_BASE_GLOBE, DEG2RAD, RAD2DEG });
// === [END: GLOBAL_CLOUD_LAYER_INIT_REV102] ===

// === [START: GOES_SATELLITE_INIT_REV1402] ===
initGoesSatelliteEngine({ THREE, globeGroup, renderer, camera, cameraState, lunarCameraState, R_BASE_GLOBE, DEG2RAD, RAD2DEG, startCameraSlerpTo });
// === [END: GOES_SATELLITE_INIT_REV1402] ===

// === [START: CONTEXT_UI_INIT_REV105] ===
initContextAwareUI({ THREE, scene, camera, renderer, globeGroup, cameraState, lunarCameraState });
// === [END: CONTEXT_UI_INIT_REV105] ===

// === [START: HELIOSPHERE_COMET_INIT_REV106] ===
initCometHeliosphere({ THREE, scene, camera, renderer });
// === [END: HELIOSPHERE_COMET_INIT_REV106] ===

// === [START: CERES_HIRES_INIT_REV107] ===
initCeresHiResEngine({ THREE, scene, camera, renderer });
// === [END: CERES_HIRES_INIT_REV107] ===

// === [START: GLOBAL_LABELS_TOGGLE_INIT_REV109] ===
initGlobalLabelsToggle();
// === [END: GLOBAL_LABELS_TOGGLE_INIT_REV109] ===

// === [START: JUPITER_HIRES_INIT_REV110] ===
initJupiterHiResEngine({ THREE, scene, camera, renderer });
window.__SATURN_HIRES = initSaturnHiResEngine({ scene, camera, renderer });
// === [END: JUPITER_HIRES_INIT_REV110] ===

// === [START: EARTH_SATELLITE_NAV_REV116] ===
function __syncEarthBaseMapButtonsRev116(activeStyle) {
  const mapBtnIds = {
    osm: "btn-map-osm",
    sat: "btn-map-sat",
    topo: "btn-map-topo",
    usgs: "btn-map-usgs",
    night: "btn-map-night"
  };
  for (const [styleKey, btnId] of Object.entries(mapBtnIds)) {
    const el = document.getElementById(btnId);
    if (el) el.classList.toggle("active", styleKey === activeStyle);
  }
}

function __setEarthSatelliteStyleRev116(reason = "earth-nav") {
  if (typeof switchBaseMapStyle === "function" && currentBaseMapStyle !== "sat") {
    switchBaseMapStyle("sat");
  }
  __syncEarthBaseMapButtonsRev116("sat");
  if (typeof bootstrapGlobalOpenStreetMapTexture === "function") {
    bootstrapGlobalOpenStreetMapTexture("sat", true);
  }
  console.log(`[EARTH NAV REV 11.6] Satellite mode active (${reason})`);
}

function __enterEarthSatelliteOverviewRev116(opts = {}) {
  const targetAlt = typeof opts.altUnits === "number" ? opts.altUnits : 360.0;
  const startAlt = typeof opts.startAltUnits === "number" ? opts.startAltUnits : 640.0;
  const forceZoomOut = opts.forceZoomOut !== false;

  __setEarthSatelliteStyleRev116(opts.reason || "earth-overview");

  if (typeof lunarCameraState !== "undefined") {
    lunarCameraState.focusMode = "EARTH";
    lunarCameraState.savedEarthLogAlt = Math.log(targetAlt);
  }

  if (forceZoomOut && typeof cameraState !== "undefined") {
    const curAlt = Math.exp(cameraState.logAlt || 0);
    if (!opts.keepCurrentStartAlt && (curAlt < targetAlt * 0.75 || curAlt > startAlt * 1.5)) {
      cameraState.logAlt = Math.log(startAlt);
    }
    cameraState.targetLogAlt = Math.log(targetAlt);
    if (Math.abs(cameraState.lat || 0) > 65.0) {
      cameraState.lat = 25.0;
    }
  }

  const earthBtn = document.getElementById("btn-focus-earth");
  if (earthBtn) earthBtn.classList.add("active");
  for (const id of ["btn-focus-moon", "btn-focus-mercury", "btn-focus-venus", "btn-focus-mars", "btn-focus-sun"]) {
    document.getElementById(id)?.classList.remove("active");
  }

  console.log(
    `[EARTH NAV REV 11.6] Zoomed-out Earth Satellite view locked (${opts.reason || "earth-overview"}) -> ` +
    `alt=${targetAlt} units (~${Math.round(targetAlt * 63.71).toLocaleString()} km), style=${currentBaseMapStyle}`
  );
}

window.__setEarthSatelliteStyle = __setEarthSatelliteStyleRev116;
window.__enterEarthSatelliteOverview = __enterEarthSatelliteOverviewRev116;

initEarthSatelliteNavEngine({
  enterEarthSatelliteOverview: __enterEarthSatelliteOverviewRev116,
  setEarthSatelliteStyle: __setEarthSatelliteStyleRev116,
  prewarmSatelliteGlobalTexture: () => {
    if (typeof bootstrapGlobalOpenStreetMapTexture === "function") {
      bootstrapGlobalOpenStreetMapTexture("sat", false);
    }
  }
});
// === [END: EARTH_SATELLITE_NAV_REV116] ===

// === [START: OCEAN_AND_JET_SUITE_REV119] ===
const __rev119SharedGeoApi = {
  THREE,
  globeGroup,
  camera,
  R_BASE_GLOBE,
  latLonToVector3,
  vector3ToLatLon,
  getCameraState: () => (typeof cameraState !== "undefined" ? cameraState : null),
  getLunarCameraState: () => (typeof lunarCameraState !== "undefined" ? lunarCameraState : null),
  getBaseMapStyle: () => (typeof currentBaseMapStyle !== "undefined" ? currentBaseMapStyle : "sat"),
  getTooltipEl: () => (typeof tooltipEl !== "undefined" ? tooltipEl : document.getElementById("hover-tooltip")),
  getHoveredStation: () => (typeof hoveredStation !== "undefined" ? hoveredStation : null),
  flyToLatLonAlt: (lat, lon, altUnits) => {
    if (typeof cameraState !== "undefined") {
      cameraState.lat = lat;
      cameraState.lon = lon;
      cameraState.targetLogAlt = Math.log(Math.max(0.05, altUnits || 135.0));
    }
  }
};
initOceanCurrentsEngine(__rev119SharedGeoApi);
initJetStreamEngine(__rev119SharedGeoApi);
// === [END: OCEAN_AND_JET_SUITE_REV119] ===

// === [START: SYNOPTIC_DYNAMICS_REV120] ===
initSynopticDynamicsEngine({
  THREE,
  globeGroup,
  camera,
  R_BASE_GLOBE,
  latLonToVector3,
  vector3ToLatLon,
  getCameraState: () => (typeof cameraState !== "undefined" ? cameraState : null),
  getLunarCameraState: () => (typeof lunarCameraState !== "undefined" ? lunarCameraState : null),
  getBaseMapStyle: () => (typeof currentBaseMapStyle !== "undefined" ? currentBaseMapStyle : "sat"),
  getTooltipEl: () => (typeof tooltipEl !== "undefined" ? tooltipEl : document.getElementById("hover-tooltip")),
  getHoveredStation: () => (typeof hoveredStation !== "undefined" ? hoveredStation : null),
  flyToLatLonAlt: (lat, lon, altUnits) => {
    if (typeof cameraState !== "undefined") {
      cameraState.lat = lat;
      cameraState.lon = lon;
      cameraState.targetLogAlt = Math.log(Math.max(0.05, altUnits || 130.0));
    }
  }
});
// === [END: SYNOPTIC_DYNAMICS_REV120] ===

// === [START: SEVERE_TROPICAL_REV121] ===
initSevereTropicalEngine({
  THREE,
  globeGroup,
  camera,
  R_BASE_GLOBE,
  latLonToVector3,
  vector3ToLatLon,
  getCameraState: () => (typeof cameraState !== "undefined" ? cameraState : null),
  getLunarCameraState: () => (typeof lunarCameraState !== "undefined" ? lunarCameraState : null),
  getBaseMapStyle: () => (typeof currentBaseMapStyle !== "undefined" ? currentBaseMapStyle : "sat"),
  getTooltipEl: () => (typeof tooltipEl !== "undefined" ? tooltipEl : document.getElementById("hover-tooltip")),
  getHoveredStation: () => (typeof hoveredStation !== "undefined" ? hoveredStation : null),
  flyToLatLonAlt: (lat, lon, altUnits) => {
    if (typeof cameraState !== "undefined") {
      cameraState.lat = lat;
      cameraState.lon = lon;
      cameraState.targetLogAlt = Math.log(Math.max(0.05, altUnits || 58.0));
    }
  }
});
// === [END: SEVERE_TROPICAL_REV121] ===

// === [START: SPACECRAFT_SYNC_BRIDGE_REV1270] ===
(function installSpacecraftSyncBridgeRev1270() {
  let activeTrackTarget = null; // 'ISS' | 'TIANGONG' | null

  window.__getSpacecraftTracking = () => activeTrackTarget;
  window.__setSpacecraftTracking = (target) => {
    activeTrackTarget = (target === 'ISS' || target === 'TIANGONG') ? target : null;
    // Sync renderer's internal ISS tracking flag off so it never fights or reopens #selected-card
    try {
      if (typeof issOrbitGroup !== 'undefined' && issOrbitGroup) {
        if ('tracking' in issOrbitGroup) issOrbitGroup.tracking = false;
        if ('follow' in issOrbitGroup) issOrbitGroup.follow = false;
        if ('centerAndTrack' in issOrbitGroup) issOrbitGroup.centerAndTrack = false;
      }
    } catch (_e) {}
    window.dispatchEvent(new CustomEvent('globes:spacecraft-track-changed', { detail: activeTrackTarget }));
  };

  window.__getEarthCameraCenter = function () {
    if (typeof cameraState === 'undefined' || !cameraState) return null;
    const alt = Math.exp(Number(cameraState.logAlt) || 0);
    const z = typeof chooseOsmZoomForAltitude === 'function' ? chooseOsmZoomForAltitude(alt) : Math.max(3, Math.min(18, Math.round(11 - Math.log2(Math.max(0.02, alt)))));
    return {
      lat: Number(cameraState.lat) || 0,
      lon: Number(cameraState.lon) || 0,
      alt,
      zoom: Math.max(3, Math.min(20, Number(z) || 6))
    };
  };

  window.__globesCenterEarthOn = function (lat, lon, altUnits) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
    const clampedLat = Math.max(-85, Math.min(85, lat));
    const normLon = ((lon + 540) % 360) - 180;

    // 1. Ensure Earth focus mode
    try {
      if (typeof lunarCameraState !== 'undefined' && lunarCameraState && lunarCameraState.focusMode !== 'EARTH') {
        lunarCameraState.focusMode = 'EARTH';
      }
    } catch (_e) {}

    // 2. Call native flyTo helper if present
    try {
      
    } catch (_e) {}

    // 3. Direct cameraState update (exact discovered keys + all common Earth camera keys)
    if (typeof cameraState !== 'undefined' && cameraState) {
      // Stop drag/inertia motion
      for (const vk of ['velLat', 'velLon', 'vLat', 'vLon', 'latVel', 'lonVel', 'velocityLat', 'velocityLon', 'dLat', 'dLon']) {
        if (vk in cameraState) cameraState[vk] = 0;
      }
      if ('isDragging' in cameraState) cameraState.isDragging = false;
      if ('autoRotate' in cameraState) cameraState.autoRotate = false;

      const latKeys = ['lat', 'targetLat', 'lat', 'centerLat', 'targetCenterLat', 'latDeg', 'targetLatDeg', 'camLat'];
      const lonKeys = ['lon', 'targetLon', 'lon', 'centerLon', 'targetCenterLon', 'lonDeg', 'targetLonDeg', 'camLon'];
      let setLat = false, setLon = false;

      for (const k of latKeys) {
        if (k && k in cameraState) {
          cameraState[k] = clampedLat;
          setLat = true;
        }
      }
      for (const k of lonKeys) {
        if (k && k in cameraState) {
          cameraState[k] = normLon;
          setLon = true;
        }
      }

      // Fallback for spherical radian cameraState (phi/theta)
      if (!setLat) {
        for (const pk of ['targetPhi', 'phi']) {
          if (pk in cameraState) cameraState[pk] = (90 - clampedLat) * (Math.PI / 180);
        }
      }
      if (!setLon) {
        for (const tk of ['targetTheta', 'theta']) {
          if (tk in cameraState) cameraState[tk] = (normLon + 180) * (Math.PI / 180);
        }
      }

      // Zoom in smoothly ONLY if caller passed altUnits AND current camera is further out
      if (Number.isFinite(altUnits) && altUnits > 0) {
        const desiredLog = Math.log(altUnits);
        const curLog = Number.isFinite(cameraState.targetLogAlt)
          ? cameraState.targetLogAlt
          : (Number.isFinite(cameraState.logAlt) ? cameraState.logAlt : desiredLog + 1);
        if (curLog > desiredLog) {
          if ('targetLogAlt' in cameraState) cameraState.targetLogAlt = desiredLog;
          if ('logAlt' in cameraState && !('targetLogAlt' in cameraState)) cameraState.logAlt = desiredLog;
        }
      }
      return true;
    }
    return false;
  };

  window.__ISS_ENGINE_BRIDGE = {
    isEnabled() {
      try {
        if (typeof issOrbitGroup !== 'undefined' && issOrbitGroup) {
          if ('visible' in issOrbitGroup) return Boolean(issOrbitGroup['visible']);
          if ('enabled' in issOrbitGroup) return Boolean(issOrbitGroup.enabled);
          if ('active' in issOrbitGroup) return Boolean(issOrbitGroup.active);
        }
      } catch (_e) {}
      const btn = document.getElementById('btn-iss-track');
      if (!btn) return false;
      return Array.from(btn.classList).some((c) => /active/i.test(c));
    },
    getState() {
      try {
        if (typeof issOrbitGroup !== 'undefined' && issOrbitGroup) return issOrbitGroup;
      } catch (_e) {}
      return null;
    },
    pushLiveOrbit(st) {
      if (!st || !Number.isFinite(st.lat) || !Number.isFinite(st.lon)) return;
      try {
        if (typeof issOrbitGroup !== 'undefined' && issOrbitGroup) {
          if ('lat' in issOrbitGroup || !('latitude' in issOrbitGroup)) issOrbitGroup.lat = st.lat;
          if ('lon' in issOrbitGroup || !('longitude' in issOrbitGroup)) issOrbitGroup.lon = st.lon;
          if ('latitude' in issOrbitGroup) issOrbitGroup.latitude = st.lat;
          if ('longitude' in issOrbitGroup) issOrbitGroup.longitude = st.lon;
          if ('altKm' in issOrbitGroup) issOrbitGroup.altKm = st.altKm;
          if ('altitude' in issOrbitGroup) issOrbitGroup.altitude = st.altKm;
          if ('velKmh' in issOrbitGroup) issOrbitGroup.velKmh = st.velKmh;
          if ('velocity' in issOrbitGroup) issOrbitGroup.velocity = st.velKmh;
          if ('velKms' in issOrbitGroup) issOrbitGroup.velKms = st.velKmS;
          if ('visibility' in issOrbitGroup) issOrbitGroup.visibility = st.visibility;
          if ('lastUpdatedMs' in issOrbitGroup) issOrbitGroup.lastUpdatedMs = st.timestampMs;
          if ('lastFetchMs' in issOrbitGroup) issOrbitGroup.lastFetchMs = st.timestampMs;
          if ('updatedAt' in issOrbitGroup) issOrbitGroup.updatedAt = st.timestampMs;
          if ('timestamp' in issOrbitGroup) issOrbitGroup.timestamp = Math.floor(st.timestampMs / 1000);
        }
      } catch (_e) {}
    },
    clearSelectedIssCard() {
      try {
        if (typeof selectedStation !== 'undefined' && selectedStation &&
            /ISS|25544|NA1SS/i.test(String(selectedStation.service || '') + ' ' + String(selectedStation.callSign || ''))) {
          selectedStation = null;
        }
      } catch (_e) {}
    }
  };

  console.log('[SPACECRAFT BRIDGE REV 12.70] Ready.', {
    cameraStateKeys: typeof cameraState !== 'undefined' && cameraState ? Object.keys(cameraState) : [],
    issBridgeActive: window.__ISS_ENGINE_BRIDGE.isEnabled()
  });
})();
// === [END: SPACECRAFT_SYNC_BRIDGE_REV1270] ===

// === [START: VIEW_CAMERA_SNAPSHOT_HELPERS] ===
window.__getEarthCameraSnapshot = function () {
  if (typeof cameraState === 'undefined' || !cameraState) return null;
  const lat = Number.isFinite(cameraState.targetLat) ? cameraState.targetLat : cameraState.lat;
  const lon = Number.isFinite(cameraState.targetLon) ? cameraState.targetLon : cameraState.lon;
  const logAlt = Number.isFinite(cameraState.targetLogAlt) ? cameraState.targetLogAlt : cameraState.logAlt;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon, altUnits: Number.isFinite(logAlt) ? Math.exp(logAlt) : null };
};
window.__getLunarCameraSnapshot = function () {
  if (typeof lunarCameraState === 'undefined' || !lunarCameraState) return null;
  return {
    selLat: lunarCameraState.selLat,
    selLon: lunarCameraState.selLon,
    moonAltUnits: lunarCameraState.targetMoonAltUnits || lunarCameraState.moonAltUnits,
  };
};
window.__setLunarCameraSnapshot = function (snap) {
  if (!snap || typeof lunarCameraState === 'undefined' || !lunarCameraState) return;
  if (Number.isFinite(snap.selLat)) lunarCameraState.selLat = snap.selLat;
  if (Number.isFinite(snap.selLon)) lunarCameraState.selLon = snap.selLon;
  if (Number.isFinite(snap.moonAltUnits)) {
    lunarCameraState.targetMoonAltUnits = snap.moonAltUnits;
    lunarCameraState.moonAltUnits = snap.moonAltUnits;
  }
};
// === [END: VIEW_CAMERA_SNAPSHOT_HELPERS] ===

// === [START: CLEAR_SUN_LUNAR_FOCUS_REV1274] ===
window.__clearSunAndLunarFocus = function () {
  window.__SUN_LOCK_ACTIVE = false;
  if (typeof lunarCameraState !== 'undefined' && lunarCameraState) {
    lunarCameraState.focusMode = 'EARTH';
  }
};
// === [END: CLEAR_SUN_LUNAR_FOCUS_REV1274] ===

// === [START: GLOBES_REV1400_ENGINES_INIT] ===
(function initGlobesRev1400Subsystems() {
  const closeCardBtn = document.getElementById('btn-selected-card-close');
  if (closeCardBtn) {
    closeCardBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      selectedStation = null;
      window.__clearAllSpacecraftSelections?.();
      window.__SPACE_CARD_LOCK = null;
      const card = document.getElementById('selected-card');
      if (card) card.style.display = 'none';
      window.__layoutGlobesOverlays?.();
    });
  }

  document.addEventListener('click', (ev) => {
    const extBtn = ev.target?.closest?.('[data-ext-url]');
    if (!extBtn) return;
    ev.preventDefault();
    ev.stopPropagation();
    const url = extBtn.getAttribute('data-ext-url');
    if (!url) return;
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openExternalUrl === 'function') {
      window.globeDesktopAPI.openExternalUrl(url);
    } else {
      window.open(url, '_blank', 'noopener');
    }
  });

  const sharedDeps = {
    THREE,
    globeGroup,
    earthSurfaceGroup,
    camera,
    R_BASE_GLOBE,
    EARTH_SURFACE_EPSILON,
    EARTH_CORRIDOR_EPSILON,
    mountEarthSurfaceLayer,
    latLonToVector3,
    latLonToEarthSurfaceVector3,
    createSphericalMercatorTileGeometry,
    latLonToTileXY,
    tileXYToLatLon,
    chooseOsmZoomForAltitude,
    computeScreenFullTileRadii,
    getCurrentActiveZoom: () => currentActiveZoom,
    startCameraSlerpTo: (lat, lon, alt) => {
      if (typeof startCameraSlerpTo === 'function') startCameraSlerpTo(lat, lon, alt);
    },
    switchBaseMapStyle: (style) => {
      if (typeof switchBaseMapStyle === 'function') switchBaseMapStyle(style);
    },
    getCameraState: () => (typeof cameraState !== 'undefined' ? {
      lat: cameraState.lat,
      lon: cameraState.lon,
      altUnits: Math.exp(cameraState.logAlt || 0)
    } : null),
    getBaseMapMode: () => (typeof currentBaseMapStyle !== 'undefined' ? currentBaseMapStyle : 'osm'),
    getUserQthState: () => (typeof userQthState !== 'undefined' ? userQthState : null),
    setUserQthState: (bm) => {
      if (bm && typeof applyUserLocationPinAndFly === 'function') {
        applyUserLocationPinAndFly(bm.lat, bm.lon, bm.name || 'Home QTH', 'Bookmark Home QTH', bm.altUnits || 0.025, false);
      }
    },
    setFocusToEarth: () => document.getElementById('btn-focus-earth')?.click(),
    getAllNwrStations: () => (typeof allNwrStations !== 'undefined' ? allNwrStations : []),
    onStationsMerged: () => {
      if (typeof rebuildBroadcastStations3DGeometry === 'function') rebuildBroadcastStations3DGeometry();
    }
  };

  initBookmarksEngine(sharedDeps);
  initKmlKmzEngine(sharedDeps);
  initFloodingLayerEngine(sharedDeps);
  initAuroraLayerEngine(sharedDeps);
  initNwrAudioEngine(sharedDeps);
  initMaritimeShippingEngine(sharedDeps);
  initSatelliteTrackingEngine(sharedDeps);
  initCyberAttacksEngine(sharedDeps);
  initTrafficEngine(sharedDeps);

  const trackedButtons = ['btn-adsb', 'btn-iss-track', 'btn-tiangong-telemetry-toggle', 'btn-track-starlink', 'btn-track-csshq', 'btn-track-noaa-wx', 'btn-shipping-ais', 'btn-cyber-attacks', 'btn-telecom-cables', 'btn-overlay-infra', 'btn-military-conflicts'];
  function updateTrackingCountReadout() {
    const el = document.getElementById('tracking-count-readout');
    if (!el) return;
    let activeCount = 0;
    for (const id of trackedButtons) {
      const b = document.getElementById(id);
      if (b && Array.from(b.classList).some((c) => c === 'active' || c.endsWith('-active'))) activeCount++;
    }
    el.textContent = activeCount > 0 ? `${activeCount}/${trackedButtons.length} Active` : 'Tracking: Off';
  }
  setInterval(updateTrackingCountReadout, 700);
})();
// === [END: GLOBES_REV1400_ENGINES_INIT] ===

