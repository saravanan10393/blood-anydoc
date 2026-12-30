// Package the same worker and Wasm module for offline use from a file URL.
import { readFileSync, writeFileSync } from 'node:fs'
const read = p => readFileSync(p,'utf8')
const code = read('index.mjs').replace('export function initSync','function initSync')
const bytes = readFileSync('dist/anydoc.wasm').toString('base64')
const worker = code + '\nconst ready = initSync(Uint8Array.from(atob("'+bytes+'"), c => c.charCodeAt(0)))\n' +
  read('worker.mjs').split('\n').slice(2).join('\n')
const html = read('index.html')
  .replace("let worker", ()=>'const workerURL = URL.createObjectURL(new Blob(['+JSON.stringify(worker)+'],{type:"text/javascript"}))\nlet worker')
  .replace("new Worker('./worker.mjs',{type:'module'})","new Worker(workerURL)")
writeFileSync('dist/anydoc.html',html)
