// Reader extension. Typed questions stay in this tab and out of URLs.
const qState = new Map()
$('openAsk').onclick=()=>{go(current,'ask',wi);$('question').focus()}
$('draft').textContent='សេចក្ដីព្រាងទី៨'
$('draft').title='សម្រាប់ការពិនិត្យ · មិនទាន់អនុម័ត'
document.title='ព្រះបន្ទូល · '+data.title+' · សេចក្ដីព្រាងទី៨'
function askPanel(v,w){
 const section=block(), head=el('div',undefined,'row')
 head.append(title('សួរអំពីការបកប្រែ','ask'),langs())
 const form=el('form',undefined,'askBox'), input=el('textarea')
 input.id='question';input.dir='auto';input.maxLength=500;input.rows=2
 input.ariaLabel='សំណួរអំពីការបកប្រែ';input.placeholder=lang==='en'?'Ask about this verse or search this book…':'សួរអំពីខនេះ ឬស្វែងរកក្នុងកណ្ឌនេះ…'
 const bar=el('div',undefined,'row'), scope=el('select')
 scope.ariaLabel='ជ្រើសរើសផ្នែកសម្រាប់ស្វែងរក'
 for(let [k,t] of [['verse',addr(current)],['book',data.title+'ទាំងមូល']])scope.add(new Option(t,k))
 const send=el('button',lang==='en'?'Ask':'សួរ','submitQ');send.append(icon('arrow'))
 bar.append(scope,send);form.append(input,bar)
 section.append(head,form,el('small','ស្វែងរកក្នុងកំណត់សម្គាល់ · សំណួររបស់អ្នកនៅតែលើឧបករណ៍នេះ។','privacy'))
 let state=qState.get(current)
 input.value=state?.question||''
 scope.value=state?.scope||'verse'
 function submit(){
   const q=input.value.trim()
   if(!q){input.focus();return}
   const result=study.ask(q,scope.value==='verse'?current:undefined)
   const ref=result.record?.citation.ref||current
   qState.set(ref,{question:q,scope:scope.value,result})
   if(ref===current)render()
   else go(ref,'ask',result.matchedPositions?.[0]||rows[ref].focus)
   $('askResult')?.focus({preventScroll:true})
 }
 form.onsubmit=e=>{e.preventDefault();submit()}
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit()}}
 const item=isHebrew?data.helps.passages[current]:null
 const result=state?.result, q=item?.question||study.questions[current]
 let box=block()
 box.id='askResult';box.tabIndex=-1;box.setAttribute('aria-live','polite')
 if(result&&result.status!=='verse'){
   const outside=result.status==='outside'
   const s=result.refs.length?'សូមជ្រើសខដែលអ្នកចង់សិក្សា':outside?'សូមពិនិត្យលេខខ ឬប្ដូរកណ្ឌគម្ពីរ។':'រកមិនឃើញកំណត់សម្គាល់ដែលត្រូវនឹងសំណួរនេះទេ។'
   const t=result.refs.length?'Choose a passage to inspect.':outside?'Check the reference or switch books.':'No matching record. Try a verse or a shorter phrase.'
   pair(box,{km:s,en:t})
   for(const r of result.refs.slice(0,5))box.append(reference(r,rows[r].km,()=>{
     qState.delete(r);go(r,'ask')
   }))
 }else{
   const r=result?.record||study.explain(current)
   const matched=result?.matchedPositions||[]
   const suggested=matched.find(i=>['N-','V-','A-'].includes(v.g[i-1][3]))||matched[0]||v.focus
   if(q&&!state){
     let h=el('div',undefined,'questionTitle')
     pair(h,q);box.append(h)
     if(item?.answer)box.append(answerFold(item))
   }
   const line=el('div',undefined,'row')
   line.append(el('b',(lang==='en'?'Verse record · ':'កំណត់សម្គាល់ · ')+addr(current),'noteTitle'),el('small',isHebrew?'WLC · OSHB':v.rp?'RP':'SBLGNT'))
   box.append(line)
   if(state){
     const caution=el('div',undefined,'caution')
     if(!result.matchingRecordFields.length)pair(caution,{km:'មិនឃើញពាក្យត្រូវគ្នាក្នុងកំណត់សម្គាល់ទេ។ សូមពិនិត្យកំណត់សម្គាល់ទាំងមូលខាងក្រោម។',en:'No direct keyword match in the notes. The full verse record follows for context.'})
     else pair(caution,{km:'នេះជាកំណត់សម្គាល់សម្រាប់ខនេះ។ កំណត់សម្គាល់អាចមិនឆ្លើយតបគ្រប់ចំណុចនៃសំណួររបស់អ្នកទេ។',en:'These are the existing notes for this verse. They may cover only part of your question.'})
     box.append(caution)
   }
   box.append(btn(lang==='en'?'Study this passage':'សិក្សាអត្ថបទនេះ',()=>go(current,'guide',wi,false),'guideButton','study'))
   pair(box,v.note);pair(box,v.review);pair(box,v.flow)
   if(v.why){
     const more=fold(lang==='en'?'Why this rendering?':'ហេតុអ្វីបានជាប្រែដូច្នេះ?')
     more.open=current.split(':')[0]!=='1' || !!result?.matchingRecordFields.includes('why')
     pair(more,v.why);box.append(more)
   }
   if(v.edit)pair(box,v.edit)
   if(state)translationChoices(box,v)
   const word=v.g[suggested-1]
   const linkWord=btn('',()=>go(current,'word',suggested,false),'qWord')
   const aligned=study.aligned(v,suggested).join(' … ')
   linkWord.append(originalForm(word[0]),el('span',aligned),icon('arrow'))
   box.append(linkWord)
   if(state&&matched.length)grammarDetails(box,study.grammarLinks(v).filter(g=>g.positions.some(i=>matched.includes(i))))
   if(matched.length>1&&word[2]){
     for(const i of matched.filter(i=>i!==suggested&&v.g[i-1][2]===word[2])){
       const nextWord=btn('',()=>go(current,'word',i,false),'qWord')
       nextWord.append(originalForm(v.g[i-1][0]),el('span',study.aligned(v,i).join(' … ')),icon('arrow'))
       box.append(nextWord)
     }
   }
   if(v.decision){let d=fold('ការជ្រើសរើសពាក្យ');pair(d,v.decision);box.append(d)}
   const sub=el('div',undefined,'qActions')
   sub.append(btn('ប្រៀបធៀបសំណៅ',()=>go(current,'source',wi,false),'','split'),btn('ខពាក់ព័ន្ធ',()=>go(current,'links',wi,false),'','link'))
   box.append(sub)
   if(r.related.length&&r.related[0].connection){
     const f=fold('មូលហេតុដែលខទាំងនេះពាក់ព័ន្ធគ្នា')
     for(const item of v.refs)related(f,item)
     box.append(f)
   }
   if(result?.also?.length){
     let more=fold('ខផ្សេងទៀតដែលមានពាក្យទាក់ទង')
     for(const a of result.also)more.append(reference(a,rows[a].km,()=>go(a,'ask')))
     box.append(more)
   }
 }
 if(!Object.keys(study.questions).length)return
 const other=block('សាកល្បងសំណួរផ្សេងទៀត','book')
 for(const ref of ['1:18','1:34','3:8','3:3','3:16','21:17','1:1'].filter(r=>r!==current).slice(0,4)){
   const b=btn('',()=>{qState.delete(ref);go(ref,'ask')},'tryQ')
   b.append(el('b',num(ref)),el('span',study.questions[ref][lang==='en'?'en':'km']),icon('right'))
   other.append(b)
 }
}
