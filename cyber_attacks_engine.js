/**
 * @file cyber_attacks_engine.js
 * @module CyberAttacksEngine
 * @description
 * Live Global Cyber Attacks & Threat Intelligence Arcs Engine (`REV 14.05`).
 * - Fetches unauthenticated public threat feeds via `cyber:fetchThreats` (Feodo Tracker,
 *   abuse.ch SSLBL, SANS ISC DShield, Blocklist.de SSH/Apache/Bots/Mail/Brute, Emerging Threats)
 *   with automatic cached sample fallback if offline or rate-limited.
 * - Renders animated 3D great-circle attack arcs in 3 batched WebGL draw calls
 *   (static arc rails, animated glowing packet tails, and pulsing packet heads/nodes).
 * - Exposes interactive 2D impact ripples, hover tooltips, click-to-inspect telemetry cards,
 *   and full GPU/timer disposal when toggled off.
 */

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export const CYBER_ATTACK_TYPES = {
  BOTNET_C2: {
    key: 'BOTNET_C2',
    label: 'Botnet C2 / Malware',
    shortLabel: 'Botnet C2',
    color: '#ef4444',
    hex: 0xef4444
  },
  DDOS_SCAN: {
    key: 'DDOS_SCAN',
    label: 'DDoS / Active Scan',
    shortLabel: 'DDoS / Scan',
    color: '#f97316',
    hex: 0xf97316
  },
  SSH_BRUTE: {
    key: 'SSH_BRUTE',
    label: 'SSH / Auth Brute-Force',
    shortLabel: 'Brute-Force',
    color: '#facc15',
    hex: 0xfacc15
  },
  WEB_EXPLOIT: {
    key: 'WEB_EXPLOIT',
    label: 'Web / HTTP Exploit',
    shortLabel: 'Web Exploit',
    color: '#c084fc',
    hex: 0xc084fc
  },
  PHISHING_MAIL: {
    key: 'PHISHING_MAIL',
    label: 'Phishing / Mail Relay',
    shortLabel: 'Phishing',
    color: '#22d3ee',
    hex: 0x22d3ee
  }
};

export const CYBER_SAMPLE_ARCS = [
  { id: 'sample-1', type: 'BOTNET_C2', threatName: 'Emotet / QakBot C2 Beacon', srcIp: '185.220.101.45', srcPort: 443, srcCity: 'Frankfurt', srcCountry: 'Germany', srcCountryCode: 'DE', srcLat: 50.1109, srcLon: 8.6821, srcAsn: 'AS205100', srcIsp: 'Relay Infrastructure', dstName: 'Ashburn IX (US-East)', dstCity: 'Ashburn', dstCountry: 'United States', dstLat: 39.0438, dstLon: -77.4874, sourceFeed: 'Cached Threat Snapshot', reports: 1420, isFallback: true },
  { id: 'sample-2', type: 'DDOS_SCAN', threatName: 'SYN / UDP Reflection Flood', srcIp: '91.191.209.198', srcPort: 53, srcCity: 'Moscow', srcCountry: 'Russia', srcCountryCode: 'RU', srcLat: 55.7558, srcLon: 37.6173, srcAsn: 'AS49505', srcIsp: 'Transit Network', dstName: 'London LINX (LON1)', dstCity: 'London', dstCountry: 'United Kingdom', dstLat: 51.5072, dstLon: -0.1276, sourceFeed: 'Cached Threat Snapshot', reports: 8153, isFallback: true },
  { id: 'sample-3', type: 'SSH_BRUTE', threatName: 'Automated SSH Dictionary Spray', srcIp: '118.126.88.14', srcPort: 22, srcCity: 'Chengdu', srcCountry: 'China', srcCountryCode: 'CN', srcLat: 30.5728, srcLon: 104.0668, srcAsn: 'AS45090', srcIsp: 'Cloud Hosting Net', dstName: 'San Jose Equinix (SV5)', dstCity: 'San Jose', dstCountry: 'United States', dstLat: 37.3382, dstLon: -121.8863, sourceFeed: 'Cached Threat Snapshot', reports: 940, isFallback: true },
  { id: 'sample-4', type: 'WEB_EXPLOIT', threatName: 'Apache / CVE RCE Probe', srcIp: '45.155.205.91', srcPort: 8080, srcCity: 'Amsterdam', srcCountry: 'Netherlands', srcCountryCode: 'NL', srcLat: 52.3676, srcLon: 4.9041, srcAsn: 'AS210558', srcIsp: 'VPS Backbone', dstName: 'New York NYIIX', dstCity: 'New York', dstCountry: 'United States', dstLat: 40.7128, dstLon: -74.006, sourceFeed: 'Cached Threat Snapshot', reports: 612, isFallback: true },
  { id: 'sample-5', type: 'PHISHING_MAIL', threatName: 'Credential Harvest Relay', srcIp: '177.54.142.19', srcPort: 25, srcCity: 'São Paulo', srcCountry: 'Brazil', srcCountryCode: 'BR', srcLat: -23.5505, srcLon: -46.6333, srcAsn: 'AS262589', srcIsp: 'South America Transit', dstName: 'Frankfurt DE-CIX', dstCity: 'Frankfurt', dstCountry: 'Germany', dstLat: 50.1109, dstLon: 8.6821, sourceFeed: 'Cached Threat Snapshot', reports: 488, isFallback: true },
  { id: 'sample-6', type: 'BOTNET_C2', threatName: 'Pikabot C2 Controller', srcIp: '162.243.103.246', srcPort: 8080, srcCity: 'New York', srcCountry: 'United States', srcCountryCode: 'US', srcLat: 40.7128, srcLon: -74.006, srcAsn: 'AS14061', srcIsp: 'Cloud Node', dstName: 'Tokyo JPIX', dstCity: 'Tokyo', dstCountry: 'Japan', dstLat: 35.6762, dstLon: 139.6503, sourceFeed: 'Cached Threat Snapshot', reports: 310, isFallback: true },
  { id: 'sample-7', type: 'DDOS_SCAN', threatName: 'NTP / DNS Amplification Probe', srcIp: '103.145.73.22', srcPort: 123, srcCity: 'Mumbai', srcCountry: 'India', srcCountryCode: 'IN', srcLat: 19.076, srcLon: 72.8777, srcAsn: 'AS139543', srcIsp: 'Regional Carrier', dstName: 'Singapore Equinix (SG1)', dstCity: 'Singapore', dstCountry: 'Singapore', dstLat: 1.3521, dstLon: 103.8198, sourceFeed: 'Cached Threat Snapshot', reports: 2450, isFallback: true },
  { id: 'sample-8', type: 'SSH_BRUTE', threatName: 'Root Key / Pam Brute Spray', srcIp: '193.142.146.38', srcPort: 22, srcCity: 'Bucharest', srcCountry: 'Romania', srcCountryCode: 'RO', srcLat: 44.4268, srcLon: 26.1025, srcAsn: 'AS39743', srcIsp: 'Hosting Exchange', dstName: 'Paris France-IX', dstCity: 'Paris', dstCountry: 'France', dstLat: 48.8566, dstLon: 2.3522, sourceFeed: 'Cached Threat Snapshot', reports: 730, isFallback: true },
  { id: 'sample-9', type: 'WEB_EXPLOIT', threatName: 'SQLi / API Gateway Scanner', srcIp: '121.40.118.77', srcPort: 443, srcCity: 'Hangzhou', srcCountry: 'China', srcCountryCode: 'CN', srcLat: 30.2741, srcLon: 120.1551, srcAsn: 'AS37963', srcIsp: 'Cloud Carrier', dstName: 'Seoul KINX', dstCity: 'Seoul', dstCountry: 'South Korea', dstLat: 37.5665, dstLon: 126.978, sourceFeed: 'Cached Threat Snapshot', reports: 525, isFallback: true },
  { id: 'sample-10', type: 'BOTNET_C2', threatName: 'Cobalt Strike / Beacon Stage', srcIp: '50.16.16.211', srcPort: 443, srcCity: 'Ashburn', srcCountry: 'United States', srcCountryCode: 'US', srcLat: 39.0438, srcLon: -77.4874, srcAsn: 'AS14618', srcIsp: 'Cloud Instance', dstName: 'Amsterdam AMS-IX', dstCity: 'Amsterdam', dstCountry: 'Netherlands', dstLat: 52.3676, dstLon: 4.9041, sourceFeed: 'Cached Threat Snapshot', reports: 410, isFallback: true },
  { id: 'sample-11', type: 'DDOS_SCAN', threatName: 'Mass Port 445 / RDP Recon', srcIp: '194.224.249.214', srcPort: 3389, srcCity: 'Madrid', srcCountry: 'Spain', srcCountryCode: 'ES', srcLat: 40.4168, srcLon: -3.7038, srcAsn: 'AS3352', srcIsp: 'Iberian Fiber', dstName: 'Toronto TorIX', dstCity: 'Toronto', dstCountry: 'Canada', dstLat: 43.6532, dstLon: -79.3832, sourceFeed: 'Cached Threat Snapshot', reports: 3095, isFallback: true },
  { id: 'sample-12', type: 'PHISHING_MAIL', threatName: 'SMTP Spoof & Bulk Phish', srcIp: '41.202.219.44', srcPort: 587, srcCity: 'Lagos', srcCountry: 'Nigeria', srcCountryCode: 'NG', srcLat: 6.5244, srcLon: 3.3792, srcAsn: 'AS29465', srcIsp: 'West Africa Access', dstName: 'London LINX (LON1)', dstCity: 'London', dstCountry: 'United Kingdom', dstLat: 51.5072, dstLon: -0.1276, sourceFeed: 'Cached Threat Snapshot', reports: 380, isFallback: true },
  { id: 'sample-13', type: 'WEB_EXPLOIT', threatName: 'PHP / CMS Shell Injection', srcIp: '103.224.182.241', srcPort: 80, srcCity: 'Sydney', srcCountry: 'Australia', srcCountryCode: 'AU', srcLat: -33.8688, srcLon: 151.2093, srcAsn: 'AS133618', srcIsp: 'Pacific Gateway', dstName: 'Tokyo JPIX', dstCity: 'Tokyo', dstCountry: 'Japan', dstLat: 35.6762, dstLon: 139.6503, sourceFeed: 'Cached Threat Snapshot', reports: 295, isFallback: true },
  { id: 'sample-14', type: 'SSH_BRUTE', threatName: 'OpenSSH Password Spray', srcIp: '210.114.22.90', srcPort: 22, srcCity: 'Seoul', srcCountry: 'South Korea', srcCountryCode: 'KR', srcLat: 37.5665, srcLon: 126.978, srcAsn: 'AS4766', srcIsp: 'Metro Core Net', dstName: 'Sydney Equinix (SY3)', dstCity: 'Sydney', dstCountry: 'Australia', dstLat: -33.8688, dstLon: 151.2093, sourceFeed: 'Cached Threat Snapshot', reports: 620, isFallback: true },
  { id: 'sample-15', type: 'BOTNET_C2', threatName: 'Bumblebee / AsyncRAT C2', srcIp: '185.94.111.1', srcPort: 8443, srcCity: 'Kyiv', srcCountry: 'Ukraine', srcCountryCode: 'UA', srcLat: 50.4501, srcLon: 30.5234, srcAsn: 'AS57043', srcIsp: 'Eastern Backbone', dstName: 'Ashburn IX (US-East)', dstCity: 'Ashburn', dstCountry: 'United States', dstLat: 39.0438, dstLon: -77.4874, sourceFeed: 'Cached Threat Snapshot', reports: 1940, isFallback: true },
  { id: 'sample-16', type: 'DDOS_SCAN', threatName: 'HTTP/2 Rapid Reset Probe', srcIp: '202.182.114.6', srcPort: 443, srcCity: 'Tokyo', srcCountry: 'Japan', srcCountryCode: 'JP', srcLat: 35.6762, srcLon: 139.6503, srcAsn: 'AS20473', srcIsp: 'Edge Cloud Asia', dstName: 'San Jose Equinix (SV5)', dstCity: 'San Jose', dstCountry: 'United States', dstLat: 37.3382, dstLon: -121.8863, sourceFeed: 'Cached Threat Snapshot', reports: 1680, isFallback: true }
];

function escHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function latLonToUnitSphere(lat, lon) {
  const phi = lat * DEG2RAD;
  const lam = lon * DEG2RAD;
  const cPhi = Math.cos(phi);
  return [cPhi * Math.cos(lam), Math.sin(phi), cPhi * Math.sin(lam)];
}

/**
 * Pure great-circle slerp with Earth-surface pinned endpoints (`radiusBase + surfaceEpsilon`)
 * and smooth parabolic arch elevation across interior points (`0 < t < 1`).
 */
export function computeGreatCircleArcPoints(srcLat, srcLon, dstLat, dstLon, radiusBase = 100, segments = 32, surfaceEpsilon = 0.004) {
  const nSeg = Math.max(4, Math.round(segments));
  const surfaceR = radiusBase + (Number.isFinite(surfaceEpsilon) ? surfaceEpsilon : 0.004);
  const a = latLonToUnitSphere(srcLat, srcLon);
  const b = latLonToUnitSphere(dstLat, dstLon);
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const omega = Math.acos(dot);
  const sinOmega = Math.sin(omega);
  const maxLift = Math.max(1.2, Math.min(14.0, (omega / Math.PI) * 16.0));
  const out = [];

  // Deterministic tangent vector for near-antipodal endpoints so arcs arch around Earth instead of piercing the core
  let perpX = 0, perpY = 0, perpZ = 0;
  if (dot < -0.999) {
    const refX = Math.abs(a[1]) < 0.9 ? 0 : 1;
    const refY = Math.abs(a[1]) < 0.9 ? 1 : 0;
    const refZ = 0;
    perpX = a[1] * refZ - a[2] * refY;
    perpY = a[2] * refX - a[0] * refZ;
    perpZ = a[0] * refY - a[1] * refX;
    const pMag = Math.hypot(perpX, perpY, perpZ) || 1;
    perpX /= pMag; perpY /= pMag; perpZ /= pMag;
  }

  for (let i = 0; i <= nSeg; i++) {
    if (i === 0) {
      out.push({ lat: srcLat, lon: srcLon, r: surfaceR, t: 0 });
      continue;
    }
    if (i === nSeg) {
      out.push({ lat: dstLat, lon: dstLon, r: surfaceR, t: 1 });
      continue;
    }
    const t = i / nSeg;
    let x, y, z;
    if (dot < -0.999) {
      const ang = t * Math.PI;
      x = Math.cos(ang) * a[0] + Math.sin(ang) * perpX;
      y = Math.cos(ang) * a[1] + Math.sin(ang) * perpY;
      z = Math.cos(ang) * a[2] + Math.sin(ang) * perpZ;
    } else if (sinOmega < 1e-4) {
      x = a[0] + (b[0] - a[0]) * t;
      y = a[1] + (b[1] - a[1]) * t;
      z = a[2] + (b[2] - a[2]) * t;
      const mag = Math.hypot(x, y, z) || 1;
      x /= mag; y /= mag; z /= mag;
    } else {
      const s0 = Math.sin((1 - t) * omega) / sinOmega;
      const s1 = Math.sin(t * omega) / sinOmega;
      x = s0 * a[0] + s1 * b[0];
      y = s0 * a[1] + s1 * b[1];
      z = s0 * a[2] + s1 * b[2];
    }
    const lat = Math.asin(Math.max(-1, Math.min(1, y))) * RAD2DEG;
    const lon = Math.atan2(z, x) * RAD2DEG;
    const r = surfaceR + Math.sin(Math.PI * t) * maxLift;
    out.push({ lat, lon, r, t });
  }
  return out;
}

function createGlowTexture(THREE) {
  if (typeof document === 'undefined' || !THREE) return null;
  const cvs = document.createElement('canvas');
  cvs.width = 64;
  cvs.height = 64;
  const ctx = cvs.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.32, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.68, 'rgba(255,255,255,0.28)');
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cvs);
  tex.needsUpdate = true;
  return tex;
}

function isOccludedByEarthSphere(camPos, worldPos, globeCenter, occRadius) {
  const dx = worldPos.x - camPos.x;
  const dy = worldPos.y - camPos.y;
  const dz = worldPos.z - camPos.z;
  const fx = camPos.x - globeCenter.x;
  const fy = camPos.y - globeCenter.y;
  const fz = camPos.z - globeCenter.z;
  const a = dx * dx + dy * dy + dz * dz;
  if (a < 1e-8) return false;
  const b = 2 * (fx * dx + fy * dy + fz * dz);
  const c = (fx * fx + fy * fy + fz * fz) - occRadius * occRadius;
  const disc = b * b - 4 * a * c;
  if (disc <= 0) return false;
  const sq = Math.sqrt(disc);
  const t1 = (-b - sq) / (2 * a);
  const t2 = (-b + sq) / (2 * a);
  return (t1 > 0.001 && t1 < 0.999) || (t2 > 0.001 && t2 < 0.999);
}

export function initCyberAttacksEngine(deps = {}) {
  const {
    THREE, globeGroup, earthSurfaceGroup, mountEarthSurfaceLayer,
    R_BASE_GLOBE = 100, EARTH_SURFACE_EPSILON = 0.004,
    latLonToVector3, startCameraSlerpTo, setFocusToEarth
  } = deps;
  if (typeof window !== 'undefined' && window.__CYBER_ATTACKS_ENGINE_INIT) {
    return window.__CYBER_ATTACKS_ENGINE;
  }
  if (typeof window !== 'undefined') window.__CYBER_ATTACKS_ENGINE_INIT = true;

  const state = {
    rev: '14.05',
    enabled: false,
    loading: false,
    live: false,
    source: 'Cached Sample Threats',
    sourcesActive: [],
    updatedUtc: '',
    fetchedMs: 0,
    totalIndicators: 0,
    arcs: [],
    preparedArcs: [],
    hitTargets: [],
    rafId: null,
    refreshTimer: null,
    selectedArcId: null
  };

  let cyberGroup = null;
  let baseArcMesh = null;
  let pulseTailMesh = null;
  let nodePointsMesh = null;
  let glowSpriteTex = null;
  let tailPosBuf = null;
  let tailColBuf = null;
  let ptPosBuf = null;
  let ptColBuf = null;
  const ARC_SEGS = 32;
  const TAIL_STEPS = 6;

  function disposeCyberMeshes() {
    if (cyberGroup) {
      while (cyberGroup.children.length > 0) {
        const ch = cyberGroup.children[0];
        cyberGroup.remove(ch);
        if (ch.geometry) ch.geometry.dispose();
        if (ch.material) {
          if (Array.isArray(ch.material)) ch.material.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
          else { if (ch.material.map) ch.material.map.dispose(); ch.material.dispose(); }
        }
      }
      cyberGroup.visible = false;
    }
    if (glowSpriteTex) {
      glowSpriteTex.dispose();
      glowSpriteTex = null;
    }
    baseArcMesh = null;
    pulseTailMesh = null;
    nodePointsMesh = null;
    tailPosBuf = null;
    tailColBuf = null;
    ptPosBuf = null;
    ptColBuf = null;
    state.preparedArcs = [];
  }

  function updatePillUi() {
    const btn = document.getElementById('btn-cyber-attacks');
    if (btn) {
      btn.classList.toggle('cyber-active', state.enabled);
      if (!state.enabled) btn.classList.remove('active');
    }

    const pill = document.getElementById('cyber-attacks-pill');
    const metaEl = document.getElementById('cyber-pill-meta');
    const statsEl = document.getElementById('cyber-pill-stats');
    if (!pill) return;

    const isEarth = document.body?.dataset?.uiContext === 'EARTH';
    if (cyberGroup) cyberGroup.visible = state.enabled && isEarth;
    if (!state.enabled || !isEarth) {
      pill.style.display = 'none';
      window.__layoutGlobesOverlays?.();
      return;
    }

    pill.style.display = 'block';
    if (metaEl) {
      metaEl.textContent = state.loading
        ? 'Fetching Live Feeds...'
        : `${state.updatedUtc || 'Live'} • ${state.live ? state.source : 'Cached Offline Snapshot'}`;
    }
    if (statsEl) {
      const counts = { BOTNET_C2: 0, DDOS_SCAN: 0, SSH_BRUTE: 0, WEB_EXPLOIT: 0, PHISHING_MAIL: 0 };
      for (const a of state.arcs) {
        if (a.type in counts) counts[a.type]++;
      }
      statsEl.innerHTML = [
        `<span style="color:#fecaca;">Arcs: <b>${state.arcs.length}</b></span>`,
        `<span style="color:#ef4444;">● C2: <b>${counts.BOTNET_C2}</b></span>`,
        `<span style="color:#f97316;">● DDoS: <b>${counts.DDOS_SCAN}</b></span>`,
        `<span style="color:#facc15;">● Brute: <b>${counts.SSH_BRUTE}</b></span>`,
        `<span style="color:#c084fc;">● Web: <b>${counts.WEB_EXPLOIT}</b></span>`,
        `<span style="color:#22d3ee;">● Phish: <b>${counts.PHISHING_MAIL}</b></span>`
      ].join(' ');
    }
    window.__layoutGlobesOverlays?.();
  }

  function rebuildCyber3DGeometry() {
    if (!THREE || (!globeGroup && !earthSurfaceGroup) || !latLonToVector3) return;
    const surfaceEps = Number.isFinite(EARTH_SURFACE_EPSILON) ? EARTH_SURFACE_EPSILON : 0.004;
    if (!cyberGroup) {
      cyberGroup = new THREE.Group();
      cyberGroup.name = 'cyber_attacks_group';
    }
    if (typeof mountEarthSurfaceLayer === 'function') {
      mountEarthSurfaceLayer(cyberGroup, { altitudeMode: 'surface', layerId: 'track-cyber' });
    } else {
      const parent = earthSurfaceGroup || globeGroup;
      if (cyberGroup.parent !== parent) parent.add(cyberGroup);
      if (cyberGroup.position?.set) cyberGroup.position.set(0, 0, 0);
      if (cyberGroup.rotation?.set) cyberGroup.rotation.set(0, 0, 0);
      if (cyberGroup.scale?.set) cyberGroup.scale.set(1, 1, 1);
    }

    disposeCyberMeshes();
    const isEarth = document.body?.dataset?.uiContext === 'EARTH';
    if (!state.enabled || state.arcs.length === 0) {
      cyberGroup.visible = false;
      return;
    }
    cyberGroup.visible = isEarth;

    const arcs = state.arcs;
    const prepared = [];
    const basePositions = new Float32Array(arcs.length * ARC_SEGS * 2 * 3);
    const baseColors = new Float32Array(arcs.length * ARC_SEGS * 2 * 3);
    const tmpCol = new THREE.Color();

    let bOff = 0;
    for (let i = 0; i < arcs.length; i++) {
      const arc = arcs[i];
      const meta = CYBER_ATTACK_TYPES[arc.type] || CYBER_ATTACK_TYPES.BOTNET_C2;
      tmpCol.set(meta.color);
      const pts = computeGreatCircleArcPoints(arc.srcLat, arc.srcLon, arc.dstLat, arc.dstLon, R_BASE_GLOBE, ARC_SEGS, surfaceEps);
      const vecs = pts.map((p) => latLonToVector3(p.lat, p.lon, p.r));
      const apex = vecs[Math.floor(vecs.length * 0.5)];
      const phase = ((i * 0.173) % 1.0);
      const speed = 0.24 + ((i * 37) % 10) * 0.018;

      prepared.push({ arc, meta, color: tmpCol.clone(), vecs, srcVec: vecs[0], dstVec: vecs[vecs.length - 1], apex, phase, speed });

      for (let s = 0; s < ARC_SEGS; s++) {
        const p0 = vecs[s];
        const p1 = vecs[s + 1];
        const shade = 0.55 + 0.45 * Math.sin((s / ARC_SEGS) * Math.PI);
        basePositions[bOff] = p0.x;
        basePositions[bOff + 1] = p0.y;
        basePositions[bOff + 2] = p0.z;
        basePositions[bOff + 3] = p1.x;
        basePositions[bOff + 4] = p1.y;
        basePositions[bOff + 5] = p1.z;

        baseColors[bOff] = tmpCol.r * shade;
        baseColors[bOff + 1] = tmpCol.g * shade;
        baseColors[bOff + 2] = tmpCol.b * shade;
        baseColors[bOff + 3] = tmpCol.r * shade;
        baseColors[bOff + 4] = tmpCol.g * shade;
        baseColors[bOff + 5] = tmpCol.b * shade;
        bOff += 6;
      }
    }
    state.preparedArcs = prepared;

    // 1. Static arc rails (1 draw call)
    const baseGeo = new THREE.BufferGeometry();
    baseGeo.setAttribute('position', new THREE.BufferAttribute(basePositions, 3));
    baseGeo.setAttribute('color', new THREE.BufferAttribute(baseColors, 3));
    baseGeo.computeBoundingSphere();
    const baseMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.34,
      depthTest: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });
    baseArcMesh = new THREE.LineSegments(baseGeo, baseMat);
    baseArcMesh.name = 'cyber_attack_rails';
    baseArcMesh.frustumCulled = false;
    baseArcMesh.renderOrder = 61;
    cyberGroup.add(baseArcMesh);

    // 2. Animated comet tails (1 draw call)
    tailPosBuf = new Float32Array(arcs.length * TAIL_STEPS * 2 * 3);
    tailColBuf = new Float32Array(arcs.length * TAIL_STEPS * 2 * 3);
    const tailGeo = new THREE.BufferGeometry();
    tailGeo.setAttribute('position', new THREE.BufferAttribute(tailPosBuf, 3));
    tailGeo.setAttribute('color', new THREE.BufferAttribute(tailColBuf, 3));
    const tailMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthTest: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });
    pulseTailMesh = new THREE.LineSegments(tailGeo, tailMat);
    pulseTailMesh.name = 'cyber_attack_pulses';
    pulseTailMesh.frustumCulled = false;
    pulseTailMesh.renderOrder = 62;
    cyberGroup.add(pulseTailMesh);

    // 3. Packet heads + surface-pinned origin/target nodes (1 draw call)
    const totalPts = arcs.length * 3;
    ptPosBuf = new Float32Array(totalPts * 3);
    ptColBuf = new Float32Array(totalPts * 3);
    const ptGeo = new THREE.BufferGeometry();
    ptGeo.setAttribute('position', new THREE.BufferAttribute(ptPosBuf, 3));
    ptGeo.setAttribute('color', new THREE.BufferAttribute(ptColBuf, 3));
    glowSpriteTex = createGlowTexture(THREE);
    const ptMat = new THREE.PointsMaterial({
      size: 9.0,
      sizeAttenuation: false,
      map: glowSpriteTex || undefined,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthTest: true,
      depthWrite: false
    });
    nodePointsMesh = new THREE.Points(ptGeo, ptMat);
    nodePointsMesh.name = 'cyber_attack_nodes';
    nodePointsMesh.frustumCulled = false;
    nodePointsMesh.renderOrder = 63;
    cyberGroup.add(nodePointsMesh);

    animateCyberStep(performance.now() * 0.001);
  }

  function sampleArcVector(vecs, t) {
    const cl = Math.max(0, Math.min(1, t));
    const f = cl * (vecs.length - 1);
    const i0 = Math.min(vecs.length - 2, Math.floor(f));
    const frac = f - i0;
    const a = vecs[i0];
    const b = vecs[i0 + 1];
    return {
      x: a.x + (b.x - a.x) * frac,
      y: a.y + (b.y - a.y) * frac,
      z: a.z + (b.z - a.z) * frac
    };
  }

  function animateCyberStep(secNow) {
    if (!state.enabled || !state.preparedArcs.length || !tailPosBuf || !ptPosBuf) return;
    const prep = state.preparedArcs;
    let tOff = 0;
    let pOff = 0;

    for (let i = 0; i < prep.length; i++) {
      const item = prep[i];
      const u = (item.phase + secNow * item.speed) % 1.0;
      const head = sampleArcVector(item.vecs, u);
      const col = item.color;

      // Tail segments trailing behind u
      for (let k = 0; k < TAIL_STEPS; k++) {
        const f0 = Math.max(0, u - (k / TAIL_STEPS) * 0.16);
        const f1 = Math.max(0, u - ((k + 1) / TAIL_STEPS) * 0.16);
        const v0 = sampleArcVector(item.vecs, f0);
        const v1 = sampleArcVector(item.vecs, f1);
        const fade0 = 1.0 - k / TAIL_STEPS;
        const fade1 = 1.0 - (k + 1) / TAIL_STEPS;

        tailPosBuf[tOff] = v0.x; tailPosBuf[tOff + 1] = v0.y; tailPosBuf[tOff + 2] = v0.z;
        tailPosBuf[tOff + 3] = v1.x; tailPosBuf[tOff + 4] = v1.y; tailPosBuf[tOff + 5] = v1.z;

        tailColBuf[tOff] = Math.min(1, col.r * 1.25 * fade0 + 0.25 * fade0);
        tailColBuf[tOff + 1] = Math.min(1, col.g * 1.25 * fade0 + 0.25 * fade0);
        tailColBuf[tOff + 2] = Math.min(1, col.b * 1.25 * fade0 + 0.25 * fade0);
        tailColBuf[tOff + 3] = col.r * fade1;
        tailColBuf[tOff + 4] = col.g * fade1;
        tailColBuf[tOff + 5] = col.b * fade1;
        tOff += 6;
      }

      // Packet head point (white-hot core tinted by category)
      ptPosBuf[pOff] = head.x; ptPosBuf[pOff + 1] = head.y; ptPosBuf[pOff + 2] = head.z;
      ptColBuf[pOff] = Math.min(1, col.r * 0.6 + 0.45);
      ptColBuf[pOff + 1] = Math.min(1, col.g * 0.6 + 0.45);
      ptColBuf[pOff + 2] = Math.min(1, col.b * 0.6 + 0.45);
      pOff += 3;

      // Source origin node
      ptPosBuf[pOff] = item.srcVec.x; ptPosBuf[pOff + 1] = item.srcVec.y; ptPosBuf[pOff + 2] = item.srcVec.z;
      ptColBuf[pOff] = col.r; ptColBuf[pOff + 1] = col.g; ptColBuf[pOff + 2] = col.b;
      pOff += 3;

      // Target destination hub node
      const pulse = 0.65 + 0.35 * Math.sin(secNow * 5.0 + i);
      ptPosBuf[pOff] = item.dstVec.x; ptPosBuf[pOff + 1] = item.dstVec.y; ptPosBuf[pOff + 2] = item.dstVec.z;
      ptColBuf[pOff] = Math.min(1, col.r * pulse + 0.2);
      ptColBuf[pOff + 1] = Math.min(1, col.g * pulse + 0.2);
      ptColBuf[pOff + 2] = Math.min(1, col.b * pulse + 0.2);
      pOff += 3;
    }

    if (pulseTailMesh?.geometry) {
      pulseTailMesh.geometry.attributes.position.needsUpdate = true;
      pulseTailMesh.geometry.attributes.color.needsUpdate = true;
    }
    if (nodePointsMesh?.geometry) {
      nodePointsMesh.geometry.attributes.position.needsUpdate = true;
      nodePointsMesh.geometry.attributes.color.needsUpdate = true;
    }
  }

  function tick(nowMs) {
    if (!state.enabled) {
      state.rafId = null;
      return;
    }
    if (document.body?.dataset?.uiContext === 'EARTH' && state.preparedArcs.length > 0) {
      animateCyberStep(nowMs * 0.001);
    }
    state.rafId = requestAnimationFrame(tick);
  }

  async function refresh(force = false) {
    if (!state.enabled || state.loading) return;
    state.loading = true;
    updatePillUi();
    try {
      const res = window.globeDesktopAPI?.fetchCyberThreats
        ? await window.globeDesktopAPI.fetchCyberThreats({ force: Boolean(force) })
        : null;
      if (!state.enabled) return;
      if (res && Array.isArray(res.arcs) && res.arcs.length > 0) {
        state.arcs = res.arcs;
        state.live = Boolean(res.live);
        state.source = res.sourceSummary || (res.sourcesActive || []).join(' + ') || 'Public Threat Feeds';
        state.sourcesActive = res.sourcesActive || [];
        state.updatedUtc = res.updatedUtc || new Date().toISOString().slice(11, 16) + ' UTC';
        state.fetchedMs = res.fetchedMs || Date.now();
        state.totalIndicators = res.totalIndicators || res.arcs.length;
      } else if (state.arcs.length === 0) {
        state.arcs = CYBER_SAMPLE_ARCS;
        state.live = false;
        state.source = 'Cached Sample Threats';
        state.updatedUtc = new Date().toISOString().slice(11, 16) + ' UTC';
        state.fetchedMs = Date.now();
        state.totalIndicators = CYBER_SAMPLE_ARCS.length;
      }
      if (state.enabled) rebuildCyber3DGeometry();
    } catch (err) {
      console.warn('[CYBER REV 14.05] Threat fetch fallback:', err.message);
      if (state.enabled && state.arcs.length === 0) {
        state.arcs = CYBER_SAMPLE_ARCS;
        state.live = false;
        state.source = 'Cached Sample Threats';
        state.updatedUtc = new Date().toISOString().slice(11, 16) + ' UTC';
        state.fetchedMs = Date.now();
        rebuildCyber3DGeometry();
      }
    } finally {
      state.loading = false;
      updatePillUi();
    }
  }

  function setEnabled(next) {
    state.enabled = Boolean(next);
    if (state.enabled) {
      if (state.arcs.length === 0) {
        state.arcs = CYBER_SAMPLE_ARCS;
        state.live = false;
        state.source = 'Warm-Start Snapshot (Syncing Live...)';
        state.updatedUtc = new Date().toISOString().slice(11, 16) + ' UTC';
        state.fetchedMs = Date.now();
      }
      rebuildCyber3DGeometry();
      updatePillUi();
      refresh(false);
      if (!state.refreshTimer) {
        state.refreshTimer = setInterval(() => {
          if (state.enabled && document.body?.dataset?.uiContext === 'EARTH') {
            refresh(true);
          }
        }, 5 * 60 * 1000);
      }
      if (!state.rafId) state.rafId = requestAnimationFrame(tick);
      const sub = document.getElementById('status-subtitle');
      if (sub) sub.textContent = `🛡️ Live Cyber Attacks Layer Active (${state.arcs.length} Global Threat Vectors)`;
    } else {
      if (state.rafId) {
        cancelAnimationFrame(state.rafId);
        state.rafId = null;
      }
      if (state.refreshTimer) {
        clearInterval(state.refreshTimer);
        state.refreshTimer = null;
      }
      state.hitTargets.length = 0;
      disposeCyberMeshes();
      updatePillUi();
    }
  }

  function openCyberCard(arc) {
    const card = document.getElementById('selected-card');
    const cardName = document.getElementById('card-name');
    const cardDetails = document.getElementById('card-details');
    if (!card || !cardName || !cardDetails) return;
    const meta = CYBER_ATTACK_TYPES[arc.type] || CYBER_ATTACK_TYPES.BOTNET_C2;
    state.selectedArcId = arc.id;
    card.style.borderColor = meta.color;
    cardName.innerHTML = `<span style="color:${meta.color};">🛡️ ${escHtml(meta.label)}</span>`;
    cardDetails.innerHTML = `
      <div style="display:flex; justify-content:space-between; font-size:10px; color:#94a3b8; font-family:monospace; margin-bottom:5px;">
        <span>Threat: <b style="color:#fde68a;">${escHtml(arc.threatName || meta.shortLabel)}</b></span>
        <span>${arc.isFallback ? 'CACHED SAMPLE' : 'LIVE FEED'}</span>
      </div>
      <div style="display:grid; grid-template-columns:repeat(2,1fr); gap:5px;">
        <div style="background:rgba(15,23,42,0.84); padding:4px 6px; border-radius:5px; border:1px solid rgba(148,163,184,0.22);">
          <span style="font-size:8.4px; color:#94a3b8; display:block;">SOURCE ORIGIN</span>
          <b style="color:#fda4af;">${escHtml([arc.srcCity, arc.srcCountry].filter(Boolean).join(', ') || arc.srcCountryCode || 'Unknown')}</b>
          <div style="font-size:9px; color:#cbd5e1; font-family:monospace;">${escHtml(arc.srcIp)}:${escHtml(arc.srcPort || '--')}</div>
        </div>
        <div style="background:rgba(15,23,42,0.84); padding:4px 6px; border-radius:5px; border:1px solid rgba(148,163,184,0.22);">
          <span style="font-size:8.4px; color:#94a3b8; display:block;">TARGET INFRASTRUCTURE</span>
          <b style="color:#7dd3fc;">${escHtml(arc.dstName || arc.dstCity)}</b>
          <div style="font-size:9px; color:#cbd5e1; font-family:monospace;">${escHtml(arc.dstCountry || '--')}</div>
        </div>
      </div>
      <div style="font-size:9.4px; color:#cbd5e1; font-family:monospace; margin-top:5px;">
        ASN/ISP: <b>${escHtml([arc.srcAsn, arc.srcIsp].filter(Boolean).join(' • ') || 'Public Transit')}</b><br/>
        Feed: <b style="color:#a7f3d0;">${escHtml(arc.sourceFeed || state.source)}</b> &bull; Reports: <b>${(arc.reports || 1).toLocaleString()}</b> &bull; ${escHtml(arc.timestampUtc || state.updatedUtc || 'Live UTC')}
      </div>
      <div style="display:flex; gap:6px; margin-top:6px;">
        <button id="btn-cyber-focus-src" class="zoom-btn-mini" style="width:auto; padding:0 8px; font-size:9.5px; border-color:#fb7185; color:#fecdd3;">🎯 Focus Source</button>
        <button id="btn-cyber-focus-dst" class="zoom-btn-mini" style="width:auto; padding:0 8px; font-size:9.5px; border-color:#38bdf8; color:#bae6fd;">🎯 Focus Target</button>
      </div>
    `;
    card.style.display = 'block';
    document.getElementById('btn-cyber-focus-src')?.addEventListener('click', () => {
      if (typeof setFocusToEarth === 'function' && document.body?.dataset?.uiContext !== 'EARTH') setFocusToEarth();
      startCameraSlerpTo?.(arc.srcLat, arc.srcLon, 2.5);
    });
    document.getElementById('btn-cyber-focus-dst')?.addEventListener('click', () => {
      if (typeof setFocusToEarth === 'function' && document.body?.dataset?.uiContext !== 'EARTH') setFocusToEarth();
      startCameraSlerpTo?.(arc.dstLat, arc.dstLon, 2.5);
    });
    window.__layoutGlobesOverlays?.();
  }

  function renderCyber2DOverlay({ labelsCtx, globeGroup: gGroup, earthSurfaceGroup: esGroup, camera, THREE: T3 }) {
    state.hitTargets.length = 0;
    if (!state.enabled || !labelsCtx || (!gGroup && !esGroup && !earthSurfaceGroup) || !camera || document.body?.dataset?.uiContext !== 'EARTH') return;

    const anchorGroup = esGroup || earthSurfaceGroup || gGroup;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const camPos = camera.position;
    const gCenter = new T3.Vector3();
    if (typeof anchorGroup.getWorldPosition === 'function') anchorGroup.getWorldPosition(gCenter);
    const camVec = camPos.clone().sub(gCenter);
    const camDist = camVec.length();
    const camNorm = camVec.clone().normalize();
    const horizonDotMin = R_BASE_GLOBE / Math.max(R_BASE_GLOBE + 0.0001, camDist);
    const occRadius = R_BASE_GLOBE * 0.9995;
    const wVec = new T3.Vector3();
    const dirNorm = new T3.Vector3();
    const nowPhase = (performance.now() * 0.0022) % 1.0;

    const drawnSources = new Set();
    const drawnTargets = new Set();
    for (let i = 0; i < state.preparedArcs.length; i++) {
      const item = state.preparedArcs[i];
      const { arc, meta } = item;

      // Surface-pinned attacker origin node dot (once per unique source coordinate)
      const srcKey = `${arc.srcLat.toFixed(2)}_${arc.srcLon.toFixed(2)}`;
      if (!drawnSources.has(srcKey)) {
        drawnSources.add(srcKey);
        wVec.copy(item.srcVec);
        anchorGroup.localToWorld(wVec);
        dirNorm.copy(wVec).sub(gCenter).normalize();
        if (dirNorm.dot(camNorm) >= horizonDotMin) {
          const projS = wVec.clone().project(camera);
          if (projS.z >= -1 && projS.z <= 1) {
            const sx0 = (projS.x * 0.5 + 0.5) * vw;
            const sy0 = (-projS.y * 0.5 + 0.5) * vh;
            if (sx0 >= 0 && sx0 <= vw && sy0 >= 0 && sy0 <= vh) {
              labelsCtx.save();
              labelsCtx.fillStyle = meta.color;
              labelsCtx.strokeStyle = '#09111f';
              labelsCtx.lineWidth = 1.25;
              labelsCtx.beginPath();
              labelsCtx.arc(sx0, sy0, 3.0, 0, Math.PI * 2);
              labelsCtx.fill();
              labelsCtx.stroke();
              labelsCtx.restore();
            }
          }
        }
      }

      // Surface-pinned target ripple ring (once per unique destination hub)
      const dstKey = `${arc.dstLat.toFixed(2)}_${arc.dstLon.toFixed(2)}`;
      if (!drawnTargets.has(dstKey)) {
        drawnTargets.add(dstKey);
        wVec.copy(item.dstVec);
        anchorGroup.localToWorld(wVec);
        dirNorm.copy(wVec).sub(gCenter).normalize();
        if (dirNorm.dot(camNorm) >= horizonDotMin) {
          const projD = wVec.clone().project(camera);
          if (projD.z >= -1 && projD.z <= 1) {
            const dx = (projD.x * 0.5 + 0.5) * vw;
            const dy = (-projD.y * 0.5 + 0.5) * vh;
            if (dx >= 0 && dx <= vw && dy >= 0 && dy <= vh) {
              const ringP = (nowPhase + i * 0.19) % 1.0;
              labelsCtx.save();
              labelsCtx.strokeStyle = meta.color;
              labelsCtx.globalAlpha = 0.62 * (1 - ringP);
              labelsCtx.lineWidth = 1.4;
              labelsCtx.beginPath();
              labelsCtx.arc(dx, dy, 4 + ringP * 11, 0, Math.PI * 2);
              labelsCtx.stroke();
              labelsCtx.restore();
            }
          }
        }
      }

      // Register hover/click hit targets at arc apex (height-occluded) and surface endpoints (horizon-culled)
      wVec.copy(item.apex);
      anchorGroup.localToWorld(wVec);
      if (!isOccludedByEarthSphere(camPos, wVec, gCenter, occRadius)) {
        const projA = wVec.clone().project(camera);
        if (projA.z >= -1 && projA.z <= 1) {
          const ax = (projA.x * 0.5 + 0.5) * vw;
          const ay = (-projA.y * 0.5 + 0.5) * vh;
          if (ax >= 0 && ax <= vw && ay >= 0 && ay <= vh) {
            state.hitTargets.push({ x: ax, y: ay, r: 12, item });
          }
        }
      }

      for (const nodeVec of [item.srcVec, item.dstVec]) {
        wVec.copy(nodeVec);
        anchorGroup.localToWorld(wVec);
        dirNorm.copy(wVec).sub(gCenter).normalize();
        if (dirNorm.dot(camNorm) < horizonDotMin) continue;
        const proj = wVec.clone().project(camera);
        if (proj.z < -1 || proj.z > 1) continue;
        const sx = (proj.x * 0.5 + 0.5) * vw;
        const sy = (-proj.y * 0.5 + 0.5) * vh;
        if (sx < 0 || sx > vw || sy < 0 || sy > vh) continue;
        state.hitTargets.push({ x: sx, y: sy, r: 12, item });
      }
    }
  }

  if (typeof document !== 'undefined') {
    document.getElementById('btn-cyber-attacks')?.addEventListener('click', (ev) => {
      if (ev.shiftKey && state.enabled) refresh(true);
      else setEnabled(!state.enabled);
    });
    if (document.body) {
      new MutationObserver(() => {
        updatePillUi();
      }).observe(document.body, { attributes: true, attributeFilter: ['data-ui-context'] });
    }
  }

  if (typeof window !== 'undefined') {
    window.__EARTH_2D_OVERLAY_HOOKS = window.__EARTH_2D_OVERLAY_HOOKS || [];
    window.__EARTH_2D_OVERLAY_HOOKS.push(renderCyber2DOverlay);

    window.__EARTH_HOVER_PICK_HOOKS = window.__EARTH_HOVER_PICK_HOOKS || [];
    window.__EARTH_HOVER_PICK_HOOKS.push((clientX, clientY) => {
      if (!state.enabled) return null;
      let best = null;
      let bestD = 999;
      for (const h of state.hitTargets) {
        const d = Math.hypot(clientX - h.x, clientY - h.y);
        if (d <= h.r && d < bestD) { bestD = d; best = h; }
      }
      if (!best) return null;
      const { arc, meta } = best.item;
      return {
        service: 'CYBER_ATTACK',
        callSign: meta.shortLabel,
        lat: arc.srcLat,
        lon: arc.srcLon,
        renderTooltipHtml: () => `
          <div class="tt-header">
            <span class="tt-call" style="color:${meta.color};">🛡️ ${escHtml(meta.label)}</span>
            <span class="tt-freq">${escHtml(arc.srcCountryCode || 'LIVE')} ➔ ${escHtml(arc.dstCountry || 'IXP')}</span>
          </div>
          <div class="tt-meta">
            <div><b style="color:#fda4af;">${escHtml(arc.srcIp)}:${escHtml(arc.srcPort || 443)}</b> (${escHtml(arc.srcCity || arc.srcCountry)})</div>
            <div>Target: <b style="color:#7dd3fc;">${escHtml(arc.dstName)}</b> &bull; ${escHtml(arc.sourceFeed || state.source)}</div>
          </div>`,
        onSelect: () => openCyberCard(arc)
      };
    });
  }

  const api = {
    rev: '14.05',
    getState: () => state,
    setEnabled,
    refresh,
    getLedgerSummary: () => ({
      enabled: state.enabled,
      count: state.arcs.length,
      live: state.live,
      source: state.source,
      fetchedMs: state.fetchedMs
    })
  };

  if (typeof window !== 'undefined') window.__CYBER_ATTACKS_ENGINE = api;
  console.log('[CYBER REV 14.05] Earth-surface pinned Cyber Attacks great-circle arc engine initialized.');
  return api;
}
