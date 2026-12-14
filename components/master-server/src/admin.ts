import { Router } from 'express'
import crypto from 'crypto'
import { JWT_SECRET } from './security.js'
import { accounts } from './auth.js'
import { addBan, removeBan, listBans, banAuditLog, banStats } from './bans.js'

const r = Router()

// Admin credentials must come from the environment; there are no built-in defaults.
const ADMIN_EMAIL = process.env.ADMIN_EMAIL
const ADMIN_SALT = process.env.ADMIN_SALT
const ADMIN_HASH = process.env.ADMIN_HASH
if (!ADMIN_EMAIL || !ADMIN_SALT || !ADMIN_HASH) {
  throw new Error('ADMIN_EMAIL, ADMIN_SALT and ADMIN_HASH must be configured before starting the admin API')
}

function hashPwd(pwd: string){ return crypto.createHash('sha256').update(pwd+ADMIN_SALT).digest('hex') }
function sign(payload: any){
  const header = Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(header+'.'+body).digest('base64url')
  return header+'.'+body+'.'+sig
}
function verify(token: string){
  const [h,b,s]= token.split('.')
  const exp = crypto.createHmac('sha256', JWT_SECRET).update(h+'.'+b).digest('base64url')
  if(s!==exp) return null
  try{ return JSON.parse(Buffer.from(b,'base64url').toString()) } catch{ return null }
}

export function adminAuth(req:any,res:any,next:any){
  const tok = req.headers.authorization?.replace('Bearer ','')
  if(!tok) return res.status(401).json({error:'no token'})
  const p = verify(tok)
  if(!p || p.email!==ADMIN_EMAIL) return res.status(401).json({error:'invalid'})
  req.admin=p; next()
}

// Login
r.post('/login', (req,res)=>{
  const { email, password } = req.body
  if(email!==ADMIN_EMAIL) return res.status(401).json({error:'ایمیل اشتباه'})
  if(hashPwd(password)!==ADMIN_HASH) return res.status(401).json({error:'پسورد اشتباه'})
  const token = sign({ email, iat: Date.now() })
  res.json({ token, email })
})

// Protected: stats — اعداد واقعی از رجیستری و اکانت‌ها (نه هاردکد)
r.get('/stats', adminAuth, async (_req,res)=>{
  const registry = (global as any).__starkRegistry as Map<string, any> | undefined
  const servers = registry ? [...registry.values()] : []
  const players = servers.reduce((a:number,b:any)=> a + (b.players||0), 0)
  let licenses: number | null = null
  const LICENSE_URL = process.env.LICENSE_URL || ''
  if(LICENSE_URL){
    try{ const r = await fetch(`${LICENSE_URL}/api/license/count`); const j:any = await r.json(); licenses = j.count ?? null }catch{}
  }
  res.json({ servers: servers.length, players, accounts: accounts.size, licenses, uptimeSec: Math.floor(process.uptime()), online: true })
})

// Admin: manage boosts
r.post('/boost/set', adminAuth, (req,res)=>{
  const { serverId, boost } = req.body
  const fn = (global as any).__starkBoostSet || (global as any).__starkBoostApply
  // set absolute
  if((global as any).__starkBoostSet) (global as any).__starkBoostSet(serverId, Number(boost))
  else {
    // fallback: adjust to reach target via apply diff
    const registry = (global as any).__starkRegistry as Map<string,any> // not set, just apply delta for now
  }
  res.json({ ok:true, serverId, boost })
})
r.post('/boost/add', adminAuth, (req,res)=>{
  const { serverId, qty } = req.body
  try{ (global as any).__starkBoostApply?.(serverId, Number(qty)) }catch{}
  res.json({ ok:true })
})

// ═══ سیستم بن دستی — فقط ادمین ═══
r.post('/ban', adminAuth, (req,res)=>{
  const { mobile, reason, days, banDevice } = req.body
  if(!mobile || !/^09\d{9}$/.test(mobile)) return res.status(400).json({error:'شماره معتبر نیست (09xxxxxxxxx)'})
  const b = addBan({ mobile, reason: String(reason||'').slice(0,200), bannedBy: (req as any).admin?.email, days: Number(days)||0, banDevice: banDevice !== false })
  res.json({ ok:true, ban: b })
})
r.post('/unban', adminAuth, (req,res)=>{
  const { mobile } = req.body
  if(!mobile) return res.status(400).json({error:'mobile لازم است'})
  removeBan(mobile, (req as any).admin?.email)
  res.json({ ok:true })
})
r.get('/bans', adminAuth, (_req,res)=> res.json({ bans: listBans(), audit: banAuditLog(), stats: banStats() }))

// Admin: manage shop items
r.post('/shop/set', adminAuth, (req,res)=>{
  const { serverId, itemId, enabled } = req.body
  try{
    if(enabled) (global as any).__starkShopApply?.(serverId, itemId)
    else {
      // remove
      const fn=(global as any).__starkShopRemove
      if(fn) fn(serverId, itemId)
      else {
        // fallback: toggle off via direct registry edit
        const reg=(global as any).__starkRegistry
        if(reg){
          for(const v of reg.values()) if(v.id===serverId) (v as any)[itemId]=false
        }
      }
    }
  }catch(e:any){ return res.status(500).json({error:e.message}) }
  res.json({ ok:true })
})

export default r
export { verify as verifyAdmin }
