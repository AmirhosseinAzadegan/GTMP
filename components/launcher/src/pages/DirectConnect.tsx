import { useState, useEffect } from 'react'
import { PlugZap, History, Trash2, Loader2 } from 'lucide-react'
import { useStore } from '../lib/store'
import { useI18n } from '../lib/i18n'

export default function DirectConnect(){
  const { gtaPath, connecting, setConnecting } = useStore()
  const { t } = useI18n()
  const [ip, setIp] = useState('play.gtmp.ir')
  const [port, setPort] = useState('30120')
  const [history, setHistory] = useState<string[]>(['play.gtmp.ir:30120','127.0.0.1:30120'])
  const [msg, setMsg] = useState<string | null>(null)
  const pending = useStore(s=>s.pendingConnect)
  const clearPending = useStore(s=>s.setPendingConnect)
  useEffect(()=>{
    if(pending){ setIp(pending.ip); setPort(pending.port); clearPending(null) }
  },[pending])

  const connect = async () => {
    if(!ip || !port) return setMsg(t('direct.emptyIp'))
    if(connecting) return setMsg('یک اتصال دیگر در حال اجراست؛ لطفاً دوباره کلیک نکن.')
    setConnecting(true)
    try{
      if((window as any).gtmp){
        const res = await (window as any).gtmp.connect({ ip, port, gtaPath })
        setMsg(res.success ? `✓ ${res.message}` : `✗ ${res.error}`)
        if(!res.success) setConnecting(false)
      } else {
        setConnecting(false)
        setMsg(`Native Client پیدا نشد: ${ip}:${port}`)
      }
    }catch(error: any){
      setConnecting(false)
      setMsg(`✗ اجرای اتصال ناموفق بود: ${error?.message || 'خطای ناشناخته'}`)
    }
    const entry = `${ip}:${port}`
    if(!history.includes(entry)) setHistory([entry, ...history].slice(0,10))
    setTimeout(()=>setMsg(null),5000)
  }

  return (
    <div className="max-w-[720px] mx-auto space-y-4">
      <div className="glass rounded-2xl p-6">
        <h2 className="text-lg font-bold flex items-center gap-2"><PlugZap className="w-5 h-5 text-[#38BDF8]"/> {t('direct.title')}</h2>
        <p className="text-sm text-white/50 mt-1">{t('direct.desc')}</p>
        <div className="grid md:grid-cols-[1fr_140px] gap-3 mt-5">
          <div>
            <label className="text-xs text-white/60">{t('direct.ip')}</label>
            <input value={ip} onChange={e=>setIp(e.target.value)} placeholder="play.gtmp.ir" className="mt-1 w-full px-4 py-3 rounded-xl bg-[#0B0F1E] border border-[#D4AF37]/15 focus:border-[#D4AF37]/40 outline-none"/>
          </div>
          <div>
            <label className="text-xs text-white/60">{t('direct.port')}</label>
            <input value={port} onChange={e=>setPort(e.target.value)} placeholder="30120" className="mt-1 w-full px-4 py-3 rounded-xl bg-[#0B0F1E] border border-[#0EA5E9]/20 focus:border-[#0EA5E9]/40 outline-none"/>
          </div>
        </div>
        <button disabled={connecting} onClick={connect} className="mt-5 w-full py-3 rounded-xl bg-blue-gradient text-white font-bold shadow-blue flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed">{connecting ? 'در حال ورود…' : t('direct.connectBtn')} {connecting ? <Loader2 className="w-4 h-4 animate-spin"/> : <PlugZap className="w-4 h-4"/>}</button>
        {msg && <div className={`mt-3 p-3 rounded-xl text-sm border ${msg.startsWith('✓')?'bg-emerald-500/10 border-emerald-500/20 text-emerald-300':'bg-red-500/10 border-red-500/20 text-red-300'}`}>{msg}</div>}
      </div>

      <div className="glass rounded-2xl p-6">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold flex items-center gap-2"><History className="w-4 h-4 text-[#FFD86B]"/> {t('direct.history')}</h3>
          <button onClick={()=>setHistory([])} className="text-xs flex items-center gap-1 text-white/50 hover:text-white"><Trash2 className="w-3 h-3"/> {t('direct.clear')}</button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {history.length===0 && <span className="text-sm text-white/40">{t('common.empty')}</span>}
          {history.map(h=>(
            <button key={h} onClick={()=>{const [i,p]=h.split(':'); setIp(i); setPort(p)}} className="px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-sm hover:bg-white/10">{h}</button>
          ))}
        </div>
      </div>
    </div>
  )
}
