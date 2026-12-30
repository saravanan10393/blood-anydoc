"""Select an independent test split from the pinned Camelot archive."""
from pathlib import Path
from tarfile import open as archive
import hashlib
source = Path('camelot.tar.gz')
if hashlib.sha256(source.read_bytes()).hexdigest() != 'd0e10a4f7c5ad7e232de0c67ec01724bb3fca9918f37eda9260b9fa9ca0ff266':
    raise ValueError('Run get.py first')
root = Path('holdout')
root.mkdir(exist_ok=True)
with archive(source) as tar:
    for item in tar:
        path = Path(item.name)
        if (item.isfile() and path.parent.as_posix().endswith('/tests/files')
                and path.suffix == '.pdf' and item.size <= 4*1024**2):
            (root / path.name).write_bytes(tar.extractfile(item).read())

# Reserve a second split after investigating the first holdout.
validation = Path('validation')
validation.mkdir(exist_ok=True)
seen = {hashlib.sha256(f.read_bytes()).digest()
        for folder in (root,Path('data')) for f in folder.glob('*.pdf')}
with archive(source) as tar:
    for item in tar:
        path=Path(item.name)
        if (item.isfile() and path.parent.as_posix().endswith('/tests/files/tabula')
                and path.suffix=='.pdf' and item.size<=4*1024**2):
            b=tar.extractfile(item).read()
            digest=hashlib.sha256(b).digest()
            if digest not in seen:
                (validation/path.name).write_bytes(b)
                seen.add(digest)
