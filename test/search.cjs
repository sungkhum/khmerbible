// Run after npm test. Checks where a search looks and how its results open.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const origin=process.argv[2]
const url=(code,hash='')=>(origin?origin+'/'+code:pathToFileURL('bundle/'+code+'.html').href)+hash
const ot=['GEN','EXO','RUT','LAM','JOL','OBA','JON','NAM','HAB','ZEP','HAG','MAL']

async function check(browser,width,colorScheme){
 const mobile=width<821
 const context=await browser.newContext({viewport:{width,height:mobile?700:900},isMobile:mobile,hasTouch:mobile,colorScheme,reducedMotion:'reduce'})
 const page=await context.newPage(),errors=[],requests=[]
 page.setDefaultTimeout(15000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error'&&!e.location().url.startsWith('file:///favicon.ico'))errors.push(e.text().slice(0,160))})
 page.on('request',r=>{if(!r.url().startsWith('data:'))requests.push(r.url())})
 const ready=()=>page.waitForFunction(()=>document.body&&!document.body.hasAttribute('aria-busy'))
 const settled=()=>page.waitForFunction(()=>{const s=document.querySelector('#results [role=status]');return s&&!s.textContent.includes('…')})
 // The book names in the results, in order.
 const books=()=>page.locator('#results .result b').evaluateAll(all=>all.map(n=>{
  const title=n.textContent.replace(/ [០-៩]+:[០-៩]+$/,'')
  return Object.keys(book.catalog).find(c=>book.catalog[c].title===title)
 }))
 const total=async()=>page.locator('#results [role=status]').textContent().then(t=>+t.replace(/[^០-៩]/g,'').replace(/[០-៩]/g,d=>d.charCodeAt(0)-6112))

 await page.goto(url('JHN','#3:16/read'));await ready()
 assert(!requests.some(r=>/verses\.json|search\.js/.test(r)),'the whole text waits until it is needed')
 await page.click('#search')
 const query=page.locator('#query'),top=(await query.boundingBox()).y
 // It starts in the open book, which needs no download.
 assert.equal(await page.locator('.bookScope button').textContent(),'យ៉ូហាន')
 assert.equal(await page.locator('.scopes [aria-pressed=true]').getAttribute('data-scope'),'book')
 assert.match(await query.getAttribute('placeholder'),/យ៉ូហាន$/)
 await query.fill('ស្រឡាញ់')
 const here=await total();assert(here>0);assert((await books()).every(c=>c==='JHN'))
 assert(!requests.some(r=>/verses\.json|search\.js/.test(r)))
 await page.click('[data-scope=all]');await settled()
 const all=await total();assert(all>here);assert(all>200,'whole Bible: '+all)
 assert.equal((await query.boundingBox()).y,top)

 await page.click('[data-scope=ot]')
 const old=await total();assert((await books()).every(c=>ot.includes(c)))
 await page.click('[data-scope=nt]')
 const fresh=await total();assert((await books()).every(c=>c&&!ot.includes(c)))
 assert.equal(old+fresh,all,'both testaments make up the whole')
 await page.selectOption('.bookScope select','2TH')
 const one=await total();assert(one>0&&one<fresh);assert((await books()).every(c=>c==='2TH'))
 assert.equal(await page.locator('.bookScope').getAttribute('data-on'),'true')
 assert.equal(await page.locator('.scopes [aria-pressed=true]').count(),1)
 // The chosen book's full name shows, and nothing runs off the screen.
 const fit=await page.locator('.bookScope').evaluate(n=>({
  name:n.querySelector('button').textContent,cut:n.getBoundingClientRect().right>innerWidth,
  height:n.getBoundingClientRect().height,over:document.querySelector('#panel').scrollWidth>document.querySelector('#panel').clientWidth}))
 assert.equal(fit.name,'២ ថេស្សាឡូនិក');assert(!fit.cut&&!fit.over,JSON.stringify(fit));assert(fit.height>=38)
 const cut=await page.evaluate(()=>{const n=document.querySelector('.bookScope button'),old=n.textContent
  const bad=Object.values(book.catalog).map(b=>b.title).filter(t=>{n.textContent=t;return n.parentNode.getBoundingClientRect().right>innerWidth});n.textContent=old;return bad})
 assert.deepEqual(cut,[],'every book name fits')

 // Nothing in this book offers the whole Bible.
 await query.fill('កំលាំង')
 assert.equal(await total(),0)
 await page.click('#results .wider')
 assert.equal(await page.locator('[data-scope=all]').getAttribute('aria-pressed'),'true')
 assert(await total()>50,'an older spelling finds the current one')
 assert.equal(await page.locator('#results mark').first().textContent(),'កម្លាំង')

 // A word is not found inside a longer one, and words need no spaces.
 await query.fill('ចាស់');assert(await total()<300)
 await query.fill('ព្រះជាម្ចាស់ស្រឡាញ់');await settled()
 assert((await books()).includes('JHN'))
 // The highlight is a flat band with its line inside, in the theme color.
 const mark=await page.locator('#results mark').first().evaluate(n=>{const s=getComputedStyle(n);return[/inset/.test(s.boxShadow),s.borderRadius]})
 assert.deepEqual(mark,[true,'0px'])

 // A result in another book opens there, and Back returns to the search.
 await page.click('[data-scope=ot]')
 const [code]=await books(),label=await page.locator('#results .result b').first().textContent()
 await Promise.all([page.waitForURL(u=>u.href.includes(code)),page.locator('#results .result').first().click()])
 await ready()
 const ref=label.match(/[០-៩]+:[០-៩]+$/)[0].replace(/[០-៩]/g,d=>d.charCodeAt(0)-6112)
 assert.equal(await page.evaluate(()=>current),ref)
 // There, a new search starts in that book. The words typed are not stored.
 await page.click('#search')
 assert.equal(await page.locator('.scopes [aria-pressed=true]').getAttribute('data-scope'),'book')
 assert.equal(await page.locator('.bookScope button').textContent(),await page.evaluate(()=>book.title))
 // Reopening on the same page keeps the words and the place searched.
 await query.fill('ព្រះ');await page.click('[data-scope=nt]');await query.focus();await page.keyboard.press('Escape')
 assert.equal(await page.locator('#modal').getAttribute('open'),null,'one Escape closes it')
 await page.click('#search')
 assert.equal(await query.inputValue(),'ព្រះ')
 assert.equal(await page.locator('[data-scope=nt]').getAttribute('aria-pressed'),'true')
 // The name returns to the book, then the whole tab opens the list.
 await page.locator('.bookScope button').click();assert((await books()).every(c=>c===code))
 const covers=await page.locator('.bookScope').evaluate(n=>{const r=n.getBoundingClientRect();return document.elementFromPoint(r.left+4,r.top+r.height/2).tagName})
 assert.equal(covers,'SELECT')
 await page.click('.searchBar button:last-child');assert.equal(await query.inputValue(),'')
 assert.equal(await page.evaluate(()=>document.activeElement.id),'query')
 const panel=await page.locator('#modal').boundingBox()
 if(width<600)assert.deepEqual([panel.x,panel.y,panel.width,panel.height],[0,0,width,700],'phones use the whole screen')
 assert(!(await page.evaluate(()=>JSON.stringify([{...localStorage},{...sessionStorage}]))).includes('ស្រឡាញ់'))
 assert(!requests.some(r=>decodeURIComponent(r).includes('ស្រឡាញ់')),'no search leaves the browser')
 // Greek and Hebrew lead to the dictionary, which runs the same search.
 await query.fill('λόγος')
 await Promise.all([page.waitForURL(/dictionary/),page.locator('#results a[href*="search/"]').click()])
 await page.waitForFunction(()=>document.querySelector('input[type=search]')?.value==='λόγος')
 assert.deepEqual(errors,[])
 await context.close()
}

// Without the text of the other books, this book is still searched.
async function unavailable(browser){
 const context=await browser.newContext(),page=await context.newPage();let blocked=true
 page.setDefaultTimeout(15000)
 await page.route('**/verses.json*',r=>blocked?r.abort():r.continue())
 await page.goto(url('JHN'));await page.waitForFunction(()=>!document.body.hasAttribute('aria-busy'))
 await page.click('#search');await page.fill('#query','ស្រឡាញ់');await page.click('[data-scope=all]')
 const again=page.locator('#results .mini .quiet');await again.waitFor()
 const near=await page.locator('#results .result').count();assert(near>0)
 blocked=false;await again.click()
 await page.waitForFunction(()=>/^រកឃើញ/.test(document.querySelector('#results .mini').textContent))
 await context.close()
}

;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{
  await Promise.all([check(browser,320,'light'),check(browser,390,'dark'),check(browser,1440,'light'),...(origin?[unavailable(browser)]:[])])
  console.log('Search checks passed'+(origin?'':' offline'))
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
