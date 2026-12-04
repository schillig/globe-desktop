#!/usr/bin/env bash
# ==============================================================================
# run.sh — Linux Desktop Launcher for Globes (`globe-desktop`)
# Clears stale Chromium SingletonLock files and launches Electron cleanly.
# ==============================================================================
cd "$(dirname "$0")" || exit 1
rm -f "$HOME/.config/globe-desktop/Singleton"* "$HOME/.config/terrasphere-desktop-gis/Singleton"* "$HOME/.config/Electron/Singleton"* 2>/dev/null
echo "[LAUNCHER] Starting Globes 3D Desktop Application..."
if [ -x "./node_modules/electron/dist/electron" ]; then
  exec ./node_modules/electron/dist/electron . --no-sandbox --disable-dev-shm-usage "$@"
elif [ -x "./node_modules/.bin/electron" ]; then
  exec ./node_modules/.bin/electron . --no-sandbox --disable-dev-shm-usage "$@"
else
  echo "[LAUNCHER] Error: Electron binary not found in ./node_modules/electron/dist/electron (run 'npm install' first)"
  exit 1
fi
