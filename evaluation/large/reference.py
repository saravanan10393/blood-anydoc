"""Independent no-OCR reference text. Store outside the Git checkout."""
from pathlib import Path
import hashlib,json,fitz
fitz.TOOLS.mupdf_display_errors(False)
fitz.TOOLS.mupdf_display_warnings(False)
target=Path('reference')
target.mkdir(exist_ok=True)
for folder in ['pages','replay']:
    for f in sorted(Path(folder).glob('*.pdf')):
        out=target/(f.name+'.json')
        if out.exists():continue
        b=f.read_bytes()
        result={'sha256':hashlib.sha256(b).hexdigest(),'bytes':len(b)}
        try:
            with fitz.open(stream=b,filetype='pdf') as doc:
                result['text']=[p.get_text() for p in doc]
        except Exception as e:
            result.update(text=[],error=type(e).__name__)
        out.write_text(json.dumps(result))
