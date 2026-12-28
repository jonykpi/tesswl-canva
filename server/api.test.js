/* Run with: npm test. Uses a throwaway data folder and port, never your real data. */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const port = 4399, base = `http://localhost:${port}`, dir = mkdtempSync(join(tmpdir(), 'tessel-'))
let proc
const client = () => { let cookie = ''; return async (method, url, body, raw) => { const r = await fetch(base + '/api' + url, { method, headers: { cookie, ...(raw ? { 'Content-Type': raw } : body ? { 'Content-Type': 'application/json' } : {}) }, body: raw ? body : body && JSON.stringify(body) }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return { status: r.status, data: await r.json() } } }
const doc = (n = 1) => ({ width: 100, height: 100, pages: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, json: { objects: [], background: '#fff' } })) })
const A = client(), B = client(), anon = client()
let id
before(async () => {
  proc = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: port, DATA_DIR: dir, API_ONLY: '1' }, stdio: ['ignore', 'pipe', 'inherit'] })
  await new Promise(r => proc.stdout.on('data', d => String(d).includes('running') && r()))
  for (const [c, n] of [[A, 'a'], [B, 'b']]) assert.equal((await c('POST', '/register', { name: n, email: n + '@example.test', password: 'local-test-only' })).status, 200)
  id = (await A('POST', '/designs', { title: 'One', doc: doc() })).data.id
})
after(async () => { const gone = new Promise(r => proc.on('exit', r)); proc.kill(); await gone; rmSync(dir, { recursive: true, force: true }) })

test('accounts are required and wrong passwords fail', async () => {
  assert.equal((await anon('GET', '/designs')).status, 401)
  assert.equal((await anon('POST', '/login', { email: 'a@example.test', password: 'nope' })).status, 401)
  assert.equal((await anon('POST', '/register', { name: 'x', email: 'x@example.test', password: 'short' })).status, 400)
})
test('one person cannot reach another person’s design', async () => {
  for (const [m, u, b] of [['GET', ''], ['PUT', '', { rev: 1, doc: doc() }], ['PATCH', '', { title: 'x' }], ['DELETE', ''], ['POST', '/duplicate', {}], ['GET', '/versions'], ['GET', '/comments'], ['POST', '/shares', { role: 'edit' }]]) assert.equal((await B(m, `/designs/${id}${u}`, b)).status, 404, m + u)
})
test('saving checks the revision and keeps a version', async () => {
  assert.equal((await A('PUT', '/designs/' + id, { rev: 1, title: 'Two', doc: doc(2) })).data.rev, 2)
  assert.equal((await A('PUT', '/designs/' + id, { rev: 1, title: 'Old', doc: doc() })).status, 409)
  const v = (await A('GET', `/designs/${id}/versions`)).data
  assert.equal(v.length, 1)
  assert.equal((await A('GET', `/designs/${id}/versions/${v[0].id}`)).data.pages.length, 1)
  assert.equal((await A('PUT', '/designs/' + id, { rev: 2, doc: { width: 0 } })).status, 400)
})
test('share links: view, template, edit, and turning edit off', async () => {
  const link = async role => (await A('POST', `/designs/${id}/shares`, { role })).data.token
  const view = await link('view'), tpl = await link('template'), edit = await link('edit')
  assert.equal((await anon('GET', '/shared/' + view)).data.title, 'Two')
  assert.equal((await B('POST', `/shared/${view}/open`)).status, 404)
  assert.notEqual((await B('POST', `/shared/${tpl}/open`)).data.id, id)
  assert.equal((await B('POST', `/shared/${edit}/open`)).data.id, id)
  assert.equal((await B('PUT', '/designs/' + id, { rev: 2, doc: doc(3) })).status, 200)
  assert.equal((await B('PATCH', '/designs/' + id, { trashed: true })).status, 404)
  assert.equal((await B('POST', `/designs/${id}/comments`, { body: 'Hi', page: 'p0' })).status, 200)
  assert.equal((await A('GET', `/designs/${id}/comments`)).data[0].name, 'b')
  assert.deepEqual((await A('GET', '/notices')).data.map(n => n.kind).sort(), ['comment', 'joined'])
  assert.equal((await B('GET', '/notices')).data.length, 0)
  await A('POST', '/notices/seen')
  assert.ok((await A('GET', '/notices')).data.every(n => n.seen))
  const row = (await A('GET', '/designs')).data.find(d => d.id === id)
  assert.deepEqual(row.people.sort(), ['a', 'b'])
  assert.deepEqual(row.links.sort(), ['edit', 'template', 'view'])
  assert.ok((await B('GET', '/designs/' + id)).data && (await B('GET', '/designs')).data.find(d => d.id === id).opened)
  await A('DELETE', `/designs/${id}/shares/edit`)
  assert.equal((await B('GET', '/designs/' + id)).status, 404)
})
test('uploads: type check, ownership, in-use protection, safe SVG headers', async () => {
  assert.equal((await A('POST', '/uploads', '<b>', 'text/html')).status, 415)
  const u = (await A('POST', '/uploads', '<svg xmlns="http://www.w3.org/2000/svg"/>', 'image/svg+xml')).data
  assert.match((await fetch(base + u.url)).headers.get('content-security-policy'), /sandbox/)
  assert.equal((await B('DELETE', '/uploads/' + u.id)).status, 404)
  const d = doc(); d.pages[0].json.objects.push({ type: 'Image', src: u.url })
  await A('POST', '/designs', { title: 'Uses it', doc: d })
  assert.equal((await A('DELETE', '/uploads/' + u.id)).status, 409)
})
test('fonts: only the owner can describe one, and one in use is kept', async () => {
  const u = (await A('POST', '/uploads', 'font', 'font/woff2')).data, about = { id: u.id, family: 'Code "Pro', weight: '700', italic: false }
  assert.match(u.url, /\.woff2$/)
  assert.equal((await B('POST', '/fonts', about)).status, 404)
  assert.equal((await A('POST', '/fonts', { ...about, weight: 'x' })).status, 400)
  assert.equal((await A('POST', '/fonts', about)).data.family, 'Code Pro')
  assert.deepEqual((await A('GET', '/uploads')).data.find(x => x.id === u.id).font, { family: 'Code Pro', weight: '700', italic: 0 })
  const d = doc(); d.pages[0].json.objects.push({ type: 'Textbox', text: 'a', fontFamily: 'Code Pro', fontSrc: { 'Code Pro': [['700', 0, u.url]] } })
  await A('POST', '/designs', { title: 'Uses the font', doc: d })
  assert.equal((await A('DELETE', '/uploads/' + u.id)).status, 409)
  const spare = (await A('POST', '/uploads', 'font', 'font/ttf')).data
  await A('POST', '/fonts', { ...about, id: spare.id })
  assert.equal((await A('DELETE', '/uploads/' + spare.id)).status, 200)
})
test('flowing documents save, share and keep their kind', async () => {
  const text = t => ({ kind: 'doc', style: { body: 'Lora' }, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] } })
  const d = (await A('POST', '/designs', { title: 'Essay', doc: text('one') })).data.id
  assert.equal((await A('PUT', '/designs/' + d, { rev: 1, doc: text('two') })).status, 200)
  assert.equal((await A('PUT', '/designs/' + d, { rev: 2, doc: doc() })).status, 400)
  assert.equal((await A('POST', '/designs', { title: 'Bad', doc: { kind: 'doc', content: 'x' } })).status, 400)
  assert.equal((await A('GET', '/designs')).data.find(x => x.id === d).kind, 'doc')
  const { token } = (await A('POST', `/designs/${d}/shares`, { role: 'view' })).data
  assert.equal((await anon('GET', '/shared/' + token)).data.doc.content.content[0].content[0].text, 'two')
})
test('folders, planner and trash', async () => {
  const f = (await A('POST', '/folders', { name: 'Work' })).data
  assert.equal((await A('PATCH', '/designs/' + id, { folder: f.id })).status, 200)
  assert.equal((await B('DELETE', '/folders/' + f.id)).status, 404)
  await A('DELETE', '/folders/' + f.id)
  assert.equal((await A('GET', '/designs')).data.find(d => d.id === id).folder, null)
  assert.equal((await A('POST', '/plans', { design: id, day: '2027-01-05', channel: 'News' })).status, 200)
  assert.equal((await A('GET', '/plans')).data.length, 1)
  assert.equal((await A('DELETE', '/designs/' + id)).status, 400)
  await A('PATCH', '/designs/' + id, { trashed: true })
  assert.equal((await A('DELETE', '/designs/' + id)).status, 200)
})
