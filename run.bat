@echo off
REM ============================================================================
REM run.bat — Windows 10/11 Desktop Launcher for Globes (globe-desktop)
REM Verifies Node.js/npm, installs dependencies on first run, and starts Electron.
REM ============================================================================
cd /d "%~dp0"

where npm >nul 2>nul
if %ERRORLEVEL% neq 0 (
  echo [LAUNCHER] Error: Node.js and npm are required. Install from https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [LAUNCHER] Installing Electron and Three.js dependencies...
  call npm install
)

echo [LAUNCHER] Launching Globes 3D Desktop Application...
call npm start