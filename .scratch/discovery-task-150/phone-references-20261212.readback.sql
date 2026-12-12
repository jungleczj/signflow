-- Production metadata, actual anonymous denial and exact signed-in-without-subject rejection.
-- No reading user identities, no fabricated memberships or test tenants.
begin read only;
set local statement_timeout='20s';
set local time zone 'UTC';
do $$
declare body_text text;
begin
 select prosrc into strict body_text from pg_proc where oid='private.read_discovery_archive(bigint,text,integer)'::regprocedure;
 if encode(sha256(convert_to(body_text,'utf8')),'hex')<>'6571a03f49e1f5cae5953a218a2ce8ab87cf5abad73654a8bd055249afad676c'
   or not exists(select 1 from supabase_migrations.schema_migrations where version='20261212095500')
   or has_function_privilege('anon','api.read_discovery_archive(bigint,text,integer)','execute')
   or has_function_privilege('anon','private.read_discovery_archive(bigint,text,integer)','execute')
   or not has_function_privilege('authenticated','api.read_discovery_archive(bigint,text,integer)','execute')
   or position('private.has_active_membership(p_organization_id)' in body_text)=0
   or position('s.organization_id = p_organization_id' in body_text)=0
   then raise exception 'PHONE_REFERENCE_ACL_OR_BODY_MISMATCH';end if;
end;
$$;
set local role anon;
do $$
begin
 begin
  perform api.read_discovery_archive(null,'US:TX:CITY:AUSTIN',30);
  raise exception 'ANON_NOT_DENIED';
 exception when insufficient_privilege then null;end;
 if exists(
   select 1 from (values('US:TX:CITY:AUSTIN'),('US:ND:CITY:FARGO')) t(region)
   cross join lateral jsonb_array_elements(api.read_public_discovery_snapshot(region,30,200)->'items') a
   where a?'phoneReferences' or a->'contacts'<>'[]'::jsonb
 ) then raise exception 'PUBLIC_PHONE_REFERENCE'; end if;
end;
$$;
set local role authenticated;
do $$
begin
 begin
  perform api.read_discovery_archive(null,'US:TX:CITY:AUSTIN',30);
  raise exception 'AUTH_REQUIRED';
 exception when insufficient_privilege then
  if sqlerrm<>'AUTHENTICATION_REQUIRED' then raise; end if;
 end;
end;
$$;
select 'EXPECTED_BODY_AND_PRIVILEGES' as deployed,'DENIED' as anon_read,'DENIED' as missing_subject,'NO_REFERENCES' as public_projection;
commit;
