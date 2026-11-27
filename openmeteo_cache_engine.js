// ============================================================================
// Globes REV 12.36 — Centralized 3-Hour Open-Meteo Cache & Quota Guard
// Transparently caches all `api.open-meteo.com` GET requests across Polar
// Vortex, Jet Stream, Synoptic (500 hPa / MSLP / 850 LLJ / AR-IVT), and
// Convective (CAPE/STP) layers in RAM + localStorage with LRU eviction.
// ============================================================================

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

    // 4. Live network fetch
    stats.networkFetches++;
    syncDiag();
    const resp = await origFetch(input, init);
    const bodyText = await resp.text();

    if (resp.status === 429 || /daily api request limit exceeded/i.test(bodyText)) {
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
