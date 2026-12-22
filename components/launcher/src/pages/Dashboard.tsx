import { Play, Users, Heart, DollarSign, Clock, Shield, Zap, Music2, Volume2, LogOut, Rocket } from 'lucide-react'
import { useStore } from '../lib/store'
import { useNavigate } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { asset } from '../lib/asset'
import { apiFetch } from '../lib/api'
import BoostModal from '../components/BoostModal'

export default function Dashboard(){
  const { servers, lastConnectedId, setLastConnected } = useStore()
  const navigate = useNavigate()
  const [userName,setUserName]=useState<string|null>(null)
  const [showMenu,setShowMenu]=useState(false)
  useEffect(()=>{
    const n=localStorage.getItem('stark_name')
    if(n) setUserName(n)
    const onStorage=()=> setUserName(localStorage.getItem('stark_name'))
    window.addEventListener('storage', onStorage)
    const onWel=(e:any)=> setUserName(e.detail?.name)
    window.addEventListener('stark:welcome' as any, onWel)
    return()=>{ window.removeEventListener('storage', onStorage); window.removeEventListener('stark:welcome' as any, onWel) }
  },[])
  const [boostFor,setBoostFor]=useState<any>(null)
  const featured = [...servers].sort((a,b)=> (b.boost||0) - (a.boost||0))[0]
  const last = servers.find(s=>s.id===lastConnectedId) || featured

  const sendBaleWelcome = async (serverName:string)=>{
    const mobile=localStorage.getItem('stark_mobile')||''
    const name=localStorage.getItem('stark_name')||'کاربر'
    const ip=localStorage.getItem('stark_ip')||''
    try{ await apiFetch('/api/auth/bale-welcome',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ mobile, name, ip, serverName })}) } catch{}
  }

  const handleConnect = async (s: any) => {
    const st = (useStore.getState() as any).settings
    setLastConnected(s.id)
    window.dispatchEvent(new CustomEvent('stark:enterGame'))
    // Bale welcome on every server enter
    sendBaleWelcome(s.name)
    if (window.gtmp?.connect) {
      await window.gtmp.connect({ ip: s.ip, port: s.port, gtaPath: st.gtaPath, txdPoolSize: st.txdPoolSize, starkGuard: true })
    }
  }

  const logout=()=>{
    localStorage.removeItem('stark_token'); localStorage.removeItem('stark_mobile'); localStorage.removeItem('stark_name'); localStorage.removeItem('stark_ip')
    setUserName(null); setShowMenu(false)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs">
        <div className="flex items-center gap-3">
          <button onClick={()=> window.open('https://gtmp.ir/forum','_blank')} className="font-bold text-white hover:text-[#FFD86B] transition">Forum</button>
          <button onClick={()=> window.open('https://discord.gg/gtmp','_blank')} className="text-white/40 hover:text-white transition">Discord</button>
        </div>
        <div className="flex-1 mx-3 px-4 py-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-center text-[11px] flex items-center justify-center gap-1">
          ✓ بدون نیاز به استیم — مستقیم با GT وارد شو
        </div>
        <button onClick={()=>{
          const a=document.querySelector('audio') as HTMLAudioElement
          if(a){ a.muted=!a.muted; if(!a.muted) a.play().catch(()=>{}) }
        }} className="w-8 h-8 grid place-items-center rounded-full bg-white/5 border border-white/10 btn-animate"><Volume2 className="w-4 h-4 text-[#FFD86B]"/></button>
        <span className="hidden lg:flex items-center gap-1 text-[11px] text-white/30"><Music2 className="w-3 h-3"/> TLOU — تا ورود به بازی</span>
        <div className="relative">
          {userName ? (
            <>
              <button onClick={()=>setShowMenu(v=>!v)} className="px-4 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-xs font-bold flex items-center gap-2">{userName} {localStorage.getItem('stark_age') && localStorage.getItem('stark_birth') && <span className="w-4 h-4 rounded-full bg-yellow-400 text-black grid place-items-center text-[10px]">✓</span>} <span className="w-2 h-2 bg-emerald-400 rounded-full"/> </button>
              {showMenu && <div className="absolute left-0 mt-2 w-40 glass rounded-xl p-2 z-20 flex flex-col gap-1"><button onClick={()=>{setShowMenu(false); navigate('/profile')}} className="w-full text-right px-3 py-2 rounded-lg hover:bg-white/5 text-xs">پروفایل</button><button onClick={logout} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-white/5 text-xs"><LogOut className="w-3 h-3"/> خروج</button></div>}
            </>
          ) : (
            <button onClick={()=>navigate('/auth')} className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-bold text-xs btn-animate btn-glow">لینک حساب کاربری</button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-12 gap-4">
        <button onClick={()=>navigate('/servers')} className="col-span-12 lg:col-span-5 glass rounded-xl p-4 flex items-center gap-4 hover:bg-white/[0.04] transition text-right btn-animate">
          <div className="w-10 h-10 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] grid place-items-center shadow-[0_0_16px_rgba(212,175,55,0.4)]"><Play className="w-4 h-4 fill-black text-black ml-0.5"/></div>
          <div>
            <div className="font-bold text-sm text-[#FF6B9D]">بازی</div>
            <div className="text-xs text-white/40">مرور {servers.length} سرور — کلیک برای لیست</div>
          </div>
        </button>
        <div className="col-span-12 lg:col-span-5 glass rounded-xl p-3">
          <div className="text-[11px] text-white/30 text-left">آخرین سرور متصل شده</div>
          {last ? (
            <>
              <div className="text-xs font-bold mt-1 truncate">{last.name}</div>
              <div className="text-[11px] text-white/40 truncate">{last?.shortLink} • {last?.gamemode}</div>
              <div className="flex items-center justify-between mt-2 text-xs">
                <span className="flex items-center gap-1 text-white/50"><Users className="w-3 h-3"/> {last?.players} / {last?.maxPlayers}</span>
                <button onClick={()=>handleConnect(last)} className="px-4 py-1.5 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-bold text-xs btn-animate">اتصال</button>
              </div>
            </>
          ) : (
            <div className="text-xs text-white/30 mt-2">هنوز به سروری وصل نشده‌ای</div>
          )}
        </div>
        <div className="col-span-12 lg:col-span-2 grid grid-rows-3 gap-2">
          <button onClick={()=>navigate('/servers')} className="glass rounded-xl px-3 py-2 flex items-center gap-2 text-xs hover:bg-white/5 btn-animate"><DollarSign className="w-3 h-3 text-[#FFD86B]"/> حامیان</button>
          <button onClick={()=>navigate('/favorites')} className="glass rounded-xl px-3 py-2 flex items-center gap-2 text-xs hover:bg-white/5 btn-animate"><Heart className="w-3 h-3"/> علاقه‌مندی‌ها</button>
          <button onClick={()=>navigate('/servers')} className="glass rounded-xl px-3 py-2 flex items-center gap-2 text-xs hover:bg-white/5 btn-animate"><Clock className="w-3 h-3"/> تاریخچه</button>
        </div>
      </div>

      <div>
        <div className="flex items-center gap-2 text-xs text-white/60 mb-2">سرورهای برتر <span>🇮🇷</span> <span className="text-[#FFD86B]">• بیشترین بوست</span></div>
        <div className="relative overflow-hidden rounded-2xl border border-white/5 bg-[#0B0F1E] h-[260px]">
          <img src={asset("bg-palm.jpg")} className="absolute inset-0 w-full h-full object-cover opacity-40"/>
          <div className="absolute inset-0 bg-gradient-to-r from-[#070A12] via-[#070A12]/70 to-transparent"/>
          <div className="relative h-full flex">
            <div className="flex-1 p-6 flex flex-col justify-between">
              <div className="flex items-center gap-4">
                <img src={asset("icon.png")} className="w-16 h-16 rounded-2xl border border-white/10 bg-black object-contain"/>
                <div>
                  <div className="text-white font-bold text-sm">{featured?.name || 'هنوز سروری آنلاین نیست'}</div>
                  <div className="text-white/50 text-[11px] tracking-wide">{featured?.shortLink} • بوست {featured?.boost}</div>
                  <div className="flex items-center gap-3 mt-2 text-xs">
                    <span className="flex items-center gap-1 text-[#FFD86B]"><Zap className="w-3 h-3"/> {featured?.ping} ms</span>
                    <span className="flex items-center gap-1 text-white/60"><Users className="w-3 h-3"/> {featured?.players} / {featured?.maxPlayers}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] flex items-center gap-1"><Shield className="w-3 h-3"/> StarkGuard</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={()=> featured && handleConnect(featured)} className="px-7 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-extrabold text-sm btn-animate btn-glow">اتصال</button>
                <button onClick={()=> featured && setBoostFor(featured)} className="px-4 py-2.5 rounded-xl bg-white/5 border border-[#D4AF37]/30 text-xs flex items-center gap-1 hover:bg-[#D4AF37]/10 btn-animate"><Rocket className="w-3.5 h-3.5 text-[#FFD86B]"/> بوست</button>
                <button className="w-8 h-8 grid place-items-center rounded-full bg-white/5 border border-white/10 btn-animate"><Heart className="w-4 h-4 text-white/60"/></button>
                <span className="ml-auto flex items-center gap-2 text-[11px]">
                  <span className="px-2 py-1 rounded bg-white/5 border border-white/10">{featured?.gamemode}</span>
                  <span className="px-2 py-1 rounded bg-white/5 border border-white/10">{featured?.language}</span>
                </span>
              </div>
            </div>
            <div className="hidden lg:flex flex-1 items-center justify-center opacity-10">
              <span className="text-7xl font-black tracking-[0.2em] text-transparent" style={{WebkitTextStroke:'1px rgba(212,175,55,0.6)'}}>STARK</span>
            </div>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-10 bg-black/30 backdrop-blur border-t border-white/5 flex items-center justify-end gap-2 px-4 text-[11px]">
            <span className="px-2 py-1 rounded bg-white/10">OneSync</span>
            <span className="px-2 py-1 rounded bg-white/10">Role Play</span>
            <span className="px-2 py-1 rounded bg-white/5 text-white/40">DLC: Bottom Dollar Bounties</span>
          </div>
        </div>
      </div>

      <button onClick={()=>navigate('/shop')} className="w-full glass rounded-2xl p-4 flex items-center justify-between hover:bg-white/[0.04] transition btn-animate">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] grid place-items-center font-black text-black">🛒</div>
          <div className="text-right">
            <div className="text-sm font-black">فروشگاه — آیتم‌های ویژه سرور</div>
            <div className="text-xs text-white/40">اسم RGB، پس‌زمینه طلایی، تاج، دختر انیمه‌ای و 4 آیتم دیگر — کلیک کن</div>
          </div>
        </div>
        <span className="px-3 py-1.5 rounded-full bg-[#D4AF37] text-black text-xs font-black">ورود به فروشگاه</span>
      </button>

      <div className="glass rounded-xl p-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src={asset("icon.png")} className="w-10 h-10 rounded-xl bg-black border border-white/5 object-contain"/>
          <div>
            <div className="text-xs font-bold">{last?.name || '—'}</div>
            <div className="text-[11px] text-white/40">{last?.shortLink} • {last?.players} / {last?.maxPlayers}</div>
          </div>
        </div>
        <div className="text-[11px] text-white/30">سرور برجسته</div>
      </div>

      <div className="flex items-center justify-between text-xs">
        <button className="px-4 py-2 rounded-lg bg-white/5 border border-white/10 btn-animate">ویرایشگر بازپخش</button>
        <span className="text-[#FF6B2B]">Ver. 100345</span>
      </div>
      {boostFor && <BoostModal server={boostFor} onClose={()=>setBoostFor(null)} onBoosted={(qty)=>{
        const st=useStore.getState() as any
        st.setServers(st.servers.map((x:any)=> x.id===boostFor.id ? {...x, boost:(x.boost||0)+qty} : x))
      }}/>}
    </div>
  )
}
