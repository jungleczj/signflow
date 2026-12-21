import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile,writeFile } from 'node:fs/promises';
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
let calls=0,completed=0,processed=0,hasPositive=false;const states={},statuses=[],matched=[];let errors=0,consoleErrors=0,otherPosts=0;
page.on('pageerror',()=>errors++);page.on('console',entry=>{if(entry.type()==='error')consoleErrors++});
page.on('request',request=>{if(request.url().endsWith('/api/merchant-contacts'))calls++;if(request.method()==='POST'&&!/\/api\/(?:merchant-contacts|permit-contacts)$/.test(new URL(request.url()).pathname))otherPosts++});
page.on('response',async response=>{if(!response.url().endsWith('/api/merchant-contacts'))return;statuses.push(response.status());try{const data=await response.json();for(const result of data.results??[]){processed++;states[result.state]=(states[result.state]??0)+1;hasPositive||=['RELEVANT_PERSON','BUSINESS_CHANNEL'].includes(result.state);if(result.contacts?.length)matched.push(result)}}catch{}completed++});
// Only blank base-map tiles; actual source APIs and catalog are untouched.
await page.route('https://tile.openstreetmap.org/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'}));
try{
 await page.goto('http://localhost:3000/opportunities?tab=contacts',{waitUntil:'domcontentloaded'});
 const panel=page.getByRole('region',{name:'Automatic buyer contact matching',exact:true});
 await panel.waitFor({timeout:60000});
 await page.waitForFunction(()=>{const panel=document.querySelector('[aria-label="Automatic buyer contact matching"]');return panel?.textContent.includes('Public-source research checked')},{},{timeout:600000});
 await panel.getByText('Matching details for this page',{exact:true}).click();
 const shownStates=await page.locator('[data-merchant-state]').evaluateAll(nodes=>nodes.map(node=>node.dataset.merchantState));
 assert.ok(shownStates.length>0);assert.ok(processed>0);assert.ok(completed>0);assert.ok(calls<=30);
 assert.equal(errors,0);assert.equal(consoleErrors,0);assert.equal(otherPosts,0);
 const viewports=[];for(const [width,height]of[[1440,900],[1280,720],[768,1024],[390,844],[360,800]]){await page.setViewportSize({width,height});const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false);viewports.push({width,height,overflow})}
 const before=calls;await page.getByRole('tab',{name:'Discover',exact:true}).click();await page.getByRole('tab',{name:'Contacts',exact:true}).click();await page.waitForLoadState('networkidle');assert.equal(calls,before);
 const contacts=matched.flatMap(result=>result.contacts);let realMatchedContactVisible=false,selectedExportRows=0;const candidate=contacts.find(item=>item.phone&&item.status!=='SUPPRESSED');
 if(candidate){const row=page.locator(`[data-contact-row=${JSON.stringify(candidate.id)}]`);await row.waitFor();assert.ok((await row.textContent()).includes(candidate.phone));realMatchedContactVisible=true;await row.locator('input[type=checkbox]').check();const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export 1 selected contacts',exact:true}).click();const downloaded=await pending;const csv=await readFile(await downloaded.path(),'utf8');assert.ok(csv.includes(candidate.phone));assert.ok(csv.includes(candidate.provenance.sourceKey));assert.ok(csv.includes('UNCONFIRMED'));selectedExportRows=csv.split('\r\n').length-1;assert.equal(selectedExportRows,1);await downloaded.delete()}
 const output={at:new Date().toISOString(),status:'OBSERVED',calls,completed,processed,states,statuses,realBusinessChannelFound:hasPositive,realBuyerMatchVerified:contacts.some(item=>item.contactKind==='PERSON'&&(item.phone||item.email)),phoneCount:contacts.filter(item=>item.phone).length,emailCount:contacts.filter(item=>item.email).length,personCount:contacts.filter(item=>item.contactKind==='PERSON').length,firstPartyPhoneCount:contacts.filter(item=>item.phone&&item.provenance.sourceKey==='merchant.official_website').length,realMatchedContactVisible,selectedExportRows,visibleStateCounts:shownStates.reduce((all,key)=>(all[key]=(all[key]??0)+1,all),{}),viewports,errors,consoleErrors,otherPosts,rawResponsesSaved:false,personalContactFieldsPrinted:false,screenshotsSaved:false,cloudWrites:0};
 await writeFile(new URL('./real-merchant-matching-ui.json',import.meta.url),JSON.stringify(output,null,2)+'\n');console.log(JSON.stringify(output));
}finally{await browser.close()}
