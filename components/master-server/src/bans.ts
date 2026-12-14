// GTMP — سیستم بن دستی ادمین (سخت‌گیرانه و ضد دورزدن)
// اصول: همه چک‌ها سمت سرور • توکن‌های امضاشده قابل جعل نیستند
// • بن شماره + شناسه دستگاه (سخت‌تر از localStorage — فایل سیستمی الکترون)
// • ماندگار با ری‌استارت • ممیزی کامل هر بن/آنبن
import { hydrate, registerPersist } from './persist.js'

export type ManualBan = {
  mobile: string
  reason: string
  bannedBy: string
  at: number
  until: number | null          // null = دائمی
  devices: string[]             // دستگاه‌های مسدودشده (اگر banDevice فعال باشد)
}

const bans = new Map<string, ManualBan>()                     // mobile -> ban
const bannedDevices = new Set<string>()                        // deviceId -> banned
const deviceRegistry = new Map<string, { devices: string[], ips: string[] }>()  // mobile -> دیده‌شده‌ها
const banAudit: { type:string, mobile:string, by:string, reason?:string, at:number }[] = []

// بن فعال؟ (منقضی‌شده خودکار حذف می‌شود)
export function activeBan(mobile: string): ManualBan | null {
  const b = bans.get(mobile)
  if(!b) return null
  if(b.until && b.until < Date.now()){ removeBan(mobile, 'system:expired'); return null }
  return b
}

// بن از طریق شناسه دستگاه (شماره جدید با همان دستگاه → همچنان بن)
export function banByDevice(device: string | undefined): ManualBan | null {
  if(!device || !bannedDevices.has(device)) return null
  for(const b of bans.values()) if(b.devices.includes(device)) return activeBan(b.mobile) ? b : null
  return null
}

// ترکیبی: شماره یا دستگاه
export function banFor(mobile: string, device?: string): ManualBan | null {
  return activeBan(mobile) || banByDevice(device)
}

// ثبت دستگاه/IP برای هر ورود موفق — برای بنِ دستگاه در آینده
export type Session = { id: string, device: string, ip: string, ua?: string, createdAt: number, lastAt: number }
const sessions = new Map<string, Session[]>()
hydrate<any>('sessions', (d)=>{ for(const [k,v] of Object.entries(d||{})) sessions.set(k, v as Session[]) })
registerPersist('sessions', ()=> Object.fromEntries(sessions))

export function recordLogin(mobile: string, device?: string, ip?: string, ua?: string){
  const rec = deviceRegistry.get(mobile) || { devices: [], ips: [] }
  if(device && !rec.devices.includes(device)) rec.devices.push(device)
  if(ip && !rec.ips.includes(ip)) rec.ips.push(String(ip).slice(0, 45))
  deviceRegistry.set(mobile, rec)
  const list = sessions.get(mobile) || []
  const dev = device || 'unknown'
  const now = Date.now()
  const hit = list.find(s => s.device === dev)
  if(hit){ hit.lastAt = now; hit.ip = String(ip||hit.ip||''); if(ua) hit.ua = ua.slice(0,120) }
  else list.push({ id: 's-'+now.toString(36)+Math.random().toString(36).slice(2,6), device: dev, ip: String(ip||''), ua: (ua||'').slice(0,120), createdAt: now, lastAt: now })
  sessions.set(mobile, list.slice(-20))
}

export function listSessions(mobile: string){ return sessions.get(mobile) || [] }
export function dropSession(mobile: string, id: string){
  sessions.set(mobile, (sessions.get(mobile)||[]).filter(s=> s.id!==id))
}

export function addBan(opts: { mobile: string, reason: string, bannedBy: string, days?: number, banDevice?: boolean }): ManualBan {
  const known = deviceRegistry.get(opts.mobile)
  const devices = opts.banDevice !== false ? [...new Set([...(known?.devices || [])])] : []
  const b: ManualBan = {
    mobile: opts.mobile, reason: opts.reason || 'بدون دلیل ذکرشده', bannedBy: opts.bannedBy,
    at: Date.now(), until: opts.days && opts.days > 0 ? Date.now() + opts.days * 86400000 : null,
    devices
  }
  bans.set(opts.mobile, b)
  for(const d of devices) bannedDevices.add(d)
  banAudit.push({ type: 'ban', mobile: opts.mobile, by: opts.bannedBy, reason: b.reason, at: Date.now() })
  if(banAudit.length > 500) banAudit.shift()
  return b
}

export function removeBan(mobile: string, by: string){
  const b = bans.get(mobile)
  if(b) for(const d of b.devices){ bannedDevices.delete(d) }
  bans.delete(mobile)
  banAudit.push({ type: 'unban', mobile, by, at: Date.now() })
  if(banAudit.length > 500) banAudit.shift()
}

export function listBans(){
  return [...bans.values()].map(b => ({ ...b, expired: !!(b.until && b.until < Date.now()) })).reverse()
}
export function banAuditLog(){ return banAudit.slice(-200).reverse() }
export function banStats(){ return { active: [...bans.values()].filter(b=> !b.until || b.until > Date.now()).length, devices: bannedDevices.size } }

// ─── persistence ───
hydrate<any>('manual_bans', (d)=>{ for(const [k,v] of (Object.entries(d||{}) as [string, ManualBan][])) bans.set(k, v) })
hydrate<string[]>('banned_devices', (d)=>{ for(const x of d||[]) bannedDevices.add(x) })
hydrate<any>('device_registry', (d)=>{ for(const [k,v] of (Object.entries(d||{}) as [string, any][])) deviceRegistry.set(k, v) })
hydrate<any>('ban_audit', (d)=>{ banAudit.push(...(d||[]).slice(-500)) })
registerPersist('manual_bans', ()=> Object.fromEntries(bans))
registerPersist('banned_devices', ()=> [...bannedDevices])
registerPersist('device_registry', ()=> Object.fromEntries(deviceRegistry))
registerPersist('ban_audit', ()=> banAudit.slice(-500))
