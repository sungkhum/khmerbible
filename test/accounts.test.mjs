import test from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {sizes} from '../dist/review.js'
import {hashPassword} from 'better-auth/crypto'
import {randomBytes} from 'node:crypto'
const demo={username:'reviewer',password:randomBytes(24).toString('base64url')}
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {request} from 'node:http'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

// Three hosts on one local port, as in production. Requests go to the
// loopback address with the host named in the header, so the test does not
// depend on how this machine resolves *.localhost.
const port=21000+Math.floor(Math.random()*4000)
const host={site:'khmerbible.localhost:'+port,app:'app.khmerbible.localhost:'+port,review:'review.khmerbible.localhost:'+port}
const origin=name=>'http://'+host[name]
const folder=mkdtempSync(join(tmpdir(),'khmerbible-accounts-'))
const codes=new Map()
let server

function call(site,path,{method='GET',body,jar,headers={}}={}){
  return new Promise((resolve,reject)=>{
    const payload=body===undefined?undefined:typeof body==='string'?body:JSON.stringify(body)
    const req=request({host:'127.0.0.1',port,path,method,headers:{
      Host:host[site],
      ...(method==='POST'?{Origin:origin(site),'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload??'')}:{}),
      ...(jar?.size?{Cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')}:{}),...headers}},res=>{
      const parts=[]
      res.on('data',part=>parts.push(part))
      res.on('end',()=>{
        for(const cookie of res.headers['set-cookie']??[]){
          const [pair,...attributes]=cookie.split('; '),[name,...value]=pair.split('=')
          if(jar)attributes.some(a=>/^max-age=0$/i.test(a))?jar.delete(name):jar.set(name,value.join('='))
          res.cookie=cookie
        }
        const text=Buffer.concat(parts).toString()
        let json
        try{json=JSON.parse(text)}catch{}
        resolve({status:res.statusCode,headers:res.headers,text,json,cookie:res.cookie})
      })
    })
    req.on('error',reject)
    req.end(payload)
  })
}
async function signIn(email,site='app'){
  const jar=new Map()
  const sent=await call(site,'/api/auth/email-otp/send-verification-otp',{method:'POST',body:{email,type:'sign-in'},headers:{'x-captcha-response':'test'}})
  assert.equal(sent.status,200,sent.text)
  for(let i=0;i<40&&!codes.has(email);i++)await new Promise(r=>setTimeout(r,50))
  const done=await call(site,'/api/auth/sign-in/email-otp',{method:'POST',body:{email,otp:codes.get(email)},jar})
  assert.equal(done.status,200,done.text)
  codes.delete(email)
  return {jar,cookie:done.cookie}
}

test.before(async()=>{
  server=spawn(process.execPath,['dist/http.js'],{env:{...process.env,PORT:String(port),BIND:'127.0.0.1',
    PUBLIC_ORIGIN:origin('app'),SITE_ORIGIN:origin('site'),REVIEW_ORIGIN:origin('review'),
    MCP_REVIEWER_PASSWORD_HASH:await hashPassword(demo.password),OPENAI_APPS_CHALLENGE:'kb-challenge',ACCOUNTS_DB:join(folder,'accounts.db'),ACCOUNTS_BACKUPS:join(folder,'copies'),SUPERADMIN_EMAIL:'owner@example.test',
    AUTH_SECRET:'',TURNSTILE_SITE_KEY:'',TURNSTILE_SECRET_KEY:'',RESEND_API_KEY:'',MAIL_FROM:'',GOOGLE_CLIENT_ID:'',FACEBOOK_CLIENT_ID:''}})
  let log=''
  server.stderr.on('data',chunk=>{
    log+=chunk
    for(const [,email,code] of log.matchAll(/Sign-in code for (\S+) (\d{6})/g))codes.set(email,code)
    log=log.slice(log.lastIndexOf('\n')+1)
  })
  for(let i=0;i<100;i++){
    try{if((await call('app','/healthz')).status===200)return}catch{}
    await new Promise(r=>setTimeout(r,100))
  }
  throw Error('Server did not start')
})
test.after(()=>{server?.kill();rmSync(folder,{recursive:true,force:true})})

test('each host serves its own site and refuses the others',async()=>{
  assert.match((await call('app','/')).text,/readerShell/)
  const landing=await call('site','/')
  assert.equal(landing.status,200)
  assert.equal(landing.headers['x-robots-tag'],undefined)
  assert.match(landing.headers['content-security-policy'],/script-src 'sha256-[^;]+ https:\/\/challenges\.cloudflare\.com; .*font-src 'self'.*frame-src https:\/\/challenges\.cloudflare\.com/)
  assert.match(landing.text,/jn8\.moved/)
  const plain=html=>html.replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim()
  const lead=landing.text.match(/<div class="lead">([\s\S]*?)<\/div>/)[1]
  assert.equal(plain(lead.match(/<p>([\s\S]*?)<\/p>/)[1]),'ការកែសម្រួលថ្មីនៃព្រះគម្ពីរខ្មែរ បើកឲ្យអាន ចែករំលែក បោះពុម្ព និងកែសម្រួលបន្ត ដោយសេរី។')
  assert.equal(plain(lead.match(/<a href="#why">([\s\S]*?)<\/a>/)[1]),'ដោយសេរី')
  assert.equal(plain(lead.match(/<p lang="en">([\s\S]*?)<\/p>/)[1]),'A new revised translation of the Khmer Bible, free to read, share, print and revise.')
  // Keep the landing examples in step with the published wording of John 1.
  const verse=landing.text.match(/data-scene="verse"[\s\S]*?<blockquote>([\s\S]*?)<\/blockquote>/)
  assert.equal(plain(verse[1]),
    'កាលដើមដំបូងឡើយ មានព្រះបន្ទូល ហើយព្រះបន្ទូលគង់នៅជាមួយព្រះជាម្ចាស់ ហើយព្រះបន្ទូលគឺជាព្រះជាម្ចាស់។')
  const examples=list=>Array.from(list.matchAll(/<\/b>([\s\S]*?)<\/li>/g),m=>plain(m[1]))
  const life='នៅក្នុងព្រះអង្គមានជីវិត ហើយជីវិតនោះគឺជាពន្លឺនៃមនុស្សលោក។'
  assert.deepEqual(examples(landing.text.match(/<ol class="passage">([\s\S]*?)<\/ol>/)[1]),[
    life,
    'ពន្លឺចែងចាំងក្នុងសេចក្ដីងងឹត ហើយសេចក្ដីងងឹតមិនបានយកឈ្នះពន្លឺឡើយ។',
    'មានបុរសម្នាក់ដែលព្រះជាម្ចាស់បានចាត់ឲ្យមក។ លោកឈ្មោះយ៉ូហាន។',
    'លោកបានមកជាសាក្សី ដើម្បីធ្វើបន្ទាល់អំពីពន្លឺ ឲ្យមនុស្សគ្រប់គ្នាជឿតាមរយៈលោក។',
  ])
  assert.deepEqual(examples(landing.text.match(/<ul class="hits">([\s\S]*?)<\/ul>/)[1]),[
    'ព្រះអង្គពេញដោយព្រះគុណ និងសេចក្ដីពិត។',
    'រីឯព្រះគុណ និងសេចក្ដីពិតបានមកតាមរយៈព្រះយេស៊ូវគ្រីស្ទ។',
  ])
  assert.equal(plain(landing.text.match(/data-scene="keep"[\s\S]*?<p class="big">([\s\S]*?)<\/p>/)[1]),life)
  // Links shared before the move still find their book.
  // A forwarding page keeps the link preview and carries saved verses along.
  const moved=await call('site','/rom')
  assert.equal(moved.status,200)
  assert.match(moved.text,/<meta property="og:title" content="[^"]*Romans/)
  assert(moved.text.includes('const app="'+origin('app')+'"')&&moved.text.includes('to="/ROM"+verse'))
  assert(moved.text.includes('url='+origin('app')+'/ROM"'))
  assert.match(moved.headers['content-security-policy'],/script-src 'sha256-[^ ;]+';/)
  assert((await call('site','/dictionary')).text.includes('to="/dictionary"+verse'))
  assert.match((await call('app','/import')).text,/dictionary\)\?\(\?:#/)
  assert.equal((await call('site','/verses.json')).status,404)
  // A wrong address explains itself and runs nothing.
  const lost=await call('site','/nowhere')
  assert.equal(lost.status,404)
  assert.match(lost.text,/រកមិនឃើញទំព័រនេះទេ/)
  assert.doesNotMatch(lost.headers['content-security-policy'],/script-src/)
  for(const path of ['/','/JHN','/mine','/queue','/people','/guide']){
    const page=await call('review',path)
    assert.equal(page.status,200,path)
    assert.equal(page.headers['x-robots-tag'],'noindex, noarchive')
  }
  assert.equal((await call('review','/XYZ')).status,404)
  assert.match((await call('review','/XYZ')).text,/href="\/"/)
  assert.equal((await call('review','/mcp',{method:'POST',body:{}})).status,405)
  assert.match((await call('site','/robots.txt')).text,/Allow: \/\$/)
  assert.match((await call('review','/robots.txt')).text,/^User-agent: \*\nDisallow: \/\n$/)
  assert.equal((await call('app','/',{headers:{Host:'evil.example'}})).status,403)
  const font=(landing.text.match(/\/fonts\/kantumruy-pro\.woff2\?v=[0-9a-f]{12}/)||[])[0]
  assert(font)
  assert.match((await call('site',font)).headers['cache-control'],/immutable/)
  assert.match((await call('app','/import')).text,/jn8\\\.saved/)
})

test('the account of how the translation is made has its own page',async()=>{
  const address='/how-we-translate',page=await call('site',address)
  assert.equal(page.status,200)
  assert.equal(page.headers['x-robots-tag'],undefined)
  assert.equal(page.headers['cache-control'],'public, max-age=120, no-transform')
  assert(page.text.includes('<title lang="en">How we translate the Khmer Bible · '))
  assert(page.text.includes('<link rel="canonical" href="'+origin('site')+address+'">\n<meta property="og:url" content="'+origin('site')+address+'">'))
  assert(page.text.includes('<meta property="og:image" content="'+origin('site')+'/share/khmer-bible.jpg?v='))
  // It has no sign-in, so nothing but its own scripts may run.
  assert.match(page.headers['content-security-policy'],/script-src( 'sha256-[^ ;]+')+; /)
  assert.doesNotMatch(page.text,/\/\*[A-Z]+\*\/|<!--[A-Z-]+-->/)
  // Every place in the contents exists, once.
  const places=[...page.text.matchAll(/<li><a href="#([a-z-]+)">/g)].map(m=>m[1])
  assert.equal(places.length,9)
  for(const id of places)assert.equal(page.text.split(' id="'+id+'"').length,2,id)
  // Phones restack the tables, so each part names its role.
  assert.equal(page.text.match(/<table role="table"/g).length,3)
  assert.doesNotMatch(page.text,/<(?:thead|tbody|tr|td)>/)
  // The landing page leads here. The other sites do not hold a copy.
  // It is linked where the reason for the revision is given, and in the footer.
  const front=(await call('site','/')).text,reason=front.slice(front.indexOf(' id="why"'),front.indexOf(' id="read"'))
  for(const part of [reason,front.slice(front.indexOf('<footer'))])assert.equal(part.split('<a href="'+address+'">').length,2)
  assert.match((await call('site','/robots.txt')).text,/Allow: \/how-we-translate\$\n/)
  for(const other of ['app','review'])assert.equal((await call(other,address)).status,404)
})

test('pages travel packed and a returning browser downloads nothing',async()=>{
  const {brotliDecompressSync,gunzipSync}=await import('node:zlib')
  const raw=(site,path,headers)=>new Promise((resolve,reject)=>request({host:'127.0.0.1',port,path,headers:{Host:host[site],...headers}},res=>{
    const parts=[];res.on('data',part=>parts.push(part));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(parts)}))}).on('error',reject).end())
  for(const [site,path] of [['app','/RUT'],['site','/'],['site','/how-we-translate'],['review','/'],['app','/verses.json']]){
    const plain=await raw(site,path,{})
    assert.equal(plain.headers['content-encoding'],undefined)
    const br=await raw(site,path,{'Accept-Encoding':'gzip, deflate, br, zstd'})
    assert.equal(br.headers['content-encoding'],'br',path)
    assert.equal(br.headers.vary,'Accept-Encoding')
    assert(br.body.length<plain.body.length/2)
    assert(brotliDecompressSync(br.body).equals(plain.body))
    const gzip=await raw(site,path,{'Accept-Encoding':'gzip, br;q=0'})
    assert.equal(gzip.headers['content-encoding'],'gzip')
    assert(gunzipSync(gzip.body).equals(plain.body))
    // The tag names the content, whichever way it was packed.
    assert.match(br.headers.etag,/^(W\/)?"[0-9a-f]{16}"$/)
    assert.equal(gzip.headers.etag,br.headers.etag)
    const again=await raw(site,path,{'Accept-Encoding':'br','If-None-Match':'"other", '+br.headers.etag})
    assert.equal(again.status,304)
    assert.equal(again.body.length,0)
    assert.equal(again.headers.etag,br.headers.etag)
    assert.equal((await raw(site,path,{'If-None-Match':'"0000000000000000"'})).status,200)
  }
  // A missing page is never answered as unchanged.
  assert.equal((await raw('site','/nowhere',{'If-None-Match':'*'})).status,404)
})

test('a checked copy of the database is taken at startup',async()=>{
  const {readdirSync}=await import('node:fs'),{DatabaseSync}=await import('node:sqlite')
  const files=readdirSync(join(folder,'copies'))
  assert.equal(files.length,1)
  assert.match(files[0],/^accounts-\d{4}-\d\d-\d\d-\d\d\.db$/)
  const made=new DatabaseSync(join(folder,'copies',files[0]),{readOnly:true})
  assert.equal(made.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
  made.close()
})

test('sign-in needs the challenge, this site as origin and the mailed code',async()=>{
  const body={email:'reader@example.test',type:'sign-in'}
  const path='/api/auth/email-otp/send-verification-otp'
  assert.equal((await call('app',path,{method:'POST',body})).json.code,'MISSING_RESPONSE')
  assert.equal((await call('app',path,{method:'POST',body,headers:{'x-captcha-response':'t',Origin:'https://untrusted.example'}})).status,403)
  assert.equal((await call('app',path,{method:'POST',body,headers:{'x-captcha-response':'t',Origin:origin('review')}})).status,403)
  const wrong=await call('app','/api/auth/sign-in/email-otp',{method:'POST',body:{email:'reader@example.test',otp:'000000'}})
  assert.notEqual(wrong.status,200)
  assert.deepEqual((await call('app','/api/me')).json.user,null)
  // Only the routes the pages use are reachable. Nothing else sends mail or changes an account.
  for(const route of ['/email-otp/request-password-reset','/forget-password/email-otp','/email-otp/reset-password','/request-password-reset','/change-email','/admin/remove-user','/admin/create-user','/admin/impersonate-user','/sign-up/email'])
    assert.equal((await call('app','/api/auth'+route,{method:'POST',body:{email:'reader@example.test'},headers:{'x-captcha-response':'t'}})).status,404,route)
  for(const route of ['/get-session','/list-sessions','/admin/get-user?id=x','/ok'])assert.equal((await call('app','/api/auth'+route)).status,404,route)
  // The code always signs in. It cannot be asked for another purpose.
  assert.equal((await call('app',path,{method:'POST',body:{email:'purpose@example.test',type:'forget-password'},headers:{'x-captcha-response':'t'}})).status,200)
  // Passwords are not offered, so there is none to guess.
  assert.notEqual((await call('app','/api/auth/sign-up/email',{method:'POST',body:{email:'x@example.test',password:'correct horse battery',name:'x'},headers:{'x-captcha-response':'t'}})).status,200)
})

test('one sign-in covers the three sites and carries the right role',async()=>{
  const {jar,cookie}=await signIn('reader@example.test')
  assert.match(cookie,/^kb\.session_token=.*Domain=khmerbible\.localhost.*HttpOnly.*SameSite=Lax/i)
  for(const site of ['app','review','site']){
    const {json}=await call(site,'/api/me',{jar})
    assert.equal(json.user.email,'reader@example.test')
    assert.equal(json.user.role,'user')
    assert.equal(json.user.approve,false)
    assert.deepEqual(json.sites,{reader:origin('app'),site:origin('site'),review:origin('review')})
  }
  // The role is set by the server, never by the person signing up.
  assert.notEqual((await call('app','/api/auth/admin/set-role',{method:'POST',body:{userId:'x',role:'superadmin'},jar})).status,200)
  assert.equal((await call('app','/api/auth/update-user',{method:'POST',body:{name:'សុខា',role:'superadmin'},jar})).status===200&&(await call('app','/api/me',{jar})).json.user.role==='superadmin',false)
  await call('app','/api/auth/sign-out',{method:'POST',body:{},jar})
  assert.deepEqual((await call('review','/api/me',{jar})).json.user,null)
})

test('saved verses and notes merge by time and stay private',async()=>{
  const {jar}=await signIn('saver@example.test')
  const first=await call('app','/api/saved',{method:'POST',jar,body:{changes:[['JHN','3:16',1000,0],['RUT','1:16',1000,0]]}})
  assert.deepEqual(first.json.saved.sort(),[['JHN','3:16',1000,0],['RUT','1:16',1000,0]])
  // An older change from a second device loses. A newer removal wins and is remembered.
  const second=await call('app','/api/saved',{method:'POST',jar,body:{changes:[['JHN','3:16',500,1],['RUT','1:16',2000,1]]}})
  assert.deepEqual(second.json.saved.sort(),[['JHN','3:16',1000,0],['RUT','1:16',2000,1]])
  // A place this edition does not have is skipped without losing the rest.
  const mixed=await call('app','/api/saved',{method:'POST',jar,body:{changes:[['JHN','99:1',1,0],['XXX','1:1',1,0],['MAT','1:1',3000,0]]}})
  assert.deepEqual(mixed.json.saved.sort(),[['JHN','3:16',1000,0],['MAT','1:1',3000,0],['RUT','1:16',2000,1]])
  const note=await call('app','/api/notes',{method:'POST',jar,body:{book:'JHN',ref:'3:16',body:'ចំណាំរបស់ខ្ញុំ',at:1000}})
  assert.equal(note.json.note[2],'ចំណាំរបស់ខ្ញុំ')
  assert.match(note.json.note[3],/^[0-9a-f]{64}$/)
  // An offline note keeps the wording it was written beside, and a removed note leaves a marker.
  const earlier=await call('app','/api/notes',{method:'POST',jar,body:{book:'RUT',ref:'1:16',body:'ពីមុន',at:1500,hash:'a'.repeat(64)}})
  assert.equal(earlier.json.note[3],'a'.repeat(64))
  assert.equal((await call('app','/api/notes',{method:'POST',jar,body:{book:'RUT',ref:'1:16',body:'',at:1600}})).json.note[2],'')
  assert.equal((await call('app','/api/notes',{method:'POST',jar,body:{book:'JHN',ref:'3:16',body:'x'.repeat(5001),at:2000}})).status,400)
  assert.equal((await call('app','/api/notes',{jar})).json.notes.length,2)
  assert.equal((await call('app','/api/saved')).status,401)
  assert.equal((await call('app','/api/notes')).status,401)
  const other=await signIn('other@example.test')
  assert.deepEqual((await call('app','/api/saved',{jar:other.jar})).json.saved,[])
  assert.deepEqual((await call('app','/api/notes',{jar:other.jar})).json.notes,[])
  // Another site cannot write with a visitor's cookie.
  assert.equal((await call('app','/api/saved',{method:'POST',jar,body:{changes:[]},headers:{Origin:'https://untrusted.example'}})).status,403)
  assert.equal((await call('app','/api/saved',{method:'POST',jar,body:{changes:[]},headers:{'Content-Type':'text/plain'}})).status,415)
  // Deleting the account takes its saved verses and notes with it.
  assert.equal((await call('app','/api/auth/delete-user',{method:'POST',jar,body:{}})).status,200)
  assert.deepEqual((await call('app','/api/me',{jar})).json.user,null)
  const back=await signIn('saver@example.test')
  assert.deepEqual((await call('app','/api/saved',{jar:back.jar})).json.saved,[])
  assert.deepEqual((await call('app','/api/notes',{jar:back.jar})).json.notes,[])
})

test('anyone signed in can respond, and only an editor decides',async()=>{
  const passage=(await call('review','/api/review/passage?book=JHN&chapter=3')).json
  const verse=passage.passage.verses[15]
  assert.equal(verse.ref,'3:16')
  assert.equal(passage.mine,undefined)
  assert(verse.km&&verse.base&&verse.words.length&&verse.words[0].length===6&&verse.note.km)
  assert.equal((await call('review','/api/review/passage?book=JHN&chapter=22')).status,404)
  const place={book:'JHN',ref:'3:16',hash:verse.hash}
  const send=(jar,body)=>call('review','/api/review/feedback',{method:'POST',jar,body:{...place,...body}})
  assert.equal((await send(undefined,{kind:'ok'})).status,401)

  const reader=await signIn('reader@example.test','review')
  const ok=await send(reader.jar,{kind:'ok'})
  assert.equal(ok.status,201)
  // Tapping twice is the same response.
  assert.equal((await send(reader.jar,{kind:'ok'})).json.feedback.id,ok.json.feedback.id)
  assert.equal((await send(reader.jar,{kind:'ok',hash:'0'.repeat(64)})).status,409)
  assert.equal((await send(reader.jar,{kind:'issue'})).status,400)
  assert.equal((await send(reader.jar,{kind:'issue',category:'meaning'})).status,400)
  assert.equal((await send(reader.jar,{kind:'issue',category:'spelling'})).status,201)
  assert.equal((await send(reader.jar,{kind:'suggestion',proposal:verse.km})).status,400)
  assert.equal((await send(reader.jar,{kind:'suggestion',proposal:'ថ្មី',start:5,end:2})).status,400)
  const proposal=verse.km.replace('យ៉ាងខ្លាំង','ខ្លាំងណាស់')
  const suggestion=await send(reader.jar,{kind:'suggestion',category:'unnatural',proposal,comment:'ស្ដាប់ទៅធម្មជាតិជាង',start:0,end:5})
  assert.equal(suggestion.status,201)
  const id=suggestion.json.feedback.id
  // Wording that only looks different is no suggestion, unless spacing is the point.
  const unseen=verse.km.replace(' ','\u200b ')
  assert.notEqual(unseen,verse.km)
  assert.equal((await send(reader.jar,{kind:'suggestion',category:'unnatural',proposal:unseen})).status,400)
  assert.equal((await send(reader.jar,{kind:'suggestion',proposal:'\u200b\u200c \ufeff'})).status,400)
  const mine=(await call('review','/api/review/passage?book=JHN&chapter=3',{jar:reader.jar})).json
  // Reporting a problem replaced the earlier "reads well".
  assert.deepEqual(mine.mine.map(f=>f.kind).sort(),['issue','suggestion'])
  const friend=await signIn('friend@example.test','review')
  assert.equal((await send(friend.jar,{kind:'ok'})).status,201)
  assert.equal(mine.all,undefined)

  // A reader can do none of an editor's work.
  assert.equal((await call('review','/api/review/queue',{jar:reader.jar})).status,403)
  assert.equal((await call('review','/api/review/export',{jar:reader.jar})).status,403)
  assert.equal((await call('review','/api/review/decide',{method:'POST',jar:reader.jar,body:{id,status:'accepted'}})).status,403)
  assert.equal((await call('review','/api/review/signoff',{method:'POST',jar:reader.jar,body:{...place,role:'khmer',on:true}})).status,403)
  assert.equal((await call('review','/api/review/queue')).status,401)

  // The owner's address was reserved at startup. Signing in with it is the only way to hold the role.
  const owner=await signIn('owner@example.test','review')
  const me=(await call('review','/api/me',{jar:owner.jar})).json.user
  assert.equal(me.role,'superadmin')
  assert(me.approve&&me.admin)
  const people=(await call('review','/api/auth/admin/list-users?limit=100',{jar:owner.jar})).json.users
  const editorEmail='editor@example.test'
  const editor=await signIn(editorEmail,'review')
  const editorId=(await call('review','/api/me',{jar:editor.jar})).json.user.id
  assert(people.some(p=>p.email==='reader@example.test'))
  assert.equal((await call('review','/api/review/queue',{jar:editor.jar})).status,403)
  assert.equal((await call('review','/api/auth/admin/set-role',{method:'POST',jar:owner.jar,body:{userId:editorId,role:'editor'}})).status,200)
  // The owner's role is set by the server's configuration alone.
  assert.equal((await call('review','/api/auth/admin/set-role',{method:'POST',jar:owner.jar,body:{userId:editorId,role:'superadmin'}})).status,400)
  assert.equal((await call('review','/api/auth/admin/set-role',{method:'POST',jar:owner.jar,body:{userId:me.id,role:'user'}})).status,403)
  assert.equal((await call('review','/api/auth/admin/ban-user',{method:'POST',jar:owner.jar,body:{userId:me.id}})).status,403)
  assert.equal((await call('review','/api/me',{jar:owner.jar})).json.user.role,'superadmin')
  // An editor cannot promote anyone.
  assert.notEqual((await call('review','/api/auth/admin/set-role',{method:'POST',jar:editor.jar,body:{userId:editorId,role:'superadmin'}})).status,200)
  assert.notEqual((await call('review','/api/auth/admin/list-users?limit=10',{jar:editor.jar})).status,200)

  const queue=(await call('review','/api/review/queue',{jar:editor.jar})).json
  assert.equal(queue.items.length,2)
  assert.equal(queue.more,false)
  assert.deepEqual(queue.counts,{open:2})
  assert.deepEqual((await call('review','/api/review/queue?category=spelling',{jar:editor.jar})).json.counts,{open:1})
  assert.deepEqual((await call('review','/api/review/queue?book=GEN',{jar:editor.jar})).json.counts,{})
  assert.equal((await call('review','/api/review/queue?offset=1',{jar:editor.jar})).json.items.length,1)
  const item=queue.items.find(i=>i.id===id)
  assert.equal(item.readsWell,1)
  assert.equal(item.duplicateOf,null)
  assert.equal(item.author.id.length,8)
  assert.equal(JSON.stringify(queue).includes('reader@example.test'),false)
  const decide=body=>call('review','/api/review/decide',{method:'POST',jar:editor.jar,body:{id,...body}})
  assert.equal((await decide({status:'declined'})).status,400)
  assert.equal((await decide({status:'changed'})).status,400)
  const final=verse.km.replace('យ៉ាងខ្លាំង','ជាខ្លាំង')
  assert.equal((await decide({status:'changed',final:verse.km,reason:'x'})).status,400)
  assert.equal((await decide({status:'changed',final,reason:'កែបន្តិច',was:'open'})).json.feedback.final,final)
  // A second editor acting on an old view is told, and nothing changes.
  assert.equal((await decide({status:'declined',reason:'ទេ',was:'open'})).json.error,'decided')
  const decided=(await call('review','/api/review/queue?status=changed',{jar:editor.jar})).json
  assert.equal(decided.items[0].decidedBy,editorId.slice(0,8))
  assert.deepEqual(decided.counts,{open:1,changed:1})
  // The author sees the outcome and can no longer withdraw it.
  const outcome=(await call('review','/api/review/mine',{jar:reader.jar})).json.feedback.find(f=>f.id===id)
  assert.equal(outcome.status,'changed')
  assert.equal(outcome.reason,'កែបន្តិច')
  assert.equal((await call('review','/api/review/withdraw',{method:'POST',jar:reader.jar,body:{id}})).status,409)
  // Nobody approves their own proposal.
  const own=await send(editor.jar,{kind:'suggestion',proposal:'សំណើរបស់ខ្ញុំ'})
  assert.equal((await call('review','/api/review/decide',{method:'POST',jar:editor.jar,body:{id:own.json.feedback.id,status:'accepted'}})).status,403)
  assert.equal((await call('review','/api/review/withdraw',{method:'POST',jar:editor.jar,body:{id:own.json.feedback.id}})).status,200)

  // Approval of a verse takes both checks from two people.
  const sign=(jar,role)=>call('review','/api/review/signoff',{method:'POST',jar,body:{...place,role,on:true}})
  const count=async jar=>(await call('review','/api/review/progress',{jar})).json.books.JHN
  assert.equal((await sign(editor.jar,'khmer')).status,200)
  assert.equal((await sign(editor.jar,'source')).status,200)
  assert.equal((await count(editor.jar)).approved,0)
  assert.equal((await sign(owner.jar,'source')).status,200)
  const book=await count(editor.jar)
  assert.equal(book.approved,1)
  assert.equal(book.read,1)
  assert.deepEqual(book.chapters[2],[36,1,0,1,1])
  const anonymous=(await call('review','/api/review/progress')).json.books.JHN
  assert.equal(anonymous.open,undefined)
  assert.deepEqual(anonymous.chapters[2],[36,1,0,1])

  const exported=(await call('review','/api/review/export',{jar:editor.jar})).json.changes
  assert.equal(exported.length,1)
  assert.deepEqual([exported[0].verse,exported[0].before,exported[0].after,exported[0].stale],['ed8.JHN.3.16',verse.km,final,false])
  assert.deepEqual(exported[0].events.map(e=>e.action),['submit','decide'])
  assert.equal(JSON.stringify(exported).includes('@'),false)

  // A check and a decision stand after the editor steps down.
  assert.equal((await call('review','/api/auth/admin/set-role',{method:'POST',jar:owner.jar,body:{userId:editorId,role:'user'}})).status,200)
  assert.equal((await count(owner.jar)).approved,1)
  const seen=(await call('review','/api/review/passage?book=JHN&chapter=3',{jar:owner.jar})).json
  assert.deepEqual(seen.signoffs.map(s=>[s.role,s.mine]).sort(),[['khmer',false],['source',false],['source',true]])
  assert.equal(seen.all.find(f=>f.id===id).decidedBy,editorId.slice(0,8))

  // A banned account loses access at once.
  const readerId=people.find(p=>p.email==='reader@example.test').id
  assert.equal((await call('review','/api/auth/admin/ban-user',{method:'POST',jar:owner.jar,body:{userId:readerId}})).status,200)
  assert.equal((await send(reader.jar,{kind:'ok'})).status,401)
})

// The level of each verse as the page reads it: 1 reviewed by a reader, 2 by an
// editor, 3 waiting for a decision, plus 4 for this person's own answer.
function levels({reviewed}){
  const found=new Map()
  for(const [code,text] of Object.entries(reviewed)){
    let i=0
    sizes.get(code).forEach((size,c)=>{for(let v=1;v<=size;v++,i++){
      const letter='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.indexOf(text[i>>1]),level=i%2?letter>>3:letter&7
      if(level)found.set(code+' '+(c+1)+':'+v,level)
    }})
  }
  return found
}
test('flagged verses come first, and each reviewer keeps their own place',async()=>{
  const {flags,flagKinds}=(await call('review','/api/review/catalog')).json
  const page=await call('review','/first')
  assert.equal(page.status,200)
  assert(page.text.includes('"flags":'+JSON.stringify(flags)))
  assert(!(await call('site','/')).text.includes('"flags":'))
  assert.equal((await call('app','/first')).status,404)

  const answered=async jar=>[...levels((await call('review','/api/review/progress',{jar})).json)].filter(([,level])=>level>3).map(([key])=>key)
  const verses=(await call('review','/api/review/passage?book=JHN&chapter=1')).json.passage.verses
  const send=(jar,ref,body)=>call('review','/api/review/feedback',{method:'POST',jar,body:{book:'JHN',ref,hash:verses.find(v=>v.ref===ref).hash,...body}})
  // Visitors have no answers of their own. Someone new has none yet.
  assert.deepEqual(await answered(),[])
  const one=await signIn('first@example.test','review'),two=await signIn('second@example.test','review')
  assert.deepEqual(await answered(one.jar),[])
  assert(flags.JHN['1:14'].includes(flagKinds.meaning)&&!flags.JHN['1:2'])
  const ok=await send(one.jar,'1:14',{kind:'ok'})
  assert.equal((await send(one.jar,'1:2',{kind:'issue',category:'unclear'})).status,201)
  assert.deepEqual(await answered(one.jar),['JHN 1:2','JHN 1:14'])
  assert.deepEqual(await answered(two.jar),[])
  assert.equal((await call('review','/api/review/withdraw',{method:'POST',jar:one.jar,body:{id:ok.json.feedback.id}})).status,200)
  assert.deepEqual(await answered(one.jar),['JHN 1:2'])
  assert.equal((await send(one.jar,'1:14',{kind:'issue',category:'unclear'})).status,201)

  // Editors can narrow the queue to them. Counts follow the same filter.
  const owner=await signIn('owner@example.test','review')
  const queue=async query=>(await call('review','/api/review/queue?book=JHN&category=unclear'+query,{jar:owner.jar})).json
  const all=await queue(''),first=await queue('&flagged=1')
  assert.deepEqual(all.items.map(f=>[f.ref,f.flagged]).sort(),[['1:14',true],['1:2',false]])
  assert.deepEqual(first.items.map(f=>f.ref),['1:14'])
  assert.deepEqual([all.counts,first.counts],[{open:2},{open:1}])
  assert.equal((await call('review','/api/review/queue?flagged=1',{jar:one.jar})).status,403)
  assert.deepEqual(await answered(owner.jar),[])
})

test('coverage leads each person past what others at their level have reviewed',async()=>{
  const post=(jar,path,body)=>call('review','/api/review/'+path,{method:'POST',jar,body})
  const passage=(await call('review','/api/review/passage?book=RUT&chapter=1')).json.passage.verses
  const send=async(jar,v,body)=>{const r=await post(jar,'feedback',{book:'RUT',ref:'1:'+v,hash:passage[v-1].hash,...body});assert(r.status<202,r.text);return r.json.feedback}
  const progress=async jar=>(await call('review','/api/review/progress',{jar})).json
  const level=async(jar,v)=>levels(await progress(jar)).get('RUT 1:'+v)??0
  // An empty decision by the owner has the shared count made again at once.
  const owner=await signIn('owner@example.test','review'),fresh=()=>post(owner.jar,'signoff',{book:'REV',ref:'22:21',hash:end.hash,role:'khmer',on:false})
  const end=(await call('review','/api/review/passage?book=REV&chapter=22')).json.passage.verses.at(-1)
  const seen=async v=>{await fresh();return Promise.all([undefined,two.jar,owner.jar].map(jar=>level(jar,v)))}
  const one=await signIn('cover1@example.test','review'),two=await signIn('cover2@example.test','review'),three=await signIn('cover3@example.test','review')

  // One reader's answer covers the verse for readers, not for editors.
  await send(one.jar,1,{kind:'ok'})
  assert.deepEqual(await seen(1),[1,1,1])
  assert.equal(await level(one.jar,1),5)
  // Everyone else is told the chapter is taken, and never by whom.
  assert((await progress(two.jar)).busy.includes('RUT 1'))
  assert(!(await progress(one.jar)).busy.includes('RUT 1'))
  assert(!(await progress(owner.jar)).busy.includes('RUT 1'))
  assert.equal((await progress()).busy,undefined)
  const shared=JSON.stringify([await progress(two.jar),await progress()])
  const oneId=(await call('review','/api/me',{jar:one.jar})).json.user.id
  assert(!shared.includes(oneId.slice(0,8))&&!shared.includes('cover1'))
  // Any verse stays open to anyone.
  await send(two.jar,1,{kind:'ok'})

  // A problem covers the verse for readers and waits for editors.
  const problem=await send(one.jar,2,{kind:'issue',category:'unclear'})
  assert.deepEqual(await seen(2),[1,1,3])
  // Reading well does not finish it while the problem is undecided.
  await send(owner.jar,2,{kind:'ok'})
  assert.deepEqual(await seen(2),[1,1,7])
  assert.equal((await post(owner.jar,'decide',{id:problem.id,status:'declined',reason:'ទេ'})).status,200)
  assert.deepEqual(await seen(2),[2,2,6])
  // A later problem opens it again.
  await send(two.jar,2,{kind:'issue',category:'unclear'})
  assert.deepEqual(await seen(2),[1,5,7])

  // Deciding every response is an editor's review by itself.
  const other=await send(one.jar,3,{kind:'suggestion',proposal:'សាកល្បង'})
  await post(owner.jar,'decide',{id:other.id,status:'accepted'})
  assert.deepEqual(await seen(3),[2,2,2])
  // So is an editor's own answer or signature with nobody before them.
  await send(owner.jar,4,{kind:'ok'})
  assert.deepEqual(await seen(4),[2,2,6])
  await post(owner.jar,'signoff',{book:'RUT',ref:'1:5',hash:passage[4].hash,role:'khmer',on:true})
  assert.deepEqual(await seen(5),[2,2,2])
  // An editor's own suggestion waits for a colleague, not for them.
  await send(owner.jar,6,{kind:'suggestion',proposal:'សាកល្បង'})
  assert.deepEqual(await seen(6),[1,1,5])

  // Taking an answer back uncovers the verse for everyone at once.
  const back=await send(one.jar,7,{kind:'ok'})
  assert.equal((await seen(7))[0],1)
  await post(one.jar,'withdraw',{id:back.id})
  assert.equal(await level(undefined,7),0)

  // What someone answered as a reader does not become an editor's review.
  await send(three.jar,8,{kind:'ok'})
  const id=(await call('review','/api/me',{jar:three.jar})).json.user.id,admin=(route,body)=>call('review','/api/auth/admin/'+route,{method:'POST',jar:owner.jar,body:{userId:id,...body}})
  assert.equal((await admin('set-role',{role:'editor'})).status,200)
  assert.deepEqual(await seen(8),[1,1,1])
  assert.equal(await level(three.jar,8),1)
  await send(three.jar,8,{kind:'ok'})
  assert.equal(await level(three.jar,8),6)
  assert.deepEqual(await seen(8),[2,2,2])
  assert.equal((await call('review','/api/review/passage?book=RUT&chapter=1',{jar:three.jar})).json.mine.length,1)
  // Stepping down leaves an editor's answers, signatures and decisions as
  // editor's reviews. What they answer afterwards is a reader's.
  await send(three.jar,9,{kind:'ok'})
  await post(three.jar,'signoff',{book:'RUT',ref:'1:10',hash:passage[9].hash,role:'khmer',on:true})
  const last=await send(two.jar,11,{kind:'issue',category:'unclear'})
  assert.equal((await post(three.jar,'decide',{id:last.id,status:'declined',reason:'ទេ'})).status,200)
  const kept=async()=>{assert.equal((await fresh()).status,200);const now=levels(await progress());return [8,9,10,11,12].map(v=>now.get('RUT 1:'+v)??0)}
  assert.deepEqual(await kept(),[2,2,2,2,0])
  assert.equal((await admin('set-role',{role:'user'})).status,200)
  await send(three.jar,12,{kind:'ok'})
  assert.deepEqual(await kept(),[2,2,2,2,1])
  assert.equal((await post(three.jar,'signoff',{book:'RUT',ref:'1:12',hash:passage[11].hash,role:'khmer',on:true})).status,403)
  // A second term adds to the first, and the answer between stays a reader's.
  assert.equal((await admin('set-role',{role:'editor'})).status,200)
  assert.deepEqual(await kept(),[2,2,2,2,1])
  assert.equal(await level(three.jar,12),1)
  await send(three.jar,12,{kind:'ok'})
  assert.deepEqual(await kept(),[2,2,2,2,2])
  // Pausing an account takes its reviews out of the count, whatever its role.
  assert.equal((await admin('set-role',{role:'user'})).status,200)
  assert.equal((await admin('ban-user',{})).status,200)
  assert.deepEqual(await kept(),[0,0,0,1,0])
  assert.equal((await admin('unban-user',{})).status,200)
  assert.deepEqual(await kept(),[2,2,2,2,2])

  // An editor from before role changes were recorded keeps their work too.
  const early=new DatabaseSync(join(folder,'accounts.db'),{timeout:5000})
  early.prepare("DELETE FROM review_event WHERE action='role'").run()
  early.prepare("UPDATE user SET role='editor' WHERE id=?").run(id)
  early.close()
  assert.equal((await admin('set-role',{role:'user'})).status,200)
  assert.deepEqual(await kept(),[2,2,2,2,2])

  // An answer to other wording does not count for the wording of today.
  const base=new DatabaseSync(join(folder,'accounts.db'),{timeout:5000})
  assert.equal(base.prepare("UPDATE feedback SET hash=? WHERE book='RUT' AND ref IN ('1:1','1:4')").run('0'.repeat(64)).changes,3)
  base.close()
  assert.deepEqual([await seen(1),await seen(4)],[[0,0,0],[0,0,0]])

  // The whole Bible reviewed is still a small answer.
  const full=JSON.stringify(Object.fromEntries([...sizes].map(([code,list])=>[code,'A'.repeat(Math.ceil(list.reduce((a,b)=>a+b)/2))])))
  assert(full.length<6200,full.length)
})

test('sign-in codes go through Cloudflare when its account is set',async()=>{
  // A stand-in for Cloudflare's API that records what the server asks of it.
  const {createServer}=await import('node:http')
  const asked=[]
  let mode='verified_only'
  const cloud=createServer((req,res)=>{
    const parts=[]
    req.on('data',part=>parts.push(part))
    req.on('end',()=>{
      const body=parts.length?JSON.parse(Buffer.concat(parts)):undefined
      asked.push({method:req.method,path:req.url,key:req.headers.authorization,body})
      res.setHeader('Content-Type','application/json')
      if(req.url.endsWith('/limits'))return res.end(JSON.stringify({success:true,result:{recipient_mode:mode}}))
      if(body.to==='stranger@example.test'){
        res.statusCode=403
        return res.end(JSON.stringify({success:false,errors:[{code:10208,message:'email.sending.error.email.recipient_plan_restricted'}],result:null}))
      }
      res.end(JSON.stringify({success:true,errors:[],result:{message_id:'1',delivered:[body.to],permanent_bounces:[],queued:[],suppressed_recipients:[]}}))
    })
  })
  await new Promise(done=>cloud.listen(0,'127.0.0.1',done))
  const second=port+1,here='http://app.khmerbible.localhost:'+second
  const ask=(path,body)=>new Promise((resolve,reject)=>{
    const payload=body&&JSON.stringify(body)
    const req=request({host:'127.0.0.1',port:second,path,method:body?'POST':'GET',headers:{Host:'app.khmerbible.localhost:'+second,
      ...(body?{Origin:here,'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload),'x-captcha-response':'test'}:{})}},res=>{
      const parts=[]
      res.on('data',part=>parts.push(part))
      res.on('end',()=>resolve({status:res.statusCode,json:JSON.parse(Buffer.concat(parts).toString()||'null')}))
    })
    req.on('error',reject)
    req.end(payload)
  })
  const other=spawn(process.execPath,['dist/http.js'],{stdio:'ignore',env:{...process.env,PORT:String(second),BIND:'127.0.0.1',PUBLIC_ORIGIN:here,
    SITE_ORIGIN:'',REVIEW_ORIGIN:'',ACCOUNTS_DB:join(folder,'cloud.db'),ACCOUNTS_BACKUPS:'',SUPERADMIN_EMAIL:'',AUTH_SECRET:'',TURNSTILE_SITE_KEY:'',TURNSTILE_SECRET_KEY:'',
    RESEND_API_KEY:'',MAIL_FROM:'Khmer Bible <signin@example.test>',CLOUDFLARE_ACCOUNT_ID:'acct',CLOUDFLARE_EMAIL_TOKEN:'send-only',
    CLOUDFLARE_API:'http://127.0.0.1:'+cloud.address().port,GOOGLE_CLIENT_ID:'',FACEBOOK_CLIENT_ID:''}})
  try{
    let me
    for(let i=0;i<100&&!me;i++){
      try{me=await ask('/api/me')}catch{await new Promise(r=>setTimeout(r,100))}
    }
    // The free plan reaches verified addresses only, and the page is told.
    assert.equal(me.json.limited,true)
    assert.deepEqual(asked[0],{method:'GET',path:'/accounts/acct/email/sending/limits',key:'Bearer send-only',body:undefined})
    assert.equal((await ask('/api/auth/email-otp/send-verification-otp',{email:'reader@example.test',type:'sign-in'})).status,200)
    for(let i=0;i<40&&asked.length<2;i++)await new Promise(r=>setTimeout(r,50))
    const sent=asked[1]
    assert.equal(sent.method+' '+sent.path,'POST /accounts/acct/email/sending/send')
    assert.equal(sent.key,'Bearer send-only')
    assert.equal(sent.body.from,'Khmer Bible <signin@example.test>')
    assert.equal(sent.body.to,'reader@example.test')
    assert.match(sent.body.subject,/^\d{6} · /)
    assert.match(sent.body.text,/sign-in code is \d{6}/)
    const code=sent.body.subject.slice(0,6)
    assert.ok(sent.body.html.includes('>'+code+'<'))
    assert.ok(sent.body.text.includes(code))
    assert.deepEqual(Object.keys(sent.body).sort(),['attachments','from','html','subject','text','to'])
    const [logo]=sent.body.attachments
    assert.equal(logo.disposition,'inline')
    assert.equal(logo.type,'image/png')
    assert.ok(sent.body.html.includes('cid:'+logo.content_id))
  }finally{
    other.kill()
    cloud.close()
  }
})

test('remote MCP requires scoped OAuth for every account role',async()=>{
  const {createHash,randomBytes}=await import('node:crypto')
  const resource=origin('site')+'/mcp',base='/api/auth/oauth2/',redirect_uri='https://chatgpt.com/connector_platform_oauth_redirect'
  const post=(path,body,jar,headers={})=>call('site',base+path,{method:'POST',body,jar,headers})
  const form=(path,params)=>post(path,new URLSearchParams(params).toString(),null,{'Content-Type':'application/x-www-form-urlencoded'})
  const rpc=(token,site='site',method='tools/list',params={},jar)=>call(site,'/mcp',{method:'POST',jar,body:{jsonrpc:'2.0',id:1,method,params},
    headers:{Accept:'application/json, text/event-stream',...(token?{Authorization:'Bearer '+token}:{})}})
  const challenge=await call('site','/.well-known/openai-apps-challenge')
  assert.equal(challenge.text,'kb-challenge')
  assert.equal(challenge.headers['content-type'],'text/plain')
  assert.equal((await call('review','/.well-known/openai-apps-challenge')).status,404)
  for(const slug of ['chatgpt','support','terms','privacy']){
    const page=await call('site','/'+slug)
    assert.equal(page.status,200)
    assert.match(page.text,/Lectio/)
    assert.match(page.text,/published by Nathan Wells/)
    assert.match(page.text,/Khmer Bible/)
    assert.doesNotMatch(page.text,/<!--ARTICLE-->|<!--NAV-->/)
  }
  const anon=await rpc()
  assert.equal(anon.status,401)
  assert.match(anon.headers['www-authenticate'],/oauth-protected-resource\/mcp/)
  assert.equal((await rpc('invalid')).status,401)
  assert.equal((await rpc(null,'app')).status,401)
  const meta=(await call('site','/.well-known/oauth-protected-resource/mcp')).json
  assert.equal(meta.resource,resource)
  const info=(await call('site','/.well-known/oauth-authorization-server/api/auth')).json
  assert.deepEqual(meta.authorization_servers,[info.issuer])
  assert.deepEqual(info.code_challenge_methods_supported,['S256'])
  assert.equal(info.registration_endpoint,origin('site')+base+'register')
  assert.equal((await call('review','/.well-known/oauth-protected-resource')).status,404)
  const registered=await post('register',{redirect_uris:[redirect_uri],grant_types:['authorization_code','refresh_token'],token_endpoint_auth_method:'none'})
  assert.equal(registered.status,201,registered.text)
  const {client_id}=registered.json
  const code_verifier=randomBytes(32).toString('base64url')
  const code_challenge=createHash('sha256').update(code_verifier).digest('base64url')
  const args={client_id,response_type:'code',redirect_uri,resource,scope:'study:read offline_access',code_challenge,code_challenge_method:'S256',state:'kb-test',prompt:'consent'}
  const start=(jar,params={})=>call('site',base+'authorize?'+new URLSearchParams({...args,...params}),{jar,headers:{Accept:'text/html'}})
  const login=await start()
  assert.match(login.headers.location||login.text,/\/connect\/login\?/)
  assert.equal((await start(null,{code_challenge_method:'plain'})).status,400)
  assert.match((await start(null,{code_challenge:''})).json.error_description,/PKCE/)
  assert.equal((await start(null,{resource:''})).status,400)
  const authorize=base+'authorize?'+new URLSearchParams(args)
  for(const key of ['resource','redirect_uri','code_challenge','code_challenge_method']){
    assert.equal((await call('site',authorize+'&'+new URLSearchParams({[key]:args[key]}))).status,400)
  }
  const owner=await signIn('owner@example.test')
  const editor=await signIn('study-editor@example.test')
  const id=(await call('site','/api/me',{jar:editor.jar})).json.user.id
  assert.equal((await call('site','/api/auth/admin/set-role',{method:'POST',body:{userId:id,role:'editor'},jar:owner.jar})).status,200)
  const demoJar=new Map()
  const credentials='/api/auth/sign-in/reviewer'
  const loginDemo=(body,site='site',headers={})=>call(site,credentials,{method:'POST',body,jar:demoJar,headers})
  assert.equal((await call('site','/connect/reviewer')).headers['cache-control'],'no-store')
  assert.equal((await call('review','/connect/reviewer')).status,404)
  assert.equal((await loginDemo(demo,'app')).status,404)
  assert.equal((await loginDemo(demo,'site',{Origin:'https://example.test'})).status,403)
  assert.equal((await loginDemo({...demo,username:'owner@example.test'})).status,401)
  assert.equal((await loginDemo({...demo,password:'wrong'})).status,401)
  assert.equal(demoJar.size,0)
  const logged=await loginDemo(demo)
  assert.equal(logged.status,200)
  assert.deepEqual(logged.json,{ok:true})
  const profile=(await call('site','/api/me',{jar:demoJar})).json
  assert.equal(profile.studyDemo,true)
  assert.equal(profile.user.role,'user')
  assert.equal(profile.user.admin,false)
  assert.equal(codes.has(profile.user.email),false)
  assert.equal((await call('site','/api/auth/email-otp/send-verification-otp',{method:'POST',body:{email:profile.user.email},headers:{'x-captcha-response':'test'}})).status,400)
  assert.equal((await call('site','/api/auth/admin/set-role',{method:'POST',body:{role:'editor',userId:profile.user.id},jar:owner.jar})).status,403)
  for(const [site,path] of [['site','/api/auth/delete-user'],['app','/api/auth/update-user'],['app','/api/saved'],['app','/api/notes'],['review','/api/review/signoff']]){
    assert.equal((await call(site,path,{method:'POST',jar:demoJar,body:{}})).status,403,path)
  }
  assert.equal((await call('app','/api/notes',{jar:demoJar})).status,403)
  // A directory scan can omit resource throughout the flow. It must still
  // be limited to the primary endpoint, including after token refresh.
  const scan=new URLSearchParams(args)
  scan.delete('resource')
  const scanStart=()=>call('site',base+'authorize?'+scan,{jar:demoJar,headers:{Accept:'text/html'}})
  const scanCode=async()=>{
    const begin=await scanStart()
    const consentURL=new URL(begin.headers.location,origin('site'))
    assert.equal(consentURL.pathname,'/connect/consent')
    assert.deepEqual(consentURL.searchParams.getAll('resource'),[resource])
    const consent=await post('consent',{accept:true,oauth_query:consentURL.search.slice(1),accountId:profile.user.id},demoJar)
    return new URL(consent.json.url).searchParams.get('code')
  }
  const scanGrant={grant_type:'authorization_code',client_id,redirect_uri,code_verifier}
  const switched=await form('token',{...scanGrant,code:await scanCode(),resource:origin('app')+'/mcp'})
  assert.equal(switched.json.error,'invalid_target')
  const scanToken=await form('token',{...scanGrant,code:await scanCode()})
  assert.equal(scanToken.status,200)
  const renewed=await form('token',{grant_type:'refresh_token',client_id,refresh_token:scanToken.json.refresh_token})
  assert.equal(renewed.status,200)
  for(const token of [scanToken,renewed]){
    assert.equal((await rpc(token.json.access_token)).status,200)
    assert.equal((await rpc(token.json.access_token,'app')).status,401)
  }
  for(const [role,{jar}] of [['user',{jar:demoJar}],['user',await signIn('study-reader@example.test')],['editor',editor],['superadmin',owner]]){
    const user=(await call('site','/api/me',{jar})).json.user
    assert.equal(user.role,role)
    const accountId=user.id
    assert.equal((await rpc(null,'site','tools/list',{},jar)).status,401)
    const begin=await start(jar)
    assert.match(begin.headers.location||begin.text,/\/connect\/consent\?/)
    const oauth_query=new URL(begin.headers.location,origin('site')).search.slice(1)
    assert.equal((await post('consent',{accept:true,oauth_query,accountId:'changed'},jar)).status,403)
    const deny=await post('consent',{accept:false,oauth_query,accountId},jar)
    assert.equal(new URL(deny.json.url).searchParams.get('error'),'access_denied')
    const consent=await post('consent',{accept:true,oauth_query,accountId},jar)
    assert.equal(consent.status,200,consent.text)
    const result=new URL(consent.json.url).searchParams
    assert.equal(result.get('state'),args.state)
    assert.equal(result.get('iss'),info.issuer)
    const exchange={grant_type:'authorization_code',client_id,code:result.get('code'),redirect_uri,code_verifier,resource}
    const access=await form('token',exchange)
    assert.equal(access.status,200,access.text)
    const {access_token,refresh_token}=access.json
    assert(access_token&&refresh_token)
    assert.equal((await rpc(access_token,'app')).status,401)
    const init=await rpc(access_token,'site','initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'legacy',version:'1'}})
    assert.match(init.text,/2025-11-25/)
    const list=await rpc(access_token)
    assert.equal(list.status,200,list.text)
    const parse=r=>(r.json||JSON.parse(r.text.split('data: ')[1])).result
    const tools=parse(list).tools
    assert.equal(tools.length,8)
    for(const tool of tools){
      assert.equal(tool.annotations.readOnlyHint,true)
      assert.equal(tool.annotations.openWorldHint,false)
      assert.equal(tool.annotations.destructiveHint,false)
      assert.deepEqual(tool._meta.securitySchemes,[{type:'oauth2',scopes:['study:read']}])
    }
    assert.equal((await call('site','/api/saved',{headers:{authorization:'Bearer '+access_token}})).status,401)
    const study=parse(await rpc(access_token,'site','tools/call',{name:'read_context',arguments:{reference:'John 3:16',radius:1}}))
    assert.equal(study.structuredContent.evidence.passage.length,3)
    const refresh=await form('token',{grant_type:'refresh_token',refresh_token,client_id,resource})
    assert.equal(refresh.status,200,refresh.text)
    assert.equal((await rpc(refresh.json.access_token)).status,200)
    assert.equal((await call('site','/api/auth/sign-out',{method:'POST',jar,body:{}})).status,200)
    assert.equal((await rpc(refresh.json.access_token)).status,401)
    const ended=await form('token',{grant_type:'refresh_token',refresh_token:refresh.json.refresh_token,client_id,resource})
    if(ended.status===200)assert.equal((await rpc(ended.json.access_token)).status,401)
    else assert.equal(ended.status,400)
  }
})
