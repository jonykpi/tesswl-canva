/* The database. On your own computer it is a file in data/. Online it is a Turso database, which speaks the same SQL. */
import { join } from 'node:path'

const TABLES = `
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, pass TEXT NOT NULL, brand TEXT NOT NULL DEFAULT '{}', created INTEGER);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER);
CREATE TABLE IF NOT EXISTS attempts (key TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS folders (id TEXT PRIMARY KEY, user TEXT NOT NULL, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS designs (id TEXT PRIMARY KEY, user TEXT NOT NULL, title TEXT NOT NULL, doc TEXT NOT NULL, thumb TEXT, folder TEXT REFERENCES folders(id) ON DELETE SET NULL,
  starred INTEGER DEFAULT 0, trashed INTEGER DEFAULT 0, rev INTEGER DEFAULT 1, created INTEGER, updated INTEGER);
CREATE TABLE IF NOT EXISTS members (design TEXT NOT NULL REFERENCES designs(id) ON DELETE CASCADE, user TEXT NOT NULL, PRIMARY KEY (design, user));
CREATE TABLE IF NOT EXISTS shares (token TEXT PRIMARY KEY, design TEXT NOT NULL REFERENCES designs(id) ON DELETE CASCADE, role TEXT NOT NULL, UNIQUE (design, role));
CREATE TABLE IF NOT EXISTS versions (id TEXT PRIMARY KEY, design TEXT NOT NULL REFERENCES designs(id) ON DELETE CASCADE, label TEXT, doc TEXT NOT NULL, created INTEGER);
CREATE TABLE IF NOT EXISTS comments (id TEXT PRIMARY KEY, design TEXT NOT NULL REFERENCES designs(id) ON DELETE CASCADE, user TEXT NOT NULL, page TEXT, body TEXT NOT NULL, resolved INTEGER DEFAULT 0, created INTEGER);
CREATE TABLE IF NOT EXISTS uploads (id TEXT PRIMARY KEY, user TEXT NOT NULL, name TEXT, file TEXT NOT NULL, type TEXT NOT NULL, size INTEGER, created INTEGER);
CREATE TABLE IF NOT EXISTS fonts (id TEXT PRIMARY KEY REFERENCES uploads(id) ON DELETE CASCADE, family TEXT NOT NULL, weight TEXT NOT NULL, italic INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS plans (id TEXT PRIMARY KEY, user TEXT NOT NULL, design TEXT REFERENCES designs(id) ON DELETE CASCADE, day TEXT NOT NULL, channel TEXT, caption TEXT);
CREATE TABLE IF NOT EXISTS opens (user TEXT NOT NULL, design TEXT NOT NULL REFERENCES designs(id) ON DELETE CASCADE, at INTEGER, PRIMARY KEY (user, design));
CREATE TABLE IF NOT EXISTS notices (id TEXT PRIMARY KEY, user TEXT NOT NULL, design TEXT NOT NULL REFERENCES designs(id) ON DELETE CASCADE, actor TEXT NOT NULL, kind TEXT NOT NULL, body TEXT, seen INTEGER DEFAULT 0, created INTEGER);
CREATE TABLE IF NOT EXISTS live_state (design TEXT PRIMARY KEY REFERENCES designs(id) ON DELETE CASCADE, epoch TEXT NOT NULL, rev INTEGER NOT NULL, seq INTEGER NOT NULL, state BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS live_rooms (design TEXT NOT NULL REFERENCES designs(id) ON DELETE CASCADE, inst TEXT NOT NULL, at INTEGER NOT NULL, aware TEXT, PRIMARY KEY (design, inst));
CREATE INDEX IF NOT EXISTS designs_user ON designs(user);
CREATE INDEX IF NOT EXISTS members_user ON members(user);
CREATE INDEX IF NOT EXISTS versions_design ON versions(design, created);
CREATE INDEX IF NOT EXISTS comments_design ON comments(design);
CREATE INDEX IF NOT EXISTS uploads_user ON uploads(user);
CREATE INDEX IF NOT EXISTS notices_user ON notices(user)`

/* Marketplace integrations may put a prefix in front of the names. */
const env = end => process.env[end] || Object.entries(process.env).find(([k, v]) => v && k.endsWith('_' + end))?.[1]

export async function openDb(dir) {
  const url = env('TURSO_DATABASE_URL')
  if (!url && process.env.VERCEL) throw new Error('No database is connected. Add a Turso database to this project on Vercel, then redeploy.')
  const { createClient } = await (url ? import('@libsql/client/web') : import('@libsql/client'))
  const c = createClient(url ? { url, authToken: env('TURSO_AUTH_TOKEN') } : { url: 'file:' + join(dir, 'tessel.db').replaceAll('\\', '/') })
  if (!url) for (const p of ['journal_mode = WAL', 'busy_timeout = 5000', 'foreign_keys = ON']) await c.execute('PRAGMA ' + p)
  await c.batch(TABLES.split(';'), 'write')
  const plain = r => r.rows.map(row => Object.fromEntries(r.columns.map((k, i) => [k, row[i]])))
  const run = async (sql, ...args) => ({ changes: (await c.execute({ sql, args })).rowsAffected })
  return {
    run, all: async (sql, ...args) => plain(await c.execute({ sql, args })), one: async (sql, ...args) => plain(await c.execute({ sql, args }))[0],
    /* Several changes that all happen or none do. Returns how many rows each one changed. */
    batch: async list => (await c.batch(list.map(([sql, ...args]) => ({ sql, args })), 'write')).map(r => r.rowsAffected),
    close: () => c.close()
  }
}
