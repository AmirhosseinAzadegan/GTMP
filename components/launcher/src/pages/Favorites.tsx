import { useStore } from '../lib/store'
import { useI18n } from '../lib/i18n'
import { Star } from 'lucide-react'

export default function Favorites(){
  const { t } = useI18n()
  const { servers, favorites } = useStore()
  const list = servers.filter(s=>favorites.includes(s.id))
  if(list.length===0) return <div className="glass rounded-2xl p-10 text-center text-white/50">☆ — {t('favorites.title')}</div>
  return (
    <div className="grid gap-3">
      {list.map(s=>(
        <div key={s.id} className="glass rounded-2xl p-4 flex items-center justify-between">
          <div className="flex items-center gap-3"><Star className="w-5 h-5 text-[#D4AF37]" fill="currentColor"/><div><div className="font-semibold text-sm">{s.name}</div><div className="text-xs text-white/50">{s.ip}:{s.port}</div></div></div>
          <div className="text-sm text-[#38BDF8]">{s.players}/{s.maxPlayers}</div>
        </div>
      ))}
    </div>
  )
}
