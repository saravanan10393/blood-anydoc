// Run each engine in a separate Node process. No OCR, file I/O outside timed calls.
import { readFileSync as read, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { initSync } from '../../index.mjs'
import { join } from 'node:path'
const [engine,root,out] = process.argv.slice(2)
const require = createRequire(import.meta.url)
const hash = b => createHash('sha256').update(b).digest('hex')
const median = arr => {
  const a = arr.slice().sort((x,y)=>x-y)
  return (a[Math.floor((a.length-1)/2)] + a[Math.floor(a.length/2)])/2
}
let run, wasm, version
if(engine==='lite'){
  const {LiteParse}=require('@llamaindex/liteparse')
  const api=new LiteParse({ocrEnabled:false,outputFormat:'json',quiet:true})
  run=b=>api.parse(b)
} else if(engine==='anydoc'){
  const mod=await import('@firecrawl/anydoc-wasm')
  wasm=read(require.resolve('@firecrawl/anydoc-wasm').replace(/[^/]+$/,'anydoc_wasm_bg.wasm'))
  mod.initSync({module:wasm})
  run=b=>mod.toMarkdownBytes(b,'pdf')
} else {
  wasm=read(engine)
  const api=initSync(wasm)
  run=b=>api.pdfPages(b,{rtl:'auto'})
}
version=wasm?hash(wasm):'lite'
if(out)mkdirSync(out,{recursive:true})
const files=readdirSync(root).filter(f=>f.endsWith('.pdf')).sort()
const results=[]
const warm=files.find(f=>f==='DocLayNet-00000.pdf')||files[0]
try{await run(read(join(root,warm)))}catch(e){console.error('warmup',e.message)}
for(const file of files){
  const b=read(join(root,file))
  const row={file,sha256:hash(b),version}
  try{
    const t=performance.now()
    const result=await run(b)
    row.ms=performance.now()-t
    const text=typeof result==='string'?[result]:result.pages.map(p=>p.text)
    row.status=text.some(s=>s.trim())?'ok':'empty'
    row.digest=hash(JSON.stringify(text))
    if(out)writeFileSync(join(out,file+'.json'),JSON.stringify({...row,text}))
  }catch(e){
    if(e instanceof WebAssembly.RuntimeError||e.code==='ENOSPC')throw e
    row.status='error'
    if(out)writeFileSync(join(out,file+'.json'),JSON.stringify({...row,text:[],error:String(e)}))
  }
  results.push(row)
}
console.log(JSON.stringify({engine,version,size:wasm?.length,peakKiB:process.resourceUsage().maxRSS,
  medianMs:median(results.filter(r=>r.status==='ok').map(r=>r.ms)),results}))
