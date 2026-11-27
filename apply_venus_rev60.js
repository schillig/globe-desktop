#!/usr/bin/env node
// apply_venus_rev60.js — Adds Venus (REV 6.0) to Globes & updates Globe XML Prompt.xml
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const INDEX_PATH = path.join(ROOT, 'index.html');
const RENDERER_PATH = path.join(ROOT, 'renderer.js');
const VENUS_PATH = path.join(ROOT, 'venus_engine.js');
const XML_PATH = path.join(ROOT, 'Globe XML Prompt.xml');

if (!fs.existsSync(VENUS_PATH)) {
  console.error('[ERROR] Save venus_engine.js in the project root first, then run node apply_venus_rev60.js.');
  process.exit(1);
}

// 1. Patch index.html (REV 6.0 + 4x2 planetary button grid)
let html = fs.readFileSync(INDEX_PATH, 'utf8');
html = html.replace(/>REV\s+[0-9.]+<\/span>/, '>REV 6.0</span>');
html = html.replace(
  /(<div class="controls-grid" style="grid-template-columns: )repeat\(7, 1fr\)(; margin-bottom: 0;">\s*<button id="btn-focus-earth")/,
  '$1repeat(4, 1fr)$2'
);
html = html.replace(
  'Toggle 3D Lunar, Mercury &amp; Heliocentric Ecliptic Orbital Path Rings',
  'Toggle 3D Lunar, Mercury, Venus &amp; Heliocentric Ecliptic Orbital Path Rings'
);
fs.writeFileSync(INDEX_PATH, html, 'utf8');
console.log('[OK] Updated index.html -> REV 6.0 & 4x2 planetary focus grid');

// 2. Patch renderer.js (idempotent)
let js = fs.readFileSync(RENDERER_PATH, 'utf8');

// 2a. Ensure #btn-focus-venus exits Sun lock mode
if (!js.includes('#btn-focus-venus')) {
  js = js.replace(
    't.closest("#btn-focus-earth, #btn-focus-cislunar, #btn-focus-moon, #btn-focus-mercury, #btn-reset")',
    't.closest("#btn-focus-earth, #btn-focus-cislunar, #btn-focus-moon, #btn-focus-mercury, #btn-focus-venus, #btn-reset")'
  );
}

// 2b. Instantiate venusSystem right after mercurySystem
if (!js.includes('window.__VENUS_SYSTEM = venusSystem')) {
  js = js.replace(
    'window.__MERCURY_SYSTEM = mercurySystem;',
    `window.__MERCURY_SYSTEM = mercurySystem;\nconst venusSystem = createVenusPlanetarySystem(globeGroup, renderer, solarState.sunUnitVec, heliocentricSolarSystem);\nwindow.__VENUS_SYSTEM = venusSystem;`
  );
}

// 2c. Append self-contained Venus Camera, Orbit, HUD & Diagnostic Controller
const VENUS_MARKER = '// === [START: VENUS_PLANETARY_CAMERA_AND_HUD_REV60] ===';
if (!js.includes(VENUS_MARKER)) {
  const venusBlock = `
${VENUS_MARKER}
(function installVenusCameraAndHudController() {
  const venusCam = {
    active: false,
    lat: 18.0,
    lon: 12.0,
    altUnits: 230.0,
    targetAltUnits: 230.0,
    minAlt: 12.0,
    maxAlt: 1800.0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    velLat: 0,
    velLon: 0,
    hoveredSite: null,
    modeBtnBox: null,
    frameCount: 0
  };

  window.__VENUS_LOCK_ACTIVE = false;
  window.__VENUS_DIAGNOSTICS = { rev: '6.0', ready: false, focusActive: false, frameCount: 0, lastError: null };

  const _vCamPos = new THREE.Vector3();
  const _vLocal = new THREE.Vector3();
  const _vWorld = new THREE.Vector3();
  const _vProj = new THREE.Vector3();
  const _vToCam = new THREE.Vector3();
  const _vNormal = new THREE.Vector3();

  function setVenusFocus(enable) {
    venusCam.active = Boolean(enable);
    window.__VENUS_LOCK_ACTIVE = venusCam.active;
    const btnVenus = document.getElementById('btn-focus-venus');
    if (btnVenus) btnVenus.classList.toggle('active', venusCam.active);

    if (venusCam.active) {
      if (window.__SUN_LOCK_ACTIVE && typeof window.__exitSunSpotsView === 'function') {
        window.__exitSunSpotsView('EARTH');
      }
      if (typeof lunarCameraState !== 'undefined') {
        lunarCameraState.focusMode = 'VENUS';
      }
      ['btn-focus-earth', 'btn-focus-cislunar', 'btn-focus-moon', 'btn-focus-mercury', 'btn-focus-sun'].forEach((id) => {
        document.getElementById(id)?.classList.remove('active');
      });
      const subEl = document.getElementById('status-subtitle');
      if (subEl) {
        subEl.textContent = '♁ VENUS ORBIT LOCK — J2000 0.723 AU • Drag to Orbit • Scroll to Zoom • Click Top Banner for Magellan SAR Radar';
      }
    }
  }

  function venusLatLonToWorld(latDeg, lonDeg, radius, out) {
    const phi = (90.0 - latDeg) * DEG2RAD;
    const theta = (lonDeg + 180.0) * DEG2RAD;
    const sinPhi = Math.sin(phi);
    out.set(
      -radius * sinPhi * Math.cos(theta),
       radius * Math.cos(phi),
       radius * sinPhi * Math.sin(theta)
    );
    out.applyQuaternion(venusSystem.venusMesh.quaternion);
    out.add(venusSystem.venusMesh.position);
    return out;
  }

  // Exit Venus mode when any other celestial body button is clicked
  window.addEventListener('click', (ev) => {
    const t = ev.target;
    if (!t || typeof t.closest !== 'function') return;
    if (t.closest('#btn-focus-venus')) {
      ev.preventDefault();
      setVenusFocus(true);
      return;
    }
    if (venusCam.active && t.closest('#btn-focus-earth, #btn-focus-cislunar, #btn-focus-moon, #btn-focus-mercury, #btn-focus-sun, #btn-reset')) {
      setVenusFocus(false);
    }
  }, true);

  // Capture-phase wheel zoom for Venus
  window.addEventListener('wheel', (ev) => {
    if (!venusCam.active) return;
    if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest('.hud-panel, #selected-card')) return;
    ev.preventDefault();
    ev.stopPropagation();
    ev.stopImmediatePropagation();
    const factor = ev.deltaY < 0 ? 0.85 : 1.18;
    venusCam.targetAltUnits = THREE.MathUtils.clamp(venusCam.targetAltUnits * factor, venusCam.minAlt, venusCam.maxAlt);
  }, { passive: false, capture: true });

  // Capture-phase pointer drag & Cloud/Radar toggle click
  window.addEventListener('pointerdown', (ev) => {
    if (!venusCam.active || ev.button !== 0) return;
    if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest('.hud-panel, #selected-card')) return;

    const b = venusCam.modeBtnBox;
    if (b && ev.clientX >= b.x && ev.clientX <= b.x + b.w && ev.clientY >= b.y && ev.clientY <= b.y + b.h) {
      const next = venusSystem.getVisualMode() === 'CLOUDS' ? 'RADAR' : 'CLOUDS';
      venusSystem.setVisualMode(next);
      ev.stopPropagation();
      return;
    }

    venusCam.dragging = true;
    venusCam.lastX = ev.clientX;
    venusCam.lastY = ev.clientY;
    venusCam.velLat = 0;
    venusCam.velLon = 0;
  }, true);

  window.addEventListener('pointermove', (ev) => {
    if (!venusCam.active) return;
    if (venusCam.dragging) {
      if (typeof ev.buttons === 'number' && (ev.buttons & 1) === 0) {
        venusCam.dragging = false;
        return;
      }
      const dx = ev.clientX - venusCam.lastX;
      const dy = ev.clientY - venusCam.lastY;
      venusCam.lastX = ev.clientX;
      venusCam.lastY = ev.clientY;
      const degPerPx = 0.24 * THREE.MathUtils.clamp(venusCam.altUnits / 230.0, 0.08, 1.2);
      venusCam.velLon = -dx * degPerPx;
      venusCam.velLat = dy * degPerPx;
      venusCam.lon = ((venusCam.lon + venusCam.velLon + 540.0) % 360.0) - 180.0;
      venusCam.lat = THREE.MathUtils.clamp(venusCam.lat + venusCam.velLat, -85.0, 85.0);
    }

    // Landmark hover hit-test
    let hit = null;
    for (let i = 0; i < VENUS_SURFACE_SITES.length; i++) {
      const s = VENUS_SURFACE_SITES[i];
      if (!s._visible2D) continue;
      if (Math.hypot((s._sx || 0) - ev.clientX, (s._sy || 0) - ev.clientY) < 14) {
        hit = s;
        break;
      }
    }
    venusCam.hoveredSite = hit;
  }, true);

  window.addEventListener('pointerup', () => { venusCam.dragging = false; }, true);
  window.addEventListener('blur', () => { venusCam.dragging = false; }, true);

  window.addEventListener('click', (ev) => {
    if (!venusCam.active || !venusCam.hoveredSite) return;
    const s = venusCam.hoveredSite;
    const card = document.getElementById('selected-card');
    if (card) {
      card.style.display = 'block';
      card.style.borderColor = '#fde047';
      document.getElementById('card-name').textContent = '♁ ' + s.name + ' (' + s.type + ')';
      document.getElementById('card-details').innerHTML =
        '<b>Planetocentric Coords:</b> <span style="color:#7dd3fc; font-family:monospace;">' + s.lat.toFixed(2) + '°, ' + s.lon.toFixed(2) + '°</span> &bull; ' +
        '<b>Elevation:</b> <span style="color:#fde047; font-family:monospace;">' + (s.elevKm >= 0 ? '+' : '') + s.elevKm.toFixed(1) + ' km</span><br/>' +
        '<span style="color:#cbd5e1;">' + s.summary + '</span>';
    }
  });

  // Per-frame Venus ephemeris + camera lock + 2D HUD overlay
  function venusAnimationTick() {
    try {
      const showOrbits = typeof lunarCameraState !== 'undefined' ? Boolean(lunarCameraState.showOrbitLines) : true;
      const eph = venusSystem.update(Date.now(), showOrbits);
      venusCam.frameCount++;

      window.__VENUS_DIAGNOSTICS = {
        rev: '6.0',
        ready: true,
        focusActive: venusCam.active,
        visualMode: venusSystem.getVisualMode(),
        heliocentricAU: Number(eph.sunDistAU.toFixed(4)),
        earthDistAU: Number(eph.earthDistAU.toFixed(4)),
        earthDistKm: Math.round(eph.earthDistKm),
        phasePct: eph.illuminatedPct,
        elongationDeg: Number(eph.elongationDeg.toFixed(1)),
        frameCount: venusCam.frameCount,
        lastError: null
      };

      if (venusCam.active) {
        if (!venusCam.dragging) {
          venusCam.lon = ((venusCam.lon + venusCam.velLon + 540.0) % 360.0) - 180.0;
          venusCam.lat = THREE.MathUtils.clamp(venusCam.lat + venusCam.velLat, -85.0, 85.0);
          venusCam.velLat *= 0.90;
          venusCam.velLon *= 0.90;
        }
        venusCam.altUnits += (venusCam.targetAltUnits - venusCam.altUnits) * 0.14;

        const rCam = R_VENUS_GLOBE + venusCam.altUnits;
        venusLatLonToWorld(venusCam.lat, venusCam.lon, rCam, _vCamPos);
        camera.position.copy(_vCamPos);
        camera.up.set(0, 1, 0);
        camera.lookAt(venusSystem.venusMesh.position);
        camera.updateMatrixWorld();

        // Update telemetry readouts
        const coordEl = document.getElementById('coord-readout');
        if (coordEl) coordEl.textContent = 'VENUS LAT: ' + venusCam.lat.toFixed(2) + '°  LON: ' + venusCam.lon.toFixed(2) + '°';
        const zoomEl = document.getElementById('val-zoom');
        if (zoomEl) zoomEl.textContent = Math.round((venusCam.altUnits / R_VENUS_GLOBE) * 6051.8).toLocaleString() + ' km';

        renderer.render(scene, camera);

        // Draw Venus HUD Banner + Cloud/Radar Toggle + Surface Landmarks on labelsCanvas
        const w = window.innerWidth;
        const h = window.innerHeight;
        labelsCtx.clearRect(0, 0, w, h);
        labelsCtx.save();
        labelsCtx.font = '800 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        labelsCtx.textBaseline = 'middle';

        const modeStr = venusSystem.getVisualMode() === 'RADAR' ? '📡 MAGELLAN SAR RADAR' : '☁️ AKATSUKI UV CLOUDS';
        const starTag = eph.eveningStar ? 'Evening Star' : 'Morning Star';
        const hdr = '♁ VENUS (0.723 AU) • ' + (eph.earthDistKm / 1e6).toFixed(2) + 'M km from Earth (' + eph.earthDistAU.toFixed(3) + ' AU) • Phase: ' + eph.illuminatedPct + '% • Elong: ' + eph.elongationDeg.toFixed(1) + '° (' + starTag + ')';
        const hw = Math.ceil(labelsCtx.measureText(hdr).width) + 20;
        const hx = Math.max(468, Math.round((w - hw) * 0.5));
        labelsCtx.fillStyle = 'rgba(14, 18, 32, 0.92)';
        labelsCtx.strokeStyle = '#fde047';
        labelsCtx.lineWidth = 1.5;
        labelsCtx.fillRect(hx, 12, hw, 22);
        labelsCtx.strokeRect(hx, 12, hw, 22);
        labelsCtx.fillStyle = '#fef08a';
        labelsCtx.fillText(hdr, hx + 10, 23);

        // Interactive Cloud / Radar Toggle Pill
        const toggleTxt = 'View: ' + modeStr + '  [Click to Switch]';
        const tw = Math.ceil(labelsCtx.measureText(toggleTxt).width) + 18;
        const tx = Math.max(468, Math.round((w - tw) * 0.5));
        const ty = 40;
        venusCam.modeBtnBox = { x: tx, y: ty, w: tw, h: 21 };
        labelsCtx.fillStyle = venusSystem.getVisualMode() === 'RADAR' ? 'rgba(124, 45, 18, 0.92)' : 'rgba(30, 41, 59, 0.92)';
        labelsCtx.strokeStyle = venusSystem.getVisualMode() === 'RADAR' ? '#fb923c' : '#38bdf8';
        labelsCtx.fillRect(tx, ty, tw, 21);
        labelsCtx.strokeRect(tx, ty, tw, 21);
        labelsCtx.fillStyle = '#ffffff';
        labelsCtx.fillText(toggleTxt, tx + 9, ty + 10.5);

        // Surface / Magellan Landmarks
        labelsCtx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        const vCenter = venusSystem.venusMesh.position;
        for (let i = 0; i < VENUS_SURFACE_SITES.length; i++) {
          const s = VENUS_SURFACE_SITES[i];
          s._visible2D = false;
          venusLatLonToWorld(s.lat, s.lon, R_VENUS_GLOBE * 1.004, _vWorld);
          _vNormal.subVectors(_vWorld, vCenter).normalize();
          _vToCam.subVectors(camera.position, _vWorld).normalize();
          if (_vNormal.dot(_vToCam) <= 0.12) continue;

          _vProj.copy(_vWorld).project(camera);
          if (_vProj.z < -1.0 || _vProj.z > 1.0) continue;
          const sx = (_vProj.x * 0.5 + 0.5) * w;
          const sy = (-_vProj.y * 0.5 + 0.5) * h;
          if (sx < 462 || sx > w - 20 || sy < 68 || sy > h - 20) continue;

          s._sx = sx;
          s._sy = sy;
          s._visible2D = true;

          const isHov = venusCam.hoveredSite === s;
          labelsCtx.beginPath();
          labelsCtx.arc(sx, sy, isHov ? 5.2 : 3.6, 0, Math.PI * 2);
          labelsCtx.fillStyle = s.type === 'LANDER' ? '#38bdf8' : s.type === 'VOLCANO' ? '#f97316' : '#fde047';
          labelsCtx.fill();
          labelsCtx.strokeStyle = '#050811';
          labelsCtx.lineWidth = 1.3;
          labelsCtx.stroke();

          const lbl = (s.type === 'LANDER' ? '🛸 ' : '▲ ') + s.name;
          const lw = Math.ceil(labelsCtx.measureText(lbl).width) + 10;
          labelsCtx.fillStyle = isHov ? 'rgba(250, 204, 21, 0.95)' : 'rgba(8, 13, 26, 0.86)';
          labelsCtx.strokeStyle = isHov ? '#ffffff' : '#fde047';
          labelsCtx.fillRect(sx + 8, sy - 8, lw, 16);
          labelsCtx.strokeRect(sx + 8, sy - 8, lw, 16);
          labelsCtx.fillStyle = isHov ? '#050811' : '#fef08a';
          labelsCtx.fillText(lbl, sx + 13, sy);
        }
        labelsCtx.restore();
      }
    } catch (err) {
      window.__VENUS_DIAGNOSTICS.lastError = String(err && err.message ? err.message : err);
      console.error('[VENUS DIAG] Tick error:', err);
    }
    window.requestAnimationFrame(venusAnimationTick);
  }

  venusSystem.runSelfTest();
  window.requestAnimationFrame(venusAnimationTick);
})();
// === [END: VENUS_PLANETARY_CAMERA_AND_HUD_REV60] ===
`;
  js = js + '\n' + venusBlock;
}

fs.writeFileSync(RENDERER_PATH, js, 'utf8');
console.log('[OK] Patched renderer.js with Venus system, camera lock, Magellan/Cloud toggle & diagnostics');

// 3. Automatically update Globe XML Prompt.xml CDATA blocks (Instruction #6)
if (fs.existsSync(XML_PATH)) {
  let xml = fs.readFileSync(XML_PATH, 'utf8');
  const replaceFileCdata = (xmlText, filePathAttr, lang, content) => {
    const safeContent = content.replace(/\]\]>/g, ']]]]><![CDATA[>');
    const re = new RegExp(`(<file\\s+path="${filePathAttr}"[^>]*>\\s*<!\\[CDATA\\[)[\\s\\S]*?(\\]\\]>\\s*</file>)`);
    if (re.test(xmlText)) {
      return xmlText.replace(re, `$1\n${safeContent}\n      $2`);
    }
    const newTag = `\n    <file path="${filePathAttr}" language="${lang}">\n      <![CDATA[\n${safeContent}\n      ]]>\n    </file>\n  </input_data>`;
    return xmlText.replace(/\s*<\/input_data>/, newTag);
  };

  const venusCode = fs.readFileSync(VENUS_PATH, 'utf8');
  xml = replaceFileCdata(xml, 'index.html', 'html', html);
  xml = replaceFileCdata(xml, 'renderer.js', 'javascript', js);
  xml = replaceFileCdata(xml, 'venus_engine.js', 'javascript', venusCode);
  fs.writeFileSync(XML_PATH, xml, 'utf8');
  console.log('[OK] Synced index.html, renderer.js & venus_engine.js into Globe XML Prompt.xml');
}