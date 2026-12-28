/* Live editing of documents and page designs. The server holds one shared copy (a Yjs document) per open document, merges what
   everyone does, and writes it back to the designs table so the rest of the app reads it as usual.
   Online there can be several servers at once. Each keeps its own copy; they meet in the database: a save first takes in what the
   others stored, and every open room looks for news once a second. */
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
const STORE = 'store', HERE = 12e3 // a server that has not reported for this long is gone
const bytes = b => new Uint8Array(b)

export function createLive({ db, userOf, mayEdit, keepVersion, wait = 800, maxWait = 4000, poll = 1000, late = p => p }) {
  const { one, all, run, batch } = db, inst = randomUUID()
  const schema = getSchema(extensions(false)), rooms = new Map(), design = id => one('SELECT * FROM designs WHERE id = ?', id)
  const read = r => ({ doc: r.text ? { kind: 'doc', content: yDocToProsemirrorJSON(r.doc, 'default'), style: cleanStyle(r.doc.getMap('style').toJSON()) } : readBoard(r.doc), title: String(r.doc.getMap('meta').get('title') || '').trim().slice(0, 200) })

  /* What a design looks like as a shared copy that nobody has opened yet. */
  function fresh(d, json) {
    let doc
    if (json.kind !== 'doc') { doc = new Y.Doc(); seed(doc, json) } else {
      const content = json.content.content.length ? [...json.content.content] : [{ type: 'paragraph' }]
      if (content.at(-1).type !== 'paragraph') content.push({ type: 'paragraph' }) // the editor wants one; adding it here stops two people adding it at once
      doc = prosemirrorJSONToYDoc(schema, { type: 'doc', content }, 'default')
      const s = doc.getMap('style'); for (const [k, v] of Object.entries(cleanStyle(json.style))) s.set(k, v)
    }
    doc.getMap('meta').set('title', d.title)
    return doc
  }
  async function make(id) {
    for (let i = 0; i < 6; i++) {
      const d = await design(id), saved = d && await one('SELECT * FROM live_state WHERE design = ?', id)
      if (!d) throw new Error('The design is gone.')
      const json = JSON.parse(d.doc)
      if (saved?.rev !== d.rev) {
        // First time live, or the stored text was replaced without us. A new epoch tells returning browsers not to merge an old copy into it.
        // If two servers get here at once, the first one wins and both read back the same copy.
        await run('INSERT INTO live_state VALUES (?,?,?,1,?) ON CONFLICT (design) DO UPDATE SET epoch = excluded.epoch, rev = excluded.rev, seq = live_state.seq + 1, state = excluded.state WHERE live_state.rev <> excluded.rev', id, randomUUID(), d.rev, Y.encodeStateAsUpdate(fresh(d, json)))
        continue
      }
      const r = { id, text: json.kind === 'doc', conns: new Set(), far: new Map(), epoch: saved.epoch, seq: saved.seq, doc: new Y.Doc(), dirty: false, v: 0, queue: Promise.resolve(), told: 0 }
      Y.applyUpdate(r.doc, bytes(saved.state))
      r.aware = new Awareness(r.doc); r.aware.setLocalState(null)
      r.doc.on('update', (u, from) => { cast(r, pack(MSG.sync, e => sync.writeUpdate(e, u)), from); if (from !== STORE) { r.dirty = true; r.v++; later(r) } })
      r.aware.on('update', ({ added, updated, removed }, from) => {
        if (from?.ids) { for (const i of [...added, ...updated]) from.ids.add(i); for (const i of removed) from.ids.delete(i) }
        if (from !== STORE) r.stir = true
        cast(r, pack(MSG.aware, e => enc.writeVarUint8Array(e, encodeAwarenessUpdate(r.aware, [...added, ...updated, ...removed]))), from)
      })
      if (r.doc.getMap('meta').get('title') !== d.title) r.doc.getMap('meta').set('title', d.title) // renamed from the home page
      return r
    }
    throw new Error('The design keeps changing.')
  }
  /* Everyone using a room holds it; it closes when the last one lets go. */
  async function enter(id) {
    let e = rooms.get(id)
    if (!e) { rooms.set(id, e = { n: 0 }); e.p = make(id).then(r => { e.r = r; r.entry = e; return r }) }
    e.n++
    try { return await e.p } catch (err) { if (rooms.get(id) === e) rooms.delete(id); throw err }
  }
  async function exit(r) {
    const e = r.entry
    if (--e.n) return
    await flushRoom(r)
    if (e.n || r.over || r.dirty) return // someone came back, or the save failed and will be tried again
    end(r)
    await run('DELETE FROM live_rooms WHERE design = ? AND inst = ?', r.id, inst).catch(() => {})
  }
  const end = r => { r.over = true; clearTimeout(r.timer); clearTimeout(r.look); if (rooms.get(r.id) === r.entry) rooms.delete(r.id); r.aware.destroy(); r.doc.destroy() }
  const drop = r => { for (const c of r.conns) c.ws.close(1012); end(r) } // replaced from outside: browsers come back and are told
  const cast = (r, m, not) => { for (const c of r.conns) if (c !== not && c.ws.readyState === 1) c.ws.send(m) }
  const others = r => r.far.size > 0
  const later = r => {
    if (r.over) return
    r.since ||= Date.now(); clearTimeout(r.timer)
    const [w, m] = others(r) ? [Math.min(wait, 200), Math.min(maxWait, 500)] : [wait, maxWait]
    r.timer = setTimeout(() => flushRoom(r).then(() => { if (!r.entry.n && !r.dirty && !r.over) end(r) }), Math.max(0, Math.min(w, r.since + m - Date.now())))
  }

  const flushRoom = r => r.queue = r.queue.then(() => write(r)).catch(e => { console.error('Could not save a live document:', e); r.since = 0; later(r) }) // still in memory, so try again
  async function write(r) {
    if (r.over) return
    clearTimeout(r.timer); r.since = 0
    let marks = [...r.conns].map(c => [c, c.got])
    for (let i = 0; r.dirty; i++) {
      if (i > 8) throw new Error('Too many people are saving at once.')
      const d = await one('SELECT d.*, l.epoch, l.rev AS lrev, l.seq, l.state FROM designs d LEFT JOIN live_state l ON l.design = d.id WHERE d.id = ?', r.id)
      if (r.over) return
      if (!d) { r.dirty = false; return }
      if (d.epoch !== r.epoch || d.lrev !== d.rev) return drop(r)
      if (d.seq !== r.seq) { Y.applyUpdate(r.doc, bytes(d.state), STORE); r.seq = d.seq }
      const v = r.v, now = read(r), doc = JSON.stringify(now.doc), title = now.title || d.title, rev = d.rev + (doc !== d.doc || title !== d.title ? 1 : 0), state = Y.encodeStateAsUpdate(r.doc)
      marks = [...r.conns].map(c => [c, c.got])
      if (doc !== d.doc) await keepVersion(d)
      // Both steps check that nobody else stored something since we looked. If so, take that in and try again.
      const [ok] = await batch([
        ['UPDATE live_state SET rev = ?, seq = seq + 1, state = ? WHERE design = ? AND epoch = ? AND seq = ? AND EXISTS (SELECT 1 FROM designs WHERE id = ? AND rev = ?)', rev, state, r.id, r.epoch, d.seq, r.id, d.rev],
        ...(rev !== d.rev ? [['UPDATE designs SET doc = ?, title = ?, rev = ?, updated = ? WHERE id = ? AND rev = ? AND EXISTS (SELECT 1 FROM live_state WHERE design = ? AND epoch = ? AND seq = ? AND rev = ?)', doc, title, rev, Date.now(), r.id, d.rev, r.id, r.epoch, d.seq + 1, rev]] : [])
      ])
      if (!ok) { await new Promise(f => setTimeout(f, 20 + Math.random() * 80)); continue }
      r.seq = d.seq + 1
      if (v === r.v) r.dirty = false; else { later(r); break }
    }
    for (const [c, got] of marks) if (c.told !== got && c.ws.readyState === 1) { c.told = got; c.ws.send(pack(MSG.saved, e => enc.writeVarUint(e, got))) }
  }

  /* News from other servers: edits, cursors and comments. */
  async function look(r) {
    if (r.over || !r.conns.size) return
    try {
      const t = Date.now(), n = await one(`SELECT l.seq, l.epoch, l.rev AS lrev, d.rev, (SELECT COUNT(*) || '.' || COALESCE(SUM(resolved), 0) FROM comments WHERE design = d.id) AS talk FROM designs d LEFT JOIN live_state l ON l.design = d.id WHERE d.id = ?`, r.id)
      if (r.over || !n) return
      const far = await all('SELECT inst, aware FROM live_rooms WHERE design = ? AND inst <> ? AND at > ?', r.id, inst, t - HERE)
      if (r.over) return
      if (r.talk !== undefined && r.talk !== n.talk) cast(r, pack(MSG.comments))
      r.talk = n.talk
      if (n.epoch !== r.epoch || n.lrev !== n.rev) return drop(r)
      if (n.seq > r.seq) r.queue = r.queue.then(async () => {
        const s = !r.over && await one('SELECT * FROM live_state WHERE design = ?', r.id)
        if (s && !r.over && s.epoch === r.epoch && s.seq > r.seq) { Y.applyUpdate(r.doc, bytes(s.state), STORE); r.seq = s.seq }
      }).catch(e => console.error('Could not read a live document:', e.message))
      const was = others(r), seen = new Map(far.map(f => [f.inst, f.aware]))
      for (const [k, f] of r.far) if (!seen.has(k)) { removeAwarenessStates(r.aware, f.ids, STORE); r.far.delete(k) }
      for (const [k, aware] of seen) {
        const old = r.far.get(k)
        if (old && old.aware === aware) continue
        const j = aware ? JSON.parse(aware) : { ids: [], u: '' }, gone = old ? old.ids.filter(i => !j.ids.includes(i)) : []
        if (j.u) applyAwarenessUpdate(r.aware, bytes(Buffer.from(j.u, 'base64')), STORE)
        if (gone.length) removeAwarenessStates(r.aware, gone, STORE)
        r.far.set(k, { ids: j.ids, aware })
      }
      if (!was && others(r)) r.stir = true
      if ((r.stir && others(r)) || t - r.told > HERE / 3) {
        const ids = [...r.conns].flatMap(c => [...c.ids]).filter(i => r.aware.getStates().has(i))
        r.stir = false; r.told = t
        await run('INSERT INTO live_rooms VALUES (?,?,?,?) ON CONFLICT (design, inst) DO UPDATE SET at = excluded.at, aware = excluded.aware', r.id, inst, t, JSON.stringify({ ids, u: ids.length ? Buffer.from(encodeAwarenessUpdate(r.aware, ids)).toString('base64') : '' }))
      }
    } catch (e) { console.error('Could not look for changes:', e.message) } finally { if (!r.over && r.conns.size) { clearTimeout(r.look); r.look = setTimeout(() => look(r), poll) } }
  }

  async function join(ws, req, id) {
    const early = []; let take = m => early.push(m), r, c
    ws.on('message', m => take(m))
    try {
      const user = await userOf(req), d = user && await design(id)
      if (!user) return ws.close(CLOSE.login)
      if (!d || !await mayEdit(user.id, d)) return ws.close(CLOSE.gone)
      r = await enter(id)
      if (ws.readyState !== 1 || r.over) { ws.close(1012); return await exit(r) }
      const me = { id: user.id, name: user.name, color: colorOf(user.id) }
      c = { ws, req, ids: new Set(), got: 0, told: 0, alive: true }
      r.conns.add(c)
      ws.on('pong', () => { c.alive = true })
      ws.on('close', () => { if (!r.conns.delete(c)) return; if (!r.over) removeAwarenessStates(r.aware, [...c.ids], null); late(exit(r).catch(e => console.error('Could not close a live document:', e))) })
      take = data => {
        if (r.over) return
        try {
          const m = dec.createDecoder(new Uint8Array(data)), type = dec.readVarUint(m)
          if (type === MSG.sync) {
            const reply = enc.createEncoder(); enc.writeVarUint(reply, MSG.sync)
            const n = enc.length(reply), kind = sync.readSyncMessage(m, reply, r.doc, c, e => { throw e })
            if (enc.length(reply) > n) ws.send(enc.toUint8Array(reply))
            if (kind !== sync.messageYjsSyncStep1) { c.got++; if (!r.dirty) flushRoom(r) } // nothing new in it, so it is already saved
          } else if (type === MSG.aware) {
            // Names and colours come from the account, so nobody can pose as someone else.
            applyAwarenessUpdate(r.aware, modifyAwarenessUpdate(dec.readVarUint8Array(m), s => s && { cursor: s.cursor, at: s.at, user: me }), c)
          } else if (type === MSG.flush) flushRoom(r)
        } catch (e) { console.error('Bad live message:', e.message); ws.close(CLOSE.broken) }
      }
      ws.send(pack(MSG.hello, e => enc.writeVarString(e, JSON.stringify({ epoch: r.epoch, me }))))
      ws.send(pack(MSG.sync, e => sync.writeSyncStep1(e, r.doc)))
      if (r.aware.getStates().size) ws.send(pack(MSG.aware, e => enc.writeVarUint8Array(e, encodeAwarenessUpdate(r.aware, [...r.aware.getStates().keys()]))))
      early.splice(0).forEach(m => take(m))
      if (r.conns.size === 1) { r.told = 0; look(r) }
    } catch (e) { console.error('Could not open a live document:', e); ws.close(1013) } // the database may be busy, so the browser tries again
  }

  /* Closes anyone who was logged out or lost access. */
  const recheck = async id => {
    for (const r of [...rooms.values()].map(e => e.r).filter(r => r && !r.over && (!id || r.id === id))) {
      const d = await design(r.id)
      for (const c of [...r.conns]) { const u = await userOf(c.req); if (!u || !d || !await mayEdit(u.id, d)) c.ws.close(u ? CLOSE.gone : CLOSE.login) }
    }
  }
  const wss = new WebSocketServer({ noServer: true, maxPayload: 40 * 1024 * 1024 })
  setInterval(() => { recheck().catch(e => console.error('Could not check access:', e.message)); for (const { r } of rooms.values()) for (const c of r?.conns || []) { if (!c.alive) { c.ws.terminate(); continue } c.alive = false; c.ws.ping() } }, 30e3).unref()
  const flush = async id => { const e = rooms.get(id), r = e && await e.p.catch(() => null); if (r) await flushRoom(r) }

  return {
    flush, recheck,
    flushAll: () => Promise.all([...rooms.keys()].map(flush)),
    busy: async id => rooms.has(id) || !!await one('SELECT 1 FROM live_rooms WHERE design = ? AND at > ?', id, Date.now() - HERE),
    /* The shared copy holds the name too, so it has to change there or the next save would put the old one back. */
    rename: async (id, title) => {
      if (!rooms.has(id) && !await one('SELECT 1 FROM live_state l JOIN designs d ON d.id = l.design WHERE d.id = ? AND l.rev = d.rev', id)) return
      const r = await enter(id)
      r.doc.getMap('meta').set('title', title); await flushRoom(r); await exit(r)
    },
    comments: id => { const r = rooms.get(id)?.r; if (r && !r.over) cast(r, pack(MSG.comments)) },
    attach: server => server.on('upgrade', (req, socket, head) => {
      const id = /^\/live\/([\w-]{1,60})(?:\?|$)/.exec(req.url)?.[1], from = req.headers.origin
      let same = !from
      try { same ||= new URL(from).host === req.headers.host } catch { /* not a real origin */ }
      if (!id || !same) return socket.destroy()
      wss.handleUpgrade(req, socket, head, ws => { ws.on('error', () => ws.terminate()); join(ws, req, id) })
    })
  }
}
