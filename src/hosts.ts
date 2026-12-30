// One process serves the reader and, when configured, the landing page and
// the review site. Each host has an exact origin, and requests for any other
// host are refused before routing.
export type Kind='reader'|'site'|'review'
export const port=Number(process.env.PORT??8080)
export const bind=process.env.BIND??'127.0.0.1'
// Browsers resolve *.localhost to this machine, so local work can use three
// hosts and one shared cookie without certificates.
const localName=/^http:\/\/(?:[a-z0-9-]+\.)*localhost(?::\d+)?$/
function exact(name:string){
  const value=process.env[name]
  if(!value)return
  const local=localName.test(value)&&bind==='127.0.0.1'
  if(new URL(value).origin!==value||!(value.startsWith('https://')||local))throw Error('Use an exact HTTPS '+name)
  return value
}
export const reader=exact('PUBLIC_ORIGIN'),site=exact('SITE_ORIGIN'),review=exact('REVIEW_ORIGIN')
if(!reader&&bind!=='127.0.0.1')throw Error('Configure PUBLIC_ORIGIN before exposing the draft.')
if(!reader&&(site||review))throw Error('Set PUBLIC_ORIGIN together with SITE_ORIGIN and REVIEW_ORIGIN')
if(new Set([reader,site,review].filter(Boolean)).size!==[reader,site,review].filter(Boolean).length)throw Error('Give each site its own origin')
export const sites=new Map<string,{kind:Kind,origin:string}>()
if(reader){
  sites.set(new URL(reader).host,{kind:'reader',origin:reader})
  if(site)sites.set(new URL(site).host,{kind:'site',origin:site})
  if(review)sites.set(new URL(review).host,{kind:'review',origin:review})
}else for(const host of ['127.0.0.1:'+port,'localhost:'+port])sites.set(host,{kind:'reader',origin:'http://'+host})
export const secure=!!reader?.startsWith('https://')
// Links between the sites. A site that is not configured has no address.
export const origins={reader:reader??'',site:site??'',review:review??''}
