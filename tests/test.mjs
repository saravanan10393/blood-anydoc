import { strict as assert } from 'node:assert'
import { readFileSync as read, readdirSync } from 'node:fs'
import { initSync } from '../index.mjs'
import { initSync as rustInit, formatFromBytes as rustDetect, toMarkdownBytes as reference } from '@firecrawl/anydoc-wasm'
rustInit({module:read('node_modules/@firecrawl/anydoc-wasm/anydoc_wasm_bg.wasm')})
const wasm = read('docs/anydoc.wasm')
assert.deepEqual(WebAssembly.Module.imports(new WebAssembly.Module(wasm)),[])
const {toMarkdownBytes: convert,formatFromBytes: detect}=initSync(wasm)
for (const name of ['csv/handmade-quoted.csv','csv/handmade-semicolon.csv','csv/handmade-utf16.csv','csv/sheet.csv','doc/handmade-cyrillic.doc','pptx/handmade-strict.pptx','pptx/handmade-altpath.pptx','odt/handmade-manifestcomment.odt']) {
  const bytes=read('tests/'+name)
  const kind=name.split('/')[0]
  const hint=kind==='csv' ? kind : undefined
  if (!hint) assert.equal(detect(bytes),kind)
  assert.equal(convert(bytes,hint),reference(bytes,kind),name)
}
for (const [file,needle] of [
  ['docx/handmade-altpath.docx','Relocated heading'],
  ['ppt/handmade-sparsenotes.ppt','First slide text'],
  ['xls/sheet.xls','Currency'],['xlsx/sheet.xlsx','## Values'],
  ['xlsb/handmade-sheet.xlsb','Region'],['rtf/text.rtf','Fixture Document'],
  ['ods/sheet.ods','15.5%'],['odp/pres.odp','Deck Title Slide'],
  ['epub/book.epub','Chapter One'],['pdf/handmade-mixed.pdf','Text on the first page']
]) {
  const bytes=read('tests/'+file)
  assert.equal(detect(bytes),file.split('/')[0])
  const text=convert(bytes)
  assert.ok(text.includes(needle),file)
  if(file.endsWith('.xlsb')) assert.doesNotMatch(text,/must not appear|hidden column/)
}
assert.throws(()=>convert(Buffer.from('unknown')))
assert.throws(()=>convert(Buffer.from('PKbroken'),'docx'))
assert.throws(()=>convert(read('tests/pdf/handmade-scanned.pdf')))
assert.match(convert(Buffer.from('name,price\ncoffee,\x80','latin1'),'csv'),/€/)
const wide = Buffer.from('a,b,c,d,e,f\n'+'1,,,,,2\n'.repeat(2000))
assert.equal(convert(wide,'csv'),reference(wide,'csv'))
for (const file of readdirSync("tests/abuse")) {
  assert.throws(()=>convert(read("tests/abuse/"+file)),/Invalid document|Unsupported format/, file)
}
assert.match(convert(read("tests/pdf/text.pdf")),/Fixture Document/)
console.log('Zero imports, parity cases, format smoke tests, error handling and output resizing passed.')
const mixed = read('tests/pdf/handmade-mixed.pdf')
assert.throws(()=>reference(mixed), e=>e.code === 'needsOcr')
assert.equal(convert(mixed),'Text on the first page\n\n> Page 2 has no extractable text. It may need OCR.\n')
for(const file of ['xls/sheet.xls','xlsb/handmade-sheet.xlsb','xlsx/sheet.xlsx']) {
  const data = read('tests/'+file)
  assert.equal(rustDetect(data),'xlsx')
  assert.equal(detect(data),file.split('/')[0])
}
console.log('Mixed PDF recovery and distinct Excel container detection passed.')

// RTF declared encodings, Unicode fallback bytes and logical Office-style text.
for (const [body,expected] of [
  [String.raw`\ansicpg1255\rtlpar \'f9\'ec\'e5\'ed`,'שלום'],
  [String.raw`\ansicpg1256\rtlch \'e3\'d1\'cd\'c8\'c7`,'مرحبا'],
  [String.raw`\ansicpg1256\uc1\u1605\'e3\u1585?\u1581?\u1576?\u1575?`,'مرحبا'],
  [String.raw`\rtlmark Test\ltrmark`,'\u200fTest\u200e']
]) assert.equal(convert(Buffer.from('{\\rtf1\\ansi'+body+'}'),'rtf').trim(),expected)
const logical='שלום,مرحبا,فارسی,اردو\n123,٤٥٦,۷۸۹,ABC'
for(const value of logical.split(/[,\n]/)) assert.ok(convert(Buffer.from(logical),'csv').includes(value))

const rtfGrid=Buffer.from(String.raw`{\rtf1\ansi\trowd\intbl A\cell B\cell\row\trowd\intbl 1\cell 2\cell\row}`)
assert.match(convert(rtfGrid,'rtf'),/\| A \| B \|[\s\S]+\| 1 \| 2 \|/)

// The last sheet contains an XF/RK triple. The final column must agree
// with the number of packed values before any of the row is emitted.
const workbook=read('tests/xls/sheet.xls')
assert.match(convert(workbook,'xls'),/## Merged Grid[\s\S]+\| 1 \| 2 \| 3 \|/)
const packedRow=workbook.indexOf(Buffer.from('bd001800010000000f0006000000','hex'))
assert.ok(packedRow>=0)
workbook.writeUInt16LE(3,packedRow+4+24-2)
assert.throws(()=>convert(workbook,'xls'))
const gapRow=convert(read('tests/ods/handmade-gaps.ods'),'ods').split('\n').find(row=>row.startsWith('| left |'))
assert.equal(gapRow.split('|')[1012].trim(),'column 1012')
