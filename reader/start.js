'use strict';
const $=id=>document.getElementById(id)
const mobile=matchMedia('(max-width:820px)'), num=x=>String(x).replace(/\d/g,c=>'០១២៣៤៥៦៧៨៩'[c]),addr=r=>book.title+' '+num(r)
const isHebrew=book.language==='he',languageName=isHebrew?'ហេព្រើរ':'ក្រិក'
const dictionaryTitle=isHebrew?'វចនានុក្រមព្រះគម្ពីរ និងពាក្យហេព្រើរ ›':'វចនានុក្រមព្រះគម្ពីរ និងពាក្យក្រិក ›'
// The catalog keeps its stable export order. Read the Old Testament first.
const oldTestament=['GEN','EXO','RUT','LAM','JOL','OBA','JON','NAM','HAB','ZEP','HAG','MAL']
const codes=[...oldTestament,...Object.keys(book.catalog).filter(c=>!oldTestament.includes(c))],bookIndex=codes.indexOf(book.book)
$('search').ariaLabel='ស្វែងរកខគម្ពីរ ឬពាក្យ'+languageName
$('parallel').ariaLabel='អានអត្ថបទ'+languageName+'ស្របគ្នា'
const bookURL=(code,ref='1:1')=>(location.protocol==='file:'?code+'.html':'/'+(code==='JHN'?'':code))+'#'+ref
fillIcons()
const el=(tag,t,cls)=>{let x=document.createElement(tag);if(t!==undefined)x.textContent=t;if(cls)x.className=cls;return x}
function btn(t,fn,cls,ic){const b=el('button',t,cls);b.onclick=fn;if(ic)b.prepend(icon(ic));return b}
function on(b,v){b.setAttribute('aria-pressed',String(v));return b}
let lang=prefs('lang')||'km',scale=prefs('scale')||0,loose=!!prefs('loose')
function appearance(){
 const root=document.documentElement
 paintFace();root.style.setProperty('--f',((mobile.matches?19:21)+scale)+'px')
 root.style.setProperty('--lineheight',loose?'2.5':'2.12')
}
function themeControls(){
 $('theme').replaceChildren(icon(dark?'sun':'moon'))
 for(const b of document.querySelectorAll('.themes button'))on(b,b.dataset.name===theme)
 for(const b of document.querySelectorAll('.lighting button'))on(b,b.dataset.dark===String(lighting))
}
document.addEventListener('themechange',themeControls)
const chapters=Array.from({length:book.catalog[book.book].chapters},(_,i)=>i+1)
const tabLabels={notes:'ការបកប្រែ',guide:'សិក្សា',word:'ភាសា'+languageName,links:'ខពាក់ព័ន្ធ',source:'ប្រភព',ask:'សួរ'}
// Saved verses and private notes live in this browser first. Each change has
// a time, and a removal stays as a marker, so an account can merge devices.
// jn8.saved keeps its first shape, a list of verses for each book.
const offlinePage=location.protocol==='file:'
$('mine').hidden=offlinePage
const keyFor=(name,code=book.book)=>name+(code==='JHN'?'':'.'+code)
const isRecord=x=>!!x&&typeof x==='object'&&!Array.isArray(x)
// With storage blocked, choices still last until the page closes.
const held=new Map()
const kept=key=>held.has(key)?held.get(key):prefs(key)
function keep(key,value){
 const ok=prefs(key,value)
 if(ok)held.delete(key);else held.set(key,value)
 return ok
}
// Take the person's verses and notes off this device, and all that waits to
// be sent. Settings stay.
function forget(names='saved|marks|mine|owner|guest'){
 const which=new RegExp('^('+names+')(\\.|$)')
 for(const key of [...held.keys()])if(which.test(key))held.delete(key)
 try{for(const key of Object.keys(localStorage))if(key.startsWith('jn8.')&&which.test(key.slice(4)))localStorage.removeItem(key)}catch{}
}
// Later than anything this browser knows, even when its clock runs behind.
const later=(at=0)=>Math.max(Date.now(),at+1)
// {book:{ref:[time,gone,sent]}}. sent is 1 once the account has the change.
function savedLog(){
 const old=kept('marks'),log={}
 for(const code of codes){
  const book=log[code]={}
  for(const [ref,entry] of Object.entries(isRecord(old)&&isRecord(old[code])?old[code]:{}))if(hasVerse(code,ref)&&Array.isArray(entry)&&Number.isSafeInteger(entry[0]))book[ref]=entry
  // Verses saved before times were kept, or forwarded from the first address.
  const refs=kept(keyFor('saved',code))
  for(const ref of Array.isArray(refs)?refs:[])if(hasVerse(code,ref)&&(!book[ref]||book[ref][1]))book[ref]=[later(book[ref]?.[0]),0]
 }
 return log
}
function writeSaved(log){
 let ok=true
 for(const code of codes){
  const refs=Object.keys(log[code]).filter(ref=>!log[code][ref][1]),key=keyFor('saved',code)
  if(refs.length||kept(key)?.length)ok=keep(key,refs)&&ok
 }
 return keep('marks',Object.fromEntries(Object.entries(log).filter(([,refs])=>Object.keys(refs).length)))&&ok
}
// {ref:[text,time,hash of the wording it was written on,sent]} for one book.
function notesIn(code=book.book){
 const all=offlinePage?null:kept(keyFor('mine',code))
 return Object.fromEntries(Object.entries(isRecord(all)?all:{}).filter(([ref,n])=>hasVerse(code,ref)&&Array.isArray(n)&&typeof n[0]==='string'&&Number.isSafeInteger(n[1])))
}
function markNumber(number,ref){
 number.classList.toggle('stored',marked.has(ref));number.classList.toggle('noted',noted.has(ref))
 number.title=[addr(ref),number.dataset.reading,noted.has(ref)&&'មានចំណាំ'].filter(Boolean).join(' · ')
}
// Read the marks again after a change here, in another tab or from the account.
function loadMarks(){
 marked.clear();noted.clear()
 for(const [ref,[,gone]] of Object.entries(savedLog()[book.book]))if(!gone)marked.add(ref)
 for(const [ref,[text]] of Object.entries(notesIn()))if(text)noted.add(ref)
}
function paintVerseTools(){
 on($('star'),marked.has(current));on($('mine'),tab==='mine')
 $('mine').classList.toggle('has',noted.has(current))
 $('mine').ariaLabel=noted.has(current)?'ចំណាំខ្ញុំ':'សរសេរចំណាំ'
}
// Only the book's name gives way in a narrow pane.
function showAddress(){$('address').replaceChildren(el('span',book.title),' ',el('b',num(current)))}
// A verse can fill several screens above the mobile study sheet. Follow
// just the linked Khmer span, leaving the viewport alone when it fits.
function revealWordLink(){
 if(tab!=='word'||!openStudy||!ready)return false
 if(!isHebrew&&(!mobile.matches||khmerStart===null))return false
 const line=$('v'+current)
 const target=tappedPiece(line)||line.querySelector('.passage .chosen')
 if(!target)return false
 const pane=$('reading'),bounds=pane.getBoundingClientRect(),rect=target.getBoundingClientRect()
 const top=bounds.top+(mobile.matches?0:pane.querySelector('nav').offsetHeight)
 if(bounds.bottom<=top)return true
 if(rect.top<top&&rect.bottom>=bounds.bottom)return true
 if(rect.top<top)pane.scrollTop+=rect.top-top-10
 else if(rect.bottom>bounds.bottom)pane.scrollTop+=Math.min(rect.bottom-bounds.bottom+10,rect.top-top)
 return true
}
function reveal(top=false){
 if(!top&&revealWordLink())return
 let p=$('reading'),n=$('v'+current),a=n.getBoundingClientRect(),b=p.getBoundingClientRect()
 if(!top&&+current.split(':')[1]===1&&!mobile.matches&&p.scrollTop===0)return
 const inset=mobile.matches?12:80
 if(top||a.bottom>b.bottom-4||a.top<b.top+inset)p.scrollTop+=a.top-b.top-inset
}
// Match the top visible verse across changes to line wrapping. A pixel
// scroll offset alone can land several verses away in the wider column.
function keepPlace(change){
 const pane=$('reading'),scroll=pane.scrollTop
 if(!scroll){change();return}
 const top=pane.getBoundingClientRect().top+(mobile.matches?0:67)
 const verse=Array.from($('text').children).find(n=>n.classList.contains('verse')&&n.getBoundingClientRect().bottom>top)
 const y=verse?.getBoundingClientRect().top
 change()
 if(verse) pane.scrollTop+=$(verse.id).getBoundingClientRect().top-y
}
function show(v){
 const layout=()=>document.body.classList.toggle('open',v)
 if(ready&&!mobile.matches&&v!==openStudy)keepPlace(layout)
 else layout()
 openStudy=v
 on($('show'),v)
 $('study').inert=!v||!ready
}
function chapterLabel(c){
 $('chapter').textContent='ជំពូកទី'+num(c)
 $('chName').replaceChildren(el('span',book.title),el('em',num(c)))
 $('choose').ariaLabel=addr(c)
}
function drawChapter(c,verses=rows){
 chapter=c;chapterLabel(c)
 if(ready)reviewChapter()
 $('prev').disabled=c===1&&!bookIndex;$('next').disabled=c===chapters.length&&bookIndex===codes.length-1
 $('text').replaceChildren();on($('parallel'),parallel)
 for(let r of Object.keys(verses).filter(r=>r.startsWith(c+':'))){
  const n=r.split(':')[1],v=verses[r],heading=book.headings[c]?.[n]
  if(heading)$('text').append(el('h3',heading,'section'))
  let line=el('div',undefined,'verse');line.id='v'+r
  line.classList.toggle('highlighted',highlights.has(r))
  const number=btn(num(n),()=>go(r,'notes',rows[r].focus,false),'num')
  const p=el('div',undefined,'passage')
  if(v.alternate||v.bracketed){number.classList.add('rp');number.dataset.reading=v.alternate||v.bracketed}
  markNumber(number,r)
  if(v.alternate||v.bracketed)p.append(el('span',v.alternate?'សំណៅក្រិកផ្សេង · '+v.alternate:'សេចក្ដីបញ្ចប់វែង · ម៉ាកុស ១៦:៩–២០','variant'))
  if(ready)linkPassage(p,v,r)
  else p.append(v.km)
  line.append(number,p);$('text').append(line)
  if(parallel){let g=el('div',undefined,'gline');originalText(g,r);p.append(g)}
 }
 $('foot').replaceChildren()
 for(let j of [c-1,c+1])if(j>0&&j<=chapters.length)$('foot').append(btn('ជំពូកទី'+num(j),()=>jump(j),'',j<c?'left':'right'))
 $('reading').scrollTop=0
}

// The book arrives in two stages. Make the selected chapter readable while
// the larger study records are still in transit, including on deep links.
let rows,current='1:1',wi,khmerStart,tab='notes',chapter=0,parallel=false,openStudy,ready=false
const marked=new Set(),noted=new Set()
function localHighlights(){
 const list=kept(keyFor('highlights'))
 return new Set(Array.isArray(list)?list.filter(r=>hasVerse(book.book,r)):[])
}
let highlights=localHighlights()
function hasVerse(code,ref){
 if(!/^[1-9]\d*:[1-9]\d*$/.test(ref))return false
 const [c,v]=ref.split(':').map(Number)
 return v>=1&&v<=book.counts[code]?.[c-1]
}
function selectionFromHash(){
 const [ref,view,position]=location.hash.slice(1).split('/')
 const valid=hasVerse(book.book,ref)
 current=valid?ref:'1:1'
 tab=valid&&(Object.hasOwn(tabLabels,view)||view==='mine'&&!offlinePage)?view:'notes'
 wi=Number(position)
 khmerStart=null
 show(valid?view!=='read':!mobile.matches)
 showAddress()
 selectTab()
}
for(const [key,label] of Object.entries(tabLabels)){
 const button=btn(label,()=>{tab=key;render();route();revealWordLink()})
 button.dataset.tab=key
 $('tabs').append(button)
}
function selectTab(){
 const tabs=$('tabs')
 for(const button of tabs.children)on(button,button.dataset.tab===tab)
 placeIndicator()
}
function placeIndicator(){
 const tabs=$('tabs'),active=tabs.querySelector('[aria-pressed=true]')
 // A note has its own button, so no tab is current.
 tabs.classList.toggle('none',!active)
 if(!active||!tabs.clientWidth)return
 tabs.style.setProperty('--indicator','translateX('+active.offsetLeft+'px) scaleX('+active.offsetWidth+')')
 if(active.offsetLeft<tabs.scrollLeft)tabs.scrollLeft=active.offsetLeft
 else if(active.offsetLeft+active.offsetWidth>tabs.scrollLeft+tabs.clientWidth)tabs.scrollLeft=active.offsetLeft+active.offsetWidth-tabs.clientWidth
}
new ResizeObserver(placeIndicator).observe($('tabs'))
function readText(verses){
 rows=verses
 for(const node of document.querySelectorAll('header,nav'))node.inert=false
 selectionFromHash()
 drawChapter(Number(current.split(':')[0]),verses)
 $('v'+current).classList.add('current')
 paintVerseTools()
 if(!current.endsWith(':1'))reveal(true)
}
appearance()
paintTheme()
loadMarks()
selectionFromHash()
chapterLabel(current.split(':')[0])
document.addEventListener('pointerdown',()=>document.body.classList.add('pointer'),true)
document.addEventListener('keydown',()=>document.body.classList.remove('pointer'),true)
