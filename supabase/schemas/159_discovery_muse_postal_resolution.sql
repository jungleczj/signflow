-- Resolve the Muse Coffee site ZIP from already archived official evidence.
-- The physical street address is verified by three City of Austin records
-- (address locator 78702, sign-banner 78702, issued-construction 78702).
-- The TDLR project registration lists 78701 for Suite 101; that value is
-- retained in postal_notes as a registration/mailing conflict and is never
-- overwritten or discarded. No new source request and no contact change.
update private.discovery_leads
set postal_code = '78702',
    postal_status = 'VERIFIED',
    postal_notes = 'Physical storefront ZIP 78702 from City of Austin address locator (record 29), sign-banner and issued-construction records. TDLR TABS2027003554 lists 78701 for Suite 101; retained as a registration/mailing conflict, not used as the site ZIP.',
    address_record_id = 29,
    updated_at = now()
where lead_key = 'US:TX:AUSTIN:PR:13803182'
  and postal_code is null
  and postal_status = 'CONFLICT';
