// Shared by every page. Runs in the head, before the first paint, so a
// saved theme never flashes. Choices stay in this browser.
const themes={sky:'មេឃ',sunrise:'អរុណ',berry:'ប៊ឺរី',ember:'រងើក',aurora:'អូរ៉ូរ៉ា'}
// The landing page, reader and review site keep separate storage. A small
// cookie on the domain they share carries the look from one to the next.
const looks=['theme','dark','plain']
function look(next){
 try{
  if(!next)return JSON.parse(decodeURIComponent(document.cookie.match(/(?:^|; )kb\.look=([^;]*)/)?.[1]||'null'))
  const host=location.hostname.split('.')
  document.cookie='kb.look='+encodeURIComponent(JSON.stringify(next))+';path=/;max-age=31536000;samesite=lax'
   +(host.length>1?';domain='+host.slice(-2).join('.'):'')+(location.protocol==='https:'?';secure':'')
 }catch{}
 return null
}
function prefs(key,val){
 const shared=looks.includes(key)
 try{
  const name='jn8.'+key
  if(val===undefined){
   const carried=shared?look():null
   return carried&&Object.hasOwn(carried,key)?carried[key]:JSON.parse(localStorage.getItem(name))
  }
  if(shared)look({...look(),[key]:val})
  localStorage.setItem(name,JSON.stringify(val));return true
 }catch{return val===undefined?null:false}
}
const night=matchMedia('(prefers-color-scheme: dark)')
// lighting is true for dark, false for light and null to follow the device.
let theme,lighting,dark,plain
function loadTheme(){
 const name=prefs('theme'),saved=prefs('dark')
 theme=Object.keys(themes).includes(name)?name:'sky'
 lighting=typeof saved==='boolean'?saved:null
 plain=!!(prefs('plain')??true)
 paintFace();paintTheme()
}
// Khmer text starts in the modern face. A saved false keeps the book style.
function paintFace(){document.documentElement.style.setProperty('--face',plain?'K':'N')}
function paintTheme(){
 const root=document.documentElement
 dark=lighting??night.matches
 root.classList.add('recolor')
 root.dataset.theme=theme
 root.classList.toggle('dark',dark)
 document.querySelector('meta[name=theme-color]').content=getComputedStyle(root).getPropertyValue('--paper').trim()
 const mark=document.getElementById('mark-'+theme)
 if(mark){
  for(const use of document.querySelectorAll('.brandMark use'))use.setAttribute('href','#'+mark.id)
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+mark.getAttribute('viewBox')+'">'+mark.innerHTML+'</svg>'
  document.querySelector('link[rel=icon][type="image/svg+xml"]').href='data:image/svg+xml,'+encodeURIComponent(svg)
 }
 // Flush the new colors while transitions are off.
 document.body?.offsetHeight
 root.classList.remove('recolor')
 document.dispatchEvent(new Event('themechange'))
}
function setTheme(name){theme=name;prefs('theme',name);paintTheme()}
function setLighting(value){lighting=value;prefs('dark',value);paintTheme()}
night.addEventListener('change',()=>{if(lighting===null)paintTheme()})
// Follow a change made in another tab, or on the page this one returns from.
// The other tab's cookie may not be visible here yet, so take the value from the event.
addEventListener('storage',e=>{
 const key=e.key?.slice(4)
 if(e.key!==null&&!(e.key.startsWith('jn8.')&&looks.includes(key)))return
 try{
  const carried={...look()}
  if(e.key===null)for(const k of looks)delete carried[k]
  else if(e.newValue===null)delete carried[key]
  else carried[key]=JSON.parse(e.newValue)
  look(carried)
 }catch{}
 loadTheme()
})
addEventListener('pageshow',e=>{if(e.persisted)loadTheme()})
// A look chosen before the sites shared it joins the cookie once. After
// that this site's own copy follows the cookie.
try{
 const carried=look(),had={}
 for(const key of looks){
  const raw=localStorage.getItem('jn8.'+key)
  if(!carried){if(raw!==null)had[key]=JSON.parse(raw)}
  else if(Object.hasOwn(carried,key)&&raw!==JSON.stringify(carried[key]))localStorage.setItem('jn8.'+key,JSON.stringify(carried[key]))
 }
 if(Object.keys(had).length)look(had)
}catch{}
loadTheme()
