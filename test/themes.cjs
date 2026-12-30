// Run after npm test. With no URL, exercise the offline pages.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const origin=process.argv[2]
const reader=(origin?origin+'/':pathToFileURL('bundle/JHN.html').href)+'#3:16/read'
const dictionary=origin?origin+'/dictionary':pathToFileURL('bundle/dictionary.html').href
const names=['sky','sunrise','berry','ember','aurora']
const state=page=>page.evaluate(()=>({
 theme:document.documentElement.dataset.theme,
 dark:document.documentElement.classList.contains('dark'),
 paper:getComputedStyle(document.documentElement).getPropertyValue('--paper').trim(),
 bar:document.querySelector('meta[name=theme-color]').content,
 mark:document.querySelector('.brandMark use').getAttribute('href'),
 tab:decodeURIComponent(document.querySelector('link[rel=icon][type="image/svg+xml"]').href).match(/id="tp([a-z]+)t"/)?.[1],
}))
async function expect(page,theme,dark){
 // A pointer or device change can reach the page with the next frame.
 await page.waitForFunction(([theme,dark])=>{
  const root=document.documentElement
  return root.dataset.theme===theme&&root.classList.contains('dark')===dark
 },[theme,dark],{timeout:2000})
 const now=await state(page)
 assert.deepEqual([now.theme,now.dark,now.bar,now.mark,now.tab],[theme,dark,now.paper,'#mark-'+theme,theme])
 return now.paper
}
// Khmer text and headings share one face, modern unless the reader chose otherwise.
async function face(page,name){
 const faces=await page.evaluate(()=>['.passage','h1','.books button','article'].flatMap(q=>{const n=document.querySelector(q);return n&&!(q==='article'&&document.querySelector('.passage'))&&!(q==='h1'&&!document.querySelector('.passage'))?[getComputedStyle(n).fontFamily.split(',')[0]]:[]}))
 assert(faces.length);assert.deepEqual([...new Set(faces)],[name])
}
async function start(browser,width,colorScheme='light'){
 const phone=width<821
 const context=await browser.newContext({viewport:{width,height:phone?780:900},isMobile:phone,hasTouch:phone,colorScheme})
 const page=await context.newPage(),errors=[]
 context.on('weberror',e=>errors.push(e.error().message))
 // The ICO fallback exists only on the server.
 context.on('console',e=>{if(e.type()==='error'&&!e.location().url.startsWith('file:///favicon.ico'))errors.push(e.text().slice(0,160))})
 page.setDefaultTimeout(8000)
 return {context,page,errors}
}
const ready=page=>page.waitForFunction(()=>!document.body.hasAttribute('aria-busy'))
async function choose(browser,width){
 const {context,page,errors}=await start(browser,width)
 await page.goto(reader);await ready(page)
 await expect(page,'sky',false)
 const y=()=>page.locator('.verse.current').evaluate(n=>n.getBoundingClientRect().top)
 const before=await y(),papers=new Set()
 // page.click would scroll the sticky toolbar's pane before pressing.
 const open=await page.locator('#settings').boundingBox()
 assert(open.width>=36&&open.height>=36)
 await page.mouse.click(open.x+open.width/2,open.y+open.height/2)
 await page.waitForTimeout(300)
 const panel=await page.locator('#modal').boundingBox()
 assert(panel.x>=0&&panel.y>=0&&panel.x+panel.width<=width&&panel.y+panel.height<=(width<821?780:900),JSON.stringify(panel))
 assert(width===320||await page.locator('#panel').evaluate(n=>n.scrollHeight<=n.clientHeight),'settings need no scrolling')
 assert(await page.locator('.segments button').evaluateAll(all=>all.every(n=>n.scrollWidth<=n.clientWidth&&n.offsetHeight<50)),'settings labels')
 for(const name of names){
  const button=page.locator('.themes [data-name='+name+']')
  const box=await button.boundingBox()
  assert(box.width>=44&&box.height>=44,name+' '+JSON.stringify(box))
  assert(await button.evaluate(n=>n.scrollWidth<=n.clientWidth),name+' label')
  await button.click()
  await page.waitForFunction(name=>document.querySelector('.themes [data-name='+name+']').getAttribute('aria-pressed')==='true',name)
  assert.equal(await page.locator('.themes [aria-pressed=true]').count(),1)
  for(const [value,dark] of [['true',true],['false',false]]){
   await page.click('.lighting [data-dark='+value+']')
   papers.add(await expect(page,name,dark))
  }
 }
 assert.equal(papers.size,10)
 for(const label of await page.locator('.lighting button').all())assert(await label.evaluate(n=>n.scrollWidth<=n.clientWidth&&n.offsetHeight<50))
 // Keyboard choice keeps focus where it was.
 await page.locator('.themes [data-name=berry]').focus()
 await page.keyboard.press('Enter')
 await expect(page,'berry',false)
 assert.equal(await page.evaluate(()=>document.activeElement.dataset.name),'berry')
 // Text settings change the page behind them in place and keep focus too.
 const size=()=>page.locator('.verse.current .passage').evaluate(n=>parseFloat(getComputedStyle(n).fontSize)),normal=await size()
 const range=page.locator('.size input'),place=await range.boundingBox()
 await range.focus();await page.keyboard.press('ArrowRight')
 assert.equal(await size(),normal+2)
 assert.equal(await page.evaluate(()=>document.activeElement.type),'range')
 await page.locator('.size button').first().click()
 assert.equal(await size(),normal)
 await page.locator('.size button').first().focus()
 for(let i=0;i<5;i++)await page.keyboard.press('Enter')
 assert.equal(await size(),normal-4)
 // One continuous drag passes through every size.
 await page.mouse.move(place.x+14,place.y+place.height/2);await page.mouse.down()
 const sizes=new Set()
 for(let i=0;i<=20;i++){await page.mouse.move(place.x+14+(place.width-28)*i/20,place.y+place.height/2);sizes.add(await size())}
 await page.mouse.up()
 assert.deepEqual([...sizes],Array.from({length:8},(_,i)=>normal-4+2*i))
 await range.focus();await page.keyboard.press('Home');await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight')
 assert.equal(await size(),normal)
 // The modern face is the default. A choice of the book style is remembered.
 await face(page,'K')
 const book=page.locator('.segments button').filter({hasText:'បែបសៀវភៅ'})
 await book.click();await face(page,'N')
 assert.equal(await book.getAttribute('aria-pressed'),'true')
 await page.keyboard.press('Escape')
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 // The draft notice lives in the information panel.
 await page.click('#about')
 assert.match(await page.locator('#panel').textContent(),/សេចក្ដីព្រាងទី៨/)
 await page.keyboard.press('Escape')
 await page.reload();await ready(page)
 await expect(page,'berry',false)
 await face(page,'N')
 // Chrome gives each offline file its own storage, so sharing needs the server.
 if(origin){
  // The dictionary shares the choice, and going back picks up a change there.
  await page.goto(dictionary)
  await expect(page,'berry',false)
  await face(page,'N')
  await page.click('#mode')
  await expect(page,'berry',true)
  await page.goBack();await ready(page)
  await expect(page,'berry',true)
  // An open tab follows another one.
  const other=await context.newPage()
  await other.goto(origin+'/dictionary')
  await page.bringToFront();await page.evaluate(()=>setLighting(false))
  await other.waitForFunction(()=>!document.documentElement.classList.contains('dark'))
 }
 assert.deepEqual(errors,[])
 await context.close()
 console.log('Theme picker passed',width)
}
async function reveal(browser,width){
 const {context,page,errors}=await start(browser,width)
 await page.goto(reader.replace(/\/read$/,'/notes'));await ready(page)
 await page.locator('#settings').click()
 await page.evaluate(()=>{
  const root=document.documentElement,start=document.startViewTransition.bind(document)
  window.reveals=[]
  document.startViewTransition=update=>{
   const result={};window.reveals.push(result)
   const transition=start(update)
   transition.ready.then(()=>{
    const group=root.classList.contains('theme-reveal-palette')?'theme-palette':'root'
    const snapshot=getComputedStyle(root,'::view-transition-new('+group+')')
    result.clip=snapshot.clipPath;result.duration=snapshot.animationDuration
    result.edge=getComputedStyle(root,'::view-transition-group('+group+')').filter
    const old=getComputedStyle(root,'::view-transition-old(root)')
    result.old=old.clipPath;result.closing=old.animationDuration
   },()=>{})
   transition.finished.then(()=>{result.finished=true})
   return transition
  }
 })
 const verse=()=>page.locator('.verse.current').evaluate(n=>n.getBoundingClientRect().top)
 const before=await verse(),target=page.locator('.themes [data-name=sunrise]')
 const box=await target.boundingBox(),x=Math.round(box.x+10),y=Math.round(box.y+12)
 if(width<821)await page.touchscreen.tap(x,y)
 else await page.mouse.click(x,y)
 await page.waitForFunction(()=>window.reveals[0]?.finished)
 const [animation]=await page.evaluate(()=>window.reveals)
 assert.match(animation.clip,new RegExp('^circle\\(.* at '+x+'px '+y+'px\\)$'))
 assert.equal(animation.duration,'0.42s')
 assert.equal(animation.old,'none')
 assert.match(animation.edge,/^drop-shadow\(/)
 await expect(page,'sunrise',false)
 assert.equal(await verse(),before)
 assert(await page.locator('#modal').evaluate(n=>n.open))
 await page.evaluate(()=>{
  // Both choices must survive when the second arrives before the first snapshot.
  for(const selector of ['.themes [data-name=berry]','.lighting [data-dark=true]']){
   document.querySelector(selector).dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1,clientX:50,clientY:50}))
  }
 })
 await page.waitForFunction(()=>window.reveals[1]?.finished)
 await expect(page,'berry',true)
 await target.focus();await page.keyboard.press('Enter')
 await expect(page,'sunrise',true)
 assert.equal(await target.evaluate(n=>n===document.activeElement),true)
 // A change of light closes the old view into the control instead.
 const light=await page.locator('.lighting [data-dark=false]').boundingBox(),lx=Math.round(light.x+10),ly=Math.round(light.y+12)
 if(width<821)await page.touchscreen.tap(lx,ly)
 else await page.mouse.click(lx,ly)
 await page.waitForFunction(()=>window.reveals[2]?.finished)
 const closing=(await page.evaluate(()=>window.reveals))[2]
 assert.match(closing.old,new RegExp('^circle\\([1-9]\\d*px at '+lx+'px '+ly+'px\\)$'))
 assert.deepEqual([closing.clip,closing.closing,closing.edge],['none','0.42s','none'])
 await expect(page,'sunrise',false)
 assert.equal(await page.evaluate(()=>document.documentElement.className.includes('theme-')),false)
 await page.emulateMedia({reducedMotion:'reduce'})
 await page.locator('.lighting [data-dark=true]').click()
 await expect(page,'sunrise',true)
 assert.equal(await page.evaluate(()=>window.reveals.length),3)
 assert.equal(await verse(),before)
 assert.deepEqual(errors,[])
 await context.close()
 console.log('Theme reveal passed',width)
}
async function preferences(browser){
 const {context,page,errors}=await start(browser,390,'dark')
 await page.goto(reader);await ready(page)
 await expect(page,'sky',true)
 // Without a saved choice, follow the device as it changes.
 await page.emulateMedia({colorScheme:'light'})
 await expect(page,'sky',false)
 await page.evaluate(()=>{setTheme('ember');setLighting(true)})
 await expect(page,'ember',true)
 await page.click('#settings');await page.click('.lighting [data-dark=null]')
 await expect(page,'ember',false)
 await page.emulateMedia({colorScheme:'dark'})
 await expect(page,'ember',true)
 // Settings from before color themes keep working. Bad values are ignored.
 for(const [theme,dark,expected] of [[null,'false',['sky',false]],['"nope"','"x"',['sky',true]],['{broken','null',['sky',true]],['["ember"]','1',['sky',true]],['"constructor"','true',['sky',true]]]){
  // The look is also carried in a cookie between the sites. Start each case without it.
  await page.context().clearCookies()
  await page.evaluate(([theme,dark])=>{localStorage.clear();if(theme)localStorage.setItem('jn8.theme',theme);localStorage.setItem('jn8.dark',dark)},[theme,dark])
  await page.reload();await ready(page)
  await expect(page,...expected)
 }
 assert.deepEqual(errors,[])
 await context.close()
 // With storage blocked, a choice still applies until the page closes.
 const blocked=await start(browser,390)
 await blocked.page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError')}}))
 await blocked.page.goto(reader);await ready(blocked.page)
 await blocked.page.click('#settings');await blocked.page.click('.themes [data-name=aurora]')
 await expect(blocked.page,'aurora',false)
 assert.deepEqual(blocked.errors,[])
 await blocked.context.close()
 console.log('Theme preferences passed')
}
// Sample every painted frame of a slow load for the wrong paper or mark.
async function noFlash(browser,path){
 const {context,page,errors}=await start(browser,390,'light')
 await context.addInitScript(()=>{
  localStorage.setItem('jn8.theme','"aurora"');localStorage.setItem('jn8.dark','true')
  window.frames_=[];window.shift=0
  new PerformanceObserver(l=>{for(const e of l.getEntries())window.shift+=e.value}).observe({type:'layout-shift',buffered:true})
  const look=()=>{
   if(document.body){
    const mark=document.querySelector('.brandMark use')
    window.frames_.push(getComputedStyle(document.documentElement).backgroundColor+' '+(mark?.getAttribute('href')??'#mark-aurora'))
   }
   requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
 })
 const session=await context.newCDPSession(page)
 await session.send('Network.enable')
 await session.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:900000,uploadThroughput:200000})
 await page.goto(origin+path,{timeout:30000})
 await page.waitForTimeout(400)
 const {seen,count,shift}=await page.evaluate(()=>({seen:[...new Set(window.frames_)],count:window.frames_.length,shift:window.shift}))
 assert.equal(seen.length,1,JSON.stringify(seen))
 assert.match(seen[0],/#mark-aurora$/)
 assert(shift<.001,'layout shift '+shift)
 assert.deepEqual(errors,[])
 await context.close()
 console.log('No theme flash across',count,'frames',path)
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{
  await Promise.all([320,390,1280].map(width=>choose(browser,width)))
  for(const width of [390,1280])await reveal(browser,width)
  await preferences(browser)
  if(origin)for(const path of ['/#3:16/notes','/dictionary'])await noFlash(browser,path)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
