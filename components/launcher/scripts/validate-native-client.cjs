const fs = require('fs')
const path = require('path')

const MIN_EXECUTABLE_SIZE = 64 * 1024
const MIN_RUNTIME_DLL_SIZE = 64 * 1024
const SUBPROCESS_MANIFEST = path.join(__dirname, 'native-subprocesses.txt')
const SUBPROCESS_FILENAME = /^GTMP_SubProcess_[A-Za-z0-9_]+\.bin$/i
const TLS_DUMMY_DLL = 'CitiLaunch_TLSDummy.dll'
const REQUIRED_RUNTIME_DIRECTORIES = ['bin', 'citizen', 'gen']
const RUNTIME_STATE_DIRECTORY = 'GTMP.app'
const NATIVE_CLIENT_MANIFEST = Object.freeze({
  schemaVersion: 1,
  product: 'GTMP',
  protocol: 'gtmp-native-client',
  executable: 'GTMP.exe',
  linkProtocol: 'gt',
  configFile: 'GTMP.ini',
  dataDirectory: 'GTMP.app',
})
const BUILD_ARTIFACT_FILENAME = /\.(?:lib|exp|pdb|ilk|obj|formaldev)$/i
const BUILD_ARTIFACT_NAMES = new Set([
  'pe_debug.exe',
  'retarget_pe.exe',
  'msobj140.dll',
  'mspdbcore.dll',
])

function requireFile(root, relativePath, minimumSize) {
  const fullPath = path.join(root, relativePath)
  let stat
  try { stat = fs.statSync(fullPath) } catch {
    throw new Error(`required file is missing: ${relativePath}`)
  }
  if (!stat.isFile() || stat.size < minimumSize) {
    throw new Error(`required file is invalid or too small: ${relativePath} (${stat.size || 0} bytes)`)
  }
  return { path: fullPath, size: stat.size }
}

function requireDirectory(root, relativePath) {
  const fullPath = path.join(root, relativePath)
  let stat
  try { stat = fs.statSync(fullPath) } catch {
    throw new Error(`required runtime directory is missing: ${relativePath}`)
  }
  if (!stat.isDirectory()) {
    throw new Error(`required runtime path is not a directory: ${relativePath}`)
  }
  return fullPath
}

function requirePortableExecutable(root, relativePath, minimumSize) {
  const file = requireFile(root, relativePath, minimumSize)
  const handle = fs.openSync(file.path, 'r')
  try {
    if (file.size < 64) {
      throw new Error(`required file is not a valid PE image: ${relativePath}`)
    }

    const dosHeader = Buffer.alloc(64)
    if (fs.readSync(handle, dosHeader, 0, dosHeader.length, 0) !== dosHeader.length
      || dosHeader.toString('ascii', 0, 2) !== 'MZ') {
      throw new Error(`required file is not a valid PE image: ${relativePath}`)
    }

    const peOffset = dosHeader.readUInt32LE(0x3c)
    if (peOffset < dosHeader.length || peOffset + 4 > file.size) {
      throw new Error(`required file is not a valid PE image: ${relativePath}`)
    }

    const signature = Buffer.alloc(4)
    if (fs.readSync(handle, signature, 0, signature.length, peOffset) !== signature.length
      || signature.toString('hex') !== '50450000') {
      throw new Error(`required file is not a valid PE image: ${relativePath}`)
    }
  } finally {
    fs.closeSync(handle)
  }

  return file
}

function requireJson(root, relativePath) {
  const file = requireFile(root, relativePath, 2)
  let contents
  try { contents = fs.readFileSync(file.path, 'utf8').replace(/^\uFEFF/, '') }
  catch { throw new Error(`required JSON file is unreadable: ${relativePath}`) }
  let value
  try { value = JSON.parse(contents) }
  catch { throw new Error(`required JSON file is not valid JSON: ${relativePath}`) }
  return { ...file, value }
}

function componentDllNames(componentsJson) {
  if (!Array.isArray(componentsJson.value) || componentsJson.value.length === 0) {
    throw new Error('components.json must be a non-empty array of component names')
  }

  const names = []
  const seen = new Set()
  for (const component of componentsJson.value) {
    if (typeof component !== 'string' || !component.trim() || component !== component.trim()) {
      throw new Error('components.json contains an invalid component name')
    }

    // CFX maps component identifiers such as "rage:allocator:five" to
    // root-level DLL names such as "rage-allocator-five.dll" on Windows.
    const baseName = component.replace(/:/g, '-')
    if (/[\\/\0]/.test(baseName) || baseName === '.' || baseName === '..') {
      throw new Error(`components.json contains an unsafe component name: ${component}`)
    }
    const filename = `${baseName}.dll`
    const lowerFilename = filename.toLowerCase()
    if (seen.has(lowerFilename)) {
      throw new Error(`components.json contains a duplicate component DLL: ${filename}`)
    }
    seen.add(lowerFilename)
    names.push(filename)
  }

  return names
}

function validateComponentDlls(root, componentsJson) {
  const names = componentDllNames(componentsJson)
  const missingOrInvalid = []
  const fallbacks = []
  for (const name of names) {
    // CFX's public build uses sticky.dll as the documented surrogate for the
    // private adhesive component. The Windows loader falls back to sticky.dll
    // when adhesive.dll is unavailable, so validate that effective module
    // without deleting or rewriting the adhesive manifest entry.
    const candidates = name.toLowerCase() === 'adhesive.dll'
      ? [name, 'sticky.dll']
      : [name]
    let resolvedName = null
    for (const candidate of candidates) {
      try {
        requirePortableExecutable(root, candidate, 1)
        resolvedName = candidate
        break
      } catch {}
    }
    if (!resolvedName) missingOrInvalid.push(name)
    else if (resolvedName !== name) fallbacks.push(`${name} => ${resolvedName}`)
  }
  if (missingOrInvalid.length) {
    throw new Error(`components.json references missing or invalid component DLLs: ${missingOrInvalid.join(', ')}`)
  }
  return { names, fallbacks }
}

function readExpectedSubprocesses() {
  let contents
  try { contents = fs.readFileSync(SUBPROCESS_MANIFEST, 'utf8') }
  catch { throw new Error('the checked-in native subprocess manifest is missing or unreadable') }

  const names = contents.split(/\r?\n/).map(name => name.trim()).filter(Boolean)
  const lowerNames = names.map(name => name.toLowerCase())
  if (names.length !== 20 || new Set(lowerNames).size !== 20) {
    throw new Error('the native subprocess manifest must contain exactly 20 unique filenames')
  }
  if (names.some(name => !SUBPROCESS_FILENAME.test(name) || /3411/i.test(name))) {
    throw new Error('the native subprocess manifest contains an invalid or blocked filename')
  }

  return names
}

function rejectBuildArtifacts(root) {
  const pending = [root]
  while (pending.length) {
    const directory = pending.pop()
    for (const name of fs.readdirSync(directory)) {
      const fullPath = path.join(directory, name)
      const stat = fs.lstatSync(fullPath)
      const lowerName = name.toLowerCase()
      if (stat.isDirectory()) {
        const relativePath = path.relative(root, fullPath).toLowerCase()
        if (relativePath === RUNTIME_STATE_DIRECTORY.toLowerCase()) continue
        if (relativePath === 'dbg') {
          throw new Error('debug-symbol directory must not be packaged: dbg')
        }
        pending.push(fullPath)
        continue
      }
      if (BUILD_ARTIFACT_FILENAME.test(name) || BUILD_ARTIFACT_NAMES.has(lowerName)) {
        throw new Error(`build-only artifact must not be packaged: ${path.relative(root, fullPath)}`)
      }
    }
  }
}

function rejectElectronRuntime(root) {
  const pending = [root]
  while (pending.length) {
    const directory = pending.pop()
    for (const name of fs.readdirSync(directory)) {
      const fullPath = path.join(directory, name)
      const stat = fs.lstatSync(fullPath)
      if (stat.isDirectory()) {
        pending.push(fullPath)
        continue
      }
      if (name.toLowerCase() === 'electron.exe' || name.toLowerCase() === 'electron.asar') {
        throw new Error(`Electron runtime must not be packaged in the native shell: ${path.relative(root, fullPath)}`)
      }
    }
  }
}

function validateNativeLauncherShell(root) {
  const resolvedRoot = path.resolve(root)
  if (!fs.existsSync(resolvedRoot) || !fs.statSync(resolvedRoot).isDirectory()) {
    throw new Error(`native launcher shell directory is missing: ${resolvedRoot}`)
  }

  // --launcher-ui is dispatched in Main.cpp before the normal Native Client
  // runtime, ROS bootstrap, or game components are initialized. Validate only
  // the exact files that the standalone CEF shell loads; a shell smoke stage is
  // not a complete or releasable Native Client package.
  const executable = requirePortableExecutable(resolvedRoot, 'GTMP.exe', MIN_EXECUTABLE_SIZE)
  const nativeUiHost = requirePortableExecutable(resolvedRoot, 'GTMPLauncherUI.dll', MIN_RUNTIME_DLL_SIZE)
  const chromeSubprocess = requirePortableExecutable(resolvedRoot, 'GTMP_SubProcess_chrome.bin', 1)
  requireDirectory(resolvedRoot, 'bin')
  requirePortableExecutable(resolvedRoot, 'bin/libcef.dll', MIN_RUNTIME_DLL_SIZE)
  requirePortableExecutable(resolvedRoot, 'bin/chrome_elf.dll', 1)
  requirePortableExecutable(resolvedRoot, 'bin/libEGL.dll', 1)
  requirePortableExecutable(resolvedRoot, 'bin/libGLESv2.dll', 1)
  requireFile(resolvedRoot, 'bin/icudtl.dat', 1)
  requireFile(resolvedRoot, 'bin/cef/en-US.pak', 1)
  requireDirectory(resolvedRoot, 'GTMP.app/launcher-ui')
  const uiIndex = requireFile(resolvedRoot, 'GTMP.app/launcher-ui/index.html', 16)

  const manifest = requireJson(resolvedRoot, 'gtmp-native-client.json').value
  for (const [key, expectedValue] of Object.entries(NATIVE_CLIENT_MANIFEST)) {
    if (manifest?.[key] !== expectedValue) {
      throw new Error(`native client manifest has the wrong ${key}; expected ${expectedValue}`)
    }
  }

  const allowedDirectories = new Set([
    ...REQUIRED_RUNTIME_DIRECTORIES,
    RUNTIME_STATE_DIRECTORY,
  ].map(name => name.toLowerCase()))
  for (const name of fs.readdirSync(resolvedRoot)) {
    const fullPath = path.join(resolvedRoot, name)
    const stat = fs.lstatSync(fullPath)
    const lowerName = name.toLowerCase()
    if (stat.isSymbolicLink()) {
      throw new Error(`native shell must not contain symbolic links: ${name}`)
    }
    if (stat.isDirectory()) {
      if (!allowedDirectories.has(lowerName)) {
        throw new Error(`native shell folder contains an unexpected directory: ${name}`)
      }
      continue
    }
    if (/\.(?:dll|exe)$/i.test(name)) requirePortableExecutable(resolvedRoot, name, 1)
    if (lowerName.endsWith('.bin') && (!SUBPROCESS_FILENAME.test(name) || /3411/i.test(name))) {
      throw new Error(`native shell folder contains an unexpected or blocked binary: ${name}`)
    }
  }

  rejectBuildArtifacts(resolvedRoot)
  rejectElectronRuntime(resolvedRoot)

  return {
    executable: path.basename(executable.path),
    executableSize: executable.size,
    nativeUiHost: path.basename(nativeUiHost.path),
    nativeUiHostSize: nativeUiHost.size,
    chromeSubprocess: path.basename(chromeSubprocess.path),
    chromeSubprocessSize: chromeSubprocess.size,
    uiIndex: path.relative(resolvedRoot, uiIndex.path),
    fullNativeClientValidated: false,
  }
}

function validateNativeClient(root, options = {}) {
  const resolvedRoot = path.resolve(root)
  if (!fs.existsSync(resolvedRoot) || !fs.statSync(resolvedRoot).isDirectory()) {
    throw new Error(`native-client directory is missing: ${resolvedRoot}`)
  }

  const expectedSubprocesses = readExpectedSubprocesses()
  const executable = requirePortableExecutable(resolvedRoot, 'GTMP.exe', MIN_EXECUTABLE_SIZE)
  const rosDll = requirePortableExecutable(resolvedRoot, 'ros-patches-five.dll', MIN_EXECUTABLE_SIZE)
  const tlsDummyDll = requirePortableExecutable(resolvedRoot, TLS_DUMMY_DLL, 1)
  const coreRuntimeDll = requirePortableExecutable(resolvedRoot, 'CoreRT.dll', MIN_RUNTIME_DLL_SIZE)
  const citizenGameDll = requirePortableExecutable(resolvedRoot, 'CitizenGame.dll', MIN_RUNTIME_DLL_SIZE)
  const componentsJson = requireJson(resolvedRoot, 'components.json')
  const componentDllValidation = validateComponentDlls(resolvedRoot, componentsJson)
  const componentDlls = componentDllValidation.names
  for (const directory of REQUIRED_RUNTIME_DIRECTORIES) requireDirectory(resolvedRoot, directory)

  const entries = fs.readdirSync(resolvedRoot)
  const subprocesses = entries.filter(name => /^GTMP_SubProcess_.*\.bin$/i.test(name))
  const expectedByLower = new Map(expectedSubprocesses.map(name => [name.toLowerCase(), name]))
  const actualByLower = new Map()
  const duplicateSubprocesses = []

  for (const name of subprocesses) {
    const lowerName = name.toLowerCase()
    if (actualByLower.has(lowerName)) duplicateSubprocesses.push(name)
    else actualByLower.set(lowerName, name)
  }

  const missingSubprocesses = expectedSubprocesses.filter(name => !actualByLower.has(name.toLowerCase()))
  const unexpectedSubprocesses = subprocesses.filter(name => !expectedByLower.has(name.toLowerCase()))
  if (missingSubprocesses.length || unexpectedSubprocesses.length || duplicateSubprocesses.length) {
    const details = []
    if (missingSubprocesses.length) details.push(`missing: ${missingSubprocesses.join(', ')}`)
    if (unexpectedSubprocesses.length) details.push(`unexpected: ${unexpectedSubprocesses.join(', ')}`)
    if (duplicateSubprocesses.length) details.push(`duplicates: ${duplicateSubprocesses.join(', ')}`)
    throw new Error(`native subprocess set does not match the required 20-file set (${details.join('; ')})`)
  }

  for (const name of expectedSubprocesses) {
    requirePortableExecutable(resolvedRoot, name, 1)
  }

  const nativeUiFiles = []
  if (options.requireUi === true) {
    nativeUiFiles.push(requirePortableExecutable(resolvedRoot, 'GTMPLauncherUI.dll', MIN_RUNTIME_DLL_SIZE))
    requirePortableExecutable(resolvedRoot, 'bin/libcef.dll', MIN_RUNTIME_DLL_SIZE)
    requirePortableExecutable(resolvedRoot, 'bin/chrome_elf.dll', 1)
    requirePortableExecutable(resolvedRoot, 'bin/libEGL.dll', 1)
    requirePortableExecutable(resolvedRoot, 'bin/libGLESv2.dll', 1)
    requireFile(resolvedRoot, 'bin/icudtl.dat', 1)
    requireFile(resolvedRoot, 'bin/cef/en-US.pak', 1)
    requireDirectory(resolvedRoot, 'GTMP.app/launcher-ui')
    requireFile(resolvedRoot, 'GTMP.app/launcher-ui/index.html', 16)
  }

  const manifestPath = path.join(resolvedRoot, 'gtmp-native-client.json')
  let manifest
  try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) }
  catch {
    throw new Error('native client manifest is missing or not valid JSON; rebuild and stage the GTMP Native Client')
  }
  for (const [key, expectedValue] of Object.entries(NATIVE_CLIENT_MANIFEST)) {
    if (manifest?.[key] !== expectedValue) {
      throw new Error(`native client manifest has the wrong ${key}; expected ${expectedValue}`)
    }
  }

  const allowedDirectories = new Set([
    ...REQUIRED_RUNTIME_DIRECTORIES,
    RUNTIME_STATE_DIRECTORY,
  ].map(name => name.toLowerCase()))

  for (const name of entries) {
    const fullPath = path.join(resolvedRoot, name)
    const stat = fs.statSync(fullPath)
    const lowerName = name.toLowerCase()
    if (stat.isDirectory()) {
      if (!allowedDirectories.has(lowerName)) {
        throw new Error(`native client folder contains an unexpected directory: ${name}`)
      }
      continue
    }

    if (lowerName.endsWith('.bin') && !expectedByLower.has(lowerName)) {
      throw new Error(`native client folder contains an unexpected binary: ${name}`)
    }
    if (/\.(?:dll|exe)$/i.test(name) && !expectedByLower.has(lowerName)) {
      requirePortableExecutable(resolvedRoot, name, 1)
    }
  }

  rejectBuildArtifacts(resolvedRoot)

  return {
    executable: path.basename(executable.path),
    executableSize: executable.size,
    coreRuntimeDllSize: coreRuntimeDll.size,
    citizenGameDllSize: citizenGameDll.size,
    componentsJsonSize: componentsJson.size,
    componentDllCount: componentDlls.length,
    componentDllNames: componentDlls,
    componentDllFallbacks: componentDllValidation.fallbacks,
    rosDllSize: rosDll.size,
    tlsDummyDllSize: tlsDummyDll.size,
    runtimeDirectories: REQUIRED_RUNTIME_DIRECTORIES,
    subprocessCount: expectedSubprocesses.length,
    subprocessNames: expectedSubprocesses,
    nativeUiHost: nativeUiFiles.length ? path.basename(nativeUiFiles[0].path) : null,
  }
}

module.exports = validateNativeClient
module.exports.validateNativeLauncherShell = validateNativeLauncherShell

if (require.main === module) {
  try {
    const args = process.argv.slice(2)
    const flags = new Set(['--require-ui', '--shell-only'])
    const root = args.find(argument => !flags.has(argument))
      || path.join(__dirname, '..', 'resources', 'native-client')
    const requireUi = args.includes('--require-ui')
    const shellOnly = args.includes('--shell-only')
    if (shellOnly && requireUi) {
      throw new Error('--shell-only and --require-ui are separate validation modes; use --shell-only by itself')
    }

    if (shellOnly) {
      const result = validateNativeLauncherShell(root)
      console.log(`Native launcher shell OK: ${result.executable}; host=${result.nativeUiHost}; subprocess=${result.chromeSubprocess}; CEF and local UI OK; full Native Client/ROS/game runtime NOT validated`)
    } else {
      const result = validateNativeClient(root, { requireUi })
      const fallbackSummary = result.componentDllFallbacks.length
        ? `; component DLL fallbacks=${result.componentDllFallbacks.join(', ')}`
        : ''
      const nativeUiSummary = result.nativeUiHost
        ? `; native UI host OK (${result.nativeUiHost}, CEF runtime and static UI)`
        : ''
      console.log(`Native client OK: ${result.executable}; CFX runtime OK (CoreRT.dll, CitizenGame.dll, components=${result.componentDllCount}${fallbackSummary}, bin/citizen/gen); ROS DLL OK; TLS DLL OK; subprocesses=${result.subprocessCount}${nativeUiSummary}`)
    }
  } catch (error) {
    console.error(`Native client validation failed: ${error.message}`)
    process.exitCode = 1
  }
}
