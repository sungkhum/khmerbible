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

 const open=async (code,hash)=>{
  await page.goto(url(code)+'#'+hash)
  await page.waitForSelector('body:not([aria-busy]) .verse.current')
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(await page.locator('.verse.current').getAttribute('id'),'v'+hash.split('/')[0])
  assert.deepEqual(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('#detail,#detail section,.verse.current')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.id||e.className)),[])
 }
 const select=async selector=>touch?page.locator(selector).tap():page.locator(selector).click()
 const pane=page.locator('#detail')
 await open('JON','2:1/word/1')
 const fish=pane.locator('[data-g="2:1/3"]')
 if(touch)await fish.tap();else await fish.press('Enter')
 assert.equal(await page.locator('.verse.current .chosen').innerText(),'ត្រី')
 await select('.verse.current [data-word="4"]')
 assert.match(page.url(),/#2:1\/word\/4/)
 assert.equal(await page.locator('.verse.current .chosen').innerText(),'ធំ')
 await open('JON','2:1/guide/1')
 const guide=await pane.textContent()
 assert.match(guide,/How many days and nights/)
 assert.match(guide,/តើលោកយ៉ូណាស/)
 if(process.env.OT_SHOTS)await page.screenshot({path:process.env.OT_SHOTS+'/guide-'+width+'-'+colorScheme+'.png'})
 await select('#detail .pills button:first-child')
 assert.match(await pane.textContent(),/តើលោកយ៉ូណាស/)
 assert.doesNotMatch(await pane.textContent(),/How many days and nights/)
 await select('#detail .pills button:nth-child(2)')
 assert.match(await pane.textContent(),/How many days and nights/)
 assert.doesNotMatch(await pane.textContent(),/តើលោកយ៉ូណាស/)
 await select('#detail .pills button:last-child')
 await open('ZEP','2:5/source/1')
 assert.equal(await pane.locator('a[href*="36-ZEP.usfm#L"]').count(),2)
 await open('HAB','3:19/word/1')
 assert.ok(await page.locator('#chName span').evaluate(n=>n.scrollWidth<=n.clientWidth+1))
 if(process.env.OT_SHOTS)await page.screenshot({path:process.env.OT_SHOTS+'/word-'+width+'-'+colorScheme+'.png'})
 await open('OBA','1:21/read')
 await select('#next')
 await page.waitForURL(/JON(?:\.html)?#1:1\/read/)
 await open('MAL','3:24/source/1')
 assert.match(await pane.innerText(),/៤:៦/)
 assert.deepEqual(errors,[])
 await page.close()
 console.log('Prophet study checks passed',width,colorScheme)
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{for(const width of [1280,320])for(const scheme of ['light','dark'])await check(browser,width,scheme)}
 finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
