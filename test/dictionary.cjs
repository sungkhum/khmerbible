// Run after npm test. With no URL, exercise the offline pages.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const origin=process.argv[2]
const pageURL=origin?origin+'/dictionary':pathToFileURL('bundle/dictionary.html').href
async function check(browser,width,colorScheme){
 const mobile=width<741
 const page=await browser.newPage({viewport:{width,height:mobile?780:835},isMobile:mobile,hasTouch:mobile,colorScheme,reducedMotion:mobile?'reduce':'no-preference'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error'&&!e.location().url.startsWith('file:///favicon.ico'))errors.push(e.text().slice(0,120))})
 page.setDefaultTimeout(7000)
 try{
  const visible=sel=>page.locator(sel).first().waitFor({state:'visible'})
  const fits=async()=>assert(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('nav,article,aside')].every(x=>x.scrollWidth<=x.clientWidth+1)))
  await page.goto(pageURL)
  await visible('#results a')
  await fits()
  const q=page.locator('#query')
  await q.fill('-------zzzzzeroresults')
  assert.equal(await page.locator('#results a').count(),0)
  // Older spellings and unfinished words lead to the same entry.
  for(const typed of ['សេចក្តីស្រលាញ់','សេចក្ដីស្រឡា']){
   await q.fill(typed)
   assert.equal(await page.locator('#results a').first().getAttribute('data-key'),'love',typed)
  }
  await q.fill('ជំនឿ')
  await q.press('Enter')
  await visible('#entry section[lang=km]')
  assert.equal(await page.locator('#entry h2').textContent(),'ជំនឿ')
  await page.evaluate(()=>document.fonts.ready)
  await fits()
  if(process.env.DICT_SCREENSHOTS)await page.screenshot({path:'/tmp/kb-faith-'+width+'-'+colorScheme+'.png'})
  await page.locator('#mode').click()
  if(mobile){
   await page.locator('#back').click()
   await visible('#query')
  }
  await page.selectOption('#filter','greek')
  await q.fill('λόγου')
  await q.press('Enter')
  await visible('#entry select')
  assert.equal(await page.locator('h2').textContent(),'λόγος')
  await page.selectOption('#entry select','JHN')
  assert(await page.evaluate(()=>document.querySelector('footer').previousElementSibling.contains(document.querySelector('.refs'))))
  const first=page.locator('.refs a').first()
  assert.match(await first.getAttribute('href'),/#1:1\/word\/5$/)
  await fits()
  if(process.env.DICT_SCREENSHOTS)await page.screenshot({path:'/tmp/kb-logos-'+width+'-'+colorScheme+'.png'})
  await first.click()
  await visible('#detail a.guideButton[href*="greek/"]')
  assert.match(page.url(),/#1:1\/word\/5$/)
  await page.locator('#detail a.guideButton[href*="greek/"]').first().click()
  await visible('#entry select')
  assert.equal(await page.locator('h2').textContent(),'λόγος')
  if(mobile){
   await page.keyboard.press('Escape')
   await visible('#query')
  }
  await page.goto(pageURL+'#nonexistent')
  await page.waitForFunction(()=>document.querySelector('h2')?.textContent.includes('រកមិនឃើញ'))
  await fits()
  await page.goto((origin?origin+'/':pathToFileURL('bundle/JHN.html').href)+'#1:18/guide/1')
  await visible('#detail .textual')
  await visible('#detail a[href$="dictionary"], #detail a[href$="dictionary.html"]')
  const article=page.locator('.bibleDictionary details:not(.provider)').first()
  await article.locator('summary').first().click()
  const href=await article.locator('a.guideButton').getAttribute('href')
  assert.match(href,/dictionary(\.html)?#[a-z]+/)
  await article.locator('a.guideButton').click()
  await visible('#entry section[lang=km]')
  if(mobile){
   for(let i=0;i<3;i++){
    await page.locator('#back').click()
    await q.fill('faith')
    await q.press('Enter')
    await visible('#entry section[lang=km]')
   }
  }
  console.log('Dictionary passed',width,colorScheme)
 }finally{
  await page.close()
  assert.deepEqual(errors,[])
 }
}
// The dictionary shares the reader's rail and leads back to the same place.
async function roundTrip(browser,width){
 const mobile=width<821
 const context=await browser.newContext({viewport:{width,height:mobile?640:835},isMobile:mobile,hasTouch:mobile}),page=await context.newPage(),errors=[]
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000)
 const url=code=>origin?origin+(code==='JHN'?'/':'/'+code):pathToFileURL('bundle/'+code+'.html').href
 const ready=()=>page.waitForFunction(()=>typeof ready!=='undefined'&&ready&&!document.body.hasAttribute('aria-busy'))
 const box=s=>page.locator(s).first().boundingBox()
 await page.goto(url('2TH')+'#1:3/read');await ready()
 // Every header target keeps its size without overlapping the next one.
 const tools=await page.evaluate(()=>[...document.querySelectorAll('header :is(a,button)')].map(n=>n.getBoundingClientRect()).filter(r=>r.width).map(r=>[r.left,r.right,r.top,r.bottom]))
 for(const [i,[l,r,t,b]] of tools.entries()){
  assert(r-l>=36&&b-t>=32&&l>=0&&r<=width,JSON.stringify(tools))
  const next=tools[i+1];if(next)assert(mobile?next[0]>=r-.5:next[2]>=b-.5,JSON.stringify(tools))
 }
 const order=await page.evaluate(()=>[...document.querySelectorAll('header #search,header #dictionary')].map(n=>n.id))
 assert.deepEqual(order,['search','dictionary'])
 const reader=await box('#dictionary')
 await page.click('#dictionary');await page.locator('#results a').first().waitFor()
 assert.equal(await page.locator('#words').getAttribute('aria-current'),'page')
 if(!mobile)assert.deepEqual(await box('#words'),reader,'The rail icon stays put')
 const back=page.locator('#place a')
 assert.equal(await back.textContent(),'២ ថេស្សាឡូនិក ១:៣')
 assert.equal(await back.getAttribute('href'),(origin?'/2TH':'2TH.html')+'#1:3/read')
 const place=await back.boundingBox()
 assert(place.height>=44&&place.x>=0&&place.x+place.width<=width&&place.y+place.height<=(mobile?640:835))
 await page.fill('#query','ជំនឿ');await page.press('#query','Enter')
 await page.locator('#entry section[lang=km]').waitFor()
 assert(await back.isVisible())
 if(mobile){await page.click('#words');assert(await page.locator('#query').isVisible());await page.locator('#results a').first().click()}
 const word=new URL(page.url()).hash
 await back.focus();await page.keyboard.press('Enter')
 await page.waitForURL(/2TH(\.html)?#1:3\/read$/);await ready()
 assert.equal(await page.getAttribute('#dictionary','href'),(origin?'/dictionary':'dictionary.html')+word)
 // The book drawer leads to the dictionary too, at the last word read.
 await page.click('#choose');await page.click('#navigator [data-action=dictionary]')
 await page.locator('#entry h2').waitFor();assert.equal(new URL(page.url()).hash,word)
 // Search on the dictionary page opens search in the reader, at the same place.
 await page.click('#find');await page.waitForURL(/2TH(\.html)?#1:3\/read$/);await ready()
 await page.locator('#modal[open]').waitFor()
 await page.keyboard.press('Escape');await page.locator('#modal').waitFor({state:'hidden'});await page.click('#dictionary');await page.locator('#entry h2').waitFor()
 // Bad stored values fall back to the start.
 for(const bad of ['{','["https://x","#1:1","x"]','["JHN","javascript:1","x"]']){
  await page.evaluate(v=>{sessionStorage.setItem('jn8.place',v);returnPlace()},bad)
  assert.equal(await back.getAttribute('href'),origin?'/':'JHN.html')
 }
 await page.click('#home');await ready();assert(page.url().startsWith(url('JHN')+'#'))
 assert.deepEqual(errors,[])
 await context.close()
 console.log('Dictionary round trip passed',width)
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{
  for(const width of [320,390,1280])for(const theme of ['light','dark'])await check(browser,width,theme)
  await Promise.all([320,390,1280].map(width=>roundTrip(browser,width)))
 }
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
