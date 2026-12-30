import concurrent.futures,hashlib,json,subprocess,urllib.parse
from pathlib import Path
def get(item):
 repo,rev,path,sha=item
 url='https://raw.githubusercontent.com/'+repo+'/'+rev+'/'+urllib.parse.quote(path)
 target=Path('data')/Path(path).name
 if not target.exists():subprocess.run(['curl','--retry','2','--max-time','90','-fsSL',url,'-o',target],check=True)
 b=target.read_bytes()
 assert hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()==sha,path
 print(target.name,len(b),flush=True)
Path('data').mkdir(exist_ok=True)
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:list(ex.map(get,json.load(open('office.json'))))

import tarfile,shutil
rev='454590a04f56e8ee6b003241547cc4d38a93081e'
archive=Path('camelot.tar.gz')
if not archive.exists():
 subprocess.run(['curl','--retry','2','-fsSL','https://codeload.github.com/camelot-dev/camelot/tar.gz/'+rev,'-o',str(archive)],check=True)
if hashlib.sha256(archive.read_bytes()).hexdigest()!='d0e10a4f7c5ad7e232de0c67ec01724bb3fca9918f37eda9260b9fa9ca0ff266':
 raise ValueError('Unexpected archive digest')
with tarfile.open(archive) as tar:
 for member in tar:
  if member.isfile() and '/tests/files/tabula/icdar2013-dataset/competition-dataset-' in member.name and member.name.endswith(('.pdf','-str.xml')):
   with (Path('data')/Path(member.name).name).open('wb') as out:
    shutil.copyfileobj(tar.extractfile(member),out)
assert len(list(Path('data').glob('*.pdf')))==67
