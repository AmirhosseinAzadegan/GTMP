import { Router } from 'express'
const r = Router()

// Fully independent GTMP artifacts — own engine builds hosted on cdn.gtmp.ir
// StarkServer (this repo /server) + StarkClient (this repo /client) — no external platform
const CDN = process.env.ARTIFACT_CDN || 'https://cdn.gtmp.ir/artifacts/gtmp'

r.get('/health', (_req, res) => res.json({ ok: true, cdn: CDN, independent: true, creator: 'Amirhossein Azadegan', website: 'https://amirazadegan.ir' }))

r.get('/api/builds', (_req, res) => {
  res.json({
    app: 'gtmp',
    independent: true,
    engine: 'stark-engine',          // own engine — not FXServer
    builds: [
      // Dedicated server (Node.js — runs anywhere)
      { id: '0.1.5', channel: 'master', platform: 'windows', component: 'starkserver', url: `${CDN}/starkserver/0.1.5/windows.zip` },
      { id: '0.1.0', channel: 'master', platform: 'linux', component: 'starkserver', url: `${CDN}/starkserver/0.1.0/linux.tar.xz` },
      { id: '0.1.5', channel: 'recommended', platform: 'windows', component: 'starkserver', url: `${CDN}/starkserver/0.1.5/windows.zip`, note: 'txAdmin off + monitor stub + rpc_natives' },
      { id: '0.1.0', channel: 'master', platform: 'windows', component: 'starkclient', url: `${CDN}/starkclient/0.1.0/windows.zip`, note: 'starkboot.exe + starkclient.dll' },
    ],
    source: 'https://github.com/AmirhosseinAzadegan/starkmp',
    note: 'GTMP independent artifacts — built from this repository, hosted on own CDN'
  })
})

export default r
