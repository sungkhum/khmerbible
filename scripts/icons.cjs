// Export the existing SVG marks with the same Playwright setup as share-images.cjs.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {readFileSync,writeFileSync}=require('node:fs')
const {resolve}=require('node:path')
const {createHash}=require('node:crypto')
const brand=resolve(__dirname,'../brand')
const save=(name,bytes)=>writeFileSync(resolve(brand,'icons',name),bytes)
const tab=readFileSync(resolve(brand,'favicon.svg'),'utf8')
const app=readFileSync(resolve(brand,'khmerbible.svg'),'utf8')
// Apple and Android supply their own corner masks. Extend the tile gradient
// to the edge and keep the Android book inside the central 80% safe circle.
function swap(svg,from,to){
 if(!from.test(svg))throw Error('The logo no longer matches '+from)
 return svg.replace(from,to)
}
const full=swap(app,/<path (fill="url\(#tpskyt\)") d="[^"]+"\/>/,'<rect $1 x="256" y="256" width="512" height="512"/>')
const masked=swap(full,/scale\(1\.05\)/,'scale(.96)')

// Legacy ICO readers expect bottom-up BGRA bitmaps and a 1-bit transparency mask.
function ico(frames){
 const header=Buffer.alloc(6+16*frames.length)
 header.writeUInt16LE(1,2)
 header.writeUInt16LE(frames.length,4)
 let offset=header.length
 const images=frames.map(({size,rgba},i)=>{
  const stride=Math.ceil(size/32)*4
  const mask=40+size*size*4
  const dib=Buffer.alloc(mask+stride*size)
  dib.writeUInt32LE(40,0)
  dib.writeUInt32LE(size,4)
  dib.writeUInt32LE(size*2,8)
  dib.writeUInt16LE(1,12)
  dib.writeUInt16LE(32,14)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const src=((size-1-y)*size+x)*4
   const [r,g,b,a]=rgba.slice(src,src+4)
   dib.set([b,g,r,a],40+4*(y*size+x))
   if(!a)dib[mask+y*stride+(x>>3)]|=128>>(x%8)
  }
  const entry=6+i*16
  header.set([size,size,0,0,1,0,32,0],entry)
  header.writeUInt32LE(dib.length,entry+8)
  header.writeUInt32LE(offset,entry+12)
  offset+=dib.length
  return dib
 })
 return Buffer.concat([header,...images])
}

async function exportIcons(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{
  const page=await browser.newPage()
  const render=(svg,size,bitmap=false)=>page.evaluate(async({svg,size,bitmap})=>{
   const canvas=document.createElement('canvas')
   canvas.width=canvas.height=size
   const ctx=canvas.getContext('2d')
   const image=new Image()
   image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
   await image.decode()
   ctx.drawImage(image,0,0,size,size)
   if(bitmap)return {size,rgba:Array.from(ctx.getImageData(0,0,size,size).data)}
   return canvas.toDataURL('image/png').split(',')[1]
  },{svg,size,bitmap})
  save('favicon.ico',ico(await Promise.all([16,32,48].map(size=>render(tab,size,true)))))
  for(const [name,svg,size] of [
   ['apple-touch-icon',full,180],['icon-192',app,192],['icon-512',app,512],['icon-maskable-512',masked,512]
  ])save(name+'.png',Buffer.from(await render(svg,size),'base64'))
  // Version each address in the manifest, as the pages do for their icons.
  const manifest=resolve(brand,'icons/site.webmanifest')
  writeFileSync(manifest,readFileSync(manifest,'utf8').replace(/"\/(icon-[\w-]+\.png)(\?v=\w+)?"/g,(_,name)=>
   '"/'+name+'?v='+createHash('sha256').update(readFileSync(resolve(brand,'icons',name))).digest('hex').slice(0,12)+'"'))
 }finally{await browser.close()}
}
exportIcons().catch(error=>{console.error(error);process.exitCode=1})
