"""Summarize private runs without publishing text. See README.md for the directory layout."""
from pathlib import Path
import csv, json, sys
from statistics import median

root = Path(sys.argv[1])
def load(path):
    return json.loads(path.read_text())

def sample():
    runs = {key: [load(root/f'{key}-safe-{i}.json') for i in range(1,4)]
            for key in ('old','new','anydoc','lite')}
    files = [r['sha256'] for r in runs['old'][0]['results']]
    assert len(set(files)) == len(files) == 100
    shared = set(files)
    for trials in runs.values():
        for trial in trials:
            assert [r['sha256'] for r in trial['results']] == files
            shared &= {r['sha256'] for r in trial['results'] if r['status']=='ok'}
    for a,b in zip(runs['old'],runs['new']):
        assert [(r['status'],r.get('digest')) for r in a['results']] == [
            (r['status'],r.get('digest')) for r in b['results']]
    print(len(shared),'shared successes')
    for key,trials in runs.items():
        times = [median(r['ms'] for r in t['results'] if r['sha256'] in shared) for t in trials]
        rss = [t['peakKiB']/1024 for t in trials]
        print(key, 'median ms', round(median(times),3), 'peak MiB', round(median(rss),2),
              'runs', [round(x,3) for x in times], [round(x,2) for x in rss],
              'errors', [sum(r['status']=='error' for r in t['results']) for t in trials])

def corpus():
    rows = []
    for subset in ('base','extra'):
        folder = root/'run'/subset
        with (folder/'report/scores.csv').open() as f:
            items = list(csv.DictReader(f))
        for r in items:
            name = r['file']+'.json'
            a,b = [load(folder/k/name) for k in ('baseline','blood')]
            assert a['text']==b['text'] and a.get('error')==b.get('error'),name
        rows.extend(items)
    assert len({r['sha256'] for r in rows}) == len(rows) == 15032
    engines = ('baseline','blood','lite')
    pairs = [r for r in rows if int(r['tokens']) and all(r[k+'_status']=='ok' for k in engines)]
    def total(key):
        return sum(int(r[key]) for r in rows)
    print(len(pairs),'paired medians, pages',total('pages'))
    for k in engines:
        hits = total(k+'_matched')
        print(k, 'recall',hits/total('tokens'),'precision',hits/total(k+'_output'),
              'median ms',median(float(r[k+'_ms']) for r in pairs),
              'errors',sum(r[k+'_status']=='error' for r in rows),
              'empty',sum(r[k+'_status']=='empty' for r in rows))

if __name__ == '__main__':
    if 'sample' in sys.argv[2:]: sample()
    if 'corpus' in sys.argv[2:]: corpus()
