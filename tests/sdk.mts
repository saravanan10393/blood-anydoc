import {initSync} from 'blood-anydoc'
import {convertBatch,convertIsolated,pagesIsolated} from 'blood-anydoc/isolated'
const bytes=new Uint8Array()
const api=initSync(bytes)
const doc=api.document(bytes,'pdf',{rtl:'auto'})
if(doc.format==='pdf') console.log(doc.pages[0].runs[0].direction)
const text:string=await convertIsolated(bytes,{format:'docx',includeWordExtras:true})
const structured=await convertIsolated(bytes,{structured:true})
for await(const page of pagesIsolated(bytes,{batchSize:2})) console.log(page.text)
for await(const item of convertBatch([bytes])) console.log(item.index)
console.log(text,structured.schemaVersion)
// @ts-expect-error unsupported direction
api.pdfPages(bytes,{rtl:'reverse'})
