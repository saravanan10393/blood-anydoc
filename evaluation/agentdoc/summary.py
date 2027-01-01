"""Summarize the digital PDF replay and check its provenance before a release."""
from collections import Counter, defaultdict
from pathlib import Path
import csv
import hashlib
import json
import math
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

# The timing harness hashes the actual input builds and the emitted CSV.
timing_dir = root/'repeat' if '--repeat' in sys.argv else root
provenance = json.loads((timing_dir/'timings.json').read_text())
assert provenance['candidate'] == snapshot['wasm'], 'rerun timing.mjs for this build'
assert provenance['baseline'] == 'df68930bda7186cca0ca2abde60d27c8c1941f5256a3b4bf26b5bcb7e1b54697', 'expected b892b1d'
assert provenance['prior'] == '4da778cce62d64095190b3daef6520f839d23184ff03ce15eaf9ffbd4d364b3e', 'expected fb6d217'
assert provenance['timings'] == hashlib.sha256((timing_dir/'timings.csv').read_bytes()).hexdigest()
samples = defaultdict(dict)
with (timing_dir/'timings.csv').open() as file:
    for row in csv.DictReader(file):
        key = (row['file'],int(row['round']))
        tool = row['tool']
        assert key not in samples[tool] and int(row['characters']) > 0
        ms = float(row['ms'])
        if not math.isfinite(ms) or ms <= 0:
            sys.exit('Invalid timing sample')
        samples[tool][key] = ms
assert set(samples) == {'prior','old','oldraw','blood','auto','markit','markkit'}
expected = {(name,i) for name in digital for i in range(8)}
medians = {}
for tool, calls in samples.items():
    assert calls.keys() == expected
    medians[tool] = statistics.median(ms for (_,i),ms in calls.items() if i)
    print(tool, 'warm median ms', round(medians[tool],3))

# Fixed upper envelope of the two runs on the identical 2df5333 Wasm.
# Normalize each comparison within its run, never across different hosts.
limits = {('auto','oldraw'): 7.9890935/5.9680505,
          ('auto','old'): 8.05301/8.545926,
          ('blood','oldraw'): 5.501105/5.9680505}
for (current, base), limit in limits.items():
    ratio = medians[current]/medians[base]
    print(f'{current}/{base} time ratio {ratio:.6f} (limit {limit:.6f})')
    if ratio > limit + 1e-12:
        sys.exit(f'Timing regression against 2df5333 for {current}/{base}')

if '--release' in sys.argv:
    # Same-mode baselines plus the default API comparison. Never
    # extrapolate timings from the unrelated page-text corpus.
    slower = [f'{current} vs {base}' for current,base in
              [('auto','prior'),('auto','old'),('auto','oldraw'),('blood','oldraw')]
              if medians[current] > medians[base]]
    if slower:
        sys.exit('Slower than baseline on this replay: '+', '.join(slower))
