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
  updatedUtc: "",
  source: "",
  totalLive: 0,
  vessels: [],
  hitTargets: [],
  deps: {},
  group: null,
  refreshTimer: null
};

function clearGroup(grp) {
  if (!grp) return;
  while (grp.children.length > 0) {
    const ch = grp.children[0];
    grp.remove(ch);
    if (ch.geometry) ch.geometry.dispose();
    if (ch.material) ch.material.dispose();
  }
}

function updateShippingPillUi() {
  const pill = document.getElementById("shipping-status-pill");
  const metaEl = document.getElementById("shipping-pill-meta");
  const statsEl = document.getElementById("shipping-pill-stats");
  const btn = document.getElementById("btn-shipping-ais");
  if (btn) btn.classList.toggle("shipping-active", shippingState.enabled);

  if (!pill) return;
  if (!shippingState.enabled || document.body?.dataset?.uiContext !== "EARTH") {
    pill.style.display = "none";
    window.__layoutGlobesOverlays?.();
    return;
  }

  pill.style.display = "block";
  if (metaEl) {
    metaEl.textContent = shippingState.loading
      ? "Syncing Open AIS..."
      : `${shippingState.updatedUtc || "Live"}`;
  }
  if (statsEl) {
    statsEl.innerHTML = `
      <span style="color:#34d399;">AIS Live: <b>${shippingState.vessels.length.toLocaleString()}</b></span>
      <span style="color:#fde68a;">Chokepoints: <b>${STRATEGIC_CHOKEPOINTS.length}</b></span>
      <span style="color:#22d3ee;">Lanes: <b>${MAJOR_SHIPPING_CORRIDORS.length}</b></span>
    `;
  }
  window.__layoutGlobesOverlays?.();
}

function rebuildShipping3DGeometry() {
  const { THREE, globeGroup, R_BASE_GLOBE, latLonToVector3 } = shippingState.deps;
  if (!THREE || !globeGroup || !latLonToVector3) return;
  if (!shippingState.group) {
    shippingState.group = new THREE.Group();
    shippingState.group.name = "maritime_shipping_ais_group";
    globeGroup.add(shippingState.group);
  }
  clearGroup(shippingState.group);
  if (!shippingState.enabled) return;

  // 1. Major shipping corridors subdivided along sphere surface
  const laneMat = new THREE.LineBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.45 });
  for (const lane of MAJOR_SHIPPING_CORRIDORS) {
    const vecs = [];
    for (let i = 0; i < lane.pts.length; i++) {
      const a = lane.pts[i];
      vecs.push(latLonToVector3(a[0], a[1], R_BASE_GLOBE + 0.14));
      if (i < lane.pts.length - 1) {
        const b = lane.pts[i + 1];
        const steps = Math.max(4, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          vecs.push(latLonToVector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, R_BASE_GLOBE + 0.14));
        }
      }
    }
    const geom = new THREE.BufferGeometry().setFromPoints(vecs);
    shippingState.group.add(new THREE.Line(geom, laneMat));
  }

  // 2. Chokepoints + live AIS vessels
  const verts = [];
  const colors = [];
  const cTmp = new THREE.Color();

  for (const cp of STRATEGIC_CHOKEPOINTS) {
    cTmp.set("#facc15");
    const v = latLonToVector3(cp.lat, cp.lon, R_BASE_GLOBE + 0.28);
    verts.push(v.x, v.y, v.z);
    colors.push(cTmp.r, cTmp.g, cTmp.b);
  }

  for (const vsl of shippingState.vessels) {
    const cls = classifyShipType(vsl.shipType);
    cTmp.set(cls.color);
    const v = latLonToVector3(vsl.lat, vsl.lon, R_BASE_GLOBE + 0.25);
    verts.push(v.x, v.y, v.z);
    colors.push(cTmp.r, cTmp.g, cTmp.b);
  }

  if (verts.length >= 3) {
    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    pGeom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const pMat = new THREE.PointsMaterial({
      size: 4.5,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.92
    });
    shippingState.group.add(new THREE.Points(pGeom, pMat));
  }
}

function openChokepointCard(cp) {
  const card = document.getElementById("selected-card");
  const cardName = document.getElementById("card-name");
  const cardDetails = document.getElementById("card-details");
  if (!card || !cardName || !cardDetails) return;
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
  cardName.innerHTML = `<span style="color:${cls.color};">🚢 ${escHtml(vsl.name)}</span>`;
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
      Call Sign: ${escHtml(vsl.callSign || "--")} &bull; IMO: ${escHtml(vsl.imo || "--")} &bull; Pos: ${vsl.lat.toFixed(4)}°, ${vsl.lon.toFixed(4)}°
    </div>
  `;
  card.style.display = "block";
  window.__layoutGlobesOverlays?.();
}

export async function refreshShippingAis(force = false) {
  if (shippingState.loading) return;
  if (!window.globeDesktopAPI?.fetchShippingAis) return;
  shippingState.loading = true;
  updateShippingPillUi();
  try {
    const res = await window.globeDesktopAPI.fetchShippingAis(force);
    if (res) {
      shippingState.vessels = Array.isArray(res.vessels) ? res.vessels : [];
      shippingState.totalLive = res.totalLive || shippingState.vessels.length;
      shippingState.source = res.source || "Open AIS";
      shippingState.updatedUtc = res.updatedUtc || "";
      shippingState.lastFetchMs = Date.now();
      rebuildShipping3DGeometry();
    }
  } catch (err) {
    console.warn("[SHIPPING REV 14.00] Fetch warning:", err.message);
  } finally {
    shippingState.loading = false;
    updateShippingPillUi();
  }
}

export function setShippingLayerEnabled(on) {
  shippingState.enabled = Boolean(on);
  updateShippingPillUi();
  rebuildShipping3DGeometry();
  if (shippingState.enabled) {
    refreshShippingAis(false);
    if (!shippingState.refreshTimer) {
      shippingState.refreshTimer = setInterval(() => {
        if (shippingState.enabled) refreshShippingAis(false);
      }, 60000);
    }
  }
}

function renderShipping2DOverlay({ labelsCtx, globeGroup, camera, R_BASE_GLOBE, latLonToVector3, THREE, showLabels, currentAlt }) {
  shippingState.hitTargets.length = 0;
  if (!shippingState.enabled || !labelsCtx || !globeGroup || !camera) return;
  if (document.body?.dataset?.uiContext !== "EARTH") return;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const camNorm = camera.position.clone().normalize();
  const worldPos = new THREE.Vector3();

  // Draw strategic chokepoints
  for (const cp of STRATEGIC_CHOKEPOINTS) {
    latLonToVector3(cp.lat, cp.lon, R_BASE_GLOBE + 0.28, worldPos);
    globeGroup.localToWorld(worldPos);
    if (worldPos.clone().normalize().dot(camNorm) < 0.04) continue;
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

  // Draw directional AIS ships within viewport
  let drawnVessels = 0;
  const maxDrawn = currentAlt < 2.5 ? 240 : 120;
  for (const vsl of shippingState.vessels) {
    if (drawnVessels >= maxDrawn) break;
    latLonToVector3(vsl.lat, vsl.lon, R_BASE_GLOBE + 0.25, worldPos);
    globeGroup.localToWorld(worldPos);
    if (worldPos.clone().normalize().dot(camNorm) < 0.05) continue;
    const proj = worldPos.clone().project(camera);
    if (proj.z < -1 || proj.z > 1) continue;
    const sx = (proj.x * 0.5 + 0.5) * vw;
    const sy = (-proj.y * 0.5 + 0.5) * vh;
    if (sx < 0 || sx > vw || sy < 0 || sy > vh) continue;

    drawnVessels++;
    const cls = classifyShipType(vsl.shipType);
    const rotRad = ((Number(vsl.heading) || 0) * Math.PI) / 180;
    labelsCtx.save();
    labelsCtx.translate(sx, sy);
    labelsCtx.rotate(rotRad);
    labelsCtx.fillStyle = cls.color;
    labelsCtx.strokeStyle = "#09111f";
    labelsCtx.lineWidth = 1;
    labelsCtx.beginPath();
    labelsCtx.moveTo(0, -5);
    labelsCtx.lineTo(3.4, 4);
    labelsCtx.lineTo(-3.4, 4);
    labelsCtx.closePath();
    labelsCtx.fill();
    labelsCtx.stroke();
    labelsCtx.restore();

    if (showLabels && currentAlt < 1.2 && drawnVessels <= 40 && !vsl.name.startsWith("MMSI")) {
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
          <div>${escHtml(cls.label)} &bull; MMSI ${escHtml(vsl.mmsi)}</div>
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
  console.log("[SHIPPING REV 14.00] Global shipping corridors, chokepoints & open AIS engine initialized.");
}
