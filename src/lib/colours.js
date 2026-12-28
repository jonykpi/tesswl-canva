/* Colours by name, and the main colours of a picture. */
const hsl = (h, s, l) => { const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0') }; return '#' + f(0) + f(8) + f(4) }
const ROWS = [['blue', 226], ['indigo', 248], ['violet', 266], ['purple', 282], ['magenta', 300], ['pink', 326], ['rose', 344], ['red', 0], ['vermilion', 14], ['orange', 26], ['amber', 38], ['yellow', 50], ['lime yellow', 66], ['lime green', 84], ['green', 112], ['emerald green', 145], ['mint green', 162], ['teal', 178], ['cyan', 188], ['sky blue', 200], ['azure blue', 212]]
const TONES = [['Midnight', .11, .9], ['Dark', .22, .85], ['Deep', .33, .85], ['Vivid', .47, .9], ['Bright', .62, .9], ['Soft', .76, .85], ['Pale', .89, .8]]
const GREYS = [['Black', '#000000'], ['Charcoal grey', '#333A37'], ['Dark grey', '#5C6461'], ['Grey', '#8B9390'], ['Silver grey', '#B4BAB7'], ['Light grey', '#DCE0DE'], ['White', '#FFFFFF']]
export const ALL = [...GREYS.map(([name, hex]) => ({ name, hex })), ...ROWS.flatMap(([n, h]) => TONES.map(([t, l, s]) => ({ name: `${t} ${n}`, hex: hsl(h, s, l).toUpperCase() })))]
const pick = (tone, ...rows) => rows.map(r => ALL.find(c => c.name === `${tone} ${r}`))
export const BASICS = [...ALL.slice(0, 7), ...pick('Vivid', 'red', 'rose', 'pink', 'magenta', 'purple', 'violet', 'indigo'), ...pick('Vivid', 'teal', 'cyan', 'sky blue', 'azure blue', 'blue'), ...pick('Deep', 'azure blue', 'blue'), ...pick('Vivid', 'emerald green', 'green', 'lime green', 'yellow', 'amber', 'orange', 'vermilion')]
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), far = (a, b) => { const m = (a[0] + b[0]) / 2, [r, g, u] = a.map((x, i) => x - b[i]); return Math.sqrt((2 + m / 256) * r * r + 4 * g * g + (2 + (255 - m) / 256) * u * u) }
export const nameOf = c => { if (!/^#[0-9a-f]{6}$/i.test(c)) return 'Colour'; const v = rgb(c); return ALL.reduce((a, b) => (far(v, rgb(b.hex)) < far(v, rgb(a.hex)) ? b : a)).name }
export const toHex = t => { const m = t.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1]; return m && '#' + (m.length === 3 ? [...m].map(x => x + x).join('') : m).toUpperCase() }
export const toHsv = c => { const [r, g, b] = rgb(c).map(x => x / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b); return { h: d ? 60 * (v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4) : 0, s: v ? d / v : 0, v } }
export const fromHsv = ({ h, s, v }) => { const l = v * (1 - s / 2); return hsl(h, l && l < 1 ? (v - l) / Math.min(l, 1 - l) : 0, l).toUpperCase() }

const seen = new Map()
/* Five colours that together describe a picture, and a small copy of it. */
export const photoColours = src => {
  if (!seen.has(src)) seen.set(src, (async () => {
    const i = new Image(); i.src = src; await i.decode()
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), x = c.getContext('2d', { willReadFrequently: true }), n = Math.min(i.naturalWidth, i.naturalHeight)
    x.drawImage(i, (i.naturalWidth - n) / 2, (i.naturalHeight - n) / 2, n, n, 0, 0, 64, 64)
    const d = x.getImageData(0, 0, 64, 64).data, bins = new Map()
    for (let p = 0; p < d.length; p += 4) if (d[p + 3] > 200) { const k = (d[p] >> 5) * 64 + (d[p + 1] >> 5) * 8 + (d[p + 2] >> 5), b = bins.get(k) || [0, 0, 0, 0]; b[0] += d[p]; b[1] += d[p + 1]; b[2] += d[p + 2]; b[3]++; bins.set(k, b) }
    const list = [...bins.values()].map(b => ({ c: [0, 1, 2].map(j => b[j] / b[3]), n: b[3] })), out = []
    while (out.length < 5 && list.length) { // common colours first, then ones unlike those already chosen
      const score = b => Math.sqrt(b.n) * Math.min(260, ...out.map(o => far(o.c, b.c))), best = list.reduce((a, b) => (score(b) > score(a) ? b : a))
      list.splice(list.indexOf(best), 1); out.push(best)
    }
    return { src, pic: c.toDataURL('image/jpeg', .8), colours: out.map(o => '#' + o.c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()) }
  })().catch(() => null))
  return seen.get(src)
}
