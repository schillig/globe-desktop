# Globes (`globe-desktop`) — System Architecture & Technical Guide

**Globes** is a local-first 3D Earth, Lunar, Planetary, and True 1:1 250 AU Heliocentric Solar System desktop application built on **Electron** and **Three.js**, integrating live global meteorology, stratospheric Polar Vortex 16-day trajectory forecasting, oceanographic currents/ENSO, NASA SDO solar physics, spacecraft telemetry, and 0–30 MHz / VHF / UHF / FCC ULS radio-frequency mapping without requiring paid API keys.

---

## 1. Process Model & Data Pipeline

Globes runs as a multi-process Electron desktop application with strict context isolation (`contextIsolation: true`, `nodeIntegration: false`) between the Chromium WebGL renderer and the Node.js I/O layer.

```mermaid
flowchart TD
  subgraph Renderer["Renderer Process (Chromium WebGL2 + ES Modules)"]
    UI["Global Nav Bar + Modular UI Shell v2\n(global_nav_menu_engine.js, ui_shell_engine.js)"]
    VSM["Context & View-State Lifecycle\n(context_ui_engine.js, view_state_manager_engine.js)"]
    CORE["Three.js 3D Scene & Slippy Tile Engine\n(renderer.js + solar/* + *_engine.js)"]
    CANVAS2D["Unified 2D Overlay HUD (#am-labels-canvas)\n(cluster_engine.js, polar_vortex_engine.js,\npolar_vortex_track_engine.js)"]
    OMCACHE["3-Hour Open-Meteo Cache & Quota Guard\n(openmeteo_cache_engine.js)"]
  end

  subgraph Preload["Context-Isolated Preload Bridge (preload.js)"]
    LEDGER["window.globeDesktopAPI + __trackedInvoke\nFingerprint & Upstream UTC Data Ledger"]
  end

  subgraph Main["Electron Main Process (main.js)"]
    POOLS["Keep-Alive HTTP/HTTPS Connection Pools\nDisk Caches (./cache/*)"]
    ULS["Local 1x1-Deg FCC ULS Spatial Index\n(uls_bulk_indexer.js)"]
    DAEMON["Context-Aware Realtime Asset Daemon\n(scripts/fetch_*.py)"]
  end

  UI --> VSM --> CORE
  CORE --> CANVAS2D
  CORE --> OMCACHE
  CORE <--> LEDGER <--> POOLS
  POOLS <--> ULS
  POOLS <--> DAEMON
  DAEMON -->|"Binary Grids (.bin + manifest.json)"| CORE
```

### Key Runtime Layers
1. **Electron Main Process (`main.js`)**:
   - Maintains persistent local disk caches under `./cache/` (`osm_tiles`, `weather_radar`, `osm_overpass`, `osm_retail`, `osm_nominatim`, `fcc_uls`, `ham_nwr`, `us_census`, `fcc_am_stations.json`, `fcc_fm_stations.json`, `eibi_global_0_30_stations.json`).
   - Uses pooled `http.Agent` / `https.Agent` sockets with bounded timeouts and automatic gzip/deflate decompression.
   - Runs `initRealtimeAssetRefreshDaemon()`, which listens to `globes:view-context-changed` and spawns Python background workers (`scripts/fetch_*.py`) only when Earth meteorological/oceanographic grids need refreshing, broadcasting `realtime:assetUpdated` events for zero-stall hot-reloading.
2. **Preload IPC Data Ledger (`preload.js`)**:
   - Exposes `window.globeDesktopAPI` via `contextBridge.exposeInMainWorld`.
   - Wraps every `ipcRenderer.invoke` call in `__trackedInvoke(channel, ...args)`, hashing payloads (`__fingerprintPayload`), extracting authoritative upstream observation timestamps (`__extractUpstreamMs`), and emitting start/end events consumed by `active_data_ledger_engine.js` and `button_sync_indicator_engine.js`.
3. **WebGL + 2D HUD Renderer (`renderer.js` & Modular Engines)**:
   - Renders 3D geometry onto `#canvas-container` (`THREE.WebGLRenderer` with `logarithmicDepthBuffer: true`) and projects all crisp 2D vector overlays, callsign clusters, station plots, and the Polar Vortex 16-day forecast trajectory onto the full-viewport `#am-labels-canvas` (`z-index: 15`, `pointer-events: none`).

---

## 2. 3D Coordinate Frames, Scale Invariants & Depth Precision

### 2.1 Geocentric Earth & Cislunar Frame
- **Base Radius**: `R_BASE_GLOBE = 100.0` Three.js scene units represents Earth's equatorial radius (`6,378.137 km`, i.e., `1 scene unit ≈ 63.781 km`).
- **Spherical Shell Layering** (above `R_BASE_GLOBE = 100.0` to prevent chord-sag Z-fighting against `Z:3–Z:19` slippy tiles):
  - Slippy Base Map (`R = 100.0`) & Radar/Infra Quadtree Tiles (`R = 100.003`), with adaptive mid-zoom (`Z:4–Z:5`) tile subdivision bias so continental/regional views remain sharp.
  - Global Radar & KC2G 3D MUF Contours (`256×192`): `R + 0.018 .. 0.028`
  - Ocean SST, Ocean Currents Sheen (`320×224`, max chord sagitta `~0.0073`) & 13,500 Streamlines (`ocean_currents_engine.js`): altitude-adaptive `R + 0.036` (`sstMesh`), `R + 0.044` (`fieldMesh`), and `R + 0.056` (`lineMesh`)
  - 4K NASA GIBS VIIRS Cloud Deck (`cloud_layer_engine.js`, `256×192`): altitude-adaptive `R + 0.024 .. 0.18` with `depthWrite: false`
  - MSLP Isobars & 3h Pressure Tendency: `R + 0.06 .. 0.09`
  - 850 hPa Low-Level Jet & Thermal Advection: `R + 0.16 .. 0.20`
  - Atmospheric Rivers (IVT / PWAT): `R + 0.25 .. 0.27`
  - 500 hPa Geopotential Contours & Vorticity: `R + 0.35 .. 0.37`
  - Stratospheric Polar Vortex 3D Streamlines (`polar_vortex_engine.js`): `R + 0.68` (`50 hPa`) and `R + 0.85` (`10 hPa`)
  - 3D Extruded OSM Buildings (`osm_buildings_3d_engine.js`): Local-origin-shifted `BufferGeometry` active at camera altitudes `<= 3.5 km` (`Z:15+`).

### 2.2 Floating-Origin 1:1 Heliocentric Solar System (`solar/*`)
- Covering `0.04 AU` (Parker Solar Probe perihelion) out to `260 AU` (Voyager 1 / Heliopause / Sedna) spans more than nine orders of magnitude relative to planetary radii and spacecraft buses.
- `solar/ephemeris.js` computes all heliocentric positions in **IEEE-754 `Float64` double precision** (kilometers / AU) using an 18-iteration damped Newton-Raphson solver for Kepler's Equation (`M = E - e sin E`).
- `solar/space_scene.js` and `solar/space_navigator.js` translate the scene each frame into **camera-relative floating-origin coordinates** before uploading transforms to Three.js `Float32` matrices, eliminating vertex jitter even when orbiting a meter-scale spacecraft millions of kilometers from the Sun.
- `solid_occlusion_enforcer_engine.js` guarantees `depthTest = true` and `depthWrite = true` on all opaque planetary/lunar/spacecraft meshes while preserving additive/translucent shaders (coronas, rings, clouds, heliosphere).

---

## 3. Navigation, Modular UI Shell & View-State Lifecycle

```mermaid
flowchart LR
  GNB["#global-nav-bar\n(global_nav_menu_engine.js)"] -->|"Clicks / Breadcrumbs"| CTX["body[data-ui-context]\n(context_ui_engine.js)"]
  CTX -->|"MutationObserver"| UIS["Modular UI Shell v2\n(ui_shell_engine.js)"]
  CTX -->|"MutationObserver"| VSM["ViewStateManager\n(view_state_manager_engine.js)"]
  REG["Central Registry\n(globes_registry.js)"] --> UIS
  BACKING["Hidden Backing DOM\n(.hud-panel & #space-nav-bar)"] <-->|"makeBridgedButton &\nDOM Portals"| UIS
```

1. **Global Hierarchical Navigation Bar (`global_nav_menu_engine.js`)**:
   - Renders `#global-nav-bar` across the top edge (`250 AU ▸ Sun ▸ Planet ▸ Moon / Spacecraft`) with hover dropdowns grouped by object class (`PLANETS`, `DWARF PLANETS`, `HELIOCENTRIC SPACECRAFT`, `DEPARTING SPACECRAFT`).
   - Publishes its live pixel height to `--gnb-offset` via `ResizeObserver` so lower toolbars never overlap.
2. **Modular UI Shell v2 (`ui_shell_engine.js`) & Backing DOM Invariant**:
   - Renders `#ui-shell-topbar` (context controls, time simulation strip, registry search, Save/Reset/Center, Labels toggle, FPS pill), `#ui-shell-rail` (category icon rail), and `#ui-shell-drawer`.
   - **Backing DOM Bridge Design**: The canonical `.hud-panel` and `#space-nav-bar` (`#space-breadcrumbs` and `#btn-*` buttons) in `index.html` remain mounted in the DOM (hidden via `body.ui-shell-v2-active` CSS). `ui_shell_engine.js` dispatches actions through those canonical `#btn-*` listeners (`makeBridgedButton`) and reversibly portals live interactive widgets (`.search-wrapper`, `.location-bar-wrap`, `.slider-row`, `.scanner-box`) into `#ui-shell-drawer` when opened.
3. **View-State & Stream Lifecycle Manager (`view_state_manager_engine.js`)**:
   - Whenever `document.body.dataset.uiContext` changes (e.g., `EARTH` → `MARS` or `OVERVIEW_250AU`), `suspendView()` snapshots all active toggles/sliders, disconnects background WebSockets (`__ISS_LS_CLIENT`, Blitzortung), and hides Earth-only floating cards (explicitly excluding `<canvas>` nodes so `#am-labels-canvas` stays active across all views).
   - Returning to a previously visited view (`resumeView()`) or loading a user-saved startup configuration (`💾 Save`) restores exact layer and camera states.

---

## 4. Stratospheric Polar Vortex & 16-Day Center Tracking Forecast

The Polar Vortex subsystem (`#btn-wx-vortex`) consists of two tightly coupled engines sharing the `#am-labels-canvas` 2D projection pipeline and the centralized Open-Meteo cache.

```mermaid
sequenceDiagram
  participant User as User (#btn-wx-vortex)
  participant PV as polar_vortex_engine.js
  participant PVT as polar_vortex_track_engine.js
  participant Cache as openmeteo_cache_engine.js
  participant Canvas as #am-labels-canvas (labelsCtx)

  User->>PV: Click "❄️ Polar Vortex"
  PV->>Cache: Fetch 168-pt Polar Grid (10 hPa & 50 hPa, N & S)
  PV->>PVT: Notify vortex enabled -> auto-enable Path ON & show #polar-vortex-hud
  PVT->>Cache: Staggered 24-pt 16-day forecast fetch (Arctic, then +350ms Antarctic)
  Cache-->>PV: Geopotential Height (Z) + Wind (u, v) + Temp (T)
  Cache-->>PVT: 384-hour (16-day) 10 hPa & 50 hPa GPH/Wind/Temp time series
  loop Every Animation Frame in Earth View
    PV->>PV: Draw 3D wind streamlines (R+0.85 / R+0.68)
    PV->>Canvas: Project 2D isoheight contours + core cold-pool markers (st.coreBoxes)
    PV->>PVT: window.__drawPolarVortexForecastTrack(labelsCtx, proj, ..., st.coreBoxes)
    PVT->>Canvas: SLERP 16-day trajectory + D0..D15 badges + active forecast reticle
    PV->>Canvas: Draw top-center Arctic/Antarctic diagnostic status pills
  end
```

### 4.1 Real-Time Stratospheric Structure & SSW Diagnostics (`polar_vortex_engine.js`)
- **Sampling Grid & Multi-Model Levels**: Queries a 168-point polar cap (`7 latitudes: 50°..85°` × `24 longitudes: -180°..+165°`) in both hemispheres across three selectable NWP stratospheric levels: **`GFS 10 hPa` (~31 km, 16-day range)**, **`GFS 30 hPa` (~24 km, 16-day range)**, and **`ECMWF 50 hPa` (~20 km, 15-day range)**.
- **WMO Sudden Stratospheric Warming (SSW) & Wave-1/Wave-2 Harmonics**:
  - Computes the zonal-mean zonal wind $\bar{u}$ at $60°\text{–}65°$ latitude:
    - $\bar{u}_{65} < 0\text{ m/s}$ (easterly reversal at $10\text{ hPa}$): **Major SSW Reversal** (`#ef4444`)
    - $0 \le \bar{u}_{65} < 15\text{ m/s}$: **Weakened / Displaced Vortex** (`#f59e0b`)
    - $15 \le \bar{u}_{65} < 32\text{ m/s}$: **Normal Polar Vortex** (`#38bdf8`)
    - $\bar{u}_{65} \ge 32\text{ m/s}$: **Strong / Compact Vortex** (`#a855f7`)
  - Performs discrete azimuthal Fourier harmonic analysis around the $65°$ ring to extract **Wave-1 amplitude & phase** (off-pole vortex displacement toward Eurasia or North America) and **Wave-2 amplitude & phase** (elongated/split two-lobe vortex events).

### 4.2 16-Day Vortex Center Forecast Algorithm (`polar_vortex_track_engine.js`)
- **Multi-Ring 16-Day Ensemble-Blend Sampling**:
  - Samples a 24-node polar grid per hemisphere (`3 latitude rings: 55°, 68°, 80°` × `8 longitudes every 45°`) over `forecast_days=16` (`384` hourly steps, aggregated into `16` daily 24-hour windows `D0 .. +15d`) at both `10 hPa` and `50 hPa`.
  - Requests are routed through `openmeteo_cache_engine.js` (3-hour RAM + `localStorage` cache, max 2 concurrent live HTTP requests, automatic retry on transient 429 concurrency responses, and a 350 ms inter-hemisphere stagger). If offline, a physically parameterized planetary-wave Rossby drift fallback ensures uninterrupted trajectory visualization.
- **Singularity-Free 3D Spherical Centroid Solver (`computeDailyTrack`)**:
  - Averaging raw latitudes and longitudes near $90°\text{ N/S}$ fails across the $\pm 180°$ antimeridian and the pole. Instead, for each forecast day $d \in [0, 15]$:
    1. Daily mean geopotential height $\bar{Z}_i$ (in decameters, $\text{dam} = \text{m}/10$) is computed at each of the 24 polar grid nodes.
    2. Only cyclonic core depression nodes below the 45th-percentile height threshold ($Z_{\text{cut}}$) contribute, weighted by inverse geopotential depth and spherical area:
       $$w_i = \left(Z_{\text{cut}} - \bar{Z}_i + 0.04\right)^{2.2} \cos(\phi_i)$$
    3. Weighted 3D Cartesian unit vectors on the sphere are summed and re-projected back to $(\phi_c, \lambda_c)$:
       $$\mathbf{C}_d = \sum_{i} w_i \begin{bmatrix} \cos\phi_i \cos\lambda_i \\ \sin\phi_i \\ \cos\phi_i \sin\lambda_i \end{bmatrix}, \quad \phi_c = \arcsin\!\left(\frac{C_y}{\|\mathbf{C}_d\|}\right), \quad \lambda_c = \operatorname{atan2}(C_z, C_x)$$
    4. Total great-circle excursion distance from `D0` (km) and daily translation speed (`km/day`) are computed via the Haversine central angle.

### 4.3 Unified `#am-labels-canvas` Rendering & Interactive Forecast HUD
- **Why Unified Canvas Rendering Matters**: Instead of creating a separate overlay `<canvas>` (which can be desynchronized or hidden by view-switching wildcard rules), `polar_vortex_engine.js` invokes `window.__drawPolarVortexForecastTrack(labelsCtx, proj, w, h, hMin, nowMs, st.coreBoxes)` directly inside its own per-frame `render()` pass on `#am-labels-canvas` using the exact same `proj(lat, lon)` camera matrix and horizon-culling test as the isoheight contours.
- **Visual Trajectory Encoding**:
  - **Spherical Linear Interpolation (SLERP)**: Adjacent daily centroids are subdivided into 8 great-circle sub-segments so the trajectory curves naturally over the 3D polar cap.
  - **3-Pass High-Contrast Stroke**: Dark outer halo (`rgba(4, 8, 20, 0.90)`), solid directional color ramp (`#38bdf8` cyan at `D0` → `#fbbf24` gold at `+5d` → `#f97316` orange at `+10d` → `#f472b6` magenta at `+15d`), plus an animated marching-dash flow overlay and directional arrowheads.
  - **Collision-Free Day Badges**: `st.coreBoxes` from the live `❄️ ARCTIC` / `❄️ ANTARCTIC` core plaques seed the forecast label collision array so `D0`, `+1d`, `+3d`, `+5d`, `+7d`, `+10d`, `+13d`, and `+15d` pills automatically offset into clean positions.
- **Interactive `#polar-vortex-hud` Controls**:
  - **Hemisphere & Pressure Level**: Switch `Arctic (NH)` / `Antarctic (SH)` and `10 hPa (30 km)` / `50 hPa (20 km)`.
  - **16-Day Scrubber & Playback**: Drag the `D0 .. +15d` slider, click quick-jump chips (`Now`, `+3d`, `+5d`, `+7d`, `+10d`, `+15d`), click any day dot directly on the 3D globe, or press `▶ Play` to animate the pulsing forecast target reticle and live telemetry grid (`Forecast Center`, `Core Min Height`, `Zonal u(60°)`, `Core Temp`, `Excursion / Drift`).

---

## 5. Adaptive Performance & GPU/VRAM Governors

1. **Adaptive Earth FPS Governor (`earth_fps_governor_engine.js`)**:
   - Tracks exponential moving-average FPS (`emaFps`) and active heavy layers, stepping across 4 tiers (`NORMAL`, `MODERATE`, `HEAVY`, `ECO`).
   - Scales GPU `LineSegments` / `Points` vertex counts via `BufferGeometry.setDrawRange()`, throttles `#am-labels-canvas` redraw stride on idle frames without clearing the cached 2D bitmap, and caps `renderer.setPixelRatio()`. Click `#fps-counter` / `#uis-fps-pill` anytime to toggle.
2. **GPU & VRAM Governor (`gpu_vram_governor_engine.js`)**:
   - Automatically evicts `>= 2048px` off-context planetary or Earth textures from GPU memory on view transitions (`tex.dispose()`), restoring them asynchronously from `evictedMeta` when re-entering that context.

---

## 6. Complete Codebase Module Reference

### Core Process & Entry Files
| File | Role |
| :--- | :--- |
| `main.js` | Electron Main Process: HTTP/HTTPS pools, local `./cache/*` tile/RF/weather persistence, IPC handlers, and Realtime Python Asset Daemon. |
| `preload.js` | Context-isolated `window.globeDesktopAPI` IPC bridge with payload fingerprinting and upstream timestamp tracking (`__ipcDataLedger`). |
| `index.html` | Application HTML shell, `#canvas-container`, `#am-labels-canvas`, CSS layout rules, and backing `.hud-panel` / `#space-nav-bar` controls. |
| `renderer.js` | Primary Three.js WebGL renderer, Z:3–Z:19 slippy-tile quadtree, radar/front/METAR layers, RF/ULS/scanner logic, and engine bootstrapper. |
| `run.sh` / `run.bat` | Linux and Windows desktop launcher scripts with Chromium SingletonLock cleanup. |

### UI, Navigation, Registry & Performance Governors
| File | Role |
| :--- | :--- |
| `global_nav_menu_engine.js` | Top-most hierarchical celestial breadcrumb & hover-dropdown navigation bar (`#global-nav-bar`). |
| `globes_registry.js` | Centralized passive registry of celestial bodies, spacecraft, sections, and toggleable data layers (`window.__GLOBES_REGISTRY`). |
| `ui_shell_engine.js` | Modular UI Shell v2 (`#ui-shell-topbar`, `#ui-shell-rail`, `#ui-shell-drawer`) with reversible DOM portals. |
| `context_ui_engine.js` | Synchronizes `document.body.dataset.uiContext` across Space Navigator, Lunar, and Earth states; provides 3D object picking & `Esc` to 250 AU. |
| `view_state_manager_engine.js` | Suspends/resumes live streams & WebSockets on view switches; provides `Save View` (`localStorage`) and `Global Reset`. |
| `earth_ui_layout_engine.js` | Prevents bottom-right weather pill overlaps, caps `#active-data-ledger`, and computes `__EARTH_TOP_BANNER_OFFSET_Y`. |
| `active_data_ledger_engine.js` | Collapsible per-view telemetry ledger showing every active dataset and its upstream UTC last-changed timestamp. |
| `button_sync_indicator_engine.js` | Renders non-intrusive `"⟳ Syncing..."` badges on buttons during active `fetch`, IPC, texture, or Python daemon jobs. |
| `labels_toggle_engine.js` | Global `Labels On/Off` toggle (`L` hotkey) with Canvas2D text interception and cursor hover-reveal. |
| `labels_consistency_engine.js` | Enforces `data-global-labels` state consistency and suppresses hover tooltips when Labels are Off. |
| `universal_object_focus_engine.js` | Searchable cross-view target-lock spherical orbit camera (`G` hotkey) for any planet, moon, or spacecraft. |
| `earth_fps_governor_engine.js` | 4-tier adaptive FPS governor scaling GPU streamline `drawRange`, 2D canvas stride, and WebGL pixel ratio. |
| `gpu_vram_governor_engine.js` | Context-aware visibility culling and 4K/8K WebGL texture VRAM eviction/restoration. |
| `solid_occlusion_enforcer_engine.js` | Enforces `depthTest`/`depthWrite` on solid 3D bodies while preserving translucent atmospheres, rings, and clouds. |

### Earth Meteorology, Oceanography, Buildings & Radio Modules
| File | Role |
| :--- | :--- |
| `openmeteo_cache_engine.js` | 3-hour RAM + `localStorage` Open-Meteo cache, 2-request concurrency queue, and HTTP 429 backoff guard. |
| `polar_vortex_engine.js` | Real-time Arctic & Antarctic Stratospheric Polar Vortex (`10/50 hPa`), SSW Wave-1/Wave-2 harmonics, 3D streamlines & 2D isoheights. |
| `polar_vortex_track_engine.js` | 16-day Stratospheric Polar Vortex centroid forecast solver, `#am-labels-canvas` SLERP path renderer & interactive `#polar-vortex-hud`. |
| `cloud_layer_engine.js` | 4K NASA GIBS VIIRS Daylight TrueColor + 11.45 µm Thermal IR global cloud deck shader (`R * 1.0052`). |
| `jet_stream_engine.js` | FL340/FL300 global jet streams: dynamic-programming core axes + 10,000 neon GPU streamlines. |
| `ocean_currents_engine.js` | 13,500 GPU ocean-current streamlines, global Sea Surface Temperature (SST), and NOAA CPC Niño 3.4 / ENSO 3D overlay. |
| `synoptic_dynamics_engine.js` | 500 hPa geopotential contours/PVA, MSLP 4 hPa isobars/3h tendency, 850 hPa LLJ/advection, and AR1–AR5 IVT moisture plumes. |
| `severe_tropical_engine.js` | NOAA MRMS 1 km radar products, GOES GLM + Blitzortung lightning, CAPE/SRH/STP, SPC outlooks/LSRs, and NHC tropical cyclones. |
| `osm_buildings_3d_engine.js` | Extrudes Overpass OSM building footprints into local-origin-shifted 3D meshes at street zoom (`Z:15+`). |
| `cluster_engine.js` | 32-slot outward-spiral collision-free 2D callsign/frequency clusterer & US Census TIGERweb plaque renderer. |
| `uls_bulk_indexer.js` | Streaming 5-pass FCC ULS pipe-delimited parser & local 1°×1° spatial index query engine. |
| `build_uls_db.js` | CLI utility (`node build_uls_db.js`) to download & build the local FCC ULS transmitter spatial index. |
| `earth_satellite_nav_engine.js` | Smooth full-disc orbital satellite framing when entering Earth from Space views. |
| `iss_telemetry_engine.js` | Live NASA ISS (`wss://push.lightstreamer.com`) environmental, power, and GNC attitude telemetry. |
| `tiangong_telemetry_engine.js` | Live CelesTrak GP + J2-perturbed 3D orbit & telemetry dock for Chinese Space Station Tiangong (`NORAD 48274`). |

### Solar System, Planetary Hi-Res Shaders & Spacecraft Engines
| File | Role |
| :--- | :--- |
| `solar/catalog.js` | J2000 orbital elements, physical constants, interstellar probe vectors, and landmarks (Sun to 260 AU). |
| `solar/ephemeris.js` | `Float64` Newton-Raphson Keplerian ephemeris & ecliptic coordinate solver. |
| `solar/space_scene.js` | Floating-origin 3D Solar System meshes, orbital polylines, Asteroid/Kuiper belts, and probe trajectories. |
| `solar/space_navigator.js` | 250 AU space camera controller, Solar System Explorer, and `2026 -> 2036` simulation time scrubber. |
| `celestial_sky_engine.js` | Hipparcos J2000 bright star catalog with Planckian B-V star colors & galactic Milky Way dome. |
| `heliosphere_comet_engine.js` | 3D Parker-Rankine comet-tail heliopause, termination shock, bow wave & interstellar inflow streamlines. |
| `enhanced_scale_fix_engine.js` | Clamps magnified planetary radii at 100–600+ AU in `Scale: Enhanced` mode. |
| `solar_engine.js` | True-scale 3D Sun photosphere & live NASA SDO HMI sunspot unwrapping/umbra detector. |
| `sdo_fullscreen_engine.js` | Full-screen lightbox controller for the Live NASA SDO solar observatory card. |
| `sun_spacecraft_engine.js` | 3D Parker Solar Probe, Solar Orbiter, STEREO-A, JWST, Roman, Euclid & SOHO fleet. |
| `lunar_engine.js` | True-scale 3D Moon, optical libration solver & NASA Moon Trek LRO WAC WMTS tile pyramid (`z=0..7`). |
| `lunar_spacecraft_models.js` | Authentic 3D/2D geometries & specs for LRO, Chandrayaan-2, Danuri, Queqiao-2, CAPSTONE, ARTEMIS & Tiandu. |
| `mercury_engine.js` | 3D Mercury 3:2 spin-orbit ephemeris & MESSENGER MDIS Lommel-Seeliger micro-crater shader. |
| `mercury_spacecraft_engine.js` | Phase-accurate 3D BepiColombo stacked capture & MPO/Mio post-separation Mercury orbits. |
| `bepicolombo_view_engine.js` | Dedicated BepiColombo close-up PBR 3D inspection mode with wrinkled MLI bump maps. |
| `venus_engine.js` | 3D Venus retrograde ephemeris & 8K Magellan SAR / sulfuric cloud-deck atmosphere shader. |
| `venus_spacecraft_engine.js` | 3D Solar Orbiter GAM-5 hyperbolic flyby, Akatsuki, Shukrayaan & EnVision trajectories. |
| `mars_engine.js` | True-scale 3D Mars ephemeris, 8K/MOLA/THEMIS map switcher & rover landing sites. |
| `mars_spacecraft_engine.js` | 3D MRO, MAVEN, Mars Express, ExoMars TGO, Hope & Mars Odyssey orbiters. |
| `mars_weather_engine.js` | Live Curiosity REMS (Gale Crater) Sol, High/Low temp, pressure & `Ls` HUD card. |
| `ceres_hires_engine.js` | 4K NASA Dawn Framing Camera surface/mineral/topography shader for `1 Ceres`. |
| `jupiter_hires_engine.js` | 8K/Cassini/Juno-IR oblate Jupiter shader, Galileo/Voyager Galilean maps & all 115 Jovian moons. |
| `saturn_hires_engine.js` | 8K Cassini oblate Saturn + polar hexagon, shadowed C–F rings, 8 Cassini-imaged moons & all 293 moons (`saturn_moons.json`). |
| `uranus_hires_engine.js` | 2K Uranus 3-mode (Hubble/Voyager/JWST) shader & Voyager-2 major moon maps. |
| `uranus_moons_orbits_engine.js` | All 29 confirmed Uranian moons in 3D Keplerian orbits (`97.77°` axial tilt). |
| `neptune_hires_engine.js` | 2K Neptune 3-mode (Hubble/Voyager/JWST) shader & Triton/Proteus/Nereid relief maps. |
| `neptune_moons_orbits_engine.js` | All 16 confirmed Neptunian moons (prograde inner, retrograde Triton & irregulars). |
| `gonggong_hires_engine.js` | 2K JWST-spectroscopic tholin/ice surface for `225088 Gonggong` + moon `Xiangliu` 3D orbit. |
| `sedna_hires_engine.js` | 2K spectroscopic crimson tholin & volatile frost relief map for `90377 Sedna`. |

### Background Python Fetcher Daemons (`scripts/`)
| File | Binary Output | Purpose |
| :--- | :--- | :--- |
| `scripts/fetch_jet_streams.py` | `assets/weather/jet_streams_grid.bin` | Global 1.0° 250/300 hPa wind vectors (`360×181`). |
| `scripts/fetch_synoptic_upper_air.py` | `assets/weather/synoptic_grid.bin` | Global 2.0° 12-channel 500 hPa, MSLP, 850 LLJ & IVT/PWAT (`SYN1`). |
| `scripts/fetch_convective_thermo.py` | `assets/weather/convective_grid.bin` | Global 2.0° CAPE, CIN, 0–6 km Shear, 0–1 km SRH & STP (`CNV1`). |
| `scripts/fetch_ocean_currents.py` | `assets/ocean/ocean_currents_grid.bin` | Freshness-verified 0.5° global surface ocean currents (`720×360`). |
| `scripts/fetch_ocean_sst_enso.py` | `assets/ocean/ocean_sst_grid.bin` | NOAA OISST/CRW 0.5° SST + anomaly (`SST1`) & CPC ENSO status. |
