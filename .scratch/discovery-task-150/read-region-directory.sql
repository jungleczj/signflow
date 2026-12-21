begin read only;
set local statement_timeout='20s';
select jsonb_build_object('capturedAt',statement_timestamp(),'regions',(
 select jsonb_agg(jsonb_build_object('key',r.region_key,'parentKey',p.region_key,'name',r.name,'stateCode',r.state_code,'type',r.region_type,'coverage',r.coverage_status,'checkedAt',r.checked_at,
 'sourceCount',(select count(distinct s.source_key) from private.discovery_region_source_routes q join private.discovery_source_catalog s on s.id=q.source_id where q.region_id=r.id and q.purpose in ('DISCOVER','DIRECTORY')),
 'archivedLeadCount',(select count(*) from private.discovery_leads l join private.discovery_records e on e.id=l.renovation_record_id where l.region_id=r.id and l.applied_on between (statement_timestamp() at time zone 'UTC')::date-29 and (statement_timestamp() at time zone 'UTC')::date and e.permission_status in ('PUBLIC_READ','APPROVED')))
 order by r.state_code nulls first,r.region_type,r.name)
 from private.discovery_regions r left join private.discovery_regions p on p.id=r.parent_id
)) as directory;
rollback;
