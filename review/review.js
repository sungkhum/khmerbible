// The review site: read a chapter, tap a verse, say what you noticed.
//
// THE SEAM FOR LATER FILES (review/desk.js is joined after this one, in the
// same <script>). Everything below is a plain top-level name:
//
//  views              {name:(root,params)=>void}. The router looks a view up by
//                     name each time it navigates, so assigning views.queue or
//                     views.people later is enough. root arrives empty.
//  verseExtras        [(container,verse,context)=>void]. Called each time a
//                     verse's panel is drawn and whenever its responses or the
//                     signed-in user change. container is empty and sits below
//                     the person's own responses and above the evidence.
//                     context: {book,chapter,passage,mine,all,signoffs,user,
//                     refresh(),reload()}. refresh() draws the extras again from
//                     the same data; reload() fetches the chapter again and
//                     draws everything in place. all and signoffs are undefined
//                     for people who are not editors.
//  navItems           [{path,label,icon,show(user)}] in the rail and the menu.
//                     Call drawNav() after changing it.
//  navigate(path,state) opens an address in this page. Real links such as
//                     link('…','/queue?status=open') are handled for you.
//                     params for the simple views is {query:URLSearchParams}.
//  page(root,title,lead) a scrolling page with its heading; returns the
//                     <article> to fill. setTitle(text) names the tab.
//  el(tag,text,cls)  btn(text,fn,cls,icon)  link(text,href,cls,icon)
//  num(x)  books / bookOf(code)  addr(code,ref)  placeURL(code,ref)
//  categories  statuses  tag(text,tone)  pair({km,en})  langPills()
//  diff(before,after,{spaces})  diffView(parts)  changeView(before,after)
//  responseCard(item,{place,actions}) one response with its diff and outcome
//  sheet(title,build,{onclose}) → <dialog>; a bottom sheet on phones
//  toast(text,{label,action})  explain(error) → a Khmer sentence
//  loadChapter(code,chapter,fresh)  forget(code?) drop cached chapters and
//                     progress after a change made elsewhere.

paths.menu='M4 6h16M4 12h16M4 18h16'
paths.home='M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z'
paths.undo='M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11'
paths.help='M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01'

// ---- Small helpers -------------------------------------------------------
const $=id=>document.getElementById(id)
const num=x=>String(x).replace(/\d/g,c=>'០១២៣៤៥៦៧៨៩'[c])
const phone=matchMedia('(max-width:820px)')
const calm=matchMedia('(prefers-reduced-motion:reduce)')
function el(tag,text,cls){const x=document.createElement(tag);if(text!==undefined&&text!==null)x.textContent=text;if(cls)x.className=cls;return x}
function btn(text,fn,cls,ic){const b=el('button',undefined,cls);b.type='button';if(ic)b.append(icon(ic));if(text)b.append(el('span',text));b.onclick=fn;return b}
function link(text,href,cls,ic){const a=el('a',undefined,cls);a.href=href;if(ic)a.append(icon(ic));a.append(el('span',text));return a}
function away(text,href,cls){const a=link(text,href,cls,'open');a.target='_blank';a.rel='noopener noreferrer';return a}
const on=(b,v)=>{b.setAttribute('aria-pressed',String(!!v));return b}
const tag=(text,tone)=>el('span',text,'tag'+(tone?' '+tone:''))
const hidden=text=>el('span',text,'sr')
function forgetPref(key){try{localStorage.removeItem('jn8.'+key)}catch{}}
const session={
 get(key){try{return JSON.parse(sessionStorage.getItem(key))}catch{return null}},
 set(key,value){try{value===null?sessionStorage.removeItem(key):sessionStorage.setItem(key,JSON.stringify(value))}catch{}},
}

// The catalog keeps its export order. Read the Old Testament first.
const oldOrder=['GEN','EXO','RUT','JOL','OBA','JON','NAM','HAB','ZEP','HAG','MAL']
const books=[...SITE.books].sort((a,b)=>b.old-a.old||(a.old?oldOrder.indexOf(a.code)-oldOrder.indexOf(b.code):0))
const bookOf=code=>books.find(b=>b.code===code)
const addr=(code,ref)=>bookOf(code).title+' '+num(ref)
const placeURL=(code,ref)=>'/'+code+'#'+ref
const readerURL=(code,ref,rest='')=>SITE.sites.reader+'/'+(code==='JHN'?'':code)+'#'+ref+rest

const categories={
 meaning:{label:'អត្ថន័យ',en:'Meaning',hint:'ន័យខុសពីដើម ឬមានថែមមានខ្វះ។',ask:'ត្រង់ណាខុស? អ្នកយល់ថាគួរមានន័យដូចម្ដេច?',needs:true},
 unclear:{label:'ពិបាកយល់',en:'Unclear',hint:'ខ្ញុំត្រូវអានពីរដងទើបយល់។',ask:'ត្រង់ណាដែលធ្វើឲ្យអ្នកស្ទាក់?'},
 unnatural:{label:'មិនធម្មជាតិ',en:'Unnatural',hint:'យើងមិននិយាយបែបនេះទេ។',ask:'ធម្មតាអ្នកនិយាយដូចម្ដេច?'},
 register:{label:'កម្រិតគោរព',en:'Register',hint:'រាជសព្ទ ពាក្យសាសនា ឬពាក្យគួរសម មិនត្រូវកម្រិត។',ask:'ពាក្យណា ហើយគួរប្រើពាក្យអ្វី?'},
 term:{label:'ពាក្យគន្លឹះ',en:'Key term',hint:'ពាក្យសំខាន់ក្នុងព្រះគម្ពីរមិនត្រឹមត្រូវ ឬប្រើមិនដូចគ្នា។',ask:'ពាក្យណា? អ្នកឃើញប្រើខុសគ្នានៅកន្លែងណា?'},
 spelling:{label:'អក្ខរាវិរុទ្ធ',en:'Spelling',hint:'អក្សរ ដកឃ្លា ឬវណ្ណយុត្តិខុស។',ask:'អក្សរ ឬសញ្ញាណាខុស?'},
 other:{label:'ផ្សេងទៀត',en:'Other',hint:'អ្វីផ្សេងទៀតដែលអ្នកកត់សម្គាល់ឃើញ។',ask:'សូមប្រាប់យើងថាអ្នកឃើញអ្វី។',needs:true},
}
const kinds={ok:['អានទៅល្អ','check'],issue:['មានបញ្ហា','flag'],suggestion:['ស្នើពាក្យ','pencil']}
const statuses={
 open:{label:'កំពុងរង់ចាំ',tone:''},
 accepted:{label:'បានទទួលយក',tone:'good'},
 changed:{label:'បានទទួលយកដោយកែសម្រួល',tone:'good'},
 declined:{label:'មិនបានប្រើ',tone:'plain'},
 duplicate:{label:'ស្ទួន',tone:'plain'},
 withdrawn:{label:'បានដកវិញ',tone:'plain'},
}

const messages={
 offline:'មិនមានអ៊ីនធឺណិត។ សូមភ្ជាប់ រួចព្យាយាមម្ដងទៀត។',
 server:'គេហទំព័រមិនទាន់ឆ្លើយតបទេ។ សូមរង់ចាំបន្តិច រួចព្យាយាមម្ដងទៀត។',
 slow:'សូមរង់ចាំមួយភ្លែត រួចព្យាយាមម្ដងទៀត។',
 daily:'ថ្ងៃនេះអ្នកបានផ្ញើមតិច្រើនហើយ។ អរគុណ! សូមបន្តនៅថ្ងៃស្អែក។',
 changed:'ពាក្យក្នុងខនេះទើបតែបានកែ។ សូមអានពាក្យថ្មី រួចផ្ញើម្ដងទៀត។',
 signin:'មិនទាន់រួចទេ។ សូមចូលប្រើម្ដងទៀត។',
 decided:'អ្នកកែសម្រួលបានសម្រេចរួចហើយ ដូច្នេះមិនអាចដកវិញបានទេ។',
 comment:'សូមសរសេរពន្យល់បន្តិច។',
 proposal:'ពាក្យដែលអ្នកស្នើនៅដូចពាក្យក្នុងខនេះ។ សូមកែពាក្យ រួចផ្ញើម្ដងទៀត។',
 failed:'មានបញ្ហាមួយ។ សូមព្យាយាមម្ដងទៀត។',
}
// No connection, a site that does not answer and a site asking for a pause are
// three different things to someone deciding what to do next.
function explain(e){
 if(e.status===0)return messages[navigator.onLine===false?'offline':'server']
 if(e.status>=500)return messages.server
 if(e.status===429)return messages[e.code==='daily'?'daily':'slow']
 return e.code!=='failed'&&messages[e.code]||messages[{401:'signin',409:'changed'}[e.status]]||messages.failed
}

// Khmer first. Each bilingual record holds both languages and the page shows
// the ones the reader chose, so switching never redraws or loses the place.
function pair(record,cls){
 const box=el('div',undefined,'pair'+(cls?' '+cls:''))
 for(const code of ['km','en'])if(record?.[code]){const p=el('p',record[code]);p.lang=code;box.append(p)}
 return box
}
function setLang(value){
 document.documentElement.dataset.lang=value;prefs('lang',value)
 for(const b of document.querySelectorAll('.pills button'))on(b,b.dataset.lang===value)
}
function langPills(){
 const box=el('div',undefined,'pills')
 box.setAttribute('role','group');box.ariaLabel='ភាសានៃការពន្យល់'
 for(const [key,label] of [['km','ខ្មែរ'],['en','EN'],['both','ទាំងពីរ']]){
  const b=on(btn(label,()=>setLang(key)),document.documentElement.dataset.lang===key)
  b.dataset.lang=key;box.append(b)
 }
 return box
}

// A quick second tap must not land on something the first one brought up.
const pause=700
function guarded(fn){
 let last=performance.now()
 return ()=>{const now=performance.now(),soon=now-last<pause;last=now;if(!soon)fn()}
}

let toastTimer
function toast(text,{label,action}={}){
 const box=$('toast')
 box.replaceChildren(el('span',text))
 if(action)box.append(btn(label,guarded(()=>{box.classList.remove('visible');action()})))
 box.classList.add('visible')
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>box.classList.remove('visible'),action?7000:3200)
}

// Follow the finger, then let a transition finish. A flick or a long pull
// closes; pulling back up cancels.
function dragToClose(box,handle,close){
 let id,from,start,last,speed,shift
 handle.addEventListener('pointerdown',e=>{
  if(!phone.matches||e.button||id!==undefined||e.target.closest('button,a'))return
  // Catch the sheet where it is now, even part-way through closing.
  start=new DOMMatrixReadOnly(getComputedStyle(box).transform).m42
  id=e.pointerId;from=e.clientY;shift=start;speed=0;last=[from,performance.now()]
  handle.setPointerCapture(id);box.classList.add('dragging')
 })
 handle.addEventListener('pointermove',e=>{
  if(e.pointerId!==id)return
  const now=performance.now()
  if(e.clientY!==last[0]){speed=(e.clientY-last[0])/Math.max(now-last[1],8);last=[e.clientY,now]}
  shift=start+e.clientY-from
  box.style.transform='translateY('+(shift<0?shift*.12:shift)+'px)'
 })
 const finish=e=>{
  if(e.pointerId!==id)return
  id=undefined
  if(performance.now()-last[1]>50)speed=0
  const leave=e.type!=='pointercancel'&&speed>-.11&&(shift>box.offsetHeight*.4||speed>.5)
  box.classList.remove('dragging')
  if(leave){
   box.style.transitionDuration=Math.max(120,Math.min(240,(box.offsetHeight-shift)/Math.max(speed,.5)))+'ms'
   setTimeout(()=>{box.style.transitionDuration=''},260)
   close()
  }
  box.style.transform=''
 }
 handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish)
}
// A dialog that rises from the bottom on phones. The browser returns focus.
function sheet(title,build,{onclose}={}){
 const box=el('dialog',undefined,'sheet'),head=el('div',undefined,'sheetHead'),h=el('h2',title)
 h.id='sheet'+(sheet.count=(sheet.count||0)+1);box.setAttribute('aria-labelledby',h.id)
 const x=btn('',()=>box.close(),'square','x');x.ariaLabel='បិទ'
 head.append(h,x)
 const body=el('div',undefined,'sheetBody')
 box.append(head,body)
 build(body,box)
 box.addEventListener('click',e=>{if(e.target===box)box.close()})
 box.addEventListener('close',()=>{onclose?.();setTimeout(()=>box.remove(),300)})
 dragToClose(box,head,()=>box.close())
 document.body.append(box);box.showModal()
 return box
}

// ---- Word-level comparison -----------------------------------------------
// Khmer writes no spaces between words, so ask the browser for word breaks.
// A piece never starts with a mark or a subscript: that would split a letter.
const breaks=globalThis.Intl?.Segmenter?new Intl.Segmenter('km',{granularity:'word'}):null
const letters=globalThis.Intl?.Segmenter?new Intl.Segmenter('km',{granularity:'grapheme'}):null
// Characters nobody can see. The server judges a suggestion by the same rule.
const unseen=/[\u200b-\u200d\u2060\ufeff]/g
const visible=text=>text.replace(unseen,'').replace(/\s+/g,' ').trim()
const clusters=text=>letters?Array.from(letters.segment(text),s=>s.segment):text.match(/\P{M}(?:\u17d2\p{L}|\p{M})*|\p{M}+/gsu)||[]
function pieces(text,spaces){
 const source=spaces?text:text.replace(unseen,'')
 const parts=(breaks?Array.from(breaks.segment(source),s=>s.segment):clusters(source))
  // Without a Khmer dictionary a browser returns whole clauses.
  .flatMap(s=>s.length>30?clusters(s):[s])
  .flatMap(s=>s.split(/([\u200b-\u200d\u2060\ufeff])/)).filter(Boolean)
 const joined=[]
 for(const part of parts){
  if(joined.length&&(/^\p{M}/u.test(part)||joined.at(-1).endsWith('\u17d2')))joined[joined.length-1]+=part
  else joined.push(part)
 }
 return joined
}
// Returns [{type:'same'|'del'|'add',text}]. Invisible characters count
// only when {spaces:true}.
function diff(before,after,{spaces=false}={}){
 const a=pieces(before,spaces),b=pieces(after,spaces)
 const best=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1))
 for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)
  best[i][j]=a[i]===b[j]?best[i+1][j+1]+1:Math.max(best[i+1][j],best[i][j+1])
 // Collect each change as one removal followed by one addition.
 const parts=[];let del='',add=''
 const flush=()=>{
  if(del===add){if(del)parts.push({type:'same',text:del})}
  else{if(del)parts.push({type:'del',text:del});if(add)parts.push({type:'add',text:add})}
  del=add=''
 }
 let i=0,j=0
 while(i<a.length||j<b.length){
  if(i<a.length&&j<b.length&&a[i]===b[j]){
   // A lone space or mark between two changes reads better as part of them.
   const bridge=(del||add)&&/^[\s។,៖«»]+$/u.test(a[i])&&i+1<a.length&&j+1<b.length&&a[i+1]!==b[j+1]
   if(bridge){del+=a[i];add+=b[j]}
   else{flush();parts.push({type:'same',text:a[i]})}
   i++;j++
  }else if(j>=b.length||(i<a.length&&best[i+1][j]>=best[i][j+1]))del+=a[i++]
  else add+=b[j++]
 }
 flush()
 return parts.reduce((list,p)=>{const last=list.at(-1);if(last?.type===p.type)last.text+=p.text;else list.push({...p});return list},[])
}
const differs=parts=>parts.some(p=>p.type!=='same')
function diffView(parts){
 const p=el('p',undefined,'diff');p.lang='km'
 for(const {type,text} of parts){
  // Give an invisible space a visible stand-in when it is the change.
  const shown=type==='same'?text:text.replace(unseen,'┊')
  if(type==='same')p.append(shown)
  else{const x=el(type==='del'?'del':'ins');x.append(hidden(type==='del'?' ដកចេញ៖ ':' ដាក់ចូល៖ '),shown);p.append(x)}
 }
 return p
}
const changeView=(before,after)=>{
 let parts=diff(before,after)
 if(!differs(parts))parts=diff(before,after,{spaces:true})
 return diffView(parts)
}

// ---- Data ----------------------------------------------------------------
const chapters=new Map()   // 'JHN 3' → {passage,mine,all,signoffs}
const loading=new Map()
let progressData,progressAt=0
function forget(code){
 for(const key of chapters.keys())if(!code||key.startsWith(code+' '))chapters.delete(key)
 progressAt=0
}
function loadChapter(code,chapter,fresh){
 const key=code+' '+chapter
 if(!fresh&&chapters.has(key))return Promise.resolve(chapters.get(key))
 if(!fresh&&loading.has(key))return loading.get(key)
 const work=account.call('/api/review/passage?book='+code+'&chapter='+chapter).then(data=>{
  if(loading.get(key)===work)chapters.set(key,data)
  if(chapters.size>12)chapters.delete(chapters.keys().next().value)
  return data
 }).finally(()=>{if(loading.get(key)===work)loading.delete(key)})
 loading.set(key,work)
 return work
}
async function loadProgress(){
 if(progressData&&Date.now()-progressAt<30000)return progressData
 progressData=(await account.call('/api/review/progress')).books;progressAt=Date.now()
 return progressData
}

// Chapters read to the end, kept on this device.
const readChapters=code=>{const list=prefs('review.read.'+code);return new Set(Array.isArray(list)?list:[])}
function markRead(code,chapter){
 const list=readChapters(code)
 if(!list.has(chapter)){list.add(chapter);prefs('review.read.'+code,[...list])}
}
function lastPlace(){
 const place=prefs('review.place')
 if(!Array.isArray(place)||!bookOf(place[0])||!/^[1-9]\d*:[1-9]\d*$/.test(place[1]))return null
 return Number(place[1].split(':')[0])<=bookOf(place[0]).chapters?place:null
}
const draftKey=(code,ref)=>'review.draft.'+code+'.'+ref

const signInReason='ចូលប្រើ ដើម្បីផ្ញើមតិរបស់អ្នកទៅអ្នកកែសម្រួល។'
// Ask for sign-in only when it is needed, then carry on with the same action.
// A sign-in that leaves the page finds the action again when it comes back.
async function signedIn(pending){
 await account.ready
 if(account.user)return account.user
 // The first question about who is here may have found no network.
 if(!account.enabled&&!await account.refresh()&&!account.enabled)throw Object.assign(Error('offline'),{status:0,code:'offline'})
 if(account.user)return account.user
 session.set('review.pending',pending?{...pending,at:Date.now()}:null)
 const user=await account.require(signInReason)
 session.set('review.pending',null)
 return user
}
// A session can end while the page is open. Ask for sign-in, then try once more.
async function authorized(path,body,pending,again){
 try{return await account.call(path,body)}
 catch(e){
  if(e.status!==401||again)throw e
  await account.refresh()
  if(await signedIn(pending))return authorized(path,body,pending,true)
  throw e
 }
}
const sendResponse=async payload=>(await authorized('/api/review/feedback',payload,payload)).feedback
const payloadOf=f=>Object.fromEntries(['book','ref','hash','kind','category','comment','proposal','start','end'].filter(k=>f[k]!==null&&f[k]!==undefined).map(k=>[k,f[k]]))

// ---- Views and routes ----------------------------------------------------
const views={},verseExtras=[]
const navItems=[
 {path:'/',label:'កណ្ឌ',icon:'home'},
 {path:'/mine',label:'មតិរបស់ខ្ញុំ',icon:'note'},
 {path:'/guide',label:'របៀបពិនិត្យ',icon:'help'},
 {path:'/queue',label:'បញ្ជីមតិ',icon:'inbox',show:user=>!!user?.approve},
 {path:'/people',label:'សមាជិក',icon:'users',show:user=>!!user?.admin},
]
const unbuilt=title=>root=>{page(root,title).append(el('p','ផ្នែកនេះមិនទាន់រៀបចំរួចទេ។','lead'),el('p','Not built yet.','mini'))}
views.queue=unbuilt('បញ្ជីមតិ')
views.people=unbuilt('សមាជិក')

const setTitle=text=>{document.title=(text?text+' · ':'')+'ពិនិត្យព្រះគម្ពីរ'}
function page(root,title,lead){
 const scroller=el('div',undefined,'scroll'),box=el('article',undefined,'page')
 scroller.dataset.scroll=''
 box.append(el('h1',title));if(lead)box.append(el('p',lead,'lead'))
 scroller.append(box);root.append(scroller)
 setTitle(title)
 return box
}
let mounted
const decodeHash=hash=>{try{return decodeURIComponent(hash.slice(1))}catch{return hash.slice(1)}}
function parse(){
 const path=location.pathname.replace(/\/+$/,'')||'/'
 const code=path.match(/^\/([a-z1-3]{3})$/i)?.[1].toUpperCase()
 if(code&&bookOf(code)){
  const asked=decodeHash(location.hash),[,c,v]=asked.match(/^([1-9]\d*)(?::([1-9]\d*))?$/)||(asked?[]:[0,1])
  const chapter=Number(c),verse=Number(v||1)
  if(!(chapter<=bookOf(code).chapters))return {name:'missing',book:code,asked}
  // Chapter links also use verse one. Open it for an explicit verse review.
  const review=new URLSearchParams(location.search).get('action')==='review'
  return {name:'book',book:code,chapter,ref:chapter+':'+verse,open:history.state?.open??(verse>1||review)}
 }
 return {name:path==='/'?'home':path.slice(1).toLowerCase(),query:new URLSearchParams(location.search)}
}
const scrollerNow=()=>$('app').querySelector('[data-scroll]')
function route(first){
 const params=parse(),{name}=params,root=$('app')
 const same=mounted===name&&name==='book'
 if(!same){
  leaveBook()
  root.replaceChildren();root.className='view-'+name;mounted=name
 }
 ;(views[name]||views.home)(root,params)
 drawNav()
 if(!same){
  const scroller=scrollerNow()
  if(scroller&&name!=='book')scroller.scrollTop=history.state?.scroll||0
  if(!first)root.focus({preventScroll:true})
 }
}
function keepScroll(){
 const scroller=scrollerNow()
 if(scroller)history.replaceState({...history.state,scroll:scroller.scrollTop},'')
}
function navigate(path,state={}){
 keepScroll()
 history.pushState(state,'',path)
 route()
}
addEventListener('popstate',()=>route())
document.addEventListener('click',e=>{
 const a=e.target.closest?.('a[href]')
 if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.target||a.hasAttribute('download'))return
 const url=new URL(a.href)
 if(url.origin!==location.origin||/^\/api\//.test(url.pathname))return
 e.preventDefault()
 if(a.classList.contains('skip')){$('app').focus();return}
 a.closest('dialog')?.close()
 navigate(url.pathname+url.search+url.hash,a.dataset.closed===undefined?{}:{open:false})
})

function drawNav(){
 const here=mounted==='home'?'/':'/'+mounted
 const items=navItems.filter(item=>!item.show||item.show(account.user))
 $('nav').replaceChildren(...items.map(item=>{
  const a=link(item.label,item.path,'tool',item.icon)
  if(item.path===here)a.setAttribute('aria-current','page')
  return a
 }))
 return items
}
function drawWho(user){
 const b=$('who')
 b.style.visibility=account.enabled?'visible':'hidden'
 b.replaceChildren(icon('user'),el('span',user?(user.name||'គណនី'):'ចូលប្រើ'))
 b.ariaLabel=user?'គណនី'+(user.name?' · '+user.name:''):'ចូលប្រើ'
 b.classList.toggle('known',!!user)
}

// ---- Book list and chapter map -------------------------------------------
function chapterCell(book,c,read,counts){
 const a=el('a',num(c),'cell');a.href=placeURL(book.code,c+':1')
 const paint=counts=>{
  const [verses,seen,mine,approved]=counts||[1,0,0,0]
  const said=[book.title+' ជំពូក '+num(c)]
  const done=read.has(c)||mine>0
  if(done){a.dataset.mine='';said.push(mine?'ខ្ញុំបានផ្ដល់មតិលើ '+num(mine)+' ខ':'ខ្ញុំបានអាន')}
  if(seen){a.dataset.seen='';said.push('មានអ្នកអានហើយ')}
  if(approved&&approved===verses){a.dataset.approved='';if(!a.querySelector('svg'))a.append(icon('check'));said.push('បានអនុម័ត')}
  a.ariaLabel=said.join(' · ')
 }
 paint(counts)
 return [a,paint]
}
function bookList(root,{current,chapter}={}){
 const box=el('div',undefined,'library'),painters=[]
 for(const old of [true,false]){
  const part=el('section');part.append(el('h2',old?'សញ្ញាចាស់':'សញ្ញាថ្មី','testament'))
  for(const book of books.filter(b=>b.old===old)){
   const d=el('details',undefined,'book'),s=el('summary'),bar=el('i',undefined,'bar')
   d.name=current?'pick':'books'
   bar.append(el('b'))
   s.append(el('span',book.title,'bookName'),el('small',num(book.chapters)+' ជំពូក'),icon('down'),bar)
   d.append(s)
   let paintCells=[]
   const fill=()=>{
    if(d.childElementCount>1)return
    const grid=el('div',undefined,'cells'),read=readChapters(book.code),counts=progressData?.[book.code]?.chapters
    for(let c=1;c<=book.chapters;c++){
     const [cell,paint]=chapterCell(book,c,read,counts?.[c-1])
     if(book.code===current&&c===chapter)cell.setAttribute('aria-current','true')
     grid.append(cell);paintCells.push(paint)
    }
    d.append(grid)
   }
   d.addEventListener('toggle',()=>{if(d.open)fill()})
   if(book.code===current){fill();d.open=true}
   painters.push(all=>{
    const total=all[book.code];if(!total)return
    bar.firstChild.style.transform='scaleX('+(total.mine/total.verses)+')'
    if(total.mine)s.title='ខ្ញុំបានផ្ដល់មតិលើ '+num(total.mine)+' ក្នុង '+num(total.verses)+' ខ'
    paintCells.forEach((paint,i)=>paint(total.chapters[i]))
   })
   part.append(d)
  }
  box.append(part)
 }
 const key=el('p',undefined,'key')
 for(const [cls,text] of [['mine','ខ្ញុំបានអាន'],['seen','មានអ្នកអាន'],['approved','បានអនុម័ត']]){
  const item=el('span');item.append(el('i',undefined,cls),text);key.append(item)
 }
 key.querySelector('.approved').append(icon('check'))
 root.append(key,box)
 loadProgress().then(all=>painters.forEach(paint=>paint(all)),()=>{})
}

function intro(){
 if(prefs('review.intro'))return null
 const box=el('section',undefined,'intro'),steps=el('ol')
 box.append(el('h2','សូមស្វាគមន៍'))
 for(const [title,text] of [
  ['នេះជាសេចក្ដីព្រាង','អត្ថបទរៀបចំដោយមានជំនួយពីបញ្ញាសិប្បនិម្មិត ហើយត្រូវការភ្នែកអ្នកអានខ្មែរ។'],
  ['អានឮៗ','អានមួយជំពូកដូចអ្នកអានឲ្យគេស្ដាប់។ កុំទាន់រកកំហុស។'],
  ['ប្រាប់យើងអ្វីដែលអ្នកកត់សម្គាល់','ចុចលើខមួយ។ មិនចាំបាច់ចេះភាសាក្រិក ឬហេព្រើរទេ។'],
 ]){const li=el('li');li.append(el('b',title),el('span',text));steps.append(li)}
 const row=el('div',undefined,'row')
 row.append(btn('យល់ហើយ',()=>{prefs('review.intro',true);box.remove()},'primary'),link('មើលរបៀបពិនិត្យ','/guide','quiet'))
 box.append(steps,row)
 return box
}
// An address that names a chapter or verse this book does not have.
views.missing=(root,{book,asked,chapter})=>{
 const {title,chapters:count}=bookOf(book)
 const box=page(root,'រកមិនឃើញ '+title+(/^[\d:]{1,9}$/.test(asked)?' '+num(asked):''),chapter
  ?'ជំពូកទី'+num(chapter)+' គ្មានខនេះទេ។ សូមបើកជំពូកនោះ ឬជ្រើសជំពូកផ្សេង។'
  :'កណ្ឌនេះមាន '+num(count)+' ជំពូក។ សូមជ្រើសជំពូកមួយ។')
 if(chapter)box.append(link(title+' '+num(chapter),placeURL(book,chapter+':1'),'primary openChapter','arrow'))
 bookList(box,{current:book,chapter})
}
function showMissing(params){
 leaveBook()
 const root=$('app')
 root.replaceChildren();root.className='view-missing';mounted='missing'
 views.missing(root,params);drawNav();root.focus({preventScroll:true})
}
views.home=root=>{
 const box=page(root,'ពិនិត្យព្រះគម្ពីរ','អានព្រះគម្ពីរជាភាសាខ្មែរ ហើយប្រាប់យើងកន្លែងណាដែលអានមិនទាន់រលូន។')
 setTitle('')
 box.classList.add('homePage')
 box.append(el('p','សេចក្ដីព្រាងទី'+num(SITE.edition)+' · រង់ចាំការពិនិត្យ','draft'))
 const hello=intro();if(hello)box.append(hello)
 const place=lastPlace(),[code,ref]=place||['JHN','1:1']
 const go=el('a',undefined,'resume');go.href=placeURL(code,ref);go.dataset.closed=''
 const words=el('span');words.append(el('small',place?'បន្តពីកន្លែងដែលឈប់':'ចាប់ផ្ដើមអាន'),el('b',addr(code,place?ref:'1')))
 go.append(words,icon('arrow'))
 box.append(go);bookList(box)
}

// ---- Reading a chapter ---------------------------------------------------
// here holds the open book: its place, loaded data, the chosen phrase and the
// response being written.
let here=null
function leaveBook(){
 if(!here)return
 here.watch?.disconnect()
 document.body.classList.remove('open','typing');document.documentElement.style.removeProperty('--sheet')
 here=null
}
function original(){return !!prefs('review.original')}

views.book=(root,{book,chapter,ref,open})=>{
 if(!here)mountBook(root)
 const moved=here.book!==book||here.chapter!==chapter
 if(moved){
  Object.assign(here,{book,chapter,ref:null,data:null,pick:null,form:null})
  drawHeading();drawWaiting()
  const key=book+' '+chapter,ready=chapters.get(key)
  const settle=data=>{
   if(here?.book!==book||here.chapter!==chapter)return
   here.data=data;drawChapter()
   // They may have closed the sheet while the chapter was on its way.
   open&&=document.body.classList.contains('open')
   if(!verseOf(ref)){showMissing({book,chapter,asked:ref});return}
   if(open)choose(ref,{at:'top'})
   else{
    choose(null)
    const y=history.state?.scroll
    if(y!==undefined)here.reading.scrollTop=y
    else if(!ref.endsWith(':1'))showVerse(ref,'top')
   }
   rememberPlace();resumePending();prefetch()
  }
  if(open)waitPanel(ref);else{choose(null);clearFoot()}
  if(ready)settle(ready)
  else{
   here.reading.scrollTop=0
   loadChapter(book,chapter).then(settle,e=>{if(here?.book===book&&here.chapter===chapter)drawTrouble(e)})
  }
 }else if(here.data){
  if(!verseOf(ref))showMissing({book,chapter,asked:ref})
  else if(open)choose(ref)
  else choose(null)
 }
}
const verseOf=ref=>here?.data?.passage.verses.find(v=>v.ref===ref)
const verseBox=ref=>here.text.querySelector('[data-ref="'+ref+'"]')

function mountBook(root){
 const reading=el('section',undefined,'reading'),bar=el('nav',undefined,'chapterBar'),row=el('div',undefined,'barRow'),step=el('div',undefined,'stepper')
 reading.dataset.scroll='';reading.ariaLabel='អានជំពូក';bar.ariaLabel='ជំពូក'
 const prev=btn('',()=>turn(-1),'square','left'),next=btn('',()=>turn(1),'square','right')
 prev.ariaLabel='ជំពូកមុន';next.ariaLabel='ជំពូកបន្ទាប់'
 const pick=btn('',chooseChapter,'chooser');pick.setAttribute('aria-haspopup','dialog')
 pick.append(el('b'),icon('down'))
 step.append(prev,pick,next)
 const source=btn('ភាសាដើម',()=>setOriginal(!original()),'originalToggle','split')
 row.append(step,el('span','សេចក្ដីព្រាង · រង់ចាំការពិនិត្យ','draft'),source)
 bar.append(row)
 const box=el('article'),head=el('div',undefined,'bookTitle'),text=el('div',undefined,'text'),end=el('div',undefined,'end')
 const hello=intro();if(hello)box.append(hello)
 box.append(head,text,end);reading.append(bar,box)

 const panel=el('aside',undefined,'panel');panel.ariaLabel='មតិលើខនេះ'
 const top=el('div',undefined,'panelHead'),title=el('h2');title.tabIndex=-1
 const up=btn('',()=>stepVerse(-1),'square','left'),down=btn('',()=>stepVerse(1),'square','right'),close=btn('',closeVerse,'square','x')
 up.ariaLabel='ខមុន';down.ariaLabel='ខបន្ទាប់';close.ariaLabel='បិទ'
 top.append(title,up,down,close)
 const body=el('div',undefined,'panelBody')
 panel.append(top,body);dragToClose(panel,top,closeVerse)
 root.append(reading,panel)
 here={reading,bar,prev,next,pickBook:pick,source,head,text,end,panel,panelTop:top,title,up,down,body}
 // The keyboard or a hint can take room from the line being written.
 new ResizeObserver(()=>{if(document.body.classList.contains('typing'))showCaret()}).observe(body)
 let timer
 reading.addEventListener('scroll',()=>{clearTimeout(timer);timer=setTimeout(rememberPlace,180)},{passive:true})
 // A tap on the empty page closes the sheet, as tapping outside it should.
 reading.addEventListener('click',e=>{if(phone.matches&&document.body.classList.contains('open')&&!e.target.closest('.verse,a,button,summary,nav'))closeVerse()})
 text.addEventListener('click',e=>{
  const box=e.target.closest('.verse')
  if(!box||!here.data||!getSelection().isCollapsed)return
  const ref=box.dataset.ref,same=ref===here.ref
  if(!same||!document.body.classList.contains('open')){openVerse(ref);return}
  const phrase=e.target.closest('.phrase')
  // While a phrase can be used, a tap on the open verse chooses one.
  if(phrase&&(here.form==='issue'||here.sourceOpen))choosePhrase(phrase)
  else if(e.target.closest('.num'))here.title.focus({preventScroll:true})
 })
 source.ariaLabel='បង្ហាញភាសាដើម';on(source,original())
}
function drawHeading(){
 const {title,chapters:count}=bookOf(here.book),{chapter}=here
 const line=el('p','សេចក្ដីព្រាង · រង់ចាំការពិនិត្យ','draft')
 here.head.replaceChildren(el('span','ជំពូកទី'+num(chapter),'chapterNo'),el('h1',title),line)
 here.pickBook.firstChild.replaceChildren(el('span',title),el('em',num(chapter)))
 here.pickBook.ariaLabel=title+' '+num(chapter)+' · ជ្រើសជំពូកផ្សេង'
 const at=books.findIndex(b=>b.code===here.book)
 here.prev.disabled=chapter===1&&!at;here.next.disabled=chapter===count&&at===books.length-1
 setTitle(title+' '+num(chapter))
}
function drawWaiting(){
 here.watch?.disconnect()
 const rows=[96,88,97,72,94,83,95,60].map(width=>{const row=el('div',undefined,'waitVerse');for(const w of [width,width-18]){const i=el('i');i.style.width=w+'%';row.append(i)}return row})
 here.text.setAttribute('aria-busy','true')
 here.text.replaceChildren(hidden('កំពុងបើក…'),...rows);here.end.replaceChildren()
}
function drawTrouble(e){
 here.text.removeAttribute('aria-busy')
 const box=el('div',undefined,'trouble');box.setAttribute('role','alert')
 const {book,chapter}=here
 box.append(el('p','មិនអាចបើកជំពូកនេះបានទេ។ '+explain(e)),
  btn('ព្យាយាមម្ដងទៀត',()=>{here.book=null;views.book($('app'),{...parse(),book,chapter})},'primary'))
 here.text.replaceChildren(box);here.body.replaceChildren()
}
// Khmer text split at phrase and word links, so a tap or a source word can
// light exactly the span it belongs to.
function phraseText(v,focusable){
 const out=document.createDocumentFragment();let last=0
 for(const [a,b] of v.phrases){
  if(last<a)out.append(v.km.slice(last,a))
  const span=el('span',undefined,'phrase');span.dataset.a=a;span.dataset.b=b
  const bit=(x,y)=>{if(x<y){const i=el('span',v.km.slice(x,y),'bit');i.dataset.a=x;i.dataset.b=y;span.append(i)}}
  let at=a
  for(const [x,y] of v.links)if(a<=x&&y<=b){bit(at,x);bit(x,y);at=y}
  bit(at,b)
  if(focusable){
   span.tabIndex=0;span.setAttribute('role','button');on(span,false)
   span.onclick=()=>choosePhrase(span)
   span.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choosePhrase(span)}}
  }
  out.append(span);last=b
 }
 if(last<v.km.length)out.append(v.km.slice(last))
 return out
}
const mineOf=ref=>(here.data.mine||[]).filter(f=>f.ref===ref)
function paintMark(ref){
 const n=verseBox(ref)?.querySelector('.num');if(!n)return
 n.querySelector('svg')?.remove()
 const mine=mineOf(ref),kind=['suggestion','issue','ok'].find(k=>mine.some(f=>f.kind===k))
 if(kind)n.append(icon(kinds[kind][1]))
 n.ariaLabel=addr(here.book,ref)+(kind?' · មតិរបស់ខ្ញុំ៖ '+kinds[kind][0]:'')
}
function drawChapter(){
 const {passage}=here.data,list=[]
 for(const v of passage.verses){
  const n=v.ref.split(':')[1],heading=passage.headings[n]
  if(heading)list.push(el('h2',heading,'section'))
  const box=el('div',undefined,'verse'),number=el('button',undefined,'num'),p=el('p',undefined,'khmer')
  number.type='button';box.dataset.ref=v.ref
  number.append(el('span',num(n)))
  if(v.alternate||v.bracketed)p.append(el('small',v.alternate?'ខនេះមានក្នុងសំណៅក្រិកខ្លះប៉ុណ្ណោះ':'ផ្នែកនេះគ្មានក្នុងសំណៅចាស់ៗខ្លះ','variantLabel'))
  p.append(phraseText(v));box.append(number,p);list.push(box)
 }
 here.text.removeAttribute('aria-busy')
 here.text.replaceChildren(...list)
 for(const v of passage.verses)paintMark(v.ref)
 drawEnd()
}
function drawEnd(){
 const {passage}=here.data,list=[],seen=new Set()
 const questions=passage.questions.filter(q=>!seen.has(q.range+q.question.km)&&seen.add(q.range+q.question.km))
 if(questions.length){
  const box=el('section',undefined,'questions');box.append(el('h2','សំណួរសម្រាប់គិត'))
  for(const q of questions){
   const one=el('div',undefined,'question')
   one.append(el('small','ខ '+num(q.range.replaceAll(here.chapter+':','').replace('-','–'))),pair(q.question))
   if(q.answer){const d=el('details'),s=el('summary');s.append(el('span','មើលចម្លើយ'),icon('down'));d.append(s,pair(q.answer));one.append(d)}
   box.append(one)
  }
  list.push(box)
 }
 const whole=el('section',undefined,'whole')
 whole.append(el('h2','តើអត្ថបទទាំងមូលអានទៅរលូនទេ?'),el('p','បើមានកន្លែងណាដែលធ្វើឲ្យអ្នកស្ទាក់ សូមចុចលើខនោះ ហើយប្រាប់យើង។ បើអានទៅរលូន សូមបន្តទៅមុខទៀត។'))
 const to=neighbor(1)
 if(to)whole.append(btn(addr(...to),()=>turn(1),'primary wide','arrow'))
 list.push(whole);here.end.replaceChildren(...list)
 here.watch?.disconnect()
 const {book,chapter}=here
 here.watch=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))markRead(book,chapter)},{root:here.reading})
 here.watch.observe(whole)
}
function neighbor(step){
 const at=books.findIndex(b=>b.code===here.book),c=here.chapter+step
 if(c>=1&&c<=books[at].chapters)return [books[at].code,c]
 const book=books[at+step]
 return book?[book.code,step>0?1:book.chapters]:null
}
function turn(step){const to=neighbor(step);if(to)navigate(placeURL(to[0],to[1]+':1'))}
function prefetch(){
 const to=neighbor(1);if(!to||navigator.connection?.saveData)return
 ;(globalThis.requestIdleCallback||(fn=>setTimeout(fn,1200)))(()=>loadChapter(...to).catch(()=>{}))
}
function chooseChapter(){
 const {book,chapter}=here
 const box=sheet('ជ្រើសជំពូក',body=>bookList(body,{current:book,chapter}))
 box.classList.add('tall')
 box.querySelector('details[open]')?.scrollIntoView({block:'start'})
}
// Remember the verse at the top of the page for "continue where I stopped".
function rememberPlace(){
 if(!here?.data)return
 keepScroll()
 const line=here.reading.getBoundingClientRect().top+(phone.matches?8:74)
 const box=Array.from(here.text.querySelectorAll('.verse')).find(n=>n.getBoundingClientRect().bottom>line+20)
 prefs('review.place',[here.book,box?.dataset.ref||here.chapter+':1'])
}
// Move as little as possible: a verse that already fits stays put.
function showVerse(ref,at){
 const box=verseBox(ref);if(!box)return
 const pane=here.reading,area=pane.getBoundingClientRect(),rect=box.getBoundingClientRect()
 const open=document.body.classList.contains('open')&&phone.matches
 const upper=area.top+(phone.matches?8:here.bar.offsetHeight+10)
 const lower=open?innerHeight-here.panel.offsetHeight-keyboard-8:area.bottom-(phone.matches?here.bar.offsetHeight:0)-8
 let by=0
 if(at==='top'||rect.top<upper||rect.height>lower-upper)by=rect.top-upper
 else if(rect.bottom>lower)by=rect.bottom-lower
 if(Math.abs(by)<2)return
 const smooth=at!=='top'&&document.body.classList.contains('pointer')&&!calm.matches
 pane.scrollBy({top:by,behavior:smooth?'smooth':'instant'})
}
// Draw the chapter again without moving the verse being read.
function redrawInPlace(){
 const ref=here.ref||Array.from(here.text.querySelectorAll('.verse')).find(n=>n.getBoundingClientRect().bottom>here.reading.getBoundingClientRect().top+80)?.dataset.ref
 const y=ref&&verseBox(ref)?.getBoundingClientRect().top
 drawChapter()
 if(ref)here.reading.scrollTop+=verseBox(ref).getBoundingClientRect().top-y
}
async function reloadChapter(){
 const {book,chapter}=here
 const data=await loadChapter(book,chapter,true)
 if(here?.book!==book||here.chapter!==chapter)return
 here.data=data;progressAt=0;redrawInPlace()
 if(here.ref)choose(here.ref,{still:true})
}

// ---- Choosing a verse ----------------------------------------------------
function openVerse(ref){
 const url=placeURL(here.book,ref)
 if(document.body.classList.contains('open'))history.replaceState({...history.state,open:true},'',url)
 else{keepScroll();history.pushState({open:true,pushed:true},'',url)}
 choose(ref);here.title.focus({preventScroll:true})
}
function closeVerse(){
 const ref=here.ref
 if(!document.body.classList.contains('open'))return
 choose(null)
 // The back button closes the sheet too, so leave one entry per chapter.
 if(history.state?.pushed)history.back()
 else history.replaceState({open:false,scroll:here.reading.scrollTop},'',placeURL(here.book,here.chapter+':1'))
 if(ref)verseBox(ref)?.querySelector('.num').focus({preventScroll:true})
}
function stepVerse(step){
 const list=here.data?.passage.verses;if(!list)return
 const at=list.findIndex(v=>v.ref===here.ref),to=list[at+step]
 if(to)openVerse(to.ref)
}
function choose(ref,{at,still}={}){
 const same=here.ref===ref
 here.text.querySelector('.verse.current')?.classList.remove('current')
 if(!same){Object.assign(here,{pick:null,form:null,sourceOpen:false});document.documentElement.style.removeProperty('--sheet')}
 here.ref=ref
 document.body.classList.toggle('open',!!ref)
 here.panel.inert=!ref&&phone.matches
 if(!ref){paintPick();emptyPanel();return}
 verseBox(ref).classList.add('current')
 if(!same||still||!here.body.querySelector('.choices')){drawPanel();if(!still)here.body.scrollTop=0}
 paintPick()
 if(!still)showVerse(ref,at)
}
function emptyPanel(){
 for(const b of [here.up,here.down,here.panelTop.lastChild])b.hidden=true
 here.title.textContent='មតិរបស់អ្នក'
 // On a phone the sheet is on its way out. Leave its content alone.
 if(phone.matches)return
 clearFoot()
 const box=el('div',undefined,'empty')
 box.append(el('p','អានជំពូកនេះជាមុនសិន។ ពេលឃើញអ្វីមួយ សូមចុចលើខនោះ។'))
 const keys=el('p',undefined,'keys')
 for(const [key,text] of [['J','ខបន្ទាប់'],['K','ខមុន'],['Enter','បើក'],['Esc','បិទ']]){const item=el('span');item.append(el('kbd',key),text);keys.append(item)}
 box.append(keys);here.body.replaceChildren(box)
}
function waitPanel(ref){
 document.body.classList.add('open');here.panel.inert=false
 here.title.textContent=addr(here.book,ref)
 const box=el('div',undefined,'waitPanel');box.append(el('i'),el('i'),el('i'));here.body.replaceChildren(box)
}
function choosePhrase(span){
 const a=Number(span.dataset.a),b=Number(span.dataset.b)
 setPick(here.pick?.start===a&&here.pick.end===b?null:{start:a,end:b})
}
function setPick(pick){here.pick=pick;paintPick();if(here.form)saveDraft();here.formPick?.();here.sourcePick?.()}
function paintPick(){
 const {pick}=here
 for(const root of [here.text.querySelector('.verse.current'),here.body])if(root)for(const span of root.querySelectorAll('.phrase')){
  if(span.hasAttribute('role'))on(span,pick&&+span.dataset.a<pick.end&&pick.start<+span.dataset.b)
  for(const bit of span.children)bit.classList.toggle('chosen',!!pick&&+bit.dataset.a<pick.end&&pick.start<+bit.dataset.b)
 }
}

// ---- The response panel --------------------------------------------------
function drawPanel(){
 const v=verseOf(here.ref),list=here.data.passage.verses,at=list.indexOf(v),{body}=here
 for(const b of [here.up,here.down,here.panelTop.lastChild])b.hidden=false
 here.up.disabled=!at;here.down.disabled=at===list.length-1
 here.title.textContent=addr(here.book,v.ref)
 here.formPick=here.sourcePick=null
 const choices=el('div',undefined,'choices'),say=el('div',undefined,'say'),form=el('div',undefined,'respond'),mine=el('div',undefined,'mineHere'),extras=el('div',undefined,'extras'),evidence=el('div',undefined,'evidence')
 choices.setAttribute('role','group');choices.ariaLabel='តើខនេះអានទៅយ៉ាងណា?'
 say.setAttribute('role','status')
 for(const [kind,[label,ic]] of Object.entries(kinds)){
  const b=btn(label,()=>answer(kind,v),'choice',ic)
  b.dataset.kind=kind;choices.append(b)
 }
 Object.assign(here,{choices,say,formBox:form,mineBox:mine,extras})
 body.replaceChildren(choices,say,form,mine,extras,evidence)
 const draft=prefs(draftKey(here.book,v.ref))
 if(draft?.kind){here.form=draft.kind;if(draft.end)here.pick={start:draft.start,end:draft.end}}
 paintResponses();drawForm();drawExtras();drawEvidence(evidence,v)
}
function context(){
 const {passage,mine,all,signoffs}=here.data
 return {book:here.book,chapter:here.chapter,passage,mine,all,signoffs,user:account.user,refresh:drawExtras,reload:reloadChapter}
}
function drawExtras(){
 if(!here?.ref||!here.extras)return
 here.extras.replaceChildren()
 for(const add of verseExtras)add(here.extras,verseOf(here.ref),context())
}
function paintResponses(){
 if(!here?.ref||!here.choices)return
 const mine=mineOf(here.ref)
 for(const b of here.choices.children){
  const {kind}=b.dataset
  if(kind==='ok'){
   const busy=sending.has(here.book+' '+here.ref)||mine.some(f=>f.kind==='ok'&&leaving.has(f.id))
   on(b,mine.some(f=>f.kind==='ok'))
   for(const name of ['aria-busy','aria-disabled'])busy?b.setAttribute(name,'true'):b.removeAttribute(name)
  }
  else b.setAttribute('aria-expanded',String(here.form===kind))
 }
 here.mineBox.replaceChildren(...mine.filter(f=>f.kind!=='ok').map(f=>responseCard(f,{actions:f.status==='open'?[takeBack(f)]:[]})))
 paintMark(here.ref)
}
function say(text,{label,action,bad}={}){
 if(!here?.say)return
 // While writing, answer beside the button that was pressed.
 const beside=here.foot?.querySelector('.formSay'),box=here.form&&beside||here.say
 for(const old of [here.say,beside])old?.replaceChildren()
 here.say.hidden=!!here.form
 if(!text)return
 box.replaceChildren(el('span',text));box.classList.toggle('bad',!!bad)
 if(action)box.append(btn(label,bad?action:guarded(action),'quiet small'))
}
const stillHere=(book,ref)=>here?.book===book&&here.ref===ref
// Tell the person beside what they were doing, or in a passing message when
// they have already moved on.
function trouble(e,book,ref,again){
 const tell=()=>say(explain(e)+(here.form?' អ្វីដែលអ្នកសរសេរនៅរក្សាទុកដដែល។':''),{bad:true,...(again&&retriable(e)?{label:'ព្យាយាមម្ដងទៀត',action:again}:{})})
 if(e.status===409&&here?.book===book&&here.chapter===Number(ref.split(':')[0])){
  reloadChapter().then(()=>{if(stillHere(book,ref))tell()},()=>{if(stillHere(book,ref))tell()})
  return
 }
 if(stillHere(book,ref))tell()
 else toast(addr(book,ref)+' · '+explain(e))
}
const retriable=e=>e.code!=='daily'&&(!e.status||e.status===401||e.status===429||e.status>=500)
// The list a response belongs to, even after moving to another chapter.
const listFor=(book,ref)=>{
 const data=here?.data&&here.book===book&&here.chapter===Number(ref.split(':')[0])?here.data:chapters.get(book+' '+ref.split(':')[0])
 return data?data.mine??=[]:[]
}
function mineChanged(ref){progressAt=0;if(here?.data)if(stillHere(here.book,ref)){paintResponses();drawExtras()}else paintMark(ref)}
const drop=(list,item)=>{const i=list.indexOf(item);if(i>=0)list.splice(i,1)}

// Put what the server saved into the list. Finding a problem replaces an
// earlier "reads well" on the same wording, there and here.
function arrived(book,ref,saved){
 const list=listFor(book,ref),at=list.findIndex(f=>f.id===saved.id)
 if(at<0)list.push(saved);else list[at]=saved
 if(saved.kind!=='ok')for(const f of list.filter(f=>f.kind==='ok'&&f.ref===ref&&f.hash===saved.hash&&f.status==='open'))drop(list,f)
}
const sending=new Set(),leaving=new Set()   // verses and response ids on their way
const settled=(book,ref,kind)=>{if(stillHere(book,ref))here.settled={ref,kind,at:performance.now()}}
// The three choices. Taps that follow a result too closely belong to the tap
// before, so they never undo it.
function answer(kind,v){
 const now=performance.now(),last=here.settled
 if(last?.ref===v.ref&&(!last.kind||last.kind===kind)&&now-last.at<pause){last.at=now;return}
 if(kind!=='ok'){toggleForm(kind);if(here.form)settled(here.book,v.ref,kind);return}
 const found=mineOf(v.ref).find(f=>f.kind==='ok')
 if(found)withdraw(found);else sayOk(v)
}
// Say "recorded" only once the server has it.
async function sayOk(v){
 const {book}=here,{ref}=v,key=book+' '+ref,payload={book,ref,hash:v.hash,kind:'ok'}
 if(sending.has(key))return
 sending.add(key);paintResponses();say('កំពុងផ្ញើ…')
 let saved,problem
 try{if(await signedIn(payload))saved=await sendResponse(payload)}catch(e){problem=e}
 sending.delete(key)
 if(saved)arrived(book,ref,saved)
 settled(book,ref,'ok');mineChanged(ref)
 if(problem)trouble(problem,book,ref,()=>{const now=verseOf(ref);if(now)sayOk(now)})
 else if(stillHere(book,ref))saved?say('បានកត់ត្រា។ អរគុណ!',{label:'ដកវិញ',action:()=>withdraw(saved)}):say('')
}
function takeBack(f){
 const b=btn('ដកវិញ',guarded(()=>withdraw(f)),'quiet small','undo')
 b.disabled=leaving.has(f.id)
 return b
}
async function withdraw(item){
 const {book,ref,id}=item
 if(leaving.has(id))return
 const inside=here?.body?.contains(document.activeElement)
 leaving.add(id);mineChanged(ref)
 if(stillHere(book,ref))say('កំពុងដក…')
 let problem
 try{await authorized('/api/review/withdraw',{id})}catch(e){problem=e}
 leaving.delete(id)
 // Gone already, perhaps from another tab.
 if(problem?.status===404)problem=null
 if(!problem){const list=listFor(book,ref);drop(list,list.find(f=>f.id===id))}
 settled(book,ref,item.kind==='ok'?'ok':undefined);mineChanged(ref)
 if(problem)trouble(problem,book,ref,()=>withdraw(item))
 else if(stillHere(book,ref))say('បានដកវិញ។',item.kind==='ok'?{}:{label:'ដាក់វិញ',action:()=>giveBack(item)})
 // The button is gone, so keep the keyboard's place in the sheet.
 if(inside&&stillHere(book,ref)&&document.activeElement===document.body)here.title.focus({preventScroll:true})
}
async function giveBack(item){
 const {book,ref}=item
 if(stillHere(book,ref))say('កំពុងផ្ញើ…')
 try{
  arrived(book,ref,await sendResponse(payloadOf(item)));mineChanged(ref)
  if(stillHere(book,ref))say('បានដាក់វិញហើយ។')
 }catch(e){trouble(e,book,ref,()=>giveBack(item))}
}

// One response with its comparison and what became of it.
function responseCard(f,{place,actions=[]}={}){
 const card=el('div',undefined,'card'),head=el('div',undefined,'cardHead'),state=statuses[f.status]
 card.dataset.kind=f.kind
 if(place)head.append(link(addr(f.book,f.ref),placeURL(f.book,f.ref),'cardPlace'))
 head.append(el('span',(kinds[f.kind]?.[0]||'')+(f.category?' · '+categories[f.category].label:''),'cardKind'))
 if(f.kind!=='ok')head.append(tag(state.label,state.tone))
 card.append(head)
 if(f.start!==null&&f.start!==undefined&&f.end)card.append(el('p','«'+f.km.slice(f.start,f.end).replace(/^[\s«“‘]+|[\s»”’។,!?៖]+$/gu,'')+'»','quote'))
 if(f.proposal)card.append(changeView(f.km,f.proposal))
 if(f.comment)card.append(el('p',f.comment,'comment'))
 if(f.status==='changed'&&f.final){card.append(el('small','ពាក្យដែលអ្នកកែសម្រួលជ្រើស'),changeView(f.km,f.final))}
 if(f.reason){const p=el('p',undefined,'reason');p.append(el('b','អ្នកកែសម្រួល៖ '),f.reason);card.append(p)}
 if(f.status==='accepted'||f.status==='changed')card.append(el('small','នឹងបញ្ចូលក្នុងសំណៅបន្ទាប់។'))
 if(f.stale)card.append(el('small','ខនេះបានកែពាក្យតាំងពីអ្នកផ្ញើមក។'))
 if(actions.length){const row=el('div',undefined,'cardActions');row.append(...actions);card.append(row)}
 return card
}

// ---- Writing a response --------------------------------------------------
function toggleForm(kind){
 here.form=here.form===kind?null:kind
 say('');drawForm();paintResponses()
 if(!here.form){const draft=prefs(draftKey(here.book,here.ref));if(draft)prefs(draftKey(here.book,here.ref),{...draft,kind:null});return}
 // Bring the first question into view without raising the keyboard.
 here.body.scrollTop=here.body.scrollHeight>here.body.clientHeight&&phone.matches?here.formBox.offsetTop+8:0
}
// Writing needs more room than reading. Let the sheet grow into whatever the
// chosen verse leaves free.
function roomToWrite(){
 const root=document.documentElement,box=here.ref&&verseBox(here.ref)
 if(!here.form||!box||!phone.matches){root.style.removeProperty('--sheet');return}
 const free=innerHeight-$('top').offsetHeight-box.offsetHeight-26
 if(free>innerHeight*.56)root.style.setProperty('--sheet',Math.min(free,innerHeight*.74)+'px')
 else root.style.removeProperty('--sheet')
 showVerse(here.ref)
}
function saveDraft(){
 const v=verseOf(here.ref),draft=here.draft;if(!draft)return
 const touched=draft.category||draft.comment.trim()||draft.proposal!==v.km||here.pick
 if(!touched){forgetPref(draftKey(here.book,here.ref));return}
 prefs(draftKey(here.book,here.ref),{kind:here.form,category:draft.category,comment:draft.comment,
  ...(draft.proposal!==v.km?{proposal:draft.proposal}:{}),km:v.km,...(here.pick||{})})
}
function grow(area){
 if(!CSS.supports('field-sizing','content')){
  const y=here.body.scrollTop
  area.style.height='auto';area.style.height=area.scrollHeight+2+'px';here.body.scrollTop=y
 }
 if(document.activeElement===area)showCaret()
}
// Keep the line being written inside the part of the sheet that can be seen.
// A copy of the text up to the caret tells which line that is.
let ruler
function showCaret(){
 const area=document.activeElement
 if(area?.tagName!=='TEXTAREA'||!here?.body.contains(area))return
 const style=getComputedStyle(area)
 if(!ruler){ruler=el('div',undefined,'ruler');ruler.setAttribute('aria-hidden','true');document.body.append(ruler)}
 for(const key of ['width','font','lineHeight','letterSpacing','padding','border'])ruler.style[key]=style[key]
 const mark=el('span','\u200b');ruler.replaceChildren(area.value.slice(0,area.selectionEnd),mark)
 const line=parseFloat(style.lineHeight),top=area.getBoundingClientRect().top+mark.offsetTop+(mark.offsetHeight-line)/2
 const view=here.body.getBoundingClientRect(),above=view.top+6-top,below=top+line+6-view.bottom
 if(above>0)here.body.scrollTop-=above
 else if(below>0)here.body.scrollTop+=below
}
// On a phone the send button has its own place under the scrolling part, so it
// never lies over the text. Wide screens keep it at the end of the form.
function clearFoot(){here?.foot?.remove();if(here)here.foot=null}
function placeFoot(){if(here?.foot)(phone.matches?here.panel:here.formBox.querySelector('form')).append(here.foot)}
function area(label,value,{rows=2,max}={}){
 const wrap=el('label',undefined,'field'),name=el('span',label),input=el('textarea')
 input.rows=rows;input.value=value;input.lang='km';input.spellcheck=false;if(max)input.maxLength=max
 wrap.append(name,input);requestAnimationFrame(()=>grow(input))
 return [wrap,input,name]
}
function drawForm(){
 const box=here.formBox,kind=here.form,v=verseOf(here.ref),{book}=here
 box.replaceChildren();here.formPick=null;clearFoot()
 here.say.hidden=!!kind
 if(!kind){here.draft=null;roomToWrite();return}
 const saved=prefs(draftKey(book,v.ref))||{}
 const draft=here.draft={category:categories[saved.category]?saved.category:null,comment:saved.comment||'',proposal:saved.proposal??v.km}
 const suggest=kind==='suggestion',form=el('form');form.noValidate=true;form.id='response';let busy=false
 if(saved.km&&saved.km!==v.km&&(saved.comment||saved.proposal))form.append(el('p','ពាក្យក្នុងខនេះបានកែតាំងពីអ្នកចាប់ផ្ដើមសរសេរ។ សូមពិនិត្យម្ដងទៀត។','notice'))
 const done=btn(suggest?'ផ្ញើពាក្យដែលស្នើ':'ផ្ញើមតិ',undefined,'primary wide');done.type='submit';done.setAttribute('form','response')
 const hint=el('p',undefined,'formHint'),chips=el('div',undefined,'chips'),prompt=el('p',undefined,'prompt')
 chips.setAttribute('role','group');chips.ariaLabel=suggest?'ហេតុផល':'ប្រភេទបញ្ហា'
 let edited,compare,reset
 if(suggest){
  let wrap;[wrap,edited]=area('កែពាក្យតាមរបៀបដែលអ្នកគិតថាល្អជាង',draft.proposal,{rows:4,max:v.km.length*3+400})
  edited.classList.add('scripture')
  compare=el('div',undefined,'compare');compare.setAttribute('aria-live','off')
  reset=btn('ត្រឡប់ទៅពាក្យដើម',()=>{edited.value=draft.proposal=v.km;grow(edited);saveDraft();check();edited.focus()},'quiet small','undo')
  form.append(wrap,compare)
  edited.oninput=()=>{draft.proposal=edited.value;grow(edited);saveDraft();check()}
 }
 for(const [key,c] of Object.entries(categories)){
  const b=btn(c.label,()=>{draft.category=draft.category===key?null:key;saveDraft();check()},'chip');b.dataset.key=key;b.title=c.en;chips.append(b)
 }
 form.append(el('p',suggest?'ហេតុអ្វី? (មិនចាំបាច់)':'តើជាបញ្ហាអ្វី?','ask'),chips,prompt)
 const [note,comment,name]=area('',draft.comment,{max:2000})
 form.append(note)
 if(!suggest){
  const part=el('div',undefined,'part'),ask=el('p',undefined,'ask'),clear=btn('សម្អាត',()=>setPick(null),'quiet small'),text=el('p',undefined,'phrases khmer')
  text.append(phraseText(v,true));ask.append('ត្រង់ណា? (មិនចាំបាច់)',clear);part.append(ask,text);form.append(part)
  here.formPick=()=>{clear.style.visibility=here.pick?'visible':'hidden'};here.formPick()
 }
 comment.oninput=()=>{draft.comment=comment.value;grow(comment);saveDraft();check()}
 const foot=el('div',undefined,'formFoot');const answer=el('div',undefined,'say formSay');answer.setAttribute('role','status');foot.append(answer,hint,done)
 box.append(form);here.foot=foot;placeFoot();roomToWrite()

 function check(){
  const c=categories[draft.category]
  for(const b of chips.children)on(b,b.dataset.key===draft.category)
  prompt.textContent=c?c.hint:''
  const needs=!suggest&&c?.needs
  name.textContent=(c&&!suggest?c.ask:'មតិបន្ថែម')+(needs?'':' (មិនចាំបាច់)')
  let why=''
  if(suggest){
   const proposal=draft.proposal.trim(),spaces=draft.category==='spelling'
   const plain=visible(proposal),changed=!!plain&&proposal!==v.km&&(spaces||plain!==visible(v.km))
   compare.replaceChildren()
   if(changed){const row=el('div',undefined,'compareHead');row.append(el('small','អ្វីដែលអ្នកកែ'),reset);compare.append(row,diffView(diff(v.km,proposal,{spaces})))}
   else compare.append(el('small','ការកែរបស់អ្នកនឹងបង្ហាញនៅទីនេះ។'))
   if(!changed)why=!plain?'សូមសរសេរពាក្យដែលអ្នកស្នើ។':proposal!==v.km&&!spaces?'អ្នកកែតែដកឃ្លា ឬអក្សរដែលមើលមិនឃើញ។ បើចេតនា សូមជ្រើស «អក្ខរាវិរុទ្ធ»។':''
   done.disabled=busy||!changed
  }else{
   if(!c)why='';else if(needs&&draft.comment.trim().length<3)why='សូមសរសេរពន្យល់បន្តិច ដើម្បីឲ្យយើងយល់។'
   done.disabled=busy||!c||!!why
  }
  hint.textContent=why
 }
 check();paintPick()
 form.onsubmit=async e=>{
  e.preventDefault();if(done.disabled)return
  const payload={book,ref:v.ref,hash:v.hash,kind,...(draft.category?{category:draft.category}:{}),...(draft.comment.trim()?{comment:draft.comment.trim()}:{}),
   ...(suggest?{proposal:draft.proposal.trim()}:{}),...(!suggest&&here.pick?{start:here.pick.start,end:here.pick.end}:{})}
  const label=done.lastChild,before=label.textContent
  busy=done.disabled=true;done.setAttribute('aria-busy','true');label.textContent='កំពុងផ្ញើ…';say('')
  const ok=await submit(payload)
  busy=false
  if(!ok){done.removeAttribute('aria-busy');label.textContent=before;check()}
 }
}
async function submit(payload){
 const {book,ref}=payload
 try{
  if(!await signedIn(payload)){if(stillHere(book,ref))say('មិនទាន់បានផ្ញើទេ។ អ្វីដែលអ្នកសរសេរនៅរក្សាទុកដដែល។');return false}
  arrived(book,ref,await sendResponse(payload))
  forgetPref(draftKey(book,ref))
  if(stillHere(book,ref)){here.form=null;here.pick=null;drawForm();paintPick();here.body.scrollTop=0;settled(book,ref)}
  mineChanged(ref)
  if(stillHere(book,ref)){say('បានផ្ញើហើយ។ អរគុណ!');here.title.focus({preventScroll:true})}
  else toast('បានផ្ញើហើយ។ អរគុណ!')
  return true
 }catch(e){trouble(e,book,ref,()=>$('response')?.requestSubmit());return false}
}
// A sign-in with another service leaves this page. Finish what was started.
async function resumePending(){
 const pending=session.get('review.pending')
 if(!pending||pending.book!==here.book||Number(pending.ref.split(':')[0])!==here.chapter)return
 await account.ready
 if(!account.user)return
 const now=session.get('review.pending');session.set('review.pending',null)
 if(!now||Date.now()-now.at>900000)return
 const {at,...payload}=now
 if(payload.kind==='ok'){const v=verseOf(payload.ref);if(v&&v.hash===payload.hash){sayOk(v)}}
 else submit(payload)
}

// ---- Evidence, on request ------------------------------------------------
function fold(title,build,open){
 const d=el('details',undefined,'fold'),s=el('summary'),box=el('div',undefined,'foldBody')
 s.append(el('span',title),icon('down'));d.append(s,box)
 const fill=()=>{if(!box.childElementCount)build(box)}
 d.addEventListener('toggle',()=>{if(d.open)fill()})
 if(open){fill();d.open=true}
 return d
}
const editionLabel=key=>'សំណៅទី'+num(key)
function drawEvidence(box,v){
 const list=[]
 list.push(fold('អ្វីដែលបានកែ',b=>{
  const same=!differs(diff(v.base,v.km))
  b.append(el('p','អត្ថបទដែលយើងកែសម្រួលពី ធៀបនឹងសេចក្ដីព្រាងនេះ។','mini'))
  if(v.baseRef&&v.baseRef!==v.ref)b.append(el('p','ក្នុងអត្ថបទមុន ខនេះជាខ '+num(v.baseRef)+'។','mini'))
  b.append(same?el('p','ខនេះមិនបានកែពាក្យទេ។'):changeView(v.base,v.km))
  if(!same){const key=el('p',undefined,'diffKey');key.append(el('del','ពាក្យមុន'),' ',el('ins','ពាក្យថ្មី'));b.append(key)}
 }))
 list.push(fold('ហេតុអ្វីបកប្រែដូច្នេះ',b=>{
  b.append(langPills(),pair(v.note))
  const said=new Set([v.note?.km])
  for(const key of ['why','decision','edit','flow','checked'])if(v[key]&&!said.has(v[key].km)){said.add(v[key].km);b.append(pair(v[key]))}
 }))
 const source=fold('អត្ថន័យដើម',b=>drawSource(b,v),original())
 here.sourceOpen=source.open
 source.addEventListener('toggle',()=>{if(source.isConnected)here.sourceOpen=source.open})
 list.push(source)
 const count=(v.issues?.length||0)+(v.senses?.length||0)+(v.supplied?.length||0)+(v.variants?.length||0)+(v.history?1:0)+(v.alternate||v.bracketed?1:0)
 if(count)list.push(fold('កំណត់សម្គាល់',b=>drawNotes(b,v)))
 if(SITE.compare.length)list.push(fold('កំណែខ្មែរផ្សេងទៀត',drawCompare))
 box.append(el('p','ចង់ដឹងបន្ថែម?','evidenceTitle'),...list)
}
function drawNotes(b,v){
 const group=(title,...items)=>{const s=el('section');s.append(el('h3',title),...items);b.append(s)}
 if(v.issues?.length||v.senses?.length||v.supplied?.length)b.append(langPills())
 if(v.issues?.length)group('ជម្រើសដែលបានពិចារណា',...v.issues.map(i=>{const d=el('div',undefined,'item');d.append(pair(i.alternative,'strong'),pair(i.reason));return d}))
 if(v.senses?.length)group('ន័យពាក្យក្នុងខនេះ',...v.senses.map(s=>{const d=el('div',undefined,'item');d.append(el('b',s.khmer),pair(s.sense));return d}))
 if(v.supplied?.length)group('ពាក្យបន្ថែមក្នុងភាសាខ្មែរ',...v.supplied.map(s=>{const d=el('div',undefined,'item');d.append(el('b','«'+s.marker+'»'),pair(s.reason));return d}))
 const greek=text=>{const p=el('p',text,'gr');p.lang='grc';return p}
 if(v.alternate||v.bracketed||v.variants?.length){
  const items=[]
  if(v.alternate)items.push(el('p','ខនេះមានក្នុងសំណៅក្រិកខ្លះប៉ុណ្ណោះ។'))
  if(v.bracketed)items.push(el('p','ផ្នែកនេះគ្មានក្នុងសំណៅក្រិកចាស់ៗខ្លះ។'))
  if(v.variants?.length)items.push(el('p','កន្លែងដែលសំណៅដើមសរសេរខុសគ្នា៖','mini'),...v.variants.map(greek))
  group('សំណៅដើមផ្សេងៗ',...items)
 }
 if(v.history)group('ពាក្យក្នុងសេចក្ដីព្រាងមុនៗ',...Object.entries(v.history).map(([key,text])=>{const d=el('div',undefined,'item');d.append(el('small',editionLabel(key)),changeView(text,v.km));return d}))
}

const grammarNames={lexical:['ន័យពាក្យ','Lexical meaning'],other:['វេយ្យាករណ៍','Grammar'],genitive:['ទំនាក់ទំនង','Genitive'],possessive:['កម្មសិទ្ធិ','Possessive'],person:['ប្រធាននៃកិរិយាសព្ទ','Verb subject'],plural:['ពហុវចនៈ','Plural'],past:['អតីតកាល','Past'],future:['អនាគតកាល','Future'],passive:['កម្មវាចក','Passive'],clause:['របៀបរៀបឃ្លា','Clause structure']}
function setOriginal(value){
 prefs('review.original',value)
 if(!here){return}
 on(here.source,value)
 if(here.ref){
  const box=here.body.querySelector('.evidence'),top=here.body.scrollTop
  box.replaceChildren();drawEvidence(box,verseOf(here.ref));here.body.scrollTop=top;paintPick()
 }else if(value)toast('ចុចលើខមួយ ដើម្បីមើលភាសាដើម។')
}
function sourceForm(text){const f=el('bdi',text,'gr'),he=here.data.passage.language==='he';f.lang=he?'he':'grc';f.dir=he?'rtl':'ltr';return f}
const firstGloss=text=>text.split(/[·\/,;]/)[0].trim()
function drawSource(b,v){
 const he=here.data.passage.language==='he',language=he?'ហេព្រើរ':'ក្រិក'
 b.append(el('p','ចុចលើឃ្លាខ្មែរ ដើម្បីមើលពាក្យ'+language+'ដែលវាបកប្រែ។','mini'))
 const khmer=el('p',undefined,'phrases khmer');khmer.append(phraseText(v,true));b.append(khmer)
 const card=el('div',undefined,'sourceCards');card.setAttribute('aria-live','polite')
 let line
 if(original()){
  line=el('div',undefined,'interlinear');line.dir=he?'rtl':'ltr'
  v.words.forEach((w,i)=>{
   const cell=btn('',()=>{
    const p=i+1,to=v.links.find(l=>l[2]===p)||v.phrases.find(f=>f[2].includes(p))
    const again=here.pick?.word===p
    setPick(again||!to?null:{start:to[0],end:to[1],word:p})
    if(!to)show([p])
   },'cellWord')
   const km=firstGloss(w[3]),form=sourceForm(w[0]+w[5].replace(/[⸃⸅]/g,''))
   cell.append(form)
   const gloss=el('span',km.length>16?'·':km||'·','kmGloss'),en=el('span',firstGloss(w[2])||'·','enGloss');en.lang='en';en.dir='ltr'
   cell.append(gloss,en);line.append(cell)
  })
  b.append(line)
 }
 b.append(card)
 function show(positions){
  card.replaceChildren()
  const {pick}=here
  for(const p of positions){
   const w=v.words[p-1],row=el('div',undefined,'sourceWord'),head=el('div',undefined,'sourceHead'),span=v.links.find(l=>l[2]===p)
   head.append(sourceForm(w[0]));if(span)head.append(el('b',v.km.slice(span[0],span[1])))
   row.append(head)
   if(w[3])row.append(el('p','ន័យទូទៅ៖ '+w[3]))
   if(w[2]){const en=el('p',w[2]);en.lang='en';row.append(en)}
   if(original()){
    const code=el('p',(he?'OSHB ':'')+w[1]+(w[4]?' · '+w[4]:''),'code');row.append(code)
    if(SITE.sites.reader)row.append(away('មើលក្នុងកម្មវិធីអាន',readerURL(here.book,v.ref,'/word/'+p),'quiet small'))
   }
   card.append(row)
  }
  const notes=pick?v.grammar.filter(([x,y])=>x<pick.end&&pick.start<y):v.grammar.filter(g=>positions.some(p=>g[2].includes(p)))
  for(const [x,y,,kind,text] of notes){
   const names=grammarNames[kind]||grammarNames.other
   const row=el('div',undefined,'grammar');row.append(el('b','«'+v.km.slice(x,y)+'» · '+names[0]));if(text)row.append(pair(text));card.append(row)
  }
 }
 const sync=()=>{
  const {pick}=here
  let positions=[]
  if(pick)positions=pick.word?[pick.word]:[...new Set(v.phrases.filter(([x,y])=>x<pick.end&&pick.start<y).flatMap(f=>f[2]))]
  if(line)[...line.children].forEach((c,i)=>{c.classList.toggle('chosen',positions.includes(i+1));on(c,positions.includes(i+1))})
  // Lead with the words the Khmer phrase carries. Articles come after.
  const linked=p=>v.links.some(l=>l[2]===p)?0:1
  show([...positions].sort((x,y)=>linked(x)-linked(y)||x-y))
 }
 here.sourcePick=sync;sync()
 const toggle=btn(original()?'លាក់ភាសា'+language:'បង្ហាញអត្ថបទ'+language+'ទាំងមូល',()=>setOriginal(!original()),'quiet','split')
 b.append(toggle)
 paintPick()
}
// Other publishers' texts stay on their own site. A frame is made only when
// someone asks for it, and the link above it works whatever the frame does.
function drawCompare(b){
 b.append(el('p','អត្ថបទទាំងនេះជារបស់អ្នកបោះពុម្ពផ្សេង ហើយបង្ហាញនៅគេហទំព័ររបស់គេ ដើម្បីជួយឲ្យយល់។ សូមស្នើជាពាក្យរបស់អ្នកផ្ទាល់ កុំចម្លងពាក្យពីកំណែផ្សេង។','mini'))
 for(const {id,label} of SITE.compare){
  const url='https://www.bible.com/bible/'+id+'/'+here.book+'.'+here.chapter+'.'+encodeURIComponent(label)
  const row=el('div',undefined,'version'),head=el('div',undefined,'versionHead')
  head.append(away(label+' · '+addr(here.book,here.chapter),url,'quiet'))
  row.append(head)
  // Bible.com lets only secure pages show it in a frame.
  if(location.protocol==='https:'){
   const view=btn('មើលនៅទីនេះ',()=>{
    const open=row.querySelector('.frame');if(open){open.remove();view.setAttribute('aria-expanded','false');return}
    view.setAttribute('aria-expanded','true')
    const box=el('div',undefined,'frame'),wait=el('p','កំពុងបើក…','mini'),frame=el('iframe')
    wait.setAttribute('role','status')
    const fail=()=>{clearTimeout(timer);frame.remove();box.classList.add('failed');wait.textContent='មិនអាចបង្ហាញនៅទីនេះបានទេ។ សូមបើកតាមតំណខាងលើ។'}
    const timer=setTimeout(fail,10000)
    frame.title=label;frame.referrerPolicy='no-referrer';frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-popups')
    frame.onload=()=>{clearTimeout(timer);wait.textContent='បើមិនឃើញអត្ថបទ សូមបើកតាមតំណខាងលើ។'}
    frame.onerror=fail;frame.src=url
    box.append(wait,frame);row.append(box)
   },'quiet small')
   view.setAttribute('aria-expanded','false');head.append(view)
  }
  b.append(row)
 }
}

// ---- My responses --------------------------------------------------------
views.mine=root=>{
 const box=page(root,'មតិរបស់ខ្ញុំ','អ្វីដែលអ្នកបានផ្ញើ និងអ្វីដែលអ្នកកែសម្រួលសម្រេច។'),list=el('div',undefined,'cards')
 box.append(list)
 const wait=()=>{const w=el('div',undefined,'waitPanel');w.append(el('i'),el('i'),el('i'));list.replaceChildren(w)}
 const draw=async()=>{
  wait();await account.ready
  if(!box.isConnected)return
  if(!account.user){
   const none=el('div',undefined,'trouble');none.append(el('p','ចូលប្រើ ដើម្បីមើលមតិដែលអ្នកបានផ្ញើ។'),btn('ចូលប្រើ',()=>account.open('ចូលប្រើ ដើម្បីមើលមតិដែលអ្នកបានផ្ញើ។'),'primary'))
   list.replaceChildren(none);return
  }
  let items
  try{items=(await account.call('/api/review/mine')).feedback}
  catch(e){const t=el('div',undefined,'trouble');t.setAttribute('role','alert');t.append(el('p',explain(e)),btn('ព្យាយាមម្ដងទៀត',draw,'primary'));if(box.isConnected)list.replaceChildren(t);return}
  if(!box.isConnected)return
  paint(items)
 }
 const paint=items=>{
  const written=items.filter(f=>f.kind!=='ok'),fine=items.filter(f=>f.kind==='ok'),out=[]
  if(!items.length){
   const none=el('div',undefined,'trouble');none.append(el('p','អ្នកមិនទាន់បានផ្ញើមតិទេ។ សូមអានមួយជំពូក ហើយប្រាប់យើងអ្វីដែលអ្នកកត់សម្គាល់។'),link('ទៅកណ្ឌ','/','primary'));list.replaceChildren(none);return
  }
  if(written.length)out.push(el('p','ពាក្យដែលបានទទួលយក នឹងបញ្ចូលក្នុងសំណៅបន្ទាប់។','mini'))
  for(const f of written){
   const take=btn('ដកវិញ',async()=>{
    take.disabled=true
    try{
     await account.call('/api/review/withdraw',{id:f.id});forget(f.book)
     const left=items.filter(x=>x!==f);paint(left);$('app').focus({preventScroll:true})
     toast('បានដកវិញ។',{label:'ដាក់វិញ',action:async()=>{try{const back=await sendResponse(payloadOf(f));forget(f.book);if(box.isConnected)paint([back,...left])}catch(e){toast(explain(e))}}})
    }catch(e){take.disabled=false;toast(explain(e));if(e.code==='decided')draw()}
   },'quiet small','undo')
   out.push(responseCard(f,{place:true,actions:f.status==='open'?[take]:[]}))
  }
  if(fine.length){
   const d=el('details',undefined,'fold'),s=el('summary'),refs=el('div',undefined,'refs')
   s.append(el('span','អានទៅល្អ · '+num(fine.length)+' ខ'),icon('down'))
   for(const f of fine)refs.append(link(addr(f.book,f.ref),placeURL(f.book,f.ref)))
   d.append(s,refs);out.push(d)
  }
  list.replaceChildren(...out)
 }
 box.redraw=draw;draw()
}

// ---- Guide ---------------------------------------------------------------
const examples={
 meaning:['«ពាក្យនេះធ្វើឲ្យខ្ញុំយល់ថាគាត់ស្លាប់ហើយ តែខបន្ទាប់ថាគាត់នៅរស់។»','«ន័យខុស។»'],
 unclear:['«មិនច្បាស់ថាពាក្យ “លោក” សំដៅលើលោកយ៉ូហាន ឬលោកពេត្រុស។»','«ពិបាកណាស់។»'],
 unnatural:['«ធម្មតាយើងនិយាយថា “កុំខ្លាច” មិនថា “ចូរកុំមានការភ័យខ្លាច” ទេ។»','«ស្ដាប់មិនពីរោះ។»'],
 register:['«និយាយអំពីព្រះយេស៊ូវ គួរប្រើ “យាង” ជំនួស “ដើរ”។»','«មិនគួរសម។»'],
 term:['«ខ ៣ ប្រើ “ព្រះវិញ្ញាណ” តែខ ៥ ប្រើ “វិញ្ញាណ” សម្រាប់ន័យដដែល។»','«ខ្ញុំចូលចិត្តពាក្យផ្សេង។»'],
 spelling:['«ពាក្យ “ព្រះអង្គ” ខ្វះជើង គ។»','«មានអក្សរខុស។»'],
 other:['«ចំណងជើងតូចនេះមិនត្រូវនឹងរឿងខាងក្រោម។»','«មិនចូលចិត្ត។»'],
}
views.guide=root=>{
 const box=page(root,'របៀបពិនិត្យ','អ្នកមិនចាំបាច់ចេះភាសាក្រិក ឬហេព្រើរទេ។ អ្នកចេះភាសាខ្មែរ ហើយនោះជាអ្វីដែលយើងត្រូវការ។')
 box.classList.add('guidePage')
 const part=(title,...items)=>{const s=el('section');s.append(el('h2',title),...items);box.append(s);return s}
 const p=(text,cls)=>el('p',text,cls)
 const steps=el('ol')
 for(const text of ['អានមួយជំពូកពីដើមដល់ចប់។ បើអាច សូមអានឮៗ។','ពេលស្ទាក់ត្រង់ណា សូមចុចលើខនោះ។','ជ្រើស «អានទៅល្អ» «មានបញ្ហា» ឬ «ស្នើពាក្យ»។'])steps.append(el('li',text))
 part('បីជំហាន',steps,p('«អានទៅល្អ» មានន័យថា «ខ្ញុំបានអាន ហើយមិនឃើញបញ្ហាទេ»។ វាមិនមែនជាការបញ្ជាក់ថាបកប្រែត្រឹមត្រូវទេ ដូច្នេះអ្នកអាចចុចដោយមិនបារម្ភ។'))
 const list=el('div',undefined,'examples')
 for(const [key,c] of Object.entries(categories)){
  const one=el('div',undefined,'example'),good=el('p',undefined,'good'),poor=el('p',undefined,'poor')
  good.append(el('b','ជួយបានច្រើន'),examples[key][0]);poor.append(el('b','ជួយបានតិច'),examples[key][1])
  one.append(el('h3',c.label),p(c.hint),good,poor);list.append(one)
 }
 part('ប្រភេទបញ្ហា',p('មតិខ្លីក៏បាន ឲ្យតែប្រាប់ថាត្រង់ណា និងហេតុអ្វី។ ឧទាហរណ៍ខាងក្រោមគ្រាន់តែសម្រាប់បង្ហាញ។'),list)
 part('កម្រិតនៃការគោរព',p('ភាសាខ្មែរប្ដូរពាក្យតាមបុគ្គល៖ រាជសព្ទសម្រាប់ព្រះ និងស្ដេច ពាក្យសាសនាសម្រាប់អ្នកបម្រើព្រះ និងពាក្យគួរសមរវាងមនុស្ស។ ឧទាហរណ៍ «មានបន្ទូល» «និយាយ» និង «ទូល» មិនប្រើជំនួសគ្នាទេ។'),p('បើពាក្យណាទាបពេក ខ្ពស់ពេក ឬមិនសមនឹងអ្នកនិយាយ សូមជ្រើស «កម្រិតគោរព»។'))
 part('បន្ទាប់ពីអ្នកផ្ញើ',p('អ្នកកែសម្រួលអានមតិនីមួយៗ ហើយជាអ្នកសម្រេច។ ពាក្យដែលបានទទួលយក នឹងបញ្ចូលក្នុងសំណៅបន្ទាប់។ អត្ថបទនៅទីនេះមិនប្ដូរភ្លាមៗទេ។ អ្នកអាចមើលលទ្ធផលនៅ «មតិរបស់ខ្ញុំ»។'),
  p('ពាក្យដែលអ្នកស្នើ ប្រើក្រោមអាជ្ញាបណ្ណ CC BY-SA 4.0 ដូចអត្ថបទដែរ។ ដូច្នេះសូមស្នើជាពាក្យរបស់អ្នកផ្ទាល់។'))
 part('ភាពឯកជន',p('អ្នកកែសម្រួលឃើញឈ្មោះបង្ហាញរបស់អ្នក។ គ្មានអ្នកពិនិត្យណាឃើញអ៊ីមែលរបស់អ្នកទេ។ អ្នកពិនិត្យផ្សេងទៀតមិនឃើញមតិរបស់អ្នកទេ។'))
 part('អំពីអត្ថបទ',p('នេះជាសេចក្ដីព្រាងទី'+num(SITE.edition)+' ដែលរៀបចំដោយមានជំនួយពីបញ្ញាសិប្បនិម្មិត ហើយកំពុងរង់ចាំការពិនិត្យពីមនុស្ស។ យើងក៏ពិនិត្យមើលសេចក្ដីបកប្រែផ្សេងទៀតដែរ។'),p('Khmer ULB 12.1 adapted · CC BY-SA 4.0','mini'))
 const go=link('ចាប់ផ្ដើមអាន',placeURL(...(lastPlace()||['JHN','1:1'])),'primary','arrow');go.dataset.closed='';box.append(go)
}

// ---- Settings and menu ---------------------------------------------------
let scale=Math.max(-4,Math.min(10,Number(prefs('scale'))||0))
function appearance(){
 const root=document.documentElement
 root.style.setProperty('--f',((phone.matches?19:21)+scale)+'px')
 paintFace()
}
function openSettings(){
 sheet(phone.matches?'ម៉ឺនុយ':'ការកំណត់',body=>{
  if(phone.matches){
   const list=el('nav',undefined,'menuList');list.ariaLabel='ទំព័រ'
   for(const item of drawNav()){const a=link(item.label,item.path,'',item.icon);if(item.path===(mounted==='home'?'/':'/'+mounted))a.setAttribute('aria-current','page');list.append(a)}
   if(SITE.sites.reader)list.append(link('អានព្រះគម្ពីរ',$('toReader').href,'','book'))
   body.append(list)
  }
  const field=(label,...x)=>{const f=el('div',undefined,'setting');f.append(el('small',label),...x);body.append(f)}
  const colors=el('div',undefined,'themes'),light=el('div',undefined,'segments lighting'),size=el('div',undefined,'segments'),source=el('div',undefined,'segments')
  const paint=()=>{for(const b of colors.children)on(b,b.dataset.name===theme);for(const b of light.children)on(b,b.dataset.dark===String(lighting))}
  for(const [name,label] of Object.entries(themes)){
   const b=btn('',event=>{setTheme(name,event);paint()});b.dataset.name=name
   const s=document.createElementNS('http://www.w3.org/2000/svg','svg'),u=document.createElementNS(s.namespaceURI,'use')
   s.setAttribute('viewBox','0 0 40 40');s.setAttribute('aria-hidden','true');u.setAttribute('href','#mark-'+name);s.append(u);b.append(s,el('span',label));colors.append(b)
  }
  for(const [label,value,sign] of [['ភ្លឺ',false,'sun'],['ងងឹត',true,'moon'],['តាមឧបករណ៍',null,phone.matches?'phone':'monitor']]){const b=btn(label,event=>{setLighting(value,event);paint()},'',sign);b.dataset.dark=String(value);light.append(b)}
  const shown=el('output',num((phone.matches?19:21)+scale)),by=step=>()=>{scale=Math.max(-4,Math.min(10,scale+step));prefs('scale',scale);appearance();shown.textContent=num((phone.matches?19:21)+scale)}
  const less=btn('ក',by(-1),'less'),more=btn('ក',by(1),'more');less.ariaLabel='អក្សរតូចជាង';more.ariaLabel='អក្សរធំជាង';size.append(less,shown,more)
  for(const [label,value] of [['លាក់',false],['បង្ហាញ',true]]){const b=on(btn(label,()=>{setOriginal(value);for(const x of source.children)on(x,x===b)}),original()===value);source.append(b)}
  field('ទំហំអក្សរ',size);field('ពន្លឺ',light);field('ពណ៌',colors);field('ភាសាក្រិក និងហេព្រើរ',source)
  paint()
 })
}
function paintLighting(){$('lighting').replaceChildren(icon(dark?'sun':'moon'))}

// ---- Keyboard ------------------------------------------------------------
let keyboard=0,tallest=innerHeight,wide=innerWidth,held=false,fitted=''
// Keep the sheet above the on-screen keyboard. iOS slides the keyboard over
// the page and Android shrinks it, so watch both.
function fitKeyboard(){
 // Nothing may move between a finger going down and its click.
 const view=window.visualViewport;if(!view||held)return
 // A new width means the phone was turned. A keyboard changes only the height.
 tallest=innerWidth===wide?Math.max(tallest,innerHeight):innerHeight;wide=innerWidth
 keyboard=Math.max(0,Math.round(innerHeight-view.height-view.offsetTop))
 if(keyboard<60||view.scale>1.01)keyboard=0
 const typing=!!here&&phone.matches&&document.activeElement?.tagName==='TEXTAREA'&&(keyboard>0||innerHeight<tallest-120)
 const now=[typing,keyboard,innerHeight].join();if(now===fitted)return
 fitted=now
 document.documentElement.style.setProperty('--keyboard',keyboard+'px')
 const changed=document.body.classList.contains('typing')!==typing
 document.body.classList.toggle('typing',typing)
 if(changed&&here?.ref&&here.data)showVerse(here.ref)
 if(typing)showCaret()
}
window.visualViewport?.addEventListener('resize',fitKeyboard)
window.visualViewport?.addEventListener('scroll',fitKeyboard)
for(const type of ['focusin','focusout'])document.addEventListener(type,()=>setTimeout(fitKeyboard,0))
let release
document.addEventListener('pointerdown',()=>{clearTimeout(release);held=true},true)
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,()=>{clearTimeout(release);release=setTimeout(()=>{held=false;fitKeyboard()},90)},true)
// A button in the sheet leaves the keyboard up, so the first tap counts.
document.addEventListener('mousedown',e=>{if(document.body.classList.contains('typing')&&here?.panel.contains(e.target)&&e.target.closest('button,.phrase'))e.preventDefault()})
document.addEventListener('pointerdown',()=>document.body.classList.add('pointer'),true)
document.addEventListener('keydown',e=>{
 document.body.classList.remove('pointer')
 if(!here||e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]'))return
 const typing=/^(TEXTAREA|INPUT|SELECT)$/.test(e.target.tagName),open=document.body.classList.contains('open')
 if(e.key==='Escape'){if(typing)e.target.blur();else if(open)closeVerse();return}
 if(typing||!here.data)return
 const onVerse=e.target.classList.contains('num'),step={j:1,k:-1,ArrowDown:1,ArrowUp:-1}[e.key]
 if(!step||(e.key.startsWith('Arrow')&&!onVerse&&!(open&&!phone.matches)))return
 e.preventDefault()
 const list=[...here.text.querySelectorAll('.verse')]
 const at=open?list.findIndex(n=>n.dataset.ref===here.ref):onVerse?list.indexOf(e.target.closest('.verse')):list.findIndex(n=>n.getBoundingClientRect().bottom>here.reading.getBoundingClientRect().top+90)-(step>0?1:0)
 const to=list[Math.max(0,Math.min(list.length-1,at+step))]
 if(open&&to.dataset.ref!==here.ref){
  history.replaceState({...history.state,open:true},'',placeURL(here.book,to.dataset.ref));choose(to.dataset.ref)
 }else showVerse(to.dataset.ref)
 to.querySelector('.num').focus({preventScroll:true})
})

// ---- Start ---------------------------------------------------------------
document.documentElement.dataset.lang=['km','en','both'].includes(prefs('lang'))?prefs('lang'):'km'
try{history.scrollRestoration='manual'}catch{}
$('menu').append(icon('menu'))
fillIcons($('top'))
paintTheme();paintLighting();appearance()
document.addEventListener('themechange',paintLighting)
phone.addEventListener('change',()=>{appearance();if(here){here.panel.inert=!here.ref&&phone.matches;if(here.ref){placeFoot();roomToWrite()}else emptyPanel()}})
$('lighting').onclick=toggleLighting
$('settings').onclick=$('menu').onclick=openSettings
$('who').onclick=()=>account.open()
// Point back at the verse in view, at the moment the link is used.
const aim=()=>{$('toReader').href=here?readerURL(here.book,here.ref||(prefs('review.place')?.[0]===here.book&&prefs('review.place')[1])||here.chapter+':1'):SITE.sites.reader+'/'}
if(SITE.sites.reader){for(const type of ['pointerdown','focus'])$('toReader').addEventListener(type,aim);$('menu').addEventListener('click',aim,true);aim()}
else $('toReader').hidden=true

// What someone was writing goes with them when they sign out. A session that
// runs out keeps it, so they can sign in and send.
function clearWriting(){
 if(!here?.form)return
 here.form=here.pick=null;drawForm();paintPick();paintResponses();say('')
}
function dropDrafts(){
 try{for(const key of Object.keys(localStorage))if(key.startsWith('jn8.review.draft.'))localStorage.removeItem(key)}catch{}
 session.set('review.pending',null);clearWriting()
}
// send() runs when someone chooses to sign out, which tells that apart from a
// session that ended. After an account is deleted holds() is asked with nobody
// signed in. Drafts never need the question about saved verses and notes.
let ending=0
account.local?.({
 holds(){if(!account.user)dropDrafts();return false},behind:()=>false,clear:dropDrafts,
 async send(){ending=Date.now()},
})
// The same draft sent or cleared in another tab.
addEventListener('storage',e=>{if(e.newValue===null&&here?.ref&&e.key==='jn8.'+draftKey(here.book,here.ref))clearWriting()})

let person
account.onchange(user=>{
 drawWho(user);drawNav()
 const first=person===undefined,wasOut=person===null,changed=!first&&person!==(user?.id||null)
 person=user?.id||null
 if(!user&&Date.now()-ending<60000)dropDrafts()
 if(user||ending)ending=0
 if(changed)forget()
 if(here?.data){
  const known=here.data.mine!==undefined
  if(changed||known!==!!user||(user?.approve&&!here.data.all)){
   // Fetch what belongs to this person. The text stays where it is.
   const {book,chapter}=here
   loadChapter(book,chapter,true).then(data=>{
    if(here?.book!==book||here.chapter!==chapter||!here.data)return
    if(data.passage.snapshot!==here.data.passage.snapshot){here.data=data;redrawInPlace();return}
    // Keep anything answered while this was on its way.
    const late=user&&(first||wasOut)?(here.data.mine||[]).filter(f=>!data.mine?.some(x=>x.id===f.id)):[]
    here.data=Object.assign(data,data.mine?{mine:[...data.mine,...late]}:{})
    for(const v of data.passage.verses)paintMark(v.ref)
    paintResponses();drawExtras()
   },()=>{})
  }else drawExtras()
 }
 if(mounted==='mine'&&changed)$('app').querySelector('.page')?.redraw?.()
 if(changed&&mounted==='home')loadProgress().then(()=>{if(mounted==='home'){$('app').replaceChildren();views.home($('app'),{})}},()=>{})
})
// Later files in this script may still add views, so start after them.
queueMicrotask(()=>route(true))
