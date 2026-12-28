/* The video timeline for the page on screen: play, trim, split, move and change the speed of clips. */
import { useEffect, useReducer, useRef, useState } from 'react'
import { ChevronsLeftRightEllipsis, Lock, Pause, Play, Scissors, SkipBack, Trash2, ZoomIn, ZoomOut } from 'lucide-react'
import { VideoClip, freeVideo, loadVideo } from '../lib/render.js'
import { LONGEST, SPEEDS, moveTo, rows, trimEnd, trimStart } from '../lib/clips.js'

const clock = t => `${Math.floor(t / 60)}:${(Math.floor(t * 10) / 10 % 60).toFixed(1).padStart(4, '0')}`
/* Small pictures along each file, read once per file. */
const films = new Map()
function film(src, len, done) {
  if (films.has(src)) return films.get(src)
  const f = { step: Math.max(.5, len / 24), pics: [] }
  films.set(src, f)
  loadVideo(src).then(async v => {
    const c = Object.assign(document.createElement('canvas'), { height: 44, width: Math.max(16, Math.round(44 * v.videoWidth / v.videoHeight)) }), x = c.getContext('2d')
    f.w = c.width
    for (let t = 0; t < len; t += f.step) { await new Promise(r => { v.onseeked = r; v.currentTime = Math.min(len - .03, t + .02) }); x.drawImage(v, 0, 0, c.width, c.height); f.pics.push(c.toDataURL('image/jpeg', .6)); if (f.pics.length % 4 === 1) done() }
    freeVideo(v); done()
  }).catch(() => films.delete(src))
  return f
}

export default function Timeline({ s, locked, say }) {
  const [, tick] = useReducer(n => n + 1, 0), [z, setZ] = useState(1), [w, setW] = useState(800), box = useRef(), drag = useRef(null)
  useEffect(() => { s.onTime = tick; const o = new ResizeObserver(() => box.current && setW(box.current.clientWidth)); o.observe(box.current); return () => { s.onTime = null; o.disconnect() } }, [s])
  const clips = s.clips.map(o => ({ o, ...s.spanOf(o), film: film(o.getSrc(), o.getElement().duration, tick) })), sel = s.active instanceof VideoClip ? s.active : null
  const end = drag.current?.end ?? s.length, full = Math.max(end, ...clips.map(c => c.end)), pps = drag.current?.pps ?? Math.max(4, (w - 48) / full) * z, lanes = drag.current?.lanes ?? rows(clips), X = t => 16 + t * pps
  const step = [.1, .5, 1, 2, 5, 10, 30, 60, 120].find(n => n * pps >= 58) || 300, cut = !locked && s.cuttable, g = s.clipGaps, slack = clips.length > 0 && !clips.some(c => c.loops) && (g.any || g.end < s.length - .05)
  const at = e => (e.clientX - box.current.getBoundingClientRect().left + box.current.scrollLeft - 16) / pps
  /* Follows the pointer until it is let go. */
  const follow = (e, move, up) => {
    e.preventDefault(); e.stopPropagation()
    const el = e.currentTarget, mv = x => move(at(x), x); el.setPointerCapture(e.pointerId)
    el.addEventListener('pointermove', mv); el.addEventListener('lostpointercapture', () => { el.removeEventListener('pointermove', mv); up?.(); drag.current = null; tick() }, { once: true })
  }
  const scrub = e => { if (e.button) return; s.pause(); s.seek(at(e)); follow(e, t => s.seek(t)) }
  const pick = o => { s.canvas.setActiveObject(o); s.canvas.requestRenderAll() }
  const show = (c, t) => { const n = s.spanOf(c.o); s.seek(Math.min(Math.max(t, n.start), n.end - .02)) }
  const change = (c, kind, from, t) => { const len = c.o.getElement().duration; return kind === 'in' ? trimStart(from, t) : kind === 'out' ? trimEnd(from, t, len) : moveTo(from, t) }
  const grab = (e, c, kind) => {
    if (e.button) return
    s.pause(); pick(c.o)
    if (locked || c.o.locked) return e.stopPropagation()
    const from = s.clipProps(c.o), t0 = at(e), first = s.spanOf(c.o), long = first.end - first.start, stops = [0, s.time, s.length, ...clips.filter(x => x.id !== c.id).flatMap(x => [x.start, x.end])]
    drag.current = { pps, lanes, end: s.length }
    let moved = false
    const snap = (t, e2) => { if (e2.ctrlKey) return t; const n = stops.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a)); return Math.abs(n - t) * pps < 7 ? n : t }
    follow(e, (t, e2) => {
      if (!moved && Math.abs(t - t0) * pps < 3) return
      moved = true
      let to = (kind === 'in' ? first.start : kind === 'out' ? first.end : first.start) + t - t0
      if (kind === 'move') { const a = snap(to, e2), b = snap(to + long, e2) - long; to = a !== to ? a : b } else to = snap(to, e2)
      s.setClip(c.o, change(c, kind, from, to))
      if (kind !== 'move') show(c, kind === 'in' ? 0 : 1e9)
    }, () => moved && s.clipsDone(c.o))
  }
  const keys = (e, c, kind) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!d || locked || c.o.locked) return
    e.preventDefault(); e.stopPropagation()
    const n = s.spanOf(c.o); pick(c.o); s.setClip(c.o, change(c, kind, s.clipProps(c.o), (kind === 'out' ? n.end : n.start) + d * (e.shiftKey ? 1 : .1))); if (kind !== 'move') show(c, kind === 'in' ? 0 : 1e9); s.clipsDone(c.o)
  }
  const stretch = e => { if (e.button || locked) return; s.pause(); drag.current = { pps, lanes, end: s.length }; follow(e, t => { drag.current.end = Math.min(LONGEST, Math.max(.5, Math.round(t * 10) / 10)); tick() }, () => { const d = drag.current.end; if (d !== s.length) s.setPage({ duration: d }) }) }
  const stretchKey = e => { const d = { ArrowLeft: -.5, ArrowRight: .5 }[e.key]; if (d && !locked) { e.preventDefault(); e.stopPropagation(); s.setPage({ duration: Math.min(LONGEST, Math.max(.5, s.length + d)) }) } }
  const Ic = ({ icon: I, label, ...p }) => <button className="icon" title={label} aria-label={label} {...p}><I size={18} /></button>
  const pictures = c => { const { film: f } = c, width = (c.end - c.start) * pps; if (!f.w) return null; return Array.from({ length: Math.min(300, Math.ceil(width / f.w)) }, (_, i) => { const len = c.o.getElement().duration, t = (c.from + i * f.w / pps * c.speed) % len, p = f.pics[Math.min(f.pics.length - 1, Math.round(t / f.step))]; return p && <img key={i} src={p} alt="" draggable={false} style={{ width: f.w }} /> }) }
  return <section className="tl" aria-label="Video timeline">
    <div className="tlbar"><Ic icon={SkipBack} label="Back to the start" onClick={() => s.seek(0)} /><button className="icon playbtn" aria-label={s.playing ? 'Pause' : 'Play'} title={(s.playing ? 'Pause' : 'Play') + ' (Space)'} onClick={() => (s.playing ? s.pause() : s.play())}>{s.playing ? <Pause size={18} /> : <Play size={18} />}</button><span className="tltime">{clock(s.time)} / {clock(s.length)}</span>
      {!locked && <><i className="div" /><button className="tb" disabled={!cut} title="Split at the red line (S)" onClick={() => s.splitClip().catch(say)}><Scissors size={17} />Split</button>
        {sel && !sel.locked && <><label className="tlspeed">Speed<select value={sel.clipSpeed || 1} onChange={e => s.setSpeed(sel, +e.target.value)}>{SPEEDS.map(n => <option key={n} value={n}>{n}×</option>)}</select></label><Ic icon={Trash2} label="Delete clip" onClick={() => s.remove()} /></>}
        {slack && <button className="tb" title="Move clips together and end the page with the last one" onClick={() => s.closeGaps()}><ChevronsLeftRightEllipsis size={17} />Close gaps</button>}</>}
      <span className="grow" /><Ic icon={ZoomOut} label="Zoom the timeline out" disabled={z <= 1} onClick={() => setZ(z / 2)} /><Ic icon={ZoomIn} label="Zoom the timeline in" disabled={z >= 16} onClick={() => setZ(z * 2)} /></div>
    <div className="tlscroll" ref={box}><div className="tlin" style={{ width: Math.max(w, X(full) + 32) }} onPointerDown={scrub}>
      <div className="tlruler" aria-hidden="true">{Array.from({ length: Math.floor((Math.max(full, (w - 48) / pps)) / step) + 1 }, (_, i) => <span key={i} style={{ left: X(i * step) }}>{step < 1 ? (i * step).toFixed(1) : clock(i * step).replace(/\.0$/, '')}</span>)}</div>
      <div className="tllanes" style={{ height: lanes.count * 52 }}>
        {clips.map(c => { const name = c.o.name || 'Video', secs = (c.end - c.start).toFixed(1); return <div key={c.id} className="tlclip" data-on={sel === c.o || undefined} style={{ left: X(c.start), width: Math.max(6, (c.end - c.start) * pps), top: (lanes.of.get(c.id) || 0) * 52 }}>
          <button className="tlbody" aria-label={`${name}, ${secs} seconds, starts at ${c.start.toFixed(1)}. Arrow keys move it`} onPointerDown={e => grab(e, c, 'move')} onClick={() => pick(c.o)} onKeyDown={e => keys(e, c, 'move')}><span className="tlpics">{pictures(c)}</span><b>{c.o.locked && <Lock size={12} />}{secs} s{c.speed !== 1 && `, ${c.speed}×`}{c.loops && ', repeats'}</b></button>
          {!locked && !c.o.locked && [['in', 'Trim the start', c.start], ['out', 'Trim the end', c.end]].map(([k, n, v]) => <i key={k} className={'tlgrip ' + k} role="slider" tabIndex={0} aria-label={`${n} of ${name}`} aria-valuemin={0} aria-valuemax={LONGEST} aria-valuenow={v} onPointerDown={e => grab(e, c, k)} onKeyDown={e => keys(e, c, k)} />)}</div> })}
        {!clips.length && <p className="tlnone">{locked ? 'There are no video clips on this page.' : 'Add a video from Uploads and it will show up here.'}</p>}</div>
      <div className="tlafter" style={{ left: X(end) }} /><i className="tlend" role="slider" tabIndex={locked ? -1 : 0} aria-label="Page length" aria-valuemin={.5} aria-valuemax={LONGEST} aria-valuenow={end} title={`Page ends at ${clock(end)}. Drag to change`} style={{ left: X(end) }} onPointerDown={stretch} onKeyDown={stretchKey} />
      <div className="tlhead" style={{ left: X(s.time) }} aria-hidden="true" /></div></div></section>
}
