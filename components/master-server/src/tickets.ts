import { Router } from 'express'
import { verifyUserToken } from './security.js'
import { verifyAdmin } from './admin.js'
import { hydrate, registerPersist } from './persist.js'

const r = Router()

type Ticket = { id:string, mobile:string, name:string, subject:string, message:string, status:'open'|'answered'|'closed', createdAt:number, replies:{ from:'user'|'admin', text:string, at:number, author:string }[] }

const tickets: Ticket[] = []

function isAdminReq(req:any): boolean {
  const tok = req.headers.authorization?.replace('Bearer ','')
  const p = tok ? verifyAdmin(tok) : null
  return !!(p && p.email)
}

r.post('/', (req,res)=>{
  // کاربر باید لاگین باشد — توکن امضاشده باید با موبایل ارسالی بخواند
  const user = verifyUserToken(req.headers.authorization)
  const { mobile } = req.body
  if(!user) return res.status(401).json({error:'باید لاگین کنی — توکن نامعتبر'})
  if(!mobile || mobile !== user.mobile) return res.status(403).json({error:'توکن مال این شماره نیست'})
  const { name, subject, message } = req.body
  if(!subject || !message) return res.status(400).json({error:'موضوع و پیام الزامی'})
  const t: Ticket = { id: Date.now().toString(36), mobile, name: name||user.name||'کاربر', subject: String(subject).slice(0,100).replace(/[<>]/g,''), message: String(message).slice(0,2000).replace(/[<>]/g,''), status:'open', createdAt: Date.now(), replies:[] }
  tickets.push(t)
  res.json({ ok:true, ticket:t })
})

r.get('/', (req,res)=>{
  const { mobile, all } = req.query as any
  if(all==='true'){
    if(!isAdminReq(req)) return res.status(401).json({error:'دسترسی ادمین لازم است'})
    return res.json({ tickets: tickets.slice().reverse() })
  }
  // کاربر: فقط تیکت‌های خودش — توکن اجباری (جلوگیری از خواندن تیکت دیگران با شماره)
  const user = verifyUserToken(req.headers.authorization)
  if(!user && !isAdminReq(req)) return res.status(401).json({error:'باید لاگین کنی'})
  const m = String(user?.mobile || mobile || '')
  if(!m) return res.status(400).json({error:'mobile required'})
  if(user && m !== user.mobile) return res.status(403).json({error:'دسترسی به تیکت دیگران ممنوع'})
  res.json({ tickets: tickets.filter(t=> t.mobile===m).reverse() })
})

r.get('/:id', (req,res)=>{
  const t = tickets.find(x=> x.id===req.params.id)
  if(!t) return res.status(404).json({error:'not found'})
  const user = verifyUserToken(req.headers.authorization)
  if(user && t.mobile !== user.mobile && !isAdminReq(req)) return res.status(403).json({error:'دسترسی ممنوع'})
  res.json({ ticket:t })
})

r.post('/:id/reply', (req,res)=>{
  const t = tickets.find(x=> x.id===req.params.id)
  if(!t) return res.status(404).json({error:'not found'})
  const { text } = req.body
  if(!text) return res.status(400).json({error:'متن خالی'})
  const wantsAdmin = (req.body.from === 'admin')
  const admin = isAdminReq(req)
  const user = verifyUserToken(req.headers.authorization)
  if(wantsAdmin){
    if(!admin) return res.status(403).json({error:'جواب به‌عنوان ادمین فقط با توکن ادمین مجاز است'})
    t.replies.push({ from:'admin', text: String(text).slice(0,2000).replace(/[<>]/g,''), at: Date.now(), author: req.body.author || 'پشتیبانی GTMP' })
    t.status = 'answered'
  } else {
    if(!user) return res.status(401).json({error:'باید لاگین کنی'})
    if(t.mobile !== user.mobile) return res.status(403).json({error:'این تیکت مال شما نیست'})
    t.replies.push({ from:'user', text: String(text).slice(0,2000).replace(/[<>]/g,''), at: Date.now(), author: user.name || 'کاربر' })
    t.status = 'open'
  }
  res.json({ ok:true, ticket:t })
})

r.post('/:id/close', (req,res)=>{
  const t = tickets.find(x=> x.id===req.params.id)
  if(!t) return res.status(404).json({error:'not found'})
  const user = verifyUserToken(req.headers.authorization)
  if(!isAdminReq(req) && (!user || t.mobile !== user.mobile)) return res.status(403).json({error:'دسترسی ممنوع'})
  t.status='closed'
  res.json({ ok:true })
})

// --- persistence ---
hydrate<any>('tickets', (d)=>{ tickets.push(...(d||[]).slice(-5000)) })
registerPersist('tickets', ()=> tickets.slice(-5000))

export default r
