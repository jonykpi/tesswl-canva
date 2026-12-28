import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../app-context.js'
import { api } from '../api.js'
import { Field, Mark } from '../ui.jsx'

const TILES = ['sq', 'q1', 'ci', 'tr', 'ci2', 'sq2', 'q2', 'ar', 'tr2', 'q3', 'sq3', 'ci3']
export default function Auth() {
  const { user, setUser } = useApp(), [q] = useSearchParams()
  const [mode, setMode] = useState('login'), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const next = q.get('next') || '/'
  if (user) return <Navigate to={/^\/(?![/\\])/.test(next) ? next : '/'} replace />
  const submit = async e => {
    e.preventDefault(); setErr(''); setBusy(true)
    try { setUser(await api.post(mode === 'login' ? '/login' : '/register', Object.fromEntries(new FormData(e.target)))) } catch (x) { setErr(x.message); setBusy(false) }
  }
  return <div className="auth">
    <div className="auth-art" aria-hidden="true">{TILES.map(t => <i key={t} className={t} />)}</div>
    <main><div className="brand"><Mark size={36} /> Tessel</div>
      <h1>{mode === 'login' ? 'Log in' : 'Create your account'}</h1>
      <form onSubmit={submit}>
        {mode !== 'login' && <Field label="Name"><input name="name" required autoComplete="name" maxLength={80} /></Field>}
        <Field label="Email"><input name="email" type="email" required autoComplete="email" /></Field>
        <Field label="Password"><input name="password" type="password" required minLength={mode === 'login' ? undefined : 8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></Field>
        {mode !== 'login' && <p className="hint">At least 8 characters.</p>}
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn main" disabled={busy}>{mode === 'login' ? 'Log in' : 'Create account'}</button>
      </form>
      <button className="link" onClick={() => { setMode(mode === 'login' ? 'new' : 'login'); setErr('') }}>{mode === 'login' ? 'New here? Create an account' : 'Have an account? Log in'}</button>
    </main></div>
}
