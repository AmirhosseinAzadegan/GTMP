import { apiFetch } from '../lib/api'
import { useMemo, useState } from 'react'
import { asset } from '../lib/asset'
import { Search, Star, Users, Signal, Play, Copy, ShieldCheck, Rocket, Loader2 } from 'lucide-react'
import { useStore } from '../lib/store'
import { useNavigate } from 'react-router-dom'
import BoostModal from '../components/BoostModal'
import { useI18n } from '../lib/i18n'

export default function Servers() {
  const { t } = useI18n()
  const { servers, favorites, toggleFavorite, connecting, setConnecting } = useStore()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [toast, setToast] = useState<string | null>(null)
  const [boostFor,setBoostFor]=useState<any>(null)

  const list = useMemo(()=>{
    const filtered = servers.filter(s=>{
      if (filter==='rp' && s.gamemode!=='Roleplay') return false
      if (filter==='fav' && !favorites.includes(s.id)) return false
      if (q && !(`${s.name} ${s.ip} ${s.gamemode}`.toLowerCase().includes(q.toLowerCase()))) return false
      return true
    })
    return filtered.sort((a,b)=> (b.boost||0)-(a.boost||0))
  },[q, filter, servers, favorites])

  const connect = async (s: any) => {
    if(connecting){ setToast('یک اتصال دیگر در حال اجراست؛ لطفاً تا مشخص‌شدن نتیجه دوباره کلیک نکن.'); return }
    setConnecting(true)
    const st = (useStore.getState() as any).settings
    const { setLastConnected } = (useStore.getState() as any)
    setLastConnected(s.id)
    window.dispatchEvent(new CustomEvent('stark:enterGame'))
    // Bale welcome on every server enter
    try{
      const mobile=localStorage.getItem('stark_mobile')||'', name=localStorage.getItem('stark_name')||'کاربر', ip=localStorage.getItem('stark_ip')||''
      await apiFetch('/api/auth/bale-welcome',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ mobile, name, ip, serverName: s.name })})
    } catch{}
    try{
      if ((window as any).gtmp) {
        const res = await (window as any).gtmp.connect({ ip: s.ip, port: s.port, gtaPath: st.gtaPath, txdPoolSize: st.txdPoolSize, starkGuard: true })
        setToast(res.success ? `✓ ${res.message}` : `✗ ${res.error}`)
        if(!res.success) setConnecting(false)
      } else {
        setConnecting(false)
        setToast(`Native Client در این محیط پیدا نشد: ${s.shortLink}`)
      }
    }catch(error: any){
      setConnecting(false)
      setToast(`✗ اجرای اتصال ناموفق بود: ${error?.message || 'خطای ناشناخته'}`)
    }
    setTimeout(()=>setToast(null), 5000)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row gap-3">
        <div className="flex-1 relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30"/>
          <input value={q} onChange={e=>setQ(e.target.value)} placeholder={t('servers.search')} className="w-full pr-10 pl-4 py-3 rounded-xl bg-[#0B0F1E]/80 border border-white/5 focus:border-[#D4AF37]/30 outline-none text-sm backdrop-blur"/>
        </div>
        <div className="flex gap-2">
          {[
            {id:'all', label:t('servers.all')},
            {id:'rp', label:'Roleplay'},
            {id:'fav', label:t('servers.fav')},
          ].map(b=>(
            <button key={b.id} onClick={()=>setFilter(b.id)} className={`px-4 py-3 rounded-xl text-sm border transition ${filter===b.id ? 'bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black border-transparent font-bold' : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.08] text-white/70'}`}>{b.label}</button>
          ))}
        </div>
      </div>

      <div className="grid gap-3">
        {list.map(s=>(
          <div key={s.id} onClick={()=> navigate(`/servers/${s.id}`)} className={`server-card group glass rounded-2xl p-4 flex gap-4 items-center cursor-pointer relative overflow-hidden ${s.goldBg ? 'border-[#D4AF37]/40' : ''}`}>
            {s.goldBg && <div className="absolute inset-0 bg-gradient-to-br from-[#D4AF37]/25 via-[#FFD86B]/15 to-[#D4AF37]/10 pointer-events-none"/>}
            <img src={s.logo || s.banner || asset("icon.png")} className={`relative w-12 h-12 rounded-xl object-cover bg-black border border-white/5 hidden md:block ${s.blinkingLogo ? 'animate-pulse shadow-[0_0_16px_rgba(212,175,55,0.6)]' : ''}`}/>
            <div className="flex-1 min-w-0 relative">
              <div className="flex items-center gap-2 flex-wrap">
                {s.crown && <span className="text-sm">👑</span>}
                <span className={`font-bold text-sm truncate ${s.rgbName ? 'bg-gradient-to-r from-red-500 via-yellow-400 via-green-400 via-cyan-400 via-blue-500 via-purple-500 to-pink-500 bg-clip-text text-transparent animate-[rgb_3s_linear_infinite]' : ''}`} style={s.rgbName?{backgroundSize:'200% 100%'}:{}}>{s.name}</span>
                {s.heart && <span className="text-sm">❤️</span>}
                {s.featured && <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#0EA5E9] text-white">FEATURED</span>}
                <span className={`text-[10px] px-2 py-0.5 rounded-full border flex items-center gap-1 ${s.online !== false ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/20' : 'bg-white/5 text-white/40 border-white/10'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${s.online !== false ? 'bg-emerald-400' : 'bg-white/30'}`}/>{s.online !== false ? 'آنلاین' : 'آفلاین'}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/20 flex items-center gap-1"><ShieldCheck className="w-3 h-3"/> StarkGuard</span>
              </div>
              <div className="text-xs text-white/40 flex items-center gap-2 mt-1 flex-wrap">{s.shortLink} • {s.gamemode} • {s.ping}ms • مالک: {s.owner || 'نامشخص'} <button onClick={(e)=>{e.stopPropagation(); navigator.clipboard.writeText(`https://${s.shortLink}`); setToast('لینک کپی شد'); setTimeout(()=>setToast(null),1200)}} className="hover:text-white underline decoration-dotted">کپی</button> <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/15 text-[#FFD86B] text-[10px]">بوست {s.boost}</span></div>
              <div className="h-1.5 bg-black/30 rounded-full mt-3 overflow-hidden max-w-[320px]"><div className="h-full bg-gradient-to-r from-[#D4AF37] to-[#0EA5E9]" style={{width: `${(s.players/s.maxPlayers)*100}%`}}/></div>
            </div>
            <div className="text-center hidden md:block min-w-[90px] relative">
              <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm ${s.goldenPlayers ? 'bg-gradient-to-r from-[#D4AF37]/20 to-[#FFD86B]/20 border-[#D4AF37]/30 text-[#FFD86B] font-black' : 'bg-white/5 border-white/10'}`}><Users className={`w-3.5 h-3.5 ${s.goldenPlayers ? 'text-[#FFD86B]' : 'text-[#38BDF8]'}`}/>{s.players}<span className={s.goldenPlayers ? 'text-[#FFD86B]/60' : 'text-white/30'}>/{s.maxPlayers}</span></div>
              {s.animeGirl && (
                <div className="absolute top-1/2 -right-2 -translate-y-1/2 w-10 h-10 pointer-events-none">
                  <img src={asset("shop/anime-girl.png")} alt="anime" className="absolute inset-0 w-full h-full object-contain group-hover:opacity-0 transition-opacity"/>
                  <img src={asset("shop/anime-girl.png")} alt="anime dancing" className="absolute inset-0 w-full h-full object-contain opacity-0 group-hover:opacity-100 transition-opacity"/>
                </div>
              )}
              <div className={`mt-2 inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full border ${s.ping<50?'bg-emerald-500/10 text-emerald-300 border-emerald-500/15': s.ping<90?'bg-amber-500/10 text-amber-300 border-amber-500/15':'bg-red-500/10 text-red-300 border-red-500/15'}`}><Signal className="w-3 h-3"/>{s.ping} ms</div>
            </div>
            <div className="flex items-center gap-2 relative">
              <button onClick={(e)=>{e.stopPropagation(); setBoostFor(s)}} className="px-3 py-3 rounded-xl bg-white/5 border border-[#D4AF37]/30 text-xs flex items-center gap-1 hover:bg-[#D4AF37]/10 btn-animate"><Rocket className="w-3.5 h-3.5 text-[#FFD86B]"/> بوست</button>
              <button onClick={(e)=>{e.stopPropagation(); toggleFavorite(s.id)}} className={`w-10 h-10 grid place-items-center rounded-xl border ${favorites.includes(s.id) ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'border-white/10 text-white/30 hover:text-[#FFD86B] hover:border-[#D4AF37]/30'}`}><Star className="w-4 h-4" fill={favorites.includes(s.id) ? 'currentColor' : 'none'}/></button>
              <button disabled={s.online === false || connecting} onClick={(e)=>{e.stopPropagation(); if(s.online !== false && !connecting) connect(s)}} className={`px-5 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-extrabold text-sm flex items-center gap-2 btn-animate ${s.blinkingConnect ? 'animate-pulse btn-glow' : 'btn-glow'} disabled:opacity-30 disabled:cursor-not-allowed`}><>{connecting ? <Loader2 className="w-4 h-4 animate-spin"/> : <Play className="w-4 h-4 fill-black"/>}</> {s.online === false ? 'آفلاین' : connecting ? 'در حال ورود…' : t('common.connect')}</button>
            </div>
          </div>
        ))}
        {list.length===0 && <div className="glass rounded-2xl p-10 text-center text-white/40 text-sm">سروری یافت نشد.</div>}
      </div>
      {toast && <div className="fixed bottom-6 left-1/2 -translate-x-1/2 px-4 py-3 rounded-xl bg-[#11162A] border border-[#D4AF37]/20 shadow-2xl text-sm backdrop-blur">{toast}</div>}
      {boostFor && <BoostModal server={boostFor} onClose={()=>setBoostFor(null)} onBoosted={(qty)=>{
        // immediate local update + master
        const st=useStore.getState() as any
        st.setServers(st.servers.map((x:any)=> x.id===boostFor.id ? {...x, boost: (x.boost||0)+qty } : x))
        setToast(`✓ ${qty} بوست به ${boostFor.name} اضافه شد — حالا بوست ${(boostFor.boost||0)+qty}`)
        setTimeout(()=>setToast(null),3000)
      }}/>}
    </div>
  )
}
