"""Pool only the two disjoint general PDF runs, excluding historical engines."""
import csv
from pathlib import Path
from statistics import median

root = Path(__file__).resolve().parent
rows = []
for folder in (root, root / 'extra'):
    with (folder / 'scores.csv').open() as source:
        rows.extend(csv.DictReader(source))
assert len(rows) == len({r['sha256'] for r in rows}) == 15032
engines = ('blood', 'lite')
paired = [r for r in rows if int(r['tokens']) and
          all(r[k + '_status'] == 'ok' for k in engines)]

def total(field):
    return sum(int(r[field]) for r in rows)

print(len(rows), 'PDFs,', total('pages'), 'pages,', len(paired), 'timing pairs')
for engine in engines:
    matches = total(engine + '_matched')
    recall = matches / total('tokens')
    precision = matches / total(engine + '_output')
    ms = median(float(r[engine + '_ms']) for r in paired)
    empty = sum(r[engine + '_status'] == 'empty' for r in rows)
    errors = sum(r[engine + '_status'] == 'error' for r in rows)
    print(engine, f'{recall:.3%} recall, {precision:.3%} precision,',
          f'{ms:.3f} ms median, {empty} empty, {errors} errors')
