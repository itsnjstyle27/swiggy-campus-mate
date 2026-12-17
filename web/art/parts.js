/* Materials, crockery and ingredients. Units: a dinner plate has a radius of about 1.3. */

const CERAMIC = { rough: 0.22, f0: 0.05, clear: 0.9, sss: 0.1, fillK: 0.12 }
const STEEL = { rough: 0.28, f0: 0.6, metal: 1, sss: 0 }
const CREAMY = { rough: 0.35, f0: 0.04, sss: 0.45, clear: 0.35, fillK: 0.16 }
const GRAVY = { rough: 0.16, f0: 0.05, sss: 0.3, clear: 1, bump: 0.5, bumpS: 7 }
const VEGGIE = { rough: 0.35, f0: 0.04, sss: 0.3, clear: 0.4 }
const HERB = { rough: 0.5, sss: 0.5, c: '#3f9a2a', fillK: 0.14 }
const RICE = { rough: 0.55, sss: 0.6, fillK: 0.36 }
const BREAD = { rough: 0.75, sss: 0.3, bump: 0.5, bumpS: 9, fillK: 0.14 }
const FRIED = { rough: 0.42, sss: 0.15, bump: 1.5, bumpS: 11, clear: 0.35, fillK: 0.12 }

const flat = y => () => y
const disc = r => { const a = rnd() * TAU, q = Math.sqrt(rnd()) * r; return [Math.cos(a) * q, Math.sin(a) * q] }
const dome = (R, H, pw = 0.75) => (x, z) => H * Math.pow(Math.max(0, 1 - (x * x + z * z) / (R * R)), pw)
const slope = (f, x, z) => { const e = 0.02; return norm([f(x - e, z) - f(x + e, z), 2 * e, f(x, z - e) - f(x, z + e)]) }
const circle = (r, y = 0, n = 80) => Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * TAU) * r, y, Math.sin((i / n) * TAU) * r])
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i))

/* ------------------------------------------------------------------ crockery */
const plate = (S, o = {}) => {
  const { r = 1.28, c = '#f6f2ea', x = 0, z = 0, mat = CERAMIC } = o
  const g = memo(`plate${r}`, () => lathe(smoothProf([[0, 0.05], [0.4 * r, 0.05], [0.7 * r, 0.055], [0.82 * r, 0.1], [0.97 * r, 0.16], [r, 0.165], [0.985 * r, 0.14], [0.82 * r, 0.06], [0.64 * r, 0], [0.3 * r, 0], [0, 0]], 6)))
  S.add(g, { p: [x, 0, z] }, { ...mat, c })
}
const bowl = (S, o = {}) => {
  const { r = 1, h = 0.55, c = '#f6f2ea', x = 0, z = 0, y = 0, mat = CERAMIC, rim = 0.03 } = o
  const g = memo(`bowl${r},${h},${rim}`, () => lathe(smoothProf([[0, 0.12 * h], [0.45 * r, 0.14 * h], [0.75 * r, 0.36 * h], [0.92 * r, 0.72 * h], [r, h], [r + rim * 0.5, h + rim * 0.35], [r + rim, h], [0.97 * r, 0.64 * h], [0.8 * r, 0.24 * h], [0.56 * r, 0.03 * h], [0.5 * r, 0], [0, 0]], 6)))
  S.add(g, { p: [x, y, z] }, { ...mat, c })
}
const katori = (S, o) => bowl(S, { r: 0.36, h: 0.24, mat: STEEL, c: '#dfe2e5', rim: 0.018, ...o })
const steelPlate = (S, r = 1.42) => S.add(memo('steelplate', () => lathe(smoothProf([[0, 0.03], [0.5 * r, 0.03], [0.92 * r, 0.035], [0.985 * r, 0.12], [r, 0.17], [1.015 * r, 0.165], [r, 0.1], [0.94 * r, 0], [0, 0]], 6))), {}, { ...STEEL, rough: 0.36, c: '#d3d6da' })
const board = (S, r = 1.4) => S.add(lathe(smoothProf([[0, 0.06], [0.97 * r, 0.06], [r, 0.03], [0.97 * r, 0], [0, 0]], 4)), { c: '#a8713f' }, { rough: 0.55, mott: 0.5, mottS: 2.2, col2: '#7f4f27' })

/* ------------------------------------------------------------------ rice, gravy, noodles */
/** A mound of rice: thousands of separate grains over a filled dome. Returns its height function. */
function rice(S, o = {}) {
  const { x = 0, z = 0, r = 0.9, h = 0.28, y = 0.3, n = 3400, cols = ['#fbf7ea', '#f7f0dc', '#fffdf6'], len = 0.056, pw = 0.75 } = o
  const f0 = dome(r, h, pw), f = (a, b) => f0(a, b) + 0.03 * fbm(a * 5, b * 5, 3.1)
  S.add(memo(`rf${r},${h},${pw}`, () => pool(r * 0.985, (a, b) => f(a, b) - 0.035)), { p: [x, y, z], c: cols[0] }, RICE)
  S.add(sphere(7, 8), times(n, () => {
    const [a, b] = disc(r), nn = slope(f, a, b), m = upTo(nn, rnd() * TAU), d = norm(add(m[0], mul(nn, rr(-0.35, 0.55))))
    return { p: [x + a, y + f(a, b) + rr(-0.02, 0.022), z + b], up: d, spin: rnd() * 6, s: [0.0135, len * rr(0.85, 1.15), 0.0125], c: pick(cols) }
  }), RICE)
  return (a, b) => y + f(a - x, b - z)
}
/** A gravy with a little body: not flat, and shiny. */
const gravy = (S, o) => {
  const { x = 0, z = 0, r, y, c, col2 = c, lump = 0.02, mott = 0.55, mottS = 4, mat = GRAVY } = o
  S.add(memo(`gr${r},${lump}`, () => pool(r, (a, b) => lump * fbm(a * 5, b * 5, 1.7) + 0.01 * Math.max(0, 1 - Math.hypot(a, b) / r))), { p: [x, y, z], c }, { ...mat, mott, mottS, mottT: 0.5, col2 })
}
const swirl = (S, x, y, z, r, c = '#fff6e6', turns = 1.6, w = 0.028) => S.add(tube(times(90, i => { const t = i / 89, a = t * turns * TAU; return [Math.cos(a) * r * (0.15 + 0.85 * t), 0, Math.sin(a) * r * (0.15 + 0.85 * t)] }), t => w * Math.sin(PI * Math.min(1, 0.12 + t * 0.95)) + 0.002, 8), { p: [x, y, z], s: [1, 0.5, 1], c }, { ...CREAMY, rough: 0.25, clear: 0.7 })
function noodlePile(S, o = {}) {
  const { r = 0.8, h = 0.3, y = 0.3, n = 130, cols = ['#eab54e', '#f1c766', '#d99a35'] } = o, f = dome(r, h, 0.6)
  S.add(memo(`nb${r},${h}`, () => pool(r * 0.97, (a, b) => f(a, b) - 0.05)), { p: [0, y, 0], c: '#b97824' }, GRAVY)
  for (let i = 0; i < n; i++) {
    const pts = [], turn = rr(-0.9, 0.9); let [a, b] = disc(r * 0.7), t = rnd() * TAU
    for (let k = 0; k < 11; k++) {
      const q = Math.hypot(a, b); if (q > r * 0.93) { a *= (r * 0.93) / q; b *= (r * 0.93) / q; t += 1.5 }
      pts.push([a, f(a, b) + rr(-0.025, 0.05) + (i / n) * 0.025, b]); t += turn * 0.6 + rr(-0.35, 0.35); a += Math.cos(t) * 0.12; b += Math.sin(t) * 0.12
    }
    S.add(tube(spline(pts, 5), 0.021, 6), { p: [0, y, 0], c: pick(cols) }, { rough: 0.28, sss: 0.4, clear: 0.6, fillK: 0.16 })
  }
  return (a, b) => y + f(a, b)
}

/* ------------------------------------------------------------------ scattered ingredients: f(x, z) gives the height to sit on */
const scatter = (n, f, o, make) => { const { x = 0, z = 0, r = 0.5 } = o; return times(n, () => { const [a, b] = disc(r); return make(x + a, f(x + a, z + b), z + b) }) }
const leaves = (S, n, f, o = {}) => { const { s = [0.05, 0.085], c = ['#3f9a2a', '#4fae32', '#2f7f22'], lift = 0.02 } = o; S.add(leafGeo(), scatter(n, f, o, (x, y, z) => ({ p: [x, y + lift, z], r: [rr(-0.5, 0.5), rnd() * 6, rr(-0.5, 0.5)], s: rr(...s), c: pick(c) })), HERB) }
const flecks = (S, n, f, o = {}) => leaves(S, n, f, { s: [0.016, 0.034], lift: 0.008, ...o })
const peas = (S, n, f, o = {}) => S.add(sphere(14, 10), scatter(n, f, o, (x, y, z) => ({ p: [x, y + rr(0, 0.025), z], s: 0.042 * rr(0.85, 1.15), c: pick(['#6fb53a', '#7fc446']) })), VEGGIE)
const sticks = (S, n, f, o = {}) => { const { c = ['#f07f1e'], s = [0.016, 0.12, 0.016] } = o; S.add(rbox(1, 1, 1, 0.14), scatter(n, f, { r: 0.85, ...o }, (x, y, z) => ({ p: [x, y + rr(0.01, 0.05), z], r: [PI / 2 + rr(-0.35, 0.35), rnd() * 6, 0], s: [s[0] * 2 * rr(0.9, 1.4), s[1] * rr(0.7, 1.3), s[2] * 2], c: pick(c) })), VEGGIE) }
const beans = (S, n, f, o = {}) => S.add(memo('bean', () => bend(sphere(16, 12), ([a, b, c]) => [a + 0.35 * b * b, b, c])), scatter(n, f, o, (x, y, z) => ({ p: [x, y + rr(-0.01, 0.03), z], r: [PI / 2 + rr(-0.3, 0.3), rnd() * 6, rnd() * 3], s: [0.052, 0.085, 0.048].map(v => v * rr(0.9, 1.12)), c: pick(['#7c2416', '#5f180f', '#93301d']) })), { rough: 0.2, sss: 0.15, clear: 0.9 })
const chickpeas = (S, n, f, o = {}) => S.add(blob(2, 0.18, 1.4, 18, 12), scatter(n, f, o, (x, y, z) => ({ p: [x, y + rr(-0.005, 0.035), z], r: [rnd() * 6, rnd() * 6, 0], s: rr(0.055, 0.07), c: pick(['#c98a3c', '#b87328', '#d79b4c']) })), { rough: 0.25, sss: 0.3, clear: 0.7 })
const corn = (S, f, x, z, r) => S.add(rbox(1, 0.8, 0.8, 0.3), scatter(46, f, { x, z, r }, (a, y, b) => ({ p: [a, y + rr(0.01, 0.05), b], r: [rnd() * 6, rnd() * 6, 0], s: 0.065, c: pick(['#f7c526', '#fbd84e']) })), { ...VEGGIE, clear: 0.7 })
const springOnion = (S, n, f, o = {}) => S.add(memo('spr', () => tube(circle(1, 0, 24), 0.28, 7)), scatter(n, f, { r: 0.8, ...o }, (x, y, z) => ({ p: [x, y + 0.05, z], r: [rr(-0.9, 0.9), 0, rr(-0.9, 0.9)], s: rr(0.028, 0.045), c: pick(['#62b03a', '#9bd163', '#3f8f2b']) })), VEGGIE)
const friedOnion = (S, n, f, o = {}) => S.add(memo('fon', () => tube(spline([[-1, 0, 0], [-0.4, 0.3, 0.35], [0.3, 0.1, -0.25], [1, 0.35, 0.1]], 8), t => 0.12 * Math.sin(PI * (0.1 + t * 0.85)), 7)), scatter(n, f, { r: 0.6, ...o }, (x, y, z) => ({ p: [x, y + rr(0.005, 0.04), z], r: [rr(-0.5, 0.5), rnd() * 6, rr(-0.4, 0.4)], s: rr(0.07, 0.12), c: pick(['#6d2f10', '#8a4318', '#4f1f0a']) })), { rough: 0.3, sss: 0.1, clear: 0.6 })

/* ------------------------------------------------------------------ placed ingredients: lists of {p, r, s, c} */
const cubes = (S, list, o = {}) => { const { w = 0.2, c = '#fff3d6', mat = {} } = o; S.add(rbox(1, 0.82, 1, 0.12), list.map(q => ({ s: w * rr(0.9, 1.1), r: [rr(-0.35, 0.35), rnd() * 6, rr(-0.35, 0.35)], c, ...q })), { rough: 0.5, sss: 0.5, bump: 0.35, bumpS: 5, fillK: 0.16, ...mat }) }
const chunks = (S, list, o = {}) => { const { w = 0.2, c = ['#b5552a'], mat = {} } = o; list.forEach((q, i) => S.add(blob((i % 5) + 1, 0.55, 1.5), { s: [w * rr(0.9, 1.35), w * rr(0.62, 0.85), w * rr(0.8, 1.05)], r: [rr(-0.4, 0.4), rnd() * 6, rr(-0.4, 0.4)], c: pick(c), ...q }, { ...FRIED, mott: 0.7, mottS: 3.2, mottT: 0.55, col2: '#5a1f0e', ...mat })) }
const onionRings = (S, list) => S.add(memo('oring', () => tube(circle(1, 0, 40), 0.13, 8)), list.map(q => ({ s: [0.16, 0.11, 0.16], c: '#e9c3d4', ...q })), { ...VEGGIE, mott: 0.8, mottS: 1.2, mottT: 0.5, col2: '#b24a7a' })
const lemon = (S, q) => {
  S.add(memo('lem', () => grid(26, 14, (a, b) => { const t = a * PI, s = b * PI; return [Math.cos(s) * 1.18, -Math.sin(s) * Math.sin(t), Math.sin(s) * Math.cos(t)] })), { s: 0.2, c: '#f5d021', ...q }, { ...VEGGIE, bump: 0.7, bumpS: 16 })
  S.add(memo('lemf', () => grid(40, 14, (a, b) => { const t = a * TAU; return [Math.cos(t) * 1.1 * b, 0.015 + 0.03 * Math.abs(Math.sin(t * 4)) * b, Math.sin(t) * 0.93 * b] })), { s: 0.2, c: '#f9e98a', ...q }, CREAMY)
}
/** Half a boiled egg, cut side up. */
const egg = (S, q) => {
  const s = q.s ?? 0.24, e = t => 1 + 0.14 * Math.cos(t)
  S.add(memo('eggw', () => grid(40, 18, (a, b) => { const t = -a * TAU, v = b * PI * 0.5; return [Math.sin(v) * Math.cos(t) * 1.12 * e(t), -Math.cos(v) * 0.8, Math.sin(v) * Math.sin(t) * 0.9] }, true)), { c: '#fffaf0', ...q, s }, CREAMY)
  S.add(memo('eggc', () => grid(40, 8, (a, b) => { const t = -a * TAU; return [b * Math.cos(t) * 1.12 * e(t), 0.02 * (1 - b * b), b * Math.sin(t) * 0.9] }, true)), { ...q, s, c: '#fffbf2' }, CREAMY)
  S.add(memo('eggy', () => grid(30, 10, (a, b) => { const t = -a * TAU, v = b * PI * 0.5; return [0.1 + 0.52 * Math.sin(v) * Math.cos(t), 0.2 * Math.cos(v), 0.5 * Math.sin(v) * Math.sin(t)] }, true)), { ...q, s, c: '#f6a417' }, { ...CREAMY, rough: 0.5, bump: 0.5, bumpS: 5 })
}
const chilli = (S, q, c = '#2f8a22') => S.add(memo('chi', () => tube(spline([[-1, 0, 0], [-0.5, 0.06, 0.1], [0.1, 0.02, 0.02], [0.7, 0, -0.16], [1.05, 0.03, -0.3]], 12), t => 0.15 * Math.pow(Math.max(0, 1 - Math.pow(t, 3)), 0.8) * Math.min(1, t * 9 + 0.35), 12)), { s: 0.28, c, ...q }, { ...VEGGIE, rough: 0.2, clear: 0.9 })
const mint = (S, list) => S.add(longLeaf(), list.map(q => ({ s: 0.16, c: '#2e8b2a', ...q })), { ...HERB, rough: 0.35, clear: 0.35, mott: 0.4, mottS: 2, col2: '#5fbb3c' })
const roti = (S, list, o = {}) => list.forEach((q, i) => S.add(bread(i + 3, 0.035, 0.035), { s: [0.72, 1, 0.72], c: '#e9c792', ...q }, { ...BREAD, tex: 1, col3: '#7a3d14', mott: 0.4, mottS: 2.4, col2: '#f5deb2', ...o }))
/** Rotis folded in half. */
const foldedRoti = (S, list) => list.forEach((q, i) => S.add(memo('froti' + (i % 2), () => bend(bread(6 + i, 0.03, 0.03), ([x, y, z]) => (x > 0 ? [-x * 0.97, 0.075 - y + 0.035 * Math.sin((Math.min(1, x * 5) * PI) / 2) + 0.02 * x, z * 0.98] : [x, y, z]))), { s: [0.74, 1, 0.74], c: '#e8c48c', ...q }, { ...BREAD, tex: 1, col3: '#7a3d14', mott: 0.4, mottS: 2.4, col2: '#f5deb2' }))
const chutney = (S, x, z, c, col2, o = {}) => {
  const { r = 0.3, h = 0.2, steel = false, y = 0 } = o
  steel ? katori(S, { x, z, r, h, y }) : bowl(S, { x, z, r, h, y, c: o.bc ?? '#fbf7ef', rim: 0.02 })
  gravy(S, { x, z, r: r * 0.925, y: y + h * 0.76, c, col2, lump: 0.03, mat: { ...GRAVY, sss: 0.45, rough: 0.3 } })
}
const frillGeo = () => memo('gl', () => grid(24, 12, (u, v) => { const t = u * TAU, q = v * (0.8 + 0.2 * Math.sin(t * 3)); return [q * Math.cos(t), 0.2 * Math.sin(q * 5) + 0.14 * Math.sin(t * 7) * v, q * Math.sin(t)] }, true))
const greens = (S, f, x, z, r, n = 16) => S.add(frillGeo(), scatter(n, f, { x, z, r: r * 0.8 }, (a, y, b) => ({ p: [a, y + rr(0.03, 0.12), b], r: [rr(-0.6, 0.6), rnd() * 6, rr(-0.6, 0.6)], s: rr(0.15, 0.22), c: pick(['#5fae36', '#7cc24a', '#3f8f2b']) })), { ...HERB, rough: 0.35, clear: 0.4 })
const cherry = (S, f, list) => S.add(sphere(), list.map(([x, z]) => ({ p: [x, f(x, z) + 0.09, z], s: 0.115, c: '#e0261a' })), { ...VEGGIE, rough: 0.15, clear: 1 })
const tomatoSlices = (S, list) => S.add(memo('tom', () => lathe(smoothProf([[0, 0.03], [0.9, 0.035], [1, 0.02], [0.95, 0], [0, 0]], 4), 40)), list.map(q => ({ c: '#d92a17', ...q })), { ...VEGGIE, rough: 0.18, clear: 1, mott: 0.5, mottS: 3, col2: '#f2703d' })
const cucumbers = (S, f, list) => list.forEach(([x, z]) => {
  const q = { p: [x, f(x, z) + 0.08, z], r: [0.5, rnd() * 6, 0.25] }
  S.add(memo('cuc', () => lathe(smoothProf([[0, 0.05], [0.9, 0.05], [1, 0.03], [1, -0.03], [0.9, -0.05], [0, -0.05]], 4), 40)), { ...q, s: [0.17, 0.4, 0.17], c: '#d7ecae' }, { ...CREAMY, mott: 0.5, mottS: 2, col2: '#b7dc86' })
  S.add(memo('cucr', () => tube(circle(1, 0, 40), 0.07, 8)), { ...q, s: [0.17, 0.28, 0.17], c: '#2f7a2a' }, VEGGIE)
})
const fries = (S, n, place) => S.add(rbox(1, 1, 1, 0.1), times(n, i => ({ ...place(i), c: pick(['#f6c04a', '#f9cf6a', '#eeaf34']) })), { rough: 0.45, sss: 0.4, mott: 0.4, mottS: 1.6, col2: '#d98a22' })
