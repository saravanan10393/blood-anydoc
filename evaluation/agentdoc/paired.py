"""Compare actual warm-up output from both Wasm modules and Markkit native."""
import argparse
import csv
import json
from pathlib import Path
import statistics
import subprocess
import sys
import markkit

parser = argparse.ArgumentParser()
parser.add_argument('checkout', type=Path)
parser.add_argument('outputs', type=Path)
args = parser.parse_args()
root = args.checkout.resolve()
pin = '7c56b66417adf43cacc042b6a58440572b2c0626'
if subprocess.check_output(['git','-C',root,'rev-parse','HEAD'], text=True).strip() != pin:
    sys.exit('Expected Markkit ' + pin)
sys.path.insert(0, str(root/'scripts'))
import compare_anydoc as bench

manifest = json.loads((bench.CACHE/'manifest-pr.json').read_text())
rows = [row for row in manifest['samples'] if row['format']=='pdf' and not row['ocr']]
if len(rows) != 20:
    sys.exit('Expected 20 digital PDFs')
metrics = ['document_score','text_f1','sentences','order','table_cells_f1']
writer = csv.DictWriter(sys.stdout,['file','engine',*metrics],lineterminator='\n')
writer.writeheader()
scores = []
for row in rows:
    path = bench.safe_path(bench.CACHE,row['file'])
    native = markkit.extract_document_sync(path.read_bytes(),file_name=path.name,pdf_ocr=False)['markdown']
    files = [args.outputs/(row['id']+'.'+name+'.md') for name in ('auto','markkit')]
    for engine,md in zip(('blood','markkit-wasm','markkit-native'),[*(p.read_text() for p in files),native]):
        result = bench.study.values(row,md,bench.CACHE)
        writer.writerow(dict(file=path.name,engine=engine,**result))
        scores.append((engine,result))
for engine in dict(scores):
    print(engine, {k: round(statistics.mean(r[k] for name,r in scores if name==engine and k in r),6)
                   for k in metrics},file=sys.stderr)
