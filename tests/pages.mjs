import assert from 'node:assert/strict'
import { readFileSync as read } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { initSync } from '../index.mjs'
const {pdfPages,toMarkdownBytes} = initSync(read('docs/anydoc.wasm'))
const mixed = read('tests/pdf/handmade-mixed.pdf')
const page1 = {pageNum:1,width:612,height:792,text:'Text on the first page',hasText:true}
const page2 = {...page1,pageNum:2,text:'',hasText:false}
assert.deepEqual(pdfPages(mixed),{totalPages:2,pages:[page1,page2]})
assert.deepEqual(pdfPages(mixed,{targetPages:'2,1'}).pages,[page2,page1])
assert.deepEqual(pdfPages(mixed,{targetPages:'1-2'}).pages,[page1,page2])
assert.deepEqual(pdfPages(mixed,{targetPages:'2-'}).pages,[page2])
assert.deepEqual(pdfPages(read('tests/pdf/handmade-scanned.pdf')).pages.map(p=>p.hasText),[false,false])
for(const targetPages of ['0','-1','2-1','1,','3','a','1'.repeat(4097),1]) {
  assert.throws(()=>pdfPages(mixed,{targetPages}), RangeError)
}
assert.throws(()=>pdfPages(Buffer.from('invalid PDF')))
assert.deepEqual(JSON.parse(execFileSync(process.execPath,['cli.mjs','tests/pdf/handmade-mixed.pdf','--pages','2'],{timeout:10000})),{totalPages:2,pages:[page2]})
const doc = read('tests/pdf/text.pdf')
const result = pdfPages(doc)
assert.equal(result.totalPages,2)
assert.ok(Math.abs(result.pages[0].width-595.304)<0.1)
const sentence='Plain paragraph with bold, italic, and struck runs.'
assert.ok(result.pages[0].text.split('\n').includes(sentence))
assert.ok(toMarkdownBytes(doc).includes(sentence))

// Build a tiny one-page PDF to test layout without relying on a reference engine.
function sample(content) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 612 792] >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream'
  ]
  let pdf='%PDF-1.4\n'
  let xref='xref\n0 6\n0000000000 65535 f \n'
  objects.forEach((obj,i)=>{
    xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n'
    pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'
  })
  return Buffer.from(pdf+xref+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n')
}
const example=sample([
  'BT /F1 12 Tf 1 0 0 1 30 700 Tm (Hello) Tj ET',
  'BT /F1 12 Tf 1 0 0 1 65 700 Tm (world) Tj ET',
  'BT /F1 12 Tf 1 0 0 1 97 700 Tm (!) Tj ET',
  'BT /F1 12 Tf 30 680 Td (new "line"\\fafter) Tj ET',
  'BT /F1 12 Tf 245 680 Td (cell) Tj ET'
].join('\n'))
assert.equal(pdfPages(example).pages[0].text,'Hello world!\nnew "line"\fafter\tcell')
console.log('PDF page selection, JSON, dimensions, baseline joins and page boundaries passed.')
