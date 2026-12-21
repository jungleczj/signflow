import {chromium} from 'playwright';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const base='http://localhost:3000',out=new URL('.',import.meta.url).pathname;
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:900}});const errors=[];
page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
await page.route('https://tile.openstreetmap.org/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f4f1e9"/></svg>'}));
try{
 const response=await page.request.get(base+'/api/public-opportunities?limit=20');assert.equal(response.status(),200);const data=await response.json();assert.ok(Array.isArray(data.items));
 await page.goto(base+'/opportunities',{waitUntil:'networkidle'});await page.waitForFunction(()=>!!document.querySelector('[data-opportunity-card]'),{timeout:30000});assert.equal(await page.locator('[data-opportunity-card]').count(),data.items.length);
 await page.getByRole('tab',{name:'Contacts',exact:true}).click();await page.getByRole('region',{name:'Contacts',exact:true}).waitFor();assert.equal(await page.getByRole('tab',{name:'Follow-ups'}).count(),0);
 assert.deepEqual(errors,[]);
 const probe=await page.request.post(base+'/api/public-business-contacts',{headers:{origin:base,'content-type':'application/json'},data:{opportunityId:'no-match-probe',organizationId:'public',businessName:'SignFlow Nonexistent Medical Fixture',address:'100 Example Street, Austin, TX 78701'}});const result=await probe.json();assert.equal(probe.status(),200);assert.equal(result.contacts.length,0);
 const evidence={at:new Date().toISOString(),status:'PASS',publicApiStatus:response.status(),returnedCount:data.items.length,totalCount:data.totalCount,hasNextPage:!!data.nextCursor,degradedSourceCount:data.degradedSources.length,renderedCards:data.items.length,directoryNoMatchStatus:probe.status(),directoryState:result.state,directoryContactCount:result.contacts.length,errors,scope:'Unmocked public opportunity API and real no-match directory request; OSM tiles stubbed. No member session or positive personal-contact lookup.'};await writeFile(out+'live-read.json',JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence));
}finally{await browser.close();}
