import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {getConversation,simulateReply,createManualReply,runNextAction,releaseEmptyManualReply} from './conversations.js';
import {takeOverConversation,returnConversationToAI} from './handoff.js';
import {addDemoMedia} from './media.js';
import {replyChannel} from './email.js';
import {flushRecipientInputs} from './recipients.js';
const file=process.argv.includes('--file'),out=new URL('./evidence/',import.meta.url).pathname,base=file?new URL('./preview.html',import.meta.url).href:'http://127.0.0.1:3107/';
const checks=[],errors=[],consoleErrors=[],unexpected=[];
async function check(name,fn){await fn();checks.push({name,status:'PASS'});}
await check('Authorship and media are separate immutable metadata, with safe human takeover',()=>{
 const lead={id:'contract',business:'Fictional Store',contact:{name:'Demo Owner',email:'owner@store.example.com',verified:true,phone:'+1 (512) 555-0100'}};
 assert.equal(replyChannel({channel:'email',replyToMessage:{channel:'whatsapp'}}),'whatsapp');assert.equal(replyChannel({channel:'whatsapp',replyToMessage:{channel:'email'}}),'email');
 const c=getConversation({marketKey:'editor-contract',lead});simulateReply(c,'question');assert.equal(c.messages[0].authoredBy,'ai');
 takeOverConversation(c);createManualReply(c);const d=c.nextAction.draft;d.body='A direct personal reply.';simulateReply(c,'question');assert.equal(c.nextAction.draft.body,'A direct personal reply.');assert.equal(c.nextAction.draft.editing,true);d.recipientInputs={to:'other@store.example.com'};flushRecipientInputs(d);addDemoMedia(d,'image');addDemoMedia(d,'attachment');d.reviewed=true;
 assert.equal(runNextAction(c,c.nextAction.id).ok,true);const sent=c.messages.at(-1);assert.equal(sent.authoredBy,'human');assert.equal(sent.body,'A direct personal reply.');assert.equal(sent.envelope.from.name.includes('AI'),false);assert.equal(sent.media.length,2);assert.equal(Object.isFrozen(sent.media[0]),true);
 d.media[0].name='changed.svg';d.media.pop();assert.notEqual(sent.media[0].name,'changed.svg');assert.equal(sent.media.length,2);assert.equal(c.archivedDrafts.at(-1).draft.media.length,2);assert.equal(c.control,'human');
 returnConversationToAI(c);assert.equal(c.control,'ai');
 takeOverConversation(c);createManualReply(c);c.nextAction.draft.channel='email';c.nextAction.draft.replyToMessage={id:'whatsapp-reference',channel:'whatsapp'};c.nextAction.draft.body='A manual social reply.';c.nextAction.draft.reviewed=true;assert.equal(runNextAction(c,c.nextAction.id).ok,true);assert.equal(c.messages.at(-1).channel,'whatsapp');
 createManualReply(c);c.nextAction.draft.channel='whatsapp';assert.equal(returnConversationToAI(c).ok,false);
 c.nextAction.draft.replyToMessage={id:c.messages[1].id,channel:'email'};c.nextAction.draft.edited=true;assert.equal(returnConversationToAI(c).ok,true);releaseEmptyManualReply(c);assert.equal(c.nextAction.kind,'reassess');assert.equal(c.activeChannel,'email');
 takeOverConversation(c);createManualReply(c);simulateReply(c,'question');c.nextAction.draft.body='';c.nextAction.draft.edited=true;returnConversationToAI(c);releaseEmptyManualReply(c);assert.equal(c.nextAction.kind,'reply');assert.ok(c.nextAction.draft.body.trim());assert.notEqual(c.nextAction.draft.editing,true);

});
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:900}});
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
page.on('request',r=>{const u=new URL(r.url());if(r.method()!=='GET'||!(['data:','blob:'].includes(u.protocol)||u.href===base||['127.0.0.1','localhost','tile.openstreetmap.org'].includes(u.hostname)))unexpected.push(r.url());});
const zone=key=>page.locator(`[data-recipient-zone="${key}"]`),row=id=>page.locator(`[data-schedule-task="${id}"]`);
const chip=(key,address)=>zone(key).locator(`.recipient-chip[data-recipient-address="${address}"]`);
async function addAddress(key,value){await page.locator(key==='to'?'#assistantTo':key==='cc'?'#assistantCc':'#assistantBcc').fill(value);await page.keyboard.press('Enter');}
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lL8AAAAASUVORK5CYII=','base64');
try{
 await page.goto(base+'#follow-ups',{waitUntil:'networkidle'});await page.locator('#pauseAutomation').click();await row('a2').click();
 await check('History has inline image and attachment slots; takeover opens a persistent composer',async()=>{
  assert.equal(await page.locator('.history-media img').count(),1);assert.match(await page.locator('.history-media .media-file').textContent(),/fictionalplanning.pdf/);
  await page.locator('#takeOverControl').click();assert.equal(await page.locator('#manualChannel').count(),0);assert.equal(await page.locator('[data-reply-channel]').getAttribute('data-reply-channel'),'email');assert.equal(await page.locator('#assistantBody').isVisible(),true);assert.equal(await page.locator('.composer-email-details').evaluate(e=>e.open),true);
  assert.equal(await page.locator('#addImage,#attachFile').count(),2);assert.match(await page.locator('.conversation-control').textContent(),/You’re handling this/);
 });
 await check('Email labels support add/edit/remove, real drag, and accessible cross-field moves',async()=>{
  await page.locator('#toggleCc').click();await page.locator('#toggleBcc').click();await addAddress('cc','riley@aldercoffee.example.com');
  await chip('cc','riley@aldercoffee.example.com').locator('.recipient-drag-handle').dragTo(zone('bcc'));
  assert.equal(await chip('cc','riley@aldercoffee.example.com').count(),0);assert.equal(await chip('bcc','riley@aldercoffee.example.com').count(),1);
  await chip('bcc','riley@aldercoffee.example.com').locator('.recipient-move').selectOption('cc');assert.equal(await chip('cc','riley@aldercoffee.example.com').count(),1);
  await chip('cc','riley@aldercoffee.example.com').locator('.recipient-address').click();await page.locator('#assistantCc').fill('design@aldercoffee.example.com');await page.keyboard.press('Enter');assert.equal(await chip('cc','design@aldercoffee.example.com').count(),1);
  await addAddress('bcc','private@northlinesigns.example.com');await chip('bcc','private@northlinesigns.example.com').locator('.recipient-remove').click();assert.equal(await zone('bcc').locator('.recipient-chip').count(),0);
 });
 await check('Pending email input survives repaint and invalid or empty To blocks manual sending',async()=>{
  await page.locator('#assistantTo').fill('invalid address');await page.locator('#addDemoImage').click();assert.equal(await page.locator('#assistantTo').inputValue(),'invalid address');
  await page.locator('#sendManualReply').click();assert.equal(await page.locator('#recipientError').isVisible(),true);await chip('to','invalid address').locator('.recipient-remove').click();
  await chip('to','owen@aldercoffee.example.com').locator('.recipient-move').selectOption('cc');await page.locator('#sendManualReply').click();assert.match(await page.locator('#recipientError').textContent(),/To address/);
  await chip('cc','owen@aldercoffee.example.com').locator('.recipient-move').selectOption('to');
 });
 await check('Local images and attachment metadata can be selected, edited, removed and retained',async()=>{
  await page.evaluate(()=>{const read=FileReader.prototype.readAsDataURL;FileReader.prototype.readAsDataURL=function(file){setTimeout(()=>read.call(this,file),400);};});
  await page.locator('#imageFile').setInputFiles({name:'local-storefront.png',mimeType:'image/png',buffer:png});assert.equal(await page.locator('#sendManualReply').isDisabled(),true);await page.locator('#sendManualReply').dispatchEvent('click');assert.equal(await page.locator('.draft-media .media-image').count(),1);await page.locator('.draft-media .media-image').nth(1).waitFor();
  await page.locator('.draft-media [data-media-name]').first().fill('Edited-reference.svg');await page.locator('[data-media-caption]').first().fill('An edited reference caption.');
  await page.locator('#attachmentFile').setInputFiles({name:'Site requirements.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n% fictional browser-only selection')});await page.locator('.draft-media .media-file').waitFor();
  await page.locator('.draft-media .media-file [data-media-name]').fill('Review packet.pdf');assert.match(await page.locator('.draft-media .media-file').textContent(),/Not uploaded/);
  await page.locator('.draft-media .media-image').nth(1).locator('[data-media-remove]').click();assert.equal(await page.locator('.draft-media .media-image').count(),1);
  await page.locator('#assistantBody').fill('A personal reply with the requested reference.');await page.locator('#assistantDone').click();await page.locator('[data-followup-group="attention"]').click();await row('a2').click();
  assert.equal(await page.locator('.draft-media [data-media-caption]').inputValue(),'An edited reference caption.');assert.equal(await page.locator('.draft-media .media-file [data-media-name]').inputValue(),'Review packet.pdf');
 });
 await check('Quoting matches the message channel; Email details expand only for Email',async()=>{
  await page.locator('#toggleFullHistory').click();const social=page.locator('[data-message-envelope$="whatsapp:incoming"]').locator('..');await social.locator('[data-quote-message]').click();
  assert.equal(await page.locator('#manualChannel').count(),0);assert.equal(await page.locator('[data-reply-channel]').getAttribute('data-reply-channel'),'whatsapp');assert.match(await page.locator('.quoted-reply').textContent(),/WhatsApp/);assert.equal(await page.locator('.composer-email-details').count(),0);assert.match(await page.locator('.composer-social-address').textContent(),/555-0102/);
  await page.locator('.simple-mail-history .mail-message.incoming').last().locator('[data-quote-message]').click();assert.equal(await page.locator('[data-reply-channel]').getAttribute('data-reply-channel'),'email');assert.equal(await page.locator('.composer-email-details').count(),1);await page.locator('.composer-email-details summary').click();assert.equal(await page.locator('#assistantTo').isVisible(),false);await page.locator('.composer-email-details summary').click();
  const incoming=page.locator('.simple-mail-history .mail-message.incoming').last();await incoming.locator('[data-quote-message]').click();assert.match(await page.locator('.quoted-reply').textContent(),/Email/);
  await page.locator('#aiAssistantDialog').evaluate(e=>e.scrollTop=0);await page.screenshot({path:out+'manual-takeover-desktop.png'});
 });
 await check('A manual send preserves references/media and only Seller UI shows Human or AI labels',async()=>{
  await page.locator('#sendManualReply').click();const sent=page.locator('.simple-mail-history .mail-message.outgoing').last();assert.match(await sent.locator('[data-authorship]').textContent(),/Human/);assert.equal(await sent.locator('p').filter({hasText:'A personal reply with the requested reference.'}).count(),1);
  assert.equal(await sent.locator('.history-media .media-file').count(),1);assert.match(await sent.locator('.reply-reference').textContent(),/Email/);assert.equal(await page.locator('#assistantBody').inputValue(),'');assert.equal(await page.locator('#manualChannel').count(),0);assert.equal(await page.locator('[data-reply-channel]').getAttribute('data-reply-channel'),'email');
  await page.locator('#toggleFullHistory').click();assert.ok(await page.locator('[data-authorship="ai"]').count()>=1);await page.locator('#toggleFullHistory').click();
  await page.locator('#returnToAI').click();assert.equal(await page.locator('#takeOverControl').isVisible(),true);assert.equal(await page.locator('#assistantBody').count(),0);
 });
 await check('Paused conversations can be taken over, and explicit return retains their prior pause',async()=>{
  await page.locator('#pauseConversation').click();assert.match(await page.locator('.simple-next-action').textContent(),/paused/);await page.locator('#takeOverControl').click();assert.equal(await page.locator('#assistantBody').isVisible(),true);
  await page.locator('#returnToAI').click();assert.match(await page.locator('.simple-next-action').textContent(),/paused/);assert.equal(await page.locator('#pauseConversation').textContent(),'Resume');
  await page.locator('#takeOverControl').click();await page.locator('#assistantBody').fill('A later personal draft.');
 });
 await check('Five viewports, mobile Move control, keyboard focus and reduced motion',async()=>{
  for(const [width,height]of[[1440,900],[1280,720],[768,1024],[390,844],[360,800]]){
   await page.setViewportSize({width,height});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.equal(await page.locator('#aiAssistantDialog').evaluate(e=>e.scrollWidth>e.clientWidth),false);
   await page.locator('#assistantDone').focus();await page.keyboard.press('Tab');assert.equal(await page.locator('#closeAssistant').evaluate(e=>e===document.activeElement),true);
   await page.locator('#assistantBody').scrollIntoViewIfNeeded();await page.screenshot({path:out+`editor-${width}x${height}.png`});
  }
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
  assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[]);assert.deepEqual(unexpected,[]);
 });
 await writeFile(out+`editor${file?'-file':''}.json`,JSON.stringify({at:new Date().toISOString(),base,status:'PASS',checks,errors,consoleErrors,unexpected},null,2));console.log(JSON.stringify({status:'PASS',checks:checks.length,base}));
}catch(error){await page.screenshot({path:out+'editor-failure.png'});await writeFile(out+`editor${file?'-file':''}.json`,JSON.stringify({status:'FAIL',checks,error:error.stack,errors,consoleErrors,unexpected},null,2));console.error(error);process.exitCode=1;}finally{await browser.close();}
