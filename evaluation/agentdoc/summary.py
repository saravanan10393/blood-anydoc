"""Summarize the digital PDF replay and check its provenance before a release."""
from collections import Counter, defaultdict
from pathlib import Path
import csv
import hashlib
import json
import statistics
import sys

root = Path(__file__).resolve().parent
snapshot = json.loads((root/'scores.json').read_text())
if hashlib.sha256((root.parents[1]/'docs/anydoc.wasm').read_bytes()).hexdigest() != snapshot['wasm']:
    sys.exit('The snapshot must match the checked-in Wasm')
digital = {name[:-4]: scores['auto'] for name,scores in snapshot['scores'].items()
           if 'auto' in scores and not scores['auto'].get('no_text')}
assert len(digital) == 20
quality = defaultdict(dict)
with (root/'paired.csv').open() as file:
    for row in csv.DictReader(file):
        name = row['file'].removesuffix('.pdf')
        engine = row['engine']
        assert name in digital and name not in quality[engine]
        quality[engine][name] = float(row['document_score'])
        if engine == 'blood':
            for metric, value in digital[name].items():
                assert float(row[metric]) == value, (name,metric)
assert set(quality) == {'blood','markkit-native','markkit-wasm'}
for engine, results in quality.items():
    assert results.keys() == digital.keys()
    print(engine, 'digital mean', round(statistics.mean(results.values()),6))
diff = [quality['blood'][f]-quality['markkit-wasm'][f] for f in digital]
print('Blood against Markkit Wasm', Counter('win' if d>0 else 'loss' if d<0 else 'tie' for d in diff))

samples = defaultdict(dict)
with (root/'timings.csv').open() as file:
    for row in csv.DictReader(file):
        key = (row['file'],int(row['round']))
        tool = row['tool']
        assert key not in samples[tool] and int(row['characters']) > 0
        samples[tool][key] = float(row['ms'])
expected = {(name,i) for name in digital for i in range(8)}
medians = {}
for tool, calls in samples.items():
    assert calls.keys() == expected
    medians[tool] = statistics.median(ms for (_,i),ms in calls.items() if i)
    print(tool, 'warm median ms', round(medians[tool],3))

if '--release' in sys.argv:
    # Same-mode baselines plus the default API comparison. Never
    # extrapolate timings from the unrelated page-text corpus.
    slower = [f'{current} vs {base}' for current,base in
              [('auto','prior'),('auto','old'),('auto','oldraw'),('blood','oldraw')]
              if medians[current] > medians[base]]
    if slower:
        sys.exit('Slower than baseline on this replay: '+', '.join(slower))
