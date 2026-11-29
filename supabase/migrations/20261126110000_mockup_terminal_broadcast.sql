-- source: supabase/schemas/115_mockup_terminal_broadcast.sql
-- A private Realtime channel is a wake-up hint. The authorized job readback
-- remains the source of truth after a terminal transaction commits.
create function private.can_subscribe_mockup_job_topic(p_topic text)
returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_id_text text;
begin
  if (select auth.uid()) is null
    or p_topic !~ '^mockup-job:[1-9][0-9]{0,18}$'
  then return false; end if;

  v_id_text := pg_catalog.substr(p_topic, 12);
  if v_id_text::numeric > 9223372036854775807
  then return false; end if;

  return exists (
    select 1
    from signage.mockup_generation_jobs as job
    where job.id = v_id_text::bigint
      and private.has_active_membership(job.organization_id)
  );
end;
$$;
revoke all on function private.can_subscribe_mockup_job_topic(text) from public, anon;
grant execute on function private.can_subscribe_mockup_job_topic(text) to authenticated;

-- Realtime authorizes private subscribers with this SELECT policy. No INSERT
-- policy is granted to clients: only the database trigger publishes events.
create policy mockup_job_terminal_broadcast_read
on realtime.messages for select to authenticated
using (
  realtime.messages.extension = 'broadcast'
  and private.can_subscribe_mockup_job_topic((select realtime.topic()))
);

create function private.broadcast_mockup_job_terminal()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- A Realtime outage must never reverse a successful canonical job update.
  begin
    perform realtime.send(
      payload => pg_catalog.jsonb_build_object('jobId', new.id::text, 'status', new.status),
      event => 'terminal',
      topic => 'mockup-job:' || new.id::text,
      private => true
    );
  exception when others then
    raise warning 'MOCKUP_TERMINAL_BROADCAST_UNAVAILABLE';
  end;
  return new;
end;
$$;
revoke all on function private.broadcast_mockup_job_terminal() from public, anon, authenticated;

create trigger mockup_job_terminal_broadcast
after update of status on signage.mockup_generation_jobs
for each row
when (
  old.status is distinct from new.status
  and new.status in ('SUCCEEDED', 'FAILED', 'MANUAL_REVIEW')
)
execute function private.broadcast_mockup_job_terminal();
