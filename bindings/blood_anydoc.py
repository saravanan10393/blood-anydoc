"""Transport for the Blood Wasm ABI. Install wasmtime and reuse one Engine per worker."""
import json
from contextlib import contextmanager
from pathlib import Path

from wasmtime import Store, Module, Instance

FORMATS = (None, 'csv', 'rtf', 'docx', 'pptx', 'xlsx', 'odt', 'odp', 'ods',
           'epub', 'pdf', 'doc', 'ppt', 'xls', 'xlsb')
ORDERS = ('auto', 'preserve', 'logical', 'visual-rtl', 'visual-ltr')
MAX = 64 * 1024**2


class Engine:
    def __init__(self, wasm=None):
        self.store = Store()
        module = Module.from_file(self.store.engine, str(wasm or Path(__file__).resolve().parents[1]/'docs/anydoc.wasm'))
        if module.imports:
            raise ValueError('Expected zero-import Wasm')
        self.exports = Instance(self.store, module, []).exports(self.store)
        self.memory = self.exports['memory']

    @contextmanager
    def _buffer(self, size):
        ptr = self.exports['blood_alloc'](self.store, size, 16)
        if not ptr:
            raise MemoryError('Wasm allocation failed')
        try:
            yield ptr
        finally:
            self.exports['blood_free'](self.store, ptr, size)

    def _run(self, name, data, *args):
        if not isinstance(data, (bytes,bytearray)) or not 0 < len(data) <= MAX//2:
            raise ValueError('Expected 1 byte to 32 MiB')
        size = min(MAX, 2*len(data)+256)
        with self._buffer(len(data)) as source:
            self.memory.write(self.store, data, source)
            while True:
                with self._buffer(size) as output:
                    n = self.exports[name](self.store, source, len(data), *args, output, size)
                    if n < 0 or n > MAX:
                        raise ValueError(f'Conversion failed ({n})')
                    if n <= size:
                        return self.memory.read(self.store, output, output+n).decode('utf8')
                    size = n

    def markdown(self, data, format=None, *, rtl=None):
        if rtl is not None:
            if format not in (None, 'pdf'):
                raise ValueError('rtl requires PDF')
            return self._run('pdf_ordered', data, 0, 0, 0, ORDERS.index(rtl), 1)
        return self._run('convert', data, FORMATS.index(format))

    def document(self, data, format=None, *, max_words=256, strip_headers=False, rtl=None):
        if type(max_words) is not int or not 1 <= max_words <= 8192:
            raise ValueError('Expected 1–8192 words')
        if rtl is not None:
            return json.loads(self._run('document_ordered', data, FORMATS.index(format),
                                        max_words, int(strip_headers), ORDERS.index(rtl)))
        return json.loads(self._run('document', data, FORMATS.index(format), max_words, int(strip_headers)))
