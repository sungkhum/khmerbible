import type {EmailMessage} from './email.js'
import {createTransport} from 'nodemailer'
import {z} from 'zod'

const mailbox=z.email()
export function purelymail(env:NodeJS.ProcessEnv,connect=createTransport){
  const {PURELYMAIL_USER:user,PURELYMAIL_PASSWORD:pass,PURELYMAIL_FROM:sender}=env
  if(!user&&!pass&&!sender)return null
  const address=sender||'contact@khmerbible.com'
  if(!user||!pass||!mailbox.safeParse(user).success||!mailbox.safeParse(address).success)
    throw Error('Check Purelymail sign-in mail settings')
  const smtp=connect({
    host:'smtp.purelymail.com',port:587,secure:false,requireTLS:true,tls:{minVersion:'TLSv1.2'},
    auth:{user,pass},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,
    disableFileAccess:true,disableUrlAccess:true,
  })
  return {
    verify:()=>smtp.verify(),
    async send(email:string,{subject,text,html,attachments}:EmailMessage){
      if(!mailbox.safeParse(email).success)throw Error('Expected one recipient')
      await smtp.sendMail({from:{name:'Khmer Bible',address},to:{name:'',address:email},subject,text,html,
        attachments:attachments.map(({filename,content_id,content})=>({
          filename,cid:content_id,content,encoding:'base64',contentType:'image/png',contentDisposition:'inline',
        })),
      })
    },
  }
}
