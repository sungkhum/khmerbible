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
 const [start,end]=range.split('-'),label=addr(start)+(start.split(':')[1]===end?'':'–'+num(end))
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
function passageStudy(item){
 const en=lang==='en',box=block(en?'This passage':'បទគម្ពីរនេះ','book')
 box.classList.add('studyPassage')
 showRange(box,item.range)
 pair(box,item.text)
 const prompt=el('div',undefined,'exercise')
 prompt.append(el('strong',en?'For discussion':'សំណួរពិភាក្សា'))
 pair(prompt,item.question)
 box.append(prompt)
 provider(box,item.citation)
 const order=Object.values(data.helps.passages).sort((a,b)=>refs.indexOf(a.range.split('-')[0])-refs.indexOf(b.range.split('-')[0]))
 const idx=order.indexOf(item),nav=el('div',undefined,'row')
 for(const step of [-1,1]){
  const next=order[idx+step]
  if(!next)continue
  const label=step<0?(en?'Previous passage':'បទមុន'):(en?'Next passage':'បទបន្ទាប់')
  nav.append(btn(label,()=>go(next.range.split('-')[0],'guide'),'quiet',step<0?'left':'right'))
 }
 box.append(nav)
}
function guidePanel(){
 const {translationNote,chapter,passage,sections,parallels,terms,reading}=study.studyGuide(current)
 const en=lang==='en'
 const intro=block(),bar=el('div',undefined,'row')
 bar.append(title(en?'Study guide':'ជំនួយសិក្សា','study'),langs())
 intro.append(bar,el('small',en?'Draft · adapted study resources':'សេចក្ដីព្រាង · ឯកសារសិក្សាដែលបានកែសម្រួល'))
 if(!passage.some(item=>item.refs.length===1)){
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
 for(const item of sections)passageStudy(item)
 parallelSection(parallels)
 if(terms.length){
  const box=block(en?'Words in this verse':'ពាក្យក្នុងខនេះ','search')
  box.append(el('small',en?'Possible senses and background. Compare each with its context.':'ន័យដែលអាចមាន និងបរិបទ។ សូមផ្ទៀងផ្ទាត់នឹងខគម្ពីរនេះ។'))
  for(const item of terms)dictionaryCard(box,item,item.positions[0])
 }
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
 const answer=fold(en?'Show answer':'មើលចម្លើយ')
 pair(answer,quiz.answer)
 exercise.append(answer)
 provider(exercise,quiz.citation)
 section.append(exercise)
 if(reading.length){
  const box=block(en?'Further reading in English':'អានបន្ថែមជាភាសាអង់គ្លេស','link')
  for(const item of reading)box.append(link(data.helps.credits[item.source].title+' · '+item.title+' ↗',item.url))
 }
}
