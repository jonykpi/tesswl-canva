/* Uploaded files. On your own computer they sit in data/uploads. Online the browser sends them straight to Vercel Blob,
   because a Vercel Function only accepts small requests and keeps no files. Both are read back from /uploads/. */
import { join } from 'node:path'
import { mkdirSync, writeFileSync, unlinkSync } from 'node:fs'

const online = !!process.env.VERCEL
export const MAX_FILE = 200 * 1024 * 1024
export const MAX_USER = Number(process.env.UPLOAD_LIMIT_MB || (online ? 250 : 0)) * 1024 * 1024 // 0 means no limit
export function createFiles(dir) {
  const at = join(dir, 'uploads')
  if (!online) mkdirSync(at, { recursive: true })
  const blob = () => import('@vercel/blob')
  return {
    dir: at, online,
    ticket: async (file, type, size) => (await import('@vercel/blob/client')).generateClientTokenFromReadWriteToken({ pathname: 'uploads/' + file, allowedContentTypes: [type], maximumSizeInBytes: size, addRandomSuffix: false, validUntil: Date.now() + 60 * 60e3 }),
    look: async file => (await blob()).head('uploads/' + file).catch(() => null),
    write: (file, data) => writeFileSync(join(at, file), data),
    remove: async file => { try { if (online) await (await blob()).del('uploads/' + file); else unlinkSync(join(at, file)) } catch (e) { if (online) console.error('Could not delete a file:', e.message) } }
  }
}
