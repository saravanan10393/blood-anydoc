import { readFileSync } from 'node:fs'
import { initSync } from './index.mjs'
const engine = initSync(readFileSync(new URL('./dist/anydoc.wasm', import.meta.url)))
const [path,format] = process.argv.slice(2)
process.stdout.write(engine.toMarkdownBytes(readFileSync(path === '-' ? 0 : path),format))
