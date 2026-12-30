// Run inside a private corpus directory. No document text is checked in.
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {initSync} from '../../index.mjs'
const which=process.argv[2],files=process.argv.slice(3)
const read=fs.readFileSync
let parse
if(which==='lite'){
 const {LiteParse}=createRequire(import.meta.url)('@llamaindex/liteparse')
 const engine=new LiteParse({ocrEnabled:false,outputFormat:'json',quiet:true})
 parse=async b=>(await engine.parse(b)).pages.map(p=>p.text)
}else if(which==='blood'){
 const engine=initSync(read(new URL('../../docs/anydoc.wasm',import.meta.url)))
 parse=b=>engine.pdfPages(b).pages.map(p=>p.text)
}else throw Error('Expected lite or blood')
fs.mkdirSync(which,{recursive:true})
for(const f of files){
 const file=which+'/'+f+'.json'
 if(fs.existsSync(file))continue
 const b=read('pages/'+f)
 const t=performance.now()
 let result
 try{
  const text=await parse(b)
  result={ms:performance.now()-t,text}
 }catch(err){result={error:String(err.message).slice(0,160)}}
 fs.writeFileSync(file+'.tmp',JSON.stringify(result))
 fs.renameSync(file+'.tmp',file)
}
