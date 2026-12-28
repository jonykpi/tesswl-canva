import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Play } from 'lucide-react'
import { useApp } from '../app-context.js'
import { api } from '../api.js'
import { renderPage } from '../lib/render.js'
import { Present } from '../editor/Dialogs.jsx'
import { Mark } from '../ui.jsx'

const DocView = lazy(() => import('./Doc.jsx').then(m => ({ default: m.DocView })))
export default function Shared() {
  const { token } = useParams(), { user, say } = useApp(), nav = useNavigate(), [d, setD] = useState(null), [err, setErr] = useState(null), [imgs, setImgs] = useState([]), [show, setShow] = useState(false)
  useEffect(() => {
    let dead
    api.get('/shared/' + token).then(async x => {
      if (dead) return
      setD(x)
      if (x.doc.kind === 'doc') return
      for (const p of x.doc.pages) { const c = await renderPage(p, x.doc.width, x.doc.height, Math.min(1, 1600 / x.doc.width)); if (dead) return; setImgs(l => [...l, c.toDataURL('image/jpeg', .9)]) }
    }).catch(e => !dead && setErr(e.message))
    return () => { dead = true }
  }, [token])
  const open = () => (user ? api.post(`/shared/${token}/open`).then(r => nav((d.doc.kind === 'doc' ? '/doc/' : '/design/') + r.id)).catch(say) : nav('/login?next=' + encodeURIComponent('/s/' + token)))
  if (err) return <div className="center"><div><p>{err}</p><Link className="btn" to="/">Go to Tessel</Link></div></div>
  if (!d) return <div className="center muted">Loading</div>
  const isDoc = d.doc.kind === 'doc'
  return <div className="shared"><header><Link to="/" aria-label="Tessel"><Mark size={26} /></Link><h1>{d.title}</h1>{!isDoc && <button className="btn" onClick={() => setShow(true)}><Play size={16} />Present</button>}{d.role !== 'view' && <button className="btn main" onClick={open}>{d.role === 'edit' ? (isDoc ? 'Edit this document' : 'Edit this design') : 'Use this template'}</button>}</header>
    {isDoc ? <Suspense fallback={<p className="center muted">Loading</p>}><DocView doc={d.doc} /></Suspense> : <main>{d.doc.pages.map((p, i) => <div key={p.id} style={{ aspectRatio: `${d.doc.width}/${d.doc.height}`, maxWidth: `min(100%, calc(88vh * ${d.doc.width / d.doc.height}))` }}>{imgs[i] && <img src={imgs[i]} alt={`Page ${i + 1} of ${d.doc.pages.length}`} />}</div>)}</main>}
    {show && <Present doc={d.doc} onClose={() => setShow(false)} />}</div>
}
