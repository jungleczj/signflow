set time zone 'UTC';
set statement_timeout='20s';
with raw as materialized (
 select r.id,r.source_record_id,r.raw_payload#>'{primaryExtraction}' as x,r.observed_at,
 r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex') as valid,
 convert_from(decode(r.raw_payload->>'body','base64'),'UTF8')::jsonb as response
 from private.discovery_records r
 where r.actor_key='system:task150:austin-pr-contact-v2' and r.source_id=330
   and r.raw_hash='sha256:68ce9ecd651c06ad5bd682bd3e1119acfb5adcee0d3b01710f6cf6a3979504e3'
), selected as (
 select r.*,e.v as original from raw r cross join lateral jsonb_array_elements(r.response) with ordinality e(v,n)
 where r.x->>'rowSelector'='$['||(e.n-1)::text||']' and e.v->>'folderrsn'=r.source_record_id
), linked as (
 select c.id,c.lead_id,c.identity_record_id,r.original,c.contact_value,c.display_name,c.buyer_authority,c.reachability,
 c.verification_method,c.suppression_status,c.permission_status,c.role_label,c.channel,
 (r.original->>'project_name'=l.address and (r.original->>'applied_date')::date=l.applied_on
  and r.source_record_id=pr.source_record_id and r.x->>'leadKey'=l.lead_key
  and c.display_name=r.original->>'applicant_full_name' and c.contact_value=r.original->>'applicant_phone'
  and c.role_label='APPLICANT' and c.channel='PHONE') as proof
 from private.discovery_contact_candidates c join selected r on r.id=c.identity_record_id
 join private.discovery_leads l on l.id=c.lead_id join private.discovery_records pr on pr.id=l.renovation_record_id
 where c.actor_key='system:task150:austin-pr-contact-v2'
)
select (select count(*) from raw) as originals, (select count(*) from selected where valid and x->>'confidenceCalculated'='false'
   and x->>'detailsStatus'='NOT_RUN' and x->>'contactsStatus'='NOT_RUN' and x->>'attachmentsStatus'='NOT_RUN') as intact,
 (select sum(jsonb_array_length(x->'subjects')) from selected) as role_fields,
 (select sum(jsonb_array_length(x->'contacts')) from selected) as phone_fields,
 (select count(*) from selected where x->>'siteStatus'='SITE_NOT_PROVEN') as unbound,
 (select count(*) from private.discovery_contact_searches h join selected s on s.id=h.evidence_record_id
   where h.actor_key='system:task150:austin-pr-contact-v2' and h.result_count=jsonb_array_length(s.x->'subjects')) as searches,
 (select count(*) from private.discovery_contact_evidence e join linked b on b.id=e.candidate_id
   where e.record_id=b.identity_record_id and e.claim_type in ('CONTACT_VALUE','ROLE') and e.first_party
     and e.independence_key='city-of-austin:pr') as evidence,
 count(*) as bound, count(distinct contact_value) as distinct_numbers, jsonb_agg(lead_id order by lead_id) as lead_ids,
 count(*) filter(where proof and verification_method='PRIMARY_APPLICATION_RECORD' and buyer_authority='UNKNOWN'
  and reachability='UNKNOWN' and permission_status='REVIEW_REQUIRED' and suppression_status='UNASSESSED') as checked
from linked;
