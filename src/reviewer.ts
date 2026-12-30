import {createHash} from 'node:crypto'
import {APIError,createAuthEndpoint} from 'better-auth/api'
import {setSessionCookie} from 'better-auth/cookies'
import {z} from 'zod'

// Only the generated Better Auth password hash belongs on the server. A new
// hash selects a fresh, non-deliverable identity. Old sessions and access
// tokens are rejected even if their normal expiration is still in the future.
const hash=process.env.MCP_REVIEWER_PASSWORD_HASH?.trim()
if(hash&&!/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(hash))throw Error('Use the reviewer provisioning script to generate MCP_REVIEWER_PASSWORD_HASH')
const suffix='@mcp-review.invalid'
export const isReviewer=(email:string)=>email.toLowerCase().endsWith(suffix)
export const reviewerEmail=hash?'demo-'+createHash('sha256').update(hash).digest('hex').slice(0,32)+suffix:undefined
export const activeIdentity=(user:{email:string,role?:string|null,banned?:boolean|null})=>
  !user.banned&&(!isReviewer(user.email)||(user.email===reviewerEmail&&user.role==='user'))

// Never enable password sign-in for the reader, look up an account by a
// supplied address, or put credentials in a response body.
export const reviewerLogin={
  id:'study-reviewer',
  endpoints:{
    signInReviewer:createAuthEndpoint('/sign-in/reviewer',{
      method:'POST',body:z.object({username:z.string().max(80),password:z.string().min(1).max(128)}),
    },async ctx=>{
      if(!hash||!reviewerEmail)throw new APIError('NOT_FOUND')
      const valid=await ctx.context.password.verify({hash,password:ctx.body.password})
      if(!valid||ctx.body.username!=='reviewer')throw new APIError('UNAUTHORIZED')
      const entry=await ctx.context.internalAdapter.findUserByEmail(reviewerEmail)
      if(!entry||!activeIdentity(entry.user))throw new APIError('UNAUTHORIZED')
      const session=await ctx.context.internalAdapter.createSession(entry.user.id,true)
      if(!session)throw new APIError('UNAUTHORIZED')
      await setSessionCookie(ctx,{user:entry.user,session},true)
      return ctx.json({ok:true})
    }),
  },
}
