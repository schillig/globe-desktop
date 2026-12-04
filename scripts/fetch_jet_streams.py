#!/usr/bin/env python3
"""
Module: scripts/fetch_jet_streams.py
Spawned By: Electron Main Process (`main.js` -> `initRealtimeAssetRefreshDaemon`)
Consumed By: `jet_stream_engine.js` (`#btn-wx-jetstream`)

Description:
  Fetches global 250 hPa (FL340) & 300 hPa (FL300) zonal/meridional wind grids from
  paced Open-Meteo upper-air queries (NOAA GFS / ECMWF / ICON blend, zero API keys).

Binary Output Specification:
  - `assets/weather/jet_streams_grid.bin`: 360x181 (1.0° global grid) Int16 `u*100, v*100`
  - `assets/weather/jet_manifest.json`: Upstream model timestamp & validation metadata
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
BIN_PATH = OUT_DIR / "jet_streams_grid.bin"
MAN_PATH = OUT_DIR / "jet_manifest.json"

W, H = 360, 181  # 1.0° global grid: col 0=-180°..+179°, row 0=-90°..+90°
SCALE = 100
UA = "Globes-Desktop/11.9 (Linux Mint Electron Three.js)"

def http_get_json(url: str, timeout: int = 25):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", errors="replace"))

def bilinear_sample(u_arr, v_arr, lat: float, lon: float):
    lon = ((lon + 180.0) % 360.0) - 180.0
    fx = (lon + 180.0) / 360.0 * W
    fy = (max(-90.0, min(90.0, lat)) + 90.0) / 180.0 * (H - 1)
    x0 = int(math.floor(fx)) % W
    x1 = (x0 + 1) % W
    y0 = max(0, min(H - 1, int(math.floor(fy))))
    y1 = max(0, min(H - 1, y0 + 1))
    tx, ty = fx - math.floor(fx), fy - y0
    w00, w10, w01, w11 = (1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty
    i00, i10, i01, i11 = y0 * W + x0, y0 * W + x1, y1 * W + x0, y1 * W + x1
    return (
        u_arr[i00]*w00 + u_arr[i10]*w10 + u_arr[i01]*w01 + u_arr[i11]*w11,
        v_arr[i00]*w00 + v_arr[i10]*w10 + v_arr[i01]*w01 + v_arr[i11]*w11
    )

def fetch_open_meteo_live_global():
    print("[JET FETCH] Fetching Live Global 250 hPa & 300 hPa Jet Winds (Open-Meteo GFS/ECMWF, paced batches)...")
    t0 = time.time()
    # 5.0° lat (-80..+80 = 33 rows) x 7.5° lon (48 cols) = 1,584 global points in 12 paced requests
    step_lat, step_lon = 5.0, 7.5
    lats_g = [-80.0 + i * step_lat for i in range(33)]
    lons_g = [-176.25 + j * step_lon for j in range(48)]
    gw, gh = len(lons_g), len(lats_g)

    coords = [(r, c, lats_g[r], lons_g[c]) for r in range(gh) for c in range(gw)]
    batches = [coords[i:i + 132] for i in range(0, len(coords), 132)]

    cu250, cv250 = [0.0] * (gw * gh), [0.0] * (gw * gh)
    cu300, cv300 = [0.0] * (gw * gh), [0.0] * (gw * gh)
    cm = [0.0] * (gw * gh)
    obs_time = ""
    valid = 0

    for b_idx, batch in enumerate(batches, 1):
        lat_s = ",".join(f"{p[2]:.2f}" for p in batch)
        lon_s = ",".join(f"{p[3]:.2f}" for p in batch)
        url = (
            f"https://api.open-meteo.com/v1/forecast?latitude={lat_s}&longitude={lon_s}"
            f"&hourly=wind_speed_250hPa,wind_direction_250hPa,wind_speed_300hPa,wind_direction_300hPa"
            f"&wind_speed_unit=ms&forecast_hours=1&timezone=GMT"
        )
        ok = False
        for attempt in range(4):
            try:
                data = http_get_json(url, timeout=25)
                items = data if isinstance(data, list) else [data]
                for idx_b, it in enumerate(items):
                    if idx_b >= len(batch) or not isinstance(it, dict):
                        continue
                    hr = it.get("hourly") or {}
                    if not obs_time and hr.get("time"):
                        obs_time = str(hr["time"][0]) + "Z"
                    s250 = (hr.get("wind_speed_250hPa") or [None])[0]
                    d250 = (hr.get("wind_direction_250hPa") or [None])[0]
                    s300 = (hr.get("wind_speed_300hPa") or [None])[0]
                    d300 = (hr.get("wind_direction_300hPa") or [None])[0]
                    if s250 is None or d250 is None:
                        continue
                    r250 = math.radians(float(d250))
                    u2 = -float(s250) * math.sin(r250)
                    v2 = -float(s250) * math.cos(r250)
                    if s300 is not None and d300 is not None:
                        r300 = math.radians(float(d300))
                        u3 = -float(s300) * math.sin(r300)
                        v3 = -float(s300) * math.cos(r300)
                    else:
                        u3, v3 = u2 * 0.92, v2 * 0.92
                    gr, gc = batch[idx_b][0], batch[idx_b][1]
                    gi = gr * gw + gc
                    cu250[gi], cv250[gi], cu300[gi], cv300[gi], cm[gi] = u2, v2, u3, v3, 1.0
                    valid += 1
                ok = True
                break
            except urllib.error.HTTPError as e:
                wait_s = 2.5 * (attempt + 1) if e.code == 429 else 1.0
                print(f"[JET FETCH] Batch {b_idx}/{len(batches)} HTTP {e.code} -> retrying in {wait_s:.1f}s...")
                time.sleep(wait_s)
            except Exception as e:
                print(f"[JET FETCH] Batch {b_idx}/{len(batches)} err ({e}) -> retry...")
                time.sleep(1.2 * (attempt + 1))
        if ok and b_idx < len(batches):
            time.sleep(0.30)  # Gentle pacing avoids HTTP 429

    if valid < 1200:
        raise RuntimeError(f"Open-Meteo returned {valid}/{len(coords)} live nodes")

    # Smooth bilinear upsample to 1.0° (360 x 181)
    u250, v250 = [0.0] * (W * H), [0.0] * (W * H)
    u300, v300 = [0.0] * (W * H), [0.0] * (W * H)
    for r in range(H):
        lat = -90.0 + r
        fy = (max(-80.0, min(80.0, lat)) - (-80.0)) / step_lat
        y0 = max(0, min(gh - 1, int(math.floor(fy))))
        y1 = max(0, min(gh - 1, y0 + 1))
        ty = max(0.0, min(1.0, fy - y0))
        for c in range(W):
            lon = -180.0 + c
            fx = ((lon - (-176.25)) % 360.0) / step_lon
            x0 = int(math.floor(fx)) % gw
            x1 = (x0 + 1) % gw
            tx = fx - math.floor(fx)
            i00, i10, i01, i11 = y0 * gw + x0, y0 * gw + x1, y1 * gw + x0, y1 * gw + x1
            w00, w10, w01, w11 = (1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty
            idx = r * W + c
            u250[idx] = cu250[i00]*w00 + cu250[i10]*w10 + cu250[i01]*w01 + cu250[i11]*w11
            v250[idx] = cv250[i00]*w00 + cv250[i10]*w10 + cv250[i01]*w01 + cv250[i11]*w11
            u300[idx] = cu300[i00]*w00 + cu300[i10]*w10 + cu300[i01]*w01 + cu300[i11]*w11
            v300[idx] = cv300[i00]*w00 + cv300[i10]*w10 + cv300[i01]*w01 + cv300[i11]*w11

    print(f"[JET FETCH] LIVE SUCCESS: {valid:,}/{len(coords):,} global 250/300 hPa nodes (t={obs_time}) in {time.time()-t0:.1f}s")
    return u250, v250, u300, v300, {
        "source": f"Open-Meteo Live Global Upper-Air (GFS/ECMWF/ICON 250 & 300 hPa • {obs_time})",
        "shortSource": "GFS/ECMWF Live",
        "datasetTimeUtc": obs_time or datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:00Z"),
        "nativeResolution": "5°x7.5° global live lattice + 1.0° grid"
    }

def main():
    u250, v250, u300, v300, meta = fetch_open_meteo_live_global()
    buf = bytearray(16 + W * H * 8)
    struct.pack_into("<4I", buf, 0, 0x4A455431, W, H, SCALE)
    off = 16
    max250 = max300 = 0.0
    peak_lat = peak_lon = 0.0
    for i in range(W * H):
        s250 = math.hypot(u250[i], v250[i])
        s300 = math.hypot(u300[i], v300[i])
        if s250 > max250:
            max250 = s250
            peak_lat = -90.0 + (i // W)
            peak_lon = -180.0 + (i % W)
        if s300 > max300:
            max300 = s300
        struct.pack_into(
            "<4h", buf, off,
            max(-32000, min(32000, int(round(u250[i] * SCALE)))),
            max(-32000, min(32000, int(round(v250[i] * SCALE)))),
            max(-32000, min(32000, int(round(u300[i] * SCALE)))),
            max(-32000, min(32000, int(round(v300[i] * SCALE))))
        )
        off += 8

    BIN_PATH.write_bytes(buf)
    meta.update({
        "rev": "11.9", "width": W, "height": H, "scale": SCALE,
        "max250Ms": round(max250, 2), "max250Kt": round(max250 * 1.943844, 1),
        "max300Ms": round(max300, 2), "max300Kt": round(max300 * 1.943844, 1),
        "peak250Lat": peak_lat, "peak250Lon": peak_lon,
        "fetchedUtc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    })
    MAN_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")

    print(f"\n[OK] Saved LIVE {BIN_PATH} ({len(buf):,} bytes) | Peak FL340={max250:.1f} m/s ({max250*1.943844:.0f} kt / {max250*2.23694:.0f} mph) at {peak_lat:+.0f}°, {peak_lon:+.0f}°")
    print("=== [DIAG] Live 2026 Global Jet Stream Probes (250 hPa / FL340) ===")
    for lbl, pla, plo in [
        ("US / Ohio Mid-Lat Jet",       41.25, -81.25),
        ("North Atlantic Jet Core",     45.0,  -45.0),
        ("North Pacific Jet (Japan E)", 36.0,  150.0),
        ("Subtropical Jet (N. Africa)", 28.0,   20.0),
        ("Southern Ocean Polar Jet",   -50.0,   90.0),
    ]:
        u, v = bilinear_sample(u250, v250, pla, plo)
        spd = math.hypot(u, v)
        d_from = (math.degrees(math.atan2(-u, -v)) + 360.0) % 360.0
        print(f"  {lbl:28s} | u={u:+6.1f} v={v:+6.1f} m/s | {spd*1.943844:5.1f} kt ({spd*2.23694:5.1f} mph) FROM {d_from:05.1f}°")

if __name__ == "__main__":
    main()
