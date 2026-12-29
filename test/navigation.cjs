// Run after npm test, with the same Playwright installation as occurrences.cjs.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')

// Verify that navigating while the study records are in flight survives
// enhancement of the plain text into clickable phrases.
async function coldLoad(browser,width,origin){
 const mobile=width===390
 const page=await browser.newPage({viewport:{width,height:mobile?844:900},isMobile:mobile,hasTouch:mobile})
 const client=await page.context().newCDPSession(page)
 await client.send('Network.enable')
 await client.send('Network.setCacheDisabled',{cacheDisabled:true})
 await client.send('Network.emulateNetworkConditions',{offline:false,latency:506,downloadThroughput:180000,uploadThroughput:84375})
 if(mobile)await client.send('Emulation.setCPUThrottlingRate',{rate:4})
 await page.addInitScript(()=>{
  window.loadShifts=[]
  new PerformanceObserver(list=>{
   for(const entry of list.getEntries())if(!entry.hadRecentInput)window.loadShifts.push(entry.value)
  }).observe({type:'layout-shift',buffered:true})
 })
 await page.goto(origin+'/',{waitUntil:'commit'})
 await page.waitForSelector('.verse')
 await page.click('#choose')
 await page.fill('#lookup','John 3:16')
 await page.press('#lookup','Enter')
 assert.equal(await page.getAttribute('body','aria-busy'),'true')
 const top=()=>page.locator('.verse.current').evaluate(n=>n.getBoundingClientRect().top)
 const y=await top()
 await page.waitForLoadState('networkidle')
 assert.equal(await page.locator('.verse.current').getAttribute('id'),'v3:16')
 assert.ok(await page.locator('.verse.current .piece').count())
 assert.ok(Math.abs(await top()-y)<2)
 assert.deepEqual(await page.evaluate(()=>window.loadShifts),[])
 await page.close()
 console.log('Cold navigation passed',width)
}

async function check(browser,width,reducedMotion){
 const mobile=width<821,origin=process.argv[2]
 const page=await browser.newPage({viewport:{width,height:844},isMobile:mobile,hasTouch:mobile,reducedMotion})
 const errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 page.setDefaultTimeout(6000)
 const open=async(code,hash='')=>{
  const url=origin?origin+'/'+code:pathToFileURL('bundle/'+code+'.html').href
  await page.goto(url+hash)
  assert.ok(await page.locator('.verse.current').count())
  assert.equal(await page.evaluate(()=>document.body.hasAttribute('aria-busy')),false)
 }
 await open('JHN')
 await page.click('#choose')
 await page.click('#steps button:first-child')
 assert.equal(await page.locator('.books button').count(),28)
 assert.equal(await page.locator('.books button').first().getAttribute('data-book'),'RUT')
 await page.click('[data-book="MAT"]')
 assert.equal(await page.locator('.chapters button').count(),28)
 await page.click('.chapters button:nth-child(3)')
 assert.equal(await page.locator('.verses button').count(),17)
 await page.click('.verses button:nth-child(16)')
 await page.waitForURL(/MAT(?:\.html)?#3:16\/notes/)
 await page.click('#choose')
 if(origin){
  await page.click('#recent')
  assert.match(await page.locator('#choices .result').first().innerText(),/យ៉ូហាន/)
 }
 await page.fill('#lookup','យ៉ូហាន ៣:១៦')
 await page.press('#lookup','Enter')
 await page.waitForURL(/#3:16\/notes/)
 await page.click('#choose')
 await page.click('.chapters button:nth-child(2)')
 await page.click('#readChapter')
 assert.match(page.url(),/#2:1\//)
 assert.equal(await page.locator('#reading').evaluate(node=>node.scrollTop),0)
 await page.click('#choose')
 await page.fill('#lookup','1 John 1:99')
 assert.equal(await page.locator('#choices button').count(),0)
 await page.fill('#lookup','Jude')
 await page.click('[data-book="JUD"]')
 assert.equal(await page.locator('.verses button').count(),25)
 await page.keyboard.press('Escape')
 assert.equal(await page.evaluate(()=>document.activeElement.id),'choose')
 await page.keyboard.press('/')
 const query=page.locator('#query')
 const top=(await query.boundingBox()).y
 for(const term of ['λόγος','zzzzzzzz','3:16']){
  await query.fill(term)
  assert.equal((await query.boundingBox()).y,top)
 }
 await query.press('Enter')
 await page.click('#openAsk')
 await page.fill('#question','John 3:16')
 await page.keyboard.type('/')
 assert.equal(await page.locator('#query:visible').count(),0)
 await page.click('#close')
 await page.click('#show')
 await page.click('#tabs [data-tab=guide]')
 await page.click('#tabs [data-tab=word]')
 assert.equal(await page.locator('#tabs [aria-pressed=true]').getAttribute('data-tab'),'word')
 await page.click('#theme')
 await page.reload()
 assert.ok(await page.locator('html.dark').count())
 // A narrower study column wraps more lines above the selected verse.
 await open('JHN','#3:16/notes')
 const position=()=>page.locator('.verse.current').evaluate(node=>node.getBoundingClientRect().top)
 const y=await position()
 await page.click('#close')
 assert.ok(Math.abs(await position()-y)<2)
 const toggle=await page.locator('#show').boundingBox()
 await page.mouse.click(toggle.x+toggle.width/2,toggle.y+toggle.height/2)
 assert.ok(Math.abs(await position()-y)<2)
 await open('REV','#22:21/notes')
 assert.equal(await page.locator('#next').isDisabled(),true)
 assert.equal(await page.locator('.verse.current').getAttribute('id'),'v22:21')
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 assert.deepEqual(errors,[])
 await page.close()
 console.log('Reader navigation passed',width,reducedMotion)
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{
  if(process.argv[2])await Promise.all([390,1440].map(width=>coldLoad(browser,width,process.argv[2])))
  await check(browser,1440,'no-preference')
  await check(browser,390,'no-preference')
  await check(browser,320,'reduce')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
