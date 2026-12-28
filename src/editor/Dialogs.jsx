import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X, Play, Pause, NotebookText, Maximize } from 'lucide-react'
import { useApp } from '../app-context.js'
import { api, upload } from '../api.js'
import { SIZES } from '../lib/catalog.js'
import { Player } from '../lib/render.js'
import { exportDesign, videoType } from '../lib/exporters.js'
import { resizeDoc } from '../lib/studio.js'
import { Field, Modal, Slider } from '../ui.jsx'

export function Download({ doc, title, onClose }) {
  const { say } = useApp(), [f, setF] = useState('png'), [scale, setScale] = useState(1), [quality, setQ] = useState(90), [transparent, setT] = useState(false), [range, setRange] = useState(''), [p, setP] = useState(null), ctl = useRef()
  const max = Math.max(1, Math.min(4, Math.floor(8000 / Math.max(doc.width, doc.height)))), secs = doc.pages.reduce((a, x) => a + (x.duration || 5), 0)
  useEffect(() => () => ctl.current?.abort(), [])
  const pages = () => { if (!range.trim()) return doc.pages.map((_, i) => i); const s = new Set(); for (const x of range.split(',')) { const m = x.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/); if (!m) return []; for (let i = +m[1]; i <= Math.min(+(m[2] || m[1]), doc.pages.length); i++) if (i > 0) s.add(i - 1) } return [...s].sort((a, b) => a - b) }
  const go = async () => {
    const list = pages()
    if (!list.length) return say('Check the page numbers. Use a form like 1-3, 5.', true)
    ctl.current = new AbortController(); setP(0)
    try { await exportDesign(doc, title, { format: f, scale, quality: quality / 100, transparent, pages: list }, setP, ctl.current.signal); say('Download ready'); onClose() } catch (e) { setP(null); if (e.name !== 'AbortError') say(e) }
  }
  return <Modal title="Download" onClose={onClose}>
    <Field label="File type"><select value={f} onChange={e => setF(e.target.value)}><option value="png">PNG, sharp images</option><option value="jpg">JPG, smaller images</option><option value="pdf">PDF, for documents and printing</option><option value="svg">SVG, editable vector</option><option value="video">{videoType()?.includes('mp4') ? 'MP4' : 'WebM'} video, with motion and sound</option><option value="gif">GIF, short loop without sound</option></select></Field>
    {['png', 'jpg', 'pdf'].includes(f) && <Slider label={`Size: ${doc.width * scale} × ${doc.height * scale} px`} min={1} max={max} value={scale} onChange={setScale} />}
    {['jpg', 'pdf'].includes(f) && <Slider label="Quality" min={30} value={quality} onChange={setQ} />}
    {f === 'png' && <label className="check"><input type="checkbox" checked={transparent} onChange={e => setT(e.target.checked)} />Transparent background</label>}
    {doc.pages.length > 1 && <Field label="Pages (leave empty for all)"><input value={range} onChange={e => setRange(e.target.value)} placeholder="1-3, 5" /></Field>}
    {f === 'video' && <p className="hint">Recording runs in real time, about {Math.ceil(secs)} seconds for the whole design. Keep this tab in front while it records.</p>}
    {p !== null && <progress value={p} aria-label="Progress" />}
    <div className="row end">{p !== null && <button className="btn" onClick={() => ctl.current.abort()}>Stop</button>}<button className="btn main" disabled={p !== null} onClick={go}>{p !== null ? 'Preparing' : 'Download'}</button></div></Modal>
}
export function Share({ id, onClose, noun = 'design' }) {
  const { say } = useApp(), [links, setLinks] = useState(null)
  const get = () => api.get(`/designs/${id}/shares`).then(l => setLinks(Object.fromEntries(l.map(x => [x.role, x.token])))).catch(say)
  useEffect(() => { get() }, [])
  return <Modal title="Share" onClose={onClose}>{links && [['view', 'View link', noun === 'design' ? 'Anyone with the link can see it and present it. No account needed.' : 'Anyone with the link can read it. No account needed.'], ['edit', 'Edit link', noun === 'document' ? 'People log in and write in this same document. Everyone sees changes as they happen.' : 'People log in and work on this same design together. Everyone sees changes as they happen.'], ['template', 'Template link', 'Each person gets their own copy to change.']].map(([r, n, d]) => <div key={r} className="share"><div><b>{n}</b><small>{d}</small></div>
    {links[r] ? <div className="row"><input readOnly aria-label={n} value={`${location.origin}/s/${links[r]}`} onFocus={e => e.target.select()} /><button className="btn" onClick={() => navigator.clipboard.writeText(`${location.origin}/s/${links[r]}`).then(() => say('Link copied'), () => say('Select the link and copy it by hand.', true))}>Copy</button><button className="btn" onClick={() => api.del(`/designs/${id}/shares/${r}`).then(get).catch(say)}>Turn off</button></div> : <button className="btn" onClick={() => api.post(`/designs/${id}/shares`, { role: r }).then(get).catch(say)}>Create link</button>}</div>)}</Modal>
}
export function Resize({ s, title, onClose }) {
  const { say } = useApp(), [w, setW] = useState(s.width), [h, setH] = useState(s.height), ok = w >= 40 && h >= 40 && w <= 8000 && h <= 8000
  const copy = async () => { try { s.flush(); const { id } = await api.post('/designs', { title: `${title} ${w}×${h}`, doc: resizeDoc(s.doc, w, h) }); say('Resized copy made. It is in your designs.'); onClose(id) } catch (e) { say(e) } }
  return <Modal title="Resize" onClose={() => onClose()} wide><div className="sizes">{SIZES.map(x => <button key={x.id} aria-pressed={x.w === w && x.h === h} onClick={() => { setW(x.w); setH(x.h) }}><b>{x.name}</b><small>{x.w} × {x.h}</small></button>)}</div>
    <div className="row"><Field label="Width, px"><input type="number" value={w} onChange={e => setW(+e.target.value)} /></Field><Field label="Height, px"><input type="number" value={h} onChange={e => setH(+e.target.value)} /></Field></div>
    <p className="hint">Everything is scaled to fit the new shape. You may want to move a few things afterwards.</p>
    <div className="row end"><button className="btn" disabled={!ok} onClick={copy}>Make a resized copy</button><button className="btn main" disabled={!ok} onClick={() => { s.resize(w, h); onClose() }}>Resize this design</button></div></Modal>
}
export function History({ id, s, save, onClose }) {
  const { say } = useApp(), [list, setList] = useState(null), get = () => api.get(`/designs/${id}/versions`).then(setList).catch(say)
  useEffect(() => { get() }, [])
  return <Modal title="Version history" onClose={onClose}><form className="row" onSubmit={async e => { e.preventDefault(); const f = e.target; try { await save(); await api.post(`/designs/${id}/versions`, { label: f.label.value }); f.reset(); get() } catch (x) { say(x) } }}><Field label="Name the current version"><input name="label" required maxLength={100} /></Field><button className="btn main">Save version</button></form>
    <p className="hint">Tessel also keeps a version about every 10 minutes while you work.</p>
    {list?.length === 0 && <p className="empty">No versions yet.</p>}<ul className="versions">{list?.map(v => <li key={v.id}><span><b>{v.label || 'Automatic'}</b><small>{new Date(v.created).toLocaleString()}</small></span><button className="btn" onClick={() => api.get(`/designs/${id}/versions/${v.id}`).then(d => s.replaceDoc(d)).then(() => { say('Version restored. Undo brings back what you had.'); onClose() }).catch(say)}>Restore</button></li>)}</ul></Modal>
}
export function Shortcuts({ onClose }) {
  return <Modal title="Keyboard shortcuts" onClose={onClose}><dl className="keys">{[['T, R, C, L', 'Add text, square, circle, line'], ['Ctrl Z, Ctrl Y', 'Undo, redo'], ['Ctrl C, X, V, D', 'Copy, cut, paste, duplicate'], ['Ctrl G, Ctrl Shift G', 'Group, ungroup'], ['Ctrl A', 'Select everything'], ['[ and ]', 'Send backward, bring forward'], ['Arrows', 'Move by 1, or 10 with Shift'], ['Page Up, Page Down', 'Previous or next page'], ['Ctrl + and −, Ctrl 0', 'Zoom, fit to screen'], ['Hold Ctrl while dragging', 'Turn off snapping'], ['Delete', 'Remove'], ['Space', 'Play or pause the video timeline'], ['S', 'Split the clip at the red line']].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Modal>
}
export function CropDialog({ s, onClose }) {
  const o = s.active, src = useRef(o.getSrc()), box = useRef(), [size, setSize] = useState(null), [r, setR] = useState(null), d = useRef()
  const ready = e => { const { naturalWidth: w, naturalHeight: h } = e.target; setSize([w, h]); setR({ x: o.cropX / w, y: o.cropY / h, w: o.width / w, h: o.height / h }) }
  const down = (e, k) => { e.preventDefault(); e.stopPropagation(); const b = box.current.getBoundingClientRect(); d.current = { k, x: e.clientX, y: e.clientY, r, b }; box.current.setPointerCapture(e.pointerId) }
  const move = e => {
    if (!d.current) return
    const { k, r: a, b } = d.current, dx = (e.clientX - d.current.x) / b.width, dy = (e.clientY - d.current.y) / b.height, n = { ...a }, cl = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
    if (k === 'm') { n.x = cl(a.x + dx, 0, 1 - a.w); n.y = cl(a.y + dy, 0, 1 - a.h) }
    if (k.includes('e')) n.w = cl(a.w + dx, .03, 1 - a.x)
    if (k.includes('s')) n.h = cl(a.h + dy, .03, 1 - a.y)
    if (k.includes('w')) { n.x = cl(a.x + dx, 0, a.x + a.w - .03); n.w = a.w + a.x - n.x }
    if (k.includes('n')) { n.y = cl(a.y + dy, 0, a.y + a.h - .03); n.h = a.h + a.y - n.y }
    setR(n)
  }
  const ratio = q => { const [w, h] = size, a = q * h / w; const nw = Math.min(1, a), nh = nw / a; setR({ x: (1 - nw) / 2, y: (1 - nh) / 2, w: nw, h: nh }) }
  const done = () => { const c = o.getCenterPoint(); o.set({ cropX: r.x * size[0], cropY: r.y * size[1], width: r.w * size[0], height: r.h * size[1] }); o.setPositionByOrigin(c, 'center', 'center'); o.dirty = true; o.setCoords(); s.canvas.requestRenderAll(); s.commit(); onClose() }
  return <Modal title="Crop" onClose={onClose} wide><div className="crop"><div ref={box} onPointerMove={move} onPointerUp={() => { d.current = null }}><img src={src.current} alt="" onLoad={ready} draggable={false} />{r && <div className="cropbox" style={{ left: r.x * 100 + '%', top: r.y * 100 + '%', width: r.w * 100 + '%', height: r.h * 100 + '%' }} onPointerDown={e => down(e, 'm')}>{['nw', 'ne', 'sw', 'se'].map(k => <i key={k} className={k} onPointerDown={e => down(e, k)} />)}</div>}</div></div>
    <div className="row between"><div className="tabs small">{[['Square', 1], ['4:5', .8], ['16:9', 16 / 9], ['9:16', 9 / 16]].map(([n, q]) => <button key={n} disabled={!size} onClick={() => ratio(q)}>{n}</button>)}<button disabled={!size} onClick={() => setR({ x: 0, y: 0, w: 1, h: 1 })}>Whole image</button></div><button className="btn main" disabled={!r} onClick={done}>Crop</button></div></Modal>
}
/* Removes a plain backdrop by spreading inward from the edges. It is colour-based, not AI, so busy photos will not work well. */
async function cutOut(o, area) {
  const im = new Image(); im.src = o.getSrc(); await im.decode()
  const [ax, ay, aw, ah] = area || [0, 0, im.width, im.height], k = Math.min(1, 1600 / Math.max(aw, ah)), w = Math.round(aw * k), h = Math.round(ah * k), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d', { willReadFrequently: true })
  x.drawImage(im, ax, ay, aw, ah, 0, 0, w, h)
  const id = x.getImageData(0, 0, w, h), p = id.data, seen = new Uint8Array(w * h), q = new Int32Array(w * h); let head = 0, tail = 0
  // Median edge colour is the backdrop.
  const edge = []; for (let i = 0; i < w; i++) edge.push(i, (h - 1) * w + i); for (let i = 0; i < h; i++) edge.push(i * w, i * w + w - 1)
  const med = n => edge.map(e => p[e * 4 + n]).sort((a, b) => a - b)[edge.length >> 1], bg = [med(0), med(1), med(2)]
  const dist = i => Math.hypot(p[i * 4] - bg[0], p[i * 4 + 1] - bg[1], p[i * 4 + 2] - bg[2]), T = 58, visit = i => { if (!seen[i] && (p[i * 4 + 3] < 10 || dist(i) < T)) { seen[i] = 1; q[tail++] = i } }
  edge.forEach(visit)
  while (head < tail) { const i = q[head++], X = i % w; if (X) visit(i - 1); if (X < w - 1) visit(i + 1); if (i >= w) visit(i - w); if (i < w * (h - 1)) visit(i + w) }
  if (tail < w * h * .02) throw new Error('No plain background was found around this picture. This tool works on photos with an even backdrop.')
  if (tail > w * h * .985) throw new Error('The subject is too close in colour to the background to separate.')
  for (let i = 0; i < w * h; i++) if (seen[i]) p[i * 4 + 3] = 0; else { const X = i % w; if ((X && seen[i - 1]) || (X < w - 1 && seen[i + 1]) || seen[i - w] || seen[i + w]) p[i * 4 + 3] = Math.min(p[i * 4 + 3], 120 + dist(i)) }
  x.putImageData(id, 0, 0)
  return { c, w, h, k, seen, p, bg }
}
export async function removeBackground(o) {
  const { c } = await cutOut(o)
  const blob = await new Promise(r => c.toBlob(r, 'image/png'))
  return upload(new File([blob], (o.name || 'Image') + ' cut out.png', { type: 'image/png' }))
}

/* Separates things that do not touch each other on a plain backdrop. Overlapping things stay together. */
export async function splitLayers(s, o) {
  const { c, w, h, k, seen, p, bg } = await cutOut(o, [o.cropX, o.cropY, o.width, o.height])
  const tag = new Int32Array(w * h), q = new Int32Array(w * h), parts = [null]
  for (let st = 0; st < w * h; st++) {
    if (seen[st] || tag[st]) continue
    const n = parts.length, b = { n, area: 0, x0: w, y0: h, x1: 0, y1: 0 }; let head = 0, tail = 0
    tag[st] = n; q[tail++] = st
    while (head < tail) {
      const i = q[head++], X = i % w, Y = (i / w) | 0
      b.area++; b.x0 = Math.min(b.x0, X); b.x1 = Math.max(b.x1, X); b.y0 = Math.min(b.y0, Y); b.y1 = Math.max(b.y1, Y)
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = i + dy * w + dx; if (X + dx >= 0 && X + dx < w && j >= 0 && j < w * h && !seen[j] && !tag[j]) { tag[j] = n; q[tail++] = j } }
    }
    parts.push(b)
  }
  const sorted = parts.slice(1).sort((a, b) => b.area - a.area), big = sorted.filter(b => b.area > w * h * .0015).slice(0, 14), rest = sorted.filter(b => !big.includes(b))
  if (big.length < 2) throw new Error('Only one separate item was found, so there is nothing to split. This works when items sit apart on a plain background.')
  // Small specks share one layer, so nothing in the picture is lost.
  const jobs = big.map(b => ({ ...b, ids: new Set([b.n]) }))
  if (rest.length) jobs.push({ ids: new Set(rest.map(b => b.n)), x0: Math.min(...rest.map(b => b.x0)), y0: Math.min(...rest.map(b => b.y0)), x1: Math.max(...rest.map(b => b.x1)), y1: Math.max(...rest.map(b => b.y1)), small: true })
  const out = []
  for (const [i, b] of jobs.entries()) {
    const W = b.x1 - b.x0 + 1, H = b.y1 - b.y0 + 1, d = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = d.getContext('2d'), px = g.createImageData(W, H)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = (y + b.y0) * w + x + b.x0; if (b.ids.has(tag[a])) for (let z = 0; z < 4; z++) px.data[(y * W + x) * 4 + z] = p[a * 4 + z] }
    g.putImageData(px, 0, 0)
    const blob = await new Promise(r => d.toBlob(r, 'image/png')), name = b.small ? 'Small pieces' : 'Piece ' + (i + 1)
    out.push({ up: await upload(new File([blob], name + '.png', { type: 'image/png' })), name, cx: (b.x0 + W / 2) / k - o.width / 2, cy: (b.y0 + H / 2) / k - o.height / 2 })
  }
  await s.replaceWithPieces(o, out, 1 / k, `rgb(${bg.join(',')})`)
  return out
}

export function Present({ doc: whole, start: from = 0, onClose }) {
  const [doc] = useState(() => ({ ...whole, pages: whole.pages.filter((p, i) => !p.hidden || i === from) })), start = Math.max(0, doc.pages.indexOf(whole.pages[from]))
  const { say } = useApp(), root = useRef(), cv = useRef(), st = useRef({ i: start, prev: -1, t0: 0 }), [i, setI] = useState(start), [auto, setAuto] = useState(false), [notes, setNotes] = useState(false), [secs, setSecs] = useState(0), autoRef = useRef(false), pl = useRef(), audio = useRef()
  autoRef.current = auto
  const go = n => { const c = st.current; if (!pl.current || n < 0 || n >= doc.pages.length || n === c.i) return; st.current = { prev: c.i, i: n, t0: performance.now() }; pl.current.enter(n); setI(n) }
  useEffect(() => {
    let raf, dead, t = Date.now()
    const clock = setInterval(() => setSecs(Math.floor((Date.now() - t) / 1000)), 1000)
    root.current.focus()
    root.current.requestFullscreen?.().catch(() => {})
    Player.create(doc).then(p => {
      if (dead) return p.dispose()
      pl.current = p; cv.current.width = p.w; cv.current.height = p.h
      const ctx = cv.current.getContext('2d'); st.current.t0 = performance.now(); p.enter(st.current.i)
      if (doc.audio?.url) { const a = audio.current = new Audio(doc.audio.url); a.loop = true; a.volume = doc.audio.volume ?? 1; a.play().catch(() => {}) }
      const tick = () => { const c = st.current, tt = (performance.now() - c.t0) / 1000; p.draw(ctx, c.i, tt, c.prev); if (autoRef.current && tt >= p.pages[c.i].duration) c.i < doc.pages.length - 1 ? go(c.i + 1) : setAuto(false); raf = requestAnimationFrame(tick) }
      tick()
    }).catch(e => { say(e); onClose() })
    const fs = () => { if (!document.fullscreenElement) onClose() }
    document.addEventListener('fullscreenchange', fs)
    return () => { dead = true; cancelAnimationFrame(raf); clearInterval(clock); pl.current?.dispose(); audio.current?.pause(); document.removeEventListener('fullscreenchange', fs); if (document.fullscreenElement) document.exitFullscreen() }
  }, [])
  const key = e => { e.stopPropagation(); if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter'].includes(e.key) && e.target.tagName !== 'BUTTON') { e.preventDefault(); go(st.current.i + 1) } if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) go(st.current.i - 1); if (e.key === 'Escape') onClose(); if (e.key === 'n') setNotes(v => !v) }
  return <div className="present" ref={root} tabIndex={-1} onKeyDown={key} role="dialog" aria-label="Presentation"><canvas ref={cv} onClick={() => go(st.current.i + 1)} aria-label={`Page ${i + 1}`} />
    {notes && <div className="pnotes">{doc.pages[i].notes || 'No notes on this page.'}</div>}
    <div className="pbar"><button className="icon" onClick={() => go(i - 1)} disabled={!i} aria-label="Previous page"><ChevronLeft /></button><span>{i + 1} / {doc.pages.length}</span><button className="icon" onClick={() => go(i + 1)} disabled={i === doc.pages.length - 1} aria-label="Next page"><ChevronRight /></button><button className="icon" onClick={() => setAuto(!auto)} aria-label={auto ? 'Pause' : 'Play automatically'}>{auto ? <Pause size={18} /> : <Play size={18} />}</button><button className="icon" aria-pressed={notes} onClick={() => setNotes(!notes)} aria-label="Notes"><NotebookText size={18} /></button><span>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</span><button className="icon" onClick={() => root.current.requestFullscreen?.().catch(() => {})} aria-label="Full screen"><Maximize size={17} /></button><button className="icon" onClick={onClose} aria-label="Stop presenting"><X size={18} /></button></div></div>
}
