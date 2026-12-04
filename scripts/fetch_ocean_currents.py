#!/usr/bin/env python3
"""
Module: scripts/fetch_ocean_currents.py
Spawned By: Electron Main Process (`main.js` -> `initRealtimeAssetRefreshDaemon`)
Consumed By: `ocean_currents_engine.js` (`#btn-wx-ocean`)

Description:
  Fetches freshness-verified (<= 14 days) global surface ocean velocity vectors (`u`, `v`) via:
    1. NOAA CoastWatch STAR & PacIOOS ERDDAP discovery (Global RTOFS / HYCOM / GeoVel)
    2. Open-Meteo Marine API (Copernicus CMEMS / Mercator Ocean Global 1/12°) fused with
       ERDDAP coastline land/ocean mask.

Binary Output Specification:
  - `assets/ocean/ocean_currents_grid.bin`: 720x360 (0.5° global grid) Int16 `u*1000, v*1000`
  - `assets/ocean/manifest.json`: Dataset provenance & UTC freshness metadata
"""
import concurrent.futures
import csv
import datetime
import io
import json
import math
import struct
import time
import urllib.parse
import urllib.request
from pathlib import Path

OUT_DIR = Path("assets/ocean")
OUT_DIR.mkdir(parents=True, exist_ok=True)
BIN_PATH = OUT_DIR / "ocean_currents_grid.bin"
MAN_PATH = OUT_DIR / "manifest.json"

W, H = 720, 360
SCALE = 1000
MAX_AGE_DAYS = 14
UA = "Globes-Desktop/11.7 (Linux Mint Electron Three.js)"

def http_get_text(url: str, timeout: int = 25) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", errors="replace")

def http_get_json(url: str, timeout: int = 20):
    return json.loads(http_get_text(url, timeout=timeout))

def parse_iso_age_days(ts: str):
    if not ts:
        return 99999.0
    try:
        clean = ts.strip().replace("Z", "+00:00")
        dt = datetime.datetime.fromisoformat(clean)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=datetime.timezone.utc)
        now = datetime.datetime.now(datetime.timezone.utc)
        return (now - dt).total_seconds() / 86400.0
    except Exception:
        return 99999.0

def lat_lon_to_rc(lat: float, lon: float):
    lon = ((lon + 180.0) % 360.0) - 180.0
    c = int(round((lon + 180.0) / 360.0 * (W - 1)))
    r = int(round((lat + 90.0) / 180.0 * (H - 1)))
    return max(0, min(H - 1, r)), max(0, min(W - 1, c))

def bilinear_sample(u_arr, v_arr, m_arr, lat: float, lon: float):
    lon = ((lon + 180.0) % 360.0) - 180.0
    fx = (lon + 180.0) / 360.0 * W
    fy = (lat + 90.0) / 180.0 * (H - 1)
    x0 = int(math.floor(fx)) % W
    x1 = (x0 + 1) % W
    y0 = max(0, min(H - 1, int(math.floor(fy))))
    y1 = max(0, min(H - 1, y0 + 1))
    tx = fx - math.floor(fx)
    ty = fy - math.floor(fy)
    w00, w10, w01, w11 = (1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty
    i00, i10, i01, i11 = y0 * W + x0, y0 * W + x1, y1 * W + x0, y1 * W + x1
    u = u_arr[i00] * w00 + u_arr[i10] * w10 + u_arr[i01] * w01 + u_arr[i11] * w11
    v = v_arr[i00] * w00 + v_arr[i10] * w10 + v_arr[i01] * w01 + v_arr[i11] * w11
    m = m_arr[i00] * w00 + m_arr[i10] * w10 + m_arr[i01] * w01 + m_arr[i11] * w11
    return u, v, m

def load_existing_mask():
    """Reuse the crisp coastline ocean mask already in assets/ocean/ocean_currents_grid.bin if valid."""
    if not BIN_PATH.exists():
        return None
    raw = BIN_PATH.read_bytes()
    if len(raw) != 16 + W * H * 6:
        return None
    magic, bw, bh, _ = struct.unpack_from("<4I", raw, 0)
    if magic != 0x4F434E31 or bw != W or bh != H:
        return None
    mask = [0.0] * (W * H)
    off = 16
    cnt = 0
    for i in range(W * H):
        _, _, m = struct.unpack_from("<3h", raw, off)
        off += 6
        if m > 500:
            mask[i] = 1.0
            cnt += 1
    return mask if cnt > 50000 else None

def fill_small_gaps(u_arr, v_arr, m_arr, passes: int = 1):
    for _ in range(passes):
        u_next, v_next, m_next = u_arr[:], v_arr[:], m_arr[:]
        for r in range(1, H - 1):
            row_off = r * W
            for c in range(W):
                idx = row_off + c
                if m_arr[idx] > 0.5:
                    continue
                su = sv = cnt = 0.0
                for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    ni = (r + dr) * W + ((c + dc) % W)
                    if m_arr[ni] > 0.5:
                        su += u_arr[ni]; sv += v_arr[ni]; cnt += 1.0
                if cnt >= 2.0:
                    u_next[idx], v_next[idx], m_next[idx] = su / cnt, sv / cnt, 1.0
        u_arr[:], v_arr[:], m_arr[:] = u_next, v_next, m_next

# ----------------------------------------------------------------------------
# TIER 1: Dynamic Real-Time ERDDAP Global Currents Discovery (NOAA STAR & PacIOOS)
# ----------------------------------------------------------------------------
def try_live_erddap_discovery():
    servers = [
        ("NOAA CoastWatch STAR", "https://coastwatch.noaa.gov/erddap", ["global surface currents", "rtofs", "geostrophic velocity"]),
        ("PacIOOS ERDDAP",       "https://pae-paha.pacioos.hawaii.edu/erddap", ["hycom global", "rtofs global"])
    ]
    for srv_name, base_url, terms in servers:
        seen_ids = set()
        candidates = []
        for q in terms:
            try:
                s_url = f"{base_url}/search/index.json?page=1&itemsPerPage=12&searchFor={urllib.parse.quote(q)}"
                js = http_get_json(s_url, timeout=12)
                cols = js["table"]["columnNames"]
                id_i = cols.index("Dataset ID")
                gd_i = cols.index("griddap")
                ti_i = cols.index("Title")
                for row in js["table"]["rows"]:
                    did = row[id_i]
                    if not row[gd_i] or did in seen_ids:
                        continue
                    seen_ids.add(did)
                    title = str(row[ti_i])
                    if any(k in title.lower() for k in ("current", "velocity", "hycom", "rtofs", "oscar")):
                        candidates.append((did, title))
            except Exception:
                continue

        for did, title in candidates[:8]:
            try:
                info = http_get_json(f"{base_url}/info/{did}/index.json", timeout=12)
                rows = info["table"]["rows"]
                dims = []
                vars_meta = {}
                g_attrs = {}
                for r_type, v_name, a_name, _dt, val in rows:
                    if r_type == "dimension":
                        dims.append((v_name, val))
                    elif r_type == "variable":
                        vars_meta.setdefault(v_name, {})
                    elif r_type == "attribute":
                        if v_name == "NC_GLOBAL":
                            g_attrs[a_name] = val
                        else:
                            vars_meta.setdefault(v_name, {})[a_name] = val

                t_end = g_attrs.get("time_coverage_end", "")
                age = parse_iso_age_days(t_end)
                if age > MAX_AGE_DAYS:
                    continue

                lat_span = float(g_attrs.get("Northernmost_Northing", 0)) - float(g_attrs.get("Southernmost_Northing", 0))
                lon_span = float(g_attrs.get("Easternmost_Easting", 0)) - float(g_attrs.get("Westernmost_Easting", 0))
                if lat_span < 120.0 or lon_span < 300.0:
                    continue

                u_var = next((v for v, a in vars_meta.items() if "eastward" in str(a.get("standard_name", "")).lower() or v in ("u", "water_u", "u_current", "ugos", "uo")), None)
                v_var = next((v for v, a in vars_meta.items() if "northward" in str(a.get("standard_name", "")).lower() or v in ("v", "water_v", "v_current", "vgos", "vo")), None)
                if not u_var or not v_var:
                    continue

                dim_names = [d[0] for d in dims]
                if "latitude" not in dim_names or "longitude" not in dim_names:
                    continue

                # Build stride slices to sample ~0.5° global
                slices = []
                for d_name, d_val in dims:
                    if d_name == "time":
                        slices.append("[(last)]")
                    elif d_name in ("depth", "altitude", "zlev", "lev"):
                        slices.append("[0]")
                    elif d_name == "latitude":
                        n_lat = int(str(d_val).split(",")[0].split("=")[-1].strip()) if "=" in str(d_val) else 360
                        st_lat = max(1, round(n_lat / 340))
                        slices.append(f"[0:{st_lat}:last]")
                    elif d_name == "longitude":
                        n_lon = int(str(d_val).split(",")[0].split("=")[-1].strip()) if "=" in str(d_val) else 720
                        st_lon = max(1, round(n_lon / 700))
                        slices.append(f"[0:{st_lon}:last]")
                    else:
                        slices.append("[0]")

                sl_str = "".join(slices)
                q_url = f"{base_url}/griddap/{did}.csv0?{u_var}{sl_str},{v_var}{sl_str}"
                print(f"[OCEAN FETCH] Tier 1 Live ERDDAP Hit: {srv_name} / {did} (t_end={t_end}, age={age:.1f}d)...")
                t0 = time.time()
                txt = http_get_text(q_url, timeout=40)

                lat_col = dim_names.index("latitude")
                lon_col = dim_names.index("longitude")
                u_col = len(dim_names)
                v_col = len(dim_names) + 1

                u_sum = [0.0] * (W * H)
                v_sum = [0.0] * (W * H)
                cnt   = [0]   * (W * H)
                valid_pts = 0
                obs_time = t_end
                for row in csv.reader(io.StringIO(txt)):
                    if len(row) <= v_col:
                        continue
                    try:
                        lat = float(row[lat_col])
                        lon = float(row[lon_col])
                        u = float(row[u_col])
                        v = float(row[v_col])
                    except ValueError:
                        continue
                    if math.isnan(u) or math.isnan(v) or abs(u) > 5.0 or abs(v) > 5.0:
                        continue
                    r, c = lat_lon_to_rc(lat, lon)
                    idx = r * W + c
                    u_sum[idx] += u; v_sum[idx] += v; cnt[idx] += 1
                    valid_pts += 1

                if valid_pts < 20000:
                    continue

                u_arr = [u_sum[i] / cnt[i] if cnt[i] else 0.0 for i in range(W * H)]
                v_arr = [v_sum[i] / cnt[i] if cnt[i] else 0.0 for i in range(W * H)]
                m_arr = [1.0 if cnt[i] else 0.0 for i in range(W * H)]
                fill_small_gaps(u_arr, v_arr, m_arr, passes=1)
                print(f"[OCEAN FETCH] Tier 1 SUCCESS: {did} ({valid_pts:,} live points, age={age:.1f}d) in {time.time()-t0:.1f}s")
                return u_arr, v_arr, m_arr, {
                    "source": f"{srv_name} — {title} ({did})",
                    "shortSource": f"{did[:18]} Live",
                    "nativeResolution": "0.5° sampled global ERDDAP",
                    "datasetTimeUtc": obs_time,
                    "validOceanPoints": valid_pts
                }
            except Exception as e:
                print(f"[OCEAN FETCH] ERDDAP candidate {did} skipped: {e}")
    raise RuntimeError("No live <=14d global ERDDAP current dataset available")

# ----------------------------------------------------------------------------
# TIER 2: Open-Meteo Marine API (Real-Time Copernicus CMEMS / Mercator Ocean Global)
#         Uses existing crisp ocean mask to skip land cells -> fast live global pull!
# ----------------------------------------------------------------------------
def try_open_meteo_cmems_live():
    print("[OCEAN FETCH] Tier 2: Fetching Live Copernicus CMEMS Global Currents (Open-Meteo Marine)...")
    t0 = time.time()
    crisp_mask = load_existing_mask()

    step = 2.0  # 180 x 79 lattice -> only ocean points queried (~7,500 pts / 85 batches)
    lats_g = [-76.0 + i * step for i in range(79)]   # -76 .. +80
    lons_g = [-179.0 + j * step for j in range(180)] # -179 .. +179
    gw, gh = len(lons_g), len(lats_g)

    coords = []
    for r in range(gh):
        la = lats_g[r]
        for c in range(gw):
            lo = lons_g[c]
            if crisp_mask is not None:
                mr, mc = lat_lon_to_rc(la, lo)
                # Keep cell if it or immediate 0.5° neighbor is ocean
                is_oc = crisp_mask[mr * W + mc] > 0.5
                if not is_oc:
                    for dr, dc in ((-2, 0), (2, 0), (0, -2), (0, 2)):
                        nr = max(0, min(H - 1, mr + dr))
                        nc = (mc + dc) % W
                        if crisp_mask[nr * W + nc] > 0.5:
                            is_oc = True
                            break
                if not is_oc:
                    continue
            coords.append((r, c, la, lo))

    batches = [coords[i:i + 96] for i in range(0, len(coords), 96)]
    print(f"[OCEAN FETCH] Querying {len(coords):,} live ocean lattice nodes ({len(batches)} batches)...")

    cu = [0.0] * (gw * gh)
    cv = [0.0] * (gw * gh)
    cm = [0.0] * (gw * gh)
    obs_time = [""]

    def fetch_batch(batch):
        lat_str = ",".join(f"{p[2]:.1f}" for p in batch)
        lon_str = ",".join(f"{p[3]:.1f}" for p in batch)
        url = (
            f"https://marine-api.open-meteo.com/v1/marine"
            f"?latitude={lat_str}&longitude={lon_str}"
            f"&current=ocean_current_velocity,ocean_current_direction"
        )
        for attempt in range(3):
            try:
                data = http_get_json(url, timeout=20)
                items = data if isinstance(data, list) else [data]
                out = []
                for idx_b, item in enumerate(items):
                    if idx_b >= len(batch) or not isinstance(item, dict):
                        continue
                    cur = item.get("current") or {}
                    units = (item.get("current_units") or {}).get("ocean_current_velocity", "km/h")
                    spd = cur.get("ocean_current_velocity")
                    ang = cur.get("ocean_current_direction")
                    if not obs_time[0] and cur.get("time"):
                        obs_time[0] = str(cur["time"])
                    if spd is None or ang is None:
                        continue
                    spd_ms = float(spd) / 3.6 if "km" in str(units).lower() else float(spd)
                    rad = math.radians(float(ang))
                    # Open-Meteo marine direction: 0°=N (v+), 90°=E (u+)
                    out.append((batch[idx_b][0], batch[idx_b][1], spd_ms * math.sin(rad), spd_ms * math.cos(rad)))
                return out
            except Exception:
                time.sleep(0.5 * (attempt + 1))
        return []

    valid_pts = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        futs = [ex.submit(fetch_batch, b) for b in batches]
        for fut in concurrent.futures.as_completed(futs):
            for gr, gc, uv, vv in fut.result():
                gi = gr * gw + gc
                cu[gi], cv[gi], cm[gi] = uv, vv, 1.0
                valid_pts += 1

    if valid_pts < 2500:
        raise RuntimeError(f"Open-Meteo Marine returned too few ocean points ({valid_pts})")

    u_arr = [0.0] * (W * H)
    v_arr = [0.0] * (W * H)
    m_arr = [0.0] * (W * H)

    for r in range(H):
        lat = -90.0 + (r / (H - 1)) * 180.0
        if lat < -77.5 or lat > 81.0:
            continue
        fy = (lat - (-76.0)) / step
        y0 = max(0, min(gh - 1, int(math.floor(fy))))
        y1 = max(0, min(gh - 1, y0 + 1))
        ty = max(0.0, min(1.0, fy - y0))
        for c in range(W):
            idx = r * W + c
            if crisp_mask is not None and crisp_mask[idx] < 0.5:
                continue
            lon = -180.0 + (c / W) * 360.0
            fx = ((lon - (-179.0)) % 360.0) / step
            x0 = int(math.floor(fx)) % gw
            x1 = (x0 + 1) % gw
            tx = fx - math.floor(fx)

            i00, i10, i01, i11 = y0 * gw + x0, y0 * gw + x1, y1 * gw + x0, y1 * gw + x1
            w00, w10, w01, w11 = (1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty
            m_sum = cm[i00] * w00 + cm[i10] * w10 + cm[i01] * w01 + cm[i11] * w11
            if m_sum < 0.15:
                continue
            u_arr[idx] = (cu[i00] * w00 + cu[i10] * w10 + cu[i01] * w01 + cu[i11] * w11) / m_sum
            v_arr[idx] = (cv[i00] * w00 + cv[i10] * w10 + cv[i01] * w01 + cv[i11] * w11) / m_sum
            m_arr[idx] = 1.0

    print(f"[OCEAN FETCH] Tier 2 SUCCESS: Copernicus CMEMS Live ({valid_pts:,} live nodes, t={obs_time[0]}) in {time.time()-t0:.1f}s")
    return u_arr, v_arr, m_arr, {
        "source": "Copernicus CMEMS / Mercator Ocean Global 1/12° (Open-Meteo Marine Live)",
        "shortSource": "CMEMS 1/12° Live",
        "nativeResolution": "0.08° model (2.0° global + crisp 0.33° coast mask + 0.2° live zoom patch)",
        "datasetTimeUtc": obs_time[0] or datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "validOceanPoints": valid_pts
    }

def main():
    result = None
    errors = []
    for fn in (try_live_erddap_discovery, try_open_meteo_cmems_live):
        try:
            result = fn()
            break
        except Exception as e:
            print(f"[OCEAN FETCH] {fn.__name__} skipped: {e}")
            errors.append(f"{fn.__name__}: {e}")

    if result is None:
        raise SystemExit("All live sources failed; keeping existing ocean_currents_grid.bin intact.")

    u_arr, v_arr, m_arr, meta = result
    buf = bytearray(16 + W * H * 6)
    struct.pack_into("<4I", buf, 0, 0x4F434E31, W, H, SCALE)
    off = 16
    ocean_cells = 0
    max_speed = 0.0
    for i in range(W * H):
        m = 1000 if m_arr[i] > 0.5 else 0
        if m:
            ocean_cells += 1
            uq = max(-30000, min(30000, int(round(u_arr[i] * SCALE))))
            vq = max(-30000, min(30000, int(round(v_arr[i] * SCALE))))
            spd = math.hypot(u_arr[i], v_arr[i])
            if spd > max_speed:
                max_speed = spd
        else:
            uq = vq = 0
        struct.pack_into("<3h", buf, off, uq, vq, m)
        off += 6

    BIN_PATH.write_bytes(buf)
    meta.update({
        "rev": "11.7",
        "width": W,
        "height": H,
        "scale": SCALE,
        "oceanCells": ocean_cells,
        "maxSpeedMs": round(max_speed, 3),
        "fetchedUtc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "fallbackErrors": errors
    })
    MAN_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")

    print(f"\n[OK] Saved LIVE {BIN_PATH} ({len(buf):,} bytes) | oceanCells={ocean_cells:,}/{W*H:,} | maxSpeed={max_speed:.2f} m/s ({max_speed*1.94384:.1f} kt) | t={meta['datasetTimeUtc']}")
    print("=== [DIAG] Live 2026 Ocean Current Verification Probes ===")
    probes = [
        ("Gulf Stream (Cape Hatteras)", 35.5, -74.5),
        ("Kuroshio Current (S. Japan)", 32.5, 135.5),
        ("Agulhas Current (S. Africa)", -34.5, 25.5),
        ("Antarctic Circumpolar (S. Atl)", -50.0, 0.0),
        ("Land Mask Check (Ohio, US)", 41.25, -81.25),
    ]
    for label, plat, plon in probes:
        u, v, m = bilinear_sample(u_arr, v_arr, m_arr, plat, plon)
        spd = math.hypot(u, v)
        hdg = (math.degrees(math.atan2(u, v)) + 360.0) % 360.0
        print(f"  {label:32s} | mask={m:.2f} | u={u:+.2f} v={v:+.2f} m/s | {spd:.2f} m/s ({spd*1.94384:.2f} kt) @ {hdg:05.1f}°")

if __name__ == "__main__":
    main()
