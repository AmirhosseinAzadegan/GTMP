import { hydrate, registerPersist } from './persist.js'

/** mobile -> serverId -> 'up'|'down'  — هر اکانت یک رای برای هر سرور */
const ballot = new Map<string, Record<string, 'up'|'down'>>()
const tally = new Map<string, { up: number, down: number }>()

hydrate<any>('votes_ballot', (d)=>{ for(const [k,v] of Object.entries(d||{})) ballot.set(k, v as any) })
hydrate<any>('votes_tally', (d)=>{ for(const [k,v] of Object.entries(d||{})) tally.set(k, v as any) })
registerPersist('votes_ballot', ()=> Object.fromEntries(ballot))
registerPersist('votes_tally', ()=> Object.fromEntries(tally))

function recount(serverId: string){
  let up=0, down=0
  for(const rec of ballot.values()){
    if(rec[serverId]==='up') up++
    else if(rec[serverId]==='down') down++
  }
  tally.set(serverId, { up, down })
  return { up, down }
}

export function voteOnce(mobile: string, serverId: string, dir: 'up'|'down'){
  const rec = ballot.get(mobile) || {}
  if(rec[serverId]) return { ok:false as const, error:'برای این سرور قبلاً رای دادی', ...getTally(serverId) }
  rec[serverId] = dir
  ballot.set(mobile, rec)
  return { ok:true as const, ...recount(serverId) }
}

export function getTally(serverId: string){
  return tally.get(serverId) || { up:0, down:0 }
}
