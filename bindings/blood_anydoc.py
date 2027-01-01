"""Transport for the Blood Wasm ABI. Install wasmtime and reuse one Engine per worker."""
import json
from contextlib import contextmanager
from pathlib import Path

from wasmtime import Config, Engine as Runtime, Store, Module, Instance, Trap

FORMATS = (None, 'csv', 'rtf', 'docx', 'pptx', 'xlsx', 'odt', 'odp', 'ods',
           'epub', 'pdf', 'doc', 'ppt', 'xls', 'xlsb')
ORDERS = ('auto', 'preserve', 'logical', 'visual-rtl', 'visual-ltr')
MAX = 64 * 1024**2


class Engine:
    def __init__(self, wasm=None, *, memory_bytes=None, fuel=None):
        for limit in (memory_bytes, fuel):
            if limit is not None and (type(limit) is not int or not 1 <= limit < 2**63):
                raise ValueError("Expected positive integer budget")
        self.fuel = fuel
        self.failed = False
        config = Config()
        config.consume_fuel = fuel is not None
        self.store = Store(Runtime(config))
        if memory_bytes is not None:
            self.store.set_limits(memory_size=memory_bytes)
        if fuel is not None:
            self.store.set_fuel(fuel)
        source = Path(__file__).resolve()
        local = source.with_name('anydoc.wasm')
        module = Module.from_file(self.store.engine, str(wasm or (local if local.exists() else source.parents[1]/'docs/anydoc.wasm')))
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
        except Trap:
            self.failed = True
            raise
        finally:
            if not self.failed:
                self.exports['blood_free'](self.store, ptr, size)

    def _run(self, name, data, *args):
        if self.failed:
            raise RuntimeError('Discard a trapped engine')
        if self.fuel is not None:
            self.store.set_fuel(self.fuel)
        try:
            return self._invoke(name, data, *args)
        except Trap:
            self.failed = True
            raise

    def _invoke(self, name, data, *args):
        if not isinstance(data, (bytes,bytearray)) or not 0 < len(data) <= MAX//2:
            raise ValueError('Expected 1 byte to 32 MiB')
        size = min(MAX, 2*len(data)+256)
        with self._buffer(len(data)) as source:
            self.memory.write(self.store, data, source)
            if name == 'convert' and args == (None,):
                detected = self.exports['detect'](self.store, source, len(data))
                args = (16 if detected == 10 else detected,)
            while True:
                with self._buffer(size) as output:
                    n = self.exports[name](self.store, source, len(data), *args, output, size)
                    if n < 0 or n > MAX:
                        raise ValueError(f'Conversion failed ({n})')
                    if n <= size:
                        return self.memory.read(self.store, output, output+n).decode('utf8')
                    size = n

    def markdown(self, data, format=None, *, layout=None, rtl=None, include_word_extras=False):
        if layout is not None and layout != 'raw' and format not in (None, 'pdf'):
            raise ValueError('layout requires PDF')
        mode = ('raw', 'auto', 'columns', 'tables').index('auto' if layout is None else layout)
        if include_word_extras:
            if format not in (None, 'docx') or rtl is not None or layout not in (None, 'raw'):
                raise ValueError('Word extras require DOCX Markdown')
            return self._run('convert', data, 19)
        if rtl is not None:
            if format not in (None, 'pdf'):
                raise ValueError('rtl requires PDF')
            return self._run('pdf_ordered', data, 0, 0, mode, ORDERS.index(rtl), 1)
        if mode and (format == 'pdf' or layout is not None):
            return self._run('convert', data, 15 + mode)
        if format is None and layout is None:
            return self._run('convert', data, None)
        return self._run('convert', data, FORMATS.index(format))

    def document(self, data, format=None, *, max_words=256, strip_headers=False, rtl=None):
        if type(max_words) is not int or not 1 <= max_words <= 8192:
            raise ValueError('Expected 1–8192 words')
        if rtl is not None:
            return json.loads(self._run('document_ordered', data, FORMATS.index(format),
                                        max_words, int(strip_headers), ORDERS.index(rtl)))
        return json.loads(self._run('document', data, FORMATS.index(format), max_words, int(strip_headers)))
