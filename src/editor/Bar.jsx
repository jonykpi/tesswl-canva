/* The toolbar above the page, the small bar beside a selected item, and the right-click menu. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ActiveSelection, Group } from 'fabric'
import { Bold, Italic, Underline, Strikethrough, CaseUpper, AlignLeft, AlignCenter, AlignRight, AlignJustify, List, MoveVertical, Blend, Copy, ClipboardPaste, CopyPlus, Trash2, Lock, Unlock, MoreHorizontal, ChevronsUp, ChevronsDown, ChevronUp, ChevronDown, Crop, Eraser, Layers, ImageUp, Group as Gr, Ungroup, Minus, Plus, MessageSquarePlus, FlipHorizontal2, FlipVertical2, Volume2, Clock3, Image as Pic } from 'lucide-react'
import { isImage, isText, strokeOnly } from '../lib/studio.js'
import { FONTS } from '../lib/catalog.js'
import { Scissors } from 'lucide-react'
import { VideoClip } from '../lib/render.js'
import { Color, Num, Slider } from '../ui.jsx'
import { Pop } from '../home/parts.jsx'
import { Fill } from './Inspector.jsx'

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
  return o.locked ? ['position'] : ['position', 'animate', a.text && 'font', a.text && 'effects', (a.text || (a.shape && !a.frame)) && 'colour', a.shape && !a.frame && 'border', a.img && 'edit', a.widget && 'data', a.group && 'colours'].filter(Boolean)
}

const Ic = ({ icon: I, label, on, ...p }) => <button className="icon" title={label} aria-label={label} aria-pressed={on} {...p}><I size={18} /></button>
const swatch = v => (v?.colorStops ? `linear-gradient(90deg,${v.colorStops[0].color},${v.colorStops.at(-1).color})` : v || '#fff')

const PartButton = ({ part, open, k, children }) => <button className="tb" aria-pressed={part === k} onClick={() => open(k)}>{children}</button>
export function Toolbar({ s, part, open, openDialog, removeBg, split, busy }) {
  const o = s.active, a = about(s, o)
  if (!o) return <div className="ctx" role="toolbar" aria-label="Page">
    <button className="tb sq" aria-pressed={part === 'background'} aria-label="Background colour" title="Background colour" onClick={() => open('background')}><i style={{ background: swatch(s.canvas.backgroundColor) }} /></button><PartButton part={part} open={open} k="motion">Animate</PartButton>
    <Pop className="tb" label="Page timing" button={<><Clock3 size={17} />{(s.page.duration || 5).toFixed(1)} s</>} panel="menu set">{() => <><Slider label="Seconds on screen" min={.5} max={Math.max(30, Math.ceil(s.page.duration || 5))} step={.5} value={s.page.duration || 5} onChange={duration => s.setPage({ duration })} /><button className="btn full" onClick={() => s.setPage({ duration: s.page.duration }, true)}>Use on all pages</button></>}</Pop>
    <PartButton part={part} open={open} k="sound"><Volume2 size={17} />{s.audio ? 'Sound on' : 'Sound'}</PartButton></div>
  if (o.locked) return <div className="ctx" role="toolbar" aria-label="Selection"><button className="tb" onClick={() => s.toggleLock()}><Unlock size={17} />Unlock</button><PartButton part={part} open={open} k="position">Position</PartButton></div>
  const t = a.text, st = t?.isEditing && t.selectionStart !== t.selectionEnd ? t.getSelectionStyles()[0] || {} : {}, v = k => st[k] ?? t[k]
  const size = t && Math.round(v('fontSize') * t.scaleY * 10) / 10, setSize = n => s.set({ fontSize: Math.max(4, Math.min(2000, n)) / t.scaleY }, true), bold = t && (v('fontWeight') === 'bold' || +v('fontWeight') >= 600), ital = t && v('fontStyle') === 'italic', list = t && /^• /m.test(t.text)
  const aligns = [['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight], ['justify', AlignJustify]], ai = Math.max(0, aligns.findIndex(x => x[0] === t?.textAlign))
  const colour = t ? v('fill') : a.line ? o.stroke : o.fill
  return <div className="ctx" role="toolbar" aria-label="Selection">
    {t && <><button className="tb font" aria-pressed={part === 'font'} aria-label={'Font, ' + t.fontFamily} onClick={() => open('font')} style={{ fontFamily: t.fontFamily }}>{t.fontFamily}</button>
      <span className="stepper"><button aria-label="Smaller text" onClick={() => setSize(size - 1)}><Minus size={15} /></button><Num label="Text size" min={4} max={2000} value={size} onChange={setSize} /><button aria-label="Larger text" onClick={() => setSize(size + 1)}><Plus size={15} /></button></span></>}
    {a.img && <><PartButton part={part} open={open} k="edit">Edit</PartButton>{!a.frame && <button className="tb" onClick={() => openDialog('crop')}><Crop size={17} />Crop</button>}<button className="tb" disabled={busy} onClick={removeBg}><Eraser size={17} />{busy ? 'Working' : 'Remove background'}</button>{!a.frame && <button className="tb" disabled={busy} onClick={split}><Layers size={17} />Split</button>}</>}
    {o instanceof VideoClip && !a.multi && <button className="tb" onClick={() => openDialog('timeline')}><Scissors size={17} />Trim and split</button>}
    {a.widget && <PartButton part={part} open={open} k="data">{{ chart: 'Edit data', table: 'Edit table', qr: 'Edit link' }[kindOf(o)]}</PartButton>}
    {a.group && <PartButton part={part} open={open} k="colours">Colours</PartButton>}
    {(t || (a.shape && !a.frame)) && <button className={t ? 'tb tx' : 'tb sq'} aria-pressed={part === 'colour'} aria-label={t ? 'Text colour' : a.line ? 'Line colour' : 'Fill colour'} title={t ? 'Text colour' : 'Colour'} onClick={() => open('colour')}>{t ? <>A<i style={{ background: swatch(colour) }} /></> : <i style={{ background: swatch(colour) }} />}</button>}
    {a.shape && !a.frame && <PartButton part={part} open={open} k="border">{a.line ? 'Line style' : 'Border'}</PartButton>}
    {t && <><Ic icon={Bold} label="Bold" on={bold} onClick={() => s.set({ fontWeight: bold ? 'normal' : 'bold' }, true)} /><Ic icon={Italic} label="Italic" on={ital} onClick={() => s.set({ fontStyle: ital ? 'normal' : 'italic' }, true)} /><Ic icon={Underline} label="Underline" on={!!v('underline')} onClick={() => s.set({ underline: !v('underline') }, true)} /><Ic icon={Strikethrough} label="Strikethrough" on={!!v('linethrough')} onClick={() => s.set({ linethrough: !v('linethrough') }, true)} />
      {!a.multi && <Ic icon={CaseUpper} label="Upper case" onClick={() => s.set({ text: t.text === t.text.toUpperCase() ? t.text.toLowerCase() : t.text.toUpperCase() }, true)} />}
      {!a.curve && <Ic icon={aligns[ai][1]} label={`Alignment: ${aligns[ai][0]}. Click for the next one`} onClick={() => s.set({ textAlign: aligns[(ai + 1) % 4][0] }, true)} />}
      {!a.multi && !a.curve && <Ic icon={List} label="Bullet list" on={list} onClick={() => s.set({ text: t.text.split('\n').map(l => (list ? l.replace(/^• /, '') : '• ' + l)).join('\n'), textAlign: list ? t.textAlign : 'left' }, true)} />}
      <Pop label="Spacing" title="Spacing" button={<MoveVertical size={18} />} panel="menu set">{() => <><Slider label="Letter spacing" min={-200} max={1000} step={10} value={t.charSpacing} onChange={charSpacing => s.set({ charSpacing })} /><Slider label="Line spacing" min={.5} max={4} step={.05} value={t.lineHeight} onChange={lineHeight => s.set({ lineHeight })} /></>}</Pop>
      <PartButton part={part} open={open} k="effects">Effects</PartButton></>}
    {!a.multi && !t && <><Ic icon={FlipHorizontal2} label="Flip across" onClick={() => s.set({ flipX: !o.flipX }, true)} /><Ic icon={FlipVertical2} label="Flip down" onClick={() => s.set({ flipY: !o.flipY }, true)} /></>}
    <i className="div" /><PartButton part={part} open={open} k="animate">Animate</PartButton><PartButton part={part} open={open} k="position">Position</PartButton>
    <Pop label="Transparency" title="Transparency" button={<Blend size={18} />} panel="menu set">{() => <Slider label="Opacity" value={(a.items[0]?.opacity ?? 1) * 100} onChange={x => s.set({ opacity: x / 100 })} />}</Pop>
  </div>
}

export function FontPanel({ s, brand }) {
  const [q, setQ] = useState(''), now = about(s).text?.fontFamily, mine = [...new Set([brand.heading, brand.body].filter(Boolean))], hit = f => f.toLowerCase().includes(q.toLowerCase())
  const Row = ({ f }) => <button className="frow" aria-pressed={f === now} style={{ fontFamily: f }} onClick={() => s.setFont(f)}>{f}</button>
  return <><input type="search" placeholder="Search fonts" aria-label="Search fonts" value={q} onChange={e => setQ(e.target.value)} />{mine.some(hit) && <><h3>Brand fonts</h3>{mine.filter(hit).map(f => <Row key={f} f={f} />)}</>}<h3>All fonts</h3>{FONTS.filter(hit).map(f => <Row key={f} f={f} />)}{!FONTS.some(hit) && <p className="empty">No font has that name.</p>}</>
}
export function ColourPanel({ s, swatches }) {
  const o = s.active, a = about(s)
  if (a.text) return <Color label="Text colour" value={a.text.isEditing ? a.text.getSelectionStyles()[0]?.fill ?? a.text.fill : a.text.fill} swatches={swatches} onChange={fill => s.set({ fill })} />
  return a.line ? <Color label="Line colour" value={o.stroke} swatches={swatches} onChange={stroke => s.set({ stroke })} /> : <Fill label="Fill" value={o.fill} swatches={swatches} onChange={v => s.setFill(v)} />
}
export const OrderRow = ({ s }) => <div className="two order">{[['up', 'Forward', ChevronUp], ['down', 'Backward', ChevronDown], ['front', 'To front', ChevronsUp], ['back', 'To back', ChevronsDown]].map(([k, n, I]) => <button key={k} className="btn" onClick={() => s.order(k)}><I size={16} />{n}</button>)}</div>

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
    <Ic icon={MessageSquarePlus} label="Comment" onClick={comment} />{o.locked ? <Ic icon={Unlock} label="Unlock" onClick={() => s.toggleLock()} /> : <><Ic icon={CopyPlus} label="Duplicate" onClick={() => s.duplicate()} /><Ic icon={Trash2} label="Delete" onClick={() => s.remove()} /></>}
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
