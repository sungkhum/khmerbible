// Optional artwork export. Run after npm run build with the same Playwright
// installation used by the browser tests. The server uses the finished JPEGs.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {readFileSync}=require('node:fs')
const {resolve}=require('node:path')
const root=resolve(__dirname,'..')
const asset=file=>readFileSync(resolve(root,file))
const {catalog}=JSON.parse(asset('input/nt/JHN.json'))

// The book from the logo, without its tile. The card supplies the color.
const logo=asset('brand/khmerbible.svg').toString()
const book=logo.replace(/<title>.*?<\/title>/,'').replace(/<path fill="url\(#tpskyt\)"[^>]*>/,'')
if(book.includes('url(#tpskyt)'))throw Error('The logo tile has changed')
// A page edge from the logo, enlarged as a quiet backdrop.
const page=logo.match(/<path fill="url\(#tpskyl\)" d="([^"]+)"/)[1]
const design=`<!doctype html><html lang="km"><meta charset="utf-8">
<style>
 @font-face{font-family:Khmer;src:url(data:font/woff2;base64,${asset('reader/kantumruy-pro.woff2').toString('base64')});font-weight:100 700}
 body{margin:0;color:white;background:linear-gradient(222deg,#17a6f2 0%,#176ff0 44%,#4a3fdc 100%);height:630px;overflow:hidden;text-align:center;position:relative}
 .backdrop{position:absolute;inset:0}
 .book svg{position:absolute;top:18px;left:425px;width:350px;height:350px;filter:drop-shadow(0 16px 26px #0a2a8a55)}
 h1{position:absolute;top:405px;left:50%;transform:translate(-50%,-50%);font:650 122px/1.9 Khmer;margin:0;white-space:nowrap}
 p{position:absolute;top:518px;margin:0;width:100%;font:550 31px/1.3 system-ui,sans-serif;color:#eaf3ff;letter-spacing:.01em}
</style>
<svg class="backdrop" viewBox="0 0 1200 630" width="1200" height="630">
 <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".13"/><stop offset="1" stop-color="#fff" stop-opacity=".02"/></linearGradient></defs>
 <g fill="url(#fade)"><path transform="translate(600 -120) scale(4.1) translate(-512 -375)" d="${page}"/><path transform="translate(600 -120) scale(-4.1 4.1) translate(-512 -375)" d="${page}"/></g>
</svg>
<div class="book">${book}</div>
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
    title.style.fontSize='122px'
    if(title.offsetWidth>600)title.style.fontSize=Math.floor(122*600/title.offsetWidth)+'px'
    // Center the visible ink, including the different Khmer vowel stacks.
    const ctx=document.createElement('canvas').getContext('2d')
    ctx.font='650 '+title.style.fontSize+' Khmer'
    const ink=ctx.measureText(title.textContent)
    const baseline=document.createElement('span')
    baseline.style.display='inline-block'
    title.append(baseline)
    const center=baseline.getBoundingClientRect().top+(ink.actualBoundingBoxDescent-ink.actualBoundingBoxAscent)/2
    title.style.top=(parseFloat(getComputedStyle(title).top)+414-center)+'px'
   },{home,meta})
   const name=home?'khmer-bible':code
   await page.screenshot({path:resolve(root,'brand/share',name+'.jpg'),quality:94})
  }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
