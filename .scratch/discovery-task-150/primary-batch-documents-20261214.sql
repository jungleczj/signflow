-- Only archived original TDLR documents already explicitly bound to a lead.
begin read only;
set local role service_role;
set local statement_timeout='20s';
set local time zone 'UTC';
select coalesce(jsonb_agg(jsonb_build_object('leadId',l.id,'record',to_jsonb(d),
 'sourceKey',s.source_key,'sourceVersion',s.source_version) order by l.id,d.id),'[]'::jsonb) as documents
from private.discovery_leads l
join private.discovery_records d on d.raw_payload#>>'{primaryExtraction,leadKey}'=l.lead_key
join private.discovery_source_catalog s on s.id=d.source_id
where s.source_key='contact:tdlr-tenant'
  and d.raw_payload->>'format'='HTTP_RESPONSE_BODY_BASE64_V1'
  and d.raw_payload->>'httpStatus'='200';
commit;
