import express from 'express'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto'
import { mkdirSync, writeFileSync, unlinkSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createLive } from './live.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = process.env.DATA_DIR || join(root, 'data')
const uploadDir = join(dataDir, 'uploads')
mkdirSync(uploadDir, { recursive: true })
const prod = process.argv.includes('--prod')
const port = Number(process.env.PORT || 4310)

const db = new DatabaseSync(join(dataDir, 'tessel.db'))
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, pass TEXT NOT NULL, brand TEXT NOT NULL DEFAULT '{}', created INTEGER);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER);
CREATE TABLE IF NOT EXISTS folders (id TEXT PRIMARY KEY, user TEXT NOT NULL, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS designs (id TEXT PRIMARY KEY, user TEXT NOT NULL, title TEXT NOT NULL, doc TEXT NOT NULL, thumb TEXT, folder TEXT REFERENCES folders(id) ON DELETE SET NULL,
  starred INTEGER DEFAULT 0, trashed INTEGER DEFAULT 0, rev INTEGER DEFAULT 1, created INTEGER, updated INTEGER);
CREATE TABLE IF NOT EXISTS members (design TEXT NOT NULL REFERENCES designs(id) ON DELETE CASCADE, user TEXT NOT NULL, PRIMARY KEY (design, user));
CREATE TABLE IF NOT EXISTS shares (token TEXT PRIMARY KEY, design TEXT NOT NULL REFERENCES designs(id) ON DELETE CASCADE, role TEXT NOT NULL, UNIQUE (design, role));
CREATE TABLE IF NOT EXISTS versions (id TEXT PRIMARY KEY, design TEXT NOT NULL REFERENCES designs(id) ON DELETE CASCADE, label TEXT, doc TEXT NOT NULL, created INTEGER);
CREATE TABLE IF NOT EXISTS comments (id TEXT PRIMARY KEY, design TEXT NOT NULL REFERENCES designs(id) ON DELETE CASCADE, user TEXT NOT NULL, page TEXT, body TEXT NOT NULL, resolved INTEGER DEFAULT 0, created INTEGER);
CREATE TABLE IF NOT EXISTS uploads (id TEXT PRIMARY KEY, user TEXT NOT NULL, name TEXT, file TEXT NOT NULL, type TEXT NOT NULL, size INTEGER, created INTEGER);
CREATE TABLE IF NOT EXISTS plans (id TEXT PRIMARY KEY, user TEXT NOT NULL, design TEXT REFERENCES designs(id) ON DELETE CASCADE, day TEXT NOT NULL, channel TEXT, caption TEXT);
CREATE TABLE IF NOT EXISTS opens (user TEXT NOT NULL, design TEXT NOT NULL REFERENCES designs(id) ON DELETE CASCADE, at INTEGER, PRIMARY KEY (user, design));
CREATE TABLE IF NOT EXISTS notices (id TEXT PRIMARY KEY, user TEXT NOT NULL, design TEXT NOT NULL REFERENCES designs(id) ON DELETE CASCADE, actor TEXT NOT NULL, kind TEXT NOT NULL, body TEXT, seen INTEGER DEFAULT 0, created INTEGER);
`)
const one = (q, ...a) => db.prepare(q).get(...a)
const all = (q, ...a) => db.prepare(q).all(...a)
const run = (q, ...a) => db.prepare(q).run(...a)
const now = () => Date.now()
const sha = s => createHash('sha256').update(s).digest('hex')
const fail = (status, message) => Object.assign(new Error(message), { status })
const text = (v, max, label) => {
  if (typeof v !== 'string' || !v.trim()) throw fail(400, `${label} is required.`)
  return v.trim().slice(0, max)
}

const hashPass = (p, salt = randomBytes(16).toString('hex')) => `${salt}:${scryptSync(p, salt, 64).toString('hex')}`
const checkPass = (p, stored) => {
  const [salt, h] = stored.split(':')
  return timingSafeEqual(Buffer.from(h, 'hex'), scryptSync(p, salt, 64))
}
const cookie = (req, name) => (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(name + '='))?.slice(name.length + 1)

const userOf = req => {
  const t = cookie(req, 'tessel')
  return t && one('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user WHERE s.hash = ? AND s.expires > ?', sha(t), now())
}
const mayEdit = (user, d) => d.user === user || (!d.trashed && !!one('SELECT 1 FROM members WHERE design = ? AND user = ?', d.id, user))
/* Called before a change is stored: keeps what was there, at most once every 10 minutes. */
const keepVersion = d => {
  const last = one('SELECT created FROM versions WHERE design = ? ORDER BY created DESC LIMIT 1', d.id)
  if (last && now() - last.created <= 10 * 60e3) return
  run('INSERT INTO versions VALUES (?,?,?,?,?)', randomUUID(), d.id, null, d.doc, now())
  run('DELETE FROM versions WHERE design = ? AND label IS NULL AND id NOT IN (SELECT id FROM versions WHERE design = ? AND label IS NULL ORDER BY created DESC LIMIT 30)', d.id, d.id)
}
const live = createLive({ db, userOf, mayEdit, keepVersion })

const app = express()
app.disable('x-powered-by')
app.use('/uploads', express.static(uploadDir, {
  index: false, maxAge: '30d',
  // Uploaded SVGs must never run script on our origin when opened directly.
  setHeaders: r => { r.set('X-Content-Type-Options', 'nosniff'); r.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox") }
}))

const api = express.Router()
app.use('/api', api)
api.use((req, _res, next) => {
  req.user = userOf(req)
  next()
})

/* ---- uploads (raw body, so before the JSON parser) ---- */
const TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/webm': 'weba' }
const auth = (req, _res, next) => next(req.user ? undefined : fail(401, 'Please log in.'))
api.post('/uploads', auth, express.raw({ type: () => true, limit: '200mb' }), (req, res) => {
  const type = (req.headers['content-type'] || '').split(';')[0].trim()
  if (!TYPES[type]) throw fail(415, 'That file type is not supported. Use an image, MP4, WebM or an audio file.')
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw fail(400, 'The file is empty.')
  const id = randomUUID()
  const file = `${id}.${TYPES[type]}`
  let name = 'Upload'
  try { name = decodeURIComponent(req.headers['x-filename'] || 'Upload').slice(0, 200) } catch { /* keep default */ }
  writeFileSync(join(uploadDir, file), req.body)
  run('INSERT INTO uploads VALUES (?,?,?,?,?,?,?)', id, req.user.id, name, file, type, req.body.length, now())
  res.json({ id, name, type, url: '/uploads/' + file })
})

api.use(express.json({ limit: '40mb' }))

/* ---- accounts ---- */
const attempts = new Map()
const throttle = key => {
  const a = attempts.get(key)
  if (a && a.until > now() && a.n >= 10) throw fail(429, 'Too many attempts. Try again in a few minutes.')
  if (!a || a.until <= now()) attempts.set(key, { n: 1, until: now() + 10 * 60e3 })
  else a.n++
}
const publicUser = u => ({ id: u.id, name: u.name, email: u.email, brand: JSON.parse(u.brand) })
const signIn = (res, user) => {
  const t = randomBytes(32).toString('hex')
  const ms = 30 * 864e5
  run('INSERT INTO sessions VALUES (?,?,?)', sha(t), user.id, now() + ms)
  res.cookie('tessel', t, { httpOnly: true, sameSite: 'lax', maxAge: ms, secure: process.env.COOKIE_SECURE === '1' })
  res.json(publicUser(user))
}
api.post('/register', (req, res) => {
  throttle('r' + req.ip)
  const email = text(req.body.email, 200, 'Email').toLowerCase()
  const name = text(req.body.name, 80, 'Name')
  const pass = req.body.password
  if (!/^\S+@\S+\.\S+$/.test(email)) throw fail(400, 'Enter a valid email address.')
  if (typeof pass !== 'string' || pass.length < 8 || pass.length > 200) throw fail(400, 'Use a password of at least 8 characters.')
  if (one('SELECT 1 FROM users WHERE email = ?', email)) throw fail(409, 'An account with that email already exists. Log in instead.')
  run('INSERT INTO users (id,email,name,pass,created) VALUES (?,?,?,?,?)', randomUUID(), email, name, hashPass(pass), now())
  signIn(res, one('SELECT * FROM users WHERE email = ?', email))
})
api.post('/login', (req, res) => {
  const email = text(req.body.email, 200, 'Email').toLowerCase()
  throttle('l' + req.ip + email)
  const u = one('SELECT * FROM users WHERE email = ?', email)
  if (!u || typeof req.body.password !== 'string' || !checkPass(req.body.password, u.pass)) throw fail(401, 'Email or password is incorrect.')
  attempts.delete('l' + req.ip + email)
  signIn(res, u)
})
api.post('/logout', (req, res) => {
  const t = cookie(req, 'tessel')
  if (t) run('DELETE FROM sessions WHERE hash = ?', sha(t))
  live.recheck()
  res.clearCookie('tessel').json({ ok: true })
})
api.get('/me', (req, res) => res.json(req.user ? publicUser(req.user) : null))

/* ---- public share links ---- */
const byToken = t => {
  const s = one('SELECT design FROM shares WHERE token = ?', t)
  if (s) live.flush(s.design)
  return one('SELECT s.role, d.* FROM shares s JOIN designs d ON d.id = s.design WHERE s.token = ? AND d.trashed = 0', t)
}
api.get('/shared/:token', (req, res) => {
  const d = byToken(req.params.token)
  if (!d) throw fail(404, 'This link is no longer available.')
  res.json({ id: d.id, title: d.title, role: d.role, doc: JSON.parse(d.doc) })
})

/* ---- everything below needs an account ---- */
api.use(auth)

const summary = 'json_extract(d.doc, \'$.kind\') AS kind, d.id, d.title, d.thumb, d.folder, d.starred, d.trashed, d.updated, d.created, d.user, (SELECT name FROM users WHERE id = d.user) AS owner, json_extract(d.doc, \'$.width\') AS width, json_extract(d.doc, \'$.height\') AS height, json_array_length(d.doc, \'$.pages\') AS pages'
const load = (req, ownerOnly) => {
  live.flush(req.params.id) // so nobody reads a copy older than what is on screen
  const d = one('SELECT * FROM designs WHERE id = ?', req.params.id)
  const ok = d && (ownerOnly ? d.user === req.user.id : mayEdit(req.user.id, d))
  if (!ok) throw fail(404, 'Design not found.')
  return d
}
const ownFolder = (req, id) => {
  if (id == null) return null
  if (!one('SELECT 1 FROM folders WHERE id = ? AND user = ?', id, req.user.id)) throw fail(404, 'Folder not found.')
  return id
}
/* Tell everyone on a design, except the person who did it. */
const notify = (d, actor, kind, body = '') => {
  for (const { user } of all('SELECT ? AS user UNION SELECT user FROM members WHERE design = ?', d.user, d.id)) if (user !== actor) run('INSERT INTO notices (id,user,design,actor,kind,body,created) VALUES (?,?,?,?,?,?,?)', randomUUID(), user, d.id, actor, kind, body.slice(0, 160), now())
}
const checkDoc = d => {
  if (d?.kind === 'doc') {
    if (d.content?.type !== 'doc' || !Array.isArray(d.content.content)) throw fail(400, 'The document data is not valid.')
    return JSON.stringify({ kind: 'doc', content: d.content, style: d.style || {} })
  }
  if (!d || !(d.width > 0 && d.width <= 10000) || !(d.height > 0 && d.height <= 10000) || !Array.isArray(d.pages) || !d.pages.length) throw fail(400, 'The design data is not valid.')
  return JSON.stringify(d)
}
const checkThumb = t => (typeof t === 'string' && t.startsWith('data:image/') && t.length < 400000 ? t : null)
const insert = (user, title, doc, thumb, folder = null) => {
  const id = randomUUID()
  run('INSERT INTO designs (id,user,title,doc,thumb,folder,created,updated) VALUES (?,?,?,?,?,?,?,?)', id, user, title, doc, thumb, folder, now(), now())
  return { id }
}

api.put('/brand', (req, res) => {
  const { colors = [], heading = '', body = '', logos = [], stars = [] } = req.body
  const brand = {
    colors: colors.filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 24),
    heading: String(heading).slice(0, 80), body: String(body).slice(0, 80),
    logos: logos.filter(l => typeof l === 'string' && l.startsWith('/uploads/')).slice(0, 20),
    stars: [...new Set(stars.filter(s => typeof s === 'string').map(s => s.slice(0, 80)))].slice(0, 200)
  }
  run('UPDATE users SET brand = ? WHERE id = ?', JSON.stringify(brand), req.user.id)
  res.json(brand)
})

api.get('/designs', (req, res) => res.json(all(
  `SELECT ${summary}, (SELECT at FROM opens WHERE user = ? AND design = d.id) AS opened, (SELECT group_concat(role) FROM shares WHERE design = d.id) AS links,
   (SELECT json_group_array(u.name) FROM users u WHERE u.id = d.user OR u.id IN (SELECT user FROM members WHERE design = d.id)) AS people FROM designs d WHERE d.user = ? OR (d.trashed = 0 AND d.id IN (SELECT design FROM members WHERE user = ?)) ORDER BY d.updated DESC`, req.user.id, req.user.id, req.user.id
).map(d => ({ ...d, links: d.links ? d.links.split(',') : [], people: JSON.parse(d.people), mine: d.user === req.user.id }))))
api.post('/designs', (req, res) => res.json(insert(req.user.id, text(req.body.title || 'Untitled design', 200, 'Title'), checkDoc(req.body.doc), checkThumb(req.body.thumb), ownFolder(req, req.body.folder))))
api.get('/designs/:id', (req, res) => {
  const d = load(req)
  if (!req.query.peek) run('INSERT INTO opens VALUES (?,?,?) ON CONFLICT (user, design) DO UPDATE SET at = excluded.at', req.user.id, d.id, now())
  res.json({ id: d.id, title: d.title, rev: d.rev, mine: d.user === req.user.id, owner: one('SELECT name FROM users WHERE id = ?', d.user).name, starred: d.starred, folder: d.user === req.user.id ? d.folder : null, created: d.created, updated: d.updated, doc: JSON.parse(d.doc) })
})
api.put('/designs/:id', (req, res) => {
  const d = load(req)
  if ((JSON.parse(d.doc).kind || '') !== (req.body.doc?.kind || '')) throw fail(400, 'A design and a document cannot replace each other.')
  if (live.busy(d.id)) throw fail(409, 'This is open for live editing.')
  // The revision check stops two people from silently overwriting each other.
  if (req.body.rev !== d.rev) throw fail(409, 'This design was changed somewhere else.')
  const doc = checkDoc(req.body.doc)
  keepVersion(d)
  run('UPDATE designs SET doc = ?, title = ?, thumb = COALESCE(?, thumb), rev = rev + 1, updated = ? WHERE id = ?', doc, text(req.body.title || d.title, 200, 'Title'), checkThumb(req.body.thumb), now(), d.id)
  res.json({ rev: d.rev + 1 })
})
api.put('/designs/:id/thumb', (req, res) => {
  run('UPDATE designs SET thumb = COALESCE(?, thumb) WHERE id = ?', checkThumb(req.body.thumb), load(req).id)
  res.json({ ok: true })
})
api.patch('/designs/:id', (req, res) => {
  const d = load(req, true)
  const b = req.body
  if ('title' in b) run('UPDATE designs SET title = ? WHERE id = ?', text(b.title, 200, 'Title'), d.id), live.rename(d.id, text(b.title, 200, 'Title'))
  if ('folder' in b) run('UPDATE designs SET folder = ? WHERE id = ?', ownFolder(req, b.folder), d.id)
  if ('starred' in b) run('UPDATE designs SET starred = ? WHERE id = ?', b.starred ? 1 : 0, d.id)
  if ('trashed' in b) run('UPDATE designs SET trashed = ? WHERE id = ?', b.trashed ? 1 : 0, d.id), live.recheck(d.id)
  res.json({ ok: true })
})
api.post('/designs/:id/duplicate', (req, res) => {
  const d = load(req)
  res.json(insert(req.user.id, `${d.title} (copy)`.slice(0, 200), d.doc, d.thumb, d.user === req.user.id ? d.folder : null))
})
api.delete('/designs/:id', (req, res) => {
  const d = load(req, true)
  if (!d.trashed) throw fail(400, 'Move the design to the trash first.')
  run('DELETE FROM designs WHERE id = ?', d.id)
  live.recheck(d.id)
  res.json({ ok: true })
})

api.get('/designs/:id/versions', (req, res) => res.json(all('SELECT id, label, created FROM versions WHERE design = ? ORDER BY created DESC', load(req).id)))
api.post('/designs/:id/versions', (req, res) => {
  const d = load(req)
  run('INSERT INTO versions VALUES (?,?,?,?,?)', randomUUID(), d.id, text(req.body.label, 100, 'Name'), d.doc, now())
  res.json({ ok: true })
})
api.get('/designs/:id/versions/:vid', (req, res) => {
  const v = one('SELECT doc FROM versions WHERE id = ? AND design = ?', req.params.vid, load(req).id)
  if (!v) throw fail(404, 'Version not found.')
  res.json(JSON.parse(v.doc))
})

api.get('/designs/:id/comments', (req, res) => res.json(all('SELECT c.id, c.page, c.body, c.resolved, c.created, u.name FROM comments c JOIN users u ON u.id = c.user WHERE c.design = ? ORDER BY c.created', load(req).id)))
api.post('/designs/:id/comments', (req, res) => {
  const d = load(req), body = text(req.body.body, 2000, 'Comment')
  run('INSERT INTO comments (id,design,user,page,body,created) VALUES (?,?,?,?,?,?)', randomUUID(), d.id, req.user.id, String(req.body.page || '').slice(0, 60), body, now())
  notify(d, req.user.id, 'comment', body)
  live.comments(d.id)
  res.json({ ok: true })
})
api.patch('/designs/:id/comments/:cid', (req, res) => {
  run('UPDATE comments SET resolved = ? WHERE id = ? AND design = ?', req.body.resolved ? 1 : 0, req.params.cid, load(req).id)
  live.comments(req.params.id)
  res.json({ ok: true })
})

api.get('/designs/:id/shares', (req, res) => res.json(all('SELECT token, role FROM shares WHERE design = ?', load(req, true).id)))
api.post('/designs/:id/shares', (req, res) => {
  const d = load(req, true)
  if (!['view', 'edit', 'template'].includes(req.body.role)) throw fail(400, 'Unknown link type.')
  run('INSERT OR IGNORE INTO shares VALUES (?,?,?)', randomBytes(18).toString('base64url'), d.id, req.body.role)
  res.json(one('SELECT token, role FROM shares WHERE design = ? AND role = ?', d.id, req.body.role))
})
api.delete('/designs/:id/shares/:role', (req, res) => {
  const d = load(req, true)
  run('DELETE FROM shares WHERE design = ? AND role = ?', d.id, req.params.role)
  // Turning off the edit link also removes the people who joined through it.
  if (req.params.role === 'edit') run('DELETE FROM members WHERE design = ?', d.id), live.recheck(d.id)
  res.json({ ok: true })
})
api.post('/shared/:token/open', (req, res) => {
  const d = byToken(req.params.token)
  if (!d || d.role === 'view') throw fail(404, 'This link is no longer available.')
  if (d.role === 'template') return res.json(insert(req.user.id, d.title, d.doc, d.thumb))
  if (d.user !== req.user.id && run('INSERT OR IGNORE INTO members VALUES (?,?)', d.id, req.user.id).changes) notify(d, req.user.id, 'joined')
  res.json({ id: d.id })
})

api.get('/notices', (req, res) => res.json(all('SELECT n.id, n.kind, n.body, n.seen, n.created, n.design, d.title, u.name FROM notices n JOIN designs d ON d.id = n.design JOIN users u ON u.id = n.actor WHERE n.user = ? AND d.trashed = 0 AND (d.user = n.user OR EXISTS (SELECT 1 FROM members m WHERE m.design = d.id AND m.user = n.user)) ORDER BY n.created DESC LIMIT 40', req.user.id)))
api.post('/notices/seen', (req, res) => {
  run('UPDATE notices SET seen = 1 WHERE user = ?', req.user.id)
  res.json({ ok: true })
})

api.get('/folders', (req, res) => res.json(all('SELECT id, name FROM folders WHERE user = ? ORDER BY name', req.user.id)))
api.post('/folders', (req, res) => {
  const f = { id: randomUUID(), name: text(req.body.name, 80, 'Folder name') }
  run('INSERT INTO folders VALUES (?,?,?)', f.id, req.user.id, f.name)
  res.json(f)
})
api.delete('/folders/:id', (req, res) => {
  run('DELETE FROM folders WHERE id = ?', ownFolder(req, req.params.id))
  res.json({ ok: true })
})

api.get('/uploads', (req, res) => res.json(all('SELECT id, name, type, file FROM uploads WHERE user = ? ORDER BY created DESC', req.user.id).map(({ file, ...u }) => ({ ...u, url: '/uploads/' + file }))))
api.delete('/uploads/:id', (req, res) => {
  const u = one('SELECT * FROM uploads WHERE id = ? AND user = ?', req.params.id, req.user.id)
  if (!u) throw fail(404, 'Upload not found.')
  live.flushAll()
  if (one("SELECT 1 FROM designs WHERE instr(doc, ?) UNION SELECT 1 FROM versions WHERE instr(doc, ?) UNION SELECT 1 FROM users WHERE instr(brand, ?)", u.file, u.file, u.file)) throw fail(409, 'This file is used in a design or your brand kit, so it was kept.')
  run('DELETE FROM uploads WHERE id = ?', u.id)
  try { unlinkSync(join(uploadDir, u.file)) } catch { /* already gone */ }
  res.json({ ok: true })
})

api.get('/plans', (req, res) => res.json(all('SELECT p.*, d.title, d.thumb FROM plans p JOIN designs d ON d.id = p.design WHERE p.user = ? ORDER BY p.day', req.user.id)))
api.post('/plans', (req, res) => {
  req.params.id = req.body.design
  const d = load(req)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(req.body.day)) throw fail(400, 'Choose a date.')
  run('INSERT INTO plans VALUES (?,?,?,?,?,?)', randomUUID(), req.user.id, d.id, req.body.day, String(req.body.channel || '').slice(0, 40), String(req.body.caption || '').slice(0, 2000))
  res.json({ ok: true })
})
api.delete('/plans/:id', (req, res) => {
  run('DELETE FROM plans WHERE id = ? AND user = ?', req.params.id, req.user.id)
  res.json({ ok: true })
})
api.use((_req, _res, next) => next(fail(404, 'Not found.')))

app.use((err, _req, res, _next) => {
  const status = err.status || 500
  if (status >= 500) console.error(err)
  res.status(status).json({ error: status >= 500 ? 'Something went wrong on the server.' : err.message })
})

if (process.env.API_ONLY) { /* tests only need the API */ } else if (prod) {
  const dist = join(root, 'dist')
  if (!existsSync(dist)) { console.error('Run "npm run build" first.'); process.exit(1) }
  app.use(express.static(dist))
  app.use((_req, res) => res.sendFile(join(dist, 'index.html')))
} else {
  const { createServer } = await import('vite')
  const vite = await createServer({ root, server: { middlewareMode: true, watch: { ignored: ['**/data/**'] } }, appType: 'spa' })
  app.use(vite.middlewares)
}
live.attach(app.listen(port, () => console.log(`Tessel is running at http://localhost:${port}`)))
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { live.flushAll(); process.exit(0) })
