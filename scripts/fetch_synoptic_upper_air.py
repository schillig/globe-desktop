#!/usr/bin/env python3
"""
Module: scripts/fetch_synoptic_upper_air.py
Spawned By: Electron Main Process (`main.js` -> `initRealtimeAssetRefreshDaemon`)
Consumed By: `synoptic_dynamics_engine.js` (`#btn-wx-500hpa`, `#btn-wx-mslp`, `#btn-wx-llj850`, `#btn-wx-ivt`)

Description:
  Fetches global multi-level synoptic & upper-air fields from Open-Meteo (GFS/ECMWF/ICON blend):
    - 500 hPa Geopotential Height (dam), Absolute Vorticity (1e-5 s^-1) & PVA (1e-9 s^-2)
    - Mean Sea Level Pressure (hPa) & 3-Hour Pressure Tendency (hPa / 3h)
    - 850 hPa Wind (`u`, `v`), Temperature (°C) & Thermal Advection (°C / h)
    - Vertically Integrated Vapor Transport (`IVT u, v` in kg m^-1 s^-1) & PWAT (mm)

Binary Output Specification:
  - `assets/weather/synoptic_grid.bin`: `SYN1` header + 180x91 x 12 Int16 channels (393 KB)
  - `assets/weather/synoptic_manifest.json`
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
BIN_PATH = OUT_DIR / "synoptic_grid.bin"
MAN_PATH = OUT_DIR / "synoptic_manifest.json"

W, H = 180, 91  # 2.0° global grid: col 0=-180°..+178°, row 0=-90°..+90°
R_EARTH = 6371000.0
OMEGA = 7.2921159e-5
G_ACCEL = 9.80665
UA = "Globes-Desktop/12.0 (Linux Mint Electron Three.js)"

def http_get_json(url: str, timeout: int = 30):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", errors="replace"))

def specific_humidity(temp_c: float, rh_pct: float, p_hpa: float) -> float:
    """Bolton (1980) saturation vapor pressure -> specific humidity q (kg/kg)."""
    es = 6.112 * math.exp((17.67 * temp_c) / (temp_c + 243.5))
    e = max(0.0, min(100.0, rh_pct)) * 0.01 * es
    denom = max(1.0, p_hpa - 0.378 * e)
    return max(0.0, min(0.045, 0.622 * e / denom))

def wind_to_uv(spd_ms: float, dir_from_deg: float):
    r = math.radians(dir_from_deg)
    return -spd_ms * math.sin(r), -spd_ms * math.cos(r)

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

def bilinear_sample(arr, lat: float, lon: float) -> float:
    lon = ((lon + 180.0) % 360.0) - 180.0
    fx = (lon + 180.0) / 360.0 * W
    fy = (max(-90.0, min(90.0, lat)) + 90.0) / 180.0 * (H - 1)
    x0 = int(math.floor(fx)) % W
    x1 = (x0 + 1) % W
    y0 = max(0, min(H - 1, int(math.floor(fy))))
    y1 = max(0, min(H - 1, y0 + 1))
    tx, ty = fx - math.floor(fx), fy - y0
    w00, w10, w01, w11 = (1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty
    return (
        arr[y0 * W + x0] * w00 + arr[y0 * W + x1] * w10 +
        arr[y1 * W + x0] * w01 + arr[y1 * W + x1] * w11
    )

def fetch_open_meteo_synoptic():
    print("[SYNOPTIC FETCH] Pulling Live Global Synoptic & Upper-Air Grids (1000/850/700/500 hPa + MSLP 3h)...")
    t0 = time.time()
    # 7.5° lat (-82.5..+82.5 = 23 rows) x 10.0° lon (36 cols) = 828 global nodes in 12 gentle batches
    lats_g = [-82.5 + i * 7.5 for i in range(23)]
    lons_g = [-175.0 + j * 10.0 for j in range(36)]
    gw, gh = len(lons_g), len(lats_g)
    coords = [(r, c, lats_g[r], lons_g[c]) for r in range(gh) for c in range(gw)]
    batches = [coords[i:i + 69] for i in range(0, len(coords), 69)]

    vars_q = ",".join([
        "pressure_msl",
        "geopotential_height_500hPa", "wind_speed_500hPa", "wind_direction_500hPa",
        "temperature_500hPa", "relative_humidity_500hPa",
        "temperature_700hPa", "relative_humidity_700hPa", "wind_speed_700hPa", "wind_direction_700hPa",
        "temperature_850hPa", "relative_humidity_850hPa", "wind_speed_850hPa", "wind_direction_850hPa",
        "temperature_1000hPa", "relative_humidity_1000hPa", "wind_speed_1000hPa", "wind_direction_1000hPa"
    ])

    N = gw * gh
    c_mask = [0] * N
    c_mslp, c_dp3h = [1013.25] * N, [0.0] * N
    c_z500, c_u500, c_v500 = [5520.0] * N, [0.0] * N, [0.0] * N
    c_t850, c_u850, c_v850 = [5.0] * N, [0.0] * N, [0.0] * N
    c_ivtu, c_ivtv, c_pwat = [0.0] * N, [0.0] * N, [18.0] * N

    obs_time = ""
    valid = 0

    for b_idx, batch in enumerate(batches, 1):
        lat_s = ",".join(f"{p[2]:.2f}" for p in batch)
        lon_s = ",".join(f"{p[3]:.2f}" for p in batch)
        url = (
            f"https://api.open-meteo.com/v1/forecast?latitude={lat_s}&longitude={lon_s}"
            f"&hourly={vars_q}&wind_speed_unit=ms&past_hours=3&forecast_hours=1&timezone=GMT"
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
                    idx_now = len(times) - 1
                    idx_prev = 0
                    if not obs_time:
                        obs_time = str(times[idx_now]) + "Z"

                    def get_v(name, idx=idx_now, default=None):
                        arr = hr.get(name)
                        if not arr or idx >= len(arr) or arr[idx] is None:
                            return default
                        return float(arr[idx])

                    mslp = get_v("pressure_msl")
                    mslp_prev = get_v("pressure_msl", idx_prev, mslp)
                    z500 = get_v("geopotential_height_500hPa")
                    s500, d500 = get_v("wind_speed_500hPa"), get_v("wind_direction_500hPa")
                    t500, rh500 = get_v("temperature_500hPa", idx_now, -22.0), get_v("relative_humidity_500hPa", idx_now, 35.0)
                    t700, rh700 = get_v("temperature_700hPa", idx_now, -6.0), get_v("relative_humidity_700hPa", idx_now, 45.0)
                    s700, d700 = get_v("wind_speed_700hPa", idx_now, s500 or 0.0), get_v("wind_direction_700hPa", idx_now, d500 or 270.0)
                    t850, rh850 = get_v("temperature_850hPa"), get_v("relative_humidity_850hPa", idx_now, 55.0)
                    s850, d850 = get_v("wind_speed_850hPa"), get_v("wind_direction_850hPa")
                    t1000, rh1000 = get_v("temperature_1000hPa", idx_now, (t850 or 5.0) + 7.5), get_v("relative_humidity_1000hPa", idx_now, 70.0)
                    s1000, d1000 = get_v("wind_speed_1000hPa", idx_now, (s850 or 0.0) * 0.6), get_v("wind_direction_1000hPa", idx_now, d850 or 270.0)

                    if mslp is None or z500 is None or s500 is None or d500 is None or t850 is None or s850 is None or d850 is None:
                        continue

                    u500, v500 = wind_to_uv(s500, d500)
                    u700, v700 = wind_to_uv(s700, d700)
                    u850, v850 = wind_to_uv(s850, d850)
                    u1000, v1000 = wind_to_uv(s1000, d1000)

                    # Vertical trapezoidal moisture integration (1000 -> 850 -> 700 -> 500 -> 300 hPa)
                    q1000 = specific_humidity(t1000, rh1000, 1000.0)
                    q850  = specific_humidity(t850,  rh850,  850.0)
                    q700  = specific_humidity(t700,  rh700,  700.0)
                    q500  = specific_humidity(t500,  rh500,  500.0)
                    q300  = q500 * 0.12

                    # dp in Pa: 15000 (1000-850), 15000 (850-700), 20000 (700-500), 20000 (500-300)
                    pwat_mm = (
                        0.5 * (q1000 + q850) * 15000.0 +
                        0.5 * (q850  + q700) * 15000.0 +
                        0.5 * (q700  + q500) * 20000.0 +
                        0.5 * (q500  + q300) * 20000.0
                    ) / G_ACCEL  # kg/m^2 == mm

                    ivtu = (
                        0.5 * (q1000 * u1000 + q850 * u850) * 15000.0 +
                        0.5 * (q850  * u850  + q700 * u700) * 15000.0 +
                        0.5 * (q700  * u700  + q500 * u500) * 20000.0 +
                        0.5 * (q500  * u500  + q300 * u500) * 20000.0
                    ) / G_ACCEL

                    ivtv = (
                        0.5 * (q1000 * v1000 + q850 * v850) * 15000.0 +
                        0.5 * (q850  * v850  + q700 * v700) * 15000.0 +
                        0.5 * (q700  * v700  + q500 * v500) * 20000.0 +
                        0.5 * (q500  * v500  + q300 * v500) * 20000.0
                    ) / G_ACCEL

                    gi = batch[k][0] * gw + batch[k][1]
                    c_mask[gi] = 1
                    c_mslp[gi] = mslp
                    c_dp3h[gi] = mslp - mslp_prev
                    c_z500[gi] = z500
                    c_u500[gi], c_v500[gi] = u500, v500
                    c_t850[gi], c_u850[gi], c_v850[gi] = t850, u850, v850
                    c_ivtu[gi], c_ivtv[gi], c_pwat[gi] = ivtu, ivtv, pwat_mm
                    valid += 1
                ok = True
                break
            except urllib.error.HTTPError as e:
                wait_s = 3.5 * (attempt + 1) if e.code == 429 else 1.2
                print(f"[SYNOPTIC FETCH] Batch {b_idx}/{len(batches)} HTTP {e.code} -> retrying in {wait_s:.1f}s...")
                time.sleep(wait_s)
            except Exception as e:
                print(f"[SYNOPTIC FETCH] Batch {b_idx}/{len(batches)} err ({e}) -> retry...")
                time.sleep(1.5 * (attempt + 1))
        if ok and b_idx < len(batches):
            time.sleep(1.1)  # Gentle pacing prevents Open-Meteo 429

    if valid < 450:
        raise RuntimeError(f"Open-Meteo returned only {valid}/{N} synoptic nodes")

    # Fill any isolated missing coarse cells from valid neighbors so zero gaps exist
    all_coarse = [c_mslp, c_dp3h, c_z500, c_u500, c_v500, c_t850, c_u850, c_v850, c_ivtu, c_ivtv, c_pwat]
    for _pass in range(4):
        missing = 0
        for r in range(gh):
            for c in range(gw):
                gi = r * gw + c
                if c_mask[gi]:
                    continue
                nbrs = []
                for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    rr = r + dr
                    if 0 <= rr < gh:
                        ni = rr * gw + ((c + dc) % gw)
                        if c_mask[ni]:
                            nbrs.append(ni)
                if nbrs:
                    for arr in all_coarse:
                        arr[gi] = sum(arr[n] for n in nbrs) / len(nbrs)
                    c_mask[gi] = 1
                else:
                    missing += 1
        if missing == 0:
            break

    # Bilinearly upsample all coarse fields to canonical 180 x 91 (2.0° global grid)
    def upsample(c_arr):
        out = [0.0] * (W * H)
        for r in range(H):
            lat = -90.0 + r * 2.0
            fy = (max(-82.5, min(82.5, lat)) - (-82.5)) / 7.5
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
                w00, w10, w01, w11 = (1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty
                out[ro + c] = (
                    c_arr[y0 * gw + x0] * w00 + c_arr[y0 * gw + x1] * w10 +
                    c_arr[y1 * gw + x0] * w01 + c_arr[y1 * gw + x1] * w11
                )
        return out

    mslp = smooth_grid_2d(upsample(c_mslp), 1)
    dp3h = smooth_grid_2d(upsample(c_dp3h), 1)
    z500 = smooth_grid_2d(upsample(c_z500), 1)
    u500 = smooth_grid_2d(upsample(c_u500), 1)
    v500 = smooth_grid_2d(upsample(c_v500), 1)
    t850 = smooth_grid_2d(upsample(c_t850), 1)
    u850 = smooth_grid_2d(upsample(c_u850), 1)
    v850 = smooth_grid_2d(upsample(c_v850), 1)
    ivtu = smooth_grid_2d(upsample(c_ivtu), 1)
    ivtv = smooth_grid_2d(upsample(c_ivtv), 1)
    pwat = smooth_grid_2d(upsample(c_pwat), 1)

    # Derived spherical dynamics:
    # 1. 500 hPa Absolute Vorticity eta = (dv/dx - du/dy + u*tan(lat)/R) + f   [units: 1e-5 s^-1]
    vort500 = [0.0] * (W * H)
    dy = R_EARTH * math.radians(4.0)  # centered 2*dLat = 4°
    for r in range(1, H - 1):
        lat_rad = math.radians(-90.0 + r * 2.0)
        cos_l = max(0.12, math.cos(lat_rad))
        tan_l = math.tan(lat_rad)
        dx = R_EARTH * cos_l * math.radians(4.0)
        f_cor = 2.0 * OMEGA * math.sin(lat_rad)
        ro = r * W
        for c in range(W):
            cp, cm = (c + 1) % W, (c - 1) % W
            dv_dx = (v500[ro + cp] - v500[ro + cm]) / dx
            du_dy = (u500[(r + 1) * W + c] - u500[(r - 1) * W + c]) / dy
            zeta = dv_dx - du_dy + (u500[ro + c] * tan_l) / R_EARTH
            vort500[ro + c] = (zeta + f_cor) * 1e5
    vort500 = smooth_grid_2d(vort500, 1)

    # 2. 500 hPa Positive Vorticity Advection PVA = -(u * d(eta)/dx + v * d(eta)/dy) [units: 1e-9 s^-2]
    #    Sign-normalized by hemisphere (in SH cyclonic vorticity is negative, so invert sign so +PVA = cyclonic lift globally!)
    pva500 = [0.0] * (W * H)
    # 3. 850 hPa Thermal Advection = -(u850 * dT/dx + v850 * dT/dy) * 3600 [units: °C / hr]
    tadv850 = [0.0] * (W * H)
    for r in range(1, H - 1):
        lat_deg = -90.0 + r * 2.0
        hemi_sign = 1.0 if lat_deg >= 0.0 else -1.0
        cos_l = max(0.12, math.cos(math.radians(lat_deg)))
        dx = R_EARTH * cos_l * math.radians(4.0)
        ro = r * W
        for c in range(W):
            cp, cm = (c + 1) % W, (c - 1) % W
            deta_dx = (vort500[ro + cp] - vort500[ro + cm]) * 1e-5 / dx
            deta_dy = (vort500[(r + 1) * W + c] - vort500[(r - 1) * W + c]) * 1e-5 / dy
            pva_si = -(u500[ro + c] * deta_dx + v500[ro + c] * deta_dy) * hemi_sign
            pva500[ro + c] = max(-250.0, min(250.0, pva_si * 1e9))

            dt_dx = (t850[ro + cp] - t850[ro + cm]) / dx
            dt_dy = (t850[(r + 1) * W + c] - t850[(r - 1) * W + c]) / dy
            adv_c_hr = -(u850[ro + c] * dt_dx + v850[ro + c] * dt_dy) * 3600.0
            tadv850[ro + c] = max(-12.0, min(12.0, adv_c_hr))
    pva500 = smooth_grid_2d(pva500, 1)
    tadv850 = smooth_grid_2d(tadv850, 1)

    print(f"[SYNOPTIC FETCH] LIVE SUCCESS: {valid:,}/{N:,} global multi-level nodes (t={obs_time}) in {time.time()-t0:.1f}s")
    return {
        "z500": z500, "vort500": vort500, "pva500": pva500,
        "mslp": mslp, "dp3h": dp3h,
        "t850": t850, "u850": u850, "v850": v850, "tadv850": tadv850,
        "ivtu": ivtu, "ivtv": ivtv, "pwat": pwat,
        "meta": {
            "rev": "12.0",
            "source": f"Open-Meteo Global Synoptic Multi-Level Blend (GFS/ECMWF/ICON • {obs_time})",
            "shortSource": "GFS/ECMWF Synoptic",
            "datasetTimeUtc": obs_time or datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:00Z"),
            "validNodes": valid,
            "totalNodes": N
        }
    }

def main():
    d = fetch_open_meteo_synoptic()
    z500, vort500, pva500 = d["z500"], d["vort500"], d["pva500"]
    mslp, dp3h = d["mslp"], d["dp3h"]
    t850, u850, v850, tadv850 = d["t850"], d["u850"], d["v850"], d["tadv850"]
    ivtu, ivtv, pwat = d["ivtu"], d["ivtv"], d["pwat"]

    # Pack SYN1 binary: 16-byte header (magic, W, H, channels=12) + 12 Int16 values/cell
    buf = bytearray(16 + W * H * 24)
    struct.pack_into("<4I", buf, 0, 0x53594E31, W, H, 12)
    off = 16

    min_mslp, max_mslp = 2000.0, 0.0
    max_ivt, peak_ivt_lat, peak_ivt_lon = 0.0, 0.0, 0.0
    max_llj_kt, min_dp3h = 0.0, 0.0

    def clamp16(val):
        return max(-32000, min(32000, int(round(val))))

    for i in range(W * H):
        if mslp[i] < min_mslp: min_mslp = mslp[i]
        if mslp[i] > max_mslp: max_mslp = mslp[i]
        if dp3h[i] < min_dp3h: min_dp3h = dp3h[i]
        ivt_mag = math.hypot(ivtu[i], ivtv[i])
        if ivt_mag > max_ivt:
            max_ivt = ivt_mag
            peak_ivt_lat = -90.0 + (i // W) * 2.0
            peak_ivt_lon = -180.0 + (i % W) * 2.0
        llj_kt = math.hypot(u850[i], v850[i]) * 1.943844
        if llj_kt > max_llj_kt:
            max_llj_kt = llj_kt

        struct.pack_into(
            "<12h", buf, off,
            clamp16(z500[i]),
            clamp16(vort500[i] * 10.0),
            clamp16(pva500[i] * 100.0),
            clamp16((mslp[i] - 1000.0) * 100.0),
            clamp16(dp3h[i] * 100.0),
            clamp16(t850[i] * 100.0),
            clamp16(u850[i] * 100.0),
            clamp16(v850[i] * 100.0),
            clamp16(tadv850[i] * 100.0),
            clamp16(ivtu[i] * 10.0),
            clamp16(ivtv[i] * 10.0),
            clamp16(pwat[i] * 100.0)
        )
        off += 24

    BIN_PATH.write_bytes(buf)
    meta = d["meta"]
    meta.update({
        "width": W, "height": H, "channels": 12,
        "minMslpHpa": round(min_mslp, 1),
        "maxMslpHpa": round(max_mslp, 1),
        "steepest3hFallHpa": round(min_dp3h, 2),
        "maxLlj850Kt": round(max_llj_kt, 1),
        "maxIvtKgMs": round(max_ivt, 1),
        "peakIvtLat": peak_ivt_lat,
        "peakIvtLon": peak_ivt_lon,
        "fetchedUtc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    })
    MAN_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")

    print(f"\n[OK] Saved LIVE {BIN_PATH} ({len(buf):,} bytes)")
    print(f"     MSLP={min_mslp:.1f}..{max_mslp:.1f} hPa (max 3h fall {min_dp3h:+.2f} hPa) | Max 850 LLJ={max_llj_kt:.0f} kt | Peak IVT={max_ivt:.0f} kg/m/s at {peak_ivt_lat:+.0f}°, {peak_ivt_lon:+.0f}°")
    print("=== [DIAG] Live Synoptic Probes ===")
    for lbl, pla, plo in [
        ("Mantua, OH (Home QTH)", 41.28, -81.22),
        ("North Pacific AR",      38.00, -145.00),
        ("North Atlantic Low",    56.00, -35.00),
        ("Gulf of Mexico LLJ",    27.00, -94.00),
    ]:
        z = bilinear_sample(z500, pla, plo) / 10.0
        vt = bilinear_sample(vort500, pla, plo)
        p = bilinear_sample(mslp, pla, plo)
        dp = bilinear_sample(dp3h, pla, plo)
        t8 = bilinear_sample(t850, pla, plo)
        s8 = math.hypot(bilinear_sample(u850, pla, plo), bilinear_sample(v850, pla, plo)) * 1.943844
        ivt_v = math.hypot(bilinear_sample(ivtu, pla, plo), bilinear_sample(ivtv, pla, plo))
        pw = bilinear_sample(pwat, pla, plo)
        print(f"  {lbl:22s} | Z500={z:5.1f}dam η={vt:+5.1f} | MSLP={p:6.1f}hPa ({dp:+5.2f}/3h) | T850={t8:+5.1f}°C LLJ={s8:4.0f}kt | IVT={ivt_v:4.0f} PWAT={pw:4.1f}mm")

if __name__ == "__main__":
    main()
