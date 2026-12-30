// One timed parse each after process warmup. Alternate order per file.
import {readFileSync as read,readdirSync,mkdirSync,writeFileSync,existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {initSync} from '../../index.mjs'
const {LiteParse}=createRequire(import.meta.url)('@llamaindex/liteparse')
const lite=new LiteParse({ocrEnabled:false,outputFormat:'json',quiet:true})
const blood=initSync(read(process.env.PAIRED_WASM||new URL('../../docs/anydoc.wasm',import.meta.url)))
const engines={
  blood:bytes=>blood.pdfPages(bytes),
  lite:bytes=>lite.parse(bytes)
}
mkdirSync('paired',{recursive:true})
function selected(file) {
  if (!file.endsWith('.pdf')) return false
  const extended=file.startsWith('DocLayNet-') && file>='DocLayNet-00200.pdf'
  return extended === (process.env.EXTENDED==='1')
}
const files=['pages','replay'].flatMap(dir=>readdirSync(dir).sort()
  .filter(selected).map(f=>[dir,f]))
for(const engine of Object.values(engines))await engine(read('pages/DocLayNet-00000.pdf'))
for(const [i,[dir,name]] of files.entries()){
  if(i%Number(process.env.SHARDS||1)!==Number(process.env.SHARD||0))continue
  const path='paired/'+name+'.json'
  if(existsSync(path))continue
  const result={}
  for(const key of i%2?['lite','blood']:['blood','lite']){
    const b=read(dir+'/'+name)
    const start=performance.now()
    try{
      const pages=(await engines[key](b)).pages
      result[key]={ms:performance.now()-start,text:pages.map(p=>p.text)}
    }catch(e){result[key]={error:String(e.message).slice(0,120),text:[]}}
  }
  writeFileSync(path,JSON.stringify(result))
}
