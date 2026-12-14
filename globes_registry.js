/**
 * @file globes_registry.js
 * @module GlobesRegistry
 * @description
 * Centralized Celestial Object, Spacecraft & Geospatial Layer Registry (`window.__GLOBES_REGISTRY`).
 *
 * Responsibilities:
 * 1. Indexes all solar-system bodies, moons, probes, and Earth/Space toggleable layers into a
 *    passive event-driven singleton (`on`, `off`, `emit`, `search`, `getBreadcrumbs`, `getSections`).
 * 2. Drives Modular UI Shell (`ui_shell_engine.js`) search autocomplete, category rails, and
 *    per-planet context control buttons with zero WebGL render-loop overhead.
 * 3. Enforces the Earth-Anchor Standard (`EARTH_ANCHOR_MODES`):
 *    - DEFAULT SURFACE RULE: Terrestrial, maritime, and surface-bound Earth layers (`surface`)
 *      MUST mount to `earthSurfaceGroup` (`EarthSurfaceAnchorGroup`) and project via
 *      `latLonToVector3(lat, lon, R_BASE_GLOBE + surfaceEpsilon)` so markers stay locked to Earth.
 *    - ALTITUDE-ONLY EXCEPTION: Only airborne (`atmospheric`, e.g. ADS-B, upper air) and
 *      spaceborne (`orbital`, e.g. ISS, CSS, Starlink, NOAA, GOES) layers may use elevated radii
 *      while remaining within Earth's axial tilt / sidereal rotation frame.
 */

export const EARTH_ANCHOR_MODES = Object.freeze({
  SURFACE: 'surface',
  ATMOSPHERIC: 'atmospheric',
  ORBITAL: 'orbital'
});

const objectsMap = new Map();
const layersMap = new Map();
const sectionsMap = new Map();
const listenersMap = new Map();

let initialized = false;

function emit(eventName, payload) {
  const set = listenersMap.get(eventName);
  if (!set || set.size === 0) return;
  for (const fn of set) {
    try {
      fn(payload);
    } catch (err) {
      console.warn(`[REGISTRY] Listener error for "${eventName}":`, err);
    }
  }
}

function on(eventName, handler) {
  if (typeof handler !== 'function') return () => {};
  let set = listenersMap.get(eventName);
  if (!set) {
    set = new Set();
    listenersMap.set(eventName, set);
  }
  set.add(handler);
  return () => off(eventName, handler);
}

function off(eventName, handler) {
  const set = listenersMap.get(eventName);
  if (set) set.delete(handler);
}

function normalizeText(str) {
  return String(str || '').trim().toLowerCase();
}

function clickDomButton(buttonId) {
  const el = document.getElementById(buttonId);
  if (el && typeof el.click === 'function') {
    el.click();
    return true;
  }
  return false;
}

function isDomButtonActive(buttonId) {
  const el = document.getElementById(buttonId);
  if (!el) return false;
  for (const cls of el.classList) {
    if (cls === 'active' || cls.endsWith('-active')) return true;
  }
  return false;
}

// ----------------------------------------------------------------------------
// Core Registration APIs
// ----------------------------------------------------------------------------
export function registerObject(descriptor) {
  if (!descriptor || !descriptor.id) {
    throw new Error('[REGISTRY] registerObject requires a descriptor with a unique id.');
  }
  const id = String(descriptor.id);
  const existing = objectsMap.get(id) || {};
  const merged = {
    id,
    type: descriptor.type || existing.type || 'body',
    name: descriptor.name || existing.name || id,
    parentId: descriptor.parentId !== undefined ? descriptor.parentId : (existing.parentId ?? null),
    icon: descriptor.icon || existing.icon || '•',
    uiContext: descriptor.uiContext || existing.uiContext || 'SPACE_BODY',
    tags: Array.isArray(descriptor.tags) ? descriptor.tags : (existing.tags || []),
    capabilities: { ...(existing.capabilities || {}), ...(descriptor.capabilities || {}) },
    contextControls: Array.isArray(descriptor.contextControls)
      ? descriptor.contextControls
      : (existing.contextControls || []),
    focusHandler: typeof descriptor.focusHandler === 'function'
      ? descriptor.focusHandler
      : (existing.focusHandler || null),
    meta: { ...(existing.meta || {}), ...(descriptor.meta || {}) }
  };
  objectsMap.set(id, merged);
  emit('registry:objectRegistered', merged);
  return merged;
}

export function registerLayer(descriptor) {
  if (!descriptor || !descriptor.id) {
    throw new Error('[REGISTRY] registerLayer requires a descriptor with a unique id.');
  }
  const id = String(descriptor.id);
  const existing = layersMap.get(id) || {};
  const buttonId = descriptor.buttonId || existing.buttonId || null;
  const scope = String(descriptor.scope || existing.scope || 'EARTH').toUpperCase();
  const validModes = new Set(Object.values(EARTH_ANCHOR_MODES));
  const rawAnchorMode = descriptor.anchorMode || existing.anchorMode || (scope === 'EARTH' ? EARTH_ANCHOR_MODES.SURFACE : EARTH_ANCHOR_MODES.ORBITAL);
  const anchorMode = validModes.has(rawAnchorMode) ? rawAnchorMode : EARTH_ANCHOR_MODES.SURFACE;
  const merged = {
    id,
    scope,
    category: descriptor.category || existing.category || 'general',
    label: descriptor.label || existing.label || id,
    icon: descriptor.icon || existing.icon || '•',
    buttonId,
    anchorMode,
    tags: Array.isArray(descriptor.tags) ? descriptor.tags : (existing.tags || []),
    isActive: typeof descriptor.isActive === 'function'
      ? descriptor.isActive
      : (existing.isActive || (() => (buttonId ? isDomButtonActive(buttonId) : false))),
    toggle: typeof descriptor.toggle === 'function'
      ? descriptor.toggle
      : (existing.toggle || (() => (buttonId ? clickDomButton(buttonId) : false))),
    getLastUpdated: typeof descriptor.getLastUpdated === 'function'
      ? descriptor.getLastUpdated
      : (existing.getLastUpdated || (() => null))
  };
  layersMap.set(id, merged);
  emit('registry:layerRegistered', merged);
  return merged;
}

export function registerSection(descriptor) {
  if (!descriptor || !descriptor.id) {
    throw new Error('[REGISTRY] registerSection requires a descriptor with a unique id.');
  }
  const id = String(descriptor.id);
  const merged = {
    id,
    scope: String(descriptor.scope || 'EARTH').toUpperCase(),
    label: descriptor.label || id,
    icon: descriptor.icon || '▣',
    order: typeof descriptor.order === 'number' ? descriptor.order : 50,
    legacyTabKey: descriptor.legacyTabKey || null
  };
  sectionsMap.set(id, merged);
  emit('registry:sectionRegistered', merged);
  return merged;
}

// ----------------------------------------------------------------------------
// Query, Hierarchy & Search APIs
// ----------------------------------------------------------------------------
const REGISTRY_ID_ALIASES = {
  voyager1: 'voyager_1',
  voyager2: 'voyager_2',
  pioneer10: 'pioneer_10',
  pioneer11: 'pioneer_11',
  newhorizons: 'new_horizons'
};

export function getObject(id) {
  const key = String(id || '');
  return objectsMap.get(REGISTRY_ID_ALIASES[key] || key) || null;
}

export function getAllObjects() {
  return Array.from(objectsMap.values());
}

export function getObjectsByType(type) {
  const t = normalizeText(type);
  return getAllObjects().filter((o) => normalizeText(o.type) === t);
}

export function getChildren(parentId) {
  const pid = parentId === null ? null : String(parentId);
  return getAllObjects().filter((o) => o.parentId === pid);
}

export function getBreadcrumbs(id) {
  const trail = [];
  const seen = new Set();
  let cur = getObject(id);
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    trail.unshift(cur);
    cur = cur.parentId ? getObject(cur.parentId) : null;
  }
  return trail;
}

export function getLayer(id) {
  return layersMap.get(String(id)) || null;
}

export function getLayersByScope(scope) {
  const s = String(scope || '').toUpperCase();
  return Array.from(layersMap.values()).filter((l) => !s || l.scope === s || l.scope === 'GLOBAL');
}

export function getLayersByCategory(scope, category) {
  const cat = normalizeText(category);
  return getLayersByScope(scope).filter((l) => normalizeText(l.category) === cat);
}

export function getActiveLayers(scope) {
  return getLayersByScope(scope).filter((l) => {
    try {
      return Boolean(l.isActive());
    } catch (_e) {
      return false;
    }
  });
}

export function getSections(scope) {
  const s = String(scope || '').toUpperCase();
  return Array.from(sectionsMap.values())
    .filter((sec) => !s || sec.scope === s || sec.scope === 'GLOBAL')
    .sort((a, b) => a.order - b.order);
}

export function search(query, opts = {}) {
  const q = normalizeText(query);
  const limit = opts.limit || 25;
  const includeObjects = opts.includeObjects !== false;
  const includeLayers = opts.includeLayers !== false;
  const results = [];

  if (includeObjects) {
    for (const obj of objectsMap.values()) {
      const hay = `${obj.id} ${obj.name} ${obj.type} ${(obj.tags || []).join(' ')}`.toLowerCase();
      if (!q || hay.includes(q)) {
        const score = !q ? 1 : (normalizeText(obj.name).startsWith(q) ? 3 : 2);
        results.push({ kind: 'object', score, item: obj });
      }
    }
  }

  if (includeLayers) {
    for (const layer of layersMap.values()) {
      const hay = `${layer.id} ${layer.label} ${layer.category} ${layer.scope} ${(layer.tags || []).join(' ')}`.toLowerCase();
      if (!q || hay.includes(q)) {
        const score = !q ? 1 : (normalizeText(layer.label).startsWith(q) ? 2.5 : 1.5);
        results.push({ kind: 'layer', score, item: layer });
      }
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit);
}

export function getStats() {
  const byType = {};
  for (const o of objectsMap.values()) {
    byType[o.type] = (byType[o.type] || 0) + 1;
  }
  const byScope = {};
  for (const l of layersMap.values()) {
    byScope[l.scope] = (byScope[l.scope] || 0) + 1;
  }
  return {
    rev: '14.06',
    totalObjects: objectsMap.size,
    objectsByType: byType,
    totalLayers: layersMap.size,
    layersByScope: byScope,
    totalSections: sectionsMap.size
  };
}

export function getLayerAnchorMode(id) {
  const layer = layersMap.get(String(id || ''));
  return layer?.anchorMode || EARTH_ANCHOR_MODES.SURFACE;
}

// ----------------------------------------------------------------------------
// Passive Focus Helpers (Bridge to existing SpaceNav / Legacy Buttons)
// ----------------------------------------------------------------------------
function focusSpaceBody(bodyId, fallbackBtnId = null) {
  const canonicalId = REGISTRY_ID_ALIASES[String(bodyId || '')] || bodyId;
  const nav = window.__SPACE_NAV || window.__SPACE_NAVIGATOR || window.__UNIFIED_SPACE_NAV;
  if (nav) {
    if (canonicalId === 'overview_250au' && typeof nav.focusSolarOverview250Au === 'function') {
      nav.focusSolarOverview250Au();
      return true;
    }
    if (typeof nav.focusBody === 'function') {
      const ok = nav.focusBody(canonicalId);
      if (ok !== false) return true;
    }
  }
  if (fallbackBtnId) return clickDomButton(fallbackBtnId);
  return false;
}

// ----------------------------------------------------------------------------
// Passive Seeding of Existing Celestial Bodies, Spacecraft & Earth Layers
// ----------------------------------------------------------------------------
function seedCoreObjects() {
  const bodies = [
    {
      id: 'overview_250au', type: 'region', name: '250 AU Solar System Overview', parentId: null,
      icon: '🔭', uiContext: 'OVERVIEW_250AU', tags: ['heliosphere', 'kuiper', 'overview', '250au'],
      focusHandler: () => focusSpaceBody('overview_250au', 'btn-space-overview-250')
    },
    {
      id: 'sun', type: 'star', name: 'Sun', parentId: 'overview_250au',
      icon: '☀️', uiContext: 'SUN', tags: ['star', 'sdo', 'solar', 'sunspots'],
      capabilities: { hasSurfaceMaps: true, hasSpacecraft: true },
      contextControls: [{ id: 'sun-sdo', label: 'SDO Wavelength', buttonId: 'btn-space-sun-map' }],
      focusHandler: () => focusSpaceBody('sun', 'btn-focus-sun')
    },
    {
      id: 'mercury', type: 'planet', name: 'Mercury', parentId: 'sun',
      icon: '☿', uiContext: 'MERCURY', tags: ['inner', 'terrestrial', 'messenger'],
      capabilities: { hasSurfaceMaps: true, hasSpacecraft: true },
      contextControls: [{ id: 'mercury-map', label: 'Mercury Map', buttonId: 'btn-space-mercury-map' }],
      focusHandler: () => focusSpaceBody('mercury', 'btn-focus-mercury')
    },
    {
      id: 'venus', type: 'planet', name: 'Venus', parentId: 'sun',
      icon: '♁', uiContext: 'VENUS', tags: ['inner', 'terrestrial', 'magellan'],
      capabilities: { hasSurfaceMaps: true, hasSpacecraft: true },
      contextControls: [{ id: 'venus-map', label: 'Venus Map', buttonId: 'btn-space-venus-map' }],
      focusHandler: () => focusSpaceBody('venus', 'btn-focus-venus')
    },
    {
      id: 'earth', type: 'planet', name: 'Earth', parentId: 'sun',
      icon: '🌍', uiContext: 'EARTH', tags: ['home', 'geospatial', 'weather', 'rf', 'osm'],
      capabilities: { hasSurfaceMaps: true, hasMoons: true, hasSpacecraft: true, hasWeather: true },
      focusHandler: () => clickDomButton('btn-space-return-earth') || clickDomButton('btn-focus-earth')
    },
    {
      id: 'moon', type: 'moon', name: 'Moon', parentId: 'earth',
      icon: '🌕', uiContext: 'MOON', tags: ['lunar', 'apollo', 'artemis'],
      capabilities: { hasSpacecraft: true },
      focusHandler: () => clickDomButton('btn-focus-moon') || focusSpaceBody('moon')
    },
    {
      id: 'mars', type: 'planet', name: 'Mars', parentId: 'sun',
      icon: '♂', uiContext: 'MARS', tags: ['red-planet', 'mola', 'themis'],
      capabilities: { hasSurfaceMaps: true, hasMoons: true, hasSpacecraft: true, hasWeather: true },
      contextControls: [{ id: 'mars-map', label: 'Mars Map', buttonId: 'btn-space-mars-map' }],
      focusHandler: () => focusSpaceBody('mars', 'btn-focus-mars')
    },
    {
      id: 'ceres', type: 'dwarf', name: '1 Ceres', parentId: 'sun',
      icon: '⚳', uiContext: 'CERES', tags: ['dwarf', 'asteroid-belt', 'dawn'],
      capabilities: { hasSurfaceMaps: true },
      contextControls: [{ id: 'ceres-map', label: 'Ceres Map', buttonId: 'btn-space-ceres-map' }],
      focusHandler: () => focusSpaceBody('ceres')
    },
    {
      id: 'jupiter', type: 'planet', name: 'Jupiter', parentId: 'sun',
      icon: '♃', uiContext: 'JUPITER', tags: ['gas-giant', 'galilean', 'juno'],
      capabilities: { hasSurfaceMaps: true, hasMoons: true, hasSpacecraft: true },
      contextControls: [
        { id: 'jup-map', label: 'Jupiter Map', buttonId: 'btn-space-jupiter-map' },
        { id: 'jup-moons', label: 'Jovian Moons (115)', buttonId: 'btn-space-jupiter-moons' }
      ],
      focusHandler: () => focusSpaceBody('jupiter')
    },
    {
      id: 'saturn', type: 'planet', name: 'Saturn', parentId: 'sun',
      icon: '♄', uiContext: 'SATURN', tags: ['gas-giant', 'rings', 'cassini'],
      capabilities: { hasSurfaceMaps: true, hasMoons: true },
      contextControls: [
        { id: 'sat-map', label: 'Saturn Map', buttonId: 'btn-space-saturn-map' },
        { id: 'sat-moons', label: 'Saturn Moons (293)', buttonId: 'btn-space-saturn-moons' }
      ],
      focusHandler: () => focusSpaceBody('saturn')
    },
    {
      id: 'uranus', type: 'planet', name: 'Uranus', parentId: 'sun',
      icon: '♅', uiContext: 'URANUS', tags: ['ice-giant', 'outer'],
      capabilities: { hasSurfaceMaps: true, hasMoons: true },
      contextControls: [
        { id: 'ura-map', label: 'Uranus Map', buttonId: 'btn-space-uranus-map' },
        { id: 'ura-moons', label: 'Uranus Moons (29)', buttonId: 'btn-space-uranus-moons' }
      ],
      focusHandler: () => focusSpaceBody('uranus')
    },
    {
      id: 'neptune', type: 'planet', name: 'Neptune', parentId: 'sun',
      icon: '♆', uiContext: 'NEPTUNE', tags: ['ice-giant', 'outer', 'triton'],
      capabilities: { hasSurfaceMaps: true, hasMoons: true },
      contextControls: [
        { id: 'nep-map', label: 'Neptune Map', buttonId: 'btn-space-neptune-map' },
        { id: 'nep-moons', label: 'Neptune Moons (16)', buttonId: 'btn-space-neptune-moons' }
      ],
      focusHandler: () => focusSpaceBody('neptune')
    },
    {
      id: 'pluto', type: 'dwarf', name: 'Pluto', parentId: 'sun',
      icon: '⯓', uiContext: 'SPACE_BODY', tags: ['dwarf', 'kuiper', 'new-horizons'],
      focusHandler: () => focusSpaceBody('pluto')
    },
    {
      id: 'eris', type: 'dwarf', name: '136199 Eris', parentId: 'sun',
      icon: '✦', uiContext: 'SPACE_BODY', tags: ['dwarf', 'scattered-disc'],
      focusHandler: () => focusSpaceBody('eris')
    },
    {
      id: 'sedna', type: 'dwarf', name: '90377 Sedna', parentId: 'sun',
      icon: '✦', uiContext: 'SPACE_BODY', tags: ['dwarf', 'sednoid', 'inner-oort'],
      focusHandler: () => focusSpaceBody('sedna')
    },
    {
      id: 'gonggong', type: 'dwarf', name: '225088 Gonggong', parentId: 'sun',
      icon: '✦', uiContext: 'SPACE_BODY', tags: ['dwarf', 'kuiper', 'xiangliu'],
      focusHandler: () => focusSpaceBody('gonggong')
    }
  ];

  const majorMoons = [
    ['phobos', 'Phobos', 'mars'],
    ['deimos', 'Deimos', 'mars'],
    ['io', 'Io', 'jupiter'],
    ['europa', 'Europa', 'jupiter'],
    ['ganymede', 'Ganymede', 'jupiter'],
    ['callisto', 'Callisto', 'jupiter'],
    ['mimas', 'Mimas', 'saturn'],
    ['enceladus', 'Enceladus', 'saturn'],
    ['tethys', 'Tethys', 'saturn'],
    ['dione', 'Dione', 'saturn'],
    ['rhea', 'Rhea', 'saturn'],
    ['titan', 'Titan', 'saturn'],
    ['iapetus', 'Iapetus', 'saturn'],
    ['phoebe', 'Phoebe', 'saturn'],
    ['triton', 'Triton', 'neptune']
  ];

  const spacecraft = [
    ['iss', 'ISS (Zarya / NA1SS)', 'earth', ['leo', 'station', 'telemetry']],
    ['tiangong', 'Tiangong (CSS)', 'earth', ['leo', 'station', 'telemetry']],
    ['lro', 'Lunar Reconnaissance Orbiter (LRO)', 'moon', ['nasa', 'lunar']],
    ['chandrayaan2', 'Chandrayaan-2 Orbiter', 'moon', ['isro', 'lunar']],
    ['danuri', 'Danuri (KPLO)', 'moon', ['kari', 'lunar']],
    ['queqiao2', 'Queqiao-2 Relay', 'moon', ['cnsa', 'lunar']],
    ['capstone', 'CAPSTONE (NRHO)', 'moon', ['nasa', 'artemis', 'lunar']],
    ['parker', 'Parker Solar Probe', 'sun', ['nasa', 'heliophysics']],
    ['solar_orbiter', 'Solar Orbiter', 'sun', ['esa', 'heliophysics']],
    ['jwst', 'James Webb Space Telescope (JWST)', 'sun', ['l2', 'telescope']],
    ['bepicolombo', 'BepiColombo (MPO + Mio)', 'mercury', ['esa', 'jaxa']],
    ['mro', 'Mars Reconnaissance Orbiter (MRO)', 'mars', ['nasa', 'mars']],
    ['maven', 'MAVEN', 'mars', ['nasa', 'mars']],
    ['voyager_1', 'Voyager 1', 'overview_250au', ['interstellar', 'probe', 'voyager1']],
    ['voyager_2', 'Voyager 2', 'overview_250au', ['interstellar', 'probe', 'voyager2']],
    ['pioneer_10', 'Pioneer 10', 'overview_250au', ['interstellar', 'probe', 'pioneer10']],
    ['pioneer_11', 'Pioneer 11', 'overview_250au', ['interstellar', 'probe', 'pioneer11']],
    ['new_horizons', 'New Horizons', 'overview_250au', ['kuiper', 'probe', 'newhorizons']]
  ];

  for (const b of bodies) registerObject(b);

  for (const [id, name, parentId] of majorMoons) {
    registerObject({
      id,
      type: 'moon',
      name,
      parentId,
      icon: '🌑',
      uiContext: 'SPACE_BODY',
      tags: ['moon', parentId],
      focusHandler: () => focusSpaceBody(id)
    });
  }

  for (const [id, name, parentId, tags] of spacecraft) {
    registerObject({
      id,
      type: 'spacecraft',
      name,
      parentId,
      icon: '🛰️',
      uiContext: parentId === 'earth' ? 'EARTH' : (parentId === 'moon' ? 'MOON' : (id === 'bepicolombo' ? 'BEPICOLOMBO' : 'SPACE_BODY')),
      tags: ['spacecraft', ...tags],
      focusHandler: () => {
        if (id === 'bepicolombo') {
          if (typeof window.__activateBepiColomboView === 'function') {
            window.__activateBepiColomboView();
            return true;
          }
        }
        if (id === 'iss') return clickDomButton('btn-iss-track');
        if (id === 'tiangong') {
          clickDomButton('btn-focus-earth');
          setTimeout(() => clickDomButton('btn-tiangong-telemetry-toggle'), 90);
          return true;
        }
        return focusSpaceBody(id);
      }
    });
  }
}

function seedEarthSectionsAndLayers() {
  const sections = [
    { id: 'earth-map', scope: 'EARTH', label: 'Map', icon: '🗺️', order: 10, legacyTabKey: 'map' },
    { id: 'earth-wx', scope: 'EARTH', label: 'Weather', icon: '⛈️', order: 20, legacyTabKey: 'wx' },
    { id: 'earth-radio', scope: 'EARTH', label: 'Radio', icon: '📻', order: 30, legacyTabKey: 'hf' },
    { id: 'earth-tracking', scope: 'EARTH', label: 'Tracking', icon: '🛰️', order: 40, legacyTabKey: 'tracking' },
    { id: 'earth-census', scope: 'EARTH', label: 'Census', icon: '🏛️', order: 50, legacyTabKey: 'census' },
    { id: 'earth-scanner', scope: 'EARTH', label: 'Scanner', icon: '🔍', order: 60, legacyTabKey: 'scanner' }
  ];
  for (const s of sections) registerSection(s);

  const earthLayers = [
    // Map & Local Context
    ['map-terminator', 'earth-map', 'Sun Line', '☀️', 'btn-terminator', ['solar', 'terminator']],
    ['map-night', 'earth-map', 'Night Tint', '🌙', 'btn-night-tint', ['solar', 'night']],
    ['map-osm3d', 'earth-map', '3D Buildings', '🏙️', 'btn-osm-3d', ['osm', 'buildings']],
    ['map-traffic', 'earth-map', 'Live Traffic (TomTom / OHGO)', '🚦', 'btn-traffic-master', ['traffic', 'tomtom', 'ohgo', 'incidents', 'cameras', 'delays'], EARTH_ANCHOR_MODES.SURFACE],

    // Global Tracking & Infrastructure (Surface-anchored by default; Aircraft/Satellites use Altitude-Only Exception)
    ['track-aircraft', 'earth-tracking', 'Aircraft', '✈️', 'btn-adsb', ['aircraft', 'adsb', '1090mhz', 'modes', 'aviation'], EARTH_ANCHOR_MODES.ATMOSPHERIC],
    ['track-iss', 'earth-tracking', 'ISS Live Orbit', '🛸', 'btn-iss-track', ['iss', 'satellite'], EARTH_ANCHOR_MODES.ORBITAL],
    ['track-tiangong', 'earth-tracking', 'Tiangong (CSS) Orbit', '🛰️', 'btn-tiangong-telemetry-toggle', ['tiangong', 'css', 'satellite'], EARTH_ANCHOR_MODES.ORBITAL],
    ['track-starlink', 'earth-tracking', 'Starlink Constellation', '🛰️', 'btn-track-starlink', ['starlink', 'spacex', 'leo', 'satellite'], EARTH_ANCHOR_MODES.ORBITAL],
    ['track-csshq', 'earth-tracking', 'Chinese Space Plane (CSSHQ)', '🛸', 'btn-track-csshq', ['csshq', 'shenlong', 'spaceplane', '67689'], EARTH_ANCHOR_MODES.ORBITAL],
    ['track-noaa-wx', 'earth-tracking', 'NOAA Weather Satellites', '🌦️', 'btn-track-noaa-wx', ['noaa', 'goes', 'jpss', 'weather', 'satellite'], EARTH_ANCHOR_MODES.ORBITAL],
    ['track-shipping', 'earth-tracking', 'Ships / Marine Traffic (AIS)', '🚢', 'btn-shipping-ais', ['maritime', 'ais', 'marine', 'ships', 'chokepoints'], EARTH_ANCHOR_MODES.SURFACE],
    ['track-cyber', 'earth-tracking', 'Cyber Attacks', '🛡️', 'btn-cyber-attacks', ['cyber', 'threats', 'ddos', 'botnet', 'attacks', 'infosec'], EARTH_ANCHOR_MODES.SURFACE],
    ['track-telecom', 'earth-tracking', 'Submarine & Land Fiber', '🌐', 'btn-telecom-cables', ['fiber', 'telecom'], EARTH_ANCHOR_MODES.SURFACE],
    ['track-infra', 'earth-tracking', 'Power Grid & Outages', '⚡', 'btn-overlay-infra', ['power', 'outages'], EARTH_ANCHOR_MODES.SURFACE],
    ['track-conflicts', 'earth-tracking', 'Global Conflicts', '⚔️', 'btn-military-conflicts', ['conflicts', 'gdelt'], EARTH_ANCHOR_MODES.SURFACE],

    // Weather, Ocean & Synoptic
    ['wx-nexrad', 'earth-wx', 'US NEXRAD Radar', '🌧️', 'btn-radar-nexrad', ['radar', 'noaa']],
    ['wx-global-radar', 'earth-wx', 'Global Radar', '🌍', 'btn-radar-global', ['radar', 'rainviewer']],
    ['wx-nws-alerts', 'earth-wx', 'NWS Alerts', '⚠️', 'btn-nws-alerts', ['alerts', 'warnings']],
    ['wx-quakes', 'earth-wx', 'USGS Earthquakes', '🌋', 'btn-usgs-quakes', ['seismic', 'usgs']],
    ['wx-clouds', 'earth-wx', '4K Live Clouds', '☁️', 'btn-wx-clouds', ['gibs', 'viirs'], EARTH_ANCHOR_MODES.ATMOSPHERIC],
    ['wx-temps', 'earth-wx', 'Air Temperatures (METAR)', '🌡️', 'btn-wx-temps', ['metar', 'temp']],
    ['wx-wind', 'earth-wx', 'Surface Wind Vectors', '💨', 'btn-wx-wind', ['wind', 'barbs']],
    ['wx-vortex', 'earth-wx', 'Polar Vortex (10 hPa)', '❄️', 'btn-wx-vortex', ['vortex', 'stratosphere'], EARTH_ANCHOR_MODES.ATMOSPHERIC],
    ['wx-jetstream', 'earth-wx', 'Jet Streams (FL340/300)', '✈️', 'btn-wx-jetstream', ['jet', 'upper-air'], EARTH_ANCHOR_MODES.ATMOSPHERIC],
    ['wx-fronts', 'earth-wx', 'NOAA Surface Fronts', '🌀', 'btn-wx-fronts', ['wpc', 'isobars']],
    ['wx-ocean', 'earth-wx', 'Ocean Currents', '🌊', 'btn-wx-ocean', ['ocean', 'streamlines']],
    ['wx-sst', 'earth-wx', 'Ocean SST & Anomalies', '🌡️', 'btn-wx-sst', ['sst', 'ocean']],
    ['wx-enso', 'earth-wx', 'ENSO / Niño 3.4', '🔥', 'btn-wx-enso', ['enso', 'el-nino']],
    ['wx-500hpa', 'earth-wx', '500 hPa Heights & Vorticity', '🌀', 'btn-wx-500hpa', ['synoptic', '500hpa'], EARTH_ANCHOR_MODES.ATMOSPHERIC],
    ['wx-mslp', 'earth-wx', 'MSLP & 3h Tendency', '📊', 'btn-wx-mslp', ['synoptic', 'pressure']],
    ['wx-llj850', 'earth-wx', '850 hPa Low-Level Jet', '🌡️', 'btn-wx-llj850', ['synoptic', 'llj'], EARTH_ANCHOR_MODES.ATMOSPHERIC],
    ['wx-ivt', 'earth-wx', 'Atmospheric Rivers (IVT)', '🌊', 'btn-wx-ivt', ['synoptic', 'pwat'], EARTH_ANCHOR_MODES.ATMOSPHERIC],
    ['wx-mrms', 'earth-wx', 'NOAA MRMS 1km', '⛈️', 'btn-wx-mrms', ['severe', 'hail'], EARTH_ANCHOR_MODES.ATMOSPHERIC],
    ['wx-glm', 'earth-wx', 'GOES GLM Flash Density', '🛰️', 'btn-wx-glm', ['severe', 'glm', 'goes', 'lightning'], EARTH_ANCHOR_MODES.ATMOSPHERIC],
    ['wx-lightning', 'earth-wx', 'Live Global Lightning', '⚡', 'btn-wx-lightning', ['severe', 'blitzortung', 'lightning']],
    ['wx-conv', 'earth-wx', 'Convective CAPE / STP', '🌪️', 'btn-wx-conv', ['severe', 'tornado']],
    ['wx-spc', 'earth-wx', 'SPC Outlooks & LSRs', '🎯', 'btn-wx-spc', ['severe', 'spc']],
    ['wx-tropical', 'earth-wx', 'NHC Tropical Cyclones', '🌀', 'btn-wx-tropical', ['hurricane', 'nhc']],
    ['wx-flooding', 'earth-wx', 'NOAA River Flooding & Warnings', '🌊', 'btn-wx-flooding', ['flooding', 'nwps', 'ahps']],
    ['wx-auroras', 'earth-wx', 'SWPC Aurora Oval (N/S)', '🌌', 'btn-wx-auroras', ['aurora', 'ovation', 'kp'], EARTH_ANCHOR_MODES.ATMOSPHERIC],
    ['wx-goes-east', 'earth-wx', 'GOES-East (75.2°W)', '🛰️', 'btn-wx-goes-east', ['goes', 'goes19', 'satellite', 'geocolor', 'weather'], EARTH_ANCHOR_MODES.ORBITAL],
    ['wx-goes-west', 'earth-wx', 'GOES-West (137.2°W)', '🛰️', 'btn-wx-goes-west', ['goes', 'goes18', 'satellite', 'geocolor', 'weather'], EARTH_ANCHOR_MODES.ORBITAL],

    // Consolidated Radio (0–30 MHz, Broadcast & VHF/UHF)
    ['rf-hf', 'earth-radio', '0–30 MHz EiBi / VLF / HF', '📻', 'btn-hf-sites', ['shortwave', 'eibi', 'vlf']],
    ['rf-sdrs', 'earth-radio', 'Global Web SDRs', '🌐', 'btn-ubersdr', ['kiwisdr', 'openwebrx']],
    ['rf-lw', 'earth-radio', 'Longwave (153–279 kHz)', '🗼', 'btn-lw-towers', ['lf', 'broadcast']],
    ['rf-am', 'earth-radio', 'AM Broadcast (530–1710 kHz)', '📻', 'btn-am-towers', ['mf', 'fcc']],
    ['rf-tis', 'earth-radio', 'TIS Highway Advisory AM', '🪧', 'btn-tis-am', ['har', 'part90']],
    ['rf-fm', 'earth-radio', 'FM Broadcast (88–108 MHz)', '📻', 'btn-fm-towers', ['vhf', 'fcc']],
    ['rf-tv', 'earth-radio', 'TV Broadcast (Ch 2–36)', '📺', 'btn-tv-towers', ['vhf', 'uhf', 'dtv', 'tv', 'fcc']],
    ['rf-swpc', 'earth-radio', 'Space WX / Ionosonde MUF', '☀️', 'btn-swpc-muf', ['muf', 'fof2', 'kc2g']],
    ['vhf-nwr', 'earth-radio', 'NOAA Weather Radio (NWR)', '🌦️', 'btn-nwr', ['162mhz', 'same', 'audio']],
    ['vhf-ham', 'earth-radio', 'Ham Repeaters (2m/70cm)', '📡', 'btn-ham', ['amateur', 'part97']],
    ['vhf-pw', 'earth-radio', 'Public Safety (ULS PW)', '🚓', 'btn-uls-pw', ['fcc', 'uls']],
    ['vhf-ig', 'earth-radio', 'Business / Industrial (IG)', '🏭', 'btn-uls-ig', ['fcc', 'uls']],
    ['vhf-retail', 'earth-radio', 'Retail (MURS / Dot)', '🏪', 'btn-retail', ['murs', 'frs']],
    ['vhf-airband', 'earth-radio', 'VHF Airband (118–137 MHz)', '✈️', 'btn-airband', ['aviation', 'atc']],
    ['vhf-mw', 'earth-radio', 'Microwave Links (QAM)', '📡', 'btn-uls-mw', ['fcc', 'microwave']],

    // US Census
    ['cen-places', 'earth-census', 'Cities & CDPs', '🏛️', 'btn-cen-places', ['census', '2020']],
    ['cen-twp', 'earth-census', 'Townships', '🏛️', 'btn-cen-twp', ['census', 'subdivision']],
    ['cen-cnty', 'earth-census', 'US Counties', '🏛️', 'btn-cen-cnty', ['census', 'county']],
    ['cen-tracts', 'earth-census', 'Census Tracts', '🏛️', 'btn-cen-tracts', ['census', 'tracts']]
  ];

  for (const [id, category, label, icon, buttonId, tags, anchorMode] of earthLayers) {
    registerLayer({ id, scope: 'EARTH', category, label, icon, buttonId, tags, anchorMode: anchorMode || EARTH_ANCHOR_MODES.SURFACE });
  }
}

export function initGlobesRegistry() {
  if (initialized) return window.__GLOBES_REGISTRY;
  initialized = true;

  seedCoreObjects();
  seedEarthSectionsAndLayers();

  const api = {
    EARTH_ANCHOR_MODES,
    registerObject,
    registerLayer,
    registerSection,
    getObject,
    getAllObjects,
    getObjectsByType,
    getChildren,
    getBreadcrumbs,
    getLayer,
    getLayerAnchorMode,
    getLayersByScope,
    getLayersByCategory,
    getActiveLayers,
    getSections,
    search,
    getStats,
    on,
    off,
    emit
  };

  window.__GLOBES_REGISTRY = api;

  // Passive context-change relay (observes body[data-ui-context] with zero render-loop hooks)
  if (typeof MutationObserver !== 'undefined' && document.body) {
    let lastCtx = document.body.dataset.uiContext || 'OVERVIEW_250AU';
    const mo = new MutationObserver(() => {
      const nextCtx = document.body.dataset.uiContext || 'OVERVIEW_250AU';
      if (nextCtx !== lastCtx) {
        const prev = lastCtx;
        lastCtx = nextCtx;
        emit('context:changed', { prev, next: nextCtx });
      }
    });
    mo.observe(document.body, { attributes: true, attributeFilter: ['data-ui-context'] });
  }

  const st = getStats();
  console.log(
    `[GLOBES REGISTRY REV ${st.rev}] Initialized passively — ${st.totalObjects} celestial/spacecraft objects, ${st.totalLayers} data layers, ${st.totalSections} sections.`
  );
  return api;
}
