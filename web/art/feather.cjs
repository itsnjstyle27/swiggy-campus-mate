// Fades each picture's soft ground shadow out before it reaches the edge, so a picture never shows its square.
// Used by render.cjs, and on its own over finished pictures: node art/feather.cjs public/art public/art/s
const fs = require('fs'), path = require('path'), sharp = require('sharp')

async function feather(img) {
  const { data, info: { width: w, height: h } } = await sharp(img).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const reach = w * 0.24
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4 + 3, a = data[i]
    if (a > 120) continue // the object itself
    const t = Math.min(1, Math.min(x, y, w - 1 - x, h - 1 - y) / reach)
    data[i] = Math.max(0, a * t * t * (3 - 2 * t) - 1.5)
  }
  return sharp(data, { raw: { width: w, height: h, channels: 4 } })
}
module.exports = { feather }

if (require.main === module) (async () => {
  for (const dir of process.argv.slice(2)) for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.webp'))) {
    const p = path.join(dir, f)
    const out = await (await feather(fs.readFileSync(p))).webp({ quality: 88, alphaQuality: 90, effort: 6 }).toBuffer()
    fs.writeFileSync(p, out)
  }
})()
