import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import '@fontsource/figtree/400.css'; import '@fontsource/figtree/400-italic.css'; import '@fontsource/figtree/600.css'; import '@fontsource/figtree/700.css'
import '@fontsource/bricolage-grotesque/400.css'; import '@fontsource/bricolage-grotesque/700.css'
import '@fontsource/red-hat-display/400.css'; import '@fontsource/red-hat-display/400-italic.css'; import '@fontsource/red-hat-display/700.css'; import '@fontsource/red-hat-display/800.css'
import '@fontsource/red-hat-text/400.css'; import '@fontsource/red-hat-text/700.css'
import '@fontsource/poppins/400.css'; import '@fontsource/poppins/400-italic.css'; import '@fontsource/poppins/700.css'
import '@fontsource/work-sans/400.css'; import '@fontsource/work-sans/400-italic.css'; import '@fontsource/work-sans/700.css'
import '@fontsource/space-grotesk/400.css'; import '@fontsource/space-grotesk/700.css'
import '@fontsource/archivo-black/400.css'; import '@fontsource/bebas-neue/400.css'; import '@fontsource/dm-serif-display/400.css'; import '@fontsource/dm-serif-display/400-italic.css'
import '@fontsource/playfair-display/400.css'; import '@fontsource/playfair-display/400-italic.css'; import '@fontsource/playfair-display/700.css'
import '@fontsource/abril-fatface/400.css'; import '@fontsource/lora/400.css'; import '@fontsource/lora/400-italic.css'; import '@fontsource/lora/700.css'
import '@fontsource/ibm-plex-mono/400.css'; import '@fontsource/ibm-plex-mono/400-italic.css'; import '@fontsource/ibm-plex-mono/700.css'
import '@fontsource/caveat/400.css'; import '@fontsource/caveat/700.css'; import '@fontsource/pacifico/400.css'
import './styles.css'
import { api } from './api.js'
import Auth from './pages/Auth.jsx'
import Home from './pages/Home.jsx'
const Editor = lazy(() => import('./pages/Editor.jsx'))
const Doc = lazy(() => import('./pages/Doc.jsx'))
const Shared = lazy(() => import('./pages/Shared.jsx'))

import { Ctx, useApp } from './app-context.js'

function Private({ children }) {
  const { user } = useApp(), loc = useLocation()
  return user ? children : <Navigate to={'/login?next=' + encodeURIComponent(loc.pathname)} replace />
}
function App() {
  const [user, setUser] = useState(undefined), [toast, setToast] = useState(null)
  const say = (text, bad) => setToast({ text: text?.message || text, bad: bad || text instanceof Error, k: Date.now() })
  useEffect(() => { api.get('/me').then(setUser).catch(e => { setUser(null); say(e) }) }, [])
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), toast.bad ? 7000 : 3500); return () => clearTimeout(t) } }, [toast])
  if (user === undefined) return <div className="center muted">Loading</div>
  return <Ctx.Provider value={{ user, setUser, say }}>
    <BrowserRouter><Suspense fallback={<div className="center muted">Loading</div>}><Routes>
      <Route path="/login" element={<Auth />} />
      <Route path="/s/:token" element={<Shared />} />
      <Route path="/design/:id" element={<Private><Editor /></Private>} />
      <Route path="/doc/:id" element={<Private><Doc /></Private>} />
      <Route path="/*" element={<Private><Home /></Private>} />
    </Routes></Suspense></BrowserRouter>
    {toast && <div key={toast.k} className={'toast' + (toast.bad ? ' bad' : '')} role={toast.bad ? 'alert' : 'status'}>{toast.text}</div>}
  </Ctx.Provider>
}
createRoot(document.getElementById('root')).render(<App />)
