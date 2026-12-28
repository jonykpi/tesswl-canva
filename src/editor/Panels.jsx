import { useEffect, useState } from 'react'
import { Eye, EyeOff, Lock, Unlock, ArrowUp, ArrowDown, ArrowLeft, ExternalLink, Type, Square, Circle, Minus, StickyNote, Table2, Upload, Trash2, Check, RotateCcw, Pen, Highlighter, Eraser, MousePointer2, Music } from 'lucide-react'
import { useApp } from '../app-context.js'
import { api, upload } from '../api.js'
import { SHAPES, GRAPHICS, FRAMES, GRIDS, TEMPLATES, TEXT_COMBOS, PALETTES } from '../lib/catalog.js'
import { TemplateThumb } from '../home/parts.jsx'
import { resizeDoc, isText, isImage } from '../lib/studio.js'
import { VideoClip } from '../lib/render.js'
import { Color, Field, Slider } from '../ui.jsx'

const drag = data => ({ draggable: true, onDragStart: e => e.dataTransfer.setData('application/x-tessel', JSON.stringify(data)) })
const Glyph = ({ d, fill = 'currentColor' }) => <svg viewBox="-2 -2 104 104"><path d={d} fill={fill} fillRule="nonzero" /></svg>
export const parseCsv = t => {
  const rows = [[]]; let cur = '', q = false
  const sep = (t.split('\n')[0].match(/\t/g) || []).length ? '\t' : ','
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) { if (c === '"' && t[i + 1] === '"') { cur += '"'; i++ } else if (c === '"') q = false; else cur += c } else if (c === '"' && !cur) q = true
    else if (c === sep) { rows.at(-1).push(cur.trim()); cur = '' } else if (c === '\n') { rows.at(-1).push(cur.trim()); cur = ''; rows.push([]) } else if (c !== '\r') cur += c
  }
  rows.at(-1).push(cur.trim())
  return rows.filter(r => r.some(Boolean))
}

export function TemplatesPanel({ s }) {
  const [q, setQ] = useState(''), use = (t, all) => {
    const d = resizeDoc(t.make(), s.width, s.height)
    all ? s.replaceDoc({ ...d, audio: s.audio }) : s.setPageJson(d.pages[0].json)
  }
  const list = TEMPLATES.filter(t => `${t.name} ${t.tags} ${t.sizeName}`.toLowerCase().includes(q.toLowerCase()))
  return <><input type="search" placeholder="Search templates" aria-label="Search templates" value={q} onChange={e => setQ(e.target.value)} /><p className="hint">A template replaces this page and is fitted to your page size. Undo brings the page back.</p>
    <div className="two">{list.map(t => <div key={t.name} className="tpl"><button onClick={() => use(t)} title={t.name}><TemplateThumb t={t} /></button>{t.make().pages.length > 1 && <button className="link" onClick={() => use(t, true)}>Use all {t.make().pages.length} pages</button>}</div>)}</div></>
}
const CATS = [['Shapes', 'a', '#ff5a36', 'M8 40h30v30H8zM52 10l28 30H24z'], ['Lines', 'l', '#14241f', 'M8 70L70 12M46 12h24v24'], ['Graphics', 'g', '#7a9e3b', 'M40 6l9 22 24 2-18 16 6 24-21-13-21 13 6-24L7 30l24-2z'], ['Photo frames', 'f', '#8cc7ff', 'M12 72V36a28 28 0 0 1 56 0v36z'], ['Photo grids', 'r', '#ffc23d', 'M8 8h28v64H8zM44 8h28v28H44zM44 44h28v28H44z'], ['Charts', 'c', '#ff5a36', 'M10 72V40h16v32zM32 72V12h16v60zM54 72V28h16v44z'], ['Tables', 't', '#14241f', 'M8 10h64v16H8zM8 32h28v16H8zM44 32h28v16H44zM8 54h28v16H8zM44 54h28v16H44z'], ['Codes', 'q', '#7a9e3b', 'M8 8h26v26H8zM46 8h26v26H46zM8 46h26v26H8zM46 46h12v12H46zM60 60h12v12H60z'], ['Photos', 'image', '#8cc7ff', 'M6 66l22-34 16 22 10-12 20 24zM50 20a8 8 0 1 0 16 0a8 8 0 1 0-16 0'], ['Videos', 'video', '#ffc23d', 'M20 10l48 30-48 30z'], ['Sounds', 'audio', '#f3b8c4', 'M30 60V14l40-6v44a11 9 0 1 1-8-8V20l-24 4v36a11 9 0 1 1-8-8z']]
export function ElementsPanel({ s, toUploads }) {
  const [q, setQ] = useState(''), [cat, setCat] = useState(''), m = n => (cat ? true : n.toLowerCase().includes(q.toLowerCase())), show = c => (cat ? cat === c : !!q), colors = PALETTES[0]
  const Set = ({ title, items, kind }) => { const e = Object.entries(items).filter(([n]) => m(n)); return e.length ? <><h3>{title}</h3><div className="four">{e.map(([n, d]) => <button key={n} title={n} aria-label={'Add ' + n} {...drag({ kind, n })} onClick={() => (kind === 'frame' ? s.addFrame(n) : s.addShape(n))}><Glyph d={d} /></button>)}</div></> : null }
  const w = (n, meta, art) => m(n) && <button key={n} onClick={() => s.addWidget(meta)}><svg viewBox="0 0 40 30">{art}</svg>{n}</button>
  const chart = c => ({ kind: 'chart', chart: c, colors: [colors[1], colors[2], colors[0], '#8CC7FF', '#7A9E3B'], rows: [['Mon', 12], ['Tue', 19], ['Wed', 8], ['Thu', 24]] })
  return <>{cat ? <button className="back" onClick={() => setCat('')}><ArrowLeft size={18} />{cat}</button> : <input type="search" placeholder="Search elements" aria-label="Search elements" value={q} onChange={e => setQ(e.target.value)} />}
    {!cat && !q && <><h3>Quick picks</h3><div className="four">{Object.entries(SHAPES).slice(0, 4).map(([n, d]) => <button key={n} title={n} aria-label={'Add ' + n} {...drag({ kind: 'shape', n })} onClick={() => s.addShape(n)}><Glyph d={d} /></button>)}{Object.entries(GRAPHICS).slice(0, 4).map(([n, d]) => <button key={n} title={n} aria-label={'Add ' + n} {...drag({ kind: 'shape', n })} onClick={() => s.addShape(n)}><Glyph d={d} /></button>)}</div>
      <h3>Browse by kind</h3><div className="ecats">{CATS.map(([n, k, c, d]) => <button key={n} onClick={() => (['image', 'video', 'audio'].includes(k) ? toUploads(k) : setCat(n))}><span><svg viewBox="0 0 80 80" style={{ color: c }}><path d={d} fill={k === 'l' ? 'none' : 'currentColor'} stroke={k === 'l' ? 'currentColor' : 'none'} strokeWidth="9" /></svg></span>{n}</button>)}</div></>}
    {show('Shapes') && <Set title="Shapes" items={SHAPES} kind="shape" />}
    {show('Lines') && m('lines arrows') && <><h3>Lines</h3><div className="four">{[['line', 'M0 50H100'], ['dash', 'M0 50H22M38 50H62M78 50H100'], ['arrow', 'M0 50H98M75 28L98 50L75 72'], ['arrow2', 'M2 50H98M75 28L98 50L75 72M25 28L2 50L25 72']].map(([k, d]) => <button key={k} onClick={() => s.addLine(k)} aria-label={'Add ' + k}><svg viewBox="-4 0 108 100"><path d={d} fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" /></svg></button>)}</div></>}
    {show('Graphics') && <Set title="Graphics" items={GRAPHICS} kind="shape" />}{show('Photo frames') && <Set title="Photo frames" items={FRAMES} kind="frame" />}
    {show('Photo grids') && m('photo grids') && <><h3>Photo grids</h3><div className="four">{GRIDS.map((g, i) => <button key={i} onClick={() => s.addGrid(g)} aria-label={`Add grid with ${g.length} photos`}><svg viewBox="0 0 100 100">{g.map((c, j) => <rect key={j} x={c[0] * 100 + 3} y={c[1] * 100 + 3} width={c[2] * 100 - 6} height={c[3] * 100 - 6} fill="currentColor" />)}</svg></button>)}</div><p className="hint">Select a frame, then click a photo in Uploads to fill it.</p></>}
    <div className="wid">
      {show('Charts') && <>{w('Bar chart', chart('bar'), <path d="M4 26V14h7v12zM16 26V6h7v20zM28 26V18h7v8z" />)}{w('Line chart', chart('line'), <path d="M3 24L14 12L24 18L37 4" fill="none" stroke="currentColor" strokeWidth="3" />)}{w('Area chart', chart('area'), <path d="M3 26V18L14 9L24 15L37 4V26z" />)}{w('Pie chart', chart('pie'), <path d="M20 15V2A13 13 0 1 1 8 20z" />)}{w('Donut chart', chart('donut'), <circle cx="20" cy="15" r="9" fill="none" stroke="currentColor" strokeWidth="6" />)}</>}
      {show('Tables') && w('Table', { kind: 'table', cells: [['Item', 'Size', 'Price'], ['Small', '20 cm', '8.00'], ['Large', '35 cm', '14.00']] }, <path d="M4 4h32v22H4zM4 11h32M4 18h32M15 4v22M26 4v22" fill="none" stroke="currentColor" strokeWidth="2" />)}{show('Codes') && w('QR code', { kind: 'qr', text: 'https://example.com' }, <path d="M8 3h9v9H8zM22 3h9v9h-9zM8 17h9v9H8zM22 17h4v4h-4zM27 22h4v4h-4z" />)}</div></>
}
export function TextPanel({ s }) {
  const { user } = useApp(), h = user.brand.heading || 'Bricolage Grotesque', b = user.brand.body || 'Figtree'
  return <><button className="addtext" style={{ fontFamily: h, fontSize: 27, fontWeight: 700 }} onClick={() => s.addText({ text: 'Add a heading', size: .1, fontFamily: h, fontWeight: 'bold' })}>Add a heading</button>
    <button className="addtext" style={{ fontFamily: h, fontSize: 20 }} onClick={() => s.addText({ text: 'Add a subheading', size: .06, fontFamily: h })}>Add a subheading</button>
    <button className="addtext" style={{ fontFamily: b, fontSize: 15 }} onClick={() => s.addText({ text: 'Add body text', size: .035, fontFamily: b })}>Add body text</button>
    <h3>Pairings</h3>{TEXT_COMBOS.map(c => <button key={c.name} className="combo" onClick={() => s.addCombo(c.items)} aria-label={'Add ' + c.name}>{c.items.map(i => <span key={i.text} style={{ fontFamily: i.fontFamily, fontWeight: i.fontWeight, fontSize: 12 + i.fontSize * 13, color: i.fill }}>{i.text}</span>)}</button>)}</>
}
export function UploadsPanel({ s, list: every, setList, addFiles, busy, kind, setKind }) {
  const { say } = useApp(), list = every.filter(u => !u.type.startsWith('font/') && u.type.startsWith(kind)), use = u => s.addMedia(u).catch(say)
  return <><label className="btn main full"><Upload size={17} />{busy ? 'Uploading' : 'Upload files'}<input type="file" hidden multiple accept="image/*,video/mp4,video/webm,audio/*" onChange={e => { addFiles([...e.target.files]); e.target.value = '' }} /></label>
    <p className="hint">Images, MP4 or WebM video, and audio. You can also drop files on the page or paste a picture.</p>
    <div className="tabs small">{[['', 'All'], ['image', 'Pictures'], ['video', 'Videos'], ['audio', 'Sounds']].map(([k, n]) => <button key={n} aria-pressed={kind === k} onClick={() => setKind(k)}>{n}</button>)}</div>
    {!list.length && <p className="empty">{every.length ? 'No files of this kind yet.' : 'Your files will show up here.'}</p>}
    <div className="two">{list.map(u => <div key={u.id} className="up"><button onClick={() => use(u)} title={u.name} {...drag({ kind: 'media', u })}>{u.type.startsWith('image') ? <img src={u.url} alt={u.name} loading="lazy" /> : u.type.startsWith('video') ? <video src={u.url} muted preload="metadata" /> : <span className="aud"><Music size={20} />{u.name}</span>}</button>
      <button className="icon x" aria-label={'Delete ' + u.name} onClick={() => api.del('/uploads/' + u.id).then(() => setList(every.filter(y => y.id !== u.id))).catch(say)}><Trash2 size={14} /></button></div>)}</div></>
}
export function DrawPanel({ s, swatches }) {
  const T = ({ on, icon: I, children, go }) => <button aria-pressed={on} onClick={go}><I size={20} />{children}</button>
  return <><div className="tools"><T on={s.mode === 'select'} icon={MousePointer2} go={() => s.setMode('select')}>Select</T><T on={s.mode === 'draw' && s.brush.kind === 'pen'} icon={Pen} go={() => s.setMode('draw', { kind: 'pen' })}>Pen</T><T on={s.mode === 'draw' && s.brush.kind === 'marker'} icon={Highlighter} go={() => s.setMode('draw', { kind: 'marker' })}>Marker</T><T on={s.mode === 'erase'} icon={Eraser} go={() => s.setMode('erase')}>Eraser</T></div>
    <h3>Colour</h3><Color value={s.brush.color} swatches={swatches} onChange={color => s.setMode(s.mode === 'draw' ? 'draw' : s.mode, { color })} /><Slider label="Thickness" min={1} max={80} value={s.brush.width} onChange={width => s.setMode(s.mode, { width })} /><p className="hint">The eraser removes whole strokes. Drag across them.</p>
    <h3>Quick add</h3><div className="tools">{[['Text', Type, () => s.addText()], ['Square', Square, () => s.addShape('Square')], ['Circle', Circle, () => s.addShape('Circle')], ['Line', Minus, () => s.addLine('line')], ['Note', StickyNote, () => s.addText({ text: 'Write a note', size: .04, backgroundColor: '#FFE08A' })], ['Table', Table2, () => s.addWidget({ kind: 'table', cells: [['Item', 'Size', 'Price'], ['Small', '20 cm', '8.00'], ['Large', '35 cm', '14.00']] })]].map(([n, I, f]) => <button key={n} onClick={() => { s.setMode('select'); f() }}><I size={20} />{n}</button>)}</div></>
}
export function BrandPanel({ s }) {
  const { user, say } = useApp(), b = user.brand
  const shuffle = p => { // map the page's most used colours onto the palette, in order
    const count = {}, go = o => { for (const k of ['fill', 'stroke']) if (/^#/.test(o[k])) count[o[k]] = (count[o[k]] || 0) + 1; o.objects?.forEach(go) }
    s.flush(); const j = s.page.json; if (/^#/.test(j.background)) count[j.background] = 1e6; j.objects.forEach(go)
    const from = Object.keys(count).sort((x, y) => count[y] - count[x]), map = Object.fromEntries(from.map((c, i) => [c, p[i % p.length]]))
    const re = o => ({ ...o, fill: map[o.fill] || o.fill, stroke: map[o.stroke] || o.stroke, ...(o.objects && { objects: o.objects.map(re) }) })
    s.setPageJson({ ...j, background: map[j.background] || j.background, objects: j.objects.map(re) })
  }
  return <><h3>Your colours</h3>{b.colors?.length ? <><div className="colors">{b.colors.map(c => <button key={c} className="sw" style={{ background: c }} aria-label={'Apply ' + c} title="Apply to selection, or to the page background" onClick={() => (s.active ? s.setFill(c) : s.background(c))} />)}</div>{b.colors.length > 2 && <button className="btn full" onClick={() => shuffle(b.colors)}>Recolour this page</button>}</> : <p className="hint">Add colours, fonts and logos on the Brand kit page.</p>}
    {(b.heading || b.body) && <><h3>Your fonts</h3>{[b.heading, b.body].filter(Boolean).map((f, i) => <button key={i} className="addtext" style={{ fontFamily: f, fontSize: 19 }} onClick={() => (s.selected.some(isText) ? s.setFont(f) : s.addText({ fontFamily: f }))}>{f}</button>)}</>}
    {b.logos?.length > 0 && <><h3>Your logos</h3><div className="two">{b.logos.map(l => <button key={l} className="logo" onClick={() => s.addMedia({ url: l, type: l.endsWith('svg') ? 'image/svg+xml' : 'image/png', name: 'Logo' }).catch(say)}><img src={l} alt="Add logo" /></button>)}</div></>}
    <h3>Palettes</h3><p className="hint">Click a palette to recolour the whole page.</p>{PALETTES.map(p => <button key={p[0]} className="pal" onClick={() => shuffle(p)} aria-label={'Recolour with ' + p.join(', ')}>{p.map(c => <i key={c} style={{ background: c }} />)}</button>)}</>
}
export function ProjectsPanel({ s, id }) {
  const { say } = useApp(), [list, setList] = useState(null), [q, setQ] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { api.get('/designs').then(l => setList(l.filter(d => !d.trashed && d.kind !== 'doc' && d.id !== id))).catch(say) }, [])
  const add = async d => { setBusy(true); try { const x = await api.get(`/designs/${d.id}?peek=1`), n = resizeDoc(x.doc, s.width, s.height).pages; await s.addPages(n); say(n.length === 1 ? 'Page added after this one' : `${n.length} pages added after this one`) } catch (e) { say(e) } setBusy(false) }
  const found = list?.filter(d => d.title.toLowerCase().includes(q.toLowerCase()))
  return <><input type="search" placeholder="Search your designs" aria-label="Search your designs" value={q} onChange={e => setQ(e.target.value)} /><p className="hint">Click a design to add its pages here. They are fitted to your page size.</p>{found?.length === 0 && <p className="empty">{q ? 'No design has that name.' : 'You have no other page designs yet.'}</p>}
    <div className="two">{found?.map(d => <div key={d.id} className="up proj"><button disabled={busy} onClick={() => add(d)} title={'Add the pages of ' + d.title}>{d.thumb && <img src={d.thumb} alt="" />}</button><a className="icon x" href={'/design/' + d.id} target="_blank" rel="noopener" aria-label={`Open ${d.title} in a new tab`} title="Open in a new tab"><ExternalLink size={14} /></a><b>{d.title}</b><small>{d.pages} {d.pages === 1 ? 'page' : 'pages'}</small></div>)}</div></>
}
const nameOf = o => o.name || (isText(o) ? o.text?.slice(0, 28) : o.meta?.kind ? { frame: 'Photo frame', chart: 'Chart', table: 'Table', qr: 'QR code' }[o.meta.kind] : o instanceof VideoClip ? 'Video' : isImage(o) ? 'Image' : o.getObjects ? 'Group' : 'Shape')
export function LayersPanel({ s }) {
  const os = s.canvas.getObjects(), sel = s.selected
  if (!os.length) return <p className="empty">This page has nothing on it yet.</p>
  return <ul className="layers">{os.map((o, i) => <li key={o.id} className={sel.includes(o) ? 'on' : ''}><button className="nm" onClick={() => { if (o.visible) { s.canvas.setActiveObject(o); s.canvas.requestRenderAll() } }}>{nameOf(o)}</button>
    <button className="icon" disabled={i === os.length - 1} onClick={() => s.moveLayer(o, i + 1)} aria-label="Move up"><ArrowUp size={15} /></button><button className="icon" disabled={!i} onClick={() => s.moveLayer(o, i - 1)} aria-label="Move down"><ArrowDown size={15} /></button>
    <button className="icon" onClick={() => s.toggleLock(o)} aria-label={o.locked ? 'Unlock' : 'Lock'}>{o.locked ? <Lock size={15} /> : <Unlock size={15} />}</button><button className="icon" onClick={() => s.toggleVisible(o)} aria-label={o.visible ? 'Hide' : 'Show'}>{o.visible ? <Eye size={15} /> : <EyeOff size={15} />}</button></li>).reverse()}</ul>
}
export function CommentsPanel({ s, id, place }) {
  const { say } = useApp(), [list, setList] = useState(null), [all, setAll] = useState(false), [body, setBody] = useState('')
  const get = () => api.get(`/designs/${id}/comments`).then(setList).catch(say)
  useEffect(() => { get(); const t = setInterval(get, 15000); addEventListener('tessel-comments', get); return () => { clearInterval(t); removeEventListener('tessel-comments', get) } }, [id])
  const shown = list?.filter(c => all || !c.resolved) || []
  return <><form onSubmit={e => { e.preventDefault(); api.post(`/designs/${id}/comments`, { body, page: place ? place.value : s.page.id }).then(() => { setBody(''); get() }).catch(say) }}><Field label={place ? place.label : `Comment on page ${s.index + 1}`}><textarea rows={3} value={body} onChange={e => setBody(e.target.value)} maxLength={2000} required /></Field><button className="btn main full">Add comment</button></form>
    {list && !shown.length && <p className="empty">No open comments.</p>}
    {shown.map(c => { const p = s ? s.pages.findIndex(x => x.id === c.page) : -1, spot = place ? place.link(c.page) : p >= 0 ? { text: `Page ${p + 1}`, go: () => s.goto(p) } : null; return <div key={c.id} className={'comment' + (c.resolved ? ' done' : '')}><div className="row between"><b>{c.name}</b><button className="icon" onClick={() => api.patch(`/designs/${id}/comments/${c.id}`, { resolved: !c.resolved }).then(get).catch(say)} aria-label={c.resolved ? 'Reopen' : 'Mark as done'} title={c.resolved ? 'Reopen' : 'Mark as done'}>{c.resolved ? <RotateCcw size={15} /> : <Check size={15} />}</button></div><p>{c.body}</p><small>{new Date(c.created).toLocaleString()} {spot && <button className="link" onClick={spot.go}>{spot.text}</button>}</small></div> })}
    {list?.some(c => c.resolved) && <button className="link" onClick={() => setAll(!all)}>{all ? 'Hide finished comments' : 'Show finished comments'}</button>}</>
}
export function DataPanel({ s, part }) {
  const { say } = useApp(), [csv, setCsv] = useState(''), [find, setFind] = useState(''), [to, setTo] = useState('')
  const rows = parseCsv(csv), head = rows[0] || [], n = Math.min(200, rows.length - 1), keys = [...new Set([...JSON.stringify(s.page.json.objects).matchAll(/\{\{\s*(.+?)\s*\}\}/g)].map(m => m[1]))]
  if (part === 'find') return <><Field label="Find"><input value={find} onChange={e => setFind(e.target.value)} /></Field><Field label="Replace with"><input value={to} onChange={e => setTo(e.target.value)} /></Field><button className="btn full" disabled={!find} onClick={() => { const k = s.replaceText(find, to); say(k ? `Replaced ${k}` : 'No match on any page') }}>Replace on all pages</button></>
  return <><h3>One page per row</h3><p className="hint">{'Write placeholders such as {{name}} in this page’s text. Paste rows from a spreadsheet with the same words in the first row. Each row becomes a new page.'}</p>
    <textarea rows={7} value={csv} onChange={e => setCsv(e.target.value)} placeholder={'name,role\nMina,Potter\nOle,Baker'} aria-label="Rows from a spreadsheet" />
    <p className="hint">{keys.length ? `On this page: ${keys.map(k => k + (csv && !head.includes(k) ? ' (no matching column)' : '')).join(', ')}` : 'This page has no placeholders yet.'}</p>
    <button className="btn main full" disabled={!keys.some(k => head.includes(k)) || n < 1} onClick={() => { s.bulk(rows.slice(1, 201).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])))); say(`${n} pages added`) }}>{n > 0 ? `Make ${n} pages` : 'Make pages'}</button></>
}
