import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {codes,dir,load} from './artifacts.js'
import type {Book} from './study.js'

// By book, each flagged verse and the kinds of its records, a letter for each.
export type Flags=Record<string,Record<string,string>>
type Issues=Book['rows'][string]['issues']
export const kinds:Record<string,string>={meaning:'m',reading:'r',boundary:'b',numbering:'n',punctuation:'p',register:'g',open:'o'}
// Reviewers are asked to take first every verse with a recorded alternative,
// whatever the question was about. Where manuscripts differ and the draft keeps
// the project's base text there is nothing to decide. That record is a note for
// readers, and it flags nothing.
export const isNote=(i:{kind:string,follows?:string})=>i.kind==='reading'&&!!i.follows
export const flagOf=(issues:Issues)=>[...new Set((issues??[]).filter(i=>!isNote(i)).map(i=>kinds[i.kind]??'x'))].join('')

export function flagsOf(book:(code:string)=>Book){
  const flags:Flags={}
  for(const code of codes){
    const marks=Object.entries(book(code).rows).map(([ref,v])=>[ref,flagOf(v.issues)]).filter(([,mark])=>mark)
    if(marks.length)flags[code]=Object.fromEntries(marks)
  }
  return flags
}
// The build leaves the list beside the edition it was made from. A bundle
// without one is read here, which takes a second and a couple of hundred
// megabytes. A process of its own hands all of it back.
const file=fileURLToPath(import.meta.url)
export function readFlags():Flags{
  try{
    const {data,flags}=JSON.parse(readFileSync(resolve(dir,'flags.json'),'utf8'))
    if(data===JSON.parse(readFileSync(resolve(dir,'manifest.json'),'utf8')).data)return flags
  }catch{}
  return find()
}
const find=():Flags=>JSON.parse(execFileSync(process.execPath,[file],{encoding:'utf8',env:{STUDY_DIR:dir},stdio:['ignore','pipe','inherit']}))
if(process.argv[1]===file)process.stdout.write(JSON.stringify(flagsOf(code=>load(code).book)))
