"""Check the recorded release evidence. --production enforces proposed quality targets."""
from pathlib import Path
import ast, csv, json, hashlib, sys, math

root=Path(__file__).resolve().parent
sha=hashlib.sha256((root.parents[1]/'docs/anydoc.wasm').read_bytes()).hexdigest()
assert sha == ast.literal_eval((root/'corpus.txt').read_text().splitlines()[0])['blood'], 'benchmark the current Wasm'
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
extension=rows('extra/scores.csv')
assert sha == ast.literal_eval((root/'extra/corpus.txt').read_text().splitlines()[0])['blood']
assert len(extension)==5000 and sum(int(r['pages']) for r in extension)==5000
assert {r['file'] for r in extension}=={f'DocLayNet-{i:05d}.pdf' for i in range(10000,15000)}
assert not {r['sha256'] for r in extension}.intersection(r['sha256'] for r in pdfs)
rtl=read('rtl-results.json')
assert {r['file'] for r in rtl}=={r['file'] for r in read('rtl-sources.json')}
assert len(rtl)==26
tables=[r for r in rows('structure.csv') if r['subset']=='data']
assert len({r['file'] for r in tables})==len(tables)==67
assert sum(int(r['expected']) for r in tables)==22349
assert len({r['sha256'] for r in pdfs+extension})==15032
assert sum(int(r['tokens']) for r in pdfs)==5117627
assert sum(int(r['tokens']) for r in extension)==2084005
assert all(r['blood_status'] in ('ok','empty','error') and
           0 <= int(r['blood_matched']) <= min(int(r['tokens']),int(r['blood_output']))
           for r in pdfs+extension)
assert all(0 <= int(r['pairs']) <= min(int(r['expected']), int(r['predicted'])) for r in tables)
# Fixed counts from 2df5333. Refreshing evidence must not move the floors.

checks={
    'pooled token precision':(rate(pdfs+extension,'blood_matched','blood_output'),7117957/7256016,7117957/7256016),
    'additional token recall':(rate(extension,'blood_matched','tokens'),2059830/2084005,.99),
    'additional parse success':(sum(r['blood_status']!='error' for r in extension)/len(extension),1,.999),
    'general token recall':(rate(pdfs,'blood_matched','tokens'),5058127/5117627,.99),
    'general parse success':(sum(r['blood_status']!='error' for r in pdfs)/len(pdfs),1,.999),
    'RTL token recall':(sum(r['blood']['matched'] for r in rtl)/sum(r['reference'] for r in rtl),19473/26456,.99),
    'RTL phrase recovery':(sum(r['blood']['found'] for r in rtl)/sum(r['phrases'] for r in rtl),16/18,.99),
    'table adjacency recall':(rate(tables,'pairs','expected'),20237/22349,.95),
    'table adjacency precision':(rate(tables,'pairs','predicted'),20237/20943,.95),
}
# Score damaged Urdu separately as well as tracking the historical proxy.
manual=read('urdu-results.json')
gold=read('urdu-gold.json')
assert {r['file'] for r in manual}==set(gold) and len(manual)==3
assert sum(r['tokens'] for r in manual)==201 and sum(r['phrases'] for r in manual)==29
extra=read('urdu-extra-results.json')
assert {r['file'] for r in extra}==set(read('urdu-extra.json')) and len(extra)==3
assert sum(r['tokens'] for r in extra)==176 and sum(r['phrases'] for r in extra)==21
rest=[r for r in rtl if r['file'] not in gold]
assert len(rest)==23
audit=read('reading-order.json')
assert len(audit)==26
checks['RTL token recall outside damaged subset']=(sum(r['blood']['matched'] for r in rest)/sum(r['reference'] for r in rest),19108/22508,.99)
checks['manual Urdu token recall']=(sum(r['blood']['matched'] for r in manual)/201,200/201,.99)
checks['manual Urdu phrase recovery']=(sum(r['blood']['ordered'] for r in manual)/29,28/29,.99)
checks['expanded reading order']=(sum(r['blood'] for r in audit)/26,1,.99)
checks['additional manual Urdu token recall']=(sum(r['blood']['matched'] for r in extra)/176,175/176,.99)
checks['additional manual Urdu phrase recovery']=(sum(r['blood']['ordered'] for r in extra)/21,20/21,.99)
# Keep the small digital Markdown benchmark separate from page token
# agreement. A scan has no usable text layer for this engine.
agent = read('../agentdoc/scores.json')
assert agent['wasm'] == sha, 'refresh AgentDocBench for the current Wasm'
digital = [modes['auto'] for name,modes in agent['scores'].items()
           if name.endswith('.pdf') and not name.startswith('scan-')]
assert len(agent['scores']) == 52 and len(digital) == 20
for metric, floor, target in [('document_score',.93318,.95), ('text_f1',.978285,.99),
                               ('sentences',.955952380952381,.95), ('table_cells_f1',.8083055555555556,.85)]:
    values = [r[metric] for r in digital if metric in r]
    assert len(values) == (18 if metric == 'table_cells_f1' else 20)
    checks['AgentDocBench '+metric] = (sum(values)/len(values),floor,target)
failed=[]
for k,(value,floor,target) in checks.items():
    print(f'{k} {value:.2%} (candidate floor {floor:.4%}, production target {target:.1%})')
    if k=='RTL token recall' and '--legacy' in sys.argv:
        floor=max(floor,.84)
    required=max(target,floor) if '--production' in sys.argv else floor
    if not math.isfinite(value) or value > 1 or value+1e-12 < required:
        failed.append(k)
if failed:
    raise SystemExit('Below threshold: '+', '.join(failed))
