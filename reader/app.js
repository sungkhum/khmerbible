'use strict';
rows=data.rows
searchIndex=undefined
const refs=Object.keys(rows)
function linkPassage(p,v,r){
 let last=0
 // A supplied Khmer marker has a reason, but no written word position.
 const markers=v.supplied?.length
  ?[...v.grammarLinks,...v.supplied.map(({start,marker})=>[start,start+marker.length,[]])].sort((a,b)=>a[0]-b[0])
  :v.grammarLinks
  for(let [j,[start,end,ids]] of v.p.entries()){
   const m=el('span',undefined,'phrase'),links=v.wordLinks.filter(([a,b])=>start<=a&&b<=end)
   m.dataset.index=j
   const remaining=ids.filter(i=>!study.wordLink(v,i))
   const fallback=remaining.includes(v.focus)?v.focus:remaining.find(i=>['N-','V-','A-'].includes(v.g[i-1][3]))||remaining[0]
   function piece(a,b,i,cls){
    const text=v.km.slice(a,b)
    if((!i&&cls!=='supplied')||!/[ក-ឳ]/u.test(text))return document.createTextNode(text)
    const part=el('span',text,'piece'+(cls?' '+cls:''))
    if(i)part.dataset.start=a
    part.tabIndex=0;part.setAttribute('role','button')
    part.onclick=()=>{
     if(i){go(r,'word',i,false,{start:a});return}
     go(r,'notes',v.focus,false)
     const note=detail.querySelector('[data-supplied="'+a+'"]')
     note.open=true
     note.firstChild.focus({preventScroll:true})
     note.scrollIntoView({block:'nearest'})
    }
    part.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();part.click()}}
    return part
   }
   function segment(a,b,i){
    if(a===b)return
    const parent=i?piece(a,b,i):m
    if(i){parent.dataset.word=i;parent.replaceChildren();m.append(parent)}
    const plain=(x,y)=>i?v.km.slice(x,y):piece(x,y,fallback,'context')
    let cursor=a
    for(const [start,end,targets] of markers){
     // A group marker can span multiple separately tappable words.
     const x=Math.max(start,a),y=Math.min(end,b)
     if(x>=y)continue
     if(cursor<x)parent.append(plain(cursor,x))
     if(targets.length){
      const marker=i?el('em',v.km.slice(x,y),'marker'):piece(x,y,targets[0],'marker')
      marker.dataset.grammar=targets.join(' ')
      marker.dataset.markerStart=start
      parent.append(marker)
     }else parent.append(piece(x,y,null,'supplied'))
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
  p.append(v.km.slice(last))
}
function link(t,u){const a=el('a',t,'link');a.href=u;a.target='_blank';a.rel='noreferrer';return a}
function fold(t){let d=el('details');d.append(el('summary',t));return d}
function pair(p,z){if(!z)return;for(let l of lang==='both'?['km','en']:[lang])if(z[l]){let a=el('p',z[l]);a.lang=l;p.append(a)}}
let trail=[],timer
function msg(t){
 const toast=$('toast')
 toast.textContent=t;toast.classList.add('visible')
 clearTimeout(timer);timer=setTimeout(()=>toast.classList.remove('visible'),2400)
}
// A source word can explain several Khmer markers. A Khmer tap selects
// just one piece, even when adjacent pieces share that source position.
function selectedGrammar(v,links=study.grammarLinks(v,wi)){
 if(khmerStart===null)return links
 // A compound can contain its own marker, e.g. រាល់គ្នា in អ្នករាល់គ្នា.
 const word=study.wordLink(v,wi)
 if(word&&word[0]===khmerStart)return links.filter(({start,end})=>word[0]<=start&&end<=word[1])
 return links.filter(({start,end})=>start<=khmerStart&&khmerStart<end)
}
function companions(links){
 return new Set(links.flatMap(link=>link.positions))
}
function originalForm(text){
 const form=el('bdi',text,'gr')
 form.lang=isHebrew?'he':'grc'
 form.dir=isHebrew?'rtl':'ltr'
 return form
}
function originalText(parent,r){
 if(isHebrew){
  const line=el('div',undefined,'hebrew')
  line.lang='he';line.dir='rtl'
  parent.append(line)
  parent=line
 }
 const group=r===current?companions(selectedGrammar(rows[r])):new Set()
 for(let [j,w] of rows[r].g.entries()){
  let b=btn(w[0]+w[1].replace(/[⸃⸅]/g,''),()=>go(r,'word',j+1,false,{start:null}),'word')
  b.dataset.g=r+'/'+(j+1);b.lang=isHebrew?(w[4]?.startsWith('A')?'arc':'he'):'grc';b.classList.toggle('active',r===current&&wi===j+1)
  if(wi!==j+1&&group.has(j+1))b.classList.add('companion')
  parent.append(b,' ')
 }
}
// A Khmer tap can be more specific than its phrase-level study link.
function tappedPiece(line){
 return khmerStart===null?null:line.querySelector('[data-start="'+khmerStart+'"]')
}
function light(){
 document.querySelectorAll('.passage .gramChosen,.gline .companion').forEach(n=>n.classList.remove('gramChosen','companion'))
 document.querySelectorAll('.verse.current,.phrase.chosen,.piece.chosen,.gline .active').forEach(n=>n.classList.remove('current','chosen','active'))
 const line=$('v'+current),v=rows[current]
 line.classList.add('current')
 const target=tappedPiece(line)||line.querySelector('[data-word="'+wi+'"]')
 if(!target)line.querySelectorAll('.phrase').forEach(m=>m.classList.toggle('chosen',v.p[+m.dataset.index][2].includes(wi)))
 else if(!target.classList.contains('marker'))target.classList.add('chosen')
 const links=selectedGrammar(v)
 for(const {start} of links){
  line.querySelectorAll('[data-marker-start="'+start+'"]').forEach(n=>n.classList.add('gramChosen'))
 }
 const group=companions(links)
 line.querySelectorAll('.word').forEach((b,j)=>{
  b.classList.toggle('active',j+1===wi)
  b.classList.toggle('companion',j+1!==wi&&group.has(j+1))
 })
 on($('star'),marked.has(current))
}
function initial(){
 selectionFromHash()
 wi=rows[current].g[wi-1]?wi:rows[current].focus
 const c=Number(current.split(':')[0])
 if(!ready){
  ready=true
  // Retain the chapter DOM and scroll position while adding word links.
  if(c!==chapter)drawChapter(c)
  else for(const line of $('text').querySelectorAll('.verse')){
   const r=line.id.slice(1),p=line.querySelector('.passage')
   p.lastChild.remove()
   linkPassage(p,rows[r],r)
  }
  for(const node of document.querySelectorAll('[data-study]'))node.inert=false
  show(openStudy)
  document.body.removeAttribute('aria-busy')
  if($('modal').open&&$('query')&&/[α-ωא-ת]|^oshb/u.test(normalize($('query').value)))$('query').oninput()
 }else{
  if(chapter!==c)drawChapter(c)
  if(!isHebrew||tab!=='word'){
   if(current.endsWith(':1'))$('reading').scrollTop=0
   else reveal(true)
  }
 }
 light();render();route();revealWordLink()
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
const detail=$('detail')
function block(head,ic){let s=el('section');if(head)s.append(title(head,ic));detail.append(s);return s}
function langs(){
 let box=el('div',undefined,'pills')
 for(let [key,t] of [['km','ខ្មែរ'],['en','EN'],['both','ទាំងពីរ']])box.append(on(btn(t,()=>{lang=key;prefs('lang',lang);render()}),key===lang))
 return box
}
function occurrence(r,i){
 const v=rows[r],link=study.wordLink(v,i),body=document.createDocumentFragment()
 // The same lemma can occur twice in one verse with different Khmer renderings.
 const ranges=link?[link]:v.p.filter(([,,ids])=>ids.includes(i))
 const markers=v.grammarLinks.filter(([,,ids])=>ids.includes(i))
 function excerpt(parent,a,b){
  let cursor=a
  for(const [start,end] of markers){
   const x=Math.max(start,a),y=Math.min(end,b)
   if(x>=y)continue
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
 const b=reference(r,body,()=>go(r,'word',i,true,{start:null}))
 b.firstChild.append(' · ',isHebrew?originalForm(v.g[i-1][0]):v.g[i-1][0])
 if(!link)b.firstChild.append(el('small',lang==='en'?'Phrase':'ឃ្លា','scope'))
 return b
}
const issueLabels={
 numbering:['លេខខគម្ពីរ','Verse numbering'],punctuation:['វណ្ណយុត្តិ','Punctuation'],
 meaning:['ជម្រើសនៃន័យ','Alternative meaning'],reading:['សំណៅផ្សេង','Alternative reading'],
 boundary:['ការបែងចែកឃ្លា','Phrase boundaries'],register:['កម្រិតភាសា','Register']
}
function translationChoices(s,v){
 for(const [i,{kind,alternative,reason}] of (v.issues||[]).entries()){
  const [km,en]=issueLabels[kind]||['របៀបប្រែផ្សេងទៀត','Alternative rendering']
  const label=lang==='en'?en:km
  const d=fold(v.issues.length>1?label+' · '+num(i+1):label)
  pair(d,alternative);pair(d,reason);s.append(d)
 }
 for(const {marker,reason} of v.grammarContext||[]){
  const d=fold((lang==='en'?'Grammar in context':'វេយ្យាករណ៍ក្នុងបរិបទ')+' · '+marker)
  pair(d,reason);s.append(d)
 }
 for(const {start,marker,reason} of v.supplied||[]){
  const d=fold((lang==='en'?'Supplied in Khmer':'ពាក្យបន្ថែមក្នុងភាសាខ្មែរ')+' · '+marker)
  d.dataset.supplied=start
  pair(d,reason);s.append(d)
 }
}
function notes(v,w){
 let card=btn('',()=>go(current,'word',wi,false),'wordcard')
 let row=el('div',undefined,'row');row.append(originalForm(w[0]))
 if(isHebrew)row.append(el('span','OSHB '+w[2],'tag'))
 else{
  row.append(el('span',trans(w[0]),'trans'))
  if(w[3])row.append(el('span',pos[w[3]],'tag'))
 }
 let line=el('div',undefined,'terms');line.append(el('span',phrase(v),'term'),icon('arrow'))
 card.append(row,line);detail.append(card)
 let s=block(),bar=el('div',undefined,'row')
 bar.append(title('ហេតុអ្វីបានជាប្រែដូច្នេះ?','light'),langs());s.append(bar)
 pair(s,v.note);s.append(btn(lang==='en'?'Open study guide':'បើកជំនួយសិក្សា',()=>go(current,'guide',wi,false),'guideButton','study'));pair(s,v.review);pair(s,v.why);pair(s,v.flow)
 if(v.supplement){const f=fold('សេចក្ដីបញ្ចប់ខ្លី');pair(f,v.supplement.note);f.append(el('p',v.supplement.km),el('p',v.supplement.g.map(w=>w[0]+w[1]).join(' '),'gr'));s.append(f)}
 if(v.edit)pair(s,v.edit)
 if(v.decision&&v.why?.km!==v.decision.km){let more=fold('ការជ្រើសរើសពាក្យ · សំណៅទី៨');pair(more,v.decision);s.append(more)}
 translationChoices(s,v)
 const b=block('អត្ថបទ'+languageName,'book')
 originalText(b,current)
 b.append(el('div','ចុចលើពាក្យ'+languageName+' ដើម្បីមើលន័យ និងវេយ្យាករណ៍។','mini'))
 if(v.refs.length){let c=block('ខគម្ពីរពាក់ព័ន្ធ','link');for(const z of v.refs.slice(0,2))related(c,z);if(v.refs.length>2)c.append(btn('មើលទាំងអស់ · '+num(v.refs.length),()=>go(current,'links',wi,false),'quiet','link'))}
}
const grammarLabels={
 lexical:['ន័យពាក្យ','Lexical meaning'],
 other:['វេយ្យាករណ៍','Grammar'],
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
  heading.append(el('strong',marker,'gramChosen'),originalForm(forms.map((f,j)=>j&&positions[j]!==positions[j-1]+1?'… '+f:f).join(' ')))
  const [km,en]=grammarLabels[kind]
  card.append(heading,el('small',lang==='en'?en+' · draft':km+' · សេចក្ដីព្រាង'))
  pair(card,explanation)
  parent.append(card)
 }
}
function originalSection(v){
 const box=block('អត្ថបទ'+languageName+' · '+(isHebrew?'WLC · OSHB':v.alternate||'SBLGNT'),'book')
 originalText(box,current)
}
function words(v,w){
 const piece=tappedPiece($('v'+current))
 const marker=piece?.classList.contains('marker')
 const selected=piece?.textContent.trim()
 const links=study.grammarLinks(v,wi),active=selectedGrammar(v,links)
 // Only bring a verse note forward when it explicitly quotes the selection.
 // A phrase fallback alone is not evidence of a word-for-word match.
 const quoted=selected&&!marker&&v.note.km.includes('«'+selected+'»')
 const narrow=study.wordLink(v,wi)
 // Lead with the side the reader chose. Keep source navigation at the top
 // when moving between original words or opening a source-position URL.
 if(!piece)originalSection(v)
 const summary=block()
 if(marker){
  grammarDetails(summary,active)
 }else if(selected){
  const row=el('div',undefined,'row wordHeading')
  row.append(el('h3',selected,'selection'))
  if(!narrow&&selected!==phrase(v)){
   const context=el('span',lang==='en'?'In the phrase ':'ក្នុងឃ្លា ','mini')
   context.append(el('span',phrase(v),'tag'))
   row.append(context)
  }
  summary.append(row)
  if(quoted)pair(summary,v.note)
 }
 if(piece)originalSection(v)
 const s=piece?block():summary
 const info=marker?s:summary
 const source=el('div',undefined,'row wordHeading')
 source.append(originalForm(w[0]))
 if(!isHebrew)source.append(el('span',trans(w[0]),'trans'))
 if(!selected||marker)source.append(el('span',phrase(v),'tag'))
 info.append(source)
 if(isHebrew)info.append(langs())
 info.append(el('small',narrow
  ?(lang==='en'?'Suggested word or compound · draft':'តំណពាក្យ ឬពាក្យផ្សំ · សេចក្ដីព្រាង')
  :(lang==='en'?'Linked to the phrase as a whole.':'ពាក្យនេះភ្ជាប់ទៅឃ្លាទាំងមូល។'),'mini'))
 const gloss=data.terms[w[2]?.normalize('NFC')]
 if(gloss)info.append(el('div','ន័យទូទៅ · '+gloss,'gloss'))
 if(!piece)grammarDetails(s,links)
 else if(!marker&&links.length){
  const related=fold(lang==='en'?'Related grammar':'វេយ្យាករណ៍ពាក់ព័ន្ធ')
  related.open=active.length>0
  grammarDetails(related,links)
  s.append(related)
 }
 if(isHebrew){
  const code=w[2]
  if(w[4].startsWith('A'))s.append(el('strong',lang==='en'?'Aramaic':'ភាសាអារ៉ាម'))
  s.append(el('code','OSHB '+code+' · '+w[4]+' · '+w[3]))
  pair(s,{en:data.hebrewGloss[code]})
  for(const item of (v.senses||[]).filter(item=>item.positions.includes(wi))){
   s.append(el('b',(lang==='en'?'In this verse':'ន័យក្នុងខនេះ')+' · '+item.khmer))
   pair(s,item.sense)
  }
  s.append(dictionaryLink('hebrew/'+code,lang==='en'?'Hebrew dictionary ›':'វចនានុក្រមភាសាហេព្រើរ ›'))
  wordContext(v,lemmas.get(code),quoted)
  return
 }
 if(v.sourcePositions){const [r,n]=v.sourcePositions[wi-1];s.append(el('p','ទីតាំងក្នុងអត្ថបទក្រិក · '+addr(r)+' · '+num(n),'mini'))}
 if(!w[2]){s.append(el('p','អត្ថបទបន្ថែមនេះគ្មានទិន្នន័យវេយ្យាករណ៍ក្នុង MorphGNT ទេ។'));if(!quoted)pair(s,v.note);s.append(btn('មើលប្រភព · '+v.alternate,()=>go(current,'source',wi,false),'quiet','book'));return}
 const l=w[2].normalize('NFC'),lex=data.lex[l],occ=lemmas.get(l)
 s.append(el('p','ពាក្យដើម · '+l+'  ('+trans(l)+')'),el('p',[pos[w[3]],...w[4].split('').map((c,i)=>grammar[i][c]).filter(Boolean)].join(' · ')),el('code','MorphGNT   '+w[3]+' '+w[4]+'   ·   '+v.id+'.w'+wi))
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
 s.append(dictionaryLink('greek/'+l,lang==='en'?'Study this word across the New Testament ›':'សិក្សាពាក្យនេះក្នុងសញ្ញាថ្មីទាំងមូល ›'))
 wordContext(v,occ,quoted)
}
function wordContext(v,occ,noteShown){
 if(!noteShown||v.why){
  const context=block('កំណត់សម្គាល់អំពីខនេះ','light')
  if(!noteShown)pair(context,v.note)
  pair(context,v.why)
 }
 const group=isHebrew?'OSHB '+v.g[wi-1][2]+' ក្នុង':'ពាក្យដើមនេះក្នុង'
 const t=block(group+data.title+' · '+num(occ.length)+' ដង','search')
 if(!isHebrew)t.append(el('small','រាប់តែក្នុងអត្ថបទគោល SBLGNT។'))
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
 if(isHebrew){
  s.append(link('WLC · OSHB · '+addr(current)+' ↗',data.hebrew+'#L'+v.xml))
  for(const {written,read} of v.readings||[]){
   const d=fold(lang==='en'?'Written and read forms':'ទម្រង់សរសេរ និងទម្រង់អាន')
   d.open=true
   for(const [label,text] of [['Ketiv',written],['Qere',read]]){
    const row=el('div',undefined,'row')
    row.append(el('small',label),originalForm(text));d.append(row)
   }
   s.append(d)
  }
 }else if(v.xml)s.append(link('SBLGNT · '+addr(v.sourceRef||current)+' ↗',data.greek+'sblgnt/xml/'+data.xmlName+'.xml#L'+v.xml))
 if(v.m)s.append(link('MorphGNT · L'+v.m+' ↗',data.resources.morph.base+data.morphFile+'#L'+v.m))
 if(v.app.length){
  const d=fold('សំណៅក្រិកផ្សេងៗ · '+num(v.alt.length||1));d.open=!!v.alternate
  if(v.alternate)d.append(el('div',v.g.map(w=>w[0]+w[1]).join(' '),'gr'),el('p','ខនេះមានក្នុងអត្ថបទ '+v.alternate+' ដែលបានកត់នៅក្នុងឯកសារប្រៀបធៀបរបស់ SBLGNT។'))
  for(let t of v.alt)d.append(el('div',t,'gr'))
  d.append(link('SBLGNT · Apparatus ↗',data.greek+'sblgntapp/xml/'+data.xmlName+'.xml#L'+v.app[0]+(v.app.length>1?'-L'+v.app.at(-1):'')));s.append(d)
 }
 const c=block('ប្រៀបធៀបសំណៅ','split')
 c.append(el('b','សំណៅទី៨','mini'),el('p',v.km))
 const parallels=v.ulbClauses||[{ref:v.ulbRef,line:v.line,text:v.ulb}]
 for(const {ref,text,first,last} of parallels){
  const label=ref&&(ref!==current||first)?' · '+addr(ref):''
  const range=first?' · '+(lang==='en'?'Hebrew words ':'ពាក្យហេព្រើរ ')+num(first+'–'+last):''
  c.append(el('b','Khmer ULB 12.1'+label+range,'mini'),el('p',text))
 }
 for(let [t,x] of [['សំណៅទី៨ មុនកែសម្រួល',v.previous?.km],['សំណៅទី៦',v.history?.['6']],['សំណៅ 7B',v.history?.['7B']]])if(x)c.append(el('b',t,'mini'),el('p',x))
 for(const {ref,line} of parallels)c.append(link('Khmer ULB · '+(ref?addr(ref)+' · ':'')+'L'+line+' ↗',data.ulb.url+'/src/commit/'+data.ulb.commit+'/'+data.ulb.file.split('/').pop()+'#L'+line))
 let e=block('ឯកសារសម្រាប់សិក្សា','study')
 e.append(el('small','តំណទៅឯកសារដើម។ ប្រើលេខសម្គាល់ដើម្បីរកមើលកំណត់សម្គាល់។'))
 let seen=new Set()
 for(let z of v.evidence||[]){
  e.append(link((data.resources[z.source]?.title||z.source)+' · '+z.entry+' ↗',z.url),el('code',z.locator));seen.add(z.source+z.locator);pair(e,z.comment)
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
 selectTab()
 detail.replaceChildren()
 if(trail.length)detail.append(btn(addr(trail.at(-1)[0]),()=>go(...trail.pop()),'quiet','back'))
 if(v.alternate||v.bracketed)detail.append(el('p','ខនេះមាននៅក្នុងសំណៅក្រិកខ្លះ។ សូមមើលផ្ទាំង «ប្រភព»។','variant'))
 ;({notes,guide:guidePanel,word:words,links,source:sources,ask:askPanel})[tab](v,w)
 let nav=el('div',undefined,'row'),idx=refs.indexOf(current)
 for(const delta of [-1,1]){
   const b=btn(delta===1?'ខបន្ទាប់':'ខមុន',()=>go(refs[idx+delta],tab),'quiet',delta===1?'right':'left')
   b.disabled=!refs[idx+delta];nav.append(b)
 }
 detail.append(nav);detail.scrollTop=0
}
function about(){
 const p=modal('អំពីព្រះបន្ទូល')
 p.append(title((isHebrew?data.title:'សញ្ញាថ្មី')+' · សេចក្ដីព្រាងទី៨'),el('p','សម្រាប់ការសាកល្បង។ អត្ថបទនេះរៀបចំដោយមានជំនួយពីបញ្ញាសិប្បនិម្មិត ហើយកំពុងរង់ចាំការពិនិត្យពីអ្នកអានខ្មែរ និងអ្នកជំនាញ។ ចំណងជើងតូចៗជាជំនួយសម្រាប់ការអាន។','help'),
 el('p','ចុចលេខខ ដើម្បីអានកំណត់សម្គាល់។ ចុចឃ្លាខ្មែរ ឬពាក្យ'+languageName+' ដើម្បីសិក្សាភាសាដើម។ ឃ្លាមួយអាចភ្ជាប់ទៅនឹងពាក្យ'+languageName+'ច្រើន។','help'),
 el('p',isHebrew?'យើងបានកែសម្រួល Khmer ULB ដោយផ្ទៀងផ្ទាត់នឹងអត្ថបទហេព្រើរ WLC · OSHB។':'សេចក្ដីព្រាងសញ្ញាថ្មីនេះមាន ២៧ កណ្ឌ។ យើងបានកែសម្រួល Khmer ULB ដោយផ្ទៀងផ្ទាត់នឹងអត្ថបទក្រិក SBLGNT។ យើងសម្គាល់ខដែលយកពីសំណៅក្រិកផ្សេងៗដាច់ដោយឡែក។','help'))
 let d=fold('ប្រភព និងសិទ្ធិប្រើប្រាស់');d.append(el('p',data.credits,'help'),link('Khmer ULB · CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'),link('Khmer ULB 12.1',data.ulb.url))
 for(let [k,v] of Object.entries(data.hashes))d.append(el('code',k+' · '+v))
 d.querySelector('p').style.whiteSpace='pre-line';p.append(d)
}
$('draft').onclick=$('about').onclick=about
$('show').onclick=()=>{show(!openStudy);if(openStudy)reveal();route()}
$('close').onclick=()=>{show(false);route();$('show').focus({preventScroll:true})}
$('parallel').onclick=()=>{parallel=!parallel;keepPlace(()=>{drawChapter(chapter);light()})}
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
mobile.addEventListener('change',()=>{appearance();show(!mobile.matches);reveal();route()})
addEventListener('hashchange',initial)
