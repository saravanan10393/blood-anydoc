import { initSync } from './index.mjs'
const ready = fetch('./dist/anydoc.wasm').then(r=>r.arrayBuffer()).then(initSync)
self.onmessage = async ({data:file}) => {
  try {
    if (file.size > 32*1024*1024) throw Error('Choose a file under 32 MiB')
    const engine = await ready
    const bytes = new Uint8Array(await file.arrayBuffer())
    const hint = /\.(csv|tsv)$/i.test(file.name) ? 'csv' : undefined
    const start = performance.now()
    const markdown = engine.toMarkdownBytes(bytes,hint)
    const ms = performance.now()-start
    self.postMessage({markdown,ms})
  } catch(e) { self.postMessage({error:e.message}) }
}
