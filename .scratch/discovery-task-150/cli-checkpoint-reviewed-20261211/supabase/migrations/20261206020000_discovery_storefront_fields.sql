-- source: supabase/schemas/156_discovery_storefront_fields.sql
-- OUR DESIGN: typed, source-backed display facts on the existing shared archive.
-- Existing raw evidence is immutable. No tenant, contact or write surface changes.
alter table private.discovery_leads
  add column permit_number text,
  add column permit_type text,
  add column work_class text,
  add column sub_type text,
  add column scope_description text,
  add column city text,
  add column state_code text,
  add column postal_code text,
  add column postal_status text not null default 'UNKNOWN',
  add column postal_notes text,
  add column latitude double precision,
  add column longitude double precision,
  add column industry_label text,
  add column website_url text,
  add column opening_text text,
  add column field_record_id bigint references private.discovery_records(id) on delete restrict,
  add column address_record_id bigint references private.discovery_records(id) on delete restrict,
  add column website_record_id bigint references private.discovery_records(id) on delete restrict,
  add column opening_record_id bigint references private.discovery_records(id) on delete restrict,
  add constraint discovery_leads_field_source_required check (
    (permit_number is null and permit_type is null and work_class is null and sub_type is null and scope_description is null and latitude is null and longitude is null and industry_label is null)
    or field_record_id is not null
  ),
  add constraint discovery_leads_field_coordinates check (
    (latitude is null and longitude is null)
    or (latitude is not null and longitude is not null and latitude between -90 and 90 and longitude between -180 and 180)
  ),
  add constraint discovery_leads_field_locality check (
    (city is null and state_code is null and postal_code is null) or address_record_id is not null
  ),
  add constraint discovery_leads_field_postal_status check (postal_status in ('UNKNOWN','VERIFIED','CONFLICT')),
  add constraint discovery_leads_field_postal_check check (
    (postal_code is null or postal_code ~ '^[0-9]{5}(-[0-9]{4})?$')
    and (postal_status <> 'CONFLICT' or (postal_code is null and postal_notes is not null))
  ),
  add constraint discovery_leads_field_state_check check (state_code is null or state_code ~ '^[A-Z]{2}$'),
  add constraint discovery_leads_field_website_check check (
    website_url is null or (website_record_id is not null and website_url ~ '^https://')
  ),
  add constraint discovery_leads_field_opening_check check (
    opening_text is null or opening_record_id is not null
  );
create index discovery_leads_field_record_idx on private.discovery_leads(field_record_id);
create index discovery_leads_address_record_idx on private.discovery_leads(address_record_id);
create index discovery_leads_website_record_idx on private.discovery_leads(website_record_id);
create index discovery_leads_opening_record_idx on private.discovery_leads(opening_record_id);

-- Owner-only helper: exact, whitelisted business fields; never decode raw HTML
-- or return arbitrary source data, candidate contacts, owner/applicant fields.
create function private.discovery_lead_display_fields(p_lead_id bigint)
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'permitNumber',l.permit_number,'permitType',l.permit_type,
    'workClass',l.work_class,'subType',l.sub_type,'description',l.scope_description,
    'city',case when a.id is not null then l.city end,
    'stateCode',case when a.id is not null then l.state_code end,
    'postalCode',case when a.id is not null then l.postal_code end,
    'postalStatus',l.postal_status,'postalNotes',l.postal_notes,
    'latitude',l.latitude,'longitude',l.longitude,'industryLabel',l.industry_label,
    'websiteUrl',case when w.id is not null then l.website_url end,
    'expectedOpeningText',case when o.id is not null then l.opening_text end,
    'expectedOpeningSourceUrl',o.source_url,
    'sourceAgency',case when s.provider_platform = 'Socrata' or s.source_key='TX-AUSTIN-PLAN-REVIEW' then 'City of Austin' else s.name end,
    'evidence',coalesce((select jsonb_agg(jsonb_build_object(
      'sourceKey',es.source_key,'recordId',e.source_record_id,'url',e.source_url,
      'observedAt',e.observed_at,'rawHash',e.raw_hash,'permissionStatus',e.permission_status,'permissionUrl',e.permission_url
    ) order by e.id) from private.discovery_records e
      join private.discovery_source_catalog es on es.id=e.source_id
      where e.id in (f.id,a.id,w.id,o.id) and e.permission_status in ('PUBLIC_READ','APPROVED') and e.observed_at<=statement_timestamp()),'[]'::jsonb)
  )
  from private.discovery_leads l
  join private.discovery_records f on f.id=l.field_record_id
    and f.permission_status in ('PUBLIC_READ','APPROVED') and f.observed_at<=statement_timestamp()
  join private.discovery_source_catalog s on s.id=f.source_id
  left join private.discovery_records a on a.id=l.address_record_id
    and a.permission_status in ('PUBLIC_READ','APPROVED') and a.observed_at<=statement_timestamp()
  left join private.discovery_records w on w.id=l.website_record_id
    and w.permission_status in ('PUBLIC_READ','APPROVED') and w.observed_at<=statement_timestamp()
  left join private.discovery_records o on o.id=l.opening_record_id
    and o.permission_status in ('PUBLIC_READ','APPROVED') and o.observed_at<=statement_timestamp()
  where l.id=p_lead_id;
$$;
revoke all on function private.discovery_lead_display_fields(bigint) from public,anon,authenticated,service_role;


-- Forward definitions from schema150; only facts projection added.
-- OUR DESIGN: a member-gated projection of shared public research, never tenant
-- CRM ownership. No raw payload, owner/applicant fields or durable opportunity ID.
-- Source snapshots remain historical; this read does not refresh any source.
create or replace function private.read_discovery_archive(
  p_organization_id bigint,
  p_region_key text,
  p_days integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
set timezone = 'UTC'
as $$
declare
  v_now timestamptz := statement_timestamp();
  v_today date := (v_now at time zone 'UTC')::date;
  v_region private.discovery_regions%rowtype;
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  if p_organization_id is null or p_organization_id <= 0
     or not private.has_active_membership(p_organization_id)
     or not exists (
       select 1 from app.organizations o
       where o.id = p_organization_id and o.status = 'active'
     ) then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;
  if p_days is null or p_days < 1 or p_days > 30
     or p_region_key is null or length(p_region_key) > 120
     or p_region_key !~ '^[A-Z0-9][A-Z0-9:_-]{1,119}$' then
    raise exception using errcode = '22023', message = 'DISCOVERY_QUERY_INVALID';
  end if;

  select r.* into v_region from private.discovery_regions r
  where r.region_key = p_region_key;
  if not found then
    return jsonb_build_object(
      'regionKey', p_region_key, 'coverageStatus', 'UNAVAILABLE',
      'checkedAt', null, 'items', '[]'::jsonb,
      'matchingLeadCount', 0, 'itemsTruncated', false,
      'sourceStatus', jsonb_build_array(jsonb_build_object(
        'readStatus', 'REGION_NOT_REGISTERED'
      ))
    );
  end if;

  with recursive region_ancestors as (
    select v_region.id as id, v_region.parent_id as parent_id, 0 as depth
    union all
    select r.id, r.parent_id, a.depth + 1
    from private.discovery_regions r
    join region_ancestors a on r.id = a.parent_id
    where a.depth < 6
  ), matching_leads as materialized (
    select l.* from private.discovery_leads l
    where l.region_id = v_region.id
      -- Applied DATE is the source's nominal date, not observed/ingested time.
      and l.applied_on >= v_today - (p_days - 1)
      and l.applied_on <= v_today
  ), selected_leads as materialized (
    select l.* from matching_leads l
    order by l.applied_on desc, l.id desc limit 200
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
      and r.observed_at <= v_now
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
        select 1 from private.discovery_contact_evidence f
        where f.candidate_id = c.id and f.claim_type = 'CONFLICT'
      ) as has_conflict
    from private.discovery_contact_candidates c
    join selected_leads l on l.id = c.lead_id
    left join independent_claims e on e.candidate_id = c.id
    group by c.id
  ), scored_candidates as (
    -- contact-multisource-v1, deterministic 0..100; score cannot waive gates.
    select c.*,
      20 * least(c.identity_channels, 2) +
      20 * least(c.contact_channels, 2) +
      10 * least(c.role_channels, 1) +
      case when c.first_party_contact then 10 else 0 end as verification_score
    from candidate_metrics c
  ), eligible_candidates as (
    select c.* from scored_candidates c
    where c.permission_status = 'PUBLIC_BUSINESS'
      and c.identity_status = 'VERIFIED'
      and c.identity_record_id is not null
      and c.confidence_level <> 'REJECTED'
      and not c.has_conflict
      and c.identity_channels >= 2 and c.contact_channels >= 2
      and c.first_party_contact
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
  ), contact_destinations as (
    select c.*,
      regexp_replace(regexp_replace(regexp_replace(lower(btrim(c.contact_value)),
        '(extension|ext[.]?|x)[[:space:]]*[0-9]+[[:space:]]*$', ''),
        '[^0-9]', '', 'g'), '^1([0-9]{10})$', '\1') as phone_key,
      regexp_replace(case when c.channel = 'EMAIL'
        then split_part(lower(btrim(c.contact_value)), '@', 2)
        else split_part(regexp_replace(lower(btrim(c.contact_value)),
          '^https?://', ''), '/', 1)
        end, '^www\.', '') as domain_key
    from winners c
  ), organization_suppressions as materialized (
    select s.entity_kind, lower(btrim(s.entity_key)) as entity_key,
      regexp_replace(regexp_replace(lower(btrim(s.entity_key)),
        '(extension|ext[.]?|x)[[:space:]]*[0-9]+[[:space:]]*$', ''),
        '[^0-9]', '', 'g') as phone_digits,
      regexp_replace(split_part(regexp_replace(lower(btrim(s.entity_key)),
        '^https?://', ''), '/', 1), '^www\.', '') as domain_key
    from app.entity_suppressions s
    where s.organization_id = p_organization_id
  ), contact_suppression as (
    select c.*,
      case
        when c.suppression_status = 'SUPPRESSED' or exists (
          select 1 from organization_suppressions s
          where (s.entity_kind = 'CONTACT' and s.entity_key in (
              lower(c.candidate_key), c.id::text
            ))
            or (s.entity_kind = 'BUSINESS_ENTITY' and s.entity_key in (
              lower(l.lead_key), lower(l.business_name), lower(l.entity_name)
            ))
            or (s.entity_kind = 'PHONE' and c.channel in ('PHONE', 'WHATSAPP')
              and regexp_replace(s.phone_digits, '^1([0-9]{10})$', '\1') = c.phone_key)
            or (s.entity_kind = 'EMAIL' and c.channel = 'EMAIL'
              and s.entity_key = lower(btrim(c.contact_value)))
            or (s.entity_kind = 'DOMAIN' and c.channel in (
                'EMAIL', 'WEBSITE', 'FACEBOOK', 'INSTAGRAM', 'LINKEDIN', 'OTHER'
              ) and (s.domain_key = c.domain_key
                or right(c.domain_key, length(s.domain_key) + 1) = '.' || s.domain_key))
        ) then 'SUPPRESSED'
        -- There is no durable archive->tenant identity bridge. A nonmatching
        -- tenant object suppression cannot be certified unrelated; fail closed.
        when c.suppression_status <> 'CLEAR' or exists (
          select 1 from organization_suppressions s
          where s.entity_kind in ('OPPORTUNITY', 'CONTACT', 'BUSINESS_ENTITY')
             or (s.entity_kind = 'DOMAIN' and c.channel in ('PHONE', 'WHATSAPP'))
             or (s.entity_kind = 'DOMAIN' and
               s.domain_key !~ '^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$')
             or (s.entity_kind = 'PHONE' and c.channel in ('PHONE', 'WHATSAPP')
               and s.phone_digits !~ '^1?[0-9]{10}$')
             or (s.entity_kind = 'EMAIL' and c.channel = 'EMAIL' and
               s.entity_key !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
        ) or c.channel not in (
          'PHONE', 'WHATSAPP', 'EMAIL', 'WEBSITE', 'FACEBOOK', 'INSTAGRAM', 'LINKEDIN'
        ) or (c.channel in ('PHONE', 'WHATSAPP') and c.phone_key !~ '^[0-9]{10}$')
          or (c.channel = 'EMAIL' and lower(btrim(c.contact_value))
            !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
          or (c.channel in ('WEBSITE', 'FACEBOOK', 'INSTAGRAM', 'LINKEDIN')
            and (c.contact_value !~ '^https://' or c.domain_key
              !~ '^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$')
        ) then 'UNASSESSED'
        else 'CLEAR'
      end as organization_suppression_status
    from contact_destinations c join selected_leads l on l.id = c.lead_id
  ), projected_records as (
    select r.id, r.observed_at, jsonb_build_object(
      'sourceKey', s.source_key, 'recordId', r.source_record_id,
      'url', r.source_url, 'observedAt', r.observed_at,
      'rawHash', r.raw_hash, 'permissionStatus', r.permission_status,
      'permissionUrl', r.permission_url,
      -- No dedicated permit-number column exists. Never decode raw_payload here.
      'permitNumber', null, 'recordStatus', r.source_status
    ) as provenance
    from private.discovery_records r
    join private.discovery_source_catalog s on s.id = r.source_id
    where r.id in (
      select l.renovation_record_id from selected_leads l
      union select l.identity_record_id from selected_leads l
      union select e.record_id from candidate_evidence e
    ) and r.permission_status in ('PUBLIC_READ', 'APPROVED')
      and r.observed_at <= v_now
  ), projected_contacts as (
    select c.lead_id, jsonb_build_object(
      'id', c.id::text,
      'name', case when c.organization_suppression_status = 'CLEAR'
        then c.display_name else null end,
      'role', case when c.role_channels > 0 then c.role_label else null end,
      'channel', c.channel,
      'contactValue', case when c.organization_suppression_status = 'CLEAR'
        then c.contact_value else null end,
      'identityStatus', c.identity_status,
      'buyerAuthority', case when exists (
        select 1 from candidate_evidence e
        where e.candidate_id = c.id and e.record_id = c.authority_record_id
          and e.claim_type = 'BUYER_AUTHORITY'
      ) then c.buyer_authority else 'UNKNOWN' end,
      'reachability', case when exists (
        select 1 from candidate_evidence e
        where e.candidate_id = c.id and e.record_id = c.reachability_record_id
          and e.claim_type = 'REACHABILITY'
      ) then c.reachability else 'UNKNOWN' end,
      'permissionStatus', c.permission_status,
      'suppressionStatus', c.organization_suppression_status,
      'verification', jsonb_build_object(
        'state', 'VERIFIED_MULTI_SOURCE',
        'independentIdentityChannels', c.identity_channels,
        'independentContactChannels', c.contact_channels,
        'independentRoleChannels', c.role_channels,
        'hasFirstPartyContact', c.first_party_contact, 'hasConflict', false,
        'score', c.verification_score, 'ruleVersion', 'contact-multisource-v1'
      ),
      'evidenceProvenance', coalesce((
        select jsonb_agg(p.provenance || jsonb_build_object(
          'claimType', e.claim_type, 'firstParty', e.first_party,
          'independenceKey', e.independence_key, 'sourceFamily', e.source_family
        ) order by e.claim_type, e.record_id)
        from candidate_evidence e join projected_records p on p.id = e.record_id
        where e.candidate_id = c.id
      ), '[]'::jsonb)
    ) as contact
    -- Withhold the entire contact, including any URL that embeds its value,
    -- whenever organization suppression cannot be safely cleared.
    from contact_suppression c
    where c.organization_suppression_status = 'CLEAR'
  ), projected_items as (
    select l.applied_on, l.id, jsonb_build_object(
      'id', l.id::text, 'leadKey', l.lead_key,
      -- Request context for suppression only, never durable tenant ownership.
      'organizationId', p_organization_id::text, 'regionKey', p_region_key,
      'businessName', l.business_name, 'address', l.address, 'unit', l.unit,
      'facts', private.discovery_lead_display_fields(l.id),
      'plannedUse', l.planned_use, 'appliedOn', l.applied_on,
      'signCheckStatus', l.sign_check_status, 'signCheckedAt', l.sign_checked_at,
      'signCheckEvidence', jsonb_build_object(
        'scope', jsonb_build_object('address', l.address, 'unit', l.unit),
        'status', l.sign_check_evidence ->> 'status',
        'sbQueryUrl', case when l.sign_check_evidence ->> 'sb_query_url' ~ '^https://'
          then l.sign_check_evidence ->> 'sb_query_url' else null end,
        'signConstructionQueryUrl', case when l.sign_check_evidence ->> 'sign_construction_query_url' ~ '^https://'
          then l.sign_check_evidence ->> 'sign_construction_query_url' else null end,
        'sbRows', case when jsonb_typeof(l.sign_check_evidence -> 'sb_rows') = 'number'
          then l.sign_check_evidence -> 'sb_rows' else null end,
        'signConstructionRows', case when jsonb_typeof(l.sign_check_evidence -> 'sign_construction_rows') = 'number'
          then l.sign_check_evidence -> 'sign_construction_rows' else null end,
        -- OUR DESIGN: an archived negative check needs review after 24 hours.
        'freshnessStatus', case
          when l.sign_checked_at is null then 'NOT_CHECKED'
          when l.sign_checked_at > v_now then 'UNKNOWN'
          when l.sign_checked_at < v_now - interval '24 hours' then 'STALE'
          else 'ARCHIVED_SNAPSHOT' end,
        'validUntil', l.sign_checked_at + interval '24 hours', 'isLive', false
      ),
      'supplierSelection', 'UNKNOWN', 'identityStatus', l.identity_status,
      'identityEvidence', i.provenance,
      'qualificationVersion', l.qualification_version,
      'renovationEvidence', p.provenance,
      'contacts', coalesce((select jsonb_agg(c.contact order by c.contact ->> 'id')
        from projected_contacts c where c.lead_id = l.id), '[]'::jsonb)
    ) as item
    from selected_leads l
    join projected_records p on p.id = l.renovation_record_id
    left join projected_records i on i.id = l.identity_record_id
  ), routed_sources as (
    select distinct on (r.region_id, s.source_key, r.purpose)
      r.region_id, r.purpose, r.priority, r.coverage_scope, s.*
    from private.discovery_region_source_routes r
    join region_ancestors a on a.id = r.region_id
    join private.discovery_source_catalog routed on routed.id = r.source_id
    join private.discovery_source_catalog s on s.source_key = routed.source_key
    order by r.region_id, s.source_key, r.purpose,
      (s.verification in ('VERIFIED_CONTENT', 'SAMPLE_READ')) desc, s.source_version desc
  ), projected_sources as (
    select jsonb_build_object(
      'sourceKey', s.source_key, 'sourceVersion', s.source_version,
      'purpose', s.purpose, 'status', s.status, 'verification', s.verification,
      'permissionStatus', s.permission_status, 'permissionUrl', s.permission_url,
      'sourceUrl', s.source_url, 'coverageScope', s.coverage_scope,
      'checkedAt', s.checked_at, 'sampleReadable', s.sample_readable,
      'earlyLeadReady', s.early_lead_ready, 'updateFrequency', s.update_frequency,
      'contactSearches', searches.summary,
      'readStatus', case
        when searches.has_unavailable then 'SOURCE_UNAVAILABLE'
        when searches.has_not_allowed then 'NOT_ALLOWED'
        when s.permission_status not in ('PUBLIC_READ', 'APPROVED') then 'PERMISSION_NOT_APPROVED'
        when s.status in ('PAUSED', 'REJECTED') then 'SOURCE_UNAVAILABLE'
        when s.checked_at is null then 'NOT_CHECKED'
        when s.status <> 'ACTIVE' then 'SOURCE_NOT_ACTIVE'
        when s.checked_at < v_now - interval '24 hours' then 'STALE'
        else 'ARCHIVED_SNAPSHOT' end
    ) as source, s.priority, s.source_key
    from routed_sources s
    cross join lateral (
      select jsonb_build_object(
        'leadScope', 'RETURNED_ITEMS',
        'checkedLeadCount', count(*) filter (where q.outcome <> 'NOT_RUN'),
        'foundLeadCount', count(*) filter (where q.outcome = 'FOUND'),
        'notFoundLeadCount', count(*) filter (where q.outcome = 'NOT_FOUND'),
        'notRunLeadCount', count(*) filter (where q.outcome = 'NOT_RUN'),
        'unavailableLeadCount', count(*) filter (where q.outcome = 'UNAVAILABLE'),
        'notAllowedLeadCount', count(*) filter (where q.outcome = 'NOT_ALLOWED'),
        'ambiguousLeadCount', count(*) filter (where q.outcome = 'AMBIGUOUS'),
        'lastCheckedAt', max(q.checked_at)
      ) as summary,
        coalesce(bool_or(q.outcome = 'UNAVAILABLE'), false) as has_unavailable,
        coalesce(bool_or(q.outcome = 'NOT_ALLOWED'), false) as has_not_allowed
      from (
        select distinct on (q.lead_id) q.lead_id, q.outcome, q.checked_at
        from private.discovery_contact_searches q
        join private.discovery_source_catalog original on original.id = q.source_id
        join selected_leads l on l.id = q.lead_id
        where original.source_key = s.source_key
        order by q.lead_id, q.checked_at desc nulls last, q.id desc
      ) q
    ) searches
  )
  select jsonb_build_object(
    'regionKey', p_region_key, 'coverageStatus', v_region.coverage_status,
    'checkedAt', coalesce(v_region.checked_at,
      (select max(r.observed_at) from projected_records r)),
    'matchingLeadCount', (select count(*) from matching_leads),
    'itemsTruncated', (select count(*) > 200 from matching_leads),
    'items', coalesce((select jsonb_agg(i.item order by i.applied_on desc, i.id desc)
      from projected_items i), '[]'::jsonb),
    'sourceStatus', coalesce((select jsonb_agg(s.source order by s.priority, s.source_key)
      from projected_sources s), '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
        'readStatus', 'CONTACT_VERIFICATION_SUMMARY',
        'ruleVersion', 'contact-multisource-v1', 'leadScope', 'RETURNED_ITEMS',
        'candidateCount', (select count(*) from scored_candidates),
        'eligibleContactCount', (select count(*) from eligible_candidates),
        'winnerCount', (select count(*) from winners),
        'withheldContactCount', (select count(*) from contact_suppression
          where organization_suppression_status <> 'CLEAR'),
        'ambiguousLeadCount', (select count(*) from (
          select lead_id from top_candidates group by lead_id having count(*) > 1
        ) ambiguous),
        'selectionStatus', case when exists (
          select 1 from top_candidates group by lead_id having count(*) > 1
        ) then 'AMBIGUOUS' else 'EVALUATED' end
      ))
  ) into v_result;
  return v_result;
end;
$$;

-- The exposed entry point has no elevated privileges. Table grants remain denied.
create or replace function api.read_discovery_archive(
  p_organization_id bigint,
  p_region_key text,
  p_days integer default 30
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.read_discovery_archive(p_organization_id, p_region_key, p_days);
$$;

revoke all on function private.read_discovery_archive(bigint, text, integer)
  from public, anon, authenticated, service_role;
revoke all on function api.read_discovery_archive(bigint, text, integer)
  from public, anon, authenticated, service_role;
grant execute on function private.read_discovery_archive(bigint, text, integer) to authenticated;
grant execute on function api.read_discovery_archive(bigint, text, integer) to authenticated;

-- Forward definition from schema153; only facts projection added.
-- FORWARD FIX 2: PostgREST in this project exposes only the api schema
-- (rpc/read_public_discovery_snapshot resolves as api.*). The public-schema
-- entry point from 20261205101000 is unreachable via PostgREST. This migration
-- grants anon USAGE on api (all other api functions revoke anon EXECUTE and stay
-- protected) and restores the api-schema entry point. No deployed migration is
-- edited; every step is additive/forward.
grant usage on schema api to anon;

-- OUR DESIGN: anonymous, read-only projection of the shared public research
-- archive for the no-login opportunities preview. This is public-source
-- intelligence, NOT tenant CRM and NOT outreach state. It intentionally
-- withholds contact values, raw payloads, owner/applicant people fields,
-- organization ownership and every write surface. Only the display fields
-- required to render an early-storefront opportunity are exposed.
--
-- The projection deliberately mirrors the shape consumed by
-- projectDiscoveryArchive so the web app can reuse the same validated
-- read model. contacts is always empty: multi-source contact publication is
-- a separate member-gated contract and never crosses this anonymous boundary.
-- Placed in `public` (not `api`) on purpose: anon has USAGE on `public` but not
-- on `api`, which is reserved for authenticated/service surfaces. PostgREST can
-- therefore invoke this anonymous entry point while every underlying private
-- table stays denied (anon has no USAGE on private).
create or replace function api.read_public_discovery_snapshot(
  p_region_key text,
  p_days integer default 30,
  p_limit integer default 200
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
set timezone = 'UTC'
as $$
declare
  v_now timestamptz := statement_timestamp();
  v_today date := (v_now at time zone 'UTC')::date;
  v_region private.discovery_regions%rowtype;
  v_result jsonb;
begin
  -- Anonymous callers never see an auth-specific error; malformed input is
  -- rejected uniformly so the boundary cannot be probed for membership state.
  if p_days is null or p_days < 1 or p_days > 30
     or p_limit is null or p_limit < 1 or p_limit > 200
     or p_region_key is null or length(p_region_key) > 120
     or p_region_key !~ '^[A-Z0-9][A-Z0-9:_-]{1,119}$' then
    raise exception using errcode = '22023', message = 'DISCOVERY_QUERY_INVALID';
  end if;

  select r.* into v_region from private.discovery_regions r
  where r.region_key = p_region_key;
  if not found then
    return jsonb_build_object(
      'regionKey', p_region_key, 'coverageStatus', 'UNAVAILABLE',
      'checkedAt', null, 'items', '[]'::jsonb,
      'matchingLeadCount', 0, 'itemsTruncated', false,
      'sourceStatus', jsonb_build_array(jsonb_build_object(
        'readStatus', 'REGION_NOT_REGISTERED'))
    );
  end if;

  with matching_leads as materialized (
    select l.* from private.discovery_leads l
    where l.region_id = v_region.id
      and l.applied_on >= v_today - (p_days - 1)
      and l.applied_on <= v_today
  ), selected_leads as materialized (
    select l.* from matching_leads l
    order by l.applied_on desc, l.id desc limit p_limit
  ), public_records as materialized (
    select r.id, s.source_key, r.source_record_id, r.source_url,
      r.observed_at, r.raw_hash, r.permission_status, r.permission_url,
      r.source_status
    from private.discovery_records r
    join private.discovery_source_catalog s on s.id = r.source_id
    where r.permission_status in ('PUBLIC_READ', 'APPROVED')
      and r.observed_at <= v_now
  ), projected_items as (
    select l.applied_on, l.id, jsonb_build_object(
      -- No durable tenant identity: anonymous callers get a non-tenant marker.
      'id', l.id::text,
      'leadKey', l.lead_key,
      'organizationId', 'public',
      'regionKey', p_region_key,
      'businessName', l.business_name,
      'facts', private.discovery_lead_display_fields(l.id),
      'address', l.address,
      'unit', l.unit,
      'plannedUse', l.planned_use,
      'appliedOn', l.applied_on,
      'signCheckStatus', l.sign_check_status,
      'signCheckedAt', l.sign_checked_at,
      'signCheckEvidence', jsonb_build_object(
        'scope', jsonb_build_object('address', l.address, 'unit', l.unit),
        'status', l.sign_check_evidence ->> 'status',
        'sbRows', case when jsonb_typeof(l.sign_check_evidence -> 'sb_rows') = 'number'
          then l.sign_check_evidence -> 'sb_rows' else null end,
        'signConstructionRows', case when jsonb_typeof(l.sign_check_evidence -> 'sign_construction_rows') = 'number'
          then l.sign_check_evidence -> 'sign_construction_rows' else null end
      ),
      'supplierSelection', 'UNKNOWN',
      'identityStatus', l.identity_status,
      'qualificationVersion', l.qualification_version,
      'renovationEvidence', jsonb_build_object(
        'sourceKey', p.source_key,
        'recordId', p.source_record_id,
        'url', p.source_url,
        'observedAt', p.observed_at,
        'rawHash', p.raw_hash,
        'permissionStatus', p.permission_status,
        'permissionUrl', p.permission_url,
        'permitNumber', null,
        'recordStatus', p.source_status
      ),
      -- Contacts are never published through the anonymous boundary.
      'contacts', '[]'::jsonb
    ) as item
    from selected_leads l
    join public_records p on p.id = l.renovation_record_id
  )
  select jsonb_build_object(
    'regionKey', p_region_key,
    'coverageStatus', v_region.coverage_status,
    'checkedAt', coalesce(v_region.checked_at,
      (select max(r.observed_at) from public_records r)),
    'matchingLeadCount', (select count(*) from matching_leads),
    'itemsTruncated', (select count(*) > p_limit from matching_leads),
    'items', coalesce((select jsonb_agg(i.item order by i.applied_on desc, i.id desc)
      from projected_items i), '[]'::jsonb),
    'sourceStatus', jsonb_build_array(jsonb_build_object(
      'readStatus', 'PUBLIC_RESEARCH_SNAPSHOT',
      'isLive', false,
      'contactPublication', 'MEMBER_GATED'
    ))
  ) into v_result;
  return v_result;
end;
$$;

-- Anonymous execution on the exposed entry point only. The function is
-- security definer solely to read public-source rows through a fixed shape.
revoke all on function api.read_public_discovery_snapshot(text, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function api.read_public_discovery_snapshot(text, integer, integer) to anon, authenticated;
