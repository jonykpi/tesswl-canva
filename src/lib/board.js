/* A page design as a shared document. Used by the server and the editor.
   board: width, height, audio.  pages: id -> page fields, a position, and objects: id -> one entry per setting.
   Because every setting is stored on its own, two people can change different things about one item at once. */
import * as Y from 'yjs'

const newId = () => Math.random().toString(36).slice(2, 10)
const clean = v => (v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v)
const blank = () => ({ id: 'blank', duration: 5, transition: 'none', notes: '', json: { background: '#FFFFFF', objects: [] } })
export const same = (a, b) => {
  if (Object.is(a, b)) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a).filter(k => a[k] !== undefined), kb = Object.keys(b).filter(k => b[k] !== undefined)
  return ka.length === kb.length && ka.every(k => same(a[k], b[k]))
}
/* What has to be set and removed to turn a into b, or null. */
export const delta = (a, b) => {
  const set = {}, del = []
  for (const k in b) if (b[k] !== undefined && !same(a[k], b[k])) set[k] = clean(b[k])
  for (const k in a) if (a[k] !== undefined && b[k] === undefined) del.push(k)
  return del.length || Object.keys(set).length ? { set, del } : null
}
export const patched = (o, d) => { const n = { ...o, ...d.set }; for (const k of d.del) delete n[k]; return n }
const apply = (m, d) => { if (!d) return; for (const k in d.set) m.set(k, d.set[k]); for (const k of d.del) m.delete(k) }

/* Gives every page and object an id of its own. Already tidy pages come back untouched. */
const tidied = new WeakSet()
const fresh = (list, seen = new Set()) => {
  let changed = false
  const out = list.map(x => { if (typeof x.id === 'string' && x.id && !seen.has(x.id)) { seen.add(x.id); return x } changed = true; const id = newId(); seen.add(id); return { ...x, id } })
  return changed ? out : list
}
export const tidy = pages => {
  const out = fresh(pages.map(tidyPage))
  return out.every((p, i) => p === pages[i]) ? pages : out
}
const tidyPage = p => {
  if (tidied.has(p.json)) return p
  const objects = fresh(p.json?.objects?.every(o => o && typeof o === 'object') ? p.json.objects : []), json = objects === p.json?.objects ? p.json : { ...p.json, objects }
  tidied.add(json)
  return json === p.json ? p : { ...p, json }
}

const byPos = m => [...m.keys()].filter(k => m.get(k) instanceof Y.Map).map(k => [k, +m.get(k).get('pos') || 0]).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(x => x[0])
/* The longest run already in rising order, so a reorder moves as few items as it can. */
const rising = (ids, pos) => {
  const tails = [], prev = new Map()
  for (const id of ids) { let lo = 0, hi = tails.length; while (lo < hi) { const m = (lo + hi) >> 1; pos(tails[m]) < pos(id) ? lo = m + 1 : hi = m } prev.set(id, tails[lo - 1]); tails[lo] = id }
  const keep = new Set(); for (let id = tails.at(-1); id !== undefined; id = prev.get(id)) keep.add(id)
  return keep
}
/* Positions are numbers with room between them, so adding or moving one item never touches the others. */
function place(m, before, after) {
  const ids = after.filter(id => m.has(id)), was = new Set(before), pos = id => m.get(id).get('pos'), old = ids.filter(id => was.has(id) && typeof pos(id) === 'number')
  const oldSet = new Set(old), moved = !same(before.filter(id => oldSet.has(id)), old)
  const keep = moved ? rising(old, pos) : oldSet
  if (keep.size === ids.length) return
  for (let i = 0; i < ids.length; i++) {
    if (keep.has(ids[i])) continue
    let n = 1; while (i + n < ids.length && !keep.has(ids[i + n])) n++
    const lo = i ? pos(ids[i - 1]) : null
    let hi = moved && i + n < ids.length ? pos(ids[i + n]) : null
    if (!moved) for (const x of m.values()) { const v = x.get('pos'); if (typeof v === 'number' && (lo === null || v > lo) && (hi === null || v < hi)) hi = v }
    const step = lo !== null && hi !== null ? (hi - lo) / (n + 1) : 1
    if (step < 1e-9) { ids.forEach((id, k) => m.get(id).set('pos', k + 1)); return }
    for (let j = 0; j < n; j++) m.get(ids[i + j]).set('pos', lo !== null ? lo + step * (j + 1) : hi !== null ? hi - n + j : j + 1)
    i += n - 1
  }
}

const outer = json => ({ background: json.background, backgroundImage: json.backgroundImage || undefined })
/* Compares two states of a page's contents. */
export function diffJson(a, b) {
  const A = new Map(a.objects.map(o => [o.id, o])), B = new Map(b.objects.map(o => [o.id, o])), d = { outer: delta(outer(a), outer(b)), objs: new Map(), add: new Map(), remove: [], before: [...A.keys()], after: [...B.keys()] }
  for (const [id, o] of B) { const p = A.get(id); if (!p) d.add.set(id, clean(o)); else if (p !== o) { const x = delta(p, o); if (x) d.objs.set(id, x) } }
  for (const id of A.keys()) if (!B.has(id)) d.remove.push(id)
  return d.outer || d.objs.size || d.add.size || d.remove.length || !same(d.before, d.after) ? d : null
}
const mapOf = ({ id: _, pos: __, ...o }) => new Y.Map(Object.entries(clean(o)))
function writeJson(yp, d) {
  const objs = yp.get('objects')
  apply(yp, d.outer)
  for (const id of d.remove) objs.delete(id)
  for (const [id, x] of d.objs) if (objs.has(id)) apply(objs.get(id), x) // someone else may have deleted it
  for (const [id, o] of d.add) objs.set(id, mapOf(o))
  place(objs, d.before, d.after)
}
function putPage(pages, { id, json, ...rest }) {
  const yp = mapOf({ ...rest, ...outer(json) })
  pages.set(id, yp); yp.set('objects', new Y.Map())
  writeJson(yp, diffJson({ objects: [], background: json.background, backgroundImage: json.backgroundImage }, json) || { objs: [], add: [], remove: [], before: [], after: [] })
}
const fields = ({ id: _, json: __, ...f }) => f

export const maps = y => ({ board: y.getMap('board'), pages: y.getMap('pages') })
export function readPage(y, id) {
  const yp = y.getMap('pages').get(id), page = { id }, objs = yp.get('objects')
  yp.forEach((v, k) => { if (!['pos', 'objects', 'background', 'backgroundImage'].includes(k)) page[k] = v })
  const objects = objs instanceof Y.Map ? byPos(objs).map(k => { const { pos: _, ...o } = objs.get(k).toJSON(); return { ...o, id: k } }).filter(o => typeof o.type === 'string') : []
  page.json = { background: yp.get('background') || '#FFFFFF', objects, ...(yp.get('backgroundImage') && { backgroundImage: yp.get('backgroundImage') }) }
  tidied.add(page.json)
  return page
}
/* `cache` holds pages that have not changed, so they keep their identity. */
export function readBoard(y, cache = new Map()) {
  const { board, pages } = maps(y), size = v => (v > 0 && v <= 10000 ? v : 1080)
  const list = byPos(pages).map(id => { if (!cache.has(id)) cache.set(id, readPage(y, id)); return cache.get(id) })
  // Two people can each delete one of the last two pages at the same moment.
  return { width: size(board.get('width')), height: size(board.get('height')), pages: list.length ? list : [blank()], audio: board.get('audio') || null }
}
export function writeBoard(y, a, b, origin) {
  y.transact(() => {
    const { board, pages } = maps(y), A = new Map(a.pages.map(p => [p.id, p])), B = new Set(b.pages.map(p => p.id))
    for (const k of ['width', 'height', 'audio']) if (!same(a[k] ?? null, b[k] ?? null)) board.set(k, clean(b[k] ?? null))
    for (const id of A.keys()) if (!B.has(id)) pages.delete(id)
    for (const p of b.pages) {
      const q = A.get(p.id), yp = pages.get(p.id)
      if (!q) putPage(pages, p)
      else if (p !== q && yp) { apply(yp, delta(fields(q), fields(p))); const d = p.json !== q.json && diffJson(q.json, p.json); if (d) writeJson(yp, d) }
    }
    if (!pages.size) putPage(pages, b.pages[0])
    place(pages, [...A.keys()], b.pages.map(p => p.id))
  }, origin)
}
/* Writes changes made to one page. */
export function writePage(y, page, d, origin) {
  y.transact(() => { const { pages } = maps(y); if (!pages.size) { putPage(pages, page); place(pages, [], [page.id]) } if (pages.has(page.id)) writeJson(pages.get(page.id), d) }, origin)
}
export function seed(y, doc) {
  writeBoard(y, { pages: [] }, { width: doc.width, height: doc.height, audio: doc.audio, pages: tidy(doc.pages) })
}
/* Undo that only takes back this person's own changes. Call stopCapturing() to begin a new step. */
export const ownUndo = (y, origin) => { const m = maps(y); return new Y.UndoManager([m.board, m.pages], { trackedOrigins: new Set([origin]), captureTimeout: Infinity }) }
