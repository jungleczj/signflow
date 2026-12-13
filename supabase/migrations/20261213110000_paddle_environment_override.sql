-- Runtime switch for Paddle sandbox/live. Credentials stay in server env vars
-- (both sets deployed); changing this single row switches behavior on the next
-- request without a Vercel redeploy. Missing/invalid values fall back to the
-- deployment default so a bad edit cannot take billing offline.

create table if not exists app.billing_runtime_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now(),
  constraint billing_runtime_settings_key_check
    check (key in ('paddle_environment')),
  constraint billing_runtime_settings_value_check
    check (value in ('sandbox', 'live'))
);

alter table app.billing_runtime_settings enable row level security;
alter table app.billing_runtime_settings force row level security;
revoke all on app.billing_runtime_settings from public, anon, authenticated, service_role;

create or replace view api.billing_runtime_settings as
select key, value, updated_at
from app.billing_runtime_settings;

grant select on api.billing_runtime_settings to service_role;
revoke all on api.billing_runtime_settings from public, anon, authenticated;

-- The default row is written only when absent; existing values are never
-- overwritten by a migration.
insert into app.billing_runtime_settings (key, value)
values ('paddle_environment', 'sandbox')
on conflict (key) do nothing;

-- Broadcast the switch itself so an open page learns about a live/sandbox
-- change without a reload. Best-effort: a Realtime partition miss must never
-- block the committed configuration change.
create or replace function private.broadcast_billing_environment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform realtime.send(
      payload => jsonb_build_object('environment', NEW.value),
      event => 'environment_updated',
      topic => 'signflow_plan_prices',
      private => false
    );
  exception when others then
    null;
  end;
  return null;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_trigger
    where tgname = 'billing_environment_realtime_broadcast'
      and tgrelid = 'app.billing_runtime_settings'::regclass
  ) then
    create trigger billing_environment_realtime_broadcast
      after insert or update on app.billing_runtime_settings
      for each row execute function private.broadcast_billing_environment();
  end if;
end;
$$;
