import { apiFetch } from '../lib/api'
import { useParams, useNavigate } from 'react-router-dom'
import { useStore } from '../lib/store'
import { Shield, Users, Heart, Copy, Play, ThumbsUp, ThumbsDown, MessageCircle, Send, Loader2 } from 'lucide-react'
import { useState, useEffect } from 'react'
import { asset } from '../lib/asset'

export default function ServerDetail(){
  const { id } = useParams()
  const navigate = useNavigate()
  const { servers, setServers, connecting, setConnecting } = useStore()
  const server = servers.find(s=> s.id===id)
  const [connToast,setConnToast]=useState<string | null>(null)
  const [comments,setComments]=useState<any[]>([])
  const [text,setText]=useState('')
  const [pros,setPros]=useState('')
  const [cons,setCons]=useState('')
  const [cmsg,setCmsg]=useState('')
  const loadComments=()=> fetch(`/api/comments/${id}`).then(r=>r.json()).then(d=> setComments(d.comments||[])).catch(()=>{})
  useEffect(()=>{ loadComments() },[id])
  const postComment=async()=>{
    const mobile=localStorage.getItem('stark_mobile')||''
    const author=localStorage.getItem('stark_name')||'کاربر'
    if(!mobile) return setCmsg('باید لاگین کنی')
    const r=await fetch(`/api/comments/${id}`,{method:'POST',headers:{'Content-Type':'application/json', Authorization:`Bearer ${localStorage.getItem('stark_token')||''}`},body:JSON.stringify({ text, strengths:pros, weaknesses:cons, author, mobile })})
    const j=await r.json()
    if(!r.ok) return setCmsg(j.error)
    setText(''); setPros(''); setCons(''); setCmsg('✓ ثبت شد'); loadComments()
  }
  if(!server) return <div className="text-sm text-white/40">سرور یافت نشد</div>

  const players = Array.isArray((server as any).onlinePlayers) && (server as any).onlinePlayers.length
    ? (server as any).onlinePlayers.map((p:any)=>({ name: p.name||('#'+p.id), verified:false, ping: 0 }))
    : []

  // اتصال واقعی — مسیر launch:connect الکترون
  // (قبل از این خط، اینجا فقط یک صفحه دانلود ساختگی بود و connect هرگز صدا زده نمی‌شد → «هیچ اتفاقی نمی‌افتاد»)
  const handleConnect=async()=>{
    if(server.online === false) { setConnToast('این سرور آفلاین است.'); return }
    if(connecting){ setConnToast('یک اتصال دیگر در حال اجراست؛ لطفاً دوباره کلیک نکن.'); return }
    setConnecting(true)
    const st = (useStore.getState() as any).settings
    window.dispatchEvent(new CustomEvent('stark:enterGame'))
    // bale welcome (همان مسیر صفحه لیست سرورها)
    try{
      const mobile=localStorage.getItem('stark_mobile')||'', name=localStorage.getItem('stark_name')||'کاربر', ip=localStorage.getItem('stark_ip')||''
      await apiFetch('/api/auth/bale-welcome',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ mobile, name, ip, serverName: server.name })})
    }catch{}
    try{
      if ((window as any).gtmp) {
        const res = await (window as any).gtmp.connect({ ip: server.ip, port: String(server.port), gtaPath: st.gtaPath, txdPoolSize: st.txdPoolSize, starkGuard: st.starkGuard !== false })
        setConnToast(res.success ? `✓ ${res.message}` : `✗ ${res.error}`)
        if(!res.success) setConnecting(false)
      } else {
        setConnecting(false)
        setConnToast('Native Client در این محیط پیدا نشد.')
      }
    }catch(error: any){
      setConnecting(false)
      setConnToast(`✗ اجرای اتصال ناموفق بود: ${error?.message || 'خطای ناشناخته'}`)
    }
    setTimeout(()=> setConnToast(null), 5000)
  }

  return (
    <div className="space-y-4 max-w-[880px] mx-auto">
      {connToast && <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[560px] px-4 py-3 rounded-xl text-sm border shadow-2xl backdrop-blur ${connToast.startsWith('✓') ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300' : 'bg-red-500/15 border-red-400/30 text-red-300'}`}>{connToast}</div>}
      <button onClick={()=>navigate(-1)} className="text-xs text-white/40 hover:text-white">← بازگشت</button>
      <div className="relative overflow-hidden rounded-2xl border border-white/5 bg-[#0B0F1E] p-6">
        <img src={asset("bg-palm.jpg")} className="absolute inset-0 w-full h-full object-cover opacity-20"/>
        <div className="relative flex gap-4">
          <img src={server.logo || server.banner || asset("icon.png")} className={`w-20 h-20 rounded-2xl bg-black border border-white/10 object-cover ${server.blinkingLogo?'animate-pulse shadow-[0_0_20px_rgba(212,175,55,0.5)]':''}`}/>
          <div>
            <div className={`text-xl font-black ${server.rgbName ? 'bg-gradient-to-r from-red-500 via-yellow-400 via-green-400 via-cyan-400 to-purple-500 bg-clip-text text-transparent' : ''}`}>{server.crown?'👑 ':''}{server.name}{server.heart?' ❤️':''}</div>
            <div className="text-xs text-white/50 mt-1">{server.shortLink} • {server.gamemode} • مالک: {server.owner||'نامشخص'} • دولوپر: {server.developer||'نامشخص'}</div>
            <div className={`inline-flex items-center gap-1 text-[11px] mt-2 px-2 py-1 rounded-full border ${server.online !== false ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20' : 'bg-white/5 text-white/40 border-white/10'}`}><span className={`w-1.5 h-1.5 rounded-full ${server.online !== false ? 'bg-emerald-400' : 'bg-white/30'}`}/>{server.online !== false ? 'آنلاین' : 'آفلاین'}</div>
            <div className="text-xs text-white/40 mt-2 max-w-[600px]">{server.description}</div>
            <div className="flex items-center gap-2 mt-3">
              <button disabled={server.online === false || connecting} onClick={handleConnect} className={`px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-black flex items-center gap-2 disabled:opacity-30 disabled:cursor-not-allowed ${server.blinkingConnect?'animate-pulse':''}`}>{connecting ? <Loader2 className="w-4 h-4 animate-spin"/> : <Play className="w-4 h-4 fill-black"/>} {server.online === false ? 'آفلاین' : connecting ? 'در حال ورود…' : 'اتصال'}</button>
              <span className="text-xs px-2 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/20 flex items-center gap-1"><Shield className="w-3 h-3"/> StarkGuard</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="glass rounded-2xl p-4">
          <div className="font-bold text-sm flex items-center gap-2"><Users className="w-4 h-4"/> لیست پلیرها ({server.players}/{server.maxPlayers})</div>
          <div className="mt-3 space-y-1 max-h-[260px] overflow-auto">
            {players.map((p: {name:string, verified:boolean, ping:number})=>(
              <div key={p.name} className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs ${p.verified ? 'bg-[#0EA5E9]/10 border border-[#0EA5E9]/20 text-[#38BDF8]' : 'bg-white/5'}`}>
                <span className="flex items-center gap-2">{p.name} {p.verified && <span className="w-4 h-4 rounded-full bg-yellow-400 text-black grid place-items-center text-[10px]">✓</span>}</span>
                <span className="text-white/40">{p.ping} ms</span>
              </div>
            ))}
          </div>
          <div className="text-[11px] text-white/30 mt-2">آبی‌ها: کسانی که از پروفایل سن/محل تولد را پر کرده و تیک زرد گرفته‌اند</div>
        </div>

        <div className="glass rounded-2xl p-4">
          <div className="font-bold text-sm">اسکریپت‌ها</div>
          <div className="flex flex-wrap gap-2 mt-3">
            {(server.scripts||[]).map(sc=> <span key={sc} className="px-2 py-1 rounded-full bg-white/5 border border-white/10 text-xs">{sc}</span>)}
          </div>
          <div className="font-bold text-sm mt-6">امتیاز</div>
          <div className="flex items-center gap-3 mt-2">
            <button onClick={async()=>{
              const tok=localStorage.getItem('stark_token')||''
              const r=await apiFetch(`/api/servers/${server.id}/vote`,{method:'POST',headers:{'Content-Type':'application/json', Authorization:`Bearer ${tok}`},body:JSON.stringify({dir:'up'})})
              const j=await r.json()
              if(!r.ok) return setCmsg(j.error||'رای ثبت نشد')
              setServers(servers.map(x=> x.id===server.id ? {...x, votesUp:j.up, votesDown:j.down}:x))
            }} className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/20 text-xs"><ThumbsUp className="w-3 h-3"/> مثبت {server.votesUp||0}</button>
            <button onClick={async()=>{
              const tok=localStorage.getItem('stark_token')||''
              const r=await apiFetch(`/api/servers/${server.id}/vote`,{method:'POST',headers:{'Content-Type':'application/json', Authorization:`Bearer ${tok}`},body:JSON.stringify({dir:'down'})})
              const j=await r.json()
              if(!r.ok) return setCmsg(j.error||'رای ثبت نشد')
              setServers(servers.map(x=> x.id===server.id ? {...x, votesUp:j.up, votesDown:j.down}:x))
            }} className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-red-500/15 text-red-300 border border-red-500/20 text-xs"><ThumbsDown className="w-3 h-3"/> منفی {server.votesDown||0}</button>
          </div>
        </div>
      </div>

      <div className="glass rounded-2xl p-4">
        <div className="font-bold text-sm flex items-center gap-2"><MessageCircle className="w-4 h-4"/> نظرات — {comments.length}</div>
        <div className="mt-4 space-y-3">
          <textarea value={text} onChange={e=>setText(e.target.value)} placeholder="نظرت رو بنویس... (فحش انگلیسی/فارسی/فینگلیش خودکار حذف می‌شود)" className="w-full px-3 py-2 rounded-xl bg-[#0B0F1E] border border-white/10 text-xs min-h-[60px]"/>
          <div className="grid md:grid-cols-2 gap-3">
            <input value={pros} onChange={e=>setPros(e.target.value)} placeholder="نقاط قوت (مثلاً اقتصاد خوب)" className="px-3 py-2 rounded-xl bg-[#0B0F1E] border border-emerald-500/20 text-xs"/>
            <input value={cons} onChange={e=>setCons(e.target.value)} placeholder="نقاط ضعف (مثلاً لگ)" className="px-3 py-2 rounded-xl bg-[#0B0F1E] border border-red-500/20 text-xs"/>
          </div>
          <button onClick={postComment} className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-bold text-xs flex items-center gap-1"><Send className="w-3 h-3"/> ارسال نظر</button>
          {cmsg && <div className="text-xs p-2 rounded-lg bg-white/5 border border-white/10">{cmsg}</div>}
        </div>
        <div className="mt-6 space-y-2 max-h-[320px] overflow-auto">
          {comments.map((c:any)=>(
            <div key={c.id} className="p-3 rounded-xl bg-black/20 border border-white/5">
              <div className="flex items-center gap-2"><span className="font-bold text-xs">{c.author}</span><span className="text-[11px] text-white/30">{new Date(c.at).toLocaleString('fa-IR')}</span></div>
              <div className="text-xs mt-1 leading-6">{c.text}</div>
              {(c.strengths || c.weaknesses) && <div className="grid grid-cols-2 gap-2 mt-2 text-[11px]"><div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20"><b>قوت:</b> {c.strengths||'-'}</div><div className="p-2 rounded-lg bg-red-500/10 border border-red-500/20"><b>ضعف:</b> {c.weaknesses||'-'}</div></div>}
            </div>
          ))}
          {comments.length===0 && <div className="text-xs text-white/30 text-center py-6">هنوز نظری نیست — اولین نظر رو تو بذار</div>}
        </div>
      </div>
    </div>
  )
}
