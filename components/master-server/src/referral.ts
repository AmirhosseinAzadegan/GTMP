import { Router } from 'express'
import { hydrate, registerPersist, mapToObj, objToMap } from './persist.js'

const r = Router()

type Ref = { code:string, ownerMobile:string, ownerName:string, createdAt:number, uses:number, rewarded:number }
const codes = new Map<string, Ref>() // code -> ref
const byMobile = new Map<string, string>() // mobile -> code
const referrals = new Map<string, { referrerMobile:string, newMobile:string, minutes:number, rewarded:boolean }>() // newMobile ->
export const boostCredits = new Map<string, number>() // mobile -> free boosts

function genCode(mobile:string){
  const base = mobile.slice(-4) + Math.random().toString(36).slice(2,6).toUpperCase()
  return `GT-${base}`
}

// generate or get code for user
r.post('/generate', (req,res)=>{
  const { mobile, name } = req.body
  if(!mobile || !/^09\d{9}$/.test(mobile)) return res.status(400).json({error:'mobile'})
  let code = byMobile.get(mobile)
  if(!code){
    code = genCode(mobile)
    codes.set(code, { code, ownerMobile:mobile, ownerName: name||'کاربر', createdAt: Date.now(), uses:0, rewarded:0 })
    byMobile.set(mobile, code)
  }
  res.json({ code, link: `https://gtmp.ir/r/${code}` })
})

r.get('/my/:mobile', (req,res)=>{
  const code = byMobile.get(req.params.mobile)
  if(!code) return res.json({ code:null })
  const ref = codes.get(code)!
  const myReferrals = [...referrals.values()].filter(v=> v.referrerMobile===req.params.mobile)
  res.json({ code, ref, referrals: myReferrals })
})

// when new user installs via link, they call this with referral code
r.post('/use', (req,res)=>{
  const { newMobile, code } = req.body
  if(!newMobile || !code) return res.status(400).json({error:'newMobile and code required'})
  const ref = codes.get(code)
  if(!ref) return res.status(404).json({error:'کد معرف یافت نشد'})
  if(referrals.has(newMobile)) return res.status(400).json({error:'قبلاً با کد معرف ثبت شده'})
  referrals.set(newMobile, { referrerMobile: ref.ownerMobile, newMobile, minutes:0, rewarded:false })
  ref.uses++
  res.json({ ok:true, referrer: ref.ownerMobile })
})

// heartbeat for playtime — called from launcher every minute when playing
r.post('/heartbeat', (req,res)=>{
  const { mobile, minutes=1 } = req.body
  if(!mobile) return res.status(400).json({error:'mobile'})
  const rec = referrals.get(mobile)
  if(!rec || rec.rewarded) return res.json({ ok:true, noReferral:true })
  rec.minutes += Number(minutes)||1
  if(rec.minutes >= 600 && !rec.rewarded){ // 600 minutes = 10 hours
    rec.rewarded=true
    const ref = codes.get( byMobile.get(rec.referrerMobile) || '' )
    if(ref) ref.rewarded++
    // give 5 boosts to referrer as credits
    const cur = boostCredits.get(rec.referrerMobile) || 0
    boostCredits.set(rec.referrerMobile, cur + 5)
    return res.json({ ok:true, rewarded:true, boosts:5, referrer: rec.referrerMobile })
  }
  res.json({ ok:true, minutes: rec.minutes, need: 600 - rec.minutes })
})

r.get('/credits/:mobile', (req,res)=>{
  const c = boostCredits.get(req.params.mobile) || 0
  res.json({ mobile: req.params.mobile, credits: c })
})
r.post('/use-boost', (req,res)=>{
  const { mobile, serverId, qty=1 } = req.body
  const have = boostCredits.get(mobile) || 0
  const need = Number(qty)||1
  if(have < need) return res.status(400).json({error:'بوست رایگان کافی نداری', have, need})
  const ok = (global as any).__starkBoostApply?.(serverId, need)
  if(!ok) return res.status(404).json({error:'server not found'})
  boostCredits.set(mobile, have - need)
  res.json({ ok:true, remaining: have - need, applied: need })
})

r.get('/stats', (_req,res)=>{
  res.json({ totalCodes: codes.size, totalReferrals: referrals.size })
})

// --- persistence ---
hydrate<any>('referral_codes', (d)=>{ for(const [k,v] of (Object.entries(d||{}) as [string,any][])) codes.set(k, v) })
hydrate<any>('referral_byMobile', (d)=>{ for(const [k,v] of (Object.entries(d||{}) as [string,any][])) byMobile.set(k, v) })
hydrate<any>('referral_refs', (d)=>{ for(const [k,v] of (Object.entries(d||{}) as [string,any][])) referrals.set(k, v) })
hydrate<any>('referral_credits', (d)=>{ for(const [k,v] of (Object.entries(d||{}) as [string,any][])) boostCredits.set(k, v as number) })
registerPersist('referral_codes', ()=> mapToObj(codes))
registerPersist('referral_byMobile', ()=> mapToObj(byMobile))
registerPersist('referral_refs', ()=> mapToObj(referrals))
registerPersist('referral_credits', ()=> mapToObj(boostCredits))

export default r
export { codes, referrals }
