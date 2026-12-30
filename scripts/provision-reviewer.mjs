// Keep both files outside the checkout. Never echo the password, accept it
// as an argument, or overwrite an existing set of credentials.
import {hashPassword} from 'better-auth/crypto'
import {randomBytes} from 'node:crypto'
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'

const parent=join(homedir(),'.config','khmerbible')
mkdirSync(parent,{mode:0o700,recursive:true})
const folder=mkdtempSync(join(parent,'mcp-review-'))
const password=randomBytes(24).toString('base64url')
const hash=await hashPassword(password)
const options={mode:0o600,flag:'wx'}
writeFileSync(join(folder,'server.env'),'MCP_REVIEWER_PASSWORD_HASH='+hash+'\n',options)
writeFileSync(join(folder,'review-details.txt'),`Khmer Bible — dedicated study demo
Login URL: https://khmerbible.com/connect/reviewer
Username: reviewer
Password: ${password}
Workspace: No tenant or workspace is required.

Use a fresh browser session. Start the Khmer Bible OAuth connection in ChatGPT. On KhmerBible.com choose “Reviewer sign-in” and enter the credentials above. Check the requesting site and choose “Allow”. Alternatively sign in at the login URL first, then connect in the same browser. No email code, registration or MFA is required.

All eight read-only tools use the same draft study library as other users. Try John 3:16 with the surrounding verses, Genesis 1:1 word 1, G3056 in John, John 1:34 edition comparisons and John 1:1 study questions. Private notes and editorial actions are unavailable. To sign out, return to the login URL and select “Sign out”.
`,options)
console.log('Private files saved in',folder)
