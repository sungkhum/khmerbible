'use strict'
const d=dictionaryData,api=createDictionary(d),$=id=>document.getElementById(id)
const query=$('query'),filter=$('filter'),entry=$('entry'),list=$('results')
const num=x=>String(x).replace(/\d/g,c=>'០១២៣៤៥៦៧៨៩'[c])
const node=(tag,s,cls)=>{const e=document.createElement(tag);if(s)e.textContent=s;if(cls)e.className=cls;return e}
const button=(s,fn)=>{const b=node('button',s);b.onclick=fn;return b}
const link=(s,u)=>{const a=node('a',s);a.href=u;return a}
const hebrew=s=>Object.assign(node('bdi',s),{lang:'he',dir:'rtl'})
const key=id=>'#'+encodeURIComponent(id).replace('%2F','/')
const path=(code,ref,pos)=>bible(code,'#'+ref+(pos?'/word/'+pos:'/guide'))
const phone=matchMedia('(max-width:820px)')
let shown='',active
$('mode').onclick=()=>setLighting(!dark)
function results(){
 const raw=query.value,group=filter.value
 list.replaceChildren()
 list.scrollTop=0
 let offset=0
 function more(){
  const {hits,total}=api.search(raw,group,50,offset)
  $('count').textContent='រកឃើញ '+num(total)+' ពាក្យ'
  if(!total)list.append(node('p','សូមសាកល្បងពាក្យផ្សេង ឬប្ដូរប្រភេទ។'))
  for(const x of hits){
   const a=link('',key(x.id))
   a.dataset.key=x.id
   a.setAttribute('aria-current',String(x.id===shown))
   const title=node('b')
   title.append(x.category==='hebrew'?hebrew(x.title):x.title)
   a.append(title,node('small',x.subtitle))
   a.onclick=()=>{active=a;if(location.hash===a.hash)openEntry(x.id)}
   list.append(a)
  }
  offset+=hits.length
  if(offset<total){
   const b=button('បង្ហាញបន្ថែម',()=>{const last=b.previousElementSibling;b.remove();more();last.nextElementSibling?.focus()})
   list.append(b)
  }
 }
 more()
}
// Its own icon leads to the word list, as the page is already open.
$('words').onclick=e=>{
 if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
 e.preventDefault()
 if(phone.matches&&document.body.classList.contains('showEntry'))back()
 else query.focus()
}
function back(){
 history.replaceState(null,'',location.pathname+location.search)
 document.body.classList.remove('showEntry')
 if(active?.isConnected)active.focus({preventScroll:true});else query.focus()
}
function paragraphs(box,article,lang){
 if(!article)return
 const s=node('section');s.lang=lang
 if(lang==='en')s.append(node('h3',article.title))
 for(const t of article.body)s.append(node('p',t))
 if(article.tips.length){
  const more=node('details')
  more.append(node('summary',lang==='km'?'ការណែនាំអំពីការបកប្រែ':'Translation guidance'))
  for(const t of article.tips)more.append(node('p',t))
  s.append(more)
 }
 const src=d.sources[lang+'_tw']
 s.append(link(src.title+' ↗',src.base+article.path))
 box.append(s)
}
function referenceList(box,id){
 const refs=node('div',null,'refs links')
 let offset=0
 const picker=node('select')
 picker.setAttribute('aria-label','ជ្រើសកណ្ឌគម្ពីរ')
 picker.add(new Option('គ្រប់កណ្ឌ',''))
 const greek=id.startsWith('greek/')
 if(greek||id.startsWith('hebrew/')){
  const books=Object.keys(d.books)
  const word=greek?d.greek[id.slice(6)]:d.hebrew[id.slice(7)]
  for(const i of new Set(word.uses.map(x=>x[0])))picker.add(new Option(d.books[books[i]],books[i]))
 }
 const section=node('section')
 const heading=node('h3')
 section.append(heading)
 if(picker.options.length>2)section.append(picker)
 section.append(refs)
 function more(){
  const x=api.lookup(id,offset,30,picker.value)
  if(!x.total)return
  heading.textContent=(greek?'ការប្រើពាក្យនេះក្នុងសញ្ញាថ្មី':x.type==='hebrew'?'ការប្រើពាក្យនេះក្នុងសញ្ញាចាស់':'ខគម្ពីរសម្រាប់សិក្សា')+' · '+num(x.total)
  if(x.type!=='topic')for(const {book,ref,position,form} of x.occurrences){
   const a=link('',path(book,ref,position)),label=node('span')
   label.append(d.books[book]+' '+num(ref)+' · ',greek?form:hebrew(form),' · ទី'+num(position))
   a.append(label)
   refs.append(a)
  }
  else for(const ref of x.references){
   const [c,r]=ref.split(' ')
   refs.append(link(d.books[c]+' '+num(r),path(c,r)))
  }
  offset+=30
  if(offset<x.total){
   const b=button('បង្ហាញបន្ថែម',()=>{const prev=b.previousElementSibling;b.remove();more();prev.nextElementSibling?.focus()})
   refs.append(b)
  }
  if(!section.parentNode)box.append(section)
 }
 picker.onchange=()=>{offset=0;refs.replaceChildren();more()}
 more()
}
function openEntry(id,move=true){
 if(id.startsWith('greek/'))id=id.normalize('NFC')
 const x=api.lookup(id)
 const box=node('div')
 box.append(Object.assign(button('‹ បញ្ជីពាក្យ',back),{id:'back'}))
 if(!x)box.append(node('h2','រកមិនឃើញពាក្យនេះទេ'))
 else if(x.type==='topic'){
  const title=x.km?.title||x.en.title
  box.append(node('div','វចនានុក្រមព្រះគម្ពីរ','label'),node('h2',title))
  if(x.alias&&x.alias!==title)box.append(node('small','សំណៅទី៨ · '+x.alias))
  paragraphs(box,x.km,'km')
  paragraphs(box,x.en,'en')
  referenceList(box,id)
 }else{
  const isHebrew=x.type==='hebrew'
  const title=node('h2')
  title.append(isHebrew?hebrew(x.lemma):x.lemma)
  const label=isHebrew?(['3026 a','3026 b'].includes(x.code)?'ពាក្យអារ៉ាម':'ពាក្យហេព្រើរ')+' · OSHB '+x.code:'ពាក្យដើមក្រិក'+(x.strong?' · '+x.strong:'')
  box.append(node('div',label,'label'),title)
  for(const [code,sense] of isHebrew?Object.entries(x.books):[['',x]]){
   if(code)box.append(node('h3',d.books[code]))
   const english=node('p',sense.gloss);english.lang='en'
   box.append(node('p',sense.km),english)
  }
  if(isHebrew){
   box.append(node('small','ពាក្យដែលមានលេខសម្គាល់ OSHB ដូចគ្នាត្រូវបានដាក់ជាក្រុម។ សូមអានខនីមួយៗដើម្បីយល់ន័យតាមបរិបទ។'))
  }else box.append(node('small',x.source+' · '+x.id))
  if(x.renderings.length){
   box.append(node('h3','សេចក្ដីប្រែខ្មែរដែលភ្ជាប់ជាញឹកញាប់'),node('p',x.renderings.map(([s,n])=>s+' ('+num(n)+')').join(' · ')),node('small','រាប់តែពាក្យដែលភ្ជាប់ដោយផ្ទាល់។ សូមអានបរិបទដើម្បីយល់ន័យក្នុងខនីមួយៗ។'))
  }
  const forms=node('details')
  const spellings=node('p',x.forms.join(' · '))
  if(isHebrew)Object.assign(spellings,{lang:'he',dir:'rtl'})
  forms.append(node('summary','ទម្រង់ពាក្យ · '+num(x.forms.length)),spellings)
  box.append(forms)
  referenceList(box,id)
 }
 const footer=node('footer')
 if(x?.type==='hebrew'){
  const note=node('p','Draft contextual glosses grouped by the final OSHB code. The heading shows the first written form. Read each verse for its sense.')
  note.lang='en'
  footer.append(note,...Object.entries(x.books).map(([code,sense])=>link(d.books[code]+' · WLC ↗',sense.url)),link('OSHB · CC BY 4.0 ↗','https://creativecommons.org/licenses/by/4.0/'),
   link('Khmer ULB 12.1 · Wycliffe Associates and contributors ↗','https://content.bibletranslationtools.org/WA-Catalog/km_ulb'),link('Revised Khmer draft · CC BY-SA 4.0 ↗','https://creativecommons.org/licenses/by-sa/4.0/'))
 }else{
  footer.append(node('p','សេចក្ដីព្រាងសម្រាប់សិក្សា។ ប្រភពខ្មែរ និងអង់គ្លេសមានការកែសម្រួល ហើយអាចខុសគ្នា។ សេចក្ដីពន្យល់ត្រូវការការពិនិត្យបន្ថែម។'))
  footer.append(node('p','Wycliffe Associates Inc. · Door43 World Missions Community. Original work available at https://door43.org/. Adapted and normalized for this draft. No endorsement implied.'))
  footer.append(link('CC BY-SA 4.0 ↗','https://creativecommons.org/licenses/by-sa/4.0/'),link('Dodson · public domain ↗',d.lexSources.Dodson.base),link('UBS · CC BY-SA 4.0 ↗',d.lexSources.UBS.base),node('p',d.ubsCredit),link('SBLGNT · Michael W. Holmes ↗','https://sblgnt.com/'),link('MorphGNT · James Tauber and contributors ↗',d.morph),link('CC BY-SA 3.0 ↗','https://creativecommons.org/licenses/by-sa/3.0/'))
 }
 box.append(footer)
 entry.replaceChildren(box)
 shown=id
 for(const a of list.querySelectorAll('a'))a.setAttribute('aria-current',String(a.dataset.key===id))
 document.title=(x?.lemma||x?.km?.title||x?.en?.title||'ព្រះគម្ពីរ')+' · វចនានុក្រម'
 if(move){document.body.classList.add('showEntry');entry.focus({preventScroll:true})}
 entry.scrollTop=0
}
function route(){
 let id=''
 try{id=decodeURIComponent(location.hash.slice(1))}catch{}
 // A search passed on from the reader.
 if(id.startsWith('search/')){
  query.value=id.slice(7);filter.value='all';results()
  const first=list.querySelector('a')
  if(first&&!phone.matches)openEntry(first.dataset.key,false)
  else document.body.classList.remove('showEntry')
 }else if(id)openEntry(id)
 else{document.body.classList.remove('showEntry');openEntry('faith',false)}
}
query.oninput=results
filter.onchange=results
query.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter')list.querySelector('a')?.click()}
addEventListener('keydown',e=>{
 if(e.key==='Escape'&&phone.matches&&document.body.classList.contains('showEntry'))back()
 if(e.key==='/'&&e.target!==query&&!e.metaKey&&!e.ctrlKey){e.preventDefault();document.body.classList.remove('showEntry');query.focus()}
})
addEventListener('hashchange',route)
results();route()
// Get Khmer search ready in short steps, so the first key typed is not slow.
setTimeout(function step(){if(!api.prepare(6))setTimeout(step,20)},300)
