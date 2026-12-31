import type {IncomingMessage,ServerResponse} from 'node:http'
import {randomUUID} from 'node:crypto'
import {sql} from 'kysely'
import {fromNodeHeaders} from 'better-auth/node'
import {isReviewer,reviewerEmail} from './reviewer.js'
import {issuer,loginOrigin,scopes} from './oauth.js'
import {auth,person,db,canApprove,canAdmin,turnstileSite,providers,mail,type Person} from './accounts.js'
import type {Feedback,Tables} from './db.js'
import {origins} from './hosts.js'
import {wording,sizes,catalog,chapter,snapshot,flags,isFlagged} from './review.js'
import {kinds} from './flags.js'
import {blank,busyFor,hold,levelOf,mine as answered,pack,place,type Verse} from './coverage.js'

export {issuer,loginOrigin,scopes}
export const reviewerEnabled=!!reviewerEmail
export {authorized} from './accounts.js'

export const categories=['meaning','unclear','unnatural','register','term','spelling','other']
const statuses=['open','accepted','changed','declined','duplicate','withdrawn']
class Problem extends Error{constructor(public status:number,message:string){super(message)}}
const fail=(status:number,message:string):never=>{throw new Problem(status,message)}

function send(res:ServerResponse,status:number,body:unknown){
  res.statusCode=status
  res.setHeader('Content-Type','application/json')
  res.end(typeof body==='string'?body:JSON.stringify(body))
}
async function read(req:IncomingMessage,limit=16384){
  if(!/^application\/json\b/.test(req.headers['content-type']||''))fail(415,'json')
  if(Number(req.headers['content-length'])>limit)fail(413,'large')
  const parts:Buffer[]=[]
  let size=0
  for await(const part of req){
    size+=part.length
    if(size>limit)fail(413,'large')
    parts.push(part)
  }
  let value:unknown
  try{value=JSON.parse(Buffer.concat(parts).toString())}catch{fail(400,'json')}
  if(!value||typeof value!=='object'||Array.isArray(value))fail(400,'json')
  return value as Record<string,unknown>
}
const text=(value:unknown,max:number)=>typeof value==='string'&&value.trim().length<=max?value.trim():fail(400,'text')
// Invisible characters and runs of spaces. Wording that differs only in
// these looks unchanged to a reader.
const visible=(value:string)=>value.replace(/[\u200b-\u200d\u2060\ufeff]/g,'').replace(/\s+/g,' ').trim()
const verse=(book:unknown,ref:unknown)=>{
  const found=typeof book==='string'&&typeof ref==='string'?wording.get(book)?.get(ref):undefined
  return found??fail(404,'verse')
}

// A person's own allowance, apart from the limits on sign-in. It refills
// slowly enough to stop a script and fast enough for a careful reviewer.
const allowance=new Map<string,[number,number]>()
function spend(id:string){
  const now=Date.now(),[credit,last]=allowance.get(id)??[40,now]
  const next=Math.min(40,credit+(now-last)/3000)
  if(next<1)fail(429,'slow')
  if(allowance.size>5000)allowance.clear()
  allowance.set(id,[next-1,now])
}

const publicUser=(p:Person)=>({id:p.id,name:p.name,email:p.email,role:p.role,approve:canApprove(p.role),admin:canAdmin(p.role)})
// Editors see who wrote a response by display name and a short stable id.
// Addresses stay with the superadmin's account list.
const author=(id:string,name:string|null)=>({id:id.slice(0,8),name:name||''})

// A change and its line in the history are written together or not at all.
async function event(on:Pick<typeof db,'insertInto'>,feedback:string|null,book:string,ref:string,actor:string,action:string,detail?:unknown){
  await on.insertInto('review_event').values({feedback_id:feedback,book,ref,actor,action,detail:detail===undefined?null:JSON.stringify(detail),at:Date.now()}).execute()
}
// Written out so the database can match it to the editors' indexes.
const issue=sql<boolean>`kind!='ok'`
// One value for the database to unpack, however many verses are flagged.
const flagged=JSON.stringify(Object.entries(flags).flatMap(([code,refs])=>Object.keys(refs).map(ref=>code+' '+ref)))
const stale=(f:Pick<Feedback,'book'|'ref'|'hash'>)=>wording.get(f.book)?.get(f.ref)?.hash!==f.hash
// What only editors see about a decision.
const desk=(f:Feedback)=>({duplicateOf:f.duplicate_of,decidedBy:f.decided_by?.slice(0,8)??null,decidedAt:f.decided_at})
const own=(f:Feedback)=>({id:f.id,book:f.book,ref:f.ref,hash:f.hash,km:f.km,kind:f.kind,category:f.category,comment:f.comment,
  proposal:f.proposal,start:f.start,end:f.end,status:f.status,reason:f.reason,final:f.final,created:f.created,updated:f.updated,stale:stale(f)})

async function savedList(id:string){
  const rows=await db.selectFrom('saved').select(['book','ref','at','gone']).where('user_id','=',id).execute()
  return {saved:rows.map(r=>[r.book,r.ref,r.at,r.gone])}
}

// Counts for the chapter map. A verse counts once however many people read it.
// The chapter map counts every response. The database adds the rows up, one
// line per wording of a verse, and the finished map is shared for a few
// seconds, so a visitor costs almost nothing however many responses exist.
type Place={book:string,ref:string,hash:string}
type Tally=Place&{readers:number,people:number,open:number}
type Count={verses:number,read:number,mine:number,approved:number,open:number,chapters:number[][]}
type Scan={at:number,books:Map<string,Count>,read:Set<string>,verses:Map<string,Verse>,levels:Uint8Array,desk:Uint8Array,people:Map<string,Term[]>,plain:string}
let scan:{at:number,result:Promise<Scan>}|undefined
const changed=()=>{scan=undefined}
const shape=(books:Map<string,Count>,editor:boolean)=>({books:Object.fromEntries([...books].map(([code,b])=>[code,
  {verses:b.verses,read:b.read,mine:b.mine,approved:b.approved,...(editor?{open:b.open}:{}),chapters:editor?b.chapters:b.chapters.map(c=>c.slice(0,4))}]))})
// What editors have reviewed: every verse they responded to while they were
// editors, and every one where they decided a response. Stepping down leaves
// that work standing. What someone answered as a reader, before or after,
// stays a reader's answer. Pausing an account takes all of it out.
type Term={id:string,from:number,to:number}
async function terms(){
  const lines=await db.selectFrom('review_event').select(['detail','at']).where('feedback_id','is',null).where('action','=','role').orderBy('id').execute()
  const moves=new Map<string,{editor:boolean,at:number}[]>()
  for(const {detail,at} of lines){
    const {editor,reader}=JSON.parse(detail!) as {editor?:string,reader?:string},id=(editor??reader)!
    ;(moves.get(id)??moves.set(id,[]).get(id)!).push({editor:!!editor,at})
  }
  const {rows}=await sql<{id:string,role:string|null}>`SELECT id,role FROM user WHERE NOT coalesce(banned,0)
    AND (role IN ('editor','superadmin') OR id IN (SELECT value FROM json_each(${JSON.stringify([...moves.keys()])})))`.execute(db)
  const people=new Map<string,Term[]>()
  for(const {id,role} of rows){
    const list:Term[]=[],past=moves.get(id)??[]
    // An editor from before these lines were kept has been one from the start.
    let from:number|undefined=past[0]?.editor?undefined:0
    for(const {editor,at} of past){
      if(editor)from??=at
      else if(from!==undefined){list.push({id,from,to:at});from=undefined}
    }
    // The owner's role comes from the settings and leaves no line.
    if(canApprove(role))list.push({id,from:from??past.at(-1)!.at,to:Infinity})
    people.set(id,list)
  }
  return people
}
const asEditor=(list:Term[]|undefined,at:number)=>!!list?.some(t=>at>=t.from&&at<t.to)
async function editorsWork(){
  const people=await terms()
  const lists=await Promise.all([...people.values()].flat().map(({id,from,to})=>{
    const find=db.selectFrom('feedback').select(['book','ref','hash']).where('user_id','=',id).where('created','>=',from).where('status','!=','withdrawn')
    return (to<Infinity?find.where('created','<',to):find).execute()
  }))
  const decided=await db.selectFrom('feedback').select(['book','ref','hash']).distinct().where(issue).where('status','in',['accepted','changed','declined','duplicate'])
    .where(sql<boolean>`decided_by IN (SELECT id FROM user WHERE NOT coalesce(banned,0))`).execute()
  return {people,work:[...lists.flat(),...decided]}
}
async function tally():Promise<Scan>{
  const at=Date.now()
  // Pausing an account also takes its reviews out of the count.
  const {rows}=await sql<Tally>`SELECT book,ref,hash,sum(user_id!='') AS readers,sum(kind!='ok' AND status='open') AS open,
    count(DISTINCT CASE WHEN user_id!='' AND user_id NOT IN (SELECT id FROM user WHERE banned) THEN user_id END) AS people
    FROM feedback WHERE status!='withdrawn' GROUP BY book,ref,hash`.execute(db)
  // Only editors can sign. A check stands after its signer steps down, and
  // not while the account is paused.
  const signs=await db.selectFrom('signoff').innerJoin('user','user.id','signoff.user_id').select(['book','ref','hash','signoff.role as role','user_id'])
    .where(eb=>eb.or([eb('user.banned','is',null),eb('user.banned','=',0)])).execute()
  const read=new Set<string>(),waiting=new Map<string,number>(),verses=new Map<string,Verse>()
  for(const r of rows){
    if(stale(r))continue
    const key=r.book+' '+r.ref
    if(r.readers>0)read.add(key)
    if(r.open)waiting.set(key,r.open)
    verses.set(key,{readers:r.people,editor:false,open:r.open})
  }
  const {people,work}=await editorsWork()
  for(const w of [...work,...signs]){
    if(stale(w))continue
    const key=w.book+' '+w.ref,verse=verses.get(key)
    if(verse)verse.editor=true;else verses.set(key,{readers:0,editor:true,open:0})
  }
  const levels=blank(),desk=blank()
  for(const [key,verse] of verses){
    const [code,ref]=key.split(' '),i=place(code,ref)
    levels[i]=levelOf(verse);desk[i]=levelOf(verse,true)
  }
  // Approval needs both checks, by two different people, on the current wording.
  const approved=new Set<string>(),checks=new Map<string,Map<string,Set<string>>>()
  for(const s of signs){
    if(stale(s))continue
    const key=s.book+' '+s.ref
    const byRole=checks.get(key)??checks.set(key,new Map()).get(key)!
    ;(byRole.get(s.role)??byRole.set(s.role,new Set()).get(s.role)!).add(s.user_id)
  }
  for(const [key,byRole] of checks){
    const khmer=byRole.get('khmer'),source=byRole.get('source')
    if(khmer&&source&&new Set([...khmer,...source]).size>1)approved.add(key)
  }
  const books=new Map<string,Count>()
  for(const {code,verses} of catalog){
    const total:Count={verses,read:0,mine:0,approved:0,open:0,chapters:[]}
    total.chapters=sizes.get(code)!.map((size,index)=>{
      // Verses, read by anyone, read by this person, approved, waiting for an editor.
      const count=[size,0,0,0,0]
      for(let v=1;v<=size;v++){
        const key=code+' '+(index+1)+':'+v
        if(read.has(key))count[1]++
        if(approved.has(key))count[3]++
        count[4]+=waiting.get(key)??0
      }
      total.read+=count[1];total.approved+=count[3];total.open+=count[4]
      return count
    })
    books.set(code,total)
  }
  return {at,books,read,verses,levels,desk,people,plain:JSON.stringify({...shape(books,false),level:'reader',reviewed:pack(levels)})}
}
async function progress(user:Person|null){
  if(!scan||Date.now()-scan.at>15000)scan={at:Date.now(),result:tally()}
  const base=await scan.result
  if(!user)return base.plain
  // A person's own marks are few and are read fresh, so they show at once.
  const rows=(await db.selectFrom('feedback').select(['book','ref','hash','kind','status','created']).where('user_id','=',user.id).where('status','!=','withdrawn').execute()).filter(r=>!stale(r))
  const mine=new Set(rows.map(r=>r.book+' '+r.ref))
  const editor=canApprove(user.role)
  const levels=(editor?base.desk:base.levels).slice(),opened=new Map<string,number>(),late=new Map<string,number>(),told=new Set<string>()
  for(const r of rows){
    const key=r.book+' '+r.ref,open=r.kind!=='ok'&&r.status==='open'?1:0
    if(open)opened.set(key,(opened.get(key)??0)+1)
    // An answer from when they were not an editor leaves the verse to do.
    if(open||!editor||asEditor(base.people.get(user.id),r.created))told.add(key)
    // Sent since the shared count was made.
    if(r.created>=base.at)late.set(key,(late.get(key)??0)+open)
  }
  for(const key of mine){
    const [code,ref]=key.split(' '),verse=base.verses.get(key)??{readers:0,editor:false,open:0},own=opened.get(key)??0
    // Someone else has to decide an editor's own suggestion, so it does not
    // wait for them.
    const now={readers:verse.readers+(late.has(key)?1:0),editor:verse.editor||(editor&&late.has(key)),open:verse.open+(late.get(key)??0)}
    levels[place(code,ref)]=levelOf(now,editor&&now.open>own)|(told.has(key)?answered:0)
  }
  const guide={level:editor?'editor':'reader',reviewed:pack(levels),busy:busyFor(user.id,editor)}
  const books=new Map(base.books)
  for(const key of mine){
    const [code,ref]=key.split(' '),chapter=Number(ref.split(':')[0])-1
    let book=books.get(code)!
    if(book===base.books.get(code))books.set(code,book={...book,chapters:book.chapters.map(c=>c.slice())})
    book.chapters[chapter][2]++;book.mine++
    // The shared count may be a few seconds behind this person's newest mark.
    if(!base.read.has(key)){book.chapters[chapter][1]++;book.read++}
  }
  return {...shape(books,editor),...guide}
}

export async function discovery(res:ServerResponse){
  const response=await auth.handler(new Request(issuer+'/.well-known/oauth-authorization-server',{headers:{host:new URL(issuer).host}}))
  if(!response.ok)return send(res,503,{error:'unavailable'})
  const meta=await response.json() as Record<string,unknown>
  // Only advertise endpoints exposed by the allowlist below.
  for(const key of Object.keys(meta))if(key.startsWith('introspection_')||key.startsWith('dpop_')||key.endsWith('_signing_alg_values_supported'))delete meta[key]
  meta.revocation_endpoint_auth_methods_supported=meta.token_endpoint_auth_methods_supported
  send(res,200,meta)
}

// OAuth clients exchange codes directly, without browser cookies or a
// same-origin header. Keep this exception away from all account endpoints.
async function oauth(req:IncomingMessage,res:ServerResponse,path:string){
  const route=path.slice('/api/auth/oauth2/'.length)
  const machine=['register','token','revoke'].includes(route)
  const headers=fromNodeHeaders(req.headers)
  let target=loginOrigin+req.url
  let body:string|undefined
  if(route==='authorize'&&req.method==='GET'){
    const url=new URL(target),query=url.searchParams
    const invalid=(error_description:string)=>send(res,400,{error:'invalid_request',error_description})
    if(query.getAll('redirect_uri').length!==1||!query.get('redirect_uri'))return invalid('A single redirect_uri is required.')
    if(query.getAll('code_challenge_method').length!==1||query.get('code_challenge_method')!=='S256'||
       query.getAll('code_challenge').length!==1||!query.get('code_challenge'))return invalid('PKCE requires a code_challenge and code_challenge_method=S256.')
    // RFC 8707 §2 permits a predefined default. Bind it before signing the
    // login/consent request, so even clients omitting resource get one audience.
    if(!query.has('resource'))query.set('resource',loginOrigin+'/mcp')
    if(query.getAll('resource').length!==1||!query.get('resource'))return invalid('Provide a single nonempty resource.')
    target=url.href
  }else if(req.method==='POST'&&machine){
    headers.delete('cookie')
    if(route==='register'){
      const input=await read(req)
      if(!Array.isArray(input.redirect_uris)||!input.redirect_uris.length||input.redirect_uris.length>8)fail(400,'invalid_redirect_uri')
      if((input.redirect_uris as unknown[]).some(uri=>typeof uri!=='string'||!/^https?:\/\//i.test(uri)))fail(400,'invalid_redirect_uri')
      // Never use a client-supplied display name as proof of its identity.
      // Omit client-controlled URLs, privileges and server-side fetch options.
      const {redirect_uris,token_endpoint_auth_method,grant_types,response_types,scope,application_type}=input
      body=JSON.stringify({redirect_uris,token_endpoint_auth_method,grant_types,response_types,scope,application_type,require_pkce:true})
    }else{
      if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers['content-type']||''))fail(415,'form')
      let size=0
      const parts:Buffer[]=[]
      for await(const part of req){
        size+=part.length
        if(size>16384)fail(413,'large')
        parts.push(part)
      }
      body=Buffer.concat(parts).toString()
    }
  }else if(req.method==='POST'&&route==='consent'){
    if(req.headers.origin!==loginOrigin)fail(403,'origin')
    const {accept,oauth_query,accountId}=await read(req)
    if(!accountId||(await person(req.headers))?.id!==accountId)fail(403,'account_changed')
    if(typeof accept!=='boolean'||typeof oauth_query!=='string')fail(400,'invalid_request')
    body=JSON.stringify({accept,oauth_query})
  }else return fail(404,'route')
  headers.delete('content-length');headers.delete('transfer-encoding')
  return relay(res,await auth.handler(new Request(target,{method:req.method,headers,body})))
}

// The sign-in library mounts many routes. Only the ones these sites call are
// reachable, each with exactly the fields it needs and a bounded body.
const authGets=new Set(['/error','/admin/list-users'])
const sends=new Map<string,[number,number]>()
async function signIn(req:IncomingMessage,res:ServerResponse,route:string,here:{origin:string}){
  let body:string|undefined,moved:Record<string,string>|undefined
  if(route==='/sign-in/reviewer'){
    if(!reviewerEnabled||here.origin!==loginOrigin)return fail(404,'route')
    if(await person(req.headers))return fail(409,'signed_in')
  }
  if(route.startsWith('/admin/')||route==='/update-user'||route==='/delete-user'){
    // Check the raw identity even after the demo configuration is rotated.
    const session=await auth.api.getSession({headers:fromNodeHeaders(req.headers)})
    if(session&&isReviewer(session.user.email))return fail(403,'read_only')
  }
  if(req.method==='GET'){
    if(!authGets.has(route)&&!/^\/callback\/[a-z]+$/.test(route))fail(404,'route')
  }else{
    const input=await read(req)
    const string=(value:unknown,max:number)=>typeof value==='string'&&value.length<=max?value:fail(400,'text')
    let shaped:Record<string,unknown>
    if(route==='/sign-in/reviewer'){
      shaped={username:string(input.username,80).trim(),password:string(input.password,128)}
    }else if(route==='/email-otp/send-verification-otp'){
      const email=string(input.email,254).trim().toLowerCase()
      if(isReviewer(email))fail(400,'email')
      // A mailbox receives a few codes an hour however many places ask.
      const now=Date.now(),[count,since]=sends.get(email)??[0,now]
      const fresh=now-since>3600000
      if(!fresh&&count>=10)fail(429,'slow')
      if(sends.size>20000)sends.clear()
      sends.set(email,fresh?[1,now]:[count+1,since])
      shaped={email,type:'sign-in'}
    }else if(route==='/sign-in/email-otp'){
      const email=string(input.email,254).trim().toLowerCase()
      if(isReviewer(email))fail(400,'email')
      shaped={email,otp:string(input.otp,12)}
    }else if(route==='/sign-in/social'){
      const callbackURL=string(input.callbackURL,4096)
      if(!providers.includes(input.provider as string)||!callbackURL.startsWith(here.origin+'/'))fail(400,'provider')
      // Only homepage sign-ins go to the reader. Keep passage and consent URLs intact.
      const home=here.origin===origins.site&&['/','/index.html'].includes(new URL(callbackURL).pathname)
      shaped={provider:input.provider,callbackURL:home?origins.reader+'/':callbackURL}
    }else if(route==='/update-user')shaped={name:visible(string(input.name,200)).slice(0,60)}
    else if(route==='/delete-user'||route==='/sign-out')shaped={}
    else if(route==='/admin/set-role'||route==='/admin/ban-user'||route==='/admin/unban-user'){
      const userId=string(input.userId,64)
      // The owner's role comes from the server's settings alone.
      const target=await db.selectFrom('user').select(['role','email']).where('id','=',userId).executeTakeFirst()
      if(!target||target.role==='superadmin'||(route==='/admin/set-role'&&isReviewer(target.email)))fail(403,'owner')
      if(route==='/admin/set-role'){
        shaped={userId,role:input.role==='editor'?'editor':input.role==='user'?'user':fail(400,'role')}
        if((shaped.role==='editor')!==(target!.role==='editor'))moved={[shaped.role==='editor'?'editor':'reader']:userId}
      }
      else shaped=route==='/admin/ban-user'&&input.banReason?{userId,banReason:string(input.banReason,200)}:{userId}
    }else return fail(404,'route')
    body=JSON.stringify(shaped)
  }
  const headers=fromNodeHeaders(req.headers)
  headers.delete('content-length');headers.delete('transfer-encoding')
  const response=await auth.handler(new Request(here.origin+req.url,{method:req.method,headers,body}))
  // Only what someone answers while they are an editor is an editor's review.
  if(moved&&response.ok)await event(db,null,'','',(await person(req.headers))?.id??'','role',moved)
  // A pause, or its end, changes whose reviews count.
  if(route.startsWith('/admin/')&&req.method==='POST'&&response.ok)changed()
  return relay(res,response)
}
async function relay(res:ServerResponse,response:Response){
  res.statusCode=response.status
  response.headers.forEach((value,name)=>{if(name!=='set-cookie')res.setHeader(name,value)})
  const cookies=response.headers.getSetCookie()
  if(cookies.length)res.setHeader('Set-Cookie',cookies)
  res.setHeader('Cache-Control','no-store')
  res.end(Buffer.from(await response.arrayBuffer()))
}

export async function api(req:IncomingMessage,res:ServerResponse,path:string,here:{origin:string}){
  const write=req.method==='POST'
  try{
    if(req.method!=='GET'&&!write)fail(405,'method')
    if(here.origin===loginOrigin&&path.startsWith('/api/auth/oauth2/'))return await oauth(req,res,path)
    // Browsers attach Origin to every cross-site POST. Requiring this site's
    // own value keeps another page from acting with a visitor's cookie.
    if(write&&req.headers.origin!==here.origin)fail(403,'origin')
    if(path.startsWith('/api/auth/'))return await signIn(req,res,path.slice(9),here)
    const query=new URL(req.url!,here.origin).searchParams
    const user=await person(req.headers)
    const signedIn=()=>user??fail(401,'signin')
    const editor=()=>canApprove(signedIn().role)?user!:fail(403,'editor')
    const route=req.method+' '+path
    if(route==='GET /api/me')return send(res,200,{accounts:true,user:user&&publicUser(user),...(user&&isReviewer(user.email)?{studyDemo:true}:{}),turnstile:turnstileSite,providers,sites:origins,limited:mail.limited})

    if(user&&isReviewer(user.email))return fail(403,'read_only')
    if(route==='GET /api/saved')return send(res,200,await savedList(signedIn().id))
    if(route==='POST /api/saved'){
      const me=signedIn()
      spend(me.id)
      const {changes}=await read(req,262144)
      if(!Array.isArray(changes)||changes.length>6000)fail(400,'changes')
      const now=Date.now()
      await db.transaction().execute(async trx=>{
        for(const change of changes as unknown[]){
          if(!Array.isArray(change))fail(400,'changes')
          const [book,ref,at,gone]=change as unknown[]
          if(!Number.isSafeInteger(at)||(at as number)<0)fail(400,'changes')
          // A device may still hold a place from an older numbering. Skip it
          // and keep the rest.
          if(typeof book!=='string'||typeof ref!=='string'||!wording.get(book)?.has(ref))continue
          // The newest choice wins. A clock set ahead cannot outrank later changes for long.
          await sql`INSERT INTO saved(user_id,book,ref,at,gone) VALUES(${me.id},${book},${ref},${Math.min(at as number,now)},${gone?1:0})
            ON CONFLICT(user_id,book,ref) DO UPDATE SET at=excluded.at,gone=excluded.gone WHERE excluded.at>saved.at`.execute(trx)
        }
      })
      return send(res,200,await savedList(me.id))
    }

    if(route==='GET /api/notes'){
      const rows=await db.selectFrom('note').select(['book','ref','body','hash','at']).where('user_id','=',signedIn().id).execute()
      return send(res,200,{notes:rows.map(r=>[r.book,r.ref,r.body,r.hash,r.at])})
    }
    if(route==='POST /api/notes'){
      const me=signedIn()
      spend(me.id)
      const {book,ref,body,at,hash}=await read(req)
      const current=verse(book,ref)
      if(typeof body!=='string'||body.length>5000||!Number.isSafeInteger(at))fail(400,'note')
      // A note written offline names the wording it was written beside.
      const beside=typeof hash==='string'&&/^[0-9a-f]{64}$/.test(hash)?hash:current.hash
      // The limit counts notes with text. Editing or removing one always works.
      const existing=await db.selectFrom('note').select('body').where('user_id','=',me.id).where('book','=',book as string).where('ref','=',ref as string).executeTakeFirst()
      if(body&&!existing?.body){
        const {n}=await db.selectFrom('note').select(sql<number>`count(*)`.as('n')).where('user_id','=',me.id).where('body','!=','').executeTakeFirstOrThrow()
        if(n>=3000)fail(409,'full')
      }
      // An empty note is kept as a marker, so the deletion reaches other devices.
      await sql`INSERT INTO note(user_id,book,ref,body,hash,at) VALUES(${me.id},${book},${ref},${body},${beside},${Math.min(at as number,Date.now())})
        ON CONFLICT(user_id,book,ref) DO UPDATE SET body=excluded.body,hash=excluded.hash,at=excluded.at WHERE excluded.at>note.at`.execute(db)
      const row=await db.selectFrom('note').select(['book','ref','body','hash','at']).where('user_id','=',me.id).where('book','=',book as string).where('ref','=',ref as string).executeTakeFirstOrThrow()
      return send(res,200,{note:[row.book,row.ref,row.body,row.hash,row.at]})
    }

    if(route==='GET /api/review/catalog')return send(res,200,{books:catalog,categories,flags,flagKinds:kinds})
    if(route==='GET /api/review/progress')return send(res,200,await progress(user))
    if(route==='GET /api/review/passage'){
      const book=query.get('book')||'',number=Number(query.get('chapter'))
      if(!sizes.get(book)?.[number-1])fail(404,'chapter')
      let rest=''
      if(user){
        // Every reference in a chapter sorts between "3:" and "3;", which the index can follow.
        let find=db.selectFrom('feedback').selectAll().where('book','=',book).where('ref','>=',number+':').where('ref','<',number+';').where('status','!=','withdrawn')
        if(!canApprove(user.role))find=find.where('user_id','=',user.id)
        const rows=await find.orderBy('created').execute()
        const current=rows.filter(r=>!stale(r))
        rest+=',"mine":'+JSON.stringify(current.filter(r=>r.user_id===user.id).map(own))
        if(canApprove(user.role)){
          const names=new Map((await db.selectFrom('user').select(['id','name']).where('id','in',[...new Set(current.map(r=>r.user_id).filter(Boolean)),'']).execute()).map(u=>[u.id,u.name]))
          // The same rule as the chapter map: a paused account's checks do not count.
          const signs=await db.selectFrom('signoff').innerJoin('user','user.id','signoff.user_id').select(['ref','hash','signoff.role as role','user_id'])
            .where('book','=',book).where('ref','>=',number+':').where('ref','<',number+';')
            .where(eb=>eb.or([eb('user.banned','is',null),eb('user.banned','=',0)])).execute()
          rest+=',"all":'+JSON.stringify(current.map(r=>({...own(r),...desk(r),author:author(r.user_id,names.get(r.user_id)??null),mine:r.user_id===user.id})))
            +',"signoffs":'+JSON.stringify(signs.filter(s=>!stale({book,...s})).map(s=>({ref:s.ref,role:s.role,by:s.user_id.slice(0,8),mine:s.user_id===user.id})))
        }
      }
      return send(res,200,'{"passage":'+chapter(book,number)+rest+'}')
    }
    if(route==='POST /api/review/feedback'){
      const me=signedIn()
      spend(me.id)
      const input=await read(req)
      const {book,ref,kind}=input as {book:string,ref:string,kind:string}
      const current=verse(book,ref)
      // The text may have been revised since the page loaded.
      if(input.hash!==current.hash)fail(409,'changed')
      if(!['ok','issue','suggestion'].includes(kind))fail(400,'kind')
      const day=await db.selectFrom('feedback').select(sql<number>`count(*)`.as('n')).where('user_id','=',me.id).where('created','>',Date.now()-86400000).executeTakeFirstOrThrow()
      if(day.n>=400)fail(429,'daily')
      let category:string|null=null,comment:string|null=null,proposal:string|null=null,start:number|null=null,end:number|null=null,renewed:string|undefined
      if(kind==='ok'){
        const existing=await db.selectFrom('feedback').selectAll().where('user_id','=',me.id).where('book','=',book).where('ref','=',ref)
          .where('hash','=',current.hash).where('kind','=','ok').where('status','!=','withdrawn').executeTakeFirst()
        // Someone who answered as a reader and is now an editor may say it again.
        const again=existing&&canApprove(me.role)&&!asEditor((await terms()).get(me.id),existing.created)
        if(existing&&!again)return send(res,200,{feedback:own(existing)})
        renewed=existing?.id
      }else{
        if(input.category!==undefined&&input.category!==null)category=categories.includes(input.category as string)?input.category as string:fail(400,'category')
        if(input.comment)comment=text(input.comment,2000)||null
        if(kind==='issue'){
          if(!category)fail(400,'category')
          // "Something else" and a claim about meaning need words to act on.
          if((category==='meaning'||category==='other')&&(comment?.length??0)<3)fail(400,'comment')
        }else{
          proposal=text(input.proposal,current.km.length*3+400)
          // A change of spacing alone is a spelling matter. Anything else must read differently.
          if(!visible(proposal)||proposal===current.km||(category!=='spelling'&&visible(proposal)===visible(current.km)))fail(400,'proposal')
        }
        if(input.start!==undefined&&input.start!==null){
          start=input.start as number;end=input.end as number
          if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=end!||end!>current.km.length)fail(400,'range')
        }
      }
      const now=Date.now(),row:Feedback={id:randomUUID(),user_id:me.id,book,ref,hash:current.hash,km:current.km,snapshot:snapshot(book),
        kind:kind as Feedback['kind'],category,comment,proposal,start,end,status:'open',decided_by:null,decided_at:null,reason:null,final:null,duplicate_of:null,created:now,updated:now}
      await db.transaction().execute(async trx=>{
        if(renewed)await trx.updateTable('feedback').set({status:'withdrawn',updated:now}).where('id','=',renewed).execute()
        await trx.insertInto('feedback').values(row).execute()
        // Reporting a problem replaces an earlier "reads well" on the same wording.
        if(kind!=='ok')await trx.updateTable('feedback').set({status:'withdrawn',updated:now}).where('user_id','=',me.id).where('book','=',book).where('ref','=',ref)
          .where('hash','=',current.hash).where('kind','=','ok').where('status','=','open').execute()
        await event(trx,row.id,book,ref,me.id,'submit',{kind,category})
      })
      hold(me.id,canApprove(me.role),book,ref)
      return send(res,201,{feedback:own(row)})
    }
    if(route==='POST /api/review/withdraw'){
      const me=signedIn()
      spend(me.id)
      const {id}=await read(req)
      const row=await db.selectFrom('feedback').selectAll().where('id','=',String(id)).where('user_id','=',me.id).executeTakeFirst()??fail(404,'feedback')
      if(row.status!=='open')fail(409,'decided')
      await db.transaction().execute(async trx=>{
        // An editor may have decided it in the moment since it was read.
        const done=await trx.updateTable('feedback').set({status:'withdrawn',updated:Date.now()}).where('id','=',row.id).where('status','=','open').executeTakeFirst()
        if(!done.numUpdatedRows)fail(409,'decided')
        await event(trx,row.id,row.book,row.ref,me.id,'withdraw')
      })
      changed()
      return send(res,200,{feedback:own({...row,status:'withdrawn'})})
    }
    if(route==='GET /api/review/mine'){
      const rows=await db.selectFrom('feedback').selectAll().where('user_id','=',signedIn().id).where('status','!=','withdrawn').orderBy('created','desc').limit(500).execute()
      return send(res,200,{feedback:rows.map(own)})
    }

    if(route==='GET /api/review/queue'){
      editor()
      const status=query.get('status')||'open',book=query.get('book'),category=query.get('category')
      if(!statuses.includes(status))fail(400,'status')
      const offset=Math.max(0,Number(query.get('offset'))||0)
      // Only responses to the verses flagged for review first.
      const first=query.get('flagged')==='1'?sql<boolean>`(book||' '||ref) IN (SELECT value FROM json_each(${flagged}))`:null
      let find=db.selectFrom('feedback').selectAll().where(issue).where('status','=',status as Feedback['status'])
      if(book)find=find.where('book','=',book)
      if(category)find=find.where('category','=',category)
      if(first)find=find.where(first)
      // Waiting items oldest first. Decided ones by the latest decision.
      const page=await (status==='open'?find.orderBy('created'):find.orderBy('decided_at','desc')).limit(301).offset(offset).execute()
      const rows=page.slice(0,300)
      const ids=[...new Set(rows.map(r=>r.user_id).filter(Boolean)),'']
      const names=new Map((await db.selectFrom('user').select(['id','name']).where('id','in',ids).execute()).map(u=>[u.id,u.name]))
      // How many people read the same wording and found nothing wrong.
      const places=new Map<string,Set<string>>(),reads=new Map<string,number>()
      for(const r of rows)(places.get(r.book)??places.set(r.book,new Set()).get(r.book)!).add(r.ref)
      for(const [code,refs] of places){
        const agree=await db.selectFrom('feedback').select(['ref','hash',sql<number>`count(*)`.as('n')]).where('book','=',code).where('ref','in',[...refs])
          .where('kind','=','ok').where('status','!=','withdrawn').groupBy(['ref','hash']).execute()
        for(const a of agree)reads.set(code+' '+a.ref+' '+a.hash,a.n)
      }
      let tally=db.selectFrom('feedback').select(['status',sql<number>`count(*)`.as('n')]).where(issue)
      if(book)tally=tally.where('book','=',book)
      if(category)tally=tally.where('category','=',category)
      if(first)tally=tally.where(first)
      const counts=await tally.groupBy('status').execute()
      return send(res,200,{
        items:rows.map(r=>({...own(r),author:author(r.user_id,names.get(r.user_id)??null),mine:r.user_id===user!.id,readsWell:reads.get(r.book+' '+r.ref+' '+r.hash)??0,flagged:isFlagged(r.book,r.ref),
          current:wording.get(r.book)?.get(r.ref)?.km,...desk(r)})),
        counts:Object.fromEntries(counts.map(c=>[c.status,c.n])),more:page.length>300,
      })
    }
    if(route==='POST /api/review/decide'){
      const me=editor()
      spend(me.id)
      const input=await read(req),status=String(input.status)
      if(!['open','accepted','changed','declined','duplicate'].includes(status))fail(400,'status')
      const row=await db.selectFrom('feedback').selectAll().where('id','=',String(input.id)).executeTakeFirst()??fail(404,'feedback')
      if(row.kind==='ok'||row.status==='withdrawn')fail(409,'closed')
      // Another editor may have decided while this one was reading.
      if(input.was!==undefined&&input.was!==row.status)fail(409,'decided')
      // Nobody approves their own proposal.
      if(row.user_id===me.id&&(status==='accepted'||status==='changed'))fail(403,'own')
      const reason=input.reason?text(input.reason,1000):null
      let final:string|null=null,duplicate:string|null=null
      if(status==='changed'){
        final=text(input.final,row.km.length*3+400)
        // Compare with what readers see now. The response may predate a rewording.
        if(!visible(final)||final===(wording.get(row.book)?.get(row.ref)?.km??row.km))fail(400,'final')
      }
      if(status==='accepted'&&row.kind==='suggestion')final=row.proposal
      if(status==='declined'&&!reason)fail(400,'reason')
      if(status==='duplicate'){
        const target=await db.selectFrom('feedback').select(['id','book','ref']).where('id','=',String(input.duplicateOf)).executeTakeFirst()
        if(!target||target.id===row.id||target.book!==row.book||target.ref!==row.ref)fail(400,'duplicate')
        duplicate=target!.id
      }
      const now=Date.now(),open=status==='open'
      await db.transaction().execute(async trx=>{
        // Only if it still stands as this editor saw it.
        const done=await trx.updateTable('feedback').set({status:status as Feedback['status'],decided_by:open?null:me.id,decided_at:open?null:now,reason,final,duplicate_of:duplicate,updated:now})
          .where('id','=',row.id).where('status','=',row.status).executeTakeFirst()
        if(!done.numUpdatedRows)fail(409,'decided')
        await event(trx,row.id,row.book,row.ref,me.id,'decide',{from:row.status,to:status,reason,final,duplicate})
      })
      hold(me.id,true,row.book,row.ref)
      changed()
      return send(res,200,{feedback:own({...row,status:status as Feedback['status'],reason,final})})
    }
    if(route==='POST /api/review/signoff'){
      const me=editor()
      spend(me.id)
      const {book,ref,hash,role,on}=await read(req) as {book:string,ref:string,hash:string,role:string,on:boolean}
      const current=verse(book,ref)
      if(hash!==current.hash)fail(409,'changed')
      if(role!=='khmer'&&role!=='source')fail(400,'role')
      await db.transaction().execute(async trx=>{
        if(on)await sql`INSERT OR IGNORE INTO signoff(user_id,book,ref,hash,role,at) VALUES(${me.id},${book},${ref},${hash},${role},${Date.now()})`.execute(trx)
        else await trx.deleteFrom('signoff').where('user_id','=',me.id).where('book','=',book).where('ref','=',ref).where('hash','=',hash).where('role','=',role).execute()
        await event(trx,null,book,ref,me.id,on?'signoff':'unsign',{role,hash})
      })
      if(on)hold(me.id,true,book,ref)
      changed()
      return send(res,200,{ok:true})
    }
    // Accepted changes leave here for the translation workflow. Nothing on
    // this site edits the published text.
    if(route==='GET /api/review/export'){
      editor()
      const book=query.get('book')
      let find=db.selectFrom('feedback').selectAll().where(issue).where('status','in',['accepted','changed'])
      if(book)find=find.where('book','=',book)
      const rows=await find.orderBy('book').orderBy('decided_at').execute()
      let past=db.selectFrom('review_event as e').innerJoin('feedback as f','f.id','e.feedback_id').selectAll('e').where(sql<boolean>`f.kind!='ok'`).where('f.status','in',['accepted','changed'])
      if(book)past=past.where('f.book','=',book)
      const history=new Map<string,Tables['review_event'][]>()
      for(const e of await past.orderBy('e.at').execute())(history.get(e.feedback_id!)??history.set(e.feedback_id!,[]).get(e.feedback_id!)!).push(e)
      res.setHeader('Content-Disposition','attachment; filename="accepted-changes.json"')
      return send(res,200,{exported:new Date().toISOString(),changes:rows.map(r=>({
        id:r.id,verse:'ed8.'+r.book+'.'+r.ref.replace(':','.'),book:r.book,ref:r.ref,hash:r.hash,snapshot:r.snapshot,stale:stale(r),
        kind:r.kind,category:r.category,before:r.km,proposed:r.proposal,after:r.final,comment:r.comment,range:r.start===null?null:[r.start,r.end],
        status:r.status,reason:r.reason,proposer:r.user_id.slice(0,8),decidedBy:r.decided_by?.slice(0,8),decidedAt:r.decided_at&&new Date(r.decided_at).toISOString(),
        events:(history.get(r.id)??[]).map(e=>({action:e.action,actor:e.actor.slice(0,8),at:new Date(e.at).toISOString(),detail:e.detail&&JSON.parse(e.detail)})),
      }))})
    }
    fail(404,'route')
  }catch(error){
    if(res.headersSent)return res.end()
    if(error instanceof Problem)return send(res,error.status,{error:error.message})
    console.error('Request failed',path)
    send(res,500,{error:'server'})
  }
}
