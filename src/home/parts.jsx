/* Building blocks of the dashboard: artwork, scrolling rows, pop-up menus, search, design cards and template cards. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search, Star, Trash2, Copy, Folder, MoreHorizontal, ChevronLeft, ChevronRight, Undo2, Users, X, Lock, Link2, Pencil, ExternalLink, Info, Download, Printer, FolderInput, Share2 } from 'lucide-react'
import { useApp } from '../app-context.js'
import { api } from '../api.js'
import { SIZES, TEMPLATES, blankDoc } from '../lib/catalog.js'
import { thumbnail } from '../lib/render.js'

export const ago = t => { const m = (Date.now() - t) / 6e4, f = new Intl.RelativeTimeFormat('en', { numeric: 'auto' }); return m < 1 ? 'just now' : m < 60 ? f.format(-Math.round(m), 'minute') : m < 1440 ? f.format(-Math.round(m / 60), 'hour') : m < 43200 ? f.format(-Math.round(m / 1440), 'day') : f.format(-Math.round(m / 43200), 'month') }
export const urlOf = d => (d.kind === 'doc' ? '/doc/' : '/design/') + d.id
const sizeOf = d => SIZES.find(s => s.w === d.width && s.h === d.height)
export const typeOf = d => (d.kind === 'doc' ? 'Document' : sizeOf(d)?.name || `${d.width} × ${d.height}`)
export const groupOf = d => (d.kind === 'doc' ? 'Documents' : sizeOf(d)?.group || 'Custom size')
const has = (text, q) => q.toLowerCase().split(/\s+/).filter(Boolean).every(w => text.toLowerCase().includes(w))
export const findDesigns = (list, q) => (list || []).filter(d => !d.trashed && has(`${d.title} ${typeOf(d)}`, q))
export const findTemplates = q => TEMPLATES.filter(t => has(`${t.name} ${t.tags} ${t.sizeName} ${SIZES.find(s => s.id === t.size)?.also || ''}`, q))
export const findSizes = q => SIZES.filter(s => has(`${s.name} ${s.also || ''} ${s.group}`, q))

/* Small drawings for each kind of design. */
const I = '#14241f', H = '#ff5a36', S = '#ffc23d', K = '#8cc7ff', L = '#7a9e3b', P = '#f3b8c4', W = '#fff'
const box = (x, y, w, h, f, r = 3) => <rect x={x} y={y} width={w} height={h} rx={r} fill={f} />
const lines = (x, y, w, f, n = 3, gap = 5) => Array.from({ length: n }, (_, i) => <rect key={i} x={x} y={y + i * gap} width={i === n - 1 ? w * .6 : w} height="2.4" rx="1.2" fill={f} />)
const play = (x, y, f, s = 6) => <path d={`M${x - s * .7} ${y - s}L${x + s} ${y}L${x - s * .7} ${y + s}Z`} fill={f} />
const ART = {
  templates: <>{box(14, 8, 17, 17, H)}{box(33, 8, 17, 17, S, 8.500)}{box(14, 27, 17, 17, K, 8.500)}{box(33, 27, 17, 17, I)}</>,
  card: <>{box(16, 8, 42, 25, S)}{box(8, 17, 44, 27, I)}<circle cx="19" cy="30.500" r="5.500" fill={H} />{lines(29, 26, 17, W)}</>,
  slides: <>{box(6, 10, 52, 31, H)}{lines(12, 18, 17, W)}<circle cx="44" cy="25.500" r="8" fill={W} /><path d="M44 25.500V17.500A8 8 0 0 1 52 25.500Z" fill={I} />{box(24, 43, 16, 3, I, 1.500)}</>,
  portrait: <>{box(17, 4, 30, 44, P)}<circle cx="32" cy="20" r="9" fill={H} /><circle cx="32" cy="20" r="4" fill={W} />{lines(22, 36, 20, I, 2)}</>,
  story: <>{box(20, 2, 24, 48, H, 4)}{box(23, 5, 8, 2, W, 1)}{box(33, 5, 8, 2, S, 1)}<circle cx="32" cy="22" r="8" fill={S} /><circle cx="32" cy="22" r="3.500" fill={I} />{lines(24, 39, 16, W, 2)}</>,
  square: <>{box(13, 7, 38, 38, P)}<circle cx="32" cy="22" r="9" fill={H} />{lines(20, 36, 24, I, 2)}</>,
  a4: <>{box(16, 4, 32, 44, K)}<path d="M48 4v13L35 4Z" fill={W} />{lines(21, 23, 22, I, 4)}</>,
  flyer: <>{box(16, 4, 32, 44, L)}<path d="M16 24L26 13L34 21L40 15L48 24V4H16Z" fill={S} />{lines(21, 30, 22, W, 3)}</>,
  vwide: <>{box(5, 11, 42, 30, K)}<path d="M49 21L59 15V37L49 31Z" fill={I} />{play(26, 26, I, 7)}</>,
  thumb: <>{box(6, 9, 52, 30, I)}{play(32, 24, S, 7)}{box(6, 42, 52, 3, '#d5ddd8', 1.500)}{box(6, 42, 24, 3, H, 1.500)}</>,
  vtall: <>{box(20, 3, 24, 46, S, 5)}{play(32, 24, I, 7)}{box(26, 41, 12, 2.500, I, 1)}</>,
  doc: <>{box(15, 4, 34, 44, W)}<rect x="15" y="4" width="34" height="44" rx="3" fill="none" stroke={I} strokeWidth="2" />{box(20, 10, 16, 4, H, 1)}{lines(20, 18, 24, I, 3)}{box(20, 34, 24, 9, K, 2)}</>,
  poster: <>{box(15, 3, 34, 46, H)}<circle cx="32" cy="20" r="11" fill={S} /><path d="M15 34C24 26 38 40 49 30V46Q49 49 46 49H18Q15 49 15 46Z" fill={I} /></>,
  photo: <><g transform="rotate(-8 30 26)">{box(10, 8, 38, 34, P)}</g>{box(15, 9, 38, 34, I)}<circle cx="43" cy="18" r="4" fill={S} /><path d="M18 40L29 25L37 34L42 29L50 40Z" fill={K} /></>,
  layers: <><path d="M32 23L56 34L32 46L8 34Z" fill={K} /><path d="M32 14L56 25L32 37L8 25Z" fill={S} /><path d="M32 5L56 16L32 28L8 16Z" fill={H} /></>,
  custom: <><rect x="15" y="11" width="34" height="30" rx="3" fill="none" stroke={I} strokeWidth="2.500" strokeDasharray="5 4" />{box(11, 7, 8, 8, H, 2)}{box(45, 37, 8, 8, H, 2)}<path d="M25 32L39 20M39 20H31M39 20V28" stroke={I} strokeWidth="2.500" fill="none" /></>,
  upload: <>{box(10, 30, 44, 15, K)}<path d="M32 5L45 19H37V34H27V19H19Z" fill={I} /></>,
  social: <>{box(10, 7, 44, 32, H, 7)}<path d="M20 38V48L31 38Z" fill={H} /><path d="M32 32C22 25 23 15 29 16Q32 17 32 20Q32 17 35 16C41 15 42 25 32 32Z" fill={W} /></>,
  video: <>{box(9, 18, 46, 27, I)}<path d="M9 17L52 7L54 13L10 22Z" fill={S} />{play(32, 32, W, 6)}</>,
  board: <>{box(5, 6, 54, 39, W)}<rect x="5" y="6" width="54" height="39" rx="3" fill="none" stroke={I} strokeWidth="2" />{box(11, 12, 13, 13, S, 1)}{box(38, 25, 14, 14, P, 1)}<path d="M25 19C36 19 32 32 37 32" stroke={H} strokeWidth="2.500" fill="none" /></>,
  more: <><circle cx="17" cy="26" r="5" fill={H} /><circle cx="32" cy="26" r="5" fill={S} /><circle cx="47" cy="26" r="5" fill={K} /></>
}
export function Art({ k, size }) {
  if (ART[k]) return <svg viewBox="0 0 64 52" className="art" aria-hidden="true">{ART[k]}</svg>
  const s = size || SIZES.find(x => x.id === k), q = 42 / Math.max(s.w, s.h * 1.1), w = Math.max(9, s.w * q), h = Math.max(7, s.h * q), n = [...s.name].reduce((a, c) => a + c.charCodeAt(0), 0), x = 32 - w / 2, y = 26 - h / 2, a = [K, S, P, L][n % 4]
  return <svg viewBox="0 0 64 52" className="art" aria-hidden="true">{box(x, y, w, h, a)}<circle cx={x + w * .68} cy={y + h * .36} r={Math.min(w, h) * .22} fill={n % 2 ? H : I} />{box(x + w * .12, y + h * .74, w * .56, Math.min(4, h * .1), I, 1)}</svg>
}

/* A sideways row with arrows that appear only when there is more to see. */
export function Strip({ children, className = '', label }) {
  const ref = useRef(), [edge, setEdge] = useState([false, false])
  const look = () => { const e = ref.current; if (e) setEdge([e.scrollLeft > 4, e.scrollLeft + e.clientWidth < e.scrollWidth - 4]) }
  useEffect(() => { look(); const o = new ResizeObserver(look); o.observe(ref.current); return () => o.disconnect() }, [children])
  const go = n => ref.current.scrollBy({ left: n * ref.current.clientWidth * .8, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' })
  return <div className={'hstrip ' + className}>{edge[0] && <button className="arrow l" onClick={() => go(-1)} aria-label={'Back in ' + label}><ChevronLeft size={19} /></button>}
    <div className="strip-in" ref={ref} onScroll={look} role="group" aria-label={label}>{children}</div>
    {edge[1] && <button className="arrow r" onClick={() => go(1)} aria-label={'More in ' + label}><ChevronRight size={19} /></button>}</div>
}

/* A button that opens a floating panel. It stays on screen and closes on Escape or a click elsewhere. */
export function Pop({ button, label, className = 'icon', panel = 'menu', children, title }) {
  const [open, setOpen] = useState(false), btn = useRef(), box = useRef(), [at, setAt] = useState(null)
  const close = back => { setOpen(false); if (back) btn.current?.focus() }
  useLayoutEffect(() => {
    if (!open) return setAt(null)
    const b = btn.current.getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = box.current, rail = !!btn.current.closest('.hrail'), wide = innerWidth > 820
    let left = rail && wide ? b.right + 8 : b.left, top = rail && wide ? b.top : b.bottom + 6
    if (top + h > innerHeight - 8) top = rail && wide ? innerHeight - h - 8 : b.top - h - 6
    if (left + w > innerWidth - 8) left = Math.max(8, Math.min(b.right, innerWidth - 8) - w)
    setAt({ left, top: Math.max(8, Math.min(top, innerHeight - h - 8)) })
    box.current.querySelector('button,a,input')?.focus({ preventScroll: true })
  }, [open])
  useEffect(() => {
    if (!open) return
    const out = e => { if (!box.current?.contains(e.target) && !btn.current?.contains(e.target)) close() }
    const key = e => {
      if (e.key === 'Escape') { e.stopPropagation(); close(true) }
      const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]
      if (d && e.target.tagName !== 'INPUT') { const l = [...box.current.querySelectorAll('button,a')]; e.preventDefault(); l[(l.indexOf(document.activeElement) + d + l.length) % l.length]?.focus() }
    }
    const move = e => { if (!box.current?.contains(e.target)) close() }
    addEventListener('pointerdown', out); addEventListener('keydown', key, true); addEventListener('scroll', move, true)
    return () => { removeEventListener('pointerdown', out); removeEventListener('keydown', key, true); removeEventListener('scroll', move, true) }
  }, [open])
  return <><button ref={btn} className={className} aria-label={label} title={title} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(!open)}>{button}</button>
    {open && <div ref={box} className={panel + ' pop'} style={at || { visibility: 'hidden' }}>{children(() => close(true))}</div>}</>
}
export const Faces = ({ people }) => people.length > 1 && <span className="faces" title={people.join(', ')}>{people.length > 2 && <i>+{people.length - 2}</i>}{people.slice(0, 2).map((n, i) => <i key={i} className={'c' + (n.charCodeAt(0) + i) % 5}>{n[0].toUpperCase()}</i>)}</span>

/* ---- the big search box ---- */
export function BigSearch({ p, mode, value = '', placeholder, onType }) {
  const nav = useNavigate(), [q, setQ] = useState(value), [open, setOpen] = useState(false), [cur, setCur] = useState(-1), ref = useRef()
  useEffect(() => setQ(value), [value])
  useEffect(() => { const f = e => { if (!ref.current?.contains(e.target)) setOpen(false) }; addEventListener('pointerdown', f); return () => removeEventListener('pointerdown', f) }, [])
  const t = q.trim(), go = w => nav(`${mode === 'templates' ? '/templates' : '/search'}?q=${encodeURIComponent(w)}`)
  const rows = []
  if (!onType) {
    if (t) rows.push({ k: 'go', icon: <Search size={18} />, text: <>Search for <b>{t}</b></>, on: () => go(t) })
    if (mode !== 'templates') (t ? findDesigns(p.designs, t) : (p.designs || []).filter(d => !d.trashed).sort((a, b) => (b.opened || b.updated) - (a.opened || a.updated))).slice(0, 4).forEach(d => rows.push({ k: d.id, head: t ? 'Your designs' : 'Recent', icon: d.thumb ? <img src={d.thumb} alt="" /> : <Art k="doc" />, text: d.title, note: typeOf(d), on: () => nav(urlOf(d)) }))
    if (t || mode === 'templates') findTemplates(t).slice(0, 4).forEach(x => rows.push({ k: 't' + x.name, head: 'Templates', icon: <Art k={x.size} />, text: x.name, note: x.sizeName, on: () => p.setDlg({ template: x }) }))
    if (t) findSizes(t).slice(0, 4).forEach(s => rows.push({ k: 's' + s.id, head: 'Start a blank design', icon: <Art k={s.id} />, text: s.name, note: `${s.w} × ${s.h}`, on: () => p.create('Untitled ' + s.name.toLowerCase(), blankDoc(s.w, s.h)) }))
  }
  const pick = r => { setOpen(false); setCur(-1); ref.current.querySelector('input').blur(); r.on() }
  const key = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!rows.length) return; e.preventDefault(); setOpen(true); setCur((cur + (e.key === 'ArrowDown' ? 1 : -1) + rows.length + (cur < 0 && e.key === 'ArrowUp' ? 1 : 0)) % rows.length) }
    if (e.key === 'Escape') { setOpen(false); setCur(-1) }
    if (e.key === 'Enter' && !onType) { e.preventDefault(); if (open && rows[cur]) pick(rows[cur]); else if (t) pick({ on: () => go(t) }) }
  }
  const show = open && rows.length > 0
  return <div className={'bigsearch' + (show ? ' open' : '')} ref={ref}><Search size={21} /><input value={q} placeholder={placeholder} aria-label={placeholder} role={onType ? undefined : 'combobox'} aria-expanded={onType ? undefined : show} aria-controls="found" aria-activedescendant={show && cur >= 0 ? 'f' + cur : undefined} autoComplete="off" onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={key} onChange={e => { setQ(e.target.value); setCur(-1); setOpen(true); onType?.(e.target.value) }} />
    {q && <button className="icon" aria-label="Clear search" onClick={() => { setQ(''); onType?.(''); if (value && !onType) nav(mode === 'templates' ? '/templates' : '/'); ref.current.querySelector('input').focus() }}><X size={17} /></button>}
    {show && <div className="found" id="found" role="listbox" aria-label="Suggestions">{rows.map((r, i) => <div key={r.k}>{r.head && rows[i - 1]?.head !== r.head && <small className="fh">{r.head}</small>}<button id={'f' + i} role="option" tabIndex={-1} aria-selected={i === cur} onPointerMove={() => setCur(i)} onClick={() => pick(r)}><span>{r.icon}</span><em>{r.text}</em>{r.note && <small>{r.note}</small>}</button></div>)}</div>}</div>
}

/* ---- templates ---- */
const previews = new Map()
let line = Promise.resolve() // draw one preview at a time so the page stays responsive
const preview = t => {
  if (!previews.has(t.name)) previews.set(t.name, line = line.then(() => new Promise(r => setTimeout(r))).then(() => thumbnail(t.make())).catch(() => null))
  return previews.get(t.name)
}
export function TemplateThumb({ t }) {
  const [src, setSrc] = useState(null)
  useEffect(() => { let on = true; preview(t).then(u => on && setSrc(u)); return () => { on = false } }, [t.name])
  const s = SIZES.find(x => x.id === t.size)
  return <span className="tthumb" style={{ aspectRatio: `${s.w}/${s.h}` }}>{src && <img src={src} alt="" />}</span>
}
export function useStars() {
  const { user, setUser, say } = useApp(), stars = user.brand.stars || []
  return [stars, n => api.put('/brand', { ...user.brand, stars: stars.includes(n) ? stars.filter(x => x !== n) : [...stars, n] }).then(brand => setUser({ ...user, brand })).catch(say)]
}
export function TemplateCard({ t, p, h }) {
  const [stars, star] = useStars(), on = stars.includes(t.name), s = SIZES.find(x => x.id === t.size)
  return <article className="tcard" style={h ? { width: Math.min(400, h * s.w / s.h) } : undefined}><button className="topen" onClick={() => p.setDlg({ template: t })} aria-label={`Preview ${t.name}, ${t.sizeName}`}><TemplateThumb t={t} /></button>
    <button className={'icon float' + (on ? ' lit on' : '')} aria-pressed={on} aria-label={'Star ' + t.name} title={on ? 'Remove star' : 'Star'} onClick={() => star(t.name)}><Star size={17} /></button><b>{t.name}</b><small>{t.sizeName}</small></article>
}

/* ---- designs ---- */
const peeks = new Map()
const peek = d => { const k = d.id + d.updated; if (!peeks.has(k)) peeks.set(k, api.get(`/designs/${d.id}?peek=1`).then(x => { const pages = []; return i => (pages[i] ||= thumbnail(x.doc, i)) }).catch(() => { peeks.delete(k); return null })); return peeks.get(k) }
export function DesignCard({ d, p, trash, list }) {
  const { say } = useApp(), [name, setName] = useState(false), [page, setPage] = useState(0), [img, setImg] = useState(null), want = useRef(0)
  const patch = (b, m) => p.act(api.patch('/designs/' + d.id, b), m), many = !trash && d.pages > 1
  const scrub = async e => { // slide across a card to look through its pages
    if (!many || e.pointerType === 'touch') return
    const r = e.currentTarget.getBoundingClientRect(), i = Math.min(d.pages - 1, Math.max(0, Math.floor((e.clientX - r.left) / r.width * d.pages)))
    if (i === want.current && page === i) return
    want.current = i; setPage(i)
    const get = await peek(d), u = get && await get(i).catch(() => null)
    if (u && want.current === i) setImg(u)
  }
  const copy = () => p.act(api.post(`/designs/${d.id}/duplicate`), 'Copy made')
  const link = () => { if (d.links.includes('view')) api.get(`/designs/${d.id}/shares`).then(l => navigator.clipboard.writeText(`${location.origin}/s/${l.find(x => x.role === 'view').token}`)).then(() => say('View link copied'), () => say('The link could not be copied. Open Share to copy it by hand.', true)); else p.setDlg({ share: d }) }
  const M = ({ icon: X, on, children }) => <button onClick={on}><X size={17} />{children}</button>
  return <article className={'dcard' + (list ? ' inlist' : '')}>
    <div className="dthumb" onPointerMove={scrub} onPointerLeave={() => { want.current = 0; setPage(0); setImg(null) }}>
      <Link to={trash ? '#' : urlOf(d)} aria-label={d.title} onClick={e => trash && e.preventDefault()}>{(img || d.thumb) && <img src={img || d.thumb} alt="" />}</Link>
      {!trash && <><span className="badge">{!d.mine ? <><Users size={13} />Shared with you</> : d.links.length ? <><Link2 size={13} />Link on</> : <><Lock size={13} />Private</>}</span>{many && <span className="count">{page + 1} of {d.pages}</span>}
        <span className="acts"><button className="icon" onClick={copy} aria-label={'Make a copy of ' + d.title} title="Make a copy"><Copy size={16} /></button>
          <Pop button={<MoreHorizontal size={17} />} label={'More for ' + d.title} title="More" panel="menu dmenu">{close => { const x = f => () => { close(); f() }; return <>
            <header><div><b>{d.title}</b><small>By {d.owner}</small></div>{d.mine && <button className="icon" aria-label="Rename" title="Rename" onClick={x(() => setName(true))}><Pencil size={16} /></button>}</header>
            <M icon={ExternalLink} on={x(() => open(urlOf(d), '_blank', 'noopener'))}>Open in a new tab</M><M icon={Info} on={x(() => p.setDlg({ details: d }))}>Details</M><hr />
            <M icon={Copy} on={x(copy)}>Make a copy</M><M icon={Download} on={x(() => p.download(d))}>Download</M><M icon={Printer} on={x(() => p.print(d))}>Print</M>
            {d.mine && <><hr /><M icon={FolderInput} on={x(() => p.setDlg({ move: d }))}>Move to a folder</M><M icon={Share2} on={x(() => p.setDlg({ share: d }))}>Share</M><M icon={Link2} on={x(link)}>Copy link</M><M icon={Star} on={x(() => patch({ starred: !d.starred }, d.starred ? 'Star removed' : 'Starred'))}>{d.starred ? 'Remove star' : 'Star'}</M><hr /><M icon={Trash2} on={x(() => patch({ trashed: true }, 'Moved to trash'))}>Move to trash</M></>}</> }}</Pop></span></>}</div>
    <div className="dname">{name ? <input autoFocus defaultValue={d.title} aria-label="Design name" maxLength={200} onFocus={e => e.target.select()} onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { e.target.value = d.title; e.target.blur() } }} onBlur={e => { const v = e.target.value.trim(); setName(false); if (v && v !== d.title) patch({ title: v }) }} /> : <b title={d.title}>{d.starred ? <Star size={13} className="st" aria-label="Starred" /> : null}{d.title}</b>}<Faces people={d.people} /></div>
    <small className="dmeta"><Art k={d.kind === 'doc' ? 'doc' : sizeOf(d)?.id || 'custom'} /><span>{typeOf(d)}</span><span>Edited {ago(d.updated)}</span></small>
    {trash && <div className="row"><button className="btn" onClick={() => patch({ trashed: false }, 'Design restored')}><Undo2 size={16} />Restore</button><button className="btn" onClick={() => p.setDlg({ remove: d })}><Trash2 size={16} />Delete</button></div>}
  </article>
}
export function Designs({ p, list, empty, trash, view, limit }) {
  if (!p.designs) return <p className="empty">Loading</p>
  if (!list.length) return <p className="empty">{empty}</p>
  return <div className={view === 'list' ? 'dlist' : 'dgrid'}>{(limit ? list.slice(0, limit) : list).map(d => <DesignCard key={d.id} d={d} p={p} trash={trash} list={view === 'list'} />)}</div>
}
export const FolderCard = ({ f, designs }) => { const l = (designs || []).filter(d => d.folder === f.id && !d.trashed), pic = l.find(d => d.thumb); return <Link to={'/folder/' + f.id} className="fcard"><span>{pic ? <img src={pic.thumb} alt="" /> : <Folder size={20} />}</span><div><b>{f.name}</b><small>{l.length} {l.length === 1 ? 'item' : 'items'}</small></div></Link> }
