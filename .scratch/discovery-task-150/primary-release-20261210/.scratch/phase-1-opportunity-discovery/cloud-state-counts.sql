select jsonb_build_object(
  'auth_users', (select count(*) from auth.users),
  'organizations', (select count(*) from app.organizations),
  'active_memberships', (
    select count(*) from app.organization_members where status = 'active'
  ),
  'source_definitions', (select count(*) from app.source_definitions),
  'enabled_sources', (
    select count(*) from app.source_definitions where status = 'enabled'
  ),
  'raw_snapshots', (select count(*) from private.raw_source_snapshots),
  'signals', (select count(*) from app.signals),
  'opportunities', (select count(*) from app.opportunities),
  'source_cursors', (select count(*) from private.source_cursors),
  'quarantined_records', (select count(*) from private.source_quarantine),
  'sources', coalesce((
    select jsonb_agg(
      jsonb_build_object('source_key', source_key, 'status', status)
      order by organization_id, source_key
    )
    from app.source_definitions
  ), '[]'::jsonb)
) as cloud_state;
