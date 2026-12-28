/* What Tessel adds to text drawing: capitals that leave the words as typed, a background behind each line, and the splice and glitch effects. */
import { FabricText } from 'fabric'

const P = FabricText.prototype, { _splitTextIntoLines: split, _renderTextLinesBackground: behind, _renderText: draw, _getSVGTextAndBg: svg, _toSVG: vector } = P
/* One letter stays one letter, so the cursor and per-letter styles still line up. */
const upper = t => [...t].map(c => { const u = c.toUpperCase(); return u.length === c.length ? u : c }).join('')
P._splitTextIntoLines = function (t) { return split.call(this, this.caps ? upper(t) : t) }

/* One rounded box per line, as wide as its words. */
export function lineBoxes(o) {
  const { amount = .5, round = 0 } = o.effect, s = o.fontSize, px = s * .4 * amount, py = s * .2 * amount, out = []
  let y = o._getTopOffset()
  for (let i = 0; i < o._textLines.length; i++) {
    const tall = o.getHeightOfLine(i), h = tall / o.lineHeight
    if (o._textLines[i].join('').trim()) { const w = o.getLineWidth(i); out.push({ x: o._getLeftOffset() + o._getLineLeftOffset(i) - px, y: y - py, w: w + px * 2, h: h + py * 2, r: (h / 2 + py) * round }) }
    y += tall
  }
  return out
}
P._renderTextLinesBackground = function (ctx) {
  const e = this.effect
  if (e?.name !== 'background') return behind.call(this, ctx)
  if (this.path) { this.textBackgroundColor = e.color; behind.call(this, ctx); this.textBackgroundColor = ''; return }
  ctx.save(); ctx.globalAlpha *= e.alpha ?? 1; ctx.fillStyle = e.color; ctx.beginPath() // one shape, so see-through boxes do not darken where they meet
  for (const b of lineBoxes(this)) ctx.roundRect(b.x, b.y, b.w, b.h, b.r)
  ctx.fill(); ctx.restore()
}
const copies = o => { const { name, color, amount = .5 } = o.effect || {}, d = o.fontSize * .12 * amount; return name === 'splice' ? [[d, d, color]] : name === 'glitch' ? [[-d * .7, -d * .35, '#00E5FF'], [d * .7, d * .35, '#FF2BD6']] : [] }
/* Fabric reads the colour again for each letter, so a copy is drawn by changing the text's own colour for a moment. */
const painted = (o, paint, go) => {
  const was = { fill: o.fill, stroke: o.stroke, strokeWidth: o.strokeWidth, styles: o.styles }, plain = s => Object.fromEntries(Object.entries(s).map(([k, { fill, stroke, ...rest }]) => [k, rest]))
  Object.assign(o, paint, { styles: Object.fromEntries(Object.entries(o.styles || {}).map(([l, s]) => [l, plain(s)])) })
  try { return go() } finally { Object.assign(o, was) }
}
/* Splice shows only the outline of the words, in their own colour, over the shifted copy. */
const outline = o => ({ fill: null, stroke: typeof o.fill === 'string' && o.fill ? o.fill : o.stroke })
P._renderText = function (ctx) {
  for (const [x, y, c] of copies(this)) { ctx.save(); ctx.translate(x, y); painted(this, { fill: c, stroke: null, strokeWidth: 0 }, () => draw.call(this, ctx)); ctx.restore() }
  this.effect?.name === 'splice' ? painted(this, outline(this), () => draw.call(this, ctx)) : draw.call(this, ctx)
}
P._toSVG = function () {
  const under = copies(this).flatMap(([x, y, c]) => [`<g transform="translate(${x} ${y})">`, ...painted(this, { fill: c, stroke: null, strokeWidth: 0 }, () => vector.call(this)), '</g>'])
  return [...under, ...(this.effect?.name === 'splice' ? painted(this, outline(this), () => vector.call(this)) : vector.call(this))]
}
P._getSVGTextAndBg = function (...a) {
  const r = svg.apply(this, a), e = this.effect
  if (e?.name === 'background' && !this.path) r.textBgRects.unshift(...lineBoxes(this).map(b => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.r}" fill="${e.color}" fill-opacity="${e.alpha ?? 1}"/>\n`))
  return r
}
