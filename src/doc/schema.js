/* The document format, starter documents, and helpers that need no editor on screen. */
import { Node, mergeAttributes } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { TableKit } from '@tiptap/extension-table'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import TextAlign from '@tiptap/extension-text-align'
import { TextStyle, Color } from '@tiptap/extension-text-style'
import Highlight from '@tiptap/extension-highlight'
import { CharacterCount, Placeholder } from '@tiptap/extensions'

const PageBreak = Node.create({
  name: 'pageBreak', group: 'block', atom: true,
  parseHTML: () => [{ tag: 'div[data-page-break]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-page-break': '', class: 'pagebreak' })]
})
/* `live` turns off the editor's own undo, because live editing brings one that only undoes your own changes. */
export const extensions = (editable, live) => [
  StarterKit.configure({ ...(live && { undoRedo: false }), heading: { levels: [1, 2, 3] }, link: { openOnClick: !editable, autolink: true, defaultProtocol: 'https', HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } } }),
  Image.configure({ allowBase64: false }), TableKit.configure({ table: { resizable: editable } }), TaskList, TaskItem.configure({ nested: true }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }), TextStyle, Color, Highlight.configure({ multicolor: true }), CharacterCount, PageBreak,
  ...(editable ? [Placeholder.configure({ placeholder: ({ node }) => (node.type.name === 'heading' ? 'Heading' : 'Write, or type / to add something') })] : [])
]

export const STYLE = { heading: 'Bricolage Grotesque', body: 'Figtree', size: 17, paper: 'A4' }
const font = (v, d) => (typeof v === 'string' && /^[\w -]{1,60}$/.test(v) ? v : d)
export const cleanStyle = (s = {}) => ({ heading: font(s.heading, STYLE.heading), body: font(s.body, STYLE.body), size: Math.min(24, Math.max(13, Number(s.size) || STYLE.size)), paper: s.paper === 'Letter' ? 'Letter' : 'A4' })
const t = text => ({ type: 'text', text })
const p = text => ({ type: 'paragraph', ...(text && { content: [t(text)] }) })
const h = (level, text) => ({ type: 'heading', attrs: { level }, content: [t(text)] })
const ul = (...items) => ({ type: 'bulletList', content: items.map(x => ({ type: 'listItem', content: [p(x)] })) })
const todo = (...items) => ({ type: 'taskList', content: items.map(x => ({ type: 'taskItem', attrs: { checked: false }, content: [p(x)] })) })
const table = (...rows) => ({ type: 'table', content: rows.map((r, i) => ({ type: 'tableRow', content: r.map(c => ({ type: i ? 'tableCell' : 'tableHeader', content: [p(c)] })) })) })
const make = (content, style) => () => ({ kind: 'doc', content: { type: 'doc', content }, style: { ...STYLE, ...style } })

export const DOCS = [
  { name: 'Blank document', note: 'Start from nothing', make: make([p()]) },
  { name: 'Meeting notes', note: 'Decisions and who does what', make: make([h(1, 'Meeting notes'), p('Date, and who was there'), h(2, 'What we decided'), ul('First decision, and why'), h(2, 'Still open'), ul('A question nobody could answer yet'), h(2, 'Next steps'), todo('Task, person, day', 'Task, person, day')]) },
  { name: 'Project brief', note: 'Goal, limits, dates', make: make([h(1, 'Project name'), p('One sentence on what will be different when this is finished.'), h(2, 'The problem'), p('Who has it, how often, and what they do about it today.'), h(2, 'What we will make'), ul('Included', 'Left out on purpose'), h(2, 'Dates'), table(['Stage', 'Ready by', 'Owner'], ['First version', '', ''], ['Launch', '', '']), h(2, 'How we will know it worked'), p('Pick one number and say what it is now.')], { heading: 'Space Grotesk', body: 'Work Sans' }) },
  { name: 'Report', note: 'Long form, with sections', make: make([h(1, 'Report title'), p('Your name'), h(2, 'Summary'), p('Give the answer first. Someone who stops here should still know what you found.'), h(2, 'What we looked at'), p('Where the information came from and what it cannot tell you.'), h(2, 'What we found'), h(3, 'First finding'), p('State it, then show the evidence.'), h(3, 'Second finding'), p('State it, then show the evidence.'), { type: 'pageBreak' }, h(2, 'What to do next'), ul('Recommendation, and what it would cost')], { heading: 'DM Serif Display', body: 'Lora' }) },
  { name: 'Letter', note: 'Plain and formal', make: make([p('Your address'), p('Date'), p(), p('Dear name,'), p('Say why you are writing in the first sentence.'), p('Add what they need to know, and what you would like them to do.'), p('Kind regards,'), p(), p('Your name')], { heading: 'Lora', body: 'Lora' }) }
]

export const textOf = n => n.text || (n.type === 'hardBreak' ? '\n' : (n.content || []).map(textOf).join(''))
/* A small picture of the first page for the project grid. */
export async function docThumb(doc) {
  const s = { ...STYLE, ...doc.style }, W = 254, H = 360, c = Object.assign(document.createElement('canvas'), { width: W * 2, height: H * 2 }), x = c.getContext('2d')
  await Promise.all([document.fonts.load(`bold 20px "${s.heading}"`), document.fonts.load(`12px "${s.body}"`)]).catch(() => {})
  x.scale(2, 2); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H)
  let y = 30
  const line = (txt, size, font, bold, indent = 0) => {
    x.font = `${bold ? 'bold ' : ''}${size}px "${font}"`; x.fillStyle = '#14241f'
    let cur = ''
    for (const w of txt.split(/\s+/)) { if (cur && x.measureText(cur + ' ' + w).width > W - 44 - indent) { x.fillText(cur, 22 + indent, y); y += size * 1.35; cur = w } else cur = cur ? cur + ' ' + w : w; if (y > H) return }
    if (cur) x.fillText(cur, 22 + indent, y)
    y += size * 1.35
  }
  const go = (n, indent = 0) => {
    if (y > H) return
    if (n.type === 'heading') { y += 5; line(textOf(n), [21, 15, 12][n.attrs.level - 1], s.heading, true, indent) }
    else if (n.type === 'paragraph' || n.type === 'codeBlock') { line(textOf(n), 9, s.body, false, indent); y += 3 }
    else if (n.type === 'image') { x.fillStyle = '#d6e9fb'; x.fillRect(22, y - 6, W - 44, 70); y += 80 }
    else if (n.type === 'tableRow') { x.strokeStyle = '#b9c4be'; const w = (W - 44) / n.content.length; n.content.forEach((q, i) => { x.strokeRect(22 + i * w, y - 9, w, 15); x.font = `8px "${s.body}"`; x.fillStyle = '#14241f'; x.fillText(textOf(q).slice(0, 14), 26 + i * w, y + 1) }); y += 15 }
    else if (n.type === 'listItem' || n.type === 'taskItem') { x.fillStyle = '#ff5a36'; x.fillRect(22 + indent, y - 6, 4, 4); (n.content || []).forEach(k => go(k, indent + 11)) }
    else (n.content || []).forEach(k => go(k, indent))
  }
  doc.content.content.forEach(n => go(n))
  return c.toDataURL('image/jpeg', .85)
}
