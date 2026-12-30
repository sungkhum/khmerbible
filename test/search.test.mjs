import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'

const {searchKey,search,marked}=new Function(readFileSync('reader/search.js','utf8')+';return createSearch()')()
const text=JSON.parse(readFileSync('bundle/search.js','utf8').slice('loadVerses('.length,-2))
const words=new Set(text.words.split(' '))
const all=Object.entries(text.verses).flatMap(([code,chapters])=>chapters.flatMap((c,i)=>c.map((km,j)=>({code,ref:code+' '+(i+1)+':'+(j+1),km,key:searchKey(km)}))))
const find=(query,entries=all)=>search(entries,query,words)
const refs=group=>group.hits.map(e=>e.ref)

test('search keys join spellings that look alike and leave the verse text alone',()=>{
 for(const [a,b] of [['សេចក្តី','សេចក្ដី'],['ស្រលាញ់','ស្រឡាញ់'],['ឱ្យ','ឲ្យ'],['ព្រះ\u200bជា\u200bម្ចាស់','ព្រះជាម្ចាស់'],['ខ្ញំុ','ខ្ញុំ'],['ស្រ្តី','ស្ត្រី'],['២៣','23']])assert.equal(searchKey(a),searchKey(b),a)
 assert.notEqual(searchKey('កា'),searchKey('ក'))
 assert.equal(all.length,11181)
})
test('a Khmer word is not found inside another cluster',()=>{
 const old=find('ចាស់')[0]
 assert(old.hits.length>90&&old.hits.length<150)
 assert(all.filter(e=>e.km.includes('ចាស់')).length>3000)
 for(const e of old.hits)for(const [a,b] of marked(e.km,old.marks)){
  assert.notEqual(e.km[a-1],'្',e.ref);assert(!/[\u17b4-\u17d3]/.test(e.km[b]||''),e.ref)
 }
 assert.equal(find('ក')[0].hits.some(e=>marked(e.km,['ក']).some(([a,b])=>/[\u17b6-\u17d3]/.test(e.km[b]||''))),false)
})
test('older and informal spellings find the words this edition prints',()=>{
 for(const [typed,printed] of [['កំលាំង','កម្លាំង'],['សំរាប់','សម្រាប់'],['បំរើ','បម្រើ'],['អោយ','ឲ្យ'],['យេស៊ូ','យេស៊ូវ'],['ស្រលាញ់','ស្រឡាញ់']])
  assert.deepEqual(refs(find(typed)[0]),refs(find(printed)[0]),typed)
})
test('phrases, separate words and run-together words come in that order',()=>{
 assert.equal(refs(find('ព្រះជាម្ចាស់ស្រឡាញ់មនុស្សលោក')[0])[0],'JHN 3:16')
 assert.deepEqual(find('ព្រះជាម្ចាស់ស្រឡាញ់មនុស្សលោក').map(g=>g.kind),['phrase','words'])
 for(const query of ['ជំនឿ សង្ឃឹម ស្រឡាញ់','ស្រឡាញ់ ជំនឿ សង្ឃឹម'])assert(refs(find(query)[0]).includes('1CO 13:13'))
 assert.equal(refs(find('យេស៊ូវយំ')[0])[0],'JHN 11:33')
 assert.deepEqual(refs(find('ត្រីធំលេបយ៉ូណាស')[0]),['JON 2:1'])
 assert.equal(refs(find('បង្កើតមេឃនិងផែនដី')[0])[0],'GEN 1:1')
 // No verse is listed twice.
 for(const query of ['សេចក្ដីស្រឡាញ់','កុំខ្លាច']){const list=find(query).flatMap(refs);assert.equal(new Set(list).size,list.length)}
})
test('unfinished words match while typing and unknown text finds nothing',()=>{
 assert(refs(find('ស្រឡាញ')[0]).includes('JHN 3:16'))
 for(const query of ['','   ','។','zzzz','ឆ្ឆ្ឆ្ឆ'])assert.deepEqual(find(query),[],query)
 assert.doesNotThrow(()=>find('(['.repeat(30)+'្្្់់'))
})
test('results can be limited to a testament or a book',()=>{
 const book=code=>all.filter(e=>e.code===code)
 assert.equal(refs(find('បង្កើត',book('GEN'))[0])[0],'GEN 1:1')
 assert(find('បង្កើត',book('GEN'))[0].hits.every(e=>e.code==='GEN'))
})
