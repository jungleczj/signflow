import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const output=path.join(root,'evidence');
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const runtimeErrors=[]; const consoleErrors=[]; const disallowedRequests=[]; const checks=[];
page.on('pageerror',error=>runtimeErrors.push(error.message));
page.on('console',message=>{if(message.type()==='error')consoleErrors.push(message.text());});
page.on('request',request=>{const url=new URL(request.url());if(!['127.0.0.1','localhost','tile.openstreetmap.org'].includes(url.hostname))disallowedRequests.push(request.url());});
async function check(name,fn){await fn();checks.push({name,status:'PASS'});}
async function market(id){await page.locator('#marketButton').click();await page.locator(`#marketMenu [data-market="${id}"]`).click();}
try {
  await page.goto('http://127.0.0.1:3107',{waitUntil:'networkidle'});
  await check('Initial priority list and real basemap',async()=>{assert.equal(await page.locator('.lead-card').count(),7);await page.waitForFunction(()=>[...document.querySelectorAll('.map-tile')].every(img=>img.complete&&img.naturalWidth>0),{timeout:15000});assert.equal(await page.locator('.map-attribution').isVisible(),true);});
  await check('Filtering, empty matches and clearing',async()=>{
    await page.locator('[data-quick="all"]').click();assert.equal(await page.locator('.lead-card').count(),12);
    await page.locator('#industryFilter').selectOption('Retail');assert.ok(await page.locator('.lead-card').count()>0);assert.ok(await page.locator('.lead-card').count()<12);
    await page.locator('#searchInput').fill('No such fictional storefront');assert.match(await page.locator('.empty-state h2').textContent(),/No opportunities match/);
    await page.locator('#resetEmpty').click();assert.equal(await page.locator('.lead-card').count(),7);
  });
  await check('Memory-only saved opportunity',async()=>{
    await page.locator('[data-save="a1"]').click();await page.locator('[data-quick="saved"]').click();assert.equal(await page.locator('.lead-card').count(),1);
    await page.locator('[data-quick="priority"]').click();assert.equal(await page.locator('#savedCount').textContent(),'1');
  });
  await check('Quality-sized dots, cluster expansion and selection',async()=>{
    const sizes=await page.locator('.map-marker:not(.cluster-marker)').evaluateAll(els=>els.map(el=>el.style.getPropertyValue('--marker-size')));assert.ok(new Set(sizes).size>=2);
    const cluster=page.locator('.cluster-marker').first();assert.equal(await cluster.count(),1);await cluster.click();assert.equal(await page.locator('.cluster-marker').count(),0);
    await page.locator('[data-select="a1"]').click();assert.equal(await page.locator('.lead-card[data-id="a1"]').evaluate(el=>el.classList.contains('selected')),true);assert.match(await page.locator('.map-popover h3').textContent(),/Juniper/);
    await page.locator('.recenter').click();
  });
  await check('Apollo contact view, editing, versions and evidence update',async()=>{
    await page.locator('#contactsTab').click();assert.equal(await page.locator('.contact-row').count(),7);
    await page.locator('[data-contact="a1"]').first().click();assert.equal(await page.locator('#detailDrawer').isVisible(),true);
    await page.locator('#emailBody').fill('My edited message stays intact.');
    await page.locator('[data-detail-tab="overview"]').click();await page.locator('#reviewEmail').click();assert.equal(await page.locator('#emailBody').inputValue(),'My edited message stays intact.');
    await page.locator('#shorterDraft').click();assert.equal(await page.locator('#draftVersion option').count(),2);
    await page.locator('#draftVersion').selectOption('0');assert.equal(await page.locator('#emailBody').inputValue(),'My edited message stays intact.');
    await page.locator('#simulateUpdate').click();assert.equal(await page.locator('#evidenceUpdate').isVisible(),true);assert.equal(await page.locator('#emailBody').inputValue(),'My edited message stays intact.');
    await page.locator('#newSuggestedDraft').click();assert.equal(await page.locator('#draftVersion option').count(),3);assert.match(await page.locator('#emailBody').inputValue(),/first review/);
    await page.locator('#draftVersion').selectOption('0');assert.equal(await page.locator('#emailBody').inputValue(),'My edited message stays intact.');
    await page.locator('.close-drawer').click();await page.screenshot({path:path.join(output,'contacts-desktop.png'),fullPage:true});
  });
  await check('Missing email is disclosed',async()=>{await page.locator('[data-quick="all"]').click();await page.locator('[data-contact="a9"]').first().click();assert.match(await page.locator('#drawerBody').textContent(),/No verified recipient/);await page.keyboard.press('Escape');assert.equal(await page.locator('#detailDrawer').isVisible(),false);});
  await check('Distinct covered, partial, delayed and unsupported states',async()=>{
    await page.locator('#opportunitiesTab').click();await market('seattle');assert.match(await page.locator('#coverageAlert').textContent(),/Only part/);assert.equal(await page.locator('.coverage-boundary').count(),1);
    await market('sf');assert.match(await page.locator('#coverageAlert').textContent(),/delayed/);await page.locator('#tryRefresh').click();assert.match(await page.locator('#toast').textContent(),/snapshot is preserved/);
    await market('miami');assert.match(await page.locator('.empty-state h2').textContent(),/isn't available/);assert.equal(await page.locator('#resultCount').textContent(),'Market unavailable');assert.equal(await page.locator('.map-marker').count(),0);
    await page.screenshot({path:path.join(output,'uncovered-market.png'),fullPage:true});await page.locator('#chooseMarket').click();assert.equal(await page.locator('#coverageDialog').evaluate(el=>el.open),true);await page.locator('#coverageGrid [data-market="austin"]').click();
  });
  await check('Keyboard focus stays in detail; Escape closes',async()=>{
    await page.locator('[data-open="a1"]').click();assert.equal(await page.locator('.close-drawer').evaluate(el=>el===document.activeElement),true);
    await page.keyboard.press('Shift+Tab');assert.equal(await page.locator('#drawerSave').evaluate(el=>el===document.activeElement),true);await page.keyboard.press('Tab');assert.equal(await page.locator('.close-drawer').evaluate(el=>el===document.activeElement),true);await page.keyboard.press('Escape');
  });
  await check('Five responsive viewports, contacts and mobile map',async()=>{
    for(const [width,height] of [[1440,900],[1280,720],[768,1024],[390,844],[360,800]]){
      await page.setViewportSize({width,height});await page.waitForTimeout(100);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${width}: page overflow`);
      await page.screenshot({path:path.join(output,`opportunities-${width}x${height}.png`),fullPage:true});
      await page.locator('#contactsTab').click();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${width}: contact overflow`);
      await page.locator('[data-contact="a1"]').first().click();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${width}: drawer overflow`);
      if(width===390)await page.screenshot({path:path.join(output,'email-mobile.png'),fullPage:true});await page.keyboard.press('Escape');await page.locator('#opportunitiesTab').click();
      if(width<641){await page.locator('.mobile-view-switch [data-mobile-view="map"]').click();assert.equal(await page.locator('.map-panel').isVisible(),true);await page.screenshot({path:path.join(output,`map-${width}.png`),fullPage:true});await page.locator('.mobile-view-switch [data-mobile-view="list"]').click();assert.equal(await page.locator('.opportunity-list').isVisible(),true);}
    }
  });
  await check('Reduced motion, reload reset and no business endpoints',async()=>{
    await page.emulateMedia({reducedMotion:'reduce'});await page.locator('#contactsTab').click();assert.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
    await page.reload({waitUntil:'networkidle'});assert.equal(await page.locator('#savedCount').textContent(),'0');await page.locator('#contactsTab').click();await page.locator('[data-contact="a1"]').first().click();assert.notEqual(await page.locator('#emailBody').inputValue(),'My edited message stays intact.');
    assert.equal((await page.request.post('http://127.0.0.1:3107/api/send',{data:{}})).status(),405);assert.deepEqual(disallowedRequests,[]);assert.deepEqual(runtimeErrors,[]);assert.deepEqual(consoleErrors,[]);
  });
  await writeFile(path.join(output,'verification.json'),JSON.stringify({at:new Date().toISOString(),status:'PASS',checks,runtimeErrors,consoleErrors,disallowedRequests},null,2));
  console.log(JSON.stringify({status:'PASS',checks:checks.length,output,runtimeErrors,consoleErrors,disallowedRequests}));
} catch(error) {
  await page.screenshot({path:path.join(output,'failure.png'),fullPage:true});
  await writeFile(path.join(output,'verification.json'),JSON.stringify({status:'FAIL',checks,error:error.stack,runtimeErrors,consoleErrors,disallowedRequests},null,2));
  console.error(error);process.exitCode=1;
} finally {await browser.close();}
