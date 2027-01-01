import {mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {brotliDecompressSync} from 'node:zlib'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {frame,hosts} from './analytics.js'
import {dir,project,hash,codes,otCodes} from './artifacts.js'
import {createDictionary,type Dictionary} from './dictionary.js'
import {flagsOf,kinds} from './flags.js'
import {createSearch} from './search.js'
import {shareHead} from './share.js'
import {icons,marks} from './shell.js'
import {baseText,createStudy,type Book} from './study.js'

// Keep precompressed production copies usable without repacking at startup.
const measured=process.env.PUBLIC_ORIGIN===hosts.reader
const path=resolve(process.env.STUDY_INPUT||resolve(project,'input/nt'))
const all:Record<string,Book>=Object.fromEntries(codes.map(c=>[c,JSON.parse(readFileSync(resolve(path,c+'.json'),'utf8'))]))
const books:Record<string,{html:string,data:string}>={}
// Khmer text of every verse, by book and chapter, for searching the whole
// Bible in the browser. Pages load it only when someone searches past a book.
const verseText=Object.fromEntries(codes.map(code=>{
  const chapters:string[][]=[]
  for(const [ref,{km}] of Object.entries(all[code].rows))(chapters[Number(ref.split(':')[0])-1]??=[]).push(km)
  return [code,chapters]
}))
// Words the edition uses, from the reviewed links and the runtime's word
// breaker, let the search split Khmer typed without spaces.
const {searchKey}=createSearch()
const tally=new Map<string,number>(),breaker=new Intl.Segmenter('km',{granularity:'word'})
for(const {rows} of Object.values(all))for(const {km,wordLinks} of Object.values(rows)){
  const linked=wordLinks.map(([a,b])=>km.slice(a,b))
  // The links are reviewed, so they win wherever the breaker disagrees.
  const broken=[...breaker.segment(km)].filter(s=>!wordLinks.some(([a,b])=>s.index<b&&a<s.index+s.segment.length)).map(s=>s.segment)
  for(const word of new Set([...linked,...broken].map(w=>searchKey(w))))if(/^[ក-ឳ].*[^។៕:]$/u.test(word)&&word.length<=24)tally.set(word,(tally.get(word)||0)+1)
}
const words=[...tally].filter(([,n])=>n>1).map(([word])=>word).sort()
const searchText='loadVerses('+JSON.stringify({verses:verseText,words:words.join(' ')})+')\n',search=hash(searchText)
mkdirSync(dir,{recursive:true})
// A packed copy from `npm run compress` belongs to the page it was made
// from. Drop one that no longer unpacks to this page, so the server never
// meets a stale copy.
function put(name:string,html:string){
  const path=resolve(dir,name)
  writeFileSync(path,html)
  try{if(brotliDecompressSync(readFileSync(path+'.br')).toString()!==html)rmSync(path+'.br')}catch{rmSync(path+'.br',{force:true})}
}
writeFileSync(resolve(dir,'search.js'),searchText)
// The picker can validate references to any book without a network request.
const counts=Object.fromEntries(codes.map(code=>{
  const sizes:number[]=[]
  for(const ref of Object.keys(all[code].rows)){
    const [c,v]=ref.split(':').map(Number)
    assert.equal(v,(sizes[c-1]||0)+1,code+' '+ref)
    sizes[c-1]=v
  }
  return [code,sizes]
}))
let verses=0,chapters=0
for(const code of codes){
const book=all[code],raw=JSON.stringify(book)+'\n'
assert.equal(book.book,code)
assert.deepEqual(book.catalog,all.JHN.catalog)
assert.deepEqual(Object.keys(book.catalog),codes)
const meta=book.catalog[code]
assert.equal(book.language==='he',otCodes.includes(code))
assert.equal(Object.keys(book.rows).length,meta.verses)
for(let c=1;c<=meta.chapters;c++)assert(book.rows[c+':1'])
verses+=meta.verses;chapters+=meta.chapters
const asset=(name:string)=>readFileSync(resolve(project,'reader',name),'utf8')
// An export that leaves the records out would look complete. Every book has some.
assert(Object.values(book.rows).some(v=>v.issues?.length),code+' has no records. Build its input with pilot/nt/reader_input.py')
let html=asset('index.html').replaceAll('ដំណឹងល្អតាមយ៉ូហាន',code==='JHN'?'ដំណឹងល្អតាមយ៉ូហាន':meta.title)
for(const [ref,v] of Object.entries(book.rows)){
  assert.equal(hash(v.km),v.hash,ref)
  assert.equal(v.id,'ed8.'+code+'.'+ref.replace(':','.'),ref)
  assert(v.note.en&&v.note.km&&v.g[v.focus-1]&&v.refs.every(([r])=>book.rows[r]||book.extra[r]||all[r.split(' ')[0]]?.rows[r.split(' ')[1]]),ref)
  assert.deepEqual(new Set(v.p.flatMap(g=>g[2])),new Set(v.g.map((_,i)=>i+1)),ref)
  assert(!v.km.includes('ឱ្យ')&&!v.note.km.includes('ឱ្យ'))
  // Only the published fields. A record of anything else has come from a draft.
  for(const {kind,follows,alternative,reason,...rest} of v.issues||[]){
    assert(kinds[kind]&&!Object.keys(rest).length,ref+' record')
    assert(follows===undefined||kind==='reading'&&follows===baseText[book.language||'grc'],ref+' base text')
    for(const text of [alternative.km,alternative.en,reason.km,reason.en])assert(text.trim()&&!/[\p{Cf}\p{Cc}\ufffd]/u.test(text),ref+' record text')
  }
  let end=0
  const linked=new Set<number>()
  for(const [a,b,i] of v.wordLinks){
    assert([a,b,i].every(Number.isInteger)&&end<=a&&a<b&&b<=v.km.length,ref)
    // Alternate readings have attested forms but may lack morphology.
    assert(!linked.has(i)&&v.g[i-1]?.[0]&&(v.g[i-1][2]||v.alternate),ref)
    const groups=v.p.filter(g=>g[2].includes(i))
    assert(groups.length===1&&groups[0][0]<=a&&b<=groups[0][1],ref)
    assert(/^[ក-ឳ][ក-៓]*$/u.test(v.km.slice(a,b))&&v.km[a-1]!=='្'&&v.km[b-1]!=='្'&&!/[\u17b4-\u17d3\u200c\u200d]/u.test(v.km[b]||''),ref)
    linked.add(i);end=b
  }
  let lastMarker=0
  for(const [a,b,ids,kind] of v.grammarLinks){
    assert(Number.isInteger(a)&&Number.isInteger(b)&&lastMarker<=a&&a<b&&b<=v.km.length,ref)
    assert(v.p.some(([x,y])=>x<=a&&b<=y),ref)
    assert(v.wordLinks.every(([x,y,i])=>y<=a||b<=x||(ids.includes(i)&&((x<=a&&b<=y)||((code==='GEN'||code==='RUT')&&a<=x&&y<=b)))),ref)
    assert(ids.length&&ids.every(i=>Number.isInteger(i)&&v.g[i-1]?.[4]),ref)
    if(kind==='clause'||book.language==='he')assert(v.grammarNotes?.[a]?.km&&v.grammarNotes[a].en,ref)
    assert((book.language==='he'&&['other','lexical'].includes(kind))||['clause','genitive','possessive','person','plural','past','future','passive'].includes(kind),ref)
    lastMarker=b
  }
  assert(v.xml||v.app.length)
  assert(!('editorial' in v||'firstDraft' in v||'pilot' in v))
}
// Keep the original offline pilot untouched. Fail on incompatible reader changes.
function patch(from:string,to:string){
  assert.equal(html.split(from).length,2,'Check reader integration hook '+from)
  html=html.replace(from,()=>to)
}
patch('<!--SHARE-->',shareHead(book))
for(const font of ['kantumruy-pro','noto-serif-khmer']){
  patch('FONT-'+font,readFileSync(resolve(project,'reader',font+'.woff2')).toString('base64'))
  html+='\n<!--'+asset(font+'.license')+'-->'
}
const read=(file:string)=>readFileSync(resolve(project,'ui',file),'utf8')
patch('/*CSS*/',asset('app.css')+'\n'+read('ask.css')+'\n'+read('account.css'))
// Keep the text available before the much larger study payload arrives.
const inline=(value:unknown)=>JSON.stringify(value).replaceAll('<','\\u003c')
const {title,catalog,headings}=book
patch('/*BOOK*/',inline({book:code,language:book.language,title,catalog,headings,counts,search:search.slice(0,12)}))
patch('/*START*/',asset('icons.js')+asset('start.js'))
html+='\n<!--'+asset('lucide.license')+'-->'
patch('/*TEXT*/',inline(Object.fromEntries(Object.entries(book.rows).map(([ref,{km,alternate,bracketed}])=>[ref,{km,alternate,bracketed}]))))
patch('/*STUDY*/',createStudy.toString())
patch('/*NAVIGATION*/','const createSearch='+createSearch.toString()+'\n'+asset('navigation.js'))
// Sign-in loads with the study tools. Reading never waits for it.
patch('/*JS*/',[read('account.js'),asset('helps.js'),asset('app.js'),asset('verse-menu.js'),asset('correction.js'),read('ask.js')].join('\n'))
patch('/*THEMES*/',asset('themes.css'))
patch('/*THEME*/',asset('theme.js'))
patch('<!--MARKS-->',marks)
patch('<!--APP-ICONS-->',icons)
patch('/*DATA*/',JSON.stringify(book).replaceAll('</','<\\/'))
if(measured)patch('</body>',frame('reader')+'</body>')
books[code]={data:hash(raw),html:hash(html)}
put(code+'.html',html)
writeFileSync(resolve(dir,code+'.json'),raw)
}
assert.equal(verses,11335);assert.equal(chapters,382)
// Keep the full concordance out of individual book downloads.
const d:Dictionary=JSON.parse(readFileSync(resolve(path,'../dictionary.json'),'utf8'))
assert.deepEqual(Object.keys(d.books),codes)
assert.equal(Object.keys(d.km).length,1046)
assert.equal(Object.keys(d.greek).length,5460)
assert.equal(Object.keys(d.hebrew).length,3167)
const raw=JSON.stringify(d)+'\n'
const asset=(name:string)=>readFileSync(resolve(project,'reader',name),'utf8')
let page=asset('dictionary.html')
function inject(key:string,value:string){
 assert.equal(page.split(key).length,2,key)
 page=page.replace(key,()=>value)
}
for(const font of ['kantumruy-pro','noto-serif-khmer']){
 inject('FONT-'+font,readFileSync(resolve(project,'reader',font+'.woff2')).toString('base64'))
 page+='\n<!--'+asset(font+'.license')+'-->'
}
inject('/*THEMES*/',asset('themes.css'))
inject('/*THEME*/',asset('theme.js'))
inject('<!--MARKS-->',marks)
inject('<!--APP-ICONS-->',icons)
inject('/*STYLE*/',asset('dictionary.css'))
inject('/*RETURN*/',asset('icons.js')+asset('return.js'))
page+='\n<!--'+asset('lucide.license')+'-->'
inject('/*SEARCH*/',createSearch.toString())
inject('/*FACTORY*/',createDictionary.toString())
inject('/*APP*/',asset('dictionary.js'))
inject('/*DICTIONARY*/',JSON.stringify(d).replaceAll('<','\\u003c'))
if(measured)inject('</body>',frame('reader')+'</body>')
put('dictionary.html',page)
writeFileSync(resolve(dir,'dictionary.json'),raw)
const dictionary={data:hash(raw),html:hash(page)}
const manifest={dictionary,search,edition:8,status:'draft',data:hash(JSON.stringify(books)),books}
writeFileSync(resolve(dir,'manifest.json'),JSON.stringify(manifest,null,2)+'\n')
// The review site would otherwise read every book at each start to find these.
writeFileSync(resolve(dir,'flags.json'),JSON.stringify({data:manifest.data,flags:flagsOf(code=>all[code])})+'\n')
console.log('Built',codes.length,'books',chapters,verses,manifest.data)
