import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
const file=process.argv.includes('--file'),out=new URL('./evidence/',import.meta.url).pathname;
const base=file?new URL('./preview.html',import.meta.url).href:'http://127.0.0.1:3107/';
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
const errors=[],consoleErrors=[],unexpected=[],checks=[];
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
page.on('request',r=>{const u=new URL(r.url());if(r.method()!=='GET'||!(u.href===base||u.protocol==='blob:'||['127.0.0.1','localhost','tile.openstreetmap.org'].includes(u.hostname)))unexpected.push(r.url());});
const row=id=>page.locator(`[data-schedule-task="${id}"]`);
async function check(name,fn){await fn();checks.push({name,status:'PASS'});}
async function close(){await page.locator('#assistantDone').click();await page.waitForFunction(()=>!document.querySelector('#aiAssistantDialog').open);}
async function download(){const pending=page.waitForEvent('download');await page.locator('#exportList').click();const d=await pending;return{name:d.suggestedFilename(),text:await readFile(await d.path(),'utf8')};}
try{
 await page.goto(base+'#follow-ups',{waitUntil:'networkidle'});
 await check('Default opens an already populated three-column schedule with three groups',async()=>{
  assert.equal(await page.locator('.followup-item').count(),4);assert.equal(await page.locator('[data-followup-group]').count(),3);assert.equal(await page.locator('.followups-table-header span').count(),3);
  assert.equal(await page.locator('.schedule-status-filters,.conversation-layout,#simulateReply,#advanceSilence,#runNextAction').count(),0);
  assert.equal(await page.locator('.page-heading').isVisible(),false);assert.equal(await page.locator('#pauseAutomation').textContent(),'Pause');
  await page.screenshot({path:out+'simple-desktop.png'});
 });
 await check('Global pause freezes demo mailbox and worker; resume continues automatically',async()=>{
  await page.locator('#pauseAutomation').click();assert.match(await page.locator('.running-indicator').textContent(),/Paused/);
  const before=await row('a2').textContent();await page.waitForTimeout(2200);assert.equal(await row('a2').textContent(),before);
  await page.locator('#pauseAutomation').click();
  await page.waitForFunction(()=>document.querySelector('[data-schedule-task="a2"] .followup-action strong')?.textContent==='Follow up if no reply');
  assert.match(await row('a2').textContent(),/Dec 9/);
 });
 await check('Incoming reply replans itself with no simulation or schedule button',async()=>{
  await page.waitForFunction(()=>document.querySelector('[data-schedule-task="a1"] .followup-when')?.textContent.includes('Jan 12'));
  assert.equal(await page.locator('[data-schedule-task="a1"]').count(),1);assert.match(await page.locator('.followups-update').textContent(),/replied|scheduled/);
  await page.screenshot({path:out+'simple-automatically-updated.png'});
 });
 await check('Individual pause blocks a timed event; resume lets timeout follow-up run itself',async()=>{
  await row('a5').click();await page.locator('#pauseConversation').click();await close();
  await page.waitForFunction(()=>document.querySelector('[data-schedule-task="a5"]')?.textContent.includes('paused'));
  const before=await row('a5').textContent();await page.waitForTimeout(6500);assert.equal(await row('a5').textContent(),before);
  await row('a5').click();await page.locator('#pauseConversation').click();await close();
  await page.waitForFunction(()=>document.querySelector('[data-schedule-task="a5"] .followup-when')?.textContent.includes('Dec 16'));
  assert.equal(await page.locator('[data-schedule-task="a5"]').count(),1);
 });
 await check('Row details show the conversation and one action; draft and rules stay collapsed',async()=>{
  await row('a1').click();assert.match(await page.locator('#assistantTitle').textContent(),/Juniper/);
  assert.equal(await page.locator('.single-conversation').count(),1);assert.equal(await page.locator('.simple-recipients').count(),0);
  assert.equal(await page.locator('#responseEditor').evaluate(e=>e.open),false);assert.equal(await page.locator('#conversationMore').evaluate(e=>e.open),false);
  assert.equal(await page.locator('#simulateReply,#advanceSilence,#runNextAction,#assistantReviewed').count(),0);
  await page.locator('#responseEditor > summary').click();await page.locator('#assistantBody').fill('A revised, personal check-in for Maya.');await page.locator('#saveResponse').click();await close();
  await row('a1').click();await page.locator('#responseEditor > summary').click();assert.equal(await page.locator('#assistantBody').inputValue(),'A revised, personal check-in for Maya.');
  await page.locator('#conversationMore summary').first().click();await page.getByText('Change time',{exact:true}).click();await page.locator('#actionDate').fill('2027-01-01');await page.locator('#saveActionTime').click();assert.equal(await page.locator('#actionDate').inputValue(),'2027-01-12');await close();
 });
 await check('Human requests and stopped contacts stay out of automatic sending',async()=>{
  await page.locator('[data-followup-group="attention"]').click();assert.equal(await page.locator('.followup-item').count(),1);await row('a4').click();assert.equal(await page.locator('#takeOverConversation').isVisible(),true);assert.equal(await page.locator('.mail-message.outgoing').count(),1);assert.equal(await page.locator('#assistantBody').count(),0);await close();
  await page.locator('[data-followup-group="done"]').click();assert.equal(await page.locator('.followup-item').count(),1);await row('a6').click();assert.equal(await page.locator('#pauseConversation,#assistantBody').count(),0);assert.match(await page.locator('.simple-next-action').textContent(),/stopped/);await close();
  await page.locator('[data-followup-group="upcoming"]').click();
 });
 await check('Optional calendar has one event per conversation',async()=>{
  await page.locator('#toggleFollowupCalendar').click();assert.equal(await page.locator('.schedule-day').count(),7);
  const ids=await page.locator('.schedule-event').evaluateAll(es=>es.map(e=>e.dataset.scheduleTask));assert.equal(new Set(ids).size,ids.length);
  await page.locator('#toggleFollowupCalendar').click();assert.equal(await page.locator('.followups-table').isVisible(),true);
 });
 await check('Advanced response and silence policies remain available inside Details',async()=>{
  await row('a1').click();await page.locator('#conversationMore summary').first().click();await page.locator('#conversationSettings summary').click();
  await page.locator('#conversationMode').selectOption('review');assert.equal(await page.locator('#conversationMode').inputValue(),'review');
  await page.locator('#silenceGap').selectOption('3');await page.locator('#inactivityLimit').selectOption('60');
  assert.equal(await page.locator('#silenceGap').inputValue(),'3');assert.equal(await page.locator('#inactivityLimit').inputValue(),'60');
  await page.locator('#responseEditor > summary').click();await page.locator('#saveResponse').click();assert.equal(await page.locator('#conversationMode').inputValue(),'review');
  assert.equal(await page.locator('#previousDrafts summary').isVisible(),true);await page.locator('#previousDrafts summary').click();assert.ok(await page.locator('#previousDrafts .mail-message').count()>0);
  await page.locator('#conversationMode').selectOption('autopilot');await close();
 });
 await check('Full conversation remains accessible beyond the three-message preview',async()=>{
  await row('a2').click();await page.locator('#toggleFullHistory').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('#toggleFullHistory')?.textContent.includes('(7)'));
  assert.equal(await page.locator('.simple-mail-history .mail-message').count(),3);await page.locator('#toggleFullHistory').click();assert.equal(await page.locator('.simple-mail-history .mail-message').count(),7);
  await page.locator('#toggleFullHistory').click();assert.equal(await page.locator('.simple-mail-history .mail-message').count(),3);await close();
 });
 await check('Single-contact start cannot include a separate existing bulk selection',async()=>{
  const fresh=await browser.newPage({viewport:{width:1280,height:900}});try{
   await fresh.goto(base,{waitUntil:'networkidle'});await fresh.locator('#contactsTab').click();await fresh.locator('[data-batch-select="a1"]').check();await fresh.locator('[data-conversation="a7"]').click();
   assert.equal(await fresh.locator('.simple-recipients').count(),0);assert.equal(await fresh.locator('#startFollowup').textContent(),'Start follow-up demo');await fresh.locator('#startFollowup').click();
   await fresh.locator('[data-schedule-task="a7"]').waitFor();assert.equal(await fresh.locator('.followup-item').count(),1);assert.equal(await fresh.locator('[data-schedule-task="a1"]').count(),0);
   await fresh.locator('#contactsTab').click();assert.equal(await fresh.locator('[data-batch-select="a1"]').isChecked(),true);assert.equal(await fresh.locator('[data-batch-select="a7"]').isChecked(),false);
  }finally{await fresh.close();}
 });
 await check('Single-contact inspection preserves export selection; one action starts new outreach',async()=>{
  await page.locator('#contactsTab').click();assert.equal(await page.locator('#bulkToolbar').isVisible(),false);
  await page.locator('[data-batch-select="a7"]').check();await page.locator('#batchReview').click();assert.equal(await page.locator('.simple-recipients').count(),1);
  await page.locator('#assistantBody').fill('A personal introduction for Clara.');await page.locator('#startFollowup').click();
  await page.waitForFunction(()=>document.querySelector('[data-schedule-task="a7"]')?.textContent.includes('Follow up if no reply'));
  assert.match(await row('a7').textContent(),/Dec 9/);
 });
 await check('Contact and opportunity CSV exports remain directly usable',async()=>{
  await page.locator('#contactsTab').click();const contacts=await download();assert.match(contacts.name,/contacts/);assert.match(contacts.text,/Clara Reed/);assert.doesNotMatch(contacts.text,/Maya Bennett/);assert.ok(contacts.text.startsWith('\uFEFF'));
  await page.locator('#opportunitiesTab').click();await page.locator('[data-quick="all"]').click();await page.locator('#industryFilter').selectOption('Retail');const count=await page.locator('.lead-card').count();const opportunities=await download();assert.match(opportunities.name,/opportunities/);assert.equal(opportunities.text.trimEnd().split('\r\n').length,count+1);
 });
 await check('Five viewports, mobile details, keyboard focus and reduced motion',async()=>{
  await page.locator('#scheduleTab').click();
  for(const [width,height]of[[1440,900],[1280,720],[768,1024],[390,844],[360,800]]){
   await page.setViewportSize({width,height});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${width}: schedule overflow`);
   await page.screenshot({path:out+`simple-${width}x${height}.png`});await row('a1').click();assert.equal(await page.locator('#aiAssistantDialog').evaluate(e=>e.scrollWidth>e.clientWidth),false,`${width}: detail overflow`);
   await page.locator('#assistantDone').focus();await page.keyboard.press('Tab');assert.equal(await page.locator('#closeAssistant').evaluate(e=>e===document.activeElement),true);
   if(width===390)await page.screenshot({path:out+'simple-detail-mobile.png'});await close();
   await page.locator('#toggleFollowupCalendar').click();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${width}: calendar overflow`);await page.locator('#toggleFollowupCalendar').click();
  }
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
 });
 await check('Refresh resets fictional data; no actual AI, mail or write requests',async()=>{
  await page.reload({waitUntil:'networkidle'});assert.equal(await page.locator('.followup-item').count(),4);
  assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[]);assert.deepEqual(unexpected,[]);
 });
 const result={at:new Date().toISOString(),base,status:'PASS',checks,errors,consoleErrors,unexpected};await writeFile(out+`simple${file?'-file':''}.json`,JSON.stringify(result,null,2));console.log(JSON.stringify({status:'PASS',checks:checks.length,base,errors,consoleErrors,unexpected}));
}catch(error){await page.screenshot({path:out+'simple-failure.png'});await writeFile(out+`simple${file?'-file':''}.json`,JSON.stringify({status:'FAIL',checks,error:error.stack,errors,consoleErrors,unexpected},null,2));console.error(error);process.exitCode=1;}finally{await browser.close();}
