/**
 * @file flooding_layer_engine.js
 * @module FloodingLayerEngine
 * @description
 * NOAA NWPS/AHPS River Flooding Gauges (Action/Minor/Moderate/Major) &
 * Active NWS Flood Warnings layer with 3D/2D occluded markers, hover tooltips,
 * and click-to-inspect SVG hydrograph cards.
 */

function escHtml(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const STATUS_STYLE = {
  major: { hex: "#d946ef", label: "MAJOR FLOOD", rank: 4 },
  moderate: { hex: "#ef4444", label: "MODERATE FLOOD", rank: 3 },
  minor: { hex: "#f97316", label: "MINOR FLOOD", rank: 2 },
  action: { hex: "#facc15", label: "ACTION STAGE", rank: 1 }
};

const floodState = {
  enabled: false,
  loading: false,
  lastFetchMs: 0,
  updatedUtc: "",
  gauges: [],
  floodAlerts: [],
  summary: { major: 0, moderate: 0, minor: 0, action: 0, alerts: 0 },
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

function updateFloodPillUi() {
  const pill = document.getElementById("flooding-status-pill");
  const metaEl = document.getElementById("flooding-pill-meta");
  const countsEl = document.getElementById("flooding-pill-counts");
  const btn = document.getElementById("btn-wx-flooding");
  if (btn) btn.classList.toggle("flood-active", floodState.enabled);

  if (!pill) return;
  if (!floodState.enabled || document.body?.dataset?.uiContext !== "EARTH") {
    pill.style.display = "none";
    window.__layoutGlobesOverlays?.();
    return;
  }

  pill.style.display = "block";
  if (metaEl) {
    metaEl.textContent = floodState.loading
      ? "Syncing NOAA NWPS..."
      : `${floodState.updatedUtc ? floodState.updatedUtc.slice(11, 16) + " UTC" : "Live"}`;
  }
  const s = floodState.summary || {};
  if (countsEl) {
    countsEl.innerHTML = `
      <span style="color:#d946ef;">Major: <b>${s.major || 0}</b></span>
      <span style="color:#ef4444;">Mod: <b>${s.moderate || 0}</b></span>
      <span style="color:#f97316;">Minor: <b>${s.minor || 0}</b></span>
      <span style="color:#facc15;">Action: <b>${s.action || 0}</b></span>
      <span style="color:#38bdf8;">Alerts: <b>${s.alerts || 0}</b></span>
    `;
  }
  window.__layoutGlobesOverlays?.();
}

function rebuildFlood3DGeometry() {
  const { THREE, globeGroup, R_BASE_GLOBE, latLonToVector3 } = floodState.deps;
  if (!THREE || !globeGroup || !latLonToVector3) return;
  if (!floodState.group) {
    floodState.group = new THREE.Group();
    floodState.group.name = "noaa_nwps_flooding_group";
    globeGroup.add(floodState.group);
  }
  clearGroup(floodState.group);
  if (!floodState.enabled) return;

  const verts = [];
  const colors = [];
  const cTmp = new THREE.Color();

  for (const g of floodState.gauges) {
    const st = STATUS_STYLE[g.status] || STATUS_STYLE.action;
    cTmp.set(st.hex);
    const v = latLonToVector3(g.lat, g.lon, R_BASE_GLOBE);
    verts.push(v.x, v.y, v.z);
    colors.push(cTmp.r, cTmp.g, cTmp.b);
  }

  if (verts.length >= 3) {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 6.2,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthTest: true,
      depthWrite: false
    });
    const ptsMesh = new THREE.Points(geom, mat);
    ptsMesh.renderOrder = 34;
    floodState.group.add(ptsMesh);
  }

  for (const al of floodState.floodAlerts) {
    const lineColor = /Flash Flood Warning|Flood Warning/i.test(al.event) ? "#ef4444" : "#38bdf8";
    const mat = new THREE.LineBasicMaterial({
      color: new THREE.Color(lineColor),
      transparent: true,
      opacity: 0.85,
      depthTest: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });
    for (const ring of al.rings || []) {
      if (!Array.isArray(ring) || ring.length < 3) continue;
      const pts = [];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        pts.push(latLonToVector3(a[0], a[1], R_BASE_GLOBE));
        if (i < ring.length - 1) {
          const b = ring[i + 1];
          const distDeg = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (distDeg > 0.35) {
            const steps = Math.min(48, Math.ceil(distDeg / 0.35));
            for (let s = 1; s < steps; s++) {
              const t = s / steps;
              pts.push(latLonToVector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, R_BASE_GLOBE));
            }
          }
        }
      }
      const geom = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(geom, mat);
      line.renderOrder = 33;
      floodState.group.add(line);
    }
  }
}

function buildHydrographSvg(detail, gauge) {
  const obs = Array.isArray(detail?.observedSeries) ? detail.observedSeries : [];
  const fcst = Array.isArray(detail?.forecastSeries) ? detail.forecastSeries : [];
  const combined = [...obs, ...fcst];
  if (combined.length < 2) {
    return `<div style="font-size:9.8px; color:#94a3b8; margin-top:6px;">No stageflow time-series points returned for ${escHtml(gauge.lid)}.</div>`;
  }

  const values = combined.map((p) => p.primary);
  for (const s of [gauge.actionStage, gauge.minorStage, gauge.moderateStage, gauge.majorStage]) {
    if (Number.isFinite(s)) values.push(s);
  }
  const minVal = Math.min(...values) - 0.5;
  const maxVal = Math.max(...values) + 0.5;
  const span = Math.max(0.5, maxVal - minVal);
  const w = 360, h = 112, padL = 34, padR = 8, padT = 10, padB = 18;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const totalN = combined.length;

  const toX = (idx) => padL + (idx / Math.max(1, totalN - 1)) * plotW;
  const toY = (val) => padT + (1 - (val - minVal) / span) * plotH;

  let thresholdLines = "";
  const thDefs = [
    { val: gauge.majorStage, color: "#d946ef", label: "Maj" },
    { val: gauge.moderateStage, color: "#ef4444", label: "Mod" },
    { val: gauge.minorStage, color: "#f97316", label: "Min" },
    { val: gauge.actionStage, color: "#facc15", label: "Act" }
  ];
  for (const th of thDefs) {
    if (!Number.isFinite(th.val)) continue;
    const y = toY(th.val).toFixed(1);
    thresholdLines += `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="${th.color}" stroke-width="1" stroke-dasharray="3,3" stroke-opacity="0.7" />`;
    thresholdLines += `<text x="3" y="${Number(y) + 3}" fill="${th.color}" font-size="8" font-family="monospace">${th.label}</text>`;
  }

  const obsPts = obs.map((p, i) => `${toX(i).toFixed(1)},${toY(p.primary).toFixed(1)}`).join(" ");
  const fcstStartIdx = Math.max(0, obs.length - 1);
  const fcstAnchor = obs.length ? [obs[obs.length - 1], ...fcst] : fcst;
  const fcstPts = fcstAnchor.map((p, i) => `${toX(fcstStartIdx + i).toFixed(1)},${toY(p.primary).toFixed(1)}`).join(" ");

  return `
    <div style="margin-top:7px; padding:6px; border-radius:7px; background:rgba(9,14,26,0.9); border:1px solid rgba(56,189,248,0.28);">
      <div style="display:flex; justify-content:space-between; font-size:9px; color:#cbd5e1; margin-bottom:3px; font-family:monospace;">
        <span>NOAA NWPS Hydrograph (${escHtml(gauge.units || "ft")})</span>
        <span><b style="color:#38bdf8;">— Obs</b> &nbsp; <b style="color:#fde047;">-- Fcst</b></span>
      </div>
      <svg viewBox="0 0 ${w} ${h}" style="width:100%; height:auto; display:block;">
        <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="rgba(15,23,42,0.7)" stroke="rgba(148,163,184,0.25)" />
        ${thresholdLines}
        ${obsPts ? `<polyline fill="none" stroke="#38bdf8" stroke-width="2" points="${obsPts}" />` : ""}
        ${fcstPts ? `<polyline fill="none" stroke="#fde047" stroke-width="2" stroke-dasharray="4,3" points="${fcstPts}" />` : ""}
        <text x="${padL}" y="${h - 4}" fill="#94a3b8" font-size="8" font-family="monospace">Min ${minVal.toFixed(1)}</text>
        <text x="${w - padR - 58}" y="${h - 4}" fill="#94a3b8" font-size="8" font-family="monospace">Max ${maxVal.toFixed(1)} ${escHtml(gauge.units || "ft")}</text>
      </svg>
    </div>`;
}

async function openFloodGaugeCard(gauge) {
  const card = document.getElementById("selected-card");
  const cardName = document.getElementById("card-name");
  const cardDetails = document.getElementById("card-details");
  if (!card || !cardName || !cardDetails) return;

  const st = STATUS_STYLE[gauge.status] || STATUS_STYLE.action;
  const units = gauge.units || "ft";
  cardName.innerHTML = `<span style="color:${st.hex};">🌊 ${escHtml(gauge.name)}</span> <span style="font-size:11px; color:#94a3b8;">(${escHtml(gauge.lid)})</span>`;

  const renderBody = (hydroHtml) => {
    cardDetails.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px;">
        <span style="padding:2px 7px; border-radius:5px; font-weight:800; font-size:10px; background:rgba(15,23,42,0.9); border:1px solid ${st.hex}; color:${st.hex};">${escHtml(st.label)}</span>
        <span style="font-family:monospace; font-size:10px; color:#7dd3fc;">${escHtml(gauge.waterbody || "River Gauge")}${gauge.state ? `, ${escHtml(gauge.state)}` : ""}</span>
      </div>
      <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:5px; margin-top:5px;">
        <div style="background:rgba(15,23,42,0.8); padding:4px 6px; border-radius:5px; border:1px solid rgba(148,163,184,0.2);">
          <span style="font-size:8.6px; color:#94a3b8; display:block;">OBSERVED</span>
          <b style="font-size:11px; color:#38bdf8;">${gauge.observed != null ? `${gauge.observed} ${escHtml(units)}` : "--"}</b>
        </div>
        <div style="background:rgba(15,23,42,0.8); padding:4px 6px; border-radius:5px; border:1px solid rgba(148,163,184,0.2);">
          <span style="font-size:8.6px; color:#94a3b8; display:block;">FORECAST PEAK</span>
          <b style="font-size:11px; color:#fde047;">${gauge.forecast != null ? `${gauge.forecast} ${escHtml(units)}` : "--"}</b>
        </div>
        <div style="background:rgba(15,23,42,0.8); padding:4px 6px; border-radius:5px; border:1px solid rgba(148,163,184,0.2);">
          <span style="font-size:8.6px; color:#94a3b8; display:block;">MINOR / MOD / MAJ</span>
          <b style="font-size:9.8px; color:#e2e8f0;">${gauge.minorStage ?? "-"} / ${gauge.moderateStage ?? "-"} / ${gauge.majorStage ?? "-"}</b>
        </div>
      </div>
      ${hydroHtml}
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-top:6px;">
        <span style="font-size:9.3px; color:#94a3b8; font-family:monospace;">WFO: ${escHtml(gauge.wfo || "--")} &bull; ${escHtml(gauge.obstime || "")}</span>
        <button type="button" class="clean-pill-btn" data-ext-url="${escHtml(gauge.url)}" style="border-color:#38bdf8; color:#bae6fd;">NOAA NWPS Page ↗</button>
      </div>
    `;
    card.style.display = "block";
    window.__layoutGlobesOverlays?.();
  };

  renderBody(`<div style="font-size:9.6px; color:#7dd3fc; margin-top:6px;">⏳ Loading NOAA NWPS stageflow hydrograph for ${escHtml(gauge.lid)}...</div>`);

  if (window.globeDesktopAPI?.fetchGaugeDetail) {
    try {
      const detail = await window.globeDesktopAPI.fetchGaugeDetail(gauge.lid);
      if (card.style.display !== "none") {
        renderBody(buildHydrographSvg(detail, gauge));
      }
    } catch (_e) {}
  }
}

function openFloodAlertCard(al) {
  const card = document.getElementById("selected-card");
  const cardName = document.getElementById("card-name");
  const cardDetails = document.getElementById("card-details");
  if (!card || !cardName || !cardDetails) return;
  cardName.innerHTML = `<span style="color:#38bdf8;">⚠️ ${escHtml(al.event)}</span>`;
  cardDetails.innerHTML = `
    <div style="font-size:10.5px; font-weight:700; color:#fde68a; margin-bottom:4px;">${escHtml(al.headline)}</div>
    <div style="font-size:9.8px; color:#94a3b8; margin-bottom:5px;">Areas: ${escHtml(al.areaDesc)}</div>
    <div style="font-size:10px; color:#e2e8f0; max-height:140px; overflow-y:auto; white-space:pre-wrap; background:rgba(15,23,42,0.78); padding:6px; border-radius:6px;">${escHtml(al.description)}</div>
  `;
  card.style.display = "block";
  window.__layoutGlobesOverlays?.();
}

export async function refreshFloodingData(force = false) {
  if (floodState.loading) return;
  if (!window.globeDesktopAPI?.fetchFloodGauges) return;
  floodState.loading = true;
  updateFloodPillUi();
  try {
    const res = await window.globeDesktopAPI.fetchFloodGauges(force);
    if (res && res.ok) {
      floodState.gauges = Array.isArray(res.gauges) ? res.gauges : [];
      floodState.floodAlerts = Array.isArray(res.floodAlerts) ? res.floodAlerts : [];
      floodState.summary = res.summary || { major: 0, moderate: 0, minor: 0, action: 0, alerts: 0 };
      floodState.updatedUtc = res.updatedUtc || new Date().toISOString();
      floodState.lastFetchMs = Date.now();
      rebuildFlood3DGeometry();
    }
  } catch (err) {
    console.warn("[FLOODING REV 14.00] Fetch warning:", err.message);
  } finally {
    floodState.loading = false;
    updateFloodPillUi();
  }
}

export function setFloodingLayerEnabled(on) {
  floodState.enabled = Boolean(on);
  updateFloodPillUi();
  rebuildFlood3DGeometry();
  if (floodState.enabled) {
    refreshFloodingData(false);
    if (!floodState.refreshTimer) {
      floodState.refreshTimer = setInterval(() => {
        if (floodState.enabled) refreshFloodingData(false);
      }, 300000);
    }
  }
}

function renderFlooding2DOverlay({ labelsCtx, globeGroup, camera, R_BASE_GLOBE, latLonToVector3, THREE, currentAlt, showLabels }) {
  floodState.hitTargets.length = 0;
  if (!floodState.enabled || !labelsCtx || !globeGroup || !camera) return;
  if (document.body?.dataset?.uiContext !== "EARTH") return;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const camNorm = camera.position.clone().normalize();
  const altUnits = Number.isFinite(currentAlt) ? currentAlt : Math.max(0.001, camera.position.length() - R_BASE_GLOBE);
  const horizonDotMin = R_BASE_GLOBE / (R_BASE_GLOBE + altUnits);
  const worldPos = new THREE.Vector3();

  // Render active flood alerts first (lower priority than gauge dots)
  for (const al of floodState.floodAlerts) {
    latLonToVector3(al.centroidLat, al.centroidLon, R_BASE_GLOBE, worldPos);
    globeGroup.localToWorld(worldPos);
    if (worldPos.clone().normalize().dot(camNorm) < horizonDotMin) continue;
    const proj = worldPos.clone().project(camera);
    if (proj.z < -1 || proj.z > 1) continue;
    const sx = (proj.x * 0.5 + 0.5) * vw;
    const sy = (-proj.y * 0.5 + 0.5) * vh;
    if (sx < 0 || sx > vw || sy < 0 || sy > vh) continue;

    labelsCtx.save();
    labelsCtx.fillStyle = "rgba(14, 165, 233, 0.9)";
    labelsCtx.strokeStyle = "#082f49";
    labelsCtx.lineWidth = 1.5;
    labelsCtx.beginPath();
    labelsCtx.arc(sx, sy, 4, 0, Math.PI * 2);
    labelsCtx.fill();
    labelsCtx.stroke();
    labelsCtx.restore();

    floodState.hitTargets.push({ kind: "alert", x: sx, y: sy, r: 11, item: al });
  }

  let drawnLabels = 0;
  for (const g of floodState.gauges) {
    latLonToVector3(g.lat, g.lon, R_BASE_GLOBE, worldPos);
    globeGroup.localToWorld(worldPos);
    if (worldPos.clone().normalize().dot(camNorm) < horizonDotMin) continue;
    const proj = worldPos.clone().project(camera);
    if (proj.z < -1 || proj.z > 1) continue;
    const sx = (proj.x * 0.5 + 0.5) * vw;
    const sy = (-proj.y * 0.5 + 0.5) * vh;
    if (sx < -15 || sx > vw + 15 || sy < -15 || sy > vh + 15) continue;

    const st = STATUS_STYLE[g.status] || STATUS_STYLE.action;
    const size = g.severityRank >= 3 ? 6 : 4.6;
    labelsCtx.save();
    labelsCtx.translate(sx, sy);
    labelsCtx.rotate(Math.PI / 4);
    labelsCtx.fillStyle = st.hex;
    labelsCtx.strokeStyle = "#09111f";
    labelsCtx.lineWidth = 1.5;
    labelsCtx.fillRect(-size / 2, -size / 2, size, size);
    labelsCtx.strokeRect(-size / 2, -size / 2, size, size);
    labelsCtx.restore();

    if (showLabels && (g.severityRank >= 2 || drawnLabels < 30) && drawnLabels < 55) {
      drawnLabels++;
      labelsCtx.save();
      labelsCtx.font = "700 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      const txt = `${g.lid}${g.observed != null ? ` ${g.observed}${g.units || "ft"}` : ""}`;
      const tw = labelsCtx.measureText(txt).width;
      labelsCtx.fillStyle = "rgba(9, 15, 29, 0.82)";
      labelsCtx.fillRect(sx + 6, sy - 7, tw + 6, 13);
      labelsCtx.fillStyle = st.hex;
      labelsCtx.fillText(txt, sx + 9, sy + 3);
      labelsCtx.restore();
    }

    floodState.hitTargets.push({ kind: "gauge", x: sx, y: sy, r: 12, item: g });
  }
}

export function initFloodingLayerEngine(deps = {}) {
  floodState.deps = deps;
  if (window.__FLOODING_ENGINE_INIT) return;
  window.__FLOODING_ENGINE_INIT = true;

  const btn = document.getElementById("btn-wx-flooding");
  if (btn) {
    btn.addEventListener("click", (ev) => {
      if (ev.shiftKey && floodState.enabled) {
        refreshFloodingData(true);
      } else {
        setFloodingLayerEnabled(!floodState.enabled);
      }
    });
  }

  window.__EARTH_2D_OVERLAY_HOOKS = window.__EARTH_2D_OVERLAY_HOOKS || [];
  window.__EARTH_2D_OVERLAY_HOOKS.push(renderFlooding2DOverlay);

  window.__EARTH_HOVER_PICK_HOOKS = window.__EARTH_HOVER_PICK_HOOKS || [];
  window.__EARTH_HOVER_PICK_HOOKS.push((clientX, clientY) => {
    if (!floodState.enabled) return null;
    let best = null;
    let bestD = 999;
    for (const h of floodState.hitTargets) {
      const d = Math.hypot(clientX - h.x, clientY - h.y);
      if (d <= h.r && d < bestD) {
        bestD = d;
        best = h;
      }
    }
    if (!best) return null;

    if (best.kind === "gauge") {
      const g = best.item;
      const st = STATUS_STYLE[g.status] || STATUS_STYLE.action;
      return {
        service: "FLOOD_GAUGE",
        callSign: g.lid,
        lat: g.lat,
        lon: g.lon,
        renderTooltipHtml: () => `
          <div class="tt-header">
            <span class="tt-call" style="color:${st.hex};">🌊 ${escHtml(g.lid)} — ${escHtml(st.label)}</span>
            <span class="tt-freq" style="color:#38bdf8;">${g.observed != null ? `${g.observed} ${escHtml(g.units || "ft")}` : "--"}</span>
          </div>
          <div class="tt-meta">
            <div><b>${escHtml(g.name)}</b></div>
            <div>${escHtml(g.waterbody || "")}${g.state ? `, ${escHtml(g.state)}` : ""}</div>
            <div>Forecast: ${g.forecast != null ? `${g.forecast} ${escHtml(g.units || "ft")}` : "--"} &bull; Minor/Mod/Maj: ${g.minorStage ?? "-"}/${g.moderateStage ?? "-"}/${g.majorStage ?? "-"}</div>
            <div style="color:#7dd3fc;">Click for interactive hydrograph &amp; NWS details</div>
          </div>`,
        onSelect: () => openFloodGaugeCard(g)
      };
    }

    const al = best.item;
    return {
      service: "FLOOD_ALERT",
      callSign: al.event,
      lat: al.centroidLat,
      lon: al.centroidLon,
      renderTooltipHtml: () => `
        <div class="tt-header">
          <span class="tt-call" style="color:#38bdf8;">⚠️ ${escHtml(al.event)}</span>
          <span class="tt-freq">${escHtml(al.severity)}</span>
        </div>
        <div class="tt-meta">
          <div>${escHtml(al.headline)}</div>
          <div>${escHtml(al.areaDesc.slice(0, 120))}</div>
        </div>`,
      onSelect: () => openFloodAlertCard(al)
    };
  });

  window.__FLOODING_ENGINE = {
    getState: () => floodState,
    setEnabled: setFloodingLayerEnabled,
    refresh: refreshFloodingData
  };
  console.log("[FLOODING REV 14.00] NOAA NWPS river flooding & flood alerts layer initialized.");
}
