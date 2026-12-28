import { freeClips, walk, VideoClip, renderPage, toStatic, Player } from './render.js'
import { fontCss } from './fonts.js'

const save = (blob, name) => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
const clean = s => s.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'design'
const blobOf = (c, type, q) => new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('That size is too large for this browser. Try a smaller scale.'))), type, q))

/* A shared design may contain hostile strings, so strip anything executable from exported SVG. */
function safeSvg(svg) {
  const d = new DOMParser().parseFromString(svg.replace(/"style="/g, '" style="'), 'image/svg+xml') // Fabric omits this space in curved text
  if (d.querySelector('parsererror')) throw new Error('This page could not be exported as SVG.')
  d.querySelectorAll('script,foreignObject,iframe,animate,set,handler').forEach(n => n.remove())
  d.querySelectorAll('*').forEach(n => [...n.attributes].forEach(a => { if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) n.removeAttribute(a.name) }))
  // Relative upload links would break outside the app.
  d.querySelectorAll('image').forEach(n => { for (const k of ['href', 'xlink:href']) { const v = n.getAttribute(k); if (v?.startsWith('/')) n.setAttribute(k, location.origin + v) } })
  return new XMLSerializer().serializeToString(d)
}

/* pages: array of page indexes. progress: 0..1 callback. signal: AbortSignal. */
/* Puts every picture inside the SVG, so the file still works after it leaves this site. */
const dataUrl = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('A picture could not be read.')); r.readAsDataURL(b) })
async function holdPictures(c) {
  const all = []
  walk([...c.getObjects(), ...(c.backgroundImage ? [c.backgroundImage] : [])], o => { if (o.getSvgSrc) all.push(o) })
  for (const o of all) {
    let url
    if (o instanceof VideoClip || o.filters?.length) { const e = o.getElement(), k = Object.assign(document.createElement('canvas'), { width: e.videoWidth || e.naturalWidth || e.width, height: e.videoHeight || e.naturalHeight || e.height }); k.getContext('2d').drawImage(e, 0, 0); url = k.toDataURL('image/png') }
    else { const r = await fetch(o.getSrc()); if (!r.ok) throw new Error('A picture could not be read.'); url = await dataUrl(await r.blob()) }
    o.getSvgSrc = () => url
  }
}

export async function exportDesign(doc, title, { format, scale = 1, quality = .9, transparent, pages }, progress = () => {}, signal) {
  const list = pages.map(i => doc.pages[i]), name = clean(title)
  const file = (i, ext) => `${name}${list.length > 1 ? ` ${i + 1}` : ''}.${ext}`
  const stop = () => { if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError') }

  if (format === 'png' || format === 'jpg') {
    for (const [i, p] of list.entries()) {
      stop()
      let el = await renderPage(p, doc.width, doc.height, scale, { transparent: transparent && format === 'png' })
      if (format === 'jpg') { // JPG has no transparency, so put white underneath
        const c = Object.assign(document.createElement('canvas'), { width: el.width, height: el.height }), x = c.getContext('2d')
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(el, 0, 0); el = c
      }
      save(await blobOf(el, format === 'png' ? 'image/png' : 'image/jpeg', quality), file(i, format))
      progress((i + 1) / list.length)
      if (list.length > 1) await new Promise(r => setTimeout(r, 250))
    }
  } else if (format === 'svg') {
    for (const [i, p] of list.entries()) {
      const c = await toStatic(p, doc.width, doc.height, true)
      await holdPictures(c)
      save(new Blob([safeSvg(c.toSVG().replace(/<svg[^>]*>/, `$&<style>${await fontCss(c.getObjects())}</style>`))], { type: 'image/svg+xml' }), file(i, 'svg'))
      freeClips(c); c.dispose()
      progress((i + 1) / list.length)
    }
  } else if (format === 'pdf') {
    const { jsPDF } = await import('jspdf')
    const w = doc.width * .75, h = doc.height * .75, orientation = w > h ? 'l' : 'p'
    const pdf = new jsPDF({ unit: 'pt', format: [w, h], orientation, compress: true })
    for (const [i, p] of list.entries()) {
      stop()
      if (i) pdf.addPage([w, h], orientation)
      const el = await renderPage(p, doc.width, doc.height, scale)
      pdf.addImage(el.toDataURL('image/jpeg', quality), 'JPEG', 0, 0, w, h)
      progress((i + 1) / list.length)
    }
    save(pdf.output('blob'), `${name}.pdf`)
  } else if (format === 'gif') {
    const { GIFEncoder, quantize, applyPalette } = await import('gifenc')
    const player = await Player.create(doc, 640, list), gif = GIFEncoder(), fps = 12
    const c = Object.assign(document.createElement('canvas'), { width: player.w, height: player.h }), ctx = c.getContext('2d', { willReadFrequently: true })
    player.still = true
    try {
      let done = 0
      for (let i = 0; i < list.length; i++) {
        player.enter(i)
        for (let f = 0; f < player.pages[i].duration * fps; f++) {
          stop()
          await player.settle(i, f / fps)
          player.draw(ctx, i, f / fps, i - 1)
          const { data } = ctx.getImageData(0, 0, c.width, c.height), pal = quantize(data, 256)
          gif.writeFrame(applyPalette(data, pal), c.width, c.height, { palette: pal, delay: 1000 / fps })
          progress((done += 1 / fps) / player.total)
          if (f % 4 === 0) await new Promise(r => setTimeout(r))
        }
      }
    } finally { player.dispose() }
    gif.finish()
    save(new Blob([gif.bytes()], { type: 'image/gif' }), `${name}.gif`)
  } else if (format === 'video') {
    await recordVideo(doc, list, name, progress, signal)
  }
}

export const videoType = () => ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t))

async function recordVideo(doc, list, name, progress, signal) {
  const type = videoType()
  if (!type) throw new Error('This browser cannot record video. Try a recent version of Chrome.')
  const player = await Player.create(doc, 1920, list)
  const c = Object.assign(document.createElement('canvas'), { width: player.w, height: player.h }), ctx = c.getContext('2d')
  const stream = c.captureStream(30)
  let ac, audio
  try {
    if (doc.audio?.url) {
      audio = new Audio(doc.audio.url)
      audio.loop = true
      ac = new AudioContext()
      const gain = ac.createGain(), out = ac.createMediaStreamDestination()
      gain.gain.value = doc.audio.volume ?? 1
      ac.createMediaElementSource(audio).connect(gain).connect(out)
      stream.addTrack(out.stream.getAudioTracks()[0])
      await audio.play()
    }
    player.enter(0); await player.settle(0, 0)
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 10e6 }), chunks = []
    rec.ondataavailable = e => e.data.size && chunks.push(e.data)
    const stopped = new Promise(r => { rec.onstop = r })
    rec.start(500)
    const t0 = performance.now(), total = player.total
    let last = -1
    // A timer keeps going (slower) if the tab is hidden, where animation frames would stop.
    await new Promise((res, rej) => {
      const id = setInterval(() => {
        if (signal?.aborted) { clearInterval(id); return rej(new DOMException('Cancelled', 'AbortError')) }
        const t = (performance.now() - t0) / 1000
        if (t >= total) { clearInterval(id); return res() }
        let i = 0, s = 0
        while (t >= s + player.pages[i].duration) s += player.pages[i++].duration
        if (i !== last) { player.enter(i); last = i }
        player.draw(ctx, i, t - s, i - 1)
        progress(t / total)
      }, 1000 / 30)
    }).finally(() => rec.stop())
    await stopped
    save(new Blob(chunks, { type: type.split(';')[0] }), `${name}.${type.includes('mp4') ? 'mp4' : 'webm'}`)
  } finally {
    audio?.pause()
    ac?.close()
    player.dispose()
  }
}
