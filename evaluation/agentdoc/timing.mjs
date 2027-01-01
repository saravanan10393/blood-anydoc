// Run from a scratch directory with the two benchmark dependencies installed.
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {resolve,dirname,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {initSync} from '../../index.mjs'

const [manifest,baseline,prior,outputs]=process.argv.slice(2)
const files=JSON.parse(read(manifest)).samples.filter(r=>r.format==='pdf'&&!r.ocr)
  .map(r=>[r.id,read(join(dirname(manifest),r.file))])
if(files.length!==20)throw Error('Expected 20 digital PDFs')
async function load(pkg,name){
  const base=resolve('node_modules',pkg,name)
  const module=await import(pathToFileURL(base+'.js'))
  module.initSync({module:read(base+'_bg.wasm')})
  return module
}
const shift=await load('@shiftlabs/markit-wasm','markit')
const ever=await load('@everruns/markkit-wasm','markkit_wasm')
const mk=new ever.Markkit({})
const candidate=initSync(read(new URL('../../docs/anydoc.wasm',import.meta.url)))
const previous=initSync(read(baseline))
const last=prior && initSync(read(prior))
const engines={
  ...(last ? {prior:data=>last.toMarkdownBytes(data,'pdf',{layout:'auto'})} : {}),
  old:data=>previous.toMarkdownBytes(data,'pdf',{layout:'auto'}),
  oldraw:data=>previous.toMarkdownBytes(data,'pdf',{layout:'raw'}),
  blood:data=>candidate.toMarkdownBytes(data,'pdf',{layout:'raw'}),
  auto:data=>candidate.toMarkdownBytes(data,'pdf',{layout:'auto'}),
  markit:data=>shift.convert(data,{extension:'.pdf'}).markdown,
  markkit:data=>mk.extractBytes(data,'application/pdf')
}
const keys=Object.keys(engines)
console.log('round,file,tool,ms,characters')
for(let round=0;round<8;round++){
  for(const [i,[file,data]] of files.entries()){
    for(let j=0;j<keys.length;j++){
      const tool=keys[(round+j+i)%keys.length]
      const start=performance.now()
      const result=engines[tool](data)
      const elapsed=performance.now()-start
      if(!result.length)throw Error(tool+' returned no output on '+file)
      if(round===0 && outputs && (tool==='markkit'||tool==='auto')) {
        if(!/^[a-zA-Z0-9_-]+$/.test(file))throw Error('invalid file ID')
        write(join(outputs,file+'.'+tool+'.md'),result)
      }
      console.log([round,file,tool,elapsed.toFixed(6),result.length].join(','))
    }
  }
}
