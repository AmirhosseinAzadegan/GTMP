const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const validateNativeClient = require('./validate-native-client.cjs')

const root = path.join(__dirname, '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const unpacked = path.join(root, 'release', 'win-unpacked', 'resources')
if (!fs.existsSync(unpacked)) {
  throw new Error('integrity generation failed: release/win-unpacked/resources missing')
}

validateNativeClient(path.join(unpacked, 'native-client'))

function walk(dir, base, out) {
  for (const n of fs.readdirSync(dir)) {
    if (n === 'locales') continue
    const p = path.join(dir, n)
    const st = fs.statSync(p)
    const rel = path.relative(base, p).replace(/\\/g, '/')
    if (st.isDirectory()) walk(p, base, out)
    else if (/\.(asar|js|exe|dll|node|html|bin)$/i.test(n) || n === 'app.asar') {
      const h = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')
      out.push({ path: rel, sha256: h, size: st.size })
    }
  }
}

const files = []
walk(unpacked, unpacked, files)
const manifest = {
  version: pkg.version,
  setupUrl: `https://cdn.gtmp.ir/launcher/GTMP-Setup-${pkg.version}.exe`,
  files,
}
const out = path.join(root, 'release', 'integrity.json')
fs.writeFileSync(out, JSON.stringify(manifest, null, 2))
console.log('wrote', out, files.length, 'files', 'v' + pkg.version)
