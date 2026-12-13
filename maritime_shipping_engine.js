/**
 * @file maritime_shipping_engine.js
 * @module MaritimeShippingEngine
 * @description
 * Global Maritime Shipping Corridors, 12 Strategic Chokepoints & Live Open AIS
 * Vessel Feed (Fintraffic Digitraffic unauthenticated feed with graceful
 * corridor fallback), featuring occluded 3D/2D canvas rendering, heading arrows,
 * hover tooltips, and click-to-inspect cards.
 */

function escHtml(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const MAJOR_SHIPPING_CORRIDORS = [
  {
    name: "East Asia – Malacca – Suez – Europe Trunk",
    pts: [[35.4, 139.8], [31.2, 121.8], [22.3, 114.2], [1.26, 103.82], [6.0, 80.2], [12.6, 43.33], [29.96, 32.55], [35.9, 14.5], [35.98, -5.5], [50.9, 1.3], [51.9, 4.4]]
  },
  {
    name: "Persian Gulf – Hormuz – Arabian Sea Oil Route",
    pts: [[26.6, 56.25], [24.0, 60.5], [15.5, 58.0], [12.6, 43.33]]
  },
  {
    name: "Cape of Good Hope Heavy Bulk Bypass",
    pts: [[1.26, 103.82], [-20.0, 58.0], [-34.83, 20.0], [0.0, -10.0], [35.98, -5.5]]
  },
  {
    name: "Trans-Pacific Container Route (Asia – North America)",
    pts: [[35.4, 139.8], [42.0, 165.0], [45.0, -165.0], [38.0, -135.0], [33.73, -118.26]]
  },
  {
    name: "Panama Canal – Caribbean – US East Coast",
    pts: [[8.95, -79.55], [9.35, -79.92], [18.5, -74.5], [25.77, -80.17], [32.08, -81.09], [40.68, -74.04]]
  },
  {
    name: "North Atlantic Trunk (Europe – US/Canada)",
    pts: [[50.9, 1.3], [49.0, -15.0], [44.0, -45.0], [40.68, -74.04]]
  },
  {
    name: "Baltic Sea – Danish Straits Feed",
    pts: [[60.16, 24.95], [59.4, 24.7], [55.7, 12.6], [57.7, 10.6], [53.55, 9.95]]
  }
];

const STRATEGIC_CHOKEPOINTS = [
  { id: "malacca", name: "Strait of Malacca", lat: 1.43, lon: 102.9, flow: "~94,000 vessels/yr • ~25% global seaborne oil" },
  { id: "hormuz", name: "Strait of Hormuz", lat: 26.56, lon: 56.25, flow: "~21% global petroleum & LNG liquids transit" },
  { id: "suez", name: "Suez Canal", lat: 30.58, lon: 32.34, flow: "~12% global trade • Asia–Europe link" },
  { id: "bab", name: "Bab el-Mandeb Strait", lat: 12.63, lon: 43.33, flow: "Red Sea southern gateway (~8.8M bbl/day oil)" },
  { id: "panama", name: "Panama Canal", lat: 9.08, lon: -79.68, flow: "~14,000 vessels/yr • Atlantic–Pacific lock link" },
  { id: "gibraltar", name: "Strait of Gibraltar", lat: 35.97, lon: -5.58, flow: "Mediterranean–Atlantic maritime chokepoint" },
  { id: "bosphorus", name: "Turkish Straits (Bosphorus)", lat: 41.18, lon: 29.09, flow: "Black Sea grain & Caspian energy outlet" },
  { id: "dover", name: "Dover Strait / English Channel", lat: 51.02, lon: 1.48, flow: "~400+ commercial ships daily (World's busiest)" },
  { id: "danish", name: "Danish Straits (Skagerrak/Kattegat)", lat: 57.6, lon: 11.2, flow: "Baltic Sea – North Sea commercial gateway" },
  { id: "taiwan", name: "Taiwan Strait", lat: 24.5, lon: 119.5, flow: "Major NE Asia container & LNG corridor" },
  { id: "goodhope", name: "Cape of Good Hope", lat: -34.36, lon: 18.47, flow: "Deep-draft VLCC & Suez-bypass artery" },
  { id: "bering", name: "Bering Strait", lat: 65.75, lon: -168.9, flow: "Arctic Northern Sea Route Pacific chokepoint" }
];

function classifyShipType(code) {
  const t = Number(code) || 0;
  if (t >= 80 && t <= 89) return { label: "Tanker", color: "#fb923c" };
  if (t >= 70 && t <= 79) return { label: "Cargo / Container", color: "#34d399" };
  if (t >= 60 && t <= 69) return { label: "Passenger / Ferry", color: "#38bdf8" };
  if (t === 30) return { label: "Fishing", color: "#f472b6" };
  if (t >= 31 && t <= 39) return { label: "Tug / Work", color: "#fde047" };
  if (t >= 50 && t <= 59) return { label: "Pilot / SAR / Law", color: "#c084fc" };
  return { label: "Vessel (AIS)", color: "#a5f3fc" };
}

const shippingState = {
  enabled: false,
  loading: false,
  lastFetchMs: 0,
  lastBboxCenter: null,
  updatedUtc: "",
  source: "",
  totalLive: 0,
  vessels: [],
  hitTargets: [],
  deps: {},
  group: null,
  refreshTimer: null,
  viewportCheckTimer: null
};

function createShipSpriteTexture(THREE) {
  if (typeof document === "undefined" || !THREE) return null;
  const cvs = document.createElement("canvas");
  cvs.width = 48;
  cvs.height = 48;
  const ctx = cvs.getContext("2d");
  const g = ctx.createRadialGradient(24, 24, 2, 24, 24, 22);
  g.addColorStop(0.0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.92)");
  g.addColorStop(0.7, "rgba(255,255,255,0.28)");
  g.addColorStop(1.0, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 48, 48);
  const tex = new THREE.CanvasTexture(cvs);
  tex.needsUpdate = true;
  return tex;
}

function clearGroup(grp) {
  if (!grp) return;
  while (grp.children.length > 0) {
    const ch = grp.children[0];
    grp.remove(ch);
    if (ch.geometry) ch.geometry.dispose();
    if (ch.material) {
      if (Array.isArray(ch.material)) ch.material.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
      else { if (ch.material.map) ch.material.map.dispose(); ch.material.dispose(); }
    }
  }
}

function updateShippingPillUi() {
  const pill = document.getElementById("shipping-status-pill");
  const metaEl = document.getElementById("shipping-pill-meta");
  const statsEl = document.getElementById("shipping-pill-stats");
  const btn = document.getElementById("btn-shipping-ais");
  if (btn) btn.classList.toggle("shipping-active", shippingState.enabled);

  const isEarth = document.body?.dataset?.uiContext === "EARTH";
  if (shippingState.group) shippingState.group.visible = shippingState.enabled && isEarth;

  if (!pill) return;
  if (!shippingState.enabled || !isEarth) {
    pill.style.display = "none";
    window.__layoutGlobesOverlays?.();
    return;
  }

  pill.style.display = "block";
  if (metaEl) {
    metaEl.textContent = shippingState.loading
      ? "Syncing Global AIS..."
      : `${shippingState.updatedUtc || "Live"} (${shippingState.source || "Open AIS"})`;
  }
  if (statsEl) {
    statsEl.innerHTML = `
      <span style="color:#34d399;">Live Ships: <b>${shippingState.vessels.length.toLocaleString()}</b></span>
      <span style="color:#fde68a;">Chokepoints: <b>${STRATEGIC_CHOKEPOINTS.length}</b></span>
      <span style="color:#22d3ee;">Lanes: <b>${MAJOR_SHIPPING_CORRIDORS.length}</b></span>
    `;
  }
  window.__layoutGlobesOverlays?.();
}

function subdivideGreatCircleSurface(lat1, lon1, lat2, lon2, radius, latLonToVector3, maxStepDeg = 0.5) {
  const D2R = Math.PI / 180;
  const R2D = 180 / Math.PI;
  const phi1 = lat1 * D2R, lam1 = lon1 * D2R;
  const phi2 = lat2 * D2R, lam2 = lon2 * D2R;
  const ax = Math.cos(phi1) * Math.cos(lam1), ay = Math.sin(phi1), az = Math.cos(phi1) * Math.sin(lam1);
  const bx = Math.cos(phi2) * Math.cos(lam2), by = Math.sin(phi2), bz = Math.cos(phi2) * Math.sin(lam2);
  const dot = Math.max(-1, Math.min(1, ax * bx + ay * by + az * bz));
  const omega = Math.acos(dot);
  const steps = Math.max(4, Math.min(240, Math.ceil((omega * R2D) / maxStepDeg)));
  const sinOmega = Math.sin(omega);
  const out = [];

  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    let x, y, z;
    if (sinOmega < 1e-5) {
      x = ax + (bx - ax) * t;
      y = ay + (by - ay) * t;
      z = az + (bz - az) * t;
      const mag = Math.hypot(x, y, z) || 1;
      x /= mag; y /= mag; z /= mag;
    } else {
      const k0 = Math.sin((1 - t) * omega) / sinOmega;
      const k1 = Math.sin(t * omega) / sinOmega;
      x = k0 * ax + k1 * bx;
      y = k0 * ay + k1 * by;
      z = k0 * az + k1 * bz;
    }
    const lat = Math.asin(Math.max(-1, Math.min(1, y))) * R2D;
    const lon = Math.atan2(z, x) * R2D;
    out.push(latLonToVector3(lat, lon, radius));
  }
  return out;
}

function destinationLatLonLocal(lat, lon, distKm, bearingDeg) {
  const D2R = Math.PI / 180;
  const R2D = 180 / Math.PI;
  const delta = distKm / 6371.0;
  const brg = bearingDeg * D2R;
  const phi1 = lat * D2R;
  const lam1 = lon * D2R;
  const sinPhi2 = Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(brg);
  const phi2 = Math.asin(Math.max(-1, Math.min(1, sinPhi2)));
  const y = Math.sin(brg) * Math.sin(delta) * Math.cos(phi1);
  const x = Math.cos(delta) - Math.sin(phi1) * sinPhi2;
  const lam2 = lam1 + Math.atan2(y, x);
  return {
    lat: phi2 * R2D,
    lon: ((lam2 * R2D + 540.0) % 360.0) - 180.0
  };
}

function rebuildShipping3DGeometry() {
  const {
    THREE, globeGroup, earthSurfaceGroup, mountEarthSurfaceLayer,
    R_BASE_GLOBE, EARTH_SURFACE_EPSILON, EARTH_CORRIDOR_EPSILON, latLonToVector3
  } = shippingState.deps;
  if (!THREE || (!globeGroup && !earthSurfaceGroup) || !latLonToVector3) return;
  const surfaceEps = Number.isFinite(EARTH_SURFACE_EPSILON) ? EARTH_SURFACE_EPSILON : 0.004;
  const corridorEps = Number.isFinite(EARTH_CORRIDOR_EPSILON) ? EARTH_CORRIDOR_EPSILON : 0.006;

  if (!shippingState.group) {
    shippingState.group = new THREE.Group();
    shippingState.group.name = "maritime_shipping_ais_group";
  }
  if (typeof mountEarthSurfaceLayer === "function") {
    mountEarthSurfaceLayer(shippingState.group, { altitudeMode: "surface", layerId: "track-shipping" });
  } else {
    const parent = earthSurfaceGroup || globeGroup;
    if (shippingState.group.parent !== parent) parent.add(shippingState.group);
    shippingState.group.position.set(0, 0, 0);
    shippingState.group.rotation.set(0, 0, 0);
    shippingState.group.scale.set(1, 1, 1);
  }

  clearGroup(shippingState.group);
  const isEarth = document.body?.dataset?.uiContext === "EARTH";
  if (!shippingState.enabled || !isEarth) {
    shippingState.group.visible = false;
    return;
  }
  shippingState.group.visible = true;

  // 1. Major shipping corridors spherically subdivided along sea-level Earth surface
  const laneRadius = R_BASE_GLOBE + corridorEps;
  const laneMat = new THREE.LineBasicMaterial({
    color: 0x06b6d4,
    transparent: true,
    opacity: 0.44,
    depthTest: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3
  });
  for (const lane of MAJOR_SHIPPING_CORRIDORS) {
    const vecs = [];
    for (let i = 0; i < lane.pts.length - 1; i++) {
      const a = lane.pts[i];
      const b = lane.pts[i + 1];
      const segVecs = subdivideGreatCircleSurface(a[0], a[1], b[0], b[1], laneRadius, latLonToVector3, 0.5);
      for (let s = (i === 0 ? 0 : 1); s < segVecs.length; s++) {
        vecs.push(segVecs[s]);
      }
    }
    if (vecs.length >= 2) {
      const geom = new THREE.BufferGeometry().setFromPoints(vecs);
      geom.computeBoundingSphere();
      const line = new THREE.Line(geom, laneMat);
      line.renderOrder = 36;
      line.frustumCulled = false;
      shippingState.group.add(line);
    }
  }

  // 2. Chokepoints + live AIS vessels pinned strictly to R_BASE_GLOBE + surfaceEps (sea level)
  const pinRadius = R_BASE_GLOBE + surfaceEps;
  const verts = [];
  const colors = [];
  const cTmp = new THREE.Color();

  for (const cp of STRATEGIC_CHOKEPOINTS) {
    cTmp.set("#facc15");
    const v = latLonToVector3(cp.lat, cp.lon, pinRadius);
    verts.push(v.x, v.y, v.z);
    colors.push(cTmp.r, cTmp.g, cTmp.b);
  }

  for (const vsl of shippingState.vessels) {
    const cls = classifyShipType(vsl.shipType);
    cTmp.set(cls.color);
    const v = latLonToVector3(vsl.lat, vsl.lon, pinRadius);
    verts.push(v.x, v.y, v.z);
    colors.push(cTmp.r, cTmp.g, cTmp.b);
  }

  if (verts.length >= 3) {
    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    pGeom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    pGeom.computeBoundingSphere();
    const sprite = createShipSpriteTexture(THREE);
    const pMat = new THREE.PointsMaterial({
      size: 6.4,
      sizeAttenuation: false,
      map: sprite || undefined,
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      depthTest: true,
      depthWrite: false
    });
    const ptsMesh = new THREE.Points(pGeom, pMat);
    ptsMesh.renderOrder = 38;
    ptsMesh.frustumCulled = false;
    shippingState.group.add(ptsMesh);
  }
}

function openChokepointCard(cp) {
  const card = document.getElementById("selected-card");
  const cardName = document.getElementById("card-name");
  const cardDetails = document.getElementById("card-details");
  if (!card || !cardName || !cardDetails) return;
  card.style.borderColor = "#facc15";
  cardName.innerHTML = `<span style="color:#fde047;">⚓ ${escHtml(cp.name)}</span>`;
  cardDetails.innerHTML = `
    <div style="font-size:10px; color:#22d3ee; font-family:monospace;">Strategic Maritime Chokepoint</div>
    <div style="font-size:10px; color:#cbd5e1; margin-top:4px;">${escHtml(cp.flow)}</div>
    <div style="font-size:9.6px; color:#94a3b8; font-family:monospace; margin-top:4px;">Coords: ${cp.lat.toFixed(4)}°, ${cp.lon.toFixed(4)}°</div>
  `;
  card.style.display = "block";
  window.__layoutGlobesOverlays?.();
}

function openVesselCard(vsl) {
  const card = document.getElementById("selected-card");
  const cardName = document.getElementById("card-name");
  const cardDetails = document.getElementById("card-details");
  if (!card || !cardName || !cardDetails) return;
  const cls = classifyShipType(vsl.shipType);
  const dimParts = [];
  if (vsl.length && vsl.beam) dimParts.push(`${vsl.length}×${vsl.beam}m`);
  if (vsl.draught) dimParts.push(`Draft ${vsl.draught}m`);
  const dimLine = dimParts.length ? ` &bull; <b>Size:</b> ${escHtml(dimParts.join(" / "))}` : "";
  card.style.borderColor = cls.color || "#22d3ee";
  cardName.innerHTML = `<span style="color:${cls.color};">🚢 ${escHtml(vsl.name)}</span>${vsl.flag ? ` <span style="font-size:10px;color:#fde68a;">[${escHtml(vsl.flag)}]</span>` : ""}`;
  cardDetails.innerHTML = `
    <div style="display:flex; justify-content:space-between; font-size:10px; color:#94a3b8; font-family:monospace; margin-bottom:5px;">
      <span>Type: <b style="color:${cls.color};">${escHtml(cls.label)}</b></span>
      <span>MMSI: <b style="color:#fde68a;">${escHtml(vsl.mmsi)}</b></span>
    </div>
    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:5px;">
      <div style="background:rgba(15,23,42,0.8); padding:4px 6px; border-radius:5px; border:1px solid rgba(148,163,184,0.2);">
        <span style="font-size:8.6px; color:#94a3b8; display:block;">SPEED (SOG)</span>
        <b style="color:#34d399;">${vsl.sog} kt</b>
      </div>
      <div style="background:rgba(15,23,42,0.8); padding:4px 6px; border-radius:5px; border:1px solid rgba(148,163,184,0.2);">
        <span style="font-size:8.6px; color:#94a3b8; display:block;">COURSE / HDG</span>
        <b style="color:#38bdf8;">${vsl.cog}° / ${vsl.heading}°</b>
      </div>
      <div style="background:rgba(15,23,42,0.8); padding:4px 6px; border-radius:5px; border:1px solid rgba(148,163,184,0.2);">
        <span style="font-size:8.6px; color:#94a3b8; display:block;">DESTINATION</span>
        <b style="color:#fde68a;">${escHtml(vsl.destination || "--")}</b>
      </div>
    </div>
    <div style="font-size:9.4px; color:#94a3b8; font-family:monospace; margin-top:5px;">
      Call Sign: ${escHtml(vsl.callSign || "--")} &bull; IMO: ${escHtml(vsl.imo || "--")}${dimLine}<br/>
      Pos: ${vsl.lat.toFixed(4)}°, ${vsl.lon.toFixed(4)}° &bull; Feed: ${escHtml(vsl.source || "Open AIS")}${vsl.seenUtc ? ` &bull; ${escHtml(vsl.seenUtc)}` : ""}
    </div>
  `;
  card.style.display = "block";
  window.__layoutGlobesOverlays?.();
}

function getCameraAisBbox() {
  const cam = shippingState.deps.getCameraState?.();
  if (!cam || !Number.isFinite(cam.lat) || !Number.isFinite(cam.lon)) return null;
  const alt = Number(cam.altUnits) || 20;
  const halfLat = Math.max(1.5, Math.min(3.0, alt * 0.22));
  const halfLon = Math.max(2.0, Math.min(4.0, alt * 0.30));
  return {
    lat: cam.lat,
    lon: cam.lon,
    minLat: cam.lat - halfLat,
    maxLat: cam.lat + halfLat,
    minLon: cam.lon - halfLon,
    maxLon: cam.lon + halfLon
  };
}

export async function refreshShippingAis(force = false) {
  if (shippingState.loading) return;
  if (!window.globeDesktopAPI?.fetchShippingAis) return;
  shippingState.loading = true;
  updateShippingPillUi();
  try {
    const camBox = getCameraAisBbox();
    if (camBox) shippingState.lastBboxCenter = { lat: camBox.lat, lon: camBox.lon };
    const res = await window.globeDesktopAPI.fetchShippingAis({ force: Boolean(force), bbox: camBox, loadAll: true });
    if (res && shippingState.enabled) {
      shippingState.vessels = Array.isArray(res.vessels) ? res.vessels : [];
      shippingState.totalLive = res.totalLive || shippingState.vessels.length;
      shippingState.source = res.source || "Open AIS";
      shippingState.updatedUtc = res.updatedUtc || "";
      shippingState.lastFetchMs = res.fetchedMs || Date.now();
      rebuildShipping3DGeometry();
    }
  } catch (err) {
    console.warn("[SHIPPING REV 14.05] Fetch warning:", err.message);
  } finally {
    shippingState.loading = false;
    updateShippingPillUi();
  }
}

export function setShippingLayerEnabled(on) {
  shippingState.enabled = Boolean(on);
  updateShippingPillUi();
  if (shippingState.enabled) {
    rebuildShipping3DGeometry();
    refreshShippingAis(false);
    if (!shippingState.refreshTimer) {
      shippingState.refreshTimer = setInterval(() => {
        if (shippingState.enabled) refreshShippingAis(false);
      }, 60000);
    }
    if (!shippingState.viewportCheckTimer) {
      shippingState.viewportCheckTimer = setInterval(() => {
        if (!shippingState.enabled || shippingState.loading) return;
        const cam = shippingState.deps.getCameraState?.();
        const prev = shippingState.lastBboxCenter;
        if (cam && prev && (Date.now() - shippingState.lastFetchMs) > 6000) {
          if (Math.hypot(cam.lat - prev.lat, cam.lon - prev.lon) > 5.0) {
            refreshShippingAis(false);
          }
        }
      }, 2500);
    }
  } else {
    if (shippingState.refreshTimer) {
      clearInterval(shippingState.refreshTimer);
      shippingState.refreshTimer = null;
    }
    if (shippingState.viewportCheckTimer) {
      clearInterval(shippingState.viewportCheckTimer);
      shippingState.viewportCheckTimer = null;
    }
    shippingState.hitTargets.length = 0;
    clearGroup(shippingState.group);
    if (shippingState.group) shippingState.group.visible = false;
  }
}

function renderShipping2DOverlay({ labelsCtx, globeGroup, earthSurfaceGroup, camera, R_BASE_GLOBE, EARTH_SURFACE_EPSILON, latLonToVector3, THREE, showLabels, currentAlt }) {
  shippingState.hitTargets.length = 0;
  if (!shippingState.enabled || !labelsCtx || (!globeGroup && !earthSurfaceGroup) || !camera) return;
  if (document.body?.dataset?.uiContext !== "EARTH") return;

  const anchorGroup = earthSurfaceGroup || globeGroup;
  const surfaceEps = Number.isFinite(EARTH_SURFACE_EPSILON) ? EARTH_SURFACE_EPSILON : 0.004;
  const pinRadius = R_BASE_GLOBE + surfaceEps;

  // Keep surface group at exact 1:1 scale anchored on EarthSurfaceAnchorGroup (no altitude float/drift)
  if (shippingState.group) {
    shippingState.group.scale.set(1, 1, 1);
  }

  const altUnits = Number.isFinite(currentAlt) ? currentAlt : Math.max(0.01, camera.position.length() - R_BASE_GLOBE);
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const globeCenter = new THREE.Vector3();
  if (typeof anchorGroup.getWorldPosition === "function") anchorGroup.getWorldPosition(globeCenter);
  const camVec = camera.position.clone().sub(globeCenter);
  const camDist = camVec.length();
  const camNorm = camVec.clone().normalize();
  const horizonDotMin = R_BASE_GLOBE / Math.max(R_BASE_GLOBE + 0.0001, camDist);
  const worldPos = new THREE.Vector3();
  const aheadWorld = new THREE.Vector3();
  const dirNorm = new THREE.Vector3();

  // Draw strategic chokepoints pinned to sea-level surface
  for (const cp of STRATEGIC_CHOKEPOINTS) {
    latLonToVector3(cp.lat, cp.lon, pinRadius, worldPos);
    anchorGroup.localToWorld(worldPos);
    dirNorm.copy(worldPos).sub(globeCenter).normalize();
    if (dirNorm.dot(camNorm) < horizonDotMin) continue;
    const proj = worldPos.clone().project(camera);
    if (proj.z < -1 || proj.z > 1) continue;
    const sx = (proj.x * 0.5 + 0.5) * vw;
    const sy = (-proj.y * 0.5 + 0.5) * vh;
    if (sx < 0 || sx > vw || sy < 0 || sy > vh) continue;

    labelsCtx.save();
    labelsCtx.fillStyle = "rgba(250, 204, 21, 0.9)";
    labelsCtx.strokeStyle = "#09111f";
    labelsCtx.lineWidth = 1.6;
    labelsCtx.beginPath();
    labelsCtx.arc(sx, sy, 4.5, 0, Math.PI * 2);
    labelsCtx.fill();
    labelsCtx.stroke();
    if (showLabels) {
      labelsCtx.font = "700 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      const tw = labelsCtx.measureText(cp.name).width;
      labelsCtx.fillStyle = "rgba(9, 15, 29, 0.84)";
      labelsCtx.fillRect(sx + 6, sy - 7, tw + 6, 13);
      labelsCtx.fillStyle = "#fde68a";
      labelsCtx.fillText(cp.name, sx + 9, sy + 3);
    }
    labelsCtx.restore();
    shippingState.hitTargets.push({ kind: "chokepoint", x: sx, y: sy, r: 12, item: cp });
  }

  // Draw directional AIS ships within viewport pinned strictly to sea-level Earth coordinates
  let drawnVessels = 0;
  const maxDrawn = altUnits < 2.5 ? 500 : altUnits < 10.0 ? 320 : 200;
  const triScale = altUnits < 3.0 ? 1.15 : 0.95;
  for (const vsl of shippingState.vessels) {
    if (drawnVessels >= maxDrawn) break;
    latLonToVector3(vsl.lat, vsl.lon, pinRadius, worldPos);
    anchorGroup.localToWorld(worldPos);
    dirNorm.copy(worldPos).sub(globeCenter).normalize();
    if (dirNorm.dot(camNorm) < horizonDotMin) continue;
    const proj = worldPos.clone().project(camera);
    if (proj.z < -1 || proj.z > 1) continue;
    const sx = (proj.x * 0.5 + 0.5) * vw;
    const sy = (-proj.y * 0.5 + 0.5) * vh;
    if (sx < 0 || sx > vw || sy < 0 || sy > vh) continue;

    // Project 3 km forward along vessel heading inside Earth surface frame for rotation-locked orientation
    const hdgDeg = Number(vsl.heading || vsl.cog || 0);
    const aheadPt = destinationLatLonLocal(vsl.lat, vsl.lon, 3.0, hdgDeg);
    latLonToVector3(aheadPt.lat, aheadPt.lon, pinRadius, aheadWorld);
    anchorGroup.localToWorld(aheadWorld);
    aheadWorld.project(camera);
    const ax = (aheadWorld.x * 0.5 + 0.5) * vw;
    const ay = (-aheadWorld.y * 0.5 + 0.5) * vh;
    const dxH = ax - sx;
    const dyH = ay - sy;
    const rotRad = (dxH * dxH + dyH * dyH) > 0.01
      ? Math.atan2(dyH, dxH) + Math.PI * 0.5
      : (hdgDeg * Math.PI) / 180;

    drawnVessels++;
    const cls = classifyShipType(vsl.shipType);
    labelsCtx.save();
    labelsCtx.translate(sx, sy);
    labelsCtx.rotate(rotRad);
    labelsCtx.scale(triScale, triScale);
    labelsCtx.fillStyle = cls.color;
    labelsCtx.strokeStyle = "#09111f";
    labelsCtx.lineWidth = 1.05;
    labelsCtx.beginPath();
    labelsCtx.moveTo(0, -5.2);
    labelsCtx.lineTo(3.5, 4.2);
    labelsCtx.lineTo(-3.5, 4.2);
    labelsCtx.closePath();
    labelsCtx.fill();
    labelsCtx.stroke();
    labelsCtx.restore();

    if (showLabels && altUnits < 2.2 && drawnVessels <= 55 && !vsl.name.startsWith("MMSI")) {
      labelsCtx.save();
      labelsCtx.font = "600 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      labelsCtx.fillStyle = cls.color;
      labelsCtx.fillText(vsl.name.slice(0, 18), sx + 6, sy + 3);
      labelsCtx.restore();
    }

    shippingState.hitTargets.push({ kind: "vessel", x: sx, y: sy, r: 10, item: vsl });
  }
}

export function initMaritimeShippingEngine(deps = {}) {
  shippingState.deps = deps;
  if (window.__SHIPPING_ENGINE_INIT) return;
  window.__SHIPPING_ENGINE_INIT = true;

  const btn = document.getElementById("btn-shipping-ais");
  if (btn) {
    btn.addEventListener("click", (ev) => {
      if (ev.shiftKey && shippingState.enabled) refreshShippingAis(true);
      else setShippingLayerEnabled(!shippingState.enabled);
    });
  }
  if (typeof MutationObserver !== "undefined" && document.body) {
    new MutationObserver(() => {
      updateShippingPillUi();
    }).observe(document.body, { attributes: true, attributeFilter: ["data-ui-context"] });
  }

  window.__EARTH_2D_OVERLAY_HOOKS = window.__EARTH_2D_OVERLAY_HOOKS || [];
  window.__EARTH_2D_OVERLAY_HOOKS.push(renderShipping2DOverlay);

  window.__EARTH_HOVER_PICK_HOOKS = window.__EARTH_HOVER_PICK_HOOKS || [];
  window.__EARTH_HOVER_PICK_HOOKS.push((clientX, clientY) => {
    if (!shippingState.enabled) return null;
    let best = null;
    let bestD = 999;
    for (const h of shippingState.hitTargets) {
      const d = Math.hypot(clientX - h.x, clientY - h.y);
      if (d <= h.r && d < bestD) {
        bestD = d;
        best = h;
      }
    }
    if (!best) return null;

    if (best.kind === "chokepoint") {
      const cp = best.item;
      return {
        service: "SHIPPING_CHOKEPOINT",
        callSign: cp.name,
        lat: cp.lat,
        lon: cp.lon,
        renderTooltipHtml: () => `
          <div class="tt-header">
            <span class="tt-call" style="color:#fde047;">⚓ ${escHtml(cp.name)}</span>
            <span class="tt-freq">CHOKEPOINT</span>
          </div>
          <div class="tt-meta">${escHtml(cp.flow)}</div>`,
        onSelect: () => openChokepointCard(cp)
      };
    }

    const vsl = best.item;
    const cls = classifyShipType(vsl.shipType);
    return {
      service: "SHIPPING_VESSEL",
      callSign: vsl.name,
      lat: vsl.lat,
      lon: vsl.lon,
      renderTooltipHtml: () => `
        <div class="tt-header">
          <span class="tt-call" style="color:${cls.color};">🚢 ${escHtml(vsl.name)}</span>
          <span class="tt-freq">${vsl.sog} kt</span>
        </div>
        <div class="tt-meta">
          <div>${escHtml(cls.label)} &bull; MMSI ${escHtml(vsl.mmsi)}${vsl.flag ? ` (${escHtml(vsl.flag)})` : ""}</div>
          <div>HDG ${vsl.heading}° &bull; Dest: ${escHtml(vsl.destination || "--")}</div>
        </div>`,
      onSelect: () => openVesselCard(vsl)
    };
  });

  window.__MARITIME_SHIPPING_ENGINE = {
    getState: () => shippingState,
    setEnabled: setShippingLayerEnabled,
    refresh: refreshShippingAis
  };
  console.log("[SHIPPING REV 14.05] Earth-surface pinned corridors, chokepoints & multi-source live AIS vessels initialized.");
}
