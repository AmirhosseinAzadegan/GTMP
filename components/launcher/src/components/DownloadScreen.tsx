import { useEffect, useState } from 'react'

export default function DownloadScreen({ server, onDone }:{ server:any, onDone:()=>void }){
  const total = server.scripts?.length || 12
  const [done,setDone]=useState(0)
  useEffect(()=>{
    const iv=setInterval(()=> setDone(d=> {
      if(d>=total){ clearInterval(iv); setTimeout(onDone, 600); return d }
      return d+1
    }), 380)
    return()=> clearInterval(iv)
  },[total])
  const pct = Math.round((done/total)*100)
  return (
    <div className="fixed inset-0 z-40 bg-[#05070E] grid place-items-center p-6">
      <div className="w-full max-w-[520px] glass rounded-2xl p-6 text-center">
        <div className="text-sm font-black">در حال دانلود ریسورس‌ها برای {server.name}</div>
        <div className="text-xs text-white/40 mt-1">{done} از {total} ریسورس دانلود شد — GTStream</div>
        <div className="h-3 bg-black/30 rounded-full mt-4 overflow-hidden"><div className="h-full bg-gradient-to-r from-[#D4AF37] to-[#0EA5E9] transition-all" style={{width: `${pct}%`}}/></div>
        <div className="text-xs text-white/50 mt-2">{pct}%</div>
        <div className="text-[11px] text-white/30 mt-3">TXD Pool {30000} — StarkGuard فعال — لطفاً صبر کنید</div>
      </div>
    </div>
  )
}
