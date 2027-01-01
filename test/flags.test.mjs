import test from 'node:test'
import assert from 'node:assert/strict'
import {flagOf,isNote,kinds,readFlags} from '../dist/flags.js'
import {load,codes,ntCodes} from '../dist/artifacts.js'
import {baseText} from '../dist/study.js'

const of=(...list)=>list.map(kind=>({kind,alternative:{km:'ក',en:'a'},reason:{km:'ខ',en:'b'}}))
test('any recorded alternative flags a verse, with a letter for each kind',()=>{
  assert.equal(flagOf(undefined),'')
  assert.equal(flagOf([]),'')
  assert.equal(flagOf(of('numbering')),'n')
  assert.equal(flagOf(of('meaning','reading','meaning')),'mr')
  assert.equal(new Set(Object.values(kinds)).size,Object.keys(kinds).length)
})
test('a variant beside a draft that keeps the base text is a note, not a flag',()=>{
  const [reading]=of('reading'),note={...reading,follows:'SBLGNT'}
  assert(isNote(note)&&!isNote(reading))
  assert.equal(flagOf([note]),'')
  assert.equal(flagOf([note,...of('meaning')]),'m')
  assert.equal(flagOf([note,reading]),'r')
  // Only a reading can be one. Any other question stays a flag.
  assert.equal(flagOf([{...of('meaning')[0],follows:'SBLGNT'}]),'m')
  const flags=readFlags(),found={he:[0,0],grc:[0,0]}
  for(const code of codes){
    const {book}=load(code),language=book.language||'grc'
    for(const [ref,v] of Object.entries(book.rows))for(const i of v.issues??[]){
      if(i.kind==='reading')found[language][isNote(i)?0:1]++
      if(i.follows!==undefined)assert.equal(i.follows,baseText[language],code+' '+ref)
    }
  }
  assert.deepEqual(found,{he:[364,4],grc:[1170,66]})
  // Mark 1:14 has a variant note and nothing else. John 7:53 is printed from
  // another Greek text, and the draft of Joel 2:23 departs from the Hebrew.
  assert.equal(flags.MRK['1:14'],undefined)
  assert(flags.JHN['7:53'].includes('r')&&flags.JOL['2:23'].includes('r'))
  // Every verse printed from a text the SBLGNT lacks says so.
  for(const [code,refs] of [['JHN',['8:2','8:3','8:4','8:5','8:7','8:8']],['ROM',['16:25','16:26','16:27']]])for(const ref of refs)assert(flags[code][ref].includes('r'),code+' '+ref)
})
test('the released books list every verse with a record, in reading order',()=>{
  const flags=readFlags()
  assert(flags.JHN['1:14'].includes('m'))
  assert.equal(flags.JHN['3:1'],undefined)
  assert.deepEqual(ntCodes.filter(code=>!flags[code]),[])
  // The list travels with the review page, so it has to stay small.
  assert(JSON.stringify(flags).length<70000)
  for(const code of codes){
    const {rows}=load(code).book,refs=Object.keys(flags[code]??{})
    assert.deepEqual(refs,Object.keys(rows).filter(ref=>rows[ref].issues?.some(i=>!isNote(i))),code)
    const at=refs.map(ref=>ref.split(':').reduce((c,v)=>c*1000+Number(v),0))
    assert.deepEqual(at,[...at].sort((a,b)=>a-b),code)
    // The review page names each kind and shows both languages.
    for(const ref in rows)for(const i of rows[ref].issues??[])assert(kinds[i.kind]&&i.alternative.km&&i.alternative.en&&i.reason.km&&i.reason.en,code+' '+ref)
  }
})
