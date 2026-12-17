import { execFileSync, spawn } from 'child_process'
import fs from 'fs'
import path from 'path'
import { BrowserWindow, dialog, shell } from 'electron'

const WINGET_PACKAGE_ID = 'RockstarGames.Launcher'
const OFFICIAL_DOWNLOAD_PAGE = 'https://socialclub.rockstargames.com/rockstar-games-launcher'
const INSTALL_TIMEOUT_MS = 5 * 60_000
const DETECT_TIMEOUT_MS = 90_000

export type RockstarLauncherInstall = {
  executable: string
}

export type EnsureRockstarLauncherResult =
  | { ok: true; executable: string; installedNow: boolean }
  | { ok: false; error: string }

function registryInstallFolders(): string[] {
  if (process.platform !== 'win32') return []

  const keys = [
    'HKLM\\SOFTWARE\\WOW6432Node\\Rockstar Games\\Launcher',
    'HKLM\\SOFTWARE\\Rockstar Games\\Launcher',
    'HKCU\\SOFTWARE\\Rockstar Games\\Launcher',
  ]
  const folders: string[] = []

  for (const key of keys) {
    try {
      const output = execFileSync('reg.exe', ['query', key, '/v', 'InstallFolder'], {
        encoding: 'utf8',
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 5_000,
      })
      const match = output.match(/InstallFolder\s+REG_(?:SZ|EXPAND_SZ)\s+(.+)/i)
      if (match?.[1]) folders.push(match[1].trim().replace(/^"|"$/g, ''))
    } catch {
      // A missing registry view is normal; check the other views and defaults.
    }
  }

  return folders
}

function hasValidRockstarSignature(executable: string): boolean {
  if (process.platform !== 'win32') return false
  const escapedPath = executable.replace(/'/g, "''")
  const command = `$signature = Get-AuthenticodeSignature -LiteralPath '${escapedPath}'; if ($signature.Status -eq 'Valid' -and $signature.SignerCertificate -and $signature.SignerCertificate.Subject -match '(?i)Rockstar Games') { exit 0 } else { exit 1 }`
  try {
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], {
      windowsHide: true,
      stdio: 'ignore',
      timeout: 15_000,
    })
    return true
  } catch {
    return false
  }
}

export function findInstalledRockstarLauncher(): RockstarLauncherInstall | null {
  if (process.platform !== 'win32') return null

  const folders = [
    ...registryInstallFolders(),
    process.env.ProgramW6432 ? path.join(process.env.ProgramW6432, 'Rockstar Games', 'Launcher') : '',
    process.env.ProgramFiles ? path.join(process.env.ProgramFiles, 'Rockstar Games', 'Launcher') : '',
    process.env['ProgramFiles(x86)'] ? path.join(process.env['ProgramFiles(x86)']!, 'Rockstar Games', 'Launcher') : '',
  ].filter(Boolean)

  const seen = new Set<string>()
  for (const folder of folders) {
    const executable = path.resolve(path.basename(folder).toLowerCase() === 'launcher.exe'
      ? folder
      : path.join(folder, 'Launcher.exe'))
    const key = executable.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)

    try {
      if (!fs.statSync(executable).isFile() || fs.statSync(executable).size < 64 * 1024) continue
    } catch {
      continue
    }

    // Only accept the genuine, validly signed Rockstar executable from the
    // registered installation or standard install directory.
    if (hasValidRockstarSignature(executable)) return { executable }
  }

  return null
}

function runWingetInstall(): Promise<void> {
  return new Promise((resolve, reject) => {
    let child
    try {
      child = spawn('winget.exe', [
        'install',
        '--exact',
        '--id', WINGET_PACKAGE_ID,
        '--source', 'winget',
        '--accept-source-agreements',
        '--accept-package-agreements',
        '--interactive',
      ], {
        windowsHide: false,
        stdio: 'ignore',
      })
    } catch (error) {
      reject(error)
      return
    }

    const timeout = setTimeout(() => {
      child.kill()
      reject(new Error('نصب Rockstar Games Launcher بیش از حد طول کشید.'))
    }, INSTALL_TIMEOUT_MS)

    child.once('error', (error) => {
      clearTimeout(timeout)
      reject(error)
    })
    child.once('close', (code) => {
      clearTimeout(timeout)
      if (code === 0) resolve()
      else reject(new Error(`winget با کد ${code ?? 'نامشخص'} متوقف شد.`))
    })
  })
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function showInstallFailure(parent: BrowserWindow | undefined, message: string): Promise<void> {
  const options = {
    type: 'warning' as const,
    title: 'نصب Rockstar Games Launcher کامل نشد',
    message,
    detail: 'برای ورود و بررسی مالکیت، Rockstar Games Launcher رسمی لازم است. احراز هویت را دور نمی‌زنیم.',
    buttons: ['بازکردن صفحهٔ رسمی دانلود', 'بعداً'],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  }
  const result = parent
    ? await dialog.showMessageBox(parent, options)
    : await dialog.showMessageBox(options)
  if (result.response === 0) await shell.openExternal(OFFICIAL_DOWNLOAD_PAGE)
}

/**
 * Check for the official Rockstar Games Launcher before starting the native
 * client. If absent, ask the player before invoking the official WinGet package
 * (which uses Rockstar's signed installer and may show UAC / installer UI).
 */
export async function ensureRockstarLauncherInstalled(
  parent?: BrowserWindow | null,
): Promise<EnsureRockstarLauncherResult> {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Rockstar Games Launcher preflight پشتیبانی‌شده فقط روی Windows است.' }
  }

  const existing = findInstalledRockstarLauncher()
  if (existing) return { ok: true, executable: existing.executable, installedNow: false }

  const parentWindow = parent && !parent.isDestroyed() ? parent : undefined
  const consentOptions = {
    type: 'info' as const,
    title: 'Rockstar Games Launcher لازم است',
    message: 'Rockstar Games Launcher رسمی روی این سیستم پیدا نشد.',
    detail: 'GTMP برای راه‌اندازی رسمی ROS به آن نیاز دارد. با انتخاب «نصب رسمی»، WinGet نصب‌کنندهٔ Rockstar را اجرا می‌کند؛ ممکن است پنجرهٔ نصب یا تأیید Windows ظاهر شود. ورود Rockstar و بررسی مالکیت بازی همچنان الزامی می‌ماند.',
    buttons: ['نصب رسمی Rockstar', 'دانلود رسمی دستی', 'لغو اتصال'],
    defaultId: 0,
    cancelId: 2,
    noLink: true,
  }
  const consent = parentWindow
    ? await dialog.showMessageBox(parentWindow, consentOptions)
    : await dialog.showMessageBox(consentOptions)

  if (consent.response === 2) {
    return { ok: false, error: 'نصب Rockstar Games Launcher لغو شد؛ بازی اجرا نشد.' }
  }
  if (consent.response === 1) {
    await shell.openExternal(OFFICIAL_DOWNLOAD_PAGE)
    return { ok: false, error: 'صفحهٔ رسمی دانلود باز شد. پس از نصب Rockstar Games Launcher، دوباره اتصال را بزن.' }
  }

  try {
    await runWingetInstall()
  } catch (error: any) {
    const message = error?.message || 'نصب‌کننده اجرا نشد.'
    await showInstallFailure(parentWindow, message)
    return { ok: false, error: `نصب Rockstar Games Launcher ناموفق بود: ${message}` }
  }

  const deadline = Date.now() + DETECT_TIMEOUT_MS
  while (Date.now() < deadline) {
    const installed = findInstalledRockstarLauncher()
    if (installed) {
      return { ok: true, executable: installed.executable, installedNow: true }
    }
    await delay(1_500)
  }

  const message = 'WinGet پایان موفق گزارش کرد، اما نصب معتبر و امضاشدهٔ Rockstar در Registry پیدا نشد.'
  await showInstallFailure(parentWindow, message)
  return { ok: false, error: `${message} بازی اجرا نشد.` }
}
