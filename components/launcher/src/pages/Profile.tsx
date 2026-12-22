import { apiFetch } from '../lib/api'
import { useState, useEffect } from 'react'
import { useStore } from '../lib/store'
import { useI18n } from '../lib/i18n'
import { UserPlus, UserMinus, Gamepad2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export default function Profile(){
  const [name,setName]=useState(localStorage.getItem('stark_name')||'')
  const [mobile]=useState(localStorage.getItem('stark_mobile')||'')
  const [age,setAge]=useState(localStorage.getItem('stark_age')||'')
  const [birth,setBirth]=useState(localStorage.getItem('stark_birth')||'')
  const [msg,setMsg]=useState('')
  const { servers, setServers } = useStore()
  const [purchased,setPurchased]=useState<Record<string,string[]>>({})
  const [refCode,setRefCode]=useState('')
  const [refLink,setRefLink]=useState('')
  const [refCredits,setRefCredits]=useState(0)
  const [referrals,setReferrals]=useState<any[]>([])
  const [leader,setLeader]=useState<any[]>([])
  const [me,setMe]=useState<any>(null)
  const [friends,setFriends]=useState<any[]>([])
  const [friendMobile,setFriendMobile]=useState('')
  const [friendMsg,setFriendMsg]=useState('')
  const { t } = useI18n()
  const navigate = useNavigate()

  const loadFriends=()=>{
    apiFetch('/api/friends',{headers:{ Authorization:`Bearer ${localStorage.getItem('stark_token')||''}` }})
      .then(r=>r.json()).then(d=> setFriends(d.friends||[])).catch(()=>{})
  }

  const verified = !!(age && birth)

  useEffect(()=>{
    servers.forEach(async s=>{
      try{
        const r=await apiFetch(`/api/shop/server/${s.id}`); const j=await r.json()
        if(j.items?.length) setPurchased(prev=> ({...prev, [s.id]: j.items}))
      } catch{}
    })
    if(mobile){
      apiFetch('/api/referral/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ mobile, name })}).then(r=>r.json()).then(d=>{ setRefCode(d.code||''); setRefLink(d.link||'') }).catch(()=>{})
      apiFetch(`/api/referral/my/${mobile}`).then(r=>r.json()).then(d=> setReferrals(d.referrals||[])).catch(()=>{})
      apiFetch(`/api/referral/credits/${mobile}`).then(r=>r.json()).then(d=> setRefCredits(d.credits||0)).catch(()=>{})
      apiFetch('/api/leaderboard').then(r=>r.json()).then(d=> setLeader(d.leaderboard||[])).catch(()=>{})
      apiFetch('/api/me',{headers:{ Authorization:`Bearer ${localStorage.getItem('stark_token')||''}` }})
        .then(r=>r.json()).then(setMe).catch(()=>{})
      loadFriends()
    }
  },[])

  const addFriend=async()=>{
    setFriendMsg('')
    const r=await apiFetch('/api/friends/add',{method:'POST',headers:{'Content-Type':'application/json', Authorization:`Bearer ${localStorage.getItem('stark_token')||''}`},body:JSON.stringify({ friendMobile })})
    const j=await r.json()
    if(!r.ok) return setFriendMsg('✗ '+(j.error||'خطا'))
    setFriendMsg(`✓ ${j.friend?.name||friendMobile} ${t('friends.added')}`)
    setFriendMobile(''); loadFriends()
  }
  const removeFriend=async(m:string)=>{
    await apiFetch('/api/friends/remove',{method:'POST',headers:{'Content-Type':'application/json', Authorization:`Bearer ${localStorage.getItem('stark_token')||''}`},body:JSON.stringify({ friendMobile:m })})
    loadFriends()
  }

  const save=()=>{
    localStorage.setItem('stark_name', name)
    localStorage.setItem('stark_age', age)
    localStorage.setItem('stark_birth', birth)
    setMsg('✓ ذخیره شد — ' + (age && birth ? 'تیک زرد فعال شد' : 'برای تیک زرد سن و محل تولد را پر کن'))
    window.dispatchEvent(new CustomEvent('stark:profileUpdated'))
    setTimeout(()=>setMsg(''),2000)
  }

  const transfer=async(fromId:string, itemId:string, toId:string)=>{
    if(fromId===toId) return
    const r=await apiFetch('/api/shop/transfer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ fromServerId:fromId, toServerId:toId, itemId, mobile })})
    const j=await r.json()
    if(!r.ok) return setMsg(j.error)
    setServers(servers.map(s=>{
      if(s.id===fromId) return {...s, [itemId]:false} as any
      if(s.id===toId) return {...s, [itemId]:true} as any
      return s
    }))
    setMsg(`✓ ${itemId} از ${fromId} به ${toId} منتقل شد`)
  }

  const myRank = leader.findIndex(u=> u.mobileFull===mobile) + 1

  return (
    <div className="max-w-[720px] mx-auto space-y-4">
      <div className="glass rounded-2xl p-6">
        <h2 className="font-black flex items-center gap-2">{t('profile.title')} {verified && <span className="w-5 h-5 rounded-full bg-yellow-400 text-black grid place-items-center text-xs">✓</span>}</h2>
        {me?.badges?.includes('oldschool') && (
          <div className="mt-3 p-4 rounded-xl bg-gradient-to-r from-[#D4AF37]/25 to-[#0EA5E9]/15 border border-[#D4AF37]/40 flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#D4AF37] to-[#FFD86B] grid place-items-center text-black text-xl shadow-[0_0_20px_rgba(212,175,55,0.5)]">🧢</div>
            <div>
              <div className="font-black text-sm text-[#FFD86B]">{t('friends.oldschool')}</div>
              <div className="text-xs text-white/60 mt-0.5">{t('friends.oldschoolDesc')}</div>
            </div>
          </div>
        )}
        <p className="text-xs text-white/40 mt-1">روی اسم در صفحه اول کلیک کردی — اینجا ویرایش کن. اگر سن و محل تولد را پر کنی کنار اسمت تیک زرد می‌آید.</p>
        <div className="mt-4 space-y-3">
          <div><label className="text-xs text-white/60">نام و نام خانوادگی</label><input value={name} onChange={e=>setName(e.target.value)} className="mt-1 w-full px-3 py-2.5 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm"/></div>
          <div><label className="text-xs text-white/60">موبایل</label><input value={mobile} readOnly className="mt-1 w-full px-3 py-2.5 rounded-xl bg-black/20 border border-white/5 text-sm opacity-60" dir="ltr"/></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs text-white/60">سن</label><input value={age} onChange={e=>setAge(e.target.value)} placeholder="مثال 22" className="mt-1 w-full px-3 py-2.5 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm"/></div>
            <div><label className="text-xs text-white/60">محل تولد</label><input value={birth} onChange={e=>setBirth(e.target.value)} placeholder="تهران" className="mt-1 w-full px-3 py-2.5 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm"/></div>
          </div>
          <button onClick={save} className="w-full py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-black">ذخیره</button>
          {msg && <div className="text-xs p-2 rounded-lg bg-white/5 border border-white/10">{msg}</div>}
        </div>
      </div>

      <div className="glass rounded-2xl p-6">
        <h3 className="font-bold flex items-center gap-2">🔗 دعوت دوستان</h3>
        <p className="text-xs text-white/40 mt-1">لینکت رو بده دوستت نصب کنه و 10 ساعت بازی کنه → تو 5 بوست هدیه می‌گیری</p>
        <div className="mt-3 p-3 rounded-xl bg-black/20 border border-white/5">
          <div className="text-xs text-white/60">لینک دعوت:</div>
          <div className="font-mono text-xs mt-1 select-all break-all" dir="ltr">{refLink || '—'}</div>
          <button onClick={()=> refLink && navigator.clipboard.writeText(refLink)} className="mt-2 text-xs px-3 py-1.5 rounded-full bg-white/5 border border-white/10">کپی لینک</button>
          <div className="text-xs mt-2">کد: <b>{refCode}</b> — بوست رایگان: <b className="text-[#FFD86B]">{refCredits}</b> — دعوت‌شده‌ها: {referrals.length}</div>
        </div>
      </div>

      <div className="glass rounded-2xl p-6">
        <h3 className="font-bold flex items-center gap-2">🏆 لیدربورد</h3>
        <p className="text-xs text-white/40 mt-1">بر اساس ساعت بازی — {myRank ? `رتبه تو: #${myRank}` : ''}</p>
        <div className="mt-3 space-y-2 max-h-[260px] overflow-auto">
          {leader.slice(0,10).map((u:any,i:number)=>(
            <div key={u.mobileMask} className={`flex items-center gap-2 p-2 rounded-xl text-xs ${u.mobileFull===mobile?'bg-[#D4AF37]/15 border border-[#D4AF37]/30': 'bg-white/5'}`}>
              <span className="w-6 h-6 rounded-full bg-black/30 grid place-items-center font-bold">{i+1}</span>
              <span className="flex-1">{u.name} <span className="text-white/30">****{u.mobileMask.slice(-4)}</span></span>
              <span>{u.hours}h {u.minutes}m</span>
            </div>
          ))}
        </div>
      </div>

      <div className="glass rounded-2xl p-6">
        <h3 className="font-bold">محصولات خریداری شده — مدیریت و انتقال</h3>
        <p className="text-xs text-white/40 mt-1">هر آیتمی را می‌تونی به سرور دیگری منتقل کنی</p>
        <div className="mt-4 space-y-3">
          {Object.entries(purchased).length===0 && <div className="text-xs text-white/30">هنوز چیزی نخریده‌ای — برو فروشگاه</div>}
          {Object.entries(purchased).map(([sid, ids])=> (
            <div key={sid} className="p-3 rounded-xl bg-black/20 border border-white/5">
              <div className="text-xs font-bold">{servers.find(s=>s.id===sid)?.name || sid}</div>
              <div className="flex flex-wrap gap-2 mt-2">
                {(ids as string[]).map(id=>(
                  <span key={id} className="px-2 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/20 text-xs flex items-center gap-2">{id}
                    <select onChange={e=>{ if(e.target.value) transfer(sid,id,e.target.value); e.target.value='' }} className="bg-black/30 rounded px-1 text-[11px]">
                      <option value="">انتقال به...</option>
                      {servers.filter(s=>s.id!==sid).map(s=> <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── دوستان ── */}
      <div className="glass rounded-2xl p-6">
        <h3 className="font-black flex items-center gap-2"><UserPlus className="w-4 h-4 text-[#38BDF8]"/> {t('friends.title')}</h3>
        <p className="text-xs text-white/40 mt-1">{t('friends.desc')}</p>
        <div className="mt-3 flex gap-2">
          <input value={friendMobile} onChange={e=>setFriendMobile(e.target.value)} placeholder="09xxxxxxxxx" dir="ltr" className="flex-1 px-3 py-2.5 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm"/>
          <button onClick={addFriend} className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#06B6D4] text-white font-bold text-sm flex items-center gap-1"><UserPlus className="w-4 h-4"/> {t('friends.add')}</button>
        </div>
        {friendMsg && <div className="mt-2 text-xs p-2 rounded-lg bg-white/5 border border-white/10">{friendMsg}</div>}
        <div className="mt-4 space-y-2">
          {friends.length===0 && <div className="text-xs text-white/30 text-center py-4">{t('friends.empty')}</div>}
          {friends.map(f=>(
            <div key={f.mobile} className="flex items-center gap-3 p-3 rounded-xl bg-black/20 border border-white/5">
              <div className={`w-9 h-9 rounded-full grid place-items-center font-black text-sm ${f.playingOn ? 'bg-gradient-to-r from-emerald-400 to-[#0EA5E9] text-black' : 'bg-white/5 text-white/60'}`}>{(f.name||'?')[0]}</div>
              <div className="flex-1">
                <div className="font-bold text-sm">{f.name} <span className="text-white/30 text-xs" dir="ltr">****{String(f.mobile).slice(-4)}</span></div>
                <div className="text-xs">
                  {f.playingOn
                    ? <span className="text-emerald-400 flex items-center gap-1"><Gamepad2 className="w-3 h-3"/> {t('friends.playing')}: {f.playingOn}</span>
                    : <span className="text-white/35">{t('friends.offline')}</span>}
                </div>
              </div>
              {f.playingIp && <button onClick={()=>{ useStore.getState().setPendingConnect({ip:f.playingIp!.split(':')[0], port:f.playingIp!.split(':')[1]||'30120'}); navigate('/direct') }} className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black text-xs font-black">{t('friends.join')}</button>}
              <button onClick={()=>removeFriend(f.mobile)} className="p-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300 hover:bg-red-500/20"><UserMinus className="w-3.5 h-3.5"/></button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
