import sharp from 'sharp'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const src = path.resolve(__dirname, '../build/icon.png')

async function run(){
  if(!fs.existsSync(src)){ console.error('build/icon.png not found'); process.exit(1)}
  // Generate ico via png2icons fallback - we just generate bmps for NSIS
  await sharp(src).resize(164,314).toFile(path.resolve(__dirname,'../build/installerSidebar.bmp'))
  await sharp(src).resize(493,58).toFile(path.resolve(__dirname,'../build/installerHeader.bmp'))
  console.log('BMPs generated. For .ico use: npx png-to-ico build/icon.png > build/icon.ico')
}
run()
