import { useState, useEffect, useRef, Component, type ReactNode } from 'react'
import { asset } from './lib/asset'
import { HashRouter, Routes, Route, useNavigate } from 'react-router-dom'
import TitleBar from './components/TitleBar'
import AnimatedBackground from './components/AnimatedBackground'
import Sidebar from './components/Sidebar'
import Dashboard from './pages/Dashboard'
import Servers from './pages/Servers'
import DirectConnect from './pages/DirectConnect'
import Settings from './pages/Settings'
import About from './pages/About'
import Favorites from './pages/Favorites'
import Auth from './pages/auth/Auth'
import Shop from './pages/Shop'
import Profile from './pages/Profile'
import ServerDetail from './pages/ServerDetail'
import Leaderboard from './pages/Leaderboard'
import Tickets from './pages/Tickets'
import Referral from './pages/Referral'
import WelcomePopup from './components/WelcomePopup'
import SplashScreen from './components/SplashScreen'
import Onboarding from './components/Onboarding'
import { I18nProvider, useI18n } from './lib/i18n'
import { useStore } from './lib/store'
import { AMBIENT_TRACKS } from './lib/ambient-tracks'
import { apiFetch } from './lib/api'
import { AlertCircle, CheckCircle2, Gamepad2, Loader2, Wifi } from 'lucide-react'

// بنر بن — اگر اکانت بن‌شده باشد، کاربر را با دلیل خبر می‌کند
function BanGuard(){
  const [ban,setBan]=useState<any>(null)
  useEffect(()=>{
    const tok=localStorage.getItem('stark_token')
    if(!tok) return
    apiFetch('/api/me',{headers:{Authorization:`Bearer ${tok}`}}).then(async r=>{
      if(r.status===403){ const j=await r.json(); if(j.banned) setBan(j) }
    }).catch(()=>{})
  },[])
  if(!ban) return null
  return (
    <div className="fixed top-0 inset-x-0 z-[60] bg-red-600/95 text-white text-center py-2 text-sm font-bold px-4">
      ⛔ {ban.error} {ban.reason? `— ${ban.reason}`:''} {ban.until? `(${new Date(ban.until).toLocaleString('fa-IR')})`:''}
    </div>
  )
}

// سینک لیست سرورها با مستر — هر ۳۰ ثانیه + در بوت
function ServerListSync(){
  useEffect(()=>{
    let stop = false
    const pull = async ()=>{
      try{
        const r = await apiFetch('/api/servers')
        const j = await r.json()
        if(stop || !Array.isArray(j.servers)) return
        const st = useStore.getState()
        // مپ براساس آی‌پی:پورت — علاقه‌مندی/رای محفوظ می‌ماند
        const fresh = j.servers.map((s:any)=>{
          const old = st.servers.find((x:any)=> `${x.ip}:${x.port}` === `${s.ip}:${s.port}`)
          return {
            ...old, id: s.id, name: s.name, ip: s.ip, port: String(s.port),
            players: s.players, maxPlayers: s.maxPlayers, gamemode: s.gamemode,
            language: s.language, version: s.version, boost: s.boost, shortLink: s.shortLink,
            logo: s.logo, banner: s.banner, ping: old?.ping ?? 0,
            rgbName: s.rgbName, goldBg: s.goldBg, crown: s.crown, animeGirl: s.animeGirl,
            blinkingConnect: s.blinkingConnect, blinkingLogo: s.blinkingLogo, heart: s.heart,
            goldenPlayers: s.goldenPlayers, votesUp: s.votesUp, votesDown: s.votesDown,
            onlinePlayers: s.onlinePlayers,
            owner: s.owner, developer: s.developer, description: s.description,
            resources: s.resources, resourceCount: s.resourceCount,
            scripts: Array.isArray(s.resources) ? s.resources : old?.scripts,
            online: s.online !== false, status: s.status || (s.online === false ? 'offline' : 'online'), lastSeenAt: s.lastSeenAt,
          }
        })
        st.setServers(fresh)
      }catch{}
    }
    pull()
    const iv = setInterval(pull, 30_000)
    return ()=>{ stop = true; clearInterval(iv) }
  },[])
  return null
}

// gt:// deep-link router (gt://connect/host:port)
function DeepLinkRouter(){
  const navigate = useNavigate()
  useEffect(()=>{
    const st = (window as any).gtmp
    if(st?.onDeepLink){
      st.onDeepLink((t: { host: string, port: string })=>{
        useStore.getState().setPendingConnect({ ip: t.host, port: t.port })
        navigate('/direct')
      })
    }
  },[navigate])
  return null
}

// auto-update checker — master.gtmp.ir/api/launcher/version
function semverGt(a: string, b: string){
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number)
  for(let i=0;i<3;i++){ if((pa[i]||0) > (pb[i]||0)) return true; if((pa[i]||0) < (pb[i]||0)) return false }
  return false
}
function UpdateChecker(){
  const { t } = useI18n()
  const [upd, setUpd] = useState<{version:string, url:string} | null>(null)
  useEffect(()=>{
    ;(async ()=>{
      try{
        const r = await apiFetch('/api/launcher/version')
        const j = await r.json()
        const local = await ((window as any).gtmp?.getVersion?.() ?? '1.0.0')
        if(j?.version && semverGt(j.version, local)) setUpd(j)
      }catch{}
    })()
  },[])
  if(!upd) return null
  return (
    <div className="fixed bottom-4 left-4 z-50 glass rounded-xl px-4 py-3 flex items-center gap-3 border border-[#D4AF37]/30 shadow-gold">
      <span className="text-sm">🚀 {t('update.new')} <b>{upd.version}</b></span>
      <button onClick={()=> (window as any).gtmp ? window.open(upd.url,'_blank') : location.href=upd.url}
        className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black text-xs font-bold">{t('update.download')}</button>
    </div>
  )
}

// 🎵 موزیک آمبیانت — هر بار اجرای لانچر یک قطعه تصادفی از ۲۰ قطعه اختصاصی GT
function GlobalAmbient(){
  const ref = useRef<HTMLAudioElement>(null)
  useEffect(()=>{
    const a = ref.current
    if(!a) return
    // انتخاب رندوم قطعه (هر ورود به لانچر متفاوت)
    const track = AMBIENT_TRACKS[Math.floor(Math.random()*AMBIENT_TRACKS.length)]
    a.src = `ambient/${track.file}`
    a.loop = true
    a.volume = 0
    let stopped = false
    const targetVol = ()=> localStorage.getItem('stark_music') === 'off' ? 0 : 0.18
    const fade=(to:number, ms=1600)=>{
      const v0 = a.volume, t0 = performance.now()
      const step=(t:number)=>{ if(stopped) return; const k=Math.min(1,(t-t0)/ms); a.volume = v0+(to-v0)*k; if(k<1) requestAnimationFrame(step) }
      requestAnimationFrame(step)
    }
    const tryPlay=()=>{ a.play().then(()=> fade(targetVol())).catch(()=>{}) }
    const onFirst=()=>{ tryPlay(); document.removeEventListener('click', onFirst); document.removeEventListener('keydown', onFirst) }
    document.addEventListener('click', onFirst); document.addEventListener('keydown', onFirst)
    tryPlay()
    const onEnter=()=> fade(0, 700)
    // تغییر از تنظیمات (روشن/خاموش) — همان لحظه اعمال می‌شود
    const onMusicToggle=()=>{ fade(targetVol(), 900) }
    window.addEventListener('stark:enterGame' as any, onEnter)
    window.addEventListener('stark:musicToggle' as any, onMusicToggle)
    return()=>{ stopped=true; document.removeEventListener('click', onFirst); document.removeEventListener('keydown', onFirst); window.removeEventListener('stark:enterGame' as any, onEnter); window.removeEventListener('stark:musicToggle' as any, onMusicToggle) }
  },[])
  return <audio ref={ref} preload="auto" style={{display:'none'}}/>
}

// وضعیت زنده اتصال — وضعیت واقعی Native Client/GTA/handshake را به‌صورت مرحله‌ای نشان می‌دهد.
function ConnectStatusToast(){
  const [s, setS] = useState<{ stage: string, text: string, percent?: number } | null>(null)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const setConnecting = useStore(st => st.setConnecting)
  const timer = useRef<number | undefined>(undefined)

  useEffect(()=>{
    const g = (window as any).gtmp
    if(!g?.onConnectStatus) return
    g.onConnectStatus((st: { stage: string, text: string, percent?: number })=>{
      setS(st)
      setStartedAt(st.stage === 'launching' ? Date.now() : now => now ?? Date.now())
      setConnecting(st.stage !== 'error' && st.stage !== 'ok')
      window.clearTimeout(timer.current)
      if(st.stage === 'error' || st.stage === 'ok'){
        timer.current = window.setTimeout(()=>{
          setS(null)
          setStartedAt(null)
          setConnecting(false)
        }, 15000)
      }
    })
    return ()=> window.clearTimeout(timer.current)
  },[setConnecting])

  useEffect(()=>{
    if(!s || s.stage === 'error' || s.stage === 'ok') return
    const iv = window.setInterval(()=> setElapsed(startedAt ? Date.now() - startedAt : 0), 500)
    return ()=> window.clearInterval(iv)
  },[s, startedAt])

  if(!s) return null
  const terminal = s.stage === 'error' || s.stage === 'ok'
  const percent = Math.max(5, Math.min(100, s.percent ?? (s.stage === 'launching' ? 30 : s.stage === 'connecting' ? 65 : s.stage === 'ok' ? 100 : 5)))
  const seconds = Math.floor(elapsed / 1000)
  const steps = [
    { label: 'بررسی مسیر و فایل‌های GTA V', done: percent >= 20 },
    { label: 'اجرای Native Client', done: percent >= 35 },
    { label: 'اجرای GTA V', done: percent >= 60 },
    { label: 'اتصال و handshake با سرور', done: percent >= 100 },
  ]
  const colors = s.stage === 'error'
    ? 'border-red-400/40 bg-[#241018]/98'
    : s.stage === 'ok'
      ? 'border-emerald-400/40 bg-[#0B261D]/98'
      : 'border-[#D4AF37]/35 bg-[#11162A]/98'
  return (
    <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[70] w-[min(620px,calc(100vw-2rem))] rounded-2xl border p-5 text-white shadow-2xl backdrop-blur-xl" dir="rtl">
      <div className={`absolute inset-x-0 top-0 h-1 rounded-t-2xl ${s.stage === 'error' ? 'bg-red-400' : s.stage === 'ok' ? 'bg-emerald-400' : 'bg-[#FFD86B]'}`} />
      <div className="flex items-start gap-3">
        <div className="mt-0.5 shrink-0">
          {s.stage === 'error' ? <AlertCircle className="h-6 w-6 text-red-300"/> : s.stage === 'ok' ? <CheckCircle2 className="h-6 w-6 text-emerald-300"/> : <Loader2 className="h-6 w-6 animate-spin text-[#FFD86B]"/>}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <div className="font-black">{s.stage === 'error' ? 'اتصال ناموفق بود' : s.stage === 'ok' ? 'ورود موفق' : 'در حال ورود به سرور'}</div>
            <div className="text-[11px] text-white/45 tabular-nums">{terminal ? '' : `${seconds} ثانیه`}</div>
          </div>
          <div className="mt-1 text-sm text-white/75 leading-6">{s.text}</div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/40">
            <div className={`h-full rounded-full transition-all duration-700 ${s.stage === 'error' ? 'bg-red-400' : s.stage === 'ok' ? 'bg-emerald-400' : 'bg-gradient-to-l from-[#FFD86B] to-[#D4AF37]'}`} style={{width: `${percent}%`}} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-[11px] text-white/65">
            {steps.map((step, index) => <div key={step.label} className={`flex items-center gap-1.5 ${step.done ? 'text-emerald-300' : index === 0 ? 'text-white/75' : 'text-white/35'}`}>
              {step.done ? <CheckCircle2 className="h-3.5 w-3.5"/> : index === 2 ? <Gamepad2 className="h-3.5 w-3.5"/> : index === 3 ? <Wifi className="h-3.5 w-3.5"/> : <span className="h-3.5 w-3.5 rounded-full border border-current"/>}
              <span>{step.label}</span>
            </div>)}
          </div>
        </div>
      </div>
    </div>
  )
}

function PlaytimeHeartbeat(){
  useEffect(()=>{
    const mobile=localStorage.getItem('stark_mobile'); const name=localStorage.getItem('stark_name')
    if(!mobile) return
    // capture referral code from URL ?r=GT-xxx
    const hash = window.location.hash || window.location.search
    const m = hash.match(/r=(GT-[A-Za-z0-9-]+)/)
    if(m && !localStorage.getItem('stark_referral_used')){
      fetch('/api/referral/use',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ newMobile: mobile, code: m[1] })}).then(()=> localStorage.setItem('stark_referral_used', m[1])).catch(()=>{})
    }
    const iv=setInterval(()=>{
      fetch('/api/leaderboard/heartbeat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ mobile, name, minutes:1 })}).catch(()=>{})
      fetch('/api/referral/heartbeat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ mobile, minutes:1 })}).catch(()=>{})
    }, 60000)
    return()=> clearInterval(iv)
  },[])
  return null
}

function ShortLinkMigration(){
  useEffect(()=>{
    try{
      const raw=localStorage.getItem('gtmp-storage')
      if(raw && raw.includes('s.gtmp.ir/heta')){
        localStorage.setItem('gtmp-storage', raw.replaceAll('s.gtmp.ir/heta','s.gtmp.ir/Stark'))
        location.reload()
      }
    }catch{}
  },[])
  return null
}

class ErrorBoundary extends Component<{children: ReactNode}, {err: string | null}> {
  state = { err: null as string | null }
  static getDerivedStateFromError(e: Error){ return { err: e.message } }
  componentDidCatch(e: Error){ console.error(e) }
  render(){
    if(this.state.err) return <div style={{padding:24,color:'#FFD86B',background:'#05070E',height:'100vh'}}>خطای لانچر: {this.state.err}</div>
    return this.props.children
  }
}

export default function App(){
  const [open, setOpen] = useState(false)
  const [splash, setSplash] = useState(true)
  const [onboard, setOnboard] = useState(() => {
    try {
      return !localStorage.getItem('stark_onboarded')
    } catch { return true }
  })
  return (
    <ErrorBoundary>
    <I18nProvider>
    <HashRouter>
      {splash && <SplashScreen onDone={() => setSplash(false)} />}
      {!splash && onboard && <Onboarding onDone={() => setOnboard(false)} />}
      <AnimatedBackground/>
      <GlobalAmbient/>
      <ConnectStatusToast/>
      <PlaytimeHeartbeat/>
      <ShortLinkMigration/>
      <WelcomePopup/>
      <div className="h-screen flex flex-col bg-[#05070E] relative">
        <div className="absolute inset-0">
          <img src={asset("bg-palm.jpg")} className="w-full h-full object-cover opacity-30"/>
          <div className="absolute inset-0 bg-gradient-to-b from-[#05070E]/60 via-[#05070E]/40 to-[#05070E]/90"/>
        </div>
        <div className="relative z-10 flex flex-col h-screen">
          <TitleBar onMenu={()=>setOpen(v=>!v)} />
          <div className="flex-1 flex overflow-hidden relative">
            {open && <div className="absolute inset-0 bg-black/50 backdrop-blur-sm z-20" onClick={()=>setOpen(false)} />}
            <div className={`absolute inset-y-0 left-0 z-30 transition-transform duration-300 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
              <div className="h-full overflow-auto" onClick={()=>setOpen(false)}>
                <Sidebar />
              </div>
            </div>
            <main className="flex-1 overflow-auto p-4 lg:p-6">
              <DeepLinkRouter />
      <BanGuard />
      <ServerListSync />
      <Routes>
                <Route path="/" element={<Dashboard/>} />
                <Route path="/servers" element={<Servers/>} />
                <Route path="/direct" element={<DirectConnect/>} />
                <Route path="/favorites" element={<Favorites/>} />
                <Route path="/shop" element={<Shop/>} />
                <Route path="/profile" element={<Profile/>} />
                <Route path="/servers/:id" element={<ServerDetail/>} />
                <Route path="/leaderboard" element={<Leaderboard/>} />
                <Route path="/tickets" element={<Tickets/>} />
                <Route path="/referral" element={<Referral/>} />
                <Route path="/settings" element={<Settings/>} />
                <Route path="/about" element={<About/>} />
                <Route path="/auth" element={<Auth/>} />
              </Routes>
      <UpdateChecker />
            </main>
          </div>
          <div className="h-6 flex items-center justify-between px-3 text-[11px] text-white/25 border-t border-white/5 bg-black/40 backdrop-blur">
            <span>© 2026 GT • GTMP • ساخته شده توسط <a href="https://amirazadegan.ir" target="_blank" className="text-[#D4AF37] hover:underline">امیرحسین آزادگان</a> — amirazadegan.ir</span>
            <span className="hidden md:inline">StarkGuard • نسخه ۳.۰.۳ • تمام‌صفحه</span>
          </div>
        </div>
      </div>
    </HashRouter>
    </I18nProvider>
    </ErrorBoundary>
  )
}
