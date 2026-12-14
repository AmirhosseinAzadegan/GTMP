import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX, Music2 } from 'lucide-react'

export default function AmbientPlayer(){
  const ref = useRef<HTMLAudioElement>(null)
  const [muted, setMuted] = useState(false)
  const [playing, setPlaying] = useState(false)

  useEffect(()=>{
    const a = ref.current
    if(!a) return
    a.volume = 0.18
    a.loop = true
    const tryPlay = () => { a.play().then(()=>setPlaying(true)).catch(()=>{}) }
    const onFirst = () => { tryPlay(); document.removeEventListener('click', onFirst); document.removeEventListener('keydown', onFirst) }
    document.addEventListener('click', onFirst)
    document.addEventListener('keydown', onFirst)
    tryPlay()
    const onEnter = () => { a.pause(); setPlaying(false) }
    window.addEventListener('stark:enterGame' as any, onEnter)
    return ()=> { document.removeEventListener('click', onFirst); document.removeEventListener('keydown', onFirst); window.removeEventListener('stark:enterGame' as any, onEnter) }
  },[])

  const toggle = () => {
    const a = ref.current
    if(!a) return
    if(muted){ a.muted=false; setMuted(false); a.play().catch(()=>setPlaying(true)) }
    else { a.muted=true; setMuted(true) }
  }

  return (
    <div className="flex items-center gap-2">
      <audio ref={ref} src="/ambient/neon-nights.wav" preload="auto" />
      <button onClick={toggle} className="w-8 h-8 grid place-items-center rounded-full bg-white/5 border border-white/10 hover:bg-white/10 transition btn-animate">
        {muted ? <VolumeX className="w-4 h-4 text-white/60"/> : <Volume2 className="w-4 h-4 text-[#FFD86B]"/>}
      </button>
      <span className="hidden lg:flex items-center gap-1 text-[11px] text-white/40"><Music2 className="w-3 h-3"/> {playing && !muted ? 'TLOU Ambient • تا ورود به بازی' : 'کلیک برای پخش'}</span>
    </div>
  )
}
