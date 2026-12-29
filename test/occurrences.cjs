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
   const markers=[...body.querySelectorAll('.gramChosen')].map(el=>el.textContent)
   if(JSON.stringify(markers)!==JSON.stringify(study.grammarLinks(rows[r],i).map(g=>g.marker)))failures.push([lemma,r,i,'grammar'])
   if(body.textContent!==rows[r].km||JSON.stringify(actual)!==JSON.stringify(study.aligned(rows[r],i)))failures.push([lemma,r,i])
  }
  return failures.slice(0,5)
 })
 assert.deepEqual(mismatches,[])
 await page.goto(url+'#1:1/word/3')
 await page.reload()
 const passage=page.locator('.verse.current .passage')
 const marker=passage.locator('.marker')
 assert.equal(await marker.count(),3)
 for(const [n,id] of [3,6,8].entries()){
  await marker.nth(n).click()
  assert.equal(new URL(page.url()).hash,'#1:1/word/'+id)
  assert.equal(await passage.locator('.chosen').getAttribute('data-word'),String(id))
  assert.deepEqual(await passage.locator('.gramChosen').allTextContents(),['របស់'])
  assert.equal(await page.locator('#detail .grammarNote').count(),1)
 }
 await page.locator('#detail [data-g="1:1/4"]').click()
 assert.equal(await page.locator('#detail .companion').getAttribute('data-g'),'1:1/3')
 assert.equal(await passage.locator('.gramChosen').getAttribute('data-grammar'),'3 4')
 const john=process.argv[2]?process.argv[2]+'/JHN':pathToFileURL('bundle/JHN.html').href
 await page.goto(john+'#1:14/word/11')
 assert.deepEqual(await passage.locator('.gramChosen').allTextContents(),['យើង','បាន'])
 assert.equal(await passage.locator('.chosen').textContent(),'ឃើញ')
 assert.equal(await page.locator('.grammarNote').count(),2)
 await page.evaluate(()=>go('1:51','word',7))
 await passage.locator('.marker[data-grammar="7"]').click()
 assert.equal(await passage.locator('.chosen').textContent(),'អ្នករាល់គ្នា')
 assert.equal(await passage.locator('.gramChosen').textContent(),'រាល់គ្នា')
 await page.locator('#tabs button').filter({hasText:'សិក្សា'}).click()
 assert.match(page.url(),/#1:51\/guide\/7/)
 assert.ok(await page.locator('.studyPassage .exercise p[lang="km"]').count())
 await page.locator('#detail .pills button').filter({hasText:'ទាំងពីរ'}).click()
 assert.ok(await page.locator('.studyPassage .exercise p[lang="en"]').count())
 const answer=page.locator('#detail .exercise details:not(.provider)')
 assert.equal(await answer.locator('p').first().isVisible(),false)
 await answer.locator('summary').click()
 assert.equal(await answer.locator('p').first().isVisible(),true)
 await page.locator('.studyPassage .row button').last().click()
 assert.doesNotMatch(page.url(),/#1:51\//)
 assert.match(page.url(),/\/guide\//)
 await page.goto(url+'#1:1/guide/2')
 assert.equal(await page.locator('.studyPassage').count(),1)
 await page.locator('.studyPassage .row button').last().click()
 assert.match(page.url(),/#1:18\/guide\//)
 assert.ok(await page.evaluate(()=>detail.scrollWidth<=detail.clientWidth+2))
 assert.deepEqual(errors,[])
 await page.close()
 console.log('Occurrence and grammar links passed',width,colorScheme)
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{
  await check(browser,1280,'dark')
  await check(browser,390,'light')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
