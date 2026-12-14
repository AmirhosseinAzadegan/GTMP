import { Router } from 'express'
import { verifyUserToken } from './security.js'
import { hydrate, registerPersist, mapToObj, objToMap } from './persist.js'

const r = Router()

type BoostOrder = { authority: string, mobile: string, serverId: string, qty: number, amountTomans: number, amountRials: number, status: 'pending'|'verified'|'failed', createdAt: number }
const orders = new Map<string, BoostOrder>()
export const boostLogs: any[] = []

const ZARINPAL_MERCHANT_ID = process.env.ZARINPAL_MERCHANT_ID || '' // sandbox if empty
const ZARINPAL_SANDBOX = !ZARINPAL_MERCHANT_ID
const CALLBACK_URL = process.env.ZARINPAL_CALLBACK_URL || 'http://localhost:3001/api/boost/verify'

function calcPrice(qty:number){
  let per:number
  if(qty>50) per=6000
  else if(qty>10) per=8000
  else per=10000
  const tomans = qty*per
  const rials = tomans*10
  return { per, tomans, rials }
}

// POST /api/boost/calculate
r.post('/calculate', (req,res)=>{
  const { qty } = req.body
  const n = Number(qty)
  if(!n || n<1 || n>10000) return res.status(400).json({error:'تعداد 1 تا 10000'})
  res.json({ qty:n, ...calcPrice(n) })
})

// POST /api/boost/request — must be logged in
r.post('/request', async (req,res)=>{
  const { serverId, qty, mobile, name } = req.body
  const user = verifyUserToken(req.headers.authorization)
  if(!user) return res.status(401).json({error:'باید با شماره لاگین کنی — توکن نامعتبر'})
  if(!mobile || mobile !== user.mobile) return res.status(403).json({error:'توکن مال این شماره نیست'})
  if(!serverId) return res.status(400).json({error:'serverId required'})
  const n = Number(qty)
  if(!n || n<1 || n>10000) return res.status(400).json({error:'qty 1-10000'})
  const price = calcPrice(n)
  const authority = 'GT-' + Date.now() + '-' + Math.random().toString(36).slice(2,7).toUpperCase()

  if(ZARINPAL_SANDBOX){
    // mock immediately
    orders.set(authority, { authority, mobile, serverId, qty:n, amountTomans: price.tomans, amountRials: price.rials, status:'pending', createdAt: Date.now() })
    boostLogs.push({ type:'boost_request', mobile, name, serverId, qty:n, amount:price.tomans, authority, at: Date.now() })
    // In sandbox we auto-verify for demo
    return res.json({ sandbox:true, authority, gateway_url: `${CALLBACK_URL}?Authority=${authority}&Status=OK`, ...price, message:'سندباکس — بدون پرداخت واقعی، بوست اضافه می‌شود (verify بزن)' })
  }

  try{
    const zar = await fetch('https://api.zarinpal.com/pg/v4/payment/request.json',{
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ merchant_id: ZARINPAL_MERCHANT_ID, amount: price.rials, callback_url: CALLBACK_URL, description: `GTMP Boost x${n} for ${serverId} — ${name}`, metadata:{ mobile, email: `${mobile}@gtmp.ir` } })
    })
    const j:any = await zar.json()
    if(j.data?.code!==100) return res.status(400).json({error:'زرین‌پال خطا', detail:j})
    const auth = j.data.authority
    orders.set(auth, { authority:auth, mobile, serverId, qty:n, amountTomans: price.tomans, amountRials: price.rials, status:'pending', createdAt: Date.now() })
    res.json({ authority: auth, gateway_url: `https://www.zarinpal.com/pg/StartPay/${auth}`, ...price })
  } catch(e:any){ res.status(500).json({error:e.message}) }
})

// GET /api/boost/verify?Authority=xxx&Status=OK — Zarinpal callback
r.get('/verify', async (req,res)=>{
  const { Authority, Status } = req.query as any
  const order = orders.get(Authority)
  if(!order) return res.status(404).send('سفارش یافت نشد')
  if(Status!=='OK') { order.status='failed'; return res.send('پرداخت لغو شد') }

  if(ZARINPAL_SANDBOX){
    order.status='verified'
    // apply boost to server registry via global hook
    try{ (global as any).__starkBoostApply?.(order.serverId, order.qty) } catch{}
    boostLogs.push({ type:'boost_verified', ...order, at: Date.now() })
    // redirect to launcher with success
    return res.redirect(`http://localhost:5173/#/servers?boost=ok&qty=${order.qty}`)
  }

  try{
    const zar = await fetch('https://api.zarinpal.com/pg/v4/payment/verify.json',{
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ merchant_id: ZARINPAL_MERCHANT_ID, authority: Authority, amount: order.amountRials })
    })
    const j:any = await zar.json()
    if(j.data?.code===100 || j.data?.code===101){
      order.status='verified'
      try{ (global as any).__starkBoostApply?.(order.serverId, order.qty) } catch{}
      boostLogs.push({ type:'boost_verified', ...order, at: Date.now(), refId: j.data.ref_id })
      return res.redirect(`https://gtmp.ir/#/servers?boost=ok`)
    } else {
      order.status='failed'
      return res.status(400).send('تایید زرین‌پال ناموفق: '+JSON.stringify(j))
    }
  } catch(e:any){ res.status(500).send(e.message) }
})

// manual verify for sandbox frontend
r.post('/verify-sandbox', (req,res)=>{
  const { authority } = req.body
  const order = orders.get(authority)
  if(!order) return res.status(404).json({error:'not found'})
  if(order.status==='verified') return res.json({ ok:true, already:true })
  order.status='verified'
  try{ (global as any).__starkBoostApply?.(order.serverId, order.qty) } catch{}
  boostLogs.push({ type:'boost_verified_sandbox', ...order, at: Date.now() })
  res.json({ ok:true, qty: order.qty, serverId: order.serverId })
})

r.get('/logs', (_req,res)=> res.json({ logs: boostLogs.slice(-100).reverse() }))

// --- persistence ---
hydrate<any>('boost_orders', (d)=>{ for(const [k,v] of (Object.entries(d||{}) as [string,any][])) orders.set(k, v) })
hydrate<any>('boost_logs', (d)=>{ boostLogs.push(...(d||[]).slice(-1000)) })
registerPersist('boost_orders', ()=> mapToObj(orders))
registerPersist('boost_logs', ()=> boostLogs.slice(-1000))

export default r
