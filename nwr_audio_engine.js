/**
 * @file nwr_audio_engine.js
 * @module NwrAudioEngine
 * @description
 * Live NOAA Weather Radio (NWR) public audio streaming & transmitter enrichment
 * via GWES / WeatherRadio.org unauthenticated public Icecast feeds, with embedded
 * HTML5 audio player inside NWR inspection cards and external player fallback links.
 */

function escHtml(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function haversineKmLocal(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

const nwrAudioState = {
  streams: [],
  byCall: new Map(),
  transmitters: [],
  loaded: false,
  loading: false,
  lastFetchMs: 0,
  updatedUtc: "",
  activeUrl: "",
  activeCall: "",
  isPlaying: false,
  volume: 0.85,
  statusText: "Idle",
  audioEl: null,
  onStationsMerged: null,
  getAllNwrStations: null
};

function ensureAudioElement() {
  if (!nwrAudioState.audioEl && typeof Audio !== "undefined") {
    const audio = new Audio();
    audio.preload = "none";
    audio.volume = nwrAudioState.volume;
    audio.addEventListener("playing", () => {
      nwrAudioState.isPlaying = true;
      nwrAudioState.statusText = `Live Audio Streaming (${nwrAudioState.activeCall || "NWR"})`;
      updateActiveCardPlayerUi();
    });
    audio.addEventListener("waiting", () => {
      nwrAudioState.statusText = `Buffering ${nwrAudioState.activeCall || "stream"}...`;
      updateActiveCardPlayerUi();
    });
    audio.addEventListener("pause", () => {
      nwrAudioState.isPlaying = false;
      nwrAudioState.statusText = "Stopped";
      updateActiveCardPlayerUi();
    });
    audio.addEventListener("error", () => {
      nwrAudioState.isPlaying = false;
      nwrAudioState.statusText = "Stream offline — try external fallback link";
      updateActiveCardPlayerUi();
    });
    nwrAudioState.audioEl = audio;
  }
  return nwrAudioState.audioEl;
}

function updateActiveCardPlayerUi() {
  const statusEl = document.getElementById("nwr-player-status");
  const toggleBtn = document.getElementById("btn-nwr-audio-toggle");
  if (statusEl) {
    statusEl.textContent = nwrAudioState.statusText;
    statusEl.style.color = nwrAudioState.isPlaying ? "#4ade80" : "#94a3b8";
  }
  if (toggleBtn) {
    toggleBtn.textContent = nwrAudioState.isPlaying ? "⏹ Stop Audio" : "▶ Play Live Audio";
    toggleBtn.style.borderColor = nwrAudioState.isPlaying ? "#ef4444" : "#10b981";
    toggleBtn.style.color = nwrAudioState.isPlaying ? "#fecdd3" : "#a7f3d0";
  }
}

export async function refreshNwrStreams(force = false) {
  const now = Date.now();
  if (nwrAudioState.loading) return nwrAudioState;
  if (!force && nwrAudioState.loaded && (now - nwrAudioState.lastFetchMs) < 180000) {
    return nwrAudioState;
  }
  if (!window.globeDesktopAPI?.fetchNwrStreams) return nwrAudioState;

  nwrAudioState.loading = true;
  try {
    const res = await window.globeDesktopAPI.fetchNwrStreams(force);
    if (res && Array.isArray(res.streams)) {
      nwrAudioState.streams = res.streams;
      nwrAudioState.transmitters = Array.isArray(res.transmitters) ? res.transmitters : [];
      nwrAudioState.byCall.clear();
      for (const s of res.streams) {
        if (s.callsign) {
          nwrAudioState.byCall.set(s.callsign.toUpperCase(), s);
        }
      }
      nwrAudioState.loaded = true;
      nwrAudioState.lastFetchMs = now;
      nwrAudioState.updatedUtc = res.updatedUtc || "";

      // Merge any live-streamed NWR transmitters missing from the seed list
      if (typeof nwrAudioState.getAllNwrStations === "function") {
        const arr = nwrAudioState.getAllNwrStations();
        if (Array.isArray(arr)) {
          const existingCalls = new Set(arr.map((x) => String(x.callSign || "").toUpperCase()));
          let added = 0;
          for (const s of res.streams) {
            if (!s.callsign || !Number.isFinite(s.lat) || !Number.isFinite(s.lon)) continue;
            const call = s.callsign.toUpperCase();
            if (existingCalls.has(call)) continue;
            existingCalls.add(call);
            arr.push({
              service: "NWR",
              callSign: call,
              freqMhz: s.freqMhz || 162.55,
              freqDisplay: s.freqMhz ? `${Number(s.freqMhz).toFixed(3)} MHz` : "162.xxx MHz",
              city: s.city || s.title || call,
              state: s.state || "",
              country: "USA",
              lat: s.lat,
              lon: s.lon,
              erpKw: 1.0,
              wfo: "",
              liveStreamUrl: s.streamUrl
            });
            added++;
          }
          if (added > 0 && typeof nwrAudioState.onStationsMerged === "function") {
            nwrAudioState.onStationsMerged(added);
          }
        }
      }
    }
  } catch (err) {
    console.warn("[NWR AUDIO REV 14.00] Stream fetch warning:", err.message);
  } finally {
    nwrAudioState.loading = false;
  }
  return nwrAudioState;
}

export function findNwrStreamForStation(st) {
  if (!st || !nwrAudioState.streams.length) return null;
  if (st.liveStreamUrl) {
    return { streamUrl: st.liveStreamUrl, callsign: st.callSign || st.call || "", title: st.city || "NWR Live Stream", freqMhz: st.freqMhz || null };
  }
  const call = String(st.callSign || st.call || "").trim().toUpperCase();
  if (call && nwrAudioState.byCall.has(call)) {
    return nwrAudioState.byCall.get(call);
  }
  const lat = Number(st.lat);
  const lon = Number(st.lon);
  const stFreq = Number(st.freqMhz);
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    let best = null;
    let bestDist = 110; // km tolerance for regional feed match
    for (const s of nwrAudioState.streams) {
      if (!Number.isFinite(s.lat) || !Number.isFinite(s.lon)) continue;
      const d = haversineKmLocal(lat, lon, s.lat, s.lon);
      const freqMatch = stFreq > 160 && s.freqMhz && Math.abs(stFreq - s.freqMhz) < 0.015;
      const effDist = freqMatch ? d * 0.55 : d;
      if (effDist < bestDist) {
        bestDist = effDist;
        best = s;
      }
    }
    return best;
  }
  return null;
}

export function stopNwrAudio() {
  const audio = nwrAudioState.audioEl;
  if (audio) {
    try {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    } catch (_e) {}
  }
  nwrAudioState.isPlaying = false;
  nwrAudioState.activeUrl = "";
  nwrAudioState.statusText = "Stopped";
  updateActiveCardPlayerUi();
}

export async function toggleNwrAudioPlayback(streamObj) {
  const streamUrl = streamObj?.streamUrl || "";
  if (!streamUrl) return;
  const audio = ensureAudioElement();
  if (!audio) return;

  if (nwrAudioState.isPlaying && nwrAudioState.activeUrl === streamUrl) {
    stopNwrAudio();
    return;
  }

  try {
    audio.pause();
    audio.src = streamUrl;
    audio.volume = nwrAudioState.volume;
    nwrAudioState.activeUrl = streamUrl;
    nwrAudioState.activeCall = streamObj.callsign || streamObj.title || "NOAA NWR";
    nwrAudioState.statusText = `Connecting to ${nwrAudioState.activeCall}...`;
    updateActiveCardPlayerUi();
    await audio.play();
  } catch (err) {
    nwrAudioState.isPlaying = false;
    nwrAudioState.statusText = `Playback failed (${err.message || "stream unavailable"})`;
    updateActiveCardPlayerUi();
  }
}

export function renderNwrAudioControlsHtml(st) {
  const stream = findNwrStreamForStation(st);
  const call = String(st?.callSign || st?.call || "NWR").toUpperCase();
  const volPct = Math.round((nwrAudioState.volume ?? 0.85) * 100);
  const isThisPlaying = nwrAudioState.isPlaying && stream && nwrAudioState.activeUrl === stream.streamUrl;

  if (!nwrAudioState.loaded && !nwrAudioState.loading) {
    refreshNwrStreams(false);
  }

  if (stream) {
    return `
      <div id="nwr-audio-player-box" style="margin-top:8px; padding:7px 9px; border-radius:8px; background:rgba(30,41,59,0.78); border:1px solid rgba(99,102,241,0.55);">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:5px;">
          <span style="font-size:10.5px; font-weight:800; color:#c7d2fe;">🔊 Live NWR Audio Feed (${escHtml(stream.callsign || call)})</span>
          <span style="font-size:9px; color:#94a3b8;">${stream.listeners != null ? `${stream.listeners} listeners` : "Public Stream"}</span>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <button type="button" id="btn-nwr-audio-toggle" data-nwr-url="${escHtml(stream.streamUrl)}" data-nwr-call="${escHtml(stream.callsign || call)}" class="clean-pill-btn" style="padding:4px 10px; font-size:10px; border-color:${isThisPlaying ? "#ef4444" : "#10b981"}; color:${isThisPlaying ? "#fecdd3" : "#a7f3d0"};">
            ${isThisPlaying ? "⏹ Stop Audio" : "▶ Play Live Audio"}
          </button>
          <label style="display:flex; align-items:center; gap:4px; font-size:9.2px; color:#cbd5e1; flex:1;">
            Vol:
            <input type="range" id="slider-nwr-audio-vol" min="0" max="100" value="${volPct}" style="flex:1; accent-color:#6366f1;" />
          </label>
        </div>
        <div id="nwr-player-status" style="margin-top:4px; font-size:9.4px; color:${isThisPlaying ? "#4ade80" : "#94a3b8"};">
          ${isThisPlaying ? escHtml(nwrAudioState.statusText) : `Ready: ${escHtml(stream.streamUrl)}`}
        </div>
      </div>`;
  }

  return `
    <div id="nwr-audio-player-box" style="margin-top:8px; padding:7px 9px; border-radius:8px; background:rgba(15,23,42,0.75); border:1px solid rgba(148,163,184,0.28);">
      <div style="font-size:10px; font-weight:700; color:#cbd5e1; margin-bottom:4px;">🔊 NOAA Weather Radio Audio</div>
      <div style="font-size:9.4px; color:#94a3b8; margin-bottom:5px;">
        No direct Icecast relay matched for <b>${escHtml(call)}</b> in current live directory (${nwrAudioState.streams.length} public relays indexed).
      </div>
      <div style="display:flex; gap:5px; flex-wrap:wrap;">
        <button type="button" class="clean-pill-btn" data-ext-url="https://weatherradio.org/" style="border-color:#38bdf8; color:#bae6fd;">📻 Listen at WeatherRadio.org ↗</button>
        <button type="button" class="clean-pill-btn" data-ext-url="https://www.weatherusa.net/radio" style="border-color:#818cf8; color:#c7d2fe;">🎙️ WeatherUSA Audio Map ↗</button>
      </div>
    </div>`;
}

export function bindNwrAudioCardEvents(containerEl) {
  if (!containerEl) return;
  const toggleBtn = containerEl.querySelector("#btn-nwr-audio-toggle");
  const volSlider = containerEl.querySelector("#slider-nwr-audio-vol");
  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      const streamUrl = toggleBtn.getAttribute("data-nwr-url") || "";
      const callsign = toggleBtn.getAttribute("data-nwr-call") || "";
      toggleNwrAudioPlayback({ streamUrl, callsign });
    });
  }
  if (volSlider) {
    volSlider.addEventListener("input", () => {
      nwrAudioState.volume = Math.max(0, Math.min(1, Number(volSlider.value) / 100));
      if (nwrAudioState.audioEl) nwrAudioState.audioEl.volume = nwrAudioState.volume;
    });
  }
}

export function initNwrAudioEngine(deps = {}) {
  nwrAudioState.getAllNwrStations = deps.getAllNwrStations || null;
  nwrAudioState.onStationsMerged = deps.onStationsMerged || null;
  window.__NWR_AUDIO_ENGINE = {
    refreshNwrStreams,
    findNwrStreamForStation,
    stopNwrAudio,
    toggleNwrAudioPlayback,
    getState: () => ({ ...nwrAudioState })
  };
  setTimeout(() => refreshNwrStreams(false), 3500);
  console.log("[NWR AUDIO REV 14.00] Live NOAA Weather Radio public streaming engine initialized.");
}
