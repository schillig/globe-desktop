#!/usr/bin/env bash
set -euo pipefail

cd /home/home/Development/globe-desktop

# 1. Safety backups
cp -f index.html index.html.bak_pre1212
cp -f saturn_hires_engine.js saturn_hires_engine.js.bak_pre1212
[ -f solar/space_navigator.js ] && cp -f solar/space_navigator.js solar/space_navigator.js.bak_pre1212

python3 - <<'PY'
import re
from pathlib import Path

ROOT = Path.cwd()
NEW_REV = "REV 12.12"

# ----------------------------------------------------------------------------
# 1. Expose a direct body-focus bridge in solar/space_navigator.js
# ----------------------------------------------------------------------------
nav_path = ROOT / "solar" / "space_navigator.js"
if nav_path.exists():
    nsrc = nav_path.read_text(encoding="utf-8")
    nsrc = re.sub(r"\n?[ \t]*window\.__focusSpaceBodyById\s*=[^\n]+;\n?", "\n", nsrc)

    # Locate the internal body-focus function inside space_navigator.js
    fn_match = re.search(
        r"\bfunction\s+(focusBody|selectBody|focusOnBody|focusSpaceBody|flyToBody|focusTarget|setFocusBody)\s*\(",
        nsrc,
    )
    if fn_match:
        fn_name = fn_match.group(1)
        # Insert assignment right after the function declaration header's line? Better: right before the final return of initUnifiedSpaceNavigator
        ret_matches = list(re.finditer(r"\n([ \t]*)return\s*\{", nsrc))
        if ret_matches:
            m_ret = ret_matches[-1]
            indent = m_ret.group(1)
            hook = f"\n{indent}window.__focusSpaceBodyById = {fn_name};"
            nsrc = nsrc[:m_ret.start()] + hook + nsrc[m_ret.start():]
            nav_path.write_text(nsrc, encoding="utf-8")
            print(f"[OK] Bridged window.__focusSpaceBodyById -> {fn_name}() in solar/space_navigator.js")
        else:
            print(f"[INFO] Found {fn_name}() but no trailing return block; using multi-tier navigator fallback.")
    else:
        print("[INFO] Using runtime navigator & explorer-chip fallback for moon links.")

# ----------------------------------------------------------------------------
# 2. Add Saturn Imaged Moons Quick-Jump Bar HTML & CSS to index.html
# ----------------------------------------------------------------------------
ipath = ROOT / "index.html"
isrc = ipath.read_text(encoding="utf-8")

# Clean any prior REV 12.12 blocks for idempotency
isrc = re.sub(
    r"\n?/\* === \[START: SATURN_IMAGED_MOONS_BAR_REV1212_CSS\] === \*/.*?/\* === \[END: SATURN_IMAGED_MOONS_BAR_REV1212_CSS\] === \*/\n?",
    "\n",
    isrc,
    flags=re.DOTALL,
)
isrc = re.sub(
    r"\n?[ \t]*<!-- === \[START: SATURN_IMAGED_MOONS_BAR_REV1212_HTML\] === -->.*?<!-- === \[END: SATURN_IMAGED_MOONS_BAR_REV1212_HTML\] === -->\n?",
    "\n",
    isrc,
    flags=re.DOTALL,
)

saturn_bar_css = """
/* === [START: SATURN_IMAGED_MOONS_BAR_REV1212_CSS] === */
    #saturn-imaged-moons-bar {
      position: fixed;
      top: 50px;
      left: 12px;
      z-index: 44;
      display: none;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      max-width: calc(100vw - 24px);
      padding: 4px 9px;
      background: rgba(9, 15, 29, 0.90);
      backdrop-filter: blur(12px);
      border: 1px solid rgba(232, 214, 173, 0.45);
      border-radius: 9px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.65);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 9.6px;
    }
    .sat-moon-bar-label {
      color: #fde68a;
      font-weight: 700;
      margin-right: 3px;
      white-space: nowrap;
    }
    .sat-moon-link-btn {
      padding: 2.5px 7px;
      border-radius: 5px;
      border: 1px solid rgba(232, 214, 173, 0.35);
      background: rgba(30, 41, 59, 0.78);
      color: #fef08a;
      font: 700 9.4px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      cursor: pointer;
      transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
      white-space: nowrap;
    }
    .sat-moon-link-btn:hover {
      background: rgba(56, 189, 248, 0.28);
      border-color: #38bdf8;
      color: #ffffff;
    }
    .sat-moon-link-btn.active {
      background: rgba(250, 204, 21, 0.28);
      border-color: #facc15;
      color: #ffffff;
      box-shadow: 0 0 8px rgba(250, 204, 21, 0.38);
    }
    .sat-card-moon-link {
      color: #7dd3fc;
      text-decoration: underline;
      text-underline-offset: 2px;
      cursor: pointer;
      font-weight: 700;
      background: none;
      border: none;
      padding: 0;
      font-family: inherit;
      font-size: inherit;
    }
    .sat-card-moon-link:hover {
      color: #fde047;
    }
    body[data-ui-context="EARTH"] #saturn-imaged-moons-bar,
    body[data-ui-context="OVERVIEW_250AU"] #saturn-imaged-moons-bar,
    body[data-ui-context="MOON"] #saturn-imaged-moons-bar {
      display: none !important;
    }
/* === [END: SATURN_IMAGED_MOONS_BAR_REV1212_CSS] === */
"""

saturn_bar_html = """  <!-- === [START: SATURN_IMAGED_MOONS_BAR_REV1212_HTML] === -->
  <div id="saturn-imaged-moons-bar" aria-label="Saturn Moons with Cassini Imagery">
    <span class="sat-moon-bar-label">📸 Cassini-Imaged Moons:</span>
    <button class="sat-moon-link-btn" data-saturn-jump="saturn" title="Return camera to Saturn">♄ Saturn</button>
    <button class="sat-moon-link-btn" data-saturn-jump="mimas" title="Mimas • 185,539 km • NASA/JPL Cassini PIA18437">Mimas</button>
    <button class="sat-moon-link-btn" data-saturn-jump="enceladus" title="Enceladus • 238,042 km • NASA/JPL Cassini PIA18435">Enceladus</button>
    <button class="sat-moon-link-btn" data-saturn-jump="tethys" title="Tethys • 294,672 km • NASA/JPL Cassini PIA18439">Tethys</button>
    <button class="sat-moon-link-btn" data-saturn-jump="dione" title="Dione • 377,415 km • NASA/JPL Cassini PIA18434">Dione</button>
    <button class="sat-moon-link-btn" data-saturn-jump="rhea" title="Rhea • 527,068 km • NASA/JPL Cassini PIA18438">Rhea</button>
    <button class="sat-moon-link-btn" data-saturn-jump="titan" title="Titan • 1,221,865 km • NASA/JPL Cassini PIA22770">Titan</button>
    <button class="sat-moon-link-btn" data-saturn-jump="iapetus" title="Iapetus • 3,560,854 km • NASA/JPL Cassini PIA18436">Iapetus</button>
    <button class="sat-moon-link-btn" data-saturn-jump="phoebe" title="Phoebe • 12,947,780 km • NASA/JPL Cassini PIA07775">Phoebe</button>
  </div>
  <!-- === [END: SATURN_IMAGED_MOONS_BAR_REV1212_HTML] === -->
"""

assert "</style>" in isrc, "</style> not found in index.html"
isrc = isrc.replace("</style>", saturn_bar_css + "  </style>", 1)

nav_end_marker = "  <!-- === [END: SPACE_NAV_BAR_REV80_HTML] === -->"
assert nav_end_marker in isrc, "SPACE_NAV_BAR_REV80_HTML end marker not found in index.html"
isrc = isrc.replace(nav_end_marker, nav_end_marker + "\n\n" + saturn_bar_html, 1)

isrc = re.sub(
    r'(<span class="osm-pill" id="gui-version-pill"[^>]*>)REV\s*[0-9.]+(</span>)',
    rf"\g<1>{NEW_REV}\g<2>",
    isrc,
    count=1,
)
ipath.write_text(isrc, encoding="utf-8")
print(f"[OK] Added #saturn-imaged-moons-bar and updated index.html to {NEW_REV}.")

# ----------------------------------------------------------------------------
# 3. Wire jump links + Saturn info-card linkification in saturn_hires_engine.js
# ----------------------------------------------------------------------------
spath = ROOT / "saturn_hires_engine.js"
ssrc = spath.read_text(encoding="utf-8")

# Clean any prior REV 12.12 block for idempotency
ssrc = re.sub(
    r"\n?  // === \[START: SATURN_IMAGED_MOON_LINKS_REV1212\] ===.*?// === \[END: SATURN_IMAGED_MOON_LINKS_REV1212\] ===\n?",
    "\n",
    ssrc,
    flags=re.DOTALL,
)

links_block = """
  // === [START: SATURN_IMAGED_MOON_LINKS_REV1212] ===
  const IMAGED_SATURN_MOONS = [
    { id: 'mimas',     name: 'Mimas',     pia: 'PIA18437' },
    { id: 'enceladus', name: 'Enceladus', pia: 'PIA18435' },
    { id: 'tethys',    name: 'Tethys',    pia: 'PIA18439' },
    { id: 'dione',     name: 'Dione',     pia: 'PIA18434' },
    { id: 'rhea',      name: 'Rhea',      pia: 'PIA18438' },
    { id: 'titan',     name: 'Titan',     pia: 'PIA22770' },
    { id: 'iapetus',   name: 'Iapetus',   pia: 'PIA18436' },
    { id: 'phoebe',    name: 'Phoebe',    pia: 'PIA07775' }
  ];

  function getActiveFocusedBodyId() {
    const nav = window.__SPACE_NAVIGATOR || window.__UNIFIED_SPACE_NAV;
    const raw = (nav && (nav.focusedBodyId || nav.focusId || (nav.focusedBody && nav.focusedBody.id))) || '';
    if (raw) return String(raw).toLowerCase();
    const bc = document.getElementById('space-breadcrumbs');
    if (bc) {
      const btns = bc.querySelectorAll('button, span');
      const last = btns.length ? btns[btns.length - 1].textContent : bc.textContent;
      if (last) {
        const clean = String(last).replace(/[^a-z0-9]/gi, '').toLowerCase();
        if (clean) return clean;
      }
    }
    return String(document.body.dataset.uiContext || '').toLowerCase();
  }

  function jumpToSaturnBody(bodyId) {
    const id = String(bodyId || '').toLowerCase();
    if (!id) return false;
    state.diag.lastMoonJump = { id, ts: Date.now(), method: 'pending' };

    // Tier 1: Direct bridge from solar/space_navigator.js
    if (typeof window.__focusSpaceBodyById === 'function') {
      try {
        window.__focusSpaceBodyById(id);
        state.diag.lastMoonJump.method = 'bridge';
        return true;
      } catch (_e) {}
    }

    // Tier 2: Public method on window.__SPACE_NAVIGATOR / __UNIFIED_SPACE_NAV
    const nav = window.__SPACE_NAVIGATOR || window.__UNIFIED_SPACE_NAV;
    if (nav) {
      for (const fnKey of ['focusBody', 'selectBody', 'focusOnBody', 'focus', 'flyTo', 'goTo']) {
        if (typeof nav[fnKey] === 'function') {
          try {
            nav[fnKey](id);
            state.diag.lastMoonJump.method = `nav.${fnKey}`;
            return true;
          } catch (_e) {}
        }
      }
    }

    // Tier 3: Trigger matching chip/row inside #solar-system-panel
    const panel = document.getElementById('solar-system-panel');
    const tryClickPanelItem = () => {
      if (!panel) return false;
      const items = panel.querySelectorAll('.ss-moon-chip, .ss-row, [data-id], [data-body-id]');
      for (const el of items) {
        const dId = String(el.dataset.id || el.dataset.bodyId || el.dataset.body || '').toLowerCase();
        const txt = String(el.textContent || '').trim().toLowerCase();
        if (dId === id || txt === id || txt.startsWith(id + ' ') || txt.includes(' ' + id)) {
          el.click();
          return true;
        }
      }
      return false;
    };

    if (tryClickPanelItem()) {
      state.diag.lastMoonJump.method = 'explorer_chip';
      return true;
    }

    // Populate explorer panel silently once if its list was lazy-rendered
    if (typeof window.__toggleSolarSystemPanel === 'function' && panel && panel.style.display !== 'flex') {
      try {
        window.__toggleSolarSystemPanel();
        const hit = tryClickPanelItem();
        window.__toggleSolarSystemPanel();
        if (hit) {
          state.diag.lastMoonJump.method = 'explorer_lazy_chip';
          return true;
        }
      } catch (_e) {}
    }

    // Tier 4: Breadcrumb button (e.g., returning to Saturn)
    const bc = document.getElementById('space-breadcrumbs');
    if (bc) {
      for (const btn of bc.querySelectorAll('button')) {
        if (String(btn.textContent || '').toLowerCase().includes(id)) {
          btn.click();
          state.diag.lastMoonJump.method = 'breadcrumb';
          return true;
        }
      }
    }

    state.diag.lastMoonJump.method = 'not_found';
    return false;
  }
  window.__jumpToSaturnImagedMoon = jumpToSaturnBody;

  const imagedMoonsBar = document.getElementById('saturn-imaged-moons-bar');
  if (imagedMoonsBar) {
    imagedMoonsBar.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('[data-saturn-jump]') : null;
      if (!btn) return;
      ev.stopPropagation();
      jumpToSaturnBody(btn.dataset.saturnJump);
    });
  }

  function linkifySaturnInfoCardMoons() {
    const cardName = document.getElementById('card-name');
    const cardDetails = document.getElementById('card-details');
    if (!cardName || !cardDetails) return;
    if (!String(cardName.textContent || '').toLowerCase().includes('saturn')) return;
    if (cardDetails.querySelector('.sat-card-moon-link')) return;

    let html = cardDetails.innerHTML;
    let changed = false;
    for (const m of IMAGED_SATURN_MOONS) {
      const rx = new RegExp(`\\b(${m.name})\\b(?![^<]*>)`, 'g');
      const next = html.replace(
        rx,
        `<button type="button" class="sat-card-moon-link" data-saturn-jump="${m.id}" title="Jump to ${m.name} (Cassini ${m.pia})">📸 $1</button>`
      );
      if (next !== html) {
        html = next;
        changed = true;
      }
    }
    if (changed) {
      cardDetails.innerHTML = html;
    }
  }

  // Delegate clicks on linkified moon names inside #selected-card
  const selCardEl = document.getElementById('selected-card');
  if (selCardEl) {
    selCardEl.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('.sat-card-moon-link[data-saturn-jump]') : null;
      if (!btn) return;
      ev.preventDefault();
      ev.stopPropagation();
      jumpToSaturnBody(btn.dataset.saturnJump);
    });
  }

  function syncSaturnImagedMoonsBar(satActive) {
    if (!imagedMoonsBar) return;
    imagedMoonsBar.style.display = satActive ? 'flex' : 'none';
    if (!satActive) return;

    const navBar = document.getElementById('space-nav-bar');
    if (navBar && navBar.offsetHeight > 0) {
      const desiredTop = Math.round(navBar.getBoundingClientRect().bottom + 6);
      if (desiredTop > 20 && imagedMoonsBar.style.top !== `${desiredTop}px`) {
        imagedMoonsBar.style.top = `${desiredTop}px`;
      }
    }

    const activeId = getActiveFocusedBodyId();
    for (const btn of imagedMoonsBar.querySelectorAll('[data-saturn-jump]')) {
      btn.classList.toggle('active', btn.dataset.saturnJump === activeId);
    }
    linkifySaturnInfoCardMoons();
  }
  // === [END: SATURN_IMAGED_MOON_LINKS_REV1212] ===
"""

anchor_btn_moons = "  const btnSaturnMoons = document.getElementById('btn-space-saturn-moons');"
assert anchor_btn_moons in ssrc, "Could not find btnSaturnMoons anchor in saturn_hires_engine.js"
ssrc = ssrc.replace(anchor_btn_moons, links_block + "\n" + anchor_btn_moons, 1)

# Call syncSaturnImagedMoonsBar(satActive) inside tick()
tick_anchor = "if (btnSaturnMoons) btnSaturnMoons.style.display = satActive ? 'inline-block' : 'none';"
assert tick_anchor in ssrc, "Could not find btnSaturnMoons visibility line in saturn_hires_engine.js"
ssrc = ssrc.replace(
    tick_anchor,
    tick_anchor + "\n    syncSaturnImagedMoonsBar(satActive);",
    1,
)

# Offset the Saturn status badge slightly downward so it never overlaps the Cassini-Imaged Moons bar
ssrc = ssrc.replace(
    "drawPill(overlayCtx, bx, 52, bw, 18, 5);\n          overlayCtx.fillStyle = '#fef08a';\n          overlayCtx.fillText(badge, bx + 8, 61);",
    "const badgeTop = (imagedMoonsBar && imagedMoonsBar.offsetHeight > 0) ? Math.round(imagedMoonsBar.getBoundingClientRect().bottom + 6) : 84;\n          drawPill(overlayCtx, bx, badgeTop, bw, 18, 5);\n          overlayCtx.fillStyle = '#fef08a';\n          overlayCtx.fillText(badge, bx + 8, badgeTop + 9);",
    1,
)

ssrc = ssrc.replace("rev: '12.11'", "rev: '12.12'")
spath.write_text(ssrc, encoding="utf-8")
print("[OK] Wired Saturn imaged-moon links & info-card links in saturn_hires_engine.js (REV 12.12).")

# ----------------------------------------------------------------------------
# 4. Sync index.html into Globe XML Prompt.xml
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

# 5. Syntax verification with automatic rollback
if ! node --check saturn_hires_engine.js; then
  cp -f saturn_hires_engine.js.bak_pre1212 saturn_hires_engine.js
  cp -f index.html.bak_pre1212 index.html
  echo "[ROLLBACK] saturn_hires_engine.js failed syntax check."
  exit 1
fi
if [ -f solar/space_navigator.js ]; then
  if ! node --check solar/space_navigator.js; then
    cp -f solar/space_navigator.js.bak_pre1212 solar/space_navigator.js
    echo "[ROLLBACK] solar/space_navigator.js failed syntax check (restored; fallback navigation active)."
  fi
fi

echo "[DONE] REV 12.12 applied: Cassini-imaged Saturn moon links added to Saturn view and verified."
