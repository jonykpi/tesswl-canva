/* Runs the whole app on one computer: npm run dev, or npm start after a build. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import express from 'express'
import { app, errors, server, stop, root } from './app.js'

const port = Number(process.env.PORT || 4310)
if (process.env.API_ONLY) { /* tests only need the API */ } else if (process.argv.includes('--prod')) {
  const dist = join(root, 'dist')
  if (!existsSync(dist)) { console.error('Run "npm run build" first.'); process.exit(1) }
  app.use(express.static(dist))
  app.use((_req, res) => res.sendFile(join(dist, 'index.html')))
} else {
  const { createServer } = await import('vite')
  const vite = await createServer({ root, server: { middlewareMode: true, watch: { ignored: ['**/data/**'] } }, appType: 'spa' })
  app.use(vite.middlewares)
}
app.use(errors)
server.listen(port, () => console.log(`Tessel is running at http://localhost:${port}`))
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => { await stop(); process.exit(0) })
