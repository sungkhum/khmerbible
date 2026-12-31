// A correction enters the same review queue as a suggestion on the review
// site. The text in the reader stays intact, including the hash it was given.
function correction(ref,draft={}){
 const v=rows[ref],p=modal('ស្នើការកែតម្រូវ'),form=el('form',undefined,'correction')
 const edit=el('textarea'),comment=el('textarea'),status=el('p'),send=btn('ផ្ញើសំណើ',null,'sendCorrection','arrow')
 const field=(label,input)=>{const wrap=el('label',label);wrap.append(input);return wrap}
 edit.name='proposal';edit.value=draft.proposal??v.km;edit.maxLength=v.km.length*3+400;edit.rows=4
 comment.name='comment';comment.value=draft.comment||'';comment.maxLength=2000;comment.rows=2
 comment.placeholder='តើគួរកែត្រង់ណា?'
 status.role='status'
 form.append(field(addr(ref),edit),field('មតិបន្ថែម (មិនចាំបាច់)',comment),status,send)
 p.append(form)
 if(viewport)fitKeyboard()
 const letters=s=>s.replace(/[\u200b-\u200d\u2060\ufeff\s]/g,'')
 const check=()=>{
  const text=edit.value.trim(),changed=text!==v.km,valid=!!letters(text)
  send.disabled=!valid||(!changed&&comment.value.trim().length<3)
  status.textContent=!valid?'សូមបញ្ចូលអត្ថបទខគម្ពីរ។':!changed&&comment.value.trim()&&send.disabled?'សូមសរសេរមតិយ៉ាងតិច ៣ តួ។':'កែពាក្យខាងលើ ឬសរសេរមតិដើម្បីផ្ញើទៅអ្នកកែសម្រួល។'
 }
 form.oninput=check;check()
 if(matchMedia('(pointer:fine)').matches){edit.focus({preventScroll:true});edit.setSelectionRange(0,0)}
 form.onsubmit=async e=>{
  e.preventDefault()
  if(send.disabled)return
  const proposal=edit.value.trim(),note=comment.value.trim()
  const payload={book:book.book,ref,hash:v.hash,kind:'issue',category:'other',comment:note}
  if(proposal!==v.km){
   payload.kind='suggestion';payload.proposal=proposal
   payload.category=letters(proposal)===letters(v.km)?'spelling':undefined
  }
  send.disabled=edit.readOnly=comment.readOnly=true
  form.setAttribute('aria-busy','true')
  status.textContent='កំពុងផ្ញើ…'
  try{
   if(!account.user){
    // A provider may leave this page. Restore the draft on return for the
    // reader to check, never send it on the strength of a page load.
    try{sessionStorage.setItem('jn8.correction',JSON.stringify({...payload,at:Date.now()}))}catch{}
    let user
    try{user=await account.require('ចូលប្រើ ដើម្បីផ្ញើសំណើរបស់អ្នកទៅអ្នកកែសម្រួល។')}
    finally{try{sessionStorage.removeItem('jn8.correction')}catch{}}
    if(!user){status.textContent='មិនទាន់បានផ្ញើទេ។ សូមចូលប្រើដើម្បីផ្ញើ។';return}
   }
   if(!form.isConnected||!$('modal').open)return
   await account.call('/api/review/feedback',payload)
   if(!form.isConnected||!$('modal').open){msg('បានផ្ញើហើយ។ អរគុណ!');return}
   const next=refs[refs.indexOf(ref)+1],thanks=el('div',undefined,'correctionDone')
   const more=link('បន្តជួយពិនិត្យខផ្សេងទៀត',next?reviewURL(next):account.sites.review)
   more.append(icon('open'))
   const back=btn('បន្តអាន',dismiss,'sendCorrection')
   thanks.append(icon('check'),el('h3','អរគុណ!'),el('p','បានផ្ញើសំណើសម្រាប់ '+addr(ref)+' ទៅអ្នកកែសម្រួលហើយ។'),back,more)
   p.replaceChildren(thanks);p.scrollTop=0;back.focus({preventScroll:true})
  }catch(error){
   if(error.status===401)await account.refresh()
   status.textContent=error.status===409?'ខនេះបានកែប្រែហើយ។ សូមផ្ទុកទំព័រឡើងវិញ ហើយពិនិត្យម្ដងទៀត។'
    :error.status===403?'គណនីនេះមិនអាចផ្ញើសំណើបានទេ។'
    :error.status===401?'សូមចូលប្រើម្ដងទៀត។':error.status===429?'សូមរង់ចាំបន្តិច រួចព្យាយាមម្ដងទៀត។'
    :'មិនអាចផ្ញើបានទេ។ សូមពិនិត្យការតភ្ជាប់ ហើយព្យាយាមម្ដងទៀត។'
  }finally{
   form.removeAttribute('aria-busy')
   send.disabled=edit.readOnly=comment.readOnly=false
  }
 }
}
account.ready.then(()=>{
 try{
  const draft=JSON.parse(sessionStorage.getItem('jn8.correction'))
  if(!draft)return
  sessionStorage.removeItem('jn8.correction')
  if(account.user&&account.sites.review&&draft.book===book.book&&rows[draft.ref]?.hash===draft.hash&&Date.now()-draft.at<900000&&!document.querySelector('dialog[open]'))correction(draft.ref,draft)
 }catch{}
})
