set statement_timeout='20s';
select jsonb_build_object('checkedAt',statement_timestamp(),
 'counts',jsonb_build_object('leads',(select count(*) from private.discovery_leads),
 'records',(select count(*) from private.discovery_records),'contacts',(select count(*) from private.discovery_contact_candidates)),
 'items',jsonb_agg(jsonb_build_object('leadId',l.id,'recordId',r.id,'industryLabel',l.industry_label,
  'displayIndustryLabel',private.discovery_lead_display_fields(l.id)->>'industryLabel',
  'hasPermitNumber',l.permit_number is not null,'displayHasPermitNumber',private.discovery_lead_display_fields(l.id)->>'permitNumber' is not null,
  'hasDescription',l.scope_description is not null,'displayHasDescription',private.discovery_lead_display_fields(l.id)->>'description' is not null,
  'recordBodyHashMatches','sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')=r.raw_hash,
  'rawHash',r.raw_hash,'appliedOn',l.applied_on,'identityStatus',l.identity_status,'signCheckStatus',l.sign_check_status,
  'sameFieldRecord',l.field_record_id=r.id,'sameAddressRecord',l.address_record_id=r.id))) as proof
from private.discovery_leads l join private.discovery_records r on r.id=l.renovation_record_id
where l.id in (33,34,35) and r.source_id=335 and l.region_id=37;
