// Pack each reader page as tightly as Brotli allows, once, before a release.
// The server uses bundle/CODE.html.br when it unpacks to exactly the checked
// page, and otherwise packs the page itself, faster and a little larger.
// Usage: npm run compress [directory]. Takes a minute or two.
import {readdir,readFile,writeFile,stat} from 'node:fs/promises'
import {brotliCompress,brotliDecompressSync,constants} from 'node:zlib'
import {promisify} from 'node:util'
import {availableParallelism} from 'node:os'
import {resolve} from 'node:path'

const dir=resolve(process.argv[2]||process.env.STUDY_DIR||'bundle'),squeeze=promisify(brotliCompress)
const pages=(await readdir(dir)).filter(name=>name.endsWith('.html')).sort()
if(!pages.length)throw Error('No reader pages in '+dir)
let before=0,after=0
async function work(){
  for(let name;(name=pages.pop());){
    const html=await readFile(resolve(dir,name)),path=resolve(dir,name+'.br')
    let br=await readFile(path).catch(()=>null)
    // A copy that still unpacks to this page is kept as it is.
    try{if(br&&!brotliDecompressSync(br).equals(html))br=null}catch{br=null}
    if(!br){
      br=await squeeze(html,{params:{[constants.BROTLI_PARAM_QUALITY]:11,[constants.BROTLI_PARAM_LGWIN]:24,[constants.BROTLI_PARAM_SIZE_HINT]:html.length}})
      await writeFile(path,br)
    }
    before+=html.length;after+=(await stat(path)).size
  }
}
await Promise.all(Array.from({length:Math.min(4,availableParallelism())},work))
console.log('Packed pages take '+(after/1048576).toFixed(1)+' MB in place of '+(before/1048576).toFixed(1)+' MB')
