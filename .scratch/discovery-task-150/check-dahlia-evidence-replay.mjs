// Pure production-mapper replay of private saved public evidence. No database,
// Auth/JWT, actual organization, outreach, persistent DTO or real contact log.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
const root = fileURLToPath(new URL("../../",import.meta.url));
const require = createRequire(new URL("../../apps/web/package.json",import.meta.url));
const viteRequire = createRequire(require.resolve("vitest/package.json"));
const { createServer } = await import(pathToFileURL(viteRequire.resolve("vite")).href);
const server = await createServer({root,configFile:false,server:{middlewareMode:true,hmr:false,watch:null},logLevel:"silent"});
const folder = root+"private/discovery-contact-review-20261205/";
const json = async path => JSON.parse(await readFile(folder+path,"utf8"));
const result={status:"RUNNING",kind:"LOCAL_SAVED_EVIDENCE_REPLAY",organizationAuthorization:"UNVERIFIED_NOT_SIMULATED",databaseCalls:0,networkCalls:0,piiLoggedOrPersisted:false};
let step="source projection";
try {
 const { projectDiscoveryArchive }=await server.ssrLoadModule("/apps/web/src/lib/opportunities/discovery-archive-model.ts");
 const { readOpportunityContacts }=await server.ssrLoadModule("/apps/web/src/lib/opportunities/contact-read-model.ts");
 const { contactsToCsv }=await server.ssrLoadModule("/apps/web/app/opportunities/opportunity-export.ts");
 const { opportunityProjectFields }=await server.ssrLoadModule("/apps/web/app/projects/new/opportunity-project-fields.ts");
 const { ContactsPanel }=await server.ssrLoadModule("/apps/web/app/opportunities/contacts-panel.tsx");
 const React = require("react");
 const { renderToStaticMarkup } = require("react-dom/server");
 const proof=await json("task150-public-form-review/dahlia/cross-source-comparison.local.json");
 const first=await json("task150-public-form-review/dahlia/requests.json");
 const interview=await json("task150-public-form-review/ohso/requests.json");
 const sm=await json("task150-slc-nj-review/seattle/requests.json");
 const dir=await json("task150-dahlia-overture/summary.local.json");
 const contacts=await json("task150-dahlia-overture/contacts-selected-fields.local.json");
 const snapshot=sm.find(x=>x.name==="exact-three-storefronts");
 const rawRows=JSON.parse(await readFile(root+snapshot.path,"utf8"));
 const row=rawRows.find(x=>x.permitnum==="7170560-CN");assert.ok(row);
 const source={sourceKey:"WA-SEATTLE-BUILDING-PERMITS",recordId:row.permitnum,url:snapshot.url,observedAt:snapshot.observedAt,rawHash:snapshot.rawHash,permissionStatus:"PUBLIC_READ",permissionUrl:"https://data.seattle.gov/d/76t5-zqzr"};
 const claim=(entry,sourceKey,sourceFamily,independenceKey,claimType,firstParty,permissionUrl)=>({sourceKey,sourceFamily,independenceKey,claimType,firstParty,recordId:"local-replay:"+entry.name,url:entry.url,observedAt:entry.observedAt,rawHash:entry.rawHash,permissionStatus:"PUBLIC_READ",permissionUrl});
 const home=first.find(x=>x.name==="home"),contact=first.find(x=>x.name==="contact"),article=interview.find(x=>x.name==="maker-interview");
 const evidence=[
  claim(home,"contact:dahliapress-official","merchant-website|merchant-website","merchant:dahliapress.com","IDENTITY",true,"https://www.dahliapress.com/robots.txt"),
  claim(article,"contact:ohso-maker-interviews","oh_so_beautiful_paper|maker-interviews","publisher:ohsobeautifulpaper.com","IDENTITY",false,"https://ohsobeautifulpaper.com/robots.txt"),
  claim(home,"contact:dahliapress-official","merchant-website|merchant-website","merchant:dahliapress.com","ROLE",true,"https://www.dahliapress.com/robots.txt"),
  claim(contact,"contact:dahliapress-official","merchant-website|merchant-website","merchant:dahliapress.com","CONTACT_VALUE",true,"https://www.dahliapress.com/robots.txt"),
  claim({name:"overture-contact",url:contacts.features[0].properties._sourceFile,observedAt:contacts.metadata.observedAt,rawHash:dir.contacts.rawHash},"contact:overture-places","overture|open-directory","upstream:meta","CONTACT_VALUE",false,"https://docs.overturemaps.org/attribution/"),
  {...source,claimType:"STORE_MATCH",sourceFamily:"socrata|application",independenceKey:"government:seattle-sdci",firstParty:false},
 ];
 const person={id:"999901",name:proof.merchantFounderNames[0],role:"Founder · published business line",channel:"PHONE",contactValue:"+1"+proof.phoneOnMerchantContact[0],identityStatus:"VERIFIED",buyerAuthority:"UNKNOWN",reachability:"UNKNOWN",permissionStatus:"PUBLIC_BUSINESS",suppressionStatus:"CLEAR",verification:{state:"VERIFIED_MULTI_SOURCE",independentIdentityChannels:2,independentContactChannels:2,independentRoleChannels:1,hasFirstPartyContact:true,hasAuthoritativeGovernmentContact:false,hasConflict:false,score:100,ruleVersion:"contact-multisource-v2"},evidenceProvenance:evidence};
 // A local DTO context only; never used as tenant identity or sent to a server.
 const scope={organizationId:"LOCAL_EVIDENCE_REPLAY_ONLY",regionKey:"US:WA:CITY:SEATTLE",asOf:new Date().toISOString()};
 const item={id:"999900",leadKey:"US:WA:SEATTLE:BUILDING:7170560-CN",organizationId:scope.organizationId,regionKey:scope.regionKey,businessName:"Dahlia Press",address:row.originaladdress1,unit:null,plannedUse:"Office converted to printing and retail shop",appliedOn:row.applieddate.slice(0,10),signCheckStatus:"AMBIGUOUS",signCheckedAt:snapshot.observedAt,signCheckEvidence:{status:"AMBIGUOUS"},supplierSelection:"UNKNOWN",identityStatus:"VERIFIED",qualificationVersion:"seattle-complete-submittal-storefront-v1",renovationEvidence:source,contacts:[person]};
 const records=projectDiscoveryArchive({regionKey:scope.regionKey,coverageStatus:"PARTIAL",checkedAt:scope.asOf,sourceStatus:[],items:[item]},scope);
 const projected=readOpportunityContacts(records);
 assert.equal(projected.length,1);
 assert.equal(projected[0].phone,person.contactValue);assert.equal(projected[0].name,person.name);
 assert.equal(projected[0].purchasingAuthority,"UNCONFIRMED");assert.equal(projected[0].verification.score,100);
 assert.equal(projected[0].provenance.archiveSource.firstParty,true);
 assert.equal(records[0].evidence[0].rawHash,source.rawHash);
 assert.equal(records[0].discovery.supplierSelection,"UNKNOWN");
 step="Contacts panel rendering";
 const markup=renderToStaticMarkup(React.createElement(ContactsPanel,{contacts:projected,opportunities:records,selectedIds:new Set(),onSelectionChange(){},onOpenOpportunity(){},loading:false}));
 assert.ok(markup.includes(projected[0].name));assert.ok(markup.includes("published business line"));
 assert.ok(markup.includes("Purchasing authority"));
 assert.ok(markup.includes("Unconfirmed for this purchase."));
 step="Contacts CSV";
 const csv=contactsToCsv(projected);
 assert.equal(csv.split("\r\n").length,2);assert.ok(csv.includes(projected[0].name));
 assert.ok(csv.includes("'"+projected[0].phone));assert.ok(csv.includes("UNCONFIRMED"));
 assert.ok(csv.includes(projected[0].provenance.url));
 assert.ok(!csv.includes("WHATSAPP"));
 step="Project draft prefill";
 const draft=opportunityProjectFields(records[0]);
 assert.equal(draft.clientName,"Dahlia Press");assert.equal(draft.address,"83 COLUMBIA ST");
 assert.equal(draft.contacts.length,1);assert.equal(draft.contacts[0].name,person.name);
 assert.equal(draft.contacts[0].phone,person.contactValue);assert.equal(draft.contacts[0].email,"");
 assert.ok(draft.notes.includes("Supplier selection and purchasing authority require confirmation."));
 Object.assign(result,{status:"PASS",projectedContactCount:1,founderAndBusinessPhonePreserved:true,sourceTimestampFormatsAccepted:true,contactSourceClaims:5,parentRenovationEvidenceRetained:true,confirmedBuyer:false,contactsPanelRendered:true,csvRows:1,csvPhoneFormulaEscaped:true,unknownBuyerExplicit:true,projectDraftPrefillPreservesClientAddressAndContact:true,projectActuallyCreated:false});
} catch(error) {
 Object.assign(result,{status:"FAIL",failureType:error.name,step});throw new Error("Saved evidence replay failed; contact values intentionally omitted");
} finally {
 await server.close();await writeFile(new URL("./dahlia-evidence-replay-result.json",import.meta.url),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
