import {oauthProvider,getOAuthProviderApi} from '@better-auth/oauth-provider'
import {createAuthEndpoint} from 'better-auth/api'
import {activeIdentity} from './reviewer.js'
import {origins,sites} from './hosts.js'

// Each remote URL is a separate audience, including the original site address.
// All clients sign in at the same Khmer Bible origin.
export const loginOrigin=origins.site||origins.reader||[...sites.values()][0].origin
export const issuer=loginOrigin+'/api/auth'
export const scope='study:read'
export const scopes=[scope,'offline_access']
const resources=[...sites.values()].filter(s=>s.kind!=='review').map(s=>s.origin+'/mcp')
export const provider=oauthProvider({
  loginPage:'/connect/login',consentPage:'/connect/consent',
  scopes,resources,grantTypes:['authorization_code','refresh_token'],
  allowDynamicClientRegistration:true,allowUnauthenticatedClientRegistration:true,
  clientRegistrationDefaultScopes:scopes,clientRegistrationAllowedScopes:scopes,
  enforcePerClientResources:false,disableJwtPlugin:true,
  advertisedMetadata:{token_endpoint_auth_methods_supported:['none','client_secret_basic','client_secret_post']},
})

// Only called internally. The HTTP router never exposes this Better Auth route.
// Opaque tokens are checked against the live account and issuing session on
// every request. No profile or editor permissions cross into the study tools.
export const checkStudy={
  id:'check-study',
  endpoints:{checkStudy:createAuthEndpoint('/check-study',{method:'GET'},async ctx=>{
    const token=ctx.headers?.get('authorization')?.match(/^Bearer ([^\s,]+)$/i)?.[1]
    const resource=ctx.headers?.get('x-study-resource')
    if(!token||!resource||!resources.includes(resource))return false
    const grant=await getOAuthProviderApi(ctx,provider.options).requireActiveAccessToken(token)
    if(!grant.sub||!grant.sid||grant.cnf||grant.iss!==issuer||
      (Array.isArray(grant.aud)?grant.aud.length!==1||grant.aud[0]!==resource:grant.aud!==resource)||
      typeof grant.scope!=='string'||!grant.scope.split(' ').includes(scope))return false
    const user=await ctx.context.internalAdapter.findUserById(grant.sub)
    return !!user&&activeIdentity(user)
  })},
}
