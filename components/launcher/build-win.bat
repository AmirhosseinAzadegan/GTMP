@echo off
REM ============================================================
REM GTMP — بیلد لانچر و بسته‌بندی Native Fork Client
REM خروجی Native باید از code\bin\five\release بیاید.
REM این اسکریپت هرگز starkboot.exe یا starkclient.dll را به‌عنوان کلاینت Native بسته‌بندی نمی‌کند.
REM ============================================================
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

echo [1/4] نصب وابستگی‌های لانچر...
call npm install --ignore-scripts || exit /b 1
set ELECTRON_SKIP_BINARY_DOWNLOAD=
if /I "%GTMP_NATIVE_SHELL_ONLY%"=="1" (
  echo [i] ساخت UI ثابت برای پوستهٔ Native؛ Electron اجرا نخواهد شد.
  call npm run build:ui || exit /b 1
)

echo [2/4] پیدا کردن خروجی Native GTMP...
set "NATIVE_RELEASE=%GTMP_NATIVE_RELEASE%"
if not defined NATIVE_RELEASE set "NATIVE_RELEASE=%~dp0..\..\code\bin\five\release"
set "NATIVE_STAGE=resources\.native-client-staging"
set "NATIVE_BACKUP=resources\.native-client-backup"
set "NATIVE_EXE="
if exist "%NATIVE_RELEASE%\GTMP.exe" for %%F in ("%NATIVE_RELEASE%\GTMP.exe") do if %%~zF GEQ 65536 set "NATIVE_EXE=GTMP.exe"

if /I not "%GTMP_NATIVE_SHELL_ONLY%"=="1" (
  if exist "%NATIVE_BACKUP%" (
    if exist "resources\native-client" (
      echo [x] پوشهٔ پشتیبان بسته موجود است؛ هر دو پوشه حفظ شدند و جایگزینی متوقف شد.
      exit /b 1
    )
    move "%NATIVE_BACKUP%" "resources\native-client" >nul
    if errorlevel 1 exit /b 1
  )
)

if defined NATIVE_EXE (
  if exist "%NATIVE_STAGE%" (
    echo [x] پوشهٔ staging از اجرای قبلی موجود است؛ برای حفظ شواهد دست‌نخورده باقی ماند.
    echo [i] آن را بررسی کن و پس از نگهداری شواهد، خودت به مسیر آرشیوی منتقل کن.
    exit /b 1
  )
  mkdir "%NATIVE_STAGE%" || exit /b 1
  if exist "resources\native-client\.gitkeep" copy /y "resources\native-client\.gitkeep" "%NATIVE_STAGE%\" >nul
  if errorlevel 1 exit /b 1

  echo [+] کپی خروجی Native Release از CFX به staging
  if /I "%GTMP_NATIVE_SHELL_ONLY%"=="1" echo [i] این staging فقط برای smoke test پوسته است و بستهٔ کامل Native Client محسوب نمی‌شود.
  rem CoreRT.dll و فایل‌های وابسته باید کنار GTMP.exe و در شاخه‌های bin/citizen/gen بمانند.
  rem فایل‌های debug/linker و DLLهای ابزار build را وارد بسته نمی‌کنیم.
  robocopy "%NATIVE_RELEASE%" "%NATIVE_STAGE%" /E /COPY:DAT /DCOPY:DAT /R:1 /W:1 /XD dbg FiveM.app GTMP.app /XF *.lib *.exp *.pdb *.ilk *.obj *.formaldev pe_debug.exe retarget_pe.exe msobj140.dll mspdbcore.dll CitizenFX.ini GTMP.ini >nul
  set "ROBOCOPY_EXIT=!ERRORLEVEL!"
  if !ROBOCOPY_EXIT! GEQ 8 (
    echo [x] کپی runtime شکست خورد؛ robocopy exit=!ROBOCOPY_EXIT!
    exit /b 1
  )
  > "%NATIVE_STAGE%\gtmp-native-client.json" echo {"schemaVersion":1,"product":"GTMP","protocol":"gtmp-native-client","executable":"GTMP.exe","linkProtocol":"gt","configFile":"GTMP.ini","dataDirectory":"GTMP.app"}
  if /I "%GTMP_NATIVE_SHELL_ONLY%"=="1" (
    call node scripts\stage-native-ui.cjs "%NATIVE_STAGE%" "dist" "%NATIVE_RELEASE%" || exit /b 1
    call node scripts\validate-native-client.cjs "%NATIVE_STAGE%" --shell-only || exit /b 1
    echo [i] Shell-only validation passed; staging retained at %NATIVE_STAGE%.
    echo [i] resources\native-client and the external pre-stage backup were not replaced.
    echo [i] For the smoke test, run: "%CD%\%NATIVE_STAGE%\GTMP.exe" --launcher-ui
    endlocal
    exit /b 0
  ) else (
    call node scripts\validate-native-client.cjs "%NATIVE_STAGE%" || exit /b 1
  )

  if exist "resources\native-client" (
    move "resources\native-client" "%NATIVE_BACKUP%" >nul
    if errorlevel 1 exit /b 1
  )
  move "%NATIVE_STAGE%" "resources\native-client" >nul
  if errorlevel 1 (
    if exist "%NATIVE_BACKUP%" (
      move "%NATIVE_BACKUP%" "resources\native-client" >nul
      if errorlevel 1 echo [x] بازیابی بستهٔ قبلی ناموفق بود؛ نسخهٔ پشتیبان در %NATIVE_BACKUP% باقی ماند.
    )
    echo [x] جایگزینی بسته ناموفق بود؛ پوشهٔ موقت حفظ شد و بازیابی بستهٔ قبلی تلاش شد.
    exit /b 1
  )
  if exist "%NATIVE_BACKUP%" rmdir /s /q "%NATIVE_BACKUP%"
  if exist "%NATIVE_BACKUP%" echo [!] پوشهٔ پشتیبان حذف نشد؛ خروجی جدید معتبر است.
) else (
  if /I "%GTMP_NATIVE_SHELL_ONLY%"=="1" (
    echo [x] خروجی Release تازه پیدا نشد؛ برای smoke test پوسته از payload قبلی استفاده نمی‌شود.
    echo [i] resources\native-client و backup دست‌نخورده باقی ماندند.
    exit /b 1
  )
  rem Reuse only a fully provisioned GTMP client; never accept an alias.
  if exist "resources\native-client\GTMP.exe" for %%F in ("resources\native-client\GTMP.exe") do if %%~zF GEQ 65536 set "NATIVE_EXE=GTMP.exe"
  if defined NATIVE_EXE (
    echo [i] کلاینت GTMP از resources\native-client استفاده می‌شود.
    if not exist "resources\native-client\gtmp-native-client.json" (
      echo [x] manifest هویت GTMP پیدا نشد؛ Native Client را از سورس دوباره build و stage کن.
      exit /b 1
    )
    call node scripts\validate-native-client.cjs resources\native-client || exit /b 1
  ) else (
    echo [x] خروجی واقعی کلاینت GTMP پیدا نشد: %NATIVE_RELEASE%
    echo [x] ابتدا کلاینت را build کن و در مسیر bin\five\release قرار بده.
    exit /b 1
  )
)

echo [3/4] بیلد لانچر (tsc + electron-builder)...
call npm run build:win || exit /b 1

echo [4/4] جمع‌بندی...
dir release\*.exe 2>nul
echo.
echo ============================================
echo  ✓ خروجی: launcher\release\GTMP-Setup-*.exe
echo ============================================
endlocal
