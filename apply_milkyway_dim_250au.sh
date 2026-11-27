#!/usr/bin/env bash
set -euo pipefail

cd /home/home/Development/globe-desktop

python3 - <<'PY'
import re
from pathlib import Path

ROOT = Path.cwd()
NEW_REV = "REV 12.2"

# 1. Clean up any broken regex injections in helper files that caused the blank screen
for rel in ["solar/space_navigator.js", "context_ui_engine.js", "celestial_sky_engine.js"]:
    p = ROOT / rel
    if not p.exists():
        continue
    src = p.read_text(encoding="utf-8")
    orig = src
    src = re.sub(
        r"\s*if\s*\(typeof window\.__updateMilkyWay250AuDimming === 'function'\)\s*\{\s*window\.__updateMilkyWay250AuDimming\(\);\s*\}",
        "",
        src,
    )
    src = re.sub(
        r"\n?\s*try\s*\{\s*/\*\s*tag milky way\s*\*/\s*\}\s*catch\(_e\)\s*\{\}",
        "",
        src,
    )
    src = re.sub(
        r"\n?\s*if\s*\(\w+\s*&&\s*\w+\.userData\)\s*\{\s*\w+\.userData\.isMilkyWay\s*=\s*true;[^}]*\}",
        "",
        src,
    )
    if src != orig:
        p.write_text(src, encoding="utf-8")
        print(f"[CLEANED] {rel}")

# 2. Patch renderer.js with a safe, skybox-only 50% Milky Way dimmer for 250 AU view
renderer_path = ROOT / "renderer.js"
if not renderer_path.exists():
    raise FileNotFoundError(f"renderer.js not found in {ROOT}")

rsrc = renderer_path.read_text(encoding="utf-8")

rsrc = re.sub(
    r"\n?\(function installMilkyWay250AuDimmer\(\)\s*\{.*?\}\)\(\);\n?",
    "\n",
    rsrc,
    flags=re.DOTALL,
)
rsrc = re.sub(
    r"\n?\s*if\s*\(typeof window\.__updateMilkyWay250AuDimming === ['\"]function['\"]\)\s*\{\s*window\.__updateMilkyWay250AuDimming\([^)]*\);\s*\}",
    "",
    rsrc,
    flags=re.DOTALL,
)

dimmer_block = """
(function installMilkyWay250AuDimmer() {
  const DIM_FACTOR = 0.5;
  const MW_UNIFORM_KEYS = [
    "uMilkyWayDim", "uMilkyWayOpacity", "uMilkyWayBrightness",
    "uGalaxyOpacity", "uGalaxyBrightness", "uBandOpacity",
    "uDim", "uOpacity", "uBrightness", "uGain", "uIntensity"
  ];

  function is250AuOverviewActive(cam) {
    if (typeof document !== "undefined" && document.body && document.body.dataset.uiContext === "OVERVIEW_250AU") {
      return true;
    }
    return Boolean(cam && cam.position && cam.position.length() > 80000);
  }

  function isMilkyWayNode(node) {
    if (!node) return false;
    const nodeName = String(node.name || "").toLowerCase();
    if (nodeName.includes("milky") || nodeName.includes("galaxy") || nodeName.includes("galactic")) {
      return true;
    }
    if (node.userData && (node.userData.isMilkyWay || node.userData.layer === "milkyWay")) {
      return true;
    }
    const mats = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
    for (const m of mats) {
      if (!m) continue;
      const matName = String(m.name || "").toLowerCase();
      if (matName.includes("milky") || matName.includes("galaxy") || matName.includes("galactic")) {
        return true;
      }
      if (m.userData && (m.userData.isMilkyWay || m.userData.layer === "milkyWay")) {
        return true;
      }
      if (node.isMesh && !node.isPoints && (m.map || (m.uniforms && (m.uniforms.uMilkyWayMap || m.uniforms.uGalaxyMap)))) {
        return true;
      }
    }
    return false;
  }

  function applyDimToMaterial(mat, factor) {
    if (!mat) return;
    mat.userData = mat.userData || {};
    if (mat.userData._mwOrigOpacity === undefined && typeof mat.opacity === "number") {
      mat.userData._mwOrigOpacity = mat.opacity;
      mat.userData._mwOrigTransparent = Boolean(mat.transparent);
    }
    if (typeof mat.userData._mwOrigOpacity === "number") {
      const nextOpacity = mat.userData._mwOrigOpacity * factor;
      if (mat.opacity !== nextOpacity) {
        mat.opacity = nextOpacity;
        mat.transparent = factor < 1.0 ? true : Boolean(mat.userData._mwOrigTransparent);
        mat.needsUpdate = true;
      }
    }
    if (mat.color && mat.color.isColor) {
      if (!mat.userData._mwOrigColor) {
        mat.userData._mwOrigColor = mat.color.clone();
      }
      mat.color.copy(mat.userData._mwOrigColor).multiplyScalar(factor);
    }
    if (mat.uniforms) {
      for (const key of MW_UNIFORM_KEYS) {
        const u = mat.uniforms[key];
        if (u && typeof u.value === "number") {
          if (u._mwOrigVal === undefined) u._mwOrigVal = u.value;
          u.value = u._mwOrigVal * factor;
        }
      }
    }
  }

  window.__updateMilkyWay250AuDimming = function (cam) {
    const active250 = is250AuOverviewActive(cam);
    const factor = active250 ? DIM_FACTOR : 1.0;
    const roots = typeof __capturedSkyNodes !== "undefined" && Array.isArray(__capturedSkyNodes)
      ? __capturedSkyNodes
      : [];
    let matchedCount = 0;

    for (const root of roots) {
      if (!root) continue;
      root.traverse((node) => {
        if (!isMilkyWayNode(node)) return;
        matchedCount++;
        const mats = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
        for (const m of mats) applyDimToMaterial(m, factor);
      });
    }

    if (window.__SKYBOX_DIAGNOSTICS) {
      window.__SKYBOX_DIAGNOSTICS.milkyWay250AuDim = { active250, factor, matchedCount };
    }
  };
})();
"""

render_anchor = "  const __origRender64 = renderer.render.bind(renderer);"
scale_anchor = """    if (typeof window.__enforceTrueSolarSystemScale === 'function') {
      window.__enforceTrueSolarSystemScale();
    }"""

assert render_anchor in rsrc, "Anchor __origRender64 not found in renderer.js"
assert scale_anchor in rsrc, "Anchor __enforceTrueSolarSystemScale not found in renderer.js"

rsrc = rsrc.replace(render_anchor, dimmer_block + "\n" + render_anchor, 1)
rsrc = rsrc.replace(
    scale_anchor,
    scale_anchor + "\n    if (typeof window.__updateMilkyWay250AuDimming === 'function') {\n      window.__updateMilkyWay250AuDimming(cam);\n    }",
    1,
)
renderer_path.write_text(rsrc, encoding="utf-8")
print("[OK] Patched renderer.js with skybox-only 250 AU Milky Way 50% dim.")

# 3. Update GUI revision badge in index.html to REV 12.2
index_path = ROOT / "index.html"
if index_path.exists():
    idx = index_path.read_text(encoding="utf-8")
    idx_new = re.sub(
        r'(<span class="osm-pill" id="gui-version-pill"[^>]*>)REV\s*[0-9.]+(</span>)',
        rf"\g<1>{NEW_REV}\g<2>",
        idx,
        count=1,
    )
    if idx_new != idx:
        index_path.write_text(idx_new, encoding="utf-8")
        print(f"[OK] Updated index.html to {NEW_REV}.")

# 4. Sync <file> CDATA blocks in Globe XML Prompt.xml
xml_path = ROOT / "Globe XML Prompt.xml"
if xml_path.exists():
    xsrc = xml_path.read_text(encoding="utf-8")
    for rel in ["index.html", "renderer.js"]:
        fp = ROOT / rel
        if fp.exists():
            pat = re.compile(
                rf'(<file\s+path="{re.escape(rel)}"[^>]*>\s*<!\[CDATA\[)(.*?)(\]\]>\s*</file>)',
                re.DOTALL,
            )
            if pat.search(xsrc):
                content = fp.read_text(encoding="utf-8")
                xsrc = pat.sub(lambda m, c=content: f"{m.group(1)}\n{c}\n      {m.group(3)}", xsrc, count=1)
                print(f"[OK] Synced {rel} into Globe XML Prompt.xml.")
    xml_path.write_text(xsrc, encoding="utf-8")
PY

echo "[CHECK] Running Node.js syntax checks..."
node --check renderer.js
for f in celestial_sky_engine.js solar/space_navigator.js context_ui_engine.js; do
  if [ -f "$f" ]; then
    node --check "$f"
    echo "[OK] Syntax valid: $f"
  fi
done
echo "[DONE] Cleanly repaired and applied REV 12.2 (Milky Way 50% dim in 250 AU view)."
