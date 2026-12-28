/* What Tessel adds to text drawing: capitals that leave the words as typed, a background behind each line, and the splice and glitch effects. */
import { FabricText } from 'fabric'

const P = FabricText.prototype, { _splitTextIntoLines: split, _renderTextLinesBackground: behind, _renderText: draw, _getSVGTextAndBg: svg, _toSVG: vector, _measureChar: measure, _getCacheCanvasDimensions: room } = P
/* One letter stays one letter, so the cursor and per-letter styles still line up. */
const upper = t => [...t].map(c => { const u = c.toUpperCase(); return u.length === c.length ? u : c }).join('')
P._splitTextIntoLines = function (t) { return split.call(this, this.caps ? upper(t) : t) }

/* Spaced letters stand on their own, so pairs are not also pulled together. */
P._measureChar = function (c, style, before, beforeStyle) { return measure.call(this, c, style, this.charSpacing ? undefined : before, beforeStyle) }

/* Where a font's letters sit around the line they stand on, as parts of the size. */
const pen = document.createElement('canvas').getContext('2d')
const middle = (o, line) => { pen.font = o._getFontDeclaration(o.getCompleteStyleDeclaration(line, 0), true); const m = pen.measureText('H'), all = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent; return all ? (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 / parseFloat(pen.font.match(/([\d.]+)px/)[1]) : .36 }
/* One rounded box per line, as wide as its words. Sized from the letters in that line, which may differ from the rest. */
export function lineBoxes(o) {
  const { amount = .5, round = 0 } = o.effect, out = []
  let y = o._getTopOffset()
  for (let i = 0; i < o._textLines.length; i++) {
    const tall = o.getHeightOfLine(i), line = o._textLines[i]
    if (line.join('').trim()) {
      const s = Math.max(...line.map((_, c) => o.getValueOfPropertyAt(i, c, 'fontSize'))), pad = s * .8 * amount, h = s * 1.0965 + pad * 2, on = y + tall / o.lineHeight * (1 - o._fontSizeFraction)
      out.push({ x: o._getLeftOffset() + o._getLineLeftOffset(i) - pad, y: on - s * middle(o, i) - h / 2, w: o.getLineWidth(i) + s * Math.max(0, o.charSpacing) / 1000 + pad * 2, h, r: h / 2 * round })
    }
    y += tall
  }
  return out
}
/* The boxes may reach well outside the words, so the picture kept of the text needs room for them. */
P._getCacheCanvasDimensions = function () {
  const d = room.call(this)
  if (this.effect?.name === 'background') { const more = 2 * Math.max(...lineBoxes(this).map(b => Math.max(-this.width / 2 - b.x, b.x + b.w - this.width / 2, -this.height / 2 - b.y, b.y + b.h - this.height / 2)), 0); d.width += more * d.zoomX; d.height += more * d.zoomY }
  return d
}
/* When every letter has been given the same look, that is the look of the text itself. */
const LOOK = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fill', 'underline', 'linethrough']
export function settle(o) {
  const rows = o._unwrappedTextLines || [], cells = rows.flatMap((l, i) => l.map((_, c) => o.styles?.[i]?.[c]))
  if (!cells.length || !cells[0]) return false
  const same = LOOK.filter(k => cells[0][k] !== undefined && !(k === 'fill' && ['neon', 'hollow'].includes(o.effect?.name)) && cells.every(s => s?.[k] === cells[0][k]))
  if (!same.length) return false
  o.set(Object.fromEntries(same.map(k => [k, cells[0][k]]))); bare(o, same); o.initDimensions(); o.dirty = true; o.setCoords()
  return true
}
/* Takes a setting off single letters, so the one on the whole text shows. */
export function bare(o, keys) {
  if (o.styles) o.styles = Object.fromEntries(Object.entries(o.styles).map(([l, row]) => [l, Object.fromEntries(Object.entries(row).map(([c, s]) => [c, Object.fromEntries(Object.entries(s).filter(([k]) => !keys.includes(k)))]).filter(([, s]) => Object.keys(s).length))]).filter(([, r]) => Object.keys(r).length))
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
