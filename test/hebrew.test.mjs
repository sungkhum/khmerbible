import test from 'node:test'
import assert from 'node:assert/strict'
import {Client} from '@modelcontextprotocol/client'
import {StdioClientTransport} from '@modelcontextprotocol/client/stdio'
import {load} from '../dist/artifacts.js'
import {createStudy} from '../dist/study.js'

const {book}=load('RUT'),study=createStudy(book)
const pair=p=>{assert.match(p.km,/[ក-ឳ]/u);assert.match(p.en,/[a-z]/i)}

test('Ruth uses written OSHB positions, distinct readings and bilingual passage studies',()=>{
  let words=0,grammar=0,supplied=0,readings=0,issues=0,senses=0
  const passages=new Set()
  for(const [ref,v] of Object.entries(book.rows)){
    const record=study.explain(ref),guide=study.studyGuide(ref),comparison=study.compare(ref)
    assert.match(record.citation.hebrew,/\/morphhb\/blob\/[a-f0-9]{40}\/wlc\/Ruth\.xml#L\d+$/)
    assert.equal(record.citation.morphology,record.citation.hebrew)
    assert.match(record.citation.ulb,/08-RUT\.usfm#L\d+$/)
    assert.equal(record.hebrew,v.g.map(w=>w[0]).join(' '))
    assert.equal(record.greek,undefined)
    assert.equal(comparison.apparatus,undefined)
    assert.deepEqual(comparison.readings,record.readings)
    for(const item of record.readings){assert(item.written&&item.read);readings++}
    for(const item of record.issues){pair(item.alternative);pair(item.reason);issues++}
    for(const item of record.senses){pair(item.sense);assert(item.positions.every(i=>v.g[i-1]));senses++}
    for(const g of record.grammar){
      assert.deepEqual(g.explanation,v.grammarNotes[g.start])
      assert.deepEqual(g.forms,g.positions.map(i=>v.g[i-1][0]))
      pair(g.explanation);grammar++
    }
    for(const item of record.supplied){
      assert.equal(v.km.slice(item.start,item.start+item.marker.length),item.marker)
      assert(!record.grammar.some(g=>g.start===item.start))
      pair(item.reason);supplied++
    }
    for(const [i,[form,,code,id,morph]] of v.g.entries()){
      const {word,codeCountInBook}=study.studyWord(ref,i+1)
      assert.deepEqual([word.form,word.code,word.oshbId,word.morph],[form,code,id,morph])
      assert(word.generalGlossKm&&word.generalGlossEn&&word.khmer.length&&codeCountInBook)
      assert.equal(word.pos,undefined)
      words++
    }
    pair(guide.insight.text)
    assert.equal(guide.insight.citation.url,record.citation.hebrew)
    const [section]=guide.sections
    pair(section.question);pair(section.answer);pair(section.text)
    passages.add(section.range)
  }
  assert.deepEqual([words,grammar,supplied,readings,issues,senses,passages.size],[1294,149,4,13,64,60,18])
})

test('Ruth search ignores Hebrew pointing and preserves OSHB code distinctions',()=>{
  for(const name of ['RUT','Ru','Ruth','នាងរស់'])assert.equal(study.ask(name+' ១:១៦').record.citation.book,'RUT')
  assert.equal(study.ask('Ruth 1:16 and John 1:16').status,'outside')
  assert.equal(study.ask('Ruth 4:23').status,'outside')
  assert.deepEqual(study.search('רוּת֙'),study.search('רות'))
  assert.deepEqual(study.ask('רות in Ruth 1:16').matchedPositions,[2])
  assert.deepEqual(study.ask('នាងរស់ ១:១៦ «រស់»').matchedPositions,[2])
  assert.deepEqual(study.ask('Ruth 1:16 «គឺជា»').matchedPositions,[])
  assert.deepEqual(study.ask('OSHB 1035+ in Ruth 1:1').matchedPositions,[10])
  assert.deepEqual(study.ask('OSHB 1035 in Ruth 1:1').matchedPositions,[11])
  assert.equal(study.search('OSHB 7327').total,12)
})

test('MCP routes Ruth references, glosses and citations to the Hebrew book',async()=>{
  const client=new Client({name:'ruth-check',version:'1.0'})
  const transport=new StdioClientTransport({command:process.execPath,args:['dist/stdio.js'],
    ...(process.env.STUDY_DIR?{env:{STUDY_DIR:process.env.STUDY_DIR}}:{})})
  async function call(name,args){
    const result=await client.callTool({name,arguments:args})
    assert(!result.isError,result.content[0].text.slice(0,150))
    return result.structuredContent.evidence
  }
  try{
    await client.connect(transport)
    const method=await client.readResource({uri:'khmerbible://john/method'})
    const question='Which other translations were consulted for Ruth 3:15?'
    const prompt=await client.getPrompt({name:'study_with_evidence',arguments:{question}})
    const response=await client.callTool({name:'ask_translation',arguments:{question}})
    for(const text of [method.contents[0].text,prompt.messages[0].content.text,response.structuredContent.guidance]){
      assert.match(text,/We also consult other translations\./)
      assert.match(text,/យើងក៏ពិនិត្យមើលសេចក្ដីបកប្រែផ្សេងទៀតដែរ។/)
    }
    const reference='Ruth 1:16'
    const answer=await call('ask_translation',{question:'What does רות mean in Ruth 1:16?'})
    assert.deepEqual(answer.matchedPositions,[2])
    assert.equal(answer.record.citation.book,'RUT')
    const word=await call('study_word',{reference,position:2,limit:1})
    assert.equal(word.word.code,'7327')
    assert.equal(word.occurrences.length,1)
    const results=await call('lookup_dictionary',{category:'hebrew',query:word.word.code})
    const lookup=await call('lookup_dictionary',{book:'RUT',id:results.hits[0].id})
    assert.equal(lookup.entry.total,word.codeCountInBook)
    assert.match(lookup.bookCredits,/Open Scriptures Hebrew Bible/)
    const guide=await call('study_passage',{reference:'នាងរស់ ១:១៦'})
    assert.deepEqual(guide.sections[0].answer,book.helps.passages['1:16'].answer)
    assert.match(guide.bookCredits,/Open Scriptures Hebrew Bible/)
    assert.equal((await call('compare_readings',{reference:'RUT.3.3'})).readings.length,2)
    assert.equal((await call('search_study',{book:'Ruth',query:'רות'})).total,study.search('רות').total)
  }finally{await client.close()}
})

test('Genesis includes the full draft and preserves Hebrew numbering and study links',()=>{
  const {book}=load('GEN'),study=createStudy(book)
  let words=0,grammar=0,links=0
  const units=new Set()
  for(const [ref,row] of Object.entries(book.rows)){
    const record=study.explain(ref),guide=study.studyGuide(ref)
    pair(guide.insight.text)
    const [unit]=guide.sections
    pair(unit.answer);pair(unit.question);pair(unit.text)
    units.add(unit.range)
    assert.match(record.citation.hebrew,/Gen\.xml#L\d+$/)
    assert.match(record.citation.ulb,/01-GEN\.usfm#L\d+$/)
    assert.equal(record.citation.ulbRef,ref.startsWith('32:')?(ref==='32:1'?'31:55':'32:'+(Number(ref.split(':')[1])-1)):ref)
    for(const g of record.grammar)pair(g.explanation)
    grammar+=record.grammar.length+record.supplied.length
    links+=row.wordLinks.length
    words+=row.g.length
  }
  assert.deepEqual([Object.keys(book.rows).length,units.size,words,links,grammar],[1533,250,20612,19022,2793])
  for(const [ref,position] of [['1:1',5],['2:1',2],['2:4',3],['2:4',11]]){
    assert.deepEqual(study.aligned(book.rows[ref],position),['ផ្ទៃមេឃ'])
  }
  assert.deepEqual(study.aligned(book.rows['1:8'],3),['លំហ'])
  assert.deepEqual(study.aligned(book.rows['1:8'],4),['មេឃ'])
  assert.equal(study.explain('42:13').grammar.some(x=>x.marker==='ដប់ពីរ'),true)
  assert.match(study.explain('36:39').related[0].source,/1Chr\.xml#L/)
})

test('Exodus preserves the reviewed text, grammar, Hebrew numbering and clause references',()=>{
  const {book}=load('EXO'),study=createStudy(book)
  const units=new Set()
  let words=0, links=0, grammar=0, supplied=0, context=0, splits=0, readings=0
  for(const [ref,row] of Object.entries(book.rows)){
    const record=study.explain(ref),guide=study.studyGuide(ref)
    pair(guide.insight.text)
    const [unit]=guide.sections
    pair(unit.answer);pair(unit.question);pair(unit.text)
    units.add(unit.range)
    assert.match(record.citation.hebrew,/Exod\.xml#L\d+$/)
    assert.match(record.citation.ulb,/02-EXO\.usfm#L\d+$/)
    for(const g of record.grammar)pair(g.explanation)
    for(const g of record.grammarContext||[])pair(g.reason)
    if(row.ulbClauses){
      splits++
      let first=1
      for(const clause of row.ulbClauses){
        assert.equal(clause.first,first)
        assert.ok(clause.text&&clause.line&&clause.ref)
        first=clause.last+1
      }
      assert.equal(first,row.g.length+1)
    }
    grammar+=record.grammar.length
    supplied+=record.supplied.length
    context+=record.grammarContext?.length||0
    links+=row.wordLinks.length
    words+=row.g.length
    readings+=row.readings.length
  }
  assert.deepEqual([Object.keys(book.rows).length,units.size,words,links,grammar,supplied,context,splits,readings],
    [1213,187,16713,15338,2095,61,19,18,12])
  for(const [ref,target] of [['7:26','8:1'],['8:1','8:5'],['15:20','15:21'],['21:37','22:1'],['22:1','22:2']]){
    assert.equal(study.compare(ref).citation.ulbRef,target)
  }
  assert.deepEqual(study.compare('35:8').ulbClauses.map(x=>x.ref),['35:7','35:8'])
  assert.equal(study.studyWord('35:34',3).word.grammar[0].marker,'គាត់')
  assert.equal(study.studyWord('30:32',5).word.grammar.length,0)
  assert.equal(study.explain('30:32').grammarContext[0].marker,'មិន')
})

test('Lamentations and the eight prophetic books preserve Hebrew numbering, source links and bilingual study',()=>{
  const expected={
    LAM:[5,154,1542,24,22],JOL:[4,73,957,23,1],OBA:[1,21,291,5,1],JON:[4,48,688,13,0],NAM:[3,47,558,11,4],
    HAB:[3,56,671,14,1],ZEP:[3,53,767,12,2],HAG:[2,38,600,7,1],MAL:[3,55,876,13,0]
  }
  const resolver=createStudy(load().book)
  for(const [code,totals] of Object.entries(expected)){
    const {book}=load(code),study=createStudy(book),meta=book.catalog[code]
    assert.match(book.credits,/Human language and textual review pending/)
    for(const name of [code,meta.title,meta.name,meta.abbr]){
      assert.equal(resolver.target(name+' ១:១')?.code,code,name)
      assert.equal(study.ask(name+' ១:១').record.citation.book,code,name)
    }
    const units=new Set()
    let words=0,readings=0
    for(const [ref,row] of Object.entries(book.rows)){
      const record=study.explain(ref),guide=study.studyGuide(ref)
      assert.ok(record.citation.hebrew.startsWith(book.hebrew+'#L'))
      assert.ok(record.citation.ulb.includes('-'+code+'.usfm#L'))
      pair(guide.insight.text)
      for(const part of guide.sections){
        pair(part.question);pair(part.answer);pair(part.text)
        units.add(part.range)
      }
      for(const g of record.grammar)pair(g.explanation)
      for(const g of record.grammarContext||[])pair(g.reason)
      words+=row.g.length
      readings+=row.readings.length
    }
    assert.deepEqual([meta.chapters,Object.keys(book.rows).length,words,units.size,readings],totals,code)
  }
  for(const [code,ref,target] of [
    ['JOL','3:1','2:28'],['JOL','4:21','3:21'],['JON','2:1','1:17'],['JON','2:11','2:10'],
    ['NAM','2:1','1:15'],['NAM','2:14','2:13'],['MAL','3:19','4:1'],['MAL','3:24','4:6']
  ])assert.equal(createStudy(load(code).book).compare(ref).citation.ulbRef,target)
  const split=createStudy(load('ZEP').book).compare('2:5')
  assert.deepEqual(split.ulbClauses.map(x=>[x.first,x.last,x.ref]),[[1,6,'2:4'],[7,15,'2:5']])
})
