// Shared by the reader and dictionary. Runs in the head, before the first
// paint, so a saved theme never flashes. Choices stay in this browser.
const themes={sky:'មេឃ',sunrise:'អរុណ',berry:'ប៊ឺរី',ember:'រងើក',aurora:'អូរ៉ូរ៉ា'}
function prefs(key,val){
 try{
  const name='jn8.'+key
  if(val===undefined)return JSON.parse(localStorage.getItem(name))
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
addEventListener('storage',e=>{if(e.key===null||['jn8.theme','jn8.dark','jn8.plain'].includes(e.key))loadTheme()})
addEventListener('pageshow',e=>{if(e.persisted)loadTheme()})
loadTheme()
