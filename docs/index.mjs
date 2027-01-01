// Only Wasm ABI and input/output transport live here.
const formats = [undefined,'csv','rtf','docx','pptx','xlsx','odt','odp','ods','epub','pdf','doc','ppt','xls','xlsb']
function layoutId(layout){
  const id=['raw','auto','columns','tables'].indexOf(layout)
  if(id<0) throw RangeError('Expected raw, auto, columns or tables')
  return id
}
function orderId(rtl){
  const id=['auto','preserve','logical','visual-rtl','visual-ltr'].indexOf(rtl)
  if(id<0) throw RangeError('Expected auto, preserve, logical, visual-rtl or visual-ltr')
  return id
}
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
  function output(n, write) {
    let size = Math.min(n*2+256, 64*1024*1024)
    for (;;) {
      const result = buffer(size,q => {
        const len = write(q,size)
        if (len === -3) throw RangeError('Invalid PDF page selection')
        if(len<0)throw Object.assign(Error(len===-1?'Unsupported format':'Invalid document or size limit'),
          {code:len===-1?'UNSUPPORTED_FORMAT':'INVALID_OR_LIMIT',status:len})
        return len > size ? len : decoder.decode(new Uint8Array(e.memory.buffer,q,len))
      })
      if (typeof result === 'string') return result
      if (result > 64*1024*1024) throw RangeError('Output too large')
      size = result
    }
  }
  const api = {
    *pages(data,{layout='raw',rtl,batchSize=8}={}){
      if(!Number.isInteger(batchSize)||batchSize<1||batchSize>256) throw RangeError('Invalid page batch size')
      const first=api.pdfPages(data,{layout,rtl,targetPages:'1'})
      yield* first.pages
      for(let i=2;i<=first.totalPages;i+=batchSize){
        const targetPages=i+'-'+Math.min(first.totalPages,i+batchSize-1)
        yield* api.pdfPages(data,{layout,rtl,targetPages}).pages
      }
    },
    document: (data,format,{maxWords=256,stripHeaders=false,rtl}={}) => input(data,(p,n) => {
      const id = formats.indexOf(format)
      if(id<0) throw TypeError('Unsupported format')
      if(!Number.isInteger(maxWords)||maxWords<1||maxWords>8192) throw RangeError('Expected 1–8192 words')
      if(typeof stripHeaders!=='boolean') throw TypeError('stripHeaders must be boolean')
      return JSON.parse(output(n,(q,size)=>rtl===undefined
        ? e.document(p,n,id,maxWords,Number(stripHeaders),q,size)
        : e.document_ordered(p,n,id,maxWords,Number(stripHeaders),orderId(rtl),q,size)))
    }),
    formatFromBytes: data => input(data,(p,n) => formats[e.detect(p,n)]),
    toMarkdownBytes: (data,format,{includeNotes=false,includeWordExtras=false,layout,rtl}={}) => input(data,(p,n) => {
      let id = formats.indexOf(format)
      if(layout===undefined && id===0) id=e.detect(p,n)
      const mode=layoutId(layout===undefined ? (id===10 ? 'auto' : 'raw') : layout)
      if(includeWordExtras){
        if(includeWordExtras!==true || includeNotes || mode || rtl!==undefined || (id || e.detect(p,n))!==3)
          throw TypeError('includeWordExtras requires DOCX Markdown')
        id=19
      }
      if(rtl!==undefined){
        if(includeNotes || (id || e.detect(p,n))!==10) throw TypeError('rtl requires PDF')
        return output(n,(q,size)=>e.pdf_ordered(p,n,0,0,mode,orderId(rtl),1,q,size))
      }
      if(mode){
        if((id || e.detect(p,n))!==10) throw TypeError('layout requires PDF')
        id=15+mode
      }
      if(includeNotes){
        if(includeNotes!==true || (id || e.detect(p,n))!==4) throw TypeError('includeNotes requires PPTX')
        id=15
      }
      if (id < 0) throw Error('Unsupported format')
      return output(n,(q,size)=>e.convert(p,n,id,q,size))
    }),
    pdfPages: (data,{targetPages='',rtl,layout='raw'}={}) => input(data,(p,n) => {
      if (typeof targetPages !== 'string' || targetPages.length > 4096)
        throw RangeError('Invalid PDF page selection')
      const mode=layoutId(layout)
      const parse = (s,len) => JSON.parse(output(n,(q,size)=>rtl!==undefined
        ? e.pdf_ordered(p,n,s,len,mode,orderId(rtl),0,q,size)
        : mode ? e.pdf_layout(p,n,s,len,mode,q,size)
        : e.pdf_pages(p,n,s,len,q,size)))
      const result=targetPages ? input(new TextEncoder().encode(targetPages),parse) : parse(0,0)
      if(result.error) throw Object.assign(Error(result.error),{code:'PDF_READ_ERROR'})
      return result
    })
  }
  return api
}
