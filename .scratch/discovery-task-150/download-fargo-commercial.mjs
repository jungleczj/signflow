// Normal public Download button. Browser manages its own public form state.
import { chromium } from 'playwright';
import { readFile, writeFile, chmod, stat } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const base = new URL('../../private/discovery-contact-review-20261205/task150-fargo-fixed-report-20261207/', import.meta.url);
const reportPath = new URL('./fargo-public-download-result.json', import.meta.url);
const prior = JSON.parse(await readFile(new URL('manifest.json', base), 'utf8'));
assert.ok([200,404].includes(prior[0].status));
const browser = await chromium.launch({headless:true,proxy:{server:'http://127.0.0.1:7897'}});
const context = await browser.newContext({acceptDownloads:true,viewport:{width:1100,height:800}});
const page = await context.newPage();
const result={sourceKey:'us-nd-fargo-commercial-plan-reviews',method:'NORMAL_PUBLIC_DOWNLOAD_BUTTON',outcome:'RUNNING',cloudWrites:0,qualifiedContacts:0};
let requests=0,blocked=null,prevented=0;
await context.route('**/*',route=>{
  const r=route.request(),u=new URL(r.url());requests++;
  if(requests>60 || blocked || !['GET','HEAD','POST'].includes(r.method()) || (r.method()==='POST' && !(u.origin==='https://permits.fargond.gov' && u.pathname==='/Dashboard.aspx'))){prevented++;return route.abort();}
  return route.continue();
});
page.on('response',response=>{if([401,403,429].includes(response.status()))blocked='SOURCE_HTTP_'+response.status();});
const errors=[];page.on('pageerror',error=>errors.push(error.name));
try{
  const r=await page.goto('https://permits.fargond.gov/Dashboard.aspx',{waitUntil:'domcontentloaded',timeout:30000});
  assert.equal(r.status(),200);
  await page.getByRole('heading',{name:'Commercial Plan Reviews',exact:true}).waitFor({timeout:20000});
  assert.equal(await page.locator('#MainContent_reportRptr_exportBtn_0').getAttribute('value'),'Download');
  if(blocked)throw new Error(blocked);
  const awaiting=page.waitForEvent('download',{timeout:45000}).then(download=>({download}),error=>({error:error.name}));
  await page.locator('#MainContent_reportRptr_exportBtn_0').click({timeout:20000});
  const received=await awaiting;
  if(received.error)throw new Error('PUBLIC_DOWNLOAD_NOT_RECEIVED');
  if(blocked || prevented) {await received.download.cancel();throw new Error(blocked || 'REQUEST_BOUNDARY_STOPPED');}
  const path=new URL('commercial-plan-reviews.export',base);
  await received.download.saveAs(path.pathname);await chmod(path,0o600);
  const bytes=await readFile(path);assert.ok(bytes.length<=4000000,'EXPORT_SIZE_LIMIT');
  Object.assign(result,{outcome:'DOWNLOADED_PENDING_SCHEMA_REVIEW',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),filename:received.download.suggestedFilename(),observedAt:new Date().toISOString()});
}catch(error){Object.assign(result,{outcome:'STOPPED',reason:blocked || (error.name==='TimeoutError'?'PUBLIC_UI_TIMEOUT':error.message)});}
finally{Object.assign(result,{requests,preventedRequests:prevented,pageErrorTypes:errors});await writeFile(reportPath,JSON.stringify(result,null,2));await browser.close();}
console.log(JSON.stringify(result));
