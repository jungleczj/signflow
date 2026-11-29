-- source: supabase/schemas/118_sign_code_discovery_queue.sql
-- Task 129: a project-scoped, recoverable official-source check. This queue
-- does not publish legal values; only reviewed snapshots can do that.
create table app.sign_code_discovery_jobs (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations(id) on delete restrict,
  project_id bigint not null,
  jurisdiction_key text not null,
  actor_user_id uuid not null,
  idempotency_key text not null unique,
  status text not null default 'QUEUED',
  attempts integer not null default 0,
  queued_at timestamptz not null default now(),
  started_at timestamptz,
  lease_token uuid,
  completed_at timestamptz,
  outcome text,
  error_code text,
  constraint sign_code_job_key_check check (
    jurisdiction_key ~ '^US:[A-Z]{2}:CITY:[A-Z][A-Z_]{1,79}:GENERAL$'
    or jurisdiction_key in ('US:CA:FONTANA:GENERAL', 'US:CA:FONTANA:COMMERCIAL_WALL')
  ),
  constraint sign_code_job_status_check check (status in ('QUEUED','RUNNING','SUCCEEDED','FAILED')),
  constraint sign_code_job_attempts_check check (attempts between 0 and 2),
  constraint sign_code_job_running_lease_check check (
    status <> 'RUNNING' or (started_at is not null and lease_token is not null)
  ),
  constraint sign_code_job_outcome_check check (
    outcome is null or outcome in ('PENDING_REVIEW','NO_SOURCE_FOUND','SOURCE_UNAVAILABLE')
  ),
  constraint sign_code_job_idempotency_check check (char_length(btrim(idempotency_key)) between 1 and 200),
  constraint sign_code_job_project_fk foreign key (organization_id,project_id)
    references app.projects(organization_id,id) on delete restrict
);
create unique index sign_code_discovery_job_active_idx
  on app.sign_code_discovery_jobs(organization_id,project_id,jurisdiction_key)
  where status in ('QUEUED','RUNNING');
create index sign_code_discovery_job_ready_idx
  on app.sign_code_discovery_jobs(queued_at,id) where status = 'QUEUED';
create index sign_code_discovery_job_latest_idx
  on app.sign_code_discovery_jobs(organization_id,project_id,jurisdiction_key,id desc);
alter table app.sign_code_discovery_jobs enable row level security;
revoke all on app.sign_code_discovery_jobs from public,anon,authenticated,service_role;
revoke all on app.sign_code_discovery_jobs_id_seq from public,anon,authenticated,service_role;

create function api.enqueue_sign_code_discovery_job(
  p_project_id bigint, p_jurisdiction_key text, p_idempotency_key text,
  p_force boolean default false
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org bigint; v_actor uuid := auth.uid(); v_job app.sign_code_discovery_jobs%rowtype;
begin
  if v_actor is null then raise exception using errcode='42501',message='AUTHENTICATION_REQUIRED'; end if;
  if p_project_id is null or p_jurisdiction_key is null or
    (p_jurisdiction_key !~ '^US:[A-Z]{2}:CITY:[A-Z][A-Z_]{1,79}:GENERAL$'
      and p_jurisdiction_key not in ('US:CA:FONTANA:GENERAL','US:CA:FONTANA:COMMERCIAL_WALL')) or
    char_length(btrim(coalesce(p_idempotency_key,''))) not between 1 and 200
  then raise exception using errcode='22023',message='SIGN_CODE_JOB_INVALID'; end if;
  select project.organization_id into v_org from app.projects as project
    join app.organization_members as member on member.organization_id=project.organization_id
      and member.user_id=v_actor and member.status='active'
    join app.organizations as organization on organization.id=project.organization_id
      and organization.status='active'
    join app.project_sites as site on site.organization_id=project.organization_id
      and site.project_id=project.id
    join app.client_locations as location on location.organization_id=site.organization_id
      and location.id=site.client_location_id
    where project.id=p_project_id and upper(location.country_code)='US'
      and upper(regexp_replace(btrim(location.city),'[[:space:]]+','_','g')) =
        case when p_jurisdiction_key like 'US:CA:FONTANA:%' then 'FONTANA'
          else split_part(p_jurisdiction_key,':',4) end
      and (char_length(btrim(location.region))<>2 or
        upper(btrim(location.region))=split_part(p_jurisdiction_key,':',2));
  if v_org is null then raise exception using errcode='42501',message='PROJECT_ACCESS_DENIED'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'sign-code:'||v_org||':'||p_project_id||':'||p_jurisdiction_key,0));
  select * into v_job from app.sign_code_discovery_jobs where idempotency_key=p_idempotency_key;
  if found then
    if v_job.organization_id <> v_org or v_job.project_id <> p_project_id or
      v_job.jurisdiction_key <> p_jurisdiction_key or v_job.actor_user_id <> v_actor
    then raise exception using errcode='23505',message='SIGN_CODE_JOB_IDEMPOTENCY_CONFLICT'; end if;
    return jsonb_build_object('jobId',v_job.id::text,'status',v_job.status);
  end if;
  select * into v_job from app.sign_code_discovery_jobs where organization_id=v_org
    and project_id=p_project_id and jurisdiction_key=p_jurisdiction_key
    and status in ('QUEUED','RUNNING') order by id desc limit 1;
  if found then return jsonb_build_object('jobId',v_job.id::text,'status',v_job.status); end if;
  -- Even an explicit Refresh cannot hammer municipal source endpoints.
  if exists (
    select 1 from app.sign_code_discovery_checks as checked
    where checked.organization_id=v_org and checked.project_id=p_project_id
      and checked.jurisdiction_key=p_jurisdiction_key
      and checked.checked_at > now()-interval '60 seconds'
  ) then return jsonb_build_object('jobId',null,'status','RECENTLY_CHECKED'); end if;
  if not coalesce(p_force,false) and exists (
    select 1 from app.sign_code_discovery_checks as checked
    where checked.organization_id=v_org and checked.project_id=p_project_id
      and checked.jurisdiction_key=p_jurisdiction_key and checked.next_check_at>now()
  ) then return jsonb_build_object('jobId',null,'status','RECENTLY_CHECKED'); end if;
  insert into app.sign_code_discovery_jobs
    (organization_id,project_id,jurisdiction_key,actor_user_id,idempotency_key)
    values (v_org,p_project_id,p_jurisdiction_key,v_actor,p_idempotency_key)
    returning * into v_job;
  return jsonb_build_object('jobId',v_job.id::text,'status',v_job.status);
end;
$$;
revoke all on function api.enqueue_sign_code_discovery_job(bigint,text,text,boolean)
  from public,anon,authenticated,service_role;
grant execute on function api.enqueue_sign_code_discovery_job(bigint,text,text,boolean) to authenticated;

create function api.read_sign_code_discovery_job(p_project_id bigint,p_jurisdiction_key text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_org bigint; v_job app.sign_code_discovery_jobs%rowtype;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTHENTICATION_REQUIRED'; end if;
  select project.organization_id into v_org from app.projects as project
    where project.id=p_project_id and private.has_active_membership(project.organization_id);
  if v_org is null then raise exception using errcode='42501',message='PROJECT_ACCESS_DENIED'; end if;
  select * into v_job from app.sign_code_discovery_jobs where organization_id=v_org
    and project_id=p_project_id and jurisdiction_key=p_jurisdiction_key
    order by id desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object('jobId',v_job.id::text,'status',v_job.status,
    'errorCode',v_job.error_code,'outcome',v_job.outcome);
end;
$$;
revoke all on function api.read_sign_code_discovery_job(bigint,text)
  from public,anon,authenticated,service_role;
grant execute on function api.read_sign_code_discovery_job(bigint,text) to authenticated;

create function api.list_ready_sign_code_discovery_jobs(p_limit integer default 5)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_result jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode='42501',message='SIGN_CODE_WORKER_DENIED'; end if;
  if p_limit is null or p_limit not between 1 and 10 then
    raise exception using errcode='22023',message='SIGN_CODE_JOB_INVALID'; end if;
  -- A source read is unpaid. At most two attempts; old claims become visible again.
  update app.sign_code_discovery_jobs as job set status='QUEUED',started_at=null,lease_token=null,
    queued_at=now() where job.id in (
      select stale.id from app.sign_code_discovery_jobs as stale
      where stale.status='RUNNING' and stale.started_at<now()-interval '2 minutes'
        and stale.attempts<2 order by stale.started_at,stale.id limit 25 for update skip locked);
  update app.sign_code_discovery_jobs as job set status='FAILED',
    error_code='SIGN_CODE_CHECK_EXPIRED',completed_at=now() where job.id in (
      select stale.id from app.sign_code_discovery_jobs as stale
      where stale.status='RUNNING' and stale.started_at<now()-interval '2 minutes'
        and stale.attempts>=2 order by stale.started_at,stale.id limit 25 for update skip locked);
  -- A deployment without a healthy dispatcher must not leave a job queued forever.
  update app.sign_code_discovery_jobs as job set status='FAILED',
    error_code='SIGN_CODE_QUEUE_EXPIRED',completed_at=now() where job.id in (
      select stale.id from app.sign_code_discovery_jobs as stale
      where stale.status='QUEUED' and stale.queued_at<now()-interval '30 minutes'
      order by stale.queued_at,stale.id limit 25 for update skip locked);
  select coalesce(jsonb_agg(jsonb_build_object('jobId',ready.id::text,
    'projectId',ready.project_id::text,'jurisdictionKey',ready.jurisdiction_key)
    order by ready.queued_at,ready.id),'[]'::jsonb) into v_result from (
      select job.id,job.project_id,job.jurisdiction_key,job.queued_at
      from app.sign_code_discovery_jobs as job where job.status='QUEUED'
      order by job.queued_at,job.id limit p_limit
    ) as ready;
  return v_result;
end;
$$;
revoke all on function api.list_ready_sign_code_discovery_jobs(integer)
  from public,anon,authenticated,service_role;
grant execute on function api.list_ready_sign_code_discovery_jobs(integer) to service_role;

create function api.claim_sign_code_discovery_job(p_job_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job app.sign_code_discovery_jobs%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode='42501',message='SIGN_CODE_WORKER_DENIED'; end if;
  update app.sign_code_discovery_jobs set status='RUNNING',attempts=attempts+1,
    started_at=now(),lease_token=pg_catalog.gen_random_uuid()
    where id=p_job_id and status='QUEUED' and attempts<2
    returning * into v_job;
  if not found then return null; end if;
  return jsonb_build_object('jobId',v_job.id::text,'projectId',v_job.project_id::text,
    'jurisdictionKey',v_job.jurisdiction_key,'status',v_job.status,
    'leaseToken',v_job.lease_token::text);
end;
$$;
revoke all on function api.claim_sign_code_discovery_job(bigint)
  from public,anon,authenticated,service_role;
grant execute on function api.claim_sign_code_discovery_job(bigint) to service_role;

create function api.complete_sign_code_discovery_job(
  p_job_id bigint,p_lease_token uuid,p_outcome text,p_source_urls jsonb,p_source_sha256 text,
  p_checked_at timestamptz,p_next_check_at timestamptz,p_error_code text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job app.sign_code_discovery_jobs%rowtype;
  v_check app.sign_code_discovery_checks%rowtype;
  v_check_id bigint;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode='42501',message='SIGN_CODE_WORKER_DENIED'; end if;
  if p_lease_token is null
    or p_outcome is null or p_outcome not in ('PENDING_REVIEW','NO_SOURCE_FOUND','SOURCE_UNAVAILABLE')
    or jsonb_typeof(p_source_urls) is distinct from 'array'
    or (p_source_sha256 is not null and p_source_sha256 !~ '^[0-9a-f]{64}$')
    or (p_outcome='PENDING_REVIEW' and (p_source_sha256 is null or jsonb_array_length(p_source_urls)=0))
    or p_checked_at is null or p_next_check_at is null or p_next_check_at<=p_checked_at
    or (p_error_code is not null and p_error_code !~ '^[A-Z0-9_]{1,100}$')
  then raise exception using errcode='22023',message='SIGN_CODE_CHECK_INVALID'; end if;
  select * into v_job from app.sign_code_discovery_jobs where id=p_job_id for update;
  if not found then raise exception using errcode='23503',message='SIGN_CODE_JOB_NOT_FOUND'; end if;
  if v_job.lease_token is distinct from p_lease_token then
    raise exception using errcode='40001',message='SIGN_CODE_JOB_LEASE_STALE'; end if;
  if v_job.status='SUCCEEDED' then
    select * into v_check from app.sign_code_discovery_checks
      where idempotency_key='sign-code-job:'||v_job.id;
    if not found or v_job.outcome is distinct from p_outcome
      or v_job.error_code is distinct from p_error_code
      or v_check.source_urls is distinct from p_source_urls
      or v_check.source_sha256 is distinct from p_source_sha256
      or v_check.checked_at is distinct from p_checked_at
      or v_check.next_check_at is distinct from p_next_check_at
    then
      raise exception using errcode='23505',message='SIGN_CODE_CHECK_IDEMPOTENCY_CONFLICT'; end if;
    return jsonb_build_object('jobId',v_job.id::text,'status',v_job.status,'outcome',v_job.outcome);
  end if;
  if v_job.status<>'RUNNING' then
    raise exception using errcode='55000',message='SIGN_CODE_JOB_NOT_RUNNING'; end if;
  insert into app.sign_code_discovery_checks
    (organization_id,project_id,jurisdiction_key,outcome,source_urls,source_sha256,
      candidate_payload,checked_at,next_check_at,actor_key,idempotency_key)
    values (v_job.organization_id,v_job.project_id,v_job.jurisdiction_key,p_outcome,
      p_source_urls,p_source_sha256,null,p_checked_at,p_next_check_at,
      v_job.actor_user_id::text,'sign-code-job:'||v_job.id)
    on conflict (idempotency_key) do nothing returning id into v_check_id;
  if v_check_id is null then raise exception using errcode='23505',
    message='SIGN_CODE_CHECK_IDEMPOTENCY_CONFLICT'; end if;
  update app.sign_code_discovery_jobs set status='SUCCEEDED',outcome=p_outcome,
    error_code=p_error_code,completed_at=now() where id=v_job.id;
  return jsonb_build_object('jobId',v_job.id::text,'status','SUCCEEDED','outcome',p_outcome);
end;
$$;
revoke all on function api.complete_sign_code_discovery_job(bigint,uuid,text,jsonb,text,timestamptz,timestamptz,text)
  from public,anon,authenticated,service_role;
grant execute on function api.complete_sign_code_discovery_job(bigint,uuid,text,jsonb,text,timestamptz,timestamptz,text)
  to service_role;
