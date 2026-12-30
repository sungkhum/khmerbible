'use strict';
// Reference history belongs to this tab. Never store searches or questions.
function recents(){
 try{
  return JSON.parse(sessionStorage.getItem('jn8.recent')||'[]').filter(([code,ref])=>codes.includes(code)&&hasVerse(code,ref))
 }catch{return []}
}
function rememberPlace(){
 const older=recents().filter(([code,ref])=>code!==book.book||ref!==current)
 try{sessionStorage.setItem('jn8.recent',JSON.stringify([[book.book,current],...older.slice(0,11)]))}catch{}
}

const drawer=$('navigator')
$('library').onclick=()=>choose('book')
$('navClose').onclick=()=>drawer.close()
drawer.onclick=e=>{
 if(e.target===drawer&&e.clientX>drawer.getBoundingClientRect().right)drawer.close()
}
for(const tool of drawer.querySelectorAll('[data-action]')){
 tool.onclick=()=>{drawer.close();$(tool.dataset.action).click()}
}

// Keep each list or number grid to one Tab stop. Movement follows the
// rendered columns, including after a resize or a change of orientation.
function prepareChoices(list){
 const buttons=[...list.querySelectorAll('button')]
 const active=list.classList.contains('books')?buttons[0]:buttons.find(b=>b.getAttribute('aria-pressed')==='true')||buttons[0]
 for(const b of buttons)b.tabIndex=b===active?0:-1
 list.onkeydown=e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
  const i=buttons.indexOf(e.target)
  if(i<0)return
  const columns=list.classList.contains('books')?1:getComputedStyle(list).gridTemplateColumns.split(' ').length
  const index={Home:0,End:buttons.length-1,ArrowLeft:i-1,ArrowRight:i+1,ArrowUp:i-columns,ArrowDown:i+columns}[e.key]
  if(index===undefined)return
  e.preventDefault()
  if(!buttons[index])return
  e.target.tabIndex=-1
  buttons[index].tabIndex=0
  buttons[index].focus()
 }
}
function choose(step,search=false){
 const input=$('lookup'),choices=$('choices'),steps=$('steps'),read=$('readChapter')
 let code=book.book,c=chapter
 const label=(id,r)=>book.catalog[id].title+' '+num(r)
 function navigate(id,ref,whole=false){
  drawer.close()
  if(whole){jump(Number(ref.split(':')[0]),id);return}
  // On a short screen the study sheet would cover the entire passage.
  const readOnly=matchMedia('(max-width:820px) and (max-height:590px)').matches
  if(id!==book.book)visit(id,ref+(readOnly?'/read':''))
  else {go(ref,readOnly?'read':'notes');reveal(true)}
 }
 function listBooks(matches){
  const list=el('div',undefined,'books')
  let group
  for(const id of matches){
   const testament=oldTestament.includes(id)?'សញ្ញាចាស់':'សញ្ញាថ្មី'
   if(group!==testament){
    group=testament
    list.append(el('h3',group,'testament'))
   }
   const meta=book.catalog[id]
   const b=on(btn('',()=>{
    if(id!==code)c=id===book.book?chapter:1
    code=id
    page(meta.chapters===1?'verse':'chapter')
   }),id===code)
   b.dataset.book=id
   b.append(el('span',meta.title),el('small',num(meta.chapters)+' ជំពូក'),icon('right'))
   list.append(b)
  }
  prepareChoices(list)
  choices.append(list)
 }
 function page(next,focusSearch=false){
  step=next
  input.value=''
  steps.replaceChildren()
  choices.replaceChildren()
  on($('recent'),step==='recent')
  for(const [key,text] of [['book','កណ្ឌ'],['chapter','ជំពូក'],['verse','ខ']]){
   steps.append(on(btn(text,()=>page(key)),step===key))
  }
  $('navTitle').textContent=step==='book'?'កណ្ឌគម្ពីរ':step==='recent'?'ខគម្ពីរថ្មីៗ':label(code,step==='verse'?c:'')
  read.hidden=step==='book'||step==='recent'
  read.textContent='អាន '+label(code,c)
  read.append(icon('right'))
  read.onclick=()=>navigate(code,c+':1',true)
  if(step==='recent'){
   const entries=recents()
   for(const [id,ref] of entries)choices.append(btn(label(id,ref),()=>navigate(id,ref),'result','clock'))
   if(!entries.length)choices.append(el('p','មិនទាន់មានខគម្ពីរថ្មីៗទេ។','help'))
   else choices.append(btn('សម្អាតប្រវត្តិ',()=>{
    try{sessionStorage.removeItem('jn8.recent')}catch{}
    page('recent')
   },'quiet'))
  }else if(step==='book')listBooks(codes)
  else{
   const isChapter=step==='chapter',grid=el('div',undefined,isChapter?'chapters':'verses')
   const size=isChapter?book.catalog[code].chapters:book.counts[code][c-1]
   for(let n=1;n<=size;n++){
    const selected=isChapter?c===n:code===book.book&&current===c+':'+n
    const item=on(btn(num(n),()=>{
     if(isChapter){c=n;page('verse')}
     else navigate(code,c+':'+n)
    }),selected)
    item.ariaLabel=label(code,isChapter?n:c+':'+n)
    grid.append(item)
   }
   prepareChoices(grid)
   choices.append(grid)
   if(code===book.book){
    for(const [n,text] of Object.entries(book.headings[c]||{})){
     choices.append(btn(num(n)+'  '+text,()=>navigate(code,c+':'+n),'result'))
    }
   }
  }
  choices.scrollTop=0
  const selected=step==='book'?null:choices.querySelector('[aria-pressed=true]')
  if(selected)selected.scrollIntoView({block:'center'})
  const focus=focusSearch?input:selected||choices.querySelector('button')||$('recent')
  focus.focus({preventScroll:true})
 }
 function lookup(value){
  const verse=study.target(value)
  if(verse)return {id:verse.named?verse.code:code,ref:verse.ref}
  // Reuse the same Khmer/English book aliases and numerals as verse lookup.
  const chapter=study.target(value+':1')
  if(!chapter)return
  if(chapter.named)return {id:chapter.code,ref:chapter.ref,whole:true}
  if(step==='chapter')return {id:code,ref:chapter.ref,whole:true}
  if(step==='verse')return {id:code,ref:c+':'+chapter.ref.split(':')[0]}
 }
 input.oninput=()=>{
  const value=input.value.trim()
  if(!value){page(step,true);return}
  choices.replaceChildren();read.hidden=true
  const match=lookup(value)
  if(match){
   const {id,ref,whole}=match
   if(hasVerse(id,ref)){
    const text=label(id,whole?ref.split(':')[0]:ref)
    choices.append(btn(text,()=>navigate(id,ref,whole),'result','right'))
   }
  }else{
   const needle=normalize(value)
   const matches=codes.filter(id=>{
    const meta=book.catalog[id]
    const testament=oldTestament.includes(id)?['សញ្ញាចាស់','Old Testament']:['សញ្ញាថ្មី','New Testament']
    return testament.some(s=>normalize(s)===needle)||[id,meta.name,meta.abbr,meta.title].some(s=>normalize(s).includes(needle))
   })
   if(matches.length)listBooks(matches)
  }
  if(!choices.childElementCount)choices.append(el('p','រកឃើញ ០ ខ','mini'))
  choices.scrollTop=0
 }
 input.onkeydown=e=>{
  if(e.isComposing)return
  const first=choices.querySelector('button')
  if(e.key==='Enter'){
   e.preventDefault()
   if(input.value.trim())first?.click()
  }else if(e.key==='ArrowDown'&&first){
   e.preventDefault()
   const active=choices.querySelector('button[tabindex="0"]')||first
   active.focus()
  }
 }
 $('recent').onclick=()=>page('recent')
 drawer.showModal()
 page(step,search)
}

function visit(code,r){
 if(book.book===code){dismiss();go(r);return}
 if(Object.hasOwn(book.catalog,code)){rememberPlace();location.assign(bookURL(code,r))}
}
function title(t,ic){let h=el('h3',t);if(ic)h.prepend(icon(ic));return h}
function reference(r,txt=rows[r].km,fn=()=>go(r)){
 const b=btn('',fn,'result'),body=el('span')
 body.append(txt);b.append(el('b',addr(r)),body);return b
}
function modal(name){
 $('modalTitle').textContent=name;$('panel').replaceChildren()
 if(!$('modal').open)$('modal').showModal()
 $('panel').scrollTop=0;return $('panel')
}
function dismiss(){$('modal').close()}
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u200b-\u200d\s]/g,'').replaceAll('្ដ','្ត').replaceAll('ឲ្យ','ឱ្យ').replace(/[០-៩]/g,c=>c.charCodeAt(0)-6112).toLowerCase().replaceAll('ς','σ')
let searchIndex
function searchRows(){
 if(!searchIndex)searchIndex=Object.entries(rows).map(([r,v])=>[r,normalize((v.g||[]).map(w=>w[0]).join(' ')),normalize((v.g||[]).map(w=>w[2]).join(' '))])
 return searchIndex
}
const dictionaryURL=location.protocol==='file:'?'dictionary.html':'/dictionary'
function dictionaryLink(id,label){
 const a=el('a',label,'guideButton')
 a.href=dictionaryURL+(id?'#'+encodeURIComponent(id).replace('%2F','/'):'')
 return a
}
// In this tab, the dictionary reopens at the last word read there and its
// Bible link leads back to this place.
function lastWord(){
 let word
 try{word=sessionStorage.getItem('jn8.word')}catch{}
 $('dictionary').href=dictionaryURL+(word?.startsWith('#')?word:'')
}
lastWord()
addEventListener('pageshow',lastWord)
addEventListener('pagehide',()=>{try{sessionStorage.setItem('jn8.place',JSON.stringify([book.book,location.hash,addr(current)]))}catch{}})
// Whole-Bible text loads once, when a search first needs it, and is searched
// here in the browser. Queries are never sent or stored.
const verses=createSearch()
let library,lastSearch='',scope='book',scopeBook=book.book
async function keyed(list){
 let start=performance.now()
 for(const e of list){
  e.key=verses.searchKey(e.km)
  // Leave the keyboard responsive on slower phones.
  if(performance.now()-start>12){await new Promise(r=>setTimeout(r));start=performance.now()}
 }
 return list
}
function wholeBible(){
 library??=(location.protocol==='file:'?new Promise((done,fail)=>{
  const s=document.createElement('script')
  window.loadVerses=done;s.src='search.js';s.onerror=()=>fail(Error('Missing search text'));document.head.append(s)
 }):fetch('/verses.json?v='+book.search).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}))
  .then(async text=>({
   words:new Set(text.words.split(' ')),
   list:await keyed(codes.flatMap(code=>text.verses[code].flatMap((c,i)=>c.map((km,j)=>({code,ref:(i+1)+':'+(j+1),km})))))
  }))
 library.then(all=>Object.assign(library,all),()=>{library=undefined})
 return library
}
let ownVerses
const thisBook=()=>ownVerses??=Object.entries(rows).map(([ref,v])=>({code:book.book,ref,km:v.km,key:verses.searchKey(v.km)}))
// Until the whole vocabulary arrives, use the words linked in this book.
let ownWords
const vocabulary=()=>library?.words||(ready?ownWords??=new Set(Object.values(rows).flatMap(v=>v.wordLinks.map(([a,b])=>verses.searchKey(v.km.slice(a,b))))):undefined)
const inScope=(scope,code)=>scope==='all'||(scope==='ot'?oldTestament.includes(code):scope==='nt'?!oldTestament.includes(code):code===scopeBook)
function find(){
 const p=modal('ស្វែងរក'),q=el('input'),box=el('div'),head=el('div',undefined,'searchBar'),scopes=el('div',undefined,'scopes')
 let drawn=0
 // A new search starts in the open book. Reopening one keeps where it looked.
 if(!lastSearch){scope='book';scopeBook=book.book}
 box.id='results'
 // A search type would take the first Escape to clear itself.
 q.type='text';q.role='searchbox';q.spellcheck=false;q.id='query';q.dir='auto';q.maxLength=120;q.ariaLabel='ស្វែងរក';q.autocomplete='off';q.enterKeyHint='search';q.value=lastSearch
 const close=btn('',dismiss,'','back'),clear=btn('',()=>{q.value='';q.focus();results()},'','x')
 close.ariaLabel='បិទ';clear.ariaLabel='លុបពាក្យស្វែងរក'
 head.append(close,q,clear)
 scopes.role='group';scopes.ariaLabel='ស្វែងរកក្នុង'
 const pick=value=>{scope=value;paintScope();results()}
 const tab=(value,label)=>{const b=btn(label,()=>pick(value));b.dataset.scope=value;return b}
 // The name searches that book. The arrow beside it, or the whole tab once it
 // is in use, opens the list of books.
 const field=el('div',undefined,'bookScope'),name=tab('book'),picker=el('select')
 picker.ariaLabel='ជ្រើសរើសកណ្ឌ'
 for(const [label,list] of [['សញ្ញាចាស់',codes.filter(c=>oldTestament.includes(c))],['សញ្ញាថ្មី',codes.filter(c=>!oldTestament.includes(c))]]){
  const group=document.createElement('optgroup');group.label=label
  for(const code of list)group.append(new Option(book.catalog[code].title,code))
  picker.append(group)
 }
 picker.onchange=()=>{scopeBook=picker.value;pick('book')}
 field.append(name,icon('down'),picker)
 const everything=tab('all','ទាំងអស់');everything.ariaLabel='ព្រះគម្ពីរទាំងមូល'
 scopes.append(field,tab('ot','សញ្ញាចាស់'),tab('nt','សញ្ញាថ្មី'),everything)
 function paintScope(){
  for(const b of scopes.querySelectorAll('button'))on(b,b.dataset.scope===scope)
  const title=book.catalog[scopeBook].title
  picker.value=scopeBook;name.textContent=title;field.dataset.on=scope==='book'
  q.placeholder='ស្វែងរកក្នុង'+{book:' '+title,ot:'សញ្ញាចាស់',nt:'សញ្ញាថ្មី',all:'ព្រះគម្ពីរ'}[scope]
 }
 paintScope()
 p.append(head,scopes,box);q.focus();q.select()
 function open(code,ref,i,view='notes'){
  if(code===book.book){dismiss();go(ref,view,i)}
  // Left open on this page, the results are still here on the way back.
  else visit(code,ref)
 }
 function verse({code,ref,km},marks,i,view){
  const body=el('span');let last=0
  for(const [a,b] of marks?verses.marked(km,marks):[]){body.append(km.slice(last,a),el('mark',km.slice(a,b)));last=b}
  body.append(km.slice(last))
  const b=btn('',()=>open(code,ref,i??(code===book.book?rows[ref].focus:undefined),view),'result')
  b.append(el('b',book.catalog[code].title+' '+num(ref)),body);return b
 }
 const widen=()=>scope==='all'?undefined:btn('ស្វែងរកក្នុងព្រះគម្ពីរទាំងមូល',()=>{pick('all');q.focus()},'wider','search')
 function list(groups,status,wider){
  const flat=groups.flatMap(g=>g.hits.map((e,i)=>[e,g,i])),shown=[]
  const total=flat.length
  box.append(Object.assign(el('div',status||'រកឃើញ '+num(total)+' ខ','mini'),{role:'status'}))
  let i=0
  const more=btn('បង្ហាញបន្ថែម',()=>{const last=more.previousElementSibling;add();last.nextElementSibling?.focus()},'quiet')
  function add(){
   more.remove()
   for(const end=Math.min(i+30,total);i<end;i++){
    const [e,g,n]=flat[i]
    if(!n&&g.kind!=='phrase')box.append(el('h3',(g.kind==='words'?'ខដែលមានពាក្យទាំងនេះ':'ខដែលស្រដៀងបំផុត')+' · '+num(g.hits.length)))
    box.append(verse(e,g.marks,e.word,e.word?'word':undefined))
   }
   if(i<total)box.append(more)
   else if(wider)box.append(wider)
  }
  add()
 }
 function results(){
  const value=lastSearch=q.value;clear.hidden=!value
  const target=study.target(value),run=++drawn
  const term=target?.ref||normalize(value).replace(/[៖.]/,':')
  const keep=box.scrollTop
  box.replaceChildren();box.scrollTop=0
  if(target&&target.code!==book.book){
   const {code,ref}=target
   if(hasVerse(code,ref))box.append(btn(book.catalog[code].title+' '+num(ref),()=>visit(code,ref),'result','right'))
   else box.append(el('p','រកឃើញ ០ ខ','mini'))
   return
  }
  if(!term){
   if(scope!=='book'||scopeBook!==book.book)wholeBible().catch(()=>{})
   const words=dictionaryLink('',dictionaryTitle);words.prepend(icon('dictionary'))
   box.append(el('p','វាយពាក្យ ឬខគម្ពីរ ដូចជា យ៉ូហាន ៣:១៦','mini'),words,el('p','ខសម្រាប់សិក្សា','minor'))
   for(let r of isHebrew?['1:1','1:16','2:12','3:9','4:17']:['1:1','1:18','3:16','8:12','11:35','14:6','20:31'])if(rows[r])box.append(reference(r,rows[r].km,()=>{dismiss();go(r)}))
   return
  }
  // Unprefixed numbers are chapter references in this book.
  if(/^[0-9]+(:[0-9]+)?$/.test(term)){
   list([{kind:'phrase',hits:thisBook().filter(e=>e.ref===term||e.ref===term+':1')}]);return
  }
  // Greek, Hebrew and OSHB codes match the words behind this book. The
  // dictionary lists where a word appears in the rest of the Bible.
  if(/[a-zα-ωא-ת]/u.test(term)){
   const code=isHebrew&&term.match(/^oshb(\d+[a-z+]?|[a-z])$/)?.[1]
   const hits=[]
   for(const [ref,g,l] of searchRows()){
    if(code?!rows[ref].g?.some(w=>normalize(w[2])===code):!g.includes(term)&&!l.includes(term))continue
    const j=(rows[ref].g||[]).findIndex(w=>code?normalize(w[2])===code:[w[0],w[2]].some(t=>t&&normalize(t).includes(term)))
    hits.push({code:book.book,ref,km:rows[ref].km,word:j+1||undefined})
   }
   box.append(dictionaryLink('search/'+value.trim(),'រក «'+value.trim()+'» ក្នុងវចនានុក្រម ›'))
   list([{kind:'phrase',hits}],book.title+' · រកឃើញ '+num(hits.length)+' ខ')
   return
  }
  const own=scope==='book'&&scopeBook===book.book
  const loaded=library?.list,entries=own?thisBook():(loaded||thisBook()).filter(e=>inScope(scope,e.code))
  if(own||loaded){
   list(verses.search(entries,value,vocabulary()),undefined,widen())
   return
  }
  // Show this book at once while the others arrive.
  list(verses.search(entries,value,vocabulary()),'កំពុងស្វែងរកក្នុងកណ្ឌផ្សេងទៀត…')
  wholeBible().then(()=>{if(run===drawn&&box.isConnected){results();box.scrollTop=keep}},()=>{
   if(run!==drawn||!box.isConnected)return
   const note=box.querySelector('.mini')
   note.replaceChildren('មិនអាចស្វែងរកក្នុងកណ្ឌផ្សេងបានទេ។ ',btn('ព្យាយាមម្ដងទៀត',results,'quiet'))
  })
 }
 q.oninput=results;q.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();box.querySelector('.result')?.click()}};results()
}
function saved(){
 let p=modal('ខដែលបានរក្សាទុក · '+book.title)
 if(!marked.size)p.append(el('p','ចុចរូបសញ្ញាចំណាំលើផ្ទាំងសិក្សា ដើម្បីរក្សាទុកខគម្ពីរនៅលើឧបករណ៍នេះ។','help'))
 for(let r of marked)p.append(reference(r,rows[r].km,()=>{dismiss();go(r)}))
}
function themeMark(name){
 const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use')
 s.setAttribute('viewBox','0 0 40 40');s.setAttribute('aria-hidden','true');use.setAttribute('href','#mark-'+name)
 s.append(use);return s
}
function themePicker(p){
 const colors=el('div',undefined,'themes'),light=el('div',undefined,'segments lighting')
 for(const [box,label] of [[colors,'ពណ៌'],[light,'ពន្លឺ']]){box.role='group';box.ariaLabel=label}
 for(const [name,label] of Object.entries(themes)){
  const b=btn(label,()=>setTheme(name));b.dataset.name=name
  b.prepend(themeMark(name));colors.append(b)
 }
 for(const [label,value] of [['ភ្លឺ',false],['ងងឹត',true],['តាមឧបករណ៍',null]]){
  const b=btn(label,()=>setLighting(value));b.dataset.dark=value;light.append(b)
 }
 p.append(colors,light);themeControls()
}
// A stepped slider between a small and a large letter. The page itself is
// the preview, so controls update in place and a drag is never interrupted.
function textPicker(p){
 const set=(key,value)=>{prefs(key,value);keepPlace(appearance)}
 const size=el('div',undefined,'segments size'),track=el('div',undefined,'track'),range=el('input')
 size.role='group';size.ariaLabel=range.ariaLabel='ទំហំអក្សរ'
 Object.assign(range,{type:'range',min:-4,max:10,step:2,value:scale})
 const resize=value=>{
  range.value=value;scale=+range.value
  range.setAttribute('aria-valuetext',num((mobile.matches?19:21)+scale))
  set('scale',scale)
 }
 range.setAttribute('aria-valuetext',num((mobile.matches?19:21)+scale))
 range.oninput=()=>resize(range.value)
 const smaller=btn('ក',()=>resize(scale-2)),larger=btn('ក',()=>resize(scale+2))
 smaller.ariaLabel='បង្រួមអក្សរ';larger.ariaLabel='ពង្រីកអក្សរ'
 for(let i=0;i<8;i++)track.append(el('i'))
 track.append(range);size.append(smaller,track,larger);p.append(size)
 function choices(label,current,items){
  const box=el('div',undefined,'segments')
  box.role='group';box.ariaLabel=label
  for(const [name,value,change,face,ic] of items){
   const b=on(btn(name,()=>{change(value);for(const other of box.children)on(other,other===b)},'',ic),value===current)
   if(face)b.style.fontFamily=face
   box.append(b)
  }
  const field=el('div',undefined,'field'),heading=el('small',label)
  heading.ariaHidden='true'
  field.append(heading,box);p.append(field)
 }
 const type=v=>set('plain',plain=v),space=v=>set('loose',loose=v)
 choices('ពុម្ពអក្សរ',plain,[['បែបទំនើប',true,type,'K'],['បែបសៀវភៅ',false,type,'N']])
 choices('គម្លាតបន្ទាត់',loose,[['ធម្មតា',false,space,'','lines'],['ទូលាយ',true,space,'','spaced']])
}
// The cog shows every setting. The text button goes straight to size and type.
function settings(all){
 const p=modal(all?'ការកំណត់':'របៀបអាន'),box=el('div',undefined,'preferences'+(all?'':' textOnly'))
 const near=$('font').getBoundingClientRect()
 $('modal').style.setProperty('--below',near.bottom+12+'px')
 $('modal').style.setProperty('--right',Math.max(12,innerWidth-near.right-60)+'px')
 p.append(box)
 if(all)themePicker(box)
 textPicker(box)
}
$('theme').onclick=()=>setLighting(!dark)
$('settings').onclick=()=>settings(true)
$('search').onclick=find;$('choose').onclick=()=>choose('chapter');$('saved').onclick=saved;$('font').onclick=()=>settings()
$('dismiss').onclick=dismiss
$('modal').onclick=e=>{const a=$('modal').getBoundingClientRect();if(e.target===$('modal')&&(e.clientX<a.left||e.clientX>a.right||e.clientY<a.top||e.clientY>a.bottom))dismiss()}
$('home').onclick=()=>jump(1);$('prev').onclick=()=>jump(chapter-1);$('next').onclick=()=>jump(chapter+1)

document.addEventListener('keydown',e=>{if($('modal').open||$('navigator').open||e.metaKey||e.ctrlKey||e.altKey)return
 if(e.isComposing||e.target.isContentEditable||e.target.matches('input,textarea,select'))return
 if(e.key==='g'){e.preventDefault();choose('book',true)}
 if(e.key==='/'){e.preventDefault();find()}
 if(e.key==='Escape'&&openStudy&&ready)$('close').click()
})
function go(r,t='notes',i=rows[r]?.focus,scroll=true,{remember=true,start=r===current&&i===wi?khmerStart:null}={}){
 if(!Object.hasOwn(rows,r))return
 if(!ready){
  if(r!==current)rememberPlace()
  history.replaceState(null,'','#'+r+'/'+t)
  readText(rows)
  return
 }
 if(remember&&r!==current){
  rememberPlace()
  trail.push([current,tab,wi,true,{remember:false,start:khmerStart}])
  if(trail.length>60)trail.shift()
 }
 khmerStart=start
 current=r;tab=t==='read'?'notes':t;wi=rows[r].g[i-1]?i:rows[r].focus
 let c=+r.split(':')[0]
 if(chapter!==c)drawChapter(c)
 show(t!=='read');light();render();route()
 if(scroll||mobile.matches||isHebrew&&tab==='word')reveal()
}
function jump(c,code=book.book){
 if(code===book.book&&(c<1||c>chapters.length)){
  code=c<1?codes[bookIndex-1]:codes[bookIndex+1]
  if(!code)return
  c=c<1?book.catalog[code].chapters:1
 }
 const r=c+':1',view=openStudy&&!mobile.matches?'notes':'read'
 if(code!==book.book){visit(code,r+'/'+view);return}
 if(!rows[r])return
 go(r,view,rows[r].focus,false)
 $('reading').scrollTop=0
}
function route(){try{history.replaceState(null,'','#'+current+'/'+(openStudy?tab+'/'+wi:'read'))}catch{}}
