/* Everything the server does. server/index.js runs it on a computer; api/index.js runs it on Vercel. */
import express from 'express'
import { createServer } from 'node:http'
import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createLive } from './live.js'
import { openDb } from './db.js'
import { createFiles, MAX_FILE, MAX_USER } from './files.js'

const cloud = !!process.env.VERCEL
export const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = process.env.DATA_DIR || join(root, 'data')
if (!cloud) mkdirSync(dataDir, { recursive: true })
const files = createFiles(dataDir)
const db = await openDb(dataDir), { one, all, run } = db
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

const userOf = async req => {
  const t = cookie(req, 'tessel')
  return t ? await one('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user WHERE s.hash = ? AND s.expires > ?', sha(t), now()) : undefined
}
const mayEdit = async (user, d) => d.user === user || (!d.trashed && !!await one('SELECT 1 FROM members WHERE design = ? AND user = ?', d.id, user))
/* Called before a change is stored: keeps what was there, at most once every 10 minutes. */
const keepVersion = async d => {
  const last = await one('SELECT created FROM versions WHERE design = ? ORDER BY created DESC LIMIT 1', d.id)
  if (last && now() - last.created <= 10 * 60e3) return
  await run('INSERT INTO versions VALUES (?,?,?,?,?)', randomUUID(), d.id, null, d.doc, now())
  await run('DELETE FROM versions WHERE design = ? AND label IS NULL AND id NOT IN (SELECT id FROM versions WHERE design = ? AND label IS NULL ORDER BY created DESC LIMIT 30)', d.id, d.id)
}
// Online a server may sleep once nobody is connected, so it is asked to finish the last save first.
const { waitUntil } = cloud ? await import('@vercel/functions') : {}
const live = createLive({ db, userOf, mayEdit, keepVersion, late: p => waitUntil?.(p) })

export const app = express()
if (cloud) app.set('trust proxy', true) // Vercel sets the address headers itself
app.disable('x-powered-by')
if (!files.online) app.use('/uploads', express.static(files.dir, {
  index: false, maxAge: '30d',
  // Uploaded SVGs must never run script on our origin when opened directly.
  setHeaders: r => { r.set('X-Content-Type-Options', 'nosniff'); r.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox") }
}))

const api = express.Router()
app.use('/api', api)
api.use(async (req, _res, next) => {
  req.user = await userOf(req)
  next()
})

/* ---- uploads (raw body, so before the JSON parser) ---- */
const TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/webm': 'weba', 'font/ttf': 'ttf', 'font/otf': 'otf', 'font/woff': 'woff', 'font/woff2': 'woff2' }
const auth = (req, _res, next) => next(req.user ? undefined : fail(401, 'Please log in.'))
const room = async (user, size) => {
  if (!(size > 0)) throw fail(400, 'The file is empty.')
  if (size > MAX_FILE) throw fail(413, 'Files can be up to 200 MB.')
  if (MAX_USER && (await one('SELECT COALESCE(SUM(size), 0) AS n FROM uploads WHERE user = ?', user)).n + size > MAX_USER) throw fail(413, `Your uploads are full (${MAX_USER / 1048576} MB). Delete some files first.`)
}
const kindOf = type => {
  if (!TYPES[type]) throw fail(415, 'That file type is not supported. Use an image, MP4, WebM, an audio file or a font.')
  return TYPES[type]
}
const addUpload = async (id, user, name, file, type, size) => {
  await run('INSERT INTO uploads VALUES (?,?,?,?,?,?,?)', id, user, name, file, type, size, now())
  return { id, name, type, url: '/uploads/' + file }
}
if (!files.online) api.post('/uploads', auth, express.raw({ type: () => true, limit: '200mb' }), async (req, res) => {
  const type = (req.headers['content-type'] || '').split(';')[0].trim(), ext = kindOf(type), id = randomUUID(), file = `${id}.${ext}`
  await room(req.user.id, Buffer.isBuffer(req.body) ? req.body.length : 0)
  let name = 'Upload'
  try { name = decodeURIComponent(req.headers['x-filename'] || 'Upload').slice(0, 200) } catch { /* keep default */ }
  files.write(file, req.body)
  res.json(await addUpload(id, req.user.id, name, file, type, req.body.length))
})

api.use(express.json({ limit: '40mb' }))

/* Online: the browser asks for a ticket, sends the file straight to storage, then tells us it is there. */
api.post('/uploads/ticket', auth, async (req, res) => {
  if (!files.online) return res.json({})
  const type = String(req.body.type || '').split(';')[0].trim(), file = `${randomUUID()}.${kindOf(type)}`, size = Number(req.body.size)
  await room(req.user.id, size)
  res.json({ path: 'uploads/' + file, token: await files.ticket(file, type, size) })
})
api.post('/uploads/done', auth, async (req, res) => {
  const [, file, id] = /^uploads\/(([0-9a-f-]{36})\.\w{3,5})$/.exec(req.body.path) || []
  const b = file && files.online && !(await one('SELECT 1 FROM uploads WHERE id = ?', id)) && await files.look(file)
  if (!b) throw fail(404, 'The upload did not arrive. Try again.')
  res.json(await addUpload(id, req.user.id, String(req.body.name || 'Upload').slice(0, 200), file, b.contentType, b.size))
})

/* ---- accounts ---- */
const throttle = async key => {
  const t = now(), a = await one('INSERT INTO attempts VALUES (?,1,?) ON CONFLICT (key) DO UPDATE SET n = CASE WHEN until <= ? THEN 1 ELSE n + 1 END, until = CASE WHEN until <= ? THEN excluded.until ELSE until END RETURNING n', key, t + 10 * 60e3, t, t)
  if (a.n > 10) throw fail(429, 'Too many attempts. Try again in a few minutes.')
  if (Math.random() < .05) await run('DELETE FROM attempts WHERE until <= ?', t)
}
const publicUser = u => ({ id: u.id, name: u.name, email: u.email, brand: JSON.parse(u.brand) })
const signIn = async (res, user) => {
  const t = randomBytes(32).toString('hex')
  const ms = 30 * 864e5
  await run('INSERT INTO sessions VALUES (?,?,?)', sha(t), user.id, now() + ms)
  res.cookie('tessel', t, { httpOnly: true, sameSite: 'lax', maxAge: ms, secure: cloud || process.env.COOKIE_SECURE === '1' })
  res.json(publicUser(user))
}
api.post('/register', async (req, res) => {
  await throttle('r' + req.ip)
  const email = text(req.body.email, 200, 'Email').toLowerCase()
  const name = text(req.body.name, 80, 'Name')
  const pass = req.body.password
  if (!/^\S+@\S+\.\S+$/.test(email)) throw fail(400, 'Enter a valid email address.')
  if (typeof pass !== 'string' || pass.length < 8 || pass.length > 200) throw fail(400, 'Use a password of at least 8 characters.')
  if (await one('SELECT 1 FROM users WHERE email = ?', email)) throw fail(409, 'An account with that email already exists. Log in instead.')
  await run('INSERT INTO users (id,email,name,pass,created) VALUES (?,?,?,?,?)', randomUUID(), email, name, hashPass(pass), now())
  await signIn(res, await one('SELECT * FROM users WHERE email = ?', email))
})
api.post('/login', async (req, res) => {
  const email = text(req.body.email, 200, 'Email').toLowerCase()
  await throttle('l' + req.ip + email)
  const u = await one('SELECT * FROM users WHERE email = ?', email)
  if (!u || typeof req.body.password !== 'string' || !checkPass(req.body.password, u.pass)) throw fail(401, 'Email or password is incorrect.')
  await run('DELETE FROM attempts WHERE key = ?', 'l' + req.ip + email)
  await signIn(res, u)
})
api.post('/logout', async (req, res) => {
  const t = cookie(req, 'tessel')
  if (t) await run('DELETE FROM sessions WHERE hash = ?', sha(t))
  await live.recheck()
  res.clearCookie('tessel').json({ ok: true })
})
api.get('/me', async (req, res) => res.json(req.user ? publicUser(req.user) : null))

/* ---- public share links ---- */
const byToken = async t => {
  const s = await one('SELECT design FROM shares WHERE token = ?', t)
  if (s) await live.flush(s.design)
  return await one('SELECT s.role, d.* FROM shares s JOIN designs d ON d.id = s.design WHERE s.token = ? AND d.trashed = 0', t)
}
api.get('/shared/:token', async (req, res) => {
  const d = await byToken(req.params.token)
  if (!d) throw fail(404, 'This link is no longer available.')
  res.json({ id: d.id, title: d.title, role: d.role, doc: JSON.parse(d.doc) })
})

/* ---- everything below needs an account ---- */
api.use(auth)

const summary = 'json_extract(d.doc, \'$.kind\') AS kind, d.id, d.title, d.thumb, d.folder, d.starred, d.trashed, d.updated, d.created, d.user, (SELECT name FROM users WHERE id = d.user) AS owner, json_extract(d.doc, \'$.width\') AS width, json_extract(d.doc, \'$.height\') AS height, json_array_length(d.doc, \'$.pages\') AS pages'
const load = async (req, ownerOnly) => {
  await live.flush(req.params.id) // so nobody reads a copy older than what is on screen
  const d = await one('SELECT * FROM designs WHERE id = ?', req.params.id)
  const ok = d && (ownerOnly ? d.user === req.user.id : await mayEdit(req.user.id, d))
  if (!ok) throw fail(404, 'Design not found.')
  return d
}
const ownFolder = async (req, id) => {
  if (id == null) return null
  if (!await one('SELECT 1 FROM folders WHERE id = ? AND user = ?', id, req.user.id)) throw fail(404, 'Folder not found.')
  return id
}
/* Tell everyone on a design, except the person who did it. */
const notify = async (d, actor, kind, body = '') => {
  for (const { user } of await all('SELECT ? AS user UNION SELECT user FROM members WHERE design = ?', d.user, d.id)) if (user !== actor) await run('INSERT INTO notices (id,user,design,actor,kind,body,created) VALUES (?,?,?,?,?,?,?)', randomUUID(), user, d.id, actor, kind, body.slice(0, 160), now())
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
const insert = async (user, title, doc, thumb, folder = null) => {
  const id = randomUUID()
  await run('INSERT INTO designs (id,user,title,doc,thumb,folder,created,updated) VALUES (?,?,?,?,?,?,?,?)', id, user, title, doc, thumb, folder, now(), now())
  return { id }
}

api.put('/brand', async (req, res) => {
  const { colors = [], heading = '', body = '', logos = [], stars = [] } = req.body
  const brand = {
    colors: colors.filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 24),
    heading: String(heading).slice(0, 80), body: String(body).slice(0, 80),
    logos: logos.filter(l => typeof l === 'string' && l.startsWith('/uploads/')).slice(0, 20),
    stars: [...new Set(stars.filter(s => typeof s === 'string').map(s => s.slice(0, 80)))].slice(0, 200)
  }
  await run('UPDATE users SET brand = ? WHERE id = ?', JSON.stringify(brand), req.user.id)
  res.json(brand)
})

/* A long list with previews can pass Vercel's 4.5 MB limit for one answer, which does not apply when it is sent in pieces. */
const sendList = (res, list) => { res.type('json').write('['); list.forEach((x, i) => res.write((i ? ',' : '') + JSON.stringify(x))); res.end(']') }
api.get('/designs', async (req, res) => sendList(res, (await all(
  `SELECT ${summary}, (SELECT at FROM opens WHERE user = ? AND design = d.id) AS opened, (SELECT group_concat(role) FROM shares WHERE design = d.id) AS links,
   (SELECT json_group_array(u.name) FROM users u WHERE u.id = d.user OR u.id IN (SELECT user FROM members WHERE design = d.id)) AS people FROM designs d WHERE d.user = ? OR (d.trashed = 0 AND d.id IN (SELECT design FROM members WHERE user = ?)) ORDER BY d.updated DESC`, req.user.id, req.user.id, req.user.id
)).map(d => ({ ...d, links: d.links ? d.links.split(',') : [], people: JSON.parse(d.people), mine: d.user === req.user.id }))))
api.post('/designs', async (req, res) => res.json(await insert(req.user.id, text(req.body.title || 'Untitled design', 200, 'Title'), checkDoc(req.body.doc), checkThumb(req.body.thumb), await ownFolder(req, req.body.folder))))
api.get('/designs/:id', async (req, res) => {
  const d = await load(req)
  if (!req.query.peek) await run('INSERT INTO opens VALUES (?,?,?) ON CONFLICT (user, design) DO UPDATE SET at = excluded.at', req.user.id, d.id, now())
  res.json({ id: d.id, title: d.title, rev: d.rev, mine: d.user === req.user.id, owner: (await one('SELECT name FROM users WHERE id = ?', d.user)).name, starred: d.starred, folder: d.user === req.user.id ? d.folder : null, created: d.created, updated: d.updated, doc: JSON.parse(d.doc) })
})
api.put('/designs/:id', async (req, res) => {
  const d = await load(req)
  if ((JSON.parse(d.doc).kind || '') !== (req.body.doc?.kind || '')) throw fail(400, 'A design and a document cannot replace each other.')
  if (await live.busy(d.id)) throw fail(409, 'This is open for live editing.')
  // The revision check stops two people from silently overwriting each other.
  if (req.body.rev !== d.rev) throw fail(409, 'This design was changed somewhere else.')
  const doc = checkDoc(req.body.doc)
  await keepVersion(d)
  const { changes } = await run('UPDATE designs SET doc = ?, title = ?, thumb = COALESCE(?, thumb), rev = rev + 1, updated = ? WHERE id = ? AND rev = ?', doc, text(req.body.title || d.title, 200, 'Title'), checkThumb(req.body.thumb), now(), d.id, d.rev)
  if (!changes) throw fail(409, 'This design was changed somewhere else.')
  res.json({ rev: d.rev + 1 })
})
api.put('/designs/:id/thumb', async (req, res) => {
  await run('UPDATE designs SET thumb = COALESCE(?, thumb) WHERE id = ?', checkThumb(req.body.thumb), (await load(req)).id)
  res.json({ ok: true })
})
api.patch('/designs/:id', async (req, res) => {
  const d = await load(req, true)
  const b = req.body
  if ('title' in b) await run('UPDATE designs SET title = ? WHERE id = ?', text(b.title, 200, 'Title'), d.id), await live.rename(d.id, text(b.title, 200, 'Title'))
  if ('folder' in b) await run('UPDATE designs SET folder = ? WHERE id = ?', await ownFolder(req, b.folder), d.id)
  if ('starred' in b) await run('UPDATE designs SET starred = ? WHERE id = ?', b.starred ? 1 : 0, d.id)
  if ('trashed' in b) await run('UPDATE designs SET trashed = ? WHERE id = ?', b.trashed ? 1 : 0, d.id), await live.recheck(d.id)
  res.json({ ok: true })
})
api.post('/designs/:id/duplicate', async (req, res) => {
  const d = await load(req)
  res.json(await insert(req.user.id, `${d.title} (copy)`.slice(0, 200), d.doc, d.thumb, d.user === req.user.id ? d.folder : null))
})
api.delete('/designs/:id', async (req, res) => {
  const d = await load(req, true)
  if (!d.trashed) throw fail(400, 'Move the design to the trash first.')
  await run('DELETE FROM designs WHERE id = ?', d.id)
  await live.recheck(d.id)
  res.json({ ok: true })
})

api.get('/designs/:id/versions', async (req, res) => res.json(await all('SELECT id, label, created FROM versions WHERE design = ? ORDER BY created DESC', (await load(req)).id)))
api.post('/designs/:id/versions', async (req, res) => {
  const d = await load(req)
  await run('INSERT INTO versions VALUES (?,?,?,?,?)', randomUUID(), d.id, text(req.body.label, 100, 'Name'), d.doc, now())
  res.json({ ok: true })
})
api.get('/designs/:id/versions/:vid', async (req, res) => {
  const v = await one('SELECT doc FROM versions WHERE id = ? AND design = ?', req.params.vid, (await load(req)).id)
  if (!v) throw fail(404, 'Version not found.')
  res.json(JSON.parse(v.doc))
})

api.get('/designs/:id/comments', async (req, res) => res.json(await all('SELECT c.id, c.page, c.body, c.resolved, c.created, u.name FROM comments c JOIN users u ON u.id = c.user WHERE c.design = ? ORDER BY c.created', (await load(req)).id)))
api.post('/designs/:id/comments', async (req, res) => {
  const d = await load(req), body = text(req.body.body, 2000, 'Comment')
  await run('INSERT INTO comments (id,design,user,page,body,created) VALUES (?,?,?,?,?,?)', randomUUID(), d.id, req.user.id, String(req.body.page || '').slice(0, 60), body, now())
  await notify(d, req.user.id, 'comment', body)
  live.comments(d.id)
  res.json({ ok: true })
})
api.patch('/designs/:id/comments/:cid', async (req, res) => {
  await run('UPDATE comments SET resolved = ? WHERE id = ? AND design = ?', req.body.resolved ? 1 : 0, req.params.cid, (await load(req)).id)
  live.comments(req.params.id)
  res.json({ ok: true })
})

api.get('/designs/:id/shares', async (req, res) => res.json(await all('SELECT token, role FROM shares WHERE design = ?', (await load(req, true)).id)))
api.post('/designs/:id/shares', async (req, res) => {
  const d = await load(req, true)
  if (!['view', 'edit', 'template'].includes(req.body.role)) throw fail(400, 'Unknown link type.')
  await run('INSERT OR IGNORE INTO shares VALUES (?,?,?)', randomBytes(18).toString('base64url'), d.id, req.body.role)
  res.json(await one('SELECT token, role FROM shares WHERE design = ? AND role = ?', d.id, req.body.role))
})
api.delete('/designs/:id/shares/:role', async (req, res) => {
  const d = await load(req, true)
  await run('DELETE FROM shares WHERE design = ? AND role = ?', d.id, req.params.role)
  // Turning off the edit link also removes the people who joined through it.
  if (req.params.role === 'edit') await run('DELETE FROM members WHERE design = ?', d.id), await live.recheck(d.id)
  res.json({ ok: true })
})
api.post('/shared/:token/open', async (req, res) => {
  const d = await byToken(req.params.token)
  if (!d || d.role === 'view') throw fail(404, 'This link is no longer available.')
  if (d.role === 'template') return res.json(await insert(req.user.id, d.title, d.doc, d.thumb))
  if (d.user !== req.user.id && (await run('INSERT OR IGNORE INTO members VALUES (?,?)', d.id, req.user.id)).changes) await notify(d, req.user.id, 'joined')
  res.json({ id: d.id })
})

api.get('/notices', async (req, res) => res.json(await all('SELECT n.id, n.kind, n.body, n.seen, n.created, n.design, d.title, u.name FROM notices n JOIN designs d ON d.id = n.design JOIN users u ON u.id = n.actor WHERE n.user = ? AND d.trashed = 0 AND (d.user = n.user OR EXISTS (SELECT 1 FROM members m WHERE m.design = d.id AND m.user = n.user)) ORDER BY n.created DESC LIMIT 40', req.user.id)))
api.post('/notices/seen', async (req, res) => {
  await run('UPDATE notices SET seen = 1 WHERE user = ?', req.user.id)
  res.json({ ok: true })
})

api.get('/folders', async (req, res) => res.json(await all('SELECT id, name FROM folders WHERE user = ? ORDER BY name', req.user.id)))
api.post('/folders', async (req, res) => {
  const f = { id: randomUUID(), name: text(req.body.name, 80, 'Folder name') }
  await run('INSERT INTO folders VALUES (?,?,?)', f.id, req.user.id, f.name)
  res.json(f)
})
api.delete('/folders/:id', async (req, res) => {
  await run('DELETE FROM folders WHERE id = ?', await ownFolder(req, req.params.id))
  res.json({ ok: true })
})

api.get('/uploads', async (req, res) => res.json((await all('SELECT u.id, u.name, u.type, u.file, f.family, f.weight, f.italic FROM uploads u LEFT JOIN fonts f ON f.id = u.id WHERE u.user = ? ORDER BY u.created DESC', req.user.id)).map(({ file, family, weight, italic, ...u }) => ({ ...u, url: '/uploads/' + file, ...(family && { font: { family, weight, italic } }) }))))
/* What an uploaded font file holds. The browser reads this from the file. */
api.post('/fonts', async (req, res) => {
  const { id, weight } = req.body, family = String(req.body.family || '').replace(/[^\p{L}\p{N} ._&+-]/gu, '').trim().slice(0, 80), italic = req.body.italic ? 1 : 0
  if (!family || !/^\d{1,4}( \d{1,4})?$/.test(weight)) throw fail(400, 'That font could not be read.')
  if (!await one("SELECT 1 FROM uploads WHERE id = ? AND user = ? AND type LIKE 'font/%'", String(id), req.user.id)) throw fail(404, 'Upload not found.')
  await run('INSERT OR REPLACE INTO fonts VALUES (?,?,?,?)', id, family, weight, italic)
  res.json({ family, weight, italic })
})
api.delete('/uploads/:id', async (req, res) => {
  const u = await one('SELECT * FROM uploads WHERE id = ? AND user = ?', req.params.id, req.user.id)
  if (!u) throw fail(404, 'Upload not found.')
  await live.flushAll()
  if (await one("SELECT 1 FROM designs WHERE instr(doc, ?) UNION SELECT 1 FROM versions WHERE instr(doc, ?) UNION SELECT 1 FROM users WHERE instr(brand, ?)", u.file, u.file, u.file)) throw fail(409, 'This file is used in a design or your brand kit, so it was kept.')
  await run('DELETE FROM fonts WHERE id = ?', u.id)
  await run('DELETE FROM uploads WHERE id = ?', u.id)
  await files.remove(u.file)
  res.json({ ok: true })
})

api.get('/plans', async (req, res) => res.json(await all('SELECT p.*, d.title, d.thumb FROM plans p JOIN designs d ON d.id = p.design WHERE p.user = ? ORDER BY p.day', req.user.id)))
api.post('/plans', async (req, res) => {
  req.params.id = req.body.design
  const d = await load(req)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(req.body.day)) throw fail(400, 'Choose a date.')
  await run('INSERT INTO plans VALUES (?,?,?,?,?,?)', randomUUID(), req.user.id, d.id, req.body.day, String(req.body.channel || '').slice(0, 40), String(req.body.caption || '').slice(0, 2000))
  res.json({ ok: true })
})
api.delete('/plans/:id', async (req, res) => {
  await run('DELETE FROM plans WHERE id = ? AND user = ?', req.params.id, req.user.id)
  res.json({ ok: true })
})
api.use((_req, _res, next) => next(fail(404, 'Not found.')))

export const errors = (err, _req, res, _next) => {
  const status = err.status || 500
  if (status >= 500) console.error(err)
  res.status(status).json({ error: status >= 500 ? 'Something went wrong on the server.' : err.message })
}
app.use(errors)

export const server = createServer(app)
live.attach(server)
export const stop = () => live.flushAll()
