"""No OCR. Score page-local neighboring cells and independent PDF text overlap."""
import csv,json,re,unicodedata
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path
import fitz

fitz.TOOLS.mupdf_display_errors(False)
fitz.TOOLS.mupdf_display_warnings(False)

def tokens(text):
    return re.findall(r'[^\W_]+',unicodedata.normalize('NFKC',text).casefold())

def links(page,grid):
    for (i,j),a in grid.items():
        for direction,ij in [('right',(i,j+1)),('below',(i+1,j))]:
            b=grid.get(ij)
            if a and b:
                yield (page,direction,a,b)

def reference(path):
    pairs=Counter()
    for region in ET.parse(path).iter('region'):
        grid={}
        for c in region.iter('cell'):
            i,j=int(c.get('start-row')),int(c.get('start-col'))
            if int(c.get('end-row',i))!=i or int(c.get('end-col',j))!=j:
                continue
            grid[i,j]=tuple(tokens(c.findtext('content','')))
        pairs.update(links(int(region.get('page')),grid))
    return pairs

# Partition the unchanged scorer's misses. This diagnostic does not
# grant credit for seeing two cells separately or elsewhere on a page.
misses=Counter()
rows=[]
for subset in ['data','holdout','validation']:
    for f in sorted(Path(subset).glob('*.pdf')):
        result=json.loads(Path('analysis',subset,f.name+'.json').read_text())
        pages=result['pages']
        pred=Counter()
        for p in pages:
            for table in p['tables']:
                grid={(i,j):tuple(tokens(x)) for i,row in enumerate(table) for j,x in enumerate(row)}
                pred.update(links(p['pageNum'],grid))
        gold=reference(f.with_name(f.stem+'-str.xml')) if subset=='data' else Counter()
        if gold:
            cells={p['pageNum']:{tuple(tokens(cell)) for table in p['tables']
                                  for row in table for cell in row} for p in pages}
            text={p['pageNum']:' '+' '.join(tokens(p['text']))+' ' for p in pages}
            for (page,direction,a,b),count in (gold-pred).items():
                if all(c in cells.get(page,()) for c in (a,b)):
                    reason='both cells found'
                elif all(' '+' '.join(c)+' ' in text.get(page,'') for c in (a,b)):
                    reason='both sequences in text only'
                else:
                    reason='missing sequence in text'
                misses[reason]+=count
        ref=Counter()
        try:
            with fitz.open(f) as doc:
                for page in doc:
                    ref.update(tokens(page.get_text()))
        except (RuntimeError,ValueError,fitz.FileDataError):
            ref.clear()
        found=Counter(t for p in pages for t in tokens(p['text']))
        rows.append(dict(subset=subset,file=f.name,pages=len(pages),error=result.get('error',''),
            review=sum(p['needsReview'] for p in pages),tables=sum(len(p['tables']) for p in pages),
            columnBlocks=sum(p['columnBlocks'] for p in pages),pairs=sum((pred&gold).values()),
            predicted=sum(pred.values()),expected=sum(gold.values()),tokens=sum(ref.values()),
            matched=sum((ref&found).values()),nonempty=int(bool(found))))
    group=[r for r in rows if r['subset']==subset]
    print(subset,len(group),'errors',sum(bool(r['error']) for r in group),'scorable',sum(r['tokens']>0 for r in group),
          'with text',sum(r['nonempty'] for r in group if r['tokens']),'tables in',sum(r['tables']>0 for r in group))
    print({k:sum(r[k] for r in group) for k in list(rows[0])[4:]})
with open('structure.csv','w') as fp:
    w=csv.DictWriter(fp,fieldnames=rows[0],lineterminator='\n')
    w.writeheader()
    w.writerows(rows)

assert sum(misses.values()) == sum(r['expected']-r['pairs'] for r in rows)
print('Unmatched adjacency diagnostics',dict(misses))
