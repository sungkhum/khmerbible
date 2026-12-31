// Sign-in shared by the reader, the landing page and the review site. Each
// page calls its own address, so one cookie on the parent domain covers all
// three and no page needs to reach another origin.
const account=(()=>{
 const listeners=new Set(),offline=location.protocol==='file:'
 let state={accounts:false,user:null,sites:{},providers:[],turnstile:''}
 const make=(tag,t,cls)=>{const x=document.createElement(tag);if(t!==undefined)x.textContent=t;if(cls)x.className=cls;return x}
 const messages={
  offline:'មិនអាចភ្ជាប់បានទេ។ សូមពិនិត្យអ៊ីនធឺណិត រួចព្យាយាមម្ដងទៀត។',
  down:'សេវាមិនទាន់ឆ្លើយតបទេ។ សូមព្យាយាមម្ដងទៀតបន្តិចក្រោយ។',
  slow:'សូមរង់ចាំបន្តិច រួចព្យាយាមម្ដងទៀត។',
  code:'លេខកូដមិនត្រឹមត្រូវ ឬហួសពេលហើយ។',
  attempts:'ព្យាយាមច្រើនដងពេក។ សូមស្នើលេខកូដថ្មី។',
  challenge:'មិនអាចបញ្ជាក់បានទេ។ សូមព្យាយាមម្ដងទៀត។',
  email:'សូមពិនិត្យអាសយដ្ឋានអ៊ីមែល។',
  fresh:'ដើម្បីលុបគណនី សូមចេញ រួចចូលប្រើម្ដងទៀតជាមុនសិន។',
  behind:'ចំណាំ ឬខខ្លះមិនទាន់មានក្នុងគណនីទេ។ ចុចម្ដងទៀត ដើម្បីលុបចោល។',
  failed:'មានបញ្ហាមួយ។ សូមព្យាយាមម្ដងទៀត។',
 }
 // One JSON call to this site. A body makes it a POST.
 async function call(path,body,headers){
  let response
  try{
   response=await fetch(path,body===undefined?{credentials:'same-origin'}
    :{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})
  }catch{throw Object.assign(Error('offline'),{status:0,code:'offline'})}
  const data=await response.json().catch(()=>null)
  if(!response.ok)throw Object.assign(Error(data?.error||data?.code||'failed'),{status:response.status,code:data?.error||data?.code||'failed'})
  return data
 }
 // Blame the connection only when the device itself says it has none.
 const explain=e=>e.say?e.say:e.status===429?messages.slow
  :!e.status&&navigator.onLine===false?messages.offline:e.code==='offline'||e.status>=500?messages.down
  :/FRESH|SESSION/i.test(e.code)?messages.fresh:/ATTEMPTS/i.test(e.code)?messages.attempts:/OTP|EXPIRED/i.test(e.code)?messages.code
  :/CAPTCHA|RESPONSE|VERIFICATION/i.test(e.code)?messages.challenge:/EMAIL/i.test(e.code)?messages.email
  :messages.failed
 let known=false,ended=0
 async function refresh(){
  if(offline)return null
  const turn=ended
  try{const next=await call('/api/me');if(turn===ended)became(next)}catch{}
  return state.user
 }
 function became(next){
  const before=JSON.stringify(state.user)
  state={...state,...next}
  const changed=!known||before!==JSON.stringify(state.user)
  known=true
  if(changed)for(const fn of listeners)fn(state.user)
 }
 // An answer still on its way was given before this and no longer counts.
 const signedOut=()=>{ended++;became({user:null})}
 // Wait for the page to settle so asking who is signed in never delays reading.
 let started=false
 const ready=new Promise(done=>{
  const start=()=>{started=true;refresh().then(done)}
  if(document.readyState==='complete')setTimeout(start,0)
  else addEventListener('load',()=>setTimeout(start,0),{once:true})
 })
 // Another tab may have signed in or out, or the first try had no network.
 const check=()=>{if(started&&!document.hidden)refresh()}
 addEventListener('pageshow',e=>{if(e.persisted)check()})
 document.addEventListener('visibilitychange',check)
 addEventListener('online',check)

 // The challenge script is fetched only when someone opens sign-in.
 let widget,token='',waiting,loading,broken=false
 function challenge(box){
  token=''
  if(window.turnstile){draw(box);return}
  loading??=new Promise((done,fail)=>{
   const script=make('script')
   script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
   script.async=true;script.onload=done;script.onerror=()=>{loading=undefined;script.remove();fail();settleProof(null)}
   document.head.append(script)
  })
  loading.then(()=>{if(box.isConnected)draw(box)},()=>{})
 }
 function draw(box){
  try{if(broken&&widget!==undefined)turnstile.remove(widget)}catch{}
  broken=false;box.replaceChildren()
  widget=turnstile.render(box,{sitekey:state.turnstile,size:'flexible',theme:document.documentElement.classList.contains('dark')?'dark':'light',
   callback:t=>{broken=false;if(!settleProof(t))token=t},
   'expired-callback':()=>{token=''},'error-callback':()=>{token='';broken=true;return true}})
 }
 // A token works once. Hand it to the request that waits for it, or keep it.
 const refusal=()=>Object.assign(Error('challenge'),{code:'CAPTCHA'})
 function settleProof(t){
  if(!waiting)return false
  const {done,fail}=waiting
  waiting=undefined
  t?done(t):fail(refusal())
  return true
 }
 function proof(box){
  if(token){const t=token;token='';return Promise.resolve(t)}
  // The script or the challenge may have failed to load. Start it again.
  if(window.turnstile?broken:!loading)challenge(box)
  return new Promise((done,fail)=>{
   const mine=waiting={done,fail}
   setTimeout(()=>{if(waiting===mine){waiting=undefined;broken=true;fail(refusal())}},20000)
  })
 }
 // With no connection the frame stays blank for good, so the next try draws it.
 const again=()=>{try{token='';if(navigator.onLine===false)broken=true;else if(widget!==undefined)turnstile.reset(widget)}catch{}}

 let dialog,settle,pointed=false,ticking
 // Movement is for a tap. A key press opens and closes at once.
 const motion=yes=>{pointed=yes;dialog?.classList.toggle('moves',yes)}
 addEventListener('pointerdown',()=>motion(true),true)
 addEventListener('keydown',e=>{if(['Enter',' ','Escape'].includes(e.key))motion(false)},true)
 // A phone keyboard covers the page without resizing it. Lift the sheet.
 function lift(){
  const view=window.visualViewport
  if(!dialog?.open||!view)return
  const covered=view.scale<1.05?document.documentElement.clientHeight-view.height:0
  dialog.style.setProperty('--keyboard',covered>120?Math.round(covered)+'px':'0px')
  if(covered>120&&document.activeElement?.matches('.account input'))document.activeElement.scrollIntoView({block:'nearest'})
 }
 window.visualViewport?.addEventListener('resize',lift)
 // Pull a phone's sheet down to close it. A flick or a long pull closes it,
 // and pulling back up cancels.
 function draggable(head){
  let id,from,start,shift,speed,last
  head.addEventListener('pointerdown',e=>{
   if(!matchMedia('(max-width:600px)').matches||e.button||id!==undefined||e.target.closest('button'))return
   // Catch it where it is, even while it is still rising.
   start=shift=new DOMMatrixReadOnly(getComputedStyle(dialog).transform).m42
   id=e.pointerId;from=e.clientY;speed=0;last=[from,performance.now()]
   head.setPointerCapture(id);dialog.classList.add('dragging')
   dialog.style.transform='translateY('+shift+'px)'
  })
  head.addEventListener('pointermove',e=>{
   if(e.pointerId!==id)return
   const now=performance.now()
   if(e.clientY!==last[0]){speed=(e.clientY-last[0])/Math.max(now-last[1],8);last=[e.clientY,now]}
   shift=start+e.clientY-from
   dialog.style.transform='translateY('+(shift<0?shift*.12:shift)+'px)'
  })
  const finish=e=>{
   if(e.pointerId!==id)return
   id=undefined
   // A finger that rested before lifting has no speed.
   if(performance.now()-last[1]>50)speed=0
   const gone=e.type!=='pointercancel'&&speed>-.11&&(shift>dialog.offsetHeight*.4||speed>.5)
   dialog.classList.remove('dragging')
   // Without movement it fades from where the finger left it.
   if(gone&&matchMedia('(prefers-reduced-motion:reduce)').matches){dialog.close();return}
   if(gone){
    dialog.style.transitionDuration=Math.round(Math.max(120,Math.min(240,(dialog.offsetHeight-shift)/Math.max(speed,.5))))+'ms'
    dialog.close()
   }
   dialog.style.transform=''
  }
  head.addEventListener('pointerup',finish);head.addEventListener('pointercancel',finish)
 }
 let hold=0
 function frame(title){
  clearInterval(ticking)
  if(!dialog){
   dialog=make('dialog',undefined,'account')
   dialog.setAttribute('aria-labelledby','accountTitle')
   // A drag that starts in a field and ends outside is not a dismissal.
   let outside=false
   dialog.addEventListener('pointerdown',e=>{outside=e.target===dialog})
   dialog.addEventListener('click',e=>{if(outside&&e.target===dialog)dialog.close();outside=false})
   dialog.addEventListener('close',()=>{
    if(dialog.open)return
    clearInterval(ticking);waiting=undefined
    const done=settle;settle=undefined;done?.(state.user)
    // Empty it once it is out of sight.
    setTimeout(()=>{if(!dialog.open){widget=undefined;dialog.replaceChildren();dialog.style.transform=dialog.style.transitionDuration=''}},300)
   })
   document.body.append(dialog)
  }
  dialog.classList.toggle('moves',pointed)
  const head=make('div',undefined,'accountHead'),h=make('h2',title),close=make('button',undefined,'accountClose')
  h.id='accountTitle';h.tabIndex=-1;close.type='button';close.ariaLabel='បិទ';close.append(icon('x'));close.onclick=()=>dialog.close()
  head.append(h,close);draggable(head)
  const body=make('div',undefined,'accountBody')
  widget=undefined
  // A later step keeps the height of the tallest one before it.
  hold=dialog.open?Math.max(hold,dialog.offsetHeight,dialog.scrollHeight):0
  dialog.style.setProperty('--hold',hold+'px')
  dialog.style.transform=dialog.style.transitionDuration=''
  dialog.replaceChildren(head,body)
  if(!dialog.open){dialog.style.removeProperty('--keyboard');dialog.showModal()}
  dialog.scrollTop=0
  return body
 }
 // On a phone, let people read first. The keyboard comes when they tap a field.
 const focusFirst=field=>{(matchMedia('(pointer:coarse)').matches?dialog.querySelector('h2'):field).focus({preventScroll:true})}
 let serial=0
 function status(input){
  const line=make('p',undefined,'accountStatus')
  line.setAttribute('role','status');line.id='accountStatus'+ ++serial
  input?.setAttribute('aria-describedby',line.id)
  const say=(text,bad)=>{
   line.replaceChildren(...(text&&bad?[icon('info')]:[]),make('span',text||''))
   line.classList.toggle('bad',!!bad)
   line.parentNode?.classList.toggle('told',!!text)
   if(input)bad?input.setAttribute('aria-invalid','true'):input.removeAttribute('aria-invalid')
  }
  say('')
  return {line,say}
 }
 // A question with an answer on each button. work may throw, and the message
 // then appears here. Resolves once an answer has been carried out.
 function choose(title,lead,choices){
  const body=frame(title),form=make('form'),{line,say}=status()
  body.append(make('p',lead,'accountLead'));form.append(line)
  form.onsubmit=e=>e.preventDefault()
  const answer=new Promise(done=>{
   for(const [label,work,cls='provider'] of choices){
    const b=action(label,cls)
    b.type='button';b.onclick=async()=>{if(await busy(form,say,async()=>{await work();return true})){done(true);if(form.isConnected)dialog.close()}}
    form.append(b)
   }
  })
  body.append(form);dialog.querySelector('h2').focus({preventScroll:true})
  return answer
 }
 async function ask(...question){
  if(dialog?.open)await new Promise(done=>dialog.addEventListener('close',done,{once:true}))
  return choose(...question)
 }
 const field=(label,input)=>{const wrap=make('label',undefined,'accountField');wrap.append(make('span',label),input);return wrap}
 const action=(label,cls='primary')=>{const b=make('button',label,cls);b.type='submit';return b}
 // Hold the form while one request is in flight. The field keeps its focus,
 // so a phone keyboard stays where it is.
 async function busy(form,say,work,progress=''){
  if(form.getAttribute('aria-busy'))return
  const buttons=[...form.querySelectorAll('button')],inputs=[...form.querySelectorAll('input')]
  for(const b of buttons)b.disabled=true
  for(const i of inputs)i.readOnly=true
  form.setAttribute('aria-busy','true');say(progress)
  try{const done=await work();say('');return done}catch(e){say(explain(e),true)}
  finally{for(const b of buttons)b.disabled=false;for(const i of inputs)i.readOnly=false;form.removeAttribute('aria-busy')}
 }
 const sendCode=async (email,box)=>call('/api/auth/email-otp/send-verification-otp',{email,type:'sign-in'},{'x-captcha-response':await proof(box)})

 function askEmail(reason,address=''){
  const body=frame('ចូលប្រើ')
  body.append(make('p',reason||'រក្សាទុកខគម្ពីរ និងចំណាំរបស់អ្នកនៅគ្រប់ឧបករណ៍ ហើយចូលរួមពិនិត្យសេចក្ដីបកប្រែ។','accountLead'))
  const form=make('form'),email=make('input'),box=make('div',undefined,'accountChallenge')
  email.type='email';email.name='email';email.required=true;email.autocomplete='email';email.inputMode='email'
  email.autocapitalize='none';email.spellcheck=false;email.enterKeyHint='send';email.placeholder='name@example.com';email.value=address
  const {line,say}=status(email)
  for(const name of state.providers){
   const b=make('button','បន្តជាមួយ '+name[0].toUpperCase()+name.slice(1),'provider')
   b.type='button'
   b.onclick=async()=>{
    b.disabled=true
    try{const {url}=await call('/api/auth/sign-in/social',{provider:name,callbackURL:location.href});location.href=url}
    catch(e){b.disabled=false;say(explain(e),true)}
   }
   body.append(b)
  }
  if(state.providers.length)body.append(make('p','ឬប្រើអ៊ីមែល','accountOr'))
  form.noValidate=true
  // A message takes the place of the hint, so nothing below it moves.
  const told=make('div',undefined,'accountTold');told.append(make('p',state.limited?'ការចុះឈ្មោះតាមអ៊ីមែលកំពុងបើកជាបណ្ដើរៗ។ បើលេខកូដមិនមកដល់ទេ សូមព្យាយាមម្ដងទៀតនៅពេលក្រោយ។':'យើងនឹងផ្ញើលេខកូដ ៦ ខ្ទង់ទៅអ៊ីមែលនេះ។ មិនចាំបាច់មានពាក្យសម្ងាត់ទេ។','accountHint'),line)
  form.append(field('អ៊ីមែល',email),told,box,action('ផ្ញើលេខកូដ'))
  body.append(form,make('p','ពេលចូលប្រើ អ្នកយល់ព្រមឲ្យយើងរក្សាទុកអ៊ីមែល ខដែលបានរក្សាទុក ចំណាំ និងមតិរបស់អ្នក។ ពាក្យដែលអ្នកស្នើសម្រាប់អត្ថបទអាចត្រូវបានប្រើក្រោមអាជ្ញាបណ្ណ CC BY-SA 4.0។','accountTerms'))
  challenge(box)
  email.oninput=()=>{if(email.hasAttribute('aria-invalid'))say('')}
  form.onsubmit=async e=>{
   e.preventDefault()
   const value=email.value.trim()
   if(!/^\S+@\S+\.\S+$/.test(value)){say(messages.email,true);email.focus();return}
   const sent=await busy(form,say,()=>sendCode(value,box),'កំពុងផ្ញើលេខកូដ…')
   if(!form.isConnected||!dialog.open)return
   if(sent)askCode(value,reason)
   else again()
  }
  focusFirst(email)
 }
 function askCode(email,reason){
  const body=frame('បញ្ចូលលេខកូដ'),lead=make('p','យើងបានផ្ញើលេខកូដ ៦ ខ្ទង់ទៅ ','accountLead')
  lead.append(make('b',email),'។ លេខកូដនេះប្រើបាន ១០ នាទី។')
  const form=make('form'),code=make('input')
  code.name='code';code.required=true;code.autocomplete='one-time-code';code.inputMode='numeric'
  code.enterKeyHint='done';code.className='accountCode';code.placeholder='••••••'
  const {line,say}=status(code)
  form.noValidate=true
  form.append(field('លេខកូដ ៦ ខ្ទង់',code),line,action('បញ្ជាក់'))
  const more=make('div',undefined,'accountMore'),resend=make('button',undefined,'quiet'),other=make('button','ប្រើអ៊ីមែលផ្សេង','quiet')
  resend.type=other.type='button'
  other.onclick=()=>askEmail(reason,email)
  more.append(resend,other);body.append(lead,form,more)
  // Say how long until another code can be sent.
  const khmer=n=>String(n).replace(/\d/g,d=>'០១២៣៤៥៦៧៨៩'[d])
  function wait(seconds){
   const until=Date.now()+seconds*1000
   const tick=()=>{
    const left=Math.ceil((until-Date.now())/1000)
    resend.disabled=left>0
    resend.textContent=left>0?'ផ្ញើម្ដងទៀតក្នុង '+khmer(left)+' វិនាទី':'ផ្ញើម្ដងទៀត'
    if(left<=0)clearInterval(ticking)
   }
   clearInterval(ticking);ticking=setInterval(tick,500);tick()
  }
  wait(30)
  // The challenge opens under the last control, so nothing above it moves.
  resend.onclick=async()=>{
   const box=make('div',undefined,'accountChallenge')
   resend.disabled=true;say('កំពុងផ្ញើលេខកូដ…')
   body.append(box);challenge(box)
   box.scrollIntoView({block:'nearest'})
   try{
    await sendCode(email,box)
    if(!body.isConnected)return
    say('បានផ្ញើលេខកូដថ្មី។');wait(30);code.value='';code.focus()
   }catch(e){if(!body.isConnected)return;say(explain(e),true);wait(5)}
   box.remove();widget=undefined
  }
  // Accept Khmer digits from a Khmer keyboard, and a pasted code with spaces.
  code.oninput=()=>{
   if(code.hasAttribute('aria-invalid'))say('')
   code.value=code.value.replace(/[០-៩]/g,c=>c.charCodeAt(0)-6112).replace(/\D/g,'').slice(0,6)
   if(code.value.length===6)form.requestSubmit()
  }
  form.onsubmit=async e=>{
   e.preventDefault()
   if(form.getAttribute('aria-busy'))return
   if(code.value.length!==6){say('សូមបញ្ចូលលេខទាំង ៦ ខ្ទង់។',true);code.focus();return}
   const done=await busy(form,say,async()=>{
    await call('/api/auth/sign-in/email-otp',{email,otp:code.value})
    if(await refresh())return true
    // The code was right and is now used. Ask once more who this is.
    await new Promise(next=>setTimeout(next,2200))
    if(await refresh())return true
    throw Object.assign(Error('failed'),{status:503})
   },'កំពុងពិនិត្យ…')
   if(!done){if(form.isConnected){code.select();code.focus()}return}
   if(!dialog.open||!form.isConnected)return
   if(state.user&&!state.user.name)askName(true)
   else dialog.close()
  }
  code.focus({preventScroll:true})
 }
 function askName(first){
  const body=frame(first?'សូមស្វាគមន៍':'គណនី'),user=state.user
  if(first)body.append(make('p','តើគួរហៅអ្នកថាអ្វី? ឈ្មោះនេះបង្ហាញដល់អ្នកកែសម្រួលតែប៉ុណ្ណោះ ហើយអាចទុកចំហបាន។','accountLead'))
  else{
   const role={editor:'អ្នកកែសម្រួល',superadmin:'អ្នកគ្រប់គ្រង'}[user.role],who=make('p',user.email,'accountEmail')
   if(role)who.append(make('span',role,'accountRole'))
   body.append(who)
  }
  const form=make('form'),name=make('input')
  name.name='name';name.autocomplete='nickname';name.maxLength=60;name.enterKeyHint='done';name.value=user.name||''
  const {line,say}=status(name)
  form.append(field('ឈ្មោះបង្ហាញ',name),line,action(first?'បន្ត':'រក្សាទុក',first?'primary':'provider'))
  body.append(form)
  form.onsubmit=async e=>{
   e.preventDefault()
   if(first&&!name.value.trim()){dialog.close();return}
   const saved=await busy(form,say,()=>call('/api/auth/update-user',{name:name.value.trim()}))
   if(!saved)return
   await refresh()
   if(first)dialog.close()
   else say('បានរក្សាទុក')
  }
  if(first){focusFirst(name);return}
  const links=make('div',undefined,'accountLinks')
  for(const [label,href] of [['អានព្រះគម្ពីរ',state.sites.reader],['ពិនិត្យសេចក្ដីបកប្រែ',state.sites.review]]){
   if(!href||href===location.origin)continue
   const a=make('a',label);a.href=href;a.append(icon('right'));links.append(a)
  }
  if(links.children.length)body.append(links)
  const out=make('button','ចេញពីគណនី','quiet')
  out.type='button';out.onclick=()=>{
   if(!store?.holds()){busy(body,say,()=>end().then(()=>dialog.close()));return}
   let warned=false
   choose('ចេញពីគណនី','បើអ្នកដទៃប្រើឧបករណ៍នេះដែរ សូមលុបខដែលបានរក្សាទុក ចំណាំ និងពណ៌ដែលបានគូសចេញពីឧបករណ៍។ អ្វីដែលបានរក្សាទុកក្នុងគណនីនៅដដែល។',[
    ['ចេញ ហើយលុបពីឧបករណ៍នេះ',()=>{const sure=warned;return end(true,sure).catch(e=>{warned=!!e.say;throw e})},'primary'],
    ['ចេញ ហើយទុកលើឧបករណ៍នេះ',()=>end()],
   ])
  }
  const remove=make('button','លុបគណនី','quiet danger')
  remove.type='button'
  // Two deliberate taps. Saved verses and notes go with the account.
  remove.onclick=async()=>{
   if(!remove.dataset.sure){remove.dataset.sure='1';remove.textContent='ចុចម្ដងទៀត ដើម្បីលុបគណនី រួមទាំងខដែលបានរក្សាទុក និងចំណាំក្នុងគណនី';return}
   remove.disabled=true
   try{
    await call('/api/auth/delete-user',{});signedOut()
    if(store?.holds())choose('បានលុបគណនីហើយ','ខដែលបានរក្សាទុក ចំណាំ និងពណ៌ដែលបានគូសនៅលើឧបករណ៍នេះនៅឡើយ។ តើចង់លុបចេញដែរឬទេ?',[
     ['លុបចេញពីឧបករណ៍នេះ',()=>store.clear(),'primary'],['ទុកលើឧបករណ៍នេះ',()=>{}],
    ])
    else dialog.close()
   }catch(e){remove.disabled=false;say(explain(e),true)}
  }
  const last=make('div',undefined,'accountEnd');last.append(out,remove);body.append(last)
  dialog.querySelector('h2').focus({preventScroll:true})
 }
 // What the page keeps on this device for the person: holds() says whether
 // there is any, send() sends the last of it to the account, behind() says
 // whether some is still only here, and clear() removes it.
 let store
 async function end(clear=false,sure=false){
  if(store)await Promise.race([store.send(),new Promise(done=>setTimeout(done,3000))]).catch(()=>{})
  if(clear&&!sure&&store?.behind())throw Object.assign(Error('behind'),{say:navigator.onLine===false?messages.offline:messages.behind})
  await call('/api/auth/sign-out',{})
  signedOut()
  if(clear)store?.clear()
 }
 // Signs out and leaves the device's copy, or clears it too. The question
 // belongs to the dialog.
 const signOut=async clear=>{try{await end(clear,true)}catch{}return state.user}
 // Opens sign-in, or the account when already signed in. Resolves on close.
 async function open(reason){
  // A quick tap can come before the first answer.
  if(!known){await ready;if(!known)await refresh()}
  if(!state.accounts)return null
  return new Promise(done=>{settle?.(state.user);settle=done;state.user?askName(false):askEmail(reason)})
 }
 return {
  ready,call,open,ask,signOut,refresh,
  require:reason=>state.user?Promise.resolve(state.user):open(reason),
  onchange(fn){listeners.add(fn);if(known)fn(state.user)},
  local(value){store=value},
  get user(){return state.user},get enabled(){return state.accounts},get sites(){return state.sites},
 }
})()
