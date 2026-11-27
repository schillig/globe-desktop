@echo off
cd /d "%~dp0"

where npm >nul 2>nul
if %ERRORLEVEL% neq 0 (
  echo Error: Node.js and npm are required. Install from https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing Electron and Three.js dependencies...
  call npm install
)

echo Launching 3D Desktop Globe...
call npm start