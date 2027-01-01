"""Replay the pinned AgentDocBench corpus with no OCR or runtime dependencies."""
import argparse
import hashlib
import json
from pathlib import Path
import statistics
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
PIN = '7c56b66417adf43cacc042b6a58440572b2c0626'
parser = argparse.ArgumentParser()
parser.add_argument('markkit', type=Path, help='checkout of everruns/markkit at '+PIN)
parser.add_argument('--wasm', type=Path, default=REPO/'docs/anydoc.wasm')
parser.add_argument('--record', type=Path, help='write a fresh snapshot instead of comparing')
parser.add_argument('--legacy-dir', type=Path, help='reuse an existing LibreOffice conversion directory')
args = parser.parse_args()
if args.wasm.stat().st_size >= 1_000_000:
    sys.exit('Wasm must remain under 1 MB')
root = args.markkit.resolve()
if subprocess.check_output(['git', '-C', root, 'rev-parse', 'HEAD'], text=True).strip() != PIN:
    sys.exit('Expected Markkit '+PIN)
sys.path.insert(0, str(root/'scripts'))
import compare_anydoc as bench
import prepare

# Skip WCXB web pages. AgentDocBench files and truth still go through
# upstream's bounded download, hash check and path validation.
prepare.selected_wcxb = lambda scope: []
manifest = json.loads(prepare.prepare('pr', bench.CACHE).read_text())
rows = [r for r in manifest['samples'] if r['format'] in bench.ANYDOC_FORMATS]
scores = {}
with tempfile.TemporaryDirectory() as folder:
    work = Path(folder)
    rows += bench.legacy_variants(rows, args.legacy_dir or work/'legacy')
    if len(rows) != 52:
        sys.exit('Incomplete AgentDocBench manifest')
    for row in rows:
        row['path'] = str(row.get('path', bench.CACHE/row['file']))
    inputs = work/'inputs.json'
    inputs.write_text(json.dumps(rows))
    subprocess.run(['node', HERE/'run.mjs', inputs, work, args.wasm], check=True)
    for row in rows:
        name = row['id']+'.'+row['format']
        output = json.loads((work/(name+'.json')).read_text())
        scores[name] = {}
        for mode in (['raw','auto'] if row['format']=='pdf' else ['raw']):
            if mode not in output:
                if not row['ocr']:
                    sys.exit(f'{name} {mode} failed: {output}')
                result = {'document_score': 0, 'no_text': True}
            else:
                result = bench.study.values(row, output[mode], bench.CACHE)
            scores[name][mode] = result

def means(results):
    for fmt in sorted({name.split('.')[-1] for name in results}):
        group = [r for name,r in results.items() if name.endswith('.'+fmt)]
        for mode in group[0]:
            yield fmt,mode,statistics.mean(r[mode]['document_score'] for r in group)

for fmt,mode,value in means(scores):
    print(f'{fmt:6} {mode:4} {value:.5f}')
digital = [scores[row['id']+'.pdf']['auto'] for row in rows
           if row['format']=='pdf' and not row['ocr']]
if len(digital) != 20:
    sys.exit('Expected 20 digital PDFs')
for metric in ('document_score', 'text_f1', 'sentences', 'order', 'table_cells_f1'):
    values = [doc[metric] for doc in digital if metric in doc]
    print(f'{metric} ({len(values)} PDFs) {statistics.mean(values):.5f}')

if args.record:
    data = {'wasm': hashlib.sha256(args.wasm.read_bytes()).hexdigest(), 'scores': scores}
    args.record.write_text(json.dumps(data, indent=2, sort_keys=True)+'\n')
else:
    baseline = json.loads((HERE/'scores.json').read_text())['scores']
    if scores.keys() != baseline.keys():
        sys.exit('AgentDocBench inputs changed')
    failures = []
    for name,expected in baseline.items():
        # LibreOffice versions can vary slightly in their legacy exports.
        tolerance = 0.005 if name.endswith(('.rtf','.doc','.xls','.ppt','.odt','.odp','.ods')) else 0
        for mode,reference in expected.items():
            actual = scores[name][mode]['document_score']
            if actual+tolerance < reference['document_score']:
                failures.append(f"{name} {mode} {reference['document_score']} -> {actual}")
    if failures:
        sys.exit('\n'.join(failures))
