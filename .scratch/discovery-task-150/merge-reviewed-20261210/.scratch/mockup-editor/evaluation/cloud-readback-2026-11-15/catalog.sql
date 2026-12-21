select
  to_regclass('supabase_migrations.schema_migrations') is not null as migration_history_present,
  to_regprocedure('api.start_mockup_card_generation(uuid,bigint,bigint,bigint,bigint,bigint,jsonb,text,text,text,text,text,text)') is not null as card_start_present,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname='upload_artwork_to_photo' and position('KEEP_CURRENT_APPEND' in pg_get_functiondef(p.oid))>0) as keep_current_upload_present,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname='read_mockup_generation' and position('cardTextLines' in pg_get_functiondef(p.oid))>0) as cumulative_read_present,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname='read_mockup_generation' and position('artworkVersionId' in pg_get_functiondef(p.oid))>0) as composition_read_present;
