from pathlib import Path
from collections import Counter,defaultdict
from statistics import median
from zipfile import ZipFile
import xml.etree.ElementTree as ET
import re,unicodedata,json,csv,math

def tokens(s):
 return re.findall(r'[^\W_]+',unicodedata.normalize('NFKC',s).casefold())

def reference(f):
 if f.suffix=='.pdf':
  root=ET.parse(f.with_name(f.stem+'-str.xml'))
  cells=[tuple(tokens(''.join(c.itertext()))) for c in root.iter('content')]
  return len(list(root.iter('table'))),Counter(filter(bool,cells))
 values=[]
 with ZipFile(f) as z:
  if f.suffix=='.xlsx':
   strings=[]
   if 'xl/sharedStrings.xml' in z.namelist():
    strings=[''.join(t.text or '' for t in x.findall('.//{*}t')) for x in ET.fromstring(z.read('xl/sharedStrings.xml'))]
   for name in z.namelist():
    if re.fullmatch('xl/worksheets/sheet[0-9]+.xml',name):
     for _,c in ET.iterparse(z.open(name)):
      if c.tag.endswith('}row'):
       c.clear()
       continue
      if not c.tag.endswith('}c'):continue
      val=next((e.text for e in c if e.tag.endswith('}v')),None) or ''
      if c.get('t')=='s' and val:val=strings[int(val)]
      if c.get('t')=='inlineStr':val=''.join(t.text or '' for t in c.findall('.//{*}t'))
      values.append(val)
  else:
   for name in z.namelist():
    if re.fullmatch('word/document.xml|ppt/slides/slide[0-9]+.xml',name):
     values.extend(t.text or '' for t in ET.fromstring(z.read(name)).findall('.//{*}t'))
 return 0,Counter({(t,):n for t,n in Counter(tokens(' '.join(values))).items()})

def hits(ref,text):
 if all(len(k)==1 for k in ref):
  counts=Counter(text)
  return sum(min(n,counts[k[0]]) for k,n in ref.items())
 idx=defaultdict(list)
 for i,t in enumerate(text):idx[t].append(i)
 counts=Counter(text)
 return sum(min(n,counts[k[0]] if len(k)==1 else sum(tuple(text[i:i+len(k)])==k for i in idx[k[0]])) for k,n in ref.items())
rows=[]
for f in sorted(Path('data').glob('*')):
 if f.suffix not in ('.pdf','.docx','.xlsx','.pptx'):continue
 tables,ref=reference(f)
 for engine in ['before','after','lite']:
  path=Path(engine,f.name+'.json')
  if engine=="lite" and f.suffix!=".pdf":continue
  s=json.loads(path.read_text())
  out='' if 'error' in s else Path(engine,f.name+'.txt').read_text()
  n=sum(ref.values())
  h=hits(ref,tokens(out))
  rows.append(dict(engine=engine,format=f.suffix[1:],file=f.name,bytes=f.stat().st_size,tables=tables,reference=n,found=h,coverage=round(h/n,5) if n else '',ms=round(median(s['ms']),4) if out else '',error=s.get('error',''),chars=len(out),unknown=out.count('�'),pipe_table=int(bool(re.search(r'^\s*\|?\s*:?-{3,}:?\s*\|',out,re.M)))))
with open('results.csv','w') as fp:
 w=csv.DictWriter(fp,fieldnames=rows[0],lineterminator='\n');w.writeheader();w.writerows(rows)
for fmt in ['pdf','docx','pptx','xlsx']:
 for engine in ['before','after','lite']:
  r=[x for x in rows if x['engine']==engine and x['format']==fmt]
  if not r:continue
  def total(k):return sum(x[k] for x in r)
  times=sorted(x['ms'] for x in r if x['ms']!='')
  print(fmt,engine,len(r),len(times),total('tables'),total('found'),total('reference'),round(total('found')/total('reference')*100,2),median(times),times[math.ceil(.95*len(times))-1],total('pipe_table'),sum(x['coverage']!='' and x['coverage']>=.9 for x in r),sum(x['reference']>0 for x in r))
  if engine=='after' and fmt!='pdf':
   for x in r:print(x['file'],x['reference'],x['coverage'],x['ms'])
