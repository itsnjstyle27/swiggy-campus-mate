// Renders the app's art to public/art/*.webp.
// Usage: node art/render.cjs [--only biryani-veg,dosa,medal-*] [--size 1200] [--lights 160] [--out public/art]
// Needs Chrome and Playwright. Set PLAYWRIGHT to its folder if it is not installed here.
const fs = require('fs'), path = require('path')
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d }
const sharp = require('sharp')
const { feather } = require('./feather.cjs')
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright')
const here = __dirname, out = path.resolve(arg('out', path.join(here, '..', 'public', 'art'))), size = +arg('size', 1200), final = +arg('final', 600), lights = +arg('lights', 160)
;(async () => {
  fs.mkdirSync(path.join(out, 's'), { recursive: true })
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] })
  const p = await b.newPage(); p.on('pageerror', e => console.log('PAGE', e.message)); p.on('console', m => m.type() === 'error' && console.log('LOG', m.text().slice(0, 300)))
  await p.setContent('<body></body>')
  await p.addScriptTag({ content: ['kit.js', 'parts.js', 'dishes.js', 'scenes.js'].map(f => fs.readFileSync(path.join(here, f), 'utf8')).join('\n') + '\nwindow.go=async(n,l)=>{seed(7);return await render(SCENES[n](),window.CV,l)};window.names=()=>Object.keys(SCENES);window.start=s=>{window.CV=initGL(s);const e=gl.getExtension("WEBGL_debug_renderer_info");return e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):""}' })
  console.log(await p.evaluate(s => window.start(s), size))
  const only = arg('only', ''), names = (await p.evaluate(() => window.names())).filter(n => !only || only.split(',').some(o => n === o || (o.endsWith('*') && n.startsWith(o.slice(0, -1)))))
  for (const n of names) {
    const t = Date.now(), url = await p.evaluate(([n, l]) => window.go(n, l), [n, lights])
    // Frame the object, not the scene: a square around everything solid, with a small margin for its shadow.
    const png = Buffer.from(url.split(',')[1], 'base64'), { data, info: m } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
    let x0 = m.width, x1 = 0, y0 = m.height, y1 = 0
    for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) if (data[(y * m.width + x) * m.channels + 3] > 200) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    const side = Math.min(m.width, Math.round(Math.max(x1 - x0, y1 - y0) * 1.08)), at = (a, b, full) => Math.max(0, Math.min(full - side, Math.round((a + b - side) / 2)))
    const save = async (w, q, to) => {
      const cut = await sharp(png).extract({ left: at(x0, x1, m.width), top: at(y0, y1, m.height), width: side, height: side }).resize(w, w, { kernel: 'lanczos3' }).png().toBuffer()
      return (await feather(cut)).webp({ quality: q, alphaQuality: 88, effort: 6 }).toFile(to)
    }
    const info = await save(final, 84, path.join(out, n + '.webp'))
    await save(240, 82, path.join(out, 's', n + '.webp')) // list thumbnails
    console.log(n, Math.round(info.size / 1024) + ' KB', ((Date.now() - t) / 1000).toFixed(1) + ' s')
  }
  await b.close()
})().catch(e => { console.error(e); process.exit(1) })
