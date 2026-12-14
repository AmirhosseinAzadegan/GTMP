import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Server = {
  id: string
  name: string
  ip: string
  port: string
  players: number
  maxPlayers: number
  ping: number
  gamemode: string
  language: string
  favorite?: boolean
  featured?: boolean
  banner?: string
  logo?: string
  boost: number
  shortLink: string
  rgbName?: boolean
  goldBg?: boolean
  crown?: boolean
  animeGirl?: boolean
  blinkingConnect?: boolean
  blinkingLogo?: boolean
  heart?: boolean
  goldenPlayers?: boolean
  owner?: string
  developer?: string
  description?: string
  scripts?: string[]
  votesUp?: number
  votesDown?: number
  resources?: string[]
  resourceCount?: number
  online?: boolean
  status?: 'online' | 'offline'
  lastSeenAt?: number
}

type Settings = {
  nickname: string
  gtaPath: string
  masterUrl: string
  discordRpc: boolean
  autoUpdate: boolean
  txdPoolSize: number
  starkGuard: boolean
  boostFps: boolean
}

type Store = {
  servers: Server[]
  favorites: string[]
  nickname: string
  gtaPath: string
  masterUrl: string
  lastConnectedId: string | null
  settings: Settings
  setServers: (s: Server[]) => void
  toggleFavorite: (id: string) => void
  setSettings: (p: Partial<Settings>) => void
  setLastConnected: (id: string) => void
  pendingConnect: { ip: string, port: string } | null
  setPendingConnect: (t: { ip: string, port: string } | null) => void
  connecting: boolean
  setConnecting: (value: boolean) => void
  vote: (id:string, dir:'up'|'down')=>void
}

function mkShort(id: string){ return `s.gtmp.ir/${id}` }

export const useStore = create<Store>()(
  persist(
    (set) => ({
      servers: [],
      favorites: [],
      nickname: 'GTPlayer',
      gtaPath: '',
      masterUrl: 'https://master.gtmp.ir',
      lastConnectedId: null,
      settings: {
        nickname: 'GTPlayer',
        gtaPath: '',
        masterUrl: 'https://master.gtmp.ir',
        discordRpc: true,
        autoUpdate: true,
        txdPoolSize: 30000,
        starkGuard: true,
        boostFps: false,
      },
      setServers: (servers) => set({ servers }),
      toggleFavorite: (id) => set((s) => ({ favorites: s.favorites.includes(id) ? s.favorites.filter(x=>x!==id) : [...s.favorites, id] })),
      setSettings: (p) => set((s) => ({
        settings: { ...s.settings, ...p, starkGuard: true },
        nickname: p.nickname ?? s.nickname,
        gtaPath: p.gtaPath ?? s.gtaPath,
        masterUrl: p.masterUrl ?? s.masterUrl,
      })),
      setLastConnected: (id) => set({ lastConnectedId: id }),
      pendingConnect: null,
      setPendingConnect: (t) => set({ pendingConnect: t }),
      connecting: false,
      setConnecting: (value) => set({ connecting: value }),
      vote: (id, dir) => set((s)=>({ servers: s.servers.map(x=> x.id===id ? {...x, votesUp: (x.votesUp||0)+(dir==='up'?1:0), votesDown: (x.votesDown||0)+(dir==='down'?1:0)} as Server : x) })),

    }),
    {
      name: 'gtmp-storage',
      // Connection state is transient. An interrupted attempt must not leave
      // the Connect button disabled after the launcher restarts.
      partialize: (state) => {
        const { connecting: _connecting, pendingConnect: _pendingConnect, ...persisted } = state
        return persisted
      },
      merge: (persistedState, currentState) => ({
        ...currentState,
        ...(persistedState as Partial<Store>),
        connecting: false,
        pendingConnect: null,
      }),
    }
  )
)
