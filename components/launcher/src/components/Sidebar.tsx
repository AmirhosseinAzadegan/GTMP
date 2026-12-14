import { asset } from '../lib/asset'
import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Server, PlugZap, Settings, Info, Star, ShieldCheck, Cpu, ShoppingBag, Trophy, Ticket, Share2 } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { useStore } from '../lib/store'

const link = "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition border border-transparent relative overflow-hidden group"
const active = "bg-gradient-to-r from-[#D4AF37]/20 to-[#0EA5E9]/20 border-[#D4AF37]/25 text-white shadow-[0_0_20px_rgba(212,175,55,0.15)]"
const idle = "text-white/55 hover:text-white hover:bg-white/[0.05]"

export default function Sidebar() {
  const { t } = useI18n()
  const nickname = useStore(s => s.nickname)
  return (
    <aside className="w-[268px] shrink-0 p-3 flex flex-col gap-3">
      <div className="glass rounded-2xl p-3">
        <div className="flex items-center gap-2 px-2">
          <img src={asset("logo.png")} className="w-9 h-9 rounded-xl object-contain bg-black border border-white/5"/>
          <div>
            <div className="text-sm font-extrabold tracking-widest">GT</div>
            <div className="text-[10px] tracking-[0.22em] text-white/70 font-bold">{t('tagline')}</div>
          </div>
        </div>
        <nav className="mt-4 flex flex-col gap-1">
          <NavLink to="/" end className={({isActive}) => `${link} ${isActive?active:idle}`}><span className="absolute inset-0 opacity-0 group-hover:opacity-100 bg-gradient-to-r from-[#D4AF37]/10 to-transparent transition"/><LayoutDashboard className="w-4 h-4 relative"/> <span className="relative">{t('nav.home')}</span></NavLink>
          <NavLink to="/servers" className={({isActive}) => `${link} ${isActive?active:idle}`}><span className="absolute inset-0 opacity-0 group-hover:opacity-100 bg-gradient-to-r from-[#D4AF37]/10 to-transparent transition"/><Server className="w-4 h-4 relative"/> <span className="relative">{t('nav.servers')}</span> <span className="ml-auto text-[10px] bg-[#0EA5E9] text-white px-1.5 py-0.5 rounded-full relative animate-pulse-gold">{t('nav.live')}</span></NavLink>
          <NavLink to="/direct" className={({isActive}) => `${link} ${isActive?active:idle}`}><span className="absolute inset-0 opacity-0 group-hover:opacity-100 bg-gradient-to-r from-[#D4AF37]/10 to-transparent transition"/><PlugZap className="w-4 h-4 relative"/> <span className="relative">{t('nav.direct')}</span></NavLink>
          <NavLink to="/favorites" className={({isActive}) => `${link} ${isActive?active:idle}`}><span className="absolute inset-0 opacity-0 group-hover:opacity-100 bg-gradient-to-r from-[#D4AF37]/10 to-transparent transition"/><Star className="w-4 h-4 relative"/> <span className="relative">{t('nav.favorites')}</span></NavLink>
          <NavLink to="/shop" className={({isActive}) => `${link} ${isActive?active:idle}`}><span className="absolute inset-0 opacity-0 group-hover:opacity-100 bg-gradient-to-r from-[#D4AF37]/10 to-transparent transition"/><ShoppingBag className="w-4 h-4 relative"/> <span className="relative">{t('nav.shop')}</span> <span className="ml-auto text-[10px] bg-[#D4AF37] text-black px-1.5 py-0.5 rounded-full font-bold">{t('nav.new')}</span></NavLink>
          <NavLink to="/leaderboard" className={({isActive}) => `${link} ${isActive?active:idle}`}><Trophy className="w-4 h-4 relative"/> <span className="relative">{t('nav.leaderboard')}</span></NavLink>
          <NavLink to="/tickets" className={({isActive}) => `${link} ${isActive?active:idle}`}><Ticket className="w-4 h-4 relative"/> <span className="relative">{t('nav.tickets')}</span></NavLink>
          <NavLink to="/referral" className={({isActive}) => `${link} ${isActive?active:idle}`}><Share2 className="w-4 h-4 relative"/> <span className="relative">{t('nav.referral')}</span></NavLink>
          <NavLink to="/settings" className={({isActive}) => `${link} ${isActive?active:idle}`}><span className="absolute inset-0 opacity-0 group-hover:opacity-100 bg-gradient-to-r from-[#D4AF37]/10 to-transparent transition"/><Settings className="w-4 h-4 relative"/> <span className="relative">{t('nav.settings')}</span></NavLink>
          <NavLink to="/about" className={({isActive}) => `${link} ${isActive?active:idle}`}><span className="absolute inset-0 opacity-0 group-hover:opacity-100 bg-gradient-to-r from-[#D4AF37]/10 to-transparent transition"/><Info className="w-4 h-4 relative"/> <span className="relative">{t('nav.about')}</span></NavLink>
        </nav>
      </div>

      <div className="glass-strong rounded-2xl p-4 bg-gradient-to-br from-[#D4AF37]/10 to-[#0EA5E9]/10 relative overflow-hidden">
        <div className="absolute -right-6 -top-6 w-20 h-20 bg-[#D4AF37]/15 rounded-full blur-2xl"/>
        <div className="flex items-center gap-2 text-[#FFD86B] font-bold text-xs relative"><ShieldCheck className="w-4 h-4"/> StarkGuard Anti-Cheat <span className="ml-auto w-2 h-2 bg-emerald-400 rounded-full animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.8)]"/></div>
        <p className="text-xs leading-6 text-white/60 mt-2 relative">{t('sg.desc')}</p>
        <div className="mt-2 text-[10px] inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/20">{t('sg.badge')}</div>
      </div>

      <div className="glass rounded-2xl p-3 flex items-center gap-2 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -skew-x-12 animate-[shine_3s_ease-in-out_infinite]" style={{backgroundSize:'200% 100%'}}/>
        <Cpu className="w-4 h-4 text-[#38BDF8] relative"/>
        <div className="text-xs relative"><div className="font-bold">{t('txd.title')} ∞</div><div className="text-white/40">{t('txd.desc')}</div></div>
        <span className="ml-auto text-[10px] px-2 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/20 relative">Stable</span>
      </div>

      <div className="mt-auto glass rounded-2xl p-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#0EA5E9] grid place-items-center font-black text-black text-sm">{(nickname || 'S')[0]}</div>
          <div className="leading-tight">
            <div className="text-sm font-bold">{nickname || 'GTPlayer'}</div>
            <div className="text-xs text-white/40">amirazadegan.ir</div>
          </div>
          <span className="ml-auto w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]"></span>
        </div>
        <div className="mt-3 text-[10px] leading-5 text-white/30 text-center border-t border-white/5 pt-2">{t('madeby')} <a href="https://amirazadegan.ir" target="_blank" className="text-[#FFD86B] hover:underline">امیرحسین آزادگان</a></div>
      </div>
    </aside>
  )
}
