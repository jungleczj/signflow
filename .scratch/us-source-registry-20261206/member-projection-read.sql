begin read only;
set local statement_timeout='20s';
do $$declare m record; d jsonb; begin
 select x.organization_id,x.user_id into strict m from app.organization_members x join app.organizations o on o.id=x.organization_id where x.status='active' and o.status='active' order by x.organization_id,x.id limit 1;
 perform set_config('request.jwt.claim.sub',m.user_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',m.user_id::text,'role','authenticated')::text,true);
 d:=api.read_discovery_archive(m.organization_id,'US:TX:CITY:AUSTIN',30);
 perform set_config('discovery.projection_review',d::text,true);
end;$$;
select current_setting('discovery.projection_review')::jsonb as envelope;
commit;
