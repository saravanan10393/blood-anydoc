// Run each engine independently in a private directory containing pages/.
import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync,renameSync} from 'node:fs'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {initSync} from '../../index.mjs'
const engine=process.argv[2]
const wasm=readFileSync(process.env.WASM || new URL('../../docs/anydoc.wasm',import.meta.url))
const lite=engine==='lite'
if(!['lite','blood','baseline'].includes(engine)) throw Error('Expected lite, baseline or blood')
const api=lite ? new (createRequire(import.meta.url)('@llamaindex/liteparse').LiteParse)({ocrEnabled:false,outputFormat:'json',quiet:true}):initSync(wasm)
const hash=b=>createHash('sha256').update(b).digest('hex')
const run=b=>lite?api.parse(b):api.pdfPages(b,{rtl:'auto'})
const version=lite?'lite-2.26.0':hash(wasm)
mkdirSync(engine,{recursive:true})
const files=readdirSync('pages').filter(f=>f.endsWith('.pdf')).sort()
await run(readFileSync('pages/'+(files.includes('DocLayNet-00000.pdf')?'DocLayNet-00000.pdf':files[0])))
for(const [i,f] of files.entries()){
  if(i%Number(process.env.SHARDS||1)!==Number(process.env.SHARD||0))continue
  const path=engine+'/'+f+'.json',b=readFileSync('pages/'+f)
  const sha256=hash(b)
  if(existsSync(path)){
    const old=JSON.parse(readFileSync(path))
    if(old.version===version && old.sha256===sha256)continue
  }
  let result={version,sha256,text:[]}
  try{
    const start=performance.now()
    const pages=(await run(b)).pages
    result.ms=performance.now()-start
    result.text=pages.map(p=>p.text)
  }catch(e){result.error=e.message.slice(0,150)}
  writeFileSync(path+'.tmp',JSON.stringify(result))
  renameSync(path+'.tmp',path)
}
