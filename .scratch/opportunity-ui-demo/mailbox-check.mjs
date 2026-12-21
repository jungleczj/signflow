import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {companyMailbox} from './mailbox.js';
import {getConversation,simulateReply,runNextAction,createManualReply} from './conversations.js';
import {replyRecipients,validateEmailDraft} from './email.js';
const file=process.argv.includes('--file'),out=new URL('./evidence/',import.meta.url).pathname;
const base=file?new URL('./preview.html',import.meta.url).href:'http://127.0.0.1:3107/';
const checks=[],errors=[],consoleErrors=[],unexpected=[];
async function check(name,fn){await fn();checks.push({name,status:'PASS'});}
await check('Envelope contract: reply-all excludes own address and Bcc; sent addresses are snapshots',()=>{
 const lead={id:'envelope',business:'Fictional Store',demoReplyCc:['partner@store.example.com'],contact:{name:'Demo Owner',email:'owner@store.example.com',verified:true}};
 const c=getConversation({marketKey:'envelope-contract',lead});simulateReply(c,'question');
 assert.equal(replyRecipients(c).cc,'');assert.equal(replyRecipients(c,'reply_all').cc,'partner@store.example.com');
 const d=c.nextAction.draft;Object.assign(d,replyRecipients(c,'reply_all'),{bcc:'private@northlinesigns.example.com',recipientEdited:true});
 assert.equal(runNextAction(c,c.nextAction.id).ok,false);d.reviewed=true;assert.equal(runNextAction(c,c.nextAction.id).ok,true);
 const sent=c.messages.at(-1);assert.equal(sent.envelope.from.address,companyMailbox.address);assert.deepEqual(sent.envelope.cc,['partner@store.example.com']);
 d.to='changed@store.example.com';assert.deepEqual(sent.envelope.to,['owner@store.example.com']);assert.equal(Object.isFrozen(sent.envelope),true);
 createManualReply(c);assert.equal(c.nextAction.draft.bcc,'');assert.equal(validateEmailDraft(c,c.nextAction.draft).ok,false);
 c.nextAction.draft.body='Human message';c.nextAction.draft.to='invalid';assert.equal(runNextAction(c,c.nextAction.id).ok,false);
});
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:900}});
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
page.on('request',r=>{const u=new URL(r.url());if(r.method()!=='GET'||!(u.href===base||['127.0.0.1','localhost','tile.openstreetmap.org'].includes(u.hostname)))unexpected.push(r.url());});
const row=id=>page.locator(`[data-schedule-task="${id}"]`);
const recipients=key=>page.locator(`[data-recipient-zone="${key}"] .recipient-address`).allTextContents().then(items=>items.join(', '));
async function setRecipients(key,text){const zone=page.locator(`[data-recipient-zone="${key}"]`);while(await zone.locator('.recipient-remove').count())await zone.locator('.recipient-remove').first().click();const id=key==='to'?'assistantTo':key==='cc'?'assistantCc':'assistantBcc';await page.locator('#'+id).fill(text);await page.locator('#'+id).press('Enter');}
async function close(){await page.locator('#assistantDone').click();await page.waitForFunction(()=>!document.querySelector('#aiAssistantDialog').open);}
try{
 await page.goto(base+'#follow-ups',{waitUntil:'networkidle'});await page.locator('#pauseAutomation').click();
 await check('Company settings are global, keep provider choice, and restore keyboard focus',async()=>{
  await page.locator('[data-nav="Settings"]').click();assert.equal(await page.locator('#mailboxTitle').textContent(),'Company mailbox');
  assert.match(await page.locator('.company-mailbox-identity').textContent(),/Northline Signs/);assert.match(await page.locator('.company-mailbox-identity').textContent(),/sales@northlinesigns.example.com/);
  assert.equal(await page.locator('#mailboxDialog input,#mailboxDialog form,#mailboxDialog a').count(),0);
  await page.locator('[data-provider="microsoft"]').click();assert.match(await page.locator('.mailbox-note').textContent(),/No sign-in/);
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#mailboxDialog').open);assert.equal(await page.locator('[data-nav="Settings"]').evaluate(e=>e===document.activeElement),true);
  await page.locator('[data-nav="Settings"]').click();assert.equal(await page.locator('[data-provider="microsoft"]').getAttribute('aria-pressed'),'true');
  await page.screenshot({path:out+'company-mailbox.png'});await page.locator('#closeMailbox').click();
 });
 await check('Conversation email headers expose sender, To, Cc, subject and time without mailbox setup',async()=>{
  await row('a2').click();assert.equal(await page.locator('#showMailbox').count(),0);
  assert.equal(await page.locator('.conversation-channels,#replyChannel').count(),0);
  await page.locator('.conversation-contact-details summary').click();assert.match(await page.locator('.conversation-contact-details').textContent(),/owen@aldercoffee.example.com/);assert.match(await page.locator('.conversation-contact-details').textContent(),/WhatsApp/);assert.match(await page.locator('.conversation-contact-details').textContent(),/555-0102/);
  await page.locator('#toggleFullHistory').click();assert.equal(await page.locator('.simple-mail-history .message-channel').filter({hasText:'WhatsApp'}).count(),2);
  const whatsapp=page.locator('[data-message-envelope$="whatsapp:incoming"]');await whatsapp.locator('summary').click();assert.match(await whatsapp.textContent(),/555-0102/);assert.match(await whatsapp.textContent(),/555-0199/);await page.locator('#aiAssistantDialog').evaluate(e=>e.scrollTop=0);await page.screenshot({path:out+'unified-conversation.png'});await page.locator('#toggleFullHistory').click();
  const incoming=page.locator('.mail-message.incoming .mail-envelope');await incoming.locator('summary').click();
  const text=await incoming.textContent();assert.match(text,/owen@aldercoffee.example.com/);assert.match(text,/sales@northlinesigns.example.com/);assert.match(text,/riley@aldercoffee.example.com/);assert.match(text,/Subject/);assert.match(text,/America\/Chicago/);
  await page.locator('#responseEditor > summary').click();assert.match(await page.locator('.email-from-line').textContent(),/sales@northlinesigns.example.com/);assert.equal(await page.locator('.email-from-line input,.email-from-line select').count(),0);
 });
 await check('Reply-all, editable To/Cc/Bcc, validation and address retention work',async()=>{
  assert.equal(await page.locator('#assistantCc').isVisible(),false);await page.locator('#replyMode').selectOption('reply_all');assert.equal(await recipients('cc'),'riley@aldercoffee.example.com');
  await page.locator('#toggleBcc').click();await setRecipients('bcc','archive@northlinesigns.example.com');assert.equal(await page.locator('#replyMode').inputValue(),'custom');
  await setRecipients('to','broken address');await page.locator('#saveResponse').click();assert.equal(await page.locator('#recipientError').isVisible(),true);
  await setRecipients('to','owen@aldercoffee.example.com, ops@aldercoffee.example.com');await page.locator('#assistantBody').fill('A revised human response.');await page.locator('#saveResponse').click();assert.equal(await page.locator('#recipientError').isVisible(),false);
  await page.screenshot({path:out+'email-recipients-desktop.png'});await close();await row('a2').click();await page.locator('#responseEditor > summary').click();
  assert.equal(await recipients('cc'),'riley@aldercoffee.example.com');assert.equal(await recipients('bcc'),'archive@northlinesigns.example.com');assert.equal(await page.locator('#assistantBody').inputValue(),'A revised human response.');
  await page.locator('#replyMode').selectOption('reply');assert.equal(await recipients('cc'),'');assert.equal(await recipients('bcc'),'');assert.equal(await recipients('to'),'owen@aldercoffee.example.com');await page.locator('#saveResponse').click();await close();
 });
 await check('Human takeover opens a real editable envelope; explicit demo reply records exact recipients',async()=>{
  await page.locator('[data-followup-group="attention"]').click();await row('a4').click();await page.locator('#takeOverConversation').click();
  assert.equal(await page.locator('#assistantTo').isVisible(),true);assert.equal(await page.locator('#assistantBody').inputValue(),'');await page.locator('#sendManualReply').click();assert.equal(await page.locator('#recipientError').isVisible(),true);
  await page.locator('#toggleCc').click();await setRecipients('cc','manager@fictional.example.com');await page.locator('#assistantBody').fill('Let us verify the site details before discussing pricing.');
  await page.locator('#sendManualReply').click();assert.equal(await page.locator('#assistantBody').inputValue(),'');
  const sent=page.locator('.mail-message.outgoing').last();await sent.locator('summary').click();assert.match(await sent.textContent(),/manager@fictional.example.com/);assert.match(await sent.textContent(),/sales@northlinesigns.example.com/);await close();
  await page.locator('[data-followup-group="upcoming"]').click();
 });
 await check('An existing suggested email can be explicitly sent by a person while automation is paused',async()=>{
  const manual=await browser.newPage({viewport:{width:1280,height:900}});try{
   await manual.goto(base+'#follow-ups',{waitUntil:'networkidle'});await manual.locator('#pauseAutomation').click();await manual.locator('[data-schedule-task="a2"]').click();
   await manual.locator('#composeReply').click();assert.equal(await manual.locator('#sendManualReply').isVisible(),true);assert.equal(await manual.locator('#saveResponse').count(),0);
   await manual.locator('#assistantBody').fill('A manual response while automatic follow-up is paused.');await manual.locator('#sendManualReply').click();
   assert.equal(await manual.locator('#assistantBody').inputValue(),'');assert.match(await manual.locator('.simple-mail-history .mail-message').last().textContent(),/manual response while automatic follow-up is paused/);
   await manual.locator('#assistantDone').click();assert.match(await manual.locator('.running-indicator').textContent(),/Paused/);
  }finally{await manual.close();}
 });
 await check('Five viewports support email details, compose controls, focus and company settings',async()=>{
  for(const [width,height]of[[1440,900],[1280,720],[768,1024],[390,844],[360,800]]){
   await page.setViewportSize({width,height});await row('a2').click();await page.locator('#responseEditor > summary').click();await page.locator('#toggleCc').click();await page.locator('#toggleBcc').click();
   assert.equal(await page.locator('#aiAssistantDialog').evaluate(e=>e.scrollWidth>e.clientWidth),false,`${width}: conversation overflow`);
   await page.locator('#assistantDone').focus();await page.keyboard.press('Tab');assert.equal(await page.locator('#closeAssistant').evaluate(e=>e===document.activeElement),true);
   if(width===390){await page.locator('#assistantTo').scrollIntoViewIfNeeded();await page.screenshot({path:out+'email-recipients-mobile.png'});}await close();
   const entry=page.locator(width<=640?'[data-nav="More"]':'[data-nav="Settings"]');await entry.click();
   assert.equal(await page.locator('#mailboxDialog').evaluate(e=>e.scrollWidth>e.clientWidth),false,`${width}: settings overflow`);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.locator('[data-provider="other"]').click();await page.keyboard.press('Tab');assert.equal(await page.locator('#closeMailbox').evaluate(e=>e===document.activeElement),true);await page.keyboard.press('Escape');
  }
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
 });
 await check('Uncovered markets retain company settings; no OAuth/mail/write requests or errors',async()=>{
  await page.setViewportSize({width:1440,height:900});await page.locator('#marketButton').click();await page.locator('#marketMenu [data-market="miami"]').click();await page.locator('[data-nav="Settings"]').click();
  assert.equal(await page.locator('[data-provider="other"]').getAttribute('aria-pressed'),'true');assert.match(await page.locator('.company-mailbox-identity').textContent(),/sales@northlinesigns.example.com/);await page.locator('#closeMailbox').click();
  await page.reload({waitUntil:'networkidle'});await page.locator('[data-nav="Settings"]').click();assert.equal(await page.locator('.mailbox-provider[aria-pressed="true"]').count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[]);assert.deepEqual(unexpected,[]);
 });
 await writeFile(out+`mailbox${file?'-file':''}.json`,JSON.stringify({at:new Date().toISOString(),base,status:'PASS',checks,errors,consoleErrors,unexpected},null,2));console.log(JSON.stringify({status:'PASS',checks:checks.length,base}));
}catch(error){await page.screenshot({path:out+'mailbox-failure.png'});await writeFile(out+`mailbox${file?'-file':''}.json`,JSON.stringify({status:'FAIL',checks,error:error.stack,errors,consoleErrors,unexpected},null,2));console.error(error);process.exitCode=1;}finally{await browser.close();}
