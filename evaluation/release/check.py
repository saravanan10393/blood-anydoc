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
extension=rows('extra/scores.csv')
assert sha in (root/'extra/corpus.txt').read_text().splitlines()[0]
assert len(extension)==5000 and sum(int(r['pages']) for r in extension)==5000
assert {r['file'] for r in extension}=={f'DocLayNet-{i:05d}.pdf' for i in range(10000,15000)}
assert not {r['sha256'] for r in extension}.intersection(r['sha256'] for r in pdfs)
rtl=read('rtl-results.json')
assert {r['file'] for r in rtl}=={r['file'] for r in read('rtl-sources.json')}
assert len(rtl)==26
tables=[r for r in rows('structure.csv') if r['subset']=='data']
assert len(tables)==67
checks={
    'additional token recall':(rate(extension,'blood_matched','tokens'),.969,.99),
    'additional parse success':(sum(r['blood_status']!='error' for r in extension)/len(extension),.999,.999),
    'general token recall':(rate(pdfs,'blood_matched','tokens'),.969,.99),
    'general parse success':(sum(r['blood_status']!='error' for r in pdfs)/len(pdfs),.999,.999),
    'RTL token recall':(sum(r['blood']['matched'] for r in rtl)/sum(r['reference'] for r in rtl),.84,.99),
    'RTL phrase recovery':(sum(r['blood']['found'] for r in rtl)/sum(r['phrases'] for r in rtl),.60,.99),
    'table adjacency recall':(rate(tables,'pairs','expected'),.70,.95),
    'table adjacency precision':(rate(tables,'pairs','predicted'),.92,.95),
}
# Preserve the historical results in the production decision. For
# candidate testing, compare the three PDFs with broken ToUnicode
# against manually transcribed passages. Also retain a separate floor
# for the other 23, so high scores there cannot mask Urdu regressions.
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
checks['RTL token recall outside damaged subset']=(sum(r['blood']['matched'] for r in rest)/sum(r['reference'] for r in rest),.84,.99)
checks['manual Urdu token recall']=(sum(r['blood']['matched'] for r in manual)/201,.84,.99)
checks['manual Urdu phrase recovery']=(sum(r['blood']['ordered'] for r in manual)/29,.60,.99)
checks['expanded reading order']=(sum(r['blood'] for r in audit)/26,.60,.99)
checks['additional manual Urdu token recall']=(sum(r['blood']['matched'] for r in extra)/176,.84,.99)
checks['additional manual Urdu phrase recovery']=(sum(r['blood']['ordered'] for r in extra)/21,.60,.99)
# Keep the small digital Markdown benchmark separate from page token
# agreement. A scan has no usable text layer for this engine.
agent = read('../agentdoc/scores.json')
assert agent['wasm'] == sha, 'refresh AgentDocBench for the current Wasm'
digital = [modes['auto'] for name,modes in agent['scores'].items()
           if name.endswith('.pdf') and not name.startswith('scan-')]
assert len(agent['scores']) == 52 and len(digital) == 20
for metric, floor, target in [('document_score',.90,.95), ('text_f1',.96,.99),
                               ('sentences',.89,.95), ('table_cells_f1',.76,.85)]:
    values = [r[metric] for r in digital if metric in r]
    assert len(values) == (18 if metric == 'table_cells_f1' else 20)
    checks['AgentDocBench '+metric] = (sum(values)/len(values),floor,target)
failed=[]
for k,(value,floor,target) in checks.items():
    print(f'{k} {value:.2%} (candidate floor {floor:.1%}, production target {target:.1%})')
    if k=='RTL token recall' and '--production' not in sys.argv and '--legacy' not in sys.argv:
        print('Historical extractor agreement is reported separately. Use --legacy to enforce the old candidate floor.')
        continue
    if value < (target if '--production' in sys.argv else floor):
        failed.append(k)
if failed:
    raise SystemExit('Below threshold: '+', '.join(failed))
