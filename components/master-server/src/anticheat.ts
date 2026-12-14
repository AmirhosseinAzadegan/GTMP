// StarkGuard - GTMP Anti-Cheat Engine
import { hydrate, registerPersist } from './persist.js'
// Creator: Amirhossein Azadegan - https://amirazadegan.ir
// Blocks famous menus: Eulen, RedEngine, Brutan, Nika, Alikhan etc.

export type CheatSignature = {
  id: string
  name: string
  pattern: RegExp | string
  severity: 'low' | 'medium' | 'high' | 'critical'
  action: 'flag' | 'kick' | 'ban'
}

export const CHEAT_SIGNATURES: CheatSignature[] = [
  { id: 'eulen', name: 'Eulen Menu', pattern: /eulen/i, severity: 'critical', action: 'ban' },
  { id: 'redengine', name: 'RedEngine', pattern: /redengine/i, severity: 'critical', action: 'ban' },
  { id: 'brutan', name: 'Brutan / Brutan Premium', pattern: /brutan/i, severity: 'critical', action: 'ban' },
  { id: 'hammafia', name: 'Hammafia', pattern: /hammafia/i, severity: 'critical', action: 'ban' },
  { id: 'lynx', name: 'Lynx Menu', pattern: /lynx/i, severity: 'critical', action: 'ban' },
  { id: 'ghost', name: 'Ghost Menu', pattern: /ghost.*menu/i, severity: 'critical', action: 'ban' },
  { id: 'injection', name: 'DLL Injection', pattern: /d3d11\.dll|dxgi\.dll.*unsigned/i, severity: 'high', action: 'kick' },
  { id: 'speedhack', name: 'Speed Hack', pattern: 'speedHack', severity: 'high', action: 'kick' },
  { id: 'godmode', name: 'GodMode', pattern: 'godmode', severity: 'high', action: 'flag' },
  { id: 'nui_devtools', name: 'NUI DevTools', pattern: /nui_devtools/i, severity: 'medium', action: 'flag' },
  // ── ابزارهای دامپ اسکریپت/کش ──
  { id: 'res_dumper', name: 'Resource Dumper', pattern: /resource[ _-]?dumper|dumpresource|fxdump|fivem[ _-]?dumper/i, severity: 'critical', action: 'ban' },
  { id: 'cache_extract', name: 'Cache Extractor', pattern: /cache[ _-]?(extractor|dumper|decrypt)|untrusted_cache|citizenfx.{0,12}cache.{0,20}dump/i, severity: 'critical', action: 'ban' },
  { id: 'script_decrypt', name: 'Script Decryptor', pattern: /script[ _-]?decrypt|decrypt.{0,10}(lua|js)_cache|luac[ _-]?dump/i, severity: 'critical', action: 'ban' },
  { id: 'mem_dump', name: 'Memory Dumper', pattern: /(cheat ?engine)|(process ?hacker)|(dnspy)|(ilspy)|(gta[ _-]?dump)/i, severity: 'critical', action: 'ban' },
  // ── منوهای تقلب شناخته‌شده (گسترش ۱۴۰۵/۰۶) ──
  { id: 'absolute', name: 'Absolute Menu', pattern: /absolute[ _-]?(menu|mod|cheat)/i, severity: 'critical', action: 'ban' },
  { id: 'dopolten', name: 'Dopolten', pattern: /dopolten/i, severity: 'critical', action: 'ban' },
  { id: 'tiago', name: 'Tiago Menu', pattern: /tiago[ _-]?(menu|mod)/i, severity: 'critical', action: 'ban' },
  { id: 'skriptgg', name: 'Skript.gg', pattern: /skript\.gg|skriptgg/i, severity: 'critical', action: 'ban' },
  { id: 'lexicon', name: 'Lexicon', pattern: /lexicon[ _-]?(menu|cheat|mod)/i, severity: 'critical', action: 'ban' },
  { id: 'lxb', name: 'LXBR Menu', pattern: /lxbr/i, severity: 'critical', action: 'ban' },
  { id: 'fallback_hijack', name: 'Proxy DLL Hijack', pattern: /(d3d11|dxgi|d3d9|dinput8|winmm|version)\.dll.*(inject|hijack|proxy)|(asi[ _-]?loader)/i, severity: 'high', action: 'kick' },
  { id: 'teleport', name: 'Teleport/Speedhack', pattern: /teleport|speedhack|invalid_coords/i, severity: 'critical', action: 'ban' },
  { id: 'debugger', name: 'Debugger Attached', pattern: /(x64dbg|x32dbg|ollydbg|httpdebugger|debugger[ _-]?attached)/i, severity: 'high', action: 'kick' },
]

export type ACEvent = {
  playerId: string
  serverId: string
  signatureId: string
  timestamp: number
  meta?: any
}

const banList = new Set<string>() // in production -> Redis/DB
const flagged = new Map<string, number>()
export type BanRecord = { serverId:string, playerId:string, cheat:string, action:string, at:number }
export const banLog: BanRecord[] = []   // فید عمومی شفافیت — ۱۰۰۰ مورد آخر

export function scanPayload(payload: { playerId: string, serverId: string, resources?: string[], natives?: string[], heartbeat?: any }): { detected: CheatSignature | null, action: string } {
  const haystack = JSON.stringify(payload).toLowerCase()
  for (const sig of CHEAT_SIGNATURES) {
    const re = typeof sig.pattern === 'string' ? new RegExp(sig.pattern, 'i') : sig.pattern
    if (re.test(haystack)) {
      return { detected: sig, action: sig.action }
    }
  }
  // Heuristic: too many natives per tick > 50
  if (payload.natives && payload.natives.length > 80) {
    return { detected: { id: 'natives_spam', name: 'Native Spam', pattern: '', severity: 'medium', action: 'flag' }, action: 'flag' }
  }
  return { detected: null, action: 'allow' }
}

export function handleACEvent(ev: ACEvent) {
  const key = `${ev.serverId}:${ev.playerId}`
  const count = (flagged.get(key) || 0) + 1
  flagged.set(key, count)
  // Auto-ban after 3 flags
  if (count >= 3 && !banList.has(key)){
    banList.add(key)
    banLog.push({ serverId: ev.serverId, playerId: ev.playerId, cheat: ev.meta?.name || ev.signatureId, action: 'auto-ban', at: ev.timestamp || Date.now() })
    if(banLog.length > 1000) banLog.shift()
  }
  return { flagged: count, banned: banList.has(key) }
}

export function recordBan(serverId: string, playerId: string, cheat: string){
  banList.add(`${serverId}:${playerId}`)
  banLog.push({ serverId, playerId, cheat, action: 'ban', at: Date.now() })
  if(banLog.length > 1000) banLog.shift()
}

export function getBanFeed(limit = 100){
  const last24 = banLog.filter(b=> Date.now()-b.at < 86400000)
  const byCheat: Record<string, number> = {}
  for(const b of banLog) byCheat[b.cheat] = (byCheat[b.cheat]||0)+1
  const top = Object.entries(byCheat).sort((a,b)=> b[1]-a[1]).slice(0,5)
  return { total: banList.size, last24h: last24.length, topCheats: top, bans: banLog.slice(-limit).reverse() }
}

export function isBanned(playerId: string, serverId: string) {
  return banList.has(`${serverId}:${playerId}`)
}

// --- persistence ---
hydrate<string[]>('ac_bans', (d)=>{ for(const k of d||[]) banList.add(k) })
hydrate<any>('ac_banlog', (d)=>{ banLog.push(...(d||[]).slice(-1000)) })
hydrate<any>('ac_flags', (d)=>{ for(const [k,v] of Object.entries(d||{})) flagged.set(k, v as number) })
registerPersist('ac_bans', ()=> [...banList])
registerPersist('ac_banlog', ()=> banLog.slice(-1000))
registerPersist('ac_flags', ()=> Object.fromEntries(flagged))
