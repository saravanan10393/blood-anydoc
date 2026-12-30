import {readFileSync as read} from 'node:fs'
import {createRequire} from 'node:module'
import {join} from 'node:path'
import {initSync} from '../index.mjs'
const {LiteParse}=createRequire(import.meta.url)('@llamaindex/liteparse')
const lite=new LiteParse({ocrEnabled:false,outputFormat:'json',quiet:true})
const engine=initSync(read('docs/anydoc.wasm'))
const folder=process.argv[2]
const med=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)]
const results=[]
for(const {file,order,lines} of JSON.parse(read(join(folder,'truth.json')))){
  const bytes=read(join(folder,file))
  const page=engine.pdfPages(bytes,{rtl:'auto'}).pages[0]
  const record={file,lines:lines.length,uncertain:!!page.rtlOrderUncertain,inferred:!!page.rtlPageInference}
  for(const [name,parse] of Object.entries({
    auto:()=>engine.pdfPages(bytes,{rtl:'auto'}).pages[0].text,
    explicit:()=>engine.pdfPages(bytes,{rtl:order}).pages[0].text,
    lite:async()=>(await lite.parse(bytes)).pages[0].text
  })){
    const got=(await parse()).split('\n').map(s=>s.trim()).filter(Boolean)
    record[name+'OutputLines']=got.length
    record[name]=lines.filter((line,i)=>line===got[i]).length
    if(process.env.DEBUG && name!=='lite') lines.forEach((line,i)=>{
      if(line!==got[i]) console.error(file,name,line,'=>',got[i])
    })
    const times=[]
    for(let i=0;i<11;i++){
      const start=performance.now()
      await parse()
      times.push(performance.now()-start)
    }
    record[name+'Ms']=+med(times).toFixed(3)
  }
  results.push(record)
}
console.log(JSON.stringify(results,null,2))
