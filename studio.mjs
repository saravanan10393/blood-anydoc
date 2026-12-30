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
let worker, markdown, sequence = 0
const save = el('save')
function reset() {
  worker?.terminate()
  if (save.hasAttribute('href')) URL.revokeObjectURL(save.href)
  save.removeAttribute('href')
  save.hidden = true
  el('copy').disabled = true
  el('copy').textContent = 'Copy'
  el('preview').textContent = ''
  el('status').textContent = 'Converting…'
  markdown = ''
}
function error(message) {
  worker?.terminate()
  el('status').textContent = 'Conversion failed'
  el('preview').textContent = message
}
async function run(file, sample, button) {
  const id = ++sequence
  reset()
  for (const b of el('samples').querySelectorAll('button')) b.classList.toggle('active', b===button)
  const name = sample ? sample.split('/').pop() : file.name
  el('name').textContent = name
  try {
    if (sample) file = new File([await readSample(sample)],name)
    if (sequence !== id) return
    worker = spawn()
    worker.onerror = () => { if (sequence===id) error('Could not start the conversion worker.') }
    worker.onmessage = ({data}) => {
      if (sequence!==id) return
      worker.terminate()
      if(data.error) return error(data.error)
      markdown = data.markdown
      el('status').textContent = data.ms.toFixed(2)+' ms · '+markdown.length.toLocaleString()+' chars'
      el('preview').textContent = markdown.slice(0,100000)+(markdown.length>100000?'\n… Preview truncated. Download the complete Markdown below.':'')
      el('copy').disabled = false
      save.href = URL.createObjectURL(new Blob([markdown],{type:'text/markdown'}))
      save.download = name+'.md'
      save.hidden = false
    }
    worker.postMessage(file)
  } catch(e) { if (sequence===id) error(e.message) }
}
el('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(markdown); el('copy').textContent='Copied' }
  catch { el('copy').textContent='Copy unavailable' }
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
