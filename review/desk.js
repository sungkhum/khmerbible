// The editors' desk: deciding what reviewers sent, the two checks on a verse
// and the superadmin's list of people. Joined after review.js in the same
// script, so its helpers are plain names here. See the seam at its top.
//
// One response can be on screen as part of the queue or a verse panel. Every
// decision goes through decide(), which shows the result at once in each copy,
// sends it, and puts back the last state the server confirmed if it fails.

paths.download='M12 15V3M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5'
paths.reload='M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5'

Object.assign(messages,{
 own:'នេះជាមតិរបស់អ្នក។ អ្នកកែសម្រួលម្នាក់ទៀតត្រូវជាអ្នកទទួលយក។',
 closed:'អ្នកសរសេរបានដកមតិនេះវិញហើយ។',
 feedback:'រកមតិនេះមិនឃើញទៀតទេ។',
 editor:'គណនីរបស់អ្នកមិនមានសិទ្ធិកែសម្រួលទៀតទេ។',
 final:'សូមសរសេរពាក្យដែលខុសពីពាក្យបច្ចុប្បន្ន។',
 reason:'សូមប្រាប់អ្នកសរសេរថាហេតុអ្វី។',
 duplicate:'មិនអាចភ្ជាប់នឹងមតិនោះបានទេ។',
})
// The address limit answers without a reason, so go by the status. A decision
// made by someone else needs other words here than on a reviewer's own page.
const tell=e=>e.status===429&&e.code!=='daily'?'សូមរង់ចាំមួយភ្លែត រួចព្យាយាមម្ដងទៀត។'
 :e.code==='decided'?'អ្នកកែសម្រួលម្នាក់ទៀតបានសម្រេចមុនហើយ។ ការសម្រេចរបស់អ្នកមិនបានរក្សាទុកទេ។':explain(e)
navItems.find(n=>n.path==='/queue').label='បញ្ជីរង់ចាំ'
navItems.find(n=>n.path==='/people').label='អ្នកប្រើ'

const tabs={open:'កំពុងរង់ចាំ',accepted:'បានទទួលយក',changed:'កែ រួចទទួលយក',declined:'មិនបានប្រើ',duplicate:'ស្ទួន'}
const months=['មករា','កុម្ភៈ','មីនា','មេសា','ឧសភា','មិថុនា','កក្កដា','សីហា','កញ្ញា','តុលា','វិច្ឆិកា','ធ្នូ']
const day=at=>{const d=new Date(at);return num(d.getDate())+' '+months[d.getMonth()]+(d.getFullYear()===new Date().getFullYear()?'':' '+num(d.getFullYear()))}
const byHand=()=>document.body.classList.contains('pointer')
const authorName=a=>a?.name||('អ្នកពិនិត្យ'+(a?.id?' '+a.id.slice(0,4):''))
const people=items=>new Set(items.map(f=>f.author?.id||f.id)).size
const waitCards=(count,cls)=>{const box=el('div',undefined,'waitDesk '+cls);box.append(hidden('កំពុងបើក…'));for(let i=0;i<count;i++)box.append(el('i'));return box}
function notice(text,...actions){
 const box=el('div',undefined,'trouble'),row=el('div',undefined,'row')
 box.append(...[text].flat().map(t=>el('p',t)))
 if(actions.length){row.append(...actions);box.append(row)}
 return box
}

// Show a page only to people whose role allows it. The server refuses the data
// as well. This explains why instead of leaving an empty page.
function gate(root,title,team,allowed,build){
 const show=()=>{
  if(allowed(account.user)){build(root);return}
  const box=page(root,title)
  if(!account.enabled)box.append(notice('មិនអាចបើកគណនីបាននៅពេលនេះទេ។ សូមពិនិត្យអ៊ីនធឺណិត រួចព្យាយាមម្ដងទៀត។',btn('ព្យាយាមម្ដងទៀត',()=>location.reload(),'primary')))
  else if(!account.user)box.append(notice('ទំព័រនេះសម្រាប់'+team+'។ បើអ្នកមានសិទ្ធិនេះ សូមចូលប្រើ។',btn('ចូលប្រើ',()=>account.open('ចូលប្រើ ដើម្បីបើកទំព័រ «'+title+'»។'),'primary'),link('ទៅអានព្រះគម្ពីរ','/','quiet')))
  else box.append(notice(['ទំព័រនេះសម្រាប់'+team+'។ គណនីរបស់អ្នកមិនទាន់មានសិទ្ធិបើកទេ។','អ្នកនៅតែអាចអាន ហើយផ្ញើមតិបានដូចធម្មតា។'],link('ទៅអានព្រះគម្ពីរ','/','primary'),link('មតិរបស់ខ្ញុំ','/mine','quiet')))
 }
 if(account.user){show();return}
 const wait=page(root,title);wait.append(waitCards(2,'cardsWait'))
 account.ready.then(()=>{if(!wait.isConnected)return;root.replaceChildren();show()})
}

// ---- Decisions -----------------------------------------------------------
const lists=new Map()        // the queue as last loaded, by its address
const jobs=new Map(),turns=new Map(),sure=new Map()   // by response id, while sending
const says=new Map(),modes=new Map()                  // a problem to show, an open form
const undos=[]
const stateOf=f=>({status:f.status,reason:f.reason,final:f.final,duplicateOf:f.duplicateOf,decidedBy:f.decidedBy,decidedAt:f.decidedAt})
const undecided={status:'open',reason:null,final:null,duplicateOf:null,decidedBy:null,decidedAt:null}
const myId=()=>account.user?.id.slice(0,8)
const draftOf=id=>session.get('review.desk.'+id)||{}
const keepDraft=(id,part)=>session.set('review.desk.'+id,part&&{...draftOf(id),...part})

function copies(id){
 const all=[...lists.values()].flatMap(l=>l.items)
 for(const data of new Set([here?.data,...chapters.values()]))if(data)all.push(...(data.all||[]),...(data.mine||[]))
 return all.filter(f=>f.id===id)
}
function put(id,state){
 const found=copies(id)
 const f=found[0]
 if(f&&f.status!==state.status)for(const {filter,counts} of lists.values()){
  if((filter.book&&filter.book!==f.book)||(filter.category&&filter.category!==f.category)||(filter.flagged&&!isFirst(f.book,f.ref)))continue
  counts[f.status]=Math.max(0,(counts[f.status]||0)-1);counts[state.status]=(counts[state.status]||0)+1
 }
 for(const f of found)Object.assign(f,state)
}
// Read responses from the server's lists by id, whichever status they hold.
async function lookup(ids,book,from=Object.keys(tabs)){
 const found=await Promise.all(from.map(async status=>{
  const hits=[]
  for(let offset=0;;offset+=300){
   const {items,more}=await account.call('/api/review/queue?'+new URLSearchParams({status,book,offset}))
   hits.push(...items.filter(f=>ids.includes(f.id)))
   if(!more||hits.length===ids.length)return hits
  }
 }))
 return found.flat()
}
// Name the status last confirmed, so the server can refuse when another
// editor has been here since. Too many calls at once is only a pause: wait
// for it once before saying so.
async function post(id,next,again){
 try{return (await account.call('/api/review/decide',{id,was:sure.get(id).status,...next})).feedback}
 catch(e){
  if(e.status!==429||again)throw e
  await new Promise(done=>setTimeout(done,3300))
  return post(id,next,true)
 }
}
function decide(items,next){
 const work=items.map(f=>{
  const {id}=f,turn=(turns.get(id)||0)+1,by=next.status==='open'?{decidedBy:null,decidedAt:null}:{decidedBy:myId(),decidedAt:Date.now()}
  if(!sure.has(id))sure.set(id,stateOf(f))
  turns.set(id,turn);says.delete(id);modes.delete(id)
  put(id,{status:next.status,reason:next.reason||null,final:next.status==='accepted'?f.proposal||null:next.final||null,duplicateOf:next.duplicateOf||null,...by})
  const job=(jobs.get(id)||Promise.resolve()).then(()=>post(id,next)).then(saved=>{
   sure.set(id,{...stateOf(saved),duplicateOf:next.duplicateOf||null,...by})
  },async e=>{
   // A later choice is already on its way and will settle this one.
   if(turns.get(id)!==turn)return
   if(e.code==='decided'){
    // Show what the other editor chose. When it cannot be read, go back.
    const hit=await lookup([id],f.book,Object.keys(tabs).filter(t=>t!=='open')).catch(()=>null),now=hit&&(hit[0]?stateOf(hit[0]):undecided)
    if(turns.get(id)!==turn)return
    put(id,now||sure.get(id))
    // Our own answer arrived but its reply was lost. Nothing went wrong.
    return now&&now.status===next.status&&(now.decidedBy===myId()||next.status==='open')?undefined:{id,error:e}
   }
   const gone=e.code==='closed'||e.code==='feedback'
   put(id,gone?{...sure.get(id),status:'withdrawn'}:sure.get(id))
   return {id,error:e,gone}
  }).finally(()=>{if(jobs.get(id)===job)for(const map of [jobs,turns,sure])map.delete(id)})
  jobs.set(id,job)
  return job
 })
 progressAt=0
 // Chapters opened before this decision would still show the old state.
 for(const {book,ref} of items)if(!here)chapters.delete(book+' '+ref.split(':')[0])
 return Promise.all(work).then(results=>{if(here)loadProgress(true).catch(()=>{});return results.filter(Boolean)})
}
addEventListener('beforeunload',e=>{if(jobs.size)e.preventDefault()})

const said={
 accepted:f=>f.kind==='issue'?'បានទទួលយកបញ្ហានេះ។ នឹងកែក្នុងសំណៅបន្ទាប់។':'បានទទួលយក។ នឹងបញ្ចូលក្នុងសំណៅបន្ទាប់។',
 changed:()=>'បានទទួលយកពាក្យដែលអ្នកកែ។ នឹងបញ្ចូលក្នុងសំណៅបន្ទាប់។',
 declined:()=>'មិនបានប្រើ។ អ្នកសរសេរនឹងឃើញហេតុផល។',
 duplicate:()=>'បានសម្គាល់ថាស្ទួន។',
 open:()=>'បានបើកឡើងវិញ។',
}
// What to send to return to an earlier state, or nothing when that is not
// possible, as with a duplicate whose original has not been read.
function wayBack(items,state){
 if(state.status==='duplicate'&&!state.duplicateOf)return null
 if(items.some(f=>f.mine)&&/^(accepted|changed)$/.test(state.status))return null
 return Object.fromEntries(Object.entries({status:state.status,reason:state.reason,duplicateOf:state.duplicateOf,...(state.status==='changed'?{final:state.final}:{})}).filter(([,v])=>v))
}
const lineEls=()=>[...document.querySelectorAll('.line')]
const undoFor=n=>undos.findLast(u=>u.items.some(f=>n.items.some(x=>x.id===f.id)))
let lastTap=-1000
function act(n,next,{undoing}={}){
 // The next response slides up under the pointer. A double tap must not
 // decide that one too.
 if(byHand()){if(performance.now()-lastTap<380)return;lastTap=performance.now()}
 const items=[...n.items],before=stateOf(items[0]),ids=items.map(f=>f.id),back=wayBack(items,before),mode=modes.get(ids[0])
 for(let i=undos.length;i--;)if(undos[i].items.some(f=>ids.includes(f.id)))undos.splice(i,1)
 const entry=!undoing&&back?{items,back}:null
 if(entry){undos.push(entry);if(undos.length>30)undos.shift()}
 const sending=decide(items,next)
 repaint(ids,true);move(n,undoing)
 toast(undoing?'បានដាក់មកវិញ។':said[next.status](items[0]),entry?{label:'មិនធ្វើវិញ',action:()=>undo(entry)}:{})
 sending.then(async bad=>{
  if(!bad.length){for(const id of ids)if(next.status!=='open')keepDraft(id,null);return}
  const {error,gone}=bad[0],failed=bad.map(b=>b.id),at=undos.indexOf(entry);if(at>=0)undos.splice(at,1)
  const text=tell(error)
  if(!gone)for(const id of failed)says.set(id,text)
  // What was typed is still there. Open it again where they left it.
  if(!gone&&error.code!=='decided'&&(mode==='edit'||mode==='no'))modes.set(failed[0],mode)
  repaint(failed)
  const again=!gone&&error.code!=='decided'&&![401,403,400].includes(error.status)&&(()=>{const now=lineEls().find(x=>x.items.some(f=>failed.includes(f.id)));if(now){lastTap=-1000;act(now,next,{undoing})}})
  toast(addr(items[0].book,items[0].ref)+' · '+text,again?{label:'ព្យាយាមម្ដងទៀត',action:again}:{})
  // Signed out or no longer an editor. Asking again redraws the page.
  if(error.status===401||error.code==='editor')await account.refresh()
 })
}
function undo(entry=undos.at(-1)){
 if(!entry||!undos.includes(entry))return
 const n=lineEls().find(x=>x.items.some(f=>f.id===entry.items[0].id))
 lastTap=-1000
 if(n){act(n,entry.back,{undoing:true});return}
 undos.splice(undos.indexOf(entry),1)
 decide(entry.items,entry.back).then(bad=>toast(bad.length?tell(bad[0].error):'បានដាក់មកវិញ។'))
}

// Keyboard work goes on to the next waiting response. After a tap, stay put.
function move(n,stay){
 if(!n.isConnected)n=lineEls().find(x=>x.items.some(f=>n.items.includes(f)))
 if(!n)return
 const list=n.closest('.queue')&&!stay&&!byHand()?lineEls():[]
 const waiting=x=>!x.classList.contains('done')
 const to=list.slice(list.indexOf(n)+1).find(waiting)||list.find(waiting)||n
 to.focus({preventScroll:true})
 if(!byHand())reveal(to)
}
function reveal(n){
 const pane=n.closest('[data-scroll],.panelBody'),area=pane.getBoundingClientRect(),gap=14
 const card=n.closest('.verseCard')
 // Bring the verse along with its first response when both fit.
 const box=card&&n===card.querySelector('.line')&&card.offsetHeight<area.height-gap*2?card:n
 const {top,bottom}=box.getBoundingClientRect()
 if(top<area.top+gap||bottom-top>area.height-gap*2)pane.scrollTop+=top-area.top-gap
 else if(bottom>area.bottom-gap)pane.scrollTop+=bottom-area.bottom+gap
}
// Draw a response again without moving what the editor is looking at.
function resize(n,change,gentle){
 const pane=n.closest('[data-scroll],.panelBody'),from=n.offsetHeight,edge=pane.getBoundingClientRect().top
 const above=n.getBoundingClientRect().bottom<edge
 n.motion?.cancel();change()
 const to=n.offsetHeight,{top}=n.getBoundingClientRect()
 if(above){pane.scrollTop+=to-from;return}
 // A tall response that shrinks can end up above the screen. Follow it.
 if(to<from&&top<edge+10)pane.scrollTop+=top-edge-10
 if(gentle&&byHand()&&!calm.matches&&from!==to)
  n.motion=n.animate([{height:from+'px',overflow:'clip'},{height:to+'px',overflow:'clip'}],{duration:200,easing:getComputedStyle(n).getPropertyValue('--ease-out')})
}
function repaint(ids,gentle){
 for(const n of lineEls()){
  if(!n.items.some(f=>ids.includes(f.id)))continue
  const parts=merge(n.items)
  // Part of a shared proposal failed. Show what is left on its own.
  if(parts.length>1)n.replaceWith(...parts.map(items=>lineView(items,n.place)))
  else resize(n,()=>n.draw(),gentle)
 }
 if(here?.data&&here.ref&&here.data.mine?.some(f=>ids.includes(f.id)))paintResponses()
 document.dispatchEvent(new Event('deskchange'))
}

// The same words from several people are one thing to decide. An editor's own
// proposal stays apart, because another editor must decide it.
function merge(items){
 const lines=new Map()
 for(const f of items){
  const key=f.kind==='suggestion'&&!f.mine?[f.proposal,f.hash,f.status,f.final,f.reason,f.duplicateOf,f.decidedBy].join('\u0000'):f.id
  lines.has(key)?lines.get(key).push(f):lines.set(key,[f])
 }
 return [...lines.values()]
}
const urgent=f=>f.category==='meaning'
const lineOrder=(a,b)=>urgent(b[0])-urgent(a[0])||people(b)-people(a)||a[0].created-b[0].created

// ---- One response --------------------------------------------------------
function marked(text,ranges=[]){
 const p=el('p',undefined,'khmer');p.lang='km'
 let at=0
 for(const [a,b] of ranges.sort((x,y)=>x[0]-y[0])){
  if(b<=at)continue
  const from=Math.max(a,at)
  p.append(text.slice(at,from),el('mark',text.slice(from,b)));at=b
 }
 p.append(text.slice(at));return p
}
const ranged=f=>f.end&&f.start!==null&&f.start!==undefined
const decider=f=>f.decidedBy===undefined?'':'សម្រេចដោយ '+(f.decidedBy===myId()?'អ្នក':'អ្នកកែសម្រួល'+(f.decidedBy?' '+f.decidedBy:''))+(f.decidedAt?' · '+day(f.decidedAt):'')
function briefly(f){
 const top=el('span',undefined,'targetHead')
 top.append(el('b',f.category?categories[f.category].label:kinds[f.kind][0]),el('small',f.mine?'អ្នក':authorName(f.author)))
 if(f.status!=='open')top.append(tag(statuses[f.status].label,statuses[f.status].tone))
 return [top,...(f.proposal?[changeView(f.km,f.proposal)]:[]),...(f.comment?[el('span',f.comment)]:[])]
}
// A duplicate opens the response it repeats, read when someone asks.
const opened=new Set()
function originalOf(f){
 const box=el('div',undefined,'original'),known=()=>f.duplicateOf&&copies(f.duplicateOf).find(x=>x.author)
 const view=el('div',undefined,'originalView');view.setAttribute('role','status')
 const show=async()=>{
  view.hidden=false
  try{
   let from=known()
   if(!from){
    view.replaceChildren(el('small','កំពុងរកមតិដើម…'))
    if(!f.duplicateOf)f.duplicateOf=(await lookup([f.id],f.book,['duplicate']))[0]?.duplicateOf||null
    from=known()||f.duplicateOf&&(await lookup([f.duplicateOf],f.book))[0]
   }
   view.replaceChildren(...from?briefly(from):[el('small','រកមតិដើមមិនឃើញទេ។ អ្នកសរសេរប្រហែលជាបានដកវិញ។')])
  }catch(e){view.replaceChildren(el('small',tell(e)))}
 }
 const b=btn('ស្ទួននឹងមតិដើម'+(known()?' · '+(known().mine?'អ្នក':authorName(known().author)):''),()=>{
  const open=!opened.has(f.id);open?opened.add(f.id):opened.delete(f.id)
  b.setAttribute('aria-expanded',String(open));open?show():view.hidden=true
 },'quiet small','link')
 b.setAttribute('aria-expanded',String(opened.has(f.id)));view.hidden=true
 box.append(b,view);if(opened.has(f.id))show()
 return box
}
const labelled=(label,...x)=>{const box=el('div',undefined,'labelled');box.append(el('small',label),...x);return box}

// place is {current, filter, others()}. current is the verse as it reads now.
// filter is the open tab: a response that has left it folds to one line.
function lineView(items,place){
 const n=el('div',undefined,'line');n.tabIndex=-1;n.setAttribute('role','group')
 Object.assign(n,{items,place,draw:()=>drawLine(n)})
 n.draw();return n
}
function drawLine(n){
 const {items,place}=n,f=items[0],state=statuses[f.status],count=people(items)
 const what=(f.category?categories[f.category].label:kinds[f.kind][0]),who=[...new Set(items.map(x=>x.mine?'អ្នក':authorName(x.author)))].join(' · ')
 const folded=place.filter&&f.status!==place.filter
 n.className='line'+(folded?' done':'')
 n.ariaLabel=addr(f.book,f.ref)+' · '+what+' · '+who+(f.status!=='open'?' · '+state.label:'')
 n.replaceChildren()
 const head=el('div',undefined,'lineHead')
 if(folded){
  // Your own decision needs no name beside it.
  const other=f.status!=='open'&&f.decidedBy!==undefined&&f.decidedBy!==myId()&&f.status!=='withdrawn'
  head.append(tag(state.label,state.tone),el('span',what+' · '+who+(other?' · '+decider(f):''),'lineWho'))
  const entry=undoFor(n)
  if(f.status!=='withdrawn'){
   const back=btn(entry?'មិនធ្វើវិញ':'បើកឡើងវិញ',()=>{const now=undoFor(n);now?undo(now):act(n,{status:'open'})},'quiet small','undo');head.append(back)
  }
  n.append(head)
  const problem=items.map(x=>says.get(x.id)).find(Boolean);if(problem)n.append(el('p',problem,'lineSay'))
  return
 }
 const kind=el('b',what,'lineKind'+(urgent(f)?' urgent':''))
 head.append(kind)
 // The kind is worth naming only beside a category.
 if(f.category&&f.kind==='suggestion')head.append(el('span',kinds.suggestion[0],'lineWho'))
 if(f.mine)head.append(tag('របស់អ្នក','plain'))
 if(f.stale)head.append(tag('អត្ថបទបានកែរួចហើយ','plain'))
 if(f.status!=='open')head.append(tag(state.label,state.tone))
 const by=el('span',(f.mine?'':who+' · ')+day(f.created),'lineBy');by.title=items.map(x=>x.author?.id).filter(Boolean).join(' · ')
 head.append(by);n.append(head)
 if(count>1)n.append(el('p',num(count)+' នាក់ស្នើពាក្យដូចគ្នា','lineSame'))
 if(ranged(f)&&!f.stale)n.append(el('p','«'+f.km.slice(f.start,f.end).replace(/^[\s«“‘]+|[\s»”’។,!?៖]+$/gu,'')+'»','lineQuote'))
 if(f.stale){
  const old=el('div',undefined,'staleBox')
  old.append(labelled('ពាក្យដែលគេបានពិនិត្យ',marked(f.km,ranged(f)?[[f.start,f.end]]:[])),labelled('ពាក្យបច្ចុប្បន្ន',changeView(f.km,place.current)))
  n.append(old)
 }
 if(f.proposal)n.append(f.stale?labelled('ពាក្យដែលស្នើ ធៀបនឹងពាក្យដែលគេបានពិនិត្យ',changeView(f.km,f.proposal)):changeView(f.km,f.proposal))
 for(const x of items)if(x.comment){
  const p=el('p',undefined,'comment');if(items.length>1)p.append(el('b',authorName(x.author)+'៖ '))
  p.append(x.comment);n.append(p)
 }
 if(f.status==='changed'&&f.final)n.append(labelled('ពាក្យដែលអ្នកកែសម្រួលជ្រើស',changeView(f.stale?place.current:f.km,f.final)))
 if(f.status==='duplicate')n.append(originalOf(f))
 if(f.reason){const p=el('p',undefined,'reason');p.append(el('b','ចម្លើយទៅអ្នកសរសេរ៖ '),f.reason);n.append(p)}
 if(f.status==='accepted'||f.status==='changed')n.append(el('small','រង់ចាំបញ្ចូលក្នុងសំណៅបន្ទាប់។'))
 if(f.status!=='open'&&f.status!=='withdrawn')n.append(el('small',decider(f),'decider'))
 const problem=items.map(x=>says.get(x.id)).find(Boolean)
 if(problem)n.append(el('p',problem,'lineSay'))
 const row=el('div',undefined,'lineActions'),mode=modes.get(f.id)
 const opener=(label,ic,name)=>{const b=btn(label,()=>openForm(n,name),'small',ic);b.setAttribute('aria-expanded',String(mode===name));return b}
 if(f.status==='withdrawn'){n.append(el('p',messages.closed,'mini'));return}
 if(f.status!=='open')row.append(btn('បើកឡើងវិញ',()=>act(n,{status:'open'}),'quiet small','undo'))
 else{
  if(f.mine)n.append(el('p',messages.own,'mini'))
  // Old wording has to be compared with today's before it can be accepted.
  else if(f.stale&&f.proposal)row.append(opener('ពិនិត្យ រួចទទួលយក','pencil','edit'))
  else row.append(btn('ទទួលយក',()=>act(n,{status:'accepted'}),'small accept','check'),opener('កែ រួចទទួលយក','pencil','edit'))
  row.append(opener('មិនប្រើ','x','no'),opener('ស្ទួន','copy','same'))
 }
 n.append(row)
 if(mode&&f.status==='open')n.append({edit:editForm,no:declineForm,same:sameForm}[mode](n))
}
function openForm(n,mode){
 const {id}=n.items[0],closing=!mode||modes.get(id)===mode,was=modes.get(id)
 closing?modes.delete(id):modes.set(id,mode)
 // The folded response keeps its own way back, so the message can go.
 $('toast').classList.remove('visible')
 n.draw()
 if(closing){
  // Return to the button that opened it.
  const at={edit:'pencil',no:'x',same:'copy'}[was],b=at&&[...n.querySelectorAll('.lineActions button')].find(b=>b.querySelector('path')?.getAttribute('d')===paths[at])
  ;(byHand()&&b||n).focus({preventScroll:true});return
 }
 const form=n.querySelector('.deskForm')
 // A phone keyboard would cover what they came to read.
 const field=byHand()&&matchMedia('(pointer:coarse)').matches?null:mode==='edit'?form.querySelector('textarea'):form.querySelector('button')
 ;(field||form).focus({preventScroll:true})
 const pane=n.closest('[data-scroll],.panelBody'),area=pane.getBoundingClientRect(),box=form.getBoundingClientRect()
 if(box.bottom>area.bottom-10)pane.scrollTop+=Math.min(box.bottom-area.bottom+10,Math.max(0,n.querySelector('.lineActions').getBoundingClientRect().top-area.top-10))
}
function deskForm(n,label){
 const form=el('form',undefined,'deskForm'),hint=el('p',undefined,'formHint');form.noValidate=true;form.tabIndex=-1;form.ariaLabel=label
 hint.setAttribute('role','status')
 form.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();openForm(n)}
  else if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();form.requestSubmit()}
 }
 const foot=(label,ic)=>{
  const row=el('div',undefined,'deskFoot'),done=btn(label,undefined,'primary',ic);done.type='submit'
  row.append(done,btn('បោះបង់',()=>openForm(n),'quiet'));form.append(hint,row);return done
 }
 return {form,hint,foot}
}
// Spaces no one can see are not wording.
const seen=text=>text.replace(/[\u200b-\u200d\u2060\ufeff\s]/g,'')
function editForm(n){
 const {items,place:{current}}=n,f=items[0],draft=draftOf(f.id)
 const {form,hint,foot}=deskForm(n,'កែ រួចទទួលយក')
 const [wrap,edited]=area('ពាក្យសម្រាប់សំណៅបន្ទាប់',draft.final??f.proposal??current,{rows:3,max:f.km.length*3+400})
 edited.classList.add('scripture')
 const compare=el('div',undefined,'compare'),reset=btn('ត្រឡប់ទៅពាក្យបច្ចុប្បន្ន',()=>{edited.value=current;edited.oninput();edited.focus()},'quiet small','undo')
 const [noteWrap,note]=area('ចំណាំទៅអ្នកសរសេរ (មិនចាំបាច់)',draft.note||'',{rows:1,max:1000})
 form.append(wrap,compare,noteWrap)
 const done=foot('ទទួលយកពាក្យនេះ','check')
 const check=()=>{
  const value=edited.value.trim(),changed=!!seen(value)&&value!==current.trim(),row=el('div',undefined,'compareHead')
  row.append(el('small','ធៀបនឹងពាក្យបច្ចុប្បន្ន'))
  if(changed)row.append(reset)
  compare.replaceChildren(row,changed?changeView(current,value):el('small','មិនទាន់មានអ្វីប្ដូរពីពាក្យបច្ចុប្បន្នទេ។'))
  hint.textContent=value&&!seen(value)?messages.final:''
  done.disabled=!changed
 }
 edited.oninput=()=>{grow(edited);keepDraft(f.id,{final:edited.value});check()}
 note.oninput=()=>{grow(note);keepDraft(f.id,{note:note.value})}
 form.onsubmit=e=>{
  e.preventDefault();if(done.disabled)return
  const value=edited.value.trim(),reason=note.value.trim()
  // Left as proposed, this is a plain yes and the author should see one.
  act(n,{...(value===f.proposal?{status:'accepted'}:{status:'changed',final:value}),...(reason?{reason}:{})})
 }
 check();return form
}
const reasons=[
 ['ដើមមិនគាំទ្រ','អត្ថបទដើមមិនគាំទ្រពាក្យនេះទេ។'],
 ['ធម្មជាតិហើយ','ពាក្យបច្ចុប្បន្នអានទៅធម្មជាតិហើយ។'],
 ['ន័យប្រែ','ពាក្យដែលស្នើធ្វើឲ្យន័យប្រែ។'],
 ['ពាក្យប្រើរួម','យើងប្រើពាក្យនេះដូចគ្នាទូទាំងអត្ថបទ។'],
 ['ព័ត៌មានមិនគ្រប់','យើងត្រូវការព័ត៌មានបន្ថែម ដើម្បីសម្រេច។ សូមប្រាប់យើងថាត្រង់ណា និងហេតុអ្វី។'],
]
function declineForm(n){
 const f=n.items[0],{form,foot}=deskForm(n,'មិនប្រើ')
 const chips=el('div',undefined,'chips');chips.setAttribute('role','group');chips.ariaLabel='ហេតុផល'
 const [wrap,why]=area('ហេតុផល (អ្នកសរសេរនឹងឃើញ)',draftOf(f.id).reason||'',{rows:2,max:1000})
 for(const [label,text] of reasons){
  const b=btn(label,()=>{
   const now=why.value.trim(),bare=!now||reasons.some(r=>r[1]===now)
   why.value=now===text?'':bare?text:now.includes(text)?now:now+' '+text
   why.oninput()
  },'chip');b.dataset.text=text;chips.append(b)
 }
 form.append(el('p','ហេតុអ្វីមិនប្រើ?','ask'),chips,wrap)
 const done=foot('រក្សាទុកការសម្រេច')
 const check=()=>{const now=why.value.trim();done.disabled=!now;for(const b of chips.children)on(b,now.includes(b.dataset.text))}
 why.oninput=()=>{grow(why);keepDraft(f.id,{reason:why.value});check()}
 form.onsubmit=e=>{e.preventDefault();if(!done.disabled)act(n,{status:'declined',reason:why.value.trim()})}
 check();return form
}
function sameForm(n){
 const f=n.items[0],{form}=deskForm(n,'ស្ទួន'),list=el('div',undefined,'targets'),status=el('p','កំពុងរកមតិផ្សេងលើខនេះ…','mini')
 status.setAttribute('role','status')
 form.append(el('p','ស្ទួននឹងមតិណា?','ask'),list,status,btn('បោះបង់',()=>openForm(n),'quiet'))
 const add=others=>{
  const known=new Set([...n.items.map(x=>x.id),...[...list.children].map(b=>b.dataset.id)])
  for(const x of others){
   if(known.has(x.id)||x.kind==='ok'||x.book!==f.book||x.ref!==f.ref||/^(duplicate|withdrawn)$/.test(x.status))continue
   const b=btn('',()=>act(n,{status:'duplicate',duplicateOf:x.id}),'target')
   b.dataset.id=x.id;b.append(...briefly(x))
   list.append(b)
  }
 }
 add(n.place.others())
 // The queue shows one status. The chapter knows the decided ones too.
 const settle=text=>{status.textContent=text}
 const none=()=>settle(list.childElementCount?'':'គ្មានមតិផ្សេងលើខនេះដែលអាចភ្ជាប់បានទេ។')
 if(!n.place.filter)none()
 else loadChapter(f.book,Number(f.ref.split(':')[0]),true).then(data=>{add(data.all||[]);none()},e=>settle(tell(e)))
 return form
}

// ---- The queue -----------------------------------------------------------
const filterOf=query=>{
 const status=query.get('status'),book=query.get('book'),category=query.get('category')
 return {status:tabs[status]?status:'open',book:bookOf(book)?book:'',category:categories[category]?category:'',flagged:query.get('flagged')==='1'?'1':''}
}
const queueURL=({status,book,category,flagged})=>{
 const q=new URLSearchParams({...(status!=='open'?{status}:{}),...(book?{book}:{}),...(category?{category}:{}),...(flagged?{flagged}:{})}).toString()
 return '/queue'+(q?'?'+q:'')
}
const askQueue=({status,book,category,flagged},offset=0)=>account.call('/api/review/queue?'+new URLSearchParams({status,book,category,...(flagged?{flagged}:{}),offset}))
function byVerse(items,status){
 const verses=new Map()
 for(const f of items){const key=f.book+' '+f.ref;verses.has(key)?verses.get(key).push(f):verses.set(key,[f])}
 const oldest=list=>Math.min(...list.map(f=>f.created)),latest=list=>Math.max(...list.map(f=>f.decidedAt||f.updated))
 return [...verses.values()].sort(status==='open'
  ?(a,b)=>b.some(urgent)-a.some(urgent)||people(b)-people(a)||oldest(a)-oldest(b)
  :(a,b)=>latest(b)-latest(a))
}
function verseCard(items,filter){
 const [f]=items,card=el('section',undefined,'verseCard'),side=el('div',undefined,'verseSide'),stay=el('div'),lines=el('div',undefined,'lines')
 const fresh=items.filter(x=>!x.stale),reads=fresh[0]?.readsWell||0,current=f.current??f.km
 const h=el('h2');h.append(link(addr(f.book,f.ref),placeURL(f.book,f.ref),'cardPlace'));if(isFirst(f.book,f.ref))h.append(tag(firstLabel,'first'));card.setAttribute('aria-label',addr(f.book,f.ref));card.dataset.verse=f.book+' '+f.ref
 stay.append(h,marked(current,fresh.filter(ranged).map(x=>[x.start,x.end])))
 if(reads)stay.append(el('small',num(reads)+' នាក់អានទៅល្អ'))
 side.append(stay)
 const place={current,filter,others:()=>items}
 lines.append(...merge(items).sort(lineOrder).map(line=>lineView(line,place)))
 card.append(side,lines);return card
}

views.queue=(root,{query})=>gate(root,'បញ្ជីរង់ចាំ','អ្នកកែសម្រួល',user=>user?.approve,()=>{
 let filter=filterOf(query),turn=0
 const box=page(root,'បញ្ជីរង់ចាំ','សម្រេចលើមតិដែលអ្នកអានផ្ញើមក។ ពាក្យដែលអ្នកទទួលយក រង់ចាំបញ្ចូលក្នុងសំណៅបន្ទាប់។ អត្ថបទដែលគេអានថ្ងៃនេះមិនប្ដូរទេ។')
 box.classList.add('queue')
 const bar=el('nav',undefined,'tabs');bar.ariaLabel='ស្ថានភាព'
 const picks=el('div',undefined,'picks'),summary=el('p',undefined,'summary'),list=el('div',undefined,'verseCards'),end=el('div',undefined,'after')
 summary.setAttribute('role','status')
 const choose=(label,options,key)=>{
  const select=el('select');select.ariaLabel=label
  for(const [value,text] of options){const o=el('option',text);o.value=value;select.append(o)}
  select.onchange=()=>go({...filter,[key]:select.value});return select
 }
 const book=choose('កណ្ឌ',[['','គ្រប់កណ្ឌ'],...books.map(b=>[b.code,b.title])],'book')
 const category=choose('ប្រភេទ',[['','គ្រប់ប្រភេទ'],...Object.entries(categories).map(([k,c])=>[k,c.label])],'category')
 const firstOnly=btn(firstLabel,()=>go({...filter,flagged:filter.flagged?'':'1'}),'chip')
 const again=btn('ផ្ទុកឡើងវិញ',()=>load(),'quiet small','reload')
 const save=btn('ទាញយកការកែដែលបានទទួលយក',async()=>{
  save.disabled=true
  try{
   const data=await account.call('/api/review/export?book='+filter.book)
   if(!data.changes.length){toast('មិនទាន់មានការកែដែលបានទទួលយកទេ។');return}
   const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,1)],{type:'application/json'})),a=el('a')
   a.href=url;a.download='accepted-changes'+(filter.book?'-'+filter.book:'')+'-'+data.exported.slice(0,10)+'.json'
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
   toast('បានទាញយកការកែ '+num(data.changes.length)+'។')
  }catch(e){toast(tell(e))}finally{save.disabled=false}
 },'quiet small','download')
 const tools=el('div',undefined,'queueTools')
 picks.append(book,category);tools.append(picks,...(versesIn('all').length?[firstOnly]:[]),again,save)
 const keys=el('p',undefined,'keys')
 for(const [key,text] of [['J','បន្ទាប់'],['K','មុន'],['A','ទទួលយក'],['E','កែ'],['D','មិនប្រើ'],['U','មិនធ្វើវិញ']]){const item=el('span');item.append(el('kbd',key),text);keys.append(item)}
 const over=el('div',undefined,'overList');over.append(summary,keys)
 // Beside the responses, the verses no editor has reviewed yet.
 const onward=el('a',undefined,'resume firstCard'),words=el('span'),[left,count2]=counter(versesIn('all').length);onward.href='/first'
 words.append(left,el('b',firstsTitle));onward.append(words,icon('arrow'))
 const paintLeft=()=>{if(levelsKnown)count2(leftIn('all').length)};paintLeft();loadProgress().then(paintLeft,()=>{})
 box.append(bar,tools,over,list,end,onward)

 // Tabs share their counts, so they are known before a tab's list arrives.
 const countsNow=()=>(lists.get(queueURL(filter))||[...lists.values()].findLast(l=>l.filter.book===filter.book&&l.filter.category===filter.category&&l.filter.flagged===filter.flagged))?.counts
 function drawFilter(){
  const tally=countsNow()
  const focus=bar.contains(document.activeElement)
  bar.replaceChildren(...Object.entries(tabs).map(([status,label])=>{
   const a=el('a',label),n=tally?.[status]||0;a.href=queueURL({...filter,status})
   a.append(el('b',tally?num(n):'','count'))
   if(status===filter.status)a.setAttribute('aria-current','page')
   a.onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();go({...filter,status})}
   return a
  }))
  if(focus)bar.querySelector('[aria-current]').focus({preventScroll:true})
  book.value=filter.book;category.value=filter.category;on(firstOnly,filter.flagged)
 }
 function go(next){
  if(queueURL(next)===queueURL(filter))return
  keepScroll();history.pushState({},'',queueURL(next));filter=next;load()
 }
 // Counts change with each decision. The cards themselves stay in order.
 function count(){
  if(!box.isConnected){document.removeEventListener('deskchange',count);return}
  drawFilter()
  const lines=[...list.querySelectorAll('.line')],left=lines.filter(n=>!n.classList.contains('done')),shown=lists.get(queueURL(filter))
  if(!shown||list.hasAttribute('aria-busy'))return
  const items=left.flatMap(n=>n.items)
  summary.textContent=items.length?num(items.length)+' មតិ លើ '+num(new Set(items.map(f=>f.book+f.ref)).size)+' ខ'+(shown.more?' · សរុប '+num(shown.counts[filter.status]||0)+' មតិ':filter.book||filter.category||filter.flagged?' ក្នុងការត្រងនេះ':''):''
  end.replaceChildren()
  if(!shown.items.length)return
  if(!left.length)end.append(notice(filter.status==='open'&&!shown.more?'អ្នកបានសម្រេចលើមតិទាំងអស់ក្នុងបញ្ជីនេះហើយ។ អរគុណ!':'អស់មតិក្នុងបញ្ជីនេះហើយ។',btn(shown.more?'មើលមតិបន្ទាប់':'មើលបញ្ជីម្ដងទៀត',()=>load(),'primary')))
  else if(shown.more)end.append(btn('បង្ហាញមតិបន្ថែម',more,'moreItems','down'))
 }
 // Add the next page below without moving what is on screen.
 async function more(){
  const mine=turn,shown=lists.get(queueURL(filter)),b=end.querySelector('.moreItems')
  b.disabled=true;b.lastChild.textContent='កំពុងបើក…';b.setAttribute('aria-busy','true')
  try{
   await Promise.all(jobs.values())
   const known=new Set(shown.items.map(f=>f.id))
   // Decided responses have left this list on the server. Overlap a little:
   // if another editor decided some too, step back until the pages meet and
   // go on from there. drift remembers how many are gone.
   const open=shown.items.filter(f=>f.status===filter.status).length,from=()=>Math.max(0,open-(shown.drift||0)-30)
   const meets=()=>data.items.findLastIndex(f=>known.has(f.id))
   let offset=from(),data=await askQueue(filter,offset)
   if(offset&&meets()<0){
    while(offset&&meets()<0){offset=Math.max(0,offset-270);data=await askQueue(filter,offset)}
    shown.drift=open-(offset+meets()+1);offset=from();data=await askQueue(filter,offset)
   }
   if(mine!==turn||!box.isConnected)return
   const fresh=data.items.filter(f=>!known.has(f.id)),pane=box.parentNode,at=list.lastElementChild.dataset.verse,cardOf=verse=>list.querySelector('[data-verse="'+verse+'"]'),y=cardOf(at).getBoundingClientRect().top
   shown.items.push(...fresh);shown.more=data.more;shown.counts=data.counts
   for(const items of byVerse(fresh,filter.status)){
    const verse=items[0].book+' '+items[0].ref,card=cardOf(verse)
    card?card.replaceWith(verseCard(shown.items.filter(f=>f.book+' '+f.ref===verse),filter.status)):list.append(verseCard(items,filter.status))
   }
   pane.scrollTop+=cardOf(at).getBoundingClientRect().top-y
   count()
   const next=lineEls().find(n=>n.items.some(f=>fresh.includes(f))&&n.getBoundingClientRect().bottom>pane.getBoundingClientRect().top)
   next?.focus({preventScroll:true});if(next&&!byHand())reveal(next)
  }catch(e){
   if(mine!==turn||!box.isConnected)return
   toast(tell(e));count();end.querySelector('.moreItems')?.focus({preventScroll:true})
   if(e.status===401||e.status===403)account.refresh()
  }
 }
 function draw(){
  const {items}=lists.get(queueURL(filter))
  list.removeAttribute('aria-busy')
  if(items.length)list.replaceChildren(...byVerse(items,filter.status).map(v=>verseCard(v,filter.status)))
  else{
   const narrowed=filter.book||filter.category||filter.flagged
   list.replaceChildren(narrowed?notice('គ្មានមតិណាត្រូវនឹងការត្រងនេះទេ។',btn('បង្ហាញទាំងអស់',()=>go({status:filter.status,book:'',category:'',flagged:''}),'primary'))
    :filter.status==='open'?notice(['គ្មានមតិរង់ចាំទេ។','ពេលអ្នកអានផ្ញើមតិថ្មី វានឹងបង្ហាញនៅទីនេះ។ រវាងនោះ អ្នកអាចអានមួយជំពូក ហើយចុះឈ្មោះថាបានពិនិត្យ។'],link('បន្តអាន',placeURL(...(lastPlace()||['JHN','1:1'])),'primary'))
    :notice('មិនទាន់មានមតិក្នុងផ្នែកនេះទេ។',btn('មើលមតិដែលកំពុងរង់ចាំ',()=>go({...filter,status:'open'}),'primary')))
  }
  count()
 }
 async function load(cached){
  const mine=++turn,wanted=filter,key=queueURL(wanted)
  again.classList.remove('news');again.lastChild.textContent='ផ្ទុកឡើងវិញ'
  drawFilter()
  if(cached&&lists.has(key))draw()
  else{
   list.setAttribute('aria-busy','true');summary.textContent='';end.replaceChildren()
   list.replaceChildren(waitCards(4,'cardsWait'));box.parentNode.scrollTop=0
  }
  // Let decisions still on their way arrive first, so the answer has them.
  await Promise.all(jobs.values())
  try{
   const data=await askQueue(wanted)
   if(mine!==turn||!box.isConnected)return
   if(cached&&lists.has(key)){
    // Coming back keeps the list as it was left. Offer what is new.
    // With more pages to come, unseen responses are not yet news.
    const shown=lists.get(key),known=new Set(shown.items.map(f=>f.id)),news=shown.more?0:data.items.filter(f=>!known.has(f.id)).length
    shown.counts=data.counts;count()
    if(news){again.classList.add('news');again.lastChild.textContent='មានមតិថ្មី '+num(news)}
    return
   }
   // Later lookups take the newest list with the same filter.
   lists.delete(key);lists.set(key,{...data,filter:wanted});draw()
  }catch(e){
   if(mine!==turn||!box.isConnected||(cached&&lists.has(key)))return
   if(e.status===401||e.status===403){account.refresh()}
   const t=notice(tell(e),btn('ព្យាយាមម្ដងទៀត',()=>load(),'primary'));t.setAttribute('role','alert')
   list.removeAttribute('aria-busy');list.replaceChildren(t)
  }
 }
 document.addEventListener('deskchange',count)
 load(true)
})

document.addEventListener('keydown',e=>{
 if(mounted!=='queue'||e.altKey||e.ctrlKey||e.metaKey||e.defaultPrevented||document.querySelector('dialog[open]')||/^(TEXTAREA|INPUT|SELECT)$/.test(e.target.tagName))return
 // A Khmer keyboard layout reports Khmer letters. Go by the key itself then.
 const key=/^[a-z]$/i.test(e.key)?e.key.toLowerCase():/^Key([A-Z])$/.exec(e.code)?.[1].toLowerCase()||e.key
 const step={j:1,k:-1,ArrowDown:1,ArrowUp:-1}[key],lines=lineEls(),n=e.target.closest?.('.line')
 if(step){
  if(!lines.length)return
  e.preventDefault()
  const pane=scrollerNow().getBoundingClientRect()
  // Start from what is on screen when nothing is chosen yet.
  const at=n?lines.indexOf(n)+step:Math.max(0,lines.findIndex(x=>x.getBoundingClientRect().bottom>pane.top+40))
  const to=lines[Math.max(0,Math.min(lines.length-1,at))]
  to.focus({preventScroll:true});reveal(to);return
 }
 // Holding a key must not run through the list.
 if(e.repeat)return
 if(key==='u'){e.preventDefault();undo();return}
 const f=n?.items[0]
 if(!'aed'.includes(key)||key.length>1||!f||f.status!=='open')return
 e.preventDefault()
 if(key==='d')modes.get(f.id)!=='no'&&openForm(n,'no')
 else if(f.mine)toast(messages.own)
 else if(key==='a'&&!(f.stale&&f.proposal))act(n,{status:'accepted'})
 else if(modes.get(f.id)!=='edit')openForm(n,'edit')
})

// ---- On an open verse ----------------------------------------------------
const checks={
 khmer:['ពិនិត្យភាសាខ្មែរ','ពាក្យខ្មែរត្រឹមត្រូវ ហើយអានទៅធម្មជាតិ។'],
 source:['ពិនិត្យអត្ថបទដើម','ន័យត្រូវនឹងភាសាហេព្រើរ ឬក្រិក។'],
}
const signing=new Map()
// The chapter does not say who decided. Fill that in from the lists, once.
const asked=new WeakSet()
async function fillDecisions(all,f){
 const items=all.filter(x=>x.ref===f.ref&&x.kind!=='ok'&&x.status!=='open'&&x.decidedBy===undefined&&!asked.has(x))
 if(!items.length)return
 for(const x of items)asked.add(x)
 try{
  const found=await lookup(items.map(x=>x.id),f.book,[...new Set(items.map(x=>x.status))])
  for(const x of found)if(!jobs.has(x.id))put(x.id,stateOf(x))
  repaint(found.map(x=>x.id))
 }catch{for(const x of items)asked.delete(x)}
}
function signoffs(box,v,context){
 const names=new Map((context.all||[]).map(f=>[f.author.id,f.author.name]))
 const draw=focus=>{
  const signed=context.signoffs.filter(s=>s.ref===v.ref),who=new Set(signed.map(s=>s.by)),both=Object.keys(checks).every(role=>signed.some(s=>s.role===role))
  const whole=both&&who.size>1
  box.replaceChildren(el('h3','ការពិនិត្យរបស់អ្នកកែសម្រួល'))
  for(const [role,[title,text]] of Object.entries(checks)){
   const row=el('div',undefined,'check'),words=el('div'),list=signed.filter(s=>s.role===role),mine=list.some(s=>s.mine)
   words.append(el('b',title),el('p',text))
   const by=list.map(s=>s.mine?'អ្នក':names.get(s.by)||'អ្នកកែសម្រួល '+s.by.slice(0,4)).join(' · ')
   words.append(el('small',by?'បានពិនិត្យ៖ '+by:'មិនទាន់មានអ្នកពិនិត្យ'))
   const b=on(btn(mine?'បានពិនិត្យ':'ចុះឈ្មោះ',()=>sign(role,!mine),'small sign',mine?'check':'pencil'),mine)
   b.dataset.role=role;b.ariaLabel=title+' · '+(mine?'អ្នកបានចុះឈ្មោះ។ ចុចដើម្បីដកវិញ':'ចុះឈ្មោះថាអ្នកបានពិនិត្យ')
   row.append(words,b);box.append(row)
  }
  const missing=Object.entries(checks).filter(([role])=>!signed.some(s=>s.role===role)).map(([,c])=>'«'+c[0]+'»')
  const state=el('p',whole?'ខនេះបានពិនិត្យទាំងពីរផ្នែកហើយ។':both?'មនុស្សម្នាក់បានពិនិត្យទាំងពីរផ្នែក។ ត្រូវការអ្នកកែសម្រួលម្នាក់ទៀត។':'នៅខ្វះ '+missing.join(' និង ')+'។','checkState'+(whole?' good':''))
  state.setAttribute('role','status');if(whole)state.prepend(icon('check'))
  box.append(state,el('p','ការពិនិត្យទាំងពីរផ្នែក ត្រូវមានមនុស្សពីរនាក់ផ្សេងគ្នាចុះឈ្មោះ។ បើពាក្យក្នុងខប្ដូរ ត្រូវពិនិត្យឡើងវិញ។','mini'))
  if(focus)box.querySelector('[data-role='+focus+']').focus({preventScroll:true})
 }
 const {book}=context
 function set(role,value){
  const list=context.signoffs,at=list.findIndex(s=>s.ref===v.ref&&s.role===role&&s.mine)
  if(value&&at<0)list.push({ref:v.ref,role,by:account.user.id.slice(0,8),mine:true})
  if(!value&&at>=0)list.splice(at,1)
 }
 function sign(role,value){
  const key=book+v.ref+role,turn=(signing.get(key)?.turn||0)+1
  set(role,value);draw(role)
  const job=(signing.get(key)?.job||Promise.resolve()).then(()=>account.call('/api/review/signoff',{book,ref:v.ref,hash:v.hash,role,on:value})).then(()=>loadProgress(true).then(()=>{},()=>{}),e=>{
   if(signing.get(key).turn!==turn)return
   set(role,!value);if(box.isConnected)draw()
   if(e.status===409)context.reload().catch(()=>{})
   if(e.status===401||e.code==='editor')account.refresh()
   toast(addr(book,v.ref)+' · '+(e.status===409?'ពាក្យក្នុងខនេះទើបតែបានកែ។ សូមពិនិត្យពាក្យថ្មី។':tell(e)))
  })
  signing.set(key,{turn,job})
 }
 draw()
}
verseExtras.push((container,v,context)=>{
 if(!account.user?.approve||!context.all||!context.signoffs)return
 const all=context.all.filter(f=>f.ref===v.ref),others=all.filter(f=>f.kind!=='ok'&&!f.mine),reads=people(all.filter(f=>f.kind==='ok'))
 const box=el('section',undefined,'deskHere'),h=el('h3','មតិពីអ្នកពិនិត្យផ្សេង')
 box.append(h)
 if(reads)box.append(el('p',num(reads)+' នាក់អានទៅល្អ','mini'))
 if(others.length){
  const lines=el('div',undefined,'lines'),place={current:v.km,others:()=>all}
  lines.append(...merge(others).sort((a,b)=>(b[0].status==='open')-(a[0].status==='open')||lineOrder(a,b)).map(items=>lineView(items,place)))
  box.append(lines)
 }else box.append(el('p','មិនទាន់មានអ្នកផ្សេងរាយការណ៍បញ្ហា ឬស្នើពាក្យលើខនេះទេ។','mini'))
 const sign=el('section',undefined,'signoffs');signoffs(sign,v,context)
 container.append(box,sign)
 fillDecisions(context.all,{book:context.book,ref:v.ref})
})

// ---- People --------------------------------------------------------------
const pageSize=50
const roleNames={user:'អ្នកប្រើ',editor:'អ្នកកែសម្រួល'}
const roleOf=u=>u.role==='superadmin'?'superadmin':u.role==='editor'?'editor':'user'
const refused=e=>e.code==='owner'?'គណនីម្ចាស់គេហទំព័រមិនអាចប្ដូរតួនាទី ឬផ្អាកបានទេ។':e.status===403?'មិនអាចធ្វើការប្ដូរនេះបានទេ។ គណនីរបស់អ្នកប្រហែលជាគ្មានសិទ្ធិទៀត។':tell(e)
const personJobs=new Map()
views.people=root=>gate(root,'អ្នកប្រើ','អ្នកគ្រប់គ្រង',user=>user?.admin,()=>{
 let offset=0,field='email',turn=0,timer
 const box=page(root,'អ្នកប្រើ','អ្នកកែសម្រួលអាចសម្រេចលើមតិ និងចុះឈ្មោះថាបានពិនិត្យខ។ អ្នកប្រើអាចអាន និងផ្ញើមតិ។')
 box.classList.add('peoplePage')
 box.append(el('p','អ៊ីមែលជារឿងឯកជន។ មានតែអ្នកទេដែលឃើញនៅទំព័រនេះ។ អ្នកកែសម្រួល និងអ្នកពិនិត្យមិនឃើញទេ។','notice'))
 const search=el('div',undefined,'find'),input=el('input'),fields=el('div',undefined,'segments'),list=el('div',undefined,'peopleList'),pager=el('div',undefined,'pager'),total=el('p',undefined,'summary')
 input.type='search';input.autocapitalize='none';input.spellcheck=false;input.autocomplete='off';input.enterKeyHint='search';input.maxLength=120
 fields.setAttribute('role','group');fields.ariaLabel='ស្វែងរកតាម';total.setAttribute('role','status')
 const paintField=()=>{for(const b of fields.children)on(b,b.dataset.field===field);input.placeholder=input.ariaLabel=field==='email'?'ស្វែងរកតាមអ៊ីមែល':'ស្វែងរកតាមឈ្មោះ'}
 for(const [key,label] of [['email','អ៊ីមែល'],['name','ឈ្មោះ']]){const b=btn(label,()=>{if(field===key)return;field=key;paintField();if(input.value.trim())fetchPage(0)});b.dataset.field=key;fields.append(b)}
 paintField()
 input.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>fetchPage(0),260)}
 input.onkeydown=e=>{if(e.key==='Enter'){clearTimeout(timer);fetchPage(0)}}
 search.append(input,fields);box.append(search,total,list,pager)

 async function fetchPage(to){
  const mine=++turn,text=input.value.trim()
  if(!list.childElementCount||list.querySelector('.trouble'))list.replaceChildren(waitCards(5,'peopleWait'))
  list.setAttribute('aria-busy','true')
  const query=new URLSearchParams({limit:pageSize,offset:to,sortBy:'createdAt',sortDirection:'desc',...(text?{searchValue:text,searchField:field,searchOperator:'contains'}:{})})
  try{
   await Promise.all(personJobs.values())
   const data=await account.call('/api/auth/admin/list-users?'+query)
   if(mine!==turn||!box.isConnected)return
   const moved=to!==offset;offset=to
   total.textContent=data.total?num(data.total)+' នាក់':''
   list.replaceChildren(...data.users.map(personRow))
   if(!data.users.length)list.append(notice(text?'រកមិនឃើញអ្នកប្រើតាមពាក្យនេះទេ។':'មិនទាន់មានអ្នកប្រើទេ។',...(text?[btn('សម្អាតការស្វែងរក',()=>{input.value='';fetchPage(0);input.focus()},'primary')]:[])))
   pager.replaceChildren()
   if(data.total>pageSize){
    const prev=btn('',()=>fetchPage(offset-pageSize),'square','left'),next=btn('',()=>fetchPage(offset+pageSize),'square','right')
    prev.ariaLabel='ទំព័រមុន';next.ariaLabel='ទំព័របន្ទាប់';prev.disabled=!offset;next.disabled=offset+pageSize>=data.total
    pager.append(prev,el('span',num(offset+1)+'–'+num(Math.min(offset+pageSize,data.total))+' ក្នុង '+num(data.total)),next)
   }
   if(moved){box.parentNode.scrollTop=0;total.tabIndex=-1;total.focus({preventScroll:true})}
  }catch(e){
   if(mine!==turn||!box.isConnected)return
   if(e.status===401||e.status===403)account.refresh()
   const t=notice(e.status===403?refused(e):tell(e),btn('ព្យាយាមម្ដងទៀត',()=>fetchPage(to),'primary'));t.setAttribute('role','alert')
   total.textContent='';pager.replaceChildren();list.replaceChildren(t)
  }finally{if(mine===turn)list.removeAttribute('aria-busy')}
 }
 fetchPage(0)
})
function personRow(u){
 const row=el('section',undefined,'person'),me=u.id===account.user?.id
 let armed=0,timer,known={role:roleOf(u),banned:!!u.banned}
 const draw=focus=>{
  const role=roleOf(u),words=el('div',undefined,'personWords'),name=el('b',u.name||'មិនទាន់ដាក់ឈ្មោះ',u.name?'':'noName'),title=el('div',undefined,'personName')
  title.append(name);if(me)title.append(tag('អ្នក','plain'));if(u.banned)title.append(tag('បានផ្អាក','plain'))
  words.append(title,el('span',u.email,'email'),el('small','ចូលរួមតាំងពី '+day(u.createdAt)))
  row.ariaLabel=u.name||u.email;row.classList.toggle('out',!!u.banned)
  row.replaceChildren(words)
  if(role==='superadmin'){row.append(tag('អ្នកគ្រប់គ្រង'));return}
  const tools=el('div',undefined,'personTools'),pick=el('div',undefined,'segments');pick.setAttribute('role','group');pick.ariaLabel='តួនាទី'
  for(const [key,label] of Object.entries(roleNames)){const b=on(btn(label,()=>{if(roleOf(u)!==key)change({role:key},key)}),role===key);b.dataset.key=key;b.disabled=!!u.banned;pick.append(b)}
  const stop=u.banned?btn('ឲ្យប្រើវិញ',()=>change({banned:false},'stop'),'quiet small stop')
   :btn(armed?'ចុចម្ដងទៀត':'ផ្អាក',()=>{
    const now=performance.now()
    if(!armed){armed=now;draw('stop');timer=setTimeout(()=>{armed=0;draw(row.contains(document.activeElement)&&document.activeElement.dataset.key)},5000);return}
    // A double tap is one tap, not two.
    if(now-armed<450)return
    clearTimeout(timer);armed=0;change({banned:true},'stop')
   },'quiet small stop'+(armed?' sure':''))
  stop.dataset.key='stop';stop.ariaLabel=(u.banned?'ឲ្យប្រើវិញ':armed?'ចុចម្ដងទៀត ដើម្បីផ្អាក':'ផ្អាក')+' · '+(u.name||u.email)
  tools.append(pick,stop);row.append(tools)
  if(armed){const p=el('p','គេនឹងត្រូវចេញពីគណនីភ្លាម ហើយមិនអាចចូលប្រើបានទេ។ មតិដែលគេបានផ្ញើនៅដដែល។','sureText');p.setAttribute('role','status');row.append(p)}
  if(focus)row.querySelector('[data-key="'+focus+'"]')?.focus({preventScroll:true})
 }
 function change(next,focus,undoing){
  const before=Object.fromEntries(Object.keys(next).map(k=>[k,k==='role'?roleOf(u):!!u.banned]))
  const turn=u.turn=(u.turn||0)+1
  Object.assign(u,next);draw(focus)
  const text=next.role?(u.name||u.email)+' · '+roleNames[next.role]:next.banned?'បានផ្អាកគណនីនេះ។':'គណនីនេះអាចប្រើវិញបានហើយ។'
  toast(undoing?'បានដាក់មកវិញ។':text,undoing?{}:{label:'មិនធ្វើវិញ',action:()=>change(before,focus,true)})
  const send=()=>next.role?account.call('/api/auth/admin/set-role',{userId:u.id,role:next.role}):account.call('/api/auth/admin/'+(next.banned?'ban-user':'unban-user'),{userId:u.id})
  const job=(personJobs.get(u.id)||Promise.resolve()).then(send).then(()=>{Object.assign(known,next);progressAt=0},e=>{
   if(u.turn===turn){Object.assign(u,known);draw()}
   toast((u.name||u.email)+' · '+refused(e))
   if(e.status===401||(e.status===403&&e.code!=='owner'))account.refresh()
  }).finally(()=>{if(personJobs.get(u.id)===job)personJobs.delete(u.id)})
  personJobs.set(u.id,job)
 }
 draw();return row
}

// ---- When the person changes ---------------------------------------------
let seat
account.onchange(user=>{
 const now=user?user.id+' '+user.role:''
 if(seat!==undefined&&seat!==now){
  lists.clear();undos.length=0;says.clear();modes.clear();opened.clear()
  if(mounted==='queue'||mounted==='people'){const root=$('app');root.replaceChildren();views[mounted](root,parse())}
 }
 seat=now
})
