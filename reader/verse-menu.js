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
function toggleHighlight(range){
 const list=localHighlights(),remove=range.every(r=>list.has(r))
 for(const ref of range){if(remove)list.delete(ref);else list.add(ref)}
 const saved=keep(keyFor('highlights'),[...list])
 paintHighlights()
 msg(!saved?'រក្សាទុកក្នុងទំព័រនេះប៉ុណ្ណោះ':remove?'បានលុបពណ៌':'បានគូសពណ៌លើឧបករណ៍នេះ')
}
addEventListener('storage',e=>{if(e.key===null||e.key==='jn8.'+keyFor('highlights'))paintHighlights()})

// A range always follows the displayed chapter, even for a backwards drag.
const verseText=$('text'),verseMenu=$('verseMenu'),verseMore=$('verseMore')
const verseNumber=r=>r.split(':')[1]
function rangeLabel(range){
 return num(range[0]+(range.length>1?'–'+verseNumber(range.at(-1)):''))
}
function copyVerses(range){
 const text=range.length===1?' · '+rows[range[0]].km:
  range.map(r=>'\n'+num(verseNumber(r))+' '+rows[r].km).join('')
 copyText(book.title+' '+rangeLabel(range)+text+'\nព្រះបន្ទូល · សេចក្ដីព្រាងទី៨ · Khmer ULB 12.1 adapted · CC BY-SA 4.0 · '+data.ulb.url)
}
async function copyText(text){
 try{await navigator.clipboard.writeText(text);msg('បានចម្លង')}
 catch{const p=modal('ចម្លង'),a=el('textarea');a.rows=6;a.value=text;p.append(a);a.select()}
}
$('copy').onclick=()=>copyVerses([current])

// The chapter toolbar doubles as a range picker. Picking never navigates
// to a word or changes the verse being studied.
const copyBar=$('copyBar'),copyRange=$('copyRange')
let picking
function pickEnd(line){
 const {lines,start}=picking,end=lines.indexOf(line)
 picking.end=end
 const lo=Math.min(start,end),hi=Math.max(start,end)
 picking.range=lines.slice(lo,hi+1).map(n=>n.id.slice(1))
 lines.forEach((n,i)=>n.classList.toggle('picked',i>=lo&&i<=hi))
 $('copyRef').textContent=rangeLabel(picking.range)
 copyRange.ariaLabel='ចម្លង '+book.title+' '+rangeLabel(picking.range)
}
function startPicking(ref,trigger){
 const lines=[...verseText.querySelectorAll('.verse')],line=$('v'+ref)
 picking={lines,start:lines.indexOf(line),trigger,scroll:$('reading').scrollTop}
 getSelection()?.removeAllRanges()
 document.body.classList.add('picking')
 copyBar.hidden=false
 pickEnd(line)
 copyRange.focus({preventScroll:true})
 line.scrollIntoView({block:'nearest'})
}
function stopPicking(restore=true){
 if(!picking)return
 const {trigger,scroll}=picking
 picking=null
 document.body.classList.remove('picking')
 copyBar.hidden=true
 for(const n of verseText.querySelectorAll('.picked'))n.classList.remove('picked')
 if(restore){
  $('reading').scrollTop=scroll
  trigger.focus({preventScroll:true})
 }
}
$('cancelCopy').onclick=()=>stopPicking()
copyRange.onclick=()=>{
 const {range}=picking
 stopPicking()
 copyVerses(range)
}
document.addEventListener('click',e=>{
 if(!picking||copyBar.contains(e.target))return
 const line=e.target.closest('#text .verse')
 if(!line){stopPicking(false);return}
 e.stopPropagation()
 pickEnd(line)
 copyRange.focus({preventScroll:true})
},true)
document.addEventListener('keydown',e=>{
 if(!picking||e.metaKey||e.ctrlKey||e.altKey)return
 if(e.key==='Escape'){
  e.preventDefault();e.stopPropagation();stopPicking()
 }else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
  e.preventDefault()
  const line=picking.lines[picking.end+(e.key==='ArrowDown'?1:-1)]
  if(line){pickEnd(line);line.scrollIntoView({block:'nearest'})}
 }else if(e.key==='/'||e.key==='g')stopPicking()
},true)
for(const event of ['hashchange','pagehide'])addEventListener(event,()=>stopPicking(false))

// Keep a snapshot of selected text. Focusing a menu item can collapse it.
let menuTrigger
function closeVerseMenu(restore=false){
 if(verseMenu.hidden)return
 verseMenu.hidden=true
 verseMore.ariaExpanded='false'
 if(restore)menuTrigger.focus({preventScroll:true})
}
function showVerseMenu(ref,trigger,{point,last,selected}={}){
 menuTrigger=trigger
 const range=selected?.range||[ref],many=range.length>1
 const title=el('div',book.title+' '+rangeLabel(range))
 title.id='menuRef'
 verseMenu.replaceChildren(title)
 function item(label,ic,action,cls){
  const link=typeof action==='string',b=el(link?'a':'button',label,cls)
  b.role='menuitem';b.tabIndex=-1;b.prepend(icon(ic))
  if(link){
   b.href=action;b.target='_blank';b.rel='noopener';b.append(icon('open'))
  }
  b.onclick=()=>{closeVerseMenu(true);if(!link)action()}
  verseMenu.append(b)
 }
 item(range.every(r=>highlights.has(r))?'លុបពណ៌':'គូសពណ៌','marker',()=>{
  if(selected)getSelection().removeAllRanges()
  toggleHighlight(range)
 })
 item(many?'ចម្លង '+num(range.length)+' ខ':'ចម្លងខនេះ','copy',()=>copyVerses(range))
 if(selected)item('ចម្លងអត្ថបទដែលបានជ្រើស','note',()=>copyText(selected.text))
 if(!many){
  item('ចម្លងច្រើនខ…','lines',()=>startPicking(ref,trigger))
  if(account.sites.review){
   item('ស្នើការកែតម្រូវ','pencil',()=>correction(ref),'correctionItem')
   item('ជួយពិនិត្យខនេះ','check',reviewURL(ref))
  }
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
 e.preventDefault();showVerseMenu(current,verseMore,{last:e.key==='ArrowUp'})
}
function selectedVerses(){
 const s=getSelection()
 if(s?.type!=='Range'||!verseText.contains(s.anchorNode)||!verseText.contains(s.focusNode))return
 const span=s.getRangeAt(0),text=s.toString()
 if(!text.trim())return
 const range=[]
 for(const p of verseText.querySelectorAll('.passage')){
  if(!span.intersectsNode(p))continue
  // A drag ending at the start of a line hasn't selected its text.
  const part=document.createRange()
  part.selectNodeContents(p)
  if(p.contains(span.startContainer))part.setStart(span.startContainer,span.startOffset)
  if(p.contains(span.endContainer))part.setEnd(span.endContainer,span.endOffset)
  if(part.toString().trim())range.push(p.parentElement.id.slice(1))
 }
 if(range.length)return {text,range}
}
// WebKit can replace a whole selection with one word between pointerdown
// and contextmenu. Save it before the secondary press, including Ctrl+click.
let secondary
verseText.addEventListener('pointerdown',e=>{
 secondary=null
 if(e.pointerType!=='mouse'||e.shiftKey||!(e.button===2||e.ctrlKey))return
 const line=e.target.closest('.verse'),s=getSelection()
 if(line)secondary={line,span:s?.type==='Range'?s.getRangeAt(0).cloneRange():null}
})
verseText.oncontextmenu=e=>{
 const line=e.target.closest('.verse'),press=secondary
 secondary=null
 if(!line||e.shiftKey||e.pointerType==='touch'||e.target.closest('.gline'))return
 e.preventDefault()
 if(picking){pickEnd(line);return}
 if(line===press?.line){
  const s=getSelection()
  s.removeAllRanges()
  if(press.span?.intersectsNode(line))s.addRange(press.span)
 }
 const ref=line.id.slice(1),selected=selectedVerses()
 showVerseMenu(ref,e.target.closest('.piece,.num')||line.firstChild,{
  point:e.clientX||e.clientY?e:null,selected:selected?.range.includes(ref)?selected:null
 })
}
document.addEventListener('keydown',e=>{
 if(picking||!(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'))return
 if((e.target!==document.body&&!verseText.contains(e.target))||e.target.closest('.gline'))return
 const selected=selectedVerses()
 const line=selected?$('v'+selected.range[0]):e.target.closest('.verse')
 if(!line)return
 e.preventDefault()
 showVerseMenu(line.id.slice(1),selected?line.firstChild:e.target,{selected})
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
