const el = id => document.getElementById(id)
const samples = [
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
const readSample = async path => (await getFile('tests/'+path)).arrayBuffer()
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
async function run(file, sample, button, json=false, reuse=false) {
  if (!reuse) {
    el('pdfTools').hidden = true
    el('range').value = ''
    el('rtl').value = 'auto'
  }
  el('format').textContent = json ? 'Page JSON' : 'Markdown'
  el('mode').textContent = json ? 'Markdown' : 'Page JSON'
  el('save').textContent = json ? 'Download .json' : 'Download .md'
  const id = ++sequence
  reset()
  for (const b of el('samples').querySelectorAll('button')) b.classList.toggle('active', b===button)
  const name = sample ? sample.split('/').pop() : file.name
  el('name').textContent = name
  try {
    if (sample) file = new File([await readSample(sample)],name)
    if (sequence !== id) return
    current = {file,button,json}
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
el('rtl').onchange = el('layout').onchange = () => run(current.file,null,current.button,current.json,true)
el('mode').onclick = () => run(current.file,null,current.button,!current.json,true)
el('pdfTools').onsubmit = event => {
  event.preventDefault()
  run(current.file,null,current.button,true,true)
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
  b.onclick=()=>run(null,path,b)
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
