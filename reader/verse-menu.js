// A chapter link leaves the review panel closed. Explicit verse links open
// it even on verse one, which normally means the start of a chapter.
function reviewChapter(){
 const a=$('reviewChapter')
 a.hidden=!account.sites.review
 if(!a.hidden)a.href=account.sites.review+'/'+book.book+'#'+chapter+':1'
}
account.onchange(reviewChapter)
function reviewURL(ref){
 const query=ref.endsWith(':1')?'?action=review':''
 return account.sites.review+'/'+book.book+query+'#'+ref
}

// Highlights stay on this device, separate from synced bookmarks and notes.
function paintHighlights(){
 highlights=localHighlights()
 for(const line of $('text').querySelectorAll('.verse'))line.classList.toggle('highlighted',highlights.has(line.id.slice(1)))
}
function toggleHighlight(ref){
 const list=localHighlights(),remove=list.has(ref)
 if(remove)list.delete(ref);else list.add(ref)
 const saved=keep(keyFor('highlights'),[...list])
 paintHighlights()
 msg(!saved?'រក្សាទុកក្នុងទំព័រនេះប៉ុណ្ណោះ':remove?'បានលុបពណ៌':'បានគូសពណ៌លើឧបករណ៍នេះ')
}
addEventListener('storage',e=>{if(e.key===null||e.key==='jn8.'+keyFor('highlights'))paintHighlights()})

// The menu acts on the verse under the pointer without changing the study
// selection. Touch readers can tap the verse number and then the more button.
const verseMenu=$('verseMenu'),verseMore=$('verseMore')
let menuTrigger
function closeVerseMenu(restore=false){
 if(verseMenu.hidden)return
 verseMenu.hidden=true
 verseMore.ariaExpanded='false'
 if(restore)menuTrigger.focus({preventScroll:true})
}
function showVerseMenu(ref,trigger,point,last=false){
 menuTrigger=trigger
 const title=el('div',addr(ref))
 title.id='menuRef'
 verseMenu.replaceChildren(title)
 function item(label,ic,action){
  const link=typeof action==='string',b=el(link?'a':'button',label)
  b.role='menuitem';b.tabIndex=-1;b.prepend(icon(ic))
  if(link){
   b.href=action;b.target='_blank';b.rel='noopener';b.append(icon('open'))
  }
  b.onclick=()=>{closeVerseMenu(true);if(!link)action()}
  verseMenu.append(b)
 }
 item(highlights.has(ref)?'លុបពណ៌':'គូសពណ៌','marker',()=>toggleHighlight(ref))
 item('ចម្លងខនេះ','copy',()=>copyVerse(ref))
 if(account.sites.review){
  item('ស្នើការកែតម្រូវ','pencil',()=>correction(ref))
  item('ជួយពិនិត្យខនេះ','check',reviewURL(ref))
 }
 verseMenu.hidden=false
 const rect=trigger.getBoundingClientRect(),w=verseMenu.offsetWidth,h=verseMenu.offsetHeight
 const x=point?point.clientX+3:rect.right-w,y=point?point.clientY:rect.bottom
 const above=(point?point.clientY:rect.top)-h-5
 const clamp=(n,max)=>Math.max(8,Math.min(n,max-8))
 verseMenu.style.left=clamp(x,innerWidth-w)+'px'
 verseMenu.style.top=clamp(y+5+h<=innerHeight-8?y+5:above,innerHeight-h)+'px'
 verseMore.ariaExpanded=String(trigger===verseMore)
 const first=last?verseMenu.lastElementChild:title.nextElementSibling
 first.focus({preventScroll:true})
}
verseMore.onclick=()=>verseMenu.hidden?showVerseMenu(current,verseMore):closeVerseMenu(true)
verseMore.onkeydown=e=>{
 if(!['ArrowDown','ArrowUp'].includes(e.key))return
 e.preventDefault();showVerseMenu(current,verseMore,null,e.key==='ArrowUp')
}
const verseText=$('text')
// WebKit selects a word between the secondary press and contextmenu.
// Leave selections the reader made before pressing to the native menu.
let unselectedLine
verseText.addEventListener('pointerdown',e=>{
 unselectedLine=e.pointerType==='mouse'&&(e.button===2||e.ctrlKey)&&getSelection()?.type!=='Range'?e.target.closest('.verse'):null
})
verseText.oncontextmenu=e=>{
 const line=e.target.closest('.verse'),selection=getSelection(),automatic=line===unselectedLine
 unselectedLine=null
 if(!line||e.shiftKey||e.pointerType==='touch'||e.target.closest('.gline'))return
 if(selection?.type==='Range'){
  if(!automatic)return
  selection.removeAllRanges()
 }
 e.preventDefault()
 showVerseMenu(line.id.slice(1),e.target.closest('.piece,.num')||line.firstChild,e.clientX||e.clientY?e:null)
}
verseText.addEventListener('keydown',e=>{
 if(!(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'))return
 const line=e.target.closest('.verse')
 if(!line||e.target.closest('.gline')||getSelection()?.type==='Range')return
 e.preventDefault();showVerseMenu(line.id.slice(1),e.target)
})
verseMenu.onkeydown=e=>{
 e.stopPropagation()
 if(e.key==='Escape'||e.key==='Tab'){
  if(e.key==='Escape')e.preventDefault()
  closeVerseMenu(true);return
 }
 const items=[...verseMenu.querySelectorAll('[role=menuitem]')],i=items.indexOf(e.target)
 const next={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:items.length-1}[e.key]
 if(e.key===' '){e.preventDefault();e.target.click()}
 if(typeof next==='number'){
  e.preventDefault();items[(next+items.length)%items.length].focus()
 }
}
function outsideMenu(e){
 if(!verseMenu.hidden&&!verseMenu.contains(e.target)&&!verseMore.contains(e.target))closeVerseMenu()
}
document.addEventListener('pointerdown',outsideMenu,true)
document.addEventListener('focusin',outsideMenu)
for(const event of ['blur','resize','hashchange','pagehide'])addEventListener(event,()=>closeVerseMenu())
for(const pane of [$('reading'),$('detail')])pane.addEventListener('scroll',()=>closeVerseMenu())
