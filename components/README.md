# GTMP Platform Components

این درخت شامل سه برنامهٔ مستقل GTMP است که کنار سورس FiveM در همین مخزن قرار گرفته‌اند. آن‌ها بخشی از موتور FiveM نیستند و در گراف ساخت `code/components/config.lua` ثبت نمی‌شوند:

- `launcher/` — رابط دسکتاپ Electron/React برای اتصال، انتخاب سرور و مدیریت ران‌شروع.
- `master-server/` — سرور API برای فهرست سرورها، احراز هویت SMS.ir/بله، پنل ادمین، بن‌ها و فروشگاه.
- `admin-panel/` — پنل وب مدیریت.

هیچ فایل `.env` واقعی در این درخت نیست؛ فقط `.env.example` و نام متغیرها وجود دارد. پوشه‌های `dist/`، `release/` و `node_modules/` محصول ساخت هستند و نباید کامیت شوند.

## سازگاری با FiveM

این اجزا به سورس FiveM وابسته نیستند. لانچر برای اجرای بازی به یک runtime بومی جداگانه نیاز دارد که در این بسته همراه نیست؛ `resources/native-client/` فقط یک نشانگر `.gitkeep` است. بنابراین ساخت رابط لانچر ممکن است، اما اجرای کامل ویندوزی لانچر به ساخت runtime بومی نیاز دارد.

# GTMP — GTA V Multiplayer Platform

GTMP (GT) is a multi-component project for a GTA V multiplayer platform. The repository contains a desktop launcher, a packaged native runtime, experimental multiplayer client/server components, platform APIs, admin interfaces, deployment tooling, and Persian-language documentation.

## Full project guide and current status

The complete project overview, component architecture, build notes, security constraints, and current Windows runtime investigation are maintained in **[FULL_README.md](FULL_README.md)**.

> **Current runtime status:** The Windows installer and native payload validation succeeded, but a successful launch of `GTA5.exe` from the installed launcher has not yet been verified. The reported ROS subprocess failures (`CreateProcess` error 267) remain under investigation. See the [current status and evidence](FULL_README.md#وضعیت-فعلی-مشکل-اجرای-gta-v).

## Repository map

- `launcher/` — Electron + React desktop launcher and packaged native client resources.
- `server/` — Node.js/TypeScript StarkServer prototype and test tooling.
- `client/` — C++ StarkClient/bootstrap prototype and protocol tests.
- `master-server/`, `license-server/` — platform APIs.
- `admin-panel/`, `mobile-admin/`, `site/`, `forum/` — web interfaces and site components.
- `deploy/`, `ops/` — build and deployment utilities.
- `docs/` — detailed architecture, security, protocol, build, and deployment guides.

## Quick development entry points

```bash
npm install
npm run dev:launcher
npm run dev:master
```

For StarkServer development and tests:

```bash
cd server
npm install
npm run dev
# In another terminal:
npm run test:client
```

These development commands do not validate the installed GTA runtime. For platform requirements, build instructions, verified results, and troubleshooting, start with **[FULL_README.md](FULL_README.md)**.

## Important security note

GTMP must preserve Rockstar/Steam authentication and genuine game-ownership checks. Do not bypass those checks to work around launcher or runtime errors. Never commit credentials, license keys, or private `.env` files.
