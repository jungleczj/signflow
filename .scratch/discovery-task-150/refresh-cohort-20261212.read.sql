set time zone 'UTC';
set statement_timeout='20s';
with sites as (
 select l.id,l.address_record_id, l.field_record_id,l.renovation_record_id, l.industry_label,l.sign_check_status,
 l.identity_status,l.supplier_selection,l.applied_on,
 l.latitude is not null and l.longitude is not null as has_point,
 pr.raw_payload#>>'{siteProof,coordinateCheck}' as coordinate_check,
 exists(select 1 from jsonb_array_elements(convert_from(decode(a.raw_payload->>'body','base64'),'UTF8')::jsonb)
    with ordinality as e(v,n)
    where pr.raw_payload#>'{siteProof,parcelSelectors}' ? ('$['||(e.n-1)::text||']') and v->>'tcad_id'=pr.raw_payload#>>'{siteProof,appraisalId}'
    and v->>'original_address1'=l.address and v->>'original_state'='TX' and v->>'original_city'='AUSTIN'
    and l.address=pr.raw_payload#>>'{row,project_name}' and l.unit is not distinct from pr.raw_payload#>>'{siteProof,unit}'
    and a.raw_hash=pr.raw_payload#>>'{siteProof,referenceHash}' and a.source_id=353
    and a.raw_hash='sha256:'||encode(sha256(decode(a.raw_payload->>'body','base64')),'hex')
    and pr.raw_hash='sha256:'||encode(sha256(decode(pr.raw_payload->>'body','base64')),'hex')
    and pr.id=l.field_record_id and l.applied_on=pr.applied_on) as proven
 from private.discovery_leads l join private.discovery_records a on l.address_record_id=a.id
 join private.discovery_records pr on l.renovation_record_id=pr.id
 where l.region_id=87 and pr.source_id=330 and l.actor_key='system:task150:austin-pr-site-v1'
)
select jsonb_agg(sites order by id) as items from sites;
