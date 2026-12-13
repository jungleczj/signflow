-- One scoped data repair, not a schema migration. Run only inside an explicit
-- transaction after the four reviewed migrations. The preflight always rolls
-- back. Never change the original attempt, usage, QA or accepted-current pointer.
do $recover_job109$
declare
  j signage.mockup_generation_jobs%rowtype;
  a signage.mockup_generation_attempts%rowtype;
  receipt private.idempotency_keys%rowtype;
  d jsonb; n jsonb; result jsonb; affected integer;
  recovery_key constant text := 'recover-mockup-109-stored-pair-v1';
  reference constant text := '2fc88545-b5f5-4db6-9e16-be13b36cb80d';
  expected_day constant text := '07279ba4f80960b3875d71e9e9cb037a89c389325d9c65b2e0b30524e3f27de6';
  expected_night constant text := '01089c5712b5d09e0854848a686b686f7e18d32a847feb02b8f499927ac2dcc1';
  recovery_hash text;
begin
  select * into j from signage.mockup_generation_jobs
    where id=109 and project_id=18 and sign_id=47 and trace_id=reference;
  if not found then raise exception 'RECOVERY_JOB_SCOPE_MISMATCH'; end if;
  perform pg_advisory_xact_lock(hashtextextended(
    'mockup-photo:'||j.organization_id||':'||j.project_id||':'||j.sign_id||':'||j.photo_version_id,0));
  select * into j from signage.mockup_generation_jobs
    where organization_id=j.organization_id and id=109 for update;
  if not exists(select 1 from app.organization_members m
    join app.organizations o on o.id=m.organization_id
    join app.projects p on p.organization_id=o.id and p.id=j.project_id
    where m.organization_id=j.organization_id and m.user_id=j.actor_user_id
      and m.status='active' and o.status='active'
      and m.role in('owner','admin','sales','estimator','designer','surveyor')) then
    raise exception 'RECOVERY_ACTOR_INACTIVE'; end if;
  recovery_hash:=encode(sha256(convert_to(jsonb_build_object(
    'action','RECOVER_SAVED_MOCKUP_CANDIDATE','jobId','109',
    'reference',reference,'dayHash',expected_day,'nightHash',expected_night)::text,'UTF8')),'hex');
  select * into receipt from private.idempotency_keys
    where organization_id=j.organization_id and command_scope='RECOVER_SAVED_MOCKUP_CANDIDATE'
      and idempotency_key=recovery_key for update;
  if found then
    if receipt.command_hash is distinct from recovery_hash
      or receipt.actor_user_id is distinct from j.actor_user_id
      or receipt.result_project_id<>18 or receipt.result_payload->>'jobId' is distinct from '109' then
      raise exception 'RECOVERY_IDEMPOTENCY_CONFLICT'; end if;
    return;
  end if;
  if j.status<>'MANUAL_REVIEW' or j.error_code is distinct from 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS'
    or j.day_result is not null or j.night_result is not null
    or j.selected_attempt_no is not null or j.manifest?'refinement' then
    raise exception 'RECOVERY_JOB_CHANGED'; end if;
  if exists(select 1 from signage.mockup_generation_jobs newer
    where newer.organization_id=j.organization_id and newer.project_id=j.project_id
      and newer.sign_id=j.sign_id and newer.photo_version_id=j.photo_version_id and newer.id>j.id)
    or not private.mockup_generation_source_is_current(j.organization_id,j.project_id,j.sign_id,j.photo_version_id,j.cleanup_version_id)
    or not private.mockup_artwork_is_active_for_photo(j.organization_id,j.project_id,j.sign_id,j.photo_version_id,j.artwork_version_id) then
    raise exception 'RECOVERY_SOURCE_STALE_OR_SUPERSEDED'; end if;
  a:=private.select_mockup_generation_attempt(j.id);
  d:=coalesce(a.day_result,a.candidate_day); n:=coalesce(a.night_result,a.candidate_night);
  if a.attempt_no is distinct from 1 or a.state is distinct from 'QA_FAILED'
    or a.candidate_qa is distinct from '{"DAY":true,"NIGHT":false}'::jsonb
    or d->>'hash' is distinct from expected_day or n->>'hash' is distinct from expected_night
    or d->>'path' is distinct from j.organization_id::text||'/project-assets/'||expected_day
    or n->>'path' is distinct from j.organization_id::text||'/project-assets/'||expected_night
    or d->>'mimeType' is distinct from 'image/png' or n->>'mimeType' is distinct from 'image/png'
    or coalesce(d->>'widthPixels','')!~'^[1-9][0-9]*$'
    or coalesce(d->>'heightPixels','')!~'^[1-9][0-9]*$'
    or coalesce(n->>'widthPixels','')!~'^[1-9][0-9]*$'
    or coalesce(n->>'heightPixels','')!~'^[1-9][0-9]*$' then
    raise exception 'RECOVERY_CANDIDATE_CHANGED'; end if;
  if not exists(select 1 from storage.objects where bucket_id='project-assets' and name=d->>'path')
    or not exists(select 1 from storage.objects where bucket_id='project-assets' and name=n->>'path') then
    raise exception 'RECOVERY_STORED_BYTES_MISSING'; end if;
  if j.manifest?'cardUpdate' then
    perform private.require_mockup_card_result_layers(j.manifest->'cardUpdate',j.artwork_version_id,d);
    perform private.require_mockup_card_result_layers(j.manifest->'cardUpdate',j.artwork_version_id,n);
  end if;
  update signage.mockup_generation_jobs set day_result=d,night_result=n,
    selected_attempt_no=1,error_code='MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED'
    where organization_id=j.organization_id and project_id=18 and sign_id=47 and id=109
      and actor_user_id=j.actor_user_id and trace_id=reference and status='MANUAL_REVIEW'
      and error_code='MOCKUP_PAID_SUBMISSION_AMBIGUOUS' and day_result is null and night_result is null;
  get diagnostics affected=row_count;
  if affected<>1 then raise exception 'RECOVERY_WRITE_SCOPE_MISMATCH'; end if;
  result:=jsonb_build_object('jobId','109','status','MANUAL_REVIEW','selectedAttemptNo',1,
    'dayHash',expected_day,'nightHash',expected_night,'accepted',false);
  insert into private.project_audit_events(organization_id,project_id,actor_user_id,
    action,before_state,after_state,trace_id) values(j.organization_id,18,j.actor_user_id,
    'MOCKUP_STORED_CANDIDATE_RECOVERED',jsonb_build_object('jobId','109','errorCode',j.error_code),
    result||jsonb_build_object('idempotencyKey',recovery_key,'qa',a.candidate_qa),reference);
  insert into private.idempotency_keys(organization_id,command_scope,idempotency_key,
    command_hash,actor_user_id,result_project_id,result_payload,trace_id)
    values(j.organization_id,'RECOVER_SAVED_MOCKUP_CANDIDATE',recovery_key,
      recovery_hash,j.actor_user_id,18,result,reference);
end;
$recover_job109$;
