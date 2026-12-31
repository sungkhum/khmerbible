import test from 'node:test'
import assert from 'node:assert/strict'
import {signInEmail} from '../dist/email.js'
import {purelymail} from '../dist/purelymail.js'

const env={PURELYMAIL_USER:'login@example.test',PURELYMAIL_PASSWORD:'test-only'}

test('Purelymail is opt-in and partial settings never silently select a different provider',()=>{
  assert.equal(purelymail({}),null)
  for(const invalid of [{PURELYMAIL_PASSWORD:'test-only'},{PURELYMAIL_USER:env.PURELYMAIL_USER},
    {...env,PURELYMAIL_FROM:'a@example.test,b@example.test'}])
    assert.throws(()=>purelymail(invalid),/settings/)
})

test('SMTP verifies without sending and uses a single recipient and an authorized sender',async()=>{
  let verified=false
  const sent=[]
  const smtp=purelymail(env,options=>{
    assert.equal(options.host,'smtp.purelymail.com')
    assert.equal(options.port,587)
    assert.equal(options.secure,false)
    assert.equal(options.requireTLS,true)
    assert.equal(options.tls.minVersion,'TLSv1.2')
    assert.equal(options.disableFileAccess,true)
    assert.equal(options.disableUrlAccess,true)
    assert.deepEqual(options.auth,{user:env.PURELYMAIL_USER,pass:env.PURELYMAIL_PASSWORD})
    return {async verify(){verified=true},async sendMail(message){sent.push(message)}}
  })
  await smtp.verify()
  assert.equal(verified,true)
  assert.equal(sent.length,0)
  const message=signInEmail('012345')
  for(const invalid of ['a@example.test,b@example.test','a@example.test\r\nBcc: b@example.test'])
    await assert.rejects(smtp.send(invalid,message),/one recipient/)
  await smtp.send('reader@example.test',message)
  assert.deepEqual(sent,[{from:{name:'Khmer Bible',address:'contact@khmerbible.com'},
    to:{name:'',address:'reader@example.test'},...message,
    attachments:[{filename:'khmer-bible.png',cid:message.attachments[0].content_id,content:message.attachments[0].content,
      encoding:'base64',contentType:'image/png',contentDisposition:'inline'}]}])
})

test('a rejected SMTP send fails once without retrying',async()=>{
  let attempts=0
  const smtp=purelymail({...env,PURELYMAIL_FROM:'custom@example.test'},()=>({
    async sendMail({from}){attempts++;assert.equal(from.address,'custom@example.test');throw Error('rejected')}
  }))
  await assert.rejects(smtp.send('reader@example.test',signInEmail('123456')),/rejected/)
  assert.equal(attempts,1)
})
