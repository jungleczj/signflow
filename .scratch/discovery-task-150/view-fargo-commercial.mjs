import { chromium } from 'playwright';
import { writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const rawRoot=new URL('../../private/discovery-contact-review-20261205/task150-fargo-fixed-report-20261207/',import.meta.url);
const reportPath=new URL('./fargo-public-view-result.json',import.meta.url);
const browser=await chromium.launch({headless:true,proxy:{server:'http://127.0.0.1:7897'}});
const context=await browser.newContext({viewport:{width:1100,height:800}});
const page=await context.newPage();let requests=0,stopped=null;
const out={sourceKey:'us-nd-fargo-commercial-plan-reviews',method:'NORMAL_PUBLIC_VIEW_BUTTON',cloudWrites:0,qualifiedContacts:0,priorRequests:21};
await context.route('**/*',r=>{
 const q=r.request(),u=new URL(q.url());requests++;
 if(stopped||requests>39||!['GET','HEAD','POST'].includes(q.method())||(q.method()==='POST'&&!(u.origin==='https://permits.fargond.gov'&&u.pathname==='/Dashboard.aspx')))return r.abort();
 return r.continue();
});
page.on('response',r=>{if([401,403,429].includes(r.status()))stopped='SOURCE_HTTP_'+r.status();});
try{
 const robots=await readFile(new URL('manifest.json',rawRoot),'utf8');assert.ok([200,404].includes(JSON.parse(robots)[0].status));
 const response=await page.goto('https://permits.fargond.gov/Dashboard.aspx',{waitUntil:'domcontentloaded',timeout:30000});assert.equal(response.status(),200);
 const read=page.waitForResponse(r=>r.url()==='https://permits.fargond.gov/Dashboard.aspx'&&r.request().method()==='POST',{timeout:25000}).then(response=>({response}),e=>({error:e.name}));
 await page.locator('#MainContent_reportRptr_viewReportBtn_0').click({timeout:20000});
 const packet=await read;if(packet.error)throw new Error('PUBLIC_REPORT_NOT_RECEIVED');
 assert.equal(packet.response.status(),200);const body=await packet.response.body();
 await writeFile(new URL('commercial-plan-reviews-view.response',rawRoot),body,{mode:0o600,flag:'wx'});
 await page.locator('table').first().waitFor({timeout:15000});
 const tables=await page.locator('table').evaluateAll(tables=>tables.map(table=>({id:table.id,rows:[...table.querySelectorAll('tr')].map(tr=>[...tr.querySelectorAll(':scope > th,:scope > td')].map(cell=>cell.innerText))})));
 await writeFile(new URL('commercial-plan-reviews-dom.json',rawRoot),JSON.stringify({format:'PUBLIC_DOM_TABLE_EXTRACTION_V1',url:page.url(),observedAt:new Date().toISOString(),tables}),{mode:0o600,flag:'wx'});
 Object.assign(out,{outcome:'PUBLIC_TABLE_READ',bytes:body.length,rawHash:'sha256:'+createHash('sha256').update(body).digest('hex'),tables:tables.map(t=>({id:t.id,rows:t.rows.length,headers:t.rows[0]})),observedAt:new Date().toISOString()});
}catch(e){Object.assign(out,{outcome:'STOPPED',reason:stopped||(e.name==='TimeoutError'?'PUBLIC_UI_TIMEOUT':e.message)});}
finally{out.requests=requests;out.cumulativeRequests=requests+21;await writeFile(reportPath,JSON.stringify(out,null,2));await browser.close();}
console.log(JSON.stringify(out));
