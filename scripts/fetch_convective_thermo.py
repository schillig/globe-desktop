#!/usr/bin/env python3
"""
Module: scripts/fetch_convective_thermo.py
Spawned By: Electron Main Process (`main.js` -> `initRealtimeAssetRefreshDaemon`)
Consumed By: `severe_tropical_engine.js` (`#btn-wx-conv`)

Description:
  Fetches global multi-level convective thermodynamics & wind shear from Open-Meteo
  (GFS/HRRR blend, zero API keys):
    - Surface-Based / Mixed-Layer CAPE (J/kg)
    - Convective Inhibition CIN (J/kg)
    - 0-6 km Bulk Wind Shear (kt, 500 hPa - 10 m)
    - 0-1 km Storm-Relative Helicity SRH (m^2/s^2, Bunkers storm motion)
    - Significant Tornado Parameter STP (dimensionless, hemisphere-normalized)

Binary Output Specification:
  - `assets/weather/convective_grid.bin`: `CNV1` 4-byte magic + little-endian header + 180x91x5 Int16
  - `assets/weather/convective_manifest.json`: Upstream model run & fetch UTC metadata
"""
import datetime
import json
import math
import struct
import time
import urllib.error
import urllib.request
from pathlib import Path

OUT_DIR = Path("assets/weather")
OUT_DIR.mkdir(parents=True, exist_ok=True)
BIN_PATH = OUT_DIR / "convective_grid.bin"
MAN_PATH = OUT_DIR / "convective_manifest.json"

W, H = 180, 91  # 2.0° global grid
MS_TO_KT = 1.943844
UA = "Globes-Desktop/12.1 (Linux Mint Electron Three.js)"

def http_get_json(url: str, timeout: int = 30):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", errors="replace"))

def wind_to_uv(spd_ms: float, dir_from_deg: float):
    r = math.radians(dir_from_deg)
    return -spd_ms * math.sin(r), -spd_ms * math.cos(r)

def compute_srh01_and_stp(lat, cape, cin, u0, v0, u925, v925, u850, v850, u500, v500):
    # 0-6 km bulk wind shear vector (m/s & kt)
    du6, dv6 = (u500 - u0), (v500 - v0)
    shr6_ms = math.hypot(du6, dv6)
    shr6_kt = shr6_ms * MS_TO_KT

    # Bunkers (2000) deviant supercell motion (right-mover in NH, left-mover in SH)
    u_mean = 0.25 * (u0 + u925 + u850 + u500)
    v_mean = 0.25 * (v0 + v925 + v850 + v500)
    hemi = 1.0 if lat >= 0.0 else -1.0
    if shr6_ms > 1.0:
        # Rotate 0-6 km shear vector 90 deg right (NH) or left (SH) and scale by 7.5 m/s
        cx = u_mean + hemi * 7.5 * (dv6 / shr6_ms)
        cy = v_mean - hemi * 7.5 * (du6 / shr6_ms)
    else:
        cx, cy = u_mean, v_mean

    # 0-1 km SRH via trapezoidal storm-relative cross-product: 10m -> 925 hPa (~750m) -> 850 hPa (~1.5km, scaled to 1km)
    sr0x, sr0y = u0 - cx, v0 - cy
    sr1x, sr1y = u925 - cx, v925 - cy
    sr2x, sr2y = 0.65 * u925 + 0.35 * u850 - cx, 0.65 * v925 + 0.35 * v850 - cy
    srh_raw = ((sr0x * sr1y - sr0y * sr1x) + (sr1x * sr2y - sr1y * sr2x)) * (-hemi)
    srh01 = max(0.0, min(900.0, srh_raw))

    # Significant Tornado Parameter (fixed-layer approximation)
    if cape < 100.0 or shr6_ms < 12.5 or cin < -200.0:
        stp = 0.0
    else:
        shr_term = min(1.5, shr6_ms / 20.0)
        cin_term = 1.0 if cin >= -50.0 else max(0.0, (200.0 + cin) / 150.0)
        stp = (cape / 1500.0) * (srh01 / 150.0) * shr_term * cin_term
        stp = max(0.0, min(15.0, stp))
    return shr6_kt, srh01, stp

def smooth_grid_2d(arr, passes=1):
    cur = list(arr)
    tmp = [0.0] * (W * H)
    for _ in range(passes):
        for r in range(H):
            ro = r * W
            for c in range(W):
                tmp[ro + c] = 0.25 * cur[ro + (c - 1) % W] + 0.5 * cur[ro + c] + 0.25 * cur[ro + (c + 1) % W]
        for r in range(H):
            rm = max(0, r - 1) * W
            r0 = r * W
            rp = min(H - 1, r + 1) * W
            for c in range(W):
                cur[r0 + c] = 0.25 * tmp[rm + c] + 0.5 * tmp[r0 + c] + 0.25 * tmp[rp + c]
    return cur

def fetch_open_meteo_convective():
    print("[CONVECTIVE FETCH] Pulling Live Global CAPE, CIN, 0-6km Shear, 0-1km SRH & STP...")
    t0 = time.time()
    lats_g = [-75.0 + i * 7.5 for i in range(21)]  # -75..+75 (convective active belt)
    lons_g = [-175.0 + j * 10.0 for j in range(36)]
    gw, gh = len(lons_g), len(lats_g)
    coords = [(r, c, lats_g[r], lons_g[c]) for r in range(gh) for c in range(gw)]
    batches = [coords[i:i + 63] for i in range(0, len(coords), 63)]

    vars_q = ",".join([
        "cape", "convective_inhibition",
        "wind_speed_10m", "wind_direction_10m",
        "wind_speed_925hPa", "wind_direction_925hPa",
        "wind_speed_850hPa", "wind_direction_850hPa",
        "wind_speed_500hPa", "wind_direction_500hPa"
    ])

    N = gw * gh
    c_mask = [0] * N
    c_cape, c_cin, c_shr, c_srh, c_stp = [0.0]*N, [0.0]*N, [0.0]*N, [0.0]*N, [0.0]*N
    obs_time = ""
    valid = 0

    for b_idx, batch in enumerate(batches, 1):
        lat_s = ",".join(f"{p[2]:.2f}" for p in batch)
        lon_s = ",".join(f"{p[3]:.2f}" for p in batch)
        url = (
            f"https://api.open-meteo.com/v1/forecast?latitude={lat_s}&longitude={lon_s}"
            f"&hourly={vars_q}&wind_speed_unit=ms&forecast_hours=1&timezone=GMT"
        )
        ok = False
        for attempt in range(4):
            try:
                data = http_get_json(url, timeout=30)
                items = data if isinstance(data, list) else [data]
                for k, it in enumerate(items):
                    if k >= len(batch) or not isinstance(it, dict):
                        continue
                    hr = it.get("hourly") or {}
                    times = hr.get("time") or []
                    if not times:
                        continue
                    if not obs_time:
                        obs_time = str(times[0]) + "Z"

                    def gv(name, default=0.0):
                        arr = hr.get(name)
                        return float(arr[0]) if (arr and len(arr) > 0 and arr[0] is not None) else default

                    cape = max(0.0, gv("cape", 0.0))
                    cin  = min(0.0, gv("convective_inhibition", 0.0))
                    u0, v0     = wind_to_uv(gv("wind_speed_10m"), gv("wind_direction_10m"))
                    u925, v925 = wind_to_uv(gv("wind_speed_925hPa", gv("wind_speed_850hPa")), gv("wind_direction_925hPa", gv("wind_direction_850hPa")))
                    u850, v850 = wind_to_uv(gv("wind_speed_850hPa"), gv("wind_direction_850hPa"))
                    u500, v500 = wind_to_uv(gv("wind_speed_500hPa"), gv("wind_direction_500hPa"))

                    shr6_kt, srh01, stp = compute_srh01_and_stp(batch[k][2], cape, cin, u0, v0, u925, v925, u850, v850, u500, v500)
                    gi = batch[k][0] * gw + batch[k][1]
                    c_mask[gi] = 1
                    c_cape[gi], c_cin[gi], c_shr[gi], c_srh[gi], c_stp[gi] = cape, cin, shr6_kt, srh01, stp
                    valid += 1
                ok = True
                break
            except urllib.error.HTTPError as e:
                wait_s = 3.5 * (attempt + 1) if e.code == 429 else 1.2
                print(f"[CONVECTIVE FETCH] Batch {b_idx}/{len(batches)} HTTP {e.code} -> retry in {wait_s:.1f}s...")
                time.sleep(wait_s)
            except Exception as e:
                print(f"[CONVECTIVE FETCH] Batch {b_idx}/{len(batches)} err ({e}) -> retry...")
                time.sleep(1.5 * (attempt + 1))
        if ok and b_idx < len(batches):
            time.sleep(1.0)

    if valid < 400:
        raise RuntimeError(f"Open-Meteo returned only {valid}/{N} convective nodes")

    # Fill isolated missing coarse cells
    all_c = [c_cape, c_cin, c_shr, c_srh, c_stp]
    for _ in range(3):
        miss = 0
        for r in range(gh):
            for c in range(gw):
                gi = r * gw + c
                if c_mask[gi]: continue
                nbrs = [((r+dr)*gw + (c+dc)%gw) for dr, dc in ((-1,0),(1,0),(0,-1),(0,1)) if 0 <= r+dr < gh and c_mask[(r+dr)*gw + (c+dc)%gw]]
                if nbrs:
                    for arr in all_c: arr[gi] = sum(arr[n] for n in nbrs) / len(nbrs)
                    c_mask[gi] = 1
                else:
                    miss += 1
        if miss == 0: break

    def upsample(c_arr):
        out = [0.0] * (W * H)
        for r in range(H):
            lat = -90.0 + r * 2.0
            if abs(lat) > 77.0:
                continue
            fy = (max(-75.0, min(75.0, lat)) - (-75.0)) / 7.5
            y0 = max(0, min(gh - 1, int(math.floor(fy))))
            y1 = max(0, min(gh - 1, y0 + 1))
            ty = max(0.0, min(1.0, fy - y0))
            ro = r * W
            for c in range(W):
                lon = -180.0 + c * 2.0
                fx = ((lon - (-175.0)) % 360.0) / 10.0
                x0 = int(math.floor(fx)) % gw
                x1 = (x0 + 1) % gw
                tx = fx - math.floor(fx)
                w00, w10, w01, w11 = (1-tx)*(1-ty), tx*(1-ty), (1-tx)*ty, tx*ty
                out[ro + c] = c_arr[y0*gw+x0]*w00 + c_arr[y0*gw+x1]*w10 + c_arr[y1*gw+x0]*w01 + c_arr[y1*gw+x1]*w11
        return out

    cape_g = smooth_grid_2d(upsample(c_cape), 1)
    cin_g  = smooth_grid_2d(upsample(c_cin), 1)
    shr_g  = smooth_grid_2d(upsample(c_shr), 1)
    srh_g  = smooth_grid_2d(upsample(c_srh), 1)
    stp_g  = smooth_grid_2d(upsample(c_stp), 1)

    print(f"[CONVECTIVE FETCH] LIVE SUCCESS: {valid:,}/{N:,} global nodes (t={obs_time}) in {time.time()-t0:.1f}s")
    return cape_g, cin_g, shr_g, srh_g, stp_g, obs_time, valid

def main():
    cape_g, cin_g, shr_g, srh_g, stp_g, obs_time, valid = fetch_open_meteo_convective()
    buf = bytearray(16 + W * H * 10)
    struct.pack_into("<4I", buf, 0, 0x434E5631, W, H, 5)  # CNV1
    off = 16

    max_cape, max_stp, peak_stp_lat, peak_stp_lon = 0.0, 0.0, 35.0, -95.0
    max_cape_lat, max_cape_lon = 10.0, -80.0

    def c16(v): return max(-32000, min(32000, int(round(v))))

    for i in range(W * H):
        if cape_g[i] > max_cape:
            max_cape = cape_g[i]
            max_cape_lat = -90.0 + (i // W) * 2.0
            max_cape_lon = -180.0 + (i % W) * 2.0
        if stp_g[i] > max_stp:
            max_stp = stp_g[i]
            peak_stp_lat = -90.0 + (i // W) * 2.0
            peak_stp_lon = -180.0 + (i % W) * 2.0
        struct.pack_into(
            "<5h", buf, off,
            c16(cape_g[i]),
            c16(cin_g[i]),
            c16(shr_g[i] * 10.0),
            c16(srh_g[i]),
            c16(stp_g[i] * 100.0)
        )
        off += 10

    BIN_PATH.write_bytes(buf)
    meta = {
        "rev": "12.1",
        "source": f"Open-Meteo Global Convective Blend (GFS/HRRR • {obs_time})",
        "shortSource": "GFS/HRRR Convective",
        "datasetTimeUtc": obs_time,
        "width": W, "height": H, "channels": 5, "validNodes": valid,
        "maxCapeJkg": round(max_cape, 0),
        "peakCapeLat": max_cape_lat, "peakCapeLon": max_cape_lon,
        "maxStp": round(max_stp, 2),
        "peakStpLat": peak_stp_lat, "peakStpLon": peak_stp_lon,
        "fetchedUtc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    }
    MAN_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"[OK] Saved LIVE {BIN_PATH} ({len(buf):,} bytes) | Max CAPE={max_cape:.0f} J/kg | Peak STP={max_stp:.2f} at ({peak_stp_lat:+.0f}°, {peak_stp_lon:+.0f}°)")

if __name__ == "__main__":
    main()
