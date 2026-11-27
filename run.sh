#!/usr/bin/env bash
cd "$(dirname "$0")" || exit 1
rm -f "$HOME/.config/globe-desktop/Singleton"* "$HOME/.config/terrasphere-desktop-gis/Singleton"* "$HOME/.config/Electron/Singleton"* 2>/dev/null
if [ -x "./node_modules/electron/dist/electron" ]; then
  exec ./node_modules/electron/dist/electron . --no-sandbox "$@"
elif [ -x "./node_modules/.bin/electron" ]; then
  exec ./node_modules/.bin/electron . --no-sandbox "$@"
else
  echo "❌ Electron binary not found in ./node_modules/electron/dist/electron"
  exit 1
fi
