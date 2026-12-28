/* How things move. Every item is turned into a picture once, then each effect draws that picture, whole or in pieces, for a moment in time. */
import { FabricText } from 'fabric'
import { reach } from './photo.js'

const cl = v => Math.min(1, Math.max(0, v)), out = t => 1 - (1 - t) ** 3, hard = t => 1 - (1 - t) ** 5, both = t => (t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2), back = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2
const bounce = t => { const n = 7.5625, d = 2.75; return t < 1 / d ? n * t * t : t < 2 / d ? n * (t -= 1.5 / d) * t + .75 : t < 2.5 / d ? n * (t -= 2.25 / d) * t + .9375 : n * (t -= 2.625 / d) * t + .984375 }
const rnd = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) }
const plain = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.ceil(w)), height: Math.max(1, Math.ceil(h)) })
/* Piece i of n, each starting a little after the one before. */
const turn = (p, i, n, gap = .35) => { const one = 1 / (1 + (n - 1) * gap); return cl((p - i * gap * one) / one) }

/* What an effect draws with. Sizes are in page units, measured from the middle of the item. */
class Pen {
  constructor(g, it, t, T) { Object.assign(this, { g, it, t, T, w: it.w, h: it.h, W: it.D.width, H: it.D.height, i: it.i || 0 }) }
  put(c, { x = 0, y = 0, s = 1, sx = 1, sy = 1, r = 0, a = 1, blur = 0 } = {}, box) {
    if (a <= 0) return
    const g = this.g, { iw, ih } = this.it, [X, Y, W, H] = box || [-iw / 2, -ih / 2, iw, ih], k = c.width / iw, cx = X + W / 2, cy = Y + H / 2
    g.save(); g.globalAlpha *= cl(a); g.translate(cx + x, cy + y); if (r) g.rotate(r); g.scale(s * sx, s * sy)
    if (blur > .3 && 'filter' in g) g.filter = `blur(${blur * Math.abs(g.getTransform().a || 1)}px)`
    g.drawImage(c, (X + iw / 2) * k, (Y + ih / 2) * k, W * k, H * k, -W / 2, -H / 2, W, H); g.restore()
  }
  all(o) { this.put(this.it.img, o) }
  part(b, o) { this.put(this.it.img, o, b) }
  within(fn, b = [-this.w / 2, -this.h / 2, this.w, this.h]) { const g = this.g; g.save(); g.beginPath(); g.rect(...b); g.clip(); fn(); g.restore() }
  /* Shows only what `fn` paints. */
  mask(fn, src = this.it.img, o) {
    const it = this.it, m = it.tmp ||= plain(it.img.width, it.img.height), g = m.getContext('2d'), k = m.width / it.iw
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, m.width, m.height)
    g.setTransform(k, 0, 0, k, m.width / 2, m.height / 2); g.fillStyle = g.strokeStyle = '#000'; g.save(); fn(g); g.restore()
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-in'; g.drawImage(src, 0, 0, m.width, m.height); this.put(m, o)
  }
  /* Letters, words or lines. Anything that is not text counts as one piece. */
  pieces(kind) { return this.it.bits?.[kind]?.length ? this.it.bits[kind] : [[-this.it.iw / 2, -this.it.ih / 2, this.it.iw, this.it.ih]] }
  each(kind, p, gap, fn) { const l = this.pieces(kind); l.forEach((b, i) => fn(b, turn(p, i, l.length, gap), i, l.length)) }
  strips(n, fn) { const { iw, ih } = this.it, h = ih / n; for (let i = 0; i < n; i++) { const y = -ih / 2 + i * h; this.part([-iw / 2, y, iw, h], fn(y + h / 2, i)) } }
}
const tinted = (it, color) => { const k = 'in' + color; if (it[k]) return it[k]; const c = plain(it.img.width, it.img.height), g = c.getContext('2d'); g.drawImage(it.img, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(it.img, 0, 0); return (it[k] = c) }
/* Pencil lines found from where the brightness changes. */
const pencil = it => {
  if (it.lines) return it.lines
  const k = Math.min(1, 520 / Math.max(it.img.width, it.img.height)), c = plain(it.img.width * k, it.img.height * k), g = c.getContext('2d', { willReadFrequently: true }), W = c.width, H = c.height
  g.drawImage(it.img, 0, 0, W, H); const d = g.getImageData(0, 0, W, H), p = d.data, L = new Float32Array(W * H)
  for (let i = 0; i < L.length; i++) L[i] = p[i * 4] * .3 + p[i * 4 + 1] * .59 + p[i * 4 + 2] * .11
  for (let i = 0; i < L.length; i++) { const x = i % W, e = x < W - 1 && i < L.length - W ? Math.min(255, (Math.abs(L[i] - L[i + 1]) + Math.abs(L[i] - L[i + W])) * 5) : 0, v = 255 - e * .85; p[i * 4] = p[i * 4 + 1] = v; p[i * 4 + 2] = v * .98 }
  g.putImageData(d, 0, 0); return (it.lines = c)
}

/* name, seconds, drawing. p runs from 0 (not here yet) to 1 (in place). */
const E = {
  rise: ['Rise', .8, (d, p) => d.all({ y: (1 - out(p)) * d.H * .09, a: p * 1.6 })],
  pan: ['Pan', .8, (d, p) => d.all({ x: -(1 - out(p)) * d.W * .16, a: p * 1.6 })],
  fade: ['Fade', .8, (d, p) => d.all({ a: p })],
  pop: ['Pop', .6, (d, p) => d.all({ s: Math.max(.01, back(p)), a: p * 3 })],
  wipe: ['Wipe', .9, (d, p) => { if (p >= 1) return d.all(); const m = Math.min((d.it.iw - d.w) / 2, d.w * .06); d.within(() => d.all(), [-d.w / 2 - m, -d.it.ih / 2, (d.w + m * 2) * both(p), d.it.ih]) }],
  blur: ['Blur', .9, (d, p) => d.all({ a: p * 1.4, blur: (1 - out(p)) * Math.min(d.w, d.h) * .12 })],
  succession: ['Succession', .7, (d, p) => d.all({ s: .72 + .28 * out(p), a: p * 1.8 })],
  breathe: ['Breathe', 1, (d, p) => d.all({ a: p, s: 1 + .07 * cl(d.t / d.T) })],
  baseline: ['Baseline', .9, (d, p) => d.each('lines', p, .3, (b, q) => d.within(() => d.part(b, { y: (1 - hard(q)) * b[3] }), b))],
  drift: ['Drift', 1.6, (d, p) => d.all({ x: (1 - out(p)) * d.W * .07, y: (1 - out(p)) * d.H * .02, a: p * 1.3 })],
  tectonic: ['Tectonic', 1.1, (d, p) => d.all({ x: (d.i % 2 ? 1 : -1) * (1 - hard(p)) * d.W, r: (1 - hard(p)) * (d.i % 2 ? .06 : -.06) })],
  tumble: ['Tumble', 1.1, (d, p) => d.all({ y: -(1 - bounce(p)) * d.H * .3, r: (1 - out(p)) * (d.i % 2 ? .6 : -.6), a: p * 4 })],
  neon: ['Neon', 1.1, (d, p) => { const on = p > .85 || [.08, .16, .22, .4, .46, .62].filter(x => p > x).length % 2; d.all({ a: p <= 0 ? 0 : on ? 1 : .12 }); if (on && p < 1) d.all({ a: .5 * (1 - p), blur: d.h * .05, s: 1.02 }) }],
  scrapbook: ['Scrapbook', .9, (d, p) => { const n = Math.floor(p * 7); if (p > 0) d.all(p >= 1 ? {} : { r: (rnd(n + d.i) - .5) * .28 * (1 - n / 8), s: 1 + (rnd(n + 9) - .5) * .16, x: (rnd(n + 4) - .5) * d.w * .06 }) }],
  stomp: ['Stomp', .7, (d, p) => { const q = cl(p / .55), k = (1 - cl((p - .55) / .45)) * (p > .55); d.all({ s: 2.6 - 1.6 * q ** 3, a: q * 1.5, x: Math.sin(p * 90) * k * d.W * .008, y: Math.cos(p * 80) * k * d.H * .005 }) }],
  block: ['Block', 1.1, (d, p) => d.each('lines', p, .3, (b, q, i) => { const a = both(cl(q * 2)), z = both(cl(q * 2 - 1)); if (q > .5) d.part(b); if (q > 0 && q < 1) { const g = d.g, y = i ? b[1] : Math.max(b[1], -d.h / 2), h = Math.min(b[1] + b[3], d.h / 2) - y; g.fillStyle = d.it.ink; g.fillRect(-d.w / 2 + d.w * z, y, d.w * (a - z), h) } })],
  // photos
  photoFlow: ['Photo flow', .8, (d, p) => { const u = cl(d.t / d.T); d.within(() => d.all({ s: 1.16, x: (.5 - u) * d.w * .13, a: p * 1.5 })) }],
  photoRise: ['Photo rise', 1.4, (d, p) => { const e = out(p); d.within(() => d.all({ s: 1.18 - .18 * e, y: (1 - e) * d.h * .09, a: p * 2 })) }],
  photoZoom: ['Photo zoom', .8, (d, p) => d.within(() => d.all({ s: 1 + .2 * cl(d.t / d.T), a: p * 1.5 }))],
  shakeZoom: ['Shake zoom', 1, (d, p) => { const k = (1 - p) ** 1.5; d.all({ s: 1 + .7 * k, r: Math.sin(p * 38) * .11 * k, x: Math.sin(p * 51) * d.W * .03 * k, y: Math.cos(p * 43) * d.H * .015 * k, a: p * 4 }) }],
  whipSlide: ['Whip slide', .7, (d, p) => { const e = hard(p), v = (1 - e) * d.W * 1.1; for (let i = 5; i; i--) d.all({ x: v + v * i * .11, a: .16 * (1 - p) }); d.all({ x: v - Math.sin(e * Math.PI) * d.W * .03, a: p * 5 }) }],
  oldTV: ['Old TV', 1.2, (d, p) => {
    const o = out(cl(p / .3)), k = (1 - cl((p - .3) / .7)) * (p > 0), g = d.g; if (p <= 0) return
    if (k <= 0) return d.all()
    if (o < 1) return d.all({ sy: Math.max(.012, o), sx: .3 + .7 * o, a: 1 })
    d.within(() => { const roll = (p * 2.6 % 1) * d.h * k * .5; for (const y of [roll, roll - d.h]) d.strips(26, v => ({ y, x: Math.sin(v * .05 + d.t * 40) * d.w * .02 * k + (rnd(Math.floor(d.t * 24) + v) > .86 ? d.w * .07 * k : 0) })); g.fillStyle = `rgba(0,0,0,${.3 * k})`; const s = d.h / 70; for (let y = -d.h / 2; y < d.h / 2; y += s * 2) g.fillRect(-d.w / 2, y, d.w, s); const f = Math.floor(d.t * 24); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${.5 * k * rnd(i + f)})`; g.fillRect((rnd(i * 3 + f) - .5) * d.w, (rnd(i * 7 + f) - .5) * d.h, d.w * .03, s * .8) } })
  }],
  chromaWave: ['Chroma wave', 1.2, (d, p) => { const k = (1 - out(p)); if (k < .004) return d.all(); const it = d.it, m = it.mix ||= plain(it.img.width, it.img.height), g = m.getContext('2d'), n = 48, h = m.height / n; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, m.width, m.height); g.globalCompositeOperation = 'lighter'; [['#FF0000', -1], ['#00FF00', .15], ['#0000FF', 1]].forEach(([c, s]) => { const im = tinted(it, c); for (let i = 0; i < n; i++) g.drawImage(im, 0, i * h, m.width, h, (s * .06 + Math.sin(i * .28 + d.t * 9) * .05) * m.width * k, i * h, m.width, h) }); d.put(m, { a: p * 3 }) }],
  ripple: ['Ripple', 1.4, (d, p) => { const k = 1 - out(p); k < .004 ? d.all() : d.strips(70, y => ({ x: Math.sin(y / d.h * 26 - d.t * 13) * d.w * .055 * k, a: p * 2.5 })) }],
  slowWave: ['Slow wave', 1.6, (d, p) => { for (let i = 4; i >= 0; i--) { const q = cl(p * 1.35 - i * .085), k = 1 - out(q); if (i && p >= 1) continue; d.all({ x: k * d.w * .32, y: Math.sin(q * Math.PI * 2) * d.h * .06 * k, a: (i ? .28 : 1) * q * 2, s: 1 - .12 * k }) } }],
  brush: ['Brush', 1.3, (d, p) => d.mask(g => { const n = 6, { iw, ih } = d.it, h = ih / n; g.lineCap = 'round'; for (let i = 0; i < n; i++) { const q = both(turn(p, i, n, .5)), y = -ih / 2 + h * (i + .5), a = i % 2 ? 1 : -1; if (q > 0) for (let j = -3; j <= 3; j++) { const e = cl(q * (1.02 + .2 * rnd(i * 9 + j))), L = iw / 2 + h; g.lineWidth = h * .36; g.beginPath(); g.moveTo(a * L, y + j * h * .19 + h * .12); g.lineTo(a * L - a * 2 * L * e, y + j * h * .19 - h * .12); g.stroke() } } })],
  ink: ['Ink', 1.4, (d, p) => d.mask(g => { const { iw, ih } = d.it, R = Math.hypot(iw, ih) * .62; for (let i = 0; i < 9; i++) { const q = turn(p, i, 9, .16), r = R * q ** 1.7; if (r <= 0) continue; const x = i ? (rnd(i) - .5) * iw * .8 : 0, y = i ? (rnd(i + 20) - .5) * ih * .8 : 0; g.beginPath(); for (let a = 0; a <= 40; a++) { const w = a / 40 * Math.PI * 2, z = r * (1 + .09 * Math.sin(w * 5 + i) + .05 * Math.sin(w * 11 + i * 2)); g.lineTo(x + Math.cos(w) * z, y + Math.sin(w) * z) } g.fill() } })],
  digital: ['Digital', 1.1, (d, p) => { if (p >= 1) return d.all(); d.mask(g => { const { iw, ih } = d.it, s = Math.max(iw, ih) / 18; for (let y = 0; y * s < ih; y++) for (let x = 0; x * s < iw; x++) if (rnd(x * 13 + y * 71) * .75 + y * s / ih * .25 < p) g.fillRect(-iw / 2 + x * s - .5, -ih / 2 + y * s - .5, s + 1, s + 1) }) }],
  spray: ['Spray paint', 1.5, (d, p) => { if (p >= 1) return d.all(); d.mask(g => { const { iw, ih } = d.it, S = Math.max(iw, ih), n = Math.floor(p * 900); for (let i = 0; i < n; i++) { const u = i / 900, x = Math.sin(u * 21) * iw * .42 + (rnd(i) - .5) * S * .3, y = (u - .5) * ih * 1.05 + (rnd(i + 5000) - .5) * S * .3; g.globalAlpha = .5 + .5 * rnd(i + 99); g.beginPath(); g.arc(x, y, S * (.008 + .05 * rnd(i + 77) ** 3 + .035 * p), 0, 7); g.fill() } g.globalAlpha = cl(p * 5 - 4); g.fillRect(-iw / 2, -ih / 2, iw, ih) }) }],
  sketch: ['Sketch', 1.8, (d, p) => { const hatch = q => g => { const { iw, ih } = d.it, n = 22, L = iw + ih, s = L / n; g.lineWidth = s * 1.25; for (let i = 0; i < n; i++) { const z = turn(q, i, n, .5), x = -L / 2 + i * s; if (z > 0) { g.beginPath(); g.moveTo(x + ih / 2, -ih / 2); g.lineTo(x + ih / 2 - ih * z, -ih / 2 + ih * z); g.stroke() } } }; if (p >= 1) return d.all(); if (p < .92) d.mask(hatch(cl(p / .55)), pencil(d.it)); if (p > .5) d.mask(hatch(cl((p - .5) / .5))) }],
  gradient: ['Gradient', 1.2, (d, p) => { if (p >= 1) return d.all(); d.mask(g => { const { iw, ih } = d.it, x = -iw / 2 + iw * (p * 1.6 - .6), f = g.createLinearGradient(x, 0, x + iw * .6, 0); f.addColorStop(0, '#000'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(-iw / 2, -ih / 2, iw, ih) }) }],
  // words
  type: ['Typewriter', d => Math.max(.8, d.pieces('letters').length * .045), (d, p) => { const l = d.pieces('letters'), n = Math.ceil(p * l.length - 1e-6); l.slice(0, n).forEach(b => d.part(b)) }],
  ascend: ['Ascend', 1.1, (d, p) => d.each('words', p, .3, (b, q) => d.within(() => d.part(b, { y: (1 - hard(q)) * b[3] * 1.05 }), b))],
  shift: ['Shift', 1.1, (d, p) => d.each('words', p, .3, (b, q) => d.part(b, { y: (1 - out(q)) * b[3] * .7, a: q * 1.4 }))],
  merge: ['Merge', 1, (d, p) => d.each(d.pieces('lines').length > 1 ? 'lines' : 'words', p, .08, (b, q, i) => d.part(b, { x: (i % 2 ? 1 : -1) * (1 - hard(q)) * d.W * .5, a: q * 2 }))],
  burst: ['Burst', .9, (d, p) => d.each('letters', p, .06, (b, q) => { const k = 1 - back(q); d.part(b, { x: -(b[0] + b[2] / 2) * k, y: -(b[1] + b[3] / 2) * k, s: Math.max(.01, back(q)), a: q * 3 }) })],
  bounce: ['Bounce', 1.4, (d, p) => d.each('letters', p, .12, (b, q) => d.part(b, { y: -(1 - bounce(q)) * b[3] * 1.6, a: q * 6 }))],
  roll: ['Roll', 1.2, (d, p) => d.each('letters', p, .14, (b, q, i) => d.within(() => d.part(b, { y: (i % 2 ? -1 : 1) * (1 - hard(q)) * b[3] * 1.1 }), b))],
  skate: ['Skate', 1.1, (d, p) => d.each('letters', p, .08, (b, q) => { const v = (1 - hard(q)) * d.W * .5; for (let i = 2; i; i--) d.part(b, { x: v * (1 + i * .12), a: .2 * (1 - q) * (q > 0) }); d.part(b, { x: v, a: q * 3 }) })],
  clarify: ['Clarify', 1.3, (d, p) => d.each('words', p, .3, (b, q) => d.part(b, { a: q * 1.2, blur: (1 - out(q)) * b[3] * .28 }))],
  // from earlier versions
  drop: ['Drop', .8, (d, p) => d.all({ y: -(1 - out(p)) * d.H * .09, a: p * 1.6 })], slideR: ['Slide right', .8, (d, p) => d.all({ x: -(1 - out(p)) * d.W * .14, a: p * 1.6 })], slideL: ['Slide left', .8, (d, p) => d.all({ x: (1 - out(p)) * d.W * .14, a: p * 1.6 })],
  zoom: ['Zoom', .8, (d, p) => d.all({ s: 1.35 - .35 * out(p), a: p * 1.6 })], spin: ['Spin in', .8, (d, p) => d.all({ s: .6 + .4 * out(p), r: (out(p) - 1) * 2.1, a: p * 1.6 })]
}
export const nameOf = k => E[k]?.[0]
const GENERAL = ['rise', 'pan', 'fade', 'pop', 'wipe', 'blur', 'succession', 'breathe', 'baseline', 'drift', 'tectonic', 'tumble', 'neon', 'scrapbook', 'stomp'], MORE = ['drop', 'slideR', 'slideL', 'zoom', 'spin']
export const SETS = {
  photo: { Featured: ['shakeZoom', 'whipSlide', 'oldTV', 'chromaWave', 'ripple', 'slowWave'], Reveal: ['brush', 'ink', 'digital', 'spray', 'sketch', 'gradient'], General: GENERAL, 'Made for photos': ['photoFlow', 'photoRise', 'photoZoom'], 'More moves': MORE },
  text: { 'Made for words': ['type', 'ascend', 'shift', 'merge', 'burst', 'bounce', 'roll', 'skate', 'clarify', 'block'], General: GENERAL, 'More moves': MORE },
  other: { General: [...GENERAL, 'block'], 'More moves': MORE }
}
export const EXTRAS = { rotate: 'Rotate', flicker: 'Flicker', pulse: 'Pulse', wiggle: 'Wiggle', float: 'Float' }
/* Styles for a whole page: what photos, words and everything else do, and what is added on top. */
export const STYLES = { simple: ['Simple', 'fade', 'rise', 'rise'], sleek: ['Sleek', 'wipe', 'ascend', 'wipe'], fun: ['Fun', 'pop', 'bounce', 'pop'], party: ['Party', 'shakeZoom', 'burst', 'tumble', 'wiggle'], corporate: ['Corporate', 'photoRise', 'baseline', 'baseline'], chill: ['Chill', 'photoZoom', 'clarify', 'drift'], auto: ['Automatic', 'photoZoom', 'ascend', 'rise'] }
export const PAGE_SETS = { Featured: Object.keys(STYLES).filter(k => k !== 'auto'), General: ['rise', 'pan', 'fade', 'pop', 'wipe', 'breathe', 'baseline', 'drift', 'tectonic', 'tumble', 'neon', 'scrapbook', 'stomp', 'block'], 'Made for photos': ['photoFlow', 'photoRise', 'photoZoom'] }
export const LOOPS = new Set(['pulse', 'float'])
/* kind is photo, text or other. A photo that fills the page stays put, because moving it would show a bare page. */
export function pagePlan(style, items) {
  return items.map(({ kind, full }, i) => {
    let anim = style, extra
    if (STYLES[style]) { const [, a, b, c, x] = STYLES[style]; anim = kind === 'photo' ? a : kind === 'text' ? b : c; if (kind !== 'photo') extra = x } else if (/^photo/.test(style) && kind !== 'photo') anim = 'fade'
    if (full && ['rise', 'pan', 'pop', 'baseline', 'drift', 'tectonic', 'tumble', 'succession', 'scrapbook'].includes(anim)) anim = 'fade'
    return { anim, animDelay: anim && !full ? Math.round(Math.min(2, i * .12) * 100) / 100 : 0, extra: anim ? extra : undefined }
  })
}

/* ---- turning an item into a picture ---- */
const bitsOf = (o, pad) => {
  if (!(o instanceof FabricText) || o.path) return null
  const sx = o.scaleX, sy = o.scaleY, X = -o.width / 2, letters = [], words = [], lines = []; let y = -o.height / 2
  const n = o._textLines.length
  o._textLines.forEach((line, i) => {
    const h = o.getHeightOfLine(i), left = X + o._getLineLeftOffset(i), top = (i ? y * sy : y * sy - pad), end = i === n - 1 ? (y + h) * sy + pad : (y + h) * sy, bounds = o.__charBounds[i]; y += h
    if (!line.join('').trim()) return
    const full = [-o.width * sx / 2 - pad, top, o.width * sx + pad * 2, end - top]; lines.push(full)
    const cuts = line.map((_, c) => (left + bounds[c].left) * sx); let from = null
    line.forEach((ch, c) => {
      const a = c ? cuts[c] : full[0], b = c === line.length - 1 ? full[0] + full[2] : cuts[c + 1], last = c === line.length - 1
      letters.push([a, top, b - a, end - top]); from ??= a
      if (/\s/.test(ch) || last) { words.push([from, top, b - from, end - top]); from = null }
    })
  })
  return { letters, words, lines }
}
const inkOf = o => { const v = [o.effect?.color, o.fill, o.stroke].find(c => typeof c === 'string' && /^#/.test(c)); return v && !/^#f{6}$/i.test(v) ? v : '#FF5A36' }
export function snapshot(o, k, D, was) {
  const w = o.getScaledWidth(), h = o.getScaledHeight(), sh = o.shadow, pad = 8 + (o.fontSize || 0) * o.scaleY * .9 + (sh ? sh.blur * 2 + Math.max(Math.abs(sh.offsetX), Math.abs(sh.offsetY)) : 0) * Math.abs(o.scaleX) + reach(o)
  const iw = w + pad * 2, ih = h + pad * 2, z = Math.min(k, 3200 / Math.max(iw, ih)), img = was?.img || plain(iw * z, ih * z), g = img.getContext('2d'), keep = { left: o.left, top: o.top, angle: o.angle }, c = o.canvas, skip = c?.skipOffscreen, group = o.group
  if (was) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, img.width, img.height) }
  g.setTransform(img.width / iw, 0, 0, img.height / ih, img.width / 2, img.height / 2)
  try { if (c) c.skipOffscreen = false; o.group = undefined; o.angle = 0; o.setPositionByOrigin({ x: 0, y: 0 }, 'center', 'center'); Object.getPrototypeOf(o).render.call(o, g) } finally { Object.assign(o, keep); o.group = group; if (c) c.skipOffscreen = skip }
  return was || { img, w, h, iw, ih, D, ink: inkOf(o), bits: bitsOf(o, pad) }
}

/* ---- playing ---- */
export const moves = o => !!(o.anim || o.motion?.extra || o.motion?.path || o.motion?.click)
export const secondsOf = (anim, it, speed = 1) => { const s = E[anim]?.[1] ?? 0; return (typeof s === 'function' ? s(new Pen(null, it, 0, 1)) : s) / (speed || 1) }
const along = (path, u) => { let i = 1; while (i < path.length - 1 && path[i][2] < u) i++; const a = path[i - 1], b = path[i], k = cl((u - a[2]) / Math.max(1e-6, b[2] - a[2])); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] }
/* Draws one item, with the origin already at its middle. `start` replaces the delay when it waits for a click. `ends` plays the way out before time T. */
export function act(g, it, m, t, T, { start, ends = true } = {}) {
  const from = start ?? m.delay ?? 0, u = t - from, way = m.way || 'in', fx = E[m.anim], len = fx ? secondsOf(m.anim, it, m.speed) : 0
  if (u < 0 && (way !== 'out' || start !== undefined || m.path) && !(m.path && !fx && start === undefined)) return
  g.save()
  if (m.path?.length > 1) { const [x, y] = along(m.path, both(cl(u / Math.max(.1, (m.len || 1.5) / (m.speed || 1)))) * m.path.at(-1)[2]); g.rotate(-(it.angle || 0) * Math.PI / 180); g.translate(x, y); g.rotate((it.angle || 0) * Math.PI / 180) }
  const x = LOOPS.has(m.anim) ? m.anim : m.extra
  if (x === 'rotate') g.rotate(t * Math.PI * 2 / 6)
  if (x === 'wiggle') g.rotate(Math.sin(t * 7) * .06)
  if (x === 'pulse') { const s = 1 + .05 * Math.sin(t * 4); g.scale(s, s) }
  if (x === 'float') g.translate(0, Math.sin(t * 2) * it.D.height * .012)
  if (x === 'flicker') g.globalAlpha *= .55 + .45 * Math.abs(Math.sin(t * 9) * Math.sin(t * 3.7))
  const d = new Pen(g, it, Math.max(0, u), Math.max(.5, T - from))
  if (!fx) d.all()
  else { let p = way === 'out' ? 1 : cl(u / len); if (ends && way !== 'in') p = Math.min(p, cl((T - t) / len)); fx[2](d, p) }
  g.restore()
}
const STAYS = new Set(['photoFlow', 'photoZoom', 'breathe', 'pulse', 'float'])
const over = (m, it, { t, start, ends = true }) => !!m.anim && !m.path && !m.extra && !STAYS.has(m.anim) && (!ends || (m.way || 'in') === 'in') && t - (start ?? m.delay) >= secondsOf(m.anim, it, m.speed)
export const motionOf = o => ({ anim: o.anim, delay: (o.clipStart || 0) + (o.animDelay || 0), ...o.motion })
/* Makes an item on a canvas draw itself mid-movement. `now` returns the time, or null to draw it as usual. */
export function direct(o, i, D, now, fresh) {
  let it
  const m = motionOf(o), own = Object.getPrototypeOf(o).render
  o.render = function (g) {
    const at = now(m)
    if (!at) return own.call(o, g)
    if (!o.visible) return
    const mid = o.getCenterPoint(), angle = o.angle + (o.group?.angle || 0)
    const k = Math.abs(g.getTransform().a) || 1
    if (!it || it.k !== k) it = { ...snapshot(o, k, D), k, i, angle }; else if (fresh) snapshot(o, k, D, it)
    if (over(m, it, at)) return own.call(o, g) // drawn as usual once it is in place, which is sharper
    g.save(); g.translate(mid.x, mid.y); g.rotate(angle * Math.PI / 180); act(g, it, m, at.t, at.T, at); g.restore()
  }
  return { o, m, i, seconds: () => secondsOf(m.anim, it || { bits: bitsOf(o, 0), D, iw: 1, ih: 1 }, m.speed), drop: () => { it = null }, stop: () => { delete o.render; o.dirty = true } }
}
