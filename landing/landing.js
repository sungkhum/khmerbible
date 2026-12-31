// The front page works as plain links before this runs. The server forwards
// book and dictionary paths to the reader, so this only shortens the trip.
const each=(selector,fn)=>document.querySelectorAll(selector).forEach(fn)
const {reader,review}=SITE.sites
each('a[data-reader]',a=>{
 if(reader)a.href=reader+a.getAttribute('href').replace(/^\/JHN/,'/')
 else a.hidden=true
})
each('a[data-review]',a=>{
 if(review)a.href=review+(a.dataset.review||'/')
 else a.hidden=true
})
document.getElementById('review').hidden=!review
if(matchMedia('(max-width:820px)').matches)each('[data-dark=null]',b=>{b.dataset.i='phone'})
fillIcons()
// The header follows the page, and takes a ground once the top has gone.
const bar=document.querySelector('header')
bar.classList.add('held')
new IntersectionObserver(([e])=>bar.classList.toggle('moved',!e.isIntersecting)).observe(document.querySelector('.edge'))
// The name passes from the cover to the bar as it scrolls out of sight.
new IntersectionObserver(([e])=>bar.classList.toggle('named',!e.isIntersecting),{rootMargin:'-64px 0px 0px'}).observe(document.querySelector('.name'))

// Mark the part being read: the zone that crosses a line in the upper half of
// the window. A zone without a link of its own belongs to the part before it,
// and the cover and the footer belong to none.
const parts=new Map()
let part
each('.top,.zone',zone=>{
 part=zone.matches('.top,footer')?undefined:bar.querySelector('nav a[href="#'+zone.id+'"]')||part
 parts.set(zone,part)
})
const reading=new IntersectionObserver(list=>{
 const here=list.find(e=>e.isIntersecting)
 if(here)for(const a of bar.querySelectorAll('nav a'))a.ariaCurrent=a===parts.get(here.target)?'location':null
},{rootMargin:'-40% 0px -60%'})
for(const zone of parts.keys())reading.observe(zone)


// Scenes from the reader, played in place. Each is written finished, so
// without motion the page is already complete. A scene moves through the
// numbers in data-at, and landing.css shows what each number brings. One
// plays at a time, only while it is in view, and rests after a few rounds.
const quiet=matchMedia('(prefers-reduced-motion: reduce)'),rounds=new Map(),inView=new Set()
let current=null,timer=0
const calm=()=>quiet.matches
// Clearing the one timer ends whatever was waiting on it.
const wait=ms=>new Promise(done=>{timer=setTimeout(done,ms)})
const reach=(el,n)=>{el.dataset.at=[1,2,3,4].slice(0,n).join(' ')}

// Hero: turn a page, bring the next Greek word over the gutter, light it and
// draw the line to the Khmer it stands behind.
const stage=document.querySelector('.stage'),greek=stage.querySelector('.greek p'),thread=stage.querySelector('.thread')
const books=[...document.querySelectorAll('.book')],hero=document.querySelector('.hero'),find=document.querySelector('[data-scene=find]'),typed=find.querySelector('.typed')
// Whole Khmer clusters: a base with its subscripts and signs, so the caret
// never stands inside one. Intl.Segmenter splits after the subscript sign and
// takes a long task to load.
const phrase=typed.textContent,query=phrase.match(/[\u1780-\u17b3](?:\u17d2[\u1780-\u17b3]|[\u17b4-\u17d1\u17d3\u17dd])*|./gu)
// Takes a scene back to its beginning.
const clear=el=>{el.dataset.at='';if(el===find)typed.textContent=''}
// The room the added syllable takes, and how much of the highlight is left
// without it.
const swap=document.querySelector('.swap')
function fit(){
 const room=swap.querySelector('.add').getBoundingClientRect().width
 swap.parentNode.style.setProperty('--room',room+'px')
 swap.parentNode.style.setProperty('--hug',1-room/swap.offsetWidth)
}
const pairs=[1,2,3,4]
let word=4
const pair=n=>[stage.querySelector('[data-g="'+n+'"]'),stage.querySelector('[data-w="'+n+'"]')]
function place(jump){
 const [g,w]=pair(word),row=greek.parentNode,base=stage.getBoundingClientRect(),box=w.getBoundingClientRect()
 const middle=Math.round(row.clientWidth/2),x=row.offsetLeft+middle,y=row.offsetTop+8
 const all=document.createRange();all.selectNodeContents(w.closest('blockquote'))
 const {left,right,bottom}=all.getBoundingClientRect(),low=bottom-base.top,foot=box.bottom-base.top-1
 let d
 if(low-foot<box.height*.5){
  const under=box.left-base.left+box.width/2,bend=(y-foot)*.6
  d=`M${x} ${y}C${x} ${y-bend} ${under} ${foot+bend} ${under} ${foot}`
 }else{
  // A higher word is reached around the nearer side of the verse. The line
  // comes in along the word's own underline, in the space between two lines
  // of text, so it never crosses a letter.
  const near=box.left-left<right-box.right?-1:1,h=y-low
  const edge=(near<0?box.left:box.right)-base.left+near*2,side=Math.max(-14,Math.min(base.width+14,(near<0?left:right)-base.left+near*20))
  d=`M${x} ${y}C${x} ${y-h*.8} ${side} ${low+h*.7} ${side} ${low-14}V${foot+16}Q${side} ${foot} ${side-near*16} ${foot}H${edge}`
 }
 thread.firstChild.setAttribute('d',d)
 if(jump)greek.style.transition='none'
 greek.style.transform='translateX('+Math.round(-g.offsetLeft-g.offsetWidth/2)+'px)'
 if(jump){greek.offsetWidth;greek.style.transition=''}
}
function settle(){
 for(const n of pairs)for(const el of pair(n))el.classList.toggle('lit',n===word)
 thread.classList.add('on')
 place(true)
}
// One sheet lifts off the right, stands over the spine and settles on the
// left. Its two faces turn together and change over edge on. The page
// stays solid. Only shade fades.
function turn(book){
 const leaf=book.querySelector('.leaf'),time={duration:1700,easing:'cubic-bezier(.5,1,.89,1)'}
 if(leaf.getAnimations().length)return
 const move=(part,frames)=>leaf.querySelector(part).animate(frames,time)
 // Flat transforms trace the turn: width follows the cosine, and the free
 // edge rises with the sine. Browsers disagree about painting perspective.
 // The left page is wider and cut lower, so it lifts less and starts taller,
 // which makes the two match edge on. Each has no width in the other's half.
 const right=[],left=[]
 for(let i=0;i<=12;i++){
  const a=Math.PI*i/12,wide=Math.cos(a),up=Math.sin(a)
  const face=(x,lift,tall)=>`scaleX(${x.toFixed(4)}) skewY(${(Math.atan(lift*up)*57.2958).toFixed(2)}deg) scaleY(${tall.toFixed(4)})`
  right.push({offset:i/12,transform:face(Math.max(wide,0),-.24,1)})
  left.push({offset:i/12,transform:face(Math.max(-wide,0),.177,1+.093*up)})
 }
 leaf.animate({visibility:['visible','visible']},time)
 move('div.r',right)
 move('div.l',left)
 move('.r .dim',[{opacity:0},{opacity:.22,offset:.5},{opacity:.22}])
 move('.l .dim',[{opacity:.3},{opacity:.3,offset:.5},{opacity:0}])
 move('.cast.r rect',[{opacity:.3,transform:'scaleX(1)'},{opacity:0,transform:'scaleX(.1)',offset:.5},{opacity:0,transform:'scaleX(.1)'}])
 move('.cast.l rect',[{opacity:0,transform:'scaleX(.1)'},{opacity:0,transform:'scaleX(.1)',offset:.4},{opacity:.34,transform:'scaleX(.45)',offset:.65},{opacity:0,transform:'scaleX(1)'}])
}
const beats={
 study:[[500,1],[650,2],[450,3],[350,4]],
 keep:[[600,1],[250,2],[850,3]],
 judge:[[700,1],[800,2],[1100,3],[650,4]],
 made:[[200,1]]
}
async function play(el){
 const name=el.dataset.scene
 if(name==='verse'){
  if(!rounds.get(el))await wait(2000)
  for(let i=0;i<pairs.length;i++){
   for(const lit of pair(word))lit.classList.remove('lit')
   thread.classList.remove('on');word=word%pairs.length+1
   turn(books[0])
   await wait(200);place()
   await wait(850)
   const [g,w]=pair(word)
   g.classList.add('lit');thread.classList.add('on')
   await wait(420);w.classList.add('lit')
   await wait(2700)
  }
  return
 }
 if(el.dataset.at){clear(el);await wait(450)}
 if(name==='find'){
  reach(el,1);await wait(1000);el.classList.add('typing')
  for(const part of query){typed.textContent+=part;await wait(120)}
  el.classList.remove('typing');await wait(250)
  for(const n of [2,3,4]){reach(el,n);await wait(160)}
 }else for(const [ms,n] of beats[name]){await wait(ms);reach(el,n)}
 await wait(900)
}
function finish(el){
 if(el===stage)return settle()
 reach(el,4)
 if(el===find){typed.textContent=phrase;el.classList.remove('typing')}
}
function halt(){clearTimeout(timer);if(current)finish(current);current=null}
async function start(){
 while(!calm()&&!document.hidden){
  // The least played scene in view goes next. The line of steps draws once.
  const [el]=[...inView].filter(el=>rounds.get(el)<(el.dataset.scene==='made'?1:3)).sort((a,b)=>rounds.get(a)-rounds.get(b))
  if(!el)return
  if(rounds.get(el)&&el!==stage)await wait(4200)
  current=el
  await play(el)
  current=null
  rounds.set(el,rounds.get(el)+1)
 }
}
const watch=new IntersectionObserver(list=>{
 let changed=false
 for(const {target,intersectionRatio:part,intersectionRect:box} of list){
  const el=target===hero?stage:target,seen=part>.4||box.height>innerHeight*.45
  if(seen!==inView.has(el)){changed=true;if(seen)inView.add(el);else inView.delete(el)}
  // Out of sight, a scene starts over.
  if(!part&&el!==current){rounds.set(el,0);if(!calm()&&el!==stage)clear(el)}
 }
 // One already playing finishes before another begins.
 if(changed&&!(current&&inView.has(current))){halt();start()}
},{threshold:[0,.2,.4,.6]})
each('.scene',el=>{
 rounds.set(el,0)
 if(!calm()&&el!==stage)clear(el)
 watch.observe(el===stage?hero:el)
})
settle()
fit()
document.fonts.ready.then(()=>{place(true);fit()})
new ResizeObserver(()=>{place(true);fit()}).observe(stage)
find.classList.toggle('blink',!calm())
document.addEventListener('visibilitychange',()=>{halt();start()})

// Scenes stop after a few rounds. A reader who asks the device for less motion
// sees them finished, and they follow that setting when it changes.
function still(){
 halt()
 find.classList.toggle('blink',!calm())
 if(calm())for(const el of rounds.keys())finish(el)
 else{for(const el of rounds.keys())rounds.set(el,0);start()}
}
quiet.addEventListener('change',still)

// The closing book turns a page when it is reached and when its colors change.
const near=new Set()
const flip=()=>{if(!calm())near.forEach(turn)}
const reached=new IntersectionObserver(([e])=>{
 if(e.isIntersecting){near.add(e.target);flip()}else near.delete(e.target)
},{threshold:.5})
reached.observe(books[1])
let worn=theme
document.addEventListener('themechange',()=>{if(theme!==worn){worn=theme;flip()}})
// The browser's bar takes the color the page starts with.
const crown=()=>{document.querySelector('meta[name=theme-color]').content=getComputedStyle(document.documentElement).getPropertyValue('--spine').match(/#\w+/)[0]}
document.addEventListener('themechange',crown)

// Theme and light. Choices made here belong to this address. Mark them as
// already moved so the next visit is not taken for a returning reader.
function choose(change){
 change()
 try{localStorage.setItem('jn8.moved','1')}catch{}
}
function paintLooks(){
 each('[data-theme-name]',b=>b.setAttribute('aria-pressed',b.dataset.themeName===theme))
 each('[data-dark]',b=>b.setAttribute('aria-pressed',b.dataset.dark===String(lighting)))
}
each('[data-theme-name]',b=>{b.title=themes[b.dataset.themeName];b.onclick=e=>choose(()=>setTheme(b.dataset.themeName,calm()?undefined:e))})
each('[data-dark]',b=>{b.onclick=e=>choose(()=>setLighting(JSON.parse(b.dataset.dark),calm()?undefined:e))})
document.addEventListener('themechange',paintLooks)
// The head script ran before the marks existed.
paintTheme()

// Both account states already hold their place. Show the one that is true.
const mine=document.getElementById('account'),who=document.getElementById('who')
for(const b of [mine,who,document.getElementById('signIn')])b.onclick=async()=>{
 const signingIn=!account.user
 const user=await account.open()
 if(signingIn&&user&&reader)location.assign(reader)
}
account.onchange(user=>{
 document.body.dataset.account=!account.enabled?'':user?'in':'out'
 const name=user?user.name||user.email:''
 who.querySelector('span').textContent=name
 who.title=name
 mine.ariaLabel=mine.title=user?'គណនី · '+name:'ចូលប្រើ'
})
