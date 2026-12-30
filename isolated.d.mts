import type {DocumentOptions,MarkdownOptions,PageOptions,Page,PageResult,DocumentResult,Format} from './index.mjs'
export interface Options extends DocumentOptions,MarkdownOptions,PageOptions {
  timeoutMs?:number; signal?:AbortSignal; format?:Format; structured?:boolean; json?:boolean
}
export type Output = string | PageResult | DocumentResult
export function convertIsolated(data:Uint8Array,options:Options & {structured:true}):Promise<DocumentResult>
export function convertIsolated(data:Uint8Array,options:Options & {json:true}):Promise<PageResult>
export function convertIsolated(data:Uint8Array,options?:Options & {json?:false;structured?:false}):Promise<string>
export function convertIsolated(data:Uint8Array,options:Options):Promise<Output>
export function convertBatch(inputs:Iterable<Uint8Array>|AsyncIterable<Uint8Array>,options?:Options & {concurrency?:number}):AsyncGenerator<{index:number;value:Output}|{index:number;error:unknown}>
export function pagesIsolated(data:Uint8Array,options?:Omit<PageOptions,'targetPages'> & {batchSize?:number;signal?:AbortSignal;timeoutMs?:number}):AsyncGenerator<Page>
