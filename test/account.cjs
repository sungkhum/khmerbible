// Run after npm test. Checks sign-in, saved verses and private notes in the
// reader. With no arguments it starts its own server and a throwaway database.
// To use a running one, pass the reader's origin and a file with its log,
// which is where sign-in codes are printed.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {spawn}=require('node:child_process')
const {mkdtempSync,readFileSync,rmSync}=require('node:fs')
const {tmpdir}=require('node:os')
const {join,resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
let origin=process.argv[2],server,folder,printed=''
const log=()=>process.argv[3]?readFileSync(process.argv[3],'utf8'):printed
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function start(){
 if(origin){assert(process.argv[3],'Pass the server log too, for the sign-in codes');return}
 const port=String(25000+Math.floor(Math.random()*4000)),at=name=>'http://'+name+'khmerbible.localhost:'+port
 folder=mkdtempSync(join(tmpdir(),'khmerbible-reader-'));origin=at('app.')
 server=spawn(process.execPath,[resolve('dist/http.js')],{env:{...process.env,PORT:port,BIND:'127.0.0.1',DEV_PAGES:'1',
  PUBLIC_ORIGIN:origin,SITE_ORIGIN:at(''),REVIEW_ORIGIN:at('review.'),ACCOUNTS_DB:join(folder,'accounts.db'),SUPERADMIN_EMAIL:'owner@example.test',
  AUTH_SECRET:'',TURNSTILE_SITE_KEY:'',TURNSTILE_SECRET_KEY:'',RESEND_API_KEY:'',MAIL_FROM:'',GOOGLE_CLIENT_ID:'',FACEBOOK_CLIENT_ID:''}})
 server.stderr.on('data',part=>printed+=part)
 for(let i=0;i<100&&!printed.includes('available on port');i++)await wait(100)
}
async function until(check,what,ms=9000){
 const end=Date.now()+ms
 for(;;){
  const value=await check().catch(()=>null)
  if(value)return value
  if(Date.now()>end)assert.fail('Never happened: '+what)
  await wait(80)
 }
}
const codeCount=email=>[...log().matchAll(/Sign-in code for (\S+) (\d{6})/g)].filter(m=>m[1]===email)
async function mailed(email,before=0){return (await until(async()=>{const all=codeCount(email);return all.length>before&&all},'a code for '+email)).at(-1)[2]}

// The challenge itself belongs to Cloudflare. Stand in for it after a delay.
const challenge=()=>{
 const pass=options=>setTimeout(()=>options.callback('test'),300)
 let last
 window.turnstile={render(box,options){last=options;const n=document.createElement('div');n.style.height='65px';box.append(n);pass(options);return 1},reset(){pass(last)}}
}
async function open(browser,{width=390,height=0,scheme='light',motion='no-preference',keyboard=false}={}){
 const phone=width<821
 const context=await browser.newContext({viewport:{width,height:height||(phone?844:900)},isMobile:phone,hasTouch:phone,colorScheme:scheme,reducedMotion:motion})
 const page=await context.newPage(),errors=[],requests=[]
 page.setDefaultTimeout(9000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,160))})
 page.on('request',r=>{if(!r.url().startsWith('data:'))requests.push(r.method()+' '+r.url())})
 await page.addInitScript(challenge)
 if(keyboard)await page.addInitScript(()=>{
  // Emulation has no on-screen keyboard. Shrink the visual viewport as one does.
  const view=new EventTarget();view.scale=1;view.offsetTop=0
  window.cover=0;Object.defineProperty(view,'height',{get:()=>innerHeight-window.cover})
  Object.defineProperty(window,'visualViewport',{value:view})
  window.type=px=>{window.cover=px;view.dispatchEvent(new Event('resize'))}
 })
 await page.addInitScript(()=>{
  window.shifts=[]
  new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)shifts.push([e.value,...e.sources.map(s=>s.node?.id||s.node?.className||s.node?.nodeName)])}).observe({type:'layout-shift',buffered:true})
 })
 const press=s=>phone?page.locator(s).tap():page.locator(s).click()
 const go=async path=>{await page.goto(origin+path);await page.waitForFunction(()=>!document.body.hasAttribute('aria-busy')&&accountKnown)}
 const server=path=>page.evaluate(p=>account.call(p),path)
 return {context,page,errors,requests,press,go,server,phone,width}
}
// Sign in through the dialog, which must already be open.
async function signIn({page,press},email,{khmer=false,name='',asked=false}={}){
 const before=codeCount(email).length
 await page.locator('.account input[type=email]').fill(email)
 await press('.account button.primary')
 const box=page.locator('.accountCode');await box.waitFor()
 const code=await mailed(email,before)
 await box.fill(khmer?code.slice(0,3).replace(/\d/g,d=>'០១២៣៤៥៦៧៨៩'[d])+' '+code.slice(3):code)
 // Six digits are enough. A first visit then asks for a name, which can stay empty.
 await page.waitForFunction(()=>!document.querySelector('dialog.account[open]')||document.querySelector('.account input[name=name]'))
 if(await page.locator('.account[open] input[name=name]').count()){
  if(name)await page.fill('.account input[name=name]',name)
  await press('.account button.primary')
 }
 // The last person's verses may bring up a question next.
 if(!asked)await page.waitForFunction(()=>!document.querySelector('dialog.account[open]'))
}

// The homepage opens the reader after sign-in, including the optional name step.
// Returning to the homepage and managing an existing account both stay there.
async function homepage(browser,width,scheme){
 const it=await open(browser,{width,scheme,motion:'reduce'}),{page,phone,press,errors}=it
 const home=origin.replace('//app.','//')+'/',email='home'+scheme+'@example.test'
 const activate=selector=>phone?press(selector):page.locator(selector).press('Enter')
 await page.goto(home)
 await page.waitForSelector('body[data-account=out]')
 await activate('#account')
 await page.keyboard.press('Escape')
 await page.locator('dialog.account').waitFor({state:'hidden'})
 assert.equal(page.url(),home)
 await activate(phone?'#signIn':'#account')
 await signIn(it,email,{name:'សុខា'})
 await page.waitForURL(url=>url.origin===origin&&url.pathname==='/')
 await page.waitForFunction(()=>account.user&&accountKnown)
 assert.equal(await page.evaluate(()=>account.user.name),'សុខា')
 await page.goto(home)
 await page.waitForSelector('body[data-account=in]')
 await activate('#account')
 await page.locator('.accountEnd').waitFor()
 await activate('.accountClose')
 await page.locator('dialog.account').waitFor({state:'hidden'})
 assert.equal(page.url(),home)
 assert.deepEqual(errors,[])
 await it.context.close()
 console.log('Homepage sign-in passed',width,scheme)
}

// Dragging and choosing an endpoint should produce the same passage.
async function copyPassage(browser,width,scheme){
 const {page,phone,go,press,errors,context}=await open(browser,{width,scheme,motion:'reduce'})
 await go('/#3:16/notes')
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text}}))
 const expected=await page.evaluate(()=>addr('3:16')+'–១៨'+[16,17,18].map(i=>'\n'+num(i)+' '+rows['3:'+i].km).join('')+'\n')
 const check=async()=>{
  const result=await page.evaluate(()=>copied)
  assert(result.startsWith(expected))
  assert.equal(result.match(/CC BY-SA 4.0/g)?.length,1)
  await page.evaluate(()=>window.copied='')
 }
 const top=()=>page.locator('.verse.current').evaluate(n=>n.getBoundingClientRect().top)
 const y=await top(),url=page.url()
 if(!phone){
  const [a,m,z]=await page.locator('.verse .passage').evaluateAll(ps=>ps.slice(15,18).map(p=>p.getBoundingClientRect().toJSON()))
  await page.mouse.move(z.x+80,z.y+22);await page.mouse.down()
  await page.mouse.move(a.x+25,a.y+22,{steps:12});await page.mouse.up()
  await page.mouse.click(m.x+20,m.y+20,{button:'right'})
  assert((await page.locator('#menuRef').innerText()).endsWith('៣:១៦–១៨'))
  await page.getByText('ចម្លង ៣ ខ',{exact:true}).click()
  await check()
  await page.evaluate(()=>getSelection().removeAllRanges())
 }
 const start=async()=>{
  await press('#verseMore')
  await press('#verseMenu button:text-is("ចម្លងច្រើនខ…")')
  await page.locator('#copyBar').waitFor()
 }
 await start()
 if(phone)await press('[id="v3:18"] .num')
 else{
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
 }
 assert.equal(await page.locator('.verse.picked').count(),3)
 assert.equal(await page.locator('#copyRef').innerText(),'៣:១៦–១៨')
 await press('#copyRange')
 await check()
 await start()
 await page.keyboard.press('ArrowUp')
 assert.equal(await page.locator('#copyRef').innerText(),'៣:១៥–១៦')
 if(phone)await press('#cancelCopy')
 else await page.keyboard.press('Escape')
 assert.equal(await page.locator('.verse.picked').count(),0)
 assert.equal(await page.evaluate(()=>document.activeElement.id),'verseMore')
 assert.equal(page.url(),url)
 assert(Math.abs(await top()-y)<2)
 assert.deepEqual(errors,[])
 await context.close()
 console.log('Passage copy passed',width,scheme)
}

// Menus act on the requested verse without changing the reader selection.
// Exercise the actual review queue on the throwaway server.
async function verseActions(browser,width,scheme){
 const it=await open(browser,{width,scheme,motion:'reduce',keyboard:width===320}),{page,go,press,phone,errors,server}=it
 const review=origin.replace('//app.','//review.')+'/JHN'
 await go('/#3:16/notes')
 await press('#settings')
 assert.equal(await page.getAttribute('.reviewHome','href'),new URL(review).origin)
 await press('#dismiss')
 assert.equal(await page.getAttribute('#reviewChapter','href'),review+'#3:1')
 const menu=page.locator('#verseMenu'),more=page.locator('#verseMore'),number=page.locator('[id="v3:17"] .num')
 const ref=phone?'3:16':'3:17'
 const show=async()=>phone?more.tap():number.click({button:'right'})
 await more.press('Enter');await page.keyboard.press('End')
 assert.equal(await page.evaluate(()=>document.activeElement.tagName),'A')
 await page.keyboard.press('Escape')
 assert.equal(await page.evaluate(()=>document.activeElement.id),'verseMore')
 assert(await page.locator('body.open').count())
 if(!phone){
  await number.press('Shift+F10');await menu.waitFor()
  await page.keyboard.press('ArrowDown')
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text}}))
  await page.keyboard.press('Enter')
  assert(await page.evaluate(()=>copied.includes(rows['3:17'].km)&&copied.includes('CC BY-SA 4.0')))
  const piece=page.locator('.verse.current .piece').first()
  const exact=await piece.evaluate(p=>{getSelection().selectAllChildren(p);return getSelection().toString()})
  await piece.click({button:'right'})
  await menu.locator('.correctionItem').waitFor()
  await menu.getByText('ចម្លងអត្ថបទដែលបានជ្រើស').click()
  assert.equal(await page.evaluate(()=>copied),exact)
  await page.evaluate(()=>getSelection().removeAllRanges())
  await page.evaluate(()=>{
   const piece=document.querySelector('.verse.current .piece')
   piece.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:2,pointerType:'mouse'}))
   getSelection().selectAllChildren(piece)
   piece.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))
  })
  await menu.waitFor();await page.keyboard.press('Escape')
 }
 await show();await menu.waitFor()
 inside(await menu.boundingBox(),width,phone?844:900)
 assert.equal(await menu.locator('a').getAttribute('href'),review+'#'+ref)
 await press('#verseMenu button:first-of-type')
 assert(await page.locator('[id="v'+ref+'"].highlighted').count())
 await page.reload();await page.waitForFunction(()=>accountKnown&&ready)
 assert(await page.locator('[id="v'+ref+'"].highlighted').count())
 await show();await press('#verseMenu button:first-of-type')
 assert.equal(await page.locator('.highlighted').count(),0)
 const y=()=>page.locator('.verse.current').evaluate(n=>n.getBoundingClientRect().top)
 const top=await y(),before=page.url()
 await show();await press('#verseMenu button:last-of-type')
 const text=page.locator('.correction [name=proposal]'),note=page.locator('.correction [name=comment]'),send=page.locator('.correction button')
 const original=await page.evaluate(r=>rows[r].km,ref)
 assert.equal(await text.inputValue(),original)
 assert(await send.isDisabled())
 if(width===320){
  await note.tap();await page.evaluate(()=>type(330))
  const box=await note.boundingBox()
  assert(box.y>=0&&box.y+box.height<=514)
  await page.evaluate(()=>type(0))
 }
 if(phone)await note.fill('សូមពិនិត្យមើលម្ដងទៀត។')
 else await text.fill(original+' ក')
 await press('.correction button')
 await page.locator('dialog.account[open]').waitFor()
 await page.keyboard.press('Escape')
 await page.waitForSelector('.correction button:enabled')
 assert.equal(await text.inputValue(),phone?original:original+' ក')
 await press('.correction button')
 await signIn(it,'correct'+width+'-'+Date.now()+'@example.test',{name:'សុខា'})
 await page.waitForSelector('.correctionDone')
 if(process.env.SHOTS){
  await page.waitForTimeout(350)
  await page.screenshot({path:join(process.env.SHOTS,'verse-done'+width+'.png')})
 }
 const {feedback:mine}=await server('/api/review/mine')
 assert.equal(mine.length,1)
 assert.deepEqual([mine[0].ref,mine[0].kind,mine[0].km],[ref,phone?'issue':'suggestion',original])
 assert.equal(phone?mine[0].comment:mine[0].proposal,phone?'សូមពិនិត្យមើលម្ដងទៀត។':original+' ក')
 assert.equal(await page.getAttribute('.correctionDone a','href'),review+'#'+(phone?'3:17':'3:18'))
 await press('.correctionDone button')
 assert.equal(page.url(),before);assert(Math.abs(await y()-top)<1)
 assert.equal(await page.evaluate(()=>current),'3:16')
 // A rejected submission keeps the edited text so it can be checked.
 await press('#verseMore');await press('#verseMenu button:last-of-type')
 const changed=await text.inputValue()+' ក'
 await text.fill(changed)
 await page.route('**/api/review/feedback',r=>r.fulfill({status:409,json:{error:'changed'}}))
 await press('.correction button')
 await page.locator('.correction [role=status]').filter({hasText:'ផ្ទុកទំព័រ'}).waitFor()
 assert.equal(await text.inputValue(),changed)
 await page.keyboard.press('Escape')
 await go('/#3:1/notes')
 await press('#verseMore')
 const [other]=await Promise.all([page.waitForEvent('popup'),press('#verseMenu a')])
 await other.waitForSelector('.verse.current[data-ref="3:1"]')
 await other.waitForSelector('.choice[data-kind=ok]')
 await other.close()
 assert.deepEqual(errors.filter(e=>!e.includes('409')),[])
 await it.context.close()
 console.log('Verse actions passed',width,scheme)
}

// Trouble is named for what it is, and what was typed stays.
async function trouble(browser){
 const it=await open(browser,{width:360,height:640}),{context,page,press,go}=it,dialog=page.locator('dialog.account')
 const height=()=>dialog.evaluate(n=>Math.round(n.getBoundingClientRect().height))
 await go('/#3:16/notes');await page.evaluate(()=>{account.open()});await page.waitForTimeout(450)
 const tall=await height(),mail='trouble@example.test',path='**/api/auth/email-otp/**'
 await page.fill('.account input',mail)
 const attempt=async()=>{
  await press('.account button.primary')
  await page.waitForFunction(()=>!document.querySelector('.account form[aria-busy]'))
  assert.equal(await page.inputValue('.account input'),mail);assert.equal(await height(),tall)
  await page.waitForTimeout(400)
  return page.locator('.accountStatus').textContent()
 }
 await page.route(path,r=>r.fulfill({status:429,headers:{'Retry-After':'2'},body:''}))
 assert.match(await attempt(),/^សូមរង់ចាំបន្តិច/)
 await page.unroute(path);await page.route(path,r=>r.fulfill({status:502,body:''}))
 assert.match(await attempt(),/^សេវាមិនទាន់ឆ្លើយតប/)
 await page.unroute(path);await page.route(path,r=>r.abort('connectionrefused'))
 assert.match(await attempt(),/^សេវាមិនទាន់ឆ្លើយតប/)
 await page.unroute(path);await context.setOffline(true)
 assert.match(await attempt(),/អ៊ីនធឺណិត/)
 await context.setOffline(false)
 const before=codeCount(mail).length
 await press('.account button.primary');await page.locator('.accountCode').waitFor()
 assert.equal(await height(),tall,'the code step keeps the height')
 await page.fill('.accountCode',await mailed(mail,before));await page.locator('.account input[name=name]').waitFor()
 assert.equal(await height(),tall,'so does the name step')
 // Pull the sheet down by its handle. A short pull comes back.
 const touch=await context.newCDPSession(page),y=(await page.locator('.accountHead').boundingBox()).y+18
 const pull=async(steps,by)=>{
  const send=(type,at)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:at===undefined?[]:[{x:120,y:at}]})
  await send('touchStart',y)
  for(let i=1;i<=steps;i++){await send('touchMove',y+i*by);await page.waitForTimeout(16)}
  await page.waitForTimeout(80);await send('touchEnd');await page.waitForTimeout(450)
 }
 await pull(5,10);assert.equal(await page.locator('dialog.account[open]').count(),1)
 await pull(14,22);assert.equal(await page.locator('dialog.account[open]').count(),0)
 // The longest name and one long word leave the settings in place.
 for(const name of ['ព្រះទ្រង់ស្រឡាញ់'.repeat(4).slice(0,60),'W'.repeat(60)]){
  await page.evaluate(async name=>{await account.call('/api/auth/update-user',{name});await account.refresh()},name)
  await press('#settings');await page.waitForTimeout(350)
  assert(await page.locator('#panel').evaluate(n=>n.scrollWidth<=n.clientWidth&&document.querySelector('.reviewHome').getBoundingClientRect().right<=n.getBoundingClientRect().right))
  await press('#dismiss');await page.waitForTimeout(300)
 }
 // A long note scrolls inside its box, and marks stay clear of the digits.
 await page.evaluate(()=>go('3:16','mine'));await page.fill('#mineText',Array(80).fill('ក').join('\n'));await page.locator('#mineText').blur()
 const box=await page.locator('#mineText').evaluate(n=>[n.offsetHeight,n.scrollHeight,$('detail').clientHeight])
 assert(box[0]<=box[2]&&box[1]>box[0],JSON.stringify(box))
 assert(await page.locator('#v3\\:16 .num').evaluate(n=>{
  const r=document.createRange(),s=getComputedStyle(n,'::before');r.selectNodeContents(n)
  return parseFloat(s.top)-parseFloat(s.height)/2>=r.getBoundingClientRect().bottom-n.getBoundingClientRect().top
 }),'marks sit under the number')
 assert.deepEqual(await page.evaluate(()=>shifts.filter(s=>s[0]>.001)),[])
 await context.close()
 console.log('Trouble, sheet and long words passed')
}
const inside=(box,width,height)=>assert(box.x>=0&&box.y>=0&&box.x+box.width<=width+.5&&box.y+box.height<=height+.5,JSON.stringify(box))

async function journey(browser,width,scheme){
 const email='reader'+width+'@example.test',first=await open(browser,{width,scheme}),{page,press,go,server,errors,requests}=first
 const height=first.phone?844:900
 await go('/#3:16/notes')
 assert.deepEqual(await page.evaluate(()=>shifts),[],'the account arrives without moving the page')
 assert(!requests.some(r=>/turnstile|\/api\/(saved|notes)/.test(r)),'nothing is asked of a signed-out visitor')
 // Saved before signing in, with the shape older pages wrote for one of them.
 await page.evaluate(()=>localStorage.setItem('jn8.saved.ROM','["8:28","99:1"]'))
 await press('#star')
 assert.deepEqual(await page.evaluate(()=>prefs('saved')),['3:16'])
 await press('#mine')
 const words='ព្រះទ្រង់ស្រឡាញ់មនុស្សលោក\nចងចាំខនេះ'
 await page.fill('#mineText',words)
 await until(()=>page.evaluate(()=>notesIn()['3:16']?.[0]),'the note is kept here')
 assert.equal(await page.locator('#mineState').textContent(),'បានរក្សាទុកលើឧបករណ៍នេះ')
 assert.equal(await page.evaluate(()=>document.activeElement.id),'mineText','saving leaves the focus alone')
 await page.keyboard.press('Escape')
 assert(await page.locator('body.open').count(),'Escape in the note keeps the pane')
 await page.reload();await page.waitForFunction(()=>!document.body.hasAttribute('aria-busy')&&accountKnown)
 assert.equal(await page.inputValue('#mineText'),words,'a note survives a reload and its address')
 assert(await page.locator('.verse.current .num.stored.noted').count())
 assert.equal(await page.locator('.reviewVerse').getAttribute('href'),origin.replace('//app.','//review.')+'/JHN#3:16')
 // Both lists offer sign-in.
 await press('#saved')
 assert.match(await page.locator('.savedWhere').textContent(),/នៅលើឧបករណ៍នេះប៉ុណ្ណោះ/)
 assert.deepEqual(await page.locator('.savedList h3').allTextContents(),['យ៉ូហាន · ១','រ៉ូម · ១'],'every book, the open one first')
 await until(()=>page.locator('.elsewhere').textContent(),'words from another book')
 await press('#dismiss');await press('#settings');await page.waitForTimeout(300)
 inside(await page.locator('#modal').boundingBox(),width,height)
 assert((await page.locator('.accountRow').boundingBox()).height>=44)
 await press('.accountRow');await page.waitForTimeout(450)
 // Each step fits, and the challenge arrives in the room kept for it.
 const dialog=page.locator('dialog.account'),button=page.locator('.account button.primary')
 inside(await dialog.boundingBox(),width,height)
 assert(await dialog.evaluate(n=>n.scrollWidth<=n.clientWidth))
 const spot=(await button.boundingBox()).y
 await press('.account button.primary')
 assert.equal(await page.getAttribute('.account input','aria-invalid'),'true')
 assert.equal((await button.boundingBox()).y,spot,'an error does not move the button')
 await signIn(first,email,{khmer:true,name:'សុខា'})
 assert.equal(await page.evaluate(()=>account.user.name),'សុខា')
 // What was here before signing in reached the account.
 await until(async()=>(await server('/api/saved')).saved.filter(([,,,gone])=>!gone).map(e=>e.slice(0,2).join(' ')).sort().join()==='JHN 3:16,ROM 8:28','earlier verses upload')
 await until(async()=>(await server('/api/notes')).notes[0]?.[2]===words,'the note uploads')
 await press('#saved')
 await until(async()=>/^រក្សាទុកក្នុងគណនី/.test(await page.locator('.savedWhere').textContent()),'the list says so')
 await press('#dismiss');await press('#settings')
 assert.match(await page.locator('.accountPlace').textContent(),/សុខា/)
 assert(await page.locator('.reviewHome').count())
 await press('#dismiss')
 // Coming back signed in moves nothing either.
 await page.reload();await page.waitForFunction(()=>!document.body.hasAttribute('aria-busy')&&account.user)
 await page.waitForTimeout(600)
 assert.deepEqual(await page.evaluate(()=>shifts),[])
 // Changes follow.
 await page.evaluate(()=>go('3:17'));await press('#star')
 await until(async()=>(await server('/api/saved')).saved.some(([b,r,,gone])=>b==='JHN'&&r==='3:17'&&!gone),'a new verse')
 await press('#star')
 await until(async()=>(await server('/api/saved')).saved.some(([b,r,,gone])=>b==='JHN'&&r==='3:17'&&gone),'a removal')
 assert.deepEqual(errors,[])

 // Another device, same person.
 const second=await open(browser,{width:width===390?1280:390}),other=second.page
 await second.go('/#3:16/mine')
 assert.equal(await other.inputValue('#mineText'),'')
 await second.press('.tail .signIn')
 await signIn(second,email)
 await until(async()=>await other.inputValue('#mineText')===words,'the note arrives in an open pane')
 assert(await other.locator('.verse.current .num.stored.noted').count())
 await other.fill('#mineText',words+' ២')
 await until(async()=>(await second.server('/api/notes')).notes[0][2]===words+' ២','an edit from there')
 await second.press('#star')
 await until(async()=>(await second.server('/api/saved')).saved.some(([b,r,,gone])=>r==='3:16'&&gone),'a removal from there')
 // The first device hears of both when it comes back into view.
 await page.evaluate(()=>go('3:16','mine'))
 await page.evaluate(()=>{pulledAt=0;document.dispatchEvent(new Event('visibilitychange'))})
 await until(async()=>await page.inputValue('#mineText')===words+' ២','the edit comes back')
 assert.equal(await page.getAttribute('#star','aria-pressed'),'false')

 // Offline, a change waits here and goes out later.
 await first.context.setOffline(true)
 await press('#star')
 await page.waitForTimeout(1600)
 assert(await page.evaluate(()=>unsent()))
 await first.context.setOffline(false)
 await until(async()=>!(await page.evaluate(()=>unsent())),'the change goes out once online',15000)
 // Words written just before signing out are sent. The person chose to keep
 // this device's copy.
 await page.fill('#mineText','ចុងក្រោយ')
 const mine=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>/^jn8\.(saved|marks|mine|owner|guest)/.test(k)))
 const leave=async n=>{
  await page.evaluate(()=>{account.open()});await press('.accountEnd button:first-child')
  assert.equal(await page.locator('.account form button').count(),2)
  await press('.account form button:nth-of-type('+n+')')
 }
 const shut=()=>page.waitForFunction(()=>!document.querySelector('dialog.account[open]'))
 await leave(2);await shut()
 assert.equal(await page.evaluate(()=>account.user),null)
 assert.equal((await second.server('/api/notes')).notes[0][2],'ចុងក្រោយ')
 assert.equal(await page.inputValue('#mineText'),'ចុងក្រោយ')
 assert.deepEqual(await page.evaluate(()=>[prefs('saved'),prefs('saved.ROM')]),[['3:16'],['8:28']])

 // Someone else signs in here. Nothing kept is sent until they say so.
 const posts=()=>requests.filter(r=>/POST .*\/api\/(saved|notes)/.test(r)).length
 await page.evaluate(()=>go('3:18'));await press('#star')
 let sent=posts()
 await page.evaluate(()=>{account.open()})
 await signIn(first,'other'+width+'@example.test',{asked:true})
 await page.waitForFunction(()=>document.querySelector('dialog.account[open] h2')?.textContent==='ខ និងចំណាំពីមុន')
 await press('.accountClose');await shut()
 await page.evaluate(()=>go('3:19'));await press('#star')
 await page.reload();await page.waitForFunction(()=>!document.body.hasAttribute('aria-busy')&&account.user);await page.waitForTimeout(1500)
 assert.equal(posts(),sent,'an unanswered question sends nothing')
 assert.equal(await page.locator('dialog.account[open]').count(),0,'and is not asked over the page again')
 assert.deepEqual([(await server('/api/saved')).saved,(await server('/api/notes')).notes],[[],[]])
 // Removing keeps only what this person added.
 await press('#saved');await press('.savedWhere .quiet')
 await press('.account form button:nth-of-type(1)');await shut();await press('#dismiss')
 await until(async()=>(await server('/api/saved')).saved.map(e=>e.slice(0,2).join(' ')).join()==='JHN 3:19','only the new verse')
 assert.deepEqual((await server('/api/notes')).notes,[])
 assert.deepEqual(await page.evaluate(()=>[marked.size,noted.size]),[1,0])

 // Signing out and clearing the device. Words the account does not have yet
 // need a second tap.
 await page.evaluate(()=>go('3:19','mine'))
 await page.route('**/api/notes',r=>r.fulfill({status:503,body:''}))
 await page.fill('#mineText','មិនទាន់ផ្ញើ')
 await leave(1)
 await page.locator('.account .accountStatus.bad').waitFor()
 assert.equal(await page.inputValue('#mineText'),'មិនទាន់ផ្ញើ')
 assert(await page.evaluate(()=>account.user),'still signed in')
 await press('.account form button:nth-of-type(1)');await shut()
 await page.unroute('**/api/notes')
 assert.equal(await page.evaluate(()=>account.user),null)
 assert.deepEqual(await mine(),[],'nothing is left on the device')
 assert.equal(await page.inputValue('#mineText'),'')
 assert.deepEqual(await page.evaluate(()=>[marked.size,noted.size]),[0,0])
 await page.waitForTimeout(1500);assert.deepEqual(await mine(),[],'and nothing comes back')

 // A third person may add what the last one left. Both notes on a verse stay.
 await page.evaluate(()=>{account.open()});await signIn(first,'other'+width+'@example.test')
 await until(async()=>await page.evaluate(()=>marked.has('3:19')),'the account returns')
 await page.fill('#mineText','របស់អ្នកទីពីរ')
 await until(async()=>(await server('/api/notes')).notes[0]?.[2]==='របស់អ្នកទីពីរ','a note')
 await leave(2);await shut()
 await press('#saved');assert.equal(await page.locator('.clearHere').count(),1,'they can still be cleared later');await press('#dismiss')
 await page.evaluate(()=>{account.open()});await signIn(first,'third'+width+'@example.test',{asked:true})
 sent=posts();await page.waitForFunction(()=>document.querySelector('dialog.account[open] h2')?.textContent==='ខ និងចំណាំពីមុន')
 await page.waitForTimeout(500);assert.equal(posts(),sent)
 await press('.account form button:nth-of-type(2)');await shut()
 await until(async()=>(await server('/api/notes')).notes[0]?.[2]==='របស់អ្នកទីពីរ','added when asked')
 assert((await server('/api/saved')).saved.some(([b,r,,gone])=>r==='3:19'&&!gone))
 assert.deepEqual(errors.filter(e=>!/ERR_INTERNET_DISCONNECTED|status of 503/.test(e)),[])
 assert.deepEqual(second.errors,[])
 await first.context.close();await second.context.close()
 console.log('Account journey passed',width,scheme)
}

// The keyboard covers half of a phone. The field stays above it.
async function phone(browser,width){
 const it=await open(browser,{width,keyboard:true,motion:'reduce'}),{page,press,go,errors}=it
 await go('/2TH#3:16/mine')
 const bar=await page.evaluate(()=>[...document.querySelectorAll('.station .bar button')].map(n=>n.getBoundingClientRect()).filter(r=>r.width).map(r=>[r.left,r.right,r.width,r.height]))
 for(const [i,[l,r,w,h]] of bar.entries()){
  assert(w>=36&&h>=38&&r<=width,JSON.stringify(bar))
  if(bar[i+1])assert(bar[i+1][0]>=r-.5,JSON.stringify(bar))
 }
 assert(await page.locator('#address b').evaluate(n=>n.getBoundingClientRect().right<=document.querySelector('#star').getBoundingClientRect().left),'the verse number is never cut')
 await press('#mineText');await page.evaluate(()=>type(336))
 const top=844-336
 const field=await page.locator('#mineText').boundingBox()
 assert(field.y>=0&&field.y+80<=top,JSON.stringify(field))
 await page.fill('#mineText',Array(14).fill('ព្រះបន្ទូលនៃព្រះជាម្ចាស់').join('\n'))
 await page.keyboard.type(' ក')
 const pane=await page.locator('#detail').boundingBox()
 assert(pane.y+pane.height<=top+1,'the pane ends at the keyboard '+JSON.stringify(pane))
 if(process.env.SHOTS)await page.screenshot({path:join(process.env.SHOTS,'keyboard-note-'+width+'.png')})
 await page.evaluate(()=>{document.activeElement.blur();type(0)})
 assert.equal(await page.locator('body.typing').count(),0)
 await page.evaluate(()=>{account.open()})
 await press('.account input');await page.evaluate(()=>type(336))
 const email=await page.locator('.account input').boundingBox(),sheet=await page.locator('dialog.account').boundingBox()
 assert(email.y>=sheet.y&&email.y+email.height<=top,JSON.stringify(email))
 assert(sheet.y>=0&&sheet.y+sheet.height<=top+1,JSON.stringify(sheet))
 assert(await page.locator('dialog.account').evaluate(n=>n.scrollWidth<=n.clientWidth))
 assert((await page.locator('.accountChallenge').boundingBox()).width>=300,'room for the challenge')
 if(process.env.SHOTS)await page.screenshot({path:join(process.env.SHOTS,'keyboard-dialog-'+width+'.png')})
 assert.deepEqual(errors,[])
 await it.context.close()
 console.log('Phone keyboard passed',width)
}

// Shortcuts rest while the dialog is open, and focus returns where it was.
async function keyboard(browser){
 const it=await open(browser,{width:1280}),{page,go,errors}=it
 await go('/#3:16/notes')
 await page.focus('#settings');await page.keyboard.press('Enter')
 await page.focus('.accountRow');await page.keyboard.press('Enter')
 await page.locator('dialog.account[open]').waitFor()
 assert.equal(await page.evaluate(()=>document.activeElement.type),'email')
 assert.equal(await page.evaluate(()=>document.querySelector('dialog.account').getAnimations().length),0,'a key press opens at once')
 await page.focus('.accountClose');await page.keyboard.press('g')
 assert.equal(await page.locator('#navigator[open]').count(),0)
 await page.keyboard.press('Escape')
 assert.equal(await page.locator('dialog.account[open]').count(),0)
 assert(await page.locator('body.open').count(),'Escape closes only the dialog')
 assert.equal(await page.evaluate(()=>document.activeElement.id),'settings')
 // A reworded verse is mentioned beside its note.
 await page.evaluate(()=>{keep('mine',{'3:16':['ចាស់',1,'before']});refreshMarks();go('3:16','mine')})
 assert.equal(await page.locator('.reworded').count(),1)
 // Notes are text, whatever they contain.
 await page.evaluate(()=>{keep('mine',{'3:16':['<img src=x onerror=alert(1)>',1,'x']});go('3:16','notes');saved()})
 assert.equal(await page.locator('.noteText').textContent(),'<img src=x onerror=alert(1)>')
 assert.equal(await page.locator('#modal img,#detail img').count(),0)
 assert.deepEqual(errors,[])
 await it.context.close()
 console.log('Account keyboard use passed')
}

// Opened as a file, the page has no account and asks for nothing.
async function offline(browser){
 const page=await browser.newPage({viewport:{width:390,height:780}}),requests=[],errors=[]
 page.on('request',r=>{if(!/^(file|data):/.test(r.url()))requests.push(r.url())});page.on('pageerror',e=>errors.push(e.message))
 await page.goto(pathToFileURL(resolve('bundle/JHN.html')).href+'#3:16/notes')
 await page.waitForFunction(()=>!document.body.hasAttribute('aria-busy'))
 await page.waitForTimeout(400)
 assert.equal(await page.locator('#mine:visible,.reviewVerse,#reviewChapter:visible').count(),0)
 await page.click('#verseMore')
 assert.equal(await page.locator('#verseMenu [role=menuitem]').count(),3)
 await page.keyboard.press('Escape')
 await page.click('#star');assert.deepEqual(await page.evaluate(()=>prefs('saved')),['3:16'])
 await page.click('#settings');assert.equal(await page.locator('.accountSlot:visible').count(),0);await page.click('#dismiss')
 await page.click('#saved');assert.equal(await page.locator('.savedList .result').count(),1)
 assert.equal(await page.locator('.accountSlot:visible').count(),0)
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[])
 await page.close()
 console.log('Offline page passed')
}
;(async()=>{
 await start()
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{
  await copyPassage(browser,1280,'dark');await copyPassage(browser,320,'light')
  await verseActions(browser,1280,'light');await verseActions(browser,320,'dark')
  for(const scheme of ['light','dark'])for(const width of [390,1280])await homepage(browser,width,scheme)
  await offline(browser);await keyboard(browser);await trouble(browser)
  for(const width of [320,390])await phone(browser,width)
  await journey(browser,390,'light');await journey(browser,1280,'dark')
 }finally{await browser.close();server?.kill();if(folder)rmSync(folder,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1;server?.kill()})
