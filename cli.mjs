import { readFileSync } from 'node:fs'
import { initSync } from './index.mjs'
const [path,format] = process.argv.slice(2)
if (!path || path==='--help') {
  console.log('Usage: node cli.mjs <path or -> [format]\nUse csv for CSV or TSV input.')
  process.exitCode = path ? 0 : 2
} else {
  try {
    const engine = initSync(readFileSync(new URL('./docs/anydoc.wasm', import.meta.url)))
    const hint = format ?? (/\.(csv|tsv)$/i.test(path) ? 'csv' : undefined)
    process.stdout.write(engine.toMarkdownBytes(readFileSync(path === '-' ? 0 : path),hint))
  } catch (e) {
    console.error('blood-anydoc: '+e.message)
    process.exitCode = 1
  }
}
