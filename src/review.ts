import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {dir,hash,codes,otCodes,load} from './artifacts.js'
import {manifest,books} from './mcp.js'
import {origins} from './hosts.js'
import {readFlags,type Flags} from './flags.js'

// The review site reads the same public snapshot as the reader. It never
// opens the translation workspace, so nothing unpublished can reach a reviewer.
// Read inside a function so the file's text is let go once the verses are out.
const verses=(()=>{
  const text=readFileSync(resolve(dir,'search.js'),'utf8')
  if(hash(text)!==manifest.search)throw Error('Search text checksum mismatch')
  return (JSON.parse(text.slice('loadVerses('.length,-2)) as {verses:Record<string,string[][]>}).verses
})()
// The current wording of every verse. A verse hash covers the Khmer alone,
// so a response stays attached to exactly the words its author read.
export const wording=new Map(codes.map(code=>[code,new Map(verses[code].flatMap((chapter,c)=>
  chapter.map((km,v)=>[(c+1)+':'+(v+1),{km,hash:hash(km)}] as const)))] as const))
export const sizes=new Map(codes.map(code=>[code,verses[code].map(chapter=>chapter.length)] as const))
export const catalog=codes.map(code=>{
  const {title,name,chapters,verses}=books[code]
  return {code,title,name,chapters,verses,old:otCodes.includes(code)}
})
// The verses to review first, by book. Only the review site asks for them.
export const flags:Flags=origins.review?readFlags():{}
export const isFlagged=(code:string,ref:string)=>!!flags[code]?.[ref]
export const snapshot=(code:string)=>manifest.books[code].data

const cache=new Map<string,string[]>()
// One chapter with what a reviewer may want beside the Khmer: the text it
// revises, each source word with a gloss, the recorded reasons and questions.
export function chapter(code:string,number:number){
  let chapters=cache.get(code)
  if(!chapters){
    const {book}=load(code)
    const hebrew=book.language==='he'
    chapters=sizes.get(code)!.map((size,index)=>{
      const c=index+1
      const rows=Array.from({length:size},(_,i)=>{
        const ref=c+':'+(i+1),v=book.rows[ref]
        return {
          ref,id:v.id,hash:v.hash,km:v.km,base:v.ulb,baseRef:v.ulbRef,
          // form, lemma or code, English gloss, Khmer gloss, grammar code, punctuation
          words:v.g.map(w=>[w[0],w[2]||'',(hebrew?book.hebrewGloss?.[w[2]||'']:book.lex[w[2]||'']?.[1])||'',book.terms[w[2]||'']||'',w[4]||'',w[1]||'']),
          links:v.wordLinks,phrases:v.p,
          grammar:v.grammarLinks.map(([a,b,ids,kind])=>[a,b,ids,kind,v.grammarNotes?.[a]??null]),
          note:v.note,why:v.why,decision:v.decision,edit:v.edit,flow:v.flow,checked:v.review,
          issues:v.issues,senses:v.senses,supplied:v.supplied,
          alternate:v.alternate,bracketed:v.bracketed,variants:v.alt,history:v.history,
        }
      })
      // Several study records can carry the same question for one range.
      const asked=new Set<string>()
      const questions=Object.values(book.helps.passages).filter(p=>p.range.startsWith(c+':')&&p.question&&!asked.has(p.range+p.question.km)&&asked.add(p.range+p.question.km))
        .map(({range,text,question,answer})=>({range,text,question,answer}))
      return JSON.stringify({book:code,chapter:c,title:book.title,language:hebrew?'he':'grc',snapshot:snapshot(code),
        headings:book.headings[c]??{},verses:rows,questions})
    })
    if(cache.size>=5)cache.delete(cache.keys().next().value!)
    cache.set(code,chapters)
  }
  return chapters[number-1]
}
