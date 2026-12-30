"""Score page-local tokens on identically hashed inputs. Publish no document text."""
from pathlib import Path
import re, json, csv, sys, statistics as st, unicodedata as ud
from collections import Counter

def words(s):
    return re.findall(r'[^\W_]+',ud.normalize('NFKC',s).casefold())

def score(folder, new='blood'):
    rows=[]
    versions={}
    for f in sorted(Path('pages').glob('*.pdf')):
        name=f.name+'.json'
        reference=json.loads(Path('reference',name).read_text())
        counts=[Counter(words(x)) for x in reference['text']]
        row=dict(file=f.name,sha256=reference['sha256'],pages=len(counts),tokens=sum(map(Counter.total,counts)))
        for key,source in [('baseline','baseline'),('blood',new),('lite','lite')]:
            data=json.loads(Path(source,name).read_text())
            assert data['sha256']==row['sha256'] and versions.setdefault(key,data['version'])==data['version']
            pages=data['text']
            predicted=[Counter(words(x)) for x in pages]
            row[key+'_matched']=sum((a&b).total() for a,b in zip(counts,predicted))
            row[key+'_output']=sum(map(Counter.total,predicted))
            row[key+'_ms']=round(data['ms'],4) if 'ms' in data else ''
            row[key+'_status']='error' if 'error' in data else 'ok' if any(x.strip() for x in pages) else 'empty'
        rows.append(row)
    path=Path(folder)
    path.mkdir(exist_ok=True)
    with (path/'scores.csv').open('w') as fp:
        w=csv.DictWriter(fp,fieldnames=rows[0],lineterminator='\n')
        w.writeheader()
        w.writerows(rows)
    print(versions)
    for dataset in ['All']+sorted({r['file'].split('-')[0] for r in rows}):
        group=[r for r in rows if dataset=='All' or r['file'].startswith(dataset+'-')]
        paired=[r for r in group if all(r[k+'_status']=='ok' for k in versions) and r['tokens']]
        print(dataset,len(group),sum(r['pages'] for r in group),len(paired))
        for k in versions:
            m=sum(r[k+'_matched'] for r in group)
            recall=m/max(1,sum(r['tokens'] for r in group))
            precision=m/max(1,sum(r[k+'_output'] for r in group))
            print(k,round(100*recall,3),round(100*precision,3),round(st.median(r[k+'_ms'] for r in paired),3) if paired else None,dict(Counter(r[k+'_status'] for r in group)))
if __name__=='__main__':score(*sys.argv[1:])
