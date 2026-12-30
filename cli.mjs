import { readFileSync } from 'node:fs'
import { initSync } from './index.mjs'
const [path,...args] = process.argv.slice(2)
if (!path || path==='--help') {
  console.log('Usage: node cli.mjs <path or -> [format] [--json] [--pages 1,3-5]\nUse csv for CSV or TSV input. JSON and page selection are PDF-only.')
  process.exitCode = path ? 0 : 2
} else {
  try {
    let format, targetPages, json=false
    while (args.length) {
      const arg = args.shift()
      if (arg==='--json') json=true
      else if (arg==='--pages') {
        targetPages = args.shift()
        if (!targetPages) throw Error('Expected a page selection after --pages')
        json=true
      } else if (arg.startsWith('-') || format) throw Error('Unexpected argument '+arg)
      else format=arg
    }
    const engine = initSync(readFileSync(new URL('./docs/anydoc.wasm', import.meta.url)))
    const hint = format ?? (/\.(csv|tsv)$/i.test(path) ? 'csv' : undefined)
    const data = readFileSync(path === '-' ? 0 : path)
    if (json) {
      if ((hint ?? engine.formatFromBytes(data)) !== 'pdf') throw Error('JSON output requires PDF input')
      console.log(JSON.stringify(engine.pdfPages(data,{targetPages}),null,2))
    } else process.stdout.write(engine.toMarkdownBytes(data,hint))
  } catch (e) {
    console.error('blood-anydoc: '+e.message)
    process.exitCode = 1
  }
}
