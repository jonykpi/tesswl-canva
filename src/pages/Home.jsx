import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Plus, Star, Trash2, FolderPlus, Folder, Shapes, Palette, CalendarDays, LogOut, MoreHorizontal, ChevronLeft, ChevronRight, Users, Upload, X, Bell, CircleHelp, FolderOpen, House, PanelLeft, Link2, FolderUp } from 'lucide-react'
import { useApp } from '../app-context.js'
import { api, upload } from '../api.js'
import { isFont } from '../lib/fontfile.js'
import { addMine, mineList } from '../lib/fonts.js'
import { FONTS, mediaDoc } from '../lib/catalog.js'
import { thumbnail, loadVideo, renderPage } from '../lib/render.js'
import { Mark, Modal, Field, Color } from '../ui.jsx'
import { Art, Designs, Pop, ago, urlOf } from '../home/parts.jsx'
import { Create, Details, Move, TemplateView } from '../home/dialogs.jsx'
import { Start, Found, TemplatesPage, Projects, FolderPage, UploadsPage } from '../home/pages.jsx'
import '../home/home.css'
import { printDesign } from '../lib/print.js'
const Share = lazy(() => import('../editor/Dialogs.jsx').then(m => ({ default: m.Share })))
const Download = lazy(() => import('../editor/Dialogs.jsx').then(m => ({ default: m.Download })))

export default function Home() {
  const { user, setUser, say } = useApp(), nav = useNavigate(), loc = useLocation()
  const [designs, setDesigns] = useState(null), [folders, setFolders] = useState([]), [dlg, setDlg] = useState(null), [wide, setWide] = useState(() => innerWidth > 1100 && localStorage.getItem('tessel-panel') === '1'), [busy, setBusy] = useState(false), [help, setHelp] = useState(false), [over, setOver] = useState(false)
  const refresh = () => Promise.all([api.get('/designs').then(setDesigns), api.get('/folders').then(setFolders)]).catch(say)
  useEffect(() => { refresh() }, [])
  useEffect(() => { if (loc.state?.create) { setDlg({ create: 'all' }); nav('.', { replace: true, state: null }) } }, [loc.state])
  useEffect(() => { scrollTo(0, 0); if (innerWidth <= 820) setWide(false) }, [loc.pathname])
  const act = (p, msg) => p.then(() => { refresh(); if (msg) say(msg) }).catch(say)
  const create = async (title, doc, folder, start) => { try { nav('/design/' + (await api.post('/designs', { title, doc, folder, thumb: await thumbnail(doc).catch(() => null) })).id, { state: { start } }) } catch (e) { say(e) } }
  const createDoc = async t => { try { const { docThumb } = await import('../doc/schema.js'), doc = t.make(); nav('/doc/' + (await api.post('/designs', { title: t.name === 'Blank document' ? 'Untitled document' : t.name, doc, thumb: await docThumb(doc).catch(() => null) })).id) } catch (e) { say(e) } }
  const fromFiles = async (files, start) => {
    if (!files.length) return
    setBusy(true)
    try {
      const list = []
      if (files.some(isFont)) throw new Error('Open a design, select some text and choose Upload fonts in the font list.')
      for (const f of files) {
        const u = await upload(f)
        if (u.type.startsWith('video/')) { const v = await loadVideo(u.url); list.push({ ...u, video: true, w: v.videoWidth, h: v.videoHeight, duration: v.duration }) }
        else if (u.type.startsWith('image/')) { const i = new Image(); i.src = u.url; await i.decode(); list.push({ ...u, w: i.naturalWidth || 1000, h: i.naturalHeight || 1000 }) }
      }
      if (!list.length) throw new Error('Choose pictures or video clips to start a design.')
      await create(list[0].name.replace(/\.\w+$/, '') || 'Untitled design', mediaDoc(list), undefined, start)
    } catch (e) { say(e) }
    setBusy(false)
  }
  const download = async d => { if (d.kind === 'doc') return nav(urlOf(d), { state: { start: 'download' } }); try { setDlg({ download: (await api.get(`/designs/${d.id}?peek=1`)).doc, title: d.title }) } catch (e) { say(e) } }
  const print = async d => { if (d.kind === 'doc') return nav(urlOf(d), { state: { start: 'print' } }); try { say('Getting the pages ready to print'); await printDesign((await api.get(`/designs/${d.id}?peek=1`)).doc) } catch (e) { say(e) } }
  const p = { designs, folders, act, create, createDoc, setDlg, fromFiles, busy, download, print }, live = designs?.filter(d => !d.trashed) || []
  const panel = v => { setWide(v); if (innerWidth > 820) localStorage.setItem('tessel-panel', v ? '1' : '0') }
  const R = ({ to, icon: I, children, end, className = '' }) => <NavLink to={to} end={end} className={({ isActive }) => className + (isActive ? ' active' : '')}><span className="ri"><I size={21} /></span>{children}</NavLink>
  const L = ({ to, icon: I, children, end }) => <NavLink to={to} end={end}><I size={18} /><span>{children}</span></NavLink>
  const D = ({ d }) => <Link to={urlOf(d)}>{d.thumb ? <img src={d.thumb} alt="" /> : <FolderOpen size={18} />}<span>{d.title}</span></Link>
  const starred = live.filter(d => d.starred && d.mine), recent = [...live].sort((a, b) => (b.opened || b.updated) - (a.opened || a.updated)).slice(0, 5)
  const files = e => [...(e.dataTransfer?.types || [])].includes('Files')
  return <div className={'home' + (wide ? ' wide' : '')}>
    <nav className="hrail" aria-label="Main">
      <button className="deskonly" onClick={() => panel(!wide)} aria-expanded={wide} aria-label={wide ? 'Hide side panel' : 'Show side panel'} title={wide ? 'Hide side panel' : 'Show side panel'}><span className="ri"><PanelLeft size={21} /></span></button>
      <button className="plus" onClick={() => setDlg({ create: 'all' })}><span className="ri"><Plus size={23} /></span>Create</button>
      <R to="/" end icon={House}>Home</R><R to="/projects" icon={FolderOpen}>Projects</R><R to="/templates" icon={Shapes}>Templates</R><R to="/brand" icon={Palette} className="deskonly">Brand</R><R to="/planner" icon={CalendarDays} className="deskonly">Planner</R>
      <Pop className="" label="More" button={<><span className="ri"><MoreHorizontal size={21} /></span>More</>}>{close => <>{[['/starred', Star, 'Starred'], ['/shared', Users, 'Shared with me'], ['/links', Link2, 'Links that are on'], ['/uploads', FolderUp, 'Uploads'], ['/brand', Palette, 'Brand kit'], ['/planner', CalendarDays, 'Planner'], ['/trash', Trash2, 'Trash']].map(([to, I, n]) => <Link key={to} to={to} onClick={close}><I size={18} />{n}</Link>)}<button onClick={() => { close(); setHelp(true) }}><CircleHelp size={18} />Help</button></>}</Pop>
      <div className="grow" /><Notices />
      <Pop className="deskonly" label={'Account, ' + user.name} button={<span className="face">{user.name[0].toUpperCase()}</span>}>{close => <Account user={user} close={close} out={() => api.post('/logout').then(() => setUser(null)).catch(say)} />}</Pop>
    </nav>
    {wide && <nav className="hpanel" aria-label="Your work"><Link to="/" className="brand"><Mark /> Tessel</Link>
      <L to="/projects" icon={FolderOpen}>All projects</L><L to="/shared" icon={Users}>Shared with me</L><L to="/links" icon={Link2}>Links that are on</L><L to="/uploads" icon={FolderUp}>Uploads</L>
      <h2>Starred</h2>{starred.length ? starred.slice(0, 6).map(d => <D key={d.id} d={d} />) : <p className="tip">Star a design from its menu to keep it here.</p>}
      <h2>Recent designs</h2>{recent.map(d => <D key={d.id} d={d} />)}
      <h2>Folders<button className="icon" onClick={() => setDlg('folder')} aria-label="New folder" title="New folder"><FolderPlus size={17} /></button></h2>{folders.map(f => <L key={f.id} to={'/folder/' + f.id} icon={Folder}>{f.name}</L>)}
      <div className="grow" /><L to="/trash" icon={Trash2}>Trash</L></nav>}
    <main className={over ? 'dropping' : ''} onDragOver={e => { if (files(e)) { e.preventDefault(); setOver(true) } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false) }} onDrop={e => { if (files(e)) { e.preventDefault(); setOver(false); fromFiles([...e.dataTransfer.files]) } }}>
      <div className="mobtop"><button className="icon" onClick={() => panel(!wide)} aria-expanded={wide} aria-label="Side panel"><PanelLeft size={21} /></button><Link to="/" className="brand"><Mark size={24} /> Tessel</Link><Pop label={'Account, ' + user.name} button={<b>{user.name[0].toUpperCase()}</b>}>{close => <Account user={user} close={close} out={() => api.post('/logout').then(() => setUser(null)).catch(say)} />}</Pop></div>
      <Routes>
        <Route path="/" element={<Start p={p} />} />
        <Route path="/search" element={<Found p={p} />} />
        <Route path="/templates" element={<TemplatesPage p={p} />} />
        <Route path="/projects" element={<Projects key="all" p={p} title="All projects" folders />} />
        <Route path="/starred" element={<Projects key="starred" p={p} title="Starred" filter={d => d.starred && d.mine} empty="Star a design to keep it here." />} />
        <Route path="/shared" element={<Projects key="shared" p={p} title="Shared with me" filter={d => !d.mine} empty="When someone sends you an edit link and you open it, the design shows up here." />} />
        <Route path="/links" element={<Projects key="links" p={p} title="Links that are on" filter={d => d.mine && d.links.length} empty="None of your designs can be opened by a link." />} />
        <Route path="/folder/:id" element={<FolderPage p={p} />} />
        <Route path="/uploads" element={<UploadsPage p={p} />} />
        <Route path="/trash" element={<><h1>Trash</h1><p className="lead">Restore a design, or delete it for good.</p><Designs p={p} trash list={(designs || []).filter(d => d.trashed && d.mine)} empty="The trash is empty." /></>} />
        <Route path="/brand" element={<BrandKit />} />
        <Route path="/planner" element={<Planner designs={designs} />} />
        <Route path="*" element={<p className="empty">This page does not exist. <Link to="/">Go to your designs</Link></p>} />
      </Routes></main>
    {help ? <Help onClose={() => setHelp(false)} /> : <button className="helpbtn" onClick={() => setHelp(true)} aria-label="Help" title="Help"><CircleHelp size={24} /></button>}
    {dlg?.create && <Create p={p} start={dlg.create} onClose={() => setDlg(null)} />}
    {dlg?.template && <TemplateView p={p} t={dlg.template} onClose={() => setDlg(null)} />}
    {dlg?.details && <Details p={p} d={dlg.details} onClose={() => setDlg(null)} />}
    {dlg?.move && <Move p={p} d={dlg.move} onClose={() => setDlg(null)} />}
    <Suspense fallback={null}>{dlg?.share && <Share id={dlg.share.id} noun={dlg.share.kind === 'doc' ? 'document' : 'design'} onClose={() => { setDlg(null); refresh() }} />}{dlg?.download && <Download doc={dlg.download} title={dlg.title} onClose={() => setDlg(null)} />}</Suspense>
    {dlg === 'folder' && <Modal title="New folder" onClose={() => setDlg(null)}><form onSubmit={e => { e.preventDefault(); act(api.post('/folders', { name: e.target.name.value }), 'Folder created'); setDlg(null) }}><Field label="Name"><input name="name" required maxLength={80} autoFocus /></Field><button className="btn main">Create folder</button></form></Modal>}
    {dlg?.remove && <Modal title="Delete for good?" onClose={() => setDlg(null)}><p>“{dlg.remove.title}” and its version history will be deleted. This cannot be undone.</p><div className="row end"><button className="btn" onClick={() => setDlg(null)}>Keep it</button><button className="btn danger" onClick={() => { act(api.del('/designs/' + dlg.remove.id), 'Design deleted'); setDlg(null) }}>Delete for good</button></div></Modal>}
  </div>
}
const Account = ({ user, close, out }) => <><div className="who"><b>{user.name}</b><small>{user.email}</small></div><Link to="/brand" onClick={close}><Palette size={18} />Brand kit</Link><button onClick={() => { close(); out() }}><LogOut size={18} />Log out</button></>
function Notices() {
  const { say } = useApp(), [list, setList] = useState([]), get = () => api.get('/notices').then(setList).catch(() => {})
  useEffect(() => { get(); const t = setInterval(get, 30000); return () => clearInterval(t) }, [])
  const n = list.filter(x => !x.seen).length
  return <Pop className="" panel="menu notes" label={n ? `Notifications, ${n} new` : 'Notifications'} title="Notifications" button={<><span className="ri"><Bell size={21} /></span>{n > 0 && <i className="dot" style={{ fontStyle: 'normal' }}>{n}</i>}</>}>{close => <><header><h2>Notifications</h2>{n > 0 && <button className="link" onClick={() => api.post('/notices/seen').then(get).catch(say)}>Mark all as read</button>}</header>
    {list.length ? list.map(x => <Link key={x.id} className={x.seen ? '' : 'new'} to={'/design/' + x.design} onClick={close}><b>{x.name}</b> {x.kind === 'comment' ? 'commented on' : 'joined'} <b>{x.title}</b>{x.body && <span>{x.body}</span>}<small>{ago(x.created)}</small></Link>) : <div className="none"><Art k="social" /><p>Comments on your designs and people who join them will show up here.</p></div>}</>}</Pop>
}
const HELP = [['Work together', 'Open a design or document, choose Share and create an edit link. Everyone who opens it and logs in can work at the same time. You see their names where they point, select or type, and Undo only takes back your own changes. In a page design, one person types in a text box at a time.'], ['Write a long document', 'Choose Create, then Documents. Type / on an empty line to add headings, lists, tables, pictures or a page break. Download it as Word, PDF, Markdown or a web page.'], ['Start a design', 'Choose Create for every size, pick a kind of design on Home, or start from a template. Photo editor opens a picture at its own size.'], ['Fill a photo frame', 'Add a frame from Elements, keep it selected, then click a photo in Uploads. You can also drop the photo onto the frame.'], ['Split a picture into layers', 'Works when items sit apart on a plain background. Each item becomes its own piece you can move. It goes by colour, so busy photos and overlapping items will not separate.'], ['Make many versions at once', 'In the editor, open Bulk, write words like {{name}} in your text, and paste rows from a spreadsheet.'], ['Use the Foundry set', 'Open Templates and choose Foundry set. Each one has several pages, so delete the ones you do not need. To use your own photo, select the picture and choose a photo in Uploads. The wayfare logo is a stand-in, so replace it with yours.'], ['Trim or split a video', 'Add a clip from Uploads and the timeline opens under the page. Drag the ends of a clip to trim it. To split, click where you want the cut on the numbers above the clips, then press S or choose Split. Select a clip to change its speed. Close gaps pulls clips together.'], ['Make a video', 'Give items an animation, set how long each page lasts, then choose video under Download.'], ['Share', 'Use a view link to show it, an edit link to work on it with someone, or a template link to hand out copies. Turning a link off stops it working.'], ['Get an old version back', 'Open Version history at the top of the editor. Restoring can be undone.'], ['Keyboard shortcuts', 'The keyboard button at the top of the editor lists them all.'], ['Find something', 'The search box on Home looks through your designs, templates and sizes. In Projects you can also filter by type, owner and date, and switch between a grid and a list.'], ['Look through pages quickly', 'Slide the mouse across a design card to flip through its pages without opening it.']]
function Help({ onClose }) {
  const [q, setQ] = useState(''), list = HELP.filter(x => x.join(' ').toLowerCase().includes(q.trim().toLowerCase()))
  useEffect(() => { const f = e => e.key === 'Escape' && onClose(); addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [])
  return <aside className="helpside" aria-label="Help"><header><h2>Help</h2><button className="icon" onClick={onClose} aria-label="Close help"><X size={18} /></button></header><input autoFocus type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="What do you want to do?" aria-label="Search help" />{list.map(([t, a]) => <details key={t} open={list.length === 1 || undefined}><summary>{t}</summary><p>{a}</p></details>)}{!list.length && <p className="empty">No answer has those words. Try one word, like share or video.</p>}</aside>
}
function BrandKit() {
  const { user, setUser, say } = useApp(), b = { colors: [], heading: '', body: '', logos: [], ...user.brand }, [c, setC] = useState('#ff5a36'), [own, setOwn] = useState([])
  useEffect(() => { api.get('/uploads').then(l => { addMine(l); setOwn(Object.keys(mineList(l))) }).catch(() => {}) }, [])
  const put = x => api.put('/brand', { ...b, ...x }).then(brand => setUser({ ...user, brand })).catch(say)
  const F = ({ k, label }) => <Field label={label}><select value={b[k]} onChange={e => put({ [k]: e.target.value })} style={{ fontFamily: b[k] }}><option value="">Not set</option>{own.length > 0 && <optgroup label="Uploaded">{own.map(f => <option key={f}>{f}</option>)}</optgroup>}{b[k] && ![...own, ...FONTS].includes(b[k]) && <option>{b[k]}</option>}{FONTS.map(f => <option key={f}>{f}</option>)}</select></Field>
  return <><h1>Brand kit</h1><p className="lead">Your colours, fonts and logos show up in the editor’s Brand panel, ready to apply.</p>
    <h2>Colours</h2><div className="brand-colors">{b.colors.map(x => <div key={x}><i style={{ background: x }} /><small>{x}</small><button className="icon" onClick={() => put({ colors: b.colors.filter(y => y !== x) })} aria-label={'Remove ' + x}><X size={14} /></button></div>)}<div className="row"><Color value={c} onChange={setC} label="New brand colour" /><button className="btn" disabled={b.colors.includes(c)} onClick={() => put({ colors: [...b.colors, c] })}>Add colour</button></div></div>
    <h2>Fonts</h2><div className="row"><F k="heading" label="Headings" /><F k="body" label="Body text" /></div>
    <h2>Logos</h2><div className="logos">{b.logos.map(l => <div key={l}><img src={l} alt="Logo" /><button className="icon" onClick={() => put({ logos: b.logos.filter(y => y !== l) })} aria-label="Remove logo"><X size={14} /></button></div>)}<label className="btn"><Upload size={16} />Add a logo<input type="file" hidden accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={async e => { const f = e.target.files[0]; e.target.value = ''; if (f) try { const u = await upload(f); put({ logos: [...b.logos, u.url] }) } catch (x) { say(x) } }} /></label></div></>
}
function Planner({ designs }) {
  const { say } = useApp(), [plans, setPlans] = useState([]), [m, setM] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1)), [day, setDay] = useState(null)
  const get = () => api.get('/plans').then(setPlans).catch(say)
  useEffect(() => { get() }, [])
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const days = useMemo(() => { const s = new Date(m); s.setDate(1 - (m.getDay() + 6) % 7); return Array.from({ length: 42 }, (_, i) => new Date(s.getFullYear(), s.getMonth(), s.getDate() + i)) }, [m])
  const step = n => setM(new Date(m.getFullYear(), m.getMonth() + n, 1)), mine = designs?.filter(d => !d.trashed) || []
  return <><div className="row between"><h1>{m.toLocaleDateString('en', { month: 'long', year: 'numeric' })}</h1><div className="row"><button className="icon" onClick={() => step(-1)} aria-label="Previous month"><ChevronLeft /></button><button className="icon" onClick={() => step(1)} aria-label="Next month"><ChevronRight /></button></div></div>
    <p className="lead">Plan what goes out and when. This is a calendar only: it does not post to social networks for you.</p>
    <div className="cal">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <b key={d}>{d}</b>)}{days.map(d => { const k = iso(d), ps = plans.filter(p => p.day === k); return <button key={k} className={(d.getMonth() !== m.getMonth() ? 'off ' : '') + (k === iso(new Date()) ? 'today' : '')} onClick={() => setDay(k)} aria-label={`${k}, ${ps.length} planned`}><span>{d.getDate()}</span>{ps.slice(0, 3).map(p => <em key={p.id}>{p.title}</em>)}</button> })}</div>
    {day && <Modal title={new Date(day + 'T12:00').toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })} onClose={() => setDay(null)}>
      {plans.filter(p => p.day === day).map(p => <div key={p.id} className="plan">{p.thumb && <img src={p.thumb} alt="" />}<div><Link to={'/design/' + p.design}><b>{p.title}</b></Link><small>{p.channel}</small><p>{p.caption}</p></div><button className="icon" onClick={() => api.del('/plans/' + p.id).then(get).catch(say)} aria-label="Remove from planner"><Trash2 size={16} /></button></div>)}
      {mine.length ? <form onSubmit={e => { e.preventDefault(); const f = e.target; api.post('/plans', { ...Object.fromEntries(new FormData(f)), day }).then(() => { f.reset(); get() }).catch(say) }}><Field label="Design"><select name="design" required>{mine.map(d => <option key={d.id} value={d.id}>{d.title}</option>)}</select></Field><Field label="Where"><input name="channel" placeholder="Newsletter" maxLength={40} /></Field><Field label="Caption"><textarea name="caption" rows={3} maxLength={2000} /></Field><button className="btn main">Add to this day</button></form> : <p>Make a design first, then plan it here.</p>}</Modal>}</>
}
