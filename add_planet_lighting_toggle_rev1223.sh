#!/usr/bin/env bash
set -euo pipefail

cd /home/home/Development/globe-desktop

FILES=(
  "solar/space_scene.js"
  "solar/catalog.js"
  "mercury_engine.js"
  "index.html"
)

# 1. Idempotent backups
for f in "${FILES[@]}"; do
  if [ -f "${f}.bak_pre1223" ]; then
    cp -f "${f}.bak_pre1223" "$f"
  elif [ -f "$f" ]; then
    cp -f "$f" "${f}.bak_pre1223"
  fi
done

python3 - <<'PY'
import re
from pathlib import Path

ROOT = Path.cwd()
NEW_REV = "REV 12.23"

# ----------------------------------------------------------------------------
# A. solar/space_scene.js — Add uNightFill + uFullLit uniforms & 3-mode toggle
# ----------------------------------------------------------------------------
spath = ROOT / "solar/space_scene.js"
ssrc = spath.read_text(encoding="utf-8")

# A1. Add uNightFill and uFullLit to createPlanetShaderMaterial uniforms
if "uNightFill:" not in ssrc:
    if "uLonOffset: { value: 0.0 }" in ssrc:
        ssrc = ssrc.replace(
            "uLonOffset: { value: 0.0 }",
            "uLonOffset: { value: 0.0 },\n      uNightFill: { value: 0.28 },\n      uFullLit: { value: 0.0 }",
            1,
        )
    else:
        ssrc = ssrc.replace(
            "uHasAtmo: { value: hasAtmo }",
            "uHasAtmo: { value: hasAtmo },\n      uNightFill: { value: 0.28 },\n      uFullLit: { value: 0.0 }",
            1,
        )

# A2. Patch createPlanetShaderMaterial's fragmentShader cleanly (matching its color space)
fn_idx = ssrc.find("function createPlanetShaderMaterial")
assert fn_idx != -1, "Could not locate createPlanetShaderMaterial in solar/space_scene.js"
fs_match = re.search(r"(fragmentShader:\s*`)(.*?)(`)", ssrc[fn_idx:], flags=re.DOTALL)
assert fs_match, "Could not locate fragmentShader template literal inside createPlanetShaderMaterial"

fs_body = fs_match.group(2)
if "uniform float uNightFill;" not in fs_body:
    assert "uniform float uHasAtmo;" in fs_body, "Could not find uHasAtmo in fragmentShader"
    fs_body = fs_body.replace(
        "uniform float uHasAtmo;",
        "uniform float uHasAtmo;\n      uniform float uNightFill;\n      uniform float uFullLit;",
        1,
    )

    has_cs_include = "#include <colorspace_fragment>" in fs_body
    has_manual_gamma = bool(re.search(r"pow\s*\([^)]*(?:1\.0\s*/\s*2\.2|0\.4545)", fs_body))

    if has_manual_gamma and not has_cs_include:
        tex_expr = "pow(max(texture2D(uMap, vUv).rgb, vec3(0.0)), vec3(1.0 / 2.2))"
    else:
        tex_expr = "texture2D(uMap, vUv).rgb"

    lighting_snippet = f"""
        // REV 12.23: Dark-side visibility lift & Full 360-deg inspection mode
        vec3 texBase1223 = {tex_expr};
        vec3 lifted1223 = max(gl_FragColor.rgb, texBase1223 * uNightFill);
        float limb1223 = 0.84 + 0.16 * max(dot(N, V), 0.0);
        vec3 fullLit1223 = texBase1223 * (1.06 * limb1223);
        gl_FragColor.rgb = mix(lifted1223, fullLit1223, uFullLit);
"""

    if has_cs_include:
        fs_body = fs_body.replace("#include <colorspace_fragment>", lighting_snippet + "        #include <colorspace_fragment>", 1)
    else:
        last_brace = fs_body.rfind("}")
        assert last_brace != -1, "Could not find closing brace of fragmentShader main()"
        fs_body = fs_body[:last_brace] + lighting_snippet + "      " + fs_body[last_brace:]

    abs_start = fn_idx + fs_match.start(2)
    abs_end = fn_idx + fs_match.end(2)
    ssrc = ssrc[:abs_start] + fs_body + ssrc[abs_end:]

    print("[OK] Patched createPlanetShaderMaterial fragmentShader (has_cs_include=%s, has_manual_gamma=%s)." % (has_cs_include, has_manual_gamma))
    print("--- Patched fragmentShader tail ---")
    for line in fs_body.strip().splitlines()[-14:]:
        print("  ", line)

# A3. Add 3-mode lighting controller & #btn-space-lighting handler before return statement
if "const planetLightingState =" not in ssrc:
    ret_anchor = "return { rootGroup, helioGroup, bodyMeshes,"
    assert ret_anchor in ssrc, "Could not find return statement in solar/space_scene.js"

    lighting_ctrl = r"""
  // --- REV 12.23: Universal Planet/Moon Dark-Side Lift & Full 360° Illumination Toggle ---
  const PLANET_LIGHTING_MODES = {
    night28:   { nightFill: 0.28, fullLit: 0.0, label: '☀️ Lit: Night +28%' },
    full:      { nightFill: 0.35, fullLit: 1.0, label: '☀️ Lit: Full 360°' },
    realistic: { nightFill: 0.05, fullLit: 0.0, label: '☀️ Lit: Realistic' }
  };
  const LIGHTING_ORDER = ['night28', 'full', 'realistic'];
  const planetLightingState = { mode: 'night28' };

  function applyPlanetLightingState() {
    const cfg = PLANET_LIGHTING_MODES[planetLightingState.mode] || PLANET_LIGHTING_MODES.night28;
    const applyMat = (m) => {
      if (!m || !m.uniforms) return;
      if (m.uniforms.uNightFill) m.uniforms.uNightFill.value = cfg.nightFill;
      if (m.uniforms.uFullLit) m.uniforms.uFullLit.value = cfg.fullLit;
    };
    for (const grp of bodyMeshes.values()) {
      if (!grp) continue;
      if (grp.userData && grp.userData.shaderMat) applyMat(grp.userData.shaderMat);
      grp.traverse((ch) => {
        if (!ch.material) return;
        const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
        for (const m of mats) applyMat(m);
      });
    }
    const btn = document.getElementById('btn-space-lighting');
    if (btn) {
      btn.textContent = cfg.label;
      btn.classList.toggle('active', planetLightingState.mode !== 'realistic');
    }
    window.__PLANET_LIGHTING_DIAG = {
      rev: '12.23',
      mode: planetLightingState.mode,
      nightFill: cfg.nightFill,
      fullLit: cfg.fullLit
    };
  }

  function setPlanetLightingMode(mode) {
    if (!PLANET_LIGHTING_MODES[mode]) return planetLightingState.mode;
    planetLightingState.mode = mode;
    applyPlanetLightingState();
    return planetLightingState.mode;
  }

  function getPlanetLightingMode() {
    return planetLightingState.mode;
  }

  window.__setSpaceLightingMode = setPlanetLightingMode;
  const _litBtn = document.getElementById('btn-space-lighting');
  if (_litBtn && !_litBtn.dataset.litWired1223) {
    _litBtn.dataset.litWired1223 = '1';
    _litBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const idx = LIGHTING_ORDER.indexOf(planetLightingState.mode);
      const next = LIGHTING_ORDER[(idx + 1) % LIGHTING_ORDER.length];
      setPlanetLightingMode(next);
    });
  }
  applyPlanetLightingState();

  """
    ssrc = ssrc.replace(ret_anchor, lighting_ctrl + ret_anchor, 1)
    ssrc = ssrc.replace(
        "refreshLiveSunSdo };",
        "refreshLiveSunSdo, setPlanetLightingMode, getPlanetLightingMode };",
        1,
    )

spath.write_text(ssrc, encoding="utf-8")
print("[OK] Added 3-mode planet lighting controller to solar/space_scene.js.")

# ----------------------------------------------------------------------------
# B. solar/catalog.js — Add sunlit ray craters (Fonteyn, Xiao Zhao, Hokusai)
# ----------------------------------------------------------------------------
cpath = ROOT / "solar/catalog.js"
csrc = cpath.read_text(encoding="utf-8")

old_merc_lm = re.compile(
    r"(id:\s*'mercury'.*?landmarks:\s*\[)(.*?)(\n\s*\])",
    re.DOTALL,
)
assert old_merc_lm.search(csrc), "Could not find Mercury landmarks array in solar/catalog.js"

new_lm_body = """
      { name: 'Caloris Basin (1,550 km)', lat: 31.65, lon: 162.0 },
      { name: 'Pantheon Fossae', lat: 30.2, lon: 162.8 },
      { name: 'Rachmaninoff Basin', lat: 27.6, lon: 57.6 },
      { name: 'Rembrandt Basin', lat: -32.9, lon: 87.9 },
      { name: 'Fonteyn Crater (Rays)', lat: 32.8, lon: 95.6 },
      { name: 'Xiao Zhao Crater (Rays)', lat: 10.6, lon: 123.8 },
      { name: 'Hokusai Crater (Rays)', lat: 57.8, lon: 16.7 },
      { name: 'Kuiper Crater', lat: -11.3, lon: -31.1 },
      { name: 'Debussy Crater', lat: -33.9, lon: 12.5 },
      { name: 'Discovery Rupes', lat: -56.3, lon: -38.3 },
      { name: 'Borealis Planitia', lat: 73.4, lon: -79.5 }"""

csrc = old_merc_lm.sub(lambda m: f"{m.group(1)}{new_lm_body}{m.group(3)}", csrc, count=1)
cpath.write_text(csrc, encoding="utf-8")
print("[OK] Updated Mercury landmarks (11 IAU features including Fonteyn, Xiao Zhao & Hokusai) in solar/catalog.js.")

# ----------------------------------------------------------------------------
# C. mercury_engine.js — Align Rachmaninoff (+57.6) & Caloris (+31.65)
# ----------------------------------------------------------------------------
mpath = ROOT / "mercury_engine.js"
msrc = mpath.read_text(encoding="utf-8")
msrc = re.sub(
    r'(callSign:\s*"CALORIS PLANITIA".*?lat:\s*)[0-9.-]+(,\s*lon:\s*)[0-9.-]+',
    r'\g<1>31.65\g<2>162.0',
    msrc,
    count=1,
    flags=re.DOTALL,
)
msrc = re.sub(
    r'(callSign:\s*"RACHMANINOFF BASIN".*?lat:\s*27\.6,\s*lon:\s*)[0-9.-]+',
    r'\g<1>57.6',
    msrc,
    count=1,
    flags=re.DOTALL,
)
mpath.write_text(msrc, encoding="utf-8")
print("[OK] Synced exact IAU coordinates in mercury_engine.js.")

# ----------------------------------------------------------------------------
# D. index.html — Add #btn-space-lighting toggle, hide in SUN view & bump REV 12.23
# ----------------------------------------------------------------------------
ipath = ROOT / "index.html"
isrc = ipath.read_text(encoding="utf-8")

if 'id="btn-space-lighting"' not in isrc:
    lbl_btn_anchor = 'id="btn-space-labels-toggle"'
    idx_lbl = isrc.find(lbl_btn_anchor)
    assert idx_lbl != -1, "Could not locate #btn-space-labels-toggle in index.html"
    end_btn = isrc.find("</button>", idx_lbl) + len("</button>")
    lit_btn_html = (
        '\n      <button id="btn-space-lighting" class="btn-toggle active" '
        'style="border-color:#fde047; color:#fef08a;" '
        'title="Cycle Planet/Moon Illumination: Night +28% (Visible Dark Side) / Full 360° Lit / Realistic Phase">'
        '☀️ Lit: Night +28%</button>'
    )
    isrc = isrc[:end_btn] + lit_btn_html + isrc[end_btn:]

if 'body[data-ui-context="SUN"] #btn-space-lighting' not in isrc:
    isrc = isrc.replace(
        'body[data-ui-context="SUN"] #btn-space-belts,',
        'body[data-ui-context="SUN"] #btn-space-lighting,\n    body[data-ui-context="SUN"] #btn-space-belts,',
        1,
    )

isrc = re.sub(
    r'(<span class="osm-pill" id="gui-version-pill"[^>]*>)REV\s*[0-9.]+(</span>)',
    rf"\g<1>{NEW_REV}\g<2>",
    isrc,
    count=1,
)
ipath.write_text(isrc, encoding="utf-8")
print(f"[OK] Added #btn-space-lighting toggle and updated index.html to {NEW_REV}.")

# ----------------------------------------------------------------------------
# E. Sync index.html into Globe XML Prompt.xml
# ----------------------------------------------------------------------------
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

# 2. Syntax verification with automatic rollback
FAILED=0
for f in "solar/space_scene.js" "solar/catalog.js" "mercury_engine.js"; do
  if ! node --check "$f"; then
    echo "[ERROR] Syntax check failed for $f"
    FAILED=1
  fi
done

if [ "$FAILED" -ne 0 ]; then
  echo "[ROLLBACK] Restoring pre-12.23 backups..."
  for f in "${FILES[@]}"; do
    [ -f "${f}.bak_pre1223" ] && cp -f "${f}.bak_pre1223" "$f"
  done
  exit 1
fi

echo "[DONE] REV 12.23 applied and syntax-verified."
