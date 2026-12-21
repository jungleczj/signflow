revoke all on private.source_cursors,
  private.ingestion_commands,
  private.source_quarantine,
  private.outbox_messages
from public, anon, authenticated;

revoke all on app.source_health from public, anon, authenticated;

grant select, insert, update
on private.source_cursors,
  private.outbox_messages
to service_role;

grant select, insert
on private.ingestion_commands,
  private.source_quarantine
to service_role;

grant select, insert, update
on app.source_health
to service_role;

grant select
on app.source_health
to authenticated;
