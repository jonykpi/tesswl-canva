import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { LayoutTemplate, Shapes, Type, ImagePlus, PenTool, Palette, FolderOpen, MessageSquare, Table2, Film, Undo2, Redo2, Play, Download as Dl, Share2, Scaling, History as Hist, Keyboard, Copy, Trash2, House, Pencil, Eye, ChevronDown, ChevronLeft, ChevronRight, Cloud, CloudAlert, CloudUpload, FilePlus2, Upload, PanelBottom, Ruler, Star, FolderInput, Printer, Replace, Info, NotebookPen, Timer as Tm, LayoutGrid, Maximize, CircleQuestionMark, Check, X, Link2, CalendarPlus, Lock, Pause, RotateCcw, Plus, Minus } from 'lucide-react'
import { useApp } from '../app-context.js'
import { api, upload } from '../api.js'
import { isFont, uploadFonts } from '../lib/fontfile.js'
import { addMine } from '../lib/fonts.js'
import { Studio } from '../lib/studio.js'
import { Live } from '../doc/live.js'
import Peers from '../editor/Peers.jsx'
import Timeline from '../editor/Timeline.jsx'
import { printDesign } from '../lib/print.js'
import { Modal } from '../ui.jsx'
import { Pop } from '../home/parts.jsx'
import { Details, Move } from '../home/dialogs.jsx'
import Inspector, { docColors, EDIT, PAGE } from '../editor/Inspector.jsx'
import { AnimatePanel, PageMotion } from '../editor/Motion.jsx'
import { CropDialog, EditPanel, EraseDialog } from '../editor/PhotoTools.jsx'
import { EffectsPanel, FontPanel } from '../editor/TextTools.jsx'
import { ColourPanel, ContextMenu, FloatBar, OrderRow, Toolbar, about, partsFor } from '../editor/Bar.jsx'
import { GridView, PageStrip } from '../editor/Pages.jsx'
import * as P from '../editor/Panels.jsx'
import * as D from '../editor/Dialogs.jsx'
import '../home/home.css'
import '../editor/editor.css'

const LEFT = { gone: 'This design is no longer open to you. It may have been deleted, or the owner turned editing off.', login: 'You are logged out. Log in again to keep working on this design.' }
const TABS = [['templates', 'Templates', LayoutTemplate], ['elements', 'Elements', Shapes], ['text', 'Text', Type], ['brand', 'Brand', Palette], ['uploads', 'Uploads', ImagePlus], ['tools', 'Tools', PenTool], ['projects', 'Projects', FolderOpen], ['bulk', 'Bulk', Table2]]
const NAMES = { ...Object.fromEntries(TABS.map(t => [t[0], t[1]])), comments: 'Comments', find: 'Find and replace', font: 'Font', effects: 'Effects', ...Object.fromEntries(Object.entries(EDIT).map(([k, v]) => [k, v[0]])) }
const TINT = ['colour', 'fxcolour', 'background'], SIDE = k => k in EDIT || k === 'font' || k === 'effects' || TINT.includes(k)
const MODES = { edit: ['Editing', 'Make changes', Pencil], comment: ['Commenting', 'Leave feedback', MessageSquare], view: ['Viewing', 'Look only', Eye] }
const stored = k => { try { return localStorage.getItem(k) } catch { return null } }
const small = () => innerWidth <= 820

const B = ({ icon: I, label, ...p }) => <button className="icon" title={label} aria-label={label} {...p}><I size={19} /></button>
const M = ({ icon: I, on, k, tick: t, off, children }) => <button onClick={on} disabled={off}><I size={17} />{children}{t && <Check size={16} className="tickmark" />}{k && <kbd>{k}</kbd>}</button>

export default function Editor() {
  const { id } = useParams()
  return <EditorInner key={id} id={id} />
}
function EditorInner({ id }) {
  const { user, say } = useApp(), nav = useNavigate()
  const [, tick] = useReducer(n => n + 1, 0), [s, setS] = useState(null), [meta, setMeta] = useState(null), [title, setTitle] = useState(''), [tab, setTab] = useState(() => (small() ? null : 'elements')), [dlg, setDlg] = useState(null), [ups, setUps] = useState([]), [upKind, setUpKind] = useState(''), [upBusy, setUpBusy] = useState(false), [bgBusy, setBgBusy] = useState(false), [err, setErr] = useState(null)
  const [mode, setMode] = useState('edit'), [wide, setWide] = useState(() => Math.min(560, Math.max(260, +stored('tessel-side') || 330))), [marks, setMarks] = useState({}), [strip, setStrip] = useState(true), [tl, setTl] = useState(null), [notes, setNotes] = useState(false), [grid, setGrid] = useState(false), [ctx, setCtx] = useState(null), [folders, setFolders] = useState([]), [slot, setSlot] = useState(null)
  const el = useRef(), stage = useRef(), ref = useRef({ title: '', fit: true }), studio = useRef(), live = useRef(), files = useRef(), last = useRef('elements'), timer = useTimer(say)

  /* The server stores changes as they arrive. This makes sure everything so far is stored now. */
  const save = useCallback(async () => { studio.current?.flush(); await live.current?.save() }, []), saveNow = () => save().catch(say)
  useEffect(() => {
    let dead, l, ymeta, stale = false, timer
    const picture = () => { clearTimeout(timer); if (stale) { stale = false; studio.current.cover().then(thumb => thumb && api.put(`/designs/${id}/thumb`, { thumb })).catch(() => {}) } }
    const changed = () => { stale = true; clearTimeout(timer); timer = setTimeout(picture, 3000) }
    const named = () => { const t = ymeta.get('title') || 'Untitled design'; ref.current.title = t; setTitle(t) }
    const ready = () => {
      if (dead) return
      if (l.synced && !studio.current) {
        ymeta = l.doc.getMap('meta'); ymeta.observe(e => { if (!e.transaction.local) named() }); named()
        const st = studio.current = new Studio(el.current, l, { onEmit: tick, onChange: changed, onError: say })
        setS(st)
        if (import.meta.env.DEV) window.studio = st
      } else if (l.done && !studio.current) setErr(LEFT[l.state] || 'This design could not be opened.')
      tick()
    }
    api.get('/designs/' + id).then(d => {
      if (dead) return
      if (d.doc.kind === 'doc') return nav('/doc/' + id, { replace: true })
      setMeta({ ...d, doc: null }); l = live.current = new Live(id, () => l && ready())
    }).catch(e => !dead && setErr(e.message))
    api.get('/uploads').then(l => { addMine(l); setUps(l) }).catch(() => {})
    const leave = e => { studio.current?.flush(); if (l?.pending) { l.save().catch(() => {}); e.preventDefault() } }
    addEventListener('beforeunload', leave)
    return () => { removeEventListener('beforeunload', leave); const st = studio.current; st?.flush(); dead = true; if (st) picture(); st?.dispose(); l?.destroy(); studio.current = live.current = null }
  }, [id])
  const lv = live.current, ended = !!s && !!lv?.done, state = !lv || lv.done ? 'Not saved' : lv.state === 'live' ? (lv.pending || s?.dirty ? 'Saving' : 'Saved') : lv.pending ? 'Offline. Your changes are kept here until you reconnect' : 'Offline. Trying to reconnect'
  useEffect(() => { if (ended) { s.flush(); s.canvas.discardActiveObject(); s.setMode('view'); setTab(null); setDlg('ended') } }, [ended])
  const leaveTo = e => { s?.flush(); if (lv?.pending && lv.state !== 'live') { e.preventDefault(); setDlg('leave') } }
  const myCopy = async () => { try { s.flush(); const x = await api.post('/designs', { title: (title + ' (my version)').slice(0, 200), doc: s.doc, thumb: await s.cover() }); nav('/design/' + x.id) } catch (e) { say(e) } }

  const fit = () => { const b = stage.current; if (!b?.clientWidth) return; ref.current.fit = true; const pad = small() ? 24 : 90, k = Math.min((b.clientWidth - pad) / s.width, (b.clientHeight - pad) / s.height, 2); if (Math.abs(k - s.zoom) > .0005) s.setZoom(k) }
  const zoom = z => { ref.current.fit = false; s.setZoom(z) }
  // The page keeps fitting while panels open and close, until someone zooms by hand.
  useEffect(() => { if (!s) return; fit(); const o = new ResizeObserver(() => ref.current.fit && !s.dead && fit()); o.observe(stage.current); return () => o.disconnect() }, [s])
  useEffect(() => {
    if (!s) return
    const menu = ({ e, target }) => { if (e.button !== 2 || s.mode !== 'select') return; if (target && !s.selected.includes(target)) s.canvas.setActiveObject(target); else if (!target) s.canvas.discardActiveObject(); s.canvas.requestRenderAll(); setCtx({ x: e.clientX, y: e.clientY }) }
    s.canvas.on('mouse:down', menu); return () => s.canvas.off('mouse:down', menu)
  }, [s])
  useEffect(() => { if (s && ref.current.fit) fit() }, [s?.width, s?.height]) // someone else may resize the design
  const lock = mode !== 'edit' || ended, timeline = !!s && !grid && (tl ?? s.clips.length > 0) // opens by itself when the page has a clip
  useEffect(() => { s?.showTimeline(timeline) }, [s, timeline])
  const changeMode = m => { s.flush(); s.canvas.discardActiveObject(); s.setMode(m === 'edit' ? 'select' : 'view'); setMode(m); setTab(m === 'comment' ? 'comments' : m === 'edit' && !small() ? 'elements' : null) }
  const addFonts = async files => {
    setUpBusy(true)
    const { added, notes } = await uploadFonts(files, ups)
    addMine(added); setUps(l => [...added, ...l]); setUpBusy(false)
    const names = [...new Set(added.map(u => u.font.family))]
    if (names.length || notes.length) say([names.length && `Added ${names.join(', ')}.`, ...notes].filter(Boolean).join(' '))
    if (names.length && s?.active && about(s).text) { setTab('font'); await s.refont({}) }
  }
  const addFiles = async (every, at) => {
    const made = [], files = every.filter(f => !isFont(f)); if (files.length < every.length) await addFonts(every.filter(isFont))
    if (!files.length) return
    setUpBusy(true)
    for (const f of files) try { const u = await upload(f); made.push(u); setUps(l => [u, ...l]); if (at) await s.addMedia(u, at === true ? undefined : at) } catch (e) { say(e) }
    setUpBusy(false)
    return made
  }
  useEffect(() => {
    if (!s) return
    const typing = t => /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable
    const key = e => {
      if (typing(e.target) || dlg || ctx || s.active?.isEditing || e.target.closest?.('.pop')) return
      const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), step = e.shiftKey ? 10 : 1
      if (k === ' ' && !c && timeline && e.target.tagName !== 'BUTTON') { e.preventDefault(); return s.playing ? s.pause() : s.play() }
      if (lock && !(c ? '=+-0sf' : 'pagedownpageup').includes(k)) return
      if (k === 's' && !c && timeline) { e.preventDefault(); return void s.splitClip().catch(say) }
      const f = c ? { z: () => (e.shiftKey ? s.redo() : s.undo()), y: () => s.redo(), c: () => s.copy(), x: () => s.copy().then(() => s.remove()), d: () => s.duplicate(), g: () => (e.shiftKey ? s.ungroup() : s.group()), a: () => s.selectAll(), s: saveNow, f: () => setTab('find'), '=': () => zoom(s.zoom * 1.2), '+': () => zoom(s.zoom * 1.2), '-': () => zoom(s.zoom / 1.2), 0: fit }[k]
        : { delete: () => s.remove(), backspace: () => s.remove(), arrowleft: () => s.nudge(-step, 0), arrowright: () => s.nudge(step, 0), arrowup: () => s.nudge(0, -step), arrowdown: () => s.nudge(0, step), '[': () => s.order('down'), ']': () => s.order('up'), t: () => s.addText(), r: () => s.addShape('Square'), c: () => s.addShape('Circle'), l: () => s.addLine('line'), pagedown: () => s.goto(s.index + 1), pageup: () => s.goto(s.index - 1), escape: () => { if (s.recording) return s.record(false); if (s.look) return s.copyStyle(); s.setMode('select'); s.canvas.discardActiveObject(); s.canvas.requestRenderAll() } }[k]
      if (f && !(e.target.tagName === 'BUTTON' && k === 'backspace')) { e.preventDefault(); f() }
    }
    const paste = e => { if (lock || typing(e.target) || dlg || s.active?.isEditing) return; const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); addFiles(fs, true) } else if (s.clip) s.paste(); else { const t = e.clipboardData?.getData('text/plain'); if (t) s.addText({ text: t.slice(0, 5000), size: .04 }) } }
    const wheel = e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(s.zoom * Math.exp(-e.deltaY / 400)) } }
    const st = stage.current
    addEventListener('keydown', key); addEventListener('paste', paste); st.addEventListener('wheel', wheel, { passive: false })
    return () => { removeEventListener('keydown', key); removeEventListener('paste', paste); st.removeEventListener('wheel', wheel) }
  }, [s, dlg, lock, ctx, timeline])

  const drop = e => {
    e.preventDefault()
    if (!s || lock || grid) return
    const b = el.current.getBoundingClientRect(), at = { x: (e.clientX - b.left) / s.zoom, y: (e.clientY - b.top) / s.zoom }, raw = e.dataTransfer.getData('application/x-tessel')
    if (e.dataTransfer.files.length) return addFiles([...e.dataTransfer.files], at)
    if (raw) { const d = JSON.parse(raw); d.kind === 'media' ? s.addMedia(d.u, at).catch(say) : d.kind === 'frame' ? s.addFrame(d.n, at) : s.addShape(d.n, undefined, at) }
  }
  const removeBg = async () => { const o = s.active; setBgBusy(true); try { const u = await D.removeBackground(o); setUps(l => [u, ...l]); await s.replaceSource(o, u.url) } catch (e) { say(e) } setBgBusy(false) }
  const split = async () => { setBgBusy(true); try { const r = await D.splitLayers(s, s.active); setUps(l => [...r.map(x => x.up), ...l]); setTab('position'); say(`Split into ${r.length} pieces and a backdrop`) } catch (e) { say(e) } setBgBusy(false) }
  /* Arriving from "Edit a photo" or "Split a picture": select the picture, then do what was asked. */
  const start = useLocation().state?.start
  useEffect(() => {
    if (!s || !start) return
    nav('.', { replace: true, state: null })
    s.queue.then(() => { const o = s.canvas.getObjects()[0]; if (!o || s.dead) return; s.canvas.setActiveObject(o); s.canvas.requestRenderAll(); if (start === 'split') split() })
  }, [s])
  const addUp = u => setUps(l => [u, ...l])
  const open = d => { if (d === 'timeline') return setTl(true); s.pause(); s.flush(); setDlg(d) }
  const swatches = s ? [...new Set([...(user.brand.colors || []), ...docColors(s)])].slice(0, 20) : []
  if (err) return <div className="center"><div><p>{err}</p><Link className="btn" to="/">Go to your designs</Link></div></div>

  /* What the side panel shows. A settings panel gives way when its item is no longer selected. */
  const isPart = tab && SIDE(tab), ok = s && (!isPart || partsFor(s).includes(tab)), shown = !tab ? null : ok ? tab : isPart ? last.current : tab
  if (tab && !isPart) last.current = tab
  const pane = k => { if (s && s.mode !== 'select' && !lock) s.setMode('select'); setTab(shown === k ? null : k) }
  const comment = () => setTab('comments'), closeSide = () => { setTab(isPart && shown === tab && !small() ? last.current : null) }
  const act = (p, msg) => p.then(() => Promise.all([api.get(`/designs/${id}?peek=1`), api.get('/folders')])).then(([d, f]) => { setMeta({ ...d, doc: null }); setFolders(f); if (msg) say(msg) }).catch(say)
  const patch = (b, msg) => act(api.patch('/designs/' + id, b), msg)
  const facts = () => ({ ...meta, id, title, width: s.width, height: s.height, pages: s.pages.length, people: [meta.owner], links: [] })
  const more = k => api.get('/folders').then(f => { setFolders(f); open(k) }).catch(say)
  const copy = async () => { try { await save(); const x = await api.post(`/designs/${id}/duplicate`); say('This is the copy. The original is unchanged.'); nav('/design/' + x.id) } catch (e) { say(e) } }
  const trash = async () => { try { await api.patch('/designs/' + id, { trashed: true }); say('Moved to trash. You can restore it from there.'); nav('/') } catch (e) { say(e) } }
  const print = () => { s.flush(); say('Getting the pages ready to print'); printDesign(s.doc).catch(say) }
  const viewLink = async () => { try { let l = (await api.get(`/designs/${id}/shares`)).find(x => x.role === 'view'); if (!l) { await api.post(`/designs/${id}/shares`, { role: 'view' }); l = (await api.get(`/designs/${id}/shares`)).find(x => x.role === 'view') } await save(); await navigator.clipboard.writeText(`${location.origin}/s/${l.token}`).then(() => say('View link copied. Anyone with it can look at this design.'), () => open('share')) } catch (e) { say(e) } }
  const drag = e => { const x0 = e.clientX, w0 = wide, el = e.currentTarget; el.setPointerCapture(e.pointerId); let w = w0; const mv = m => { w = Math.min(560, Math.max(260, w0 + m.clientX - x0)); setWide(w) }, up = () => { el.removeEventListener('pointermove', mv); try { localStorage.setItem('tessel-side', w) } catch { /* private window */ } }; el.addEventListener('pointermove', mv); el.addEventListener('lostpointercapture', up, { once: true }) }
  const nameOf = k => (k === 'fxcolour' ? 'Effect colour' : k === 'background' ? 'Page colour' : k === 'colour' ? (about(s).text ? 'Text colour' : about(s).line ? 'Line colour' : 'Fill colour') : NAMES[k])
  const Mode = MODES[mode], CloudIcon = state === 'Saved' ? Cloud : state === 'Saving' ? CloudUpload : CloudAlert, mark = k => setMarks({ ...marks, [k]: !marks[k] })
  const panel = shown && s && <>
    {shown === 'templates' && <P.TemplatesPanel s={s} />}{shown === 'elements' && <P.ElementsPanel s={s} toUploads={k => { setUpKind(k); setTab('uploads') }} />}{shown === 'text' && <P.TextPanel s={s} />}{shown === 'uploads' && <P.UploadsPanel s={s} list={ups} setList={setUps} addFiles={addFiles} busy={upBusy} kind={upKind} setKind={setUpKind} />}{shown === 'tools' && <P.DrawPanel s={s} swatches={swatches} />}{shown === 'brand' && <P.BrandPanel s={s} />}{shown === 'projects' && <P.ProjectsPanel s={s} id={id} />}{shown === 'bulk' && <P.DataPanel s={s} />}{shown === 'find' && <P.DataPanel s={s} part="find" />}{shown === 'comments' && <P.CommentsPanel s={s} id={id} />}
    {shown === 'font' && <FontPanel s={s} brand={user.brand} say={say} ups={ups} setUps={setUps} addFonts={addFonts} busy={upBusy} />}{shown === 'effects' && <EffectsPanel s={s} open={setTab} />}{TINT.includes(shown) && <ColourPanel key={shown + (s.active?.id || s.page.id)} s={s} kind={shown} swatches={swatches} brand={user.brand.colors} slot={slot} />}{shown in EDIT && (s.active || PAGE.includes(shown)) && <>{shown === 'position' ? <PositionPanel s={s} swatches={swatches} /> : shown === 'animate' ? <AnimatePanel s={s} page={() => { s.canvas.discardActiveObject(); s.canvas.requestRenderAll(); setTab('motion') }} /> : shown === 'motion' ? <PageMotion s={s} /> : shown === 'edit' ? <EditPanel key={s.active.id} {...{ s, removeBg, split, say, addUp }} busy={bgBusy} openDialog={open} open={setTab} /> : <Inspector s={s} swatches={swatches} part={shown} />}</>}</>

  return <div className={'editor' + (lock ? ' locked' : '') + (shown ? ' open' : '')}>
    <header className="ed-top bar"><Link className="icon" to="/" aria-label="Back to your designs" title="Home" onClick={leaveTo}><House size={20} /></Link>
      {s && <><Pop className="tb" label="File" button="File" panel="menu dmenu">{close => { const x = f => () => { close(); f() }; return <>
        <header><div><b>{title}</b><small>{s.width} × {s.height} px, by {meta.owner}</small></div>{!lock && <button className="icon" aria-label="Rename" title="Rename" onClick={() => { close(); setTimeout(() => document.querySelector('.bar .title').select(), 0) }}><Pencil size={16} /></button>}</header>
        <M icon={FilePlus2} on={x(() => nav('/', { state: { create: true } }))}>Create new design</M>{!lock && <M icon={Upload} on={x(() => files.current.click())}>Upload files</M>}<M icon={Copy} on={x(copy)}>Make a copy</M><hr />
        <M icon={PanelBottom} tick={strip} on={x(() => setStrip(!strip))}>Page thumbnails</M><M icon={Ruler} tick={marks.rulers} on={x(() => mark('rulers'))}>Rulers</M><M icon={LayoutGrid} tick={marks.grid} on={x(() => mark('grid'))}>Grid lines</M><M icon={Scaling} tick={marks.margins} on={x(() => mark('margins'))}>Margins</M><hr />
        <M icon={Cloud} k={state === 'Saved' ? 'All saved' : state} on={x(saveNow)}>Save</M>{meta.mine && <><M icon={Star} on={x(() => patch({ starred: !meta.starred }, meta.starred ? 'Star removed' : 'Starred'))}>{meta.starred ? 'Remove star' : 'Star'}</M><M icon={FolderInput} on={x(() => more('move'))}>Move to a folder</M></>}
        <M icon={Dl} on={x(() => open('download'))}>Download</M><M icon={Printer} on={x(print)}>Print</M><M icon={Hist} on={x(() => open('history'))} off={lock}>Version history</M><M icon={Info} on={x(() => more('details'))}>Details</M>{meta.mine && <M icon={Trash2} on={x(trash)}>Move to trash</M>}<hr />
        {!lock && <M icon={Replace} k="Ctrl F" on={x(() => setTab('find'))}>Find and replace</M>}<M icon={Keyboard} on={x(() => open('keys'))}>Keyboard shortcuts</M></> }}</Pop>
        {!lock && <button className="tb" onClick={() => open('resize')}>Resize</button>}
        <Pop className="tb" label={'Mode: ' + Mode[0]} button={<><ModeIcon m={mode} /><span className="wideonly">{Mode[0]}</span><ChevronDown size={15} /></>} panel="menu modes-menu">{close => Object.entries(MODES).map(([k, [n, d, I]]) => <button key={k} onClick={() => { close(); changeMode(k) }}><I size={18} /><span><b>{n}</b><small>{d}</small></span>{mode === k && <Check size={17} className="tickmark" />}</button>)}</Pop>
        <i className="div" />{!lock && <><B icon={Undo2} label="Undo" disabled={!s.canUndo} onClick={() => s.undo()} /><B icon={Redo2} label="Redo" disabled={!s.canRedo} onClick={() => s.redo()} /></>}
        <button className="icon save" title={state === 'Saved' ? 'All changes saved' : state} aria-label="Save now" onClick={saveNow}><CloudIcon size={20} /></button><small className={!/^Sav/.test(state) ? 'state' : 'state vh'} role="status">{state}</small></>}
      <span className="grow" />
      <input className="title" value={title} readOnly={lock} aria-label="Design name" maxLength={200} onChange={e => { setTitle(e.target.value); if (e.target.value.trim()) { ref.current.title = e.target.value; lv.doc.getMap('meta').set('title', e.target.value) } }} onKeyDown={e => e.key === 'Enter' && e.target.blur()} onBlur={() => { if (!title.trim()) setTitle(ref.current.title) }} />
      {s && <><Here s={s} me={lv?.me} /><span className="face" title={user.name}>{user.name[0].toUpperCase()}</span><B icon={MessageSquare} label="Comments" aria-pressed={shown === 'comments'} onClick={() => pane('comments')} /><button className="tb line" onClick={() => open('present')}><Play size={17} /><span className="wideonly">Present</span></button>
        <Pop className="btn sharebtn" label="Share" button={<><Share2 size={16} />Share</>} panel="menu sharepop">{close => { const x = f => () => { close(); f() }, A = ({ icon: I, on, children }) => <button onClick={x(on)}><span><I size={20} /></span>{children}</button>; return <>
          <h2>Share this design</h2>{meta.mine ? <><button className="btn main full" onClick={x(viewLink)}><Link2 size={17} />Copy view link</button><button className="btn full" onClick={x(() => open('share'))}><Lock size={16} />Manage who can open it</button></> : <p className="hint">{meta.owner} owns this design and decides who can open it.</p>}
          <div className="acts4"><A icon={Dl} on={() => open('download')}>Download</A><A icon={Play} on={() => open('present')}>Present</A><A icon={Printer} on={print}>Print</A><A icon={Copy} on={copy}>Copy</A>{meta.mine && <A icon={FolderInput} on={() => more('move')}>Move</A>}<A icon={CalendarPlus} on={() => nav('/planner')}>Planner</A></div></> }}</Pop></>}</header>
    <nav className="rail" aria-label="Tools">{!lock && TABS.map(([k, n, I]) => <button key={k} aria-pressed={shown === k} onClick={() => pane(k)}><I size={21} />{n}</button>)}</nav>
    {shown && <section className="panel" aria-label={nameOf(shown)} style={{ '--w': wide + 'px' }}><header><h2>{nameOf(shown)}</h2><span className="grow" /><span ref={setSlot} /><B icon={X} label="Close panel" onClick={closeSide} /></header><div className="panel-in">{panel}</div>
      <i className="grab" onPointerDown={drag} aria-hidden="true" /><button className="fold" aria-label="Hide panel" title="Hide panel" onClick={() => setTab(null)}><ChevronLeft size={16} /></button></section>}
    {!shown && !lock && <button className="fold shut" aria-label="Show panel" title="Show panel" onClick={() => setTab(last.current)}><ChevronRight size={16} /></button>}
    <div className="work">
      {s && !lock && !grid && <div className="ctxwrap"><Toolbar s={s} part={shown} open={k => setTab(shown === k ? last.current : k)} openDialog={open} removeBg={removeBg} busy={bgBusy} {...{ ups, addFiles, swatches }} /></div>}
      <div className={'stage' + (grid ? ' off' : '')} ref={stage} onContextMenu={e => e.preventDefault()} onDragOver={e => e.preventDefault()} onDrop={drop} onMouseDown={e => { if (s && (e.target === stage.current || e.target.className === 'mat')) { s.canvas.discardActiveObject(); s.canvas.requestRenderAll() } }}><div className="mat"><div className="sheet"><canvas ref={el} />
        {s && <>{marks.grid && <div className="gridlines" style={{ backgroundSize: `${s.unit * s.zoom / 12}px ${s.unit * s.zoom / 12}px` }} />}{marks.margins && <div className="margins" style={{ inset: s.unit * s.zoom * .06 }} />}{marks.rulers && <Rulers s={s} />}{!lock && <FloatBar s={s} comment={comment} stage={stage} />}<Peers s={s} stage={stage} /></>}</div></div></div>
      {s && grid && <GridView s={s} locked={lock} onOpen={() => setGrid(false)} openTab={setTab} />}
      {s && notes && !grid && <div className="notes"><label htmlFor="notes">Notes for page {s.index + 1}</label><textarea id="notes" key={s.page.id} rows={3} readOnly={lock} defaultValue={s.page.notes} placeholder="Only you see these while presenting. Press N to show them." onBlur={e => e.target.value !== (s.page.notes || '') && s.setPage({ notes: e.target.value })} /></div>}
      {timeline && <Timeline s={s} locked={lock} say={say} />}
      {s && strip && !grid && <PageStrip s={s} locked={lock} openTab={setTab} />}
      <footer className="foot">{s && <><button className="tb" aria-pressed={notes} onClick={() => setNotes(!notes)}><NotebookPen size={18} /><span className="wideonly">Notes</span></button><button className="tb" aria-pressed={timeline} disabled={grid} onClick={() => setTl(!timeline)}><Film size={18} /><span className="wideonly">Timeline</span></button><TimerButton t={timer} /><span className="grow" />
        <input type="range" className="zoomer" aria-label="Zoom" min={Math.log(.05)} max={Math.log(4)} step={.01} value={Math.log(s.zoom)} onChange={e => zoom(Math.exp(+e.target.value))} />
        <Pop className="tb zoom" label={`Zoom, ${Math.round(s.zoom * 100)}%`} button={Math.round(s.zoom * 100) + '%'} panel="menu tiny">{close => <><button onClick={() => { close(); fit() }}>Fit to screen</button>{[2, 1.5, 1, .75, .5, .25].map(z => <button key={z} onClick={() => { close(); zoom(z) }}>{z * 100}%</button>)}</>}</Pop>
        <button className="tb" aria-pressed={strip && !grid} onClick={() => (grid ? (setGrid(false), setStrip(true)) : setStrip(!strip))}><PanelBottom size={18} /><span className="wideonly">Pages</span></button><span className="count2">{s.index + 1} / {s.pages.length}</span>
        <B icon={LayoutGrid} label="Grid view" aria-pressed={grid} onClick={() => { s.flush(); setGrid(!grid) }} /><B icon={Maximize} label="Full screen" onClick={() => open('present')} /><B icon={CircleQuestionMark} label="Keyboard shortcuts" onClick={() => open('keys')} /></>}</footer></div>
    {ctx && <ContextMenu s={s} at={ctx} onClose={() => setCtx(null)} comment={comment} />}
    <input ref={files} type="file" hidden multiple accept="image/*,video/mp4,video/webm,audio/*" onChange={e => { const f = [...e.target.files]; e.target.value = ''; setTab('uploads'); setUpKind(''); addFiles(f) }} />
    {dlg === 'download' && <D.Download doc={s.doc} title={title} onClose={() => setDlg(null)} />}{dlg === 'share' && <D.Share id={id} onClose={() => setDlg(null)} />}{dlg === 'resize' && <D.Resize s={s} title={title} onClose={x => { setDlg(null); if (x) nav('/design/' + x); else setTimeout(fit, 50) }} />}{dlg === 'history' && <D.History id={id} s={s} save={save} onClose={() => setDlg(null)} />}{dlg === 'keys' && <D.Shortcuts onClose={() => setDlg(null)} />}{dlg === 'crop' && <CropDialog s={s} addUp={addUp} onClose={() => setDlg(null)} />}{dlg === 'erase' && <EraseDialog s={s} addUp={addUp} onClose={() => setDlg(null)} />}{dlg === 'present' && <D.Present doc={s.doc} start={s.index} onClose={() => setDlg(null)} />}
    {dlg === 'move' && <Move d={facts()} p={{ folders, act }} onClose={() => setDlg(null)} />}{dlg === 'details' && <Details d={facts()} p={{ folders }} onClose={() => setDlg(null)} />}
    {dlg === 'leave' && <Modal title="Some changes are not saved" onClose={() => setDlg(null)}><p>You are offline, and leaving now loses what you changed since the connection dropped. Stay until it is back, or leave without those changes.</p><div className="row end"><button className="btn" onClick={() => nav('/')}>Leave without them</button><button className="btn main" onClick={() => setDlg(null)}>Stay</button></div></Modal>}
    {dlg === 'ended' && ended && <Modal title={{ replaced: 'A newer copy exists', gone: 'Editing has ended', login: 'You are logged out' }[lv.state] || 'Editing has stopped'} onClose={() => setDlg(null)}><p>{lv.state === 'replaced' ? 'This design was changed in another way while you were disconnected, so your copy can no longer be merged with it.' : LEFT[lv.state] || 'Something went wrong with this design. Load it again to carry on.'}</p><div className="row end">{lv.state !== 'login' && <button className="btn" onClick={myCopy}>Keep mine as a copy</button>}{lv.state === 'gone' ? <button className="btn main" onClick={() => nav('/')}>Go to your designs</button> : <button className="btn main" onClick={() => location.reload()}>{lv.state === 'login' ? 'Log in' : 'Load the current one'}</button>}</div></Modal>}
  </div>
}
function PositionPanel({ s, swatches }) {
  const [tab, set] = useState('arrange')
  return <><div className="tabs small"><button aria-pressed={tab === 'arrange'} onClick={() => set('arrange')}>Arrange</button><button aria-pressed={tab === 'layers'} onClick={() => set('layers')}>Layers</button></div>
    {tab === 'layers' ? <P.LayersPanel s={s} /> : <>{!s.active.locked && <OrderRow s={s} />}<Inspector s={s} swatches={swatches} part="position" /></>}</>
}
/* Everyone else in the design. Choosing someone goes to the page they are on. */
function Here({ s, me }) {
  const list = [...new Map(s.others().filter(p => p.user.id !== me?.id).map(p => [p.user.id, p])).values()]
  return list.length > 0 && <span className="here" role="group" aria-label="Also here">{list.slice(0, 5).map(p => { const i = s.pages.findIndex(x => x.id === p.at.page), t = p.user.name + (i < 0 ? ' is here' : ` is on page ${i + 1}`); return <button key={p.key} title={t} aria-label={t + '. Go there'} style={{ background: p.user.color }} onClick={() => i >= 0 && s.goto(i)}>{p.user.name[0].toUpperCase()}</button> })}{list.length > 5 && <i>+{list.length - 5}</i>}</span>
}
const ModeIcon = ({ m }) => { const I = MODES[m][2]; return <I size={16} /> }
function Rulers({ s }) {
  const step = [5, 10, 20, 50, 100, 200, 500, 1000, 2000].find(n => n * s.zoom >= 56) || 5000
  const Side = ({ size, dir }) => <div className={'ruler ' + dir}>{Array.from({ length: Math.floor(size / step) + 1 }, (_, i) => <span key={i} style={{ [dir === 'h' ? 'left' : 'top']: i * step * s.zoom }}>{i * step}</span>)}</div>
  return <div aria-hidden="true"><Side size={s.width} dir="h" /><Side size={s.height} dir="v" /></div>
}
/* A countdown for workshops and talks. */
function useTimer(say) {
  const [t, set] = useState({ total: 300, left: 300, end: 0 })
  useEffect(() => {
    if (!t.end) return
    const i = setInterval(() => { const left = Math.max(0, Math.ceil((t.end - Date.now()) / 1000)); if (left) set(x => (x.end ? { ...x, left } : x)); else { set(x => ({ ...x, left: x.total, end: 0 })); say('Time is up') } }, 250)
    return () => clearInterval(i)
  }, [t.end])
  return { ...t, add: n => set(x => { const total = Math.min(5940, Math.max(30, x.left + n)); return { ...x, left: total, total, end: x.end ? Date.now() + total * 1000 : 0 } }), toggle: () => set(x => ({ ...x, end: x.end ? 0 : Date.now() + x.left * 1000 })), reset: () => set(x => ({ ...x, left: x.total, end: 0 })) }
}
function TimerButton({ t }) {
  const text = `${Math.floor(t.left / 60)}:${String(t.left % 60).padStart(2, '0')}`
  return <Pop className="tb" label={t.end ? 'Timer, ' + text : 'Timer'} button={<><Tm size={18} />{t.end ? text : <span className="wideonly">Timer</span>}</>} panel="menu timer">{() => <><div className="row between"><button className="icon" aria-label="One minute less" onClick={() => t.add(-60)}><Minus size={18} /></button><b>{text}</b><button className="icon" aria-label="One minute more" onClick={() => t.add(60)}><Plus size={18} /></button></div><div className="two"><button className="btn main" onClick={t.toggle}>{t.end ? <Pause size={16} /> : <Play size={16} />}{t.end ? 'Pause' : 'Start'}</button><button className="btn" onClick={t.reset}><RotateCcw size={16} />Reset</button></div></>}</Pop>
}
