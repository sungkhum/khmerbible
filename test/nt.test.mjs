import test from 'node:test'
import assert from 'node:assert/strict'
import {codes,load} from '../dist/artifacts.js'
import {createStudy} from '../dist/study.js'

test('NT coverage, named references, source citations and draft boundaries',()=>{
  const resolver=createStudy(load().book)
  let chapters=0,verses=0,words=0,alternate=0
  for(const code of codes){
    const {book}=load(code),s=createStudy(book),meta=book.catalog[code]
    chapters+=meta.chapters
    for(const name of [code,meta.name,meta.title,meta.abbr]){
      assert.equal(resolver.target(name+' ១:១')?.code,code,name)
      assert.equal(s.ask(name+' ១:១').record.citation.book,code,name)
    }
    for(const [ref,v] of Object.entries(book.rows)){
      const {citation,records}=s.explain(ref)
      assert.match(citation.greek,/\.xml#L\d+$/)
      assert(citation.ulb.includes('-'+code+'.usfm#L'))
      assert(records[0].km&&records[0].en)
      assert.equal(s.compare(ref).edition8,v.km)
      assert(v.p.every(([a,b])=>a>=0&&b>a&&b<=v.km.length))
      for(const key of ['firstDraft','beforeReview','editorial','suggestions','alerts','pilot'])assert(!Object.hasOwn(v,key))
      verses++;words+=v.g.length;if(v.alternate) alternate++
    }
  }
  assert.deepEqual([codes.length,chapters,verses,words,alternate],[27,260,7959,137969,30])
  assert.equal(resolver.ask('John 1:1 and 1JN 1:1').status,'outside')
  assert.equal(resolver.target('Genesis 1:1'),null)
})

test('word suggestions distinguish repeated names, compounds, and phrase-only evidence',()=>{
  const {book}=load('MAT'),s=createStudy(book)
  const opening=s.studyWord('1:1',8)
  assert.deepEqual(opening.word.khmer,['អប្រាហាំ'])
  assert.equal(opening.word.alignment,'word-or-compound')
  assert.match(opening.word.contextPhrases[0],/ពូជពង្ស/)
  assert.deepEqual(opening.positions.slice(2).map(x=>x.khmer[0]),
    ['ព្រះយេស៊ូវ','គ្រីស្ទ','ព្រះរាជវង្ស','ដាវីឌ','ពូជពង្ស','អប្រាហាំ'])
  assert.deepEqual(s.ask('Matthew 1:1 «អប្រាហាំ»').matchedPositions,[8])
  assert.equal(s.studyWord('1:2',3).word.alignment,'phrase')
  assert.notDeepEqual(s.wordLink(book.rows['1:2'],4),s.wordLink(book.rows['1:2'],5))
  assert.equal(s.studyWord('4:19',3).word.alignment,'phrase')
  assert.equal(s.studyWord('2:5',4).word.alignment,'phrase')
  const john=createStudy(load().book)
  const positions=john.studyWord('3:16').positions
  assert.deepEqual(positions.find(p=>p.form==='μονογενῆ').khmer,['តែមួយគត់'])
})
