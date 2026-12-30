// Exercise the picker and both directions of the word links on a built release.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const origin=process.argv[2]
const url=code=>origin?origin+'/'+code:pathToFileURL('bundle/'+code+'.html').href

async function check(browser,width,colorScheme){
 const touch=width<821
 const page=await browser.newPage({viewport:{width,height:820},colorScheme,isMobile:touch,hasTouch:touch,reducedMotion:'reduce'})
 page.setDefaultTimeout(20000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{localStorage.setItem('jn8.scale','6');localStorage.setItem('jn8.lang','"both"')})

 const open=async hash=>{
  await page.goto(url('EXO')+'#'+hash)
  await page.waitForSelector('body:not([aria-busy]) .verse.current')
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(await page.locator('.verse.current').getAttribute('id'),'v'+hash.split('/')[0])
  assert.deepEqual(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('#detail,#detail section,.verse.current')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.id||e.className)),[])
 }
 await page.goto(url('JHN')+'#1:1/read')
 await page.keyboard.press('g')
 const select=async selector=>touch?page.locator(selector).tap():page.locator(selector).click()
 await select('[data-book="EXO"]')
 assert.equal(await page.locator('.chapters button').count(),40)
 await select('.chapters button:first-child')
 await select('#readChapter')
 await page.waitForURL(/EXO(?:\.html)?#1:1\/read/)
 await page.waitForSelector('body:not([aria-busy]) .verse.current')
 assert.match(await page.locator('#chName').innerText(),/និក្ខមនំ/)
 await open('35:34/word/4')
 const token=page.locator('#detail [data-g="35:34/3"]')
 if(touch)await token.tap();else await token.press('Enter')
 assert.equal(await page.locator('.verse.current .chosen').innerText(),'ចិត្ត')
 assert.equal(await page.locator('.verse.current .gramChosen').innerText(),'គាត់')
 await select('.verse.current [data-marker-start="27"]')
 assert.match(page.url(),/#35:34\/word\/3/)
 if(process.env.EXO_SHOTS)await page.screenshot({path:process.env.EXO_SHOTS+'/word-'+width+'-'+colorScheme+'.png'})
 await open('8:22/source/1')
 const pane=page.locator('#detail')
 assert.match(await pane.innerText(),/៨:២៦/)
 assert.match(await pane.innerText(),/៨:២៧/)
 assert.equal(await pane.locator('a[href*="02-EXO.usfm#L"]').count(),2)
 await open('19:14/guide/1')
 assert.ok(await pane.locator('.studyPassage .exercise').count())
 assert.match(await pane.textContent(),/Moses must consecrate the people/)
 assert.match(await pane.textContent(),/លោកម៉ូសេត្រូវញែកប្រជាជនជាបរិសុទ្ធ/)
 if(process.env.EXO_SHOTS)await page.screenshot({path:process.env.EXO_SHOTS+'/guide-'+width+'-'+colorScheme+'.png'})
 await open('40:38/notes/1')
 assert.deepEqual(errors,[])
 await page.close()
 console.log('Exodus study checks passed',width,colorScheme)
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{for(const width of [1280,320])for(const scheme of ['light','dark'])await check(browser,width,scheme)}
 finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
