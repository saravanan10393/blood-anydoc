// Deterministic parser smoke corpus. Use a fresh instance per seed file.
import {readFileSync as read} from 'node:fs'
import assert from 'node:assert/strict'
import {initSync} from '../index.mjs'
const wasm=read('docs/anydoc.wasm')
let seed=Number(process.env.SEED ?? 527481) >>> 0
const rounds=Number(process.env.MUTATIONS ?? 100)
assert.ok(Number.isInteger(rounds) && rounds>0 && rounds<=10000)
const random=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n)
let tried=0
for(const path of ['pdf/handmade-mixed.pdf','docx/handmade-outline.docx','xlsx/handmade-merged.xlsx','pptx/handmade-strict.pptx','csv/sheet.csv','rtf/text.rtf']){
  const api=initSync(wasm)
  const data=read('tests/'+path),format=path.split('/')[0]
  const prior=api.toMarkdownBytes(data,format)
  for(let i=0;i<rounds;i++){
    const bytes=Buffer.from(data.subarray(0,i%3===0 ? 1+random(data.length) : data.length))
    for(let j=0;j<1+i%4;j++)bytes[random(bytes.length)]^=1<<random(8)
    try{api.document(bytes,format,{maxWords:128})}
    catch(error){assert.ok(['UNSUPPORTED_FORMAT','INVALID_OR_LIMIT'].includes(error.code),path+' '+i+' '+error)}
    tried++
  }
  assert.equal(api.toMarkdownBytes(data,format),prior)
}
console.log(tried,'deterministic mutations passed')
