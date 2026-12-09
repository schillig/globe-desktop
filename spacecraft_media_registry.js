/**
 * @file spacecraft_media_registry.js
 * @module SpacecraftMediaRegistry
 * @description
 * Authoritative registry of real mission photography / technical imagery for every
 * spacecraft across Earth, Moon, Sun, Mercury, Venus, Mars, and deep space (`REV 14.01`).
 * Replaces all cartoon sprites/icons with real locally bundled mission photography
 * plus capture date/time metadata (`Captured: YYYY-MM-DD HH:MM UTC`).
 */

function escHtml(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export const SPACECRAFT_MEDIA_MAP = {
  // Earth Orbiters
  ISS: {
    id: "ISS",
    name: "International Space Station (ISS)",
    imgPath: "./assets/spacecraft/iss.jpg",
    credit: "NASA STS-132",
    capturedUtc: "2010-05-23 15:48 UTC",
    caption: "ISS orbital configuration photographed by STS-132 crew"
  },
  TIANGONG: {
    id: "TIANGONG",
    name: "Tiangong Space Station (CSS)",
    imgPath: "./assets/spacecraft/tiangong.jpg",
    credit: "CNSA / CMSA",
    capturedUtc: "2023-06-02 00:00 UTC",
    caption: "Tiangong multi-module station in low Earth orbit"
  },

  // BepiColombo / Mercury
  BEPICOLOMBO: {
    id: "BEPICOLOMBO",
    name: "BepiColombo Composite Stack (MPO + MOSIF + Mio + MTM)",
    imgPath: "./assets/spacecraft/bepicolombo/bepi_stack_real.jpg",
    credit: "ESA / JAXA",
    capturedUtc: "2017-07-10 00:00 UTC",
    caption: "BepiColombo flight stack integrated at ESA ESTEC"
  },
  BEPI_STACK: {
    id: "BEPI_STACK",
    name: "BepiColombo Composite Stack (MPO + MOSIF + Mio)",
    imgPath: "./assets/spacecraft/bepicolombo/bepi_stack_real.jpg",
    credit: "ESA / JAXA",
    capturedUtc: "2017-07-10 00:00 UTC",
    caption: "BepiColombo flight stack during ESTEC testing"
  },
  BEPI_MPO: {
    id: "BEPI_MPO",
    name: "Mercury Planetary Orbiter (MPO)",
    imgPath: "./assets/spacecraft/bepi_mpo.jpg",
    credit: "ESA",
    capturedUtc: "2016-01-27 00:00 UTC",
    caption: "ESA Mercury Planetary Orbiter RF testing at ESTEC"
  },
  BEPI_MIO: {
    id: "BEPI_MIO",
    name: "Mercury Magnetospheric Orbiter (Mio / MMO)",
    imgPath: "./assets/spacecraft/bepi_mio.jpg",
    credit: "JAXA",
    capturedUtc: "2015-10-04 00:00 UTC",
    caption: "JAXA Mio magnetospheric orbiter thermal testing"
  },

  // Moon Orbiters
  LRO: {
    id: "LRO",
    name: "Lunar Reconnaissance Orbiter (LRO)",
    imgPath: "./assets/spacecraft/lro.jpg",
    credit: "NASA",
    capturedUtc: "2009-05-08 00:00 UTC",
    caption: "LRO spacecraft processing at Kennedy Space Center"
  },
  CH2: {
    id: "CH2",
    name: "Chandrayaan-2 Orbiter & Lander",
    imgPath: "./assets/spacecraft/chandrayaan2.jpg",
    credit: "ISRO",
    capturedUtc: "2019-07-04 16:50 UTC",
    caption: "Chandrayaan-2 cleanroom integration at ISRO"
  },
  KPLO: {
    id: "KPLO",
    name: "Danuri (KPLO)",
    imgPath: "./assets/spacecraft/danuri_kplo.jpg",
    credit: "KARI / NASA",
    capturedUtc: "2022-06-29 13:51 UTC",
    caption: "KARI Korea Pathfinder Lunar Orbiter (Danuri)"
  },
  QUEQIAO2: {
    id: "QUEQIAO2",
    name: "Queqiao-2 Relay Satellite",
    imgPath: "./assets/spacecraft/queqiao2.jpg",
    credit: "CNSA",
    capturedUtc: "2024-03-20 00:31 UTC",
    caption: "Queqiao-2 relay orbiter with 4.2m parabolic dish"
  },
  CAPSTONE: {
    id: "CAPSTONE",
    name: "CAPSTONE (NRHO CubeSat)",
    imgPath: "./assets/spacecraft/capstone.jpg",
    credit: "NASA / Advanced Space",
    capturedUtc: "2022-02-15 00:00 UTC",
    caption: "CAPSTONE 12U cislunar CubeSat hardware"
  },
  ARTEMIS_P1: {
    id: "ARTEMIS_P1",
    name: "ARTEMIS-P1 (THEMIS-B)",
    imgPath: "./assets/spacecraft/artemis_themis.jpg",
    credit: "NASA / UCB",
    capturedUtc: "2006-08-12 00:00 UTC",
    caption: "THEMIS / ARTEMIS spacecraft stack on probe carrier"
  },
  ARTEMIS_P2: {
    id: "ARTEMIS_P2",
    name: "ARTEMIS-P2 (THEMIS-C)",
    imgPath: "./assets/spacecraft/artemis_themis.jpg",
    credit: "NASA / UCB",
    capturedUtc: "2006-08-12 00:00 UTC",
    caption: "THEMIS / ARTEMIS spacecraft stack on probe carrier"
  },
  TIANDU12: {
    id: "TIANDU12",
    name: "Tiandu-1 / Tiandu-2 Lunar Pathfinders",
    imgPath: "./assets/spacecraft/tiandu.jpg",
    credit: "CNSA / DSEL",
    capturedUtc: "2024-03-17 00:00 UTC",
    caption: "Long March 8 payload fairing carrying Queqiao-2 & Tiandu-1/2"
  },

  // Sun / L1 / L2
  PSP: {
    id: "PSP",
    name: "Parker Solar Probe",
    imgPath: "./assets/spacecraft/parker_solar_probe.jpg",
    credit: "NASA / JHUAPL",
    capturedUtc: "2017-04-05 09:33 UTC",
    caption: "Parker Solar Probe cleanroom thermal-protection assembly"
  },
  SOLO: {
    id: "SOLO",
    name: "Solar Orbiter (SolO)",
    imgPath: "./assets/spacecraft/solar_orbiter.jpg",
    credit: "ESA / NASA",
    capturedUtc: "2020-01-31 00:00 UTC",
    caption: "Solar Orbiter lift and mate in Astrotech cleanroom"
  },
  STEREO_A: {
    id: "STEREO_A",
    name: "STEREO-Ahead Observatory",
    imgPath: "./assets/spacecraft/stereo_a.jpg",
    credit: "NASA / JHUAPL",
    capturedUtc: "2006-03-01 00:00 UTC",
    caption: "STEREO solar observatories during cleanroom integration"
  },
  JWST: {
    id: "JWST",
    name: "James Webb Space Telescope (JWST)",
    imgPath: "./assets/spacecraft/jwst.jpg",
    credit: "NASA / ESA / CSA",
    capturedUtc: "2013-11-07 14:29 UTC",
    caption: "JWST gold-coated beryllium mirror segment assembly"
  },
  ROMAN: {
    id: "ROMAN",
    name: "Nancy Grace Roman Space Telescope",
    imgPath: "./assets/spacecraft/roman.jpg",
    credit: "NASA / GSFC",
    capturedUtc: "2026-08-07 00:00 UTC",
    caption: "Nancy Grace Roman Space Telescope integrated stack"
  },
  EUCLID: {
    id: "EUCLID",
    name: "Euclid Dark-Universe Telescope",
    imgPath: "./assets/spacecraft/euclid.jpg",
    credit: "ESA",
    capturedUtc: "2023-04-12 00:00 UTC",
    caption: "ESA Euclid spacecraft in Thales cleanroom (PIA25783)"
  },
  SOHO: {
    id: "SOHO",
    name: "SOHO (Sun–Earth L1)",
    imgPath: "./assets/spacecraft/soho.jpg",
    credit: "ESA / NASA",
    capturedUtc: "1995-11-15 00:00 UTC",
    caption: "SOHO spacecraft ready for Atlas IIAS encapsulation"
  },

  // Venus
  AKATSUKI: {
    id: "AKATSUKI",
    name: "Akatsuki (PLANET-C)",
    imgPath: "./assets/spacecraft/akatsuki.jpg",
    credit: "JAXA",
    capturedUtc: "2007-02-25 00:00 UTC",
    caption: "JAXA Akatsuki Venus Climate Orbiter configuration"
  },
  ISRO_VOM: {
    id: "ISRO_VOM",
    name: "ISRO VOM / Shukrayaan",
    imgPath: "./assets/spacecraft/shukrayaan.jpg",
    credit: "ISRO",
    capturedUtc: "2024-10-01 00:00 UTC",
    caption: "ISRO Venus Orbiter Mission (VOM) SAR configuration"
  },
  ENVISION: {
    id: "ENVISION",
    name: "ESA EnVision Venus Orbiter",
    imgPath: "./assets/spacecraft/envision.jpg",
    credit: "ESA",
    capturedUtc: "2024-01-01 00:00 UTC",
    caption: "ESA EnVision Venus polar radar orbiter"
  },

  // Mars Orbiters & Rovers
  MRO: {
    id: "MRO",
    name: "Mars Reconnaissance Orbiter (MRO)",
    imgPath: "./assets/spacecraft/mro.jpg",
    credit: "NASA / JPL",
    capturedUtc: "2004-08-09 19:58 UTC",
    caption: "MRO high-gain dish & bus in cleanroom (PIA06756)"
  },
  MAVEN: {
    id: "MAVEN",
    name: "MAVEN Mars Orbiter",
    imgPath: "./assets/spacecraft/maven.jpg",
    credit: "NASA",
    capturedUtc: "2013-10-21 00:00 UTC",
    caption: "MAVEN spacecraft spin test prior to Atlas V launch"
  },
  MEX: {
    id: "MEX",
    name: "Mars Express (ESA)",
    imgPath: "./assets/spacecraft/mars_express.jpg",
    credit: "ESA",
    capturedUtc: "2003-06-02 17:45 UTC",
    caption: "ESA Mars Express orbiter"
  },
  TGO: {
    id: "TGO",
    name: "ExoMars Trace Gas Orbiter (TGO)",
    imgPath: "./assets/spacecraft/exomars_tgo.jpg",
    credit: "ESA / Roscosmos",
    capturedUtc: "2015-12-31 07:43 UTC",
    caption: "ExoMars Trace Gas Orbiter integration"
  },
  HOPE: {
    id: "HOPE",
    name: "Hope / Al-Amal Mars Probe",
    imgPath: "./assets/spacecraft/hope_mars.jpg",
    credit: "MBRSC / UAE",
    capturedUtc: "2021-10-26 02:26 UTC",
    caption: "Emirates Mars Mission Hope (Al-Amal) orbiter"
  },
  MARS_ODYSSEY: {
    id: "MARS_ODYSSEY",
    name: "2001 Mars Odyssey",
    imgPath: "./assets/spacecraft/mars_odyssey.jpg",
    credit: "NASA / JPL-Caltech",
    capturedUtc: "2001-04-07 15:02 UTC",
    caption: "2001 Mars Odyssey orbiter in assembly & test"
  },
  PERSEVERANCE: {
    id: "PERSEVERANCE",
    name: "Mars 2020 Perseverance Rover",
    imgPath: "./assets/spacecraft/perseverance.jpg",
    credit: "NASA / JPL",
    capturedUtc: "2019-12-17 00:00 UTC",
    caption: "Perseverance rover first test drive in JPL cleanroom (PIA23499)"
  },
  CURIOSITY: {
    id: "CURIOSITY",
    name: "MSL Curiosity Rover",
    imgPath: "./assets/spacecraft/curiosity.jpg",
    credit: "NASA / JPL",
    capturedUtc: "2013-02-03 00:00 UTC",
    caption: "Curiosity rover self-portrait at John Klein site, Gale Crater"
  },

  // Interstellar / Deep Space
  voyager_1: {
    id: "voyager_1",
    name: "Voyager 1",
    imgPath: "./assets/spacecraft/voyager.jpg",
    credit: "NASA / JPL",
    capturedUtc: "1977-01-12 00:00 UTC",
    caption: "Voyager spacecraft Proof Test Model in JPL High Bay (PIA21476)"
  },
  voyager_2: {
    id: "voyager_2",
    name: "Voyager 2",
    imgPath: "./assets/spacecraft/voyager.jpg",
    credit: "NASA / JPL",
    capturedUtc: "1977-01-12 00:00 UTC",
    caption: "Voyager spacecraft Proof Test Model in JPL High Bay (PIA21476)"
  },
  pioneer_10: {
    id: "pioneer_10",
    name: "Pioneer 10",
    imgPath: "./assets/spacecraft/pioneer.jpg",
    credit: "NASA Ames",
    capturedUtc: "1972-01-15 00:00 UTC",
    caption: "Pioneer 10 final assembly at TRW Systems Group"
  },
  pioneer_11: {
    id: "pioneer_11",
    name: "Pioneer 11",
    imgPath: "./assets/spacecraft/pioneer.jpg",
    credit: "NASA Ames",
    capturedUtc: "1972-01-15 00:00 UTC",
    caption: "Pioneer 10/11 class spacecraft final assembly at TRW"
  },
  new_horizons: {
    id: "new_horizons",
    name: "New Horizons",
    imgPath: "./assets/spacecraft/new_horizons.jpg",
    credit: "NASA / JHUAPL",
    capturedUtc: "2005-11-04 00:00 UTC",
    caption: "New Horizons spacecraft pre-launch integration"
  }
};

const ALIAS_MAP = {
  iss: "ISS",
  tiangong: "TIANGONG",
  css: "TIANGONG",
  bepicolombo: "BEPICOLOMBO",
  bepi_stack: "BEPI_STACK",
  bepi_mpo: "BEPI_MPO",
  bepi_mio: "BEPI_MIO",
  lro: "LRO",
  ch2: "CH2",
  chandrayaan2: "CH2",
  kplo: "KPLO",
  danuri: "KPLO",
  queqiao2: "QUEQIAO2",
  capstone: "CAPSTONE",
  artemis_p1: "ARTEMIS_P1",
  artemis_p2: "ARTEMIS_P2",
  tiandu12: "TIANDU12",
  tiandu: "TIANDU12",
  psp: "PSP",
  parker: "PSP",
  parker_solar_probe: "PSP",
  solo: "SOLO",
  solar_orbiter: "SOLO",
  stereo_a: "STEREO_A",
  jwst: "JWST",
  roman: "ROMAN",
  euclid: "EUCLID",
  soho: "SOHO",
  akatsuki: "AKATSUKI",
  isro_vom: "ISRO_VOM",
  shukrayaan: "ISRO_VOM",
  envision: "ENVISION",
  mro: "MRO",
  maven: "MAVEN",
  mex: "MEX",
  mars_express: "MEX",
  tgo: "TGO",
  exomars_tgo: "TGO",
  hope: "HOPE",
  mars_odyssey: "MARS_ODYSSEY",
  odyssey: "MARS_ODYSSEY",
  perseverance: "PERSEVERANCE",
  curiosity: "CURIOSITY",
  voyager1: "voyager_1",
  voyager_1: "voyager_1",
  voyager2: "voyager_2",
  voyager_2: "voyager_2",
  pioneer10: "pioneer_10",
  pioneer_10: "pioneer_10",
  pioneer11: "pioneer_11",
  pioneer_11: "pioneer_11",
  newhorizons: "new_horizons",
  new_horizons: "new_horizons"
};

export function getSpacecraftMedia(id) {
  const raw = String(id || "").trim();
  if (!raw) return null;
  if (SPACECRAFT_MEDIA_MAP[raw]) return SPACECRAFT_MEDIA_MAP[raw];
  const low = raw.toLowerCase();
  const mappedKey = ALIAS_MAP[low];
  if (mappedKey && SPACECRAFT_MEDIA_MAP[mappedKey]) return SPACECRAFT_MEDIA_MAP[mappedKey];
  return null;
}

const _thumbImgCache = new Map();

function ensureThumbImage(media) {
  if (!media || !media.imgPath || typeof Image === "undefined") return null;
  let rec = _thumbImgCache.get(media.imgPath);
  if (!rec) {
    const img = new Image();
    rec = { img, loaded: false, errored: false };
    img.onload = () => {
      rec.loaded = Boolean(img.naturalWidth > 0 && img.naturalHeight > 0);
    };
    img.onerror = () => {
      rec.errored = true;
    };
    img.src = media.imgPath;
    _thumbImgCache.set(media.imgPath, rec);
  }
  return rec;
}

/**
 * Draws a crisp circular clipped real mission photograph thumbnail on a 2D HUD canvas
 * with an outer orbital telemetry ring and precision crosshair tick marks.
 */
export function drawRealSpacecraft2DThumb(ctx, id, sx, sy, radiusPx = 13, accentHex = "#38bdf8", isHighlight = false) {
  if (!ctx || !Number.isFinite(sx) || !Number.isFinite(sy)) return;
  const media = getSpacecraftMedia(id);
  const rec = media ? ensureThumbImage(media) : null;
  const r = Math.max(8, Number(radiusPx) || 13);

  ctx.save();
  ctx.translate(sx, sy);

  // Outer selection / active glow halo
  const haloR = r + (isHighlight ? 5.5 : 3.2);
  const haloGrad = ctx.createRadialGradient(0, 0, r * 0.65, 0, 0, haloR);
  haloGrad.addColorStop(0.0, isHighlight ? "rgba(255,255,255,0.45)" : "rgba(56,189,248,0.24)");
  haloGrad.addColorStop(1.0, "rgba(5,8,17,0.0)");
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(0, 0, haloR, 0, Math.PI * 2);
  ctx.fill();

  // Clip circle and draw real mission photo cover-fit
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = "#050a18";
  ctx.fillRect(-r, -r, r * 2, r * 2);

  if (rec && rec.loaded && !rec.errored) {
    const iw = rec.img.naturalWidth;
    const ih = rec.img.naturalHeight;
    const scale = Math.max((r * 2) / iw, (r * 2) / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(rec.img, -dw * 0.5, -dh * 0.5, dw, dh);
  } else {
    // Minimal precision reticle while local JPEG decodes
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, 0); ctx.lineTo(r * 0.55, 0);
    ctx.moveTo(0, -r * 0.55); ctx.lineTo(0, r * 0.55);
    ctx.stroke();
  }
  ctx.restore();

  // Crisp ring border
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = isHighlight ? "#ffffff" : accentHex;
  ctx.lineWidth = isHighlight ? 2.1 : 1.5;
  ctx.stroke();

  // Four subtle precision corner ticks outside the lens ring
  const tickIn = r + 1.5;
  const tickOut = r + 4.2;
  ctx.beginPath();
  ctx.moveTo(-tickOut, 0); ctx.lineTo(-tickIn, 0);
  ctx.moveTo(tickIn, 0);  ctx.lineTo(tickOut, 0);
  ctx.moveTo(0, -tickOut); ctx.lineTo(0, -tickIn);
  ctx.moveTo(0, tickIn);   ctx.lineTo(0, tickOut);
  ctx.strokeStyle = isHighlight ? "#fde047" : accentHex;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.restore();
}

export function buildSpacecraftPhotoCardHtml(id) {
  const media = getSpacecraftMedia(id);
  if (!media) return "";
  return `
    <div class="sc-photo-card" style="margin:4px 0 6px 0; border-radius:7px; overflow:hidden; border:1px solid rgba(56,189,248,0.34); background:rgba(2,6,23,0.92);">
      <img src="${escHtml(media.imgPath)}" alt="${escHtml(media.name)}" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='./assets/spacecraft/voyager.jpg';}" style="width:100%; max-height:116px; object-fit:cover; display:block; background:#020617;" />
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:3px 7px; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; font-size:9px; color:#cbd5e1; background:rgba(8,14,28,0.95); border-top:1px solid rgba(148,163,184,0.2);">
        <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">📷 ${escHtml(media.credit)}</span>
        <span style="color:#fde68a; white-space:nowrap;">Captured: ${escHtml(media.capturedUtc)}</span>
      </div>
    </div>`;
}

if (typeof window !== "undefined") {
  window.__SPACECRAFT_MEDIA = {
    SPACECRAFT_MEDIA_MAP,
    getSpacecraftMedia,
    drawRealSpacecraft2DThumb,
    buildSpacecraftPhotoCardHtml
  };
}
