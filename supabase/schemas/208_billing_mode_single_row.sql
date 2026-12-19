-- Collapse the two runtime billing settings into one allow-listed mode row
-- (ADR-0016). The provider and sandbox/live label are parsed from the SAME
-- value, so a switch can never leave them disagreeing. 207 may have been only
-- partially applied; every statement below is idempotent and no existing row
-- is overwritten: the derived value is inserted once, then the two legacy
-- rows are removed by exact key.

alter table app.billing_runtime_settings
  drop constraint if exists billing_runtime_settings_key_check;
alter table app.billing_runtime_settings
  add constraint billing_runtime_settings_key_check
  check (key in ('paddle_environment', 'payment_provider', 'billing_mode'));

alter table app.billing_runtime_settings
  drop constraint if exists billing_runtime_settings_value_check;
alter table app.billing_runtime_settings
  add constraint billing_runtime_settings_value_check
  check (
    (key in ('paddle_environment') and value in ('sandbox', 'live'))
    or (key = 'payment_provider' and value in ('paddle', 'creem'))
    or (
      key = 'billing_mode'
      and value in ('paddle_sandbox', 'paddle_live', 'creem_sandbox', 'creem_live')
    )
  );

-- Derive the single row from the legacy pair. Missing legacy rows use the
-- same deployment defaults as the code (paddle + sandbox). An already present
-- billing_mode row is never replaced.
insert into app.billing_runtime_settings (key, value)
select
  'billing_mode',
  lower(
    coalesce(
      (select value from app.billing_runtime_settings where key = 'payment_provider'),
      'paddle'
    )
    || '_' ||
    coalesce(
      (select value from app.billing_runtime_settings where key = 'paddle_environment'),
      'sandbox'
    )
  )
on conflict (key) do nothing;

-- Remove only the two superseded configuration keys.
delete from app.billing_runtime_settings
where key in ('paddle_environment', 'payment_provider');

alter table app.billing_runtime_settings
  drop constraint if exists billing_runtime_settings_key_check;
alter table app.billing_runtime_settings
  add constraint billing_runtime_settings_key_check
  check (key = 'billing_mode');

alter table app.billing_runtime_settings
  drop constraint if exists billing_runtime_settings_value_check;
alter table app.billing_runtime_settings
  add constraint billing_runtime_settings_value_check
  check (
    value in ('paddle_sandbox', 'paddle_live', 'creem_sandbox', 'creem_live')
  );

-- Keep the existing broadcast event name so no client change is needed. The
-- payload now carries both halves of the single mode. Best-effort: a Realtime
-- partition miss must never block the committed configuration change.
create or replace function private.broadcast_billing_environment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if NEW.key <> 'billing_mode' then
    return null;
  end if;

  begin
    perform realtime.send(
      payload => jsonb_build_object(
        'mode', NEW.value,
        'provider', split_part(NEW.value, '_', 1),
        'environment', split_part(NEW.value, '_', 2)
      ),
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
