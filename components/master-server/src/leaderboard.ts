import { Router } from 'express'

const r = Router()

type Entry = { mobile:string, name:string, minutes:number, lastSeen:number }
const board = new Map<string, Entry>()

// seed demo
board.set('09120000001', { mobile:'09120000001', name:'امیرحسین آزادگان', minutes: 3420, lastSeen: Date.now() })
board.set('09120000002', { mobile:'09120000002', name:'علی رضایی', minutes: 2890, lastSeen: Date.now() })
board.set('09120000003', { mobile:'09120000003', name:'سارا احمدی', minutes: 2100, lastSeen: Date.now() })

// heartbeat from launcher when playing — adds minutes
r.post('/heartbeat', (req,res)=>{
  const { mobile, name, minutes=1 } = req.body
  if(!mobile) return res.status(400).json({error:'mobile'})
  const cur = board.get(mobile) || { mobile, name: name||'کاربر', minutes:0, lastSeen: Date.now() }
  cur.minutes += Number(minutes)||1
  cur.name = name || cur.name
  cur.lastSeen = Date.now()
  board.set(mobile, cur)
  res.json({ ok:true, minutes: cur.minutes })
})

// get leaderboard sorted by playtime
r.get('/', (_req,res)=>{
  const list = [...board.values()].sort((a,b)=> b.minutes - a.minutes).slice(0,100)
  const out = list.map(e=> ({
    name: e.name,
    mobileMask: '****'+ e.mobile.slice(-4),
    mobileFull: e.mobile, // only for admin, mask for public
    hours: Math.floor(e.minutes/60),
    minutes: e.minutes % 60,
    totalMinutes: e.minutes
  }))
  res.json({ leaderboard: out })
})

r.get('/my/:mobile', (req,res)=>{
  const e = board.get(req.params.mobile)
  if(!e) return res.status(404).json({error:'not found'})
  res.json(e)
})

export default r
export { board }
