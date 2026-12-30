// Khmer search, shared by the reader, the dictionary and the dictionary tool.
// Khmer is written without spaces and one word can be typed several ways that
// look the same. Compare a key for each text and keep the text untouched.
// A key works in clusters, a base letter with its subscripts and vowels, so
// ចាស់ (old) is not found inside ព្រះជាម្ចាស់ (Lord).
type Entry={key:string}
type Token={forms:string[],hits:Set<Entry>,common:boolean}
type Part={word:string,known?:boolean}
export type Group<T>={kind:'phrase'|'words'|'near',hits:T[],marks:string[]}
export function createSearch(){
 const cluster=/([ក-ឳ])((?:្[ក-ឳ]|[\u17b4-\u17d1\u17d3\u17dd\u200b-\u200d])*)|./gsu
 const attached=/[\u17b4-\u17d3\u17dd]/
 const letters:Record<string,string>={'ឡ':'ល','ឲ':'ឱ','ឣ':'អ'}
 const order=(c:string)=>/[៉៊]/.test(c)?0:/[\u17b4-\u17c5]/.test(c)?1:2
 const seen=new Map<string,string>()
 function clusterKey(all:string,base?:string,rest?:string){
  if(!base)return /[\p{L}\p{N}។៕:]/u.test(all)?all.replace(/[០-៩]/,c=>String(c.charCodeAt(0)-6112)):''
  if(!rest)return letters[base]||base
  let key=seen.get(all)
  if(key!==undefined)return key
  // Subscript ដ and ត look alike. Subscript រ goes last, as in Unicode.
  const below=(rest.match(/្[ក-ឳ]/g)||[]).map(s=>s==='្ដ'?'្ត':s==='្ឡ'?'្ល':s).sort((a,b)=>+(a==='្រ')-+(b==='្រ'))
  const marks=[...new Set(rest.replace(/្[ក-ឳ]|[\u17b4\u17b5\u200b-\u200d]/g,'').replaceAll('ៈ','ះ'))]
   .sort((a,b)=>order(a)-order(b)||(a<b?-1:1)).join('')
   // Two keystrokes for one vowel, as some keyboards allow.
   .replace('\u17b8\u17c1','ើ').replace('\u17b6\u17c1','ោ')
  key=(letters[base]||base)+below.join('')+marks
  seen.set(all,key)
  return key
 }
 // With a map, record where each key character came from.
 function searchKey(text:string,map?:number[][]){
  let key=''
  for(const m of text.toLowerCase().matchAll(cluster)){
   const part=clusterKey(m[0],m[1],m[2])
   if(map)for(let i=0;i<part.length;i++)map.push([m.index,m.index+m[0].length])
   key+=part
  }
  return key
 }
 // Common spellings that differ from the ones this edition uses.
 const spell=(q:string)=>q.normalize('NFC').replaceAll('អោយ','ឲ្យ').replace(/យេស៊ូ(?!វ)/g,'យេស៊ូវ')
 // កំលាំង and កម្លាំង are the same word. Try both.
 const spellings=(key:string)=>[...new Set([key,key.replace(/([ក-ឳ])ំ(?=[ក-ឳ])/g,'$1ម្'),key.replace(/([ក-ឳ])ម្(?=[ក-ឳ])/g,'$1ំ')])]
 function find(key:string,needle:string,partial=false,from=0){
  for(let i=key.indexOf(needle,from);i>=0;i=key.indexOf(needle,i+1)){
   if(key[i-1]==='្')continue
   const next=key[i+needle.length]
   // While someone types, the last cluster can still gain its vowels.
   if(partial||!next||!attached.test(next))return i
  }
  return -1
 }
 const has=(key:string,forms:string[],partial=false)=>forms.some(f=>find(key,f,partial)>=0)
 // Every way to write what was typed, as keys.
 const forms=(raw:string)=>{const key=searchKey(spell(raw.trim().slice(0,120))).replace(/[។៕:]/g,'');return key?spellings(key):[]}
 // Split run-together Khmer into the fewest words the edition uses. Browsers
 // break Khmer differently and cut names such as យេស៊ូវ, so none is asked.
 // Clusters that fit no word stay together as one.
 function split(key:string,vocabulary:Set<string>){
  const at=[0]
  for(const m of key.matchAll(cluster))at.push(m.index+m[0].length)
  const best:{cost:number,parts:Part[]}[]=[{cost:0,parts:[]}]
  for(let end=1;end<at.length;end++){
   for(let start=Math.max(0,end-16);start<end;start++){
    const word=key.slice(at[start],at[end]),before=best[start],known=spellings(word).some(w=>vocabulary.has(w))
    if(!known&&end-start>1)continue
    const cost=before.cost+(known?1:3)
    if(best[end]&&cost>=best[end].cost)continue
    const last=before.parts.at(-1)
    best[end]={cost,parts:!known&&last&&!last.known?[...before.parts.slice(0,-1),{word:last.word+word}]:[...before.parts,{word,known}]}
   }
  }
  return best.at(-1)!.parts.map(p=>p.word)
 }
 // The shortest stretch of a key that holds every word.
 function spread(key:string,tokens:Token[]){
  const at:number[][]=[]
  tokens.forEach((t,n)=>{for(const f of t.forms)for(let i=find(key,f);i>=0;i=find(key,f,false,i+1))at.push([i,i+f.length,n])})
  at.sort((a,b)=>a[0]-b[0])
  const last:number[][]=[];let best=key.length
  for(const [i,end,n] of at){
   last[n]=[i,end]
   if(Object.keys(last).length===tokens.length)best=Math.min(best,Math.max(...last.map(x=>x[1]))-Math.min(...last.map(x=>x[0])))
  }
  return best
 }
 // entries hold a key each, in Bible order. Return groups of entries, best
 // first, with the words to mark: the phrase, then all of its words in any
 // order, then the closest verses when nothing has them all.
 function search<T extends Entry>(entries:T[],raw:string,vocabulary=new Set<string>()):Group<T>[]{
  const phrase=forms(raw)
  if(!phrase.length)return []
  const groups:Group<T>[]=[],found=new Set<T>()
  const add=(kind:Group<T>['kind'],hits:T[],marks:string[])=>{
   hits=hits.filter(e=>!found.has(e))
   if(hits.length)groups.push({kind,hits,marks})
   for(const e of hits)found.add(e)
  }
  add('phrase',entries.filter(e=>has(e.key,phrase)),phrase)
  // An unfinished word, before trying to split it.
  if(!groups.length){
   add('phrase',entries.filter(e=>has(e.key,phrase,true)),phrase)
   if(groups.length)return groups
  }
  const typed=spell(raw.trim().slice(0,120)).split(/[\s\u200b]+/).map(w=>searchKey(w).replace(/[។៕:]/g,''))
  const tokens:Token[]=[...new Set(typed.flatMap(w=>w?split(w,vocabulary):[]))].map(word=>{
   const forms=spellings(word),hits=new Set<Entry>(entries.filter(e=>has(e.key,forms)))
   return {forms,hits,common:hits.size>entries.length*.2}
  })
  if(tokens.length>1){
   // Everyday words such as ដែល need not match when others can decide.
   const telling=tokens.filter(t=>!t.common),needed=telling.length>1?telling:tokens
   const marks=needed.flatMap(t=>t.forms)
   // Verses that keep the words close together are likeliest to be the one.
   if(needed.length>1)add('words',entries.filter(e=>needed.every(t=>t.hits.has(e))).map(e=>[e,spread(e.key,needed)] as const).sort((a,b)=>a[1]-b[1]).map(([e])=>e),marks)
   if(!groups.length){
    const weight=(t:Token)=>Math.log(1+entries.length/t.hits.size)
    const known=needed.filter(t=>t.hits.size),total=known.reduce((n,t)=>n+weight(t),0)
    const close=known.length?entries.map(e=>[e,known.filter(t=>t.hits.has(e))] as const).filter(([,held])=>held.length):[]
    const several=close.filter(([,held])=>held.length>1),pool=several.length?several:close
    const near=pool.map(([e,held])=>[e,held.reduce((n,t)=>n+weight(t),0)] as const).filter(([,n])=>n>=total*.35).sort((a,b)=>b[1]-a[1]).slice(0,30).map(([e])=>e)
    add('near',near,marks)
   }
  }
  return groups
 }
 // Ranges of the original text to mark, always whole clusters.
 function marked(text:string,marks:string[]){
  const map:number[][]=[],key=searchKey(text,map),ranges:number[][]=[]
  for(const mark of marks){
   const exact=find(key,mark,false)>=0
   for(let i=find(key,mark,!exact);i>=0;i=find(key,mark,!exact,i+mark.length))ranges.push([map[i][0],map[i+mark.length-1][1]])
  }
  ranges.sort((a,b)=>a[0]-b[0]||b[1]-a[1])
  const merged:number[][]=[]
  for(const [a,b] of ranges){const last=merged.at(-1);if(last&&a<=last[1])last[1]=Math.max(last[1],b);else merged.push([a,b])}
  return merged
 }
 return {searchKey,forms,find,search,marked}
}
