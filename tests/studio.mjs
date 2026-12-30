// Exercise the bundled worker with its embedded Wasm, without a network or DOM.
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import vm from 'node:vm'
const source=read('docs/index.html','utf8')
const worker=source.match(/new Blob\(\[("(?:[^"\\]|\\.)*")\],\{type:"text\/javascript"\}/)
assert.ok(worker,'offline worker missing')
let result
const self={postMessage:r=>{result=r}}
vm.runInNewContext(JSON.parse(worker[1]),{self,Uint8Array,atob,performance,TextDecoder,TextEncoder,WebAssembly})
const file=new File([read('tests/pdf/handmade-mixed.pdf')],'sample.pdf')
await self.onmessage({data:{file,json:true,targetPages:'2',layout:'auto'}})
assert.equal(JSON.parse(result.text).pages[0].needsReview,true)
await self.onmessage({data:{file,json:false,layout:'auto'}})
assert.match(result.text,/first page/)
console.log('Bundled offline worker passed Markdown and layout JSON tests.')
