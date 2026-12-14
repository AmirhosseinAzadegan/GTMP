import { useEffect, useState } from 'react'
import { LANGUAGES, useI18n, type LangCode } from '../lib/i18n'
import { useStore } from '../lib/store'
import { apiFetch } from '../lib/api'

export default function Onboarding({ onDone }: { onDone: () => void }) {
  const { t, setLang, lang } = useI18n()
  const setSettings = useStore(s => s.setSettings)
  const gtaPath = useStore(s => s.settings.gtaPath)
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [path, setPath] = useState(gtaPath || '')
  const [mode, setMode] = useState<'register' | 'login'>('register')
  const [name, setName] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [mobile, setMobile] = useState('')
  const [code, setCode] = useState('')
  const [phase, setPhase] = useState<'phone' | 'code'>('phone')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (localStorage.getItem('stark_token')) {
      // already logged in — still need lang/path if first run
    }
    ;(window as any).gtmp?.detectGtaPath?.().then((p: string | null) => {
      if (p) setPath(p)
    }).catch(() => {})
  }, [])

  const pickFolder = async () => {
    const p = await (window as any).gtmp?.openDirectory?.()
    if (p) setPath(p)
  }

  const finish = () => {
    localStorage.setItem('stark_onboarded', '1')
    localStorage.setItem('stark_lang_picked', '1')
    onDone()
  }

  const nextFromGta = async () => {
    if (!path.trim()) { setMsg(t('err.invalidPath')); return }
    const ok = await (window as any).gtmp?.exists?.(path.replace(/[/\\]+$/, '') + '/GTA5.exe')
      ?? true
    if (!ok) { setMsg(t('err.invalidPath')); return }
    setSettings({ gtaPath: path })
    setMsg('')
    if (localStorage.getItem('stark_token')) finish()
    else setStep(3)
  }

  const request = async () => {
    if (mode === 'register' && !name.trim()) return setMsg(t('auth.enterName'))
    if (!/^09\d{9}$/.test(mobile)) return setMsg(t('auth.badMobile'))
    setBusy(true); setMsg('')
    try {
      const r = await apiFetch('/api/auth/request-otp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mobile, name, mode }) })
      const j = await r.json()
      if (!r.ok) return setMsg(j.error || 'خطا')
      setMsg((j.debugCode ? `کد: ${j.debugCode}` : '') || t('auth.sendCode'))
      setPhase('code')
    } catch (e: any) { setMsg(e.message) }
    finally { setBusy(false) }
  }

  const verify = async () => {
    setBusy(true)
    try {
      const r = await apiFetch('/api/auth/verify-otp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mobile, code, name }) })
      const j = await r.json()
      if (!r.ok) return setMsg(j.error)
      localStorage.setItem('stark_token', j.token)
      localStorage.setItem('stark_mobile', j.mobile)
      localStorage.setItem('stark_name', j.name)
      window.dispatchEvent(new CustomEvent('stark:welcome', { detail: { name: j.name, mobile: j.mobile, ip: j.ip } }))
      finish()
    } catch (e: any) { setMsg(e.message) }
    finally { setBusy(false) }
  }

  return (
    <div className="fixed inset-0 z-[180] flex items-center justify-center p-4 overflow-auto bg-[#05070E]">
      <div className="gt-orb gt-orb-gold" />
      <div className="gt-orb gt-orb-blue" />
      <div className="relative z-10 w-full max-w-[560px] glass rounded-3xl p-6 md:p-8 border border-[#D4AF37]/25">
        <div className="flex gap-2 mb-6">
          {[1, 2, 3].map(n => (
            <div key={n} className={`h-1.5 flex-1 rounded-full ${n <= step ? 'bg-gradient-to-r from-[#D4AF37] to-[#FFD86B]' : 'bg-white/10'}`} />
          ))}
        </div>

        {step === 1 && (
          <>
            <h2 className="text-2xl font-black gold-text">{t('onboard.lang')}</h2>
            <p className="text-sm text-white/45 mt-1 mb-4">{t('settings.languageDesc')}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[50vh] overflow-auto">
              {LANGUAGES.map(l => (
                <button key={l.code} onClick={() => setLang(l.code as LangCode)}
                  className={`text-start px-4 py-3 rounded-xl border no-drag ${lang === l.code ? 'border-[#D4AF37] bg-[#D4AF37]/15' : 'border-white/10 bg-white/5'}`}>
                  <span className="text-lg">{l.flag}</span>
                  <span className="ms-2 font-bold">{l.native}</span>
                  <span className="block text-[11px] text-white/40">{l.name}</span>
                </button>
              ))}
            </div>
            <label className="block text-sm font-bold mt-4">نام نمایشی</label>
            <input value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="مثلاً Stark" className="mt-2 w-full px-3 py-3 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm" />
            <button onClick={() => {
              if(!displayName.trim()){ setMsg('نام نمایشی را وارد کن'); return }
              setSettings({ nickname: displayName.trim() })
              localStorage.setItem('stark_lang_picked', '1')
              setMsg(''); setStep(2)
            }}
              className="mt-5 w-full py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-black btn-animate">{t('onboard.next')}</button>
            {msg && <div className="mt-3 text-xs text-red-400">{msg}</div>}
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="text-2xl font-black gold-text">{t('onboard.gta')}</h2>
            <p className="text-sm text-white/45 mt-1 mb-4">{t('onboard.gtaHint')}</p>
            <input dir="ltr" value={path} onChange={e => setPath(e.target.value)}
              className="w-full px-3 py-3 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm ltr" placeholder="C:\\Program Files\\Rockstar Games\\Grand Theft Auto V" />
            <div className="flex gap-2 mt-3">
              <button onClick={pickFolder} className="flex-1 py-2.5 rounded-xl bg-white/10 font-bold text-sm">{t('common.select')}</button>
              <button onClick={async () => { const p = await (window as any).gtmp?.detectGtaPath?.(); if (p) setPath(p) }}
                className="flex-1 py-2.5 rounded-xl bg-white/10 font-bold text-sm">{t('settings.detectGta')}</button>
            </div>
            {msg && <div className="mt-3 text-xs text-red-400">{msg}</div>}
            <button onClick={nextFromGta} className="mt-5 w-full py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-black btn-animate">{t('onboard.next')}</button>
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="text-2xl font-black gold-text">{t('onboard.auth')}</h2>
            <div className="flex gap-2 mt-4">
              <button onClick={() => { setMode('register'); setPhase('phone') }} className={`flex-1 py-2 rounded-xl text-xs font-bold ${mode === 'register' ? 'bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black' : 'bg-white/10'}`}>{t('auth.noAccount')}</button>
              <button onClick={() => { setMode('login'); setPhase('phone') }} className={`flex-1 py-2 rounded-xl text-xs font-bold ${mode === 'login' ? 'bg-gradient-to-r from-[#0EA5E9] to-[#06B6D4]' : 'bg-white/10'}`}>{t('auth.haveAccount')}</button>
            </div>
            {phase === 'phone' ? (
              <>
                {mode === 'register' && <input value={name} onChange={e => setName(e.target.value)} placeholder={t('auth.name')} className="mt-4 w-full px-3 py-3 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm" />}
                <input value={mobile} onChange={e => setMobile(e.target.value)} placeholder="09xxxxxxxxx" dir="ltr" className="mt-3 w-full px-3 py-3 rounded-xl bg-[#0B0F1E] border border-white/10 text-sm ltr" />
                <button onClick={request} disabled={busy} className="mt-3 w-full py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD86B] text-black font-black disabled:opacity-50">{busy ? t('common.loading') : t('auth.sendCode')}</button>
              </>
            ) : (
              <>
                <input value={code} onChange={e => setCode(e.target.value)} placeholder={t('auth.code')} dir="ltr" className="mt-4 w-full px-3 py-3 rounded-xl bg-[#0B0F1E] border border-white/10 text-center tracking-[0.3em]" />
                <button onClick={verify} disabled={busy} className="mt-3 w-full py-3 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#06B6D4] font-black disabled:opacity-50">{t('auth.verify')}</button>
              </>
            )}
            {msg && <div className="mt-3 text-xs p-2 rounded-lg bg-white/5">{msg}</div>}
          </>
        )}
      </div>
    </div>
  )
}
