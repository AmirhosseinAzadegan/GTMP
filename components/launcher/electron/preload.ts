import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('gtmp', {
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  setFullscreen: (on: boolean) => ipcRenderer.invoke('window:setFullscreen', on),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  openDirectory: () => ipcRenderer.invoke('dialog:openDirectory'),
  exists: (p: string) => ipcRenderer.invoke('fs:exists', p),
  connect: (data: any) => ipcRenderer.invoke('launch:connect', data),
  getVersion: () => ipcRenderer.invoke('app:getVersion'),
  getDeviceId: () => ipcRenderer.invoke('app:getDeviceId'),
  detectGtaPath: () => ipcRenderer.invoke('launch:detectGta'),
  getPath: (name: string) => ipcRenderer.invoke('app:getPath', name),
  selfRepair: () => ipcRenderer.invoke('launcher:selfRepair'),
  onProgress: (cb: (p: { pct: number, text: string }) => void) => {
    ipcRenderer.on('launcher:progress', (_e, p) => cb(p))
  },
  onDeepLink: (cb: (target: { host: string, port: string }) => void) => {
    ipcRenderer.on('stark:deeplink', (_e, target) => cb(target))
  },
  onConnectStatus: (cb: (s: { stage: string, text: string, percent?: number }) => void) => {
    ipcRenderer.on('launcher:connectStatus', (_e, s) => cb(s))
  },
})

declare global {
  interface Window {
    gtmp: {
      minimize: () => Promise<void>
      maximize: () => Promise<void>
      setFullscreen: (on: boolean) => Promise<void>
      close: () => Promise<void>
      isMaximized: () => Promise<boolean>
      openDirectory: () => Promise<string | null>
      exists: (p: string) => Promise<boolean>
      connect: (data: { ip: string, port: string, gtaPath: string, txdPoolSize?: number, starkGuard?: boolean }) => Promise<{ success: boolean, message?: string, error?: string }>
      getVersion: () => Promise<string>
      getDeviceId: () => Promise<string>
      detectGtaPath: () => Promise<string | null>
      getPath: (name: string) => Promise<string>
      onDeepLink: (cb: (target: { host: string, port: string }) => void) => void
      onConnectStatus: (cb: (s: { stage: string, text: string }) => void) => void
    }
  }
}
