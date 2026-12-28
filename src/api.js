async function call(method, url, body, headers) {
  let r
  try { r = await fetch('/api' + url, { method, headers: headers || (body !== undefined ? { 'Content-Type': 'application/json' } : {}), body: headers ? body : body !== undefined ? JSON.stringify(body) : undefined }) } catch { throw Object.assign(new Error('Could not reach the server. Check that it is running.'), { status: 0 }) }
  const data = await r.json().catch(() => null)
  if (!r.ok) throw Object.assign(new Error(data?.error || 'Something went wrong.'), { status: r.status })
  return data
}
export const api = { get: u => call('GET', u), post: (u, b = {}) => call('POST', u, b), put: (u, b) => call('PUT', u, b), patch: (u, b) => call('PATCH', u, b), del: u => call('DELETE', u) }

/* Very large photos are scaled down first: filters have a texture limit and huge files slow the canvas. */
export async function upload(file) {
  let body = file, type = file.type
  if (/^image\/(png|jpeg|webp)$/.test(type)) {
    const bmp = await createImageBitmap(file).catch(() => { throw new Error(`${file.name} could not be read as an image.`) }), k = 3000 / Math.max(bmp.width, bmp.height)
    if (k < 1) {
      const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) })
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
      if (type === 'image/webp') type = 'image/png'
      body = await new Promise(r => c.toBlob(r, type, .92))
    }
    bmp.close()
  }
  return call('POST', '/uploads', body, { 'Content-Type': type || 'application/octet-stream', 'X-Filename': encodeURIComponent(file.name || 'Upload') })
}
