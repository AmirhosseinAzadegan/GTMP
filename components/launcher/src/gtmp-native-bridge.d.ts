export {}

type GTMPConnectRequest = {
  ip: string
  port: string
  gtaPath: string
  txdPoolSize?: number
  starkGuard?: boolean
}

type GTMPConnectResult = {
  success: boolean
  message?: string
  error?: string
}

type GTMPConnectStatus = {
  stage: 'launching' | 'connecting' | 'ok' | 'error'
  text: string
  percent?: number
}

type GTMPNativeBridge = {
  startDrag?: () => Promise<void>
  minimize?: () => Promise<void>
  maximize?: () => Promise<void>
  setFullscreen?: (on: boolean) => Promise<void>
  close?: () => Promise<void>
  isMaximized?: () => Promise<boolean>
  openDirectory?: () => Promise<string | null>
  exists?: (path: string) => Promise<boolean>
  connect?: (request: GTMPConnectRequest) => Promise<GTMPConnectResult>
  getVersion?: () => Promise<string>
  getDeviceId?: () => Promise<string>
  detectGtaPath?: () => Promise<string | null>
  getPath?: (name: string) => Promise<string>
  selfRepair?: () => Promise<{ updating?: boolean; message?: string } | null>
  onProgress?: (callback: (progress: { pct: number; text: string }) => void) => void | (() => void)
  onDeepLink?: (callback: (target: { host: string; port: string }) => void) => void | (() => void)
  onConnectStatus?: (callback: (status: GTMPConnectStatus) => void) => void | (() => void)
}

declare global {
  interface Window {
    /**
     * Host contract shared by the temporary Electron shell and the future
     * CitizenFX-native GTMP launcher. Keep renderer features independent of
     * Electron APIs; the native host will implement this bridge.
     */
    gtmp?: GTMPNativeBridge
  }
}
