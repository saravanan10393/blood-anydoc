import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {convertIsolated} from '../isolated.mjs'
const pdf=readFileSync('tests/pdf/handmade-mixed.pdf')
const copy=Buffer.from(pdf)
const result=await convertIsolated(pdf,{json:true,layout:'auto',targetPages:'2'})
assert.equal(result.pages[0].needsReview,true)
assert.deepEqual(copy,pdf)
await assert.rejects(convertIsolated(pdf,{timeoutMs:1}),{code:'TIMEOUT'})
const controller=new AbortController()
const pending=convertIsolated(pdf,{signal:controller.signal})
controller.abort()
await assert.rejects(pending,{name:'AbortError'})
await assert.rejects(convertIsolated(Buffer.of(1)),/Unsupported format/)
assert.match(await convertIsolated(pdf),/first page/)
console.log('Worker isolation, cancellation, timeout and recovery passed.')
const {convertBatch}=await import('../isolated.mjs')
const results=[]
for await(const item of convertBatch([pdf,Buffer.of(2),pdf],{structured:true,concurrency:2}))results.push(item)
assert.deepEqual(results.map(x=>x.index),[0,1,2])
assert.equal(results[1].error.code,'UNSUPPORTED_FORMAT')
assert.equal(results[2].value.format,'pdf')
console.log('Ordered batch isolation passed.')
