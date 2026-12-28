import { useEffect, useReducer, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { EditorContent, useEditor } from '@tiptap/react'
import { Undo2, Redo2, Bold, Italic, Underline, Strikethrough, Code, Link2, Highlighter, List, ListOrdered, ListChecks, Quote, AlignLeft, AlignCenter, AlignRight, AlignJustify, ImagePlus, Table2, Minus, SeparatorHorizontal, Shapes, Heading1, Heading2, Heading3, Pilcrow, SquareCode, RemoveFormatting, Search, MessageSquare, ListTree, Settings2, History as Hist, Share2, Download as Dl } from 'lucide-react'
import { useApp } from '../app-context.js'
import { api, upload } from '../api.js'
import { FONTS } from '../lib/catalog.js'
import Collaboration from '@tiptap/extension-collaboration'
import CollaborationCaret from '@tiptap/extension-collaboration-caret'
import { extensions, cleanStyle, docThumb, STYLE } from '../doc/schema.js'
import { Live } from '../doc/live.js'
import { download } from '../doc/output.js'
import { CommentsPanel } from '../editor/Panels.jsx'
import { Share, History } from '../editor/Dialogs.jsx'
import { Field, Mark, Modal, Slider } from '../ui.jsx'

export default function DocPage() { const { id } = useParams(); return <Loader key={id} id={id} /> }
const LEFT = { gone: 'This document is no longer open to you. It may have been deleted, or the owner turned editing off.', login: 'You are logged out. Log in again to keep working on this document.' }
/* Connects first, and shows the editor once the current text has arrived. */
function Loader({ id }) {
  const [live, setLive] = useState(null), [err, setErr] = useState(null), [, tick] = useReducer(n => n + 1, 0), nav = useNavigate()
  useEffect(() => {
    let on = true, l
    api.get(`/designs/${id}`).then(d => {
      if (!on) return
      if (d.doc.kind !== 'doc') return nav('/design/' + id, { replace: true })
      l = new Live(id, () => on && tick()); l.info = { id, mine: d.mine }; setLive(l)
    }).catch(e => on && setErr(e.message))
    return () => { on = false; l?.destroy() }
  }, [])
  const why = err || (!live?.synced && live?.done && (LEFT[live.state] || 'This document could not be opened.'))
  if (why) return <div className="center"><div><p>{why}</p><Link className="btn" to="/">Go to your designs</Link></div></div>
  return live?.synced ? <DocEditor live={live} /> : <div className="center muted">{live?.state === 'offline' ? 'No connection. Trying again' : 'Loading'}</div>
}
export const paperStyle = s => ({ '--dh': `"${s.heading}", sans-serif`, fontFamily: `"${s.body}", sans-serif`, fontSize: s.size })

/* Every match, found per block so a word split by formatting is still one match. */
const matches = (editor, q) => {
  const out = [], k = q.toLowerCase()
  if (k) editor.state.doc.descendants((n, pos) => { if (n.isTextblock) { const t = n.textBetween(0, n.content.size, undefined, '\ufffc').toLowerCase(); for (let i = t.indexOf(k); i >= 0; i = t.indexOf(k, i + k.length)) out.push({ from: pos + 1 + i, to: pos + 1 + i + k.length }); return false } })
  return out
}

function DocEditor({ live }) {
  const { say, user } = useApp(), nav = useNavigate(), { id, mine } = live.info, ymeta = live.doc.getMap('meta'), ystyle = live.doc.getMap('style'), start = useLocation().state?.start
  const [, tick] = useReducer(n => n + 1, 0), [title, setTitle] = useState(() => ymeta.get('title') || 'Untitled document'), [dlg, setDlg] = useState(null), [side, setSide] = useState(() => (innerWidth > 820 ? 'outline' : null)), [slash, setSlash] = useState(0), [hideSlash, setHide] = useState(null), [busy, setBusy] = useState(false)
  const ed = useRef(), keys = useRef(() => false), pick = useRef()
  const styleNow = () => ({ ...STYLE, ...cleanStyle(ystyle.toJSON()) }), style = styleNow(), docNow = () => ({ kind: 'doc', content: ed.current.getJSON(), style: styleNow() })
  const save = () => live.save(), state = live.done ? 'Not saved' : live.state === 'live' ? (live.pending ? 'Saving' : 'Saved') : live.pending ? 'Offline. Your changes are kept here until you reconnect' : 'Offline. Trying to reconnect'
  const addImages = async (files, pos) => {
    const list = [...files].filter(f => f.type.startsWith('image/'))
    if (!list.length) return
    setBusy(true)
    for (const f of list) try { const u = await upload(f); const node = { type: 'image', attrs: { src: u.url, alt: u.name.replace(/\.\w+$/, '') } }; pos === undefined ? ed.current.chain().focus().insertContent(node).run() : ed.current.chain().focus().insertContentAt(pos, node).run() } catch (e) { say(e) }
    setBusy(false)
  }
  const editor = useEditor({
    extensions: [...extensions(true, true), Collaboration.configure({ document: live.doc }), CollaborationCaret.configure({ provider: { awareness: live.awareness }, user: live.me })], onTransaction: tick,
    onContentError: () => say('Part of this document could not be read.', true),
    editorProps: {
      attributes: { 'aria-label': 'Document text', role: 'textbox', 'aria-multiline': 'true', spellcheck: 'true' },
      handleKeyDown: (_v, e) => keys.current(e),
      handlePaste: (_v, e) => { const f = e.clipboardData?.files; if (f?.length && !e.clipboardData.getData('text/html')) { addImages(f); return true } return false },
      handleDrop: (v, e, _s, moved) => { if (moved || !e.dataTransfer?.files.length) return false; addImages(e.dataTransfer.files, v.posAtCoords({ left: e.clientX, top: e.clientY })?.pos); return true }
    }
  })
  ed.current = editor
  useEffect(() => {
    if (import.meta.env.DEV) window.docEditor = editor
    const leave = e => { if (live.pending) e.preventDefault() }
    const key = e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && ['s', 'f', 'k'].includes(e.key.toLowerCase()) && !document.querySelector('dialog[open]')) { e.preventDefault(); e.key.toLowerCase() === 's' ? save().catch(say) : e.key.toLowerCase() === 'f' ? setSide('find') : setDlg('link') } }
    addEventListener('beforeunload', leave); addEventListener('keydown', key)
    return () => { removeEventListener('beforeunload', leave); removeEventListener('keydown', key) }
  }, [editor])
  useEffect(() => {
    if (!editor) return
    let timer, stale = false
    const picture = () => { clearTimeout(timer); if (!stale) return; stale = false; docThumb(docNow()).then(thumb => api.put(`/designs/${id}/thumb`, { thumb })).catch(() => {}) }
    live.onLocal = () => { stale = true; clearTimeout(timer); timer = setTimeout(picture, 4000) }
    const named = (_e, t) => { if (!t.local) setTitle(ymeta.get('title') || '') }, styled = () => tick()
    ymeta.observe(named); ystyle.observe(styled)
    return () => { live.onLocal = null; ymeta.unobserve(named); ystyle.unobserve(styled); picture() }
  }, [editor])
  useEffect(() => { if (live.done && editor) { editor.setEditable(false); setDlg('ended') } }, [live.done, editor])
  useEffect(() => { if (!start || !editor) return; nav('.', { replace: true, state: null }); start === 'print' ? setTimeout(() => print(), 400) : setDlg('download') }, [editor])
  if (!editor) return null

  const c = () => editor.chain().focus(), is = (n, a) => editor.isActive(n, a), inTable = is('table')
  const restyle = x => live.doc.transact(() => Object.entries(cleanStyle({ ...styleNow(), ...x })).forEach(([k, v]) => ystyle.get(k) !== v && ystyle.set(k, v)))
  const leaveTo = e => { if (live.pending && live.state !== 'live') { e.preventDefault(); setDlg('leave') } }
  const mineCopy = async () => { try { const doc = docNow(), x = await api.post('/designs', { title: (title + ' (my version)').slice(0, 200), doc, thumb: await docThumb(doc).catch(() => null) }); nav('/doc/' + x.id) } catch (e) { say(e) } }
  const BLOCKS = [['Text', Pilcrow, q => q.setParagraph()], ['Large heading', Heading1, q => q.setHeading({ level: 1 })], ['Heading', Heading2, q => q.setHeading({ level: 2 })], ['Small heading', Heading3, q => q.setHeading({ level: 3 })], ['Bullet list', List, q => q.toggleBulletList()], ['Numbered list', ListOrdered, q => q.toggleOrderedList()], ['Checklist', ListChecks, q => q.toggleTaskList()], ['Quote', Quote, q => q.toggleBlockquote()], ['Code', SquareCode, q => q.toggleCodeBlock()], ['Table', Table2, q => q.insertTable({ rows: 3, cols: 3, withHeaderRow: true })], ['Picture', ImagePlus, q => { q.run(); pick.current.click(); return null }], ['Design from Tessel', Shapes, q => { q.run(); setDlg('design'); return null }], ['Divider', Minus, q => q.setHorizontalRule()], ['Page break', SeparatorHorizontal, q => q.insertContent([{ type: 'pageBreak' }, { type: 'paragraph' }])]]

  /* The "/" menu */
  const { $from, empty } = editor.state.selection, typed = empty && $from.parent.type.name === 'paragraph' ? $from.parent.textContent.match(/^\/([\w ]{0,20})$/) : null, at = $from.start()
  const found = typed && hideSlash !== at && editor.isFocused ? BLOCKS.filter(b => b[0].toLowerCase().includes(typed[1].toLowerCase())) : []
  const cur = Math.min(slash, found.length - 1), run = b => { setSlash(0); b[2](c().deleteRange({ from: at, to: $from.end() }))?.run() }
  keys.current = e => {
    if (!found.length) { if (e.key === '/') { setHide(null); setSlash(0) } return false }
    if (e.key === 'ArrowDown') { setSlash((cur + 1) % found.length); return true }
    if (e.key === 'ArrowUp') { setSlash((cur - 1 + found.length) % found.length); return true }
    if (e.key === 'Enter' || e.key === 'Tab') { run(found[cur]); return true }
    if (e.key === 'Escape') { setHide(at); return true }
    return false
  }
  let menuAt = null
  if (found.length) try { const r = editor.view.coordsAtPos(at); menuAt = { left: Math.min(r.left, innerWidth - 250), ...(r.bottom + 330 > innerHeight ? { bottom: innerHeight - r.top + 6 } : { top: r.bottom + 6 }) } } catch { /* view not ready */ }

  const heads = []
  editor.state.doc.descendants((n, pos) => { if (n.type.name === 'heading') { heads.push({ pos, level: n.attrs.level, text: n.textContent }); return false } return !n.isTextblock })
  const goTo = (from, to = from) => { editor.chain().setTextSelection({ from, to }).run(); const n = editor.view.domAtPos(from).node, el = n.nodeType === 1 ? n : n.parentElement; el?.scrollIntoView({ block: 'center' }) }
  const words = editor.storage.characterCount.words(), quote = empty ? '' : editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, ' ').trim().slice(0, 56)
  const T = ({ icon: I, label, on, go, ...p }) => <button className="icon" title={label} aria-label={label} aria-pressed={on} onMouseDown={e => e.preventDefault()} onClick={go} {...p}><I size={18} /></button>
  const block = is('heading', { level: 1 }) ? 1 : is('heading', { level: 2 }) ? 2 : is('heading', { level: 3 }) ? 3 : 0
  const adapter = { replaceDoc: async x => { if (x.kind !== 'doc') throw new Error('That version is not a document.'); restyle({ ...STYLE, ...x.style }); editor.commands.setContent(x.content, { emitUpdate: true }) } }
  const get = async k => {
    if (k === 'pdf') { setDlg(null); setTimeout(() => print(), 150); return }
    setBusy(true)
    try { const n = await download(k, editor, docNow(), title); say(n ? `Downloaded. ${n} ${n === 1 ? 'picture' : 'pictures'} could not be included.` : 'Download ready'); setDlg(null) } catch (e) { say(e) }
    setBusy(false)
  }
  const Side = ({ k, icon, label }) => <T icon={icon} label={label} on={side === k} go={() => setSide(side === k ? null : k)} />

  return <div className="doced"><style>{`@page{size:${style.paper};margin:20mm}`}</style>
    <header className="ed-top"><Link to="/" aria-label="Back to your designs" onClick={leaveTo}><Mark size={26} /></Link>
      <input className="title" value={title} aria-label="Document name" maxLength={200} onChange={e => { setTitle(e.target.value); if (e.target.value.trim()) ymeta.set('title', e.target.value) }} onBlur={() => { if (!title.trim()) setTitle(ymeta.get('title')) }} />
      <small className={'state' + (live.state === 'live' ? '' : ' warn')} role="status">{state}</small><span className="grow" />
      {live.people.length > 0 && <span className="here" role="group" aria-label="Also here">{live.people.slice(0, 5).map(p => <i key={p.id} title={p.name + ' is here'} style={{ background: p.color }}>{p.name[0].toUpperCase()}</i>)}{live.people.length > 5 && <i>+{live.people.length - 5}</i>}</span>}
      <Side k="outline" icon={ListTree} label="Outline" /><Side k="find" icon={Search} label="Find and replace" /><Side k="comments" icon={MessageSquare} label="Comments" /><Side k="look" icon={Settings2} label="Look of the document" /><T icon={Hist} label="Version history" go={() => setDlg('history')} />
      {mine && <button className="btn" onClick={() => setDlg('share')}><Share2 size={16} />Share</button>}<button className="btn main" onClick={() => setDlg('download')}><Dl size={16} />Download</button></header>
    <div className="doctools" role="toolbar" aria-label="Formatting">
      <T icon={Undo2} label="Undo" disabled={!editor.can().undo()} go={() => c().undo().run()} /><T icon={Redo2} label="Redo" disabled={!editor.can().redo()} go={() => c().redo().run()} /><i className="div" />
      <select aria-label="Text style" value={block} onChange={e => (+e.target.value ? c().setHeading({ level: +e.target.value }) : c().setParagraph()).run()}><option value={0}>Text</option><option value={1}>Large heading</option><option value={2}>Heading</option><option value={3}>Small heading</option></select>
      <T icon={Bold} label="Bold" on={is('bold')} go={() => c().toggleBold().run()} /><T icon={Italic} label="Italic" on={is('italic')} go={() => c().toggleItalic().run()} /><T icon={Underline} label="Underline" on={is('underline')} go={() => c().toggleUnderline().run()} /><T icon={Strikethrough} label="Strikethrough" on={is('strike')} go={() => c().toggleStrike().run()} /><T icon={Code} label="Code" on={is('code')} go={() => c().toggleCode().run()} /><T icon={Highlighter} label="Highlight" on={is('highlight')} go={() => c().toggleHighlight({ color: '#ffe08a' }).run()} />
      <label className="tcolor" title="Text colour" style={{ '--c': editor.getAttributes('textStyle').color || '#14241f' }}>A<input type="color" aria-label="Text colour" value={/^#[0-9a-f]{6}$/i.test(editor.getAttributes('textStyle').color) ? editor.getAttributes('textStyle').color : '#14241f'} onChange={e => editor.chain().setColor(e.target.value).run()} /></label>
      <T icon={Link2} label="Link" on={is('link')} go={() => setDlg('link')} /><T icon={RemoveFormatting} label="Clear formatting" go={() => c().unsetAllMarks().run()} /><i className="div" />
      <T icon={List} label="Bullet list" on={is('bulletList')} go={() => c().toggleBulletList().run()} /><T icon={ListOrdered} label="Numbered list" on={is('orderedList')} go={() => c().toggleOrderedList().run()} /><T icon={ListChecks} label="Checklist" on={is('taskList')} go={() => c().toggleTaskList().run()} /><T icon={Quote} label="Quote" on={is('blockquote')} go={() => c().toggleBlockquote().run()} /><i className="div" />
      {[[AlignLeft, 'left'], [AlignCenter, 'center'], [AlignRight, 'right'], [AlignJustify, 'justify']].map(([I, a]) => <T key={a} icon={I} label={'Align ' + a} on={editor.isActive({ textAlign: a })} go={() => c().setTextAlign(a).run()} />)}<i className="div" />
      <T icon={ImagePlus} label="Add a picture" disabled={busy} go={() => pick.current.click()} /><T icon={Shapes} label="Add a design from Tessel" go={() => setDlg('design')} /><T icon={Table2} label="Add a table" disabled={inTable} go={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} /><T icon={SeparatorHorizontal} label="Page break" disabled={inTable} go={() => c().insertContent([{ type: 'pageBreak' }, { type: 'paragraph' }]).run()} />
      <input ref={pick} type="file" hidden multiple accept="image/*" onChange={e => { const f = [...e.target.files]; e.target.value = ''; addImages(f) }} />
      {inTable && <div className="tabletools" role="group" aria-label="Table">{[['Row below', 'addRowAfter'], ['Column right', 'addColumnAfter'], ['Delete row', 'deleteRow'], ['Delete column', 'deleteColumn'], ['Merge or split', 'mergeOrSplit'], ['Heading row', 'toggleHeaderRow'], ['Delete table', 'deleteTable']].map(([n, k]) => <button key={k} className="btn" onMouseDown={e => e.preventDefault()} onClick={() => c()[k]().run()}>{n}</button>)}</div>}</div>
    <div className={'docbody' + (side ? ' with' : '')}>
      {side && <aside className="docside" aria-label="Side panel">
        {side === 'outline' && <><h2>Outline</h2>{heads.length ? <nav>{heads.map(x => <button key={x.pos} style={{ paddingLeft: 8 + (x.level - 1) * 14 }} onClick={() => goTo(x.pos + 1)}>{x.text || 'Empty heading'}</button>)}</nav> : <p className="hint">Headings you add will be listed here.</p>}</>}
        {side === 'find' && <Find editor={editor} goTo={goTo} say={say} />}
        {side === 'comments' && <><h2>Comments</h2><CommentsPanel id={id} place={{ label: quote ? `Comment on “${quote}”` : 'Comment on the whole document', value: quote, link: v => { const m = v && matches(editor, v)[0]; return m ? { text: `“${v.length > 30 ? v.slice(0, 29) + '…' : v}”`, go: () => goTo(m.from, m.to) } : null } }} /><p className="hint">Select some words first to comment on them.</p></>}
        {side === 'look' && <><h2>Look</h2><Field label="Heading font"><select value={style.heading} onChange={e => restyle({ heading: e.target.value })}>{FONTS.map(f => <option key={f}>{f}</option>)}</select></Field><Field label="Text font"><select value={style.body} onChange={e => restyle({ body: e.target.value })}>{FONTS.map(f => <option key={f}>{f}</option>)}</select></Field>{(user.brand.heading || user.brand.body) && <button className="btn full" onClick={() => restyle({ heading: user.brand.heading || style.heading, body: user.brand.body || style.body })}>Use brand fonts</button>}<Slider label="Text size" min={13} max={24} value={style.size} onChange={size => restyle({ size })} /><Field label="Paper, for PDF and Word"><select value={style.paper} onChange={e => restyle({ paper: e.target.value })}><option>A4</option><option>Letter</option></select></Field></>}
      </aside>}
      <div className="docscroll"><EditorContent editor={editor} className="paper" style={paperStyle(style)} /><p className="docfoot">{words.toLocaleString()} {words === 1 ? 'word' : 'words'}, about {Math.max(1, Math.round(words / 220))} min to read</p></div>
    </div>
    {menuAt && <div className="menu slash" role="listbox" aria-label="Add" style={menuAt}>{found.map((b, i) => { const I = b[1]; return <button key={b[0]} role="option" aria-selected={i === cur} ref={n => i === cur && n?.scrollIntoView({ block: 'nearest' })} onMouseDown={e => { e.preventDefault(); run(b) }}><I size={17} />{b[0]}</button> })}</div>}
    {dlg === 'link' && <LinkDialog editor={editor} say={say} onClose={() => setDlg(null)} />}
    {dlg === 'design' && <DesignDialog onClose={() => setDlg(null)} say={say} onPick={u => { c().insertContent({ type: 'image', attrs: { src: u.url, alt: u.alt } }).run(); setDlg(null) }} />}
    {dlg === 'share' && <Share id={id} noun="document" onClose={() => setDlg(null)} />}
    {dlg === 'history' && <History id={id} s={adapter} save={save} onClose={() => setDlg(null)} />}
    {dlg === 'download' && <Modal title="Download" onClose={() => setDlg(null)}><div className="sizes">{[['docx', 'Word', 'Keep editing in Word or Google Docs'], ['pdf', 'PDF', 'Opens the print window. Choose “Save as PDF”.'], ['md', 'Markdown', 'Plain text with simple marks'], ['html', 'Web page', 'One file, pictures included']].map(([k, n, t]) => <button key={k} disabled={busy} onClick={() => get(k)}><b>{n}</b><small>{t}</small></button>)}</div></Modal>}
    {dlg === 'leave' && <Modal title="Some changes are not saved" onClose={() => setDlg(null)}><p>You are offline, and leaving now loses what you typed since the connection dropped. Stay until it is back, or leave without those changes.</p><div className="row end"><button className="btn" onClick={() => nav('/')}>Leave without them</button><button className="btn main" onClick={() => setDlg(null)}>Stay</button></div></Modal>}
    {dlg === 'ended' && live.done && <Modal title={{ replaced: 'A newer copy exists', gone: 'Editing has ended', login: 'You are logged out' }[live.state] || 'Editing has stopped'} onClose={() => setDlg(null)}><p>{live.state === 'replaced' ? 'This document was changed in another way while you were disconnected, so your copy can no longer be merged with it.' : LEFT[live.state] || 'Something went wrong with this document. Load it again to carry on.'}</p><div className="row end">{live.state !== 'login' && <button className="btn" onClick={mineCopy}>Keep mine as a copy</button>}{live.state === 'gone' ? <button className="btn main" onClick={() => nav('/')}>Go to your designs</button> : <button className="btn main" onClick={() => location.reload()}>{live.state === 'login' ? 'Log in' : 'Load the current one'}</button>}</div></Modal>}
  </div>
}
function Find({ editor, goTo, say }) {
  const [q, setQ] = useState(''), [to, setTo] = useState(''), list = matches(editor, q), { from, to: end } = editor.state.selection, here = list.findIndex(m => m.from === from && m.to === end)
  const step = n => { if (list.length) { const i = here >= 0 ? (here + n + list.length) % list.length : Math.max(0, list.findIndex(m => m.from >= from)); goTo(list[i].from, list[i].to) } }
  const swap = ms => { const { tr, schema } = editor.state; for (const m of [...ms].reverse()) to ? tr.replaceWith(m.from, m.to, schema.text(to, tr.doc.resolve(m.from + 1).marks())) : tr.delete(m.from, m.to); editor.view.dispatch(tr) }
  return <><h2>Find and replace</h2><form onSubmit={e => { e.preventDefault(); step(1) }}><Field label="Find"><input autoFocus value={q} onChange={e => setQ(e.target.value)} /></Field></form><p className="hint" role="status">{q ? (list.length ? `${here >= 0 ? here + 1 + ' of ' : ''}${list.length} found` : 'Nothing found') : 'Type a word to look for.'}</p>
    <div className="two"><button className="btn" disabled={!list.length} onClick={() => step(-1)}>Previous</button><button className="btn" disabled={!list.length} onClick={() => step(1)}>Next</button></div>
    <Field label="Replace with"><input value={to} onChange={e => setTo(e.target.value)} /></Field><div className="two"><button className="btn" disabled={here < 0} onClick={() => swap([list[here]])}>Replace</button><button className="btn" disabled={!list.length} onClick={() => { const n = list.length; swap(list); say(`Replaced ${n}`) }}>Replace all</button></div></>
}
function LinkDialog({ editor, onClose, say }) {
  const now = editor.getAttributes('link').href || ''
  const go = e => {
    e.preventDefault()
    let href = e.target.url.value.trim()
    if (!/^[a-z][a-z\d+.-]*:/i.test(href)) href = (/^\S+@\S+\.\S+$/.test(href) ? 'mailto:' : 'https://') + href
    if (!/^(https?|mailto|tel):/i.test(href)) return say('Use a web address, an email address or a phone link.', true)
    onClose()
    const c = editor.chain().focus()
    editor.state.selection.empty && !now ? c.insertContent({ type: 'text', text: href.replace(/^(https?:\/\/|mailto:)/, ''), marks: [{ type: 'link', attrs: { href } }] }).run() : c.extendMarkRange('link').setLink({ href }).run()
  }
  return <Modal title="Link" onClose={onClose}><form onSubmit={go}><Field label="Web or email address"><input name="url" required autoFocus defaultValue={now} /></Field><div className="row end">{now && <button type="button" className="btn" onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); onClose() }}>Remove link</button>}<button className="btn main">Save link</button></div></form></Modal>
}
function DesignDialog({ onClose, onPick, say }) {
  const [list, setList] = useState(null), [busy, setBusy] = useState(false)
  useEffect(() => { api.get('/designs').then(l => setList(l.filter(x => !x.trashed && x.kind !== 'doc'))).catch(say) }, [])
  const use = async x => {
    setBusy(true)
    try {
      const { renderPage } = await import('../lib/render.js'), { doc, title } = await api.get('/designs/' + x.id), el = await renderPage(doc.pages[0], doc.width, doc.height, Math.min(1, 1600 / doc.width))
      onPick({ ...await upload(new File([await new Promise(r => el.toBlob(r, 'image/png'))], title + '.png', { type: 'image/png' })), alt: title })
    } catch (e) { say(e); setBusy(false) }
  }
  return <Modal title="Add a design" onClose={onClose} wide><p className="hint">Adds the first page as a picture. It will not change if you edit the design later.</p>{list?.length === 0 && <p className="empty">You have no page designs yet.</p>}<div className="grid">{list?.map(x => <button key={x.id} disabled={busy} onClick={() => use(x)}><span className="thumb">{x.thumb && <img src={x.thumb} alt="" />}</span><b>{x.title}</b></button>)}</div></Modal>
}
export function DocView({ doc }) {
  const editor = useEditor({ extensions: extensions(false), content: doc.content, editable: false })
  return <EditorContent editor={editor} className="paper" style={paperStyle({ ...STYLE, ...doc.style })} />
}
