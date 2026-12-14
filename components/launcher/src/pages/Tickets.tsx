import { apiFetch } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useState, useEffect } from 'react'

export default function Tickets(){
  const { t } = useI18n()
  const [tickets,setTickets]=useState<any[]>([])
  const [subject,setSubject]=useState('')
  const [message,setMessage]=useState('')
  const [msg,setMsg]=useState('')
  const mobile=localStorage.getItem('stark_mobile')||''
  const name=localStorage.getItem('stark_name')||'کاربر'

  const load=()=>{
    if(!mobile) return
    apiFetch(`/api/tickets?mobile=${mobile}`,{headers:{ Authorization:`Bearer ${localStorage.getItem('stark_token')||''}` }}).then(r=>r.json()).then(d=> setTickets(d.tickets||[])).catch(()=>{})
  }
  useEffect(()=>{ load() },[])

  const create=async()=>{
    if(!mobile) return setMsg(t('common.mustLogin'))
    const r=await apiFetch('/api/tickets',{method:'POST',headers:{'Content-Type':'application/json', Authorization:`Bearer ${localStorage.getItem('stark_token')||''}`},body:JSON.stringify({ mobile, name, subject, message })})
    const j=await r.json()
    if(!r.ok) return setMsg(j.error)
    setSubject(''); setMessage(''); setMsg(`✓ ${t('tickets.sent')}`); load()
  }

  return (
    <div className="max-w-[720px] mx-auto space-y-4">
      <div className="glass rounded-2xl p-6">
        <h2 className="font-black">🎫 {t('tickets.title')}</h2>
        <p className="text-xs text-white/40 mt-1">{t('tickets.desc')}</p>
        <div className="mt-4 space-y-3">
          <input value={subject} onChange={e=>setSubject(e.target.value)} placeholder={t('tickets.subject')} className="w-full px-3 py-2.5 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm"/>
          <textarea value={message} onChange={e=>setMessage(e.target.value)} placeholder={t('tickets.message')} className="w-full px-3 py-2.5 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm min-h-[80px]"/>
          <button onClick={create} className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-black">{t('tickets.send')}</button>
          {msg && <div className="text-xs p-2 rounded-lg bg-white/5 border border-white/10">{msg}</div>}
        </div>
      </div>
      <div className="glass rounded-2xl p-4">
        <div className="font-bold text-sm">{t('tickets.mine')}</div>
        <div className="mt-3 space-y-2 max-h-[400px] overflow-auto">
          {tickets.map((t:any)=>(
            <div key={t.id} className="p-3 rounded-xl bg-black/20 border border-white/5">
              <div className="flex items-center gap-2"><span className="font-bold text-xs">{t.subject}</span><span className={`text-[10px] px-1.5 py-0.5 rounded-full ${t.status==='open'?'bg-amber-500/20 text-amber-300': t.status==='answered'?'bg-emerald-500/20 text-emerald-300':'bg-white/5'}`}>{t.status}</span><span className="mr-auto text-[11px] text-white/30">{new Date(t.createdAt).toLocaleString('fa-IR')}</span></div>
              <div className="text-xs mt-1 leading-6">{t.message}</div>
              {t.replies?.map((r:any,i:number)=> <div key={i} className={`mt-2 p-2 rounded-lg text-xs ${r.from==='admin'?'bg-[#0EA5E9]/10 border border-[#0EA5E9]/20':'bg-white/5'}`}><b>{r.author}:</b> {r.text} <span className="text-white/30">— {new Date(r.at).toLocaleString('fa-IR')}</span></div>)}
            </div>
          ))}
          {tickets.length===0 && <div className="text-xs text-white/30 text-center py-6">{t('tickets.empty')}</div>}
        </div>
      </div>
    </div>
  )
}
