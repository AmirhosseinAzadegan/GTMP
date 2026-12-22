// GT (GTMP) API helper — مقاوم در شرایط اینترنت ملی
// مسیر اصلی: https://master.gtmp.ir (دامنه .ir روی VPS داخل ایران)
// این مسیر در حالت توسعه هم باید مستقیم به مستر واقعی برود؛ در غیر این صورت
// درخواست /api به پروکسی وایت محلی می‌رسد و بدون اجرای مستر محلی پاسخ JSON ندارد.
// برای اجرای آفلاین مستر محلی می‌توان VITE_MASTER=http://localhost:3001 گذاشت.
// مسیر پشتیبان: http://IP (وقتی VITE_FALLBACK_IP در بیلد ست شود)
//   ⚠ فرمت: http://185.x.x.x (بدون پورت = 80 پشت nginx — پورت 3001 در فایروال بسته است)
//   سناریو: اختلال DNS داخلی یا فیلتر دامنه → لانچر خودکار مستقیم با IP ادامه می‌دهد

const PRIMARY = (import.meta.env.VITE_MASTER || 'https://master.gtmp.ir') as string
const FALLBACK_IP = (import.meta.env.VITE_FALLBACK_IP || '') as string

// تایم‌اوت کوتاه — در قطعی، سوییچ به IP پشتیبان سریع انجام می‌شود (نه معطلی طولانی)
async function fetchT(url: string, opts: RequestInit, ms = 20000): Promise<Response>{
  const ctrl = new AbortController()
  const t = setTimeout(()=> ctrl.abort(), ms)
  try{ return await fetch(url, { ...opts, signal: ctrl.signal }) }
  finally{ clearTimeout(t) }
}

// شناسه دستگاه — از الکترون (فایل سیستمی) یا fallback مرورگر
let _device: string | null = null
export async function starkDeviceId(): Promise<string> {
  if(_device) return _device
  try{
    const host = typeof window !== 'undefined' ? window.gtmp : undefined
    if(host?.getDeviceId){
      const d = await host.getDeviceId()
      _device = d
      localStorage.setItem('stark_device', d)
      return d
    }
  }catch{}
  _device = localStorage.getItem('stark_device')
  if(!_device){ const d = 'web-' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('stark_device', d); _device = d }
  return _device
}

export async function apiFetch(path: string, opts: RequestInit = {}): Promise<Response> {
  const url = PRIMARY ? `${PRIMARY}${path}` : path
  const headers = new Headers(opts.headers || {})
  try{ headers.set('X-Stark-Device', await starkDeviceId()) }catch{}
  try{
    const r = await fetchT(url, { ...opts, headers })
    return r
  } catch(e){
    // اینترنت ملی / قطع DNS: سوییچ مستقیم به IP پشتیبان
    if(PRIMARY && FALLBACK_IP){
      try{
        const r2 = await fetchT(`${FALLBACK_IP}${path}`, { ...opts, headers }, 6000)
        if(!r2.ok) throw new Error(String(r2.status))
        return r2
      }catch{}
    }
    throw e
  }
}
