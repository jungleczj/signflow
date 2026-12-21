import { describe, expect, it } from "vitest";
import { findTabsProjectContacts } from "./tdlr-tabs-contact-service";
const site={opportunityId:"qa-op",hints:["Install a new sign for QA Coffee"],streetAddress:"100 Main St Suite 2",city:"Austin",state:"TX",postalCode:"78701"};
const html=`<div class="project-details-project"><dl><dt>Project Name:</dt><dd>QA Coffee Midtown</dd><dt>Location Address:</dt><dd>100 Main Street Ste 2<br>Austin, TX 78701</dd></dl></div><div class="project-details-owner"><dl><dt>Owner Name:</dt><dd>Not the buyer</dd></dl></div><div class="project-details-tenant"><h4>TENANT</h4><dl><dt>Tenant Name:</dt><dd>QA Tenant</dd><dt>Tenant Phone:</dt><dd>512-555-0100</dd></dl></div>`;
describe("TDLR project tenant discovery",()=>{
 it("matches the exact location and selects tenant role rather than property owner",async()=>{
  const result=await findTabsProjectContacts([site],new AbortController().signal,{now:()=>new Date("2026-12-04T10:00:00Z"),search:async()=>({data:[{ProjectNumber:"TABS2026000001",ProjectName:"QA Coffee Midtown"}]}),read:async url=>({state:"READY",url,html})});
  expect(result.places).toHaveLength(1);
  expect(result.places[0]).toMatchObject({person:{name:"QA Tenant",role:"Project tenant · buyer unconfirmed",phone:"512-555-0100"},source:{sourceKey:"merchant.tdlr_tabs",recordId:"TABS2026000001"}});
 });
 it("rejects a different unit and does not borrow the property owner",async()=>{
  const result=await findTabsProjectContacts([{...site,streetAddress:"100 Main St Suite 3"}],new AbortController().signal,{now:()=>new Date("2026-12-04T10:00:00Z"),search:async()=>({data:[{ProjectNumber:"TABS2026000001",ProjectName:"QA Coffee Midtown"}]}),read:async url=>({state:"READY",url,html})});
  expect(result.places).toEqual([]);
 });
});
