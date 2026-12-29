// Run after npm test with PLAYWRIGHT_PATH and optional CHROME_PATH.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')

async function check(browser,width,colorScheme){
 const page=await browser.newPage({viewport:{width,height:840},colorScheme})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const url=process.argv[2]?process.argv[2]+'/MAT':pathToFileURL('bundle/MAT.html').href
 await page.goto(url+'#1:1/word/2')
 const list=page.locator('#detail section').last()
 const results=list.locator('button.result')
 const marks=results.locator('mark')
 assert.deepEqual(await marks.allTextContents(),['បុព្វបុរស','កំណើត'])
 assert.equal(await results.locator('mark.exact').count(),2)
 await results.last().click()
 assert.equal(new URL(page.url()).hash,'#1:18/word/6')
 assert.equal(await page.locator('.verse.current .chosen').textContent(),'កំណើត')
 await page.locator('#detail [data-g="1:18/1"]').click()
 assert.equal(await results.count(),8)
 await list.locator('.quiet').click()
 assert.equal(await results.count(),16)
 assert.ok(await results.locator('mark.context').count())
 // Check every rendered verse against the original text and each occurrence's own position.
 const mismatches=await page.evaluate(()=>{
  const failures=[]
  for(const [lemma,occ] of lemmas)for(const [r,i] of occ){
   const body=occurrence(r,i).querySelector('span')
   const actual=[...body.querySelectorAll('mark')].map(m=>m.textContent.trim())
   if(body.textContent!==rows[r].km||JSON.stringify(actual)!==JSON.stringify(study.aligned(rows[r],i)))failures.push([lemma,r,i])
  }
  return failures.slice(0,5)
 })
 assert.deepEqual(mismatches,[])
 assert.deepEqual(errors,[])
 await page.close()
 console.log('Matthew occurrence links passed',width,colorScheme)
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{
  await check(browser,1280,'dark')
  await check(browser,390,'light')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
