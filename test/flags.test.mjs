import test from 'node:test'
import assert from 'node:assert/strict'
import {flagOf,kinds,readFlags} from '../dist/flags.js'
import {load,codes,ntCodes} from '../dist/artifacts.js'

const of=(...list)=>list.map(kind=>({kind,alternative:{km:'ក',en:'a'},reason:{km:'ខ',en:'b'}}))
test('any recorded alternative flags a verse, with a letter for each kind',()=>{
  assert.equal(flagOf(undefined),'')
  assert.equal(flagOf([]),'')
  assert.equal(flagOf(of('numbering')),'n')
  assert.equal(flagOf(of('meaning','reading','meaning')),'mr')
  assert.equal(new Set(Object.values(kinds)).size,Object.keys(kinds).length)
})
test('the released books list every verse with a record, in reading order',()=>{
  const flags=readFlags()
  assert(flags.JHN['1:14'].includes('m'))
  assert.equal(flags.JHN['3:16'],undefined)
  // The review page says in words that these are the only records in the New
  // Testament. Change that sentence with them.
  assert(Object.keys(flags.JHN).every(ref=>/^1:/.test(ref))&&Object.keys(flags.LUK).every(ref=>/^22:(2[4-9]|3[0-4])$/.test(ref)))
  assert.deepEqual(ntCodes.filter(code=>flags[code]),['LUK','JHN'])
  // The list travels with the review page, so it has to stay small.
  assert(JSON.stringify(flags).length<60000)
  for(const code of codes){
    const {rows}=load(code).book,refs=Object.keys(flags[code]??{})
    assert.deepEqual(refs,Object.keys(rows).filter(ref=>rows[ref].issues?.length),code)
    const at=refs.map(ref=>ref.split(':').reduce((c,v)=>c*1000+Number(v),0))
    assert.deepEqual(at,[...at].sort((a,b)=>a-b),code)
    // The review page names each kind and shows both languages.
    for(const ref of refs)for(const i of rows[ref].issues)assert(kinds[i.kind]&&i.alternative.km&&i.alternative.en&&i.reason.km&&i.reason.en,code+' '+ref)
  }
})
