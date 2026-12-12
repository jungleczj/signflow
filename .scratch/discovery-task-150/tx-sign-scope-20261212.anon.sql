set time zone 'UTC';
set statement_timeout='20s';
set role anon;
with data as materialized (select api.read_public_discovery_snapshot('US:TX:CITY:AUSTIN',30,200) as snapshot)
select (v->>'id')::bigint as id, v->>'signCheckStatus' as sign_status,
 v->>'supplierSelection' as supplier, v#>>'{signCheckEvidence,sbRows}' as sb_rows,
 v#>>'{signCheckEvidence,signConstructionRows}' is null as other_source_unchecked,
 (v::text ~* '"(applicant_phone|other_phone|private|rawPayload|primaryExtraction|contactValue)"[ ]*:') as has_private_fields
from data cross join lateral jsonb_array_elements(snapshot->'items') as item(v) order by id;
