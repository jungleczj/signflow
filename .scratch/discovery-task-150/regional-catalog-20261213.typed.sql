begin read only;
set local role service_role;
select (to_jsonb(v)->>'checked_at')::timestamptz = (j->>'checked_at')::timestamptz as same_instant,
 to_jsonb(v) @> j as json_containment,
 to_jsonb(v)->>'checked_at' as rendered_at, j->>'checked_at' as original_at
from (select '{"checked_at":"2026-12-13T01:37:05.012340+00:00","source_version":1}'::jsonb j) q
cross join lateral jsonb_populate_record(null::private.discovery_source_catalog,j) v;
commit;
