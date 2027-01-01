// Run after npm test with PLAYWRIGHT_PATH and optional CHROME_PATH. Variant
// notes stand open for readers, and the questions stay folded above them.
// CHECK_SHOTS names a folder for screenshots.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {pathToFileURL}=require('node:url')
const {join,resolve}=require('node:path')
const assert=require('node:assert/strict')

const url=code=>process.argv[2]?process.argv[2]+'/'+code:pathToFileURL(resolve('bundle',code+'.html')).href
async function check(browser,width,colorScheme){
 const phone=width<821
 const context=await browser.newContext({viewport:{width,height:phone?740:900},isMobile:phone,hasTouch:phone,colorScheme,reducedMotion:phone?'no-preference':'reduce'})
 const page=await context.newPage(),errors=[]
 page.setDefaultTimeout(8000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{window.shifts=[];new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput&&e.value>.0001)shifts.push(e.value)}).observe({type:'layout-shift',buffered:true})})
 const note=page.locator('#detail .variants'),shot=async name=>{if(process.env.CHECK_SHOTS)await page.screenshot({path:join(process.env.CHECK_SHOTS,'reader-'+name+'-'+width+'-'+colorScheme+'.png')})}
 // code, verse, how many notes, whether questions stand above them
 for(const [code,ref,notes,questions] of [['MRK','1:14',1,false],['MRK','1:1',1,true],['MAT','5:47',2,false],['GEN','2:2',1,false],['RUT','3:5',1,false],['JHN','7:53',0,true]]){
  await page.goto('about:blank');await page.goto(url(code)+'#'+ref.split(':')[0]+':1')
  await page.evaluate(()=>document.fonts.ready)
  const number=page.locator('[id="v'+ref+'"] .num').first()
  await number.scrollIntoViewIfNeeded()
  if(phone)await number.tap();else await number.press('Enter')
  await page.waitForFunction(ref=>current===ref,ref)
  assert.equal(await note.count(),notes?1:0,code+' '+ref)
  assert.equal(await note.locator('.variantNote').count(),notes,code+' '+ref)
  const expected=await page.evaluate(ref=>rows[ref].issues.filter(i=>!i.follows).length,ref)
  assert.equal(expected>0,questions,code+' '+ref)
  if(notes){
   const wanted=await page.evaluate(ref=>rows[ref].issues.filter(i=>i.follows).flatMap(i=>[i.alternative.km,i.reason.km]),ref),text=await note.textContent()
   for(const one of wanted)assert(text.includes(one),code+' '+ref)
   assert.equal(await note.locator('.variantNote').first().isVisible(),true)
   await note.scrollIntoViewIfNeeded()
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#detail').scrollWidth<=document.querySelector('#detail').clientWidth),true,code+' '+ref+' is too wide')
  await page.waitForTimeout(350)
  assert.deepEqual(await page.evaluate(()=>shifts),[],code+' '+ref+' moved')
  await shot(code+'-'+ref.replace(':','-'))
 }
 // The button under a note opens the printed readings.
 await page.goto('about:blank');await page.goto(url('MRK')+'#1:14/notes');await page.evaluate(()=>{if(current!=='1:14')throw Error(current)})
 if(await note.count()===0)throw Error('The note did not open from its address')
 const compare=note.locator('button');await compare.scrollIntoViewIfNeeded()
 if(phone)await compare.tap();else await compare.press('Enter')
 await page.waitForFunction(()=>location.hash.includes('/source'));assert.equal(await note.count(),0)
 assert.deepEqual(errors,[]);await context.close()
 console.log('Variant notes passed',width,colorScheme)
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{await Promise.all([[360,'light'],[390,'dark'],[1280,'dark'],[1280,'light']].map(([w,s])=>check(browser,w,s)))}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
