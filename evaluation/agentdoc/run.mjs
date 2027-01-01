// Input manifest and extracted Markdown stay outside the checkout.
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {initSync} from '../../index.mjs'
const [manifest,dir,wasm='docs/anydoc.wasm']=process.argv.slice(2)
const api=initSync(read(wasm))
mkdirSync(dir,{recursive:true})
for(const {id,format,path} of JSON.parse(read(manifest))){
  if(!/^[a-zA-Z0-9_-]+$/.test(id)||!/^[a-z0-9]+$/.test(format))throw Error('invalid document id')
  const bytes=read(path)
  const result={}
  for(const layout of format==='pdf'?['raw','auto']:['raw']){
    try{result[layout]=api.toMarkdownBytes(bytes,format,{layout})}
    catch(error){
      if(error instanceof WebAssembly.RuntimeError)throw error
      result[layout+'Error']=String(error)
    }
  }
  write(join(dir,id+'.'+format+'.json'),JSON.stringify(result))
}
