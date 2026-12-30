"""Stage the Python adapter and the same Wasm used in Node, then build offline."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import shutil
import subprocess
import sys

root=Path(__file__).resolve().parents[1]
version=json.loads((root/'package.json').read_text())['version'].replace('-rc.', 'rc')
with TemporaryDirectory() as tmp:
    work=Path(tmp)
    pkg=work/'blood_anydoc'
    pkg.mkdir()
    shutil.copyfile(root/'bindings/blood_anydoc.py',pkg/'__init__.py')
    shutil.copyfile(root/'docs/anydoc.wasm',pkg/'anydoc.wasm')
    for name in ['LICENSE','UNICODE-LICENSE.txt','NOTO-OFL.txt','vendor/LICENSE']:
        shutil.copyfile(root/name,work/name.replace('/','-'))
    (work/'pyproject.toml').write_text(f'''
[build-system]
requires = ["setuptools>=77", "wheel"]
build-backend = "setuptools.build_meta"
[project]
name = "blood-anydoc"
version = "{version}"
description = "Python transport for Blood AnyDoc WebAssembly"
requires-python = ">=3.10"
dependencies = ["wasmtime>=36"]
license-files = ["LICENSE","vendor-LICENSE","UNICODE-LICENSE.txt"]
[tool.setuptools.package-data]
blood_anydoc = ["anydoc.wasm"]
''')
    subprocess.run([sys.executable,'-m','pip','wheel','--no-build-isolation','--no-deps','--no-index',
                    '-w',str(root/'dist'),str(work)],check=True)
