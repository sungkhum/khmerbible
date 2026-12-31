import {readFileSync} from 'node:fs'

// Include the mark with the message so opening a code needs no network request.
const logo={
  filename:'khmer-bible.png',content_id:'book@khmerbible.com',
  content:readFileSync(new URL('../brand/icons/icon-192.png',import.meta.url),'base64'),
}
export type EmailMessage={subject:string,text:string,html:string,attachments:typeof logo[]}

// Use the reader's blue theme. Inline the light colors so the message also
// works when a mail client removes the stylesheet or blocks the icon.
const font='-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,"Khmer Sangam MN","Noto Sans Khmer",sans-serif'
const table='role="presentation" border="0" cellpadding="0" cellspacing="0"'
const dark=`
.kb-page{background-color:#101622!important}
.kb-card{background-color:#141e30!important;border-color:#304059!important}
.kb-ink{color:#edf3ff!important}
.kb-muted{color:#b2c2df!important}
.kb-code{background-color:#1c3354!important;color:#8ac4ff!important}
.kb-note{border-color:#304059!important}`

function layout(title:string,content:string){
  return `<!doctype html>
<html lang="km">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${title}</title>
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (prefers-color-scheme:dark){${dark}}
${dark.replaceAll('.kb-','[data-ogsc] .kb-')}
@media (max-width:520px){
  .kb-outer{padding:16px 10px!important}
  .kb-card{padding:24px 18px!important}
  .kb-code{font-size:34px!important;letter-spacing:4px!important;padding-left:4px!important}
}
@media (max-width:310px){
  .kb-code{font-size:29px!important;letter-spacing:2px!important;padding-left:2px!important}
}
</style>
</head>
<body class="kb-page" style="margin:0;padding:0;background-color:#f5f7fc">
<table ${table} width="100%" class="kb-page" bgcolor="#f5f7fc" style="background-color:#f5f7fc">
<tr><td align="center" class="kb-outer" style="padding:32px 12px">
<!--[if mso]><table ${table} width="496"><tr><td><![endif]-->
<table ${table} width="100%" style="max-width:496px">
<tr><td class="kb-card" bgcolor="#ffffff" align="center" style='background-color:#ffffff;border:1px solid #dfe5ef;border-radius:20px;padding:32px 28px;font-family:${font};text-align:center'>
  <table ${table} align="center" style="margin:0 auto">
    <tr><td valign="middle" style="padding-right:12px"><img src="cid:${logo.content_id}" width="48" height="48" alt="" style="display:block;border:0"></td>
    <td align="left" valign="middle" style='font-family:${font}'>
      <div class="kb-ink" style="font-size:18px;font-weight:700;line-height:1.7;color:#18243c">ព្រះគម្ពីរខ្មែរ</div>
      <div class="kb-muted" lang="en" style="font-size:14px;line-height:1.5;color:#51617c">Khmer Bible</div>
    </td></tr>
  </table>
  ${content}
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`
}

export function signInEmail(otp:string):EmailMessage{
  if(!/^\d{6}$/.test(otp))throw Error('Expected a six-digit sign-in code')
  const title='លេខកូដចូលប្រើ'
  const expires='លេខកូដនេះប្រើបាន ១០ នាទី។'
  const expiresEn='This code expires in 10 minutes.'
  const note='បើអ្នកមិនបានស្នើសុំទេ សូមកុំអើពើនឹងសារនេះ។'
  const noteEn='If you didn’t request a code, ignore this email.'
  const text=`លេខកូដចូលប្រើព្រះគម្ពីរខ្មែររបស់អ្នកគឺ ${otp}
${expires} ${note}

Your Khmer Bible sign-in code is ${otp}
${expiresEn} ${noteEn}`
  const html=layout(title,`<h1 class="kb-ink" style="margin:24px 0 0;font-size:25px;line-height:1.8;color:#18243c">${title}</h1>
  <p class="kb-muted" lang="en" style="margin:0 0 20px;font-size:17px;line-height:1.5;color:#51617c">Your sign-in code</p>
  <table ${table} width="100%">
    <tr><td class="kb-code" align="center" dir="ltr" bgcolor="#eaf1ff" style="padding:16px 0 16px 7px;background-color:#eaf1ff;border-radius:14px;color:#2056bb;font-family:Arial,sans-serif;font-size:42px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:7px;line-height:1.35;white-space:nowrap">${otp}</td></tr>
  </table>
  <p class="kb-ink" style="margin:18px 0 0;font-size:17px;line-height:1.9;color:#18243c">${expires}</p>
  <p class="kb-muted" lang="en" style="margin:0;font-size:15px;line-height:1.6;color:#51617c">${expiresEn}</p>
  <div class="kb-note" style="border-top:1px solid #dfe5ef;margin-top:22px;padding-top:18px">
    <p class="kb-muted" style="margin:0;font-size:15px;line-height:1.95;color:#51617c;text-wrap:balance">${note}</p>
    <p class="kb-muted" lang="en" style="margin:4px 0 0;font-size:14px;line-height:1.6;color:#51617c;text-wrap:balance">${noteEn}</p>
  </div>`)
  return {subject:otp+' · '+title+' ព្រះគម្ពីរខ្មែរ',text,html,attachments:[logo]}
}
