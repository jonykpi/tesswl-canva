import { renderPage } from './render.js'

/* Prints every page of a design from a hidden frame, one per sheet. */
export async function printDesign(doc) {
  const f = Object.assign(document.createElement('iframe'), { className: 'vh', title: 'Print' })
  document.body.append(f)
  const d = f.contentDocument
  d.head.innerHTML = `<style>@page{size:${doc.width > doc.height ? 'landscape' : 'portrait'};margin:8mm}body{margin:0}img{display:block;max-width:100%;max-height:96vh;margin:auto;break-after:page}img:last-child{break-after:auto}</style>`
  for (const p of doc.pages) { const i = d.createElement('img'); i.src = (await renderPage(p, doc.width, doc.height, Math.min(2, 2400 / Math.max(doc.width, doc.height)))).toDataURL('image/png'); await i.decode(); d.body.append(i) }
  f.contentWindow.onafterprint = () => f.remove()
  f.contentWindow.print()
}
