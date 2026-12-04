/**
 * @file uls_bulk_indexer.js
 * @module UlsBulkIndexer
 * @description
 * Official FCC Universal Licensing System (ULS) Bulk Archive Downloader, 5-Pass Streaming
 * Pipe-Delimited Parser (`HD`, `LO`, `EN`, `FR`, `EM`) & 1°×1° Local Spatial Indexer.
 *
 * Responsibilities:
 * 1. Downloads and stream-parses multi-hundred-MB FCC ULS ZIP archives (`l_LMpriv`, `l_LMcomm`,
 *    `l_micro`, `l_coast`) into `./cache/fcc_uls_index/` 1°×1° lat/lon shards.
 * 2. Decodes ITU emission designators (`EMISSION_LOOKUP`: Analog FM, P25 Phase I/II, DMR, NXDN)
 *    and serves instant bounding-box queries (`queryLocalUlsSpatialIndexBbox`) to `main.js`.
 */
const fs = require("fs");
const path = require("path");
const https = require("https");
const readline = require("readline");
const { spawn } = require("child_process");

const CACHE_ROOT = path.join(__dirname, "cache");
const BULK_WORK_DIR = path.join(CACHE_ROOT, "fcc_uls_bulk_tmp");
const SPATIAL_INDEX_DIR = path.join(CACHE_ROOT, "fcc_uls_index");
const META_FILE = path.join(SPATIAL_INDEX_DIR, "_index_meta.json");

const ULS_ARCHIVES = [
  { id: "l_LMpriv", label: "Land Mobile Private (PW Public Safety & IG Business)", url: "https://data.fcc.gov/download/pub/uls/complete/l_LMpriv.zip" },
  { id: "l_LMcomm", label: "Land Mobile Commercial (YG/YI Trunked & Business)", url: "https://data.fcc.gov/download/pub/uls/complete/l_LMcomm.zip" },
  { id: "l_micro",  label: "Microwave & Broadcast Aux (CF/MG/AS/RP)", url: "https://data.fcc.gov/download/pub/uls/complete/l_micro.zip" },
  { id: "l_coast",  label: "Marine Coast & Aviation Ground (MC/MK/AF)", url: "https://data.fcc.gov/download/pub/uls/complete/l_coast.zip" }
];

const EMISSION_LOOKUP = {
  "11K2F3E": { mod: "FMN (Analog FM Narrow)", detail: "12.5 kHz Narrowband Analog FM Voice" },
  "16K0F3E": { mod: "FM (16kHz Wide FM)", detail: "16.0 kHz VHF/UHF FM Voice" },
  "20K0F3E": { mod: "FM (Analog FM Wide)", detail: "20.0 kHz Wideband Analog FM Voice" },
  "6K00A3E": { mod: "AM (Double-Sideband Voice)", detail: "6.0 kHz AM Aviation / Land Mobile Voice" },
  "8K10F1E": { mod: "P25 Phase I (C4FM)", detail: "APCO P25 Phase I C4FM Digital Voice" },
  "8K10F1D": { mod: "P25 Phase I Data (C4FM)", detail: "APCO P25 Phase I Control / Data Channel" },
  "9K70F1E": { mod: "P25 LSM (WCQPSK)", detail: "APCO P25 Linear Simulcast Modulation" },
  "9K80D7W": { mod: "P25 Phase II (TDMA)", detail: "APCO P25 Phase II 2-Slot TDMA Digital Voice" },
  "7K60FXE": { mod: "DMR (2-Slot TDMA Voice)", detail: "DMR / MOTOTRBO 2-Slot TDMA 4FSK Voice" },
  "7K60FXD": { mod: "DMR (2-Slot TDMA Data)", detail: "DMR / MOTOTRBO 2-Slot TDMA Control/Data" },
  "8K30F1E": { mod: "NXDN12 (4FSK Digital)", detail: "NXDN / NEXEDGE 12.5 kHz Digital Voice" },
  "4K00F1E": { mod: "NXDN6.25 (Very Narrow 4FSK)", detail: "NXDN 6.25 kHz Digital Voice" }
};

function ensureIndexDirs() {
  for (const d of [CACHE_ROOT, BULK_WORK_DIR, SPATIAL_INDEX_DIR]) {
    if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
  }
}

function classifyServiceCategory(srvCode, licensee) {
  const s = String(srvCode || "").toUpperCase();
  const lic = String(licensee || "").toUpperCase();
  if (s === "CF" || s === "MG" || s === "MW" || s === "NN" || s === "MM" || s === "TI" || s === "TP" || s === "TS") {
    return "MICROWAVE";
  }
  if (s === "AF" || s === "AA" || s === "AR") return "AIRBAND";
  if (s === "PW" || s === "YE" || s === "YF" || s === "YW" || s === "PF" || s === "PP" || s === "GP" || s === "qm" || s === "SG" || s === "SY") {
    return "PUBLIC-SAFETY";
  }
  if (lic.includes("POLICE") || lic.includes("FIRE") || lic.includes("SHERIFF") || lic.includes("EMERGENCY") || lic.includes("COUNTY OF") || lic.includes("CITY OF") || lic.includes("STATE OF")) {
    return "PUBLIC-SAFETY";
  }
  return "BUSINESS-IG";
}

function decodeEmission(emCode) {
  const clean = String(emCode || "").trim().toUpperCase();
  if (EMISSION_LOOKUP[clean]) return { code: clean, ...EMISSION_LOOKUP[clean] };
  if (clean.endsWith("F3E")) return { code: clean, mod: "FMN (Analog FM)", detail: "Analog FM Voice (" + clean + ")" };
  if (clean.endsWith("F1E") || clean.endsWith("FXE")) return { code: clean, mod: "Digital Voice (P25/DMR/NXDN)", detail: "Digital Land Mobile Voice (" + clean + ")" };
  if (clean.endsWith("D7W") || clean.endsWith("G7W")) return { code: clean, mod: "Digital Wideband / QAM / TDMA", detail: "Digital Modulation (" + clean + ")" };
  return { code: clean || "11K2F3E", mod: "FMN (Part 90 LMR)", detail: "FCC ULS Licensed Channel" };
}

function downloadFileWithProgress(url, destPath, label) {
  return new Promise((resolve, reject) => {
    const agent = new https.Agent({ keepAlive: true, rejectUnauthorized: false });
    const req = https.get(url, { agent, headers: { "User-Agent": "TerraSphereDesktopGIS/5.5" } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const nextUrl = new URL(res.headers.location, url).toString();
        res.resume();
        return downloadFileWithProgress(nextUrl, destPath, label).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error("HTTP " + res.statusCode + " from " + url));
      }
      const totalBytes = parseInt(res.headers["content-length"] || "0", 10);
      let receivedBytes = 0;
      let lastLogMs = 0;
      const fileStream = fs.createWriteStream(destPath);
      res.on("data", (chunk) => {
        receivedBytes += chunk.length;
        const now = Date.now();
        if (now - lastLogMs > 1200) {
          lastLogMs = now;
          const mb = (receivedBytes / 1048576).toFixed(1);
          const totMb = totalBytes > 0 ? (totalBytes / 1048576).toFixed(1) : "?";
          const pct = totalBytes > 0 ? ((receivedBytes / totalBytes) * 100).toFixed(1) + "%" : "";
          process.stdout.write("\r   ⬇️  Downloading " + label + ": " + mb + " / " + totMb + " MB (" + pct + ")   ");
        }
      });
      res.pipe(fileStream);
      fileStream.on("finish", () => {
        process.stdout.write("\n");
        fileStream.close(() => resolve(destPath));
      });
      fileStream.on("error", reject);
    });
    req.on("error", reject);
  });
}

function extractDatFilesFromZip(zipPath, outDir) {
  return new Promise((resolve, reject) => {
    const proc = spawn("unzip", ["-o", "-q", zipPath, "HD.dat", "EN.dat", "LO.dat", "FR.dat", "EM.dat", "-d", outDir]);
    proc.on("close", (code) => {
      // unzip returns 0 (all found) or 11 (some optional files like EM.dat not in coast zip)
      if (code === 0 || code === 11 || code === 1) resolve(true);
      else reject(new Error("unzip exited with code " + code));
    });
    proc.on("error", reject);
  });
}

function dmsToDecimal(degStr, minStr, secStr, dirStr) {
  const d = parseInt(degStr, 10);
  if (isNaN(d) || d === 0) return null;
  const m = parseInt(minStr || "0", 10) || 0;
  const s = parseFloat(secStr || "0") || 0.0;
  let val = Math.abs(d) + m / 60.0 + s / 3600.0;
  const dir = String(dirStr || "").trim().toUpperCase();
  if (dir === "S" || dir === "W" || d < 0) val = -val;
  return val;
}

async function parseExtractedUlsTablesIntoBuckets(workDir, tileBuckets) {
  const hdPath = path.join(workDir, "HD.dat");
  const loPath = path.join(workDir, "LO.dat");
  const enPath = path.join(workDir, "EN.dat");
  const frPath = path.join(workDir, "FR.dat");
  const emPath = path.join(workDir, "EM.dat");

  if (!fs.existsSync(hdPath) || !fs.existsSync(loPath)) {
    console.warn("   ⚠️ Missing HD.dat or LO.dat in " + workDir);
    return 0;
  }

  // PASS 1: Read HD.dat -> retain only Active ("A") licenses
  console.log("   [1/5] Scanning HD.dat for active licenses...");
  const activeHd = new Map();
  {
    const rl = readline.createInterface({ input: fs.createReadStream(hdPath, { encoding: "latin1" }), crlfDelay: Infinity });
    for await (const line of rl) {
      if (!line.startsWith("HD|")) continue;
      const p = line.split("|");
      if (p[5] !== "A") continue; // p[5] = license_status ("A" = Active)
      const sysId = p[1];
      if (!sysId) continue;
      activeHd.set(sysId, { callSign: (p[4] || "").trim(), srv: (p[6] || "IG").trim() });
    }
  }
  console.log("         Found " + activeHd.size.toLocaleString() + " active licenses.");

  // PASS 2: Read LO.dat -> extract fixed towers (FB/FB2) & center-point + radius (MO/FB2I) locations
  console.log("   [2/5] Scanning LO.dat for transmitter & MO/FB2I coordinates...");
  const activeLocsBySysId = new Map();
  let totalLocCount = 0;
  {
    const rl = readline.createInterface({ input: fs.createReadStream(loPath, { encoding: "latin1" }), crlfDelay: Infinity });
    for await (const line of rl) {
      if (!line.startsWith("LO|")) continue;
      const p = line.split("|");
      const sysId = p[1];
      const hd = activeHd.get(sysId);
      if (!hd) continue;
      if (p[9] && p[9] !== "A") continue; // p[9] = site_status

      // Official PUBACC_LO DMS columns: 19..22 (Lat), 23..26 (Lon)
      let lat = dmsToDecimal(p[19], p[20], p[21], p[22]);
      let lon = dmsToDecimal(p[23], p[24], p[25], p[26] || "W");
      if (lat === null || lon === null) continue;
      if (lon > 0 && lon > 60 && (p[14] !== "GU" && p[14] !== "MP")) lon = -lon;
      if (lat < 17.0 || lat > 72.0 || lon < -179.0 || lon > -64.0) continue;

      const locNum = parseInt(p[8] || "1", 10) || 1;
      const locType = (p[6] || "F").trim();
      const radiusKm = parseFloat(p[15] || "0") || 0;
      const heightM = parseFloat(p[37] || p[36] || "35") || 35;

      const locObj = {
        sysId,
        locNum,
        callSign: hd.callSign || (p[4] || "").trim(),
        srv: hd.srv,
        locType,
        stationClass: radiusKm > 0 || locType === "M" ? "MO" : locType === "T" ? "FB2I" : "FB2",
        radiusKm,
        addr: (p[11] || "").trim(),
        city: (p[12] || "").trim(),
        county: (p[13] || "").trim(),
        state: (p[14] || "").trim(),
        heightM: Math.round(heightM),
        lat: Number(lat.toFixed(5)),
        lon: Number(lon.toFixed(5)),
        licensee: "",
        freqs: new Set(),
        emCode: ""
      };

      let arr = activeLocsBySysId.get(sysId);
      if (!arr) {
        arr = [];
        activeLocsBySysId.set(sysId, arr);
      }
      if (arr.length < 12) {
        arr.push(locObj);
        totalLocCount++;
      }
    }
  }
  activeHd.clear();
  console.log("         Matched " + totalLocCount.toLocaleString() + " active geocoded locations.");

  // PASS 3: Read EN.dat -> attach Licensee / Entity Name
  if (fs.existsSync(enPath)) {
    console.log("   [3/5] Scanning EN.dat for licensee names...");
    const rl = readline.createInterface({ input: fs.createReadStream(enPath, { encoding: "latin1" }), crlfDelay: Infinity });
    for await (const line of rl) {
      if (!line.startsWith("EN|")) continue;
      const p = line.split("|");
      const sysId = p[1];
      const locs = activeLocsBySysId.get(sysId);
      if (!locs) continue;
      const entityName = (p[7] || [p[8], p[10]].filter(Boolean).join(" ") || "").trim();
      if (entityName) {
        for (let i = 0; i < locs.length; i++) {
          if (!locs[i].licensee) locs[i].licensee = entityName;
        }
      }
    }
  }

  // PASS 4: Read FR.dat -> attach exact assigned frequencies (MHz) & station class (FB2/MO/FB2I)
  if (fs.existsSync(frPath)) {
    console.log("   [4/5] Scanning FR.dat for exact assigned frequencies...");
    const rl = readline.createInterface({ input: fs.createReadStream(frPath, { encoding: "latin1" }), crlfDelay: Infinity });
    for await (const line of rl) {
      if (!line.startsWith("FR|")) continue;
      const p = line.split("|");
      const sysId = p[1];
      const locs = activeLocsBySysId.get(sysId);
      if (!locs) continue;
      const fMhz = parseFloat(p[10]);
      if (isNaN(fMhz) || fMhz <= 0) continue;
      const locNum = parseInt(p[6] || "1", 10) || 1;
      const stClass = (p[8] || "").trim();
      const fFormatted = fMhz < 1000 ? fMhz.toFixed(4) + " MHz" : fMhz.toFixed(2) + " MHz";

      for (let i = 0; i < locs.length; i++) {
        if (locs[i].locNum === locNum || locs.length === 1) {
          if (locs[i].freqs.size < 8) locs[i].freqs.add(fFormatted);
          if (stClass && (stClass.startsWith("MO") || stClass.startsWith("FB"))) {
            locs[i].stationClass = stClass;
          }
        }
      }
    }
  }

  // PASS 5: Read EM.dat -> attach emission designator (11K2F3E, 8K10F1E, 7K60FXE, etc.)
  if (fs.existsSync(emPath)) {
    console.log("   [5/5] Scanning EM.dat for emission designators...");
    const rl = readline.createInterface({ input: fs.createReadStream(emPath, { encoding: "latin1" }), crlfDelay: Infinity });
    for await (const line of rl) {
      if (!line.startsWith("EM|")) continue;
      const p = line.split("|");
      const sysId = p[1];
      const locs = activeLocsBySysId.get(sysId);
      if (!locs) continue;
      let emCode = (p[9] || p[8] || "").trim();
      if (!/^\d{1,3}[HKMG]\d[A-Z]\d[A-Z]$/i.test(emCode)) {
        for (let k = 6; k <= 11; k++) {
          if (p[k] && /^\d{1,3}[HKMG]\d[A-Z]\d[A-Z]$/i.test(p[k].trim())) {
            emCode = p[k].trim().toUpperCase();
            break;
          }
        }
      }
      if (emCode) {
        for (let i = 0; i < locs.length; i++) {
          if (!locs[i].emCode) locs[i].emCode = emCode;
        }
      }
    }
  }

  // Partition into 1x1-degree spatial tile buckets
  let indexedCount = 0;
  for (const locs of activeLocsBySysId.values()) {
    for (const loc of locs) {
      const latB = Math.floor(loc.lat);
      const lonB = Math.floor(loc.lon);
      const bucketKey = latB + "_" + lonB;
      let bucket = tileBuckets.get(bucketKey);
      if (!bucket) {
        bucket = [];
        tileBuckets.set(bucketKey, bucket);
      }
      const freqArr = Array.from(loc.freqs);
      bucket.push([
        loc.sysId,
        loc.callSign,
        loc.srv,
        loc.stationClass,
        loc.radiusKm,
        loc.lat,
        loc.lon,
        loc.licensee || "FCC ULS Licensee",
        loc.addr,
        loc.city,
        loc.state,
        loc.heightM,
        freqArr,
        loc.emCode || "11K2F3E"
      ]);
      indexedCount++;
    }
  }
  activeLocsBySysId.clear();
  return indexedCount;
}

function flushSpatialTileBucketsToDisk(tileBuckets) {
  ensureIndexDirs();
  let filesWritten = 0;
  for (const [bucketKey, rows] of tileBuckets.entries()) {
    const tileFile = path.join(SPATIAL_INDEX_DIR, "tile_" + bucketKey + ".json");
    let existing = [];
    if (fs.existsSync(tileFile)) {
      try { existing = JSON.parse(fs.readFileSync(tileFile, "utf8")); } catch (_e) {}
    }
    const mergedMap = new Map();
    for (const r of existing) mergedMap.set(r[1] + "_" + r[5] + "_" + r[6], r);
    for (const r of rows) mergedMap.set(r[1] + "_" + r[5] + "_" + r[6], r);
    fs.writeFileSync(tileFile, JSON.stringify(Array.from(mergedMap.values())), "utf8");
    filesWritten++;
  }
  tileBuckets.clear();
  return filesWritten;
}

async function buildCompleteLocalUlsSpatialIndex(selectedIds = null) {
  ensureIndexDirs();
  const archives = selectedIds
    ? ULS_ARCHIVES.filter((a) => selectedIds.includes(a.id))
    : ULS_ARCHIVES;

  let grandTotal = 0;
  for (const arch of archives) {
    console.log("\n====================================================================");
    console.log("📡 Processing FCC ULS Archive: " + arch.label + " (" + arch.id + ".zip)");
    console.log("====================================================================");
    const zipPath = path.join(BULK_WORK_DIR, arch.id + ".zip");
    await downloadFileWithProgress(arch.url, zipPath, arch.id + ".zip");
    console.log("   📦 Extracting HD.dat, LO.dat, EN.dat, FR.dat, EM.dat...");
    await extractDatFilesFromZip(zipPath, BULK_WORK_DIR);

    const tileBuckets = new Map();
    const count = await parseExtractedUlsTablesIntoBuckets(BULK_WORK_DIR, tileBuckets);
    const tilesUpdated = flushSpatialTileBucketsToDisk(tileBuckets);
    grandTotal += count;
    console.log("   ✅ Indexed " + count.toLocaleString() + " active stations across " + tilesUpdated + " spatial 1x1-deg tiles.");

    // Clean up temporary .dat and .zip files to save disk space
    for (const f of ["HD.dat", "EN.dat", "LO.dat", "FR.dat", "EM.dat", arch.id + ".zip"]) {
      const fp = path.join(BULK_WORK_DIR, f);
      if (fs.existsSync(fp)) {
        try { fs.unlinkSync(fp); } catch (_e) {}
      }
    }
  }

  fs.writeFileSync(META_FILE, JSON.stringify({ updatedAt: new Date().toISOString(), totalIndexedLocations: grandTotal }, null, 2), "utf8");
  return grandTotal;
}

function hasLocalUlsSpatialIndex() {
  return fs.existsSync(META_FILE);
}

function queryLocalUlsSpatialIndexBbox(bbox, maxLimit = 25000) {
  if (!fs.existsSync(SPATIAL_INDEX_DIR)) return { stations: [], capped: false, totalFound: 0 };

  const minLatB = Math.floor(bbox.south);
  const maxLatB = Math.floor(bbox.north);
  const minLonB = Math.floor(bbox.west);
  const maxLonB = Math.floor(bbox.east);

  const matched = [];
  for (let latB = minLatB; latB <= maxLatB; latB++) {
    for (let lonB = minLonB; lonB <= maxLonB; lonB++) {
      const tileFile = path.join(SPATIAL_INDEX_DIR, "tile_" + latB + "_" + lonB + ".json");
      if (!fs.existsSync(tileFile)) continue;
      try {
        const rows = JSON.parse(fs.readFileSync(tileFile, "utf8"));
        for (let i = 0; i < rows.length; i++) {
          const r = rows[i];
          const lat = r[5];
          const lon = r[6];
          if (lat < bbox.south || lat > bbox.north || lon < bbox.west || lon > bbox.east) continue;
          matched.push(r);
        }
      } catch (_e) {}
    }
  }

  const totalFound = matched.length;
  const capped = totalFound > maxLimit;
  const cLat = (bbox.south + bbox.north) * 0.5;
  const cLon = (bbox.west + bbox.east) * 0.5;

  if (capped) {
    matched.sort((a, b) => Math.hypot(a[5] - cLat, a[6] - cLon) - Math.hypot(b[5] - cLat, b[6] - cLon));
  }

  const slice = matched.slice(0, maxLimit);
  const stations = slice.map((r) => {
    const [sysId, callSign, srv, stClass, radiusKm, lat, lon, licensee, addr, city, state, heightM, freqArr, emCode] = r;
    const ulsCat = classifyServiceCategory(srv, licensee);
    const emInfo = decodeEmission(emCode);
    const hasFreqs = Array.isArray(freqArr) && freqArr.length > 0;
    const freqList = hasFreqs ? freqArr : ["154.1300 MHz (" + srv + ")"];
    return {
      service: ulsCat === "AIRBAND" ? "AIRBAND" : "ULS",
      licKey: String(sysId),
      ulsCategory: ulsCat,
      loStationClass: stClass || "FB2",
      opRadiusKm: radiusKm || 0,
      ulsServiceLabel: "Official FCC ULS Bulk (" + srv + " • " + (stClass || "FB2") + (radiusKm ? " " + radiusKm + "km" : "") + ")",
      radioServiceCode: srv,
      callSign,
      licensee,
      address: addr,
      city,
      county: "",
      state,
      status: "Active Official ULS",
      frequencies: freqList,
      freqInfo: freqList.slice(0, 3).join(" / "),
      bandName: "FCC ULS " + srv + " (" + (stClass || "FB2") + ")",
      emissionDesignator: emInfo.code,
      modulation: emInfo.mod,
      modulationDetail: emInfo.detail,
      squelchTone: radiusKm > 0 ? stClass + " " + radiusKm + "km" : "FCC ULS",
      heightMeters: heightM || 35,
      lat,
      lon
    };
  });

  return { stations, capped, totalFound };
}

module.exports = {
  buildCompleteLocalUlsSpatialIndex,
  hasLocalUlsSpatialIndex,
  queryLocalUlsSpatialIndexBbox
};
// ============================================================================
// [END: ULS_BULK_INDEXER_MODULE]
// ============================================================================