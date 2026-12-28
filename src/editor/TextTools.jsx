/* The font and effects panels, and the text part of the toolbar. */
import { useEffect, useRef, useState } from 'react'
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Check, ChevronDown, ChevronRight, FileText, Italic, List, Minus, Plus, Search, Strikethrough, SwatchBook, Trash2, Type, Underline, Upload } from 'lucide-react'
import { walk } from '../lib/render.js'
import { effectColour, isText, listOf } from '../lib/studio.js'
import { KINDS, NEAR, POPULAR, WEIGHTS, dropFace, fontList, loadFace, mineList } from '../lib/fonts.js'
import { Num, Slider } from '../ui.jsx'
import { api } from '../api.js'
import { Pop } from '../home/parts.jsx'

/* Sizes are shown in points, as in other design apps. Inside, a design is measured in pixels: 3 points are 4 pixels. */
const PT = 4 / 3, LEAD = 1.13 // a line of 1 is this much taller than its letters
const SIZES = [6, 8, 10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 42, 48, 56, 64, 72, 80, 88, 96, 104, 120, 144]
const Ic = ({ icon: I, label, on, ...p }) => <button className="icon" title={label} aria-label={label} aria-pressed={on} {...p}><I size={18} /></button>
const ALIGN = [['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight], ['justify', AlignJustify]]
const SpaceIcon = () => <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 6V3h12v3M12 3v11M9.500 14h5M3 20h18M6 17.500L3 20l3 2.500M18 17.500l3 2.500-3 2.500" /></svg>
export const ClearIcon = () => <svg width="19" height="19" viewBox="0 0 20 20" aria-hidden="true">{[0, 1, 2, 3, 4].flatMap(y => [0, 1, 2, 3, 4].map(x => (x + y) % 2 === 0 && <rect key={x + '-' + y} x={x * 4} y={y * 4} width="4" height="4" fill="currentColor" opacity={1 - x * .17} />))}</svg>
const stylesOf = t => (t.isEditing && t.selectionStart !== t.selectionEnd ? t.getSelectionStyles()[0] || {} : {})

export function TextTools({ s, t, multi, curve, part, open }) {
  const st = stylesOf(t), v = k => st[k] ?? t[k], raw = v('fontSize') * t.scaleY / PT, size = Math.round(raw * 10) / 10, setSize = n => s.set({ fontSize: Math.max(1, Math.min(2000, n)) * PT / t.scaleY }, true)
  const bold = v('fontWeight') === 'bold' || +v('fontWeight') >= 600, ital = v('fontStyle') === 'italic', ai = Math.max(0, ALIGN.findIndex(x => x[0] === t.textAlign)), mark = listOf(t.text), loud = !t.caps && /\p{Lu}/u.test(t.text) && t.text === t.text.toUpperCase()
  return <><button className="tb font" aria-pressed={part === 'font'} aria-label={'Font, ' + v('fontFamily')} onClick={() => open('font')}>{v('fontFamily')}</button>
    <span className="stepper"><button aria-label="Smaller text" title="Smaller text" onClick={() => setSize(size - 1)}><Minus size={15} /></button><Num label="Text size" min={1} max={2000} value={size} onChange={setSize} list="text-sizes" /><button aria-label="Larger text" title="Larger text" onClick={() => setSize(size + 1)}><Plus size={15} /></button><datalist id="text-sizes">{SIZES.map(n => <option key={n} value={n} />)}</datalist></span>
    <button className="tb tx" aria-pressed={part === 'colour'} aria-label="Text colour" title="Text colour" onClick={() => open('colour')}>A<i /></button>
    <Ic icon={Bold} label="Bold" on={bold} onClick={() => s.set({ fontWeight: bold ? 'normal' : 'bold' }, true)} /><Ic icon={Italic} label="Italic" on={ital} onClick={() => s.set({ fontStyle: ital ? 'normal' : 'italic' }, true)} /><Ic icon={Underline} label="Underline" on={!!v('underline')} onClick={() => s.set({ underline: !v('underline') }, true)} /><Ic icon={Strikethrough} label="Strikethrough" on={!!v('linethrough')} onClick={() => s.set({ linethrough: !v('linethrough') }, true)} />
    <button className="icon caps" aria-label="Capital letters" title="Capital letters" aria-pressed={!!t.caps || loud} onClick={() => s.set(loud ? { text: t.text.toLowerCase() } : { caps: !t.caps }, true)}>aA</button>
    {!curve && <><Ic icon={ALIGN[ai][1]} label={`Alignment: ${ALIGN[ai][0]}. Click for the next one`} onClick={() => s.set({ textAlign: ALIGN[(ai + 1) % 4][0] }, true)} />
      <span className="listbtn"><Ic icon={List} label="List" on={!!mark} onClick={() => s.list(mark ? null : '•')} /><Pop className="icon slim" label="Kinds of list" title="Kinds of list" button={<ChevronDown size={14} />} panel="menu marks">{close => ['•', '1.', '*', '+', '-', '=', '>', '♥'].map(m => <button key={m} aria-pressed={mark === m} aria-label={m === '1.' ? 'Numbers' : m === '•' ? 'Bullets' : 'Mark each line with ' + m} onClick={() => { s.list(m); close(true) }}>{m}</button>)}</Pop></span></>}
    <Pop label="Spacing" title="Spacing" button={<SpaceIcon />} panel="menu set">{() => <><Slider label="Letter spacing" min={-200} max={800} value={t.charSpacing} onChange={charSpacing => s.set({ charSpacing })} /><Slider label="Line spacing" min={.5} max={2.5} step={.01} value={t.lineHeight * LEAD} onChange={n => s.set({ lineHeight: n / LEAD })} /></>}</Pop></>
}
export const EffectButton = ({ t, part, open }) => { const c = effectColour(t); return <>{c && <button className="tb round" aria-pressed={part === 'fxcolour'} aria-label="Effect colour" title="Effect colour" onClick={() => open('fxcolour')}><i style={{ background: c }} /></button>}<button className="tb" aria-pressed={part === 'effects' || !!t.effect} onClick={() => open('effects')}>Effects</button></> }

/* ---- fonts ---- */
function Row({ f, info, now, weight, pick, near, remove }) {
  const ref = useRef(), [here, setHere] = useState(false), [open, setOpen] = useState(false), ws = info ? info[2].split(' ').map(Number) : []
  useEffect(() => { const o = new IntersectionObserver(e => { if (e[0].isIntersecting) { o.disconnect(); loadFace(f, 400).then(() => setHere(true), () => {}) } }, { rootMargin: '150px' }); o.observe(ref.current); return () => o.disconnect() }, [f])
  const on = f === now, w = weight === 'bold' ? 7 : weight === 'normal' ? 4 : weight / 100
  return <div ref={ref} className="fitem"><div className="frow" data-on={on || undefined}>{ws.length > 1 ? <button className="fmore" aria-expanded={open} aria-label={'Styles of ' + f} onClick={() => setOpen(!open)}><ChevronRight size={16} /></button> : <i />}
    <button className="fname" aria-pressed={on} style={{ fontFamily: here ? `"${f}"` : undefined }} onClick={() => pick(f)}>{f}{near && <small>close to {near}</small>}</button>{on && <Check size={17} />}{remove && <button className="icon fdel" aria-label={'Delete ' + f} title="Delete this font" onClick={() => remove(f)}><Trash2 size={15} /></button>}</div>
    {open && ws.map(n => <button key={n} className="fstyle" aria-pressed={on && n === w} onClick={() => pick(f, n * 100)}>{WEIGHTS[n] || n * 100}</button>)}</div>
}
export function FontPanel({ s, brand, say, ups, setUps, addFonts, busy }) {
  const [q, setQ] = useState(''), [kind, setKind] = useState(''), [free, setList] = useState({}), own = mineList(ups), list = { ...free, ...own }, [n, setN] = useState(40), end = useRef(), t = s.selected.find(isText)
  useEffect(() => { fontList().then(setList).catch(() => say(new Error('The full font list could not be loaded. Check your connection.'))) }, [])
  useEffect(() => setN(40), [q, kind])
  const all = Object.keys(list), want = q.trim().toLowerCase(), hit = all.filter(f => (!kind || list[f][1] === kind) && f.toLowerCase().includes(want)).sort((a, b) => b.toLowerCase().startsWith(want) - a.toLowerCase().startsWith(want))
  const shown = want || kind ? hit : hit.filter(f => !POPULAR.includes(f) && !own[f]), first = kind && !want ? POPULAR.filter(f => list[f]?.[1] === kind) : [], rows = [...first, ...shown.filter(f => !first.includes(f))]
  useEffect(() => { if (!end.current) return; const o = new IntersectionObserver(e => e[0].isIntersecting && setN(x => x + 40), { rootMargin: '300px' }); o.observe(end.current); return () => o.disconnect() }, [n, rows.length])
  if (!t) return null
  const inUse = new Set(); s.pages.forEach(p => walk(p.json.objects, o => o.fontFamily && inUse.add(o.fontFamily)))
  const mine = [...new Set([brand.heading, brand.body].filter(Boolean))], now = stylesOf(t).fontFamily ?? t.fontFamily, pick = (f, w) => s.setFont(f, w).catch(say), row = (f, near, remove) => <Row key={f + (own[f]?.[4].length || '')} {...{ f, near, now, pick, remove }} info={list[f]} weight={stylesOf(t).fontWeight ?? t.fontWeight} />
  const remove = async f => { const gone = []; try { for (const u of own[f][4]) { await api.del('/uploads/' + u.id); dropFace(u.url); gone.push(u.id) } } catch (e) { say(e) } setUps(l => l.filter(u => !gone.includes(u.id))) }
  const near = want.length > 2 ? Object.entries(NEAR).filter(([k]) => k.toLowerCase().includes(want) && !list[k]) : []
  return <><label className="csearch2"><Search size={18} /><input type="search" placeholder="Try “Montserrat” or “Lora”" aria-label="Search fonts" value={q} onChange={e => setQ(e.target.value)} /></label>
    <label className="btn full" aria-disabled={busy}><Upload size={17} />{busy ? 'Adding' : 'Upload fonts'}<input type="file" className="vh" multiple disabled={busy} accept=".ttf,.otf,.woff,.woff2" onChange={e => { const f = [...e.target.files]; e.target.value = ''; addFonts(f) }} /></label>
    <div className="chips fkinds">{KINDS.map(([k, name]) => <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(kind === k ? '' : k)}>{name}</button>)}</div>
    {near.map(([k, fs]) => <div key={k} className="fnear"><p className="hint">{k} needs its own licence, so it is not offered here. If you have one, upload the font file. These free fonts look much like it:</p>{fs.filter(f => list[f]).map(f => row(f, k))}</div>)}
    {!want && !kind && <><h3 className="fh"><FileText size={18} />Document fonts</h3>{[...inUse].map(f => row(f))}{mine.length > 0 && <><h3 className="fh"><SwatchBook size={18} />Brand fonts</h3>{mine.map(f => row(f))}</>}{Object.keys(own).length > 0 && <><h3 className="fh"><Upload size={18} />Uploaded fonts</h3>{Object.keys(own).sort().map(f => row(f, null, remove))}<p className="hint">Upload only fonts you have a licence for. Anyone who can open a design gets the font files it uses.</p></>}<h3 className="fh"><Type size={18} />Popular fonts</h3>{POPULAR.map(f => row(f))}<h3 className="fh"><Type size={18} />All fonts</h3></>}
    {rows.slice(0, n).map(f => row(f))}{rows.length > n && <i ref={end} className="fend" />}{want && !rows.length && !near.length && all.length > 0 && <p className="empty">No free font has that name.</p>}</>
}

/* ---- effects ---- */
const FX = [['shadow', 'Drop'], ['lift', 'Glow'], ['echo', 'Echo'], ['outline', 'Outline'], ['background', 'Background'], ['splice', 'Splice'], ['hollow', 'Hollow'], ['neon', 'Neon'], ['glitch', 'Glitch']]
export function EffectsPanel({ s, open }) {
  const t = s.selected.find(isText)
  if (!t) return null
  const e = t.effect, name = e?.name === 'highlight' ? 'background' : e?.name, set = k => s.effect(e.name, k), at = FX.findIndex(x => x[0] === name), end = at < 0 ? 0 : (Math.floor(at / 3) + 1) * 3, colour = effectColour(t), curve = t.meta?.kind === 'curve'
  const tile = ([k, n]) => <button key={k} className="fx" aria-pressed={name === k} onClick={() => name !== k && s.effect(k)}><span><b className={'fx-' + k}>Ag</b></span>{n}</button>
  return <><h3>Style</h3><div className="fxs">{FX.slice(0, end).map(tile)}</div>
    {at >= 0 && <div className="sec fxset">{name === 'background' && e.name !== 'highlight' && <Slider label="Roundness" value={(e.round || 0) * 100} onChange={v => set({ round: v / 100 })} />}
      {name === 'background' && e.name === 'highlight' ? <button className="btn full" onClick={() => s.effect('background')}>Add space around the words</button> : <Slider label={name === 'background' ? 'Spread' : name === 'outline' || name === 'hollow' ? 'Thickness' : ['echo', 'splice', 'glitch', 'shadow'].includes(name) ? 'Offset' : 'Intensity'} value={e.amount * 100} onChange={v => set({ amount: v / 100 })} />}
      {name === 'background' && e.name !== 'highlight' && <Slider label="Transparency" value={(e.alpha ?? 1) * 100} onChange={v => set({ alpha: v / 100 })} />}
      {colour && <div className="row between"><span>Colour</span><button className="tb round" aria-label="Effect colour" title="Effect colour" onClick={() => open('fxcolour')}><i style={{ background: colour }} /></button></div>}</div>}
    <div className="fxs">{FX.slice(end).map(tile)}</div>
    {!s.active?.getObjects && <><h3>Shape</h3><div className="fxs"><button className="fx" aria-pressed={curve} onClick={() => s.curve(curve ? 0 : 50)}><span><svg viewBox="0 0 60 34" width="60" aria-hidden="true"><path id="fxarc" d="M8 30Q30 6 52 30" fill="none" /><text fontSize="13" fontWeight="700" fill="currentColor"><textPath href="#fxarc" startOffset="6">ABCD</textPath></text></svg></span>Curve</button></div>{curve && <Bend key={t.id + t.meta.value} value={t.meta.value} onDone={v => s.curve(v)} />}</>}
    {e && <button className="btn main full fxoff" onClick={() => s.effect('')}>Remove effect</button>}</>
}
function Bend({ value, onDone }) { const [v, setV] = useState(value), last = useRef(value), done = () => last.current !== value && onDone(last.current); return <div onPointerUp={done} onKeyUp={done} onBlur={done}><Slider label="Curve" min={-100} value={v} step={5} onChange={n => { last.current = n; setV(n) }} /></div> }
