@echo off
rem Startet Shake-Studio lokal und oeffnet den Browser. Beenden: Fenster schliessen.
cd /d "%~dp0"
where npm >nul 2>&1
if errorlevel 1 (
  echo Node.js und npm wurden nicht gefunden.
  pause
  exit /b 1
)
if not exist "node_modules\.bin\vite.cmd" (
  echo Erster Start: Pakete werden aus dem Lockfile installiert ...
  call npm ci
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
call npm run dev -- --open
if errorlevel 1 pause
