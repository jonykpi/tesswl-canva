/* Dialogs opened from the dashboard. */
import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Folder, FolderPlus, Ruler, Search, Star, Upload, X, LayoutGrid } from 'lucide-react'
import { useApp } from '../app-context.js'
import { api } from '../api.js'
import { SIZES, TEMPLATES, blankDoc } from '../lib/catalog.js'
import { thumbnail } from '../lib/render.js'
import { Field, Modal } from '../ui.jsx'
import { Art, Strip, TemplateCard, ago, findSizes, typeOf, useStars } from './parts.jsx'

const GROUPS = [['Paper', 'Paper sizes', 'a4'], ['Social', 'Social media', 'social'], ['Work', 'Presentations and work', 'slides'], ['Print', 'Flyers, posters and cards', 'poster'], ['Video', 'Videos', 'video'], ['Documents', 'Documents', 'doc'], ['Covers', 'Covers and wallpapers', 'photo']]
const Tab = ({ now, go, k, icon, children }) => <button aria-pressed={now === k} onClick={() => go(k)}>{icon}{children}</button>
export function Create({ p, start = 'all', onClose }) {
  const [tab, setTab] = useState(start), [q, setQ] = useState(''), [docs, setDocs] = useState([]), [w, setW] = useState(1080), [h, setH] = useState(1080)
  useEffect(() => { import('../doc/schema.js').then(async m => setDocs(await Promise.all(m.DOCS.map(async t => ({ ...t, src: await m.docThumb(t.make()).catch(() => null) }))))).catch(() => {}) }, [])
  const Size = ({ s }) => <button className="ctile" onClick={() => p.create('Untitled ' + s.name.toLowerCase(), blankDoc(s.w, s.h))}><span><Art k={s.id} /></span><b>{s.name}</b><small>{s.w} × {s.h} px</small></button>
  const Doc = ({ t }) => <button className="ctile" onClick={() => p.createDoc(t)}><span>{t.src ? <img src={t.src} alt="" /> : <Art k="doc" />}</span><b>{t.name}</b><small>{t.note}</small></button>
  const items = g => (g === 'Documents' ? docs.map(t => <Doc key={t.name} t={t} />) : SIZES.filter(s => s.group === g).map(s => <Size key={s.id} s={s} />))
  const top = ['slides', 'portrait', 'story', 'a4', 'flyer', 'vwide', 'vtall', 'poster', 'card'].map(i => SIZES.find(s => s.id === i))
  const hits = q.trim() && [...findSizes(q.trim()).map(s => <Size key={s.id} s={s} />), ...docs.filter(t => `${t.name} document ${t.note}`.toLowerCase().includes(q.trim().toLowerCase())).map(t => <Doc key={t.name} t={t} />)]
  const at = { now: hits ? null : tab, go: k => { setTab(k); setQ('') } }
  const g = GROUPS.find(x => x[0] === tab)
  return <Modal title="Create a design" onClose={onClose} className="create"><div className="create-in">
    <nav aria-label="Kinds of design"><Tab {...at} k="all" icon={<LayoutGrid size={20} />}>All</Tab>{GROUPS.map(([k, n, a]) => <Tab {...at} key={k} k={k} icon={<Art k={a} />}>{n}</Tab>)}<Tab {...at} k="custom" icon={<Ruler size={20} />}>Custom size</Tab><Tab {...at} k="upload" icon={<Upload size={20} />}>Upload</Tab></nav>
    <div className="create-main"><label className="csearch"><Search size={18} /><input autoFocus type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Find a size, like poster or story" aria-label="Find a size" /></label>
      {hits ? hits.length ? <div className="cgrid">{hits}</div> : <p className="empty">No size has that name. Use Custom size to set your own.</p>
        : tab === 'all' ? <><h3>Popular</h3><Strip label="Popular">{top.map(s => <Size key={s.id} s={s} />)}</Strip>{GROUPS.map(([k, n]) => <section key={k}><div className="row between"><h3>{n}</h3><button className="link" onClick={() => setTab(k)}>See all</button></div><Strip label={n}>{items(k)}</Strip></section>)}</>
          : tab === 'custom' ? <form className="custom" onSubmit={e => { e.preventDefault(); p.create('Untitled design', blankDoc(+w, +h)) }}><h3>Custom size</h3><div className="row"><Field label="Width, px"><input type="number" min="40" max="8000" required value={w} onChange={e => setW(e.target.value)} /></Field><Field label="Height, px"><input type="number" min="40" max="8000" required value={h} onChange={e => setH(e.target.value)} /></Field></div><button className="btn main">Create design</button></form>
            : tab === 'upload' ? <><h3>Upload</h3><Drop p={p} /></>
              : <><h3>{g[1]}</h3><div className="cgrid">{items(tab)}</div></>}</div></div></Modal>
}
export const Drop = ({ p }) => <label className="drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); e.stopPropagation(); p.fromFiles([...e.dataTransfer.files]) }}><Art k="upload" /><b>{p.busy ? 'Opening your files' : 'Choose files, or drop them here'}</b><small>Pictures, MP4 or WebM. Each file becomes a page you can edit.</small><input type="file" className="vh" multiple disabled={p.busy} accept="image/*,video/mp4,video/webm" onChange={e => { const f = [...e.target.files]; e.target.value = ''; p.fromFiles(f) }} /></label>

export function TemplateView({ t, p, onClose }) {
  const [stars, star] = useStars(), [i, setI] = useState(0), [pics, setPics] = useState([]), [busy, setBusy] = useState(false), s = SIZES.find(x => x.id === t.size), on = stars.includes(t.name)
  useEffect(() => { let live = true; setI(0); setPics([]); setBusy(false); const d = t.make(); (async () => { for (let n = 0; n < d.pages.length && live; n++) { const u = await thumbnail(d, n, 900).catch(() => null); if (live) setPics(l => [...l, u]) } })(); return () => { live = false } }, [t.name])
  const words = t.tags.split(' '), n = t.make().pages.length, like = TEMPLATES.filter(x => x !== t).map(x => [x, (x.size === t.size ? 2 : 0) + x.tags.split(' ').filter(w => words.includes(w)).length]).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0])
  return <Modal title={t.name} onClose={onClose} className="tview"><div className="tview-in"><div className="tpic" style={{ aspectRatio: `${s.w}/${s.h}`, maxWidth: `calc(52vh * ${s.w / s.h})` }}>{pics[i] && <img src={pics[i]} alt={`${t.name}, page ${i + 1}`} />}</div>
    <div><p className="muted">{t.sizeName}, {s.w} × {s.h} px{n > 1 && `, ${n} pages`}</p><div className="row"><button className="btn main big" disabled={busy} onClick={() => { setBusy(true); p.create(t.name, t.make()) }}>{busy ? 'Opening' : 'Use this template'}</button><button className={'btn' + (on ? ' lit' : '')} aria-pressed={on} onClick={() => star(t.name)}><Star size={17} />{on ? 'Starred' : 'Star'}</button></div>
      {n > 1 && <div className="row pager"><button className="icon" disabled={!i} onClick={() => setI(i - 1)} aria-label="Previous page"><ChevronLeft /></button><span>Page {i + 1} of {n}</span><button className="icon" disabled={i === n - 1} onClick={() => setI(i + 1)} aria-label="Next page"><ChevronRight /></button></div>}
      <p className="hint">You get your own copy. The template itself never changes.</p></div></div>
    <h3>More like this</h3><Strip label="More like this" className="tstrip">{like.map(x => <TemplateCard key={x.name} t={x} p={p} h={150} />)}</Strip></Modal>
}
export function Details({ d, p, onClose }) {
  const f = p.folders.find(x => x.id === d.folder), day = t => new Date(t).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })
  const rows = [['Type', typeOf(d)], d.kind !== 'doc' && ['Size', `${d.width} × ${d.height} px`], d.kind !== 'doc' && ['Pages', d.pages], ['Owner', d.owner], ['People', d.people.join(', ')], ['Links on', d.links.length ? d.links.join(', ') : 'None'], d.mine && ['Folder', f?.name || 'None'], ['Created', day(d.created)], ['Last edited', `${day(d.updated)} (${ago(d.updated)})`]].filter(Boolean)
  return <Modal title={d.title} onClose={onClose}><dl className="keys facts">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Modal>
}
export function Move({ d, p, onClose }) {
  const { say } = useApp(), [name, setName] = useState('')
  const to = (id, n) => { p.act(api.patch('/designs/' + d.id, { folder: id }), id ? 'Moved to ' + n : 'Taken out of the folder'); onClose() }
  return <Modal title="Move to a folder" onClose={onClose}><div className="pick">{p.folders.map(f => <button key={f.id} disabled={f.id === d.folder} onClick={() => to(f.id, f.name)}><Folder size={18} />{f.name}{f.id === d.folder && <small>It is here now</small>}</button>)}{d.folder && <button onClick={() => to(null)}><X size={18} />Take out of its folder</button>}</div>
    <form className="row" onSubmit={async e => { e.preventDefault(); try { const f = await api.post('/folders', { name }); to(f.id, f.name) } catch (x) { say(x) } }}><Field label="Or make a new folder"><input value={name} onChange={e => setName(e.target.value)} required maxLength={80} /></Field><button className="btn"><FolderPlus size={17} />Create and move</button></form></Modal>
}
