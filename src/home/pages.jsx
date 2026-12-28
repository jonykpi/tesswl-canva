/* The dashboard's pages. */
import { addMine } from '../lib/fonts.js'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowDownUp, ChevronDown, FolderPlus, LayoutGrid, List, Plus, Shapes, House, Trash2, Upload, FolderUp, Check } from 'lucide-react'
import { useApp } from '../app-context.js'
import { api } from '../api.js'
import { SIZES, TEMPLATES, blankDoc } from '../lib/catalog.js'
import { Art, BigSearch, Designs, FolderCard, Pop, Strip, TemplateCard, findDesigns, findSizes, findTemplates, groupOf, useStars } from './parts.jsx'

const Tiles = () => <svg className="motif" viewBox="0 0 160 160" aria-hidden="true"><path fill="#ff5a36" d="M0 40A40 40 0 0 1 40 0V40Z" /><path fill="#14241f" d="M40 0H80V40Z" /><circle cx="20" cy="60" r="20" fill="#8cc7ff" /><path fill="#ffc23d" d="M40 40H80V80H40Z" /><path fill="#7a9e3b" d="M80 40A40 40 0 0 1 120 80H80Z" /><path fill="#ff5a36" d="M0 80H40V120Z" /><circle cx="60" cy="100" r="20" fill="#14241f" /><path fill="#8cc7ff" d="M0 120H40V160H0Z" /><path fill="#ffc23d" d="M40 160A40 40 0 0 1 80 120V160Z" /></svg>
function Hero({ title, p, mode, q, children }) {
  return <section className="hero"><Tiles /><Tiles /><h1>{title}</h1>
    <div className="modes"><Link to="/" aria-current={mode === 'home' ? 'page' : undefined}><House size={16} />Home</Link><Link to="/templates" aria-current={mode === 'templates' ? 'page' : undefined}><Shapes size={16} />Templates</Link></div>
    <BigSearch p={p} mode={mode} value={q} placeholder={mode === 'templates' ? 'Search templates' : 'Search your designs, templates and sizes'} />{children}</section>
}
const Head = ({ children, to }) => <div className="row between sect"><h2>{children}</h2>{to && <Link className="seeall" to={to}>See all</Link>}</div>
const byOpened = l => [...l].sort((a, b) => (b.opened || b.updated) - (a.opened || a.updated))
const live = p => (p.designs || []).filter(d => !d.trashed)

const TILES = [['card'], ['slides'], ['portrait'], ['story'], ['a4'], ['flyer'], ['vwide'], ['thumb'], ['vtall'], ['doc', 'Document'], ['poster'], ['photo', 'Photo editor'], ['layers', 'Split into layers'], ['custom', 'Custom size'], ['upload', 'Upload'], ['social', 'Social media'], ['video', 'Video'], ['board']]
export function Start({ p }) {
  const [stars] = useStars(), recent = byOpened(live(p)), tpl = [...TEMPLATES].sort((a, b) => stars.includes(b.name) - stars.includes(a.name)).slice(0, 12)
  const tile = ([k, n]) => {
    const s = !n && SIZES.find(x => x.id === k), body = <><i><Art k={k} /></i><b>{n || s.name}</b></>
    if (['photo', 'layers', 'upload'].includes(k)) return <label key={k} className="tile" aria-disabled={p.busy}>{body}<input type="file" className="vh" disabled={p.busy} multiple={k === 'upload'} accept={k === 'upload' ? 'image/*,video/mp4,video/webm' : 'image/*'} onChange={e => { const f = [...e.target.files]; e.target.value = ''; p.fromFiles(f, { photo: 'photo', layers: 'split' }[k]) }} /></label>
    return <button key={k} className="tile" onClick={() => (s ? p.create('Untitled ' + s.name.toLowerCase(), blankDoc(s.w, s.h)) : p.setDlg({ create: { doc: 'Documents', custom: 'custom', social: 'Social', video: 'Video' }[k] }))}>{body}</button>
  }
  return <><Hero title="What are you making?" p={p} mode="home" />
    <div className="tilebar"><Link className="tile" to="/templates"><i><Art k="templates" /></i><b>Templates</b></Link><Strip label="Start a design">{TILES.map(tile)}</Strip><button className="tile" onClick={() => p.setDlg({ create: 'all' })}><i><Art k="more" /></i><b>More</b></button></div>
    <Head to="/projects">Recently opened</Head><Designs p={p} list={recent} limit={12} empty="Nothing here yet. Pick a kind of design above, or start from a template below." />
    <Head to="/templates">Templates to start from</Head><Strip label="Templates" className="tstrip">{tpl.map(t => <TemplateCard key={t.name} t={t} p={p} h={210} />)}</Strip></>
}
export function Found({ p }) {
  const q = useSearchParams()[0].get('q')?.trim() || '', d = findDesigns(p.designs, q), t = findTemplates(q), s = findSizes(q), f = p.folders.filter(x => x.name.toLowerCase().includes(q.toLowerCase()))
  return <><Hero title={q ? `Results for “${q}”` : 'Search'} p={p} mode="home" q={q} />
    {f.length > 0 && <><Head>Folders</Head><div className="fgrid">{f.map(x => <FolderCard key={x.id} f={x} designs={p.designs} />)}</div></>}
    <Head>Your designs</Head><Designs p={p} list={d} empty="None of your designs match." />
    {s.length > 0 && <><Head>Start a blank design</Head><Strip label="Blank designs">{s.map(x => <button key={x.id} className="tile" onClick={() => p.create('Untitled ' + x.name.toLowerCase(), blankDoc(x.w, x.h))}><i><Art k={x.id} /></i><b>{x.name}</b></button>)}</Strip></>}
    <Head>Templates</Head>{t.length ? <div className="masonry">{t.map(x => <TemplateCard key={x.name} t={x} p={p} />)}</div> : <p className="empty">No template matches.</p>}</>
}
const CATS = [...new Set(TEMPLATES.map(t => t.size))]
export function TemplatesPage({ p }) {
  const [sp, set] = useSearchParams(), q = sp.get('q')?.trim() || '', group = sp.get('group') || '', size = sp.get('size') || '', starred = sp.get('starred') === '1', [stars] = useStars()
  const go = o => { const n = { ...(q && { q }), ...(group && { group }), ...(size && { size }), ...(starred && { starred: '1' }), ...o }; set(Object.fromEntries(Object.entries(n).filter(x => x[1]))) }
  const list = findTemplates(q).filter(t => (!group || SIZES.find(s => s.id === t.size).group === group) && (!size || t.size === size) && (!starred || stars.includes(t.name)))
  const Chip = ({ on, art, children, ...o }) => <button aria-pressed={on} {...o}>{art && <Art k={art} />}{children}</button>
  return <><Hero title={q ? `Templates for “${q}”` : 'Start from a template'} p={p} mode="templates" q={q}><div className="chips">{[['Social', 'Social media', 'social'], ['Work', 'Work', 'slides'], ['Print', 'Print', 'poster']].map(([k, n, a]) => <Chip key={k} art={a} on={group === k} onClick={() => go({ group: group === k ? '' : k, size: '' })}>{n}</Chip>)}<Chip on={q === 'foundry'} onClick={() => go({ q: q === 'foundry' ? '' : 'foundry', group: '', size: '', starred: '' })}>Foundry set</Chip><Chip on={starred} onClick={() => go({ starred: starred ? '' : '1' })}>Starred</Chip></div></Hero>
    {!q && !group && !starred && <><Head>Browse by kind</Head><Strip label="Kinds of template" className="cats">{CATS.map((c, i) => <button key={c} className={'cat c' + i % 5} aria-pressed={size === c} onClick={() => go({ size: size === c ? '' : c })}><b>{SIZES.find(s => s.id === c).name}</b><Art k={c} /></button>)}</Strip></>}
    <Head>{size ? SIZES.find(s => s.id === size)?.name : starred ? 'Starred templates' : 'All templates'}</Head>
    {list.length ? <div className="masonry">{list.map(t => <TemplateCard key={t.name} t={t} p={p} />)}</div> : <p className="empty">{starred ? 'Star a template and it will show up here.' : 'No template matches. Try a shorter word.'}</p>}</>
}
const Choice = ({ label, value, options, on, icon }) => <Pop className={'chip' + (value && value !== options[0][0] ? ' set' : '')} label={label} button={<>{icon}{value && value !== options[0][0] ? options.find(o => o[0] === value)[1] : label}<ChevronDown size={15} /></>}>{close => options.map(([k, n]) => <button key={k} aria-pressed={k === value} onClick={() => { on(k); close() }}><Check size={16} style={{ opacity: k === value ? 1 : 0 }} />{n}</button>)}</Pop>
/* One list page for every collection: all, starred, shared, links, a folder. */
export function Projects({ p, title, filter = () => true, empty = 'No designs here yet. Choose Create to make one.', folders, action }) {
  const [q, setQ] = useState(''), [type, setType] = useState(''), [who, setWho] = useState(''), [when, setWhen] = useState(''), [sort, setSort] = useState('updated'), [view, setView] = useState(() => localStorage.getItem('tessel-view') || 'grid')
  const days = { day: 1, week: 7, month: 30 }[when], all = live(p).filter(filter), kinds = [...new Set(all.map(groupOf))]
  let list = findDesigns(all, q).filter(d => (!type || groupOf(d) === type) && (!who || (who === 'me') === d.mine) && (!days || Date.now() - d.updated < days * 864e5))
  list = sort === 'title' ? list.sort((a, b) => a.title.localeCompare(b.title)) : sort === 'opened' ? byOpened(list) : sort === 'old' ? list.sort((a, b) => a.updated - b.updated) : list.sort((a, b) => b.updated - a.updated)
  const plain = !q && !type && !who && !when, fs = p.folders.filter(f => f.name.toLowerCase().includes(q.toLowerCase()))
  return <><section className="hero slim"><h1>{title}</h1><BigSearch p={p} onType={setQ} placeholder={`Search in ${title.toLowerCase()}`} />
    <div className="chips"><Choice label="Type" value={type} on={setType} options={[['', 'Any type'], ...kinds.map(k => [k, k])]} /><Choice label="Owner" value={who} on={setWho} options={[['', 'Anyone'], ['me', 'Owned by me'], ['other', 'Shared with me']]} /><Choice label="Date edited" value={when} on={setWhen} options={[['', 'Any time'], ['day', 'Last 24 hours'], ['week', 'Last 7 days'], ['month', 'Last 30 days']]} />{!plain && <button className="chip" onClick={() => { setType(''); setWho(''); setWhen('') }}>Clear</button>}</div></section>
    <div className="htools">{action}<Choice label="Sort" value={sort} on={setSort} icon={<ArrowDownUp size={15} />} options={[['updated', 'Newest edited first'], ['opened', 'Last opened first'], ['old', 'Oldest edited first'], ['title', 'Name, A to Z']]} />
      <button className="icon" aria-label={view === 'list' ? 'Show as a grid' : 'Show as a list'} title={view === 'list' ? 'Show as a grid' : 'Show as a list'} onClick={() => { const v = view === 'list' ? 'grid' : 'list'; setView(v); localStorage.setItem('tessel-view', v) }}>{view === 'list' ? <LayoutGrid size={19} /> : <List size={19} />}</button>
      <Pop className="icon round" label="Add new" title="Add new" button={<Plus size={20} />}>{close => <><button onClick={() => { close(); p.setDlg({ create: 'all' }) }}><Plus size={17} />Design</button><button onClick={() => { close(); p.setDlg('folder') }}><FolderPlus size={17} />Folder</button><button onClick={() => { close(); p.setDlg({ create: 'upload' }) }}><Upload size={17} />Upload</button></>}</Pop></div>
    {folders && plain && live(p).length > 4 && <><Head>Recent</Head><Designs p={p} view={view} list={byOpened(live(p))} limit={4} /></>}
    {folders && !type && !who && !when && <><Head>Folders</Head><div className="fgrid">{(!q || 'uploads'.includes(q.toLowerCase())) && <Link to="/uploads" className="fcard"><span><FolderUp size={20} /></span><div><b>Uploads</b><small>Your pictures, video and sound</small></div></Link>}{fs.map(f => <FolderCard key={f.id} f={f} designs={p.designs} />)}<button className="fcard new" onClick={() => p.setDlg('folder')}><span><FolderPlus size={20} /></span><div><b>New folder</b></div></button></div></>}
    {folders && <Head>Designs</Head>}<Designs p={p} view={view} list={list} empty={plain ? empty : 'Nothing matches. Clear a filter or try another word.'} /></>
}
export function FolderPage({ p }) {
  const { id } = useParams(), nav = useNavigate(), f = p.folders.find(x => x.id === id)
  if (!f) return <p className="empty">{p.designs ? <>This folder does not exist. <Link to="/projects">See all projects</Link></> : 'Loading'}</p>
  return <Projects key={id} p={p} title={f.name} filter={d => d.folder === id} empty="This folder is empty. Use the menu on a design to move it here." action={<button className="btn" onClick={() => { p.act(api.del('/folders/' + id), 'Folder removed. Its designs are still in Projects.'); nav('/projects') }}><Trash2 size={16} />Remove folder</button>} />
}
export function UploadsPage({ p }) {
  const { say } = useApp(), [list, setList] = useState(null), get = () => api.get('/uploads').then(l => { addMine(l); setList(l) }).catch(say)
  useEffect(() => { get() }, [])
  return <><div className="row between top"><h1>Uploads</h1><button className="btn main" onClick={() => p.setDlg({ create: 'upload' })}><Upload size={17} />Upload</button></div><p className="lead">Everything you have added to a design. Files in use cannot be deleted.</p>
    {list?.length === 0 && <p className="empty">No uploads yet.</p>}<div className="dgrid">{list?.map(u => <article key={u.id} className="dcard"><div className="dthumb">{u.type.startsWith('image/') ? <img src={u.url} alt="" loading="lazy" /> : u.type.startsWith('video/') ? <video src={u.url} preload="metadata" controls /> : u.type.startsWith('font/') ? <span style={{ font: `40px "${u.font?.family || ''}"` }}>Ag</span> : <audio src={u.url} controls />}</div><div className="dname"><b title={u.name}>{u.name}</b><button className="icon" aria-label={'Delete ' + u.name} title="Delete" onClick={() => api.del('/uploads/' + u.id).then(() => { say('Upload deleted'); get() }).catch(say)}><Trash2 size={16} /></button></div></article>)}</div></>
}
