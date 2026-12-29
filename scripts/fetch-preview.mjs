import {mkdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
const response=await fetch('https://khmerbible.com/',{redirect:'error',signal:AbortSignal.timeout(30000)})
if(!response.ok)throw Error('Reader unavailable '+response.status)
const html=await response.text()
const json=html.split('const data=')[1]?.split(';\n')[0]
if(!json)throw Error('No study data in preview')
const raw=JSON.stringify(JSON.parse(json),null,1)+'\n'
const expected='eb4c7635bd2f28017b8cd6423ebf8c8d5e889d884410b5895c509b5090a93521'
if(createHash('sha256').update(raw).digest('hex')!==expected)throw Error('Edition has changed. Confirm the intended snapshot before updating.')
await mkdir('input',{recursive:true})
await writeFile('input/study.json',raw,{flag:'wx'})
