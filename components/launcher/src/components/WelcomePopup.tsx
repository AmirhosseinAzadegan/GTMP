import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { useI18n } from '../lib/i18n'

export default function WelcomePopup(){
  const { t } = useI18n()
  const [user,setUser]=useState<any>(null)
  const [show,setShow]=useState(false)

  useEffect(()=>{
    const showWelcome = (u:any)=>{
      setUser(u)
      setShow(true)
      setTimeout(()=>setShow(false), 5000)
    }
    // auto on app start if already logged in on this device
    const tok=localStorage.getItem('stark_token')
    const mobile=localStorage.getItem('stark_mobile')
    const name=localStorage.getItem('stark_name')
    const ip=localStorage.getItem('stark_ip')
    if(tok && mobile && name){
      // Iran-Access safe: use own master instead of api.ipify.org (international, blocked in Iran-Access)
      apiFetch('/api/my-ip').then(r=>r.json()).then(j=>{
        const realIp=j.ip || ip
        localStorage.setItem('stark_ip', realIp)
        setTimeout(()=> showWelcome({ name, mobile, ip: realIp }), 600)
      }).catch(()=> setTimeout(()=> showWelcome({ name, mobile, ip: ip||'—' }), 600))
    }
    const onWel=(e:any)=> showWelcome(e.detail)
    window.addEventListener('stark:welcome' as any, onWel)
    return()=> window.removeEventListener('stark:welcome' as any, onWel)
  },[])

  if(!show || !user) return null
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 backdrop-blur-sm p-4" onClick={()=>setShow(false)}>
      <div className="glass rounded-2xl p-6 w-full max-w-[420px] text-center border border-[#D4AF37]/30 shadow-[0_0_40px_rgba(212,175,55,0.3)]" onClick={e=>e.stopPropagation()}>
        <div className="w-14 h-14 mx-auto rounded-full bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] grid place-items-center text-black font-black text-xl">✓</div>
        <div className="mt-3 text-lg font-black">{user.name} — {t('welcome.hello')}</div>
        <div className="mt-2 text-sm leading-7 text-white/70">
          {t('welcome.withPhone')} <span className="text-[#FFD86B] font-bold" dir="ltr">{user.mobile}</span><br/>
          {t('welcome.andIp')} <span className="text-[#38BDF8] font-bold" dir="ltr">{user.ip}</span><br/>
          </div>
        <button onClick={()=>setShow(false)} className="mt-5 w-full py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-black btn-animate">{t('welcome.go')}</button>
      </div>
    </div>
  )
}
