/**
 * @file gpu_vram_governor_engine.js
 * @module GpuVramGovernorEngine
 * @description
 * Context-Driven GPU Visibility Culling & 4K/8K Texture VRAM Eviction Governor.
 *
 * Responsibilities:
 * 1. Observes `document.body.dataset.uiContext` transitions (`EARTH` vs Solar System views).
 * 2. Culls off-context scene subtrees (`earthOnlyRe` vs `spaceOnlyRe`) and evicts >= 2048px
 *    GPU textures (`tex.dispose()`) onto a 1×1 placeholder texture while caching exact texture
 *    metadata (`evictedMeta`) for seamless async reload when re-entering that view.
 */
import * as THREE from './node_modules/three/build/three.module.js';

const TEX_SLOTS = ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'displacementMap'];
const MIN_EVICT_PX = 2048;

const earthOnlyRe = /(radar|weather|cloud|cable|airport|conflict|eibi|fcc|outage|tower|metar|jetstream|ocean_current)/i;
const spaceOnlyRe = /(heliosphere|heliopause|kuiper|oort|voyager|pioneer|newhorizons|comet|asteroid_belt|termination_shock)/i;

const evictedMeta = new WeakMap(); // mat -> { [slot]: { src, colorSpace, wrapS, wrapT, flipY, anisotropy } }
const hiddenByGov = new WeakSet();
const loader = new THREE.TextureLoader();
const placeholderTex = new THREE.DataTexture(new Uint8Array([20, 24, 34, 255]), 1, 1);
placeholderTex.needsUpdate = true;

let initialized = false;
let lastCtx = '';
let evictedCount = 0;
let culledCount = 0;

function getContext() {
  return String(document.body?.dataset?.uiContext || 'OVERVIEW_250AU').toUpperCase();
}

function getRefs() {
  const nav = window.__SPACE_NAV || window.__SPACE_NAVIGATOR || window.__UNIFIED_SPACE_NAV;
  const scene = nav?.scene || window.__SCENE || window.scene || null;
  const renderer = nav?.renderer || window.__RENDERER || window.renderer || null;
  return { scene, renderer };
}

function evictMaterialTextures(mat) {
  if (!mat) return;
  let saved = evictedMeta.get(mat);
  for (const slot of TEX_SLOTS) {
    const tex = mat[slot];
    if (!tex || tex === placeholderTex || !tex.image) continue;
    const w = tex.image.naturalWidth || tex.image.width || 0;
    const h = tex.image.naturalHeight || tex.image.height || 0;
    const src = tex.image.currentSrc || tex.image.src || '';
    if (Math.max(w, h) < MIN_EVICT_PX || !src) continue;

    if (!saved) {
      saved = {};
      evictedMeta.set(mat, saved);
    }
    if (!saved[slot]) {
      saved[slot] = {
        src,
        colorSpace: tex.colorSpace,
        wrapS: tex.wrapS,
        wrapT: tex.wrapT,
        flipY: tex.flipY,
        anisotropy: tex.anisotropy
      };
      mat[slot] = placeholderTex;
      mat.needsUpdate = true;
      try { tex.dispose(); } catch (_e) {}
      evictedCount++;
    }
  }
}

function restoreMaterialTextures(mat) {
  const saved = evictedMeta.get(mat);
  if (!saved) return;
  for (const [slot, info] of Object.entries(saved)) {
    if (mat[slot] && mat[slot] !== placeholderTex) continue;
    delete saved[slot];
    loader.load(info.src, (tex) => {
      if (info.colorSpace) tex.colorSpace = info.colorSpace;
      tex.wrapS = info.wrapS;
      tex.wrapT = info.wrapT;
      tex.flipY = info.flipY;
      tex.anisotropy = info.anisotropy;
      tex.needsUpdate = true;
      mat[slot] = tex;
      mat.needsUpdate = true;
      evictedCount = Math.max(0, evictedCount - 1);
    });
  }
}

function applyGpuPass(force = false) {
  const { scene, renderer } = getRefs();
  if (!scene) return;
  const ctx = getContext();
  if (!force && ctx === lastCtx) return;
  lastCtx = ctx;

  if (renderer && renderer.getPixelRatio && renderer.getPixelRatio() > 1) {
    renderer.setPixelRatio(1);
  }

  const isEarth = ctx === 'EARTH';
  culledCount = 0;

  scene.traverse((obj) => {
    if (!obj || obj.isLight || obj.isCamera || obj === scene) return;
    const name = String(obj.name || '');

    // 1. Visibility Culling by Context
    if (name) {
      const shouldHide = isEarth ? spaceOnlyRe.test(name) : earthOnlyRe.test(name);
      if (shouldHide && obj.visible) {
        obj.visible = false;
        hiddenByGov.add(obj);
        culledCount++;
      } else if (!shouldHide && hiddenByGov.has(obj)) {
        obj.visible = true;
        hiddenByGov.delete(obj);
      }
    }

    // 2. 4K/8K Texture Eviction & On-Demand Reload
    if (obj.isMesh && obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const effectivelyHidden = !obj.visible || hiddenByGov.has(obj);
      for (const m of mats) {
        if (effectivelyHidden) evictMaterialTextures(m);
        else restoreMaterialTextures(m);
      }
    }
  });

  console.log(`[GPU/VRAM GOVERNOR] ctx=${ctx} | culled=${culledCount} | evicted_4k8k=${evictedCount}`);
}

export function initGpuVramGovernor() {
  if (initialized) return;
  initialized = true;

  const boot = (attempt = 0) => {
    const { scene } = getRefs();
    if (!scene) {
      if (attempt < 40) setTimeout(() => boot(attempt + 1), 250);
      return;
    }
    applyGpuPass(true);
    setInterval(() => applyGpuPass(false), 750);
    setTimeout(() => auditVramTextures(), 5000);
      window.__GPU_VRAM_GOVERNOR = {
        audit: auditVramTextures,
      runNow: () => applyGpuPass(true),
      getStats: () => ({
        ctx: getContext(),
        culledCount,
        evictedCount,
        rendererMemory: getRefs().renderer?.info?.memory || null
      })
    };
    console.log('[GPU/VRAM GOVERNOR] Active (4K/8K texture eviction + context visibility culling).');
  };
  boot();
}


// --- VRAM TEXTURE AUDITOR ---
function auditVramTextures() {
  const { scene, renderer } = getRefs();
  if (!scene) {
    console.log('[VRAM AUDIT] Scene not found on window.__SPACE_NAV or window.__SCENE.');
    return [];
  }
  const seen = new Map(); // tex -> { w, h, mib, src, meshes: Set, slots: Set }
  const record = (tex, meshName, slot) => {
    if (!tex || tex === placeholderTex) return;
    const img = tex.image;
    const w = img?.naturalWidth || img?.videoWidth || img?.width || 0;
    const h = img?.naturalHeight || img?.videoHeight || img?.height || 0;
    if (!w || !h) return;
    const mipFactor = tex.generateMipmaps !== false ? 1.333 : 1.0;
    const mib = (w * h * 4 * mipFactor) / (1024 * 1024);
    const rawSrc = img?.currentSrc || img?.src || (img?.tagName ? `<${img.tagName.toLowerCase()}>` : 'procedural/canvas');
    const shortSrc = rawSrc.length > 55 ? '...' + rawSrc.slice(-52) : rawSrc;
    let entry = seen.get(tex);
    if (!entry) {
      entry = { w, h, mib, src: shortSrc, meshes: new Set(), slots: new Set() };
      seen.set(tex, entry);
    }
    entry.meshes.add(meshName || 'unnamed');
    entry.slots.add(slot);
  };

  if (scene.background?.isTexture) record(scene.background, 'scene.background', 'background');
  if (scene.environment?.isTexture) record(scene.environment, 'scene.environment', 'environment');

  scene.traverse((obj) => {
    if (!obj?.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      for (const slot of TEX_SLOTS) {
        if (m[slot]?.isTexture) record(m[slot], obj.name || obj.type, slot);
      }
      if (m.uniforms) {
        for (const [uKey, uVal] of Object.entries(m.uniforms)) {
          if (uVal?.value?.isTexture) record(uVal.value, obj.name || obj.type, `uniform.${uKey}`);
        }
      }
    }
  });

  const list = Array.from(seen.values()).sort((a, b) => b.mib - a.mib);
  const totalMiB = list.reduce((acc, x) => acc + x.mib, 0);
  const glTex = renderer?.info?.memory?.textures ?? 'n/a';
  console.log(`[VRAM AUDIT] Found ${list.length} active textures (~${totalMiB.toFixed(1)} MiB est. GPU) | WebGL textures=${glTex}`);
  list.slice(0, 15).forEach((t, i) => {
    const meshes = Array.from(t.meshes).slice(0, 2).join(',');
    const slots = Array.from(t.slots).join(',');
    console.log(`[VRAM AUDIT] #${i + 1}: ${t.mib.toFixed(1)} MiB | ${t.w}x${t.h} | ${meshes} (${slots}) | ${t.src}`);
  });
  return list;
}
