"""Pool tokens per document because AnyDoc returns a single Markdown string."""
import hashlib, json, re, sys, unicodedata
from collections import Counter
from pathlib import Path
import fitz
fitz.TOOLS.mupdf_display_errors(False)
fitz.TOOLS.mupdf_display_warnings(False)

run = Path(sys.argv[1])/'run'
release = Path(__file__).resolve().parents[1]/'release'
def load(path):
    return json.loads(path.read_text())
def words(text, rtl=False):
    s = unicodedata.normalize('NFKC', text)
    if rtl:
        return re.findall(r'[^\W_]+',''.join(c for c in s if unicodedata.category(c) not in ('Mn','Cf')))
    return re.findall(r'[^\W_]+',s.casefold())

for engine in ['baseline','blood','anydoc','lite']:
    hits = count = errors = 0
    for pdf in sorted((run/'new/data').glob('*.pdf')):
        name = pdf.name+'.json'
        if engine in ('baseline','blood'):
            folder = 'old' if engine=='baseline' else 'new'
            data = load(run/folder/'analysis/data'/name)
            text = [p['text'] for p in data['pages']]
        else:
            data = load(run/'new'/engine/name)
            assert data['sha256']==hashlib.sha256(pdf.read_bytes()).hexdigest()
            text = data['text']
        errors += int('error' in data)
        with fitz.open(pdf) as doc:
            ref = Counter(t for page in doc for t in words(page.get_text()))
        hits += (ref & Counter(t for p in text for t in words(p))).total()
        count += ref.total()
    assert count == 96826
    print(engine,'ICDAR text',hits,count,errors)
    found = total = 0
    for file in ['urdu-gold.json','urdu-extra.json']:
        for name,pages in load(release/file).items():
            result = load(run/'rtl'/engine/(name+'.json'))
            assert result['sha256']==hashlib.sha256((run/'rtl/pages'/name).read_bytes()).hexdigest()
            tokens = words(' '.join(result['text']),True)
            for passages in pages.values():
                for phrase in passages:
                    seq = words(phrase,True)
                    found += any(tokens[i:i+len(seq)]==seq for i in range(len(tokens)))
                    total += 1
    print(engine,'Urdu sequences anywhere in document',found,total)
