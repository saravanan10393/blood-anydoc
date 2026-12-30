// Build a self-contained offline demo and static GitHub Pages site from
// the same studio source, worker, recorded results and release binary.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
const read = p => readFileSync(p,'utf8')
const base64 = p => readFileSync(p).toString('base64')
const source = read('studio.mjs')
const samples = {}
for (const [,path] of source.matchAll(/\['[^']+','([^']+\/[^']+)'\]/g)) {
  if (path.startsWith('tests/')) continue
  samples[path] = base64(path.startsWith('demo/') ? path : 'tests/'+path)
}
if (Object.keys(samples).length!==6) throw Error('Missing samples')
const engine = read('index.mjs').replace('export function initSync','function initSync')
const handler = read('worker.mjs').match(/self\.onmessage =[\s\S]+/)[0]
const worker = engine+'\nconst ready = initSync(Uint8Array.from(atob("'+base64('docs/anydoc.wasm')+'"), c => c.charCodeAt(0)))\n' +
  handler
const inline = source.replace(/const getFile =[\s\S]*?let worker,/,()=>[
  'const files = '+JSON.stringify(samples),
  'const readSample = path => Uint8Array.from(atob(files[path]), c=>c.charCodeAt(0))',
  'const benchmark = () => '+JSON.stringify(read('benchmark.txt')),
  'const workerURL = URL.createObjectURL(new Blob(['+JSON.stringify(worker)+'],{type:"text/javascript"}))',
  'const spawn = () => new Worker(workerURL)',
  'let worker,'
].join('\n'))
const html = read('index.html').replace('<script type="module" src="./studio.mjs"></script>',()=>'<script type="module">\n'+inline+'\n</script>')
  .replace('</head>', () => '<!-- Sample font notices\n'+read('demo/FONT-NOTICES.txt').replaceAll('--','—')+'-->\n</head>')
mkdirSync('docs',{recursive:true})
mkdirSync("dist",{recursive:true})
copyFileSync("docs/anydoc.wasm","dist/anydoc.wasm")
writeFileSync('dist/anydoc.html',html)
writeFileSync('docs/index.html',html)
copyFileSync('index.mjs','docs/index.mjs')
writeFileSync('docs/.nojekyll','')
