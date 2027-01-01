// Only the public site runs Google's code. The reader and review desk embed
// a fixed cross-origin page with no access to their document or storage.
export const mainSite='https://khmerbible.com'
export const hosts={reader:'https://app.khmerbible.com',review:'https://review.khmerbible.com'}
const id='G-41W0XVBHSG'
export const scriptSource='https://www.googletagmanager.com/gtag/js'
export const collect='https://*.google-analytics.com https://*.analytics.google.com'
const optOut="navigator.globalPrivacyControl||navigator.doNotTrack==='1'"

export function frame(kind:keyof typeof hosts){
  return `<script>(()=>{
if(location.origin!=='${hosts[kind]}'||${optOut})return
const frame=document.createElement('iframe')
frame.hidden=true
frame.title='Analytics'
frame.referrerPolicy='no-referrer'
frame.src='${mainSite}/_stats/${kind}'
document.body.append(frame)
})()</script>`
}

// Use fixed values for framed views. Neither the book, verse, editorial
// route nor any query, fragment or referrer belongs in the event.
export function tag(kind?:keyof typeof hosts){
  const page=kind?`page_location:'${hosts[kind]}/',page_title:'Khmer Bible ${kind}'`:
    "page_location:location.origin+location.pathname,page_title:document.title"
  return `<script>(()=>{
if(location.origin!=='${mainSite}'||${optOut}${kind?'||window.top===window':''})return
window.dataLayer=window.dataLayer||[]
function gtag(){dataLayer.push(arguments)}
gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'})
// Set these before initialization. The first automatic hit can precede config.
gtag('set',{${page},page_referrer:'',allow_google_signals:false,allow_ad_personalization_signals:false})
gtag('js',new Date())
gtag('config','${id}')
const script=document.createElement('script')
script.async=true
script.src='${scriptSource}?id=${id}'
document.head.append(script)
})()</script>`
}
