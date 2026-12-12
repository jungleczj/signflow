-- Actual public snapshot. No raw addresses, contact values or other exposed content.
set time zone 'UTC';
set statement_timeout='20s';
set role anon;
with scope as materialized (select api.read_public_discovery_snapshot('US:TX:CITY:AUSTIN',30,200) as snapshot)
select snapshot->>'readStatus' as status,jsonb_array_length(snapshot->'items') as visible,
 (select jsonb_agg((v->>'id')::bigint order by (v->>'id')::bigint) from jsonb_array_elements(snapshot->'items') v
   where (v->>'id')::bigint between 59 and 64) as added,
 (snapshot::text ~* '"(applicant_full_name|applicant_phone|other_phone|owner_phone|raw_payload|rawPayload|primaryExtraction|contactValue)"[ ]*:') as has_private_fields
from scope;
