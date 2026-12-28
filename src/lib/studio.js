/* The editor engine. React reads from it and re-renders whenever `emit` fires. */
import { Control, Canvas, ActiveSelection, Textbox, IText, FabricText, Path, Line, Group, FabricImage, PencilBrush, Shadow, Gradient, util, loadSVGFromURL, Rect, Point } from 'fabric'
import { carry } from './fonts.js'
import { bare, settle } from './words.js'
import { CUSTOM, cue, walk, freeClips, freeVideo, ensureFonts, VideoClip, loadVideo, buildWidget, fillFrame, linear, pageGradient, renderPage, thumbnail } from './render.js'
import { applyAdjust } from './photo.js'
import { PAGE_SETS, STYLES, direct as moving, moves, pagePlan } from './motion.js'
import { CLIP, LONGEST, SHORTEST, cutAt, fixed, gaps, span } from './clips.js'
import { SHAPES, GRAPHICS, FRAMES, uid } from './catalog.js'
import { diffJson, maps, ownUndo, patched, readBoard, same, tidy, writeBoard, writePage } from './board.js'

const LOCK = v => ({ lockMovementX: v, lockMovementY: v, lockRotation: v, lockScalingX: v, lockScalingY: v, hasControls: !v, editable: !v })
export const isText = o => o instanceof FabricText
export const isImage = o => o instanceof FabricImage && !(o instanceof VideoClip)
/* Settings that can be changed on an item already on the canvas. Anything else rebuilds the item. */
const DIRECT = new Set(['left', 'top', 'scaleX', 'scaleY', 'angle', 'flipX', 'flipY', 'skewX', 'skewY', 'opacity', 'visible', 'strokeWidth', 'name', 'meta', 'anim', 'animDelay', 'motion', 'deco', 'locked', 'effect', 'link', ...CLIP])
const PAINT = new Set(['fill', 'stroke', 'backgroundColor', 'textBackgroundColor']), WORDS = new Set(['text', 'fontSize', 'textAlign', 'lineHeight', 'charSpacing', 'underline', 'linethrough', 'width', 'height', 'caps'])
const direct = (o, d) => !d.del.length && Object.entries(d.set).every(([k, v]) => DIRECT.has(k) || (PAINT.has(k) && typeof v === 'string' && typeof o[k] === 'string') || (WORDS.has(k) && o instanceof Textbox))
const MARK = /^(?:[•*+\-=>♥]|\d+\.) /, faint = (c, a) => `rgba(${[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).join(',')},${a})`
export const listOf = t => { const m = t.match(MARK)?.[0].trim(); return m && (/^\d/.test(m) ? '1.' : m) }
/* Older shadows were always black, whatever colour was noted with them, so theirs is read from the shadow itself. */
export const effectColour = o => { const e = o.effect; return !e || e.name === 'glitch' ? null : e.name === 'shadow' || e.name === 'lift' ? '#' + (o.shadow?.color.match(/\d+/g) || [0, 0, 0]).slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('').toUpperCase() : e.color }
export const strokeOnly = o => o instanceof Line || (o instanceof Path && !o.fill)

export class Studio {
  constructor(el, live, { onEmit, onChange, onError }) {
    this.live = live; this.y = live.doc; this.cache = new Map(); this.made = new Map(); this.at = {}
    Object.assign(this, this.known = readBoard(this.y, this.cache))
    this.history = ownUndo(this.y, this)
    this.watch = (events, tr) => {
      const ids = new Set(events.flatMap(e => (e.path.length ? [e.path[0]] : [...e.keysChanged])))
      ids.forEach(id => this.cache.delete(id)); this.touched = ids
      if (tr.origin !== this) this.pull()
    }
    this.watchBoard = (_e, tr) => { if (tr.origin !== this) this.pull() }
    maps(this.y).pages.observeDeep(this.watch); maps(this.y).board.observe(this.watchBoard)
    this.index = 0; this.zoom = 1; this.mode = 'select'; this.brush = { color: '#14241F', width: 8, kind: 'pen' }
    this.thumbs = {}; this.guides = []; this.clip = null
    this.emit = onEmit; this.onChange = onChange; this.onError = onError
    this.queue = Promise.resolve(); this.busy = true
    const c = this.canvas = new Canvas(el, { preserveObjectStacking: true, stopContextMenu: true, fireRightClick: true, selectionColor: 'rgba(255,90,54,.08)', selectionBorderColor: '#ff5a36', selectionKey: 'shiftKey', targetFindTolerance: 6 })
    for (const e of ['selection:created', 'selection:updated', 'selection:cleared', 'text:selection:changed', 'text:editing:entered']) c.on(e, () => this.emit())
    // Handles in Tessel's colours, with the turning handle underneath so the small bar has room above.
    for (const e of ['selection:created', 'selection:updated']) c.on(e, () => { const o = c.getActiveObject(); if (!o || o.dressed) return; o.dressed = true; o.set({ borderColor: '#ff5a36', cornerColor: '#fff', cornerStrokeColor: '#14241f', cornerStyle: 'circle', cornerSize: 11, transparentCorners: false, borderScaleFactor: 2 }); if (o.controls.mtr) o.controls = { ...o.controls, mtr: new Control({ ...o.controls.mtr, y: .5, offsetY: 30 }) }; o.setCoords(); c.requestRenderAll() })
    c.on('mouse:up', () => { if (this.look) this.pasteStyle().catch(this.onError) })
    c.on('object:modified', () => { if (this.recording?.path) return this.recorded(); this.guides = []; this.commit(); this.endGesture() })
    // While others are here, they see an item move as it is dragged.
    for (const e of ['object:moving', 'object:scaling', 'object:rotating', 'object:resizing']) c.on(e, () => { if (this.others().length && !this.recording) this.stream(100) })
    for (const e of ['selection:created', 'selection:updated', 'selection:cleared']) c.on(e, () => this.tell({ sel: this.selected.map(o => o.id).slice(0, 100) }))
    c.on('text:editing:entered', ({ target }) => {
      const busy = this.others().find(p => p.at.edit === target.id)
      if (busy) { queueMicrotask(() => target.exitEditing()); this.onError(`${busy.user.name} is typing in this text. Try again when they are done.`) } else this.tell({ edit: target.id })
    })
    c.on('text:editing:exited', ({ target }) => { this.tell({ edit: null }); if (!target.text.trim()) c.remove(target); this.commit(); this.endGesture() })
    c.on('text:changed', () => { this.dirty = true; this.stream(250); this.emit() })
    c.on('path:created', ({ path }) => { path.set({ id: uid(), name: 'Drawing', strokeUniform: false }); if (this.brush.kind === 'marker') path.set({ opacity: .45 }); this.commit() })
    c.on('object:moving', e => { const r = this.recording; if (r && e.target === r.o) { r.path ||= [[0, 0, 0]]; r.t0 ||= performance.now(); r.path.push([Math.round(r.o.left - r.left), Math.round(r.o.top - r.top), (performance.now() - r.t0) / 1000]) } else this.snap(e) })
    c.on('mouse:up', () => { this.erasing = false; this.catchUp(); if (this.guides.length) { this.guides = []; c.requestRenderAll() } })
    c.on('after:render', () => this.drawGuides())
    c.on('before:render', () => this.cueAll())
    c.on('object:added', e => { if (e.target instanceof VideoClip) this.players.add(e.target.getElement()) })
    c.on('object:removed', () => { if (this.players.size) { clearTimeout(this.sweeper); this.sweeper = setTimeout(() => this.sweep(), 1500) } })
    this.players = new Set()
    this.time = 0; this.playing = this.timeline = false
    const erase = e => { if (this.mode === 'erase' && this.erasing) { const t = c.findTarget(e.e); if (t?.name === 'Drawing') { c.remove(t); this.commit() } } }
    c.on('mouse:down', e => { this.erasing = true; erase(e) })
    c.on('mouse:move', erase)
    c.on('mouse:dblclick', ({ target }) => { if (target instanceof Group && !target.meta && !(target instanceof ActiveSelection)) this.ungroup() })
    this.load().then(() => this.refreshThumbs())
  }
  get styleNames() { return [...Object.keys(STYLES), ...Object.values(PAGE_SETS).flat()] }
  get page() { return this.pages[this.index] }
  get active() { return this.canvas.getActiveObject() }
  get selected() { return this.canvas.getActiveObjects() }
  get doc() { return { width: this.width, height: this.height, pages: this.pages, audio: this.audio } }

  /* ---- loading ---- */
  load() {
    this.pause(); this.preview(); this.recording = null; this.time = 0
    this.busy = true
    return this.queue = this.queue.then(async () => {
      this.pages = tidy(this.pages)
      const { id, json } = this.page, c = this.canvas
      this.broken = false
      await ensureFonts(json)
      if (this.dead) return
      c.discardActiveObject()
      const old = this.clips
      try { await c.loadFromJSON(structuredClone(json)) } catch (e) { this.onError(new Error('Part of this page could not be loaded: ' + e.message)); this.broken = true }
      old.forEach(o => { if (!c.getObjects().includes(o)) freeVideo(o.getElement()) })
      if (this.dead) return freeClips(c)
      c.getObjects().forEach(o => { o.id ||= uid(); if (o.locked) o.set(LOCK(true)) })
      this.made.clear(); this.late = false
      this.shown = { id, json }; this.base = this.toJSON()
      walk(c.getObjects(), o => o.fontFamily && settle(o)) // after noting the base, so the next change also saves this
      this.setZoom(this.zoom)
      this.busy = false
      if (this.mode !== 'select') this.setMode(this.mode)
      this.tell({ page: id, sel: [], edit: null })
      this.emit()
      if (this.page.id === id && this.page.json !== json) this.catchUp(true)
    })
  }
  toJSON() {
    const { objects, background, backgroundImage } = this.canvas.toObject(CUSTOM)
    return { objects, background: background || '#FFFFFF', ...(backgroundImage && { backgroundImage }) }
  }

  /* ---- saving to the shared design ----
     Only what changed since the page was last in step is written, so nobody's work is put back to how it was. */
  commit() {
    clearTimeout(this.timer); clearTimeout(this.beat); this.timer = this.beat = null; this.dirty = false
    if (this.busy || this.broken || this.shown?.id !== this.page.id) return
    this.canvas.getObjects().forEach(o => { o.id ||= uid() }); walk(this.canvas.getObjects(), o => { if (o.fontFamily) { settle(o); carry(o) } })
    const next = this.toJSON(), d = diffJson(this.base, next)
    if (!d) return this.emit()
    if (!this.streamed) this.history.stopCapturing()
    if (this.gesture) this.streamed = true
    writePage(this.y, this.page, d, this)
    this.base = next; this.shown = { id: this.shown.id, json: advance(this.shown.json, d, next) }
    this.settled()
  }
  push(join) {
    if (!(join && this.streamed)) this.history.stopCapturing()
    this.pages = tidy(this.pages)
    writeBoard(this.y, this.known, this.doc, this)
    this.settled()
  }
  /* Our change is in the shared design; read back the result, which may include other people's. */
  settled() { this.refresh(); this.catchUp(); this.refreshThumbs(); this.onChange(); this.emit() }
  refresh() {
    const cur = this.page.id, b = this.known = readBoard(this.y, this.cache), i = b.pages.findIndex(p => p.id === cur)
    this.width = b.width; this.height = b.height; this.audio = b.audio; this.pages = b.pages
    this.index = i < 0 ? Math.min(this.index, b.pages.length - 1) : i
    return i >= 0
  }
  /* Something changed that did not come from this canvas: another person, or our own undo. */
  pull() {
    if (this.dead || this.known.pages !== this.pages) return // a change of ours is under way and reads everything when it lands
    const w = this.width, h = this.height
    if (!this.refresh()) this.load()
    else if (w !== this.width || h !== this.height) this.setZoom(this.zoom)
    this.catchUp(true); this.thumbsSoon(); this.emit()
  }
  /* Groups a drag or a stretch of typing into one undo step while still sending it as it happens. */
  stream(ms) { this.gesture = true; this.beat ||= setTimeout(() => this.commit(), ms) }
  endGesture() { this.gesture = this.streamed = false; this.catchUp() }
  commitSoon() { this.dirty = true; clearTimeout(this.timer); this.timer = setTimeout(() => this.commit(), 350); this.canvas.requestRenderAll(); this.emit() }
  flush() { if (this.active?.isEditing) this.active.exitEditing(); if (this.dirty) this.commit() }

  /* ---- bringing other people's changes onto the canvas ---- */
  catchUp(sure) { if ((!sure && !this.late) || this.patching) return; this.patching = true; this.queue = this.queue.then(() => { this.patching = false; return this.patch() }).catch(e => { if (!this.dead) this.onError(e) }) }
  async patch() {
    const c = this.canvas
    for (let round = 0; round < 50; round++) {
      if (this.dead || this.busy || this.broken || this.shown?.id !== this.page.id) return
      if (this.dirty) this.commit() // ours first, or it would be mistaken for theirs
      this.late = false
      const target = this.page.json, d = diffJson(this.shown.json, target)
      if (!d) { this.shown.json = target; this.made.clear(); return }
      // An item being dragged or typed in is left alone until its owner lets go.
      const held = new Set(c._currentTransform || this.active?.isEditing ? this.selected.map(o => o.id) : []), live = new Map(c.getObjects().map(o => [o.id, o])), raw = new Map(target.objects.map(o => [o.id, o]))
      const build = [...d.add.keys(), ...[...d.objs].filter(([id, x]) => !held.has(id) && !(live.has(id) && direct(live.get(id), x))).map(x => x[0])]
      const missing = build.filter(id => !this.made.has(id)), bg = d.outer?.set.backgroundImage
      if (missing.length || (bg && !same(this.bgMade?.raw, bg))) {
        const list = missing.map(id => raw.get(id))
        await ensureFonts({ objects: list })
        await Promise.all(list.map(async o => { let obj = null; try { [obj] = await util.enlivenObjects([structuredClone(o)]) } catch { this.onError(new Error('Something another person added could not be shown. Reload the page to try again.')) } this.made.set(o.id, { raw: o, obj }) }))
        if (bg) this.bgMade = { raw: bg, img: await FabricImage.fromObject(structuredClone(bg)) }
        continue // things may have moved on while pictures were loading
      }
      const mine = held.size ? [] : this.selected.map(o => o.id), done = new Map(this.shown.json.objects.map(o => [o.id, o])), hit = new Set()
      const loose = mine.length > 1 && mine.some(id => d.objs.has(id) || d.remove.includes(id))
      this.quiet = true
      if (loose) c.discardActiveObject() // items in a joint selection are measured from its middle
      for (const id of d.remove) { if (held.has(id)) { this.late = true; continue } const o = live.get(id); if (o) { if (this.active === o) c.discardActiveObject(); c.remove(o) } done.delete(id); hit.add(id) }
      const swapIn = id => {
        const { raw: r, obj } = this.made.get(id), old = live.get(id), was = old && this.active === old
        this.made.delete(id); done.set(id, r); hit.add(id)
        if (!obj) return
        obj.id = id; obj.selectable = this.mode === 'select'
        if (obj.locked) obj.set(LOCK(true))
        const i = old ? c.getObjects().indexOf(old) : -1
        if (was) c.discardActiveObject()
        if (old) c.remove(old)
        i < 0 ? c.add(obj) : c.insertAt(i, obj)
        obj.setCoords(); if (was) c.setActiveObject(obj)
      }
      build.forEach(swapIn)
      for (const [id, x] of d.objs) {
        if (held.has(id)) { this.late = true; continue }
        const o = live.get(id)
        if (!o || build.includes(id)) continue
        const { height: _, ...set } = x.set
        o.set(isText(o) ? structuredClone(set) : structuredClone(x.set))
        if ('locked' in set) o.set(LOCK(!!set.locked))
        if (o instanceof Textbox) o.initDimensions()
        o.dirty = true; o.setCoords(); done.set(id, raw.get(id)); hit.add(id)
      }
      if (d.outer) {
        const b = target.background
        c.backgroundColor = b?.colorStops ? new Gradient(structuredClone(b)) : b
        c.backgroundImage = target.backgroundImage ? (bg ? this.bgMade.img : c.backgroundImage) : undefined
      }
      if (!held.size) { if (!same(c.getObjects().map(o => o.id), d.after)) target.objects.forEach((r, i) => { const o = c.getObjects().find(x => x.id === r.id); if (o && c.getObjects().indexOf(o) !== i) c.moveObjectTo(o, i) }) }
      else if (!same(d.before, d.after)) this.late = true
      if (loose) { const os = c.getObjects().filter(o => mine.includes(o.id)); if (os.length) c.setActiveObject(os.length > 1 ? new ActiveSelection(os, { canvas: c }) : os[0]) }
      this.quiet = false
      this.tell({ sel: this.selected.map(o => o.id).slice(0, 100) })
      // Note what is now in step, leaving anything held back to be compared again later.
      const now = this.toJSON(), ids = held.size ? [...this.shown.json.objects.map(o => o.id), ...d.add.keys()].filter(id => done.has(id)) : target.objects.map(o => o.id), old = new Map(this.base.objects.map(o => [o.id, o])), cur = new Map(now.objects.map(o => [o.id, o]))
      this.shown = { id: this.shown.id, json: { ...target, objects: ids.map(id => done.get(id)).filter(Boolean) } }
      const drawn = now.objects.map(o => o.id).filter(id => old.has(id) || hit.has(id)), gone = this.base.objects.map(o => o.id).filter(id => !cur.has(id) && !hit.has(id))
      this.base = { ...now, objects: [...drawn.map(id => (hit.has(id) ? cur.get(id) : old.get(id))), ...gone.map(id => old.get(id))] }
      c.requestRenderAll(); this.emit()
      if (this.late) return
    }
  }

  /* ---- who else is here ---- */
  others() {
    const out = []
    this.live.awareness.getStates().forEach((v, key) => { const a = v.at; if (key !== this.y.clientID && v.user && a && typeof a === 'object') out.push({ key, user: v.user, at: { page: a.page, edit: a.edit, sel: Array.isArray(a.sel) ? a.sel.slice(0, 100) : [], x: Number.isFinite(a.x) ? a.x : null, y: Number.isFinite(a.y) ? a.y : null } }) })
    return out
  }
  tell(p) {
    if (this.dead || this.quiet || !this.live.me) return
    const at = { ...this.at, ...p }
    if (same(at, this.at)) return
    this.at = at; this.live.awareness.setLocalState({ user: this.live.me, at })
  }

  /* ---- undo ---- */
  get canUndo() { return this.dirty || this.history.canUndo() }
  get canRedo() { return this.history.canRedo() }
  async step(way) {
    this.flush(); this.endGesture()
    if (this.busy) return
    this.touched = null
    if (!this.history[way]()) return
    const ids = this.touched, here = this.page.id
    if (ids && !ids.has(here)) { const i = this.pages.findIndex(p => ids.has(p.id)); if (i >= 0) await this.goto(i) } // show what changed
    this.onChange()
  }
  undo() { return this.step('undo') }
  redo() { return this.step('redo') }
  async replaceDoc(d) { this.flush(); Object.assign(this, { pages: tidy(d.pages), width: d.width, height: d.height, audio: d.audio || null, index: Math.min(this.index, d.pages.length - 1) }); await this.load(); this.push() }
  thumbsSoon() { clearTimeout(this.thumbTimer); this.thumbTimer = setTimeout(() => this.refreshThumbs(), 500) }
  async refreshThumbs() {
    if (this.gesture) return this.thumbsSoon()
    if (this.thumbing) { this.again = true; return }
    this.thumbing = true
    for (const p of this.pages) {
      if (this.dead) return
      if (this.thumbs[p.id]?.json === p.json && this.thumbs[p.id].w === this.width) continue
      try { this.thumbs[p.id] = { json: p.json, w: this.width, url: (await renderPage(p, this.width, this.height, 200 / Math.max(this.width, this.height))).toDataURL('image/jpeg', .8) } } catch { this.thumbs[p.id] = { json: p.json, w: this.width, url: '' } }
      this.emit()
    }
    this.thumbing = false
    if (this.again) { this.again = false; this.refreshThumbs() }
  }
  cover() { return thumbnail(this.doc).catch(() => null) }

  /* ---- view ---- */
  setZoom(z) {
    this.zoom = Math.min(4, Math.max(.05, z))
    this.canvas.setDimensions({ width: Math.round(this.width * this.zoom), height: Math.round(this.height * this.zoom) })
    this.canvas.setZoom(this.zoom)
    this.canvas.getObjects().forEach(o => o.setCoords())
    this.canvas.requestRenderAll()
    this.emit()
  }
  snap({ target: t, e }) {
    this.guides = []
    if (e?.ctrlKey || e?.metaKey) return
    const tol = 6 / this.zoom, b = t.getBoundingRect(), xs = [0, this.width / 2, this.width], ys = [0, this.height / 2, this.height]
    const own = new Set(this.selected)
    for (const o of this.canvas.getObjects()) if (!own.has(o) && o !== t && o.visible) { const r = o.getBoundingRect(); xs.push(r.left, r.left + r.width / 2, r.left + r.width); ys.push(r.top, r.top + r.height / 2, r.top + r.height) }
    const best = (lines, pts) => { let m = null; for (const l of lines) for (const p of pts) if (Math.abs(l - p) < (m ? Math.abs(m.d) : tol)) m = { d: l - p, l }; return m }
    const x = best(xs, [b.left, b.left + b.width / 2, b.left + b.width]), y = best(ys, [b.top, b.top + b.height / 2, b.top + b.height])
    if (x) { t.left += x.d; this.guides.push(['x', x.l]) }
    if (y) { t.top += y.d; this.guides.push(['y', y.l]) }
    t.setCoords()
  }
  drawGuides() {
    if (!this.guides.length) return
    const c = this.canvas, x = c.getContext(), r = c.getRetinaScaling()
    x.save(); x.setTransform(r, 0, 0, r, 0, 0); x.strokeStyle = '#0b84ff'; x.lineWidth = 1
    for (const [a, v] of this.guides) { x.beginPath(); const p = Math.round(v * this.zoom) + .5; a === 'x' ? (x.moveTo(p, 0), x.lineTo(p, c.height)) : (x.moveTo(0, p), x.lineTo(c.width, p)); x.stroke() }
    x.restore()
  }
  setMode(mode, brush) {
    const c = this.canvas
    this.mode = mode
    if (brush) this.brush = { ...this.brush, ...brush }
    c.isDrawingMode = mode === 'draw'
    c.selection = mode === 'select'
    c.skipTargetFind = mode === 'view'
    c.getObjects().forEach(o => { o.selectable = mode === 'select' })
    if (mode !== 'select') c.discardActiveObject()
    if (mode === 'draw') { const b = c.freeDrawingBrush = new PencilBrush(c); b.color = this.brush.color; b.width = this.brush.kind === 'marker' ? this.brush.width * 3 : this.brush.width; b.decimate = 3 }
    c.requestRenderAll(); this.emit()
  }

  /* ---- adding ---- */
  add(o, at, select = true) {
    if (this.busy) return
    if (this.mode !== 'select') this.setMode('select')
    o.id ||= uid()
    if (at) o.setPositionByOrigin(at, 'center', 'center')
    else if (at !== null) o.setPositionByOrigin({ x: this.width / 2, y: this.height / 2 }, 'center', 'center')
    this.canvas.add(o); o.setCoords()
    if (select) this.canvas.setActiveObject(o)
    this.commit()
    return o
  }
  get unit() { return Math.min(this.width, this.height) }
  async addText(o = {}, at) {
    const { size = .06, ...rest } = o
    const props = { fontFamily: 'Figtree', fontSize: Math.round(this.unit * size), fill: '#14241F', strokeWidth: 0, lineHeight: 1.15, ...rest }
    await ensureFonts({ objects: [props] })
    return this.add(new Textbox(o.text || 'Your text', { width: Math.min(this.width * .7, this.unit * .8), textAlign: 'center', ...props }), at)
  }
  async addCombo(items) {
    const u = this.unit * .07
    await ensureFonts({ objects: items })
    const objs = items.map(({ y, fontSize, ...i }) => new Textbox(i.text, { fill: '#14241F', strokeWidth: 0, textAlign: 'center', ...i, id: uid(), width: this.unit * .75, left: this.width / 2 - this.unit * .375, top: this.height / 2 - u + y * u, fontSize: fontSize * u }))
    this.canvas.add(...objs)
    this.canvas.setActiveObject(new ActiveSelection(objs, { canvas: this.canvas }))
    this.commit()
  }
  addShape(name, fill = '#FF5A36', at) {
    const s = this.unit * .3 / 100
    this.add(new Path(SHAPES[name] || GRAPHICS[name], { name, fill, scaleX: s, scaleY: s, strokeWidth: 0, strokeUniform: true }), at)
  }
  addLine(kind, at) {
    const L = this.unit * .4, w = Math.max(3, this.unit * .006), h = w * 4
    const d = `M0 0L${L} 0` + (kind.includes('arrow') ? `M${L - h} ${-h}L${L} 0L${L - h} ${h}` : '') + (kind === 'arrow2' ? `M${h} ${-h}L0 0L${h} ${h}` : '')
    this.add(new Path(d, { name: 'Line', fill: '', stroke: '#14241F', strokeWidth: w, strokeUniform: true, strokeLineCap: 'round', strokeLineJoin: 'round', strokeDashArray: kind === 'dash' ? [w * 3, w * 3] : null }), at)
  }
  addFrame(shape, at) { const s = this.unit * .45 / 100; this.add(new Path(FRAMES[shape], { fill: '#C9D3CD', scaleX: s, scaleY: s, strokeWidth: 0, meta: { kind: 'frame', shape } }), at) }
  addGrid(cells) {
    const g = this.unit * .012, W = this.width - g, H = this.height - g
    const objs = cells.map(([x, y, w, h]) => new Path(FRAMES.Rectangle, { id: uid(), left: g + x * W, top: g + y * H, scaleX: (w * W - g) / 100, scaleY: (h * H - g) / 100, fill: '#C9D3CD', strokeWidth: 0, meta: { kind: 'frame', shape: 'Rectangle' } }))
    this.canvas.add(...objs); this.commit()
  }
  addWidget(meta) { const g = buildWidget(meta), s = this.unit * (meta.kind === 'qr' ? .3 : .65) / g.width; g.set({ scaleX: s, scaleY: s }); this.add(g) }
  updateWidget(o, meta) {
    const g = buildWidget({ ...o.meta, ...meta }), i = this.canvas.getObjects().indexOf(o)
    g.set({ id: o.id, scaleX: o.scaleX, scaleY: o.scaleY, angle: o.angle, opacity: o.opacity, anim: o.anim, animDelay: o.animDelay, motion: o.motion, left: o.left, top: o.top })
    this.swap(o, g, i)
  }
  swap(old, next, i = this.canvas.getObjects().indexOf(old)) {
    const c = this.canvas
    c.discardActiveObject(); c.remove(old); c.insertAt(i, next); next.setCoords(); c.setActiveObject(next); this.commit()
  }
  async addMedia(u, at) {
    const target = this.active
    if (u.type.startsWith('audio/')) { this.audio = { url: u.url, name: u.name, volume: .8 }; return this.push() }
    if (u.type.startsWith('video/')) {
      const el = await loadVideo(u.url), first = !this.clips.length, now = this.timeline ? this.time : 0, old = this.page.duration || 5
      const v = new VideoClip(el, { objectCaching: false, name: u.name, clipStart: first || now > old - SHORTEST ? 0 : now, clipIn: 0, clipOut: el.duration, clipSpeed: 1 })
      v.scale(Math.min(this.width * .8 / v.width, this.height * .8 / v.height))
      this.gesture = true
      if (!this.add(v, at)) return this.endGesture()
      return this.clipsDone(first && old === 5 ? el.duration : v)
    }
    if (!at && target?.meta?.kind === 'frame') return this.fill(target, u.url)
    if (at) { const f = [...this.canvas.getObjects()].reverse().find(o => o.meta?.kind === 'frame' && o.containsPoint(at)); if (f) return this.fill(f, u.url) }
    if (u.type === 'image/svg+xml') {
      const { objects, options } = await loadSVGFromURL(u.url), g = util.groupSVGElements(objects.filter(Boolean), options)
      if (g.width) { g.scale(this.unit * .4 / Math.max(g.width, g.height)); return this.add(g, at) }
    }
    const img = await FabricImage.fromURL(u.url)
    if (!img.width) throw new Error('This image could not be read.')
    img.set({ name: u.name, strokeWidth: 0 }); img.scale(Math.min(1, this.width * .7 / img.width, this.height * .7 / img.height))
    this.add(img, at)
  }
  async fill(frame, url) { const next = await fillFrame(frame, url); if (frame.adjust) applyAdjust(next, frame.adjust); this.swap(frame, next) }
  /* A changed file of the same picture, such as one with its background removed. Its place, crop and look stay. */
  async replaceSource(o, url) {
    const el = o._originalElement || o.getElement(), next = await FabricImage.fromURL(url), k = next.width / (el.naturalWidth || el.width)
    const p = Object.fromEntries(['id', 'name', 'left', 'top', 'angle', 'flipX', 'flipY', 'opacity', 'meta', 'link', 'anim', 'animDelay', 'motion', 'deco'].map(n => [n, o[n]]))
    if (o.clipPath) { p.clipPath = await o.clipPath.clone(); p.clipPath.set({ scaleX: o.clipPath.scaleX * k, scaleY: o.clipPath.scaleY * k }) }
    next.set({ ...p, strokeWidth: 0, cropX: o.cropX * k, cropY: o.cropY * k, width: o.width * k, height: o.height * k, scaleX: o.scaleX / k, scaleY: o.scaleY / k })
    if (o.adjust) applyAdjust(next, o.adjust)
    if (this.canvas.getObjects().includes(o)) this.swap(o, next)
  }
  /* A different picture in the same place. It covers the same area and takes on the look and movement. */
  async replacePicture(o, url) {
    if (o.meta?.kind === 'frame') return this.fill(o, url)
    const w = o.getScaledWidth(), h = o.getScaledHeight(), next = await FabricImage.fromURL(url)
    if (!next.width) throw new Error('This image could not be read.')
    const s = Math.max(w / next.width, h / next.height), cw = w / s, ch = h / s
    next.set({ ...Object.fromEntries(['id', 'left', 'top', 'angle', 'flipX', 'flipY', 'opacity', 'link', 'anim', 'animDelay', 'motion', 'deco'].map(n => [n, o[n]])), strokeWidth: 0, cropX: (next.width - cw) / 2, cropY: (next.height - ch) / 2, width: cw, height: ch, scaleX: s, scaleY: s })
    if (o.adjust) applyAdjust(next, o.adjust)
    if (this.canvas.getObjects().includes(o)) this.swap(o, next)
  }

  async replaceWithPieces(o, pieces, k, backdrop) {
    const c = this.canvas, i = c.getObjects().indexOf(o)
    if (i < 0) return
    const m = o.calcTransformMatrix(), base = { angle: o.angle, flipX: o.flipX, flipY: o.flipY, opacity: o.opacity, strokeWidth: 0 }
    const place = (x, cx, cy) => { x.setPositionByOrigin(new Point(cx, cy).transform(m), 'center', 'center'); return x }
    const imgs = await Promise.all(pieces.map(async p => { const x = await FabricImage.fromURL(p.up.url); x.set({ ...base, id: uid(), name: p.name, scaleX: o.scaleX * k, scaleY: o.scaleY * k }); if (o.adjust) applyAdjust(x, o.adjust); return place(x, p.cx, p.cy) }))
    const back = place(new Rect({ ...base, id: uid(), name: 'Backdrop', width: o.width, height: o.height, scaleX: o.scaleX, scaleY: o.scaleY, fill: backdrop }), 0, 0)
    c.discardActiveObject(); c.remove(o); c.insertAt(i, back, ...imgs); imgs.forEach(x => x.setCoords()); back.setCoords()
    c.requestRenderAll(); this.commit()
  }

  /* ---- changing ---- */
  set(props, now) {
    for (const o of this.selected) {
      if (isText(o) && o.isEditing && o.selectionStart !== o.selectionEnd && o.selectionEnd - o.selectionStart < o._text.length && Object.keys(props).every(k => ['fill', 'fontFamily', 'fontWeight', 'fontStyle', 'underline', 'linethrough', 'fontSize'].includes(k))) o.setSelectionStyles(props)
      else { if (isText(o)) bare(o, Object.keys(props)); o.set(props); if (isText(o)) o.initDimensions() }
      o.dirty = true; o.setCoords()
    }
    now ? this.commit() : this.commitSoon()
    if ('fontWeight' in props || 'fontStyle' in props || 'fontFamily' in props) this.refont(props)
  }
  /* A new style of a font may still be on its way. Measure and draw again once it is here. */
  async refont(props) {
    const os = this.selected.filter(isText)
    await ensureFonts({ objects: os.map(o => ({ fontFamily: o.fontFamily, fontWeight: o.fontWeight, fontStyle: o.fontStyle, text: o.text, ...props })) })
    if (this.dead) return
    os.forEach(o => { o.initDimensions(); o.dirty = true; o.setCoords() }); this.canvas.requestRenderAll()
  }
  async setFont(fontFamily, fontWeight) {
    const p = { fontFamily, ...(fontWeight && { fontWeight }) }
    await ensureFonts({ objects: this.selected.filter(isText).map(o => ({ fontWeight: o.fontWeight, fontStyle: o.fontStyle, text: o.text, ...p })) }); this.set(p, true)
  }
  /* Puts a mark or number in front of each line, or takes it away again. */
  list(mark) {
    for (const o of this.selected.filter(isText)) {
      const had = listOf(o.text), bare = o.text.split('\n').map(l => l.replace(MARK, '')), off = !mark || had === mark
      o.set({ text: bare.map((l, i) => (off ? l : `${mark === '1.' ? i + 1 + '.' : mark} ${l}`)).join('\n'), ...(!off && o.textAlign === 'center' && { textAlign: 'left' }) }); o.initDimensions(); o.dirty = true; o.setCoords()
    }
    this.commit()
  }
  /* Copy style: remembers how an item looks, then gives that look to the next item chosen. */
  copyStyle() {
    if (this.look) this.look = null
    else {
      const o = this.active, words = isText(o), pic = isImage(o), get = ks => Object.fromEntries(ks.map(k => [k, o[k]]))
      this.look = { from: o, words, pic, adjust: o.adjust, deco: o.deco, props: { ...get(['opacity', 'fill', 'stroke', 'strokeWidth', 'strokeDashArray', 'strokeLineCap']), ...(words && { ...get(['fontFamily', 'fontWeight', 'fontStyle', 'underline', 'linethrough', 'charSpacing', 'lineHeight', 'textAlign', 'caps', 'textBackgroundColor', 'paintFirst', 'shadow', 'effect']), fontSize: o.fontSize * o.scaleY }) } }
    }
    this.canvas.defaultCursor = this.canvas.hoverCursor = this.look ? 'copy' : null; this.canvas.defaultCursor ||= 'default'; this.canvas.hoverCursor ||= 'move'
    this.emit()
  }
  async pasteStyle() {
    const l = this.look, o = this.active
    if (!l || !o || o === l.from || o.locked) return
    this.copyStyle()
    if (l.pic && isImage(o)) { applyAdjust(o, { ...l.adjust }); o.set({ deco: structuredClone(l.deco), opacity: l.props.opacity }); this.canvas.requestRenderAll(); return this.commit() }
    if (isText(o) !== l.words || l.pic || isImage(o) || o instanceof Group || o instanceof VideoClip) { o.set({ opacity: l.props.opacity }); o.dirty = true; return this.commit() }
    const p = { ...l.props }
    if (l.words) { p.fontSize /= o.scaleY; p.effect &&= { ...p.effect }; p.shadow &&= new Shadow(p.shadow.toObject()); await ensureFonts({ objects: [{ ...p, text: o.text }] }); if (o.styles) o.styles = {} } else if (strokeOnly(o)) delete p.fill
    if (p.fill?.colorStops) p.fill = new Gradient(p.fill.toObject())
    o.set(p); if (l.words) o.initDimensions()
    o.dirty = true; o.setCoords(); this.canvas.requestRenderAll(); this.commit()
  }
  setFill(v) { this.set({ fill: v?.a ? new Gradient(linear(v.a, v.b, v.angle)) : v }) }
  recolor(from, to) {
    const go = o => { if (o.getObjects) o.getObjects().forEach(go); if (o.fill === from) o.set('fill', to); if (o.stroke === from) o.set('stroke', to); o.dirty = true }
    this.selected.forEach(go); this.commitSoon()
  }
  effect(name, k = {}) {
    for (const o of this.selected.filter(isText)) {
      settle(o)
      const dim = n => n === 'shadow' || n === 'lift', color = k.color || (dim(name) === dim(o.effect?.name) && effectColour(o)) || (dim(name) ? '#000000' : '#FF5A36'), amt = k.amount ?? o.effect?.amount ?? .5, s = o.fontSize
      const orig = ['neon', 'hollow'].includes(o.effect?.name) ? o.effect.fill ?? o.fill : o.fill, own = Object.fromEntries(['round', 'alpha'].map(n => [n, k[n] ?? o.effect?.[n]]).filter(x => x[1] !== undefined))
      const p = { shadow: null, stroke: null, strokeWidth: 0, textBackgroundColor: '', fill: orig, paintFirst: 'fill' }
      const sh = (x, y, blur, c) => new Shadow({ offsetX: x, offsetY: y, blur, color: c })
      if (name === 'shadow') p.shadow = sh(s * .1 * amt, s * .1 * amt, s * .08, faint(color, .45))
      if (name === 'lift') p.shadow = sh(0, 0, s * .5 * amt, faint(color, .6))
      if (name === 'echo') p.shadow = sh(s * .16 * amt, s * .16 * amt, 0, color)
      if (name === 'neon') Object.assign(p, { shadow: sh(0, 0, s * .8 * amt, color), stroke: color, strokeWidth: s * .02, fill: '#FFFFFF' })
      if (name === 'hollow') Object.assign(p, { fill: 'rgba(0,0,0,0)', stroke: color, strokeWidth: Math.max(1, s * .06 * amt) })
      if (name === 'outline') Object.assign(p, { stroke: color, strokeWidth: s * .2 * amt, paintFirst: 'stroke' })
      if (name === 'splice') Object.assign(p, { stroke: o.effect?.name === 'splice' && o.stroke || (typeof orig === 'string' ? orig : '#14241F'), strokeWidth: Math.max(1, s * .03) })
      if (name === 'highlight') p.textBackgroundColor = color
      o.set({ ...p, effect: name ? { name, color, amount: amt, fill: orig, ...own } : null }); o.dirty = true
    }
    this.commitSoon()
  }
  /* Curved text needs a different fabric class, because a wrapping text box cannot follow a path. */
  curve(v) {
    const o = this.active, common = o.toObject(CUSTOM), { type: _, path: __, width, height: ___, minWidth: ____, splitByGrapheme: _____, ...rest } = common
    let next
    if (!v) next = new Textbox(o.text, { ...rest, meta: undefined, width: Math.max(width, this.unit * .3) })
    else {
      const flat = new IText(o.text.replace(/\n/g, ' '), rest), L = flat.width * 1.08, a = Math.abs(v) / 100 * Math.PI * 1.7, r = L / a, h = a / 2
      const x = r * Math.sin(Math.min(h, Math.PI - .01)), y = r * Math.cos(h), up = v > 0
      const path = new Path(`M${-x} ${up ? -y : y}A${r} ${r} 0 ${a > Math.PI ? 1 : 0} ${up ? 1 : 0} ${x} ${up ? -y : y}`, { fill: '', stroke: '', visible: false })
      next = new IText(flat.text, { ...rest, path, meta: { kind: 'curve', value: v } })
    }
    const center = o.getCenterPoint()
    next.set({ shadow: o.shadow, fill: o.fill }); next.setPositionByOrigin(center, 'center', 'center')
    this.swap(o, next)
  }
  adjust(patch, replace) {
    const tidyUp = a => Object.fromEntries(Object.entries(a).filter(([k, v]) => v !== undefined && (v !== 0 || k === 'power')))
    for (const o of this.selected.filter(isImage)) applyAdjust(o, tidyUp(replace ? patch : { ...o.adjust, ...patch }))
    this.commitSoon()
  }
  /* Border, corners and shadow of a photo or clip. An empty part is taken off again. */
  deco(patch, now) {
    for (const o of this.selected.filter(o => o instanceof FabricImage)) { const d = { ...o.deco, ...patch }; for (const k of Object.keys(d)) if (!d[k]) delete d[k]; o.deco = Object.keys(d).length ? d : null; o.dirty = true }
    now ? this.commit() : this.commitSoon()
  }
  /* ---- movement ---- */
  animate(anim) { this.set({ anim, ...(!anim && { animDelay: 0 }) }, true); this.preview(this.selected) }
  motion(patch, now) {
    for (const o of this.selected) { const m = { ...o.motion, ...patch }; for (const k of Object.keys(m)) if (!m[k]) delete m[k]; o.motion = Object.keys(m).length ? m : null }
    now ? this.commit() : this.commitSoon()
  }
  /* Plays the movement of some items right on the page, then puts everything back. */
  preview(os) {
    if (this.showing) { cancelAnimationFrame(this.showing.raf); this.showing.list.forEach(x => x.stop()); this.showing = null; if (!os && !this.dead) this.canvas.requestRenderAll() }
    const all = this.canvas.getObjects(), set = os?.filter(o => all.includes(o) && moves(o))
    if (!set?.length || this.busy) return
    const first = Math.min(...set.map(o => (o.motion?.click ? 0 : (o.clipStart || 0) + (o.animDelay || 0)))), t0 = performance.now(), run = this.showing = { list: [] }
    let T = 1
    run.list = set.map(o => moving(o, all.indexOf(o), this, m => { const way = m.way || 'in'; return { t: (performance.now() - t0) / 1000 + (m.click ? 0 : first), T, start: m.click ? 0 : undefined, ends: way !== 'in' } }))
    T = Math.min(8, Math.max(...run.list.map(x => { const n = x.seconds(), w = x.m.way || 'in'; return x.m.delay + (x.m.path ? (x.m.len || 1.5) / (x.m.speed || 1) : 0) + (w === 'both' ? n * 2 + .6 : n + (w === 'out' ? .4 : .2)) + (x.m.extra || ['pulse', 'float'].includes(x.m.anim) ? 1.8 : 0) + (['photoFlow', 'photoZoom', 'breathe'].includes(x.m.anim) ? 1.6 : 0) })))
    const step = () => { if (this.showing !== run) return; if (this.dead || (performance.now() - t0) / 1000 > T - first + .15 || this.canvas._currentTransform) return this.preview(); this.canvas.requestRenderAll(); run.raf = requestAnimationFrame(step) }
    step()
  }
  /* The next drag of the selected item becomes the path it moves along. */
  record(on) { const o = this.active; this.preview(); this.recording = on ? { o, left: o.left, top: o.top } : null; this.emit() }
  recorded() {
    const { o, left, top, path } = this.recording, end = path.at(-1)[2], keep = Math.ceil(path.length / 48)
    this.recording = null; o.set({ left, top }); o.setCoords()
    if (Math.max(...path.map(p => Math.hypot(p[0], p[1]))) < 5) return this.emit()
    o.motion = { ...o.motion, path: path.filter((p, i) => i % keep === 0 || i === path.length - 1).map(([x, y, t]) => [x, y, Math.round(t * 1000) / 1000]), len: Math.round(Math.max(.4, end) * 10) / 10 }
    this.commit(); setTimeout(() => this.dead || this.preview([o]), 60) // once the drag is over
  }
  resizeTo(k, v, both) { const o = this.active, was = [o.scaleX, o.scaleY]; if (k === 'w') o instanceof Textbox ? o.set('width', v / o.scaleX) : o.scaleX *= v / o.getScaledWidth(); else o.scaleY *= v / o.getScaledHeight(); if (both && !(o instanceof Textbox)) k === 'w' ? o.scaleY *= o.scaleX / was[0] : o.scaleX *= o.scaleY / was[1]; o.setCoords(); this.commitSoon() }
  rotate(a) { this.active.rotate(a); this.active.setCoords(); this.commitSoon() }
  background(v) {
    this.canvas.backgroundColor = v?.a ? pageGradient(v.a, v.b, v.angle, this.width, this.height) : v
    this.commitSoon()
  }
  async backgroundImage(url) {
    if (!url) { this.canvas.backgroundImage = undefined; this.canvas.requestRenderAll(); return this.commit() }
    const img = await FabricImage.fromURL(url), s = Math.max(this.width / img.width, this.height / img.height)
    img.set({ scaleX: s, scaleY: s, left: (this.width - img.width * s) / 2, top: (this.height - img.height * s) / 2, strokeWidth: 0 })
    this.canvas.backgroundImage = img; this.canvas.requestRenderAll(); this.commit()
  }
  toggleLock(o = this.active) { for (const x of o instanceof ActiveSelection ? o.getObjects() : [o]) { const v = !x.locked; x.set({ locked: v, ...LOCK(v) }) } this.canvas.requestRenderAll(); this.commit() }
  toggleVisible(o) { o.visible = !o.visible; if (!o.visible && this.active === o) this.canvas.discardActiveObject(); this.canvas.requestRenderAll(); this.commit() }
  order(way) {
    const c = this.canvas, os = this.selected.slice().sort((a, b) => c.getObjects().indexOf(a) - c.getObjects().indexOf(b))
    if (way === 'front') os.forEach(o => c.bringObjectToFront(o))
    if (way === 'back') os.reverse().forEach(o => c.sendObjectToBack(o))
    if (way === 'up') os.reverse().forEach(o => c.bringObjectForward(o))
    if (way === 'down') os.forEach(o => c.sendObjectBackwards(o))
    this.commit()
  }
  moveLayer(o, i) { this.canvas.moveObjectTo(o, i); this.commit() }
  align(how) {
    const c = this.canvas, os = this.selected
    if (!os.length) return
    c.discardActiveObject() // coordinates must be in page space, not relative to the selection
    const rs = os.map(o => o.getBoundingRect())
    const many = os.length > 1
    const L = many ? Math.min(...rs.map(r => r.left)) : 0, T = many ? Math.min(...rs.map(r => r.top)) : 0
    const Rr = many ? Math.max(...rs.map(r => r.left + r.width)) : this.width, Bb = many ? Math.max(...rs.map(r => r.top + r.height)) : this.height
    os.forEach((o, i) => {
      const r = rs[i]
      if (how === 'left') o.left += L - r.left
      if (how === 'right') o.left += Rr - r.left - r.width
      if (how === 'center') o.left += (L + Rr) / 2 - r.left - r.width / 2
      if (how === 'top') o.top += T - r.top
      if (how === 'bottom') o.top += Bb - r.top - r.height
      if (how === 'middle') o.top += (T + Bb) / 2 - r.top - r.height / 2
    })
    if ((how === 'spaceX' || how === 'spaceY') && os.length > 2) {
      const [k, s, a, b] = how === 'spaceX' ? ['left', 'width', L, Rr] : ['top', 'height', T, Bb]
      const list = os.map((o, i) => ({ o, r: rs[i] })).sort((x, y) => x.r[k] - y.r[k])
      const gap = (b - a - list.reduce((n, x) => n + x.r[s], 0)) / (list.length - 1)
      let p = a
      for (const { o, r } of list) { o[k] += p - r[k]; p += r[s] + gap }
    }
    os.forEach(o => o.setCoords())
    c.setActiveObject(many ? new ActiveSelection(os, { canvas: c }) : os[0])
    c.requestRenderAll(); this.commit()
  }
  group() { const c = this.canvas, s = this.active; if (!(s instanceof ActiveSelection)) return; const os = c.getObjects().filter(o => s.getObjects().includes(o)); c.discardActiveObject(); c.remove(...os); const g = new Group(os, { id: uid() }); c.add(g); c.setActiveObject(g); this.commit() }
  ungroup() { const c = this.canvas, g = this.active; if (!(g instanceof Group) || g instanceof ActiveSelection || g.meta) return; const os = g.removeAll(); c.remove(g); os.forEach(o => { o.id = uid() }); c.add(...os); c.setActiveObject(new ActiveSelection(os, { canvas: c })); this.commit() }
  remove() { const c = this.canvas, os = this.selected.filter(o => !o.locked); if (!os.length) return; c.discardActiveObject(); c.remove(...os); this.commit() }
  selectAll() { const c = this.canvas, os = c.getObjects().filter(o => o.visible && !o.locked); c.discardActiveObject(); if (os.length) c.setActiveObject(os.length > 1 ? new ActiveSelection(os, { canvas: c }) : os[0]); c.requestRenderAll() }
  async copy() { if (this.active) this.clip = await this.active.clone(CUSTOM) }
  async paste(shift = this.unit * .03) {
    if (!this.clip || this.busy) return
    const c = this.canvas, n = await this.clip.clone(CUSTOM)
    c.discardActiveObject()
    n.set({ left: n.left + shift, top: n.top + shift })
    if (n instanceof ActiveSelection) { const os = n.removeAll(); os.forEach(o => { o.id = uid() }); c.add(...os); c.setActiveObject(new ActiveSelection(os, { canvas: c })) } else { n.id = uid(); c.add(n); c.setActiveObject(n) }
    this.clip.set({ left: this.clip.left + shift, top: this.clip.top + shift })
    this.commit()
  }
  async duplicate() { const keep = this.clip; await this.copy(); await this.paste(); this.clip = keep }
  nudge(x, y) { const o = this.active; if (!o || o.lockMovementX) return; o.set({ left: o.left + x, top: o.top + y }); o.setCoords(); this.commitSoon() }

  /* ---- video clips ---- */
  get clips() { return this.canvas.getObjects().filter(o => o instanceof VideoClip) }
  get length() { return this.page.duration || 5 }
  spanOf(o) { return { id: o.id, ...span(o, o.getElement().duration, this.length) } }
  /* With the timeline open the page shows one moment. With it closed every clip is visible, so all can be arranged. */
  cueAll() {
    for (const o of this.clips) {
      const v = o.getElement()
      v.onseeked ||= () => { if (!this.dead) this.canvas.requestRenderAll() }
      cue(o, this.timeline ? this.time : null, this.length, this.playing); o.evented = !o.gone
    }
  }
  /* Browsers allow only so many video players, so clips that have left the page give theirs back. */
  sweep() {
    const used = new Set()
    walk(this.canvas.getObjects(), o => { if (o instanceof VideoClip) used.add(o.getElement()) })
    for (const v of this.players) if (!used.has(v)) { this.players.delete(v); freeVideo(v) }
  }
  showTimeline(on) { if (this.timeline === on) return; if (!on) this.pause(); this.timeline = on; this.canvas.requestRenderAll() }
  seek(t) { this.time = Math.min(this.length, Math.max(0, t)); if (this.playing) this.from = performance.now() - this.time * 1000; this.canvas.requestRenderAll(); this.onTime?.() }
  play() {
    if (this.playing || this.busy) return
    if (this.time >= this.length - .05) this.time = 0
    this.preview()
    this.acting = this.canvas.getObjects().filter(moves).map((o, i) => moving(o, i, this, () => (this.canvas._currentTransform?.target === o || o.isEditing ? null : { t: this.time, T: this.length }), o instanceof VideoClip))
    this.playing = true; this.from = performance.now() - this.time * 1000
    const step = () => {
      if (!this.playing || this.dead) return
      this.time = Math.min(this.length, (performance.now() - this.from) / 1000)
      if (this.time >= this.length) return this.pause()
      this.canvas.requestRenderAll(); this.onTime?.(); this.ticker = requestAnimationFrame(step)
    }
    step(); this.emit()
  }
  pause() { if (!this.playing) return; this.playing = false; this.acting?.forEach(x => x.stop()); this.acting = null; cancelAnimationFrame(this.ticker); this.canvas.requestRenderAll(); this.onTime?.(); this.emit() }
  clipProps(o) { return fixed(o, o.getElement().duration, this.length) }
  /* Changes timing while a handle is being dragged. Finish with clipsDone, so it all counts as one undo step. */
  setClip(o, props) { o.set(props); this.dirty = true; this.gesture = true; if (this.others().length) this.stream(100); this.canvas.requestRenderAll(); this.emit() }
  /* `need` is a clip that must fit on the page, or an exact page length. */
  clipsDone(need) {
    this.gesture = true; this.commit()
    const len = typeof need === 'number' ? need : need ? Math.max(this.length, this.spanOf(need).end) : this.length, duration = Math.min(LONGEST, Math.max(.5, Math.round(len * 1000) / 1000))
    if (duration !== this.length) { this.pages = this.pages.map((p, i) => (i === this.index ? { ...p, duration } : p)); this.push(true) }
    this.endGesture(); this.canvas.requestRenderAll()
  }
  setSpeed(o, clipSpeed) { this.setClip(o, { ...this.clipProps(o), clipSpeed }); this.clipsDone(o) }
  /* The clip a cut would apply to: the selected one if it is showing, otherwise the topmost one showing. */
  get cuttable() {
    const ok = o => !o.locked && !!cutAt(this.clipProps(o), this.time), a = this.active
    return a instanceof VideoClip && ok(a) ? a : this.clips.filter(ok).at(-1)
  }
  async splitClip() {
    const o = this.cuttable
    if (!o || this.busy || this.cutting) return
    this.cutting = true; this.pause(); this.flush()
    try {
      const [a, b] = cutAt(this.clipProps(o), this.time), n = await o.clone(CUSTOM)
      if (!this.canvas.getObjects().includes(o)) return // someone else removed it meanwhile
      o.set(a); n.set({ ...b, id: uid() })
      this.canvas.discardActiveObject(); this.canvas.insertAt(this.canvas.getObjects().indexOf(o) + 1, n); n.setCoords(); this.canvas.setActiveObject(n)
      this.commit()
    } finally { this.cutting = false }
  }
  get clipGaps() { return gaps(this.clips.map(o => this.spanOf(o))) }
  closeGaps() {
    const g = this.clipGaps
    for (const o of this.clips) if (!o.locked && !this.spanOf(o).loops) o.set({ clipStart: g.starts.get(o.id) })
    this.clipsDone(this.clips.length ? Math.max(...this.clips.map(o => this.spanOf(o)).filter(c => !c.loops).map(c => c.end), .5) : undefined)
  }

  /* ---- pages ---- */
  async goto(i) { if (i === this.index || i < 0 || i >= this.pages.length || this.busy) return; this.flush(); this.index = i; await this.load() }
  async addPage(p = { duration: 5, transition: 'none', notes: '', json: { background: '#FFFFFF', objects: [] } }) {
    if (this.busy) return
    this.flush(); this.pages = this.pages.toSpliced(this.index + 1, 0, { ...p, id: uid() }); this.index++; await this.load(); this.push()
  }
  /* Change the list of pages in one undoable step. */
  async editPages(fn, at) {
    if (this.busy) return
    this.flush()
    const cur = this.page.id, next = fn(this.pages)
    if (!next.length) return
    this.pages = next
    const i = next.findIndex(p => p.id === (at ?? cur))
    this.index = i < 0 ? Math.min(this.index, next.length - 1) : i
    await this.load(); this.push()
  }
  addPages(pages) { const made = pages.map(p => ({ ...structuredClone(p), id: uid() })); return this.editPages(l => l.toSpliced(this.index + 1, 0, ...made), made[0].id) }
  duplicatePage() { this.flush(); return this.addPage(this.page) }
  async deletePage(i = this.index) { if (this.pages.length < 2 || this.busy) return; this.flush(); this.pages = this.pages.toSpliced(i, 1); if (i < this.index || this.index >= this.pages.length) this.index--; await this.load(); this.push() }
  movePage(from, to) { if (to < 0 || to >= this.pages.length || this.busy) return; this.flush(); const cur = this.page.id, p = this.pages.slice(); p.splice(to, 0, ...p.splice(from, 1)); this.pages = p; this.index = p.findIndex(x => x.id === cur); this.push() }
  setPage(patch, all) { this.flush(); this.pages = this.pages.map((p, i) => (all || i === this.index ? { ...p, ...patch } : p)); this.push() }
  async setPageJson(json) { if (this.busy) return; this.flush(); this.pages = this.pages.map((p, i) => (i === this.index ? { ...p, json } : p)); await this.load(); this.push() }
  /* Gives everything on the page, or in the whole design, a movement that suits it. */
  plan(style, list) {
    const { width: W, height: H } = this, w = o => o.width * (o.scaleX ?? 1), h = o => o.height * (o.scaleY ?? 1)
    return pagePlan(style, list.map(o => ({ kind: /^(Image|VideoClip)$/i.test(o.type) ? 'photo' : /text/i.test(o.type) ? 'text' : 'other', full: w(o) >= W * .98 && h(o) >= H * .98 })))
  }
  animatePage(style, all) {
    const give = (list, put) => this.plan(style, list).forEach(({ extra, ...p }, i) => { const m = { ...list[i].motion }; delete m.extra; if (extra) m.extra = extra; if (!style) { delete m.way; delete m.path; delete m.len; delete m.speed; delete m.click } put(list[i], { ...p, motion: Object.keys(m).length ? m : null }) })
    this.flush()
    const os = this.canvas.getObjects(); give(os, (o, p) => o.set(p)); this.gesture = !!all; this.commit()
    if (all && this.pages.length > 1) { this.pages = this.pages.map((p, i) => { if (i === this.index) return p; const objects = p.json.objects.map(o => ({ ...o })); give(objects, Object.assign); return { ...p, json: { ...p.json, objects } } }); this.push(true) }
    this.endGesture()
    this.preview(os)
  }
  /* The page style in use, if everything still follows one. */
  get pageStyle() { const os = this.canvas.getObjects(); return os.some(moves) ? this.styleNames.find(k => this.plan(k, os).every((p, i) => (os[i].anim || '') === p.anim && (os[i].motion?.extra || undefined) === p.extra)) : '' }
  setAudio(a) { this.audio = a; this.push() }

  /* ---- whole design ---- */
  async resize(w, h) { this.flush(); await this.replaceDoc(resizeDoc(this.doc, w, h)) }
  replaceText(find, to) {
    this.flush()
    let n = 0
    const pages = this.pages.map(p => ({ ...p, json: mapText(p.json, t => t.split(find).join((n += t.split(find).length - 1, to))) }))
    if (n) this.replaceDoc({ ...this.doc, pages })
    return n
  }
  bulk(rows) {
    this.flush()
    const src = this.page
    const made = rows.map(r => ({ ...src, id: uid(), json: mapText(src.json, t => t.replace(/\{\{\s*(.+?)\s*\}\}/g, (m, k) => r[k] ?? m)) }))
    this.replaceDoc({ ...this.doc, pages: this.pages.toSpliced(this.index + 1, 0, ...made) })
  }
  dispose() { this.pause(); this.preview(); this.dead = true; clearTimeout(this.sweeper); freeClips(this.canvas); this.players.forEach(freeVideo); for (const t of [this.timer, this.beat, this.thumbTimer]) clearTimeout(t); const m = maps(this.y); m.pages.unobserveDeep(this.watch); m.board.unobserve(this.watchBoard); this.history.destroy(); this.canvas.dispose() }
}

/* The stored form of a page after our own change `d`, without any changes by others that are not on the canvas yet. */
const advance = (json, d, next) => {
  const m = new Map(json.objects.map(o => [o.id, o]))
  for (const [id, x] of d.objs) if (m.has(id)) m.set(id, patched(m.get(id), x))
  for (const [id, o] of d.add) m.set(id, o)
  for (const id of d.remove) m.delete(id)
  const out = d.outer ? patched(json, d.outer) : { ...json }
  return { ...out, objects: next.objects.map(o => m.get(o.id)).filter(Boolean) }
}

export const mapText = (json, fn) => {
  const go = o => { const n = { ...o }; if (typeof o.text === 'string') { const t = fn(o.text); if (t !== o.text) { n.text = t; n.styles = [] } } if (o.objects) n.objects = o.objects.map(go); return n }
  return { ...json, objects: json.objects.map(go) }
}
export function resizeDoc(doc, w, h) {
  const s = Math.min(w / doc.width, h / doc.height), dx = (w - doc.width * s) / 2, dy = (h - doc.height * s) / 2, sx = w / doc.width, sy = h / doc.height
  return {
    ...doc, width: w, height: h, pages: doc.pages.map(p => {
      const j = { ...p.json }
      j.objects = j.objects.map(o => {
        const X = o.scaleX ?? 1, Y = o.scaleY ?? 1
        // Rectangles that spanned the page keep spanning it.
        if (o.type === 'Rect' && !o.angle && o.width * X >= doc.width * .99) return { ...o, left: (o.left ?? 0) * sx, top: (o.top ?? 0) * sy, scaleX: X * sx, scaleY: Y * sy }
        return { ...o, left: (o.left ?? 0) * s + dx, top: (o.top ?? 0) * s + dy, scaleX: X * s, scaleY: Y * s }
      })
      if (j.backgroundImage) { const b = j.backgroundImage, k = Math.max(w / b.width, h / b.height); j.backgroundImage = { ...b, scaleX: k, scaleY: k, left: (w - b.width * k) / 2, top: (h - b.height * k) / 2 } }
      if (j.background?.coords) { const c = j.background.coords; j.background = { ...j.background, coords: { x1: c.x1 * sx, x2: c.x2 * sx, y1: c.y1 * sy, y2: c.y2 * sy } } }
      return { ...p, json: j }
    })
  }
}
