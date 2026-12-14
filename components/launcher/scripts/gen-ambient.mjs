// GTMP — Ambient Music Generator
// ۲۰ قطعه آمبیانت اختصاصی (ساخته‌شده با کد — بدون کپی‌رایت خارجی)
// خروجی: public/ambient/*.wav + src/lib/ambient-tracks.ts
// اجرا: node scripts/gen-ambient.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SR = 22050
const OUT = path.resolve(__dirname, '../public/ambient')

// ── PRNG deterministic ──
function mulberry32(a){ return function(){ a|=0; a=(a+0x6D2B79F5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296 } }

// ── موسیقی ──
const SCALES = {
  pentMinor:[0,3,5,7,10], pentMajor:[0,2,4,7,9], dorian:[0,2,3,5,7,9,10],
  aeolian:[0,2,3,5,7,8,10], lydian:[0,2,4,6,7,9,11], phrygian:[0,1,3,5,7,8,10], hirajoshi:[0,2,3,7,8]
}
const midi = (m)=> 440*Math.pow(2,(m-69)/12)

// نویز نرم
function makeNoise(rand){ const t=Math.pow(2,20); const b=new Float64Array(t); for(let i=0;i<t;i++) b[i]=rand()*2-1; return (x)=>{ x=x%t; if(x<0)x+=t; const i0=Math.floor(x); return b[i0] } }

// فیلتر one-pole lowpass
function lowpass(cut){ const g = 1-Math.exp(-2*Math.PI*cut/SR); return { y:0, run(x){ this.y += g*(x-this.y); return this.y } } }

// ── رندر یک قطعه روی بافر حلقوی (لوپ بی‌نقص) ──
function renderTrack(cfg){
  const N = Math.floor(cfg.dur * SR)
  const buf = new Float64Array(N)
  const rand = mulberry32(cfg.seed)
  const noise = makeNoise(rand)
  const scale = SCALES[cfg.scale]
  const root = cfg.root

  // پروگرسیون آکورد: درجه‌های گام
  const chordCount = 3 + Math.floor(rand()*3)
  const degrees = []
  for(let i=0;i<chordCount;i++) degrees.push(Math.floor(rand()*(scale.length-1)))
  const chordDur = N / chordCount

  // ── پدها: هر آکورد = ۳ نت دیاتونیک + دو اوکتاو ──
  for(let c=0;c<chordCount;c++){
    const d = degrees[c]
    const notes = [0,2,4].map((step,i)=> root + scale[(d+step) % scale.length] + 12*Math.floor((d+step)/scale.length) + 12*cfg.padOct )
    notes.push(notes[0]+12) // درخشش بالا
    for(const n of notes){
      for(const detune of [-cfg.detune, cfg.detune]){
        const f = midi(n)*Math.pow(2, detune/1200)
        const ph0 = rand()*Math.PI*2
        const amp = cfg.padLevel / notes.length / 2
        const attack = chordDur*0.35, release = chordDur*0.45
        for(let i=0;i<chordDur;i++){
          const env = i<attack ? i/attack : (i>chordDur-release ? (chordDur-i)/release : 1)
          const lfo = 0.75 + 0.25*Math.sin(2*Math.PI*(0.05+0.03*rand()*0.001)*i/SR + ph0) // تنفس آرام
          const s = Math.sin(2*Math.PI*f*i/SR + ph0) * 0.7 + (Math.sin(4*Math.PI*f*i/SR+ph0*2))*0.15
          buf[(Math.floor(c*chordDur)+i) % N] += s * env * amp * lfo
        }
      }
    }
    // ── بیس زیر: ریشه آکورد دو اکتاو پایین ──
    const bf = midi(root + scale[d % scale.length] - 24)
    const bph = rand()*Math.PI*2
    for(let i=0;i<chordDur;i++){
      const env = Math.min(1, i/2000) * Math.min(1, (chordDur-i)/2000)
      buf[(Math.floor(c*chordDur)+i) % N] += Math.sin(2*Math.PI*bf*i/SR + bph) * cfg.bassLevel * env
    }
  }

  // ── آرپ ژولیده (زنگ‌ها) + دیلی ──
  const step8 = 60/cfg.bpm/2 * SR // هر چنگ
  const delayBuf = new Float64Array(Math.floor(cfg.delay*SR))
  let dIdx = 0
  const arpNotes = scale.map(s=> root+s+24)
  for(let step=0; step*step8 < N; step++){
    if(rand() < cfg.arpDensity){
      const n = arpNotes[Math.floor(rand()*arpNotes.length)] + (rand()<0.3?12:0)
      const f = midi(n), ph=rand()*Math.PI*2
      const start = Math.floor(step*step8)
      const len = Math.floor(1.6*SR)
      for(let i=0;i<len;i++){
        const env = Math.exp(-3.2*i/len)
        buf[(start+i)%N] += Math.sin(2*Math.PI*f*i/SR+ph) * cfg.arpLevel * env
      }
    }
  }
  // اکو روی کل بافر (فیدبک روی نسخه کپی → حلقوی)
  const pre = Float64Array.from(buf)
  for(let i=0;i<N;i++){
    const d = delayBuf[dIdx]
    buf[i] += d * 0.35
    delayBuf[dIdx] = pre[i] + d*0.35
    dIdx = (dIdx+1) % delayBuf.length
  }

  // ── بافت: سویل نویز فیلترشده (باران/هوای شهر) ──
  const nf = lowpass(cfg.textureCut)
  const swellDur = N/4
  for(let i=0;i<N;i++){
    const k = (i % swellDur)/swellDur
    const env = 0.5+0.5*Math.sin(k*Math.PI)
    buf[i] += nf.run(noise(i*0.7)) * cfg.textureLevel * env
  }
  // فیلتر نهایی روشنایی
  const tone = lowpass(cfg.bright)
  for(let i=0;i<N;i++) buf[i] = tone.run(buf[i])

  // نرمال + سافت‌کلیپ
  let peak = 0; for(let i=0;i<N;i++) peak = Math.max(peak, Math.abs(buf[i]))
  const g = peak>0 ? 0.82/peak : 1
  const out = new Float64Array(N)
  for(let i=0;i<N;i++) out[i] = Math.tanh(buf[i]*g*1.1)*0.95
  return out
}

// ── WAV writer (16bit PCM mono) ──
function toWav(samples){
  const n = samples.length
  const b = Buffer.alloc(44 + n*2)
  b.write('RIFF',0); b.writeUInt32LE(36+n*2,4); b.write('WAVE',8)
  b.write('fmt ',12); b.writeUInt32LE(16,16); b.writeUInt16LE(1,20); b.writeUInt16LE(1,22)
  b.writeUInt32LE(SR,24); b.writeUInt32LE(SR*2,28); b.writeUInt16LE(2,32); b.writeUInt16LE(16,34)
  b.write('data',36); b.writeUInt32LE(n*2,40)
  for(let i=0;i<n;i++){ const v=Math.max(-1,Math.min(1,samples[i])); b.writeInt16LE((v*32767)|0, 44+i*2) }
  return b
}

// ── ۲۰ قطعه ──
const TRACKS = [
  { slug:'neon-nights',      name:'شب‌های نئون',        seed:101, root:57, scale:'pentMinor',  bpm:74,  dur:28, padOct:0, detune:7,  padLevel:0.55, bassLevel:0.30, arpDensity:0.28, arpLevel:0.16, delay:0.42, textureLevel:0.030, textureCut:900,  bright:5200 },
  { slug:'starry-desert',    name:'کویر ستاره‌ها',      seed:202, root:55, scale:'hirajoshi',  bpm:60,  dur:30, padOct:0, detune:5,  padLevel:0.60, bassLevel:0.26, arpDensity:0.20, arpLevel:0.14, delay:0.55, textureLevel:0.020, textureCut:600,  bright:4200 },
  { slug:'dark-boulevard',   name:'بلوار تاریک',        seed:303, root:53, scale:'phrygian',   bpm:66,  dur:29, padOct:0, detune:9,  padLevel:0.58, bassLevel:0.34, arpDensity:0.22, arpLevel:0.12, delay:0.38, textureLevel:0.034, textureCut:800,  bright:3800 },
  { slug:'sunset-shore',     name:'ساحل غروب',          seed:404, root:60, scale:'pentMajor',  bpm:70,  dur:27, padOct:1, detune:6,  padLevel:0.52, bassLevel:0.24, arpDensity:0.30, arpLevel:0.17, delay:0.48, textureLevel:0.040, textureCut:1400, bright:6000 },
  { slug:'city-rain',        name:'باران شهر',          seed:505, root:56, scale:'aeolian',    bpm:64,  dur:31, padOct:0, detune:8,  padLevel:0.56, bassLevel:0.30, arpDensity:0.18, arpLevel:0.13, delay:0.50, textureLevel:0.055, textureCut:1800, bright:4600 },
  { slug:'skyscraper',       name:'آسمان‌خراش',          seed:606, root:58, scale:'dorian',     bpm:72,  dur:26, padOct:1, detune:7,  padLevel:0.54, bassLevel:0.32, arpDensity:0.26, arpLevel:0.15, delay:0.40, textureLevel:0.026, textureCut:1000, bright:5600 },
  { slug:'downtown-dawn',    name:'طلوع در مرکز شهر',   seed:707, root:62, scale:'lydian',     bpm:68,  dur:28, padOct:1, detune:5,  padLevel:0.50, bassLevel:0.22, arpDensity:0.32, arpLevel:0.18, delay:0.45, textureLevel:0.028, textureCut:1200, bright:6500 },
  { slug:'golden-mood',      name:'حس طلایی',           seed:808, root:59, scale:'pentMajor',  bpm:76,  dur:25, padOct:0, detune:6,  padLevel:0.58, bassLevel:0.28, arpDensity:0.34, arpLevel:0.20, delay:0.36, textureLevel:0.022, textureCut:1100, bright:7000 },
  { slug:'stark-serenity',   name:'آرامش استارک',       seed:909, root:54, scale:'pentMinor',  bpm:58,  dur:32, padOct:0, detune:4,  padLevel:0.62, bassLevel:0.24, arpDensity:0.16, arpLevel:0.12, delay:0.60, textureLevel:0.018, textureCut:500,  bright:3600 },
  { slug:'underground',      name:'زیرزمین',            seed:111, root:51, scale:'phrygian',   bpm:62,  dur:30, padOct:0, detune:10, padLevel:0.60, bassLevel:0.38, arpDensity:0.14, arpLevel:0.11, delay:0.44, textureLevel:0.030, textureCut:700,  bright:3200 },
  { slug:'night-runner',     name:'فراری در شب',        seed:222, root:57, scale:'dorian',     bpm:80,  dur:24, padOct:0, detune:8,  padLevel:0.52, bassLevel:0.36, arpDensity:0.38, arpLevel:0.19, delay:0.34, textureLevel:0.026, textureCut:1300, bright:5400 },
  { slug:'empire',           name:'امپراتوری',          seed:333, root:53, scale:'aeolian',    bpm:60,  dur:31, padOct:1, detune:6,  padLevel:0.60, bassLevel:0.34, arpDensity:0.20, arpLevel:0.15, delay:0.52, textureLevel:0.024, textureCut:800,  bright:4400 },
  { slug:'endless-road',     name:'جاده بی‌انتها',      seed:444, root:60, scale:'pentMajor',  bpm:74,  dur:27, padOct:0, detune:7,  padLevel:0.54, bassLevel:0.26, arpDensity:0.30, arpLevel:0.16, delay:0.46, textureLevel:0.032, textureCut:1500, bright:5800 },
  { slug:'plate-707',        name:'پلاک ۷۰۷',           seed:555, root:56, scale:'hirajoshi',  bpm:70,  dur:28, padOct:0, detune:9,  padLevel:0.56, bassLevel:0.30, arpDensity:0.24, arpLevel:0.17, delay:0.40, textureLevel:0.028, textureCut:1000, bright:5000 },
  { slug:'shadows',          name:'سایه‌ها',            seed:666, root:50, scale:'aeolian',    bpm:58,  dur:32, padOct:0, detune:11, padLevel:0.60, bassLevel:0.32, arpDensity:0.15, arpLevel:0.11, delay:0.56, textureLevel:0.026, textureCut:600,  bright:3400 },
  { slug:'blue-horizon',     name:'افق آبی',            seed:777, root:61, scale:'lydian',     bpm:66,  dur:29, padOct:1, detune:5,  padLevel:0.52, bassLevel:0.24, arpDensity:0.28, arpLevel:0.16, delay:0.50, textureLevel:0.030, textureCut:1300, bright:6200 },
  { slug:'king-of-street',   name:'پادشاه خیابان',      seed:888, root:55, scale:'pentMinor',  bpm:78,  dur:25, padOct:0, detune:8,  padLevel:0.56, bassLevel:0.34, arpDensity:0.36, arpLevel:0.20, delay:0.36, textureLevel:0.028, textureCut:1200, bright:6000 },
  { slug:'smoke-mirrors',    name:'دود و آینه',         seed:999, root:52, scale:'phrygian',   bpm:63,  dur:30, padOct:0, detune:12, padLevel:0.58, bassLevel:0.32, arpDensity:0.18, arpLevel:0.13, delay:0.48, textureLevel:0.036, textureCut:750,  bright:3900 },
  { slug:'calm-before-storm',name:'سکوت قبل طوفان',    seed:121, root:58, scale:'dorian',     bpm:56,  dur:33, padOct:0, detune:5,  padLevel:0.62, bassLevel:0.26, arpDensity:0.14, arpLevel:0.12, delay:0.58, textureLevel:0.022, textureCut:550,  bright:4000 },
  { slug:'soul-of-city',     name:'روح شهر',            seed:232, root:59, scale:'pentMajor',  bpm:72,  dur:28, padOct:1, detune:6,  padLevel:0.55, bassLevel:0.28, arpDensity:0.32, arpLevel:0.18, delay:0.44, textureLevel:0.030, textureCut:1250, bright:5900 },
]

fs.mkdirSync(OUT, { recursive:true })
const manifest = []
for(const t of TRACKS){
  const samples = renderTrack(t)
  const wav = toWav(samples)
  const file = `${t.slug}.wav`
  fs.writeFileSync(path.join(OUT, file), wav)
  const mb = (wav.length/1024/1024).toFixed(2)
  // RMS چک سکوت
  let sum=0; for(let i=0;i<samples.length;i+=997) sum+=samples[i]*samples[i]
  const rms = Math.sqrt(sum/(samples.length/997)).toFixed(3)
  manifest.push({ file, name: t.name })
  console.log(`✓ ${file.padEnd(24)} ${t.name.padEnd(22)} ${mb}MB  rms=${rms}`)
}

// لیست TS برای لانچر (بدون fetch در runtime)
const ts = `// GTMP — لیست موزیک آمبیانت (تولیدشده توسط scripts/gen-ambient.mjs — تغییر نده)\nexport type AmbientTrack = { file: string, name: string }\nexport const AMBIENT_TRACKS: AmbientTrack[] = [\n${manifest.map(m=>`  { file: '${m.file}', name: '${m.name}' },`).join('\n')}\n]\n`
fs.writeFileSync(path.resolve(__dirname,'../src/lib/ambient-tracks.ts'), ts)
console.log(`\n✅ ${manifest.length} قطعه + ambient-tracks.ts ساخته شد`)
