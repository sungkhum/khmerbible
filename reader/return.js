// Runs before the dictionary data arrives, so the way back to the Bible is
// ready at once. The reader leaves its place in this tab's session storage.
fillIcons()
paintTheme()
const local=location.protocol==='file:'
const bible=(code,hash='')=>(local?code+'.html':'/'+(code==='JHN'?'':code))+hash
function returnPlace(){
 let place
 try{place=JSON.parse(sessionStorage.getItem('jn8.place'))}catch{}
 const [code,hash,label]=Array.isArray(place)&&/^[A-Z1-3]{3}$/.test(place[0])&&/^#\d/.test(place[1])?place:['JHN','','អានព្រះគម្ពីរ']
 for(const a of document.querySelectorAll('.bible'))a.href=bible(code,hash)
 const back=document.querySelector('#place a')
 back.lastElementChild.textContent=label
 if(hash)back.ariaLabel='ត្រឡប់ទៅ '+label;else back.removeAttribute('aria-label')
}
// Going back in this tab's history also keeps the reader's scroll position.
function goBack(e){
 if(!window.navigation?.currentEntry||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
 const reader=navigation.entries().slice(0,navigation.currentEntry.index).reverse().find(x=>x.url&&new URL(x.url).pathname!==location.pathname)
 if(reader?.url!==e.currentTarget.href)return
 e.preventDefault()
 navigation.traverseTo(reader.key)
}
for(const a of document.querySelectorAll('.bible'))a.onclick=goBack
// Search belongs to the reader, so go back there and ask it to open.
document.getElementById('find').onclick=e=>{
 if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey)try{sessionStorage.setItem('jn8.search','1')}catch{}
 goBack(e)
}
if(local){document.getElementById('home').href='JHN.html';document.getElementById('words').href='dictionary.html'}
returnPlace()
addEventListener('pageshow',returnPlace)
addEventListener('pagehide',()=>{try{sessionStorage.setItem('jn8.word',location.hash)}catch{}})
