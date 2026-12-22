'use strict'

const fs = require('fs')
const path = require('path')

const launcherRoot = path.resolve(__dirname, '..')
const projectRoot = path.resolve(launcherRoot, '..', '..')
const [nativeRootArg, uiBuildRootArg, nativeBuildRootArg, cefRootArg] = process.argv.slice(2)
const nativeRoot = path.resolve(nativeRootArg || process.env.GTMP_NATIVE_STAGE || path.join(launcherRoot, 'resources', 'native-client'))
const uiBuildRoot = path.resolve(uiBuildRootArg || path.join(launcherRoot, 'dist'))
const destination = path.join(nativeRoot, 'GTMP.app', 'launcher-ui')
const staging = `${destination}.staging-${process.pid}`
const backup = `${destination}.backup-${process.pid}`

function fail(message) {
  console.error(`Native UI staging failed: ${message}`)
  process.exitCode = 1
}

function isInside(parent, child) {
  const relative = path.relative(parent, child)
  return relative !== '' && !relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative)
}

function isRegularFile(file) {
  try { return fs.statSync(file).isFile() } catch { return false }
}

function readManifest(root) {
  try {
    const value = JSON.parse(fs.readFileSync(path.join(root, 'gtmp-native-client.json'), 'utf8').replace(/^\uFEFF/, ''))
    return value && value.schemaVersion === 1
      && value.product === 'GTMP'
      && value.protocol === 'gtmp-native-client'
      && value.executable === 'GTMP.exe'
      && value.linkProtocol === 'gt'
      && value.configFile === 'GTMP.ini'
      && value.dataDirectory === 'GTMP.app'
  } catch {
    return false
  }
}

function uniqueDirectories(values) {
  const seen = new Set()
  return values.filter(value => {
    if (!value) return false
    const resolved = path.resolve(value)
    const key = process.platform === 'win32' ? resolved.toLowerCase() : resolved
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function findNativeUiPlugin(nativeBuildRoot) {
  const candidates = uniqueDirectories([
    nativeBuildRoot,
    process.env.GTMP_NATIVE_RELEASE,
    path.join(projectRoot, 'code', 'bin', 'five', 'release'),
    path.join(projectRoot, '.build-cache', 'bin', 'five', 'release'),
    path.join(projectRoot, '.build-cache', 'build', 'five', 'release'),
  ])
  for (const root of candidates) {
    const candidate = path.join(root, 'GTMPLauncherUI.dll')
    if (isRegularFile(candidate) && fs.statSync(candidate).size >= 64 * 1024) return candidate
  }
  return null
}

function inspectCefLayout(root) {
  const candidates = [
    { release: path.join(root, 'Release'), resources: path.join(root, 'Resources') },
    { release: path.join(root, 'bin'), resources: path.join(root, 'bin') },
    { release: root, resources: root },
  ]
  const requiredDlls = ['libcef.dll', 'chrome_elf.dll', 'libEGL.dll', 'libGLESv2.dll']

  for (const layout of candidates) {
    if (!requiredDlls.every(name => isRegularFile(path.join(layout.release, name)))) continue

    const resourceDirectories = uniqueDirectories([
      layout.resources,
      path.join(layout.resources, 'cef'),
      path.join(root, 'Resources'),
      path.join(root, 'bin', 'cef'),
      path.join(root, 'cef'),
    ])
    const icuCandidates = uniqueDirectories([
      layout.resources,
      layout.release,
      path.join(root, 'Resources'),
    ]).map(directory => path.join(directory, 'icudtl.dat'))
    const icuFile = icuCandidates.find(isRegularFile)
    const pakFiles = new Map()
    for (const directory of resourceDirectories) {
      let entries
      try { entries = fs.readdirSync(directory, { withFileTypes: true }) } catch { continue }
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.pak')) continue
        const file = path.join(directory, entry.name)
        if (!pakFiles.has(entry.name.toLowerCase())) pakFiles.set(entry.name.toLowerCase(), file)
      }
    }
    const localeFile = uniqueDirectories([
      path.join(layout.resources, 'locales'),
      path.join(root, 'Resources', 'locales'),
      path.join(root, 'bin', 'cef'),
      path.join(root, 'cef'),
      layout.resources,
    ]).map(directory => path.join(directory, 'en-US.pak')).find(isRegularFile)
    if (localeFile && !pakFiles.has('en-us.pak')) pakFiles.set('en-us.pak', localeFile)

    if (icuFile && pakFiles.has('en-us.pak')) {
      return { releaseDirectory: layout.release, icuFile, pakFiles }
    }
  }
  return null
}

function findCefRuntime(cefRoot, nativeBuildRoot) {
  const roots = uniqueDirectories([
    cefRoot,
    process.env.GTMP_CEF_ROOT,
    nativeBuildRoot,
    nativeBuildRoot && path.join(nativeBuildRoot, 'bin'),
    path.join(projectRoot, 'vendor', 'cef'),
    path.join(projectRoot, 'caches', 'fivereborn', 'bin'),
    path.join(projectRoot, 'caches', 'fivereborn'),
    path.join(nativeRoot, 'bin'),
  ])
  for (const root of roots) {
    const layout = inspectCefLayout(root)
    if (layout) return { root, ...layout }
  }
  return null
}

function stageCefRuntime(cefRoot, nativeBuildRoot) {
  const binDirectory = path.join(nativeRoot, 'bin')
  const cefDirectory = path.join(binDirectory, 'cef')
  const existing = inspectCefLayout(binDirectory)
  const runtime = findCefRuntime(cefRoot, nativeBuildRoot)

  if (!runtime && !existing) {
    throw new Error('CEF runtime is missing. Build the native client and keep vendor/cef available, or set GTMP_CEF_ROOT to the CEF SDK/runtime directory.')
  }
  if (!runtime) return

  fs.mkdirSync(binDirectory, { recursive: true })
  fs.mkdirSync(cefDirectory, { recursive: true })

  const releaseEntries = fs.readdirSync(runtime.releaseDirectory, { withFileTypes: true })
  for (const entry of releaseEntries) {
    if (!entry.isFile()) continue
    const extension = path.extname(entry.name).toLowerCase()
    if (extension !== '.dll' && extension !== '.bin') continue
    const source = path.join(runtime.releaseDirectory, entry.name)
    const target = path.join(binDirectory, entry.name)
    if (path.resolve(source) !== path.resolve(target)) fs.copyFileSync(source, target)
  }

  const icuTarget = path.join(binDirectory, 'icudtl.dat')
  if (path.resolve(runtime.icuFile) !== path.resolve(icuTarget)) fs.copyFileSync(runtime.icuFile, icuTarget)
  for (const source of runtime.pakFiles.values()) {
    const target = path.join(cefDirectory, path.basename(source))
    if (path.resolve(source) !== path.resolve(target)) fs.copyFileSync(source, target)
  }

  for (const name of ['libcef.dll', 'chrome_elf.dll', 'libEGL.dll', 'libGLESv2.dll']) {
    if (!isRegularFile(path.join(binDirectory, name))) throw new Error(`CEF runtime staging did not produce bin/${name}`)
  }
  if (!isRegularFile(path.join(binDirectory, 'icudtl.dat')) || !isRegularFile(path.join(cefDirectory, 'en-US.pak'))) {
    throw new Error('CEF runtime staging is incomplete: icudtl.dat or en-US.pak is missing')
  }
}

try {
  if (!fs.existsSync(nativeRoot) || !fs.statSync(nativeRoot).isDirectory()) {
    throw new Error(`native-client directory does not exist: ${nativeRoot}`)
  }
  if (!readManifest(nativeRoot)) {
    throw new Error('the native-client manifest is missing or does not describe the GTMP runtime')
  }
  for (const required of ['GTMP.exe', 'GTMP_SubProcess_chrome.bin']) {
    const file = path.join(nativeRoot, required)
    if (!isRegularFile(file)) throw new Error(`required native UI runtime file is missing: ${required}`)
  }

  const pluginTarget = path.join(nativeRoot, 'GTMPLauncherUI.dll')
  const pluginSource = findNativeUiPlugin(nativeBuildRootArg)
  if (pluginSource && path.resolve(pluginSource) !== path.resolve(pluginTarget)) {
    fs.copyFileSync(pluginSource, pluginTarget)
  }
  if (!isRegularFile(pluginTarget) || fs.statSync(pluginTarget).size < 64 * 1024) {
    throw new Error('GTMPLauncherUI.dll is missing or too small; build the GTMPLauncherUI Premake target first')
  }

  const indexFile = path.join(uiBuildRoot, 'index.html')
  if (!isRegularFile(indexFile) || fs.statSync(indexFile).size < 16) {
    throw new Error(`Vite UI output is missing: ${indexFile}; run npm run build:ui first`)
  }
  if (!isInside(nativeRoot, destination) || !isInside(nativeRoot, staging) || !isInside(nativeRoot, backup)) {
    throw new Error('refusing to stage UI outside the native-client directory')
  }
  if (fs.existsSync(staging) || fs.existsSync(backup)) {
    throw new Error('a staging or backup path from an earlier interrupted run exists; inspect it before retrying')
  }

  stageCefRuntime(cefRootArg, nativeBuildRootArg || process.env.GTMP_NATIVE_RELEASE)
  fs.mkdirSync(path.dirname(destination), { recursive: true })
  fs.cpSync(uiBuildRoot, staging, { recursive: true, errorOnExist: true, force: false })
  if (!isRegularFile(path.join(staging, 'index.html'))) {
    throw new Error('the staged UI is incomplete: index.html was not copied')
  }

  const hadPreviousUi = fs.existsSync(destination)
  if (hadPreviousUi) fs.renameSync(destination, backup)
  try {
    fs.renameSync(staging, destination)
  } catch (error) {
    if (hadPreviousUi && fs.existsSync(backup) && !fs.existsSync(destination)) {
      fs.renameSync(backup, destination)
    }
    throw error
  }
  if (hadPreviousUi && fs.existsSync(backup)) {
    try { fs.rmSync(backup, { recursive: true, force: true }) }
    catch { console.warn(`Previous UI backup was retained at ${backup}`) }
  }

  console.log(`Native UI staged: ${path.join(destination, 'index.html')}`)
  console.log(`Native host: ${pluginTarget}`)
  console.log(`CEF runtime: ${path.join(nativeRoot, 'bin')}`)
} catch (error) {
  if (fs.existsSync(staging)) {
    try { fs.rmSync(staging, { recursive: true, force: true }) } catch {}
  }
  fail(error.message)
}
