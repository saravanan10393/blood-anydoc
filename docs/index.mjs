// Only the Wasm ABI and UTF-8 transport live here.
const formats = [undefined,'csv','rtf','docx','pptx','xlsx','odt','odp','ods','epub','pdf','doc','ppt','xls','xlsb']
export function initSync(bytes) {
  const module = new WebAssembly.Module(bytes)
  if (WebAssembly.Module.imports(module).length) throw Error('Unexpected host imports')
  const e = new WebAssembly.Instance(module).exports
  const decoder = new TextDecoder()
  function buffer(n, use) {
    const ptr = e.blood_alloc(n, 16) >>> 0
    if (!ptr) throw Error('Allocation failed')
    try { return use(ptr) } finally { e.blood_free(ptr, n) }
  }
  function input(data, use) {
    if (!(data instanceof Uint8Array) || !data.length || data.length > 32*1024*1024)
      throw RangeError('Expected 1 byte to 32 MiB')
    return buffer(data.length, p => {
      new Uint8Array(e.memory.buffer,p,data.length).set(data)
      return use(p,data.length)
    })
  }
  return {
    formatFromBytes: data => input(data,(p,n) => formats[e.detect(p,n)]),
    toMarkdownBytes: (data,format) => input(data,(p,n) => {
      const id = formats.indexOf(format)
      if (id < 0) throw Error('Unsupported format')
      let size = Math.min(n*2+256, 64*1024*1024)
      for (;;) {
        const result = buffer(size,q => {
          const len = e.convert(p,n,id,q,size)
          if (len < 0) throw Error(len === -1 ? 'Unsupported format' : 'Invalid document or size limit')
          return len > size ? len : decoder.decode(new Uint8Array(e.memory.buffer,q,len))
        })
        if (typeof result === 'string') return result
        if (result > 64*1024*1024) throw RangeError('Output too large')
        size = result
      }
    })
  }
}
