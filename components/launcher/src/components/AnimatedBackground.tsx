// پس‌زمینه متحرک GT — گلوله‌های نور طلایی/آبی + شبکه متحرک + ذرات + پرتو اسکن
import { useMemo } from 'react'

export default function AnimatedBackground(){
  // ذرات قطعی (deterministic) — هر رفرش عوض نشود تا حس ثبات بدهد
  const particles = useMemo(()=> Array.from({ length: 18 }, (_, i)=>{
    const seed = (i * 2654435761) % 1000 / 1000
    return {
      left: `${(seed * 100).toFixed(1)}%`,
      size: 2 + ((i * 7) % 4),
      delay: `${(seed * -18).toFixed(1)}s`,
      duration: `${14 + ((i * 13) % 14)}s`,
      gold: i % 3 !== 0,
    }
  }), [])

  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none" aria-hidden="true">
      {/* هاله‌های نورانی شناور */}
      <div className="gt-orb gt-orb-gold" />
      <div className="gt-orb gt-orb-blue" />
      <div className="gt-orb gt-orb-gold2" />
      <div className="gt-orb gt-orb-blue2" />

      {/* شبکه‌ی متحرک (پرسپکتیو) */}
      <div className="gt-grid" />

      {/* پرتو اسکن عمودی */}
      <div className="gt-beam" />

      {/* ذرات بال‌کننده */}
      {particles.map((p, i)=>(
        <span key={i} className={`gt-particle ${p.gold ? 'gt-p-gold' : 'gt-p-blue'}`}
          style={{ left: p.left, width: p.size, height: p.size, animationDelay: p.delay, animationDuration: p.duration }} />
      ))}

      {/* وینیت برای خوانایی محتوا */}
      <div className="gt-vignette" />
    </div>
  )
}
