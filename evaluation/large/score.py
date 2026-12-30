"""Score the paired run and a subsequent Blood build. No recovered text exported."""
import csv, json, unicodedata, re, statistics
from pathlib import Path
from collections import Counter,defaultdict

def tokens(text):
    return re.findall(r'[^\W_]+',unicodedata.normalize('NFKC',text).casefold())

def cell_counts(labels,text):
    seq=tokens(text)
    idx=defaultdict(list)
    for i,v in enumerate(seq):idx[v].append(i)
    return sum(min(n,sum(tuple(seq[i:i+len(k)])==k for i in idx[k[0]])) for k,n in labels.items())

rows=[]
for f in sorted(Path('paired').glob('*.pdf.json')):
    filename=f.name[:-5]
    corpus=filename.split('-')[0]
    pair=json.loads(f.read_text())
    reference=json.loads(Path('reference',f.name).read_text())
    if corpus!='OmniReplay':
        pair['current']=json.loads(Path('current/blood',f.name).read_text())
    labels=defaultdict(Counter)
    if corpus in ('FinTabNet','PubTables'):
        for table in json.loads(Path(filename[:-4]+'.json').read_text()):
            page=int(table['pdf_file_name'][5:-4])-1 if corpus=='FinTabNet' else table['pdf_page_index']
            for cell in table['cells']:
                k=tuple(tokens(cell.get('pdf_text_content') or cell.get('json_text_content') or cell.get('xml_text_content') or ''))
                if k:labels[page][k]+=1
    ref=[Counter(tokens(t)) for t in reference['text']]
    record=dict(corpus=corpus,file=filename,sha256=reference['sha256'],bytes=reference['bytes'],pages=len(ref),
                tokens=sum(sum(c.values()) for c in ref),cells=sum(sum(c.values()) for c in labels.values()))
    for key in ['blood','lite','current']:
        if key not in pair:continue
        d=pair[key]
        pages=d.get('text',[])
        record[key+'_status']='error' if 'error' in d else ('ok' if any(t.strip() for t in pages) else 'empty')
        record[key+'_ms']=round(d['ms'],4) if 'ms' in d else ''
        record[key+'_matched']=sum(sum((c&Counter(tokens(t))).values()) for c,t in zip(ref,pages))
        record[key+'_cells']=sum(cell_counts(c,pages[i]) for i,c in labels.items() if i<len(pages))
    rows.append(record)
with open('per-file.csv','w') as out:
    writer=csv.DictWriter(out,fieldnames=rows[0],lineterminator='\n')
    writer.writeheader()
    writer.writerows(rows)
for group in sorted(set(r['corpus'] for r in rows)):
    subset=[r for r in rows if r['corpus']==group]
    paired=[r for r in subset if r['blood_status']==r['lite_status']=='ok' and r['tokens']]
    print(group,len(subset),'pages',sum(r['pages'] for r in subset),'paired',len(paired))
    for key in ['blood','lite','current']:
        if key+'_ms' not in subset[0]:continue
        def total(field):return sum(r[field] for r in subset)
        med=statistics.median(r[key+'_ms'] for r in paired) if key!='current' and paired else None
        print(key,Counter(r[key+'_status'] for r in subset),total('tokens'),total(key+'_matched'),
              round(total(key+'_matched')/max(1,total('tokens'))*100,2),total('cells'),total(key+'_cells'),med)
