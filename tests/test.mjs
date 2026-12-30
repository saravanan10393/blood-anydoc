import { strict as assert } from 'node:assert'
import { readFileSync as read, readdirSync } from 'node:fs'
import { initSync } from '../index.mjs'
import { initSync as rustInit, toMarkdownBytes as reference } from '@firecrawl/anydoc-wasm'
rustInit({module:read('node_modules/@firecrawl/anydoc-wasm/anydoc_wasm_bg.wasm')})
const wasm = read('dist/anydoc.wasm')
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
