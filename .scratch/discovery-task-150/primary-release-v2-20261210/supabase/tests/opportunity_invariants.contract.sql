begin;

select extensions.plan(34);

select extensions.has_table('app', 'source_definitions', 'OPPORTUNITY_SOURCE_DEFINITIONS_TABLE_EXISTS');
select extensions.has_table('private', 'raw_source_snapshots', 'OPPORTUNITY_RAW_SNAPSHOTS_TABLE_EXISTS');
select extensions.has_table('app', 'signals', 'OPPORTUNITY_SIGNALS_TABLE_EXISTS');
select extensions.has_table('app', 'opportunities', 'OPPORTUNITY_TABLE_EXISTS');
select extensions.has_table('app', 'opportunity_signals', 'OPPORTUNITY_SIGNAL_LINKS_TABLE_EXISTS');
select extensions.has_table('app', 'opportunity_review_events', 'OPPORTUNITY_REVIEW_EVENTS_TABLE_EXISTS');

select extensions.col_not_null('app', 'signals', 'organization_id', 'SIGNALS_ORGANIZATION_REQUIRED');
select extensions.col_not_null('app', 'signals', 'source_key', 'SIGNALS_SOURCE_KEY_REQUIRED');
select extensions.col_not_null('app', 'signals', 'source_record_id', 'SIGNALS_SOURCE_RECORD_REQUIRED');
select extensions.col_not_null('app', 'signals', 'source_url', 'SIGNALS_SOURCE_URL_REQUIRED');
select extensions.col_not_null('app', 'signals', 'observed_at', 'SIGNALS_OBSERVED_AT_REQUIRED');
select extensions.col_not_null('app', 'signals', 'raw_hash', 'SIGNALS_RAW_HASH_REQUIRED');
select extensions.col_not_null('app', 'signals', 'license_decision', 'SIGNALS_LICENSE_DECISION_REQUIRED');

select extensions.has_index('app', 'signals', 'signals_source_fact_unique', 'SIGNALS_SOURCE_FACT_INDEX_EXISTS');
select extensions.has_index(
  'app',
  'opportunity_review_events',
  'opportunity_review_events_idempotency_unique',
  'OPPORTUNITY_REVIEW_IDEMPOTENCY_INDEX_EXISTS'
);
select extensions.has_trigger(
  'private',
  'raw_source_snapshots',
  'raw_source_snapshots_immutable',
  'RAW_SNAPSHOT_IMMUTABILITY_TRIGGER_EXISTS'
);
select extensions.has_function(
  'private',
  'reject_raw_snapshot_mutation',
  array[]::text[],
  'RAW_SNAPSHOT_REJECTION_FUNCTION_EXISTS'
);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  (
    '10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'alpha@example.test', '',
    '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '20000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'beta@example.test', '',
    '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '30000000-0000-0000-0000-000000000003',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'disabled@example.test', '',
    '{}'::jsonb, '{}'::jsonb, now(), now()
  );

insert into app.organizations (name, slug)
values ('Alpha Signs', 'pgtap-alpha'), ('Beta Signs', 'pgtap-beta');

insert into app.organization_members (organization_id, user_id, role, status)
values
  (
    (select id from app.organizations where slug = 'pgtap-alpha'),
    '10000000-0000-0000-0000-000000000001', 'owner', 'active'
  ),
  (
    (select id from app.organizations where slug = 'pgtap-beta'),
    '20000000-0000-0000-0000-000000000002', 'owner', 'active'
  ),
  (
    (select id from app.organizations where slug = 'pgtap-alpha'),
    '30000000-0000-0000-0000-000000000003', 'viewer', 'disabled'
  );

insert into app.source_definitions (
  organization_id, source_key, provider, endpoint_url, license_decision, status
)
values (
  (select id from app.organizations where slug = 'pgtap-alpha'),
  'pgtap.sign_permits', 'pgtap', 'https://example.test/sign-permits',
  'PUBLIC_DOMAIN', 'enabled'
);

insert into private.raw_source_snapshots (
  organization_id, source_definition_id, source_key, source_record_id,
  source_url, observed_at, raw_hash, license_decision, raw_payload
)
values (
  (select id from app.organizations where slug = 'pgtap-alpha'),
  (select id from app.source_definitions where source_key = 'pgtap.sign_permits'),
  'pgtap.sign_permits', 'record-1',
  'https://example.test/sign-permits/record-1', '2026-08-31T03:29:44Z',
  'sha256:pgtap-record-1', 'PUBLIC_DOMAIN', '{"record":"one"}'::jsonb
);

insert into app.signals (
  organization_id, raw_snapshot_id, source_key, source_record_id,
  source_url, observed_at, raw_hash, license_decision, signal_type
)
values (
  (select id from app.organizations where slug = 'pgtap-alpha'),
  (select id from private.raw_source_snapshots where raw_hash = 'sha256:pgtap-record-1'),
  'pgtap.sign_permits', 'record-1',
  'https://example.test/sign-permits/record-1', '2026-08-31T03:29:44Z',
  'sha256:pgtap-record-1', 'PUBLIC_DOMAIN', 'SIGN_PERMIT'
);

insert into app.opportunities (organization_id, business_name, stage, assignee_user_id)
values
  (
    (select id from app.organizations where slug = 'pgtap-alpha'),
    'Alpha Opportunity', 'REVIEW',
    '10000000-0000-0000-0000-000000000001'
  ),
  (
    (select id from app.organizations where slug = 'pgtap-beta'),
    'Beta Opportunity', 'REVIEW',
    '20000000-0000-0000-0000-000000000002'
  ),
  (
    (select id from app.organizations where slug = 'pgtap-alpha'),
    'CAS Opportunity', 'NEW',
    '10000000-0000-0000-0000-000000000001'
  );

select extensions.throws_like(
  $$
    insert into app.opportunities (
      organization_id, business_name, assignee_user_id
    ) values (
      (select id from app.organizations where slug = 'pgtap-alpha'),
      'Disabled Assignment',
      '30000000-0000-0000-0000-000000000003'
    )
  $$,
  '%ACTIVE_MEMBERSHIP_REQUIRED%',
  'DISABLED_ASSIGNEE_REJECTED'
);

select extensions.throws_like(
  $$
    insert into app.opportunity_signals (
      organization_id, opportunity_id, signal_id, linked_by_user_id
    ) values (
      (select id from app.organizations where slug = 'pgtap-alpha'),
      (select id from app.opportunities where business_name = 'Alpha Opportunity'),
      (select id from app.signals where raw_hash = 'sha256:pgtap-record-1'),
      '30000000-0000-0000-0000-000000000003'
    )
  $$,
  '%ACTIVE_MEMBERSHIP_REQUIRED%',
  'DISABLED_LINKER_REJECTED'
);

select extensions.throws_like(
  $$
    insert into app.opportunity_review_events (
      organization_id, opportunity_id, actor_user_id, action, from_stage,
      to_stage, expected_version, resulting_version, idempotency_key,
      command_hash, trace_id
    ) values (
      (select id from app.organizations where slug = 'pgtap-alpha'),
      (select id from app.opportunities where business_name = 'Alpha Opportunity'),
      '30000000-0000-0000-0000-000000000003',
      'CONFIRM', 'REVIEW', 'CONFIRMED', 1, 2,
      'disabled-reviewer', 'sha256:disabled-reviewer', 'trace-disabled-reviewer'
    )
  $$,
  '%ACTIVE_MEMBERSHIP_REQUIRED%',
  'DISABLED_REVIEWER_REJECTED'
);

select extensions.throws_ok(
  $$update private.raw_source_snapshots set raw_payload = '{}'::jsonb$$,
  '55000', 'RAW_SOURCE_SNAPSHOT_IMMUTABLE', 'RAW_UPDATE_REJECTED'
);

select extensions.throws_ok(
  $$delete from private.raw_source_snapshots$$,
  '55000', 'RAW_SOURCE_SNAPSHOT_IMMUTABLE', 'RAW_DELETE_REJECTED'
);

select extensions.throws_like(
  $$
    insert into app.signals (
      organization_id, raw_snapshot_id, source_key, source_record_id,
      source_url, observed_at, raw_hash, license_decision, signal_type
    ) values (
      (select id from app.organizations where slug = 'pgtap-alpha'),
      (select id from private.raw_source_snapshots where raw_hash = 'sha256:pgtap-record-1'),
      'pgtap.sign_permits', 'record-1',
      'https://example.test/sign-permits/record-1', '2026-08-31T03:29:44Z',
      'sha256:pgtap-record-1-tampered', 'PUBLIC_DOMAIN', 'SIGN_PERMIT'
    )
  $$,
  '%signals_raw_snapshot_fk%', 'PROVENANCE_MISMATCH_REJECTED'
);

select extensions.throws_like(
  $$
    insert into app.opportunity_signals (
      organization_id, opportunity_id, signal_id, linked_by_user_id
    ) values (
      (select id from app.organizations where slug = 'pgtap-beta'),
      (select id from app.opportunities where business_name = 'Beta Opportunity'),
      (select id from app.signals where raw_hash = 'sha256:pgtap-record-1'),
      '20000000-0000-0000-0000-000000000002'
    )
  $$,
  '%opportunity_signals_signal_fk%', 'CROSS_TENANT_LINK_REJECTED'
);

select extensions.throws_like(
  $$
    insert into app.opportunity_review_events (
      organization_id, opportunity_id, actor_user_id, action, from_stage,
      to_stage, expected_version, resulting_version, idempotency_key,
      command_hash, trace_id
    ) values (
      (select id from app.organizations where slug = 'pgtap-alpha'),
      (select id from app.opportunities where business_name = 'Alpha Opportunity'),
      '20000000-0000-0000-0000-000000000002',
      'CONFIRM', 'REVIEW', 'CONFIRMED', 1, 2,
      'cross-tenant-actor', 'sha256:cross-tenant-actor', 'trace-cross-actor'
    )
  $$,
  '%ACTIVE_MEMBERSHIP_REQUIRED%',
  'CROSS_TENANT_ACTOR_REJECTED'
);

select extensions.throws_like(
  $$
    insert into app.opportunities (organization_id, business_name, stage)
    values (
      (select id from app.organizations where slug = 'pgtap-alpha'),
      'Invalid Lifecycle', 'AUTO_CONTACTED'
    )
  $$,
  '%opportunities_stage_check%', 'ILLEGAL_STAGE_REJECTED'
);

insert into app.opportunity_review_events (
  organization_id, opportunity_id, actor_user_id, action, from_stage,
  to_stage, expected_version, resulting_version, idempotency_key,
  command_hash, trace_id
)
values (
  (select id from app.organizations where slug = 'pgtap-alpha'),
  (select id from app.opportunities where business_name = 'Alpha Opportunity'),
  '10000000-0000-0000-0000-000000000001',
  'CONFIRM', 'REVIEW', 'CONFIRMED', 1, 2,
  'review-idempotency-1', 'sha256:confirm-alpha', 'trace-confirm-alpha'
);

select extensions.throws_like(
  $$
    insert into app.opportunity_review_events (
      organization_id, opportunity_id, actor_user_id, action, from_stage,
      to_stage, expected_version, resulting_version, idempotency_key,
      command_hash, trace_id
    ) values (
      (select id from app.organizations where slug = 'pgtap-alpha'),
      (select id from app.opportunities where business_name = 'Alpha Opportunity'),
      '10000000-0000-0000-0000-000000000001',
      'REJECT', 'REVIEW', 'REJECTED', 1, 2,
      'review-idempotency-1', 'sha256:reject-alpha', 'trace-reject-alpha'
    )
  $$,
  '%opportunity_review_events_idempotency_unique%',
  'IDEMPOTENCY_CONFLICT_REJECTED'
);

do $$
begin
  perform * from private.apply_opportunity_review(
    (select id from app.organizations where slug = 'pgtap-alpha'),
    (select id from app.opportunities where business_name = 'CAS Opportunity'),
    '10000000-0000-0000-0000-000000000001',
    'START_REVIEW', 1, null, null,
    'cas-review-1', 'sha256:cas-review-1', 'trace-cas-review-1'
  );
end;
$$;

select extensions.is(
  (
    with replay as (
      select * from private.apply_opportunity_review(
        (select id from app.organizations where slug = 'pgtap-alpha'),
        (select id from app.opportunities where business_name = 'CAS Opportunity'),
        '10000000-0000-0000-0000-000000000001',
        'START_REVIEW', 1, null, null,
        'cas-review-1', 'sha256:cas-review-1', 'trace-cas-review-1'
      )
    )
    select concat(
      replay.resulting_version,
      ':',
      case when replay.replayed then 'true' else 'false' end,
      ':',
      (
        select count(*)
        from app.opportunity_review_events
        where idempotency_key = 'cas-review-1'
      )
    )
    from replay
  ),
  '2:true:1',
  'CAS_REPLAY_NO_DOUBLE_APPLY'
);

select extensions.throws_like(
  $$
    select * from private.apply_opportunity_review(
      (select id from app.organizations where slug = 'pgtap-alpha'),
      (select id from app.opportunities where business_name = 'CAS Opportunity'),
      '10000000-0000-0000-0000-000000000001',
      'CONFIRM', 1, null, null,
      'cas-review-stale', 'sha256:cas-review-stale', 'trace-cas-review-stale'
    )
  $$,
  '%VERSION_CONFLICT%',
  'CAS_STALE_VERSION_REJECTED'
);

select extensions.throws_like(
  $$
    select * from private.apply_opportunity_review(
      (select id from app.organizations where slug = 'pgtap-alpha'),
      (select id from app.opportunities where business_name = 'CAS Opportunity'),
      '10000000-0000-0000-0000-000000000001',
      'START_REVIEW', 1, null, null,
      'cas-review-1', 'sha256:different-command', 'trace-cas-review-conflict'
    )
  $$,
  '%IDEMPOTENCY_CONFLICT%',
  'CAS_HASH_CONFLICT_REJECTED'
);

select extensions.throws_like(
  $$
    select * from private.apply_opportunity_review(
      (select id from app.organizations where slug = 'pgtap-alpha'),
      (select id from app.opportunities where business_name = 'CAS Opportunity'),
      '10000000-0000-0000-0000-000000000001',
      'CONFIRM', 1, null, null,
      'cas-review-1', 'sha256:cas-review-1', 'trace-cas-review-old-hash'
    )
  $$,
  '%IDEMPOTENCY_CONFLICT%',
  'CAS_OLD_HASH_CHANGED_COMMAND_REJECTED'
);

select extensions.throws_like(
  $$
    select * from private.apply_opportunity_review(
      (select id from app.organizations where slug = 'pgtap-alpha'),
      (select id from app.opportunities where business_name = 'CAS Opportunity'),
      '10000000-0000-0000-0000-000000000001',
      'START_REVIEW', 2, null, null,
      'cas-review-illegal', 'sha256:cas-review-illegal', 'trace-cas-review-illegal'
    )
  $$,
  '%ILLEGAL_TRANSITION%',
  'CAS_ILLEGAL_TRANSITION_REJECTED'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '30000000-0000-0000-0000-000000000003',
  true
);

select extensions.is(
  (select count(*) from app.signals),
  0::bigint,
  'DISABLED_MEMBER_SIGNAL_COUNT_ZERO'
);

select extensions.throws_like(
  $$
    insert into app.signals (
      organization_id, raw_snapshot_id, source_key, source_record_id,
      source_url, observed_at, raw_hash, license_decision, signal_type
    ) values (1, 1, 'x', 'x', 'https://example.test/x', now(), 'x', 'APPROVED', 'x')
  $$,
  '%permission denied for table signals%',
  'AUTHENTICATED_SIGNAL_WRITE_DENIED'
);

reset role;

select * from extensions.finish();
rollback;
