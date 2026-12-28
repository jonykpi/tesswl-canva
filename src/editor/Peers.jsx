/* Other people's pointers and what they have selected, drawn over the page. */
import { useEffect, useReducer } from 'react'
import { MousePointer2 } from 'lucide-react'

export default function Peers({ s, stage }) {
  const [, tick] = useReducer(n => n + 1, 0)
  useEffect(() => {
    // Our own pointer, at most 20 times a second.
    let last = 0, timer
    const send = (x, y) => { clearTimeout(timer); const go = () => { last = Date.now(); s.tell({ x, y }) }, wait = 50 - (Date.now() - last); wait > 0 ? timer = setTimeout(go, wait) : go() }
    const move = e => { const b = s.canvas.lowerCanvasEl.getBoundingClientRect(); send(Math.round((e.clientX - b.left) / s.zoom), Math.round((e.clientY - b.top) / s.zoom)) }, out = () => send(null, null)
    const drawn = () => { if (s.others().length) tick() }, el = stage.current, aw = s.live.awareness
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', out); aw.on('change', tick); s.canvas.on('after:render', drawn)
    return () => { clearTimeout(timer); el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', out); aw.off('change', tick); s.canvas.off?.('after:render', drawn) }
  }, [s])
  const list = s.dead ? [] : s.others().filter(p => p.at.page === s.page.id)
  if (!list.length) return null
  const objs = new Map(s.canvas.getObjects().map(o => [o.id, o])), z = s.zoom
  return <div className="peers" aria-hidden="true">{list.map(p => {
    const boxes = p.at.sel.map(id => objs.get(id)).filter(Boolean).map(o => [o.id, o.getBoundingRect()])
    return <div key={p.key} style={{ '--c': p.user.color }}>
      {boxes.map(([id, b], i) => <i key={id} className="pbox" style={{ left: b.left * z, top: b.top * z, width: b.width * z, height: b.height * z }}>{!i && <b>{p.user.name}{p.at.edit === id && ' is typing'}</b>}</i>)}
      {p.at.x !== null && p.at.y !== null && <span className="pptr" style={{ transform: `translate(${p.at.x * z}px,${p.at.y * z}px)` }}><MousePointer2 size={20} />{!boxes.length && <b>{p.user.name}</b>}</span>}
    </div>
  })}</div>
}
