import {createSearch} from './search.js'
type Article={title:string,body:string[],tips:string[],path:string,category?:string,aliases?:string[]}
type Word={km:string,gloss:string,source:string,forms:string[],uses:number[][],renderings:[string,number][]}
type Greek=Word&{strong:string,id:string}
type Hebrew=Word&{lemma:string,books:Record<string,{km:string,gloss:string,url:string}>}
export type Dictionary={
 km:Record<string,Article>,en:Record<string,Article>,greek:Record<string,Greek>,hebrew:Record<string,Hebrew>,
 books:Record<string,string>,links:Record<string,string[]>,aliases:Record<string,string>,
 lexSources:Record<string,{base:string}>,ubsCredit:string,morph:string,
 sources:Record<string,{title:string,credit:string,base:string}>
}

// Shared by the standalone page and the read-only dictionary tool. The page
// defines createSearch before this function.
export function createDictionary(d:Dictionary){
 const books=Object.keys(d.books)
 const norm=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u200b-\u200d]/gu,'').replaceAll('ς','σ').replaceAll('្ដ','្ត').replaceAll('ឱ្យ','ឲ្យ').replaceAll('យេស៊ូវ','យេស៊ូ').replace(/[^\p{L}\p{M}\p{N}]+/gu,'')
 const order=new Intl.Collator('km')
 const topics=[...new Set([...Object.keys(d.km),...Object.keys(d.en)])].map(id=>{
  const km=d.km[id],en=d.en[id],title=km?.title||en.title
  const labels=[title,id,en?.title,d.aliases[id],...(en?.aliases||[])].filter(Boolean).map(norm)
  return {id,title,subtitle:km?en?.title||id:'English',category:km?.category||'other',labels,body:norm((en?.body||[]).join(' ')),khmer:km?[title,d.aliases[id]]:[],text:km?.body.join(' ')||''}
 }).sort((a,b)=>order.compare(a.title,b.title))
 const greek=Object.entries(d.greek).map(([l,x])=>({
  id:'greek/'+l,title:l,subtitle:x.km,category:'greek',
  labels:[l,x.strong,x.km,...x.forms].map(norm),body:norm(x.gloss),khmer:[x.km,x.strong],text:''
 })).sort((a,b)=>a.title.localeCompare(b.title,'el'))
 // The plus sign distinguishes OSHB compound components such as 1035 and 1035+.
 const searchKey=(s:string)=>norm(s)+(/^(oshb\s*)?\d+\+$/i.test(s.trim())?'+':'')
 const hebrew=Object.entries(d.hebrew).map(([code,x])=>({
  id:'hebrew/'+code,title:x.lemma,subtitle:x.km,category:'hebrew',
  labels:[code,'OSHB '+code,...Object.values(x.books).map(b=>b.km),...x.forms].map(searchKey),body:norm(Object.values(x.books).map(b=>b.gloss).join(' ')),khmer:[...new Set(Object.values(x.books).map(b=>b.km)),code],text:''
 })).sort((a,b)=>a.title.localeCompare(b.title,'he'))
 const entries=[...topics,...greek,...hebrew]
 // Khmer is compared by whole clusters, in older and informal spellings too.
 // Making the keys takes a moment. The page calls prepare between frames, and
 // a search finishes whatever is left.
 const engine=createSearch(),vocabulary=new Set<string>()
 type Entry=typeof entries[number]
 const index:{x:Entry,names:string[],words:string[],key:string,full:{x:Entry,key:string}}[]=[]
 function prepare(ms=Infinity){
  const end=performance.now()+ms
  while(index.length<entries.length&&performance.now()<end)index.push(khmerKeys(entries[index.length]))
  return index.length===entries.length
 }
 function khmerKeys(x:Entry){
  const listed=x.khmer.filter(Boolean),names=listed.map(s=>engine.searchKey(s)),key=names.join('។')
  // Titles and glosses often list several words. Each can be the one meant.
  const words=listed.flatMap(s=>s.split(/[\s/();,]+/)).map(s=>engine.searchKey(s)).filter(Boolean)
  for(const w of words)if(/^[ក-ឳ]/.test(w)&&w.length<=24)vocabulary.add(w)
  return {x,names,words,key,full:{x,key:key+'។'+engine.searchKey(x.text)}}
 }
 function searchKhmer(query:string,matches:Entry[]){
  const forms=engine.forms(query)
  if(!forms.length)return []
  prepare()
  const chosen=new Set(matches),rows=index.filter(r=>chosen.has(r.x))
  const starts=(s:string,partial=false)=>forms.some(f=>s.startsWith(f)&&engine.find(s,f,partial)===0)
  const scored=rows.map(r=>({x:r.x,score:forms.includes(r.names[0]||'')?5:[...r.names,...r.words].some(s=>forms.includes(s))?4:
   r.words.some(s=>starts(s))?3:forms.some(f=>engine.find(r.key,f)>=0)?1:0}))
  // While someone types, the last cluster can still gain its vowels. Put such
  // words first unless what is typed is already a word.
  const unfinished=scored.some(r=>r.score>2)?.5:2
  rows.forEach((r,i)=>{
   if(scored[i].score<unfinished&&r.words.some(s=>starts(s,true)))scored[i].score=unfinished
   // An entry that begins this way comes before one that lists it later.
   if(scored[i].score&&starts(r.names[0]||'',true))scored[i].score+=.25
  })
  const named=scored.filter(r=>r.score).sort((a,b)=>b.score-a.score)
  const groups=[...engine.search(rows,query,vocabulary),...engine.search(rows.map(r=>r.full),query,vocabulary)]
  const found=new Set([...named,...groups.filter(g=>g.kind!=='near').flatMap(g=>g.hits as {x:Entry}[])].map(r=>r.x))
  if(found.size)return [...found]
  // Nothing has every word, so offer the entry for each one.
  const marks=new Set(groups.flatMap(g=>g.marks))
  return rows.filter(r=>r.words.some(w=>marks.has(w))).map(r=>r.x)
 }
 function search(query:string,category='all',limit=30,offset=0){
  const q=searchKey(query)
  const matches=category==='bible'?topics:category==='all'?entries:entries.filter(x=>x.category===category)
  const found=/[\u1780-\u17ff]/.test(query)?searchKhmer(query,matches):q?matches.map(x=>{
   const score=x.labels[0]===q?5:x.labels.includes(q)?4:x.labels.some(s=>s.startsWith(q))?3:x.labels.some(s=>s.includes(q))?2:q.length>=3&&x.body.includes(q)?1:0
   return {x,score}
  }).filter(item=>item.score).sort((a,b)=>b.score-a.score).map(r=>r.x):matches
  return {total:found.length,hits:found.slice(offset,offset+limit).map(({id,title,subtitle,category})=>({id,title,subtitle,category}))}
 }
 function lookup(id:string,offset=0,limit=30,book=''){
  function concordance<T extends Word>({uses,...rest}:T){
   const rows=book?uses.filter(x=>books[x[0]]===book):uses
   return {...rest,total:rows.length,offset,
    occurrences:rows.slice(offset,offset+limit).map(([b,c,v,i,f])=>({book:books[b],ref:c+':'+v,position:i,form:rest.forms[f]}))}
  }
  if(id.startsWith('greek/')){
   const lemma=id.slice(6).normalize('NFC')
   if(!Object.hasOwn(d.greek,lemma))return null
   return {type:'greek' as const,lemma,...concordance(d.greek[lemma])}
  }
  if(id.startsWith('hebrew/')){
   const code=id.slice(7)
   if(!Object.hasOwn(d.hebrew,code))return null
   const entry=d.hebrew[code], local=entry.books[book]
   return {type:'hebrew' as const,code,...concordance(entry),
     ...(local?{km:local.km,gloss:local.gloss,source:local.url}:{})}
  }
  if(!Object.hasOwn(d.km,id)&&!Object.hasOwn(d.en,id))return null
  const refs=(d.links[id]||[]).filter(x=>!book||x.startsWith(book+' '))
  return {type:'topic' as const,id,km:d.km[id],en:d.en[id],alias:d.aliases[id],sources:d.sources,
   total:refs.length,offset,references:refs.slice(offset,offset+limit)}
 }
 return {search,lookup,prepare}
}
