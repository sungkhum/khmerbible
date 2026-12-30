import {createServer} from 'node:http'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {gzipSync} from 'node:zlib'
import {createMcpHandler} from '@modelcontextprotocol/server'
import {toNodeHandler} from '@modelcontextprotocol/node'
import {server,manifest} from './mcp.js'
import {shareImage} from './share.js'
import {dir,hash,project,codes} from './artifacts.js'

const pages=new Map([...codes,"dictionary"].map(code=>{
const html=readFileSync(resolve(dir,code+'.html'))
if(hash(html)!==(code==='dictionary'?manifest.dictionary:manifest.books[code]).html)throw Error('Reader checksum mismatch')
const scripts=[...html.toString().matchAll(/<script>([\s\S]+?)<\/script>/g)]
if(!scripts.length)throw Error('Missing reader')
const hashes=scripts.map(([,script])=>"'sha256-"+createHash('sha256').update(script).digest('base64')+"'")
const csp="default-src 'none'; script-src "+hashes.join(' ')+"; style-src 'unsafe-inline'; font-src data:; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
return [code,{html,gzip:gzipSync(html,{level:4}),csp}] as const
}))
// The page asks for this file by its hash, so browsers may keep it.
const searchText=readFileSync(resolve(dir,'search.js'),'utf8')
if(hash(searchText)!==manifest.search)throw Error('Search text checksum mismatch')
const verses=Buffer.from(searchText.slice('loadVerses('.length,-2)),versesGzip=gzipSync(verses,{level:9})
const images=new Map(codes.map(code=>{
  const {path,bytes}=shareImage(code)
  return [path,bytes] as const
}))
// Let messaging clients fetch shared pages and images while retaining the
// general crawl restriction and noindex policy for this review draft.
const robots=[
  'User-agent: *','Disallow: /','',
  ...['facebookexternalhit','Twitterbot','WhatsApp','TelegramBot','LinkedInBot','Slackbot-LinkExpanding','Discordbot'].map(bot=>'User-agent: '+bot),
  'Disallow: /mcp','Disallow: /healthz','Allow: /','',
].join('\n')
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
const url=process.env.PUBLIC_ORIGIN
const port=Number(process.env.PORT??8080)
if(url&&(new URL(url).origin!==url||!url.startsWith('https://')))throw Error('Use an exact HTTPS PUBLIC_ORIGIN')
const bind=process.env.BIND??'127.0.0.1'
if(!url&&bind!=='127.0.0.1')throw Error('Configure PUBLIC_ORIGIN before exposing the draft.')
const endpoint=createMcpHandler(server,{legacy:'stateless',responseMode:'auto',maxRequestBodySize:32768,maxSubscriptions:0})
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
const http=createServer({headersTimeout:10000,requestTimeout:15000,keepAliveTimeout:5000},async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('X-Robots-Tag','noindex, noarchive')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Cache-Control','no-store')
  const path=req.url?.split('?')[0], host=req.headers.host,origin=req.headers.origin
  const reject=(code:number)=>{res.writeHead(code);res.end()}
  const local=['127.0.0.1:'+port,'localhost:'+port]
  const read=req.method==='HEAD'||req.method==='GET'
  if(path==='/healthz'&&read){res.setHeader('Content-Type','text/plain');res.end('ok');return}
  if(!host||!(url?host===new URL(url).host:local.includes(host))||(origin!==undefined&&origin!==(url||'http://'+host)))return reject(403)
  if(path==='/mcp'){
    if(req.method!=='POST'){res.setHeader('Allow','POST');return reject(405)}
    if(Number(req.headers['content-length'])>32768)return reject(413)
    if(!admit()){res.setHeader('Retry-After','2');return reject(429)}
    try{await mcp(req,res)}catch{if(!res.headersSent)reject(500);else res.end()}
    return
  }
  if(!read)return reject(405)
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
  if(path==='/verses.json'){
    const compress=/\bgzip\b/.test(req.headers['accept-encoding']||'')
    if(compress)res.setHeader('Content-Encoding','gzip')
    res.setHeader('Vary','Accept-Encoding')
    res.setHeader('Content-Type','application/json')
    res.setHeader('Cache-Control',req.url?.split('?v=')[1]===manifest.search.slice(0,12)?'public, max-age=31536000, immutable':'no-cache')
    res.end(compress?versesGzip:verses)
    return
  }
  if(path==='/robots.txt'){res.setHeader('Content-Type','text/plain');res.end(robots);return}
  const code=path==='/dictionary'||path==='/dictionary/'?'dictionary':path==='/'||path==='/index.html'?'JHN':path?.match(/^\/([a-z1-3]{3})\/?$/i)?.[1].toUpperCase()
  const page=code&&pages.get(code)
  if(!page)return reject(404)
  const {html,csp,gzip}=page
  res.setHeader('Content-Security-Policy',csp)
  res.setHeader('Content-Type','text/html; charset=utf-8')
  res.setHeader('Cache-Control','public, max-age=120, no-transform')
  res.setHeader('Vary','Accept-Encoding')
  const compress=/\bgzip\b/.test(req.headers['accept-encoding']||'')
  if(compress)res.setHeader('Content-Encoding','gzip')
  res.end(compress?gzip:html)
})
http.maxConnections=160
http.listen(port,bind,()=>console.error('Khmer Bible preview available on port',port))
process.on('SIGTERM',()=>{http.close();setTimeout(()=>http.closeAllConnections(),5000).unref()})
