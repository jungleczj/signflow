-- Check only the public application snapshot used by the website, without returning raw fields.
set time zone 'UTC';
set statement_timeout='20s';
set role anon;
with groups as materialized (
 select key,api.read_public_discovery_snapshot(key,30,200) as snapshot
 from (values ('US:CA:CITY:LOS_ANGELES'), ('US:NY:CITY:NEW_YORK_CITY')) k(key)
)
select key, snapshot->>'readStatus' as read_status, snapshot->'matchingLeadCount' as matching,
 jsonb_array_length(snapshot->'items') as visible,
 (select jsonb_agg((v->>'id')::int order by (v->>'id')::int) from jsonb_array_elements(snapshot->'items') v
    where (v->>'id')::int between 43 and 50) as new_ids
from groups order by key;
