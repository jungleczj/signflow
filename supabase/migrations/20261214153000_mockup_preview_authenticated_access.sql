-- source: supabase/schemas/198_mockup_preview_authenticated_access.sql
-- The API wrapper is SECURITY INVOKER. Its authenticated caller needs EXECUTE
-- on the SECURITY DEFINER implementation, which still checks auth.uid(), active
-- project membership and current photo/artwork ownership before returning hashes.
-- Keep the underlying selector and every write operation private.
revoke all on function private.read_mockup_generation_preview(bigint,bigint) from public,anon;
grant execute on function private.read_mockup_generation_preview(bigint,bigint) to authenticated;
