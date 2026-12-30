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
function sample(content,font='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',extras=[]) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 612 792] >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    font,
    '<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream', ...extras
  ]
  let pdf='%PDF-1.4\n'
  let xref='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'
  objects.forEach((obj,i)=>{
    xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n'
    pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'
  })
  return Buffer.from(pdf+xref+'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n')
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

function mapped(encoded,cmap,type='/Subtype /Type0 /Encoding /Identity-H') {
  const font='<< /Type /Font /BaseFont /Test '+type+' /ToUnicode 6 0 R >>'
  const stream='<< /Length '+cmap.length+' >>\nstream\n'+cmap+'\nendstream'
  return pdfPages(sample('BT /F1 12 Tf 30 700 Td <'+encoded+'> Tj ET',font,[stream])).pages[0].text
}
const range='1 beginbfrange <0001> <0003> <0041> endbfrange'
assert.equal(mapped('000100020003',range),'ABC')
assert.equal(mapped('0102','1 beginbfrange <01> <02> [<00660069> <D83DDE00>] endbfrange','/Subtype /TrueType'),'fi😀')
assert.equal(mapped('0001','1 beginbfchar <0001> <03A9> endbfchar'),'Ω')
assert.equal(pdfPages(sample('BT /F1 12 Tf 30 700 Td <4180> Tj ET',
  '<< /Type /Font /Subtype /TrueType /BaseFont /Test /Encoding /WinAnsiEncoding >>')).pages[0].text,'A€')
assert.throws(()=>mapped('0001','1 beginbfrange <0002> <0001> <0041> endbfrange'))
assert.throws(()=>mapped('01',range))
console.log('PDF ToUnicode ranges, arrays, CID codes and WinAnsi passed.')
const diffFont='<< /Type /Font /Subtype /Type1 /BaseFont /Test /Encoding << /BaseEncoding /WinAnsiEncoding /Differences [30 /fl /fi 65 /T_h 67 /unknown] >> >>'
assert.equal(pdfPages(sample('BT /F1 12 Tf 30 700 Td <1E1F414243> Tj ET',diffFont)).pages[0].text,'flfiThB�')

// Keep unusable zero-offset entries unavailable. Do not normalize live offsets.
const spare=sample('BT /F1 12 Tf 30 700 Td (Ok) Tj ET',undefined,['null']).toString()
function spareRow(row) {
  return Buffer.from(spare.replace(/\d{10} 00000 n \ntrailer/,row+' \ntrailer'))
}
assert.equal(pdfPages(spareRow('0000000000 65536 n')).pages[0].text,'Ok')
assert.throws(()=>pdfPages(spareRow('0000000001 65536 n')))
assert.throws(()=>pdfPages(spareRow('0000000000 65537 n')))
const unmapped='<< /Type /Font /Subtype /Type0 /BaseFont /Test /Encoding /Identity-H >>'
assert.equal(pdfPages(sample('BT /F1 12 Tf 30 700 Td <00010002> Tj ET',unmapped)).pages[0].text,'��')
assert.throws(()=>pdfPages(sample('BT /F1 12 Tf 30 700 Td <01> Tj ET',unmapped)))
