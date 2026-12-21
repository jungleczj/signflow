begin read only;
set local statement_timeout='20s';
-- Shared public research only: no Auth, JWT, member, organization, tenant or
-- member RPC access. These metrics do not certify organization suppression.
with candidates as (
  select c.* from private.discovery_contact_candidates c
  join private.discovery_leads l on l.id=c.lead_id
  where l.lead_key='US:WA:SEATTLE:BUILDING:7170560-CN'
    and c.actor_key='system:task150:dahlia-contact:20261207'
), claims as (
  select c.id,e.claim_type,e.independence_key,e.first_party,
    lower(btrim(s.provider_platform))||'|'||lower(btrim(coalesce(s.channel_key,s.source_kind))) as family
  from candidates c join private.discovery_contact_evidence e on e.candidate_id=c.id
  join private.discovery_records r on r.id=e.record_id
  join private.discovery_source_catalog s on s.id=r.source_id
  where r.permission_status in ('PUBLIC_READ','APPROVED') and r.observed_at<=now()
), independent as (
  select id,claim_type,independence_key,min(family) as family from claims
  where claim_type in ('IDENTITY','CONTACT_VALUE','ROLE')
  group by id,claim_type,independence_key
), metrics as (
  select c.id,c.candidate_kind,c.channel,c.identity_status,c.permission_status,
    count(distinct i.family) filter(where i.claim_type='IDENTITY') as identity_families,
    count(distinct i.family) filter(where i.claim_type='CONTACT_VALUE') as contact_families,
    count(distinct i.family) filter(where i.claim_type='ROLE') as role_families,
    exists(select 1 from claims x where x.id=c.id and x.claim_type='CONTACT_VALUE' and x.first_party) as primary_contact,
    exists(select 1 from claims x where x.id=c.id and x.claim_type='CONFLICT') as conflict
  from candidates c left join independent i on i.id=c.id group by c.id,c.candidate_kind,c.channel,c.identity_status,c.permission_status
), scored as (
  select *,20*least(identity_families,2)+20*least(contact_families,2)+10*least(role_families,1)+case when primary_contact then 10 else 0 end as score,
    identity_status='VERIFIED' and permission_status='PUBLIC_BUSINESS' and identity_families>=2 and contact_families>=2 and primary_contact and not conflict as evidence_eligible
  from metrics
), public as (
  select api.read_public_discovery_snapshot('US:WA:CITY:SEATTLE',30,200) as snapshot
)
select jsonb_build_object(
  'leads',(select count(*) from private.discovery_leads),
  'candidates',(select count(*) from private.discovery_contact_candidates),
  'records',(select count(*) from private.discovery_records),
  'sourceVersions',(select count(*) from private.discovery_source_catalog),
  'newSources',(select count(*) from private.discovery_source_catalog where actor_key='system:task150:dahlia-contact:20261207'),
  'autoActivatedSources',(select count(*) from private.discovery_source_catalog where actor_key='system:task150:dahlia-contact:20261207' and status='ACTIVE'),
  'newSnapshots',(select count(*) from private.discovery_records where actor_key='system:task150:dahlia-contact:20261207'),
  'newEvidence',(select count(*) from private.discovery_contact_evidence where actor_key='system:task150:dahlia-contact:20261207'),
  'newSearches',(select count(*) from private.discovery_contact_searches where actor_key='system:task150:dahlia-contact:20261207'),
  'claimMetrics',(select jsonb_agg(jsonb_build_object('kind',candidate_kind,'channel',channel,'identityFamilies',identity_families,'contactFamilies',contact_families,'roleFamilies',role_families,'score',score,'evidenceEligible',evidence_eligible) order by score desc,channel) from scored),
  'highestEligibleCount',(select count(*) from scored where evidence_eligible and score=(select max(score) from scored where evidence_eligible)),
  'buyerAndReachabilityStillUnknown',(select bool_and(buyer_authority='UNKNOWN' and authority_status='UNKNOWN' and reachability='UNKNOWN') from candidates),
  'allRawHashesValid',(select bool_and(raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex')) from private.discovery_records),
  'selectedDirectorySnapshots',(select count(*) from private.discovery_records where actor_key='system:task150:dahlia-contact:20261207' and raw_payload->>'format'='selected-overture-features-v1'),
  'publicSeattle',(select jsonb_array_length(snapshot->'items') from public),
  'publicContactCount',(select coalesce(sum(jsonb_array_length(i->'contacts')),0) from public,jsonb_array_elements(snapshot->'items') i),
  'websiteWithEvidence',(select count(*) from private.discovery_leads where lead_key='US:WA:SEATTLE:BUILDING:7170560-CN' and website_url='https://www.dahliapress.com/' and website_record_id is not null and identity_status='VERIFIED'),
  'organizationSuppressionAndMemberJourney','UNVERIFIED: no tenant/Auth access'
) as verified_shared_research;
rollback;
