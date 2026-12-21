import {chromium} from "playwright";
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce"});
const errors=[],writes=[];
page.on("pageerror",()=>errors.push("PAGE_ERROR"));page.on("console",message=>{if(message.type()==="error")errors.push("CONSOLE_ERROR");});
page.on("request",request=>{if(request.url().startsWith("http://localhost:3000/api/")&&request.method()!=="GET")writes.push("WRITE");});
const result={status:"RUNNING",businessApisMocked:false,fixtureRecords:false,contactsValuesCaptured:false};
try{
 const response=await page.request.get("http://localhost:3000/api/public-opportunities?scope=catalog");assert.equal(response.status(),200);const data=await response.json();assert.equal(data.items.length,28);
 const la=data.items.filter(row=>row.discovery?.regionKey==="US:CA:CITY:LOS_ANGELES");assert.equal(la.length,17);
 assert.ok(la.every(row=>row.contacts.length===0&&row.discovery.identityStatus==="UNKNOWN"&&row.discovery.supplierSelection==="UNKNOWN"));
 await page.goto("http://localhost:3000/opportunities?market=US%3ACA%3ACITY%3ALOS_ANGELES&view=list",{waitUntil:"domcontentloaded"});
 const cards=page.locator("[data-opportunity-card]");await page.waitForFunction(()=>document.querySelectorAll("[data-opportunity-card]").length===17);
 const row=cards.first().getByRole("button",{name:/ opportunity$/});await row.focus();await page.keyboard.press("Enter");
 const dialog=page.getByRole("dialog");await dialog.waitFor();
 await dialog.getByRole("tab",{name:"Evidence",exact:true}).click();assert.ok((await dialog.innerText()).includes("Los Angeles"));
 await page.keyboard.press("Escape");assert.ok(await row.evaluate(node=>node===document.activeElement));
 const viewports=[];
 for(const [width,height] of [[1440,900],[1280,720],[768,1024],[390,844],[360,800]]){
  await page.setViewportSize({width,height});await page.evaluate(()=>document.fonts.ready);
  await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth,{}, {timeout:3000});
  assert.equal(await cards.count(),17);await page.screenshot({path:new URL(`./la-current-${width}x${height}.png`,import.meta.url).pathname});
  viewports.push({width,height,overflow:false});
 }
 const pending=page.waitForEvent("download");await page.getByRole("button",{name:"Export filtered opportunities",exact:true}).click();
 const download=await pending;const parts=[];for await(const part of await download.createReadStream())parts.push(part);
 const csv=Buffer.concat(parts).toString("utf8");assert.equal(csv.split("\r\n").length,18);assert.ok(csv.includes("gwh9-jnip"));
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
 Object.assign(result,{status:"PASS",catalogCount:28,laCount:17,csvRows:17,sourceLinks:true,viewports,keyboardFocus:true,consoleErrors:0,pageErrors:0,writes:0});
}catch(error){Object.assign(result,{status:"FAIL",reason:error.message,errors,writes});throw error;}
finally{await writeFile(new URL("./la-live-ui-result.json",import.meta.url),JSON.stringify(result,null,2));await browser.close();}
