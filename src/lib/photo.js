/* How a photo can look: adjustments, filters, border, rounded corners and shadows. Nothing here changes the picture file itself. */
import { FabricImage, FabricObject, classRegistry, filters } from 'fabric'

/* ---- adjustments: one filter does them all in a single pass, on the graphics card when there is one ---- */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }, mix = (a, b, t) => a + (b - a) * t
const rgbOf = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)
export const toHsl = (r, g, b) => { const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; if (d < 1e-4) return [0, 0, l]; const h = M === r ? (g - b) / d + (g < b ? 6 : 0) : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, d / (1 - Math.abs(2 * l - 1) + 1e-5), l] }
const fromHsl = (h, s, l) => { const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h * 12) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }; return [f(0), f(8), f(4)] }
const ONE = ['heat', 'tint', 'high', 'low', 'white', 'black', 'vibrance', 'invert', 'sharp', 'clarity', 'vignette']
const GLSL = `precision highp float;
uniform sampler2D uTexture; uniform float uStepW, uStepH, uDuo, uFar, ${ONE.map(n => 'u_' + n).join(', ')}; uniform vec3 uDark, uLight; uniform vec4 uRange[3];
varying vec2 vTexCoord;
vec3 toHsl(vec3 c){ float M=max(c.r,max(c.g,c.b)), m=min(c.r,min(c.g,c.b)), l=(M+m)/2., d=M-m; if(d<.0001) return vec3(0.,0.,l); float h=M==c.r?(c.g-c.b)/d+(c.g<c.b?6.:0.):M==c.g?(c.b-c.r)/d+2.:(c.r-c.g)/d+4.; return vec3(h/6.,d/(1.-abs(2.*l-1.)+.00001),l); }
float ch(float n, vec3 k){ float q=mod(n+k.x*12.,12.); return k.z-k.y*min(k.z,1.-k.z)*max(-1.,min(min(q-3.,9.-q),1.)); }
vec3 near(float r){ vec2 s=vec2(uStepW,uStepH)*r; return (texture2D(uTexture,vTexCoord+vec2(s.x,0.)).rgb+texture2D(uTexture,vTexCoord-vec2(s.x,0.)).rgb+texture2D(uTexture,vTexCoord+vec2(0.,s.y)).rgb+texture2D(uTexture,vTexCoord-vec2(0.,s.y)).rgb)/4.; }
void main(){ vec4 t=texture2D(uTexture,vTexCoord); vec3 c=t.rgb;
if(u_sharp!=0.) c+=(t.rgb-near(1.))*u_sharp*(u_sharp>0.?2.:.9);
if(u_clarity!=0.) c+=(t.rgb-(near(uFar)+near(uFar*.5))/2.)*u_clarity*.7;
c.r+=.13*u_heat+.05*u_tint; c.g-=.1*u_tint; c.b+=.05*u_tint-.13*u_heat;
float l=dot(c,vec3(.299,.587,.114)); float k=1.-clamp(l,0.,1.);
c+=.3*u_high*smoothstep(.45,1.,l)+.3*u_low*(1.-smoothstep(0.,.55,l))+.2*u_black*k*k*k; c*=1.+.3*u_white*l*l; c=clamp(c,0.,1.);
if(u_vibrance!=0.){ float s=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)); l=dot(c,vec3(.299,.587,.114)); c=clamp(mix(vec3(l),c,1.+u_vibrance*(1.-s)),0.,1.); }
for(int i=0;i<3;i++){ vec4 q=uRange[i]; if(q.y!=0.||q.z!=0.||q.w!=0.){ vec3 h=toHsl(c); float d=abs(h.x-q.x); d=min(d,1.-d); float w=(1.-smoothstep(.05,.11,d))*smoothstep(.06,.22,h.y); h=vec3(fract(h.x+q.y*w+1.),clamp(h.y*(1.+q.z*w),0.,1.),clamp(h.z+q.w*w*.35,0.,1.)); c=vec3(ch(0.,h),ch(8.,h),ch(4.,h)); } }
if(u_invert>0.) c=1.-c;
if(uDuo>0.) c=mix(c,mix(uDark,uLight,dot(c,vec3(.299,.587,.114))),uDuo);
if(u_vignette!=0.){ float v=smoothstep(.35,1.05,length(vTexCoord-.5)*1.414)*u_vignette; c=v>0.?c*(1.-v):c-v*.8*(1.-c); }
gl_FragColor=vec4(clamp(c,0.,1.),t.a); }`
export class Tone extends filters.BaseFilter {
  static type = 'Tone'
  static defaults = { ...Object.fromEntries(ONE.map(n => [n, 0])), duo: 0, dark: '#000000', light: '#FFFFFF', range: [] }
  static uniformLocations = [...ONE.map(n => 'u_' + n), 'uDuo', 'uFar', 'uDark', 'uLight', 'uRange']
  getFragmentSource() { return GLSL }
  flat() { return [0, 1, 2].flatMap(i => this.range[i] || [0, 0, 0, 0]) }
  sendUniformData(gl, at) {
    ONE.forEach(n => gl.uniform1f(at['u_' + n], +this[n])); gl.uniform1f(at.uDuo, this.duo); gl.uniform1f(at.uFar, 9)
    gl.uniform3fv(at.uDark, rgbOf(this.dark)); gl.uniform3fv(at.uLight, rgbOf(this.light)); gl.uniform4fv(at.uRange, this.flat())
  }
  /* The same sums without a graphics card. Keep the two in step. */
  applyTo2d({ imageData: { data: p, width: W, height: H } }) {
    const src = this.sharp || this.clarity ? p.slice() : null, dark = rgbOf(this.dark), light = rgbOf(this.light), lum = c => .299 * c[0] + .587 * c[1] + .114 * c[2]
    const near = (x, y, r, n) => { let v = 0; for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) v += src[(clamp(y + b, 0, H - 1) * W + clamp(x + a, 0, W - 1)) * 4 + n]; return v / 1020 }
    for (let i = 0, j = 0; i < p.length; i += 4, j++) {
      const x = j % W, y = (j / W) | 0; let c = [p[i] / 255, p[i + 1] / 255, p[i + 2] / 255]
      if (src) c = c.map((v, n) => v + (this.sharp ? (v - near(x, y, 1, n)) * this.sharp * (this.sharp > 0 ? 2 : .9) : 0) + (this.clarity ? (v - (near(x, y, 9, n) + near(x, y, 4, n)) / 2) * this.clarity * .7 : 0))
      c[0] += .13 * this.heat + .05 * this.tint; c[1] -= .1 * this.tint; c[2] += .05 * this.tint - .13 * this.heat
      let l = lum(c); const k = 1 - clamp(l), add = .3 * this.high * step(.45, 1, l) + .3 * this.low * (1 - step(0, .55, l)) + .2 * this.black * k ** 3, by = 1 + .3 * this.white * l * l
      c = c.map(v => clamp((v + add) * by))
      if (this.vibrance) { const s = Math.max(...c) - Math.min(...c); l = lum(c); c = c.map(v => clamp(mix(l, v, 1 + this.vibrance * (1 - s)))) }
      for (const [h0, dh, ds, dl] of this.range) if (dh || ds || dl) { const h = toHsl(...c); let d = Math.abs(h[0] - h0); d = Math.min(d, 1 - d); const w = (1 - step(.05, .11, d)) * step(.06, .22, h[1]); c = fromHsl((h[0] + dh * w + 1) % 1, clamp(h[1] * (1 + ds * w)), clamp(h[2] + dl * w * .35)) }
      if (this.invert) c = c.map(v => 1 - v)
      if (this.duo) { l = lum(c); c = c.map((v, n) => mix(v, mix(dark[n], light[n], l), this.duo)) }
      if (this.vignette) { const v = step(.35, 1.05, Math.hypot(x / W - .5, y / H - .5) * 1.414) * this.vignette; c = c.map(q => (v > 0 ? q * (1 - v) : q - v * .8 * (1 - q))) }
      for (let n = 0; n < 3; n++) p[i + n] = clamp(c[n]) * 255
    }
  }
}
classRegistry.setClass(Tone, 'Tone')

const duo = (dark, light, k = 1, o) => ({ duo: k, dark, light, ...o })
export const FILTERS = {
  Natural: { Clear: { contrast: .07, vibrance: .2 }, Orchard: { high: -.15, low: .15, vibrance: .3 }, Linen: { heat: .12, contrast: -.05, brightness: .03 }, Harbour: { heat: -.1, vibrance: .15, contrast: .06 }, Pebble: { saturation: -.2, contrast: .08 }, Fern: { tint: -.25, vibrance: .2 } },
  Warm: { Apricot: { heat: .35, vibrance: .15 }, Terrace: { heat: .5, contrast: .08, low: .1 }, Honey: { heat: .45, tint: -.15, brightness: .04 }, Clay: { heat: .4, saturation: -.15, contrast: .1 }, Ember: { heat: .6, tint: .2, contrast: .12 }, Sundown: { heat: .55, tint: .35, high: -.1 } },
  Cool: { Fjord: { heat: -.4, contrast: .08 }, Glacier: { heat: -.5, brightness: .06, saturation: -.1 }, Tide: { heat: -.35, tint: -.25, vibrance: .2 }, Drizzle: { heat: -.3, saturation: -.35 }, Midnight: { heat: -.55, brightness: -.1, contrast: .15 }, Iris: { heat: -.3, tint: .35 } },
  Vivid: { Carnival: { saturation: .45, contrast: .1 }, Market: { vibrance: .8, contrast: .14 }, Parade: { saturation: .6, high: .1 }, Reef: { saturation: .4, heat: -.2, contrast: .15 }, Citrus: { saturation: .45, heat: .25 }, Bold: { contrast: .3, saturation: .3 } },
  Soft: { Cotton: { contrast: -.18, brightness: .08 }, Petal: { contrast: -.15, tint: .2, brightness: .06 }, Haze: { contrast: -.25, black: .6 }, Oat: { contrast: -.12, heat: .2, saturation: -.15 }, Cloud: { contrast: -.2, heat: -.15, brightness: .08 }, Pearl: { saturation: -.35, brightness: .08, contrast: -.08 } },
  Vintage: { Postcard: { heat: .3, black: .5, saturation: -.2 }, Cassette: { heat: .2, tint: -.2, black: .4, contrast: .05 }, Album: { sepia: 1, contrast: -.06 }, Matinee: { saturation: -.4, heat: .35, vignette: .45 }, Attic: { saturation: -.3, black: .7, vignette: .3 }, Drive: { heat: -.15, tint: .25, black: .5 } },
  Mono: { Ink: { gray: 1, contrast: .25 }, Ash: { gray: 1, contrast: -.12, brightness: .05 }, Press: { gray: 1, contrast: .12, noise: 45 }, Studio: { gray: 1, contrast: .15, vignette: .5 }, Chalk: { gray: 1, brightness: .14 }, Coal: { gray: 1, brightness: -.12, contrast: .3 } },
  'Colour pop': { Arcade: duo('#1B0BD8', '#FF39C8', .85), Lagoon: duo('#062C6B', '#2BF5C8', .85), Flame: duo('#6B0033', '#FFC21F', .85), Limeade: duo('#0C4A2E', '#E6FF3D', .85), Grape: duo('#2B0A5E', '#C59BFF', .85), Poppy: duo('#3A0014', '#FF5A36', .85) },
  Duotone: { Navy: duo('#0B1F4B', '#F3EBDD'), Moss: duo('#14321F', '#F2F0D0'), Wine: duo('#3B0B1E', '#FFD9CF'), Plum: duo('#271347', '#FFD7F1'), Teal: duo('#003B3F', '#DDF7EE'), Rust: duo('#43180A', '#FFE2B8') }
}
const PRESET = Object.assign({}, ...Object.values(FILTERS))
/* A filter and hand-made adjustments add up, so either can be changed without losing the other. */
const total = a => { const p = PRESET[a.filter]; if (!p) return a; const k = a.power ?? 1, o = { ...a }; for (const [n, v] of Object.entries(p)) o[n] = typeof v === 'number' ? (a[n] || 0) + v * k : v; if (k < .5) for (const n of ['gray', 'sepia']) if (p[n]) { o[n] = 0; o.saturation = (o.saturation || 0) - k } return o }
export function filtersOf(given = {}) {
  const a = total(given), f = [], tone = Object.fromEntries([...ONE, 'duo'].map(k => [k, +a[k] || 0])), range = (a.range || []).map(r => r.slice(1))
  if (Object.values(tone).some(Boolean) || range.some(r => r[1] || r[2] || r[3])) f.push(new Tone({ ...tone, range, ...(a.duo && { dark: a.dark, light: a.light }) }))
  if (a.gray) f.push(new filters.Grayscale())
  if (a.sepia) f.push(new filters.Sepia())
  if (a.brightness) f.push(new filters.Brightness({ brightness: a.brightness }))
  if (a.contrast) f.push(new filters.Contrast({ contrast: a.contrast }))
  if (a.saturation) f.push(new filters.Saturation({ saturation: a.saturation }))
  if (a.hue) f.push(new filters.HueRotation({ rotation: a.hue }))
  if (a.temp) f.push(new filters.BlendColor({ color: a.temp > 0 ? '#ff8a1f' : '#1f7bff', mode: 'tint', alpha: Math.abs(a.temp) }))
  if (a.blur) f.push(new filters.Blur({ blur: a.blur }))
  if (a.noise) f.push(new filters.Noise({ noise: a.noise }))
  if (a.pixel > 1) f.push(new filters.Pixelate({ blocksize: a.pixel }))
  return f
}
export function applyAdjust(img, a = {}) { img.adjust = a; img.filters = filtersOf(a); img.applyFilters(); img.dirty = true }

/* ---- reading a photo ---- */
const plain = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) })
const original = o => o._originalElement || o.getElement()
/* A small copy of what is showing, square for tiles. */
export function sample(o, size, square) {
  const w = o.width, h = o.height, m = square ? Math.min(w, h) : 0, sw = m || w, sh = m || h, k = size / Math.max(sw, sh), c = plain(sw * k, sh * k), x = c.getContext('2d', { willReadFrequently: true })
  x.drawImage(original(o), o.cropX + (w - sw) / 2, o.cropY + (h - sh) / 2, sw, sh, 0, 0, c.width, c.height)
  return { c, x, data: () => x.getImageData(0, 0, c.width, c.height) }
}
export function tile(small, adjust) {
  const c = plain(small.c.width, small.c.height), d = small.data()
  for (const f of filtersOf(adjust)) f.applyTo2d({ imageData: d, sourceWidth: c.width, sourceHeight: c.height })
  c.getContext('2d').putImageData(d, 0, 0)
  return c
}
/* Up to three strong colours that are clearly different from each other. */
export function mainColours(o) {
  const { data: p } = sample(o, 64).data(), bins = Array.from({ length: 24 }, () => [0, 0, 0, 0])
  for (let i = 0; i < p.length; i += 4) { if (p[i + 3] < 128) continue; const c = [p[i] / 255, p[i + 1] / 255, p[i + 2] / 255], [h, s, l] = toHsl(...c), w = s * (1 - Math.abs(2 * l - 1)) ** .7; if (w < .08) continue; const b = bins[Math.floor(h * 24) % 24]; b[0] += w; c.forEach((v, n) => { b[n + 1] += v * w }) }
  const best = bins.map((b, i) => ({ i, w: b[0] + .5 * (bins[(i + 1) % 24][0] + bins[(i + 23) % 24][0]), b })).filter(x => x.b[0] > 0).sort((a, b) => b.w - a.w), out = []
  for (const x of best) if (out.length < 3 && x.w > best[0].w * .03 && out.every(y => { const d = Math.abs(x.i - y.i); return Math.min(d, 24 - d) > 2 })) out.push(x)
  return out.map(({ b }) => { const c = b.slice(1).map(v => v / b[0]); return { hue: toHsl(...c)[0], hex: '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase() } })
}
/* Evens out light and colour from what the picture actually holds. */
export function autoAdjust(o) {
  const { data: p } = sample(o, 128).data(), L = [], sum = [0, 0, 0]; let sat = 0
  for (let i = 0; i < p.length; i += 4) { if (p[i + 3] < 128) continue; const c = [p[i] / 255, p[i + 1] / 255, p[i + 2] / 255]; L.push(.299 * c[0] + .587 * c[1] + .114 * c[2]); c.forEach((v, n) => { sum[n] += v }); sat += Math.max(...c) - Math.min(...c) }
  if (!L.length) return {}
  L.sort((a, b) => a - b)
  const at = q => L[Math.floor(q * (L.length - 1))], n = L.length, lo = at(.02), hi = at(.98), mid = at(.5), r2 = v => Math.round(v * 100) / 100
  return { brightness: r2(clamp((.47 - mid) * .4, -.12, .16)), contrast: r2(clamp((.92 - (hi - lo)) * .5, 0, .25)), low: r2(clamp((.2 - at(.2)) * 1.2, 0, .35)), high: r2(-clamp((at(.9) - .88) * 2, 0, .3)), heat: r2(clamp((sum[2] - sum[0]) / n * .8, -.25, .25)), vibrance: r2(clamp(.35 - sat / n, .05, .3)) }
}

/* ---- border, corners and shadow. Kept in `deco`, in page units, so they stay even however the photo is stretched ---- */
export const SHADES = { glow: 'Glow', drop: 'Drop', outline: 'Outline', curved: 'Curved', lift: 'Page lift', angled: 'Angled', backdrop: 'Backdrop' }
export const SHADE_SET = { glow: ['size', 'alpha'], drop: ['dist', 'angle', 'blur', 'alpha'], outline: ['size', 'alpha'], curved: ['size', 'blur', 'alpha'], lift: ['size', 'blur', 'alpha'], angled: ['size', 'blur', 'alpha'], backdrop: ['size', 'blur', 'alpha'] }
export const SHADE = { color: '#14241F', size: 40, blur: 40, dist: 35, angle: 45, alpha: 55 }
const P = FabricImage.prototype, { _render: render, _renderFill: fill, _toSVG: vector } = P
const seen = o => ({ w: o.width * o.scaleX, h: o.height * o.scaleY, r: (o.deco?.round || 0) / 200 * Math.min(o.width * o.scaleX, o.height * o.scaleY) })
P._renderFill = function (g) {
  if (!this.deco?.round || this.clipPath) return fill.call(this, g)
  const { r } = seen(this), w = this.width, h = this.height
  g.save(); g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, { x: r / this.scaleX, y: r / this.scaleY }); g.clip(); fill.call(this, g); g.restore()
}
const edge = (o, g) => {
  const { width: b, color, style } = o.deco.edge, { w, h, r } = seen(o), t = Math.min(b, w / 2, h / 2)
  if (!(t > 0)) return
  g.save(); g.scale(1 / o.scaleX, 1 / o.scaleY); g.beginPath(); g.roundRect(-w / 2 + t / 2, -h / 2 + t / 2, w - t, h - t, Math.max(0, r - t / 2))
  g.strokeStyle = color; g.lineWidth = t; g.lineCap = style === 'dots' ? 'round' : 'butt'; g.setLineDash({ dash: [t * 3, t * 1.5], short: [t * 1.4, t], dots: [.01, t * 1.9] }[style] || []); g.stroke(); g.restore()
}
/* The photo's own outline as a small picture, so a cut-out casts the shadow of its shape. */
function shape(o) {
  const { w, h } = seen(o), k = Math.min(1, 900 / Math.max(w, h)), key = [o.cacheKey, o.getSrc?.()?.slice(-60), o.width, o.height, o.cropX, o.cropY, w, h, o.deco.round].join()
  if (o.outlineOf?.key === key) return o.outlineOf.c
  const c = plain(w * k, h * k), g = c.getContext('2d')
  g.translate(c.width / 2, c.height / 2); g.scale(c.width / o.width, c.height / o.height); o._renderFill(g)
  o.outlineOf = { key, c }
  return c
}
function rim(o, size, color) {
  const c = shape(o), { w } = seen(o), k = c.width / w, r = size * k, m = Math.ceil(r) + 2, key = [size, color].join()
  if (c.rim?.key === key) return c.rim
  const d = plain(c.width + m * 2, c.height + m * 2), g = d.getContext('2d')
  for (let i = 0; i < 32; i++) g.drawImage(c, m + Math.cos(i * Math.PI / 16) * r, m + Math.sin(i * Math.PI / 16) * r)
  g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, d.width, d.height)
  return (c.rim = { key, d, m: m / k })
}
function shadow(o, g) {
  const s = { ...SHADE, ...o.deco.shade }, { w, h } = seen(o), S = Math.min(w, h), T = g.getTransform(), far = 30000, k = Math.hypot(T.a, T.b) / Math.abs(o.scaleX), size = s.size / 100, fx = o.flipX ? -1 : 1, fy = o.flipY ? -1 : 1, blur = s.blur / 100 * S * .16
  const [r, gr, b] = rgbOf(s.color).map(v => Math.round(v * 255))
  /* The thing that casts the shadow is drawn far off the page, so only its shadow lands here. */
  const cast = (soft, dx, dy, draw) => { g.save(); g.shadowColor = `rgba(${r},${gr},${b},${s.alpha / 100})`; g.shadowBlur = soft * 2 * k; g.shadowOffsetX = far + dx * k; g.shadowOffsetY = dy * k; g.setTransform(new DOMMatrix([1, 0, 0, 1, -far, 0]).multiply(T)); g.scale(fx / o.scaleX, fy / o.scaleY); g.fillStyle = '#000'; draw(); g.restore() }
  const whole = () => { g.scale(fx, fy); g.drawImage(shape(o), -w / 2, -h / 2, w, h) } // shadows fall the same way however the photo is flipped
  if (s.kind === 'glow') { cast(S * .02 + size * S * .12, 0, 0, whole); cast(S * .01 + size * S * .05, 0, 0, whole) }
  if (s.kind === 'drop') { const a = s.angle * Math.PI / 180, d = s.dist / 100 * S * .2; cast(blur, Math.cos(a) * d, Math.sin(a) * d, whole) }
  if (s.kind === 'outline') { const { d, m } = rim(o, Math.max(1, size * S * .06), s.color); g.save(); g.globalAlpha *= s.alpha / 100; g.scale(1 / o.scaleX, 1 / o.scaleY); g.drawImage(d, -w / 2 - m, -h / 2 - m, w + m * 2, h + m * 2); g.restore() }
  if (s.kind === 'curved') cast(blur * .6 + S * .01, 0, 0, () => { g.beginPath(); g.ellipse(0, h / 2 - S * .01, w * .46, S * (.02 + size * .1), 0, 0, 7); g.fill() })
  if (s.kind === 'lift') cast(blur * .5 + S * .008, 0, 0, () => { for (const d of [-1, 1]) { g.save(); g.translate(d * w * .47, h / 2 - S * .03); g.rotate(-d * (.02 + size * .1)); g.fillRect(d > 0 ? -w * .42 : 0, -S * .12, w * .42, S * .12 + S * .02); g.restore() } })
  if (s.kind === 'angled') cast(blur * .5, 0, 0, () => { g.translate(-w / 2, h / 2); g.rotate(.03 + size * .14); g.translate(w / 2, -h / 2); whole() })
  if (s.kind === 'backdrop') cast(blur * .5, 0, 0, () => { g.translate(0, h / 2); g.transform(1, 0, -.35 - size, .42, 0, 0); g.translate(0, -h / 2); whole() })
}
P._render = function (g) {
  const d = this.clipPath ? null : this.deco
  if (d?.shade) shadow(this, g)
  render.call(this, g)
  if (d?.edge?.width) edge(this, g)
}
P.willDrawShadow = function () { return !!this.deco?.shade || FabricObject.prototype.willDrawShadow.call(this) } // a group must then not crop it
/* How far a shadow can reach past the photo. */
export const reach = o => (o.deco?.shade && !o.clipPath ? Math.max(o.getScaledWidth(), o.getScaledHeight()) * .75 : 0)
/* An SVG has no matching shadows or corners for pictures, so a decorated photo goes in as one finished picture. */
P._toSVG = function (...a) {
  if (!this.deco || this.clipPath) return vector.apply(this, a)
  const { w, h } = seen(this), m = reach(this), k = Math.min(2, 2400 / Math.max(w + m * 2, h + m * 2)), c = plain((w + m * 2) * k, (h + m * 2) * k), g = c.getContext('2d'), X = m / this.scaleX, Y = m / this.scaleY
  g.translate(c.width / 2, c.height / 2); g.scale(k * this.scaleX, k * this.scaleY); this._render(g)
  return ['\t<image ', 'COMMON_PARTS', `xlink:href="${c.toDataURL('image/png')}" x="${-this.width / 2 - X}" y="${-this.height / 2 - Y}" width="${this.width + X * 2}" height="${this.height + Y * 2}" preserveAspectRatio="none"></image>\n`]
}
