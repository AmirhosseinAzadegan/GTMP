import { Router } from 'express'
import { verifyUserToken } from './security.js'
import { accounts } from './auth.js'
import { hydrate, registerPersist, mapToObj } from './persist.js'

const r = Router()

// mobile -> [{mobile, name, since}]
const friends = new Map<string, { mobile: string, name: string, since: number }[]>()

// ── لینک دوستی: دو طرفه ──
function addFriend(a: string, b: string, bName: string){
  const list = friends.get(a) || []
  if(!list.some(f=> f.mobile===b)) list.push({ mobile: b, name: bName, since: Date.now() })
  friends.set(a, list)
}
function removeFriend(a: string, b: string){
  const list = friends.get(a) || []
  friends.set(a, list.filter(f=> f.mobile!==b))
}

// اضافه کردن دوست (با توکن خود کاربر)
r.post('/add', (req,res)=>{
  const user = verifyUserToken(req.headers.authorization)
  if(!user) return res.status(401).json({error:'باید لاگین کنی — توکن نامعتبر'})
  const { friendMobile } = req.body
  if(!friendMobile || !/^09\d{9}$/.test(friendMobile)) return res.status(400).json({error:'شماره دوست معتبر نیست (09xxxxxxxxx)'})
  if(friendMobile === user.mobile) return res.status(400).json({error:'خودت رو نمی‌تونی اضافه کنی 😄'})
  const friendAcc = accounts.get(friendMobile)
  if(!friendAcc) return res.status(404).json({error:'این شماره تو GTMP ثبت‌نام نکرده'})
  const mine = friends.get(user.mobile) || []
  if(mine.length >= 50) return res.status(400).json({error:'حداکثر ۵۰ دوست'})
  addFriend(user.mobile, friendMobile, friendAcc.name)
  addFriend(friendMobile, user.mobile, user.name || 'کاربر')
  res.json({ ok:true, friend: { mobile: friendMobile, name: friendAcc.name } })
})

r.post('/remove', (req,res)=>{
  const user = verifyUserToken(req.headers.authorization)
  if(!user) return res.status(401).json({error:'توکن نامعتبر'})
  const { friendMobile } = req.body
  if(!friendMobile) return res.status(400).json({error:'friendMobile لازم است'})
  removeFriend(user.mobile, friendMobile)
  removeFriend(friendMobile, user.mobile)
  res.json({ ok:true })
})

// لیست دوستان + حضور زنده (روی کدوم سرور دارن بازی می‌کنن)
r.get('/', (req,res)=>{
  const user = verifyUserToken(req.headers.authorization)
  if(!user) return res.status(401).json({error:'توکن نامعتبر'})
  const list = friends.get(user.mobile) || []
  const registry = (global as any).__starkRegistry as Map<string, any> | undefined
  const result = list.map(f=>{
    const acc = accounts.get(f.mobile)
    let playingOn: string | null = null
    let playingIp: string | null = null
    if(registry && acc?.name){
      for(const v of registry.values()){
        if(Array.isArray(v.onlinePlayers) && v.onlinePlayers.some((p:any)=> p.name === acc.name)){
          playingOn = v.name; playingIp = `${v.ip}:${v.port}`; break
        }
      }
    }
    return { ...f, online: !!(playingOn || acc?.lastLoginAt && Date.now()-acc.lastLoginAt < 300000), playingOn, playingIp }
  })
  res.json({ friends: result })
})

// --- persistence ---
hydrate<any>('friends', (d)=>{ for(const [k,v] of (Object.entries(d||{}) as [string, any[]][])) friends.set(k, v) })
registerPersist('friends', ()=> mapToObj(friends))

export default r
