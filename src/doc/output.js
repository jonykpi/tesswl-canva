import { textOf, STYLE } from './schema.js'

const save = (blob, name) => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000) }
const clean = s => s.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'document'
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function toMarkdown(doc) {
  const inline = n => (n.content || []).map(c => {
    if (c.type === 'hardBreak') return '  \n'
    let t = c.text || ''
    const m = Object.fromEntries((c.marks || []).map(x => [x.type, x.attrs || {}]))
    if (m.code) return '`' + t + '`'
    const [, a, core, b] = t.replace(/([\\`*_[\]])/g, '\\$1').match(/^(\s*)([\s\S]*?)(\s*)$/) // Markdown marks must hug the words
    if (!core) return t
    t = core
    if (m.bold) t = `**${t}**`
    if (m.italic) t = `*${t}*`
    if (m.strike) t = `~~${t}~~`
    if (m.link) t = `[${t}](${m.link.href})`
    return a + t + b
  }).join('')
  const pad = (s, by) => s.split('\n').map((l, i) => (i && l ? by + l : l)).join('\n')
  const block = n => {
    const kids = () => (n.content || []).map(block)
    switch (n.type) {
      case 'heading': return '#'.repeat(n.attrs.level) + ' ' + inline(n)
      case 'paragraph': return inline(n)
      case 'bulletList': return kids().map(k => '- ' + pad(k, '  ')).join('\n')
      case 'orderedList': return kids().map((k, i) => `${i + (n.attrs?.start || 1)}. ` + pad(k, '   ')).join('\n')
      case 'taskList': return n.content.map(c => `- [${c.attrs?.checked ? 'x' : ' '}] ` + pad(block(c), '  ')).join('\n')
      case 'listItem': case 'taskItem': return kids().join('\n')
      case 'blockquote': return kids().join('\n\n').split('\n').map(l => '> ' + l).join('\n')
      case 'codeBlock': return '```' + (n.attrs?.language || '') + '\n' + textOf(n) + '\n```'
      case 'image': return `![${n.attrs.alt || ''}](${new URL(n.attrs.src, location.origin)})`
      case 'horizontalRule': case 'pageBreak': return '---'
      case 'table': { const rows = n.content.map(r => '| ' + r.content.map(c => (c.content || []).map(block).join(' ').replace(/\n/g, ' ').replace(/\|/g, '\\|')).join(' | ') + ' |'); rows.splice(1, 0, '|' + ' --- |'.repeat(n.content[0].content.length)); return rows.join('\n') }
      default: return kids().join('\n\n')
    }
  }
  return block(doc.content).replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

async function picture(src) {
  const r = await fetch(src); if (!r.ok) throw new Error('missing')
  const blob = await r.blob(), im = new Image(), url = URL.createObjectURL(blob)
  try {
    im.src = url; await im.decode()
    // Redraw so Word always gets a PNG, whatever the original type was.
    const k = Math.min(1, 1600 / (im.naturalWidth || 800)), c = Object.assign(document.createElement('canvas'), { width: Math.round((im.naturalWidth || 800) * k), height: Math.round((im.naturalHeight || 600) * k) })
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height)
    return { w: c.width, h: c.height, url: c.toDataURL('image/png'), data: new Uint8Array(await (await new Promise(q => c.toBlob(q))).arrayBuffer()) }
  } finally { URL.revokeObjectURL(url) }
}

export async function toWord(doc, title) {
  const D = await import('docx'), s = { ...STYLE, ...doc.style }, lists = []
  let missing = 0
  const hexOf = c => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = c; return /^#/.test(x.fillStyle) ? x.fillStyle.slice(1) : undefined }
  const runs = n => (n.content || []).map(c => {
    if (c.type === 'hardBreak') return new D.TextRun({ break: 1 })
    const m = Object.fromEntries((c.marks || []).map(x => [x.type, x.attrs || {}]))
    const run = new D.TextRun({ text: c.text || '', bold: !!m.bold || undefined, italics: !!m.italic || undefined, strike: !!m.strike || undefined, underline: m.underline || m.link ? {} : undefined, font: m.code ? 'Consolas' : undefined, color: m.link ? 'B8300F' : m.textStyle?.color ? hexOf(m.textStyle.color) : undefined, shading: m.highlight ? { type: 'clear', fill: hexOf(m.highlight.color || '#ffe08a') } : undefined })
    return m.link && /^(https?:|mailto:)/i.test(m.link.href) ? new D.ExternalHyperlink({ link: m.link.href, children: [run] }) : run
  })
  const align = n => ({ left: 'left', center: 'center', right: 'right', justify: 'both' })[n.attrs?.textAlign]
  const blocks = async (nodes, o = {}) => {
    const out = []
    for (const n of nodes || []) {
      if (n.type === 'heading') out.push(new D.Paragraph({ heading: D.HeadingLevel['HEADING_' + n.attrs.level], alignment: align(n), children: runs(n), keepNext: true }))
      else if (n.type === 'paragraph') { out.push(new D.Paragraph({ alignment: align(n), children: [...(o.box !== undefined ? [new D.TextRun(o.box ? '☑ ' : '☐ ')] : []), ...runs(n)], numbering: o.num, indent: o.indent, border: o.border, spacing: { after: o.num || o.tight ? 60 : 160 } })); if (o.num || o.box !== undefined) o = { ...o, num: undefined, box: undefined, indent: { left: 360 * ((o.level || 0) + 1) } } }
      else if (n.type === 'bulletList' || n.type === 'orderedList') {
        const level = o.list === undefined ? 0 : o.level + 1, ref = 'l' + lists.length
        lists.push({ reference: ref, levels: Array.from({ length: 9 }, (_, i) => ({ level: i, format: n.type === 'bulletList' ? 'bullet' : 'decimal', text: n.type === 'bulletList' ? '•' : `%${i + 1}.`, start: n.attrs?.start || 1, alignment: 'left', style: { paragraph: { indent: { left: 360 * (i + 1), hanging: 300 } } } })) })
        for (const li of n.content) out.push(...await blocks(li.content, { list: true, level, num: { reference: ref, level: Math.min(8, level) } }))
      } else if (n.type === 'taskList') { const level = o.list === undefined ? 0 : o.level + 1; for (const li of n.content) out.push(...await blocks(li.content, { list: true, level, box: !!li.attrs?.checked, tight: true, indent: { left: 360 * level } })) }
      else if (n.type === 'blockquote') out.push(...await blocks(n.content, { indent: { left: 400 }, border: { left: { style: 'single', size: 18, color: 'FF5A36', space: 12 } } }))
      else if (n.type === 'codeBlock') textOf(n).split('\n').forEach(l => out.push(new D.Paragraph({ shading: { type: 'clear', fill: 'EEF2EF' }, spacing: { after: 0 }, children: [new D.TextRun({ text: l, font: 'Consolas', size: 20 })] })))
      else if (n.type === 'horizontalRule') out.push(new D.Paragraph({ border: { bottom: { style: 'single', size: 6, color: 'B9C4BE', space: 1 } } }))
      else if (n.type === 'pageBreak') out.push(new D.Paragraph({ children: [new D.PageBreak()] }))
      else if (n.type === 'image') { try { const i = await picture(n.attrs.src), w = Math.min(600, i.w, n.attrs.width || 9999); out.push(new D.Paragraph({ children: [new D.ImageRun({ type: 'png', data: i.data, transformation: { width: w, height: Math.round(i.h * w / i.w) }, altText: { title: n.attrs.alt || 'Picture', description: n.attrs.alt || '', name: 'Picture' } })] })) } catch { missing++ } }
      else if (n.type === 'table') {
        const rows = []
        for (const r of n.content) { const cells = []; for (const c of r.content) cells.push(new D.TableCell({ columnSpan: c.attrs?.colspan || 1, rowSpan: c.attrs?.rowspan || 1, shading: c.type === 'tableHeader' ? { type: 'clear', fill: 'EEF2EF' } : undefined, margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: await blocks(c.content, { tight: true }) })); rows.push(new D.TableRow({ children: cells })) }
        out.push(new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE }, rows }), new D.Paragraph({}))
      }
    }
    return out
  }
  const children = await blocks(doc.content.content), H = (size, before) => ({ run: { font: s.heading, size, bold: true, color: '14241F' }, paragraph: { spacing: { before, after: 120 } } })
  const file = new D.Document({ title, numbering: { config: lists }, styles: { default: { document: { run: { font: s.body, size: Math.round(s.size * 1.35) } }, heading1: H(52, 0), heading2: H(34, 320), heading3: H(27, 240) } }, sections: [{ properties: { page: { size: s.paper === 'Letter' ? { width: 12240, height: 15840 } : { width: 11906, height: 16838 } } }, children }] })
  return { blob: await D.Packer.toBlob(file), missing }
}

export async function toPage(editor, doc, title) {
  const s = { ...STYLE, ...doc.style }, d = new DOMParser().parseFromString(editor.getHTML(), 'text/html')
  let missing = 0
  for (const i of d.querySelectorAll('img')) try { i.src = (await picture(i.getAttribute('src'))).url } catch { missing++; i.remove() } // pictures travel inside the file
  return { missing, blob: new Blob([`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title><style>body{font:${s.size}px/1.6 "${s.body}",sans-serif;color:#14241f;max-width:46em;margin:3em auto;padding:0 1.2em}h1,h2,h3{font-family:"${s.heading}",sans-serif;line-height:1.15}img{max-width:100%}table{border-collapse:collapse;width:100%}td,th{border:1px solid #b9c4be;padding:.4em .7em;text-align:left;vertical-align:top}blockquote{border-left:4px solid #ff5a36;margin-left:0;padding-left:1em}pre{background:#eef2ef;padding:1em;overflow:auto}ul[data-type=taskList]{list-style:none;padding-left:0}ul[data-type=taskList] li{display:flex;gap:.6em}ul[data-type=taskList] p{margin:0}.pagebreak{break-after:page}</style><body>${d.body.innerHTML}</body></html>`], { type: 'text/html' }) }
}

export async function download(kind, editor, doc, title) {
  const name = clean(title)
  if (kind === 'md') { save(new Blob([toMarkdown(doc)], { type: 'text/markdown' }), name + '.md'); return 0 }
  const { blob, missing } = kind === 'docx' ? await toWord(doc, title) : await toPage(editor, doc, title)
  save(blob, `${name}.${kind}`)
  return missing
}
