#!/usr/bin/env python3
"""
scripts/fetch_fcc_tv.py

Fetches all licensed US Digital TV stations (Full-Power DTV, Class A DCA, and
Low-Power LPTV) from the official FCC TV Broadcast Query API (transition.fcc.gov/fcc-bin/tvq)
for RF Channels 2-36 and writes a compact JSON catalog to assets/radio/fcc_tv_stations.json.
"""

import datetime
import json
import os
import subprocess

OUT_PATH = os.path.join(os.path.dirname(__file__), "..", "assets", "radio", "fcc_tv_stations.json")
SERVICES = ["DT", "DC", "LD"]


def rf_channel_to_mhz(ch):
    if 2 <= ch <= 4:
        return round(54.0 + (ch - 2) * 6.0 + 3.0, 1)
    if 5 <= ch <= 6:
        return round(76.0 + (ch - 5) * 6.0 + 3.0, 1)
    if 7 <= ch <= 13:
        return round(174.0 + (ch - 7) * 6.0 + 3.0, 1)
    if 14 <= ch <= 36:
        return round(470.0 + (ch - 14) * 6.0 + 3.0, 1)
    return 0.0


def dms_to_dd(hem, d_s, m_s, s_s):
    try:
        d = float(d_s or 0)
        m = float(m_s or 0)
        s = float(s_s or 0)
    except ValueError:
        return None
    if d == 0 and m == 0 and s == 0:
        return None
    val = d + m / 60.0 + s / 3600.0
    if (hem or "").strip().upper() in ("S", "W"):
        val = -val
    return round(val, 6)


def parse_kw(raw):
    try:
        tok = (raw or "").replace("kW", "").strip().split()[0]
        v = float(tok)
        return round(v, 2) if v > 0 else 1.0
    except Exception:
        return 1.0


def main():
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    stations = []
    seen = set()

    for serv in SERVICES:
        url = f"https://transition.fcc.gov/fcc-bin/tvq?list=4&serv={serv}&status=3"
        print(f"[FCC TV] Fetching {url} ...")
        res = subprocess.run(["curl", "-fsSL", "--max-time", "90", url], capture_output=True, text=True, check=True)
        for line in res.stdout.splitlines():
            if not line.startswith("|"):
                continue
            p = line.split("|")
            if len(p) < 39:
                continue
            call = p[1].strip()
            if not call or call == "-":
                continue
            try:
                rf_ch = int(p[4].strip())
            except ValueError:
                continue
            if rf_ch < 2 or rf_ch > 36:
                continue
            lat = dms_to_dd(p[19], p[20], p[21], p[22])
            lon = dms_to_dd(p[23], p[24], p[25], p[26])
            if lat is None or lon is None or not (-90 <= lat <= 90 and -180 <= lon <= 180):
                continue

            key = (call, rf_ch, round(lat, 3), round(lon, 3))
            if key in seen:
                continue
            seen.add(key)

            vch = p[38].strip()
            erp_kw = parse_kw(p[14])
            try:
                haat = round(float(p[16].strip()), 1)
            except ValueError:
                haat = 100.0

            stations.append({
                "callSign": call,
                "tvClass": p[3].strip() or serv,
                "rfChannel": rf_ch,
                "virtualChannel": vch if vch and vch != "-" else str(rf_ch),
                "freqMhz": rf_channel_to_mhz(rf_ch),
                "dir": p[5].strip() or "ND",
                "city": p[10].strip(),
                "state": p[11].strip(),
                "country": p[12].strip() or "US",
                "erpKw": erp_kw,
                "haatMeters": haat,
                "facId": p[18].strip(),
                "licensee": p[27].strip() or call,
                "lat": lat,
                "lon": lon,
            })

    stations.sort(key=lambda s: (s["state"], s["city"], s["rfChannel"], s["callSign"]))
    payload = {
        "source": "FCC TV Broadcast Query (DTV / Class A / LPTV — RF Ch 2–36)",
        "updatedUtc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "count": len(stations),
        "stations": stations,
    }
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"))
    size_kb = os.path.getsize(OUT_PATH) / 1024.0
    print(f"[FCC TV] Saved {len(stations)} licensed US TV stations to {OUT_PATH} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
