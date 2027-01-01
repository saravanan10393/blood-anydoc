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
function sample(content,font='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',extras=[],tags=false,filter='',form=false,pageAttrs='') {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R '+(tags?'/StructTreeRoot 6 0 R ':'')+'>>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 612 792] >>',
    '<< '+pageAttrs+' /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> '+(form?'/XObject << /Example 6 0 R >> ':'')+'>> /Contents 5 0 R >>',
    font,
    '<< '+filter+' /Length '+content.length+' >>\nstream\n'+content+'\nendstream', ...extras
  ]
  let pdf='%PDF-1.4\n'
  let xref='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'
  objects.forEach((obj,i)=>{
    xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n'
    pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'
  })
  return Buffer.from(pdf+xref+'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n','latin1')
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

const positioned=rows=>sample(rows.flatMap((row,i)=>row.map((text,j)=>
  'BT /F1 10 Tf 1 0 0 1 '+(20+j*240)+' '+(700-i*18)+' Tm ('+text+') Tj ET')).join('\n'))
const grid=[['Product','Total'],['A|B','3.50'],['C','-2.00']]
const matrix=positioned(grid)
const details=pdfPages(matrix,{layout:'auto'}).pages[0]
assert.deepEqual(details.tables,[grid])
assert.equal(details.glyphConfidence,100)
assert.equal(details.needsReview,false)
assert.equal(details.markdown,toMarkdownBytes(matrix,'pdf',{layout:'auto'}).trim())
assert.ok(details.markdown.includes('A\\|B'))
assert.equal(pdfPages(mixed,{layout:'auto',targetPages:'2'}).pages[0].needsReview,true)
const words=positioned([['left one here','right one here'],['left two here','right two here'],['left three here','right three here']])
const prose=pdfPages(words,{layout:'auto'}).pages[0]
assert.equal(prose.columnBlocks,1)
assert.equal(prose.markdown,'left one here\nleft two here\nleft three here\n\nright one here\nright two here\nright three here')
assert.deepEqual(prose.tables,[])
assert.equal(pdfPages(words,{layout:'tables'}).pages[0].tables.length,1)
assert.throws(()=>pdfPages(words,{layout:'bad'}),RangeError)
assert.throws(()=>toMarkdownBytes(words,'pdf',{includeNotes:true}))
const lost=pdfPages(sample('BT /F1 12 Tf 30 700 Td <0001> Tj ET',unmapped),{layout:'auto'}).pages[0]
assert.equal(lost.replacementCount,1)
assert.equal(lost.glyphConfidence,0)
const type1='/Encoding 256 array\ndup 65 /Z put\ndup 66 /fi put\ndup 67 /zero put\neexec\ndup 65 /X put'
const embedded=sample('BT /F1 12 Tf 30 700 Td (ABC) Tj ET',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Demo /FontDescriptor 6 0 R >>',[
  '<< /Type /FontDescriptor /FontFile 7 0 R >>',
  '<< /Length '+type1.length+' >>\nstream\n'+type1+'\nendstream'])
assert.equal(pdfPages(embedded).pages[0].text,'Zfi0')
console.log('Layout, reading order, glyph confidence and Type 1 encoding passed.')

const tagged=sample('BT /F1 10 Tf 30 700 Td (Tagged) Tj ET',undefined,[
  '<< /Type /StructTreeRoot /K [7 0 R] >>',
  '<< /S /Table /Pg 3 0 R /K [8 0 R 9 0 R] >>',
  '<< /S /TR /K [<< /S /TH /A << /O /Table /RowSpan 2 >> >> << /S /TH >>] >>',
  '<< /S /TR /K [<< /S /TD /A << /O /Table /ColSpan 2 >> >>] >>'
],true)
assert.deepEqual(pdfPages(tagged,{layout:'auto'}).taggedSpans,[
  {pageNum:1,table:1,row:1,column:1,rowSpan:2,colSpan:1},
  {pageNum:1,table:1,row:2,column:2,rowSpan:1,colSpan:2}
])
const ascii85=body=>sample(body,undefined,[],false,'/Filter /ASCII85Decode')
assert.equal(pdfPages(ascii85(String.raw`6<#'\7PQ#?1*BP.+>Y\o2_Zp.<+I+"6tKkHA7]:#+B3(u78s~>`)).pages[0].text,'Decoded')
for(const invalid of ['!~>','uuuuu~>','!!z~>','!!!!']) {
  assert.throws(()=>pdfPages(ascii85(invalid),{layout:'auto'}),/ASCII85/)
}
assert.equal(mapped('2E20','2 beginbfchar <2E> <002E> <0020> <0042> endbfchar','/Subtype /TrueType'),'.B')
console.log('Tagged spans, ASCII85 filters and mixed code padding passed.')
const mac='<< /Type /Font /Subtype /TrueType /BaseFont /Test /Encoding /MacRomanEncoding >>'
assert.equal(pdfPages(sample('BT /F1 12 Tf 30 700 Td <4180> Tj ET',mac)).pages[0].text,'AÄ')
function formPage(body){
  return sample('q /Example Do Q',mac,[
    '<< /Type /XObject /Subtype /Form /BBox [0 0 500 500] /Length '+body.length+' >>\nstream\n'+body+'\nendstream'
  ],false,'',true)
}
assert.equal(pdfPages(formPage('BT /F1 12 Tf 30 70 Td (Inside) Tj ET')).pages[0].text,'Inside')
assert.throws(()=>pdfPages(formPage('/Example Do'),{layout:'auto'}),/PDF forms/)
assert.equal(pdfPages(mixed).pages[0].text,page1.text)
console.log('MacRoman, Form XObjects and recursive form limits passed.')

const api=initSync(read('docs/anydoc.wasm'))
assert.deepEqual([...api.pages(mixed,{batchSize:1})],[page1,page2])
const spatial=api.document(matrix)
assert.equal(spatial.pages[0].runs.length,6)
assert.deepEqual(spatial.pages[0].alignedTables,[[[0,1],[2,3],[4,5]]])
assert.equal(spatial.pages[0].chunks[0].type,'table')
assert.deepEqual(spatial.pages[0].runs[0].bbox,[20,700,55,710])
const ruled=sample('20 680 80 40 re S 100 680 80 40 re S BT /F1 12 Tf 25 700 Td (A) Tj ET BT /F1 12 Tf 105 700 Td (B) Tj ET')
assert.deepEqual(api.document(ruled).pages[0].ruledCells.map(c=>c.runs),[[0],[1]])
assert.equal(mapped('41','2 beginbfchar <41> <0066 0069> <F041> <0042> endbfchar','/Subtype /Type1'),'fi')
const broken=sample('BT /F1 12 Tf 30 700 Td <01> Tj ET',unmapped)
assert.equal(api.document(broken).pages[0].needsReview,true)
const rag=api.document(mixed,'pdf',{maxWords:2})
assert.ok(rag.pages[0].chunks.every(c=>c.words<=2))
assert.equal(rag.pages[0].chunks.map(c=>c.text).join(' '),page1.text)
assert.deepEqual(rag,api.document(mixed,'pdf',{maxWords:2}))
assert.throws(()=>api.document(mixed,'pdf',{maxWords:0}),RangeError)
const csvDoc=api.document(Buffer.from('item,qty\na,1\nb,2'),'csv',{maxWords:2})
assert.equal(csvDoc.pages[0].chunks[0].oversize,true)
assert.equal(csvDoc.pages[0].chunks.length,1)
assert.equal(api.document(read('tests/docx/handmade-outline.docx')).format,'docx')
const arabic=sample('BT /F1 12 Tf 30 700 Td <0102030405> Tj ET',
  '<< /Type /Font /Subtype /TrueType /BaseFont /Demo /ToUnicode 6 0 R >>',
  [(()=>{const s='5 beginbfchar <01> <FE8E> <02> <FE92> <03> <FEA3> <04> <FEAE> <05> <FEE3> endbfchar';return '<< /Length '+s.length+' >>\nstream\n'+s+'\nendstream'})()])
assert.equal(api.document(arabic).pages[0].markdown,'مرحبا')
console.log('Document chunks, stable IDs, positioned runs, Arabic and table geometry passed.')

// One ToUnicode mapping per Unicode scalar, including astral characters.
function unicodePage(text, step=0){
  const points=[...text]
  const hex=n=>n.toString(16).padStart(4,'0')
  const codes=points.map((_,i)=>hex(i+1))
  const cmap=points.length+' beginbfchar '+points.map((c,i)=>
    '<'+codes[i]+'> <'+Buffer.from(c,'utf16le').swap16().toString('hex')+'>').join(' ')+' endbfchar'
  const content=step ? codes.map((c,i)=>'BT /F1 12 Tf 1 0 0 1 '+(200+i*step)+' 700 Tm <'+c+'> Tj ET').join('\n')
    : 'BT /F1 12 Tf 30 700 Td <'+codes.join('')+'> Tj ET'
  return sample(content,'<< /Type /Font /BaseFont /Test /Subtype /Type0 /Encoding /Identity-H /ToUnicode 6 0 R >>',
    ['<< /Length '+cmap.length+' >>\nstream\n'+cmap+'\nendstream'])
}
for(const [paint,expected,rtl='auto'] of [
  ['123 ﻢﻟﺎﻌﻟﺎﺑ ﺎﺒﺣﺮﻣ','مرحبا بالعالم 123'],
  ['ﺎﺒًﺣَﺮْﻣَ','مَرْحَبًا'],
  ['םלוע םולש','שלום עולם'],
  ['םוֹלשָׁ','שָׁלוֹם'],
  ['ﺎﯿﻧﺩ ﻡﻼﺳ','سلام دنیا'],
  ['ﯽﺌﻧ PDF ﻞﺋﺎﻓ','فائل PDF نئی'],
  ['2026 (ABC-123) ﺓﺭﻮﺗﺎﻔﻟﺍ','الفاتورة (ABC-123) 2026'],
  ['؟ﺖﻧﺍ ﻦﻳﺍ ﻦﻣ','من اين انت؟'],
  ['123.45 םולש\tﺎﺒﺣﺮﻣ','שלום 123.45\tمرحبا'],
  ['Item: 12345 הקידב / END','Item: בדיקה 12345 / END','visual-ltr'],
  ['Item: תירבע / END','Item: עברית / END','visual-ltr'],
  ['تخس‌مین','نیم‌سخت','visual-rtl'],
  ['👩‍💻 םולש','שלום 👩‍💻'],
  ['ﻣﺮﺣﺒﺎ ﷲ','مرحبا الله','logical'],
  ['ﻼ','لا','logical'],
  ['שׁ','שׁ','logical'],
  ['ﺎﺒﺣﺮﻣ','ﺎﺒﺣﺮﻣ','preserve']
]){
  const bytes=unicodePage(paint)
  assert.equal(pdfPages(bytes).pages[0].text,paint)
  assert.equal(pdfPages(bytes,{rtl}).pages[0].text,expected)
  assert.equal(toMarkdownBytes(bytes,'pdf',{rtl}).trim(),expected)
  assert.equal([...api.pages(bytes,{rtl})][0].text,expected)
}
for(const text of ['مرحبا بالعالم 2026','שלום עולם','فارسی می‌روم','اردو زبان','ܫܠܡܐ','ދިވެހި','𞤀𞤣𞤤𞤢𞤥','123 ﻣﺮﺣﺒﺎ']){
  const page=api.document(unicodePage(text),undefined,{rtl:'auto'}).pages[0]
  assert.equal(page.runs[0].direction,'rtl')
  assert.equal(page.text,text.normalize('NFKC'))
  assert.equal(page.markdown,page.text)
  assert.equal(page.chunks[0].text,page.text)
}
for(const text of ['Title שלום','中文 שלום','שלום ⁦USD 42⁩','حساب ١٢٣','abc (123) 2026']){
  assert.equal(pdfPages(unicodePage(text),{rtl:'auto'}).pages[0].text,text)
}
assert.equal(api.document(unicodePage('١٢٣')).pages[0].runs[0].direction,'neutral')
assert.equal(pdfPages(unicodePage('שלום',-6)).pages[0].text,'שלום')
assert.equal(pdfPages(unicodePage('םולש',6),{rtl:'auto'}).pages[0].text,'שלום')
assert.throws(()=>pdfPages(arabic,{rtl:'unknown'}),RangeError)
assert.throws(()=>toMarkdownBytes(Buffer.from('a,b'),'csv',{rtl:'auto'}))
const glyphs=diffFont.replace('65 /T_h 67 /unknown','65 /uni05E9 /u05DC /uni05D5.alt /uni05DD')
assert.equal(pdfPages(sample('BT /F1 12 Tf 30 700 Td <41424344> Tj ET',glyphs)).pages[0].text,'שלום')
console.log('RTL logical text, visual recovery, script direction, marks, ligatures, positioned glyphs and mixed numbers passed.')
const ambiguous=unicodePage('تایبدا')
assert.equal(pdfPages(ambiguous,{rtl:'auto'}).pages[0].rtlOrderUncertain,true)
assert.equal(pdfPages(ambiguous,{rtl:'visual-rtl'}).pages[0].text,'ادبیات')
const inferred=pdfPages(unicodePage('؟فیك\nباتك'),{rtl:'auto'}).pages[0]
assert.equal(inferred.rtlPageInference,true)
assert.equal(inferred.rtlReordered,true)
assert.equal(inferred.text,'كیف؟\nكتاب')
assert.equal(pdfPages(unicodePage('שּׂ'),{rtl:'logical'}).pages[0].text,'שּׂ')
const topDown = sample([
  'BT /F1 12 Tf 1 0 0 -1 50 97 Tm <01> Tj 1 0 0 -1 50 100 Tm <0203040506> Tj ET',
  'BT /F1 12 Tf 1 0 0 -1 30 130 Tm <0708> Tj ET',
  'BT /F1 12 Tf 1 0 0 -1 41 130 Tm <09> Tj ET',
  'BT /F1 12 Tf 1 0 0 -1 47 130 Tm <080203040506> Tj ET'
].join('\n'),'<< /Type /Font /Subtype /TrueType /BaseFont /Demo /ToUnicode 6 0 R >>',
  [(()=>{const s='9 beginbfchar <01> <064B> <02> <FE8E> <03> <FE92> <04> <FEA3> <05> <FEAE> <06> <FEE3> <07> <FEA9> <08> <00A0> <09> <0034> endbfchar';return '<< /Length '+s.length+' >>\nstream\n'+s+'\nendstream'})()])
assert.equal(pdfPages(topDown,{rtl:'auto'}).pages[0].text,'مرحباً\nمرحبا 4 د')

// Text object state and marked content from top-down, multi-font producers.
const contentText=s=>pdfPages(sample('BT /F1 12 Tf 20 600 Td '+s+' ET')).pages[0].text
assert.equal(contentText('/Span << /ActualText <FEFF05E905DC05D505DD> >> BDC (garbage) Tj EMC'),'שלום')
assert.equal(contentText('/Span << /ActualText (outer) >> BDC /Span << /ActualText (inner) >> BDC (x) Tj EMC (y) Tj EMC'),'outer')
assert.equal(contentText('/Span << /ActualText <FEFFD83DDE00> >> BDC (xy) Tj EMC'),'😀')
assert.equal(contentText('/Span << /ActualText <FEFF00> >> BDC (ok) Tj EMC'),'ok')
assert.equal(contentText('/Span << /ActualText (broken) >> BDC (ok) Tj'),'ok')
assert.equal(contentText('/Span << /ActualText (one) >> BDC (a) Tj 3 4 Td (b) Tj EMC (two) Tj'),'onetwo')
const rksj='<< /Type /Font /Subtype /Type0 /Encoding /90ms-RKSJ-H /BaseFont /Demo >>'
assert.equal(pdfPages(sample('BT /F1 12 Tf <4193FA967B> Tj ET',rksj)).pages[0].text,'A日本')
assert.equal(mapped('0001','1 beginbfchar <0001> <05D0> endbfchar','/Subtype /Type0 /Encoding /Identity-V'),'א')
assert.equal(mapped('00010002','2 beginbfchar <0001> <> <0002> <0000> endbfchar'),'��')
const advanced=sample('BT /F1 11 Tf 1 0 0 -1 0 0 Tm 8 -52 Td <0001> Tj 6.7 0 Td <0002> Tj 7 0 Td <0003> Tj ET',
  '<< /Type /Font /Subtype /Type0 /Encoding /Identity-H /ToUnicode 6 0 R >>',
  ['<< /Length '+range.length+' >>\nstream\n'+range+'\nendstream'])
assert.equal(pdfPages(advanced).pages[0].text,'ABC')
const arTable=unicodePage('اسم\tكمية\tسعر\nصنف\t١٢\t۳۴')
assert.equal(pdfPages(arTable,{layout:'auto'}).pages[0].tables[0][1][2],'۳۴')
const columns=unicodePage('يسار الأول\tيمين الأول\nيسار الثاني\tيمين الثاني')
assert.equal(pdfPages(columns,{layout:'columns'}).pages[0].markdown,'يمين الأول\nيمين الثاني\n\nيسار الأول\nيسار الثاني')
assert.equal(pdfPages(unicodePage('ةسردملا ةبتكملا باتكلا'),{rtl:'auto'}).pages[0].text,'الكتاب المكتبة المدرسة')
const annotated=sample('BT /F1 12 Tf (Body) Tj ET',undefined,[
  '<< /Subtype /Link /A << /S /URI /URI (https://example.org) >> >>',
  '<< /Subtype /Text /Contents <FEFF05D005D1> >>',
  '<< /Subtype /Widget /T (Name) /V (private) >>',
  '<< /Subtype /Link /A << /S /URI /URI (javascript:alert) >> >>'
],false,'',false,'/Annots [6 0 R 7 0 R 8 0 R 9 0 R]')
assert.deepEqual(api.document(annotated).pages[0].annotations,[
  {type:'link',text:'https://example.org'},{type:'note',text:'אב'},{type:'fieldName',text:'Name'}])
assert.equal(pdfPages(annotated).pages[0].annotations,undefined)
// A minimal embedded TrueType Unicode cmap format 4 maps U+05D0 to glyph 1.
const ttf=Buffer.alloc(72)
ttf.writeUInt32BE(65536);ttf.writeUInt16BE(1,4);ttf.write('cmap',12)
ttf.writeUInt32BE(28,20);ttf.writeUInt32BE(44,24)
ttf.writeUInt16BE(1,30);ttf.writeUInt16BE(3,32);ttf.writeUInt16BE(1,34);ttf.writeUInt32BE(12,36)
;[4,32,0,4,4,1,0,1488,65535,0,1488,65535,65536-1487,1,0,0].forEach((n,i)=>ttf.writeUInt16BE(n,40+2*i))
const cid=sample('BT /F1 12 Tf <0001> Tj ET','<< /Subtype /Type0 /Encoding /Identity-H /DescendantFonts [6 0 R] >>',[
  '<< /Subtype /CIDFontType2 /CIDToGIDMap /Identity /FontDescriptor 7 0 R >>',
  '<< /FontFile2 8 0 R >>',
  '<< /Length 72 >>\nstream\n'+ttf.toString('latin1')+'\nendstream'])
assert.equal(pdfPages(cid).pages[0].text,'א')
console.log('ActualText, embedded TrueType, Japanese CID, RTL columns and annotation checks passed.')
const band=unicodePage('North\n1\t2\t3\nSouth\n4\t5\t6\nEast\n7\t8\t9')
assert.deepEqual(pdfPages(band,{layout:'auto'}).pages[0].tables[0][1],['South','4','5','6'])
const led=unicodePage('0.99 .....  1,200   2  3\n0.95 .....  6 7 8')
assert.deepEqual(pdfPages(led,{layout:'auto'}).pages[0].tables[0][0],['0.99','1,200','2','3'])
const persian='این برای شما است که به خانه می‌روید'
assert.equal(pdfPages(unicodePage(persian),{rtl:'auto'}).pages[0].text,persian)
assert.equal(pdfPages(unicodePage('تسا امش یارب نیا'),{rtl:'auto'}).pages[0].text,'این برای شما است')
assert.equal(contentText('(A) Tj /Span << /ActualText (B) >> BDC 0 -20 Td (x) Tj EMC'),'A\nB')

// Stepped Nastaliq glyphs belong to the same word. A full line move
// still separates rows, and a Latin identifier retains internal order.
const stairMap='3 beginbfchar <0001> <06BA> <0002> <06CC> <0003> <0645> endbfchar'
const stair=rise=>sample(`BT /F1 12 Tf 1 0 0 -1 50 20 Tm <0001> Tj 6 ${rise} Td <0002> Tj 4 -${rise} Td <0003> Tj 0 15 Td <000100020003> Tj ET`,
  '<< /Type /Font /BaseFont /ABCDEF+NotoNastaliqUrdu-Regular /Subtype /Type0 /Encoding /Identity-H /ToUnicode 6 0 R >>',
  ['<< /Length '+stairMap.length+' >>\nstream\n'+stairMap+'\nendstream'])
for(const rise of [10,13]) assert.equal(pdfPages(stair(rise),{rtl:'auto'}).pages[0].text,'میں\nمیں')
for (const [paint,expected] of [
  ['ںیم PDF-23 ںیہ','ہیں PDF-23 میں'],
  ['ییوگدمآ شوخ هتسب\nناگدنهانپ','بسته خوش آمدگویی\nپناهندگان'],
  ['ﺎ\nً\nﻴﻣﺎﺤﻣ','محامياً'],
  ['A\nً\nB','A\nً\nB']
]) {
  const bytes=unicodePage(paint)
  assert.equal(pdfPages(bytes,{rtl:'auto'}).pages[0].text,expected)
  assert.equal(pdfPages(bytes,{rtl:'preserve'}).pages[0].text,paint)
}
for (const sep of ['\t','\n']) {
  const source=['East','West','South'].map(s=>s+sep+['12','24','36'].join(sep==='\t'?' ':sep)).join('\n')
  const table=pdfPages(unicodePage(source),{layout:'auto'}).pages[0].tables[0]
  assert.deepEqual(table[1],['West','12','24','36'])
}

// A displaced first component must not change the line origin when
// an Urdu word is split between runs on the same physical baseline.
const splitStair=sample('BT /F1 12 Tf 1 0 0 -1 40 20 Tm <0001> Tj ET BT /F1 12 Tf 1 0 0 -1 45 20 Tm 2 4 Td <0002> Tj 3 -4 Td <0003> Tj ET',
  '<< /Type /Font /BaseFont /ABCDEF+NotoNastaliqUrdu-Regular /Subtype /Type0 /Encoding /Identity-H /ToUnicode 6 0 R >>',
  ['<< /Length '+stairMap.length+' >>\nstream\n'+stairMap+'\nendstream'])
assert.equal(pdfPages(splitStair,{rtl:'auto'}).pages[0].text,'میں')
const ligatureMap='3 beginbfchar <01> <06360631> <02> <0627> <03> <0628> endbfchar'
const ligature=sample('BT /F1 12 Tf 10 20 Td <030201> Tj ET',
  '<< /Type /Font /BaseFont /ABCDEF+AdobeArabic-Regular /Subtype /Type1 /ToUnicode 6 0 R >>',
  ['<< /Length '+ligatureMap.length+' >>\nstream\n'+ligatureMap+'\nendstream'])
assert.equal(pdfPages(ligature,{rtl:'visual-rtl'}).pages[0].text,'ضراب')
console.log('Stepped Nastaliq, mixed identifiers, Arabic marks and repeated numeric rows passed.')

// Test version-gated, split dot/base recovery without shipping a font.
function notoSubset(revision, body, gid='/Identity') {
  const head=Buffer.alloc(82)
  head.writeUInt32BE(65536);head.writeUInt16BE(1,4);head.write('head',12)
  head.writeUInt32BE(28,20);head.writeUInt32BE(54,24)
  head.writeUInt32BE(revision,32);head.writeUInt32BE(0x5f0f3cf5,40)
  const entries='4 beginbfchar <000D> <0000> <03C6> <0000> <0244> <0633> <016E> <0000> endbfchar'
  return sample('BT /F1 12 Tf 20 30 Td '+body+' ET',
    '<< /BaseFont /AAAAAA+NotoNastaliqUrdu-Regular /Subtype /Type0 /Encoding /Identity-H /DescendantFonts [6 0 R] /ToUnicode 9 0 R >>',[
      '<< /Subtype /CIDFontType2 /CIDToGIDMap '+gid+' /FontDescriptor 7 0 R >>',
      '<< /FontFile2 8 0 R >>',
      '<< /Length 82 >>\nstream\n'+head.toString('latin1')+'\nendstream',
      '<< /Length '+entries.length+' >>\nstream\n'+entries+'\nendstream'])
}
const dotBody='<000D> Tj 0 2 Td <03C60244> Tj'
assert.equal(pdfPages(notoSubset(197067,dotBody)).pages[0].text,'ش')
assert.equal(pdfPages(notoSubset(197067,'<000F016E> Tj')).pages[0].text,'ی')
assert.equal(pdfPages(notoSubset(197067,'/Span << /ActualText <FEFF062A> >> BDC '+dotBody+' EMC')).pages[0].text,'ت')
assert.equal(pdfPages(notoSubset(197066,dotBody)).pages[0].text,'��س')
assert.equal(pdfPages(notoSubset(197067,dotBody,'/Other')).pages[0].text,'��س')
assert.equal(mapped('4142','1 beginbfchar <41> <0058> endbfchar','/Subtype /TrueType /Encoding /WinAnsiEncoding'),'XB')
const clippedDots='7 0 0 7 10 100 Tm <000D> Tj ET BT 7 0 0 7 12 102 Tm <03C6> Tj ET BT 7 0 0 7 12 101 Tm <0244> Tj'
assert.equal(pdfPages(notoSubset(197067,clippedDots)).pages[0].text,'ش')
assert.equal(pdfPages(notoSubset(197067,clippedDots.replace('12 101','12 80'))).pages[0].text,'�\nس')
assert.equal(pdfPages(notoSubset(197067,'<00FB> Tj')).pages[0].text,'ے')
const roman=sample('BT /F1 12 Tf <6F0E6365> Tj ET',
  '<< /Subtype /Type1 /BaseFont /AAAAAA+CMR10 /FontDescriptor 6 0 R >>',['<< /Flags 4 >>'])
assert.equal(pdfPages(roman).pages[0].text,'office')
console.log('Versioned Noto subset recovery, font isolation, OT1 and partial WinAnsi maps passed.')
assert.equal(pdfPages(notoSubset(197067,clippedDots.replace('<0244>', '<024400FB>'))).pages[0].text,'شے')

// Rows with small baseline differences, an omitted interior value, and
// labels painted last. Geometry can change layout, never raw page text.
const unevenGrid=sample('BT /F1 10 Tf '+[
  [100,600,'1'],[160,601,'2'],[220,600,'3'],[30,601,'East'],
  [100,580,'4'],[220,581,'5'],[30,580,'West'],
  [100,560,'6'],[160,561,'7'],[220,560,'8'],[30,561,'South']
].map(([x,y,s])=>'1 0 0 1 '+x+' '+y+' Tm ('+s+') Tj').join(' ')+' ET')
const unevenPage=pdfPages(unevenGrid,{layout:'auto'}).pages[0]
assert.equal(unevenPage.text,pdfPages(unevenGrid).pages[0].text)
assert.deepEqual(unevenPage.tables[0],[['East','1','2','3'],['West','4','','5'],['South','6','7','8']])
assert.deepEqual(api.document(unevenGrid).pages[0].tables,unevenPage.tables)
assert.match(toMarkdownBytes(unevenGrid,'pdf',{layout:'auto'}),/West \| 4 \|  \| 5/)
const compact=unicodePage('East 12 15 18\nNorth 23 25 29\nSouth 13 15 17')
assert.deepEqual(pdfPages(compact,{layout:'auto'}).pages[0].tables[0][0],['East','12','15','18'])
const metricsMap='3 beginbfchar <01> <0041> <02> <0042> <03> <0043> endbfchar'
const metricsPage=sample('BT /F1 1 Tf 9 0 0 9 50 700 Tm [<01> -50] TJ 0.85 0 Td [<02> -50] TJ 1.15 0 Td <03> Tj ET',
  '<< /Subtype /Type1 /FirstChar 1 /Widths [800 800 600] /ToUnicode 6 0 R >>',
  ['<< /Length '+metricsMap.length+' >>\nstream\n'+metricsMap+'\nendstream'])
assert.equal(pdfPages(metricsPage).pages[0].text,'AB C')
console.log('Staggered grid rows, empty cells, compact columns and measured glyph advances passed.')
// Kerning is only a correction to measured widths. Without a font map
// a small negative adjustment cannot establish a column boundary.
const noMetrics=sample('BT /F1 1 Tf 9 0 0 9 50 700 Tm [(ABCDEFG) -5] TJ 3.4 0 Td (H) Tj ET')
assert.equal(pdfPages(noMetrics).pages[0].text,'ABCDEFGH')

const readTables = text => pdfPages(unicodePage(text),{layout:'auto'}).pages[0].tables
const ragged = readTables('2024\t2023\t2022\nNorth\t32\t27\t26\nEast\t14\nWest\t19\t17\nSouth\t43\t44\t45\nCentral\t10\t8\nIslands\t4\t5')
assert.deepEqual(ragged[0][0],['','2024','2023','2022'])
assert.deepEqual(ragged[0][2],['East','14','',''])
const transposed = readTables('Totals\tFY 2021\tFY 2022\tFY 2023\nRent\nStaff\nTravel\nFood\n11\n12\n13\n14\n21\n22\n23\n24\n31\n32\n33\n34')
assert.deepEqual(transposed[0][2],['Staff','12','22','32'])
const denseRows = readTables('East\t3\t4\t5\t6\nWest\t7\t8 9\t10\nSouth\t5\t6\t7\t8')
assert.deepEqual(denseRows[0][1],['West','7','8','9','10'])
const formRows = readTables('AR Yes\tNo\tYes\tNo na\nOR Yes\tYes\tYes\tYes 19\nTX Yes\tNo\tYes\tNo na')
assert.deepEqual(formRows[0][1],['OR','Yes','Yes','Yes','Yes','19'])
const grouped = readTables('Books\t14 259\t51\nPens\t1 873\t22\nPaper\t487 201\t29')
assert.deepEqual(grouped[0][1],['Pens','1 873','22'])
const standardHeader='/Encoding StandardEncoding def\neexec'
const standard = sample('BT /F1 12 Tf (ABC) Tj <AEAF> Tj ET',
  '<< /Type /Font /Subtype /Type1 /FontDescriptor 6 0 R >>',
  ['<< /Type /FontDescriptor /FontFile 7 0 R >>',
   '<< /Length '+standardHeader.length+' >>\nstream\n'+standardHeader+'\nendstream'])
assert.equal(pdfPages(standard).pages[0].text,'ABCfifl')
assert.equal(pdfPages(sample('BT /F1 12 Tf (ABC) Tj ET',
  '<< /Type /Font /Subtype /Type3 /Encoding << /Differences [65 /s65 /s66 /s65] >> >>')).pages[0].text,'AB�')
console.log('Sparse years, column-major tables, survey grids, grouped numbers and simple fonts passed.')
const repeatedHeader = readTables('N.Rate\tCI\tN.\tRate\tCI\nEast\t1\t2\t3\t4\t5\t6\nWest\t2\t3\t4\t5\t6\t7')
assert.deepEqual(repeatedHeader[0][0],['','N.','Rate','CI','N.','Rate','CI'])
const tracked=sample('BT /F1 10 Tf 10 700 Td (W) Tj 9.45 0 Td (e) Tj 8 0 Td (e) Tj ET',
  '<< /Type /Font /Subtype /TrueType /Encoding /WinAnsiEncoding /FirstChar 87 /Widths [944 0 0 0 0 0 0 0 0 0 0 0 0 0 444] >>')
assert.equal(pdfPages(tracked).pages[0].text,'We e')

// A stylistic suffix changes the font design, not the underlying glyph.
const alternates = '<< /Type /Font /Subtype /Type1 /Encoding << /Differences [65 /three.tab /seven.tnum_lnum /D.alt /fi.alt /.notdef] >> >>'
assert.equal(pdfPages(sample('BT /F1 12 Tf (ABCDE) Tj ET',alternates)).pages[0].text,'37Dfi�')
const displaced='7 0 0 7 10 100 Tm <004603D6> Tj ET BT 7 0 0 7 8 101 Tm <012102CA005403CF0116> Tj'
assert.ok(pdfPages(notoSubset(197067,displaced)).pages[0].text.endsWith('پ'))
assert.ok(!pdfPages(notoSubset(197067,displaced.replace('8 101','8 70'))).pages[0].text.endsWith('پ'))
const mergedLabels = sample('BT /F1 10 Tf '+[
  [30,640,'Region'],[150,640,'Sales'],[250,640,'Returns'],
  [30,622,'North 12'],[250,622,'3'],
  [30,604,'South'],[150,604,'45'],[250,604,'7'],
  [30,586,'West 96'],[250,586,'2']
].map(([x,y,s])=>'1 0 0 1 '+x+' '+y+' Tm ('+s+') Tj').join(' ')+' ET')
assert.deepEqual(pdfPages(mergedLabels,{layout:'auto'}).pages[0].tables[0],
  [['Region','Sales','Returns'],['North','12','3'],['South','45','7'],['West','96','2']])
assert.equal(pdfPages(mergedLabels,{layout:'auto'}).pages[0].text,pdfPages(mergedLabels).pages[0].text)
const arabicTitles = unicodePage('ةسردم ةنيدم\nمدينة مدرسة')
assert.equal(pdfPages(arabicTitles,{rtl:'auto'}).pages[0].text,'مدينة مدرسة\nمدينة مدرسة')
const joinedUrdu = unicodePage('؟رھگےکنا')
assert.equal(pdfPages(joinedUrdu,{rtl:'auto'}).pages[0].text,'ان کے گھر؟')
assert.equal(pdfPages(joinedUrdu,{rtl:'preserve'}).pages[0].text,'؟رھگےکنا')
const groupedAmounts=readTables('North\n14,900 1,350 0 16,250\nSouth\n1,800 2,700 0 4,500\nEast\n2,225 1,499 0 3,724')
assert.deepEqual(groupedAmounts[0][1],['South','1,800','2,700','0','4,500'])
console.log('Alternate glyphs, displaced marks, bidirectional headings and packed values passed.')

// A partial ToUnicode map wins on conflicts but leaves other Differences usable.
assert.equal(mapped('414243','1 beginbfchar <41> <03A9> endbfchar',
  '/Subtype /Type1 /Encoding << /Differences [65 /A /B /fi] >>'),'ΩBfi')
const sparseGrid=[['Key','Q1','Q2','Q3'],['A','1','','2'],['B','','3','4'],['C','5','6','']]
const sparse=sample(sparseGrid.flatMap((row,i)=>row.map((text,j)=>text?
  'q 1 0 0 1 '+(20+j*80)+' '+(700-i*18)+' cm BT /F1 10 Tf 0 0 Td ('+text+') Tj ET Q':'')).join('\n'))
assert.deepEqual(pdfPages(sparse,{layout:'auto'}).pages[0].tables,[sparseGrid])
assert.equal(toMarkdownBytes(sparse),toMarkdownBytes(sparse,'pdf',{layout:'auto'}))
assert.equal(pdfPages(sparse).pages[0].text,toMarkdownBytes(sparse,'pdf',{layout:'raw'}).trim())
const brokenWord=sample('BT /F1 10 Tf 20 700 Td (a layout lay-) Tj 0 -14 Td (out revisited) Tj ET')
assert.match(toMarkdownBytes(brokenWord),/layout layout revisited/)

const textLines=lines=>sample('BT /F1 10 Tf 25 710 Td '+lines.map(s=>'('+s+') Tj').join(' 0 -15 Td ')+' ET')
const financial=textLines(['First....$1 $2 $3','Second....$4 $5 $6','Third....$7 $8 $9'])
assert.deepEqual(pdfPages(financial,{layout:'auto'}).pages[0].tables,
  [[['First','$1','$2','$3'],['Second','$4','$5','$6'],['Third','$7','$8','$9']]])
assert.match(toMarkdownBytes(financial,'pdf',{layout:'raw'}),/First\.\.\.\./)
const thousands=textLines(['Apples','Pears','Dates'].map(label=>label+'\\t15 400\\t12 300\\t11 200'))
assert.deepEqual(pdfPages(thousands,{layout:'auto'}).pages[0].tables[0][0],['Apples','15 400','12 300','11 200'])
const splitWords=textLines(['inter-','national international','Funding and F unding','MT evaluation and MTevaluation'])
assert.match(toMarkdownBytes(splitWords),/Funding and Funding/)
assert.match(toMarkdownBytes(splitWords),/MT evaluation/)
assert.match(toMarkdownBytes(textLines(['a temperature of -24 degrees'])),/of -24 degrees/)
const caps=textLines(['T','able of contents','where E','B','represents an entity','3.','T','reasury'])
assert.match(toMarkdownBytes(caps),/^Table of contents/)
assert.match(toMarkdownBytes(caps),/B\nrepresents/)
assert.match(toMarkdownBytes(caps),/Treasury/)
assert.doesNotMatch(toMarkdownBytes(textLines(['separate words','A','product'])) ,/Aproduct/)
const headers=sample([
  [140,700,'First'],[140,688,'year'],[240,700,'Second'],[240,688,'year'],[340,700,'Last'],[340,688,'year'],
  [20,674,'Alpha\\t1\\t2\\t3'],[20,660,'Beta\\t4\\t5\\t6'],[20,646,'Gamma\\t7\\t8\\t9']
].map(([x,y,t])=>'BT /F1 10 Tf '+x+' '+y+' Td ('+t+') Tj ET').join('\n'))
assert.deepEqual(pdfPages(headers,{layout:'auto'}).pages[0].tables[0][0],['','First year','Second year','Last year'])
const compounds=textLines(['Online instructions','On line 4','Enter on line 7','Read each line'])
assert.match(toMarkdownBytes(compounds),/On line 4/)
assert.match(toMarkdownBytes(textLines(['off schedule','number of f entries','use of f'])),/of f entries/)

// Two-column summaries can alternate wrapped labels and numeric lines.
const summaryRows='Category\tCount\nNorth\nDistrict\n100\nSouth\n200\nWest\n50\nTotal\t350'
assert.deepEqual(readTables(summaryRows),[[['Category','Count'],['North District','100'],
  ['South','200'],['West','50'],['Total','350']]])
assert.deepEqual(readTables(summaryRows.split('\nTotal')[0]),[])
// Isolated letters at their standard advances, followed by a real space.
const pairFont='<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>'
const isolatedLetters=(gap,scale=100)=>sample(['o','f','a'].map((c,i)=>
  'BT /F1 10 Tf '+scale+' Tz 1 0 0 1 '+[20,20+gap,34][i]+' 650 Tm ('+c+') Tj ET').join('\n'),pairFont)
assert.equal(pdfPages(isolatedLetters(5)).pages[0].text,'of a')
assert.equal(pdfPages(isolatedLetters(8)).pages[0].text,'o f a')
assert.equal(pdfPages(isolatedLetters(5,130)).pages[0].text,'o f a')

// Resource names are local to a dictionary. The same /F1 name denotes
// two encodings before, inside and after a nested form.
const innerText='BT /F1 12 Tf 30 600 Td <80> Tj ET'
const scopedFonts=sample('BT /F1 12 Tf 30 700 Td <80> Tj ET q /Example Do Q BT /F1 12 Tf 30 500 Td <80> Tj ET',mac,[
  '<< /Type /XObject /Subtype /Form /BBox [0 0 500 700] /Resources << /Font << /F1 7 0 R >> >> /Length '+innerText.length+' >>\nstream\n'+innerText+'\nendstream',
  pairFont
],false,'',true)
assert.equal(pdfPages(scopedFonts).pages[0].text.replace(/\s/g,''),'Ä€Ä')

// Damaged, visually ordered Urdu can lose the spaces in place names.
// Use a different CLDR entry from the human-reviewed documents.
const cityVisual = [...'کوسٹاریکا'].reverse().join('')
const placePage = unicodePage('�\n'+cityVisual+' ﺎﺒﺣﺮﻣ')
assert.match(pdfPages(placePage,{rtl:'auto'}).pages[0].text,/کوسٹا ریکا/)
assert.ok(pdfPages(placePage,{rtl:'preserve'}).pages[0].text.includes(cityVisual))
assert.ok(!pdfPages(unicodePage(cityVisual+' ﺎﺒﺣﺮﻣ'),{rtl:'auto'}).pages[0].text.includes('کوسٹا ریکا'))
const ecText=sample('BT /F1 11 Tf <6F1E6365> Tj ET',
  '<< /Subtype /TrueType /BaseFont /ABCDEF+Dcr10 /FontDescriptor 6 0 R >>',['<< /Flags 4 >>'])
assert.equal(pdfPages(ecText).pages[0].text,'office')
const raised=(dy)=>sample('BT /F1 10 Tf 1 0 0 1 25 650 Tm (x) Tj /F1 7 Tf 5 '+dy+' Td (2) Tj ET')
assert.equal(pdfPages(raised(3)).pages[0].text,'x2')
assert.equal(pdfPages(raised(-12)).pages[0].text,'x\n2')
const ranges='10-14 12,000 31.5\n15-19 15,000 45.5\n20-24 16,000 51.0'
assert.deepEqual(readTables(ranges)[0][1],['15-19','15,000','45.5'])
assert.deepEqual(readTables(ranges.split('\n').slice(0,2).join('\n')),[])
const categories='Size\tType\tArea\nPears\tSmall\tGreen\tEast\nApples\tLarge\tRed\tNorth\nPlums\tSmall\tPurple\nLimes\tTiny\tGreen\tSouth'
assert.deepEqual(readTables(categories)[0][0],['','Size','Type','Area'])
assert.deepEqual(readTables(categories)[0][3],['Plums','Small','Purple',''])
const rankings='A\t19\tD\t18\nB\t16\tE\t17\nC\t15\tF\t13\nG\t11 H\t9'
assert.deepEqual(readTables(rankings)[0][3],['G','11','H','9'])
// A tabbed top line spans two columns. Its wrapped last word anchors
// the right edge, leaving room for missing values in either column.
const splitYears=sample([
  [140,700,'First'],[140,688,'year'],[240,700,'Second'],[240,688,'year'],
  [340,700,'Total\\tLast'],[440,688,'year'],
  [20,674,'Alpha'],[140,674,'1'],[340,674,'3'],[440,674,'4'],
  [20,660,'Beta'],[240,660,'6'],[440,660,'8'],
  [20,646,'Gamma'],[140,646,'9'],[240,646,'10'],[440,646,'12'],
  [20,632,'Delta'],[240,632,'14'],[340,632,'15'],[440,632,'16']
].map(([x,y,t])=>'BT /F1 10 Tf '+x+' '+y+' Td ('+t+') Tj ET').join('\n'))
assert.deepEqual(pdfPages(splitYears,{layout:'auto'}).pages[0].tables[0],[
  ['','First year','Second year','Total','Last year'],
  ['Alpha','1','','3','4'],['Beta','','6','','8'],
  ['Gamma','9','10','','12'],['Delta','','14','15','16']
])
console.log('Urdu spacing, Cork encoding, script positions, intervals, categories and sparse headers passed.')
