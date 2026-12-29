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

// Shared by the standalone page and the read-only dictionary tool.
export function createDictionary(d:Dictionary){
 const books=Object.keys(d.books)
 const norm=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u200b-\u200d]/gu,'').replaceAll('ς','σ').replaceAll('្ដ','្ត').replaceAll('ឱ្យ','ឲ្យ').replaceAll('យេស៊ូវ','យេស៊ូ').replace(/[^\p{L}\p{M}\p{N}]+/gu,'')
 const order=new Intl.Collator('km')
 const topics=[...new Set([...Object.keys(d.km),...Object.keys(d.en)])].map(id=>{
  const km=d.km[id],en=d.en[id],title=km?.title||en.title
  const labels=[title,id,en?.title,d.aliases[id],...(en?.aliases||[])].filter(Boolean).map(norm)
  return {id,title,subtitle:km?en?.title||id:'English',category:km?.category||'other',labels,body:norm([...(km?.body||[]),...(en?.body||[])].join(' '))}
 }).sort((a,b)=>order.compare(a.title,b.title))
 const greek=Object.entries(d.greek).map(([l,x])=>({
  id:'greek/'+l,title:l,subtitle:x.km,category:'greek',
  labels:[l,x.strong,x.km,...x.forms].map(norm),body:norm(x.gloss)
 })).sort((a,b)=>a.title.localeCompare(b.title,'el'))
 // The plus sign distinguishes OSHB compound components such as 1035 and 1035+.
 const searchKey=(s:string)=>norm(s)+(/^(oshb\s*)?\d+\+$/i.test(s.trim())?'+':'')
 const hebrew=Object.entries(d.hebrew).map(([code,x])=>({
  id:'hebrew/'+code,title:x.lemma,subtitle:x.km,category:'hebrew',
  labels:[code,'OSHB '+code,...Object.values(x.books).map(b=>b.km),...x.forms].map(searchKey),body:norm(Object.values(x.books).map(b=>b.gloss).join(' '))
 })).sort((a,b)=>a.title.localeCompare(b.title,'he'))
 const entries=[...topics,...greek,...hebrew]
 function search(query:string,category='all',limit=30,offset=0){
  const q=searchKey(query)
  const matches=category==='bible'?topics:category==='all'?entries:entries.filter(x=>x.category===category)
  const found=q?matches.map(x=>{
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
 return {search,lookup}
}
