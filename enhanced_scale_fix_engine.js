/**
 * @file enhanced_scale_fix_engine.js
 * @module EnhancedScaleFixEngine
 * @description
 * Enhanced-Scale Overview Radius Clamp Engine (`Scale: Enhanced` at 100–600+ AU).
 *
 * Responsibilities:
 * 1. Clamps magnified visual body radii (`MAX_AU_RADIUS`) when zoomed out in `Scale: Enhanced`
 *    mode so planets and the Sun never overlap adjacent orbital rings or the Kuiper Belt,
 *    while leaving `Scale: True 1:1` physical geometry completely untouched.
 */

import * as THREE from './node_modules/three/build/three.module.js';

export function initEnhancedScaleFixEngine({ scene, camera, renderer }) {
  if (window.__ENHANCED_SCALE_FIX_INIT || !scene || !camera || !renderer) return;
  window.__ENHANCED_SCALE_FIX_INIT = true;

  const _sunPos = new THREE.Vector3();
  const _objPos = new THREE.Vector3();
  const _objScale = new THREE.Vector3();

  // Max visual radius in AU for Enhanced mode at wide overview distances
  const MAX_AU_RADIUS = {
    sun: 2.2,
    jupiter: 1.35,
    saturn: 1.20,
    uranus: 0.90,
    neptune: 0.90,
    defaultPlanet: 0.55,
    defaultSmall: 0.35,
  };

  function getBodyId(obj) {
    const ud = obj.userData || {};
    return String(ud.bodyId || ud.__spaceBodyId || ud.id || ud.body?.id || obj.name || '')
      .toLowerCase()
      .replace(/^(body_|space_)/, '')
      .trim();
  }

  function isEnhancedScaleActive() {
    const btn = document.getElementById('btn-space-scale-mode');
    if (!btn) return false;
    return /enhanced/i.test(btn.textContent || '');
  }

  function estimateAuUnits() {
    // Derive 1 AU in current scene units from Earth's distance to Sun (or space_navigator constant)
    const nav = window.__SPACE_NAV || window.__SPACE_NAVIGATOR;
    if (nav && typeof nav.AU_UNITS === 'number' && nav.AU_UNITS > 0) return nav.AU_UNITS;
    // Fallback: locate Sun & Earth/Jupiter meshes
    let sunObj = null, earthObj = null;
    scene.traverse((o) => {
      const id = getBodyId(o);
      if (id === 'sun' && !sunObj) sunObj = o;
      else if (id === 'earth' && !earthObj) earthObj = o;
    });
    if (sunObj && earthObj) {
      sunObj.getWorldPosition(_sunPos);
      earthObj.getWorldPosition(_objPos);
      const d = _sunPos.distanceTo(_objPos);
      if (d > 10.0) return d;
    }
    return 23481.0; // standard 1:1 scene AU fallback
  }

  function clampEnhancedBodies() {
    if (!isEnhancedScaleActive()) return;
    const auUnits = estimateAuUnits();
    if (!Number.isFinite(auUnits) || auUnits <= 0) return;

    // Locate Sun world position
    let hasSun = false;
    scene.traverse((o) => {
      if (!hasSun && getBodyId(o) === 'sun') {
        o.getWorldPosition(_sunPos);
        hasSun = true;
      }
    });
    if (!hasSun) _sunPos.set(0, 0, 0);

    const camDistAu = camera.position.distanceTo(_sunPos) / auUnits;
    // Only clamp when zoomed out into wide solar-system overview (> 25 AU)
    if (camDistAu < 25.0) return;

    scene.traverse((obj) => {
      if (!obj.isMesh || !obj.visible || !obj.geometry) return;
      if (obj.geometry.type !== 'SphereGeometry') return;
      if (obj.renderOrder <= -900) return; // skip skybox

      const id = getBodyId(obj) || getBodyId(obj.parent || {});
      if (!id || /helio|shock|tail|sky|star|belt|halo|atmo|cloud/.test(id)) return;

      if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
      const baseR = obj.geometry.boundingSphere ? obj.geometry.boundingSphere.radius : 1.0;
      if (baseR <= 0) return;

      obj.updateWorldMatrix(true, false);
      obj.getWorldScale(_objScale);
      obj.getWorldPosition(_objPos);
      const curWorldR = baseR * Math.max(Math.abs(_objScale.x), Math.abs(_objScale.y), Math.abs(_objScale.z));

      let maxAu = MAX_AU_RADIUS.defaultSmall;
      if (id === 'sun') maxAu = MAX_AU_RADIUS.sun;
      else if (id === 'jupiter') maxAu = MAX_AU_RADIUS.jupiter;
      else if (id === 'saturn') maxAu = MAX_AU_RADIUS.saturn;
      else if (id === 'uranus') maxAu = MAX_AU_RADIUS.uranus;
      else if (id === 'neptune') maxAu = MAX_AU_RADIUS.neptune;
      else if (/mercury|venus|earth|mars/.test(id)) maxAu = MAX_AU_RADIUS.defaultPlanet;

      // Also never let a non-Sun body exceed 22% of its distance from the Sun
      if (id !== 'sun') {
        const distFromSunAu = _objPos.distanceTo(_sunPos) / auUnits;
        if (distFromSunAu > 0.1) {
          maxAu = Math.min(maxAu, distFromSunAu * 0.22);
        }
      }

      const maxWorldR = maxAu * auUnits;
      if (curWorldR > maxWorldR) {
        const ratio = maxWorldR / curWorldR;
        obj.scale.multiplyScalar(ratio);
        obj.updateMatrixWorld(true);
      }
    });
  }

  const prevRender = renderer.render.bind(renderer);
  renderer.render = function renderWithEnhancedScaleClamp(scn, cam) {
    clampEnhancedBodies();
    return prevRender(scn, cam);
  };
}
