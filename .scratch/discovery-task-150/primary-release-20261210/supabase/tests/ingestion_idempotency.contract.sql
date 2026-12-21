begin;

select extensions.plan(26);

select extensions.has_table('private', 'ingestion_commands', 'INGESTION_COMMANDS_TABLE_EXISTS');
select extensions.has_table('private', 'source_cursors', 'SOURCE_CURSORS_TABLE_EXISTS');
select extensions.has_table('private', 'source_quarantine', 'SOURCE_QUARANTINE_TABLE_EXISTS');
select extensions.has_table('private', 'outbox_messages', 'OUTBOX_MESSAGES_TABLE_EXISTS');
select extensions.has_function(
  'private',
  'ingest_and_materialize_source_page',
  array['bigint', 'uuid', 'bigint', 'text', 'jsonb', 'text', 'text', 'text', 'text'],
  'INGEST_AND_MATERIALIZE_FUNCTION_EXISTS'
);
select extensions.has_function(
  'api',
  'source_sync_state',
  array['bigint', 'uuid'],
  'SOURCE_SYNC_STATE_FUNCTION_EXISTS'
);
select extensions.is(
  has_function_privilege('anon', 'api.source_sync_state(bigint,uuid)', 'EXECUTE'),
  false,
  'SOURCE_SYNC_STATE_ANON_EXECUTE_DENIED'
);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '40000000-0000-0000-0000-000000000004',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'ingest@example.test', '',
  '{}'::jsonb, '{}'::jsonb, now(), now()
);

insert into app.organizations (name, slug)
values ('Ingest Signs', 'pgtap-ingest');

insert into app.organization_members (organization_id, user_id, role, status)
values (
  (select id from app.organizations where slug = 'pgtap-ingest'),
  '40000000-0000-0000-0000-000000000004', 'owner', 'active'
);

insert into app.source_definitions (
  organization_id, source_key, provider, endpoint_url,
  license_decision, status
) values (
  (select id from app.organizations where slug = 'pgtap-ingest'),
  'pgtap.sales_tax', 'pgtap', 'https://example.test/sales-tax',
  'PUBLIC_DOMAIN', 'enabled'
);

select extensions.lives_ok(
  $$
    select * from private.ingest_source_page(
      (select id from app.organizations where slug = 'pgtap-ingest'),
      '40000000-0000-0000-0000-000000000004',
      (select id from app.source_definitions where source_key = 'pgtap.sales_tax'),
      'pgtap.sales_tax',
      jsonb_build_array(jsonb_build_object(
        'sourceRecordId', 'record-1',
        'sourceUrl', 'https://example.test/sales-tax/record-1',
        'observedAt', '2026-09-02T08:30:22Z',
        'rawHash', 'sha256:record-1',
        'licenseDecision', 'PUBLIC_DOMAIN',
        'responseHeaders', jsonb_build_object('etag', 'v1'),
        'rawPayload', jsonb_build_object('record', 'one'),
        'signal', jsonb_build_object(
          'signalType', 'NEW_BUSINESS_REGISTRATION',
          'effectiveAt', '2026-09-01T00:00:00Z',
          'businessName', 'Ritual Coffee',
          'postalCode', '78701',
          'evidence', jsonb_build_object('name', 'Ritual Coffee')
        )
      )),
      'cursor-1', 'ingest-1', 'sha256:ingest-1', 'trace-ingest-1'
    )
  $$,
  'INGEST_FIRST_APPLY'
);

select extensions.is(
  (
    select count(*)
    from private.raw_source_snapshots
    where organization_id = (select id from app.organizations where slug = 'pgtap-ingest')
  ),
  1::bigint,
  'INGEST_RAW_COUNT_ONE'
);

select extensions.is(
  (
    select count(*)
    from app.signals
    where organization_id = (select id from app.organizations where slug = 'pgtap-ingest')
  ),
  1::bigint,
  'INGEST_SIGNAL_COUNT_ONE'
);

select extensions.is(
  (
    select count(*)
    from private.outbox_messages
    where organization_id = (select id from app.organizations where slug = 'pgtap-ingest')
  ),
  1::bigint,
  'INGEST_OUTBOX_COUNT_ONE'
);

select extensions.is(
  (
    select concat(
      result.logical_signals,
      ':',
      case when result.replayed then 'true' else 'false' end
    )
    from private.ingest_source_page(
      (select id from app.organizations where slug = 'pgtap-ingest'),
      '40000000-0000-0000-0000-000000000004',
      (select id from app.source_definitions where source_key = 'pgtap.sales_tax'),
      'pgtap.sales_tax',
      jsonb_build_array(jsonb_build_object(
        'sourceRecordId', 'record-1',
        'sourceUrl', 'https://example.test/sales-tax/record-1',
        'observedAt', '2026-09-02T08:30:22Z',
        'rawHash', 'sha256:record-1',
        'licenseDecision', 'PUBLIC_DOMAIN',
        'responseHeaders', jsonb_build_object('etag', 'v1'),
        'rawPayload', jsonb_build_object('record', 'one'),
        'signal', jsonb_build_object(
          'signalType', 'NEW_BUSINESS_REGISTRATION',
          'effectiveAt', '2026-09-01T00:00:00Z',
          'businessName', 'Ritual Coffee',
          'postalCode', '78701',
          'evidence', jsonb_build_object('name', 'Ritual Coffee')
        )
      )),
      'cursor-1', 'ingest-1', 'sha256:ingest-1', 'trace-ingest-1'
    ) as result
  ),
  '1:true',
  'INGEST_REPLAY_NO_DOUBLE_APPLY'
);

select extensions.throws_like(
  $$
    select * from private.ingest_source_page(
      (select id from app.organizations where slug = 'pgtap-ingest'),
      '40000000-0000-0000-0000-000000000004',
      (select id from app.source_definitions where source_key = 'pgtap.sales_tax'),
      'pgtap.sales_tax', '[]'::jsonb,
      'changed-cursor', 'ingest-1', 'sha256:ingest-1', 'trace-changed-command'
    )
  $$,
  '%IDEMPOTENCY_CONFLICT%',
  'INGEST_OLD_HASH_CHANGED_COMMAND_REJECTED'
);

select extensions.is(
  (
    select current_cursor
    from private.source_cursors
    where organization_id = (select id from app.organizations where slug = 'pgtap-ingest')
  ),
  'cursor-1',
  'INGEST_CURSOR_COMMITTED'
);

select extensions.ok(
  (
    select payload ?& array['organizationId', 'signalId', 'traceId']
      and payload - array['organizationId', 'signalId', 'traceId'] = '{}'::jsonb
    from private.outbox_messages
    where organization_id = (select id from app.organizations where slug = 'pgtap-ingest')
  ),
  'INGEST_OUTBOX_PAYLOAD_MINIMAL'
);

select extensions.is(
  (
    select concat(result.logical_signals, ':', result.quarantined_count)
    from private.ingest_source_page(
      (select id from app.organizations where slug = 'pgtap-ingest'),
      '40000000-0000-0000-0000-000000000004',
      (select id from app.source_definitions where source_key = 'pgtap.sales_tax'),
      'pgtap.sales_tax',
      jsonb_build_array(
        jsonb_build_object(
          'sourceRecordId', 'record-2',
          'sourceUrl', 'https://example.test/sales-tax/record-2',
          'observedAt', '2026-09-02T09:30:22Z',
          'rawHash', 'sha256:record-2',
          'licenseDecision', 'PUBLIC_DOMAIN',
          'rawPayload', jsonb_build_object('record', 'two'),
          'signal', jsonb_build_object(
            'signalType', 'NEW_BUSINESS_REGISTRATION',
            'effectiveAt', '2026-09-02T00:00:00Z',
            'businessName', 'Northstar Coffee',
            'postalCode', '78702',
            'evidence', jsonb_build_object('name', 'Northstar Coffee')
          )
        ),
        jsonb_build_object(
          'sourceRecordId', 'poison-1',
          'sourceUrl', 'https://example.test/sales-tax/poison-1',
          'observedAt', 'not-a-timestamp',
          'rawHash', 'sha256:poison-1',
          'licenseDecision', 'PUBLIC_DOMAIN',
          'rawPayload', jsonb_build_object('record', 'poison'),
          'signal', jsonb_build_object(
            'signalType', 'NEW_BUSINESS_REGISTRATION',
            'effectiveAt', 'not-a-timestamp',
            'postalCode', '78702',
            'evidence', jsonb_build_object('name', 'Poison')
          )
        )
      ),
      'cursor-2', 'ingest-poison', 'sha256:ingest-poison', 'trace-ingest-poison'
    ) as result
  ),
  '1:1',
  'INGEST_POISON_ISOLATED_VALID_APPLIED'
);

select extensions.is(
  (
    select count(*)
    from private.source_quarantine
    where organization_id = (select id from app.organizations where slug = 'pgtap-ingest')
  ),
  1::bigint,
  'INGEST_POISON_QUARANTINED'
);

select extensions.is(
  (
    select count(*)
    from app.signals
    where organization_id = (select id from app.organizations where slug = 'pgtap-ingest')
  ),
  2::bigint,
  'INGEST_VALID_RECORD_SURVIVES_POISON'
);

select extensions.is(
  (
    select concat(
      result.logical_signals, ':', result.opportunities_created, ':',
      result.quarantined_count, ':', result.replayed
    )
    from private.ingest_and_materialize_source_page(
      (select id from app.organizations where slug = 'pgtap-ingest'),
      '40000000-0000-0000-0000-000000000004',
      (select id from app.source_definitions where source_key = 'pgtap.sales_tax'),
      'pgtap.sales_tax',
      jsonb_build_array(jsonb_build_object(
        'sourceRecordId', 'record-3',
        'sourceUrl', 'https://example.test/sales-tax/record-3',
        'observedAt', '2026-09-02T10:30:22Z',
        'rawHash', 'sha256:record-3',
        'licenseDecision', 'PUBLIC_DOMAIN',
        'rawPayload', jsonb_build_object('record', 'three'),
        'signal', jsonb_build_object(
          'signalType', 'NEW_BUSINESS_REGISTRATION',
          'effectiveAt', '2026-10-01T00:00:00Z',
          'businessName', 'Real Austin Cafe',
          'addressLine1', '1401 E 5TH ST',
          'city', 'AUSTIN',
          'state', 'TX',
          'postalCode', '78702',
          'evidence', jsonb_build_object('naics', '722515')
        )
      )),
      'cursor-3', 'ingest-live-3', 'sha256:ingest-live-3', 'trace-ingest-live-3'
    ) as result
  ),
  '1:1:0:f',
  'INGEST_MATERIALIZES_ONE_REAL_OPPORTUNITY'
);

select extensions.is(
  (
    select count(*)
    from app.opportunities
    where organization_id = (select id from app.organizations where slug = 'pgtap-ingest')
      and business_name = 'Real Austin Cafe'
  ),
  1::bigint,
  'MATERIALIZED_OPPORTUNITY_COUNT_ONE'
);

select extensions.is(
  (
    select count(*)
    from app.opportunity_signals as link
    join app.opportunities as opportunity
      on opportunity.organization_id = link.organization_id
     and opportunity.id = link.opportunity_id
    where opportunity.business_name = 'Real Austin Cafe'
  ),
  1::bigint,
  'MATERIALIZED_SIGNAL_LINK_COUNT_ONE'
);

select extensions.is(
  (
    select concat(score.total_score, ':', score.bucket, ':', score.policy_version)
    from app.opportunity_score_versions as score
    join app.opportunities as opportunity
      on opportunity.organization_id = score.organization_id
     and opportunity.id = score.opportunity_id
    where opportunity.business_name = 'Real Austin Cafe'
  ),
  '53:NURTURE:phase1-v1',
  'MATERIALIZED_SCORE_IS_DETERMINISTIC'
);

select extensions.is(
  (
    select concat(
      result.logical_signals, ':', result.opportunities_created, ':', result.replayed
    )
    from private.ingest_and_materialize_source_page(
      (select id from app.organizations where slug = 'pgtap-ingest'),
      '40000000-0000-0000-0000-000000000004',
      (select id from app.source_definitions where source_key = 'pgtap.sales_tax'),
      'pgtap.sales_tax',
      jsonb_build_array(jsonb_build_object(
        'sourceRecordId', 'record-3',
        'sourceUrl', 'https://example.test/sales-tax/record-3',
        'observedAt', '2026-09-02T10:30:22Z',
        'rawHash', 'sha256:record-3',
        'licenseDecision', 'PUBLIC_DOMAIN',
        'rawPayload', jsonb_build_object('record', 'three'),
        'signal', jsonb_build_object(
          'signalType', 'NEW_BUSINESS_REGISTRATION',
          'effectiveAt', '2026-10-01T00:00:00Z',
          'businessName', 'Real Austin Cafe',
          'addressLine1', '1401 E 5TH ST',
          'city', 'AUSTIN',
          'state', 'TX',
          'postalCode', '78702',
          'evidence', jsonb_build_object('naics', '722515')
        )
      )),
      'cursor-3', 'ingest-live-3', 'sha256:ingest-live-3', 'trace-ingest-live-3'
    ) as result
  ),
  '1:0:t',
  'MATERIALIZATION_REPLAY_CREATES_NO_DUPLICATE'
);

select extensions.is(
  (
    select count(*)
    from app.opportunities
    where organization_id = (select id from app.organizations where slug = 'pgtap-ingest')
      and business_name = 'Real Austin Cafe'
  ),
  1::bigint,
  'MATERIALIZATION_REPLAY_TOTAL_REMAINS_ONE'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '40000000-0000-0000-0000-000000000004',
  true
);

select extensions.is(
  (
    select count(*)
    from api.source_sync_state(
      (select id from app.organizations where slug = 'pgtap-ingest'),
      '40000000-0000-0000-0000-000000000004'
    )
  ),
  1::bigint,
  'SOURCE_SYNC_STATE_OWNER_SEES_ENABLED_SOURCE'
);

select extensions.throws_like(
  $$
    select * from api.source_sync_state(
      (select id from app.organizations where slug = 'pgtap-ingest'),
      '50000000-0000-0000-0000-000000000005'
    )
  $$,
  '%ACTOR_MISMATCH%',
  'SOURCE_SYNC_STATE_ACTOR_MISMATCH_REJECTED'
);

reset role;

select * from extensions.finish();
rollback;
