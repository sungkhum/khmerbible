import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {hash,project} from './artifacts.js'
import type {Book} from './study.js'

// John is the homepage. URL fragments select verses locally and never reach
// a link unfurler. Keep the canonical URL and artwork stable for every alias.
export function shareImage(code:string){
  const name=code==='JHN'?'khmer-bible':code
  const bytes=readFileSync(resolve(project,'brand/share',name+'.jpg'))
  return {path:'/share/'+name+'.jpg',bytes}
}

export function shareHead(book:Book){
  const origin=process.env.PUBLIC_ORIGIN||'https://khmerbible.com'
  if(new URL(origin).origin!==origin||!origin.startsWith('https://'))throw Error('Use an exact HTTPS PUBLIC_ORIGIN')
  const code=book.book,home=code==='JHN'
  const meta=book.catalog[code]
  const site='ព្រះគម្ពីរខ្មែរ · Khmer Bible'
  const title=home?site:meta.title+' · '+meta.name+' | Khmer Bible'
  const description=home
    ?'អានកណ្ឌលោកុប្បត្តិ កណ្ឌនិក្ខមនំ កណ្ឌនាងរស់ និងសញ្ញាថ្មីទាំង ២៧ កណ្ឌជាភាសាខ្មែរ។ សិក្សាពាក្យហេព្រើរ ពាក្យក្រិក និងកំណត់សម្គាល់ជាភាសាខ្មែរ និងអង់គ្លេស។ សេចក្ដីព្រាងទី៨ សម្រាប់ការពិនិត្យ។'
    :'អានកណ្ឌ'+meta.title+'ជាភាសាខ្មែរ។ សិក្សាអត្ថបទ'+(book.language==='he'?'ហេព្រើរ':'ក្រិក')+' ខគម្ពីរពាក់ព័ន្ធ និងកំណត់សម្គាល់ជាភាសាខ្មែរ និងអង់គ្លេស។ សេចក្ដីព្រាងទី៨ សម្រាប់ការពិនិត្យ។'
  const canonical=origin+'/'+(home?'':code)
  const {path,bytes}=shareImage(code)
  const image=origin+path+'?v='+hash(bytes).slice(0,12)
  const alt=(home?site:meta.title+' · '+meta.name+' · Khmer Bible')+' — រូបព្រះគម្ពីរបើកលើផ្ទៃពណ៌ខៀវ'
  const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const tags:Record<string,string>={
    description,
    'og:type':'website','og:locale':'km_KH','og:site_name':site,
    'og:url':canonical,'og:title':title,'og:description':description,
    'og:image':image,'og:image:secure_url':image,'og:image:type':'image/jpeg',
    'og:image:width':'1200','og:image:height':'630','og:image:alt':alt,
    'twitter:card':'summary_large_image','twitter:title':title,'twitter:description':description,
    'twitter:image':image,'twitter:image:alt':alt,
  }
  return [
    '<title>'+escape(title)+'</title>',
    '<link rel="canonical" href="'+escape(canonical)+'">',
    ...Object.entries(tags).map(([key,value])=>
      '<meta '+(key.startsWith('og:')?'property':'name')+'="'+key+'" content="'+escape(value)+'">'),
  ].join('\n')
}
