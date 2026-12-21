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

