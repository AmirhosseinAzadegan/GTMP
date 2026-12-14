import { Router } from 'express'
import { signUserToken, sanitizeString } from './security.js'
import { hydrate, registerPersist, mapToObj, objToMap } from './persist.js'
import { banFor, recordLogin, activeBan as activeBanPublic, listSessions, dropSession } from './bans.js'
import { verifyUserToken } from './security.js'

const r = Router()

type OTP = { code: string, expires: number, attempts: number, name?: string }
const otpStore = new Map<string, OTP>()
type Account = { mobile:string, name:string, ip:string, createdAt:number, lastLoginAt:number, logins:number, badges?:string[] }
export const accounts = new Map<string, Account>()
export const logs: any[] = [] // for admin panel

const SMS_IR_API_KEY = process.env.SMS_IR_API_KEY || ''
const SMS_IR_TEMPLATE_ID = Number(process.env.SMS_IR_TEMPLATE_ID || '100000')
const BALE_TOKEN = process.env.BALE_TOKEN || ''
const BALE_BOT = process.env.BALE_BOT || '@irstarkbot'
const baleByMobile = new Map<string, string>()
hydrate<any>('bale_chats', (d) => { for (const [k, v] of Object.entries(d || {})) baleByMobile.set(k, String(v)) })
registerPersist('bale_chats', () => mapToObj(baleByMobile))

function genCode(){ return String(Math.floor(100000 + Math.random()*900000)) }

async function sendViaSmsIR(mobile: string, code: string){
  if(!SMS_IR_API_KEY){ console.log(`[SMS.IR SANDBOX] ${mobile} -> ${code}`); return { ok:true, sandbox:true } }
  try{
    const res = await fetch('https://api.sms.ir/v1/send/verify',{ method:'POST', headers:{ 'Content-Type':'application/json', 'X-API-KEY': SMS_IR_API_KEY }, body: JSON.stringify({ mobile, templateId: SMS_IR_TEMPLATE_ID, parameters: [{ name:'CODE', value: code }] }) })
    const j = await res.json(); return { ok: j.status===1, data:j }
  } catch(e:any){ return { ok:false, error:e.message } }
}
async function baleSend(chatId: string, text: string, extra: Record<string, unknown> = {}){
  if(!BALE_TOKEN) return { ok:false, error:'no token' }
  const chat_id = /^-?\d+$/.test(chatId) ? Number(chatId) : chatId
  const res = await fetch(`https://tapi.bale.ai/bot${BALE_TOKEN}/sendMessage`,{ method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ chat_id, text, ...extra }) })
  const j = await res.json(); return { ok: !!j.ok, data:j }
}
const CONTACT_KB = {
  reply_markup: {
    keyboard: [[{ text: 'ارسال شماره بله من', request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true
  }
}
async function sendViaBale(mobile: string, code: string, name?:string){
  const text = `🔐 GTMP — ${name||''} — کد ورود: ${code}\n${mobile}\n${new Date().toLocaleString('fa-IR')}`
  const userChat = baleByMobile.get(mobile)
  const adminChat = process.env.BALE_CHAT_ID || ''
  if(!BALE_TOKEN){ console.log(`[BALE SANDBOX] ${mobile} -> ${text}`); return { ok:true, sandbox:true, linked:false } }
  if(!userChat){
    if(adminChat) await baleSend(adminChat, text).catch(()=>{})
    return { ok:false, linked:false, bot: BALE_BOT, error: `اول ربات ${BALE_BOT} را استارت کن و همین شماره را برایش بفرست` }
  }
  try{
    const r = await baleSend(userChat, text)
    if(adminChat && adminChat !== userChat) await baleSend(adminChat, text).catch(()=>{})
    return { ...r, linked:true }
  } catch(e:any){ return { ok:false, linked:true, error:e.message } }
}

function greetingByHour(h:number){
  if(h>=5 && h<11) return 'صبح خوبی داشته باشی'
  if(h>=11 && h<14) return 'ظهر خوبی داشته باشی'
  if(h>=14 && h<17) return 'بعد از ظهر خوبی داشته باشی'
  if(h>=17 && h<21) return 'عصر خوبی داشته باشی'
  return 'شب خوبی داشته باشی'
}
async function sendBaleWelcome(mobile:string, name:string, ip:string, serverName?:string){
  const now = new Date()
  const dateFa = now.toLocaleDateString('fa-IR')
  const timeFa = now.toLocaleTimeString('fa-IR')
  const greet = greetingByHour(now.getHours())
  const text = `درود ${name} خوش آمدید\n\nتاریخ ورود: ${dateFa} — ${timeFa}\nآیپی ورود: ${ip}\n${serverName ? `سرور: ${serverName}\n` : ''}${greet} 🌟\n— GTMP`
  const chatId = process.env.BALE_CHAT_ID || ''
  if(!BALE_TOKEN){ console.log(`[BALE WELCOME SANDBOX] ${mobile} -> ${text}`); return { ok:true, sandbox:true } }
  try{
    if(chatId){
      await fetch(`https://tapi.bale.ai/bot${BALE_TOKEN}/sendMessage`,{ method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ chat_id: chatId, text }) })
    } else {
      console.log(`[BALE WELCOME SANDBOX] ${mobile} -> ${text}`)
    }
    return { ok:true }
  } catch(e:any){ return { ok:false, error:e.message } }
}

r.post('/request-otp', async (req,res)=>{
  const { mobile, name, mode } = req.body
  if(!mobile || !/^09\d{9}$/.test(mobile)) return res.status(400).json({error:'شماره موبایل 09xxxxxxxxx اشتباهه'})
  const device = (req.headers['x-stark-device'] as string) || undefined
  const ban = banFor(mobile, device)
  if(ban){
    return res.status(403).json({
      banned: true, reason: ban.reason, until: ban.until,
      error: `⛔ اکانت شما بن شده است — دلیل: ${ban.reason}` + (ban.until ? ` — تا ${new Date(ban.until).toLocaleString('fa-IR')}` : ' (دائمی)')
    })
  }
  const isRegister = mode === 'register' || (!mode && !!name)
  const exists = accounts.has(mobile)
  if(isRegister && exists) return res.status(400).json({error:'این اکانت قبلاً وجود دارد — با کلیک روی «قبلاً اکانت دارم می‌خواهم وارد شوم» وارد اکانت قبلیت بشو'})
  if(mode === 'login' && !exists) return res.status(400).json({error:'اکانتی با این شماره وجود ندارد — اول ثبت‌نام کن'})
  if(isRegister && !name?.trim()) return res.status(400).json({error:'نام را وارد کن'})
  const safeName = sanitizeString(name, 40)
  const code = genCode()
  otpStore.set(mobile, { code, expires: Date.now()+5*60*1000, attempts:0, name: safeName })
  const [sms, bale] = await Promise.all([sendViaSmsIR(mobile, code), sendViaBale(mobile, code, name)])
  logs.push({ type:'otp_request', mobile, name, at: Date.now(), ip: req.ip })
  res.json({ ok:true, message: bale?.linked ? 'کد به بله و SMS ارسال شد' : (`کد ارسال شد. اگر بله نیامد ربات ${BALE_BOT} را استارت کن و شماره را بفرست`), sms, bale, sandbox: !SMS_IR_API_KEY, debugCode: process.env.NODE_ENV !== 'production' && !SMS_IR_API_KEY ? code : undefined, bot: BALE_BOT })
})

r.post('/verify-otp', (req,res)=>{
  const { mobile, code, name } = req.body
  const rec = otpStore.get(mobile)
  if(!rec) return res.status(400).json({error:'کدی ارسال نشده — دوباره درخواست بده'})
  if(Date.now()>rec.expires){ otpStore.delete(mobile); return res.status(400).json({error:'کد منقضی شد'}) }
  if(rec.attempts>=5) return res.status(429).json({error:'تعداد تلاش زیاد'})
  rec.attempts++
  if(rec.code!==String(code)) return res.status(400).json({error:'کد اشتباهه'})
  otpStore.delete(mobile)
  const ban2 = banFor(mobile, (req.headers['x-stark-device'] as string) || undefined)
  if(ban2) return res.status(403).json({ banned:true, reason: ban2.reason, error: '⛔ اکانت شما بن شده است' })
  const finalName = sanitizeString(name || rec.name, 40) || 'کاربر'
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || (req.socket.remoteAddress||'')
  const token = signUserToken({ mobile, name: finalName, verified:true })
  const ua = String(req.headers['user-agent']||'').slice(0,120)
  const deviceHdr = (req.headers['x-stark-device'] as string) || undefined
  const existing = accounts.get(mobile)
  if(existing){ existing.lastLoginAt=Date.now(); existing.logins++ ; existing.ip=ip; existing.name=finalName
    recordLogin(mobile, deviceHdr, ip, ua) }
  else {
    recordLogin(mobile, deviceHdr, ip, ua)
    const badges = accounts.size < 30 ? ['oldschool'] : []
    accounts.set(mobile, { mobile, name: finalName, ip, createdAt: Date.now(), lastLoginAt: Date.now(), logins:1, badges })
    if(badges.includes('oldschool')) console.log(`[🧢 OldSchool] ${finalName} (${mobile}) — بازیکن شماره ${accounts.size} از ۳۰ اول`)
  }
  logs.push({ type:'verify', mobile, name: finalName, ip, at: Date.now() })
  logs.push({ type:'account_created', mobile, name: finalName, at: Date.now() })
  res.json({ ok:true, token, name: finalName, mobile, ip, message:'شماره تایید شد' })
})

r.post('/bale-welcome', async (req,res)=>{
  const { mobile, name, ip, serverName } = req.body
  if(mobile && activeBanPublic(mobile)) return res.status(403).json({error:'بن شده'})
  const realIp = ip || (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || ''
  const r2 = await sendBaleWelcome(mobile||'نامشخص', name||'کاربر', realIp, serverName)
  logs.push({ type:'server_enter', mobile, name, ip: realIp, serverName, at: Date.now() })
  if(mobile && accounts.has(mobile)){ const a=accounts.get(mobile)!; a.lastLoginAt=Date.now(); a.logins++ }
  res.json({ ...r2, ok:true })
})

function normMobile(raw: string){
  let mobile = String(raw||'').replace(/[\s-]/g,'')
  if(mobile.startsWith('+98')) mobile = '0'+mobile.slice(3)
  if(mobile.startsWith('98') && mobile.length>=12) mobile = '0'+mobile.slice(2)
  return mobile
}

async function handleBaleUpdate(body: any){
  const msg = body?.message || body?.edited_message
  const chatId = String(msg?.chat?.id || body?.callback_query?.message?.chat?.id || '')
  const fromId = String(msg?.from?.id || '')
  const contactPhone = msg?.contact?.phone_number
  const raw = String(msg?.text || body?.callback_query?.data || '').trim()
  console.log(`[BALE] update chat=${chatId} text=${raw.slice(0,80)} contact=${!!contactPhone}`)
  if(!chatId) return
  if(/^\/start/i.test(raw) || (!raw && !contactPhone)){
    await baleSend(chatId, 'برای لینک اکانت فقط دکمه «ارسال شماره بله من» را بزن. تایپ شماره قبول نیست — باید همان شماره ساخت اکانت بله باشد.', CONTACT_KB)
    return
  }
  if(!contactPhone){
    await baleSend(chatId, 'تایپ شماره قبول نیست. دکمه اشتراک شماره بله را بزن.', CONTACT_KB)
    return
  }
  if(fromId && msg.contact?.user_id && String(msg.contact.user_id) !== fromId){
    await baleSend(chatId, 'فقط شماره خودت را می‌توانی بفرستی.', CONTACT_KB)
    return
  }
  const mobile = normMobile(contactPhone)
  if(!/^09\d{9}$/.test(mobile)){
    await baleSend(chatId, 'شماره بله باید موبایل ایران باشد.', CONTACT_KB)
    return
  }
  baleByMobile.set(mobile, chatId)
  await baleSend(chatId, `ثبت شد ✓\n${mobile}\nکد ورود فقط به همین چت می‌آید.`)
  logs.push({ type:'bale_link', mobile, chatId, at: Date.now() })
}

r.post('/bale-webhook', async (req,res)=>{
  try{
    await handleBaleUpdate(req.body)
    res.json({ ok:true })
  }catch(e:any){ res.json({ ok:false, error:e.message }) }
})

async function startBalePoll(){
  if(!BALE_TOKEN) return
  try{
    await fetch(`https://tapi.bale.ai/bot${BALE_TOKEN}/deleteWebhook`)
    console.log('[BALE] webhook deleted — polling getUpdates')
  }catch(e:any){ console.warn('[BALE] deleteWebhook', e.message) }
  let offset = 0
  const loop = async ()=>{
    while(true){
      try{
        const res = await fetch(`https://tapi.bale.ai/bot${BALE_TOKEN}/getUpdates?offset=${offset}&timeout=25`)
        const j: any = await res.json()
        if(!j.ok){ console.warn('[BALE] getUpdates', j); await new Promise(r=>setTimeout(r, 3000)); continue }
        for(const u of j.result || []){
          offset = Number(u.update_id) + 1
          await handleBaleUpdate(u)
        }
      }catch(e:any){
        console.warn('[BALE] poll', e.message)
        await new Promise(r=>setTimeout(r, 3000))
      }
    }
  }
  loop().catch(()=>{})
}
startBalePoll()

r.get('/sessions', (req,res)=>{
  const p = verifyUserToken(req.headers.authorization)
  if(!p) return res.status(401).json({error:'توکن نامعتبر'})
  res.json({ sessions: listSessions(p.mobile) })
})
r.delete('/sessions/:id', (req,res)=>{
  const p = verifyUserToken(req.headers.authorization)
  if(!p) return res.status(401).json({error:'توکن نامعتبر'})
  dropSession(p.mobile, String(req.params.id||''))
  res.json({ ok:true, sessions: listSessions(p.mobile) })
})

r.get('/bale-info', (_req,res)=> res.json({ bot: BALE_BOT, name:'استارک', configured: !!BALE_TOKEN }))

r.get('/accounts', (_req,res)=> res.json({ accounts: [...accounts.values()], total: accounts.size }))
r.get('/logs', (req,res)=>{
  const { limit='100' } = req.query as any
  res.json({ logs: logs.slice(-Number(limit)).reverse(), total: logs.length })
})

hydrate<any>('accounts', (d)=>{ for(const [k,v] of (Object.entries(d||{}) as [string,any][])) accounts.set(k, v) })
hydrate<any>('auth_logs', (d)=>{ logs.push(...(d||[]).slice(-2000)) })
registerPersist('accounts', ()=> mapToObj(accounts))
registerPersist('auth_logs', ()=> logs.slice(-2000))

export default r
