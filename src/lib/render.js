/* Shared drawing code: custom fabric types, page rendering, widgets (charts, tables, QR), animation playback. */
import { StaticCanvas, FabricImage, FabricObject, Textbox, FabricText, Rect, Circle, Path, Group, Gradient, classRegistry, filters } from 'fabric'
import QRCode from 'qrcode'
import { FRAMES, uid } from './catalog.js'
import { CLIP, sourceAt } from './clips.js'
import { addFaces, faceKey, loadFace } from './fonts.js'
import './words.js'

export const CUSTOM = ['id', 'name', 'locked', 'anim', 'animDelay', 'meta', 'adjust', 'effect', 'caps', 'fontSrc', 'link', ...CLIP]
FabricImage.ownDefaults.srcFromAttribute = true // keep upload URLs relative so designs survive a domain change
Object.assign(FabricObject.ownDefaults, { cornerColor: '#ffffff', cornerStrokeColor: '#ff5a36', borderColor: '#ff5a36', cornerStyle: 'circle', cornerSize: 11, transparentCorners: false, borderScaleFactor: 1.6, padding: 0 })

export class VideoClip extends FabricImage {
  static type = 'VideoClip'
  static async fromObject({ src, type: _t, filters: _f, resizeFilter: _r, crossOrigin: _c, ...o }) {
    return new VideoClip(await loadVideo(src, o.clipIn), { ...o, objectCaching: false })
  }
  getSrc() { return this.getElement()?.dataset.src || super.getSrc() } // the saved address, not the shared copy
  render(ctx) { if (!this.gone) super.render(ctx) } // `gone` means not on screen at this moment
}
classRegistry.setClass(VideoClip, 'VideoClip')

/* Puts a clip on the frame for page time t. Playing clips run by themselves and are only corrected when they drift. */
export function cue(o, t, page, playing) {
  const v = o.getElement(), len = v.duration, at = t === null ? o.clipIn || 0 : sourceAt(o, len, page, Math.min(t, page - .001))
  o.gone = at === null
  if (o.gone) { if (!v.paused) v.pause(); return }
  const loops = !(o.clipOut > 0)
  v.loop = loops
  if (playing && t !== null && t < page) {
    v.playbackRate = o.clipSpeed || 1
    let d = Math.abs(v.currentTime - at); if (loops) d = Math.min(d, Math.abs(len - d))
    if (d > .3 && !v.seeking) v.currentTime = at
    if (v.paused && !v.ended) v.play().catch(() => {})
  } else {
    if (!v.paused) v.pause()
    const to = Math.min(at || .001, Math.max(0, len - .03))
    if (Math.abs(v.currentTime - to) > .02 && !v.seeking) v.currentTime = to
  }
}
const seeked = v => (v.seeking ? new Promise(r => { const done = () => { clearTimeout(k); v.removeEventListener('seeked', done); r() }, k = setTimeout(done, 1500); v.addEventListener('seeked', done) }) : null)

/* Each file is fetched once and shared by every piece cut from it. Browsers only allow a few downloads and players at a time. */
const files = new Map()
const fileOf = src => {
  if (!files.has(src)) files.set(src, fetch(src).then(r => { if (!r.ok) throw new Error('The video could not be loaded.'); return r.blob() }).then(b => URL.createObjectURL(b)).catch(e => { files.delete(src); throw e }))
  return files.get(src)
}
export const freeVideo = v => { v.onseeked = null; v.pause(); v.removeAttribute('src'); v.load() }
export const freeClips = c => c.getObjects().forEach(o => { if (o instanceof VideoClip) freeVideo(o.getElement()) })
export async function loadVideo(src, at = 0) {
  const v = document.createElement('video'), next = (e, most) => new Promise((res, rej) => { if (most) setTimeout(res, most); v.addEventListener(e, res, { once: true }); v.addEventListener('error', () => rej(new Error('The video could not be loaded.')), { once: true }) })
  v.muted = true; v.playsInline = true; v.preload = 'auto'
  let wait = next('loadeddata')
  v.dataset.src = src; v.src = src.startsWith('blob:') ? src : await fileOf(src); await wait
  v.width = v.videoWidth; v.height = v.videoHeight
  // Recordings made in a browser only know their length once they have been read to the end.
  if (!Number.isFinite(v.duration)) { wait = next('seeked', 5000); v.currentTime = 1e7; await wait }
  wait = next('seeked', 2500); v.currentTime = Math.min(at || .1, Math.max(.001, (v.duration || 1) - .03)); await wait // a stalled player must not hold everything up
  return v
}

export const walk = (objs, fn) => objs?.forEach(o => { fn(o); const inner = o.objects || o._objects; if (inner) walk(inner, fn) })
const ready = new Set()
export async function ensureFonts(json) {
  const need = new Map()
  walk(json?.objects, o => {
    if (!o.fontFamily) return
    for (const [f, list] of Object.entries(o.fontSrc || {})) addFaces(f, list)
    const odd = [...new Set(o.text || '')].filter(c => c > '~').sort().join(''), kinds = [o, ...(Array.isArray(o.styles) ? o.styles.map(x => ({ ...o, ...x.style })) : [])]
    for (const k of kinds) for (const w of ['normal', k.fontWeight || 'normal']) { const args = [k.fontFamily, w, k.fontStyle === 'italic', odd]; need.set([...args, faceKey(k.fontFamily)].join('|'), args) }
  })
  await Promise.all([...need].filter(([k]) => !ready.has(k)).map(async ([k, args]) => { try { await loadFace(...args); ready.add(k) } catch { /* fall back to a system font, and try again next time */ } }))
}

/* `still` is for pictures: it shows the moment the first clip appears, and never loads the clips that come later. */
export async function toStatic(page, w, h, still) {
  await ensureFonts(page.json)
  const c = new StaticCanvas(undefined, { width: w, height: h, enableRetinaScaling: false, renderOnAddRemove: false })
  const json = structuredClone(page.json), first = Math.min(...json.objects.filter(o => o.type === 'VideoClip').map(o => o.clipStart || 0))
  if (still) json.objects = json.objects.filter(o => o.type !== 'VideoClip' || (o.clipStart || 0) <= first)
  await c.loadFromJSON(json)
  return c
}
export async function renderPage(page, w, h, scale = 1, { transparent } = {}) {
  const c = await toStatic(page, w, h, true)
  if (transparent) { c.backgroundColor = ''; c.backgroundImage = undefined }
  const el = c.toCanvasElement(scale)
  freeClips(c); c.dispose()
  return el
}
export async function thumbnail(doc, i = 0, max = 360) {
  const el = await renderPage(doc.pages[i], doc.width, doc.height, max / Math.max(doc.width, doc.height))
  return el.toDataURL('image/jpeg', .82)
}

export const linear = (a, b, angle = 90) => {
  const r = angle * Math.PI / 180, x = Math.cos(r) / 2, y = Math.sin(r) / 2
  return { type: 'linear', gradientUnits: 'percentage', coords: { x1: .5 - x, y1: .5 - y, x2: .5 + x, y2: .5 + y }, colorStops: [{ offset: 0, color: a }, { offset: 1, color: b }] }
}
/* Page backgrounds need pixel units: a canvas has no bounding box for percentages. */
export const pageGradient = (a, b, angle, w, h) => {
  const g = linear(a, b, angle)
  return new Gradient({ type: 'linear', gradientUnits: 'pixels', coords: { x1: g.coords.x1 * w, x2: g.coords.x2 * w, y1: g.coords.y1 * h, y2: g.coords.y2 * h }, colorStops: g.colorStops })
}

/* ---- widgets: rebuilt from `meta` whenever their data changes ---- */
const label = (text, o) => new FabricText(String(text), { fontFamily: 'Figtree', fontSize: 22, fill: '#14241F', strokeWidth: 0, ...o })
export function buildWidget(meta) {
  const parts = []
  if (meta.kind === 'qr') {
    const m = QRCode.create(meta.text || ' ', { errorCorrectionLevel: 'M' }).modules
    let d = ''
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.data[y * m.size + x]) d += `M${x} ${y}h1v1h-1Z`
    const s = 400 / (m.size + 8)
    parts.push(new Rect({ width: 400, height: 400, fill: meta.bg || '#FFFFFF', strokeWidth: 0 }), new Path(d, { left: 4 * s, top: 4 * s, scaleX: s, scaleY: s, fill: meta.color || '#14241F', strokeWidth: 0 }))
  }
  if (meta.kind === 'table') {
    const { cells, header = '#14241F', fill = '#FFFFFF', line = '#B9C4BE', cw = 220, rh = 64 } = meta
    cells.forEach((row, y) => row.forEach((c, x) => {
      parts.push(new Rect({ left: x * cw, top: y * rh, width: cw, height: rh, fill: y ? fill : header, stroke: line, strokeWidth: 1.5 }))
      if (c) parts.push(label(c.length > 18 ? c.slice(0, 17) + '…' : c, { left: x * cw + 16, top: y * rh + rh / 2, originY: 'center', fill: y ? '#14241F' : '#FFFFFF', fontWeight: y ? 'normal' : 'bold' }))
    }))
  }
  if (meta.kind === 'chart') {
    const rows = meta.rows.filter(r => r[0] !== '' && Number.isFinite(+r[1])).map(r => [r[0], +r[1]])
    const W = 720, H = 420, cols = meta.colors, max = Math.max(1, ...rows.map(r => r[1])), sum = rows.reduce((a, r) => a + Math.max(0, r[1]), 0) || 1
    parts.push(new Rect({ width: W, height: H + 50, fill: 'rgba(0,0,0,0)', strokeWidth: 0 }))
    if (meta.chart === 'pie' || meta.chart === 'donut') {
      let a = -Math.PI / 2
      const R = 200, cx = 210, cy = 235, ri = meta.chart === 'donut' ? 110 : 0
      rows.forEach(([n, v], i) => {
        const t = Math.min(Math.max(0, v) / sum, .9999) * 2 * Math.PI, b = a + t, big = t > Math.PI ? 1 : 0
        const p = (r, q) => `${cx + r * Math.cos(q)} ${cy + r * Math.sin(q)}`
        parts.push(new Path(ri ? `M${p(R, a)}A${R} ${R} 0 ${big} 1 ${p(R, b)}L${p(ri, b)}A${ri} ${ri} 0 ${big} 0 ${p(ri, a)}Z` : `M${cx} ${cy}L${p(R, a)}A${R} ${R} 0 ${big} 1 ${p(R, b)}Z`, { fill: cols[i % cols.length], stroke: '#FFFFFF', strokeWidth: 2 }))
        parts.push(new Circle({ left: 460, top: 70 + i * 44, radius: 10, fill: cols[i % cols.length], strokeWidth: 0 }), label(`${n}  ${Math.round(v / sum * 100)}%`, { left: 492, top: 67 + i * 44 }))
        a = b
      })
    } else {
      const step = W / Math.max(1, rows.length), pts = []
      parts.push(new Rect({ left: 0, top: H, width: W, height: 2, fill: '#8A9791', strokeWidth: 0 }))
      rows.forEach(([n, v], i) => {
        const h = Math.max(0, v) / max * (H - 50), x = i * step + step / 2
        pts.push([x, H - h])
        if (meta.chart === 'bar') parts.push(new Rect({ left: x - step * .36, top: H - h, width: step * .72, height: h, fill: cols[i % cols.length], strokeWidth: 0, rx: 4, ry: 4 }))
        parts.push(label(n, { left: x, top: H + 14, originX: 'center' }), label(v, { left: x, top: H - h - 34, originX: 'center', fontWeight: 'bold' }))
      })
      if (meta.chart !== 'bar' && pts.length) {
        const line = 'M' + pts.map(p => p.join(' ')).join('L')
        if (meta.chart === 'area') parts.unshift(new Path(`${line}L${pts.at(-1)[0]} ${H}L${pts[0][0]} ${H}Z`, { fill: cols[0], opacity: .3, strokeWidth: 0 }))
        parts.push(new Path(line, { fill: '', stroke: cols[0], strokeWidth: 6, strokeLineJoin: 'round', strokeLineCap: 'round' }), ...pts.map(([x, y]) => new Circle({ left: x, top: y, originX: 'center', originY: 'center', radius: 8, fill: '#FFFFFF', stroke: cols[0], strokeWidth: 4 })))
      }
    }
  }
  return new Group(parts, { id: uid(), meta, subTargetCheck: false })
}

/* Crop an image so it fills a frame, then clip it to the frame's shape. */
export async function fillFrame(frame, url) {
  const w = frame.getScaledWidth(), h = frame.getScaledHeight()
  const img = await FabricImage.fromURL(url)
  const s = Math.max(w / img.width, h / img.height)
  const cw = w / s, ch = h / s
  const clip = new Path(FRAMES[frame.meta.shape], { originX: 'center', originY: 'center', left: 0, top: 0, strokeWidth: 0 })
  clip.set({ scaleX: cw / clip.width, scaleY: ch / clip.height })
  img.set({ cropX: (img.width - cw) / 2, cropY: (img.height - ch) / 2, width: cw, height: ch, scaleX: s, scaleY: s, angle: frame.angle, clipPath: clip, id: frame.id, meta: frame.meta, strokeWidth: 0, anim: frame.anim })
  img.setPositionByOrigin(frame.getCenterPoint(), 'center', 'center')
  img.setCoords()
  return img
}

export const LOOKS = {
  None: {}, Warm: { temp: .12, saturation: .15, contrast: .05 }, Cool: { temp: -.12, contrast: .05 }, Mono: { gray: 1, contrast: .1 }, Faded: { contrast: -.2, brightness: .08, saturation: -.25 },
  Punch: { contrast: .22, saturation: .35 }, Dusk: { brightness: -.1, temp: .08, saturation: -.15, contrast: .12 }, Antique: { sepia: 1, contrast: -.05 }, Grainy: { gray: 1, noise: 60, contrast: .2 }
}
export function applyAdjust(img, a = {}) {
  const f = []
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
  img.adjust = a
  img.filters = f
  img.applyFilters()
  img.dirty = true
}

/* ---- playback ---- */
export const ANIMS = { '': 'None', fade: 'Fade', rise: 'Rise', drop: 'Drop', slideR: 'Slide right', slideL: 'Slide left', pop: 'Pop', zoom: 'Zoom', spin: 'Spin in', type: 'Typewriter', pulse: 'Pulse (loops)', float: 'Float (loops)' }
export const TRANSITIONS = { none: 'None', fade: 'Fade', slide: 'Slide', wipe: 'Wipe', zoom: 'Zoom' }
const easeOut = t => 1 - (1 - t) ** 3
const back = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2

export class Player {
  static async create(doc, maxSide = 1920, only) {
    const p = new Player()
    p.doc = doc
    p.scale = Math.min(1, maxSide / Math.max(doc.width, doc.height))
    p.w = Math.round(doc.width * p.scale / 2) * 2
    p.h = Math.round(doc.height * p.scale / 2) * 2
    p.pages = await Promise.all((only || doc.pages).map(async pg => {
      const c = await toStatic(pg, doc.width, doc.height)
      c.setDimensions({ width: p.w, height: p.h })
      c.setZoom(p.w / doc.width)
      const items = c.getObjects().filter(o => o.anim).map(o => ({ o, base: { left: o.left, top: o.top, scaleX: o.scaleX, scaleY: o.scaleY, angle: o.angle, opacity: o.opacity }, center: o.getCenterPoint(), text: o.text, width: o.width }))
      const clips = c.getObjects().filter(o => o instanceof VideoClip)
      return { c, items, clips, duration: pg.duration || 5, transition: pg.transition || 'none' }
    }))
    return p
  }
  get total() { return this.pages.reduce((a, p) => a + p.duration, 0) }
  enter(i) { this.pages.forEach((p, j) => p.clips.forEach(o => { const v = o.getElement(); v.pause(); if (i === j) v.currentTime = o.clipIn || .001 })) }
  /* Waits until every clip shows exactly the frame for time t. Used where speed does not matter but accuracy does. */
  async settle(i, t) { const p = this.pages[i]; for (let n = 0; n < 2; n++) { p.clips.forEach(o => cue(o, t, p.duration, false)); await Promise.all(p.clips.map(o => seeked(o.getElement()))) } }
  frame(i, t) {
    const { c, items, clips, duration } = this.pages[i]
    if (!this.still) clips.forEach(o => cue(o, t, duration, true))
    for (const { o, base, center, text, width } of items) {
      const p = Math.min(1, Math.max(0, (t - (o.clipStart || 0) - (o.animDelay || 0)) / .8)), e = easeOut(p)
      const D = this.doc
      o.set(base)
      const around = (k, da = 0) => { o.set({ scaleX: base.scaleX * k, scaleY: base.scaleY * k, angle: base.angle + da }); o.setPositionByOrigin(center, 'center', 'center') }
      if (['fade', 'rise', 'drop', 'slideR', 'slideL', 'zoom', 'spin', 'pop'].includes(o.anim)) o.opacity = base.opacity * Math.min(1, p * 1.6)
      if (o.anim === 'rise') o.top = base.top + (1 - e) * D.height * .09
      if (o.anim === 'drop') o.top = base.top - (1 - e) * D.height * .09
      if (o.anim === 'slideR') o.left = base.left - (1 - e) * D.width * .14
      if (o.anim === 'slideL') o.left = base.left + (1 - e) * D.width * .14
      if (o.anim === 'pop') around(Math.max(.01, back(p)))
      if (o.anim === 'zoom') around(1.35 - .35 * e)
      if (o.anim === 'spin') around(.6 + .4 * e, (1 - e) * -120)
      if (o.anim === 'pulse') around(1 + .05 * Math.sin(t * 4))
      if (o.anim === 'float') o.top = base.top + Math.sin(t * 2) * D.height * .012
      if (o.anim === 'type' && text) { o.set('text', text.slice(0, Math.ceil(text.length * Math.min(1, Math.max(0, t - (o.animDelay || 0)) / Math.max(.8, text.length * .04))))); if (o instanceof Textbox) o.set('width', width) }
      o.dirty = true
    }
    c.renderAll()
    return c.getElement()
  }
  /* `prev` is the page being left; its last frame is used during the transition. */
  draw(ctx, i, t, prev = -1) {
    const { w, h } = this, kind = this.pages[i].transition, p = easeOut(Math.min(1, t / .6))
    const cur = this.frame(i, t)
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, w, h)
    if (prev < 0 || kind === 'none' || p >= 1) return ctx.drawImage(cur, 0, 0)
    const old = this.pages[prev].c.getElement()
    ctx.drawImage(old, kind === 'slide' ? -w * p : 0, 0)
    ctx.save()
    if (kind === 'fade') ctx.globalAlpha = p
    if (kind === 'wipe') { ctx.beginPath(); ctx.rect(0, 0, w * p, h); ctx.clip() }
    if (kind === 'zoom') { ctx.globalAlpha = p; ctx.translate(w / 2, h / 2); ctx.scale(.7 + .3 * p, .7 + .3 * p); ctx.translate(-w / 2, -h / 2) }
    ctx.drawImage(cur, kind === 'slide' ? w * (1 - p) : 0, 0)
    ctx.restore()
  }
  dispose() { this.pages.forEach(p => { freeClips(p.c); p.c.dispose() }) }
}
