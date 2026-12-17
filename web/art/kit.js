// A small studio renderer for the app's food art. No libraries.
// Every object is real geometry. The picture is the average of many shadow-mapped lights
// (a soft key light plus a dome of sky light), which gives soft shadows and contact shading.
// The background stays transparent, with the dish's own shadow kept in the alpha channel.

/* ------------------------------------------------------------------ maths */
let _s = 1
const seed = n => { _s = n >>> 0 || 1 }
const rnd = () => { _s |= 0; _s = (_s + 0x6d2b79f5) | 0; let t = Math.imul(_s ^ (_s >>> 15), 1 | _s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const rr = (a, b) => a + (b - a) * rnd()
const pick = a => a[Math.floor(rnd() * a.length)]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const hash3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), f = t => t * t * (3 - 2 * t)
  const u = f(x - xi), v = f(y - yi), w = f(z - zi), L = (a, b, t) => a + (b - a) * t
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k)
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1
}
const fbm = (x, y, z) => vnoise(x, y, z) * 0.6 + vnoise(x * 2.1, y * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, y * 4.3, z * 4.3) * 0.12
const hex = h => { if (Array.isArray(h)) return h; const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.pow(v / 255, 2.2)) }
const rotM = ([ax, ay, az]) => { // Y then X then Z
  const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay), cz = Math.cos(az), sz = Math.sin(az)
  return [[cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz], [-cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz], [sy * cx, -sx, cy * cx]] // columns
}
/** Columns of a rotation that takes +Y to `n`, spun by `a`. */
const upTo = (n, a = 0) => { const h = Math.abs(n[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]; let t = norm(cross(h, n)), b = cross(n, t); const c = Math.cos(a), s = Math.sin(a); return [add(mul(t, c), mul(b, s)), n, add(mul(b, c), mul(t, -s))] }

/* ------------------------------------------------------------------ geometry: {p, n, i} */
function grid(nu, nv, f, wrapU = false) {
  const p = [], i = []
  for (let v = 0; v <= nv; v++) for (let u = 0; u <= nu; u++) p.push(f(u / nu, v / nv))
  for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) { const a = v * (nu + 1) + u, b = a + 1, c = a + nu + 1, d = c + 1; i.push(a, c, b, b, c, d) }
  const n = p.map(() => [0, 0, 0])
  for (let k = 0; k < i.length; k += 3) { const [a, b, c] = [i[k], i[k + 1], i[k + 2]]; const m = cross(sub(p[b], p[a]), sub(p[c], p[a])); for (const q of [a, b, c]) n[q] = add(n[q], m) }
  if (wrapU) for (let v = 0; v <= nv; v++) { const a = v * (nu + 1), b = a + nu, s = add(n[a], n[b]); n[a] = s; n[b] = s }
  return { p, n: n.map(norm), i }
}
const geoCache = {}
const memo = (k, f) => (geoCache[k] ??= f())
const PI = Math.PI, TAU = PI * 2
const sphere = (u = 20, v = 12) => memo(`s${u},${v}`, () => grid(u, v, (a, b) => [Math.sin(b * PI) * Math.cos(-a * TAU), Math.cos(b * PI), Math.sin(b * PI) * Math.sin(-a * TAU)], true))
const blob = (sd = 1, amp = 0.25, fr = 1.6, u = 36, v = 22) => memo(`b${sd},${amp},${fr},${u}`, () => grid(u, v, (a, b) => { const d = [Math.sin(b * PI) * Math.cos(-a * TAU), Math.cos(b * PI), Math.sin(b * PI) * Math.sin(-a * TAU)]; const r = 1 + amp * fbm(d[0] * fr + sd * 7.1, d[1] * fr + sd * 3.3, d[2] * fr); return mul(d, r) }, true))
/** Solid of revolution. `wob` bends the rim for hand-made things such as breads. */
const lathe = (prof, seg = 96, wob = null) => grid(seg, prof.length - 1, (a, b) => { const [r, y] = prof[Math.round(b * (prof.length - 1))]; const t = -a * TAU, k = wob ? wob(t, r, y) : [1, 0]; return [r * k[0] * Math.cos(t), y + k[1], r * k[0] * Math.sin(t)] }, true)
function smoothProf(pts, n = 8) { const out = []; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([0, 1].map(d => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t3))) } } out.push(pts[pts.length - 1]); return out }
function spline(pts, n = 10) { const out = []; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([0, 1, 2].map(d => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t3))) } } out.push(pts[pts.length - 1]); return out }
function tube(path, rad, seg = 10) {
  const N = path.length, R = typeof rad === 'function' ? rad : () => rad
  const fr = []; let ref = [0, 1, 0]
  for (let i = 0; i < N; i++) { const t = norm(sub(path[Math.min(N - 1, i + 1)], path[Math.max(0, i - 1)])); let s = cross(ref, t); if (Math.hypot(...s) < 1e-3) s = cross([1, 0, 0], t); s = norm(s); const b = cross(t, s); ref = b; fr.push([s, b]) }
  return grid(seg, N - 1, (a, v) => { const i = Math.round(v * (N - 1)), ang = a * TAU, r = R(i / (N - 1)); return add(path[i], add(mul(fr[i][0], Math.cos(ang) * r), mul(fr[i][1], Math.sin(ang) * r))) }, true)
}
/** Rounded box, as six bent grids. */
const rbox = (w, h, d, r = 0.08, n = 8) => memo(`r${w},${h},${d},${r}`, () => {
  const g = { p: [], n: [], i: [] }, H = [w / 2, h / 2, d / 2]
  for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
    const base = g.p.length, u = (ax + 1) % 3, v = (ax + 2) % 3
    const st = k => { const t = k / n; return t < 0.3 ? -1 + (t / 0.3) * 0.3 * (r > 0 ? 1 : 1) : t > 0.7 ? 1 - ((1 - t) / 0.3) * 0.3 : -0.7 + ((t - 0.3) / 0.4) * 1.4 }
    for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) { const q = [0, 0, 0]; q[ax] = sg * H[ax]; q[u] = st(a) * H[u]; q[v] = st(b) * H[v]; const c = q.map((x, k) => Math.max(-H[k] + r, Math.min(H[k] - r, x))); const m = norm(sub(q, c)); g.p.push(add(c, mul(m, r))); g.n.push(m) }
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const i = base + a * (n + 1) + b, j = i + n + 1; sg > 0 ? g.i.push(i, j, i + 1, i + 1, j, j + 1) : g.i.push(i, i + 1, j, i + 1, j + 1, j) }
  }
  return g
})
/** Round bread: flat, uneven, with a soft edge. */
const bread = (sd, th = 0.05, bump = 0.02, puff = 0) => memo(`br${sd},${th},${bump},${puff}`, () => {
  const prof = []; for (let k = 0; k <= 26; k++) { const t = k / 26; prof.push([Math.pow(t, 0.8), th * Math.pow(1 - Math.pow(t, 8), 0.5) + puff * (1 - t * t)]) } for (let k = 10; k >= 0; k--) prof.push([k / 10, -0.002])
  const g = lathe(prof, 80); g.p = g.p.map(([x, y, z]) => { const a = Math.atan2(z, x), e = 1 + 0.035 * vnoise(Math.cos(a) * 1.7 + sd, Math.sin(a) * 1.7, sd); return [x * e, y > 0 ? y + bump * fbm(x * 3 + sd, z * 3, sd) * Math.min(1, y / th) : y, z * e] })
  return renormal(g, 80)
})
function renormal(g, seg) { const n = g.p.map(() => [0, 0, 0]); for (let k = 0; k < g.i.length; k += 3) { const [a, b, c] = [g.i[k], g.i[k + 1], g.i[k + 2]]; const m = cross(sub(g.p[b], g.p[a]), sub(g.p[c], g.p[a])); for (const q of [a, b, c]) n[q] = add(n[q], m) } if (seg) for (let v = 0; v * (seg + 1) < n.length; v++) { const a = v * (seg + 1), s = add(n[a], n[a + seg]); n[a] = s; n[a + seg] = s } g.n = n.map(norm); return g }
/** A flat round surface at y = f(x, z): gravies, soups, chutneys. */
const pool = (r, f, seg = 90, rings = 40) => grid(seg, rings, (a, b) => { const t = -a * TAU, q = b * r, x = q * Math.cos(t), z = q * Math.sin(t); return [x, f(x, z), z] }, true)
const bend = (g, f) => renormal({ p: g.p.map(f), i: g.i, n: g.n }, 0)
const leafGeo = () => memo('leaf', () => grid(18, 6, (a, b) => { const t = -a * TAU, lobes = 0.62 + 0.38 * Math.abs(Math.cos(t * 2.5)), r = b * lobes; return [r * Math.cos(t), 0.12 * Math.sin(r * 3) + 0.05 * Math.cos(t * 5) * b, r * Math.sin(t)] }, true))
const longLeaf = () => memo('lleaf', () => grid(10, 14, (a, b) => { const w = Math.sin(Math.pow(b, 0.8) * PI) * 0.34, x = (a - 0.5) * 2 * w; return [x, 0.25 * Math.sin(b * 2.4) - Math.abs(x) * 0.5 * -1 * 0.6, b * 2 - 1] }))

/* ------------------------------------------------------------------ scene and renderer */
class Scene {
  constructor(o = {}) { this.b = []; this.o = { elev: 44, az: 0, dist: 7.4, fov: 23, at: [0, 0.12, 0], R: 2.1, key: [-0.55, 1.25, 0.35], keyC: [1, 0.95, 0.87], ...o } }
  /** inst: {p, s, r | up+spin | m, c} */
  add(geo, inst, mat = {}) { this.b.push({ geo, inst: Array.isArray(inst) ? inst : [inst], mat }); return this }
}
const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 a; layout(location=3) in vec4 b; layout(location=4) in vec4 c; layout(location=5) in vec4 col;
uniform mat4 VP; out vec3 W; out vec3 N; out vec3 O; out vec4 C;
void main(){ vec3 X=a.xyz,Y=b.xyz,Z=c.xyz,T=vec3(a.w,b.w,c.w); W=X*p.x+Y*p.y+Z*p.z+T; N=normalize(mat3(cross(Y,Z),cross(Z,X),cross(X,Y))*n); O=p+col.a*13.7; C=col; gl_Position=VP*vec4(W,1.); }`
const FSD = `#version 300 es
precision mediump float; void main(){}`
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 W; in vec3 N; in vec3 O; in vec4 C; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform sampler2DShadow SM; uniform mat4 LVP; uniform vec3 L, LC, Eye; uniform float ground, wt;
uniform float rough, f0, metal, sss, bump, bumpS, mott, mottS, mottT, clear, fillK; uniform vec3 col2; uniform int tex; uniform vec3 col3;
float h(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p){ return vn(p)*.55+vn(p*2.07)*.28+vn(p*4.3)*.17; }
vec3 env(vec3 d){ float y=d.y*.5+.5; vec3 s=mix(vec3(1.35,1.28,1.2),vec3(2.1,2.15,2.2),smoothstep(.2,.95,y)); float a=atan(d.x,d.z); s*=.62+.62*smoothstep(-.2,.75,sin(a*2.+.9))+.35*smoothstep(.75,1.,sin(a*3.-1.1)); s+=vec3(4.6,4.3,3.9)*smoothstep(.82,.94,dot(d,normalize(vec3(-.6,.75,.3)))); s+=vec3(2.4)*smoothstep(.88,.96,dot(d,normalize(vec3(.8,.35,.45)))); return s; }
void main(){
  vec3 n=normalize(N), v=normalize(Eye-W); if(dot(n,v)<0.) n=-n;
  vec4 q=LVP*vec4(W+n*.012,1.); vec3 s=q.xyz/q.w*.5+.5; float sh=texture(SM,vec3(s.xy,s.z-.0012));
  if(ground>.5){ float r=length(W.xz); o0=vec4(0); o1=vec4((1.-sh)*wt*smoothstep(2.5,1.1,r),0,0,0); return; }
  vec3 al=C.rgb;
  if(mott>0.){ float m=fb(O*mottS); al=mix(al,col2,smoothstep(mottT-.12,mottT+.12,m)*mott); }
  if(tex==1){ float m=fb(O*9.); float k=smoothstep(.56,.68,m); al=mix(al,col3,k*.85); }            // toasted spots
  if(tex==2){ float g=abs(fract(O.x*5.)-.5); al=mix(al,col3,smoothstep(.30,.40,g)*.75); }           // grill stripes
  if(tex==3){ float r=length(O.xz-col3.xy*0.); al=mix(al,col3,smoothstep(.30,.0,abs(fract(r*3.2+.12*fb(O*4.))-.5)-.28)*.55); } // dosa rings
  if(tex==4){ al=mix(al,col3,step(abs(O.y),.28)); }                                                   // label band
  if(tex==5){ al=mix(al,col3,smoothstep(.02,.0,abs(fract(O.x*8.)-.5)-.22)); }                         // paper stripes
  if(bump>0.){ vec3 e=vec3(.015,0,0); vec3 P=O*bumpS; float b0=fb(P); vec3 g=vec3(fb(P+e.xyy*bumpS)-b0,fb(P+e.yxy*bumpS)-b0,fb(P+e.yyx*bumpS)-b0)/.015; n=normalize(n-bump*(g-dot(g,n)*n)*.12); }
  float nl=dot(n,L), w=sss; float dif=max(0.,(nl+w)/((1.+w)*(1.+w))); float shd=mix(sh,1.,0.);
  vec3 H=normalize(L+v); float nh=max(dot(n,H),0.), nv=max(dot(n,v),.05), a=rough*rough, d=nh*nh*(a*a-1.)+1., D=a*a/(3.14159*d*d), kk=(rough+1.)*(rough+1.)/8., G=1./((max(nl,.0)*(1.-kk)+kk)*(nv*(1.-kk)+kk)*4.);
  vec3 F=mix(vec3(f0),al,metal); F=F+(1.-F)*pow(1.-max(dot(H,v),0.),5.);
  vec3 c=al*(1.-metal)*dif*shd + F*min(D*G,18.)*max(nl,0.)*sh;
  if(sss>0.) c+=al*al*sss*.10*(1.-sh);
  c*=LC;
  float occ=mix(.55,1.,sh);
  vec3 rf=reflect(-v,n); float fr=f0+(1.-f0)*pow(1.-nv,5.);
  c+=wt*( al*fillK*(1.-metal) + (metal>0.? al*env(rf)*metal*occ : vec3(0)) + env(rf)*fr*clear*occ );
  o0=vec4(c,wt); o1=vec4(0);
}`
const FSF = `#version 300 es
precision highp float; uniform sampler2D A,B; uniform float expo; out vec4 o;
vec3 tm(vec3 x){ x*=expo; vec3 hi=.58+.42*(1.-exp(-(x-.58)/.42)); return mix(x,hi,step(.58,x)); }  // true colour up to mid-tones, then a soft shoulder
void main(){ ivec2 t=ivec2(gl_FragCoord.xy); vec4 a=texelFetch(A,t,0); float sh=texelFetch(B,t,0).r; float cv=clamp(a.a,0.,1.); vec3 c=cv>0.?tm(a.rgb/max(a.a,1e-4)):vec3(0); float l=dot(c,vec3(.3,.59,.11)); c=clamp(mix(vec3(l),c,1.06),0.,1.); c=pow(c,vec3(1./2.2));
 float sa=clamp(sh*.62,0.,1.)*(1.-cv); float al=cv+sa; vec3 pc=c*cv+vec3(.10,.05,.03)*sa; o=vec4(al>0.?pc/al:vec3(0),al); }`

function mat4mul(a, b) { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o }
function look(eye, at) { const z = norm(sub(eye, at)), x = norm(cross(Math.abs(z[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0], z)), y = cross(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1] }

let gl, P = {}, fb
function initGL(size) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size
  gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false })
  if (!gl) throw new Error('no webgl2')
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_float_blend')
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x }
  const prog = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n) } return { p, u } }
  P.main = prog(VS, FS); P.depth = prog(VS, FSD)
  P.final = prog(`#version 300 es
  void main(){ vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(q*2.-1.,0,1); }`, FSF)
  const tex = (w, h, f) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t }
  const SMS = 2048
  fb = { size, SMS, A: tex(size, size, gl.RGBA32F), B: tex(size, size, gl.RGBA32F), D: tex(size, size, gl.DEPTH_COMPONENT24), S: tex(SMS, SMS, gl.DEPTH_COMPONENT32F) }
  gl.bindTexture(gl.TEXTURE_2D, fb.S); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  fb.acc = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb.acc)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fb.A, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, fb.B, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, fb.D, 0)
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
  fb.shadow = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb.shadow); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, fb.S, 0); gl.drawBuffers([gl.NONE])
  return cv
}
const DEF = { rough: 0.6, f0: 0.04, metal: 0, sss: 0.12, bump: 0, bumpS: 8, mott: 0, mottS: 4, mottT: 0.55, clear: 0, fillK: 0.1, col2: '#000000', col3: '#000000', tex: 0 }
async function render(sc, cv, lights = 150) {
  const keep = []
  const batches = sc.b.map(({ geo, inst, mat }) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao)
    const buf = (d, loc, n, div) => { const b = gl.createBuffer(); keep.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(loc, div) }
    buf(new Float32Array(geo.p.flat()), 0, 3, 0); buf(new Float32Array(geo.n.flat()), 1, 3, 0)
    const A = [], B = [], C = [], K = []
    for (const q of inst) { const s = q.s === undefined ? [1, 1, 1] : Array.isArray(q.s) ? q.s : [q.s, q.s, q.s], p = q.p ?? [0, 0, 0]; const m = q.m ?? (q.up ? upTo(norm(q.up), q.spin ?? 0) : rotM(q.r ?? [0, 0, 0])); A.push(...mul(m[0], s[0]), p[0]); B.push(...mul(m[1], s[1]), p[1]); C.push(...mul(m[2], s[2]), p[2]); K.push(...hex(q.c ?? mat.c ?? '#ffffff'), q.v ?? rnd()) }
    buf(new Float32Array(A), 2, 4, 1); buf(new Float32Array(B), 3, 4, 1); buf(new Float32Array(C), 4, 4, 1); buf(new Float32Array(K), 5, 4, 1)
    const ib = gl.createBuffer(); keep.push(ib); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(geo.i), gl.STATIC_DRAW)
    return { vao, n: geo.i.length, k: inst.length, mat: { ...DEF, ...mat } }
  })
  const o = sc.o, el = o.elev * PI / 180, az = o.az * PI / 180
  const eye = add(o.at, mul([Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)], o.dist)), V = look(eye, o.at), f = 1 / Math.tan(o.fov * PI / 360), n = 1, F = 30
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb.acc); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
  const gv = gl.createVertexArray(); gl.bindVertexArray(gv)
  const gb = (d, loc, k, div) => { const b = gl.createBuffer(); keep.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, k, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(loc, div) }
  gb([-3, 0, -3, 3, 0, -3, -3, 0, 3, 3, 0, 3], 0, 3, 0); gb([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 1, 3, 0); gb([1, 0, 0, 0], 2, 4, 1); gb([0, 1, 0, 0], 3, 4, 1); gb([0, 0, 1, 0], 4, 4, 1); gb([1, 1, 1, 0], 5, 4, 1)
  const K = norm(o.key); const nKey = Math.floor(lights * 0.42), nDome = lights - nKey
  const hal = (i, b) => { let r = 0, f = 1 / b; while (i) { r += f * (i % b); i = Math.floor(i / b); f /= b } return r }
  gl.enable(gl.DEPTH_TEST)
  for (let i = 0; i < lights; i++) {
    const key = i < nKey, u = hal(i + 1, 2), v2 = hal(i + 1, 3); let L, LC
    if (key) { const m = upTo(K, 0), rad = Math.sqrt(u) * 0.2, a = v2 * TAU; L = norm(add(K, add(mul(m[0], Math.cos(a) * rad), mul(m[2], Math.sin(a) * rad)))); LC = mul(o.keyC, 2.35 / nKey) }
    else { const y = Math.sqrt(0.06 + 0.94 * u), r = Math.sqrt(1 - y * y), a = v2 * TAU; L = [Math.cos(a) * r, y, Math.sin(a) * r]; LC = mul([0.96 + 0.04 * y, 0.98, 1.02], 1.0 / y * 0.8 / nDome) }
    const R = o.R, Lv = look(mul(L, 8), [0, 0, 0]), Op = [1 / R, 0, 0, 0, 0, 1 / R, 0, 0, 0, 0, -2 / 8, 0, 0, 0, -(12 + 4) / 8, 1], LVP = mat4mul(Op, Lv)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb.shadow); gl.viewport(0, 0, fb.SMS, fb.SMS); gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthMask(true); gl.disable(gl.BLEND); gl.depthFunc(gl.LESS)
    gl.useProgram(P.depth.p); gl.uniformMatrix4fv(P.depth.u.VP, false, LVP)
    for (const b of batches) { gl.bindVertexArray(b.vao); gl.drawElementsInstanced(gl.TRIANGLES, b.n, gl.UNSIGNED_INT, 0, b.k) }
    const jx = (hal(i + 1, 5) - 0.5) * 2 / fb.size, jy = (hal(i + 1, 7) - 0.5) * 2 / fb.size
    const Pm = [f, 0, 0, 0, 0, f, 0, 0, jx, jy, (F + n) / (n - F), -1, 0, 0, 2 * F * n / (n - F), 0], VP = mat4mul(Pm, V)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb.acc); gl.viewport(0, 0, fb.size, fb.size)
    // depth first, so each pixel is shaded once per light
    gl.clear(gl.DEPTH_BUFFER_BIT); gl.colorMask(false, false, false, false); gl.useProgram(P.depth.p); gl.uniformMatrix4fv(P.depth.u.VP, false, VP)
    for (const b of batches) { gl.bindVertexArray(b.vao); gl.drawElementsInstanced(gl.TRIANGLES, b.n, gl.UNSIGNED_INT, 0, b.k) }
    gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
    const M = P.main, U = M.u; gl.useProgram(M.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fb.S); gl.uniform1i(U.SM, 0)
    gl.uniformMatrix4fv(U.VP, false, VP); gl.uniformMatrix4fv(U.LVP, false, LVP); gl.uniform3fv(U.L, L); gl.uniform3fv(U.LC, LC); gl.uniform3fv(U.Eye, eye); gl.uniform1f(U.wt, 1 / lights); gl.uniform1f(U.ground, 0)
    for (const b of batches) { const m = b.mat; for (const k of ['rough', 'f0', 'metal', 'sss', 'bump', 'bumpS', 'mott', 'mottS', 'mottT', 'clear', 'fillK']) gl.uniform1f(U[k], m[k]); gl.uniform1i(U.tex, m.tex); gl.uniform3fv(U.col2, hex(m.col2)); gl.uniform3fv(U.col3, hex(m.col3)); gl.bindVertexArray(b.vao); gl.drawElementsInstanced(gl.TRIANGLES, b.n, gl.UNSIGNED_INT, 0, b.k) }
    if (!o.noGround) { gl.uniform1f(U.ground, 1); gl.uniform1f(U.wt, (key ? 0.5 / nKey : 0.5 / nDome)); gl.bindVertexArray(gv); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1) }
    if (i % 12 === 11) { gl.finish(); await new Promise(r => setTimeout(r)) }
  }
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, fb.size, fb.size); gl.useProgram(P.final.p)
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fb.A); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fb.B); gl.uniform1i(P.final.u.A, 0); gl.uniform1i(P.final.u.B, 1); gl.uniform1f(P.final.u.expo, o.expo ?? 0.48)
  gl.bindVertexArray(gv); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3)
  const url = cv.toDataURL('image/png')
  for (const b of keep) gl.deleteBuffer(b); for (const b of batches) gl.deleteVertexArray(b.vao); gl.deleteVertexArray(gv)
  return url
}
