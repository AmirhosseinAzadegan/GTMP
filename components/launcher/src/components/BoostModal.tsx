import { apiFetch } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useState, useEffect } from 'react'

export default function BoostModal(props:{ server:any, onClose:()=>void, onBoosted:(qty:number)=>void }){
  return <BoostModalInner {...props} />
}
function BoostModalInner({ server, onClose, onBoosted }:{ server:any, onClose:()=>void, onBoosted:(qty:number)=>void }){
  const { t } = useI18n()
  const [qty,setQty]=useState(5)
  const [price,setPrice]=useState<any>(null)
  const [loading,setLoading]=useState(false)
  const [msg,setMsg]=useState('')
  const isLogged = !!localStorage.getItem('stark_token')
  const mobile = localStorage.getItem('stark_mobile')||''
  const name = localStorage.getItem('stark_name')||''

  const calc=async(n:number)=>{
    const r=await apiFetch('/api/boost/calculate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({qty:n})})
    const j=await r.json(); setPrice(j)
  }
  useEffect(()=>{ calc(qty) },[qty])

  const buy=async()=>{
    if(!isLogged) return setMsg('اول باید با شماره لاگین کنی — برو لینک حساب کاربری → ورود')
    setLoading(true); setMsg('در حال ایجاد درگاه زرین‌پال...')
    try{
      const token=localStorage.getItem('stark_token')||''
      const r=await apiFetch('/api/boost/request',{method:'POST',headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`},body:JSON.stringify({ serverId: server.id, qty, mobile, name })})
      const j=await r.json()
      if(!r.ok) return setMsg(j.error||'خطا')
      if(j.sandbox){
        // auto verify sandbox
        const vr=await apiFetch('/api/boost/verify-sandbox',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ authority: j.authority })})
        const vj=await vr.json()
        if(vj.ok){ setMsg(`✓ پرداخت سندباکس موفق — ${qty} بوست به ${server.name} اضافه شد!`); onBoosted(qty); setTimeout(onClose, 1200) }
        else setMsg('خطا در verify')
        return
      }
      // real zarinpal
      window.open(j.gateway_url, '_blank')
      setMsg('درگاه زرین‌پال باز شد — بعد از پرداخت برمی‌گردی و بوست اضافه می‌شود')
    } catch(e:any){ setMsg(e.message) }
    finally{ setLoading(false) }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm grid place-items-center p-4" onClick={onClose}>
      <div className="glass rounded-2xl p-5 w-full max-w-[420px]" onClick={e=>e.stopPropagation()}>
        <div className="font-black">{t('boost.title')} {server.name}</div>
        <div className="text-xs text-white/40 mt-1">{t('boost.desc')}</div>
        {!isLogged && <div className="mt-3 text-xs p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-300">{t('boost.mustLogin')}</div>}
        <div className="mt-4">
          <label className="text-xs text-white/60">{t('boost.qty')} (1 → 10000)</label>
          <div className="flex gap-2 mt-2">
            <input type="range" min={1} max={10000} value={qty} onChange={e=>setQty(Number(e.target.value))} className="flex-1 accent-[#D4AF37]"/>
            <input type="number" min={1} max={10000} value={qty} onChange={e=>setQty(Math.max(1,Math.min(10000,Number(e.target.value)||1)))} className="w-24 px-2 py-1 rounded bg-black/20 border border-white/10 text-sm"/>
          </div>
          <div className="flex items-center justify-between mt-2">
            <span className="text-2xl font-black text-[#FFD86B]">{qty} ⚡</span>
            <span className="text-xs px-2 py-1 rounded-full bg-white/5 border border-white/10">{price ? `${price.per.toLocaleString('fa-IR')} {t('boost.per')}` : ''}</span>
          </div>
          {price && <div className="mt-2 p-3 rounded-xl bg-black/20 border border-white/5 text-sm"><div>{t('boost.total')}: <b className="text-white">{price.tomans.toLocaleString('fa-IR')} {t('boost.toman')}</b> <span className="text-white/40">({price.rials.toLocaleString('fa-IR')} ریال)</span></div><div className="text-xs text-white/40 mt-1">1-10: 10هزار • 11-50: 8هزار • 51+: 6هزار تومان برای هر بوست</div></div>}
        </div>
        <button onClick={buy} disabled={loading || !isLogged} className="mt-4 w-full py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-black disabled:opacity-40 btn-animate">{t('boost.pay')}</button>
        {msg && <div className="mt-3 text-xs p-2 rounded-lg bg-white/5 border border-white/10 whitespace-pre-wrap">{msg}</div>}
        <button onClick={onClose} className="mt-2 w-full text-xs text-white/40">{t('common.close')}</button>
      </div>
    </div>
  )
}
