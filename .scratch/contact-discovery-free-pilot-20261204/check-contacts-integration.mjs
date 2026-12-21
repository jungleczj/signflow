import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

const mode=process.argv.includes('--real')?'real':'fictional';
const root=new URL('.',import.meta.url);const output={mode,checkedAt:new Date().toISOString(),consoleErrors:0,pageErrors:0,realContactContentSaved:false,viewports:[]};
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
page.on('pageerror',()=>output.pageErrors++);page.on('console',m=>{if(m.type()==='error')output.consoleErrors++});
await page.route('https://tile.openstreetmap.org/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'}));
const proof={sourceKey:'merchant.overture',recordId:'2026-11-18.0:12345678-1234-1234-1234-123456789abc',url:'https://overturemaps-us-west-2.s3.amazonaws.com/release/2026-11-18.0/theme=places/type=place/part-fixture.parquet',observedAt:'2026-12-04T08:00:00Z',rawHash:'sha256:'+'a'.repeat(64),license:'APPROVED',licenseUrl:'https://docs.overturemaps.org/attribution/',attribution:'Overture Maps Foundation and original providers'};
let items=[];let directoryCalls=0;
if(mode==='fictional'){
 const item={id:'fixture-business',organizationId:'public',businessName:'QA Fictional Cafe',address:'100 Main St, Austin, TX 78701',signal:'Tenant improvement',signalDate:'2026-12-03T08:00:00Z',distance:null,score:71,bucket:'REVIEW',scorePolicyVersion:'fixture',scoreBreakdown:null,sourceCount:1,assigneeUserId:null,nextAction:null,nextActionDueAt:null,stage:'NEW',version:1,latitude:30.26,longitude:-97.74,evidence:[{signalId:'fixture-signal',source:'City of Austin',sourceKey:'austin.construction_permits.commercial',recordId:'123',observedAt:proof.observedAt,publishedAt:'2026-12-03T08:00:00Z',url:'https://data.austintexas.gov/resource/3syk-w9eu.json?project_id=123',rawHash:proof.rawHash,license:'PUBLIC_DOMAIN',licenseUrl:'https://data.austintexas.gov/d/3syk-w9eu'}]};items=[item];
 await page.route('**/api/public-opportunities?**',r=>r.fulfill({json:{items,totalCount:1,scope:'catalog',sourceCount:4,completedSources:4,degradedSources:[],quarantined:0,nextCursor:null}}));
 await page.route('**/api/merchant-contacts',r=>r.fulfill({json:{results:[{opportunityId:item.id,state:'NO_PUBLIC_MATCH',checkedAt:proof.observedAt,merchantName:null,website:null,contacts:[],contactEvidence:[],purchasingAuthority:'UNCONFIRMED'}]}}));
 await page.route('**/api/permit-contacts',r=>r.fulfill({json:{results:[]}}));
 await page.route('**/api/merchant-directory-contacts',r=>{directoryCalls++;return r.fulfill({json:directoryCalls===1?{pending:true,retryAfterMs:1000,results:[]}:{pending:false,results:[{opportunityId:item.id,state:'BUSINESS_CHANNEL',checkedAt:proof.observedAt,merchantName:'QA Fictional Cafe',website:'https://qa.example.com',purchasingAuthority:'UNCONFIRMED',completedSourceKeys:['merchant.overture'],contactEvidence:[proof],contacts:[{id:'fixture-contact',opportunityId:item.id,businessName:item.businessName,address:item.address,merchantName:'QA Fictional Cafe',website:'https://qa.example.com',name:null,role:'Business contact',phone:'512-555-0100',email:'office@example.com',socialLinks:[{platform:'FACEBOOK',url:'https://www.facebook.com/qa.cafe'}],contactKind:'BUSINESS_CHANNEL',purchasingAuthority:'UNCONFIRMED',status:'UNVERIFIED',permission:'PUBLIC_SOURCE',provenance:proof}]}]}})});
}
try{
 await page.goto('http://localhost:3000/opportunities?tab=contacts',{waitUntil:'domcontentloaded'});
 await page.getByRole('region',{name:'Additional public directory contact matching',exact:true}).waitFor({timeout:60000});
 const rows=page.locator('[data-contact-row]');
 if(mode==='fictional')await page.locator('[data-contact-row="fixture-contact"]').waitFor({timeout:30000});
 else await page.waitForFunction(()=>document.querySelector('[data-contact-row] td a[href*="overturemaps"]'),{},{timeout:360000});
 output.contactRows=await rows.count();assert.ok(output.contactRows>0);
 const social=page.locator('[data-contact-row] a').filter({hasText:'Facebook'});
 output.socialLinks=await social.count();assert.ok(output.socialLinks>0);
 for(const [width,height]of[[1440,900],[1280,720],[768,1024],[390,844],[360,800]]){
  await page.setViewportSize({width,height});const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false);
  const nav=page.locator(width<=767?'.mobile-nav':'.sidebar').first();let fixed=true;
  if(await nav.count()){const a=await nav.boundingBox();await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));const b=await nav.boundingBox();fixed=Math.round(a.y)===Math.round(b.y);assert.ok(fixed);}
  output.viewports.push({width,height,overflow,fixed});
  if(mode==='fictional')await page.screenshot({path:new URL(`contacts-multisource-${width}x${height}.png`,root).pathname});
 }
 await page.setViewportSize({width:1440,height:900});await page.emulateMedia({reducedMotion:'reduce'});
 const first=rows.first();await first.locator('input[type=checkbox]').focus();await page.keyboard.press('Space');assert.equal(await first.locator('input[type=checkbox]').isChecked(),true);output.keyboardSelection=true;
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:/Export 1 selected contact/}).click();const download=await pending;const csv=await readFile(await download.path(),'utf8');assert.ok(csv.includes('merchant.overture'));assert.ok(csv.includes('UNCONFIRMED'));output.exportHasSource=true;output.exportHasSocial=csv.includes('FACEBOOK')||csv.includes('facebook.com');assert.ok(output.exportHasSocial);await download.delete();
 assert.equal(output.pageErrors,0);assert.equal(output.consoleErrors,0);output.status='PASS';output.directoryCalls=directoryCalls;
}catch(error){output.status='FAIL';output.failure=mode==='fictional'?String(error):error?.name;throw error;}finally{await writeFile(new URL(`contacts-${mode}-integration.json`,root),JSON.stringify(output,null,2)+'\n');console.log(JSON.stringify(output));await browser.close();}
