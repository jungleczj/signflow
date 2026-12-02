-- source: supabase/schemas/141_signature_document_broadcast.sql
-- A public Realtime channel is a wake-up hint only. The client still reads the
-- PDF through the authorized document endpoint after receiving this event.
create function api.broadcast_signature_document_update(
  p_ceremony_id uuid,
  p_kind text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_ceremony_id is null or p_kind not in ('ORIGINAL', 'SIGNED') then
    raise exception using errcode = '22023', message = 'SIGNATURE_DOCUMENT_BROADCAST_INVALID';
  end if;

  perform realtime.send(
    payload => pg_catalog.jsonb_build_object(
      'ceremonyId', p_ceremony_id::text,
      'kind', p_kind
    ),
    event => 'document-updated',
    topic => 'signature-document:' || p_ceremony_id::text,
    private => false
  );
end;
$$;

revoke all on function api.broadcast_signature_document_update(uuid, text) from public, anon, authenticated;
grant execute on function api.broadcast_signature_document_update(uuid, text) to service_role;
