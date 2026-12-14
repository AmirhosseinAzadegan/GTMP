import { asset } from '../lib/asset'
import { useI18n } from '../lib/i18n'

export default function About(){
  const { t } = useI18n()
  return (
    <div className="max-w-[760px] mx-auto space-y-4">
      <div className="glass rounded-2xl p-8 text-center">
        <img src={asset("logo.png")} alt="GT" className="w-28 h-28 mx-auto rounded-2xl object-contain bg-black border border-[#D4AF37]/20 shadow-[0_0_30px_rgba(212,175,55,0.25)]"/>
        <h2 className="mt-4 text-2xl font-display font-extrabold tracking-widest">GT <span className="gold-text">GTMP</span></h2>
        <div className="text-[#0EA5E9] tracking-[0.4em] text-xs font-bold">BLACK GOLD BLUE EDITION</div>
        <p className="text-sm text-white/60 leading-7 mt-4 max-w-[560px] mx-auto">پلتفرم مولتی‌پلیر کاملاً مستقل GTA V — لانچر GT با تمرکز بر پایداری (TXD 30000)، امنیت (StarkGuard) و زیرساخت ایرانی — بدون هیچ اتکایی به لانچرهای خارجی.</p>
        <div className="mt-6 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-black/30 p-3 border border-white/5"><div className="font-bold">1.0.0</div><div className="text-xs text-white/40">نسخه</div></div>
          <div className="rounded-xl bg-black/30 p-3 border border-[#D4AF37]/20"><div className="font-bold">GTMP</div><div className="text-xs text-white/40">GT</div></div>
          <div className="rounded-xl bg-black/30 p-3 border border-[#0EA5E9]/20"><div className="font-bold">2026</div><div className="text-xs text-white/40">ایران</div></div>
        </div>
        <div className="mt-6 p-4 rounded-xl bg-gradient-to-r from-[#D4AF37]/10 to-[#0EA5E9]/10 border border-white/5 text-sm">
          <div className="font-bold">سازنده</div>
          <div className="mt-1"><a href="https://amirazadegan.ir" target="_blank" className="text-[#FFD86B] hover:underline font-bold">امیرحسین آزادگان</a> — <span className="text-white/60">amirazadegan.ir</span></div>
          <div className="text-xs text-white/40 mt-1">تمامی حقوق مادی و معنوی GT/GTMP متعلق به امیرحسین آزادگان است.</div>
        </div>
      </div>
      <div className="glass rounded-2xl p-6 text-sm leading-8 text-white/60">
        <h3 className="font-bold text-white">پشتیبانی</h3>
        <p className="mt-2">وبسایت: <a href="https://amirazadegan.ir" target="_blank" className="text-[#38BDF8] underline">amirazadegan.ir</a> — ایمیل: support@gtmp.ir — دیسکورد: discord.gg/gtmp</p>
      </div>
    </div>
  )
}
