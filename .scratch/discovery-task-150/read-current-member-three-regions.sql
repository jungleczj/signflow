begin read only;
set local statement_timeout='20s';
do $$
declare member record;
begin
 select m.organization_id,m.user_id into strict member from app.organization_members m
 join app.organizations o on o.id=m.organization_id
 where m.status='active' and o.status='active' order by m.organization_id,m.id limit 1;
 perform set_config('request.jwt.claim.sub',member.user_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',member.user_id::text,'role','authenticated')::text,true);
 perform set_config('discovery.prefill_org',member.organization_id::text,true);
end;$$;
set local role authenticated;
select jsonb_build_array(api.read_discovery_archive(current_setting('discovery.prefill_org')::bigint,'US:TX:CITY:AUSTIN',30),api.read_discovery_archive(current_setting('discovery.prefill_org')::bigint,'US:TN:CITY:NASHVILLE_AND_DAVIDSON_COUNTY',30),api.read_discovery_archive(current_setting('discovery.prefill_org')::bigint,'US:NY:CITY:NEW_YORK_CITY',30)) as envelopes;
rollback;
