import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
const output=new URL('./evidence/',import.meta.url).pathname;
const file=process.argv.includes('--file');
const baseUrl=file?new URL('./preview.html',import.meta.url).href:'http://127.0.0.1:3107/';
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
const errors=[],consoleErrors=[],unexpected=[],checks=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('console',message=>{if(message.type()==='error')consoleErrors.push(message.text());});
page.on('request',request=>{const url=new URL(request.url());if(request.method()!=='GET'||!(url.href===baseUrl||url.protocol==='blob:'||['127.0.0.1','localhost','tile.openstreetmap.org'].includes(url.hostname)))unexpected.push(request.url());});
const state=()=>page.locator('.conversation-thread-heading [data-conversation-status]').getAttribute('data-conversation-status');
const reply=async scenario=>{await page.locator('#replyScenario').selectOption(scenario);await page.locator('#simulateReply').click();};
const close=async()=>{await page.locator('#assistantDone').click();await page.waitForFunction(()=>!document.querySelector('#aiAssistantDialog').open);};
const person=async id=>{await page.locator(`[data-assistant-person="${id}"]`).click();};
async function market(id){await page.locator('#marketButton').click();await page.locator(`#marketMenu [data-market="${id}"]`).click();}
async function check(name,fn){await fn();checks.push({name,status:'PASS'});}
async function download(){const event=page.waitForEvent('download');await page.locator('#exportList').click();const result=await event;return {name:result.suggestedFilename(),text:await readFile(await result.path(),'utf8')};}
function csvRows(text){return text.replace(/^\uFEFF/,'').trimEnd().split('\r\n');}
try{
  await page.goto(baseUrl,{waitUntil:'networkidle'});
  await check('Viewing or selecting contacts does not enroll them; schedule navigation has no write behavior',async()=>{
    await page.locator('#aiAssistantButton').click();assert.equal(await page.locator('[data-assistant-toggle]:checked').count(),3);
    for(const id of ['a1','a2','a3'])await page.locator(`[data-assistant-toggle="${id}"]`).uncheck();
    assert.equal(await page.locator('[data-assistant-toggle]:checked').count(),0);assert.equal(await page.locator('#assistantSchedule').isEnabled(),true);
    assert.equal(await page.locator('#assistantSchedule').textContent(),'View automatic schedule');
    await page.locator('#assistantSchedule').click();await page.locator('#scheduleHeading').waitFor();
    assert.equal(await page.locator('.schedule-row').count(),0);assert.equal(await page.locator('#scheduleStart').isVisible(),true);
    assert.match(await page.locator('#workspaceContent .empty-state').textContent(),/automatically/);
  });
  await check('Conversation replaces fixed steps; first contact is explicitly reviewed',async()=>{
    await page.locator('#aiAssistantButton').click();assert.equal(await page.locator('.sequence-bar').count(),0);
    assert.equal(await state(),'not_started');assert.equal(await page.locator('#runNextAction').isDisabled(),true);
    await page.locator('#assistantBody').fill('Personal introduction for Maya.');await page.locator('#actionTime').fill('11:15');await page.locator('#saveActionTime').click();await page.locator('#assistantReviewed').click();await page.locator('#runNextAction').click();
    assert.equal(await state(),'awaiting_reply');assert.equal(await page.locator('.thread-message.outgoing').count(),1);assert.match(await page.locator('.thread-message.outgoing header').textContent(),/11:15/);assert.match(await page.locator('#nextActionTitle').textContent(),/Reassess/);
    await close();await page.waitForFunction(()=>document.querySelector('[data-schedule-task="a1"]')?.textContent.includes('Email sent · waiting-interval rule'));
    assert.equal(await page.locator('.schedule-row').count(),1);assert.equal(await page.locator('[data-schedule-task="a2"]').count(),0);
    assert.match(await page.locator('[data-schedule-task="a1"]').textContent(),/Dec 9/);
    await page.locator('[data-schedule-task="a1"]').click();
  });
  await check('Silence interval creates one check-in; replies continue beyond three messages',async()=>{
    await page.locator('#advanceSilence').click();assert.equal(await state(),'active');assert.match(await page.locator('#nextActionTitle').textContent(),/Check in/);assert.match(await page.locator('.next-action-panel').textContent(),/Waiting period elapsed · no-reply rule/);
    await page.locator('#runNextAction').click();assert.equal(await state(),'awaiting_reply');
    for(let turn=0;turn<5;turn++){await reply(turn%2?'interested':'question');assert.equal(await state(),'active');assert.match(await page.locator('.next-action-panel').textContent(),/Reply summary/);await page.locator('#runNextAction').click();assert.equal(await state(),'awaiting_reply');assert.match(await page.locator('.next-action-panel > .conversation-summary-line').first().textContent(),turn%2?/Interested in a conversation/:/Asks a signage question/);}
    assert.equal(await page.locator('.thread-message.incoming').count(),5);assert.equal(await page.locator('.thread-message.outgoing').count(),7);
  });
  await check('New reply supersedes an edited draft and respects a customer-requested date',async()=>{
    await reply('question');await page.locator('#assistantBody').fill('Preserve this edited suggestion.');
    await reply('later');assert.equal(await state(),'snoozed');assert.equal(await page.locator('#actionDate').inputValue(),'2027-01-12');assert.match(await page.locator('.next-action-panel').textContent(),/Reply received · requested-date rule/);
    assert.equal(await page.locator('#runNextAction').isDisabled(),true);
    await page.locator('#actionDate').fill('2026-12-10');await page.locator('#saveActionTime').click();assert.equal(await page.locator('#actionDate').inputValue(),'2027-01-12');assert.match(await page.locator('#toast').textContent(),/no earlier than/);
    await page.getByText('View preserved drafts',{exact:true}).click();assert.match(await page.locator('.next-action-panel').textContent(),/Preserve this edited suggestion/);
    await page.locator('#jumpToAction').click();assert.equal(await page.locator('#runNextAction').isEnabled(),true);await page.locator('#runNextAction').click();assert.equal(await state(),'awaiting_reply');
    await page.locator('#advanceSilence').click();assert.equal(await state(),'active');
  });
  await check('Review mode and pause retain the pending action',async()=>{
    await page.locator('#conversationMode').selectOption('review');assert.equal(await page.locator('#runNextAction').isDisabled(),true);
    const draft=await page.locator('#assistantBody').inputValue();await page.locator('#pauseConversation').click();assert.equal(await state(),'paused');assert.equal(await page.locator('#runNextAction').isDisabled(),true);
    await page.locator('#pauseConversation').click();assert.equal(await state(),'active');assert.equal(await page.locator('#assistantBody').inputValue(),draft);
    await page.locator('#assistantReviewed').click();await page.locator('#runNextAction').click();assert.equal(await state(),'awaiting_reply');
  });
  await check('Commitments hand off; opt-out closes rather than every reply stopping',async()=>{
    await reply('quote');assert.equal(await state(),'needs_human');assert.equal(await page.locator('#runNextAction').count(),0);assert.equal(await page.locator('#assistantBody').count(),0);
    await page.locator('#advanceSilence').click();assert.equal(await state(),'needs_human');await page.locator('#takeOverConversation').click();assert.match(await page.locator('.conversation-activity').textContent(),/Assigned to you/);
    await reply('optout');assert.equal(await state(),'stopped');assert.equal(await page.locator('#simulateReply').isDisabled(),true);assert.equal(await page.locator('#pauseConversation').isDisabled(),true);
    await page.screenshot({path:output+'conversation-closed.png'});
  });
  await check('Configurable inactivity closes silent conversations without a total-message cap',async()=>{
    await person('a2');await page.locator('.conversation-policy').filter({has:page.getByText('When a customer stays silent',{exact:true})}).locator('summary').click();
    await page.locator('#inactivityLimit').selectOption('14');await page.locator('#assistantReviewed').click();await page.locator('#runNextAction').click();
    await page.locator('#advanceSilence').click();await page.locator('#runNextAction').click();await page.locator('#advanceSilence').click();await page.locator('#advanceSilence').click();assert.equal(await state(),'stopped');
    assert.match(await page.locator('.next-action-panel').textContent(),/14 calendar days/);
  });
  await check('Email events populate the fixed-state queue and calendar automatically',async()=>{
    await person('a3');await reply('interested');await page.locator('#assistantSchedule').click();await page.waitForFunction(()=>document.querySelectorAll('.schedule-row').length===3&&document.querySelector('[data-schedule-task="a3"]')?.dataset.status==='active');
    assert.equal(await page.locator('[data-schedule-filter]').count(),8);assert.equal(await page.locator('.schedule-row').count(),3);
    assert.equal(await page.locator('[data-schedule-task="a1"]').getAttribute('data-status'),'stopped');assert.equal(await page.locator('[data-schedule-task="a3"]').getAttribute('data-status'),'active');
    assert.match(await page.locator('[data-schedule-task="a3"]').textContent(),/Reply received · response rule/);
    assert.match(await page.locator('[data-schedule-task="a3"]').textContent(),/Reply summary/);
    await page.locator('[data-schedule-filter="active"]').click();assert.equal(await page.locator('.schedule-row').count(),1);
    await page.locator('[data-schedule-filter="all"]').click();await page.screenshot({path:output+'reply-driven-queue.png'});
    await page.locator('[data-schedule-view="week"]').click();assert.equal(await page.locator('.schedule-day').count(),7);assert.equal(await page.locator('.schedule-event[data-schedule-task="a3"]').count(),1);assert.equal(await page.locator('.schedule-event[data-schedule-task="a1"]').count(),0);
    await page.locator('[data-schedule-week="7"]').click();assert.match(await page.locator('.schedule-week-nav strong').textContent(),/Dec 7/);await page.locator('[data-schedule-week="today"]').click();
    await page.screenshot({path:output+'reply-driven-week.png'});await page.locator('[data-schedule-view="queue"]').click();
    await page.locator('[data-schedule-task="a3"]').click();await page.locator('#actionDate').fill('2026-12-04');await page.locator('#actionTime').fill('13:45');await page.locator('#saveActionTime').click();await close();
    await page.waitForFunction(()=>document.querySelector('[data-schedule-task="a3"]')?.textContent.includes('13:45'));
    assert.equal(await page.locator('[data-schedule-task="a3"]').evaluate(el=>el===document.activeElement),true);
  });
  await check('Market state is isolated and retained on return',async()=>{
    await market('seattle');assert.equal(await page.locator('#scheduleStart').isVisible(),true);await page.locator('#aiAssistantButton').click();assert.equal(await state(),'not_started');await close();
    await market('austin');assert.equal(await page.locator('[data-schedule-task="a1"]').getAttribute('data-status'),'stopped');
  });
  await check('Opportunity CSV follows the current filtered list',async()=>{
    await page.locator('#opportunitiesTab').click();await page.locator('[data-quick="all"]').click();await page.locator('#industryFilter').selectOption('Retail');const count=await page.locator('.lead-card').count();
    const csv=await download();assert.match(csv.name,/signflow-demo-opportunities-austin/);assert.ok(csv.text.startsWith('\uFEFF'));assert.equal(csvRows(csv.text).length,count+1);assert.match(csv.text,/Procurement stage/);assert.match(csv.text,/Fictional demo record/);assert.doesNotMatch(csv.text,/Juniper & Rye/);
    await page.locator('#clearFilters').click();
  });
  await check('Contact CSV exports selected contacts including those hidden by a filter',async()=>{
    await page.locator('#contactsTab').click();if(await page.locator('#batchClear').isVisible())await page.locator('#batchClear').click();
    await page.locator('[data-batch-select="a1"]').check();await page.locator('[data-batch-select="a2"]').check();await page.locator('#searchInput').fill('Juniper');
    const csv=await download();assert.match(csv.name,/signflow-demo-contacts-austin/);assert.equal(csvRows(csv.text).length,3);assert.match(csv.text,/Maya Bennett/);assert.match(csv.text,/Owen Brooks/);assert.doesNotMatch(csv.text,/Leah Sutton/);
    await page.locator('#searchInput').fill('');await page.locator('#batchClear').click();await page.locator('[data-quick="all"]').click();const all=await download();assert.equal(csvRows(all.text).length,13);assert.match(all.text,/unavailable/);assert.match(all.text,/verified-demo/);
  });
  await check('Five responsive sizes, keyboard boundaries, mailbox guide and reduced motion',async()=>{
    for(const [width,height]of[[1440,900],[1280,720],[768,1024],[390,844],[360,800]]){
      await page.setViewportSize({width,height});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${width}: contact overflow`);
      await page.locator('#aiAssistantButton').click();await person('a3');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${width}: page overflow`);
      assert.equal(await page.locator('#aiAssistantDialog').evaluate(el=>el.scrollWidth>el.clientWidth),false,`${width}: dialog overflow`);
      await page.locator('#assistantDone').focus();await page.keyboard.press('Tab');assert.equal(await page.locator('#closeAssistant').evaluate(el=>el===document.activeElement),true);
      if(width===1440||width===390)await page.screenshot({path:output+`reply-driven-${width}.png`});
      await page.locator('#showMailbox').click();assert.equal(await page.locator('#mailboxDialog input').count(),0);await page.locator('[data-provider="microsoft"]').click();assert.match(await page.locator('.mailbox-note').textContent(),/Shared mailboxes/);await page.keyboard.press('Escape');await close();
      await page.locator('#scheduleTab').click();await page.locator('[data-schedule-view="week"]').click();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${width}: calendar overflow`);await page.locator('[data-schedule-view="queue"]').click();
    }
    await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
  });
  await check('Reload restores fixtures; no actual AI, mailbox or write requests',async()=>{
    await page.reload({waitUntil:'networkidle'});await page.locator('#scheduleTab').click();assert.equal(await page.locator('#scheduleStart').isVisible(),true);await page.locator('#aiAssistantButton').click();assert.equal(await state(),'not_started');
    assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[]);assert.deepEqual(unexpected,[]);
  });
  const result={at:new Date().toISOString(),baseUrl,status:'PASS',checks,errors,consoleErrors,unexpected};await writeFile(output+`reply-driven${file?'-file':''}.json`,JSON.stringify(result,null,2));console.log(JSON.stringify({status:'PASS',checks:checks.length,baseUrl,errors,consoleErrors,unexpected}));
}catch(error){await page.screenshot({path:output+'reply-driven-failure.png'});await writeFile(output+`reply-driven${file?'-file':''}.json`,JSON.stringify({status:'FAIL',checks,error:error.stack,errors,consoleErrors,unexpected},null,2));console.error(error);process.exitCode=1;}finally{await browser.close();}
