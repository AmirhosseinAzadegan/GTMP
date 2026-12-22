import { asset } from '../lib/asset'
import { Minus, Square, X, Menu } from 'lucide-react'

export default function TitleBar({ onMenu }: { onMenu?: () => void }) {
  const host = typeof window !== 'undefined' ? window.gtmp : undefined
  const hasNativeHost = !!host
  const act = (fn: 'minimize' | 'maximize' | 'close') => () => { void host?.[fn]?.() }

  return (
    <div
      className="drag h-9 flex items-center justify-between px-3 bg-[#05070E]/95 backdrop-blur-xl border-b border-white/[0.06] sticky top-0 z-50"
      onMouseDown={(event) => {
        if (event.button !== 0 || (event.target as HTMLElement).closest('.no-drag')) return
        void host?.startDrag?.()
      }}
    >
      <div className="flex items-center gap-3">
        <button onClick={onMenu} className="no-drag w-8 h-7 grid place-items-center hover:bg-white/10 rounded-md transition lg:hidden"><Menu className="w-5 h-5"/></button>
        <button onClick={onMenu} className="no-drag hidden lg:grid w-8 h-7 place-items-center hover:bg-white/10 rounded-md transition"><Menu className="w-5 h-5"/></button>
        <img src={asset("icon.png")} alt="GT" className="w-7 h-7 rounded-lg object-contain bg-black border border-white/10" />
        <span className="font-display font-extrabold tracking-widest text-sm">
          <span className="text-white">G</span><span className="gold-text">T</span>
          <span className="ml-2 text-[10px] tracking-[0.32em] text-[#38BDF8] font-sans font-bold">GTMP</span>
        </span>
        <span className="hidden md:inline text-[10px] px-2.5 py-1 rounded-full bg-gradient-to-r from-[#D4AF37]/15 to-[#0EA5E9]/15 text-white/70 border border-white/5">StarkGuard ON • TXD 12000</span>
      </div>
      {hasNativeHost && (
        <div className="no-drag flex items-center gap-1">
          <button onClick={act('minimize')} className="w-8 h-7 grid place-items-center hover:bg-white/10 rounded-md transition"><Minus className="w-4 h-4" /></button>
          <button onClick={act('maximize')} className="w-8 h-7 grid place-items-center hover:bg-white/10 rounded-md transition"><Square className="w-3.5 h-3.5" /></button>
          <button onClick={act('close')} className="w-8 h-7 grid place-items-center hover:bg-red-500 rounded-md transition"><X className="w-4 h-4" /></button>
        </div>
      )}
    </div>
  )
}
