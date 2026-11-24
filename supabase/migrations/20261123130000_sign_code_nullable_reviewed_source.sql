-- source: supabase/schemas/112_sign_code_nullable_reviewed_source.sql
-- Reviewed official indexed excerpts may be published without a raw response-byte baseline.
-- A missing baseline remains NULL; monthly source checks report BASELINE_MISSING.
-- Only the server-side service role may publish a reviewed legal summary.
-- Each publication inserts a new immutable version; prior snapshots remain readable.
create or replace function api.publish_reviewed_sign_code_reference(
  p_organization_id bigint,
  p_project_id bigint,
  p_jurisdiction_key text,
  p_payload jsonb,
  p_payload_sha256 text,
  p_source_sha256 text,
  p_reviewed_at timestamptz,
  p_next_review_at timestamptz,
  p_actor_user_id uuid,
  p_idempotency_key text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_existing app.sign_code_reference_snapshots%rowtype;
  v_snapshot_id bigint;
begin
  perform 1 from app.projects as project
  join app.organization_members as membership
    on membership.organization_id = project.organization_id
   and membership.user_id = p_actor_user_id
   and membership.status = 'active'
  where project.id = p_project_id
    and project.organization_id = p_organization_id;
  if not found then
    raise exception using errcode = '42501', message = 'SIGN_CODE_PUBLISH_ACCESS_DENIED';
  end if;
  if (p_source_sha256 is not null and p_source_sha256 !~ '^[0-9a-f]{64}
    or p_payload_sha256 !~ '^[0-9a-f]{64}$'
    or p_reviewed_at is null or p_reviewed_at > now()
    or p_next_review_at <= p_reviewed_at
    or p_idempotency_key is null or btrim(p_idempotency_key) = '' then
    raise exception using errcode = '22023', message = 'SIGN_CODE_PUBLISH_INPUT_INVALID';
  end if;

  insert into app.sign_code_reference_snapshots (
    jurisdiction_key, payload, payload_sha256, source_sha256,
    reviewed_at, next_review_at, actor_user_id, idempotency_key
  ) values (
    p_jurisdiction_key, p_payload, p_payload_sha256, p_source_sha256,
    p_reviewed_at, p_next_review_at, p_actor_user_id, p_idempotency_key
  ) on conflict (idempotency_key) do nothing returning id into v_snapshot_id;

  if v_snapshot_id is null then
    select snapshot.* into v_existing
    from app.sign_code_reference_snapshots as snapshot
    where snapshot.idempotency_key = p_idempotency_key;
    if v_existing.id is null
      or v_existing.jurisdiction_key is distinct from p_jurisdiction_key
      or v_existing.payload is distinct from p_payload
      or v_existing.payload_sha256 is distinct from p_payload_sha256
      or v_existing.source_sha256 is distinct from p_source_sha256
      or v_existing.reviewed_at is distinct from p_reviewed_at
      or v_existing.next_review_at is distinct from p_next_review_at
      or v_existing.actor_user_id is distinct from p_actor_user_id then
      raise exception using errcode = '23505', message = 'SIGN_CODE_PUBLISH_IDEMPOTENCY_CONFLICT';
    end if;
    v_snapshot_id := v_existing.id;
  end if;
  return jsonb_build_object('snapshotId', v_snapshot_id::text);
end;
$$;

revoke all on function api.publish_reviewed_sign_code_reference(
  bigint, bigint, text, jsonb, text, text, timestamptz, timestamptz, uuid, text
) from public, anon, authenticated;
grant execute on function api.publish_reviewed_sign_code_reference(
  bigint, bigint, text, jsonb, text, text, timestamptz, timestamptz, uuid, text
) to service_role;
)
    or p_payload_sha256 !~ '^[0-9a-f]{64}$'
    or p_reviewed_at is null or p_reviewed_at > now()
    or p_next_review_at <= p_reviewed_at
    or p_idempotency_key is null or btrim(p_idempotency_key) = '' then
    raise exception using errcode = '22023', message = 'SIGN_CODE_PUBLISH_INPUT_INVALID';
  end if;

  insert into app.sign_code_reference_snapshots (
    jurisdiction_key, payload, payload_sha256, source_sha256,
    reviewed_at, next_review_at, actor_user_id, idempotency_key
  ) values (
    p_jurisdiction_key, p_payload, p_payload_sha256, p_source_sha256,
    p_reviewed_at, p_next_review_at, p_actor_user_id, p_idempotency_key
  ) on conflict (idempotency_key) do nothing returning id into v_snapshot_id;

  if v_snapshot_id is null then
    select snapshot.* into v_existing
    from app.sign_code_reference_snapshots as snapshot
    where snapshot.idempotency_key = p_idempotency_key;
    if v_existing.id is null
      or v_existing.jurisdiction_key is distinct from p_jurisdiction_key
      or v_existing.payload is distinct from p_payload
      or v_existing.payload_sha256 is distinct from p_payload_sha256
      or v_existing.source_sha256 is distinct from p_source_sha256
      or v_existing.reviewed_at is distinct from p_reviewed_at
      or v_existing.next_review_at is distinct from p_next_review_at
      or v_existing.actor_user_id is distinct from p_actor_user_id then
      raise exception using errcode = '23505', message = 'SIGN_CODE_PUBLISH_IDEMPOTENCY_CONFLICT';
    end if;
    v_snapshot_id := v_existing.id;
  end if;
  return jsonb_build_object('snapshotId', v_snapshot_id::text);
end;
$$;

revoke all on function api.publish_reviewed_sign_code_reference(
  bigint, bigint, text, jsonb, text, text, timestamptz, timestamptz, uuid, text
) from public, anon, authenticated;
grant execute on function api.publish_reviewed_sign_code_reference(
  bigint, bigint, text, jsonb, text, text, timestamptz, timestamptz, uuid, text
) to service_role;
