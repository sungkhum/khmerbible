import {mkdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'

const hash=s=>createHash('sha256').update(s).digest('hex')
// The reader's own address. Set PREVIEW_ORIGIN when it differs from the first one.
const reader=process.env.PREVIEW_ORIGIN||'https://khmerbible.com'
const codes='MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV RUT GEN EXO JOL OBA JON NAM HAB ZEP HAG MAL LAM'.split(' ')
const expected='e1d931377e87a3f74b55a616fd00e3306b4298c38bb6d8d8a465ef4c1b1f627b'
const books=new Map()
for(const code of codes){
  const response=await fetch(reader+'/'+code,{redirect:'error',signal:AbortSignal.timeout(30000)})
  if(!response.ok)throw Error('Reader unavailable '+response.status)
  const html=await response.text()
  const json=html.split('const data=')[1]?.split(';\n')[0]
  if(!json)throw Error('No study data in preview')
  const book=JSON.parse(json)
  if(book.book!==code)throw Error('Unexpected book for '+code)
  books.set(code,JSON.stringify(book)+'\n')
}
if(hash([...books.values()].map(hash).join(''))!==expected)throw Error('Edition has changed. Confirm the intended snapshot before updating.')
const expectedDictionary='493b77e158d70b1b55e94c56fe45fc2067321bdc48406bd91377e4b487291679'
const response=await fetch(reader+'/dictionary',{redirect:'error',signal:AbortSignal.timeout(30000)})
if(!response.ok)throw Error('Dictionary unavailable '+response.status)
const json=(await response.text()).split('const dictionaryData=')[1]?.split(';\n')[0]
const dictionary=JSON.stringify(JSON.parse(json))+'\n'
if(hash(dictionary)!==expectedDictionary)throw Error('Dictionary has changed. Check the intended snapshot.')
await mkdir('input',{recursive:true})
await mkdir('input/nt')
await writeFile('input/dictionary.json',dictionary,{flag:'wx'})
for(const [code,raw] of books)await writeFile('input/nt/'+code+'.json',raw,{flag:'wx'})
console.log('Verified and saved',books.size,'books and dictionary')
