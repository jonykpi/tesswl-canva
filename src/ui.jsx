import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

export const Mark = ({ size = 28 }) => <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M2 2h13v13H2z" /><path fill="#ff5a36" d="M17 15a13 13 0 0 1 13-13v13z" /><circle cx="8.500" cy="23.500" r="6.500" fill="#ffc23d" /><path fill="currentColor" d="M17 17h13L17 30z" /></svg>

export function Modal({ title, onClose, children, wide, className = '' }) {
  const ref = useRef()
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.close() }, [])
  return <dialog ref={ref} className={'modal' + (wide ? ' wide ' : ' ') + className} onCancel={e => { e.preventDefault(); onClose() }} onKeyDown={e => e.stopPropagation()} onMouseDown={e => e.target === ref.current && onClose()}>
    <div className="modal-in"><header><h2>{title}</h2><button className="icon" onClick={onClose} aria-label="Close"><X size={18} /></button></header>{children}</div>
  </dialog>
}
export const Field = ({ label, children }) => <label className="field"><span>{label}</span>{children}</label>
export function Num({ label, value, onChange, min, max, step = 1, list }) {
  const [t, setT] = useState(null), v = Math.round(value * 100) / 100
  const done = () => { if (t !== null && t !== '' && Number.isFinite(+t)) onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, +t))); setT(null) }
  return <label className="num"><span>{label}</span><input type="number" list={list} step={step} value={t ?? v} onChange={e => setT(e.target.value)} onBlur={done} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur() }} /></label>
}
export const Slider = ({ label, value, onChange, min = 0, max = 100, step = 1 }) => <div className="slider"><span aria-hidden="true">{label}</span><Num label={label + ', number'} min={min} max={max} step={step} value={value} onChange={onChange} /><input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} /></div>
export const hex = c => {
  if (typeof c !== 'string') return '#000000'
  if (/^#[0-9a-f]{6}$/i.test(c)) return c
  if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + [...c.slice(1)].map(x => x + x).join('')
  const m = c.match(/[\d.]+/g)
  return m?.length >= 3 && c.startsWith('rgb') ? '#' + m.slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('') : '#000000'
}
export function Color({ value, onChange, swatches = [], label = 'Colour' }) {
  return <div className="colors" role="group" aria-label={label}>
    <label className="sw pick" title="Custom colour" style={{ background: typeof value === 'string' ? value : '#fff' }}><input type="color" aria-label={label + ', custom'} value={hex(value)} onChange={e => onChange(e.target.value)} /></label>
    {swatches.map(c => <button key={c} className={'sw' + (c === value ? ' on' : '')} style={{ background: c }} onClick={() => onChange(c)} aria-label={`${label} ${c}`} title={c} />)}
  </div>
}
