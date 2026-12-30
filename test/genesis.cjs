// Exercise the picker and both directions of the word links on a built release.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const origin=process.argv[2]
const url=code=>origin?origin+'/'+code:pathToFileURL('bundle/'+code+'.html').href

async function checkPicker(page){
 const manifest=JSON.parse(fs.readFileSync('bundle/manifest.json'))
 const inventory={}
 for(const code of Object.keys(manifest.books)){
  const {rows,title}=JSON.parse(fs.readFileSync('bundle/'+code+'.json'))
  const chapters=[]
  for(const ref of Object.keys(rows)){
   const [c,v]=ref.split(':').map(Number)
   chapters[c-1]=v
  }
  inventory[code]={title,chapters}
 }
 await page.goto(url('REV')+'#22:21/read')
 await page.keyboard.press('g')
 await page.waitForSelector('.books')
 const totals=await page.evaluate(items=>{
  const $=s=>document.querySelector(s)
  const numeral=s=>String(s).replace(/\d/g,n=>'០១២៣៤៥៦៧៨៩'[n])
  const select=step=>$('#steps button:nth-child('+step+')').click()
  let chapters=0,verses=0
  const codes=[...document.querySelectorAll('.books button')].map(b=>b.dataset.book)
  for(const code of codes){
   const entry=items[code]
   select(1)
   const book=document.querySelector('[data-book="'+code+'"]')
   if(!book.textContent.includes(entry.title))throw Error(code)
   book.click()
   for(const [i,size] of entry.chapters.entries()){
    if(entry.chapters.length>1){
     select(2)
     const chapter=$('.chapters button:nth-child('+(i+1)+')')
     if(chapter.textContent!==numeral(i+1))throw Error(code+' chapter '+(i+1))
     chapter.click()
    }
    chapters++
    const buttons=[...document.querySelectorAll('.verses button')]
    if(buttons.length!==size)throw Error(code+' size '+(i+1))
    for(const [v,b] of buttons.entries()){
     if(b.ariaLabel!==entry.title+' '+numeral((i+1)+':'+(v+1)))throw Error(code+' '+b.ariaLabel)
     verses++
    }
   }
  }
  return [codes.length,chapters,verses]
 },inventory)
 assert.deepEqual(totals,[38,377,11181])
 console.log('Picker labels checked',totals)
}
async function check(browser,width,colorScheme){
 const touch=width<821
 const page=await browser.newPage({viewport:{width,height:820},colorScheme,isMobile:touch,hasTouch:touch,reducedMotion:'reduce'})
 page.setDefaultTimeout(7000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{localStorage.setItem('jn8.scale','6');localStorage.setItem('jn8.lang','"both"')})
 if(width===1280&&colorScheme==='light')await checkPicker(page)
 const open=async hash=>{
  await page.goto(url('GEN')+'#'+hash)
  await page.waitForSelector('body:not([aria-busy]) .verse.current')
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(await page.locator('.verse.current').getAttribute('id'),'v'+hash.split('/')[0])
  assert.deepEqual(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('#detail,#detail section,.verse.current')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.id||e.className)),[])
 }
 await open('1:1/word/1')
 const token=page.locator('#detail [data-g="1:1/3"]')
 if(touch)await token.tap();else await token.press('Enter')
 assert.equal(await page.locator('.verse.current .chosen').innerText(),'ព្រះជាម្ចាស់')
 await open('31:47/word/4')
 assert.match(await page.locator('#detail').innerText(),/អារ៉ាម/)
 await open('32:1/source/1')
 assert.match(await page.locator('#detail').innerText(),/៣១:៥៥/)
 await open('36:39/links/1')
 assert.ok(await page.locator('#detail a[href*="1Chr.xml#L"]').count())
 await open('42:13/word/2')
 assert.equal(await page.locator('.verse.current .chosen').innerText(),'ពីរ')
 assert.equal((await page.locator('.verse.current .gramChosen').allTextContents()).join(''),'ដប់ពីរ')
 await open('50:26/guide/1')
 assert.ok(await page.locator('.studyPassage .exercise').count())
 assert.deepEqual(errors,[])
 await page.close()
 console.log('Genesis study checks passed',width,colorScheme)
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{for(const width of [1280,320])for(const scheme of ['light','dark'])await check(browser,width,scheme)}
 finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
