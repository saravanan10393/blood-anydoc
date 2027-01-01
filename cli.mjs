import { readFileSync } from 'node:fs'
import { initSync } from './index.mjs'
const [path,...args] = process.argv.slice(2)
if (!path || path==='--help') {
  console.log('Usage: node cli.mjs <path or -> [format] [--document] [--words 256] [--strip-headers] [--json] [--layout auto|tables|columns|raw] [--rtl auto|preserve|logical|visual-rtl|visual-ltr] [--notes] [--word-extras] [--pages 1,3-5]\nUse csv for CSV or TSV input. JSON and page selection are PDF-only.')
  process.exitCode = path ? 0 : 2
} else {
  try {
    let format, rtl, targetPages, json=false, layout, includeWordExtras=false, includeNotes=false, structured=false, maxWords=256, stripHeaders=false
    while (args.length) {
      const arg = args.shift()
      if (arg==='--json') json=true
      else if(arg==='--document') structured=true
      else if(arg==='--words') { maxWords=Number(args.shift()); structured=true }
      else if(arg==='--strip-headers') { stripHeaders=true; structured=true }
      else if (arg==='--word-extras') includeWordExtras=true
      else if (arg==='--notes') includeNotes=true
      else if (arg==='--rtl') {
        rtl=args.shift()
        if(!rtl) throw Error('Expected PDF source order')
      }
      else if (arg==='--layout') {
        layout=args.shift()
        if(!layout) throw Error('Expected layout mode')
      }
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
    if(includeWordExtras && (json || structured)) throw Error("Word extras require Markdown")
    if(structured){
      if(json || includeNotes || (layout!==undefined && layout!=='raw')) throw Error('Conflicting document options')
      console.log(JSON.stringify(engine.document(data,hint,{maxWords,stripHeaders,rtl})))
    } else if (json) {
      if(includeNotes) throw Error("Notes require PPTX Markdown")
      if ((hint ?? engine.formatFromBytes(data)) !== 'pdf') throw Error('JSON output requires PDF input')
      console.log(JSON.stringify(engine.pdfPages(data,{targetPages,layout,rtl}),null,2))
    } else process.stdout.write(engine.toMarkdownBytes(data,hint,{includeNotes,includeWordExtras,layout,rtl}))
  } catch (e) {
    console.error('blood-anydoc: '+e.message)
    process.exitCode = 1
  }
}
