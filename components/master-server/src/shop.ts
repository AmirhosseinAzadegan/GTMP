import { Router } from 'express'
import { verifyUserToken } from './security.js'
import { hydrate, registerPersist, mapToObj, objToMap } from './persist.js'

const r = Router()

export type ShopItemId = 'rgbName'|'goldBg'|'crown'|'animeGirl'|'blinkingConnect'|'blinkingLogo'|'heart'|'goldenPlayers'

export const SHOP_ITEMS: Record<ShopItemId, { title:string, desc:string, priceToman:number, icon:string }> = {
  rgbName: { title:'اسم RGB سرور', desc:'اسم سرورت داخل لیست به صورت رنگین‌کمانی متحرک نمایش داده می‌شود', priceToman:100000, icon:'🌈' },
  goldBg: { title:'پس‌زمینه طلایی', desc:'کارت سرورت در لیست با پس‌زمینه طلایی ویژه', priceToman:500000, icon:'✨' },
  crown: { title:'تاج کنار اسم', desc:'تاج طلایی 👑 کنار اسم سرورت', priceToman:70000, icon:'👑' },
  animeGirl: { title:'دختر انیمه‌ای رقصان', desc:'دختر انیمه‌ای کوچک و واقعی کنار تعداد پلیرها می‌رقصد', priceToman:400000, icon:'💃' },
  blinkingConnect: { title:'دکمه اتصال چشمک‌زن', desc:'دکمه اتصال سرورت چشمک‌زن می‌شود', priceToman:100000, icon:'🔘' },
  blinkingLogo: { title:'لوگو چشمک‌زن', desc:'لوگوی سرورت چشمک‌زن', priceToman:60000, icon:'🌀' },
  heart: { title:'قلب کنار اسم', desc:'قلب ❤️ جلوی StarkGuard', priceToman:50000, icon:'❤️' },
  goldenPlayers: { title:'تعداد پلیر طلایی', desc:'عدد تعداد پلیرها طلایی می‌شود', priceToman:500000, icon:'👥' },
}

type ShopOrder = { authority:string, mobile:string, serverId:string, itemIds:ShopItemId[], priceToman:number, priceRials:number, status:'pending'|'verified', createdAt:number, name?:string }
const orders = new Map<string, ShopOrder>()
export const shopLogs:any[]=[]
export const serverItems = new Map<string, Set<ShopItemId>>()

const ZARINPAL_MERCHANT_ID = process.env.ZARINPAL_MERCHANT_ID || ''
const ZARINPAL_SANDBOX = !ZARINPAL_MERCHANT_ID
const CALLBACK_URL = (process.env.ZARINPAL_SHOP_CALLBACK_URL || 'http://localhost:3001/api/shop/verify')

r.get('/items', (_req,res)=> res.json({ items: SHOP_ITEMS }))

function calcTotal(ids:ShopItemId[]){
  let sum=0; for(const id of ids){ const it=(SHOP_ITEMS as any)[id]; if(it) sum+=it.priceToman }
  return sum
}

r.post('/request', async (req,res)=>{
  const { serverId, itemId, itemIds, mobile, name } = req.body
  const user = verifyUserToken(req.headers.authorization)
  if(!user) return res.status(401).json({error:'باید لاگین کنی — توکن نامعتبر'})
  if(!mobile || mobile !== user.mobile) return res.status(403).json({error:'توکن مال این شماره نیست'})
  let ids:ShopItemId[] = []
  if(Array.isArray(itemIds) && itemIds.length) ids=itemIds
  else if(itemId) ids=[itemId]
  else return res.status(400).json({error:'آیتم انتخاب کن'})
  // filter invalid
  ids = ids.filter(id=> (SHOP_ITEMS as any)[id])
  if(ids.length===0) return res.status(400).json({error:'آیتم نامعتبر'})
  if(!serverId) return res.status(400).json({error:'serverId'})
  const set = serverItems.get(serverId)
  const already = ids.filter(id=> set?.has(id))
  if(already.length) return res.status(400).json({error:'برخی آیتم‌ها قبلاً خریداری شده: '+already.join(',')})

  const totalToman = calcTotal(ids)
  const priceRials = totalToman*10
  const authority = 'GT-SHOP-'+Date.now()+'-'+Math.random().toString(36).slice(2,6).toUpperCase()
  orders.set(authority, { authority, mobile, serverId, itemIds:ids, priceToman: totalToman, priceRials, status:'pending', createdAt: Date.now(), name })
  shopLogs.push({ type:'shop_request', mobile, name, serverId, itemIds:ids, price:totalToman, authority, at:Date.now() })

  if(ZARINPAL_SANDBOX){
    return res.json({ sandbox:true, authority, gateway_url: `${CALLBACK_URL}?Authority=${authority}&Status=OK`, priceToman:totalToman, priceRials, itemIds:ids })
  }
  try{
    const zar = await fetch('https://api.zarinpal.com/pg/v4/payment/request.json',{ method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ merchant_id: ZARINPAL_MERCHANT_ID, amount: priceRials, callback_url: CALLBACK_URL, description: `GTMP Shop ${ids.join(',')} for ${serverId}`, metadata:{ mobile } }) })
    const j:any = await zar.json()
    if(j.data?.code!==100) return res.status(400).json({error:'زرین‌پال', detail:j})
    const auth=j.data.authority
    const o=orders.get(authority)!; orders.delete(authority); o.authority=auth; orders.set(auth,o)
    res.json({ authority: auth, gateway_url:`https://www.zarinpal.com/pg/StartPay/${auth}`, priceToman:totalToman, priceRials, itemIds:ids })
  } catch(e:any){ res.status(500).json({error:e.message}) }
})

r.get('/verify', async (req,res)=>{
  const { Authority, Status } = req.query as any
  const order = orders.get(Authority)
  if(!order) return res.status(404).send('not found')
  if(Status!=='OK'){ order.status='verified'; return res.send('لغو شد') }
  if(ZARINPAL_SANDBOX){
    order.status='verified'
    let set = serverItems.get(order.serverId); if(!set){ set=new Set(); serverItems.set(order.serverId,set) }; for(const id of order.itemIds) set.add(id)
    for(const id of order.itemIds) try{ (global as any).__starkShopApply?.(order.serverId, id) }catch{}
    shopLogs.push({ type:'shop_verified', ...order, at:Date.now() })
    return res.redirect(`http://localhost:5173/#/shop?ok=${order.itemIds.join(',')}`)
  }
  try{
    const zar=await fetch('https://api.zarinpal.com/pg/v4/payment/verify.json',{ method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ merchant_id: ZARINPAL_MERCHANT_ID, authority: Authority, amount: order.priceRials }) })
    const j:any=await zar.json()
    if(j.data?.code===100 || j.data?.code===101){
      order.status='verified'
      let set = serverItems.get(order.serverId); if(!set){ set=new Set(); serverItems.set(order.serverId,set) }; for(const id of order.itemIds) set.add(id)
      for(const id of order.itemIds) try{ (global as any).__starkShopApply?.(order.serverId, id) }catch{}
      shopLogs.push({ type:'shop_verified', ...order, at:Date.now(), refId:j.data.ref_id })
      return res.redirect(`https://gtmp.ir/#/shop?ok=${order.itemIds.join(',')}`)
    } else return res.status(400).send('verify failed '+JSON.stringify(j))
  } catch(e:any){ res.status(500).send(e.message) }
})

r.post('/verify-sandbox', (req,res)=>{
  const { authority } = req.body
  const o=orders.get(authority)
  if(!o) return res.status(404).json({error:'not found'})
  o.status='verified'
  let set = serverItems.get(o.serverId); if(!set){ set=new Set(); serverItems.set(o.serverId,set)}; for(const id of o.itemIds) set.add(id)
  for(const id of o.itemIds) try{ (global as any).__starkShopApply?.(o.serverId, id) }catch{}
  shopLogs.push({ type:'shop_verified_sandbox', ...o, at:Date.now() })
  res.json({ ok:true, itemIds:o.itemIds, serverId:o.serverId, priceToman:o.priceToman })
})

r.get('/server/:id', (req,res)=>{
  const set = serverItems.get(req.params.id)
  res.json({ serverId:req.params.id, items: set ? [...set] : [] })
})
r.get('/logs', (_req,res)=> res.json({ logs: shopLogs.slice(-100).reverse() }))

// transfer item from one server to another (owner)
r.post('/transfer', (req,res)=>{
  const { fromServerId, toServerId, itemId, mobile } = req.body
  const fromSet = serverItems.get(fromServerId)
  if(!fromSet?.has(itemId)) return res.status(400).json({error:'آیتم در مبدا وجود ندارد'})
  fromSet.delete(itemId)
  let toSet = serverItems.get(toServerId); if(!toSet){ toSet=new Set(); serverItems.set(toServerId,toSet)}; toSet.add(itemId as ShopItemId)
  // update registry hooks
  try{ (global as any).__starkShopMove?.(fromServerId,toServerId,itemId) }catch{}
  shopLogs.push({ type:'shop_transfer', fromServerId, toServerId, itemId, mobile, at:Date.now() })
  res.json({ ok:true })
})

// --- persistence ---
hydrate<any>('shop_orders', (d)=>{ for(const [k,v] of (Object.entries(d||{}) as [string,any][])) orders.set(k, v) })
hydrate<any>('shop_items', (d)=>{ for(const [k,v] of (Object.entries(d||{}) as [string,any][])) serverItems.set(k, new Set(v as any)) })
hydrate<any>('shop_logs', (d)=>{ shopLogs.push(...(d||[]).slice(-1000)) })
registerPersist('shop_orders', ()=> mapToObj(orders))
registerPersist('shop_items', ()=> Object.fromEntries([...serverItems.entries()].map(([k,v])=>[k,[...v]])))
registerPersist('shop_logs', ()=> shopLogs.slice(-1000))

export default r
