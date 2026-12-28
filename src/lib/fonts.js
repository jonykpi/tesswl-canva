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
/* Makes one style of a font ready to draw with. `text` brings in letters outside plain English. */
export async function loadFace(family, weight, italic, text = '') {
  const w = heavy(weight), style = italic ? 'italic' : 'normal', here = [...document.fonts].filter(f => bare(f) === family && f.style === style)
  if (!here.some(f => +f.weight === w)) {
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
  const rules = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules].filter(r => r instanceof CSSFontFaceRule).map(r => ({ r, base: s.href || location.href })) } catch { return [] } }), out = []
  await Promise.all([...used].flatMap(([family, { text, w }]) => {
    const mine = rules.filter(({ r }) => r.style.getPropertyValue('font-family').replace(/["']/g, '') === family), style = r => r.style.getPropertyValue('font-style') || 'normal', weight = r => heavy(r.style.getPropertyValue('font-weight'))
    const near = new Set([...w].flatMap(k => { const n = parseInt(k), s = k.replace(/^\d+/, ''), same = mine.filter(({ r }) => style(r) === s), from = same.length ? same : mine; const best = from.length && from.reduce((a, b) => (Math.abs(weight(b.r) - n) < Math.abs(weight(a.r) - n) ? b : a)); return best ? [weight(best.r) + style(best.r)] : [] }))
    return mine.filter(({ r }) => near.has(weight(r) + style(r)) && covers(r.style.getPropertyValue('unicode-range'), text)).map(async ({ r, base }) => {
      const url = r.style.getPropertyValue('src').match(/url\(["']?([^"')]+\.woff2[^"')]*|data:[^"')]+)["']?\)/)?.[1], got = url && await fetch(new URL(url, base)).catch(() => null)
      if (!got?.ok) return
      const data = await got.blob().then(b => new Promise(yes => { const f = new FileReader(); f.onload = () => yes(f.result.split(',')[1]); f.readAsDataURL(b) }))
      out.push(`@font-face{font-family:'${family}';font-style:${style(r)};font-weight:${weight(r)};src:url(data:font/woff2;base64,${data}) format('woff2')}`)
    })
  }))
  return out.join('')
}
