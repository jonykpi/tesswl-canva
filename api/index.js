/* The same server, as a Vercel Function. vercel.json sends /api and /live here. */
import { server, stop } from '../server/app.js'

process.on('SIGTERM', stop)
export default server
