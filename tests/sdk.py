from pathlib import Path
from blood_anydoc import Engine
e=Engine()
b=Path('tests/pdf/handmade-mixed.pdf').read_bytes()
assert 'first page' in e.markdown(b)
d=e.document(b,max_words=2)
assert d['totalPages']==2 and d['format']=='pdf'
assert all(c['words'] <= 2 for c in d['pages'][0]['chunks'])
assert e.document(b'a,b\n1,2','csv')['pages'][0]['chunks'][0]['type']=='table'
print('Python Wasm adapter passed')
assert e.markdown(b,rtl='auto') == e.markdown(b)
assert e.document(b,rtl='visual-rtl')['pages'][0]['text'] == d['pages'][0]['text']
from wasmtime import Trap
bounded=Engine(memory_bytes=128*1024**2, fuel=100_000_000)
assert bounded.markdown(b)==e.markdown(b)
tiny=Engine(fuel=100)
try:
    tiny.markdown(b)
    raise AssertionError('fuel limit ignored')
except Trap:
    assert tiny.failed

assert e.markdown(b) == e.markdown(b, 'pdf', layout='auto')
assert e.markdown(b, layout='raw') == e.markdown(b, 'pdf', layout='raw')
for options in (dict(layout=''), dict(layout='columns',format='csv'), dict(layout='auto',include_word_extras=True)):
    try:
        e.markdown(b, **options)
    except ValueError:
        continue
    raise AssertionError(options)
