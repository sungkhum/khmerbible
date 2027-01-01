// Run after npm test. Takes readers and editors through the review site's lists:
// the flagged verses, the rest of the text, and past what others have reviewed.
// Each run starts its own server with a throwaway database, because reviews are
// shared between accounts. CHECK_WIDTH=360light picks one of the four runs and
// CHECK_SHOTS names a folder for screenshots.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {spawn}=require('node:child_process')
const {mkdtempSync,readFileSync,rmSync}=require('node:fs')
const {tmpdir}=require('node:os')
const {join,resolve}=require('node:path')
const assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite')
let origin,server,folder,printed=''
const log=()=>printed
const wait=ms=>new Promise(r=>setTimeout(r,ms)),run=Date.now().toString(36)
const km=x=>String(x).replace(/\d/g,c=>'០១២៣៤៥៦៧៨៩'[c])
async function start(){
 const port=String(25000+Math.floor(Math.random()*4000)),at=name=>'http://'+name+'khmerbible.localhost:'+port
 folder=mkdtempSync(join(tmpdir(),'khmerbible-first-'));origin=at('review.');printed=''
 server=spawn(process.execPath,[resolve('dist/http.js')],{env:{...process.env,PORT:port,BIND:'127.0.0.1',DEV_PAGES:'1',
  PUBLIC_ORIGIN:at('app.'),SITE_ORIGIN:at(''),REVIEW_ORIGIN:origin,ACCOUNTS_DB:join(folder,'accounts.db'),SUPERADMIN_EMAIL:'owner@example.test',
  AUTH_SECRET:'',TURNSTILE_SITE_KEY:'',TURNSTILE_SECRET_KEY:'',RESEND_API_KEY:'',MAIL_FROM:'',GOOGLE_CLIENT_ID:'',FACEBOOK_CLIENT_ID:''}})
 server.stderr.on('data',part=>printed+=part)
 for(let i=0;i<600&&!printed.includes('available on port');i++)await wait(100)
}
const stop=()=>{server?.kill();if(folder)rmSync(folder,{recursive:true,force:true});folder=null}
const codesFor=email=>[...log().matchAll(/Sign-in code for (\S+) (\d{6})/g)].filter(m=>m[1]===email)
const challenge=()=>{
 let last
 const pass=options=>setTimeout(()=>options.callback('test'),50)
 window.turnstile={render(box,options){last=options;pass(options);return 1},reset(){pass(last)}}
}
async function open(browser,{width,scheme,motion='no-preference'}){
 const phone=width<821
 const context=await browser.newContext({viewport:{width,height:phone?740:900},isMobile:phone,hasTouch:phone,colorScheme:scheme,reducedMotion:motion})
 const page=await context.newPage(),errors=[]
 page.setDefaultTimeout(20000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error'&&!/status of 40[19]/.test(e.text()))errors.push(e.text().slice(0,160))})
 await page.addInitScript(challenge)
 await page.addInitScript(()=>{
  try{localStorage.setItem('jn8.review.intro','true')}catch{}
  window.shifts=[]
  new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)shifts.push([e.value,...e.sources.map(s=>s.node?.id||s.node?.className||s.node?.nodeName)])}).observe({type:'layout-shift',buffered:true})
 })
 const press=s=>phone?page.locator(s).first().tap():page.locator(s).first().click()
 // The wide run goes by keyboard where a control can take focus.
 const choose=s=>phone?press(s):page.locator(s).first().press('Enter')
 const shot=async name=>{if(process.env.CHECK_SHOTS)await page.screenshot({path:join(process.env.CHECK_SHOTS,name+'-'+width+'-'+scheme+'.png')})}
 const at=(code,ref)=>page.waitForFunction(([code,ref])=>location.pathname==='/'+code&&location.hash==='#'+ref&&here?.ref===ref&&here.data&&document.querySelector('.verse.current')?.dataset.ref===ref,[code,ref])
 const steady=async name=>{await page.evaluate(()=>document.fonts.ready);await wait(250);assert.deepEqual(await page.evaluate(()=>shifts.filter(([size])=>size>.0001)),[],name+' moved')}
 const wide=async name=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.page,.panelBody')].every(n=>n.scrollWidth<=n.clientWidth)),true,name+' is too wide')
 return {context,page,errors,press,choose,shot,at,steady,wide,phone}
}
async function signIn({page,press},email){
 const before=codesFor(email).length
 await page.locator('.account input[type=email]').fill(email)
 await press('.account button.primary')
 await page.locator('.accountCode').waitFor()
 for(let i=0;i<200&&codesFor(email).length<=before;i++)await wait(50)
 await page.locator('.accountCode').fill(codesFor(email).at(-1)[2])
 await page.waitForFunction(()=>!document.querySelector('dialog.account[open]')||document.querySelector('.account input[name=name]'))
 if(await page.locator('.account[open] input[name=name]').count())await press('.account button.primary')
 await page.waitForFunction(()=>!document.querySelector('dialog.account[open]'))
}

const ok='.choice[data-kind=ok]',nextArrow='.panelHead button[aria-label="ខបន្ទាប់"]',backArrow='.panelHead button[aria-label="ខមុន"]'
const place=page=>page.evaluate(()=>[here.book,here.ref])
const list=(page,kind)=>page.evaluate(kind=>versesIn(kind).map(f=>[f.code,f.ref]),kind)
const known=page=>page.waitForFunction(()=>levelsKnown)
// The shared count is a few seconds old at most. Ask until it has caught up.
async function caughtUp(page,test){
 for(let i=0;i<40;i++){await page.evaluate(()=>loadProgress(true).then(()=>{}));if(await page.evaluate(test))return;await wait(600)}
 throw Error('The shared count never showed '+test)
}

// Signed out, then the first reader, who has the site to themselves.
async function first(browser,width,scheme){
 const it=await open(browser,{width,scheme,motion:width<821?'no-preference':'reduce'}),{page,press,choose,shot,at,steady,wide,phone,errors}=it
 const named=f=>page.evaluate(f=>addr(...f),f),label=()=>page.locator('.panelName small').textContent()
 // Slow answers must not move anything that is already on the page.
 await page.route('**/api/review/**',async route=>{await wait(350);await route.continue()})
 await page.goto(origin+'/')
 const run=await list(page,'meaning'),flagged=await list(page,'all'),total=run.length
 await known(page);await wait(100)
 assert.equal(await page.locator('.firstCard small').textContent(),km(flagged.length)+' ខ')
 assert.deepEqual(await page.locator('.reach .value').allTextContents(),Array(2).fill('០ ក្នុង ១១៣៣៥ ខ'))
 assert.equal(await page.locator('.view-home .unmarked').count(),1)
 await steady('The home page');await wide('The home page');await shot('home-signed-out')
 // The list opens on meaning, with every flagged verse one tap away.
 await choose('.firstCard');await page.waitForSelector('.view-first .starts.known')
 const pressed=()=>page.locator('.kindChips [aria-pressed=true]').getAttribute('data-kind')
 assert.equal(await pressed(),'meaning');assert.equal(new URL(page.url()).search,'')
 assert.equal(await page.locator('.firstBooks .book').count(),new Set(run.map(f=>f[0])).size)
 assert.equal(await page.locator('.firstBooks .cell').count(),0)
 assert.equal(await page.locator('.view-first .unmarked').isVisible(),true)
 await steady('The list');await wide('The list');await shot('list-signed-out')
 await choose('.kindChips [data-kind=all]');assert.equal(await pressed(),'all')
 assert.equal(await page.locator('.firstBooks .book').count(),new Set(flagged.map(f=>f[0])).size);await wait(300);await shot('list-all')
 await choose('.kindChips [data-kind=every]')
 assert.equal(await page.locator('.firstBooks .book').count(),39)
 assert.equal(await page.locator('.view-first .unmarked').isVisible(),false);await wide('The whole text');await wait(300);await shot('list-whole')
 await page.goto(origin+'/first');await page.waitForSelector('.view-first .starts.known');await page.evaluate(()=>shifts.length=0)
 await choose('.firstBooks summary');await page.waitForSelector('.firstBooks .cell .firstCount.known')
 await steady('An open book');await wide('An open book');await shot('list-book-open')
 // Signed out, the verses open and show what was weighed, each by its kind.
 await choose('.view-first .resume');await at(...run[0]);await wait(500)
 assert.equal(await label(),'អត្ថន័យ · '+km(total)+' ខ')
 const items=await page.evaluate(()=>verseOf(here.ref).issues.filter(i=>!i.follows).map(i=>flagKinds[i.kind][1]).sort())
 assert.deepEqual((await page.locator('.considered .item>small').allTextContents()).sort(),items)
 const sight=()=>page.evaluate(()=>{const v=document.querySelector('.verse.current').getBoundingClientRect(),p=here.panel.getBoundingClientRect(),r=here.reading.getBoundingClientRect();return {top:v.top-r.top,bottom:(phone.matches?p.top:r.bottom)-v.bottom}})
 let seen=await sight();assert(seen.top>=0&&seen.bottom>=0,JSON.stringify(seen))
 await steady('The first verse');await wide('The first verse');await shot('verse-signed-out')
 // An answer asks for sign-in, is recorded and brings up the next verse.
 await choose(ok);await page.locator('.account input[type=email]').waitFor()
 await signIn(it,'first'+width+scheme+'@example.test');await at(...run[1])
 assert.equal(await page.evaluate(()=>document.activeElement===here.title),true)
 assert.equal(await label(),'អត្ថន័យ · នៅសល់ '+km(total-1)+' ខ')
 await page.waitForFunction(()=>document.querySelector('.choices+.say button'));await shot('next-after-answer')
 // Taking it back returns to that verse, which waits for a reader again.
 await wait(750);await press('.choices+.say button');await at(...run[0])
 await page.waitForFunction(()=>!mineOf(here.ref).length&&/បានដកវិញ/.test(here.say.textContent));await wait(900)
 assert.equal(await page.evaluate(()=>levels.size),0)
 // A second quick tap belongs to the verse before.
 await page.evaluate(ref=>{window.tap=setInterval(()=>{if(here.ref===ref){clearInterval(tap);document.querySelector('.choice[data-kind=ok]').click()}},5)},run[1][1])
 await choose(ok);await at(...run[1]);await wait(900)
 assert.equal(await page.evaluate(()=>mineOf(here.ref).length+sending.size),0)
 // Reporting a problem and suggesting wording move on too.
 await choose('.choice[data-kind=issue]');await page.locator('.chip[data-key=unclear]').press('Enter');await shot('writing')
 await choose('button[form=response]');await at(...run[2])
 await wait(750);await choose('.choice[data-kind=suggestion]')
 await page.locator('textarea.scripture').fill(await page.evaluate(()=>verseOf(here.ref).km+' ថ្មី'))
 await choose('button[form=response]');await at(...run[3])
 // The arrows pass over a verse, and come back to it.
 await choose(nextArrow);await at(...run[4]);await choose(backArrow);await at(...run[3])
 // A verse beside the list opens by its number and stays open after an answer.
 const plain=await page.evaluate(()=>here.data.passage.verses.find(v=>!isFirst(here.book,v.ref)).ref)
 await page.evaluate(ref=>verseBox(ref).querySelector('.num').click(),plain);await at('GEN',plain)
 assert.equal(await page.locator('.considered').count(),0)
 await wait(750);await choose(ok);await page.waitForFunction(ref=>mineOf(ref).length===1&&here.ref===ref,plain)
 assert.equal(await label(),'អ្នកអានបានពិនិត្យ')
 assert.match(await page.locator('.verse.current.covered .num').getAttribute('aria-label'),/អ្នកអានបានពិនិត្យ/)
 // Back returns to the list, which knows what is done and where they were.
 await page.goBack();await page.waitForURL(origin+'/first');await page.waitForSelector('.view-first .starts.known')
 const genesis=run.filter(f=>f[0]==='GEN').length
 await page.waitForFunction(text=>document.querySelector('.firstBooks .book small').textContent===text,'នៅសល់ '+km(genesis-3)+' ខ')
 assert.equal(await page.locator('.firstBooks .book[open] .cell[aria-current]').count(),1)
 assert.equal(await page.locator('.view-first .resume b').textContent(),await named(run[3]))
 await page.evaluate(()=>shifts.length=0);await page.reload();await page.waitForSelector('.view-first .starts.known');await steady('The list in progress');await shot('list-in-progress')
 // Someone who went ahead goes on from there, not from the beginning.
 const ahead=run.findLast(f=>/^2:/.test(f[1])&&f[0]==='GEN'),after=run[run.indexOf(ahead)+1]
 await page.goto(origin+'/GEN?first=meaning#'+ahead[1]);await at(...ahead);await page.waitForFunction(()=>here.data.mine&&levelsKnown)
 await choose(ok);await at(...after);await wait(500);seen=await sight();assert(seen.top>=0,JSON.stringify(seen));await shot('next-chapter')
 // One kind of question at a time.
 await page.goto(origin+'/first');await page.waitForSelector('.view-first .starts.known');await choose('.kindChips [data-kind=numbering]')
 const numbers=await list(page,'numbering');assert.equal(new URL(page.url()).search,'?kind=numbering')
 await wide('One kind');await wait(300);await shot('list-kind')
 await choose('.view-first .resume');await page.waitForFunction(()=>here?.data&&here.ref);await wait(500)
 const [code,ref]=await place(page),where=numbers.findIndex(f=>f[0]===code&&f[1]===ref)
 assert(where>=0);assert.match(await label(),/^លេខខ · /)
 assert.equal(await page.locator('.considered .item>small').first().textContent(),'លេខខ')
 await choose(nextArrow);await at(...numbers[where+1]);await shot('verse-kind')
 // Home and the chapter grid carry the shared counts.
 await page.evaluate(()=>shifts.length=0);await page.goto(origin+'/');await known(page)
 await page.waitForFunction(text=>document.querySelector('.reach .value').textContent===text,'៥ ក្នុង ១១៣៣៥ ខ')
 await choose('.book:has(.firstCount) summary');await page.waitForSelector('.book[open] .cell .firstCount.known')
 assert.match(await page.locator('.book[open] .cell').first().getAttribute('aria-label'),/បានពិនិត្យ ៤ ក្នុង ៣១ ខ/)
 await steady('The home page, signed in');await shot('home-in-progress')
 // A variant beside a draft that keeps its base text is there to be known. Alone
 // it does not flag the verse, and beside a question it comes after it.
 await page.goto(origin+'/MRK#1:14');await page.waitForFunction(()=>here?.data?.mine&&levelsKnown);await choose('.verse[data-ref="1:14"] .num');await at('MRK','1:14')
 assert.equal(await page.locator('.verse.current.first').count(),0);assert(!flagged.some(f=>f.join(' ')==='MRK 1:14'))
 assert.deepEqual(await page.locator('.considered h3').allTextContents(),['សំណៅដើមផ្សេងៗ'])
 assert.equal(await page.locator('.considered.variants .item').count(),1);await wide('A variant note');await steady('A variant note');await shot('variant-only')
 await choose('.verse[data-ref="1:1"] .num');await at('MRK','1:1')
 assert.equal(await page.locator('.verse.current.first').count(),1)
 assert.deepEqual(await page.locator('.considered h3').allTextContents(),['ជម្រើសដែលបានពិចារណា','សំណៅដើមផ្សេងៗ']);await wide('A question and a note');await shot('variant-beside-question')
 // A chapter where every verse has a record is still a page to read.
 await page.goto(origin+'/GEN#32:1');await page.waitForSelector('.verse.first');assert.equal(await page.locator('.verse:not(.first)').count(),0)
 await page.waitForFunction(()=>here.data.mine&&levelsKnown);await steady('A chapter');await wide('A chapter');await shot('chapter-all-flagged')
 // Opening a verse that has room keeps it where it was.
 const y=()=>page.evaluate(()=>verseBox('32:3').getBoundingClientRect().top)
 await page.evaluate(()=>{here.reading.scrollTop+=verseBox('32:3').getBoundingClientRect().top-here.reading.getBoundingClientRect().top-(phone.matches?9:120)});await wait(300)
 const was=await y();await page.evaluate(()=>verseBox('32:3').querySelector('.num').click());await wait(500)
 assert(Math.abs(await y()-was)<2,'The chosen verse moved')
 await page.evaluate(()=>{setLang('both');scale=10;appearance()});await wait(200);await wide('Large text');await shot('large-both')
 assert.deepEqual(errors,[]);await it.context.close()
 return [run[0],run[1],run[2],['GEN',plain],ahead].map(f=>f.join(' '))
}

// A second reader is led past all of that, and can still open any of it.
async function second(browser,width,scheme,done){
 const it=await open(browser,{width,scheme,motion:width<821?'no-preference':'reduce'}),{page,press,choose,shot,at,steady,wide,errors}=it
 await page.goto(origin+'/first');await known(page);await press('#who');await page.locator('.account input[type=email]').waitFor()
 await signIn(it,'second'+width+scheme+'@example.test')
 await caughtUp(page,JSON.stringify(done)+'.every(key=>covered(key))')
 await page.goto(origin+'/first');await page.waitForSelector('.view-first .starts.known');await wait(200)
 assert.deepEqual(await page.evaluate(()=>[...busy]),['GEN 1','GEN 2'])
 await steady('The second list');await shot('second-list')
 await choose('.view-first .resume');await page.waitForFunction(()=>here?.data&&here.ref&&levelsKnown)
 // The first reader is still at work in the first two chapters.
 const mine=[]
 for(let i=0;i<3;i++){
  const [code,ref]=await place(page);assert(!done.includes(code+' '+ref));assert.match(ref,/^3:/)
  mine.push(code+' '+ref);await wait(750);await choose(ok);await page.waitForFunction(ref=>here?.ref&&here.ref!==ref&&!sending.size,ref)
 }
 for(let i=0;i<4;i++){const ref=(await place(page))[1];await choose(nextArrow);await page.waitForFunction(ref=>here.ref!==ref,ref);assert(!done.includes((await place(page)).join(' ')))}
 // A verse asked for by name opens, says how far it is, and takes an answer.
 const [code,ref]=done[0].split(' ')
 await page.goto(origin+'/'+code+'#'+ref);await page.waitForFunction(()=>here?.data&&levelsKnown)
 await page.evaluate(ref=>showVerse(ref),ref);await choose('.verse[data-ref="'+ref+'"] .num');await at(code,ref)
 assert.match(await page.locator('.panelName small').textContent(),/អ្នកអានបានពិនិត្យ/)
 assert.match(await page.locator('.coverNote').textContent(),/^បានពិនិត្យ ៤ ក្នុង ៣១ ខ$/)
 await steady('A reviewed verse');await wide('A reviewed verse');await shot('verse-covered')
 await wait(750);await choose(ok);await page.waitForFunction(ref=>mineOf(ref).length===1,ref)
 assert.deepEqual(errors,[]);await it.context.close()
 return mine
}

// Editors: what waits for a decision first, then what no editor has reviewed.
async function editors(browser,width,scheme,done){
 const it=await open(browser,{width,scheme,motion:'reduce'}),{page,press,choose,shot,at,steady,wide,errors}=it
 await page.goto(origin+'/queue');await press('.trouble .primary');await signIn(it,'owner@example.test')
 // A response of the editor's own on an unflagged verse, so the filter has something to leave out.
 await page.waitForSelector('.verseCard')
 await page.evaluate(async()=>{const v=(await loadChapter('JHN',3)).passage.verses[0];await account.call('/api/review/feedback',{book:'JHN',ref:v.ref,hash:v.hash,kind:'issue',category:'unclear'})})
 await page.goto(origin+'/queue');await page.waitForSelector('.verseCard');await known(page)
 const cards=await page.locator('.verseCard').count(),marked=await page.locator('.verseCard .tag.first').count()
 assert.deepEqual([cards,marked],[3,2]);await wide('The queue');await shot('queue')
 await choose('.queueTools .chip');await page.waitForFunction(()=>location.search==='?flagged=1'&&document.querySelector('.verseCard')&&!document.querySelector('.verseCards[aria-busy]'))
 assert.equal(await page.locator('.verseCard').count(),marked)
 assert.equal(await page.locator('.tabs [aria-current] .count').textContent(),km(marked));await shot('queue-flagged')
 // Readers have been through these, and no editor has.
 await caughtUp(page,JSON.stringify(done)+'.every(key=>levels.has(key))&&stateOfVerse('+JSON.stringify(done[1])+')===3')
 assert(await page.evaluate(done=>done.every(key=>needs(key)),done))
 await choose('.queue .firstCard');await page.waitForSelector('.view-first .starts.known');await wait(200)
 assert.equal(await page.locator('.kindChips [aria-pressed=true]').getAttribute('data-kind'),'meaning')
 assert.equal(await page.locator('.view-first .resume small').textContent(),'កំពុងរង់ចាំ');await shot('editor-list')
 // Their own problem at John 3:1 is left to a colleague.
 await choose('.view-first .resume');await at(...done[1].split(' '));await page.waitForSelector('.deskHere .line');await wait(300)
 assert.equal(await page.locator('.verse.current.waits').count(),1);await wide('A waiting verse');await shot('editor-waiting')
 await page.locator('.deskHere .accept').first().press('Enter');await page.waitForFunction(()=>stateOfVerse(here.book+' '+here.ref)===2)
 await choose(nextArrow);await at(...done[2].split(' '));await page.waitForSelector('.deskHere .line')
 await page.locator('.deskHere .accept').first().press('Enter');await page.waitForFunction(()=>stateOfVerse(here.book+' '+here.ref)===2)
 await choose(nextArrow);await page.waitForFunction(ref=>here.ref!==ref,done[2].split(' ')[1])
 // Then on through meaning, whether or not a reader was there before.
 const finished=[done[1],done[2]]
 for(let i=0;i<3;i++){
  const [code,ref]=await place(page);assert(!finished.includes(code+' '+ref));finished.push(code+' '+ref)
  await wait(750);await choose(ok);await page.waitForFunction(ref=>here?.ref&&here.ref!==ref&&!sending.size,ref)
 }
 // The chapter shows which verses are left for editors.
 const [code]=finished[0].split(' '),chapter=finished[0].split(/[ :]/)[1]
 await page.goto(origin+'/'+code+'#'+chapter+':1');await page.waitForFunction(()=>here?.data?.all&&levelsKnown);await wait(200)
 const here1=finished.filter(key=>key.startsWith(code+' '+chapter+':'))
 assert.deepEqual((await page.locator('.verse.covered').evaluateAll(l=>l.map(n=>n.dataset.ref))).sort(),here1.map(k=>k.split(' ')[1]).sort())
 assert.match(await page.locator('.coverNote').textContent(),/^អ្នកកែសម្រួលបានពិនិត្យ /);await steady('An editor’s chapter');await shot('editor-chapter')
 // A second editor is led past the first one's work.
 const mate='mate'+width+scheme+'@example.test',other=await open(browser,{width,scheme,motion:'reduce'})
 await other.page.goto(origin+'/first');await known(other.page);await other.press('#who');await other.page.locator('.account input[type=email]').waitFor();await signIn(other,mate)
 await page.evaluate(async mate=>{const {users}=await account.call('/api/auth/admin/list-users?limit=50');await account.call('/api/auth/admin/set-role',{userId:users.find(u=>u.email===mate).id,role:'editor'})},mate)
 await other.page.goto(origin+'/first');await other.page.waitForSelector('.view-first .starts.known');await wait(200)
 assert.deepEqual(await other.page.evaluate(keys=>[desk,keys.some(needs),needs('JHN 3:1')],finished),[true,false,true])
 // The first editor's own problem is what waits for a colleague.
 assert.equal(await other.page.locator('.view-first .resume b').textContent(),await page.evaluate(()=>addr('JHN','3:1')))
 await other.choose('.view-first .resume');await other.at('JHN','3:1')
 for(let i=0;i<4;i++){const now=await place(other.page);await other.choose(nextArrow);await other.page.waitForFunction(([code,ref])=>here.data&&here.ref&&(here.book!==code||here.ref!==ref),now);assert(!finished.includes((await place(other.page)).join(' ')))}
 assert.deepEqual(other.errors,[]);await other.context.close()

 // A verse whose wording changed since the reviews waits for everyone again.
 const [book,ref]=finished[2].split(' '),base=new DatabaseSync(join(folder,'accounts.db'),{timeout:5000})
 assert(base.prepare('UPDATE feedback SET hash=? WHERE book=? AND ref=?').run('0'.repeat(64),book,ref).changes>0);base.close()
 await page.goto(origin+'/first');await known(page);await caughtUp(page,'needs('+JSON.stringify(finished[2])+')')
 await it.context.clearCookies();await page.goto(origin+'/');await known(page)
 assert.deepEqual(await page.evaluate(keys=>[levels.get(keys[2])||0,levels.get(keys[0]),desk],finished),[0,2,false])
 // A visitor sees both levels and nothing about who.
 const [read,edited]=await page.evaluate(()=>[levels.size,[...levels.values()].filter(v=>v===2).length])
 assert.deepEqual(await page.locator('.reach .value').allTextContents(),[read,edited].map(n=>km(n)+' ក្នុង ១១៣៣៥ ខ'));assert.equal(edited,finished.length-1)
 await wide('Coverage');await steady('Coverage');await shot('home-coverage')
 assert.deepEqual(errors,[]);await it.context.close()
}
;(async()=>{
 const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),wanted=process.env.CHECK_WIDTH
 try{
  for(const [width,scheme] of [[360,'light'],[1280,'dark'],[360,'dark'],[1280,'light']])if(!wanted||wanted===width+scheme){
   await start()
   const done=await first(browser,width,scheme)
   await second(browser,width,scheme,done);await editors(browser,width,scheme,done)
   stop();console.log('Review lists passed',width,scheme)
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(stop)
