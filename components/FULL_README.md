# GTMP — Full README / راهنمای جامع پروژه

**GTMP (با برند GT)** پروژه‌ای برای ساخت یک پلتفرم چندنفرهٔ GTA V است. این مخزن چند جزء مستقلِ توسعه‌ای و عملیاتی را کنار هم نگه می‌دارد: لانچر دسکتاپ، بستهٔ Native Client برای GTA V، نمونهٔ سرور بازی و کلاینت C++، سرویس‌های فهرست/لایسنس، پنل‌های مدیریتی، منابع بازی و ابزارهای ساخت و استقرار.

> **وضعیت اجرایی مهم:** بسته‌بندی لانچر ویندوز و اعتبارسنجی فایل‌های Native با موفقیت انجام شده است، اما اجرای واقعی بازی از مسیر نصب‌شده هنوز تأیید نشده. نصب فعلی در یک آزمایش، پیش از اجرای `GTA5.exe` متوقف شده است. بنابراین «build/payload معتبر» را نباید با «runtime موفق» یا «اتصال چندنفرهٔ عملیاتی» یکی دانست.

## فهرست مطالب

- [وضعیت فعلی مشکل اجرای GTA V](#وضعیت-فعلی-مشکل-اجرای-gta-v)
- [شناسه‌ها و شواهد ثبت‌شده](#شناسهها-و-شواهد-ثبتشده)
- [نکات مهم تشخیصی و گام بعد](#نکات-مهم-تشخیصی-و-گام-بعد)
- [معماری و اجزای پروژه](#معماری-و-اجزای-پروژه)
- [وضعیت بلوغ اجزا](#وضعیت-بلوغ-اجزا)
- [شروع توسعه](#شروع-توسعه)
- [ساخت لانچر ویندوز](#ساخت-لانچر-ویندوز)
- [امنیت، مالکیت بازی و مجوزها](#امنیت-مالکیت-بازی-و-مجوزها)
- [مستندات مرتبط](#مستندات-مرتبط)

---

## وضعیت فعلی مشکل اجرای GTA V

### خلاصه

روی رایانهٔ آزمایشی، لانچر **GTMP 3.0.10** نصب شده و مسیر GTA V روی Steam شناسایی شده، اما runtime نتوانسته زنجیرهٔ راه‌اندازی GTA V را کامل کند. رابط لانچر گزارش کرده `GTA5.exe` در مهلت ۲۵ ثانیه اجرا نشده است. در نتیجه، در این آزمایش اجرای بازی و اتصال به سرور تأیید نشده‌اند.

### مسیرهای گزارش‌شده از رایانهٔ آزمایشی

| مورد | مسیر/مقدار |
|---|---|
| نصب GTMP | `D:\New folder (22)\GTMP` |
| Native Client نصب‌شده | `D:\New folder (22)\GTMP\resources\native-client` |
| لاگ‌های CitizenFX | `D:\New folder (22)\GTMP\resources\native-client\logs` |
| GTA V روی Steam | `G:\SteamLibrary\steamapps\common\Grand Theft Auto V` |
| Rockstar Launcher | `D:\rockstar\Launcher.exe` |
| نسخهٔ نصب‌شده | `GTMP 3.0.10` (نسخهٔ `3.0.13` در رابط پیشنهاد شده بود؛ به‌روزرسانی انجام نشده است) |

این مسیرها مربوط به دستگاه آزمایشی‌اند و برای سیستم‌های دیگر قابل تعمیم نیستند.

### خطاهای runtime ثبت‌شده

در دو لاگ `CitizenFX_log_*.log`، فراخوانی‌های زیر شکست خورده‌اند:

```text
Creating ros:legit process failed - 267
Creating ros:launcher process failed - 267
```

پس از آن، GameProc تا حدود دو دقیقه پیام زیر را تکرار کرده است:

```text
Haven't got launcher PID yet...
```

کد Windows `267` معمولاً با `ERROR_DIRECTORY` (مسیر/پوشهٔ کاری نامعتبر) متناظر است. این با شکست `CreateProcess` در ساختن subprocess سازگار است، اما **به‌تنهایی علت دقیق را ثابت نمی‌کند**. باید مسیر واقعی executable و current working directory همان فراخوانی از log/build تشخیصی به دست آید.

### یافته‌های مسیرها

- در پوشهٔ Native نصب‌شده، `data` وجود داشته؛ اما هنگام بررسی، `data\game-storage`, `data\game-storage\launcher` و مسیرهای متداول دیگر وجود نداشته‌اند.
- `Launcher.exe` در مسیرهای بسته‌بندی‌شده‌ای که بررسی شدند پیدا نشده است.
- Rockstar Launcher در `D:\rockstar\Launcher.exe` وجود دارد. این موضوع نبودن executable سیستم را رد می‌کند، اما جایگزین launcher مورد انتظارِ بستهٔ Native نیست و اثبات نمی‌کند subprocessهای ROS درست شروع شده‌اند.
- نصب شامل پنج فرایند `GTMP.exe` بوده و فهرست همان زمان هیچ `GTA5.exe` یا launcher subprocess جداگانه‌ای نشان نداده است. سپس Windows ری‌استارت شد و کاربر تأیید کرده همهٔ فرایندها بسته شدند.
- هنوز بررسی تازه‌ای پس از راه‌اندازی مجدد بازی انجام نشده است.

## شناسه‌ها و شواهد ثبت‌شده

### بستهٔ Windows

- Installer: `D:\gtmp-client-build\launcher\release\GTMP-Setup-3.0.10.exe`
- اندازه: `335,974,015` بایت
- SHA-256:

```text
43FD20DD9BCA13CD7D034B74DCCD8E262D33CF18BB283E897892B05F3FE2ECF7
```

- build ویندوز با exit code `0` تمام شد.
- اعتبارسنج مستقل Native payload در بسته موفق شد و موارد زیر را گزارش کرد:
  - `GTMP.exe`
  - CFX runtime: `CoreRT.dll`, `CitizenGame.dll` و ۶۳ component
  - fallbackهای component DLL (از جمله `adhesive.dll => sticky.dll` و `bin/citizen/gen`)
  - DLLهای ROS و TLS
  - ۲۰ subprocess

اعتبارسنجی بالا حضور و ساختار فایل‌های payload را تأیید می‌کند؛ اجرای صحیح ROS، احراز مالکیت، بازشدن بازی یا اتصال به سرور را آزمایش نمی‌کند.

### فایل‌های Native نصب‌شده که hash آن‌ها ثبت شد

| فایل | اندازه | SHA-256 |
|---|---:|---|
| `GTMP.exe` | 4,944,384 بایت | `1FC1A0155DB44C5BF42FE65363F4307A3493F8CFB4E0C63C3FF3456260A0214B` |
| `ros-patches-five.dll` | 2,576,896 بایت | `463EA6F49F57A4CA09E52E65CD37D9A84308722C2E2BD167A7C92D29E7BB0A08` |
| `GTMP_SubProcess_game_3258_aslr.bin` | 807,936 بایت | `351A3974A5390B637973C9EEE838BB62407F0E76FC011FC03E20141557E51C73` |
| `D:\rockstar\Launcher.exe` | 30,977,144 بایت | `2197506B615467288064642B4DA8B88589F6791EFD29E4F6652FE94F7339C970` |

نسخهٔ فایل‌های سه‌گانهٔ Native در Properties برابر `2.0.0.1` گزارش شده است. صرفاً برابر بودن نسخه/زمان فایل‌ها، سازگاری کامل سورس و DLL را ثابت نمی‌کند.

## نکات مهم تشخیصی و گام بعد

### Patch تشخیصی

در مخزن این patch وجود دارد:

```text
server/fork/diagnostics/ros-working-directory-trace.patch
```

این patch برای نسخه‌ای از `LoopbackTcpServer.cpp` نوشته شده که context آن با سورس محلی Windows کاربر مطابقت ندارد. `git apply --check` روی سورس کاربر با `patch does not apply` شکست خورد؛ patch **اعمال نشد**.

خروجی بررسی سورس Windows نشان داده است:

- HEAD آن clone برابر `c825d6d` با پیام `Merge CEF regressions fixes (mr-974)` بوده است.
- فایل `code/components/ros-patches-five/src/ros/LoopbackTcpServer.cpp` در آن clone با وضعیت `??` نمایش داده شده؛ یعنی از دید Git آن clone، فایل untracked است.
- همان فایل در حوالی خطوط 1743–1766 کد تشخیصی دیگری دارد که نتایج ساخت پوشه‌ها، attributes، مسیر launcher، PID/image process و working directory را در trace ثبت می‌کند.

بنابراین فایل محلی Windows از نظر وضعیت Git و محتوای این فایل با یک checkout تمیز از مخزن یکی فرض نمی‌شود. فایل را با patch جایگزین یا overwrite نکنید.

### بررسی در انتظار

گام بعدی تعیین این است که آیا DLL نصب‌شده واقعاً از سورس دارای trace ساخته شده است یا نه. بررسی فقط‌خواندنیِ درخواست‌شده باید:

1. وجود trace در سورس محلی را نشان دهد؛
2. زمان و SHA-256 فایل نصب‌شدهٔ `ros-patches-five.dll` را ثبت کند؛
3. جدیدترین لاگ‌ها را برای `GTMP ROS WORKDIR TRACE`, خطاهای ROS و پیام انتظار PID جست‌وجو کند.

تا زمان دریافت این شواهد، علت دقیق قطعی نیست. **فعلاً Connect را دوباره اجرا نکنید و patch یا build جدید را بدون بررسی سازگاری انجام ندهید.** پس از تعیین اینکه DLL تشخیصی در نصب هست یا نه، می‌توان تصمیم گرفت آیا اجرای کنترل‌شده برای ساخت لاگ جدید لازم است.

## معماری و اجزای پروژه

GTMP در این مخزن چند مسیر فنی با سطح بلوغ متفاوت دارد. لانچر و Native Client بسته‌بندی‌شده را نباید با نمونهٔ سرور/کلاینت مستقل در `server/` و `client/` یکی دانست.

### 1. لانچر دسکتاپ — `launcher/`

- Electron برای برنامهٔ دسکتاپ و فرایند اصلی؛ React، TypeScript و Vite برای UI.
- صفحات لانچر شامل dashboard، فهرست سرورها، اتصال مستقیم، تنظیمات، پروفایل، فروشگاه، تیکت و موارد مشابه است.
- `electron/native-client.ts` منطق ارتباط لانچر با Native Client را نگه می‌دارد.
- `resources/native-client/` payloadی را نگه می‌دارد که در نصب Windows به منابع برنامه افزوده می‌شود.
- `scripts/validate-native-client.cjs` ساختار و فایل‌های مورد انتظار Native payload را بررسی می‌کند.
- `scripts/write-integrity.cjs` اطلاعات صحت/یکپارچگی build را می‌نویسد.

### 2. Native Client بسته‌بندی‌شده — `launcher/resources/native-client/`

این مسیر شامل runtime بازی و subprocessهای مورد نیاز نصب Windows است. Native runtime از مؤلفه‌های CFX/CitizenFX و سازگارسازی‌های GTMP استفاده می‌کند؛ بنابراین ادعای «هیچ وابستگی یا مؤلفهٔ CFX ندارد» دربارهٔ این مسیر دقیق نیست. وجود بستهٔ Native با استقلال کامل موتور بازی یکی نیست.

راه‌اندازی GTA از این مسیر وابسته به موفقیت subprocessهای ROS و بررسی‌های مجاز مالکیت/احراز هویت فروشگاه است. اعتبارسنجی payload به معنی bypass یا حذف این بررسی‌ها نیست و چنین کاری جزو راه‌حل نیست.

### 3. StarkServer — `server/`

سرور نمونهٔ Node.js/TypeScript برای پروتکل GT، ارتباط WebSocket، نشست، پیام‌ها و snapshot موقعیت است. مخزن شامل ابزار تست کلاینت بدون اجرای GTA، اعتبارسنج resourceها و ساخت artifact نیز هست. تکمیل این سرور به‌تنهایی اثبات نمی‌کند Native Client بسته‌بندی‌شده به آن متصل می‌شود.

### 4. StarkClient — `client/`

کلاینت C++ و ابزارهای bootstrap/test مستقل. README اختصاصی آن وضعیت دقیق‌تری دارد: پروتکل و اسکلت netcode موجودند، اما hookهای هدف GTA و تست کامل درون بازی محدودیت/کار باقی‌مانده دارند. آن را با `GTMP.exe` داخل installer یکی نگیرید.

### 5. سرویس‌های پلتفرم

- `master-server/`: API فهرست/ثبت سرورها و مسیرهای مدیریتی مرتبط.
- `license-server/`: سرویس صدور/اعتبارسنجی لایسنس سرور.
- `admin-panel/` و `mobile-admin/`: رابط‌های مدیریتی وب و موبایل.
- `site/` و `forum/`: اجزای وب عمومی/اجتماعی.
- `resources/[stark]/`: resourceهای سرور بازی؛ از جمله resourceهای امنیتی/مدیریتی.

### 6. ساخت، استقرار و مستندات

- `deploy/`: ابزارها و دستورهای استقرار؛ برخی از آن‌ها برای Windows/VPS هستند.
- `ops/`: فایل‌های عملیاتی و پیکربندی کمکی.
- `docs/`: راهنماهای فارسی معماری، build، استقرار، پروتکل، امنیت و فورک.
- `server/fork/`: اسکریپت‌ها و patchهای منبع فورک Native/CFX؛ patchها را فقط روی revision سازگار اعمال کنید.

## وضعیت بلوغ اجزا

| بخش | وضعیت فعلی | چه چیزی هنوز اثبات نشده/باقی است |
|---|---|---|
| Windows installer 3.0.10 | ساخته و نصب شده؛ build و اعتبارسنج payload موفق | راه‌اندازی موفق GTA V در runtime |
| Native payload | وجود DLLها و subprocessهای مورد انتظار اعتبارسنجی شده | اجرای موفق ROS/launcher و رسیدن به `GTA5.exe` |
| مالکیت/احراز هویت Rockstar/Steam | باید از مسیر رسمی runtime انجام شود | در اجرای ناموفق تا مرحلهٔ موفقیت تأیید نشده |
| StarkServer | نمونهٔ server و تست بدون GTA در مخزن وجود دارد | اتصال سازگار از نصب فعلی Native و تجربهٔ end-to-end بازی |
| StarkClient C++ | اسکلت/protocol و ابزارهای build/test موجود | تکمیل hookهای بازی و اثبات runtime کامل درون GTA |
| پنل‌ها/سرویس‌های پلتفرم | کد و راهنماها در مخزن موجودند | استقرار/عملیات production باید جداگانه روی محیط واقعی تأیید شود |

## شروع توسعه

پیش‌نیازها بر حسب بخش متفاوت‌اند: Node.js/npm برای لانچر و سرویس‌های TypeScript، و Visual Studio 2022/MSVC و CMake برای کلاینت C++ ویندوزی. برای Native fork به زنجیرهٔ build و dependencyهای همان fork و یک revision سازگار نیاز است.

### نصب وابستگی‌های workspace

```bash
npm install
```

### اجرای بخش‌های JavaScript/TypeScript

```bash
# از ریشهٔ مخزن
npm run dev:launcher
npm run dev:master

# StarkServer
cd server
npm install
npm run dev
```

اسکریپت‌ها و پورت‌ها را پیش از استقرار با `package.json` و فایل‌های پیکربندی همان جزء بررسی کنید. برای production، رازها و کلیدهای لایسنس را فقط از محیط امن تزریق کنید؛ آن‌ها را در README، سورس یا commit قرار ندهید.

### تست StarkServer بدون GTA

```bash
cd server
npm install
npm run test:client
```

این تست برای پروتکل/سرور مستقل است و runtime لانچر را آزمایش نمی‌کند.

### ساخت Launcher UI / installer

دستور build ویندوز در بخش بعدی آمده است. به‌طور معمول، `build:win` ابتدا typecheck، build Electron/Vite و اعتبارسنج Native payload را اجرا می‌کند و سپس NSIS installer را می‌سازد. build فقط هنگامی معتبر است که exit code و نتیجهٔ validator را با هم بررسی کنید.

## ساخت لانچر ویندوز

از پوشهٔ `launcher`:

```bat
npm install
npm run build:win
```

خروجی طبق `launcher/package.json` در `launcher/release/` قرار می‌گیرد. قبل از انتشار:

1. مطمئن شوید payload صحیح در `launcher/resources/native-client/` قرار دارد.
2. خروجی `validate:native` را بررسی کنید.
3. exit code کل build را بررسی کنید؛ چاپ یک پیام موفقیت به‌تنهایی کافی نیست.
4. اندازه و SHA-256 installer را ثبت کنید.
5. نصب، شروع واقعی `GTA5.exe` و اتصال را به‌عنوان آزمون‌های runtime جداگانه انجام دهید.

## امنیت، مالکیت بازی و مجوزها

- GTMP نباید احراز هویت Rockstar/Steam یا بررسی مالکیت واقعی GTA V را دور بزند. خطای launcher نباید با حذف این کنترل‌ها «رفع» شود.
- لاگ‌های تشخیصی را پیش از انتشار عمومی از نام کاربری، مسیرهای خصوصی، شناسه‌ها و اطلاعات حساس پاک کنید.
- کلیدهای API، رمزها، لایسنس سرور و فایل‌های `.env` را commit نکنید.
- فایل‌های بازی، Rockstar Launcher و assetهای دارای مجوز را به مخزن یا installer اضافه نکنید مگر مجوز و روش توزیع آن‌ها روشن و مجاز باشد. اعتبارسنجی فایل نصب‌شده به معنی مجاز بودن بازتوزیع آن‌ها نیست.
- وضعیت مجوز هر dependency و سورس بالادستی را مطابق مجوز خودشان رعایت کنید؛ مجوز یک جزء را به کل مخزن تعمیم ندهید.

## مستندات مرتبط

- [راهنمای کامل راه‌اندازی فارسی](docs/GTMP_FULL_SETUP_FA.md)
- [راهنمای استقرار فارسی](docs/DEPLOYMENT_FA.md)
- [راهنمای build فورک/FXDK](docs/FXDK_BUILD_FA.md)
- [معماری سرویس‌ها](docs/ARCHITECTURE_IRAN_FA.md)
- [پروتکل GT](docs/PROTOCOL_FA.md)
- [مقایسهٔ runtime فورک](docs/VMP_RUNTIME_COMPARISON_FA.md)
- [امنیت](docs/SECURITY_FA.md)
- [StarkServer](server/README.md)
- [StarkClient](client/README.md)
- [راهنمای deploy](deploy/README_FA.md)

---

© 2026 GTMP / GT. این README وضعیت همین مخزن و شواهد ثبت‌شدهٔ آزمایش را توصیف می‌کند؛ ادعای موفقیت runtime یا آماده‌بودن production بدون آزمون مستقل ندارد.
