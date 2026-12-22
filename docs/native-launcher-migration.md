# GTMP native-launcher migration

## Chosen end state

The primary user-facing application is the CitizenFX-derived native C++ executable, built and installed as `GTMP.exe`. Users start GTMP from that executable; it owns the launcher window, application lifecycle, deep links, GTA detection, and the handoff into the native game runtime. The final distributable must not contain or start Electron.

The existing React screens can remain as static UI assets during the migration, hosted inside a CEF browser view owned by the native application. The privileged boundary (`connect`, native filesystem access, window controls, device identity, progress, and deep links) moves from Electron IPC/preload to a versioned native bridge. `NativeLauncherUI.cpp` now provides a separate CEF host plugin dispatched by `GTMP.exe`; it still needs a Windows build and lifecycle smoke test before the CEF host can be accepted. The current `UpdaterUI.cpp` remains only a splash/progress UI, not the full launcher.

## Current state

- The working tree already configures the native GTA V target and its main output as `GTMP.exe`, with GTMP product identity and `gt://` protocol. Keep that native target authoritative.
- The current Windows installer is still produced by `electron-builder`; `components/launcher/electron/main.ts` owns the main window, native-client process launch, file/path access, device ID, and connection status.
- `ConnectToNative.cpp::Component_RunPreInit()` parses `gt://connect/<target>` (and preserves URL query parameters); no explicit `+connect <target>` parser was found in the C++ launcher/glue sources. `CrossBuildLaunch.cpp` recognizes supported `-b<build>` flags. Do not assume Electron's current `+connect` argument vector is the native protocol contract without a Windows runtime test.
- The native CitizenFX launcher has an existing small WinUI/Win32 update/progress window, self-install flow, and GTA launch pipeline. A separate Win32/CEF host plugin has now been added for `GTMP.exe --launcher-ui`; its native build and Windows runtime lifecycle remain unverified, and it does not yet provide a working connect/self-repair bridge.
- `components/launcher/src/gtmp-native-bridge.d.ts` now defines the renderer-to-host contract. It is deliberately host-neutral so the current Electron preload and the future native C++ host can implement the same interface.
- `npm run build:ui` is the static React build entry point for native-host packaging. It does not invoke `electron-builder`.

## Migration phases

1. **Separate renderer from Electron APIs.** Keep the React UI buildable as static assets and define a stable `window.gtmp` host contract. Do not remove the Electron release path until native parity is demonstrated.
2. **Add the native launcher shell.** Make `GTMP.exe` own the user-facing window and load the static UI through an embedded native browser view. Validate the Cfx/CEF lifecycle, UI asset location, window messages, and shutdown behavior on Windows.
3. **Move privileged operations into C++.** Implement the host bridge for folder selection, GTA path detection, device ID, version, connection, launch progress/errors, self-repair/update, and deep-link delivery. Preserve the current legal Rockstar/ownership checks; do not substitute the master-server OTP entitlement for platform ownership.
4. **Make native installation the release path.** Install the complete runtime and UI assets, register `gt://` to `GTMP.exe`, create/remove GTMP shortcuts and registry entries, and update the native runtime without Electron. `GTMP.exe` remains the visible product executable; the setup program is only an installer.
5. **Prove parity, then retire Electron.** Verify the complete existing user journey and packaged runtime on a clean Windows machine before removing Electron source/dependencies and the Electron-based installer.

## Functional parity checklist

- OTP onboarding/login and persistent account/session state.
- Server discovery, detail pages, favorites, direct connect, and `gt://connect` links.
- Settings, GTA path selection/detection, native configuration, and language/preferences.
- Profile, friends, leaderboard, referrals, support tickets, shop/boost flows, and external links.
- Connection validation, Rockstar Launcher installation/presence handling, anti-cheat checks, native process launch, status/error reporting, and cancellation/cleanup.
- Native install/update/repair flow, version reporting, stable device identity, and window controls.

## Release acceptance criteria

- The installed user's primary entry point is `GTMP.exe` from the native CitizenFX-derived build.
- The final installed product does not ship `electron.exe`, Electron runtime files, `dist-electron`, or an Electron-owned main window.
- All parity checklist flows work from the native launcher, including cold-start `gt://` links and a clean install.
- The launcher starts the packaged GTMP runtime with a consistent `GTMP.exe` / `GTMP.app` / `GTMP.ini` identity and does not silently fall back to a FiveM payload.
- Native build, packaging, and smoke-test results are recorded separately; a structurally valid package alone is not evidence that GTA or ROS launched successfully.
