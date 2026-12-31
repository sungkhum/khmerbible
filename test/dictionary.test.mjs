import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {codes,otCodes,load,loadDictionary} from '../dist/artifacts.js'
import {createDictionary} from '../dist/dictionary.js'
import {createStudy} from '../dist/study.js'

test('search, source articles, paging and every indexed Greek position',()=>{
 const {manifest}=load(),d=loadDictionary(manifest),api=createDictionary(d)
 assert(readFileSync('scripts/fetch-preview.mjs','utf8').includes("const expectedDictionary='"+manifest.dictionary.data+"'"))
 assert.equal(api.search('','bible').total,1048)
 assert.equal(Object.keys(d.km).length,1046)
 assert.equal(Object.keys(d.en).length,1011)
 assert.equal(api.search('','greek').total,5460)
 for(const s of ['ជំនឿ','faith'])assert.equal(api.search(s,'bible').hits[0].id,'faith')
 for(const s of ['λόγος','λογος','G3056','λόγου'])assert.equal(api.search(s,'greek').hits[0].id,'greek/λόγος')
 assert.equal(api.lookup('__proto__'),null)
 assert.equal(api.lookup('greek/toString'),null)
 const logs=api.lookup('greek/λόγος',0,2,'JHN')
 assert.deepEqual(logs.occurrences.map(o=>o.ref),['1:1','1:1'])
 assert.deepEqual(api.lookup('greek/λόγος',1,1,'JHN').occurrences,[logs.occurrences[1]])
 const rows=codes.map(c=>load(c).book.rows),seen=new Set()
 for(const [lemma,x] of Object.entries(d.greek)){
  assert(x.km&&x.gloss&&x.uses.length)
  for(const [b,c,v,p,f] of x.uses){
   const w=rows[b][c+':'+v].g[p-1]
   assert.equal(w[2].normalize('NFC'),lemma)
   assert.equal(w[0],x.forms[f])
   seen.add([b,c,v,p].join('/'))
  }
 }
 assert.equal(seen.size,137520)
 for(const list of Object.values(d.links))for(const ref of list){
  const [b,r]=ref.split(' ')
  assert(rows[codes.indexOf(b)][r],ref)
 }
})

test('Khmer spellings, unfinished words and several words find their entries',()=>{
 const {manifest}=load(),d=loadDictionary(manifest),api=createDictionary(d)
 const ids=(q,category='all')=>api.search(q,category,50).hits.map(h=>h.id)
 // Every Khmer title finds its own article.
 for(const [id,{title}] of Object.entries(d.km))assert(api.search(title,'bible',5).hits.some(h=>h.id===id||h.title===title),title)
 for(const [typed,printed] of [['កំលាំង','កម្លាំង'],['ស្រលាញ់','ស្រឡាញ់'],['សេចក្តីស្រលាញ់','សេចក្ដីស្រឡាញ់'],['អោយពរ','ឲ្យពរ'],['ស្រ្តី','ស្ត្រី'],['បំរើ','បម្រើ'],['ខ្ញំុ','ខ្ញុំ']]){
  assert(ids(typed).length,typed)
  assert.deepEqual(ids(typed),ids(printed),typed)
 }
 assert.equal(ids('សេចក្តីស្រលាញ់')[0],'love')
 assert.equal(ids('បាប')[0],'sin')
 // ចាស់ (old) is not the end of ម្ចាស់ (lord).
 assert(!ids('ចាស់','greek').includes('greek/κύριος'))
 assert(ids('ជំន').slice(0,5).includes('faith'))
 for(const q of ['ជំនឿ សង្ឃឹម','សង្ឃឹម ជំនឿ'])for(const id of ['faith','hope'])assert(ids(q,'bible').includes(id),q)
 assert.equal(ids('ព្រះជាម្ចាស់ស្រឡាញ់')[0],'greek/φιλόθεος')
 assert.equal(ids('៣០៥៦','greek')[0],'greek/λόγος')
 for(const q of ['ឆ្ឆ្ឆ្ឆ','។','្្្់់'])assert.deepEqual(ids(q),[],q)
 // Pages of results never repeat an entry.
 const {total}=api.search('ព្រះ','all',1),paged=[]
 for(let i=0;i<total;i+=50)paged.push(...api.search('ព្រះ','all',50,i).hits.map(h=>h.id))
 assert.equal(new Set(paged).size,total)
})

test('each verse has focused study in both languages, independent of its translation note',()=>{
 let insights=0,textual=0,comparisons=0,links=0,questions=0
 for(const code of codes){
  const {book}=load(code),study=createStudy(book)
  questions+=book.helps.library.km_tq.length
  for(const ref of Object.keys(book.rows)){
   const g=study.studyGuide(ref)
   if(g.insight)insights++
   if(g.textual)textual++
   if(g.comparison)comparisons++
   links+=g.background.length
   for(const l of ['km','en']){
    assert(g.insight?.text[l]||g.textual?.text[l]||g.passage.some(x=>x.refs.length===1&&x.text[l])||
      g.referenceNotes.some(x=>x.language===l&&(x.focus===ref||x.range===ref+'-'+ref.split(':')[1])),code+' '+ref+' '+l)
   }
   for(const x of g.referenceNotes){
    if(x.focus)assert.equal(x.focus,ref)
    assert.match(x.citation.url,/^https:.*#L\d+$/)
   }
  }
 }
 assert.deepEqual([insights,textual,comparisons,links,questions],[5698,70,4363,11563,3099])
})

test('every Hebrew concordance entry points to the indexed OSHB word',()=>{
 const {manifest}=load('RUT'),d=loadDictionary(manifest),api=createDictionary(d)
 const books=Object.fromEntries(otCodes.map(code=>[code,load(code).book]))
 const seen=new Set()
 for(const [id,item] of Object.entries(d.hebrew)){
  const key='hebrew/'+id
  assert.equal(api.search('OSHB '+id,'hebrew').hits[0].id,key)
  const entry=api.lookup(key,0,item.uses.length)
  assert.equal(entry.total,item.uses.length)
  for(const {book:code,ref,position,form} of entry.occurrences){
   const book=books[code]
   assert.equal(item.books[code].km,book.terms[id])
   const word=book.rows[ref].g[position-1]
   assert.equal(word[0],form)
   assert.equal(word[2],id)
   seen.add(code+ref+'/'+position)
  }
 }
 assert.equal(seen.size,44027)
})
