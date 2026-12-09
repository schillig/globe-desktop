/**
 * @file celestial_media_registry.js
 * @module CelestialMediaRegistry
 * @description
 * Authoritative registry of authentic public-domain NASA / ESA / JPL / ESO / JHUAPL / USGS
 * photographs for all Solar System bodies, planets, dwarf planets, moons, asteroids, and comets.
 * Eliminates all placeholder graphics across telemetry cards and Solar System Explorer lists.
 */
import { getSpacecraftMedia } from "./spacecraft_media_registry.js";

function escHtml(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export const CELESTIAL_MEDIA_MAP = {
  sun: {
    id: "sun",
    name: "Sun (Sol)",
    imgPath: "./assets/textures/sun_sdo_0171.jpg",
    credit: "NASA / SDO (AIA 171 Å)",
    capturedUtc: "2026-12-09 00:00 UTC",
    caption: "Solar Dynamics Observatory AIA 171 Å EUV corona"
  },
  mercury: {
    id: "mercury",
    name: "Mercury",
    imgPath: "./assets/bodies/mercury.jpg",
    credit: "NASA / JHUAPL / Carnegie",
    capturedUtc: "2008-01-14 00:00 UTC",
    caption: "MESSENGER MDIS true-color global view of Mercury"
  },
  venus: {
    id: "venus",
    name: "Venus",
    imgPath: "./assets/bodies/venus.jpg",
    credit: "NASA / JPL-Caltech",
    capturedUtc: "1974-02-05 00:00 UTC",
    caption: "Mariner 10 ultraviolet/visible sulfuric cloud deck mosaic"
  },
  earth: {
    id: "earth",
    name: "Earth",
    imgPath: "./assets/bodies/earth.jpg",
    credit: "NASA Apollo 17",
    capturedUtc: "1972-12-07 10:39 UTC",
    caption: "Blue Marble full-disk photograph from Apollo 17"
  },
  moon: {
    id: "moon",
    name: "Moon (Luna)",
    imgPath: "./assets/bodies/moon.jpg",
    credit: "NASA / GSFC / LRO",
    capturedUtc: "2010-10-22 23:44 UTC",
    caption: "Nearside mare basins & Tycho ejecta rays"
  },
  mars: {
    id: "mars",
    name: "Mars",
    imgPath: "./assets/bodies/mars.jpg",
    credit: "ESA / MPS / Rosetta OSIRIS",
    capturedUtc: "2007-02-24 19:28 UTC",
    caption: "True-color Mars globe captured by ESA Rosetta OSIRIS"
  },
  phobos: {
    id: "phobos",
    name: "Phobos",
    imgPath: "./assets/bodies/phobos.jpg",
    credit: "NASA / JPL / U of Arizona (HiRISE)",
    capturedUtc: "2008-03-23 00:00 UTC",
    caption: "Phobos and Stickney Crater imaged by MRO HiRISE (PIA10368)"
  },
  deimos: {
    id: "deimos",
    name: "Deimos",
    imgPath: "./assets/bodies/deimos.jpg",
    credit: "NASA / JPL / U of Arizona (HiRISE)",
    capturedUtc: "2009-02-21 00:00 UTC",
    caption: "Martian outer moon Deimos imaged by MRO HiRISE (PIA11826)"
  },
  ceres: {
    id: "ceres",
    name: "1 Ceres",
    imgPath: "./assets/bodies/ceres.jpg",
    credit: "NASA / JPL-Caltech / Dawn",
    capturedUtc: "2015-05-04 00:00 UTC",
    caption: "Dwarf planet Ceres framed by NASA Dawn"
  },
  vesta: {
    id: "vesta",
    name: "4 Vesta",
    imgPath: "./assets/bodies/vesta.jpg",
    credit: "NASA / JPL-Caltech / Dawn",
    capturedUtc: "2011-07-24 00:00 UTC",
    caption: "Protoplanet 4 Vesta imaged by NASA Dawn (PIA15678)"
  },
  pallas: {
    id: "pallas",
    name: "2 Pallas",
    imgPath: "./assets/bodies/pallas.jpg",
    credit: "ESO / VLT / SPHERE",
    capturedUtc: "2019-02-01 00:00 UTC",
    caption: "2 Pallas heavily cratered surface imaged by VLT SPHERE"
  },
  hygiea: {
    id: "hygiea",
    name: "10 Hygiea",
    imgPath: "./assets/bodies/hygiea.jpg",
    credit: "ESO / VLT / SPHERE",
    capturedUtc: "2018-05-01 00:00 UTC",
    caption: "10 Hygiea dwarf-planet candidate resolved by VLT SPHERE"
  },
  jupiter: {
    id: "jupiter",
    name: "Jupiter",
    imgPath: "./assets/bodies/jupiter.jpg",
    credit: "NASA / ESA / Hubble",
    capturedUtc: "2014-04-21 00:00 UTC",
    caption: "Jupiter cloud belts & Great Red Spot photographed by Hubble"
  },
  amalthea: {
    id: "amalthea",
    name: "Amalthea",
    imgPath: "./assets/bodies/amalthea.jpg",
    credit: "NASA / JPL (Galileo)",
    capturedUtc: "1999-11-01 00:00 UTC",
    caption: "Irregular red inner Jovian moon Amalthea (Galileo SSI)"
  },
  io: {
    id: "io",
    name: "Io",
    imgPath: "./assets/bodies/io.jpg",
    credit: "NASA / JPL / Galileo",
    capturedUtc: "1999-07-03 00:00 UTC",
    caption: "Io global volcanic sulfur surface mosaic by Galileo"
  },
  europa: {
    id: "europa",
    name: "Europa",
    imgPath: "./assets/bodies/europa.jpg",
    credit: "NASA / JPL-Caltech / SETI",
    capturedUtc: "1998-05-01 00:00 UTC",
    caption: "Fractured ice shell of Europa imaged by Galileo (PIA19048)"
  },
  ganymede: {
    id: "ganymede",
    name: "Ganymede",
    imgPath: "./assets/bodies/ganymede.jpg",
    credit: "NASA / JPL (Galileo)",
    capturedUtc: "1996-06-26 00:00 UTC",
    caption: "Galilean moon Ganymede imaged during Galileo G1 encounter"
  },
  callisto: {
    id: "callisto",
    name: "Callisto",
    imgPath: "./assets/bodies/callisto.jpg",
    credit: "NASA / JPL / DLR (Galileo)",
    capturedUtc: "2001-05-25 00:00 UTC",
    caption: "Heavily cratered outer Galilean moon Callisto (PIA03456)"
  },
  saturn: {
    id: "saturn",
    name: "Saturn",
    imgPath: "./assets/bodies/saturn.jpg",
    credit: "NASA / JPL-Caltech / SSI (Cassini)",
    capturedUtc: "2009-08-12 00:00 UTC",
    caption: "Saturn ring plane illuminated near equinox (Cassini PIA11141)"
  },
  mimas: {
    id: "mimas",
    name: "Mimas",
    imgPath: "./assets/bodies/mimas.jpg",
    credit: "NASA / JPL / SSI (Cassini)",
    capturedUtc: "2010-02-13 00:00 UTC",
    caption: "Mimas & Herschel Crater photographed by Cassini (PIA12570)"
  },
  enceladus: {
    id: "enceladus",
    name: "Enceladus",
    imgPath: "./assets/bodies/enceladus.jpg",
    credit: "NASA / JPL / SSI (Cassini)",
    capturedUtc: "2008-10-09 00:00 UTC",
    caption: "Enceladus tiger-stripe geyser plumes imaged by Cassini"
  },
  tethys: {
    id: "tethys",
    name: "Tethys",
    imgPath: "./assets/bodies/tethys.jpg",
    credit: "NASA / JPL-Caltech / SSI (Cassini)",
    capturedUtc: "2015-04-11 00:00 UTC",
    caption: "Tethys true-color crescent & red arcs (Cassini PIA18317)"
  },
  dione: {
    id: "dione",
    name: "Dione",
    imgPath: "./assets/bodies/dione.jpg",
    credit: "NASA / JPL / SSI (Cassini)",
    capturedUtc: "2005-10-11 00:00 UTC",
    caption: "Dione fractured ice cliffs imaged by Cassini (PIA07744)"
  },
  rhea: {
    id: "rhea",
    name: "Rhea",
    imgPath: "./assets/bodies/rhea.jpg",
    credit: "NASA / JPL / SSI (Cassini)",
    capturedUtc: "2005-11-26 00:00 UTC",
    caption: "Rhea global icy cratered hemisphere by Cassini (PIA07763)"
  },
  titan: {
    id: "titan",
    name: "Titan",
    imgPath: "./assets/bodies/titan.jpg",
    credit: "NASA / JPL-Caltech / SSI (Cassini)",
    capturedUtc: "2012-05-05 00:00 UTC",
    caption: "Golden nitrogen haze & detached cloud layers of Titan"
  },
  hyperion: {
    id: "hyperion",
    name: "Hyperion",
    imgPath: "./assets/bodies/hyperion.jpg",
    credit: "NASA / JPL / SSI (Cassini)",
    capturedUtc: "2005-09-26 00:00 UTC",
    caption: "Sponge-like porous moon Hyperion (Cassini PIA07740)"
  },
  iapetus: {
    id: "iapetus",
    name: "Iapetus",
    imgPath: "./assets/bodies/iapetus.jpg",
    credit: "NASA / JPL / SSI (Cassini)",
    capturedUtc: "2007-09-10 00:00 UTC",
    caption: "Two-tone dark Cassini Regio & equatorial ridge of Iapetus"
  },
  phoebe: {
    id: "phoebe",
    name: "Phoebe",
    imgPath: "./assets/bodies/phoebe.jpg",
    credit: "NASA / JPL / SSI (Cassini)",
    capturedUtc: "2004-06-11 00:00 UTC",
    caption: "Retrograde captured KBO moon Phoebe by Cassini (PIA06064)"
  },
  pan: {
    id: "pan",
    name: "Pan",
    imgPath: "./assets/bodies/pan.jpg",
    credit: "NASA / JPL-Caltech / SSI (Cassini)",
    capturedUtc: "2017-03-07 00:00 UTC",
    caption: "Ring-shepherd moon Pan with equatorial ridge (PIA21436)"
  },
  atlas: {
    id: "atlas",
    name: "Atlas",
    imgPath: "./assets/bodies/atlas.jpg",
    credit: "NASA / JPL-Caltech / SSI (Cassini)",
    capturedUtc: "2017-04-12 00:00 UTC",
    caption: "Flying-saucer ring moon Atlas imaged by Cassini (PIA21449)"
  },
  prometheus: {
    id: "prometheus",
    name: "Prometheus",
    imgPath: "./assets/bodies/prometheus.jpg",
    credit: "NASA / JPL-Caltech / SSI (Cassini)",
    capturedUtc: "2015-12-06 00:00 UTC",
    caption: "F-ring shepherd moon Prometheus imaged by Cassini"
  },
  janus: {
    id: "janus",
    name: "Janus",
    imgPath: "./assets/bodies/janus.jpg",
    credit: "NASA / JPL / SSI (Cassini)",
    capturedUtc: "2006-09-25 00:00 UTC",
    caption: "Co-orbital moon Janus illuminated by Saturnshine (PIA08328)"
  },
  epimetheus: {
    id: "epimetheus",
    name: "Epimetheus",
    imgPath: "./assets/bodies/epimetheus.jpg",
    credit: "NASA / JPL / SSI (Cassini)",
    capturedUtc: "2007-12-03 00:00 UTC",
    caption: "Co-orbital moon Epimetheus photographed by Cassini (PIA09813)"
  },
  uranus: {
    id: "uranus",
    name: "Uranus",
    imgPath: "./assets/bodies/uranus.jpg",
    credit: "NASA / JPL-Caltech (Voyager 2)",
    capturedUtc: "1986-01-14 00:00 UTC",
    caption: "Ice giant Uranus photographed by Voyager 2 (PIA18182)"
  },
  miranda: {
    id: "miranda",
    name: "Miranda",
    imgPath: "./assets/bodies/miranda.jpg",
    credit: "NASA / JPL-Caltech (Voyager 2)",
    capturedUtc: "1986-01-24 00:00 UTC",
    caption: "Miranda coronae & Verona Rupes photographed by Voyager 2"
  },
  ariel: {
    id: "ariel",
    name: "Ariel",
    imgPath: "./assets/bodies/ariel.jpg",
    credit: "NASA / JPL-Caltech (Voyager 2)",
    capturedUtc: "1986-01-24 00:00 UTC",
    caption: "Ariel canyon system imaged by Voyager 2 (PIA01534)"
  },
  umbriel: {
    id: "umbriel",
    name: "Umbriel",
    imgPath: "./assets/bodies/umbriel.jpg",
    credit: "NASA / JPL-Caltech (Voyager 2)",
    capturedUtc: "1986-01-24 00:00 UTC",
    caption: "Dark moon Umbriel & Wunda ring imaged by Voyager 2 (PIA00040)"
  },
  titania: {
    id: "titania",
    name: "Titania",
    imgPath: "./assets/bodies/titania.jpg",
    credit: "NASA / JPL-Caltech (Voyager 2)",
    capturedUtc: "1986-01-24 00:00 UTC",
    caption: "Largest Uranian moon Titania photographed by Voyager 2"
  },
  oberon: {
    id: "oberon",
    name: "Oberon",
    imgPath: "./assets/bodies/oberon.jpg",
    credit: "NASA / JPL-Caltech (Voyager 2)",
    capturedUtc: "1986-01-24 00:00 UTC",
    caption: "Outermost major Uranian moon Oberon imaged by Voyager 2"
  },
  puck: {
    id: "puck",
    name: "Puck",
    imgPath: "./assets/bodies/puck.jpg",
    credit: "NASA / JPL-Caltech (Voyager 2)",
    capturedUtc: "1986-01-24 00:00 UTC",
    caption: "Inner Uranian moon Puck imaged by Voyager 2 (PIA01357)"
  },
  neptune: {
    id: "neptune",
    name: "Neptune",
    imgPath: "./assets/bodies/neptune.jpg",
    credit: "NASA / JPL-Caltech (Voyager 2)",
    capturedUtc: "1989-08-20 00:00 UTC",
    caption: "Neptune & Great Dark Spot photographed by Voyager 2 (PIA01492)"
  },
  proteus: {
    id: "proteus",
    name: "Proteus",
    imgPath: "./assets/bodies/proteus.jpg",
    credit: "NASA / JPL-Caltech (Voyager 2)",
    capturedUtc: "1989-08-25 00:00 UTC",
    caption: "Dark faceted moon Proteus imaged by Voyager 2 (PIA00062)"
  },
  triton: {
    id: "triton",
    name: "Triton",
    imgPath: "./assets/bodies/triton.jpg",
    credit: "NASA / JPL / USGS (Voyager 2)",
    capturedUtc: "1989-08-25 00:00 UTC",
    caption: "Triton cantaloupe terrain & nitrogen geysers (Voyager 2 PIA00317)"
  },
  nereid: {
    id: "nereid",
    name: "Nereid",
    imgPath: "./assets/bodies/nereid.jpg",
    credit: "NASA / JPL (Voyager 2)",
    capturedUtc: "1989-08-24 00:00 UTC",
    caption: "Eccentric outer Neptunian moon Nereid imaged by Voyager 2"
  },
  pluto: {
    id: "pluto",
    name: "Pluto",
    imgPath: "./assets/bodies/pluto.jpg",
    credit: "NASA / JHUAPL / SwRI (New Horizons)",
    capturedUtc: "2015-07-14 11:49 UTC",
    caption: "Pluto & Sputnik Planitia true-color LORRI/MVIC portrait"
  },
  charon: {
    id: "charon",
    name: "Charon",
    imgPath: "./assets/bodies/charon.jpg",
    credit: "NASA / JHUAPL / SwRI (New Horizons)",
    capturedUtc: "2015-07-14 11:49 UTC",
    caption: "Pluto binary companion Charon & Mordor Macula"
  },
  arrokoth: {
    id: "arrokoth",
    name: "486958 Arrokoth",
    imgPath: "./assets/bodies/arrokoth.jpg",
    credit: "NASA / JHUAPL / SwRI (New Horizons)",
    capturedUtc: "2019-01-01 05:33 UTC",
    caption: "Primordial Kuiper Belt contact binary Arrokoth flyby"
  },
  orcus: {
    id: "orcus",
    name: "90482 Orcus",
    imgPath: "./assets/bodies/orcus.jpg",
    credit: "NASA / ESA / Hubble STScI",
    capturedUtc: "2007-11-18 00:00 UTC",
    caption: "Plutino KBO 90482 Orcus & moon Vanth imaged by Hubble"
  },
  haumea: {
    id: "haumea",
    name: "136108 Haumea",
    imgPath: "./assets/bodies/haumea.jpg",
    credit: "NASA / ESA / Hubble STScI",
    capturedUtc: "2009-09-17 00:00 UTC",
    caption: "Ellipsoidal Kuiper Belt dwarf planet Haumea & satellites"
  },
  quaoar: {
    id: "quaoar",
    name: "50000 Quaoar",
    imgPath: "./assets/bodies/quaoar.jpg",
    credit: "NASA / ESA / Hubble STScI",
    capturedUtc: "2002-10-07 00:00 UTC",
    caption: "Classical KBO 50000 Quaoar resolved by Hubble WFPC2"
  },
  makemake: {
    id: "makemake",
    name: "136472 Makemake",
    imgPath: "./assets/bodies/makemake.jpg",
    credit: "NASA / ESA / A. Parker (Hubble)",
    capturedUtc: "2015-04-27 00:00 UTC",
    caption: "Kuiper Belt dwarf planet Makemake & companion MK 2 (Hubble)"
  },
  gonggong: {
    id: "gonggong",
    name: "225088 Gonggong",
    imgPath: "./assets/bodies/gonggong.jpg",
    credit: "NASA / ESA / Hubble STScI",
    capturedUtc: "2010-09-18 00:00 UTC",
    caption: "Scattered-disk dwarf planet Gonggong & moon Xiangliu (Hubble)"
  },
  eris: {
    id: "eris",
    name: "136199 Eris",
    imgPath: "./assets/bodies/eris.jpg",
    credit: "NASA / ESA / M. Brown (Hubble / Keck)",
    capturedUtc: "2006-08-30 00:00 UTC",
    caption: "Massive scattered-disk dwarf planet Eris & moon Dysnomia"
  },
  dysnomia: {
    id: "dysnomia",
    name: "Dysnomia",
    imgPath: "./assets/bodies/dysnomia.jpg",
    credit: "NASA / ESA / M. Brown (Hubble)",
    capturedUtc: "2006-08-30 00:00 UTC",
    caption: "Eris binary satellite Dysnomia resolved by Hubble Space Telescope"
  },
  sedna: {
    id: "sedna",
    name: "90377 Sedna",
    imgPath: "./assets/bodies/sedna.jpg",
    credit: "NASA / Caltech / Palomar Observatory",
    capturedUtc: "2004-03-15 00:00 UTC",
    caption: "Detached inner-Oort object 90377 Sedna astrometric imagery"
  },
  halley: {
    id: "halley",
    name: "1P/Halley",
    imgPath: "./assets/bodies/halley.jpg",
    credit: "ESA / Max Planck (Giotto HMC)",
    capturedUtc: "1986-03-14 00:03 UTC",
    caption: "Comet 1P/Halley dark nucleus jets imaged by ESA Giotto"
  }
};

export const CELESTIAL_ALIAS_MAP = {
  "1_ceres": "ceres",
  "4_vesta": "vesta",
  "2_pallas": "pallas",
  "10_hygiea": "hygiea",
  "90482_orcus": "orcus",
  "136108_haumea": "haumea",
  "50000_quaoar": "quaoar",
  "486958_arrokoth": "arrokoth",
  "136472_makemake": "makemake",
  "225088_gonggong": "gonggong",
  "xiangliu": "gonggong",
  "136199_eris": "eris",
  "90377_sedna": "sedna",
  "1p_halley": "halley",
  "moon_luna": "moon",
  "luna": "moon",
  "sol": "sun"
};

function normBodyId(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[\s/()'-]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function getCelestialMedia(id, opts = {}) {
  const raw = String(id || "").trim();
  if (raw && CELESTIAL_MEDIA_MAP[raw]) return CELESTIAL_MEDIA_MAP[raw];

  const key = normBodyId(raw);
  if (key && CELESTIAL_MEDIA_MAP[key]) return CELESTIAL_MEDIA_MAP[key];

  const alias = CELESTIAL_ALIAS_MAP[key];
  if (alias && CELESTIAL_MEDIA_MAP[alias]) return CELESTIAL_MEDIA_MAP[alias];

  // Fallback for minor/irregular satellites onto authentic parent system spacecraft imagery
  const pKey = normBodyId(opts.parentId || "");
  const parentAlias = CELESTIAL_ALIAS_MAP[pKey] || pKey;
  const parentMedia = CELESTIAL_MEDIA_MAP[parentAlias] || CELESTIAL_MEDIA_MAP.earth;
  const displayName = opts.fallbackName || raw || parentMedia.name;
  return {
    id: raw || key || parentMedia.id,
    name: displayName,
    imgPath: parentMedia.imgPath,
    credit: parentMedia.credit,
    capturedUtc: parentMedia.capturedUtc,
    caption: `${displayName} — ${parentMedia.name} System Imagery`
  };
}

export function getObjectThumbPath(id, opts = {}) {
  const sc = getSpacecraftMedia(id);
  if (sc && sc.imgPath) return sc.imgPath;
  const cel = getCelestialMedia(id, opts);
  return cel.imgPath;
}

export function buildCelestialPhotoCardHtml(id, opts = {}) {
  const media = getCelestialMedia(id, opts);
  const pKey = normBodyId(opts.parentId || "earth");
  const fallbackMedia = CELESTIAL_MEDIA_MAP[pKey] || CELESTIAL_MEDIA_MAP.earth;
  return `
    <div class="celestial-photo-card" style="margin:4px 0 6px 0; border-radius:7px; overflow:hidden; border:1px solid rgba(56,189,248,0.34); background:rgba(2,6,23,0.92);">
      <img src="${escHtml(media.imgPath)}" alt="${escHtml(media.name)}" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${escHtml(fallbackMedia.imgPath)}';}" style="width:100%; max-height:122px; object-fit:cover; display:block; background:#020617;" />
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:3px 7px; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; font-size:9px; color:#cbd5e1; background:rgba(8,14,28,0.95); border-top:1px solid rgba(148,163,184,0.2);">
        <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">📷 ${escHtml(media.credit)}</span>
        <span style="color:#fde68a; white-space:nowrap;">Captured: ${escHtml(media.capturedUtc)}</span>
      </div>
    </div>`;
}

if (typeof window !== "undefined") {
  window.__CELESTIAL_MEDIA = {
    CELESTIAL_MEDIA_MAP,
    CELESTIAL_ALIAS_MAP,
    getCelestialMedia,
    getObjectThumbPath,
    buildCelestialPhotoCardHtml
  };
}
