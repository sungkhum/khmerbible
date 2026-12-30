'use strict';
// Reader-only rendering for the same study records served by study_passage.
function provider(parent,source){
 const credit=data.helps.credits[source.source]
 const box=fold(credit.title)
 box.className='provider'
 box.append(el('small',credit.credit),link(source.title+' · '+source.id+' ↗',source.url),
  link('CC BY-SA 4.0 ↗',data.helps.license))
 pair(box,data.helps.changes)
 parent.append(box)
}
function dictionaryCard(parent,item,i){
 const v=rows[current],term=el('div',undefined,'sense')
 const header=el('div',undefined,'senseHead')
 const greek=v.g[i-1]
 const exact=study.wordLink(v,i)
 const label=greek[0]+(exact?'  ·  '+v.km.slice(exact[0],exact[1]):'')
 if(tab==='word')header.append(el('strong',item.citation.title))
 else header.append(btn(label,()=>go(current,'word',i,false),'quiet','arrow'))
 term.append(header)
 pair(term,item.text)
 const id=item.citation.id,others=el('div',undefined,'otherUses')
 // Look up the same dictionary sense, not just the same spelling.
 for(const [r,j] of lemmas.get(greek[2].normalize('NFC'))||[]){
  if(r===current||!data.helps.words[r]?.[j]?.includes(id)||others.querySelector('[data-ref="'+r+'"]'))continue
  const jump=btn(num(r),()=>go(r,'word',j),'')
  jump.dataset.ref=r;others.append(jump)
  if(others.childElementCount===3)break
 }
 if(others.childElementCount){
  others.prepend(el('small',lang==='en'?'Compare':'ប្រៀបធៀប'))
  term.append(others)
 }
 provider(term,item.citation)
 parent.append(term)
}
function showRange(box,range){
 const [start,end]=range.split('-'),label=addr(start)+(!end||start.split(':')[1]===end?'':'–'+num(end))
 box.append(btn(label,()=>go(start,'notes'),'quiet','book'))
}
function parallelSection(parallels){
 if(!parallels.length)return
 const box=block(lang==='en'?'Parallel passages':'បទគម្ពីរស្របគ្នា','link')
 const list=el('div',undefined,'otherUses')
 const sources=new Map()
 for(const {code,title,range,start,citation} of parallels){
  const label=(lang==='en'?code+' '+range:title+' '+num(range)).replaceAll('-','–')
  if(data.catalog[code])list.append(btn(label,()=>visit(code,start)))
  else list.append(el('span',label))
  if(!sources.has(citation.id))sources.set(citation.id,citation)
 }
 box.append(list)
 if(parallels.some(p=>!data.catalog[p.code]))box.append(el('small',lang==='en'?'Old Testament references follow UBS numbering.':'លេខខគម្ពីរសញ្ញាចាស់យោងតាម UBS។'))
 for(const source of sources.values())provider(box,source)
}
function answerFold(item){
 const answer=fold(lang==='en'?'Show answer':'មើលចម្លើយ')
 pair(answer,item.answer)
 return answer
}
function passageStudy(item){
 const en=lang==='en',box=block(en?'This passage':'បទគម្ពីរនេះ','book')
 box.classList.add('studyPassage')
 showRange(box,item.range)
 pair(box,item.text)
 const prompt=el('div',undefined,'exercise')
 prompt.append(el('strong',en?'For discussion':'សំណួរពិភាក្សា'))
 pair(prompt,item.question)
 if(item.answer)prompt.append(answerFold(item))
 box.append(prompt)
 provider(box,item.citation)
 // Each Hebrew book indexes the same passage under each of its verses.
 const passages=Object.values(data.helps.passages)
 const unique=isHebrew?[...new Map(passages.map(p=>[p.range,p])).values()]:passages
 const order=unique.sort((a,b)=>refs.indexOf(a.range.split('-')[0])-refs.indexOf(b.range.split('-')[0]))
 const idx=isHebrew?order.findIndex(p=>p.range===item.range):order.indexOf(item)
 const nav=el('div',undefined,'row')
 for(const step of [-1,1]){
  const next=order[idx+step]
  if(!next)continue
  const label=step<0?(en?'Previous passage':'បទមុន'):(en?'Next passage':'បទបន្ទាប់')
  nav.append(btn(label,()=>go(next.range.split('-')[0],'guide'),'quiet',step<0?'left':'right'))
 }
 box.append(nav)
}
function contextStudy(guide){
 const en=lang==='en'
 for(const [x,label] of [[guide.insight,en?'A closer look':'ស្វែងយល់បន្ថែម'],[guide.textual,en?'Text and readings':'អត្ថបទ និងសំណៅផ្សេងៗ']]){
  if(!x)continue
  const section=block(label,x===guide.textual?'split':'light')
  section.classList.add(x===guide.textual?'textual':'insight')
  pair(section,x.text)
  if(x===guide.textual)section.append(btn(en?'Compare readings':'ប្រៀបធៀបសំណៅ',()=>go(current,'source',wi,false),'quiet','arrow'))
  provider(section,x.citation)
 }
}
function excerptStudy(guide){
 const en=lang==='en',notes=guide.referenceNotes.filter(x=>lang==='both'||lang===x.language)
 if(!notes.length)return
 const section=block(en?'Translation reference notes':'កំណត់សម្គាល់ពីឯកសារយោង','note')
 section.classList.add('referenceStudy')
 section.append(el('small',en?'These source headings and readings can differ from Edition 8. Each language follows its own edition.':'ពាក្យ និងការបកស្រាយក្នុងឯកសារយោងអាចខុសពីសំណៅទី៨។ ឯកសារខ្មែរ និងអង់គ្លេសជាសំណៅផ្សេងគ្នា។'))
 const immediate=notes.filter(x=>x.focus)
 function excerpt(parent,x,open){
  const d=fold((lang==='both'?(x.language==='km'?'ខ្មែរ · ':'EN · '):'')+x.title)
  d.classList.add('extract')
  d.open=open
  d.lang=x.language
  d.append(el('p',x.text))
  showRange(d,x.range)
  provider(d,x.citation)
  parent.append(d)
 }
 immediate.forEach((x,i)=>excerpt(section,x,i===0&&!guide.insight&&!guide.textual&&!guide.passage.some(y=>y.refs.length===1)))
 const wider=notes.filter(x=>!x.focus)
 if(wider.length){
  const d=fold((en?'Additional passage notes':'សេចក្ដីពន្យល់អំពីបទគម្ពីរនេះ')+' · '+num(wider.length))
  d.className='passageRefs'
  for(const x of wider)excerpt(d,x,false)
  section.append(d)
 }
}
function vocabularyStudy(guide){
 if(lang==='en'||!guide.background.length)return
 const box=block('វចនានុក្រមព្រះគម្ពីរ','book')
 box.classList.add('bibleDictionary')
 for(const x of guide.background){
  const entry=fold(x.title)
  entry.append(el('p',x.text))
  const id=x.citation.id.match(/([^/]+)\.md/)?.[1]
  if(id)entry.append(dictionaryLink(id,'អានអត្ថបទពេញ ›'))
  provider(entry,x.citation)
  box.append(entry)
 }
}
function practiceStudy(guide){
 if(lang==='en'||!guide.practice.length)return
 const box=block('សំណួរសម្រាប់បទគម្ពីរនេះ','study')
 box.classList.add('passageQuiz')
 showRange(box,guide.practice[0].range)
 for(const x of guide.practice){
  const answer=fold('មើលចម្លើយ')
  answer.append(el('p',x.answer))
  provider(answer,x.citation)
  box.append(el('p',x.question),answer)
 }
}
function compareStudy(match){
 if(!match)return
 const en=lang==='en',box=block(en?'Compare the words':'ប្រៀបធៀបពាក្យ','split')
 box.classList.add('compareWords')
 const labels={
  shared:{km:'ពាក្យក្រិកពីរផ្សេងគ្នាប្រែជាពាក្យខ្មែរតែមួយ។',en:'Two different Greek words share a Khmer rendering.'},
  different:{km:'ពាក្យដើមក្រិកតែមួយមានសេចក្ដីប្រែខុសគ្នានៅទីតាំងទាំងពីរ។',en:'The same Greek lemma has different Khmer renderings here.'},
  repeat:match.left.ref!==match.right.ref
   ? {km:'សូមមើលរបៀបដែលខទាំងពីរនេះប្រើពាក្យដើមក្រិកដដែល។',en:'Notice how both verses use the same Greek word.'}
   : {km:'សូមមើលកន្លែងទាំងពីរដែលប្រើពាក្យដើមក្រិកដដែលក្នុងខនេះ។',en:'Notice two uses of the same Greek word in this verse.'},
  address:{km:'កិរិយាសព្ទតែមួយប្រើសម្រាប់និយាយទៅកាន់មនុស្សម្នាក់នៅកន្លែងមួយ ហើយទៅកាន់មនុស្សច្រើននាក់នៅកន្លែងមួយទៀត។',en:'One form of the verb addresses an individual and the other addresses a group.'}
 }
 pair(box,labels[match.kind])
 for(const side of [match.left,match.right]){
  const b=btn('',()=>go(side.ref,'word',side.position),'wordExample')
  const name=side.form+' · '+side.km
  b.append(el('b',name),el('small',addr(side.ref)+' · '+(en?'word ':'ពាក្យទី')+num(side.position)))
  const s=el('span')
  s.append(side.verse.slice(0,side.start),el('mark',side.km),side.verse.slice(side.end))
  b.append(s)
  box.append(b)
 }
 box.append(el('small',en?'Draft word links. Select an example to inspect its Greek context.':'តំណភ្ជាប់នេះនៅជាសេចក្ដីព្រាង។ ចុចលើឧទាហរណ៍ដើម្បីមើលពាក្យក្រិកក្នុងបរិបទ។'))
}
function guidePanel(){
 const guide=study.studyGuide(current)
 const {translationNote,chapter,passage,sections,parallels,terms,reading}=guide
 const en=lang==='en'
 const intro=block(),bar=el('div',undefined,'row')
 bar.append(title(en?'Study guide':'ជំនួយសិក្សា','study'),langs())
 intro.append(bar,el('small',en?'Draft · adapted study resources':'សេចក្ដីព្រាង · ឯកសារសិក្សាដែលបានកែសម្រួល'))
 intro.append(dictionaryLink('',en?(isHebrew?'Bible dictionary and Hebrew concordance ›':'Bible dictionary and Greek concordance ›'):dictionaryTitle))
 contextStudy(guide)
 if(!guide.insight&&!guide.textual&&!passage.some(item=>item.refs.length===1)){
  const verse=block(en?'Translation note':'កំណត់សម្គាល់នៃការបកប្រែ','light')
  pair(verse,translationNote)
  verse.append(btn(en?'Translation details':'មើលការបកប្រែលម្អិត',()=>go(current,'notes',wi,false),'quiet','arrow'))
 }
 for(const note of passage){
  const kind=note.citations[0].source
  const label=kind==='fia'?(en?'For discussion':'ពិភាក្សាជាមួយគ្នា'):kind==='bib'?(en?'Background':'បរិបទ'):(en?'A closer look':'ស្វែងយល់បន្ថែម')
  const box=block(label,'light')
  showRange(box,note.range)
  pair(box,note.text)
  note.citations.forEach(c=>provider(box,c))
 }
 excerptStudy(guide)
 compareStudy(guide.comparison)
 vocabularyStudy(guide)
 for(const item of sections)passageStudy(item)
 practiceStudy(guide)
 parallelSection(parallels)
 if(terms.length){
  const box=block(en?'Words in this verse':'ពាក្យក្នុងខនេះ','search')
  box.append(el('small',en?'Possible senses and background. Compare each with its context.':'ន័យដែលអាចមាន និងបរិបទ។ សូមផ្ទៀងផ្ទាត់នឹងខគម្ពីរនេះ។'))
  for(const item of terms)dictionaryCard(box,item,item.positions[0])
 }
 if(guide.senses?.length){
  const box=block(en?'Words in this verse':'ពាក្យក្នុងខនេះ','search')
  for(const item of guide.senses){
   const term=el('div',undefined,'sense'),head=el('div',undefined,'senseHead')
   const start=item.positions[0]
   const b=btn('',()=>go(current,'word',start,false),'quiet','arrow')
   b.append(originalForm(item.positions.map(i=>rows[current].g[i-1][0]).join(' ')),el('span',item.khmer))
   head.append(b);term.append(head)
   pair(term,item.sense);box.append(term)
  }
 }
 if(chapter)chapterStudy(chapter,sections)
 if(reading.length){
  const box=block(en?'Further reading in English':'អានបន្ថែមជាភាសាអង់គ្លេស','link')
  for(const item of reading)box.append(link(data.helps.credits[item.source].title+' · '+item.title+' ↗',item.url))
 }
}
function chapterStudy(chapter,sections){
 const en=lang==='en'
 const section=block(en?'Chapter study':'សិក្សាជំពូកនេះ','book')
 const more=fold(en?'Chapter reflection':'ពិចារណាអំពីជំពូកនេះ')
 more.open=!sections.some(x=>x.citation.id===chapter.citation.id)
 showRange(more,chapter.range)
 pair(more,chapter.text)
 provider(more,chapter.citation)
 section.append(more)
 const quiz=chapter.quiz,exercise=el('div',undefined,'exercise')
 exercise.append(el('strong',en?'Check your understanding':'សាកល្បងឆ្លើយ'))
 showRange(exercise,quiz.range)
 pair(exercise,quiz.question)
 exercise.append(answerFold(quiz))
 provider(exercise,quiz.citation)
 section.append(exercise)
}
