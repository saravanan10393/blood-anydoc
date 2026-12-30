// Node transport. Parsing stays inside a disposable zero-import Wasm instance.
import {Worker} from 'node:worker_threads'

export function convertIsolated(data,{timeoutMs=30000,signal,format,json=false,
  layout='raw',targetPages='',includeNotes=false}={}) {
  return new Promise((resolve,reject)=>{
    if(!(data instanceof Uint8Array) || !data.length || data.length>32*1024*1024)
      throw RangeError('Expected 1 byte to 32 MiB')
    if(!Number.isInteger(timeoutMs) || timeoutMs<1 || timeoutMs>2147483647)
      throw RangeError('Invalid timeout')
    if(signal?.aborted) throw signal.reason
    if(json && (includeNotes || (format && format!=='pdf'))) throw TypeError('JSON requires PDF')
    if(!json && targetPages) throw TypeError('targetPages requires JSON')
    const bytes=Uint8Array.from(data)
    const worker=new Worker(new URL('./isolated-worker.mjs',import.meta.url),{
      workerData:{bytes,format,json,layout,targetPages,includeNotes},
      transferList:[bytes.buffer],execArgv:[],
      resourceLimits:{maxOldGenerationSizeMb:384}
    })
    let done=false
    function finish(err,value){
      if(done)return
      done=true
      clearTimeout(timer)
      signal?.removeEventListener('abort',abort)
      void worker.terminate()
      if(err) reject(err)
      else resolve(value)
    }
    const abort=()=>finish(signal.reason || Error('Conversion aborted'))
    const timer=setTimeout(()=>finish(Object.assign(Error('Conversion timed out'),{code:'TIMEOUT'})),timeoutMs)
    signal?.addEventListener('abort',abort,{once:true})
    worker.once('error',finish)
    worker.once('exit',code=>finish(Error('Worker exited before returning a result ('+code+')')))
    worker.once('message',({error,code,value})=>finish(error?Object.assign(Error(error),{code}):null,value))
  })
}
