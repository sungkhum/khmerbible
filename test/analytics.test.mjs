import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {frame,tag,hosts,mainSite} from '../dist/analytics.js'

function render(script,origin,{framed=false,navigator={}}={}){
  const added=[],container={append:node=>added.push(node)}
  const window={navigator,location:{origin,pathname:'/how-we-translate',search:'?q=private',hash:'#3:16'},
    document:{title:'Public page',referrer:'https://example.com/private',createElement:type=>({type}),head:container,body:container}}
  window.window=window
  window.top=framed?{}:window
  runInNewContext(script.slice('<script>'.length,-'</script>'.length),window)
  return {added,commands:Array.from(window.dataLayer??[],args=>Array.from(args))}
}

test('the first Analytics page view uses only the public URL or a site name',()=>{
  for(const kind of [undefined,'reader','review']){
    const {added,commands}=render(tag(kind),mainSite,{framed:!!kind})
    assert.equal(added.length,1)
    assert.equal(added[0].src,'https://www.googletagmanager.com/gtag/js?id=G-41W0XVBHSG')
    assert.deepEqual(commands.map(([name])=>name),['consent','set','js','config'])
    assert.equal(commands[0][2].ad_storage,'denied')
    const settings=commands[1][1]
    assert.equal(settings.page_location,kind?hosts[kind]+'/':mainSite+'/how-we-translate')
    assert.equal(settings.page_title,kind?'Khmer Bible '+kind:'Public page')
    assert.equal(settings.page_referrer,'')
    assert.equal(settings.allow_google_signals,false)
    assert.doesNotMatch(JSON.stringify(commands),/private|#3:16/)
  }
})

test('only the production reader and review desk embed their own fixed, referrer-free frame',()=>{
  for(const kind of ['reader','review']){
    const {added}=render(frame(kind),hosts[kind])
    assert.equal(added.length,1)
    assert.equal(added[0].type,'iframe')
    assert.equal(added[0].src,mainSite+'/_stats/'+kind)
    assert.equal(added[0].referrerPolicy,'no-referrer')
    assert.equal(added[0].hidden,true)
    assert.deepEqual(render(tag(kind),mainSite).added,[])
    for(const origin of ['null','http://localhost:8080',mainSite])assert.deepEqual(render(frame(kind),origin).added,[])
  }
  for(const navigator of [{globalPrivacyControl:true},{doNotTrack:'1'}]){
    assert.deepEqual(render(tag(),mainSite,{navigator}).added,[])
    assert.deepEqual(render(frame('reader'),hosts.reader,{navigator}).added,[])
  }
})
