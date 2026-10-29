-- source: supabase/schemas/75_cleanup_conversation_instruction.sql
create function private.cleanup_job_correction_text(p_job_id bigint,p_lease_token uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_job signage.cleanup_session_jobs%rowtype; v_text text;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'CLEANUP_WORKER_DENIED';
  end if;
  select job.* into v_job from signage.cleanup_session_jobs as job
  where job.id = p_job_id and job.status = 'RUNNING'
    and job.lease_token = p_lease_token and job.lease_expires_at > now();
  if not found then
    raise exception using errcode = '23514', message = 'CLEANUP_CLAIM_NOT_ACTIVE';
  end if;
  if v_job.operation not in ('GENERATE','REFINE') then return null; end if;
  select command.command_payload #>> '{payload,correctionText}' into v_text
  from signage.cleanup_session_commands as command
  where command.organization_id = v_job.organization_id
    and command.project_id = v_job.project_id
    and command.sign_id = v_job.sign_id
    and command.session_id = v_job.session_id
    and command.actor_user_id = v_job.actor_user_id
    and command.idempotency_key = v_job.idempotency_key;
  if not found or char_length(coalesce(v_text,'')) > 500 then
    raise exception using errcode = '23514', message = 'CLEANUP_COMMAND_INSTRUCTION_INVALID';
  end if;
  return nullif(v_text,'');
end;
$$;
revoke all on function private.cleanup_job_correction_text(bigint,uuid) from public, anon, authenticated;
grant execute on function private.cleanup_job_correction_text(bigint,uuid) to service_role;

create function api.cleanup_job_correction_text(p_job_id bigint,p_lease_token uuid)
returns text language sql security invoker set search_path = '' as $$
  select private.cleanup_job_correction_text(p_job_id,p_lease_token)
$$;
revoke all on function api.cleanup_job_correction_text(bigint,uuid) from public, anon, authenticated;
grant execute on function api.cleanup_job_correction_text(bigint,uuid) to service_role;
