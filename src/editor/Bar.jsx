/* The toolbar above the page, the small bar beside a selected item, and the right-click menu. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ActiveSelection, Group } from 'fabric'
import { PaintRoller, Copy, ClipboardPaste, CopyPlus, Trash2, Lock, Unlock, MoreHorizontal, ChevronsUp, ChevronsDown, ChevronUp, ChevronDown, ImageUp, Group as Gr, Ungroup, MessageSquarePlus, Volume2, Clock3, Image as Pic } from 'lucide-react'
import { effectColour, isImage, isText, strokeOnly } from '../lib/studio.js'
import { Scissors } from 'lucide-react'
import { VideoClip } from '../lib/render.js'
import { Slider, hex } from '../ui.jsx'
import { Pop } from '../home/parts.jsx'
import { Fill } from './Inspector.jsx'
import Colours from './Colours.jsx'
import { FlipButton, PhotoButtons, StyleButton } from './PhotoTools.jsx'
import { ClearIcon, EffectButton, TextTools } from './TextTools.jsx'

const kindOf = o => o?.meta?.kind
export const about = (s, o = s.active) => {
  const multi = o instanceof ActiveSelection, items = multi ? o.getObjects() : o ? [o] : [], text = items.find(isText), img = !multi && isImage(o), k = kindOf(o), widget = ['chart', 'table', 'qr'].includes(k)
  const group = o instanceof Group && !multi && !widget, shape = !!o && !multi && !text && !img && !(o instanceof Group) && !(o instanceof VideoClip)
  return { multi, items, text, img, widget, group, shape, frame: k === 'frame', line: shape && strokeOnly(o), curve: k === 'curve' }
}
/* Which settings panels make sense for what is selected. */
export function partsFor(s) {
  const o = s.active
  if (!o) return ['motion', 'sound', 'background']
  const a = about(s, o)
  return o.locked ? ['position'] : ['position', 'animate', a.text && 'font', a.text && 'effects', a.text && effectColour(a.text) && 'fxcolour', (a.text || (a.shape && !a.frame)) && 'colour', a.shape && !a.frame && 'border', a.img && 'edit', a.widget && 'data', a.group && 'colours'].filter(Boolean)
}

const Ic = ({ icon: I, label, on, ...p }) => <button className="icon" title={label} aria-label={label} aria-pressed={on} {...p}><I size={18} /></button>
const swatch = v => (v?.colorStops ? `linear-gradient(90deg,${v.colorStops[0].color},${v.colorStops.at(-1).color})` : v || '#fff')

const PartButton = ({ part, open, k, children }) => <button className="tb" aria-pressed={part === k} onClick={() => open(k)}>{children}</button>
export function Toolbar({ s, part, open, openDialog, removeBg, busy, ups, addFiles, swatches }) {
  const o = s.active, a = about(s, o)
  if (!o) return <div className="ctx" role="toolbar" aria-label="Page">
    <button className="tb sq" aria-pressed={part === 'background'} aria-label="Background colour" title="Background colour" onClick={() => open('background')}><i style={{ background: swatch(s.canvas.backgroundColor) }} /></button><PartButton part={part} open={open} k="motion">Animate</PartButton>
    <Pop className="tb" label="Page timing" button={<><Clock3 size={17} />{(s.page.duration || 5).toFixed(1)} s</>} panel="menu set">{() => <><Slider label="Seconds on screen" min={.5} max={Math.max(30, Math.ceil(s.page.duration || 5))} step={.5} value={s.page.duration || 5} onChange={duration => s.setPage({ duration })} /><button className="btn full" onClick={() => s.setPage({ duration: s.page.duration }, true)}>Use on all pages</button></>}</Pop>
    <PartButton part={part} open={open} k="sound"><Volume2 size={17} />{s.audio ? 'Sound on' : 'Sound'}</PartButton></div>
  if (o.locked) return <div className="ctx" role="toolbar" aria-label="Selection"><button className="tb" onClick={() => s.toggleLock()}><Unlock size={17} />Unlock</button><PartButton part={part} open={open} k="position">Position</PartButton></div>
  const t = a.text, colour = a.line ? o.stroke : o.fill
  return <div className="ctx" role="toolbar" aria-label="Selection">
    {t && <TextTools s={s} t={t} multi={a.multi} curve={a.curve} part={part} open={open} />}
    {(a.img || (o instanceof VideoClip && !a.multi)) && <PhotoButtons key={o.id} {...{ s, o, part, open, openDialog, removeBg, busy, ups, addFiles, swatches }} frame={a.frame} photo={a.img} />}
    {o instanceof VideoClip && !a.multi && <button className="tb" onClick={() => openDialog('timeline')}><Scissors size={17} />Trim and split</button>}
    {a.widget && <PartButton part={part} open={open} k="data">{{ chart: 'Edit data', table: 'Edit table', qr: 'Edit link' }[kindOf(o)]}</PartButton>}
    {a.group && <PartButton part={part} open={open} k="colours">Colours</PartButton>}
    {a.shape && !a.frame && <button className="tb round" aria-pressed={part === 'colour'} aria-label={a.line ? 'Line colour' : 'Fill colour'} title={a.line ? 'Line colour' : 'Fill colour'} onClick={() => open('colour')}><i style={{ background: swatch(colour) }} /></button>}
    {a.shape && !a.frame && <PartButton part={part} open={open} k="border">{a.line ? 'Line style' : 'Border'}</PartButton>}
    {!a.multi && !t && <FlipButton s={s} o={o} />}
    <Pop label="Transparency" title="Transparency" button={<ClearIcon />} panel="menu set">{() => <Slider label="Transparency" value={(a.items[0]?.opacity ?? 1) * 100} onChange={x => s.set({ opacity: x / 100 })} />}</Pop>
    {t && <EffectButton t={t} part={part} open={open} />}<PartButton part={part} open={open} k="animate">Animate</PartButton><PartButton part={part} open={open} k="position">Position</PartButton>{a.img && <StyleButton s={s} />}
    {!a.multi && (t || a.shape) && <><i className="div" /><Ic icon={PaintRoller} label={s.look ? 'Now click an item to give it this look' : 'Copy style'} on={!!s.look} onClick={() => s.copyStyle()} /></>}
  </div>
}

/* Colour of the text, its effect, a shape, a line or the page. Shapes and pages can also have a gradient. */
export function ColourPanel({ s, kind, swatches, brand, slot }) {
  const o = s.active, a = about(s), t = a.text, page = kind === 'background', fx = kind === 'fxcolour', st = t?.isEditing ? t.getSelectionStyles()[0]?.fill : null
  const [title, value, put] = page ? ['Page colour', s.canvas.backgroundColor, v => s.background(v)] : fx ? ['Effect colour', effectColour(t), color => s.effect(t.effect.name, { color })] : t ? ['Text colour', st ?? t.fill, fill => s.set({ fill })] : a.line ? ['Line colour', o.stroke, stroke => s.set({ stroke })] : ['Fill colour', o.fill, v => s.setFill(v)]
  const grad = page || (!t && !a.line), blend = !!value?.colorStops, clear = page && s.canvas.backgroundImage && <button className="btn full" onClick={() => s.backgroundImage(null)}>Remove background picture</button>
  if (grad && blend) return <>{clear}<Fill label={title} value={value} swatches={swatches} onChange={put} /></>
  return <Colours s={s} title={title} value={value} brand={brand} slot={slot} onChange={put}>{clear}{grad && <div className="tabs small"><button aria-pressed>Solid</button><button aria-pressed={false} onClick={() => put({ a: hex(value), b: '#FFC23D', angle: 90 })}>Gradient</button></div>}</Colours>
}
/* Which of the four order buttons would change anything. */
const canOrder = s => { const all = s.canvas.getObjects(), at = s.selected.map(o => all.indexOf(o)).sort((a, b) => a - b), n = at.length, top = at.every((x, i) => x === all.length - n + i), low = at.every((x, i) => x === i); return { up: !top, front: !top, down: !low, back: !low } }
export const OrderRow = ({ s }) => { const ok = canOrder(s); return <div className="two order">{[['up', 'Forward', ChevronUp], ['down', 'Backward', ChevronDown], ['front', 'To front', ChevronsUp], ['back', 'To back', ChevronsDown]].map(([k, n, I]) => <button key={k} className="btn" disabled={!ok[k]} onClick={() => s.order(k)}><I size={16} />{n}</button>)}</div> }

/* ---- commands shared by the small bar and the right-click menu ---- */
function Commands({ s, done, comment }) {
  const o = s.active, a = about(s), X = ({ icon: I, k, on, off, children }) => <button disabled={off} onClick={() => { done(); on() }}><I size={17} />{children}{k && <kbd>{k}</kbd>}</button>
  return <>{o && <X icon={Copy} k="Ctrl C" on={() => s.copy()}>Copy</X>}<X icon={ClipboardPaste} k="Ctrl V" off={!s.clip} on={() => s.paste()}>Paste</X>
    {o ? <><X icon={CopyPlus} k="Ctrl D" on={() => s.duplicate()}>Duplicate</X><X icon={Trash2} k="Delete" off={o.locked} on={() => s.remove()}>Delete</X><hr />
      <X icon={ChevronUp} k="]" on={() => s.order('up')}>Bring forward</X><X icon={ChevronsUp} on={() => s.order('front')}>Bring to front</X><X icon={ChevronDown} k="[" on={() => s.order('down')}>Send backward</X><X icon={ChevronsDown} on={() => s.order('back')}>Send to back</X><hr />
      {a.multi && <X icon={Gr} k="Ctrl G" on={() => s.group()}>Group</X>}{a.group && <X icon={Ungroup} k="Ctrl Shift G" on={() => s.ungroup()}>Ungroup</X>}
      <X icon={o.locked ? Unlock : Lock} on={() => s.toggleLock()}>{o.locked ? 'Unlock' : 'Lock'}</X>
      {a.img && !a.frame && !o.locked && <X icon={ImageUp} on={() => { const u = o.getSrc(); s.canvas.discardActiveObject(); s.canvas.remove(o); s.backgroundImage(u) }}>Set as background</X>}</>
      : <><hr /><X icon={CopyPlus} on={() => s.duplicatePage()}>Duplicate page</X><X icon={Trash2} off={s.pages.length < 2} on={() => s.deletePage()}>Delete page</X>{s.canvas.backgroundImage && <X icon={Pic} on={() => s.backgroundImage(null)}>Remove background picture</X>}</>}
    <X icon={MessageSquarePlus} on={comment}>Comment</X></>
}
export function FloatBar({ s, comment, stage }) {
  const ref = useRef(), o = s.active, a = about(s)
  useLayoutEffect(() => {
    if (!o) return
    const place = () => {
      const el = ref.current, x = s.active
      if (!el || !x) return
      const r = x.getBoundingRect(), z = s.zoom, box = s.canvas.wrapperEl.getBoundingClientRect(), view = stage.current.getBoundingClientRect(), w = el.offsetWidth
      let top = r.top * z - 50
      if (box.top + top < view.top + 4) top = (r.top + r.height) * z + 54
      top = Math.max(view.top + 4, Math.min(box.top + top, view.bottom - 46)) - box.top
      const left = Math.max(view.left + 4, Math.min(box.left + (r.left + r.width / 2) * z - w / 2, view.right - w - 16)) - box.left
      el.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`
    }
    place(); const c = s.canvas; c.on('after:render', place)
    return () => c.off('after:render', place)
  }, [o, s.zoom])
  if (!o || s.mode !== 'select') return null
  return <div className="floatbar" ref={ref} role="toolbar" aria-label="Quick actions">
    {a.multi && <button className="tb" onClick={() => s.group()}>Group</button>}{a.group && <button className="tb" onClick={() => s.ungroup()}>Ungroup</button>}
    <Ic icon={MessageSquarePlus} label="Comment" onClick={comment} />{o.locked ? <Ic icon={Unlock} label="Unlock" onClick={() => s.toggleLock()} /> : <><Ic icon={Lock} label="Lock" onClick={() => s.toggleLock()} /><Ic icon={CopyPlus} label="Duplicate" onClick={() => s.duplicate()} /><Ic icon={Trash2} label="Delete" onClick={() => s.remove()} /></>}
    <Pop label="More for this item" title="More" button={<MoreHorizontal size={18} />} panel="menu cmds">{close => <Commands s={s} done={close} comment={comment} />}</Pop></div>
}
export function ContextMenu({ s, at, onClose, comment }) {
  const ref = useRef(), [p, setP] = useState(null)
  useLayoutEffect(() => { const b = ref.current; setP({ left: Math.min(at.x, innerWidth - b.offsetWidth - 8), top: Math.max(8, Math.min(at.y, innerHeight - b.offsetHeight - 8)) }) }, [at])
  useEffect(() => {
    const out = e => { if (!ref.current?.contains(e.target)) onClose() }, key = e => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    addEventListener('pointerdown', out, true); addEventListener('keydown', key, true); addEventListener('wheel', out, true)
    return () => { removeEventListener('pointerdown', out, true); removeEventListener('keydown', key, true); removeEventListener('wheel', out, true) }
  }, [at])
  return <div ref={ref} className="menu pop cmds" style={p || { visibility: 'hidden' }}><Commands s={s} done={onClose} comment={comment} /></div>
}
