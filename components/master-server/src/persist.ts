// Persistence — master-server state survives restarts (own infra, zero native deps)
// Strategy: hydrate structures at boot from data/master.json + autosave every 20s + save on SIGTERM/SIGINT
import fs from 'fs'
import path from 'path'

type Provider = { name: string, get: () => any }
const providers: Provider[] = []
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data')
const FILE = path.join(DATA_DIR, 'master.json')

let cache: Record<string, any> | null = null
function readAll(): Record<string, any> {
  if(cache) return cache
  cache = {}
  for(const f of [FILE, FILE + '.bak']){          // fallback: اگر اصلی خراب بود، بکاپ
    try{
      cache = JSON.parse(fs.readFileSync(f, 'utf-8'))
      if(f !== FILE) console.warn(`[persist] فایل اصلی خراب بود — از ${f} بازیابی شد`)
      break
    }catch{}
  }
  return cache!
}

/** load a named slice at boot — call at module init */
export function hydrate<T>(name: string, apply: (data: T) => void){
  const all = readAll()
  if(all[name] !== undefined){
    try{ apply(all[name]) }catch(e){ console.error(`[persist] hydrate ${name} failed`, e) }
  }
}
/** register current-state getter for autosave */
export function registerPersist(name: string, get: () => any){
  providers.push({ name, get })
}

export function startAutoSave(intervalMs = 20_000){
  const save = () => {
    try{
      fs.mkdirSync(DATA_DIR, { recursive: true })
      const out: Record<string, any> = { savedAt: Date.now() }
      for(const p of providers) out[p.name] = p.get()
      // اتمیک: ابتدا فایل موقت، سپس rename — در قطع برق فایل اصلی سالم می‌ماند
      const tmp = FILE + '.tmp'
      fs.writeFileSync(tmp, JSON.stringify(out))
      try{ if(fs.existsSync(FILE)) fs.copyFileSync(FILE, FILE + '.bak') }catch{}
      fs.renameSync(tmp, FILE)
    }catch(e:any){ console.error('[persist] save failed:', e.message) }
  }
  setInterval(save, intervalMs).unref?.()
  for(const sig of ['SIGINT','SIGTERM'] as const){
    process.on(sig, () => { save(); process.exit(0) })
  }
  console.log(`[persist] فعال — ${FILE} (هر ${intervalMs/1000} ثانیه)`)
}

// Map <-> plain-object helpers
export function mapToObj<K extends string, V>(m: Map<K, V>){ return Object.fromEntries(m as any) }
export function objToMap<K extends string, V>(o: any): Map<K, V>{ return new Map(Object.entries(o || {}) as any) }
