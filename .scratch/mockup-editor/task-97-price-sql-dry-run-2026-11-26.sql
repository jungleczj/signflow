-- Task 97 saved estimate archive; source supabase/migrations/20261124110000_proposal_budget_estimates.sql sha256 80eb3423caeac2f6ad11edd65dac409ff0a061e5e889c87f1227936070db1fad
-- Target project ref: cqgahycxekkmjgowwldo. Verify in SQL Editor before running.
BEGIN;
SET LOCAL statement_timeout = '60s';
SET LOCAL lock_timeout = '5s';
-- source: supabase/schemas/114_proposal_budget_estimates.sql
create table app.proposal_budget_estimates (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null references app.projects (id) on delete restrict,
  sign_id text not null check (btrim(sign_id) <> ''),
  photo_id text not null check (btrim(photo_id) <> ''),
  generation_id text not null check (btrim(generation_id) <> ''),
  pricing_book_version bigint not null check (pricing_book_version > 0),
  input_hash text not null check (input_hash ~ '^[0-9a-f]{64}$'),
  estimate_json jsonb not null check (jsonb_typeof(estimate_json) = 'object'),
  actor_user_id uuid not null,
  idempotency_key text not null unique check (btrim(idempotency_key) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, project_id, sign_id, photo_id, generation_id)
);

create index proposal_budget_estimates_project_idx
on app.proposal_budget_estimates (organization_id, project_id);

alter table app.proposal_budget_estimates enable row level security;
revoke all on app.proposal_budget_estimates from public, anon, authenticated, service_role;
revoke all on app.proposal_budget_estimates_id_seq from public, anon, authenticated, service_role;

create function private.proposal_budget_estimate_organization_id()
returns bigint language plpgsql stable security definer set search_path = '' as $$
declare v_organization_id bigint;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  select member.organization_id into v_organization_id
  from app.organization_members as member
  where member.user_id = auth.uid() and member.status = 'active'
  order by member.organization_id
  limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;
  return v_organization_id;
end;
$$;

create function api.read_proposal_budget_estimate(
  p_project_id bigint,
  p_sign_id text,
  p_photo_id text,
  p_generation_id text
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_organization_id bigint;
  v_row app.proposal_budget_estimates%rowtype;
begin
  v_organization_id := private.proposal_budget_estimate_organization_id();
  perform 1 from app.projects as project
  where project.id = p_project_id and project.organization_id = v_organization_id;
  if not found then
    raise exception using errcode = '42501', message = 'PROPOSAL_ESTIMATE_ACCESS_DENIED';
  end if;
  if btrim(p_sign_id) = '' or btrim(p_photo_id) = '' or btrim(p_generation_id) = '' then
    raise exception using errcode = '22023', message = 'PROPOSAL_ESTIMATE_IDENTITY_INVALID';
  end if;
  select estimate.* into v_row
  from app.proposal_budget_estimates as estimate
  where estimate.organization_id = v_organization_id
    and estimate.project_id = p_project_id
    and estimate.sign_id = p_sign_id
    and estimate.photo_id = p_photo_id
    and estimate.generation_id = p_generation_id;
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'pricingBookVersion', v_row.pricing_book_version,
    'inputHash', v_row.input_hash,
    'estimate', v_row.estimate_json,
    'savedAt', v_row.updated_at
  );
end;
$$;

create function api.save_proposal_budget_estimate(
  p_project_id bigint, p_sign_id text, p_photo_id text, p_generation_id text,
  p_pricing_book_version bigint, p_input_hash text, p_estimate_json jsonb,
  p_actor_user_id uuid, p_idempotency_key text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_organization_id bigint;
  v_existing app.proposal_budget_estimates%rowtype;
  v_id bigint;
  v_total bigint; v_subtotal bigint; v_materials bigint;
  v_labor bigint; v_installation bigint; v_addons bigint;
begin
  v_organization_id := private.proposal_budget_estimate_organization_id();
  if p_actor_user_id is distinct from auth.uid() then
    raise exception using errcode = '42501', message = 'PROPOSAL_ESTIMATE_ACTOR_MISMATCH';
  end if;
  perform 1 from app.projects as project
  where project.id = p_project_id and project.organization_id = v_organization_id;
  if not found then
    raise exception using errcode = '42501', message = 'PROPOSAL_ESTIMATE_ACCESS_DENIED';
  end if;
  if btrim(p_sign_id) = '' or btrim(p_photo_id) = '' or btrim(p_generation_id) = ''
    or p_pricing_book_version is null or p_pricing_book_version < 1
    or p_input_hash is null or p_input_hash !~ '^[0-9a-f]{64}$'
    or p_idempotency_key is null or btrim(p_idempotency_key) = ''
    or jsonb_typeof(p_estimate_json) is distinct from 'object'
    or not (p_estimate_json ?& array['totalCents','materialsCents','laborCents','installationCents','addOnsCents','subtotalCents'])
    or exists (
      select 1 from jsonb_each_text(p_estimate_json) as item(key, value)
      where item.key in ('totalCents','materialsCents','laborCents','installationCents','addOnsCents','subtotalCents')
        and item.value !~ '^[0-9]{1,12}$'
    ) then
    raise exception using errcode = '22023', message = 'PROPOSAL_ESTIMATE_INPUT_INVALID';
  end if;
  v_total := (p_estimate_json ->> 'totalCents')::bigint;
  v_materials := (p_estimate_json ->> 'materialsCents')::bigint;
  v_labor := (p_estimate_json ->> 'laborCents')::bigint;
  v_installation := (p_estimate_json ->> 'installationCents')::bigint;
  v_addons := (p_estimate_json ->> 'addOnsCents')::bigint;
  v_subtotal := (p_estimate_json ->> 'subtotalCents')::bigint;
  if v_materials + v_labor + v_installation + v_addons <> v_subtotal
    or v_subtotal > v_total
    or v_total > 100000000000 then
    raise exception using errcode = '22023', message = 'PROPOSAL_ESTIMATE_AMOUNT_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(hashtext(p_idempotency_key));
  select estimate.* into v_existing from app.proposal_budget_estimates as estimate
  where estimate.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.organization_id is distinct from v_organization_id
      or v_existing.project_id is distinct from p_project_id
      or v_existing.sign_id is distinct from p_sign_id
      or v_existing.photo_id is distinct from p_photo_id
      or v_existing.generation_id is distinct from p_generation_id
      or v_existing.pricing_book_version is distinct from p_pricing_book_version
      or v_existing.input_hash is distinct from p_input_hash
      or v_existing.estimate_json is distinct from p_estimate_json
      or v_existing.actor_user_id is distinct from p_actor_user_id then
      raise exception using errcode = '23505', message = 'PROPOSAL_ESTIMATE_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object('estimateId', v_existing.id::text, 'saved', false);
  end if;

  insert into app.proposal_budget_estimates (
    organization_id, project_id, sign_id, photo_id, generation_id,
    pricing_book_version, input_hash, estimate_json, actor_user_id, idempotency_key
  ) values (
    v_organization_id, p_project_id, p_sign_id, p_photo_id, p_generation_id,
    p_pricing_book_version, p_input_hash, p_estimate_json, p_actor_user_id, p_idempotency_key
  )
  on conflict (organization_id, project_id, sign_id, photo_id, generation_id) do update
    set pricing_book_version = excluded.pricing_book_version,
        input_hash = excluded.input_hash,
        estimate_json = excluded.estimate_json,
        actor_user_id = excluded.actor_user_id,
        idempotency_key = excluded.idempotency_key,
        updated_at = now()
  returning id into v_id;
  return jsonb_build_object('estimateId', v_id::text, 'saved', true);
end;
$$;

revoke all on function private.proposal_budget_estimate_organization_id() from public, anon, service_role;
revoke all on function api.read_proposal_budget_estimate(bigint, text, text, text) from public, anon, service_role;
revoke all on function api.save_proposal_budget_estimate(bigint, text, text, text, bigint, text, jsonb, uuid, text) from public, anon, service_role;
grant execute on function private.proposal_budget_estimate_organization_id() to authenticated;
grant execute on function api.read_proposal_budget_estimate(bigint, text, text, text) to authenticated;
grant execute on function api.save_proposal_budget_estimate(bigint, text, text, text, bigint, text, jsonb, uuid, text) to authenticated;
ROLLBACK;
