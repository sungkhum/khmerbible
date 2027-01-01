import test from 'node:test'
import assert from 'node:assert/strict'
import {codes,ntCodes,load} from '../dist/artifacts.js'
import {createStudy} from '../dist/study.js'

test('NT coverage, named references, source citations and draft boundaries',()=>{
  const resolver=createStudy(load().book)
  let chapters=0,verses=0,words=0,alternate=0
  for(const code of ntCodes){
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
  assert.deepEqual([ntCodes.length,chapters,verses,words,alternate],[27,260,7959,137969,30])
  assert.equal(resolver.ask('John 1:1 and 1JN 1:1').status,'outside')
  assert.equal(resolver.target('Genesis 1:1').code,'GEN')
})

test('verse notes explain the Khmer and never read as editing instructions',()=>{
  const en=/^(Add|Change|Replace|Remove|Restore|Drop|Move|Avoid|Rephrase|Reword|Swap|Insert|Delete|Correct)(s|d|ed|es)?\b|\b(more natural(ly)?|sounds? (stiff|awkward|odd|foreign|unnatural|strange)|awkward|redundant|clumsy|stilted|wordy|calque|now reads|smoother|(is|are|was|were) (changed|replaced|dropped) )\b/i
  const km=/^(ប្ដូរ|ប្តូរ|លុប|ជំនួស(ពាក្យ| «)|កែ(ពាក្យ| «)|ដក(ពាក្យ| «)|ដាក់(?!និងចារ)|ប្រើ( «|ពាក្យ)|បន្ថែម|រក្សា(ពាក្យ| «))/
  for(const code of codes)for(const [ref,{note}] of Object.entries(load(code).book.rows))assert(!en.test(note.en)&&!km.test(note.km),code+' '+ref+' '+note.en)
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
  assert.deepEqual(s.studyWord('4:19',3).word.khmer,['អ្នកទាំងពីរ'])
  assert.deepEqual(s.studyWord('2:5',4).word.khmer,['ស្ដេច'])
  const john=createStudy(load().book)
  const positions=john.studyWord('3:16').positions
  assert.deepEqual(positions.find(p=>p.form==='μονογενῆ').khmer,['តែមួយគត់'])
})

test('context governs pronouns and compounds, including readings without morphology',()=>{
  const luke=createStudy(load('LUK').book)
  assert.deepEqual(luke.studyWord('22:31',7).word.khmer,['អ្នករាល់គ្នា'])
  assert.deepEqual(luke.studyWord('22:32',5).word.khmer,['អ្នកផ្ទាល់'])
  const john=createStudy(load('JHN').book)
  for(const i of [3,11])assert.deepEqual(john.studyWord('17:2',i).word.khmer,['ព្រះបុត្រា'])
  assert.deepEqual(john.studyWord('1:3',4).word.khmer,['កើតមក'])
  assert.deepEqual(john.studyWord('1:3',9).word.khmer,['គ្មានអ្វីសូម្បីតែ'])
  assert.equal(john.studyWord('1:41',12).word.alignment,'phrase')
  assert.deepEqual(john.studyWord('1:41',12).word.grammar.filter(g=>['រក','ឃើញ'].includes(g.marker)).map(g=>g.marker),['រក','ឃើញ'])
  const alt=john.studyWord('8:11',9)
  assert.equal(alt.word.lemma,null)
  assert.equal(alt.word.morph,null)
  assert.deepEqual(alt.word.khmer,['ព្រះយេស៊ូវ'])
  const mat=createStudy(load('MAT').book)
  assert.notDeepEqual(mat.studyWord('6:26',7).word.khmer,['ព្រោះ'])
  assert.deepEqual(mat.studyWord('6:26',9).word.khmer,['សាបព្រោះ'])
})

test('grammar identifies Khmer markers separately from lexical words and phrase fallbacks',()=>{
  const mat=createStudy(load('MAT').book)
  const opening=mat.studyWord('1:1',3)
  assert.deepEqual(opening.word.khmer,['ព្រះយេស៊ូវ'])
  const [first]=opening.word.grammar
  assert.equal(first.kind,'genitive')
  assert.deepEqual(first.positions,[3,4])
  assert.deepEqual(first.forms,['Ἰησοῦ','χριστοῦ'])
  assert.equal(first.marker,'របស់')
  assert.deepEqual(opening.positions[3].grammar,[first])
  assert.deepEqual(opening.positions[1].grammar,[])
  assert.deepEqual(mat.ask('Matthew 1:1 «របស់»').matchedPositions,[3,4,6,8])
  assert.deepEqual(opening.occurrences[0].grammar,[first])
  assert.equal(mat.studyWord('1:8',13).word.grammar[0].kind,'clause')
  assert.deepEqual(mat.studyWord('1:21',19).word.grammar.map(x=>x.kind),['possessive','plural'])
  const john=createStudy(load('JHN').book)
  assert.deepEqual(john.studyWord('1:14',11).word.grammar.map(x=>x.marker),['យើង','បាន'])
  assert.deepEqual(john.studyWord('1:39',5).word.grammar.map(x=>x.kind),['plural','future'])
  assert.equal(john.studyWord('1:11',3).word.grammar[0].kind,'possessive')
  assert.deepEqual(john.explain('8:11').grammar,[])
  for(const code of ntCodes){
    const {book}=load(code),s=createStudy(book)
    let count=0
    for(const v of Object.values(book.rows)){
      for(const g of s.grammarLinks(v)){
        assert(g.explanation.km&&g.explanation.en&&g.status==='draft')
        assert.equal(v.km.slice(g.start,g.end),g.marker)
        assert(g.positions.every(i=>v.g[i-1][4]))
        count++
      }
    }
    assert(count>0,code)
  }
})

test('Study ranges, bilingual content, source anchors, Greek positions and parallels',()=>{
 const books=Object.fromEntries(ntCodes.map(c=>[c,load(c).book]))
 const checkPair=p=>{
  assert.match(p.km,/[ក-ឳ]/u)
  assert.doesNotMatch(p.km,/ឱ្យ|អោយ|\u200b|\ufffd/u)
  assert.match(p.en,/[a-z]/i)
 }
 let sections=0,verses=0,markers=0,parallel=0
 const index=ref=>{const [c,v]=ref.split(':').map(Number);return c*1000+v}
 for(const book of Object.values(books)){
  const s=createStudy(book),h=book.helps
  sections+=Object.keys(h.passages).length
  const checkSource=item=>{
   assert(h.credits[item.source]&&item.id)
   assert.match(item.url,/^https:\/\/github\.com\/[^/]+\/[^/]+\/blob\/[a-f0-9]{40}\//)
  }
  for(const item of Object.values(h.concepts)){checkPair(item.text);checkSource(item.citation)}
  for(const chapter of Object.values(h.chapters)){
   checkPair(chapter.text);checkPair(chapter.quiz.question);checkPair(chapter.quiz.answer)
   checkSource(chapter.citation);checkSource(chapter.quiz.citation)
  }
  for(const [ref,v] of Object.entries(book.rows)){
   const guide=s.studyGuide(ref)
   markers+=v.grammarLinks.length
   assert.deepEqual(guide.translationNote,v.note)
   if(guide.sections.length)verses++
   else assert(book.book==='REV'&&ref==='12:18'&&guide.passage.length)
   for(const item of guide.sections){
    const [start,last]=item.range.split('-'),end=last.includes(':')?last:start.split(':')[0]+':'+last
    assert(index(start)<=index(ref)&&index(ref)<=index(end))
    checkPair(item.text);checkPair(item.question);checkSource(item.citation)
   }
   for(const item of guide.passage){checkPair(item.text);item.citations.forEach(checkSource)}
   if(['MAT','JHN'].includes(book.book)&&ref.startsWith('1:'))assert(guide.passage.some(item=>item.refs.length===1))
   for(const term of guide.terms)for(const i of term.positions)assert(v.g[i-1]?.[2]&&!v.alternate)
   for(const p of guide.parallels){
    checkSource(p.citation)
    if(books[p.code])assert(books[p.code].rows[p.start])
    parallel++
   }
  }
 }
 assert.deepEqual([sections,verses,markers],[533,7958,9088])
 assert(parallel>2700)
})

test('fetch-preview pins the serialized public data including numeric dictionary keys',async()=>{
 const {readFileSync}=await import('node:fs')
 const {hash}=await import('../dist/artifacts.js')
 const {manifest}=load()
 const digest=hash(codes.map(k=>manifest.books[k].data).join(''))
 assert.ok(readFileSync(new URL('../scripts/fetch-preview.mjs',import.meta.url),'utf8').includes("const expected='"+digest+"'"))
})

test('John 1:2 and Revelation 11:8 retain their verb and grammar links',()=>{
  const john=createStudy(load('JHN').book)
  assert.deepEqual(john.studyWord('1:2',2).word.khmer,['គង់នៅ'])
  const {word}=createStudy(load('REV').book).studyWord('11:8',23)
  assert.equal(word.lemma,'σταυρόω')
  assert.deepEqual(word.khmer,['ឆ្កាង'])
  assert.deepEqual(word.grammar.map(g=>[g.marker,g.kind]),[['ត្រូវ','passive'],['បាន','past']])
})
