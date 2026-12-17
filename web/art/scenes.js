/* Badges, the Tiffin box and Instamart packs (plain, unbranded), then the list of every picture. */

const METAL = { bronze: ['#c27a43', '#e39a62'], silver: ['#cfd5db', '#f2f5f8'], gold: ['#f0b429', '#ffd257'] }
const SHINY = { rough: 0.22, f0: 0.7, metal: 1 }

function medal(k) {
  const [c, hi] = METAL[k], S = new Scene({ elev: 12, az: -16, at: [0, 0.1, 0], dist: 7.2, R: 2.2, noGround: true, key: [-0.5, 0.8, 0.9] }), y = -0.3
  S.add(lathe(smoothProf([[0, 0.07], [0.6, 0.07], [0.7, 0.075], [0.72, 0.12], [0.86, 0.14], [0.93, 0.08], [0.93, -0.08], [0.86, -0.13], [0, -0.13]], 5), 144, t => [1 + 0.022 * Math.cos(t * 24), 0]), { p: [0, y, 0], r: [PI / 2, 0, 0], c }, SHINY)
  const star = grid(100, 10, (a, b) => { const t = a * TAU, m = (((t % (TAU / 5)) + TAU / 5) % (TAU / 5)) - PI / 5, q = 0.5 * (0.42 + 0.58 * Math.pow(Math.abs(m) / (PI / 5), 1.25)) * b; return [q * Math.sin(t), 0.1 * (1 - b * b) + 0.02, -q * Math.cos(t)] }, true)
  S.add(star, { p: [0, y, 0.07], r: [PI / 2, 0, 0], c: hi }, { ...SHINY, rough: 0.16 })
  for (const s of [-1, 1]) S.add(grid(8, 20, (a, b) => [(a - 0.5) * 0.5 + s * 0.46 * b, 0.56 + b * 0.8, -0.12 - 0.04 * s + 0.04 * Math.sin(b * 5)]), { c: s < 0 ? '#ff5200' : '#d94400' }, { rough: 0.6, sss: 0.2 })
  return S
}
function trophy() {
  const S = new Scene({ elev: 16, at: [0, 0.98, 0], dist: 8.6, R: 2.6 }), c = '#f0b429'
  S.add(lathe(smoothProf([[0, 0.95], [0.3, 0.98], [0.62, 1.2], [0.78, 1.6], [0.8, 2.0], [0.85, 2.04], [0.88, 2.0], [0.85, 1.56], [0.68, 1.1], [0.34, 0.86], [0.13, 0.76], [0.1, 0.62], [0.16, 0.5], [0.3, 0.42], [0.42, 0.4], [0.42, 0.34], [0, 0.34]], 6)), { c }, SHINY)
  for (const s of [-1, 1]) S.add(tube(spline([[0.78 * s, 1.86, 0], [1.14 * s, 1.88, 0], [1.2 * s, 1.5, 0], [0.96 * s, 1.2, 0], [0.62 * s, 1.14, 0]], 12), 0.062, 14), { c }, SHINY)
  S.add(rbox(1.05, 0.34, 1.05, 0.06), { p: [0, 0.17, 0], c: '#2a2c33' }, { rough: 0.3, clear: 0.6 })
  S.add(rbox(0.5, 0.15, 0.04, 0.015), { p: [0, 0.17, 0.53], c }, SHINY)
  return S
}
function flame() {
  const S = new Scene({ elev: 10, at: [0, 0.92, 0], dist: 8.2, noGround: true, key: [-0.6, 0.9, 0.8] })
  const tongue = (sd, w) => grid(64, 48, (a, b) => {
    const t = a * TAU, y = 1 - b, tip = Math.pow(Math.sin((Math.min(1, b) * PI) / 2), 1.15), base = b > 0.72 ? Math.sqrt(Math.max(0, 1 - Math.pow((b - 0.72) / 0.28, 2))) : 1
    const r = w * tip * base * (1 + 0.1 * Math.sin(t * 3 + y * 4 + sd) * y); return [r * Math.cos(t) + 0.26 * Math.sin(y * 3.4 + sd) * y, y * 2, r * Math.sin(t) * 0.8]
  }, true)
  S.add(tongue(0.4, 0.86), { c: '#ff5200' }, { rough: 0.22, sss: 0.7, clear: 0.9, fillK: 0.34, mott: 0.6, mottS: 0.9, mottT: 0.5, col2: '#ff8a1f' })
  S.add(tongue(1.2, 0.5), { p: [0.02, 0.03, 0.36], s: [1, 0.66, 1], c: '#ffb21f' }, { rough: 0.2, sss: 0.8, clear: 0.9, fillK: 0.4 })
  S.add(tongue(0.8, 0.3), { p: [0.02, 0.05, 0.62], s: [1, 0.4, 0.8], c: '#fff0b0' }, { rough: 0.2, sss: 0.9, clear: 0.9, fillK: 0.5 })
  return S
}
/** The steel lunch box: three tiers, an orange lid, two clips and a handle. */
function tiffin() {
  const S = new Scene({ elev: 20, at: [0, 1.06, 0], dist: 9.2, R: 2.7, az: -14 }), M = { ...STEEL, rough: 0.2 }
  S.add(lathe(smoothProf([[0, 0.5], [0.72, 0.5], [0.78, 0.49], [0.8, 0.46], [0.765, 0.43], [0.765, 0.07], [0.8, 0.04], [0.78, 0.01], [0, 0]], 5)), times(3, i => ({ p: [0, 0.06 + i * 0.5, 0], c: '#e3e6e9' })), M)
  S.add(lathe(smoothProf([[0, 0.17], [0.45, 0.15], [0.7, 0.09], [0.8, 0.02], [0.8, -0.02], [0, -0.02]], 5)), { p: [0, 1.58, 0], c: '#ff5200' }, { rough: 0.2, clear: 0.9, sss: 0.15, fillK: 0.16 })
  S.add(rbox(0.07, 1.78, 0.2, 0.025), [-1, 1].map(s => ({ p: [0.85 * s, 0.92, 0], c: '#dfe2e5' })), M)
  S.add(tube(spline([[-0.85, 1.76, 0], [-0.78, 2.06, 0], [-0.4, 2.2, 0], [0.4, 2.2, 0], [0.78, 2.06, 0], [0.85, 1.76, 0]], 10), 0.05, 12), { c: '#dfe2e5' }, M)
  S.add(tube([[-0.32, 2.2, 0], [0, 2.215, 0], [0.32, 2.2, 0]], 0.085, 14), { c: '#ff5200' }, { rough: 0.35, clear: 0.6 })
  S.add(tube(circle(0.8), 0.02, 8), [0.56, 1.06].map(y => ({ p: [0, y, 0], c: '#ffffff' })), M)
  return S
}
function gift() {
  const S = new Scene({ elev: 26, az: -28, at: [0, 0.74, 0], dist: 8.2, R: 2.4 }), red = { rough: 0.35, clear: 0.5, sss: 0.15 }, Y = { rough: 0.3, clear: 0.6, sss: 0.3, c: '#fff1d6' }
  S.add(rbox(1.5, 1.05, 1.5, 0.05), { p: [0, 0.53, 0], c: '#ff5200' }, red)
  S.add(rbox(1.66, 0.3, 1.66, 0.05), { p: [0, 1.17, 0], c: '#ff6a1f' }, red)
  for (const [w, h, d, y] of [[0.28, 1.07, 1.53, 0.53], [1.53, 1.07, 0.28, 0.53], [0.3, 0.32, 1.69, 1.17], [1.69, 0.32, 0.3, 1.17]]) S.add(rbox(w, h, d, 0.02), { p: [0, y, 0] }, Y)
  for (const s of [-1, 1]) S.add(grid(40, 10, (a, b) => { const t = a * TAU; return [s * 0.32 * (1 - Math.cos(t)), 1.47 + 0.26 * Math.sin(t) * Math.sin(a * PI), (b - 0.5) * 0.3 * (0.5 + 0.5 * Math.sin(a * PI))] }), {}, Y)
  S.add(blob(1, 0.1, 2), { p: [0, 1.44, 0], s: [0.13, 0.12, 0.17] }, Y)
  return S
}
function bag() {
  const S = new Scene({ elev: 16, az: -24, at: [0, 0.9, 0], dist: 8.2, R: 2.4 })
  S.add(grid(72, 20, (a, b) => { const t = a * TAU, sq = 1 / Math.pow(Math.pow(Math.abs(Math.cos(t)), 8) + Math.pow(Math.abs(Math.sin(t)), 8), 1 / 8), y = b * 1.6; return [0.62 * sq * Math.cos(t), y, 0.42 * sq * Math.sin(t) * (1 + 0.02 * Math.sin(y * 6))] }, true), { c: '#ff5200' }, { rough: 0.6, sss: 0.15, bump: 0.25, bumpS: 2.5 })
  S.add(grid(2, 2, (a, b) => [(a - 0.5) * 1.2, 1.5, (b - 0.5) * 0.8]), { c: '#b83800' }, {})
  for (const z of [-0.2, 0.2]) S.add(tube(spline([[-0.26, 1.5, z], [-0.25, 1.85, z], [0, 1.98, z], [0.25, 1.85, z], [0.26, 1.5, z]], 10), 0.035, 10), { c: '#fff1d6' }, { rough: 0.6 })
  S.add(lathe([[0, 0.012], [0.3, 0.012], [0.3, 0], [0, 0]], 60), { p: [0, 0.82, 0.43], r: [PI / 2, 0, 0], c: '#ffffff' }, { rough: 0.5 })
  S.add(lathe([[0, 0.02], [0.15, 0.02], [0.15, 0], [0, 0]], 60), { p: [0, 0.82, 0.435], r: [PI / 2, 0, 0], c: '#ff5200' }, {})
  return S
}

/* ------------------------------------------------------------------ Instamart */
function box(w, h, d, c, band) {
  const S = new Scene({ elev: 22, az: -26, at: [0, h / 2 + 0.02, 0], dist: 7.4 })
  S.add(rbox(w, h, d, 0.03), { p: [0, h / 2, 0], c }, { rough: 0.4, clear: 0.4 })
  S.add(rbox(w * 1.006, h * 0.34, d * 1.006, 0.02), { p: [0, h * 0.58, 0], c: band }, { rough: 0.4, clear: 0.4 })
  return S
}
function pouch(c, band) {
  const S = new Scene({ elev: 18, az: -14, at: [0, 0.92, 0], dist: 7.6 })
  S.add(grid(50, 50, (a, b) => { const t = a * TAU, e = Math.pow(Math.sin(PI * b), 0.45), w = 0.72 + 0.03 * Math.sin(b * 22) * (1 - e); return [w * Math.sign(Math.cos(t)) * Math.pow(Math.abs(Math.cos(t)), 0.55), b * 1.85, 0.36 * e * Math.sin(t)] }, true), { c }, { rough: 0.22, clear: 0.9, sss: 0.1, bump: 0.5, bumpS: 2.2 })
  S.add(lathe(smoothProf([[0, 0.02], [0.4, 0.015], [0.42, 0]], 3), 60), { p: [0, 0.98, 0.35], r: [PI / 2, 0, 0], c: band }, { rough: 0.35, clear: 0.6 })
  return S
}
function can(c, band, r, h) {
  const S = new Scene({ elev: 18, at: [0, h / 2, 0], dist: 7.2 })
  S.add(lathe(smoothProf([[0, h - 0.05], [r * 0.78, h - 0.05], [r * 0.84, h], [r * 0.88, h - 0.01], [r, h - 0.16], [r, 0.12], [r * 0.86, 0], [0, 0]], 5)), { c: '#dfe2e5' }, STEEL)
  S.add(lathe([[r * 1.035, h - 0.2], [r * 1.035, 0.15]], 96), { c }, { rough: 0.22, clear: 0.9, metal: 0.25 })
  S.add(lathe([[r * 1.045, h * 0.66], [r * 1.045, h * 0.4]], 96), { c: band }, { rough: 0.3, clear: 0.6 })
  return S
}
function jar(c, lid) {
  const S = new Scene({ elev: 20, at: [0, 0.8, 0], dist: 7.2 })
  S.add(lathe(smoothProf([[0, 1.3], [0.5, 1.3], [0.62, 1.18], [0.64, 1.0], [0.64, 0.1], [0.58, 0], [0, 0]], 5)), { c }, { rough: 0.15, clear: 1, sss: 0.2 })
  S.add(lathe([[0.652, 0.95], [0.652, 0.3]], 96), { c: lid }, { rough: 0.4, clear: 0.4 })
  S.add(lathe(smoothProf([[0, 0.3], [0.52, 0.3], [0.56, 0.26], [0.56, 0.02], [0, 0]], 4), 96, t => [1 + 0.01 * Math.cos(t * 40), 0]), { p: [0, 1.3, 0], c: lid }, { rough: 0.35, clear: 0.5 })
  return S
}
function cup(c, lid) {
  const S = new Scene({ elev: 26, at: [0, 0.6, 0], dist: 6.6 })
  S.add(lathe(smoothProf([[0, 1.1], [0.72, 1.1], [0.76, 1.07], [0.72, 1.02], [0.55, 0.04], [0.5, 0], [0, 0]], 4)), { c }, { rough: 0.35, clear: 0.6, sss: 0.3 })
  S.add(lathe(smoothProf([[0, 0.03], [0.7, 0.03], [0.77, 0.015], [0.76, 0]], 3)), { p: [0, 1.1, 0], c: lid }, { rough: 0.25, clear: 0.9, metal: 0.2 })
  S.add(lathe([[0.706, 0.86], [0.63, 0.4]], 96), { c: lid }, { rough: 0.35 })
  return S
}
function bananas() {
  const S = new Scene({ elev: 38, at: [0, 0.2, 0], dist: 7 })
  const one = tube(spline([[-1.05, 0.28, 0], [-0.7, 0.05, 0], [0, -0.1, 0], [0.7, 0.08, 0], [1.02, 0.38, 0], [1.14, 0.56, 0]], 12), t => 0.22 * Math.pow(Math.sin(PI * (0.04 + t * 0.9)), 0.42) * (t > 0.88 ? 0.5 : 1), 7)
  S.add(one, times(4, i => ({ p: [0.05, 0.28 + (i % 2) * 0.04, -0.52 + i * 0.36], r: [-0.35 + i * 0.2, -0.22 + i * 0.13, 0], c: '#f7ce2b' })), { rough: 0.4, sss: 0.35, clear: 0.3, mott: 0.35, mottS: 1.8, mottT: 0.62, col2: '#b98a1a' })
  return S
}
function notebook() {
  const S = new Scene({ elev: 40, az: -24, at: [0, 0.15, 0], dist: 7 })
  S.add(rbox(1.35, 0.16, 1.85, 0.02), { p: [0, 0.1, 0], c: '#fbf8f0' }, { rough: 0.7 })
  S.add(rbox(1.4, 0.03, 1.9, 0.012), [{ p: [0, 0.2, 0], c: '#2f6db5' }, { p: [0, 0.015, 0], c: '#2f6db5' }], { rough: 0.4, clear: 0.4 })
  S.add(rbox(0.8, 0.01, 0.5, 0.004), { p: [0.06, 0.22, -0.3], c: '#ffffff' }, { rough: 0.6 })
  S.add(tube([[0.2, 0.28, 0.75], [0.62, 0.28, -0.2]], 0.045, 12), { c: '#ff5200' }, { rough: 0.3, clear: 0.6 })
  return S
}

const SCENES = {
  'biryani-chicken': () => biryani('chicken'), 'biryani-veg': () => biryani('veg'), 'biryani-egg': () => biryani('egg'), 'biryani-paneer': () => biryani('paneer'),
  'dal-makhani': () => combo('makhani', 'rice', { bowl: '#b0531d', jeera: true }), 'dal-rice': () => combo('dalt', 'rice', { bowl: '#23252b', jeera: true }),
  'rajma-chawal': () => combo('rajma', 'rice', { bowl: '#1f5c53' }), 'chole-chawal': () => combo('chole', 'rice', { bowl: '#2d4a73' }), 'kadhi-chawal': () => combo('kadhi', 'rice', { bowl: '#7a3b1d' }),
  'egg-curry': () => combo('egg', 'rice'), 'mutton-rice': () => combo('mutton', 'rice', { bowl: '#e9e2d2' }), 'fish-rice': () => combo('fish', 'rice', { bowl: '#1f5c53' }),
  'paneer-roti': () => combo('paneer', 'roti'), 'chicken-roti': () => combo('chicken', 'roti', { bowl: '#23252b' }), 'chole-kulcha': () => combo('chole', 'kulcha', { bowl: '#23252b' }),
  'aloo-gobhi': alooGobhi, paratha: parathas, uttapam, 'idli-vada': idliVada, 'bisi-bele': () => bowlDish('bisi'),
  dosa: () => dosa(), 'dosa-mysore': () => dosa('mysore'), 'dosa-paneer': () => dosa('paneer'), 'dosa-rava': () => dosa('rava'),
  thali: () => thali(), 'thali-rajma': () => thali('rajma'), 'thali-paneer': () => thali('paneer'),
  noodles: () => noodles('manchurian'), 'noodles-paneer': () => noodles('paneer'), 'fried-rice': () => friedRice('schezwan'), 'chilli-chicken': () => friedRice('chicken'),
  'roll-paneer': () => kathi('paneer'), 'roll-chicken': () => kathi('chicken'), 'roll-fries': () => kathi('paneer', true),
  'bowl-chicken': () => bowlDish('chicken'), 'bowl-paneer': () => bowlDish('paneer'), 'bowl-chole': () => bowlDish('chole'), 'bowl-egg': () => bowlDish('egg'), salad: () => bowlDish('salad'),
  pizza: () => pizza(), 'pizza-paneer': () => pizza('paneer'), momos: () => momos(), 'momos-fried': () => momos('fried'),
  burger, 'coffee-fries': coffeeFries, 'pav-bhaji': pavBhaji, 'gulab-jamun': gulabJamun, 'chai-samosa': chaiSamosa,
  'medal-bronze': () => medal('bronze'), 'medal-silver': () => medal('silver'), 'medal-gold': () => medal('gold'), trophy, flame, tiffin, gift, bag,
  'im-noodles': () => pouch('#f6b81a', '#d8261c'), 'im-chips': () => pouch('#e2471d', '#ffd257'), 'im-sachets': () => pouch('#2f8fd8', '#ffffff'), 'im-cookies': () => box(1.7, 0.8, 0.62, '#3a1c10', '#f0b429'),
  'im-coffee': () => can('#6b3c1e', '#f3e4cd', 0.4, 1.75), 'im-latte': () => can('#c98a52', '#fff6ea', 0.4, 1.75), 'im-energy': () => can('#23479b', '#dfe6f2', 0.36, 1.9),
  'im-malt': () => jar('#5a2f16', '#f2a31b'), 'im-poha': () => cup('#fbe9c2', '#3f8f35'), 'im-yoghurt': () => cup('#ffffff', '#2f6db5'), 'im-bananas': bananas, 'im-notebook': notebook
}
