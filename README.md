# Globes (`globe-desktop`)

A local-first **3D Earth, Lunar, Planetary, and True 1:1 250 AU Solar System** desktop application built with **Electron** and **Three.js** — featuring real-time global weather & stratospheric **16-Day Polar Vortex Center Tracking**, ocean currents & ENSO, live NASA SDO solar physics, spacecraft telemetry, and global **0–30 MHz / VHF / UHF / FCC ULS** radio-frequency mapping.

📖 **Full Technical & Architectural Guide:** See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for detailed subsystem diagrams, coordinate/scale math, module-by-module documentation, and how the 16-Day Stratospheric Polar Vortex Forecast Engine works.

---

## Key Capabilities

- **True 1:1 250 AU Solar System & Planetary Globes**:
  - Floating-origin `Float64` Keplerian ephemeris from the Sun (`NASA SDO HMI/AIA` live sunspots) to `250 AU` (`Voyager 1 & 2`, Parker-Rankine comet-tail heliopause, Kuiper Belt, `Sedna`, `Gonggong + Xiangliu`).
  - Multi-resolution planetary globes & moon systems: **Moon** (`NASA Moon Trek LRO WAC` WMTS pyramid + 8 orbiters), **Mercury** (`MESSENGER` 8K + `BepiColombo` PBR view), **Venus** (`Magellan` 8K SAR + cloud deck), **Mars** (8K / `MOLA` / `THEMIS` + 5 orbiters + live `Curiosity REMS` weather), **1 Ceres** (`Dawn` 4K), **Jupiter** (8K + 115 moons), **Saturn** (8K `Cassini` + shadowed rings + 293 moons), **Uranus** (29 moons), and **Neptune** (16 moons).
- **Real-Time Global Meteorology, Stratospheric Polar Vortex & Oceanography**:
  - **Stratospheric Polar Vortex (`10 hPa` & `50 hPa`)**: Live Arctic & Antarctic isoheights, WMO SSW Wave-1/Wave-2 harmonic diagnostics, 3D streamlines, and an interactive **16-Day Vortex Center Forecast Path (`D0 .. +15d`)** with time-scrubber playback.
  - **Multi-Level Weather & Severe Suite**: `US NEXRAD` & `RainViewer` global radar, 4K `NASA VIIRS` day/night clouds, `FL340/FL300` Jet Streams, `500 hPa` vorticity, `MSLP`, `850 hPa LLJ`, `AR1–AR5 IVT` atmospheric rivers, `NOAA MRMS`, live `GOES GLM` + `Blitzortung` lightning, `CAPE/STP`, `SPC` outlooks, `NHC` tropical cyclones, and `Ocean Currents / SST / ENSO`.
- **Global 0–30 MHz, Broadcast, SDR, Aviation & FCC ULS Scanner**:
  - Live UTC-filtered `EiBi` shortwave/VLF/NDB, `FCC` AM/FM/TIS, `UberSDR/KiwiSDR` receivers, `NOAA NWR`, `2m/70cm` Ham, `ADS-B` 1090 MHz aircraft, `ISS` Lightstreamer & `Tiangong` live telemetry, `US Census 2020` TIGERweb boundaries, and an adjustable-radius live frequency scanner.

---

## Requirements
- **Git**
- **Node.js** (v20 LTS or newer) & **npm**
- **Python 3** (optional; used by background meteorological/oceanographic grid refresh scripts in `scripts/`)

## Linux Installation (Linux Mint / Ubuntu / Debian)
```bash
sudo apt update && sudo apt install -y git nodejs npm python3
git clone https://github.com/schillig/globe-desktop.git
cd globe-desktop
npm install
npm start
```

## Windows Installation (Windows 10 / 11)
1. Install **Git for Windows** from [https://git-scm.com/download/win](https://git-scm.com/download/win)
2. Install **Node.js LTS** from [https://nodejs.org/](https://nodejs.org/)
3. Open **PowerShell** and run:
```powershell
git clone https://github.com/schillig/globe-desktop.git
cd globe-desktop
npm install
npm start
```

## Optional: Local Offline FCC ULS Spatial Index
To pre-index the complete FCC ULS Public Safety (`PW`), Business (`IG`), Microwave, and Marine/Aviation databases locally into `./cache/fcc_uls_index/`:
```bash
node build_uls_db.js --priv-only   # Fast build (PW Public Safety & IG Business)
node build_uls_db.js               # Full 4-archive FCC ULS spatial index
```

## Keyboard Shortcuts
- **`L`**: Toggle Global Labels On / Off (hovering over markers still reveals labels when Off)
- **`G`**: Open Universal Object Focus & Spherical Orbit Camera modal
- **`Esc`**: Return to Clean `250 AU` Solar System Overview

## Platform Compatibility
- **Linux / Windows / macOS:** Supported
- **iOS / iPadOS:** Not natively supported (Electron/Node.js desktop runtime).
