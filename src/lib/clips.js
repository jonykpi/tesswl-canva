/* Timing for video clips on a page. All times are in seconds.
   clipStart: when it appears on the page. clipIn, clipOut: which part of the file plays. clipSpeed: 2 is twice as fast.
   A clip with no clipOut comes from an older design: it repeats until the page ends. */
export const CLIP = ['clipStart', 'clipIn', 'clipOut', 'clipSpeed'], SHORTEST = .1, LONGEST = 600, SPEEDS = [.25, .5, .75, 1, 1.25, 1.5, 2, 3, 4]
const ms = n => Math.round(n * 1000) / 1000, clamp = (n, a, b) => Math.min(b, Math.max(a, n))

export function span(o, len, page = 5) {
  const start = o.clipStart || 0, from = o.clipIn || 0, speed = o.clipSpeed || 1, loops = !(o.clipOut > from)
  const to = loops ? len : Math.min(o.clipOut, len || o.clipOut)
  return { start, from, to, speed, loops, end: loops ? Math.max(page, start + SHORTEST) : ms(start + (to - from) / speed) }
}
/* The moment in the file that shows at page time t, or null when the clip is not on screen. */
export function sourceAt(o, len, page, t) {
  const c = span(o, len, page)
  if (t < c.start - 1e-6 || t >= c.end - 1e-6) return null
  const at = c.from + (t - c.start) * c.speed
  return c.loops ? (len > 0 ? at % len : 0) : clamp(at, c.from, Math.max(c.from, c.to - .001))
}
/* A clip from an older design gets a fixed length before it is changed. */
export const fixed = (o, len, page) => { const c = span(o, len, page); return { clipStart: c.start, clipIn: c.from, clipOut: ms(c.loops ? Math.min(len, c.from + (c.end - c.start) * c.speed) : c.to), clipSpeed: c.speed } }
export function trimStart(p, t) {
  const from = clamp(p.clipIn + (t - p.clipStart) * p.clipSpeed, Math.max(0, p.clipIn - p.clipStart * p.clipSpeed), p.clipOut - SHORTEST * p.clipSpeed)
  return { ...p, clipIn: ms(from), clipStart: ms(p.clipStart + (from - p.clipIn) / p.clipSpeed) }
}
export const trimEnd = (p, t, len) => ({ ...p, clipOut: ms(clamp(p.clipIn + (t - p.clipStart) * p.clipSpeed, p.clipIn + SHORTEST * p.clipSpeed, len)) })
export const moveTo = (p, t) => ({ ...p, clipStart: ms(clamp(t, 0, LONGEST - SHORTEST)) })
/* Two halves that play exactly like the whole, or null if the cut is too close to an edge. */
export function cutAt(p, t) {
  const at = p.clipIn + (t - p.clipStart) * p.clipSpeed, min = SHORTEST * p.clipSpeed
  return at < p.clipIn + min || at > p.clipOut - min ? null : [{ ...p, clipOut: ms(at) }, { ...p, clipIn: ms(at), clipStart: ms(t) }]
}
/* How far each clip moves left so there is never a moment with no clip. Clips that overlap stay together. */
export function gaps(spans) {
  let end = 0, shift = 0
  const moved = [...spans].sort((a, b) => a.start - b.start).map(c => { if (c.start > end + .001) { shift += c.start - end; end = c.start } end = Math.max(end, c.end); return [c.id, ms(c.start - shift)] })
  return { starts: new Map(moved), end: ms(end - shift), any: shift > .001 }
}
/* Rows for the timeline: clips share a row unless they overlap. */
export function rows(spans) {
  const ends = [], out = new Map()
  for (const c of [...spans].sort((a, b) => a.start - b.start)) { let r = ends.findIndex(e => e <= c.start + .001); if (r < 0) r = ends.length; ends[r] = c.end; out.set(c.id, r) }
  return { of: out, count: Math.max(1, ends.length) }
}
