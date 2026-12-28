/* Fonts. A few come with the app. The rest of the free font library is fetched the first time a design uses it. */
import { cache } from 'fabric'

let list
export const fontList = () => (list ||= import('./fonts.json').then(m => m.default).catch(e => { list = null; throw e }))
export const WEIGHTS = { 1: 'Thin', 2: 'Extra light', 3: 'Light', 4: 'Regular', 5: 'Medium', 6: 'Semi bold', 7: 'Bold', 8: 'Extra bold', 9: 'Black' }
export const KINDS = [['h', 'Handwriting'], ['s', 'Sans serif'], ['f', 'Serif'], ['d', 'Display'], ['m', 'Typewriter']]
export const POPULAR = ['Figtree', 'Red Hat Text', 'Red Hat Display', 'Montserrat', 'Open Sans', 'Poppins', 'League Spartan', 'Anton', 'DM Sans', 'Archivo Black', 'Roboto', 'Glacial Indifference', 'Alice', 'Lora', 'Shrikhand', 'Bebas Neue', 'Fredoka', 'Cinzel', 'Cormorant Garamond', 'Lilita One', 'Playfair Display', 'Abril Fatface', 'Norwester', 'Alex Brush', 'Yeseva One', 'Albert Sans', 'Manrope', 'Arimo', 'Arvo', 'Oswald', 'Lato', 'Quicksand', 'League Gothic', 'Libre Baskerville', 'Tenor Sans', 'Bricolage Grotesque', 'Work Sans', 'Space Grotesk', 'DM Serif Display', 'IBM Plex Mono', 'Caveat', 'Pacifico']
/* Fonts people know from other apps that may not be shared freely, with the nearest free ones. */
export const NEAR = { 'Code Pro': ['Urbanist', 'Outfit'], 'Canva Sans': ['Noto Sans', 'Open Sans'], Garet: ['Outfit', 'Urbanist'], 'Open Sauce': ['Figtree', 'DM Sans'], 'The Seasons': ['Cormorant Garamond', 'Bodoni Moda'], Brittany: ['Mrs Saint Delafield', 'Alex Brush'], Moontime: ['Alex Brush', 'Allura'], Gagalin: ['Bangers', 'Luckiest Guy'], Agrandir: ['Familjen Grotesk', 'Space Grotesk'], Telegraf: ['Space Grotesk', 'Schibsted Grotesk'], Horizon: ['Archivo Black', 'Krona One'], Lovelo: ['League Spartan', 'Jost'], 'Comic Sans': ['Comic Neue'], Impact: ['Anton', 'Oswald'], Arial: ['Arimo'], Helvetica: ['Inter', 'Arimo'], 'Times New Roman': ['Tinos'], Georgia: ['Gelasio'], Garamond: ['EB Garamond', 'Cormorant Garamond'], Futura: ['Jost', 'League Spartan'], Avenir: ['Nunito Sans', 'Figtree'], Gotham: ['Montserrat', 'Figtree'], 'Proxima Nova': ['Montserrat', 'Figtree'], Univers: ['Inter', 'Arimo'], Recoleta: ['Fraunces', 'DM Serif Display'], Calibri: ['Carlito'], Cambria: ['Caladea'], 'Courier New': ['Cousine'], 'Century Gothic': ['Questrial', 'Didact Gothic'], Didot: ['Bodoni Moda', 'Playfair Display'], Bodoni: ['Bodoni Moda'], 'Brush Script': ['Kaushan Script', 'Pacifico'], 'Cooper BT': ['Chonburi', 'Caprasimo'] }

const heavy = w => (w === 'bold' ? 700 : w === 'normal' || !w ? 400 : +w || 400), bare = f => f.family.replace(/^["']|["']$/g, '')
const sheets = new Map()
const sheet = href => {
  if (!sheets.has(href)) sheets.set(href, new Promise((yes, no) => {
    const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href, crossOrigin: 'anonymous' })
    l.onload = yes; l.onerror = () => { l.remove(); sheets.delete(href); no(new Error('That font could not be loaded.')) }
    document.head.append(l)
  }))
  return sheets.get(href)
}
/* Uploaded fonts. Every text that uses one carries the addresses of its files (fontSrc), so it looks right for everybody who opens the design. */
const own = new Map(), SAFE = /^\/uploads\/[\w-]+\.(ttf|otf|woff2?)$/
const span = w => { const [a, b = a] = String(w).split(' ').map(Number); return [a, b] }, gap = (w, n) => { const [a, b] = span(w); return n < a ? a - n : n > b ? n - b : 0 }
export function addFaces(family, list) {
  for (const [weight, italic, url] of Array.isArray(list) ? list : []) {
    if (typeof url !== 'string' || !SAFE.test(url) || !/^\d+( \d+)?$/.test(weight) || own.has(url)) continue
    const face = new FontFace(family, `url(${url})`, { weight: String(weight), style: italic ? 'italic' : 'normal', display: 'swap' })
    own.set(url, { family, weight: String(weight), italic: +!!italic, url, face }); document.fonts.add(face)
  }
}
const facesOf = family => [...own.values()].filter(f => f.family === family)
export const addMine = ups => ups.forEach(u => u.font && addFaces(u.font.family, [[u.font.weight, u.font.italic, u.url]]))
export const dropFace = url => { const f = own.get(url); if (f) { document.fonts.delete(f.face); own.delete(url) } }
/* Uploaded fonts by name, in the same form as the free list. */
export const mineList = ups => {
  const out = {}
  for (const { font: f, id, url } of ups) if (f) { const x = out[f.family] ||= [0, 'u', new Set(), 0, []], [a, b] = span(f.weight); for (let n = 1; n <= 9; n++) if (n * 100 >= a && n * 100 <= b) x[2].add(n); if (!x[2].size) x[2].add(Math.min(9, Math.max(1, Math.round(a / 100)))); x[3] ||= f.italic; x[4].push({ id, url }) }
  return Object.fromEntries(Object.entries(out).map(([k, [a, b, w, ...r]]) => [k, [a, b, [...w].sort().join(' '), ...r]]))
}
/* Notes on a text where its uploaded fonts are. Files it already names come first. */
export function carry(o) {
  const src = {}, names = new Set([o.fontFamily, ...Object.values(o.styles || {}).flatMap(l => Object.values(l).map(s => s.fontFamily))])
  for (const n of names) { const had = o.fontSrc?.[n] || [], all = [...had, ...facesOf(n).filter(f => !had.some(h => h[0] === f.weight && +h[1] === f.italic)).map(f => [f.weight, f.italic, f.url])]; if (n && all.length) src[n] = all }
  if (Object.keys(src).length) o.fontSrc = src; else if (o.fontSrc) o.fontSrc = undefined
}
export const faceKey = family => facesOf(family).length

/* Makes one style of a font ready to draw with. `text` brings in letters outside plain English. */
export async function loadFace(family, weight, italic, text = '') {
  const w = heavy(weight), style = italic ? 'italic' : 'normal', here = [...document.fonts].filter(f => bare(f) === family && f.style === style)
  if (!facesOf(family).length && !here.some(f => +f.weight === w)) {
    const f = (await fontList())[family]
    if (f) {
      const have = f[2].split(' ').map(n => n * 100), best = have.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a))
      if (!here.some(x => +x.weight === best)) await sheet(`https://cdn.jsdelivr.net/npm/@fontsource/${f[0] || family.toLowerCase().replace(/ /g, '-')}/${best}${italic && f[3] ? '-italic' : ''}.css`)
    }
  }
  await document.fonts.load(`${style} ${w} 24px "${family}"`, 'A ' + text)
  cache.clearFontCache(family)
}
/* The fonts a picture uses, written into the picture, so it looks the same on a computer without them. */
export async function fontCss(objects) {
  const used = new Map(), go = o => { o.getObjects?.().forEach(go); if (!o.fontFamily) return; for (const s of [{}, ...Object.values(o.styles || {}).flatMap(l => Object.values(l))]) { const f = s.fontFamily || o.fontFamily, e = used.get(f) || { text: '', w: new Set() }; e.text += o.text + (o.caps ? o.text.toUpperCase() : ''); e.w.add(heavy(s.fontWeight || o.fontWeight) + (s.fontStyle || o.fontStyle || 'normal')); used.set(f, e) } }
  objects.forEach(go)
  const covers = (range, text) => !range || range.split(',').some(r => { const [a, b = a] = r.trim().slice(2).split('-').map(x => parseInt(x, 16)); return [...text].some(c => c.codePointAt(0) >= a && c.codePointAt(0) <= b) })
  const faces = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules].filter(r => r instanceof CSSFontFaceRule).map(({ style: p }) => { const get = k => p.getPropertyValue(k); return { family: get('font-family').replace(/["']/g, ''), style: get('font-style') || 'normal', weight: String(heavy(get('font-weight'))), range: get('unicode-range'), url: get('src').match(/url\(["']?([^"')]+\.woff2[^"')]*|data:[^"')]+)["']?\)/)?.[1], base: s.href || location.href } }) } catch { return [] } }), out = []
  await Promise.all([...used].flatMap(([family, { text, w }]) => {
    const up = facesOf(family).map(f => ({ ...f, style: f.italic ? 'italic' : 'normal', base: location.href })), all = up.length ? up : faces.filter(f => f.family === family)
    const near = new Set([...w].flatMap(k => { const n = parseInt(k), same = all.filter(f => f.style === k.replace(/^\d+/, '')), from = same.length ? same : all; if (!from.length) return []; const b = from.reduce((a, b) => (gap(b.weight, n) < gap(a.weight, n) ? b : a)); return [b.weight + b.style] }))
    return all.filter(f => near.has(f.weight + f.style) && covers(f.range, text)).map(async f => {
      const got = f.url && await fetch(new URL(f.url, f.base)).catch(() => null)
      if (!got?.ok) return
      const data = await got.blob().then(b => new Promise(yes => { const r = new FileReader(); r.onload = () => yes(r.result.split(',')[1]); r.readAsDataURL(b) }))
      out.push(`@font-face{font-family:'${family.replace(/['\\<&]/g, '')}';font-style:${f.style};font-weight:${f.weight};src:url(data:font/${f.url.match(/\.(ttf|otf|woff)$/)?.[1] || 'woff2'};base64,${data})}`)
    })
  }))
  return out.join('')
}
