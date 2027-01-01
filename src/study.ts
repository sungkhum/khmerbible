type Pair = {km:string,en:string}
type Word = [string,string,string?,string?,string?]
type GrammarKind = 'clause'|'genitive'|'possessive'|'person'|'plural'|'past'|'future'|'passive'|'other'|'lexical'
type Verse = {
  ulbClauses?:{first:number,last:number,ref:string,line:number,text:string}[],
  grammarContext?:{marker:string,reason:Pair}[],
  grammarNotes?:Record<string,Pair>,
  grammarLinks:[number,number,number[],GrammarKind][],
  alternate?:string,bracketed?:string,sourceRef?:string,offset?:number,sourcePositions?:[string,number][],adjacentSource?:{ref:string,xml:number,m:number},review?:Pair,flow?:Pair,supplement?:{note:Pair,km:string,g:Word[]},explicitContext?:unknown,
  wordLinks:[number,number,number][], km:string, id:string, hash:string, note:Pair, why?:Pair, decision?:Pair, edit?:Pair,
  g:Word[], p:[number,number,number[]][], focus:number, refs:[string,Pair|null][],
  revision?:string,previous?:{km:string},rp?:boolean, alt:string[], app:number[], xml:number|null, m:number|null,
  ulb:string, ulbRef?:string, line:number, history?:Record<string,string>, links:[string,string,number][],
  readings?:{written:string,read:string}[], supplied?:{start:number,marker:string,reason:Pair}[],
  issues?:{kind:string,follows?:string,alternative:Pair,reason:Pair}[], senses?:{positions:number[],khmer:string,sense:Pair}[],
  evidence?:{url:string,entry:string,source:string,locator:string}[]
}
type Source={source:string,id:string,title:string,version:string,url:string}
type StudyItem={text:Pair,citation:Source}
type Locator={path:string,line:number}
type Extract=Locator & {start:string,end:string,title:string,text:string,focus?:string}
type Quiz=Locator & {start:string,end:string,q:string,a:string}
type Background=Locator & {title:string,text:string,refs:string[]}
type FocusNote={text:Pair,source?:'km_tn'|'en_tn',path?:string,line?:number,url?:string}
type Helps={
  library:{km_tn:Extract[],en_tn:Extract[],km_tq:Quiz[],km_tw:Record<string,Background>}
  focusNotes:Record<string,FocusNote>
  textual:Record<string,FocusNote>
  comparisons:Record<string,[number,string,number,'different'|'shared'|'repeat'|'address']>
  passages:Record<string,StudyItem & {range:string,question:Pair,answer?:Pair}>
  parallels:Record<string,{code:string,range:string,start:string,title:string,citation:Source}[]>
  chapters:Record<string,StudyItem & {range:string,quiz:{question:Pair,answer:Pair,range:string,citation:Source}}>
  extras:{refs:string[],range:string,text:Pair,citations:Source[]}[]
  words:Record<string,Record<string,string[]>>
  concepts:Record<string,StudyItem>
  reading:Record<string,string[]>,pointers:Record<string,Source>
  credits:Record<string,{title:string,credit:string,base?:string,version?:string}>,license:string,changes:Pair
}
export type Book = {
  headings:Record<string,Record<string,string>>
  helps:Helps
  book:string,title:string,xmlName:string,morphFile:string,number:number,
  catalog:Record<string,{title:string,name:string,abbr:string,chapters:number,verses:number}>,
  rows:Record<string,Verse>, terms:Record<string,string>, lex:Record<string,[number,string]>,
  resources:Record<string,{base:string,title:string}>, ulb:{url:string,commit:string,file:string},
  language?:'he'|'grc', hebrew?:string, hebrewGloss?:Record<string,string>,
  greek:string, credits:string, extra:Record<string,{url:string, words:string[],label:string}>
}

// The base text of each language. A reading record that names it in `follows`
// reports a variant beside a draft that keeps the base text.
export const baseText={he:'WLC',grc:'SBLGNT'}

// Keep this factory self-contained. The browser and the MCP tools use the same code.
export function createStudy(book:Book) {
  const {rows}=book
  const hebrew=book.language==='he'
  const keys=Object.keys(rows)
  const has=(r:string)=>Object.hasOwn(rows,r)
  const digits=(s:string)=>s.replace(/[០-៩]/g,c=>String(c.charCodeAt(0)-6112))
  const norm=(s:string)=>digits(s).normalize('NFD').toLowerCase()
    .replace(/[\u0300-\u036f\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u200b-\u200d]/gu,'')
    .replace(/([א-ת])\/(?=[א-ת])/gu,'$1').replaceAll('ς','σ')
    .replaceAll('្ដ','្ត').replaceAll('ឲ្យ','ឱ្យ').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()
  const compact=(s:string)=>norm(s).replaceAll(' ','')
  const names=Object.entries(book.catalog).flatMap(([code,m])=>[code,m.title,m.name,m.abbr].map(n=>[code,digits(n).toLowerCase().replace(/\s/g,'')])).sort((a,b)=>b[1].length-a[1].length)
  function target(text:string,embedded=false){
    const raw=digits(text.trim()).toLowerCase()
    const m=raw.match(/(\d{1,2})\s*[:៖.]\s*(\d{1,2})(?!\d)/)
    if(!m||(!embedded&&m.index!+m[0].length!==raw.length))return null
    const prefix=raw.slice(0,m.index).replace(/[.\s\u200b]+$/g,'')
    const name=names.find(([,n])=>{
      const simple=prefix.replace(/[\s\u200b]/g,'')
      if(!embedded)return simple===n
      if(!simple.endsWith(n))return false
      if(/[ក-ឳ]/.test(n))return true
      let start=prefix.length,j=n.length
      while(j>0&&start>0)if(!/[\s\u200b]/.test(prefix[--start]))j--
      return !start||!/[a-z0-9]/.test(prefix[start-1])
    })
    if(!embedded&&prefix&&!name)return null
    return {code:name?.[0]||book.book,ref:Number(m[1])+':'+Number(m[2]),named:!!name}
  }
  function reference(text:string){
    const t=target(text)
    return t?.code===book.book&&has(t.ref)?t.ref:null
  }
  const basis=(v:Verse)=>hebrew?'WLC · OSHB':v.alternate?v.alternate+' apparatus':v.bracketed||'SBLGNT'
  const questions:Record<string,Pair>=book.book!=='JHN'?{}:{
    '1:1':{km:'ហេតុអ្វីបានជាពាក្យ «ព្រះបន្ទូល» លេចឡើងបីដង?',en:'Why does “the Word” appear three times?'},
    '1:18':{km:'ហេតុអ្វីបានជាប្រើទាំង «ព្រះបុត្រា» និង «ព្រះជាម្ចាស់»?',en:'Why do we read both “Son” and “God”?'},
    '1:34':{km:'តើ «ព្រះជាម្ចាស់បានជ្រើសរើស» មានន័យថាព្រះអង្គជាព្រះគ្រីស្ទឬ?',en:'Does “chosen” mean “anointed”?'},
    '3:3':{km:'តើ «កើតជាថ្មី» ក៏អាចមានន័យថា «កើតពីលើ» ឬ?',en:'Born again or born from above?'},
    '3:8':{km:'ហេតុអ្វីបានជាបកប្រែពាក្យក្រិកតែមួយថា «ខ្យល់» និង «ព្រះវិញ្ញាណ»?',en:'Why translate one word as wind and Spirit?'},
    '3:16':{km:'ហេតុអ្វីបានជាប្រើពាក្យ «យ៉ាងខ្លាំង រហូតដល់»?',en:'Does “so” describe how God loved or how much?'},
    '21:17':{km:'ហេតុអ្វីប្រើ «ស្រឡាញ់» សម្រាប់ពាក្យក្រិកពីរផ្សេងគ្នា?',en:'Why use one word for love for two Greek verbs?'}
  }
  // Transliteration is for discovery only. Accented lemmas stay distinct in the concordance.
  const roman=Object.fromEntries([...'αβγδεζηθικλμνξοπρστυφχψω'].map((ch,i)=>[ch,'a b g d e z e th i k l m n x o p r s t y ph ch ps o'.split(' ')[i]]))
  function aliases(text:string) {
    const greek=norm(text)
    if(!/^[α-ω]+$/.test(greek))return [greek]
    const latin=[...greek].map(ch=>roman[ch]).join('')
    return [greek,latin,latin.replaceAll('ey','eu').replaceAll('ay','au').replaceAll('oy','ou')]
  }
  const h=book.helps
  function dictionary(ref:string,i:number){
    return (h.words[ref]?.[i]||[]).map(key=>h.concepts[key])
  }
  function source(key:string,x:Locator):Source{
    const entry=h.credits[key]
    return {source:key,title:entry.title,id:x.path+' L'+x.line,version:entry.version!,url:entry.base!+x.path+'#L'+x.line}
  }
  function focus(ref:string,x:FocusNote|undefined,textual=false){
    if(!x)return null
    const id=book.book+' '+ref,v=rows[ref]
    const evidence=cite(ref)
    if(hebrew)return {text:x.text,citation:{source:'edition',title:basis(v),id,version:'8',url:evidence.hebrew!}}
    const apparatus=v.app.length?book.greek+'sblgntapp/xml/'+book.xmlName+'.xml#L'+v.app[0]+(v.app.length>1?'-L'+v.app.at(-1):''):undefined
    const citation=x.source?source(x.source,{path:x.path!,line:x.line!}):x.url?
      {source:'uw',title:'1 John 5:7–8',id:'L27433',version:'c4cd0fa',url:x.url}:
      {source:'edition',title:textual?'SBLGNT · apparatus':'SBLGNT',id,version:'8',url:(textual&&apparatus)||evidence.greek}
    return {text:x.text,citation}
  }
  function scope(x:{start:string,end:string}){
    return x.start+'-'+x.end.split(':')[1]
  }
  function libraryIndex(){
    type Item={language:'km'|'en',range:string,title:string,text:string,citation:Source,focus?:string}
    const byRef=new Map(keys.map(ref=>[ref,{referenceNotes:[] as Item[],practice:[] as {range:string,question:string,answer:string,citation:Source}[],background:[] as {title:string,text:string,citation:Source}[]}]))
    function span(x:{start:string,end:string,focus?:string}){
      if(x.focus)return [x.focus]
      const [c,n]=x.start.split(':'),end=Number(x.end.split(':')[1])
      return Array.from({length:end-Number(n)+1},(_,j)=>c+':'+(Number(n)+j))
    }
    for(const key of ['km_tn','en_tn'] as const)for(const x of h.library[key]){
      const entry:Item={language:key==='km_tn'?'km':'en',range:scope(x),title:x.title,text:x.text,citation:source(key,x),focus:x.focus}
      for(const r of span(x))byRef.get(r)!.referenceNotes.push(entry)
    }
    for(const x of h.library.km_tq){
      const entry={range:scope(x),question:x.q,answer:x.a,citation:source('km_tq',x)}
      for(const r of span(x))byRef.get(r)!.practice.push(entry)
    }
    for(const x of Object.values(h.library.km_tw)){
      const entry={title:x.title,text:x.text,citation:source('km_tw',x)}
      for(const r of x.refs)byRef.get(r)!.background.push(entry)
    }
    return byRef
  }
  let resources:ReturnType<typeof libraryIndex>|undefined
  function comparison(ref:string){
    const match=h.comparisons[ref]
    if(!match)return null
    const [i,other,j,kind]=match
    function side(r:string,n:number){
      const v=rows[r],w=v.g[n-1],link=wordLink(v,n)!
      return {ref:r,position:n,form:w[0],lemma:w[2],morph:w[4],km:v.km.slice(link[0],link[1]),start:link[0],end:link[1],verse:v.km,source:cite(r).morphology}
    }
    return {kind,left:side(ref,i),right:side(other,j)}
  }
  function studyGuide(ref:string){
    const chapter=h.chapters[ref.split(':')[0]]
    const entries=new Map<string,StudyItem & {positions:number[]}>()
    for(const [pos,ids] of Object.entries(h.words[ref]||{}))for(const id of ids){
      const item=entries.get(id)||{...h.concepts[id],positions:[] as number[]}
      item.positions.push(Number(pos))
      entries.set(id,item)
    }
    const sections=hebrew?[h.passages[ref]]:(h.reading[ref]||[]).flatMap(id=>h.passages[id]?[h.passages[id]]:[])
    const passage=h.extras.filter(a=>a.refs.includes(ref)).sort((a,b)=>a.refs.length-b.refs.length)
    resources??=libraryIndex()
    return {...resources.get(ref)!,senses:rows[ref].senses,insight:focus(ref,h.focusNotes[ref]),textual:focus(ref,h.textual[ref],true),comparison:comparison(ref),
      translationNote:rows[ref].note,chapter,sections,parallels:h.parallels[ref]||[],passage,terms:[...entries.values()],
      reading:(h.reading[ref]||[]).map(id=>h.pointers[id])}
  }
  const positions=new Map<string,[string,number][]>()
  for(const ref of keys)for(const [j,w] of rows[ref].g.entries())if(w[2]){
    const l=w[2].normalize('NFC')
    if(!positions.has(l))positions.set(l,[])
    positions.get(l)!.push([ref,j+1])
  }
  // Keep the final OSHB code intact. In particular 1035 and 1035+ are distinct.
  function oshbCode(query:string){
    if(!hebrew)return
    const raw=digits(query).trim().toLowerCase()
    const code=raw.match(/\boshb\s*(\d+\s+[a-z]\b|\d+\+?|[bl]\b)/)?.[1]||raw
    return positions.has(code)?code:undefined
  }
  function searchIndex(){return keys.map(ref=>{
    const v=rows[ref]
    const notes=[v.note,v.why,v.edit,v.decision,v.review,questions[ref]].filter(Boolean) as Pair[]
    if(hebrew){
      for(const item of v.issues||[])notes.push(item.alternative,item.reason)
      for(const item of v.senses||[])notes.push(item.sense)
      for(const item of [...v.supplied||[],...v.grammarContext||[]])notes.push(item.reason)
      notes.push(...Object.values(v.grammarNotes||{}))
    }
    // Prefer a verse's recorded explanation over a match in broader study material.
    const directEn=' '+norm(notes.map(p=>p.en).join(' '))+' '
    const directKm=compact(notes.map(p=>p.km).join(' '))
    const guide=studyGuide(ref)
    const {chapter,passage,terms,sections}=guide
    for(const item of sections)if(item.range.split('-')[0]===ref){
      notes.push(item.text,item.question)
      if(item.answer)notes.push(item.answer)
    }
    if(chapter?.range.split('-')[0]===ref)notes.push(chapter.text)
    if(chapter?.quiz.range.split('-')[0]===ref)notes.push(chapter.quiz.question,chapter.quiz.answer)
    notes.push(...passage.map(item=>item.text),...terms.map(item=>item.text))
    for(const item of [guide.insight,guide.textual])if(item)notes.push(item.text)
    const supplemental=guide.referenceNotes.filter(x=>x.focus===ref||x.range.split('-')[0]===ref)
    const extraKm=[...supplemental.filter(x=>x.language==='km').map(x=>x.title+' '+x.text),
      ...guide.practice.filter(x=>x.range.split('-')[0]===ref).map(x=>x.question+' '+x.answer),
      ...guide.background.map(x=>x.title+' '+x.text)]
    const extraEn=supplemental.filter(x=>x.language==='en').map(x=>x.title+' '+x.text)
    return {ref,directEn,directKm,extraKm:compact(extraKm.join(" ")),extraEn:norm(extraEn.join(" ")),text:compact(v.km),notes:compact(notes.map(p=>p.km).join(' ')),
      en:norm(notes.map(p=>p.en).join(' ')),
      mentioned:new Set(notes.flatMap(p=>(p.en.match(/[\u0370-\u03ff\u1f00-\u1fff]+/gu)||[]).flatMap(aliases))),
      forms:new Set(v.g.flatMap(w=>hebrew?aliases(w[0]):[...aliases(w[0]),...aliases(w[2]||'')]))}
  })}
  let index:ReturnType<typeof searchIndex>|undefined
  const stop=new Set('a an and are as he she him her we our us you my me your their his can was would could there here about explain text please bible tell that way between difference use used using say saying at be both by can did do does for from how i in is it john meaning mean of on or say says than that the this to translate translated translation was we what where which why word words you'.split(' '))
  function search(query:string,limit=6,offset=0) {
    const q=norm(query), flat=compact(query)
    const exact=reference(query),code=oshbCode(query)
    const tokens=[...new Set(q.split(' ').filter(t=>t.length>1&&!stop.has(t)))].slice(0,14)
    const parts=flat.match(/[\u1780-\u17ff]+/gu)||[]
    const km=parts.join('').replace(/ហេតុអ្វីបានជា|ហេតុអ្វី|មានន័យថា|មានន័យអ្វី|ពាក្យ|ដូចម្តេច|យ៉ូហាន|បកប្រែ|តើ|ប្រើ|ថា|និង|ឬ/g,'')
    const grams=new Set<string>()
    for(let i=0;i<Math.min(km.length-2,48);i++)grams.add(km.slice(i,i+3))
    index??=searchIndex()
    const hits=index.map(a=>{
      let score=0
      if(exact)score=a.ref===exact?100:0
      else if(flat){
        if(a.text.includes(flat))score+=40
        if(a.notes.includes(flat))score+=a.directKm.includes(flat)?34:22
        if(a.en.includes(q)&&!stop.has(q))score+=a.directEn.includes(q)?30:20
        if(a.forms.has(q)||code&&rows[a.ref].g.some(w=>w[2]===code))score+=60
        if(!score&&flat.length>=3&&!stop.has(q)&&(a.extraKm.includes(flat)||a.extraEn.includes(q)))score+=8
        for(const t of tokens){
          if(a.forms.has(t)&&(!/^[a-z]+$/.test(t)||t.length>=4))score+=14
          if(a.mentioned.has(t))score+=18
          if(/^[a-z]+$/.test(t)&&(' '+a.en+' ').includes(' '+t+' '))score+=a.directEn.includes(' '+t+' ')?5:2
        }
        if(grams.size){
          let n=0
          for(const g of grams)if(a.notes.includes(g)||a.text.includes(g))n++
          if(n/grams.size>=0.45)score+=20*n/grams.size
        }
      }
      return {ref:a.ref,score}
    }).filter(r=>r.score>0).sort((a,b)=>b.score-a.score)
    return {total:hits.length,offset,hits:hits.slice(offset,offset+limit).map(({ref})=>({ref,km:rows[ref].km,note:rows[ref].note}))}
  }
  const fields=['note','why','decision','edit','review','flow'] as const
  function cite(ref:string){
    const v=rows[ref]
    const xml=hebrew?book.hebrew+'#L'+v.xml:undefined
    return {book:book.book,ref,id:v.id,sha256:v.hash,basis:basis(v),sourceRef:v.sourceRef||ref,
      sourcePositions:v.sourcePositions,offset:v.offset,explicitContext:v.explicitContext,
      adjacentGreek:v.adjacentSource?book.greek+'sblgnt/xml/'+book.xmlName+'.xml#L'+v.adjacentSource.xml:undefined,
      reader:'https://khmerbible.com/'+(book.book==='JHN'?'':book.book)+'#'+ref+'/notes/'+v.focus,
      hebrew:xml,greek:hebrew?undefined:book.greek+(v.alternate?'sblgntapp/xml/'+book.xmlName+'.xml#L'+v.app.at(-1):'sblgnt/xml/'+book.xmlName+'.xml#L'+v.xml),
      morphology:hebrew?xml:v.m?book.resources.morph.base+book.morphFile+'#L'+v.m:null,
      ulbRef:v.ulbRef,ulbClauses:v.ulbClauses?.map(({first,last,ref,line})=>({first,last,ref,line})),ulb:book.ulb.url+'/src/commit/'+book.ulb.commit+'/'+book.ulb.file.split('/').pop()+'#L'+v.line}
  }
  // Offsets point into the untouched verse. A phrase can include several
  // original words and can also have a narrower link for just one of them.
  function wordLink(v:Verse,i:number) {
    return v.wordLinks.find(link=>link[2]===i)
  }
  // A function word can reflect the grammar of several original words, even
  // across a phrase boundary. Never promote a grammar marker to a gloss.
  function grammarLinks(v:Verse,i?:number) {
    return v.grammarLinks.filter(([,,ids])=>i===undefined||ids.includes(i)).map(([start,end,positions,kind])=>{
      const forms=positions.map(j=>v.g[j-1][0])
      const link={start,end,marker:v.km.slice(start,end),positions,forms,kind,status:'draft'}
      const note=v.grammarNotes?.[start]
      if(note)return {...link,explanation:note}
      if(hebrew||kind==='other'||kind==='lexical')throw Error('Missing grammar note in '+v.id)
      const morph=v.g[positions[0]-1][4]!
      const person=morph[0]==='1'
        ? (morph[5]==='P'?['យើង','we']:['ខ្ញុំ','I'])
        : (morph[5]==='P'?['អ្នកច្រើននាក់','you (plural)']:['អ្នកម្នាក់','you (singular)'])
      const [km,en]={
        clause:['ឃ្លាក្រិកបង្ហាញទំនាក់ទំនងនេះតាមរយៈកិរិយាសព្ទ។','Greek expresses this relationship through a verb.'],
        genitive:['ទម្រង់ genitive បង្ហាញទំនាក់ទំនងរវាងពាក្យទាំងនេះ។ ភាសាខ្មែរប្រើពាក្យភ្ជាប់ដើម្បីបញ្ជាក់ទំនាក់ទំនងនោះ។','The Greek genitive connects the two parts of this expression. Khmer makes the relationship explicit with a linking word.'],
        possessive:['ពាក្យក្រិកនេះបញ្ជាក់ថា ជារបស់អ្នកណា។','The Greek expression indicates whose it is.'],
        person:['ទម្រង់កិរិយាសព្ទក្រិកបញ្ជាក់ថា ប្រធានគឺ «'+person[0]+'»។','The Greek verb form indicates the subject “'+person[1]+'”.'],
        plural:['ពាក្យក្រិកនេះជាពហុវចនៈ គឺសំដៅលើមនុស្ស ឬអ្វីៗច្រើនជាងមួយ។','The Greek form is plural. It refers to more than one.'],
        past:['នៅទីនេះ កិរិយាសព្ទក្រិកមានទម្រង់អតីតកាល។','Here the Greek verb uses a past-tense form.'],
        future:['កិរិយាសព្ទក្រិកនេះមានទម្រង់អនាគតកាល។','The Greek verb has a future form.'],
        passive:['ប្រធាននៃកិរិយាសព្ទនេះជាអ្នក ឬជាអ្វីដែលទទួលរងអំពើ។','The Greek verb is passive. Its subject receives the action.']
      }[kind]
      return {...link,explanation:{km,en}}
    })
  }
  function aligned(v:Verse,i:number) {
    const link=wordLink(v,i)
    if(link)return [v.km.slice(link[0],link[1])]
    return contextPhrases(v,i)
  }
  function contextPhrases(v:Verse,i:number) {
    return v.p.filter(g=>g[2].includes(i)).map(([a,b])=>v.km.slice(a,b).trim())
  }
  function token(ref:string,i:number) {
    const v=rows[ref],w=v.g[i-1]
    if(!w)throw Error('No such source position in this verse.')
    const key=w[2]?.normalize('NFC')
    const word={position:i,form:w[0],morph:w[4]??null,
      khmer:aligned(v,i),grammar:grammarLinks(v,i),alignment:wordLink(v,i)?'word-or-compound':'phrase',
      contextPhrases:contextPhrases(v,i),generalGlossKm:key?book.terms[key]??null:null}
    if(hebrew)return {...word,language:w[4]?.startsWith('A')?'arc':'he',code:key,oshbId:w[3],generalGlossEn:book.hebrewGloss?.[key!],
      senses:v.senses?.filter(s=>s.positions.includes(i))}
    const def=key?book.lex[key]:null
    return {...word,lemma:key??null,pos:w[3]??null,dodson:def?{strong:'G'+def[0],generalGlossEn:def[1]}:null}
  }
  function explain(ref:string) {
    const v=rows[ref]
    const text=v.g.map(w=>w[0]+w[1].replace(/[⸃⸅]/g,'')).join(' ')
    const original=hebrew?{hebrew:text,readings:v.readings}:{greek:text}
    const records=fields.flatMap(f=>v[f]?[{field:f,id:v.id+'.'+f,...v[f]}]:[])
    const related=v.refs.map(([r,why])=>({ref:r,connection:why,
      ...(book.extra[r]?{hebrew:book.extra[r].words.join(' '),source:book.extra[r].url}:{})}))
    return {citation: cite(ref),km:v.km,...original,issues:v.issues,senses:v.senses,supplied:v.supplied,grammarContext:v.grammarContext,
      records,grammar:grammarLinks(v),supplement:v.supplement,focus:token(ref,v.focus),related,
      furtherReading:v.links.map(([src,id,line])=>({title:book.resources[src].title,id,url:book.resources[src].base+'eng/json/'+book.number+'.content.json#L'+line})),
      pilotSources:v.evidence?.map(({entry,url,locator,source})=>({entry,url,locator,source}))||[]}
  }
  function studyWord(ref:string,position?:number,offset=0,limit=6){
    const v=rows[ref],t=token(ref,position??v.focus)
    const key='code' in t?t.code:t.lemma
    const all=key?positions.get(key)!:[]
    const counts=hebrew?{codeCountInBook:all.length}:{lemmaCountInBook:key?all.length:null,lemmaCountInJohn:book.book==='JHN'?(key?all.length:null):undefined}
    return {citation:cite(ref),word:t,dictionary:dictionary(ref,t.position),verseNote:v.note,...counts,
      positions:v.g.map((w,j)=>({i:j+1,form:w[0],khmer:aligned(v,j+1),grammar:grammarLinks(v,j+1),alignment:wordLink(v,j+1)?'word-or-compound':'phrase'})),
      scope:book.catalog[book.book].name+' only. '+(hebrew
        ?'Written positions grouped by final OSHB code after prefix separation. Glosses suggest possible senses in this book.'
        :'Apparatus additions lack MorphGNT parsing. Glosses describe possible senses.'),
      offset,occurrences:all.slice(offset,offset+limit).map(([r,i])=>({ref:r,i,form:rows[r].g[i-1][0],phrase:contextPhrases(rows[r],i),khmer:aligned(rows[r],i),grammar:grammarLinks(rows[r],i),km:rows[r].km}))}
  }
  function compare(ref:string){
    const v=rows[ref]
    return {citation:cite(ref),edition8:v.km,revision:v.revision,previous:v.previous?.km,ulb:v.ulb,ulbClauses:v.ulbClauses,earlier:v.history?{'6':v.history['6'],'7B':v.history['7B']}:null,
      readings:v.readings,apparatus:hebrew?undefined:v.app.map((line,i)=>({reading:v.alt[i]??null,url:book.greek+'sblgntapp/xml/'+book.xmlName+'.xml#L'+line})),
      note:v.note,editorial:v.decision??v.edit??null}
  }
  function context(ref:string,radius=2) {
    const center=keys.indexOf(ref)
    return {center:ref,passage:keys.slice(Math.max(center-radius,0),center+radius+1).map(r=>({ref:r,km:rows[r].km,basis:basis(rows[r])}))}
  }
  function ask(question:string,selected?:string) {
    const requested=digits(question).matchAll(/\d{1,3}\s*[:៖.]\s*\d{1,3}/g)
    let start=0
    for(const match of requested){
      const end=match.index+match[0].length
      const passage=target(digits(question).slice(start,end),true)
      if(passage?.named&&passage.code!==book.book)return {status:'outside',refs:[]}
      start=end
    }
    const q=digits(question).replace(/([123]?\s*[a-zA-Zក-៿]+)\s*\.?\s*(\d{1,2}[:៖.]\d{1,2})/g,(whole,name,num)=>target(whole,true)?.code===book.book&&target(whole,true)?.named?' '+num:whole)
    const matches=[...q.matchAll(/(?:(?:john|jn|jhn|យ៉ូហាន)\s*\.?)?\s*\d{1,3}\s*[:៖.]\s*\d{1,3}/gi)]
    const refs=[...new Set(matches.map(m=>reference(m[0])))]
    const other=/(?:\b(?:[123]\s*(?:john|jn|jhn)|gen|ex|lev|num|deut|josh|judg|rut|sam|kgs|chr|neh|est|ps|prov|eccl|song|isa|jer|lam|ezek|dan|hos|obad|mic|nah|hab|zeph|hag|zech|mal|matt|mt|mk|lk|rom|cor|gal|eph|phil|col|thess|tim|phlm|heb|jas|pet|rev|leviticus|numbers|deuteronomy|joshua|judges|ruth|samuel|kings|chronicles|ezra|nehemiah|esther|job|proverbs|ecclesiastes|song of (?:songs|solomon)|jeremiah|lamentations|ezekiel|daniel|hosea|joel|amos|obadiah|jonah|micah|nahum|habakkuk|zephaniah|haggai|zechariah|malachi|colossians|thessalonians|timothy|titus|philemon|james|peter|jude|genesis|isaiah|matthew|mark|luke|romans|acts|psalms?|exodus|hebrews|revelation|corinthians|galatians|ephesians|philippians)|លូកា|ម៉ាថាយ|ម៉ាកុស|ទំនុកតម្កើង|រ៉ូម|លោកុប្បត្តិ|សុភាសិត|អេសាយ|វិវរណៈ|កិច្ចការ|អេភេសូរ|កូរិនថូស|[123]\s*យ៉ូហាន)\s*\.?\s*\d/i.test(q)
    if(other||refs.includes(null)||selected&&!has(selected))return {status:'outside',refs:[]}
    if(refs.length>1)return {status:'multiple',refs:refs as string[]}
    const ref=refs[0]||selected
    const query=matches.reduce((s,m)=>s.replace(m[0],''),q)
    const hits=search(query,5).hits.map(x=>x.ref)
    if(!ref)return {status:hits.length?'candidates':'unknown',refs:hits}
    const v=rows[ref]
    const quoted=[...query.matchAll(/[«“‘"]([^»”’"]+)[»”’"]/g)].map(m=>compact(m[1])).filter(Boolean)
    const terms=norm(query).split(' ').filter(t=>!stop.has(t)&&t.length>1)
    const code=oshbCode(query)
    const relatedTokens=v.g.flatMap((w,i)=>{
      if(hebrew)return terms.includes(norm(w[0]))||w[2]===code?[i+1]:[]
      return [w[0],w[2]].some(t=>t&&aliases(t).some(x=>terms.includes(x)))?[i+1]:[]
    })
    const phraseIDs=quoted.flatMap(t=>{
      const direct=v.wordLinks.filter(([a,b])=>compact(v.km.slice(a,b))===t)
      const markers=v.grammarLinks.flatMap(([a,b,ids])=>compact(v.km.slice(a,b))===t?ids:[])
      if(v.supplied?.some(x=>compact(x.marker)===t)&&!direct.length&&!markers.length)return []
      return direct.length||markers.length?[...direct.map(link=>link[2]),...markers]:v.p.flatMap(([a,b,ids])=>compact(v.km.slice(a,b)).includes(t)?ids:[])
    })
    const words=[...new Set([...relatedTokens,...phraseIDs])]
    const fieldsMatched=fields.filter(f=>{
      const pair=v[f]
      if(!pair)return false
      const text=norm(pair.km+' '+pair.en)
      return quoted.some(t=>compact(text).includes(t))||terms.some(t=>(' '+text+' ').includes(' '+t+' ')||
        (/[ក-ឳ]/.test(t)&&t.length>=3&&compact(text).includes(t)))
    })
    return {status:'verse',refs:[ref],record:explain(ref),matchedPositions:words,
      matchingRecordFields:fieldsMatched,also:hits.filter(r=>r!==ref).slice(0,3)}
  }
  const rights=h&&{bookCredits:book.credits,credits:h.credits,license:h.license,changes:h.changes}
  return {hebrew,rights,studyGuide,dictionary,target,reference,questions,search,explain,studyWord,compare,context,ask,aligned,wordLink,grammarLinks}
}
