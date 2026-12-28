/* The page strip under the canvas, and the grid view of all pages. */
import { useState } from 'react'
import { ChevronDown, Copy, CopyPlus, Eye, EyeOff, FilePlus2, LayoutTemplate, MoreHorizontal, Plus, Trash2, FolderOpen, ArrowLeft, ArrowRight } from 'lucide-react'
import { Pop } from '../home/parts.jsx'

const Thumb = ({ s, p }) => (s.thumbs[p.id]?.url ? <img src={s.thumbs[p.id].url} alt="" draggable={false} /> : <i style={{ aspectRatio: `${s.width}/${s.height}` }} />)
const Who = ({ s, p }) => { const l = s.others().filter(x => x.at.page === p.id); return l.length > 0 && <span className="who">{l.slice(0, 4).map(x => <i key={x.key} title={x.user.name} style={{ background: x.user.color }} />)}</span> }
const dragPage = (s, i) => ({ draggable: true, onDragStart: e => e.dataTransfer.setData('page', i), onDragOver: e => e.preventDefault(), onDrop: e => { const f = e.dataTransfer.getData('page'); if (f !== '') { e.preventDefault(); e.stopPropagation(); s.movePage(+f, i) } } })
const hide = (s, ids, on) => s.editPages(l => l.map(p => (ids.includes(p.id) ? { ...p, hidden: on } : p)))
const copyAll = (s, ids) => s.editPages(l => l.flatMap(p => (ids.includes(p.id) ? [p, { ...structuredClone(p), id: crypto.randomUUID() }] : [p])))

export function AddPage({ s, openTab, className = 'pg add' }) {
  return <span className={className}><button onClick={() => s.addPage()} aria-label="Add page" title="Add page"><Plus size={20} /></button>
    <Pop label="More ways to add a page" className="addmore" button={<ChevronDown size={17} />} panel="menu">{close => <>{[['Blank page', FilePlus2, () => s.addPage()], ['Copy of this page', CopyPlus, () => s.duplicatePage()], ['From a template', LayoutTemplate, async () => { await s.addPage(); openTab('templates') }], ['From another design', FolderOpen, () => openTab('projects')]].map(([n, I, f]) => <button key={n} onClick={() => { close(); f() }}><I size={17} />{n}</button>)}</>}</Pop></span>
}
export function PageStrip({ s, locked, openTab }) {
  return <div className="pages">{s.pages.map((p, i) => <span key={p.id} className={'pg' + (p.hidden ? ' hid' : '')} aria-current={i === s.index ? 'page' : undefined} {...(locked ? {} : dragPage(s, i))}>
    <button aria-label={'Page ' + (i + 1) + (p.hidden ? ', hidden when presenting' : '')} onClick={() => s.goto(i)}><Thumb s={s} p={p} /><small>{i + 1}{p.hidden && <EyeOff size={11} />}</small><Who s={s} p={p} /></button>
    {!locked && <Pop label={`Options for page ${i + 1}`} className="pgmore" button={<MoreHorizontal size={15} />} panel="menu">{close => <>{[['Duplicate page', CopyPlus, () => copyAll(s, [p.id])], ['Delete page', Trash2, () => s.deletePage(i), s.pages.length < 2], [p.hidden ? 'Show when presenting' : 'Hide when presenting', p.hidden ? Eye : EyeOff, () => hide(s, [p.id], !p.hidden)], ['Move left', ArrowLeft, () => s.movePage(i, i - 1), !i], ['Move right', ArrowRight, () => s.movePage(i, i + 1), i === s.pages.length - 1]].map(([n, I, f, off]) => <button key={n} disabled={off} onClick={() => { close(); f() }}><I size={17} />{n}</button>)}</>}</Pop>}</span>)}
    {!locked && <AddPage s={s} openTab={openTab} />}</div>
}
export function GridView({ s, locked, onOpen, openTab }) {
  const [sel, setSel] = useState([s.page.id]), ids = sel.filter(i => s.pages.some(p => p.id === i)), all = ids.length === s.pages.length, hid = ids.length > 0 && ids.every(i => s.pages.find(p => p.id === i).hidden)
  const pick = (e, p, i) => { setSel(e.ctrlKey || e.metaKey || e.shiftKey ? (ids.includes(p.id) ? ids.filter(x => x !== p.id) : [...ids, p.id]) : [p.id]); s.goto(i) }
  const B = ({ icon: I, label, ...p }) => <button className="icon" title={label} aria-label={label} {...p}><I size={18} /></button>
  return <div className="gridview">{!locked && <div className="ctx" role="toolbar" aria-label="Pages"><button className="tb" onClick={() => setSel(all ? [s.page.id] : s.pages.map(p => p.id))}>{all ? 'Clear selection' : 'Select all'}</button><B icon={Copy} label="Duplicate selected pages" disabled={!ids.length} onClick={() => copyAll(s, ids)} /><B icon={Trash2} label="Delete selected pages" disabled={!ids.length || all} onClick={() => s.editPages(l => l.filter(p => !ids.includes(p.id)))} /><B icon={hid ? Eye : EyeOff} label={hid ? 'Show when presenting' : 'Hide when presenting'} disabled={!ids.length} onClick={() => hide(s, ids, !hid)} /><small>{ids.length} selected</small></div>}
    <div className="gpages">{s.pages.map((p, i) => <button key={p.id} className={'gpage' + (p.hidden ? ' hid' : '')} aria-pressed={ids.includes(p.id)} aria-label={`Page ${i + 1}. Double-click to open`} onClick={e => pick(e, p, i)} onDoubleClick={() => s.goto(i).then(onOpen)} {...(locked ? {} : dragPage(s, i))}><Thumb s={s} p={p} /><small>{i + 1}{p.hidden && <><EyeOff size={13} />Hidden when presenting</>}</small></button>)}{!locked && <AddPage s={s} openTab={k => { onOpen(); openTab(k) }} className="gadd" />}</div></div>
}
