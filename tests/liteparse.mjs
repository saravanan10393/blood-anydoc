// Optional reference tool, installed separately. No document leaves this process.
import { createRequire } from 'node:module'
import { readFileSync as read } from 'node:fs'
import { initSync } from '../index.mjs'

const { LiteParse } = createRequire(import.meta.url)('@llamaindex/liteparse')
const reference = new LiteParse({ ocrEnabled: false, outputFormat: 'json' })
const engine = initSync(read('docs/anydoc.wasm'))
const baseline = process.argv[2] && initSync(read(process.argv[2]))

// Compare complete nonempty lines, consuming duplicate matches only once.
function lines(text) {
  return text.split('\n').map(s=>s.trim().replace(/\s+/gu,' ')).filter(Boolean)
}
function countMatches(source, target) {
  const counts = new Map()
  for (const line of source) counts.set(line,(counts.get(line) || 0)+1)
  let matched = 0
  for (const line of target) {
    if (!counts.get(line)) continue
    counts.set(line,counts.get(line)-1)
    matched++
  }
  return {source:source.length,reference:target.length,matched}
}

for (const file of ['text.pdf','handmade-mixed.pdf','handmade-scanned.pdf']) {
  const path = 'tests/pdf/'+file
  const bytes = read(path)
  const lite = await reference.parse(path)
  const blood = engine.pdfPages(bytes)
  const target = lite.pages.flatMap(p=>lines(p.text))
  const result = {
    file,
    samePageCount: lite.totalPages===blood.totalPages,
    samePageMetadata: lite.pages.length===blood.pages.length && lite.pages.every((p,i)=>{
      const page = blood.pages[i]
      return page.pageNum===p.pageNum && Math.abs(page.width-p.width)<0.1 &&
        Math.abs(page.height-p.height)<0.1 && page.hasText===Boolean(p.text.trim())
    }),
    after: countMatches(blood.pages.flatMap(p=>lines(p.text)),target)
  }
  if (baseline && file==='text.pdf') {
    result.before = countMatches(lines(baseline.toMarkdownBytes(bytes)),target)
  }
  console.log(JSON.stringify(result))
}
