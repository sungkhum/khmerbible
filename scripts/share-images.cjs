// Optional artwork export. Run after npm run build with the same Playwright
// installation used by the browser tests. The server uses the finished JPEGs.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {readFileSync}=require('node:fs')
const {resolve}=require('node:path')
const root=resolve(__dirname,'..')
const asset=file=>readFileSync(resolve(root,file))
const {catalog}=JSON.parse(asset('input/nt/JHN.json'))

// Each half of the open book is a stack of individually lit leaves.
function pages(side){
 const leaves=Array.from({length:8},(_,i)=>{
  const y=336+48*i
  const edge=582+9*i
  return `<path d="M-12 ${y} C115 ${y+112-i*9} 391 ${430+27*i} 600 ${edge} L600 660H-12Z"
   fill="url(#leaf)" stroke="url(#rim)" stroke-width="2"/>`
 }).join('')
 return `<g transform="${side==='left'?'':'translate(1200) scale(-1 1)'}">${leaves}</g>`
}
const design=`<!doctype html><html lang="km"><meta charset="utf-8">
<style>
 @font-face{font-family:Khmer;src:url(data:font/woff2;base64,${asset('reader/noto-serif-khmer.woff2').toString('base64')});font-weight:100 900}
 body{margin:0;color:white;background:radial-gradient(ellipse at 49% -60%,#3765fb 0%,#193dae 45%,#0d2264 76%,#061540 100%);height:630px;overflow:hidden;text-align:center}
 .book{position:absolute;bottom:0;left:0}
 .mark{position:absolute;top:86px;left:548px;filter:drop-shadow(0 9px 18px #05134350)}
 .mark svg{width:104px;height:104px}
 h1{position:absolute;top:300px;left:50%;transform:translate(-50%,-50%);font:650 104px/1.9 Khmer;margin:0;white-space:nowrap}
 p{position:absolute;top:403px;margin:0;width:100%;font:500 32px/1.3 system-ui,sans-serif;color:#cdddff;letter-spacing:.015em}
</style>
<svg class="book" viewBox="0 0 1200 630" width="1200" height="630" fill="none">
 <defs>
  <linearGradient id="leaf" x1=".12" y1=".08" x2=".17" y2=".85">
   <stop stop-color="#498aff"/><stop offset=".45" stop-color="#1d55e2"/><stop offset="1" stop-color="#0a2380"/>
  </linearGradient>
  <linearGradient id="rim"><stop stop-color="#c1eeff"/><stop offset=".55" stop-color="#7cb9ff"/><stop offset="1" stop-color="#3558ed"/></linearGradient>
  <linearGradient id="light"><stop stop-color="#38dbff" stop-opacity=".69"/><stop offset=".4" stop-color="#2155ff" stop-opacity="0"/><stop offset=".6" stop-color="#2155ff" stop-opacity="0"/><stop offset="1" stop-color="#9164ff" stop-opacity=".76"/></linearGradient>
  <mask id="pages"><path fill="white" d="M-12 336C115 448 391 430 600 582C809 430 1085 448 1212 336V660H-12Z"/></mask>
 </defs>
 ${pages('left')}${pages('right')}
 <rect width="1200" height="630" fill="url(#light)" mask="url(#pages)"/>
</svg>
<div class="mark">${asset('brand/khmerbible.svg')}</div>
<h1>ព្រះគម្ពីរខ្មែរ</h1><p lang="en">Khmer Bible</p></html>`

;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{
  const page=await browser.newPage({viewport:{width:1200,height:630}})
  await page.setContent(design)
  await page.evaluate(()=>document.fonts.ready)
  for(const [code,meta] of Object.entries(catalog)){
   if(process.argv[2]&&process.argv[2]!==code)continue
   const home=code==='JHN'
   await page.evaluate(({home,meta})=>{
    const title=document.querySelector('h1')
    title.textContent=home?'ព្រះគម្ពីរខ្មែរ':meta.title
    document.querySelector('p').textContent=home?'Khmer Bible':meta.name+'  ·  Khmer Bible'
    title.style.fontSize='104px'
    if(title.offsetWidth>580)title.style.fontSize=Math.floor(104*580/title.offsetWidth)+'px'
    // Center the visible ink, including the different Khmer vowel stacks.
    const ctx=document.createElement('canvas').getContext('2d')
    ctx.font='650 '+title.style.fontSize+' Khmer'
    const ink=ctx.measureText(title.textContent)
    const baseline=document.createElement('span')
    baseline.style.display='inline-block'
    title.append(baseline)
    const center=baseline.getBoundingClientRect().top+(ink.actualBoundingBoxDescent-ink.actualBoundingBoxAscent)/2
    title.style.top=(parseFloat(getComputedStyle(title).top)+297-center)+'px'
   },{home,meta})
   const name=home?'khmer-bible':code
   await page.screenshot({path:resolve(root,'brand/share',name+'.jpg'),quality:94})
  }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
