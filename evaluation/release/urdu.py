"""Compare manually transcribed passages against page-local output without OCR."""
import json, re, sys, unicodedata
from pathlib import Path
from collections import Counter

root = Path(__file__).resolve().parent
gold = json.loads((root/("urdu-extra.json" if "--extra" in sys.argv else "urdu-gold.json")).read_text())
hashes = {x['file']:x['sha256'] for x in json.loads((root/'rtl-sources.json').read_text())}

def words(s):
    s = unicodedata.normalize('NFKC', s)
    return re.findall(r'[^\W_]+', ''.join(c for c in s if unicodedata.category(c) not in ('Mn','Cf')))

rows = []
for name, pages in gold.items():
    row = dict(file=name, phrases=sum(map(len,pages.values())),
               tokens=sum(len(words(p)) for ps in pages.values() for p in ps))
    for engine in ('previous','blood','lite'):
        data = json.loads(Path(engine,name+'.json').read_text())
        assert data['sha256'] == hashes[name]
        matched = ordered = 0
        for page, phrases in pages.items():
            tokens = words(data['text'][int(page)-1]) if int(page)<=len(data['text']) else []
            ref = Counter(t for p in phrases for t in words(p))
            matched += (ref & Counter(tokens)).total()
            for phrase in phrases:
                seq = words(phrase)
                ordered += any(tokens[i:i+len(seq)]==seq for i in range(len(tokens)))
        row[engine] = dict(matched=matched,ordered=ordered,
                           replacements=sum(t.count('�') for t in data['text']))
    rows.append(row)
print(json.dumps(rows,indent=2))
