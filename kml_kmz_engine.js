/**
 * @file kml_kmz_engine.js
 * @module KmlKmzEngine
 * @description
 * Client-side KML & KMZ file reader for Globes REV 14.00.
 * Pure-JS ZIP extractor (Stored + Deflate-raw via DecompressionStream) for KMZ,
 * full XML KML parser (Placemarks, Points, LineStrings, Polygons, MultiGeometry,
 * Style/StyleMap colors, sanitized description & ExtendedData), 3D Three.js globe
 * rendering on globeGroup, 2D canvas labels with solid-body Earth occlusion,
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

export function sanitizeKmlDescription(htmlStr) {
  let s = String(htmlStr || "");
  s = s.replace(/<script[\s\S]*?<\/script>/gi, "");
  s = s.replace(/<iframe[\s\S]*?<\/iframe>/gi, "");
  s = s.replace(/<object[\s\S]*?<\/object>/gi, "");
  s = s.replace(/on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  s = s.replace(/javascript\s*:/gi, "");
  return s.trim();
}

export function kmlColorToHex(kmlColor) {
  const c = String(kmlColor || "").trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{8}$/.test(c)) {
    return { hex: "#22d3ee", alpha: 0.85, rgba: "rgba(34,211,238,0.85)" };
  }
  const aa = parseInt(c.slice(0, 2), 16) / 255;
  const bb = c.slice(2, 4);
  const gg = c.slice(4, 6);
  const rr = c.slice(6, 8);
  const hex = `#${rr}${gg}${bb}`.toLowerCase();
  const r = parseInt(rr, 16);
  const g = parseInt(gg, 16);
  const b = parseInt(bb, 16);
  return {
    hex,
    alpha: Number(aa.toFixed(3)),
    rgba: `rgba(${r},${g},${b},${aa.toFixed(3)})`
  };
}

function isValidParsedYearMs(ms) {
  if (!Number.isFinite(ms)) return false;
  const yr = new Date(ms).getUTCFullYear();
  return yr >= 1900 && yr <= 2100;
}

const KML_MONTH_MAP = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
  apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
  aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9,
  nov: 10, november: 10, dec: 11, december: 11
};

const KML_TZ_OFFSET_MIN = {
  UTC: 0, GMT: 0, Z: 0,
  EST: -300, EDT: -240, CST: -360, CDT: -300,
  MST: -420, MDT: -360, PST: -480, PDT: -420,
  AKST: -540, AKDT: -480, HST: -600, CET: 60, CEST: 120,
  JST: 540, KST: 540, AEST: 600, AEDT: 660
};

function applyTimePartsToUtcMs(year, monthIdx, day, hh = 12, mm = 0, ss = 0, ap = "", tzRaw = "") {
  if (year < 1900 || year > 2100 || monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return null;
  let hour = Number(hh) || 0;
  const apUp = String(ap || "").toUpperCase();
  if (apUp === "PM" && hour < 12) hour += 12;
  if (apUp === "AM" && hour === 12) hour = 0;
  let ms = Date.UTC(year, monthIdx, day, hour, Number(mm) || 0, Number(ss) || 0);
  const tz = String(tzRaw || "").trim().toUpperCase();
  if (tz) {
    if (tz in KML_TZ_OFFSET_MIN) {
      ms -= KML_TZ_OFFSET_MIN[tz] * 60000;
    } else {
      const mOff = tz.match(/^([+-])(\d{2}):?(\d{2})$/);
      if (mOff) {
        const sign = mOff[1] === "-" ? -1 : 1;
        const offMin = sign * (Number(mOff[2]) * 60 + Number(mOff[3]));
        ms -= offMin * 60000;
      }
    }
  }
  return isValidParsedYearMs(ms) ? ms : null;
}

export function parseKmlTimestampMs(rawStr) {
  if (rawStr == null) return null;
  if (typeof rawStr === "number") {
    if (!Number.isFinite(rawStr)) return null;
    if (rawStr > 1e12 && rawStr < 1e14) return isValidParsedYearMs(Math.round(rawStr)) ? Math.round(rawStr) : null;
    if (rawStr > 1e8 && rawStr < 1e11) return isValidParsedYearMs(Math.round(rawStr * 1000)) ? Math.round(rawStr * 1000) : null;
    return null;
  }
  let s = String(rawStr)
    .replace(/&nbsp;/gi, " ")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!s || s.length < 4) return null;

  if (/^\d{10,13}(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (n > 1e12 && n < 1e14 && isValidParsedYearMs(Math.round(n))) return Math.round(n);
    if (n > 1e8 && n < 1e11 && isValidParsedYearMs(Math.round(n * 1000))) return Math.round(n * 1000);
  }

  // ISO-8601 date or date-time (supports AM/PM & named TZ too)
  const isoM = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(AM|PM)?\s*(Z|UTC|GMT|[A-Z]{2,5}|[+-]\d{2}:?\d{2})?)?$/i);
  if (isoM) {
    return applyTimePartsToUtcMs(
      Number(isoM[1]), Number(isoM[2]) - 1, Number(isoM[3]),
      isoM[4] != null ? Number(isoM[4]) : 12, isoM[5] || 0, isoM[6] || 0,
      isoM[7] || "", isoM[8] || (isoM[4] != null ? "UTC" : "")
    );
  }

  // EXIF-style YYYY:MM:DD HH:MM(:SS)?
  const exifMatch = s.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/i);
  if (exifMatch) {
    return applyTimePartsToUtcMs(
      Number(exifMatch[1]), Number(exifMatch[2]) - 1, Number(exifMatch[3]),
      exifMatch[4], exifMatch[5], exifMatch[6] || 0, "", exifMatch[7] || "UTC"
    );
  }

  // Slash date YYYY/MM/DD ...
  const slashMatch = s.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?(?:\.\d+)?\s*(Z|UTC|GMT|[A-Z]{2,5}|[+-]\d{2}:?\d{2})?$/i);
  if (slashMatch) {
    return applyTimePartsToUtcMs(
      Number(slashMatch[1]), Number(slashMatch[2]) - 1, Number(slashMatch[3]),
      slashMatch[4] != null ? slashMatch[4] : 12, slashMatch[5] || 0, slashMatch[6] || 0,
      slashMatch[7] || "", slashMatch[8] || "UTC"
    );
  }

  // US/EU slash or dash date: MM/DD/YYYY or DD/MM/YYYY or M/D/YY
  const slashMdy = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})(?:[,\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?\s*(Z|UTC|GMT|[A-Z]{2,5}|[+-]\d{2}:?\d{2})?)?$/i);
  if (slashMdy) {
    const a = Number(slashMdy[1]);
    const b = Number(slashMdy[2]);
    let yr = Number(slashMdy[3]);
    if (yr < 100) yr += yr >= 70 ? 1900 : 2000;
    let month = a;
    let day = b;
    if (a > 12 && b <= 12) {
      day = a;
      month = b;
    }
    return applyTimePartsToUtcMs(
      yr, month - 1, day,
      slashMdy[4] != null ? slashMdy[4] : 12, slashMdy[5] || 0, slashMdy[6] || 0,
      slashMdy[7] || "", slashMdy[8] || ""
    );
  }

  // Month Name First: "Dec 9, 2026 14:30 UTC" / "December 9, 2026 2:30 PM"
  const monFirst = s.match(/^(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\s+)?([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?:[,\s@T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?\s*(Z|UTC|GMT|[A-Z]{2,5}|[+-]\d{2}:?\d{2})?)?$/i);
  if (monFirst) {
    const mo = KML_MONTH_MAP[monFirst[1].toLowerCase()];
    if (mo != null) {
      return applyTimePartsToUtcMs(
        Number(monFirst[3]), mo, Number(monFirst[2]),
        monFirst[4] != null ? monFirst[4] : 12, monFirst[5] || 0, monFirst[6] || 0,
        monFirst[7] || "", monFirst[8] || ""
      );
    }
  }

  // Day Month Year: "09 Dec 2026 19:00:00 GMT" / "09-Dec-2026"
  const dayFirst = s.match(/^(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\s+)?(\d{1,2})[\s-]+([A-Za-z]+)[\s-,]+(\d{4})(?:[,\sT@]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?\s*(Z|UTC|GMT|[A-Z]{2,5}|[+-]\d{2}:?\d{2})?)?$/i);
  if (dayFirst) {
    const mo = KML_MONTH_MAP[dayFirst[2].toLowerCase()];
    if (mo != null) {
      return applyTimePartsToUtcMs(
        Number(dayFirst[3]), mo, Number(dayFirst[1]),
        dayFirst[4] != null ? dayFirst[4] : 12, dayFirst[5] || 0, dayFirst[6] || 0,
        dayFirst[7] || "", dayFirst[8] || ""
      );
    }
  }

  if (/^\d{4}$/.test(s)) {
    const yr = Number(s);
    return (yr >= 1900 && yr <= 2100) ? Date.UTC(yr, 0, 1) : null;
  }
  if (/^\d{4}-\d{2}$/.test(s)) s = `${s}-01T00:00:00Z`;
  else if (/[+-]\d{4}$/.test(s)) s = s.replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  else if (/\s+(UTC|GMT)$/i.test(s)) s = s.replace(/\s+(UTC|GMT)$/i, "Z");

  const ms = Date.parse(s);
  return isValidParsedYearMs(ms) ? ms : null;
}

export function extractDateTimesFromText(rawText) {
  const cleaned = String(rawText || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:td|th|tr|p|div|li|span)>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, "\"")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return [];

  const patterns = [
    /\d{4}-\d{2}-\d{2}(?:[T\s]+\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?\s*(?:AM|PM)?\s*(?:Z|UTC|GMT|[A-Z]{2,5}|[+-]\d{2}:?\d{2})?)?/gi,
    /\d{4}:\d{2}:\d{2}[ T]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?/gi,
    /\d{4}\/\d{1,2}\/\d{1,2}(?:[ T,]+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)?(?:\s*(?:Z|UTC|GMT|[A-Z]{2,5}|[+-]\d{2}:?\d{2}))?/gi,
    /\b\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}(?:[,\sT]+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?\s*(?:Z|UTC|GMT|[A-Z]{2,5}|[+-]\d{2}:?\d{2})?)?\b/gi,
    /\b(?:Jan|January|Feb|February|Mar|March|Apr|April|May|Jun|June|Jul|July|Aug|August|Sep|Sept|September|Oct|October|Nov|November|Dec|December)\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}(?:[,\s@T]+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?\s*(?:Z|UTC|GMT|[A-Z]{2,5}|[+-]\d{2}:?\d{2})?)?\b/gi,
    /\b\d{1,2}[\s-]+(?:Jan|January|Feb|February|Mar|March|Apr|April|May|Jun|June|Jul|July|Aug|August|Sep|Sept|September|Oct|October|Nov|November|Dec|December)[\s-,]+\d{4}(?:[,\sT@]+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?\s*(?:Z|UTC|GMT|[A-Z]{2,5}|[+-]\d{2}:?\d{2})?)?\b/gi
  ];

  const found = [];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(cleaned)) !== null) {
      const ms = parseKmlTimestampMs(m[0]);
      if (ms != null) found.push(ms);
    }
  }
  return found;
}

function formatUtcShort(ms) {
  if (ms == null || !Number.isFinite(ms)) return "--";
  const d = new Date(ms);
  return `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

function toDatetimeLocalUtcValue(ms) {
  if (ms == null || !Number.isFinite(ms)) return "";
  return new Date(ms).toISOString().slice(0, 16);
}

function parseDatetimeLocalUtcValue(str) {
  const s = String(str || "").trim();
  if (!s) return null;
  return parseKmlTimestampMs(s.endsWith("Z") ? s : `${s}Z`);
}

function parseCoordinatesString(coordText) {
  const out = [];
  const tokens = String(coordText || "").trim().split(/\s+/);
  for (const tok of tokens) {
    if (!tok) continue;
    const parts = tok.split(",");
    if (parts.length < 2) continue;
    const lon = Number(parts[0]);
    const lat = Number(parts[1]);
    const alt = parts.length >= 3 ? Number(parts[2]) || 0 : 0;
    if (Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
      out.push([lat, lon, alt]);
    }
  }
  return out;
}

function childElementsByLocalName(parent, localName) {
  const res = [];
  if (!parent || !parent.children) return res;
  for (const ch of parent.children) {
    const ln = (ch.localName || ch.nodeName || "").split(":").pop();
    if (ln === localName) res.push(ch);
  }
  return res;
}

function findDescendantsByLocalName(root, localName) {
  const res = [];
  const walk = (node) => {
    if (!node || !node.children) return;
    for (const ch of node.children) {
      const ln = (ch.localName || ch.nodeName || "").split(":").pop();
      if (ln === localName) res.push(ch);
      walk(ch);
    }
  };
  walk(root);
  return res;
}

function firstChildText(parent, localName) {
  const list = childElementsByLocalName(parent, localName);
  return list.length ? String(list[0].textContent || "").trim() : "";
}

function parseStyleElement(styleEl) {
  const lineStyleEl = childElementsByLocalName(styleEl, "LineStyle")[0];
  const polyStyleEl = childElementsByLocalName(styleEl, "PolyStyle")[0];
  const iconStyleEl = childElementsByLocalName(styleEl, "IconStyle")[0];

  const lineColorRaw = lineStyleEl ? firstChildText(lineStyleEl, "color") : "";
  const polyColorRaw = polyStyleEl ? firstChildText(polyStyleEl, "color") : "";
  const iconColorRaw = iconStyleEl ? firstChildText(iconStyleEl, "color") : "";

  const lineC = kmlColorToHex(lineColorRaw || "ffeed322");
  const polyC = kmlColorToHex(polyColorRaw || "66ee9922");
  const iconC = kmlColorToHex(iconColorRaw || lineColorRaw || "ff6efacc");

  return {
    lineHex: lineC.hex,
    lineAlpha: Math.max(0.25, lineC.alpha),
    lineWidth: Math.max(1, Math.min(6, Number(lineStyleEl ? firstChildText(lineStyleEl, "width") : 2) || 2)),
    polyHex: polyC.hex,
    polyAlpha: Math.max(0.12, Math.min(0.85, polyC.alpha)),
    polyFill: polyStyleEl ? firstChildText(polyStyleEl, "fill") !== "0" : true,
    polyOutline: polyStyleEl ? firstChildText(polyStyleEl, "outline") !== "0" : true,
    iconHex: iconC.hex
  };
}

function extractGeometries(node) {
  const points = [];
  const lines = [];
  const polygons = [];

  function walkGeom(el) {
    if (!el) return;
    const ln = (el.localName || el.nodeName || "").split(":").pop();
    if (ln === "Point") {
      const coords = parseCoordinatesString(firstChildText(el, "coordinates"));
      if (coords.length) points.push(coords[0]);
    } else if (ln === "LineString") {
      const coords = parseCoordinatesString(firstChildText(el, "coordinates"));
      if (coords.length >= 2) lines.push(coords);
    } else if (ln === "Polygon") {
      const outerEl = childElementsByLocalName(el, "outerBoundaryIs")[0];
      const outerRingEl = outerEl ? childElementsByLocalName(outerEl, "LinearRing")[0] : null;
      const outer = outerRingEl ? parseCoordinatesString(firstChildText(outerRingEl, "coordinates")) : [];
      if (outer.length >= 3) {
        const holes = [];
        for (const innerEl of childElementsByLocalName(el, "innerBoundaryIs")) {
          const ringEl = childElementsByLocalName(innerEl, "LinearRing")[0];
          const hole = ringEl ? parseCoordinatesString(firstChildText(ringEl, "coordinates")) : [];
          if (hole.length >= 3) holes.push(hole);
        }
        polygons.push({ outer, holes });
      }
    } else if (ln === "MultiGeometry" || ln === "Track" || ln === "MultiTrack") {
      if (ln === "Track") {
        const trackPts = [];
        for (const ch of el.children || []) {
          const cln = (ch.localName || ch.nodeName || "").split(":").pop();
          if (cln === "coord") {
            const p = String(ch.textContent || "").trim().split(/\s+/).map(Number);
            if (p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
              trackPts.push([p[1], p[0], Number(p[2]) || 0]);
            }
          }
        }
        if (trackPts.length >= 2) lines.push(trackPts);
      } else {
        for (const ch of el.children || []) walkGeom(ch);
      }
    }
  }

  for (const ch of node.children || []) {
    const ln = (ch.localName || ch.nodeName || "").split(":").pop();
    if (ln === "Point" || ln === "LineString" || ln === "Polygon" || ln === "MultiGeometry" || ln === "Track" || ln === "MultiTrack") {
      walkGeom(ch);
    }
  }
  return { points, lines, polygons };
}

function extractExtendedData(pmEl) {
  const rows = [];
  const extEl = childElementsByLocalName(pmEl, "ExtendedData")[0];
  if (!extEl) return rows;
  for (const d of childElementsByLocalName(extEl, "Data")) {
    const rawName = d.getAttribute("name") || "";
    const dispName = firstChildText(d, "displayName");
    const k = dispName || rawName || "Field";
    const v = firstChildText(d, "value");
    if (k && v) rows.push({ key: k, rawKey: rawName || k, value: v });
  }
  for (const sd of childElementsByLocalName(extEl, "SchemaData")) {
    for (const s of childElementsByLocalName(sd, "SimpleData")) {
      const k = s.getAttribute("name") || "Attr";
      const v = String(s.textContent || "").trim();
      if (k && v) rows.push({ key: k, rawKey: k, value: v });
    }
  }
  return rows.slice(0, 48);
}

function extractFeatureTimeInfo(pmEl, extData, descriptionHtml, featureName = "", inheritedTime = null) {
  // 1. Standard KML <TimeStamp><when>
  const tsEls = findDescendantsByLocalName(pmEl, "TimeStamp");
  for (const tsEl of tsEls) {
    const whenMs = parseKmlTimestampMs(firstChildText(tsEl, "when"));
    if (whenMs != null) {
      return { timeStartMs: whenMs, timeEndMs: whenMs, hasTime: true, timeSource: "TimeStamp" };
    }
  }

  // 2. Standard KML <TimeSpan><begin>/<end>
  const spanEls = findDescendantsByLocalName(pmEl, "TimeSpan");
  for (const spanEl of spanEls) {
    const beginMs = parseKmlTimestampMs(firstChildText(spanEl, "begin"));
    const endMs = parseKmlTimestampMs(firstChildText(spanEl, "end"));
    if (beginMs != null || endMs != null) {
      let s = beginMs ?? endMs;
      let e = endMs ?? beginMs;
      if (s > e) { const tmp = s; s = e; e = tmp; }
      return { timeStartMs: s, timeEndMs: e, hasTime: true, timeSource: "TimeSpan" };
    }
  }

  // 3. <gx:Track> / <Track> child <when> elements
  const tracks = findDescendantsByLocalName(pmEl, "Track");
  if (tracks.length) {
    let minMs = Infinity;
    let maxMs = -Infinity;
    for (const tr of tracks) {
      for (const wEl of childElementsByLocalName(tr, "when")) {
        const ms = parseKmlTimestampMs(wEl.textContent);
        if (ms != null) {
          if (ms < minMs) minMs = ms;
          if (ms > maxMs) maxMs = ms;
        }
      }
    }
    if (Number.isFinite(minMs) && Number.isFinite(maxMs)) {
      return { timeStartMs: minMs, timeEndMs: maxMs, hasTime: true, timeSource: "gx:Track" };
    }
  }

  // 4. Date/time fields inside <ExtendedData> (including paired Date + Time columns & embedded date text)
  if (Array.isArray(extData) && extData.length) {
    let startCand = null;
    let endCand = null;
    const generalCands = [];
    let pairedDate = "";
    let pairedTime = "";
    for (const row of extData) {
      const kRaw = String(row.rawKey || row.key || "").trim();
      const val = String(row.value || "").trim();
      if (!val) continue;
      if (!pairedDate && /(?:^|[_\s])date$/i.test(kRaw)) pairedDate = val;
      if (!pairedTime && /(?:^|[_\s])time$/i.test(kRaw)) pairedTime = val;
    }
    if (pairedDate && pairedTime) {
      const combMs = parseKmlTimestampMs(`${pairedDate} ${pairedTime}`);
      if (combMs != null) generalCands.push(combMs);
    }

    for (const row of extData) {
      const k = String(row.key || "") + " " + String(row.rawKey || "");
      const isTimeKey = /(time|date|timestamp|when|created|captured|recorded|obs|issued|valid|epoch|utc|gmt|start|begin|end|day|year|dt)/i.test(k);
      if (isTimeKey) {
        const ms = parseKmlTimestampMs(row.value);
        if (ms != null) {
          if (/start|begin|from/i.test(k) && startCand == null) startCand = ms;
          else if (/end|stop|to|until/i.test(k) && endCand == null) endCand = ms;
          else generalCands.push(ms);
        }
      }
      for (const dMs of extractDateTimesFromText(row.value)) {
        if (/start|begin|from/i.test(k) && startCand == null) startCand = dMs;
        else if (/end|stop|to|until/i.test(k) && endCand == null) endCand = dMs;
        else generalCands.push(dMs);
      }
    }
    if (startCand != null || endCand != null) {
      let s = startCand ?? endCand;
      let e = endCand ?? startCand;
      if (s > e) { const tmp = s; s = e; e = tmp; }
      return { timeStartMs: s, timeEndMs: e, hasTime: true, timeSource: "ExtendedData" };
    }
    if (generalCands.length) {
      return {
        timeStartMs: Math.min(...generalCands),
        timeEndMs: Math.max(...generalCands),
        hasTime: true,
        timeSource: "ExtendedData"
      };
    }
  }

  // 5. Fallback comprehensive date/time scan in plain description text
  const descTimes = extractDateTimesFromText(descriptionHtml);
  if (descTimes.length) {
    return {
      timeStartMs: Math.min(...descTimes),
      timeEndMs: Math.max(...descTimes),
      hasTime: true,
      timeSource: "Description"
    };
  }

  // 6. Fallback date/time scan in Placemark <name>
  const nameTimes = extractDateTimesFromText(featureName);
  if (nameTimes.length) {
    return {
      timeStartMs: Math.min(...nameTimes),
      timeEndMs: Math.max(...nameTimes),
      hasTime: true,
      timeSource: "Name"
    };
  }

  // 7. Inherited Folder / Document <TimeStamp> or <TimeSpan>
  if (inheritedTime && inheritedTime.hasTime) {
    return { ...inheritedTime, timeSource: inheritedTime.timeSource || "Folder Time" };
  }

  return { timeStartMs: null, timeEndMs: null, hasTime: false, timeSource: null };
}

export function parseKmlText(kmlText, fileName = "layer.kml", ParserClass = (typeof DOMParser !== "undefined" ? DOMParser : null)) {
  if (!ParserClass) throw new Error("DOMParser unavailable");
  const parser = new ParserClass();
  const doc = parser.parseFromString(String(kmlText || ""), "text/xml");
  const errNode = typeof doc.querySelector === "function" ? doc.querySelector("parsererror") : null;
  if (errNode) {
    throw new Error("Invalid KML XML structure");
  }

  const styles = new Map();
  const styleMaps = new Map();

  const walkStyles = (el) => {
    if (!el) return;
    const ln = (el.localName || el.nodeName || "").split(":").pop();
    if (ln === "Style") {
      const id = el.getAttribute?.("id");
      if (id) styles.set(`#${id}`, parseStyleElement(el));
    } else if (ln === "StyleMap") {
      const id = el.getAttribute?.("id");
      if (id) {
        for (const pair of childElementsByLocalName(el, "Pair")) {
          if (firstChildText(pair, "key") === "normal") {
            const su = firstChildText(pair, "styleUrl");
            if (su) styleMaps.set(`#${id}`, su);
          }
        }
      }
    }
    for (const ch of el.children || []) walkStyles(ch);
  };
  walkStyles(doc.documentElement);

  const features = [];
  let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
  let docTimeMinMs = Infinity;
  let docTimeMaxMs = -Infinity;
  let docTimedCount = 0;

  const includePt = (pt) => {
    if (!pt) return;
    if (pt[0] < minLat) minLat = pt[0];
    if (pt[0] > maxLat) maxLat = pt[0];
    if (pt[1] < minLon) minLon = pt[1];
    if (pt[1] > maxLon) maxLon = pt[1];
  };

  let activeContainerTime = null;
  const readDirectTime = (containerEl) => {
    const tsEl = childElementsByLocalName(containerEl, "TimeStamp")[0];
    if (tsEl) {
      const ms = parseKmlTimestampMs(firstChildText(tsEl, "when"));
      if (ms != null) return { timeStartMs: ms, timeEndMs: ms, hasTime: true, timeSource: "Folder Time" };
    }
    const spEl = childElementsByLocalName(containerEl, "TimeSpan")[0];
    if (spEl) {
      const b = parseKmlTimestampMs(firstChildText(spEl, "begin"));
      const e = parseKmlTimestampMs(firstChildText(spEl, "end"));
      if (b != null || e != null) {
        return { timeStartMs: b ?? e, timeEndMs: e ?? b, hasTime: true, timeSource: "Folder Time" };
      }
    }
    return null;
  };
  const walkPlacemarks = (el, folderPath = []) => {
    if (!el) return;
    const ln = (el.localName || el.nodeName || "").split(":").pop();
    if (ln === "Folder" || ln === "Document") {
      const prevTime = activeContainerTime;
      const ownTime = readDirectTime(el);
      if (ownTime) activeContainerTime = ownTime;
      const folderName = firstChildText(el, "name");
      const nextPath = folderName && ln === "Folder" ? [...folderPath, folderName] : folderPath;
      for (const ch of el.children || []) walkPlacemarks(ch, nextPath);
      activeContainerTime = prevTime;
      return;
    }
    if (ln === "Placemark") {
      const name = firstChildText(el, "name") || `Placemark ${features.length + 1}`;
      const descriptionHtml = sanitizeKmlDescription(firstChildText(el, "description"));
      const styleUrl = firstChildText(el, "styleUrl");
      const resolvedUrl = styleMaps.get(styleUrl) || styleUrl;
      const inlineStyleEl = childElementsByLocalName(el, "Style")[0];
      const style = inlineStyleEl
        ? parseStyleElement(inlineStyleEl)
        : (styles.get(resolvedUrl) || {
            lineHex: "#38bdf8",
            lineAlpha: 0.9,
            lineWidth: 2,
            polyHex: "#10b981",
            polyAlpha: 0.32,
            polyFill: true,
            polyOutline: true,
            iconHex: "#fde047"
          });
      const geom = extractGeometries(el);
      const extData = extractExtendedData(el);
      const timeInfo = extractFeatureTimeInfo(el, extData, descriptionHtml, firstChildText(el, "name") || "", activeContainerTime);

      if (timeInfo.hasTime) {
        docTimedCount++;
        if (timeInfo.timeStartMs < docTimeMinMs) docTimeMinMs = timeInfo.timeStartMs;
        if (timeInfo.timeEndMs > docTimeMaxMs) docTimeMaxMs = timeInfo.timeEndMs;
      }

      const allPts = [];
      for (const p of geom.points) { allPts.push(p); includePt(p); }
      for (const line of geom.lines) { for (const p of line) { allPts.push(p); includePt(p); } }
      for (const poly of geom.polygons) { for (const p of poly.outer) { allPts.push(p); includePt(p); } }

      if (!allPts.length) return;
      let sumLat = 0, sumLon = 0;
      for (const p of allPts) { sumLat += p[0]; sumLon += p[1]; }
      features.push({
        id: `kml_${features.length + 1}`,
        name,
        folderPath: folderPath.join(" / "),
        descriptionHtml,
        extData,
        style,
        points: geom.points,
        lines: geom.lines,
        polygons: geom.polygons,
        lat: Number((sumLat / allPts.length).toFixed(5)),
        lon: Number((sumLon / allPts.length).toFixed(5)),
        timeStartMs: timeInfo.timeStartMs,
        timeEndMs: timeInfo.timeEndMs,
        hasTime: timeInfo.hasTime,
        timeSource: timeInfo.timeSource
      });
      return;
    }
    for (const ch of el.children || []) walkPlacemarks(ch, folderPath);
  };

  walkPlacemarks(doc.documentElement, []);

  const docName = firstChildText(childElementsByLocalName(doc.documentElement, "Document")[0], "name") || fileName;
  const centerLat = minLat <= maxLat ? (minLat + maxLat) * 0.5 : 0;
  const centerLon = minLon <= maxLon ? (minLon + maxLon) * 0.5 : 0;
  const spanDeg = Math.max(Math.abs(maxLat - minLat), Math.abs(maxLon - minLon), 0.05);

  return {
    fileName,
    docName,
    features,
    bounds: { minLat, maxLat, minLon, maxLon, centerLat, centerLon, spanDeg },
    timeStats: {
      timedCount: docTimedCount,
      minMs: Number.isFinite(docTimeMinMs) ? docTimeMinMs : null,
      maxMs: Number.isFinite(docTimeMaxMs) ? docTimeMaxMs : null
    }
  };
}

export async function parseKmzBuffer(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Locate ZIP End of Central Directory (signature 0x06054b50)
  let eocdOffset = -1;
  const minScan = Math.max(0, bytes.length - 65560);
  for (let i = bytes.length - 22; i >= minScan; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error("KMZ archive End-of-Central-Directory record not found");

  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const cdEntries = view.getUint16(eocdOffset + 10, true);

  let pos = cdOffset;
  const kmlFiles = [];
  const decoder = new TextDecoder("utf-8");

  for (let idx = 0; idx < cdEntries && pos + 46 <= bytes.length; idx++) {
    if (view.getUint32(pos, true) !== 0x02014b50) break;
    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const fnameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localHeaderOff = view.getUint32(pos + 42, true);

    const entryName = decoder.decode(bytes.subarray(pos + 46, pos + 46 + fnameLen));
    pos += 46 + fnameLen + extraLen + commentLen;

    if (!entryName.toLowerCase().endsWith(".kml")) continue;
    if (localHeaderOff + 30 > bytes.length || view.getUint32(localHeaderOff, true) !== 0x04034b50) continue;

    const lhFnameLen = view.getUint16(localHeaderOff + 26, true);
    const lhExtraLen = view.getUint16(localHeaderOff + 28, true);
    const dataStart = localHeaderOff + 30 + lhFnameLen + lhExtraLen;
    const compressed = bytes.subarray(dataStart, dataStart + compSize);

    let kmlText = "";
    if (method === 0) {
      kmlText = decoder.decode(compressed);
    } else if (method === 8) {
      if (typeof DecompressionStream === "undefined") {
        throw new Error("DecompressionStream('deflate-raw') not available in this runtime");
      }
      const ds = new DecompressionStream("deflate-raw");
      const writer = ds.writable.getWriter();
      writer.write(compressed);
      writer.close();
      const outBuf = await new Response(ds.readable).arrayBuffer();
      kmlText = decoder.decode(new Uint8Array(outBuf));
    } else {
      continue;
    }

    if (kmlText.trim()) kmlFiles.push({ entryName, kmlText });
  }

  if (!kmlFiles.length) throw new Error("No .kml document found inside KMZ archive");
  // Prefer doc.kml if present, otherwise combine first KML
  kmlFiles.sort((a, b) => (a.entryName.toLowerCase() === "doc.kml" ? -1 : b.entryName.toLowerCase() === "doc.kml" ? 1 : 0));
  return kmlFiles;
}

// Runtime layer management inside Globes 3D scene
const kmlRuntime = {
  layers: [],
  hitTargets: [],
  deps: {},
  group: null,
  pointSpriteTex: null,
  pendingRebuildRaf: 0,
  timeFilter: {
    enabled: true,
    datasetMinMs: null,
    datasetMaxMs: null,
    startMs: null,
    endMs: null,
    includeUntimed: true,
    totalCount: 0,
    timedCount: 0,
    untimedCount: 0,
    activeCount: 0
  }
};

export function isFeatureInTimeRange(feature, tf = kmlRuntime.timeFilter) {
  if (!feature) return false;
  if (!tf || !tf.enabled || tf.startMs == null || tf.endMs == null) return true;
  const fStart = feature.timeStartMs ?? feature.timeEndMs;
  const fEnd = feature.timeEndMs ?? feature.timeStartMs;
  if (fStart == null && fEnd == null) {
    return Boolean(tf.includeUntimed);
  }
  return fEnd >= tf.startMs && fStart <= tf.endMs;
}

function getFeaturePointWeight(f) {
  return Math.max(1, Array.isArray(f?.points) ? f.points.length : 0);
}

function recomputeDatasetTimeBounds(resetWindow = false) {
  const tf = kmlRuntime.timeFilter;
  let minMs = Infinity;
  let maxMs = -Infinity;
  let totalPts = 0;
  let timedPts = 0;
  let untimedPts = 0;

  for (const layer of kmlRuntime.layers) {
    if (!layer.visible) continue;
    for (const f of layer.features) {
      const w = getFeaturePointWeight(f);
      totalPts += w;
      const fStart = f.timeStartMs ?? f.timeEndMs;
      const fEnd = f.timeEndMs ?? f.timeStartMs;
      if (fStart != null && fEnd != null) {
        timedPts += w;
        if (fStart < minMs) minMs = fStart;
        if (fEnd > maxMs) maxMs = fEnd;
      } else {
        untimedPts += w;
      }
    }
  }

  tf.totalCount = totalPts;
  tf.timedCount = timedPts;
  tf.untimedCount = untimedPts;

  if (timedPts > 0 && Number.isFinite(minMs) && Number.isFinite(maxMs)) {
    if (minMs === maxMs) {
      minMs -= 30 * 60000;
      maxMs += 30 * 60000;
    }
    const prevNull = tf.datasetMinMs == null || tf.datasetMaxMs == null;
    tf.datasetMinMs = minMs;
    tf.datasetMaxMs = maxMs;
    if (resetWindow || prevNull || tf.startMs == null || tf.endMs == null) {
      tf.startMs = minMs;
      tf.endMs = maxMs;
    } else {
      tf.startMs = Math.max(minMs, Math.min(maxMs, tf.startMs));
      tf.endMs = Math.max(tf.startMs, Math.min(maxMs, tf.endMs));
    }
  } else {
    tf.datasetMinMs = null;
    tf.datasetMaxMs = null;
    tf.startMs = null;
    tf.endMs = null;
  }

  updateActiveTimeCount();
}

function updateActiveTimeCount() {
  const tf = kmlRuntime.timeFilter;
  let totalPts = 0;
  let activePts = 0;
  for (const layer of kmlRuntime.layers) {
    if (!layer.visible) continue;
    for (const f of layer.features) {
      const w = getFeaturePointWeight(f);
      totalPts += w;
      if (isFeatureInTimeRange(f, tf)) activePts += w;
    }
  }
  tf.totalCount = totalPts;
  tf.activeCount = activePts;
  return { activePts, totalPts };
}

function clearGroupChildren(grp) {
  if (!grp) return;
  while (grp.children.length > 0) {
    const ch = grp.children[0];
    grp.remove(ch);
    if (ch.geometry) ch.geometry.dispose();
    if (ch.material) {
      if (Array.isArray(ch.material)) ch.material.forEach((m) => m.dispose());
      else ch.material.dispose();
    }
  }
}

function getOrCreateKmlPointSprite(THREE) {
  if (kmlRuntime.pointSpriteTex) return kmlRuntime.pointSpriteTex;
  if (typeof document === "undefined") return null;
  const cvs = document.createElement("canvas");
  cvs.width = 64;
  cvs.height = 64;
  const ctx = cvs.getContext("2d");
  ctx.clearRect(0, 0, 64, 64);

  // Outer dark rim for contrast over both bright OSM streets and dark oceans
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(9, 17, 31, 0.92)";
  ctx.fill();

  // Inner bright disk tinted via vertexColors
  ctx.beginPath();
  ctx.arc(32, 32, 20, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  const tex = new THREE.CanvasTexture(cvs);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  kmlRuntime.pointSpriteTex = tex;
  return tex;
}

function buildSubdividedArcPoints(pts, radius, THREE, latLonToVector3) {
  const vecs = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    vecs.push(latLonToVector3(a[0], a[1], radius));
    if (i < pts.length - 1) {
      const b = pts[i + 1];
      const distDeg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (distDeg > 0.35) {
        const steps = Math.min(48, Math.ceil(distDeg / 0.35));
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          vecs.push(latLonToVector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, radius));
        }
      }
    }
  }
  return vecs;
}

function rebuildKml3DGeometry() {
  const { THREE, globeGroup, R_BASE_GLOBE, latLonToVector3 } = kmlRuntime.deps;
  if (!THREE || !globeGroup || !latLonToVector3) return;
  if (!kmlRuntime.group) {
    kmlRuntime.group = new THREE.Group();
    kmlRuntime.group.name = "kml_kmz_layers_group";
    globeGroup.add(kmlRuntime.group);
  }
  clearGroupChildren(kmlRuntime.group);

  const pointVerts = [];
  const pointColors = [];
  const colorTmp = new THREE.Color();

  for (const layer of kmlRuntime.layers) {
    if (!layer.visible) continue;
    for (const f of layer.features) {
      if (!isFeatureInTimeRange(f)) continue;

      // 1. Points anchored strictly to R_BASE_GLOBE
      colorTmp.set(f.style.iconHex || "#fde047");
      for (const p of f.points) {
        const v = latLonToVector3(p[0], p[1], R_BASE_GLOBE);
        pointVerts.push(v.x, v.y, v.z);
        pointColors.push(colorTmp.r, colorTmp.g, colorTmp.b);
      }

      // 2. Lines anchored strictly to R_BASE_GLOBE
      for (const line of f.lines) {
        const vecs = buildSubdividedArcPoints(line, R_BASE_GLOBE, THREE, latLonToVector3);
        if (vecs.length >= 2) {
          const geom = new THREE.BufferGeometry().setFromPoints(vecs);
          geom.computeBoundingSphere();
          const mat = new THREE.LineBasicMaterial({
            color: new THREE.Color(f.style.lineHex || "#38bdf8"),
            transparent: true,
            opacity: f.style.lineAlpha || 0.9,
            depthTest: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -3,
            polygonOffsetUnits: -3
          });
          const lineMesh = new THREE.Line(geom, mat);
          lineMesh.renderOrder = 55;
          lineMesh.frustumCulled = false;
          kmlRuntime.group.add(lineMesh);
        }
      }

      // 3. Polygons (outline + spherical tangent-plane triangulated fill) anchored strictly to R_BASE_GLOBE
      for (const poly of f.polygons) {
        if (f.style.polyOutline && poly.outer.length >= 3) {
          const closedOuter = [...poly.outer, poly.outer[0]];
          const vecs = buildSubdividedArcPoints(closedOuter, R_BASE_GLOBE, THREE, latLonToVector3);
          const geom = new THREE.BufferGeometry().setFromPoints(vecs);
          geom.computeBoundingSphere();
          const mat = new THREE.LineBasicMaterial({
            color: new THREE.Color(f.style.lineHex || f.style.polyHex || "#10b981"),
            transparent: true,
            opacity: f.style.lineAlpha || 0.9,
            depthTest: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -3,
            polygonOffsetUnits: -3
          });
          const outlineMesh = new THREE.Line(geom, mat);
          outlineMesh.renderOrder = 55;
          outlineMesh.frustumCulled = false;
          kmlRuntime.group.add(outlineMesh);
        }

        if (f.style.polyFill && poly.outer.length >= 3 && poly.outer.length <= 2500) {
          try {
            const cLat = f.lat;
            const cLon = f.lon;
            const cosLat = Math.max(0.15, Math.cos((cLat * Math.PI) / 180));
            const contour2d = poly.outer.map((pt) => new THREE.Vector2((pt[1] - cLon) * cosLat, pt[0] - cLat));
            const holes2d = (poly.holes || []).map((h) => h.map((pt) => new THREE.Vector2((pt[1] - cLon) * cosLat, pt[0] - cLat)));
            const tris = THREE.ShapeUtils.triangulateShape(contour2d, holes2d);
            if (tris.length > 0) {
              const all2dPts = [...poly.outer, ...(poly.holes || []).flat()];
              const flatPos = [];
              for (const tri of tris) {
                for (const idx of tri) {
                  const pt = all2dPts[idx];
                  if (!pt) continue;
                  const v = latLonToVector3(pt[0], pt[1], R_BASE_GLOBE);
                  flatPos.push(v.x, v.y, v.z);
                }
              }
              if (flatPos.length >= 9) {
                const meshGeom = new THREE.BufferGeometry();
                meshGeom.setAttribute("position", new THREE.Float32BufferAttribute(flatPos, 3));
                meshGeom.computeBoundingSphere();
                const meshMat = new THREE.MeshBasicMaterial({
                  color: new THREE.Color(f.style.polyHex || "#10b981"),
                  transparent: true,
                  opacity: Math.max(0.15, Math.min(0.65, f.style.polyAlpha || 0.3)),
                  side: THREE.DoubleSide,
                  depthTest: true,
                  depthWrite: false,
                  polygonOffset: true,
                  polygonOffsetFactor: -2,
                  polygonOffsetUnits: -2
                });
                const fillMesh = new THREE.Mesh(meshGeom, meshMat);
                fillMesh.renderOrder = 54;
                fillMesh.frustumCulled = false;
                kmlRuntime.group.add(fillMesh);
              }
            }
          } catch (_e) {}
        }
      }
    }
  }

  if (pointVerts.length >= 3) {
    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute("position", new THREE.Float32BufferAttribute(pointVerts, 3));
    pGeom.setAttribute("color", new THREE.Float32BufferAttribute(pointColors, 3));
    pGeom.computeBoundingSphere();
    const spriteTex = getOrCreateKmlPointSprite(THREE);
    const pMat = new THREE.PointsMaterial({
      size: 8.5,
      sizeAttenuation: false,
      map: spriteTex || null,
      alphaTest: spriteTex ? 0.12 : 0.0,
      vertexColors: true,
      transparent: true,
      opacity: 0.98,
      depthTest: true,
      depthWrite: false
    });
    const ptsMesh = new THREE.Points(pGeom, pMat);
    ptsMesh.renderOrder = 56;
    ptsMesh.frustumCulled = false;
    kmlRuntime.group.add(ptsMesh);
  }
}

function scheduleKmlRebuild() {
  if (typeof requestAnimationFrame !== "function") {
    rebuildKml3DGeometry();
    return;
  }
  if (kmlRuntime.pendingRebuildRaf) return;
  kmlRuntime.pendingRebuildRaf = requestAnimationFrame(() => {
    kmlRuntime.pendingRebuildRaf = 0;
    rebuildKml3DGeometry();
  });
}

function drawTimeHistogram() {
  if (typeof document === "undefined") return;
  const cvs = document.getElementById("kml-time-histogram");
  if (!cvs) return;
  const ctx = cvs.getContext("2d");
  if (!ctx) return;

  const w = cvs.width || 260;
  const h = cvs.height || 22;
  ctx.clearRect(0, 0, w, h);

  const tf = kmlRuntime.timeFilter;
  if (tf.datasetMinMs == null || tf.datasetMaxMs == null) {
    ctx.fillStyle = "rgba(30, 41, 59, 0.55)";
    ctx.fillRect(0, h - 4, w, 4);
    return;
  }

  const BINS = 40;
  const counts = new Float64Array(BINS);
  const span = Math.max(1, tf.datasetMaxMs - tf.datasetMinMs);

  for (const layer of kmlRuntime.layers) {
    if (!layer.visible) continue;
    for (const f of layer.features) {
      const t = f.timeStartMs ?? f.timeEndMs;
      if (t == null) continue;
      const pct = Math.max(0, Math.min(0.9999, (t - tf.datasetMinMs) / span));
      const bin = Math.floor(pct * BINS);
      counts[bin] += getFeaturePointWeight(f);
    }
  }

  let maxCount = 1;
  for (let i = 0; i < BINS; i++) {
    if (counts[i] > maxCount) maxCount = counts[i];
  }

  const startPct = Math.max(0, Math.min(1, (tf.startMs - tf.datasetMinMs) / span));
  const endPct = Math.max(startPct, Math.min(1, (tf.endMs - tf.datasetMinMs) / span));

  // Shaded active time window background
  const x0 = Math.round(startPct * w);
  const x1 = Math.round(endPct * w);
  ctx.fillStyle = "rgba(34, 211, 238, 0.14)";
  ctx.fillRect(x0, 0, Math.max(2, x1 - x0), h);

  const barW = w / BINS;
  for (let i = 0; i < BINS; i++) {
    const binMidPct = (i + 0.5) / BINS;
    const inWin = binMidPct >= startPct && binMidPct <= endPct;
    const val = counts[i];
    const barH = val > 0 ? Math.max(2, Math.round((val / maxCount) * (h - 3))) : 1;
    ctx.fillStyle = val > 0
      ? (inWin ? "rgba(52, 211, 153, 0.90)" : "rgba(100, 116, 139, 0.35)")
      : "rgba(51, 65, 85, 0.22)";
    ctx.fillRect(i * barW + 0.5, h - barH, Math.max(1, barW - 1), barH);
  }

  // Highlighted vertical handle tick markers on histogram
  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(Math.max(0, Math.min(w - 2, x0 - 1)), 0, 2, h);
  ctx.fillStyle = "#34d399";
  ctx.fillRect(Math.max(0, Math.min(w - 2, x1 - 1)), 0, 2, h);
}

function renderTimeFilterUi() {
  if (typeof document === "undefined") return;
  const panel = document.getElementById("kml-time-filter-panel");
  if (!panel) return;

  if (!kmlRuntime.layers.length) {
    panel.style.display = "none";
    return;
  }
  panel.style.display = "block";

  const tf = kmlRuntime.timeFilter;
  const { activePts, totalPts } = updateActiveTimeCount();
  const badgeEl = document.getElementById("kml-time-count-badge");
  if (badgeEl) badgeEl.textContent = `Showing ${activePts} / ${totalPts} KML points`;

  const untimedEl = document.getElementById("kml-untimed-count");
  if (untimedEl) untimedEl.textContent = String(tf.untimedCount || 0);

  const chkUntimed = document.getElementById("kml-chk-untimed");
  if (chkUntimed) chkUntimed.checked = Boolean(tf.includeUntimed);

  const sliderWrap = document.getElementById("kml-dual-slider-wrap");
  const dtGrid = panel.querySelector(".kml-dt-grid");
  const emptyNote = document.getElementById("kml-time-empty-note");
  const resetBtn = document.getElementById("btn-kml-time-reset");

  const hasTimed = tf.datasetMinMs != null && tf.datasetMaxMs != null && tf.timedCount > 0;
  if (sliderWrap) sliderWrap.style.display = hasTimed ? "block" : "none";
  if (dtGrid) dtGrid.style.display = hasTimed ? "grid" : "none";
  if (resetBtn) resetBtn.style.display = hasTimed ? "inline-flex" : "none";
  if (emptyNote) emptyNote.style.display = hasTimed ? "none" : "inline";

  if (!hasTimed) return;

  const span = Math.max(1, tf.datasetMaxMs - tf.datasetMinMs);
  const startRatio = Math.max(0, Math.min(1, (tf.startMs - tf.datasetMinMs) / span));
  const endRatio = Math.max(startRatio, Math.min(1, (tf.endMs - tf.datasetMinMs) / span));

  const sStartEl = document.getElementById("kml-slider-start");
  const sEndEl = document.getElementById("kml-slider-end");
  if (sStartEl) sStartEl.value = String(Math.round(startRatio * 1000));
  if (sEndEl) sEndEl.value = String(Math.round(endRatio * 1000));

  const fillEl = document.getElementById("kml-range-fill");
  if (fillEl) {
    fillEl.style.left = `${(startRatio * 100).toFixed(2)}%`;
    fillEl.style.width = `${Math.max(0.5, (endRatio - startRatio) * 100).toFixed(2)}%`;
  }

  const dtStartEl = document.getElementById("kml-dt-start");
  const dtEndEl = document.getElementById("kml-dt-end");
  const minVal = toDatetimeLocalUtcValue(tf.datasetMinMs);
  const maxVal = toDatetimeLocalUtcValue(tf.datasetMaxMs);
  if (dtStartEl && document.activeElement !== dtStartEl) {
    dtStartEl.min = minVal;
    dtStartEl.max = maxVal;
    dtStartEl.value = toDatetimeLocalUtcValue(tf.startMs);
  }
  if (dtEndEl && document.activeElement !== dtEndEl) {
    dtEndEl.min = minVal;
    dtEndEl.max = maxVal;
    dtEndEl.value = toDatetimeLocalUtcValue(tf.endMs);
  }

  const tickMin = document.getElementById("kml-tick-min");
  const tickMid = document.getElementById("kml-tick-mid");
  const tickMax = document.getElementById("kml-tick-max");
  const shortTick = (ms) => new Date(ms).toISOString().slice(5, 16).replace("T", " ");
  if (tickMin) tickMin.textContent = shortTick(tf.datasetMinMs);
  if (tickMid) tickMid.textContent = shortTick(tf.datasetMinMs + span * 0.5);
  if (tickMax) tickMax.textContent = `${shortTick(tf.datasetMaxMs)} UTC`;

  drawTimeHistogram();
}

function renderKmlLayersUi() {
  if (typeof document === "undefined") return;
  const listEl = document.getElementById("kml-layers-list");
  const countEl = document.getElementById("kml-count-label");
  const totalFeat = kmlRuntime.layers.reduce((acc, l) => acc + l.features.length, 0);
  if (countEl) countEl.textContent = `${kmlRuntime.layers.length} files • ${totalFeat} items`;
  if (listEl) {
    if (!kmlRuntime.layers.length) {
      listEl.innerHTML = "";
    } else {
      listEl.innerHTML = kmlRuntime.layers.map((l) => `
        <div class="rev14-row-item" data-kml-id="${escHtml(l.id)}">
          <button type="button" class="zoom-btn-mini kml-btn-vis" title="Toggle Layer Visibility" style="width:22px; height:18px; font-size:10px; color:${l.visible ? "#4ade80" : "#64748b"};">${l.visible ? "👁" : "∅"}</button>
          <button type="button" class="kml-btn-fly" title="Fly to ${escHtml(l.docName)}" style="flex:1; min-width:0; text-align:left; background:transparent; border:none; color:#f8fafc; font-size:9.6px; font-weight:700; cursor:pointer; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; padding:0 3px;">
            ${escHtml(l.docName)} <span style="color:#a7f3d0; font-weight:400; font-size:8.6px;">(${l.features.length})</span>
          </button>
          <button type="button" class="zoom-btn-mini kml-btn-del" title="Remove Layer" style="width:20px; height:18px; font-size:10px; color:#fda4af; border-color:rgba(244,63,94,0.4);">✕</button>
        </div>
      `).join("");

      for (const row of listEl.querySelectorAll("[data-kml-id]")) {
        const id = row.getAttribute("data-kml-id");
        const layer = kmlRuntime.layers.find((x) => x.id === id);
        if (!layer) continue;

        row.querySelector(".kml-btn-vis")?.addEventListener("click", () => {
          layer.visible = !layer.visible;
          recomputeDatasetTimeBounds(false);
          rebuildKml3DGeometry();
          renderKmlLayersUi();
        });
        row.querySelector(".kml-btn-fly")?.addEventListener("click", () => {
          const { startCameraSlerpTo, setFocusToEarth } = kmlRuntime.deps;
          if (typeof setFocusToEarth === "function" && document.body?.dataset?.uiContext !== "EARTH") {
            setFocusToEarth();
          }
          if (typeof startCameraSlerpTo === "function") {
            const b = layer.bounds;
            const altUnits = Math.max(0.015, Math.min(2.6, (b.spanDeg || 2) * 0.03));
            startCameraSlerpTo(b.centerLat, b.centerLon, altUnits);
          }
        });
        row.querySelector(".kml-btn-del")?.addEventListener("click", () => {
          kmlRuntime.layers = kmlRuntime.layers.filter((x) => x.id !== id);
          recomputeDatasetTimeBounds(true);
          rebuildKml3DGeometry();
          renderKmlLayersUi();
        });
      }
    }
  }
  renderTimeFilterUi();
}

function showKmlFeatureCard(feature, layerName) {
  const card = document.getElementById("selected-card");
  const cardName = document.getElementById("card-name");
  const cardDetails = document.getElementById("card-details");
  if (!card || !cardName || !cardDetails) return;

  cardName.textContent = `📌 ${feature.name}`;
  const extRows = feature.extData?.length
    ? `<div style="display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:4px; margin-top:6px;">` +
      feature.extData.map((r) => `<div style="background:rgba(15,23,42,0.8); padding:3px 6px; border-radius:5px; border:1px solid rgba(148,163,184,0.2);"><span style="font-size:8.8px; color:#94a3b8; display:block;">${escHtml(r.key)}</span><b style="font-size:10px; color:#e2e8f0;">${escHtml(r.value)}</b></div>`).join("") +
      `</div>`
    : "";

  const geomBadge = `${feature.points.length} pts • ${feature.lines.length} tracks • ${feature.polygons.length} polygons`;
  let timeLine = "";
  if (feature.hasTime && feature.timeStartMs != null) {
    const startStr = formatUtcShort(feature.timeStartMs);
    const endStr = feature.timeEndMs != null && feature.timeEndMs !== feature.timeStartMs
      ? ` → ${formatUtcShort(feature.timeEndMs)}`
      : "";
    timeLine = `<div style="font-size:10px; color:#fde68a; font-family:monospace; margin-top:2px;">⏱ ${feature.timeSource || "Time"}: ${escHtml(startStr)}${escHtml(endStr)}</div>`;
  }
  const descBlock = feature.descriptionHtml
    ? `<div style="margin-top:6px; padding:6px 8px; border-radius:6px; background:rgba(15,23,42,0.72); border:1px solid rgba(56,189,248,0.22); max-height:140px; overflow-y:auto; font-size:10.5px; color:#cbd5e1;">${feature.descriptionHtml}</div>`
    : "";

  cardDetails.innerHTML = `
    <div style="font-size:10px; color:#a7f3d0; font-family:monospace;">Layer: ${escHtml(layerName)}${feature.folderPath ? ` (${escHtml(feature.folderPath)})` : ""}</div>
    <div style="font-size:10px; color:#7dd3fc; font-family:monospace; margin-top:2px;">Coords: ${feature.lat.toFixed(5)}°, ${feature.lon.toFixed(5)}° &bull; ${escHtml(geomBadge)}</div>
    ${timeLine}
    ${descBlock}
    ${extRows}
  `;
  card.style.display = "block";
  window.__layoutGlobesOverlays?.();
}

function buildFeaturePickObject(feature, layer) {
  const timeRow = feature.hasTime && feature.timeStartMs != null
    ? `<div style="color:#fde68a;">⏱ ${escHtml(formatUtcShort(feature.timeStartMs))}</div>`
    : "";
  return {
    service: "KML_FEATURE",
    callSign: feature.name,
    lat: feature.lat,
    lon: feature.lon,
    feature,
    layerName: layer.docName,
    renderTooltipHtml: () => `
      <div class="tt-header">
        <span class="tt-call" style="color:#a7f3d0;">📌 ${escHtml(feature.name)}</span>
        <span class="tt-freq" style="color:#7dd3fc;">KML/KMZ</span>
      </div>
      <div class="tt-meta">
        <div>Layer: <b>${escHtml(layer.docName)}</b></div>
        <div>${feature.lat.toFixed(4)}°, ${feature.lon.toFixed(4)}° &bull; ${feature.points.length}P / ${feature.lines.length}L / ${feature.polygons.length}A</div>
        ${timeRow}
      </div>`,
    onSelect: () => showKmlFeatureCard(feature, layer.docName)
  };
}

export async function loadKmlOrKmzFile(file) {
  if (!file) return null;
  const name = String(file.name || "layer.kml");
  const lower = name.toLowerCase();
  const buf = await file.arrayBuffer();
  const parsedDocs = [];
  if (lower.endsWith(".kmz")) {
    const kmlEntries = await parseKmzBuffer(buf);
    for (const entry of kmlEntries) {
      parsedDocs.push(parseKmlText(entry.kmlText, kmlEntries.length === 1 ? name : `${name}:${entry.entryName}`));
    }
  } else {
    const kmlText = new TextDecoder("utf-8").decode(new Uint8Array(buf));
    parsedDocs.push(parseKmlText(kmlText, name));
  }

  for (const parsed of parsedDocs) {
    if (!parsed.features.length) continue;
    const layer = {
      id: `kml_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fileName: name,
      docName: parsed.docName || name,
      features: parsed.features,
      bounds: parsed.bounds,
      timeStats: parsed.timeStats,
      visible: true,
      loadedAtMs: Date.now()
    };
    kmlRuntime.layers.push(layer);
  }

  recomputeDatasetTimeBounds(true);
  rebuildKml3DGeometry();
  renderKmlLayersUi();

  const lastLayer = kmlRuntime.layers[kmlRuntime.layers.length - 1];
  if (lastLayer) {
    const { startCameraSlerpTo, setFocusToEarth } = kmlRuntime.deps;
    if (typeof setFocusToEarth === "function" && document.body?.dataset?.uiContext !== "EARTH") {
      setFocusToEarth();
    }
    if (typeof startCameraSlerpTo === "function") {
      const b = lastLayer.bounds;
      const altUnits = Math.max(0.015, Math.min(2.6, (b.spanDeg || 2) * 0.03));
      startCameraSlerpTo(b.centerLat, b.centerLon, altUnits);
    }
  }
  return lastLayer;
}

function drawRoundedLabelRect(ctx, x, y, w, h, r = 4) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function renderKml2DOverlay({ labelsCtx, globeGroup, camera, R_BASE_GLOBE, latLonToVector3, THREE, currentAlt, showLabels }) {
  kmlRuntime.hitTargets.length = 0;
  if (!labelsCtx || !globeGroup || !camera || !kmlRuntime.layers.length) return;
  if (document.body?.dataset?.uiContext !== "EARTH") return;

  const camDist = camera.position.length();
  const altUnits = Number.isFinite(currentAlt) ? currentAlt : Math.max(0.001, camDist - R_BASE_GLOBE);

  // Adaptive surface lift prevents 3D KML points/lines/polygons from z-fighting
  // beneath Earth tiles (R_BASE_GLOBE + 0.003) at full-globe zoom out while keeping
  // negligible parallax at street level.
  if (kmlRuntime.group && THREE?.MathUtils) {
    const lift = THREE.MathUtils.clamp(altUnits * 0.0022, 0.007, 0.28);
    kmlRuntime.group.scale.setScalar((R_BASE_GLOBE + lift) / R_BASE_GLOBE);
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const worldPos = new THREE.Vector3();
  const camNorm = camera.position.clone().normalize();
  // Horizon culling with tiny limb margin so wide zoom-out markers remain visible cleanly
  const horizonDotMin = Math.max(0, (R_BASE_GLOBE / Math.max(R_BASE_GLOBE + 0.0001, camDist)) - 0.004);
  const markerR = altUnits > 80 ? 3.8 : (altUnits > 15 ? 4.2 : 4.8);
  const occupiedCells = new Set();
  const placedBoxes = [];
  let drawnDots = 0;
  let drawnLabels = 0;

  for (const layer of kmlRuntime.layers) {
    if (!layer.visible) continue;
    for (const f of layer.features) {
      if (!isFeatureInTimeRange(f)) continue;

      const coordsList = (Array.isArray(f.points) && f.points.length > 0)
        ? f.points
        : [[f.lat, f.lon]];

      for (let pi = 0; pi < coordsList.length; pi++) {
        const pt = coordsList[pi];
        latLonToVector3(pt[0], pt[1], R_BASE_GLOBE, worldPos);
        globeGroup.localToWorld(worldPos);
        const dirNorm = worldPos.clone().normalize();
        if (dirNorm.dot(camNorm) < horizonDotMin) continue; // Solid Earth horizon occlusion

        const proj = worldPos.clone().project(camera);
        if (proj.z < -1 || proj.z > 1) continue;
        const sx = (proj.x * 0.5 + 0.5) * vw;
        const sy = (-proj.y * 0.5 + 0.5) * vh;
        if (sx < -20 || sx > vw + 20 || sy < -20 || sy > vh + 20) continue;

        // Avoid redundant same-pixel overdraw only on massive (1200+) point sets at global zoom
        if (drawnDots > 1200) {
          const cellKey = ((Math.round(sx) >> 1) << 16) | (Math.round(sy) >> 1);
          if (occupiedCells.has(cellKey)) continue;
          occupiedCells.add(cellKey);
        }

        const color = f.points.length ? (f.style.iconHex || "#fde047") : (f.style.lineHex || "#38bdf8");
        labelsCtx.save();
        labelsCtx.fillStyle = color;
        labelsCtx.strokeStyle = "#09111f";
        labelsCtx.lineWidth = 1.6;
        labelsCtx.beginPath();
        labelsCtx.arc(sx, sy, markerR, 0, Math.PI * 2);
        labelsCtx.fill();
        labelsCtx.stroke();
        drawnDots++;

        if (pi === 0 && showLabels !== false && drawnLabels < 55) {
          labelsCtx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
          const label = f.name.length > 26 ? `${f.name.slice(0, 24)}…` : f.name;
          const tw = labelsCtx.measureText(label).width;
          const lx = Math.round(sx + markerR + 4);
          const ly = Math.round(sy - 8);
          const lw = Math.ceil(tw + 8);
          const lh = 16;
          let overlaps = false;
          for (const b of placedBoxes) {
            if (lx < b.x + b.w && lx + lw > b.x && ly < b.y + b.h && ly + lh > b.y) {
              overlaps = true;
              break;
            }
          }
          if (!overlaps) {
            drawnLabels++;
            placedBoxes.push({ x: lx, y: ly, w: lw, h: lh });
            drawRoundedLabelRect(labelsCtx, lx, ly, lw, lh, 4);
            labelsCtx.fillStyle = "rgba(9, 15, 29, 0.84)";
            labelsCtx.fill();
            labelsCtx.fillStyle = "#e2e8f0";
            labelsCtx.fillText(label, lx + 4, ly + 11.5);
          }
        }
        labelsCtx.restore();

        if (kmlRuntime.hitTargets.length < 5000) {
          kmlRuntime.hitTargets.push({ x: sx, y: sy, r: Math.max(10, markerR + 6), feature: f, layer });
        }
      }
    }
  }
}

function setTimeRange(startMs, endMs) {
  const tf = kmlRuntime.timeFilter;
  if (tf.datasetMinMs == null || tf.datasetMaxMs == null) return tf;
  let s = Number.isFinite(startMs) ? startMs : tf.datasetMinMs;
  let e = Number.isFinite(endMs) ? endMs : tf.datasetMaxMs;
  s = Math.max(tf.datasetMinMs, Math.min(tf.datasetMaxMs, s));
  e = Math.max(tf.datasetMinMs, Math.min(tf.datasetMaxMs, e));
  if (s > e) { const tmp = s; s = e; e = tmp; }
  tf.startMs = s;
  tf.endMs = e;
  scheduleKmlRebuild();
  renderTimeFilterUi();
  return tf;
}

function resetTimeRange() {
  recomputeDatasetTimeBounds(true);
  scheduleKmlRebuild();
  renderTimeFilterUi();
  return kmlRuntime.timeFilter;
}

function setIncludeUntimed(flag) {
  kmlRuntime.timeFilter.includeUntimed = Boolean(flag);
  scheduleKmlRebuild();
  renderTimeFilterUi();
  return kmlRuntime.timeFilter;
}

export function initKmlKmzEngine(deps = {}) {
  kmlRuntime.deps = deps;
  if (window.__KML_KMZ_ENGINE_INIT) return;
  window.__KML_KMZ_ENGINE_INIT = true;

  const fileInput = document.getElementById("kml-file-input");
  const openBtn = document.getElementById("btn-kml-open-file");
  const clearBtn = document.getElementById("btn-kml-clear-all");
  const dropZone = document.getElementById("kml-drop-zone");

  const sliderStart = document.getElementById("kml-slider-start");
  const sliderEnd = document.getElementById("kml-slider-end");
  const dtStart = document.getElementById("kml-dt-start");
  const dtEnd = document.getElementById("kml-dt-end");
  const resetTimeBtn = document.getElementById("btn-kml-time-reset");
  const chkUntimed = document.getElementById("kml-chk-untimed");

  const handleFiles = async (fileList) => {
    for (const file of Array.from(fileList || [])) {
      const lower = String(file.name || "").toLowerCase();
      if (!lower.endsWith(".kml") && !lower.endsWith(".kmz")) continue;
      try {
        await loadKmlOrKmzFile(file);
        const sub = document.getElementById("status-subtitle");
        if (sub) sub.textContent = `📂 Loaded KML/KMZ: ${file.name}`;
      } catch (err) {
        console.warn("[KML/KMZ REV 14.02] Parse error:", err.message);
        const sub = document.getElementById("status-subtitle");
        if (sub) sub.textContent = `⚠️ KML/KMZ load failed: ${err.message}`;
      }
    }
  };

  openBtn?.addEventListener("click", () => fileInput?.click());
  dropZone?.addEventListener("click", () => fileInput?.click());
  fileInput?.addEventListener("change", (ev) => {
    handleFiles(ev.target.files);
    ev.target.value = "";
  });

  clearBtn?.addEventListener("click", () => {
    kmlRuntime.layers = [];
    recomputeDatasetTimeBounds(true);
    rebuildKml3DGeometry();
    renderKmlLayersUi();
  });

  // Bidirectional graphic dual-handle slider + datetime-local sync
  sliderStart?.addEventListener("input", () => {
    const tf = kmlRuntime.timeFilter;
    if (tf.datasetMinMs == null || tf.datasetMaxMs == null) return;
    let raw = Number(sliderStart.value);
    const endRaw = sliderEnd ? Number(sliderEnd.value) : 1000;
    if (raw > endRaw) {
      raw = endRaw;
      sliderStart.value = String(raw);
    }
    const span = tf.datasetMaxMs - tf.datasetMinMs;
    setTimeRange(tf.datasetMinMs + (raw / 1000) * span, tf.endMs);
  });

  sliderEnd?.addEventListener("input", () => {
    const tf = kmlRuntime.timeFilter;
    if (tf.datasetMinMs == null || tf.datasetMaxMs == null) return;
    let raw = Number(sliderEnd.value);
    const startRaw = sliderStart ? Number(sliderStart.value) : 0;
    if (raw < startRaw) {
      raw = startRaw;
      sliderEnd.value = String(raw);
    }
    const span = tf.datasetMaxMs - tf.datasetMinMs;
    setTimeRange(tf.startMs, tf.datasetMinMs + (raw / 1000) * span);
  });

  const onDtStartChange = () => {
    const tf = kmlRuntime.timeFilter;
    if (tf.datasetMinMs == null) return;
    const ms = parseDatetimeLocalUtcValue(dtStart?.value);
    if (ms == null) return;
    const endMs = Math.max(ms, tf.endMs ?? tf.datasetMaxMs);
    setTimeRange(ms, endMs);
  };
  const onDtEndChange = () => {
    const tf = kmlRuntime.timeFilter;
    if (tf.datasetMaxMs == null) return;
    const ms = parseDatetimeLocalUtcValue(dtEnd?.value);
    if (ms == null) return;
    const startMs = Math.min(ms, tf.startMs ?? tf.datasetMinMs);
    setTimeRange(startMs, ms);
  };
  dtStart?.addEventListener("change", onDtStartChange);
  dtStart?.addEventListener("input", onDtStartChange);
  dtEnd?.addEventListener("change", onDtEndChange);
  dtEnd?.addEventListener("input", onDtEndChange);

  resetTimeBtn?.addEventListener("click", () => resetTimeRange());
  chkUntimed?.addEventListener("change", () => setIncludeUntimed(chkUntimed.checked));

  for (const target of [dropZone, document.body]) {
    if (!target) continue;
    target.addEventListener("dragover", (ev) => {
      ev.preventDefault();
      if (dropZone) dropZone.classList.add("drag-over");
    });
    target.addEventListener("dragleave", () => {
      if (dropZone) dropZone.classList.remove("drag-over");
    });
    target.addEventListener("drop", (ev) => {
      ev.preventDefault();
      if (dropZone) dropZone.classList.remove("drag-over");
      if (ev.dataTransfer?.files?.length) handleFiles(ev.dataTransfer.files);
    });
  }

  window.__EARTH_2D_OVERLAY_HOOKS = window.__EARTH_2D_OVERLAY_HOOKS || [];
  window.__EARTH_2D_OVERLAY_HOOKS.push(renderKml2DOverlay);

  window.__EARTH_HOVER_PICK_HOOKS = window.__EARTH_HOVER_PICK_HOOKS || [];
  window.__EARTH_HOVER_PICK_HOOKS.push((clientX, clientY) => {
    let best = null;
    let bestD = 999;
    for (const h of kmlRuntime.hitTargets) {
      const d = Math.hypot(clientX - h.x, clientY - h.y);
      if (d <= h.r && d < bestD) {
        bestD = d;
        best = h;
      }
    }
    return best ? buildFeaturePickObject(best.feature, best.layer) : null;
  });

  window.__KML_KMZ_ENGINE = {
    getLayers: () => kmlRuntime.layers,
    loadKmlOrKmzFile,
    clearAll: () => {
      kmlRuntime.layers = [];
      recomputeDatasetTimeBounds(true);
      rebuildKml3DGeometry();
      renderKmlLayersUi();
    },
    getTimeFilter: () => ({ ...kmlRuntime.timeFilter }),
    setTimeRange,
    resetTimeRange,
    setIncludeUntimed,
    refreshTimeUi: () => renderTimeFilterUi(),
    getFilteredStats: () => updateActiveTimeCount()
  };
  console.log("[KML/KMZ REV 14.03] Zoom-invariant KML/KMZ renderer & unified Start/End date-time range filter initialized.");
}
