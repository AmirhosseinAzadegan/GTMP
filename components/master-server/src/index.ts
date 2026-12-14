import express from 'express'
import cors from 'cors'
import path from 'path'
import { fileURLToPath } from 'url'
import net from 'node:net'
import { scanPayload, handleACEvent, isBanned } from './anticheat.js'
import artifactsRouter from './artifacts.js'
import adminRouter from './admin.js'
import authRouter from './auth.js'
import boostRouter from './boost.js'
import shopRouter from './shop.js'
import commentsRouter from './comments.js'
import leaderboardRouter from './leaderboard.js'
import ticketsRouter from './tickets.js'
import referralRouter from './referral.js'
import friendsRouter from './friends.js'
import forumRouter from './forum.js'
import { getBanFeed } from './anticheat.js'
import { accounts } from './auth.js'
import { banFor } from './bans.js'
import { voteOnce, getTally } from './votes.js'
import { helmetHeaders, rateLimit, enforceSecrets, verifyUserToken } from './security.js'
import { hydrate, registerPersist, startAutoSave, mapToObj, objToMap } from './persist.js'

const app = express()
// پشت nginx: TRUST_PROXY=1 ست کن تا IP واقعی کاربران برای rate-limit دیده شود (مستند در .env.example)
if(process.env.TRUST_PROXY === '1') app.set('trust proxy', 1)
app.use(helmetHeaders)
app.use(cors({ origin: true, credentials: true }))
app.use(express.json({ limit: '5mb' }))
// Global rate limit: 120 req/min per IP
app.use(rateLimit({ windowMs: 60*1000, max: 120 }))
// Stricter for sensitive endpoints
app.use('/api/auth/request-otp', rateLimit({ windowMs: 60*1000, max: 5, keyFn: (req:any)=> req.body?.mobile || req.ip }))
app.use('/api/auth/verify-otp', rateLimit({ windowMs: 60*1000, max: 10, keyFn: (req:any)=> req.body?.mobile || req.ip }))
app.use('/api/admin/login', rateLimit({ windowMs: 15*60*1000, max: 5, keyFn: (req:any)=> req.ip as string }))

type ServerEntry = {
  id: string
  name: string
  ip: string
  port: number
  players: number
  maxPlayers: number
  gamemode: string
  language: string
  version: string
  boost: number
  shortLink: string
  logo?: string
  banner?: string
  rgbName?: boolean
  goldBg?: boolean
  crown?: boolean
  animeGirl?: boolean
  blinkingConnect?: boolean
  blinkingLogo?: boolean
  heart?: boolean
  goldenPlayers?: boolean
  forkMode?: boolean
  unlisted?: boolean
  licenseKey?: string
  onlinePlayers?: { id:number, name:string }[]
  totalJoins?: number
  peakPlayers?: number
  startedAt?: number
  samples?: { t:number, p:number }[]
  resources?: string[]
  resourceCount?: number
  owner?: string
  developer?: string
  description?: string
  online: boolean
  status: 'online' | 'offline'
  lastHeartbeat: number
  lastSeenAt: number
}

const HEARTBEAT_TIMEOUT_MS = 90_000
const OFFLINE_RETENTION_MS = 10 * 60_000

function text(value: unknown, max: number, fallback = ''): string {
  return String(value ?? fallback).replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, max)
}
function endpoint(value: unknown): string {
  const v = text(value, 253)
  if (!v || v === '0.0.0.0' || v === '::') return ''
  if (net.isIP(v)) return v.replace(/^::ffff:/, '')
  return /^[a-zA-Z0-9][a-zA-Z0-9.-]*[a-zA-Z0-9]$/.test(v) ? v.toLowerCase() : ''
}
function validPort(value: unknown): number {
  const p = Number(value)
  return Number.isInteger(p) && p >= 1 && p <= 65535 ? p : 0
}
function markServerStatus(entry: ServerEntry, now = Date.now()): void {
  entry.online = now - entry.lastHeartbeat <= HEARTBEAT_TIMEOUT_MS
  entry.status = entry.online ? 'online' : 'offline'
}
function cleanResources(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.map(v => text(v, 80)).filter(Boolean))].slice(0, 256)
}

// Server registry — hydrated from disk, autosaved (persist.ts)
const registry = new Map<string, ServerEntry>()
hydrate<Record<string, ServerEntry>>('registry', (d)=>{
  for(const [k, raw] of Object.entries(d || {})) {
    const v = raw as ServerEntry
    v.online = v.online !== false
    v.status = v.status === 'offline' ? 'offline' : 'online'
    v.lastHeartbeat = Number.isFinite(Number(v.lastHeartbeat)) ? Number(v.lastHeartbeat) : 0
    v.lastSeenAt = Number.isFinite(Number(v.lastSeenAt || v.lastHeartbeat)) ? Number(v.lastSeenAt || v.lastHeartbeat) : 0
    registry.set(k, v)
  }
})
registerPersist('registry', ()=> mapToObj(registry))

registry.delete('play.gtmp.ir:30120')
// Boost apply hook — called from boost.ts after payment
;(global as any).__starkBoostApply = (serverId:string, qty:number)=>{
  for(const [k,v] of registry){
    if(v.id===serverId || k===serverId || v.shortLink?.endsWith(serverId)){
      (v as any).boost = ((v as any).boost||0)+qty
      console.log(`[Boost] ${v.name} +${qty} -> ${(v as any).boost}`)
      return true
    }
  }
  return false
}
;(global as any).__starkShopApply = (serverId:string, itemId:string)=>{
  for(const [k,v] of registry){
    if(v.id===serverId || k===serverId || (v as any).shortLink?.endsWith(serverId)){
      (v as any)[itemId]=true
      console.log(`[Shop] ${v.name} +${itemId}`)
      return true
    }
  }
  return false
}
;(global as any).__starkShopMove = (fromId:string, toId:string, itemId:string)=>{
  for(const v of registry.values()){ if(v.id===fromId || (v as any).shortLink?.endsWith(fromId)) (v as any)[itemId]=false }
  for(const v of registry.values()){ if(v.id===toId || (v as any).shortLink?.endsWith(toId)) (v as any)[itemId]=true }
}
;(global as any).__starkBoostSet = (serverId:string, boost:number)=>{
  for(const v of registry.values()){ if(v.id===serverId || (v as any).shortLink?.endsWith(serverId)) (v as any).boost=Number(boost) }
}
;(global as any).__starkShopRemove = (serverId:string, itemId:string)=>{
  for(const v of registry.values()){ if(v.id===serverId || (v as any).shortLink?.endsWith(serverId)) (v as any)[itemId]=false }
}
;(global as any).__starkRegistry = registry

app.get('/', (req,res)=> {
  const host = String(req.hostname || req.headers.host || '')
  if (host.includes('forum')) return res.sendFile(path.join(path.dirname(fileURLToPath(import.meta.url)), '../public/forum.html'))
  res.send(`<!doctype html><html dir="rtl" lang="fa"><head><meta charset="utf-8"><title>GTMP Master — master.gtmp.ir</title><style>body{margin:0;background:#05070E;color:#E6E8EE;font-family:Vazirmatn,system-ui;padding:24px}a{color:#FFD86B}code{background:#11162A;padding:2px 6px;border-radius:6px;border:1px solid rgba(255,255,255,.08)}</style></head><body><h2>✅ GTMP Master — فعال</h2><p>مستر مستقل GTMP روی زیرساخت خودت — <a href="https://amirazadegan.ir">امیرحسین آزادگان</a></p><ul><li><a href="/health">/health</a> — سلامت</li><li><a href="/api/servers">/api/servers</a> — لیست سرورها</li><li><a href="/artifacts.html">/artifacts.html</a> — دانلود آرتیفکت مستقل</li><li><code>POST /api/servers/heartbeat</code> — هارت‌بیت سرور</li><li><code>POST /api/admin/login</code> — ورود ادمین</li><li><a href="/api/anticheat/status">/api/anticheat/status</a> — StarkGuard</li></ul><p style="color:#9AA0B2;font-size:12px">پیش‌نمایش روی پورت 3001 — این صفحه چون <code>GET /</code> نداشت ارور Cannot GET / می‌داد، الان درست شد.</p></body></html>`)
})
app.get('/health', (_req, res) => res.json({ ok: true, service: 'gtmp-master', time: new Date().toISOString() }))
app.get('/api/my-ip', (req, res) => {
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || (req.socket.remoteAddress as string) || ''
  res.json({ ip, country: 'IR' })
})

// Public server list - launcher calls this — sorted by boost desc
app.get('/api/servers', (_req, res) => {
  const now = Date.now()
  for (const [key, entry] of registry) {
    markServerStatus(entry, now)
    if (now - entry.lastHeartbeat > OFFLINE_RETENTION_MS) registry.delete(key)
  }
  const sorted = [...registry.values()]
    .filter(v => !v.unlisted)
    .sort((a,b) => Number(b.online) - Number(a.online) || (b.boost||0) - (a.boost||0))
  const pub = sorted.map(({ licenseKey, samples, ...rest }: any)=> {
    const t = getTally(rest.id)
    return { ...rest, votesUp: t.up, votesDown: t.down }
  })
  res.json({ servers: pub, count: pub.length, generatedAt: now })
})

app.post('/api/servers/:id/vote', (req, res) => {
  const p = verifyUserToken(req.headers.authorization)
  if(!p) return res.status(401).json({error:'باید لاگین کنی'})
  const dir = req.body?.dir === 'down' ? 'down' : 'up'
  const id = String(req.params.id||'')
  const r = voteOnce(p.mobile, id, dir)
  if(!r.ok) return res.status(400).json(r)
  res.json(r)
})

// Server heartbeat - StarkServer game servers POST here every 30s
const LICENSE_URL = process.env.LICENSE_URL || ''  // e.g. https://dev.gtmp.ir — set in production!
app.post('/api/servers/heartbeat', async (req, res) => {
  const body = req.body || {}
  const ip = endpoint(body.ip)
  const port = validPort(body.port)
  const maxPlayers = Number(body.maxPlayers)
  const players = Number(body.players)
  if(!ip || !port) return res.status(400).json({ error: 'ip must be a valid host and port must be 1..65535' })
  if(!Number.isInteger(maxPlayers) || maxPlayers < 1 || maxPlayers > 2048) return res.status(400).json({ error: 'maxPlayers must be between 1 and 2048' })
  if(!Number.isInteger(players) || players < 0 || players > maxPlayers) return res.status(400).json({ error: 'players must be between 0 and maxPlayers' })

  let verifiedOwner = ''
  if(LICENSE_URL){
    if(!body.token) return res.status(403).json({ error: 'token (stark_license) required' })
    try{
      const lv = await fetch(`${LICENSE_URL}/api/license/verify`, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ key: text(body.token, 256), ip })
      })
      const lj: any = await lv.json()
      if(!lj.valid) return res.status(403).json({ error: 'license invalid: ' + (text(lj.reason, 160) || 'unknown') })
      verifiedOwner = text(lj.owner, 120)
    }catch{ return res.status(502).json({ error: 'license server unreachable' }) }
  } else if(body.token) {
    console.warn('[heartbeat] LICENSE_URL تنظیم نشده — توکن بررسی نشد (حالت dev)')
    verifiedOwner = text(body.owner, 120)
  }

  const key = `${ip}:${port}`
  const existing = registry.get(key) as ServerEntry | undefined
  const now = Date.now()
  const playersList: {id:number,name:string}[] = Array.isArray(body.playersList)
    ? body.playersList.slice(0, 300).map((p:any)=> ({ id: Number(p.id)||0, name: text(p.name, 40, 'Player') }))
    : existing?.onlinePlayers || []
  const resources = body.resources === undefined ? (existing?.resources || []) : cleanResources(body.resources)
  const totalJoins = Math.max(Number(body.totalJoins) || 0, existing?.totalJoins || 0)
  const samples = [...(existing?.samples || []), { t: now, p: players }].slice(-720)
  const entry: ServerEntry = {
    id: key,
    name: text(body.name, 100, key),
    ip,
    port,
    players,
    maxPlayers,
    gamemode: text(body.gamemode, 40, 'Freeroam'),
    language: text(body.language, 16, 'en'),
    version: text(body.version, 32, '1.0.0'),
    boost: existing?.boost || 0,
    shortLink: existing?.shortLink || `s.gtmp.ir/${key.slice(0,4)}`,
    logo: text(body.logo || existing?.logo, 400_000),
    banner: text(body.banner || existing?.banner, 400_000),
    rgbName: existing?.rgbName,
    goldBg: existing?.goldBg,
    crown: existing?.crown,
    animeGirl: existing?.animeGirl,
    blinkingConnect: existing?.blinkingConnect,
    blinkingLogo: existing?.blinkingLogo,
    heart: existing?.heart,
    goldenPlayers: existing?.goldenPlayers,
    licenseKey: body.token || existing?.licenseKey,
    owner: verifiedOwner || existing?.owner || text(body.owner, 120),
    developer: text(body.developer, 120) || existing?.developer,
    description: text(body.description, 500) || existing?.description,
    resources,
    resourceCount: resources.length,
    onlinePlayers: playersList,
    totalJoins,
    peakPlayers: Math.max(players, existing?.peakPlayers || 0),
    startedAt: existing?.startedAt || now,
    samples,
    online: true,
    status: 'online',
    lastHeartbeat: now,
    lastSeenAt: now,
  }
  registry.set(key, entry)
  res.json({ ok: true, id: key, online: true, lastSeenAt: now })
})

app.delete('/api/servers/:key', (req, res) => {
  registry.delete(req.params.key)
  res.json({ ok: true })
})

app.post('/api/servers/:id/logo', (req, res) => {
  const { logo } = req.body // data URL or https URL
  if(!logo) return res.status(400).json({error:'logo required'})
  for(const v of registry.values()){
    if(v.id===req.params.id || v.shortLink===req.params.id || v.id===req.params.id.replace('s.gtmp.ir/','')){
      (v as any).logo = logo
      console.log(`[Logo] ${v.name} logo updated`)
      return res.json({ ok:true, logo })
    }
  }
  res.status(404).json({error:'server not found'})
})

// StarkGuard Anti-Cheat endpoints
app.post('/api/anticheat/scan', (req, res) => {
  const { playerId, serverId, resources, natives, heartbeat } = req.body
  if (!playerId || !serverId) return res.status(400).json({ error: 'playerId and serverId required' })
  if (isBanned(playerId, serverId)) return res.json({ action: 'ban', reason: 'already banned' })
  const { detected, action } = scanPayload({ playerId, serverId, resources, natives, heartbeat })
  if (detected) {
    const st = handleACEvent({ playerId, serverId, signatureId: detected.id, timestamp: Date.now(), meta: detected })
    return res.json({ detected, action, state: st })
  }
  res.json({ action: 'allow' })
})

app.get('/api/anticheat/status', (_req, res) => {
  res.json({ name: 'StarkGuard', version: '1.0.0', creator: 'Amirhossein Azadegan', website: 'https://amirazadegan.ir', status: 'active' })
})

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
app.use('/api/admin', adminRouter)
app.use('/api/auth', authRouter)
app.use('/api/boost', boostRouter)
app.use('/api/shop', shopRouter)
app.use('/api/comments', commentsRouter)
app.use('/api/leaderboard', leaderboardRouter)
app.use('/api/tickets', ticketsRouter)
app.use('/api/referral', referralRouter)
app.use('/api/friends', friendsRouter)
app.use('/artifacts', artifactsRouter)
app.use(express.static(path.join(__dirname, '../public')))
app.get('/artifacts.html', (_req, res) => res.sendFile(path.join(__dirname, '../public/artifacts.html')))

// ---- سازگاری با کلاینت فورک (servers-frontend protocol) ----
// کلاینت فورک GTMP لیست را از master.gtmp.ir می‌گیرد (به‌جای servers-frontend.fivem.net)
app.get('/api/servers/top', (req,res)=>{
  const limit = Math.max(1, Math.min(100, Number((req.query as any).limit || 50)))
  const now = Date.now()
  for (const v of registry.values()) markServerStatus(v, now)
  const sorted = [...registry.values()].filter(v=>!v.unlisted).sort((a,b)=> Number(b.online) - Number(a.online) || (b.boost||0)-(a.boost||0)).slice(0, limit)
  const pub = sorted.map(({ licenseKey, samples, onlinePlayers, ...rest }: any)=> rest)
  res.json({ servers: pub, count: pub.length, endpoints: 'gtmp-compat-v1' })
})
app.get('/api/servers/detail', (req,res)=>{
  const key = String((req.query as any).id || '')
  const hit = registry.get(key) || [...registry.values()].find(v=> v.id===key)
  if(!hit) return res.status(404).json({ error: 'not found' })
  markServerStatus(hit)
  const { licenseKey, samples, ...publicEntry } = hit as any
  res.json(publicEntry)
})

// ---- ingress فورک (پروتکل تأییدشده با سورس واقعی citizenfx/fivem — GameServer.cpp) ----
// FXServer فورک GTMP این را صدا می‌زند: POST /api/serverlist/ingress
// body: { port, listingToken, ipOverride, private, fallbackData:{ players[], info{}, dynamic{} } }
// response: 200 + {} برای موفقیت — { lastError } برای خطا (طبق کد مرجع)
app.post('/api/serverlist/ingress', async (req,res)=>{
  const { listingToken, ipOverride, private: isPrivate } = req.body || {}
  const port = validPort(req.body?.port)
  const fallback = req.body?.fallbackData || {}
  const playersArr = Array.isArray(fallback.players) ? fallback.players : []
  const info = fallback.info || {}
  const dynamic = fallback.dynamic || {}

  if(LICENSE_URL){
    if(!listingToken) return res.status(403).json({ lastError: 'listingToken (stark_license) missing' })
    try{
      const lv = await fetch(`${LICENSE_URL}/api/license/verify`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ key: listingToken }) })
      const lj: any = await lv.json()
      if(!lj.valid) return res.status(403).json({ lastError: 'invalid license: ' + (lj.reason||'') })
    }catch{ return res.status(502).json({ lastError: 'license server unreachable' }) }
  } else if(listingToken){
    console.warn('[ingress] LICENSE_URL تنظیم نشده — توکن بررسی نشد (dev)')
  }

  const ip = endpoint(ipOverride || (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '')
  if(!port || !ip) return res.status(400).json({ lastError: 'valid ip and port required' })
  const key = `${ip}:${port}`
  const existing = registry.get(key) as any
  const icon64 = info.icon64 ? `data:image/png;base64,${info.icon64}` : undefined
  registry.set(key, {
    id: existing?.id || String(registry.size + 1), name: String(dynamic.hostname || info.name || key),
    ip, port: Number(port),
    players: playersArr.length || Number(dynamic.clients) || 0,
    maxPlayers: Number(dynamic.svMaxclients) || Number(dynamic.maxClients) || 64,
    gamemode: String(dynamic.gametype || info.gametype || 'Freeroam'), language: 'fa',
    version: String(dynamic.version || 'fork-1.0'), boost: existing?.boost || 0,
    shortLink: existing?.shortLink || `s.gtmp.ir/${String(port).slice(-4)}`,
    logo: icon64 || existing?.logo, banner: existing?.banner,
    rgbName: existing?.rgbName, goldBg: existing?.goldBg, crown: existing?.crown, animeGirl: existing?.animeGirl,
    blinkingConnect: existing?.blinkingConnect, blinkingLogo: existing?.blinkingLogo, heart: existing?.heart,
    goldenPlayers: existing?.goldenPlayers,
    owner: existing?.owner || text(info.owner, 120),
    developer: existing?.developer || text(info.developer, 120),
    description: existing?.description || text(info.description, 500),
    resources: existing?.resources || [], resourceCount: existing?.resourceCount || 0,
    online: true, status: 'online', lastHeartbeat: Date.now(), lastSeenAt: Date.now(),
    forkMode: true, unlisted: !!isPrivate
  })
  console.log(`[ingress] ${key} — ${dynamic.hostname || info.name || ''} (${playersArr.length} players)`)
  res.json({})   // موفق — بدون lastError
})

// ---- لینک کوتاه: s.gtmp.ir/Code → باز شدن لانچر (gt://connect) ----
app.get('/s/:code', (req,res)=>{
  const code = String(req.params.code||'').toLowerCase()
  for(const v of registry.values()){
    if(v.shortLink?.toLowerCase().endsWith('/'+code) || v.shortLink?.toLowerCase() === code){
      return res.redirect(302, `gt://connect/${v.ip}:${v.port}`)
    }
  }
  res.redirect(302, 'https://gtmp.ir')
})

// ---- stub های بی‌خطر برای تماس‌های جانبی فورک ----
app.get('/api/notices', (_req,res)=> res.json([]))                    // gss promotions
app.post('/api/register', (req,res)=> res.json({ host: req.hostname || 'gtmp.ir' }))  // cfx.re/api/register/?v=2

// ── پروفایل کاربر (با توکن خودش) — بج اولدسکول و آمار ──
app.get('/api/me', (req,res)=>{
  // اگر توکن متعلق به بن‌شده است → پیام صریح (verifyUserToken او را null می‌دهد)
  try{
    const rawTok = String(req.headers.authorization||'').replace('Bearer ','')
    const bodyJson = JSON.parse(Buffer.from(rawTok.split('.')[0], 'base64url').toString())
    if(bodyJson?.mobile){
      const banInfo = banFor(bodyJson.mobile, (req.headers['x-stark-device'] as string) || undefined)
      if(banInfo) return res.status(403).json({ banned:true, reason: banInfo.reason, until: banInfo.until, error:'⛔ اکانت شما بن شده است' })
    }
  }catch{}
  const p = verifyUserToken(req.headers.authorization)
  if(!p) return res.status(401).json({error:'توکن نامعتبر'})
  const acc = accounts.get(p.mobile)
  if(!acc) return res.status(404).json({error:'اکانت یافت نشد'})
  res.json({
    mobile: acc.mobile, name: acc.name, createdAt: acc.createdAt, lastLoginAt: acc.lastLoginAt, logins: acc.logins,
    badges: acc.badges || [],
    foundingNote: (acc.badges||[]).includes('oldschool') ? 'تو یکی از ۳۰ بازیکن اول GTMP هستی — بج دائمی' : null
  })
})

// ── پنل آمار مالک سرور — فقط با کلید لایسنس معتبر ──
app.get('/api/owner/stats', async (req,res)=>{
  const key = String(req.query.key || '')
  if(!key.startsWith('gt_')) return res.status(400).json({error:'کلید لایسنس معتبر نیست'})
  if(LICENSE_URL){
    try{
      const lv = await fetch(`${LICENSE_URL}/api/license/verify`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ key }) })
      const lj: any = await lv.json()
      if(!lj.valid) return res.status(403).json({error:'لایسنس نامعتبر یا منقضی'})
    }catch{ return res.status(502).json({error:'سرور لایسنس در دسترس نیست'}) }
  }
  const mine = [...registry.values()].filter(v=> v.licenseKey === key)
  const servers = mine.map(v=>{
    const samples = v.samples || []
    const window = samples.filter(s=> Date.now()-s.t < 3600_000)
    const avg = window.length ? Math.round(window.reduce((a,b)=>a+b.p,0)/window.length) : 0
    const byHour: {h:string, p:number}[] = []
    for(let i=23; i>=0; i--){
      const from = Date.now()-3600_000*(i+1), to = Date.now()-3600_000*i
      const ss = samples.filter(s=> s.t>=from && s.t<to)
      byHour.push({ h: new Date(to).getHours()+':00', p: ss.length ? Math.max(...ss.map(x=>x.p)) : 0 })
    }
    return {
      name: v.name, ip: v.ip, port: v.port, players: v.players, maxPlayers: v.maxPlayers,
      peakPlayers: v.peakPlayers || 0, avgPlayersLastHour: avg, totalJoins: v.totalJoins || 0,
      uptimeSec: Math.round((Date.now()-(v.startedAt||Date.now()))/1000),
      onlinePlayers: v.onlinePlayers || [], byHour,
      boost: v.boost, gamemode: v.gamemode, version: v.version
    }
  })
  res.json({ owner: true, servers })
})

// ── شفافیت بن‌ها (StarkGuard) ──
app.get('/api/anticheat/bans', (_req,res)=> res.json(getBanFeed(100)))

// صفحه شفافیت عمومی
app.get('/transparency', (_req,res)=> res.send(`<!doctype html><html dir="rtl" lang="fa"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>شفافیت StarkGuard — GTMP</title><style>body{margin:0;background:#05070E;color:#E6E8EE;font-family:Vazirmatn,Tahoma;padding:20px}h1{color:#FFD86B}.card{background:#11162A;border:1px solid rgba(212,175,55,.15);border-radius:16px;padding:16px;margin:14px 0}.stat{display:inline-block;margin:8px;text-align:center;min-width:110px;padding:12px;background:#0B0F1E;border-radius:12px;border:1px solid rgba(255,255,255,.06)}.stat b{display:block;font-size:24px;color:#FFD86B}table{width:100%;border-collapse:collapse;font-size:13px}td,th{padding:8px;border-bottom:1px solid rgba(255,255,255,.06);text-align:right}th{color:#0EA5E9}.tag{background:rgba(212,175,55,.15);color:#FFD86B;padding:2px 8px;border-radius:99px;font-size:11px}a{color:#FFD86B}</style></head><body>
<h1>🛡️ شفافیت StarkGuard</h1>
<p style="color:#9AA0B2">فید زنده بن‌های آنتی‌چیت GTMP — بدون اسم و شماره، فقط شناسه — هر ۱۵ ثانیه بروزرسانی.</p>
<div class="card" id="stats">در حال دریافت…</div>
<div class="card"><table id="tbl"><thead><tr><th>زمان</th><th>سرور</th><th>شناسه پلیر</th><th>تقلب</th><th>اقدام</th></tr></thead><tbody></tbody></table></div>
<p style="text-align:center;color:#9AA0B2;font-size:12px">© 2026 GTMP — <a href="https://amirazadegan.ir">امیرحسین آزادگان</a></p>
<script>
async function load(){
  try{
    const r = await fetch('/api/anticheat/bans'); const d = await r.json()
    document.getElementById('stats').innerHTML =
      '<div class="stat"><b>'+d.total+'</b>بن فعال</div><div class="stat"><b>'+d.last24h+'</b>بن ۲۴ساعت</div>' +
      d.topCheats.map(c=>'<div class="stat"><b>'+c[1]+'</b>'+c[0]+'</div>').join('')
    document.querySelector('#tbl tbody').innerHTML = d.bans.map(b=>
      '<tr><td>'+new Date(b.at).toLocaleString('fa-IR')+'</td><td>'+b.serverId+'</td><td>#'+b.playerId+'</td><td><span class=tag>'+b.cheat+'</span></td><td>'+b.action+'</td></tr>'
    ).join('') || '<tr><td colspan=5 style=text-align:center>هنوز بنی ثبت نشده — پلتفرم تمیز است 🎉</td></tr>'
  }catch(e){ document.getElementById('stats').textContent = 'خطا در دریافت' }
}
load(); setInterval(load, 15000)
</script></body></html>`))

// Launcher auto-update manifest
const LAUNCHER_VERSION = process.env.LAUNCHER_VERSION || '3.0.1'
app.get('/api/launcher/version', (_req,res)=> res.json({
  version: LAUNCHER_VERSION,
  url: process.env.LAUNCHER_SETUP_URL || `https://cdn.gtmp.ir/launcher/GTMP-Setup-${LAUNCHER_VERSION}.exe`,
  integrityUrl: 'https://cdn.gtmp.ir/launcher/integrity.json',
  notes: 'https://gtmp.ir/changelog'
}))

enforceSecrets()
startAutoSave()

const PORT = Number(process.env.PORT || 3001)
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ GTMP Master listening on http://0.0.0.0:${PORT}`)
  console.log(`   GET  /api/servers  -> server list`)
  console.log(`   POST /api/servers/heartbeat -> server heartbeat`)
})
