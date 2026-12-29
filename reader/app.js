'use strict';
const $=id=>document.getElementById(id), rows=data.rows, refs=Object.keys(rows)
const mobile=matchMedia('(max-width:820px)'), num=x=>String(x).replace(/\d/g,c=>'០១២៣៤៥៦៧៨៩'[c]),addr=r=>data.title+' '+num(r)
const codes=Object.keys(data.catalog),bookIndex=codes.indexOf(data.book)
const bookURL=(code,ref='1:1')=>'/'+(code==='JHN'?'':code)+'#'+ref
function visit(code,r){
 if(data.book===code){dismiss();go(r);return}
 if(Object.hasOwn(data.catalog,code))location.assign(bookURL(code,r))
}
const savedKey=data.book==='JHN'?'saved':'saved.'+data.book
const paths={
 book:'M12 6Q8 3 2 4V19Q8 18 12 21Q16 18 22 19V4Q16 3 12 6V21',
 study:'M12 6Q8 3 2 4V19Q8 18 12 21Q16 18 22 19V4Q16 3 12 6V21M6 9L9 10M6 13L9 14M15 10L18 9M15 14L18 13',
 save:'M6 3H18A1 1 0 0 1 19 4V21L12 16L5 21V4A1 1 0 0 1 6 3Z',
 search:'M18 10.5A7.5 7.5 0 1 1 3 10.5A7.5 7.5 0 0 1 18 10.5M16 16L21 21',
 left:'M15 5L8 12L15 19',right:'M9 5L16 12L9 19',down:'M5 9L12 16L19 9',
 info:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 11V16M12 7.5v.3',
 moon:'M21 14A9 9 0 0 1 10 3A9 9 0 1 0 21 14Z',sun:'M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12M12 1V3M12 21V23M1 12H3M21 12H23M4 4L5.5 5.5M18.5 18.5L20 20M4 20L5.5 18.5M18.5 5.5L20 4',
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
function link(t,u){const a=el('a',t,'link');a.href=u;a.target='_blank';a.rel='noreferrer';return a}
function on(b,v){b.setAttribute('aria-pressed',String(v));return b}
function fold(t){let d=el('details');d.append(el('summary',t));return d}
function title(t,ic){let h=el('h3',t);if(ic)h.prepend(icon(ic));return h}
function pair(p,z){if(!z)return;for(let l of lang==='both'?['km','en']:[lang])if(z[l]){let a=el('p',z[l]);a.lang=l;p.append(a)}}
function prefs(key,val){try{if(val===undefined)return JSON.parse(localStorage.getItem('jn8.'+key));localStorage.setItem('jn8.'+key,JSON.stringify(val));return true}catch{return false}}
let marked=new Set((prefs(savedKey)||[]).filter(r=>rows[r])),lang=prefs('lang')||'km',dark=prefs('dark')??matchMedia('(prefers-color-scheme: dark)').matches,scale=prefs('scale')||0,loose=!!prefs('loose'),plain=!!prefs('plain')
let current='1:1',wi=5,tab='notes',chapter=0,parallel=false,openStudy=!mobile.matches,trail=[],timer
function msg(t){let b=$('toast');b.hidden=false;b.textContent=t;clearTimeout(timer);timer=setTimeout(()=>b.hidden=true,2400)}
function appearance(){
 let root=document.documentElement;root.classList.toggle('dark',dark)
 document.querySelector('meta[name=theme-color]').content=dark?'#101622':'#ffffff'
 root.style.setProperty('--face',plain?'K':'N');root.style.setProperty('--f',((mobile.matches?19:21)+scale)+'px')
 root.style.setProperty('--lineheight',loose?'2.5':'2.12')
 $('theme').replaceChildren(icon(dark?'sun':'moon'))
}
function show(v){openStudy=v;document.body.classList.toggle('open',v);on($('show'),v)}
const chapters=Array.from({length:data.catalog[data.book].chapters},(_,i)=>i+1)
function drawChapter(c){
 chapter=c;$('chapter').textContent='ជំពូកទី'+num(c);$('chName').textContent=addr(c)
 $('prev').disabled=c===1&&!bookIndex;$('next').disabled=c===chapters.length&&bookIndex===codes.length-1
 $('text').replaceChildren();on($('parallel'),parallel)
 for(let r of refs.filter(r=>r.startsWith(c+':'))){
  const n=r.split(':')[1],v=rows[r],heading=data.headings[c]?.[n]
  if(heading)$('text').append(el('h3',heading,'section'))
  let line=el('div',undefined,'verse');line.id='v'+r
  const number=btn(num(n),()=>go(r,'notes',v.focus,false),'num');number.title=addr(r);number.classList.toggle('stored',marked.has(r))
  const p=el('div',undefined,'passage')
  if(v.alternate||v.bracketed){number.classList.add('rp');number.title+=' · '+(v.alternate||v.bracketed)}
  if(v.alternate||v.bracketed)p.append(el('span',v.alternate?'សំណៅក្រិកផ្សេង · '+v.alternate:'សេចក្ដីបញ្ចប់វែង · ម៉ាកុស ១៦:៩–២០','variant'))
  let last=0
  for(let [j,[start,end,ids]] of v.p.entries()){
   const m=el('span',undefined,'phrase'),links=v.wordLinks.filter(([a,b])=>start<=a&&b<=end)
   m.dataset.index=j
   const remaining=ids.filter(i=>!study.wordLink(v,i))
   const fallback=remaining.includes(v.focus)?v.focus:remaining.find(i=>['N-','V-','A-'].includes(v.g[i-1][3]))||remaining[0]
   function piece(a,b,i,cls){
    const text=v.km.slice(a,b)
    if(!i||!/[ក-ឳ]/u.test(text))return document.createTextNode(text)
    const part=el('span',text,'piece'+(cls?' '+cls:''))
    part.tabIndex=0;part.setAttribute('role','button')
    part.onclick=()=>go(r,'word',i,false)
    part.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();part.click()}}
    return part
   }
   function segment(a,b,i){
    if(a===b)return
    const parent=i?piece(a,b,i):m
    if(i){parent.dataset.word=i;parent.replaceChildren();m.append(parent)}
    const plain=(x,y)=>i?v.km.slice(x,y):piece(x,y,fallback)
    let cursor=a
    for(const [x,y,targets] of v.grammarLinks){
     if(x<a||y>b)continue
     if(cursor<x)parent.append(plain(cursor,x))
     const marker=i?el('em',v.km.slice(x,y),'marker'):piece(x,y,targets[0],'marker')
     marker.dataset.grammar=targets.join(' ')
     parent.append(marker)
     cursor=y
    }
    if(cursor<b)parent.append(plain(cursor,b))
   }
   let offset=start
   for(const [a,b,i] of links){
    segment(offset,a);segment(a,b,i);offset=b
   }
   segment(offset,end)
   p.append(v.km.slice(last,start),m);last=end
  }
  p.append(v.km.slice(last));line.append(number,p);$('text').append(line)
  if(parallel){let g=el('div',undefined,'gline');greek(g,r);p.append(g)}
 }
 $('foot').replaceChildren()
 for(let j of [c-1,c+1])if(j>0&&j<=chapters.length)$('foot').append(btn('ជំពូកទី'+num(j),()=>jump(j),'',j<c?'left':'right'))
 $('reading').scrollTop=0
}
function companions(v,i){
 return new Set(v.grammarLinks.flatMap(([,,ids])=>ids.includes(i)?ids:[]))
}
function greek(parent,r){
 const group=r===current?companions(rows[r],wi):new Set()
 for(let [j,w] of rows[r].g.entries()){
  let b=btn(w[0]+w[1].replace(/[⸃⸅]/g,''),()=>go(r,'word',j+1,false),'word')
  b.dataset.g=r+'/'+(j+1);b.lang='grc';b.classList.toggle('active',r===current&&wi===j+1)
  if(wi!==j+1&&group.has(j+1))b.classList.add('companion')
  parent.append(b,' ')
 }
}
function light(){
 document.querySelectorAll('.passage .gramChosen,.gline .companion').forEach(n=>n.classList.remove('gramChosen','companion'))
 document.querySelectorAll('.verse.current,.phrase.chosen,.piece.chosen,.gline .active').forEach(n=>n.classList.remove('current','chosen','active'))
 const line=$('v'+current),v=rows[current]
 line.classList.add('current')
 const target=line.querySelector('[data-word="'+wi+'"]')
 if(target)target.classList.add('chosen')
 else line.querySelectorAll('.phrase').forEach(m=>m.classList.toggle('chosen',v.p[+m.dataset.index][2].includes(wi)))
 line.querySelectorAll('[data-grammar~="'+wi+'"]').forEach(n=>n.classList.add('gramChosen'))
 const group=companions(v,wi)
 line.querySelectorAll('.word').forEach((b,j)=>{
  b.classList.toggle('active',j+1===wi)
  b.classList.toggle('companion',j+1!==wi&&group.has(j+1))
 })
 on($('star'),marked.has(current))
}
function reveal(top=false){
 let p=$('reading'),n=$('v'+current),a=n.getBoundingClientRect(),b=p.getBoundingClientRect()
 if(!top&&+current.split(':')[1]===1&&!mobile.matches&&p.scrollTop===0)return
 if(top||a.bottom>b.bottom-4||a.top<b.top+60)p.scrollTop+=a.top-b.top-(mobile.matches?63:96)
}
function go(r,t='notes',i=rows[r]?.focus,scroll=true,remember=true){
 if(!Object.hasOwn(rows,r))return
 if(remember&&r!==current){trail.push([current,tab,wi]);if(trail.length>60)trail.shift()}
 current=r;tab=t;wi=rows[r].g[i-1]?i:rows[r].focus
 let c=+r.split(':')[0]
 if(chapter!==c)drawChapter(c)
 show(true);light();render();route()
 if(scroll||mobile.matches)reveal()
}
function jump(c){
 if(c<1||c>chapters.length){
  const code=c<1?codes[bookIndex-1]:codes[bookIndex+1]
  if(code)location.assign(bookURL(code,(c<1?data.catalog[code].chapters:1)+':1')+'/read')
  return
 }
 let r=c+':1';if(!rows[r])return
 const keep=openStudy&&!mobile.matches;go(r,'notes',rows[r].focus,false);show(keep);$('reading').scrollTop=0
}
function route(){try{history.replaceState(null,'','#'+current+'/'+tab+'/'+wi)}catch{}}
function initial(){
 const [r,t,i]=location.hash.slice(1).split('/')
 let valid=Object.hasOwn(rows,r)
 go(valid?r:'1:1',valid&&['notes','word','links','source'].includes(t)?t:'notes',valid?Number(i):rows["1:1"].focus,valid,false)
 if(!valid||t==='read'){show(!mobile.matches);$('reading').scrollTop=0}
}
function phrase(v){return study.aligned(v,wi).map(t=>t.replace(/^[«“(]+|[។?!”»៖)]+$/gu,'')).join(' … ')}
function trans(t){
 const a='αβγδεζηθικλμνξοπρσςτυφχψω',b='a b g d e z ē th i k l m n x o p r s s t y ph ch ps ō'.split(' ')
 return t.toLowerCase().normalize('NFD').replace(/([αεηιουω])([υι]?)\u0314/g,'h$1$2').replace(/[\u0300-\u0300\u0308\u0313\u0314\u0342\u0345]/gu,'').replace(/γ(?=[γξκχ])/g,'n').replace(/ου/g,'ou').split('').map(c=>b[a.indexOf(c)]||c).join('').normalize('NFC')
}
const pos={'N-':'នាម','V-':'កិរិយាសព្ទ','P-':'ធ្នាក់','A-':'គុណនាម','D-':'គុណកិរិយា','C-':'សន្ធានសព្ទ','X-':'និបាតសព្ទ',RA:'ពាក្យកំណត់នាម',RP:'សព្វនាមបុគ្គល',RR:'សព្វនាមទាក់ទង',RD:'សព្វនាមចង្អុល',RI:'សព្វនាមសួរ ឬមិនកំណត់'}
const grammar=[{'1':'បុរសទី១','2':'បុរសទី២','3':'បុរសទី៣'},{P:'បច្ចុប្បន្ន',I:'អតីតកាលមិនទាន់ចប់ (imperfect)',A:'អាអូរីស្ត (aorist)',X:'កាលសម្រេច (perfect)',Y:'អតីតកាលសម្រេច (pluperfect)',F:'អនាគត'},{A:'កត្តុវាចក',M:'វាចកកណ្ដាល',P:'កម្មវាចក'},{I:'បែបប្រាប់',D:'បែបបញ្ជា',S:'បែបសន្មត',N:'ទម្រង់ដើម (infinitive)',P:'គុណកិរិយាសព្ទ (participle)',O:'បែបប្រាថ្នា'},{N:'ករណីប្រធាន (nominative)',G:'ករណី genitive',D:'ករណី dative',A:'ករណី accusative',V:'ករណីហៅ (vocative)'},{S:'ឯកវចនៈ',P:'ពហុវចនៈ'},{M:'បុរសលិង្គ',F:'ស្ត្រីលិង្គ',N:'នបុំសកលិង្គ'},{C:'កម្រិតប្រៀបធៀប'}]
const lemmas=new Map()
for(let r of refs)for(let [j,w] of rows[r].g.entries())if(w[2]){
 let l=w[2].normalize('NFC');if(!lemmas.has(l))lemmas.set(l,[])
 lemmas.get(l).push([r,j+1])
}
const tabLabels={notes:'ការបកប្រែ',guide:'សិក្សា',word:'ភាសាក្រិក',links:'ខពាក់ព័ន្ធ',source:'ប្រភព'}
const detail=$('detail')
function block(head,ic){let s=el('section');if(head)s.append(title(head,ic));detail.append(s);return s}
function langs(){
 let box=el('div',undefined,'pills')
 for(let [key,t] of [['km','ខ្មែរ'],['en','EN'],['both','ទាំងពីរ']])box.append(on(btn(t,()=>{lang=key;prefs('lang',lang);render()}),key===lang))
 return box
}
function reference(r,txt=rows[r].km,fn=()=>go(r)){
 const b=btn('',fn,'result'),body=el('span')
 body.append(txt);b.append(el('b',addr(r)),body);return b
}
function occurrence(r,i){
 const v=rows[r],link=study.wordLink(v,i),body=document.createDocumentFragment()
 // The same lemma can occur twice in one verse with different Khmer renderings.
 const ranges=link?[link]:v.p.filter(([,,ids])=>ids.includes(i))
 const markers=v.grammarLinks.filter(([,,ids])=>ids.includes(i))
 function excerpt(parent,a,b){
  let cursor=a
  for(const [x,y] of markers){
   if(x<a||y>b)continue
   parent.append(v.km.slice(cursor,x),el('em',v.km.slice(x,y),'gramChosen'))
   cursor=y
  }
  parent.append(v.km.slice(cursor,b))
 }
 let offset=0
 for(const [start,end] of ranges){
  excerpt(body,offset,start)
  const mark=el('mark',undefined,link?'exact':'context')
  excerpt(mark,start,end)
  body.append(mark)
  offset=end
 }
 excerpt(body,offset,v.km.length)
 const b=reference(r,body,()=>go(r,'word',i))
 b.firstChild.append(' · '+v.g[i-1][0])
 if(!link)b.firstChild.append(el('small',lang==='en'?'Phrase':'ឃ្លា','scope'))
 return b
}
function notes(v,w){
 let card=btn('',()=>go(current,'word',wi,false),'wordcard')
 let row=el('div',undefined,'row');row.append(el('span',w[0],'gr'),el('span',trans(w[0]),'trans'))
 if(w[3])row.append(el('span',pos[w[3]],'tag'))
 let line=el('div',undefined,'terms');line.append(el('span',phrase(v),'term'),icon('arrow'))
 card.append(row,line);detail.append(card)
 let s=block(),bar=el('div',undefined,'row')
 bar.append(title('ហេតុអ្វីបានជាប្រែដូច្នេះ?','light'),langs());s.append(bar)
 pair(s,v.note);s.append(btn(lang==='en'?'Open study guide':'បើកជំនួយសិក្សា',()=>go(current,'guide',wi,false),'guideButton','study'));pair(s,v.review);pair(s,v.why);pair(s,v.flow)
 if(v.supplement){const f=fold('សេចក្ដីបញ្ចប់ខ្លី');pair(f,v.supplement.note);f.append(el('p',v.supplement.km),el('p',v.supplement.g.map(w=>w[0]+w[1]).join(' '),'gr'));s.append(f)}
 if(v.edit)pair(s,v.edit)
 if(v.decision&&v.why.km!==v.decision.km){let more=fold('ការជ្រើសរើសពាក្យ · សំណៅទី៨');pair(more,v.decision);s.append(more)}
 const b=block('អត្ថបទក្រិក','book')
 greek(b,current)
 b.append(el('div','ចុចលើពាក្យក្រិក ដើម្បីមើលន័យ និងវេយ្យាករណ៍។','mini'))
 if(v.refs.length){let c=block('ខគម្ពីរពាក់ព័ន្ធ','link');for(const z of v.refs.slice(0,2))related(c,z);if(v.refs.length>2)c.append(btn('មើលទាំងអស់ · '+num(v.refs.length),()=>go(current,'links',wi,false),'quiet','link'))}
}
const grammarLabels={
 genitive:['ទំនាក់ទំនង','Genitive'],possessive:['កម្មសិទ្ធិ','Possessive'],
 person:['ប្រធាននៃកិរិយាសព្ទ','Verb subject'],plural:['ពហុវចនៈ','Plural'],
 past:['អតីតកាល','Past'],future:['អនាគតកាល','Future'],
 passive:['កម្មវាចក','Passive'],clause:['របៀបរៀបឃ្លា','Clause structure']
}
function grammarDetails(parent,links){
 const seen=new Set()
 for(const {marker,forms,positions,kind,explanation} of links){
  const key=[marker,kind,...positions].join('/')
  if(seen.has(key))continue
  seen.add(key)
  const card=el('div',undefined,'grammarNote')
  const heading=el('div',undefined,'grammarHead')
  heading.append(el('strong',marker,'gramChosen'),el('span','↔'),el('span',forms.map((f,j)=>j&&positions[j]!==positions[j-1]+1?'… '+f:f).join(' '),'gr'))
  const [km,en]=grammarLabels[kind]
  card.append(heading,el('small',lang==='en'?en+' · draft':km+' · សេចក្ដីព្រាង'))
  pair(card,explanation)
  parent.append(card)
 }
}
function words(v,w){
 const box=block('អត្ថបទក្រិក · '+(v.alternate||'SBLGNT'),'book')
 greek(box,current)
 const s=block(),row=el('div',undefined,'row')
 row.append(el('strong',w[0],'gr'),el('span',trans(w[0]),'trans'),el('span',phrase(v),'tag'))
 s.append(row)
 const narrow=study.wordLink(v,wi)
 s.append(el('small',narrow
  ?(lang==='en'?'Suggested word or compound · draft':'តំណពាក្យ ឬពាក្យផ្សំ · សេចក្ដីព្រាង')
  :(lang==='en'?'Linked to the phrase as a whole.':'ពាក្យនេះភ្ជាប់ទៅឃ្លាទាំងមូល។'),'mini'))
 grammarDetails(s,study.grammarLinks(v,wi))
 if(v.sourcePositions){const [r,n]=v.sourcePositions[wi-1];s.append(el('p','ទីតាំងក្នុងអត្ថបទក្រិក · '+addr(r)+' · '+num(n),'mini'))}
 if(!w[2]){s.append(el('p','អត្ថបទបន្ថែមនេះគ្មានទិន្នន័យវេយ្យាករណ៍ក្នុង MorphGNT ទេ។'));pair(s,v.note);s.append(btn('មើលប្រភព · '+v.alternate,()=>go(current,'source',wi,false),'quiet','book'));return}
 const l=w[2].normalize('NFC'),lex=data.lex[l],occ=lemmas.get(l)
 s.append(el('p','ពាក្យដើម · '+l+'  ('+trans(l)+')'),el('p',[pos[w[3]],...w[4].split('').map((c,i)=>grammar[i][c]).filter(Boolean)].join(' · ')),el('code','MorphGNT   '+w[3]+' '+w[4]+'   ·   '+v.id+'.w'+wi))
 if(data.terms[l])s.append(el('div','ន័យទូទៅ · '+data.terms[l],'gloss'))
 const senses=study.dictionary(current,wi)
 if(senses.length){
  const box=block(lang==='en'?'Dictionary':'ន័យពាក្យ','book')
  box.append(el('small',lang==='en'?'Possible senses and background':'ន័យដែលអាចមាន និងបរិបទ'))
  for(const item of senses)dictionaryCard(box,item,wi)
 }
 if(lex){
   let d=fold('វចនានុក្រម · G'+lex[0]);d.open=true
   d.append(el('p',lex[1]),el('div','ន័យទូទៅតាមវចនានុក្រម Dodson។ ន័យក្នុងខនេះអាស្រ័យលើបរិបទ។','mini'),link('Dodson ↗',data.resources.dodson.base));s.append(d)
 }
 const context=block('កំណត់សម្គាល់អំពីខនេះ','light')
 pair(context,v.note);pair(context,v.why)
 const t=block('ពាក្យដើមនេះក្នុង'+data.title+' · '+num(occ.length)+' ដង','search')
 t.append(el('small','រាប់តែក្នុងអត្ថបទគោល SBLGNT។'))
 let more=btn('បង្ហាញបន្ថែម',append,'quiet'),i=0
 function append(){more.remove();for(let n=0;n<8&&i<occ.length;i++,n++){
  t.append(occurrence(...occ[i]))
 }if(i<occ.length)t.append(more)}
 append()
}
function related(box,[r,z]){
 if(rows[r])box.append(reference(r))
 else if(r.includes(' ')){
  const [code,ref]=r.split(' ')
  box.append(btn(data.catalog[code].title+' '+num(ref),()=>visit(code,ref),'result','right'))
 }
 else if(data.extra[r]){
  let a=data.extra[r],d=fold(a.label+' '+num(r.slice(4).replace('.',':'))),p=el('p',a.words.join(' '),'gr')
  p.dir='rtl';p.lang='he';d.append(p,link('WLC · OSHB ↗',a.url));box.append(d)
 }
 pair(box,z)
}
function links(v){
 const s=block('ខគម្ពីរពាក់ព័ន្ធ','link');s.append(langs())
 for(const z of v.refs)related(s,z)
 const other=refs.filter(r=>!v.refs.some(z=>z[0]===r)&&rows[r].refs.some(z=>z[0]===current))
 if(other.length){let z=block('ខដែលយោងមកខនេះ');for(const r of other)z.append(reference(r))}
 parallelSection(study.studyGuide(current).parallels)
 if(!other.length&&!v.refs.length&&!data.helps.parallels[current]?.length)s.append(el('p','មិនទាន់មានខយោងសម្រាប់ខនេះទេ។'))
 let where=refs.indexOf(current),p=block('ខមុន និងខបន្ទាប់','book')
 for(const r of [refs[where-1],refs[where+1]])if(r)p.append(reference(r))
}
function sources(v){
 let s=block('ប្រភពអត្ថបទ','book')
 if(v.adjacentSource)s.append(link('SBLGNT · '+addr(v.adjacentSource.ref)+' ↗',data.greek+'sblgnt/xml/'+data.xmlName+'.xml#L'+v.adjacentSource.xml))
 if(v.xml)s.append(link('SBLGNT · '+addr(v.sourceRef||current)+' ↗',data.greek+'sblgnt/xml/'+data.xmlName+'.xml#L'+v.xml))
 if(v.m)s.append(link('MorphGNT · L'+v.m+' ↗',data.resources.morph.base+data.morphFile+'#L'+v.m))
 if(v.app.length){
  const d=fold('សំណៅក្រិកផ្សេងៗ · '+num(v.alt.length||1));d.open=!!v.alternate
  if(v.alternate)d.append(el('div',v.g.map(w=>w[0]+w[1]).join(' '),'gr'),el('p','ខនេះមានក្នុងអត្ថបទ '+v.alternate+' ដែលបានកត់នៅក្នុងឯកសារប្រៀបធៀបរបស់ SBLGNT។'))
  for(let t of v.alt)d.append(el('div',t,'gr'))
  d.append(link('SBLGNT · Apparatus ↗',data.greek+'sblgntapp/xml/'+data.xmlName+'.xml#L'+v.app[0]+(v.app.length>1?'-L'+v.app.at(-1):'')));s.append(d)
 }
 const c=block('ប្រៀបធៀបសំណៅ','split')
 for(let [t,x] of [['សំណៅទី៨',v.km],['Khmer ULB 12.1',v.ulb],['សំណៅទី៨ មុនកែសម្រួល',v.previous?.km],['សំណៅទី៦',v.history?.['6']],['សំណៅ 7B',v.history?.['7B']]])if(x)c.append(el('b',t,'mini'),el('p',x))
 c.append(link('Khmer ULB · L'+v.line+' ↗',data.ulb.url+'/src/commit/'+data.ulb.commit+'/'+data.ulb.file.split('/').pop()+'#L'+v.line))
 let e=block('ឯកសារសម្រាប់សិក្សា','study')
 e.append(el('small','តំណទៅឯកសារដើម។ ប្រើលេខសម្គាល់ដើម្បីរកមើលកំណត់សម្គាល់។'))
 let seen=new Set()
 for(let z of v.evidence||[]){
  e.append(link(data.resources[z.source].title+' · '+z.entry+' ↗',z.url),el('code',z.locator));seen.add(z.source+z.locator);pair(e,z.comment)
 }
 for(const k of new Set(v.links.map(a=>a[0]))){
  const ids=v.links.filter(z=>z[0]===k&&!seen.has(k+z[1])).sort((a,b)=>a[2]-b[2])
  if(ids.length){e.append(el('h3',data.resources[k].title));for(let [,id,line] of ids)e.append(link(id.split('=')[1]+' · L'+line+' ↗',data.resources[k].base+'eng/json/'+data.number+'.content.json#L'+line))}
 }
 const adapted=block(lang==='en'?'Study credits':'ប្រភពជំនួយសិក្សា','study')
 pair(adapted,data.helps.changes)
 for(const c of Object.values(data.helps.credits))adapted.append(el('p',c.title+' · '+c.credit,'mini'))
 adapted.append(link('CC BY-SA 4.0 ↗',data.helps.license))
 let t=fold('កំណត់ត្រានៃការបកប្រែ');t.append(el('code',v.id+'\nSHA-256 · '+v.hash),el('small','លេខសម្គាល់អត្ថបទខ្មែរនៃខនេះ។'))
 if(v.edit)pair(t,v.edit)
 detail.append(t,btn('អំពីសំណៅ និងសិទ្ធិប្រើប្រាស់',about,'quiet','info'))
}
function render(){
 const v=rows[current],w=v.g[wi-1]
 $('address').textContent=addr(current)
 $('tabs').replaceChildren(...Object.entries(tabLabels).map(([k,t])=>on(btn(t,()=>{tab=k;render();route()}),k===tab)))
 detail.replaceChildren()
 if(trail.length)detail.append(btn(addr(trail.at(-1)[0]),()=>go(...trail.pop(),true,false),'quiet','back'))
 if(v.alternate||v.bracketed)detail.append(el('p','ខនេះមាននៅក្នុងសំណៅក្រិកខ្លះ។ សូមមើលផ្ទាំង «ប្រភព»។','variant'))
 ;({notes,guide:guidePanel,word:words,links,source:sources})[tab](v,w)
 let nav=el('div',undefined,'row'),idx=refs.indexOf(current)
 for(const delta of [-1,1]){
   const b=btn(delta===1?'ខបន្ទាប់':'ខមុន',()=>go(refs[idx+delta],tab),'quiet',delta===1?'right':'left')
   b.disabled=!refs[idx+delta];nav.append(b)
 }
 detail.append(nav);detail.scrollTop=0
}
function modal(name){
 $('modalTitle').textContent=name;$('panel').replaceChildren()
 if(!$('modal').open)$('modal').showModal()
 $('panel').scrollTop=0;return $('panel')
}
function dismiss(){$('modal').close()}
function choose(){
 const p=modal('សញ្ញាថ្មី · ជ្រើសរើសកណ្ឌ និងជំពូក')
 const panel=el('div'),grid=el('div',undefined,'books'),headings=el('div')
 p.append(panel,grid,headings)
 function pick(code){
  const meta=data.catalog[code],box=el('div',undefined,'chapters')
  for(const child of grid.children)on(child,child.dataset.book===code)
  for(let c=1;c<=meta.chapters;c++)box.append(on(btn(num(c),()=>{
   dismiss()
   if(code===data.book)jump(c)
   else location.assign(bookURL(code,c+':1')+'/read')
  }),code===data.book&&c===chapter))
  headings.hidden=code!==data.book
  panel.replaceChildren(title(meta.title+' · ជំពូក'),box)
  p.scrollTop=0
 }
 for(const code of codes){
  const b=btn(data.catalog[code].title,()=>pick(code))
  b.dataset.book=code;grid.append(b)
 }
 pick(data.book)
 for(const [n,t] of Object.entries(data.headings[chapter]||{}))headings.append(btn(num(n)+'  '+t,()=>{dismiss();const keep=openStudy;go(chapter+':'+n);show(keep);reveal(true)},'result'))
}
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f\u200b-\u200d\s]/g,'').replaceAll('្ដ','្ត').replaceAll('ឲ្យ','ឱ្យ').replace(/[០-៩]/g,c=>c.charCodeAt(0)-6112).toLowerCase().replaceAll('ς','σ')
const index=refs.map(r=>[r,normalize(rows[r].km),normalize(rows[r].g.map(w=>w[0]).join(' ')),normalize(rows[r].g.map(w=>w[2]).join(' '))])
function find(){
 let p=modal('ស្វែងរកក្នុង'+data.title),q=el('input'),box=el('div')
 q.type='search';q.id='query';q.placeholder=data.title+' ១:១ · ពន្លឺ · λόγος';q.ariaLabel='ស្វែងរក'
 p.append(q,box);q.focus()
 function results(){
   const target=study.target(q.value)
   let term=target?.ref||normalize(q.value).replace(/[៖.]/,':')
   box.replaceChildren();p.scrollTop=0
   if(target&&target.code!==data.book){
    const {code,ref}=target
    if(Number(ref.split(':')[0])<=data.catalog[code].chapters)box.append(btn(data.catalog[code].title+' '+num(ref),()=>visit(code,ref),'result','right'))
    return
   }
   if(!term){box.append(el('p','ខសម្រាប់សិក្សា','minor'));for(let r of ['1:1','1:18','3:16','8:12','11:35','14:6','20:31'])if(rows[r])box.append(reference(r,rows[r].km,()=>{dismiss();go(r)}));return}
   const numOnly=/^[0-9]+(:[0-9]+)?$/.test(term)
   let hits=index.filter(([r,...texts])=>numOnly?(r===term||r===term+':1'):texts.some(t=>t.includes(term)))
   box.append(el('div','រកឃើញ '+num(hits.length)+' ខ','mini'))
   let i=0,more=btn('បង្ហាញបន្ថែម',add,'quiet')
   function add(){more.remove();for(let k=0;k<30&&i<hits.length;k++,i++){
    let r=hits[i][0],v=rows[r],j=v.g.findIndex(w=>[w[0],w[2]].some(t=>t&&normalize(t).includes(term)))
    box.append(reference(r,v.km,()=>{dismiss();go(r,j>=0?'word':'notes',j>=0?j+1:v.focus)}))
   }if(i<hits.length)box.append(more)}
   add()
 }
 q.oninput=results;q.onkeydown=e=>{if(e.key==='Enter')box.querySelector('.result')?.click()};results()
}
function saved(){
 let p=modal('ខដែលបានរក្សាទុក · '+data.title)
 if(!marked.size)p.append(el('p','ចុចរូបសញ្ញាចំណាំលើផ្ទាំងសិក្សា ដើម្បីរក្សាទុកខគម្ពីរនៅលើឧបករណ៍នេះ។','help'))
 for(let r of marked)p.append(reference(r,rows[r].km,()=>{dismiss();go(r)}))
}
function settings(){
 const p=modal('របៀបអាន')
 function set(k,v){prefs(k,v);appearance();settings()}
 let s=el('div',undefined,'row')
 s.append(btn('ក −',()=>set('scale',scale=Math.max(-4,scale-2))),el('span',num((mobile.matches?19:21)+scale)+' px'),btn('ក +',()=>set('scale',scale=Math.min(10,scale+2))))
 p.append(title('ទំហំអក្សរ'),s,el('p','ព្រះបន្ទូលគង់នៅជាមួយព្រះជាម្ចាស់។','passage'),title('ពុម្ពអក្សរ'))
 for(let [x,v] of [['អក្សរមានជើង',false],['អក្សរធម្មតា',true]])p.append(on(btn(x,()=>set('plain',plain=v)),plain===v))
 p.append(title('គម្លាតបន្ទាត់'))
 for(let [x,v] of [['ធម្មតា',false],['ទូលាយ',true]])p.append(on(btn(x,()=>set('loose',loose=v)),loose===v))
}
function about(){
 const p=modal('អំពីព្រះបន្ទូល')
 p.append(title('សញ្ញាថ្មី · សេចក្ដីព្រាងទី៨'),el('p','សម្រាប់ការសាកល្បង។ អត្ថបទនេះរៀបចំដោយមានជំនួយពីបញ្ញាសិប្បនិម្មិត ហើយកំពុងរង់ចាំការពិនិត្យពីអ្នកអានខ្មែរ និងអ្នកជំនាញ។ ចំណងជើងតូចៗជាជំនួយសម្រាប់ការអាន។','help'),
 el('p','ចុចលេខខ ដើម្បីអានកំណត់សម្គាល់។ ចុចឃ្លាខ្មែរ ឬពាក្យក្រិក ដើម្បីសិក្សាភាសាដើម។ ឃ្លាមួយអាចភ្ជាប់ទៅនឹងពាក្យក្រិកច្រើន។','help'),
 el('p','សេចក្ដីព្រាងនេះមាន ២៧ កណ្ឌ។ យើងបានកែសម្រួល Khmer ULB ដោយផ្ទៀងផ្ទាត់នឹងអត្ថបទក្រិក SBLGNT។ យើងសម្គាល់ខដែលយកពីសំណៅក្រិកផ្សេងៗដាច់ដោយឡែក។','help'))
 let d=fold('ប្រភព និងសិទ្ធិប្រើប្រាស់');d.append(el('p',data.credits,'help'),link('Khmer ULB · CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'),link('Khmer ULB 12.1',data.ulb.url))
 for(let [k,v] of Object.entries(data.hashes))d.append(el('code',k+' · '+v))
 d.querySelector('p').style.whiteSpace='pre-line';p.append(d)
}
$('search').onclick=find;$('choose').onclick=choose;$('saved').onclick=saved;$('font').onclick=settings
$('dismiss').onclick=dismiss;$('draft').onclick=$('about').onclick=about
$('modal').onclick=e=>{const a=$('modal').getBoundingClientRect();if(e.target===$('modal')&&(e.clientX<a.left||e.clientX>a.right||e.clientY<a.top||e.clientY>a.bottom))dismiss()}
$('home').onclick=()=>jump(1);$('prev').onclick=()=>jump(chapter-1);$('next').onclick=()=>jump(chapter+1)
$('theme').onclick=()=>{dark=!dark;prefs('dark',dark);appearance()}
$('show').onclick=()=>{show(!openStudy);if(openStudy)reveal()}
$('close').onclick=()=>{show(false);reveal()}
$('parallel').onclick=()=>{parallel=!parallel;drawChapter(chapter);light();reveal()}
$('star').onclick=()=>{
 marked.has(current)?marked.delete(current):marked.add(current)
 const ok=prefs(savedKey,[...marked])
 $('v'+current).querySelector('.num').classList.toggle('stored',marked.has(current));light()
 msg(!ok?'រក្សាទុកក្នុងទំព័រនេះប៉ុណ្ណោះ':marked.has(current)?'បានរក្សាទុក':'បានដកចេញ')
}
$('copy').onclick=async()=>{
 const str=addr(current)+' · '+rows[current].km+'\nព្រះបន្ទូល · សេចក្ដីព្រាងទី៨ · Khmer ULB 12.1 adapted · CC BY-SA 4.0 · '+data.ulb.url
 try{await navigator.clipboard.writeText(str);msg('បានចម្លង')}catch{const p=modal('ចម្លងខនេះ'),a=el('textarea');a.rows=6;a.value=str;p.append(a);a.select()}
}
document.addEventListener('keydown',e=>{if($('modal').open||e.metaKey||e.ctrlKey||e.altKey)return
 if(e.key==='/'){e.preventDefault();find()}
 if(e.key==='Escape')show(false)
})
mobile.addEventListener('change',()=>{appearance();show(!mobile.matches);reveal()})
addEventListener('hashchange',initial)
appearance();initial()
