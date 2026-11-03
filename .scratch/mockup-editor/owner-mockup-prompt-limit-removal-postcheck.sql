with prompt_constraint as (
  select constraint_row.conname,
         pg_get_constraintdef(constraint_row.oid) as definition
  from pg_constraint as constraint_row
  join pg_class as relation on relation.oid = constraint_row.conrelid
  join pg_namespace as ns on ns.oid = relation.relnamespace
  where ns.nspname = 'signage'
    and relation.relname = 'mockup_generation_jobs'
    and constraint_row.conname = 'mockup_gen_prompt_nonempty_check'
),
start_function as (
  select pg_get_functiondef(
    'private.start_mockup_generation(uuid,bigint,bigint,bigint,bigint,bigint,jsonb,text,text,text,text,text,text)'::regprocedure
  ) as definition
),
cleanup_column as (
  select is_nullable
  from information_schema.columns
  where table_schema = 'signage'
    and table_name = 'mockup_generation_jobs'
    and column_name = 'cleanup_version_id'
)
select exists (select 1 from prompt_constraint) as prompt_constraint_exists,
       coalesce((select definition ilike '%char_length(day_prompt) >= 1%'
                     and definition ilike '%night_prompt is null or char_length(night_prompt) >= 1%'
                     and definition not ilike '%12000%'
                 from prompt_constraint), false) as prompt_constraint_is_unbounded_and_nonempty,
       exists (select 1 from start_function
               where definition ilike '%p_day_prompt%'
                 and definition ilike '%p_night_prompt%'
                 and definition ilike '% < 1%'
                 and definition not ilike '%12000%') as start_rpc_is_unbounded_and_nonempty,
       exists (select 1 from pg_constraint as old_constraint
               join pg_class as relation on relation.oid = old_constraint.conrelid
               join pg_namespace as ns on ns.oid = relation.relnamespace
               where ns.nspname = 'signage'
                 and relation.relname = 'mockup_generation_jobs'
                 and old_constraint.conname = 'mockup_gen_prompt_check') as old_limited_constraint_remains,
       coalesce((select is_nullable = 'YES' from cleanup_column), false) as cleanup_version_nullable,
       to_regprocedure(
         'private.mockup_generation_source_is_current(bigint,bigint,bigint,bigint,bigint)'
       ) is not null as no_cleanup_source_helper_exists,
       exists (select 1 from start_function
               where definition ilike '%mockup_generation_source_is_current%'
                 and definition not ilike '%or p_cleanup_version_id is null%') as start_rpc_allows_no_cleanup;
