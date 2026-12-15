/**
 * @file solid_occlusion_enforcer_engine.js
 * @module SolidOcclusionEnforcerEngine
 * @description
 * Universal Solid-Body Depth-Buffer Occlusion & Material State Enforcer.
 *
 * Responsibilities:
 * 1. Enforces `depthTest = true` and `depthWrite = true` on all opaque solid planetary globes,
 *    moons, asteroids, and 3D spacecraft meshes so back-hemisphere rings, orbits, and overlays
 *    never bleed through solid bodies.
 * 2. Preserves intentional translucency (`TRANSLUCENT_LAYER_RE`) for atmospheres, 4K clouds
 *    (`polygonOffset`), solar coronas, and heliosphere shells, while exempting skybox domes.
 */

const SKYBOX_NAME_RE = /sky|star|milky|galaxy|galactic|celestial|nebula/i;
const TRANSLUCENT_LAYER_RE =
  /cloud|goes|kml|starlink|csshq|noaawx|sat_track|shipping|ais|cyber|snowfall|snow_overlay|adsb_batched|atmo|halo|corona|glow|helio|shock|tail|belt|ring|vortex|aurora|shadow|night|tile|radar|weather|sst|current|jet|synoptic|severe|convect|lightning|mrms|spc|tropical|orbit|track|trail|footprint|cone|beam|grid|label|marker|beacon|outage|cable|conflict|kuiper|oort|horizon/i;

function hasAncestorMatch(node, re) {
  let cur = node;
  while (cur) {
    if (cur.userData && cur.userData._baseSkyRadius !== undefined) return re === SKYBOX_NAME_RE;
    if (re.test(String(cur.name || ''))) return true;
    cur = cur.parent;
  }
  return false;
}

function isSkyboxNode(node) {
  if (!node) return false;
  if (typeof node.renderOrder === 'number' && node.renderOrder <= -900) return true;
  if (node.userData && (node.userData._baseSkyRadius !== undefined || node.userData.isMilkyWay)) return true;
  return hasAncestorMatch(node, SKYBOX_NAME_RE);
}

function isTranslucentFeatureNode(node, mat, THREE) {
  if (!node || !mat) return true;
  if (node.isLine || node.isLineSegments || node.isLineLoop || node.isPoints || node.isSprite) return true;
  if (node.userData && (node.userData.isHeliosphere || node.userData.noLabelOcclusion || node.userData.isOverlay)) return true;

  const gType = String(node.geometry?.type || '');
  if (/Ring|Torus|Plane|Circle/i.test(gType)) return true;

  // Preserve intentionally transparent materials (heliosphere, corona, clouds, alpha textures, shaders)
  if (mat.transparent === true) return true;
  if (mat.blending === THREE.AdditiveBlending) return true;
  if (mat.alphaMap) return true;
  if (typeof mat.opacity === 'number' && mat.opacity < 0.99) return true;

  if (hasAncestorMatch(node, TRANSLUCENT_LAYER_RE)) return true;
  if (TRANSLUCENT_LAYER_RE.test(String(mat.name || ''))) return true;
  if (mat.map && mat.depthWrite === false) return true;

  return false;
}

export function initSolidOcclusionEnforcerEngine(opts = {}) {
  if (window.__SOLID_OCCLUSION_ENFORCER_INIT) return;
  window.__SOLID_OCCLUSION_ENFORCER_INIT = true;

  const THREE = opts.THREE || window.THREE || null;
  const renderer = opts.renderer || null;
  if (!THREE || !renderer || typeof renderer.render !== 'function') return;

  let frameCounter = 0;
  let lastSceneStamp = -1;

  function enforceSceneOcclusion(scn) {
    if (!scn) return;
    let enforcedOpaqueMeshes = 0;
    let fixedDepthTestFalseCount = 0;
    let translucentDepthTestedCount = 0;
    let skippedSkyboxCount = 0;

    scn.traverse((node) => {
      if (!node || !node.material) return;

      // __SKIP_SPACE_EFFECTS_REV1274: never alter heliosphere/streamline/corona/belt materials
      if (hasAncestorMatch(node, /helio|shock|tail|kuiper|oort|corona|streamline/i)) return;
      if (isSkyboxNode(node)) {
        skippedSkyboxCount++;
        return;
      }

      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!mat) continue;

        const wasDepthTestFalse = mat.depthTest === false;
        const isTranslucentFeature = isTranslucentFeatureNode(node, mat, THREE);

        if (isTranslucentFeature) {
          if (mat.depthTest !== true) {
            mat.depthTest = true;
            fixedDepthTestFalseCount++;
            mat.needsUpdate = true;
          }
          if (wasDepthTestFalse && node.isMesh) {
            mat.depthFunc = THREE.LessEqualDepth;
            mat.polygonOffset = true;
            if (mat.isShaderMaterial && mat.uniforms && mat.uniforms.uSunDir) {
              mat.polygonOffsetFactor = -2;
              mat.polygonOffsetUnits = -2;
            } else if (!mat.polygonOffsetFactor || mat.polygonOffsetFactor >= 0) {
              mat.polygonOffsetFactor = -1;
              mat.polygonOffsetUnits = -1;
            }
            mat.needsUpdate = true;
          }
          translucentDepthTestedCount++;
        } else if (node.isMesh) {
          let changed = false;
          if (mat.depthTest !== true) {
            mat.depthTest = true;
            fixedDepthTestFalseCount++;
            changed = true;
          }
          if (mat.depthWrite !== true) {
            mat.depthWrite = true;
            changed = true;
          }
          if (changed) mat.needsUpdate = true;
          enforcedOpaqueMeshes++;
        }
      }
    });

    window.__SOLID_OCCLUSION_DIAG = {
      enforcedOpaqueMeshes,
      fixedDepthTestFalseCount,
      translucentDepthTestedCount,
      skippedSkyboxCount,
      lastAuditIso: new Date().toISOString(),
    };
  }

  const origRender = renderer.render.bind(renderer);
  renderer.render = function renderWithSolidBodyOcclusion(scn, cam) {
    frameCounter++;
    const childStamp = scn ? scn.children.length : 0;
    if (frameCounter === 1 || childStamp !== lastSceneStamp || frameCounter % 20 === 0) {
      lastSceneStamp = childStamp;
      try {
        enforceSceneOcclusion(scn);
      } catch (err) {
        console.warn('[SOLID OCCLUSION ENFORCER]', err);
      }
    }
    return origRender(scn, cam);
  };
}
