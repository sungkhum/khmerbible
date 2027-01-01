import {createServer} from 'node:http'
import {existsSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {brotliDecompressSync} from 'node:zlib'
import {createMcpHandler} from '@modelcontextprotocol/server'
import {toNodeHandler} from '@modelcontextprotocol/node'
import {server,manifest} from './mcp.js'
import {shareImage} from './share.js'
import {dir,hash,project,codes} from './artifacts.js'
import {sites,port,bind,origins,secure} from './hosts.js'
import {frame,mainSite,hosts} from './analytics.js'
import {statsFrame,pluginPages,reviewerPage,connection,policy,landing,method,review,importer,forward,missing,fonts,pack,unpack,gzipped,type Page} from './site.js'

// Accounts, saved places and review responses need a database. Without one
// this stays the read-only reader, and nothing about a visitor is stored.
const accounts=process.env.ACCOUNTS_DB?await import('./api.js'):null
if(origins.review&&!accounts)throw Error('Set ACCOUNTS_DB before opening the review site')

const stats=new Map([['/_stats/reader',statsFrame('reader')],['/_stats/review',statsFrame('review')]])
const readerFrame=stats.get('/_stats/reader')?frame('reader'):''
const verification='google7d0485ebc5f1d368.html'
const pages=new Map([...codes,"dictionary"].map(code=>{
const want=(code==='dictionary'?manifest.dictionary:manifest.books[code]).html
// npm run compress leaves a tightly packed copy beside each page. It is used
// only if it unpacks to exactly the checked page.
const ready=resolve(dir,code+'.html.br')
let br:Buffer|undefined,html:Buffer|undefined
if(existsSync(ready)){
  try{br=readFileSync(ready);html=brotliDecompressSync(br)}catch{br=html=undefined}
  if(!html||hash(html)!==want){br=undefined;console.error('Ignoring a packed copy that does not match',code)}
}
if(!br)html=readFileSync(resolve(dir,code+'.html'))
if(hash(html!)!==want)throw Error('Reader checksum mismatch')
let digest=want
// Already deployed bundles predate the frame. Add it only after verification.
if(readerFrame&&!html!.includes(readerFrame)){
  const at=html!.lastIndexOf('</body>')
  if(at<0)throw Error('Missing reader body')
  html=Buffer.concat([html!.subarray(0,at),Buffer.from(readerFrame),html!.subarray(at)])
  digest=hash(html)
  br=undefined
}
return [code,{br:br??pack(html!,6),csp:policy(html!,{fonts:'data:',accounts:!!accounts,frames:readerFrame?[mainSite]:[]}),tag:'W/"'+digest.slice(0,16)+'"'}] as const
}))
// The page asks for this file by its hash, so browsers may keep it.
const verses:Page=(()=>{
  const text=readFileSync(resolve(dir,'search.js'))
  if(hash(text)!==manifest.search)throw Error('Search text checksum mismatch')
  return {br:pack(text.subarray('loadVerses('.length,-2),9),csp:'',tag:'"'+manifest.search.slice(0,16)+'"'}
})()
const images=new Map(codes.map(code=>{
  const {path,bytes}=shareImage(code)
  return [path,bytes] as const
}))
// Let messaging clients fetch shared pages and images while retaining the
// general crawl restriction and noindex policy for this review draft.
const robots={
  reader:[
    'User-agent: *','Disallow: /','',
    ...['facebookexternalhit','Twitterbot','WhatsApp','TelegramBot','LinkedInBot','Slackbot-LinkExpanding','Discordbot'].map(bot=>'User-agent: '+bot),
    'Disallow: /mcp','Disallow: /healthz','Disallow: /api/','Allow: /','',
  ].join('\n'),
  // The landing page and the account of how the translation is made introduce
  // the project and may be found by search.
  site:['User-agent: *','Disallow: /mcp','Disallow: /healthz','Disallow: /api/','Allow: /$','Allow: /how-we-translate$','Allow: /chatgpt$','Allow: /privacy$','Allow: /support$','Allow: /terms$','Disallow: /',''].join('\n'),
  review:['User-agent: *','Disallow: /',''].join('\n'),
}
const info=pluginPages()
const connect=accounts?connection(accounts.reviewerEnabled):null
const demo=accounts?.reviewerEnabled?reviewerPage():null
const home=origins.site?landing(!!accounts):null,made=origins.site?method():null,desk=origins.review?review():null
// While working on these pages locally, read their files on every request.
const fresh=process.env.DEV_PAGES==='1'&&!secure
// Every view of the review site starts from the same page.
const views=/^\/(?:first|mine|queue|people|guide)?\/?$/
const bookPath=(path?:string)=>{
  const code=path?.match(/^\/([a-z1-3]{3})\/?$/i)?.[1].toUpperCase()
  return code&&codes.includes(code)?code:undefined
}
// The public app manifest is separate from the private study bundle manifest.
const assets=new Map([
  ['/logo.svg','khmerbible.svg','image/svg+xml'],
  ['/favicon.svg','favicon.svg','image/svg+xml'],
  ['/favicon.ico','icons/favicon.ico','image/x-icon'],
  ['/apple-touch-icon.png','icons/apple-touch-icon.png','image/png'],
  ['/icon-192.png','icons/icon-192.png','image/png'],
  ['/icon-512.png','icons/icon-512.png','image/png'],
  ['/icon-maskable-512.png','icons/icon-maskable-512.png','image/png'],
  ['/site.webmanifest','icons/site.webmanifest','application/manifest+json'],
].map(([route,file,type])=>[route,{type,bytes:readFileSync(resolve(project,'brand',file))}] as const))
// Behind Cloudflare the visitor's address arrives in its own header. A local
// run has no proxy, so the socket is the only honest source.
const ipHeader=(process.env.CLIENT_IP_HEADER??(secure?'cf-connecting-ip':'')).toLowerCase()
const endpoint=createMcpHandler(()=>server(true),{legacy:'stateless',responseMode:'auto',maxRequestBodySize:32768,maxSubscriptions:0})
const mcp=toNodeHandler(endpoint,{maxRequestBodySize:32768})
// A shared backstop, independent of spoofable forwarding headers. Apply per-IP limits at a trusted edge.
let credit=120,last=Date.now()
function admit(){
  const now=Date.now()
  credit=Math.min(120,credit+Math.max(0,now-last)*0.025)
  last=now
  if(credit<1)return false
  credit--
  return true
}
// Accounts have their own backstop so heavy tool use cannot lock people out.
let calls=400,called=Date.now()
function admitCall(){
  const now=Date.now()
  calls=Math.min(400,calls+Math.max(0,now-called)*0.04)
  called=now
  if(calls<1)return false
  calls--
  return true
}
// One address gets its own allowance first, so a single heavy caller runs
// out long before the shared backstop does. A church or a mobile carrier can
// sit behind one address, so the allowance is roomy.
const callers=new Map<string,{credit:number,at:number}>()
function admitCaller(address:string){
  const now=Date.now(),known=callers.get(address)
  const credit=Math.min(90,(known?known.credit+(now-known.at)*0.005:90))
  callers.delete(address)
  if(callers.size>=20000)callers.delete(callers.keys().next().value!)
  callers.set(address,{credit:credit<1?credit:credit-1,at:now})
  return credit>=1
}
const forwards=new Map<string,Page>()
type Asked={headers:{'accept-encoding'?:string|string[],'if-none-match'?:string}}
const coding=(name:string)=>new RegExp('(?:^|,)\\s*'+name+'\\s*(?:;\\s*q=(?!0(?:\\.0*)?\\s*(?:,|$))[^,]*)?(?:,|$)','i')
const codings={br:coding('br'),gzip:coding('gzip')}
const accepts=(req:Asked,name:'br'|'gzip')=>codings[name].test(String(req.headers['accept-encoding']||''))
// A returning browser shows the copy it holds and downloads nothing.
function sendPacked(req:Asked,res:import('node:http').ServerResponse,page:Page){
  res.setHeader('Vary','Accept-Encoding')
  res.setHeader('ETag',page.tag)
  const held=req.headers['if-none-match'],bare=page.tag.replace(/^W\//,'')
  if(res.statusCode===200&&held&&held.split(',').some(tag=>tag.trim().replace(/^W\//,'')===bare)){res.statusCode=304;res.end();return}
  if(accepts(req,'br')){res.setHeader('Content-Encoding','br');res.end(page.br)}
  else if(accepts(req,'gzip')){res.setHeader('Content-Encoding','gzip');res.end(gzipped(page))}
  else res.end(unpack(page))
}
function sendPage(req:Asked,res:import('node:http').ServerResponse,page:Page,cache='public, max-age=120, no-transform'){
  res.setHeader('Content-Security-Policy',page.csp)
  res.setHeader('Content-Type','text/html; charset=utf-8')
  res.setHeader('Cache-Control',cache)
  sendPacked(req,res,page)
}
const http=createServer({headersTimeout:10000,requestTimeout:15000,keepAliveTimeout:5000},async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('X-Robots-Tag','noindex, noarchive')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Cache-Control','no-store')
  const path=req.url?.split('?')[0], host=req.headers.host,origin=req.headers.origin
  const reject=(code:number)=>{res.writeHead(code);res.end()}
  const read=req.method==='HEAD'||req.method==='GET'
  const lost=()=>{res.statusCode=404;sendPage(req,res,missing,'no-store')}
  if(path==='/healthz'&&read){res.setHeader('Content-Type','text/plain');res.end('ok');return}
  const here=host?sites.get(host):undefined
  if(!here||(origin!==undefined&&origin!==here.origin))return reject(403)
  const {kind}=here
  if(here.origin===(origins.site||origins.reader)&&read&&path==='/.well-known/openai-apps-challenge'&&process.env.OPENAI_APPS_CHALLENGE){
    res.setHeader('Content-Type','text/plain')
    return res.end(process.env.OPENAI_APPS_CHALLENGE)
  }
  if(accounts&&kind!=='review'&&read){
    if(path==='/.well-known/oauth-protected-resource/mcp'||path==='/.well-known/oauth-protected-resource'){
      res.setHeader('Content-Type','application/json')
      return res.end(JSON.stringify({resource:here.origin+'/mcp',authorization_servers:[accounts.issuer],scopes_supported:accounts.scopes,bearer_methods_supported:['header']}))
    }
    if(here.origin===accounts.loginOrigin){
      if(path==='/.well-known/oauth-authorization-server/api/auth'||path==='/api/auth/.well-known/oauth-authorization-server'){
        return accounts.discovery(res).catch(()=>reject(503))
      }
      if(demo&&path==='/connect/reviewer')return sendPage(req,res,demo,'no-store')
      if(path==='/connect/login'||path==='/connect/consent')return sendPage(req,res,connect!,'no-store')
    }
  }
  // Tools that connected before the reader moved still call the first address.
  if(path==='/mcp'&&kind!=='review'){
    if(req.method!=='POST'){res.setHeader('Allow','POST');return reject(405)}
    if(Number(req.headers['content-length'])>32768)return reject(413)
    if(!admit()){res.setHeader('Retry-After','2');return reject(429)}
    if(!accounts)return reject(503)
    try{
      if(!await accounts.authorized(req.headers.authorization,here.origin+'/mcp')){
        res.setHeader('WWW-Authenticate','Bearer resource_metadata="'+here.origin+'/.well-known/oauth-protected-resource/mcp", scope="study:read"')
        return reject(401)
      }
      await mcp(req,res)
    }catch{if(!res.headersSent)reject(500);else res.end()}
    return
  }
  if(path?.startsWith('/api/')){
    if(!accounts){
      // Pages ask who is signed in. Answer plainly so they stay quiet.
      if(path!=='/api/me'||!read)return reject(404)
      res.setHeader('Content-Type','application/json')
      res.end(JSON.stringify({accounts:false,user:null,sites:origins}))
      return
    }
    const told=ipHeader&&req.headers[ipHeader],address=String(told||req.socket.remoteAddress||'').slice(0,64)
    // A run on this machine has no visitors to tell apart.
    const local=!told&&/^(?:::1$|(?:::ffff:)?127\.)/.test(address)
    if((!local&&!admitCaller(address))||!admitCall()){res.setHeader('Retry-After','2');return reject(429)}
    req.headers['x-client-ip']=address
    return accounts.api(req,res,path,here)
  }
  if(!read)return reject(405)
  // Search Console uses the same ownership file for all three production hosts.
  if(path==='/'+verification&&here.origin===(kind==='site'?mainSite:hosts[kind])){
    res.setHeader('Content-Type','text/html; charset=utf-8')
    return res.end('google-site-verification: '+verification)
  }
  const metric=kind==='site'&&stats.get(path??'')
  if(metric)return sendPage(req,res,metric)
  const article=info.get(path??'')
  if(article&&kind!=='review'&&(!origins.site||kind==='site'))return sendPage(req,res,article)
  const image=images.get(path??'')
  if(image){
    res.setHeader('Content-Type','image/jpeg')
    res.setHeader('Content-Length',image.length)
    res.setHeader('Cache-Control','public, max-age=86400')
    res.end(image)
    return
  }
  const asset=assets.get(path??'')
  if(asset){
    res.setHeader('Content-Type',asset.type)
    res.setHeader('Content-Length',asset.bytes.length)
    res.setHeader('Cache-Control',asset.type==='application/manifest+json'?'no-cache':'public, max-age=86400')
    res.end(asset.bytes)
    return
  }
  if(path==='/verses.json'&&kind==='reader'){
    res.setHeader('Content-Type','application/json')
    res.setHeader('Cache-Control',req.url?.split('?v=')[1]===manifest.search.slice(0,12)?'public, max-age=31536000, immutable':'no-cache')
    return sendPacked(req,res,verses)
  }
  if(path==='/robots.txt'){res.setHeader('Content-Type','text/plain');res.end(robots[kind]);return}
  const font=fonts.get(path??'')
  if(font&&(kind!=='reader'||!origins.site)){
    res.setHeader('Content-Type','font/woff2')
    res.setHeader('Content-Length',font.bytes.length)
    res.setHeader('Cache-Control',req.url===font.address?'public, max-age=31536000, immutable':'public, max-age=86400')
    res.end(font.bytes)
    return
  }
  if(kind==='review'){
    if(!desk||!(views.test(path??'')||bookPath(path)))return lost()
    return sendPage(req,res,fresh?review():desk,fresh?'no-store':undefined)
  }
  if(kind==='site'){
    if(path==='/'||path==='/index.html'){
      res.removeHeader('X-Robots-Tag')
      return sendPage(req,res,fresh?landing(!!accounts):home!,fresh?'no-store':undefined)
    }
    if(path==='/how-we-translate'||path==='/how-we-translate/'){
      res.removeHeader('X-Robots-Tag')
      return sendPage(req,res,fresh?method():made!,fresh?'no-store':undefined)
    }
    // Shared links to a book or the dictionary predate the move.
    const book=bookPath(path),moved=path==='/dictionary'||path==='/dictionary/'?'/dictionary':book?'/'+book:''
    if(!moved)return lost()
    let page=forwards.get(moved)
    if(!page)forwards.set(moved,page=forward(moved,unpack(pages.get(book||'dictionary')!)))
    return sendPage(req,res,page,'no-cache')
  }
  if(path==='/import')return sendPage(req,res,importer,'no-store')
  const code=path==='/dictionary'||path==='/dictionary/'?'dictionary':path==='/'||path==='/index.html'?'JHN':path?.match(/^\/([a-z1-3]{3})\/?$/i)?.[1].toUpperCase()
  const page=code&&pages.get(code)
  if(!page)return reject(404)
  sendPage(req,res,page)
})
http.maxConnections=160
http.listen(port,bind,()=>console.error('Khmer Bible preview available on port',port))
process.on('SIGTERM',()=>{http.close();setTimeout(()=>http.closeAllConnections(),5000).unref()})
