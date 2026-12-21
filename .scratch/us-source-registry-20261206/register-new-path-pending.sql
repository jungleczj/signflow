-- The newly verified source joins each scoped lead's channel checklist.
-- A lookup not performed is explicitly NOT_RUN, never an invented no-match.
begin;
insert into private.discovery_contact_searches (
 search_key,lead_id,source_id,outcome,notes,actor_key
)
select '20261206:13812621:catalog:whatsopening',l.id,s.id,'NOT_RUN',
 'New source path registered. Current restaurant operator not identified; no search result claimed.',
 'system:reviewed-public-discovery:20261206'
from private.discovery_leads l cross join private.discovery_source_catalog s
where l.lead_key='US:TX:AUSTIN:PR:13812621'
 and s.source_key='contact:whatsopening' and s.source_version=1
on conflict(search_key) do nothing;
commit;
