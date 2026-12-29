import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import type {Book} from './study.js'

export const project=fileURLToPath(new URL('../',import.meta.url))
export const dir=resolve(process.env.STUDY_DIR||resolve(project,'bundle'))
export const hash=(text:string|Buffer)=>createHash('sha256').update(text).digest('hex')
export function load(){
  const manifest=JSON.parse(readFileSync(resolve(dir,'manifest.json'),'utf8'))
  const raw=readFileSync(resolve(dir,'study.json'))
  if(hash(raw)!==manifest.data||manifest.status!=='draft'||manifest.book!=='JHN'||manifest.edition!==8)
    throw Error('Invalid John 8 study bundle')
  const book:Book=JSON.parse(raw.toString())
  if(Object.keys(book.rows).length!==879)throw Error('Incomplete John')
  return {book, manifest}
}
