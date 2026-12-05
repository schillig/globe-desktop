#!/usr/bin/env python3
"""
scripts/fetch_us_hf_ndb.py

Fetches nationwide 0-30 MHz stations from two official/public datasets:
1. OurAirports / FAA NDB Aviation Beacons (190-535 kHz) across US & Canada.
2. FCC ULS Land Mobile Private (l_LMpriv.zip) active 1.715-30.000 MHz HF &
   Low-Band (25-30 MHz) fixed/base stations across all 50 US states.

Writes a compact JSON catalog to assets/radio/us_hf_ndb_stations.json.
"""

import csv
import datetime
import io
import json
import os
import subprocess
import tempfile
import zipfile

NAVAIDS_URL = "https://davidmegginson.github.io/ourairports-data/navaids.csv"
FCC_ULS_URL = "https://data.fcc.gov/download/pub/uls/complete/l_LMpriv.zip"
FCC_COAST_URL = "https://data.fcc.gov/download/pub/uls/complete/l_coast.zip"
OUT_PATH = os.path.join(os.path.dirname(__file__), "..", "assets", "radio", "us_hf_ndb_stations.json")


def dms_to_dd(deg_s, min_s, sec_s, hem):
    try:
        d = float(deg_s or 0)
        m = float(min_s or 0)
        s = float(sec_s or 0)
    except ValueError:
        return None
    if d == 0 and m == 0 and s == 0:
        return None
    val = d + m / 60.0 + s / 3600.0
    if (hem or "").strip().upper() in ("S", "W"):
        val = -val
    return round(val, 6)


def fetch_ndbs():
    print(f"[GLOBAL 0-30MHz] Fetching worldwide NDB beacons from {NAVAIDS_URL} ...")
    res = subprocess.run(["curl", "-fsSL", "--max-time", "60", NAVAIDS_URL], capture_output=True, text=True, check=True)
    ndbs = []
    seen = set()
    reader = csv.DictReader(io.StringIO(res.stdout))
    for row in reader:
        ntype = (row.get("type") or "").upper()
        if "NDB" not in ntype:
            continue
        country = (row.get("iso_country") or "").upper()
        try:
            khz = float(row.get("frequency_khz") or 0)
            lat = float(row.get("latitude_deg") or "")
            lon = float(row.get("longitude_deg") or "")
        except ValueError:
            continue
        if not (190 <= khz <= 535):
            continue
        ident = (row.get("ident") or "").strip().upper()
        if not ident:
            continue
        key = (ident, int(round(khz)), round(lat, 2), round(lon, 2))
        if key in seen:
            continue
        seen.add(key)
        ndbs.append({
            "callSign": ident,
            "name": (row.get("name") or f"{ident} NDB").strip(),
            "freqMhz": round(khz / 1000.0, 4),
            "freqKhz": int(round(khz)),
            "cat": "HF-NDB",
            "mode": "NDB-LF (CW/MCW)",
            "country": country or "INTL",
            "lat": round(lat, 5),
            "lon": round(lon, 5),
        })
    print(f"[GLOBAL 0-30MHz] Extracted {len(ndbs)} worldwide NDB beacons (190-535 kHz).")
    return ndbs


def fetch_fcc_uls_hf(url, label, min_mhz=1.715):
    with tempfile.NamedTemporaryFile(suffix=".zip", delete=False) as tf:
        tmp_zip = tf.name
    try:
        print(f"[GLOBAL 0-30MHz] Downloading {label} ({url}) ...")
        subprocess.run(["curl", "-fsSL", "-o", tmp_zip, url], check=True)
        with zipfile.ZipFile(tmp_zip, "r") as zf:
            hf_freqs = {}
            with zf.open("FR.dat") as f:
                for raw_line in io.TextIOWrapper(f, encoding="latin-1", errors="replace"):
                    p = raw_line.split("|")
                    if len(p) < 12 or p[0] != "FR":
                        continue
                    try:
                        mhz = float(p[10])
                    except ValueError:
                        continue
                    if min_mhz <= mhz <= 30.0:
                        usi = p[1].strip()
                        loc = p[6].strip() or "1"
                        hf_freqs.setdefault(usi, {}).setdefault(loc, set()).add(round(mhz, 4))

            active_meta = {}
            with zf.open("HD.dat") as f:
                for raw_line in io.TextIOWrapper(f, encoding="latin-1", errors="replace"):
                    p = raw_line.split("|")
                    if len(p) < 7 or p[0] != "HD":
                        continue
                    usi = p[1].strip()
                    if usi not in hf_freqs or p[5].strip().upper() != "A":
                        continue
                    active_meta[usi] = {"callSign": p[4].strip(), "rsc": p[6].strip() or "IG"}

            entities = {}
            with zf.open("EN.dat") as f:
                for raw_line in io.TextIOWrapper(f, encoding="latin-1", errors="replace"):
                    p = raw_line.split("|")
                    if len(p) < 18 or p[0] != "EN":
                        continue
                    usi = p[1].strip()
                    if usi not in active_meta or usi in entities:
                        continue
                    name = p[7].strip() or " ".join(x.strip() for x in p[8:11] if x.strip())
                    entities[usi] = {"licensee": name or active_meta[usi]["callSign"], "city": p[16].strip(), "state": p[17].strip()}

            stations = []
            seen = set()
            with zf.open("LO.dat") as f:
                for raw_line in io.TextIOWrapper(f, encoding="latin-1", errors="replace"):
                    p = raw_line.split("|")
                    if len(p) < 27 or p[0] != "LO":
                        continue
                    usi = p[1].strip()
                    if usi not in active_meta:
                        continue
                    loc = p[6].strip() or "1"
                    fmap = hf_freqs.get(usi, {})
                    freqs = sorted(fmap.get(loc) or set().union(*fmap.values()))
                    if not freqs:
                        continue
                    lat = dms_to_dd(p[19], p[20], p[21], p[22])
                    lon = dms_to_dd(p[23], p[24], p[25], p[26])
                    if lat is None or lon is None or not (-90 <= lat <= 90 and -180 <= lon <= 180):
                        continue
                    call = active_meta[usi]["callSign"]
                    primary = freqs[0]
                    key = (call, round(lat, 2), round(lon, 2))
                    if key in seen:
                        continue
                    seen.add(key)
                    ent = entities.get(usi, {})
                    rsc = active_meta[usi]["rsc"]
                    cat = "HF-UTIL" if primary < 25.0 else "HF-SW"
                    stations.append({
                        "callSign": call,
                        "name": ent.get("licensee", call),
                        "freqMhz": primary,
                        "freqKhz": int(round(primary * 1000)),
                        "freqs": freqs[:12],
                        "cat": cat,
                        "mode": f"{rsc}-MAR" if "coast" in url else (f"{rsc}-LB" if primary >= 25.0 else f"{rsc}-HF"),
                        "city": p[12].strip() or ent.get("city", ""),
                        "state": p[14].strip() or ent.get("state", ""),
                        "country": "US",
                        "lat": round(lat, 5),
                        "lon": round(lon, 5),
                    })
        print(f"[GLOBAL 0-30MHz] Extracted {len(stations)} active {label} stations.")
        return stations
    finally:
        if os.path.exists(tmp_zip):
            os.remove(tmp_zip)


def main():
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    ndbs = fetch_ndbs()
    fcc_hf = fetch_fcc_uls_hf(FCC_ULS_URL, "FCC ULS Land Mobile HF/Low-Band", 1.715)
    fcc_coast = fetch_fcc_uls_hf(FCC_COAST_URL, "FCC ULS Maritime Coast HF", 0.400)
    combined = ndbs + fcc_hf + fcc_coast
    payload = {
        "source": "Worldwide OurAirports/ICAO NDB (190-535 kHz) + FCC ULS Land Mobile & Maritime Coast HF (0.4-30 MHz)",
        "updatedUtc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "ndbCount": len(ndbs),
        "fccHfCount": len(fcc_hf),
        "fccCoastCount": len(fcc_coast),
        "count": len(combined),
        "stations": combined,
    }
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"))
    size_kb = os.path.getsize(OUT_PATH) / 1024.0
    print(f"[GLOBAL 0-30MHz] Saved {len(combined)} total stations to {OUT_PATH} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
