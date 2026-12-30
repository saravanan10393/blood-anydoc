const el = id => document.getElementById(id)
const samples = [
  ['Table PDF','demo/inventory.pdf'],
  ['Urdu PDF','demo/urdu.pdf'],
  ['DOCX','docx/handmade-outline.docx'],
  ['CSV','csv/sheet.csv'],
  ['XLSX','xlsx/handmade-merged.xlsx'],
  ['Mixed PDF','pdf/handmade-mixed.pdf']
]
const getFile = async path => {
  const response = await fetch(path)
  if (!response.ok) throw Error('Cannot load '+path)
  return response
}
const readSample = async path => (await getFile(path.startsWith('demo/')?path:'tests/'+path)).arrayBuffer()
const benchmark = async () => (await getFile('benchmark.txt')).text()
const spawn = () => new Worker('./worker.mjs',{type:'module'})
let worker, timer, result, current, sequence = 0
const save = el('save')
function reset() {
  clearTimeout(timer)
  worker?.terminate()
  if (save.hasAttribute('href')) URL.revokeObjectURL(save.href)
  save.removeAttribute('href')
  save.hidden = true
  el('copy').disabled = true
  el('copy').textContent = 'Copy'
  el('preview').textContent = ''
  el('status').textContent = 'Converting…'
  result = ''
}
function error(message) {
  clearTimeout(timer)
  worker?.terminate()
  el('status').textContent = 'Conversion failed'
  el('preview').textContent = message
}
async function run(file, sample, button, json=false, reuse=false, grid=false) {
  el('cells').replaceChildren()
  el('cells').hidden = true
  el('preview').hidden = false
  el('preview').removeAttribute('lang')
  for (const [id,on] of [['grid',grid],['mode',json&&!grid],['markdown',!json]]) {
    el(id).classList.toggle('active',on)
    el(id).setAttribute('aria-pressed',String(on))
  }
  if (!reuse) {
    el('pdfTools').hidden = true
    el('range').value = ''
    el('rtl').value = 'auto'
    el('layout').value = 'auto'
  }
  el('format').textContent = grid ? 'Tables' : json ? 'Page JSON' : 'Markdown'
  el('save').textContent = json ? 'Download .json' : 'Download .md'
  const id = ++sequence
  reset()
  for (const b of el('samples').querySelectorAll('button')) b.classList.toggle('active', b===button)
  const name = sample ? sample.split('/').pop() : file.name
  el('name').textContent = name
  try {
    if (sample) file = new File([await readSample(sample)],name)
    if (sequence !== id) return
    current = {file,button,json,grid}
    worker = spawn()
    worker.onerror = () => { if (sequence===id) error('Could not start the conversion worker.') }
    worker.onmessage = ({data}) => {
      if (sequence!==id) return
      clearTimeout(timer)
      worker.terminate()
      el('pdfTools').hidden = !data.pdf
      if(data.error) return error(data.error)
      result = data.text
      el('status').textContent = data.ms.toFixed(2)+' ms · '+result.length.toLocaleString()+' chars'
      el('preview').textContent = result.slice(0,100000)+(result.length>100000?'\n… Preview truncated. Download the complete output below.':'')
      if (grid) {
        const records = JSON.parse(result).pages
        const host = el('cells')
        el('preview').hidden = true
        host.hidden = false
        let count = 0
        for (const page of records) {
          for (const [index,rows] of (page.tables||[]).entries()) {
            if (count >= 5) break
            const table=document.createElement('table')
            table.createCaption().textContent='Page '+page.pageNum+' · Table '+(index+1)
            for(const [i,row] of rows.slice(0,50).entries()){
              const tr=table.insertRow()
              for(const cell of row){
                const td=document.createElement(i?'td':'th')
                td.dir='auto'
                td.textContent=cell.slice(0,300)
                tr.append(td)
              }
            }
            host.append(table)
            count++
          }
          if(count>=5)break
        }
        const note=document.createElement('p')
        note.className='note'
        note.textContent=count?'Preview up to 5 tables, 50 rows each. Copy or download the full page JSON.':'No tables detected. Try Auto layout or Prefer tables.'
        host.append(note)
      } else if(!json && button?.textContent==='Urdu PDF') el('preview').lang='ur'
      el('copy').disabled = false
      save.href = URL.createObjectURL(new Blob([result],{type:json?'application/json':'text/markdown'}))
      save.download = name+(json?'.json':'.md')
      save.hidden = false
    }
    timer=setTimeout(()=>{ if(sequence===id) error('Conversion timed out after 30 seconds.') },30000)
    worker.postMessage({file,json,rtl:el('rtl').value,layout:el('layout').value,targetPages:el('range').value.trim()})
  } catch(e) { if (sequence===id) error(e.message) }
}
el('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(result); el('copy').textContent='Copied' }
  catch { el('copy').textContent='Copy unavailable' }
}
el('rtl').onchange = el('layout').onchange = () => run(current.file,null,current.button,current.json,true,current.grid)
el('markdown').onclick = () => {
  el('range').value=''
  run(current.file,null,current.button,false,true)
}
el('grid').onclick = () => run(current.file,null,current.button,true,true,true)
el('mode').onclick = () => run(current.file,null,current.button,true,true)
el('pdfTools').onsubmit = event => {
  event.preventDefault()
  run(current.file,null,current.button,true,true,current.grid)
}
el('choose').onclick = () => el('file').click()
el('file').onchange = e => { if(e.target.files[0]) run(e.target.files[0]); e.target.value='' }
const drop = el('drop')
drop.ondragover = e => {e.preventDefault();drop.classList.add('hover')}
drop.ondragleave = () => drop.classList.remove('hover')
drop.ondrop = e => {
  e.preventDefault()
  drop.classList.remove('hover')
  if(e.dataTransfer.files[0]) run(e.dataTransfer.files[0])
}
for(const [label,path] of samples) {
  const b=document.createElement('button')
  b.textContent=label
  b.onclick=()=>run(null,path,b,label==='Table PDF',false,label==='Table PDF')
  el('samples').append(b)
}
el('samples').querySelector('button').click()
try {
  const rows = (await benchmark()).trim().split('\n').slice(1).reverse().map(r=>r.split(' '))
  rows.forEach(([name],i)=>el('cases').add(new Option(name,i)))
  const draw = () => {
    const [,,rust,blood,ratio]=rows[el('cases').selectedIndex]
    el('speed').textContent=ratio.replace('x','×')+' speedup'
    const max=Math.max(+rust,+blood)
    for(const [cell,bar,n] of [['rust','slow',rust],['blood','fast',blood]]) {
      el(cell).textContent=max>=1000 ? (n/1000).toFixed(3)+' ms' : n+' µs'
      el(bar).style.width=(n/max*100)+'%'
    }
  }
  el('cases').onchange=draw
  draw()
} catch { el('speed').textContent='Results unavailable' }

for(const button of document.querySelectorAll('[data-sample]')){
  button.onclick=()=>{
    el('samples').querySelectorAll('button')[Number(button.dataset.sample)].click()
    el('studio').scrollIntoView()
  }
}
const film = el('film')
const movie = el('movie')
const base = location.protocol==='file:' ? 'https://saravanan10393.github.io/blood-anydoc/' : './'
const media = base + (typeof files==='undefined' && location.protocol!=='file:'?'docs/':'')+'demo.mp4'
el('downloadFilm').href=media
el('watch').onclick=()=>{
  film.showModal()
  if (!movie.hasAttribute('src')) movie.src=media
  movie.play().catch(()=>{})
}
el('close').onclick=()=>film.close()
film.onclose=()=>movie.pause()
film.onclick=e=>{if(e.target===film)film.close()}
el('textDemo').onclick=()=>{film.close();el('transcript').open=true}
if (location.protocol==='file:'){
  el('watch').title='Video playback requires a connection. The samples work offline.'
  for(const link of document.querySelectorAll('#developers a[download]')){
    link.href=base+link.getAttribute('href')
  }
}
const setup=`import { readFileSync } from 'node:fs'
import { initSync } from './index.mjs'

const engine = initSync(readFileSync('./anydoc.wasm'))
const bytes = readFileSync(process.argv[2])
`
const examples=[
  [setup+`const report = engine.pdfPages(bytes, {
  layout: 'auto', rtl: 'auto'
})
for (const page of report.pages) {
  for (const table of page.tables) console.table(table)
}`, 'Empty strings represent missing cells. Use layout “tables” to favor tables or “columns” for multi-column prose. Check inferred rows against the original.'],
  [setup+`const report = engine.pdfPages(bytes, {
  rtl: 'auto', targetPages: '1'
})
const page = report.pages[0]
console.log(page.text)
if (page.rtlOrderUncertain) console.warn('Review reading order')`, 'Use “logical” if the file already stores text in reading order. Use “visual-rtl” for right-to-left paragraphs painted from left to right.'],
  [setup+`const type = process.argv[2].endsWith('.csv') ? 'csv' : undefined
console.log(engine.toMarkdownBytes(bytes, type))`, 'Pass a .docx, .xlsx, .epub or another supported file instead of report.pdf. Delimited text needs the CSV hint.'],
  [setup+`const doc = engine.document(bytes, 'pdf', {
  maxWords: 160, rtl: 'auto'
})
for (const page of doc.pages) console.log(page.chunks)`, 'Use the structured API for retrieval chunks, positioned text and page-level diagnostics.'],
  [`import { initSync } from './index.mjs'

const response = await fetch('./anydoc.wasm')
const engine = initSync(await response.arrayBuffer())
document.querySelector('input').onchange = async event => {
  const file = event.target.files[0]
  if (!file) return
  const bytes = new Uint8Array(await file.arrayBuffer())
  console.log(engine.toMarkdownBytes(bytes, 'pdf', {
    layout: 'auto', rtl: 'auto'
  }))
}`, 'Serve the files over HTTP. Add a file input and load this module after it. Use a Web Worker for large files, as the studio does.'],
  [`from pathlib import Path
from blood_anydoc import Engine

engine = Engine()
report = engine.document(Path("report.pdf").read_bytes(), max_words=128)
print(report["pages"][0]["chunks"])`, 'From the repository checkout, install wasmtime==36.0.0 and add the bindings directory to PYTHONPATH. Put report.pdf next to read.py and run python read.py there.']
]
const exampleButtons=el('examples').querySelectorAll('button')
exampleButtons.forEach((btn,i)=>{
  btn.onclick=()=>{
    for(const b of exampleButtons){
      b.setAttribute('aria-pressed',String(b===btn))
      b.classList.toggle('active',b===btn)
    }
    el('filename').textContent=i===5?'read.py':i===4?'browser.mjs':'read.mjs'
    el('code').textContent=examples[i][0]
    el('hint').textContent=examples[i][1]
    el('copyCode').textContent='Copy code'
  }
})
exampleButtons[0].click()
el('copyCode').onclick=async()=>{
  try{await navigator.clipboard.writeText(el('code').textContent);el('copyCode').textContent='Copied'}
  catch{el('copyCode').textContent='Select code to copy'}
}
