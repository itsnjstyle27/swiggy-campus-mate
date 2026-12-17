/* What is on each plate. One function per kind of dish; the catalogue's 60 dishes share them. */

const CURRY = { paneer: ['#e0641b', '#f08a2c'], chicken: ['#e2701f', '#f39a3a'], egg: ['#b8400f', '#d9641c'], chole: ['#8a4312', '#b0621f'], rajma: ['#8c2b12', '#a94018'], dalt: ['#e3a51c', '#f0bd3a'], mutton: ['#6e2a10', '#8f3d17'], fish: ['#d08a12', '#e5a526'], kadhi: ['#eec04a', '#f6d670'], makhani: ['#4a2113', '#6b3420'] }

/** A curry in a bowl, at (x, z). */
function curryBowl(S, kind, o = {}) {
  const { x = 0, z = 0, r = 0.62, h = 0.4, c = '#2b2d33', y = 0 } = o, [a, b] = CURRY[kind], top = y + h * 0.8
  bowl(S, { x, z, r, h, c, y, rim: 0.03, mat: o.mat ?? CERAMIC })
  gravy(S, { x, z, r: r * 0.945, y: top, c: a, col2: b, lump: 0.035, mottS: 3 })
  const around = (n, k, lift, centre = true) => [...(centre ? [{ p: [x, top + lift, z] }] : []), ...times(n, i => ({ p: [x + Math.cos((i / n) * TAU + k) * r * 0.5, top + lift, z + Math.sin((i / n) * TAU + k) * r * 0.5] }))]
  if (kind === 'paneer') cubes(S, around(5, 0.3, 0.045), { w: r * 0.3, c: '#fbe6bd', mat: { mott: 0.5, mottS: 1.5, col2: a, mottT: 0.5 } })
  if (kind === 'chicken') chunks(S, around(4, 0.5, 0.02), { w: r * 0.25, c: ['#d9772a', '#c9621f'], mat: { col2: '#7d2c0c', clear: 0.8, rough: 0.25 } })
  if (kind === 'mutton') chunks(S, around(4, 0.9, 0.02), { w: r * 0.26, c: ['#6b2c14', '#7c371a'], mat: { col2: '#35120a', clear: 0.2, rough: 0.4 } })
  if (kind === 'fish') chunks(S, around(3, 0.3, 0.03, false).map(q => ({ ...q, s: [r * 0.36, r * 0.13, r * 0.24] })), { c: ['#e0a545', '#d8952f'], mat: { col2: '#8a4a0d', clear: 0.6 } })
  if (kind === 'kadhi') chunks(S, around(4, 0.2, 0.02), { w: r * 0.2, c: ['#d79a34', '#c98525'], mat: { col2: '#8f5312' } })
  if (kind === 'egg') { egg(S, { p: [x - r * 0.34, top + 0.09, z + r * 0.1], r: [0.12, 0.5, 0.1], s: 0.2 }); egg(S, { p: [x + r * 0.34, top + 0.09, z - r * 0.12], r: [0.1, 2.6, -0.1], s: 0.2 }) }
  if (kind === 'chole') chickpeas(S, 60, flat(top + 0.02), { x, z, r: r * 0.78 })
  if (kind === 'rajma') beans(S, 46, flat(top + 0.015), { x, z, r: r * 0.78 })
  if (['paneer', 'chicken', 'makhani'].includes(kind)) swirl(S, x, top + 0.05, z, r * (kind === 'makhani' ? 0.5 : 0.62), '#fff3e0', 1.5, 0.02)
  flecks(S, 26, flat(top + 0.045), { x, z, r: r * 0.7 })
  leaves(S, 3, flat(top + 0.1), { x, z, r: r * 0.2, s: [0.07, 0.1] })
}

/** A curry bowl on a plate, with rice or bread beside it. */
function combo(kind, side, o = {}) {
  const S = new Scene({ elev: 46 })
  plate(S, { r: 1.36, c: o.plate ?? '#f7f3ec' })
  curryBowl(S, kind, { x: side === 'rice' ? 0.5 : 0.38, z: 0.16, r: 0.62, y: 0.05, c: o.bowl ?? '#2a4b5c' })
  if (side === 'rice') {
    const f = rice(S, { x: -0.52, z: -0.02, r: 0.66, h: 0.4, y: 0.06, n: 3000, cols: ['#fbf7ea', '#fffdf6', '#f4ecd6'], pw: 0.6 })
    if (o.jeera) S.add(sphere(6, 6), scatter(60, f, { x: -0.52, r: 0.55 }, (x, y, z) => ({ p: [x, y + 0.01, z], r: [PI / 2, rnd() * 6, 0], s: [0.009, 0.034, 0.009], c: '#5a3413' })), {})
    leaves(S, 3, f, { x: -0.52, r: 0.12, s: [0.08, 0.11] })
  }
  if (side === 'roti') foldedRoti(S, [{ p: [-0.28, 0.06, -0.5], r: [0, 0.5, 0] }, { p: [-0.34, 0.13, 0.12], r: [0.03, 0.15, 0.04] }])
  if (side === 'kulcha') roti(S, [{ p: [-0.5, 0.06, -0.3], s: [0.62, 1.5, 0.62], c: '#f2dcae' }, { p: [-0.55, 0.14, 0.25], r: [0.06, 1, 0.1], s: [0.62, 1.5, 0.62], c: '#f4dfb4' }], { col3: '#a85c1f' })
  onionRings(S, [{ p: [0.02, 0.1, 0.98], r: [0.1, 0, 0.1] }, { p: [0.2, 0.13, 1.02], r: [0.2, 1, -0.15] }])
  lemon(S, { p: [-0.25, 0.15, 0.98], r: [0.2, 0.3, 0.1], s: 0.15 })
  chilli(S, { p: [0.62, 0.15, 0.95], r: [0, 0.3, 0], s: 0.22 })
  return S
}

const SAFFRON = ['#fbf6e6', '#fdf9ee', '#f7cf62', '#f2b02e', '#fae7ae', '#fffdf6', '#f6bf45']
function biryani(kind) {
  const S = new Scene({ elev: 41 })
  bowl(S, { r: 1.12, h: 0.62, c: { veg: '#17624f', egg: '#274b7a' }[kind] ?? '#23252b', rim: 0.045 })
  const f = rice(S, { r: 1.05, h: 0.42, y: 0.5, n: 5200, cols: SAFFRON }), at = (x, z, d = 0.05) => [x, f(x, z) + d, z]
  if (kind === 'chicken') chunks(S, [[-0.3, 0.2, 0.08], [0.28, 0.28, 0.07], [0.05, -0.18, 0.08], [0.5, -0.12, 0.04], [-0.55, -0.12, 0.04]].map(q => ({ p: at(...q) })), { w: 0.25, c: ['#c8551a', '#d5651d', '#b9481a'], mat: { col2: '#5c1a08' } })
  if (kind === 'paneer') cubes(S, [[-0.35, 0.25], [0.25, 0.3], [0.02, -0.08], [0.5, -0.05], [-0.5, -0.12], [0.2, -0.4]].map(q => ({ p: at(...q, 0.07) })), { w: 0.24, c: '#f0912d', mat: { mott: 0.85, mottS: 2.2, mottT: 0.56, col2: '#7a2a0a', sss: 0.3 } })
  if (kind === 'egg') [[-0.3, 0.22, 0.35, 0.5], [0.34, 0.14, 0.3, 2.4], [0.0, -0.36, 0.1, 1.4]].forEach(([x, z, a, b]) => egg(S, { p: at(x, z, 0.12), r: [a, b, 0.05], s: 0.24 }))
  if (kind === 'veg') { sticks(S, 34, f, { c: ['#f07f1e', '#e96f13'], s: [0.028, 0.13, 0.028] }); cubes(S, [[-0.3, 0.2], [0.3, 0.25], [0.05, -0.2]].map(q => ({ p: at(...q, 0.04) })), { w: 0.17, c: '#fbe9c6' }) }
  if (kind === 'veg' || kind === 'egg') peas(S, 46, f, { r: 0.9 })
  friedOnion(S, 80, f, { r: 0.8 })
  flecks(S, 40, f, { r: 0.9 })
  mint(S, [{ p: at(0.02, 0.14, 0.16), r: [0.2, 0.3, 0.1] }, { p: at(0.12, 0.05, 0.17), r: [0.3, 2.2, 0] }, { p: at(-0.08, 0.03, 0.17), r: [0.3, 4.2, 0.2] }])
  lemon(S, { p: at(0.72, 0.42, 0.1), r: [0.5, -0.6, 0.25], s: 0.17 })
  return S
}

function dosa(kind = 'masala') {
  const S = new Scene({ elev: 47 })
  plate(S, { r: 1.42, c: '#f4efe4' })
  S.add(memo('banana', () => grid(40, 12, (a, b) => { const x = (a - 0.5) * 2.5, w = 0.95 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(a - 0.5) * 2, 3))), z = (b - 0.5) * 2 * w; return [x, 0.075 + 0.006 * Math.cos(x * 22) + 0.04 * Math.abs(b - 0.5), z] })), { r: [0, 0.12, 0], c: '#3f8f35' }, { ...VEGGIE, mott: 0.5, mottS: 2.4, col2: '#63ab45' })
  // A thin sheet rolled one and a quarter times.
  const roll = memo('dosaroll', () => grid(70, 60, (a, b) => { const t = a * PI * 2.5, r = 0.17 + 0.014 * t, x = (b - 0.5) * 2.35 * (1 - 0.07 * Math.sin(t)) + 0.04 * Math.sin(t * 3); return [x, r * (1 - Math.cos(t)) * 0.62 + 0.02 + 0.008 * vnoise(x * 6, t * 2, 1), r * Math.sin(t) * 1.2] }))
  const my = kind === 'mysore'
  S.add(roll, { p: [0, 0.09, -0.3], r: [0, 0.14, 0], c: my ? '#cf7a26' : '#dd9a3f' }, { rough: 0.42, sss: 0.25, clear: 0.35, bump: 0.5, bumpS: 10, mott: 0.75, mottS: 2.6, mottT: 0.5, col2: my ? '#9c3d10' : '#b8651a' })
  if (kind === 'rava') S.add(sphere(6, 5), times(90, () => ({ p: [rr(-1.05, 1.05), 0.42, -0.3 + rr(-0.16, 0.16)], s: [0.018, 0.006, 0.018], c: pick(['#6b2f0c', '#3f9a2a']) })), {})
  if (kind === 'paneer') cubes(S, [[-1.1, -0.1], [-1.0, 0.08], [1.04, -0.5]].map(([x, z]) => ({ p: [x, 0.17, z] })), { w: 0.13, c: '#fbe3b0' })
  chutney(S, -0.62, 0.56, '#c4471a', '#e17325', { steel: true, r: 0.36, h: 0.24, y: 0.05 })
  flecks(S, 12, flat(0.25), { x: -0.62, z: 0.56, r: 0.22 })
  chutney(S, 0.12, 0.72, '#f7f1de', '#eee3c2', { steel: true, r: 0.27, h: 0.2, y: 0.05 })
  S.add(sphere(8, 6), scatter(12, flat(0.225), { x: 0.12, z: 0.72, r: 0.15 }, (x, y, z) => ({ p: [x, y, z], s: 0.014, c: '#3a1c0c' })), {})
  chutney(S, 0.72, 0.5, my ? '#4e9a2f' : '#c93a1c', my ? '#6bb53f' : '#e0562a', { steel: true, r: 0.27, h: 0.2, y: 0.05 })
  return S
}

function thali(kind = 'mini') {
  const S = new Scene({ elev: 52, at: [0, 0.05, 0] })
  steelPlate(S)
  const spots = { mini: ['dalt', 'chole'], rajma: ['dalt', 'rajma'], paneer: ['paneer', 'makhani'] }[kind]
  curryBowl(S, spots[0], { x: -0.8, z: -0.62, r: 0.39, h: 0.26, y: 0.03, mat: STEEL, c: '#dfe2e5' })
  curryBowl(S, spots[1], { x: 0, z: -0.95, r: 0.39, h: 0.26, y: 0.03, mat: STEEL, c: '#dfe2e5' })
  chutney(S, 0.82, -0.6, '#fffaf0', '#f6efe0', { steel: true, r: 0.38, h: 0.25, y: 0.03 })
  flecks(S, 8, flat(0.24), { x: 0.82, z: -0.6, r: 0.2 })
  const f = rice(S, { x: 0.58, z: 0.3, r: 0.5, h: 0.3, y: 0.04, n: 2100, pw: 0.6 })
  flecks(S, 12, f, { x: 0.58, z: 0.3, r: 0.4 })
  foldedRoti(S, [{ p: [-0.3, 0.04, 0.12], r: [0, 0.25, 0], s: [0.62, 1, 0.62] }, { p: [-0.34, 0.11, 0.44], r: [0.03, 0.05, 0], s: [0.62, 1, 0.62] }])
  if (kind === 'paneer') S.add(sphere(), [{ p: [0.15, 0.16, 0.98], s: 0.15 }, { p: [0.44, 0.15, 1.04], s: 0.14 }].map(q => ({ ...q, c: '#7a3312' })), { rough: 0.18, sss: 0.2, clear: 1, mott: 0.4, mottS: 2, col2: '#a2511c' })
  else { onionRings(S, [{ p: [0.1, 0.08, 1.0] }, { p: [0.28, 0.1, 1.04], r: [0.1, 0, 0.2] }]); chilli(S, { p: [0.66, 0.1, 0.98], r: [0, 0.4, 0], s: 0.2 }) }
  return S
}

function idliVada() {
  const S = new Scene({ elev: 46 })
  plate(S, { r: 1.34, c: '#2e5b57' })
  S.add(memo('idli', () => lathe(smoothProf([[0, 0.3], [0.25, 0.29], [0.44, 0.22], [0.5, 0.12], [0.44, 0.03], [0.2, 0], [0, 0]], 6))), [{ p: [-0.55, 0.06, -0.3] }, { p: [0.12, 0.06, -0.62] }, { p: [-0.12, 0.3, -0.28], r: [0.1, 0, -0.08] }].map(q => ({ ...q, s: 0.92, c: '#fffdf5' })), { ...CREAMY, rough: 0.7, clear: 0, bump: 0.9, bumpS: 14 })
  const vada = memo('vada', () => { const g = tube(circle(0.27, 0, 60), 0.165, 18); return renormal({ ...g, p: g.p.map(([x, y, z]) => { const k = 1 + 0.07 * fbm(x * 8, y * 8, z * 8); return [x * k, y * k * 0.92, z * k] }) }, 18) })
  S.add(vada, { p: [0.74, 0.2, -0.16], r: [0.1, 0, 0.12], c: '#b4621c' }, { ...FRIED, mott: 0.6, mottS: 6, col2: '#7b3a0d' })
  chutney(S, -0.45, 0.56, '#c9601c', '#e08a2e', { r: 0.4, h: 0.28, y: 0.04, steel: true })
  flecks(S, 14, flat(0.28), { x: -0.45, z: 0.56, r: 0.25 })
  chutney(S, 0.38, 0.66, '#f6f0da', '#ebe0bd', { r: 0.29, h: 0.2, y: 0.04, steel: true })
  return S
}

const BOWLS = {
  chicken: ['#e8e2d6', ['#b9834a', '#a06c38', '#cf9c62']], paneer: ['#1f5c53', ['#e9d3a0', '#d9bc7e', '#f3e4bf']], chole: ['#2d4a73', ['#fbf7ea', '#fffdf6', '#f4ecd6']],
  egg: ['#e8e2d6', ['#fbf7ea', '#fffdf6', '#f4ecd6']], bisi: ['#23252b', ['#e08a2a', '#ea9d3a', '#d2761c']], salad: ['#f3efe6', null]
}
function bowlDish(kind) {
  const S = new Scene({ elev: 45 }), [crock, grains] = BOWLS[kind]
  bowl(S, { r: 1.14, h: 0.6, c: crock, rim: 0.04 })
  if (kind === 'salad') {
    const f = dome(1.04, 0.3, 0.6), y = 0.46, g = (a, b) => y + f(a, b) + 0.08
    S.add(pool(1.04, (a, b) => f(a, b) - 0.06), { p: [0, y, 0], c: '#3d7a2a' }, VEGGIE)
    S.add(frillGeo(), scatter(70, (a, b) => y + f(a, b), { r: 0.94 }, (x, h, z) => ({ p: [x, h + rr(-0.02, 0.05), z], r: [rr(-0.7, 0.7), rnd() * 6, rr(-0.7, 0.7)], s: rr(0.17, 0.28), c: pick(['#5fae36', '#7cc24a', '#3f8f2b', '#9fd364']) })), { ...HERB, rough: 0.35, clear: 0.4 })
    cherry(S, g, [[0.5, 0.3], [-0.55, -0.2], [0.1, 0.02]]); cucumbers(S, g, [[0.2, -0.25], [-0.2, 0.28], [0.68, -0.05], [-0.1, 0.65]]); corn(S, g, 0.3, 0.62, 0.2)
    onionRings(S, [[0.36, 0.1], [-0.36, -0.45], [-0.6, 0.28]].map(([x, z]) => ({ p: [x, g(x, z) + 0.08, z], r: [rr(-0.4, 0.4), 0, rr(-0.4, 0.4)] })))
    cubes(S, [[0.2, 0.35], [-0.4, 0.1], [0.45, -0.2], [-0.05, -0.4], [-0.3, 0.5]].map(([x, z]) => ({ p: [x, g(x, z) + 0.05, z] })), { w: 0.17, c: '#fffaf0' })
    return S
  }
  const f = rice(S, { r: 1.07, h: 0.2, y: 0.46, n: 4200, cols: grains, pw: 0.6, len: kind === 'paneer' ? 0.034 : 0.054 }), at = (x, z, d) => [x, f(x, z) + d, z]
  if (kind === 'chicken') {
    times(6, i => S.add(rbox(0.62, 0.15, 0.2, 0.06), { p: at(-0.28 + i * 0.035, 0.52 - i * 0.17, 0.1 + i * 0.005), r: [0.18, 0.32, 0.05], c: '#d08a45' }, { ...FRIED, bump: 0.7, tex: 2, col3: '#4c1f0b', sss: 0.3 }))
    greens(S, f, 0.52, -0.32, 0.4); cherry(S, f, [[0.62, 0.22], [0.48, 0.42], [0.75, 0.04]]); corn(S, f, -0.1, -0.72, 0.28); lemon(S, { p: at(0.16, 0.8, 0.08), r: [0.4, 0.4, 0.1], s: 0.16 })
  }
  if (kind === 'paneer') {
    cubes(S, [[-0.45, 0.25], [-0.2, 0.45], [-0.62, 0.0], [-0.28, 0.1], [0.02, 0.28]].map(q => ({ p: at(...q, 0.08) })), { w: 0.24, c: '#f0a040', mat: { mott: 0.85, mottS: 2.2, mottT: 0.55, col2: '#8a330d', sss: 0.3 } })
    greens(S, f, 0.5, -0.34, 0.42); cherry(S, f, [[0.55, 0.35], [0.35, 0.58], [0.74, 0.12]]); cucumbers(S, f, [[-0.35, -0.55], [-0.12, -0.68], [-0.56, -0.38]])
  }
  if (kind === 'chole') {
    gravy(S, { x: 0.05, z: 0.18, r: 0.66, y: f(0.05, 0.18), c: '#8a4312', col2: '#b0621f', lump: 0.05 }); chickpeas(S, 80, flat(f(0.05, 0.18) + 0.03), { x: 0.05, z: 0.18, r: 0.56 })
    onionRings(S, [{ p: at(0.6, -0.4, 0.06), r: [0.3, 0, 0.1] }, { p: at(0.45, -0.55, 0.08), r: [0.1, 1, 0.2] }]); lemon(S, { p: at(-0.6, -0.45, 0.06), r: [0.3, 2, 0.2], s: 0.17 }); leaves(S, 6, flat(f(0.05, 0.18) + 0.1), { x: 0.05, z: 0.18, r: 0.22, s: [0.08, 0.12] })
  }
  if (kind === 'egg') {
    S.add(blob(3, 0.7, 2.3, 26, 16), scatter(46, f, { x: -0.15, z: 0.16, r: 0.62 }, (x, y, z) => ({ p: [x, y + 0.04, z], r: [rnd() * 6, rnd() * 6, 0], s: rr(0.08, 0.14), c: pick(['#f4c440', '#f8d868', '#fff0b8', '#eeb02a']) })), CREAMY)
    peas(S, 18, f, { x: -0.15, z: 0.16, r: 0.6 }); cherry(S, f, [[0.65, -0.1], [0.55, 0.15]]); cucumbers(S, f, [[0.5, -0.5], [0.25, -0.65], [0.68, -0.36]]); leaves(S, 7, f, { x: -0.15, z: 0.16, r: 0.3, s: [0.07, 0.11], lift: 0.14 })
  }
  if (kind === 'bisi') {
    peas(S, 50, f, { r: 0.9 }); sticks(S, 26, f, { s: [0.026, 0.1, 0.026] }); leaves(S, 5, f, { r: 0.25, s: [0.09, 0.13], lift: 0.05 }); chilli(S, { p: at(0.25, 0.2, 0.06), r: [0, 1, 0.1], s: 0.26 }, '#a3180f')
    S.add(memo('cashew', () => tube(spline([[-0.8, 0, 0.3], [-0.5, 0, -0.2], [0, 0, -0.4], [0.5, 0, -0.2], [0.8, 0, 0.3]], 8), t => 0.24 * Math.pow(Math.sin(PI * (0.08 + 0.84 * t)), 0.6), 12)), scatter(9, f, { r: 0.6 }, (x, y, z) => ({ p: [x, y + 0.05, z], r: [rr(-0.3, 0.3), rnd() * 6, 0], s: 0.12, c: '#eec27a' })), CREAMY)
  }
  return S
}

function noodles(kind) {
  const S = new Scene({ elev: 44 })
  bowl(S, { r: 1.14, h: 0.6, c: kind === 'paneer' ? '#f1ede4' : '#b3261e', rim: 0.045 })
  const f = noodlePile(S, { r: 1.06, h: 0.34, y: 0.46, n: 190 }), at = (x, z, d) => [x, f(x, z) + d, z]
  sticks(S, 46, f, { c: ['#f07f1e', '#e0261a', '#5fae36', '#8cc63f'], s: [0.02, 0.15, 0.02] })
  if (kind === 'paneer') cubes(S, [[-0.35, 0.3], [0.2, 0.42], [0.02, 0.02], [0.5, 0.05], [-0.5, -0.1]].map(q => ({ p: at(...q, 0.09) })), { w: 0.23, c: '#c8501c', mat: { mott: 0.7, mottS: 2, col2: '#8f2a0c', rough: 0.2, clear: 0.9 } })
  else S.add(blob(4, 0.3, 2.4), [[-0.3, 0.32], [0.22, 0.4], [0.0, 0.0], [0.5, 0.08]].map(q => ({ p: at(...q, 0.12), r: [rnd() * 6, rnd() * 6, 0], s: 0.215, c: '#6b2a12' })), { ...FRIED, rough: 0.42, clear: 0.15, mott: 0.6, mottS: 4, col2: '#3a1208' })
  springOnion(S, 34, f, { r: 0.75 })
  return S
}

function friedRice(kind) {
  const S = new Scene({ elev: 44 }), hot = kind === 'schezwan'
  bowl(S, { r: 1.14, h: 0.56, c: hot ? '#b3261e' : '#23252b', rim: 0.045 })
  const f = rice(S, { r: 1.06, h: 0.36, y: 0.44, n: 4600, cols: hot ? ['#e0752c', '#d65f1d', '#eb9444', '#c74d16'] : ['#f4dfa4', '#efcf85', '#fbeec6'] })
  peas(S, 50, f, { r: 0.9 })
  sticks(S, 40, f, { c: ['#f07f1e', '#e0261a', '#5fae36'], s: [0.026, 0.08, 0.026] })
  if (!hot) chunks(S, [[-0.3, 0.3], [0.25, 0.36], [0.0, 0.02], [0.5, 0.0], [-0.55, 0.0], [0.2, -0.36]].map(([x, z]) => ({ p: [x, f(x, z) + 0.07, z] })), { w: 0.18, c: ['#a92a12', '#be3a17'], mat: { clear: 0.15, rough: 0.42, col2: '#4d0f07' } })
  springOnion(S, 40, f)
  chilli(S, { p: [0.1, f(0.1, 0.5) + 0.07, 0.5], r: [0, 0.5, 0.15], s: 0.26 }, '#c01a10')
  return S
}

function kathi(kind = 'paneer', withFries = false) {
  const S = new Scene({ elev: 42, at: [0, 0.18, 0] })
  S.add(rbox(2.5, 0.08, 1.55, 0.03), { p: [0, 0.04, 0.05], r: [0, 0.08, 0], c: '#a8713f' }, { rough: 0.55, mott: 0.5, mottS: 2.4, col2: '#7f4f27' })
  const wrap = memo('rollb', () => grid(48, 44, (a, b) => { const t = a * TAU, x = (b - 0.5) * 1.75, r = 0.255 + 0.012 * vnoise(x * 5, a * 8, 2) + 0.02 * Math.sin(b * 3); return [x, r * Math.sin(t), r * Math.cos(t)] }, true))
  const paper = memo('rollp', () => grid(60, 24, (a, b) => { const t = a * TAU, x = -0.92 + b * (1.05 + 0.16 * Math.sin(t + 1)), r = 0.283 + 0.012 * Math.sin(t * 9) * (1 - b) - (b < 0.1 ? 1.6 * (0.1 - b) : 0); return [x, r * Math.sin(t), r * Math.cos(t)] }, true))
  for (const [x, y, z, a] of withFries ? [[-0.1, 0.36, -0.36, 0.28]] : [[-0.05, 0.36, -0.4, 0.3], [0.1, 0.36, 0.3, 0.16]]) {
    const m = rotM([0, a, 0]), w = (u, v, k) => add([x, y, z], add(mul(m[0], u), add(mul(m[1], v), mul(m[2], k))))
    S.add(wrap, { p: [x, y, z], r: [0, a, 0], c: '#e0ae66' }, { ...BREAD, tex: 1, col3: '#8a4614', mott: 0.5, mottS: 3, col2: '#f2d394' })
    S.add(paper, { p: [x, y, z], r: [0, a, 0], c: '#fdfaf3' }, { rough: 0.65, sss: 0.5, tex: 5, col3: '#ff5200' })
    const fill = times(26, () => { const t = rnd() * TAU, q = Math.sqrt(rnd()) * 0.2; return w(0.84 + rr(-0.04, 0.1), Math.sin(t) * q, Math.cos(t) * q) })
    if (kind === 'paneer') cubes(S, fill.slice(0, 11).map(p => ({ p })), { w: 0.13, c: '#f0a040', mat: { mott: 0.7, mottS: 2, col2: '#a5400f' } })
    else chunks(S, fill.slice(0, 10).map(p => ({ p })), { w: 0.1, c: ['#b4521d', '#c96526'] })
    S.add(rbox(1, 0.2, 1, 0.08), fill.slice(11, 18).map(p => ({ p, r: [rnd() * 6, rnd() * 6, 0], s: [0.15, 0.1, 0.03], c: '#b24a7a' })), VEGGIE)
    S.add(leafGeo(), fill.slice(16).map(p => ({ p, r: [rnd() * 6, rnd() * 6, 0], s: 0.09, c: '#4fae32' })), HERB)
  }
  if (withFries) fries(S, 34, i => ({ p: [0.12 + rr(-0.5, 0.45), 0.13 + (i / 34) * 0.2, 0.42 + rr(-0.22, 0.26)], r: [PI / 2 + rr(-0.16, 0.16), rnd() * 6, rr(0, 1)], s: [0.075, rr(0.42, 0.62), 0.075] }))
  withFries ? chutney(S, 0.95, 0.52, '#b81f12', '#d6351f', { r: 0.2, h: 0.15, y: 0.08 }) : chutney(S, -0.98, 0.62, '#4e9a2f', '#6bb53f', { r: 0.2, h: 0.15, y: 0.08 })
  return S
}

function pizza(kind = 'margherita') {
  const S = new Scene({ elev: 52, at: [0, 0.02, 0] })
  board(S)
  S.add(memo('crust', () => { const g = lathe(smoothProf([[0, 0.12], [0.9, 0.12], [1.04, 0.17], [1.14, 0.235], [1.24, 0.19], [1.26, 0.1], [1.2, 0.04], [0, 0.04]], 8), 120); g.p = g.p.map(([x, y, z]) => { const a = Math.atan2(z, x), k = 1 + 0.025 * vnoise(Math.cos(a) * 3, Math.sin(a) * 3, 2) + 0.012 * fbm(x * 5, y * 5, z * 5); return [x * k, y * (1 + 0.2 * vnoise(x * 4, 1, z * 4)), z * k] }); return renormal(g, 120) }), { c: '#dc9a48' }, { ...BREAD, mott: 0.75, mottS: 3.2, mottT: 0.52, col2: '#a4581c' })
  const top = (a, b) => 0.15 + 0.03 * fbm(a * 4, b * 4, 2)
  S.add(pool(1.07, top), { c: '#f7cf62' }, { ...CREAMY, rough: 0.25, clear: 0.8, bump: 0.6, bumpS: 6, mott: 0.95, mottS: 3.4, mottT: 0.56, col2: '#cf3f17' })
  S.add(blob(2, 0.35, 1.6), scatter(26, top, { r: 0.95 }, (x, y, z) => ({ p: [x, y + 0.005, z], r: [0, rnd() * 6, 0], s: [rr(0.12, 0.2), 0.03, rr(0.1, 0.17)], c: pick(['#fdf1c8', '#fbe4a0', '#fff7de']) })), { ...CREAMY, rough: 0.22, clear: 0.9, mott: 0.4, mottS: 2.4, mottT: 0.62, col2: '#d88a2c' })
  if (kind === 'margherita') {
    tomatoSlices(S, [[0.3, 0.45], [-0.5, 0.2], [0.55, -0.3], [-0.2, -0.55], [-0.25, 0.72]].map(([x, z]) => ({ p: [x, top(x, z) + 0.02, z], s: [0.17, 1, 0.17] })))
    mint(S, [[0, 0.1], [0.12, 0.02], [-0.06, -0.05], [0.62, 0.3], [-0.6, -0.25], [0.1, -0.8]].map(([x, z], i) => ({ p: [x, top(x, z) + 0.07, z], r: [0.15, i * 1.9, 0.1], s: 0.19 })))
  } else {
    cubes(S, [[0.3, 0.45], [-0.45, 0.3], [0.5, -0.3], [-0.2, -0.5], [0.0, 0.05], [0.0, 0.78], [-0.72, -0.2], [0.72, 0.15], [0.22, -0.72]].map(([x, z]) => ({ p: [x, top(x, z) + 0.06, z] })), { w: 0.17, c: '#f0a040', mat: { mott: 0.8, mottS: 2, col2: '#8f330d' } })
    S.add(rbox(1, 0.2, 1, 0.08), scatter(22, top, { r: 0.92 }, (x, y, z) => ({ p: [x, y + 0.04, z], r: [rr(-0.2, 0.2), rnd() * 6, rr(-0.2, 0.2)], s: [0.19, 0.16, 0.05], c: pick(['#3f9a2a', '#57b03a', '#b24a7a', '#e0261a']) })), VEGGIE)
  }
  S.add(sphere(6, 5), scatter(90, top, { r: 1 }, (x, y, z) => ({ p: [x, y + 0.025, z], r: [0, rnd() * 6, 0], s: [0.016, 0.006, 0.009], c: pick(['#2f6b1f', '#b3240f']) })), {})
  return S
}

function momos(kind = 'steamed') {
  const S = new Scene({ elev: 45, at: [0.08, 0.1, 0.1], dist: 8.2 }), fried = kind === 'fried', y = fried ? 0.07 : 0.16
  if (fried) plate(S, { r: 1.34, c: '#23252b' })
  else {
    S.add(memo('steam', () => lathe(smoothProf([[0, 0.14], [1.2, 0.14], [1.22, 0.16], [1.23, 0.42], [1.26, 0.45], [1.31, 0.44], [1.33, 0.4], [1.33, 0.05], [1.3, 0], [0, 0]], 5))), { c: '#d6a45c' }, { rough: 0.6, mott: 0.5, mottS: 5, col2: '#b98340' })
    S.add(tube(circle(1.335, 0.2), 0.035, 8), { c: '#b07a38' }, {})
    S.add(rbox(2.36, 0.02, 0.05, 0.008), times(19, i => { const z = -1.08 + i * 0.12; return { p: [0, 0.15, z], s: [Math.sqrt(Math.max(0.02, 1 - Math.pow(z / 1.22, 2))), 1, 1], c: '#c99450' } }), {})
  }
  const prof = [[0, 0.62], [0.1, 0.6], [0.3, 0.5], [0.55, 0.4], [0.82, 0.22], [0.98, 0.08], [0.9, 0], [0, 0]]
  const momo = memo('momo', () => grid(96, 34, (a, b) => { const t = -a * TAU, q = Math.pow(b, 0.9) * 7, i = Math.min(6, Math.floor(q)), k = q - i, s = k * k * (3 - 2 * k); let r = prof[i][0] + (prof[i + 1][0] - prof[i][0]) * (i === 0 ? k : s); const h = prof[i][1] + (prof[i + 1][1] - prof[i][1]) * s; r *= 1 + 0.15 * Math.max(0, Math.min(1, (h - 0.12) / 0.3)) * Math.sin(t * 13 + h * 5); return [r * Math.cos(t), h, r * Math.sin(t)] }, true))
  S.add(momo, [[0, 0.02], ...times(6, i => [Math.cos((i / 6) * TAU + 0.25) * 0.78, Math.sin((i / 6) * TAU + 0.25) * 0.78])].map(([x, z], i) => ({ p: [x, y, z], r: [rr(-0.06, 0.06), i * 1.3, rr(-0.06, 0.06)], s: 0.37, c: fried ? '#dc9338' : '#fdf6e6' })), fried ? { ...FRIED, mott: 0.7, mottS: 3, col2: '#a85a18' } : { ...CREAMY, sss: 0.6, rough: 0.3, mott: 0.25, mottS: 1.8, col2: '#f2cf9c' })
  fried ? chutney(S, 0.98, 0.72, '#b81f12', '#d6351f', { r: 0.3, h: 0.2, y: 0.05 }) : chutney(S, 1.06, 1.0, '#b81f12', '#d6351f', { r: 0.32, h: 0.24 })
  leaves(S, 6, flat(y + 0.1), { x: 0.4, z: 0.42, r: 0.12, s: [0.07, 0.1] })
  return S
}

function burger() {
  const S = new Scene({ elev: 24, at: [0, 0.62, 0], dist: 7.8, R: 2.3 })
  board(S, 1.25)
  S.add(lathe(smoothProf([[0, 0.24], [0.75, 0.24], [0.9, 0.2], [0.93, 0.1], [0.85, 0.01], [0, 0]], 6)), { p: [0, 0.07, 0], c: '#d98f3c' }, { ...BREAD, mott: 0.4, mottS: 2, col2: '#b96f22' })
  const frill = (y, r, c, sd) => S.add(grid(140, 8, (a, b) => { const t = a * TAU, q = r * (0.5 + 0.5 * b) * (1 + 0.05 * Math.sin(t * 5 + sd) * b); return [q * Math.cos(t), 0.05 * Math.sin(t * 13 + sd) * b * b + 0.03 * Math.sin(t * 29) * b - 0.05 * b * b, q * Math.sin(t)] }, true), { p: [0, y, 0], c }, { ...HERB, rough: 0.3, clear: 0.5 })
  frill(0.35, 1.06, '#6cb83c', 1)
  S.add(blob(3, 0.12, 5, 70, 40), { p: [0, 0.48, 0], s: [0.96, 0.15, 0.96], c: '#8a4418' }, { ...FRIED, mott: 0.6, mottS: 5, col2: '#4f220a' })
  S.add(grid(30, 30, (a, b) => { const x = (a - 0.5) * 1.75, z = (b - 0.5) * 1.75; return [x, -Math.max(0, Math.hypot(x, z) - 0.82) * 0.75, z] }), { p: [0, 0.645, 0], r: [0, 0.5, 0], c: '#fbb824' }, { ...CREAMY, rough: 0.3 })
  tomatoSlices(S, [[-0.4, 0.4], [0.42, 0.36], [0, -0.4], [0.05, 0.55]].map(([x, z]) => ({ p: [x, 0.67, z], s: [0.44, 2, 0.44] })))
  frill(0.77, 1.03, '#83c94e', 3)
  onionRings(S, [{ p: [0.5, 0.78, 0.62], s: [0.33, 0.2, 0.33] }, { p: [-0.5, 0.78, 0.6], s: [0.33, 0.2, 0.33] }])
  S.add(lathe(smoothProf([[0, 0.62], [0.35, 0.585], [0.68, 0.45], [0.88, 0.24], [0.94, 0.1], [0.88, 0.0], [0, 0]], 8)), { p: [0, 0.8, 0], c: '#d4812c' }, { rough: 0.28, sss: 0.25, clear: 0.6, mott: 0.6, mottS: 1.5, mottT: 0.5, col2: '#b25f18' })
  S.add(sphere(8, 8), times(80, () => { const a = rnd() * TAU, q = Math.sqrt(rnd()) * 0.68; return { p: [Math.cos(a) * q, 1.424 - 0.36 * q * q, Math.sin(a) * q], up: norm([Math.cos(a) * q * 0.8, 1, Math.sin(a) * q * 0.8]), spin: rnd() * 6, s: [0.02, 0.012, 0.034], c: '#fdf0cf' } }), CREAMY)
  return S
}

function coffeeFries() {
  const S = new Scene({ elev: 26, at: [0.05, 0.62, 0], dist: 7.9, R: 2.4 })
  S.add(lathe(smoothProf([[0, 0.05], [0.3, 0.05], [0.36, 0.3], [0.42, 0.9], [0.47, 1.4], [0.49, 1.42], [0.5, 1.4], [0.45, 0.9], [0.39, 0.28], [0.33, 0], [0, 0]], 6)), { p: [-0.55, 0, 0.1], c: '#b57c4e' }, { rough: 0.08, f0: 0.08, clear: 1, sss: 0.4, mott: 0.75, mottS: 1.1, mottT: 0.52, col2: '#7a4824', fillK: 0.18 })
  S.add(blob(2, 0.22, 2.2, 40, 24), [[1.46, 0.44, 0.17], [1.6, 0.31, 0.15], [1.73, 0.17, 0.13]].map(([y, w, h]) => ({ p: [-0.55, y, 0.1], s: [w, h, w], c: '#fffaf0' })), CREAMY)
  S.add(rbox(1, 1, 1, 0.2), times(40, () => { const [a, b] = disc(0.32); return { p: [-0.55 + a, 1.66 - Math.hypot(a, b) * 0.3, 0.1 + b], r: [rnd() * 6, rnd() * 6, 0], s: [0.05, 0.014, 0.02], c: '#4c230e' } }), {})
  S.add(tube([[-0.35, 1.2, 0.02], [-0.22, 1.7, -0.04], [-0.1, 2.12, -0.1]], 0.045, 12), { c: '#ff5200' }, { rough: 0.3, clear: 0.6 })
  S.add(grid(60, 10, (a, b) => { const t = a * TAU, q = (0.34 + 0.13 * b) * Math.min(1 / Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t))), 1.22); return [q * Math.cos(t), b * (0.75 - 0.12 * Math.sin(t)), q * Math.sin(t) * 0.75] }, true), { p: [0.6, 0, 0.2], c: '#e23a1c' }, { rough: 0.5, clear: 0.2, tex: 5, col3: '#fff4e6' })
  fries(S, 34, () => ({ p: [0.6 + rr(-0.36, 0.36), 0.72 + rr(-0.1, 0.28), 0.2 + rr(-0.2, 0.22)], r: [rr(-0.22, 0.22), rnd() * 2, rr(-0.28, 0.28)], s: [0.085, rr(0.7, 0.95), 0.085] }))
  return S
}

function pavBhaji() {
  const S = new Scene({ elev: 46 }), o = { x: 0.34, z: 0.2, r: 0.5 }
  plate(S, { r: 1.36, c: '#f7f3ec' })
  bowl(S, { x: 0.34, z: 0.2, r: 0.7, h: 0.36, y: 0.04, c: '#2a2c32' })
  gravy(S, { x: 0.34, z: 0.2, r: 0.66, y: 0.34, c: '#b5360f', col2: '#d9621c', lump: 0.1, mottS: 5, mat: { ...GRAVY, bump: 1.4, bumpS: 10 } })
  S.add(rbox(1, 0.4, 1, 0.14), { p: [0.34, 0.44, 0.2], r: [0.06, 0.5, 0.05], s: 0.2, c: '#fde58a' }, { ...CREAMY, clear: 0.7 })
  flecks(S, 40, flat(0.4), o)
  S.add(rbox(1, 1, 1, 0.15), scatter(34, flat(0.39), o, (x, y, z) => ({ p: [x, y, z], r: [rnd() * 6, rnd() * 6, 0], s: 0.04, c: pick(['#e9c3d4', '#f5e6ee']) })), VEGGIE)
  const pav = memo('pav', () => lathe(smoothProf([[0, 0.34], [0.25, 0.32], [0.4, 0.22], [0.43, 0.1], [0.38, 0], [0, 0]], 6), 60, t => [Math.min(1.16, 1 / Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t)))), 0]))
  S.add(pav, [{ p: [-0.66, 0.06, -0.42] }, { p: [-0.68, 0.06, 0.36], r: [0, 0.12, 0] }].map(q => ({ ...q, s: 0.95, c: '#d8842e' })), { rough: 0.3, sss: 0.25, clear: 0.5, mott: 0.6, mottS: 1.8, col2: '#b5631a' })
  lemon(S, { p: [-0.12, 0.17, 0.98], r: [0.2, 0.3, 0.1], s: 0.15 })
  onionRings(S, [{ p: [0.2, 0.13, -0.9], r: [0.1, 0, 0] }, { p: [0.36, 0.14, -0.94], r: [0.2, 0, 0.1] }])
  return S
}

function parathas() {
  const S = new Scene({ elev: 47 })
  plate(S, { r: 1.38, c: '#2e5b57' })
  times(3, i => S.add(bread(i + 11, 0.055, 0.04), { p: [-0.34, 0.06 + i * 0.075, -0.12 + i * 0.03], r: [0.01, i * 1.7, 0.01], s: [0.86, 1, 0.86], c: '#dfa44f' }, { ...BREAD, clear: 0.4, rough: 0.45, tex: 1, col3: '#7d3c10', mott: 0.5, mottS: 2.2, col2: '#f0cb84' }))
  S.add(rbox(1, 0.4, 1, 0.14), { p: [-0.34, 0.31, -0.06], r: [0.04, 0.4, 0.03], s: 0.18, c: '#fde58a' }, { ...CREAMY, clear: 0.8 })
  flecks(S, 22, flat(0.275), { x: -0.34, z: -0.06, r: 0.6 })
  chutney(S, 0.72, 0.46, '#fffaf0', '#f6efe0', { r: 0.4, h: 0.28, y: 0.04 })
  flecks(S, 12, flat(0.27), { x: 0.72, z: 0.46, r: 0.22 })
  chutney(S, 0.78, -0.42, '#b8380e', '#d8641c', { r: 0.27, h: 0.19, y: 0.04 })
  chilli(S, { p: [0.12, 0.16, 0.98], r: [0, 0.2, 0], s: 0.26 })
  onionRings(S, [{ p: [-0.45, 0.14, 0.98], r: [0.15, 0, 0.1] }])
  return S
}

function uttapam() {
  const S = new Scene({ elev: 50 }), o = { x: -0.2, z: -0.14, r: 0.78 }
  plate(S, { r: 1.4, c: '#f4efe4' })
  S.add(bread(21, 0.08, 0.03), { p: [-0.2, 0.06, -0.14], s: [0.98, 1.2, 0.98], c: '#f5dfae' }, { ...BREAD, tex: 1, col3: '#c27a2a', mott: 0.3, mottS: 2, col2: '#fbefcf' })
  S.add(rbox(1, 0.6, 1, 0.2), scatter(130, flat(0.16), o, (x, y, z) => ({ p: [x, y, z], r: [rnd(), rnd() * 6, 0], s: rr(0.05, 0.085), c: pick(['#d92a17', '#e34a2c', '#b24a7a', '#dba0bd', '#3f9a2a', '#57b03a']) })), VEGGIE)
  S.add(sphere(6, 8), scatter(150, flat(0.19), o, (x, y, z) => ({ p: [x, y, z], r: [PI / 2, rnd() * 6, 0], s: [0.012, 0.07, 0.012], c: '#fbe7a6' })), CREAMY)
  chutney(S, 0.86, 0.5, '#c4471a', '#e17325', { r: 0.33, h: 0.22, y: 0.05, steel: true })
  chutney(S, 0.3, 0.92, '#f7f1de', '#eee3c2', { r: 0.26, h: 0.18, y: 0.05, steel: true })
  return S
}

function alooGobhi() {
  const S = new Scene({ elev: 46 }), o = { x: 0.44, z: 0.14, r: 0.48 }, f = (a, b) => 0.3 + dome(0.6, 0.12)(a - 0.44, b - 0.14)
  plate(S, { r: 1.36, c: '#f7f3ec' })
  foldedRoti(S, [{ p: [-0.3, 0.06, -0.46], r: [0, 0.5, 0] }, { p: [-0.36, 0.13, 0.16], r: [0.03, 0.15, 0.04] }])
  bowl(S, { x: 0.44, z: 0.14, r: 0.64, h: 0.34, y: 0.04, c: '#2a4b5c' })
  S.add(pool(0.6, dome(0.6, 0.1)), { p: [0.44, 0.28, 0.14], c: '#c98a1c' }, GRAVY)
  S.add(blob(5, 0.55, 3.2, 34, 20), scatter(22, f, o, (x, y, z) => ({ p: [x, y + 0.02, z], r: [rnd(), rnd() * 6, 0], s: rr(0.1, 0.14), c: pick(['#f3d582', '#eec45c', '#f7e2a6']) })), { ...FRIED, mott: 0.6, mottS: 3, col2: '#b4691a' })
  cubes(S, scatter(8, f, o, (x, y, z) => ({ p: [x, y + 0.05, z] })), { w: 0.15, c: '#f0c040', mat: { mott: 0.5, mottS: 1.6, col2: '#b4691a' } })
  flecks(S, 30, (a, b) => f(a, b) + 0.12, o)
  onionRings(S, [{ p: [0.02, 0.12, 1.0] }])
  lemon(S, { p: [-0.3, 0.16, 0.96], r: [0.2, 0.3, 0.1], s: 0.15 })
  return S
}

function gulabJamun() {
  const S = new Scene({ elev: 42 })
  bowl(S, { r: 1.05, h: 0.56, c: '#f5efe2', rim: 0.04 })
  gravy(S, { r: 0.97, y: 0.36, c: '#c9711a', col2: '#e39a35', lump: 0.005, mott: 0.4, mat: { ...GRAVY, bump: 0, rough: 0.06 } })
  const p = [[0, 0.05], ...times(5, i => [Math.cos((i / 5) * TAU + 0.3) * 0.58, Math.sin((i / 5) * TAU + 0.3) * 0.58])]
  S.add(blob(2, 0.04, 2, 48, 30), p.map(([x, z], i) => ({ p: [x, i ? 0.43 : 0.5, z], s: i ? 0.29 : 0.31, c: '#7d3110' })), { rough: 0.16, sss: 0.25, clear: 1, mott: 0.5, mottS: 2.2, col2: '#a64d18' })
  S.add(rbox(1, 1, 1, 0.2), times(70, () => { const q = pick(p), [a, b] = disc(0.17); return { p: [q[0] + a, (q === p[0] ? 0.805 : 0.72) - (a * a + b * b) * 1.6, q[1] + b], r: [rnd() * 6, rnd() * 6, 0], s: [0.05, 0.016, 0.026], c: pick(['#7fae3a', '#a6cc5a', '#5f8f28']) } }), {})
  return S
}

function chaiSamosa() {
  const S = new Scene({ elev: 36, at: [0, 0.3, 0] })
  plate(S, { r: 1.0, x: -0.42, z: -0.1, c: '#f7f3ec' })
  const samosa = memo('samosa', () => grid(60, 30, (a, b) => { const t = a * TAU, tri = Math.cos(PI / 3) / Math.cos(((t + PI / 6) % (TAU / 3)) - PI / 3), k = Math.sin(Math.min(1, b * 1.15) * PI * 0.5), r = (0.35 * tri + 0.65 * 0.62) * k; return [r * Math.cos(t) * 1.05, 0.95 * (1 - Math.pow(b, 1.5)), r * Math.sin(t)] }, true))
  S.add(samosa, [{ p: [-0.72, 0.06, -0.3], r: [0, 0.3, 0] }, { p: [-0.1, 0.06, -0.34], r: [0, 1.5, 0.05] }, { p: [-0.46, 0.06, 0.28], r: [0.05, 2.4, 0] }].map(q => ({ ...q, s: 0.64, c: '#d48a30' })), { ...FRIED, bump: 1.1, bumpS: 8, mott: 0.65, mottS: 3.6, col2: '#a65a16' })
  S.add(lathe(smoothProf([[0, 0.06], [0.26, 0.06], [0.33, 0.5], [0.38, 0.8], [0.4, 0.81], [0.41, 0.79], [0.36, 0.46], [0.29, 0], [0, 0]], 6)), { p: [0.9, 0, 0.34], c: '#b5713a' }, { rough: 0.08, f0: 0.08, clear: 1, sss: 0.4, fillK: 0.18 })
  gravy(S, { x: 0.9, z: 0.34, r: 0.365, y: 0.74, c: '#c98a52', col2: '#e0ab76', lump: 0.004, mat: { ...GRAVY, bump: 0 } })
  chutney(S, 0.16, 0.78, '#4e9a2f', '#6bb53f', { r: 0.24, h: 0.16 })
  return S
}
