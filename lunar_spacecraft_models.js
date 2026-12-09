/**
 * @file lunar_spacecraft_models.js
 * @module LunarSpacecraftModels
 * @description
 * Authentic 3D & 2D Cislunar/Lunar Orbiter Geometry Factory & Engineering Specifications.
 *
 * Spacecraft Modeled:
 * - `LRO` (NASA Goddard), `CH2` Chandrayaan-2 (ISRO), `KPLO` Danuri (KARI/NASA), `QUEQIAO2` (CNSA),
 *   `CAPSTONE` NRHO CubeSat (NASA), `ARTEMIS_P1` / `ARTEMIS_P2` (THEMIS-B/C), and `TIANDU12` (CNSA).
 */
import * as THREE from './node_modules/three/build/three.module.js';
import { drawRealSpacecraft2DThumb } from './spacecraft_media_registry.js';
console.info('[LUNAR SPACECRAFT] 3D/2D lunar orbiter fleet models & technical specs loaded.');

export const LUNAR_SPACECRAFT_TECH_SPECS = {
  LRO: {
    busArchitecture: "NASA GSFC Custom 3-Axis Nadir-Pointing Titanium/Composite Bus",
    launchDate: "2009-06-18 (Atlas V 401 • Cape Canaveral SLC-41)",
    massSpec: "1,916 kg Wet Launch Mass (1,018 kg Dry + 898 kg Hydrazine)",
    dimensionsSpec: "2.6m × 2.0m × 2.0m Bus • Single (-Y) 3-Panel Solar Wing (3.2m × 2.6m)",
    powerSpec: "1,850 W Triple-Junction GaAs Single-Wing Array + 80 Ah Li-Ion Battery",
    propulsionSpec: "4 × 80 N Insertion Thrusters + 8 × 22 N Attitude Thrusters (Hydrazine)",
    attitudeSpec: "3-Axis Stabilized (4 Reaction Wheels, 2 Star Trackers, 10 Coarse Sun Sensors, MIMU)",
    antennaSpec: "1.1m Gimbaled S/Ka-Band High-Gain Parabolic Dish on Deployed Bottom Boom (100 Mbps)"
  },
  CH2: {
    busArchitecture: "ISRO I-2K (2,000 kg Class) Al-Honeycomb Cuboid Bus + Central Composite Cylinder",
    launchDate: "2019-07-22 (GSLV Mk III-M1 • Satish Dhawan Space Centre)",
    massSpec: "2,379 kg Wet Launch Mass (682 kg Dry Mass)",
    dimensionsSpec: "3.2m × 5.8m × 2.1m Deployed • Single-Sided 2-Panel Solar Wing",
    powerSpec: "1,000 W Single-Sided Dual-Panel Solar Array + Li-Ion Battery",
    propulsionSpec: "440 N LAM Bipropellant Main Engine (MMH / MON-3) + 8 × 22 N Thrusters",
    attitudeSpec: "3-Axis Reaction Wheel & Star Sensor Stabilized (Nadir Science Pointing)",
    antennaSpec: "0.7m Dual-Gimbaled S/X-Band High-Gain Parabolic Reflector Antenna"
  },
  KPLO: {
    busArchitecture: "KARI 500-kg Class Hexagonal-Cuboid Composite Bus",
    launchDate: "2022-08-04 (SpaceX Falcon 9 • Cape Canaveral SLC-40 — WSB Ballistic Lunar Transfer)",
    massSpec: "678 kg Wet Launch Mass (550 kg Dry Mass)",
    dimensionsSpec: "1.82m × 2.14m × 2.29m Stowed • 6.3m Span Deployed + 1.8m KMAG Boom",
    powerSpec: "760 W Symmetric 2-Wing Canted GaAs Solar Arrays + Li-Ion Battery",
    propulsionSpec: "4 × 31.8 N OMPS + 4 × 5 N ACS Monopropellant Hydrazine Thrusters",
    attitudeSpec: "3-Axis Reaction Wheel Stabilized (0.03° Nadir Pointing for ShadowCam/LUTI)",
    antennaSpec: "Gimbaled X-Band High-Gain Parabolic Dish (8.48 GHz DTN Space Internet) + S-Band TT&C"
  },
  QUEQIAO2: {
    busArchitecture: "CAST-2000 Deep Space Relay Bus with 4.2m Unfurlable Parabolic Umbrella Reflector",
    launchDate: "2024-03-20 (Long March 8 • Wenchang LC-201)",
    massSpec: "1,200 kg Wet Launch Mass",
    dimensionsSpec: "4.2m Diameter Gold-Molybdenum Mesh Parabolic Dish + 0.6m Ka-Band Dish • 8.2m Wing Span",
    powerSpec: "1,350 W Dual 3-Panel Triple-Junction GaAs Solar Wings",
    propulsionSpec: "Bipropellant Orbit Maintenance Engine + 12 × 10 N Attitude Thrusters",
    attitudeSpec: "3-Axis Dual-Target Pointing (4.2m Dish to Lunar South Pole / 0.6m Dish to Earth)",
    antennaSpec: "4.2m X/UHF-Band Parabolic Mesh Dish (Lunar Link) + 0.6m Ka/S-Band Dish (Earth Link)"
  },
  CAPSTONE: {
    busArchitecture: "Terran Orbital (Tyvak) 12U Deep-Space CubeSat Platform",
    launchDate: "2022-06-28 (Rocket Lab Electron + Lunar Photon • Mahia LC-1B)",
    massSpec: "25.0 kg Wet Mass",
    dimensionsSpec: "20 cm × 20 cm × 34 cm (12U Chassis) • 1.2m Deployed Bifold Solar Wing Span",
    powerSpec: "75 W Dual Deployable 2-Panel Bifold Solar Wings",
    propulsionSpec: "Stellar Exploration 8 × 0.25 N Hydrazine Monopropellant Thruster Module",
    attitudeSpec: "3-Axis Miniature Reaction Wheels + Star Tracker + Chip-Scale Atomic Clock (CSAC)",
    antennaSpec: "X-Band DSN Patch Array (8.465 GHz) + S-Band CAPS LRO Crosslink Patch (2.265 GHz)"
  },
  ARTEMIS_P1: {
    busArchitecture: "Swales Aerospace / UC Berkeley Spin-Stabilized Octagonal Prism Bus (THEMIS-B)",
    launchDate: "2007-02-17 (Delta II 7925 • Cape Canaveral — Entered Lunar Orbit 2011)",
    massSpec: "126 kg Launch Mass (77 kg Dry + 49 kg Hydrazine)",
    dimensionsSpec: "0.84m × 0.84m × 0.51m Octagonal Bus • 4 × 20m Radial Wire Booms + 2 × 3.5m Axial Booms",
    powerSpec: "42 W Body-Mounted Triple-Junction GaAs Solar Panels around 8 Octagonal Faces",
    propulsionSpec: "2 × 4.4 N Axial + 2 × 4.4 N Tangential Monopropellant Hydrazine Thrusters",
    attitudeSpec: "Spin-Stabilized at 20 RPM (3.0-Second Spin Period • Sun-Pulse Sensor)",
    antennaSpec: "Omnidirectional S-Band Dipole Stub (2282.5 MHz) + 50m Tip-to-Tip EFI Electric Field Array"
  },
  ARTEMIS_P2: {
    busArchitecture: "Swales Aerospace / UC Berkeley Spin-Stabilized Octagonal Prism Bus (THEMIS-C)",
    launchDate: "2007-02-17 (Delta II 7925 • Cape Canaveral — Entered Lunar Orbit 2011)",
    massSpec: "126 kg Launch Mass (77 kg Dry + 49 kg Hydrazine)",
    dimensionsSpec: "0.84m × 0.84m × 0.51m Octagonal Bus • 4 × 20m Radial Wire Booms + 2 × 3.5m Axial Booms",
    powerSpec: "42 W Body-Mounted Triple-Junction GaAs Solar Panels around 8 Octagonal Faces",
    propulsionSpec: "2 × 4.4 N Axial + 2 × 4.4 N Tangential Monopropellant Hydrazine Thrusters",
    attitudeSpec: "Spin-Stabilized at 20 RPM (3.0-Second Spin Period • Retrograde Lunar Wake Probe)",
    antennaSpec: "Omnidirectional S-Band Dipole Stub (2285.5 MHz) + 50m Tip-to-Tip EFI Electric Field Array"
  },
  TIANDU12: {
    busArchitecture: "DSEL Dual-Satellite Formation (Tiandu-1 61 kg Main Orbiter + Tiandu-2 15 kg Sub-Satellite)",
    launchDate: "2024-03-20 (Long March 8 Co-Manifest with Queqiao-2)",
    massSpec: "61 kg (Tiandu-1 Main Sat) + 15 kg (Tiandu-2 Companion CubeSat)",
    dimensionsSpec: "Tiandu-1 Compact Trapezoidal Bus + Dual Wings • Tiandu-2 6U Micro-Sat (~10 km Formation)",
    powerSpec: "180 W (Tiandu-1 Dual GaAs Wings) + 35 W (Tiandu-2 Body/Wing Array)",
    propulsionSpec: "Cold-Gas / Micro-Bipropellant Formation-Keeping Thrusters",
    attitudeSpec: "3-Axis High-Precision Inter-Satellite Pointing & Lunar Laser Retroreflector",
    antennaSpec: "26.5 GHz Ka-Band Dual-Frequency Inter-Satellite Ranging Horn + S-Band TT&C"
  }
};

// Shared procedural textures for solar panels and Kapton gold MLI foil
let _cachedSolarPanelTex = null;
let _cachedGoldMliTex = null;

function getSolarPanelTexture() {
  if (_cachedSolarPanelTex) return _cachedSolarPanelTex;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#0b1e3d";
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, 252, 124);
  ctx.strokeStyle = "rgba(125, 211, 252, 0.35)";
  ctx.lineWidth = 1;
  for (let x = 16; x < 256; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 2);
    ctx.lineTo(x, 126);
    ctx.stroke();
  }
  for (let y = 16; y < 128; y += 16) {
    ctx.beginPath();
    ctx.moveTo(2, y);
    ctx.lineTo(254, y);
    ctx.stroke();
  }
  _cachedSolarPanelTex = new THREE.CanvasTexture(c);
  _cachedSolarPanelTex.colorSpace = THREE.SRGBColorSpace;
  return _cachedSolarPanelTex;
}

function getGoldMliTexture() {
  if (_cachedGoldMliTex) return _cachedGoldMliTex;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 128, 128);
  g.addColorStop(0.0, "#d97706");
  g.addColorStop(0.35, "#fbbf24");
  g.addColorStop(0.7, "#b45309");
  g.addColorStop(1.0, "#f59e0b");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "rgba(254, 240, 138, 0.4)";
  for (let i = 0; i < 128; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  _cachedGoldMliTex = new THREE.CanvasTexture(c);
  _cachedGoldMliTex.colorSpace = THREE.SRGBColorSpace;
  return _cachedGoldMliTex;
}

/**
 * Builds an authentic multi-part 3D spacecraft model in Three.js matching each
 * lunar mission vehicle's real hardware configuration.
 * Coordinate convention in local vehicle group:
 *   -Y = Nadir (points toward Moon center)
 *   +Z = Prograde velocity vector
 *   +X / -X = Cross-track solar array wings / booms
 */
export function createAuthenticLunarSpacecraft3DModel(sc) {
  // Attach authentic engineering specification record onto the spacecraft object
  const tech = LUNAR_SPACECRAFT_TECH_SPECS[sc.id];
  if (tech) Object.assign(sc, tech);

  const root = new THREE.Group();
  root.name = `AuthenticSpacecraft_${sc.id}`;

  const mliMat = new THREE.MeshStandardMaterial({ map: getGoldMliTexture(), roughness: 0.34, metalness: 0.72, emissive: 0x261a00, emissiveIntensity: 0.18 });
  const solarMat = new THREE.MeshStandardMaterial({ map: getSolarPanelTexture(), roughness: 0.25, metalness: 0.55, emissive: 0x0a1c3f, emissiveIntensity: 0.22, side: THREE.DoubleSide });
  const aluMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.65, emissive: 0x1e293b, emissiveIntensity: 0.15 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7, emissive: 0x0f172a, emissiveIntensity: 0.15 });
  const dishMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38, metalness: 0.25, emissive: 0x1e293b, emissiveIntensity: 0.16, side: THREE.DoubleSide });
  const goldMeshDishMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.65, emissive: 0x2a1f00, emissiveIntensity: 0.2, wireframe: false, side: THREE.DoubleSide });
  const accentMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(sc.colorHex || "#38bdf8"), roughness: 0.35, metalness: 0.5, emissive: new THREE.Color(sc.colorHex || "#38bdf8"), emissiveIntensity: 0.25 });

  if (sc.id === "LRO") {
    // 1. LRO Rectangular Gold-MLI/Titanium Bus
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.65, 0.78), mliMat);
    root.add(bus);

    // Nadir Instrument Deck (-Y): LROC Twin NAC Optical Barrels + LOLA Altimeter Box
    const lrocNac1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.42, 12), aluMat);
    lrocNac1.position.set(0.14, -0.45, 0.16);
    root.add(lrocNac1);
    const lrocNac2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.42, 12), aluMat);
    lrocNac2.position.set(-0.04, -0.45, 0.16);
    root.add(lrocNac2);

    // Mini-RF Tilted Synthetic Aperture Radar Panel
    const miniRf = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.52), aluMat);
    miniRf.position.set(0.28, -0.34, -0.10);
    miniRf.rotation.z = -0.48;
    root.add(miniRf);

    // Single-Sided (-X) 3-Panel Articulated Solar Array Wing (LRO's signature asymmetric wing!)
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), darkMetalMat);
    boom.rotation.z = Math.PI * 0.5;
    boom.position.set(-0.52, 0.08, 0);
    root.add(boom);
    const solarWing = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.03, 0.68), solarMat);
    solarWing.position.set(-1.38, 0.12, 0);
    solarWing.rotation.x = 0.25;
    root.add(solarWing);

    // Deployed Bottom Boom + 1.1m S/Ka-Band High-Gain Parabolic Dish (+Y Zenith side)
    const hgaBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 8), darkMetalMat);
    hgaBoom.position.set(0.18, 0.65, -0.15);
    hgaBoom.rotation.z = -0.25;
    root.add(hgaBoom);
    const hgaDish = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
      dishMat
    );
    hgaDish.position.set(0.28, 1.05, -0.15);
    hgaDish.rotation.x = Math.PI;
    root.add(hgaDish);
  } else if (sc.id === "CH2") {
    // 2. ISRO Chandrayaan-2 Orbiter: I-2K Cuboid Bus + Central LPSC Composite Cylinder + Single Solar Wing
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.68), mliMat);
    root.add(bus);

    // Top Conical/Cylindrical Central Composite Structure & 440N LAM Thruster Cone
    const centralCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.42, 16), darkMetalMat);
    centralCyl.position.set(0, 0.52, 0);
    root.add(centralCyl);

    // Single-Sided (+X) 2-Panel Solar Wing
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.03, 0.58), solarMat);
    wing.position.set(1.12, 0.05, 0);
    wing.rotation.x = 0.22;
    root.add(wing);

    // Side-Mounted Dual-Gimbaled S/X-Band High-Gain Parabolic Dish (-X side)
    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
      dishMat
    );
    dish.position.set(-0.56, 0.10, 0.15);
    dish.rotation.z = Math.PI * 0.5;
    root.add(dish);

    // Nadir OHRC High-Res Optical Camera & DFSAR Radar Horn
    const ohrc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.35, 12), aluMat);
    ohrc.position.set(0, -0.48, 0.12);
    root.add(ohrc);
  } else if (sc.id === "KPLO") {
    // 3. KARI/NASA Danuri (KPLO): Cuboid Bus + Symmetric Canted Solar Wings + Long KMAG Magnetometer Boom
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.64, 0.62), mliMat);
    root.add(bus);

    // Symmetric 2-Wing Canted Solar Arrays (-X and +X)
    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.03, 0.48), solarMat);
    leftWing.position.set(-1.02, 0.05, 0);
    leftWing.rotation.x = 0.32;
    root.add(leftWing);
    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.03, 0.48), solarMat);
    rightWing.position.set(1.02, 0.05, 0);
    rightWing.rotation.x = 0.32;
    root.add(rightWing);

    // Signature KMAG 3-Sensor Fluxgate Magnetometer Boom extending aft (-Z)
    const kmagBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.35, 8), aluMat);
    kmagBoom.rotation.x = Math.PI * 0.5;
    kmagBoom.position.set(0, 0.14, -0.95);
    root.add(kmagBoom);
    const kmagTip = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), accentMat);
    kmagTip.position.set(0, 0.14, -1.62);
    root.add(kmagTip);

    // Nadir NASA ShadowCam Optical Barrel + Side X-Band Parabolic Dish
    const shadowCam = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.11, 0.38, 12), aluMat);
    shadowCam.position.set(0.08, -0.46, 0.14);
    root.add(shadowCam);
    const xDish = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
      dishMat
    );
    xDish.position.set(0.38, 0.25, 0.25);
    root.add(xDish);
  } else if (sc.id === "QUEQIAO2") {
    // 4. CNSA Queqiao-2 Relay Satellite: CAST-2000 Bus + Giant 4.2m Gold-Mesh Parabolic Umbrella Dish
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.62), mliMat);
    root.add(bus);

    // Dual 3-Panel Solar Wings
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.03, 0.50), solarMat);
    wingL.position.set(-1.12, 0, 0);
    root.add(wingL);
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.03, 0.50), solarMat);
    wingR.position.set(1.12, 0, 0);
    root.add(wingR);

    // Signature 4.2-Meter Unfurlable Gold-Mesh Parabolic Dish (points Nadir -Y toward Lunar South Pole)
    const bigDish = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.44),
      goldMeshDishMat
    );
    bigDish.position.set(0, -1.32, 0);
    root.add(bigDish);

    // Dish Rim Ring + Feed-Horn Tripod Struts
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.025, 8, 28), accentMat);
    rimRing.rotation.x = Math.PI * 0.5;
    rimRing.position.set(0, -0.66, 0);
    root.add(rimRing);

    const feedTower = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.85, 8), aluMat);
    feedTower.position.set(0, -0.78, 0);
    root.add(feedTower);
    const feedHorn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 12), accentMat);
    feedHorn.position.set(0, -1.16, 0);
    root.add(feedHorn);

    // Secondary 0.6m Ka-Band Earth-Link Parabolic Dish (+Y side)
    const kaDish = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
      dishMat
    );
    kaDish.position.set(0.25, 0.62, 0);
    kaDish.rotation.x = Math.PI;
    root.add(kaDish);
  } else if (sc.id === "CAPSTONE") {
    // 5. NASA CAPSTONE: 12U CubeSat Chassis (20x20x34 cm) + Twin Bifold Solar Wings + Patch Antennas
    const cubeChassis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.42), darkMetalMat);
    root.add(cubeChassis);

    // Gold Kapton Avionics Band & CAPS Patch Antenna Plates
    const goldBand = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.44), mliMat);
    goldBand.position.set(0, -0.12, 0);
    root.add(goldBand);
    const patchAnt = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.04), aluMat);
    patchAnt.position.set(0, 0.14, 0.22);
    root.add(patchAnt);

    // Twin Bifold 2-Panel Solar Wings deployed from top edge
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.025, 0.42), solarMat);
    wingL.position.set(-0.82, 0.24, 0);
    wingL.rotation.z = -0.12;
    root.add(wingL);
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.025, 0.42), solarMat);
    wingR.position.set(0.82, 0.24, 0);
    wingR.rotation.z = 0.12;
    root.add(wingR);
  } else if (sc.id === "ARTEMIS_P1" || sc.id === "ARTEMIS_P2") {
    // 6. NASA ARTEMIS-P1 / P2 (THEMIS-B / C): Spin-Stabilized Octagonal Bus + 4 Radial Wire Booms + 2 Axial Stacer Booms
    const octBus = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 8), solarMat);
    root.add(octBus);
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.36, 8), mliMat);
    root.add(topCap);

    // 4 Radial 20m/25m EFI Wire-Boom Dipoles in the Spin Plane + Spherical Sensor Tips
    const radial1 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.75, 6), aluMat);
    radial1.rotation.z = Math.PI * 0.5;
    root.add(radial1);
    const radial2 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.75, 6), aluMat);
    radial2.rotation.x = Math.PI * 0.5;
    root.add(radial2);

    const tipPositions = [
      [1.38, 0, 0], [-1.38, 0, 0], [0, 0, 1.38], [0, 0, -1.38]
    ];
    for (const [tx, ty, tz] of tipPositions) {
      const probeSphere = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), accentMat);
      probeSphere.position.set(tx, ty, tz);
      root.add(probeSphere);
    }

    // 2 Axial EFI Stacer Booms (+Y and -Y)
    const axialBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.55, 6), aluMat);
    root.add(axialBoom);
    // FGM Fluxgate Magnetometer Mast
    const fgmMast = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.95, 6), darkMetalMat);
    fgmMast.position.set(0.45, 0.15, 0.45);
    fgmMast.rotation.z = -0.65;
    root.add(fgmMast);
  } else if (sc.id === "TIANDU12") {
    // 7. CNSA/DSEL Tiandu-1 (61 kg Main Sat) + Tiandu-2 (15 kg Sub-Sat) in Dual Formation + Ka/Laser Ranging Link
    const td1Bus = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.52, 0.48), mliMat);
    td1Bus.position.set(-0.55, 0, 0);
    root.add(td1Bus);

    const td1WingL = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.025, 0.34), solarMat);
    td1WingL.position.set(-1.16, 0, 0);
    root.add(td1WingL);
    const td1WingR = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.025, 0.34), solarMat);
    td1WingR.position.set(-0.55, 0, 0.56);
    td1WingR.rotation.y = Math.PI * 0.5;
    root.add(td1WingR);

    // Tiandu-2 Companion 6U Micro-Satellite (+0.75 offset in formation)
    const td2Bus = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.28), darkMetalMat);
    td2Bus.position.set(0.75, 0.18, -0.25);
    root.add(td2Bus);
    const td2Wing = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.02, 0.22), solarMat);
    td2Wing.position.set(0.75, 0.36, -0.25);
    root.add(td2Wing);

    // Inter-Satellite Ka-Band / Laser Ranging Beam connecting Tiandu-1 and Tiandu-2
    const linkPts = [
      new THREE.Vector3(-0.32, 0, 0),
      new THREE.Vector3(0.62, 0.18, -0.25)
    ];
    const linkLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(linkPts),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 })
    );
    root.add(linkLine);
  } else {
    // Fallback spacecraft bus
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mliMat);
    root.add(bus);
  }

  // Subtle status ring around the vehicle center
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.58, 0.64, 24),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(sc.colorHex || "#38bdf8"),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.10
    })
  );
  halo.rotation.x = Math.PI * 0.5;
  root.add(halo);

  return root;
}

/**
 * Draws a real spacecraft mission photograph thumbnail (clipped circular + telemetry ring)
 * on the HUD canvas matching each lunar mission vehicle.
 */
export function drawAuthenticLunarSpacecraft2DIcon(ctx, sc, sx, sy, activeHighlight, nowMs = 0) {
  if (!ctx || !sc) return;
  drawRealSpacecraft2DThumb(ctx, sc.id || sc, sx, sy, activeHighlight ? 16 : 13, sc.colorHex || "#38bdf8", Boolean(activeHighlight));
  return;
  ctx.save();
  ctx.translate(sx, sy);
  const col = sc.colorHex || "#38bdf8";
  const strokeCol = activeHighlight ? "#ffffff" : "#fde047";

  if (sc.id === "LRO") {
    // Asymmetric single (-X) 3-panel solar wing + gold bus + deployed bottom HGA dish
    ctx.fillStyle = "#1e3a8a";
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.3;
    ctx.fillRect(-14, -3, 9, 6);
    ctx.strokeRect(-14, -3, 9, 6);
    // Gold bus
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(-4, -4, 7, 8);
    ctx.strokeRect(-4, -4, 7, 8);
    // Boom + Parabolic HGA Dish on right
    ctx.beginPath();
    ctx.moveTo(3, 0);
    ctx.lineTo(8, -4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(9, -5, 4.2, 0.4, Math.PI + 0.4);
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.0;
    ctx.stroke();
  } else if (sc.id === "CH2") {
    // ISRO I-2K cuboid bus + top central cylinder cone + single right solar wing + left dish
    ctx.fillStyle = "#1e3a8a";
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.3;
    ctx.fillRect(4, -3, 10, 6);
    ctx.strokeRect(4, -3, 10, 6);
    // Gold cuboid + central LPSC cylinder
    ctx.fillStyle = "#facc15";
    ctx.fillRect(-4, -4, 8, 8);
    ctx.strokeRect(-4, -4, 8, 8);
    ctx.fillStyle = "#475569";
    ctx.fillRect(-2.5, -7, 5, 3);
    // Left parabolic dish
    ctx.beginPath();
    ctx.arc(-6, 0, 3.8, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  } else if (sc.id === "KPLO") {
    // Danuri: Symmetric canted wings + gold bus + long KMAG magnetometer boom & sensor tip
    ctx.fillStyle = "#1e3a8a";
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.3;
    ctx.fillRect(-13, -2.5, 8, 5);
    ctx.strokeRect(-13, -2.5, 8, 5);
    ctx.fillRect(5, -2.5, 8, 5);
    ctx.strokeRect(5, -2.5, 8, 5);
    // Bus
    ctx.fillStyle = "#4ade80";
    ctx.fillRect(-4, -4, 8, 8);
    ctx.strokeRect(-4, -4, 8, 8);
    // Vertical KMAG boom
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, -13);
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -13, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = "#fde047";
    ctx.fill();
  } else if (sc.id === "QUEQIAO2") {
    // Queqiao-2: Prominent 4.2m gold parabolic dish arc + feed tripod + dual wings
    ctx.fillStyle = "#1e3a8a";
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.fillRect(-13, -2, 8, 4);
    ctx.strokeRect(-13, -2, 8, 4);
    ctx.fillRect(5, -2, 8, 4);
    ctx.strokeRect(5, -2, 8, 4);
    // Bus
    ctx.fillStyle = "#f43f5e";
    ctx.fillRect(-4, -3.5, 8, 6);
    // 4.2m Parabolic Umbrella Dish below bus
    ctx.beginPath();
    ctx.arc(0, 4, 8.5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // Feed tower
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(0, 8.5);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.3;
    ctx.stroke();
  } else if (sc.id === "CAPSTONE") {
    // 12U CubeSat vertical rectangle + top bifold wings
    ctx.fillStyle = "#1e3a8a";
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.fillRect(-11, -5, 7, 3.5);
    ctx.strokeRect(-11, -5, 7, 3.5);
    ctx.fillRect(4, -5, 7, 3.5);
    ctx.strokeRect(4, -5, 7, 3.5);
    // 12U Tall Chassis
    ctx.fillStyle = "#c084fc";
    ctx.fillRect(-3, -5, 6, 10);
    ctx.strokeRect(-3, -5, 6, 10);
  } else if (sc.id === "ARTEMIS_P1" || sc.id === "ARTEMIS_P2") {
    // Rotating 4-boom wire cross + octagonal hub (spins at 20 RPM!)
    const spinAng = (nowMs * 0.0021) % (Math.PI * 2);
    ctx.rotate(spinAng);
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(12, 0);
    ctx.moveTo(0, -12);
    ctx.lineTo(0, 12);
    ctx.stroke();
    for (const [px, py] of [[-12, 0], [12, 0], [0, -12], [0, 12]]) {
      ctx.beginPath();
      ctx.arc(px, py, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = "#fde047";
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = "#050811";
    ctx.stroke();
  } else if (sc.id === "TIANDU12") {
    // Dual satellites (Tiandu-1 & Tiandu-2) with dashed Ka-band ranging link
    ctx.fillStyle = "#fb923c";
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.fillRect(-9, -3, 6, 6);
    ctx.strokeRect(-9, -3, 6, 6);
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(4, -5, 4.5, 4.5);
    ctx.strokeRect(4, -5, 4.5, 4.5);
    ctx.save();
    ctx.setLineDash([2, 2]);
    ctx.strokeStyle = "#67e8f9";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(4, -3);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}
