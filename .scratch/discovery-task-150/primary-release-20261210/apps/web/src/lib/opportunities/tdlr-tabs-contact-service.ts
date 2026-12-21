import { createHash } from "node:crypto";
import { createMerchantSiteReader } from "./merchant-site-reader";
import { matchMerchantPlace } from "./merchant-site-match";
import type { MerchantPlace, MerchantSite } from "./merchant-contact-types";

const searchUrl="https://www.tdlr.texas.gov/TABS/Search/SearchProjects";
const policyUrl="https://www.tdlr.texas.gov/disclaimer.htm";
type Dependencies={now:()=>Date;search:(label:string,address:string,signal:AbortSignal)=>Promise<unknown>;read:ReturnType<typeof createMerchantSiteReader>["read"]};
const hash=(value:string)=>`sha256:${createHash("sha256").update(value).digest("hex")}`;
const normalize=(value:string)=>value.toLowerCase().replace(/&amp;/g," and ").replace(/[^a-z0-9]+/g," ").trim();
function text(value:string){return value.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<[^>]+>/g," ").replace(/&nbsp;|&#160;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim().slice(0,1000);}
function fields(html:string){const map=new Map<string,string>();for(const match of html.matchAll(/<dt\b[^>]*>([\s\S]*?)<\/dt>\s*<dd\b[^>]*>([\s\S]*?)<\/dd>/gi))map.set(text(match[1]!).replace(/:$/,"").toLowerCase(),text(match[2]!));return map;}
function labelFor(site:MerchantSite){for(const hint of site.hints){const match=/\bfor\s+([A-Za-z][A-Za-z0-9 '&.-]{3,80})\s*$/i.exec(hint);if(match&&!/\b(?:tenant|building|permit|construction|project|suite|office|installation)\b/i.test(match[1]!))return match[1]!.trim();}return null;}
async function search(label:string,address:string,signal:AbortSignal){
 const response=await fetch(searchUrl,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded","user-agent":"SignFlowContactBot/0.1"},body:new URLSearchParams({draw:"1",start:"0",length:"3",ProjectName:label,LocationAddress:address.replace(/\b(?:suite|ste|unit)\b.*$/i,"").trim()}),signal,cache:"no-store",redirect:"error"});
 if(!response.ok||!response.headers.get("content-type")?.includes("json"))throw new Error("TABS_SEARCH_UNAVAILABLE");
 const raw=await response.text();if(raw.length>100_000)throw new Error("TABS_RESPONSE_LIMIT");return JSON.parse(raw) as unknown;
}
export async function findTabsProjectContacts(sites:readonly MerchantSite[],signal:AbortSignal,provided?:Dependencies){
 const deps=provided??{now:()=>new Date(),search,read:createMerchantSiteReader().read};
 const places:MerchantPlace[]=[];let failed=false;
 for(const site of sites.slice(0,10)){
  const label=labelFor(site);if(!label)continue;
  const scope=AbortSignal.any([signal,AbortSignal.timeout(12_000)]);
  try{
   const body=await deps.search(label,site.streetAddress,scope) as {data?:{ProjectNumber?:string;ProjectName?:string}[]};
   if(!Array.isArray(body?.data)||body.data.length>3)throw new Error("TABS_SEARCH_INVALID");
   for(const project of body.data){
    if(!/^TABS\d{10}$/.test(project.ProjectNumber??""))continue;
    const url=`https://www.tdlr.texas.gov/TABS/Projects/${project.ProjectNumber}`;const page=await deps.read(url,scope);
    if(page.state!=="READY"){failed=true;continue;}
    const projectHtml=/<div\b[^>]*class="[^"]*project-details-project[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(page.html)?.[1]??page.html.split(/class="project-details-(?:filer|ras|owner|tenant)/i)[0]!;
    const facts=fields(projectHtml);const projectName=facts.get("project name")??project.ProjectName??"";
    if(!(normalize(projectName)+" ").startsWith(normalize(label)+" "))continue;
    const address=facts.get("location address")??"";
    const parsed=/^(\d+[A-Za-z]?)\s+(.+?)(?:\s+(?:suite|ste|unit)\s*([A-Za-z0-9-]+))?\s+Austin,?\s+TX\s+(\d{5})(?:-\d{4})?$/i.exec(address);
    if(!parsed)continue;
    const tenantHtml=/<div\b[^>]*class="[^"]*project-details-tenant[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(page.html)?.[1];if(!tenantHtml)continue;
    const tenant=fields(tenantHtml);const name=tenant.get("tenant name");const phone=tenant.get("tenant phone");
    if(!name||name.length>150||!phone||!/^\+?[\d() .-]{7,30}$/.test(phone))continue;
    const place:MerchantPlace={type:"node",id:parseInt(hash(url).slice(-12),16),tags:{name:label,"addr:housenumber":parsed[1]!,"addr:street":parsed[2]!,"addr:unit":parsed[3]??"","addr:city":"Austin","addr:state":"TX","addr:postcode":parsed[4]!},person:{name,role:"Project tenant · buyer unconfirmed",phone,email:null},source:{sourceKey:"merchant.tdlr_tabs",recordId:project.ProjectNumber!,url,observedAt:deps.now().toISOString(),rawHash:hash(page.html),license:"APPROVED",licenseUrl:policyUrl,attribution:"Texas Department of Licensing and Regulation · public project tenant"}};
    if(matchMerchantPlace(site,[place]).state==="MATCHED")places.push(place);
   }
  }catch{signal.throwIfAborted();failed=true;}
 }
 return {places,completedSourceKeys:failed?[]:["merchant.tdlr_tabs"]};
}
