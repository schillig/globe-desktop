// ============================================================================
// Globes REV 12.30 — Real-Time 3D OSM Buildings Extrusion Engine
// Fetches Overpass building & building:part footprints via main.js IPC
// ('osm:fetchOverpass') when zoomed into street/neighborhood level (Z:15+ /
// <= 3.5 km) on ANY base map (Satellite, OSM Street, Topo, Night Lights),
// and renders up to 4,500 buildings in a single merged Float32-origin-shifted
// BufferGeometry + crisp roof-edge LineSegments for 60 FPS performance.
// ============================================================================

const EARTH_RADIUS_KM = 6371.0;
const EARTH_RADIUS_M = 6371000.0;
const MIN_ZOOM_TRIGGER = 15;
const MAX_ALT_KM_TRIGGER = 3.5;
const HIDE_ABOVE_ALT_KM = 14.0;
const REFETCH_DEBOUNCE_MS = 450;

function parseMetricHeight(raw) {
  if (!raw) return null;
  const s = String(raw).trim().toLowerCase();
  const m = s.match(/^([0-9]+(?:\.[0-9]+)?)\s*(m|meter|meters|ft|feet|')?/);
  if (!m) return null;
  const val = Number(m[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  if (m[2] === 'ft' || m[2] === 'feet' || m[2] === "'") return val * 0.3048;
  return val;
}

function estimateBuildingHeightMeters(tags) {
  if (!tags) return { heightM: 10.0, minHeightM: 0.0 };

  let minHeightM = parseMetricHeight(tags.min_height || tags['building:min_height']) || 0.0;
  if (!minHeightM && tags['building:min_level']) {
    const ml = Number(tags['building:min_level']);
    if (Number.isFinite(ml) && ml > 0) minHeightM = ml * 3.5;
  }

  let heightM = parseMetricHeight(tags.height || tags['building:height']);
  if (!heightM && tags['building:levels']) {
    const lv = Number(tags['building:levels']);
    if (Number.isFinite(lv) && lv > 0) heightM = lv * 3.6 + 1.5;
  }

  if (!heightM) {
    const bType = String(tags.building || tags['building:part'] || '').toLowerCase();
    if (/stadium|arena|cathedral|tower|skyscraper/.test(bType)) heightM = 34.0;
    else if (/hospital|hotel|office|apartments|university|civic|public|train_station/.test(bType)) heightM = 20.0;
    else if (/commercial|retail|industrial|warehouse|school|church/.test(bType)) heightM = 12.0;
    else if (/garage|shed|hut|roof|carport/.test(bType)) heightM = 4.5;
    else heightM = 9.0;
  }

  heightM = Math.max(minHeightM + 3.0, Math.min(heightM, 600.0));
  return { heightM, minHeightM };
}

function pickBuildingBaseTint(tags, heightM) {
  const bType = String(tags?.building || tags?.['building:part'] || '').toLowerCase();
  if (/stadium|arena/.test(bType)) return [0.84, 0.78, 0.72];
  if (/industrial|warehouse/.test(bType)) return [0.70, 0.73, 0.77];
  if (/commercial|office|hotel|apartments/.test(bType) || heightM >= 35.0) return [0.76, 0.83, 0.90];
  if (/hospital|school|university|civic|public/.test(bType)) return [0.85, 0.82, 0.75];
  if (/house|residential|detached/.test(bType)) return [0.82, 0.79, 0.74];
  return [0.79, 0.82, 0.86];
}

function disposeGroupChildren(group) {
  while (group.children.length > 0) {
    const ch = group.children.pop();
    if (ch.geometry) ch.geometry.dispose();
    if (ch.material) {
      if (Array.isArray(ch.material)) ch.material.forEach((m) => m.dispose());
      else ch.material.dispose();
    }
  }
}

export function initOsm3DBuildingsEngine({
  THREE,
  osmBuildingsGroup,
  solarState,
  R_BASE_GLOBE,
  DEG2RAD,
  latLonToVector3,
  getState
}) {
  if (window.__OSM_3D_BUILDINGS_INIT || !THREE || !osmBuildingsGroup) return;
  window.__OSM_3D_BUILDINGS_INIT = true;

  const METERS_TO_UNITS = R_BASE_GLOBE / EARTH_RADIUS_M;
  const BASE_SURFACE_R = R_BASE_GLOBE + 0.00005;

  const st = {
    fetching: false,
    lastBbox: null,
    lastCenterLat: null,
    lastCenterLon: null,
    lastQueryKey: '',
    lastFailMs: 0,
    lastMoveMs: 0,
    prevLat: null,
    prevLon: null,
    prevAltKm: null,
    buildingCount: 0,
    updatedUtc: null,
    cached: false,
    lastError: null
  };

  function setBtnSyncing(active) {
    const btn = document.getElementById('btn-osm-3d');
    if (!btn) return;
    btn.classList.add('sync-pos-rel');
    if (active) {
      btn.setAttribute('data-sync-label', '⟳ 3D...');
      btn.classList.add('is-data-syncing');
    } else {
      btn.classList.remove('is-data-syncing');
    }
  }

  function updateDiag(extra = {}) {
    window.__OSM_3D_BUILDINGS_DIAG = {
      rev: '12.30',
      buildingCount: st.buildingCount,
      updatedUtc: st.updatedUtc,
      cached: st.cached,
      fetching: st.fetching,
      lastBbox: st.lastBbox,
      lastError: st.lastError,
      ...extra
    };
  }

  function buildMergedBuildingsMeshes(elements, centerLat, centerLon) {
    const nodeMap = new Map();
    const ways = [];
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (!el) continue;
      if (el.type === 'node' && Number.isFinite(el.lat) && Number.isFinite(el.lon)) {
        nodeMap.set(el.id, [el.lat, el.lon]);
      } else if (el.type === 'way' && Array.isArray(el.nodes) && el.nodes.length >= 3 && el.tags) {
        if (el.tags.building || el.tags['building:part']) {
          ways.push(el);
        }
      }
    }

    disposeGroupChildren(osmBuildingsGroup);
    if (ways.length === 0) {
      osmBuildingsGroup.position.set(0, 0, 0);
      st.buildingCount = 0;
      return 0;
    }

    // Anchor group at bbox center on globe so Float32 offsets keep sub-mm precision at Z:18-Z:19
    const originVec = latLonToVector3(centerLat, centerLon, BASE_SURFACE_R, new THREE.Vector3());
    osmBuildingsGroup.position.copy(originVec);

    // Key light direction: blend live sun with a fixed high NW studio vector so night buildings stay crisp
    const upDir = originVec.clone().normalize();
    const northRef = new THREE.Vector3(0, 1, 0);
    const eastDir = new THREE.Vector3().crossVectors(northRef, upDir);
    if (eastDir.lengthSq() < 1e-6) eastDir.set(1, 0, 0);
    eastDir.normalize();
    const northDir = new THREE.Vector3().crossVectors(upDir, eastDir).normalize();
    const studioKey = upDir.clone().multiplyScalar(0.70)
      .addScaledVector(northDir, 0.45)
      .addScaledVector(eastDir, -0.55)
      .normalize();

    const sunVec = (solarState && solarState.sunUnitVec && solarState.sunUnitVec.lengthSq() > 0.1)
      ? solarState.sunUnitVec.clone().normalize()
      : studioKey;
    const keyLightDir = sunVec.dot(upDir) > 0.12
      ? sunVec.clone().lerp(studioKey, 0.35).normalize()
      : studioKey;

    const positions = [];
    const colors = [];
    const edgePositions = [];

    const tmpBot = new THREE.Vector3();
    const tmpTop = new THREE.Vector3();
    const edgeA = new THREE.Vector3();
    const edgeB = new THREE.Vector3();
    const wallNorm = new THREE.Vector3();

    let builtCount = 0;
    const cosCenterLat = Math.max(0.1, Math.cos(centerLat * DEG2RAD));

    for (let w = 0; w < ways.length; w++) {
      const way = ways[w];
      const ring = [];
      for (let k = 0; k < way.nodes.length; k++) {
        const pt = nodeMap.get(way.nodes[k]);
        if (pt) ring.push(pt);
      }
      if (ring.length >= 2) {
        const first = ring[0];
        const last = ring[ring.length - 1];
        if (Math.abs(first[0] - last[0]) < 1e-7 && Math.abs(first[1] - last[1]) < 1e-7) {
          ring.pop();
        }
      }
      if (ring.length < 3 || ring.length > 260) continue;

      let cLat = 0, cLon = 0;
      for (let k = 0; k < ring.length; k++) {
        cLat += ring[k][0];
        cLon += ring[k][1];
      }
      cLat /= ring.length;
      cLon /= ring.length;

      const pts2D = [];
      for (let k = 0; k < ring.length; k++) {
        pts2D.push(new THREE.Vector2((ring[k][1] - cLon) * cosCenterLat, ring[k][0] - cLat));
      }

      if (THREE.ShapeUtils.isClockWise(pts2D)) {
        pts2D.reverse();
        ring.reverse();
      }

      const { heightM, minHeightM } = estimateBuildingHeightMeters(way.tags);
      const rBot = BASE_SURFACE_R + minHeightM * METERS_TO_UNITS;
      const rTop = BASE_SURFACE_R + heightM * METERS_TO_UNITS;
      const [tr, tg, tb] = pickBuildingBaseTint(way.tags, heightM);

      const n = ring.length;
      const botPts = new Array(n);
      const topPts = new Array(n);
      for (let k = 0; k < n; k++) {
        latLonToVector3(ring[k][0], ring[k][1], rBot, tmpBot).sub(originVec);
        latLonToVector3(ring[k][0], ring[k][1], rTop, tmpTop).sub(originVec);
        botPts[k] = [tmpBot.x, tmpBot.y, tmpBot.z];
        topPts[k] = [tmpTop.x, tmpTop.y, tmpTop.z];
      }

      // Roof cap triangulation via Three.js earcut/triangulateShape
      let faces = null;
      try {
        faces = THREE.ShapeUtils.triangulateShape(pts2D, []);
      } catch (_e) {
        faces = null;
      }

      // Roof brightness boosted slightly by height so tall towers stand out clearly
      const heightBoost = Math.min(0.14, heightM / 450.0);
      const roofLight = 0.86 + heightBoost;
      const rr = Math.min(1.0, tr * roofLight);
      const rg = Math.min(1.0, tg * roofLight);
      const rb = Math.min(1.0, tb * roofLight);

      if (faces && faces.length > 0) {
        for (let f = 0; f < faces.length; f++) {
          const [ia, ib, ic] = faces[f];
          const pa = topPts[ia], pb = topPts[ib], pc = topPts[ic];
          if (!pa || !pb || !pc) continue;
          positions.push(pa[0], pa[1], pa[2], pb[0], pb[1], pb[2], pc[0], pc[1], pc[2]);
          colors.push(rr, rg, rb, rr, rg, rb, rr, rg, rb);
        }
      }

      // Side walls + roof perimeter outline
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n;
        const b0 = botPts[k], b1 = botPts[j];
        const t0 = topPts[k], t1 = topPts[j];

        edgeA.set(b1[0] - b0[0], b1[1] - b0[1], b1[2] - b0[2]);
        edgeB.set(t0[0] - b0[0], t0[1] - b0[1], t0[2] - b0[2]);
        wallNorm.crossVectors(edgeA, edgeB);
        const wLen = wallNorm.length();
        let shade = 0.64;
        if (wLen > 1e-12) {
          wallNorm.multiplyScalar(1.0 / wLen);
          const ndotl = wallNorm.dot(keyLightDir);
          shade = 0.44 + 0.40 * Math.max(0.0, ndotl) + 0.08 * Math.abs(ndotl);
        }

        const wrTop = Math.min(1.0, tr * shade);
        const wgTop = Math.min(1.0, tg * shade);
        const wbTop = Math.min(1.0, tb * shade);
        // Subtle base ambient occlusion for grounded 3D contact shadow
        const wrBot = wrTop * 0.72;
        const wgBot = wgTop * 0.72;
        const wbBot = wbTop * 0.72;

        // Triangle 1: b0, b1, t1
        positions.push(b0[0], b0[1], b0[2], b1[0], b1[1], b1[2], t1[0], t1[1], t1[2]);
        colors.push(wrBot, wgBot, wbBot, wrBot, wgBot, wbBot, wrTop, wgTop, wbTop);

        // Triangle 2: b0, t1, t0
        positions.push(b0[0], b0[1], b0[2], t1[0], t1[1], t1[2], t0[0], t0[1], t0[2]);
        colors.push(wrBot, wgBot, wbBot, wrTop, wgTop, wbTop, wrTop, wgTop, wbTop);

        // Roof edge highlight line
        edgePositions.push(t0[0], t0[1], t0[2], t1[0], t1[1], t1[2]);
      }

      builtCount++;
    }

    if (positions.length === 0) {
      st.buildingCount = 0;
      return 0;
    }

    const solidGeo = new THREE.BufferGeometry();
    solidGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    solidGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    solidGeo.computeBoundingSphere();

    const solidMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.90,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: true
    });
    const solidMesh = new THREE.Mesh(solidGeo, solidMat);
    solidMesh.renderOrder = 42;
    solidMesh.frustumCulled = false;
    osmBuildingsGroup.add(solidMesh);

    if (edgePositions.length > 0) {
      const edgeGeo = new THREE.BufferGeometry();
      edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3));
      edgeGeo.computeBoundingSphere();
      const edgeMat = new THREE.LineBasicMaterial({
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.55,
        depthTest: true,
        depthWrite: false
      });
      const edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
      edgeLines.renderOrder = 43;
      edgeLines.frustumCulled = false;
      osmBuildingsGroup.add(edgeLines);
    }

    st.buildingCount = builtCount;
    return builtCount;
  }

  async function fetchAndBuildForViewport(lat, lon, altKm, force = false) {
    if (st.fetching) return;
    if (!window.globeDesktopAPI || typeof window.globeDesktopAPI.fetchOsmOverpass !== 'function') return;

    // Keep Overpass bbox tight enough for fast responses & < 4500 buildings
    const halfLat = Math.max(0.0032, Math.min(0.0085, (altKm / 111.0) * 0.55));
    const cosLat = Math.max(0.2, Math.cos(lat * DEG2RAD));
    const halfLon = Math.min(0.012, halfLat / cosLat);

    // Quantize center slightly so disk cache hits across tiny nudges
    const qLat = Math.round(lat * 400) / 400;
    const qLon = Math.round(lon * 400) / 400;
    const bbox = {
      south: qLat - halfLat,
      west: qLon - halfLon,
      north: qLat + halfLat,
      east: qLon + halfLon
    };
    const key = `${bbox.south.toFixed(3)}_${bbox.west.toFixed(3)}_${bbox.north.toFixed(3)}_${bbox.east.toFixed(3)}`;
    if (!force && key === st.lastQueryKey && st.buildingCount > 0) return;

    st.fetching = true;
    st.lastError = null;
    setBtnSyncing(true);
    updateDiag();

    try {
      const res = await window.globeDesktopAPI.fetchOsmOverpass(bbox);
      const elements = res && res.data && Array.isArray(res.data.elements) ? res.data.elements : [];
      const count = buildMergedBuildingsMeshes(elements, qLat, qLon);
      st.lastBbox = bbox;
      st.lastCenterLat = qLat;
      st.lastCenterLon = qLon;
      st.lastQueryKey = key;
      st.cached = Boolean(res && res.cached);
      st.updatedUtc = (res && (res.updatedUtc || res.fetchedAt)) || new Date().toISOString();
      console.log(`[3D OSM BUILDINGS REV 12.30] Rendered ${count.toLocaleString()} 3D buildings (${st.cached ? 'disk cache' : 'live Overpass'}) at (${qLat.toFixed(4)}, ${qLon.toFixed(4)}).`);
    } catch (err) {
      st.lastFailMs = Date.now();
      st.lastError = String(err && err.message ? err.message : err);
      console.warn('[3D OSM BUILDINGS REV 12.30] Overpass fetch failed:', st.lastError);
    } finally {
      st.fetching = false;
      setBtnSyncing(false);
      updateDiag();
    }
  }

  function pollViewport(force = false) {
    const ctx = String(document.body?.dataset?.uiContext || '').toUpperCase();
    const cur = typeof getState === 'function' ? getState() : null;
    if (!cur || ctx !== 'EARTH') {
      osmBuildingsGroup.visible = false;
      return;
    }

    const altKm = Number(cur.altUnits || 0) * (EARTH_RADIUS_KM / R_BASE_GLOBE);
    const zTxt = document.getElementById('tile-z-readout')?.textContent || '';
    const zNum = Number(zTxt.replace(/[^0-9]/g, '')) || 0;

    if (!cur.enabled || altKm > HIDE_ABOVE_ALT_KM) {
      osmBuildingsGroup.visible = false;
      return;
    }

    osmBuildingsGroup.visible = true;

    const inTriggerRange = (zNum >= MIN_ZOOM_TRIGGER) || (altKm > 0 && altKm <= MAX_ALT_KM_TRIGGER);
    if (!inTriggerRange) return;

    const nowMs = Date.now();
    const moved =
      st.prevLat === null ||
      Math.abs(cur.lat - st.prevLat) > 0.00015 ||
      Math.abs(cur.lon - st.prevLon) > 0.00015 ||
      Math.abs(altKm - (st.prevAltKm || 0)) > Math.max(0.05, altKm * 0.06);

    if (moved) {
      st.prevLat = cur.lat;
      st.prevLon = cur.lon;
      st.prevAltKm = altKm;
      st.lastMoveMs = nowMs;
      if (!force) return;
    }

    if (!force && nowMs - st.lastMoveMs < REFETCH_DEBOUNCE_MS) return;
    if (!force && st.lastFailMs && nowMs - st.lastFailMs < 15000) return;

    // Check if camera moved more than 35% away from the last loaded bbox center
    let needsFetch = force || !st.lastBbox;
    if (!needsFetch && st.lastBbox) {
      const spanLat = Math.max(0.002, st.lastBbox.north - st.lastBbox.south);
      const spanLon = Math.max(0.002, st.lastBbox.east - st.lastBbox.west);
      const dLat = Math.abs(cur.lat - st.lastCenterLat);
      const dLon = Math.abs(cur.lon - st.lastCenterLon);
      if (dLat > spanLat * 0.30 || dLon > spanLon * 0.30) {
        needsFetch = true;
      }
    }

    if (needsFetch) {
      fetchAndBuildForViewport(cur.lat, cur.lon, altKm, force);
    }
  }

  window.__triggerOsm3DBuildingsSync = (force = true) => pollViewport(force);
  document.getElementById('btn-osm-3d')?.addEventListener('click', () => {
    setTimeout(() => pollViewport(true), 60);
  });

  setInterval(() => pollViewport(false), 300);
  setTimeout(() => pollViewport(false), 900);
  updateDiag();
  console.log('[3D OSM BUILDINGS REV 12.30] Active — auto-loads Overpass 3D buildings at Z:15+ (<= 3.5 km) on all base maps.');
}
