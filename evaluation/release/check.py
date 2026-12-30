"""Check the recorded release evidence. --production enforces proposed quality targets."""
from pathlib import Path
import csv, json, hashlib, sys

root=Path(__file__).resolve().parent
sha=hashlib.sha256((root.parents[1]/'docs/anydoc.wasm').read_bytes()).hexdigest()
assert sha in (root/'corpus.txt').read_text().splitlines()[0], 'benchmark the current Wasm'
def rows(name):
    with (root/name).open() as source:
        return list(csv.DictReader(source))
def read(name):
    return json.loads((root/name).read_text())
def rate(items,a,b):
    return sum(int(r[a]) for r in items)/sum(int(r[b]) for r in items)
pdfs=rows('scores.csv')
assert len({r['file'] for r in pdfs})==len(pdfs)==10032
assert sum(int(r['pages']) for r in pdfs)==11966
rtl=read('rtl-results.json')
assert {r['file'] for r in rtl}=={r['file'] for r in read('rtl-sources.json')}
assert len(rtl)==26
tables=[r for r in rows('structure.csv') if r['subset']=='data']
assert len(tables)==67
checks={
    'general token recall':(rate(pdfs,'blood_matched','tokens'),.969,.99),
    'general parse success':(sum(r['blood_status']!='error' for r in pdfs)/len(pdfs),.999,.999),
    'RTL token recall':(sum(r['blood']['matched'] for r in rtl)/sum(r['reference'] for r in rtl),.84,.99),
    'RTL phrase recovery':(sum(r['blood']['found'] for r in rtl)/sum(r['phrases'] for r in rtl),.60,.99),
    'table adjacency recall':(rate(tables,'pairs','expected'),.70,.95),
    'table adjacency precision':(rate(tables,'pairs','predicted'),.92,.95),
}
failed=[]
for k,(value,floor,target) in checks.items():
    print(f'{k} {value:.2%} (candidate floor {floor:.1%}, production target {target:.1%})')
    if value < (target if '--production' in sys.argv else floor):
        failed.append(k)
if failed:
    raise SystemExit('Below threshold: '+', '.join(failed))
