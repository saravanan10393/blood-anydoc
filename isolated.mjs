// Node transport. Parsing stays inside a disposable zero-import Wasm instance.
import {Worker} from 'node:worker_threads'

export function convertIsolated(data,{timeoutMs=30000,signal,format,json=false,
  layout,rtl,targetPages='',includeNotes=false,includeWordExtras=false,structured=false,maxWords=256,stripHeaders=false}={}) {
  return new Promise((resolve,reject)=>{
    if(!(data instanceof Uint8Array) || !data.length || data.length>32*1024*1024)
      throw RangeError('Expected 1 byte to 32 MiB')
    if(!Number.isInteger(timeoutMs) || timeoutMs<1 || timeoutMs>2147483647)
      throw RangeError('Invalid timeout')
    if(signal?.aborted) throw signal.reason
    if(includeWordExtras && (json || structured)) throw TypeError("Word extras require Markdown")
    if(structured && (json || targetPages || includeNotes || (layout!==undefined && layout!=='raw'))) throw TypeError('Conflicting document options')
    if(json && (includeNotes || (format && format!=='pdf'))) throw TypeError('JSON requires PDF')
    if(!json && targetPages) throw TypeError('targetPages requires JSON')
    const bytes=Uint8Array.from(data)
    const worker=new Worker(new URL('./isolated-worker.mjs',import.meta.url),{
      workerData:{bytes,format,json,layout,rtl,targetPages,includeNotes,includeWordExtras,structured,maxWords,stripHeaders},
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

// Bound in-flight workers and preserve input order. Callers can consume
// results incrementally without retaining an entire batch of outputs.
export async function* convertBatch(inputs,{concurrency=2,...options}={}){
  if(!Number.isInteger(concurrency)||concurrency<1||concurrency>8)
    throw RangeError('Expected concurrency in 1..8')
  const pending=[]
  const local=new AbortController()
  const signal=options.signal ? AbortSignal.any([options.signal,local.signal]) : local.signal
  let index=0
  try {
    for await (const bytes of inputs){
      signal.throwIfAborted()
      const id=index++
      pending.push(convertIsolated(bytes,{...options,signal}).then(
        value=>({index:id,value}),error=>({index:id,error})
      ))
      if(pending.length===concurrency)yield await pending.shift()
    }
    while(pending.length)yield await pending.shift()
  }finally{local.abort()}
}

// Each request owns a disposable Wasm heap. Keep one response batch in
// flight and use a single deadline for the entire iteration.
export async function* pagesIsolated(data,{batchSize=8,signal,timeoutMs=30000,layout='raw',rtl}={}){
  if(!Number.isInteger(batchSize)||batchSize<1||batchSize>256) throw RangeError('Invalid page batch size')
  if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>2147483647) throw RangeError('Invalid timeout')
  if(!(data instanceof Uint8Array)||!data.length||data.length>32*1024*1024) throw RangeError('Expected 1 byte to 32 MiB')
  signal?.throwIfAborted()
  const snapshot=Uint8Array.from(data)
  const end=performance.now()+timeoutMs
  function remaining(){
    signal?.throwIfAborted()
    const ms=Math.ceil(end-performance.now())
    if(ms<=0)throw Object.assign(Error('Conversion timed out'),{code:'TIMEOUT'})
    return ms
  }
  let total=1
  for(let start=1;start<=total;){
    const last=Math.min(total,start+batchSize-1)
    const targetPages=start===last?String(start):start+'-'+last
    const result=await convertIsolated(snapshot,{json:true,targetPages,layout,rtl,signal,timeoutMs:remaining()})
    total=result.totalPages
    for(const page of result.pages){remaining();yield page}
    start=last+1
  }
}
