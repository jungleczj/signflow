-- Task 150. Read-only shared public research, never tenant/Auth data.
begin read only;
set local role service_role;
set local statement_timeout='20s';
set local time zone 'UTC';
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo',
 'organization','NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE', 'capturedAt',statement_timestamp(),
 'count',(select count(*) from private.discovery_leads where region_id=65 and actor_key='system:task150:nyc-current:20261221'),
 'leads',coalesce((select jsonb_agg(jsonb_build_object(
   'lead',to_jsonb(l),'regionKey',r.region_key,'parent',to_jsonb(p),
   'parentSourceKey',s.source_key,'parentSourceVersion',s.source_version)
   order by l.id) from private.discovery_leads l
   join private.discovery_regions r on r.id=l.region_id
   join private.discovery_records p on p.id=l.renovation_record_id
   join private.discovery_source_catalog s on s.id=p.source_id
   where l.region_id=65 and l.actor_key='system:task150:nyc-current:20261221' and s.id=345),'[]'::jsonb)) as scope;
commit;
