import test from 'node:test'
import assert from 'node:assert/strict'
import {signInEmail} from '../dist/email.js'

test('the Khmer and English sign-in email keeps the code intact even without images or styles',()=>{
  const {subject,text,html,attachments}=signInEmail('008619')
  assert.equal(subject,'008619 · លេខកូដចូលប្រើ ព្រះគម្ពីរខ្មែរ')
  const body=html.split('<body')[1].replace(/^[^>]*>|<[^>]*>/g,' ')
  assert.equal(body.match(/008619/g)?.length,1)
  for(const part of [text,body]){
    assert.match(part,/លេខកូដចូលប្រើ/)
    assert.match(part,/sign-in code/)
    assert.match(part,/\b008619\b/)
    assert.match(part,/១០ នាទី/)
    assert.match(part,/10 minutes/)
    assert.match(part,/សូមកុំអើពើ/)
    assert.match(part,/ignore this email/)
  }
  assert.match(html,/<html lang="km">/)
  assert.match(html,/lang="en"/)
  assert.match(html,/prefers-color-scheme:\s*dark/)
  assert.doesNotMatch(html,/<script|<form|href=|https?:/i)
  const [logo]=attachments
  assert.ok(html.includes('src="cid:'+logo.content_id+'"'))
  assert.ok(logo.content.startsWith('iVBORw0KGgo'))
})

test('only six digits may enter the subject and HTML',()=>{
  for(const bad of ['12345','1234567','<b>123456</b>','123456\r\nBcc: recipient@example.test'])
    assert.throws(()=>signInEmail(bad),/six-digit/)
})
