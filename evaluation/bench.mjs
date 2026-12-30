import fs from 'node:fs'
import {createRequire} from 'node:module'
import {initSync} from '../index.mjs'
const use=createRequire(import.meta.url), which=process.argv[2]
if(!["before","after","lite"].includes(which))throw Error("Expected before, after or lite")
const read=fs.readFileSync
let run
if(which==='lite'){
 const {LiteParse}=use('@llamaindex/liteparse')
 const lp=new LiteParse({ocrEnabled:false,outputFormat:'json',quiet:true})
 run=async bytes=>(await lp.parse(bytes)).pages.map(p=>p.text).join('\n')
} else {
 const engine=initSync(read(which==='before'?'before.wasm':new URL('../docs/anydoc.wasm',import.meta.url)))
 run=(bytes,ext)=>engine.toMarkdownBytes(bytes,ext)
}
fs.mkdirSync(which,{recursive:true})
const files=fs.readdirSync('data').filter(f=>f.endsWith('.pdf')||(which!=='lite'&&/\.(docx|pptx|xlsx)$/.test(f))).sort()
for(const file of files){
 if(process.env.ONLY && process.env.ONLY!==file)continue
 const path=which+'/'+file+'.json'

 const bytes=read('data/'+file), ext=file.split('.').pop()
 const stats={file,bytes:bytes.length,ms:[]}
 try{
  console.log(file)
  const call=()=>run(bytes,ext)
  const out=await call()
  if(!out.trim())throw Error('empty')
  stats.size=out.length
  stats.replacements=(out.match(/�/g)||[]).length
  fs.writeFileSync(which+'/'+file+'.txt',out)
  const n=5
  for(let i=0;i<n;i++){
    const start=performance.now()
    const value=await call()
    stats.ms.push(performance.now()-start)
    if(value!==out)throw Error('unstable')
  }
 }catch(e){stats.error=String(e.message).slice(0,130)}
 fs.writeFileSync(path,JSON.stringify(stats))
}
