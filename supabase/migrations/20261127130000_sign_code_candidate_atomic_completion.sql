-- source: supabase/schemas/123_sign_code_candidate_atomic_completion.sql
-- Keep provisional three-field excerpts with the discovery job in one
-- transaction. The existing completion RPC still owns claim/lease validation;
-- this wrapper never publishes a legal reference snapshot.
create function api.complete_sign_code_discovery_with_candidate(
  p_job_id bigint,p_lease_token uuid,p_outcome text,p_source_urls jsonb,
  p_source_sha256 text,p_checked_at timestamptz,p_next_check_at timestamptz,
  p_error_code text,p_candidate_payload jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job app.sign_code_discovery_jobs%rowtype;
  v_existing app.sign_code_discovery_checks%rowtype;
  v_result jsonb;
  v_field text;
  v_item jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode='42501',message='SIGN_CODE_WORKER_DENIED';
  end if;
  if p_candidate_payload is not null then
    if p_outcome <> 'PENDING_REVIEW'
      or jsonb_typeof(p_candidate_payload) <> 'object'
      or p_candidate_payload->>'status' is distinct from 'UNREVIEWED'
      or p_candidate_payload->>'sourceSha256' is distinct from p_source_sha256
      or jsonb_typeof(p_candidate_payload->'fields') <> 'object'
      or pg_catalog.length(p_candidate_payload::text) > 12000 then
      raise exception using errcode='22023',message='SIGN_CODE_CANDIDATE_INVALID';
    end if;
    foreach v_field in array array['maxArea','permit','height'] loop
      v_item := p_candidate_payload->'fields'->v_field;
      if jsonb_typeof(v_item) <> 'object'
        or pg_catalog.length(btrim(coalesce(v_item->>'proposedValue',''))) not between 1 and 200
        or pg_catalog.length(btrim(coalesce(v_item->>'condition',''))) not between 1 and 1000
        or pg_catalog.length(btrim(coalesce(v_item->>'excerpt',''))) not between 20 and 900
        or pg_catalog.length(btrim(coalesce(v_item->>'sourceUrl',''))) not between 10 and 2048
        or jsonb_typeof(p_source_urls) <> 'array'
        or not (p_source_urls ? (v_item->>'sourceUrl')) then
        raise exception using errcode='22023',message='SIGN_CODE_CANDIDATE_INVALID';
      end if;
    end loop;
  end if;
  v_result := api.complete_sign_code_discovery_job(
    p_job_id,p_lease_token,p_outcome,p_source_urls,p_source_sha256,
    p_checked_at,p_next_check_at,p_error_code);
  if p_candidate_payload is null then return v_result; end if;
  select * into v_job from app.sign_code_discovery_jobs where id=p_job_id;
  if p_candidate_payload->>'jurisdictionKey' is distinct from v_job.jurisdiction_key then
    raise exception using errcode='22023',message='SIGN_CODE_CANDIDATE_INVALID';
  end if;
  update app.sign_code_discovery_checks
    set candidate_payload=p_candidate_payload
    where idempotency_key='sign-code-job:'||v_job.id
      and organization_id=v_job.organization_id and project_id=v_job.project_id
      and candidate_payload is null;
  if not found then
    select * into v_existing from app.sign_code_discovery_checks
      where idempotency_key='sign-code-job:'||v_job.id;
    if not found or v_existing.candidate_payload is distinct from p_candidate_payload then
      raise exception using errcode='23505',message='SIGN_CODE_CANDIDATE_IDEMPOTENCY_CONFLICT';
    end if;
  end if;
  return v_result;
end;
$$;
revoke all on function api.complete_sign_code_discovery_with_candidate(
  bigint,uuid,text,jsonb,text,timestamptz,timestamptz,text,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function api.complete_sign_code_discovery_with_candidate(
  bigint,uuid,text,jsonb,text,timestamptz,timestamptz,text,jsonb)
  to service_role;
