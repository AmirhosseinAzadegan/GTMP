import { Router } from 'express'
import { verifyUserToken } from './security.js'
import { hydrate, registerPersist, mapToObj, objToMap } from './persist.js'

const r = Router()

type Comment = { id:string, serverId:string, author:string, mobile:string, text:string, strengths:string, weaknesses:string, at:number }

const store = new Map<string, Comment[]>()
export const allComments: Comment[]=[]

// simple profanity lists — English / Persian / Finglish
const BANNED = [
  // English
  'fuck','shit','bitch','asshole','bastard','dick','pussy','cunt','motherfucker','fucking',
  // Persian
  'کس','کون','جنده','حرومزاده','مادرجنده','خواهرجنده','بی ناموس','بیناموس','کص','کیر','تخم','گایید','گاییدی',
  // Finglish
  'kos','koon','jende','haroomzade','koskesh','kirkhar','madarjende','khaharjende','binamoos','kose','kiri'
]

function containsProfanity(s:string){
  const low = s.toLowerCase()
  return BANNED.some(w=> low.includes(w.toLowerCase()))
}

r.get('/:serverId', (req,res)=>{
  const list = store.get(req.params.serverId) || []
  res.json({ comments: list.slice(-100).reverse() })
})

r.post('/:serverId', (req,res)=>{
  let { text, strengths, weaknesses, author, mobile } = req.body
  // Sanitize — strip HTML tags and limit length (XSS protection)
  const sanitize = (s:any)=> String(s||'').replace(/[<>`]/g,'').trim().slice(0,800)
  text = sanitize(text); strengths = sanitize(strengths); weaknesses = sanitize(weaknesses); author = sanitize(author).slice(0,40)
  const user = verifyUserToken(req.headers.authorization)
  if(!user) return res.status(401).json({error:'باید لاگین کنی — توکن نامعتبر'})
  if(!mobile || mobile !== user.mobile) return res.status(403).json({error:'توکن مال این شماره نیست'})
  if(!text || text.length<3) return res.status(400).json({error:'متن کامنت کوتاهه'})
  if(text.length>800) return res.status(400).json({error:'کامنت خیلی طولانیه'})
  const combined = `${text} ${strengths||''} ${weaknesses||''}`
  if(containsProfanity(combined)) return res.status(400).json({error:'کامنت حاوی الفاظ نامناسب است — لطفاً محترمانه بنویسید'})
  const c: Comment = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2,6),
    serverId: req.params.serverId,
    author: author || 'کاربر',
    mobile,
    text,
    strengths: strengths || '',
    weaknesses: weaknesses || '',
    at: Date.now()
  }
  const list = store.get(req.params.serverId) || []
  list.push(c); store.set(req.params.serverId, list); allComments.push(c)
  res.json({ ok:true, comment: c })
})

// --- persistence ---
hydrate<any>('comments', (d)=>{ for(const [k,v] of (Object.entries(d||{}) as [string,any][])) store.set(k, v) })
registerPersist('comments', ()=> mapToObj(store))

export default r
