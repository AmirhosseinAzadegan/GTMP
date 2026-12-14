import { useStore } from '../lib/store'
import { FolderOpen, Save, Trash2, User, ShieldCheck, Cpu, Zap, Languages, Music, Search, Monitor } from 'lucide-react'
import { useState, useEffect } from 'react'
import { apiFetch } from '../lib/api'
import { TXD_PRESETS } from '../lib/clientConfig'
import { useI18n, LANGUAGES, LangCode } from '../lib/i18n'

export default function Settings(){
  const { settings, setSettings } = useStore()
  const [local, setLocal] = useState(settings)
  const [saved, setSaved] = useState(false)
  const [musicOn, setMusicOn] = useState(localStorage.getItem('stark_music') !== 'off')
  const [sessions, setSessions] = useState<any[]>([])
  useEffect(()=>{
    const tok=localStorage.getItem('stark_token')
    if(!tok) return
    apiFetch('/api/auth/sessions',{headers:{Authorization:`Bearer ${tok}`}}).then(r=>r.json()).then(d=>setSessions(d.sessions||[])).catch(()=>{})
  },[])
  const toggleMusic = (on:boolean)=>{
    setMusicOn(on)
    localStorage.setItem('stark_music', on ? 'on' : 'off')
    window.dispatchEvent(new CustomEvent('stark:musicToggle'))
  }
  const { t, lang, setLang } = useI18n()
  const pickFolder = async () => {
    const p = await (window as any).gtmp?.openDirectory?.()
    if(p) setLocal({...local, gtaPath: p})
  }
  const detectGta = async () => {
    const p = await (window as any).gtmp?.detectGtaPath?.()
    if(p){ setLocal({...local, gtaPath: p}); setSaved(false) }
  }
  const save = () => { setSettings(local); setSaved(true); setTimeout(()=>setSaved(false),2200) }

  return (
    <div className="max-w-[780px] mx-auto space-y-4">
      <div className="glass rounded-2xl p-6">
        <h2 className="text-lg font-extrabold">{t('settings.title')}</h2>
        <p className="text-xs text-white/40 mt-1">ساخته شده توسط امیرحسین آزادگان — amirazadegan.ir</p>
        <div className="mt-6 space-y-5">

          {/* ── زبان ── */}
          <div className="glass-strong rounded-2xl p-4">
            <div className="flex items-center gap-2 font-bold text-sm"><Languages className="w-4 h-4 text-[#38BDF8]"/> {t('settings.language')}</div>
            <p className="text-xs text-white/45 mt-1">{t('settings.languageDesc')}</p>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-3">
              {LANGUAGES.map(l => (
                <button key={l.code} onClick={()=>setLang(l.code as LangCode)}
                  className={`flex items-center gap-2 p-3 rounded-xl border text-xs transition ${lang===l.code ? 'bg-gradient-to-r from-[#D4AF37]/20 to-[#0EA5E9]/20 border-[#D4AF37]/30 text-white' : 'bg-black/20 border-white/5 hover:border-white/15 text-white/70'}`}>
                  <span className="text-base">{l.flag}</span>
                  <span className="font-bold">{l.native}</span>
                  {lang===l.code && <span className="ml-auto text-[#FFD86B]">✓</span>}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs text-white/60 flex items-center gap-1"><User className="w-3 h-3"/> {t('settings.nickname')}</label>
            <input value={local.nickname} onChange={e=>setLocal({...local, nickname:e.target.value})} className="mt-1 w-full px-4 py-3 rounded-xl bg-[#0B0F1E] border border-white/10 focus:border-[#D4AF37]/40 outline-none"/>
          </div>
          <div>
            <label className="text-xs text-white/60 flex items-center gap-1"><FolderOpen className="w-3 h-3"/> {t('settings.gtaPath')}</label>
            <div className="mt-1 flex gap-2">
              <input value={local.gtaPath} onChange={e=>setLocal({...local, gtaPath:e.target.value})} placeholder="C:\Program Files\Rockstar Games\GTAV" className="flex-1 px-4 py-3 rounded-xl bg-[#0B0F1E] border border-white/10 focus:border-[#D4AF37]/40 outline-none text-sm"/>
              <button onClick={pickFolder} className="px-4 py-3 rounded-xl bg-white/5 border border-white/10 flex items-center gap-2 hover:bg-white/10"><FolderOpen className="w-4 h-4"/> {t('common.select')}</button>
              {(window as any).gtmp?.detectGtaPath && <button onClick={detectGta} className="px-4 py-3 rounded-xl bg-[#0EA5E9]/10 border border-[#0EA5E9]/30 flex items-center gap-2 hover:bg-[#0EA5E9]/20 text-[#7DD3FC]"><Search className="w-4 h-4"/> {t('settings.detectGta')}</button>}
            </div>
          </div>

          <div className="glass-strong rounded-2xl p-4">
            <div className="flex items-center gap-2 font-bold text-sm"><Cpu className="w-4 h-4 text-[#FFD86B]"/> {t('settings.txdTitle')}</div>
            <p className="text-xs text-white/45 mt-1">{t('settings.txdDesc')}</p>
            <div className="grid md:grid-cols-2 gap-2 mt-3">
              {TXD_PRESETS.map(p=>(
                <button key={p.value} onClick={()=>setLocal({...local, txdPoolSize: p.value})} className={`text-right p-3 rounded-xl border text-xs leading-6 transition ${local.txdPoolSize===p.value ? 'bg-gradient-to-r from-[#D4AF37]/20 to-[#0EA5E9]/20 border-[#D4AF37]/30' : 'bg-black/20 border-white/5 hover:border-white/15'}`}>
                  <div className="font-bold text-sm">{p.label} {local.txdPoolSize===p.value && '✓'}</div>
                  <div className="text-white/50">{p.desc}</div>
                </button>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs">
              <span className="text-white/50">{t('settings.custom')}:</span>
              <input type="range" min={4000} max={200000} step={500} value={local.txdPoolSize} onChange={e=>setLocal({...local, txdPoolSize: Number(e.target.value)})} className="flex-1 accent-[#D4AF37]"/>
              <span className="px-2 py-1 rounded bg-white/10 font-bold text-[#FFD86B]">{local.txdPoolSize}</span>
            </div>
          </div>

          <div className="flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-emerald-500/10 to-[#0EA5E9]/10 border border-emerald-500/15">
            <div><div className="font-bold text-sm flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-400"/> StarkGuard Anti-Cheat <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500 text-white">{t('settings.alwaysOn')}</span></div><div className="text-xs text-white/50">{t('settings.sgDesc')}</div></div>
            <div className="w-12 h-7 rounded-full bg-emerald-500 flex items-center justify-end px-1"><div className="w-5 h-5 rounded-full bg-white shadow"/></div>
          </div>

          <div className="flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-[#0EA5E9]/10 to-[#D4AF37]/10 border border-[#0EA5E9]/15">
            <div><div className="font-bold text-sm flex items-center gap-2"><Zap className="w-4 h-4 text-[#38BDF8]"/> {t('settings.boostFps')}</div><div className="text-xs text-white/50">{t('settings.boostFpsDesc')}</div></div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" checked={local.boostFps} onChange={e=> setLocal({...local, boostFps: e.target.checked})} className="sr-only peer"/>
              <div className="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0EA5E9]"></div>
            </label>
          </div>

          <div className="flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-[#D4AF37]/10 to-purple-500/10 border border-[#D4AF37]/15">
            <div><div className="font-bold text-sm flex items-center gap-2"><Music className="w-4 h-4 text-[#FFD86B]"/> {t('settings.music')}</div><div className="text-xs text-white/50">{t('settings.musicDesc')}</div></div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" checked={musicOn} onChange={e=> toggleMusic(e.target.checked)} className="sr-only peer"/>
              <div className="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#D4AF37]"></div>
            </label>
          </div>

          <div className="glass-strong rounded-2xl p-4">
            <div className="flex items-center gap-2 font-bold text-sm"><Monitor className="w-4 h-4 text-[#FFD86B]"/> نشست‌های فعال</div>
            <p className="text-xs text-white/45 mt-1">دستگاه‌هایی که با این اکانت وارد شده‌اند</p>
            <div className="mt-3 space-y-2">
              {sessions.length===0 && <div className="text-xs text-white/40">نشستی ثبت نشده — بعد از ورود اینجا می‌آید</div>}
              {sessions.map((s:any)=>(
                <div key={s.id} className="flex items-center justify-between p-3 rounded-xl bg-black/20 border border-white/10 text-xs">
                  <div>
                    <div className="font-bold">{s.device || 'دستگاه'}</div>
                    <div className="text-white/45 mt-1">IP: {s.ip || '—'} · آخرین ورود: {s.lastAt ? new Date(s.lastAt).toLocaleString('fa-IR') : '—'}</div>
                  </div>
                  <button onClick={async()=>{
                    const tok=localStorage.getItem('stark_token')||''
                    const r=await apiFetch('/api/auth/sessions/'+s.id,{method:'DELETE',headers:{Authorization:`Bearer ${tok}`}})
                    const j=await r.json(); setSessions(j.sessions||[])
                  }} className="px-2 py-1 rounded-lg bg-white/5 border border-white/10">حذف</button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button onClick={save} className="flex-1 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-extrabold flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(212,175,55,0.3)]"><Save className="w-4 h-4"/> {t('common.save')}</button>
            <button className="px-5 py-3 rounded-xl bg-white/5 border border-white/10 flex items-center gap-2 hover:bg-white/10"><Trash2 className="w-4 h-4"/> {t('settings.clearCache')}</button>
          </div>
          {saved && <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-sm">✓ {t('settings.savedMsg')}</div>}
        </div>
      </div>
    </div>
  )
}
