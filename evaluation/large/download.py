from pathlib import Path
import hashlib,zipfile,os,subprocess,concurrent.futures,struct,zlib,json,tarfile
root=Path('pages')
root.mkdir(exist_ok=True)
def fetch(url,out,r=None):
 p=Path(out)
 if p.exists() and (not r or p.stat().st_size==r[1]-r[0]+1):return
 for attempt in range(3):
  t=str(p)+'.part'
  result=subprocess.run(['curl','-fsSL','--max-time','150',*(['-r',f'{r[0]}-{r[1]}'] if r else []),url,'-o',t])
  if not result.returncode and (not r or os.stat(t).st_size==r[1]-r[0]+1):
   os.replace(t,p)
   return
 raise RuntimeError('Could not download '+str(out))
def download(i):
 start=pdf[i].header_offset
 end=pdf[i+100].header_offset
 part=Path('segment'+str(i))
 if all((root/f'DocLayNet-{j:05d}.pdf').exists() for j in range(i,i+100)):return
 fetch(url,part,(start,end-1))
 if not part.exists():return
 b=part.read_bytes()
 for j in range(i,i+100):
  f=pdf[j]
  a=f.header_offset-start
  assert b[a:a+4]==b'PK\x03\x04'
  a+=30+sum(struct.unpack_from('<HH',b,a+26))
  raw=b[a:a+f.compress_size]
  if f.file_size>32*1024*1024:raise ValueError('Oversized member')
  decoded=zlib.decompressobj(-15).decompress(raw,f.file_size+1) if f.compress_type else raw
  if len(decoded)!=f.file_size:raise ValueError('Bad length')
  assert zlib.crc32(decoded)==f.CRC and decoded.startswith(b'%PDF')
  (root/f'DocLayNet-{j:05d}.pdf').write_bytes(decoded)
 print(i,flush=True)
if __name__=='__main__':
 url="https://codait-cos-dax.s3.us.cloud-object-storage.appdomain.cloud/dax-doclaynet/1.0.0/DocLayNet_extra.zip"
 # ZIP64 central directory for the pinned IBM release.
 fetch(url,'central.zip.part1',(7983803235,7985878197))
 fetch(url,'central.zip.part2',(7985878198,8008878197))
 with open('sparse.zip','wb') as f:
  f.seek(7983803235)
  for suffix in ('1','2'): f.write(Path('central.zip.part'+suffix).read_bytes())
 pdf=[x for x in zipfile.ZipFile('sparse.zip').infolist() if x.filename.endswith('.pdf')]
 start=int(os.getenv("DOC_START","0"))
 stop=int(os.getenv("DOC_STOP","10000"))
 assert 0<=start<stop<len(pdf) and start%100==stop%100==0
 json.dump([x.filename for x in pdf[start:stop]],open('docids.json','w'))
 with concurrent.futures.ThreadPoolExecutor(4) as ex:list(ex.map(download,range(start,stop,100)))

 if os.getenv("DOC_ONLY"): raise SystemExit
 sources=json.loads(Path(__file__).with_name('sources.json').read_text())
 for name,source in sources.items():
  fetch(source['url'],root/name)
  if hashlib.sha256((root/name).read_bytes()).hexdigest()!=source['sha256']:
   raise ValueError('Changed source: '+name)
 for dataset,filename in [('FinTabNet.c','FinTabNet.c-PDF_Annotations.tar.gz'),('pubtables-1m','PubTables-1M-PDF_Annotations.tar.gz')]:
  src=f'https://huggingface.co/datasets/bsmock/{dataset}/resolve/main/{filename}'
  fetch(src,filename,(0,4194303))
  expected='c94448623b920ecdcffb321c755dfde3a68ebb2b22d9df0240229b2e7e91a4bf' if dataset=='FinTabNet.c' else 'b2761ee5b9736124c0f90656ea3fde29ca8edbf58ba103c0bc0e58494ca3cc85'
  if hashlib.sha256(Path(filename).read_bytes()).hexdigest()!=expected:raise ValueError('Annotation archive changed')
  with tarfile.open(filename,'r|gz') as tar:
   for member in tar:
    if not member.isfile():continue
    parts=Path(member.name).name.split('_')
    key='PubTables-'+parts[0] if dataset=='pubtables-1m' else 'FinTabNet-'+parts[0]+'-'+parts[1]
    if key+'.pdf' in sources and not Path(key+'.json').exists():
     Path(key+'.json').write_bytes(tar.extractfile(member).read())
    if all(Path(x[:-4]+'.json').exists() for x in sources if x.startswith('PubTables' if dataset=='pubtables-1m' else 'FinTabNet')):break
 fetch('https://huggingface.co/datasets/opendatalab/OmniDocBench/resolve/main/OmniDocBench.json','omni')
 if hashlib.sha256(Path('omni').read_bytes()).hexdigest()!='a45cd84b04ad8b793e775089640e6b681209abea33ead54c1828ddca35fae496':raise ValueError('Omni annotations changed')
