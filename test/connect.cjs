// Local-only OAuth rehearsal with an in-memory database and a simulated
// challenge widget. Intercept all callback navigations before they leave.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {spawn}=require('node:child_process')
const {createHash,randomBytes}=require('node:crypto')
const assert=require('node:assert/strict')
const port=String(30000+Math.floor(Math.random()*4000)),origin='http://localhost:'+port
const demo=process.argv.includes('--reviewer'),password=randomBytes(24).toString('base64url')
let server
async function start(){
 const {hashPassword}=await import('better-auth/crypto')
 const reviewerHash=demo?await hashPassword(password):''
 server=spawn(process.execPath,['dist/http.js'],{env:{...process.env,PORT:port,BIND:'127.0.0.1',
 PUBLIC_ORIGIN:origin,SITE_ORIGIN:'',REVIEW_ORIGIN:'',ACCOUNTS_DB:':memory:',ACCOUNTS_BACKUPS:'',COOKIE_DOMAIN:'',
 AUTH_SECRET:'',TURNSTILE_SITE_KEY:'',TURNSTILE_SECRET_KEY:'',RESEND_API_KEY:'',MAIL_FROM:'',GOOGLE_CLIENT_ID:'',FACEBOOK_CLIENT_ID:'',
 CLOUDFLARE_EMAIL_TOKEN:'',SUPERADMIN_EMAIL:'',MCP_REVIEWER_PASSWORD_HASH:reviewerHash}})
 server.stderr.on('data',part=>log+=part)
}
let log='',browser
const delay=()=>new Promise(r=>setTimeout(r,100))
async function run(){
 await start()
 for(let i=0;i<150&&!log.includes('available on port');i++)await delay()
 const base=origin+'/api/auth/oauth2/',resource=origin+'/mcp',redirect_uri='https://client.example.test/return'
 const app=await fetch(base+'register',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({redirect_uris:[redirect_uri],grant_types:['authorization_code','refresh_token'],token_endpoint_auth_method:'none'})})
 assert.equal(app.status,201)
 const {client_id}=await app.json()
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined})
 for(const width of [360,1280])for(const colorScheme of ['light','dark']){
  const phone=width<500,page=await browser.newPage({viewport:{width,height:phone?780:900},isMobile:phone,hasTouch:phone,colorScheme,reducedMotion:'reduce'})
  page.setDefaultTimeout(6500)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  if(!demo)await page.addInitScript(()=>{window.turnstile={render(box,options){setTimeout(()=>options.callback('test'),50);return 1}}})
  await page.route(redirect_uri+'*',r=>r.fulfill({body:'Done'}))
  for(const path of ['chatgpt','privacy','terms','support']){
   const pageResponse=await page.goto(origin+'/'+path)
   assert.equal(pageResponse.status(),200)
   assert.equal(await page.locator('[aria-current=page]').getAttribute('href'),'/'+path)
   assert.equal(await page.locator('header span').textContent(),'Lectio')
   assert.match(await page.locator('footer').textContent(),/published by Nathan Wells/)
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   if(process.env.CHECK_SHOTS)await page.screenshot({path:process.env.CHECK_SHOTS+'/'+path+'-'+width+'-'+colorScheme+'.png'})
  }
  const code_verifier=randomBytes(32).toString('base64url')
  const code_challenge=createHash('sha256').update(code_verifier).digest('base64url')
  const params=new URLSearchParams({client_id,redirect_uri,response_type:'code',resource,scope:'study:read offline_access',
   state:'check',code_challenge,code_challenge_method:'S256',prompt:'consent'})
  const press=async s=>phone?page.locator(s).tap():page.locator(s).press('Enter')
  if(demo)params.delete('resource')
  const authorize=base+'authorize?'+params
  await page.goto(authorize)
  await page.waitForSelector('#allow:enabled')
  const email='study'+width+colorScheme+'@example.test'
  if(demo){
   await press('#reviewer')
   await page.waitForSelector('form button:enabled')
   await page.evaluate(()=>document.fonts.ready)
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   if(process.env.CHECK_SHOTS)await page.screenshot({path:process.env.CHECK_SHOTS+'/reviewer-'+width+'-'+colorScheme+'.png',fullPage:true})
   await page.fill('#username','reviewer')
   if(colorScheme==='light'){
    await page.fill('#password','incorrect')
    await press('form button')
    await page.waitForSelector('#message:text("Check your username")')
   }
   await page.fill('#password',password)
   await press('form button')
  }else{
   assert.equal(await page.locator('#reviewer').isVisible(),false)
   await press('#allow')
   await page.fill('.account input[type=email]',email)
   await press('.account button.primary')
   await page.waitForSelector('.accountCode')
   const code=()=>log.match(new RegExp('Sign-in code for '+email+' ([0-9]{6})'))?.[1]
   for(let i=0;i<50&&!code();i++)await delay()
   await page.fill('.accountCode',code())
   await page.waitForSelector('.account input[name=name]')
   await press('.account button.primary')
  }
  await page.waitForURL('**/connect/consent?*')
  await page.waitForSelector('#allow:enabled')
  assert.equal(await page.textContent('#status'),demo?'Study demo · Read only':email)
  assert.equal(await page.textContent('#client'),new URL(redirect_uri).origin)
  assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('dark')),colorScheme==='dark')
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  if(process.env.CHECK_SHOTS)await page.screenshot({path:process.env.CHECK_SHOTS+'/consent-'+width+'-'+colorScheme+'.png',fullPage:true})
  await press('#deny')
  await page.waitForURL(redirect_uri+'*')
  assert.equal(new URL(page.url()).searchParams.get('error'),'access_denied')
  await page.goto(authorize)
  await page.waitForSelector('#allow:enabled')
  await press('#allow')
  await page.waitForURL(redirect_uri+'*')
  const result=new URL(page.url()).searchParams
  assert.equal(result.get('state'),'check')
  const response=await fetch(base+'token',{method:'POST',body:new URLSearchParams({grant_type:'authorization_code',client_id,
   redirect_uri,...(demo?{}:{resource}),code_verifier,code:result.get('code')})})
  assert.equal(response.status,200)
  if(width===360&&colorScheme==='light')await (await import('./client.mjs')).exercise(resource,(await response.json()).access_token)
  if(demo&&colorScheme==='dark'){
   await page.goto(origin+'/connect/reviewer')
   await press('section button')
   await page.waitForSelector('form button:enabled')
   await page.fill('#username','reviewer')
   await page.fill('#password',password)
   await press('form button')
   await page.waitForSelector('section:not([hidden])')
   assert.equal(log.includes('Sign-in code for'),false)
   assert.equal(log.includes(password),false)
  }else if(!demo){
   assert.equal((await page.request.get(origin+'/connect/reviewer')).status(),404)
   assert.equal((await page.request.post(origin+'/api/auth/sign-in/reviewer',{headers:{Origin:origin},data:{username:'reviewer',password}})).status(),404)
  }
  assert.deepEqual(errors,[])
  console.log(demo?'Demo':'Email','sign-in, decline and allow passed',width,colorScheme)
  await page.close()
 }
}
run().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{server?.kill();await browser?.close()})
