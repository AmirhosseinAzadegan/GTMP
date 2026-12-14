import { apiFetch } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useEffect, useState } from 'react'

export default function Leaderboard(){
  const { t } = useI18n()
  const [list,setList]=useState<any[]>([])
  useEffect(()=>{
    apiFetch('/api/leaderboard').then(r=>r.json()).then(d=> setList(d.leaderboard||[])).catch(()=>{})
  },[])
  return (
    <div className="max-w-[720px] mx-auto space-y-4">
      <div className="glass rounded-2xl p-6">
        <h2 className="font-black">🏆 {t('leaderboard.title')}</h2>
        <p className="text-xs text-white/40 mt-1">نام و 4 رقم آخر شماره — هرچه بیشتر بازی کنی بالاتر میای</p>
        <div className="mt-4 space-y-2">
          {list.map((u,i)=>(
            <div key={u.mobileMask} className={`flex items-center gap-3 p-3 rounded-xl border ${i===0?'bg-gradient-to-r from-[#D4AF37]/20 to-[#FFD86B]/20 border-[#D4AF37]/30': i===1?'bg-white/5 border-white/10': i===2?'bg-[#CD7F32]/10 border-[#CD7F32]/20':'bg-white/[0.03] border-white/5'}`}>
              <span className="w-7 h-7 rounded-full bg-black/40 border border-white/10 grid place-items-center text-xs font-black">{i+1}</span>
              <div className="flex-1">
                <div className="font-bold text-sm">{u.name} <span className="text-white/40 text-xs">****{u.mobileMask.slice(-4)}</span></div>
                <div className="text-xs text-white/40">{u.hours} {t('leaderboard.hours')} {u.minutes} {t('leaderboard.minutes')}</div>
              </div>
              {i<3 && <span className="text-lg">{['🥇','🥈','🥉'][i]}</span>}
            </div>
          ))}
          {list.length===0 && <div className="text-xs text-white/30 text-center py-6">{t('leaderboard.empty')}</div>}
        </div>
      </div>
    </div>
  )
}
