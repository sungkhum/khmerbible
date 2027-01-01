import {existsSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {brotliCompressSync,brotliDecompressSync,gzipSync,constants} from 'node:zlib'
import assert from 'node:assert/strict'
import {project,hash} from './artifacts.js'
import {icons,marks} from './shell.js'
import {shareImage} from './share.js'
import {mainSite,hosts,tag,frame,scriptSource,collect} from './analytics.js'
import {origins} from './hosts.js'
import {catalog,flags,sizes} from './review.js'

// The landing and review pages are small and change with the code, so they
// are assembled at startup instead of joining the checked study bundle.
const asset=(path:string)=>readFileSync(resolve(project,path),'utf8')
const inline=(value:unknown)=>JSON.stringify(value).replaceAll('<','\\u003c')
export const challenge='https://challenges.cloudflare.com'

// Scripts run only if their exact text is listed here. The sign-in dialog
// adds the challenge it loads on demand.
export function policy(html:Buffer|string,{fonts,accounts,frames=[],google=false}:{fonts:string,accounts:boolean,frames?:string[],google?:boolean}){
  const scripts=[...html.toString().matchAll(/<script>([\s\S]+?)<\/script>/g)]
  if(!scripts.length)throw Error('Missing page script')
  const hashes=scripts.map(([,script])=>"'sha256-"+createHash('sha256').update(script).digest('base64')+"'")
  const destinations=google?' '+collect:''
  return "default-src 'none'; script-src "+hashes.join(' ')+(google?' '+scriptSource:'')+(accounts?' '+challenge:'')
    +"; style-src 'unsafe-inline'; font-src "+fonts+"; img-src 'self' data:"+destinations+"; connect-src 'self'"+destinations+"; manifest-src 'self'"
    +(accounts||frames.length?'; frame-src '+[...(accounts?[challenge]:[]),...frames].join(' '):'')+"; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
}

// These pages share two font files across visits instead of carrying them.
export const fonts=new Map(['kantumruy-pro','noto-serif-khmer'].map(name=>{
  const bytes=readFileSync(resolve(project,'reader',name+'.woff2'))
  return ['/fonts/'+name+'.woff2',{bytes,address:'/fonts/'+name+'.woff2?v='+hash(bytes).slice(0,12)}] as const
}))
const [modern,book]=[...fonts.values()].map(f=>f.address)
const faces=`@font-face{font-family:K;src:url(${modern}) format("woff2");font-weight:100 700;font-display:swap}
@font-face{font-family:N;src:url(${book}) format("woff2");font-weight:100 900;font-display:swap}`
const preload=`<link rel="preload" href="${modern}" as="font" type="font/woff2" crossorigin>`

// A page is held once, in the smallest form browsers accept. Nearly every
// visitor takes it as it is. The few that cannot get it unpacked on the way out.
export type Page={br:Buffer,csp:string,tag:string}
export const pack=(html:Buffer,quality:number)=>brotliCompressSync(html,{params:{[constants.BROTLI_PARAM_QUALITY]:quality,[constants.BROTLI_PARAM_SIZE_HINT]:html.length}})
export const unpack=(page:Page)=>brotliDecompressSync(page.br)
// A handful of gzip copies stay ready for clients that ask for them often.
const zipped=new Map<Page,Buffer>()
export function gzipped(page:Page){
  let copy=zipped.get(page)
  if(copy)zipped.delete(page)
  else{
    copy=gzipSync(unpack(page),{level:6})
    if(zipped.size>=6)zipped.delete(zipped.keys().next().value!)
  }
  zipped.set(page,copy)
  return copy
}
function finish(html:string,accounts:boolean,frames?:string[],google=false):Page{
  const bytes=Buffer.from(html)
  return {br:pack(bytes,9),csp:policy(bytes,{fonts:"'self'",accounts,frames,google}),tag:'W/"'+hash(bytes).slice(0,16)+'"'}
}
// A same-site, cross-origin frame keeps third-party code out of private views.
export function statsFrame(kind:keyof typeof hosts){
  if(origins.site!==mainSite||origins[kind]!==hosts[kind])return null
  const page=finish('<!doctype html><meta charset="utf-8"><title>Khmer Bible '+kind+'</title>'+tag(kind),false,[],true)
  page.csp=page.csp.replace("frame-ancestors 'none'",'frame-ancestors '+hosts[kind])
  return page
}
function publicPage(html:string,accounts:boolean){
  if(origins.site!==mainSite)return finish(html,accounts)
  return finish(html.replace('</head>',()=>tag()+'</head>'),accounts,[],true)
}
// Other Khmer versions a reviewer may open beside a verse, shown by their
// own publisher's site. COMPARE_VERSIONS lists Bible.com ids and labels, such
// as "85=គខប,1270=ពគប". Nothing is copied or stored here.
const compare=(process.env.COMPARE_VERSIONS||'').split(',').map(item=>item.trim().match(/^(\d{1,6})=(.{1,40})$/u)).filter(m=>m!==null).map(m=>({id:m[1],label:m[2]}))
// A further page beside a site's first one shares that site's styles and adds
// its own. It has no sign-in, so it leaves those scripts out.
function build(folder:'landing'|'review',accounts:boolean,extra?:string){
  let html=asset(folder+'/'+(extra??'index')+'.html')
  const patch=(from:string,to:string)=>{
    assert.equal(html.split(from).length,2,'Check '+folder+' hook '+from)
    html=html.replace(from,()=>to)
  }
  patch('<!--APP-ICONS-->',icons)
  patch('<!--FONTS-->',preload)
  patch('<!--MARKS-->',marks)
  patch('/*THEMES*/',asset('reader/themes.css'))
  patch('/*THEME*/',asset('reader/theme.js'))
  patch('/*FACES*/',faces)
  // The review site keeps the editors' desk in its own pair of files.
  const parts=folder==='review'?['review','desk']:[folder]
  const own=(type:string,names=parts)=>names.filter(name=>existsSync(resolve(project,folder,name+type))).map(name=>asset(folder+'/'+name+type))
  patch('/*CSS*/',(extra?own('.css',[...parts,extra]):[...own('.css'),asset('ui/account.css')]).join('\n'))
  patch('/*SITE*/',inline({sites:origins,books:catalog,edition:8,compare:folder==='review'?compare:[],...(folder==='review'?{flags,sizes:Object.fromEntries(sizes)}:{})}))
  patch('/*JS*/',(extra?own('.js',[extra]):[asset('reader/icons.js'),asset('ui/account.js'),...own('.js')]).join('\n'))
  return html+'\n<!--'+asset('reader/kantumruy-pro.license')+'-->\n<!--'+asset('reader/noto-serif-khmer.license')+'-->\n<!--'+asset('reader/lucide.license')+'-->'
}

// The reader used to live at the landing page's address. Verse links still
// arrive there, and a returning reader's saved verses and settings are in
// that address's storage. Forward both before the page paints.
// The leading semicolon keeps this apart from whatever script precedes it.
// A link to a verse or a book carries its place along with them.
const carry=(place:string)=>`;(()=>{const app=${inline(origins.reader)},h=location.hash,verse=h.length<80&&${place==='/'?'/^#[1-9]\\d*:[1-9]\\d*[\\w:\\/,.-]*$/':'/^#[\\w:\\/,.-]+$/'}.test(h)?h:'',to=${inline(place)}+verse
let keep={},any=false
try{if(!localStorage.getItem('jn8.moved')){for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('jn8.')){keep[k]=localStorage.getItem(k);any=true}}
if(any)localStorage.setItem('jn8.moved','1')}}catch{any=false}
if(any)location.replace(app+'/import#'+encodeURIComponent(JSON.stringify({...keep,to})))
else if(to!=='/')location.replace(app+to)})()`
const handover=carry('/')
export function landing(accounts:boolean){
  let html=build('landing',accounts)
  assert.equal(html.split('/*HANDOVER*/').length,2,'Check landing hook /*HANDOVER*/')
  html=html.replace('/*HANDOVER*/',()=>origins.reader?handover:'')
  return publicPage(addressed(html),accounts)
}
// Link previews need whole addresses, and the pages are written without one.
function addressed(html:string){
  const image=shareImage('JHN'),address=origins.site+image.path+'?v='+hash(image.bytes).slice(0,12)
  return html.replaceAll('content="/share/khmer-bible.jpg"','content="'+address+'"')
    .replace(/<link rel="canonical" href="(\/[^"]*)">/,(_,path)=>'<link rel="canonical" href="'+origins.site+path+'">\n<meta property="og:url" content="'+origins.site+path+'">')
}
// How the translation is made, on a page of its own beside the landing page.
export const method=()=>publicPage(addressed(build('landing',false,'how-we-translate')),false)
export function review(){
  const frames=compare.length?['https://www.bible.com']:[]
  let html=build('review',true)
  if(origins.site===mainSite&&origins.review===hosts.review){
    frames.push(mainSite)
    html=html.replace('</body>',()=>frame('review')+'</body>')
  }
  return finish(html,true,frames)
}

// Receives what the landing address forwards. It accepts only the reader's
// own setting names and shapes, keeps anything already chosen here and adds
// saved verses to the ones present.
export const importer=finish(`<!doctype html><html lang="km"><meta charset="UTF-8"><meta name="robots" content="noindex"><title>ព្រះគម្ពីរខ្មែរ</title>
<script>(()=>{let to='/'
try{
const sent=JSON.parse(decodeURIComponent(location.hash.slice(1)))
const ok={'jn8.theme':v=>typeof v==='string'&&v.length<20,'jn8.dark':v=>v===null||typeof v==='boolean','jn8.plain':v=>typeof v==='boolean',
'jn8.loose':v=>typeof v==='boolean','jn8.scale':v=>Number.isInteger(v)&&v>=-4&&v<=10,'jn8.lang':v=>['km','en','both'].includes(v)}
if(typeof sent.to==='string'&&/^\\/(?:[A-Za-z1-3]{3}|dictionary)?(?:#[\\w:\\/,.-]{1,80})?$/.test(sent.to))to=sent.to
for(const [key,raw] of Object.entries(sent)){try{
 if(key==='to'||typeof raw!=='string'||raw.length>60000)continue
 const value=JSON.parse(raw)
 if(/^jn8\\.saved(\\.[A-Z1-3]{3})?$/.test(key)){
  if(!Array.isArray(value))continue
  const here=JSON.parse(localStorage.getItem(key)||'[]')
  const refs=[...new Set([...(Array.isArray(here)?here:[]),...value])].filter(r=>typeof r==='string'&&/^[1-9]\\d{0,2}:[1-9]\\d{0,2}$/.test(r)).slice(0,2000)
  localStorage.setItem(key,JSON.stringify(refs))
 }else if(Object.hasOwn(ok,key)&&ok[key](value)&&localStorage.getItem(key)===null)localStorage.setItem(key,raw)
}catch{}}}catch{}
location.replace(to)})()</script></html>`,false)

// A book's first address now belongs to the landing page. Its shared links
// keep their preview, and a returning reader keeps saved verses and settings.
export function forward(place:string,page:Buffer){
  const head=page.subarray(0,page.indexOf('<style')).toString()
  const keep=[...head.matchAll(/<title>[^<]*<\/title>|<link rel="canonical"[^>]*>|<meta (?:name="(?:description|twitter:[a-z:]+)"|property="og:[a-z:_]+")[^>]*>/g)].map(m=>m[0]).join('\n')
  const address=origins.reader+place
  return finish(`<!doctype html><html lang="km"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
${keep}
<script>${carry(place).slice(1)}</script>
<noscript><meta http-equiv="refresh" content="0;url=${address}"></noscript>
<a href="${address}">ព្រះគម្ពីរខ្មែរ</a></html>`,false)
}

// A wrong address on the landing or review site still says where to go.
export const missing=(()=>{
  const html=Buffer.from(`<!doctype html><html lang="km"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>រកមិនឃើញទំព័រ · ព្រះគម្ពីរខ្មែរ</title>
<style>html{color-scheme:light dark;font:17px/1.9 "Kantumruy Pro","Noto Sans Khmer",system-ui,sans-serif;background:#fff;color:#16202e}body{margin:0;min-height:100dvh;display:grid;place-content:center;justify-items:center;gap:.4rem;padding:1.5rem;text-align:center}h1{font-size:1.25rem;font-weight:600;margin:0}p{margin:0;opacity:.72}a{margin-top:.9rem;padding:.55rem 1.1rem;border-radius:999px;background:#1f5fd0;color:#fff;text-decoration:none}a:focus-visible{outline:2px solid currentColor;outline-offset:3px}@media(prefers-color-scheme:dark){html{background:#0f1622;color:#e8eef8}a{background:#8fb6ff;color:#0f1622}}</style>
<h1>រកមិនឃើញទំព័រនេះទេ</h1><p lang="en">This page was not found.</p><a href="/">ត្រឡប់ទៅទំព័រដើម</a></html>`)
  return {br:pack(html,9),csp:"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",tag:'W/"'+hash(html).slice(0,16)+'"'} satisfies Page
})()

export function reviewerPage(){
  return finish(asset('ui/reviewer.html')
    .replace('/*FACES*/',()=>faces).replace('<!--FONTS-->',()=>preload)
    .replace('/*THEME*/',()=>asset('reader/theme.js')).replace('/*THEMES*/',()=>asset('reader/themes.css'))
    +'\n<!--'+asset('reader/kantumruy-pro.license')+'-->',false)
}

export function connection(reviewerEnabled:boolean){
  return finish(asset('ui/connect.html').replace('/*REVIEWER*/',String(reviewerEnabled))
    .replace('/*FACES*/',()=>faces).replace('<!--FONTS-->',()=>preload)
    .replace('/*THEME*/',()=>asset('reader/theme.js'))
    .replace('/*CSS*/',()=>asset('reader/themes.css')+'\n'+asset('ui/account.css'))
    .replace('/*ACCOUNT*/',()=>asset('reader/icons.js')+'\n'+asset('ui/account.js'))
    +'\n<!--'+asset('reader/lucide.license')+'-->\n<!--'+asset('reader/kantumruy-pro.license')+'-->',true)
}

const links=[['chatgpt','Khmer Bible for ChatGPT'],['support','Support'],['privacy','Privacy'],['terms','Terms']]
export function pluginPages(){
  const shell=asset('ui/plugin.html').replace('/*FACES*/',()=>faces).replace('<!--FONTS-->',()=>preload)
    .replace('/*THEME*/',()=>asset('reader/theme.js')).replace('/*THEMES*/',()=>asset('reader/themes.css'))
  return new Map(links.map(([slug,title])=>{
    const nav=links.map(([path,name])=>'<a href="/'+path+'"'+(path===slug?' aria-current="page"':'')+'>'+name+'</a>').join('')
    const html=shell.replace('<!--TITLE-->',title).replace('<!--NAV-->',nav).replace('<!--ARTICLE-->',()=>asset('ui/'+slug+'.html'))
    return ['/'+slug,publicPage(html+'\n<!--'+asset('reader/kantumruy-pro.license')+'-->',false)]
  }))
}
