import { useState, useEffect } from 'react'

const DEFAULT_ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL || ''

export default function App(){
  const [token,setToken]=useState(localStorage.getItem('stark_token')||'')
  const [email,setEmail]=useState(DEFAULT_ADMIN_EMAIL)
  const [pwd,setPwd]=useState('')
  const [err,setErr]=useState('')
  const [stats,setStats]=useState<any>(null)
  const [logs,setLogs]=useState<any[]>([])
  const [accounts,setAccounts]=useState<any[]>([])
  const [servers,setServers]=useState<any[]>([])
  const [shopLogs,setShopLogs]=useState<any[]>([])
  const [bans,setBans]=useState<any[]>([])
  const [banAudit,setBanAudit]=useState<any[]>([])
  const [banMobile,setBanMobile]=useState('')
  const [banReason,setBanReason]=useState('')
  const [banDays,setBanDays]=useState('')
  const [banDevice,setBanDevice]=useState(true)
  const [banMsg,setBanMsg]=useState('')

  const login=async()=>{
    setErr('')
    const r=await fetch(`/api/admin/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:pwd})})
    const j=await r.json()
    if(!r.ok) return setErr(j.error||'خطا')
    localStorage.setItem('stark_token', j.token)
    setToken(j.token)
  }
  useEffect(()=>{
    if(!token) return
    fetch(`/api/admin/stats`,{headers:{Authorization:`Bearer ${token}`}}).then(r=>r.json()).then(setStats).catch(()=>setErr('توکن نامعتبر'))
    fetch(`/api/auth/logs?limit=100`).then(r=>r.json()).then(d=>setLogs(d.logs||[])).catch(()=>{})
    fetch(`/api/auth/accounts`).then(r=>r.json()).then(d=>setAccounts(d.accounts||[])).catch(()=>{})
    fetch(`/api/servers`).then(r=>r.json()).then(d=>setServers(d.servers||[])).catch(()=>{})
    fetch(`/api/shop/logs`).then(r=>r.json()).then(d=>setShopLogs(d.logs||[])).catch(()=>{})
    fetch(`/api/boost/logs`).then(r=>r.json()).then(d=>setShopLogs(prev=>[...prev, ...(d.logs||[])] )).catch(()=>{})
    loadBans()
  },[token])

  const loadBans=()=>{
    fetch(`/api/admin/bans`,{headers:{Authorization:`Bearer ${token}`}}).then(r=>r.json()).then(d=>{ setBans(d.bans||[]); setBanAudit(d.audit||[]) }).catch(()=>{})
  }
  const doBan=async()=>{
    setBanMsg('')
    const r=await fetch('/api/admin/ban',{method:'POST',headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`},body:JSON.stringify({ mobile:banMobile, reason:banReason, days: Number(banDays)||0, banDevice })})
    const j=await r.json()
    if(!r.ok) return setBanMsg('✗ '+(j.error||'خطا'))
    setBanMsg(`✓ ${banMobile} بن شد`+(banDevice?' (+دستگاه)':'')+(Number(banDays)? ` تا ${banDays} روز`:' — دائمی'))
    setBanMobile(''); setBanReason(''); setBanDays(''); loadBans()
  }
  const doUnban=async(m:string)=>{
    await fetch('/api/admin/unban',{method:'POST',headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`},body:JSON.stringify({ mobile:m })})
    setBanMsg(`✓ ${m} آزاد شد`); loadBans()
  }

  if(!token) return (
    <div className="min-h-screen grid place-items-center p-4">
      <div className="glass rounded-2xl p-6 w-full max-w-[420px]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-black border border-white/10 grid place-items-center font-black text-[#D4AF37]">GT</div>
          <div><div className="font-black">GTMP Admin</div><div className="text-xs text-white/40">admin.gtmp.ir — فقط امیرحسین آزادگان</div></div>
        </div>
        <div className="mt-6 space-y-3">
          <input value={email} onChange={e=>setEmail(e.target.value)} placeholder="ایمیل" className="w-full px-3 py-2.5 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm"/>
          <input value={pwd} onChange={e=>setPwd(e.target.value)} type="password" placeholder="پسورد سخت" className="w-full px-3 py-2.5 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm"/>
          {err && <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg p-2">{err}</div>}
          <button onClick={login} className="w-full py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-black">ورود</button>
          <div className="text-[11px] text-white/30 text-center">ساخته شده توسط امیرحسین آزادگان — amirazadegan.ir</div>
        </div>
      </div>
    </div>
  )

  const setBoost=async(id:string, boost:number)=>{
    await fetch('/api/admin/boost/set',{method:'POST',headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`},body:JSON.stringify({ serverId:id, boost })})
    setServers(s=> s.map(x=> x.id===id? {...x, boost}:x))
  }
  const toggleShop=async(id:string, itemId:string, enabled:boolean)=>{
    await fetch('/api/admin/shop/set',{method:'POST',headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`},body:JSON.stringify({ serverId:id, itemId, enabled })})
    setServers(s=> s.map(x=> x.id===id? {...x, [itemId]:enabled} as any : x))
  }

  return (
    <div className="min-h-screen pb-8">
      <div className="h-12 flex items-center justify-between px-4 border-b border-white/5 bg-[#070A12]">
        <div className="font-black">GTMP <span className="text-[#D4AF37]">ADMIN</span> <span className="text-xs text-white/40 mr-2">admin.gtmp.ir</span></div>
        <button onClick={()=>{localStorage.removeItem('stark_token'); setToken('')}} className="text-xs px-3 py-1.5 rounded-full bg-white/5 border border-white/10">خروج</button>
      </div>
      <div className="p-4 grid md:grid-cols-3 gap-4 max-w-[1100px] mx-auto">
        <div className="glass rounded-2xl p-4"><div className="text-xs text-white/40">سرورها</div><div className="text-2xl font-black mt-1">{stats?.servers ?? servers.length}</div></div>
        <div className="glass rounded-2xl p-4"><div className="text-xs text-white/40">پلیر آنلاین</div><div className="text-2xl font-black mt-1">{stats?.players ?? '-'}</div></div>
        <div className="glass rounded-2xl p-4"><div className="text-xs text-white/40">لایسنس‌ها</div><div className="text-2xl font-black mt-1">{stats?.licenses ?? '-'}</div></div>

        <div className="glass rounded-2xl p-4 md:col-span-3">
          <div className="font-bold text-sm">مدیریت بوست و آیتم‌ها — نظارت کامل</div>
          <div className="overflow-auto mt-3">
            <table className="w-full text-xs"><thead><tr className="text-white/40 text-right"><th>سرور</th><th>بوست</th><th>آیتم‌ها</th></tr></thead><tbody>
              {servers.map(s=>(
                <tr key={s.id} className="border-t border-white/5">
                  <td className="py-2">{s.name} <span className="text-white/30">({s.shortLink})</span></td>
                  <td><div className="flex items-center gap-1"><input type="number" defaultValue={s.boost||0} onBlur={e=> setBoost(s.id, Number(e.target.value))} className="w-20 px-2 py-1 rounded bg-black/20 border border-white/10 text-xs"/><span className="text-white/40">{s.boost}</span></div></td>
                  <td className="flex flex-wrap gap-1 py-1">
                    {['rgbName','goldBg','crown','animeGirl','blinkingConnect','blinkingLogo','heart','goldenPlayers'].map(item=>(
                      <label key={item} className="flex items-center gap-1 px-2 py-1 rounded-full border text-[11px] cursor-pointer" style={{background: (s as any)[item] ? 'rgba(212,175,55,0.15)':'rgba(255,255,255,0.04)', borderColor: (s as any)[item] ? 'rgba(212,175,55,0.3)':'rgba(255,255,255,0.08)'}}>
                        <input type="checkbox" checked={!!(s as any)[item]} onChange={e=> toggleShop(s.id,item,e.target.checked)} className="w-3 h-3"/>
                        {item}
                      </label>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody></table>
          </div>
        </div>

        <div className="glass rounded-2xl p-4 md:col-span-3">
          <div className="font-bold text-sm">اکانت‌های فعال — {accounts.length} نفر</div>
          <div className="overflow-auto mt-3 max-h-[220px]">
            <table className="w-full text-xs"><thead><tr className="text-white/40 text-right"><th className="py-1">نام</th><th>موبایل</th><th>آی‌پی</th><th>ورودها</th><th>ساخت</th></tr></thead><tbody>{accounts.map((a:any)=><tr key={a.mobile} className="border-t border-white/5"><td className="py-1">{a.name}</td><td dir="ltr">{a.mobile}</td><td dir="ltr">{a.ip}</td><td>{a.logins}</td><td>{new Date(a.createdAt).toLocaleDateString('fa-IR')}</td></tr>)}{accounts.length===0 && <tr><td colSpan={5} className="text-center text-white/30 py-4">هنوز اکانتی نیست</td></tr>}</tbody></table>
          </div>
        </div>
        <div className="glass rounded-2xl p-4 md:col-span-3 border border-red-500/15">
          <div className="font-bold text-sm flex items-center gap-2">⛔ بن دستی کاربران <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-500/15 text-red-300 border border-red-500/25">{bans.filter((b:any)=>!b.expired).length} فعال</span></div>
          <div className="text-[11px] text-white/40 mt-1">بن کامل از لانچر: شماره + شناسه دستگاه (شماره جدید همان گوشی هم بسته می‌شود) — قابل دورزدن نیست، فقط ادمین می‌تواند آزاد کند</div>
          <div className="grid md:grid-cols-[1fr_1fr_100px_auto] gap-2 mt-3">
            <input value={banMobile} onChange={e=>setBanMobile(e.target.value)} placeholder="شماره 09xxxxxxxxx" dir="ltr" className="px-3 py-2 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm"/>
            <input value={banReason} onChange={e=>setBanReason(e.target.value)} placeholder="دلیل بن (به کاربر نشان داده می‌شود)" className="px-3 py-2 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm"/>
            <input value={banDays} onChange={e=>setBanDays(e.target.value)} placeholder="روز (خالی=دائمی)" dir="ltr" className="px-3 py-2 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm"/>
            <button onClick={doBan} className="px-5 py-2 rounded-xl bg-gradient-to-r from-red-500 to-red-600 text-white font-black text-sm">بن کن</button>
          </div>
          <label className="flex items-center gap-2 mt-2 text-xs cursor-pointer"><input type="checkbox" checked={banDevice} onChange={e=>setBanDevice(e.target.checked)} className="w-3.5 h-3.5"/> بن دستگاه هم فعال باشد (توصیه می‌شود — ضد تعویض شماره)</label>
          {banMsg && <div className="mt-2 text-xs p-2 rounded-lg bg-white/5 border border-white/10">{banMsg}</div>}
          <div className="overflow-auto mt-3 max-h-[200px]">
            <table className="w-full text-xs"><thead><tr className="text-white/40 text-right"><th className="py-1">شماره</th><th>دلیل</th><th>نوع</th><th>توسط</th><th>زمان</th><th></th></tr></thead><tbody>
              {bans.map((b:any)=><tr key={b.mobile} className={`border-t border-white/5 ${b.expired?'opacity-40':''}`}>
                <td className="py-1" dir="ltr">{b.mobile}</td><td>{b.reason}</td>
                <td>{b.until? `تا ${new Date(b.until).toLocaleDateString('fa-IR')}` : 'دائمی'} {b.devices?.length? <span className="text-red-300">+دستگاه</span>:''} {b.expired&&'(منقضی)'}</td>
                <td>{b.bannedBy}</td><td>{new Date(b.at).toLocaleString('fa-IR')}</td>
                <td><button onClick={()=>doUnban(b.mobile)} className="px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 font-bold">آن‌بن</button></td>
              </tr>)}
              {bans.length===0 && <tr><td colSpan={6} className="text-center text-white/30 py-4">بن فعالی نیست</td></tr>}
            </tbody></table>
          </div>
          {banAudit.length>0 && <div className="mt-2 text-[10px] text-white/30">ممیزی: {banAudit.slice(0,5).map((a:any)=>`${a.type} ${a.mobile} توسط ${a.by}`).join(' • ')}</div>}
        </div>

        <div className="glass rounded-2xl p-4 md:col-span-3">
          <div className="font-bold text-sm">لاگ ورودها و خریدها</div>
          <div className="overflow-auto mt-3 max-h-[260px]">
            <table className="w-full text-xs"><thead><tr className="text-white/40 text-right"><th>نوع</th><th>موبایل</th><th>جزئیات</th><th>زمان</th></tr></thead><tbody>
              {[...logs, ...shopLogs].sort((a,b)=> b.at - a.at).slice(0,80).map((l:any,i:number)=><tr key={i} className="border-t border-white/5"><td><span className="px-1.5 py-0.5 rounded text-[10px] bg-white/5">{l.type}</span></td><td dir="ltr">{l.mobile||'-'}</td><td>{l.name||l.serverId||l.itemId||l.itemIds?.join(',')||'-'} {l.serverName? `— ${l.serverName}`:''}</td><td>{new Date(l.at).toLocaleString('fa-IR')}</td></tr>)}
            </tbody></table>
          </div>
        </div>
      </div>
    </div>
  )
}
