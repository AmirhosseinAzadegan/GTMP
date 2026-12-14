export function asset(p: string) {
  const rel = String(p || '').replace(/^\//, '')
  const base = import.meta.env.BASE_URL || './'
  return `${base}${rel}`
}
