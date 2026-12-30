"""Compare the index, category and value on each cached PPTX chart row."""
from pathlib import Path
from collections import Counter
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import re

for f in sorted(Path('data').glob('*.pptx')):
    expected=Counter()
    with ZipFile(f) as z:
        for name in z.namelist():
            if not re.fullmatch('ppt/charts/chart[0-9]+.xml',name):
                continue
            for series in ET.fromstring(z.read(name)).findall('.//{*}ser'):
                categories={}
                for tag in ['cat','xVal']:
                    for p in series.findall('{*}'+tag+'//{*}pt'):
                        categories[p.get('idx')]=p.findtext('{*}v','')
                for tag in ['val','yVal']:
                    for p in series.findall('{*}'+tag+'//{*}pt'):
                        i=p.get('idx')
                        expected[i,categories.get(i,''),p.findtext('{*}v','')]+=1
    if not expected:
        continue
    out=Path('after',f.name+'.txt').read_text()
    found=Counter(re.findall(r'^\| (\d+) \| (.*?) \| (.*?) \|$',out,re.M))
    print(f.name,sum((found&expected).values()),sum(expected.values()),sum(found.values()))
