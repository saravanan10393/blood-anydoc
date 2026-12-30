"""Offline benchmark preparation or scoring. Store private page data outside the repository."""
import json, hashlib, sys, re, unicodedata, urllib.request
from pathlib import Path
from collections import Counter
sources=json.loads(Path(__file__).with_name('rtl-sources.json').read_text())
def norm(s):
    return ' '.join(''.join(c for c in unicodedata.normalize('NFKC',s)
                          if unicodedata.category(c) not in ('Cf','Mn')).split())
def words(s):
    return Counter(re.findall(r'[\u05d0-\u05ea\u0621-\u063a\u0641-\u064a\u066e-\u06d3\u06fa-\u06fc]+',norm(s)))
if sys.argv[1]=='prepare':
    import fitz
    for root in ['pages','reference']:Path(root).mkdir(exist_ok=True)
    for src in sources:
        f=Path('pages',src['file'])
        if not f.exists():
            f.write_bytes(urllib.request.urlopen(src['url'],timeout=60).read())
        assert hashlib.sha256(f.read_bytes()).hexdigest()==src['sha256'],f
        with fitz.open(f) as doc:
            ref=dict(text=[p.get_text() for p in doc],sha256=src['sha256'])
            Path('reference',f.name+'.json').write_text(json.dumps(ref))
elif sys.argv[1]=='score':
    results=[]
    for src in sources:
        def load(key):
            data=json.loads(Path(key,src['file']+'.json').read_text())
            assert data['sha256']==src['sha256']
            return data
        truth=list(map(words,load('reference')['text']))
        row=dict(file=src['file'],lang=src['lang'],pages=len(truth),reference=sum(c.total() for c in truth),phrases=len(src['phrases']))
        for key in ['baseline','blood','lite']:
            item=load(key)
            text=item['text']
            hits=sum((a&words(b)).total() for a,b in zip(truth,text))
            row[key]=dict(matched=hits,ms=round(item.get('ms',0),3),error='error' in item,
                found=sum(norm(p) in norm(text[0]) for p in src['phrases']) if text else 0)
        results.append(row)
    print(json.dumps(results,indent=2))
else: raise ValueError('expected prepare or score')
