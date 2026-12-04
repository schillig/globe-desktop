#!/usr/bin/env python3
"""
scripts/fetch_fcc_tis.py

Downloads the official FCC ULS Land Mobile Private (l_LMpriv.zip) complete
database, extracts all Active FCC Part 90.242 Travelers' Information Service
(TIS / Highway Advisory Radio) stations (0.530 - 1.710 MHz AM, Public Safety),
and writes a compact JSON catalog to assets/radio/fcc_tis_stations.json.
"""

import datetime
import io
import json
import os
import tempfile
import urllib.request
import zipfile

FCC_ULS_URL = "https://data.fcc.gov/download/pub/uls/complete/l_LMpriv.zip"
OUT_PATH = os.path.join(os.path.dirname(__file__), "..", "assets", "radio", "fcc_tis_stations.json")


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


def main():
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".zip", delete=False) as tf:
        tmp_zip = tf.name

    try:
        print(f"[FCC TIS] Downloading {FCC_ULS_URL} ...")
        import subprocess
        subprocess.run(["curl", "-fsSL", "-o", tmp_zip, FCC_ULS_URL], check=True)
        total = os.path.getsize(tmp_zip)
        print(f"[FCC TIS] Downloaded {total / (1024 * 1024):.1f} MB. Scanning FR.dat for 0.530–1.710 MHz...")

        with zipfile.ZipFile(tmp_zip, "r") as zf:
            # 1. FR.dat: find all (usi, loc_num) with frequency in 0.530..1.710 MHz
            # FR columns (0-indexed): 1=USI, 4=CallSign, 6=LocNum, 10=FreqAssigned(MHz), 15=PowerOutput, 16=PowerERP
            tis_freqs = {}  # usi -> dict(loc_num -> set of freq_khz)
            tis_power = {}  # usi -> max erp/power
            with zf.open("FR.dat") as f:
                for raw_line in io.TextIOWrapper(f, encoding="latin-1", errors="replace"):
                    parts = raw_line.split("|")
                    if len(parts) < 12 or parts[0] != "FR":
                        continue
                    try:
                        freq_mhz = float(parts[10])
                    except ValueError:
                        continue
                    if 0.525 <= freq_mhz <= 1.715:
                        usi = parts[1].strip()
                        loc = parts[6].strip() or "1"
                        khz = int(round(freq_mhz * 1000))
                        tis_freqs.setdefault(usi, {}).setdefault(loc, set()).add(khz)
                        try:
                            pwr = float(parts[16] or parts[15] or 10)
                            if pwr > 0:
                                tis_power[usi] = max(tis_power.get(usi, 0.0), pwr)
                        except (ValueError, IndexError):
                            pass

            print(f"[FCC TIS] Found {len(tis_freqs)} candidate licenses in AM TIS band. Filtering HD.dat...")

            # 2. HD.dat: keep Active ('A') licenses
            # HD columns: 1=USI, 4=CallSign, 5=LicenseStatus, 6=RadioServiceCode
            active_meta = {}
            with zf.open("HD.dat") as f:
                for raw_line in io.TextIOWrapper(f, encoding="latin-1", errors="replace"):
                    parts = raw_line.split("|")
                    if len(parts) < 7 or parts[0] != "HD":
                        continue
                    usi = parts[1].strip()
                    if usi not in tis_freqs:
                        continue
                    status = parts[5].strip().upper()
                    if status != "A":
                        continue
                    active_meta[usi] = {
                        "callSign": parts[4].strip(),
                        "radioServiceCode": parts[6].strip() or "PW",
                    }

            print(f"[FCC TIS] Active TIS licenses: {len(active_meta)}. Reading EN.dat & LO.dat...")

            # 3. EN.dat: licensee name & address
            # EN columns: 1=USI, 7=EntityName, 15=StreetAddress, 16=City, 17=State
            entities = {}
            with zf.open("EN.dat") as f:
                for raw_line in io.TextIOWrapper(f, encoding="latin-1", errors="replace"):
                    parts = raw_line.split("|")
                    if len(parts) < 18 or parts[0] != "EN":
                        continue
                    usi = parts[1].strip()
                    if usi not in active_meta or usi in entities:
                        continue
                    name = parts[7].strip() or " ".join(x.strip() for x in parts[8:11] if x.strip())
                    entities[usi] = {
                        "licensee": name or active_meta[usi]["callSign"],
                        "address": parts[15].strip(),
                        "city": parts[16].strip(),
                        "state": parts[17].strip(),
                    }

            # 4. LO.dat: transmitter coordinates
            # LO columns: 1=USI, 4=CallSign, 5=LocClass, 6=LocNum, 11=Address, 12=City, 13=County, 14=State,
            #             19=LatDeg, 20=LatMin, 21=LatSec, 22=LatDir, 23=LonDeg, 24=LonMin, 25=LonSec, 26=LonDir
            stations = []
            seen_keys = set()
            with zf.open("LO.dat") as f:
                for raw_line in io.TextIOWrapper(f, encoding="latin-1", errors="replace"):
                    parts = raw_line.split("|")
                    if len(parts) < 27 or parts[0] != "LO":
                        continue
                    usi = parts[1].strip()
                    if usi not in active_meta:
                        continue
                    loc_num = parts[6].strip() or "1"
                    freq_map = tis_freqs.get(usi, {})
                    freqs_khz = sorted(freq_map.get(loc_num) or set().union(*freq_map.values()))
                    if not freqs_khz:
                        continue

                    lat = dms_to_dd(parts[19], parts[20], parts[21], parts[22])
                    lon = dms_to_dd(parts[23], parts[24], parts[25], parts[26])
                    if lat is None or lon is None or not (-90 <= lat <= 90 and -180 <= lon <= 180):
                        continue

                    call = active_meta[usi]["callSign"]
                    primary_khz = freqs_khz[0]
                    dedup_key = (call, primary_khz, round(lat, 3), round(lon, 3))
                    if dedup_key in seen_keys:
                        continue
                    seen_keys.add(dedup_key)

                    ent = entities.get(usi, {})
                    city = parts[12].strip() or ent.get("city", "")
                    state = parts[14].strip() or ent.get("state", "")
                    addr = parts[11].strip() or ent.get("address", "")
                    erp = min(50.0, max(1.0, round(tis_power.get(usi, 10.0), 1)))

                    stations.append({
                        "callSign": f"{call} ({primary_khz} TIS)",
                        "rawCall": call,
                        "freqKhz": primary_khz,
                        "freqsKhz": freqs_khz,
                        "licensee": ent.get("licensee", call),
                        "address": addr,
                        "city": city,
                        "state": state,
                        "erpWatts": erp,
                        "rsc": active_meta[usi]["radioServiceCode"],
                        "lat": lat,
                        "lon": lon,
                    })

        stations.sort(key=lambda s: (s["state"], s["city"], s["rawCall"], s["freqKhz"]))
        payload = {
            "source": "FCC ULS Public Safety (l_LMpriv.zip) — Part 90.242 TIS/HAR",
            "updatedUtc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "count": len(stations),
            "stations": stations,
        }
        with open(OUT_PATH, "w", encoding="utf-8") as out_f:
            json.dump(payload, out_f, separators=(",", ":"))
        size_kb = os.path.getsize(OUT_PATH) / 1024.0
        print(f"[FCC TIS] Saved {len(stations)} active US TIS stations to {OUT_PATH} ({size_kb:.1f} KB)")
    finally:
        if os.path.exists(tmp_zip):
            os.remove(tmp_zip)


if __name__ == "__main__":
    main()
