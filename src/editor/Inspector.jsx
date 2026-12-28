import { createContext, useContext, useState } from 'react'
import { ActiveSelection, Group, Textbox } from 'fabric'
import { Bold, Italic, Underline, Strikethrough, AlignLeft, AlignCenter, AlignRight, AlignJustify, List, FlipHorizontal2, FlipVertical2, AlignStartVertical, AlignCenterVertical, AlignEndVertical, AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal, AlignHorizontalSpaceAround, AlignVerticalSpaceAround, CaseUpper, Volume2, X, } from 'lucide-react'
import { FONTS, PALETTES } from '../lib/catalog.js'
import { ANIMS, TRANSITIONS, LOOKS, VideoClip } from '../lib/render.js'
import { isText, isImage, strokeOnly } from '../lib/studio.js'
import { Color, Field, Num, Slider, hex } from '../ui.jsx'

const Only = createContext(null)
const Sec = ({ title, children }) => { const only = useContext(Only); return only && !only.includes(title) ? null : <section className="psec">{only?.length === 1 ? null : <h3>{title}</h3>}<div className="sec">{children}</div></section> }
const Ic = ({ icon: I, label, on, ...p }) => <button className="icon" aria-label={label} title={label} aria-pressed={on} {...p}><I size={17} /></button>
export function Fill({ value, onChange, swatches, label }) {
  const stops = value?.colorStops, a = stops?.[0]?.color, b = stops?.at(-1)?.color, [angle, setAngle] = useState(90)
  return <><div className="tabs small"><button aria-pressed={!stops} onClick={() => stops && onChange(hex(a))}>Solid</button><button aria-pressed={!!stops} onClick={() => !stops && onChange({ a: hex(value), b: '#FFC23D', angle })}>Gradient</button></div>
    {stops ? <><Color label={label + ' start'} value={hex(a)} swatches={swatches.slice(0, 5)} onChange={x => onChange({ a: x, b: hex(b), angle })} /><Color label={label + ' end'} value={hex(b)} swatches={swatches.slice(0, 5)} onChange={x => onChange({ a: hex(a), b: x, angle })} /><Slider label="Angle" max={360} value={angle} onChange={v => { setAngle(v); onChange({ a: hex(a), b: hex(b), angle: v }) }} /></> : <Color label={label} value={value} swatches={swatches} onChange={onChange} />}</>
}
export const docColors = s => { const c = {}; const go = o => { for (const v of [o.fill, o.stroke]) if (/^#[0-9a-f]{6}$/i.test(v)) c[v.toUpperCase()] = 1; o.objects?.forEach(go) }; s.pages.forEach(p => { if (/^#/.test(p.json.background)) c[p.json.background.toUpperCase()] = 1; p.json.objects.forEach(go) }); return [...new Set([...Object.keys(c).slice(0, 12), ...PALETTES[0], '#FFFFFF', '#000000'])] }

/* The settings panels opened from the toolbar. Each one shows a few sections. */
export const EDIT = { edit: ['Edit picture', ['Looks', 'Adjust']], effects: ['Text effects', ['Effects']], border: ['Border and lines', ['Border', 'Line']], animate: ['Animate', ['Animation']], position: ['Position', ['Position']], data: ['Edit content', ['Data', 'Table', 'QR code', 'Colours']], colours: ['Colours', ['Colours']], motion: ['Page motion', ['Motion']], sound: ['Sound', ['Sound']], background: ['Background colour', ['Background']] }
export const PAGE = ['motion', 'sound', 'background']
export default function Inspector({ s, swatches, part }) {
  const o = s.active
  return <Only.Provider value={EDIT[part][1]}>{PAGE.includes(part) ? <PageProps s={s} swatches={swatches} /> : <Selection {...{ s, o, swatches }} />}</Only.Provider>
}
function PageProps({ s, swatches }) {
  const p = s.page, a = s.canvas.getObjects().find(o => o.anim)?.anim || ''
  return <>
    <Sec title="Background"><Fill label="Background" value={s.canvas.backgroundColor} swatches={swatches} onChange={v => s.background(v)} />{s.canvas.backgroundImage ? <button className="btn full" onClick={() => s.backgroundImage(null)}>Remove background picture</button> : <p className="hint">To use a photo, select it and choose “Set as background”.</p>}</Sec>
    <Sec title="Motion"><Field label="Animate everything on this page"><select value={a} onChange={e => s.animatePage(e.target.value)}>{Object.entries(ANIMS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
      <Field label="Transition into this page"><select value={p.transition} onChange={e => s.setPage({ transition: e.target.value })}>{Object.entries(TRANSITIONS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
      <div className="row"><Num label="Seconds" min={.5} max={600} step={.5} value={p.duration || 5} onChange={duration => s.setPage({ duration })} /><button className="btn" onClick={() => s.setPage({ transition: p.transition, duration: p.duration }, true)}>Use on all pages</button></div></Sec>
    <Sec title="Sound">{s.audio ? <><p className="row between"><span className="cut"><Volume2 size={15} /> {s.audio.name}</span><Ic icon={X} label="Remove sound" onClick={() => s.setAudio(null)} /></p><audio src={s.audio.url} controls /><Slider label="Volume" value={(s.audio.volume ?? 1) * 100} onChange={v => s.setAudio({ ...s.audio, volume: v / 100 })} /></> : <p className="hint">Click an audio file in Uploads to play it behind the whole design.</p>}</Sec></>
}
function Selection({ s, o, swatches }) {
  const multi = o instanceof ActiveSelection, items = s.selected, texts = items.some(isText), text = items.find(isText), img = isImage(o), widget = o.meta?.kind, box = o.getBoundingRect()
  const frame = widget === 'frame', emptyFrame = frame && !img, group = o instanceof Group && !multi && !['chart', 'table', 'qr'].includes(widget), shape = !multi && !text && !img && !(o instanceof Group) && !(o instanceof VideoClip)
  const groupColors = group ? (() => { const c = new Set(); const go = x => { for (const v of [x.fill, x.stroke]) if (typeof v === 'string' && v && !/^rgba\(0,0,0,0\)$|^none$|^transparent$/.test(v)) c.add(v); x.getObjects?.().forEach(go) }; o.getObjects().forEach(go); return [...c].slice(0, 12) })() : []
  const A = (icon, label, how) => <Ic icon={icon} label={label} onClick={() => s.align(how)} />
  return <>
    {o.locked ? <p className="hint">This item is locked. Unlock it to make changes.</p> : <>
    {texts && <Text s={s} o={text} single={!multi} swatches={swatches} />}
    {shape && !emptyFrame && (strokeOnly(o) ? <Sec title="Line"><Color value={o.stroke} swatches={swatches} onChange={stroke => s.set({ stroke })} /><Slider label="Thickness" min={1} max={80} value={o.strokeWidth} onChange={strokeWidth => s.set({ strokeWidth })} /><Dash s={s} o={o} /></Sec>
      : <><Sec title="Fill"><Fill label="Fill" value={o.fill} swatches={swatches} onChange={v => s.setFill(v)} /></Sec><Sec title="Border" open={o.strokeWidth > 0}><Color label="Border" value={o.stroke || '#14241F'} swatches={swatches} onChange={stroke => s.set({ stroke, strokeUniform: true, strokeWidth: o.strokeWidth || 6 })} /><Slider label="Thickness" max={80} value={o.strokeWidth} onChange={strokeWidth => s.set({ strokeWidth, strokeUniform: true, stroke: o.stroke || '#14241F' })} /><Dash s={s} o={o} />{o.type === 'rect' && <Slider label="Round corners" max={Math.round(Math.min(o.width, o.height) / 2)} value={o.rx} onChange={r => s.set({ rx: r, ry: r })} />}</Sec></>)}
    {groupColors.length > 0 && <Sec title="Colours">{groupColors.map((c, i) => <Color key={i} label={'Colour ' + (i + 1)} value={c} swatches={swatches.slice(0, 6)} onChange={v => s.recolor(c, v)} />)}</Sec>}
    {widget === 'qr' && <Sec title="QR code"><Field label="Link or text"><input key={o.id} defaultValue={o.meta.text} maxLength={1200} onBlur={e => e.target.value !== o.meta.text && s.updateWidget(o, { text: e.target.value })} onKeyDown={e => e.key === 'Enter' && e.target.blur()} /></Field><Color label="Code" value={o.meta.color || '#14241F'} swatches={swatches.slice(0, 7)} onChange={color => s.updateWidget(o, { color })} /></Sec>}
    {widget === 'chart' && <ChartEdit s={s} o={o} />}{widget === 'table' && <TableEdit s={s} o={o} swatches={swatches} />}
    {img && <>
      <Sec title="Looks"><div className="looks">{Object.keys(LOOKS).map(k => <button key={k} onClick={() => s.adjust({ ...LOOKS[k] }, true)}>{k}</button>)}</div></Sec>
      <Sec title="Adjust" open={false}>{[['brightness', 'Brightness', -.6, .6], ['contrast', 'Contrast', -.6, .6], ['saturation', 'Saturation', -1, 1], ['temp', 'Warmth', -.4, .4], ['hue', 'Hue', -1, 1], ['blur', 'Blur', 0, .6], ['noise', 'Grain', 0, 200], ['pixel', 'Pixelate', 1, 40]].map(([k, n, a, b]) => <Slider key={k} label={n} min={a} max={b} step={b > 5 ? 1 : .01} value={o.adjust?.[k] ?? (k === 'pixel' ? 1 : 0)} onChange={v => s.adjust({ [k]: v })} />)}<button className="btn full" onClick={() => s.adjust({}, true)}>Reset</button></Sec></>}
    <Sec title="Position"><div className="iconrow">{A(AlignStartVertical, 'Align left', 'left')}{A(AlignCenterVertical, 'Centre across', 'center')}{A(AlignEndVertical, 'Align right', 'right')}{A(AlignStartHorizontal, 'Align top', 'top')}{A(AlignCenterHorizontal, 'Centre down', 'middle')}{A(AlignEndHorizontal, 'Align bottom', 'bottom')}{items.length > 2 && <>{A(AlignHorizontalSpaceAround, 'Space evenly across', 'spaceX')}{A(AlignVerticalSpaceAround, 'Space evenly down', 'spaceY')}</>}</div>
      <div className="nums"><Num label="X" value={box.left} onChange={v => s.nudge(v - box.left, 0)} /><Num label="Y" value={box.top} onChange={v => s.nudge(0, v - box.top)} />{!multi && <><Num label="W" min={1} value={o.getScaledWidth()} onChange={v => s.resizeTo('w', v)} />{!(o instanceof Textbox) && <Num label="H" min={1} value={o.getScaledHeight()} onChange={v => s.resizeTo('h', v)} />}<Num label="Angle" value={o.angle} onChange={v => s.rotate(v)} /></>}<span className="iconrow"><Ic icon={FlipHorizontal2} label="Flip across" onClick={() => s.set({ flipX: !o.flipX }, true)} /><Ic icon={FlipVertical2} label="Flip down" onClick={() => s.set({ flipY: !o.flipY }, true)} /></span></div>
      <Slider label="Opacity" value={(items[0]?.opacity ?? 1) * 100} onChange={v => s.set({ opacity: v / 100 })} /></Sec>
    <Sec title="Animation" open={!!o.anim}><Field label="Effect"><select value={items[0]?.anim || ''} onChange={e => s.set({ anim: e.target.value }, true)}>{Object.entries(ANIMS).filter(([k]) => k !== 'type' || texts).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>{items[0]?.anim && <Slider label="Start after, seconds" max={10} step={.1} value={items[0].animDelay || 0} onChange={animDelay => s.set({ animDelay })} />}</Sec></>}</>
}
const Dash = ({ s, o }) => { const w = o.strokeWidth || 6; return <div className="tabs small">{[['Solid', null], ['Dashed', [w * 3, w * 2.5]], ['Dotted', [.1, w * 2]]].map(([n, d]) => <button key={n} aria-pressed={n === 'Solid' ? !o.strokeDashArray?.length : n === 'Dotted' ? o.strokeDashArray?.[0] === .1 : o.strokeDashArray?.[0] > .1} onClick={() => s.set({ strokeDashArray: d, strokeLineCap: n === 'Dashed' ? 'butt' : 'round' }, true)}>{n}</button>)}</div> }
const FX = { '': 'None', shadow: 'Shadow', lift: 'Lift', outline: 'Outline', hollow: 'Hollow', echo: 'Echo', neon: 'Neon', highlight: 'Highlight' }
function Text({ s, o, single, swatches }) {
  const st = o.isEditing && o.selectionStart !== o.selectionEnd ? o.getSelectionStyles()[0] || {} : {}, v = k => st[k] ?? o[k], bold = v('fontWeight') === 'bold', ital = v('fontStyle') === 'italic', curve = o.meta?.kind === 'curve'
  const list = /^• /m.test(o.text)
  return <><Sec title="Type"><select aria-label="Font" value={o.fontFamily} style={{ fontFamily: o.fontFamily }} onChange={e => s.setFont(e.target.value)}>{FONTS.map(f => <option key={f} style={{ fontFamily: f }}>{f}</option>)}</select>
    <div className="nums"><Num label="Size" min={4} max={2000} value={v('fontSize') * o.scaleY} onChange={n => s.set({ fontSize: n / o.scaleY }, true)} /><Num label="Spacing" value={o.charSpacing} step={10} min={-200} max={1000} onChange={charSpacing => s.set({ charSpacing }, true)} /><Num label="Line" step={.05} min={.5} max={4} value={o.lineHeight} onChange={lineHeight => s.set({ lineHeight }, true)} /></div>
    <div className="iconrow"><Ic icon={Bold} label="Bold" on={bold} onClick={() => s.set({ fontWeight: bold ? 'normal' : 'bold' }, true)} /><Ic icon={Italic} label="Italic" on={ital} onClick={() => s.set({ fontStyle: ital ? 'normal' : 'italic' }, true)} /><Ic icon={Underline} label="Underline" on={!!v('underline')} onClick={() => s.set({ underline: !v('underline') }, true)} /><Ic icon={Strikethrough} label="Strikethrough" on={!!v('linethrough')} onClick={() => s.set({ linethrough: !v('linethrough') }, true)} />
      {single && <Ic icon={CaseUpper} label="Upper case" onClick={() => s.set({ text: o.text === o.text.toUpperCase() ? o.text.toLowerCase() : o.text.toUpperCase() }, true)} />}{single && !curve && <Ic icon={List} label="Bullet list" on={list} onClick={() => s.set({ text: o.text.split('\n').map(l => (list ? l.replace(/^• /, '') : '• ' + l)).join('\n'), textAlign: list ? o.textAlign : 'left' }, true)} />}</div>
    {!curve && <div className="iconrow">{[[AlignLeft, 'left'], [AlignCenter, 'center'], [AlignRight, 'right'], [AlignJustify, 'justify']].map(([I, a]) => <Ic key={a} icon={I} label={'Text ' + a} on={o.textAlign === a} onClick={() => s.set({ textAlign: a }, true)} />)}</div>}
    <Color label="Text colour" value={v('fill')} swatches={swatches} onChange={fill => s.set({ fill })} /></Sec>
    <Sec title="Effects" open={!!o.effect || curve}><div className="looks">{Object.entries(FX).map(([k, n]) => <button key={k} aria-pressed={(o.effect?.name || '') === k} onClick={() => s.effect(k)}>{n}</button>)}</div>
      {o.effect && <><Slider label="Strength" min={5} value={o.effect.amount * 100} onChange={a => s.effect(o.effect.name, { amount: a / 100 })} />{!['shadow', 'lift'].includes(o.effect.name) && <Color label="Effect colour" value={o.effect.color} swatches={swatches.slice(0, 7)} onChange={color => s.effect(o.effect.name, { color })} />}</>}
      {single && <Curve key={o.id + (o.meta?.value || 0)} value={o.meta?.value || 0} onDone={v => s.curve(v)} />}</Sec></>
}
function Curve({ value, onDone }) { const [v, setV] = useState(value); return <div onPointerUp={() => v !== value && onDone(v)} onKeyUp={() => v !== value && onDone(v)}><Slider label="Curve" min={-100} value={v} step={5} onChange={setV} /></div> }
function ChartEdit({ s, o }) {
  const m = o.meta, [t, setT] = useState(m.rows.map(r => r.join(', ')).join('\n'))
  return <><Sec title="Data"><p className="hint">One line each: name, number</p><textarea rows={6} value={t} aria-label="Chart data" onChange={e => setT(e.target.value)} onBlur={() => { const rows = t.split('\n').filter(l => l.trim()).map(l => { const i = Math.max(l.lastIndexOf(','), l.lastIndexOf('\t')); return [l.slice(0, i).trim(), l.slice(i + 1).trim()] }); if (JSON.stringify(rows) !== JSON.stringify(m.rows)) s.updateWidget(o, { rows }) }} />
    <Field label="Type"><select value={m.chart} onChange={e => s.updateWidget(o, { chart: e.target.value })}>{['bar', 'line', 'area', 'pie', 'donut'].map(k => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}</select></Field></Sec>
    <Sec title="Colours"><div className="colors">{m.colors.map((c, i) => <label key={i} className="sw pick" style={{ background: c }}><input type="color" aria-label={`Series colour ${i + 1}`} defaultValue={c} onBlur={e => e.target.value !== c && s.updateWidget(o, { colors: m.colors.map((x, j) => (j === i ? e.target.value : x)) })} /></label>)}</div></Sec></>
}
function TableEdit({ s, o, swatches }) {
  const c = o.meta.cells, up = cells => s.updateWidget(o, { cells })
  return <Sec title="Table"><div className="cells" style={{ gridTemplateColumns: `repeat(${c[0].length},1fr)` }}>{c.flatMap((r, y) => r.map((v, x) => <input key={`${o.id}${y}-${x}-${v}`} defaultValue={v} aria-label={`Row ${y + 1}, column ${x + 1}`} onBlur={e => e.target.value !== v && up(c.map((q, j) => (j === y ? q.map((w, i) => (i === x ? e.target.value : w)) : q)))} />))}</div>
    <div className="two"><button className="btn" onClick={() => up([...c, c[0].map(() => '')])}>Add row</button><button className="btn" onClick={() => up(c.map(r => [...r, '']))}>Add column</button><button className="btn" disabled={c.length < 2} onClick={() => up(c.slice(0, -1))}>Remove row</button><button className="btn" disabled={c[0].length < 2} onClick={() => up(c.map(r => r.slice(0, -1)))}>Remove column</button></div>
    <Color label="Header" value={o.meta.header || '#14241F'} swatches={swatches.slice(0, 7)} onChange={header => s.updateWidget(o, { header })} /></Sec>
}
