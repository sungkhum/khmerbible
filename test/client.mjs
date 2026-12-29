import {Client,StreamableHTTPClientTransport} from '@modelcontextprotocol/client'
import {StdioClientTransport} from '@modelcontextprotocol/client/stdio'
import assert from 'node:assert/strict'

export async function exercise(url){
  const c=new Client({name:'study-check',version:'1.0'})
  const transport=url?new StreamableHTTPClientTransport(new URL(url)):new StdioClientTransport({command:process.execPath,args:['dist/stdio.js']})
  try{
    await c.connect(transport)
    const tools=(await c.listTools()).tools
    assert.equal(tools.length,7)
    assert(tools.every(t=>t.annotations.readOnlyHint&&t.outputSchema))
    async function call(name,args){
      const x=await c.callTool({name,arguments:args})
      assert(!x.isError,x.content[0].text.slice(0,150))
      assert.deepEqual(JSON.parse(x.content[0].text),x.structuredContent)
      return x.structuredContent.evidence
    }
    const a=await call('ask_translation',{question:'Does chosen mean anointed in John 1:34?'})
    assert.equal(a.record.focus.lemma,'ἐκλεκτός')
    assert(a.record.related.some(z=>z.ref==='1:41'))
    const b=await call('explain_translation',{reference:'យ៉ូហាន ១:១៨'})
    assert.match(b.records[0].en,/supply “Son”/)
    assert.equal(b.citation.ref,'1:18')
    const w=await call('study_word',{reference:'3:8',limit:2})
    assert.equal(w.word.lemma,'πνεῦμα')
    assert.equal(w.occurrences.length,2)
    const study=await call('study_passage',{reference:'John 1:1'})
    assert(study.chapter.quiz.answer.km&&study.passage.length&&study.terms.length)
    assert(study.sections[0].question.km&&study.sections[0].text.en&&study.translationNote.km)
    assert.equal(study.sections[0].citation.source,'bib')
    assert.match(study.license,/by-sa/)
    const alt=await call('compare_readings',{reference:'JHN.1.34'})
    assert.match(alt.apparatus[0].reading,/υἱὸς/)
    assert(alt.earlier['6'])
    assert.equal((await call('search_study',{query:'wind spirit'})).hits[0].ref,'3:8')
    assert.equal((await call('read_context',{reference:'1:1'})).passage.length,3)
    assert.equal((await c.callTool({name:'study_word',arguments:{reference:'11:35',position:75}})).isError,true)
    const abraham=await call('study_word',{reference:'Matthew 1:1',position:8})
    assert.deepEqual(abraham.word.khmer,['អប្រាហាំ'])
    assert.match(abraham.word.contextPhrases[0],/ពូជពង្ស/)
    assert.deepEqual(abraham.word.grammar.map(g=>g.marker),['របស់'])
    const seen=await call('study_word',{reference:'John 1:14',position:11})
    assert.deepEqual(seen.word.grammar.map(g=>g.kind),['person','past'])
    const peter=await call('study_word',{reference:'Luke 22:32',position:5})
    assert.deepEqual(peter.word.khmer,['អ្នកផ្ទាល់'])
    const romans=await call('ask_translation',{question:'What does Romans 8:1 say?'})
    assert.match(romans.record.citation.reader,/\/ROM#8:1\//)
    assert.equal((await call('explain_translation',{reference:'១ យ៉ូហាន ១:១'})).citation.book,'1JN')
    assert.equal((await call('study_word',{reference:'Luke 2:11'})).citation.book,'LUK')
    assert.equal((await call('search_study',{book:'Revelation',query:'22:21'})).hits[0].ref,'22:21')
    assert.equal((await c.callTool({name:'read_context',arguments:{reference:'Gen 1:1'}})).isError,true)
    assert.equal((await c.listResources()).resources.length,2)
    assert.match((await c.readResource({uri:'khmerbible://john/credits'})).contents[0].text,/Wycliffe/)
    assert.equal((await c.listPrompts()).prompts[0].name,'study_with_evidence')
    assert.match((await c.getPrompt({name:'study_with_evidence',arguments:{question:'How?'}})).messages[0].content.text,/ask_translation/)
    console.log('Seven tools, resources and prompt verified',url||'stdio')
  }finally{await c.close()}
}
