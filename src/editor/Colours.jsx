/* The colour panel: search, a picker, colours already in the design, brand colours, colours from its photos, and a full chart. */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, FileText, Image as Pic, LayoutGrid, List, Palette, Pipette, Plus, Search, SwatchBook } from 'lucide-react'
import { walk } from '../lib/render.js'
import { ALL, BASICS, fromHsv, nameOf, photoColours, toHex, toHsv } from '../lib/colours.js'
import { hex } from '../ui.jsx'

const solid = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
const used = s => { const c = new Set(), add = v => solid(v) && c.add(v.toUpperCase()); s.pages.forEach(p => { add(p.json.background); walk(p.json.objects, o => { add(o.fill); if (o.strokeWidth) add(o.stroke); add(o.effect?.color) }) }); return [...c] }
/* Pictures on this page first, then the rest. */
const photos = s => { const out = new Set(), of = p => { if (p.json.backgroundImage?.src) out.add(p.json.backgroundImage.src); walk(p.json.objects, o => { if (o.type === 'Image' && o.src) out.add(o.src) }) }; of(s.page); s.pages.forEach(of); return [...out].slice(0, 12) }
const drop = window.EyeDropper && (on => new window.EyeDropper().open().then(r => on(r.sRGBHex.toUpperCase()), () => {}))

function Picker({ value, onChange, onClose }) {
  const ref = useRef(), [c, setC] = useState(() => toHsv(value)), now = fromHsv(c), [text, setText] = useState(null), sent = useRef(value)
  useEffect(() => { if (value !== sent.current) { sent.current = value; setC(toHsv(value)) } }, [value])
  useEffect(() => {
    const out = e => { if (!ref.current.contains(e.target) && !e.target.closest('[data-picker]')) onClose() }
    addEventListener('pointerdown', out, true); return () => removeEventListener('pointerdown', out, true)
  }, [])
  const put = x => { const n = { ...c, ...x }; setC(n); sent.current = fromHsv(n); onChange(sent.current) }
  const at = e => { const b = e.currentTarget.getBoundingClientRect(), k = v => Math.min(1, Math.max(0, v)); put({ s: k((e.clientX - b.left) / b.width), v: 1 - k((e.clientY - b.top) / b.height) }) }
  const type = v => { setText(v); const h = v.replace('#', '').length === 6 && toHex(v); if (h) { sent.current = h; setC(toHsv(h)); onChange(h) } }
  return <div className="picker" ref={ref} role="group" aria-label="Choose a colour" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
    <div className="pk-area" style={{ '--h': c.h }} tabIndex={0} role="slider" aria-label="Strength and brightness" aria-valuenow={Math.round(c.s * 100)} aria-valuetext={`Strength ${Math.round(c.s * 100)}, brightness ${Math.round(c.v * 100)}`}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); at(e) }} onPointerMove={e => e.buttons && at(e)}
      onKeyDown={e => { const d = { ArrowLeft: { s: c.s - .02 }, ArrowRight: { s: c.s + .02 }, ArrowUp: { v: c.v + .02 }, ArrowDown: { v: c.v - .02 } }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); const [k, v] = Object.entries(d)[0]; put({ [k]: Math.min(1, Math.max(0, v)) }) } }}><i style={{ left: c.s * 100 + '%', top: (1 - c.v) * 100 + '%', background: now }} /></div>
    <input className="pk-hue" type="range" min="0" max="359" value={Math.round(c.h)} aria-label="Hue" onChange={e => put({ h: +e.target.value })} />
    <div className="row"><label className="pk-hex"><i style={{ background: now }} /><input value={text ?? now} aria-label="Colour code" maxLength={7} spellCheck={false} onFocus={e => e.target.select()} onChange={e => type(e.target.value)} onBlur={() => { const h = text && toHex(text); if (h) type(h); setText(null) }} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') onClose() }} /></label>
      {drop && <button className="dropper" aria-label="Pick a colour from the screen" title="Pick a colour from the screen" onClick={() => drop(h => type(h))}><Pipette size={18} /></button>}</div></div>
}

export default function Colours({ s, title, value, brand = [], onChange, slot, children }) {
  const [q, setQ] = useState(''), [pick, setPick] = useState(false), [all, setAll] = useState(null), [names, setNames] = useState(false), [pics, setPics] = useState([])
  const now = value ? hex(value).toUpperCase() : null, list = photos(s), key = list.join()
  useEffect(() => { let on = true; Promise.all(list.map(photoColours)).then(l => on && setPics(l.filter(Boolean))); return () => { on = false } }, [key])
  const dot = (c, n = nameOf(c)) => <button key={c + n} className="cdot" aria-pressed={c === now} aria-label={`${n}, ${c}`} title={`${n} ${c}`} onClick={() => onChange(c)}><i style={{ background: c }} />{names && <span>{n}<small>{c}</small></span>}</button>
  const head = (I, t, k) => <div className="chead"><h3><I size={18} />{t}</h3>{k && <button className="link" onClick={() => setAll(k)}>See all</button>}</div>
  const photoRows = l => l.map(p => <div key={p.src} className="crow"><img src={p.pic} alt="" />{p.colours.map(c => dot(c))}</div>)
  const mine = used(s).filter(c => c !== now).slice(0, 18), brands = brand.map(c => hex(c).toUpperCase()), typed = toHex(q), found = q.trim() && (typed ? [{ hex: typed, name: nameOf(typed) }] : ALL.filter(c => q.toLowerCase().replace(/gray/g, 'grey').split(/\s+/).every(w => c.name.toLowerCase().includes(w))))
  const toggle = slot && createPortal(<button className="icon" aria-pressed={names} aria-label={names ? 'Show colours only' : 'Show colour names'} title={names ? 'Show colours only' : 'Show colour names'} onClick={() => setNames(!names)}>{names ? <LayoutGrid size={18} /> : <List size={19} />}</button>, slot)
  const box = 'cgrid7' + (names ? ' named' : '')
  if (all) return <>{toggle}<button className="back" onClick={() => setAll(null)}><ArrowLeft size={18} />{all === 'photos' ? 'Photo colours' : 'Default colours'}</button><div className={names ? 'named' : ''}>{all === 'photos' ? photoRows(pics) : <div className={box}>{ALL.map(c => dot(c.hex, c.name))}</div>}</div></>
  return <>{toggle}<label className="csearch2"><Search size={18} /><input type="search" value={q} placeholder="Try “blue” or “#00b0b9”" aria-label="Search colours" onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && found?.length) onChange(found[0].hex) }} /></label>
    {found ? found.length ? <div className={box}>{found.map(c => dot(c.hex, c.name))}</div> : <p className="empty">No colour has that name. Try a code like #00B0B9.</p> : <div className={names ? 'named' : ''}>
      {children}
      {head(FileText, title.replace(/colour$/, 'colours'))}
      <div className="cpick"><div className={box}><button className="cdot rainbow" data-picker aria-expanded={pick} aria-label="Add a new colour" title="Add a new colour" onClick={() => setPick(!pick)}><i><b><Plus size={17} /></b></i>{names && <span>New colour</span>}</button>
        {drop && <button className="cdot" aria-label="Pick a colour from the screen" title="Pick a colour from the screen" onClick={() => drop(onChange)}><i><Pipette size={18} /></i>{names && <span>From the screen</span>}</button>}
        {now && <button className="cdot" data-picker aria-pressed aria-label={`Now ${nameOf(now)}, ${now}. Change it`} title={`${nameOf(now)} ${now}`} onClick={() => setPick(!pick)}><i style={{ background: now }} />{names && <span>{nameOf(now)}<small>{now}</small></span>}</button>}</div>
        {pick && <Picker value={now || '#00B0B9'} onChange={onChange} onClose={() => setPick(false)} />}</div>
      {mine.length > 0 && <><p className="csub">Colours in this design</p><div className={box}>{mine.map(c => dot(c))}</div></>}
      {brands.length > 0 && <>{head(SwatchBook, 'Brand colours')}<div className={box}>{brands.map(c => dot(c))}</div></>}
      {pics.length > 0 && <>{head(Pic, 'Photo colours', pics.length > 3 && 'photos')}{photoRows(pics.slice(0, 3))}</>}
      {head(Palette, 'Default colours', 'default')}<div className={box}>{BASICS.map(c => dot(c.hex, c.name))}</div></div>}</>
}
