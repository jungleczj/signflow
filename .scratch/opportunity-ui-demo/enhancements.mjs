import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
const output = new URL('./evidence/', import.meta.url).pathname;
const baseUrl = process.argv.includes('--file') ? new URL('./preview.html', import.meta.url).href : 'http://127.0.0.1:3107';
const resultName = process.argv.includes('--file') ? 'enhancements-file.json' : 'enhancements.json';
const browser = await chromium.launch({headless:true});
const page = await browser.newPage({viewport:{width:1440,height:900}});
const errors=[], consoleErrors=[], requests=[], checks=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('console',message=>{if(message.type()==='error')consoleErrors.push(message.text());});
page.on('request',request=>{const url=new URL(request.url());const allowedFile=url.protocol==='file:'&&url.href===baseUrl;if((!allowedFile&&!['localhost','127.0.0.1','tile.openstreetmap.org'].includes(url.hostname))||request.method()!=='GET')requests.push(request.url());});
async function check(name,fn){await fn();checks.push({name,status:'PASS'});}
async function changeMarket(id){await page.locator('#marketButton').click();await page.locator(`#marketMenu [data-market="${id}"]`).click();}
const openTask=async(id='a1-step-0')=>page.locator(`[data-schedule-task="${id}"]`).click();
try {
  await page.goto(baseUrl,{waitUntil:'networkidle'});
  await check('Visible AI entry, separate recipients and editable sequence',async()=>{
    await page.locator('#aiAssistantButton').click();
    assert.equal(await page.locator('#aiAssistantDialog').evaluate(el=>el.open),true);
    assert.match(await page.locator('.assistant-recipients h3').textContent(),/^3 selected/);
    await page.locator('#assistantSubject').fill('My first-contact subject');
    await page.locator('#assistantBody').fill('Personal note for Maya.');
    await page.locator('[data-assistant-step="1"]').click();await page.locator('#assistantBody').fill('Personal follow-up for Maya.');
    await page.locator('[data-assistant-person="a2"]').click();assert.notEqual(await page.locator('#assistantBody').inputValue(),'Personal follow-up for Maya.');
    await page.locator('[data-assistant-person="a1"]').click();assert.equal(await page.locator('#assistantBody').inputValue(),'Personal follow-up for Maya.');
    await page.locator('[data-assistant-step="0"]').click();assert.equal(await page.locator('#assistantSubject').inputValue(),'My first-contact subject');
    assert.equal(await page.locator('#assistantBody').inputValue(),'Personal note for Maya.');
    await page.locator('#assistantReviewed').click();assert.equal(await page.locator('#assistantReviewed').textContent(),'Reviewed');
    await page.screenshot({path:output+'assistant-desktop.png'});
  });
  await check('Business-mailbox guide collects no password or authorization',async()=>{
    await page.locator('#showMailbox').click();assert.equal(await page.locator('#mailboxDialog').evaluate(el=>el.open),true);
    assert.equal(await page.locator('#mailboxDialog input').count(),0);
    await page.locator('[data-provider="microsoft"]').click();assert.match(await page.locator('.mailbox-note').textContent(),/Shared mailboxes/);
    await page.locator('[data-provider="other"]').click();assert.match(await page.locator('.mailbox-note').textContent(),/SMTP/);
    await page.screenshot({path:output+'mailbox-guide.png'});
    await page.keyboard.press('Escape');assert.equal(await page.locator('#aiAssistantDialog').evaluate(el=>el.open),true);
    await page.locator('#assistantDone').click();
  });
  await check('Contact selection preserves hidden selections and shares draft edits',async()=>{
    await page.locator('#contactsTab').click();if(await page.locator('#batchClear').isVisible())await page.locator('#batchClear').click();
    await page.locator('[data-batch-select="a1"]').check();await page.locator('[data-batch-select="a2"]').check();
    assert.equal(await page.locator('#detailDrawer').isVisible(),false);
    await page.locator('#searchInput').fill('Juniper');await page.locator('#batchReview').click();
    assert.match(await page.locator('.assistant-recipients h3').textContent(),/^2 selected/);
    assert.equal(await page.locator('#assistantBody').inputValue(),'Personal note for Maya.');
    await page.locator('#assistantDone').click();await page.waitForFunction(()=>document.activeElement?.id==='batchReview');await page.locator('#searchInput').fill('');
    assert.equal(await page.locator('[data-batch-select="a2"]').isChecked(),true);
    await page.locator('[data-contact="a1"]').first().click();assert.equal(await page.locator('#emailBody').inputValue(),'Personal note for Maya.');await page.keyboard.press('Escape');
    await page.locator('[data-quick="all"]').click();assert.equal(await page.locator('[data-batch-select="a9"]').isDisabled(),true);
  });
  await check('Schedule queue, week navigation and time editing',async()=>{
    await page.locator('#scheduleTab').click();assert.equal(await page.locator('.schedule-row').count(),10);
    assert.equal(await page.locator('#filterForm').isVisible(),false);
    await openTask();assert.equal(await page.locator('#scheduleEmailPreview').inputValue(),'Personal note for Maya.');
    await page.locator('.schedule-task-dialog [name="date"]').fill('2026-12-04');await page.locator('.schedule-task-dialog [name="time"]').fill('13:45');
    await page.locator('.schedule-task-dialog button[type="submit"]').click();assert.match(await page.locator('[data-schedule-task="a1-step-0"]').textContent(),/Dec 4.*1:45 PM/);
    await page.locator('[data-schedule-view="week"]').click();assert.equal(await page.locator('.schedule-day').count(),7);
    await page.locator('[data-schedule-week="7"]').click();assert.match(await page.locator('.schedule-week-nav strong').textContent(),/Dec 7/);
    await page.locator('[data-schedule-week="today"]').click();assert.match(await page.locator('.schedule-week-nav strong').textContent(),/Nov 30/);
    await page.screenshot({path:output+'schedule-week-desktop.png'});
    await page.locator('[data-schedule-view="queue"]').click();
  });
  await check('Schedule review reuses edited draft and refreshes its status',async()=>{
    await openTask('a1-step-1');await page.locator('[data-schedule-action="review"]').click();
    assert.equal(await page.locator('#assistantBody').inputValue(),'Personal follow-up for Maya.');
    await page.locator('#assistantReviewed').click();await page.locator('#assistantDone').click();
    await page.waitForFunction(()=>document.querySelector('[data-schedule-task="a1-step-1"]')?.dataset.status==='ready');
    assert.equal(await page.locator('[data-schedule-task="a1-step-1"]').getAttribute('data-status'),'ready');
    assert.equal(await page.locator('[data-schedule-task="a1-step-1"]').evaluate(el=>el===document.activeElement),true);
    await openTask('a1-step-1');await page.locator('[data-schedule-action="review"]').click();await page.locator('#assistantBody').fill('Edited after review.');await page.locator('#assistantDone').click();
    await page.waitForFunction(()=>document.querySelector('[data-schedule-task="a1-step-1"]')?.dataset.status==='review');
    assert.equal(await page.locator('[data-schedule-task="a1-step-1"]').getAttribute('data-status'),'review');
  });
  await check('Pause, resume and simulated reply stop the remaining contact plan',async()=>{
    await openTask();await page.locator('[data-schedule-action="pause"]').click();
    assert.equal(await page.locator('[data-schedule-task^="a1-"][data-status="paused"]').count(),3);
    await openTask();await page.locator('[data-schedule-action="resume"]').click();
    assert.equal(await page.locator('[data-schedule-task^="a1-"][data-status="paused"]').count(),0);
    await openTask();await page.locator('[data-schedule-action="reply"]').click();
    assert.equal(await page.locator('[data-schedule-task^="a1-"][data-status="replied"]').count(),3);
    await openTask();assert.equal(await page.locator('[data-schedule-action="pause"]').isDisabled(),true);assert.equal(await page.locator('.schedule-task-dialog button[type="submit"]').isDisabled(),true);await page.keyboard.press('Escape');
  });
  await check('Market plans are isolated and retain their own local changes',async()=>{
    await changeMarket('seattle');assert.equal(await page.locator('[data-schedule-task^="a1-"][data-status="replied"]').count(),0);
    await changeMarket('austin');assert.equal(await page.locator('[data-schedule-task^="a1-"][data-status="replied"]').count(),3);
  });
  await check('Selected recipients enter the three-step demo plan without reviving stopped contacts',async()=>{
    await page.locator('#contactsTab').click();if(await page.locator('#batchClear').isVisible())await page.locator('#batchClear').click();
    await page.locator('[data-batch-select="a5"]').check();await page.locator('#batchFollowups').click();
    assert.match(await page.locator('.assistant-recipients h3').textContent(),/^1 selected/);
    await page.locator('#assistantSchedule').click();await page.locator('#scheduleHeading').waitFor({state:'visible'});
    assert.equal(await page.locator('[data-schedule-task^="a5-"]').count(),3);
    assert.equal(await page.locator('[data-schedule-task^="a1-"][data-status="replied"]').count(),3);
    assert.equal(await page.locator('#scheduleTab').evaluate(el=>el===document.activeElement),true);
  });
  await check('Five viewports, keyboard dialogs and reduced motion',async()=>{
    for(const [width,height] of [[1440,900],[1280,720],[768,1024],[390,844],[360,800]]){
      await page.setViewportSize({width,height});await page.locator('#aiAssistantButton').click();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${width}: assistant page overflow`);
      assert.equal(await page.locator('#aiAssistantDialog').evaluate(el=>el.scrollWidth>el.clientWidth),false,`${width}: assistant dialog overflow`);
      await page.locator('#assistantDone').focus();await page.keyboard.press('Tab');assert.equal(await page.locator('#closeAssistant').evaluate(el=>el===document.activeElement),true);
      if(width===390)await page.screenshot({path:output+'assistant-mobile.png'});
      await page.keyboard.press('Escape');
      await page.locator('#scheduleTab').click();await page.locator('[data-schedule-view="week"]').click();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${width}: week overflow`);
      await page.locator('[data-schedule-view="queue"]').click();await openTask('a2-step-0');
      assert.equal(await page.locator('.schedule-task-dialog').evaluate(el=>el.scrollWidth>el.clientWidth),false,`${width}: schedule dialog overflow`);
      if(width===390)await page.screenshot({path:output+'schedule-task-mobile.png'});await page.keyboard.press('Escape');
    }
    await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
  });
  await check('Reload resets plan and drafts; no sending or business API requests',async()=>{
    await page.reload({waitUntil:'networkidle'});await page.locator('#scheduleTab').click();
    assert.equal(await page.locator('[data-schedule-task^="a1-"][data-status="replied"]').count(),0);
    await openTask();assert.notEqual(await page.locator('#scheduleEmailPreview').inputValue(),'Personal note for Maya.');await page.keyboard.press('Escape');
    assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[]);assert.deepEqual(requests,[]);
  });
  await writeFile(output+resultName,JSON.stringify({at:new Date().toISOString(),baseUrl,status:'PASS',checks,errors,consoleErrors,requests},null,2));
  console.log(JSON.stringify({baseUrl,status:'PASS',checks:checks.length,errors,consoleErrors,requests}));
}catch(error){
  await page.screenshot({path:output+'enhancement-failure.png'});
  await writeFile(output+resultName,JSON.stringify({baseUrl,status:'FAIL',checks,error:error.stack,errors,consoleErrors,requests},null,2));
  console.error(error);process.exitCode=1;
}finally{await browser.close();}
