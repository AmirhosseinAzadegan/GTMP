import { app, BrowserWindow, ipcMain, dialog, shell, session, screen } from 'electron'
import path from 'path'
import fs from 'fs'
import { spawn, execFileSync } from 'child_process'
import crypto from 'crypto'
import { findNativeClient } from './native-client'
import { ensureRockstarLauncherInstalled } from './rockstar-launcher'
import https from 'https'
import http from 'http'

// CommonJS build (dist-electron) — __dirname is native here

let mainWindow: BrowserWindow | null = null
const isDev = !app.isPackaged

// ---- gt:// deep links (e.g. gt://connect/play.gtmp.ir:30120) + single instance ----
function handleGtLink(link: string){
  const m = link.match(/^gt:\/\/(?:connect\/)?([^\/:?]+)(?::(\d+))?(?:\/.*)?$/)
  if(m && mainWindow){
    mainWindow.webContents.send('stark:deeplink', { host: m[1], port: m[2] || '30120' })
  }
}
const gotLock = app.requestSingleInstanceLock()
if(!gotLock){ app.quit() } else {
  app.on('second-instance', (_e, argv) => {
    const link = (argv || []).find(a=>a.startsWith('gt://'))
    if(link) handleGtLink(link)
    if(mainWindow){ if(mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus() }
  })
}
app.setAsDefaultProtocolClient('gt')
if(process.platform === 'win32' && !isDev){
  // cold-start: link may be in argv when app was closed
  const cold = (process.argv || []).find(a=>a.startsWith('gt://'))
  if(cold) setTimeout(()=> handleGtLink(cold), 1500)
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1100,
    minHeight: 700,
    frame: false,
    transparent: false,
    backgroundColor: '#070A12',
    // Vite copies public/icon.png to dist/icon.png; public/ is not packaged.
    icon: path.join(__dirname, '../dist/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      enableRemoteModule: false,
    } as any,
    show: true,
    fullscreen: false,
    fullscreenable: true,
    autoHideMenuBar: true,
    titleBarStyle: 'hidden'
  })

  const coverTaskbar = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return
    try {
      const d = screen.getDisplayMatching(mainWindow.getBounds()) || screen.getPrimaryDisplay()
      const b = d.bounds
      if (mainWindow.isMaximized()) mainWindow.unmaximize()
      mainWindow.setBounds({ x: b.x, y: b.y, width: b.width, height: b.height })
      mainWindow.setFullScreen(true)
    } catch {
      try { mainWindow.setFullScreen(true) } catch { mainWindow.maximize() }
    }
    mainWindow.show()
  }
  mainWindow.once('ready-to-show', coverTaskbar)
  mainWindow.webContents.once('did-finish-load', () => setTimeout(coverTaskbar, 200))
  setTimeout(coverTaskbar, 2500)
  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.warn('did-fail-load', code, desc, url)
    coverTaskbar()
  })
  mainWindow.webContents.on('render-process-gone', (_e, d) => console.warn('renderer gone', d))
  mainWindow.webContents.on('did-finish-load', () => {
    const cold = (process.argv || []).find(a=>a.startsWith('gt://'))
    if(cold) handleGtLink(cold)
  })

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    // Only allow gtmp.ir and localhost, rest via external browser
    const ok = url.startsWith('https://gtmp.ir') || url.startsWith('https://amirazadegan.ir') || url.startsWith('https://master.gtmp.ir') || url.startsWith('https://cdn.gtmp.ir') || url.startsWith('https://forum.gtmp.ir')
    if (ok) shell.openExternal(url)
    else if (url.startsWith('http')) shell.openExternal(url)
    return { action: 'deny' }
  })

  // Block in-page navigation to external origins
  mainWindow.webContents.on('will-navigate', (e, url) => {
    const allowed = url.startsWith('http://localhost:5173') || url.startsWith('file://')
    if (!allowed) { e.preventDefault(); if (url.startsWith('http')) shell.openExternal(url) }
  })

  // Deny all permission requests (camera/mic/geolocation)
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false))
  session.defaultSession.setPermissionCheckHandler(() => false)

  // Hardened headers
  session.defaultSession.webRequest.onHeadersReceived((details, cb) => {
    if (String(details.url||'').startsWith('file:')) return cb({ responseHeaders: details.responseHeaders })
    cb({
      responseHeaders: {
        ...details.responseHeaders,
        'X-Content-Type-Options': ['nosniff'],
        'X-Frame-Options': ['DENY']
      }
    })
  })
}

app.whenReady().then(createWindow)

app.on('web-contents-created', (_e, contents) => {
  contents.on('will-attach-webview', (e) => e.preventDefault())
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})

// IPC handlers
ipcMain.handle('window:minimize', () => mainWindow?.minimize())
ipcMain.handle('window:maximize', () => {
  if (mainWindow?.isMaximized()) mainWindow.unmaximize()
  else mainWindow?.maximize()
})
ipcMain.handle('window:setFullscreen', (_e, on: boolean) => {
  if (!mainWindow) return
  if (on) {
    try {
      const d = screen.getDisplayMatching(mainWindow.getBounds()) || screen.getPrimaryDisplay()
      const b = d.bounds
      if (mainWindow.isMaximized()) mainWindow.unmaximize()
      mainWindow.setBounds({ x: b.x, y: b.y, width: b.width, height: b.height })
      mainWindow.setFullScreen(true)
    } catch { mainWindow.setFullScreen(true) }
  } else {
    mainWindow.setFullScreen(false)
    mainWindow.maximize()
  }
})
ipcMain.handle('window:close', () => mainWindow?.close())
ipcMain.handle('window:isMaximized', () => mainWindow?.isMaximized() ?? false)

ipcMain.handle('dialog:openDirectory', async () => {
  if (!mainWindow) return null
  const result = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'] })
  return result.canceled ? null : result.filePaths[0]
})

ipcMain.handle('fs:exists', async (_e, p: string) => fs.existsSync(p))

// ═══ StarkGuard لانچر — اسکن پیش از اجرا + پایش زمان اجرا ═══
const CHEAT_FILE_HINTS = ['eulen','redengine','brutan','hammafia','lynx','absolute','dopolten','tiago','skript','lexicon','lxb','fallback menu','fx injector']
const PROXY_DLLS = ['d3d11.dll','dxgi.dll','d3d9.dll','dinput8.dll','winmm.dll','version.dll','uxtheme.dll']
const ASI_ALLOW = new Set(['heapadjuster.asi','lua.asi'])
const PROXY_ALLOW = new Set(['d3d11.dll','dinput8.dll'])
const PROC_BLOCK = ['cheatengine','cheat engine','dnspy','ilspy','processhacker','x64dbg','x32dbg','ollydbg','httpdebugger','petools','extremedumper']

function starkScanGameFolder(dir: string): string[] {
  const found: string[] = []
  try{
    for(const f of fs.readdirSync(dir)){
      const lf = f.toLowerCase()
      if(lf.endsWith('.asi')) { if(!ASI_ALLOW.has(lf)) found.push(`asi-loader:${f}`) }
      else if(PROXY_DLLS.includes(lf) && !PROXY_ALLOW.has(lf)) found.push(`proxy-dll:${f}`)
      else if(CHEAT_FILE_HINTS.some(h=> lf.includes(h))) found.push(`cheat-file:${f}`)
    }
  }catch{}
  return found
}
function starkScanProcesses(cb: (hits: string[]) => void){
  if(process.platform !== 'win32') return cb([])
  const { exec } = require('child_process')
  exec('tasklist /fo csv /nh', { windowsHide: true } as any, (e: any, out: string) => {
    if(e || !out) return cb([])
    const hits: string[] = []
    for(const line of out.split('\n')){
      const name = (line.split('","')[0] || '').replace(/"/g, '').toLowerCase().trim()
      if(!name) continue
      if(PROC_BLOCK.some(b=> name.includes(b))) hits.push(name)
    }
    cb([...new Set(hits)])
  })
}
function starkReport(findings: string[]){
  const master = process.env.STARK_MASTER_URL || 'https://master.gtmp.ir'
  try{
    fetch(`${master}/api/anticheat/scan`, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ playerId: 'launcher', serverId: 'launcher', resources: findings, source: 'starkguard-launcher' })
    }).catch(()=>{})
  }catch{}
}

// ═══ وضعیت واقعی اتصال — گزارش هر مرحله به UI (رفع «هیچ اتفاقی نمی‌افتد») ═══
let activeNativePid: number | null = null
function sendConnectStatus(stage: 'launching' | 'connecting' | 'ok' | 'error', text: string, percent?: number){
  try{ mainWindow?.webContents.send('launcher:connectStatus', { stage, text, percent }) }catch{}
}
function fileSize(p: string): number { try{ return fs.statSync(p).size }catch{ return 0 } }
function isProcessRunning(imageName: string): boolean {
  if(process.platform !== 'win32') return false
  try{
    const out = execFileSync('tasklist.exe', ['/FI', `IMAGENAME eq ${imageName}`, '/NH'], { encoding: 'utf8', windowsHide: true })
    return String(out).toLowerCase().includes(imageName.toLowerCase())
  }catch{ return false }
}
function tailFileFrom(p: string, from: number): string {
  try{
    const size = fileSize(p)
    if(from >= size) return ''
    const start = Math.max(from, size - 16384)
    const buf = Buffer.alloc(size - start)
    const fd = fs.openSync(p, 'r')
    try{ fs.readSync(fd, buf, 0, buf.length, start) }finally{ fs.closeSync(fd) }
    return buf.toString('utf8')
  }catch{ return '' }
}
function watchConnect(child: any, gtaPath: string, nativeRoot: string, target: string){
  const startedAt = Date.now()
  const logPaths = [
    path.join(nativeRoot, 'GTMP.log'),
    path.join(nativeRoot, 'CitizenFX.log'),
    path.join(gtaPath, 'GTMP.log'),
    path.join(gtaPath, 'CitizenFX.log'),
    path.join(gtaPath, 'gtmp.log'),
  ]
  const offsets = new Map(logPaths.map(p => [p, fileSize(p)]))
  const state = { done: false, exitCode: null as number | null }
  let gameSeen = false
  let waitMessageShown = false
  const stopChild = () => {
    try{ if(!child.killed) child.kill() }catch{}
    if(activeNativePid === child.pid) activeNativePid = null
  }
  try{
    child.on('error', (error: Error) => {
      if(state.done) return
      state.done = true
      stopChild()
      sendConnectStatus('error', `اجرای کلاینت Native ناموفق بود: ${error.message}`, 10)
    })
    child.on('exit', (code: number | null) => {
      state.exitCode = code
      if(activeNativePid === child.pid) activeNativePid = null
    })
  }catch{}

  sendConnectStatus('launching', `در حال اجرای Native Client — هدف ${target} …`, 20)
  const iv = setInterval(()=>{
    if(state.done) return
    const elapsed = Date.now() - startedAt
    const gtaRunning = isProcessRunning('GTA5.exe')
    if(gtaRunning && !gameSeen){
      gameSeen = true
      sendConnectStatus('connecting', 'GTA V اجرا شد؛ در حال برقراری ارتباط با سرور …', 60)
    }
    const log = logPaths.map(p => {
      const from = offsets.get(p) || 0
      const text = tailFileFrom(p, from)
      offsets.set(p, fileSize(p))
      return text
    }).join('\n')

    if(/(fatal|unhandled|crash|failed to launch|could not connect|connection failed|handshake rejected)/i.test(log)){
      state.done = true
      clearInterval(iv)
      stopChild()
      return sendConnectStatus('error', `Native Client برای ${target} خطا داد؛ لاگ کلاینت را بررسی کن.`, gameSeen ? 60 : 35)
    }
    if(/(connected|connection established|authenticated|welcome|joining)/i.test(log)){
      state.done = true
      clearInterval(iv)
      return sendConnectStatus('ok', `اتصال به ${target} برقرار شد ✓`, 100)
    }
    if(state.exitCode !== null && !gtaRunning && elapsed < 45000){
      state.done = true
      clearInterval(iv)
      stopChild()
      return sendConnectStatus('error', `Native Client قبل از اجرای GTA V بسته شد (کد ${state.exitCode ?? 0}). مسیر GTA، نسخه بازی و لاگ کلاینت را بررسی کن.`, 20)
    }
    if(!gtaRunning && elapsed > 8000 && !waitMessageShown){
      waitMessageShown = true
      sendConnectStatus('launching', 'Native Client فعال است؛ در حال آماده‌سازی و اجرای GTA V …', 35)
    }
    if(!gtaRunning && elapsed > 45000){
      state.done = true
      clearInterval(iv)
      stopChild()
      return sendConnectStatus('error', 'GTA5.exe تا ۴۵ ثانیه اجرا نشد؛ مسیر GTA یا سازگاری build بازی را بررسی کن.', 35)
    }
    if(gtaRunning && elapsed > 90000){
      state.done = true
      clearInterval(iv)
      stopChild()
      return sendConnectStatus('error', 'GTA V اجرا شد اما handshake سرور تا ۹۰ ثانیه کامل نشد؛ وضعیت شبکه و لاگ کلاینت را بررسی کن.', 60)
    }
  }, 1500)
  setTimeout(()=>{ if(!state.done){ state.done = true; clearInterval(iv) } }, 120000)
  try{ iv.unref?.() }catch{}
}

ipcMain.handle('launch:connect', async (_e, { ip, port, gtaPath, starkGuard }: { ip: string, port: string, gtaPath: string, txdPoolSize?: number, starkGuard?: boolean }) => {
  const cleanIp = String(ip || '').trim()
  const numericPort = Number(port)
  if(!cleanIp || /[\s/\\]/.test(cleanIp) || !Number.isInteger(numericPort) || numericPort < 1 || numericPort > 65535){
    return { success: false, error: 'آدرس یا پورت سرور معتبر نیست.' }
  }
  if (!gtaPath || !fs.existsSync(path.join(gtaPath, 'GTA5.exe'))) {
    return { success: false, error: 'مسیر GTA V نامعتبر است. لطفا از تنظیمات مسیر را اصلاح کن.' }
  }
  const detectedBuild = detectGtaBuild(gtaPath)
  if ('error' in detectedBuild) {
    return { success: false, error: detectedBuild.error }
  }
  if (starkGuard !== false) {
    const folderFindings = starkScanGameFolder(gtaPath)
    const procFindings = await new Promise<string[]>((res)=> starkScanProcesses(res))
    const findings = [...folderFindings, ...procFindings.map(p=>`proc:${p}`)]
    if(findings.length){
      starkReport(findings)
      return { success:false, error: `StarkGuard: محیط بازی تمیز نیست — (${findings.slice(0,4).join('، ')})\nفایل‌های مشکوک را حذف/ببند و دوباره تلاش کن.` }
    }
  }

  // The normal launcher path is the real Native Fork client. The old
  // starkboot.exe + injected starkclient.dll path is intentionally not used
  // here: it speaks the custom skeleton protocol and is not a Native client.
  const artifact = findNativeClient({
    resourcesPath: process.resourcesPath,
    moduleDir: __dirname,
    gtaPath,
    environment: process.env,
  })
  if(!artifact){
    return {
      success: false,
      error: 'Native Client معتبر GTMP پیدا نشد. پوشهٔ resources\\native-client باید GTMP.exe و gtmp-native-client.json با قرارداد هویت GTMP را داشته باشد؛ payload قدیمی FiveM پذیرفته نمی‌شود. برای مسیر توسعه، GTMP_NATIVE_CLIENT_EXE را به GTMP.exe داخل همان پوشهٔ دارای manifest اشاره بده (نام قدیمی STARK_NATIVE_CLIENT_EXE هم پذیرفته می‌شود).'
    }
  }

  const targetHost = cleanIp.includes(':') && !(cleanIp.startsWith('[') && cleanIp.endsWith(']')) ? `[${cleanIp}]` : cleanIp
  const target = `${targetHost}:${numericPort}`
  if(activeNativePid !== null){
    try{
      process.kill(activeNativePid, 0)
      return { success: false, error: 'یک اتصال دیگر هنوز در حال اجراست؛ ابتدا آن را لغو یا بسته کن.' }
    }catch{ activeNativePid = null }
  }

  const serverBuildResult = await fetchServerGameBuild(targetHost, numericPort)
  if (typeof serverBuildResult !== 'number') {
    return { success: false, error: serverBuildResult.error }
  }
  const serverBuild = serverBuildResult

  // Ensure the genuine Rockstar launcher exists before entering the native ROS
  // flow. The helper prompts before installing the official signed package and
  // never skips Rockstar sign-in or ownership validation.
  const rockstarLauncher = await ensureRockstarLauncherInstalled(mainWindow)
  if (!rockstarLauncher.ok) {
    return { success: false, error: rockstarLauncher.error }
  }

  try{
    writeNativeGameConfig(artifact.root, gtaPath, serverBuild)
    const child = spawn(artifact.executable, ['+connect', target, `-b${serverBuild}`], {
      detached: true,
      stdio: 'ignore',
      cwd: artifact.root,
      windowsHide: true,
      env: {
        ...process.env,
        GTMP_GAME_PATH: gtaPath,
        GTMP_CONNECT_TARGET: target,
        GTMP_SERVER_GAME_BUILD: String(serverBuild),
        GTMP_ROCKSTAR_LAUNCHER_EXE: rockstarLauncher.executable,
      },
    })
    activeNativePid = child.pid ?? null
    child.unref()
    watchConnect(child, gtaPath, artifact.root, target)

    let runtimeReported = false
    const watchdog = setInterval(()=>{
      if(runtimeReported) { clearInterval(watchdog); return }
      starkScanProcesses((hits)=>{
        if(hits.length){ runtimeReported = true; starkReport(hits.map(p=>`runtime-proc:${p}`)); clearInterval(watchdog) }
      })
    }, 20000)
    setTimeout(()=> clearInterval(watchdog), 6 * 3600_000).unref?.()
    return {
      success: true,
      message: `Native Client ✓ | GTA فایل ${detectedBuild.version} | بیلد سرور ${serverBuild} | در حال اتصال به ${target}...`
    }
  } catch (err: any) {
    return { success: false, error: 'اجرای Native Client ناموفق بود: ' + err.message }
  }
})

ipcMain.handle('app:getVersion', () => app.getVersion())

// تشخیص خودکار مسیر GTA V (ویندوز: رجیستری راک‌استار + مسیرهای رایج) — best-effort
ipcMain.handle('launch:detectGta', async () => {
  if(process.platform !== 'win32') return null
  const { execFile } = require('child_process')
  const regs = [
    ['reg','query','HKLM\\SOFTWARE\\WOW6432Node\\Rockstar Games\\Grand Theft Auto V','/v','InstallFolder'],
    ['reg','query','HKLM\\SOFTWARE\\Rockstar Games\\Grand Theft Auto V','/v','InstallFolder'],
  ]
  const common = [
    'C:\\Program Files\\Rockstar Games\\Grand Theft Auto V',
    'C:\\Program Files (x86)\\Rockstar Games\\Grand Theft Auto V',
    'D:\\Program Files\\Rockstar Games\\Grand Theft Auto V',
    'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Grand Theft Auto V',
    'C:\\Program Files\\Epic Games\\GTA5',
  ]
  const exists = (dir: string)=> { try{ return dir && fs.existsSync(path.join(dir, 'GTA5.exe')) }catch{ return false } }
  for(const [exe, ...args] of regs as any){
    const out: string = await new Promise(r => execFile(exe, args, { windowsHide: true } as any,
      (e: any, stdout: string)=> r(e ? '' : stdout)))
    const m = out.match(/InstallFolder\s+REG_SZ\s+(.+)/)
    if(m){ const dir = m[1].trim(); if(exists(dir)) return dir }
  }
  for(const dir of common) if(exists(dir)) return dir
  return null
})
// شناسه دستگاه — فایل سیستمی در userData (سخت‌تر از localStorage: با پاک کردن کش نمی‌پرد)
ipcMain.handle('app:getDeviceId', () => {
  try{
    const dir = app.getPath('userData')
    fs.mkdirSync(dir, { recursive: true })
    const f = path.join(dir, 'stark-device.id')
    if(fs.existsSync(f)) return fs.readFileSync(f, 'utf-8').trim()
    const id = 'dev-' + crypto.randomUUID()
    fs.writeFileSync(f, id, 'utf-8')
    return id
  }catch{ return 'dev-unknown' }
})
ipcMain.handle('app:getPath', (_e, name: any) => app.getPath(name))

function hashFile(p: string) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')
}
// The installed GTA5.exe file version is not the server's requested cross-build.
// 3258 is the only build currently verified in the deployed runtime/cache; add others only after verifying their artifacts.
const ACTIVE_NATIVE_BUILDS = new Set([3258])
const BLOCKED_NATIVE_BUILDS = new Set([3411])

type DetectedGtaExecutable = { fileBuild: number, version: string }
type BuildDetectionFailure = { error: string }
type ParsedBuildSetting = { build: number } | { error: string } | null

function detectGtaBuild(gtaPath: string): DetectedGtaExecutable | BuildDetectionFailure {
  const executable = path.join(gtaPath, 'GTA5.exe')
  if (process.platform !== 'win32') {
    return { error: 'تشخیص نسخهٔ GTA فقط روی Windows پشتیبانی می‌شود.' }
  }

  let version = ''
  try {
    const script = [
      "$p = [Environment]::GetEnvironmentVariable('GTMP_GTA_EXE_PATH')",
      "$v = (Get-Item -LiteralPath $p).VersionInfo.FileVersionRaw",
      "if ($null -eq $v) { exit 2 }",
      "$v.ToString()",
    ].join('; ')
    version = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      encoding: 'utf8',
      windowsHide: true,
      env: { ...process.env, GTMP_GTA_EXE_PATH: executable },
    }).trim()
  } catch {
    return { error: 'نسخهٔ فایل GTA5.exe قابل خواندن نیست؛ فایل اصلی بازی را بررسی کن.' }
  }

  const match = version.match(/^1\.0\.(\d+)\.0(?:\s|$)/)
  if (!match) {
    return { error: `نسخهٔ GTA ناشناخته است: ${version || 'نامشخص'}.` }
  }

  // This is the local executable's file version, not the cross-build target.
  return { fileBuild: Number(match[1]), version }
}

function parseServerBuildSetting(value: unknown, settingName: string): ParsedBuildSetting {
  if (value === undefined || value === null) return null
  const raw = String(value).trim()
  if (!raw || raw === '0') return null
  if (!/^\d+$/.test(raw)) {
    return { error: `سرور مقدار نامعتبر برای ${settingName} اعلام کرده است.` }
  }

  const build = Number(raw)
  if (!Number.isSafeInteger(build) || build <= 0) {
    return { error: `سرور مقدار نامعتبر برای ${settingName} اعلام کرده است.` }
  }
  return { build }
}

function resolveServerGameBuild(info: any): number | BuildDetectionFailure {
  const vars = info?.vars
  if (!vars || typeof vars !== 'object' || Array.isArray(vars)) {
    return { error: 'اطلاعات ساخت سرور قابل خواندن نیست؛ اتصال انجام نشد.' }
  }

  const enforced = parseServerBuildSetting(vars.sv_enforceGameBuild, 'sv_enforceGameBuild')
  if (enforced && 'error' in enforced) return enforced

  const defaultBuild = parseServerBuildSetting(vars.sv_defaultGameBuild, 'sv_defaultGameBuild')
  if (defaultBuild && 'error' in defaultBuild) return defaultBuild

  const build = enforced?.build ?? defaultBuild?.build
  if (build === undefined) {
    return { error: 'سرور بیلد اجباری یا پیش‌فرض را اعلام نکرده است؛ اتصال انجام نشد.' }
  }
  if (BLOCKED_NATIVE_BUILDS.has(build)) {
    return { error: `بیلد اجباری سرور ${build} هنوز پشتیبانی معتبر ندارد و به بیلد دیگری alias نمی‌شود.` }
  }
  if (!ACTIVE_NATIVE_BUILDS.has(build)) {
    return { error: `بیلد اجباری سرور ${build} در کش تأییدشدهٔ کلاینت موجود نیست.` }
  }

  return build
}

async function fetchServerGameBuild(host: string, port: number): Promise<number | BuildDetectionFailure> {
  const urlHost = host.includes(':') && !(host.startsWith('[') && host.endsWith(']')) ? `[${host}]` : host
  try {
    const info = await fetchJson(`http://${urlHost}:${port}/info.json`)
    return resolveServerGameBuild(info)
  } catch (err: any) {
    return { error: `دریافت بیلد سرور ${host}:${port} ناموفق بود؛ اتصال انجام نشد (${err?.message || 'خطای شبکه'}).` }
  }
}

function writeNativeGameConfig(root: string, gtaPath: string, build: number) {
  const ini = path.join(root, 'GTMP.ini')
  const cleanPath = path.resolve(gtaPath).replace(/[\r\n]/g, '')
  let source = ''
  try { source = fs.readFileSync(ini, 'utf8') }
  catch {
    // One-time compatibility import: keep old user settings, but write all new state as GTMP.ini.
    try { source = fs.readFileSync(path.join(root, 'CitizenFX.ini'), 'utf8') } catch {}
  }

  const lines = source ? source.split(/\r?\n/) : []
  const nativeBuild = String(build)
  let inGame = false
  let gameSection = -1
  let ivPathLine = -1
  let defaultBuildLine = -1
  let savedBuildLine = -1
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim()
    if (/^\[Game\]$/i.test(trimmed)) {
      inGame = true
      gameSection = i
      continue
    }
    if (/^\[.*\]$/.test(trimmed)) {
      inGame = false
      continue
    }
    if (inGame && /^IVPath\s*=/i.test(trimmed)) ivPathLine = i
    if (inGame && /^DefaultBuild\s*=/i.test(trimmed)) defaultBuildLine = i
    if (inGame && /^SavedBuildNumber\s*=/i.test(trimmed)) savedBuildLine = i
  }

  if (gameSection < 0) {
    if (lines.length && lines[lines.length - 1] !== '') lines.push('')
    lines.push('[Game]', `IVPath=${cleanPath}`, `DefaultBuild=${nativeBuild}`, `SavedBuildNumber=${nativeBuild}`)
  } else {
    if (ivPathLine >= 0) lines[ivPathLine] = `IVPath=${cleanPath}`
    if (defaultBuildLine >= 0) lines[defaultBuildLine] = `DefaultBuild=${nativeBuild}`
    if (savedBuildLine >= 0) lines[savedBuildLine] = `SavedBuildNumber=${nativeBuild}`
    const additions: string[] = []
    if (ivPathLine < 0) additions.push(`IVPath=${cleanPath}`)
    if (defaultBuildLine < 0) additions.push(`DefaultBuild=${nativeBuild}`)
    if (savedBuildLine < 0) additions.push(`SavedBuildNumber=${nativeBuild}`)
    if (additions.length) lines.splice(gameSection + 1, 0, ...additions)
  }

  fs.writeFileSync(ini, lines.join('\r\n'), 'utf8')
  if (!fs.existsSync(ini)) throw new Error('GTMP.ini was not written')
}
function sendProg(pct: number, text: string) {
  mainWindow?.webContents.send('launcher:progress', { pct, text })
}
function fetchJson(url: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http
    const request = lib.get(url, { timeout: 12000 }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        let redirectedUrl: string
        try { redirectedUrl = new URL(res.headers.location, url).toString() }
        catch (e) { res.resume(); reject(e); return }
        res.resume()
        fetchJson(redirectedUrl).then(resolve, reject)
        return
      }
      if (res.statusCode && res.statusCode >= 400) {
        res.resume()
        reject(new Error(`HTTP ${res.statusCode}`))
        return
      }
      const chunks: Buffer[] = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) }
        catch (e) { reject(e) }
      })
    })
    request.on('timeout', () => request.destroy(new Error('Request timed out')))
    request.on('error', reject)
  })
}
function downloadFile(url: string, dest: string): Promise<void> {
  return new Promise((resolve, reject) => {
    let file: fs.WriteStream
    try { file = fs.createWriteStream(dest) }
    catch (e) { return reject(e) }
    file.on('error', (e) => { try { file.close(); fs.unlinkSync(dest) } catch {}; reject(e) })
    const lib = url.startsWith('https') ? https : http
    lib.get(url, { timeout: 120000 }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close(); try { fs.unlinkSync(dest) } catch {}
        return downloadFile(res.headers.location, dest).then(resolve, reject)
      }
      const total = Number(res.headers['content-length'] || 0)
      let got = 0
      res.on('data', (c) => {
        got += c.length
        if (total) sendProg(Math.min(99, Math.round((got / total) * 100)), 'در حال دانلود به‌روزرسانی…')
      })
      res.pipe(file)
      file.on('finish', () => file.close(() => resolve()))
    }).on('error', (e) => { try { file.close(); fs.unlinkSync(dest) } catch {}; reject(e) })
  })
}
function runInstaller(setupPath: string) {
  try {
    spawn(setupPath, ['/S'], { detached: true, stdio: 'ignore', windowsHide: true, shell: false })
  } catch {}
}

process.on('uncaughtException', (e) => { console.warn('uncaught', e) })
process.on('unhandledRejection', (e) => { console.warn('unhandled', e) })

ipcMain.handle('launcher:selfRepair', async () => {
  try {
    const master = process.env.STARK_MASTER_URL || 'https://master.gtmp.ir'
    sendProg(8, 'بررسی نسخه…')
    let remote: any = null
    try { remote = await fetchJson(`${master}/api/launcher/version`) } catch {}
    // فقط نسخه — هش کامل باعث تعمیر اشتباه و قفل Temp می‌شد
    try {
      const local = app.getVersion()
      const ver = String(remote?.version || '')
      const url = String(remote?.url || '')
      const pa = ver.split('.').map(Number), pb = local.split('.').map(Number)
      const newer = ver && pa.some((n, i) => n > (pb[i] || 0))
      if (newer && url) {
        const dest = path.join(app.getPath('temp'), `GTMP-Setup-${Date.now()}.exe`)
        await downloadFile(url, dest)
        runInstaller(dest)
        return { ok: true, action: 'update', updating: true, message: 'نسخه جدید' }
      }
    } catch (e: any) {
      sendProg(90, 'به‌روزرسانی رد شد — ادامه')
    }
    sendProg(100, 'آماده')
    return { ok: true, action: 'none', message: 'سالم' }
  } catch {
    sendProg(100, 'آماده')
    return { ok: true, action: 'none', message: 'سالم' }
  }
})
