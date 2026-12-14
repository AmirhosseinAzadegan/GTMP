import { apiFetch } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

export default function Auth(){
  const { t } = useI18n()
  const navigate = useNavigate()
  const [mode,setMode]=useState<'register'|'login'>('register')
  const [name,setName]=useState(localStorage.getItem('stark_name')||'')
  const [mobile,setMobile]=useState(localStorage.getItem('stark_mobile')||'')
  const [code,setCode]=useState('')
  const [step,setStep]=useState<'phone'|'code'>('phone')
  const [msg,setMsg]=useState('')
  const [loading,setLoading]=useState(false)
  const [streamer,setStreamer]=useState(false)
  const mask = (m:string)=> streamer && m ? m[0]+'*********'+m.slice(-1) : m

  useEffect(()=>{
    const t=localStorage.getItem('stark_token')
    if(t) navigate('/')
  },[])

  const request=async()=>{
    if(mode==='register' && !name.trim()) return setMsg('نام را وارد کن')
    if(!/^09\d{9}$/.test(mobile)) return setMsg('شماره 09xxxxxxxxx اشتباهه')
    setLoading(true); setMsg('در حال ارسال از SMS.ir + بله...')
    try{
      const r=await apiFetch('/api/auth/request-otp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mobile, name, mode})})
      const j=await r.json()
      if(!r.ok){
        if(j.banned) return setMsg(j.error + (j.until ? '' : ' — ' + t('ban.permanent')))
        return setMsg(j.error||'خطا در ارسال')
      }
      setMsg(`کد به ${mask(mobile)} از طریق SMS و ربات بله @irstarkbot ارسال شد` + (j.debugCode ? ` (سندباکس: ${j.debugCode})` : ''))
      setStep('code')
    } catch(e:any){ setMsg('خطا در اتصال به سرور — '+e.message) }
    finally{ setLoading(false) }
  }
  const verify=async()=>{
    setLoading(true); setMsg('در حال تایید...')
    try{
      const r=await apiFetch('/api/auth/verify-otp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mobile,code, name})})
      const j=await r.json()
      if(!r.ok) return setMsg(j.error)
      localStorage.setItem('stark_token', j.token)
      localStorage.setItem('stark_mobile', j.mobile)
      localStorage.setItem('stark_name', j.name)
      localStorage.setItem('stark_ip', j.ip)
      localStorage.setItem('stark_login_at', String(Date.now()))
      window.dispatchEvent(new CustomEvent('stark:welcome', { detail:{ name:j.name, mobile:j.mobile, ip:j.ip }}))
      setTimeout(()=> navigate('/'), 800)
    } catch(e:any){ setMsg('خطا: '+e.message) }
    finally{ setLoading(false) }
  }

  return (
    <div className="max-w-[460px] mx-auto glass rounded-2xl p-6">
      <h2 className="font-black text-lg">{t('auth.title')}</h2>
      <div className="flex gap-2 mt-3">
        <button onClick={()=>{setMode('register'); setStep('phone'); setMsg('')}} className={`flex-1 py-2 rounded-xl text-xs font-bold border ${mode==='register'?'bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black border-transparent':'bg-white/5 border-white/10'}`}>ساخت اکانت</button>
        <button onClick={()=>{setMode('login'); setStep('phone'); setMsg('')}} className={`flex-1 py-2 rounded-xl text-xs font-bold border ${mode==='login'?'bg-gradient-to-r from-[#0EA5E9] to-[#06B6D4] text-white border-transparent':'bg-white/5 border-white/10'}`}>قبلاً اکانت دارم می‌خواهم وارد شوم</button>
      </div>
      <p className="text-xs text-white/40 mt-2">{mode==='register' ? t('auth.regHint') : t('auth.loginHint')}</p>
      {step==='phone' ? (
        <>
          {mode==='register' && <input value={name} onChange={e=>setName(e.target.value)} placeholder={t('auth.name')} className="mt-4 w-full px-3 py-3 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm"/>}
          <input value={streamer ? mask(mobile) : mobile} onChange={e=>{ if(streamer) return; setMobile(e.target.value.replace(/[^\d]/g,'').slice(0,11)) }} placeholder="09xxxxxxxxx" className="mt-3 w-full px-3 py-3 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm ltr" dir="ltr"/>
          <label className="mt-3 flex items-center gap-2 text-xs text-white/60">
            <input type="checkbox" checked={streamer} onChange={e=>setStreamer(e.target.checked)} />
            استریمر هستم — شماره را برای بیننده‌ها ستاره کن
          </label>
          <button onClick={request} disabled={loading} className="mt-3 w-full py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-black btn-animate disabled:opacity-50">{loading?t('common.loading'): t('auth.sendCode')}</button>
        </>
      ):(
        <>
          <div className="text-xs text-white/50 mt-4">{t('auth.code')} → {mobile} · @irStarkBot</div>
          <input value={code} onChange={e=>setCode(e.target.value)} placeholder={t('auth.code')} className="mt-2 w-full px-3 py-3 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm tracking-[0.3em] text-center ltr" dir="ltr"/>
          <button onClick={verify} disabled={loading} className="mt-3 w-full py-3 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#06B6D4] text-white font-black btn-animate disabled:opacity-50">{loading?t('common.loading'):t('auth.verify')}</button>
          <button onClick={()=>setStep('phone')} className="mt-2 text-xs text-white/40">{t('auth.change')}</button>
        </>
      )}
      {msg && <div className="mt-3 text-xs p-2 rounded-lg bg-white/5 border border-white/10 whitespace-pre-wrap">{msg}</div>}
    </div>
  )
}
