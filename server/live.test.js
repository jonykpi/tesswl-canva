/* Several people in one document, using the same client code the browser uses. Run with: npm test. */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import WebSocket from 'ws'
import * as Y from 'yjs'

const port = 4398, base = `http://localhost:${port}`, dir = mkdtempSync(join(tmpdir(), 'tessel-live-')), peers = new Set()
Object.assign(globalThis, { location: { protocol: 'http:', host: `localhost:${port}` }, addEventListener() {}, removeEventListener() {} })
const { Live } = await import('../src/doc/live.js')
let proc, next, id
const socket = cookie => class extends WebSocket { constructor(url) { super(url, { headers: { cookie } }) } }
class Peer extends Live {
  connect() { this.sock ??= next; if (this.hold) return; globalThis.WebSocket = this.sock; super.connect() }
  text() { return this.doc.getXmlFragment('default').toString().replace(/<[^>]+>/g, '') }
  type(words) { const f = this.doc.getXmlFragment('default'), p = new Y.XmlElement('paragraph'); p.insert(0, [new Y.XmlText(words)]); f.insert(f.length, [p]) }
  drop() { this.hold = true; this.ws.terminate() }
  back() { this.hold = false; this.connect() }
}
const person = () => { let cookie = ''; return { async api(method, url, body) { const r = await fetch(base + '/api' + url, { method, headers: { cookie, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }), c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return { status: r.status, data: await r.json() } }, join(d) { next = socket(cookie); const p = new Peer(d, () => {}); peers.add(p); return p } } }
const until = async (f, what) => { for (let i = 0; i < 200; i++) { if (await f()) return; await new Promise(r => setTimeout(r, 25)) } assert.fail('Timed out: ' + what) }
const A = person(), B = person(), C = person(), page = t => ({ kind: 'doc', style: {}, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] } })
const stored = async () => { const { data } = await A.api('GET', '/designs/' + id); return { ...data, text: JSON.stringify(data.doc.content) } }

before(async () => {
  proc = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: port, DATA_DIR: dir, API_ONLY: '1' }, stdio: ['ignore', 'pipe', 'inherit'] })
  await new Promise(r => proc.stdout.on('data', d => String(d).includes('running') && r()))
  for (const [p, n] of [[A, 'ann'], [B, 'bo'], [C, 'cy']]) assert.equal((await p.api('POST', '/register', { name: n, email: n + '@example.test', password: 'local-test-only' })).status, 200)
  id = (await A.api('POST', '/designs', { title: 'Plan', doc: page('Start.') })).data.id
  const { token } = (await A.api('POST', `/designs/${id}/shares`, { role: 'edit' })).data
  await B.api('POST', `/shared/${token}/open`)
})
after(async () => { for (const p of peers) p.destroy(); const gone = new Promise(r => proc.on('exit', r)); proc.kill(); await gone; rmSync(dir, { recursive: true, force: true }) })

test('strangers and other websites cannot join', async () => {
  const c = C.join(id), n = person().join(id)
  await until(() => c.state === 'gone', 'no access'); await until(() => n.state === 'login', 'no account')
  assert.equal(c.synced || n.synced, false)
  const err = await new Promise(r => new WebSocket(`ws://localhost:${port}/live/${id}`, { headers: { origin: 'https://elsewhere.example' } }).on('error', r))
  assert.ok(err)
})
test('two people type at once, both keep everything, and it is stored', async () => {
  const a = A.join(id), b = B.join(id)
  await until(() => a.synced && b.synced, 'joined')
  a.type('From Ann.'); b.type('From Bo.')
  await until(() => a.text().includes('From Bo.') && b.text().includes('From Ann.'), 'exchange')
  assert.equal(a.text(), b.text())
  await a.save(); await b.save()
  const s = await stored()
  for (const w of ['Start.', 'From Ann.', 'From Bo.']) assert.ok(s.text.includes(w), w)
  assert.equal((await A.api('PUT', '/designs/' + id, { rev: s.rev, doc: page('Overwritten') })).status, 409)
  // Names come from the account, whatever a client claims.
  b.awareness.setLocalState({ user: { id: 'x', name: 'Ann the owner', color: 'red' } })
  await until(() => a.people.length, 'seen'); assert.deepEqual(a.people.map(p => p.name), ['bo'])
  // Renaming from the dashboard reaches people who are typing.
  await A.api('PATCH', '/designs/' + id, { title: 'Plan B' })
  await until(() => b.doc.getMap('meta').get('title') === 'Plan B', 'title')
  a.destroy(); b.destroy()
})
test('typing while disconnected is merged on return', async () => {
  const a = A.join(id), b = B.join(id)
  await until(() => a.synced && b.synced, 'joined')
  a.drop(); await until(() => a.state === 'offline', 'offline')
  a.type('Written on a train.'); b.type('Written at a desk.')
  assert.ok(a.pending); await assert.rejects(a.save())
  a.back()
  await until(() => a.text() === b.text() && b.text().includes('train') && a.text().includes('desk'), 'merge')
  await until(() => !a.pending, 'saved')
  assert.ok((await stored()).text.includes('train'))
  a.destroy(); b.destroy()
})
test('turning the edit link off ends the other person’s session', async () => {
  const a = A.join(id), b = B.join(id)
  await until(() => a.synced && b.synced, 'joined')
  await A.api('DELETE', `/designs/${id}/shares/edit`)
  await until(() => b.state === 'gone', 'removed'); assert.equal(a.state, 'live')
  b.type('Too late.'); await new Promise(r => setTimeout(r, 200)); assert.ok(!a.text().includes('Too late.'))
  a.destroy(); b.destroy()
})
test('an old copy is never merged into a document that was replaced', async () => {
  const a = A.join(id)
  await until(() => a.synced, 'joined'); a.drop()
  await until(async () => (await A.api('PUT', '/designs/' + id, { rev: (await stored()).rev, doc: page('Fresh text') })).status === 200, 'replaced')
  a.type('Stale.'); a.back()
  await until(() => a.state === 'replaced', 'told'); assert.ok(!(await stored()).text.includes('Stale.'))
})

/* ---- page designs ---- */
const { readBoard, writeBoard, writePage, diffJson, ownUndo } = await import('../src/lib/board.js')
const shape = (id, left) => ({ id, type: 'Rect', left, top: 0, fill: '#111111' }), sheet = (id, objects) => ({ id, duration: 5, notes: '', json: { background: '#FFFFFF', objects } })
const see = p => readBoard(p.doc), page0 = p => see(p).pages[0], ids = p => page0(p).json.objects.map(o => o.id), item = (p, i) => page0(p).json.objects.find(o => o.id === i)
/* Edits page one the way the editor does: compare before and after, write only the difference. */
const edit = (p, fn, pg = page0(p)) => { const next = structuredClone(pg.json); next.objects = fn(next.objects) || next.objects; writePage(p.doc, pg, diffJson(pg.json, next), 'me') }
const pages = (p, fn) => { const b = see(p); writeBoard(p.doc, b, { ...b, pages: fn(b.pages) }, 'me') }
const agree = (a, b, what) => until(() => JSON.stringify(see(a)) === JSON.stringify(see(b)) && !a.pending && !b.pending, what)
async function design(pgs) {
  const d = (await A.api('POST', '/designs', { title: 'Poster', doc: { width: 800, height: 600, pages: pgs } })).data.id, { token } = (await A.api('POST', `/designs/${d}/shares`, { role: 'edit' })).data
  await B.api('POST', `/shared/${token}/open`)
  const a = A.join(d), b = B.join(d)
  await until(() => a.synced && b.synced, 'joined')
  return { d, a, b, get: async () => (await A.api('GET', '/designs/' + d)).data, end: () => { a.destroy(); b.destroy() } }
}
test('two people change one item at once, and both changes are kept and stored', async () => {
  const { d, a, b, get, end } = await design([sheet('p1', [shape('x', 1), shape('y', 2)])])
  a.drop(); await until(() => a.state === 'offline', 'offline')
  edit(a, l => { l[0].left = 300; l.push(shape('fromA', 5)) }); edit(b, l => { l[0].fill = '#ff0000'; l.push(shape('fromB', 6)) })
  a.back(); await agree(a, b, 'merge')
  assert.equal(item(a, 'x').left, 300); assert.equal(item(a, 'x').fill, '#ff0000'); assert.deepEqual(ids(a).toSorted(), ['fromA', 'fromB', 'x', 'y'])
  const s = await get(); assert.deepEqual(s.doc.pages[0].json.objects.map(o => o.id), ids(a)); assert.equal(s.doc.width, 800)
  assert.equal((await A.api('PUT', '/designs/' + d, { rev: s.rev, doc: s.doc })).status, 409)
  end()
})
test('layers and pages can be reordered while someone else adds to them', async () => {
  const { a, b, end } = await design([sheet('p1', ['a', 'b', 'c', 'd'].map(shape)), sheet('p2', []), sheet('p3', [])])
  edit(a, l => [l[3], l[0], l[1], l[2]]); edit(b, l => l.toSpliced(4, 0, shape('new', 9)))
  pages(a, l => [l[2], l[0], l[1]]); pages(b, l => [...l, sheet('p4', [shape('q', 1)])])
  await agree(a, b, 'order')
  assert.deepEqual(see(a).pages.map(p => p.id), ['p3', 'p1', 'p2', 'p4'])
  assert.deepEqual(see(a).pages[1].json.objects.map(o => o.id).filter(i => i !== 'new'), ['d', 'a', 'b', 'c'])
  // Many inserts in one gap must not run out of room.
  for (let i = 0; i < 120; i++) edit(a, l => l.toSpliced(1, 0, shape('n' + i, i)), see(a).pages[1])
  await agree(a, b, 'inserts'); assert.deepEqual(see(b).pages[1].json.objects.slice(0, 4).map(o => o.id), ['d', 'n119', 'n118', 'n117'])
  end()
})
test('undo takes back only your own changes', async () => {
  const { a, b, end } = await design([sheet('p1', [shape('x', 1), shape('y', 2)]), sheet('p2', [shape('z', 3)])]), u = ownUndo(a.doc, 'me')
  edit(a, l => { l[0].left = 50 }); u.stopCapturing(); edit(a, l => l.filter(o => o.id !== 'y')); u.stopCapturing(); pages(a, l => l.slice(0, 1))
  await agree(a, b, 'sent'); edit(b, l => { l[0].fill = '#00ff00' }); await agree(a, b, 'theirs')
  u.undo(); assert.deepEqual(see(a).pages[1]?.json.objects.map(o => o.id), ['z'], 'a deleted page comes back with its contents')
  u.undo(); assert.deepEqual(ids(a), ['x', 'y']); assert.equal(item(a, 'y').left, 2)
  u.undo(); assert.equal(item(a, 'x').left, 1); assert.equal(item(a, 'x').fill, '#00ff00'); assert.equal(u.undo(), null)
  u.redo(); assert.equal(item(a, 'x').left, 50)
  await agree(a, b, 'undone'); end()
})
test('a design never ends up without pages', async () => {
  const { a, b, get, end } = await design([sheet('p1', []), sheet('p2', [])])
  a.drop(); await until(() => a.state === 'offline', 'offline')
  pages(a, l => l.slice(1)); pages(b, l => l.slice(0, 1)); a.back()
  await agree(a, b, 'both deleted'); assert.equal(see(a).pages.length, 1)
  edit(a, () => [shape('again', 1)]); await agree(a, b, 'usable'); assert.deepEqual(ids(b), ['again']); assert.equal((await get()).doc.pages.length, 1)
  end()
})
