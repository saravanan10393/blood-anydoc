"""Synthetic text-layer replay only. This is NOT the OmniDocBench task."""
from pathlib import Path
import fitz,json,textwrap
out=Path('replay')
out.mkdir(exist_ok=True)
selected=[]
for i,page in enumerate(json.load(open('omni'))):
    if page['page_info']['page_attribute']['language']!='english':continue
    lines=[]
    for block in sorted(page['layout_dets'],key=lambda d:d.get('order') or 0):
        if block.get('ignore'):continue
        s=block.get('text') or block.get('latex') or ''
        if s:lines.extend(textwrap.wrap(' '.join(s.split()).encode('ascii','replace').decode(),90))
    if len(lines)<8:continue
    pdf=fitz.open()
    for j in range(0,len(lines),60):
        pdf.new_page().insert_text((42,40),'\n'.join(lines[j:j+60]),fontname='cour',fontsize=9)
    name=f'OmniReplay-{i:04d}.pdf'
    pdf.save(out/name,no_new_id=True)
    selected.append(i)
    if len(selected)==20:break
print(selected)
