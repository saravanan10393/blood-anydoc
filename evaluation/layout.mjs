import {readFileSync, readdirSync, mkdirSync, writeFileSync} from 'node:fs'
import {initSync} from '../index.mjs'
const engine=initSync(readFileSync(process.env.WASM ?? new URL('../docs/anydoc.wasm',import.meta.url)))
for(const folder of ['data','holdout','validation']){
  const dir='analysis/'+folder
  mkdirSync(dir,{recursive:true})
  for(const name of readdirSync(folder).filter(f=>f.endsWith('.pdf')).sort()){
    let output
    const bytes=readFileSync(folder+'/'+name)
    try{
      const result=engine.pdfPages(bytes,{layout:'auto'})
      const raw=engine.pdfPages(bytes)
      if(result.pages.some((p,i)=>p.text!==raw.pages[i].text)) throw Error('Layout changed page text')
      output=result
    } catch(error){
      if(error.code!=='PDF_READ_ERROR' && error.message!=='Invalid document or size limit') throw error
      output={error:error.message,pages:[]}
    }
    writeFileSync(dir+'/'+name+'.json',JSON.stringify(output))
  }
}
