import { useEffect, useState } from 'react'

const LINES = [
  'در حال بیدار کردن موتور طلایی…',
  'همگام‌سازی آسمان شب…',
  'بارگذاری تجربه لوکس GT…',
  'آماده‌سازی ورود به شهر…',
]

export default function SplashScreen({ onDone }: { onDone: () => void }) {
  const [pct, setPct] = useState(4)
  const [line, setLine] = useState(LINES[0])
  const [fade, setFade] = useState(false)

  useEffect(() => {
    const g = (window as any).gtmp
    g?.onProgress?.((p: { pct: number, text: string }) => {
      setPct((cur) => Math.max(cur, Math.min(92, p.pct)))
      if (p.text) setLine(p.text)
    })

    const started = Date.now()
    const MIN_MS = 3800
    const MAX_MS = 5200
    let done = false
    let repairDone = false

    const tick = setInterval(() => {
      const t = Date.now() - started
      const target = Math.min(96, 4 + (t / MIN_MS) * 92)
      setPct((cur) => Math.min(96, Math.max(cur + 0.4, target)))
      const i = Math.min(LINES.length - 1, Math.floor((t / MIN_MS) * LINES.length))
      setLine((cur) => (repairDone ? cur : LINES[i]))
    }, 40)

    const finish = () => {
      if (done) return
      done = true
      setPct(100)
      setLine('خوش آمدید')
      setFade(true)
      setTimeout(onDone, 420)
    }

    ;(async () => {
      try {
        const r = await Promise.race([
          g?.selfRepair?.() ?? Promise.resolve(null),
          new Promise((res) => setTimeout(() => res(null), 2800)),
        ])
        if (r && (r as any).updating) {
          setLine((r as any).message || 'نصب به‌روزرسانی…')
          repairDone = true
          return
        }
      } catch {}
      repairDone = true
    })()

    const ready = setInterval(() => {
      const elapsed = Date.now() - started
      if (elapsed >= MIN_MS && repairDone) {
        clearInterval(ready)
        finish()
      }
    }, 80)

    const watchdog = setTimeout(finish, MAX_MS)

    return () => {
      done = true
      clearInterval(tick)
      clearInterval(ready)
      clearTimeout(watchdog)
    }
  }, [onDone])

  return (
    <div className={`fixed inset-0 z-[200] flex flex-col items-center justify-center overflow-hidden bg-[#05070E] splash-root ${fade ? 'splash-out' : ''}`}>
      <div className="gt-orb gt-orb-gold" />
      <div className="gt-orb gt-orb-blue" />
      <div className="gt-orb gt-orb-gold2" />
      <div className="gt-grid" />
      <div className="gt-beam" />
      <div className="gt-vignette" />
      {Array.from({ length: 18 }).map((_, i) => (
        <span
          key={i}
          className={`gt-particle ${i % 2 ? 'gt-p-gold' : 'gt-p-blue'}`}
          style={{
            left: `${(i * 17) % 100}%`,
            width: i % 3 ? 3 : 2,
            height: i % 3 ? 3 : 2,
            animationDuration: `${7 + (i % 5)}s`,
            animationDelay: `${(i % 9) * 0.35}s`,
          }}
        />
      ))}
      <div className="relative z-10 flex flex-col items-center px-8 text-center splash-in">
        <div className="splash-ring mb-8">
          <div className="h-24 w-24 rounded-2xl bg-gradient-to-br from-[#D4AF37] to-[#FFD86B] grid place-items-center text-black font-black text-4xl shadow-[0_0_60px_rgba(212,175,55,0.65)]">
            GT
          </div>
        </div>
        <div className="text-5xl md:text-6xl font-black tracking-tight gold-text">GTMP</div>
        <div className="mt-2 text-sm tracking-[0.18em] text-[#FFD86B]/90">بست ایرانین لانچر</div>
        <div className="mt-3 text-sm text-white/45">یک تجربه بی‌نقص</div>
        <div className="mt-12 w-[min(420px,86vw)]">
          <div className="h-[3px] rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] via-[#FFD86B] to-[#0EA5E9] splash-bar"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="mt-3 flex justify-between text-[11px] text-white/40">
            <span>{line}</span>
            <span dir="ltr">{Math.round(pct)}%</span>
          </div>
        </div>
      </div>
    </div>
  )
}
