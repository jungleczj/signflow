-- Rename the three shared billing projection tables to drop the `paddle_`
-- prefix. These tables have always been provider-neutral: Paddle and Creem
-- rows are distinguished by the `provider` column, so the old prefix was
-- misleading. Only table/view names change; columns, data, constraints and
-- grants are preserved via ALTER ... RENAME (no DROP, no data movement).
--
-- Renames:
--   app.paddle_purchase_intents  -> app.purchase_intents
--   app.paddle_provider_events   -> app.provider_events
--   app.paddle_subscriptions     -> app.subscriptions
--   api.<same old names>         -> api.<new names>  (PostgREST views)
--
-- Constraint and index names keep their legacy `paddle_*` identifiers: they
-- are internal objects, do not affect behaviour, and renaming them is out of
-- scope. RLS policies follow the table OID and update automatically.
-- View definitions (`select * from app.<...>`) follow the table OID too.

-- Rename app tables (guarded so the migration is idempotent).
do $$
begin
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'app' and c.relname = 'paddle_purchase_intents'
  ) then
    alter table app.paddle_purchase_intents rename to purchase_intents;
  end if;

  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'app' and c.relname = 'paddle_provider_events'
  ) then
    alter table app.paddle_provider_events rename to provider_events;
  end if;

  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'app' and c.relname = 'paddle_subscriptions'
  ) then
    alter table app.paddle_subscriptions rename to subscriptions;
  end if;
end $$;

-- Rename the matching api views (guarded for idempotency). ALTER VIEW RENAME
-- keeps the existing grants and the view definition, which now points at the
-- renamed table.
do $$
begin
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'api' and c.relname = 'paddle_purchase_intents'
  ) then
    alter view api.paddle_purchase_intents rename to purchase_intents;
  end if;

  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'api' and c.relname = 'paddle_provider_events'
  ) then
    alter view api.paddle_provider_events rename to provider_events;
  end if;

  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'api' and c.relname = 'paddle_subscriptions'
  ) then
    alter view api.paddle_subscriptions rename to subscriptions;
  end if;
end $$;

-- Rebuild the only function whose body referenced the old table names.
-- PL/pgSQL stores the body as text, so ALTER TABLE RENAME does not update it.
create or replace function api.consume_mockup_refinement_credit(
  p_job_id bigint,
  p_environment text,
  p_gate_mode text
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_job signage.mockup_generation_jobs%rowtype;
  v_period text := to_char(now() at time zone 'UTC', 'YYYY-MM');
  v_key text;
  v_existing app.billing_usage_events%rowtype;
  v_quota integer;
  v_balance bigint;
  v_subscribed boolean;
  v_status text;
  v_end timestamptz;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'MOCKUP_WORKER_DENIED';
  end if;
  if p_environment not in ('sandbox', 'live') or p_environment is null
    or p_gate_mode not in ('shadow', 'enforce_subscribers', 'enforce') or p_gate_mode is null then
    raise exception using errcode = '22023', message = 'MOCKUP_CREDIT_COMMAND_INVALID';
  end if;
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id for update;
  if not found or not v_job.manifest?'refinement' or not exists(
    select 1 from app.organization_members m join app.organizations o on o.id = m.organization_id
    where m.organization_id = v_job.organization_id and m.user_id = v_job.actor_user_id
      and m.status = 'active' and o.status = 'active'
      and m.role in ('owner', 'admin', 'sales', 'estimator', 'designer', 'surveyor')
  ) then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;
  v_period := to_char(v_job.created_at at time zone 'UTC', 'YYYY-MM');
  if v_job.manifest#>'{refinement,required}' = jsonb_build_object('day', false, 'night', false) then
    raise exception using errcode = '55000', message = 'MOCKUP_ALREADY_QUALIFIED';
  end if;
  v_key := 'mockup:' || p_job_id::text || ':credit';
  -- The lock is shared by every Refine in the same organization's UTC month.
  perform pg_advisory_xact_lock(hashtextextended(
    'ai_image_credits_per_month:' || v_job.organization_id::text || ':' || v_period, 0
  ));
  select * into v_existing from app.billing_usage_events
    where organization_id = v_job.organization_id and idempotency_key = 'settle:' || v_key;
  if found then
    if v_existing.metric_key <> 'ai_image_credits_per_month' or v_existing.quantity <> 1
      or v_existing.event_kind <> 'SETTLE' or v_existing.billing_period <> v_period
      or v_existing.source_object_id is distinct from p_job_id::text
      or not exists(select 1 from app.billing_usage_events r
        where r.organization_id = v_job.organization_id
          and r.idempotency_key = 'reserve:' || v_key
          and r.metric_key = v_existing.metric_key
          and r.event_kind = 'RESERVE' and r.quantity = 1
          and r.source_object_id = p_job_id::text
          and r.billing_period = v_existing.billing_period) then
      raise exception using errcode = '23505', message = 'MOCKUP_CREDIT_IDEMPOTENCY_CONFLICT';
    end if;
    return true;
  end if;
  if v_job.status <> 'QUEUED' or v_job.ready_at is not null then
    raise exception using errcode = '40001', message = 'MOCKUP_CREDIT_COMMAND_STALE';
  end if;
  select s.status, s.current_period_end into v_status, v_end
    from app.subscriptions s
    where s.organization_id = v_job.organization_id and s.environment = p_environment
    order by provider_event_id desc limit 1;
  v_subscribed := coalesce(v_status in ('active', 'trialing') and (v_end is null or v_end > now()), false);
  if v_status is null then
    select exists(select 1 from app.purchase_intents i
      where i.organization_id = v_job.organization_id
        and i.environment = p_environment and i.status = 'COMPLETED') into v_subscribed;
  end if;
  if p_gate_mode = 'enforce' and not v_subscribed then
    raise exception using errcode = '55000', message = 'MOCKUP_CREDIT_QUOTA_EXCEEDED';
  end if;
  select quota into v_quota from app.paddle_entitlements
    where organization_id = v_job.organization_id
      and environment = p_environment and metric_key = 'ai_image_credits_per_month';
  select coalesce(sum(case event_kind when 'RESERVE' then quantity when 'RELEASE' then -quantity else 0 end), 0)
    into v_balance from app.billing_usage_events
    where organization_id = v_job.organization_id
      and metric_key = 'ai_image_credits_per_month' and billing_period = v_period;
  if p_gate_mode <> 'shadow' and (v_subscribed or p_gate_mode = 'enforce')
    and (v_quota is null or greatest(v_balance, 0) + 1 > v_quota) then
    raise exception using errcode = '55000', message = 'MOCKUP_CREDIT_QUOTA_EXCEEDED';
  end if;
  insert into app.billing_usage_events(organization_id, metric_key, event_kind, quantity,
    idempotency_key, source_object_id, billing_period, occurred_at, provider_cost_cents)
  values
    (v_job.organization_id, 'ai_image_credits_per_month', 'RESERVE', 1, 'reserve:' || v_key,
     p_job_id::text, v_period, now(), 0),
    (v_job.organization_id, 'ai_image_credits_per_month', 'SETTLE', 1, 'settle:' || v_key,
     p_job_id::text, v_period, now(), 0);
  return true;
end;
$function$;
