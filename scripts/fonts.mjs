/* Rebuilds src/lib/fonts.json, the list of free fonts offered in the font panel: node scripts/fonts.mjs */
import { writeFileSync } from 'node:fs'
const FREE = /OFL|Apache|MIT|UFL|Ubuntu|CC0|CC-BY-4|Unlicense|public|BSD|GUST|LPPL|Bitstream/i, KIND = { 'sans-serif': 's', serif: 'f', display: 'd', handwriting: 'h', monospace: 'm' }
const all = await (await fetch('https://api.fontsource.org/v1/fonts')).json(), out = {}, left = {}
for (const f of all) {
  if (!KIND[f.category] || !f.subsets.includes('latin') || !f.styles.includes('normal')) continue
  if (!FREE.test(f.license)) { left[f.license] = (left[f.license] || 0) + 1; continue }
  out[f.family] = [f.id === f.family.toLowerCase().replace(/ /g, '-') ? 0 : f.id, KIND[f.category], f.weights.map(w => w / 100).join(' '), +f.styles.includes('italic')]
}
const names = Object.keys(out).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
writeFileSync(new URL('../src/lib/fonts.json', import.meta.url), '{\n' + names.map(n => JSON.stringify(n) + ':' + JSON.stringify(out[n])).join(',\n') + '\n}\n')
console.log(names.length, 'fonts. Left out for their licence:', left)
