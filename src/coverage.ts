import {codes} from './artifacts.js'
import {sizes} from './review.js'

// How far the review of each verse has come, for guiding people to verses
// nobody at their level has reviewed. It is worked out from the responses, so
// nothing is stored, and only for the exact wording they were made on.
//
//  0  not yet reviewed
//  1  reviewed by a reader: enough signed-in people have responded
//  2  reviewed by an editor: an editor has responded, signed a check or
//     decided a response, and no problem or suggestion is still undecided
//  3  a problem or suggestion is waiting. Only editors are told
//
// These are levels of review. None of them means the wording is approved.
export const readersNeeded=1
export type Verse={readers:number,editor:boolean,open:number}
export const levelOf=({readers,editor,open}:Verse,desk=false)=>desk&&open?3:editor&&!open?2:readers>=readersNeeded||editor?1:0

const starts=new Map<string,number[]>()
let count=0
for(const code of codes)starts.set(code,sizes.get(code)!.map(size=>{const at=count;count+=size;return at}))
export const place=(code:string,ref:string)=>{const [c,v]=ref.split(':').map(Number);return starts.get(code)![c-1]+v-1}
export const blank=()=>new Uint8Array(count)
// Added to the level of a verse this person has responded to.
export const mine=4
const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
// Two verses to a letter, by book. A book nobody has touched is left out.
export function pack(all:Uint8Array){
  const books:Record<string,string>={}
  for(const code of codes){
    const from=starts.get(code)![0],size=sizes.get(code)!.reduce((a,b)=>a+b)
    const part=all.subarray(from,from+size)
    if(!part.some(Boolean))continue
    let text=''
    for(let i=0;i<size;i+=2)text+=letters[part[i]|(part[i+1]??0)<<3]
    books[code]=text
  }
  return books
}

// Two people on the same list would keep meeting on the same verse. The first
// to answer in a chapter has it for a while, and others at the same level are
// led past it. This is only a hint, so memory is enough.
const minutes=20
const held=new Map<string,{by:string,at:number}>()
export function hold(user:string,desk:boolean,code:string,ref:string){
  const key=(desk?'desk ':'')+code+' '+ref.split(':')[0],now=Date.now(),holder=held.get(key)
  if(!holder||holder.by===user||now-holder.at>minutes*60000)held.set(key,{by:user,at:now})
}
export function busyFor(user:string,desk:boolean){
  const now=Date.now(),list:string[]=[]
  for(const [key,{by,at}] of held)if(now-at>minutes*60000)held.delete(key);else if(by!==user&&key.startsWith('desk ')===desk)list.push(desk?key.slice(5):key)
  return list
}
