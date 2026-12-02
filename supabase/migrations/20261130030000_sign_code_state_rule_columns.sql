-- source: supabase/schemas/135_sign_code_state_rule_columns.sql
-- OUR DESIGN: additive rule-tier columns on the shared sign-code archive.
-- State-level references are not municipal legal rules. These columns record
-- the tier and the official state link's verified reachability. This file is
-- the schema source of truth; the forward migration is generated from it.

alter table app.sign_code_reference_snapshots
  add column if not exists rule_scope text not null default 'MUNICIPAL',
  add column if not exists primary_source_url text,
  add column if not exists primary_source_accessible boolean,
  add column if not exists primary_source_http_status integer,
  add column if not exists primary_source_checked_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sign_code_snapshot_rule_scope_check'
      and conrelid = 'app.sign_code_reference_snapshots'::regclass
  ) then
    alter table app.sign_code_reference_snapshots
      add constraint sign_code_snapshot_rule_scope_check check (
        rule_scope in ('STATE', 'MUNICIPAL')
      );
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sign_code_snapshot_state_source_check'
      and conrelid = 'app.sign_code_reference_snapshots'::regclass
  ) then
    alter table app.sign_code_reference_snapshots
      add constraint sign_code_snapshot_state_source_check check (
        rule_scope = 'MUNICIPAL' or (
          primary_source_url is not null
          and primary_source_accessible is not null
          and primary_source_checked_at is not null
        )
      );
  end if;
end $$;

create or replace function private.read_sign_code_reference(p_project_id bigint, p_jurisdiction_key text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_snapshot app.sign_code_reference_snapshots%rowtype;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  perform 1 from app.projects as project
  where project.id = p_project_id
    and private.has_active_membership(project.organization_id);
  if not found then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;

  select snapshot.* into v_snapshot
  from app.sign_code_reference_snapshots as snapshot
  where snapshot.jurisdiction_key = p_jurisdiction_key
    and snapshot.published_at <= now()
  order by snapshot.published_at desc, snapshot.id desc
  limit 1;
  if not found then return null; end if;

  return jsonb_build_object(
    'snapshotId', v_snapshot.id::text,
    'payload', v_snapshot.payload,
    'payloadSha256', v_snapshot.payload_sha256,
    'sourceSha256', v_snapshot.source_sha256,
    'reviewedAt', v_snapshot.reviewed_at,
    'nextReviewAt', v_snapshot.next_review_at,
    'publishedAt', v_snapshot.published_at,
    'ruleScope', v_snapshot.rule_scope,
    'primarySourceUrl', v_snapshot.primary_source_url,
    'primarySourceAccessible', v_snapshot.primary_source_accessible,
    'primarySourceHttpStatus', v_snapshot.primary_source_http_status,
    'primarySourceCheckedAt', v_snapshot.primary_source_checked_at
  );
end;
$$;
