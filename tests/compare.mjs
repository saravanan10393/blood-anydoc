import { readFileSync as read, readdirSync } from 'node:fs'
import { initSync } from '../index.mjs'
import { initSync as rustInit, toMarkdownBytes as rust } from '@firecrawl/anydoc-wasm'
rustInit({ module: read('node_modules/@firecrawl/anydoc-wasm/anydoc_wasm_bg.wasm') })
const wasm = read('dist/anydoc.wasm')
const blood = initSync(wasm).toMarkdownBytes
const root = process.argv[2] || 'tests'
const benchmark = process.argv.includes('--bench')
const median = a => a.sort((a,b)=>a-b)[Math.floor(a.length/2)]
function time(f, bytes, format, n) {
  const start = performance.now()
  for (let i=0; i<n; ++i) f(bytes,format)
  return (performance.now()-start)*1000/n
}
function bench(name,bytes,format) {
  const n = Math.max(2,Math.min(300,Math.floor(1000000/bytes.length)))
  const times = [[],[]]
  for(let i=0;i<13;i++) {
    for(const j of [i%2,1-i%2]) {
      const us = time([rust,blood][j],bytes,format,n)
      if(i>=2) times[j].push(us)
    }
  }
  const [r,b] = times.map(median)
  console.log(name, bytes.length, r.toFixed(2), b.toFixed(2), (r/b).toFixed(2)+'x')
}
if(benchmark) console.log('name bytes rust_us blood_us rust/blood')
for(const format of 'csv docx pptx xlsx odt odp ods epub rtf pdf doc ppt xls xlsb'.split(' ')) {
  let files
  try { files = readdirSync(root+'/'+format) } catch { continue }
  let exact=0,converted=0,attempts=0
  for (const file of files) {
    const bytes = read(root+'/'+format+'/'+file)
    let expected
    try { expected=rust(bytes,format==="xls"||format==="xlsb"?"xlsx":format) } catch { continue }
    attempts++
    let result
    try { result=blood(bytes,format) } catch(e) {
      if(e instanceof WebAssembly.RuntimeError) throw e
      continue
    }
    if(result.trim()) converted++
    if(expected===result) {
      exact++
      if(benchmark && result.trim()) bench(file,bytes,format)
    }
  }
  if(!benchmark) console.log(format, {attempts,converted,exact})
}
if(benchmark) {
  const data = Buffer.from('Name,Quantity,Location\n'+'Widget,123,London\n'.repeat(10000))
  if(rust(data,'csv')!==blood(data,'csv')) throw Error('CSV mismatch')
  bench('10000-rows.csv',data,'csv')
}
