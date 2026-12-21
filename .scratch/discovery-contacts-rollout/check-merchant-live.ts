import { writeFile } from 'node:fs/promises';
import { enrichMerchantContacts } from '../../apps/web/src/lib/opportunities/merchant-contact-service';
import { createMerchantSiteReader, MERCHANT_USER_AGENT } from '../../apps/web/src/lib/opportunities/merchant-site-reader';

const startedAt = new Date().toISOString();
const catalogResponse = await fetch('http://localhost:3000/api/public-opportunities?scope=catalog', { signal: AbortSignal.timeout(60000) });
const catalog = await catalogResponse.json();
if (!catalogResponse.ok || !Array.isArray(catalog.items)) throw new Error('CATALOG_UNAVAILABLE');
const requests: Array<{ provider: string; status: number; rows: number; isJson: boolean; hasRemark: boolean; truncated: boolean }> = [];
const sites = createMerchantSiteReader();
let websitesRead = 0, pagesReady = 0;
const collected: Array<{state:string; contacts:readonly {phone:string|null;email:string|null;contactKind?:string}[];website:string|null}> = [];
const limit = Number(process.env.MERCHANT_CHECK_LIMIT ?? 40);
for(let index=0;index<Math.min(limit,catalog.items.length);index+=20){
  const opportunities = catalog.items.slice(index,index+20).map((item:any)=>({id:item.id,organizationId:item.organizationId,businessName:item.businessName,address:item.address,evidence:item.evidence.filter((e:any)=>['austin.sign_banner_permits','austin.construction_permits.commercial','austin.certificates_of_occupancy','texas.sales_tax_locations.austin'].includes(e.sourceKey)).map((e:any)=>({sourceKey:e.sourceKey,recordId:e.recordId}))}));
  const result = await enrichMerchantContacts({opportunities,signal:AbortSignal.timeout(90000)},{now:()=>new Date(),json:async(url,body,signal)=>{
    if(body&&process.env.MERCHANT_DIRECTORY_CHECK==='vk')url='https://maps.vk.com/osm/tools/overpass/api/interpreter';
    const response=await fetch(url,{method:body?'POST':'GET',body,signal,redirect:'error',headers:{'user-agent':MERCHANT_USER_AGENT,accept:'application/json',...(body?{'content-type':'application/x-www-form-urlencoded'}:{})}});
    let data:unknown=null;try{data=await response.json()}catch{}
    requests.push({provider:new URL(url).hostname.includes('austin')?'municipal':'osm',status:response.status,rows:Array.isArray(data)?data.length:Array.isArray((data as any)?.elements)?(data as any).elements.length:0,isJson:data!==null,hasRemark:Boolean((data as any)?.remark),truncated:Array.isArray((data as any)?.elements)&&(data as any).elements.length>=1000});
    return{status:response.status,body:data};
  },readWebsite:async(url,signal)=>{websitesRead++;const page=await sites.read(url,signal);if(page.state==='READY')pagesReady++;return page}});
  collected.push(...result.results);
  process.stdout.write(JSON.stringify({processed:collected.length,states:countStates(),websitesRead,pagesReady})+'\n');
}
function countStates(){const states:Record<string,number>={};for(const item of collected)states[item.state]=(states[item.state]??0)+1;return states}
const result={startedAt,finishedAt:new Date().toISOString(),catalogCount:catalog.items.length,processed:collected.length,states:countStates(),websiteCandidates:collected.filter(item=>item.website).length,websitesRead,pagesReady,phoneCount:collected.flatMap(item=>item.contacts).filter(item=>item.phone).length,emailCount:collected.flatMap(item=>item.contacts).filter(item=>item.email).length,personCount:collected.flatMap(item=>item.contacts).filter(item=>item.contactKind==='PERSON').length,requests,rawResponsesSaved:false,personalContactFieldsPrinted:false,cloudWrites:0};
await writeFile(process.env.MERCHANT_DIRECTORY_CHECK==='vk'?'.scratch/discovery-contacts-rollout/merchant-vk-live-result.json':'.scratch/discovery-contacts-rollout/merchant-live-result.json',JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify(result)+'\n');
