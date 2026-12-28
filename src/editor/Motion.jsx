/* The Animate panels, for one item and for a whole page. Every tile plays the real effect on a small picture. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Pointer, Spline, Clapperboard, X } from 'lucide-react'
import { EXTRAS, LOOPS, PAGE_SETS, SETS, STYLES, act, nameOf, secondsOf } from '../lib/motion.js'
import { sample } from '../lib/photo.js'
import { TRANSITIONS } from '../lib/render.js'
import { isImage, isText } from '../lib/studio.js'
import { Field, Num, Slider } from '../ui.jsx'

const S = 76, D = { width: 190, height: 190 }
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
/* A small stand-in for the item: the photo itself, two lines of words, or a shape. */
function standIn(kind, o) {
  const c = canvas(240, 240), g = c.getContext('2d'); g.scale(2, 2); g.translate(60, 60)
  const it = { img: c, w: 44, h: 44, iw: 120, ih: 120, D, i: 0, ink: '#FF5A36' }
  if (kind === 'photo') {
    try { g.drawImage(sample(o, 96, true).c, -22, -22, 44, 44) } catch { const f = g.createLinearGradient(0, -22, 0, 22); f.addColorStop(0, '#8CC7FF'); f.addColorStop(1, '#FFC23D'); g.fillStyle = f; g.fillRect(-22, -22, 44, 44); g.fillStyle = '#14241F'; g.beginPath(); g.moveTo(-22, 22); g.lineTo(-6, -4); g.lineTo(5, 10); g.lineTo(12, 2); g.lineTo(22, 22); g.fill() }
  } else if (kind === 'text') {
    g.fillStyle = '#14241F'; g.font = "800 21px 'Red Hat Display', Figtree, sans-serif"; g.textBaseline = 'middle'; Object.assign(it, { w: 56, h: 44, ink: '#FFC23D', bits: { letters: [], words: [], lines: [] } })
    for (const [i, s] of ['Say', 'hello'].entries()) { const w = g.measureText(s).width, y = -22 + i * 22; let x = -w / 2; for (const ch of s) { const k = g.measureText(ch).width; it.bits.letters.push([x, y, k, 22]); x += k } g.fillText(s, -w / 2, y + 11); it.bits.words.push([-w / 2 - 1, y, w + 2, 22]); it.bits.lines.push([-32, y, 64, 22]) }
  } else { g.fillStyle = '#FF5A36'; g.beginPath(); g.arc(-6, -6, 15, 0, 7); g.fill(); g.fillStyle = '#14241F'; g.fillRect(-2, -2, 24, 24) }
  return it
}
function Demo({ it, m }) {
  const ref = useRef(), run = useRef()
  const len = m.anim ? secondsOf(m.anim, it) : 1, T = Math.max(1.7, len + .9), rest = LOOPS.has(m.anim) || m.extra ? .5 : len * .5 + .12
  const draw = t => { const g = ref.current?.getContext('2d'); if (!g) return; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S * 2, S * 2); g.setTransform(2, 0, 0, 2, S, S); act(g, it, m, t, T, { ends: false }) }
  useEffect(() => { draw(rest); return () => cancelAnimationFrame(run.current) }, [it, m.anim, m.extra])
  const play = () => { cancelAnimationFrame(run.current); const t0 = performance.now(), step = () => { draw((performance.now() - t0) / 1000 % T); run.current = requestAnimationFrame(step) }; step() }, stop = () => { cancelAnimationFrame(run.current); draw(rest) }
  return <canvas ref={ref} width={S * 2} height={S * 2} aria-hidden="true" onPointerEnter={play} onPointerLeave={stop} />
}
const Tile = ({ it, m, name, on, pick }) => <button className="fx mv" aria-pressed={on} onClick={pick}><span><Demo it={it} m={m} /></span>{name}</button>
const Head = ({ children }) => <h3 className="csub">{children}</h3>

/* Movement for the selected item or items. */
export function AnimatePanel({ s, page }) {
  const o = s.selected[0], all = s.selected, kind = all.every(isImage) ? 'photo' : all.every(isText) ? 'text' : 'other', m = o.motion || {}, anim = o.anim || '', key = kind + o.id + (o.cacheKey || '') + (o.adjust?.filter || '')
  const it = useMemo(() => standIn(kind, o), [key]), rec = !!s.recording, solo = all.length === 1
  const any = anim || m.extra || m.path || m.click, sets = SETS[kind], again = () => s.preview(s.selected)
  return <>
    <div className="tabs small"><button aria-pressed>{{ photo: 'Photo', text: 'Text', other: 'Item' }[kind]}</button><button aria-pressed={false} onClick={page}>Page</button></div>
    <h3>When presenting</h3>
    <label className="toggle"><Pointer size={17} /><span>Appear on click<small>Waits for a click or a key press</small></span><input type="checkbox" role="switch" checked={!!m.click} onChange={e => s.motion({ click: e.target.checked }, true)} /></label>
    {solo && <><h3>Your own</h3>{rec ? <div className="recbox"><b>Drag the item along the path you want</b><p>It starts recording when you begin to drag and stops when you let go.</p><button className="btn" onClick={() => s.record(false)}>Cancel</button></div>
      : <div className="row"><button className="btn grow" onClick={() => s.record(true)}><Spline size={17} />{m.path ? 'Draw the path again' : 'Create an animation'}</button>{m.path && <button className="icon" aria-label="Remove the path" title="Remove the path" onClick={() => s.motion({ path: null, len: null }, true)}><X size={17} /></button>}</div>}</>}
    {any && <div className="mvset">
      {anim && !LOOPS.has(anim) && <div className="tabs small" role="group" aria-label="When it moves">{[['in', 'On enter'], ['both', 'Both'], ['out', 'On exit']].map(([k, n]) => <button key={k} aria-pressed={(m.way || 'in') === k} onClick={() => { s.motion({ way: k === 'in' ? null : k }, true); again() }}>{n}</button>)}</div>}
      {(anim || m.path) && <Slider label="Speed" min={.25} max={3} step={.05} value={m.speed || 1} onChange={v => s.motion({ speed: v === 1 ? null : v })} />}
      {m.path && <Slider label="Path, seconds" min={.4} max={10} step={.1} value={m.len || 1.5} onChange={len => s.motion({ len })} />}
      {!m.click && <Slider label="Start after, seconds" max={10} step={.1} value={o.animDelay || 0} onChange={animDelay => s.set({ animDelay })} />}
      <button className="btn full" onClick={again}><Clapperboard size={16} />Play it</button></div>}
    {Object.entries(sets).map(([g, list]) => <div key={g}><Head>{g}</Head><div className="fxs">{list.map(k => <Tile key={k} it={it} m={{ anim: k, delay: .12 }} name={nameOf(k)} on={anim === k} pick={() => s.animate(anim === k ? '' : k)} />)}</div></div>)}
    <Head>Add-on effects</Head><div className="fxs">{Object.entries(EXTRAS).map(([k, n]) => <Tile key={k} it={it} m={{ extra: k }} name={n} on={m.extra === k || (!m.extra && anim === k)} pick={() => { if (LOOPS.has(anim)) s.set({ anim: '' }); s.motion({ extra: m.extra === k || anim === k ? null : k }, true); again() }} />)}</div>
    {any && <button className="btn full fxoff" onClick={() => { s.preview(); s.set({ anim: '', animDelay: 0, motion: null }, true) }}>Remove animation</button>}</>
}

/* Movement for everything on the page, how the page arrives, and how long it stays. */
export function PageMotion({ s }) {
  const p = s.page, now = s.pageStyle, os = s.canvas.getObjects(), any = os.some(o => o.anim || o.motion), pic = os.find(isImage), its = useMemo(() => ({ photo: standIn('photo', pic), text: standIn('text'), other: standIn('other') }), [p.id, pic?.id]), many = s.pages.length > 1, [whole, setWhole] = useState(false)
  const tile = k => { const st = STYLES[k], m = st ? { anim: st[2], extra: st[4] } : { anim: k }; return <Tile key={k} it={/^photo/.test(k) ? its.photo : its.text} m={{ ...m, delay: .12 }} name={st?.[0] || nameOf(k)} on={now === k} pick={() => s.animatePage(now === k && !whole ? '' : k, whole)} /> }
  return <>
    {!os.length && <p className="hint">Add something to this page first, then choose how it moves.</p>}
    <button className="btn main full" onClick={() => s.animatePage('auto', true)}><Clapperboard size={17} />{many ? 'Animate the whole design' : 'Animate this page for me'}</button>
    {many && <label className="check"><input type="checkbox" checked={whole} onChange={e => setWhole(e.target.checked)} />Use my choice on all {s.pages.length} pages</label>}
    {Object.entries(PAGE_SETS).map(([g, list]) => <div key={g}><Head>{g}</Head><div className="fxs">{list.map(tile)}</div></div>)}
    <h3>Page</h3><Field label="Transition into this page"><select value={p.transition} onChange={e => s.setPage({ transition: e.target.value })}>{Object.entries(TRANSITIONS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
    <div className="row"><Num label="Seconds" min={.5} max={600} step={.5} value={p.duration || 5} onChange={duration => s.setPage({ duration })} />{many && <button className="btn" onClick={() => s.setPage({ transition: p.transition, duration: p.duration }, true)}>Use on all pages</button>}</div>
    {any && <button className="btn full fxoff" onClick={() => s.animatePage('', whole)}>Remove all animations</button>}</>
}
