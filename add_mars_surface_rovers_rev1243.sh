#!/usr/bin/env bash
set -euo pipefail

cd /home/home/Development/globe-desktop

FILES=(
  "mars_spacecraft_engine.js"
  "active_data_ledger_engine.js"
  "index.html"
)

# 1. Idempotent backups
for f in "${FILES[@]}"; do
  if [ -f "${f}.bak_pre1243" ]; then
    cp -f "${f}.bak_pre1243" "$f"
  elif [ -f "$f" ]; then
    cp -f "$f" "${f}.bak_pre1243"
  fi
done

# 2. Patch mars_spacecraft_engine.js, active_data_ledger_engine.js, index.html -> REV 12.43
python3 - <<'PY'
import re
from pathlib import Path

ROOT = Path.cwd()
NEW_REV = "REV 12.43"

# ----------------------------------------------------------------------------
# A. mars_spacecraft_engine.js — Add live surface-locked Perseverance & Curiosity rovers
# ----------------------------------------------------------------------------
mpath = ROOT / "mars_spacecraft_engine.js"
msrc = mpath.read_text(encoding="utf-8")

rover_defs = r"""
// === [START: MARS_SURFACE_ROVERS_REV1243] ===
const MARTIAN_SOL_MS = 88775244; // 24h 39m 35.244s

export const MARS_SURFACE_ROVERS = [
  {
    id: 'PERSEVERANCE',
    callSign: 'PERSEVERANCE',
    name: 'Mars 2020 Perseverance Rover (NASA / JPL)',
    agency: 'NASA / JPL',
    siteName: 'Jezero Crater (Western Rim)',
    lat: 18.447,
    lon: 77.402,
    landingEpochMs: Date.UTC(2021, 1, 18, 20, 55, 0),
    distanceKm: 45.25,
    elevationM: -1936,
    climbedM: 634,
    colorHex: '#4ade80',
    statusBadge: 'LIVE ROVER',
    powerSpec: 'MMRTG (~110 W nuclear) • 1,025 kg',
    commsSpec: 'UHF ~400 MHz (2 Mbps via MRO/TGO/MAVEN) • X-Band Direct',
    instruments: 'Mastcam-Z, SuperCam, PIXL, SHERLOC, RIMFAX GPR, MEDA Weather, Sample Caching',
    notes: 'Set new off-world driving record (45.25 km, surpassing Opportunity) while ascending Jezero Crater western rim.',
    url: 'https://science.nasa.gov/mission/mars-2020-perseverance/'
  },
  {
    id: 'CURIOSITY',
    callSign: 'CURIOSITY',
    name: 'Mars Science Laboratory Curiosity Rover (NASA / JPL)',
    agency: 'NASA / JPL',
    siteName: 'Gale Crater (Mount Sharp / Aeolis Mons)',
    lat: -4.700,
    lon: 137.390,
    landingEpochMs: Date.UTC(2012, 7, 6, 5, 17, 57),
    distanceKm: 38.35,
    elevationM: -3469,
    climbedM: 1032,
    colorHex: '#facc15',
    statusBadge: 'LIVE ROVER',
    powerSpec: 'MMRTG (~110 W nuclear) • 899 kg',
    commsSpec: 'UHF ~400 MHz (via MRO/MAVEN/TGO) • X-Band Direct',
    instruments: 'Mastcam, ChemCam, MAHLI, APXS, CheMin, SAM Lab, RAD, REMS Weather, DAN',
    notes: 'Ascending the lower sedimentary slopes of Mount Sharp (+1,032 m climbed since 2012 landing).',
    url: 'https://science.nasa.gov/mission/msl-curiosity/'
  }
];

function computeRoverSol(rover, simTimeMs) {
  return Math.max(0, Math.floor((simTimeMs - rover.landingEpochMs) / MARTIAN_SOL_MS));
}

function marsLatLonToLocalUnitVec(lat, lon, target = new THREE.Vector3()) {
  const phi = (90.0 - lat) * DEG2RAD;
  const theta = (lon + 180.0) * DEG2RAD;
  const sinPhi = Math.sin(phi);
  return target.set(
    -sinPhi * Math.cos(theta),
     Math.cos(phi),
     sinPhi * Math.sin(theta)
  );
}

function renderMarsRoverCard(rv, simTimeMs) {
  const card = document.getElementById('selected-card');
  if (!card || !rv) return;
  const sol = computeRoverSol(rv, simTimeMs);
  card.style.display = 'block';
  card.style.borderColor = rv.colorHex || '#4ade80';

  const linkHtml = rv.url
    ? ` <a href="#" id="btn-open-mars-rover-url" style="color:#fde047; font-size:11px; text-decoration:underline; margin-left:8px;">[Mission Page ↗]</a>`
    : '';

  document.getElementById('card-name').innerHTML =
    `🚗 ${rv.name} <span style="color:#4ade80; font-size:10.5px; font-family:monospace;">[SOL ${sol.toLocaleString()} • ${rv.statusBadge}]</span>` + linkHtml;

  document.getElementById('card-details').innerHTML =
    `<b>Landing / Traverse Site:</b> <span style="color:#fde047; font-weight:700;">${rv.siteName}</span> &bull; ` +
    `<b>Coords:</b> <span style="color:#7dd3fc; font-family:monospace;">${rv.lat.toFixed(3)}°, ${rv.lon.toFixed(3)}°</span><br/>` +
    `<b>Mission Sol:</b> <span style="color:#a7f3d0; font-family:monospace; font-weight:800;">Sol ${sol.toLocaleString()}</span> &bull; ` +
    `<b>Odometer:</b> <span style="color:#fde047; font-family:monospace; font-weight:800;">${rv.distanceKm.toFixed(2)} km</span> &bull; ` +
    `<b>Elevation:</b> <span style="color:#cbd5e1; font-family:monospace;">${rv.elevationM} m (+${rv.climbedM} m climbed)</span><br/>` +
    `<b>Power &amp; Mass:</b> <span style="color:#fde68a; font-family:monospace;">${rv.powerSpec}</span><br/>` +
    `<b>Comms:</b> <span style="color:#cbd5e1; font-family:monospace;">${rv.commsSpec}</span><br/>` +
    `<b>Science Payload:</b> <span style="color:#cbd5e1;">${rv.instruments}</span><br/>` +
    `<b>Status:</b> <span style="color:#a7f3d0;">${rv.notes}</span>`;

  document.getElementById('btn-open-mars-rover-url')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    if (window.globeDesktopAPI && typeof window.globeDesktopAPI.openExternalUrl === 'function') {
      window.globeDesktopAPI.openExternalUrl(rv.url);
    } else {
      window.open(rv.url, '_blank', 'noopener');
    }
  });
}
// === [END: MARS_SURFACE_ROVERS_REV1243] ===
"""

if "MARS_SURFACE_ROVERS_REV1243" not in msrc:
    anchor_export = "export function initMarsSpacecraftEngine"
    assert anchor_export in msrc, "Could not find initMarsSpacecraftEngine in mars_spacecraft_engine.js"
    msrc = msrc.replace(anchor_export, rover_defs + "\n" + anchor_export, 1)

    # Track hovered/selected rover alongside hoveredSc/selectedSc
    msrc = msrc.replace(
        "let hoveredSc = null;\n  let selectedSc = null;",
        "let hoveredSc = null;\n  let selectedSc = null;\n  let hoveredRover = null;\n  let selectedRover = null;\n  const tmpRoverLocal = new THREE.Vector3();\n  const tmpRoverNorm = new THREE.Vector3();\n  const tmpCamToRover = new THREE.Vector3();",
        1,
    )

    # Add rover hover detection inside pointermove
    hover_anchor = "hoveredSc = hit;"
    rover_hover_code = """hoveredSc = hit;
    let hitRv = null;
    if (!hit) {
      for (const rv of MARS_SURFACE_ROVERS) {
        if (!rv._visible2D) continue;
        const b = rv._box;
        if (b && e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) {
          hitRv = rv;
          break;
        }
        if (Math.hypot((rv._sx || 0) - e.clientX, (rv._sy || 0) - e.clientY) <= 13) {
          hitRv = rv;
          break;
        }
      }
    }
    hoveredRover = hitRv;
    if (hitRv && tooltipEl) {
      const sol = computeRoverSol(hitRv, getSimTimeMsFallback());
      tooltipEl.style.display = 'block';
      tooltipEl.style.left = `${e.clientX}px`;
      tooltipEl.style.right = 'auto';
      tooltipEl.style.top = `${Math.max(18, Math.min(window.innerHeight - 170, e.clientY))}px`;
      tooltipEl.style.bottom = 'auto';
      tooltipEl.style.transform = e.clientX < 310 ? 'translate(18px, -12px)' : 'translate(calc(-100% - 18px), -12px)';
      tooltipEl.style.borderColor = hitRv.colorHex;
      tooltipEl.innerHTML =
        `<div class="tt-header"><span class="tt-call" style="color:${hitRv.colorHex};">🚗 ${hitRv.callSign}</span>` +
        `<span class="tt-freq" style="color:#4ade80;">SOL ${sol.toLocaleString()}</span></div>` +
        `<div class="tt-meta"><b style="color:#fff;">${hitRv.siteName}</b><br/>` +
        `<span style="color:#a7f3d0; font-family:monospace;">${hitRv.distanceKm.toFixed(2)} km driven • ${hitRv.elevationM} m elev</span><br/>` +
        `${hitRv.notes}<br/><i style="color:#94a3b8;">Click for full rover telemetry</i></div>`;
      renderer.domElement.style.cursor = 'pointer';
    }"""
    msrc = msrc.replace(hover_anchor, rover_hover_code, 1)

    # Add rover click handling
    click_anchor = """    if (hoveredSc && hoveredSc._lastState) {
      selectedSc = hoveredSc;
      renderMarsSpacecraftCard(selectedSc, selectedSc._lastState);
    } else if (e.target === renderer.domElement) {
      selectedSc = null;
    }"""
    click_new = """    if (hoveredSc && hoveredSc._lastState) {
      selectedSc = hoveredSc;
      selectedRover = null;
      renderMarsSpacecraftCard(selectedSc, selectedSc._lastState);
    } else if (hoveredRover) {
      selectedRover = hoveredRover;
      selectedSc = null;
      renderMarsRoverCard(selectedRover, getSimTimeMsFallback());
    } else if (e.target === renderer.domElement) {
      selectedSc = null;
      selectedRover = null;
    }"""
    assert click_anchor in msrc, "Could not locate click handler in mars_spacecraft_engine.js"
    msrc = msrc.replace(click_anchor, click_new, 1)

    # Draw surface rover pins on the Mars 2D overlay canvas right before octx.restore()
    restore_anchor = "    octx.restore();\n    return res;"
    rover_render_code = """    // Draw live surface-locked Mars rovers (Perseverance & Curiosity)
    mGroup.updateMatrixWorld(true);
    for (const rv of MARS_SURFACE_ROVERS) {
      rv._visible2D = false;
      marsLatLonToLocalUnitVec(rv.lat, rv.lon, tmpRoverLocal);
      // Transform local surface point into world space using Mars's live rotation & scale
      tmpWorld.copy(tmpRoverLocal).multiplyScalar(1.006).applyMatrix4(mGroup.matrixWorld);
      // Surface outward normal in world space for front-hemisphere check
      tmpRoverNorm.copy(tmpWorld).sub(mWorldPos).normalize();
      tmpCamToRover.subVectors(cam.position, tmpWorld).normalize();
      if (tmpRoverNorm.dot(tmpCamToRover) <= 0.05) continue;

      tmpProj.copy(tmpWorld).project(cam);
      if (tmpProj.z < -1.0 || tmpProj.z > 1.0) continue;
      const sx = (tmpProj.x * 0.5 + 0.5) * w;
      const sy = (-tmpProj.y * 0.5 + 0.5) * h;
      if (sx < 14 || sx > w - 14 || sy < 48 || sy > h - 22) continue;

      rv._sx = sx;
      rv._sy = sy;
      rv._visible2D = true;

      const isHov = hoveredRover === rv || selectedRover === rv;
      const pulse = 5.5 + 2.0 * Math.abs(Math.sin(performance.now() * 0.004));

      // Pulsing surface beacon ring
      octx.beginPath();
      octx.arc(sx, sy, isHov ? pulse + 2.5 : pulse, 0, Math.PI * 2);
      octx.strokeStyle = isHov ? '#ffffff' : rv.colorHex;
      octx.lineWidth = isHov ? 2.0 : 1.4;
      octx.stroke();

      // Solid diamond rover marker
      octx.beginPath();
      octx.moveTo(sx, sy - 4.5);
      octx.lineTo(sx + 4.5, sy);
      octx.lineTo(sx, sy + 4.5);
      octx.lineTo(sx - 4.5, sy);
      octx.closePath();
      octx.fillStyle = rv.colorHex;
      octx.fill();
      octx.strokeStyle = '#050811';
      octx.lineWidth = 1.1;
      octx.stroke();

      if (!showLabels && !isHov) {
        rv._box = null;
        continue;
      }

      const sol = computeRoverSol(rv, simTimeMs);
      const tagText = `🚗 ${rv.callSign} • Sol ${sol} • ${rv.distanceKm.toFixed(1)} km`;
      const tw = Math.ceil(octx.measureText(tagText).width);
      const pillW = tw + 12;
      const pillH = 18;
      let bx = sx + 11;
      let by = sy - 9;
      if (bx + pillW > w - 12) bx = sx - pillW - 11;

      for (let pass = 0; pass < 8; pass++) {
        let hit = false;
        for (const b of placed) {
          if (bx < b.x + b.w + 3 && bx + pillW + 3 > b.x && by < b.y + b.h + 3 && by + pillH + 3 > b.y) {
            by = b.y + b.h + 3;
            hit = true;
          }
        }
        if (!hit) break;
      }

      const box = { x: bx, y: by, w: pillW, h: pillH };
      placed.push(box);
      rv._box = box;

      octx.fillStyle = isHov ? rv.colorHex : 'rgba(8, 22, 16, 0.92)';
      octx.strokeStyle = isHov ? '#ffffff' : rv.colorHex;
      octx.lineWidth = isHov ? 1.8 : 1.3;
      drawRoundedPill(octx, bx, by, pillW, pillH);
      octx.fillStyle = isHov ? '#050811' : '#f8fafc';
      octx.fillText(tagText, bx + 6, by + pillH * 0.5);
    }

    octx.restore();
    return res;"""
    assert restore_anchor in msrc, "Could not locate octx.restore() in mars_spacecraft_engine.js"
    msrc = msrc.replace(restore_anchor, rover_render_code, 1)

    mpath.write_text(msrc, encoding="utf-8")
    print("[OK] Added live surface-locked Perseverance & Curiosity rovers to mars_spacecraft_engine.js.")

# ----------------------------------------------------------------------------
# B. active_data_ledger_engine.js — List Perseverance & Curiosity as LIVE in MARS DATA
# ----------------------------------------------------------------------------
apath = ROOT / "active_data_ledger_engine.js"
asrc = apath.read_text(encoding="utf-8")

hope_line = '    add("Hope / Al-Amal (UAE)", orbFresh);'
if hope_line in asrc and "Perseverance (Jezero)" not in asrc:
    rover_rows = (
        hope_line
        + '\n    add("Perseverance (Jezero)", orbFresh);'
        + '\n    add("Curiosity (Gale Crater)", orbFresh);'
    )
    asrc = asrc.replace(hope_line, rover_rows, 1)
    print("[OK] Added LIVE Perseverance & Curiosity rows to MARS DATA in active_data_ledger_engine.js.")

asrc = re.sub(r'rev:\s*"[0-9.]+"', 'rev: "12.43"', asrc, count=1)
apath.write_text(asrc, encoding="utf-8")

# ----------------------------------------------------------------------------
# C. index.html -> REV 12.43 & sync into Globe XML Prompt.xml
# ----------------------------------------------------------------------------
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
FAILED=0
for f in "mars_spacecraft_engine.js" "active_data_ledger_engine.js"; do
  if ! node --check "$f"; then
    echo "[ERROR] Syntax check failed for $f"
    FAILED=1
  fi
done

if [ "$FAILED" -ne 0 ]; then
  echo "[ROLLBACK] Restoring pre-12.43 backups..."
  for f in "${FILES[@]}"; do
    [ -f "${f}.bak_pre1243" ] && cp -f "${f}.bak_pre1243" "$f"
  done
  exit 1
fi

echo "[DONE] REV 12.43 applied and syntax-verified."
