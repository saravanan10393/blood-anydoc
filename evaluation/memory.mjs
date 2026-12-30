import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {initSync} from '../index.mjs'
const [wasm,path]=process.argv.slice(2)
const engine=initSync(readFileSync(wasm))
const bytes=readFileSync(path)
const t=performance.now()
const result=engine.toMarkdownBytes(bytes,'xlsx')
console.log(JSON.stringify({ms:performance.now()-t,peakKiB:process.resourceUsage().maxRSS,
  chars:result.length,sha256:createHash('sha256').update(result).digest('hex')}))
