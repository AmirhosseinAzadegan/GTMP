import { apiFetch } from '../lib/api'
import { useState, useEffect } from 'react'
import { asset } from '../lib/asset'
import { useStore } from '../lib/store'

type ShopItem = { title:string, desc:string, priceToman:number, icon:string }

export default function Shop(){
  const { servers, setServers } = useStore()
  const [items,setItems]=useState<Record<string,ShopItem>>({})
  const [selectedIds,setSelectedIds]=useState<string[]>([])
  const [selectedServer,setSelectedServer]=useState<string>('')
  const [msg,setMsg]=useState('')
  const [receipt,setReceipt]=useState<any>(null)
  const [boostQty,setBoostQty]=useState(10)
  const [boostPrice,setBoostPrice]=useState<any>(null)
  const [logoData,setLogoData]=useState<string | null>(null)

  useEffect(()=>{
    apiFetch('/api/shop/items').then(r=>r.json()).then(d=>setItems(d.items||{})).catch(()=>{})
  },[])
  useEffect(()=>{
    apiFetch('/api/boost/calculate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({qty:boostQty})}).then(r=>r.json()).then(setBoostPrice).catch(()=>{})
  },[boostQty])

  const toggle = (id:string)=> setSelectedIds(prev=> prev.includes(id) ? prev.filter(x=>x!==id) : [...prev, id])

  const total = selectedIds.reduce((sum,id)=> sum + ((items as any)[id]?.priceToman||0), 0)

  const buy=async()=>{
    if(selectedIds.length===0) return setMsg('حداقل یک آیتم انتخاب کن')
    if(!selectedServer) return setMsg('سرور را انتخاب کن')
    const mobile=localStorage.getItem('stark_mobile')||''
    if(!mobile) return setMsg('اول باید با شماره لاگین کنی — برو لینک حساب کاربری')
    if(selectedIds.includes('blinkingLogo') && !logoData) return setMsg('برای لوگوی چشمک‌زن لطفاً فایل لوگوی سرور را انتخاب کن — لوگوی خود سرور چشمک‌زن می‌شود')
    setMsg('در حال اتصال به زرین‌پال...')
    // اگر لوگوی چشمک‌زن انتخاب شده، اول لوگو را آپلود کن
    if(selectedIds.includes('blinkingLogo') && logoData){
      try{
        await apiFetch(`/api/servers/${selectedServer}/logo`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ logo: logoData })})
        setServers(servers.map(s=> s.id===selectedServer ? {...s, logo:logoData} as any : s))
      } catch{}
    }
    const token=localStorage.getItem('stark_token')||''
    const r=await apiFetch('/api/shop/request',{method:'POST',headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`},body:JSON.stringify({ serverId:selectedServer, itemIds:selectedIds, mobile, name: localStorage.getItem('stark_name')||'' })})
    const j=await r.json()
    if(!r.ok) return setMsg(j.error||'خطا')
    if(j.sandbox){
      const vr=await apiFetch('/api/shop/verify-sandbox',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ authority:j.authority })})
      const vj=await vr.json()
      if(vj.ok){
        const server = servers.find(s=>s.id===selectedServer)
        // local update for instant effect
        setServers(servers.map(s=> s.id===selectedServer ? {...s, ...Object.fromEntries(selectedIds.map(id=>[id,true]))} as any : s))
        const now=new Date()
        setReceipt({ date: now.toLocaleDateString('fa-IR')+' '+now.toLocaleTimeString('fa-IR'), amount: j.priceToman, tracking: j.authority, buyer: localStorage.getItem('stark_name')||'', mobile, serverName: server?.name||selectedServer, itemIds: selectedIds })
        setMsg('')
        setSelectedIds([])
      }
    } else {
      window.open(j.gateway_url, '_blank')
      setMsg('درگاه زرین‌پال باز شد')
    }
  }

  const buyBoost=async()=>{
    if(!selectedServer) return setMsg('اول سرور را از پایین انتخاب کن')
    const mobile=localStorage.getItem('stark_mobile')||''
    if(!mobile) return setMsg('اول باید لاگین کنی')
    setMsg('در حال ایجاد درگاه بوست...')
    const token=localStorage.getItem('stark_token')||''
    const r=await apiFetch('/api/boost/request',{method:'POST',headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`},body:JSON.stringify({ serverId:selectedServer, qty:boostQty, mobile, name: localStorage.getItem('stark_name')||'' })})
    const j=await r.json()
    if(!r.ok) return setMsg(j.error||'خطا')
    if(j.sandbox){
      const vr=await apiFetch('/api/boost/verify-sandbox',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ authority:j.authority })})
      const vj=await vr.json()
      if(vj.ok){
        setServers(servers.map(s=> s.id===selectedServer ? {...s, boost:(s.boost||0)+boostQty} as any : s))
        const now=new Date()
        setReceipt({ date: now.toLocaleDateString('fa-IR')+' '+now.toLocaleTimeString('fa-IR'), amount: j.priceToman||boostPrice?.tomans, tracking: j.authority, buyer: localStorage.getItem('stark_name')||'', mobile, serverName: servers.find(s=>s.id===selectedServer)?.name||selectedServer, itemIds: [`boost x${boostQty}`] })
        setMsg(`✓ ${boostQty} بوست اضافه شد`)
      }
    } else {
      window.open(j.gateway_url,'_blank')
      setMsg('درگاه زرین‌پال باز شد')
    }
  }

  const itemList = Object.entries(items)

  return (
    <div className="space-y-4">
      <div className="glass rounded-2xl p-5">
        <h2 className="font-black flex items-center gap-2">🛒 فروشگاه — آیتم‌های سرور</h2>
        <p className="text-xs text-white/40 mt-1">چند آیتم را با هم انتخاب کن، یک سرور را انتخاب کن، یک‌بار پرداخت کن — فوری اعمال می‌شود</p>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        {itemList.map(([id,it])=>(
          <div key={id} onClick={()=>toggle(id)} className={`glass rounded-2xl p-4 flex flex-col cursor-pointer transition ${selectedIds.includes(id)?'border-[#D4AF37]/50 bg-[#D4AF37]/10':''}`}>
            {id==='animeGirl' ? (
              <img src={asset("shop/anime-girl.png")} alt="anime" className="w-12 h-12 rounded-xl object-cover border border-white/5 bg-black/20" />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#D4AF37]/20 to-[#0EA5E9]/20 border border-white/5 grid place-items-center text-2xl">{it.icon}</div>
            )}
            <div className="font-bold text-sm mt-3">{it.title}</div>
            <div className="text-xs text-white/50 leading-6 mt-1 flex-1">{it.desc}</div>
            <div className="text-xs mt-3"><span className="text-[#FFD86B] font-black">{it.priceToman.toLocaleString('fa-IR')} تومان</span></div>
            <div className={`mt-3 py-2 rounded-xl text-xs font-bold text-center border ${selectedIds.includes(id) ? 'bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black border-transparent' : 'bg-white/5 border-white/10'}`}>{selectedIds.includes(id)?'✓ انتخاب شد':'انتخاب'}</div>
          </div>
        ))}
      </div>

      <div className="glass rounded-2xl p-4 border-[#0EA5E9]/20">
        <div className="font-black flex items-center gap-2">🚀 خرید بوست — از همین فروشگاه <span className="text-xs font-normal text-white/40">1 تا 10000 — هرچه بیشتر بالاتر در لیست</span></div>
        <div className="flex items-center gap-3 mt-3">
          <input type="range" min={1} max={10000} value={boostQty} onChange={e=>setBoostQty(Number(e.target.value))} className="flex-1 accent-[#D4AF37]"/>
          <input type="number" min={1} max={10000} value={boostQty} onChange={e=>setBoostQty(Math.max(1,Math.min(10000,Number(e.target.value)||1)))} className="w-24 px-2 py-2 rounded-xl bg-black/20 border border-white/10 text-sm"/>
        </div>
        <div className="flex items-center justify-between mt-2">
          <span className="text-sm"><b className="text-[#FFD86B]">{boostQty} بوست</b> {boostPrice && <span className="text-xs text-white/40">— هر بوست {boostPrice.per?.toLocaleString('fa-IR')} ت — جمع {boostPrice.tomans?.toLocaleString('fa-IR')} تومان</span>}</span>
          <button onClick={buyBoost} className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#06B6D4] text-white font-bold text-xs">خرید بوست</button>
        </div>
        <div className="text-[11px] text-white/30 mt-2">1-10: 10هزار • 11-50: 8هزار • 51+: 6هزار تومان — مثل سرور بوست قبلی، فقط این بار از فروشگاه</div>
      </div>

      <div className="glass rounded-2xl p-4">
        <div className="font-bold text-sm">انتخاب سرور برای اعمال ({selectedIds.length} آیتم — جمع <span className="text-[#FFD86B]">{total.toLocaleString('fa-IR')} تومان</span>)</div>
        <select value={selectedServer} onChange={e=>setSelectedServer(e.target.value)} className="mt-3 w-full px-3 py-2.5 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm">
          <option value="">— سرور را انتخاب کن —</option>
          {servers.map(s=> <option key={s.id} value={s.id}>{s.name} — {s.shortLink}</option>)}
        </select>
        {selectedIds.includes('blinkingLogo') && (
          <div className="mt-3 p-3 rounded-xl bg-[#0EA5E9]/10 border border-[#0EA5E9]/20">
            <div className="text-xs font-bold">لوگوی سرور چشمک‌زن — لوگوی خود سرور</div>
            <div className="text-xs text-white/40 mt-1">صاحب سرور لوگوی دلخواه را انتخاب می‌کند، فقط چشمک‌زن می‌شود (PNG/WebP 256x256 پیشنهاد)</div>
            <input type="file" accept="image/*" onChange={e=>{
              const f=e.target.files?.[0]; if(!f) return;
              const reader=new FileReader(); reader.onload=()=> setLogoData(reader.result as string); reader.readAsDataURL(f)
            }} className="mt-2 w-full text-xs"/>
            {logoData && <img src={logoData} alt="preview" className="w-16 h-16 mt-2 rounded-xl object-cover border border-white/10 animate-pulse"/>}
          </div>
        )}
        <button onClick={buy} disabled={selectedIds.length===0 || !selectedServer} className="mt-3 w-full py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-black disabled:opacity-40 btn-animate">پرداخت با زرین‌پال و اعمال فوری</button>
        {msg && <div className="mt-3 text-xs p-2 rounded-lg bg-white/5 border border-white/10 whitespace-pre-wrap">{msg}</div>}
      </div>

      {receipt && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm grid place-items-center p-4" onClick={()=>setReceipt(null)}>
          <div className="glass rounded-2xl p-6 w-full max-w-[420px] text-center" onClick={e=>e.stopPropagation()}>
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500 grid place-items-center text-white text-xl">✓</div>
            <div className="font-black mt-3">پرداخت موفق</div>
            <div className="text-xs leading-7 mt-3 text-white/70 text-right bg-black/20 rounded-xl p-3">
              تاریخ خرید: <b>{receipt.date}</b><br/>
              مبلغ خرید: <b>{receipt.amount.toLocaleString('fa-IR')} تومان</b><br/>
              شماره پیگیری: <b dir="ltr">{receipt.tracking}</b><br/>
              نام خریدار: <b>{receipt.buyer}</b> (اکانت لاگین)<br/>
              سروری که آیتم‌ها روش اعمال شد: <b>{receipt.serverName}</b><br/>
              آیتم‌ها: <b>{receipt.itemIds.join(', ')}</b>
            </div>
            <button onClick={()=>setReceipt(null)} className="mt-4 w-full py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-black">باشه</button>
          </div>
        </div>
      )}
    </div>
  )
}
