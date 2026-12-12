-- Read-only. Only record IDs, dates and counters. No tenant, organization, Auth or published values.
begin read only;
set local time zone 'UTC';
set local statement_timeout='15s';
with selected_leads as materialized (
    select * from private.discovery_leads where applied_on between current_date - 29 and current_date
  ), candidate_evidence as materialized (
    select c.id as candidate_id, e.record_id, e.claim_type,
      e.first_party, e.independence_key,
      lower(btrim(s.provider_platform)) || '|' ||
        lower(btrim(coalesce(s.channel_key, s.source_kind))) as source_family
    from private.discovery_contact_candidates c
    join selected_leads l on l.id = c.lead_id
    join private.discovery_contact_evidence e on e.candidate_id = c.id
    join private.discovery_records r on r.id = e.record_id
    join private.discovery_source_catalog s on s.id = r.source_id
    where r.permission_status in ('PUBLIC_READ', 'APPROVED')
      and r.observed_at <= statement_timestamp()
      and btrim(e.independence_key) <> ''
      and not exists (
        select 1 from private.discovery_source_catalog newer
        where newer.source_key = s.source_key
          and newer.source_version > s.source_version
          and (newer.permission_status = 'NOT_ALLOWED' or newer.status = 'REJECTED')
      )
  ), independent_claims as (
    -- Mirrors with the same independence key have one canonical family. Several
    -- claims/keys in the same family still contribute only one channel below.
    -- STORE_MATCH (e.g. a website address) is not personal identity evidence.
    select e.candidate_id, e.claim_type, e.independence_key,
      min(e.source_family) as source_family
    from candidate_evidence e
    where e.claim_type in ('IDENTITY', 'CONTACT_VALUE', 'ROLE')
    group by e.candidate_id, e.claim_type, e.independence_key
  ), candidate_metrics as (
    select c.*,
      count(distinct e.source_family) filter (
        where e.claim_type = 'IDENTITY'
      )::integer as identity_channels,
      count(distinct e.source_family) filter (
        where e.claim_type = 'CONTACT_VALUE'
      )::integer as contact_channels,
      count(distinct e.source_family) filter (
        where e.claim_type = 'ROLE'
      )::integer as role_channels,
      exists (
        select 1 from candidate_evidence f
        where f.candidate_id = c.id and f.claim_type = 'CONTACT_VALUE'
          and f.first_party
      ) as first_party_contact,
      exists (
        select 1 from candidate_evidence f
        join private.discovery_records official on official.id=f.record_id
        join private.discovery_source_catalog origin on origin.id=official.source_id
        where f.candidate_id=c.id and f.claim_type='CONTACT_VALUE'
          and official.id=c.identity_record_id and c.candidate_kind='PERSON'
          and c.channel='PHONE' and c.role_label ~* 'TENANT'
          and origin.source_key='contact:tdlr-tenant'
          and official.source_record_id ~ '^TABS[0-9]{10}$'
          and official.source_url='https://www.tdlr.texas.gov/TABS/Projects/'||official.source_record_id
      ) as authoritative_government_contact,
      exists (
        select 1 from private.discovery_contact_evidence f
        where f.candidate_id = c.id and f.claim_type = 'CONFLICT'
      ) as has_conflict
    from private.discovery_contact_candidates c
    join selected_leads l on l.id = c.lead_id
    left join independent_claims e on e.candidate_id = c.id
    group by c.id
  ), scored_candidates as (
    -- contact-multisource-v2, deterministic 0..100; score cannot waive gates.
    select c.*,
      20 * least(c.identity_channels, 2) +
      20 * least(c.contact_channels, 2) +
      10 * least(c.role_channels, 1) +
      case when c.first_party_contact or c.authoritative_government_contact then 10 else 0 end as verification_score
    from candidate_metrics c
    where c.verification_method = 'EXTERNAL_MULTISOURCE'
  ), eligible_candidates as (
    select c.* from scored_candidates c
    where c.permission_status = 'PUBLIC_BUSINESS'
      and c.identity_status = 'VERIFIED'
      and c.identity_record_id is not null
      and c.confidence_level <> 'REJECTED'
      and not c.has_conflict
      and c.identity_channels >= 2 and c.contact_channels >= 2
      and (c.first_party_contact or c.authoritative_government_contact)
      and exists (
        select 1 from candidate_evidence e
        where e.candidate_id = c.id and e.record_id = c.identity_record_id
          and e.claim_type = 'IDENTITY'
      )
  ), ranked_candidates as (
    select c.*, max(c.verification_score) over (
      partition by c.lead_id
    ) as highest_score
    from eligible_candidates c
  ), top_candidates as (
    select c.* from ranked_candidates c
    where c.verification_score = c.highest_score
  ), winner_leads as (
    select c.lead_id from top_candidates c
    group by c.lead_id having count(*) = 1
  ), winners as (
    select c.* from top_candidates c
    join winner_leads w on w.lead_id = c.lead_id
  ), direct_candidates as (
    select c.*, null::integer as verification_score, null::integer as highest_score
    from candidate_metrics c
    where c.verification_method='PRIMARY_APPLICATION_RECORD'
      and c.identity_status='VERIFIED' and c.permission_status='PUBLIC_BUSINESS'
      and not c.has_conflict
      and private.discovery_primary_contact_proof(c.id) is not null

  ), eligible as (
    select * from winners union all select * from direct_candidates
  ), stats as (
    select l.id, l.applied_on, r.region_key, c.verification_method as method,
      c.channel, c.permission_status as permission, c.suppression_status as suppression,
      count(*) as candidates, count(e.id) as qualified,
      count(e.id) filter(where e.suppression_status='CLEAR') as before_org
    from private.discovery_leads l
    join private.discovery_regions r on r.id=l.region_id
    join private.discovery_contact_candidates c on l.id=c.lead_id
    left join eligible e on e.id=c.id
    group by 1,2,3,4,5,6,7
  )
select current_date as as_of, (select count(*) from selected_leads) as recent,
  (select count(*) from private.discovery_leads) as all_leads,
  (select count(*) from private.discovery_contact_candidates) as candidate_total,
  (select count(distinct regexp_replace(c.contact_value,'[^0-9]','','g')) from private.discovery_contact_candidates c join selected_leads l on l.id=c.lead_id where c.channel='PHONE') as recent_distinct_phone_values,
  (select count(distinct regexp_replace(e.contact_value,'[^0-9]','','g')) from eligible e where e.channel='PHONE' and e.suppression_status='CLEAR') as recent_cleared_distinct_phones_pre_org,
  (select jsonb_agg(to_jsonb(s) order by s.id) from stats s) as groups;
commit;
