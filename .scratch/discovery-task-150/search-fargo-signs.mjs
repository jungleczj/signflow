// Public BASIC address search only; Advanced Search/login and all writes blocked.
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const raw=new URL('../../private/discovery-contact-review-20261205/task150-fargo-address-sign-scope-20261208/',import.meta.url);
const report=new URL('./fargo-address-sign-scope-result.json',import.meta.url);
const browser=await chromium.launch({headless:true,proxy:{server:'http://127.0.0.1:7897'}});
const context=await browser.newContext({viewport:{width:1100,height:800}});
const page=await context.newPage();let count=0,blocked=null,prevented=0;
const out={method:'NORMAL_PUBLIC_BASIC_ADDRESS_SEARCH',address:'5600 14 Ave N',priorOriginRequests:55,followupRequestLimit:25,cloudWrites:0,signStatus:'NOT_CHECKED'};
await context.route('**/*',route=>{
 const request=route.request(),url=new URL(request.url());count++;
 if(blocked||count>25||!['GET','HEAD','POST'].includes(request.method())||/Apply|Pay|Login|Register|Advanced/i.test(url.pathname)||(request.method()==='POST'&&!(url.origin==='https://permits.fargond.gov'&&url.pathname==='/Search.aspx'))){prevented++;return route.abort();}
 return route.continue();
});
page.on('response',r=>{if([401,403,429].includes(r.status()))blocked='SOURCE_HTTP_'+r.status();});
try{
 const response=await page.goto('https://permits.fargond.gov/Search.aspx',{waitUntil:'domcontentloaded',timeout:30000});assert.equal(response.status(),200);
 await page.locator('#tbSearch').fill('5600 14 Ave N');
 const changed=page.waitForNavigation({waitUntil:'domcontentloaded',timeout:30000}).then(r=>({r}),e=>({error:e.name}));
 await page.locator('#btnSearch').click();
 const nav=await changed;
 if(nav.error)throw new Error('PUBLIC_SEARCH_RESPONSE_NOT_CONFIRMED');
 if(blocked||prevented)throw new Error(blocked||'READ_BOUNDARY_OR_BUDGET_STOPPED');
 assert.equal(nav.r.status(),200);assert.ok(new URL(page.url()).hostname==='permits.fargond.gov');
 const body=await nav.r.body();assert.ok(body.length<4000000);
 await mkdir(raw,{mode:0o700});await writeFile(new URL('address-search.response',raw),body,{mode:0o600,flag:'wx'});
 const tables=await page.locator('table').evaluateAll(list=>list.map(t=>({id:t.id,rows:[...t.querySelectorAll('tr')].map(tr=>[...tr.querySelectorAll(':scope>th,:scope>td')].map(td=>td.innerText))})));
 await writeFile(new URL('tables.private.json',raw),JSON.stringify({format:'PUBLIC_DOM_EXTRACTION_V1',tables}),{mode:0o600,flag:'wx'});
 Object.assign(out,{outcome:'PUBLIC_RESULTS_CAPTURED_PENDING_SCOPE_REVIEW',url:page.url(),status:nav.r.status(),bytes:body.length,rawHash:'sha256:'+createHash('sha256').update(body).digest('hex'),observedAt:new Date().toISOString(),tableShapes:tables.map(t=>({id:t.id,rows:t.rows.length,columns:t.rows[0]?.length}))});
}catch(e){Object.assign(out,{outcome:'STOPPED',reason:blocked||(e.name==='TimeoutError'?'PUBLIC_UI_TIMEOUT':e.message)});}
finally{out.requests=count;out.preventedRequests=prevented;out.cumulativeOriginRequests=55+count;await writeFile(report,JSON.stringify(out,null,2));await browser.close();}
console.log(JSON.stringify(out));
