import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {dir,project,hash} from './artifacts.js'
import {createStudy,type Book} from './study.js'

const path=resolve(process.env.STUDY_INPUT||resolve(project,'input/study.json'))
const source=readFileSync(path,'utf8').replace('Private reader prototype. No publication approval.','Public preview. This draft has not received final editorial approval.')
const book:Book=JSON.parse(source)
const raw=JSON.stringify(book,null,1)+"\n"
const asset=(name:string)=>readFileSync(resolve(project,'reader',name),'utf8')
let html=asset('index.html')
const counts=[51,25,36,54,47,71,53,59,41,42,57,50,38,31,27,33,26,40,42,31,25]
assert.deepEqual(Object.keys(book.rows),counts.flatMap((n,c)=>Array.from({length:n},(_,i)=>(c+1)+':'+(i+1))))
for(const [ref,v] of Object.entries(book.rows)){
  assert.equal(hash(v.km),v.hash,ref)
  assert.equal(v.id,'ed8.JHN.'+ref.replace(':','.'),ref)
  assert(v.note.en&&v.note.km&&v.g[v.focus-1]&&v.refs.every(([r])=>book.rows[r]||book.extra[r]),ref)
  assert.deepEqual(new Set(v.p.flatMap(g=>g[2])),new Set(v.g.map((_,i)=>i+1)),ref)
  assert.equal(Boolean(v.rp),ref==='5:4'||ref==='7:53'||/^8:([1-9]|10|11)$/.test(ref))
}
// Keep the original offline pilot untouched. Fail on incompatible reader changes.
function patch(from:string,to:string){
  assert.equal(html.split(from).length,2,'Check reader integration hook '+from)
  html=html.replace(from,()=>to)
}
for(const font of ['kantumruy-pro','noto-serif-khmer']){
  patch('FONT-'+font,readFileSync(resolve(project,'reader',font+'.woff2')).toString('base64'))
  html+='\n<!--'+asset(font+'.license')+'-->'
}
patch('/*CSS*/',asset('app.css'))
patch('/*JS*/',asset('app.js'))
const brand=(name:string)=>readFileSync(resolve(project,'brand',name+'.svg'),'utf8')
patch('<!--BRAND-->',brand('khmerbible').replace('role="img" aria-labelledby="kb-title"','aria-hidden="true"'))
patch('FAVICON-DATA','data:image/svg+xml;base64,'+Buffer.from(brand('favicon')).toString('base64'))
patch('/*DATA*/',JSON.stringify(book).replaceAll('</','<\\/'))
const read=(file:string)=>readFileSync(resolve(project,'ui',file),'utf8')
patch('</style>',read('ask.css')+'\n</style>')
patch('<button id="font"',`<button id="openAsk" data-i="ask" aria-label="សួរអំពីការបកប្រែ">សួរ</button><button id="font"`)
patch("const paths={","const paths={ask:'M8 20L3 22L4 17Q2 15 2 11A10 9 0 1 1 12 20H8M9 8A3 3 0 1 1 13 11L12 12V13M12 16v.1',")
patch("source:'ប្រភព'}","source:'ប្រភព',ask:'សួរ'}")
patch("['notes','word','links','source'].includes(t)","Object.hasOwn(tabLabels,t)")
patch("links,source:sources})[tab]", "links,source:sources,ask:askPanel})[tab]")
patch('appearance();initial()', 'const study=('+createStudy.toString()+')(data)\n'+read('ask.js')+'\nappearance();initial()')
const manifest={book:'JHN',edition:8,status:'draft',data:hash(raw),html:hash(html)}
mkdirSync(dir,{recursive:true})
for(const [file,contents] of Object.entries({'index.html':html,'study.json':raw,'manifest.json':JSON.stringify(manifest,null,2)+'\n'}))
  writeFileSync(resolve(dir,file),contents)
console.log('Built reader and MCP data',manifest.data)
