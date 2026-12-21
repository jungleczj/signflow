begin read only;
set local time zone 'UTC';
set local statement_timeout='20s';
select jsonb_build_object(
  'projectRef','cqgahycxekkmjgowwldo',
  'bucket',(select jsonb_build_object('id',id,'public',public,'fileSizeLimit',file_size_limit,'mime',allowed_mime_types)
    from storage.buckets where id='discovery-originals'),
  'objectRls',(select relrowsecurity from pg_class where oid='storage.objects'::regclass),
  'policies',(select coalesce(jsonb_agg(jsonb_build_object('name',policyname,'roles',roles,'cmd',cmd,
     'qual',qual,'withCheck',with_check) order by policyname),'[]')
     from pg_policies where schemaname='storage' and tablename='objects'),
  'existingObjects',(select count(*) from storage.objects where bucket_id='discovery-originals'),
  'checkedAt',statement_timestamp()) as scope;
commit;
