/**
 * @file solar/catalog.js
 * @module SolarSystemCatalog
 * @description
 * Authoritative J2000.0 Celestial & Interstellar Probe Catalog (`SOLAR_CATALOG`, Sun to 260 AU).
 *
 * Contains physical radii (`radiusKm`), axial obliquities (`tiltDeg`), sidereal rotation periods,
 * J2000 Keplerian secular orbital elements (`a`, `e`, `i`, `L0`, `wBar`, `node`, `LRate`),
 * hyperbolic interstellar probe state vectors (Voyager 1/2, Pioneer 10/11, New Horizons), and
 * surface landmark coordinates.
 */
export const AU_KM = 149597870.7;
console.info('[SOLAR CATALOG] J2000 Heliocentric Solar System & Interstellar Probe catalog loaded.');

export const SOLAR_CATALOG = [
  // ================= CENTRAL STAR =================
  {
    id: 'sun', name: 'Sun', icon: '☀️', group: 'star', type: 'G2V Main-Sequence Star',
    parent: null, radiusKm: 696340, tiltDeg: 7.25, rotHours: 609.12,
    color: '#ffb703', palette: ['#fff3b0', '#ff9f1c', '#e85d04'],
    defaultZoomMult: 4.5, maxZoomAu: 260,
    summary: 'Central G2V star (99.86% of Solar System mass). Click SDO button for live NASA photosphere sunspots.',
    landmarks: [
      { name: 'Solar North Pole', lat: 85, lon: 0 },
      { name: 'Equatorial Active Belt', lat: 12, lon: 0 }
    ]
  },

  // ================= INNER TERRESTRIAL PLANETS =================
  {
    id: 'mercury', name: 'Mercury', icon: '☿', group: 'planet', type: 'Terrestrial Planet',
    parent: 'sun', radiusKm: 2439.7, tiltDeg: 0.03, rotHours: 1407.6,
    color: '#b8a99a', palette: ['#9e9589', '#756d63', '#c9bfb2'],
    orbit: { a: 0.38709927, e: 0.20563593, i: 7.00497902, L0: 252.25032350, wBar: 77.45779628, node: 48.33076593, LRate: 149472.67411175 },
    summary: 'Smallest planet; 3:2 spin-orbit resonance, extreme thermal swings, Caloris Basin & MESSENGER geology.',
    landmarks: [
      { name: 'Caloris Basin (1,550 km)', lat: 31.65, lon: 162.0 },
      { name: 'Pantheon Fossae', lat: 30.2, lon: 162.8 },
      { name: 'Rachmaninoff Basin', lat: 27.6, lon: 57.6 },
      { name: 'Rembrandt Basin', lat: -32.9, lon: 87.9 },
      { name: 'Fonteyn Crater (Rays)', lat: 32.8, lon: 95.6 },
      { name: 'Xiao Zhao Crater (Rays)', lat: 10.6, lon: 123.8 },
      { name: 'Hokusai Crater (Rays)', lat: 57.8, lon: 16.7 },
      { name: 'Kuiper Crater', lat: -11.3, lon: -31.1 },
      { name: 'Debussy Crater', lat: -33.9, lon: 12.5 },
      { name: 'Discovery Rupes', lat: -56.3, lon: -38.3 },
      { name: 'Borealis Planitia', lat: 73.4, lon: -79.5 }
    ]
  },
  {
    id: 'venus', name: 'Venus', icon: '♁', group: 'planet', type: 'Terrestrial Planet',
    parent: 'sun', radiusKm: 6051.8, tiltDeg: 177.36, rotHours: -5832.5,
    color: '#e9c46a', palette: ['#f3d58d', '#d4a359', '#fae8b6'], atmoColor: '#fde68a',
    orbit: { a: 0.72333566, e: 0.00677672, i: 3.39467605, L0: 181.97909950, wBar: 131.60246718, node: 76.67984255, LRate: 58517.81538729 },
    summary: 'Retrograde rotation (243d), dense CO2 atmosphere, sulfuric cloud deck, Maxwell Montes & Ishtar Terra.',
    landmarks: [
      { name: 'Maxwell Montes (+11 km)', lat: 65.2, lon: 3.3 },
      { name: 'Ishtar Terra', lat: 70.4, lon: 27.5 },
      { name: 'Aphrodite Terra', lat: -5.8, lon: 104.8 },
      { name: 'Maat Mons', lat: 0.5, lon: -165.4 }
    ]
  },
  {
    id: 'earth', name: 'Earth', icon: '🌍', group: 'planet', type: 'Terrestrial Planet',
    parent: 'sun', radiusKm: 6371.0, tiltDeg: 23.44, rotHours: 23.9345,
    color: '#38bdf8', palette: ['#1d4ed8', '#2f855a', '#f8fafc'], atmoColor: '#60a5fa',
    hasEarthGeoMode: true,
    orbit: { a: 1.00000261, e: 0.01671123, i: 0.00001531, L0: 100.46457166, wBar: 102.93768193, node: 0.0, LRate: 35999.37244981 },
    summary: 'Home world (1.000 AU). Click "Open Earth Z:19 Map" for OSM/Satellite tiles, weather radar, RF/FCC & ISS.',
    landmarks: [
      { name: 'North America', lat: 41.2, lon: -81.3 },
      { name: 'Europe', lat: 48.8, lon: 2.3 },
      { name: 'Asia-Pacific', lat: 35.6, lon: 139.7 }
    ]
  },
  {
    id: 'moon', name: 'Moon (Luna)', icon: '🌕', group: 'moon', type: 'Natural Satellite (Earth)',
    parent: 'earth', radiusKm: 1737.4, tiltDeg: 6.68, rotHours: 655.72,
    color: '#e2e8f0', palette: ['#cbd5e1', '#64748b', '#94a3b8'],
    hasLunarGeoMode: true,
    moonOrbit: { aKm: 384400, e: 0.0549, i: 5.145, node: 125.08, argPeri: 318.15, M0: 135.27, periodDays: 27.321661 },
    summary: 'Earth\'s natural satellite. Click "Open LRO Moon + 8 Orbiters" for high-res LRO tiles & live lunar spacecraft.',
    landmarks: [
      { name: 'Apollo 11 (Tranquility)', lat: 0.67, lon: 23.47 },
      { name: 'Tycho Crater', lat: -43.3, lon: -11.4 },
      { name: 'Shackleton (South Pole)', lat: -89.7, lon: 129.8 }
    ]
  },
  {
    id: 'mars', name: 'Mars', icon: '♂', group: 'planet', type: 'Terrestrial Planet',
    parent: 'sun', radiusKm: 3389.5, tiltDeg: 25.19, rotHours: 24.6229,
    color: '#e06b42', palette: ['#c85a32', '#8f391d', '#e69b6c'], atmoColor: '#fb923c', polarCaps: true,
    orbit: { a: 1.52371034, e: 0.09339410, i: 1.84969142, L0: -4.55343205, wBar: -23.94362959, node: 49.55953891, LRate: 19140.30268499 },
    summary: 'The Red Planet (1.524 AU): Olympus Mons (21.9 km), Valles Marineris, Jezero & Gale Craters.',
    landmarks: [
      { name: 'Olympus Mons (21.9 km)', lat: 18.65, lon: -133.8 },
      { name: 'Valles Marineris', lat: -13.9, lon: -59.2 },
      { name: 'Jezero Crater (Perseverance)', lat: 18.38, lon: 77.58 },
      { name: 'Gale Crater (Curiosity)', lat: -5.4, lon: 137.8 },
      { name: 'Hellas Planitia', lat: -42.4, lon: 70.5 }
    ]
  },
  {
    id: 'phobos', name: 'Phobos', icon: '🌑', group: 'moon', type: 'Natural Satellite (Mars)',
    parent: 'mars', radiusKm: 11.27, tiltDeg: 0, rotHours: 7.65, shapeScale: [1.18, 0.92, 0.85],
    color: '#a89f91', palette: ['#8d8274', '#5c5347', '#b5aa9c'],
    moonOrbit: { aKm: 9376, e: 0.0151, i: 1.09, node: 48, argPeri: 150, M0: 35, periodDays: 0.31891 },
    summary: 'Innermost Martian moon; Stickney Crater; orbits Mars faster than Mars rotates (7h 39m).'
  },
  {
    id: 'deimos', name: 'Deimos', icon: '🌑', group: 'moon', type: 'Natural Satellite (Mars)',
    parent: 'mars', radiusKm: 6.2, tiltDeg: 0, rotHours: 30.31, shapeScale: [1.15, 0.94, 0.86],
    color: '#b5ab9e', palette: ['#9c9184', '#6b6257', '#c7bdb0'],
    moonOrbit: { aKm: 23463, e: 0.0003, i: 0.93, node: 316, argPeri: 260, M0: 190, periodDays: 1.26244 },
    summary: 'Outer, smoother captured-asteroid-like moon of Mars (30.3 hr orbit).'
  },

  // ================= MAIN ASTEROID BELT =================
  {
    id: 'ceres', name: '1 Ceres', icon: '🪨', group: 'kbo', type: 'Dwarf Planet (Main Belt)',
    parent: 'sun', radiusKm: 469.7, tiltDeg: 4.0, rotHours: 9.07,
    color: '#9ca3af', palette: ['#8b929e', '#525864', '#cbd5e1'],
    orbit: { a: 2.7691, e: 0.0758, i: 10.593, M0: 77.37, w: 73.60, node: 80.31, periodYr: 4.608 },
    summary: 'Largest object in the Main Asteroid Belt; bright Occator Crater salt deposits (NASA Dawn).',
    landmarks: [{ name: 'Occator Crater (Bright Spots)', lat: 19.8, lon: -120.7 }, { name: 'Ahuna Mons', lat: -10.5, lon: -43.8 }]
  },
  {
    id: 'vesta', name: '4 Vesta', icon: '🪨', group: 'kbo', type: 'Protoplanet (Main Belt)',
    parent: 'sun', radiusKm: 262.7, tiltDeg: 29.0, rotHours: 5.34, shapeScale: [1.08, 0.89, 1.05],
    color: '#b0a89f', palette: ['#9e958b', '#665f58', '#cfc7be'],
    orbit: { a: 2.3615, e: 0.0887, i: 7.140, M0: 20.86, w: 151.20, node: 103.85, periodYr: 3.629 },
    summary: 'Differentiated rocky protoplanet with the 505 km Rheasilvia south-pole impact basin.'
  },
  {
    id: 'pallas', name: '2 Pallas', icon: '🪨', group: 'kbo', type: 'Main-Belt Asteroid',
    parent: 'sun', radiusKm: 256.0, tiltDeg: 84.0, rotHours: 7.81,
    color: '#94a3b8', palette: ['#7c8899', '#4b5563', '#b8c4d4'],
    orbit: { a: 2.7730, e: 0.2313, i: 34.84, M0: 248.9, w: 310.05, node: 173.08, periodYr: 4.618 },
    summary: 'Highly inclined (34.8°) silicate asteroid; third-largest body in the Asteroid Belt.'
  },
  {
    id: 'hygiea', name: '10 Hygiea', icon: '🪨', group: 'kbo', type: 'Main-Belt Asteroid',
    parent: 'sun', radiusKm: 217.0, tiltDeg: 60.0, rotHours: 13.83,
    color: '#6b7280', palette: ['#555b66', '#373c45', '#7f8794'],
    orbit: { a: 3.1415, e: 0.1146, i: 3.83, M0: 152.0, w: 312.3, node: 283.2, periodYr: 5.568 },
    summary: 'Dark carbonaceous near-spherical outer Main-Belt body.'
  },

  // ================= GAS GIANTS & MOONS =================
  {
    id: 'jupiter', name: 'Jupiter', icon: '♃', group: 'planet', type: 'Gas Giant (115 Moons)',
    parent: 'sun', radiusKm: 69911, tiltDeg: 3.13, rotHours: 9.925,
    color: '#e0a96d', palette: ['#d8b288', '#a65d37', '#f0dfc8'], banded: true, greatRedSpot: true,
    rings: { innerMult: 1.40, outerMult: 1.81, color: '#a89580', opacity: 0.14 },
    orbit: { a: 5.20288700, e: 0.04838624, i: 1.30439695, L0: 34.39644051, wBar: 14.72847983, node: 100.47390909, LRate: 3034.74612775 },
    summary: 'Largest planet in the Solar System (5.20 AU); Great Red Spot, fierce magnetosphere & Galilean moons.',
    landmarks: [
      { name: 'Great Red Spot', lat: -21.5, lon: -40.0 },
      { name: 'North Equatorial Belt', lat: 12.0, lon: 60.0 }
    ]
  },
  {
    id: 'amalthea', name: 'Amalthea', icon: '🌑', group: 'moon', type: 'Inner Moon (Jupiter)',
    parent: 'jupiter', radiusKm: 83.5, tiltDeg: 0, rotHours: 11.95, shapeScale: [1.3, 0.85, 0.78],
    color: '#b85d43', palette: ['#9e4831', '#6b2e1d', '#d47459'],
    moonOrbit: { aKm: 181365, e: 0.0032, i: 0.37, node: 113, argPeri: 155, M0: 40, periodDays: 0.49818 },
    summary: 'Reddish irregular inner moon orbiting within Jupiter\'s gossamer ring.'
  },
  {
    id: 'io', name: 'Io', icon: '🌕', group: 'moon', type: 'Galilean Moon (Jupiter)',
    parent: 'jupiter', radiusKm: 1821.6, tiltDeg: 0.05, rotHours: 42.46,
    color: '#f4d35e', palette: ['#f4d35e', '#d97706', '#3b2f2f'],
    moonOrbit: { aKm: 421700, e: 0.0041, i: 0.05, node: 43.9, argPeri: 84.1, M0: 20, periodDays: 1.769138 },
    summary: 'Most volcanically active body in the Solar System (400+ active sulfur/silicate volcanoes).',
    landmarks: [{ name: 'Loki Patera', lat: 13.0, lon: 51.0 }, { name: 'Pele Plume', lat: -18.7, lon: 104.7 }]
  },
  {
    id: 'europa', name: 'Europa', icon: '🌕', group: 'moon', type: 'Galilean Moon (Jupiter)',
    parent: 'jupiter', radiusKm: 1560.8, tiltDeg: 0.1, rotHours: 85.23,
    color: '#d9cbb8', palette: ['#e8dfd3', '#a6896b', '#f8fafc'],
    moonOrbit: { aKm: 671034, e: 0.0090, i: 0.47, node: 219.1, argPeri: 88.9, M0: 115, periodDays: 3.551181 },
    summary: 'Fractured water-ice shell hiding a global subsurface saltwater ocean (Europa Clipper target).',
    landmarks: [{ name: 'Conamara Chaos', lat: 9.7, lon: 87.3 }]
  },
  {
    id: 'ganymede', name: 'Ganymede', icon: '🌕', group: 'moon', type: 'Galilean Moon (Jupiter)',
    parent: 'jupiter', radiusKm: 2634.1, tiltDeg: 0.2, rotHours: 171.71,
    color: '#b0a599', palette: ['#9c9186', '#5c534a', '#cfc7bd'],
    moonOrbit: { aKm: 1070412, e: 0.0013, i: 0.20, node: 63.5, argPeri: 192.4, M0: 210, periodDays: 7.154553 },
    summary: 'Largest moon in the Solar System (larger than Mercury) and only moon with an intrinsic magnetosphere.'
  },
  {
    id: 'callisto', name: 'Callisto', icon: '🌕', group: 'moon', type: 'Galilean Moon (Jupiter)',
    parent: 'jupiter', radiusKm: 2410.3, tiltDeg: 0.2, rotHours: 400.54,
    color: '#7e766e', palette: ['#6b635c', '#3d3732', '#b5ada5'],
    moonOrbit: { aKm: 1882709, e: 0.0074, i: 0.19, node: 298.8, argPeri: 52.6, M0: 310, periodDays: 16.689018 },
    summary: 'Ancient heavily cratered rock-ice world featuring the 3,800 km Valhalla multi-ring basin.'
  },

  {
    id: 'saturn', name: 'Saturn', icon: '♄', group: 'planet', type: 'Gas Giant (293 Moons)',
    parent: 'sun', radiusKm: 58232, tiltDeg: 26.73, rotHours: 10.656,
    color: '#e6c98a', palette: ['#ebd39b', '#bfa065', '#f5e6c4'], banded: true,
    rings: { innerMult: 1.24, outerMult: 2.33, color: '#d9c59b', opacity: 0.88, detailedSaturn: true },
    orbit: { a: 9.53667594, e: 0.05386179, i: 2.48599187, L0: 49.95424423, wBar: 92.59887831, node: 113.66242448, LRate: 1222.49362201 },
    summary: 'Ringed gas giant (9.58 AU) with A–G icy rings, Cassini Division, north polar hexagon & 293 moons.',
    landmarks: [{ name: 'North Polar Hexagon', lat: 86.0, lon: 0.0 }]
  },
  {
    id: 'mimas', name: 'Mimas', icon: '🌑', group: 'moon', type: 'Moon (Saturn)',
    parent: 'saturn', radiusKm: 198.2, tiltDeg: 0, rotHours: 22.62,
    color: '#cbd5e1', palette: ['#bfc8d4', '#7e8894', '#e2e8f0'],
    moonOrbit: { aKm: 185539, e: 0.0196, i: 1.57, node: 173, argPeri: 332, M0: 15, periodDays: 0.942422 },
    summary: 'Dominated by the 130 km Herschel impact crater.'
  },
  {
    id: 'enceladus', name: 'Enceladus', icon: '❄️', group: 'moon', type: 'Moon (Saturn)',
    parent: 'saturn', radiusKm: 252.1, tiltDeg: 0, rotHours: 32.89,
    color: '#f1f5f9', palette: ['#f8fafc', '#bae6fd', '#cbd5e1'],
    moonOrbit: { aKm: 237948, e: 0.0047, i: 0.019, node: 334, argPeri: 110, M0: 80, periodDays: 1.370218 },
    summary: 'Brightest reflective body; south-polar cryovolcanic water-ice geysers feeding Saturn\'s E ring.',
    landmarks: [{ name: 'South Polar Tiger Stripes', lat: -82.0, lon: 0.0 }]
  },
  {
    id: 'tethys', name: 'Tethys', icon: '🌑', group: 'moon', type: 'Moon (Saturn)',
    parent: 'saturn', radiusKm: 531.1, tiltDeg: 0, rotHours: 45.31,
    color: '#dbe4ee', palette: ['#d1dbe6', '#8d99a6', '#eff6ff'],
    moonOrbit: { aKm: 294619, e: 0.0001, i: 1.12, node: 259, argPeri: 45, M0: 140, periodDays: 1.887802 },
    summary: 'Water-ice moon featuring Odysseus crater and the 2,000 km Ithaca Chasma canyon.'
  },
  {
    id: 'dione', name: 'Dione', icon: '🌑', group: 'moon', type: 'Moon (Saturn)',
    parent: 'saturn', radiusKm: 561.4, tiltDeg: 0, rotHours: 65.69,
    color: '#d4dce6', palette: ['#c7d0db', '#7d8794', '#eef2f7'],
    moonOrbit: { aKm: 377396, e: 0.0022, i: 0.019, node: 290, argPeri: 284, M0: 210, periodDays: 2.736915 },
    summary: 'Bright wispy ice cliffs (chasmata) across its trailing hemisphere.'
  },
  {
    id: 'rhea', name: 'Rhea', icon: '🌑', group: 'moon', type: 'Moon (Saturn)',
    parent: 'saturn', radiusKm: 763.8, tiltDeg: 0, rotHours: 108.43,
    color: '#cbd2da', palette: ['#bcc4cc', '#777f87', '#e5eaef'],
    moonOrbit: { aKm: 527108, e: 0.0013, i: 0.345, node: 351, argPeri: 241, M0: 275, periodDays: 4.518212 },
    summary: 'Saturn\'s second-largest moon; heavily cratered icy surface.'
  },
  {
    id: 'titan', name: 'Titan', icon: '🟠', group: 'moon', type: 'Moon (Saturn)',
    parent: 'saturn', radiusKm: 2574.7, tiltDeg: 0.3, rotHours: 382.68,
    color: '#f59e0b', palette: ['#e89c31', '#b45309', '#fcd34d'], atmoColor: '#f59e0b',
    moonOrbit: { aKm: 1221870, e: 0.0288, i: 0.348, node: 28.0, argPeri: 180.5, M0: 45, periodDays: 15.945421 },
    summary: 'Dense golden nitrogen atmosphere and surface liquid methane/ethane seas (Huygens landing site).',
    landmarks: [{ name: 'Kraken Mare (Methane Sea)', lat: 68.0, lon: -50.0 }, { name: 'Huygens Landing Site', lat: -10.2, lon: 167.6 }]
  },
  {
    id: 'hyperion', name: 'Hyperion', icon: '🪨', group: 'moon', type: 'Moon (Saturn)',
    parent: 'saturn', radiusKm: 135.0, tiltDeg: 0, rotHours: 120.0, shapeScale: [1.32, 0.96, 0.78],
    color: '#b8a996', palette: ['#a69580', '#695c4d', '#cfc1ae'],
    moonOrbit: { aKm: 1481009, e: 0.123, i: 0.43, node: 145, argPeri: 210, M0: 160, periodDays: 21.27661 },
    summary: 'Sponge-like porous ice body in chaotic tumbling rotation.'
  },
  {
    id: 'iapetus', name: 'Iapetus', icon: '🌗', group: 'moon', type: 'Moon (Saturn)',
    parent: 'saturn', radiusKm: 734.5, tiltDeg: 0, rotHours: 1903.7,
    color: '#b8b0a4', palette: ['#e5e7eb', '#3f352c', '#9ca3af'],
    moonOrbit: { aKm: 3560820, e: 0.0286, i: 15.47, node: 81.1, argPeri: 271.6, M0: 320, periodDays: 79.3215 },
    summary: 'Dramatic two-tone dark/bright hemispheres and a 20 km tall equatorial mountain ridge.'
  },
  {
    id: 'phoebe', name: 'Phoebe', icon: '🌑', group: 'moon', type: 'Retrograde Moon (Saturn)',
    parent: 'saturn', radiusKm: 106.5, tiltDeg: 0, rotHours: 9.27,
    color: '#6b7280', palette: ['#525866', '#2e323b', '#878f9e'],
    moonOrbit: { aKm: 12952000, e: 0.163, i: 175.2, node: 245, argPeri: 340, M0: 90, periodDays: 550.56, ecliptic: true },
    summary: 'Retrograde outer captured Kuiper Belt object orbiting Saturn every 550 days.'
  },

  // ================= ICE GIANTS & MOONS =================
  {
    id: 'uranus', name: 'Uranus', icon: '⛢', group: 'planet', type: 'Ice Giant (28 Moons)',
    parent: 'sun', radiusKm: 25362, tiltDeg: 97.77, rotHours: -17.24,
    color: '#7dd3fc', palette: ['#99e2f2', '#5ec2d9', '#c7f2fa'], banded: true, atmoColor: '#67e8f9',
    rings: { innerMult: 1.50, outerMult: 2.02, color: '#94a3b8', opacity: 0.32 },
    orbit: { a: 19.18916464, e: 0.04725744, i: 0.77263783, L0: 313.23810451, wBar: 170.95427630, node: 74.01692503, LRate: 428.48202785 },
    summary: 'Ice giant (19.19 AU) rolling on its side (97.77° axial tilt) with dark narrow rings & 28 moons.'
  },
  {
    id: 'miranda', name: 'Miranda', icon: '🌑', group: 'moon', type: 'Moon (Uranus)',
    parent: 'uranus', radiusKm: 235.8, tiltDeg: 0, rotHours: 33.92,
    color: '#cbd5e1', palette: ['#bcc6d1', '#6e7782', '#e2e8f0'],
    moonOrbit: { aKm: 129390, e: 0.0013, i: 4.23, node: 326, argPeri: 68, M0: 25, periodDays: 1.413479 },
    summary: 'Features Verona Rupes—the tallest known cliff in the Solar System (~20 km high).'
  },
  {
    id: 'ariel', name: 'Ariel', icon: '🌑', group: 'moon', type: 'Moon (Uranus)',
    parent: 'uranus', radiusKm: 578.9, tiltDeg: 0, rotHours: 60.49,
    color: '#d1dce6', palette: ['#c5d1dc', '#7d8894', '#e8eff5'],
    moonOrbit: { aKm: 191020, e: 0.0012, i: 0.26, node: 22, argPeri: 115, M0: 110, periodDays: 2.520379 },
    summary: 'Brightest Uranian moon with extensive tectonic rift valleys (chasmata).'
  },
  {
    id: 'umbriel', name: 'Umbriel', icon: '🌑', group: 'moon', type: 'Moon (Uranus)',
    parent: 'uranus', radiusKm: 584.7, tiltDeg: 0, rotHours: 99.46,
    color: '#7c8591', palette: ['#6b7480', '#3d434d', '#98a1ad'],
    moonOrbit: { aKm: 266000, e: 0.0039, i: 0.13, node: 33, argPeri: 84, M0: 200, periodDays: 4.144177 },
    summary: 'Darkest major Uranian moon with the bright Wunda crater ring.'
  },
  {
    id: 'titania', name: 'Titania', icon: '🌕', group: 'moon', type: 'Moon (Uranus)',
    parent: 'uranus', radiusKm: 788.4, tiltDeg: 0, rotHours: 208.94,
    color: '#c2bab2', palette: ['#b5ada5', '#6e665f', '#dad3cc'],
    moonOrbit: { aKm: 435910, e: 0.0011, i: 0.34, node: 99, argPeri: 284, M0: 280, periodDays: 8.705872 },
    summary: 'Largest moon of Uranus; cut by the 1,500 km Messina Chasmata fault system.'
  },
  {
    id: 'oberon', name: 'Oberon', icon: '🌕', group: 'moon', type: 'Moon (Uranus)',
    parent: 'uranus', radiusKm: 761.4, tiltDeg: 0, rotHours: 323.12,
    color: '#a89f99', palette: ['#998f89', '#59514c', '#c4bbb5'],
    moonOrbit: { aKm: 583520, e: 0.0014, i: 0.06, node: 279, argPeri: 104, M0: 35, periodDays: 13.463234 },
    summary: 'Outermost major Uranian moon; dark-floored Hamlet crater & 11 km limb mountain.'
  },

  {
    id: 'neptune', name: 'Neptune', icon: '♆', group: 'planet', type: 'Ice Giant (16 Moons)',
    parent: 'sun', radiusKm: 24622, tiltDeg: 28.32, rotHours: 16.11,
    color: '#3b82f6', palette: ['#2563eb', '#1d4ed8', '#60a5fa'], banded: true, atmoColor: '#3b82f6',
    rings: { innerMult: 1.69, outerMult: 2.54, color: '#60a5fa', opacity: 0.22 },
    orbit: { a: 30.06992276, e: 0.00859048, i: 1.77004347, L0: -55.12002969, wBar: 44.96476227, node: 131.78422574, LRate: 218.45945325 },
    summary: 'Outermost major planet (30.07 AU); supersonic methane winds (2,100 km/h) & faint Adams ring arcs.'
  },
  {
    id: 'proteus', name: 'Proteus', icon: '🌑', group: 'moon', type: 'Moon (Neptune)',
    parent: 'neptune', radiusKm: 210.0, tiltDeg: 0, rotHours: 26.93, shapeScale: [1.08, 0.98, 0.94],
    color: '#7e8691', palette: ['#6b737e', '#40464f', '#9ba3ae'],
    moonOrbit: { aKm: 117647, e: 0.0005, i: 0.52, node: 14, argPeri: 120, M0: 75, periodDays: 1.122315 },
    summary: 'Largest non-spherical moon in the Solar System; dark Pharos crater.'
  },
  {
    id: 'triton', name: 'Triton', icon: '❄️', group: 'moon', type: 'Retrograde Moon (Neptune)',
    parent: 'neptune', radiusKm: 1353.4, tiltDeg: 0, rotHours: -141.05,
    color: '#e5d4ce', palette: ['#dfc9c0', '#9e857c', '#f5ebe6'],
    moonOrbit: { aKm: 354759, e: 0.000016, i: 156.885, node: 177.6, argPeri: 220, M0: 210, periodDays: 5.876854 },
    summary: 'Captured Kuiper Belt world in a retrograde orbit with active nitrogen geysers & cantaloupe terrain.'
  },
  {
    id: 'nereid', name: 'Nereid', icon: '🌑', group: 'moon', type: 'Eccentric Moon (Neptune)',
    parent: 'neptune', radiusKm: 178.5, tiltDeg: 0, rotHours: 11.59,
    color: '#94a3b8', palette: ['#8290a3', '#4e5866', '#b8c4d4'],
    moonOrbit: { aKm: 5513818, e: 0.7507, i: 7.23, node: 334, argPeri: 290, M0: 140, periodDays: 360.136, ecliptic: true },
    summary: 'Extreme eccentricity (e=0.75) outer moon swinging from 1.4M to 9.6M km around Neptune.'
  },

  // ================= KUIPER BELT OBJECTS (KBOs), DWARFS & COMETS =================
  {
    id: 'pluto', name: 'Pluto', icon: '⯓', group: 'kbo', type: 'Kuiper Belt Dwarf Planet',
    parent: 'sun', radiusKm: 1188.3, tiltDeg: 122.53, rotHours: -153.29,
    color: '#d9b89c', palette: ['#d8b89b', '#7c4832', '#f5ece4'],
    orbit: { a: 39.482, e: 0.2488, i: 17.16, M0: 14.96, w: 113.83, node: 110.299, periodYr: 247.94 },
    summary: 'Largest KBO by volume (39.5 AU avg); nitrogen-ice heart Tombaugh Regio (New Horizons 2015 flyby).',
    landmarks: [{ name: 'Sputnik Planitia (Heart)', lat: 25.0, lon: 175.0 }, { name: 'Cthulhu Macula', lat: -5.0, lon: 90.0 }]
  },
  {
    id: 'charon', name: 'Charon', icon: '🌑', group: 'moon', type: 'Binary Moon (Pluto)',
    parent: 'pluto', radiusKm: 606.0, tiltDeg: 0, rotHours: 153.29,
    color: '#b8b2ab', palette: ['#a8a29e', '#6e4c41', '#d6d3d1'],
    moonOrbit: { aKm: 19591, e: 0.0002, i: 0.08, node: 223, argPeri: 0, M0: 40, periodDays: 6.38723 },
    summary: 'Half Pluto\'s diameter; mutually tidally locked binary companion with reddish Mordor Macula pole.'
  },
  {
    id: 'orcus', name: '90482 Orcus', icon: '❄️', group: 'kbo', type: 'Plutino KBO',
    parent: 'sun', radiusKm: 458.0, tiltDeg: 0, rotHours: 13.19,
    color: '#a5b4fc', palette: ['#94a3b8', '#475569', '#cbd5e1'],
    orbit: { a: 39.174, e: 0.2270, i: 20.59, M0: 165.0, w: 72.3, node: 268.8, periodYr: 245.18 },
    summary: 'Anti-Pluto: shares Pluto\'s 2:3 Neptune resonance on the opposite phase (~48 AU in 2026).'
  },
  {
    id: 'haumea', name: '136108 Haumea', icon: '🥚', group: 'kbo', type: 'Kuiper Belt Dwarf Planet',
    parent: 'sun', radiusKm: 780.0, tiltDeg: 28, rotHours: 3.915, shapeScale: [1.36, 0.72, 1.05],
    color: '#e2e8f0', palette: ['#f1f5f9', '#94a3b8', '#cbd5e1'],
    rings: { innerMult: 2.75, outerMult: 3.05, color: '#cbd5e1', opacity: 0.40 },
    orbit: { a: 43.116, e: 0.1964, i: 28.21, M0: 205.0, w: 239.0, node: 122.2, periodYr: 283.12 },
    summary: 'Fast-spinning (3.9 hr) ellipsoidal KBO dwarf planet with a crystalline water-ice surface & narrow ring.'
  },
  {
    id: 'quaoar', name: '50000 Quaoar', icon: '❄️', group: 'kbo', type: 'Classical KBO',
    parent: 'sun', radiusKm: 555.0, tiltDeg: 14, rotHours: 17.68,
    color: '#d49a7e', palette: ['#b87d63', '#6e4332', '#e0b39d'],
    rings: { innerMult: 6.5, outerMult: 7.4, color: '#d49a7e', opacity: 0.30 },
    orbit: { a: 43.694, e: 0.0396, i: 7.99, M0: 270.0, w: 147.5, node: 188.9, periodYr: 288.84 },
    summary: 'Classical Kuiper Belt dwarf planet candidate possessing dense rings beyond its Roche limit.'
  },
  {
    id: 'arrokoth', name: '486958 Arrokoth', icon: '🥜', group: 'kbo', type: 'Cold Classical KBO',
    parent: 'sun', radiusKm: 18.0, tiltDeg: 98, rotHours: 15.92, bilobed: true,
    color: '#c46a4b', palette: ['#b55a3c', '#73321e', '#de8668'],
    orbit: { a: 44.581, e: 0.0417, i: 2.45, M0: 310.0, w: 174.4, node: 158.9, periodYr: 297.65 },
    summary: 'Primordial reddish bilobed contact binary (36 km long) explored up close by New Horizons in 2019.'
  },
  {
    id: 'makemake', name: '136472 Makemake', icon: '🔴', group: 'kbo', type: 'Kuiper Belt Dwarf Planet',
    parent: 'sun', radiusKm: 715.0, tiltDeg: 29, rotHours: 22.83,
    color: '#d98a6c', palette: ['#cc7a5c', '#82412c', '#eba991'],
    orbit: { a: 45.430, e: 0.1613, i: 28.98, M0: 152.0, w: 294.8, node: 79.6, periodYr: 306.22 },
    summary: 'Second-brightest Kuiper Belt object; reddish methane-ethane frost surface (~52.7 AU in 2026).'
  },
  {
    id: 'gonggong', name: '225088 Gonggong', icon: '🔴', group: 'kbo', type: 'Scattered-Disk KBO',
    parent: 'sun', radiusKm: 615.0, tiltDeg: 0, rotHours: 22.4,
    color: '#c95f49', palette: ['#b54d38', '#6b2518', '#e3806b'],
    orbit: { a: 67.485, e: 0.500, i: 30.74, M0: 105.0, w: 207.7, node: 336.9, periodYr: 554.4 },
    summary: 'Deep-red scattered-disk dwarf planet candidate in a 3:10 Neptune resonance (~89.5 AU in 2026).'
  },
  {
    id: 'eris', name: '136199 Eris', icon: '❄️', group: 'kbo', type: 'Scattered-Disk Dwarf Planet',
    parent: 'sun', radiusKm: 1163.0, tiltDeg: 78, rotHours: 25.9,
    color: '#f1f5f9', palette: ['#f8fafc', '#cbd5e1', '#94a3b8'],
    orbit: { a: 67.864, e: 0.4361, i: 44.04, M0: 194.8, w: 151.6, node: 35.95, periodYr: 559.0 },
    summary: 'Most massive known dwarf planet (27% more massive than Pluto); ultra-bright methane ice at ~95.5 AU!'
  },
  {
    id: 'dysnomia', name: 'Dysnomia', icon: '🌑', group: 'moon', type: 'Moon (Eris)',
    parent: 'eris', radiusKm: 350.0, tiltDeg: 0, rotHours: 378.8,
    color: '#64748b', palette: ['#525e70', '#2b323d', '#8695ab'],
    moonOrbit: { aKm: 37273, e: 0.006, i: 45, node: 139, argPeri: 180, M0: 50, periodDays: 15.786 },
    summary: 'Dark icy moon of Eris (15.8-day circular orbit).'
  },
  {
    id: 'sedna', name: '90377 Sedna', icon: '🟣', group: 'kbo', type: 'Detached Sednoid (Inner Oort)',
    parent: 'sun', radiusKm: 498.0, tiltDeg: 0, rotHours: 10.27,
    color: '#c04848', palette: ['#a83838', '#5e1a1a', '#db6b6b'],
    orbit: { a: 506.0, e: 0.8496, i: 11.93, M0: 357.58, w: 311.3, node: 144.2, periodYr: 11390.0 },
    summary: 'Extreme detached sednoid (~83 AU in 2026) inbound toward its 76 AU perihelion in 2076 (11,400 yr orbit!).'
  },
  {
    id: 'halley', name: '1P/Halley', icon: '☄️', group: 'kbo', type: 'Periodic Comet',
    parent: 'sun', radiusKm: 5.5, tiltDeg: 0, rotHours: 52.8, shapeScale: [1.6, 0.8, 0.8],
    color: '#38bdf8', palette: ['#94a3b8', '#334155', '#e0f2fe'],
    orbit: { a: 17.834, e: 0.96714, i: 162.26, M0: 66.44, w: 111.33, node: 58.42, periodYr: 75.32 },
    summary: 'Famous retrograde periodic comet; passed aphelion (~35.1 AU) in Dec 2023, returning to inner system in 2061.'
  },

  // ================= INTERSTELLAR DEEP-SPACE PROBES (2026 -> 2036+) =================
  {
    id: 'new_horizons', name: 'New Horizons', icon: '🛰️', group: 'probe', type: 'NASA Kuiper Belt Probe',
    parent: 'sun', radiusKm: 0.002, isSpacecraft: true, color: '#facc15',
    probe: { epochYear: 2026.0, r0Au: 63.5, vAuPerYr: 2.88, eclLonDeg: 291.0, eclLatDeg: 2.2, launchYear: 2006 },
    summary: 'Explored Pluto (2015) & Arrokoth (2019). Outbound at 13.6 km/s (~66 AU in 2026 → ~95 AU by 2036, nearing Termination Shock!).'
  },
  {
    id: 'pioneer_11', name: 'Pioneer 11', icon: '🛰️', group: 'probe', type: 'NASA Interstellar Probe',
    parent: 'sun', radiusKm: 0.002, isSpacecraft: true, color: '#fb923c',
    probe: { epochYear: 2026.0, r0Au: 117.5, vAuPerYr: 2.37, eclLonDeg: 288.4, eclLatDeg: 16.6, launchYear: 1973 },
    summary: 'First Saturn flyby (1979). Outbound at 11.2 km/s (~120 AU in 2026 → ~143 AU by 2036, crossing Heliopause).'
  },
  {
    id: 'pioneer_10', name: 'Pioneer 10', icon: '🛰️', group: 'probe', type: 'NASA Interstellar Probe',
    parent: 'sun', radiusKm: 0.002, isSpacecraft: true, color: '#f472b6',
    probe: { epochYear: 2026.0, r0Au: 139.6, vAuPerYr: 2.51, eclLonDeg: 79.8, eclLatDeg: 3.1, launchYear: 1972 },
    summary: 'First Jupiter flyby (1973). Heading toward Aldebaran at 11.9 km/s (~142 AU in 2026 → ~167 AU by 2036).'
  },
  {
    id: 'voyager_2', name: 'Voyager 2', icon: '🛰️', group: 'probe', type: 'NASA Interstellar Probe (Active)',
    parent: 'sun', radiusKm: 0.003, isSpacecraft: true, color: '#38bdf8',
    probe: { epochYear: 2026.0, r0Au: 141.7, vAuPerYr: 3.24, eclLonDeg: 289.2, eclLatDeg: -34.0, launchYear: 1977 },
    summary: 'Grand Tour of Jupiter, Saturn, Uranus & Neptune. Entered interstellar space in 2018 (~145 AU in 2026 → ~177 AU by 2036).'
  },
  {
    id: 'voyager_1', name: 'Voyager 1', icon: '🛰️', group: 'probe', type: 'NASA Interstellar Probe (Active)',
    parent: 'sun', radiusKm: 0.003, isSpacecraft: true, color: '#4ade80',
    probe: { epochYear: 2026.0, r0Au: 169.5, vAuPerYr: 3.57, eclLonDeg: 255.1, eclLatDeg: 34.9, launchYear: 1977 },
    summary: 'Farthest human-made object. Entered interstellar space in 2012 (~173 AU in 2026 → ~208 AU by 2036, >28.8 light-hours away!).'
  }
];

export const CATALOG_BY_ID = new Map(SOLAR_CATALOG.map((b) => [b.id, b]));
export const CHILDREN_BY_PARENT = new Map();
for (const b of SOLAR_CATALOG) {
  if (!b.parent) continue;
  if (!CHILDREN_BY_PARENT.has(b.parent)) CHILDREN_BY_PARENT.set(b.parent, []);
  CHILDREN_BY_PARENT.get(b.parent).push(b);
}
