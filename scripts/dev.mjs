// Run the three sites on this machine with accounts and a throwaway database.
// Usage: npm run dev [port]. Browsers resolve *.localhost without setup.
//   reader  http://app.khmerbible.localhost:PORT
//   landing http://khmerbible.localhost:PORT
//   review  http://review.khmerbible.localhost:PORT
// Sign-in codes are printed here instead of being mailed. The address in
// SUPERADMIN_EMAIL, owner@example.test by default, signs in as superadmin.
import {spawn} from 'node:child_process'
import {mkdirSync} from 'node:fs'
const port=process.argv[2]||'8080',at=name=>'http://'+name+'khmerbible.localhost:'+port
mkdirSync('.dev',{recursive:true})
const env={
  SUPERADMIN_EMAIL:'owner@example.test',
  ...process.env,PORT:port,BIND:'127.0.0.1',DEV_PAGES:'1',
  PUBLIC_ORIGIN:at('app.'),SITE_ORIGIN:at(''),REVIEW_ORIGIN:at('review.'),ACCOUNTS_DB:'.dev/accounts-'+port+'.db',
}
console.error(['reader  '+at('app.'),'landing '+at(''),'review  '+at('review.')].join('\n'))
spawn(process.execPath,['dist/http.js'],{env,stdio:'inherit'}).on('exit',code=>process.exit(code??0))
