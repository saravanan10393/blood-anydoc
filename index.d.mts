export type Format = 'csv'|'rtf'|'docx'|'pptx'|'xlsx'|'odt'|'odp'|'ods'|'epub'|'pdf'|'doc'|'ppt'|'xls'|'xlsb'
export type Order = 'auto'|'preserve'|'logical'|'visual-rtl'|'visual-ltr'
export type Layout = 'raw'|'auto'|'columns'|'tables'
export type Box = [number,number,number,number]
export interface MarkdownOptions { layout?:Layout; rtl?:Order; includeNotes?:boolean; includeWordExtras?:boolean }
export interface DocumentOptions { maxWords?:number; stripHeaders?:boolean; rtl?:Order }
export interface PageOptions { layout?:Layout; rtl?:Order; targetPages?:string }
export interface Chunk {
  id:string; contentId:string; pageNum:number; type:string; words:number
  heading:string; text:string; oversize?:true; continuationOf?:string
}
export interface Page {
  pageNum:number; width:number; height:number; text:string; hasText:boolean
  markdown?:string; tables?:string[][][]; columnBlocks?:number
  glyphConfidence?:number; replacementCount?:number; needsReview?:boolean
  rtlOrderUncertain?:true; rtlReordered?:true; rtlPageInference?:true
}
export interface Span { pageNum:number; table:number; row:number; column:number; rowSpan:number; colSpan:number }
export interface PageResult { totalPages:number; pages:Page[]; taggedSpans?:Span[] }
export interface PdfDocumentPage extends Page {
  markdown:string; chunks:Chunk[]; tables:string[][][]
  runs:{text:string; direction:'ltr'|'rtl'|'neutral'; bbox:Box}[]
  images:{type:'image/jpeg'; offset:number; length:number}[]
  annotations?:{type:'link'|'fieldName'|'note'; text:string}[]
  annotationsIncomplete?:true; geometryTruncated?:true
  alignedTables:number[][][]; ruledCells:{bbox:Box; runs:number[]}[]
}
export type DocumentResult = {bytes:number; schemaVersion:1; totalPages:number} & (
  {format:'pdf'; pages:PdfDocumentPage[]; metadata:{title:string; author:string}; taggedSpans:Span[]} |
  {format:Exclude<Format,'pdf'>; pages:{pageNum:number; markdown:string; chunks:Chunk[]}[]}
)
export interface Engine {
  formatFromBytes(data:Uint8Array):Format|undefined
  document(data:Uint8Array,format?:Format,options?:DocumentOptions):DocumentResult
  pdfPages(data:Uint8Array,options?:PageOptions):PageResult
  pages(data:Uint8Array,options?:Omit<PageOptions,'targetPages'> & {batchSize?:number}):Generator<Page>
  toMarkdownBytes(data:Uint8Array,format?:Format,options?:MarkdownOptions):string
}
export function initSync(bytes:BufferSource):Engine
