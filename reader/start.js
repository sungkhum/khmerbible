'use strict';
const $=id=>document.getElementById(id)
const mobile=matchMedia('(max-width:820px)'), num=x=>String(x).replace(/\d/g,c=>'០១២៣៤៥៦៧៨៩'[c]),addr=r=>book.title+' '+num(r)
const isHebrew=book.language==='he',languageName=isHebrew?'ហេព្រើរ':'ក្រិក'
const dictionaryTitle=isHebrew?'វចនានុក្រមព្រះគម្ពីរ និងពាក្យហេព្រើរ ›':'វចនានុក្រមព្រះគម្ពីរ និងពាក្យក្រិក ›'
// The catalog keeps its stable export order. Read the Old Testament first.
const oldTestament=['GEN','EXO','RUT','JOL','OBA','JON','NAM','HAB','ZEP','HAG','MAL']
const codes=[...oldTestament,...Object.keys(book.catalog).filter(c=>!oldTestament.includes(c))],bookIndex=codes.indexOf(book.book)
$('search').ariaLabel='ស្វែងរកខគម្ពីរ ឬពាក្យ'+languageName
$('parallel').ariaLabel='អានអត្ថបទ'+languageName+'ស្របគ្នា'
const bookURL=(code,ref='1:1')=>(location.protocol==='file:'?code+'.html':'/'+(code==='JHN'?'':code))+'#'+ref
const savedKey=book.book==='JHN'?'saved':'saved.'+book.book
const paths={
 ask:'M8 20L3 22L4 17Q2 15 2 11A10 9 0 1 1 12 20H8M9 8A3 3 0 1 1 13 11L12 12V13M12 16v.1',
 clock:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 6V12L16 14',
 book:'M12 6Q8 3 2 4V19Q8 18 12 21Q16 18 22 19V4Q16 3 12 6V21',
 study:'M12 6Q8 3 2 4V19Q8 18 12 21Q16 18 22 19V4Q16 3 12 6V21M6 9L9 10M6 13L9 14M15 10L18 9M15 14L18 13',
 dictionary:'M5 19V6Q5 3 8 3H19V21H7Q5 21 5 19Q5 17 7 17H19M9 7.5H15M9 11.5H13',
 save:'M6 3H18A1 1 0 0 1 19 4V21L12 16L5 21V4A1 1 0 0 1 6 3Z',
 search:'M18 10.5A7.5 7.5 0 1 1 3 10.5A7.5 7.5 0 0 1 18 10.5M16 16L21 21',
 left:'M15 5L8 12L15 19',right:'M9 5L16 12L9 19',down:'M5 9L12 16L19 9',
 info:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 11V16M12 7.5v.3',
 moon:'M21 14A9 9 0 0 1 10 3A9 9 0 1 0 21 14Z',sun:'M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12M12 1V3M12 21V23M1 12H3M21 12H23M4 4L5.5 5.5M18.5 18.5L20 20M4 20L5.5 18.5M18.5 5.5L20 4',
 cog:'M10.1 5.3L10.4 2.5L13.6 2.5L13.9 5.3L15.4 5.9L17.6 4.2L19.8 6.4L18.1 8.6L18.7 10.1L21.5 10.4L21.5 13.6L18.7 13.9L18.1 15.4L19.8 17.6L17.6 19.8L15.4 18.1L13.9 18.7L13.6 21.5L10.4 21.5L10.1 18.7L8.6 18.1L6.4 19.8L4.2 17.6L5.9 15.4L5.3 13.9L2.5 13.6L2.5 10.4L5.3 10.1L5.9 8.6L4.2 6.4L6.4 4.2L8.6 5.9ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12',
 lines:'M5 7.5H19M5 12H19M5 16.5H19',spaced:'M5 4H19M5 12H19M5 20H19',
 split:'M3 4H21V20H3ZM12 4V20M6 9h3M6 13h3M15 9h3M15 13h3',
 side:'M5 4H19Q21 4 21 6V18Q21 20 19 20H5Q3 20 3 18V6Q3 4 5 4ZM14 4V20',
 copy:'M10 8H19Q21 8 21 10V19Q21 21 19 21H10Q8 21 8 19V10Q8 8 10 8ZM15 5V4Q15 3 13 3H5Q3 3 3 5V13Q3 15 5 15H5',
 x:'M5 5L19 19M5 19L19 5',note:'M14 3H5Q3 3 3 5V19Q3 21 5 21H18Q20 21 20 19V12M8 12L17 3L21 7L12 16L7 17Z',
 link:'M9 15L15 9M10 6L12 4A5.7 5.7 0 0 1 20 12L18 14M6 10L4 12A5.7 5.7 0 0 0 12 20L14 18',
 light:'M9 21H15M9 17C9 13 5 13 5 9A7 7 0 0 1 19 9C19 13 15 13 15 17Z',
 arrow:'M4 12H20M14 6L20 12L14 18',back:'M10 6L4 12L10 18M4 12H20'
}
function icon(id){let ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path')
 for(let [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.75','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))s.setAttribute(k,v)
 p.setAttribute('d',paths[id]);s.append(p);return s}
document.querySelectorAll('[data-i]').forEach(n=>{n.prepend(icon(n.dataset.i));if(n.ariaLabel)n.title=n.ariaLabel})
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
 $('prev').disabled=c===1&&!bookIndex;$('next').disabled=c===chapters.length&&bookIndex===codes.length-1
 $('text').replaceChildren();on($('parallel'),parallel)
 for(let r of Object.keys(verses).filter(r=>r.startsWith(c+':'))){
  const n=r.split(':')[1],v=verses[r],heading=book.headings[c]?.[n]
  if(heading)$('text').append(el('h3',heading,'section'))
  let line=el('div',undefined,'verse');line.id='v'+r
  const number=btn(num(n),()=>go(r,'notes',rows[r].focus,false),'num');number.title=addr(r);number.classList.toggle('stored',marked.has(r))
  const p=el('div',undefined,'passage')
  if(v.alternate||v.bracketed){number.classList.add('rp');number.title+=' · '+(v.alternate||v.bracketed)}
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
const savedRefs=prefs(savedKey),marked=new Set(Array.isArray(savedRefs)?savedRefs:[])
function hasVerse(code,ref){
 const [c,v]=ref.split(':').map(Number)
 return v>=1&&v<=book.counts[code]?.[c-1]
}
function selectionFromHash(){
 const [ref,view,position]=location.hash.slice(1).split('/')
 const valid=/^[1-9]\d*:[1-9]\d*$/.test(ref)&&hasVerse(book.book,ref)
 current=valid?ref:'1:1'
 tab=valid&&Object.hasOwn(tabLabels,view)?view:'notes'
 wi=Number(position)
 khmerStart=null
 show(valid?view!=='read':!mobile.matches)
 $('address').textContent=addr(current)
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
 if(!active||!tabs.clientWidth)return
 tabs.style.setProperty('--indicator','translateX('+active.offsetLeft+'px) scaleX('+active.offsetWidth+')')
 if(active.offsetLeft<tabs.scrollLeft)tabs.scrollLeft=active.offsetLeft
 else if(active.offsetLeft+active.offsetWidth>tabs.scrollLeft+tabs.clientWidth)tabs.scrollLeft=active.offsetLeft+active.offsetWidth-tabs.clientWidth
}
new ResizeObserver(placeIndicator).observe($('tabs'))
function readText(verses){
 rows=verses
 for(const node of document.querySelectorAll('header,nav'))node.inert=false
 for(const ref of marked)if(!Object.hasOwn(verses,ref))marked.delete(ref)
 selectionFromHash()
 drawChapter(Number(current.split(':')[0]),verses)
 $('v'+current).classList.add('current')
 on($('star'),marked.has(current))
 if(!current.endsWith(':1'))reveal(true)
}
appearance()
paintTheme()
selectionFromHash()
chapterLabel(current.split(':')[0])
document.addEventListener('pointerdown',()=>document.body.classList.add('pointer'),true)
document.addEventListener('keydown',()=>document.body.classList.remove('pointer'),true)
