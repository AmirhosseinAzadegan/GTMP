@echo off
REM Stage the Native GTMP launcher shell for a manual Windows smoke test.
REM This path deliberately stops before electron-builder.
setlocal
set "GTMP_NATIVE_SHELL_ONLY=1"
call "%~dp0build-win.bat"
set "RESULT=%ERRORLEVEL%"
endlocal & exit /b %RESULT%
