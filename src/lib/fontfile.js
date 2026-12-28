/* Reads the name and weight out of a font file, then uploads it. */
import { api, upload } from '../api.js'

export const isFont = f => /\.(ttf|otf|woff2?|ttc|eot)$/i.test(f.name)
const NAMES = [['thin|hairline', 100], ['extra ?light|ultra ?light', 200], ['semi ?bold|demi ?bold|demi', 600], ['extra ?bold|ultra ?bold', 800], ['light', 300], ['medium', 500], ['black|heavy', 900], ['bold', 700], ['regular|normal|book|roman', 400]]
const clean = s => s.replace(/[^\p{L}\p{N} ._&+-]/gu, '').trim().slice(0, 80)
/* "CodePro-BoldItalic" says enough when the file itself cannot be read. */
export function fromName(file) {
  let n = file.replace(/\.\w+$/, '').replace(/[-_ ](webfont|latin|subset)$/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').trim(), weight = 400, italic = 0
  n = n.replace(/ ?\b(italic|oblique)$/i, () => { italic = 1; return '' })
  for (const [re, w] of NAMES) { const m = n.match(new RegExp(`^(.+?) (${re})$`, 'i')); if (m) { n = m[1]; weight = w; break } }
  return { family: clean(n) || 'My font', weight: String(weight), italic }
}
const inflate = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())
/* Returns null if this is no font. */
export async function readFont(bytes, file) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length < 64) return null
  const tag = (at, d = v) => String.fromCharCode(...[0, 1, 2, 3].map(i => d.getUint8(at + i))), kind = v.getUint32(0) === 0x10000 || tag(0) === 'true' ? 'ttf' : { OTTO: 'otf', wOFF: 'woff', wOF2: 'woff2' }[tag(0)]
  if (!kind) return null
  if (kind === 'woff2') return { kind, ...fromName(file) } // packed in a way browsers do not open for us
  const woff = kind === 'woff', n = v.getUint16(woff ? 12 : 4), tables = {}
  for (let i = 0; i < n; i++) {
    const at = woff ? 44 + i * 20 : 12 + i * 16, name = tag(at)
    if (!['name', 'OS/2', 'fvar'].includes(name)) continue
    const from = v.getUint32(at + (woff ? 4 : 8)), size = v.getUint32(at + (woff ? 8 : 12)), raw = bytes.subarray(from, from + size), t = woff && size < v.getUint32(at + 12) ? await inflate(raw) : raw
    tables[name] = new DataView(t.buffer, t.byteOffset, t.byteLength)
  }
  const said = {}, t = tables.name
  if (t) for (let i = 0, base = t.getUint16(4); i < t.getUint16(2); i++) {
    const r = 6 + i * 12, [platform, , lang, id, len, off] = [0, 2, 4, 6, 8, 10].map(k => t.getUint16(r + k))
    if (![1, 2, 16, 17].includes(id)) continue
    const b = new Uint8Array(t.buffer, t.byteOffset + base + off, len), text = new TextDecoder(platform === 1 ? 'macintosh' : 'utf-16be').decode(b).trim()
    if (text && (!said[id] || (platform === 3 && lang === 0x409))) said[id] = text
  }
  const guess = fromName(file), style = said[17] || said[2] || '', byStyle = fromName('x ' + style), os = tables['OS/2'], f = tables.fvar
  let weight = os?.getUint16(4) || 0, italic = +(/italic|oblique/i.test(style) || !!(os && os.byteLength > 63 && os.getUint16(62) & 1))
  if (weight && weight < 10) weight *= 100
  if (!weight || (weight === 400 && byStyle.weight !== '400')) weight = +byStyle.weight
  weight = String(Math.min(1000, weight))
  if (f) for (let i = 0, at = f.getUint16(4), size = f.getUint16(10); i < f.getUint16(8); i++, at += size) if (tag(at, f) === 'wght') weight = `${Math.max(1, f.getInt32(at + 4) >> 16)} ${Math.min(1000, f.getInt32(at + 12) >> 16)}`
  return { kind, family: clean(said[16] || said[1] || '') || guess.family, weight, italic, closed: !!os && (os.getUint16(8) & 0xf) === 2 }
}
/* Adds each file, and says in plain words what went wrong with any that could not be added. */
export async function uploadFonts(files, have) {
  const added = [], notes = []
  for (const f of files) try {
    if (f.size > 30e6) throw new Error('fonts can be up to 30 MB.')
    const bytes = new Uint8Array(await f.arrayBuffer()), info = await readFont(bytes, f.name).catch(() => null)
    if (!info || !await new FontFace('check', bytes).load().catch(() => null)) throw new Error('this is not a font that browsers can read. Use TTF, OTF, WOFF or WOFF2.')
    const { kind, family, weight, italic, closed } = info
    if ([...have, ...added].some(u => u.font?.family === family && u.font.weight === weight && +u.font.italic === italic)) { notes.push(`${f.name} was already here.`); continue }
    const u = await upload(new File([bytes], f.name, { type: 'font/' + kind }))
    try { added.push({ ...u, font: await api.post('/fonts', { id: u.id, family, weight, italic }) }) } catch (e) { api.del('/uploads/' + u.id).catch(() => {}); throw e }
    if (closed) notes.push(`${family} is marked by its maker as not to be shared, so check your licence before you share a design.`)
  } catch (e) { notes.push(`${f.name}: ${e.message}`) }
  return { added, notes }
}
