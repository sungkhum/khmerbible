import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {codes,hash,load} from '../dist/artifacts.js'
import {createStudy} from '../dist/study.js'
import {exercise} from './client.mjs'
const {book}=load(),s=createStudy(book)
test('every Greek position has a Khmer phrase and a source',()=>{
  let tokens=0
  for(const [ref,v] of Object.entries(book.rows)){
    const a=s.explain(ref)
    assert(a.citation.greek.startsWith('https://'))
    assert(a.records[0].km&&a.records[0].en)
    for(const [j,t] of v.g.entries()){
      assert(v.p.some(([l,h,ids])=>h>l&&ids.includes(j+1)))
      assert.equal(!t[2],!!v.rp)
      tokens++
    }
  }
  assert.equal(tokens,15652)
  assert.equal(s.studyWord('8:11').lemmaCountInJohn,null)
  assert.equal(s.compare('3:1').earlier,null)
  assert.equal(s.compare('1:34').earlier,null)
  assert.equal(s.explain('1:34').focus.lemma,'ἐκλεκτός')
  assert.deepEqual(s.explain('1:34').related.map(x=>x.ref),['1:49'])
})
test('reference handling, missing evidence, Khmer, Greek and plain-language retrieval',()=>{
  assert.equal(s.ask('តើពាក្យនេះមានន័យអ្វីនៅយ៉ូហាន ៣:៨?').record.citation.ref,'3:8')
  for(const ref of ['1:1','1:34']){
    const quote=s.questions[ref].km.match(/«(.+?)»/)[1]
    assert(book.rows[ref].km.includes(quote))
  }
  assert.equal(s.ask('Why chosen instead of anointed?').refs[0],'1:34')
  assert.equal(s.ask('តើព្រះជាម្ចាស់បានជ្រើសរើសមានន័យថាព្រះអង្គជាព្រះគ្រីស្ទឬ?').refs[0],'1:34')
  // The record at 21:15 says how the draft treats the two verbs. 21:17 has the suggested question.
  assert.deepEqual(s.ask('What is the difference between agapao and phileo?').refs.slice(0,2),['21:15','21:17'])
  assert.equal(s.ask('Why is logos translated that way?').refs[0],'1:1')
  assert.equal(s.ask('Where are unicorns in John 1:18?').matchingRecordFields.length,0)
  assert(s.ask('Why “ព្រះបុត្រា” in John 1:18?').matchedPositions.length)
  assert.equal(s.ask('Why is my computer red?').status,'unknown')
  assert.equal(s.ask('What is πνεῦμα in 3:8?').matchedPositions.length,2)
  assert.equal(s.ask('1:18 and 1:34').status,'multiple')
  for(const q of ['Proverbs 3:5','Luke 1:18','1 John 3:8','John 99:1'])assert.equal(s.ask(q).status,'outside')
  assert.equal(s.search('λογος').total,s.search('λόγος').total)
  assert.equal(s.reference('__proto__'),null)
})
test('a question finds the alternatives recorded on a New Testament verse, as it does in the Hebrew books',()=>{
  const refs=(code,query,limit)=>createStudy(load(code).book).search(query,limit).hits.map(x=>x.ref)
  assert.deepEqual(refs('GAL','ធាតុ'),['4:3'])
  assert(refs('JHN','waiting for the water').includes('5:3'))
  assert(refs('HEB','covenant or will',2).includes('9:17'))
  assert(refs('MRK','accent').includes('14:70'))
})
test('stdio interoperability',()=>exercise())
test('HTTP interoperability and request limits',{timeout:25000},async t=>{
  const port=19000+process.pid%10000
  const p=spawn(process.execPath,['dist/http.js'],{env:{...process.env,PORT:String(port),BIND:'127.0.0.1',PUBLIC_ORIGIN:'',ACCOUNTS_DB:''}})
  t.after(()=>p.kill())
  const [line]=await once(p.stderr,'data')
  assert.match(line.toString(),/available/)
  const root='http://127.0.0.1:'+port
  assert.equal((await fetch(root+'/healthz')).status,200)
  const page=await fetch(root)
  assert.match(page.headers.get('content-security-policy'),/sha256-/)
  const html=await page.text()
  await t.test('Open Graph and X cards for every reader route',()=>checkSharing(root,page,html))
  await t.test('browser and home-screen icons',()=>checkIcons(root))
  assert.match(html,/askPanel/)
  for(const name of ['sky','sunrise','berry','ember','aurora'])assert.match(html,new RegExp('<symbol id="mark-'+name+'"'))
  assert.match(html,/class="bookTitle"/)
  assert.doesNotMatch(html,/class="scene"|id="grain"|<!--ART-->/)
  assert.match(html,/data:image\/svg\+xml;base64,/)
  for(const route of ['/logo.svg','/favicon.svg']){
    const response=await fetch(root+route)
    assert.equal(response.headers.get('content-type'),'image/svg+xml')
    const svg=await response.text()
    assert.match(svg,/^<svg/)
    assert.doesNotMatch(svg,/<image|<script/)
  }
  assert.equal((await fetch(root+'/study.json')).status,404)
  const url=root+'/mcp'
  const post=(body,headers={})=>fetch(url,{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream',...headers},body})
  assert.equal((await post('{}',{Origin:'https://untrusted.example'})).status,403)
  assert.equal((await post('x'.repeat(33000))).status,413)
  assert.equal((await fetch(url)).status,405)
  const legacy=await post(JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'legacy',version:'1'}}}))
  assert.equal(legacy.status,503) // No accounts configured. Never fall back to anonymous MCP.
})
async function checkIcons(root){
  for(const path of ['/','/dictionary']){
    const response=await fetch(root+path)
    const csp=response.headers.get('content-security-policy')
    assert.match(csp,/manifest-src 'self';/)
    assert.match(csp,/img-src 'self' data:;/)
    const head=(await response.text()).split('<script>',1)[0]
    assert.ok(head.includes('rel="manifest" href="/site.webmanifest"'))
    for(const file of ['apple-touch-icon.png','favicon.ico']){
      const v=head.split('href="/'+file+'?v=')[1]?.slice(0,12)
      assert.equal(v,hash(Buffer.from(await (await fetch(root+'/'+file+'?v='+v)).arrayBuffer())).slice(0,12),file)
    }
    assert.ok(head.includes('href="data:image/svg+xml;base64,'))
  }
  assert.equal((await fetch(root+'/manifest.json')).status,404)
  const manifest=await fetch(root+'/site.webmanifest')
  assert.equal(manifest.headers.get('content-type'),'application/manifest+json')
  const app=await manifest.json()
  assert.equal(app.start_url,'/')
  assert.equal(app.display,'standalone')
  assert.deepEqual(app.icons.map(i=>[i.sizes,i.purpose]),[
    ['192x192','any'],['512x512','any'],['512x512','maskable']
  ])
  for(const icon of [...app.icons,{src:'/apple-touch-icon.png',sizes:'180x180'}]){
    const response=await fetch(root+icon.src)
    assert.equal(response.headers.get('content-type'),'image/png')
    const png=Buffer.from(await response.arrayBuffer())
    if(icon.purpose)assert.equal(icon.src.split('?v=')[1],hash(png).slice(0,12),'Run scripts/icons.cjs')
    assert.equal(png.readUInt32BE(0),0x89504e47)
    assert.equal(png.readUInt32BE(16)+'x'+png.readUInt32BE(20),icon.sizes)
  }
  const response=await fetch(root+'/favicon.ico')
  assert.equal(response.headers.get('content-type'),'image/x-icon')
  const ico=Buffer.from(await response.arrayBuffer())
  assert.equal(ico.readUInt16LE(2),1)
  assert.equal(ico.readUInt16LE(4),3)
  assert.deepEqual([ico[6],ico[22],ico[38]],[16,32,48])
}
async function checkSharing(root,page,html){
  assert.match(html,/property="og:title" content="ព្រះគម្ពីរខ្មែរ · Khmer Bible"/)
  assert.match(page.headers.get('x-robots-tag'),/noindex/)
  const robots=await (await fetch(root+'/robots.txt')).text()
  assert.match(robots,/User-agent: \*\nDisallow: \//)
  assert.match(robots,/User-agent: facebookexternalhit[\s\S]+User-agent: Twitterbot[\s\S]+Allow: \//)
  const images=new Set()
  for(const code of codes){
    const response=await fetch(root+'/'+code,{headers:{'user-agent':'facebookexternalhit/1.1'}})
    const head=(await response.text()).split('<script>',1)[0]
    assert.ok(head.includes('rel="manifest" href="/site.webmanifest"'),code)
    const tags=Object.fromEntries([...head.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]+)">/g)].map(([,k,v])=>[k,v]))
    const origin=process.env.PUBLIC_ORIGIN||'https://khmerbible.com'
    assert.equal(tags['og:url'],origin+'/'+(code==='JHN'?'':code))
    assert.ok(head.includes('<link rel="canonical" href="'+tags['og:url']+'">'))
    if(code!=='JHN')assert.ok(tags['og:title'].includes(book.catalog[code].title))
    assert.equal(tags['twitter:card'],'summary_large_image')
    assert.equal(tags['og:locale'],'km_KH')
    for(const key of ['title','description','image','image:alt']){
      assert.ok(tags['og:'+key])
      assert.equal(tags['og:'+key],tags['twitter:'+key])
    }
    const url=new URL(tags['og:image'])
    assert.equal(url.origin,origin)
    const image=await fetch(root+url.pathname+url.search)
    assert.equal(image.status,200)
    assert.equal(image.headers.get('content-type'),'image/jpeg')
    const bytes=Buffer.from(await image.arrayBuffer())
    assert.equal(url.searchParams.get('v'),hash(bytes).slice(0,12))
    assert.equal(bytes.readUInt16BE(0),0xffd8)
    const frame=bytes.indexOf(Buffer.from([0xff,0xc0]))
    assert.ok(frame>0)
    assert.equal(bytes.readUInt16BE(frame+5),630)
    assert.equal(bytes.readUInt16BE(frame+7),1200)
    images.add(url.href)
  }
  assert.equal(images.size,codes.length)
  assert.equal((await fetch(root+'/share/unknown.jpg')).status,404)
}
test('every color theme retains contrast in light and dark',async()=>{
  const {readFileSync}=await import('node:fs')
  const css=readFileSync('reader/themes.css','utf8')
  function luminance(hex){
    if(hex.length===3)hex=hex.replace(/./g,c=>c+c)
    const rgb=hex.match(/../g).map(t=>parseInt(t,16)/255)
    return rgb.map(t=>t<=.04045?t/12.92:((t+.055)/1.055)**2.4).reduce((sum,t,i)=>sum+t*[.2126,.7152,.0722][i],0)
  }
  const script=readFileSync('reader/theme.js','utf8').match(/const themes=\{([^}]+)\}/)[1]
  const names=[...script.matchAll(/(\w+):/g)].map(m=>m[1])
  assert.deepEqual(names,['sky','sunrise','berry','ember','aurora'])
  const blocks=names.flatMap(name=>['',".dark"].map(mode=>'\n:root'+mode+(name==='sky'?'':'[data-theme='+name+']')+'{'))
  let roles
  for(const name of blocks){
    assert.equal(css.split(name).length,2,name)
    const block=css.split(name)[1].split('}')[0]
    const values=Object.fromEntries([...block.matchAll(/--(\w+):#([\da-f]+)/gi)].map(m=>[m[1],luminance(m[2])+.05]))
    // A role missing from one theme would silently fall back to Sky.
    assert.deepEqual(Object.keys(values),roles??=Object.keys(values),name)
    const against=(fg,bg)=>Math.max(values[fg]/values[bg],values[bg]/values[fg])
    // White labels on the button and side rail, including a control with a 10% white fill.
    for(const [gradient,veil] of [['button',0],['spine',25/255]]){
      const stops=[...block.split('--'+gradient+':')[1].split(/[;\n]/)[0].matchAll(/#([\da-f]{6})/gi)].map(m=>m[1])
      assert(stops.length>1)
      for(const stop of stops){
        const fill=stop.replace(/../g,t=>Math.round(parseInt(t,16)*(1-veil)+255*veil).toString(16).padStart(2,'0'))
        assert(1.05/(luminance(fill)+.05)>=4.5,name+gradient+stop)
      }
    }
    // Lines that carry meaning need 3:1 against what they sit on.
    for(const [fg,bg] of [['underline','highlight'],['underline','paper'],['active','surface'],['active','paper'],['accent','highlight']])assert(against(fg,bg)>=3,name+fg+bg)
    assert(against('paper','blue')>=4.5)
    for(const fg of ['ink','muted','accent','blue'])for(const bg of ['paper','tint','surface','wash']){
      assert(Math.max(values[fg]/values[bg],values[bg]/values[fg])>=4.5,name+fg+bg)
    }
    assert(Math.max(values.ink/values.highlight,values.highlight/values.ink)>=4.5)
  }
})
test('John 1:3–4 closes the creation sentence while preserving the Greek and both punctuation analyses',()=>{
 const three=s.explain('1:3'),four=s.explain('1:4')
 assert(three.km.endsWith('បង្កើតឡើយ។'))
 assert(three.greek.includes('ὃ γέγονεν'))
 assert(four.km.startsWith('នៅក្នុងព្រះអង្គមានជីវិត ហើយ'))
 assert(three.related.some(e=>e.ref==='1:4'))
 assert(four.related.some(e=>e.ref==='1:3'))
 assert.equal(s.compare('1:3').previous,undefined)
 for(const ref of ['1:3','1:4'])assert(book.rows[ref].issues.some(i=>i.kind==='punctuation'&&i.alternative.km&&i.reason.en))
 assert(s.studyWord('1:3',12).word.khmer[0].includes('កើតមក'))
})
