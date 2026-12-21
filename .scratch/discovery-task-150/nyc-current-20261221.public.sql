begin read only;
set local time zone 'UTC';
set local statement_timeout='20s';
set local role service_role;
select set_config('signflow.expected_nyc_candidate_ids',coalesce(jsonb_agg(id::text order by id),'[]'::jsonb)::text,true) <> '' as scope_bound
from private.discovery_leads where actor_key='system:task150:nyc-current:20261221' and region_id=65;
set local role anon;
with snapshot as materialized (
 select api.read_public_discovery_snapshot('US:NY:CITY:NEW_YORK_CITY',30,200) as result
), expected as (
 select value as id from jsonb_array_elements_text(current_setting('signflow.expected_nyc_candidate_ids')::jsonb)
), items as (
 select value as row from snapshot cross join lateral jsonb_array_elements(result->'items')
)
select jsonb_build_object(
 'coverageStatus',(select result->>'coverageStatus' from snapshot),
 'totalItems',(select count(*) from items),
 'expected',(select count(*) from expected),
 'newItems',(select count(*) from items join expected on items.row->>'id'=expected.id),
 'newWithSource',(select count(*) from items join expected on items.row->>'id'=expected.id
  where items.row#>>'{renovationEvidence,sourceKey}'='us-ny-nyc-dob-now-job-application-filings'),
 'contactCount',(select coalesce(sum(jsonb_array_length(row->'contacts')),0) from items),
 'truncated',(select result->'itemsTruncated' from snapshot)) as result;
commit;
