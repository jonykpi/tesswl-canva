/* Live editing of documents and page designs. The server holds one shared copy (a Yjs document) per open document, merges what
   everyone does, and writes it back to the designs table so the rest of the app reads it as usual. */
import { randomUUID } from 'node:crypto'
import { WebSocketServer } from 'ws'
import * as Y from 'yjs'
import * as sync from 'y-protocols/sync'
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, modifyAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness'
import * as enc from 'lib0/encoding'
import * as dec from 'lib0/decoding'
import { getSchema } from '@tiptap/core'
import { prosemirrorJSONToYDoc, yDocToProsemirrorJSON } from '@tiptap/y-tiptap'
import { extensions, cleanStyle } from '../src/doc/schema.js'
import { readBoard, seed } from '../src/lib/board.js'
import { MSG, CLOSE } from '../src/doc/wire.js'

const COLORS = ['#b8300f', '#1f6f8b', '#6a4fb3', '#4d6b16', '#a3336f', '#8a5a00', '#0f766e', '#3b5bb5']
const colorOf = id => COLORS[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORS.length]
const pack = (type, write) => { const e = enc.createEncoder(); enc.writeVarUint(e, type); write?.(e); return enc.toUint8Array(e) }

export function createLive({ db, userOf, mayEdit, keepVersion, wait = 800, maxWait = 4000 }) {
  db.exec('CREATE TABLE IF NOT EXISTS live (design TEXT PRIMARY KEY REFERENCES designs(id) ON DELETE CASCADE, epoch TEXT NOT NULL, rev INTEGER NOT NULL, state BLOB NOT NULL)')
  const schema = getSchema(extensions(false)), rooms = new Map(), design = id => db.prepare('SELECT * FROM designs WHERE id = ?').get(id)
  const keep = (r, rev) => db.prepare('INSERT INTO live VALUES (?,?,?,?) ON CONFLICT (design) DO UPDATE SET epoch = excluded.epoch, rev = excluded.rev, state = excluded.state').run(r.id, r.epoch, rev, Y.encodeStateAsUpdate(r.doc))
  const read = r => ({ doc: r.text ? { kind: 'doc', content: yDocToProsemirrorJSON(r.doc, 'default'), style: cleanStyle(r.doc.getMap('style').toJSON()) } : readBoard(r.doc), title: String(r.doc.getMap('meta').get('title') || '').trim().slice(0, 200) })

  function open(d) {
    if (rooms.has(d.id)) return rooms.get(d.id)
    const saved = db.prepare('SELECT * FROM live WHERE design = ?').get(d.id), json = JSON.parse(d.doc)
    const r = { id: d.id, conns: new Set(), dirty: false, text: json.kind === 'doc' }
    if (saved?.rev === d.rev) { r.epoch = saved.epoch; r.doc = new Y.Doc(); Y.applyUpdate(r.doc, saved.state) } else if (!r.text) { r.epoch = randomUUID(); r.doc = new Y.Doc(); seed(r.doc, json) } else {
      // First time live, or the stored text was replaced without us. A new epoch tells returning browsers not to merge an old copy into it.
      const content = json.content.content.length ? [...json.content.content] : [{ type: 'paragraph' }]
      if (content.at(-1).type !== 'paragraph') content.push({ type: 'paragraph' }) // the editor wants one; adding it here stops two people adding it at once
      r.epoch = randomUUID(); r.doc = prosemirrorJSONToYDoc(schema, { type: 'doc', content }, 'default')
      const s = r.doc.getMap('style'); for (const [k, v] of Object.entries(cleanStyle(json.style))) s.set(k, v)
    }
    if (r.doc.getMap('meta').get('title') !== d.title) r.doc.getMap('meta').set('title', d.title) // renamed from the home page
    r.aware = new Awareness(r.doc); r.aware.setLocalState(null)
    r.doc.on('update', (u, from) => { cast(r, pack(MSG.sync, e => sync.writeUpdate(e, u)), from); r.dirty = true; later(r) })
    r.aware.on('update', ({ added, updated, removed }, from) => { if (from?.ids) { for (const i of [...added, ...updated]) from.ids.add(i); for (const i of removed) from.ids.delete(i) } cast(r, pack(MSG.aware, e => enc.writeVarUint8Array(e, encodeAwarenessUpdate(r.aware, [...added, ...updated, ...removed]))), from) })
    keep(r, d.rev); rooms.set(d.id, r)
    return r
  }
  const cast = (r, m, not) => { for (const c of r.conns) if (c !== not && c.ws.readyState === 1) c.ws.send(m) }
  const later = r => { r.since ||= Date.now(); clearTimeout(r.timer); r.timer = setTimeout(() => flush(r.id), Math.max(0, Math.min(wait, r.since + maxWait - Date.now()))) }

  function flush(id) {
    const r = rooms.get(id)
    if (!r) return
    if (r.dirty) {
      const d = design(id)
      clearTimeout(r.timer); r.since = 0
      if (!d) { r.dirty = false; return }
      try {
        const now = read(r), title = now.title, doc = JSON.stringify(now.doc)
        db.exec('BEGIN')
        try {
          let rev = d.rev
          if (doc !== d.doc || (title && title !== d.title)) { if (doc !== d.doc) keepVersion(d); rev++; db.prepare('UPDATE designs SET doc = ?, title = ?, rev = ?, updated = ? WHERE id = ?').run(doc, title || d.title, rev, Date.now(), id) }
          keep(r, rev); db.exec('COMMIT')
        } catch (e) { db.exec('ROLLBACK'); throw e }
        r.dirty = false
      } catch (e) { console.error('Could not save a live document:', e); later(r); return } // still in memory, so try again
    }
    for (const c of r.conns) if (c.told !== c.got && c.ws.readyState === 1) { c.told = c.got; c.ws.send(pack(MSG.saved, e => enc.writeVarUint(e, c.got))) }
  }
  const leave = (r, c) => {
    if (!r.conns.delete(c)) return
    removeAwarenessStates(r.aware, [...c.ids], null)
    if (r.conns.size) return
    flush(r.id)
    if (r.dirty) return // the save failed; keep the room so the retry can finish
    clearTimeout(r.timer); r.aware.destroy(); r.doc.destroy(); rooms.delete(r.id)
  }

  function join(ws, req, id) {
    const user = userOf(req), d = user && design(id)
    if (!user) return ws.close(CLOSE.login)
    if (!d || !mayEdit(user.id, d)) return ws.close(CLOSE.gone)
    let r
    try { r = open(d) } catch (e) { console.error('Could not open a live document:', e); return ws.close(CLOSE.broken) }
    const me = { id: user.id, name: user.name, color: colorOf(user.id) }, c = { ws, req, ids: new Set(), got: 0, told: 0, alive: true }
    r.conns.add(c)
    ws.on('pong', () => { c.alive = true })
    ws.on('close', () => leave(r, c))
    ws.on('message', data => {
      try {
        const m = dec.createDecoder(new Uint8Array(data)), type = dec.readVarUint(m)
        if (type === MSG.sync) {
          const reply = enc.createEncoder(); enc.writeVarUint(reply, MSG.sync)
          const n = enc.length(reply), kind = sync.readSyncMessage(m, reply, r.doc, c, e => { throw e })
          if (enc.length(reply) > n) ws.send(enc.toUint8Array(reply))
          if (kind !== sync.messageYjsSyncStep1) { c.got++; if (!r.dirty) flush(id) } // nothing new in it, so it is already saved
        } else if (type === MSG.aware) {
          // Names and colours come from the account, so nobody can pose as someone else.
          applyAwarenessUpdate(r.aware, modifyAwarenessUpdate(dec.readVarUint8Array(m), s => s && { cursor: s.cursor, at: s.at, user: me }), c)
        } else if (type === MSG.flush) flush(id)
      } catch (e) { console.error('Bad live message:', e.message); ws.close(CLOSE.broken) }
    })
    ws.send(pack(MSG.hello, e => enc.writeVarString(e, JSON.stringify({ epoch: r.epoch, me }))))
    ws.send(pack(MSG.sync, e => sync.writeSyncStep1(e, r.doc)))
    if (r.aware.getStates().size) ws.send(pack(MSG.aware, e => enc.writeVarUint8Array(e, encodeAwarenessUpdate(r.aware, [...r.aware.getStates().keys()]))))
  }

  /* Closes anyone who was logged out or lost access. */
  const recheck = id => {
    for (const r of id ? [rooms.get(id)].filter(Boolean) : [...rooms.values()]) { const d = design(r.id); for (const c of [...r.conns]) { const u = userOf(c.req), ok = u && d && mayEdit(u.id, d); if (!ok) { c.ws.close(u ? CLOSE.gone : CLOSE.login); leave(r, c) } } }
  }
  const wss = new WebSocketServer({ noServer: true, maxPayload: 40 * 1024 * 1024 })
  setInterval(() => { recheck(); for (const r of rooms.values()) for (const c of r.conns) { if (!c.alive) { c.ws.terminate(); continue } c.alive = false; c.ws.ping() } }, 30e3).unref()

  return {
    flush, recheck,
    flushAll: () => { for (const id of [...rooms.keys()]) flush(id) },
    busy: id => rooms.has(id),
    rename: (id, title) => { const r = rooms.get(id); if (r) { r.doc.getMap('meta').set('title', title); flush(id) } },
    comments: id => { const r = rooms.get(id); if (r) cast(r, pack(MSG.comments)) },
    attach: server => server.on('upgrade', (req, socket, head) => {
      const id = /^\/live\/([\w-]{1,60})$/.exec(req.url)?.[1], from = req.headers.origin
      let same = !from
      try { same ||= new URL(from).host === req.headers.host } catch { /* not a real origin */ }
      if (!id || !same) return socket.destroy()
      wss.handleUpgrade(req, socket, head, ws => { ws.on('error', () => ws.terminate()); join(ws, req, id) })
    })
  }
}
