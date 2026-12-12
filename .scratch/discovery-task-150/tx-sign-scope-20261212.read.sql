set time zone 'UTC';
set statement_timeout='20s';
with s as (select r.id,r.raw_hash,r.raw_payload,r.observed_at,r.actor_key from private.discovery_records r
 where source_id=354 and actor_key='system:task150:tx-sign-scope-v1'
 and raw_hash='sha256:b03e5d00fb147a9c43c488ec2aca474b06ba91dfe404b5ccb31670a26d18f306'
 and observed_at='2026-12-12T05:24:09.158124+00:00'::timestamptz)
select l.id,l.sign_check_status,l.sign_checked_at,s.id as proof_id,
 (s.raw_hash='sha256:'||encode(sha256(decode(s.raw_payload->>'body','base64')),'hex')
 and l.sign_check_evidence->>'rawHash'=s.raw_hash and l.sign_check_status=v#>>'{after,status}'
 and l.sign_checked_at=s.observed_at and l.address=v#>>'{before,address}' and l.applied_on=(v#>>'{before,applied_on}')::date
 and l.renovation_record_id=(v#>>'{before,renovation_record_id}')::bigint and l.supplier_selection='UNKNOWN'
 and l.sign_check_evidence->>'jurisdictionComplete'='false' and l.sign_check_evidence->>'exclude'='false') as verified
from s cross join lateral jsonb_array_elements(s.raw_payload->'assessments') as t(v)
join private.discovery_leads l on l.id=(v#>>'{before,id}')::bigint
 and l.sign_check_evidence->>'proofRecordId'=s.id::text
where l.region_id=87 order by l.id;
