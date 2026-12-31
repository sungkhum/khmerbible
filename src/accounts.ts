import {signInEmail} from './email.js'
import {purelymail} from './purelymail.js'
import {randomBytes} from 'node:crypto'
import {activeIdentity,isReviewer,reviewerEmail,reviewerLogin} from './reviewer.js'
import {provider,checkStudy,issuer} from './oauth.js'
import {betterAuth} from 'better-auth'
import {getMigrations} from 'better-auth/db/migration'
import {fromNodeHeaders} from 'better-auth/node'
import {admin,captcha,emailOTP} from 'better-auth/plugins'
import {createAccessControl} from 'better-auth/plugins/access'
import {defaultStatements,adminAc} from 'better-auth/plugins/admin/access'
import type {IncomingHttpHeaders} from 'node:http'
import {sql} from 'kysely'
import {open,migrate,copy} from './db.js'
import {sites,secure,origins} from './hosts.js'

// Loaded only when ACCOUNTS_DB names a database file. Without it the server
// stays the read-only reader it was, with no accounts and nothing to store.
const path=process.env.ACCOUNTS_DB!
const {db,sqlite}=open(path)
export {db}

const need=(name:string)=>{
  const value=process.env[name]
  if(!value&&secure)throw Error('Set '+name+' before opening sign-in')
  return value
}
// A local run without a secret signs people out on restart, which is fine.
const secret=need('AUTH_SECRET')||randomBytes(32).toString('hex')
if(secret.length<32)throw Error('Use an AUTH_SECRET of at least 32 characters')
// Cloudflare's published test keys always pass. They are for local work only.
export const turnstileSite=need('TURNSTILE_SITE_KEY')||'1x00000000000000000000AA'
const turnstileSecret=need('TURNSTILE_SECRET_KEY')||'1x0000000000000000000000000000000AA'
// Use one provider per request. Never retry a code through another provider.
const smtp=secure?purelymail(process.env):null
const mailFrom=smtp?'':need('MAIL_FROM')
const cloud=!smtp&&process.env.CLOUDFLARE_ACCOUNT_ID&&process.env.CLOUDFLARE_EMAIL_TOKEN
  ?{account:process.env.CLOUDFLARE_ACCOUNT_ID,token:process.env.CLOUDFLARE_EMAIL_TOKEN,api:process.env.CLOUDFLARE_API||'https://api.cloudflare.com/client/v4'}:null
const mailKey=smtp||cloud?'':need('RESEND_API_KEY')
const superadmin=process.env.SUPERADMIN_EMAIL?.trim().toLowerCase()
if(superadmin&&isReviewer(superadmin))throw Error('The reviewer identity is reserved for study access')
const hosts=[...sites.keys()]
// The three sites share one sign-in through a cookie on their parent domain.
const cookieDomain=process.env.COOKIE_DOMAIN||(origins.site&&origins.review?new URL(origins.site).hostname:'')

// Editors decide proposals. Only the superadmin manages people.
const ac=createAccessControl({...defaultStatements,proposal:['submit','approve']} as const)
const roles={
  user:ac.newRole({proposal:['submit']}),
  editor:ac.newRole({proposal:['submit','approve']}),
  superadmin:ac.newRole({...adminAc.statements,proposal:['submit','approve']}),
}
export const canApprove=(role:unknown)=>role==='editor'||role==='superadmin'
export const canAdmin=(role:unknown)=>role==='superadmin'

const social:Record<string,{clientId:string,clientSecret:string}>={}
for(const name of ['google','facebook']){
  const clientId=process.env[name.toUpperCase()+'_CLIENT_ID'],clientSecret=process.env[name.toUpperCase()+'_CLIENT_SECRET']
  if(clientId&&clientSecret)social[name]={clientId,clientSecret}
}
export const providers=Object.keys(social)

// Cloudflare's free plan delivers only to addresses verified in the account.
// The sign-in sheet says so while that holds, instead of promising a code.
export const mail={limited:false}
async function mailPlan(){
  if(!cloud)return
  try{
    const response=await fetch(cloud.api+'/accounts/'+cloud.account+'/email/sending/limits',{signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+cloud.token}})
    if(!response.ok)return
    const limited=(await response.json() as {result?:{recipient_mode?:string}}).result?.recipient_mode==='verified_only'
    if(limited&&!mail.limited)console.error('Sign-in mail reaches verified addresses only until the Cloudflare account is on Workers Paid')
    mail.limited=limited
  }catch{}
}
if(smtp){
  // Check delivery credentials without blocking the reader or sending mail.
  mail.limited=true
  const check=()=>smtp.verify().then(()=>{
    mail.limited=false
    console.info('Purelymail SMTP ready')
  }).catch(error=>{
    const code=error?.code
    const reason=['EAUTH','ETIMEDOUT','ECONNECTION','EDNS','ESOCKET','ETLS'].includes(code)?code:'connection'
    console.error('Purelymail SMTP check failed',reason)
    if(code!=='EAUTH')setTimeout(check,300000).unref()
  })
  void check()
}else if(cloud){
  await mailPlan()
  setInterval(mailPlan,900000).unref()
}

// Never await the send inside a request. A slow provider would reveal which
// addresses exist and hold the connection open.
async function sendCode(email:string,otp:string){
  if(!secure&&(!mailFrom||!(cloud||mailKey))){
    console.error('Sign-in code for',email,otp)
    return
  }
  const message=signInEmail(otp)
  if(smtp)return smtp.send(email,message)
  const post=(url:string,key:string,body:object)=>fetch(url,{
    method:'POST',signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body),
  })
  if(!cloud){
    const response=await post('https://api.resend.com/emails',mailKey!,{from:mailFrom,to:[email],...message})
    if(!response.ok)console.error('Sign-in mail was not accepted',response.status)
    return
  }
  const attachments=message.attachments.map(image=>({...image,type:'image/png',disposition:'inline'}))
  const response=await post(cloud.api+'/accounts/'+cloud.account+'/email/sending/send',cloud.token,{from:mailFrom,to:email,...message,attachments})
  const answer=await response.json().catch(()=>null) as {success?:boolean,errors?:{code?:number}[],result?:{permanent_bounces?:unknown[],suppressed_recipients?:unknown[]}}|null
  if(response.ok&&answer?.success){
    // Accepted is not delivered. Say so when Cloudflare already knows.
    if(answer.result?.permanent_bounces?.length||answer.result?.suppressed_recipients?.length)console.error('Sign-in mail was not delivered')
    return
  }
  const code=answer?.errors?.[0]?.code
  console.error('Sign-in mail was not accepted',response.status,code||'')
  if(code===10208)mail.limited=true
}

export const auth=betterAuth({
  appName:'Khmer Bible',
  secret,
  basePath:'/api/auth',
  baseURL:{allowedHosts:hosts,protocol:secure?'https':'http',fallback:[...sites.values()][0].origin},
  trustedOrigins:[...sites.values()].map(s=>s.origin),
  database:{db,type:'sqlite',transaction:true},
  telemetry:{enabled:false},
  // No passwords to steal, reuse or reset. People sign in with a mailed code
  // or with an identity they already hold.
  emailAndPassword:{enabled:false},
  socialProviders:social,
  // A provider's sign-in joins an existing account only when the provider
  // vouches for the address.
  account:{accountLinking:{enabled:true}},
  session:{expiresIn:60*60*24*90,updateAge:60*60*24},
  user:{deleteUser:{enabled:true,afterDelete:async user=>{await forget(user.id)}}},
  rateLimit:{
    enabled:true,storage:'memory',window:60,max:120,
    // Phone carriers put many people behind one address. Keep these looser
    // than the library's defaults and let the challenge carry the load.
    // The internal check runs inside the already rate-limited MCP route.
    // A single Better Auth bucket here would merge every client's requests.
    customRules:{'/check-study':false,'/sign-in/reviewer':{window:60,max:10},'/email-otp/send-verification-otp':{window:600,max:30},'/sign-in/email-otp':{window:600,max:60}},
  },
  advanced:{
    cookiePrefix:'kb',
    useSecureCookies:secure,
    crossSubDomainCookies:cookieDomain?{enabled:true,domain:cookieDomain}:undefined,
    // Set by this server for every request, so a visitor cannot forge it.
    ipAddress:{ipAddressHeaders:['x-client-ip']},
  },
  plugins:[
    provider,checkStudy,reviewerLogin,
    admin({ac,roles,defaultRole:'user',adminRoles:['superadmin']}),
    emailOTP({
      otpLength:6,expiresIn:600,allowedAttempts:5,storeOTP:'hashed',
      async sendVerificationOTP({email,otp}){sendCode(email,otp).catch(()=>console.error('Sign-in mail failed'))},
    }),
    // Every route that sends mail to an address a stranger typed.
    captcha({provider:'cloudflare-turnstile',secretKey:turnstileSecret,endpoints:['/email-otp/send-verification-otp'],
      allowedHostnames:secure?hosts.map(h=>h.split(':')[0]):undefined}),
  ],
})

// Personal data leaves with the account. Review responses stay, unsigned,
// because accepted wording may already be part of the text.
async function forget(id:string){
  await db.transaction().execute(async trx=>{
    await trx.deleteFrom('saved').where('user_id','=',id).execute()
    await trx.deleteFrom('note').where('user_id','=',id).execute()
    await trx.deleteFrom('signoff').where('user_id','=',id).execute()
    await trx.updateTable('feedback').set({user_id:''}).where('user_id','=',id).execute()
    await trx.updateTable('feedback').set({decided_by:''}).where('decided_by','=',id).execute()
    await trx.updateTable('review_event').set({actor:''}).where('actor','=',id).execute()
    await trx.deleteFrom('review_event').where('feedback_id','is',null).where('action','=','role').where('detail','in',[JSON.stringify({editor:id}),JSON.stringify({reader:id})]).execute()
  })
}

// With ACCOUNTS_BACKUPS set, a checked copy is taken before the tables are
// touched at startup and every hour after.
const copies=process.env.ACCOUNTS_BACKUPS
if(copies){
  const keep=()=>copy(sqlite,copies).catch(error=>console.error('The database copy failed',error instanceof Error?error.message:''))
  await keep()
  setInterval(keep,3600000).unref()
}
const {runMigrations}=await getMigrations(auth.options)
await runMigrations()
await migrate(db)
// Provision a dedicated study account before accepting logins. It has no
// mailbox, external identity, editor permissions or synced reader content.
if(reviewerEmail){
  const {internalAdapter}=await auth.$context
  if(!await internalAdapter.findUserByEmail(reviewerEmail)){
    await internalAdapter.createUser({email:reviewerEmail,name:'Study demo',emailVerified:false,role:'user'},{method:'admin'})
  }
}
// The address is taken before sign-up opens. Only its mailbox can claim it.
if(superadmin){
  const {internalAdapter}=await auth.$context
  const existing=await db.selectFrom('user').select(['id','role','emailVerified']).where('email','=',superadmin).executeTakeFirst()
  if(!existing)await internalAdapter.createUser({email:superadmin,name:'',emailVerified:false,role:'superadmin'},{method:'admin'})
  else if(existing.role!=='superadmin'){
    // Nobody has proved this mailbox yet. Drop any sign-in attached to the
    // row, so the role can only be reached through a mailed code.
    if(!existing.emailVerified){
      await sql`DELETE FROM session WHERE userId=${existing.id}`.execute(db)
      await sql`DELETE FROM account WHERE userId=${existing.id}`.execute(db)
    }
    await db.updateTable('user').set({role:'superadmin'}).where('id','=',existing.id).execute()
  }
  // One address holds the role. A former holder stays an editor.
  await db.updateTable('user').set({role:'editor'}).where('role','=','superadmin').where('email','!=',superadmin).execute()
}

export type Person={id:string,name:string,email:string,role:string}
export async function person(headers:IncomingHttpHeaders):Promise<Person|null>{
  const session=await auth.api.getSession({headers:fromNodeHeaders(headers)})
  if(!session||!activeIdentity(session.user))return null
  const {id,name,email}=session.user
  return {id,name,email,role:String((session.user as {role?:string}).role||'user')}
}

export async function authorized(header:string|undefined,resource:string){
  if(!header||!/^Bearer [^\s,]{1,1024}$/i.test(header))return false
  const response=await auth.handler(new Request(issuer+'/check-study',{
    headers:{authorization:header,'x-study-resource':resource,host:new URL(issuer).host}
  }))
  return response.ok&&await response.json()===true
}
