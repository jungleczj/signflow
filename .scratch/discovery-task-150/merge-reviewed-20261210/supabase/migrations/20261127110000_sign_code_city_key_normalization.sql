-- source: supabase/schemas/121_sign_code_city_key_normalization.sql
-- Match the application city key for punctuation and decomposed accents.
-- Preserve the project, site, organization and active-member authorization.
create or replace function api.enqueue_sign_code_discovery_job(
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
      and pg_catalog.btrim(
        pg_catalog.regexp_replace(
          pg_catalog.upper(
            pg_catalog.regexp_replace(
              pg_catalog.normalize(location.city, NFKD),
              U&'[\0300-\036F]', '', 'g'
            )
          ) collate "C",
          '[^A-Z]+', '_', 'g'
        ), '_'
      ) = case when p_jurisdiction_key like 'US:CA:FONTANA:%' then 'FONTANA'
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
