/**
 * @file station_links_engine.js
 * @module StationLinksEngine
 * @description
 * Resolves official broadcaster websites, station stream/directory pages,
 * and FCC/regulatory/SW reference URLs for AM, FM, Shortwave/HF, Longwave,
 * TV, TIS, NOAA Weather Radio (NWR), Ham, and ULS radio stations.
 */

function escHtml(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeSafeUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(s)) return `https://${s}`;
  return "";
}

const KNOWN_SW_BROADCASTER_URLS = [
  { rx: /\bBBC\b/i, url: "https://www.bbc.co.uk/worldserviceradio", label: "BBC World Service" },
  { rx: /\bWRMI\b/i, url: "https://www.wrmi.net/", label: "WRMI Radio Miami Int'l" },
  { rx: /\bWWCR\b/i, url: "https://www.wwcr.com/", label: "WWCR Nashville" },
  { rx: /\bWTWW\b/i, url: "https://wtww.us/", label: "WTWW Shortwave" },
  { rx: /\bWBCQ\b/i, url: "https://wbcq.com/", label: "WBCQ The Planet" },
  { rx: /\bWEWN\b/i, url: "https://www.ewtn.com/radio/shortwave", label: "EWTN / WEWN Shortwave" },
  { rx: /\bWWV\b|\bWWVH\b|\bWWVB\b/i, url: "https://www.nist.gov/pml/time-and-frequency-division/time-distribution/radio-station-wwv", label: "NIST WWV Time Signal" },
  { rx: /\bCHU\b/i, url: "https://nrc.canada.ca/en/certifications-evaluations-standards/canadas-official-time/nrc-shortwave-station-chu", label: "NRC Canada CHU Time" },
  { rx: /\bVOA\b|VOICE OF AMERICA/i, url: "https://www.voanews.com/", label: "Voice of America" },
  { rx: /\bRFI\b|FRANCE INT/i, url: "https://www.rfi.fr/en/", label: "RFI International" },
  { rx: /\bNHK\b|JAPAN/i, url: "https://www3.nhk.or.jp/nhkworld/en/radio/", label: "NHK World-Japan Radio" },
  { rx: /\bKBS\b|KOREA/i, url: "https://world.kbs.co.kr/service/index.htm?lang=e", label: "KBS World Radio" },
  { rx: /\bCRI\b|CHINA RADIO/i, url: "https://english.cri.cn/", label: "China Radio Int'l" },
  { rx: /\bRNZ\b|NEW ZEALAND/i, url: "https://www.rnz.co.nz/international/listen", label: "RNZ Pacific" },
  { rx: /\bCFRX\b|CFRB/i, url: "https://www.iheart.com/live/newstalk-1010-4962/", label: "CFRX / Newstalk 1010" },
  { rx: /\bKVOH\b/i, url: "https://www.kvoh.net/", label: "KVOH Voice of Hope" },
  { rx: /\bKNLS\b/i, url: "https://www.knls.org/", label: "KNLS New Life Station" }
];

export function getStationLinks(st) {
  if (!st || typeof st !== "object") return { primaryUrl: "", primaryLabel: "", links: [] };
  const links = [];
  const seenUrls = new Set();
  const pushLink = (label, rawUrl, color = "#38bdf8") => {
    const url = sanitizeSafeUrl(rawUrl);
    if (!url || seenUrls.has(url)) return;
    seenUrls.add(url);
    links.push({ label, url, color });
  };

  const svc = String(st.service || "").toUpperCase();
  const callRaw = String(st.callSign || st.call || st.station || "").trim().toUpperCase();
  const cleanCall = callRaw.replace(/[^A-Z0-9-]/g, "");

  // Explicit URL attached to station metadata
  pushLink("🌐 Official Station Site", st.url || st.homepage || st.website || st.webUrl, "#34d399");

  if (svc === "AM" || svc === "FM" || svc === "TV" || svc === "TIS" || svc === "LW") {
    const rlSuffix = svc === "FM" ? "-FM" : svc === "AM" || svc === "TIS" ? "-AM" : "";
    if (cleanCall && (svc === "AM" || svc === "FM" || svc === "TIS")) {
      pushLink(`🌐 Station Info (${cleanCall})`, `https://radio-locator.com/info/${encodeURIComponent(cleanCall + rlSuffix)}`, "#38bdf8");
      pushLink("📜 FCCdata Record", `https://fccdata.org/?call=${encodeURIComponent(cleanCall)}`, "#fde68a");
    } else if (cleanCall && svc === "TV") {
      pushLink(`📺 TV Station (${cleanCall})`, `https://fccdata.org/?call=${encodeURIComponent(cleanCall)}`, "#a5f3fc");
    }
    if (svc === "LW" || svc === "AM" || svc === "FM") {
      const q = encodeURIComponent([cleanCall, st.city, st.state, svc === "AM" ? "radio live" : "radio station"].filter(Boolean).join(" "));
      pushLink("🔎 Search Broadcaster Website", `https://duckduckgo.com/?q=${q}`, "#cbd5e1");
    }
  } else if (svc === "HF" || svc === "SHORTWAVE" || svc === "EIBI" || svc === "VLF" || svc === "NDB" || Number(st.freqKhz) > 0) {
    const nameBlob = `${st.station || ""} ${st.callSign || ""} ${st.notes || ""}`;
    for (const entry of KNOWN_SW_BROADCASTER_URLS) {
      if (entry.rx.test(nameBlob)) {
        pushLink(`🌐 ${entry.label}`, entry.url, "#34d399");
        break;
      }
    }
    const freqKhz = Number(st.freqKhz) || (Number(st.freqMhz) ? Math.round(Number(st.freqMhz) * 1000) : 0);
    if (freqKhz > 0) {
      pushLink(`📡 Short-Wave.info (${freqKhz} kHz)`, `https://www.short-wave.info/index.php?freq=${encodeURIComponent(String(freqKhz))}`, "#7dd3fc");
      pushLink("🗓️ EiBi Schedule DB", "https://www.eibispace.de/", "#a7f3d0");
    }
    if (!links.length && (st.station || cleanCall)) {
      const q = encodeURIComponent(`${st.station || cleanCall} shortwave radio`);
      pushLink("🔎 Broadcaster Lookup", `https://duckduckgo.com/?q=${q}`, "#cbd5e1");
    }
  } else if (svc === "NWR") {
    if (cleanCall) {
      pushLink(`⛈️ NWS NWR Listing (${cleanCall})`, `https://www.weather.gov/nwr/station_listing`, "#818cf8");
    }
    pushLink("📻 WeatherRadio.org Directory", "https://weatherradio.org/", "#38bdf8");
    pushLink("🎙️ WeatherUSA Radio Map", "https://www.weatherusa.net/radio", "#94a3b8");
  } else if (svc === "HAM") {
    if (cleanCall) {
      pushLink(`📻 QRZ Lookup (${cleanCall})`, `https://www.qrz.com/db/${encodeURIComponent(cleanCall)}`, "#c084fc");
      pushLink("📡 RepeaterBook Search", `https://www.repeaterbook.com/repeaters/callResult.php?call=${encodeURIComponent(cleanCall)}`, "#a5f3fc");
    }
  } else if (svc === "UBERSDR") {
    if (st.url) pushLink("🌐 Open Web SDR Receiver", st.url, "#2dd4bf");
  }

  return {
    primaryUrl: links[0]?.url || "",
    primaryLabel: links[0]?.label || "",
    links: links.slice(0, 4)
  };
}

export function renderStationLinksHtml(st) {
  const info = getStationLinks(st);
  if (!info.links.length) return "";
  const btns = info.links.map((l) =>
    `<button type="button" class="clean-pill-btn" data-ext-url="${escHtml(l.url)}" style="border-color:${escHtml(l.color)}; color:${escHtml(l.color)}; padding:3px 8px; font-size:9.8px;" title="Open ${escHtml(l.url)} in browser">${escHtml(l.label)} ↗</button>`
  ).join("");
  return `<div style="display:flex; flex-wrap:wrap; gap:5px; margin-top:7px; padding-top:6px; border-top:1px solid rgba(148,163,184,0.22);">${btns}</div>`;
}

export function renderTooltipLinkHintHtml(st) {
  const info = getStationLinks(st);
  if (!info.primaryUrl) return "";
  let host = info.primaryUrl;
  try { host = new URL(info.primaryUrl).hostname.replace(/^www\./, ""); } catch (_e) {}
  return `<div style="margin-top:4px; font-size:9.5px; color:#7dd3fc;">🔗 ${escHtml(info.primaryLabel)} (${escHtml(host)})</div>`;
}
