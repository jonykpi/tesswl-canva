/* Online, people in one design can be on different servers. Two servers share one database here. Run with: npm test. */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import WebSocket from 'ws'
import * as Y from 'yjs'

const ports = [4396, 4397], dir = mkdtempSync(join(tmpdir(), 'tessel-many-')), procs = [], peers = []
Object.assign(globalThis, { location: { protocol: 'http:', host: '' }, addEventListener() {}, removeEventListener() {} })
const { Live } = await import('../src/doc/live.js'), { readBoard, writePage, diffJson } = await import('../src/lib/board.js')
let next
class Peer extends Live { connect() { this.via ??= next; if (this.hold) return; globalThis.WebSocket = this.via; super.connect() } }
const person = port => { let cookie = ''; return {
  async api(method, url, body) { const r = await fetch(`http://localhost:${port}/api${url}`, { method, headers: { cookie, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }), c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return { status: r.status, data: await r.json() } },
  join(id) { next = class extends WebSocket { constructor(u) { super(`ws://localhost:${port}${new URL(u.replace('ws:///', 'ws://x/')).pathname}`, { headers: { cookie } }) } }; const p = new Peer(id, () => {}); peers.push(p); return p }
} }
const until = async (f, what) => { for (let i = 0; i < 320; i++) { if (await f()) return; await new Promise(r => setTimeout(r, 25)) } assert.fail('Timed out: ' + what) }
const A = person(ports[0]), B = person(ports[1]), shape = (id, left) => ({ id, type: 'Rect', left, top: 0, fill: '#111111' })
const page = p => readBoard(p.doc).pages[0], edit = (p, fn) => { const pg = page(p), n = structuredClone(pg.json); n.objects = fn(n.objects) || n.objects; writePage(p.doc, pg, diffJson(pg.json, n), 'me') }
const same = (a, b) => JSON.stringify(readBoard(a.doc)) === JSON.stringify(readBoard(b.doc)) && !a.pending && !b.pending
const start = port => new Promise(r => { const p = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: port, DATA_DIR: dir, API_ONLY: '1' }, stdio: ['ignore', 'pipe', 'inherit'] }); procs.push(p); p.stdout.on('data', d => String(d).includes('running') && r()) })
async function shared(doc) {
  const id = (await A.api('POST', '/designs', { title: 'Both', doc })).data.id, { token } = (await A.api('POST', `/designs/${id}/shares`, { role: 'edit' })).data
  await B.api('POST', `/shared/${token}/open`)
  const a = A.join(id), b = B.join(id) // both open it for the first time at once
  await until(() => a.synced && b.synced, 'joined'); assert.equal(a.epoch, b.epoch)
  return { id, a, b, get: async () => (await A.api('GET', '/designs/' + id)).data }
}
before(async () => {
  await start(ports[0]); await start(ports[1])
  for (const [p, n] of [[A, 'ann'], [B, 'bo']]) assert.equal((await p.api('POST', '/register', { name: n, email: n + '@example.test', password: 'local-test-only' })).status, 200)
})
after(async () => { for (const p of peers) p.destroy(); await new Promise(r => setTimeout(r, 300)); for (const p of procs) { const gone = new Promise(r => p.on('exit', r)); p.kill(); await gone } rmSync(dir, { recursive: true, force: true, maxRetries: 5 }) })

test('edits, names, cursors and comments cross from one server to the other', async () => {
  const { id, a, b, get } = await shared({ width: 800, height: 600, pages: [{ id: 'p1', duration: 5, notes: '', json: { background: '#FFFFFF', objects: [shape('x', 1)] } }] })
  edit(a, l => { l[0].left = 300 }); edit(b, l => { l[0].fill = '#ff0000'; l.push(shape('y', 2)) })
  await until(() => same(a, b) && page(a).json.objects.length === 2, 'first edits')
  assert.equal(page(b).json.objects[0].left, 300); assert.equal(page(a).json.objects[0].fill, '#ff0000')
  b.awareness.setLocalState({ at: 'p1' }); a.awareness.setLocalState({ at: 'p1' })
  await until(() => a.people[0]?.name === 'bo' && b.people[0]?.name === 'ann', 'seen')
  assert.equal((await B.api('PUT', '/designs/' + id, { rev: (await get()).rev, doc: (await get()).doc })).status, 409)
  await B.api('PATCH', '/designs/' + id, { starred: true }); await A.api('PATCH', '/designs/' + id, { title: 'New name' })
  await until(() => b.doc.getMap('meta').get('title') === 'New name', 'name')
  let heard = 0; globalThis.dispatchEvent = () => { heard++ }; globalThis.Event ??= class {}
  await A.api('POST', `/designs/${id}/comments`, { body: 'Hi' }); await until(() => heard >= 2, 'comment')
  b.destroy(); await until(() => !a.people.length, 'left')
})
test('both servers saving over and over loses nothing', async () => {
  const { a, b, get } = await shared({ width: 800, height: 600, pages: [{ id: 'p1', duration: 5, notes: '', json: { background: '#FFFFFF', objects: [] } }] })
  for (let i = 0; i < 40; i++) { edit(a, l => { l.push(shape('a' + i, i)) }); edit(b, l => { l.push(shape('b' + i, i)) }); if (i % 10 === 0) { a.save(); b.save() } await new Promise(r => setTimeout(r, 40)) }
  await until(() => same(a, b) && page(a).json.objects.length === 80, 'all there')
  assert.equal((await get()).doc.pages[0].json.objects.length, 80)
})
test('text typed on both servers is merged once, not doubled', async () => {
  const { a, b, get } = await shared({ kind: 'doc', style: {}, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Start.' }] }] } })
  const say = (p, t) => { const f = p.doc.getXmlFragment('default'), x = new Y.XmlElement('paragraph'); x.insert(0, [new Y.XmlText(t)]); f.insert(f.length, [x]) }, read = p => p.doc.getXmlFragment('default').toString()
  say(a, 'From Ann.'); say(b, 'From Bo.')
  await until(() => read(a) === read(b) && read(a).includes('Bo.') && read(a).includes('Ann.') && !a.pending && !b.pending, 'text')
  const s = JSON.stringify((await get()).doc); for (const w of ['Start.', 'From Ann.', 'From Bo.']) assert.equal(s.split(w).length, 2, w)
})
