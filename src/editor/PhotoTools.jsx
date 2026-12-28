/* Everything for photos: the toolbar buttons, the Edit panel, the eraser and the crop window. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { ActiveSelection } from 'fabric'
import { Ban, Eraser, Layers, SlidersHorizontal, ImageUpscale, Clapperboard, Crop, Scissors, ChevronLeft, ChevronRight, FlipHorizontal2, FlipVertical2, PaintRoller, ImageUp, Undo2, WandSparkles } from 'lucide-react'
import { useApp } from '../app-context.js'
import { api, upload } from '../api.js'
import { FILTERS, SHADE, SHADES, SHADE_SET, autoAdjust, mainColours, sample, tile, toHsl } from '../lib/photo.js'
import { isImage } from '../lib/studio.js'
import { Color, Modal, Slider, hex } from '../ui.jsx'
import { Pop } from '../home/parts.jsx'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
/* The main colours are looked up once for each picture and crop. */
const known = new WeakMap()
const coloursOf = o => { const key = [o.getSrc?.()?.slice(-80), o.cropX, o.cropY, o.width, o.height].join(), k = known.get(o); if (k?.key === key) return k.list; let list = []; try { list = mainColours(o) } catch { /* a picture from elsewhere that may not be read */ } known.set(o, { key, list }); return list }
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
const rangeOf = (o, c) => o.adjust?.range?.find(r => r[0] === c.hex) || [c.hex, c.hue, 0, 0, 0]
const setRange = (s, o, r) => s.adjust({ range: [...(o.adjust?.range || []).filter(x => x[0] !== r[0]), r].slice(-3) })
const looksLike = ([h, hue, dh, ds, dl]) => { const [, q, l] = toHsl(...rgb(h)); return `hsl(${((hue + dh + 1) % 1) * 360} ${clamp(q * (1 + ds), 0, 1) * 100}% ${clamp(l + dl * .35, 0, 1) * 100}%)` }
const LINES = [['', 'No border', null], ['solid', 'Solid line', ''], ['dash', 'Long dashes', '9 5'], ['short', 'Short dashes', '4 4'], ['dots', 'Dots', '.1 5']]
const LineIcon = () => <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 4H18" stroke="currentColor" strokeWidth="1.500" /><path d="M2 9H18" stroke="currentColor" strokeWidth="2.500" /><path d="M2 15H18" stroke="currentColor" strokeWidth="4" /></svg>
const CornerIcon = () => <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 18V10A7 7 0 0 1 10 3H18" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" /></svg>

export function PhotoButtons({ s, o, part, open, openDialog, removeBg, busy, ups, addFiles, swatches, frame, photo }) {
  const d = o.deco || {}, e = d.edge, dots = photo ? coloursOf(o) : []
  const line = k => s.deco({ edge: k && { width: 8 * s.unit / 1080, color: '#14241F', ...e, style: k } }, true)
  return <>
    {photo && <><button className="tb" aria-pressed={part === 'edit'} onClick={() => open('edit')}>Edit</button>
      <Pop className="tb" label="Replace picture" button="Replace" panel="menu repl">{close => <Swap {...{ s, o, ups, addFiles, close }} />}</Pop>
      <button className="tb" disabled={busy} onClick={removeBg}>{busy ? 'Working' : 'Remove background'}</button>
      <button className="tb" onClick={() => openDialog('erase')}><Eraser size={17} />Eraser</button>
      {dots.map((c, i) => { const r = rangeOf(o, c); return <label key={c.hex} className="tb round dot" title={`Photo colour ${i + 1}`}><i style={{ background: looksLike(r) }} /><input type="color" aria-label={`Change photo colour ${i + 1}`} defaultValue={c.hex} onChange={ev => { const [, q0, l0] = toHsl(...rgb(c.hex)), [h, q, l] = toHsl(...rgb(ev.target.value)); setRange(s, o, [c.hex, c.hue, q < .05 ? 0 : ((h - c.hue + 1.5) % 1) - .5, clamp(q / Math.max(q0, .05) - 1, -1, 1), clamp((l - l0) / .35, -1, 1)]) }} /></label> })}</>}
    {!frame && <><Pop label="Border" title="Border" button={<LineIcon />} panel="menu set">{() => <>
      <div className="lines" role="group" aria-label="Border style">{LINES.map(([k, n, dash]) => <button key={k} aria-label={n} title={n} aria-pressed={(e ? e.style || 'solid' : '') === k} onClick={() => line(k)}>{k ? <svg viewBox="0 0 34 10" aria-hidden="true"><path d="M3 5H31" stroke="currentColor" strokeWidth="3.500" strokeDasharray={dash} strokeLinecap={k === 'dots' ? 'round' : 'butt'} /></svg> : <Ban size={18} />}</button>)}</div>
      <Slider label="Border weight" max={100} value={Math.round((e?.width || 0) * 1080 / s.unit)} onChange={v => s.deco({ edge: v ? { color: '#14241F', style: 'solid', ...e, width: v * s.unit / 1080 } : null })} />
      {e && <Color label="Border colour" value={e.color} swatches={swatches.slice(0, 11)} onChange={color => s.deco({ edge: { ...e, color } })} />}</>}</Pop>
    <Pop label="Corner rounding" title="Corner rounding" button={<CornerIcon />} panel="menu set">{() => <Slider label="Corner rounding" value={d.round || 0} onChange={round => s.deco({ round })} />}</Pop></>}
    {photo && !frame && <button className="tb" onClick={() => openDialog('crop')}><Crop size={17} />Crop</button>}</>
}
export const FlipButton = ({ s, o }) => <Pop className="tb" label="Flip" button="Flip" panel="menu tiny">{close => <><button aria-pressed={!!o.flipX} onClick={() => { close(); s.set({ flipX: !o.flipX }, true) }}><FlipHorizontal2 size={17} />Flip horizontal</button><button aria-pressed={!!o.flipY} onClick={() => { close(); s.set({ flipY: !o.flipY }, true) }}><FlipVertical2 size={17} />Flip vertical</button></>}</Pop>
export const StyleButton = ({ s }) => <button className="tb" aria-pressed={!!s.look} title={s.look ? 'Now click another picture to give it this look' : 'Copies the look: adjustments, border, corners, shadow and transparency'} onClick={() => s.copyStyle()}><PaintRoller size={17} />{s.look ? 'Click a picture' : 'Copy style'}</button>
function Swap({ s, o, ups, addFiles, close }) {
  const { say } = useApp(), file = useRef(), pics = ups.filter(u => u.type?.startsWith('image/') && u.type !== 'image/svg+xml'), put = u => { close(); s.replacePicture(o, u.url).catch(say) }
  return <><button className="btn full" onClick={() => file.current.click()}><ImageUp size={17} />Upload a picture</button><input ref={file} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" onChange={async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const [u] = await addFiles([f]) || []; if (u) put(u) }} />
    {pics.length ? <div className="pics">{pics.slice(0, 60).map(u => <button key={u.id} title={u.name} aria-label={`Use ${u.name}`} onClick={() => put(u)}><img src={u.url} alt="" loading="lazy" /></button>)}</div> : <p className="hint">Your uploaded pictures will show here.</p>}</>
}

/* ---- the Edit panel ---- */
const ADJUST = [
  ['White balance', [['heat', 'Temperature'], ['tint', 'Tint']]],
  ['Light', [['brightness', 'Brightness', .6], ['contrast', 'Contrast', .6], ['high', 'Highlights'], ['low', 'Shadows'], ['white', 'Whites'], ['black', 'Blacks']]],
  ['Colour', [['vibrance', 'Vibrance'], ['saturation', 'Saturation'], ['hue', 'Hue']]],
  ['Texture', [['sharp', 'Sharpness'], ['clarity', 'Clarity'], ['vignette', 'Vignette'], ['blur', 'Blur', .6, 0], ['noise', 'Grain', 200, 0], ['pixel', 'Pixelate', 40, 0]]]
]
const Canvas = ({ of: c }) => { const r = useRef(); useEffect(() => { r.current.replaceChildren(c) }, [c]); return <span ref={r} /> }
function Adjust({ s, o, back }) {
  const a = o.adjust || {}, dots = coloursOf(o), [at, setAt] = useState(0), c = dots[at], r = c && rangeOf(o, c), touched = Object.keys(a).some(k => !['filter', 'power'].includes(k))
  return <><button className="back" onClick={back}><ChevronLeft size={18} />Adjust</button>
    <button className="btn full" onClick={() => s.adjust({ ...autoAdjust(o) })}><WandSparkles size={17} />Auto-adjust</button>
    {ADJUST.map(([g, list]) => <div key={g}><h3>{g}</h3>
      {g === 'Colour' && <label className="toggle"><span>Invert colours</span><input type="checkbox" role="switch" checked={!!a.invert} onChange={e => s.adjust({ invert: e.target.checked ? 1 : 0 })} /></label>}
      {list.map(([k, n, max = 1, min = -100]) => <Slider key={k} label={n} min={min} max={100} value={Math.round((a[k] || 0) / max * 100)} onChange={v => s.adjust({ [k]: k === 'pixel' && v ? Math.max(2, v * max / 100) : v * max / 100 })} />)}
      {g === 'Colour' && c && <><h3>Colour edit</h3><div className="edots" role="group" aria-label="Colour to change">{dots.map((x, i) => <button key={x.hex} aria-pressed={at === i} aria-label={`Photo colour ${i + 1}`} onClick={() => setAt(i)}><i style={{ background: `linear-gradient(90deg,${x.hex} 50%,${looksLike(rangeOf(o, x))} 50%)` }} /></button>)}</div>
        {[['Hue', 2, .5], ['Saturation', 3, 1], ['Lightness', 4, 1]].map(([n, i, max]) => <Slider key={n} label={n + ' of this colour'} min={-100} value={Math.round(r[i] / max * 100)} onChange={v => setRange(s, o, r.with(i, v * max / 100))} />)}</>}</div>)}
    {touched && <button className="btn full fxoff" onClick={() => s.adjust(a.filter ? { filter: a.filter, power: a.power } : {}, true)}>Reset adjustments</button>}</>
}
export function EditPanel({ s, removeBg, split, busy, openDialog, open, say, addUp }) {
  const o = s.active, a = o.adjust || {}, frame = o.meta?.kind === 'frame', [view, setView] = useState(''), [group, setGroup] = useState(''), [work, setWork] = useState(false)
  const small = useMemo(() => { try { const x = sample(o, 120, true); x.data(); return x } catch { return null } }, [o.getSrc(), o.cropX, o.cropY, o.width, o.height]), tiles = useMemo(() => Object.fromEntries(Object.entries(FILTERS).map(([g, l]) => [g, Object.entries(l).map(([n, f]) => [n, small && tile(small, f)])])), [small])
  if (view === 'adjust') return <Adjust s={s} o={o} back={() => setView('')} />
  const pick = n => s.adjust({ filter: a.filter === n ? undefined : n, power: undefined }), sh = o.deco?.shade, setSh = p => s.deco({ shade: { ...sh, ...p } })
  const bigger = async () => { setWork(true); try { const u = await enlarge(o); addUp(u); await s.replaceSource(o, u.url); say(`The picture is now ${u.w} × ${u.h} pixels`) } catch (e) { say(e) } setWork(false) }
  const T = ({ icon: I, on, children, off }) => <button className="ptool" disabled={off || busy || work} onClick={on}><span><I size={22} /></span>{children}</button>
  const Strip = ({ g, list }) => <div className="fxs">{list.map(([n, c]) => <button key={n} className="fx pic" aria-pressed={a.filter === n} onClick={() => pick(n)}>{c ? <Canvas of={c} /> : <span />}{n}</button>)}</div>
  const strength = a.filter && <Slider label={`${a.filter}, strength`} value={Math.round((a.power ?? 1) * 100)} onChange={v => s.adjust({ power: v / 100 })} />
  if (group) return <><button className="back" onClick={() => setGroup('')}><ChevronLeft size={18} />{group}</button>{strength}<Strip g={group} list={tiles[group]} />{a.filter && <button className="btn full fxoff" onClick={() => pick(a.filter)}>Remove filter</button>}</>
  return <>
    <h3>Tools</h3><div className="ptools"><T icon={SlidersHorizontal} on={() => setView('adjust')}>Adjust</T><T icon={Scissors} on={removeBg}>{busy ? 'Working' : 'Remove background'}</T><T icon={Eraser} on={() => openDialog('erase')}>Eraser</T>{!frame && <T icon={Layers} on={split}>Split into layers</T>}<T icon={ImageUpscale} on={bigger}>{work ? 'Working' : 'Enlarge 2×'}</T><T icon={Clapperboard} on={() => { s.animate('photoZoom'); open('animate') }}>Make it move</T></div>
    <h3>Filters</h3>{strength}{Object.entries(tiles).map(([g, list]) => <div key={g}><div className="chead"><h3>{g}</h3><button className="link" onClick={() => setGroup(g)}>See all</button></div><Strip g={g} list={list.slice(0, 3)} /></div>)}
    {a.filter && <button className="btn full" onClick={() => pick(a.filter)}>Remove filter</button>}
    {!frame && <><h3>Shadows</h3><div className="fxs"><button className="fx" aria-pressed={!sh} onClick={() => s.deco({ shade: null }, true)}><span><Ban size={24} /></span>None</button>{Object.entries(SHADES).map(([k, n]) => <button key={k} className="fx" aria-pressed={sh?.kind === k} onClick={() => s.deco({ shade: { ...sh, kind: k } }, true)}><span><i className={'shd shd-' + k} /></span>{n}</button>)}</div>
      {sh && <div className="mvset">{SHADE_SET[sh.kind].map(k => <Slider key={k} label={{ size: 'Size', blur: 'Blur', dist: 'Distance', angle: 'Direction', alpha: 'Strength' }[k]} min={k === 'angle' ? -180 : 0} max={k === 'angle' ? 180 : 100} value={sh[k] ?? SHADE[k]} onChange={v => setSh({ [k]: v })} />)}<Color label="Shadow colour" value={sh.color || SHADE.color} swatches={['#14241F', '#000000', '#FFFFFF', '#FF5A36', '#FFC23D', '#8CC7FF', '#7A3CFF']} onChange={v => setSh({ color: hex(v) })} /></div>}</>}</>
}

/* ---- changing the picture file ---- */
const board = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) })
const load = async o => { const im = new Image(); im.src = o.getSrc(); await im.decode(); return im }
const store = async (c, o, what, type = 'image/png') => { const b = await new Promise(r => c.toBlob(r, type, .94)); if (!b) throw new Error('The picture could not be saved.'); return upload(new File([b], `${(o.name || 'Picture').replace(/\.\w+$/, '')} ${what}.${type === 'image/png' ? 'png' : 'jpg'}`, { type })) }
const kindOf = o => (/\.jpe?g($|\?)/i.test(o.getSrc()) ? 'image/jpeg' : 'image/png')
/* Twice the pixels, with the edges sharpened. It cannot invent detail that was never there. */
async function enlarge(o) {
  const im = await load(o), k = Math.min(2, 3000 / Math.max(im.width, im.height))
  if (k < 1.15) throw new Error('This picture is already as large as Tessel keeps them, 3000 pixels.')
  const c = board(im.width * k, im.height * k), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height)
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data, q = p.slice(), W = c.width * 4
  for (let i = W; i < p.length - W; i++) if (i % 4 < 3) { const v = q[i], blur = (q[i - 4] + q[i + 4] + q[i - W] + q[i + W]) / 4, m = v - blur; p[i] = v + m * (Math.abs(m) > 1.5 ? 1.5 : .3) }
  g.putImageData(d, 0, 0)
  return { ...await store(c, o, 'enlarged', kindOf(o)), w: c.width, h: c.height }
}
/* Fills a marked part from what surrounds it, working from coarse to fine, then adds a little of the picture's own grain. */
function fillIn(g, mask, W, H) {
  const m = mask.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = 0, y1 = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[(y * W + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  if (x1 < x0) return
  const pad = Math.round(Math.max(24, (x1 - x0 + y1 - y0) * .25)); x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W, x1 + pad); y1 = Math.min(H, y1 + pad)
  const w = x1 - x0, h = y1 - y0, id = g.getImageData(x0, y0, w, h), p = id.data, levels = []
  let cur = { w, h, v: new Float32Array(w * h * 4) }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, on = m[((y + y0) * W + x + x0) * 4 + 3] > 40 ? 0 : 1; for (let n = 0; n < 3; n++) cur.v[i + n] = p[i + n] * on; cur.v[i + 3] = on }
  levels.push(cur)
  while (cur.w > 1 || cur.h > 1) {
    const a = cur, b = { w: Math.max(1, Math.ceil(a.w / 2)), h: Math.max(1, Math.ceil(a.h / 2)) }; b.v = new Float32Array(b.w * b.h * 4)
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { const i = (y * a.w + x) * 4, j = ((y >> 1) * b.w + (x >> 1)) * 4; for (let n = 0; n < 4; n++) b.v[j + n] += a.v[i + n] }
    for (let j = 0; j < b.v.length; j += 4) if (b.v[j + 3] > 1) { const k = b.v[j + 3]; for (let n = 0; n < 4; n++) b.v[j + n] /= k }
    levels.push(cur = b)
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const a = levels[l], b = levels[l + 1]
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
      const i = (y * a.w + x) * 4, k = a.v[i + 3]; if (k >= 1) continue
      const fx = clamp((x - .5) / 2, 0, b.w - 1), fy = clamp((y - .5) / 2, 0, b.h - 1), X = fx | 0, Y = fy | 0, u = fx - X, v = fy - Y, X1 = Math.min(b.w - 1, X + 1), Y1 = Math.min(b.h - 1, Y + 1)
      for (let n = 0; n < 3; n++) a.v[i + n] += (1 - k) * ((b.v[(Y * b.w + X) * 4 + n] * (1 - u) + b.v[(Y * b.w + X1) * 4 + n] * u) * (1 - v) + (b.v[(Y1 * b.w + X) * 4 + n] * (1 - u) + b.v[(Y1 * b.w + X1) * 4 + n] * u) * v)
      a.v[i + 3] = 1
    }
  }
  let grain = 0, count = 0
  for (let y = 1; y < h - 1; y += 3) for (let x = 1; x < w - 1; x += 3) { const i = (y * w + x) * 4; if (m[((y + y0) * W + x + x0) * 4 + 3] > 40) continue; grain += Math.min(12, Math.abs(p[i] * 2 - p[i - 4] - p[i + 4]) / 2); count++ }
  grain = count ? grain / count : 0
  for (let i = 0; i < p.length; i += 4) { const x = (i / 4) % w, y = (i / 4 / w) | 0, k = Math.min(1, m[((y + y0) * W + x + x0) * 4 + 3] / 160); if (k > .1) { const r = (Math.random() - .5) * grain * 1.6; for (let n = 0; n < 3; n++) p[i + n] = p[i + n] * (1 - k) + (levels[0].v[i + n] + r) * k; p[i + 3] = 255 } }
  g.putImageData(id, x0, y0)
}
export function EraseDialog({ s, addUp, onClose }) {
  const { say } = useApp(), [o] = useState(s.active), cv = useRef(), st = useRef({ undo: [] }), [mode, setMode] = useState('erase'), [size, setSize] = useState(12), [n, setN] = useState(0), [busy, setBusy] = useState(false), [ready, setReady] = useState(false), [dot, setDot] = useState(null)
  useEffect(() => { let dead; load(o).then(im => { if (dead) return; const c = cv.current; c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0); st.current.im = im; setReady(true) }).catch(say); return () => { dead = true } }, [])
  const at = e => { const c = cv.current, b = c.getBoundingClientRect(); return [(e.clientX - b.left) * c.width / b.width, (e.clientY - b.top) * c.height / b.height] }, wide = () => size / 100 * Math.max(cv.current.width, cv.current.height) * .5
  const dab = (a, b) => {
    const c = cv.current, r = wide(), brush = g => { g.lineCap = g.lineJoin = 'round'; g.lineWidth = r; g.beginPath(); g.moveTo(...a); g.lineTo(b[0] + .01, b[1]); g.stroke() }, g = c.getContext('2d')
    g.save()
    if (mode === 'erase') { g.globalCompositeOperation = 'destination-out'; brush(g) }
    if (mode === 'restore') { g.strokeStyle = g.createPattern(st.current.im, 'no-repeat'); brush(g) }
    if (mode === 'fill') { brush(st.current.mask.getContext('2d')); g.strokeStyle = 'rgba(255,90,54,.12)'; brush(g) }
    g.restore()
  }
  const down = e => { if (!ready || busy || e.button) return; const c = cv.current, keep = board(c.width, c.height); keep.getContext('2d').drawImage(c, 0, 0); st.current.undo = [...st.current.undo, keep].slice(-8); if (mode === 'fill') st.current.mask = board(c.width, c.height); c.setPointerCapture(e.pointerId); st.current.p = at(e); dab(st.current.p, st.current.p) }
  const move = e => { const b = cv.current.getBoundingClientRect(); setDot([e.clientX - b.left, e.clientY - b.top, wide() * b.width / cv.current.width]); if (!st.current.p) return; const p = at(e); dab(st.current.p, p); st.current.p = p }
  const up = () => { if (!st.current.p) return; st.current.p = null; if (mode === 'fill') { const c = cv.current, g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.drawImage(st.current.undo.at(-1), 0, 0); fillIn(g, st.current.mask, c.width, c.height) } setN(st.current.undo.length) }
  const back = () => { const k = st.current.undo.pop(), c = cv.current, g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.drawImage(k, 0, 0); setN(st.current.undo.length) }
  const done = async () => { setBusy(true); try { const u = await store(cv.current, o, 'edited'); addUp(u); await s.replaceSource(o, u.url); onClose() } catch (e) { say(e); setBusy(false) } }
  return <Modal title="Eraser" onClose={onClose} wide><div className="crop erase"><div><canvas ref={cv} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => setDot(null)} />{dot && <i style={{ left: dot[0], top: dot[1], width: dot[2], height: dot[2] }} />}</div></div>
    <div className="row between"><div className="tabs small">{[['erase', 'Rub out'], ['restore', 'Bring back'], ['fill', 'Remove and fill in']].map(([k, x]) => <button key={k} aria-pressed={mode === k} onClick={() => setMode(k)}>{x}</button>)}</div><button className="btn" disabled={!n || busy} onClick={back}><Undo2 size={16} />Undo</button></div>
    <Slider label="Brush size" min={1} max={60} value={size} onChange={setSize} /><p className="hint">{mode === 'fill' ? 'Cover the whole thing in one stroke. The gap is filled from the colours around it, which suits skies, walls and other plain areas best.' : mode === 'erase' ? 'Paint over the parts you want to see through.' : 'Paint to bring back parts you rubbed out here.'}</p>
    <div className="row end"><button className="btn" onClick={onClose}>Cancel</button><button className="btn main" disabled={!n || busy} onClick={done}>{busy ? 'Saving' : 'Done'}</button></div></Modal>
}

/* ---- crop ---- */
const RATIOS = [['Free', 0], ['1:1', 1], ['4:5', .8], ['3:4', .75], ['2:3', 2 / 3], ['9:16', 9 / 16], ['5:4', 1.25], ['4:3', 4 / 3], ['3:2', 1.5], ['16:9', 16 / 9]]
/* How much a turned picture has to grow so its corners still cover the whole area. */
const cover = (w, h, a) => { const r = Math.abs(a) * Math.PI / 180; return Math.cos(r) + Math.sin(r) * Math.max(w / h, h / w) }
export function CropDialog({ s, addUp, onClose }) {
  const { say } = useApp(), [o] = useState(s.active), box = useRef(), pic = useRef(), [size, setSize] = useState(null), [r, setR] = useState(null), [lock, setLock] = useState(0), [turn, setTurn] = useState(0), [busy, setBusy] = useState(false), d = useRef()
  const ready = e => { const { naturalWidth: w, naturalHeight: h } = e.target; setSize([w, h]); setR({ x: o.cropX / w, y: o.cropY / h, w: Math.min(1, o.width / w), h: Math.min(1, o.height / h) }) }
  const down = (e, k) => { e.preventDefault(); e.stopPropagation(); const b = box.current.getBoundingClientRect(); d.current = { k, x: e.clientX, y: e.clientY, r, b }; box.current.setPointerCapture(e.pointerId) }
  const move = e => {
    if (!d.current) return
    const { k, r: a, b } = d.current, dx = (e.clientX - d.current.x) / b.width, dy = (e.clientY - d.current.y) / b.height, n = { ...a }
    if (k === 'm') { n.x = clamp(a.x + dx, 0, 1 - a.w); n.y = clamp(a.y + dy, 0, 1 - a.h); return setR(n) }
    if (k.includes('e')) n.w = clamp(a.w + dx, .03, 1 - a.x)
    if (k.includes('s')) n.h = clamp(a.h + dy, .03, 1 - a.y)
    if (k.includes('w')) { n.x = clamp(a.x + dx, 0, a.x + a.w - .03); n.w = a.w + a.x - n.x }
    if (k.includes('n')) { n.y = clamp(a.y + dy, 0, a.y + a.h - .03); n.h = a.h + a.y - n.y }
    if (lock) { const q = lock * size[1] / size[0], w = Math.min(n.w, n.h * q, k.includes('w') ? a.x + a.w : 1 - a.x, (k.includes('n') ? a.y + a.h : 1 - a.y) * q), h = w / q; if (k.includes('w')) n.x = a.x + a.w - w; if (k.includes('n')) n.y = a.y + a.h - h; n.w = w; n.h = h }
    setR(n)
  }
  const around = (q, cx, cy, k = 1) => { const a = q * size[1] / size[0], w = Math.min(1, a) * k, h = w / a; return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h } }
  const ratio = q => { setLock(q); if (q) setR(around(q, r.x + r.w / 2, r.y + r.h / 2)) }
  /* Looks for where the detail is, and keeps that. */
  const smart = () => {
    const W = 120, H = Math.max(8, Math.round(W * size[1] / size[0])), g = board(W, H).getContext('2d', { willReadFrequently: true }); g.drawImage(pic.current, 0, 0, W, H)
    const p = g.getImageData(0, 0, W, H).data, X = new Float64Array(W), Y = new Float64Array(H), l = i => p[i] * .3 + p[i + 1] * .6 + p[i + 2] * .1, all = []
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = (y * W + x) * 4; all.push([x, y, Math.abs(l(i - 4) - l(i + 4)) + Math.abs(l(i - W * 4) - l(i + W * 4))]) }
    const cut = all.map(v => v[2]).sort((a, b) => a - b)[Math.floor(all.length * .75)]; for (const [x, y, v] of all) if (v > cut) { X[x] += v - cut; Y[y] += v - cut }
    const ends = v => { const t = v.reduce((a, b) => a + b, 0) || 1; let a = 0, i = 0, j = v.length - 1; for (a = 0; a + v[i] < t * .03; i++) a += v[i]; for (a = 0; a + v[j] < t * .03; j--) a += v[j]; return [i / v.length, (j + 1) / v.length] }
    let [x0, x1] = ends(X), [y0, y1] = ends(Y); x0 = Math.max(0, x0 - .03); y0 = Math.max(0, y0 - .03); x1 = Math.min(1, x1 + .03); y1 = Math.min(1, y1 + .03)
    if (!lock) return setR({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
    const q = lock * size[1] / size[0]; setR(around(lock, (x0 + x1) / 2, (y0 + y1) / 2, clamp(Math.max(x1 - x0, (y1 - y0) * q) / Math.min(1, q), .2, 1)))
  }
  const done = async () => {
    setBusy(true)
    try {
      let x = o
      if (turn) {
        const im = await load(o), c = board(im.naturalWidth, im.naturalHeight), g = c.getContext('2d'), k = cover(c.width, c.height, turn)
        g.imageSmoothingQuality = 'high'; g.translate(c.width / 2, c.height / 2); g.rotate(turn * Math.PI / 180); g.scale(k, k); g.drawImage(im, -c.width / 2, -c.height / 2)
        const u = await store(c, o, 'straightened', kindOf(o)); addUp(u); await s.replaceSource(o, u.url); x = s.active
      }
      const c = x.getCenterPoint(), el = x._originalElement || x.getElement(), W = el.naturalWidth || el.width, H = el.naturalHeight || el.height
      x.set({ cropX: r.x * W, cropY: r.y * H, width: r.w * W, height: r.h * H }); x.setPositionByOrigin(c, 'center', 'center'); x.dirty = true; x.setCoords(); s.canvas.requestRenderAll(); s.commit(); onClose()
    } catch (e) { say(e); setBusy(false) }
  }
  return <Modal title="Crop" onClose={onClose} wide><div className="crop"><div ref={box} onPointerMove={move} onPointerUp={() => { d.current = null }}><img ref={pic} src={o.getSrc()} alt="" onLoad={ready} draggable={false} style={turn ? { transform: `rotate(${turn}deg) scale(${cover(...size, turn)})` } : undefined} />{r && <div className="cropbox" style={{ left: r.x * 100 + '%', top: r.y * 100 + '%', width: r.w * 100 + '%', height: r.h * 100 + '%' }} onPointerDown={e => down(e, 'm')}><b />{['nw', 'ne', 'sw', 'se'].map(k => <i key={k} className={k} onPointerDown={e => down(e, k)} />)}</div>}</div></div>
    <div className="tabs small" role="group" aria-label="Shape">{RATIOS.map(([n, q]) => <button key={n} disabled={!size} aria-pressed={lock === q} onClick={() => ratio(q)}>{n}</button>)}</div>
    <Slider label="Straighten" min={-45} max={45} value={turn} onChange={setTurn} />
    <div className="row between"><span className="row"><button className="btn" disabled={!size} onClick={smart}><WandSparkles size={16} />Smart crop</button><button className="btn" disabled={!size} onClick={() => { setLock(0); setTurn(0); setR({ x: 0, y: 0, w: 1, h: 1 }) }}>Whole picture</button></span><span className="row"><button className="btn" onClick={onClose}>Cancel</button><button className="btn main" disabled={!r || busy} onClick={done}>{busy ? 'Saving' : 'Done'}</button></span></div></Modal>
}
