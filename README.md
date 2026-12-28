# Tessel

A browser design tool: start from a size or template, edit on a canvas, then download, present or share.

```
npm install
npm run dev      # http://localhost:4310
npm test         # server tests, on a throwaway database
npm run build && npm start   # production
```

Needs Node 24 or newer (it uses the built-in SQLite). Everything is stored in `data/`: back that folder up.
Designs and documents are edited live over a WebSocket at `/live/`. Behind a proxy, let it pass WebSocket upgrades and the original `Host` header. Run one copy of the server: open ones are held in its memory.

Set `COOKIE_SECURE=1` when you serve it over HTTPS, `PORT` to change the port, and `DATA_DIR` to move the data.

| Where | What |
|---|---|
| `server/index.js` | Accounts, designs, sharing, uploads, versions, comments |
| `server/live.js`, `src/doc/live.js` | Live editing: server and browser side |
| `src/lib/board.js` | How a page design is stored while several people edit it |
| `src/home` | Dashboard pages, cards and dialogs |
| `src/pages/Doc.jsx`, `src/doc/` | Document editor, its format and starters, and the Word, Markdown and web page output |
| `src/lib/studio.js` | Editor engine: selection, history, pages |
| `src/lib/render.js` | Page drawing, charts, tables, QR codes, animation playback |
| `src/lib/foundry.js` | The Foundry templates. Their pictures are drawn by `scripts/scenes.mjs` into `public/scenes` |
| `src/lib/clips.js` | Timing rules for video clips: trim, split, speed |
| `src/lib/exporters.js` | PNG, JPG, PDF, SVG, GIF, video |
| `src/lib/catalog.js` | Sizes, fonts, graphics, templates |
| `src/pages`, `src/editor` | Interface |

See `FEATURES.md` for what is built and what is not.
# tesswl-canva
