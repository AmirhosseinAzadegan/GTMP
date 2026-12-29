# نقشهٔ اجرا: مهاجرت لانچر GTMP به Native C++

## تصویر نهایی

```mermaid
flowchart LR
    U[کاربر] -->|اجرای برنامه| EXE[GTMP.exe<br/>CitizenFX native C++]
    LINK[gt://connect/host:port] --> EXE
    EXE --> SHELL[پنجره و lifecycle لانچر native]
    SHELL --> VIEW[UI ثابت React در CEF browser view بومی]
    VIEW -->|HTTPS: OTP، سرورها، پروفایل، فروشگاه| API[master.gtmp.ir]
    VIEW -->|window.gtmp| BRIDGE[Native C++ bridge]
    BRIDGE --> OS[Win32: مسیر بازی، دیالوگ پوشه، شناسه دستگاه، پنجره]
    BRIDGE --> RUNTIME[GTMP native runtime<br/>+connect / build]
    RUNTIME --> ROS[جریان رسمی Rockstar/ROS و احراز مالکیت]
    RUNTIME --> GAME[GTA5.exe]
    GAME --> SERVER[سرور GTMP]
    SETUP[نصب‌کنندهٔ native] -->|نصب runtime و ثبت gt://| EXE
```

**مرز مهم:** UI به شکل فایل‌های static React اجرا می‌شود؛ پنجره و lifecycle را `GTMP.exe` بومی می‌سازد و CEF view را میزبانی می‌کند. در خروجی نهایی Electron/electron.exe وجود ندارد. CEF موجود در NUI بازی به‌تنهایی مدرک آماده‌بودن launcher نبود، بنابراین smoke test مجزای همین host لازم است.

## وضعیت فعلی در checkout

- نام خروجی Native GTA V در سورس فعلی `GTMP.exe` است.
- قرارداد renderer به میزبان در `components/launcher/src/gtmp-native-bridge.d.ts` تعریف شده است.
- `npm run build:ui` فایل‌های UI را بدون اجرای `electron-builder` می‌سازد.
- پوستهٔ native اکنون در `code/client/launcher/NativeLauncherUI.cpp` به‌صورت target جداگانهٔ `GTMPLauncherUI.dll` تعریف شده است. `GTMP.exe --launcher-ui` پس از build به plugin dispatch می‌شود؛ CEF، صفحهٔ React محلی و message loop همگی زیر lifecycle native اجرا می‌شوند.
- `components/launcher/build-native-shell.bat` برای smoke test فقط Native CEF shell را stage و validate می‌کند و پیش از `electron-builder` متوقف می‌شود. اعتبارسنجی `--shell-only` به‌عمد ROS و بقیهٔ game runtime را تأیید نمی‌کند؛ full-client validator بدون این گزینه همچنان آن‌ها را لازم می‌داند.
- Windows Release build با `/m:1` و Release postbuild هر دو موفق گزارش شدند. `build-native-shell.bat` نیز UI typecheck/Vite، staging میزبان CEF و UI را انجام داد، اما full-client validation به‌علت نبود `ros-patches-five.dll` در `code\bin\five\release` شکست خورد. آن DLL فقط در payload قبلی و backup با SHA-256 `463EA6F49F57A4CA09E52E65CD37D9A84308722C2E2BD167A7C92D29E7BB0A08` وجود دارد؛ hashهای `GTMP.exe`، `CoreRT.dll` و `CitizenGame.dll` بین payload قدیمی و Release جدید متفاوت‌اند، پس DLL قدیمی را با runtime جدید مخلوط نکن.
- در سورس checkout ویندوزی، پوشهٔ `code\components\ros-patches-five` وجود ندارد و `config.lua` و solution نیز پروژه‌ای با این نام ندارند. مسیر `--launcher-ui` در `Main.cpp` پیش از راه‌اندازی Native Client/ROS به plugin CEF می‌رود؛ بنابراین smoke CEF باید با shell-only validator انجام شود، نه با تزریق DLL قدیمی. full runtime/ROS هنوز گیت جداگانه و حل‌نشده است.
- shell-only preflight دستی روی `resources\.native-client-staging` موفق شد: `GTMP.exe`، `GTMPLauncherUI.dll`، Chrome subprocess، فایل‌های CEF، UI index و manifest بررسی شدند؛ Electron و build-only artifact پیدا نشدند. اجرای `GTMP.exe --launcher-ui` با PID `31112` شروع شد، اما WER رویداد APPCRASH در `libcef.dll`، exception `0x80000003` و fault offset `0x5d5a466` ثبت کرد؛ کد خروج نیز `-2147483645` (`STATUS_BREAKPOINT`) بود. لاگ CEF ساخته نشد و process باقیمانده‌ای گزارش نشد. Dump در `C:\Users\amira\AppData\Local\CrashDumps\GTMP.exe.31112.dmp` (6,551,243 bytes) موجود است. Call stack علت را به `CefMessageRouterBrowserSideImpl::AddHandler` در سازندهٔ `LauncherClient` رساند: AddHandler قبل از `CefInitialize` و خارج از CEF UI thread اجرا می‌شد. اصلاح router در `LauncherApp::OnContextInitialized` در commit `00f4af0` روی شاخهٔ جاری push شد؛ clone ویندوزی هنوز stale است و تا fast-forward، regenerate شدن solution و تست DLL جدید، هیچ نتیجه‌ای از آن clone به‌عنوان پذیرش حساب نمی‌شود.
- تلاش بعدی Windows از clone دارای source/validator قدیمی اجرا شد: `InitializeMessageRouter` و `--shell-only` وجود نداشتند. `msbuild CitizenMP.sln /t:GTMPLauncherUI` به‌جای انتخاب پروژه، target ناشناخته را به پروژه‌های متعدد فرستاد و با `MSB4057` شکست خورد؛ پس DLL دوباره build نشد. جایگزینی `GTMPLauncherUI.dll` در staging نیز به‌علت lock شکست خورد و hash staging همان `2947FD2963733B0A4115F05703E77B6232307298249FCF42CB531A4A9D6349A4` ماند؛ backup موقت فقط کپی همان DLL قدیمی است. validator قدیمی به نبود `ros-patches-five.dll` رسید. سپس همان exe قدیمی دوباره با `-2147483645` (`STATUS_BREAKPOINT`) خارج شد و log تازهٔ CEF نداشت. خط نهایی `SMOKE_PROCESS_RESULT=PASS` معتبر نیست: اجرای تعاملی بعد از خطاها ادامه یافت و window/subprocess/close check واقعی انجام نشد؛ قبولی ثبت نشده است. پس از fast-forward به `00f4af0`، solution را با `fxd gen -game five` regenerate و خود `GTMPLauncherUI.vcxproj` را مستقیم build کن؛ staging را تا رفع lock و build موفق دست‌نخورده نگه‌دار.
- بلوک بازیابی بعدی نیز عمداً در guardِ working tree متوقف شد و چیزی را pull/build/copy/launch نکرد. `D:\\GTMP` تغییرات محلی دارد: `NativeLauncherUI.cpp`, `premake5.lua`, `NetHook.cpp`, `fxd/build.ps1` و staging/full-runtime فایل‌های untracked هستند. در `resources\\native-client` اکنون `ros-patches-five.dll` دیده می‌شود، اما hash/هم‌نسخه‌بودن آن هنوز تأیید نشده؛ این پوشه و DLL را reset/clean/جابه‌جا نکن و با Release جدید ترکیب نکن. به‌دلیل این dirty worktree، sync باید با fetch و patch محدود پس از `git apply --check` انجام شود، نه `git pull`.
- پوشهٔ staging همان‌طور باقی است؛ `resources\native-client` و backup بیرونی تغییر نکردند. `build-native-shell.bat` اگر staging موجود باشد fail می‌کند و آن را پاک نمی‌کند. `build-win.bat` در shell-only mode backup را به `resources\\native-client` برنمی‌گرداند؛ مسیر shell-only فقط staging تازه می‌سازد و backup/بستهٔ قبلی را جایگزین نمی‌کند.
- در Windows، build کامل solution در حالت `CI` برای Debug/x64 با `Build succeeded`, صفر warning و صفر error پایان یافت. ساخت جداگانهٔ `citizen-scripting-v8-v12.4.dll` نیز با کتابخانهٔ کامل V8 موفق شد.
- bridge فعلی عمداً ناقص است: `client.connect` خطای صریح برمی‌گرداند، self-repair stub است و eventهای progress/deep-link/status هنوز وصل نشده‌اند. Electron و مسیر release آن را حذف یا بازنشسته نکن.
- `build-win.bat` / `npm run build:win` همچنان installer الکترونی می‌سازند؛ مسیر Native-only را با `build-native-shell.bat` اجرا کن.
- شاخهٔ این کار `arena/655472f3-gtmp` است. هیچ‌وقت برای این کار branch عوض نکن و از `git reset --hard` یا `git clean` استفاده نکن؛ checkout فعلی فایل‌های تغییرکردهٔ دیگری هم دارد.

## ترتیب اجرا و گیت‌های پذیرش

| مرحله | کار | معیار عبور |
|---|---|---|
| 0 | آماده‌سازی static UI و bridge | `npm run build:ui` موفق؛ انجام شده در محیط Agent |
| 1 | spike پنجرهٔ native و browser view | shell-only preflight موفق؛ launch با exit `0x80000003` غیرعادی تمام شد. نمایش UI، علت exit و بسته‌شدن تمیز هنوز با log/process evidence تأیید نشده است |
| 2 | vertical slice | OTP → فهرست سرورها → انتخاب سرور → C++ bridge → Native Client؛ یک اتصال واقعی و خطای قابل‌نمایش |
| 3 | انتقال عملیات میزبان | مسیر GTA، انتخاب پوشه، device ID، window، deep link، گزارش progress/status، repair/update |
| 4 | parity قابلیت‌ها | باقی صفحه‌ها: تنظیمات، پروفایل/دوستان، فروشگاه/boost، referral، leaderboard، ticket و favorites |
| 5 | نصب و انتشار native | installer کامل runtime/UI را نصب کند، `gt://` را به GTMP ثبت کند، میان‌بر/حذف/آپدیت کار کند |
| 6 | بازنشستگی Electron | تست clean install و تمام مسیرها موفق باشند؛ سپس Electron dependency، preload، main process و electron-builder حذف شوند |

تا گیت 6 نگذشته، `build-win.bat` و `npm run build:win` را به‌عنوان بستهٔ نهایی استفاده نکن؛ آن‌ها هنوز Electron هستند.

## دستورها در Windows

فرض این runbook این است که clone ویندوزی در `D:\GTMP` است. اگر مسیرت متفاوت است، فقط همان مسیر را جایگزین کن. دستورهای بخش «CMD» را در **Command Prompt** اجرا کن؛ فرمان‌های `Get-*` را در **PowerShell 7** اجرا کن.

### 1. مطمئن شو روی checkout درست هستی — CMD در `D:\GTMP`

```bat
cd /d D:\GTMP
git branch --show-current
git status --short --branch
```

نام branch باید `arena/655472f3-gtmp` باشد. اگر متفاوت است، **branch را خودسرانه عوض نکن**؛ ابتدا checkout/session را با Arena هماهنگ کن. اگر `git status` تغییرات نشان داد، پاکشان نکن.

### 2. آماده‌سازی ابزارهای native — فقط بار اول، CMD در `D:\GTMP`

پیش‌نیازها طبق `docs/building.md`: Visual Studio 2022 با Desktop C++, .NET desktop و Windows SDK؛ PowerShell 7، Python و MSYS2؛ Node.js و Yarn.

```bat
git submodule update --jobs=16 --init
:: فقط اگر Python نسخهٔ 3.12 یا جدیدتر است:
pip install setuptools
fxd get-chrome
prebuild
fxd gen -game five
```

اگر submoduleها و prebuild از قبل آماده‌اند، این مرحله را تکرار نکن. `prebuild` باید قبل از `fxd gen` اجرا شود.

### 3. Build آزمایشی Native — CMD در `D:\GTMP`

چون target `GTMPLauncherUI` تازه به Premake اضافه شده، solution را دوباره generate کن؛ سپس ابتدا Debug و بعد Release را بساز:

```bat
fxd gen -game five
fxd build -Configuration Debug -Game five
```

برای build release، پس از موفق‌شدن Debug:

```bat
fxd build -Configuration Release -Game five
```

خروجی مورد انتظار release در این checkout:

```text
D:\GTMP\code\bin\five\release\GTMP.exe
```

این `GTMP.exe` هنوز لانچر کامل کاربر نیست؛ پوستهٔ CEF اضافه شده اما build و runtime test روی Windows برای عبور از مرحلهٔ 1 الزامی است.

### 4. Build کردن UI static — CMD در `D:\GTMP\components\launcher`

```bat
cd /d D:\GTMP\components\launcher
npm ci --ignore-scripts
npm run build:ui
dir dist
```

`npm ci --ignore-scripts` برای build UI کافی است و از اجرای postinstall بسته‌هایی مثل Electron جلوگیری می‌کند. خروجی در `components\launcher\dist` است. `dist` و `node_modules` عمداً در Git ثبت نمی‌شوند.

### 5. Stage و smoke-test کردن native shell — CMD در `D:\GTMP\components\launcher`

این مسیر فقط shell مستقل CEF را در `resources\.native-client-staging` آماده می‌کند: UI static، `GTMPLauncherUI.dll`، `GTMP_SubProcess_chrome.bin` و CEF. اعتبارسنجی `--shell-only` عمداً ROS، `CoreRT.dll`، `CitizenGame.dll` و subprocessهای بازی را تأیید نمی‌کند؛ برای بستهٔ کامل، full-client validator همچنان لازم است. موفقیت shell-only به معنی آمادگی نصب/اتصال GTA نیست. اگر CEF از `vendor\cef` یا `caches\fivereborn\bin` پیدا نشود، `GTMP_CEF_ROOT` را به CEF SDK/runtime تنظیم کن.

```bat
cd /d D:\GTMP\components\launcher
set GTMP_CEF_ROOT=D:\GTMP\vendor\cef
build-native-shell.bat
```

`GTMP_CEF_ROOT` را فقط وقتی لازم است تنظیم کن؛ اگر CEF در `caches\fivereborn\bin` است، اسکریپت آن را خودکار پیدا می‌کند. پس از sync نسخهٔ به‌روز اسکریپت‌ها، اجرای زیر روی staging موجود فقط shell را اعتبارسنجی می‌کند و پوشهٔ `resources\native-client` را تغییر نمی‌دهد:

```bat
node scripts\validate-native-client.cjs resources\.native-client-staging --shell-only
```

فقط پس از موفقیت این اعتبارسنجی، shell را مستقیماً از staging اجرا کن:

```bat
start "" /wait "D:\GTMP\components\launcher\resources\.native-client-staging\GTMP.exe" --launcher-ui
```

اگر staging از اجرای قبلی باقی مانده، `build-native-shell.bat` را دوباره اجرا نکن؛ نسخهٔ به‌روز batch عمداً staging موجود را پاک نمی‌کند. پس از نگهداری شواهد و پایان smoke test، آن را دستی به مسیر آرشیوی منتقل کن تا اجرای آینده staging تازه بسازد.

Acceptance smoke test:

1. پنجرهٔ GTMP با UI ثابت باز شود و در log یا screen پیام خطای بارگذاری نباشد.
2. فایل‌های `GTMP.app\launcher-ui` محلی لود شوند؛ آدرس رابط نباید `localhost` باشد.
3. در Task Manager هیچ `electron.exe` یا `GTMP.exe` اضافی از Electron ظاهر نشود؛ subprocessهای CEF باید از `GTMP_SubProcess_chrome.bin` باشند.
4. پنجره را با × ببند؛ پس از چند ثانیه هیچ `GTMP_SubProcess_chrome.bin` یتیمی باقی نماند. این بررسی را یک‌بار هم با UI سالم و یک‌بار با بستن زودهنگام پنجره انجام بده.
5. اگر شروع CEF ناموفق بود، `%LOCALAPPDATA%\GTMP\GTMP.app\launcher-cef.log` و Event Viewer را ذخیره کن. خطای splash جایگزین قبولی runtime نیست.

این spike فقط lifecycle پنجره و CEF را می‌سنجد؛ اتصال از UI عمداً هنوز شکست قابل‌نمایش برمی‌گرداند. برای اتصال واقعی باید parser `+connect`/`-b...`، ROS، status و cancellation جداگانه پیاده‌سازی و تست شوند. تا تکمیل parity و clean-install test مسیر Electron را بازنشسته نکن.

### قرارداد اتصال که از سورس راستی‌آزمایی شد

`ConnectToNative.cpp::Component_RunPreInit()` آرگومان‌هایی را که با `gt:` شروع می‌شوند به‌صورت URL parse می‌کند و `gt://connect/<target>` را به `ConnectTo()` می‌فرستد؛ query string نیز به‌عنوان `connectParams` حفظ می‌شود. در این فایل handler صریحی برای `+connect <target>` پیدا نشد. `CrossBuildLaunch.cpp::XBR_EarlySelect()` سوئیچ‌های `-b<build>` موجود در `GAME_BUILDS` را به‌عنوان انتخاب build می‌شناسد و برای لینک connect نیز build query را بررسی می‌کند.

پس در vertical slice جدید، قرارداد موجود `gt://connect/<target> -b<build>` را مبنا بگیر یا ابتدا parser `+connect` را صریح اضافه و تست کن؛ فرمان Electron را بی‌تست تغییر نده. این بررسی static است و رفتار runtime روی Windows را ثابت نمی‌کند.

### 6. بررسی process tree هنگام vertical slice — PowerShell 7

وقتی مرحلهٔ 2 آماده شد، بعد از تلاش اتصال این فرمان را اجرا کن:

```powershell
Get-CimInstance Win32_Process |
  Where-Object { $_.Name -match 'GTMP|CitizenFX|GTA5|electron' } |
  Select-Object Name, ProcessId, ParentProcessId, ExecutablePath, CommandLine |
  Format-Table -AutoSize
```

در هدف نهایی باید entry و مالک UI، `GTMP.exe` native باشد؛ اجرای Native Client/GTA باید از همان runtime مورد انتظار انجام شود و `electron.exe` در درخت GTMP دیده نشود. **این فرمان را برای بررسی vertical slice اجرا کن، نه به‌عنوان جایگزین smoke test پوسته؛ از روی نام فرایند به‌تنهایی نتیجهٔ موفقیت ROS نگیر.**

## فرمان‌هایی که فعلاً نباید به‌عنوان خروجی Native استفاده شوند

```bat
components\launcher\build-win.bat
```

و

```bat
npm run build:win
```

در حالت پیش‌فرض هر دو `electron-builder` را اجرا می‌کنند و setup الکترونی می‌سازند. برای smoke-test پوسته فقط `build-native-shell.bat` را اجرا کن؛ آن مسیر پیش از `electron-builder` پایان می‌یابد. هیچ فایل `.exe` را دستی به پوشهٔ نصب نهایی کپی نکن؛ clean-install packaging هنوز گیت جداگانه است.

## کار بعدی

1. روی clone ویندوزی، ابتدا working tree را بررسی کن؛ اگر clean است، `git pull --ff-only origin arena/655472f3-gtmp` اجرا کن تا commit `00f4af0` دریافت شود. در صورت تغییر محلی، چیزی را reset یا clean نکن.
2. solution را با `fxd gen -game five` regenerate کن و وجود `code\build\five\GTMPLauncherUI.vcxproj` را بررسی کن؛ target را از طریق `/t:GTMPLauncherUI` روی solution اجرا نکن. پروژهٔ `.vcxproj` را مستقیم در Release/x64 بساز.
3. فقط پس از موفقیت build، مطمئن شو هیچ `GTMP.exe` یا CEF subprocessای DLL staging را load نکرده؛ hash قبلی را بیرون staging نگه‌دار، DLL جدید را جایگزین کن و validator `--shell-only` را اجرا کن.
4. `GTMP.exe --launcher-ui` را اجرا و UI محلی واقعی، پاسخ‌گویی پنجره، subprocess و خروج تمیز را تأیید کن؛ پیام `PASS` از اسکریپت قبلی معتبر نیست.
5. گیت full Native Client را جدا نگه‌دار: تا وقتی `ros-patches-five.dll` از منبع/بیلد هم‌نسخه و قابل‌بازتولید تأمین نشده، DLL قدیمی را با runtime جدید مخلوط نکن و full-client validation را موفق اعلام نکن.
6. راستی‌آزمایی parser `+connect` و `-b...` در `code/components/glue/src/ConnectToNative.cpp`.
7. پیاده‌سازی vertical slice OTP تا اتصال واقعی و گزارش status/progress؛ سپس انتقال قابلیت‌های باقیمانده.
8. Electron را تا parity کامل و clean-install test نگه‌دار.
