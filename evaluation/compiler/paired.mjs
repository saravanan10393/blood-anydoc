// Alternate the first engine on each PDF and each pass. The sample spans
// both DocLayNet splits. Input reads and warmup are outside timed calls.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {initSync} from '../../index.mjs'
const [oldWasm,newWasm,base,extra]=process.argv.slice(2)
const small=process.argv[6]==='small'
const stride=small?150:10
const passes=small?20:6
const engines=[oldWasm,newWasm].map(f=>initSync(readFileSync(f)))
function median(a){
  a.sort((x,y)=>x-y)
  return (a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2
}
const ratios=[]
for(let pass=-1;pass<passes;pass++){
  const times=[[],[]]
  for(let i=0;i<(pass<0?1000:15000);i+=stride){
    const bytes=readFileSync(join(i<10000?base:extra,'DocLayNet-'+String(i).padStart(5,'0')+'.pdf'))
    const first=(i/stride+pass+2)%2
    for(const j of [first,1-first]){
      const start=performance.now()
      engines[j].pdfPages(bytes,{rtl:'auto'})
      times[j].push(performance.now()-start)
    }
  }
  if(pass>=0){
    const ratio=median(times[1].map((v,i)=>v/times[0][i]))
    ratios.push(ratio)
    console.log(JSON.stringify({pass,oldMs:median(times[0]),newMs:median(times[1]),ratio}))
  }
}
console.log(JSON.stringify({medianPairedRatio:median(ratios)}))
