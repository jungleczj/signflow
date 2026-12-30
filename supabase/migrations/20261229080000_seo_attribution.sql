-- Optional acquisition attribution, independent of access, billing and product state.
-- Before a workspace exists, the confirmed account is the only idempotency key.
create table private.seo_signups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  landing_path text not null check (landing_path ~ '^/((solutions|guides|tools)(/[a-z0-9-]+)?)?$'),
  source text not null check (source in (
    'google','bing','duckduckgo','yahoo','linkedin','youtube','facebook',
    'instagram','g2','capterra','producthunt','saashub','softwareadvice','cubbie',
    'liststartup','leapdradar','portfolio','industry','other','direct','unknown'
  )),
  touched_at timestamptz not null,
  registered_at timestamptz not null,
  revoke_hash text not null unique check (revoke_hash ~ '^[0-9a-f]{64}$'),
  check (registered_at >= touched_at and registered_at < touched_at + interval '720 hours')
);
create index seo_signups_expiry on private.seo_signups(touched_at);

create table private.seo_receipts (
  organization_id bigint not null references app.organizations(id) on delete cascade,
  signup_user_id uuid not null references private.seo_signups(user_id) on delete cascade,
  provider text not null check (provider in ('paddle','creem')),
  provider_event_id text not null,
  provider_transaction_id text not null,
  amount_cents bigint not null check (amount_cents > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  occurred_at timestamptz not null,
  primary key (provider,provider_transaction_id),
  unique (provider,provider_event_id)
);
create index seo_receipts_by_signup on private.seo_receipts(signup_user_id,organization_id,occurred_at);

alter table private.seo_signups enable row level security;
alter table private.seo_signups force row level security;
alter table private.seo_receipts enable row level security;
alter table private.seo_receipts force row level security;
revoke all on private.seo_signups, private.seo_receipts from public, anon, authenticated, service_role;

-- Nothing in the acquisition cookie can select a tenant or establish identity.
create function private.record_seo_signup(
  p_actor uuid, p_path text, p_source text, p_touched_at timestamptz, p_revoke_hash text
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null or auth.jwt()->>'role' is distinct from 'service_role' then
    raise insufficient_privilege;
  end if;
  -- Exclude expired links immediately in the report, prune in bounded batches.
  delete from private.seo_signups where user_id in (
    select user_id from private.seo_signups where touched_at <= now() - interval '720 hours'
    order by touched_at limit 100
  );
  insert into private.seo_signups(user_id, landing_path, source, touched_at, registered_at, revoke_hash)
    select u.id, p_path, p_source, p_touched_at, u.email_confirmed_at, p_revoke_hash
    from auth.users u
    where u.id = p_actor and u.email_confirmed_at between now() - interval '5 minutes' and now()
      and p_touched_at > now() - interval '720 hours'
      and p_touched_at <= u.created_at and u.created_at <= u.email_confirmed_at
    on conflict (user_id) do nothing;
  return found;
end;
$$;

create function private.withdraw_seo_signup(p_revoke_hash text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null or auth.jwt()->>'role' is distinct from 'service_role' then
    raise insufficient_privilege;
  end if;
  delete from private.seo_signups where revoke_hash = p_revoke_hash;
end;
$$;

-- Server-verified positive captures only. Resolve ownership from live projections,
-- including renewals after a zero-value trial. Reject conflicting transactions.
create function private.record_seo_receipt(
  p_provider text, p_event text, p_transaction text, p_subscription text,
  p_amount_cents bigint, p_currency text, p_occurred_at timestamptz
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null or auth.jwt()->>'role' is distinct from 'service_role' then
    raise insufficient_privilege;
  end if;
  insert into private.seo_receipts(
    organization_id, signup_user_id, provider, provider_event_id, provider_transaction_id,
    amount_cents, currency, occurred_at
  )
  select s.organization_id, a.user_id, p_provider, p_event, p_transaction,
    p_amount_cents, p_currency, p_occurred_at
  from app.bill_subscriptions s
  join private.organization_bootstrap_commands b on b.organization_id = s.organization_id
  join private.seo_signups a on a.user_id = b.user_id
  where s.provider = p_provider and s.environment = 'live'
    and s.provider_subscription_id = p_subscription
    and b.created_at >= a.registered_at and p_occurred_at between b.created_at and now()
    and a.touched_at > now() - interval '720 hours' and p_amount_cents > 0
    and not exists (
      select 1 from app.bill_purchase_intents i
      where i.provider = p_provider and i.environment = 'live'
        and (i.provider_transaction_id = p_transaction or i.provider_subscription_id = p_subscription)
        and (i.organization_id <> s.organization_id
          or (i.provider_transaction_id = p_transaction and i.provider_subscription_id <> p_subscription))
    )
  on conflict do nothing;
end;
$$;

-- Narrow server-only RPCs, no read access or direct writes to existing tables.
create function api.record_seo_signup(
  p_actor uuid, p_path text, p_source text, p_touched_at timestamptz, p_revoke_hash text
) returns boolean language sql security invoker set search_path = '' as $$
  select private.record_seo_signup($1,$2,$3,$4,$5);
$$;
create function api.withdraw_seo_signup(p_revoke_hash text)
returns void language sql security invoker set search_path = '' as $$
  select private.withdraw_seo_signup($1);
$$;
create function api.record_seo_receipt(
  p_provider text, p_event text, p_transaction text, p_subscription text,
  p_amount_cents bigint, p_currency text, p_occurred_at timestamptz
) returns void language sql security invoker set search_path = '' as $$
  select private.record_seo_receipt($1,$2,$3,$4,$5,$6,$7);
$$;
revoke all on function
  private.record_seo_signup(uuid,text,text,timestamptz,text),
  private.withdraw_seo_signup(text),
  private.record_seo_receipt(text,text,text,text,bigint,text,timestamptz),
  api.record_seo_signup(uuid,text,text,timestamptz,text),
  api.withdraw_seo_signup(text),
  api.record_seo_receipt(text,text,text,text,bigint,text,timestamptz)
from public, anon, authenticated;
grant execute on function
  private.record_seo_signup(uuid,text,text,timestamptz,text),
  private.withdraw_seo_signup(text),
  private.record_seo_receipt(text,text,text,text,bigint,text,timestamptz),
  api.record_seo_signup(uuid,text,text,timestamptz,text),
  api.withdraw_seo_signup(text),
  api.record_seo_receipt(text,text,text,text,bigint,text,timestamptz)
to service_role;

-- Internal only. A company is attributed to its creator, never an invited member.
-- Group provider switches and out-of-order deliveries by company, not by subscription.
create view private.seo_funnel with (security_invoker = true) as
with cohort as (
  select a.user_id, (a.touched_at at time zone 'UTC')::date as first_touch_day,
    a.landing_path, a.source, b.organization_id,
    (select min(e.created_at) from private.project_audit_events e
      where e.organization_id = b.organization_id and e.action = 'PROJECT_CREATED'
        and e.created_at between b.created_at and now()) as first_project_at,
    (select min(r.occurred_at) from private.seo_receipts r
      where r.organization_id = b.organization_id and r.signup_user_id = a.user_id) as first_paid_at
  from private.seo_signups a
  left join private.organization_bootstrap_commands b
    on b.user_id = a.user_id and b.created_at between a.registered_at and now()
  where a.touched_at > now() - interval '720 hours'
)
select first_touch_day, landing_path, source,
  count(distinct user_id) as confirmed_signups,
  count(distinct organization_id) as companies,
  count(distinct organization_id) filter (where first_project_at is not null) as activated_companies,
  count(distinct organization_id) filter (where first_paid_at is not null) as paying_companies,
  count(distinct organization_id) filter (where first_paid_at >= first_project_at) as paid_after_project
from cohort group by first_touch_day, landing_path, source;
revoke all on private.seo_funnel from public, anon, authenticated, service_role;
