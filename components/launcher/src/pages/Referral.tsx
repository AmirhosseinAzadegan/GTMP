import { apiFetch } from '../lib/api'
import { useState, useEffect } from 'react'

export default function Referral(){
  const mobile=localStorage.getItem('stark_mobile')||''
  const [code,setCode]=useState('')
  const [link,setLink]=useState('')
  const [my,setMy]=useState<any>(null)
  const [credits,setCredits]=useState(0)

  const gen=async()=>{
    const r=await apiFetch('/api/referral/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ mobile, name: localStorage.getItem('stark_name')||'' })})
    const j=await r.json(); setCode(j.code); setLink(j.link)
  }
  const load=async()=>{
    if(!mobile) return
    const r=await apiFetch(`/api/referral/my/${mobile}`); const j=await r.json(); setMy(j)
    const cr=await apiFetch(`/api/referral/credits/${mobile}`); const cj=await cr.json(); setCredits(cj.credits||0)
  }
  useEffect(()=>{ if(mobile){ gen(); load() } },[mobile])

  if(!mobile) return <div className="glass rounded-2xl p-6 text-center text-xs text-white/40">اول باید لاگین کنی — برو لینک حساب کاربری</div>

  return (
    <div className="max-w-[720px] mx-auto space-y-4">
      <div className="glass rounded-2xl p-6">
        <h2 className="font-black">🔗 دعوت دوستان — هر دعوت 5 بوست هدیه</h2>
        <p className="text-xs text-white/40 mt-1">لینکت رو بده دوستت برای اولین بار نصب کنه و 10 ساعت بازی کنه → تو 5 بوست می‌گیری که رو هر سروری می‌تونی بزنی</p>
        <div className="mt-4 p-3 rounded-xl bg-black/20 border border-white/5">
          <div className="text-xs text-white/60">لینک دعوت تو:</div>
          <div className="font-mono text-sm mt-1 select-all" dir="ltr">{link || '—'}</div>
          <button onClick={()=> navigator.clipboard.writeText(link)} className="mt-2 text-xs px-3 py-1.5 rounded-full bg-white/5 border border-white/10">کپی لینک</button>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <div className="px-3 py-2 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/20 text-xs">بوست رایگان: <b>{credits}</b></div>
          <div className="text-xs text-white/40">کد: {code}</div>
        </div>
        {my?.referrals && (
          <div className="mt-4">
            <div className="text-xs font-bold">دعوت‌شده‌ها — {my.referrals.length}</div>
            <div className="mt-2 space-y-1">
              {my.referrals.map((r:any)=>(
                <div key={r.newMobile} className="flex items-center justify-between p-2 rounded-lg bg-white/5 text-xs">
                  <span dir="ltr">****{r.newMobile.slice(-4)}</span>
                  <span>{r.minutes}/600 دقیقه {r.rewarded ? '✓ 5 بوست داده شد' : `${600-r.minutes} تا جایزه`}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
