@echo off
chcp 65001 >nul
cd /d "%~dp0"
set NODE_OPTIONS=--max-old-space-size=4096
echo === GTMP Launcher build ===
call npm run build:win
if errorlevel 1 (
  echo BUILD FAILED
  pause
  exit /b 1
)
set "CDN=C:\gtmp\cdn\launcher"
if not exist "%CDN%" mkdir "%CDN%"
set "LATEST="
for /f "delims=" %%F in ('dir /b /o-d "release\GTMP-Setup-*.exe" 2^>nul') do (
  set "LATEST=%%F"
  goto :found
)
:found
if not defined LATEST (
  echo Setup exe not found in release\
  dir release\*.exe
  pause
  exit /b 1
)
copy /Y "release\%LATEST%" "%CDN%\%LATEST%"
copy /Y "release\%LATEST%" "%CDN%\GTMP-Setup-latest.exe"
if exist "release\integrity.json" copy /Y "release\integrity.json" "%CDN%\"
echo COPIED TO %CDN%\%LATEST%
echo ALSO %CDN%\GTMP-Setup-latest.exe
pause
