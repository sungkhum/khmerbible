import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {project,hash} from './artifacts.js'

// Head tags and theme marks shared by the reader pages, built ahead of time,
// and the landing and review pages, assembled when the server starts.
// Keep the SVG embedded for standalone offline pages and prefer it over ICO.
const favicon=readFileSync(resolve(project,'brand/favicon.svg')).toString('base64')
// Version the icon addresses so a new logo is not held back by caches.
const icon=(file:string)=>'/'+file+'?v='+hash(readFileSync(resolve(project,'brand/icons',file))).slice(0,12)
export const icons=`<link rel="icon" href="${icon('favicon.ico')}" sizes="16x16 32x32 48x48">
<link rel="icon" type="image/svg+xml" sizes="any" href="data:image/svg+xml;base64,${favicon}">
<link rel="apple-touch-icon" sizes="180x180" href="${icon('apple-touch-icon.png')}">
<meta name="apple-mobile-web-app-title" content="ព្រះគម្ពីរ">
<link rel="manifest" href="/site.webmanifest">`
// One symbol per color theme. Sky is the public logo and the default.
export const marks='<svg width="0" height="0" style="position:absolute" aria-hidden="true">'+['sky','sunrise','berry','ember','aurora'].map(name=>{
  const svg=readFileSync(resolve(project,'brand',name==='sky'?'khmerbible.svg':'themes/'+name+'.svg'),'utf8')
  const mark=svg.match(/^<svg [^>]*viewBox="([^"]+)"[^>]*><title>[^<]*<\/title>([\s\S]+)<\/svg>\s*$/)
  assert(mark,'Check the mark for '+name)
  // Let the side rail stand in for the tile, leaving the book on its own.
  const tile=`<path fill="url(#tp${name}t)"`
  assert.equal(mark[2].split(tile).length,2,'Check the tile for '+name)
  return `<symbol id="mark-${name}" viewBox="${mark[1]}">${mark[2].replace(tile,tile+' style="opacity:var(--tile,1)"')}</symbol>`
}).join('')+'</svg>'

