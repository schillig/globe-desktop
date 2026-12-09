/**
 * @file image_metadata_helper.js
 * @module ImageMetadataHelper
 * @description
 * Unified image capture timestamp formatting and metadata registry helper for Globes REV 14.01.
 * Ensures every displayed solar, meteorological, ionospheric, planetary, and spacecraft image
 * renders an explicit capture date & time (`Captured: YYYY-MM-DD HH:MM UTC`).
 */

function parseCaptureDateMs(val) {
  if (val == null || val === "") return null;
  if (typeof val === "number" && Number.isFinite(val)) {
    if (val > 1e12) return val;
    if (val > 1e9) return val * 1000;
    return null;
  }
  const s = String(val).trim();
  if (!s) return null;
  const isoCandidate = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(s)
    ? s.replace(" ", "T") + "Z"
    : s;
  const ms = Date.parse(isoCandidate);
  return Number.isFinite(ms) ? ms : null;
}

export function formatCaptureTimestamp(dateOrMs, fallbackLabel = "Unavailable") {
  const ms = parseCaptureDateMs(dateOrMs);
  if (!ms || !Number.isFinite(ms)) {
    const raw = String(dateOrMs || "").trim();
    const label = raw || fallbackLabel;
    return {
      iso: raw || null,
      ms: null,
      utcShort: label,
      capturedLabel: `Captured: ${label}`,
      localLabel: label
    };
  }
  const d = new Date(ms);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  const utcShort = `${yyyy}-${mm}-${dd} ${hh}:${mi} UTC`;
  const localLabel = d.toLocaleString([], {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
  return {
    iso: d.toISOString(),
    ms,
    utcShort,
    capturedLabel: `Captured: ${utcShort}`,
    localLabel
  };
}

export function registerImageCapture(key, meta = {}, sourceFallback = null) {
  if (!key) return null;
  const metaObj = (typeof meta === "string" || typeof meta === "number")
    ? { capturedUtc: meta, source: sourceFallback || "Live Feed", label: sourceFallback || String(key) }
    : (meta || {});
  if (typeof window !== "undefined") {
    window.__IMAGE_CAPTURE_REGISTRY = window.__IMAGE_CAPTURE_REGISTRY || {};
    const fmt = formatCaptureTimestamp(metaObj.capturedUtc || metaObj.ms || Date.now());
    const entry = {
      key: String(key),
      label: metaObj.label || String(key),
      capturedUtc: fmt.iso || metaObj.capturedUtc || new Date().toISOString(),
      utcShort: fmt.utcShort,
      capturedLabel: fmt.capturedLabel,
      localLabel: fmt.localLabel,
      source: metaObj.source || sourceFallback || "Live Feed",
      url: metaObj.url || null,
      recordedAtMs: Date.now()
    };
    window.__IMAGE_CAPTURE_REGISTRY[key] = entry;
    return entry;
  }
  return null;
}

export function getRegisteredCaptureTimestamp(key) {
  if (!key || typeof window === "undefined") return null;
  const entry = window.__IMAGE_CAPTURE_REGISTRY?.[String(key)];
  return entry?.utcShort || entry?.capturedUtc || null;
}

export async function probeUrlCaptureTimestamp(url) {
  const cleanUrl = String(url || "").trim();
  if (!cleanUrl) return formatCaptureTimestamp(Date.now());
  try {
    if (typeof window !== "undefined" && window.globeDesktopAPI?.headLastModified) {
      const res = await window.globeDesktopAPI.headLastModified(cleanUrl);
      if (res?.ok && (res.capturedUtc || res.lastModified)) {
        return formatCaptureTimestamp(res.capturedUtc || res.lastModified);
      }
    }
  } catch (_e) {}
  try {
    if (typeof fetch === "function" && /^https?:\/\//i.test(cleanUrl)) {
      const resp = await fetch(cleanUrl, { method: "HEAD", cache: "no-store" });
      if (resp.ok) {
        const lm = resp.headers?.get?.("last-modified");
        if (lm) return formatCaptureTimestamp(lm);
      }
    }
  } catch (_e) {}
  return formatCaptureTimestamp(Date.now());
}

if (typeof window !== "undefined") {
  window.__IMAGE_CAPTURE_REGISTRY = window.__IMAGE_CAPTURE_REGISTRY || {};
  window.__IMAGE_META_HELPER = {
    formatCaptureTimestamp,
    registerImageCapture,
    getRegisteredCaptureTimestamp,
    probeUrlCaptureTimestamp
  };
}
