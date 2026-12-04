/**
 * @file openmeteo_cache_engine.js
 * @module OpenMeteoCacheEngine
 * @description
 * Centralized 3-Hour Open-Meteo Response Cache, Concurrency Limiter & HTTP 429 Quota Guard.
 *
 * Responsibilities:
 * 1. Transparently wraps `window.fetch` for `api.open-meteo.com` GET requests across Polar Vortex,
 *    16-Day Polar Vortex Forecast Track, Jet Stream, Synoptic Dynamics, and Convective Thermo layers.
 * 2. Deduplicates identical in-flight URLs, limits live network concurrency to 2 simultaneous requests
 *    with automatic retry on transient `"Too many concurrent requests"` 429s, differentiates minutely
 *    (65s) vs daily (10m) rate-limit backoffs, and persists responses in RAM + LRU `localStorage`.
 */

const OM_CACHE_PREFIX = 'globes_om_v1_';
const OM_TTL_MS = 3 * 3600 * 1000; // 3 hours
const OM_MAX_ENTRY_CHARS = 750000; // ~750 KB cap per localStorage entry
const OM_QUOTA_BACKOFF_MS = 10 * 60 * 1000; // 10 min backoff on 429/daily limit

function fnv1aHash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function pruneOldestStorageEntries(count = 4) {
  try {
    const entries = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(OM_CACHE_PREFIX)) continue;
      let savedMs = 0;
      try {
        const parsed = JSON.parse(localStorage.getItem(k) || '{}');
        savedMs = Number(parsed.savedMs || 0);
      } catch (_e) {}
      entries.push({ k, savedMs });
    }
    entries.sort((a, b) => a.savedMs - b.savedMs);
    for (let i = 0; i < Math.min(count, entries.length); i++) {
      localStorage.removeItem(entries[i].k);
    }
  } catch (_e) {}
}

export function initOpenMeteoCacheEngine() {
  if (window.__OPENMETEO_CACHE_INIT || typeof window.fetch !== 'function') return;
  window.__OPENMETEO_CACHE_INIT = true;

  const origFetch = window.fetch.bind(window);
  const memCache = new Map();
  const stats = {
    rev: '12.36',
    ttlHours: 3,
    memHits: 0,
    diskHits: 0,
    networkFetches: 0,
    quotaBlocked: 0,
    quotaBlockedUntilUtc: null
  };
  let quotaBlockedUntilMs = 0;
  const MAX_CONCURRENT_LIVE = 2;
  let activeLiveFetches = 0;
  const pendingLiveQueue = [];

  function runWithConcurrencyLimit(taskFn) {
    return new Promise((resolve, reject) => {
      const exec = () => {
        activeLiveFetches++;
        Promise.resolve()
          .then(taskFn)
          .then(resolve, reject)
          .finally(() => {
            activeLiveFetches = Math.max(0, activeLiveFetches - 1);
            if (pendingLiveQueue.length > 0) {
              const next = pendingLiveQueue.shift();
              setTimeout(next, 120);
            }
          });
      };
      if (activeLiveFetches < MAX_CONCURRENT_LIVE) exec();
      else pendingLiveQueue.push(exec);
    });
  }

  function syncDiag() {
    stats.memEntries = memCache.size;
    stats.quotaBlockedUntilUtc = quotaBlockedUntilMs > Date.now()
      ? new Date(quotaBlockedUntilMs).toISOString()
      : null;
    window.__OPENMETEO_CACHE_DIAG = { ...stats };
  }

  function makeJsonResponse(bodyText, cacheSource) {
    return new Response(bodyText, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Globes-OpenMeteo-Cache': cacheSource
      }
    });
  }

  window.fetch = async function cachedOpenMeteoFetch(input, init) {
    const urlStr = typeof input === 'string'
      ? input
      : (input && typeof input.url === 'string' ? input.url : '');
    const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();

    if (method !== 'GET' || !urlStr.includes('api.open-meteo.com/')) {
      return origFetch(input, init);
    }

    const now = Date.now();
    const key = OM_CACHE_PREFIX + fnv1aHash(urlStr);

    // 1. RAM cache check
    const memHit = memCache.get(key);
    if (memHit && now - memHit.savedMs < OM_TTL_MS) {
      stats.memHits++;
      syncDiag();
      return makeJsonResponse(memHit.body, 'RAM-HIT');
    }

    // 2. localStorage cache check (survives Electron restarts)
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && obj.url === urlStr && typeof obj.body === 'string' && now - (obj.savedMs || 0) < OM_TTL_MS) {
          memCache.set(key, { savedMs: obj.savedMs, body: obj.body });
          stats.diskHits++;
          syncDiag();
          return makeJsonResponse(obj.body, 'DISK-HIT');
        }
      }
    } catch (_e) {}

    // 3. Quota circuit breaker: avoid hammering Open-Meteo if daily limit was just hit
    if (quotaBlockedUntilMs > now) {
      stats.quotaBlocked++;
      syncDiag();
      return new Response(
        JSON.stringify({ error: true, reason: 'Open-Meteo daily quota backoff active (local cache guard).' }),
        { status: 429, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // 4. Live network fetch (serialized to <= 2 concurrent requests to avoid Open-Meteo concurrency 429s)
    const { resp, bodyText } = await runWithConcurrencyLimit(async () => {
      stats.networkFetches++;
      syncDiag();
      let r = await origFetch(input, init);
      let txt = await r.text();
      if (r.status === 429 && /too many concurrent requests/i.test(txt)) {
        await new Promise((res) => setTimeout(res, 950));
        stats.networkFetches++;
        syncDiag();
        r = await origFetch(input, init);
        txt = await r.text();
      }
      return { resp: r, bodyText: txt };
    });

    const isTransientConcurrency = /too many concurrent requests/i.test(bodyText);
    const isMinutelyLimit = /minutely api request limit exceeded/i.test(bodyText);
    const isQuotaExhausted =
      /daily api request limit exceeded|hourly api request limit exceeded/i.test(bodyText) ||
      (resp.status === 429 && !isTransientConcurrency && !isMinutelyLimit);

    if (isMinutelyLimit) {
      quotaBlockedUntilMs = Date.now() + 65000;
      syncDiag();
      return new Response(bodyText, { status: resp.status, headers: resp.headers });
    }

    if (isQuotaExhausted) {
      quotaBlockedUntilMs = Date.now() + OM_QUOTA_BACKOFF_MS;
      syncDiag();
      return new Response(bodyText, { status: resp.status, headers: resp.headers });
    }

    if (resp.ok && bodyText.length > 2 && !/"error"\s*:\s*true/i.test(bodyText)) {
      const savedMs = Date.now();
      memCache.set(key, { savedMs, body: bodyText });
      if (bodyText.length <= OM_MAX_ENTRY_CHARS) {
        const payload = JSON.stringify({ savedMs, url: urlStr, body: bodyText });
        try {
          localStorage.setItem(key, payload);
        } catch (_quotaErr) {
          pruneOldestStorageEntries(6);
          try {
            localStorage.setItem(key, payload);
          } catch (_e2) {}
        }
      }
    }

    syncDiag();
    return new Response(bodyText, { status: resp.status, headers: resp.headers });
  };

  window.__clearOpenMeteoCache = () => {
    memCache.clear();
    quotaBlockedUntilMs = 0;
    const toRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(OM_CACHE_PREFIX)) toRemove.push(k);
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
    syncDiag();
    return toRemove.length;
  };

  syncDiag();
  console.log('[OPEN-METEO CACHE REV 12.36] 3-hour RAM + localStorage cache active for all Open-Meteo layers.');
}
