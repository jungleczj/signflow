-- Add a `bill_` prefix to the four shared billing projection tables. The
-- previous renames (219/220) dropped the misleading `paddle_` prefix; this
-- migration namespaces them under `bill_` so they cannot be confused with
-- other projection tables. These tables have always been provider-neutral:
-- Paddle and Creem rows are distinguished by the `provider` / `environment`
-- columns. Only table/view names change; columns, data, constraints, RLS
-- policies and grants are preserved via ALTER ... RENAME (no DROP, no data
-- movement). View definitions and RLS policies follow the table OID and
-- update automatically. Constraint/index/sequence names keep their legacy
-- identifiers (internal objects, out of scope).
--
-- Renames:
--   app.purchase_intents  -> app.bill_purchase_intents
--   app.provider_events   -> app.bill_provider_events
--   app.subscriptions     -> app.bill_subscriptions
--   app.entitlements      -> app.bill_entitlements
--   api.<same names>      -> api.bill_<...>  (PostgREST views)
--
-- Two PL/pgSQL function bodies reference the old table names as text and do
-- NOT follow the rename, so they must be rebuilt below:
--   api.consume_mockup_refinement_credit
--   api.add_workspace_member

-- Rename app tables (guarded so the migration is idempotent).
do $$
begin
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'app' and c.relname = 'purchase_intents'
  ) then
    alter table app.purchase_intents rename to bill_purchase_intents;
  end if;
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'app' and c.relname = 'provider_events'
  ) then
    alter table app.provider_events rename to bill_provider_events;
  end if;
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'app' and c.relname = 'subscriptions'
  ) then
    alter table app.subscriptions rename to bill_subscriptions;
  end if;
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'app' and c.relname = 'entitlements'
  ) then
    alter table app.entitlements rename to bill_entitlements;
  end if;
end $$;

-- Rename the matching api views (guarded for idempotency).
do $$
begin
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'api' and c.relname = 'purchase_intents'
  ) then
    alter view api.purchase_intents rename to bill_purchase_intents;
  end if;
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'api' and c.relname = 'provider_events'
  ) then
    alter view api.provider_events rename to bill_provider_events;
  end if;
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'api' and c.relname = 'subscriptions'
  ) then
    alter view api.subscriptions rename to bill_subscriptions;
  end if;
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'api' and c.relname = 'entitlements'
  ) then
    alter view api.entitlements rename to bill_entitlements;
  end if;
end $$;

-- Rebuild functions whose bodies referenced the old table names.
create or replace function api.consume_mockup_refinement_credit(p_job_id bigint, p_environment text, p_gate_mode text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    from app.bill_subscriptions s
    where s.organization_id = v_job.organization_id and s.environment = p_environment
    order by provider_event_id desc limit 1;
  v_subscribed := coalesce(v_status in ('active', 'trialing') and (v_end is null or v_end > now()), false);
  if v_status is null then
    select exists(select 1 from app.bill_purchase_intents i
      where i.organization_id = v_job.organization_id
        and i.environment = p_environment and i.status = 'COMPLETED') into v_subscribed;
  end if;
  if p_gate_mode = 'enforce' and not v_subscribed then
    raise exception using errcode = '55000', message = 'MOCKUP_CREDIT_QUOTA_EXCEEDED';
  end if;
  select quota into v_quota from app.bill_entitlements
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

create or replace function api.add_workspace_member(p_user_id uuid, p_role text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_organization_id bigint;
  v_existing_status text;
  v_has_existing boolean;
  v_seat_quota integer;
  v_active_seats bigint;
begin
  v_organization_id := private.workspace_admin_organization_id();
  if p_user_id is null or p_role is null
    or p_role not in ('owner','admin','sales','estimator','designer','surveyor','viewer') then
    raise exception using errcode = '22023', message = 'MEMBER_ROLE_INVALID';
  end if;

  -- Capture existence deterministically. FOUND is deliberately NOT used:
  -- later SELECT INTO statements (quota lookup, COUNT) would overwrite it.
  select member.status into v_existing_status
  from app.organization_members as member
  where member.organization_id = v_organization_id and member.user_id = p_user_id;
  v_has_existing := v_existing_status is not null;

  -- Already active: idempotent reuse, does not consume a new seat.
  if v_has_existing and v_existing_status = 'active' then
    return jsonb_build_object('userId', p_user_id::text, 'reused', true);
  end if;

  -- Any operation that adds one active member must respect the seat quota.
  -- Latest entitlement projection wins; no row => unsubscribed => fail open.
  select entitlement.quota into v_seat_quota
  from app.bill_entitlements as entitlement
  where entitlement.organization_id = v_organization_id
    and entitlement.metric_key = 'seats'
  order by entitlement.updated_at desc
  limit 1;

  if v_seat_quota is not null and v_seat_quota <> 2147483647 then
    select count(*) into v_active_seats
    from app.organization_members as member
    where member.organization_id = v_organization_id
      and member.status = 'active';

    if v_active_seats >= v_seat_quota then
      raise exception using errcode = '22023', message = 'SEAT_LIMIT_REACHED';
    end if;
  end if;

  if v_has_existing then
    update app.organization_members as member
    set status = 'active', role = p_role, updated_at = now()
    where member.organization_id = v_organization_id and member.user_id = p_user_id;
    return jsonb_build_object('userId', p_user_id::text, 'reactivated', true);
  end if;

  insert into app.organization_members (organization_id, user_id, role, status)
  values (v_organization_id, p_user_id, p_role, 'active');
  return jsonb_build_object('userId', p_user_id::text, 'added', true);
end;
$function$;
