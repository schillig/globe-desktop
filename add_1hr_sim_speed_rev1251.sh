#!/usr/bin/env bash
set -euo pipefail

cd /home/home/Development/globe-desktop

FILES=(
  "solar/space_navigator.js"
  "index.html"
)

# 1. Idempotent backups
for f in "${FILES[@]}"; do
  if [ -f "${f}.bak_pre1251_speed" ]; then
    cp -f "${f}.bak_pre1251_speed" "$f"
  elif [ -f "$f" ]; then
    cp -f "$f" "${f}.bak_pre1251_speed"
  fi
done

# 2. Insert 1 hr/s (3600x) into solar/space_navigator.js & bump index.html -> REV 12.51
python3 - <<'PY'
import re
from pathlib import Path

ROOT = Path.cwd()
NEW_REV = "REV 12.51"

spath = ROOT / "solar" / "space_navigator.js"
ssrc = spath.read_text(encoding="utf-8")

# Match an object entry containing 1× Live / 1x Live (e.g. { label: '1× Live', mult: 1 } or { mult: 1, label: '1× Live' })
pat_obj = re.compile(
    r"(\{[^}\n]*?(?:['\"]1[×x]\s*Live['\"])[^}\n]*?\})(\s*,?)"
)

if re.search(r"1\s*hr/s|3600", ssrc) and "1 hr/s" in ssrc:
    print("[INFO] '1 hr/s' speed preset is already present in solar/space_navigator.js.")
else:
    m = pat_obj.search(ssrc)
    assert m, "Could not locate the '1× Live' speed preset object in solar/space_navigator.js"
    entry = m.group(1)
    # Clone the exact object structure, replacing label with '1 hr/s' and numeric 1 with 3600
    new_entry = re.sub(r"(['\"])1[×x]\s*Live\1", r"\g<1>1 hr/s\g<1>", entry, count=1)
    new_entry = re.sub(r"(:\s*)1(\b(?!\s*[×x]))", r"\g<1>3600", new_entry, count=1)
    assert new_entry != entry and "3600" in new_entry, f"Failed to synthesize 1 hr/s entry from: {entry}"

    replacement = f"{entry}, {new_entry}{m.group(2)}"
    ssrc = ssrc[:m.start()] + replacement + ssrc[m.end():]
    spath.write_text(ssrc, encoding="utf-8")
    print(f"[OK] Added {new_entry} right after {entry} in solar/space_navigator.js.")

# Bump index.html -> REV 12.51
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

# Sync into Globe XML Prompt.xml
xml_path = ROOT / "Globe XML Prompt.xml"
if xml_path.exists():
    xsrc = xml_path.read_text(encoding="utf-8")
    for rel in ["index.html", "solar/space_navigator.js"]:
        fp = ROOT / rel
        if not fp.exists():
            continue
        pat = re.compile(
            rf'(<file\s+path="{re.escape(rel)}"[^>]*>\s*<!\[CDATA\[)(.*?)(\]\]>\s*</file>)',
            re.DOTALL,
        )
        if pat.search(xsrc):
            content = fp.read_text(encoding="utf-8")
            xsrc = pat.sub(lambda m, c=content: f"{m.group(1)}\n{c}\n      {m.group(3)}", xsrc, count=1)
    xml_path.write_text(xsrc, encoding="utf-8")
    print("[OK] Synced updated files into Globe XML Prompt.xml.")
PY

# 3. Syntax verification with automatic rollback
if ! node --check solar/space_navigator.js; then
  echo "[ROLLBACK] Syntax check failed; restoring pre-12.51 backups..."
  for f in "${FILES[@]}"; do
    [ -f "${f}.bak_pre1251_speed" ] && cp -f "${f}.bak_pre1251_speed" "$f"
  done
  exit 1
fi

echo "[DONE] REV 12.51 '1 hr/s' sim speed applied and syntax-verified."
