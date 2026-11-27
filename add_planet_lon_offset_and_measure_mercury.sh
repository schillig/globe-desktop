#!/usr/bin/env bash
set -euo pipefail

cd /home/home/Development/globe-desktop

FILES=(
  "solar/space_scene.js"
  "index.html"
)

# 1. Idempotent backups
for f in "${FILES[@]}"; do
  if [ -f "${f}.bak_pre1221" ]; then
    cp -f "${f}.bak_pre1221" "$f"
  elif [ -f "$f" ]; then
    cp -f "$f" "${f}.bak_pre1221"
  fi
done

# 2. Add uLonOffset uniform + live calibrator to solar/space_scene.js & bump index.html -> REV 12.21
python3 - <<'PY'
import re
from pathlib import Path

ROOT = Path.cwd()
NEW_REV = "REV 12.21"

spath = ROOT / "solar/space_scene.js"
ssrc = spath.read_text(encoding="utf-8")

# A. Add uLonOffset uniform to createPlanetShaderMaterial
if "uLonOffset:" not in ssrc:
    old_uni = "      uHasAtmo: { value: hasAtmo }\n    },"
    new_uni = "      uHasAtmo: { value: hasAtmo },\n      uLonOffset: { value: 0.0 }\n    },"
    assert old_uni in ssrc, "Could not find uHasAtmo uniform anchor in solar/space_scene.js"
    ssrc = ssrc.replace(old_uni, new_uni, 1)

    old_vs = "      varying vec2 vUv;\n"
    new_vs = "      uniform float uLonOffset;\n      varying vec2 vUv;\n"
    assert old_vs in ssrc, "Could not find varying vec2 vUv in vertexShader"
    ssrc = ssrc.replace(old_vs, new_vs, 1)

    old_uv = "        vUv = uv;\n"
    new_uv = "        vUv = vec2(uv.x + uLonOffset, uv.y);\n"
    assert old_uv in ssrc, "Could not find vUv = uv; in vertexShader"
    ssrc = ssrc.replace(old_uv, new_uv, 1)

# B. Track per-mode Mercury longitude offset & expose live DevTools helper
if "lonOffsetDeg:" not in ssrc:
    old_ma = "    loaded: { truecolor: false, enhanced: false, relief: false }\n  };"
    new_ma = "    loaded: { truecolor: false, enhanced: false, relief: false },\n    lonOffsetDeg: { truecolor: 0.0, enhanced: 0.0 }\n  };"
    assert old_ma in ssrc, "Could not find mercuryAssets block in solar/space_scene.js"
    ssrc = ssrc.replace(old_ma, new_ma, 1)

if "u.uLonOffset" not in ssrc:
    old_apply = "    if (activeTex && u.uMap) {\n      u.uMap.value = activeTex;\n    }"
    new_apply = """    if (activeTex && u.uMap) {
      u.uMap.value = activeTex;
    }
    if (u.uLonOffset) {
      const deg = (mercuryAssets.mode === 'enhanced')
        ? (mercuryAssets.lonOffsetDeg?.enhanced || 0.0)
        : (mercuryAssets.lonOffsetDeg?.truecolor || 0.0);
      u.uLonOffset.value = deg / 360.0;
    }"""
    assert old_apply in ssrc, "Could not find activeTex anchor in applyMercuryTextureState()"
    ssrc = ssrc.replace(old_apply, new_apply, 1)

if "window.__setMercuryLonOffset" not in ssrc:
    old_diag = "      maxGpuTextureSize: (renderer && renderer.capabilities) ? renderer.capabilities.maxTextureSize : 'unknown'\n    };"
    new_diag = """      lonOffsetDeg: { ...mercuryAssets.lonOffsetDeg },
      maxGpuTextureSize: (renderer && renderer.capabilities) ? renderer.capabilities.maxTextureSize : 'unknown'
    };
    window.__setMercuryLonOffset = (deg, mode = mercuryAssets.mode) => {
      const key = (mode === 'enhanced') ? 'enhanced' : 'truecolor';
      mercuryAssets.lonOffsetDeg[key] = Number(deg) || 0.0;
      applyMercuryTextureState();
      return window.__MERCURY_HIRES_DIAG;
    };"""
    assert old_diag in ssrc, "Could not find __MERCURY_HIRES_DIAG anchor in solar/space_scene.js"
    ssrc = ssrc.replace(old_diag, new_diag, 1)

spath.write_text(ssrc, encoding="utf-8")
print("[OK] Added uLonOffset shader uniform & window.__setMercuryLonOffset() to solar/space_scene.js.")

# C. Bump index.html -> REV 12.21 and sync into Globe XML Prompt.xml
ipath = ROOT / "index.html"
isrc = ipath.read_text(encoding="utf-8")
isrc = re.sub(
    r'(<span class="osm-pill" id="gui-version-pill"[^>]*>)REV\s*[0-9.]+(</span>)',
    rf"\g<1>{NEW_REV}\g<2>",
    isrc,
    count=1,
)
ipath.write_text(isrc, encoding="utf-8")
print(f"[OK] Updated index.html to {NEW_REV}.")

xml_path = ROOT / "Globe XML Prompt.xml"
if xml_path.exists():
    xsrc = xml_path.read_text(encoding="utf-8")
    pat = re.compile(
        r'(<file\s+path="index\.html"[^>]*>\s*<!\[CDATA\[)(.*?)(\]\]>\s*</file>)',
        re.DOTALL,
    )
    if pat.search(xsrc):
        content = ipath.read_text(encoding="utf-8")
        xsrc = pat.sub(lambda m, c=content: f"{m.group(1)}\n{c}\n      {m.group(3)}", xsrc, count=1)
        xml_path.write_text(xsrc, encoding="utf-8")
        print("[OK] Synced index.html into Globe XML Prompt.xml.")
PY

# 3. Syntax verification with automatic rollback
if ! node --check solar/space_scene.js; then
  echo "[ROLLBACK] Syntax check failed for solar/space_scene.js"
  for f in "${FILES[@]}"; do
    [ -f "${f}.bak_pre1221" ] && cp -f "${f}.bak_pre1221" "$f"
  done
  exit 1
fi

echo "[DONE] REV 12.21 applied and syntax-verified."
echo ""
echo "=== MERCURY TEXTURE PRIME-MERIDIAN CALIBRATION PROBE ==="
python3 - <<'PY2'
from pathlib import Path
from PIL import Image

def analyze_texture(path):
    im = Image.open(path).convert("L").resize((360, 180), Image.Resampling.BILINEAR)
    px = im.load()

    def top_bright_lons(lat_min, lat_max, min_sep=18):
        y0 = max(0, int(round(90 - lat_max)))
        y1 = min(179, int(round(90 - lat_min)))
        scores = []
        for x in range(360):
            vals = [px[x, y] for y in range(y0, y1 + 1)]
            peak = max(vals)
            # Contrast vs 10-deg neighborhood
            bg = []
            for dx in (-10, -6, 6, 10):
                xx = (x + dx) % 360
                bg.extend(px[xx, y] for y in range(y0, y1 + 1))
            contrast = peak - (sum(bg) / len(bg))
            scores.append((contrast, peak, x))
        scores.sort(reverse=True)
        picked = []
        for c, p, x in scores:
            if all(min(abs(x - ox), 360 - abs(x - ox)) >= min_sep for _, _, ox in picked):
                picked.append((c, p, x))
            if len(picked) >= 4:
                break
        return [(x - 180, round(x / 360.0, 3), int(p), round(c, 1)) for c, p, x in picked]

    # Caloris Planitia: ~34-deg wide smooth/bright patch centered around lat +30..+32
    cal_scores = []
    for cx in range(360):
        vals = []
        grads = []
        for dx in range(-14, 15, 2):
            xx = (cx + dx) % 360
            for lat in range(22, 41, 2):
                y = 90 - lat
                v = px[xx, y]
                vals.append(v)
                grads.append(abs(px[(xx + 1) % 360, y] - v) + abs(px[xx, y + 1] - v))
        mean_v = sum(vals) / len(vals)
        mean_g = sum(grads) / len(grads)
        # Smooth + relatively bright floor stands out sharply on Mercury
        cal_scores.append((mean_v - 3.5 * mean_g, mean_v, mean_g, cx))
    cal_scores.sort(reverse=True)
    cal_picked = []
    for sc, mv, mg, x in cal_scores:
        if all(min(abs(x - ox), 360 - abs(x - ox)) >= 25 for _, _, _, ox in cal_picked):
            cal_picked.append((sc, mv, mg, x))
        if len(cal_picked) >= 3:
            break

    print(f"\nFile: {path.name}")
    print("  Bright ray candidates at Kuiper lat (-13..-9)  [IAU: -31.1 E / +31.1 W]:")
    for lon, u, p, c in top_bright_lons(-13, -9):
        print(f"    lon={lon:+4d} deg (u={u:.3f})  peak={p}  contrast=+{c}")
    print("  Bright ray candidates at Debussy lat (-36..-32) [IAU: +12.5 E / -12.5 W]:")
    for lon, u, p, c in top_bright_lons(-36, -32):
        print(f"    lon={lon:+4d} deg (u={u:.3f})  peak={p}  contrast=+{c}")
    print("  Bright ray candidates at Hokusai lat (+56..+60) [IAU: +16.7 E / -16.7 W]:")
    for lon, u, p, c in top_bright_lons(56, 60):
        print(f"    lon={lon:+4d} deg (u={u:.3f})  peak={p}  contrast=+{c}")
    print("  Smooth-floor Caloris candidates (+22..+40 lat) [IAU: +162.8..+170.2 E]:")
    for sc, mv, mg, x in cal_picked:
        print(f"    lon={x-180:+4d} deg (u={x/360.0:.3f})  mean={mv:.1f}  roughness={mg:.2f}")

for fname in ["mercury_8k_truecolor.jpg", "mercury_4k_enhanced.jpg"]:
    p = Path("assets/textures") / fname
    if p.exists():
        analyze_texture(p)
PY2
