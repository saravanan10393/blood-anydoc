import {parentPort,workerData} from 'node:worker_threads'
import {readFileSync} from 'node:fs'
import {initSync} from './index.mjs'
try {
  const engine=initSync(readFileSync(new URL('./docs/anydoc.wasm',import.meta.url)))
  const {bytes,json,format}=workerData
  const value=workerData.structured ? engine.document(bytes,format,workerData) : json ? engine.pdfPages(bytes,workerData) : engine.toMarkdownBytes(bytes,format,workerData)
  parentPort.postMessage({value})
} catch(error){
  parentPort.postMessage({error:error.message,code:error.code})
}
