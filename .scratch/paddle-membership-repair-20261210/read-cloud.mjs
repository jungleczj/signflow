import fs from 'node:fs';
process.loadEnvFile('apps/web/.env.local');
const base = process.env.SUPABASE_URL;
if(new URL(base).hostname !== 'cqgahycxekkmjgowwldo.supabase.co') throw new Error('PROJECT_REF_MISMATCH');
const headers={apikey:process.env.SUPABASE_SECRET_KEY,'Accept-Profile':'api'};
const out={observedAt:new Date().toISOString(),projectRef:'cqgahycxekkmjgowwldo',results:{}};
for(const [table,cols] of Object.entries({paddle_purchase_intents:'status,plan_key,environment,created_at,completed_at',paddle_provider_events:'event_type,environment,occurred_at,received_at',paddle_subscriptions:'status,environment,created_at,updated_at',paddle_entitlements:'metric_key,quota,environment,updated_at'})) {
 try {
 const res=await fetch(`${base}/rest/v1/${table}?select=${cols}`,{headers,signal:AbortSignal.timeout(18000)});
 const body=await res.json();
 out.results[table]=!res.ok?{status:res.status,code:body.code}:{status:res.status,count:body.length,rows:body};
 }catch(e){out.results[table]={error:e.cause?.code||e.name};}
}
fs.writeFileSync('.scratch/paddle-membership-repair-20261210/cloud-readback-before.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify(out));
