-- User decision 2026-12-09: official original application contacts are direct
-- records, without confidence calculation. External discovery keeps its gate.
alter table private.discovery_contact_candidates
  add column verification_method text not null default 'EXTERNAL_MULTISOURCE'
  check (verification_method in ('EXTERNAL_MULTISOURCE','PRIMARY_APPLICATION_RECORD'));

create function private.discovery_primary_contact_proof(p_candidate_id bigint)
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'sourceKey',s.source_key,'recordId',r.source_record_id,'url',r.source_url,
    'observedAt',r.observed_at,'rawHash',r.raw_hash,
    'permissionStatus',r.permission_status,'permissionUrl',r.permission_url,
    'fieldSelector',claim.value->>'fieldSelector'
  )
  from private.discovery_contact_candidates c
  join private.discovery_leads l on l.id=c.lead_id
  join private.discovery_records r on r.id=c.identity_record_id
  join private.discovery_source_catalog s on s.id=r.source_id
  cross join lateral jsonb_array_elements(case
    when jsonb_typeof(r.raw_payload#>'{primaryExtraction,contacts}')='array'
      then r.raw_payload#>'{primaryExtraction,contacts}' else '[]'::jsonb end) claim(value)
  where c.id=p_candidate_id and c.verification_method='PRIMARY_APPLICATION_RECORD'
    and c.channel in ('PHONE','EMAIL')
    and c.identity_status='VERIFIED' and c.permission_status='PUBLIC_BUSINESS'
    and r.permission_status in ('PUBLIC_READ','APPROVED')
    and r.observed_at<=statement_timestamp()
    and s.permission_status in ('PUBLIC_READ','APPROVED')
    and s.status in ('VERIFIED','ACTIVE')
    and r.raw_payload->>'format'='HTTP_RESPONSE_BODY_BASE64_V1'
    and r.raw_payload->>'httpStatus'='200'
    and r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')
    and r.raw_payload#>>'{primaryExtraction,ruleVersion}'='primary-application-fields-v1'
    and r.raw_payload#>>'{primaryExtraction,leadKey}'=l.lead_key
    and r.raw_payload#>>'{primaryExtraction,applicationRecordId}'=(
      select parent.source_record_id from private.discovery_records parent where parent.id=l.renovation_record_id
    )
    and claim.value->>'channel'=c.channel
    and claim.value->>'contactValue'=c.contact_value
    and claim.value->>'role'=c.role_label
    and length(btrim(claim.value->>'fieldSelector')) between 1 and 500
    and exists (select 1 from private.discovery_contact_evidence e
      where e.candidate_id=c.id and e.record_id=r.id and e.claim_type='CONTACT_VALUE')
    and not exists (select 1 from private.discovery_source_catalog newer
      where newer.source_key=s.source_key and newer.source_version>s.source_version
        and (newer.permission_status='NOT_ALLOWED' or newer.status in ('PAUSED','REJECTED')))
    and (
      (s.source_key='us-nd-fargo-commercial-plan-reviews'
       and s.configuration#>>'{primaryContactRecipe,kind}'='FARGO_PERMIT'
       and r.source_url ~ '^https://permits[.]fargond[.]gov/PrmtView[.]aspx[?]ref=[A-Za-z0-9]+$')
      or (s.source_key='contact:tdlr-tenant'
       and s.configuration#>>'{primaryContactRecipe,kind}'='TDLR_TABS'
       and r.source_url='https://www.tdlr.texas.gov/TABS/Projects/'||r.source_record_id
       and r.source_record_id ~ '^TABS[0-9]{10}$')
      or (s.source_key='us-la-new-orleans-submitted-building'
       and s.configuration#>>'{primaryContactRecipe,kind}'='NOLA_PERMIT'
       and r.source_url ~ '^https://onestopapp[.]nola[.]gov/(PrmtView|LicView)[.]aspx[?]ref=[A-Za-z0-9]+$')
    )
  order by r.id,claim.value->>'fieldSelector'
  limit 1;
$$;
revoke all on function private.discovery_primary_contact_proof(bigint)
  from public,anon,authenticated,service_role;
