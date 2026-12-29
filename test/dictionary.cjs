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
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,120))})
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
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{for(const width of [320,390,1280])for(const theme of ['light','dark'])await check(browser,width,theme)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
