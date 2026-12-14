import type { Request, Response, NextFunction } from 'express'
import crypto from 'crypto'
import { activeBan } from './bans.js'

// --- Helmet-like headers ---
export function helmetHeaders(_req: Request, res: Response, next: NextFunction){
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('X-XSS-Protection', '1; mode=block')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://master.gtmp.ir https://cdn.gtmp.ir https://dev.gtmp.ir")
  next()
}

// --- Secrets enforcement ---
export const JWT_SECRET = process.env.JWT_SECRET || 'gtmp-jwt-secret-change-me-32chars'
export function enforceSecrets(){
  if(process.env.NODE_ENV === 'production' && JWT_SECRET === 'gtmp-jwt-secret-change-me-32chars'){
    console.error('✗ امنیت: JWT_SECRET پیش‌فرض در production ممنوع است — env را تنظیم کن و ری‌استارت کن.')
    process.exit(1)
  }
}

// --- User tokens (HMAC signed — issued after OTP verify) ---
export function signUserToken(payload: Record<string, any>): string {
  const body = Buffer.from(JSON.stringify({ ...payload, iat: Date.now() })).toString('base64url')
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(body).digest('base64url')
  return body + '.' + sig
}
export function verifyUserToken(token: string | undefined): { mobile: string, name?: string } | null {
  if(!token) return null
  const [body, sig] = token.replace('Bearer ', '').split('.')
  if(!body || !sig) return null
  const expect = crypto.createHmac('sha256', JWT_SECRET).update(body).digest('base64url')
  if(sig !== expect) return null
  try{
    const p = JSON.parse(Buffer.from(body, 'base64url').toString())
    if(!p.mobile || !/^09\d{9}$/.test(p.mobile)) return null
    // بن دستی: توکن بن‌شده‌ها در همه‌جا بی‌اعتبار است — قابل دورزدن نیست
    if(activeBan(p.mobile)) return null
    return p
  }catch{ return null }
}
// Express middleware: requires valid user token; sets req.user
export function userAuth(req: any, _res: Response, next: NextFunction){
  const p = verifyUserToken(req.headers.authorization)
  if(!p) return _res.status(401).json({ error: 'توکن نامعتبر — دوباره لاگین کن' })
  req.user = p
  next()
}

// --- Simple in-memory rate limiter ---
type Bucket = { count:number, reset:number }
const buckets = new Map<string, Bucket>()
export function rateLimit({ windowMs=60000, max=30, keyFn=(req:Request)=> req.ip || req.socket.remoteAddress || 'global' }: { windowMs?:number, max?:number, keyFn?: (req:Request)=>string } = {}){
  return (req:Request, res:Response, next:NextFunction)=>{
    const key = keyFn(req)
    const now = Date.now()
    let b = buckets.get(key)
    if(!b || now > b.reset){ b = { count:0, reset: now+windowMs }; buckets.set(key,b) }
    b.count++
    if(b.count > max){
      res.setHeader('Retry-After', String(Math.ceil((b.reset - now)/1000)))
      return res.status(429).json({ error: 'تعداد درخواست زیاد — لطفاً کمی صبر کن', retryAfter: Math.ceil((b.reset-now)/1000) })
    }
    next()
  }
}

// --- Input sanitizers ---
export function sanitizeString(s:any, maxLen=500){
  if(typeof s !== 'string') return ''
  return s.trim().slice(0, maxLen).replace(/[<>`]/g,'')
}
export function sanitizeMobile(m:any){
  const s = String(m||'').replace(/\D/g,'')
  return s.slice(0,11)
}
export function isValidMobile(m:string){ return /^09\d{9}$/.test(m) }

// --- Global error handler for JSON limits etc ---
export function errorHandler(err:any, _req:Request, res:Response, _next:NextFunction){
  if(err?.type==='entity.too.large') return res.status(413).json({ error: 'حجم درخواست زیاد' })
  console.error('[security]', err)
  res.status(500).json({ error: 'خطای سرور' })
}
