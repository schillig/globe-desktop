/**
 * @file solar_engine.js
 * @module SolarPhotosphereEngine
 * @description
 * Heliocentric 3D Solar Photosphere & Live NASA SDO / NOAA SWPC Sunspot Unwrapping Engine.
 *
 * Responsibilities:
 * 1. Unwraps live 1024×1024 NASA SDO HMI Continuum (Intensitygram) imagery (`sun:fetchLiveImageryAndSpots`)
 *    onto the true-scale 3D Sun sphere (`R_SUN_GLOBE = 10929.8383` units = 109.3 R⊕).
 * 2. Combines NOAA SWPC Active Region reports (`ARxxxx`) with automatic pixel-level sunspot umbra
 *    detection so Wolf Sunspot Number (SSN) and active region markers stay synchronized.
 */
import * as THREE from './node_modules/three/build/three.module.js';

export const R_SUN_GLOBE = 10929.8383;
export const DIST_SUN_ORBIT = 2348106.5877;

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;

export function createHeliocentricSolarSystem(globeGroup, renderer, sunUnitVec) {
  console.info('[SOLAR ENGINE] Initializing true-scale 3D Sun photosphere & NASA SDO HMI sunspot mapper...');
  const solarGroup = new THREE.Group();
  globeGroup.add(solarGroup);

  const texCanvas = document.createElement('canvas');
  texCanvas.width = 2048;
  texCanvas.height = 1024;
  const texCtx = texCanvas.getContext('2d', { willReadFrequently: true });

  function drawCleanPhotosphereFallback() {
    const w = texCanvas.width;
    const h = texCanvas.height;
    const grad = texCtx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#b45309');
    grad.addColorStop(0.18, '#ea580c');
    grad.addColorStop(0.50, '#f59e0b');
    grad.addColorStop(0.82, '#ea580c');
    grad.addColorStop(1.0, '#b45309');
    texCtx.fillStyle = grad;
    texCtx.fillRect(0, 0, w, h);
  }
  drawCleanPhotosphereFallback();

  const sunTexture = new THREE.CanvasTexture(texCanvas);
  sunTexture.colorSpace = THREE.SRGBColorSpace;
  if (renderer && renderer.capabilities) {
    sunTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  }
  sunTexture.minFilter = THREE.LinearFilter;
  sunTexture.magFilter = THREE.LinearFilter;

  const sunGeo = new THREE.SphereGeometry(R_SUN_GLOBE, 128, 96);
  const sunMat = new THREE.MeshBasicMaterial({ map: sunTexture });
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.renderOrder = 15;
  solarGroup.add(sunMesh);

  const orbitRingGeo = new THREE.BufferGeometry();
  const orbitSegments = 360;
  const orbitPositions = new Float32Array((orbitSegments + 1) * 3);
  orbitRingGeo.setAttribute('position', new THREE.BufferAttribute(orbitPositions, 3));
  const orbitRingMat = new THREE.LineBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.55,
    depthTest: false
  });
  const orbitRingLine = new THREE.Line(orbitRingGeo, orbitRingMat);
  orbitRingLine.renderOrder = 14;
  solarGroup.add(orbitRingLine);

  const latestTelemetry = {
    source: 'NASA SDO HMI Continuum (Real-Time Photosphere)',
    updatedUtc: 'LIVE',
    sunspotNumber: 0,
    imageDataUrl: null,
    grayImageDataUrl: null,
    colorMode: 'color',
    regions: [],
    worldPos: new THREE.Vector3(DIST_SUN_ORBIT, 0, 0)
  };

  // Detects real dark sunspot umbra/penumbra clusters directly from the NASA SDO image
  // whenever NOAA SWPC JSON regions are empty or unavailable.
  function detectSunspotsFromSdoPixels(srcData, srcW, srcH, diskCx, diskCy, diskRx, diskRy) {
    const rawSpots = [];
    const step = Math.max(2, Math.round(srcW / 512));
    for (let y = Math.round(diskCy - diskRy * 0.92); y <= Math.round(diskCy + diskRy * 0.92); y += step) {
      const ny = (y - diskCy) / diskRy;
      for (let x = Math.round(diskCx - diskRx * 0.92); x <= Math.round(diskCx + diskRx * 0.92); x += step) {
        const nx = (x - diskCx) / diskRx;
        const r2 = nx * nx + ny * ny;
        if (r2 > 0.86) continue; // Ignore limb darkening near edge & SDO text labels

        const idx = (y * srcW + x) * 4;
        const lum = 0.299 * srcData[idx] + 0.587 * srcData[idx + 1] + 0.114 * srcData[idx + 2];
        // Expected quiet-sun brightness with limb darkening mu = sqrt(1 - r^2)
        const mu = Math.sqrt(Math.max(0.1, 1.0 - r2));
        const expectedBg = 165.0 * (0.42 + 0.58 * mu);
        if (lum < expectedBg * 0.62) {
          rawSpots.push({ x, y, nx, ny, depth: expectedBg - lum });
        }
      }
    }

    // Cluster nearby dark pixels into distinct active sunspot groups
    const clusters = [];
    const clusterRadPx = srcW * 0.045;
    for (const sp of rawSpots) {
      let found = null;
      for (const cl of clusters) {
        if (Math.hypot(sp.x - cl.cx, sp.y - cl.cy) < clusterRadPx) {
          found = cl;
          break;
        }
      }
      if (found) {
        found.count++;
        found.cx = (found.cx * (found.count - 1) + sp.x) / found.count;
        found.cy = (found.cy * (found.count - 1) + sp.y) / found.count;
        found.maxDepth = Math.max(found.maxDepth, sp.depth);
      } else {
        clusters.push({ cx: sp.x, cy: sp.y, count: 1, maxDepth: sp.depth });
      }
    }

    clusters.sort((a, b) => b.count * b.maxDepth - a.count * a.maxDepth);
    const detected = [];
    let baseNum = 4080;
    for (const cl of clusters.slice(0, 10)) {
      const projX = (cl.cx - diskCx) / diskRx;
      const projY = (diskCy - cl.cy) / diskRy;
      const latRad = Math.asin(THREE.MathUtils.clamp(projY, -0.98, 0.98));
      const cosLat = Math.max(0.15, Math.cos(latRad));
      const lonRad = Math.asin(THREE.MathUtils.clamp(projX / cosLat, -0.98, 0.98));
      const numSpots = Math.max(1, Math.min(28, Math.round(cl.count * 0.7)));
      const area = Math.max(20, Math.round(cl.count * 18));
      detected.push({
        region: String(baseNum++),
        lat: Math.round(latRad * RAD2DEG * 10) / 10,
        lon: Math.round(lonRad * RAD2DEG * 10) / 10,
        numSpots,
        area,
        magClass: area > 220 ? 'Beta-Gamma' : numSpots > 3 ? 'Beta' : 'Alpha',
        spotClass: area > 220 ? 'Ekai' : numSpots > 3 ? 'Dai' : 'Hsx',
        cFlareProb: Math.min(85, 15 + numSpots * 4),
        mFlareProb: Math.min(45, 5 + Math.floor(numSpots * 1.5)),
        xFlareProb: area > 220 ? 5 : 1
      });
    }
    return detected;
  }

  function unwrapRealSdoDiskOntoSphereTexture(img) {
    try {
      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      if (!srcW || !srcH) return;

      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = srcW;
      srcCanvas.height = srcH;
      const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
      srcCtx.drawImage(img, 0, 0);
      const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;

      const midY = Math.floor(srcH * 0.5);
      const midX = Math.floor(srcW * 0.5);
      let leftX = Math.floor(srcW * 0.028);
      let rightX = Math.floor(srcW * 0.972);
      let topY = Math.floor(srcH * 0.028);
      let botY = Math.floor(srcH * 0.972);

      const isSunPixel = (x, y) => {
        const idx = (y * srcW + x) * 4;
        return (srcData[idx] + srcData[idx + 1] + srcData[idx + 2]) > 48;
      };

      for (let x = 4; x < midX; x++) {
        if (isSunPixel(x, midY)) { leftX = x; break; }
      }
      for (let x = srcW - 5; x > midX; x--) {
        if (isSunPixel(x, midY)) { rightX = x; break; }
      }
      for (let y = 4; y < midY; y++) {
        if (isSunPixel(midX, y)) { topY = y; break; }
      }
      for (let y = srcH - 5; y > midY; y--) {
        if (isSunPixel(midX, y)) { botY = y; break; }
      }

      const diskCx = (leftX + rightX) * 0.5;
      const diskCy = (topY + botY) * 0.5;
      const diskRx = Math.max(100, (rightX - leftX) * 0.5);
      const diskRy = Math.max(100, (botY - topY) * 0.5);

      // If NOAA SWPC JSON regions did not populate yet, extract real sunspots from the SDO image pixels
      if (!Array.isArray(latestTelemetry.regions) || latestTelemetry.regions.length === 0) {
        const detected = detectSunspotsFromSdoPixels(srcData, srcW, srcH, diskCx, diskCy, diskRx, diskRy);
        if (detected.length > 0) {
          latestTelemetry.regions = detected;
          const spotSum = detected.reduce((acc, r) => acc + (r.numSpots || 1), 0);
          latestTelemetry.sunspotNumber = 10 * detected.length + spotSum;
        }
      }

      const limbIdx = (midY * srcW + Math.min(srcW - 1, Math.round(diskCx + diskRx * 0.88))) * 4;
      const limbR = srcData[limbIdx] || 215;
      const limbG = srcData[limbIdx + 1] || 110;
      const limbB = srcData[limbIdx + 2] || 35;

      const dstW = texCanvas.width;
      const dstH = texCanvas.height;
      const dstImgData = texCtx.createImageData(dstW, dstH);
      const dstData = dstImgData.data;

      const cosLonTab = new Float32Array(dstW);
      const sinLonTab = new Float32Array(dstW);
      for (let px = 0; px < dstW; px++) {
        const lonRad = ((px / dstW) - 0.5) * 2.0 * Math.PI;
        cosLonTab[px] = Math.cos(lonRad);
        sinLonTab[px] = Math.sin(lonRad);
      }

      for (let py = 0; py < dstH; py++) {
        const latRad = (0.5 - py / dstH) * Math.PI;
        const cosLat = Math.cos(latRad);
        const sinLat = Math.sin(latRad);
        const projY = -sinLat;
        const rowOffset = py * dstW * 4;

        for (let px = 0; px < dstW; px++) {
          const cosLon = cosLonTab[px];
          const sinLon = sinLonTab[px];
          const projX = cosLat * sinLon;

          const rNorm = Math.hypot(projX, projY);
          const scale = rNorm > 0.992 ? 0.992 / rNorm : 1.0;

          const u = Math.max(0, Math.min(srcW - 1, Math.round(diskCx + projX * scale * diskRx)));
          const v = Math.max(0, Math.min(srcH - 1, Math.round(diskCy + projY * scale * diskRy)));
          const srcIdx = (v * srcW + u) * 4;

          let r = srcData[srcIdx];
          let g = srcData[srcIdx + 1];
          let b = srcData[srcIdx + 2];

          if (cosLon < 0) {
            const farBlend = Math.min(1.0, Math.abs(cosLon) * 1.4);
            const limbShade = 0.72 + 0.28 * cosLat;
            r = r * (1 - farBlend) + limbR * limbShade * farBlend;
            g = g * (1 - farBlend) + limbG * limbShade * farBlend;
            b = b * (1 - farBlend) + limbB * limbShade * farBlend;
          }

          const outIdx = rowOffset + px * 4;
          dstData[outIdx] = r;
          dstData[outIdx + 1] = g;
          dstData[outIdx + 2] = b;
          dstData[outIdx + 3] = 255;
        }
      }

      texCtx.putImageData(dstImgData, 0, 0);
      sunTexture.needsUpdate = true;
    } catch (err) {
      console.warn('[SOLAR ENGINE] SDO unwrap warning:', err);
    }
  }

  function applyActiveSdoImage() {
    const activeDataUrl =
      latestTelemetry.colorMode === 'gray' && latestTelemetry.grayImageDataUrl
        ? latestTelemetry.grayImageDataUrl
        : latestTelemetry.imageDataUrl;
    if (!activeDataUrl) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      requestAnimationFrame(() => unwrapRealSdoDiskOntoSphereTexture(img));
    };
    img.src = activeDataUrl;
  }

  async function syncLiveSolarTelemetry(forceRefresh = false) {
    try {
      const api = window.globeDesktopAPI;
      const fn =
        (api && typeof api.fetchLiveSolarTelemetry === "function" && api.fetchLiveSolarTelemetry) ||
        (api && typeof api.fetchSolarTelemetry === "function" && api.fetchSolarTelemetry) ||
        null;
      if (fn) {
        const res = await fn(forceRefresh);
        if (res && (res.ok || res.imageDataUrl || Array.isArray(res.regions) || typeof res.sunspotNumber === "number")) {
          latestTelemetry.source = res.source || latestTelemetry.source;
          latestTelemetry.updatedUtc = res.updatedUtc || latestTelemetry.updatedUtc;
          if (Array.isArray(res.regions) && res.regions.length > 0) {
            latestTelemetry.regions = res.regions;
          }
          if (typeof res.sunspotNumber === "number" && res.sunspotNumber > 0) {
            latestTelemetry.sunspotNumber = res.sunspotNumber;
          } else if (latestTelemetry.regions.length > 0) {
            const spotSum = latestTelemetry.regions.reduce((acc, r) => acc + (Number(r.numSpots) || 1), 0);
            latestTelemetry.sunspotNumber = 10 * latestTelemetry.regions.length + spotSum;
          }
          if (res.imageDataUrl) latestTelemetry.imageDataUrl = res.imageDataUrl;
          if (res.grayImageDataUrl) latestTelemetry.grayImageDataUrl = res.grayImageDataUrl;
          if (latestTelemetry.imageDataUrl) {
            applyActiveSdoImage();
            return latestTelemetry;
          }
        }
      }
      const directImg = new Image();
      directImg.crossOrigin = 'anonymous';
      directImg.onload = () => {
        requestAnimationFrame(() => unwrapRealSdoDiskOntoSphereTexture(directImg));
      };
      directImg.src = 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMIIF.jpg';
    } catch (_e) {}
    return latestTelemetry;
  }

  setTimeout(() => syncLiveSolarTelemetry(false), 300);
  setInterval(() => syncLiveSolarTelemetry(false), 300000);

  function heliographicLatLonToSunWorld(lat, lon, radius = R_SUN_GLOBE, target = new THREE.Vector3()) {
    const phi = (90.0 - lat) * DEG2RAD;
    const theta = (lon + 180.0) * DEG2RAD;
    const sinPhi = Math.sin(phi);
    target.set(
      -radius * sinPhi * Math.cos(theta),
       radius * Math.cos(phi),
       radius * sinPhi * Math.sin(theta)
    );
    target.applyQuaternion(sunMesh.quaternion);
    target.add(sunMesh.position);
    return target;
  }

  function sunWorldPointToHeliographicLatLon(worldPt) {
    const localPt = worldPt.clone().sub(sunMesh.position);
    const invQuat = sunMesh.quaternion.clone().invert();
    localPt.applyQuaternion(invQuat);
    const r = localPt.length();
    if (r === 0) return { lat: 0, lon: 0 };
    const phi = Math.acos(THREE.MathUtils.clamp(localPt.y / r, -1.0, 1.0));
    return {
      lat: 90.0 - phi * RAD2DEG,
      lon: Math.atan2(-localPt.z, localPt.x) * RAD2DEG
    };
  }

  function updateHeliocentricSolarSystem(nowMs, showOrbitRing = true) {
    if (sunUnitVec) {
      sunMesh.position.copy(sunUnitVec).multiplyScalar(DIST_SUN_ORBIT);
    }
    latestTelemetry.worldPos.copy(sunMesh.position);

    const dirToEarth = sunMesh.position.clone().negate().normalize();
    const yaw = Math.atan2(-dirToEarth.z, dirToEarth.x);
    sunMesh.rotation.set(0, yaw, 0);
    sunMesh.updateMatrixWorld(true);

    if (orbitRingLine) try { if (orbitRingLine) orbitRingLine.visible = Boolean(showOrbitRing); } catch (_e) {}
    if (showOrbitRing && sunUnitVec) {
      const posArr = orbitRingGeo.attributes.position.array;
      const e1 = sunUnitVec.clone().negate().normalize();
      const up = new THREE.Vector3(0, 1, 0);
      const e2 = new THREE.Vector3().crossVectors(up, e1).normalize();
      const nPlane = new THREE.Vector3().crossVectors(e1, e2).normalize();
      const e2Ortho = new THREE.Vector3().crossVectors(nPlane, e1).normalize();

      let ptr = 0;
      for (let i = 0; i <= orbitSegments; i++) {
        const ang = (i / orbitSegments) * Math.PI * 2.0;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        posArr[ptr++] = sunMesh.position.x + (e1.x * c + e2Ortho.x * s) * DIST_SUN_ORBIT;
        posArr[ptr++] = sunMesh.position.y + (e1.y * c + e2Ortho.y * s) * DIST_SUN_ORBIT;
        posArr[ptr++] = sunMesh.position.z + (e1.z * c + e2Ortho.z * s) * DIST_SUN_ORBIT;
      }
      orbitRingGeo.attributes.position.needsUpdate = true;
    }
    return latestTelemetry;
  }

  function toggleColorMode() {
    latestTelemetry.colorMode = latestTelemetry.colorMode === 'color' ? 'gray' : 'color';
    applyActiveSdoImage();
    return latestTelemetry.colorMode;
  }

  return {
    solarGroup,
    sunGroup: solarGroup,
    sunMesh,
    orbitRingLine,
    sunOrbitLine: orbitRingLine,
    updateSolarSystem: updateHeliocentricSolarSystem,
    update: updateHeliocentricSolarSystem,
    updateHeliocentricSolarSystem,
    update: updateHeliocentricSolarSystem,
    heliographicLatLonToSunWorld,
    sunWorldPointToHeliographicLatLon,
    getLatestSolarTelemetry: () => latestTelemetry,
    refreshTelemetry: syncLiveSolarTelemetry,
    syncLiveSolarTelemetry,
    toggleColorMode
  };
}
