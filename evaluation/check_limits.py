"""Generate compressed boundary fixtures, without distributing downloaded files."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile,ZIP_DEFLATED
import subprocess

def fixture(dst,size,other=False):
 with ZipFile('tests/xlsx/sheet.xlsx') as src,ZipFile(dst,'w',compression=ZIP_DEFLATED) as out:
  target=next(s for s in src.namelist() if s.startswith('xl/worksheets/sheet') and s.endswith('.xml'))
  for name in src.namelist():
   b=src.read(name)
   if name==target and not other:
    b=(b+(b'<!--'+b' '*1017+b'-->')*((size-len(b))//1024)).ljust(size,b' ')
   out.writestr(name,b)
  if other:out.writestr('xl/other.xml',b' '*size)

with TemporaryDirectory() as tmp:
 for n,(size,other) in enumerate([(32*1024**2,False),(32*1024**2+1,False),(16*1024**2+1,True)]):
  fixture(Path(tmp,f'{n}.xlsx'),size,other)
 subprocess.run(['node','--input-type=module','-e',"""
 import {initSync} from './index.mjs'
 import {readFileSync as read} from 'node:fs'
 import assert from 'node:assert/strict'
 const api=initSync(read('docs/anydoc.wasm'))
 const data=n=>read(process.argv[1]+'/'+n+'.xlsx')
 assert.equal(api.formatFromBytes(data(0)),'xlsx')
 assert.equal(api.toMarkdownBytes(data(0)),api.toMarkdownBytes(read('tests/xlsx/sheet.xlsx')))
 for (const n of [1,2]) assert.throws(()=>api.toMarkdownBytes(data(n),'xlsx'))
 """,tmp],check=True)
