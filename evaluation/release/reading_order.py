"""Additional manually checked passages. Leave the historical labels intact."""
from pathlib import Path
import json
import unicodedata

root = Path(__file__).resolve().parent
sources = json.loads((root / 'rtl-sources.json').read_text())

def normalize(text):
    return ' '.join(''.join(c for c in unicodedata.normalize('NFKC', text)
                            if unicodedata.category(c) not in ('Cf', 'Mn')).split())

def checks(source):
    name = source['file']
    if name == 'workers-rights_work-flexibility.pdf':
        # Actual title of the rendered report, in place of two absent strings.
        yield 1, 'גמישות ומעברים בשוק העבודה המשתנה'
        yield 1, 'זכויות התלויות בוותק בדין הישראלי'
    else:
        for phrase in source['phrases']:
            yield 1, phrase
    if name == 'KYR-with-ICE-2026-Urdu.pdf':
        yield 2, 'اگر ICE میرے دروازے پر آئے تو'
        yield 2, 'میں کیا کر سکتا/ سکتی ہوں؟'
        yield 3, 'دروازہ کھولنے کی ضرورت نہیں ہے'
        yield 3, 'آپ کو خاموش رہنے کا حق حاصل ہے'
        yield 5, 'اگر ICE میرے گھر کے اندر آ جائے تو میں کیا کر سکتا/ سکتی ہوں؟'
        yield 8, 'ICE کسی بھی کام کی جگہ'
        yield 11, 'آپ کو وکیل سے بات کرنے کا حق حاصل ہے'
        yield 14, 'اپنے خاندان کا منصوبہ بنائیں'

rows = []
for src in sources:
    for page, phrase in checks(src):
        row = dict(file=src['file'], page=page, phrase=phrase)
        for engine in ['baseline', 'blood', 'lite']:
            item = json.loads(Path(engine, src['file']+'.json').read_text())
            assert item['sha256'] == src['sha256']
            row[engine] = len(item['text']) >= page and normalize(phrase) in normalize(item['text'][page-1])
        rows.append(row)
print(json.dumps(rows, ensure_ascii=False, indent=2))
