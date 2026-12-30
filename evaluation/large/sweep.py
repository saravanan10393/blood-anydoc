from pathlib import Path
import sys,subprocess,time,json
tool=sys.argv[1]
assert tool in ('lite','blood')
script=Path(__file__).resolve().with_name('run.mjs')
def run(batch):
    if not batch:return
    try:
        subprocess.run(['node',script,tool,*batch],timeout=240,check=True)
    except (subprocess.CalledProcessError,subprocess.TimeoutExpired) as e:
        if len(batch)==1:
            Path(tool,batch[0]+'.json').write_text(json.dumps({'error':type(e).__name__}))
            return
        m=len(batch)//2
        run(batch[:m])
        run(batch[m:])
while True:
    todo=[p.name for p in sorted(Path('pages').glob('*.pdf')) if (tool!='lite' or not p.name.startswith('DocLayNet-') or p.name<'DocLayNet-00200.pdf') and not Path(tool,p.name+'.json').exists()]
    if not todo:
        if len(sys.argv)<3 or Path('ready').exists():break
        time.sleep(3)
    for i in range(0,len(todo),100):run(todo[i:i+100])
