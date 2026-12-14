-- Read-only behavior contract against the exact existing job that reproduced
-- the failure. Run after schema 198 in an explicit ROLLBACK transaction.
-- No tenant, job, image, usage or Auth records are created or updated.
do $preview_authenticated_contract$
declare
  j record;
  through_api jsonb;
  direct_result jsonb;
  implementation oid := 'private.read_mockup_generation_preview(bigint,bigint)'::regprocedure;
begin
  if not has_function_privilege('authenticated',implementation,'EXECUTE')
    or has_function_privilege('anon',implementation,'EXECUTE')
    or exists(select 1 from pg_proc p,
      lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) acl
      where p.oid=implementation and acl.grantee=0 and acl.privilege_type='EXECUTE') then
    raise exception 'PREVIEW_IMPLEMENTATION_ACL_INVALID';
  end if;
  if has_function_privilege('authenticated','private.select_mockup_generation_attempt(bigint)','EXECUTE')
    or has_function_privilege('anon','private.select_mockup_generation_attempt(bigint)','EXECUTE') then
    raise exception 'PREVIEW_SELECTOR_MUST_REMAIN_PRIVATE';
  end if;
  if (select prosecdef from pg_proc
    where oid='api.read_mockup_generation_preview(bigint,bigint)'::regprocedure)
    or not (select prosecdef from pg_proc where oid=implementation) then
    raise exception 'PREVIEW_WRAPPER_SECURITY_CONTRACT_CHANGED';
  end if;
  select actor_user_id into j from signage.mockup_generation_jobs
    where id=111 and project_id=19
      and trace_id='09331707-c6bd-471b-9a5d-10e748d61f08';
  if not found then raise exception 'PREVIEW_REPRO_JOB_SCOPE_MISSING'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',j.actor_user_id)::text,true);
  -- A JWT alone leaves a postgres session privileged and misses this regression.
  set local role authenticated;
  if current_user<>'authenticated' then raise exception 'PREVIEW_REAL_ROLE_NOT_SELECTED'; end if;
  through_api:=api.read_mockup_generation_preview(19,111);
  direct_result:=private.read_mockup_generation_preview(19,111);
  if through_api is distinct from direct_result then raise exception 'PREVIEW_INVOKER_CHAIN_MISMATCH'; end if;
  begin
    perform api.read_mockup_generation_preview(-1,111);
    raise exception 'PREVIEW_PROJECT_MEMBERSHIP_GUARD_MISSING';
  exception when insufficient_privilege then
    if sqlerrm<>'PROJECT_ACCESS_DENIED' then raise; end if;
  end;
  perform set_config('request.jwt.claims','{"role":"authenticated"}',true);
  begin
    perform api.read_mockup_generation_preview(19,111);
    raise exception 'PREVIEW_AUTHENTICATION_GUARD_MISSING';
  exception when insufficient_privilege then
    if sqlerrm<>'AUTHENTICATION_REQUIRED' then raise; end if;
  end;
  set local role none;
  set local role anon;
  begin
    perform api.read_mockup_generation_preview(19,111);
    raise exception 'PREVIEW_ANON_ACCESS_NOT_DENIED';
  exception when insufficient_privilege then null;
  end;
  set local role none;
end;
$preview_authenticated_contract$;
