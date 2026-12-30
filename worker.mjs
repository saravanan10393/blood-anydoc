import { initSync } from './index.mjs'
const ready = fetch('./docs/anydoc.wasm').then(r=>r.arrayBuffer()).then(initSync)
self.onmessage = async ({data:{file,json,targetPages}}) => {
  let pdf = false
  try {
    if (file.size > 32*1024*1024) throw Error('Choose a file under 32 MiB')
    const engine = await ready
    const bytes = new Uint8Array(await file.arrayBuffer())
    const hint = /\.(csv|tsv)$/i.test(file.name) ? 'csv' : undefined
    pdf = !hint && bytes[0] === 37 && engine.formatFromBytes(bytes)==='pdf'
    const start = performance.now()
    const text = json
      ? JSON.stringify(engine.pdfPages(bytes,{targetPages}),null,2)
      : engine.toMarkdownBytes(bytes,hint)
    self.postMessage({text,ms:performance.now()-start,pdf})
  } catch(e) { self.postMessage({error:e.message,pdf}) }
}
