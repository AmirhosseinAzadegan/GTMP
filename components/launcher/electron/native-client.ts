import fs from 'fs'
import path from 'path'

export type NativeClientArtifact = {
  executable: string
  root: string
  label: string
  version?: string
}

const NATIVE_EXECUTABLE = 'GTMP.exe'

function regularFile(file: string): boolean {
  try {
    const st = fs.statSync(file)
    // A real native client is never a tiny placeholder or a directory.
    return st.isFile() && st.size >= 64 * 1024
  } catch { return false }
}

function inside(root: string, file: string): boolean {
  const r = path.resolve(root) + path.sep
  return path.resolve(file).startsWith(r)
}

function manifest(root: string): { executable: string, version?: string } | null {
  const file = path.join(root, 'gtmp-native-client.json')
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (!value || typeof value.executable !== 'string' || value.protocol !== 'native-fork') return null
    if (path.basename(value.executable).toLowerCase() !== NATIVE_EXECUTABLE.toLowerCase()) return null
    const executable = path.resolve(root, value.executable)
    if (!inside(root, executable) || !regularFile(executable)) return null
    return { executable, version: typeof value.version === 'string' ? value.version : undefined }
  } catch { return null }
}

function checkRoot(root: string, label: string): NativeClientArtifact | null {
  if (!root) return null
  const resolved = path.resolve(root)
  const described = manifest(resolved)
  if (described) return { executable: described.executable, root: resolved, label, version: described.version }
  const executable = path.join(resolved, NATIVE_EXECUTABLE)
  return regularFile(executable) ? { executable, root: resolved, label } : null
}

export function findNativeClient(options: {
  resourcesPath?: string
  moduleDir: string
  gtaPath?: string
  environment?: NodeJS.ProcessEnv
}): NativeClientArtifact | null {
  const env = options.environment || process.env
  const explicit = env.STARK_NATIVE_CLIENT_EXE
  if (explicit && path.basename(explicit).toLowerCase() === NATIVE_EXECUTABLE.toLowerCase() && regularFile(explicit)) {
    return { executable: path.resolve(explicit), root: path.dirname(path.resolve(explicit)), label: 'STARK_NATIVE_CLIENT_EXE' }
  }

  const roots: Array<[string, string]> = []
  if (options.resourcesPath) roots.push([path.join(options.resourcesPath, 'native-client'), 'packaged native client'])
  roots.push([path.join(options.moduleDir, '../resources/native-client'), 'development native client'])
  // Only GTMP.exe is accepted in the GTA directory, avoiding unrelated installs.
  if (options.gtaPath) roots.push([options.gtaPath, 'GTA directory'])

  const seen = new Set<string>()
  for (const [root, label] of roots) {
    const key = path.resolve(root).toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const artifact = checkRoot(root, label)
    if (artifact) return artifact
  }
  return null
}
