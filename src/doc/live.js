/* The browser's side of a live document: keeps a local copy, sends edits, and reconnects by itself. */
import * as Y from 'yjs'
import * as sync from 'y-protocols/sync'
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness'
import * as enc from 'lib0/encoding'
import * as dec from 'lib0/decoding'
import { MSG, CLOSE } from './wire.js'

const pack = (type, write) => { const e = enc.createEncoder(); enc.writeVarUint(e, type); write?.(e); return enc.toUint8Array(e) }

export class Live {
  doc = new Y.Doc(); awareness = new Awareness(this.doc)
  state = 'connecting' // connecting, live, offline, or finished: login, gone, broken, replaced
  me = null; synced = false; sent = 0; saved = 0; tries = 0; waiting = []; unsent = false
  constructor(id, onChange) {
    this.id = id; this.onChange = onChange
    this.doc.on('update', (u, from) => { if (from !== this) { this.unsent = true; this.sendDoc(e => sync.writeUpdate(e, u)); this.onLocal?.() } })
    this.awareness.on('update', ({ added, updated, removed }, from) => { if (from !== this) this.send(pack(MSG.aware, e => enc.writeVarUint8Array(e, encodeAwarenessUpdate(this.awareness, [...added, ...updated, ...removed])))) })
    this.awareness.on('change', () => this.onChange())
    this.wake = () => {
      clearTimeout(this.nap)
      if (globalThis.document?.hidden) this.nap = setTimeout(() => { if (this.ready && !this.pending) { this.asleep = true; this.ws.close() } }, 60e3) // a forgotten tab should not keep a server busy
      else if (this.asleep || this.state === 'offline') { this.asleep = false; this.connect() }
    }
    addEventListener('online', this.wake); addEventListener('visibilitychange', this.wake)
    this.connect()
  }
  get done() { return ['login', 'gone', 'broken', 'replaced'].includes(this.state) }
  get pending() { return this.unsent || this.saved < this.sent }
  get people() { const m = new Map(); this.awareness.getStates().forEach((s, k) => { if (k !== this.doc.clientID && s.user && s.user.id !== this.me?.id) m.set(s.user.id, s.user) }); return [...m.values()] }
  set(state) { this.state = state; this.onChange() }
  send(m) { if (this.ready && this.ws.readyState === 1) { this.ws.send(m); return true } }
  sendDoc(write) { if (this.send(pack(MSG.sync, write))) { this.sent++; this.unsent = false } this.onChange() }
  connect() {
    if (this.closed || this.done) return
    clearTimeout(this.timer); this.ws?.close(); this.ready = false
    const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/live/${this.id}`)
    ws.binaryType = 'arraybuffer'
    ws.onmessage = e => { if (ws === this.ws) this.read(new Uint8Array(e.data)) }
    ws.onclose = e => {
      if (ws !== this.ws || this.closed) return
      this.ready = false
      removeAwarenessStates(this.awareness, [...this.awareness.getStates().keys()].filter(k => k !== this.doc.clientID), this)
      if (this.sent > this.saved) this.unsent = true // may not have arrived; the next sync sends it again
      this.sent = this.saved = 0
      for (const w of this.waiting.splice(0)) w.no(new Error('Not connected, so this could not be saved yet.'))
      if (this.done) return // already ended for a reason of its own
      const end = Object.keys(CLOSE).find(k => CLOSE[k] === e.code)
      if (end) return this.set(end)
      if (this.asleep) return
      // Online, a connection is renewed every few minutes. Only mention it when it does not come straight back.
      if (this.state !== 'live') this.set('offline'); else { this.onChange(); clearTimeout(this.soon); this.soon = setTimeout(() => { if (!this.ready && !this.closed && !this.done) this.set('offline') }, 2500) }
      this.timer = setTimeout(() => this.connect(), Math.min(15000, (this.state === 'live' ? 200 : 700) * 2 ** this.tries++) * (.7 + Math.random() * .6))
    }
  }
  read(data) {
    const m = dec.createDecoder(data), type = dec.readVarUint(m)
    if (type === MSG.hello) {
      const { epoch, me } = JSON.parse(dec.readVarString(m))
      if (this.epoch && this.epoch !== epoch) { this.set('replaced'); this.ws.close(); return }
      this.epoch = epoch; this.me = me; this.ready = true; this.tries = 0
      this.send(pack(MSG.sync, e => sync.writeSyncStep1(e, this.doc)))
      if (this.awareness.getLocalState()) this.awareness.setLocalState({ ...this.awareness.getLocalState(), user: me })
    } else if (!this.ready) return
    else if (type === MSG.sync) {
      const reply = enc.createEncoder(); enc.writeVarUint(reply, MSG.sync)
      const n = enc.length(reply), kind = sync.readSyncMessage(m, reply, this.doc, this)
      if (enc.length(reply) > n && this.send(enc.toUint8Array(reply))) { this.sent++; this.unsent = false } // everything the server was missing
      if (kind === sync.messageYjsSyncStep2) { this.synced = true; this.set('live') } else this.onChange()
    } else if (type === MSG.aware) applyAwarenessUpdate(this.awareness, dec.readVarUint8Array(m), this)
    else if (type === MSG.saved) { this.saved = dec.readVarUint(m); this.waiting = this.waiting.filter(w => (w.at <= this.saved ? w.yes() : true)); this.onChange() }
    else if (type === MSG.comments) dispatchEvent(new Event('tessel-comments'))
  }
  /* Resolves once the server has stored everything typed so far. */
  save() {
    if (!this.pending) return Promise.resolve()
    if (!this.send(pack(MSG.flush))) return Promise.reject(new Error('Not connected, so this could not be saved yet.'))
    return new Promise((yes, no) => this.waiting.push({ at: this.sent, yes, no }))
  }
  destroy() {
    this.awareness.setLocalState(null) // tells the others at once
    this.closed = true; clearTimeout(this.timer); clearTimeout(this.soon); clearTimeout(this.nap); removeEventListener('online', this.wake); removeEventListener('visibilitychange', this.wake)
    this.ws?.close(); this.awareness.destroy(); this.doc.destroy()
  }
}
