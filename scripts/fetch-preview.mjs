import {mkdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'

const hash=s=>createHash('sha256').update(s).digest('hex')
const codes='MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV RUT GEN EXO JOL OBA JON NAM HAB ZEP HAG MAL'.split(' ')
const expected='cbe2f3ae0348a0c906b8dc9c3b1664e28b0467d178c434483f7b25e04bc9fc8d'
const books=new Map()
for(const code of codes){
  const response=await fetch('https://khmerbible.com/'+code,{redirect:'error',signal:AbortSignal.timeout(30000)})
  if(!response.ok)throw Error('Reader unavailable '+response.status)
  const html=await response.text()
  const json=html.split('const data=')[1]?.split(';\n')[0]
  if(!json)throw Error('No study data in preview')
  const book=JSON.parse(json)
  if(book.book!==code)throw Error('Unexpected book for '+code)
  books.set(code,JSON.stringify(book)+'\n')
}
if(hash([...books.values()].map(hash).join(''))!==expected)throw Error('Edition has changed. Confirm the intended snapshot before updating.')
const expectedDictionary='fcd59f47f21d68213319b52a7153353ea501f5eee72dc35fd4eed298f2be842e'
const response=await fetch('https://khmerbible.com/dictionary',{redirect:'error',signal:AbortSignal.timeout(30000)})
if(!response.ok)throw Error('Dictionary unavailable '+response.status)
const json=(await response.text()).split('const dictionaryData=')[1]?.split(';\n')[0]
const dictionary=JSON.stringify(JSON.parse(json))+'\n'
if(hash(dictionary)!==expectedDictionary)throw Error('Dictionary has changed. Check the intended snapshot.')
await mkdir('input',{recursive:true})
await mkdir('input/nt')
await writeFile('input/dictionary.json',dictionary,{flag:'wx'})
for(const [code,raw] of books)await writeFile('input/nt/'+code+'.json',raw,{flag:'wx'})
console.log('Verified and saved',books.size,'books and dictionary')
