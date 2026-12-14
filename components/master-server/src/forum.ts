import { Router } from 'express'
import { verifyUserToken, sanitizeString } from './security.js'
import { hydrate, registerPersist } from './persist.js'

const r = Router()
type Post = { id: string, author: string, mobile: string, title: string, body: string, at: number }
const posts: Post[] = []
hydrate<any>('forum_posts', (d) => { if (Array.isArray(d)) posts.push(...d.slice(-500)) })
registerPersist('forum_posts', () => posts.slice(-500))

r.get('/posts', (_req, res) => {
  res.json({ posts: posts.slice(-100).reverse().map(({ mobile, ...p }) => ({ ...p, mobile: mobile.slice(0, 4) + '***' })) })
})
r.post('/posts', (req, res) => {
  const user = verifyUserToken(req.headers.authorization)
  if (!user) return res.status(401).json({ error: 'با شماره موبایل وارد شو' })
  const title = sanitizeString(req.body?.title, 80)
  const body = sanitizeString(req.body?.body, 4000)
  if (title.length < 3 || body.length < 3) return res.status(400).json({ error: 'عنوان و متن را کامل بنویس' })
  const p: Post = { id: Date.now().toString(36), author: user.name || 'کاربر', mobile: user.mobile, title, body, at: Date.now() }
  posts.push(p)
  res.json({ ok: true, post: { ...p, mobile: p.mobile.slice(0, 4) + '***' } })
})
export default r
