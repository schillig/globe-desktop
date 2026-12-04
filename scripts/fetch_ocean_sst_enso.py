#!/usr/bin/env python3
"""
Module: scripts/fetch_ocean_sst_enso.py
Spawned By: Electron Main Process (`main.js` -> `initRealtimeAssetRefreshDaemon`)
Consumed By: `ocean_currents_engine.js` (`#btn-wx-sst`, `#btn-wx-enso`)

Description:
  Fetches global Sea Surface Temperature (SST), thermal anomaly, and NOAA CPC ENSO status:
    1. NOAA CoastWatch ERDDAP OISST v2.1 NRT Daily Global 0.25° (`sst` + `anom`)
    2. NOAA CoastWatch ERDDAP Coral Reef Watch 5 km Daily Global (`CRW_SST` + `CRW_SSTANOMALY`)
    3. NOAA CPC Weekly Niño 1+2 / 3 / 3.4 / 4 indices (`wksst9120.for`), ONI (`oni.ascii.txt`),
       and ENSO Diagnostic Discussion (`ensodisc.shtml`).

Binary Output Specification:
  - `assets/ocean/ocean_sst_grid.bin`: `SST1` header + 720x360 Int16 (`sst*100`, `anom*100`, `mask*1000`)
  - `assets/ocean/sst_manifest.json` & `assets/ocean/enso_status.json`
"""
import csv
import datetime
import html as html_lib
import io
import json
import math
import re
import struct
import time
import urllib.parse
import urllib.request
from pathlib import Path

OUT_DIR = Path("assets/ocean")
OUT_DIR.mkdir(parents=True, exist_ok=True)
SST_BIN = OUT_DIR / "ocean_sst_grid.bin"
SST_MAN = OUT_DIR / "sst_manifest.json"
ENSO_JSON = OUT_DIR / "enso_status.json"
CUR_BIN = OUT_DIR / "ocean_currents_grid.bin"

W, H = 720, 360
SCALE = 100
MAX_AGE_DAYS = 21
UA = "Globes-Desktop/11.8 (Linux Mint Electron Three.js)"

def http_get_text(url: str, timeout: int = 30) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", errors="replace")

def http_get_json(url: str, timeout: int = 20):
    return json.loads(http_get_text(url, timeout=timeout))

def parse_iso_age_days(ts: str) -> float:
    if not ts:
        return 99999.0
    try:
        dt = datetime.datetime.fromisoformat(ts.strip().replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=datetime.timezone.utc)
        return (datetime.datetime.now(datetime.timezone.utc) - dt).total_seconds() / 86400.0
    except Exception:
        return 99999.0

def lat_lon_to_rc(lat: float, lon: float):
    lon = ((lon + 180.0) % 360.0) - 180.0
    c = int(round((lon + 180.0) / 360.0 * (W - 1)))
    r = int(round((lat + 90.0) / 180.0 * (H - 1)))
    return max(0, min(H - 1, r)), max(0, min(W - 1, c))

def bilinear_sample(arr, m_arr, lat: float, lon: float):
    lon = ((lon + 180.0) % 360.0) - 180.0
    fx = (lon + 180.0) / 360.0 * W
    fy = (lat + 90.0) / 180.0 * (H - 1)
    x0 = int(math.floor(fx)) % W
    x1 = (x0 + 1) % W
    y0 = max(0, min(H - 1, int(math.floor(fy))))
    y1 = max(0, min(H - 1, y0 + 1))
    tx = fx - math.floor(fx)
    ty = fy - y0
    w00, w10, w01, w11 = (1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty
    i00, i10, i01, i11 = y0 * W + x0, y0 * W + x1, y1 * W + x0, y1 * W + x1
    m = m_arr[i00] * w00 + m_arr[i10] * w10 + m_arr[i01] * w01 + m_arr[i11] * w11
    if m < 0.25:
        return 0.0, 0.0
    val = (arr[i00] * w00 + arr[i10] * w10 + arr[i01] * w01 + arr[i11] * w11) / m
    return val, m

def fill_small_gaps(sst_arr, anom_arr, m_arr, passes: int = 1):
    for _ in range(passes):
        s_next, a_next, m_next = sst_arr[:], anom_arr[:], m_arr[:]
        for r in range(1, H - 1):
            row_off = r * W
            for c in range(W):
                idx = row_off + c
                if m_arr[idx] > 0.5:
                    continue
                ss = sa = cnt = 0.0
                for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    ni = (r + dr) * W + ((c + dc) % W)
                    if m_arr[ni] > 0.5:
                        ss += sst_arr[ni]; sa += anom_arr[ni]; cnt += 1.0
                if cnt >= 2.0:
                    s_next[idx], a_next[idx], m_next[idx] = ss / cnt, sa / cnt, 1.0
        sst_arr[:], anom_arr[:], m_arr[:] = s_next, a_next, m_next

def fetch_erddap_sst_dataset(base_url: str, did: str, sst_var: str, anom_var: str, label: str):
    info = http_get_json(f"{base_url}/info/{did}/index.json", timeout=15)
    rows = info["table"]["rows"]
    dims = []
    g_attrs = {}
    vars_avail = set()
    for r_type, v_name, a_name, _dt, val in rows:
        if r_type == "dimension":
            dims.append((v_name, str(val)))
        elif r_type == "variable":
            vars_avail.add(v_name)
        elif r_type == "attribute" and v_name == "NC_GLOBAL":
            g_attrs[a_name] = str(val)

    t_end = g_attrs.get("time_coverage_end", "")
    age = parse_iso_age_days(t_end)
    if age > MAX_AGE_DAYS:
        raise RuntimeError(f"{did} stale (t_end={t_end}, age={age:.1f}d)")
    if sst_var not in vars_avail:
        raise RuntimeError(f"{did} missing {sst_var}")
    has_anom = bool(anom_var and anom_var in vars_avail)

    dim_names = [d[0] for d in dims]
    slices = []
    for d_name, d_val in dims:
        if d_name == "time":
            slices.append("[(last)]")
        elif d_name in ("zlev", "depth", "altitude", "lev"):
            slices.append("[0]")
        elif d_name == "latitude":
            m_n = re.search(r"nValues=(\d+)", d_val)
            n_lat = int(m_n.group(1)) if m_n else 720
            st_lat = max(1, round(n_lat / 360))
            slices.append(f"[0:{st_lat}:last]")
        elif d_name == "longitude":
            m_n = re.search(r"nValues=(\d+)", d_val)
            n_lon = int(m_n.group(1)) if m_n else 1440
            st_lon = max(1, round(n_lon / 720))
            slices.append(f"[0:{st_lon}:last]")
        else:
            slices.append("[0]")

    sl = "".join(slices)
    q_vars = f"{sst_var}{sl},{anom_var}{sl}" if has_anom else f"{sst_var}{sl}"
    q_url = f"{base_url}/griddap/{did}.csv0?{q_vars}"
    print(f"[SST FETCH] Trying {label} ({did}, t_end={t_end}, age={age:.1f}d)...")
    t0 = time.time()
    txt = http_get_text(q_url, timeout=45)

    lat_col = dim_names.index("latitude")
    lon_col = dim_names.index("longitude")
    s_col = len(dim_names)
    a_col = len(dim_names) + 1 if has_anom else -1

    s_sum = [0.0] * (W * H)
    a_sum = [0.0] * (W * H)
    cnt = [0] * (W * H)
    valid_pts = 0
    obs_time = t_end

    for row in csv.reader(io.StringIO(txt)):
        if len(row) <= s_col:
            continue
        try:
            lat = float(row[lat_col])
            lon = float(row[lon_col])
            sst = float(row[s_col])
            anom = float(row[a_col]) if (a_col >= 0 and len(row) > a_col) else float("nan")
        except ValueError:
            continue
        if math.isnan(sst):
            continue
        if sst > 150.0:  # Kelvin -> Celsius guard
            sst -= 273.15
        if sst < -3.0 or sst > 42.0:
            continue
        if math.isnan(anom) or abs(anom) > 15.0:
            # Zonal climatology baseline fallback only if dataset lacks anomaly band
            clim = 27.2 * (math.cos(math.radians(lat)) ** 1.55) - 1.2
            anom = sst - clim
        r, c = lat_lon_to_rc(lat, lon)
        idx = r * W + c
        s_sum[idx] += sst
        a_sum[idx] += anom
        cnt[idx] += 1
        valid_pts += 1

    if valid_pts < 40000:
        raise RuntimeError(f"{did} returned too few valid SST points ({valid_pts})")

    sst_arr = [s_sum[i] / cnt[i] if cnt[i] else 0.0 for i in range(W * H)]
    anom_arr = [a_sum[i] / cnt[i] if cnt[i] else 0.0 for i in range(W * H)]
    m_arr = [1.0 if cnt[i] else 0.0 for i in range(W * H)]
    fill_small_gaps(sst_arr, anom_arr, m_arr, passes=1)
    print(f"[SST FETCH] SUCCESS: {label} ({valid_pts:,} live points, hasAnom={has_anom}) in {time.time()-t0:.1f}s")
    return sst_arr, anom_arr, m_arr, {
        "source": f"{label} ({did})",
        "shortSource": label,
        "datasetId": did,
        "hasNativeAnomaly": has_anom,
        "datasetTimeUtc": obs_time,
        "validOceanPoints": valid_pts
    }

def fetch_live_sst_grid():
    targets = [
        ("https://coastwatch.pfeg.noaa.gov/erddap", "ncdcOisst21NrtAgg", "sst", "anom", "NOAA OISST v2.1 NRT"),
        ("https://coastwatch.pfeg.noaa.gov/erddap", "NOAA_DHW", "CRW_SST", "CRW_SSTANOMALY", "NOAA CRW 5km SST"),
        ("https://coastwatch.noaa.gov/erddap", "noaacwBLENDEDsstDaily", "analysed_sst", "", "NOAA STAR Blended SST"),
        ("https://coastwatch.noaa.gov/erddap", "noaacwLEOACSPOSSTL3SnrtCDaily", "sea_surface_temperature", "", "NOAA ACSPO LEO SST"),
    ]
    errors = []
    for base, did, sv, av, lbl in targets:
        try:
            return fetch_erddap_sst_dataset(base, did, sv, av, lbl)
        except Exception as e:
            print(f"[SST FETCH] {did} skipped: {e}")
            errors.append(f"{did}: {e}")

    # Dynamic search fallback on NOAA CoastWatch STAR ERDDAP
    try:
        js = http_get_json("https://coastwatch.noaa.gov/erddap/search/index.json?page=1&itemsPerPage=15&searchFor=global+daily+sea+surface+temperature", timeout=15)
        cols = js["table"]["columnNames"]
        id_i, gd_i = cols.index("Dataset ID"), cols.index("griddap")
        for row in js["table"]["rows"]:
            if not row[gd_i]:
                continue
            did = row[id_i]
            for sv in ("analysed_sst", "sea_surface_temperature", "sst", "CRW_SST"):
                try:
                    return fetch_erddap_sst_dataset("https://coastwatch.noaa.gov/erddap", did, sv, "anom", f"NOAA STAR {did[:16]}")
                except Exception:
                    pass
    except Exception as e:
        errors.append(f"dynamic_star: {e}")

    raise RuntimeError("All live SST ERDDAP sources failed: " + "; ".join(errors))

def compute_nino_box_stats(sst_arr, anom_arr, m_arr, lat_min, lat_max, lon_min, lon_max):
    ss = sa = cnt = 0.0
    for r in range(H):
        lat = -90.0 + (r / (H - 1)) * 180.0
        if lat < lat_min or lat > lat_max:
            continue
        for c in range(W):
            lon = -180.0 + (c / W) * 360.0
            if lon < lon_min or lon > lon_max:
                continue
            idx = r * W + c
            if m_arr[idx] > 0.5:
                ss += sst_arr[idx]; sa += anom_arr[idx]; cnt += 1.0
    if cnt < 1:
        return None
    return {"sstC": round(ss / cnt, 2), "anomC": round(sa / cnt, 2), "cells": int(cnt)}

def classify_enso(nino34_anom: float, oni_val: float = None):
    ref = oni_val if oni_val is not None else nino34_anom
    if ref >= 2.0 or nino34_anom >= 2.0:
        return "EL_NINO", "EL NIÑO", "Very Strong"
    if ref >= 1.5:
        return "EL_NINO", "EL NIÑO", "Strong"
    if ref >= 1.0:
        return "EL_NINO", "EL NIÑO", "Moderate"
    if ref >= 0.5:
        return "EL_NINO", "EL NIÑO", "Weak"
    if ref <= -2.0 or nino34_anom <= -2.0:
        return "LA_NINA", "LA NIÑA", "Very Strong"
    if ref <= -1.5:
        return "LA_NINA", "LA NIÑA", "Strong"
    if ref <= -1.0:
        return "LA_NINA", "LA NIÑA", "Moderate"
    if ref <= -0.5:
        return "LA_NINA", "LA NIÑA", "Weak"
    return "NEUTRAL", "ENSO-NEUTRAL", "Neutral"

def fetch_live_cpc_enso(grid_nino34=None):
    print("[ENSO FETCH] Querying live NOAA CPC weekly Niño indices, ONI & Diagnostic Discussion...")
    enso = {
        "rev": "11.8",
        "fetchedUtc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "NOAA Climate Prediction Center (CPC / NCEP)",
        "advisoryStatus": "",
        "synopsis": "",
        "discussionDate": "",
        "weeklyDate": "",
        "nino12": None,
        "nino3": None,
        "nino34": None,
        "nino4": None,
        "oni": None,
        "weeklyHistory": [],
        "gridNino34": grid_nino34
    }

    # 1. NOAA CPC Weekly Niño 1+2, 3, 3.4, 4 SST & Anomalies (wksst9120.for)
    try:
        txt = http_get_text("https://www.cpc.ncep.noaa.gov/data/indices/wksst9120.for", timeout=20)
        parsed_rows = []
        for line in txt.splitlines():
            m = re.match(
                r"^\s*(\d{2}[A-Z]{3}\d{4})\s+"
                r"(-?\d+\.\d+)\s*(-?\d+\.\d+)\s+"
                r"(-?\d+\.\d+)\s*(-?\d+\.\d+)\s+"
                r"(-?\d+\.\d+)\s*(-?\d+\.\d+)\s+"
                r"(-?\d+\.\d+)\s*(-?\d+\.\d+)",
                line
            )
            if m:
                parsed_rows.append({
                    "date": m.group(1),
                    "nino12": {"sstC": float(m.group(2)), "anomC": float(m.group(3))},
                    "nino3":  {"sstC": float(m.group(4)), "anomC": float(m.group(5))},
                    "nino34": {"sstC": float(m.group(6)), "anomC": float(m.group(7))},
                    "nino4":  {"sstC": float(m.group(8)), "anomC": float(m.group(9))}
                })
        if parsed_rows:
            latest = parsed_rows[-1]
            enso["weeklyDate"] = latest["date"]
            enso["nino12"] = latest["nino12"]
            enso["nino3"]  = latest["nino3"]
            enso["nino34"] = latest["nino34"]
            enso["nino4"]  = latest["nino4"]
            enso["weeklyHistory"] = [
                {"date": r["date"], "anomC": r["nino34"]["anomC"]}
                for r in parsed_rows[-12:]
            ]
            print(f"[ENSO FETCH] CPC wksst9120 OK ({latest['date']}): Niño3.4={latest['nino34']['anomC']:+.2f}°C, Niño1+2={latest['nino12']['anomC']:+.2f}°C")
    except Exception as e:
        print(f"[ENSO FETCH] wksst9120 skipped: {e}")

    # 2. NOAA CPC Official 3-Month ONI (oni.ascii.txt)
    try:
        txt = http_get_text("https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt", timeout=20)
        oni_rows = []
        for line in txt.splitlines():
            parts = line.split()
            if len(parts) >= 4 and parts[1].isdigit():
                try:
                    oni_rows.append({"season": parts[0], "year": int(parts[1]), "totalC": float(parts[2]), "anomC": float(parts[3])})
                except ValueError:
                    pass
        if oni_rows:
            enso["oni"] = oni_rows[-1]
            print(f"[ENSO FETCH] CPC ONI OK ({enso['oni']['season']} {enso['oni']['year']}): {enso['oni']['anomC']:+.2f}°C")
    except Exception as e:
        print(f"[ENSO FETCH] oni.ascii.txt skipped: {e}")

    # 3. NOAA CPC ENSO Diagnostic Discussion (Official Alert System Status & Synopsis)
    try:
        raw_html = http_get_text("https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso_advisory/ensodisc.shtml", timeout=20)
        plain = html_lib.unescape(re.sub(r"<[^>]+>", " ", raw_html))
        plain = re.sub(r"\s+", " ", plain)
        m_status = re.search(r"ENSO Alert System Status:\s*([A-Za-zñÑ\-\s]+?)(?:\s+Synopsis:|\s{2,}|\.)", plain)
        if m_status:
            enso["advisoryStatus"] = m_status.group(1).strip()
        m_syn = re.search(r"Synopsis:\s*(.+?\.)(?:\s+[A-Z]|\s*$)", plain)
        if m_syn:
            enso["synopsis"] = m_syn.group(1).strip()[:260]
        m_dt = re.search(r"(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d)", plain)
        if m_dt:
            enso["discussionDate"] = m_dt.group(1).strip()
        print(f"[ENSO FETCH] CPC Discussion OK ({enso['discussionDate']}): {enso['advisoryStatus']}")
    except Exception as e:
        print(f"[ENSO FETCH] ensodisc.shtml skipped: {e}")

    # Derive headline classification from live CPC or live SST grid Niño 3.4
    n34_val = (
        enso["nino34"]["anomC"] if enso["nino34"] else
        (grid_nino34["anomC"] if grid_nino34 else 0.0)
    )
    oni_val = enso["oni"]["anomC"] if enso["oni"] else None
    phase_code, phase_label, strength = classify_enso(n34_val, oni_val)

    enso["phaseCode"] = phase_code
    enso["phaseLabel"] = phase_label
    enso["strength"] = strength
    if not enso["advisoryStatus"]:
        enso["advisoryStatus"] = f"{phase_label} ({strength})"
    if not enso["synopsis"]:
        enso["synopsis"] = (
            f"Equatorial Pacific Niño 3.4 SST anomaly at {n34_val:+.2f}°C "
            f"({'above' if n34_val >= 0.5 else 'below' if n34_val <= -0.5 else 'near'} 1991–2020 baseline)."
        )
    return enso

def main():
    sst_arr, anom_arr, m_arr, meta = fetch_live_sst_grid()

    # Pack SST1 binary grid: 16-byte header + (sst*100, anom*100, mask*1000) Int16
    buf = bytearray(16 + W * H * 6)
    struct.pack_into("<4I", buf, 0, 0x53535431, W, H, SCALE)
    off = 16
    ocean_cells = 0
    min_c, max_c = 99.0, -99.0
    min_a, max_a = 99.0, -99.0
    for i in range(W * H):
        m = 1000 if m_arr[i] > 0.5 else 0
        if m:
            ocean_cells += 1
            sc = max(-4.0, min(40.0, sst_arr[i]))
            ac = max(-10.0, min(10.0, anom_arr[i]))
            if sc < min_c: min_c = sc
            if sc > max_c: max_c = sc
            if ac < min_a: min_a = ac
            if ac > max_a: max_a = ac
            sq = int(round(sc * SCALE))
            aq = int(round(ac * SCALE))
        else:
            sq = aq = 0
        struct.pack_into("<3h", buf, off, sq, aq, m)
        off += 6

    SST_BIN.write_bytes(buf)
    meta.update({
        "rev": "11.8",
        "width": W,
        "height": H,
        "scale": SCALE,
        "oceanCells": ocean_cells,
        "minTempC": round(min_c, 2),
        "maxTempC": round(max_c, 2),
        "minAnomC": round(min_a, 2),
        "maxAnomC": round(max_a, 2),
        "fetchedUtc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    })
    SST_MAN.write_text(json.dumps(meta, indent=2), encoding="utf-8")

    # Compute live Niño 3.4 box average directly from the fetched SST grid & combine with NOAA CPC
    grid_n34 = compute_nino_box_stats(sst_arr, anom_arr, m_arr, -5.0, 5.0, -170.0, -120.0)
    enso = fetch_live_cpc_enso(grid_n34)
    ENSO_JSON.write_text(json.dumps(enso, indent=2), encoding="utf-8")

    print(f"\n[OK] Saved {SST_BIN} ({len(buf):,} bytes) | oceanCells={ocean_cells:,}/{W*H:,} | range={min_c:.1f}..{max_c:.1f}°C | t={meta['datasetTimeUtc']}")
    print(f"[OK] Saved {ENSO_JSON} | Phase={enso['phaseLabel']} ({enso['strength']}) | Advisory='{enso['advisoryStatus']}'")
    print("=== [DIAG] Live Sea Surface Temperature & ENSO Probes ===")
    probes = [
        ("Niño 3.4 Core (Eq. Pacific)",  0.0, -145.0),
        ("Gulf Stream (Cape Hatteras)", 35.5,  -74.5),
        ("Kuroshio (South of Japan)",   32.5,  135.5),
        ("North Atlantic (Iceland S.)", 55.0,  -30.0),
        ("Southern Ocean (ACC)",       -55.0,    0.0),
        ("Land Mask Check (Ohio, US)",  41.25, -81.25),
    ]
    for lbl, pla, plo in probes:
        sc, m = bilinear_sample(sst_arr, m_arr, pla, plo)
        ac, _ = bilinear_sample(anom_arr, m_arr, pla, plo)
        sf = sc * 9.0 / 5.0 + 32.0
        print(f"  {lbl:30s} | mask={m:.2f} | SST={sc:+5.2f}°C ({sf:5.1f}°F) | Anom={ac:+5.2f}°C")

if __name__ == "__main__":
    main()
