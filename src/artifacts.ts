import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import type {Book} from './study.js'
export const project=fileURLToPath(new URL('../',import.meta.url))
export const dir=resolve(process.env.STUDY_DIR||resolve(project,'bundle'))
export const hash=(text:string|Buffer)=>createHash('sha256').update(text).digest('hex')
export const ntCodes='MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ')
// Dictionary positions use stable numeric indices. Append new books here.
export const otCodes=['RUT','GEN','EXO','JOL','OBA','JON','NAM','HAB','ZEP','HAG','MAL','LAM']
export const codes=[...ntCodes,...otCodes]
import type {Dictionary} from './dictionary.js'
type Manifest={dictionary:{html:string,data:string},search:string,edition:number,status:string,data:string,books:Record<string,{html:string,data:string}>}
export function load(code='JHN'){
 const manifest:Manifest=JSON.parse(readFileSync(resolve(dir,'manifest.json'),'utf8'))
 if(!codes.includes(code)||manifest.status!=='draft'||manifest.edition!==8||hash(JSON.stringify(manifest.books))!==manifest.data)throw Error('Invalid Bible draft')
 const raw=readFileSync(resolve(dir,code+'.json'))
 if(hash(raw)!==manifest.books[code].data)throw Error('Study checksum mismatch')
 const book:Book=JSON.parse(raw.toString())
 if(book.book!==code||Object.keys(book.rows).length!==book.catalog[code].verses)throw Error('Incomplete book')
 return {book,manifest}
}

function dictionaryFile(manifest:Manifest){
 const raw=readFileSync(resolve(dir,'dictionary.json'))
 if(hash(raw)!==manifest.dictionary.data)throw Error('Dictionary checksum mismatch')
 return raw
}
// Confirms the file is the published one without keeping it open.
export const checkDictionary=(manifest:Manifest)=>{dictionaryFile(manifest)}
export const loadDictionary=(manifest:Manifest):Dictionary=>JSON.parse(dictionaryFile(manifest).toString())
